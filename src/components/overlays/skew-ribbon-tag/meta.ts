import type { TemplateMeta } from "../../../../market/types";

export const meta = {
  id: "overlay-skew-ribbon-tag",
  name: "斜切缎带字体条 · 双格式双配色",
  category: "component",
  tags: ["字体条", "弹窗", "斜切", "缎带", "荧光绿", "明黄", "透明叠层"],
  summary:
    "拆自「黑色星期五 / 超市也疯狂」双层参考图的可复用字体条：提供左下折角（top-left-fold）与右下垂尾（bottom-right-tail）两种格式，每种格式均配完整粗黑闭合边框并支持荧光绿 / 明黄双色。",
  durationInFrames: 60,
  fps: 30,
  width: 1080,
  height: 1920,
  transparent: true,
  previewFrame: 20,
  compositionId: "overlay-skew-ribbon-tag",
  exportName: "SkewRibbonTag",
  defaultProps: {
    text: "一比一复刻",
    variant: "top-left-fold",
    color: "green",
    x: 540,
    y: 840,
    fontSize: 84,
    scale: 1,
    enterFrom: 0,
    exitFrom: 48,
  },
  propsDoc: {
    text: "字体条文案（建议 2–6 字，自动按字数适配宽度）",
    variant: "几何格式：top-left-fold（左下黑折角）或 bottom-right-tail（右下黑垂尾）",
    color: "配色：green（#08E628 荧光绿）或 yellow（#FFEC00 明黄）",
    x: "中心横坐标（1080×1920 画布，默认 540）",
    y: "中心纵坐标（1080×1920 画布，默认 840）",
    fontSize: "字号 px（默认 84）",
    scale: "整体缩放倍率（默认 1）",
    enterFrom: "弹入起始帧（默认 0）",
    exitFrom: "离场起始帧；传 null 常驻（默认 48）",
  },
} satisfies TemplateMeta & {
  compositionId: string;
  fps: number;
  width: number;
  height: number;
};
