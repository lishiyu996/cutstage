#!/usr/bin/env node
/**
 * 成片亮度通道轻锐化后处理（只锐亮度不锐色度，保留原始音轨无损直拷，抗平台二次压缩）。
 *
 * 用法：
 *   node scripts/sharpen-output.mjs <input.mp4> [output.mp4] [--amount=0.55] [--crf=16]
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h") || args.length === 0) {
  console.log("用法: node scripts/sharpen-output.mjs <input.mp4> [output.mp4] [--amount=0.55] [--crf=16]");
  process.exit(0);
}

const positional = args.filter((a) => !a.startsWith("--"));
const amountArg = args.find((a) => a.startsWith("--amount="));
const crfArg = args.find((a) => a.startsWith("--crf="));

const input = path.resolve(positional[0]);
const amount = amountArg ? Number(amountArg.split("=")[1]) : 0.55;
const crf = crfArg ? Number(crfArg.split("=")[1]) : 16;

const parsed = path.parse(input);
const output = positional[1]
  ? path.resolve(positional[1])
  : path.join(parsed.dir, `${parsed.name}-sharp${parsed.ext}`);

if (!fs.existsSync(input)) {
  console.error("输入文件不存在:", input);
  process.exit(1);
}

const tmpOut = output === input ? `${output}.tmp.mp4` : output;
const res = spawnSync(
  "ffmpeg",
  [
    "-y",
    "-v",
    "error",
    "-i",
    input,
    "-vf",
    `unsharp=5:5:${amount}:3:3:0.0`,
    "-c:v",
    "libx264",
    "-preset",
    "slow",
    "-crf",
    String(crf),
    "-pix_fmt",
    "yuv420p",
    "-movflags",
    "+faststart",
    "-c:a",
    "copy",
    tmpOut,
  ],
  { encoding: "utf8" }
);

if (res.status !== 0) {
  console.error("锐化失败:\n", res.stderr);
  process.exit(1);
}
if (tmpOut !== output) {
  fs.renameSync(tmpOut, output);
}

const mb = (fs.statSync(output).size / 1024 / 1024).toFixed(1);
console.log(`[OK] 亮度锐化完成 (amount=${amount}, crf=${crf}): ${output} (${mb} MB)`);
