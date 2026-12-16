// 一条命令启动本地 Market：扫描模板 → 打包预览页 → 启动 HTTP 服务（默认端口 4100）。
import { randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { episodeShotRanges } from "../scripts/lib/script-timing.mjs";
import { scanPublicAssets } from "../scripts/scan-assets.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const publicDir = path.join(root, "public");
const port = Number(process.env.PORT ?? 4100);

const markOnly = process.argv.includes("--mark-only");
const reviewOnly = process.argv.includes("--review-only");
const cameraOnly = process.argv.includes("--camera-only");
const standalone = markOnly || reviewOnly || cameraOnly;

async function buildBundle(entry, outfile) {
  const esbuild = await import("esbuild");
  fs.mkdirSync(path.dirname(outfile), { recursive: true });
  await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    outfile,
    jsx: "automatic",
    format: "iife",
    define: { "process.env.NODE_ENV": '"development"' },
    loader: { ".png": "file", ".jpg": "file", ".svg": "file" },
    logLevel: "warning",
  });
}

if (!standalone) {
  execFileSync(process.execPath, [path.join(here, "scan.mjs")], { stdio: "inherit" });
  await buildBundle(path.join(here, "App.tsx"), path.join(here, "generated", "app.js"));
  await buildBundle(path.join(here, "camera", "App.tsx"), path.join(here, "generated", "camera.js"));
} else if (cameraOnly) {
  await buildBundle(path.join(here, "camera", "App.tsx"), path.join(here, "generated", "camera.js"));
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".wav": "audio/wav",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff2": "font/woff2",
};

function resolveFile(pathname, { publicOnly = false } = {}) {
  const safePath = pathname.replace(/^\/+/, "");
  const candidates = publicOnly
    ? [path.join(publicDir, safePath)]
    : pathname === "/"
      ? [path.join(here, "index.html")]
      : [path.join(here, safePath), path.join(publicDir, safePath)];

  for (const candidate of candidates) {
    const resolved = path.resolve(candidate);
    const inMarket = resolved === here || resolved.startsWith(here + path.sep);
    const inPublic = resolved === publicDir || resolved.startsWith(publicDir + path.sep);
    if ((publicOnly ? inPublic : (inMarket || inPublic)) && fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      const actual = fs.realpathSync(resolved);
      // public/active 可指向期目录，审片记录只通过专用 API 提供。
      if (path.basename(actual).toLowerCase() === reviewNotesName ||
          actual.split(path.sep).includes(reviewShotsDir)) continue;
      return resolved;
    }
  }
  return null;
}

const projectsDir = path.join(root, "项目");
const marksName = "重点标记.json";
const scriptName = "剧本.json";
const reviewNotesName = "审片意见.json";
const reviewShotsDir = "审片截图";
const reviewFps = 30;
const reviewTags = ["运镜/构图", "字幕/文案", "贴纸/高亮", "音频/节奏", "剪辑/时长"];
const reviewVideoDirs = ["输出", "交付"];
const reviewStatus = ["open", "resolved"];

function fail(status, message) {
  throw Object.assign(new Error(message), { status });
}

function relativeParts(value) {
  const parts = typeof value === "string" ? value.split("/") : [];
  if (!parts.length || parts.some(part =>
    !part || part === "." || part === ".." || /[\\:\x00-\x1f]/.test(part)
  )) {
    fail(400, "路径必须位于当期目录内");
  }
  return parts;
}

// 检查每一级，避免通过软链跨期访问或写入。
function localPath(base, parts, { missingLeaf = false } = {}) {
  let current = base;
  for (const [index, part] of parts.entries()) {
    current = path.join(current, part);
    const stat = fs.lstatSync(current, { throwIfNoEntry: false });
    if (!stat) {
      if (missingLeaf && index === parts.length - 1) return current;
      fail(404, "文件或目录不存在");
    }
    if (stat.isSymbolicLink()) fail(400, "路径不能经过软链");
    if (index < parts.length - 1 && !stat.isDirectory()) fail(404, "目录不存在");
  }
  return current;
}

const migrationHint = "请先运行 node scripts/migrate-marks-v2.mjs <项目目录>";

function markRanges(project) {
  let script;
  try {
    script = readEpisodeJson([...project, "过程", scriptName], "剧本").data;
  } catch (error) {
    if (error.status === 404) return;
    throw error;
  }
  validateScript(script);
  const timeline = readEpisodeJson([...project, ...relativeParts(script.timeline)], "口播时间轴").data;
  try {
    return new Map(episodeShotRanges(script, timeline).map(range => [range.shot.id, range]));
  } catch (error) {
    fail(400, error.message);
  }
}

function validateMarks(data, project) {
  const unit = value => Number.isFinite(value) && value >= 0 && value <= 1;
  if (data?.version !== 2 || !Array.isArray(data.marks) ||
      !Number.isFinite(data.fps) || data.fps <= 0) {
    fail(400, "标记文件结构不合法");
  }
  const ranges = data.marks.length ? markRanges(project) : undefined;
  const ids = new Set();
  const marks = data.marks.map(mark => {
    if (!mark || typeof mark.id !== "string" || !mark.id.trim() || ids.has(mark.id) ||
        typeof mark.shot !== "string" || !mark.shot.trim() ||
        !Number.isSafeInteger(mark.frame) || mark.frame < 0 ||
        !["point", "box"].includes(mark.kind) || !unit(mark.x) || !unit(mark.y) ||
        !["user", "agent"].includes(mark.source) || typeof mark.note !== "string" ||
        (mark.edited !== undefined && (mark.source !== "agent" || typeof mark.edited !== "boolean"))) {
      fail(400, "标记字段不合法或 ID 重复");
    }
    const { id, shot, frame, kind, x, y, w, h, source, edited, note } = mark;
    if (ranges) {
      const range = ranges.get(shot);
      if (!range || frame < range.from || frame >= range.to) {
        fail(400, `标记 ${id} 的镜头 ${shot} 不存在或第 ${frame} 帧超出镜头区间`);
      }
    }
    ids.add(id);
    const clean = { id, shot, frame, kind, x, y };
    if (kind === "box") {
      if (!unit(w) || !unit(h) || !w || !h || x + w > 1 || y + h > 1) {
        fail(400, "矩形尺寸或位置不合法");
      }
      Object.assign(clean, { w, h });
    } else if (w !== undefined || h !== undefined) {
      fail(400, "点标记只允许 x 和 y 坐标");
    }
    return { ...clean, source, ...(edited === undefined ? {} : { edited }), note };
  });
  return { version: 2, fps: data.fps,
    marks: marks.sort((a, b) => a.frame - b.frame) };
}

function json(res, status, data) {
  res.writeHead(status, { "content-type": MIME[".json"], "cache-control": "no-store" });
  res.end(JSON.stringify(data));
}

async function markApi(req, res, url) {
  const route = url.pathname;
  const isMarks = route === "/api/mark/marks";
  const isMedia = route === "/api/mark/media";
  const isProjects = route === "/api/mark/projects";
  const isScript = route === "/api/mark/script";
  const isTimeline = route === "/api/mark/timeline";
  if (!isMarks && !isMedia && !isProjects && !isScript && !isTimeline) fail(404, "接口不存在");
  if (req.method !== "GET" && !((isMarks || isScript) && req.method === "POST") &&
      !(isMedia && req.method === "HEAD")) fail(405, "请求方法不支持");

  localPath(root, ["项目"]);
  if (isProjects) {
    const projects = fs.readdirSync(projectsDir, { withFileTypes: true })
      .filter(entry => entry.isDirectory()).map(entry => entry.name).sort();
    return json(res, 200, projects);
  }
  const project = relativeParts(url.searchParams.get("project"));
  if (project.length !== 1) fail(400, "请选择单个期目录");
  if (isScript || isTimeline) return scriptApi(req, res, project, isTimeline);
  const episodeDir = localPath(projectsDir, project);
  if (!fs.statSync(episodeDir).isDirectory()) fail(404, "期目录不存在");
  if (isMedia) return serveFile(req, res, mediaPath(project, url.searchParams), true);

  const markParts = [...project, "过程", marksName];
  const submitted = req.method === "POST" ? await readJsonBody(req) : undefined;
  let existing;
  try {
    existing = readEpisodeJson(markParts, "已有标记文件").data;
  } catch (error) {
    if (error.status !== 404) throw error;
  }
  if (existing?.version === 1) fail(409, migrationHint);
  if (req.method === "GET") {
    return json(res, 200, existing === undefined ? { version: 2, fps: 30, marks: [] }
      : validateMarks(existing, project));
  }
  const clean = validateMarks(submitted, project);
  const processDir = localPath(projectsDir, [...project, "过程"], { missingLeaf: true });
  if (!fs.existsSync(processDir)) fs.mkdirSync(processDir);
  const file = localPath(projectsDir, markParts, { missingLeaf: true });
  writeJson(file, clean);
  return json(res, 200, clean);
}

function mediaPath(project, params) {
  const requested = params.get("file");
  const parts = relativeParts(requested);
  if (params.get("voice") === "1") {
    const { data: script } = readEpisodeJson([...project, "过程", scriptName], "剧本");
    const { data: timeline } = readEpisodeJson([...project, ...relativeParts(script?.timeline)], "口播时间轴");
    if (!timeline.parts?.some(part => ["voice-hook", "voice-body"].includes(part.id) && part.file === requested)
        || !MIME[path.extname(requested).toLowerCase()]?.startsWith("audio/")) {
      fail(400, "只能读取时间轴声明的人声文件");
    }
    return requireMediaFile(root, parts);
  }

  if (!((parts[0] === "素材" && parts.length >= 2) ||
      (parts[0] === "过程" && parts[1] === "媒体" && parts.length >= 3))) {
    fail(400, "只能读取当期素材或过程媒体");
  }
  const extension = path.extname(requested).toLowerCase();
  if (params.get("proxy") === "1" && [".mp4", ".mov", ".mkv", ".webm"].includes(extension)) {
    const stem = path.parse(parts.at(-1)).name.replace(/\s+/g, "_");
    try {
      return requireMediaFile(projectsDir, [...project, "过程", "媒体", "代理", `${stem}.mp4`]);
    } catch (error) {
      if (error.status !== 404) throw error;
    }
  }
  return requireMediaFile(projectsDir, [...project, ...parts]);
}

function requireMediaFile(base, parts) {
  const file = localPath(base, parts);
  if (!fs.statSync(file).isFile()) fail(404, "媒体文件不存在");
  return file;
}

function writeJson(file, data) {
  const temporary = path.join(path.dirname(file), `.${path.basename(file)}.${randomUUID()}.tmp`);
  try {
    fs.writeFileSync(temporary, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
    fs.renameSync(temporary, file);
  } finally {
    fs.rmSync(temporary, { force: true });
  }
}

async function readJsonBody(req) {
  if (!/^application\/json(?:\s*;|\s*$)/i.test(req.headers["content-type"] ?? "")) {
    fail(400, "请以 application/json 提交数据");
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 4 * 1024 * 1024) {
      req.resume();
      fail(413, "请求体过大");
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    fail(400, "请求不是有效的 JSON");
  }
}

function readEpisodeJson(parts, label) {
  const file = localPath(projectsDir, parts);
  if (!fs.statSync(file).isFile()) fail(400, `${label}路径必须指向文件`);
  try {
    return { file, data: JSON.parse(fs.readFileSync(file, "utf8")) };
  } catch (error) {
    if (error instanceof SyntaxError) fail(400, `${label}不是有效的 JSON`);
    throw error;
  }
}

function reviewVersions(project) {
  const versions = reviewVideoDirs.flatMap(dir => {
    const folder = localPath(projectsDir, [...project, dir], { missingLeaf: true });
    if (!fs.existsSync(folder)) return [];
    if (!fs.statSync(folder).isDirectory()) fail(400, dir + "必须是目录");
    return fs.readdirSync(folder, { withFileTypes: true })
      .filter(entry => entry.isFile() && !entry.name.startsWith("._") && /\.mp4$/i.test(entry.name))
      .map(({ name }) => {
        const id = dir + "/" + name;
        const file = requireMediaFile(projectsDir, [...project, ...relativeParts(id)]);
        const { mtimeMs, size } = fs.statSync(file);
        return { id, name, dir, mtimeMs, size };
      });
  });
  return versions.sort((a, b) => b.mtimeMs - a.mtimeMs || a.id.localeCompare(b.id))
    .map((video, index) => ({ ...video, isLatest: index === 0 }));
}

function reviewProjects() {
  const projects = fs.readdirSync(projectsDir, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && !/^[._]/.test(entry.name))
    .map(entry => entry.name).sort().reverse();
  let active = null;
  try {
    const target = path.resolve(publicDir, fs.readlinkSync(path.join(publicDir, "active")));
    const name = path.basename(target);
    if (target === path.join(projectsDir, name) && projects.includes(name)) active = name;
  } catch (error) {
    if (!["ENOENT", "EINVAL"].includes(error.code)) throw error;
  }
  return { active, projects };
}

function reviewContext(project) {
  try {
    const { data: script } = readEpisodeJson([...project, "过程", scriptName], "剧本");
    const { data: timeline } = readEpisodeJson([...project, ...relativeParts(script?.timeline)], "口播时间轴");
    const shots = episodeShotRanges(script, timeline)
      .map(({ shot, from, to }) => ({ id: shot.id, from, to, camera: shot.camera, note: shot.note }));
    return { shots };
  } catch (error) {
    if (error.status === 404) return { shots: [] };
    if (error.status) throw error;
    fail(400, "无法计算镜头时间轴：" + error.message);
  }
}

function reviewVideoParts(requested) {
  const parts = relativeParts(requested);
  if (parts.length !== 2 || !reviewVideoDirs.includes(parts[0]) ||
      parts[1].startsWith("._") || !/\.mp4$/i.test(parts[1])) {
    fail(400, "只能读取当期输出或交付的 MP4");
  }
  return parts;
}

function reviewJpeg(value) {
  const match = typeof value === "string" && /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  const bytes = match && Buffer.from(match[1], "base64");
  if (!bytes || bytes.length < 5 || bytes.toString("base64") !== match[1] ||
      bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff ||
      bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) fail(400, "截图必须是 JPEG DataURL");
  return bytes;
}

function cleanReviewMark(item) {
  const { kind, x, y, w, h } = item ?? {};
  const unit = value => Number.isFinite(value) && value >= 0 && value <= 1;
  if (!["point", "box"].includes(kind) || !unit(x) || !unit(y)) fail(400, "标注坐标不合法");
  if (kind === "box") {
    if (!unit(w) || !unit(h) || !w || !h || x + w > 1 + 1e-6 || y + h > 1 + 1e-6) fail(400, "标注框超出画面");
    return { kind, x, y, w: Math.min(w, 1 - x), h: Math.min(h, 1 - y) };
  }
  if (w !== undefined || h !== undefined) fail(400, "只有矩形标注可以保存尺寸");
  return { kind, x, y };
}

function cleanReviewNote(note) {
  const { id, targetFile, frame, timecode, shotId = null, kind, x, y, w, h, marks, tag = "", text, status } = note ?? {};
  if (typeof id !== "string" || !/^[\w-]{1,128}$/.test(id) ||
      !Number.isSafeInteger(frame) || frame < 0 ||
      typeof timecode !== "string" || !timecode.trim() ||
      (shotId !== null && (typeof shotId !== "string" || !shotId.trim())) ||
      (tag !== "" && !reviewTags.includes(tag)) || typeof text !== "string" || !text.trim() ||
      !reviewStatus.includes(status)) {
    fail(400, "审片意见字段不合法");
  }
  reviewVideoParts(targetFile);
  if (marks !== undefined) {
    if (!Array.isArray(marks) || marks.length > 20) fail(400, "标注列表不合法");
    const cleanMarks = marks.map(cleanReviewMark);
    if (!cleanMarks.length) {
      return { id, targetFile, frame, timecode, shotId, kind: "none", tag, text, status };
    }
    const [first] = cleanMarks;
    return {
      id, targetFile, frame, timecode, shotId,
      ...first,
      ...(cleanMarks.length > 1 ? { marks: cleanMarks } : {}),
      tag, text, status,
    };
  }
  if (!["none", "point", "box"].includes(kind)) fail(400, "审片意见标注类型不合法");
  if (kind === "none") {
    if (x !== undefined || y !== undefined || w !== undefined || h !== undefined) fail(400, "无标注意见不能带坐标");
    return { id, targetFile, frame, timecode, shotId, kind: "none", tag, text, status };
  }
  const single = cleanReviewMark({ kind, x, y, w, h });
  return { id, targetFile, frame, timecode, shotId, ...single, tag, text, status };
}

function saveReviewNotes(project, submitted, existing) {
  const prior = new Map(existing.notes.map(note => [note.id, note]));
  let requested = submitted?.notes;
  if (submitted?.op === "add") {
    if (!submitted.note || prior.has(submitted.note.id)) fail(409, "意见 ID 已存在或缺失");
    requested = [...existing.notes, { ...submitted.note,
      screenshotDataUrl: submitted.screenshotDataUrl ?? submitted.note.screenshotDataUrl }];
  } else if (submitted?.op === "status" || submitted?.op === "delete") {
    if (!prior.has(submitted.id)) fail(404, "审片意见不存在");
    requested = submitted.op === "delete" ? existing.notes.filter(note => note.id !== submitted.id)
      : existing.notes.map(note => note.id === submitted.id ? { ...note, status: submitted.status } : note);
  } else if (submitted?.op !== undefined) {
    fail(400, "审片操作不支持");
  }
  if (!Array.isArray(requested) || (submitted.version ?? 1) !== 1 || (submitted.fps ?? reviewFps) !== reviewFps) {
    fail(400, "审片意见列表结构不合法");
  }
  const latest = reviewVersions(project)[0]?.id;
  const ids = new Set();
  const screenshots = new Map();
  const now = new Date().toISOString();
  const notes = requested.map(raw => {
    const note = cleanReviewNote(raw);
    if (ids.has(note.id)) fail(400, "审片意见 ID 重复");
    ids.add(note.id);
    const old = prior.get(note.id);
    if (old) {
      if (note.targetFile !== old.targetFile || raw.screenshotDataUrl !== undefined ||
          (raw.screenshot !== undefined && raw.screenshot !== old.screenshot)) {
        fail(400, "已有意见的目标视频和截图固定");
      }
      const previous = cleanReviewNote(old);
      if (note.targetFile !== latest && !isDeepStrictEqual(note, { ...previous, status: note.status })) {
        fail(409, "历史版本只允许更新意见状态或删除");
      }
      return { ...old, ...note, updatedAt: isDeepStrictEqual(note, previous) ? old.updatedAt : now };
    }
    if (note.targetFile !== latest) fail(409, "只有当前最新版本可以新增意见");
    if (raw.screenshot !== undefined) fail(400, "请上传截图 DataURL");
    if (raw.screenshotDataUrl !== undefined) {
      const name = note.id + ".jpg";
      screenshots.set(name, reviewJpeg(raw.screenshotDataUrl));
      note.screenshot = ["过程", reviewShotsDir, name].join("/");
    }
    return { ...note, createdAt: now, updatedAt: now };
  });
  const parts = [...project, "过程"];
  const processDir = localPath(projectsDir, parts, { missingLeaf: true });
  if (!fs.existsSync(processDir)) fs.mkdirSync(processDir);
  const file = localPath(projectsDir, [...parts, reviewNotesName], { missingLeaf: true });
  const written = [];
  const data = { version: 1, fps: reviewFps, notes };
  try {
    if (screenshots.size) {
      const folder = localPath(projectsDir, [...parts, reviewShotsDir], { missingLeaf: true });
      if (!fs.existsSync(folder)) fs.mkdirSync(folder);
      for (const [name, bytes] of screenshots) {
        const target = localPath(projectsDir, [...parts, reviewShotsDir, name], { missingLeaf: true });
        if (fs.existsSync(target)) fail(409, "截图 ID 已存在");
        const descriptor = fs.openSync(target, "wx");
        written.push(target);
        try {
          fs.writeFileSync(descriptor, bytes);
        } finally {
          fs.closeSync(descriptor);
        }
      }
    }
    writeJson(file, data);
  } catch (error) {
    for (const target of written) fs.rmSync(target, { force: true });
    throw error;
  }
  return data;
}

async function reviewApi(req, res, url) {
  const route = url.pathname.slice("/api/review/".length);
  const media = ["video", "screenshot"].includes(route);
  if (!["projects", "versions", "video", "context", "notes", "screenshot"].includes(route)) fail(404, "接口不存在");
  const post = req.method === "POST" && route === "notes";
  if (req.method !== "GET" && !post && !(media && req.method === "HEAD")) fail(405, "请求方法不支持");
  localPath(root, ["项目"]);
  if (route === "projects") return json(res, 200, reviewProjects());
  const project = relativeParts(url.searchParams.get("project"));
  if (project.length !== 1 || /^[._]/.test(project[0])) fail(400, "请选择单个期目录");
  if (!fs.statSync(localPath(projectsDir, project)).isDirectory()) fail(404, "期目录不存在");
  if (route === "versions") return json(res, 200, reviewVersions(project));
  if (route === "context") return json(res, 200, reviewContext(project));
  const requested = url.searchParams.get("file");
  if (route === "video") {
    return serveFile(req, res, requireMediaFile(projectsDir, [...project, ...reviewVideoParts(requested)]), true);
  }
  if (route === "screenshot") {
    const parts = relativeParts(requested);
    if (parts.length !== 3 || parts[0] !== "过程" || parts[1] !== reviewShotsDir || !/\.(jpg|png)$/i.test(parts[2])) {
      fail(400, "只能读取当期审片截图");
    }
    return serveFile(req, res, requireMediaFile(projectsDir, [...project, ...parts]), true);
  }
  const submitted = post ? await readJsonBody(req) : undefined;
  let existing = { version: 1, fps: reviewFps, notes: [] };
  try {
    existing = readEpisodeJson([...project, "过程", reviewNotesName], "审片意见").data;
  } catch (error) {
    if (error.status !== 404) throw error;
  }
  if (existing?.version !== 1 || existing.fps !== reviewFps || !Array.isArray(existing.notes)) {
    fail(400, "已有审片意见文件结构不合法");
  }
  return json(res, 200, post ? saveReviewNotes(project, submitted, existing) : existing);
}

// 剧本字段与 src/script/types.ts 保持一致。
function validateScript(script, timeline) {
  const record = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const cue = value => Number.isSafeInteger(value) && value >= 1;
  const optional = (value, check) => value === undefined || check(value);
  const ids = new Set();
  if (script?.version !== 1 || !record(script.tool) || typeof script.tool.name !== "string") {
    fail(400, "剧本版本或工具字段不合法");
  }
  if (script.tool.logo !== undefined) relativeParts(script.tool.logo);
  if (script.intro !== undefined) {
    if (!record(script.intro) || !["none", "video", "placeholder"].includes(script.intro.mode)) {
      fail(400, "片头配置不合法");
    }
    if (script.intro.mode === "video") relativeParts(script.intro.src);
  }
  if (script.theme !== undefined) {
    if (!record(script.theme)) fail(400, "主题配置不合法");
    if (script.theme.background !== undefined) relativeParts(script.theme.background);
    if (script.theme.bgm !== undefined) relativeParts(script.theme.bgm);
  }
  relativeParts(script.timeline);

  for (const [part, voice] of [[script.hook, "voice-hook"], [script.body, "voice-body"]]) {
    if (part?.voice !== voice || !Array.isArray(part.shots)) fail(400, `剧本段落不合法（${voice}）`);
    const cues = timeline?.parts?.find(item => item.id === voice)?.cues;
    for (const shot of part.shots) {
      if (!record(shot) || typeof shot.id !== "string" || !shot.id.trim() || ids.has(shot.id) ||
          !cue(shot.startCue) || !optional(shot.offsetFrames, Number.isSafeInteger) ||
          !Number.isFinite(shot.sourceStart) || !optional(shot.freeze, value => typeof value === "boolean") ||
          !optional(shot.seamless, value => typeof value === "boolean") ||
          !optional(shot.fitWindow, value => typeof value === "boolean") ||
          !["2d-push", "2d-sweep", "3d-overview", "3d-sweep"].includes(shot.camera) ||
          typeof shot.note !== "string" || !optional(shot.effects, Array.isArray)) {
        fail(400, "镜头字段不合法或 ID 重复");
      }
      ids.add(shot.id);
      relativeParts(shot.source);
      for (const effect of shot.effects ?? []) {
        if (!record(effect) || !["highlight-box", "spotlight", "highlighter", "dim", "bubble", "sticker", "pop-cards", "blur-region"].includes(effect.type) ||
            !optional(effect.atCue, cue)) fail(400, `镜头 ${shot.id} 的效果类型或触发句不合法`);
        const fields = ["type", "atCue"];
        if (effect.type === "dim") {
          fields.push("untilCue");
          if (!optional(effect.untilCue, cue)) fail(400, "压暗结束句不合法");
        } else if (effect.type === "blur-region") {
          fields.push("rect", "blurPx", "untilCue");
          if (!optional(effect.untilCue, cue)) fail(400, "区域模糊结束句不合法");
        } else if (effect.type === "bubble") {
          fields.push("text", "style");
          if (typeof effect.text !== "string" || !["green-left", "blue-right"].includes(effect.style)) {
            fail(400, "气泡文字或样式不合法");
          }
        } else if (effect.type === "sticker") {
          fields.push("image");
          relativeParts(effect.image);
        }
        if (effect.type === "pop-cards") {
          fields.push("cards", "untilCue");
          if (!Array.isArray(effect.cards) || !effect.cards.length || effect.cards.some(card =>
            !record(card) || typeof card.label !== "string" || !card.label.trim() ||
            !optional(card.sub, value => typeof value === "string") ||
            !optional(card.icon, value => ["phone", "desktop"].includes(value))
          )) fail(400, `镜头 ${shot.id} 的弹出卡片无效，请检查卡片列表、标题、副标题和图标`);

          for (const key of ["atCue", "untilCue"]) {
            if (!optional(effect[key], value => cue(value) &&
                (!timeline || cues?.some(item => item.index === value)))) {
              fail(400, `镜头 ${shot.id} 的弹出卡片 ${key} 在本段不存在`);
            }
          }
        }
        if (Object.keys(effect).some(key => !fields.includes(key))) fail(400, "效果包含未定义字段");
      }
    }
  }
}

function fixedScriptFields(script) {
  const fixedPart = part => ({
    ...part,
    shots: part.shots.map(({ camera, effects, note, ...fixed }) => fixed),
  });
  return { ...script, hook: fixedPart(script.hook), body: fixedPart(script.body) };
}

async function scriptApi(req, res, project, isTimeline) {
  const submitted = req.method === "POST" ? await readJsonBody(req) : undefined;
  if (req.method === "POST") validateScript(submitted);
  const { file, data } = readEpisodeJson([...project, "过程", scriptName], "剧本");
  if (isTimeline) {
    const timeline = readEpisodeJson([...project, ...relativeParts(data?.timeline)], "口播时间轴");
    return json(res, 200, timeline.data);
  }
  if (req.method === "GET") return json(res, 200, data);

  validateScript(data);
  if (!isDeepStrictEqual(fixedScriptFields(submitted), fixedScriptFields(data))) {
    fail(400, "剧本只允许修改镜头类型、效果和说明");
  }
  const hasTimedPopCards = [submitted.hook, submitted.body].some(part => part.shots.some(shot =>
    shot.effects?.some(effect => effect.type === "pop-cards" &&
      (effect.atCue !== undefined || effect.untilCue !== undefined))
  ));
  if (hasTimedPopCards) {
    const timeline = readEpisodeJson([...project, ...relativeParts(data.timeline)], "口播时间轴");
    validateScript(submitted, timeline.data);
  }
  writeJson(file, submitted);
  return json(res, 200, submitted);
}

function serveFile(req, res, file, strictRange = false) {
  const { size } = fs.statSync(file);
  const mime = MIME[path.extname(file).toLowerCase()];
  const headers = {
    "content-type": (!strictRange || /^(video|audio|image)\//.test(mime ?? "") && mime !== MIME[".svg"] ? mime : undefined)
      ?? "application/octet-stream",
    "x-content-type-options": "nosniff",
    "accept-ranges": "bytes",
    "cache-control": "no-store",
  };
  let range;
  if (req.headers.range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
    if (match && (match[1] || match[2])) {
      const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
      const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
      if (start <= end && start < size) range = { start, end };
    }
    if (!range && strictRange) {
      res.writeHead(416, { ...headers, "content-range": `bytes */${size}` });
      return res.end();
    }
  }
  if (range) {
    headers["content-range"] = `bytes ${range.start}-${range.end}/${size}`;
  }
  headers["content-length"] = range ? range.end - range.start + 1 : size;
  res.writeHead(range ? 206 : 200, headers);
  if (req.method === "HEAD") return res.end();

  const stream = fs.createReadStream(file, range);
  stream.on("error", error => res.destroy(error));
  res.on("close", () => stream.destroy());
  stream.pipe(res);
}

const localPages = new Map([
  ["/mark", "mark/index.html"],
  ["/mark/", "mark/index.html"],
  ["/mark/app.js", "mark/app.js"],
  ["/mark/shots.js", "mark/shots.js"],
  ["/mark/style.css", "mark/style.css"],
  ["/review", "review/index.html"],
  ["/review/", "review/index.html"],
  ["/review/app.js", "review/app.js"],
  ["/review/style.css", "review/style.css"],
  ["/camera", "camera/index.html"],
  ["/camera/", "camera/index.html"],
  ["/camera/style.css", "camera/style.css"],
  ["/generated/camera.js", "generated/camera.js"],
]);

const cameraPresetsFile = path.join(here, "camera", "presets.json");

function listCameraAssets() {
  const activeLink = path.join(publicDir, "active");
  let activeProject = null;
  let activeRoot = null;
  try {
    const target = fs.realpathSync(activeLink);
    if (fs.statSync(target).isDirectory()) {
      activeRoot = target;
      activeProject = path.basename(target);
    }
  } catch {
    return { activeProject: null, assets: [] };
  }
  if (!activeRoot) return { activeProject: null, assets: [] };

  const visualExt = /\.(png|jpe?g|webp|mp4|mov|webm)$/i;
  const videoExt = /\.(mp4|mov|webm)$/i;
  const scanGroups = [
    { rel: ["素材"], group: "素材" },
    { rel: ["过程", "媒体"], group: "过程/媒体" },
  ];
  const assets = [];
  for (const { rel, group } of scanGroups) {
    const folder = path.join(activeRoot, ...rel);
    if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) continue;
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      if (!entry.isFile() || entry.name.startsWith("._") || !visualExt.test(entry.name)) continue;
      assets.push({
        path: ["active", ...rel, entry.name].join("/"),
        name: entry.name,
        group,
        isVideo: videoExt.test(entry.name),
      });
    }
  }
  assets.sort((a, b) => Number(b.isVideo) - Number(a.isVideo) || a.path.localeCompare(b.path));
  return { activeProject, assets };
}

function readCameraPresets() {
  if (!fs.existsSync(cameraPresetsFile)) return { version: 1, presets: [] };
  try {
    const data = JSON.parse(fs.readFileSync(cameraPresetsFile, "utf8"));
    return { version: 1, presets: Array.isArray(data?.presets) ? data.presets : [] };
  } catch {
    fail(500, "预设库文件格式异常");
  }
}

function validateCameraPreset(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) fail(400, "预设对象不合法");
  const { presetId, name, usageNote, spec } = raw;
  if (typeof presetId !== "string" || !/^[a-z0-9_-]{1,80}$/i.test(presetId)) {
    fail(400, "presetId 仅允许字母、数字、下划线或短横线");
  }
  if (typeof name !== "string" || !name.trim()) fail(400, "预设名称不能为空");
  if (!spec || typeof spec !== "object" || !Array.isArray(spec.keyframes) || spec.keyframes.length < 2) {
    fail(400, "spec 必须包含至少 2 个关键帧");
  }
  return {
    ...raw,
    schemaVersion: "camera-workbench/v1",
    presetId: presetId.trim().toLowerCase(),
    name: name.trim(),
    usageNote: typeof usageNote === "string" ? usageNote.trim() : "",
    tags: Array.isArray(raw.tags) ? raw.tags.filter(t => typeof t === "string") : [],
    updatedAt: new Date().toISOString(),
  };
}

async function cameraApi(req, res, url) {
  const route = url.pathname.slice("/api/camera/".length);
  if (route === "assets") {
    if (req.method !== "GET") fail(405, "请求方法不支持");
    return json(res, 200, listCameraAssets());
  }
  if (route === "presets") {
    const store = readCameraPresets();
    if (req.method === "GET") return json(res, 200, store);
    requireLocalReview(req, res);
    if (req.method === "POST") {
      const submitted = validateCameraPreset(await readJsonBody(req));
      const rest = store.presets.filter(item => item.presetId !== submitted.presetId);
      const next = { version: 1, presets: [submitted, ...rest] };
      fs.mkdirSync(path.dirname(cameraPresetsFile), { recursive: true });
      writeJson(cameraPresetsFile, next);
      return json(res, 200, next);
    }
    if (req.method === "DELETE") {
      const id = url.searchParams.get("id");
      if (!id) fail(400, "缺少预设 ID");
      const next = { version: 1, presets: store.presets.filter(item => item.presetId !== id) };
      fs.mkdirSync(path.dirname(cameraPresetsFile), { recursive: true });
      writeJson(cameraPresetsFile, next);
      return json(res, 200, next);
    }
    fail(405, "请求方法不支持");
  }
  fail(404, "接口不存在");
}

const assetsManifestFile = path.join(publicDir, "assets-manifest.json");
const validSfxSlots = new Set(["move", "cut", "pop", "dim", "water", "sticker"]);

function readAssetsManifest() {
  if (!fs.existsSync(assetsManifestFile)) {
    return scanPublicAssets({ silent: true });
  }
  try {
    return JSON.parse(fs.readFileSync(assetsManifestFile, "utf8"));
  } catch {
    return scanPublicAssets({ silent: true });
  }
}

async function assetsApi(req, res, url) {
  const route = url.pathname.slice("/api/assets".length).replace(/^\/+/, "");
  if (!route && req.method === "GET") {
    return json(res, 200, readAssetsManifest());
  }
  requireLocalReview(req, res);
  if (route === "rescan" && req.method === "POST") {
    const manifest = scanPublicAssets({ silent: true });
    return json(res, 200, manifest);
  }
  if (route === "defaults" && req.method === "POST") {
    const body = await readJsonBody(req);
    const manifest = readAssetsManifest();
    const knownPaths = new Set((manifest.assets ?? []).map(a => a.path));
    const checkOptionalPath = (val, field) => {
      if (val === null || val === "") return null;
      if (typeof val !== "string" || !knownPaths.has(val)) {
        fail(400, `${field} 指向的素材未在 public/assets-manifest.json 中登记`);
      }
      return val;
    };
    const nextDefaults = {
      background: manifest.defaults?.background ?? null,
      bgm: manifest.defaults?.bgm ?? null,
      introVideo: manifest.defaults?.introVideo ?? null,
      introDurationFrames: manifest.defaults?.introDurationFrames ?? null,
      sfxSlots: { ...(manifest.defaults?.sfxSlots ?? {}) },
    };
    if ("background" in body) nextDefaults.background = checkOptionalPath(body.background, "background");
    if ("bgm" in body) nextDefaults.bgm = checkOptionalPath(body.bgm, "bgm");
    if ("introVideo" in body) {
      nextDefaults.introVideo = checkOptionalPath(body.introVideo, "introVideo");
      const introAsset = nextDefaults.introVideo
        ? (manifest.assets ?? []).find(a => a.path === nextDefaults.introVideo)
        : null;
      nextDefaults.introDurationFrames = introAsset?.durationSec
        ? Math.max(15, Math.round(introAsset.durationSec * 30))
        : (nextDefaults.introVideo ? 90 : null);
    }
    if (body?.sfxSlots && typeof body.sfxSlots === "object") {
      for (const [slot, target] of Object.entries(body.sfxSlots)) {
        if (!validSfxSlots.has(slot)) fail(400, `未知音效槽位：${slot}`);
        nextDefaults.sfxSlots[slot] = checkOptionalPath(target, `sfxSlots.${slot}`);
      }
    }
    const updated = { ...manifest, updatedAt: new Date().toISOString(), defaults: nextDefaults };
    writeJson(assetsManifestFile, updated);
    return json(res, 200, updated);
  }
  if (route === "meta" && req.method === "POST") {
    const body = await readJsonBody(req);
    if (!body || typeof body.path !== "string") fail(400, "缺少素材路径");
    const manifest = readAssetsManifest();
    const item = (manifest.assets ?? []).find(a => a.path === body.path);
    if (!item) fail(404, "素材不存在");
    if (Array.isArray(body.tags)) {
      item.tags = [...new Set(body.tags.map(t => String(t).trim()).filter(Boolean))];
    }
    if (typeof body.note === "string") {
      item.note = body.note.trim();
    }
    manifest.updatedAt = new Date().toISOString();
    writeJson(assetsManifestFile, manifest);
    return json(res, 200, manifest);
  }
  fail(404, "接口不存在");
}

function requireLocalReview(req, res) {
  const { host, origin } = req.headers;
  if (!/^(?:(?:::ffff:)?127\.0\.0\.1|::1)$/.test(req.socket.remoteAddress) ||
      !/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host ?? "") ||
      (origin !== undefined && origin !== "http://" + host)) {
    fail(403, "审片台只接受本机同源请求");
  }
  res.setHeader("cross-origin-resource-policy", "same-origin");
  res.setHeader("x-frame-options", "DENY");
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://localhost");
    if (url.pathname.startsWith("/api/mark/")) return await markApi(req, res, url);
    if (url.pathname.startsWith("/api/camera/")) return await cameraApi(req, res, url);
    if (url.pathname === "/api/assets" || url.pathname.startsWith("/api/assets/")) return await assetsApi(req, res, url);
    const pathname = decodeURIComponent(url.pathname);
    if (pathname === "/review" || pathname.startsWith("/review/") || pathname.startsWith("/api/review/")) {
      requireLocalReview(req, res);
      if (pathname.startsWith("/api/review/")) return await reviewApi(req, res, url);
      if (!localPages.has(pathname)) fail(404, "页面不存在");
    }
    const localPage = localPages.get(pathname);
    if (localPage) return serveFile(req, res, path.join(here, localPage));
    const file = standalone
      ? (cameraOnly ? resolveFile(pathname, { publicOnly: true }) : null)
      : resolveFile(pathname);
    if (!file) {
      res.writeHead(404);
      return res.end("Not Found");
    }
    serveFile(req, res, file);
  } catch (error) {
    if (res.headersSent) return res.destroy();
    const status = error.status ?? (error instanceof URIError ? 400 : 500);
    if (status === 500) console.error(error);
    json(res, status, { error: status === 500 ? "服务器无法完成请求" : error.message });
  }
}).listen(port, standalone ? "localhost" : undefined, () => {
  console.log(cameraOnly ? `3D 运镜工作台已启动：http://localhost:${port}/camera`
    : reviewOnly ? `审片台已启动：http://localhost:${port}/review`
    : markOnly ? `打点页已启动：http://localhost:${port}/mark`
    : `Market 已启动：http://localhost:${port}`);
});
