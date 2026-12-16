import type { TemplateMeta } from "../../../../market/types";
import type { BadgePopProps } from "./index";

export const meta = {
  id: "overlay-badge-pop",
  name: "胶囊卖点弹窗",
  category: "component",
  tags: ["卖点", "胶囊", "标签", "弹入"],
  summary: "用短促弹入的胶囊标签逐个呈现工具卖点。",
  durationInFrames: 75,
  fps: 30,
  width: 1080,
  height: 1920,
  transparent: true,
  previewFrame: 48,
  compositionId: "overlay-badge-pop",
  exportName: "BadgePop",
  defaultProps: {
    anchorY: 840,
    mode: "stack",
    badges: [
      { text: "没有广告", from: 3, tone: "blue" },
      { text: "不用登录", from: 26, tone: "green" },
    ],
  },
  propsDoc: {
    badges: "标签列表。填写 text、from，可选 durationInFrames、tone 和 icon。时间单位为帧，省略时长则持续到组件结束或下一枚替换。tone 选 blue、green、purple、orange，默认 blue。icon 为文字或表情。",
    anchorY: "首枚胶囊中心距画布顶部的像素值，默认 840。堆叠时后续胶囊向下排列。",
    mode: "stack 按入场时间向下堆叠（默认）。replace 依次换成最新入场的标签。",
  },
} satisfies TemplateMeta & { defaultProps: BadgePopProps };
