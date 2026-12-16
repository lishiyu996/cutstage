#!/usr/bin/env node
/**
 * 期次目录管理脚手架（严格锚定在当前仓库 `项目/<期次名>/` 下）：
 * - `npm run episode:new <名称>`：新建 `项目/<YYYY-MM-DD_名称>/{素材,过程,输出,交付}` 并激活 `public/active`
 * - `npm run episode:use <期次名>`：将 `public/active` 切换到指定期次
 * - `npm run episode:list`：列出全部期次并标注当前激活项
 */
import fs from "node:fs";
import path from "node:path";
import { REPO_ROOT, assertInsideRepoWorkspace } from "./lib/env.mjs";

const projectsDir = path.join(REPO_ROOT, "项目");
const publicDir = path.join(REPO_ROOT, "public");
const activeLink = path.join(publicDir, "active");

function todayPrefix() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function normalizeEpisodeName(raw, addDateIfMissing = false) {
  const clean = String(raw ?? "").trim().replace(/[\\/:\s]+/g, "_");
  if (!clean || clean === "." || clean === ".." || clean.startsWith(".")) {
    throw new Error("请提供有效的期次名称（例如：npm run episode:new Cursor 或 2026-12-17_Cursor）");
  }
  if (addDateIfMissing && !/^\d{4}-\d{2}-\d{2}_/.test(clean)) {
    return `${todayPrefix()}_${clean}`;
  }
  return clean;
}

function getActiveEpisodeName() {
  try {
    const target = path.resolve(publicDir, fs.readlinkSync(activeLink));
    if (path.dirname(target) === projectsDir && fs.existsSync(target)) {
      return path.basename(target);
    }
  } catch {
    // 未设置或失效
  }
  return null;
}

function listEpisodes() {
  if (!fs.existsSync(projectsDir)) return [];
  return fs
    .readdirSync(projectsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
    .map((entry) => entry.name)
    .sort();
}

function linkActive(episodeName) {
  const targetDir = path.join(projectsDir, episodeName);
  if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
    throw new Error(`期次目录不存在：项目/${episodeName}`);
  }
  fs.rmSync(activeLink, { recursive: true, force: true });
  const relTarget = path.join("..", "项目", episodeName);
  fs.symlinkSync(relTarget, activeLink, "dir");
}

function main() {
  const { cwdInsideRepo } = assertInsideRepoWorkspace();
  if (!cwdInsideRepo) {
    console.warn(`[提示] 请在仓库根目录 ${REPO_ROOT} 内运行所有剪辑管线命令。`);
  }
  fs.mkdirSync(projectsDir, { recursive: true });

  const [action = "list", rawName] = process.argv.slice(2);

  if (action === "list" || action === "status") {
    const episodes = listEpisodes();
    const active = getActiveEpisodeName();
    if (episodes.length === 0) {
      console.log("当前 `项目/` 下暂无期次。运行 `npm run episode:new <工具名>` 创建第一期。");
      return;
    }
    console.log("期次列表（* 为当前 public/active 激活期次）：");
    for (const name of episodes) {
      console.log(`  ${name === active ? "*" : " "} ${name}`);
    }
    return;
  }

  if (action === "new") {
    const name = normalizeEpisodeName(rawName, true);
    const episodeDir = path.join(projectsDir, name);
    const subDirs = [
      "素材",
      path.join("过程", "媒体", "代理"),
      path.join("过程", "审片截图"),
      "输出",
      "交付",
    ];
    for (const sub of subDirs) {
      fs.mkdirSync(path.join(episodeDir, sub), { recursive: true });
    }
    linkActive(name);
    console.log(`已创建并激活期次：项目/${name}`);
    console.log(`  public/active -> ../项目/${name}`);
    console.log("\n下一步：");
    console.log(`  1. 将录屏（.mp4）、口播音频（.wav/.mp3/.m4a）与可选图标（logo.png）放入 项目/${name}/素材/`);
    console.log(`  2. 在本仓库根目录打开你的 AI Agent（Claude Code / Codex / Cursor 等），按工作流生成粗剪与成片`);
    return;
  }

  if (action === "use") {
    if (!rawName) {
      throw new Error("用法：npm run episode:use <期次目录名>");
    }
    const episodes = listEpisodes();
    const exact = episodes.find((e) => e === rawName)
      ?? episodes.find((e) => e.toLowerCase().includes(rawName.toLowerCase()));
    if (!exact) {
      throw new Error(`在 项目/ 下未找到匹配 "${rawName}" 的期次。当前可选：${episodes.join("、") || "（空）"}`);
    }
    linkActive(exact);
    console.log(`已切换当前激活期次：public/active -> ../项目/${exact}`);
    return;
  }

  throw new Error("用法：node scripts/episode.mjs <new|use|list> [期次名]");
}

try {
  main();
} catch (error) {
  console.error(`错误：${error.message}`);
  process.exitCode = 1;
}
