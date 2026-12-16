import type { TemplateMeta } from "../../../../market/types";
import type { HighlightSweepProps } from "./index";

export const meta = {
  id: "overlay-highlight-sweep",
  name: "荧光笔划词条",
  category: "component",
  tags: ["荧光笔", "划词", "文字", "强调"],
  summary: "从左到右刷亮录屏中的重点文本区域，落位后持续显示。",
  durationInFrames: 75,
  fps: 30,
  width: 1080,
  height: 1920,
  transparent: true,
  previewFrame: 50,
  compositionId: "overlay-highlight-sweep",
  exportName: "HighlightSweep",
  defaultProps: {
    highlights: [
      { x: 0.23, y: 0.42, width: 0.54, height: 0.023, from: 6, color: "#FFE047" },
      { x: 0.23, y: 0.465, width: 0.41, height: 0.023, from: 31, color: "#B983FF" },
    ],
  },
  propsDoc: {
    highlights: "高亮区域列表。左上角 x、y 与 width、height 均为画布 0..1 比例。from 是起始帧，sweepFrames 默认 12，opacity 默认 0.55。color 可选黄 #FFE047（默认）、紫 #B983FF、青 #4DF0C8，或自定义 CSS 颜色。",
  },
} satisfies TemplateMeta & { defaultProps: HighlightSweepProps };
