# CutStage

**面向 9:16 工具推荐与软件演示短视频的 Remotion 自动剪辑工作站**（macOS 优先 · MIT License）。

CutStage 提供两项核心能力：
1. **仓库级素材管理体系（`public/` + `CutStage Market`）**：在仓库内统一管理可复用动效模板（Hook 入场、正片聚光灯/荧光笔/气泡/弹窗卡片/字幕）与创作者自备的媒体素材（BGM、转场/强调音效、贴纸、舞台底图、自定义片头、字体），提供本地网页预览、在线试听、6 音效槽位绑定与结构化索引，供创作者与 AI Agent 共用同一套真源。
2. **可复用的全链路视频制作管线与四大工作台**：从口播转写与 `-11.6 LUFS` 响度均衡、分镜剧本与校验、平面粗剪、AI/人工重点打点台（`/mark`）、类 AE 6 轴双轨 3D 运镜示意台（`/camera`），到双轨 50mm 物理景深 + 180° 快门模糊成片渲染与逐帧审片批注台（`/review`）。

![CutStage 自动剪辑工作流](./项目文档/流程.svg)

---

## 重要使用约定：克隆即工作站（非全局独立 Skill）

请**直接将本仓库 `git clone` 到本地一个固定目录**，之后所有公共素材沉淀、每期视频制作以及 AI Agent（Claude Code / Codex / Cursor / Gemini 等）的操作**全部在该克隆目录内完成**：

- 不要把本项目的 `.agents/skills/cutstage-pipeline` 单独拆出去当全局散装 Skill 使用；
- 固定在克隆仓库内工作，能让 `public/` 素材清单、`market/index.json` 组件注册表、`public/active` 期次软链以及四大本地工作台的文件定位保持严格一致。

---

## 快速开始

### 1. 环境准备（macOS 优先）

- **Node.js** `>= 20`
- **FFmpeg**（含 `ffmpeg` 与 `ffprobe`，用于录屏代理、两遍 `loudnorm` 响度标准化及轻锐化）：
  ```bash
  brew install ffmpeg
  ```
- （可选）Xcode Command Line Tools（`xcode-select --install`，提供 `swiftc` 以启用 macOS 原生 Vision OCR 辅助定位）。

### 2. 克隆仓库并运行初始化向导

```bash
git clone <你的仓库地址> cutstage
cd cutstage
npm install
npm run setup
```

`npm run setup` 会自动完成两件事：
1. **探查并配置 ASR（口播转时间戳）**：
   - 自动检测你本机**已经装好**的 ASR 能力（当前 AI Agent 自带的音频能力或已安装的 ASR Skill、本机 `mlx_whisper` / `whisper` CLI、环境变量中已有的 `DASHSCOPE_API_KEY` / `OPENAI_API_KEY` / `GROQ_API_KEY`）；
   - 有现成工具时**优先推荐直接复用**；若无现成工具，引导你选择本地免费 `mlx_whisper`（Apple Silicon 推荐）或阿里云百炼 Fun-ASR 等开放平台，并将选择写入本地 `.env`。
2. **生成初始素材清单 `public/assets-manifest.json`** 并提示你接入自备片头、BGM 与音效。

---

## 接入你自己的片头、BGM 与音效

本开源仓库**不内置作者私人片头、BGM 及音效二进制文件**（仅保留两款免费商用字体：`AlibabaPuHuiTi-3-115-Black.ttf` 与 `YouSheBiaoTiHei.ttf`）。

| 资产类别 | 放入目录 | 未放入时的默认回退行为 | 接入方式 |
| --- | --- | --- | --- |
| **自定义片头** | `public/intro/`（放 `.webm` / `.mov` / `.mp4`）<br>或 `src/templates/intro/`（写 Remotion 组件） | 显示「自定义片头插槽」占位提醒卡，并在剧本校验时提醒 | 放入 `public/intro/` 后运行 `npm run assets:scan`；若不需要片头，在剧本设 `"intro": { "mode": "none" }` 即可无片头直连正片 |
| **BGM 配乐** | `public/bgm/` | 自动静音跳过（仅保留口播人声，不报错） | 放入 `.wav` / `.mp3` 后运行 `npm run assets:scan`，成片自动启用 `-27 LUFS` 混音与片头避让 |
| **SFX 音效** | `public/sfx/`（可分子目录如 `快速移动/`、`强调/`） | 自动静音跳过音效槽位 | 放入音频后运行 `npm run assets:scan`，或在 `npm run market` 网页中在线试听并绑定到 `move / cut / pop / dim / water / sticker` 6 个槽位 |
| **舞台底图** | `public/backgrounds/` | 内置深色舞台径向渐变 + 细网格底板 | 放入 `1080×1920` 图片后在 Market 设为默认底图，或在剧本 `theme.background` 指定 |
| **跨期贴纸** | `public/stickers/` | 按需使用 | 放入透明底 PNG / WebP 后，剧本中可直接用 `stickers/xxx.png` 跨期引用 |

---

## 四大本地可视化工作台

一条命令启动一体化工作台（默认 `http://localhost:4100`）：

```bash
npm run market
```

| 工作台 | 独立启动命令 | 地址 | 核心用途 |
| --- | --- | --- | --- |
| **CutStage Market** | `npm run market` | `http://localhost:4100` | 预览 Hook 与正片叠加组件、管理 `public/` 媒体素材库、在线试听音频、绑定默认 BGM/片头/音效槽位、一键复制路径与参数 |
| **重点打点台** | `npm run mark` | `http://localhost:4100/mark` | 按镜头播放原始录屏，框选/微调视觉重点、切换镜头类型（`2d-push` / `2d-sweep` / `3d-overview` / `3d-sweep`）与叠加效果 |
| **3D 运镜示意台** | `npm run camera` | `http://localhost:4100/camera` | 类 AE 50mm 摄像机 6 轴滑块 + 双轨时间轴（关键帧 + 途中换画面 B），一键复制 `camera-workbench/v1` 轨迹协议给 Agent |
| **逐帧审片台** | `npm run review` | `http://localhost:4100/review` | 对渲染出的样片逐帧打点截图、按分类记录修改批注到 `过程/审片意见.json`，交由 Agent 闭环修订 |

---

## 每期视频制作管线（AI Agent 协作）

在本仓库根目录打开你的 AI Agent（仓库已内置 `AGENTS.md` 与 `.agents/skills/cutstage-pipeline/` 技能，Claude Code、Codex、Cursor、Gemini 等会自动读取）：

1. **新建期次**：
   ```bash
   npm run episode:new MyTool
   ```
   将录屏（`.mp4`）、口播音频与可选 `logo.png` 放入生成的 `项目/<日期_MyTool>/素材/`。
2. **预处理（代理与音频均衡）**：
   - 生成轻量录屏代理：`node scripts/make-proxies.mjs 项目/<期>/素材 --out=项目/<期>/过程/媒体/代理`
   - 口播转写与气口裁剪：生成 `过程/audio-plan.json`（单句 `≤ 12` 字），运行 `node scripts/process-audio.mjs 项目/<期>/过程/audio-plan.json` 拉齐至 `-11.6 LUFS` 并产出 `过程/voice-timeline.json`。
3. **编写与校验分镜剧本**：
   - Agent 编写 `过程/剧本.json`（定义 Hook 与正片各镜头素材、镜头类型、气泡/卡片/聚光灯/荧光笔效果及 `intro` 片头模式）；
   - 校验：`npm run check:script -- 项目/<期>`。
4. **平面粗剪与重点打点**：
   - 渲染粗剪核对节奏：`npm run render:rough`
   - 视觉重点预标：
     - **方式一（Agent 自带视觉，零额外 Key）**：`npm run mark:agent -- 项目/<期> --prepare` 导出抽帧，Agent 看图写出 `responses.json` 后执行 `--apply` 合入；
     - **方式二（OpenAI 兼容多模态 API）**：在 `.env` 配置 `PREMARK_API_KEY` 后直接运行 `npm run mark:agent -- 项目/<期>`；
   - 打开 `npm run mark` 人工确认/微调重点框（人工改过的标记在重跑预标时自动保留）。
5. **编译渲染伪 3D 成片与交付**：
   - 预览：`npm run dev`（打开 Remotion Studio 查看 `Episode`）
   - 渲染成片：`npm run render:episode` → `项目/<期>/输出/成片.mp4`
   - 审片批注：`npm run review`
   - 轻锐化与打包交付：`node scripts/sharpen-output.mjs ...` & `node scripts/package-delivery.mjs ...`

---

## 仓库目录结构

```text
cutstage/
├── AGENTS.md                     # Agent 统一工作规范真源（CLAUDE.md / GEMINI.md 软链至此）
├── .agents/skills/               # 仓库绑定的自动剪辑工作流技能（同步软链至 .claude/.cursor/.grok）
├── src/
│   ├── Root.tsx                  # Remotion 合成入口（Episode / RoughCut / CameraWorkbench / 组件库）
│   ├── compile/                  # AE 双轨 50mm 3D 运镜与音效换算引擎
│   ├── components/               # VideoStage 3D 舞台、IntroSlot 片头插槽、StageBackground 及叠加件
│   ├── compositions/             # Episode 正式成片与 RoughCut 平面粗剪合成
│   ├── script/                   # 剧本、时间轴、重点标记类型定义与运行时素材解析
│   ├── templates/
│   │   ├── hooks/                # 5 款内置 Hook 入场动效模板
│   │   └── intro/                # 用户自建 Remotion 片头组件目录（附接入说明）
│   └── workbench/                # 同源 3D 运镜工作台核心数学与协议层
├── market/                       # 本地一体化工作台（Market 素材库 / mark 打点 / camera 3D台 / review 审片）
├── public/                       # 仓库级公共素材库（自动扫描生成 public/assets-manifest.json）
│   ├── backgrounds/              # 用户自定义舞台底图
│   ├── bgm/                      # 用户自定义背景音乐
│   ├── sfx/                      # 用户自定义转场与强调音效（快速移动 / 强调）
│   ├── stickers/                 # 跨期复用透明贴纸
│   ├── intro/                    # 用户自定义片头视频（.webm / .mov / .mp4）
│   └── common/fonts/             # 内置免费商用字体（阿里巴巴普惠体 Black / 优设标题黑）
├── scripts/                      # 初始化探查、期次管理、素材扫描、音频处理、剧本校验、预标与交付脚本
├── 项目/                         # 按期隔离的视频工程目录（<日期_工具名>/{素材,过程,输出,交付}，Git 忽略）
└── 项目文档/                     # 制作流程总览、画幅安全区与运镜规范、3D 工作台说明
```

详细规范请查阅：
- [制作流程总览](./项目文档/流程.md)
- [剪辑与运镜规范（含画幅安全区与视觉重心）](./项目文档/运镜规范.md)
- [3D 运镜示意台说明](./项目文档/3D工作台说明.md)

## License

[MIT](./LICENSE)
