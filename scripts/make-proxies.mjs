#!/usr/bin/env node
/**
 * 批量生成 Remotion 短关键帧轻量编辑代理（避免超 4K 长 GOP 录屏触发 OffthreadVideo 随机寻帧超时）。
 *
 * 用法：
 *   node scripts/make-proxies.mjs <inputDir> [--out=<目录>] [--maxWidth=1200] [--force]
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync, spawnSync } from "node:child_process";

const args = process.argv.slice(2);
const inputDir = args.find((a) => !a.startsWith("--"));
const outArg = args.find((a) => a.startsWith("--out="));
const force = args.includes("--force");
const maxWArg = args.find((a) => a.startsWith("--maxWidth="));
const maxWidth = maxWArg ? Number(maxWArg.split("=")[1]) : 1200;

if (!inputDir) {
  console.error("用法: node scripts/make-proxies.mjs <项目/日期_工具名/素材> [--out=<目录>] [--maxWidth=1200] [--force]");
  process.exit(1);
}

const absIn = path.resolve(inputDir);
const proxyDir = outArg ? path.resolve(outArg.slice("--out=".length)) : path.join(absIn, "_proxy");
fs.mkdirSync(proxyDir, { recursive: true });

const exts = new Set([".mp4", ".mov", ".mkv", ".webm"]);
const files = fs
  .readdirSync(absIn)
  .filter((f) => !f.startsWith("._") && !f.startsWith(".") && exts.has(path.extname(f).toLowerCase()))
  .sort();

if (files.length === 0) {
  console.log("未找到视频文件:", absIn);
  process.exit(0);
}

for (const name of files) {
  const src = path.join(absIn, name);
  const stem = path.basename(name, path.extname(name)).replace(/\s+/g, "_");
  const out = path.join(proxyDir, `${stem}.mp4`);

  if (!force && fs.existsSync(out) && fs.statSync(out).mtimeMs >= fs.statSync(src).mtimeMs) {
    console.log(`[SKIP] 已有最新代理: ${path.relative(".", out)}`);
    continue;
  }

  const probe = execFileSync(
    "ffprobe",
    ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", src],
    { encoding: "utf8" }
  ).trim();
  const [w, h] = probe.split("x").map(Number);
  const scaleFilter =
    w > maxWidth
      ? `scale=${maxWidth}:trunc(ow/a/2)*2`
      : "scale=trunc(iw/2)*2:trunc(ih/2)*2";

  const res = spawnSync(
    "ffmpeg",
    [
      "-y",
      "-v",
      "error",
      "-i",
      src,
      "-vf",
      scaleFilter,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "18",
      "-g",
      "15",
      "-bf",
      "0",
      "-pix_fmt",
      "yuv420p",
      "-an",
      out,
    ],
    { encoding: "utf8" }
  );

  if (res.status !== 0) {
    console.error(`[ERR] 转换失败 ${name}:\n${res.stderr}`);
    process.exit(1);
  }
  const mb = (fs.statSync(out).size / 1024 / 1024).toFixed(1);
  console.log(`[OK] ${name} (${w}x${h}) -> ${path.relative(".", out)} (${mb} MB)`);
}
