import { loadFont } from "@remotion/fonts";
import { AbsoluteFill, staticFile, useCurrentFrame } from "remotion";
import { overlayValue } from "../shared";

export const SUBTITLE_FONT_FAMILY = "AlibabaPuHuiTiBlack";

loadFont({
  family: SUBTITLE_FONT_FAMILY,
  url: staticFile("common/fonts/AlibabaPuHuiTi-3-115-Black.ttf"),
});

export type SubtitleLine = {
  text: string;
  from: number;
  durationInFrames: number;
  highlight?: string;
};

export type SubtitleBarProps = {
  text?: string;
  lines?: SubtitleLine[];
  highlight?: string;
  /** 字幕主字色（默认荧光绿 #75FFB5） */
  color?: string;
  /** 可选关键词强调色；不传或与主字色一致时整句统一亮绿 */
  highlightColor?: string;
  /** 字幕条中心纵坐标（默认安全区 y = 1460） */
  y?: number;
  bottomOffset?: number;
};

export const SubtitleBar = ({
  text,
  lines,
  highlight,
  color = "#75FFB5",
  highlightColor,
  y = 1460,
  bottomOffset,
}: SubtitleBarProps) => {
  const frame = useCurrentFrame();
  const active = lines
    ? lines.find(({ from, durationInFrames }) => frame >= from && frame < from + durationInFrames)
    : text
      ? { text, from: 0, durationInFrames: Number.POSITIVE_INFINITY, highlight }
      : undefined;

  if (!active?.text) return null;

  const age = frame - active.from;
  const keyword = active.highlight ?? highlight;
  const accent = highlightColor ?? color;
  const parts =
    keyword && accent !== color ? active.text.split(keyword) : [active.text];

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          ...(bottomOffset !== undefined
            ? { bottom: bottomOffset }
            : { top: y, transform: "translateY(-50%)" }),
          display: "flex",
          justifyContent: "center",
          paddingInline: 56,
        }}
      >
        <div
          style={{
            maxWidth: "100%",
            padding: "20px 40px 22px",
            borderRadius: 22,
            background: "#000000",
            boxShadow: "0 14px 32px rgba(0, 0, 0, 0.45)",
            color,
            fontFamily: `"${SUBTITLE_FONT_FAMILY}", "PingFang SC", sans-serif`,
            fontSize: 54,
            lineHeight: 1.25,
            letterSpacing: 1.5,
            textAlign: "center",
            overflowWrap: "anywhere",
            opacity: overlayValue(age, [0, 3], [0, 1]),
            transform: `scale(${overlayValue(age, [0, 3], [0.94, 1]).toFixed(4)})`,
          }}
        >
          {parts.map((part, index) => (
            <span key={index}>
              {part}
              {index < parts.length - 1 && <span style={{ color: accent }}>{keyword}</span>}
            </span>
          ))}
        </div>
      </div>
    </AbsoluteFill>
  );
};
