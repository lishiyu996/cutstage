import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { HOOK_TITLE_FONT, HookBackground, hookValue, ScreenCard, SCREEN_CARD_PRESETS } from "../shared";
import { zoomBehindHeadlineMeta, type ZoomBehindHeadlineProps } from "./meta";

export { zoomBehindHeadlineMeta };
export type { ZoomBehindHeadlineProps };

export const ZoomBehindHeadline: React.FC<ZoomBehindHeadlineProps> = (rawProps) => {
  const props = { ...zoomBehindHeadlineMeta.defaultProps, ...rawProps };
  const frame = useCurrentFrame();

  const ratio = props.ratio ?? "4:3";
  const height = 1012;
  const entry = [0, 2, 5, 10, 15];
  const scale = hookValue(frame, entry, [0.54, 0.73, 0.88, 0.97, 1]);
  const x = hookValue(frame, entry, [0, -8, -10, 43, 49]);
  const y = hookValue(frame, entry, [0, 16, 52, 65, 65]);
  const pitch = hookValue(frame, entry, [0, 6, 12, 3, 2.3]);
  const yaw = hookValue(frame, entry, [0, 7, 13, 15, 15.6]);
  const roll = hookValue(frame, entry, [0, -6, -10, -11.5, -11.5]);
  const perspective = hookValue(frame, entry, [1900, 1900, 1570, 1100, 1000]);
  const transform = `translate3d(${x}px, ${y}px, 0) perspective(${perspective}px) rotateX(${pitch}deg) rotateY(${yaw}deg) rotateZ(${roll}deg) scale(${scale})`;

  const titleFrame = frame - (props.headlineFrom ?? 15);
  const titleY = hookValue(titleFrame, [0, 3, 7, 11, 14], [185, 90, 16, -8, 0]);
  const opacity = hookValue(titleFrame, [0, 3], [0, 1]);
  const glow = props.glowColor ?? "#FFE2A8";

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <HookBackground />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        {props.headline && (
          <div
            style={{
              position: "absolute",
              fontFamily: HOOK_TITLE_FONT,
              lineHeight: 1,
              pointerEvents: "none",
              top: 321,
              width: "100%",
              fontSize: 220,
              textAlign: "center",
              color: props.headlineColor ?? "#4DA3FF",
              opacity,
              transform: `translate(-63px, ${titleY}px) scaleX(1.05) rotate(-2.5deg)`,
              textShadow: "0 8px 20px #276cda99",
            }}
          >
            {props.headline}
          </div>
        )}
        <ScreenCard
          ratio={ratio}
          width={Math.round(height * SCREEN_CARD_PRESETS[ratio].aspect)}
          borderRadius={12}
          borderColor={glow}
          borderWidth={4}
          boxShadow={`0 0 23px ${glow}70, 0 20px 56px #10051e80`}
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
