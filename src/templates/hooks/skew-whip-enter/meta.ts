import type { HookMediaProps, HookTemplateMeta } from "../types";

export type SkewWhipEnterProps = HookMediaProps & {
  /** 入场前保留纯紫底的呼吸帧数（默认 2 帧） */
  delayFrames?: number;
};

export const skewWhipEnterMeta: HookTemplateMeta<SkewWhipEnterProps> = {
  id: "skew-whip-enter",
  title: "右侧横贯 3D 急刹入场",
  category: "hook",
  description:
    "参考单机游戏辅助工具：紫底留白 2 帧后，横贯屏宽的 4:3 窗口从右侧高速切入，落位后顶边向右略降，卡片延伸至画面下方。",
  tags: ["右侧急刹", "横贯全屏", "3D倾角", "4:3"],
  recommendedRatio: "4:3",
  durationInFrames: 60,
  fps: 30,
  width: 1080,
  height: 1920,
  defaultProps: {
    ratio: "4:3",
    mediaType: "placeholder",
    cardTheme: "dark",
    delayFrames: 2,
  },
};
