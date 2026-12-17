#!/usr/bin/env node
/**
 * CutStage 仓库初始化自检与 ASR 自动探查（`npm run setup`）：
 * 1. 校验当前处于克隆到本地固定目录的仓库工作区内；
 * 2. 检查 macOS / Node / ffmpeg / ffprobe / swiftc 依赖；
 * 3. 自动探查本机已有 ASR（本地 mlx_whisper/whisper CLI、已装 Agent ASR 技能、已配 API Key）：
 *    - 非交互终端（如 AI Agent 代跑安装）自动锁定首个已就绪方案写入 `.env`，无需打断用户去终端手敲；
 *    - 交互终端支持一键回车确认或切换方案；
 * 4. 扫描初始化 `public/assets-manifest.json`，并提示 Agent 输出精简版用户引导说明。
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { ENV_FILE, REPO_ROOT, assertInsideRepoWorkspace, loadRepoEnv, upsertRepoEnv } from "./lib/env.mjs";
import { scanPublicAssets } from "./scan-assets.mjs";

const isProbeOnly = process.argv.includes("--probe");
const isInteractive = process.argv.includes("--interactive") || process.argv.includes("-i");
const asJson = process.argv.includes("--json");

function whichBinary(cmd) {
  const res = spawnSync("which", [cmd], { encoding: "utf8" });
  return res.status === 0 ? res.stdout.trim() : null;
}

function detectInstalledAgentAsrSkills() {
  const home = os.homedir();
  const roots = [
    path.join(home, ".agents", "skills"),
    path.join(home, ".claude", "skills"),
    path.join(home, ".codex", "skills"),
    path.join(home, ".gemini", "config", "skills"),
  ];
  const hits = new Map();
  for (const dir of roots) {
    if (!fs.existsSync(dir)) continue;
    try {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;
        if (/(asr|whisper|audio-to-text|speech|transcript)/i.test(entry.name)) {
          if (!hits.has(entry.name)) hits.set(entry.name, path.join(dir, entry.name));
        }
      }
    } catch {
      // ignore unreadable dirs
    }
  }
  return [...hits.entries()].map(([name, skillPath]) => ({ name, path: skillPath }));
}

function probeEnvironment() {
  loadRepoEnv();
  const workspace = assertInsideRepoWorkspace();
  const isMac = process.platform === "darwin";
  const arch = process.arch;

  const tools = {
    ffmpeg: whichBinary("ffmpeg"),
    ffprobe: whichBinary("ffprobe"),
    swiftc: isMac ? whichBinary("swiftc") : null,
  };

  const localAsrClis = [
    { id: "mlx_whisper", cmd: "mlx_whisper", label: "本地 mlx_whisper" },
    { id: "whisper", cmd: "whisper", label: "本地 openai-whisper CLI" },
    { id: "whisper-cli", cmd: "whisper-cli", label: "本地 whisper.cpp" },
    { id: "faster-whisper", cmd: "faster-whisper", label: "本地 faster-whisper" },
    { id: "funasr", cmd: "funasr", label: "本地 FunASR CLI" },
  ].map((item) => ({ ...item, bin: whichBinary(item.cmd) }));

  const detectedClis = localAsrClis.filter((x) => Boolean(x.bin));
  const agentAsrSkills = detectInstalledAgentAsrSkills();

  const apiKeys = {
    dashscope: Boolean(process.env.DASHSCOPE_API_KEY?.trim()),
    openai: Boolean((process.env.ASR_API_KEY || process.env.OPENAI_API_KEY)?.trim()),
    groq: Boolean(process.env.GROQ_API_KEY?.trim()),
    premarkVision: Boolean((process.env.PREMARK_API_KEY || process.env.OPENAI_API_KEY)?.trim()),
  };

  const manifest = scanPublicAssets({ silent: true });
  const boundSfx = Object.values(manifest.defaults?.sfxSlots ?? {}).filter(Boolean).length;

  return {
    repoRoot: workspace.repoRoot,
    cwdInsideRepo: workspace.cwdInsideRepo,
    platform: process.platform,
    isMac,
    arch,
    nodeVersion: process.version,
    configuredAsrProvider: process.env.ASR_PROVIDER || null,
    tools,
    asr: {
      detectedClis,
      agentAsrSkills,
      apiKeys,
    },
    assets: {
      bgm: manifest.defaults?.bgm ?? null,
      background: manifest.defaults?.background ?? null,
      introVideo: manifest.defaults?.introVideo ?? null,
      boundSfxSlots: boundSfx,
      totalAssets: manifest.assets?.length ?? 0,
    },
  };
}

function buildAsrChoices(report) {
  const choices = [];

  for (const cli of report.asr.detectedClis) {
    if (cli.id === "mlx_whisper" || cli.id === "whisper") {
      choices.push({
        provider: cli.id,
        ready: true,
        shortLabel: cli.label,
        title: `【已就绪·推荐】${cli.label}`,
      });
    }
  }
  if (report.asr.agentAsrSkills.length > 0) {
    const names = report.asr.agentAsrSkills.map((s) => s.name).join(" / ");
    choices.push({
      provider: "agent-native",
      ready: true,
      shortLabel: `现有 Agent ASR 技能 (${names})`,
      title: `【已就绪·推荐】直接复用现有 Agent ASR 技能（${names}）或原生音频能力`,
    });
  }
  if (report.asr.apiKeys.dashscope) {
    choices.push({
      provider: "dashscope",
      ready: true,
      shortLabel: "阿里云百炼 Fun-ASR (DASHSCOPE_API_KEY)",
      title: "【已就绪·推荐】复用环境变量 DASHSCOPE_API_KEY（阿里云百炼 Fun-ASR）",
    });
  }
  if (report.asr.apiKeys.openai) {
    choices.push({
      provider: "openai",
      ready: true,
      shortLabel: "OpenAI Whisper API",
      title: "【已就绪·推荐】复用环境变量 OPENAI_API_KEY（Whisper Audio API）",
    });
  }
  if (report.asr.apiKeys.groq) {
    choices.push({
      provider: "groq",
      ready: true,
      shortLabel: "Groq Whisper API",
      title: "【已就绪·推荐】复用环境变量 GROQ_API_KEY（Groq Whisper Turbo）",
    });
  }

  if (!choices.some((c) => c.provider === "agent-native")) {
    choices.push({
      provider: "agent-native",
      ready: false,
      shortLabel: "Agent 原生音频识别",
      title: "由 AI Agent 自带音频识别能力处理（无需仓库内置 ASR 脚本）",
    });
  }
  if (!choices.some((c) => c.provider === "dashscope")) {
    choices.push({
      provider: "dashscope",
      ready: false,
      shortLabel: "阿里云百炼 Fun-ASR",
      title: "配置阿里云百炼开放平台（Fun-ASR，需填写 DASHSCOPE_API_KEY）",
    });
  }
  if (!choices.some((c) => c.provider === "mlx_whisper") && report.isMac && report.arch === "arm64") {
    choices.push({
      provider: "mlx_whisper",
      ready: false,
      shortLabel: "本地 mlx_whisper",
      title: "安装本地免费 mlx_whisper（Apple Silicon：pipx install mlx-whisper）",
    });
  }
  if (!choices.some((c) => c.provider === "openai")) {
    choices.push({
      provider: "openai",
      ready: false,
      shortLabel: "OpenAI 兼容语音 API",
      title: "配置 OpenAI 兼容语音转写 API",
    });
  }

  return choices;
}

function summarizeAsrStatus(report, choices) {
  if (report.configuredAsrProvider) {
    return `已配置 ${report.configuredAsrProvider}`;
  }
  const firstReady = choices.find((c) => c.ready);
  if (firstReady) {
    return `已探查到现成 ${firstReady.shortLabel}`;
  }
  return "未探查到本机独立 ASR（可优先用 Agent 原生音频能力，或按需配阿里云百炼 / mlx_whisper）";
}

function printCompactReport(report, choices) {
  const ffmpegOk = Boolean(report.tools.ffmpeg && report.tools.ffprobe);
  const assetParts = [
    `片头:${report.assets.introVideo ? "已接入" : "未放(可无片头直连)"}`,
    `BGM:${report.assets.bgm ? "已接入" : "未放(默认静音)"}`,
    `音效:${report.assets.boundSfxSlots}/6槽位`,
  ];

  console.log("=== CutStage 环境摘要 ===");
  console.log(`- 工作区：${report.repoRoot}${report.cwdInsideRepo ? " ✓" : " (请切换到该目录内执行)"}`);
  console.log(
    `- 基础依赖：Node ${report.nodeVersion} · ${ffmpegOk ? "ffmpeg/ffprobe ✓" : "✗ 缺少 ffmpeg（请执行 brew install ffmpeg）"}`,
  );
  console.log(`- 语音转写：${summarizeAsrStatus(report, choices)}`);
  console.log(`- 公共素材：${assetParts.join(" · ")}`);
}

function applyChoiceToEnv(picked, report) {
  const envUpdates = { ASR_PROVIDER: picked.provider };
  if (picked.provider === "groq") {
    envUpdates.ASR_PROVIDER = "openai";
    envUpdates.ASR_BASE_URL = "https://api.groq.com/openai/v1";
    envUpdates.ASR_MODEL = "whisper-large-v3-turbo";
    if (process.env.GROQ_API_KEY) envUpdates.ASR_API_KEY = process.env.GROQ_API_KEY;
  }
  upsertRepoEnv(envUpdates);
  report.configuredAsrProvider = envUpdates.ASR_PROVIDER;
}

async function configureAsrIfNeeded(report, choices) {
  if (!isInteractive || !input.isTTY || !output.isTTY) {
    if (!report.configuredAsrProvider) {
      const firstReady = choices.find((c) => c.ready);
      if (firstReady) {
        applyChoiceToEnv(firstReady, report);
        console.log(`- 自动绑定：已默认复用 ${firstReady.shortLabel}（写入 .env，如需切换可执行 npm run setup -- -i）`);
      }
    }
    const guideImg = path.join(report.repoRoot, "项目文档", "功能引导图.png");
    console.log(
      `\n[Agent 交付要求] 若本次为安装/初始化任务，请严格按 AGENTS.md「安装完成后的对话框引导模板」回复用户（仅展示用户侧精简目录、核心功能简介，并在回复中直接嵌入流程图 ${guideImg}），不要向用户罗列底层脚本命令。`,
    );
    return;
  }

  const rl = readline.createInterface({ input, output });
  try {
    console.log("\n--- 选择 ASR（口播转时间戳）方案 ---");
    choices.forEach((c, idx) => {
      console.log(`  [${idx + 1}] ${c.title}`);
    });
    const answer = (await rl.question("\n请选择编号（回车默认 [1]，输入 s 跳过）：")).trim();
    if (answer.toLowerCase() === "s") return;

    const picked = choices[(Number(answer || 1) || 1) - 1] ?? choices[0];
    const envUpdates = { ASR_PROVIDER: picked.provider };

    if (picked.provider === "dashscope" && !report.asr.apiKeys.dashscope) {
      const key = (await rl.question("请输入 DASHSCOPE_API_KEY（留空稍后填 .env）：")).trim();
      if (key) envUpdates.DASHSCOPE_API_KEY = key;
    } else if (picked.provider === "openai" && !report.asr.apiKeys.openai) {
      const baseUrl = (await rl.question("请输入 ASR_BASE_URL（回车默认 https://api.openai.com/v1）：")).trim();
      const key = (await rl.question("请输入 ASR_API_KEY（留空稍后填 .env）：")).trim();
      const model = (await rl.question("请输入 ASR_MODEL（回车默认 whisper-1）：")).trim();
      envUpdates.ASR_BASE_URL = baseUrl || "https://api.openai.com/v1";
      if (key) envUpdates.ASR_API_KEY = key;
      envUpdates.ASR_MODEL = model || "whisper-1";
    } else if (picked.provider === "groq") {
      envUpdates.ASR_PROVIDER = "openai";
      envUpdates.ASR_BASE_URL = "https://api.groq.com/openai/v1";
      envUpdates.ASR_MODEL = "whisper-large-v3-turbo";
      if (process.env.GROQ_API_KEY) envUpdates.ASR_API_KEY = process.env.GROQ_API_KEY;
    } else if (picked.provider === "mlx_whisper" && !report.asr.detectedClis.some((c) => c.id === "mlx_whisper")) {
      console.log("  可执行 `pipx install mlx-whisper` 安装本地转写工具。");
    }

    upsertRepoEnv(envUpdates);
    console.log(`\n✓ 已保存到 ${path.relative(REPO_ROOT, ENV_FILE)}（ASR_PROVIDER=${envUpdates.ASR_PROVIDER}）`);
  } finally {
    rl.close();
  }
}

async function main() {
  const report = probeEnvironment();
  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }
  const choices = buildAsrChoices(report);
  printCompactReport(report, choices);
  if (!isProbeOnly) {
    await configureAsrIfNeeded(report, choices);
  }
}

main().catch((err) => {
  console.error(`初始化检查失败：${err.message}`);
  process.exitCode = 1;
});
