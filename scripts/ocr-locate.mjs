#!/usr/bin/env node
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, renameSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const usage = "用法：node scripts/ocr-locate.mjs (--video <视频> --time <秒> [--frames 3] | --image <图片>) --text <关键词> [--json]";
const swiftSource = fileURLToPath(new URL("./ocr/vision-ocr.swift", import.meta.url));
const cacheDir = fileURLToPath(new URL("../node_modules/.cache/ocr/", import.meta.url));
const normalize = (text) => Array.from(text.normalize("NFKC").toLowerCase().replace(/[\s\p{P}]/gu, ""));

function run(command, args) {
  return execFileSync(command, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 16 * 1024 * 1024,
  });
}

function visionBinary() {
  if (process.platform !== "darwin") throw new Error("Vision OCR 需要 macOS。");
  const binary = join(cacheDir, "vision-ocr");
  if ((statSync(binary, { throwIfNoEntry: false })?.mtimeMs ?? 0) >= statSync(swiftSource).mtimeMs) {
    return binary;
  }
  mkdirSync(cacheDir, { recursive: true });
  const buildDir = mkdtempSync(join(cacheDir, "build-"));
  try {
    const output = join(buildDir, "vision-ocr");
    run("swiftc", ["-O", swiftSource, "-o", output]);
    renameSync(output, binary);
  } finally {
    rmSync(buildDir, { recursive: true, force: true });
  }
  return binary;
}

function adjacent(first, second, aspectCorrection) {
  const heightInWidthUnits = Math.max(first.h, second.h) * aspectCorrection;
  const gap = second.x - first.x - first.w;
  const verticalOverlap = Math.min(first.y + first.h, second.y + second.h) - Math.max(first.y, second.y);
  return second.x > first.x && gap >= -heightInWidthUnits * 0.5 && gap <= heightInWidthUnits * 2
    && verticalOverlap >= Math.min(first.h, second.h) * 0.5;
}

function union(boxes) {
  const x = Math.max(0, Math.min(...boxes.map((box) => box.x)));
  const y = Math.max(0, Math.min(...boxes.map((box) => box.y)));
  const right = Math.min(1, Math.max(...boxes.map((box) => box.x + box.w)));
  const bottom = Math.min(1, Math.max(...boxes.map((box) => box.y + box.h)));
  return { x, y, w: right - x, h: bottom - y };
}

function findMatches({ width, height, blocks }, keyword, frameTime) {
  const segmenter = new Intl.Segmenter();
  const lines = blocks.map((block) => ({
    box: block.box,
    characters: Array.from(segmenter.segment(block.text), ({ segment }, index) =>
      normalize(segment).map((value) => ({
        value,
        original: segment,
        box: block.characterBoxes?.[index] ?? block.box,
        confidence: block.confidence,
      })),
    ).flat(),
  })).filter(({ characters }) => characters.length);

  // Follow nearby blocks on the same visual row, even if Vision returns other rows between them.
  const next = lines.map((line) => lines
    .filter((other) => adjacent(line.box, other.box, height / width))
    .sort((a, b) => a.box.x - b.box.x)[0]);
  const successors = new Map(lines.map((line, index) => [line, next[index]]));
  const matches = [];
  for (const line of lines) {
    const characters = [...line.characters];
    for (let following = successors.get(line);
      following && characters.length < line.characters.length + keyword.length - 1;
      following = successors.get(following)) {
      characters.push(...following.characters);
    }
    let coveredUntil = 0;
    for (let start = 0; start < line.characters.length; start++) {
      let length = 0;
      for (let offset = 0; offset < keyword.length; offset++) {
        let count = 0;
        while (offset + count < keyword.length &&
          characters[start + count]?.value === keyword[offset + count]) count++;
        length = Math.max(length, count);
      }
      if (length === 0 || start + length <= coveredUntil) continue;
      coveredUntil = start + length;
      const hit = characters.slice(start, coveredUntil);
      matches.push({
        text: hit.map(({ original }) => original).join(""),
        matchScore: length / keyword.length,
        confidence: hit.reduce((total, character) => total + character.confidence, 0) / length,
        box: union(hit.map((character) => character.box)),
        frameTime,
        videoWidth: width,
        videoHeight: height,
      });
    }
  }
  return matches;
}

function scanVideo(video, time, frames, binary, keyword) {
  const duration = Number(run("ffprobe", [
    "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=duration",
    "-of", "default=nw=1:nk=1", video,
  ]).trim());
  if (duration > 0 && time >= duration) throw new Error("时间点超出视频范围。");
  const directory = mkdtempSync(join(tmpdir(), "ocr-locate-"));
  try {
    const timestamps = new Set(Array.from({ length: frames }, (_, index) => {
      const offset = frames === 1 ? 0 : -0.2 + 0.4 * index / (frames - 1);
      return Math.max(0, time + offset).toFixed(6);
    }));
    const matches = [];
    for (const timestamp of timestamps) {
      if (duration > 0 && Number(timestamp) >= duration) continue;
      const image = join(directory, "frame.png");
      // Preserve the source timestamp so frameTime identifies the actual decoded frame.
      const extraction = spawnSync("ffmpeg", [
        "-nostdin", "-hide_banner", "-loglevel", "info", "-y", "-copyts", "-start_at_zero",
        "-ss", timestamp, "-i", video, "-map", "0:v:0", "-vf", "showinfo",
        "-frames:v", "1", "-c:v", "png", "-update", "1", image,
      ], { stdio: ["ignore", "ignore", "pipe"], encoding: "utf8" });
      if (extraction.error) throw extraction.error;
      if (extraction.status !== 0) throw new Error(extraction.stderr.trim());
      const timeBase = extraction.stderr.match(/config in time_base: (\d+)\/(\d+)/);
      const timestampMatch = extraction.stderr.match(/\bpts:\s*(-?\d+)\s+pts_time:/);
      if (!timeBase || !timestampMatch) continue;
      const frameTime = Number(timestampMatch[1]) * Number(timeBase[1]) / Number(timeBase[2]);
      matches.push(...findMatches(JSON.parse(run(binary, [image, "--details"])), keyword, frameTime));
    }
    return matches;
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

try {
  const { values } = parseArgs({ options: {
    video: { type: "string" }, time: { type: "string" }, text: { type: "string" },
    frames: { type: "string" }, image: { type: "string" }, json: { type: "boolean" },
    help: { type: "boolean" },
  } });
  if (values.help) {
    console.log(usage);
  } else {
    const keyword = normalize(values.text ?? "");
    const time = Number(values.time);
    const frames = Number(values.frames ?? "3");
    if (!keyword.length || Boolean(values.video) === Boolean(values.image) ||
      (values.video && (!values.time?.trim() || !Number.isFinite(time) || time < 0 ||
        !Number.isSafeInteger(frames) || frames < 1)) ||
      (values.image && (values.time !== undefined || values.frames !== undefined))) {
      throw new Error(usage);
    }
    const binary = visionBinary();
    const matches = values.image
      ? findMatches(JSON.parse(run(binary, [resolve(values.image), "--details"])), keyword, null)
      : scanVideo(resolve(values.video), time, frames, binary, keyword);
    const candidates = matches.sort((a, b) => b.matchScore - a.matchScore ||
      b.confidence - a.confidence ||
      Math.abs(a.frameTime - time) - Math.abs(b.frameTime - time)).slice(0, 5);
    const best = candidates[0] ?? null;
    if (values.json) {
      console.log(JSON.stringify({ best, candidates }, null, 2));
    } else if (best) {
      console.log(`「${best.text}」匹配度 ${(best.matchScore * 100).toFixed(0)}%，置信度 ${(best.confidence * 100).toFixed(0)}%`);
      console.log(`${best.frameTime === null ? "图片" : `${best.frameTime}s`} · ${best.videoWidth}×${best.videoHeight} · 左上角归一化框 ${JSON.stringify(best.box)}`);
    } else {
      console.log("未找到匹配文字。");
    }
    if (!best) process.exitCode = 2;
  }
} catch (error) {
  console.error(error.stderr?.trim() || error.message);
  process.exitCode = 1;
}
