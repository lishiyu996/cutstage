import { useCallback, useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import { Player, Thumbnail } from "@remotion/player";
import { palettes } from "./palettes";
import { registry } from "./generated/registry";
import type {
  AssetCategory,
  RegistryItem,
  RepoAssetItem,
  RepoAssetsManifest,
  SfxSlotKey,
  TemplateCategory,
} from "./types";

const STUDIO = "http://localhost:3000";

type ViewId =
  | "tpl:all"
  | `tpl:${TemplateCategory}`
  | "asset:all"
  | `asset:${AssetCategory}`;

const TEMPLATE_NAV: { id: `tpl:${"all" | TemplateCategory}`; cat: "all" | TemplateCategory; label: string; emptyHint: string }[] = [
  { id: "tpl:all", cat: "all", label: "全部组件模板", emptyHint: "在 src/templates/ 或 src/components/ 添加 meta.ts 后自动收录" },
  { id: "tpl:hook", cat: "hook", label: "Hook 入场", emptyHint: "src/templates/hooks/ 下新增带 meta.ts 的 Hook 后自动出现在这里" },
  {
    id: "tpl:intro",
    cat: "intro",
    label: "开场模板（自建）",
    emptyHint:
      "本开源仓库不内置个人片头。你可将自制片头视频放入 public/intro/（在下方「片头视频」管理），或在 src/templates/intro/ 下新建带 meta.ts 的 Remotion 组件。",
  },
  { id: "tpl:component", cat: "component", label: "正片叠加组件", emptyHint: "src/components/ 下新增带 meta.ts 的组件后自动出现在这里" },
];

const ASSET_NAV: { id: `asset:${"all" | AssetCategory}`; cat: "all" | AssetCategory; label: string; folder: string; emptyHint: string }[] = [
  {
    id: "asset:all",
    cat: "all",
    label: "全部媒体素材",
    folder: "public/",
    emptyHint: "将你自己的 BGM、音效、贴纸、底图或片头放入 public/ 对应子目录，点击右上角「重新扫描」即可统一索引。",
  },
  {
    id: "asset:bgm",
    cat: "bgm",
    label: "BGM 配乐",
    folder: "public/bgm/",
    emptyHint: "当前未放入背景音乐。请将 .wav / .mp3 放入 public/bgm/ 后点击「重新扫描」，成片将自动启用 -27 LUFS 背景混音。",
  },
  {
    id: "asset:sfx",
    cat: "sfx",
    label: "SFX 音效",
    folder: "public/sfx/",
    emptyHint: "当前未放入音效。请将转场/强调音效放入 public/sfx/（如 public/sfx/快速移动/、public/sfx/强调/）后点击「重新扫描」，即可绑定运镜与弹窗音效槽位。",
  },
  {
    id: "asset:background",
    cat: "background",
    label: "舞台底图",
    folder: "public/backgrounds/",
    emptyHint: "未放入自定义底图时，成片默认使用内置深色舞台渐变底板。放入 1080×1920 底图到 public/backgrounds/ 后可设为全局底图。",
  },
  {
    id: "asset:sticker",
    cat: "sticker",
    label: "贴纸素材",
    folder: "public/stickers/",
    emptyHint: "将常用透明底 PNG / WebP 贴纸放入 public/stickers/ 后，Agent 可在跨期剧本中直接以 stickers/xxx.png 引用。",
  },
  {
    id: "asset:intro",
    cat: "intro",
    label: "片头视频",
    folder: "public/intro/",
    emptyHint: "将你自制的片头视频（.webm / .mov / .mp4）放入 public/intro/ 后点击「重新扫描」，即可设为默认片头。",
  },
  {
    id: "asset:font",
    cat: "font",
    label: "字体资产",
    folder: "public/common/fonts/",
    emptyHint: "在 public/common/fonts/ 存放字幕与标题字体文件（.ttf / .otf / .woff2）。",
  },
];

const CATEGORY_LABEL: Record<TemplateCategory, string> = {
  hook: "Hook 入场",
  intro: "开场模板",
  component: "正片叠加组件",
};

const ASSET_CATEGORY_LABEL: Record<AssetCategory, string> = {
  bgm: "BGM 配乐",
  sfx: "SFX 音效",
  background: "舞台底图",
  sticker: "贴纸素材",
  intro: "片头视频",
  font: "字体资产",
};

const SFX_SLOT_LABELS: Record<SfxSlotKey, string> = {
  move: "运镜推拉 (move)",
  cut: "跨窗甩切 (cut)",
  pop: "弹窗/气泡 (pop)",
  dim: "聚光灯/高亮 (dim)",
  water: "荧光笔划词 (water)",
  sticker: "贴纸弹入 (sticker)",
};

const EMPTY_MANIFEST: RepoAssetsManifest = {
  version: 1,
  defaults: {
    background: null,
    bgm: null,
    introVideo: null,
    introDurationFrames: null,
    sfxSlots: {},
  },
  assets: [],
};

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function App() {
  const [paletteId, setPaletteId] = useState(() => localStorage.getItem("market-palette") ?? palettes[0].id);
  const [view, setView] = useState<ViewId>("tpl:all");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<RegistryItem | null>(null);
  const [manifest, setManifest] = useState<RepoAssetsManifest>(EMPTY_MANIFEST);
  const [scanning, setScanning] = useState(false);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const isAssetView = view.startsWith("asset:");

  const palette = palettes.find((p) => p.id === paletteId) ?? palettes[0];
  useEffect(() => {
    localStorage.setItem("market-palette", palette.id);
    for (const [k, v] of Object.entries(palette.vars)) {
      document.documentElement.style.setProperty(`--${k}`, v);
    }
  }, [palette]);

  const fetchManifest = useCallback(async () => {
    try {
      const res = await fetch("/api/assets", { cache: "no-store" });
      if (res.ok) setManifest(await res.json());
    } catch {
      // 静态打开降级
    }
  }, []);

  useEffect(() => {
    fetchManifest();
  }, [fetchManifest]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelected(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const rescanAssets = async () => {
    setScanning(true);
    try {
      const res = await fetch("/api/assets/rescan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      if (res.ok) setManifest(await res.json());
    } finally {
      setScanning(false);
    }
  };

  const updateDefaults = async (patch: Record<string, unknown>) => {
    const res = await fetch("/api/assets/defaults", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(patch),
    });
    if (res.ok) setManifest(await res.json());
  };

  const copyText = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedPath(value);
      setTimeout(() => setCopiedPath((cur) => (cur === value ? null : cur)), 1400);
    } catch {
      // ignore
    }
  };

  const tplCounts = useMemo(
    () => ({
      all: registry.length,
      hook: registry.filter((i) => i.meta.category === "hook").length,
      intro: registry.filter((i) => i.meta.category === "intro").length,
      component: registry.filter((i) => i.meta.category === "component").length,
    }),
    [],
  );

  const assetCounts = useMemo(() => {
    const list = manifest.assets ?? [];
    return {
      all: list.length,
      bgm: list.filter((a) => a.category === "bgm").length,
      sfx: list.filter((a) => a.category === "sfx").length,
      background: list.filter((a) => a.category === "background").length,
      sticker: list.filter((a) => a.category === "sticker").length,
      intro: list.filter((a) => a.category === "intro").length,
      font: list.filter((a) => a.category === "font").length,
    };
  }, [manifest.assets]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    if (isAssetView) {
      for (const a of manifest.assets ?? []) {
        for (const t of a.tags ?? []) set.add(t);
      }
    } else {
      for (const item of registry) {
        for (const t of item.meta.tags) set.add(t);
      }
    }
    return [...set];
  }, [isAssetView, manifest.assets]);

  const switchView = (next: ViewId) => {
    setView(next);
    setActiveTag(null);
  };

  const filteredTemplates = useMemo(() => {
    if (isAssetView) return [];
    const cat = view.slice("tpl:".length) as "all" | TemplateCategory;
    const q = query.trim().toLowerCase();
    return registry.filter(({ meta }) => {
      if (cat !== "all" && meta.category !== cat) return false;
      if (activeTag && !meta.tags.includes(activeTag)) return false;
      if (!q) return true;
      return (
        meta.name.toLowerCase().includes(q) ||
        meta.id.toLowerCase().includes(q) ||
        meta.summary.toLowerCase().includes(q) ||
        meta.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [isAssetView, view, activeTag, query]);

  const filteredAssets = useMemo(() => {
    if (!isAssetView) return [];
    const cat = view.slice("asset:".length) as "all" | AssetCategory;
    const q = query.trim().toLowerCase();
    return (manifest.assets ?? []).filter((item) => {
      if (cat !== "all" && item.category !== cat) return false;
      if (activeTag && !item.tags.includes(activeTag)) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.path.toLowerCase().includes(q) ||
        (item.note ?? "").toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [isAssetView, view, manifest.assets, activeTag, query]);

  const currentTplNav = TEMPLATE_NAV.find((c) => c.id === view) ?? TEMPLATE_NAV[0];
  const currentAssetNav = ASSET_NAV.find((c) => c.id === view) ?? ASSET_NAV[0];
  const hasFilter = Boolean(activeTag || query.trim());
  const boundSfxCount = Object.values(manifest.defaults?.sfxSlots ?? {}).filter(Boolean).length;

  return (
    <div className="shell">
      <header className="top">
        <div className="brand">
          <span className="mark" />
          <span className="brandName">CutStage</span>
          <span className="brandSub">Market</span>
        </div>
        <div className="stats">
          <span><b>{tplCounts.hook}</b> Hook</span>
          <span><b>{tplCounts.component}</b> 组件</span>
          <span><b>{assetCounts.all}</b> 素材</span>
        </div>
        <input
          className="search"
          type="search"
          placeholder="搜索名称、标签、路径或场景..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <div className="navLinks">
          <a className="navLink" href="/camera">3D 运镜台 ↗</a>
          <a className="navLink" href="/mark">打点台 ↗</a>
          <a className="navLink" href="/review">审片台 ↗</a>
        </div>
        <div className="palettes" role="radiogroup" aria-label="配色">
          {palettes.map((p) => (
            <button
              key={p.id}
              role="radio"
              aria-checked={p.id === palette.id}
              title={p.note}
              className={"swatch" + (p.id === palette.id ? " on" : "")}
              onClick={() => setPaletteId(p.id)}
            >
              <span
                className="dot"
                style={{
                  background: p.vars.bg,
                  boxShadow: `inset 0 0 0 4px ${p.vars.panel}, 0 0 0 1px ${p.vars.line}`,
                }}
              >
                <span style={{ background: p.vars.accent }} />
              </span>
              {p.name}
            </button>
          ))}
        </div>
      </header>

      <nav className="rail">
        <div className="railLabel">代码模板与叠加件</div>
        {TEMPLATE_NAV.map((c) => {
          const n = tplCounts[c.cat];
          return (
            <button
              key={c.id}
              className={"node" + (view === c.id ? " on" : "") + (n === 0 && c.cat !== "all" ? " zero" : "")}
              onClick={() => switchView(c.id)}
            >
              <span>{c.label}</span>
              <span className="num">{n}</span>
            </button>
          );
        })}

        <div className="railLabel second">仓库媒体素材库 (public/)</div>
        {ASSET_NAV.map((c) => {
          const n = assetCounts[c.cat];
          return (
            <button
              key={c.id}
              className={"node" + (view === c.id ? " on" : "") + (n === 0 && c.cat !== "all" ? " zero" : "")}
              onClick={() => switchView(c.id)}
            >
              <span>{c.label}</span>
              <span className="num">{n}</span>
            </button>
          );
        })}

        {allTags.length > 0 && (
          <>
            <div className="railLabel second">按标签筛选</div>
            <div className="tagCloud">
              {allTags.map((tag) => (
                <button
                  key={tag}
                  className={"tagBtn" + (activeTag === tag ? " on" : "")}
                  onClick={() => setActiveTag((prev) => (prev === tag ? null : tag))}
                >
                  {tag}
                </button>
              ))}
            </div>
          </>
        )}
      </nav>

      <main className="main">
        {!isAssetView ? (
          <>
            <div className="mainHead">
              <h1>{currentTplNav.label}</h1>
              <span className="subCount">共 {filteredTemplates.length} 项</span>
              {hasFilter && (
                <div className="headActions">
                  <button
                    className="clearBtn"
                    onClick={() => {
                      setActiveTag(null);
                      setQuery("");
                    }}
                  >
                    清空筛选
                  </button>
                </div>
              )}
            </div>

            <div className="grid">
              {filteredTemplates.map((item) => {
                const { meta } = item;
                return (
                  <button key={meta.id} className="card" onClick={() => setSelected(item)}>
                    <div className={"thumb" + (meta.transparent ? " purpleBg" : "")}>
                      <Thumbnail
                        component={item.component}
                        inputProps={meta.defaultProps}
                        compositionWidth={meta.width}
                        compositionHeight={meta.height}
                        durationInFrames={meta.durationInFrames}
                        fps={meta.fps}
                        frameToDisplay={meta.previewFrame}
                        style={{ width: "100%", height: "100%" }}
                      />
                    </div>
                    <div className="cardBody">
                      <div className="cardTitle">{meta.name}</div>
                      {meta.summary && <div className="cardSummary">{meta.summary}</div>}
                      <div className="cardMeta">
                        <span className="typeTag">{CATEGORY_LABEL[meta.category]}</span>
                        <span className="mono">{meta.durationSec}s · {meta.durationInFrames}f</span>
                      </div>
                    </div>
                  </button>
                );
              })}

              {filteredTemplates.length === 0 && (
                <div className="empty">
                  {hasFilter ? "没有匹配当前筛选条件的模板" : `「${currentTplNav.label}」暂时为空`}
                  <small>{hasFilter ? "试试清空搜索词或切换分类" : currentTplNav.emptyHint}</small>
                </div>
              )}
            </div>
          </>
        ) : (
          <>
            <div className="mainHead">
              <h1>{currentAssetNav.label}</h1>
              <span className="subCount">
                目录 <code>{currentAssetNav.folder}</code> · 共 {filteredAssets.length} 项
              </span>
              <div className="headActions">
                {hasFilter && (
                  <button
                    className="clearBtn"
                    onClick={() => {
                      setActiveTag(null);
                      setQuery("");
                    }}
                  >
                    清空筛选
                  </button>
                )}
                <button className="actionBtn" onClick={rescanAssets} disabled={scanning}>
                  {scanning ? "正在扫描..." : "重新扫描 public/"}
                </button>
              </div>
            </div>

            <div className="slotBanner">
              <div className="slotBannerTitle">
                <span>成片管线默认资产绑定（存于 <code>public/assets-manifest.json</code>）</span>
                <span className="mono">音效槽位已接入 {boundSfxCount} / 6</span>
              </div>
              <div className="slotRow">
                <span className={"slotPill" + (manifest.defaults?.bgm ? " bound" : "")}>
                  <b>BGM</b>
                  <span>{manifest.defaults?.bgm ?? "未接入（放入 public/bgm/）"}</span>
                </span>
                <span className={"slotPill" + (manifest.defaults?.background ? " bound" : "")}>
                  <b>底图</b>
                  <span>{manifest.defaults?.background ?? "内置深色渐变"}</span>
                </span>
                <span className={"slotPill" + (manifest.defaults?.introVideo ? " bound" : "")}>
                  <b>片头</b>
                  <span>{manifest.defaults?.introVideo ?? "未接入（占位提醒或剧本设 none）"}</span>
                </span>
                {(Object.keys(SFX_SLOT_LABELS) as SfxSlotKey[]).map((slot) => {
                  const target = manifest.defaults?.sfxSlots?.[slot];
                  return (
                    <span key={slot} className={"slotPill" + (target ? " bound" : "")}>
                      <b>{slot}</b>
                      <span>{target ? target.split("/").at(-1) : "未绑定"}</span>
                    </span>
                  );
                })}
              </div>
            </div>

            <div className="assetGrid">
              {filteredAssets.map((asset) => (
                <AssetCard
                  key={asset.id}
                  asset={asset}
                  defaults={manifest.defaults}
                  copied={copiedPath === asset.path}
                  onCopy={() => copyText(asset.path)}
                  onUpdateDefaults={updateDefaults}
                />
              ))}

              {filteredAssets.length === 0 && (
                <div className="empty">
                  {hasFilter ? "没有匹配当前筛选条件的素材" : `「${currentAssetNav.label}」目录当前为空`}
                  <small>{hasFilter ? "试试清空搜索词或切换分类" : currentAssetNav.emptyHint}</small>
                </div>
              )}
            </div>
          </>
        )}
      </main>

      {selected && <Detail item={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function AssetCard({
  asset,
  defaults,
  copied,
  onCopy,
  onUpdateDefaults,
}: {
  asset: RepoAssetItem;
  defaults: RepoAssetsManifest["defaults"];
  copied: boolean;
  onCopy: () => void;
  onUpdateDefaults: (patch: Record<string, unknown>) => Promise<void>;
}) {
  const boundSlots = (Object.keys(SFX_SLOT_LABELS) as SfxSlotKey[]).filter(
    (slot) => defaults?.sfxSlots?.[slot] === asset.path,
  );
  const isDefaultBgm = defaults?.bgm === asset.path;
  const isDefaultBg = defaults?.background === asset.path;
  const isDefaultIntro = defaults?.introVideo === asset.path;

  return (
    <div className="assetCard">
      <div className="assetPreview">
        {(asset.category === "bgm" || asset.category === "sfx") && (
          <audio controls preload="none" src={`/${encodeURI(asset.path)}`} />
        )}
        {(asset.category === "background" || asset.category === "sticker") && (
          <img src={`/${encodeURI(asset.path)}`} alt={asset.name} loading="lazy" />
        )}
        {asset.category === "intro" && (
          <video controls preload="metadata" src={`/${encodeURI(asset.path)}`} />
        )}
        {asset.category === "font" && (
          <div style={{ textAlign: "center", padding: "0 10px" }}>
            <div style={{ fontSize: 24, fontWeight: 800 }}>Aa 工具剪辑舞台</div>
            <div className="mono" style={{ color: "var(--dim)", marginTop: 4 }}>{asset.ext.toUpperCase()}</div>
          </div>
        )}
      </div>

      <div>
        <div className="cardTitle">{asset.name}</div>
        <code className="path">{asset.path}</code>
      </div>

      {asset.note && <div className="cardSummary">{asset.note}</div>}

      <div className="chips">
        <span className="typeTag">{ASSET_CATEGORY_LABEL[asset.category]}</span>
        {asset.durationSec !== undefined && <span className="plain mono">{asset.durationSec}s</span>}
        {asset.width && asset.height && <span className="plain mono">{asset.width}×{asset.height}</span>}
        <span className="plain mono">{formatBytes(asset.sizeBytes)}</span>
        {asset.tags.map((t) => (
          <span key={t} className="plain">{t}</span>
        ))}
      </div>

      <div className="assetActions">
        <button className="copyBtn" onClick={onCopy}>
          {copied ? "已复制路径" : "复制路径"}
        </button>

        {asset.category === "bgm" && (
          <button
            className="copyBtn"
            onClick={() => onUpdateDefaults({ bgm: isDefaultBgm ? null : asset.path })}
          >
            {isDefaultBgm ? "✓ 默认 BGM（点击取消）" : "设为默认 BGM"}
          </button>
        )}

        {asset.category === "background" && (
          <button
            className="copyBtn"
            onClick={() => onUpdateDefaults({ background: isDefaultBg ? null : asset.path })}
          >
            {isDefaultBg ? "✓ 默认底图（点击恢复渐变）" : "设为默认底图"}
          </button>
        )}

        {asset.category === "intro" && (
          <button
            className="copyBtn"
            onClick={() => onUpdateDefaults({ introVideo: isDefaultIntro ? null : asset.path })}
          >
            {isDefaultIntro ? "✓ 默认片头（点击取消）" : "设为默认片头"}
          </button>
        )}

        {asset.category === "sfx" && (
          <select
            className="assetSelect"
            value=""
            onChange={(e) => {
              const slot = e.target.value as SfxSlotKey;
              if (!slot) return;
              const already = defaults?.sfxSlots?.[slot] === asset.path;
              onUpdateDefaults({ sfxSlots: { [slot]: already ? null : asset.path } });
            }}
          >
            <option value="">
              {boundSlots.length ? `已绑槽位: ${boundSlots.join(", ")}` : "绑定管线音效槽位..."}
            </option>
            {(Object.entries(SFX_SLOT_LABELS) as [SfxSlotKey, string][]).map(([slot, label]) => (
              <option key={slot} value={slot}>
                {defaults?.sfxSlots?.[slot] === asset.path ? `✓ 取消 ${label}` : `设为 ${label}`}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}

function Detail({ item, onClose }: { item: RegistryItem; onClose: () => void }) {
  const { meta, component } = item;
  const [bgMode, setBgMode] = useState<"purple" | "checker">(meta.transparent ? "purple" : "checker");
  const [copied, setCopied] = useState(false);

  const propsJson = useMemo(() => JSON.stringify(meta.defaultProps, null, 2), [meta.defaultProps]);
  const propDocs = Object.entries(meta.propsDoc ?? {});

  const copyProps = async () => {
    try {
      await navigator.clipboard.writeText(propsJson);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // 忽略剪贴板权限受限
    }
  };

  const stageClass = meta.transparent ? (bgMode === "purple" ? "stage purpleBg" : "stage checkerBg") : "stage";

  return (
    <div className="scrim" onClick={onClose}>
      <aside className="detail" onClick={(e) => e.stopPropagation()} aria-label={meta.name}>
        <div className="detailHead">
          <div>
            <div className="eyebrow">{CATEGORY_LABEL[meta.category]}</div>
            <h2>{meta.name}</h2>
          </div>
          <button className="close" onClick={onClose} aria-label="关闭">×</button>
        </div>

        <div className="detailLayout">
          <div className="stageWrap">
            <div className={stageClass}>
              <Player
                key={meta.id}
                component={component}
                inputProps={meta.defaultProps}
                durationInFrames={meta.durationInFrames}
                fps={meta.fps}
                compositionWidth={meta.width}
                compositionHeight={meta.height}
                controls
                loop
                autoPlay
                style={{ width: "100%", height: "100%" }}
              />
            </div>

            <div className="controlsRow">
              {meta.transparent ? (
                <div className="seg" role="group" aria-label="底图切换">
                  <button className={bgMode === "purple" ? "on" : ""} onClick={() => setBgMode("purple")}>
                    舞台深色底
                  </button>
                  <button className={bgMode === "checker" ? "on" : ""} onClick={() => setBgMode("checker")}>
                    透明棋盘格
                  </button>
                </div>
              ) : (
                <span className="num">{meta.width}×{meta.height}</span>
              )}

              {meta.compositionId && (
                <a
                  className="studio"
                  href={`${STUDIO}/${encodeURIComponent(meta.compositionId)}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  在 Studio 中打开 ↗
                </a>
              )}
            </div>
          </div>

          <div className="infoCol">
            <section>
              <dl className="facts">
                <dt>标识 ID</dt>
                <dd className="mono">{meta.id}</dd>
                <dt>规格时长</dt>
                <dd className="mono">
                  {meta.width}×{meta.height} · {meta.fps}fps · {meta.durationSec}s（{meta.durationInFrames} 帧）
                </dd>
                <dt>适用场景</dt>
                <dd>{meta.summary || "—"}</dd>
                {meta.tags.length > 0 && (
                  <>
                    <dt>标签</dt>
                    <dd className="chips">
                      {meta.tags.map((t) => (
                        <span key={t} className="plain">{t}</span>
                      ))}
                    </dd>
                  </>
                )}
              </dl>
            </section>

            {propDocs.length > 0 && (
              <section>
                <h3>可替换参数</h3>
                <div className="propList">
                  {propDocs.map(([key, desc]) => (
                    <div key={key} className="propRow">
                      <div className="propKey">{key}</div>
                      <div className="propDesc">{desc}</div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h3>
                <span>默认参数（供 Agent 调用）</span>
                <button className="copyBtn" onClick={copyProps}>
                  {copied ? "已复制" : "复制 JSON"}
                </button>
              </h3>
              <pre className="jsonBox">{propsJson}</pre>
            </section>

            <section>
              <h3>文件位置</h3>
              <code className="path">{meta.entryFile}</code>
            </section>
          </div>
        </div>
      </aside>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
