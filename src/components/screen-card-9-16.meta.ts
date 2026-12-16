export const meta = {
  id: "card-9-16",
  name: "2D 样板卡 · 9:16 竖屏",
  category: "component" as const,
  tags: ["2D卡片", "9:16", "竖屏", "录屏底座"],
  summary: "9:16 标准竖屏 2D 平面卡片（720×1280），带参考网格与四角方向标，用于模拟手机竖屏或长页满屏录屏。",
  durationInFrames: 30,
  fps: 30,
  width: 1080,
  height: 1920,
  previewFrame: 0,
  compositionId: "card-9-16",
  entry: "./ScreenCard.tsx",
  exportName: "ScreenCardPreview",
  defaultProps: {
    ratio: "9:16",
    theme: "dark",
  },
};
