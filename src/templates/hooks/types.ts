import type React from "react";
import type { AspectRatioKey, ScreenCardMediaType } from "../../components/ScreenCard";

export type HookMediaProps = {
  /** 标准 2D 画幅比例（16:9 / 4:3 / 3:4 / 9:16） */
  ratio?: AspectRatioKey;
  /** 素材路径（相对于 public/，如 active/clip.mp4）；为空或 placeholder 时显示标准网格样板卡 */
  mediaSrc?: string;
  /** 素材类型，默认 placeholder */
  mediaType?: ScreenCardMediaType;
  /** 视频起始偏移帧数（仅 mediaType="video" 时生效） */
  videoStartFrom?: number;
  /** 样板卡皮肤：dark / light */
  cardTheme?: "dark" | "light";
  /** 有真实素材时是否叠加参考网格（用于对齐调试） */
  showGuideOverlay?: boolean;
};

export type HookTemplateMeta<TProps extends Record<string, unknown> = Record<string, unknown>> = {
  id: string;
  title: string;
  category: "hook";
  description: string;
  tags: string[];
  /** 推荐默认画幅比例 */
  recommendedRatio: AspectRatioKey;
  durationInFrames: number;
  fps: 30;
  width: 1080;
  height: 1920;
  defaultProps: TProps;
};

export type HookTemplateEntry<TProps extends Record<string, unknown> = Record<string, unknown>> = {
  meta: HookTemplateMeta<TProps>;
  component: React.FC<TProps>;
};
