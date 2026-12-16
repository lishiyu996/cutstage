// 画布尺寸、橙色画幅安全区、绿色视觉重心区与窗口基准宽度（见 项目文档/运镜规范.md）。
export const SAFE_AREA = { left: 151, right: 918, top: 112, bottom: 1593 };
export const FOCUS_BOX = { left: 237, right: 843, top: 534, bottom: 1136 };
export const FRAME = { width: 1080, height: 1920, anchorX: 540, anchorY: 840, usableBottom: 1340, cardWidth: 1040 };

// 精确对应 AE Graph Editor Temporal Ease 的 4 条实测速度曲线（见 AE运镜与切镜拆解规范.md 3.5 & 5.1）。
export type CubicBezierTuple = readonly [number, number, number, number];

export const AE_EASE = {
  /** AE F9 Easy Ease (33.3% / 33.3%)，峰值速度 1.50x —— 90% 3D 运镜、包切与推拉默认主力曲线 */
  f9: [0.3333, 0, 0.6667, 1] as CubicBezierTuple,
  /** AE 轻快起势 / 柔顺刹停 (16.7% / 33.3%)，峰值速度 1.36x —— 短横移、微拉远与甩出前摇 */
  fastOut: [0.1667, 0, 0.6667, 1] as CubicBezierTuple,
  /** AE 慢速平顺巡航 (16.7% / 16.7%)，峰值速度 1.20x —— 30–45f 长距离阅读扫视与慢转 */
  cruise: [0.1667, 0, 0.8333, 1] as CubicBezierTuple,
  /** AE 开场水平急入超长阻尼 (25.6% / 100%)，峰值速度 4.00x —— 仅用于 Hook 段首 2D 水平滑入 */
  enterWhip: [0.256, 0, 0, 1] as CubicBezierTuple,
  /** 跨窗口双窗同向接力滑切曲线 —— 起势干脆、落位柔顺急刹 */
  whipRelay: [0.28, 0, 0.36, 1] as CubicBezierTuple,
};

// AE 50mm 标准镜头光学与快门参数（2160×3840 下 Zoom=2666.67px，折算至 1080×1920 为 1333.33px）。
export const STAGE_OPTICS = {
  perspective: 1333.333,
  shutterAngle: 180,
  maxBlurPx: 14,
  /** 单帧屏幕像素速度低于该阈值时不施加动态模糊，保证微推与小幅回正字迹锐利 */
  blurDeadzonePx: 15,
  /** 外层 2D 屏幕空间恒定呼吸微抖（AE 预合成 4：freq=0.75Hz，1080p 幅值约 3.5–5px） */
  wiggleAmp: 3.5,
  wiggleFreq: 0.75,
  /** AE 原片默认关闭独立大偏置投影层（ADBE Drop Shadow enabled=false） */
  heavyShadow: false,
};

// 无标记时的默认焦点；框选尺寸约束、镜头倍率与 AE 3D 角度约束（Ox 恒正微仰，Oy 克制长弧，Oz 微偏）。
export const CAMERA = {
  fallback: { fx: 0.5, fy: 0.35 },
  boxWidthRatio: 0.66, boxHeight: 660, minZoom: 1.15, maxZoom: 3.6,
  pointZoom: 2.3, overviewZoom: 1.26, driftZoom: 0.04,
  /** 切点即起势推近（AE C11）的起始缩放比例，在 13–15f 内以 F9 柔和推入目标特写 */
  launchZoomRatio: 0.86,
  sweepZoom: 1.76, sweepZoomDelta: 0.2, sweepFallbackDy: 0.12,
  flat: { rx: 0, ry: 0, rz: 0 },
  overview: [{ rx: 8, ry: 14, rz: -2.4 }, { rx: 8, ry: -12, rz: 2.0 }],
  sweep: [{ rx: 10, ry: 16, rz: -2.8 }, { rx: 10, ry: -15, rz: 2.5 }],
  /** 长弧跨方向 3D 巡航终点姿态（仅在扫视时长 >= 33f 且后接 3D 镜头时启用，平均 < 1°/f） */
  sweepCounter: [{ rx: 8, ry: -11, rz: 1.6 }, { rx: 8, ry: 11, rz: -1.6 }],
  sweepEnd: { rx: 0, ry: 0, rz: 0 },
};

// AE 双轨解耦运镜时序参数（帧 @ 30fps）：彻底废除旧版「8f 猛切 + 20f 死停」。
export const TIMING = {
  /** Hook 段首 2D 水平滑入（AE M1: 0→15f） */
  hookEnter: 15,
  enterDx: 880,
  /** 正片段首紧接片头收走后的零停顿起势推入（AE C5: 11–12f F9） */
  bodyLaunch: 12,
  /** 模式 A：同窗跨切点运动包切（切前起势 4f + 切后落位 13f = 17f F9，对应 AE C2/C7/C8） */
  wrapLead: 4,
  wrapTrail: 13,
  seamlessTrail: 15,
  /** 模式 B：切点即起势推近 / 2D→3D 舒展（lead=0f，14–15f F9，对应 AE C5/C11/M9） */
  launchPush: 14,
  unfold3d: 15,
  /** 模式 C：跨窗口同向接力甩切（切前 4f 甩出 + 切后 4f 同向甩入，对应 AE C9） */
  whipLead: 4,
  whipTrail: 4,
  whipGapPx: 80,
  /** 3D 跨正负斜角长弧慢转的最短帧数（AE C6/M10: 33–40f） */
  minLongTurnFrames: 33,
  /** 扫视运镜时长范围与落地后最短阅读驻留 */
  minSweepFrames: 24,
  maxSweepFrames: 52,
  minReadingHold: 14,
  /** Legacy StageSegment fallback 兼容常量 */
  enter: 15,
  cut: 16,
  maxIdle: 120,
};

// 叠加件的触发偏移、样式和画布安全区内落位。
export const EFFECT = {
  highlighter: { delay: 10, sweepFrames: 14, color: "rgba(162, 56, 255, 0.34)", underlineColor: "#8A1FFF" },
  spotlight: { delay: 5, padding: 0.025, opacity: 0.76, boxOpacity: 0.3, borderColor: "#69F0AE" },
  dim: { delay: -1, opacity: 0.48 },
  bubble: { delay: 2, exitLead: 4, green: { x: 185, y: 885 }, blue: { x: 460, y: 615 } },
  popCardGap: 25, popCardExitLead: 5,
};

// 音效槽位及混音电平；具体音频文件路径由 public/assets-manifest.json 的 defaults.sfxSlots 解析，未接入音效时自动静音跳过。
export const SOUND = {
  move: { src: "slot:move", volume: 0.9, duration: 15 },
  cut: { src: "slot:cut", volume: 0.9, duration: 15 },
  pop: { src: "slot:pop", volume: 0.95, duration: 15 },
  dim: { src: "slot:dim", volume: 0.92, duration: 15 },
  water: { src: "slot:water", volume: 0.62, duration: 24 },
  sticker: { src: "slot:sticker", volume: 0.85, duration: 18 },
  bgm: { normal: 0.28, intro: 0.16, fade: 10 },
};
