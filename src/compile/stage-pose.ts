import { AE_EASE, FRAME, STAGE_OPTICS, TIMING, type CubicBezierTuple } from "./rules";
import type { ClipSpec, Pose, StageSegment } from "./types";

export const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
export const clamp01 = (t: number) => clamp(t, 0, 1);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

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
 * 与 src/workbench/math.ts 同源：Newton-Raphson 迭代 + 二分回退。
 */
export function solveCubicBezier(xInput: number, tuple: CubicBezierTuple): number {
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

export const mixPose = (a: Pose, b: Pose, t: number): Pose => ({
  fx: lerp(a.fx, b.fx, t),
  fy: lerp(a.fy, b.fy, t),
  zoom: lerp(a.zoom, b.zoom, t),
  ...(a.z !== undefined || b.z !== undefined ? { z: lerp(a.z ?? 0, b.z ?? 0, t) } : {}),
  rx: lerp(a.rx, b.rx, t),
  ry: lerp(a.ry, b.ry, t),
  rz: lerp(a.rz, b.rz, t),
});

/** 安全钳制 translateZ，防止窗口越过 50mm 摄像机近平面造成透视翻转 */
export function safeTranslateZ(z: number, perspective = STAGE_OPTICS.perspective): number {
  const maxSafe = Math.max(120, perspective - 140);
  return clamp(z, -2400, maxSafe);
}

/**
 * 将 Pose 的等效倍率 zoom（及可选附加 z）换算为 AE 50mm 摄像机下的物理 Z 轴推进量 tz。
 * 公式：effZoom = P / (P - tz)  =>  tz = P * (1 - 1 / effZoom)。
 */
export function poseToDepth(pose: Pose, perspective = STAGE_OPTICS.perspective) {
  const zOffset = pose.z ?? 0;
  const depthFromZ = perspective / Math.max(120, perspective - safeTranslateZ(zOffset, perspective));
  const targetEffZoom = Math.max(0.25, pose.zoom * depthFromZ);
  const rawZ = perspective * (1 - 1 / targetEffZoom);
  const tz = safeTranslateZ(rawZ, perspective);
  const achievedZoom = perspective / Math.max(120, perspective - tz);
  const residualScale = targetEffZoom / achievedZoom;
  return { effZoom: targetEffZoom, tz, residualScale };
}

/* ---------------- AE 双轨解耦舞台数据结构（ClipTrack + CameraTrack） ---------------- */

export type StageClipSpan = {
  from: number;
  to: number;
  clip: ClipSpec;
};

export type StageCameraKeyframe = {
  frame: number;
  pose: Pose;
  /** 段首纯 2D 屏幕水平滑入偏移（AE M1: 0→15f） */
  extraDx?: number;
  /** 当前关键帧到下一关键帧的 AE Temporal Ease 贝塞尔曲线 */
  bezierOut: CubicBezierTuple;
  /** 是否允许此区间按瞬时速度生成 180° 快门模糊（密字阅读巡航段设为 false 保锐利） */
  allowBlur: boolean;
  /** 切点当帧相机机位重置标记（Mode B）：速度差分不跨此帧采样，避免把机位跳变误算成单帧暴冲模糊 */
  hardCut?: boolean;
};

export type StageWhipCut = {
  cutFrame: number;
  leadFrames: number;
  trailFrames: number;
  direction: "left" | "right";
  gapPx: number;
  fromClip: ClipSpec;
  fromPose: Pose;
  toClip: ClipSpec;
  toPose: Pose;
};

export type StageTrack = {
  duration: number;
  clips: StageClipSpan[];
  keyframes: StageCameraKeyframe[];
  whips: StageWhipCut[];
};

export type StageRenderLayer = {
  key: string;
  clip: ClipSpec;
  pose: Pose;
  /** 3D 舞台内的水平附加位移（如 Hook 开场滑入） */
  extraDx: number;
  /** 1080×1920 视口层的整窗同向接力滑切偏移（px） */
  viewportDx: number;
  opacity: number;
};

export type SampledStageFrame = {
  layers: StageRenderLayer[];
  primaryPose: Pose;
  blurX: number;
  blurY: number;
};

/** 在连续相机关键帧轨道上采样任意浮点帧的 3D 姿态 */
export function evaluateCameraKeyframes(
  keyframes: StageCameraKeyframe[],
  frame: number,
): { pose: Pose; extraDx: number; allowBlur: boolean } {
  if (keyframes.length === 0) {
    return {
      pose: { fx: 0.5, fy: 0.35, zoom: 1, rx: 0, ry: 0, rz: 0 },
      extraDx: 0,
      allowBlur: false,
    };
  }
  if (keyframes.length === 1 || frame <= keyframes[0].frame) {
    const first = keyframes[0];
    return { pose: first.pose, extraDx: first.extraDx ?? 0, allowBlur: first.allowBlur };
  }
  const lastIdx = keyframes.length - 1;
  if (frame >= keyframes[lastIdx].frame) {
    const last = keyframes[lastIdx];
    return { pose: last.pose, extraDx: last.extraDx ?? 0, allowBlur: false };
  }

  let segIdx = 0;
  for (let i = 0; i < lastIdx; i++) {
    if (frame >= keyframes[i].frame && frame < keyframes[i + 1].frame) {
      segIdx = i;
    }
  }
  const a = keyframes[segIdx];
  const b = keyframes[segIdx + 1];
  const span = Math.max(1e-4, b.frame - a.frame);
  const rawT = clamp01((frame - a.frame) / span);
  const eased = solveCubicBezier(rawT, a.bezierOut);

  return {
    pose: mixPose(a.pose, b.pose, eased),
    extraDx: lerp(a.extraDx ?? 0, b.extraDx ?? 0, eased),
    allowBlur: a.allowBlur,
  };
}

/** 根据帧间瞬时屏幕像素速度计算 180° 快门方向动态模糊（低于死区或阅读段自动归零） */
export function velocityToShutterBlur(
  vxPx: number,
  vyPx: number,
  vzPx: number,
  rotVzPx: number,
  allowBlur: boolean,
): { blurX: number; blurY: number } {
  if (!allowBlur || STAGE_OPTICS.shutterAngle <= 0) {
    return { blurX: 0, blurY: 0 };
  }
  const radial = (Math.abs(vzPx) + rotVzPx * 0.45) * 0.36;
  const rawX = Math.abs(vxPx) + radial;
  const rawY = Math.abs(vyPx) + radial;
  const speed = Math.hypot(rawX, rawY);
  if (speed <= STAGE_OPTICS.blurDeadzonePx) {
    return { blurX: 0, blurY: 0 };
  }
  const excessRatio = (speed - STAGE_OPTICS.blurDeadzonePx) / speed;
  const shutterGain = 0.22 * (STAGE_OPTICS.shutterAngle / 360);
  const blurX = clamp(rawX * excessRatio * shutterGain, 0, STAGE_OPTICS.maxBlurPx);
  const blurY = clamp(rawY * excessRatio * shutterGain, 0, STAGE_OPTICS.maxBlurPx);
  return {
    blurX: blurX < 0.25 ? 0 : blurX,
    blurY: blurY < 0.25 ? 0 : blurY,
  };
}

/** 采样 AE 双轨解耦舞台在指定帧的渲染图层、姿态与速度驱动快门模糊 */
export function sampleStageTrack(
  track: StageTrack,
  frame: number,
  cardWidth = FRAME.cardWidth,
  defaultCardHeight = 1361,
): SampledStageFrame {
  const maxFrame = Math.max(0, track.duration - 1);
  const activeWhip = track.whips.find(
    (w) => frame >= w.cutFrame - w.leadFrames && frame < w.cutFrame + w.trailFrames,
  );

  if (activeWhip) {
    const start = activeWhip.cutFrame - activeWhip.leadFrames;
    const end = activeWhip.cutFrame + activeWhip.trailFrames;
    const span = Math.max(1, end - start);
    const u = clamp01((frame - start) / span);
    const e = solveCubicBezier(u, AE_EASE.whipRelay);
    const ePrev = solveCubicBezier(clamp01((frame - 0.5 - start) / span), AE_EASE.whipRelay);
    const eNext = solveCubicBezier(clamp01((frame + 0.5 - start) / span), AE_EASE.whipRelay);

    const dirSign = activeWhip.direction === "right" ? 1 : -1;
    const travelPx = dirSign * (FRAME.width + activeWhip.gapPx);
    const vxPx = travelPx * (eNext - ePrev);
    const { blurX, blurY } = velocityToShutterBlur(vxPx, 0, 0, 0, true);
    const primaryPose = frame < activeWhip.cutFrame ? activeWhip.fromPose : activeWhip.toPose;

    return {
      primaryPose,
      blurX,
      blurY,
      layers: [
        {
          key: `${activeWhip.fromClip.id}-whip-out`,
          clip: activeWhip.fromClip,
          pose: activeWhip.fromPose,
          extraDx: 0,
          viewportDx: travelPx * e,
          opacity: 1,
        },
        {
          key: `${activeWhip.toClip.id}-whip-in`,
          clip: activeWhip.toClip,
          pose: activeWhip.toPose,
          extraDx: 0,
          viewportDx: -travelPx * (1 - e),
          opacity: 1,
        },
      ],
    };
  }

  const clipSpan =
    track.clips.find((c) => frame >= c.from && frame < c.to) ??
    track.clips[track.clips.length - 1];
  const activeClip = clipSpan.clip;
  const cardHeight = activeClip.cardHeight ?? defaultCardHeight;

  const center = evaluateCameraKeyframes(track.keyframes, frame);
  let minSampleFrame = 0;
  let maxSampleFrame = maxFrame;
  for (const kf of track.keyframes) {
    if (!kf.hardCut) continue;
    if (kf.frame <= frame) minSampleFrame = Math.max(minSampleFrame, kf.frame);
    if (kf.frame > frame) maxSampleFrame = Math.min(maxSampleFrame, kf.frame - 1e-3);
  }
  const tPrev = Math.max(minSampleFrame, frame - 0.5);
  const tNext = Math.min(maxSampleFrame, frame + 0.5);
  const dt = tNext - tPrev;
  const invDt = dt > 1e-4 ? 1 / dt : 0;

  let blurX = 0;
  let blurY = 0;
  if (center.allowBlur && invDt > 0) {
    const prev = evaluateCameraKeyframes(track.keyframes, tPrev);
    const next = evaluateCameraKeyframes(track.keyframes, tNext);
    const { effZoom } = poseToDepth(center.pose);
    const prevZoom = poseToDepth(prev.pose).effZoom;
    const nextZoom = poseToDepth(next.pose).effZoom;

    const panVx = -(next.pose.fx - prev.pose.fx) * invDt * cardWidth * effZoom + (next.extraDx - prev.extraDx) * invDt;
    const panVy = -(next.pose.fy - prev.pose.fy) * invDt * cardHeight * effZoom;
    const rad = Math.PI / 180;
    const rotVx = (next.pose.ry - prev.pose.ry) * invDt * rad * (cardWidth * 0.42) * effZoom;
    const rotVy = (next.pose.rx - prev.pose.rx) * invDt * rad * (cardHeight * 0.36) * effZoom;
    const rotVz = Math.abs(next.pose.rz - prev.pose.rz) * invDt * rad * (cardWidth * 0.38) * effZoom;
    const vzPx = (nextZoom - prevZoom) * invDt * (cardWidth * 0.45);

    const blur = velocityToShutterBlur(panVx + rotVx, panVy + rotVy, vzPx, rotVz, true);
    blurX = blur.blurX;
    blurY = blur.blurY;
  }

  return {
    primaryPose: center.pose,
    blurX,
    blurY,
    layers: [
      {
        key: `${activeClip.id}-main`,
        clip: activeClip,
        pose: center.pose,
        extraDx: center.extraDx,
        viewportDx: 0,
        opacity: 1,
      },
    ],
  };
}

/* ---------------- Legacy StageSegment 兼容采样（供历史手写 Demo 复用 AE 曲线与快门） ---------------- */

function evalSegmentRaw(seg: StageSegment, frame: number) {
  if (seg.kind === "enter") {
    const p = clamp01((frame - seg.from) / Math.max(1, seg.to - seg.from));
    const e = solveCubicBezier(p, AE_EASE.enterWhip);
    return {
      activeClip: seg.clip,
      pose: {
        ...seg.target,
        zoom: lerp((seg.fromScale ?? 0.85) * seg.target.zoom, seg.target.zoom, e),
      },
      extraDx: lerp(seg.fromDx ?? TIMING.enterDx, 0, e),
      extraRy: 0,
      opacity: 1,
      allowBlur: true,
    };
  }
  if (seg.kind === "hold") {
    return {
      activeClip: seg.clip,
      pose: seg.pose,
      extraDx: 0,
      extraRy: 0,
      opacity: 1,
      allowBlur: false,
    };
  }
  if (seg.kind === "showcase") {
    const raw = clamp01((frame - seg.from) / Math.max(1, seg.to - seg.from));
    const curve = seg.easing === "decel" ? AE_EASE.fastOut : AE_EASE.f9;
    const p = solveCubicBezier(raw, curve);
    const arc = Math.sin(Math.PI * p);
    const base = mixPose(seg.start, seg.end, p);
    return {
      activeClip: seg.clip,
      pose: {
        ...base,
        zoom: Math.max(0.8, base.zoom + (seg.zoomDip ?? 0) * arc),
        rx: base.rx + (seg.rxDip ?? 0) * arc,
      },
      extraDx: 0,
      extraRy: 0,
      opacity: 1,
      allowBlur: false,
    };
  }

  const rawT = clamp01((frame - seg.from) / Math.max(1, seg.to - seg.from));
  const eased = solveCubicBezier(rawT, AE_EASE.f9);
  const swapped = rawT >= 0.5;
  return {
    activeClip: swapped ? seg.toClip : seg.fromClip,
    pose: mixPose(seg.start, seg.end, eased),
    extraDx: 0,
    extraRy: 0,
    opacity: 1,
    allowBlur: (seg.maxBlur ?? 1) > 0,
  };
}

export function sampleStage(seg: StageSegment, frame: number) {
  const center = evalSegmentRaw(seg, frame);
  let blurX = 0;
  let blurY = 0;
  if (center.allowBlur) {
    const prev = evalSegmentRaw(seg, Math.max(seg.from, frame - 0.5));
    const next = evalSegmentRaw(seg, Math.min(seg.to, frame + 0.5));
    const dt = Math.min(seg.to, frame + 0.5) - Math.max(seg.from, frame - 0.5);
    if (dt > 1e-4) {
      const invDt = 1 / dt;
      const cardW = FRAME.cardWidth;
      const cardH = center.activeClip.cardHeight ?? 1361;
      const { effZoom } = poseToDepth(center.pose);
      const vx = -(next.pose.fx - prev.pose.fx) * invDt * cardW * effZoom + (next.extraDx - prev.extraDx) * invDt;
      const vy = -(next.pose.fy - prev.pose.fy) * invDt * cardH * effZoom;
      const vz = (next.pose.zoom - prev.pose.zoom) * invDt * (cardW * 0.45);
      const b = velocityToShutterBlur(vx, vy, vz, 0, true);
      blurX = b.blurX;
      blurY = b.blurY;
    }
  }
  return {
    activeClip: center.activeClip,
    pose: center.pose,
    extraDx: center.extraDx,
    extraRy: center.extraRy,
    opacity: center.opacity,
    blurX,
    blurY,
  };
}
