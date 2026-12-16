import type { TemplateMeta } from "../../../../market/types";
import type { SubtitleBarGreenProps } from "./index";

export const meta = {
  id: "overlay-subtitle-bar-green",
  name: "底部字幕条 · 荧光绿硬切",
  category: "component",
  tags: ["字幕", "口播", "普惠体", "绿字", "安全区"],
  summary: "成片默认底部字幕：纯黑圆角底框搭配阿里巴巴普惠体 Black #69F0AE 绿字，逐句硬切显示。",
  durationInFrames: 90,
  fps: 30,
  width: 1080,
  height: 1920,
  transparent: true,
  previewFrame: 20,
  compositionId: "overlay-subtitle-bar-green",
  exportName: "SubtitleBarGreen",
  defaultProps: {
    color: "#69F0AE",
    fontSize: 57,
    bottomOffset: 515,
    lines: [
      { text: "它能让你无痛", from: 0, durationInFrames: 30 },
      { text: "加入风灵月影宗", from: 30, durationInFrames: 30 },
      { text: "打boss终于可以重拳出击了", from: 60, durationInFrames: 30 },
    ],
  },
  propsDoc: {
    text: "单句字幕，在 lines 缺省或为空时显示。",
    lines: "逐句时间轴，每项填写 text、from、durationInFrames，可选 highlight。时间单位为帧，重叠时先列出的正在播出的句子优先。",
    color: "字幕文字填充色，默认 #69F0AE。",
    highlight: "可选默认高亮关键词，逐句 highlight 优先。不传则整句统一使用 color。",
    highlightColor: "关键词高亮颜色，默认 #FFFFFF。",
    fontSize: "字号（1080×1920 基准），默认 57。",
    y: "字幕中心距画布顶部的像素值，优先于 bottomOffset。",
    bottomOffset: "字幕中心距画布底部的像素值，默认 515（对应 y = 1405）。",
  },
} satisfies TemplateMeta & { defaultProps: SubtitleBarGreenProps };
