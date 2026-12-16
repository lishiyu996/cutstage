import React from "react";
import { loadFont } from "@remotion/fonts";
import { interpolate, staticFile } from "remotion";
import { StageBackground } from "../../components/StageBackground";

export {
  ScreenCard,
  SCREEN_CARD_PRESETS,
  SCREEN_CARD_LIST,
  getScreenCardSize,
} from "../../components/ScreenCard";
export type { AspectRatioKey, ScreenCardProps } from "../../components/ScreenCard";

/** 入场关键帧之间插值，首尾保持落位姿态。 */
export const hookValue = (frame: number, frames: number[], values: number[]) =>
  interpolate(frame, frames, values, {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

export const HOOK_W = 1080;
export const HOOK_H = 1920;
export const HOOK_FPS = 30;
export const HOOK_TITLE_FONT = "YouSheBiaoTiHei";

loadFont({
  family: HOOK_TITLE_FONT,
  url: staticFile("common/fonts/YouSheBiaoTiHei.ttf"),
});

/** 公共舞台底板（未接入自定义底图时自动回退为深色渐变舞台底板） */
export const HookBackground: React.FC<{ dimOpacity?: number; imageSrc?: string | null }> = ({
  dimOpacity = 0.08,
  imageSrc,
}) => <StageBackground imageSrc={imageSrc} dimOpacity={dimOpacity} />;
