import type { HookMediaProps, HookTemplateMeta } from "../types";

export type Swish3DEnterProps = HookMediaProps & {
  /** 游戏参考四角入画，音乐参考右下裁切。 */
  reference?: "games" | "music";
  /** 落位 3D 透视朝向：left-near=左近右远（还原第49期游戏 & 第51期音乐），right-near=右近左远 */
  tiltSide?: "left-near" | "right-near";
};

export const swish3DEnterMeta: HookTemplateMeta<Swish3DEnterProps> = {
  id: "swish-3d-enter",
  title: "左下 3D 旋转甩入",
  category: "hook",
  description:
    "参考第49期怀旧游戏 / 第51期全网音乐：9:16 竖长卡从左下方斜切甩入并拉直，落位左近右远立体悬浮态并带柔和斜投影。",
  tags: ["3D甩入", "左近右远", "左下入场", "9:16"],
  recommendedRatio: "9:16",
  durationInFrames: 60,
  fps: 30,
  width: 1080,
  height: 1920,
  defaultProps: {
    reference: "games",
    ratio: "9:16",
    mediaType: "placeholder",
    cardTheme: "dark",
    tiltSide: "left-near",
  },
};
