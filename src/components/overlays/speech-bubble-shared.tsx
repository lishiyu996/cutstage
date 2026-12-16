import { useId } from "react";
import { loadFont } from "@remotion/fonts";
import { AbsoluteFill, staticFile, useCurrentFrame } from "remotion";
import { overlayValue } from "./shared";

export const BUBBLE_FONT_FAMILY = "AlibabaPuHuiTiBlack";

loadFont({
  family: BUBBLE_FONT_FAMILY,
  url: staticFile("common/fonts/AlibabaPuHuiTi-3-115-Black.ttf"),
});

export type SpeechBubbleProps = {
  text?: string;
  /** 气泡主体左上角 X（1080×1920 坐标系） */
  x?: number;
  /** 气泡主体左上角 Y（1080×1920 坐标系） */
  y?: number;
  /** 气泡主体宽度（不传时按字数自动计算） */
  width?: number;
  /** 气泡主体高度（不含尖角尾巴） */
  height?: number;
  /** 圆角半径 */
  borderRadius?: number;
  /** 字号 */
  fontSize?: number;
  /** 气泡填充色 */
  bgColor?: string;
  /** 文字颜色 */
  textColor?: string;
  /** 弹入起始帧 */
  enterFrom?: number;
  /** 向上垂直模糊退场起始帧；设为 null 则一直停留不退场 */
  exitFrom?: number | null;
  /** 整体缩放倍率 */
  scale?: number;
};

type BubbleConfig = {
  tailSide: "right" | "left";
  defaultText: string;
  defaultX: number;
  defaultY: number;
  defaultHeight: number;
  defaultRadius: number;
  defaultFontSize: number;
  defaultPaddingX: number;
  defaultBgColor: string;
  defaultTextColor: string;
  shadowColor: string;
  enterFrames: number[];
  enterScales: number[];
  exitFrames: number[];
  exitY: number[];
  exitBlurY: number[];
};

const TAIL_HEIGHT = 33;
const TAIL_WIDTH = 36;
const TAIL_SHEAR = 5;
const SAFE_LEFT = 180;
const SAFE_RIGHT = 890;
const SAFE_TOP = 116;
const SAFE_BOTTOM = 1588;
const MAX_BUBBLE_WIDTH = 620;

function estimateBubbleWidth(text: string, fontSize: number, paddingX: number) {
  let units = 0;
  for (const ch of Array.from(text)) {
    units += /[\x20-\x7e]/.test(ch) ? 0.62 : 1.0;
  }
  return Math.max(Math.round(fontSize * 1.8 + paddingX * 2), Math.round(units * fontSize + paddingX * 2));
}

function buildBubblePath(w: number, h: number, radius: number, tailSide: "right" | "left") {
  const r = Math.min(radius, w / 2, h / 2);
  const safeLeft = r + 6;
  const safeRight = w - r - 6;

  let txLeft: number;
  let txRight: number;
  let txTip: number;

  if (tailSide === "right") {
    txRight = Math.min(safeRight, Math.max(safeLeft + TAIL_WIDTH, w * 0.745));
    txLeft = txRight - TAIL_WIDTH;
    txTip = txRight + TAIL_SHEAR;
  } else {
    txLeft = Math.max(safeLeft, Math.min(safeRight - TAIL_WIDTH, w * 0.174));
    txRight = txLeft + TAIL_WIDTH;
    txTip = txLeft - TAIL_SHEAR;
  }

  const tipY = h + TAIL_HEIGHT;
  const d = [
    `M ${r} 0`,
    `H ${w - r}`,
    `A ${r} ${r} 0 0 1 ${w} ${r}`,
    `V ${h - r}`,
    `A ${r} ${r} 0 0 1 ${w - r} ${h}`,
    `H ${txRight}`,
    `L ${txTip} ${tipY}`,
    `L ${txLeft} ${h}`,
    `H ${r}`,
    `A ${r} ${r} 0 0 1 0 ${h - r}`,
    `V ${r}`,
    `A ${r} ${r} 0 0 1 ${r} 0`,
    "Z",
  ].join(" ");

  return { d, tipX: txTip, tipY };
}

export const SpeechBubbleBase = ({
  props,
  config,
}: {
  props: SpeechBubbleProps;
  config: BubbleConfig;
}) => {
  const frame = useCurrentFrame();
  const rawId = useId();
  const filterId = `bubble-vblur-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const text = props.text ?? config.defaultText;
  const rawX = props.x ?? config.defaultX;
  const rawY = props.y ?? config.defaultY;
  const rawFontSize = props.fontSize ?? config.defaultFontSize;
  const rawWidth = props.width ?? estimateBubbleWidth(text, rawFontSize, config.defaultPaddingX);
  const fit = props.width === undefined && rawWidth > MAX_BUBBLE_WIDTH ? MAX_BUBBLE_WIDTH / rawWidth : 1;
  const fontSize = Math.round(rawFontSize * fit);
  const paddingX = Math.round(config.defaultPaddingX * fit);
  const height = props.height ?? (fit < 1 ? Math.max(148, Math.round(config.defaultHeight * fit)) : config.defaultHeight);
  const borderRadius = props.borderRadius ?? Math.round(config.defaultRadius * fit);
  const width = props.width ?? Math.min(MAX_BUBBLE_WIDTH, estimateBubbleWidth(text, fontSize, paddingX));
  const bgColor = props.bgColor ?? config.defaultBgColor;
  const textColor = props.textColor ?? config.defaultTextColor;
  const enterFrom = props.enterFrom ?? 0;
  const exitFrom = props.exitFrom === undefined ? 45 : props.exitFrom;
  const baseScale = props.scale ?? 1;

  const age = frame - enterFrom;
  if (age < 0) {
    return <AbsoluteFill style={{ pointerEvents: "none" }} />;
  }

  const enterScale = overlayValue(age, config.enterFrames, config.enterScales);
  const enterOpacity = overlayValue(age, [0, 1], [0.25, 1]);

  const isExiting = exitFrom !== null && frame >= exitFrom;
  const exitAge = isExiting ? frame - exitFrom : 0;
  const exitDy = isExiting ? overlayValue(exitAge, config.exitFrames, config.exitY) : 0;
  const blurY = isExiting ? overlayValue(exitAge, config.exitFrames, config.exitBlurY) : 0;

  const { d, tipX, tipY } = buildBubblePath(width, height, borderRadius, config.tailSide);
  const totalHeight = height + TAIL_HEIGHT;
  // 右尖角气泡按橙框右安全界对齐，与左侧绿气泡形成紧凑左右错落对话排版。
  const alignedX = config.tailSide === "right" ? SAFE_RIGHT - width : rawX;
  const x = Math.max(SAFE_LEFT, Math.min(SAFE_RIGHT - width, alignedX));
  const y = Math.max(SAFE_TOP, Math.min(SAFE_BOTTOM - totalHeight, rawY));
  const shadowPad = 36;

  return (
    <AbsoluteFill style={{ overflow: "hidden", pointerEvents: "none" }}>
      <svg width={0} height={0} style={{ position: "absolute" }} aria-hidden>
        <defs>
          <filter
            id={filterId}
            x="-30%"
            y="-200%"
            width="160%"
            height="500%"
            colorInterpolationFilters="sRGB"
          >
            <feGaussianBlur in="SourceGraphic" stdDeviation={`0 ${blurY.toFixed(2)}`} />
          </filter>
        </defs>
      </svg>

      <div
        style={{
          position: "absolute",
          left: x,
          top: y,
          width,
          height: totalHeight,
          opacity: enterOpacity,
          transformOrigin: `${tipX}px ${tipY}px`,
          transform: `translate3d(0, ${exitDy}px, 0) scale(${(enterScale * baseScale).toFixed(4)})`,
          filter: blurY > 0.25 ? `url(#${filterId})` : undefined,
          willChange: "transform",
        }}
      >
        <svg
          width={width + shadowPad * 2}
          height={totalHeight + shadowPad * 2}
          viewBox={`${-shadowPad} ${-shadowPad} ${width + shadowPad * 2} ${totalHeight + shadowPad * 2}`}
          style={{
            position: "absolute",
            left: -shadowPad,
            top: -shadowPad,
            overflow: "visible",
            filter: `drop-shadow(7px 14px 14px ${config.shadowColor})`,
          }}
        >
          <path d={d} fill={bgColor} />
        </svg>

        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width,
            height,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            color: textColor,
            fontFamily: `"${BUBBLE_FONT_FAMILY}", "PingFang SC", sans-serif`,
            fontSize,
            fontWeight: 900,
            lineHeight: 1,
            letterSpacing: -2,
            whiteSpace: "nowrap",
            userSelect: "none",
          }}
        >
          {text}
        </div>
      </div>
    </AbsoluteFill>
  );
};
