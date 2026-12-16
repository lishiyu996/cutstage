import { getImageDimensions, getVideoMetadata } from "@remotion/media-utils";
import { AbsoluteFill, Audio, Sequence, interpolate, staticFile, useCurrentFrame, type CalculateMetadataFunction } from "remotion";
import { IntroSlot } from "../components/IntroSlot";
import { StageBackground } from "../components/StageBackground";
import { StickerSlideUp, VideoStage } from "../components/VideoStage";
import { BubbleBlueRight } from "../components/overlays/bubble-blue-right";
import { BubbleGreenLeft } from "../components/overlays/bubble-green-left";
import { PopCards } from "../components/overlays/pop-cards";
import { SubtitleBarGreen } from "../components/overlays/subtitle-bar-green";
import { compileEpisode } from "../compile/compile";
import { EFFECT, FRAME, SOUND } from "../compile/rules";
import type { CompiledEpisode, CompiledPart, SourceMedia } from "../compile/types";
import {
  activeAsset,
  loadAssetsManifest,
  loadEpisode,
  loadEpisodeMarks,
  resolveCompiledSounds,
  resolveOverlayAssetPath,
  resolveRuntimeMedia,
  voicePartAsset,
  type EpisodeTimelinePart,
  type ResolvedRuntimeMedia,
} from "../script/load";

type EpisodeProps = {
  episode: (Awaited<ReturnType<typeof loadEpisode>> & {
    compiled: CompiledEpisode;
    runtimeMedia: ResolvedRuntimeMedia;
  }) | null;
};

async function loadSource(source: string, signal: AbortSignal): Promise<SourceMedia> {
  const isVideo = /\.mp4$/i.test(source);
  const original = activeAsset(source);
  if (!isVideo) {
    const { width, height } = await getImageDimensions(original);
    return { path: source, width, height, isVideo };
  }
  const filename = source.substring(source.lastIndexOf("/") + 1).replace(/\s+/g, "_");
  const proxy = `过程/媒体/代理/${filename}`;
  const [{ width, height }, response] = await Promise.all([
    getVideoMetadata(original),
    fetch(activeAsset(proxy), { method: "HEAD", signal }),
  ]);
  return { path: response.ok ? proxy : source, width, height, isVideo };
}

export const calculateEpisodeMetadata: CalculateMetadataFunction<EpisodeProps> = async ({ props, abortSignal }) => {
  if (props.episode) {
    return {
      fps: props.episode.timeline.fps,
      durationInFrames: props.episode.compiled.layout.totalFrames,
      props,
    };
  }
  const [{ script, timeline }, marks, manifest] = await Promise.all([
    loadEpisode(abortSignal),
    loadEpisodeMarks(abortSignal),
    loadAssetsManifest(abortSignal),
  ]);
  const runtimeMedia = await resolveRuntimeMedia(script, manifest, abortSignal);
  const effectiveScript = runtimeMedia.intro && !script.intro
    ? { ...script, intro: runtimeMedia.intro }
    : script;

  const sources = new Set([...effectiveScript.hook.shots, ...effectiveScript.body.shots].map(({ source }) => source));
  const media = Object.fromEntries(
    await Promise.all(
      [...sources].map(async (source) => [source, await loadSource(source, abortSignal)] as const),
    ),
  );
  const rawCompiled = compileEpisode(effectiveScript, marks, timeline, media);
  const sounds = await resolveCompiledSounds(rawCompiled.sounds, manifest, abortSignal);
  const compiled: CompiledEpisode = { ...rawCompiled, sounds };

  return {
    fps: timeline.fps,
    durationInFrames: compiled.layout.totalFrames,
    props: { episode: { script: effectiveScript, timeline, compiled, runtimeMedia } },
  };
};

function mergeRanges(ranges: Array<{ from: number; to: number }>) {
  const sorted = ranges.filter((r) => r.to > r.from).sort((a, b) => a.from - b.from);
  const merged: Array<{ from: number; to: number }> = [];
  for (const r of sorted) {
    const prev = merged.at(-1);
    if (prev && r.from <= prev.to) prev.to = Math.max(prev.to, r.to);
    else merged.push({ ...r });
  }
  return merged;
}

function BubbleBackdrop({ durationInFrames }: { durationInFrames: number }) {
  const f = useCurrentFrame();
  const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
  const fadeIn = interpolate(f, [0, 4], [0, 1], clamp);
  const fadeOut = interpolate(f, [Math.max(0, durationInFrames - 4), durationInFrames], [1, 0], clamp);
  const alpha = fadeIn * fadeOut;
  return (
    <AbsoluteFill
      style={{
        backgroundColor: `rgba(10, 4, 24, ${(0.34 * alpha).toFixed(3)})`,
        backdropFilter: `blur(${(10 * alpha).toFixed(2)}px)`,
        WebkitBackdropFilter: `blur(${(10 * alpha).toFixed(2)}px)`,
        pointerEvents: "none",
      }}
    />
  );
}

function EpisodePart({ part, voice, fps }: { part: CompiledPart; voice: EpisodeTimelinePart; fps: number }) {
  const lines = voice.cues.map(({ text, highlight, startFrame, endFrame }) => ({
    text,
    highlight,
    from: startFrame,
    durationInFrames: endFrame - startFrame,
  }));
  const bubbleBackdropRanges = mergeRanges(
    part.shots.flatMap(({ effects }) =>
      effects.filter(({ effect }) => effect.type === "bubble").map(({ from, to }) => ({ from, to })),
    ),
  );

  return (
    <>
      {part.track.clips.length > 0 && (
        <VideoStage
          track={part.track}
          segments={part.segments}
          globalStartFrame={part.start}
          fps={fps}
          cardWidth={FRAME.cardWidth}
          anchorY={FRAME.anchorY}
        />
      )}
      {bubbleBackdropRanges.map(({ from, to }, index) => (
        <Sequence key={`bubble-bg-${index}`} name="bubble-backdrop" from={from} durationInFrames={to - from}>
          <BubbleBackdrop durationInFrames={to - from} />
        </Sequence>
      ))}
      {part.shots.flatMap(({ shot, effects }) =>
        effects.map(({ effect, from, to }, index) => {
          const duration = to - from;
          let overlay: React.ReactNode;
          if (effect.type === "bubble") {
            const exitFrom = Math.max(0, duration - EFFECT.bubble.exitLead);
            overlay =
              effect.style === "green-left" ? (
                <BubbleGreenLeft {...EFFECT.bubble.green} text={effect.text} enterFrom={0} exitFrom={exitFrom} />
              ) : (
                <BubbleBlueRight {...EFFECT.bubble.blue} text={effect.text} enterFrom={0} exitFrom={exitFrom} />
              );
          } else if (effect.type === "sticker") {
            overlay = <StickerSlideUp src={resolveOverlayAssetPath(effect.image)} />;
          } else if (effect.type === "pop-cards") {
            overlay = (
              <PopCards
                cards={effect.cards}
                stagger={effect.stagger ?? EFFECT.popCardGap}
                exitFrom={Math.max(0, duration - EFFECT.popCardExitLead)}
              />
            );
          } else {
            return null;
          }
          return (
            <Sequence key={`${shot.id}-${index}`} name={effect.type} from={from} durationInFrames={duration}>
              {overlay}
            </Sequence>
          );
        }),
      )}
      <SubtitleBarGreen lines={lines} />
      <Sequence durationInFrames={voice.durationFrames}>
        <Audio src={voicePartAsset(voice)} />
      </Sequence>
    </>
  );
}

export function Episode({ episode }: EpisodeProps) {
  if (!episode) return null;
  const { script, timeline, compiled, runtimeMedia } = episode;
  const { introStart, introFrames, bodyStart, totalFrames } = compiled.layout;
  const { normal, intro, fade } = SOUND.bgm;
  const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

  const bgmVolume = (frame: number) => {
    const tailFade = interpolate(frame, [Math.max(0, totalFrames - fade), totalFrames], [1, 0], clamp);
    if (introFrames <= fade * 2) {
      return normal * tailFade;
    }
    return (
      interpolate(
        frame,
        [introStart, introStart + fade, bodyStart - fade, bodyStart],
        [normal, intro, intro, normal],
        clamp,
      ) * tailFade
    );
  };

  return (
    <AbsoluteFill style={{ backgroundColor: "#06030C" }}>
      <StageBackground imageSrc={runtimeMedia.backgroundSrc} imageOpacity={0.52} dimOpacity={0} />
      {compiled.parts.map((part) => (
        <Sequence key={part.id} name={part.id} from={part.start} durationInFrames={part.duration}>
          <EpisodePart part={part} voice={timeline.parts.find(({ id }) => id === part.id)!} fps={timeline.fps} />
        </Sequence>
      ))}
      {introFrames > 0 && (
        <Sequence name="片头" from={introStart} durationInFrames={introFrames}>
          <IntroSlot
            toolName={script.tool.name}
            logoSrc={runtimeMedia.logoSrc}
            intro={runtimeMedia.intro}
            resolvedVideoSrc={runtimeMedia.introVideoSrc}
            durationInFrames={introFrames}
          />
        </Sequence>
      )}
      {runtimeMedia.bgmSrc && <Audio src={staticFile(runtimeMedia.bgmSrc)} volume={bgmVolume} />}
      {compiled.sounds.map(({ from, src, duration, volume }, index) => (
        <Sequence key={index} from={from} durationInFrames={duration}>
          <Audio src={staticFile(src)} volume={volume} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
}
