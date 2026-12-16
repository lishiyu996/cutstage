// 成片时间规则需与 src/script/types.ts 保持一致。
export const DEFAULT_INTRO_FRAMES = 90;
export const DEFAULT_INTRO_OVERLAP = 6;
export const DEFAULT_HOOK_TAIL = 7;

export function resolveIntroTiming(script) {
  const intro = script?.intro;
  if (intro?.mode === "none") {
    return { mode: "none", introFrames: 0, overlapFrames: 0, hookTail: 0 };
  }
  const rawDuration = typeof intro?.durationInFrames === "number"
    ? Math.max(0, Math.round(intro.durationInFrames))
    : DEFAULT_INTRO_FRAMES;
  if (rawDuration === 0) {
    return { mode: "none", introFrames: 0, overlapFrames: 0, hookTail: 0 };
  }
  const rawOverlap = typeof intro?.overlapFrames === "number"
    ? Math.max(0, Math.round(intro.overlapFrames))
    : DEFAULT_INTRO_OVERLAP;
  const overlapFrames = Math.min(rawOverlap, rawDuration);
  const hookTail = overlapFrames > 0 ? Math.min(DEFAULT_HOOK_TAIL, rawDuration) : 0;
  return {
    mode: intro?.mode ?? "placeholder",
    introFrames: rawDuration,
    overlapFrames,
    hookTail,
  };
}

export const bodyStartFrame = (hookFrames, script) => {
  const { introFrames, overlapFrames } = resolveIntroTiming(script);
  return Math.max(0, hookFrames - overlapFrames) + introFrames;
};

export const shotStartFrame = (index, cueFrame, offsetFrames) =>
  index === 0 ? 0 : Math.max(0, cueFrame + (offsetFrames ?? -4));

export const partEndFrame = (durationFrames, voice, script) => {
  const { hookTail } = resolveIntroTiming(script);
  return durationFrames + (voice === "voice-hook" ? hookTail : 0);
};

export function episodeShotRanges(script, timeline) {
  const hookFrames = timeline.parts.find(part => part.id === "voice-hook")?.durationFrames;
  return [script.hook, script.body].flatMap((segment, index) => {
    const part = timeline.parts.find(part => part.id === segment.voice);
    if (!part) throw new Error(`voice-timeline 缺少 ${segment.voice}`);
    const base = index === 0 ? 0 : bodyStartFrame(hookFrames, script);
    const starts = segment.shots.map((shot, i) => {
      const cue = part.cues.find(item => item.index === shot.startCue);
      if (i && !cue) throw new Error(`镜头 ${shot.id} 的 startCue=${shot.startCue} 在 ${part.id} 中不存在`);
      return shotStartFrame(i, cue?.startFrame, shot.offsetFrames);
    });
    const end = partEndFrame(part.durationFrames, part.id, script);
    return segment.shots.map((shot, i) => ({
      shot, from: base + starts[i], to: base + (starts[i + 1] ?? end),
    }));
  });
}
