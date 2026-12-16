export type CubicBezierTuple = [number, number, number, number];

export type CutMode =
  | "motion-swap"
  | "whip-relay"
  | "cross-dissolve-motion"
  | "hard-cut";

export type RelayDirection =
  | "auto"
  | "left"
  | "right"
  | "up"
  | "down"
  | "push-in"
  | "pull-out";

export type MotionBlurMode = "velocity" | "manual" | "off";

export type StageBackdropMode = "project-purple" | "dark-grid" | "transparent";

export type MediaSourceKind =
  | "builtin-placeholder-a"
  | "builtin-placeholder-b"
  | "builtin-ui-a"
  | "builtin-ui-b"
  | "builtin-grid"
  | "builtin-terminal"
  | "project-image"
  | "project-video"
  | "custom-url";

export type MediaSourceSpec = {
  kind: MediaSourceKind;
  /** 相对于 public/ 的路径（如 active/素材/xxx.mp4）或临时 blob:/http URL */
  src?: string;
  isVideo?: boolean;
  videoStartSec?: number;
  label?: string;
};

export type CameraKeyframe = {
  id: string;
  label: string;
  /** 关键帧所在帧号（0 .. durationInFrames - 1） */
  frame: number;
  /** 画面焦点归一化坐标（0..1） */
  fx: number;
  fy: number;
  /** 平面缩放倍率 */
  zoom: number;
  /** 真实 CSS 3D translateZ 景深推拉（px，正值靠近镜头、负值拉远） */
  z: number;
  /** 三轴旋转倾角（deg） */
  rx: number;
  ry: number;
  rz: number;
  /** 呼吸微抖动幅值 */
  wiggleAmp: number;
  /** 从当前关键帧过渡到下一关键帧的 Cubic-Bezier 曲线 [x1, y1, x2, y2] */
  bezierOut: CubicBezierTuple;
};

export type CutOnMotionSpec = {
  /** 开启双画面切镜（Shot A → Shot B）；关闭时为单画面纯 3D 运镜 */
  enabled: boolean;
  mode: CutMode;
  /** 切镜发生的中心帧号 */
  cutAtFrame: number;
  /** whip-relay 双窗交叠接力总帧数 */
  overlapFrames: number;
  /** cross-dissolve-motion 短叠化总帧数 */
  dissolveFrames: number;
  /** motion-swap / cross-dissolve 中画面 B 切入时的焦点惯性衔接偏移（归一化 -0.4..0.4） */
  relayOffsetX: number;
  relayOffsetY: number;
  /** 画面 B 焦点惯性偏移衰减归零的帧数 */
  relayDecayFrames: number;
  /** whip-relay 接力运动方向（auto 表示自动跟随切点处的相机速度方向） */
  relayDirection: RelayDirection;
  /** whip-relay 双窗间距（px） */
  relayGapPx: number;
  /** hard-cut 对照模式下是否抑制切点附加模糊（默认 true，便于对照） */
  suppressBlurOnHardCut: boolean;
};

export type MotionBlurSpec = {
  mode: MotionBlurMode;
  /** AE 风格快门角度（0..360，180 为经典电影快门） */
  shutterAngle: number;
  /** 动态模糊单轴上限（px） */
  maxBlurPx: number;
  /** 方向性比例（0=各向同性，1=完全按 X/Y 速度分量拆轴） */
  directionalRatio: number;
  /** 手动模式下的模糊峰值（px） */
  manualPeakPx: number;
  /** 手动模式下以切点为中心的模糊覆盖帧宽 */
  manualWidthFrames: number;
};

export type ShadowSpec = {
  enabled: boolean;
  offsetX: number;
  offsetY: number;
  blur: number;
  opacity: number;
};

export type OverlayGuidesSpec = {
  showSafeArea: boolean;
  showFocusBox: boolean;
  showSubtitleBand: boolean;
  showHud: boolean;
};

export type CameraWorkbenchSpec = {
  fps: number;
  durationInFrames: number;
  cardWidth: number;
  cardHeight: number;
  /** CSS perspective 焦距（px，600..2800） */
  perspective: number;
  /** 透视光轴原点（默认绿色视觉重心锚点 540, 840） */
  originX: number;
  originY: number;
  wiggleFreq: number;
  backdrop: StageBackdropMode;
  shadow: ShadowSpec;
  keyframes: CameraKeyframe[];
  cut: CutOnMotionSpec;
  motionBlur: MotionBlurSpec;
  shotA: MediaSourceSpec;
  shotB: MediaSourceSpec;
};

export type CameraPresetProtocol = {
  schemaVersion: "camera-workbench/v1";
  presetId: string;
  name: string;
  usageNote: string;
  tags: string[];
  updatedAt: string;
  telemetry?: {
    durationSec: number;
    keyframeCount: number;
    velocityPeakFrame: number;
    velocityPeakPxPerFrame: number;
    cutVelocityRatio: number | null;
  };
  spec: CameraWorkbenchSpec;
};

export type SampledPose = {
  fx: number;
  fy: number;
  zoom: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  wiggleAmp: number;
};

export type FrameSample = {
  frame: number;
  pose: SampledPose;
  segmentIndex: number;
  /** 估计的像素级瞬时速度分量（px / frame） */
  vxPx: number;
  vyPx: number;
  vzPx: number;
  rotSpeedPx: number;
  /** 综合瞬时运动速度标量（px / frame） */
  speedPx: number;
  blurX: number;
  blurY: number;
};

export type SpeedProfile = {
  frames: FrameSample[];
  peakFrame: number;
  maxSpeedPx: number;
};
