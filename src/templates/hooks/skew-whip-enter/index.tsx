import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { HookBackground, hookValue, ScreenCard, SCREEN_CARD_PRESETS } from "../shared";
import { skewWhipEnterMeta, type SkewWhipEnterProps } from "./meta";

export { skewWhipEnterMeta };
export type { SkewWhipEnterProps };

export const SkewWhipEnter: React.FC<SkewWhipEnterProps> = (rawProps) => {
  const props = { ...skewWhipEnterMeta.defaultProps, ...rawProps };
  const frame = useCurrentFrame();

  const ratio = props.ratio ?? "4:3";
  const height = 1450;
  const localFrame = frame - (props.delayFrames ?? 2);
  const x = hookValue(localFrame, [0, 1, 2, 3, 5, 10], [1720, 895, 530, 315, 115, 85]);
  const transform = `translate3d(${x}px, 313px, 0) perspective(2150px) rotateX(9deg) rotateY(17deg) rotateZ(-5deg)`;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <HookBackground />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        <ScreenCard
          ratio={ratio}
          width={Math.round(height * SCREEN_CARD_PRESETS[ratio].aspect)}
          borderRadius={6}
          borderWidth={0}
          boxShadow="0 18px 45px #10051e80"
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
