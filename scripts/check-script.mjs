// 剧本结构和帧号计算需与 src/script/types.ts 保持一致。
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, extname, isAbsolute, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { bodyStartFrame, partEndFrame, shotStartFrame } from "./lib/script-timing.mjs";

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const publicRoot = resolve(repoRoot, "public");

const SCRIPT_VERSION = 1;

const cameras = {
  "2d-push": "2D 推近",
  "2d-sweep": "2D 扫视",
  "3d-overview": "伪 3D 总览",
  "3d-sweep": "伪 3D 扫视",
};
const effects = {
  "highlight-box": "高亮框",
  spotlight: "聚光灯",
  highlighter: "荧光笔",
  dim: "压暗",
  bubble: "对话气泡",
  sticker: "贴纸",
  "pop-cards": "弹出卡片",
  "blur-region": "区域模糊",
};
const errors = [];
const warnings = [];
const rows = [];
const videoDurations = new Map();
const ids = new Set();

const isObject = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
const isText = (value) => typeof value === "string" && value.trim().length > 0;
const isCue = (value) => Number.isSafeInteger(value) && value > 0;
const textUnits = (value) =>
  Array.from(value.trim()).reduce((sum, ch) => sum + (/[\x20-\x7e]/.test(ch) ? 0.6 : 1), 0);

function projectFile(root, name, field, extensions) {
  return assetOrProjectFile(root, name, field, extensions, []);
}

function assetOrProjectFile(root, name, field, extensions, publicPrefixes = []) {
  if (!isText(name) || isAbsolute(name)) {
    errors.push(`${field} 必须是非空的相对路径`);
    return;
  }
  const usePublic = publicPrefixes.some((prefix) => name.startsWith(prefix + "/"));
  const base = usePublic ? publicRoot : root;
  const file = resolve(base, name);
  const location = relative(base, file);
  if (!location || location === ".." || location.startsWith(".." + sep)) {
    errors.push(`${field} 路径越界：${name}`);
    return;
  }
  if (extensions && !extensions.includes(extname(file).toLowerCase())) {
    errors.push(`${field} 文件扩展名须为 ${extensions.join("、")}：${name}`);
    return;
  }
  try {
    if (statSync(file).isFile()) return file;
  } catch {
    // 下方统一报告
  }
  errors.push(`${field} 文件不存在或不可访问：${name}`);
}

function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch (error) {
    errors.push(`无法读取 JSON ${file}：${error.message}`);
  }
}

function readVoicePart(timeline, id) {
  const matches = timeline.parts.filter((part) => part?.id === id);
  const part = matches[0];
  if (matches.length !== 1 || !isCue(part.durationFrames) || !Array.isArray(part.cues)) {
    errors.push(`时间轴需要一份有效的 ${id} 段（含正整数 durationFrames 和 cues 数组）`);
    return;
  }
  const cues = new Map();
  for (const cue of part.cues) {
    if (!isObject(cue) || !isCue(cue.index) || cues.has(cue.index) || !isText(cue.text)
        || !Number.isSafeInteger(cue.startFrame) || !Number.isSafeInteger(cue.endFrame)
        || cue.startFrame < 0 || cue.endFrame < cue.startFrame || cue.endFrame > part.durationFrames) {
      errors.push(`时间轴 ${id} 有重复或无效的口播句：${JSON.stringify(cue)}`);
      continue;
    }
    cues.set(cue.index, cue);
    if (textUnits(cue.text) > 12) {
      warnings.push(`时间轴 ${id} 第 ${cue.index} 句字幕偏长（"${cue.text}"），在 756px 安全宽度内可能换行，建议断句控制在 12 字以内`);
    }
  }
  return { durationFrames: part.durationFrames, cues };
}

function checkCue(cues, value, field) {
  if (!isCue(value) || !cues.has(value)) {
    errors.push(`${field}=${value} 在本段不存在`);
    return;
  }
  return cues.get(value).startFrame;
}

function checkEffect(root, effect, cues, field) {
  if (!isObject(effect) || !isText(effect.type) || !Object.hasOwn(effects, effect.type)) {
    errors.push(`${field}.type 非法`);
    return;
  }
  const allowed = ["type", "atCue"];
  const at = "atCue" in effect ? checkCue(cues, effect.atCue, field + ".atCue") : undefined;
  if (effect.type === "dim" || effect.type === "pop-cards") {
    allowed.push("untilCue");
    if (effect.type === "pop-cards") {
      allowed.push("stagger");
      if ("stagger" in effect && (!Number.isInteger(effect.stagger) || effect.stagger < 0)) {
        errors.push(`${field}.stagger 必须是非负整数帧`);
      }
    }
    if ("untilCue" in effect) checkCue(cues, effect.untilCue, field + ".untilCue");
  } else if (effect.type === "blur-region") {
    allowed.push("rect", "blurPx", "untilCue");
    if ("untilCue" in effect) checkCue(cues, effect.untilCue, field + ".untilCue");
    const r = effect.rect;
    if (
      !isObject(r) ||
      typeof r.x !== "number" ||
      typeof r.y !== "number" ||
      typeof r.w !== "number" ||
      typeof r.h !== "number" ||
      r.w <= 0 ||
      r.h <= 0
    ) {
      errors.push(`${field}.rect 必须是含正宽高 {x,y,w,h} 的归一化矩形`);
    }
    if ("blurPx" in effect && (typeof effect.blurPx !== "number" || effect.blurPx <= 0)) {
      errors.push(`${field}.blurPx 必须是正数`);
    }
  } else if (effect.type === "bubble") {
    allowed.push("text", "style");
    if (!isText(effect.text)) errors.push(`${field}.text 必须是非空文本`);
    else if (textUnits(effect.text) > 5) {
      warnings.push(`${field}.text（"${effect.text}"）超过 5 字等效宽度，建议精简为 2–5 字短词以保持安全区内字号饱满`);
    }
    if (!["green-left", "blue-right"].includes(effect.style)) errors.push(`${field}.style 非法`);
  } else if (effect.type === "sticker") {
    allowed.push("image");
    assetOrProjectFile(root, effect.image, field + ".image", [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif"], ["stickers"]);
  }
  if (effect.type === "pop-cards") {
    allowed.push("cards");
    if (!Array.isArray(effect.cards) || effect.cards.length === 0) {
      errors.push(`${field}.cards 必须是非空数组`);
    } else {
      if (effect.cards.length > 4) {
        warnings.push(`${field}.cards 数量为 ${effect.cards.length}（建议 1–4 张），过多会压缩安全区内卡片可读性`);
      }
      effect.cards.forEach((card, index) => {
        const cardField = `${field}.cards[${index}]`;
        if (!isObject(card) || !isText(card.label)) errors.push(`${cardField}.label 必须是非空文本`);
        else if (textUnits(card.label) > 6) {
          warnings.push(`${cardField}.label（"${card.label}"）偏长，建议控制在 6 字以内以免超出卡片安全宽度`);
        }
        if (!isObject(card)) return;
        if ("sub" in card && typeof card.sub !== "string") errors.push(`${cardField}.sub 必须是文本`);
        if ("icon" in card && !["phone", "desktop"].includes(card.icon)) errors.push(`${cardField}.icon 非法`);
        if ("image" in card) assetOrProjectFile(root, card.image, `${cardField}.image`, [".png", ".jpg", ".jpeg", ".webp"], ["stickers"]);
        if ("frameless" in card && typeof card.frameless !== "boolean") errors.push(`${cardField}.frameless 必须是布尔值`);
      });
    }
  }
  for (const key of Object.keys(effect)) {
    if (!allowed.includes(key)) errors.push(`${field}.${key} 不属于 ${effect.type} 效果`);
  }
  return at;
}

function checkVideo(file, shot, seconds, field) {
  if (!videoDurations.has(file)) {
    const probe = spawnSync("ffprobe", [
      "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=duration:format=duration",
      "-of", "json", file,
    ], { encoding: "utf8" });
    let duration;
    if (probe.status === 0) {
      try {
        const { streams, format } = JSON.parse(probe.stdout);
        if (streams?.length) {
          duration = [streams[0].duration, format?.duration].map(Number).find((value) => value > 0 && Number.isFinite(value));
        }
      } catch {
        // 下方统一报告探测失败。
      }
    }
    if (duration === undefined) {
      errors.push(`ffprobe 无法读取视频时长：${shot.source}（${probe.error?.message || probe.stderr?.trim() || "缺少有效的视频时长"}）`);
    }
    videoDurations.set(file, duration);
  }
  const duration = videoDurations.get(file);
  if (duration === undefined) return;
  if (shot.sourceStart >= duration) {
    warnings.push(`${field} 的 sourceStart 已超出视频可用范围（${duration.toFixed(3)} 秒），请先选取有效起点再使用 freeze`);
  } else if (!shot.freeze && shot.sourceStart + seconds > duration + 1e-6) {
    warnings.push(`${field} 播放至 ${(shot.sourceStart + seconds).toFixed(3)} 秒，超过视频时长 ${duration.toFixed(3)} 秒，可用 freeze 定格`);
  }
}

function checkPart(root, script, part, voice, name, timelinePart, baseFrame, fps) {
  if (!isObject(part) || part.voice !== voice || !Array.isArray(part.shots) || !part.shots.length) {
    errors.push(`${name} 必须指定 voice=${voice} 并包含至少一个镜头`);
    return;
  }
  if (!timelinePart) return;
  const { cues, durationFrames } = timelinePart;
  const partEnd = partEndFrame(durationFrames, voice, script);
  let previousCue = 0;
  const shots = part.shots.map((shot, index) => {
    const field = `${name}.shots[${index}]`;
    if (!isObject(shot)) {
      errors.push(`${field} 必须是镜头对象`);
      return;
    }
    if (!isText(shot.id)) errors.push(`${field}.id 必须是非空文本`);
    else if (ids.has(shot.id)) errors.push(`镜头 id 重复：${shot.id}`);
    else ids.add(shot.id);

    const cueFrame = checkCue(cues, shot.startCue, field + ".startCue");
    if (isCue(shot.startCue)) {
      if (shot.startCue < previousCue) errors.push(`${field}.startCue 递减`);
      previousCue = shot.startCue;
    }
    const validOffset = !("offsetFrames" in shot) || Number.isSafeInteger(shot.offsetFrames);
    if (!validOffset) errors.push(`${field}.offsetFrames 必须是整数`);
    const start = cueFrame === undefined || !validOffset
      ? undefined
      : shotStartFrame(index, cueFrame, shot.offsetFrames);
    if (start !== undefined && start >= durationFrames) errors.push(`${field} 起点 ${start} 超出本段`);

    const file = projectFile(root, shot.source, field + ".source", [".mp4", ".png"]);
    const validSourceStart = Number.isFinite(shot.sourceStart) && shot.sourceStart >= 0;
    if (!validSourceStart) errors.push(`${field}.sourceStart 必须是非负秒数`);
    if ("freeze" in shot && typeof shot.freeze !== "boolean") errors.push(`${field}.freeze 必须是布尔值`);
    if ("seamless" in shot && typeof shot.seamless !== "boolean") errors.push(`${field}.seamless 必须是布尔值`);
    if ("fitWindow" in shot && typeof shot.fitWindow !== "boolean") errors.push(`${field}.fitWindow 必须是布尔值`);
    if (!isText(shot.camera) || !Object.hasOwn(cameras, shot.camera)) errors.push(`${field}.camera 非法：${shot.camera}`);
    if (!isText(shot.note)) errors.push(`${field}.note 必须是非空文本`);

    const shotEffects = Array.isArray(shot.effects) ? shot.effects : [];
    if ("effects" in shot && !Array.isArray(shot.effects)) errors.push(`${field}.effects 必须是数组`);
    const effectFrames = shotEffects.map((effect, i) => checkEffect(root, effect, cues, `${field}.effects[${i}]`));
    return { shot, field, start, file, validSourceStart, shotEffects, effectFrames };
  });

  shots.forEach((entry, index) => {
    if (entry?.start === undefined) return;
    const { shot, field, start, file, validSourceStart, shotEffects, effectFrames } = entry;
    const next = shots[index + 1];
    const end = index === shots.length - 1 ? partEnd : next?.start;
    if (end === undefined) return;
    const frames = end - start;
    if (frames <= 0) {
      errors.push(`${field} 起止帧 ${start}–${end} 无效，镜头起点必须严格递增且时长须大于 0`);
      return;
    }
    const seconds = frames / fps;
    if (file && extname(file).toLowerCase() === ".mp4" && validSourceStart) checkVideo(file, shot, seconds, field);
    if (next && isText(shot.source) && next.shot.source === shot.source && extname(shot.source).toLowerCase() === ".mp4"
        && validSourceStart && next.validSourceStart && !shot.freeze && !next.shot.freeze) {
      const expected = shot.sourceStart + seconds;
      const differenceInFrames = Math.abs(next.shot.sourceStart - expected) * fps;
      if (differenceInFrames > 1 + 1e-9) {
        warnings.push(`镜头 ${next.shot.id} 与 ${shot.id} 使用同一录屏，是否应接着播放？建议 ${next.shot.id}.sourceStart = ${expected.toFixed(3)} 秒（当前 ${next.shot.sourceStart} 秒）`);
      }
    }
    if (frames > 120 && !effectFrames.some((frame) => frame >= start && frame < end)) {
      warnings.push(`镜头 ${shot.id} 持续 ${frames} 帧，画面可能停留过久`);
    }
    rows.push([
      name === "hook" ? "开场" : "正片", shot.id, `${baseFrame + start}–${baseFrame + end}`,
      seconds.toFixed(2), shot.source, cameras[shot.camera],
      shotEffects.map((effect) => Object.hasOwn(effects, effect?.type) ? effects[effect.type] : "非法效果").join("、") || "—",
    ]);
  });
}

function checkIntroAndTheme(root, script) {
  let manifest;
  const manifestPath = resolve(publicRoot, "assets-manifest.json");
  if (existsSync(manifestPath)) {
    try {
      manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    } catch {
      manifest = undefined;
    }
  }

  if ("intro" in script && script.intro !== undefined) {
    const intro = script.intro;
    if (!isObject(intro) || !["none", "video", "placeholder"].includes(intro.mode)) {
      errors.push('intro.mode 须为 "none"、"video" 或 "placeholder"');
    } else if (intro.mode === "video") {
      assetOrProjectFile(root, intro.src, "intro.src", [".webm", ".mov", ".mp4"], ["intro"]);
      if ("durationInFrames" in intro && (!Number.isInteger(intro.durationInFrames) || intro.durationInFrames <= 0)) {
        errors.push("intro.durationInFrames 必须是正整数帧");
      }
      if ("overlapFrames" in intro && (!Number.isInteger(intro.overlapFrames) || intro.overlapFrames < 0)) {
        errors.push("intro.overlapFrames 必须是非负整数帧");
      }
    }
  } else if (!manifest?.defaults?.introVideo) {
    warnings.push(
      '当前未配置自定义片头（script.intro 未填且 public/intro/ 下无默认片头视频），渲染将展示占位提醒卡。请放入自制片头并在剧本配置 intro，或设 "intro": { "mode": "none" } 关闭片头。',
    );
  }

  if ("theme" in script && script.theme !== undefined) {
    if (!isObject(script.theme)) {
      errors.push("theme 必须是对象");
    } else {
      if (script.theme.background) {
        assetOrProjectFile(root, script.theme.background, "theme.background", [".png", ".jpg", ".jpeg", ".webp"], ["backgrounds", "common"]);
      }
      if (script.theme.bgm) {
        assetOrProjectFile(root, script.theme.bgm, "theme.bgm", [".wav", ".mp3", ".m4a", ".aac", ".flac"], ["bgm", "common"]);
      }
    }
  }

  const hasBgm = Boolean(script.theme?.bgm || manifest?.defaults?.bgm);
  const sfxSlots = manifest?.defaults?.sfxSlots ?? {};
  const hasAnySfx = Object.values(sfxSlots).some(Boolean);
  if (!hasBgm) {
    warnings.push("公共素材库尚未接入 BGM（public/bgm/ 为空），成片将仅包含口播人声；放入音频后运行 npm run assets:scan 即可接入。");
  }
  if (!hasAnySfx) {
    warnings.push("公共素材库尚未接入转场/强调音效（public/sfx/ 为空），成片将静音跳过音效槽位；放入音效后运行 npm run assets:scan 即可接入。");
  }
}

function checkEpisode(root) {
  const script = readJson(resolve(root, "过程/剧本.json"));
  if (!isObject(script)) {
    if (script !== undefined) errors.push("剧本必须是 JSON 对象");
    return;
  }
  if (script.version !== SCRIPT_VERSION) errors.push(`version 必须为 ${SCRIPT_VERSION}`);
  if (!isObject(script.tool) || !isText(script.tool.name)) errors.push("tool.name 必须是非空文本");
  if (script.tool?.logo !== undefined) {
    assetOrProjectFile(root, script.tool.logo, "tool.logo", [".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".avif"], ["stickers", "common"]);
  }
  checkIntroAndTheme(root, script);

  const timelineFile = projectFile(root, script.timeline, "timeline");
  if (!timelineFile) return;
  const timeline = readJson(timelineFile);
  if (!isObject(timeline) || !Number.isFinite(timeline.fps) || timeline.fps <= 0 || !Array.isArray(timeline.parts)) {
    errors.push("时间轴必须包含正数 fps 和 parts 数组");
    return;
  }
  const hook = readVoicePart(timeline, "voice-hook");
  const body = readVoicePart(timeline, "voice-body");
  checkPart(root, script, script.hook, "voice-hook", "hook", hook, 0, timeline.fps);
  if (hook) {
    const bodyStart = bodyStartFrame(hook.durationFrames, script);
    checkPart(root, script, script.body, "voice-body", "body", body, bodyStart, timeline.fps);
  }
}

if (process.argv.length !== 3) {
  errors.push("用法：node scripts/check-script.mjs <项目目录>");
} else {
  checkEpisode(resolve(process.argv[2]));
}
for (const error of errors) console.error(`错误：${error}`);
for (const warning of warnings) console.warn(`警告：${warning}`);
console.log(`剧本校验：${errors.length} 项错误，${warnings.length} 项警告`);
console.log("镜头总表（成片绝对帧，含起点，终点为区间外首帧）");
console.log("| 段 | ID | 起止帧 | 时长（秒） | 素材 | 类型 | 效果 |");
console.log("| --- | --- | --- | ---: | --- | --- | --- |");
for (const row of rows) console.log(`| ${row.join(" | ")} |`);
process.exitCode = errors.length ? 1 : 0;
