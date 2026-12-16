import React from "react";
import type { MediaSourceKind } from "./types";

const FONT_SANS =
  '"PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", system-ui, sans-serif';
const FONT_MONO = 'ui-monospace, "SF Mono", Menlo, monospace';

/** 界面 A：工具主控台（冷青深蓝高对比界面，带焦点按钮与坐标标记） */
const MockScreenUiA: React.FC = () => (
  <div
    style={{
      width: "100%",
      height: "100%",
      background:
        "radial-gradient(circle at 22% 16%, #1c3158 0%, #0d1629 52%, #070c17 100%)",
      color: "#eef5ff",
      fontFamily: FONT_SANS,
      position: "relative",
      overflow: "hidden",
      display: "flex",
      flexDirection: "column",
      padding: 36,
      gap: 24,
      boxSizing: "border-box",
    }}
  >
    {/* 底层细网格帮助观察 3D 透视畸变 */}
    <div
      style={{
        position: "absolute",
        inset: 0,
        backgroundImage:
          "linear-gradient(rgba(110, 178, 255, 0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(110, 178, 255, 0.08) 1px, transparent 1px)",
        backgroundSize: "64px 64px",
        pointerEvents: "none",
      }}
    />

    {/* 顶部 macOS 窗口栏 */}
    <div
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "16px 22px",
        borderRadius: 16,
        background: "rgba(18, 30, 54, 0.9)",
        border: "1px solid rgba(118, 186, 255, 0.24)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ width: 14, height: 14, borderRadius: 99, background: "#ff5f57" }} />
        <span style={{ width: 14, height: 14, borderRadius: 99, background: "#febc2e" }} />
        <span style={{ width: 14, height: 14, borderRadius: 99, background: "#28c840" }} />
        <span
          style={{
            marginLeft: 14,
            fontFamily: FONT_MONO,
            fontSize: 20,
            color: "#8ab8f5",
            fontWeight: 600,
          }}
        >
          workspace://studio-control
        </span>
      </div>
      <div
        style={{
          padding: "6px 16px",
          borderRadius: 99,
          background: "rgba(56, 189, 248, 0.18)",
          border: "1.5px solid #38bdf8",
          color: "#7dd3fc",
          fontFamily: FONT_MONO,
          fontSize: 20,
          fontWeight: 700,
          letterSpacing: "0.08em",
        }}
      >
        SHOT A · 主控台
      </div>
    </div>

    {/* 英雄主卡片 + 焦点目标按钮 */}
    <div
      style={{
        position: "relative",
        borderRadius: 22,
        padding: 34,
        background:
          "linear-gradient(135deg, rgba(24, 48, 86, 0.94), rgba(14, 24, 46, 0.95))",
        border: "1.5px solid rgba(56, 189, 248, 0.35)",
        display: "flex",
        flexDirection: "column",
        gap: 20,
      }}
    >
      <div
        style={{
          fontSize: 22,
          color: "#38bdf8",
          fontWeight: 700,
          letterSpacing: "0.06em",
        }}
      >
        AI 实时任务流水线 · 视图 A
      </div>
      <div style={{ fontSize: 50, fontWeight: 800, lineHeight: 1.15 }}>
        一键拆解任意网页结构
      </div>
      <div style={{ fontSize: 26, color: "#a5c0e4", lineHeight: 1.45 }}>
        支持 3D 透视推近测试：文字边缘锐度、聚焦按钮落位与运动切镜顺滑度一目了然。
      </div>

      {/* 高亮主操作区（位于画面中上部偏左，方便测试 focus 推近） */}
      <div style={{ display: "flex", gap: 18, marginTop: 8, alignItems: "center" }}>
        <div
          style={{
            padding: "20px 34px",
            borderRadius: 14,
            background: "linear-gradient(135deg, #0ea5e9, #2563eb)",
            color: "#ffffff",
            fontSize: 28,
            fontWeight: 800,
            boxShadow: "0 12px 28px rgba(14, 165, 233, 0.38)",
            border: "2px solid rgba(255,255,255,0.3)",
          }}
        >
          ⚡ 立即运行分析
        </div>
        <div
          style={{
            padding: "20px 28px",
            borderRadius: 14,
            background: "rgba(255,255,255,0.06)",
            border: "1.5px solid rgba(148, 197, 255, 0.25)",
            color: "#cbdcf5",
            fontSize: 24,
            fontWeight: 600,
          }}
        >
          导入配置 JSON
        </div>
      </div>
    </div>

    {/* 指标网格 */}
    <div style={{ position: "relative", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
      {[
        { label: "实时帧率", value: "30.0 FPS", sub: "1080×1920 竖屏基准", accent: "#38bdf8" },
        { label: "解析耗时", value: "0.42 s", sub: "零延迟本地渲染", accent: "#69f0ae" },
        { label: "节点覆盖", value: "128 项", sub: "自动识别核心控件", accent: "#a78bfa" },
        { label: "清晰度评分", value: "98.6 %", sub: "高倍推近边缘锐利", accent: "#fbbf24" },
      ].map((m) => (
        <div
          key={m.label}
          style={{
            borderRadius: 18,
            padding: 24,
            background: "rgba(15, 26, 48, 0.88)",
            border: "1px solid rgba(118, 186, 255, 0.18)",
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          <div style={{ fontSize: 21, color: "#8ba6cc" }}>{m.label}</div>
          <div style={{ fontSize: 42, fontWeight: 800, fontFamily: FONT_MONO, color: m.accent }}>
            {m.value}
          </div>
          <div style={{ fontSize: 20, color: "#6d89b3" }}>{m.sub}</div>
        </div>
      ))}
    </div>

    {/* 底部功能列表 */}
    <div
      style={{
        position: "relative",
        flex: 1,
        borderRadius: 18,
        padding: 24,
        background: "rgba(12, 21, 40, 0.86)",
        border: "1px solid rgba(118, 186, 255, 0.18)",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <div style={{ fontSize: 22, fontWeight: 700, color: "#93c5fd" }}>
        核心模块清单（可做扫视焦点测试）
      </div>
      {[
        ["01", "多节点 3D 关键帧姿态插值", "READY"],
        ["02", "速度波峰对齐自动切镜", "ACTIVE"],
        ["03", "方向快门动态模糊合成", "180°"],
        ["04", "Agent 通讯协议一键导出", "JSON"],
      ].map(([idx, title, badge]) => (
        <div
          key={idx}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "14px 18px",
            borderRadius: 12,
            background: "rgba(30, 50, 86, 0.55)",
            border: "1px solid rgba(96, 165, 250, 0.18)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <span style={{ fontFamily: FONT_MONO, fontSize: 22, color: "#38bdf8", fontWeight: 700 }}>
              {idx}
            </span>
            <span style={{ fontSize: 25, fontWeight: 600 }}>{title}</span>
          </div>
          <span
            style={{
              fontFamily: FONT_MONO,
              fontSize: 18,
              padding: "4px 12px",
              borderRadius: 8,
              background: "rgba(56, 189, 248, 0.16)",
              color: "#7dd3fc",
            }}
          >
            {badge}
          </span>
        </div>
      ))}
    </div>
  </div>
);

/** 界面 B：详情结果页（暖琥珀 + 紫金高对比界面，与画面 A 视觉区分强烈） */
const MockScreenUiB: React.FC = () => (
  <div
    style={{
      width: "100%",
      height: "100%",
      background:
        "radial-gradient(circle at 78% 18%, #47253e 0%, #211229 52%, #110916 100%)",
      color: "#fff4eb",
      fontFamily: FONT_SANS,
      position: "relative",
      overflow: "hidden",
      display: "flex",
      flexDirection: "column",
      padding: 36,
      gap: 24,
      boxSizing: "border-box",
    }}
  >
    <div
      style={{
        position: "absolute",
        inset: 0,
        backgroundImage:
          "linear-gradient(rgba(255, 179, 102, 0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 179, 102, 0.08) 1px, transparent 1px)",
        backgroundSize: "64px 64px",
        pointerEvents: "none",
      }}
    />

    {/* 顶栏 */}
    <div
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "16px 22px",
        borderRadius: 16,
        background: "rgba(44, 22, 46, 0.9)",
        border: "1px solid rgba(251, 146, 60, 0.3)",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            background: "linear-gradient(135deg, #f59e0b, #ec4899)",
            display: "grid",
            placeItems: "center",
            fontWeight: 900,
            fontSize: 22,
          }}
        >
          B
        </div>
        <span style={{ fontFamily: FONT_MONO, fontSize: 20, color: "#fdba74", fontWeight: 600 }}>
          result://cut-target-view
        </span>
      </div>
      <div
        style={{
          padding: "6px 16px",
          borderRadius: 99,
          background: "rgba(251, 146, 60, 0.2)",
          border: "1.5px solid #fb923c",
          color: "#fed7aa",
          fontFamily: FONT_MONO,
          fontSize: 20,
          fontWeight: 700,
          letterSpacing: "0.08em",
        }}
      >
        SHOT B · 结果详情
      </div>
    </div>

    {/* 搜索输入与命中条 */}
    <div
      style={{
        position: "relative",
        borderRadius: 16,
        padding: "20px 26px",
        background: "rgba(31, 16, 38, 0.92)",
        border: "2px solid rgba(251, 191, 36, 0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <div style={{ fontSize: 28, fontWeight: 700, color: "#fef3c7" }}>
        🔍 检索目标：3D 运镜波峰顺势切镜
      </div>
      <span
        style={{
          padding: "8px 18px",
          borderRadius: 10,
          background: "#f59e0b",
          color: "#1b0b12",
          fontSize: 22,
          fontWeight: 800,
        }}
      >
        已命中
      </span>
    </div>

    {/* 大对比结果主面板 */}
    <div
      style={{
        position: "relative",
        borderRadius: 22,
        padding: 34,
        background:
          "linear-gradient(135deg, rgba(64, 28, 58, 0.95), rgba(33, 14, 38, 0.96))",
        border: "1.5px solid rgba(244, 114, 182, 0.36)",
        display: "flex",
        flexDirection: "column",
        gap: 20,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ fontSize: 22, color: "#f472b6", fontWeight: 700 }}>
          切镜落位特写区 · 视图 B
        </span>
        <span
          style={{
            fontFamily: FONT_MONO,
            fontSize: 20,
            color: "#69f0ae",
            background: "rgba(105, 240, 174, 0.14)",
            padding: "4px 12px",
            borderRadius: 8,
          }}
        >
          ✓ 0 闪烁衔接
        </span>
      </div>
      <div style={{ fontSize: 48, fontWeight: 800, lineHeight: 1.15 }}>
        在速度波峰顺势换画面
      </div>
      <div style={{ fontSize: 26, color: "#e8c8d8", lineHeight: 1.45 }}>
        用强对比暖色调界面验证：运动途中切换 A→B 是否干脆利落、焦点是否丝滑接住视线。
      </div>

      {/* 视觉进度条组 */}
      <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 8 }}>
        {[
          { name: "推拉惯性延续", pct: "96%", color: "#fb923c" },
          { name: "视角倾角连续性", pct: "100%", color: "#f472b6" },
          { name: "焦点重心命中率", pct: "94%", color: "#69f0ae" },
        ].map((bar) => (
          <div key={bar.name} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 22 }}>
              <span style={{ color: "#f3d9e6" }}>{bar.name}</span>
              <span style={{ fontFamily: FONT_MONO, fontWeight: 700, color: bar.color }}>
                {bar.pct}
              </span>
            </div>
            <div
              style={{
                height: 14,
                borderRadius: 99,
                background: "rgba(255,255,255,0.1)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: bar.pct,
                  height: "100%",
                  borderRadius: 99,
                  background: bar.color,
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </div>

    {/* 底部三卡片 */}
    <div style={{ position: "relative", flex: 1, display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 18 }}>
      {[
        { tag: "方式 1", title: "单窗顺势换源", desc: "同轨迹无停顿换源", color: "#fb923c" },
        { tag: "方式 2", title: "双窗同向接力", desc: "AE 甩切空间滑移", color: "#f472b6" },
        { tag: "方式 3", title: "运动短叠化", desc: "4-8 帧柔顺改姿态", color: "#c084fc" },
      ].map((card) => (
        <div
          key={card.tag}
          style={{
            borderRadius: 18,
            padding: 22,
            background: "rgba(35, 16, 42, 0.9)",
            border: `1.5px solid ${card.color}55`,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          <span
            style={{
              alignSelf: "flex-start",
              fontFamily: FONT_MONO,
              fontSize: 18,
              color: card.color,
              fontWeight: 700,
            }}
          >
            {card.tag}
          </span>
          <div>
            <div style={{ fontSize: 28, fontWeight: 800, marginBottom: 8 }}>{card.title}</div>
            <div style={{ fontSize: 20, color: "#c9acc0", lineHeight: 1.4 }}>{card.desc}</div>
          </div>
        </div>
      ))}
    </div>
  </div>
);

/** 精密标尺校准板：直观检验 perspective 焦距畸变、焦平面与坐标 */
const MockScreenGrid: React.FC = () => (
  <div
    style={{
      width: "100%",
      height: "100%",
      background: "#0d1118",
      color: "#e2e8f0",
      fontFamily: FONT_MONO,
      position: "relative",
      overflow: "hidden",
    }}
  >
    <svg width="100%" height="100%" viewBox="0 0 1040 1361" preserveAspectRatio="none">
      {/* 10x10 归一化网格 */}
      {Array.from({ length: 11 }).map((_, i) => {
        const x = (i / 10) * 1040;
        const y = (i / 10) * 1361;
        const major = i === 5 || i === 0 || i === 10;
        return (
          <React.Fragment key={i}>
            <line
              x1={x}
              y1={0}
              x2={x}
              y2={1361}
              stroke={major ? "#38bdf8" : "rgba(148,163,184,0.28)"}
              strokeWidth={major ? 2.5 : 1.2}
            />
            <line
              x1={0}
              y1={y}
              x2={1040}
              y2={y}
              stroke={major ? "#38bdf8" : "rgba(148,163,184,0.28)"}
              strokeWidth={major ? 2.5 : 1.2}
            />
          </React.Fragment>
        );
      })}
      {/* 对角线与同心圆 */}
      <line x1={0} y1={0} x2={1040} y2={1361} stroke="rgba(251,146,60,0.35)" strokeWidth={2} strokeDasharray="12 10" />
      <line x1={1040} y1={0} x2={0} y2={1361} stroke="rgba(251,146,60,0.35)" strokeWidth={2} strokeDasharray="12 10" />
      <circle cx={520} cy={680.5} r={160} fill="none" stroke="#69f0ae" strokeWidth={3} />
      <circle cx={520} cy={680.5} r={320} fill="none" stroke="rgba(105,240,174,0.45)" strokeWidth={2} strokeDasharray="10 8" />
      <circle cx={520} cy={680.5} r={10} fill="#69f0ae" />
      {/* 坐标刻度标签 */}
      {[0.2, 0.4, 0.5, 0.6, 0.8].map((v) => (
        <React.Fragment key={v}>
          <text x={v * 1040 + 8} y={34} fill="#7dd3fc" fontSize={22} fontWeight={700}>
            fx={v.toFixed(1)}
          </text>
          <text x={14} y={v * 1361 - 10} fill="#fdba74" fontSize={22} fontWeight={700}>
            fy={v.toFixed(1)}
          </text>
        </React.Fragment>
      ))}
      <rect x={240} y={590} width={560} height={180} rx={16} fill="rgba(13,17,24,0.88)" stroke="#69f0ae" strokeWidth={2} />
      <text x={520} y={664} textAnchor="middle" fill="#69f0ae" fontSize={36} fontWeight={800}>
        3D PERSPECTIVE GRID
      </text>
      <text x={520} y={718} textAnchor="middle" fill="#cbd5e1" fontSize={24}>
        中心焦点 (0.50, 0.50) · 透视畸变校验板
      </text>
    </svg>
  </div>
);

/** 终端 / 代码演示窗：检验高倍特写文字锐度 */
const MockScreenTerminal: React.FC = () => (
  <div
    style={{
      width: "100%",
      height: "100%",
      background: "#0a0c12",
      color: "#d4d8e8",
      fontFamily: FONT_MONO,
      padding: 36,
      boxSizing: "border-box",
      display: "flex",
      flexDirection: "column",
      gap: 20,
    }}
  >
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        paddingBottom: 18,
        borderBottom: "1px solid #242938",
      }}
    >
      <span style={{ fontSize: 22, color: "#a78bfa", fontWeight: 700 }}>
        ~/camera-workbench $ npm run camera
      </span>
      <span style={{ fontSize: 18, color: "#69f0ae" }}>● LIVE 30fps</span>
    </div>
    <pre
      style={{
        margin: 0,
        fontSize: 23,
        lineHeight: 1.65,
        whiteSpace: "pre-wrap",
        color: "#cbd5e1",
        flex: 1,
      }}
    >
      <span style={{ color: "#64748b" }}>{"// CameraPresetProtocol (camera-workbench/v1)\n"}</span>
      <span style={{ color: "#c084fc" }}>{"export const "}</span>
      <span style={{ color: "#38bdf8" }}>{"cutOnMotionSpec"}</span>
      {" = {\n"}
      {"  perspective: "}
      <span style={{ color: "#fbbf24" }}>1150</span>
      {",\n"}
      {"  origin: ["}
      <span style={{ color: "#69f0ae" }}>540</span>
      {", "}
      <span style={{ color: "#69f0ae" }}>840</span>
      {"],  "}
      <span style={{ color: "#64748b" }}>{"// 绿色视觉重心锚点\n"}</span>
      {"  cut: {\n"}
      {"    mode: "}
      <span style={{ color: "#fb923c" }}>{'"motion-swap"'}</span>
      {",\n"}
      {"    cutAtFrame: "}
      <span style={{ color: "#fbbf24" }}>24</span>
      {",\n"}
      {"    relayOffsetX: "}
      <span style={{ color: "#fbbf24" }}>-0.08</span>
      {",\n"}
      {"  },\n"}
      {"  motionBlur: {\n"}
      {"    mode: "}
      <span style={{ color: "#fb923c" }}>{'"velocity"'}</span>
      {",\n"}
      {"    shutterAngle: "}
      <span style={{ color: "#fbbf24" }}>180</span>
      {",\n"}
      {"  },\n"}
      {"};\n\n"}
      <span style={{ color: "#69f0ae" }}>{"✓ Keyframes validated (K0 → K1 → K2)\n"}</span>
      <span style={{ color: "#69f0ae" }}>{"✓ Cut aligned to velocity peak (98.4%)\n"}</span>
      <span style={{ color: "#38bdf8" }}>{"→ Ready for Agent consumption\n"}</span>
    </pre>
  </div>
);

const CELLS: { pos: string; coord: string; isCenter?: boolean }[] = [
  { pos: "左上", coord: "-X , -Y" },
  { pos: "中上", coord: "0 , -Y" },
  { pos: "右上", coord: "+X , -Y" },
  { pos: "左中", coord: "-X , 0" },
  { pos: "正中", coord: "0 , 0", isCenter: true },
  { pos: "右中", coord: "+X , 0" },
  { pos: "左下", coord: "-X , +Y" },
  { pos: "中下", coord: "0 , +Y" },
  { pos: "右下", coord: "+X , +Y" },
];

const PlaceholderBoard: React.FC<{
  slot: "A" | "B";
  title: string;
  bgStart: string;
  bgEnd: string;
  accent: string;
  border: string;
  subText: string;
}> = ({ slot, title, bgStart, bgEnd, accent, border, subText }) => (
  <div
    style={{
      width: "100%",
      height: "100%",
      background: `linear-gradient(160deg, ${bgStart} 0%, ${bgEnd} 100%)`,
      color: "#f4f6fb",
      fontFamily: FONT_SANS,
      position: "relative",
      padding: 36,
      boxSizing: "border-box",
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between",
      overflow: "hidden",
    }}
  >
    {/* 外框刻度边线 */}
    <div
      style={{
        position: "absolute",
        inset: 20,
        border: `2px solid ${border}`,
        borderRadius: 18,
        pointerEvents: "none",
      }}
    />

    {/* 顶栏标识 */}
    <div
      style={{
        position: "relative",
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "8px 14px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 44,
            height: 44,
            borderRadius: 10,
            background: accent,
            color: "#090b10",
            fontFamily: FONT_MONO,
            fontSize: 26,
            fontWeight: 800,
          }}
        >
          {slot}
        </span>
        <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: "0.02em" }}>
          {title}
        </span>
      </div>
      <span
        style={{
          fontFamily: FONT_MONO,
          fontSize: 20,
          color: subText,
          fontWeight: 600,
        }}
      >
        1040 × 1361
      </span>
    </div>

    {/* 3×3 九宫格方位标尺 */}
    <div
      style={{
        position: "relative",
        flex: 1,
        margin: "18px 8px",
        display: "grid",
        gridTemplateColumns: "repeat(3, 1fr)",
        gridTemplateRows: "repeat(3, 1fr)",
        gap: 14,
      }}
    >
      {CELLS.map((cell) => (
        <div
          key={cell.pos}
          style={{
            borderRadius: 16,
            border: cell.isCenter ? `3px solid ${accent}` : `1.5px dashed ${border}`,
            background: cell.isCenter ? "rgba(255, 255, 255, 0.06)" : "rgba(255, 255, 255, 0.02)",
            padding: 22,
            display: "flex",
            flexDirection: "column",
            alignItems: cell.isCenter ? "center" : "flex-start",
            justifyContent: cell.isCenter ? "center" : "space-between",
            position: "relative",
          }}
        >
          {cell.isCenter ? (
            <>
              <div
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: 120,
                  fontWeight: 800,
                  lineHeight: 1,
                  color: accent,
                }}
              >
                {slot}
              </div>
              <div
                style={{
                  marginTop: 12,
                  fontSize: 26,
                  fontWeight: 700,
                  color: "#ffffff",
                }}
              >
                中心锚点 (0, 0)
              </div>
            </>
          ) : (
            <>
              <span style={{ fontSize: 28, fontWeight: 700, color: "#eef2ff" }}>
                {cell.pos}
              </span>
              <span
                style={{
                  fontFamily: FONT_MONO,
                  fontSize: 20,
                  color: subText,
                  fontWeight: 600,
                }}
              >
                {cell.coord}
              </span>
            </>
          )}
        </div>
      ))}
    </div>

    {/* 底栏提示 */}
    <div
      style={{
        position: "relative",
        display: "flex",
        justifyContent: "space-between",
        padding: "4px 14px",
        fontFamily: FONT_MONO,
        fontSize: 19,
        color: subText,
      }}
    >
      <span>PLACEHOLDER {slot}</span>
      <span>后期由 Agent 替换为当期实录画面</span>
    </div>
  </div>
);

export const BuiltinMockScreen: React.FC<{ kind: MediaSourceKind }> = ({ kind }) => {
  switch (kind) {
    case "builtin-placeholder-a":
      return (
        <PlaceholderBoard
          slot="A"
          title="占位画面 A"
          bgStart="#162544"
          bgEnd="#0b1324"
          accent="#60a5fa"
          border="rgba(147, 197, 253, 0.34)"
          subText="#93c5fd"
        />
      );
    case "builtin-placeholder-b":
      return (
        <PlaceholderBoard
          slot="B"
          title="占位画面 B"
          bgStart="#3b210c"
          bgEnd="#1c1006"
          accent="#fbbf24"
          border="rgba(252, 211, 77, 0.36)"
          subText="#fcd34d"
        />
      );
    case "builtin-ui-a":
      return <MockScreenUiA />;
    case "builtin-ui-b":
      return <MockScreenUiB />;
    case "builtin-grid":
      return <MockScreenGrid />;
    case "builtin-terminal":
      return <MockScreenTerminal />;
    default:
      return (
        <PlaceholderBoard
          slot="A"
          title="占位画面 A"
          bgStart="#162544"
          bgEnd="#0b1324"
          accent="#60a5fa"
          border="rgba(147, 197, 253, 0.34)"
          subText="#93c5fd"
        />
      );
  }
};
