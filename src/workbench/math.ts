import type {
  CameraKeyframe,
  CameraWorkbenchSpec,
  CubicBezierTuple,
  FrameSample,
  RelayDirection,
  SampledPose,
  SpeedProfile,
} from "./types";

export const clamp = (v: number, min: number, max: number) =>
  Math.max(min, Math.min(max, v));

export const clamp01 = (v: number) => clamp(v, 0, 1);

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export type BezierPreset = {
  id: string;
  label: string;
  shortLabel: string;
  tuple: CubicBezierTuple;
  note: string;
};

export const BEZIER_PRESETS: BezierPreset[] = [
  {
    id: "ae-f9",
    label: "AE F9 原生缓动 (33%/33%)",
    shortLabel: "AE F9",
    tuple: [0.333, 0, 0.667, 1],
    note: "AE 实测主力曲线（峰值仅 1.5x），3D 回正包切与推拉最稳、不抽搐",
  },
  {
    id: "ae-fast-out",
    label: "AE 轻快起势 (17%/33%)",
    shortLabel: "AE 轻起",
    tuple: [0.167, 0, 0.667, 1],
    note: "AE 实测短横甩与跨窗甩出曲线（峰值 1.36x）",
  },
  {
    id: "ae-s-curve",
    label: "AE 强 S 曲线",
    shortLabel: "强 S",
    tuple: [0.76, 0, 0.24, 1],
    note: "慢起 → 中段极速掠过 → 柔顺停稳，最适合在波峰顺势切镜",
  },
  {
    id: "fast-out-long-tail",
    label: "急起长尾慢停",
    shortLabel: "急起慢停",
    tuple: [0.16, 1, 0.3, 1],
    note: "开头迅速到位，后段极长阻尼漂移，适合特写落位与展板推入",
  },
  {
    id: "slow-in-sprint",
    label: "慢起加速冲刺",
    shortLabel: "加速冲刺",
    tuple: [0.7, 0, 0.84, 0],
    note: "前半段蓄力，末段冲刺到切点，适合接力切的前半段",
  },
  {
    id: "whip-snap",
    label: "甩镜极速急刹",
    shortLabel: "甩镜急刹",
    tuple: [0.85, 0, 0.15, 1],
    note: "极窄高速波峰，适合快节奏 8-14 帧甩镜切换",
  },
  {
    id: "smooth-ease",
    label: "平滑标准缓动",
    shortLabel: "标准缓动",
    tuple: [0.42, 0, 0.58, 1],
    note: "温和对称的展示扫视曲线",
  },
  {
    id: "linear",
    label: "匀速线性",
    shortLabel: "线性",
    tuple: [0, 0, 1, 1],
    note: "恒定速度推进，适合匀速慢推或扫列表",
  },
];

function bezierCoord(t: number, p1: number, p2: number): number {
  const mt = 1 - t;
  return 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t;
}

function bezierDeriv(t: number, p1: number, p2: number): number {
  const mt = 1 - t;
  return 3 * mt * mt * p1 + 6 * mt * t * (p2 - p1) + 3 * t * t * (1 - p2);
}

/**
 * 精确求解 Cubic-Bezier(x1, y1, x2, y2) 在输入进度 x ∈ [0, 1] 时的输出 y。
 * 采用 Newton-Raphson + 二分回退，对陡峭 S 曲线依然稳定收敛。
 */
export function solveCubicBezier(
  xInput: number,
  tuple: CubicBezierTuple
): number {
  const x = clamp01(xInput);
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const [rawX1, y1, rawX2, y2] = tuple;
  const x1 = clamp01(rawX1);
  const x2 = clamp01(rawX2);
  if (x1 === y1 && x2 === y2) return x;

  let t = x;
  for (let i = 0; i < 8; i++) {
    const err = bezierCoord(t, x1, x2) - x;
    if (Math.abs(err) < 1e-6) return bezierCoord(t, y1, y2);
    const d = bezierDeriv(t, x1, x2);
    if (Math.abs(d) < 1e-6) break;
    t = clamp01(t - err / d);
  }

  let lo = 0;
  let hi = 1;
  t = x;
  for (let i = 0; i < 16; i++) {
    const val = bezierCoord(t, x1, x2);
    if (Math.abs(val - x) < 1e-6) break;
    if (val < x) lo = t;
    else hi = t;
    t = (lo + hi) * 0.5;
  }
  return bezierCoord(t, y1, y2);
}

/** 计算 Cubic-Bezier 在进度 x 处的归一化瞬时速度 dy/dx */
export function cubicBezierVelocity(
  xInput: number,
  tuple: CubicBezierTuple
): number {
  const eps = 1e-3;
  const x0 = clamp01(xInput - eps);
  const x1 = clamp01(xInput + eps);
  if (x1 <= x0) return 0;
  return (solveCubicBezier(x1, tuple) - solveCubicBezier(x0, tuple)) / (x1 - x0);
}

export function sortKeyframes(keyframes: CameraKeyframe[]): CameraKeyframe[] {
  return [...keyframes].sort((a, b) => a.frame - b.frame);
}

export function poseFromKeyframe(kf: CameraKeyframe): SampledPose {
  return {
    fx: kf.fx,
    fy: kf.fy,
    zoom: kf.zoom,
    z: kf.z,
    rx: kf.rx,
    ry: kf.ry,
    rz: kf.rz,
    wiggleAmp: kf.wiggleAmp,
  };
}

/** 连续采样任意浮点帧的 3D 相机姿态 */
export function evaluatePoseAtFrame(
  spec: CameraWorkbenchSpec,
  frame: number
): { pose: SampledPose; segmentIndex: number } {
  const kfs = sortKeyframes(spec.keyframes);
  if (kfs.length === 0) {
    return {
      pose: { fx: 0.5, fy: 0.5, zoom: 1, z: 0, rx: 0, ry: 0, rz: 0, wiggleAmp: 0 },
      segmentIndex: 0,
    };
  }
  if (kfs.length === 1 || frame <= kfs[0].frame) {
    return { pose: poseFromKeyframe(kfs[0]), segmentIndex: 0 };
  }
  const lastIdx = kfs.length - 1;
  if (frame >= kfs[lastIdx].frame) {
    return { pose: poseFromKeyframe(kfs[lastIdx]), segmentIndex: Math.max(0, lastIdx - 1) };
  }

  let segIdx = 0;
  for (let i = 0; i < lastIdx; i++) {
    if (frame >= kfs[i].frame && frame <= kfs[i + 1].frame) {
      segIdx = i;
      break;
    }
  }

  const a = kfs[segIdx];
  const b = kfs[segIdx + 1];
  const span = Math.max(1e-4, b.frame - a.frame);
  const rawT = clamp01((frame - a.frame) / span);
  const eased = solveCubicBezier(rawT, a.bezierOut);

  return {
    segmentIndex: segIdx,
    pose: {
      fx: lerp(a.fx, b.fx, eased),
      fy: lerp(a.fy, b.fy, eased),
      zoom: lerp(a.zoom, b.zoom, eased),
      z: lerp(a.z, b.z, eased),
      rx: lerp(a.rx, b.rx, eased),
      ry: lerp(a.ry, b.ry, eased),
      rz: lerp(a.rz, b.rz, eased),
      wiggleAmp: lerp(a.wiggleAmp, b.wiggleAmp, eased),
    },
  };
}

/** 安全限制 translateZ，避免窗口穿过相机镜头造成翻转爆炸 */
export function safeTranslateZ(z: number, perspective: number): number {
  const maxSafe = Math.max(120, perspective - 140);
  return clamp(z, -2400, maxSafe);
}

/** 等效透视倍率：perspective / (perspective - z) */
export function depthScaleFactor(z: number, perspective: number): number {
  const safeZ = safeTranslateZ(z, perspective);
  return perspective / Math.max(120, perspective - safeZ);
}

export function resolveWhipRelayDirection(
  spec: CameraWorkbenchSpec,
  vxPx: number,
  vyPx: number,
  vzPx: number
): Exclude<RelayDirection, "auto"> {
  if (spec.cut.relayDirection !== "auto") return spec.cut.relayDirection;
  const ax = Math.abs(vxPx);
  const ay = Math.abs(vyPx);
  const az = Math.abs(vzPx);
  if (az > Math.max(ax, ay) * 1.15 && az > 6) {
    return vzPx >= 0 ? "push-in" : "pull-out";
  }
  if (ay > ax * 1.15 && ay > 3) {
    return vyPx >= 0 ? "down" : "up";
  }
  if (ax > 2) {
    return vxPx >= 0 ? "right" : "left";
  }
  return "left";
}

/** 计算指定帧的中心差分瞬时速度与动态模糊 */
export function sampleFrame(
  spec: CameraWorkbenchSpec,
  frame: number
): FrameSample {
  const dt = 0.5;
  const center = evaluatePoseAtFrame(spec, frame);
  const prev = evaluatePoseAtFrame(spec, Math.max(0, frame - dt)).pose;
  const next = evaluatePoseAtFrame(
    spec,
    Math.min(Math.max(0, spec.durationInFrames - 1), frame + dt)
  ).pose;
  const denom =
    Math.min(Math.max(0, spec.durationInFrames - 1), frame + dt) -
    Math.max(0, frame - dt);
  const invSpan = denom > 1e-4 ? 1 / denom : 0;

  const pScale = depthScaleFactor(center.pose.z, spec.perspective);
  const effScale = center.pose.zoom * pScale;

  // 平面平移的屏幕像素速度（px / frame）
  const dFx = (next.fx - prev.fx) * invSpan;
  const dFy = (next.fy - prev.fy) * invSpan;
  const panVx = -dFx * spec.cardWidth * effScale;
  const panVy = -dFy * spec.cardHeight * effScale;

  // 旋转在卡面外缘造成的扫动速度估算（px / frame）
  const dRx = (next.rx - prev.rx) * invSpan;
  const dRy = (next.ry - prev.ry) * invSpan;
  const dRz = (next.rz - prev.rz) * invSpan;
  const rad = Math.PI / 180;
  const rotVx = dRy * rad * (spec.cardWidth * 0.42) * effScale;
  const rotVy = dRx * rad * (spec.cardHeight * 0.36) * effScale;
  const rotVz = Math.abs(dRz) * rad * (spec.cardWidth * 0.38) * effScale;

  // 缩放与 Z 轴推进造成的径向像素速度（px / frame）
  const prevEff = prev.zoom * depthScaleFactor(prev.z, spec.perspective);
  const nextEff = next.zoom * depthScaleFactor(next.z, spec.perspective);
  const dEffScale = (nextEff - prevEff) * invSpan;
  const vzPx = dEffScale * (spec.cardWidth * 0.45);

  let vxPx = panVx + rotVx;
  let vyPx = panVy + rotVy;
  let extraRelaySpeed = 0;

  // 若启用 whip-relay，在交叠区间把双窗相对甩动速度一并纳入速度包络与快门模糊
  if (spec.cut.enabled && spec.cut.mode === "whip-relay") {
    const half = Math.max(1, spec.cut.overlapFrames / 2);
    const start = spec.cut.cutAtFrame - half;
    const end = spec.cut.cutAtFrame + half;
    if (frame >= start && frame <= end) {
      const u = clamp01((frame - start) / Math.max(1, end - start));
      const relaySlope = cubicBezierVelocity(u, [0.68, 0, 0.32, 1]);
      const dir = resolveWhipRelayDirection(spec, vxPx, vyPx, vzPx);
      const travel =
        dir === "up" || dir === "down"
          ? spec.cardHeight + spec.cut.relayGapPx
          : dir === "push-in" || dir === "pull-out"
            ? 520
            : spec.cardWidth + spec.cut.relayGapPx;
      const relayPxPerFrame = (travel / Math.max(1, spec.cut.overlapFrames)) * relaySlope;
      extraRelaySpeed = relayPxPerFrame * 0.55;
      if (dir === "left") vxPx -= relayPxPerFrame * 0.55;
      else if (dir === "right") vxPx += relayPxPerFrame * 0.55;
      else if (dir === "up") vyPx -= relayPxPerFrame * 0.55;
      else if (dir === "down") vyPx += relayPxPerFrame * 0.55;
    }
  }

  const rotSpeedPx = Math.hypot(rotVx, rotVy, rotVz);
  const speedPx = Math.hypot(vxPx, vyPx, vzPx * 0.85, rotVz * 0.7);

  // 动态模糊计算
  let blurX = 0;
  let blurY = 0;
  const suppressHardCut =
    spec.cut.enabled &&
    spec.cut.mode === "hard-cut" &&
    spec.cut.suppressBlurOnHardCut;

  if (!suppressHardCut && spec.motionBlur.mode === "velocity" && spec.motionBlur.shutterAngle > 0) {
    const shutter = spec.motionBlur.shutterAngle / 360; // 180° -> 0.5
    const dirRatio = clamp01(spec.motionBlur.directionalRatio);
    const absVx = Math.abs(vxPx);
    const absVy = Math.abs(vyPx);
    const radial = (Math.abs(vzPx) + rotVz * 0.5 + extraRelaySpeed * 0.15) * 0.42;
    const iso = (absVx + absVy) * 0.5;
    const rawX = lerp(iso, absVx, dirRatio) + radial;
    const rawY = lerp(iso, absVy, dirRatio) + radial;
    // 像素速度乘快门系数，映射为视觉舒适的 SVG stdDeviation（px）
    const gain = 0.24 * shutter;
    blurX = clamp(rawX * gain, 0, spec.motionBlur.maxBlurPx);
    blurY = clamp(rawY * gain, 0, spec.motionBlur.maxBlurPx);
    if (blurX < 0.25) blurX = 0;
    if (blurY < 0.25) blurY = 0;
  } else if (!suppressHardCut && spec.motionBlur.mode === "manual") {
    const halfW = Math.max(1, spec.motionBlur.manualWidthFrames / 2);
    const dist = Math.abs(frame - spec.cut.cutAtFrame);
    if (dist < halfW) {
      const bell = Math.pow(Math.cos((dist / halfW) * (Math.PI / 2)), 2);
      const peak = clamp(spec.motionBlur.manualPeakPx, 0, spec.motionBlur.maxBlurPx);
      const ax = Math.abs(vxPx) + Math.abs(vzPx) * 0.35 + 1;
      const ay = Math.abs(vyPx) + Math.abs(vzPx) * 0.35 + 1;
      const sum = ax + ay;
      const dirRatio = clamp01(spec.motionBlur.directionalRatio);
      blurX = peak * bell * lerp(0.8, clamp(ax / sum + 0.35, 0.2, 1), dirRatio);
      blurY = peak * bell * lerp(0.8, clamp(ay / sum + 0.35, 0.2, 1), dirRatio);
    }
  }

  return {
    frame,
    pose: center.pose,
    segmentIndex: center.segmentIndex,
    vxPx,
    vyPx,
    vzPx,
    rotSpeedPx,
    speedPx,
    blurX,
    blurY,
  };
}

/** 预计算整段运镜的速度包络与速度波峰帧 */
export function computeSpeedProfile(spec: CameraWorkbenchSpec): SpeedProfile {
  const total = Math.max(2, Math.round(spec.durationInFrames));
  const frames: FrameSample[] = [];
  let peakFrame = Math.floor(total / 2);
  let maxSpeedPx = 0;

  for (let f = 0; f < total; f++) {
    const s = sampleFrame(spec, f);
    frames.push(s);
    if (s.speedPx > maxSpeedPx) {
      maxSpeedPx = s.speedPx;
      peakFrame = f;
    }
  }

  return { frames, peakFrame, maxSpeedPx };
}

/** AE 窗口呼吸微晃 */
export function computeWiggle(
  frame: number,
  zoom: number,
  baseAmp: number,
  freq: number,
  fps: number
) {
  if (baseAmp <= 0.01) return { wx: 0, wy: 0 };
  const amp = baseAmp / Math.sqrt(Math.max(1, zoom));
  const t = (frame / Math.max(1, fps)) * freq * Math.PI * 2;
  return {
    wx: Math.sin(t) * amp,
    wy: Math.sin(t * 2) * (amp * 0.5),
  };
}
