import React, { useId } from "react";
import {
  AbsoluteFill,
  Freeze,
  Img,
  OffthreadVideo,
  Sequence,
  staticFile,
  useCurrentFrame,
} from "remotion";
import { STAGE_OPTICS } from "../compile/rules";
import {
  clamp01,
  lerp,
  poseToDepth,
  sampleStage,
  sampleStageTrack,
  type StageRenderLayer,
  type StageTrack,
} from "../compile/stage-pose";
import { expoOut, overlayValue } from "./overlays/shared";

const DEFAULT_FPS = 30;
const ANCHOR_X = 540;
/** 绿色视觉重心区中心（见 项目文档/运镜规范.md） */
const DEFAULT_ANCHOR_Y = 840;

export type Pose = {
  /** 焦点在录屏画面内的相对坐标 0..1 */
  fx: number;
  fy: number;
  zoom: number;
  /** 可选附加 3D translateZ 偏移（px），默认按 zoom 自动换算 50mm 物理 Z 轴景深 */
  z?: number;
  rx: number;
  ry: number;
  rz: number;
};

export type ClipSpec = {
  id: string;
  src: string;
  /** true 时按静态高清图渲染（用于静帧定格延长画面时长，零跳变且画质最锐） */
  isImage?: boolean;
  videoStartSec: number;
  stageBaseFrame: number;
  playbackRate?: number;
  freeze?: boolean;
  cardHeight?: number;
  effectTracks?: {
    spotlight: NonNullable<ClipSpec["spotlight"]>[];
    highlighter: NonNullable<ClipSpec["highlighter"]>[];
    dimOverlay: NonNullable<ClipSpec["dimOverlay"]>[];
    blurRegion?: NonNullable<ClipSpec["blurRegion"]>[];
  };
  /** 窗口内局部高斯模糊（遮盖弹窗广告或第三方广告区域，坐标随窗口锁死） */
  blurRegion?: {
    x: number;
    y: number;
    w: number;
    h: number;
    fromFrame: number;
    toFrame?: number;
    blurPx?: number;
  };
  /** 窗口内局部聚光灯：周边沉下去压暗，仅亮窗透明突出 */
  spotlight?: {
    x: number;
    y: number;
    w: number;
    h: number;
    fromFrame: number;
    dimOpacity?: number;
    borderColor?: string;
  };
  /** 窗口内荧光笔划词条（自左向右刷亮，随窗口严格锁死坐标） */
  highlighter?: {
    x: number;
    y: number;
    w: number;
    h: number;
    fromFrame: number;
    sweepFrames?: number;
    color?: string;
    underlineColor?: string;
  };
  /** 整窗轻压暗（用于在窗口上方弹出贴纸卡片时拉开层次，不切底图防光感割裂） */
  dimOverlay?: {
    fromFrame: number;
    toFrame?: number;
    opacity: number;
  };
};

export type StageSegment =
  | {
      kind: "enter";
      from: number;
      to: number;
      clip: ClipSpec;
      target: Pose;
      fromDx?: number;
      fromScale?: number;
      fromRy?: number;
    }
  | {
      kind: "hold";
      from: number;
      to: number;
      clip: ClipSpec;
      pose: Pose;
    }
  | {
      kind: "showcase";
      from: number;
      to: number;
      clip: ClipSpec;
      start: Pose;
      end: Pose;
      easing?: "s-curve" | "decel";
      zoomDip?: number;
      rxDip?: number;
    }
  | {
      kind: "cut";
      from: number;
      to: number;
      fromClip: ClipSpec;
      toClip: ClipSpec;
      start: Pose;
      end: Pose;
      maxBlur?: number;
      continuous?: boolean;
    };

/** AE 外层 2D 屏幕呼吸微抖（连续作用于 3D 渲染之后，高倍特写按 sqrt(zoom) 柔化，无启停跳帧） */
export function aeWindowWiggle(
  globalFrame: number,
  zoom: number,
  baseAmp = STAGE_OPTICS.wiggleAmp,
  freq = STAGE_OPTICS.wiggleFreq,
  fps = DEFAULT_FPS,
) {
  if (baseAmp <= 0.01) return { wx: 0, wy: 0 };
  const amp = baseAmp / Math.sqrt(Math.max(1, zoom));
  const t = (globalFrame / fps) * freq * Math.PI * 2;
  return {
    wx: Math.sin(t) * amp,
    wy: Math.sin(t * 2) * (amp / 2),
  };
}

export type VideoStageProps = {
  /** AE 双轨解耦舞台轨道（正式成片管线使用） */
  track?: StageTrack;
  /** 兼容手写分段输入 */
  segments?: StageSegment[];
  globalStartFrame: number;
  /** 录屏窗口基础显示宽度（1080×1920 基准，默认 1040） */
  cardWidth?: number;
  /** 录屏窗口基础显示高度（默认 1361） */
  cardHeight?: number;
  /** 视觉重心纵坐标（默认 840） */
  anchorY?: number;
  /** CSS perspective 焦距（默认 AE 50mm 标准镜头 1333.33px） */
  perspective?: number;
  /** AE 外层 2D 呼吸微抖基准幅值（默认 3.5） */
  wiggleAmp?: number;
  /** 是否开启独立大偏置阴影层（AE 原片实测关闭，默认 false） */
  heavyShadow?: boolean;
  fps?: number;
};

/**
 * AE 50mm 真 3D 景深与双轨运动切镜舞台组件：
 * - 50mm 标准镜头 perspective(1333.33px) + translateZ 物理景深推拉；
 * - 全程挂载 3D 容器，消除 3D 回正末帧卸载合成层造成的跳锐闪烁；
 * - 速度驱动 180° 快门方向模糊（密字阅读巡航段零模糊）；
 * - 支持单窗连续包切 / 切点起势推近 / 双窗同向接力甩切；
 * - 外层独立 2D 屏幕呼吸微抖与干净窗口边缘。
 */
export const VideoStage: React.FC<VideoStageProps> = ({
  track,
  segments,
  globalStartFrame,
  cardWidth = 1040,
  cardHeight: defaultCardHeight = 1361,
  anchorY = DEFAULT_ANCHOR_Y,
  perspective = STAGE_OPTICS.perspective,
  wiggleAmp = STAGE_OPTICS.wiggleAmp,
  heavyShadow = STAGE_OPTICS.heavyShadow,
  fps = DEFAULT_FPS,
}) => {
  const frame = useCurrentFrame();
  const globalFrame = globalStartFrame + frame;
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const filterId = `stage-blur-${rawId}`;
  const spotMaskBaseId = `spot-mask-${rawId}`;
  const hlMaskBaseId = `hl-mask-${rawId}`;

  let layers: StageRenderLayer[];
  let primaryPose: Pose;
  let blurX = 0;
  let blurY = 0;
  let stageOpacity = 1;

  if (track && track.clips.length > 0) {
    const sampled = sampleStageTrack(track, frame, cardWidth, defaultCardHeight);
    layers = sampled.layers;
    primaryPose = sampled.primaryPose;
    blurX = sampled.blurX;
    blurY = sampled.blurY;
  } else if (segments && segments.length > 0) {
    const seg =
      segments.find((s) => frame >= s.from && frame < s.to) ?? segments[segments.length - 1];
    const sampled = sampleStage(seg, frame);
    primaryPose = {
      ...sampled.pose,
      ry: sampled.pose.ry + sampled.extraRy,
    };
    blurX = sampled.blurX;
    blurY = sampled.blurY;
    stageOpacity = sampled.opacity;
    layers = [
      {
        key: `${sampled.activeClip.id}-legacy`,
        clip: sampled.activeClip,
        pose: primaryPose,
        extraDx: sampled.extraDx,
        viewportDx: 0,
        opacity: 1,
      },
    ];
  } else {
    return null;
  }

  const { effZoom: primaryEffZoom } = poseToDepth(primaryPose, perspective);
  const { wx, wy } = aeWindowWiggle(
    globalFrame,
    primaryEffZoom,
    wiggleAmp,
    STAGE_OPTICS.wiggleFreq,
    fps,
  );
  const hasBlur = blurX >= 0.25 || blurY >= 0.25;

  const renderClipMedia = (clip: ClipSpec, keySuffix: string) => {
    const rate = clip.playbackRate ?? 1;
    const videoStartFrame = Math.round(clip.videoStartSec * fps);
    return clip.isImage ? (
      <Img
        key={`${clip.id}-${keySuffix}`}
        src={staticFile(clip.src)}
        style={{ width: "100%", height: "100%", objectFit: "cover" }}
      />
    ) : (
      <Sequence key={`${clip.id}-${keySuffix}`} from={clip.stageBaseFrame} layout="none">
        <Freeze frame={0} active={clip.freeze === true}>
          <OffthreadVideo
            src={staticFile(clip.src)}
            startFrom={videoStartFrame}
            playbackRate={rate}
            muted
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        </Freeze>
      </Sequence>
    );
  };

  const renderCardBody = (clip: ClipSpec, cardHeight: number, layerIndex: number) => {
    const spotMaskId = `${spotMaskBaseId}-${layerIndex}`;
    const hlMaskId = `${hlMaskBaseId}-${layerIndex}`;

    const sp =
      clip.effectTracks?.spotlight.slice().reverse().find((effect) => effect.fromFrame <= frame) ??
      clip.spotlight;
    const spAlpha =
      sp && frame >= sp.fromFrame
        ? overlayValue(frame - sp.fromFrame, [0, 6], [0, 1]) * (sp.dimOpacity ?? 0.76)
        : 0;
    const spStrokeOpacity =
      sp && frame >= sp.fromFrame ? overlayValue(frame - sp.fromFrame, [0, 6], [0, 1]) : 0;
    const spPop = sp && frame >= sp.fromFrame ? expoOut((frame - sp.fromFrame) / 8) : 0;

    const hl =
      clip.effectTracks?.highlighter.slice().reverse().find((effect) => effect.fromFrame <= frame) ??
      clip.highlighter;
    const hlProgress =
      hl && frame >= hl.fromFrame
        ? expoOut((frame - hl.fromFrame) / (hl.sweepFrames ?? 12))
        : 0;
    const hlDimAlpha =
      hl && frame >= hl.fromFrame ? overlayValue(frame - hl.fromFrame, [0, 5], [0, 0.42]) : 0;

    const dim =
      clip.effectTracks?.dimOverlay.slice().reverse().find((effect) => effect.fromFrame <= frame) ??
      clip.dimOverlay;
    const dimAlpha =
      dim && frame >= dim.fromFrame
        ? dim.toFrame !== undefined && frame > dim.toFrame - 5
          ? overlayValue(frame, [dim.toFrame - 5, dim.toFrame], [dim.opacity, 0])
          : overlayValue(frame - dim.fromFrame, [0, 5], [0, dim.opacity])
        : 0;

    const activeBlurRegions = (
      clip.effectTracks?.blurRegion ?? (clip.blurRegion ? [clip.blurRegion] : [])
    ).filter(
      (region) =>
        frame >= region.fromFrame && (region.toFrame === undefined || frame < region.toFrame),
    );

    return (
      <>
        {renderClipMedia(clip, `base-${layerIndex}`)}

        {activeBlurRegions.map((region, idx) => {
          const px = region.blurPx ?? 18;
          return (
            <div
              key={`blur-${idx}`}
              style={{
                position: "absolute",
                left: `${region.x * 100}%`,
                top: `${region.y * 100}%`,
                width: `${region.w * 100}%`,
                height: `${region.h * 100}%`,
                borderRadius: 10,
                backgroundColor: "rgba(20, 12, 34, 0.14)",
                backdropFilter: `blur(${px}px)`,
                WebkitBackdropFilter: `blur(${px}px)`,
                pointerEvents: "none",
              }}
            />
          );
        })}

        {hl && hlProgress > 0 && (
          <>
            <svg
              width={cardWidth}
              height={cardHeight}
              viewBox={`0 0 ${cardWidth} ${cardHeight}`}
              style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
            >
              <defs>
                <mask id={hlMaskId}>
                  <rect x={0} y={0} width={cardWidth} height={cardHeight} fill="white" />
                  <rect
                    x={hl.x * cardWidth}
                    y={hl.y * cardHeight}
                    width={hl.w * cardWidth * hlProgress}
                    height={hl.h * cardHeight}
                    rx={6}
                    fill="black"
                  />
                </mask>
              </defs>
              <rect
                x={0}
                y={0}
                width={cardWidth}
                height={cardHeight}
                fill={`rgba(6, 3, 14, ${hlDimAlpha.toFixed(3)})`}
                mask={`url(#${hlMaskId})`}
              />
            </svg>
            <div
              style={{
                position: "absolute",
                left: `${hl.x * 100}%`,
                top: `${hl.y * 100}%`,
                width: `${hl.w * 100 * hlProgress}%`,
                height: `${hl.h * 100}%`,
                borderRadius: 6,
                background: hl.color ?? "rgba(155, 58, 255, 0.34)",
                borderBottom: `2.5px solid ${hl.underlineColor ?? "#8B1EFF"}`,
                boxShadow: "0 0 10px rgba(155, 58, 255, 0.35)",
                boxSizing: "border-box",
                pointerEvents: "none",
              }}
            />
          </>
        )}

        {dimAlpha > 0.01 && (
          <div
            style={{
              position: "absolute",
              inset: 0,
              background: `rgba(6, 3, 14, ${dimAlpha.toFixed(3)})`,
              pointerEvents: "none",
            }}
          />
        )}

        {sp &&
          spAlpha > 0.01 &&
          (() => {
            const spRadius = Math.min(12, Math.max(6, Math.round(sp.h * cardHeight * 0.18)));
            const spScale = 1 + 0.065 * spPop;
            const cxPct = (sp.x + sp.w / 2) * 100;
            const cyPct = (sp.y + sp.h / 2) * 100;
            const insetTop = sp.y * 100;
            const insetRight = Math.max(0, (1 - sp.x - sp.w) * 100);
            const insetBottom = Math.max(0, (1 - sp.y - sp.h) * 100);
            const insetLeft = sp.x * 100;
            return (
              <>
                <svg
                  width={cardWidth}
                  height={cardHeight}
                  viewBox={`0 0 ${cardWidth} ${cardHeight}`}
                  style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
                >
                  <defs>
                    <mask id={spotMaskId}>
                      <rect x={0} y={0} width={cardWidth} height={cardHeight} fill="white" />
                      <rect
                        x={sp.x * cardWidth}
                        y={sp.y * cardHeight}
                        width={sp.w * cardWidth}
                        height={sp.h * cardHeight}
                        rx={spRadius}
                        fill="black"
                      />
                    </mask>
                  </defs>
                  <rect
                    x={0}
                    y={0}
                    width={cardWidth}
                    height={cardHeight}
                    fill={`rgba(4, 2, 10, ${spAlpha.toFixed(3)})`}
                    mask={`url(#${spotMaskId})`}
                  />
                </svg>
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    transformOrigin: `${cxPct.toFixed(3)}% ${cyPct.toFixed(3)}%`,
                    transform: `scale(${spScale.toFixed(4)})`,
                    filter: `drop-shadow(0 ${(12 * spPop).toFixed(1)}px ${(24 * spPop).toFixed(1)}px rgba(0, 0, 0, ${(0.68 * spPop).toFixed(3)}))`,
                    pointerEvents: "none",
                  }}
                >
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      clipPath: `inset(${insetTop.toFixed(3)}% ${insetRight.toFixed(3)}% ${insetBottom.toFixed(3)}% ${insetLeft.toFixed(3)}% round ${spRadius}px)`,
                    }}
                  >
                    {renderClipMedia(clip, `spot-pop-${layerIndex}`)}
                  </div>
                  <div
                    style={{
                      position: "absolute",
                      left: `${sp.x * 100}%`,
                      top: `${sp.y * 100}%`,
                      width: `${sp.w * 100}%`,
                      height: `${sp.h * 100}%`,
                      borderRadius: spRadius,
                      border: `2.4px solid ${sp.borderColor ?? "#69F0AE"}`,
                      opacity: spStrokeOpacity,
                      boxSizing: "border-box",
                    }}
                  />
                </div>
              </>
            );
          })()}
      </>
    );
  };

  return (
    <AbsoluteFill
      style={{
        overflow: "hidden",
        opacity: stageOpacity,
        filter: hasBlur ? `url(#${filterId})` : undefined,
      }}
    >
      <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
        <defs>
          <filter
            id={filterId}
            x="-25%"
            y="-25%"
            width="150%"
            height="150%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur
              in="SourceGraphic"
              stdDeviation={`${blurX.toFixed(2)} ${blurY.toFixed(2)}`}
            />
          </filter>
        </defs>
      </svg>

      {/* 外层 2D 呼吸微抖层（对应 AE 总合成 L3/L4 预合成 4 的 2D 位置表达式，独立于 3D 透视之外） */}
      <AbsoluteFill
        style={{
          transform: `translate3d(${wx.toFixed(2)}px, ${wy.toFixed(2)}px, 0)`,
        }}
      >
        {layers.map((layer, layerIndex) => {
          const cardHeight = layer.clip.cardHeight ?? defaultCardHeight;
          const planeX = (0.5 - layer.pose.fx) * cardWidth;
          const planeY = (0.5 - layer.pose.fy) * cardHeight;
          const { tz, residualScale } = poseToDepth(layer.pose, perspective);
          const scaleClause =
            Math.abs(residualScale - 1) > 1e-3 ? ` scale(${residualScale.toFixed(4)})` : "";
          const poseTransform = `translate3d(${layer.extraDx.toFixed(2)}px, 0, ${tz.toFixed(2)}px) rotateX(${layer.pose.rx.toFixed(2)}deg) rotateY(${layer.pose.ry.toFixed(2)}deg) rotateZ(${layer.pose.rz.toFixed(2)}deg)${scaleClause} translate3d(${planeX.toFixed(2)}px, ${planeY.toFixed(2)}px, 0)`;

          return (
            <AbsoluteFill
              key={layer.key}
              style={{
                overflow: "hidden",
                opacity: layer.opacity,
                perspective,
                perspectiveOrigin: `${ANCHOR_X}px ${anchorY}px`,
                transformStyle: "preserve-3d",
                ...(Math.abs(layer.viewportDx) > 0.01
                  ? { transform: `translate3d(${layer.viewportDx.toFixed(2)}px, 0, 0)` }
                  : {}),
              }}
            >
              {heavyShadow && (
                <div
                  style={{
                    position: "absolute",
                    left: ANCHOR_X - cardWidth / 2,
                    top: anchorY - cardHeight / 2,
                    width: cardWidth,
                    height: cardHeight,
                    transformOrigin: "50% 50%",
                    transform: `translate3d(-48px, 64px, 0) ${poseTransform}`,
                    borderRadius: 24,
                    background: "rgba(7, 2, 20, 0.56)",
                    filter: "blur(28px)",
                    pointerEvents: "none",
                  }}
                />
              )}

              <div
                style={{
                  position: "absolute",
                  left: ANCHOR_X - cardWidth / 2,
                  top: anchorY - cardHeight / 2,
                  width: cardWidth,
                  height: cardHeight,
                  transformOrigin: "50% 50%",
                  transform: poseTransform,
                  borderRadius: 22,
                  overflow: "hidden",
                  boxShadow: "0 10px 28px rgba(6, 2, 18, 0.26), 0 0 0 1.5px rgba(255, 255, 255, 0.18)",
                  backgroundColor: "#120822",
                }}
              >
                {renderCardBody(layer.clip, cardHeight, layerIndex)}
              </div>
            </AbsoluteFill>
          );
        })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** 通用 Eagle 透明贴纸上冲入场包装（底部垂直动态模糊冲入急刹，落位在绿色视觉重心区内） */
export const StickerSlideUp: React.FC<{
  src: string;
  size?: number;
  y?: number;
}> = ({ src, size = 600, y = 840 }) => {
  const f = useCurrentFrame();
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const filterId = `sticker-vblur-${rawId}`;

  const dy = overlayValue(f, [0, 1, 2, 3, 4, 5, 6, 8, 10], [1150, 740, 380, 120, -34, -42, -16, 4, 0]);
  const scale = overlayValue(f, [0, 3, 5, 8, 10], [0.85, 1.04, 1.08, 1.01, 1.0]);
  const blurY = overlayValue(f, [0, 1, 2, 3, 4, 5, 6], [42, 36, 26, 14, 5, 1, 0]);
  const opacity = overlayValue(f, [0, 1], [0.3, 1]);

  return (
    <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
      <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
        <defs>
          <filter
            id={filterId}
            x="-30%"
            y="-180%"
            width="160%"
            height="460%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur in="SourceGraphic" stdDeviation={`0 ${blurY.toFixed(2)}`} />
          </filter>
        </defs>
      </svg>

      <div
        style={{
          position: "absolute",
          left: ANCHOR_X,
          top: y,
          width: size,
          height: size,
          transform: `translate(-50%, -50%) translate3d(0, ${dy.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`,
          opacity,
          filter: blurY > 0.3 ? `url(#${filterId})` : "drop-shadow(0 18px 34px rgba(14, 4, 34, 0.55))",
        }}
      >
        <Img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
      </div>
    </AbsoluteFill>
  );
};

export { IntroSlot } from "./IntroSlot";
