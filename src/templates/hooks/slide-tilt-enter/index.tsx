import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { HOOK_TITLE_FONT, HookBackground, hookValue, ScreenCard, SCREEN_CARD_PRESETS } from "../shared";
import { slideTiltEnterMeta, type SlideTiltEnterProps } from "./meta";

export { slideTiltEnterMeta };
export type { SlideTiltEnterProps };

export const SlideTiltEnter: React.FC<SlideTiltEnterProps> = (rawProps) => {
  const props = { ...slideTiltEnterMeta.defaultProps, ...rawProps };
  const frame = useCurrentFrame();

  const opus = props.reference === "opus";
  const sideText = props.sideText ?? (opus ? "" : "格式转换");
  const ratio = props.ratio ?? "4:3";
  const height = opus ? 1200 : 1380;
  const frames = [0, 4, 7, 10, 15, 21];
  const scale = hookValue(frame, frames, opus ? [0.39, 0.47, 0.71, 0.81, 0.94, 1] : [0.4, 0.56, 0.75, 0.94, 1, 1]);
  const x = hookValue(frame, frames, opus ? [1040, 875, 500, 427, 382, 360] : [1060, 540, 290, 167, 172, 175]);
  const y = hookValue(frame, frames, opus ? [40, 30, -99, -129, -133, -143] : [40, 12, -12, -56, -59, -61]);
  const yaw = hookValue(frame, [0, 10, 21], opus ? [16, 18, 19] : [18, 29, 29]);
  const roll = hookValue(frame, [0, 10, 21], opus ? [-5, -5, -5] : [-9, -12, -12]);
  const transform = `translate3d(${x}px, ${y}px, 0) perspective(1900px) rotateX(${opus ? 3 : 5}deg) rotateY(${yaw}deg) rotateZ(${roll}deg) scale(${scale})`;

  const sideFrame = frame - (props.sideTextFrom ?? 41);
  const sideY = hookValue(sideFrame, [0, 4, 9, 14], [-460, -140, 18, 0]);
  const opacity = hookValue(sideFrame, [0, 4], [0, 1]);
  const glow = props.glowColor ?? "#FFB84D";

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <HookBackground />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        {sideText && (
          <div
            style={{
              position: "absolute",
              fontFamily: HOOK_TITLE_FONT,
              lineHeight: 1,
              pointerEvents: "none",
              zIndex: 1,
              right: 150,
              top: 212,
              writingMode: "vertical-rl",
              fontSize: 255,
              letterSpacing: -62,
              color: props.sideTextColor ?? "#FFB224",
              opacity,
              transform: `translateY(${sideY}px) rotate(-17deg)`,
              WebkitTextStroke: "2px #ffda87",
              textShadow: "0 0 22px #ffaa35bd, 0 8px 0 #d9831b",
            }}
          >
            {sideText}
          </div>
        )}
        <ScreenCard
          ratio={ratio}
          width={Math.round(height * SCREEN_CARD_PRESETS[ratio].aspect)}
          borderRadius={14}
          borderColor={glow}
          borderWidth={4}
          boxShadow={`0 0 24px ${glow}88, 0 28px 60px #10051e80`}
          mediaSrc={props.mediaSrc}
          mediaType={props.mediaType}
          videoStartFrom={props.videoStartFrom}
          theme={props.cardTheme ?? "dark"}
          showGuideOverlay={props.showGuideOverlay}
          style={{ transform }}
        />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
