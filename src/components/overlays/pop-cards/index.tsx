import React from "react";
import { AbsoluteFill, Img, staticFile, useCurrentFrame } from "remotion";
import type { PopCard } from "../../../script/types";
import { overlayValue } from "../shared";
import { BUBBLE_FONT_FAMILY } from "../speech-bubble-shared";

const BACKGROUNDS = [
  "linear-gradient(145deg, #6B3BFF 0%, #3A54FB 100%)",
  "linear-gradient(145deg, #16C684 0%, #0E9A6A 100%)",
  "linear-gradient(145deg, #FF697B 0%, #D93878 100%)",
  "linear-gradient(145deg, #FF9A3C 0%, #FF5E3A 100%)",
];

const ICONS = {
  phone: (
    <svg width="110" height="110" viewBox="0 0 64 64" fill="none">
      <rect x="18" y="6" width="28" height="52" rx="6" fill="#FFFFFF" />
      <rect x="21" y="13" width="22" height="36" rx="2" fill="#2A1C6B" />
      <circle cx="32" cy="53.5" r="2.2" fill="#3A54FB" />
      <rect x="25" y="26" width="14" height="10" rx="3" fill="#FFD84D" />
      <rect x="27" y="29" width="4" height="2" fill="#2A1C6B" />
      <circle cx="35.5" cy="30" r="1.4" fill="#FF5A79" />
    </svg>
  ),
  desktop: (
    <svg width="124" height="110" viewBox="0 0 72 64" fill="none">
      <rect x="10" y="10" width="52" height="34" rx="5" fill="#FFFFFF" />
      <rect x="14" y="14" width="44" height="26" rx="2" fill="#13382C" />
      <path d="M4 46 H68 L64 53 C63.5 54 62.5 55 61 55 H11 C9.5 55 8.5 54 8 53 L4 46 Z" fill="#FFFFFF" />
      <rect x="25" y="21" width="22" height="12" rx="4" fill="#FFD84D" />
      <rect x="29" y="26" width="5" height="2" fill="#13382C" />
      <circle cx="41.5" cy="27" r="1.8" fill="#69F0AE" />
    </svg>
  ),
};

const resolveCardImage = (image: string) =>
  /^(stickers|backgrounds|common)\//.test(image) ? staticFile(image) : staticFile(`active/${image}`);

type PopCardsProps = {
  cards: PopCard[];
  exitFrom: number;
  stagger?: number;
};

export const PopCards: React.FC<PopCardsProps> = ({ cards, exitFrom, stagger = 25 }) => {
  const f = useCurrentFrame();
  const outScale = f >= exitFrom ? overlayValue(f, [exitFrom, exitFrom + 5], [1, 0.2]) : 1;
  const outOpacity = f >= exitFrom ? overlayValue(f, [exitFrom, exitFrom + 4], [1, 0]) : 1;
  const backdropFadeIn = overlayValue(f, [0, 4], [0, 1]);
  const backdropOpacity = backdropFadeIn * outOpacity;
  const columns = cards.length === 4 ? 2 : Math.min(cards.length, 3);
  const rows = Math.ceil(cards.length / columns);

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <AbsoluteFill
        style={{
          backgroundColor: `rgba(10, 4, 24, ${(0.36 * backdropOpacity).toFixed(3)})`,
          backdropFilter: `blur(${(12 * backdropOpacity).toFixed(2)}px)`,
          WebkitBackdropFilter: `blur(${(12 * backdropOpacity).toFixed(2)}px)`,
          pointerEvents: "none",
        }}
      />
      <AbsoluteFill style={{ pointerEvents: "none", opacity: outOpacity }}>
      {cards.map((c, idx) => {
        const age = f - idx * stagger;
        if (age < 0) return null;
        const enterScale = overlayValue(age, [0, 1, 3, 5, 7, 10, 13], [0.12, 0.55, 1.08, 1.18, 1.12, 1.03, 1.0]);
        const enterOpacity = overlayValue(age, [0, 2], [0, 1]);
        const column = idx % columns;
        const row = Math.floor(idx / columns);
        const compact = cards.length > 2;
        const colStep = columns === 2 ? 370 : 248;
        const rowStep = columns === 2 ? 300 : 260;
        const isThreeFrameless = cards.length === 3 && Boolean(c.frameless && c.image);
        const cx = isThreeFrameless
          ? [345, 735, 540][idx]
          : compact
            ? 540 + (column - (columns - 1) / 2) * colStep
            : cards.length === 1
              ? 540
              : [350, 730][idx];
        const cy = isThreeFrameless
          ? [665, 685, 1025][idx]
          : compact
            ? 840 + (row - (rows - 1) / 2) * rowStep
            : cards.length === 1
              ? 840
              : [830, 850][idx];
        const rotation = isThreeFrameless
          ? [-5, 5, -2][idx]
          : columns === 2
            ? (column === 0 ? -5 : 5)
            : [-6, 0, 6][compact ? column : cards.length === 1 ? 1 : idx * 2];
        const cardScale = isThreeFrameless ? 1.0 : cards.length === 4 ? 0.84 : compact ? 0.68 : cards.length === 2 ? 0.92 : 1;
        const scale = enterScale * outScale * cardScale;
        const labelFontSize = c.label.length >= 4 ? 62 : 78;
        if (c.frameless && c.image) {
          return (
            <div
              key={idx}
              style={{
                position: "absolute",
                left: cx,
                top: cy,
                width: 360,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                gap: 6,
                transform: `translate(-50%, -50%) rotate(${rotation}deg) scale(${scale.toFixed(4)})`,
                opacity: enterOpacity,
                boxSizing: "border-box",
              }}
            >
              <Img
                src={resolveCardImage(c.image)}
                style={{
                  width: 340,
                  height: 295,
                  objectFit: "contain",
                  filter: "drop-shadow(0 18px 28px rgba(0, 0, 0, 0.52))",
                }}
              />
              {c.label && (
                <div
                  style={{
                    fontFamily: `"${BUBBLE_FONT_FAMILY}", "PingFang SC", sans-serif`,
                    fontSize: 48,
                    fontWeight: 900,
                    lineHeight: 1.05,
                    color: "#FFFFFF",
                    padding: "6px 22px",
                    borderRadius: 16,
                    background: "rgba(12, 6, 26, 0.82)",
                    border: "3px solid rgba(255, 255, 255, 0.9)",
                    boxShadow: "0 10px 22px rgba(0, 0, 0, 0.45)",
                    whiteSpace: "nowrap",
                    marginTop: -16,
                  }}
                >
                  {c.label}
                </div>
              )}
            </div>
          );
        }
        return (
          <div
            key={idx}
            style={{
              position: "absolute",
              left: cx,
              top: cy,
              width: 340,
              padding: "32px 24px 28px",
              borderRadius: 42,
              background: BACKGROUNDS[idx % BACKGROUNDS.length],
              border: "12px solid #FFFFFF",
              boxShadow: "0 24px 48px rgba(10, 4, 24, 0.56)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              gap: 10,
              transform: `translate(-50%, -50%) rotate(${rotation}deg) scale(${scale.toFixed(4)})`,
              opacity: enterOpacity,
              boxSizing: "border-box",
            }}
          >
            {c.image ? (
              <Img
                src={resolveCardImage(c.image)}
                style={{
                  width: 148,
                  height: 148,
                  objectFit: "contain",
                  filter: "drop-shadow(0 6px 12px rgba(0,0,0,0.28))",
                }}
              />
            ) : (
              c.icon && ICONS[c.icon]
            )}
            <div
              style={{
                fontFamily: `"${BUBBLE_FONT_FAMILY}", "PingFang SC", sans-serif`,
                fontSize: labelFontSize,
                fontWeight: 900,
                lineHeight: 1.05,
                color: "#FFFFFF",
                letterSpacing: 2,
                textShadow: "0 4px 12px rgba(0,0,0,0.28)",
                whiteSpace: "nowrap",
              }}
            >
              {c.label}
            </div>
            {c.sub && (
              <div
                style={{
                  fontFamily: `"${BUBBLE_FONT_FAMILY}", "PingFang SC", sans-serif`,
                  fontSize: 30,
                  color: "rgba(255,255,255,0.92)",
                  letterSpacing: 1,
                }}
              >
                {c.sub}
              </div>
            )}
          </div>
        );
      })}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
