import type { ComponentType } from "react";

export type TemplateCategory = "hook" | "intro" | "component";

export type TemplateMeta = {
  /** 唯一标识，供 Agent 检索与剧本引用，如 "hook-skew-whip-enter" */
  id: string;
  /** 中文展示名 */
  name: string;
  /** 所属分类（缺省时按所在目录自动推断） */
  category?: TemplateCategory;
  /** 检索标签 */
  tags?: readonly string[];
  /** 一句话适用场景说明（供人与 Agent 判断是否选用） */
  summary: string;
  /** 默认时长（帧数） */
  durationInFrames: number;
  /** 帧率，默认 30 */
  fps?: number;
  /** 宽度，默认 1080 */
  width?: number;
  /** 高度，默认 1920 */
  height?: number;
  /** 是否为透明底模板（预览页可切换棋盘格 / 舞台底板） */
  transparent?: boolean;
  /** 缩略图截取帧，默认取总帧数的 65% */
  previewFrame?: number;
  /** 对应的 Remotion Studio Composition ID（可选，用于快捷跳转） */
  compositionId?: string;
  /** 组件入口文件（相对 meta.ts，默认 ./index.tsx 或同名 .tsx） */
  entry?: string;
  /** 组件导出名（默认 "default"） */
  exportName?: string;
  /** 默认入参（预览初始值 & Agent 调用参数模板） */
  defaultProps: Record<string, unknown>;
  /** 入参说明（可选，key 与 defaultProps 对应） */
  propsDoc?: Record<string, string>;
};

export type ResolvedTemplateMeta = {
  id: string;
  name: string;
  category: TemplateCategory;
  tags: string[];
  summary: string;
  sourceDir: string;
  entryFile: string;
  exportName: string;
  durationInFrames: number;
  durationSec: number;
  fps: number;
  width: number;
  height: number;
  transparent: boolean;
  previewFrame: number;
  compositionId?: string;
  defaultProps: Record<string, unknown>;
  propsDoc?: Record<string, string>;
};

export type RegistryItem = {
  meta: ResolvedTemplateMeta;
  component: ComponentType<Record<string, unknown>>;
};

export type AssetCategory = "bgm" | "sfx" | "background" | "sticker" | "intro" | "font";
export type SfxSlotKey = "move" | "cut" | "pop" | "dim" | "water" | "sticker";

export type RepoAssetItem = {
  id: string;
  name: string;
  category: AssetCategory;
  path: string;
  ext: string;
  sizeBytes: number;
  durationSec?: number;
  width?: number;
  height?: number;
  tags: string[];
  note?: string;
};

export type RepoAssetsManifest = {
  version: number;
  updatedAt?: string;
  defaults: {
    background: string | null;
    bgm: string | null;
    introVideo: string | null;
    introDurationFrames: number | null;
    sfxSlots: Partial<Record<SfxSlotKey, string | null>>;
  };
  assets: RepoAssetItem[];
};
