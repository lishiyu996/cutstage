import React from "react";
import { interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { SUBTITLE_YOUTH_FONT } from "../subtitle-bar-green";

export type SkewRibbonVariant = "top-left-fold" | "bottom-right-tail";
export type SkewRibbonColor = "green" | "yellow";

export type SkewRibbonTagProps = {
  text: string;
  /** 两种几何样式：top-left-fold（左下折角阴影）或 bottom-right-tail（右下垂尾尖角） */
  variant?: SkewRibbonVariant;
  /** 两种配色：green（荧光绿）或 yellow（明黄） */
  color?: SkewRibbonColor;
  /** 中心横坐标（相对 1080 画布），默认 540 */
  x?: number;
  /** 中心纵坐标（相对 1920 画布），默认 840 */
  y?: number;
  /** 字号（px），默认 84 */
  fontSize?: number;
  /** 整体缩放，默认 1 */
  scale?: number;
  /** 弹入起始帧（相对当前 Sequence），默认 0 */
  enterFrom?: number;
  /** 退场起始帧（相对当前 Sequence）；传 null 不退场 */
  exitFrom?: number | null;
};

const PALETTE: Record<SkewRibbonColor, { fill: string; ink: string; border: string }> = {
  green: { fill: "#08E628", ink: "#141214", border: "#141214" },
  yellow: { fill: "#FFEC00", ink: "#141214", border: "#141214" },
};

const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

/**
 * 斜切缎带字体条（源自「黑色星期五 / 超市也疯狂」双层参考拆分）：
 * - 去掉顶部黑条，拆成 2 种独立几何格式（top-left-fold / bottom-right-tail），
 *   每种格式均自带完整闭合粗黑外框，并支持 green / yellow 两种高对比配色。
 */
export const SkewRibbonTag: React.FC<SkewRibbonTagProps> = ({
  text,
  variant = "top-left-fold",
  color = "green",
  x = 540,
  y = 840,
  fontSize = 84,
  scale = 1,
  enterFrom = 0,
  exitFrom = null,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (frame < enterFrom) return null;

  const enterS = spring({
    frame: frame - enterFrom,
    fps,
    config: { damping: 12, stiffness: 240, mass: 0.85 },
  });

  const exitProgress =
    exitFrom !== null && frame >= exitFrom
      ? interpolate(frame, [exitFrom, exitFrom + 7], [0, 1], CLAMP)
      : 0;
  if (exitProgress >= 1) return null;

  const { fill, ink, border } = PALETTE[color];

  // 按字数自适应宽度（英文/数字按 0.62 计），保证粗黑框紧贴且不超安全区
  const charUnits = [...text].reduce((sum, ch) => sum + (/[\x00-\x7f]/.test(ch) ? 0.62 : 1), 0);
  const padX = Math.round(fontSize * 0.72);
  const boxW = Math.min(730, Math.max(Math.round(fontSize * 2.4), Math.round(charUnits * fontSize * 1.04 + padX * 2)));
  const boxH = Math.round(fontSize * 1.48);

  const skew = Math.round(boxH * 0.16); // 左右竖边轻微斜切，还原参考图动感
  const tilt = Math.round(boxW * 0.095); // 右端抬高倾角
  const stroke = Math.max(8, Math.round(fontSize * 0.11));
  const foldDepth = Math.round(boxH * 0.24);
  const tailDrop = Math.round(boxH * 0.34);
  const tailWidth = Math.round(boxW * 0.22);

  // SVG 坐标系：留出足够外边距避免粗黑描边与折角被裁
  const pad = stroke + 16;
  const svgW = boxW + skew + pad * 2;
  const svgH = boxH + tilt + Math.max(foldDepth, tailDrop) + pad * 2;

  // 主平行四边形 4 个顶点（左低右高，带轻微向右斜切）
  const tl = { x: pad + skew, y: pad + tilt };
  const tr = { x: pad + skew + boxW, y: pad };
  const br = { x: pad + boxW, y: pad + boxH };
  const bl = { x: pad, y: pad + tilt + boxH };

  const mainPoints = `${tl.x},${tl.y} ${tr.x},${tr.y} ${br.x},${br.y} ${bl.x},${bl.y}`;

  // 黑色立体折角 / 垂尾多边形
  const accentPolygon =
    variant === "top-left-fold"
      ? // 左下角向内折出的立体黑三角阴影
        `${bl.x},${bl.y} ${bl.x + Math.round(boxW * 0.24)},${bl.y - Math.round(tilt * 0.24)} ${bl.x + Math.round(boxW * 0.18)},${bl.y + foldDepth}`
      : // 右下角向下垂出的锐利黑三角折尾
        `${br.x},${br.y} ${br.x - tailWidth},${br.y + Math.round(tilt * (tailWidth / boxW))} ${br.x - Math.round(tailWidth * 1.12)},${br.y + tailDrop}`;

  const curScale = enterS * scale * (1 - exitProgress * 0.12);
  const opacity = interpolate(enterS, [0, 0.35], [0, 1], CLAMP) * (1 - exitProgress);
  const slideY = interpolate(enterS, [0, 1], [36, 0], CLAMP) - exitProgress * 36;

  // 文字中心落在平行四边形几何中心
  const centerX = (tl.x + tr.x + br.x + bl.x) / 4;
  const centerY = (tl.y + tr.y + br.y + bl.y) / 4;
  const angleDeg = -Math.atan2(tilt, boxW) * (180 / Math.PI);

  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: svgW,
        height: svgH,
        transform: `translate(-50%, -50%) translateY(${slideY.toFixed(1)}px) scale(${curScale.toFixed(4)})`,
        opacity,
        pointerEvents: "none",
      }}
    >
      <svg
        width={svgW}
        height={svgH}
        viewBox={`0 0 ${svgW} ${svgH}`}
        style={{ overflow: "visible", filter: "drop-shadow(0 14px 28px rgba(0, 0, 0, 0.48))" }}
      >
        {/* 黑色折角 / 垂尾（置于底层） */}
        <polygon points={accentPolygon} fill={border} stroke={border} strokeWidth={stroke * 0.55} strokeLinejoin="miter" />
        {/* 彩色斜切横幅 + 完整闭合粗黑外框 */}
        <polygon
          points={mainPoints}
          fill={fill}
          stroke={border}
          strokeWidth={stroke}
          strokeLinejoin="miter"
        />
      </svg>

      {/* 斜体粗黑文字，随横幅倾角对齐 */}
      <div
        style={{
          position: "absolute",
          left: centerX,
          top: centerY,
          transform: `translate(-50%, -50%) rotate(${angleDeg.toFixed(2)}deg) skewX(-10deg)`,
          fontFamily: SUBTITLE_YOUTH_FONT,
          fontSize,
          lineHeight: 1,
          color: ink,
          whiteSpace: "nowrap",
          letterSpacing: Math.round(fontSize * 0.04),
          userSelect: "none",
        }}
      >
        {text}
      </div>
    </div>
  );
};
