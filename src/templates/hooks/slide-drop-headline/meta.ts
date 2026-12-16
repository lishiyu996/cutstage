import type { HookMediaProps, HookTemplateMeta } from "../types";

export type SlideDropHeadlineProps = HookMediaProps & {
  /** 窗口下压后在顶部后方弹出的横排大字 */
  headline?: string;
  /** 大字颜色 */
  headlineColor?: string;
  /** 窗口开始下压并弹出大字的帧号 */
  dropFrom?: number;
};

export const slideDropHeadlineMeta: HookTemplateMeta<SlideDropHeadlineProps> = {
  id: "slide-drop-headline",
  title: "右侧切入拉满 + 下压出字",
  category: "hook",
  description:
    "参考大A可视化地图：16:9 窗口从右下角向上切入，左右出画（落位正平 0°），随后整体微缩并下压上沿，在窗口顶部后方弹出横排粗体大字。",
  tags: ["右侧切入", "满屏正平", "下压出字", "16:9"],
  recommendedRatio: "16:9",
  durationInFrames: 144,
  fps: 30,
  width: 1080,
  height: 1920,
  defaultProps: {
    ratio: "16:9",
    mediaType: "placeholder",
    cardTheme: "dark",
    headline: "看穿市场",
    headlineColor: "#FFFFFF",
    dropFrom: 117,
  },
};
