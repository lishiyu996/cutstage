import React from "react";
import { AbsoluteFill, Img, staticFile } from "remotion";

export type StageBackgroundProps = {
  /** 可选自定义底图路径（相对 `public/`，如 `backgrounds/studio.jpg`）。缺省渲染默认深色舞台底板。 */
  imageSrc?: string | null;
  /** 底图不透明度（默认 0.52） */
  imageOpacity?: number;
  /** 四周暗角压暗强度（默认 0.08） */
  dimOpacity?: number;
};

/**
 * 公共舞台底板：
 * - 用户未在 `public/backgrounds/` 放入底图时，使用内置深色舞台渐变 + 细微网格底纹，不触发图片 404；
 * - 用户接入自定义底图后自动叠入渲染。
 */
export const StageBackground: React.FC<StageBackgroundProps> = ({
  imageSrc,
  imageOpacity = 0.52,
  dimOpacity = 0.08,
}) => (
  <AbsoluteFill style={{ backgroundColor: "#06030C" }}>
    {imageSrc ? (
      <Img
        src={staticFile(imageSrc)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
          opacity: imageOpacity,
        }}
      />
    ) : (
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(125% 75% at 50% 34%, #251042 0%, #120724 52%, #06030C 100%)",
        }}
      >
        <AbsoluteFill
          style={{
            opacity: 0.14,
            backgroundImage:
              "linear-gradient(rgba(180, 140, 255, 0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(180, 140, 255, 0.14) 1px, transparent 1px)",
            backgroundSize: "72px 72px",
          }}
        />
      </AbsoluteFill>
    )}
    {dimOpacity > 0 && (
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at 50% 45%, rgba(0,0,0,0) 35%, rgba(12,4,24,${dimOpacity}) 100%)`,
        }}
      />
    )}
  </AbsoluteFill>
);
