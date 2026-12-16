import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, staticFile } from "remotion";

export type AspectRatioKey = "16:9" | "4:3" | "3:4" | "9:16";

export type ScreenCardPreset = {
  ratio: AspectRatioKey;
  id: string;
  label: string;
  /** 精确宽高比 width / height */
  aspect: number;
  /** 在 1080×1920 竖屏画布中的默认基准宽度 */
  baseWidth: number;
  /** 在 1080×1920 竖屏画布中的默认基准高度 */
  baseHeight: number;
  /** 对应常见录屏场景说明 */
  usage: string;
};

export const SCREEN_CARD_PRESETS: Record<AspectRatioKey, ScreenCardPreset> = {
  "16:9": {
    ratio: "16:9",
    id: "card-16-9",
    label: "16:9 横屏",
    aspect: 16 / 9,
    baseWidth: 960,
    baseHeight: 540,
    usage: "桌面全屏 / 宽屏软件录屏",
  },
  "4:3": {
    ratio: "4:3",
    id: "card-4-3",
    label: "4:3 横窗",
    aspect: 4 / 3,
    baseWidth: 960,
    baseHeight: 720,
    usage: "局部软件窗口 / 文稿编辑区",
  },
  "3:4": {
    ratio: "3:4",
    id: "card-3-4",
    label: "3:4 竖窗",
    aspect: 3 / 4,
    baseWidth: 810,
    baseHeight: 1080,
    usage: "竖版网页窗口 / 工具主界面",
  },
  "9:16": {
    ratio: "9:16",
    id: "card-9-16",
    label: "9:16 竖屏",
    aspect: 9 / 16,
    baseWidth: 720,
    baseHeight: 1280,
    usage: "手机竖屏 / 长页满屏录屏",
  },
};

export const SCREEN_CARD_LIST: ScreenCardPreset[] = [
  SCREEN_CARD_PRESETS["16:9"],
  SCREEN_CARD_PRESETS["4:3"],
  SCREEN_CARD_PRESETS["3:4"],
  SCREEN_CARD_PRESETS["9:16"],
];

export type ScreenCardMediaType = "placeholder" | "image" | "video";

export type ScreenCardProps = {
  /** 标准画幅比例 */
  ratio: AspectRatioKey;
  /** 指定渲染宽度（高度严格按 ratio 自动计算）；不传则使用该比例的基准宽高 */
  width?: number;
  /** 圆角半径，默认 20 */
  borderRadius?: number;
  /** 外边框颜色（用于动效模板叠加发光边等），默认高对比亮边 */
  borderColor?: string;
  /** 外边框宽度，默认 3 */
  borderWidth?: number;
  /** 阴影样式 */
  boxShadow?: string;
  /** 真实素材路径（相对于 public/） */
  mediaSrc?: string;
  /** 素材类型，默认 placeholder */
  mediaType?: ScreenCardMediaType;
  /** 视频起始帧偏移 */
  videoStartFrom?: number;
  /** 有真实素材时是否依然叠加参考网格与比例标注（便于对齐调试） */
  showGuideOverlay?: boolean;
  /** 样板卡底色主题：dark（默认，在紫底上边界最锐利）或 light */
  theme?: "dark" | "light";
  /** 附加外层 style（用于动效层施加 transform / filter 等） */
  style?: React.CSSProperties;
};

/** 根据比例和可选宽度，严格计算精确像素尺寸 */
export function getScreenCardSize(ratio: AspectRatioKey, width?: number) {
  const preset = SCREEN_CARD_PRESETS[ratio];
  if (!width) {
    return { width: preset.baseWidth, height: preset.baseHeight };
  }
  return {
    width,
    height: Math.round(width / preset.aspect),
  };
}

/** 带明显网格、四角标、方向条与比例标注的 2D 演示样板层 */
const CalibrationGuide: React.FC<{
  ratio: AspectRatioKey;
  width: number;
  height: number;
  transparentBg: boolean;
  theme: "dark" | "light";
}> = ({ ratio, width, height, transparentBg, theme }) => {
  const preset = SCREEN_CARD_PRESETS[ratio];
  const isDark = theme === "dark";

  const bg = transparentBg ? "transparent" : isDark ? "#131722" : "#F4F6FB";
  const gridMinor = isDark ? "rgba(148, 163, 184, 0.16)" : "rgba(30, 41, 59, 0.12)";
  const gridMajor = isDark ? "rgba(56, 189, 248, 0.38)" : "rgba(79, 70, 229, 0.28)";
  const accent = isDark ? "#38BDF8" : "#4F46E5";
  const textMain = isDark ? "#F8FAFC" : "#0F172A";
  const textSub = isDark ? "#94A3B8" : "#475569";
  const badgeBg = isDark ? "rgba(15, 23, 42, 0.86)" : "rgba(255, 255, 255, 0.88)";
  const topBarBg = isDark ? "rgba(56, 189, 248, 0.22)" : "rgba(79, 70, 229, 0.14)";

  const gridStep = 60;
  const cornerLen = 32;
  const cornerStroke = 5;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        backgroundColor: bg,
        backgroundImage: `
          linear-gradient(to right, ${gridMinor} 1px, transparent 1px),
          linear-gradient(to bottom, ${gridMinor} 1px, transparent 1px)
        `,
        backgroundSize: `${gridStep}px ${gridStep}px`,
        fontFamily: "ui-monospace, SFMono-Regular, Menlo, PingFang SC, sans-serif",
        overflow: "hidden",
      }}
    >
      {/* 三分参考线 + 中心十字线 */}
      <div
        style={{
          position: "absolute",
          left: "50%",
          top: 0,
          bottom: 0,
          width: 2,
          backgroundColor: gridMajor,
          transform: "translateX(-1px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: "50%",
          left: 0,
          right: 0,
          height: 2,
          backgroundColor: gridMajor,
          transform: "translateY(-1px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: "25%",
          top: 0,
          bottom: 0,
          width: 1,
          backgroundColor: gridMinor,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: "75%",
          top: 0,
          bottom: 0,
          width: 1,
          backgroundColor: gridMinor,
        }}
      />

      {/* 顶部方向参考条（一眼辨认上沿倾斜与透视方向） */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 44,
          backgroundColor: topBarBg,
          borderBottom: `2px solid ${accent}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "0 20px",
          fontSize: 20,
          fontWeight: 700,
          color: textMain,
          letterSpacing: 1,
        }}
      >
        <span>▲ TOP · {preset.ratio}</span>
        <span style={{ color: accent }}>
          {width} × {height}
        </span>
      </div>

      {/* 四角 L 型角标 + 方位文字（TL / TR / BL / BR） */}
      {(
        [
          { key: "TL", top: 56, left: 16, bt: true, bl: true },
          { key: "TR", top: 56, right: 16, bt: true, br: true },
          { key: "BL", bottom: 16, left: 16, bb: true, bl: true },
          { key: "BR", bottom: 16, right: 16, bb: true, br: true },
        ] as const
      ).map((c) => (
        <div
          key={c.key}
          style={{
            position: "absolute",
            top: "top" in c ? c.top : undefined,
            bottom: "bottom" in c ? c.bottom : undefined,
            left: "left" in c ? c.left : undefined,
            right: "right" in c ? c.right : undefined,
            width: cornerLen,
            height: cornerLen,
            borderTop: "bt" in c ? `${cornerStroke}px solid ${accent}` : undefined,
            borderBottom: "bb" in c ? `${cornerStroke}px solid ${accent}` : undefined,
            borderLeft: "bl" in c ? `${cornerStroke}px solid ${accent}` : undefined,
            borderRight: "br" in c ? `${cornerStroke}px solid ${accent}` : undefined,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 16,
            fontWeight: 700,
            color: accent,
          }}
        >
          {c.key}
        </div>
      ))}

      {/* 中心比例标注铭牌 */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            padding: "24px 40px",
            borderRadius: 20,
            backgroundColor: badgeBg,
            border: `2px solid ${accent}`,
            boxShadow: "0 12px 32px rgba(0, 0, 0, 0.35)",
            textAlign: "center",
          }}
        >
          <div
            style={{
              fontSize: 84,
              fontWeight: 800,
              lineHeight: 1,
              color: textMain,
              letterSpacing: 2,
            }}
          >
            {preset.ratio}
          </div>
          <div
            style={{
              marginTop: 10,
              fontSize: 22,
              fontWeight: 600,
              color: accent,
            }}
          >
            {width} × {height} px
          </div>
          <div
            style={{
              marginTop: 6,
              fontSize: 20,
              color: textSub,
            }}
          >
            {preset.usage}
          </div>
        </div>
      </div>
    </div>
  );
};

/** 标准 2D 平面录屏卡片：所有入场动效与伪 3D 变换的统一承载底座 */
export const ScreenCard: React.FC<ScreenCardProps> = ({
  ratio,
  width: customWidth,
  borderRadius = 20,
  borderColor = "#38BDF8",
  borderWidth = 4,
  boxShadow = "0 28px 70px rgba(10, 4, 24, 0.55)",
  mediaSrc,
  mediaType = "placeholder",
  videoStartFrom = 0,
  showGuideOverlay = false,
  theme = "dark",
  style,
}) => {
  const { width, height } = getScreenCardSize(ratio, customWidth);
  const hasRealMedia = Boolean(mediaSrc && mediaType !== "placeholder");

  return (
    <div
      style={{
        position: "relative",
        width,
        height,
        borderRadius,
        overflow: "hidden",
        border: borderWidth > 0 ? `${borderWidth}px solid ${borderColor}` : undefined,
        boxShadow,
        boxSizing: "border-box",
        ...style,
      }}
    >
      {hasRealMedia && mediaType === "video" && mediaSrc ? (
        <OffthreadVideo
          src={staticFile(mediaSrc)}
          startFrom={videoStartFrom}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : null}

      {hasRealMedia && mediaType === "image" && mediaSrc ? (
        <Img
          src={staticFile(mediaSrc)}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      ) : null}

      {(!hasRealMedia || showGuideOverlay) && (
        <CalibrationGuide
          ratio={ratio}
          width={width}
          height={height}
          transparentBg={hasRealMedia}
          theme={theme}
        />
      )}
    </div>
  );
};

export type ScreenCardPreviewProps = {
  ratio: AspectRatioKey;
  theme?: "dark" | "light";
};

/** 在紫色底板上居中展示单个标准 2D 画幅卡片（用于 Studio / Market 基准核对） */
export const ScreenCardPreview: React.FC<ScreenCardPreviewProps> = ({
  ratio,
  theme = "dark",
}) => {
  return (
    <AbsoluteFill>
      <Img
        src={staticFile("common/背景图片.jpg")}
        style={{ width: "100%", height: "100%", objectFit: "cover" }}
      />
      <AbsoluteFill
        style={{
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <ScreenCard ratio={ratio} theme={theme} />
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
