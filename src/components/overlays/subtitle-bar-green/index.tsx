import { loadFont } from "@remotion/fonts";
import { staticFile, useCurrentFrame, useVideoConfig } from "remotion";

export const SUBTITLE_YOUTH_FONT = "AlibabaPuHuiTiBlack";

loadFont({
  family: SUBTITLE_YOUTH_FONT,
  url: staticFile("common/fonts/AlibabaPuHuiTi-3-115-Black.ttf"),
});

type SubtitleLine = {
  text: string;
  from: number;
  durationInFrames: number;
  highlight?: string;
};

export type SubtitleBarGreenProps = {
  text?: string;
  lines?: SubtitleLine[];
  color?: string;
  highlight?: string;
  highlightColor?: string;
  fontSize?: number;
  y?: number;
  bottomOffset?: number;
};

const LETTER_SPACING = 2.8;

/**
 * 纯黑圆角底框（#000000，圆角 23px，单行高 112px）+ 阿里巴巴普惠体 Black #69F0AE 绿字，
 * 落位中心 y ≈ 1405（bottomOffset = 515），逐句硬切无过渡。
 */
export const SubtitleBarGreen = ({
  text = "",
  lines,
  color = "#69F0AE",
  highlight,
  highlightColor = "#FFFFFF",
  fontSize = 57,
  y,
  bottomOffset = 515,
}: SubtitleBarGreenProps) => {
  const frame = useCurrentFrame();
  const { height } = useVideoConfig();
  const line = lines?.find(
    ({ from, durationInFrames }) => frame >= from && frame < from + durationInFrames
  );
  const caption = lines?.length ? line?.text : text;
  if (!caption) return null;

  const keyword = line?.highlight ?? highlight;
  const parts = keyword ? caption.split(keyword) : [caption];

  return (
    <div
      style={{
        position: "absolute",
        top: y ?? height - bottomOffset,
        left: "50%",
        translate: "-50% -50%",
        width: "max-content",
        maxWidth: 756,
        minHeight: 112,
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: `22px ${28 - LETTER_SPACING}px 22px 28px`,
        borderRadius: 23,
        background: "#000000",
        color,
        fontFamily: `"${SUBTITLE_YOUTH_FONT}", "PingFang SC", "Microsoft YaHei", sans-serif`,
        fontSize,
        fontWeight: 400,
        fontSynthesis: "none",
        lineHeight: 1.18,
        letterSpacing: LETTER_SPACING,
        textAlign: "center",
        whiteSpace: "pre-wrap",
        overflowWrap: "anywhere",
      }}
    >
      <span>
        {parts.map((part, index) => (
          <span key={index}>
            {index > 0 && <span style={{ color: highlightColor }}>{keyword}</span>}
            {part}
          </span>
        ))}
      </span>
    </div>
  );
};
