/**
 * ClaudeCodeWindow —— Claude Code 终端镜像窗组件（9:16 竖屏适配版）
 *
 * 原作来源：https://github.com/chenyuxiaojin/cyxj-shots (ccwindow / ClaudeCodeWindowScene)
 * 许可证：MIT License - Copyright (c) 2026 chenyuxiaojin (XCYJ 陈与小金)
 *
 * 保留「镜像窗六笔」设计语言：红绿灯无题顶栏 / ASCII 品牌块 / ❯ 逐字输入 / 方块光标 /
 * ⏺ 工具调用与 ⎿ 结果行 / 状态行进度 / ⏵⏵ 模式行 / 可选 Agent 面板，
 * 并适配 1080×1920 竖屏画幅安全区（x: 151–918，y: 112–1593）。
 */
import React from "react";
import { AbsoluteFill, Easing, interpolate, useCurrentFrame } from "remotion";

const CLAMP = {
  extrapolateLeft: "clamp" as const,
  extrapolateRight: "clamp" as const,
};

const EASE = Easing.out(Easing.cubic);

const PALETTES = {
  light: {
    bg: "#f4f0e8",
    bar: "#e6e1d7",
    fg: "#15171e",
    dim: "#6e7280",
    logo: "#d7875f",
    ok: "#2f9e44",
    cyan: "#0b7f8a",
    magenta: "#8f2a95",
    green: "#1f8f2a",
    yellow: "#b8860b",
    rule: "rgba(0,0,0,0.14)",
    border: "rgba(0,0,0,0.14)",
    highlight: "rgba(0,0,0,0.07)",
    brand: "#d97757",
    shadow: "0 20px 60px rgba(10, 4, 24, 0.35)",
  },
  dark: {
    bg: "#15171e",
    bar: "#1f222c",
    fg: "#edeae2",
    dim: "#8e93a4",
    logo: "#e08e67",
    ok: "#40c057",
    cyan: "#22b8cf",
    magenta: "#da77f2",
    green: "#51cf66",
    yellow: "#fcc419",
    rule: "rgba(255,255,255,0.14)",
    border: "rgba(255,255,255,0.16)",
    highlight: "rgba(255,255,255,0.08)",
    brand: "#e08e67",
    shadow: "0 20px 60px rgba(0, 0, 0, 0.55)",
  },
} as const;

const CC_FONT =
  "'JetBrains Mono','Noto Sans SC',ui-monospace,Menlo,Monaco,Consolas,monospace";
const CC_VERSION = "v2.1.259";

export type CcLine = {
  kind: "dot" | "tool" | "result" | "plain" | "dim";
  text: string;
};

export type CcAgentRow = {
  name: string;
  excerpt?: string;
  meta?: string;
};

export type ClaudeCodeWindowProps = {
  /** 窗体预设尺寸：standard=居中标准(768×760) / tall=加高(768×1080) / full=满安全区(768×1360) */
  size?: "standard" | "tall" | "full";
  /** 配色主题：light=奶油浅色(原版风格) / dark=深色终端 */
  theme?: "light" | "dark";
  /** 顶栏居中标题（留空则仅显示红黄绿灯） */
  windowTitle?: string;
  /** 是否显示顶部 ASCII 品牌块 */
  showHeader?: boolean;
  /** 品牌块第 2 行模型信息 */
  model?: string;
  /** 品牌块第 3 行工作目录 */
  cwd?: string;
  /** 用户输入（❯ 后逐字打出） */
  promptText?: string;
  /** 每几帧打一个字（越小越快） */
  typeCpf?: number;
  /** Claude 回应行，打完 prompt 后逐行落下 */
  lines?: CcLine[];
  /** 相邻回应行间隔（帧） */
  lineGap?: number;
  /** 状态行左侧短路径 */
  statusCwd?: string;
  /** 状态行分支名 */
  branch?: string;
  /** 状态行模型短名 */
  statusModel?: string;
  /** 状态行进度起止百分比 */
  percentFrom?: number;
  percentTo?: number;
  /** 模式行文字（空串 = 不显示模式行） */
  modeText?: string;
  /** 模式行尾巴（如 "← 2 agents"） */
  modeExtra?: string;
  /** Agent 面板行（空数组 = 不显示面板） */
  agents?: CcAgentRow[];
  /** 正文字号 */
  fontSize?: number;
};

const DEFAULT_LINES: CcLine[] = [
  { kind: "tool", text: "Read(public/captions.srt)" },
  { kind: "result", text: "Read 212 lines" },
  { kind: "dot", text: "归成 14 个语义段。每段一个画面意图，不切声音。" },
  { kind: "tool", text: "Write(storyboard-plan.json)" },
  { kind: "result", text: "Wrote 14 segments" },
  { kind: "dot", text: "计划写好了，开审片台可以逐段看。" },
];

/** 严格落在 1080×1920 画幅安全区（x: 151–918, y: 112–1593）内 */
const BOXES = {
  standard: { x: 156, y: 460, w: 768, h: 760 },
  tall: { x: 156, y: 240, w: 768, h: 1080 },
  full: { x: 156, y: 140, w: 768, h: 1360 },
} as const;

const WIN_PAD = 20;
const BAR_H = 34;

const blink = (f: number, period = 32): number =>
  f % period < period / 2 ? 0.9 : 0.15;

const typed = (text: string, frame: number, from: number, cpf = 2): string => {
  const chars = Array.from(text);
  if (chars.length === 0) return "";
  const n = Math.floor(
    interpolate(frame, [from, from + chars.length * cpf], [0, chars.length], {
      ...CLAMP,
      easing: Easing.linear,
    }),
  );
  return chars.slice(0, n).join("");
};

const emWidth = (s: string): number => {
  let w = 0;
  for (const ch of s) w += ch.charCodeAt(0) > 0x2e7f ? 1 : 0.6;
  return w;
};

const linesOf = (
  s: string,
  fontSize: number,
  innerW: number,
  indentEm = 0,
): number =>
  Math.max(1, Math.ceil(((emWidth(s) + indentEm) * fontSize) / innerW));

export const ClaudeCodeWindow: React.FC<ClaudeCodeWindowProps> = ({
  size = "standard",
  theme = "light",
  windowTitle = "",
  showHeader = true,
  model = "Opus 5 with xhigh effort · Claude Max",
  cwd = "~/项目/自动剪辑",
  promptText = "把这条口播的 SRT 归成语义段，每段配一个画面意图，写进 storyboard-plan.json。",
  typeCpf = 2,
  lines = DEFAULT_LINES,
  lineGap = 12,
  statusCwd = "自动剪辑",
  branch = "(main)",
  statusModel = "Opus 5",
  percentFrom = 8,
  percentTo = 14,
  modeText = "⏵⏵ auto mode on",
  modeExtra = "",
  agents = [],
  fontSize = 18,
}) => {
  const frame = useCurrentFrame();
  const palette = PALETTES[theme] ?? PALETTES.light;
  const box = BOXES[size] ?? BOXES.standard;

  // 窗体落定：6 帧内 0.96→1 + 淡入
  const settle = interpolate(frame, [0, 6], [0, 1], {
    ...CLAMP,
    easing: EASE,
  });

  // prompt 逐字：第 8 帧起；打完后 10 帧回应行开始逐行落下
  const typeFrom = 8;
  const typeEnd = typeFrom + Array.from(promptText).length * typeCpf;
  const linesFrom = typeEnd + 10;
  const lineAt = (i: number) => linesFrom + i * lineGap;

  const rise = (at: number): React.CSSProperties => ({
    opacity: interpolate(frame, [at, at + 6], [0, 1], {
      ...CLAMP,
      easing: EASE,
    }),
    transform: `translateY(${interpolate(frame, [at, at + 6], [8, 0], {
      ...CLAMP,
      easing: EASE,
    })}px)`,
  });

  const arrived = lines.filter((_, i) => frame >= lineAt(i)).length;
  const percent = Math.round(
    percentFrom +
      ((percentTo - percentFrom) * arrived) / Math.max(1, lines.length),
  );
  const filled = Math.max(0, Math.min(10, Math.round(percent / 10)));
  const progressBar = "█".repeat(filled) + "░".repeat(10 - filled);

  const lineH = fontSize * 1.45;
  const hasPanel = agents.length > 0;
  const hasMode = modeText !== "";
  const agentRows = hasPanel
    ? [
        { name: "main", excerpt: undefined, meta: undefined, lead: true },
        ...agents.map((a) => ({ ...a, lead: false })),
      ]
    : [];

  // 会话流上滚：可视流高 = 窗内容区 − 底部固定区
  const bottomH =
    lineH * (2 + (hasMode ? 1 : 0) + agentRows.length) + 8 + 26 + 16;
  const flowH = Math.max(120, box.h - BAR_H - WIN_PAD - bottomH);
  const innerW = box.w - WIN_PAD * 2 - 4;
  let contentH =
    (showHeader ? 3 * fontSize * 1.35 + lineH * 0.35 * 2 + 1 : 0) +
    linesOf(promptText, fontSize, innerW, 1.2) * lineH +
    lineH * 0.4;

  lines.forEach((l, i) => {
    const at = lineAt(i);
    if (frame < at) return;
    const prog = interpolate(frame, [at, at + 6], [0, 1], CLAMP);
    const indent =
      l.kind === "result"
        ? 2.6
        : l.kind === "plain" || l.kind === "dim"
          ? 0
          : 1.2;
    contentH += linesOf(l.text, fontSize, innerW, indent) * lineH * prog;
  });
  const flowScroll = Math.max(0, contentH - flowH);

  const cursor = (on: number) => (
    <span
      style={{
        display: "inline-block",
        width: 8,
        height: "1.05em",
        marginLeft: 3,
        borderRadius: 1.5,
        backgroundColor: palette.fg,
        translate: "0px 3px",
        opacity: on * blink(frame),
      }}
    />
  );

  const rule = (extraStyle?: React.CSSProperties) => (
    <div
      style={{
        height: 1,
        backgroundColor: palette.rule,
        margin: "6px 0",
        ...extraStyle,
      }}
    />
  );

  return (
    <AbsoluteFill style={{ backgroundColor: "transparent" }}>
      <div
        style={{
          position: "absolute",
          left: box.x,
          top: box.y,
          width: box.w,
          height: box.h,
          borderRadius: 14,
          backgroundColor: palette.bg,
          border: `1.5px solid ${palette.border}`,
          boxShadow: palette.shadow,
          opacity: settle,
          transform: `scale(${0.96 + 0.04 * settle})`,
          transformOrigin: "50% 50%",
          overflow: "hidden",
          fontFamily: CC_FONT,
          fontSize,
          color: palette.fg,
          letterSpacing: "0.02em",
          lineHeight: 1.45,
        }}
      >
        {/* 无题顶栏 + 红黄绿灯 */}
        <div
          style={{
            position: "relative",
            display: "flex",
            alignItems: "center",
            height: BAR_H,
            padding: "0 14px",
            backgroundColor: palette.bar,
          }}
        >
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            {["#ff5f57", "#febc2e", "#28c840"].map((c) => (
              <div
                key={c}
                style={{
                  width: 11,
                  height: 11,
                  borderRadius: 11,
                  backgroundColor: c,
                }}
              />
            ))}
          </div>
          {windowTitle !== "" ? (
            <span
              style={{
                position: "absolute",
                left: 0,
                right: 0,
                textAlign: "center",
                fontSize: Math.round(BAR_H * 0.42),
                color: palette.dim,
                letterSpacing: 3,
                pointerEvents: "none",
              }}
            >
              {windowTitle}
            </span>
          ) : null}
        </div>

        {/* 终端内容区 */}
        <div
          style={{
            position: "relative",
            width: "100%",
            height: box.h - BAR_H,
            padding: WIN_PAD,
            boxSizing: "border-box",
            overflow: "hidden",
          }}
        >
          {/* 可视会话流区 */}
          <div
            style={{
              position: "absolute",
              left: WIN_PAD,
              right: WIN_PAD,
              top: WIN_PAD,
              height: flowH,
              overflow: "hidden",
            }}
          >
            <div style={{ transform: `translateY(${-flowScroll}px)` }}>
              {showHeader ? (
                <>
                  <div style={{ whiteSpace: "pre", lineHeight: 1.35 }}>
                    <div>
                      <span style={{ color: palette.logo }}>
                        {" ▐▛███▛█ "}
                      </span>
                      {"  Claude Code "}
                      {CC_VERSION}
                    </div>
                    <div
                      style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      <span style={{ color: palette.logo }}>
                        {"▝▜██████▀"}
                      </span>
                      {"  "}
                      <span style={{ color: palette.dim }}>{model}</span>
                    </div>
                    <div
                      style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      <span style={{ color: palette.logo }}>
                        {"  ▝▝ ▝▝  "}
                      </span>
                      {"  "}
                      <span style={{ color: palette.dim }}>{cwd}</span>
                    </div>
                  </div>
                  {rule({ margin: `${lineH * 0.35}px 0` })}
                </>
              ) : null}

              {/* ❯ 用户 prompt 逐字 */}
              <div
                style={{
                  display: "flex",
                  whiteSpace: "pre-wrap",
                  overflowWrap: "anywhere",
                  color: palette.fg,
                  lineHeight: 1.45,
                }}
              >
                <span style={{ color: palette.fg, marginRight: 8 }}>❯</span>
                <span style={{ flex: 1 }}>
                  {typed(promptText, frame, typeFrom, typeCpf)}
                  {cursor(frame < typeEnd + 6 ? 1 : 0)}
                </span>
              </div>

              {/* 回应行 */}
              <div
                style={{
                  marginTop: lineH * 0.4,
                  whiteSpace: "pre-wrap",
                  overflowWrap: "anywhere",
                  lineHeight: 1.45,
                }}
              >
                {lines.map((l, i) => {
                  const at = lineAt(i);
                  if (frame < at) return null;
                  const st = rise(at);
                  if (l.kind === "result") {
                    return (
                      <div key={i} style={{ ...st, color: palette.dim }}>
                        {"  ⎿  "}
                        {l.text}
                      </div>
                    );
                  }
                  if (l.kind === "dim") {
                    return (
                      <div key={i} style={{ ...st, color: palette.dim }}>
                        {l.text}
                      </div>
                    );
                  }
                  if (l.kind === "plain") {
                    return (
                      <div key={i} style={{ ...st, color: palette.fg }}>
                        {l.text}
                      </div>
                    );
                  }
                  const paren = l.kind === "tool" ? l.text.indexOf("(") : -1;
                  return (
                    <div key={i} style={{ ...st, color: palette.fg }}>
                      <span style={{ color: palette.fg }}>⏺</span>{" "}
                      {paren > 0 ? (
                        <>
                          <b>{l.text.slice(0, paren)}</b>
                          {l.text.slice(paren)}
                        </>
                      ) : (
                        l.text
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 底部固定区：输入行 + 状态行 + 模式行 + Agent 面板 */}
          <div
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              bottom: 0,
              padding: `0 ${WIN_PAD}px 16px`,
              lineHeight: 1.45,
              backgroundColor: palette.bg,
            }}
          >
            {rule()}
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                padding: "4px 0",
              }}
            >
              <span style={{ color: palette.fg, marginRight: 8 }}>❯</span>
              {cursor(frame >= typeEnd + 6 ? 1 : 0)}
            </div>
            {rule()}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                color: palette.dim,
                whiteSpace: "pre",
                overflow: "hidden",
              }}
            >
              <span
                style={{
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {"  "}
                <span style={{ color: palette.cyan }}>{statusCwd}</span>
                {" · "}
                <span style={{ color: palette.magenta }}>{branch}</span>
                {" · "}
                {statusModel}
                {" · "}
                <span style={{ color: palette.green }}>
                  {`[${progressBar}] ${percent}%`}
                </span>
              </span>
              <span style={{ marginLeft: 8 }}>/rc</span>
            </div>
            {hasMode ? (
              <div
                style={{
                  whiteSpace: "pre",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                }}
              >
                {"  "}
                <span style={{ color: palette.yellow }}>{modeText}</span>
                <span style={{ color: palette.dim }}>
                  {` (shift+tab to cycle)${modeExtra ? ` · ${modeExtra}` : ""}`}
                </span>
              </div>
            ) : null}
            {hasPanel ? (
              <div style={{ whiteSpace: "pre" }}>
                {agentRows.map((r) => (
                  <div
                    key={r.name}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      color: r.lead ? palette.fg : palette.dim,
                      fontWeight: r.lead ? 700 : 400,
                      paddingLeft: 6,
                    }}
                  >
                    <span
                      style={{
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {"  "}
                      {r.lead ? "⏺" : "◯"} {r.name.padEnd(10)}
                      {r.excerpt ? `  ${r.excerpt}` : ""}
                    </span>
                    <span style={{ marginLeft: 8 }}>{r.meta ?? ""}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

export default ClaudeCodeWindow;
