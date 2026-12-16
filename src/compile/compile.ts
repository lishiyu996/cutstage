import {
  episodeLayout,
  MARKS_VERSION,
  shotRanges,
  type Effect,
  type EpisodeScript,
  type Mark,
  type MarksFile,
  type VoiceTimeline,
} from "../script/types";
import { AE_EASE, CAMERA, EFFECT, FRAME, SAFE_AREA, SOUND, TIMING, type CubicBezierTuple } from "./rules";
import { evaluateCameraKeyframes, lerp, sampleStageTrack, type StageCameraKeyframe } from "./stage-pose";
import type {
  ClipSpec,
  CompiledEffect,
  CompiledEpisode,
  CompiledPart,
  CutTransitionKind,
  Pose,
  SoundCue,
  SourceMedia,
} from "./types";

const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const cardHeight = (width: number, height: number) => (FRAME.cardWidth * height) / width;
const isBox = (mark: Mark): mark is Mark & { w: number; h: number } =>
  mark.kind === "box" && (mark.w ?? 0) > 0 && (mark.h ?? 0) > 0;

const needsBox = ({ type }: Effect) =>
  type === "highlight-box" || type === "spotlight" || type === "highlighter";

const isForegroundPopup = ({ type }: Effect) =>
  type === "bubble" || type === "pop-cards" || type === "sticker";

const focus = (mark?: Mark) =>
  mark
    ? { fx: mark.x + (isBox(mark) ? mark.w / 2 : 0), fy: mark.y + (isBox(mark) ? mark.h / 2 : 0) }
    : CAMERA.fallback;

function effectBox(mark: Mark, padding: number) {
  if (!isBox(mark)) return;
  const x = clamp(mark.x - mark.w * padding);
  const y = clamp(mark.y - mark.h * padding);
  return {
    x,
    y,
    w: clamp(mark.x + mark.w * (1 + padding)) - x,
    h: clamp(mark.y + mark.h * (1 + padding)) - y,
  };
}

function applyClipEffect(clip: ClipSpec, { effect, from, to, mark }: CompiledEffect) {
  const tracks = clip.effectTracks!;
  if (effect.type === "dim") {
    tracks.dimOverlay.push({ fromFrame: from, toFrame: to, opacity: EFFECT.dim.opacity });
    return;
  }
  if (effect.type === "blur-region") {
    tracks.blurRegion ??= [];
    tracks.blurRegion.push({
      x: clamp(effect.rect.x),
      y: clamp(effect.rect.y),
      w: clamp(effect.rect.w),
      h: clamp(effect.rect.h),
      fromFrame: from,
      toFrame: to,
      blurPx: effect.blurPx ?? 18,
    });
    return;
  }
  if (!mark) return;
  if (effect.type === "highlighter") {
    const box = effectBox(mark, 0)!;
    const { sweepFrames, color, underlineColor } = EFFECT.highlighter;
    tracks.highlighter.push({ ...box, fromFrame: from, sweepFrames, color, underlineColor });
  }
  if (effect.type === "spotlight" || effect.type === "highlight-box") {
    const { padding, opacity, boxOpacity, borderColor } = EFFECT.spotlight;
    tracks.spotlight.push({
      ...effectBox(mark, padding)!,
      fromFrame: from,
      dimOpacity: effect.type === "spotlight" ? opacity : boxOpacity,
      borderColor,
    });
  }
}

export function compileEpisode(
  script: EpisodeScript,
  marksFile: MarksFile,
  timeline: VoiceTimeline,
  media: Record<string, SourceMedia>,
): CompiledEpisode {
  if (marksFile.version !== MARKS_VERSION || marksFile.fps !== timeline.fps) {
    throw new Error("重点标记版本或帧率与口播时间轴不匹配");
  }
  const layout = episodeLayout(timeline, script);
  const result: CompiledEpisode = { layout, parts: [], sounds: [], warnings: [] };
  let tiltIndex = 0;

  for (const [part, partStart] of [
    [script.hook, layout.hookStart],
    [script.body, layout.bodyStart],
  ] as const) {
    const voice = timeline.parts.find(({ id }) => id === part.voice)!;
    const ranges = shotRanges(part.shots, voice, script);
    const partDuration = ranges.at(-1)?.to ?? voice.durationFrames;

    const compiled: CompiledPart = {
      id: part.voice,
      start: partStart,
      duration: partDuration,
      shots: [],
      track: { duration: partDuration, clips: [], keyframes: [], whips: [] },
      segments: [],
    };
    result.parts.push(compiled);

    const addSound = (from: number, sound: Omit<SoundCue, "from">) => {
      result.sounds.push({ ...sound, from: partStart + from });
    };

    const keyframes = compiled.track.keyframes;
    let motionFloor = 0;

    const appendKeyframe = (
      frame: number,
      pose: Pose,
      bezierOut: CubicBezierTuple,
      allowBlur: boolean,
      options?: { extraDx?: number; hardCut?: boolean },
    ) => {
      const kf: StageCameraKeyframe = {
        frame,
        pose,
        bezierOut,
        allowBlur,
        ...(options?.extraDx ? { extraDx: options.extraDx } : {}),
        ...(options?.hardCut ? { hardCut: true } : {}),
      };
      const prev = keyframes.at(-1);
      if (prev && Math.abs(prev.frame - frame) < 1e-4 && !options?.hardCut) {
        keyframes[keyframes.length - 1] = kf;
      } else {
        keyframes.push(kf);
      }
    };

    /** 在 targetFrame 处采样当前轨道姿态并截断后续未锁定尾帧，保证提前起势（wrap/whip）C0 零跳变衔接 */
    const truncateAndAnchorAt = (
      targetFrame: number,
      bezierOut: CubicBezierTuple,
      allowBlur: boolean,
    ): Pose => {
      const tail = keyframes.at(-1);
      if (tail && Math.abs(tail.frame - targetFrame) < 1e-4 && tail.hardCut) {
        tail.bezierOut = bezierOut;
        tail.allowBlur = allowBlur;
        return tail.pose;
      }
      const sampled = evaluateCameraKeyframes(keyframes, targetFrame);
      while (keyframes.length > 0 && keyframes[keyframes.length - 1].frame >= targetFrame - 1e-4) {
        keyframes.pop();
      }
      appendKeyframe(targetFrame, sampled.pose, bezierOut, allowBlur, {
        extraDx: sampled.extraDx,
      });
      return sampled.pose;
    };

    for (let idx = 0; idx < ranges.length; idx++) {
      const { shot, from, to } = ranges[idx];
      const nextShot = ranges[idx + 1]?.shot;
      if (to <= from) throw new Error(`${shot.id} 镜头区间无效：[${from}, ${to})`);

      const source = media[shot.source];
      if (!source || !(source.width > 0 && source.height > 0)) {
        throw new Error(`缺少素材尺寸：${shot.source}`);
      }
      const height = cardHeight(source.width, source.height);
      const warn = (message: string) => result.warnings.push(`${shot.id} ${message}`);
      const marks = marksFile.marks
        .filter(
          (mark) => mark.shot === shot.id && mark.frame >= partStart + from && mark.frame < partStart + to,
        )
        .sort((a, b) => a.frame - b.frame);

      const effects: CompiledEffect[] = (shot.effects ?? [])
        .flatMap((effect) => {
          const index = effect.atCue ?? shot.startCue;
          const cue = voice.cues.find((c) => c.index === index);
          if (!cue) {
            warn(`${effect.type} 找不到触发句 ${index}`);
            return [];
          }
          let trigger =
            effect.type === "blur-region" && effect.atCue === undefined ? from : cue.startFrame;
          let end = to;
          let mark: Mark | undefined;
          if (needsBox(effect)) {
            const absoluteCue = partStart + trigger;
            mark = marks
              .filter(isBox)
              .reduce<Mark | undefined>(
                (nearest, candidate) =>
                  !nearest ||
                  Math.abs(candidate.frame - absoluteCue) < Math.abs(nearest.frame - absoluteCue)
                    ? candidate
                    : nearest,
                undefined,
              );
            if (!mark) warn(`${effect.type} 找不到框标记`);
            trigger +=
              effect.type === "highlighter" ? EFFECT.highlighter.delay : EFFECT.spotlight.delay;
          }
          if (effect.type === "dim") trigger += EFFECT.dim.delay;
          if (effect.type === "bubble") trigger += EFFECT.bubble.delay;
          if (
            (effect.type === "dim" || effect.type === "pop-cards" || effect.type === "blur-region") &&
            effect.untilCue !== undefined
          ) {
            const endCue = voice.cues.find((c) => c.index === effect.untilCue);
            if (endCue) end = Math.min(to, endCue.endFrame);
            else warn(`${effect.type} 找不到结束句 ${effect.untilCue}`);
          }
          if (trigger >= end) {
            warn(`${effect.type} 触发已超出效果区间`);
            return [];
          }
          return [{ effect, from: Math.max(from, trigger), to: end, mark }];
        })
        .sort((a, b) => a.from - b.from);

      if (!marks.length) warn("镜头标记缺失，使用默认焦点 (0.5, 0.35)");
      const first = marks[0];
      const last = marks.at(-1);
      const rawZoom = (mark: Mark & { w: number; h: number }) =>
        Math.min(
          (FRAME.width * CAMERA.boxWidthRatio) / (FRAME.cardWidth * mark.w),
          CAMERA.boxHeight / (height * mark.h),
        );
      const fitZoom = (mark: Mark & { w: number; h: number }) => {
        const raw = rawZoom(mark);
        const minZoom = shot.fitWindow ? 0.72 : CAMERA.minZoom;
        const zoom = clamp(raw, minZoom, CAMERA.maxZoom);
        if (zoom !== raw) warn(`zoom 被钳制：${raw.toFixed(3)} → ${zoom}`);
        return zoom;
      };

      const previous = compiled.shots.at(-1);
      const prevEndRy = previous ? previous.end.ry : 0;

      const overview = shot.camera === "3d-overview";
      const sweep3d = shot.camera === "3d-sweep";
      const sweep = sweep3d || shot.camera === "2d-sweep";
      const boxEffectCount = effects.filter(({ effect }) => needsBox(effect)).length;
      if (!sweep && marks.length > 1 && boxEffectCount <= 1) warn("推近镜头应只有一个重点");

      // AE 3D 姿态选择规则：禁止在短过渡内正负 ry 对撞；若上一镜仍带 >3° 倾角则优先顺接同侧
      let tilt = 0;
      if (overview || sweep3d) {
        if (Math.abs(prevEndRy) > 3) {
          tilt = prevEndRy > 0 ? 0 : 1;
        } else {
          tilt = tiltIndex++ % CAMERA.overview.length;
        }
      }

      const shotDuration = to - from;
      const hasPopupOrHighlight = effects.some(
        ({ effect }) => isForegroundPopup(effect) || needsBox(effect),
      );
      const nextIs3d =
        nextShot?.camera === "3d-overview" || nextShot?.camera === "3d-sweep";

      let start: Pose;
      let end: Pose;
      if (sweep) {
        const origin = focus(first);
        const destination =
          marks.length > 1
            ? focus(last)
            : { ...origin, fy: clamp(origin.fy + CAMERA.sweepFallbackDy) };
        const zoom = sweep3d
          ? CAMERA.sweepZoom
          : first && isBox(first)
            ? fitZoom(first)
            : CAMERA.pointZoom;
        start = { ...origin, zoom, ...(sweep3d ? CAMERA.sweep[tilt] : CAMERA.flat) };
        // 若时长充裕（>=48f）且下一镜仍为 3D 镜头，允许走 AE C6 长弧慢转（< 1°/f）；否则温和回正至 0° 为后续 2D 镜头铺平
        const sweepEndAngles =
          sweep3d && nextIs3d && shotDuration >= TIMING.minLongTurnFrames + 15
            ? CAMERA.sweepCounter[tilt]
            : CAMERA.sweepEnd;
        end = {
          ...destination,
          zoom: sweep3d ? zoom + CAMERA.sweepZoomDelta : zoom,
          ...(sweep3d ? sweepEndAngles : CAMERA.flat),
        };
      } else {
        let target = focus(first);
        if (overview && marks.length) {
          target = {
            fx: marks.reduce((sum, mark) => sum + focus(mark).fx, 0) / marks.length,
            fy: marks.reduce((sum, mark) => sum + focus(mark).fy, 0) / marks.length,
          };
        }
        const zoom = overview
          ? CAMERA.overviewZoom
          : first && isBox(first)
            ? fitZoom(first)
            : CAMERA.pointZoom;
        start = { ...target, zoom, ...(overview ? CAMERA.overview[tilt] : CAMERA.flat) };
        const shouldMicroDrift = !hasPopupOrHighlight && !shot.freeze && shotDuration >= 45;
        end = {
          ...start,
          zoom: shouldMicroDrift ? Math.min(start.zoom + CAMERA.driftZoom, CAMERA.maxZoom) : start.zoom,
        };
      }

      if (first && isBox(first) && shot.camera !== "3d-overview") {
        const checkPose = sweep ? start : end;
        const left = FRAME.anchorX + (first.x - checkPose.fx) * FRAME.cardWidth * checkPose.zoom;
        const right = left + first.w * FRAME.cardWidth * checkPose.zoom;
        const top = FRAME.anchorY + (first.y - checkPose.fy) * height * checkPose.zoom;
        const bottom = top + first.h * height * checkPose.zoom;
        if (
          left < SAFE_AREA.left - 1 ||
          right > SAFE_AREA.right + 1 ||
          top < SAFE_AREA.top - 1 ||
          bottom > FRAME.usableBottom + 1
        ) {
          warn(
            `重点框投影 [${Math.round(left)}–${Math.round(right)}, ${Math.round(top)}–${Math.round(bottom)}] 超出安全区 [${SAFE_AREA.left}–${SAFE_AREA.right}, ${SAFE_AREA.top}–${FRAME.usableBottom}]，请紧贴目标元素缩小框范围`,
          );
        }
      }

      const clip: ClipSpec = {
        id: shot.id,
        src: `active/${source.path}`,
        isImage: !source.isVideo,
        freeze: shot.freeze,
        videoStartSec: shot.sourceStart,
        stageBaseFrame: from,
        cardHeight: height,
        effectTracks: { spotlight: [], highlighter: [], dimOverlay: [], blurRegion: [] },
      };
      effects.forEach((effect) => applyClipEffect(clip, effect));

      // 下层素材剪辑轨：按口播切点帧硬切拼接，0 位移、0 假模糊
      compiled.track.clips.push({ from, to, clip });

      // 上层 3D 摄像机轨：按 AE 4 种切镜/运镜模式解耦排布关键帧
      let transition: CutTransitionKind = "enter";
      let landFrame = from;
      const isSeamless = Boolean(previous && shot.seamless && previous.shot.source === shot.source);

      if (!previous) {
        transition = "enter";
        if (part.voice === "voice-hook") {
          // AE 预合成 1 M1 (0→15f)：保持首镜 3D 姿态从右侧做纯 2D 水平急入超长阻尼滑入
          const enterEnd = Math.min(to, TIMING.hookEnter);
          appendKeyframe(0, start, AE_EASE.enterWhip, true, { extraDx: TIMING.enterDx });
          appendKeyframe(enterEnd, start, AE_EASE.f9, false);
          landFrame = enterEnd;
        } else {
          // 紧接片头收走（或 Hook 结束），零停顿从正平全景用 F9 推入正片首镜
          const launchEnd = Math.min(to, TIMING.bodyLaunch);
          const launchStartPose: Pose = {
            fx: lerp(0.5, start.fx, 0.5),
            fy: lerp(0.44, start.fy, 0.5),
            zoom: Math.max(0.94, Math.min(1.06, start.zoom * CAMERA.launchZoomRatio)),
            rx: 0,
            ry: 0,
            rz: 0,
          };
          appendKeyframe(0, launchStartPose, AE_EASE.f9, true);
          appendKeyframe(launchEnd, start, AE_EASE.f9, false);
          landFrame = launchEnd;
        }
        addSound(0, SOUND.move);
      } else {
        const sameSource = previous.shot.source === shot.source;
        const prevPoseAtCut = evaluateCameraKeyframes(keyframes, from).pose;
        const poseDelta =
          Math.hypot(start.fx - prevPoseAtCut.fx, start.fy - prevPoseAtCut.fy) +
          Math.abs(start.zoom - prevPoseAtCut.zoom) * 0.35 +
          (Math.abs(start.rx - prevPoseAtCut.rx) + Math.abs(start.ry - prevPoseAtCut.ry)) / 35;

        if (sameSource && !sweep && poseDelta < 0.03) {
          // 模式 D：同画面微跳剪（AE C1/C10）—— 相机完全静止，0 模糊、0 切镜音效
          transition = "static";
          start = prevPoseAtCut;
          end = prevPoseAtCut;
          truncateAndAnchorAt(from, AE_EASE.f9, false);
          landFrame = from;
        } else if (sameSource || isSeamless) {
          // 模式 A：同窗跨切点运动包切（AE C2/C7/C8）—— 提前 4f 起势，17f F9 连续运镜包住硬切点
          transition = "wrap";
          const maxLead = Math.max(0, Math.floor((from - motionFloor) * 0.6));
          const lead = Math.min(TIMING.wrapLead, maxLead);
          const trail = isSeamless ? TIMING.seamlessTrail : TIMING.wrapTrail;
          const wrapStart = from - lead;
          const wrapEnd = Math.min(to, from + trail);
          truncateAndAnchorAt(wrapStart, AE_EASE.f9, !isSeamless);
          appendKeyframe(wrapEnd, start, AE_EASE.f9, false);
          landFrame = wrapEnd;
          if (!isSeamless) addSound(from, SOUND.move);
        } else if (shot.freeze || previous.shot.freeze || overview || sweep3d) {
          // 模式 B：切点即起势推近 / 2D→3D 展开 / 切点起航长弧扫视（AE C5/C6/C11/M9）
          transition = "launch";
          truncateAndAnchorAt(from, AE_EASE.f9, false);
          if (sweep3d) {
            appendKeyframe(from, start, AE_EASE.f9, false, { hardCut: true });
            landFrame = from;
          } else if (overview) {
            const unfoldEnd = Math.min(to, from + TIMING.unfold3d);
            const flatOrigin: Pose = {
              fx: start.fx,
              fy: start.fy,
              zoom: Math.max(0.94, start.zoom * 0.9),
              rx: 0,
              ry: 0,
              rz: 0,
            };
            appendKeyframe(from, flatOrigin, AE_EASE.f9, true, { hardCut: true });
            appendKeyframe(unfoldEnd, start, AE_EASE.f9, false);
            landFrame = unfoldEnd;
          } else {
            const pushEnd = Math.min(to, from + TIMING.launchPush);
            const wideOrigin: Pose = {
              ...start,
              zoom: Math.max(0.95, start.zoom * CAMERA.launchZoomRatio),
              rx: 0,
              ry: 0,
              rz: 0,
            };
            appendKeyframe(from, wideOrigin, AE_EASE.f9, true, { hardCut: true });
            appendKeyframe(pushEnd, start, AE_EASE.f9, false);
            landFrame = pushEnd;
          }
          addSound(from, SOUND.move);
        } else {
          // 模式 C：跨不同软件窗口同向接力甩切 Whip Cut（AE C9: 4f 甩出 + 4f 同向甩入）
          transition = "whip";
          const maxLead = Math.max(1, Math.floor((from - motionFloor) * 0.5));
          const lead = Math.min(TIMING.whipLead, maxLead);
          const trail = Math.min(TIMING.whipTrail, Math.max(1, Math.floor((to - from) * 0.35)));
          const whipStart = from - lead;
          const fromPose = truncateAndAnchorAt(whipStart, AE_EASE.f9, false);
          const direction = start.fx < fromPose.fx - 0.1 ? "right" : "left";

          compiled.track.whips.push({
            cutFrame: from,
            leadFrames: lead,
            trailFrames: trail,
            direction,
            gapPx: TIMING.whipGapPx,
            fromClip: previous.clip,
            fromPose,
            toClip: clip,
            toPose: start,
          });
          appendKeyframe(from, start, AE_EASE.f9, false, { hardCut: true });
          appendKeyframe(from + trail, start, AE_EASE.f9, false);
          landFrame = from + trail;
          addSound(from, SOUND.cut);
        }
      }

      motionFloor = landFrame;
      const remain = to - landFrame;

      // 落地后镜头主体运镜与阅读驻留（零 20f 死停抽搐；密字阅读扫视段强制关闭动态模糊保字迹锐利）
      if (remain > 2) {
        if (sweep) {
          if (shot.camera === "2d-sweep") {
            const tailHold = remain > 32 ? TIMING.minReadingHold : Math.min(6, Math.floor(remain * 0.18));
            const sweepEndFrame = Math.max(landFrame + 1, to - tailHold);
            truncateAndAnchorAt(landFrame, AE_EASE.cruise, false);
            appendKeyframe(sweepEndFrame, end, AE_EASE.f9, false);
            motionFloor = sweepEndFrame;
            if (sweepEndFrame < to) {
              appendKeyframe(to, end, AE_EASE.f9, false);
            }
            compiled.segments.push({
              kind: "showcase",
              from: landFrame,
              to: sweepEndFrame,
              clip,
              start,
              end,
              easing: "s-curve",
            });
          } else {
            const maxAllowed = Math.max(
              TIMING.minSweepFrames,
              remain - (remain > 42 ? TIMING.minReadingHold : 4),
            );
            const sweepFrames = Math.min(
              remain,
              Math.max(
                Math.min(remain, TIMING.minSweepFrames),
                Math.min(Math.round(remain * 0.76), TIMING.maxSweepFrames, maxAllowed),
              ),
            );
            const sweepEndFrame = landFrame + sweepFrames;
            const curve = sweepFrames >= 36 ? AE_EASE.cruise : AE_EASE.f9;
            truncateAndAnchorAt(landFrame, curve, false);
            appendKeyframe(sweepEndFrame, end, AE_EASE.f9, false);
            motionFloor = sweepEndFrame;
            if (sweepEndFrame < to) {
              appendKeyframe(to, end, AE_EASE.f9, false);
            }
            compiled.segments.push({
              kind: "showcase",
              from: landFrame,
              to: sweepEndFrame,
              clip,
              start,
              end,
              easing: "s-curve",
            });
          }
        } else if (Math.abs(end.zoom - start.zoom) > 1e-3 && remain > 16) {
          const driftEnd = Math.max(landFrame + 1, to - 6);
          truncateAndAnchorAt(landFrame, AE_EASE.f9, false);
          appendKeyframe(driftEnd, end, AE_EASE.f9, false);
          if (driftEnd < to) appendKeyframe(to, end, AE_EASE.f9, false);
          compiled.segments.push({
            kind: "showcase",
            from: landFrame,
            to: driftEnd,
            clip,
            start,
            end,
            easing: "decel",
          });
        } else {
          end = start;
          appendKeyframe(to, start, AE_EASE.f9, false);
          compiled.segments.push({ kind: "hold", from: landFrame, to, clip, pose: start });
        }
      } else {
        end = start;
        appendKeyframe(to, start, AE_EASE.f9, false);
      }

      compiled.shots.push({ shot, from, to, start, end, transition, marks, clip, effects });

      const activeEffects = effects.filter(({ effect, mark }) => !needsBox(effect) || mark);
      let bubbleCount = 0;
      for (const { effect, from: trigger, to: endFrame } of activeEffects) {
        if (effect.type === "dim") addSound(trigger, SOUND.dim);
        if (effect.type === "spotlight" || effect.type === "highlight-box") addSound(trigger, SOUND.pop);
        if (effect.type === "bubble" && bubbleCount < 2) {
          addSound(trigger, bubbleCount++ ? SOUND.water : SOUND.pop);
        }
        if (effect.type === "sticker") addSound(trigger, SOUND.sticker);
        if (effect.type === "pop-cards" && effect.cards.length) {
          const gap = effect.stagger ?? EFFECT.popCardGap;
          if (gap === 0) {
            if (trigger < endFrame) addSound(trigger, SOUND.pop);
          } else {
            effect.cards.forEach((_, cardIdx) => {
              const at = trigger + cardIdx * gap;
              if (at < endFrame) addSound(at, cardIdx % 2 === 0 ? SOUND.pop : SOUND.water);
            });
          }
        }
      }
    }

    // 3–4 秒视觉变化间距检查（记录所有切点、运镜起止与前景叠加事件）
    const events = new Set([0, compiled.duration]);
    for (const clipSpan of compiled.track.clips) events.add(clipSpan.from);
    for (let k = 0; k < keyframes.length - 1; k++) {
      const a = keyframes[k];
      const b = keyframes[k + 1];
      const moved =
        Math.hypot(b.pose.fx - a.pose.fx, b.pose.fy - a.pose.fy) > 0.01 ||
        Math.abs(b.pose.zoom - a.pose.zoom) > 0.02 ||
        Math.abs(b.pose.ry - a.pose.ry) > 1;
      if (moved) events.add(Math.round(a.frame));
    }
    for (const { effects } of compiled.shots) {
      effects.forEach(({ from, effect, mark }) => {
        if (mark || !needsBox(effect)) events.add(from);
      });
    }
    const sorted = [...events].sort((a, b) => a - b);
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i] - sorted[i - 1] > TIMING.maxIdle) {
        result.warnings.push(
          `${part.voice} [${sorted[i - 1] + partStart}, ${sorted[i] + partStart}) 画面停留过久`,
        );
      }
    }
  }
  return result;
}

/** 忽略透视、抖动和入场横移，返回橙色安全区（字幕上方）内可见的素材矩形。 */
export function visibleRect(pose: Pose, srcW: number, srcH: number) {
  const sx = FRAME.cardWidth * pose.zoom;
  const sy = cardHeight(srcW, srcH) * pose.zoom;
  const x = clamp(pose.fx - (FRAME.anchorX - SAFE_AREA.left) / sx);
  const y = clamp(pose.fy - (FRAME.anchorY - SAFE_AREA.top) / sy);
  return {
    x,
    y,
    w: clamp(pose.fx + (SAFE_AREA.right - FRAME.anchorX) / sx) - x,
    h: clamp(pose.fy + (FRAME.usableBottom - FRAME.anchorY) / sy) - y,
  };
}

/** 用成片帧采样该镜头区间内的相机姿态；区间外返回 undefined。 */
export function shotCameraTrack(compiled: CompiledEpisode, shotId: string) {
  const part = compiled.parts.find(({ shots }) => shots.some(({ shot }) => shot.id === shotId));
  const shot = part?.shots.find((entry) => entry.shot.id === shotId);
  return (frame: number): Pose | undefined => {
    if (!part || !shot) return;
    const local = frame - part.start;
    if (local < shot.from || local >= shot.to) return;
    return sampleStageTrack(part.track, local).primaryPose;
  };
}
