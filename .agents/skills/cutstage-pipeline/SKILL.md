---
name: cutstage-pipeline
description: CutStage 仓库内绑定的 9:16 工具短视频自动剪辑管线与素材库工作流。仅在用户克隆到本地的 CutStage 仓库工作区内使用：驱动环境与 ASR 探查、公共素材库（BGM/音效/贴纸/片头）索引、期次创建、口播气口与响度均衡、分镜剧本编写、视觉重点预标、粗剪及伪 3D 成片渲染。
---

# CutStage 自动剪辑工作流（仓库绑定型）

> **工作区硬约束**：本技能与当前克隆仓库的目录结构强绑定（`public/`、`market/`、`scripts/`、`src/`、`项目/`）。始终在此仓库根目录内执行命令，不要把本技能拆装为脱离本仓库的全局脚本使用。

## 0. 首次接手或环境未初始化时：先做只读探查

在仓库根目录执行：

```bash
npm run setup -- --probe
```

根据探查输出向用户汇报并确认三件事：
1. **ASR（口播转时间戳）**：
   - 若你自身具备原生音频识别能力，或探查到用户已装有 ASR Skill / 本机 `mlx_whisper`、`whisper` CLI / 已配置 `DASHSCOPE_API_KEY`、`OPENAI_API_KEY`，**优先推荐直接复用现有能力**；
   - 若用户本机没有任何可用 ASR 工具，引导用户在终端执行 `npm run setup`，从本地免费 `mlx_whisper`（Apple Silicon 推荐）、阿里云百炼 Fun-ASR 或 OpenAI Whisper 接口中选定一种写入 `.env`。
2. **自定义片头（Intro）**：
   - 本仓库不内置片头。若用户有自己的片头视频（`.webm` / `.mov` / `.mp4`），引导放入 `public/intro/` 并运行 `npm run assets:scan`（或在剧本配置 `intro`）；若无片头，询问用户是否先设为 `"intro": { "mode": "none" }` 无片头直连，或使用占位提示卡预览并自行制作片头。
3. **BGM 与音效（SFX）**：
   - 若 `public/bgm/` 或 `public/sfx/` 为空，提醒用户将自有配乐放入 `public/bgm/`、转场/强调音效放入 `public/sfx/` 后执行 `npm run assets:scan`（未放时管线自动静音跳过，不会报错）。

---

## 1. 新建或激活当期工程

```bash
npm run episode:new <工具名>
# 或切换到既有期次：
npm run episode:use <期次目录名>
```

确认用户已将原始录屏（`.mp4`）、口播音频（`.wav` / `.mp3` / `.m4a`）及可选图标（`logo.png`）放入 `项目/<期次>/素材/`。

---

## 2. 媒体预处理（代理录屏 + 口播气口与响度标准化）

1. **生成录屏轻量代理**（1200px 宽、短关键帧，加速打点台与预览拖动）：
   ```bash
   node scripts/make-proxies.mjs "项目/<期次>/素材" --out="项目/<期次>/过程/媒体/代理"
   ```
2. **获取口播词/句级时间戳**：
   - 若使用你自带的音频模型或既有 ASR Skill，直接转写口播音频；
   - 若走仓库配置的 `.env` 方案，执行 `npm run asr -- "项目/<期次>/素材/<口播文件>"` 生成 `过程/asr-*.json`。
3. **编写气口裁剪与断句方案 `过程/audio-plan.json`**：
   - 剔除口误与废句；普通句间气口压缩至 `0.05s–0.08s`（`< 0.1s`）；若有片头，Hook 结尾进片头前留 `0.15s–0.30s`；
   - **单句字数硬约束**：每句 `text` 控制在 **`≤ 12` 个汉字等效宽度**（英文/数字按 `0.6` 计），确保底部安全区单行不换行；
   - 执行音频裁剪拼接与两遍 `-11.6 LUFS` 响度标准化（`voice-hook` 默认自动注入 `0.2s` / 6 帧开头静音缓冲）：
     ```bash
     node scripts/process-audio.mjs "项目/<期次>/过程/audio-plan.json"
     ```
   - 产出 `过程/voice-timeline.json` 及 `过程/媒体/voice-hook.wav`、`voice-body.wav`。

---

## 3. 检索素材库并编写 `过程/剧本.json`

1. 阅读 `项目文档/运镜规范.md`、组件索引 `market/index.json` 与仓库媒体清单 `public/assets-manifest.json`。
2. 按 `src/script/types.ts` 中的 `EpisodeScript` 结构编写 `项目/<期次>/过程/剧本.json`：
   - 混合排布 `2d-push`、`2d-sweep`、`3d-overview`、`3d-sweep` 四种镜头，确保每 `3–4s` 至少一次视觉变化；
   - 前景叠加约束：`bubble.text` 为 `2–5` 字短词；`pop-cards` 单次 `1–4` 张且 `label ≤ 6` 字；贴纸可引用当期 `素材/xxx.png` 或公共库 `stickers/xxx.png`；
   - 片头字段 `intro`：按用户情况设为 `{ "mode": "video", "src": "intro/xxx.webm", "durationInFrames": 90 }` 或 `{ "mode": "none" }`。
3. 校验剧本时间轴与素材合法性：
   ```bash
   npm run check:script -- "项目/<期次>"
   ```

---

## 4. 平面粗剪与重点打点

1. **渲染平面粗剪**（供核对镜头切点与口播同步）：
   ```bash
   npm run render:rough
   ```
2. **AI 视觉预标重点**：
   - **优先用你自身的视觉看图能力**（无需用户额外配 API Key）：
     ```bash
     npm run mark:agent -- "项目/<期次>" --prepare
     ```
     逐张查看导出的 `项目/<期次>/过程/媒体/预标帧/current/*.png` 与 `prompt.md`：
     - `2d-push` 与带高亮/聚光灯/荧光笔的框必须**紧贴目标元素本身**（严禁把外围工具栏或整张网页框入）；
     - 总览与扫视点选在核心内容群中心（`x: 0.25–0.75, y: 0.20–0.80`）；
     将结果 JSON 数组写入 `过程/媒体/预标帧/current/responses.json`，再执行校验合入：
     ```bash
     npm run mark:agent -- "项目/<期次>" --apply "项目/<期次>/过程/媒体/预标帧/current/responses.json"
     ```
   - （若 `.env` 已配置 `PREMARK_API_KEY`，直接运行 `npm run mark:agent -- "项目/<期次>"` 即可自动调用多模态接口完成。）
3. **人工打点确认（可选但推荐）**：提示用户可运行 `npm run mark` 在浏览器微调框选位置、镜头类型与效果（用户改过的点在重跑预标时自动保留），或用 `npm run camera` 在 3D 运镜台示意自定义轨迹。

---

## 5. 渲染伪 3D 成片、审片与交付

1. 查看换算报告确认无安全区或静止超限警告：
   ```bash
   npx tsx scripts/compile-report.mjs "项目/<期次>"
   ```
2. 渲染成片：
   ```bash
   npm run render:episode
   ```
3. 轻锐化后处理（提升平台上传二压清晰度）：
   ```bash
   node scripts/sharpen-output.mjs "项目/<期次>/输出/成片.mp4" "项目/<期次>/输出/成片-锐化.mp4"
   ```
4. 如需逐帧批注修改，引导用户打开审片台 `npm run review`，读取 `项目/<期次>/过程/审片意见.json` 闭环修订；定稿后可用 `scripts/package-delivery.mjs` 打包归档至 `交付/`。
