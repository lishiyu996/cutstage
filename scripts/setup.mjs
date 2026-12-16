#!/usr/bin/env node
/**
 * CutStage 仓库初始化自检与 ASR / 素材接入向导（`npm run setup`）：
 * 1. 校验当前处于克隆到本地固定目录的仓库工作区内（拒绝脱离仓库结构散跑）；
 * 2. 检查 macOS / Node / ffmpeg / ffprobe / swiftc 基础依赖；
 * 3. 自动探查用户本机已有的 ASR 能力（Agent 内置 ASR Skill、本地 mlx_whisper / whisper CLI、已配 API Key）：
 *    - 探查到现成可用工具时优先推荐直接复用；
 *    - 未探查到时引导选择本地 Whisper 或阿里云百炼 Fun-ASR / OpenAI Audio 等开放平台并写入 `.env`；
 * 4. 扫描 `public/` 素材清单，提醒用户接入自己的片头、BGM 与音效。
 *
 * 支持 `--probe`（非交互只读输出，供 Agent 启动时快速感知当前环境）。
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
    { id: "mlx_whisper", cmd: "mlx_whisper", label: "本地 mlx_whisper（Apple Silicon 原生加速，免费离线）" },
    { id: "whisper", cmd: "whisper", label: "本地 openai-whisper CLI（离线转写）" },
    { id: "whisper-cli", cmd: "whisper-cli", label: "本地 whisper.cpp (whisper-cli)" },
    { id: "faster-whisper", cmd: "faster-whisper", label: "本地 faster-whisper CLI" },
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

function printProbeReport(report) {
  console.log("=== CutStage 仓库工作区与管线自检 ===\n");
  console.log(`1. 工作区位置：${report.repoRoot}`);
  if (!report.cwdInsideRepo) {
    console.log("   [注意] 你当前不在该仓库目录内，请先 cd 到上述克隆目录后再运行 Agent 与管线脚本。");
  } else {
    console.log("   ✓ 已固定在本地克隆仓库内（所有素材、期次与工作台路径均锚定于此目录）");
  }

  console.log(`\n2. 系统与媒体依赖（macOS 优先）：`);
  console.log(`   - 系统平台：${report.platform} (${report.arch}) ${report.isMac ? "✓" : "⚠ 非 macOS 将自动跳过 Apple Vision OCR 辅助"}`);
  console.log(`   - Node.js ：${report.nodeVersion}`);
  console.log(`   - ffmpeg  ：${report.tools.ffmpeg ? `✓ ${report.tools.ffmpeg}` : "✗ 未安装（必需：brew install ffmpeg）"}`);
  console.log(`   - ffprobe ：${report.tools.ffprobe ? `✓ ${report.tools.ffprobe}` : "✗ 未安装（随 ffmpeg 一并安装）"}`);
  if (report.isMac) {
    console.log(`   - swiftc  ：${report.tools.swiftc ? `✓ ${report.tools.swiftc}（支持 Vision OCR 定位）` : "⚠ 未检测到 Xcode Command Line Tools（可选：xcode-select --install）"}`);
  }

  console.log(`\n3. ASR（口播转时间戳）现成能力探查：`);
  if (report.configuredAsrProvider) {
    console.log(`   - 当前已配置方案 (.env)：ASR_PROVIDER=${report.configuredAsrProvider}`);
  }
  const hasAnyReady =
    report.asr.detectedClis.length > 0 ||
    report.asr.agentAsrSkills.length > 0 ||
    report.asr.apiKeys.dashscope ||
    report.asr.apiKeys.openai ||
    report.asr.apiKeys.groq;

  if (report.asr.detectedClis.length > 0) {
    for (const cli of report.asr.detectedClis) {
      console.log(`   - [已就绪·本机 CLI] ${cli.label} (${cli.bin})`);
    }
  }
  if (report.asr.agentAsrSkills.length > 0) {
    console.log(
      `   - [已就绪·Agent 技能] 检测到你本机已装有 ASR 相关技能：${report.asr.agentAsrSkills.map((s) => s.name).join("、")}`,
    );
  }
  if (report.asr.apiKeys.dashscope) {
    console.log("   - [已就绪·开放平台] 检测到环境变量 DASHSCOPE_API_KEY（可直接走阿里云百炼 Fun-ASR）");
  }
  if (report.asr.apiKeys.openai) {
    console.log("   - [已就绪·开放平台] 检测到 OPENAI_API_KEY / ASR_API_KEY（可走 OpenAI Whisper 接口）");
  }
  if (report.asr.apiKeys.groq) {
    console.log("   - [已就绪·开放平台] 检测到 GROQ_API_KEY（可走 Groq Whisper 接口）");
  }
  if (!hasAnyReady) {
    console.log("   - 暂未在本机探查到现成的本地 Whisper CLI 或 ASR API Key。");
  }

  console.log(`\n4. 公共素材库接入状态（public/assets-manifest.json）：`);
  console.log(
    `   - 片头 (public/intro/)       ：${report.assets.introVideo ? `✓ 已接入 ${report.assets.introVideo}` : "⚠ 未接入（本仓库不内置片头；请放入自制片头视频，或在剧本设 intro.mode = \"none\"）"}`,
  );
  console.log(
    `   - 配乐 (public/bgm/)         ：${report.assets.bgm ? `✓ 已接入 ${report.assets.bgm}` : "⚠ 未接入（请将自有 BGM 放入 public/bgm/ 后运行 npm run assets:scan）"}`,
  );
  console.log(
    `   - 音效 (public/sfx/)         ：${report.assets.boundSfxSlots > 0 ? `✓ 已绑定 ${report.assets.boundSfxSlots}/6 个音效槽位` : "⚠ 未接入（请将转场/强调音效放入 public/sfx/ 后运行 npm run assets:scan 或在 npm run market 中绑定）"}`,
  );
  console.log(
    `   - 底图 (public/backgrounds/) ：${report.assets.background ? `✓ 已接入 ${report.assets.background}` : "默认使用内置深色舞台渐变底板（可随时放入自定义底图覆盖）"}`,
  );
}

function buildAsrChoices(report) {
  const choices = [];

  // 1. 优先推荐所有已探查到现成可用的方案
  for (const cli of report.asr.detectedClis) {
    if (cli.id === "mlx_whisper" || cli.id === "whisper") {
      choices.push({
        provider: cli.id,
        ready: true,
        title: `【已就绪·优先推荐】使用${cli.label}`,
      });
    }
  }
  if (report.asr.agentAsrSkills.length > 0) {
    choices.push({
      provider: "agent-native",
      ready: true,
      title: `【已就绪·优先推荐】直接复用你现有的 Agent ASR 技能（${report.asr.agentAsrSkills.map((s) => s.name).join(" / ")}）或 Agent 原生音频模型`,
    });
  }
  if (report.asr.apiKeys.dashscope) {
    choices.push({
      provider: "dashscope",
      ready: true,
      title: "【已就绪·优先推荐】使用已检测到的阿里云百炼 DASHSCOPE_API_KEY（Fun-ASR / Paraformer）",
    });
  }
  if (report.asr.apiKeys.openai) {
    choices.push({
      provider: "openai",
      ready: true,
      title: "【已就绪·优先推荐】使用已检测到的 OPENAI_API_KEY（Whisper Audio API）",
    });
  }
  if (report.asr.apiKeys.groq) {
    choices.push({
      provider: "groq",
      ready: true,
      title: "【已就绪·优先推荐】使用已检测到的 GROQ_API_KEY（Groq Whisper Turbo）",
    });
  }

  // 2. 若未在上面出现，补充可选安装/配置项
  if (!choices.some((c) => c.provider === "agent-native")) {
    choices.push({
      provider: "agent-native",
      ready: false,
      title: "我的 AI Agent 自带音频识别能力 / 外部 ASR 工具（无需仓库内置转写脚本）",
    });
  }
  if (!choices.some((c) => c.provider === "dashscope")) {
    choices.push({
      provider: "dashscope",
      ready: false,
      title: "配置阿里云百炼开放平台（推荐中文口播：Fun-ASR / Paraformer，需填写 DASHSCOPE_API_KEY）",
    });
  }
  if (!choices.some((c) => c.provider === "mlx_whisper") && report.isMac && report.arch === "arm64") {
    choices.push({
      provider: "mlx_whisper",
      ready: false,
      title: "安装本地免费 mlx_whisper（Apple Silicon 推荐：pipx install mlx-whisper）",
    });
  }
  if (!choices.some((c) => c.provider === "openai")) {
    choices.push({
      provider: "openai",
      ready: false,
      title: "配置 OpenAI 兼容语音转写 API（支持 OpenAI / Groq / 自建 Whisper 接口）",
    });
  }

  return choices;
}

async function interactiveSetup(report) {
  if (!input.isTTY || !output.isTTY) {
    console.log("\n（当前为非交互终端，跳过交互式问答；可在终端直接运行 `npm run setup` 选择并保存 ASR 配置。）");
    return;
  }

  const rl = readline.createInterface({ input, output });
  try {
    const choices = buildAsrChoices(report);
    console.log("\n--- 配置 ASR（口播语音转时间戳）方案 ---");
    choices.forEach((c, idx) => {
      console.log(`  [${idx + 1}] ${c.title}`);
    });
    const defaultIdx = 1;
    const answer = (await rl.question(`\n请选择 ASR 方案编号（回车默认选 [${defaultIdx}]，输入 s 跳过）：`)).trim();
    if (answer.toLowerCase() === "s") {
      console.log("已跳过 ASR 配置，后续可随时重跑 `npm run setup`。");
      return;
    }
    const picked = choices[(Number(answer || defaultIdx) || defaultIdx) - 1] ?? choices[0];
    const envUpdates = { ASR_PROVIDER: picked.provider };

    if (picked.provider === "dashscope" && !report.asr.apiKeys.dashscope) {
      console.log("\n阿里云百炼获取 Key 地址：https://bailian.console.aliyun.com/");
      const key = (await rl.question("请输入 DASHSCOPE_API_KEY（留空则稍后自行填入 .env）：")).trim();
      if (key) envUpdates.DASHSCOPE_API_KEY = key;
    } else if (picked.provider === "openai" && !report.asr.apiKeys.openai) {
      const baseUrl = (await rl.question("请输入 ASR_BASE_URL（回车默认 https://api.openai.com/v1）：")).trim();
      const key = (await rl.question("请输入 ASR_API_KEY（留空则稍后填入 .env）：")).trim();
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
      console.log("\n请执行以下命令安装本地 mlx_whisper：");
      console.log("  pipx install mlx-whisper   # 或 pip install mlx-whisper");
    }

    upsertRepoEnv(envUpdates);
    console.log(`\n✓ 已保存配置到 ${path.relative(REPO_ROOT, ENV_FILE)}（ASR_PROVIDER=${envUpdates.ASR_PROVIDER}）`);
    console.log("后续可运行 `npm run episode:new <期次名>` 开启第一期视频制作，或运行 `npm run market` 管理素材库。");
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
  printProbeReport(report);
  if (!isProbeOnly) {
    await interactiveSetup(report);
  }
}

main().catch((err) => {
  console.error(`初始化检查失败：${err.message}`);
  process.exitCode = 1;
});
