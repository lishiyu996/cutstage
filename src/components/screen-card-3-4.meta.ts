export const meta = {
  id: "card-3-4",
  name: "2D 样板卡 · 3:4 竖窗",
  category: "component" as const,
  tags: ["2D卡片", "3:4", "竖窗", "录屏底座"],
  summary: "3:4 标准竖窗 2D 平面卡片（810×1080），带参考网格与四角方向标，用于模拟竖版网页窗口或工具主界面。",
  durationInFrames: 30,
  fps: 30,
  width: 1080,
  height: 1920,
  previewFrame: 0,
  compositionId: "card-3-4",
  entry: "./ScreenCard.tsx",
  exportName: "ScreenCardPreview",
  defaultProps: {
    ratio: "3:4",
    theme: "dark",
  },
};
