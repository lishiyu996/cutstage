import { staticFile } from "remotion";
import type { SoundCue } from "../compile/types";
import type { EpisodeScript, IntroConfig, MarksFile, TimelinePart, VoiceTimeline } from "./types";

export type EpisodeTimelinePart = Omit<TimelinePart, "cues"> & {
  file: string;
  cues: (TimelinePart["cues"][number] & { highlight?: string })[];
};

export type EpisodeTimeline = Omit<VoiceTimeline, "parts"> & { parts: EpisodeTimelinePart[] };

export type SfxSlotKey = "move" | "cut" | "pop" | "dim" | "water" | "sticker";

export type AssetsManifest = {
  version: number;
  updatedAt?: string;
  defaults?: {
    background?: string | null;
    bgm?: string | null;
    introVideo?: string | null;
    introDurationFrames?: number | null;
    sfxSlots?: Partial<Record<SfxSlotKey, string | null>>;
  };
  assets?: Array<{
    id: string;
    name: string;
    category: "sfx" | "bgm" | "background" | "sticker" | "intro" | "font";
    path: string;
    ext: string;
    sizeBytes: number;
    durationSec?: number;
    width?: number;
    height?: number;
    tags: string[];
    note?: string;
  }>;
};

export type ResolvedRuntimeMedia = {
  backgroundSrc: string | null;
  bgmSrc: string | null;
  logoSrc: string | null;
  intro: IntroConfig | undefined;
  introVideoSrc: string | null;
};

export const activeAsset = (path: string) => staticFile(`active/${path}`);

/** 解析叠加图片路径：支持引用公共素材库（`stickers/...`）或当期目录（`素材/...`、`过程/...`） */
export const resolveOverlayAssetPath = (path: string) =>
  /^(stickers|backgrounds|common|intro)\//.test(path) ? path : `active/${path}`;

export const voicePartAsset = (part: EpisodeTimelinePart) => {
  const name = part.file.substring(part.file.lastIndexOf("/") + 1);
  return activeAsset(`过程/媒体/${name}`);
};

async function readActiveJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(activeAsset(path), { signal, cache: "no-cache" });
  if (!response.ok) {
    throw new Error(`读取 active/${path} 失败（HTTP ${response.status}）。请先运行 npm run episode:use <期次名> 激活目标期次。`);
  }
  return response.json();
}

export async function probePublicFile(relPath: string | null | undefined, signal?: AbortSignal): Promise<string | null> {
  if (!relPath || !relPath.trim()) return null;
  const clean = relPath.replace(/^\/+/, "");
  try {
    const res = await fetch(staticFile(clean), { method: "HEAD", signal, cache: "no-cache" });
    return res.ok ? clean : null;
  } catch {
    return null;
  }
}

export async function loadAssetsManifest(signal?: AbortSignal): Promise<AssetsManifest> {
  try {
    const res = await fetch(staticFile("assets-manifest.json"), { signal, cache: "no-cache" });
    if (!res.ok) return { version: 1, defaults: {}, assets: [] };
    return await res.json();
  } catch {
    return { version: 1, defaults: {}, assets: [] };
  }
}

export async function resolveRuntimeMedia(
  script: EpisodeScript,
  manifest: AssetsManifest,
  signal?: AbortSignal,
): Promise<ResolvedRuntimeMedia> {
  const bgCandidate = script.theme?.background ?? manifest.defaults?.background ?? null;
  const bgmCandidate = script.theme?.bgm ?? manifest.defaults?.bgm ?? null;
  const logoCandidate = script.tool.logo ? resolveOverlayAssetPath(script.tool.logo) : null;

  let effectiveIntro: IntroConfig | undefined = script.intro;
  if (!effectiveIntro && manifest.defaults?.introVideo) {
    effectiveIntro = {
      mode: "video",
      src: manifest.defaults.introVideo,
      durationInFrames: manifest.defaults.introDurationFrames ?? undefined,
    };
  }

  const introVideoCandidate =
    effectiveIntro?.mode === "video"
      ? (/^(素材|过程)\//.test(effectiveIntro.src) ? `active/${effectiveIntro.src}` : effectiveIntro.src)
      : null;

  const [backgroundSrc, bgmSrc, logoSrc, introVideoSrc] = await Promise.all([
    probePublicFile(bgCandidate, signal),
    probePublicFile(bgmCandidate, signal),
    probePublicFile(logoCandidate, signal),
    probePublicFile(introVideoCandidate, signal),
  ]);

  return {
    backgroundSrc,
    bgmSrc,
    logoSrc,
    intro: effectiveIntro,
    introVideoSrc,
  };
}

export async function resolveCompiledSounds(
  sounds: SoundCue[],
  manifest: AssetsManifest,
  signal?: AbortSignal,
): Promise<SoundCue[]> {
  const slots = manifest.defaults?.sfxSlots ?? {};
  const mapped = sounds
    .map((cue) => {
      if (cue.src.startsWith("slot:")) {
        const key = cue.src.slice("slot:".length) as SfxSlotKey;
        const target = slots[key];
        return target ? { ...cue, src: target } : null;
      }
      return cue;
    })
    .filter((cue): cue is SoundCue => cue !== null);

  const uniquePaths = [...new Set(mapped.map((c) => c.src))];
  const checked = new Map(
    await Promise.all(
      uniquePaths.map(async (p) => [p, (await probePublicFile(p, signal)) !== null] as const),
    ),
  );
  return mapped.filter((cue) => checked.get(cue.src));
}

export async function loadEpisode(signal?: AbortSignal) {
  const script = await readActiveJson<EpisodeScript>("过程/剧本.json", signal);
  const timeline = await readActiveJson<EpisodeTimeline>(script.timeline, signal);
  return { script, timeline };
}

export const loadEpisodeMarks = (signal?: AbortSignal) =>
  readActiveJson<MarksFile>("过程/重点标记.json", signal);
