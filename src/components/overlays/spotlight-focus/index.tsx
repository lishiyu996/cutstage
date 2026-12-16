import { useId } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { expoOut, overlayValue } from "../shared";

type SpotlightItem = {
  x: number;
  y: number;
  width: number;
  height: number;
  from: number;
  durationInFrames: number;
  borderRadius?: number;
  label?: string;
};

export type SpotlightFocusProps = {
  items: SpotlightItem[];
  dimOpacity?: number;
};

export const SpotlightFocus = ({ items, dimOpacity = 0.52 }: SpotlightFocusProps) => {
  const frame = useCurrentFrame();
  const canvas = useVideoConfig();
  const maskId = useId();
  const item = items.find(({ from, durationInFrames }) =>
    frame >= from && frame < from + durationInFrames
  );
  if (!item) return null;

  const age = frame - item.from;
  const fade = Math.min(
    overlayValue(age, [0, 4], [0, 1]),
    overlayValue(item.durationInFrames - 1 - age, [0, 4], [0, 1]),
  );
  const scale = 0.94 + 0.06 * expoOut(age / 5);
  const width = item.width * canvas.width * scale;
  const height = item.height * canvas.height * scale;
  const x = (item.x + item.width / 2) * canvas.width - width / 2;
  const y = (item.y + item.height / 2) * canvas.height - height / 2;
  const radius = Math.min((item.borderRadius ?? 24) * scale, width / 2, height / 2);
  const outsideMask = `url(#${maskId})`;

  return (
    <AbsoluteFill style={{ opacity: fade }}>
      <svg width={canvas.width} height={canvas.height} style={{ position: "absolute" }}>
        <defs>
          <mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0}
            width={canvas.width} height={canvas.height}>
            <rect width={canvas.width} height={canvas.height} fill="white" />
            <rect x={x} y={y} width={width} height={height} rx={radius} fill="black" />
          </mask>
        </defs>
        <rect width={canvas.width} height={canvas.height} fill="black"
          opacity={dimOpacity} mask={outsideMask} />
        <g mask={outsideMask}>
          <rect x={x - 3} y={y - 3} width={width + 6} height={height + 6} rx={radius + 3}
            fill="none" stroke="#E9CDFF" strokeWidth={6}
            style={{ filter: "drop-shadow(0 7px 10px #000) drop-shadow(0 0 12px #B983FF)" }} />
        </g>
      </svg>
      {item.label && (
        <div style={{
          position: "absolute",
          left: x + 8,
          top: y >= 65 ? y - 14 : y + height + 58,
          translate: "0 -100%",
          color: "#221035",
          background: "#E9CDFF",
          font: "800 28px sans-serif",
          borderRadius: 12,
          padding: "6px 14px",
        }}>{item.label}</div>
      )}
    </AbsoluteFill>
  );
};
