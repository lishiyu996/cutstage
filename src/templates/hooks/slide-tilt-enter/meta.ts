import type { HookMediaProps, HookTemplateMeta } from "../types";

export type SlideTiltEnterProps = HookMediaProps & {
  /** 两条参考共享入场方向，落位裁切分别按素材构图。 */
  reference?: "format-converter" | "opus";
  /** 窗口外框微发光颜色 */
  glowColor?: string;
  /** 可选：窗口右侧滑入的竖排强调大字（空字符串隐藏，格式转换变体默认显示「格式转换」） */
  sideText?: string;
  /** 竖排大字颜色 */
  sideTextColor?: string;
  /** 竖排大字开始滑入的帧号 */
  sideTextFrom?: number;
};

export const slideTiltEnterMeta: HookTemplateMeta<SlideTiltEnterProps> = {
  id: "slide-tilt-enter",
  title: "右侧 3D 斜飞入场",
  category: "hook",
  description:
    "参考格式转换/Opus 5.5：4:3 窗口带暖光边从右侧 3D 透视高速切入，落位左近右远，底边向右抬升，可选右侧竖排大字滑入。",
  tags: ["3D入场", "右侧滑入", "左近右远", "4:3"],
  recommendedRatio: "4:3",
  durationInFrames: 60,
  fps: 30,
  width: 1080,
  height: 1920,
  defaultProps: {
    reference: "format-converter",
    ratio: "4:3",
    mediaType: "placeholder",
    cardTheme: "dark",
    glowColor: "#FFB84D",
    sideTextColor: "#FFB224",
    sideTextFrom: 41,
  },
};
