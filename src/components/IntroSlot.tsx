import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import type { IntroConfig } from "../script/types";

export type IntroSlotProps = {
  toolName: string;
  /** 已校验存在的 logo 路径（相对 `public/`，例如 `active/素材/logo.png`），不存在时传 null */
  logoSrc?: string | null;
  /** 片头配置 */
  intro?: IntroConfig;
  /** 已解析存在的片头视频路径（相对 `public/`，如 `intro/custom.webm` 或 `active/素材/intro.mp4`） */
  resolvedVideoSrc?: string | null;
  durationInFrames: number;
  /** 粗剪模式可静音片头音轨 */
  muted?: boolean;
};

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/**
 * 可插拔片头槽位：
 * 1. `mode === "none"` 或 `durationInFrames <= 0`：不渲染任何片头；
 * 2. `mode === "video"` 且视频文件存在：直接叠入用户自备的片头视频（支持透明底 WebM / ProRes MOV / MP4）；
 * 3. 未接入自定义片头（默认占位模式）：渲染通用片头占位卡，明确提醒用户放入自己的片头或设为 `none`。
 */
export const IntroSlot: React.FC<IntroSlotProps> = ({
  toolName,
  logoSrc,
  intro,
  resolvedVideoSrc,
  durationInFrames,
  muted = false,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (intro?.mode === "none" || durationInFrames <= 0) {
    return null;
  }

  const exitFrames = Math.min(7, Math.max(1, Math.floor(durationInFrames * 0.2)));
  const exitStart = durationInFrames - exitFrames;
  const shouldCleanExit = intro?.mode === "video" ? Boolean(intro.cleanExit) : true;
  const exitP = shouldCleanExit && frame >= exitStart
    ? interpolate(frame, [exitStart, durationInFrames], [0, 1], clamp)
    : 0;
  const exitDy = -1950 * exitP * exitP * exitP;

  if (intro?.mode === "video" && resolvedVideoSrc) {
    return (
      <AbsoluteFill style={{ transform: `translate3d(0, ${exitDy.toFixed(1)}px, 0)` }}>
        <OffthreadVideo
          src={staticFile(resolvedVideoSrc)}
          muted={muted}
          volume={muted ? 0 : (intro.volume ?? 1)}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      </AbsoluteFill>
    );
  }

  // 默认占位提示卡（提醒用户自行制作并接入片头）
  const enter = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 180, mass: 0.8 },
  });
  const backdropAlpha = interpolate(frame, [0, 8], [0, 0.92], clamp);
  const cardScale = interpolate(enter, [0, 1], [0.84, 1]);
  const cardY = interpolate(enter, [0, 1], [140, 0]);

  return (
    <AbsoluteFill style={{ transform: `translate3d(0, ${exitDy.toFixed(1)}px, 0)` }}>
      <AbsoluteFill
        style={{
          background: "radial-gradient(110% 70% at 50% 42%, rgba(44, 18, 78, 0.96) 0%, rgba(11, 5, 22, 0.98) 100%)",
          opacity: backdropAlpha,
        }}
      />
      <AbsoluteFill
        style={{
          alignItems: "center",
          justifyContent: "center",
          padding: "0 120px",
        }}
      >
        <div
          style={{
            width: 680,
            padding: "56px 48px 48px",
            borderRadius: 40,
            background: "rgba(255, 255, 255, 0.97)",
            boxShadow: "0 32px 80px rgba(0, 0, 0, 0.55)",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 26,
            transform: `translate3d(0, ${cardY.toFixed(1)}px, 0) scale(${cardScale.toFixed(4)})`,
          }}
        >
          <div
            style={{
              padding: "8px 20px",
              borderRadius: 999,
              background: "#F3E8FF",
              border: "2px dashed #9333EA",
              color: "#6B21A8",
              fontSize: 24,
              fontWeight: 700,
              fontFamily: '"PingFang SC", "Hiragino Sans GB", sans-serif',
              letterSpacing: 1,
            }}
          >
            自定义片头插槽（占位预览）
          </div>

          {logoSrc ? (
            <div
              style={{
                width: 196,
                height: 196,
                borderRadius: 40,
                background: "#F8FAFC",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 20,
                boxShadow: "inset 0 0 0 2px rgba(15, 23, 42, 0.06)",
              }}
            >
              <Img
                src={staticFile(logoSrc)}
                style={{ width: "100%", height: "100%", objectFit: "contain" }}
              />
            </div>
          ) : (
            <div
              style={{
                width: 160,
                height: 160,
                borderRadius: 36,
                border: "3px dashed #CBD5E1",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#64748B",
                fontSize: 28,
                fontWeight: 700,
                fontFamily: '"PingFang SC", sans-serif',
              }}
            >
              LOGO
            </div>
          )}

          <div
            style={{
              color: "#0F172A",
              fontSize: toolName.length > 12 ? 48 : 58,
              fontWeight: 900,
              lineHeight: 1.15,
              textAlign: "center",
              fontFamily: '"AlibabaPuHuiTiBlack", "PingFang SC", sans-serif',
              wordBreak: "break-word",
            }}
          >
            {toolName || "未命名工具"}
          </div>

          <div
            style={{
              color: "#475569",
              fontSize: 23,
              lineHeight: 1.45,
              textAlign: "center",
              fontFamily: '"PingFang SC", "Hiragino Sans GB", sans-serif',
            }}
          >
            请将自制片头放入 public/intro/ 并在剧本配置 intro，
            <br />
            或设 intro.mode = &quot;none&quot; 关闭片头
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
