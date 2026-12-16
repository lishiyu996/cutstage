import { AbsoluteFill, useCurrentFrame } from "remotion";
import { expoOut } from "../shared";

type Sweep = {
  x: number;
  y: number;
  width: number;
  height: number;
  from: number;
  sweepFrames?: number;
  color?: string;
  opacity?: number;
};

export type HighlightSweepProps = { highlights: Sweep[] };

export const HighlightSweep = ({ highlights }: HighlightSweepProps) => {
  const frame = useCurrentFrame();

  const bars = highlights.map(({
    x, y, width, height, from, sweepFrames = 12, color = "#FFE047", opacity = 0.55,
  }, index) => {
    if (frame < from) return null;
    const progress = expoOut((frame - from) / Math.max(1, sweepFrames));

    return (
      <div key={index} style={{
        position: "absolute",
        left: `${x * 100}%`,
        top: `${y * 100}%`,
        width: `${width * progress * 100}%`,
        height: `${height * 100}%`,
        borderRadius: 9,
        background: color,
        opacity,
      }} />
    );
  });

  return <AbsoluteFill>{bars}</AbsoluteFill>;
};
