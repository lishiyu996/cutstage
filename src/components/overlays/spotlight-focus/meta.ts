import type { TemplateMeta } from "../../../../market/types";
import type { SpotlightFocusProps } from "./index";

export const meta = {
  id: "overlay-spotlight-focus",
  name: "局部聚光灯框",
  category: "component",
  tags: ["聚光灯", "暗罩", "录屏", "焦点"],
  summary: "用带描边的透明窗口露出录屏功能区，同时压暗周围画面。",
  durationInFrames: 90,
  fps: 30,
  width: 1080,
  height: 1920,
  transparent: true,
  previewFrame: 44,
  compositionId: "overlay-spotlight-focus",
  exportName: "SpotlightFocus",
  defaultProps: {
    dimOpacity: 0.52,
    items: [
      { x: 0.19, y: 0.41, width: 0.62, height: 0.075, from: 0, durationInFrames: 30, label: "搜索框" },
      { x: 0.43, y: 0.43, width: 0.4, height: 0.085, from: 30, durationInFrames: 30, label: "智能排版" },
      { x: 0.16, y: 0.39, width: 0.42, height: 0.09, from: 60, durationInFrames: 30, label: "导出选项" },
    ],
  },
  propsDoc: {
    items: "窗口列表。左上角 x、y 与 width、height 均为画布 0..1 比例，from、durationInFrames 单位为帧。borderRadius 单位为像素，默认 24。label 可选。重叠时先列出的有效窗口优先。",
    dimOpacity: "暗罩不透明度，范围 0..1，默认 0.52。",
  },
} satisfies TemplateMeta & { defaultProps: SpotlightFocusProps };
