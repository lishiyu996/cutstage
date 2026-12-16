#!/usr/bin/env node
/**
 * 音频预处理脚本：
 * 1. 读取由大模型决策的裁剪方案 JSON（含每段起止秒数与句间目标气口，或直接全量响度拉齐）；
 * 2. 使用 ffmpeg 精确拼接裁剪（每段边界加 6ms 微淡入淡出防止爆音），导出各段 WAV 与精算时间戳；
 * 3. 使用两遍 loudnorm + 轻度动态压缩将人声响度稳定对齐至项目基准（-11.6 LUFS / -2.6 dBTP / LRA ≤ 2 LU）。
 *
 * 用法：
 *   node scripts/process-audio.mjs <plan.json>
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const planPath = process.argv[2];
if (!planPath) {
  console.error("用法: node scripts/process-audio.mjs <audio-plan.json>");
  process.exit(1);
}

const plan = JSON.parse(fs.readFileSync(planPath, "utf8"));
const inputPath = path.resolve(path.dirname(planPath), plan.input);
const outDir = path.resolve(path.dirname(planPath), plan.outputDir ?? ".");
fs.mkdirSync(outDir, { recursive: true });

const target = {
  I: plan.target?.I ?? -11.6,
  TP: plan.target?.TP ?? -2.6,
  LRA: plan.target?.LRA ?? 2.0,
};
const fps = plan.fps ?? 30;
const sampleRate = 48000;
const DEFAULT_HOOK_LEAD_IN_FRAMES = 6;

function runFfmpeg(args) {
  return execFileSync("ffmpeg", ["-y", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function probeLoudness(wavPath) {
  const res = execFileSync(
    "ffmpeg",
    ["-v", "info", "-i", wavPath, "-af", "ebur128=peak=true", "-f", "null", "-"],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
  );
  return res;
}

function measureLoudnorm(wavPath) {
  let stderr = "";
  try {
    execFileSync(
      "ffmpeg",
      [
        "-v",
        "info",
        "-i",
        wavPath,
        "-af",
        `loudnorm=I=${target.I}:TP=${target.TP}:LRA=${target.LRA}:print_format=json`,
        "-f",
        "null",
        "-",
      ],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
    );
  } catch (e) {
    stderr = e.stderr ?? "";
  }
  // ffmpeg prints loudnorm json to stderr even on exit 0; capture via spawnSync/execFileSync workaround
  return stderr;
}

import { spawnSync } from "node:child_process";

function runLoudnormTwoPass(rawWav, finalWav) {
  // Pass 1: measure
  const p1 = spawnSync(
    "ffmpeg",
    [
      "-v",
      "info",
      "-i",
      rawWav,
      "-af",
      `acompressor=threshold=-18dB:ratio=2.2:attack=8:release=80:makeup=2,loudnorm=I=${target.I}:TP=${target.TP}:LRA=${target.LRA}:print_format=json`,
      "-f",
      "null",
      "-",
    ],
    { encoding: "utf8" }
  );
  const m = p1.stderr.match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
  if (!m) {
    throw new Error(`loudnorm 测量失败:\n${p1.stderr.slice(-500)}`);
  }
  const stats = JSON.parse(m[0]);

  // Pass 2: linear loudnorm + true peak safety
  const af = [
    "acompressor=threshold=-18dB:ratio=2.2:attack=8:release=80:makeup=2",
    `loudnorm=I=${target.I}:TP=${target.TP}:LRA=${target.LRA}:measured_I=${stats.input_i}:measured_TP=${stats.input_tp}:measured_LRA=${stats.input_lra}:measured_thresh=${stats.input_thresh}:offset=${stats.target_offset}:linear=true`,
    `aresample=${sampleRate}`,
  ].join(",");

  const p2 = spawnSync(
    "ffmpeg",
    ["-y", "-v", "error", "-i", rawWav, "-af", af, "-c:a", "pcm_s16le", finalWav],
    { encoding: "utf8" }
  );
  if (p2.status !== 0) {
    throw new Error(`loudnorm 第二遍处理失败:\n${p2.stderr}`);
  }

  // Verify final ebur128
  const ver = spawnSync(
    "ffmpeg",
    ["-v", "info", "-i", finalWav, "-af", "ebur128=peak=true", "-f", "null", "-"],
    { encoding: "utf8" }
  );
  const summary = ver.stderr.split("Summary:").pop() ?? "";
  const getVal = (re) => {
    const hit = summary.match(re);
    return hit ? Number(hit[1]) : null;
  };
  return {
    integratedLufs: getVal(/I:\s*(-?[0-9.]+)\s*LUFS/),
    lraLu: getVal(/LRA:\s*([0-9.]+)\s*LU/),
    truePeakDbfs: getVal(/Peak:\s*(-?[0-9.]+)\s*dBFS/),
  };
}

const timelineReport = {
  source: inputPath,
  fps,
  target,
  parts: [],
};

for (const part of plan.parts) {
  const segs = part.segments;
  const filterParts = [];
  const concatInputs = [];
  const cues = [];
  let cursor = 0;

  const leadInSec =
    part.leadInSec ?? (part.id === "voice-hook" ? DEFAULT_HOOK_LEAD_IN_FRAMES / fps : 0);

  if (leadInSec > 0) {
    filterParts.push(`aevalsrc=0:d=${leadInSec.toFixed(4)}:s=${sampleRate}:c=stereo[lead]`);
    concatInputs.push("[lead]");
    cursor += leadInSec;
  }

  segs.forEach((seg, idx) => {
    const start = Math.max(0, seg.start);
    const end = seg.end;
    const dur = Math.max(0.02, end - start);
    const fade = Math.min(0.006, dur / 6);
    filterParts.push(
      `[0:a]atrim=start=${start.toFixed(4)}:end=${end.toFixed(4)},asetpts=PTS-STARTPTS,` +
        `aformat=sample_rates=${sampleRate}:channel_layouts=stereo,` +
        `afade=t=in:st=0:d=${fade.toFixed(4)},afade=t=out:st=${(dur - fade).toFixed(4)}:d=${fade.toFixed(4)}[s${idx}]`
    );
    concatInputs.push(`[s${idx}]`);

    const segStart = cursor;
    const segEnd = cursor + dur;
    cues.push({
      index: idx + 1,
      text: seg.text,
      highlight: seg.highlight ?? undefined,
      srcStart: start,
      srcEnd: end,
      outStartSec: Number(segStart.toFixed(3)),
      outEndSec: Number(segEnd.toFixed(3)),
      startFrame: Math.round(segStart * fps),
      endFrame: Math.round(segEnd * fps),
      durationFrames: Math.max(1, Math.round(segEnd * fps) - Math.round(segStart * fps)),
    });
    cursor = segEnd;

    const gap = seg.gapAfter ?? 0;
    if (gap > 0.001) {
      filterParts.push(`aevalsrc=0:d=${gap.toFixed(4)}:s=${sampleRate}:c=stereo[g${idx}]`);
      concatInputs.push(`[g${idx}]`);
      cursor += gap;
    }
  });

  if (part.tailOutSec && part.tailOutSec > 0) {
    filterParts.push(`aevalsrc=0:d=${part.tailOutSec.toFixed(4)}:s=${sampleRate}:c=stereo[tail]`);
    concatInputs.push("[tail]");
    cursor += part.tailOutSec;
  }

  const filterGraph = `${filterParts.join(";")};${concatInputs.join("")}concat=n=${concatInputs.length}:v=0:a=1[aout]`;
  const rawWav = path.join(outDir, `${part.id}.raw.wav`);
  const finalWav = path.join(outDir, `${part.id}.wav`);

  const cut = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-v",
      "error",
      "-i",
      inputPath,
      "-filter_complex",
      filterGraph,
      "-map",
      "[aout]",
      "-c:a",
      "pcm_s16le",
      rawWav,
    ],
    { encoding: "utf8" }
  );
  if (cut.status !== 0) {
    throw new Error(`裁剪 ${part.id} 失败:\n${cut.stderr}`);
  }

  const metrics = runLoudnormTwoPass(rawWav, finalWav);
  fs.unlinkSync(rawWav);

  const actualDur = Number(
    execFileSync(
      "ffprobe",
      ["-v", "error", "-show_entries", "format=duration", "-of", "default=noprint_wrappers=1:nokey=1", finalWav],
      { encoding: "utf8" }
    ).trim()
  );

  timelineReport.parts.push({
    id: part.id,
    file: path.relative(path.resolve("."), finalWav),
    durationSec: Number(actualDur.toFixed(3)),
    durationFrames: Math.ceil(actualDur * fps),
    metrics,
    cues,
  });

  console.log(
    `[OK] ${part.id}: ${actualDur.toFixed(2)}s (${Math.ceil(actualDur * fps)}f) | ` +
      `I=${metrics.integratedLufs} LUFS, LRA=${metrics.lraLu} LU, TP=${metrics.truePeakDbfs} dBFS`
  );
}

const reportDir = path.resolve(path.dirname(planPath), plan.reportDir ?? outDir);
fs.mkdirSync(reportDir, { recursive: true });
const reportPath = path.join(reportDir, "voice-timeline.json");
fs.writeFileSync(reportPath, JSON.stringify(timelineReport, null, 2) + "\n", "utf8");
console.log("Timeline report:", reportPath);
