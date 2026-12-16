export type Palette = {
  id: string;
  name: string;
  note: string;
  vars: Record<string, string>;
};

export const palettes: Palette[] = [
  {
    id: "nightviolet",
    name: "夜紫",
    note: "深紫黑底 + 暗金强调；与账号紫色底板同调",
    vars: {
      bg: "#131019",
      panel: "#1a1622",
      raised: "#221d2c",
      line: "#2f2939",
      text: "#ece7f2",
      dim: "#8e859c",
      accent: "#c57bff",
      onAccent: "#180b26",
      chip: "#2a2238",
      chipText: "#d8b8ff",
      stage: "#07050a",
    },
  },
  {
    id: "darkroom",
    name: "暗房",
    note: "炭黑底 + 琥珀强调；预览画面最突出",
    vars: {
      bg: "#121212",
      panel: "#1a1a1a",
      raised: "#232323",
      line: "#2e2e2e",
      text: "#ecebe8",
      dim: "#8d8b86",
      accent: "#e8a33d",
      onAccent: "#1a1206",
      chip: "#2a2620",
      chipText: "#e8c48a",
      stage: "#000000",
    },
  },
  {
    id: "editbay",
    name: "剪辑台",
    note: "深蓝灰底 + 青绿强调；接近剪辑软件",
    vars: {
      bg: "#0e1319",
      panel: "#141b23",
      raised: "#1b242e",
      line: "#26313d",
      text: "#e3e9ef",
      dim: "#7f8c99",
      accent: "#38c9b0",
      onAccent: "#04201b",
      chip: "#16302d",
      chipText: "#7fe0cf",
      stage: "#05080b",
    },
  },
  {
    id: "paper",
    name: "纸本",
    note: "暖米白底 + 墨黑字 + 朱红强调；明亮清爽",
    vars: {
      bg: "#f3efe7",
      panel: "#fbf8f2",
      raised: "#ffffff",
      line: "#e0d9cc",
      text: "#1e1b17",
      dim: "#7a7266",
      accent: "#cf4329",
      onAccent: "#ffffff",
      chip: "#f1e2d6",
      chipText: "#9c3420",
      stage: "#1e1b17",
    },
  },
];
