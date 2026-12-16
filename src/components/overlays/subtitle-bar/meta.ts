import type { TemplateMeta } from "../../../../market/types";
import type { SubtitleBarProps } from "./index";

export const meta = {
  id: "overlay-subtitle-bar",
  name: "底部字幕条",
  category: "component",
  tags: ["字幕", "口播", "普惠体", "安全区"],
  summary: "固定落在底部安全区的纯黑圆角底 + 荧光绿粗黑体字幕，支持多句时间轴与快速淡入。",
  durationInFrames: 90,
  fps: 30,
  width: 1080,
  height: 1920,
  transparent: true,
  previewFrame: 25,
  compositionId: "overlay-subtitle-bar",
  exportName: "SubtitleBar",
  defaultProps: {
    y: 1460,
    color: "#75FFB5",
    lines: [
      { text: "不用登录，没有广告", from: 0, durationInFrames: 42 },
      { text: "直接点一下就能开始玩", from: 45, durationInFrames: 45 },
    ],
  },
  propsDoc: {
    text: "单句字幕，在 lines 缺省或为空时显示。",
    lines: "逐句时间轴，每项填写 text、from、durationInFrames，可选 highlight。",
    color: "字幕主字色（默认荧光绿 #75FFB5，默认使用阿里巴巴普惠体 3.0 115 Black）。",
    highlight: "单句模式可选高亮关键词。",
    highlightColor: "可选关键词强调色；不填时整句统一为主字色。",
    y: "字幕中心纵坐标，默认 1460（底部安全区 1380-1520）。",
    bottomOffset: "可选，距底边像素值；设置后覆盖 y。",
  },
} satisfies TemplateMeta & { defaultProps: SubtitleBarProps };
