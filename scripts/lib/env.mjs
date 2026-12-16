import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
export const ENV_FILE = path.join(REPO_ROOT, ".env");

/**
 * 校验当前命令是否在克隆下来的 CutStage 仓库工作区内运行。
 */
export function assertInsideRepoWorkspace(cwd = process.cwd()) {
  const required = ["AGENTS.md", "package.json", "src", "public", "market", "项目"];
  const missing = required.filter((name) => !fs.existsSync(path.join(REPO_ROOT, name)));
  if (missing.length > 0) {
    throw new Error(`仓库结构不完整（缺少 ${missing.join("、")}）。请完整克隆本仓库并在仓库根目录内使用。`);
  }
  const rel = path.relative(REPO_ROOT, path.resolve(cwd));
  const inside = rel === "" || (!rel.startsWith(".." + path.sep) && rel !== "..");
  return { repoRoot: REPO_ROOT, cwdInsideRepo: inside };
}

export function parseEnvContent(content) {
  const out = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

export function loadRepoEnv() {
  const merged = {};
  for (const name of [".env", ".env.local"]) {
    const file = path.join(REPO_ROOT, name);
    if (fs.existsSync(file)) {
      Object.assign(merged, parseEnvContent(fs.readFileSync(file, "utf8")));
    }
  }
  for (const [k, v] of Object.entries(merged)) {
    if (process.env[k] === undefined) {
      process.env[k] = v;
    }
  }
  return merged;
}

export function upsertRepoEnv(updates) {
  let lines = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, "utf8").split(/\r?\n/) : [];
  if (lines.length === 1 && lines[0] === "") lines = [];

  for (const [key, rawVal] of Object.entries(updates)) {
    if (rawVal === undefined) continue;
    const value = String(rawVal);
    const formatted = /[\s#"']/.test(value) ? `${key}=${JSON.stringify(value)}` : `${key}=${value}`;
    const idx = lines.findIndex((line) => {
      const trimmed = line.trim();
      return !trimmed.startsWith("#") && trimmed.startsWith(`${key}=`);
    });
    if (idx >= 0) lines[idx] = formatted;
    else lines.push(formatted);
    process.env[key] = value;
  }

  fs.writeFileSync(ENV_FILE, lines.join("\n").replace(/\n*$/, "\n"), "utf8");
}
