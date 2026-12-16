/**
 * 扫描仓库 `public/` 下的媒体与字体资产目录，生成/更新 `public/assets-manifest.json`：
 * - 供 Agent 编写剧本、挑选贴纸/音效/底图时直接检索；
 * - 供 `Episode` / `RoughCut` 解析默认底图、BGM、片头视频与 6 个音效槽位；
 * - 供 `npm run market` 本地网页可视化预览、在线试听与槽位绑定。
 *
 * 重跑扫描时会保留用户在既有 `assets-manifest.json` 中手动修改过的 `tags`、`note` 和有效的 `defaults` 绑定。
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const publicDir = path.join(root, "public");
const manifestPath = path.join(publicDir, "assets-manifest.json");

const AUDIO_EXT = new Set([".wav", ".mp3", ".m4a", ".aac", ".flac", ".ogg"]);
const IMAGE_EXT = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif"]);
const VIDEO_EXT = new Set([".webm", ".mov", ".mp4"]);
const FONT_EXT = new Set([".ttf", ".otf", ".woff2"]);

const SCAN_GROUPS = [
  { dir: "bgm", category: "bgm", exts: AUDIO_EXT, defaultTags: ["BGM", "配乐"] },
  { dir: "sfx", category: "sfx", exts: AUDIO_EXT, defaultTags: ["音效"] },
  { dir: "backgrounds", category: "background", exts: IMAGE_EXT, defaultTags: ["底图", "舞台背景"] },
  { dir: "stickers", category: "sticker", exts: IMAGE_EXT, defaultTags: ["贴纸", "前景"] },
  { dir: "intro", category: "intro", exts: VIDEO_EXT, defaultTags: ["片头", "开场"] },
  { dir: "common/fonts", category: "font", exts: FONT_EXT, defaultTags: ["字体"] },
  { dir: "fonts", category: "font", exts: FONT_EXT, defaultTags: ["字体"] },
];

const SFX_SLOTS = ["move", "cut", "pop", "dim", "water", "sticker"];

const BUILTIN_NOTES = {
  "common/fonts/AlibabaPuHuiTi-3-115-Black.ttf": {
    tags: ["字体", "字幕", "气泡", "免费商用"],
    note: "阿里巴巴普惠体 3.0 115 Black（默认字幕与对话气泡粗黑字体）",
  },
  "common/fonts/YouSheBiaoTiHei.ttf": {
    tags: ["字体", "标题", "Hook", "免费商用"],
    note: "优设标题黑（默认 Hook 入场大标题字体）",
  },
};

const toPosix = (p) => p.split(path.sep).join("/");

function walkFiles(baseDir) {
  if (!fs.existsSync(baseDir) || !fs.statSync(baseDir).isDirectory()) return [];
  const results = [];
  for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const full = path.join(baseDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results.sort();
}

let ffprobeAvailable;
function probeMedia(file, category) {
  if (category === "font") return {};
  if (ffprobeAvailable === false) return {};
  const result = spawnSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_entries",
      "stream=width,height,duration:format=duration",
      "-of",
      "json",
      file,
    ],
    { encoding: "utf8" },
  );
  if (result.error && result.error.code === "ENOENT") {
    ffprobeAvailable = false;
    return {};
  }
  ffprobeAvailable = true;
  if (result.status !== 0) return {};
  try {
    const parsed = JSON.parse(result.stdout);
    const streams = parsed.streams ?? [];
    const videoStream = streams.find((s) => Number(s.width) > 0 && Number(s.height) > 0);
    const durations = [
      ...streams.map((s) => Number(s.duration)),
      Number(parsed.format?.duration),
    ].filter((d) => Number.isFinite(d) && d > 0);
    const out = {};
    if (videoStream) {
      out.width = Number(videoStream.width);
      out.height = Number(videoStream.height);
    }
    if (durations.length && ["bgm", "sfx", "intro"].includes(category)) {
      out.durationSec = Number(durations[0].toFixed(2));
    }
    return out;
  } catch {
    return {};
  }
}

function readExistingManifest() {
  if (!fs.existsSync(manifestPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch {
    return null;
  }
}

function makeAssetId(category, relPath) {
  const slug = relPath
    .replace(/\.[^.]+$/, "")
    .replace(/[^a-zA-Z0-9\u4e00-\u9fa5]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
  return `${category}-${slug}`;
}

function autoMatchSfxSlot(slot, sfxAssets) {
  const matchers = {
    move: /快速移动|whoosh|swish|swoosh|嗖|咻|move/i,
    cut: /唰|whip|cut|转场|甩/i,
    pop: /弹出|pop|bubble|提示|click|点击|强调/i,
    dim: /弹出|pop|激活|focus|dim|强调/i,
    water: /水泡|water|liquid|drop|滴/i,
    sticker: /卡通|弹跳|bounce|sticker|贴纸|综艺/i,
  };
  const regex = matchers[slot];
  const hit = sfxAssets.find((item) => regex.test(`${item.path} ${item.tags.join(" ")}`));
  return hit?.path ?? null;
}

export function scanPublicAssets({ silent = false } = {}) {
  const existing = readExistingManifest();
  const prevByPath = new Map((existing?.assets ?? []).map((item) => [item.path, item]));

  const assets = [];
  const seenPaths = new Set();

  for (const group of SCAN_GROUPS) {
    const absGroupDir = path.join(publicDir, group.dir);
    for (const file of walkFiles(absGroupDir)) {
      const ext = path.extname(file).toLowerCase();
      if (!group.exts.has(ext)) continue;
      const relPath = toPosix(path.relative(publicDir, file));
      if (seenPaths.has(relPath)) continue;
      seenPaths.add(relPath);

      const stat = fs.statSync(file);
      const prev = prevByPath.get(relPath);
      const builtin = BUILTIN_NOTES[relPath];

      const relInsideGroup = toPosix(path.relative(absGroupDir, file));
      const subDirs = relInsideGroup.split("/").slice(0, -1).filter(Boolean);
      const inferredTags = [...new Set([...group.defaultTags, ...subDirs, ...(builtin?.tags ?? [])])];

      const probed =
        prev && prev.sizeBytes === stat.size && (prev.durationSec !== undefined || prev.width !== undefined || group.category === "font")
          ? {
              ...(prev.durationSec !== undefined ? { durationSec: prev.durationSec } : {}),
              ...(prev.width !== undefined ? { width: prev.width } : {}),
              ...(prev.height !== undefined ? { height: prev.height } : {}),
            }
          : probeMedia(file, group.category);

      assets.push({
        id: prev?.id ?? makeAssetId(group.category, relPath),
        name: prev?.name ?? path.basename(file, path.extname(file)),
        category: group.category,
        path: relPath,
        ext,
        sizeBytes: stat.size,
        ...probed,
        tags: Array.isArray(prev?.tags) && prev.tags.length ? prev.tags : inferredTags,
        note: prev?.note ?? builtin?.note ?? "",
      });
    }
  }

  const keepIfPresent = (rel) => (typeof rel === "string" && seenPaths.has(rel) ? rel : null);
  const byCategory = (cat) => assets.filter((a) => a.category === cat);

  const prevDefaults = existing?.defaults ?? {};

  const bgmPath = keepIfPresent(prevDefaults.bgm) ?? byCategory("bgm")[0]?.path ?? null;
  const backgroundPath = keepIfPresent(prevDefaults.background) ?? byCategory("background")[0]?.path ?? null;
  const introVideoPath = keepIfPresent(prevDefaults.introVideo) ?? byCategory("intro")[0]?.path ?? null;

  const introAsset = introVideoPath ? assets.find((a) => a.path === introVideoPath) : null;
  const introDurationFrames = introAsset?.durationSec
    ? Math.max(15, Math.round(introAsset.durationSec * 30))
    : (introVideoPath ? (prevDefaults.introDurationFrames ?? 90) : null);

  const sfxAssets = byCategory("sfx");
  const prevSlots = prevDefaults.sfxSlots ?? {};
  const sfxSlots = {};
  for (const slot of SFX_SLOTS) {
    sfxSlots[slot] = keepIfPresent(prevSlots[slot]) ?? autoMatchSfxSlot(slot, sfxAssets);
  }

  const manifest = {
    version: 1,
    updatedAt: new Date().toISOString(),
    defaults: {
      background: backgroundPath,
      bgm: bgmPath,
      introVideo: introVideoPath,
      introDurationFrames,
      sfxSlots,
    },
    assets,
  };

  fs.mkdirSync(publicDir, { recursive: true });
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");

  if (!silent) {
    const summary = ["bgm", "sfx", "background", "sticker", "intro", "font"]
      .map((c) => `${c}=${byCategory(c).length}`)
      .join(", ");
    console.log(`[assets:scan] 已写入 public/assets-manifest.json（共 ${assets.length} 项：${summary}）`);
  }
  return manifest;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  scanPublicAssets();
}
