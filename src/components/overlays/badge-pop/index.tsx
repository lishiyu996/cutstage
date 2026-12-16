import { useCurrentFrame } from "remotion";
import { overlayValue } from "../shared";

const tones = {
  blue: "#174DD4",
  green: "#126A42",
  purple: "#6F2CC5",
  orange: "#A43E0D",
};

type Badge = {
  text: string;
  from: number;
  durationInFrames?: number;
  tone?: keyof typeof tones;
  icon?: string;
};

export type BadgePopProps = {
  badges: Badge[];
  anchorY?: number;
  mode?: "stack" | "replace";
};

export const BadgePop = ({ badges, anchorY = 840, mode = "stack" }: BadgePopProps) => {
  const frame = useCurrentFrame();
  const started = badges.filter((badge) => frame >= badge.from).sort((a, b) => a.from - b.from);
  const visible = (mode === "replace" ? started.slice(-1) : started).filter(
    ({ from, durationInFrames }) => durationInFrames === undefined || frame < from + durationInFrames,
  );

  return (
    <div style={{
      position: "absolute",
      top: anchorY,
      left: 0,
      right: 0,
      display: "flex",
      flexDirection: "column",
      alignItems: "center",
      gap: 22,
      translate: mode === "replace" ? "0 -50%" : "0 -58px",
    }}>
      {visible.map(({ text, from, tone = "blue", icon }, index) => {
        const age = frame - from;
        return (
          <div key={index} style={{
            padding: "20px 44px",
            maxWidth: 756,
            boxSizing: "border-box",
            border: "4px solid #F7F3FF",
            borderRadius: 999,
            background: tones[tone],
            boxShadow: "0 9px 0 #231336, 0 16px 24px #15072466",
            color: "white",
            font: "800 56px/1.2 sans-serif",
            textAlign: "center",
            overflowWrap: "anywhere",
            opacity: overlayValue(age, [0, 2], [0, 1]),
            scale: overlayValue(age, [0, 3, 5, 8], [0.72, 1.08, 0.99, 1]),
            translate: `0 ${overlayValue(age, [0, 4, 8], [24, -3, 0])}px`,
          }}>
            {icon && <span style={{ marginInlineEnd: 16 }}>{icon}</span>}
            {text}
          </div>
        );
      })}
    </div>
  );
};
