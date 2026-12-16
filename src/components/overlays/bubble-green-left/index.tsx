import { SpeechBubbleBase, type SpeechBubbleProps } from "../speech-bubble-shared";

export type BubbleGreenLeftProps = SpeechBubbleProps;

/**
 * 荧光绿底深黑字 + 左下尖角尾巴，尖角锚点过冲弹入（峰值 1.25x），离场垂直动态模糊上冲。
 */
const GREEN_LEFT_CONFIG = {
  tailSide: "left" as const,
  defaultText: "完全免费",
  defaultX: 180,
  defaultY: 980,
  defaultHeight: 215,
  defaultRadius: 62,
  defaultFontSize: 152,
  defaultPaddingX: 58,
  defaultBgColor: "#B8FF4B",
  defaultTextColor: "#262825",
  shadowColor: "rgba(18, 28, 12, 0.30)",
  enterFrames: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13, 15, 16],
  enterScales: [0.08, 0.38, 0.62, 0.86, 1.07, 1.2, 1.25, 1.24, 1.22, 1.19, 1.13, 1.06, 1.01, 1.0],
  exitFrames: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  exitY: [0, -28, -110, -245, -410, -610, -840, -1100, -1380, -1680],
  exitBlurY: [0, 5, 16, 26, 36, 44, 50, 54, 56, 58],
};

export const BubbleGreenLeft = (props: BubbleGreenLeftProps) => (
  <SpeechBubbleBase props={props} config={GREEN_LEFT_CONFIG} />
);
