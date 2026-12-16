#!/usr/bin/env node
/**
 * 将定稿视频与封面打包归档到单期项目的 `交付/` 目录，并做基础规格校验。
 *
 * 用法：
 *   node scripts/package-delivery.mjs <项目目录> \
 *     --video <定稿视频.mp4> \
 *     [--portrait <竖版封面.png 或 封面目录>] \
 *     [--landscape <横版封面.png 或 封面目录>] \
 *     [--sharpen]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const args = process.argv.slice(2);
if (args.includes("--help") || args.includes("-h") || args.length === 0) {
  console.log(
    "用法: node scripts/package-delivery.mjs <项目目录> --video <成片.mp4> [--portrait <竖版.png|目录>] [--landscape <横版.png|目录>] [--sharpen]"
  );
  process.exit(0);
}

function getFlag(name) {
  const eq = args.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const idx = args.indexOf(`--${name}`);
  if (idx !== -1 && idx + 1 < args.length && !args[idx + 1].startsWith("--")) {
    return args[idx + 1];
  }
  return null;
}

const projectArg = args.find((a, i) => !a.startsWith("--") && (i === 0 || !args[i - 1].startsWith("--")));
const videoArg = getFlag("video");
const portraitArg = getFlag("portrait");
const landscapeArg = getFlag("landscape");
const doSharpen = args.includes("--sharpen");

if (!projectArg || !videoArg) {
  console.error("缺少必填参数：<项目目录> 与 --video <成片.mp4>");
  process.exit(1);
}

const projectDir = path.resolve(projectArg);
const projectName = path.basename(projectDir);
const videoSrc = path.resolve(videoArg);

if (!fs.existsSync(projectDir)) {
  console.error("项目目录不存在:", projectDir);
  process.exit(1);
}
if (!fs.existsSync(videoSrc)) {
  console.error("定稿视频不存在:", videoSrc);
  process.exit(1);
}

function resolveCover(input, defaultFilename) {
  if (!input) return null;
  const resolved = path.resolve(input);
  if (!fs.existsSync(resolved)) {
    console.error("封面路径不存在:", resolved);
    process.exit(1);
  }
  const pngPath = fs.statSync(resolved).isDirectory()
    ? path.join(resolved, defaultFilename)
    : resolved;
  if (!fs.existsSync(pngPath)) {
    console.error("未找到封面 PNG:", pngPath);
    process.exit(1);
  }
  const svgCandidate = pngPath.replace(/\.png$/i, ".svg");
  const svgPath = fs.existsSync(svgCandidate) ? svgCandidate : null;
  return { pngPath, svgPath };
}

function readPngSize(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 24 || buf.toString("ascii", 1, 4) !== "PNG") {
    throw new Error(`不是有效的 PNG 文件: ${filePath}`);
  }
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function probeVideo(filePath) {
  const res = spawnSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "stream=codec_type,width,height,r_frame_rate:format=duration",
      "-of",
      "json",
      filePath,
    ],
    { encoding: "utf8" }
  );
  if (res.status !== 0) {
    throw new Error(`ffprobe 检查失败: ${res.stderr}`);
  }
  const info = JSON.parse(res.stdout);
  const vStream = info.streams?.find((s) => s.codec_type === "video");
  const aStream = info.streams?.find((s) => s.codec_type === "audio");
  if (!vStream) throw new Error("视频缺少视频轨");
  const [num, den] = String(vStream.r_frame_rate || "0/1").split("/").map(Number);
  const fps = den ? num / den : 0;
  return {
    width: vStream.width,
    height: vStream.height,
    fps: Number(fps.toFixed(2)),
    hasAudio: Boolean(aStream),
    duration: Number(Number(info.format?.duration || 0).toFixed(2)),
  };
}

const portrait = resolveCover(portraitArg, "cover-portrait.png");
const landscape = resolveCover(landscapeArg, "cover-landscape.png");

const deliveryDir = path.join(projectDir, "交付");
const sourceDir = path.join(deliveryDir, "源文件");
fs.mkdirSync(deliveryDir, { recursive: true });

const videoDst = path.join(deliveryDir, `${projectName}.mp4`);
if (doSharpen) {
  const sharpenScript = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "sharpen-output.mjs");
  const res = spawnSync(process.execPath, [sharpenScript, videoSrc, videoDst], { stdio: "inherit" });
  if (res.status !== 0) process.exit(res.status || 1);
} else {
  fs.copyFileSync(videoSrc, videoDst);
}

const vInfo = probeVideo(videoDst);
const videoWarnings = [];
if (vInfo.width !== 1080 || vInfo.height !== 1920) {
  videoWarnings.push(`分辨率 ${vInfo.width}×${vInfo.height}（标准 1080×1920）`);
}
if (Math.abs(vInfo.fps - 30) > 0.5) {
  videoWarnings.push(`帧率 ${vInfo.fps}fps（标准 30fps）`);
}
if (!vInfo.hasAudio) {
  videoWarnings.push("缺少音轨");
}

const results = [
  {
    label: "定稿成片",
    path: videoDst,
    detail: `${vInfo.width}×${vInfo.height} / ${vInfo.fps}fps / ${vInfo.duration}s / 音轨:${vInfo.hasAudio ? "有" : "无"}`,
    warnings: videoWarnings,
  },
];

for (const item of [
  { key: "竖版封面", data: portrait, name: "封面-竖版", expect: [1086, 1448] },
  { key: "横版封面", data: landscape, name: "封面-横版", expect: [1448, 1086] },
]) {
  if (!item.data) continue;
  const pngDst = path.join(deliveryDir, `${item.name}.png`);
  fs.copyFileSync(item.data.pngPath, pngDst);
  const { width, height } = readPngSize(pngDst);
  const warnings = [];
  if (width !== item.expect[0] || height !== item.expect[1]) {
    warnings.push(`尺寸 ${width}×${height}（标准 ${item.expect[0]}×${item.expect[1]}）`);
  }
  results.push({ label: item.key, path: pngDst, detail: `${width}×${height}`, warnings });

  if (item.data.svgPath) {
    fs.mkdirSync(sourceDir, { recursive: true });
    const svgDst = path.join(sourceDir, `${item.name}.svg`);
    fs.copyFileSync(item.data.svgPath, svgDst);
    results.push({ label: `${item.key}源文件`, path: svgDst, detail: "SVG", warnings: [] });
  }
}

console.log(`\n[OK] 交付打包完成：${deliveryDir}`);
for (const r of results) {
  const warn = r.warnings.length ? `  ⚠ ${r.warnings.join("；")}` : "";
  console.log(`  - ${r.label}: ${path.relative(projectDir, r.path)} (${r.detail})${warn}`);
}
