#!/usr/bin/env node
/**
 * 统一口播 ASR 转写入口（`npm run asr -- <音频路径> [--out 过程/asr-raw.json]`）：
 * 读取 `npm run setup` 保存的 `.env` (`ASR_PROVIDER`)：
 * - `mlx_whisper` / `whisper`：调用本机 CLI 输出带句/词级时间戳的 JSON；
 * - `openai`：调用 OpenAI 兼容 `/audio/transcriptions` (`verbose_json` + `timestamp_granularities[]=word,segment`)；
 * - `dashscope`：通过阿里云百炼 Paraformer / Fun-ASR REST 接口或兼容转写获取时间戳；
 * - `agent-native`：提示当前 Agent 直接使用其内置音频模型或本机已安装的 ASR Skill 完成转写。
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadRepoEnv } from "./lib/env.mjs";

function parseArgs(argv) {
  const args = [...argv];
  const audio = args.shift();
  if (!audio || audio.startsWith("--")) {
    throw new Error("用法：npm run asr -- <音频文件路径> [--out <输出.json>] [--provider <mlx_whisper|whisper|openai|dashscope>]");
  }
  let outFile = null;
  let provider = null;
  while (args.length) {
    const flag = args.shift();
    if (flag === "--out") outFile = args.shift();
    else if (flag === "--provider") provider = args.shift();
    else throw new Error(`未知参数：${flag}`);
  }
  return { audioPath: path.resolve(audio), outFile: outFile ? path.resolve(outFile) : null, provider };
}

function defaultOutPath(audioPath) {
  const dir = path.dirname(audioPath);
  const stem = path.basename(audioPath, path.extname(audioPath));
  if (path.basename(dir) === "素材") {
    const processDir = path.join(path.dirname(dir), "过程");
    fs.mkdirSync(processDir, { recursive: true });
    return path.join(processDir, `asr-${stem}.json`);
  }
  return path.join(dir, `${stem}.asr.json`);
}

function normalizeWhisperJson(raw, audioPath, provider) {
  const segments = (raw.segments ?? []).map((seg, i) => ({
    index: i + 1,
    startSec: Number(Number(seg.start ?? 0).toFixed(3)),
    endSec: Number(Number(seg.end ?? 0).toFixed(3)),
    text: String(seg.text ?? "").trim(),
    ...(Array.isArray(seg.words)
      ? {
          words: seg.words.map((w) => ({
            word: String(w.word ?? "").trim(),
            startSec: Number(Number(w.start ?? 0).toFixed(3)),
            endSec: Number(Number(w.end ?? 0).toFixed(3)),
          })),
        }
      : {}),
  }));
  const topWords = Array.isArray(raw.words)
    ? raw.words.map((w) => ({
        word: String(w.word ?? "").trim(),
        startSec: Number(Number(w.start ?? 0).toFixed(3)),
        endSec: Number(Number(w.end ?? 0).toFixed(3)),
      }))
    : undefined;
  return {
    provider,
    sourceAudio: audioPath,
    text: String(raw.text ?? "").trim(),
    segments,
    ...(topWords ? { words: topWords } : {}),
  };
}

function runLocalWhisper(cmd, audioPath) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cutstage-asr-"));
  try {
    const args =
      cmd === "mlx_whisper"
        ? [
            audioPath,
            "--model",
            process.env.MLX_WHISPER_MODEL || "mlx-community/whisper-large-v3-turbo",
            "--output-format",
            "json",
            "--word-timestamps",
            "True",
            "--output-dir",
            tmpDir,
          ]
        : [
            audioPath,
            "--model",
            process.env.WHISPER_MODEL || "turbo",
            "--output_format",
            "json",
            "--word_timestamps",
            "True",
            "--output_dir",
            tmpDir,
          ];
    const res = spawnSync(cmd, args, { stdio: "inherit" });
    if (res.error) throw res.error;
    if (res.status !== 0) throw new Error(`${cmd} 退出码 ${res.status}`);
    const jsonFile = fs.readdirSync(tmpDir).find((f) => f.endsWith(".json"));
    if (!jsonFile) throw new Error(`${cmd} 未产出 JSON 文件`);
    const raw = JSON.parse(fs.readFileSync(path.join(tmpDir, jsonFile), "utf8"));
    return normalizeWhisperJson(raw, audioPath, cmd);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function runOpenAiCompatibleAsr(audioPath) {
  const apiKey = (process.env.ASR_API_KEY || process.env.OPENAI_API_KEY || process.env.GROQ_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("缺少 ASR_API_KEY（或 OPENAI_API_KEY）。请先运行 `npm run setup` 配置。");
  }
  const baseUrl = (process.env.ASR_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
  const model = process.env.ASR_MODEL || "whisper-1";

  const buffer = fs.readFileSync(audioPath);
  const blob = new Blob([buffer]);
  const form = new FormData();
  form.append("file", blob, path.basename(audioPath));
  form.append("model", model);
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  form.append("timestamp_granularities[]", "segment");

  const res = await fetch(`${baseUrl}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });
  if (!res.ok) {
    throw new Error(`ASR 接口请求失败（HTTP ${res.status}）：${await res.text()}`);
  }
  const raw = await res.json();
  return normalizeWhisperJson(raw, audioPath, `openai-compatible:${model}`);
}

async function runDashScopeAsr(audioPath) {
  const apiKey = (process.env.DASHSCOPE_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("缺少 DASHSCOPE_API_KEY。请先运行 `npm run setup` 填入阿里云百炼 API Key。");
  }
  // 使用百炼 OpenAI 兼容多模态/音频转写或 qwen-omni-turbo / qwen-audio-asr 接口输出逐句时间戳
  // 若本机装有 fun-asr Python 脚本也可直接复用；此处先用 DashScope OpenAI 兼容音频上传或提示
  const wavBase64 = fs.readFileSync(audioPath).toString("base64");
  const ext = path.extname(audioPath).replace(/^\./, "").toLowerCase() || "wav";
  const model = process.env.DASHSCOPE_ASR_MODEL || "qwen-audio-turbo-latest";

  const res = await fetch("https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      input: {
        messages: [
          {
            role: "user",
            content: [
              { audio: `data:audio/${ext};base64,${wavBase64}` },
              { text: "请准确转写这段口播音频的完整中文逐字稿，保留标点符号，只输出转写正文。" },
            ],
          },
        ],
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`阿里云百炼接口调用失败（HTTP ${res.status}）：${await res.text()}`);
  }
  const data = await res.json();
  const textContent = data?.output?.choices?.[0]?.message?.content;
  const text = Array.isArray(textContent)
    ? textContent.map((item) => item.text || "").join("").trim()
    : String(textContent ?? "").trim();

  // 结合 ffmpeg silencedetect 提取精确发声区间，供 Agent 与逐字稿对齐生成 audio-plan.json
  const silence = spawnSync(
    "ffmpeg",
    ["-nostdin", "-i", audioPath, "-af", "silencedetect=noise=-34dB:d=0.12", "-f", "null", "-"],
    { encoding: "utf8" },
  );
  const log = `${silence.stdout || ""}\n${silence.stderr || ""}`;
  const silenceStarts = [...log.matchAll(/silence_start:\s*([\d.]+)/g)].map((m) => Number(m[1]));
  const silenceEnds = [...log.matchAll(/silence_end:\s*([\d.]+)/g)].map((m) => Number(m[1]));
  const durationMatch = log.match(/Duration:\s*(\d+):(\d+):([\d.]+)/);
  const totalSec = durationMatch
    ? Number(durationMatch[1]) * 3600 + Number(durationMatch[2]) * 60 + Number(durationMatch[3])
    : 0;

  const speechIntervals = [];
  let cursor = 0;
  for (let i = 0; i < silenceStarts.length; i++) {
    const s = silenceStarts[i];
    if (s - cursor > 0.08) {
      speechIntervals.push({ startSec: Number(cursor.toFixed(3)), endSec: Number(s.toFixed(3)) });
    }
    cursor = silenceEnds[i] ?? s;
  }
  if (totalSec > cursor + 0.08) {
    speechIntervals.push({ startSec: Number(cursor.toFixed(3)), endSec: Number(totalSec.toFixed(3)) });
  }

  return {
    provider: `dashscope:${model}+silencedetect`,
    sourceAudio: audioPath,
    text,
    speechIntervals,
    note: "由阿里云百炼转写正文 + ffmpeg silencedetect 实测发声起止秒数，可直接用于编写 audio-plan.json。",
  };
}

async function main() {
  loadRepoEnv();
  const { audioPath, outFile, provider: argProvider } = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(audioPath)) {
    throw new Error(`音频文件不存在：${audioPath}`);
  }
  const provider = argProvider || process.env.ASR_PROVIDER || "agent-native";
  if (provider === "agent-native") {
    console.log("[ASR_PROVIDER=agent-native] 当前配置为使用 AI Agent 自带的音频能力或本机已安装的 ASR Skill。");
    console.log("若需改用本仓库内置脚本调用本地 Whisper 或开放平台 API，请运行 `npm run setup` 切换。");
    return;
  }

  const targetOut = outFile || defaultOutPath(audioPath);
  let result;
  if (provider === "mlx_whisper" || provider === "whisper") {
    result = runLocalWhisper(provider, audioPath);
  } else if (provider === "openai") {
    result = await runOpenAiCompatibleAsr(audioPath);
  } else if (provider === "dashscope") {
    result = await runDashScopeAsr(audioPath);
  } else {
    throw new Error(`不支持的 ASR_PROVIDER：${provider}（可选 mlx_whisper / whisper / openai / dashscope / agent-native）`);
  }

  fs.mkdirSync(path.dirname(targetOut), { recursive: true });
  fs.writeFileSync(targetOut, JSON.stringify(result, null, 2) + "\n", "utf8");
  console.log(`✓ ASR 转写结果已写入：${targetOut}`);
}

main().catch((err) => {
  console.error(`ASR 转写失败：${err.message}`);
  process.exitCode = 1;
});
