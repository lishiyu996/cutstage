import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { HookBackground, hookValue, ScreenCard, SCREEN_CARD_PRESETS } from "../shared";
import { swish3DEnterMeta, type Swish3DEnterProps } from "./meta";

export { swish3DEnterMeta };
export type { Swish3DEnterProps };

export const Swish3DEnter: React.FC<Swish3DEnterProps> = (rawProps) => {
  const props = { ...swish3DEnterMeta.defaultProps, ...rawProps };
  const frame = useCurrentFrame();

  const music = props.reference === "music";
  const sign = props.tiltSide === "right-near" ? -1 : 1;
  const ratio = props.ratio ?? "9:16";
  const height = music ? 1935 : 1595;
  const entry = [0, 5, 8, 11, 16, 23];
  const x = hookValue(frame, entry, music ? [-568, -598, -642, -137, 77, 73] : [-568, -598, -661, -251, 11, 11]);
  const y = hookValue(frame, entry, music ? [731, 686, -51, 105, 113, 86] : [731, 686, -39, -139, -128, -128]);
  const pitch = hookValue(frame, entry, music ? [-22, -22, 55, 34, 24, 24] : [-22, -22, 39, 26, 17, 17]);
  const yaw = hookValue(frame, entry, music ? [-12, -12, 30, 14, 13, 13] : [-12, -12, 22, 17, 17, 17]);
  const roll = hookValue(frame, entry, music ? [-42, -42, -14, -6.4, -3.5, -3.5] : [-42, -42, -10, -7.3, -3.5, -3.5]);
  const scale = hookValue(frame, entry, music ? [0.93, 0.93, 1.12, 1.06, 1, 1] : [1.13, 1.13, 1.02, 1.025, 1, 1]);
  const transform = `translate3d(${x * sign}px, ${y}px, 0) perspective(1900px) rotateX(${pitch}deg) rotateY(${yaw * sign}deg) rotateZ(${roll * sign}deg) scale(${scale})`;

  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <HookBackground />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        <ScreenCard
          ratio={ratio}
          width={Math.round(height * SCREEN_CARD_PRESETS[ratio].aspect)}
          borderRadius={12}
          borderWidth={0}
          boxShadow={`${-23 * sign}px 37px 22px #0b0418a8`}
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
