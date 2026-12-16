import type { HookMediaProps, HookTemplateMeta } from "../types";

export type ZoomBehindHeadlineProps = HookMediaProps & {
  /** 从窗口背后上沿升起的大字标题 */
  headline?: string;
  /** 标题文字颜色 */
  headlineColor?: string;
  /** 标题开始升起的帧号 */
  headlineFrom?: number;
  /** 窗口微发光描边颜色 */
  glowColor?: string;
};

export const zoomBehindHeadlineMeta: HookTemplateMeta<ZoomBehindHeadlineProps> = {
  id: "zoom-behind-headline",
  title: "景深推近 + 窗后藏字",
  category: "hook",
  description:
    "参考墨宝文稿校对：4:3 窗口从中央远景快速 3D 推近至左近右远、上沿向右抬升的超宽构图，随后粗体大字从窗口背后上沿升起。",
  tags: ["缩放推近", "窗后藏字", "左近右远", "4:3"],
  recommendedRatio: "4:3",
  durationInFrames: 60,
  fps: 30,
  width: 1080,
  height: 1920,
  defaultProps: {
    ratio: "4:3",
    mediaType: "placeholder",
    cardTheme: "dark",
    headline: "错别字多",
    headlineColor: "#4DA3FF",
    headlineFrom: 15,
    glowColor: "#FFE2A8",
  },
};
