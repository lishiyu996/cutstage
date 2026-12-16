import type { TemplateMeta } from "../../../../market/types";

export const meta = {
  id: "overlay-bubble-blue-right",
  name: "对话气泡 · 蓝底右下尖角",
  category: "component",
  tags: ["弹窗", "对话气泡", "卖点", "蓝色", "透明叠层"],
  summary: "复刻 10月25日 参考片末尾蓝底白字气泡弹窗：右下尖角锚点过冲弹入，支持垂直动态模糊向上冲出。",
  durationInFrames: 60,
  fps: 30,
  width: 1080,
  height: 1920,
  transparent: true,
  previewFrame: 24,
  compositionId: "overlay-bubble-blue-right",
  exportName: "BubbleBlueRight",
  defaultProps: {
    text: "无需登录",
    x: 250,
    y: 534,
    enterFrom: 0,
    exitFrom: 45,
  },
  propsDoc: {
    text: "气泡内展示文案（建议 2–5 字短词，自动限宽在安全区内）",
    x: "气泡左上角横坐标（1080×1920 安全区内，默认 250）",
    y: "气泡左上角纵坐标（1080×1920 安全区内，默认 534）",
    width: "可选，自定义气泡宽度（px）",
    height: "可选，自定义气泡主体高度（默认 201）",
    fontSize: "可选，字号（默认 148）",
    bgColor: "可选，气泡填充色（默认 #3A54FB）",
    textColor: "可选，文字颜色（默认 #FFFFFF）",
    enterFrom: "弹入起始帧（默认 0）",
    exitFrom: "垂直动态模糊上冲离场起始帧；传 null 则常驻不退场（默认 45）",
    scale: "可选，整体缩放倍率（默认 1）",
  },
} satisfies TemplateMeta & {
  compositionId: string;
  fps: number;
  width: number;
  height: number;
};
