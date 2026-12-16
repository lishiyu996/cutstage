import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { constants, copyFileSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";
import { episodeShotRanges } from "./lib/script-timing.mjs";

const readJson = file => JSON.parse(readFileSync(file, "utf8"));
const clamp = value => Math.max(0, Math.min(1, value));

function projectPath(root, name) {
  const file = resolve(root, name);
  const location = relative(root, file);
  if (isAbsolute(name) || !location || location === ".." || location.startsWith(".." + sep)) {
    throw new Error(`路径须位于项目内：${name}`);
  }
  return file;
}

function roughRect(file) {
  // ffprobe 也能读取静帧图片的宽高。画框规则同 rough-cut/rect.ts。
  const output = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0",
    "-show_entries", "stream=width,height", "-of", "json", file], { encoding: "utf8" });
  const { width, height } = JSON.parse(output).streams[0] ?? {};
  if (!(width > 0 && height > 0)) throw new Error(`无法读取素材尺寸：${file}`);
  const scale = Math.min(1040 / width, 1260 / height);
  const w = width * scale;
  const h = height * scale;
  return { x: 540 - w / 2, y: 750 - h / 2, w, h };
}

function convert(mark, shot, rect) {
  const toX = x => (x * 1080 - rect.x) / rect.w;
  const toY = y => (y * 1920 - rect.y) / rect.h;
  const x = toX(mark.x);
  const y = toY(mark.y);
  const right = mark.kind === "box" ? toX(mark.x + mark.w) : x;
  const bottom = mark.kind === "box" ? toY(mark.y + mark.h) : y;
  const values = [x, y, right, bottom];
  if (!values.every(Number.isFinite) || right < x || bottom < y) {
    throw new Error(`标记坐标无效：${mark.id}`);
  }
  const [left, top, clippedRight, clippedBottom] = values.map(clamp);
  if (values.some(value => value < 0 || value > 1)) {
    console.warn(`裁剪越界坐标：${mark.id}（${shot}，第 ${mark.frame} 帧）`);
  }
  const { id, frame, source, edited, note } = mark;
  const result = { id, shot, frame, kind: mark.kind, x: left, y: top };
  if (mark.kind === "box") {
    if (clippedRight > left && clippedBottom > top) {
      Object.assign(result, { w: clippedRight - left, h: clippedBottom - top });
    } else {
      console.warn(`框裁剪后无面积，保留为边界点：${id}（${shot}，第 ${frame} 帧）`);
      result.kind = "point";
    }
  }
  return { ...result, source, ...(edited === undefined ? {} : { edited }), note };
}

function coordinates(mark) {
  return [mark.x, mark.y, ...(mark.kind === "box" ? [mark.w, mark.h] : [])]
    .map(value => value.toFixed(6)).join(", ");
}

function main([directory, ...args]) {
  if (!directory || args.length) throw new Error("用法：node scripts/migrate-marks-v2.mjs <项目目录>");
  const root = resolve(directory);
  const file = resolve(root, "过程/重点标记.json");
  const backup = resolve(root, "过程/重点标记.v1.json");
  const data = readJson(file);
  if (data.version === 2) {
    console.log("重点标记已是 v2。");
    return;
  }
  if (data.version !== 1 || !Array.isArray(data.marks) || !Number.isFinite(data.fps) || data.fps <= 0) {
    throw new Error("重点标记文件不是有效的 v1 格式");
  }
  const script = readJson(resolve(root, "过程/剧本.json"));
  const timeline = readJson(projectPath(root, script.timeline));
  const ranges = episodeShotRanges(script, timeline);
  const rects = new Map();
  const marks = [];
  for (const mark of data.marks) {
    const range = ranges.find(({ from, to }) => mark.frame >= from && mark.frame < to);
    if (!range) {
      console.warn(`丢弃镜头区间外的标记：${mark.id}（第 ${mark.frame} 帧）`);
      continue;
    }
    const { shot } = range;
    if (!rects.has(shot.source)) rects.set(shot.source, roughRect(projectPath(root, shot.source)));
    const converted = convert(mark, shot.id, rects.get(shot.source));
    marks.push(converted);
    console.log(`${mark.id} | ${shot.id} | ${mark.frame} | ${coordinates(mark)} → ${coordinates(converted)}`);
  }

  const temporary = file + "." + randomUUID() + ".tmp";
  try {
    writeFileSync(temporary, JSON.stringify({ version: 2, fps: data.fps, marks }, null, 2) + "\n", { flag: "wx" });
    copyFileSync(file, backup, constants.COPYFILE_EXCL);
    renameSync(temporary, file);
  } finally {
    rmSync(temporary, { force: true });
  }
  console.log(`已迁移 ${marks.length}/${data.marks.length} 条标记，原文件备份至 ${backup}`);
}

try {
  main(process.argv.slice(2));
} catch (error) {
  console.error(`迁移失败：${error.message}`);
  process.exitCode = 1;
}
