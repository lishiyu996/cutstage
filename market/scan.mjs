// 扫描 src/templates/hooks、src/templates/intro、src/components 下的 meta.ts / *.meta.ts，
// 同步生成：
//   1. market/index.json            （给自动剪辑 Agent 读取的结构化索引）
//   2. market/generated/registry.tsx（给本地预览页使用的组件注册表）
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as esbuild from "esbuild";
import { scanPublicAssets } from "../scripts/scan-assets.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const generatedDir = path.join(here, "generated");

const SCAN_ROOTS = [
  { dir: path.join(root, "src", "templates", "hooks"), category: "hook" },
  { dir: path.join(root, "src", "templates", "intro"), category: "intro" },
  { dir: path.join(root, "src", "components"), category: "component" },
];

const CATEGORY_ORDER = { hook: 0, intro: 1, component: 2 };

const toPosix = (p) => p.split(path.sep).join("/");
const relRoot = (p) => toPosix(path.relative(root, p));
const relImportFromGenerated = (p) => {
  const r = toPosix(path.relative(generatedDir, p)).replace(/\.tsx?$/, "");
  return r.startsWith(".") ? r : `./${r}`;
};

function findMetaFiles(dir) {
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...findMetaFiles(full));
    } else if (entry.isFile() && (entry.name === "meta.ts" || entry.name.endsWith(".meta.ts"))) {
      results.push(full);
    }
  }
  return results.sort();
}

async function loadMetaModule(metaPath) {
  const built = await esbuild.build({
    entryPoints: [metaPath],
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
    logLevel: "silent",
  });
  const code = built.outputFiles[0].text;
  const dataUrl = `data:text/javascript;base64,${Buffer.from(code, "utf8").toString("base64")}`;
  const mod = await import(dataUrl);
  const meta =
    mod.meta ??
    mod.default ??
    Object.entries(mod).find(
      ([key, val]) =>
        key.endsWith("Meta") && val && typeof val === "object" && "id" in val && "durationInFrames" in val
    )?.[1];
  if (!meta || typeof meta !== "object") {
    throw new Error(`${relRoot(metaPath)} 未找到有效的 meta 导出（支持 export const meta / *Meta / default）`);
  }
  return meta;
}

function detectExportName(entryPath, explicitName) {
  if (explicitName) return explicitName;
  const src = fs.readFileSync(entryPath, "utf8");
  if (/\bexport\s+default\b/.test(src)) return "default";
  const m = src.match(/\bexport\s+(?:const|function)\s+([A-Z][A-Za-z0-9_]*)\b/);
  if (m) return m[1];
  return "default";
}

function resolveEntryPath(metaPath, rawEntry) {
  const dir = path.dirname(metaPath);
  if (rawEntry) {
    return path.resolve(dir, rawEntry);
  }
  const base = path.basename(metaPath);
  if (base.endsWith(".meta.ts")) {
    const stem = base.slice(0, -".meta.ts".length);
    return path.join(dir, `${stem}.tsx`);
  }
  return path.join(dir, "index.tsx");
}

const items = [];
const seenIds = new Set();

for (const { dir, category: defaultCategory } of SCAN_ROOTS) {
  for (const metaPath of findMetaFiles(dir)) {
    const raw = await loadMetaModule(metaPath);
    const displayName = raw.name ?? raw.title;
    if (!raw.id || !displayName || typeof raw.durationInFrames !== "number") {
      throw new Error(`${relRoot(metaPath)} 缺少必填字段（id / name 或 title / durationInFrames）`);
    }
    if (seenIds.has(raw.id)) {
      throw new Error(`发现重复模板 id "${raw.id}"（${relRoot(metaPath)}）`);
    }
    seenIds.add(raw.id);

    const entryPath = resolveEntryPath(metaPath, raw.entry);
    if (!fs.existsSync(entryPath)) {
      throw new Error(`${relRoot(metaPath)} 指定的入口组件不存在：${relRoot(entryPath)}`);
    }

    const fps = raw.fps ?? 30;
    const width = raw.width ?? 1080;
    const height = raw.height ?? 1920;
    const category = raw.category ?? defaultCategory;
    const exportName = detectExportName(entryPath, raw.exportName);
    const previewFrame =
      raw.previewFrame ?? Math.max(0, Math.min(raw.durationInFrames - 1, Math.round(raw.durationInFrames * 0.65)));

    const resolved = {
      id: raw.id,
      name: displayName,
      category,
      tags: Array.isArray(raw.tags) ? [...raw.tags] : [],
      summary: raw.summary ?? raw.description ?? "",
      sourceDir: relRoot(path.dirname(metaPath)),
      entryFile: relRoot(entryPath),
      exportName,
      durationInFrames: raw.durationInFrames,
      durationSec: Number((raw.durationInFrames / fps).toFixed(2)),
      fps,
      width,
      height,
      transparent: Boolean(raw.transparent),
      previewFrame,
      ...(raw.compositionId ? { compositionId: raw.compositionId } : {}),
      defaultProps: raw.defaultProps ?? {},
      ...(raw.propsDoc ? { propsDoc: raw.propsDoc } : {}),
    };

    items.push({ resolved, entryPath });
  }
}

items.sort((a, b) => {
  const ca = CATEGORY_ORDER[a.resolved.category] ?? 9;
  const cb = CATEGORY_ORDER[b.resolved.category] ?? 9;
  return ca !== cb ? ca - cb : a.resolved.id.localeCompare(b.resolved.id);
});

// 0. 先同步扫描 public/ 公共媒体与字体资产清单
const assetsManifest = scanPublicAssets();

fs.mkdirSync(generatedDir, { recursive: true });

// 1. 写入给 Agent 读的 JSON 索引（组件模板 + 仓库媒体资产摘要）
const indexPayload = {
  generatedAt: new Date().toISOString(),
  count: items.length,
  items: items.map((x) => x.resolved),
  assetsSummary: {
    manifestPath: "public/assets-manifest.json",
    totalAssets: assetsManifest.assets.length,
    defaults: assetsManifest.defaults,
  },
};
fs.writeFileSync(path.join(here, "index.json"), JSON.stringify(indexPayload, null, 2) + "\n", "utf8");

// 2. 写入给预览页用的 TypeScript 注册表
const importLines = [];
const entryLines = [];

items.forEach(({ resolved, entryPath }, i) => {
  const impPath = relImportFromGenerated(entryPath);
  const compVar = `C${i}`;
  if (resolved.exportName === "default") {
    importLines.push(`import ${compVar} from ${JSON.stringify(impPath)};`);
  } else {
    importLines.push(`import { ${resolved.exportName} as ${compVar} } from ${JSON.stringify(impPath)};`);
  }
  entryLines.push(
    `  {\n    meta: ${JSON.stringify(resolved, null, 2).replace(/\n/g, "\n    ")},\n    component: ${compVar} as unknown as RegistryItem["component"],\n  },`
  );
});

const registryCode = `// 由 market/scan.mjs 自动生成，请勿手动编辑。
import type { RegistryItem } from "../types";
${importLines.join("\n")}

export const registry: RegistryItem[] = [
${entryLines.join("\n")}
];
`;

fs.writeFileSync(path.join(generatedDir, "registry.tsx"), registryCode, "utf8");

// 3. 同步重编预览页 bundle，确保已打开的 `npm run market` 直接刷新浏览器即生效
await esbuild.build({
  entryPoints: [path.join(here, "App.tsx")],
  bundle: true,
  outfile: path.join(generatedDir, "app.js"),
  jsx: "automatic",
  format: "iife",
  define: { "process.env.NODE_ENV": '"development"' },
  loader: { ".png": "file", ".jpg": "file", ".svg": "file" },
  logLevel: "warning",
});

const byCat = {
  hook: items.filter((x) => x.resolved.category === "hook").length,
  intro: items.filter((x) => x.resolved.category === "intro").length,
  component: items.filter((x) => x.resolved.category === "component").length,
};
console.log(
  `Market 扫描并打包完成：共 ${items.length} 项（Hook ${byCat.hook} / 开场 ${byCat.intro} / 组件 ${byCat.component}）→ market/index.json + app.js`
);
