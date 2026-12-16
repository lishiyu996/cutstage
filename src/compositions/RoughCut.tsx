import { getImageDimensions, getVideoMetadata } from "@remotion/media-utils";
import {
  AbsoluteFill,
  Audio,
  Freeze,
  Img,
  OffthreadVideo,
  Sequence,
  staticFile,
  useVideoConfig,
  type CalculateMetadataFunction,
} from "remotion";
import { IntroSlot } from "../components/IntroSlot";
import { StageBackground } from "../components/StageBackground";
import { SubtitleBarGreen } from "../components/overlays/subtitle-bar-green";
import {
  activeAsset,
  loadAssetsManifest,
  loadEpisode,
  resolveRuntimeMedia,
  voicePartAsset,
  type EpisodeTimelinePart,
  type ResolvedRuntimeMedia,
} from "../script/load";
import {
  CAMERA_LABELS,
  EFFECT_LABELS,
  episodeLayout,
  shotRanges,
  type EpisodeScript,
  type Part,
  type Shot,
} from "../script/types";
import { roughCutRect } from "./rough-cut/rect";

export { roughCutRect } from "./rough-cut/rect";

type ShotMedia = {
  path: string;
  isVideo: boolean;
  rect: ReturnType<typeof roughCutRect>;
};

type RoughCutProps = {
  episode: (Awaited<ReturnType<typeof loadEpisode>> & {
    media: Record<string, ShotMedia>;
    runtimeMedia: ResolvedRuntimeMedia;
  }) | null;
};

async function loadShotMedia(source: string, signal: AbortSignal): Promise<ShotMedia> {
  const isVideo = /\.mp4$/i.test(source);
  const original = activeAsset(source);
  if (!isVideo) {
    const { width, height } = await getImageDimensions(original);
    return { path: source, isVideo, rect: roughCutRect(width, height) };
  }

  const filename = source.substring(source.lastIndexOf("/") + 1).replace(/\s+/g, "_");
  const proxy = `过程/媒体/代理/${filename}`;
  const { width, height } = await getVideoMetadata(original);
  const response = await fetch(activeAsset(proxy), { method: "HEAD", signal });
  return {
    path: response.ok ? proxy : source,
    isVideo,
    rect: roughCutRect(width, height),
  };
}

export const calculateRoughCutMetadata: CalculateMetadataFunction<RoughCutProps> = async ({
  abortSignal,
}) => {
  const [{ script, timeline }, manifest] = await Promise.all([
    loadEpisode(abortSignal),
    loadAssetsManifest(abortSignal),
  ]);
  const runtimeMedia = await resolveRuntimeMedia(script, manifest, abortSignal);
  const effectiveScript = runtimeMedia.intro && !script.intro
    ? { ...script, intro: runtimeMedia.intro }
    : script;

  const { totalFrames } = episodeLayout(timeline, effectiveScript);
  const sources = new Set([...effectiveScript.hook.shots, ...effectiveScript.body.shots].map((shot) => shot.source));
  const media = Object.fromEntries(
    await Promise.all(
      [...sources].map(async (source) => [source, await loadShotMedia(source, abortSignal)] as const),
    ),
  );
  return {
    fps: timeline.fps,
    durationInFrames: totalFrames,
    props: { episode: { script: effectiveScript, timeline, media, runtimeMedia } },
  };
};

function RoughShot({ shot, media }: { shot: Shot; media: ShotMedia }) {
  const { fps } = useVideoConfig();
  const { x, y, w, h } = media.rect;
  const src = activeAsset(media.path);
  const style = { width: "100%", height: "100%", objectFit: "fill" as const };
  const effects = shot.effects?.map(({ type }) => EFFECT_LABELS[type]) ?? [];

  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h }}>
      {media.isVideo ? (
        <Freeze frame={0} active={shot.freeze === true}>
          <OffthreadVideo src={src} trimBefore={Math.round(shot.sourceStart * fps)} muted style={style} />
        </Freeze>
      ) : (
        <Img src={src} style={style} />
      )}
      <div
        style={{
          position: "absolute",
          left: 8,
          top: 8,
          maxWidth: "calc(100% - 16px)",
          padding: "5px 9px",
          borderRadius: 5,
          background: "rgba(0, 0, 0, 0.68)",
          color: "white",
          font: "22px PingFang SC, sans-serif",
        }}
      >
        {[shot.id, CAMERA_LABELS[shot.camera], ...effects].join(" · ")}
      </div>
    </div>
  );
}

function RoughPart({
  part,
  voice,
  media,
  script,
}: {
  part: Part;
  voice: EpisodeTimelinePart;
  media: Record<string, ShotMedia>;
  script: EpisodeScript;
}) {
  const lines = voice.cues.map(({ text, highlight, startFrame, endFrame }) => ({
    text,
    highlight,
    from: startFrame,
    durationInFrames: endFrame - startFrame,
  }));

  return (
    <>
      {shotRanges(part.shots, voice, script).map(({ shot, from, to }) => (
        <Sequence key={shot.id} name={shot.id} from={from} durationInFrames={to - from}>
          <RoughShot shot={shot} media={media[shot.source]} />
        </Sequence>
      ))}
      <SubtitleBarGreen lines={lines} y={1450} />
      <Audio src={voicePartAsset(voice)} trimAfter={voice.durationFrames} />
    </>
  );
}

export function RoughCut({ episode }: RoughCutProps) {
  if (!episode) return null;
  const { script, timeline, media, runtimeMedia } = episode;
  const { hookStart, hookFrames, hookTail, introStart, introFrames, bodyStart, bodyFrames } = episodeLayout(
    timeline,
    script,
  );
  const hook = timeline.parts.find(({ id }) => id === script.hook.voice)!;
  const body = timeline.parts.find(({ id }) => id === script.body.voice)!;

  return (
    <AbsoluteFill style={{ backgroundColor: "#140726" }}>
      <StageBackground imageSrc={runtimeMedia.backgroundSrc} imageOpacity={1} dimOpacity={0} />
      <Sequence name="Hook" from={hookStart} durationInFrames={hookFrames + hookTail}>
        <RoughPart part={script.hook} voice={hook} media={media} script={script} />
      </Sequence>
      {introFrames > 0 && (
        <Sequence name="片头" from={introStart} durationInFrames={introFrames}>
          <IntroSlot
            toolName={script.tool.name}
            logoSrc={runtimeMedia.logoSrc}
            intro={runtimeMedia.intro}
            resolvedVideoSrc={runtimeMedia.introVideoSrc}
            durationInFrames={introFrames}
            muted
          />
        </Sequence>
      )}
      <Sequence name="正片" from={bodyStart} durationInFrames={bodyFrames}>
        <RoughPart part={script.body} voice={body} media={media} script={script} />
      </Sequence>
      {runtimeMedia.bgmSrc && <Audio src={staticFile(runtimeMedia.bgmSrc)} volume={0.28} />}
    </AbsoluteFill>
  );
}
