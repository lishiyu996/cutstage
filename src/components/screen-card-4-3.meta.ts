export const meta = {
  id: "card-4-3",
  name: "2D 样板卡 · 4:3 横窗",
  category: "component" as const,
  tags: ["2D卡片", "4:3", "横窗", "录屏底座"],
  summary: "4:3 标准横窗 2D 平面卡片（960×720），带参考网格与四角方向标，用于模拟局部软件窗口或文稿编辑区。",
  durationInFrames: 30,
  fps: 30,
  width: 1080,
  height: 1920,
  previewFrame: 0,
  compositionId: "card-4-3",
  entry: "./ScreenCard.tsx",
  exportName: "ScreenCardPreview",
  defaultProps: {
    ratio: "4:3",
    theme: "dark",
  },
};
