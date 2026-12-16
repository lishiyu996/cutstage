# CutStage — 竖屏工具短视频自动剪辑工作站

## 项目目标

面向工具推荐与软件演示类短视频的 Remotion 自动剪辑工作站，提供**仓库内自包含的素材管理体系**与**从实录口播到 9:16 竖屏成片（`1080×1920`，`30fps`）的可复用制作管线**。

## 工作区固定约定（重要）

- **克隆即工作区**：本项目不是脱离目录独立安装的全局 Skill。用户将本仓库 `git clone` 到本地指定位置后，所有素材管理、每期工程、可视化工作台与 AI Agent 协作均须在**本仓库根目录**内完成，保证目录结构与相对路径严格对齐。
- 规范真源：本文件 `AGENTS.md` 为唯一真源，`CLAUDE.md` 与 `GEMINI.md` 为指向本文件的相对软链；仓库内嵌工作流技能位于 `.agents/skills/cutstage-pipeline/`（同步软链至 `.claude/skills/`、`.cursor/skills/`、`.grok/skills/`）。
- 流程与规范文档维护在 `项目文档/流程.md`、`项目文档/运镜规范.md` 与 `项目文档/3D工作台说明.md`；配套泳道图维护 `项目文档/流程.json` 并生成 `项目文档/流程.svg`。

## 工作约束

- **成片结构**：`Hook` → `可插拔片头插槽（IntroSlot：用户自备片头视频 / 自建组件 / 设为 none 无片头直连）` → `正片实录`（舞台底板 + 双轨 2D/伪 3D 运镜 + 重点高亮/弹窗 + 底部字幕），正片结束即干脆截断收尾。
- **用户自备资产提醒**：本开源仓库不内置作者个人片头、BGM 与音效。首次使用或检测到对应目录为空时，主动引导用户：
  1. 将自制片头放入 `public/intro/`（或在剧本设置 `"intro": { "mode": "none" }` 关闭片头）；
  2. 将自有 BGM 放入 `public/bgm/`、音效放入 `public/sfx/`，运行 `npm run assets:scan` 或在 `npm run market` 重新扫描接入；
  3. 运行 `npm run setup` 自动探查并优先复用本机已有的 ASR 工具（Agent 原生音频能力 / 本地 Whisper / 阿里云百炼 Fun-ASR / OpenAI Audio API）。
- **画幅安全区与视觉重心**（`1080×1920` 画布，执行前须读 `项目文档/运镜规范.md` 及参考图 `项目文档/画幅安全区与视觉重心.png`）：
  - **视觉重心区（绿框）**：`x: 237–843`、`y: 534–1136`（宽 `606` × 高 `602`，默认中心锚点 `(540, 840)`），作为相机焦点、贴纸与弹出卡片的核心落位区。
  - **画幅安全区（橙框）**：`x: 151–918`、`y: 112–1593`（宽 `767` × 高 `1481`）。重点框推近后的范围、高亮/聚光灯、底部字幕（`y ≈ 1405`）、对话气泡、弹出卡片与贴纸均须完整落在橙框内；橙框以外仅允许舞台底板和录屏底窗的周边非重点画面自然延展。
  - **文案与打点硬约束**：口播断句单句控制在 `≤ 12` 字（保持字幕在安全宽度内单行显示）；`bubble.text` 保持 `2–5` 字精炼短词；`pop-cards` 单次 `1–4` 张且主标题 `≤ 6` 字；重点框紧贴目标元素本身（不含外围边框/工具栏），总览与扫视焦点选在内容群中心而非画面极边缘。
- **目录隔离**：
  - `src/` 放 Remotion 模板、叠加组件、编译换算引擎与整片合成代码（其中 `src/workbench/` 与 `market/camera/` 为同源 3D 运镜工作台）；
  - `market/` 放本地一体化工作台（组件与媒体素材库 Market `/`、重点打点台 `/mark`、审片批注台 `/review`、3D 运镜示意台 `/camera`）；
  - `public/` 放跨期复用的公共素材库（`bgm/`、`sfx/`、`backgrounds/`、`stickers/`、`intro/`、`common/fonts/`）及自动生成的 `public/assets-manifest.json`；
  - `项目/<日期_工具名>/` 按期存放 `素材/`（用户提供）、`过程/`（Agent 生成的数据、代理媒体及预标截图）、`输出/`（迭代样片）与 `交付/`（定稿成片与封面）。渲染或预览时，`public/active` 软链指向当期目录（通过 `npm run episode:new` / `npm run episode:use` 管理）。

## 必要命令

- 安装依赖：`npm install`
- 环境与 ASR 探查配置：`npm run setup`（只读探查：`npm run setup -- --probe`）
- 扫描公共素材清单：`npm run assets:scan`
- 新建 / 切换期次：`npm run episode:new <工具名>` / `npm run episode:use <期次名>`
- 启动素材与组件 Market：`npm run market`（默认 `http://localhost:4100`）
- 重点打点工作台：`npm run mark`（`http://localhost:4100/mark`）
- 3D 运镜工作台：`npm run camera`（`http://localhost:4100/camera`）
- 审片批注工作台：`npm run review`（`http://localhost:4100/review`）
- 启动 Remotion 预览：`npm run dev`
- 校验当期剧本：`npm run check:script -- 项目/<期次>`
- 类型检查：`npm run typecheck`

## 验收要求

- 代码与模板修改后通过 `npm run typecheck` 与 `npm run market:scan`。
- 剧本编写或修改后通过 `npm run check:script -- 项目/<期次>`。
- 渲染改动需通过 Remotion 预览或输出样片核对画面与音画同步。
