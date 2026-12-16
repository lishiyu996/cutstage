export const meta = {
  id: "card-16-9",
  name: "2D 样板卡 · 16:9 横屏",
  category: "component" as const,
  tags: ["2D卡片", "16:9", "横屏", "录屏底座"],
  summary: "16:9 标准横屏 2D 平面卡片（960×540），带参考网格与四角方向标，用于模拟桌面全屏或宽屏软件录屏。",
  durationInFrames: 30,
  fps: 30,
  width: 1080,
  height: 1920,
  previewFrame: 0,
  compositionId: "card-16-9",
  entry: "./ScreenCard.tsx",
  exportName: "ScreenCardPreview",
  defaultProps: {
    ratio: "16:9",
    theme: "dark",
  },
};
