import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { HOOK_TITLE_FONT, HookBackground, hookValue, ScreenCard, SCREEN_CARD_PRESETS } from "../shared";
import { slideDropHeadlineMeta, type SlideDropHeadlineProps } from "./meta";

export { slideDropHeadlineMeta };
export type { SlideDropHeadlineProps };

export const SlideDropHeadline: React.FC<SlideDropHeadlineProps> = (rawProps) => {
  const props = { ...slideDropHeadlineMeta.defaultProps, ...rawProps };
  const frame = useCurrentFrame();

  const ratio = props.ratio ?? "16:9";
  const height = 1490;
  const entry = [0, 3, 6, 10, 18, 29];
  const x = hookValue(frame, entry, [1560, 640, 655, 652, 150, 0]);
  const y = hookValue(frame, entry, [720, 690, 360, 157, -6, -15]);
  const scale = hookValue(frame, entry, [0.48, 0.55, 0.74, 0.85, 0.91, 1]);
  const dropFrame = frame - (props.dropFrom ?? 117);
  const dropY = hookValue(dropFrame, [0, 5, 12, 17], [0, -6, -8, -8]);
  const dropScale = hookValue(dropFrame, [0, 5, 12, 17], [1, 0.94, 0.87, 0.87]);
  const titleY = hookValue(dropFrame, [0, 5, 10, 16], [255, 105, 0, 0]);
  const opacity = hookValue(dropFrame, [4, 12], [0, 1]);
  const transform = `translate3d(${x}px, ${y + dropY}px, 0) scale(${scale * dropScale})`;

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
              top: 92,
              width: "100%",
              fontSize: 198,
              letterSpacing: 4,
              textAlign: "center",
              color: props.headlineColor ?? "#FFFFFF",
              opacity,
              transform: `translateY(${titleY}px) scaleX(1.08)`,
              textShadow: "0 0 20px #ffffff65",
            }}
          >
            {props.headline}
          </div>
        )}
        <ScreenCard
          ratio={ratio}
          width={Math.round(height * SCREEN_CARD_PRESETS[ratio].aspect)}
          borderRadius={8}
          borderColor="#d4a54c"
          borderWidth={3}
          boxShadow="0 0 16px #be8d4188"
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
