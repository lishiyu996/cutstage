import { computeSpeedProfile, sortKeyframes } from "./math";
import type {
  CameraPresetProtocol,
  CameraWorkbenchSpec,
  CutMode,
  MediaSourceSpec,
} from "./types";

export const CUT_MODE_LABEL: Record<CutMode, string> = {
  "motion-swap": "连续运镜单窗顺势换源 (motion-swap)",
  "whip-relay": "双窗同向空间接力滑切/推拉切 (whip-relay)",
  "cross-dissolve-motion": "运动中短叠化切 (cross-dissolve-motion)",
  "hard-cut": "零附加模糊硬切对照 (hard-cut)",
};

function sanitizeMediaSource(source: MediaSourceSpec): MediaSourceSpec {
  if (source.src && source.src.startsWith("blob:")) {
    return {
      kind: source.isVideo ? "project-video" : "project-image",
      label: source.label ?? "本地临时素材（请替换为项目相对路径）",
      src: source.isVideo ? "active/素材/<请替换为录屏.mp4>" : "active/素材/<请替换为截图.png>",
      isVideo: source.isVideo,
      videoStartSec: source.videoStartSec,
    };
  }
  return { ...source };
}

export function sanitizeSpecForProtocol(
  spec: CameraWorkbenchSpec
): CameraWorkbenchSpec {
  return {
    ...spec,
    keyframes: sortKeyframes(spec.keyframes).map((kf) => ({
      ...kf,
      fx: Number(kf.fx.toFixed(3)),
      fy: Number(kf.fy.toFixed(3)),
      zoom: Number(kf.zoom.toFixed(3)),
      z: Math.round(kf.z),
      rx: Number(kf.rx.toFixed(2)),
      ry: Number(kf.ry.toFixed(2)),
      rz: Number(kf.rz.toFixed(2)),
      wiggleAmp: Number(kf.wiggleAmp.toFixed(2)),
      bezierOut: [
        Number(kf.bezierOut[0].toFixed(3)),
        Number(kf.bezierOut[1].toFixed(3)),
        Number(kf.bezierOut[2].toFixed(3)),
        Number(kf.bezierOut[3].toFixed(3)),
      ],
    })),
    shotA: sanitizeMediaSource(spec.shotA),
    shotB: sanitizeMediaSource(spec.shotB),
  };
}

export type ProtocolMetaInput = {
  presetId: string;
  name: string;
  usageNote: string;
  tags?: string[];
};

/** 生成结构化的 Agent 通讯 JSON 协议对象 */
export function buildAgentProtocol(
  meta: ProtocolMetaInput,
  spec: CameraWorkbenchSpec
): CameraPresetProtocol {
  const cleanSpec = sanitizeSpecForProtocol(spec);
  const profile = computeSpeedProfile(cleanSpec);
  const cutSample =
    cleanSpec.cut.enabled
      ? profile.frames[
          Math.max(0, Math.min(profile.frames.length - 1, Math.round(cleanSpec.cut.cutAtFrame)))
        ]
      : null;
  const cutVelocityRatio =
    cutSample && profile.maxSpeedPx > 0.01
      ? Number((cutSample.speedPx / profile.maxSpeedPx).toFixed(3))
      : null;

  const cleanId =
    meta.presetId
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "custom-camera-preset";

  return {
    schemaVersion: "camera-workbench/v1",
    presetId: cleanId,
    name: meta.name.trim() || "未命名 3D 运镜预设",
    usageNote: meta.usageNote.trim() || "由 3D 运镜工作台调校导出，供 Remotion 复现。",
    tags: meta.tags ?? [],
    updatedAt: new Date().toISOString(),
    telemetry: {
      durationSec: Number((cleanSpec.durationInFrames / cleanSpec.fps).toFixed(2)),
      keyframeCount: cleanSpec.keyframes.length,
      velocityPeakFrame: profile.peakFrame,
      velocityPeakPxPerFrame: Number(profile.maxSpeedPx.toFixed(1)),
      cutVelocityRatio,
    },
    spec: cleanSpec,
  };
}

/** 生成可直接粘贴到聊天框发给 Agent 的 Markdown + JSON 通讯协议包 */
export function buildAgentMarkdownPacket(
  meta: ProtocolMetaInput,
  spec: CameraWorkbenchSpec
): string {
  const protocol = buildAgentProtocol(meta, spec);
  const s = protocol.spec;
  const t = protocol.telemetry!;

  const kfLines = s.keyframes.map((kf, idx) => {
    const curve =
      idx < s.keyframes.length - 1
        ? `cubic-bezier(${kf.bezierOut.join(", ")})`
        : "终点";
    return `| ${kf.label} | F${kf.frame} | (${kf.fx}, ${kf.fy}) | ${kf.zoom}x | ${kf.z >= 0 ? "+" : ""}${kf.z}px | (${kf.rx}°, ${kf.ry}°, ${kf.rz}°) | ${curve} |`;
  });

  const cutSummary = s.cut.enabled
    ? [
        `- **切镜接力模式**：${CUT_MODE_LABEL[s.cut.mode]}`,
        `- **切点时刻**：第 \`${s.cut.cutAtFrame}\` 帧（速度波峰在 F${t.velocityPeakFrame}，切点速度占比 \`${t.cutVelocityRatio !== null ? Math.round(t.cutVelocityRatio * 100) : 0}%\`）`,
        s.cut.mode === "whip-relay"
          ? `- **双窗接力参数**：交叠 \`${s.cut.overlapFrames}\` 帧，方向 \`${s.cut.relayDirection}\`，窗距 \`${s.cut.relayGapPx}px\``
          : s.cut.mode === "cross-dissolve-motion"
            ? `- **叠化参数**：叠化 \`${s.cut.dissolveFrames}\` 帧，焦点惯性偏移 \`(${s.cut.relayOffsetX}, ${s.cut.relayOffsetY})\``
            : s.cut.mode === "motion-swap"
              ? `- **换源惯性参数**：画面 B 切入焦点偏移 \`(${s.cut.relayOffsetX}, ${s.cut.relayOffsetY})\`，衰减 \`${s.cut.relayDecayFrames}\` 帧`
              : `- **硬切对照**：切点附加模糊抑制=\`${s.cut.suppressBlurOnHardCut}\``,
      ].join("\n")
    : "- **切镜模式**：关闭（单画面纯 3D 运镜）";

  return [
    `### 3D 运镜与切镜规范：${protocol.name} (\`${protocol.presetId}\`)`,
    "",
    `- **适用场景**：${protocol.usageNote}`,
    `- **基础规格**：\`${s.durationInFrames} 帧\`（\`${t.durationSec}s @ ${s.fps}fps\`），透视焦距 \`perspective: ${s.perspective}px\`，光轴原点 \`(${s.originX}, ${s.originY})\`，窗口 \`${s.cardWidth}×${s.cardHeight}\``,
    cutSummary,
    `- **动态模糊**：\`${s.motionBlur.mode}\`（快门 \`${s.motionBlur.shutterAngle}°\`，上限 \`${s.motionBlur.maxBlurPx}px\`，方向性 \`${s.motionBlur.directionalRatio}\`）`,
    "",
    "| 节点 | 帧号 | 焦点 (fx, fy) | 缩放 | Z 景深 | 旋转 (rx, ry, rz) | 出段速度曲线 |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...kfLines,
    "",
    "请严格按以下 `camera-workbench/v1` 协议 JSON，使用 `src/workbench/CameraWorkbenchStage`（或等价关键帧/曲线/切点参数）复现此运镜：",
    "",
    "```json",
    JSON.stringify(protocol, null, 2),
    "```",
  ].join("\n");
}

/** 生成面向 Agent 理解意图与轨迹的简明运镜示意包 */
export function buildCameraSketchPacket(
  note: string,
  spec: CameraWorkbenchSpec
): string {
  const cleanNote = note.trim();
  const protocol = buildAgentProtocol(
    {
      presetId: "camera-sketch",
      name: "3D 摄像机运动轨迹示意",
      usageNote: cleanNote || "由 3D 运镜示意台摆出的相机轨迹，请结合实际录屏画面微调落地。",
      tags: spec.cut.enabled ? ["3D轨迹示意", "途中换图"] : ["3D轨迹示意", "单画面"],
    },
    spec
  );
  const s = protocol.spec;
  const durationSec = (s.durationInFrames / s.fps).toFixed(2);
  const fmtSigned = (n: number, suffix = "") => `${n > 0 ? "+" : ""}${n}${suffix}`;

  const kfRows = s.keyframes.map((kf, idx) => {
    const posX = Math.round((kf.fx - 0.5) * 100);
    const posY = Math.round((kf.fy - 0.5) * 100);
    const sec = (kf.frame / s.fps).toFixed(2);
    const isLinear =
      Math.abs(kf.bezierOut[0] - kf.bezierOut[1]) < 0.01 &&
      Math.abs(kf.bezierOut[2] - kf.bezierOut[3]) < 0.01;
    const easeLabel =
      idx === s.keyframes.length - 1 ? "终点" : isLinear ? "匀速线性" : "AE F9 平滑";
    return `| #${idx + 1} | ${sec}s (F${kf.frame}) | ${fmtSigned(posX, "%")} | ${fmtSigned(posY, "%")} | ${fmtSigned(kf.z, "px")} | ${fmtSigned(kf.rx, "°")} | ${fmtSigned(kf.ry, "°")} | ${fmtSigned(kf.rz, "°")} | ${easeLabel} |`;
  });

  const swapLine = s.cut.enabled
    ? `- **画面切换**：在第 \`${s.cut.cutAtFrame}\` 帧（\`${(s.cut.cutAtFrame / s.fps).toFixed(2)}s\`）将平面背后的 **占位图 A** 切换为 **占位图 B**（连续运镜不中断）。`
    : `- **画面切换**：不换图（全程单张画面）。`;

  return [
    `### 3D 摄像机运镜轨迹示意`,
    "",
    ...(cleanNote ? [`- **画面意图说明**：${cleanNote}`] : []),
    `- **时长规格**：\`${durationSec}s\`（共 \`${s.durationInFrames}\` 帧 @ \`${s.fps}fps\`，50mm 摄像机透视 \`${s.perspective}px\`）`,
    swapLine,
    `- **Agent 执行提示**：以下轨迹基于占位图摆出，表示期望的相机推进距离、拍摄方位、3D 倾斜角度与换图时机；合成实录素材时请结合实际焦点区域与画幅安全区做对齐微调。`,
    "",
    "| 关键帧 | 时间 (帧) | 水平位置 X | 垂直位置 Y | 推近距离 Z | 俯仰角 X | 侧转角 Y | 倾斜角 Z | 过渡节奏 |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...kfRows,
    "",
    "```json",
    JSON.stringify(protocol, null, 2),
    "```",
  ].join("\n");
}

/** 生成可直接复用的 Remotion 组件调用 TSX 代码片段 */
export function buildRemotionTsxSnippet(
  meta: ProtocolMetaInput,
  spec: CameraWorkbenchSpec
): string {
  const protocol = buildAgentProtocol(meta, spec);
  const varName =
    protocol.presetId
      .replace(/[^a-zA-Z0-9]+(.)/g, (_, ch: string) => ch.toUpperCase())
      .replace(/^[^a-zA-Z]+/, "") || "cameraPreset";
  const compName = varName.charAt(0).toUpperCase() + varName.slice(1) + "Shot";

  return `import React from "react";
import { CameraWorkbenchStage, type CameraWorkbenchSpec } from "../workbench";

// 预设：${protocol.name} (${protocol.presetId})
// 场景：${protocol.usageNote}
export const ${varName}Spec: CameraWorkbenchSpec = ${JSON.stringify(protocol.spec, null, 2)};

export const ${compName}: React.FC<{
  shotASrc?: string;
  shotBSrc?: string;
}> = ({ shotASrc, shotBSrc }) => {
  const spec: CameraWorkbenchSpec = {
    ...${varName}Spec,
    shotA: shotASrc
      ? { kind: /\\.(mp4|mov|webm)$/i.test(shotASrc) ? "project-video" : "project-image", src: shotASrc }
      : ${varName}Spec.shotA,
    shotB: shotBSrc
      ? { kind: /\\.(mp4|mov|webm)$/i.test(shotBSrc) ? "project-video" : "project-image", src: shotBSrc }
      : ${varName}Spec.shotB,
  };

  return <CameraWorkbenchStage spec={spec} />;
};
`;
}
