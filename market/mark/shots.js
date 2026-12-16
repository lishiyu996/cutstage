// 成片时间规则与 src/script/types.ts 保持一致。
const DEFAULT_INTRO_FRAMES = 90;
const DEFAULT_INTRO_OVERLAP = 6;
const SHOT_LEAD = -4;
const DEFAULT_HOOK_TAIL = 7;

const cameraLabels = {
  "2d-push": "2D 推近",
  "2d-sweep": "2D 扫视",
  "3d-overview": "伪 3D 总览",
  "3d-sweep": "伪 3D 扫视",
};
const effectLabels = {
  "highlight-box": "高亮框",
  spotlight: "聚光灯",
  highlighter: "荧光笔",
  dim: "压暗",
  bubble: "对话气泡",
  sticker: "贴纸",
  "pop-cards": "弹出卡片",
};
const bubbleStyles = { "green-left": "绿色 · 左侧", "blue-right": "蓝色 · 右侧" };

function timelinePart(timeline, id) {
  const part = timeline.parts.find(item => item.id === id);
  if (!part) throw new Error(`voice-timeline 缺少 ${id}`);
  return part;
}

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

export function episodeLayout(timeline, script) {
  const hookFrames = timelinePart(timeline, "voice-hook").durationFrames;
  const bodyFrames = timelinePart(timeline, "voice-body").durationFrames;
  const { introFrames, overlapFrames, hookTail } = resolveIntroTiming(script);
  const introStart = Math.max(0, hookFrames - overlapFrames);
  const bodyStart = introStart + introFrames;
  return {
    hookStart: 0,
    hookFrames,
    hookTail,
    introStart,
    introFrames,
    bodyStart,
    bodyFrames,
    totalFrames: bodyStart + bodyFrames,
  };
}

export function shotRanges(shots, part, script) {
  const { hookTail } = resolveIntroTiming(script);
  const starts = shots.map((shot, index) => {
    if (index === 0) return 0;
    const cue = part.cues.find(item => item.index === shot.startCue);
    if (!cue) throw new Error(`镜头 ${shot.id} 的 startCue=${shot.startCue} 在 ${part.id} 中不存在`);
    return Math.max(0, cue.startFrame + (shot.offsetFrames ?? SHOT_LEAD));
  });
  const end = part.durationFrames + (part.id === "voice-hook" ? hookTail : 0);
  return shots.map((shot, index) => ({
    shot,
    from: starts[index],
    to: starts[index + 1] ?? end,
  }));
}

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function select(options, value) {
  const control = element("select");
  for (const [key, label] of options) {
    const option = element("option", label);
    option.value = key;
    control.append(option);
  }
  control.value = value;
  return control;
}

function field(name, control) {
  const label = element("label", name);
  label.append(control);
  return label;
}

function button(text, action) {
  const control = element("button", text);
  control.type = "button";
  control.addEventListener("click", action);
  return control;
}

function effectsEditor(shot, cues, change) {
  const editor = element("div");
  editor.className = "shot-effects";
  const list = element("ul");
  let editingIndex = null;
  function renderEffects() {
    list.replaceChildren();
    (shot.effects ?? []).forEach((effect, index) => {
      const row = element("li");
      const details = [effectLabels[effect.type], `第 ${effect.atCue ?? shot.startCue} 句`];
      if (effect.type === "bubble") details.push(effect.text, bubbleStyles[effect.style]);
      if (effect.type === "sticker") details.push(effect.image);
      if (effect.type === "pop-cards") details.push(effect.cards.map(card => card.label).join(" / "));
      if (effect.untilCue !== undefined) details.push(`至第 ${effect.untilCue} 句`);
      row.append(element("span", details.join(" · ")), button("删除", () => {
        shot.effects.splice(index, 1);
        form.hidden = true;
        change();
        renderEffects();
      }));
      if (effect.type === "pop-cards") row.append(button("编辑", () => openForm(index)));
      list.append(row);
    });
  }

  const form = element("form");
  form.hidden = true;
  const type = select(Object.entries(effectLabels), "highlight-box");
  const cueOptions = cues.map(cue => [cue.index, `${cue.index}. ${cue.text}`]);
  const atCue = select([
    ["", `镜头起始句（第 ${shot.startCue} 句）`],
    ...cueOptions,
  ], "");
  const untilCue = select([["", "随镜头结束"], ...cueOptions], "");
  const cards = element("div");
  const cardRows = [];
  function addCard(card = {}) {
    const row = element("fieldset");
    const label = element("input");
    label.required = true;
    label.pattern = ".*\\S.*";
    label.value = card.label ?? "";
    const sub = element("input");
    sub.value = card.sub ?? "";
    const icon = select([["", "无"], ["phone", "手机"], ["desktop", "电脑"]], card.icon ?? "");
    const entry = { label, sub, icon, remove: button("删除卡片", () => {
      cardRows.splice(cardRows.indexOf(entry), 1);
      row.remove();
      updateRemoveButtons();
    }) };
    row.append(field("标题", label), field("副标题", sub), field("图标", icon), entry.remove);
    cardRows.push(entry);
    cards.append(row);
    updateRemoveButtons();
  }
  function updateRemoveButtons() {
    cardRows.forEach(entry => { entry.remove.disabled = cardRows.length === 1; });
  }
  const extra = element("div");
  const text = element("input");
  text.required = true;
  const style = select(Object.entries(bubbleStyles), "green-left");
  const image = element("input");
  image.required = true;
  image.placeholder = "例如 素材/贴纸.png";
  function renderFields() {
    extra.replaceChildren();
    if (type.value === "bubble") extra.append(field("文字", text), field("样式", style));
    if (type.value === "sticker") extra.append(field("图片路径", image));
    if (type.value === "pop-cards") {
      extra.append(field("收起句", untilCue), cards, button("新增卡片", () => addCard()));
    }
  }
  type.addEventListener("change", renderFields);
  const submit = element("button", "添加");
  form.append(field("效果类型", type), field("触发句", atCue), extra, submit,
    button("取消", () => { form.hidden = true; }));
  form.addEventListener("submit", event => {
    event.preventDefault();
    const effect = { type: type.value };
    if (atCue.value) effect.atCue = Number(atCue.value);
    if (effect.type === "bubble") Object.assign(effect, { text: text.value, style: style.value });
    if (effect.type === "sticker") effect.image = image.value.trim();
    if (effect.type === "pop-cards") {
      if (untilCue.value) effect.untilCue = Number(untilCue.value);
      effect.cards = cardRows.map(({ label, sub, icon }) => ({
        label: label.value.trim(),
        ...(sub.value.trim() && { sub: sub.value.trim() }),
        ...(icon.value && { icon: icon.value }),
      }));
    }
    if (editingIndex === null) (shot.effects ??= []).push(effect);
    else shot.effects[editingIndex] = effect;
    change();
    renderEffects();
    form.hidden = true;
  });
  function openForm(index = null) {
    editingIndex = index;
    const effect = index === null ? undefined : shot.effects[index];
    type.value = effect?.type ?? "highlight-box";
    type.disabled = index !== null;
    atCue.value = effect?.atCue ?? "";
    untilCue.value = effect?.untilCue ?? "";
    text.value = "";
    image.value = "";
    style.value = "green-left";
    cards.replaceChildren();
    cardRows.length = 0;
    (effect?.cards ?? [{}]).forEach(addCard);
    submit.textContent = index === null ? "添加" : "应用";
    renderFields();
    form.hidden = false;
    (index === null ? type : atCue).focus();
  }
  renderEffects();
  editor.append(list, button("新增效果", () => openForm()), form);
  return editor;
}

export function buildShots(script, timeline, layout, goTo, change) {
  const groups = [[script.hook, layout.hookStart], [script.body, layout.bodyStart]];
  return groups.flatMap(([segment, start]) => {
    const part = timelinePart(timeline, segment.voice);
    return shotRanges(segment.shots, part, script).map(({ shot, from, to }) => {
      const card = element("article");
      card.className = "shot-card";
      const first = start + from;
      const last = start + to;
      const jump = button(`${shot.id} · [${first}, ${last}) 帧 · ${((to - from) / timeline.fps).toFixed(2)} 秒`, () => goTo(first));
      jump.className = "shot-jump";
      card.addEventListener("click", event => {
        if (!event.target.closest("button, label, input, select, textarea, form")) goTo(first);
      });
      const cues = part.cues.filter(cue => cue.startFrame < to && cue.endFrame > from);
      const spoken = element("p", cues.map(cue => cue.text).join(" / ") || "此区间无口播");
      const source = element("p", shot.source.split("/").at(-1));
      source.className = "shot-source";
      source.title = shot.source;
      const note = element("textarea", shot.note);
      note.rows = 2;
      note.addEventListener("input", () => {
        shot.note = note.value;
        change();
      });
      const camera = select(Object.entries(cameraLabels), shot.camera);
      camera.addEventListener("change", () => {
        shot.camera = camera.value;
        change();
      });
      card.append(jump, spoken, source, field("说明", note), field("镜头类型", camera),
        effectsEditor(shot, part.cues, change));
      return { id: shot.id, shot, from: first, to: last, card, part: part.id };
    });
  });
}

export function timelineSegments(shots, layout) {
  const hook = shots.filter(shot => shot.part === "voice-hook")
    .map(shot => ({ ...shot, to: Math.min(shot.to, layout.introStart) }))
    .filter(shot => shot.from < shot.to);
  const introSegment = layout.introFrames > 0
    ? [{ id: "片头", from: layout.introStart, to: layout.bodyStart }]
    : [];
  return [
    ...hook,
    ...introSegment,
    ...shots.filter(shot => shot.part === "voice-body"),
  ];
}
