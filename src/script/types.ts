/**
 * 每期剧本格式（`项目/<期>/过程/剧本.json`）。
 *
 * 剧本由 Agent 编写，平面粗剪、打点页与换算脚本读取。
 * 剧本只描述「放哪段画面、用什么镜头类型、加什么效果」；
 * 镜头焦点与效果位置来自 `过程/重点标记.json`，具体运镜数值由换算脚本计算。
 *
 * 路径约定：剧本内素材路径默认相对当期项目根目录（如 `素材/xxx.mp4`、`过程/媒体/xxx.png`）；
 * 公共资产（如自定义片头视频、底图、BGM）也可引用 `public/` 下的相对路径（如 `intro/my-intro.webm`）。
 */

export const SCRIPT_VERSION = 1;

/** 镜头类型（Agent 初选，用户可在打点页改选） */
export type CameraType = "2d-push" | "2d-sweep" | "3d-overview" | "3d-sweep";

export const CAMERA_LABELS: Record<CameraType, string> = {
  "2d-push": "2D 推近",
  "2d-sweep": "2D 扫视",
  "3d-overview": "伪 3D 总览",
  "3d-sweep": "伪 3D 扫视",
};

/**
 * 效果。`atCue` 为触发的口播句序号（当前段内，从 1 开始），缺省为镜头起始句。
 * 高亮框、聚光灯、荧光笔的位置取该镜头时间段内的框选标记。
 */
export type Effect =
  | { type: "highlight-box"; atCue?: number }
  | { type: "spotlight"; atCue?: number }
  | { type: "highlighter"; atCue?: number }
  | { type: "dim"; atCue?: number; untilCue?: number }
  | { type: "bubble"; text: string; style: "green-left" | "blue-right"; atCue?: number }
  | { type: "sticker"; image: string; atCue?: number }
  /** 卡片依次弹出（如「手机 / 电脑」），untilCue 句末统一收起；stagger 可覆盖默认间隔帧以精准卡音 */
  | { type: "pop-cards"; cards: PopCard[]; atCue?: number; untilCue?: number; stagger?: number }
  /** 局部高斯模糊（用于遮盖录屏中的弹窗广告或隐私区域，坐标为素材画面 0..1 归一化矩形） */
  | {
      type: "blur-region";
      rect: { x: number; y: number; w: number; h: number };
      blurPx?: number;
      atCue?: number;
      untilCue?: number;
    };

export type PopCard = { label: string; sub?: string; icon?: "phone" | "desktop"; image?: string; frameless?: boolean };

export type EffectType = Effect["type"];

export const EFFECT_LABELS: Record<EffectType, string> = {
  "highlight-box": "高亮框",
  spotlight: "聚光灯",
  highlighter: "荧光笔",
  dim: "压暗",
  bubble: "对话气泡",
  sticker: "贴纸",
  "pop-cards": "弹出卡片",
  "blur-region": "区域模糊",
};

export type Shot = {
  /** 当期内唯一，如 `h1`、`b3` */
  id: string;
  /** 镜头从当前段第几句口播开始（从 1 开始）；镜头持续到下一个镜头开始或本段结束 */
  startCue: number;
  /** 相对默认起点的微调帧数，见 `shotStartFrame` */
  offsetFrames?: number;
  /** 素材路径：录屏视频（`素材/*.mp4`）或静帧图片（`过程/媒体/*.png`） */
  source: string;
  /** 视频素材从第几秒开始播放；图片素材忽略 */
  sourceStart: number;
  /** 定格在 sourceStart 这一帧（画面不够长或后续会跳到无关内容时使用） */
  freeze?: boolean;
  /** 同素材连续长镜头无缝过渡：取消切镜方向模糊与急切音效，改用柔和长推拉衔接上一镜头 */
  seamless?: boolean;
  /** 独立 UI 窗完整入镜：允许最小缩放降至 0.72，使完整窗口四边落在画幅内不裁边 */
  fitWindow?: boolean;
  camera: CameraType;
  effects?: Effect[];
  /** 一句话说明选择理由，显示在打点页 */
  note: string;
};

export type PartId = "voice-hook" | "voice-body";

export type Part = {
  /** 对应 `voice-timeline.json` 中 parts[].id */
  voice: PartId;
  shots: Shot[];
};

/**
 * 可插拔片头配置：
 * - `none`：不插入片头，Hook 结束后直接进入正片（片头帧数为 0）
 * - `video`：使用用户自备的片头视频（如 `intro/my-intro.webm` 放在 `public/intro/` 下，或 `素材/intro.mp4` 放在当期目录）
 * - `placeholder`（或省略 `intro` 字段）：显示占位提示卡，提醒用户接入自制片头或设为 `none`
 */
export type IntroConfig =
  | {
      mode: "none";
    }
  | {
      mode: "video";
      /** 相对 `public/`（如 `intro/custom.webm`）或当期根目录（如 `素材/intro.mp4`） */
      src: string;
      /** 片头时长帧数（默认 90 帧 / 3 秒 @ 30fps） */
      durationInFrames?: number;
      /** 与 Hook 尾部叠合帧数（默认 6；非透明片头可设为 0） */
      overlapFrames?: number;
      /** 末尾 7 帧是否自动上滑收走（默认 false，若视频本身无退场动画可开启） */
      cleanExit?: boolean;
      /** 片头音轨音量（0..1，默认 1） */
      volume?: number;
    }
  | {
      mode: "placeholder";
      durationInFrames?: number;
      overlapFrames?: number;
    };

export type ThemeMediaConfig = {
  /** 可选底图路径（相对 `public/`，如 `backgrounds/studio.jpg`；缺省使用内置深色舞台渐变底板） */
  background?: string;
  /** 可选 BGM 路径（相对 `public/`，如 `bgm/main.wav`；缺省自动取 `public/bgm/` 首曲，无文件时静音跳过） */
  bgm?: string;
};

export type EpisodeScript = {
  version: typeof SCRIPT_VERSION;
  tool: {
    name: string;
    /** 纯 logo，通常为 `素材/logo.png`（可选，未传时片头占位卡仅展示名称） */
    logo?: string;
  };
  /** 可插拔片头配置；未配置时若 `public/intro/` 无默认片头，将渲染占位提醒卡并输出校验提示 */
  intro?: IntroConfig;
  /** 可选当期底图与 BGM 覆盖配置 */
  theme?: ThemeMediaConfig;
  /** 口播时间轴，通常为 `过程/voice-timeline.json` */
  timeline: string;
  hook: Part;
  body: Part;
};

/* ---------------- 成片时间规则（粗剪、打点页、换算脚本必须一致） ----------------
 *
 * 1. Hook 段从第 0 帧开始，长度 = timeline 中 voice-hook 的 durationFrames。
 * 2. 片头 Intro：
 *    - 若 `intro.mode === "none"`，片头时长为 0，正片紧接 `hookFrames` 起播；
 *    - 否则从 `max(0, hookFrames - overlapFrames)` 开始，持续 `introFrames`（默认 90 帧）。
 * 3. 正片段从 `introStart + introFrames` 开始，长度 = voice-body 的 durationFrames。
 * 4. 镜头起点（段内帧号）：段内第一个镜头固定为 0；
 *    其余为 `cue.startFrame + (offsetFrames ?? SHOT_LEAD)`，下限 0（默认开口前 4 帧切镜）。
 * 5. 镜头终点 = 下一个镜头起点；最后一个镜头到段末。
 *    有片头叠合时，Hook 段最后一个镜头额外延长 `hookTail` 帧压在片头下方。
 *
 * 打点页（`market/mark/shots.js`）与校验脚本（`scripts/lib/script-timing.mjs`）按相同规则实现。
 */

export const DEFAULT_INTRO_FRAMES = 90;
export const DEFAULT_INTRO_OVERLAP = 6;
export const SHOT_LEAD = -4;
export const DEFAULT_HOOK_TAIL = 7;

export type TimelineCue = { index: number; text: string; startFrame: number; endFrame: number };
export type TimelinePart = { id: PartId; durationFrames: number; cues: TimelineCue[] };
export type VoiceTimeline = { fps: number; parts: TimelinePart[] };

export function resolveIntroTiming(script?: Pick<EpisodeScript, "intro"> | null) {
  const intro = script?.intro;
  if (intro?.mode === "none") {
    return { mode: "none" as const, introFrames: 0, overlapFrames: 0, hookTail: 0 };
  }
  const rawDuration = intro && "durationInFrames" in intro && typeof intro.durationInFrames === "number"
    ? Math.max(0, Math.round(intro.durationInFrames))
    : DEFAULT_INTRO_FRAMES;
  if (rawDuration === 0) {
    return { mode: "none" as const, introFrames: 0, overlapFrames: 0, hookTail: 0 };
  }
  const rawOverlap = intro && "overlapFrames" in intro && typeof intro.overlapFrames === "number"
    ? Math.max(0, Math.round(intro.overlapFrames))
    : DEFAULT_INTRO_OVERLAP;
  const overlapFrames = Math.min(rawOverlap, rawDuration);
  const hookTail = overlapFrames > 0 ? Math.min(DEFAULT_HOOK_TAIL, rawDuration) : 0;
  return {
    mode: intro?.mode ?? ("placeholder" as const),
    introFrames: rawDuration,
    overlapFrames,
    hookTail,
  };
}

export const episodeLayout = (timeline: VoiceTimeline, script?: Pick<EpisodeScript, "intro"> | null) => {
  const part = (id: PartId) => {
    const p = timeline.parts.find((x) => x.id === id);
    if (!p) throw new Error(`voice-timeline 缺少 ${id}`);
    return p;
  };
  const hookFrames = part("voice-hook").durationFrames;
  const bodyFrames = part("voice-body").durationFrames;
  const { introFrames, overlapFrames, hookTail } = resolveIntroTiming(script);
  const introStart = Math.max(0, hookFrames - overlapFrames);
  const bodyStart = introStart + introFrames;
  return {
    hookStart: 0,
    hookFrames,
    hookTail,
    introStart,
    introFrames,
    bodyStart,
    bodyFrames,
    totalFrames: bodyStart + bodyFrames,
  };
};

/** 段内镜头起点帧 */
export const shotStartFrame = (shot: Shot, index: number, part: TimelinePart) => {
  if (index === 0) return 0;
  const cue = part.cues.find((c) => c.index === shot.startCue);
  if (!cue) throw new Error(`镜头 ${shot.id} 的 startCue=${shot.startCue} 在 ${part.id} 中不存在`);
  return Math.max(0, cue.startFrame + (shot.offsetFrames ?? SHOT_LEAD));
};

/** 段内各镜头的 [from, to) 帧区间（有片头叠合时 Hook 段最后一个镜头含 hookTail 延长） */
export const shotRanges = (
  shots: Shot[],
  part: TimelinePart,
  script?: Pick<EpisodeScript, "intro"> | null,
) => {
  const { hookTail } = resolveIntroTiming(script);
  const starts = shots.map((s, i) => shotStartFrame(s, i, part));
  const end = part.durationFrames + (part.id === "voice-hook" ? hookTail : 0);
  return shots.map((shot, i) => ({ shot, from: starts[i], to: i + 1 < shots.length ? starts[i + 1] : end }));
};

/* ---------------- 重点标记格式（`项目/<期>/过程/重点标记.json`，version 2） ----------------
 *
 * 标记打在镜头的原始素材画面上（打点页按镜头直接播放素材，不经过粗剪画框）。
 * - `shot`：所属镜头 id；`frame`：成片帧号（落在该镜头区间内）。
 * - 坐标为相对该镜头素材画面的 0–1 归一化值，原点左上；box 的 x/y 为左上角。
 * - `source`：user 为用户所打；agent 为预标，被用户改动后加 `edited: true`。
 */

export const MARKS_VERSION = 2;

export type Mark = {
  id: string;
  shot: string;
  frame: number;
  kind: "point" | "box";
  x: number;
  y: number;
  w?: number;
  h?: number;
  source: "user" | "agent";
  edited?: boolean;
  note: string;
};

export type MarksFile = {
  version: typeof MARKS_VERSION;
  fps: number;
  marks: Mark[];
};
