import type { TemplateMeta } from "../../../../market/types";

export const meta = {
  id: "overlay-pop-cards",
  name: "弹出卡片",
  category: "component",
  tags: ["卡片", "弹出", "透明叠层"],
  summary: "依次弹出带文字和可选设备图标的卡片，统一缩小淡出。",
  durationInFrames: 64,
  fps: 30,
  width: 1080,
  height: 1920,
  transparent: true,
  previewFrame: 38,
  compositionId: "overlay-pop-cards",
  exportName: "PopCards",
  defaultProps: {
    cards: [
      { label: "手机", sub: "随时打开就玩", icon: "phone" },
      { label: "电脑", sub: "大屏键鼠畅玩", icon: "desktop" },
    ],
    exitFrom: 57,
  },
  propsDoc: {
    cards: "按弹出顺序填写卡片，包含必填标题 label、可选副标题 sub 和设备图标 icon",
    exitFrom: "统一收起的起始帧",
    stagger: "相邻卡片弹出的间隔帧数（默认 25）",
  },
} satisfies TemplateMeta;
