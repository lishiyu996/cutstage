import React, { useId } from "react";
import {
  AbsoluteFill,
  Img,
  OffthreadVideo,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { FOCUS_BOX, FRAME, SAFE_AREA } from "../compile/rules";
import { BuiltinMockScreen } from "./MockScreens";
import {
  clamp01,
  computeWiggle,
  resolveWhipRelayDirection,
  safeTranslateZ,
  sampleFrame,
  solveCubicBezier,
} from "./math";
import type {
  CameraWorkbenchSpec,
  MediaSourceSpec,
  OverlayGuidesSpec,
  SampledPose,
} from "./types";

export type CameraWorkbenchStageProps = {
  spec: CameraWorkbenchSpec;
  guides?: Partial<OverlayGuidesSpec>;
};

const DEFAULT_GUIDES: OverlayGuidesSpec = {
  showSafeArea: false,
  showFocusBox: false,
  showSubtitleBand: false,
  showHud: false,
};

function resolveMediaUrl(src: string): string {
  if (/^(?:blob:|https?:|data:|\/)/i.test(src)) return src;
  return staticFile(src);
}

const MediaContent: React.FC<{
  source: MediaSourceSpec;
  fps: number;
  slotKey: string;
}> = ({ source, fps, slotKey }) => {
  if (source.kind.startsWith("builtin-") || !source.src) {
    return <BuiltinMockScreen kind={source.kind} />;
  }
  const url = resolveMediaUrl(source.src);
  const isVideo =
    source.isVideo ||
    source.kind === "project-video" ||
    /\.(mp4|mov|webm)(?:\?|$)/i.test(source.src);

  if (isVideo) {
    return (
      <OffthreadVideo
        key={`${slotKey}-${source.src}`}
        src={url}
        startFrom={Math.max(0, Math.round((source.videoStartSec ?? 0) * fps))}
        muted
        style={{ width: "100%", height: "100%", objectFit: "cover" }}
      />
    );
  }

  return (
    <Img
      key={`${slotKey}-${source.src}`}
      src={url}
      style={{ width: "100%", height: "100%", objectFit: "cover" }}
    />
  );
};

function buildCardTransform(
  pose: SampledPose,
  spec: CameraWorkbenchSpec,
  options: {
    wx: number;
    wy: number;
    extraPlaneX?: number;
    extraPlaneY?: number;
    extraZ?: number;
    shadowOffsetX?: number;
    shadowOffsetY?: number;
    focusOffsetX?: number;
    focusOffsetY?: number;
    isFlat2d: boolean;
  }
): string {
  const fx = pose.fx + (options.focusOffsetX ?? 0);
  const fy = pose.fy + (options.focusOffsetY ?? 0);
  const planeX = (0.5 - fx) * spec.cardWidth + (options.extraPlaneX ?? 0);
  const planeY = (0.5 - fy) * spec.cardHeight + (options.extraPlaneY ?? 0);
  const tx = options.wx + (options.shadowOffsetX ?? 0);
  const ty = options.wy + (options.shadowOffsetY ?? 0);
  const tz = safeTranslateZ(pose.z + (options.extraZ ?? 0), spec.perspective);

  if (options.isFlat2d && Math.abs(tz) < 0.5) {
    return `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${pose.zoom.toFixed(4)}) translate3d(${planeX.toFixed(1)}px, ${planeY.toFixed(1)}px, 0)`;
  }
  return `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, ${tz.toFixed(1)}px) rotateX(${pose.rx.toFixed(2)}deg) rotateY(${pose.ry.toFixed(2)}deg) rotateZ(${pose.rz.toFixed(2)}deg) scale(${pose.zoom.toFixed(4)}) translate3d(${planeX.toFixed(1)}px, ${planeY.toFixed(1)}px, 0)`;
}

type CardLayerParams = {
  id: string;
  opacity: number;
  extraPlaneX?: number;
  extraPlaneY?: number;
  extraZ?: number;
  focusOffsetX?: number;
  focusOffsetY?: number;
  children: React.ReactNode;
};

/**
 * 同源 Remotion 3D 运镜与运动切镜舞台组件：
 * 同时驱动工作台实时 `<Player />`、Remotion Studio 预览与 Agent 导出的成片复用。
 */
export const CameraWorkbenchStage: React.FC<CameraWorkbenchStageProps> = ({
  spec,
  guides: guidesOverride,
}) => {
  const frame = useCurrentFrame();
  const { fps: configFps } = useVideoConfig();
  const fps = spec.fps || configFps || 30;
  const rawId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const blurFilterId = `wb-blur-${rawId}`;
  const guides: OverlayGuidesSpec = { ...DEFAULT_GUIDES, ...guidesOverride };

  const sample = sampleFrame(spec, frame);
  const { pose, blurX, blurY } = sample;
  const hasBlur = blurX > 0.25 || blurY > 0.25;

  const { wx, wy } = computeWiggle(
    frame,
    pose.zoom,
    pose.wiggleAmp,
    spec.wiggleFreq,
    fps
  );

  // 计算画面 B 切入后的惯性聚焦偏移衰减（用于 motion-swap 与 cross-dissolve-motion）
  const cut = spec.cut;
  const decayFrames = Math.max(1, cut.relayDecayFrames || 12);
  let relayFocusX = 0;
  let relayFocusY = 0;
  if (
    cut.enabled &&
    (cut.mode === "motion-swap" || cut.mode === "cross-dissolve-motion") &&
    frame >= cut.cutAtFrame
  ) {
    const t = clamp01((frame - cut.cutAtFrame) / decayFrames);
    const remain = Math.pow(1 - t, 3);
    relayFocusX = cut.relayOffsetX * remain;
    relayFocusY = cut.relayOffsetY * remain;
  }

  // 构建待渲染的 3D 窗口层（单窗或双窗空间接力）
  const layers: CardLayerParams[] = [];
  let activeShotBadge = "SHOT A";
  let force3dContainer = false;

  if (!cut.enabled) {
    activeShotBadge = "SHOT A";
    layers.push({
      id: "single-a",
      opacity: 1,
      children: <MediaContent source={spec.shotA} fps={fps} slotKey="shotA" />,
    });
  } else if (cut.mode === "motion-swap" || cut.mode === "hard-cut") {
    const isB = frame >= cut.cutAtFrame;
    activeShotBadge = isB ? "SHOT B" : "SHOT A";
    layers.push({
      id: isB ? "swap-b" : "swap-a",
      opacity: 1,
      focusOffsetX: isB && cut.mode === "motion-swap" ? relayFocusX : 0,
      focusOffsetY: isB && cut.mode === "motion-swap" ? relayFocusY : 0,
      children: (
        <MediaContent
          source={isB ? spec.shotB : spec.shotA}
          fps={fps}
          slotKey={isB ? "shotB" : "shotA"}
        />
      ),
    });
  } else if (cut.mode === "cross-dissolve-motion") {
    const half = Math.max(1, cut.dissolveFrames / 2);
    const start = cut.cutAtFrame - half;
    const end = cut.cutAtFrame + half;
    const mix = clamp01((frame - start) / Math.max(1, end - start));
    activeShotBadge =
      mix <= 0.01 ? "SHOT A" : mix >= 0.99 ? "SHOT B" : `A→B ${Math.round(mix * 100)}%`;

    layers.push({
      id: "dissolve-unified",
      opacity: 1,
      focusOffsetX: mix > 0.5 ? relayFocusX : 0,
      focusOffsetY: mix > 0.5 ? relayFocusY : 0,
      children: (
        <div style={{ position: "relative", width: "100%", height: "100%" }}>
          {mix < 0.999 && (
            <div style={{ position: "absolute", inset: 0 }}>
              <MediaContent source={spec.shotA} fps={fps} slotKey="shotA" />
            </div>
          )}
          {mix > 0.001 && (
            <div style={{ position: "absolute", inset: 0, opacity: mix }}>
              <MediaContent source={spec.shotB} fps={fps} slotKey="shotB" />
            </div>
          )}
        </div>
      ),
    });
  } else {
    // whip-relay：双窗口同向空间接力滑切 / 推拉切
    const half = Math.max(1, cut.overlapFrames / 2);
    const start = cut.cutAtFrame - half;
    const end = cut.cutAtFrame + half;

    if (frame < start) {
      activeShotBadge = "SHOT A";
      layers.push({
        id: "relay-only-a",
        opacity: 1,
        children: <MediaContent source={spec.shotA} fps={fps} slotKey="shotA" />,
      });
    } else if (frame > end) {
      activeShotBadge = "SHOT B";
      layers.push({
        id: "relay-only-b",
        opacity: 1,
        children: <MediaContent source={spec.shotB} fps={fps} slotKey="shotB" />,
      });
    } else {
      const cutSample = sampleFrame(spec, cut.cutAtFrame);
      const dir = resolveWhipRelayDirection(
        spec,
        cutSample.vxPx,
        cutSample.vyPx,
        cutSample.vzPx
      );
      const u = clamp01((frame - start) / Math.max(1, end - start));
      const e = solveCubicBezier(u, [0.68, 0, 0.32, 1]);
      activeShotBadge = `RELAY ${dir.toUpperCase()} ${Math.round(u * 100)}%`;

      if (dir === "push-in" || dir === "pull-out") {
        force3dContainer = true;
        const sign = dir === "push-in" ? 1 : -1;
        const opacityA = clamp01(1 - Math.max(0, u - 0.3) / 0.55);
        const opacityB = clamp01(u / 0.55);
        layers.push({
          id: "relay-depth-b",
          opacity: opacityB,
          extraZ: -sign * 600 * (1 - e),
          children: <MediaContent source={spec.shotB} fps={fps} slotKey="shotB" />,
        });
        layers.push({
          id: "relay-depth-a",
          opacity: opacityA,
          extraZ: sign * 620 * e,
          children: <MediaContent source={spec.shotA} fps={fps} slotKey="shotA" />,
        });
      } else {
        const travelX =
          (dir === "left" ? -1 : dir === "right" ? 1 : 0) *
          (spec.cardWidth + cut.relayGapPx);
        const travelY =
          (dir === "up" ? -1 : dir === "down" ? 1 : 0) *
          (spec.cardHeight + cut.relayGapPx);
        const opacityA = u > 0.72 ? clamp01((1 - u) / 0.28) : 1;
        const opacityB = u < 0.28 ? clamp01(u / 0.28) : 1;

        layers.push({
          id: "relay-a",
          opacity: opacityA,
          extraPlaneX: travelX * e,
          extraPlaneY: travelY * e,
          children: <MediaContent source={spec.shotA} fps={fps} slotKey="shotA" />,
        });
        layers.push({
          id: "relay-b",
          opacity: opacityB,
          extraPlaneX: -travelX * (1 - e),
          extraPlaneY: -travelY * (1 - e),
          children: <MediaContent source={spec.shotB} fps={fps} slotKey="shotB" />,
        });
      }
    }
  }

  const isEntirelyFlat2d =
    !force3dContainer &&
    spec.keyframes.every(
      (kf) =>
        Math.abs(kf.rx) < 0.05 &&
        Math.abs(kf.ry) < 0.05 &&
        Math.abs(kf.rz) < 0.05 &&
        Math.abs(kf.z) < 0.5
    );
  const isFlat2d = isEntirelyFlat2d;

  const cardLeft = spec.originX - spec.cardWidth / 2;
  const cardTop = spec.originY - spec.cardHeight / 2;

  return (
    <AbsoluteFill
      style={{
        backgroundColor:
          spec.backdrop === "transparent"
            ? "transparent"
            : spec.backdrop === "dark-grid"
              ? "#0a0811"
              : "#06030C",
        overflow: "hidden",
      }}
    >
      {/* 底板背景层 */}
      {spec.backdrop === "project-purple" && (
        <Img
          src={staticFile("common/背景图片.jpg")}
          style={{
            position: "absolute",
            inset: 0,
            width: FRAME.width,
            height: FRAME.height,
            objectFit: "cover",
            opacity: 0.52,
          }}
        />
      )}
      {spec.backdrop === "dark-grid" && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(rgba(167, 139, 250, 0.09) 1px, transparent 1px), linear-gradient(90deg, rgba(167, 139, 250, 0.09) 1px, transparent 1px)",
            backgroundSize: "60px 60px",
          }}
        />
      )}

      {/* 3D 摄像机舞台容器 */}
      <AbsoluteFill
        style={{
          overflow: "hidden",
          filter: hasBlur ? `url(#${blurFilterId})` : undefined,
          ...(isFlat2d
            ? {}
            : {
                perspective: spec.perspective,
                perspectiveOrigin: `${spec.originX}px ${spec.originY}px`,
                transformStyle: "preserve-3d",
              }),
        }}
      >
        <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
          <defs>
            <filter
              id={blurFilterId}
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

        {layers.map((layer) => {
          const shadowTransform = buildCardTransform(pose, spec, {
            wx,
            wy,
            extraPlaneX: layer.extraPlaneX,
            extraPlaneY: layer.extraPlaneY,
            extraZ: layer.extraZ,
            shadowOffsetX: spec.shadow.offsetX,
            shadowOffsetY: spec.shadow.offsetY,
            focusOffsetX: layer.focusOffsetX,
            focusOffsetY: layer.focusOffsetY,
            isFlat2d,
          });
          const cardTransform = buildCardTransform(pose, spec, {
            wx,
            wy,
            extraPlaneX: layer.extraPlaneX,
            extraPlaneY: layer.extraPlaneY,
            extraZ: layer.extraZ,
            focusOffsetX: layer.focusOffsetX,
            focusOffsetY: layer.focusOffsetY,
            isFlat2d,
          });

          return (
            <React.Fragment key={layer.id}>
              {spec.shadow.enabled && (
                <div
                  style={{
                    position: "absolute",
                    left: cardLeft,
                    top: cardTop,
                    width: spec.cardWidth,
                    height: spec.cardHeight,
                    transformOrigin: "50% 50%",
                    transform: shadowTransform,
                    borderRadius: 24,
                    background: `rgba(7, 2, 20, ${spec.shadow.opacity.toFixed(3)})`,
                    filter: `blur(${spec.shadow.blur}px)`,
                    opacity: layer.opacity,
                    pointerEvents: "none",
                  }}
                />
              )}
              <div
                style={{
                  position: "absolute",
                  left: cardLeft,
                  top: cardTop,
                  width: spec.cardWidth,
                  height: spec.cardHeight,
                  transformOrigin: "50% 50%",
                  transform: cardTransform,
                  borderRadius: 22,
                  overflow: "hidden",
                  boxShadow:
                    "-16px 24px 36px rgba(8, 2, 22, 0.52), 0 0 0 2.5px rgba(255, 255, 255, 0.24)",
                  backgroundColor: "#120822",
                  opacity: layer.opacity,
                }}
              >
                {layer.children}
              </div>
            </React.Fragment>
          );
        })}
      </AbsoluteFill>

      {/* 安全区与视觉重心辅助参考层（仅预览参考用） */}
      {(guides.showSafeArea ||
        guides.showFocusBox ||
        guides.showSubtitleBand ||
        guides.showHud) && (
        <AbsoluteFill style={{ pointerEvents: "none" }}>
          {/* 橙框：画幅安全区 x:151-918, y:112-1593 */}
          {guides.showSafeArea && (
            <>
              <div
                style={{
                  position: "absolute",
                  left: SAFE_AREA.left,
                  top: SAFE_AREA.top,
                  width: SAFE_AREA.right - SAFE_AREA.left,
                  height: SAFE_AREA.bottom - SAFE_AREA.top,
                  border: "3px dashed rgba(255, 159, 67, 0.92)",
                  boxShadow: "inset 0 0 0 1px rgba(0,0,0,0.45)",
                  boxSizing: "border-box",
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    left: 10,
                    top: 8,
                    padding: "4px 10px",
                    borderRadius: 6,
                    background: "rgba(255, 159, 67, 0.92)",
                    color: "#1a0e04",
                    fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
                    fontSize: 18,
                    fontWeight: 700,
                  }}
                >
                  橙框安全区 151–918 · 112–1593
                </div>
              </div>
              {/* 字幕上方净画面底边 y = 1340 */}
              <div
                style={{
                  position: "absolute",
                  left: SAFE_AREA.left,
                  top: FRAME.usableBottom,
                  width: SAFE_AREA.right - SAFE_AREA.left,
                  borderTop: "2px dotted rgba(255, 159, 67, 0.65)",
                }}
              />
            </>
          )}

          {/* 绿框：视觉重心区 x:237-843, y:534-1136 + (540, 840) 十字准星 */}
          {guides.showFocusBox && (
            <>
              <div
                style={{
                  position: "absolute",
                  left: FOCUS_BOX.left,
                  top: FOCUS_BOX.top,
                  width: FOCUS_BOX.right - FOCUS_BOX.left,
                  height: FOCUS_BOX.bottom - FOCUS_BOX.top,
                  border: "3px solid rgba(105, 240, 174, 0.92)",
                  background: "rgba(105, 240, 174, 0.04)",
                  boxSizing: "border-box",
                }}
              >
                <div
                  style={{
                    position: "absolute",
                    right: 10,
                    top: 8,
                    padding: "4px 10px",
                    borderRadius: 6,
                    background: "rgba(105, 240, 174, 0.92)",
                    color: "#052214",
                    fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
                    fontSize: 18,
                    fontWeight: 700,
                  }}
                >
                  绿框重心 237–843 · 534–1136
                </div>
              </div>
              {/* 默认锚点 (540, 840) 十字准星 */}
              <div
                style={{
                  position: "absolute",
                  left: FRAME.anchorX - 24,
                  top: FRAME.anchorY - 1.5,
                  width: 48,
                  height: 3,
                  background: "#69F0AE",
                }}
              />
              <div
                style={{
                  position: "absolute",
                  left: FRAME.anchorX - 1.5,
                  top: FRAME.anchorY - 24,
                  width: 3,
                  height: 48,
                  background: "#69F0AE",
                }}
              />
              {/* 当前光轴原点标记（偏离默认锚点时显示品红圈） */}
              {(Math.abs(spec.originX - FRAME.anchorX) > 2 ||
                Math.abs(spec.originY - FRAME.anchorY) > 2) && (
                <div
                  style={{
                    position: "absolute",
                    left: spec.originX - 14,
                    top: spec.originY - 14,
                    width: 28,
                    height: 28,
                    borderRadius: 99,
                    border: "3px solid #e879f9",
                    background: "rgba(232, 121, 249, 0.25)",
                  }}
                />
              )}
            </>
          )}

          {/* 底部字幕参考带 y=1405, maxWidth=756 */}
          {guides.showSubtitleBand && (
            <div
              style={{
                position: "absolute",
                left: 540 - 756 / 2,
                top: 1405 - 56,
                width: 756,
                height: 112,
                borderRadius: 23,
                background: "rgba(0, 0, 0, 0.88)",
                border: "2px solid rgba(105, 240, 174, 0.55)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#69F0AE",
                fontFamily:
                  '"PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", system-ui, sans-serif',
                fontSize: 48,
                fontWeight: 800,
                letterSpacing: "0.03em",
              }}
            >
              底部字幕安全占位参考条
            </div>
          )}

          {/* 实时参数 HUD */}
          {guides.showHud && (
            <div
              style={{
                position: "absolute",
                left: 28,
                top: 28,
                padding: "14px 18px",
                borderRadius: 14,
                background: "rgba(8, 6, 14, 0.84)",
                border: "1.5px solid rgba(197, 123, 255, 0.45)",
                color: "#efe8ff",
                fontFamily: 'ui-monospace, "SF Mono", Menlo, monospace',
                fontSize: 20,
                lineHeight: 1.5,
                display: "flex",
                flexDirection: "column",
                gap: 2,
              }}
            >
              <div style={{ display: "flex", gap: 14, alignItems: "center" }}>
                <span style={{ color: "#c57bff", fontWeight: 700 }}>
                  F{String(frame).padStart(2, "0")}/{spec.durationInFrames}
                </span>
                <span style={{ color: "#69f0ae", fontWeight: 700 }}>
                  {activeShotBadge}
                </span>
                {cut.enabled && frame === cut.cutAtFrame && (
                  <span
                    style={{
                      padding: "1px 8px",
                      borderRadius: 6,
                      background: "#ff9f43",
                      color: "#1a0e04",
                      fontWeight: 800,
                    }}
                  >
                    CUT FRAME
                  </span>
                )}
              </div>
              <div style={{ color: "#b6adc9" }}>
                SPEED {sample.speedPx.toFixed(1)} px/f · BLUR {blurX.toFixed(1)}/{blurY.toFixed(1)}
              </div>
              <div style={{ color: "#988eb0" }}>
                F({pose.fx.toFixed(2)},{pose.fy.toFixed(2)}) · Z{pose.z >= 0 ? "+" : ""}
                {Math.round(pose.z)} · S{pose.zoom.toFixed(2)} · R({pose.rx.toFixed(1)}°,
                {pose.ry.toFixed(1)}°,{pose.rz.toFixed(1)}°)
              </div>
            </div>
          )}
        </AbsoluteFill>
      )}
    </AbsoluteFill>
  );
};
