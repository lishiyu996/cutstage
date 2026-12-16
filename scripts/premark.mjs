/**
 * 镜头视觉重点预标脚本（`npm run mark:agent -- 项目/<期>`）：
 *
 * 支持两种 AI 预标方式（重跑时自动保留用户手打或手动改过的点）：
 * 1. Agent 自身视觉能力模式（无需额外配置 API Key）：
 *    - 准备帧图与任务单：`npm run mark:agent -- 项目/<期> --prepare`
 *      将待标帧导出到 `过程/媒体/预标帧/current/` 并生成 `prompt.md`；
 *    - 当前对话中的 Agent（Claude Code / Codex / Cursor / Gemini 等）直接看图写出 `responses.json`；
 *    - 校验并合入标记：`npm run mark:agent -- 项目/<期> --apply 过程/媒体/预标帧/current/responses.json`
 *
 * 2. OpenAI 兼容多模态 API 一键模式：
 *    - 在 `.env` 配置 `PREMARK_API_KEY`（或 `OPENAI_API_KEY`），可选 `PREMARK_BASE_URL`、`PREMARK_MODEL`；
 *    - 直接运行 `npm run mark:agent -- 项目/<期>` 自动抽帧、调用视觉接口、校验并写入 `过程/重点标记.json`。
 */
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { extname, isAbsolute, relative, resolve, sep } from "node:path";
import { loadRepoEnv } from "./lib/env.mjs";
import { bodyStartFrame, partEndFrame, shotStartFrame } from "./lib/script-timing.mjs";

const cameras = {
  "2d-push": "2D 推近",
  "2d-sweep": "2D 扫视",
  "3d-sweep": "伪 3D 扫视",
  "3d-overview": "伪 3D 总览",
};
const effects = { "highlight-box": "高亮框", spotlight: "聚光灯", highlighter: "荧光笔" };
const readJson = (file) => JSON.parse(readFileSync(file, "utf8"));
const requireValue = (condition, message) => {
  if (!condition) throw new Error(message);
};

function projectPath(root, name) {
  const file = resolve(root, name);
  const location = relative(root, file);
  requireValue(
    !isAbsolute(name) && location && location !== ".." && !location.startsWith(".." + sep),
    `路径须位于项目内：${name}`,
  );
  return file;
}

function parseArgs([directory, ...args]) {
  const usage =
    "用法：node scripts/premark.mjs <项目目录> [--shots b1,b2] [--prepare] [--apply <responses.json>] [--dry-run] [--keep-frames]";
  requireValue(directory && !directory.startsWith("--"), usage);
  let shots;
  let dryRun = false;
  let keepFrames = false;
  let prepareOnly = false;
  let applyFile = null;
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === "--shots" && !shots) {
      shots = args[++i]?.split(",").map((id) => id.trim());
      requireValue(shots?.length && shots.every(Boolean) && !shots.some((id) => id.startsWith("--")), usage);
    } else if (flag === "--dry-run") dryRun = true;
    else if (flag === "--keep-frames") keepFrames = true;
    else if (flag === "--prepare") prepareOnly = true;
    else if (flag === "--apply") {
      applyFile = args[++i];
      requireValue(applyFile && !applyFile.startsWith("--"), usage);
    } else throw new Error(usage);
  }
  return {
    root: resolve(directory),
    shots,
    dryRun,
    keepFrames,
    prepareOnly,
    applyFile: applyFile ? resolve(applyFile) : null,
  };
}

function makePlan(root, selectedIds, retained) {
  const script = readJson(resolve(root, "过程/剧本.json"));
  const timeline = readJson(projectPath(root, script.timeline));
  const { fps } = timeline;
  requireValue(script.version === 1 && Number.isFinite(fps) && fps > 0, "剧本版本或时间轴 fps 无效");
  const samples = [];
  const ids = new Set();
  let base = 0;
  for (const [name, voice] of [
    ["hook", "voice-hook"],
    ["body", "voice-body"],
  ]) {
    const part = timeline.parts.find((p) => p.id === voice);
    const section = script[name];
    requireValue(
      part &&
        Number.isSafeInteger(part.durationFrames) &&
        part.durationFrames > 0 &&
        section?.voice === voice &&
        section.shots?.length,
      `缺少有效的 ${voice} 时间轴或镜头`,
    );
    const cues = new Map(part.cues.map((cue) => [cue.index, cue]));
    const cueStart = (index) => {
      const frame = cues.get(index)?.startFrame;
      requireValue(
        Number.isSafeInteger(frame) && frame >= 0 && frame <= part.durationFrames,
        `${voice} 的口播句 ${index} 起始帧无效`,
      );
      return frame;
    };
    const starts = section.shots.map((shot, i) => shotStartFrame(i, cueStart(shot.startCue), shot.offsetFrames));
    for (const [i, shot] of section.shots.entries()) {
      const start = starts[i];
      const end = starts[i + 1] ?? partEndFrame(part.durationFrames, voice, script);
      requireValue(typeof shot.id === "string" && shot.id.trim() && !ids.has(shot.id), `镜头 ID 无效或重复：${shot.id}`);
      ids.add(shot.id);
      requireValue(
        Number.isSafeInteger(start) && Number.isSafeInteger(end) && start < part.durationFrames && end > start,
        `镜头 ${shot.id} 的帧区间无效：${start}–${end}`,
      );
      if (selectedIds && !selectedIds.includes(shot.id)) continue;
      requireValue(Object.hasOwn(cameras, shot.camera), `镜头 ${shot.id} 类型无效：${shot.camera}`);
      const source = projectPath(root, shot.source);
      const extension = extname(source).toLowerCase();
      requireValue(
        [".mp4", ".png"].includes(extension) && Number.isFinite(shot.sourceStart) && shot.sourceStart >= 0,
        `镜头 ${shot.id} 的素材或起始秒数无效`,
      );
      const midpoint = start + Math.floor((end - start - 1) / 2);
      const last = end - 1;
      const frames = new Map();
      const add = (localFrame, purpose, kind, cue, effect) => {
        const local = Math.max(start, Math.min(last, localFrame));
        const frame = base + local;
        if (!frames.has(frame)) {
          const image = `${shot.id.replace(/[^a-zA-Z0-9_-]/g, "_")}-${frame}.png`;
          const seconds = shot.sourceStart + (shot.freeze ? 0 : (local - start) / fps);
          frames.set(frame, { image, frame, seconds, source, isImage: extension === ".png", shot, targets: [] });
        }
        frames.get(frame).targets.push({ purpose, kind, cue, effect });
      };
      const sweep = shot.camera === "2d-sweep" || shot.camera === "3d-sweep";
      const existing = retained.filter(
        (mark) => mark.shot === shot.id && mark.frame >= base + start && mark.frame < base + end,
      );
      const boxEffect = (shot.effects ?? []).find((effect) => Object.hasOwn(effects, effect.type));
      const effect = boxEffect && effects[boxEffect.type];
      const cue = boxEffect && (boxEffect.atCue ?? shot.startCue);
      const effectFrame = boxEffect ? cueStart(cue) + 6 : undefined;
      const effectSpeech = boxEffect && cues.get(cue).text;

      if (sweep && existing.length < 2) {
        const inset = Math.round(0.3 * fps);
        const origin = Math.min(midpoint, start + inset);
        const destination = Math.max(midpoint, last - inset);
        const retainedFrame = existing[0]?.frame - base;
        const keepOrigin = existing.length && Math.abs(retainedFrame - origin) <= Math.abs(retainedFrame - destination);
        const keepDestination = existing.length && !keepOrigin;
        const boxAtOrigin =
          boxEffect &&
          (keepDestination || (!keepOrigin && Math.abs(effectFrame - origin) <= Math.abs(effectFrame - destination)));
        if (!keepOrigin) {
          add(
            origin,
            "扫视起点",
            boxAtOrigin ? "box" : "point",
            boxAtOrigin ? effectSpeech : undefined,
            boxAtOrigin ? effect : undefined,
          );
        }
        if (!keepDestination) {
          add(
            destination,
            "扫视终点",
            boxEffect && !boxAtOrigin ? "box" : "point",
            boxAtOrigin ? undefined : effectSpeech,
            boxAtOrigin ? undefined : effect,
          );
        }
      } else if (!sweep && !existing.length) {
        const push = shot.camera === "2d-push";
        const frame = effectFrame ?? (push ? Math.min(midpoint, start + Math.round(0.5 * fps)) : midpoint);
        add(frame, push ? "推近重点" : "总览视觉中心", push || boxEffect ? "box" : "point", effectSpeech, effect);
      }
      const speech = part.cues.filter((c) => c.startFrame < end && c.endFrame > start).map((c) => c.text);
      samples.push(...[...frames.values()].sort((a, b) => a.frame - b.frame).map((sample) => ({ ...sample, speech })));
    }
    if (name === "hook") base = bodyStartFrame(part.durationFrames, script);
  }
  for (const id of selectedIds ?? []) requireValue(ids.has(id), `找不到镜头 ${id}`);
  return { fps, samples };
}

function makePrompt(samples) {
  const lines = samples.flatMap(({ image, shot, speech, targets }) =>
    targets.map(
      ({ purpose, kind, cue, effect }) =>
        `${image} | 镜头 ${shot.id} | ${cameras[shot.camera]} | 口播：${JSON.stringify(speech)} | 目的：${purpose} | 类型：${kind === "point" ? "点" : "框"}（${kind}） | 剧本 note：${JSON.stringify(shot.note)}${effect ? ` | 重点上的效果：${effect} | 效果触发句：${JSON.stringify(cue)}` : ""}`,
    ),
  );
  return [
    "请逐张查看所提供的镜头抽帧 PNG，直接根据画面估计归一化坐标。按下方清单逐条返回，image 和 purpose 必须逐字匹配，每条恰好一次。",
    '只输出 JSON 数组，格式为 [{"image":"文件名","purpose":"目的","kind":"point 或 box","x":0.1,"y":0.2,"w":0.3,"h":0.1,"reason":"一句话"}]。点只需要 x/y，框还须给出 w/h。',
    "坐标相对整张原图归一化到 0–1，原点左上，框的 x/y 是左上角。框须完整落在图内。",
    "【成片安全区与视觉重心约束】成片为 1080×1920 竖屏，换算引擎会自动把你标的重点中心对齐到绿色视觉重心锚点 (540, 840)（绿框 x:237–843、y:534–1136），而所有需要观众看清的内容必须落在橙色安全区（x:151–918、y:112–1593，底部字幕占 y:1349–1461）之内：",
    "1. 推近（2d-push）和扫视需要用框时，只紧贴框住口播所指的目标元素本身（如单个按钮、输入词、关键单/双行文字、独立子面板或主操作区），严禁把标题栏、工具栏、窗口边框或整张宽屏网页一起框入。",
    "2. 每个推近或总览镜头只标一个重点，扫视只标起点和终点。效果与镜头共用重点框：荧光笔紧贴要划的那行文字，聚光灯紧贴目标按钮或下拉菜单，高亮框紧贴目标元素。",
    "3. 总览视觉中心（3d-overview）与扫视起止点（2d-sweep / 3d-sweep）使用点标记时，选在核心内容群的视觉中心（通常在原图 x:0.25–0.75、y:0.20–0.80 区间），避免点在原图极边缘。",
    "",
    "待标清单：",
    ...lines,
  ].join("\n");
}

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { encoding: "utf8", maxBuffer: 16 * 1024 * 1024, ...options });
  if (result.error) throw result.error;
  requireValue(
    result.status === 0,
    `${command} 执行失败（${result.status ?? result.signal}）：${result.stderr.trim() || result.stdout.trim()}`,
  );
  return result.stdout;
}

function extractFrames(samples, cwd) {
  mkdirSync(cwd, { recursive: true });
  for (const sample of samples) {
    const file = resolve(cwd, sample.image);
    if (sample.isImage) copyFileSync(sample.source, file);
    else {
      run("ffmpeg", [
        "-nostdin",
        "-v",
        "error",
        "-ss",
        String(sample.seconds),
        "-i",
        sample.source,
        "-map",
        "0:v:0",
        "-frames:v",
        "1",
        "-threads",
        "1",
        file,
      ]);
    }
    const png = readFileSync(file);
    requireValue(
      png.length >= 24 && png.toString("ascii", 12, 16) === "IHDR" && png.readUInt32BE(16) && png.readUInt32BE(20),
      `帧图无效：${sample.image}`,
    );
  }
}

function validateRows(rawText, samples) {
  const cleaned = rawText.trim();
  requireValue(cleaned, "视觉预标返回内容为空");
  const jsonBody = cleaned.match(/^\x60{3}(?:json)?\s*([\s\S]*?)\s*\x60{3}$/i)?.[1] ?? cleaned;
  const rows = JSON.parse(jsonBody);
  requireValue(Array.isArray(rows), "视觉预标结果须为 JSON 数组");
  const key = (image, purpose) => JSON.stringify([image, purpose]);
  const expected = new Map(
    samples.flatMap((sample) => sample.targets.map((target) => [key(sample.image, target.purpose), { sample, target }])),
  );
  const normalized = (value) => Number.isFinite(value) && value >= 0 && value <= 1;
  const matches = [];
  for (const row of rows) {
    const name = key(row?.image, row?.purpose);
    const entry = expected.get(name);
    requireValue(entry, `未知或重复条目：${name}`);
    requireValue(
      row.kind === entry.target.kind &&
        normalized(row.x) &&
        normalized(row.y) &&
        typeof row.reason === "string" &&
        row.reason.trim(),
      `类型、坐标或理由无效：${name}`,
    );
    if (row.kind === "box") {
      requireValue(
        normalized(row.w) &&
          row.w > 0 &&
          normalized(row.h) &&
          row.h > 0 &&
          row.x < 1 &&
          row.y < 1 &&
          row.x + row.w <= 1 + 1e-9 &&
          row.y + row.h <= 1 + 1e-9,
        `框尺寸无效或超出图片：${name}`,
      );
    }
    expected.delete(name);
    matches.push({ row, sample: entry.sample });
  }
  requireValue(expected.size === 0, `缺少条目：${[...expected.keys()].join("、")}`);
  return matches;
}

async function requestVisionApiMarks(prompt, samples, cwd) {
  const apiKey = (process.env.PREMARK_API_KEY || process.env.OPENAI_API_KEY || "").trim();
  const baseUrl = (
    process.env.PREMARK_BASE_URL ||
    process.env.OPENAI_BASE_URL ||
    "https://api.openai.com/v1"
  ).replace(/\/+$/, "");
  const model = process.env.PREMARK_MODEL || "gpt-4.1";

  let retryHint = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const content = [{ type: "text", text: prompt + retryHint }];
      for (const sample of samples) {
        const b64 = readFileSync(resolve(cwd, sample.image)).toString("base64");
        content.push({ type: "text", text: `图片文件名：${sample.image}` });
        content.push({
          type: "image_url",
          image_url: { url: `data:image/png;base64,${b64}`, detail: "high" },
        });
      }

      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature: 0.1,
          messages: [{ role: "user", content }],
        }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 400)}`);
      }
      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content ?? "";
      return validateRows(text, samples);
    } catch (error) {
      if (attempt === 1) throw new Error(`视觉 API 重试后仍失败：${error.message}`);
      console.warn(`视觉 API 首次校验未通过，自动重试一次：${error.message}`);
      retryHint = `\n\n上一次输出校验失败：${error.message.slice(0, 1200)}。请核对所有文件名、purpose、kind 和 0–1 归一化坐标，重新输出完整 JSON 数组。`;
    }
  }
}

function sourceMark({ row, sample }) {
  return {
    id: randomUUID(),
    shot: sample.shot.id,
    frame: sample.frame,
    kind: row.kind,
    x: row.x,
    y: row.y,
    ...(row.kind === "box" ? { w: Math.min(row.w, 1 - row.x), h: Math.min(row.h, 1 - row.y) } : {}),
    source: "agent",
    note: `${row.purpose}：${row.reason.trim()}`,
  };
}

function readMarks(file) {
  try {
    const existing = readJson(file);
    requireValue(existing.version !== 1, "请先运行 node scripts/migrate-marks-v2.mjs <项目目录>");
    requireValue(existing.version === 2 && Array.isArray(existing.marks), "既有重点标记格式无效");
    return existing.marks;
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return [];
  }
}

function saveMarks(file, fps, selectedIds, newMarks) {
  const retained = readMarks(file).filter(
    (mark) => mark.source !== "agent" || mark.edited === true || (selectedIds && !selectedIds.includes(mark.shot)),
  );
  const marks = [...retained, ...newMarks].sort((a, b) => a.frame - b.frame);
  const data = { version: 2, fps, marks };
  const temporary = file + "." + randomUUID() + ".tmp";
  try {
    writeFileSync(temporary, JSON.stringify(data, null, 2) + "\n", { flag: "wx" });
    renameSync(temporary, file);
  } finally {
    rmSync(temporary, { force: true });
  }
  console.log(`写入 ${newMarks.length} 条 Agent 标记，保留 ${retained.length} 条既有标记：${file}`);
}

async function main() {
  loadRepoEnv();
  const { root, shots, dryRun, keepFrames, prepareOnly, applyFile } = parseArgs(process.argv.slice(2));
  const file = resolve(root, "过程/重点标记.json");
  const retained = readMarks(file).filter((mark) => mark.source !== "agent" || mark.edited === true);
  const { fps, samples } = makePlan(root, shots, retained);

  if (samples.length === 0) {
    console.log("所有镜头均已有保留标记，无需重新预标。");
    return;
  }

  const prompt = makePrompt(samples);

  // 模式 A：--apply <responses.json>（由具备视觉能力的 Agent 看图生成 JSON 后合入）
  if (applyFile) {
    requireValue(existsSync(applyFile), `找不到预标结果文件：${applyFile}`);
    const matches = validateRows(readFileSync(applyFile, "utf8"), samples);
    saveMarks(file, fps, shots, matches.map(sourceMark));
    return;
  }

  for (const sample of samples) {
    const sourceTime = sample.isImage ? "图片" : `${sample.seconds.toFixed(3)} 秒`;
    console.log(
      `${sample.image} | 成片第 ${sample.frame} 帧 | 素材 ${sourceTime} | ${sample.targets
        .map(({ purpose, kind }) => `${purpose} (${kind})`)
        .join("、")}`,
    );
  }

  if (dryRun) {
    console.log(`\n--- 预标提示词 ---\n${prompt}`);
    return;
  }

  const apiKey = (process.env.PREMARK_API_KEY || process.env.OPENAI_API_KEY || "").trim();

  // 模式 B：--prepare 或未配置外部多模态 API Key → 导出帧图与 prompt.md 供当前 Agent 直接看图回填
  if (prepareOnly || !apiKey) {
    const currentDir = resolve(root, "过程/媒体/预标帧/current");
    rmSync(currentDir, { recursive: true, force: true });
    mkdirSync(currentDir, { recursive: true });
    extractFrames(samples, currentDir);
    const promptFile = resolve(currentDir, "prompt.md");
    const responsePath = resolve(currentDir, "responses.json");
    writeFileSync(promptFile, prompt + "\n", "utf8");
    console.log(`\n✓ 已导出 ${samples.length} 张待标帧图与说明到：${currentDir}`);
    console.log(`  - 任务提示词：${promptFile}`);
    console.log("\n接下来二选一完成打点：");
    console.log(
      `  1. 【推荐·Agent 自带视觉】让当前对话里的 AI Agent 读取上述 PNG 与 prompt.md，写出 ${responsePath}，再执行：`,
    );
    console.log(`     npm run mark:agent -- "${root}" --apply "${responsePath}"`);
    console.log("  2. 【人工可视化框选】直接启动打点台手工打点：`npm run mark`");
    if (!prepareOnly && !apiKey) {
      console.log(
        "  （提示：若希望一条命令通过外部多模态接口自动批跑，可在 .env 中配置 PREMARK_API_KEY / PREMARK_BASE_URL / PREMARK_MODEL。）",
      );
    }
    return;
  }

  // 模式 C：已配置 OpenAI 兼容视觉 API → 自动批跑并合入
  const frameRoot = resolve(root, "过程/媒体/预标帧");
  mkdirSync(frameRoot, { recursive: true });
  const cwd = mkdtempSync(resolve(frameRoot, "run-"));
  if (keepFrames) console.log(`帧图目录：${cwd}`);
  try {
    extractFrames(samples, cwd);
    const matches = await requestVisionApiMarks(prompt, samples, cwd);
    saveMarks(file, fps, shots, matches.map(sourceMark));
  } finally {
    if (!keepFrames) rmSync(cwd, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`预标失败：${error.message}`);
  process.exitCode = 1;
});
