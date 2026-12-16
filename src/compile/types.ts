import type { ClipSpec, Pose, StageSegment } from "../components/VideoStage";
import type { episodeLayout, Effect, Mark, PartId, Shot } from "../script/types";
import type {
  SampledStageFrame,
  StageCameraKeyframe,
  StageClipSpan,
  StageRenderLayer,
  StageTrack,
  StageWhipCut,
} from "./stage-pose";

export type {
  ClipSpec,
  Pose,
  SampledStageFrame,
  StageCameraKeyframe,
  StageClipSpan,
  StageRenderLayer,
  StageSegment,
  StageTrack,
  StageWhipCut,
};

export type CutTransitionKind = "enter" | "wrap" | "launch" | "whip" | "static";

export type SourceMedia = { path: string; width: number; height: number; isVideo: boolean };
export type SoundCue = { from: number; src: string; volume: number; duration: number };
export type CompiledEffect = { effect: Effect; from: number; to: number; mark?: Mark };
export type CompiledShot = {
  shot: Shot;
  from: number;
  to: number;
  start: Pose;
  end: Pose;
  transition: CutTransitionKind;
  marks: Mark[];
  clip: ClipSpec;
  effects: CompiledEffect[];
};
export type CompiledPart = {
  id: PartId;
  start: number;
  duration: number;
  shots: CompiledShot[];
  track: StageTrack;
  /** 保留摘要段落供外部巡检与旧调用方兼容 */
  segments: StageSegment[];
};
export type CompiledEpisode = {
  layout: ReturnType<typeof episodeLayout>;
  parts: CompiledPart[];
  sounds: SoundCue[];
  warnings: string[];
};
