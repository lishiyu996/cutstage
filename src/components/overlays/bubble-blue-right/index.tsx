import { SpeechBubbleBase, type SpeechBubbleProps } from "../speech-bubble-shared";

export type BubbleBlueRightProps = SpeechBubbleProps;

/**
 * 蓝底白字 + 右下尖角尾巴，尖角锚点过冲弹入（峰值 1.27x），离场垂直动态模糊上冲。
 */
const BLUE_RIGHT_CONFIG = {
  tailSide: "right" as const,
  defaultText: "无需登录",
  defaultX: 250,
  defaultY: 534,
  defaultHeight: 201,
  defaultRadius: 56,
  defaultFontSize: 148,
  defaultPaddingX: 52,
  defaultBgColor: "#3A54FB",
  defaultTextColor: "#FFFFFF",
  shadowColor: "rgba(15, 22, 58, 0.34)",
  enterFrames: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 15, 16],
  enterScales: [0.08, 0.39, 0.63, 0.87, 1.08, 1.22, 1.27, 1.26, 1.24, 1.21, 1.14, 1.07, 1.01, 1.0],
  exitFrames: [0, 1, 2, 3, 4, 5, 6, 7],
  exitY: [0, -24, -96, -212, -348, -490, -680, -900],
  exitBlurY: [0, 4, 14, 24, 34, 42, 48, 52],
};

export const BubbleBlueRight = (props: BubbleBlueRightProps) => (
  <SpeechBubbleBase props={props} config={BLUE_RIGHT_CONFIG} />
);
