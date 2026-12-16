import { episodeLayout, buildShots, timelineSegments } from "./shots.js";

const $ = id => document.getElementById(id);
const query = new URLSearchParams(location.search);
const project = query.get("project");
const params = new URLSearchParams({ project: project ?? "" });
const stage = $("stage");
const media = new Map();
let voices = [];
let layout;
let fps;
let playing = false;
let animation;
let startTime;
let startFrame;
const overlay = $("overlay");
const markGraphics = $("mark-graphics");
const spotlight = $("spotlight");
const spotlightContext = spotlight.getContext("2d");
const spotlightToggle = $("spotlight-toggle");
const spotlightStorageKey = "mark.spotlight";
const spotlightOpacity = 0.55;
const markFadeFrameRange = 15;
const spotlightSelectedScale = 1.25;
let spotlightEnabled = true;
const seek = $("seek");
const corners = { nw: [0, 0], ne: [1, 0], sw: [0, 1], se: [1, 1] };
const clamp = (value, max = 1) => Math.max(0, Math.min(max, value));

let data;
let script;
let shots = [];
let segments = [];
let activeSegment;
let activeShot;
let displayedCard;
let seekPointer;
let frame = 0;
let selectedId;
let gesture;
let revision = 0;
let savedRevision = 0;
let saving = false;

function setupDetailsSplitter() {
  const splitter = $("details-splitter");
  const column = splitter.parentElement;
  const notePanel = $("details");
  const shotsPanel = splitter.nextElementSibling;
  const storageKey = "mark.noteRatio";
  const defaultRatio = .4;
  let ratio = defaultRatio;
  let drag;

  try {
    const storedRatio = Number(localStorage.getItem(storageKey));
    if (storedRatio > 0 && storedRatio < 1) ratio = storedRatio;
  } catch {
    // Keep resizing available when browser storage is unavailable.
  }
  column.style.setProperty("--note-ratio", ratio);

  function saveRatio() {
    try {
      localStorage.setItem(storageKey, String(ratio));
    } catch {
      // The layout still uses the ratio for the current page.
    }
  }

  splitter.addEventListener("pointerdown", event => {
    if (event.button !== 0 || drag) return;
    drag = {
      pointerId: event.pointerId,
      startY: event.clientY,
      startHeight: notePanel.getBoundingClientRect().height,
      minHeight: parseFloat(getComputedStyle(column).getPropertyValue("--panel-min-height")),
      changed: false,
    };
    splitter.setPointerCapture(event.pointerId);
    document.body.classList.add("resizing-details");
  });
  splitter.addEventListener("pointermove", event => {
    if (drag?.pointerId !== event.pointerId) return;
    const delta = event.clientY - drag.startY;
    if (!delta && !drag.changed) return;
    const available = notePanel.getBoundingClientRect().height + shotsPanel.getBoundingClientRect().height;
    if (available <= 2 * drag.minHeight) return;

    const height = drag.minHeight + clamp(drag.startHeight + delta - drag.minHeight, available - 2 * drag.minHeight);
    ratio = height / available;
    column.style.setProperty("--note-ratio", ratio);
    drag.changed = true;
  });
  splitter.addEventListener("lostpointercapture", event => {
    if (drag?.pointerId !== event.pointerId) return;
    if (drag.changed) saveRatio();
    drag = undefined;
    document.body.classList.remove("resizing-details");
  });
  splitter.addEventListener("dblclick", () => {
    ratio = defaultRatio;
    column.style.setProperty("--note-ratio", ratio);
    saveRatio();
  });
}

async function api(route, options) {
  const response = await fetch(`/api/mark/${route}?${params}`, options);
  const body = await response.json();
  if (!response.ok) throw Object.assign(new Error(body.error || "请求失败"), { status: response.status });
  return body;
}

function message(text = "") {
  $("message").textContent = text;
  $("message").hidden = !text;
}

function saveState() {
  const dirty = revision !== savedRevision;
  $("save-state").textContent = saving ? "保存中…" : dirty ? "有未保存的更改" : "已保存";
  $("save-state").classList.toggle("dirty", dirty);
  $("save").disabled = saving || !dirty;
}

function change(mark) {
  if (mark?.source === "agent") mark.edited = true;
  revision++;
  saveState();
}

async function save() {
  if (!data || saving || revision === savedRevision) return;
  const snapshot = revision;
  saving = true;
  saveState();
  const marks = [...data.marks].sort((a, b) => a.frame - b.frame);
  const post = (route, payload) => api(route, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const requests = [["标记", post("marks", { ...data, marks })]];
  if (script) requests.push(["剧本", post("script", script)]);
  const results = await Promise.allSettled(requests.map(([, request]) => request));
  const errors = results.flatMap((result, index) => result.status === "rejected"
    ? [`${requests[index][0]}保存失败。 ${result.reason.message}`] : []);
  if (!errors.length) savedRevision = snapshot;
  message(errors.join(" "));
  saving = false;
  saveState();
}

function updateActiveShot() {
  const position = Math.min(frame, layout.totalFrames - 1);
  const nextSegment = segments.find(segment => position >= segment.from && position < segment.to);
  if (nextSegment === activeSegment) return;
  activeSegment?.element.classList.remove("active");
  activeSegment = nextSegment;
  activeSegment?.element.classList.add("active");
  const next = activeSegment?.shot ? activeSegment : undefined;
  const previousMedia = media.get(activeShot?.shot.source);
  const nextMedia = media.get(next?.shot.source);
  if (previousMedia !== nextMedia) {
    if (previousMedia) {
      previousMedia.hidden = true;
      if (previousMedia instanceof HTMLVideoElement) previousMedia.pause();
    }
    if (nextMedia) nextMedia.hidden = false;
  }
  activeShot = next;
  renderSidebar();
}

function framePercent(target) {
  return `${clamp(target, layout.totalFrames) / layout.totalFrames * 100}%`;
}

function renderSegments() {
  $("segments").replaceChildren(...segments.map(segment => {
    const bar = document.createElement("div");
    bar.className = segment.shot ? "segment" : "segment intro";
    bar.textContent = segment.id;
    bar.style.left = framePercent(segment.from);
    bar.style.width = framePercent(segment.to - segment.from);
    segment.element = bar;
    return bar;
  }));
}

function renderTicks() {
  if (!layout) return;
  const rows = new Map();
  $("ticks").replaceChildren(...data.marks.map(mark => {
    const tick = document.createElement("button");
    const row = rows.get(mark.frame) ?? 0;
    rows.set(mark.frame, row + 1);
    tick.type = "button";
    tick.className = `tick ${mark.source}`;
    tick.style.left = framePercent(mark.frame);
    tick.style.bottom = `${row * 8}px`;
    tick.dataset.markId = mark.id;
    tick.title = `${mark.shot} · 第 ${mark.frame} 帧 · ${mark.source === "agent" ? "Agent" : "用户"}`;
    tick.setAttribute("aria-label", tick.title);
    tick.addEventListener("click", () => selectAndSeek(mark));
    return tick;
  }));
}

function selectAndSeek(mark) {
  if (gesture) return;
  selectedId = mark.id;
  goTo(mark.frame);
  renderSidebar();
  draw();
}

async function loadShots() {
  const panel = $("shot-panel");
  let episode;
  try {
    episode = await api("script");
  } catch (error) {
    panel.textContent = error.status === 404 ? "当期还没有剧本" : `无法读取剧本。 ${error.message}`;
    return;
  }
  try {
    const timeline = await api("timeline");
    layout = episodeLayout(timeline, episode);
    fps = timeline.fps;
    shots = buildShots(episode, timeline, layout, goTo, change);
    segments = timelineSegments(shots, layout);
    renderSegments();
    renderTicks();
    script = episode;
    for (const { shot } of shots) {
      if (!media.has(shot.source)) preload(shot.source);
    }
    voices = [
      ["voice-hook", 0, layout.hookFrames],
      ["voice-body", layout.bodyStart, layout.totalFrames],
    ].flatMap(([id, from, to]) => {
      const file = timeline.parts.find(part => part.id === id)?.file;
      if (!file) {
        message(`时间轴缺少 ${id} 的人声文件。`);
        return [];
      }
      const audio = new Audio();
      audio.preload = "auto";
      audio.addEventListener("loadedmetadata", () => syncVoices(true));
      audio.addEventListener("error", () => message(`无法加载人声。 ${file}`));
      audio.src = mediaUrl(file, { voice: "1" });
      return [{ audio, from, to }];
    });
    seek.max = layout.totalFrames;
    $("play").disabled = false;
    seek.disabled = false;
    updateFrame(true);
  } catch (error) {
    panel.textContent = `无法加载镜头。 ${error.message}`;
  }
}

function mediaUrl(file, options) {
  return `/api/mark/media?${new URLSearchParams({ project, file, ...options })}`;
}

function preload(source) {
  const isVideo = /\.(mp4|mov|mkv|webm)$/i.test(source);
  const element = document.createElement(isVideo ? "video" : "img");
  element.className = "shot-media";
  element.hidden = true;
  if (isVideo) {
    element.preload = "auto";
    element.muted = true;
    element.playsInline = true;
    element.addEventListener("loadedmetadata", () => {
      if (source === activeShot?.shot.source) syncVideo(true);
    });
  } else {
    element.alt = "";
  }
  for (const event of isVideo ? ["loadeddata", "seeking", "seeked", "resize", "error"] : ["load", "error"]) {
    element.addEventListener(event, () => {
      if (source === activeShot?.shot.source) refreshOverlay();
    });
  }
  media.set(source, element);
  stage.prepend(element);
  element.src = mediaUrl(source, isVideo ? { proxy: "1" } : {});
}

function syncMedia(element, seconds, shouldPlay, exact) {
  if (!shouldPlay && !element.paused) element.pause();
  if (element.readyState < HTMLMediaElement.HAVE_METADATA) return;
  const target = clamp(seconds, element.duration);
  if (exact ? element.currentTime !== target
    : !element.seeking && Math.abs(element.currentTime - target) > 0.1) {
    element.currentTime = target;
  }
  if (shouldPlay && element.paused && !element.ended) {
    element.play().catch(error => {
      if (error.name !== "AbortError") {
        pausePlayback();
        message(`无法播放。 ${error.message}`);
      }
    });
  }
}

function syncVideo(exact) {
  const video = media.get(activeShot?.shot.source);
  if (!(video instanceof HTMLVideoElement)) return;
  const { shot, from } = activeShot;
  const seconds = shot.sourceStart + (shot.freeze ? 0 : (frame - from + 0.5) / fps);
  syncMedia(video, seconds, playing && !shot.freeze, exact || shot.freeze);
}

function syncVoices(exact = false) {
  for (const voice of voices) {
    const { audio, from, to, active } = voice;
    voice.active = frame >= from && frame < to;
    if (voice.active) {
      syncMedia(audio, (frame - from) / fps, playing, exact || !active);
    } else if (!audio.paused) {
      audio.pause();
    }
  }
}

function updateFrame(exact = false) {
  const previous = activeShot;
  updateActiveShot();
  syncVideo(exact || previous !== activeShot);
  syncVoices(exact);
  $("clock").textContent = `第 ${frame} 帧 · ${(frame / fps).toFixed(3)} 秒`;
  seek.value = frame;
  $("playhead").style.left = framePercent(frame);
  $("play").textContent = playing ? "暂停" : "播放";
  refreshOverlay();
}

function pausePlayback(target = frame) {
  cancelAnimationFrame(animation);
  playing = false;
  frame = target;
  updateFrame(true);
}

function goTo(target) {
  if (!layout || gesture) return;
  pausePlayback(clamp(target, layout.totalFrames));
}

function canMark() {
  const element = media.get(activeShot?.shot.source);
  if (playing || !element) return false;
  return element instanceof HTMLVideoElement
    ? !element.seeking && element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA
    : element.complete && element.naturalWidth > 0;
}

function refreshOverlay() {
  const element = media.get(activeShot?.shot.source);
  const width = element?.videoWidth ?? element?.naturalWidth;
  const height = element?.videoHeight ?? element?.naturalHeight;
  const bounds = stage.getBoundingClientRect();
  overlay.hidden = !width || !height;
  overlay.toggleAttribute("data-disabled", !canMark());
  const unavailable = element instanceof HTMLVideoElement
    ? !!element.error : element?.complete && !width;
  $("placeholder").textContent = unavailable ? "素材加载失败" : "片头";
  $("placeholder").hidden = !!activeShot && !unavailable;
  if (overlay.hidden) return;
  const scale = Math.min(bounds.width / width, bounds.height / height);
  const displayWidth = width * scale;
  const displayHeight = height * scale;
  Object.assign(overlay.style, {
    width: `${displayWidth}px`, height: `${displayHeight}px`,
    left: `${(bounds.width - displayWidth) / 2}px`, top: `${(bounds.height - displayHeight) / 2}px`,
  });
  draw();
}

function drawGuide(axis, position, start, end, selected, distant) {
  const line = document.createElement("span");
  line.className = `crosshair ${axis}`;
  line.classList.toggle("selected", selected);
  line.classList.toggle("distant", distant);
  const horizontal = axis === "horizontal";
  line.style[horizontal ? "top" : "left"] = `${position * 100}%`;
  line.style[horizontal ? "left" : "top"] = `${start * 100}%`;
  line.style[horizontal ? "width" : "height"] = `${Math.max(0, end - start) * 100}%`;
  markGraphics.append(line);
}

function drawMark(mark, selected) {
  const item = document.createElement("div");
  item.className = ["mark", mark.kind, mark.source, selected ? "selected" : "", Math.abs(mark.frame - frame) > markFadeFrameRange ? "distant" : ""].join(" ");
  item.style.left = `${mark.x * 100}%`;
  item.style.top = `${mark.y * 100}%`;
  item.dataset.markId = mark.id ?? "";
  const distant = item.classList.contains("distant");
  if (mark.kind === "point") {
    drawGuide("horizontal", mark.y, 0, 1, selected, distant);
    drawGuide("vertical", mark.x, 0, 1, selected, distant);
  }
  if (mark.kind === "box") {
    const right = mark.x + mark.w;
    const bottom = mark.y + mark.h;
    for (const y of [mark.y, bottom]) {
      drawGuide("horizontal", y, 0, mark.x, selected, distant);
      drawGuide("horizontal", y, right, 1, selected, distant);
    }
    for (const x of [mark.x, right]) {
      drawGuide("vertical", x, 0, mark.y, selected, distant);
      drawGuide("vertical", x, bottom, 1, selected, distant);
    }
    item.style.width = `${mark.w * 100}%`;
    item.style.height = `${mark.h * 100}%`;
    if (selected) {
      for (const [name, [x, y]] of Object.entries(corners)) {
        const handle = document.createElement("span");
        handle.className = `handle ${name}`;
        handle.dataset.corner = name;
        handle.style.left = `${x * 100}%`;
        handle.style.top = `${y * 100}%`;
        item.append(handle);
      }
    }
  }
  if (mark.source === "agent") {
    const badge = document.createElement("span");
    badge.className = "mark-ai";
    badge.textContent = "AI";
    item.append(badge);
  }
  markGraphics.append(item);
}

function eraseSpotlightBox(context, x, y, width, height, feather) {
  const right = x + width;
  const bottom = y + height;
  context.fillStyle = "#000";
  context.fillRect(x, y, width, height);

  // The edge strips and corner quadrants meet without overlapping.
  const edges = [
    [x, y, x - feather, y, x - feather, y, feather, height],
    [right, y, right + feather, y, right, y, feather, height],
    [x, y, x, y - feather, x, y - feather, width, feather],
    [x, bottom, x, bottom + feather, x, bottom, width, feather],
  ];
  for (const [fromX, fromY, toX, toY, left, top, w, h] of edges) {
    const gradient = context.createLinearGradient(fromX, fromY, toX, toY);
    gradient.addColorStop(0, "#000");
    gradient.addColorStop(1, "transparent");
    context.fillStyle = gradient;
    context.fillRect(left, top, w, h);
  }
  for (const [cx, cy, left, top] of [
    [x, y, x - feather, y - feather],
    [right, y, right, y - feather],
    [x, bottom, x - feather, bottom],
    [right, bottom, right, bottom],
  ]) {
    const gradient = context.createRadialGradient(cx, cy, 0, cx, cy, feather);
    gradient.addColorStop(0, "#000");
    gradient.addColorStop(1, "transparent");
    context.fillStyle = gradient;
    context.fillRect(left, top, feather, feather);
  }
}

function eraseSpotlightCircle(context, x, y, radius) {
  const gradient = context.createRadialGradient(x, y, radius * 0.6, x, y, radius);
  gradient.addColorStop(0, "#000");
  gradient.addColorStop(1, "transparent");
  context.fillStyle = gradient;
  context.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function markCenter(mark) {
  if (mark.kind !== "box") return { x: mark.x, y: mark.y };
  return { x: mark.x + mark.w / 2, y: mark.y + mark.h / 2 };
}

function cameraPosition(lights) {
  const marks = lights.map(({ mark }) => mark).sort((a, b) => a.frame - b.frame);
  const next = marks.findIndex(mark => mark.frame > frame);
  if (next === 0) return markCenter(marks[0]);
  if (next === -1) return markCenter(marks[marks.length - 1]);

  const from = marks[next - 1];
  const to = marks[next];
  const start = markCenter(from);
  const end = markCenter(to);
  const progress = (frame - from.frame) / (to.frame - from.frame);
  return {
    x: start.x + (end.x - start.x) * progress,
    y: start.y + (end.y - start.y) * progress,
  };
}

function drawSpotlight(lights, newMarkPreview) {
  const context = spotlightContext;
  spotlight.hidden = !spotlightEnabled || !context || !activeShot || !lights.length || overlay.hidden;
  if (spotlight.hidden) return;

  const width = parseFloat(overlay.style.width);
  const height = parseFloat(overlay.style.height);
  if (!(width > 0 && height > 0)) return;
  const pixelWidth = Math.ceil(width);
  const pixelHeight = Math.ceil(height);
  if (spotlight.width !== pixelWidth) spotlight.width = pixelWidth;
  if (spotlight.height !== pixelHeight) spotlight.height = pixelHeight;
  context.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
  context.clearRect(0, 0, width, height);
  context.globalCompositeOperation = "source-over";
  context.fillStyle = `rgba(0, 0, 0, ${spotlightOpacity})`;
  context.fillRect(0, 0, width, height);
  context.globalCompositeOperation = "destination-out";

  const radius = Math.max(90, Math.min(width, height) * 0.12);
  const visibleLights = newMarkPreview ? [...lights, { mark: newMarkPreview, selected: false }] : lights;
  for (const { mark, selected } of visibleLights) {
    const scale = selected ? spotlightSelectedScale : 1;
    const x = mark.x * width;
    const y = mark.y * height;
    if (mark.kind === "box") {
      const w = mark.w * width;
      const h = mark.h * height;
      eraseSpotlightBox(context, x - w * (scale - 1) / 2, y - h * (scale - 1) / 2,
        w * scale, h * scale, 40 * scale);
    } else {
      eraseSpotlightCircle(context, x, y, radius * scale);
    }
  }

  if (lights.length >= 2) {
    const position = cameraPosition(lights);
    const x = position.x * width;
    const y = position.y * height;
    eraseSpotlightCircle(context, x, y, radius);
    context.globalCompositeOperation = "source-over";
    context.strokeStyle = "#FF2A2ABF";
    context.lineWidth = 2;
    context.beginPath();
    context.arc(x, y, 6, 0, Math.PI * 2);
    context.stroke();
  }
}

function draw() {
  markGraphics.replaceChildren();
  const lights = [];
  for (const mark of data.marks) {
    if (mark.shot === activeShot?.id) {
      const preview = gesture?.original?.id === mark.id ? gesture.preview : mark;
      const selected = mark.id === selectedId;
      drawMark(preview, selected);
      lights.push({ mark: preview, selected });
    }
  }
  const newMarkPreview = gesture && !gesture.original && gesture.shot === activeShot?.id ? gesture.preview : null;
  if (newMarkPreview) drawMark(newMarkPreview, false);
  drawSpotlight(lights, newMarkPreview);
}

function updateSpotlightToggle() {
  spotlightToggle.textContent = `F 聚光灯：${spotlightEnabled ? "开" : "关"}`;
  spotlightToggle.setAttribute("aria-pressed", String(spotlightEnabled));
}

function toggleSpotlight() {
  spotlightEnabled = !spotlightEnabled;
  try {
    localStorage.setItem(spotlightStorageKey, String(spotlightEnabled));
  } catch {
    // Keep the setting for the current page when storage is unavailable.
  }
  updateSpotlightToggle();
  draw();
}

function selectedMark() {
  return data.marks.find(mark => mark.id === selectedId);
}

function renderSidebar() {
  const list = $("marks");
  list.replaceChildren();
  const marks = activeShot
    ? data.marks.filter(mark => mark.shot === activeShot.id).sort((a, b) => a.frame - b.frame)
    : [];
  $("marks-title").textContent = activeShot ? `标记 · ${activeShot.id}（${marks.length}）` : "标记";
  $("marks-empty").hidden = !activeSegment || !!activeShot;
  $("marks-empty").textContent = activeSegment?.id === "片头" ? "片头段不打点" : "";
  for (const mark of marks) {
    const row = document.createElement("li");
    const button = document.createElement("button");
    const source = document.createElement("span");
    button.type = "button";
    button.setAttribute("aria-pressed", String(mark.id === selectedId));
    button.textContent = `第 ${mark.frame} 帧 · ${mark.kind === "box" ? "框" : "点"}`;
    source.textContent = mark.source === "agent" ? (mark.edited ? "Agent · 已编辑" : "Agent") : "用户";
    source.className = `source ${mark.source}`;
    button.append(source);
    button.addEventListener("click", () => {
      selectAndSeek(mark);
      list.querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
    row.append(button);
    list.append(row);
  }
  const mark = selectedMark();
  $("note").disabled = !mark;
  $("remove").disabled = !mark;
  if ($("note").value !== (mark?.note ?? "")) $("note").value = mark?.note ?? "";
  for (const tick of $("ticks").children) {
    tick.setAttribute("aria-pressed", String(tick.dataset.markId === selectedId));
  }
  const card = (mark ? shots.find(shot => shot.id === mark.shot) : activeShot)?.card;
  const content = card ?? (activeSegment?.id === "片头" ? "片头" : "");
  if (layout && displayedCard !== content) {
    displayedCard = content;
    $("shot-panel").replaceChildren(content);
  }
}

function removeSelected() {
  if (!selectedMark()) return;
  data.marks = data.marks.filter(mark => mark.id !== selectedId);
  selectedId = undefined;
  change();
  renderTicks();
  renderSidebar();
  draw();
}

function position(event) {
  const rect = overlay.getBoundingClientRect();
  return {
    x: clamp((event.clientX - rect.left) / rect.width),
    y: clamp((event.clientY - rect.top) / rect.height),
  };
}

function boxBetween(a, b) {
  const x = Math.min(a.x, b.x);
  const y = Math.min(a.y, b.y);
  return { kind: "box", x, y, w: Math.max(a.x, b.x) - x, h: Math.max(a.y, b.y) - y };
}

overlay.addEventListener("pointerdown", event => {
  if (!canMark() || event.button !== 0 || gesture) return;
  event.preventDefault();
  const start = position(event);
  const hit = event.target.closest("[data-mark-id]");
  const original = hit && data.marks.find(mark => mark.id === hit.dataset.markId);
  if (original) {
    selectedId = original.id;
    renderSidebar();
  }
  gesture = {
    pointerId: event.pointerId, frame, shot: activeShot.id, start, clientX: event.clientX, clientY: event.clientY,
    original, corner: event.target.dataset.corner, preview: original ?? { kind: "point", ...start },
  };
  overlay.setPointerCapture(event.pointerId);
  draw();
});

function moveGesture(event) {
  if (gesture?.pointerId !== event.pointerId) return;
  const { original, corner, start } = gesture;
  const end = position(event);
  gesture.dragged ||= Math.hypot(event.clientX - gesture.clientX, event.clientY - gesture.clientY) >= 4;
  if (!gesture.dragged) return;
  if (!original) {
    gesture.preview = boxBetween(start, end);
  } else if (corner) {
    const [x, y] = corners[corner];
    const active = { x: original.x + x * original.w, y: original.y + y * original.h };
    const anchor = { x: original.x + (1 - x) * original.w, y: original.y + (1 - y) * original.h };
    gesture.preview = { ...original, ...boxBetween(anchor, {
      x: clamp(active.x + end.x - start.x), y: clamp(active.y + end.y - start.y),
    }) };
  } else {
    gesture.preview = {
      ...original,
      x: clamp(original.x + end.x - start.x, 1 - (original.w ?? 0)),
      y: clamp(original.y + end.y - start.y, 1 - (original.h ?? 0)),
    };
  }
  draw();
}

overlay.addEventListener("pointermove", moveGesture);
overlay.addEventListener("pointerup", event => {
  if (gesture?.pointerId !== event.pointerId) return;
  moveGesture(event);
  const { preview, original, dragged, frame: markFrame, shot } = gesture;
  gesture = undefined;
  if (preview.kind === "box" && (!preview.w || !preview.h)) return draw();
  if (original) {
    if (dragged && ["x", "y", "w", "h"].some(key => original[key] !== preview[key])) {
      Object.assign(original, preview);
      change(original);
    }
  } else {
    const mark = { id: crypto.randomUUID(), shot, frame: markFrame, ...preview, source: "user", note: "" };
    data.marks.push(mark);
    selectedId = mark.id;
    change(mark);
    renderTicks();
  }
  renderSidebar();
  draw();
});
for (const eventName of ["pointercancel", "lostpointercapture"]) {
  overlay.addEventListener(eventName, event => {
    if (gesture?.pointerId !== event.pointerId) return;
    gesture = undefined;
    draw();
  });
}

function playbackTick(now) {
  const next = startFrame + Math.floor(Math.max(0, now - startTime) * fps / 1000);
  if (next >= layout.totalFrames) return pausePlayback(layout.totalFrames);
  if (next !== frame) {
    frame = next;
    updateFrame();
  }
  if (playing) animation = requestAnimationFrame(playbackTick);
}

function togglePlayback() {
  if (gesture || !layout) return;
  if (playing) return pausePlayback();
  if (frame === layout.totalFrames) frame = 0;
  startFrame = frame;
  startTime = performance.now();
  playing = true;
  updateFrame(true);
  animation = requestAnimationFrame(playbackTick);
}

async function init() {
  if (!project) {
    const projects = await api("projects");
    for (const name of projects) {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = `/mark?${new URLSearchParams({ project: name })}`;
      link.textContent = name;
      item.append(link);
      $("projects").append(item);
    }
    $("projects").hidden = false;
    if (!projects.length) message("暂无期目录。");
    return;
  }

  $("project-link").hidden = false;
  data = await api("marks");
  try {
    spotlightEnabled = localStorage.getItem(spotlightStorageKey) !== "false";
  } catch {
    // Use the default when storage is unavailable.
  }
  updateSpotlightToggle();
  $("editor").hidden = false;
  renderSidebar();
  saveState();
  new ResizeObserver(refreshOverlay).observe(stage);
  seek.addEventListener("input", () => goTo(Number(seek.value)));
  const track = seek.parentElement;
  function scrub(event) {
    const bounds = track.getBoundingClientRect();
    goTo(Math.round(clamp((event.clientX - bounds.left) / bounds.width) * layout.totalFrames));
  }
  track.addEventListener("pointerdown", event => {
    if (seek.disabled || gesture || seekPointer !== undefined || event.button !== 0 || event.target.closest(".tick")) return;
    event.preventDefault();
    seek.focus({ preventScroll: true });
    seekPointer = event.pointerId;
    track.setPointerCapture(event.pointerId);
    scrub(event);
  });
  track.addEventListener("pointermove", event => {
    if (event.pointerId === seekPointer) scrub(event);
  });
  track.addEventListener("pointerup", event => {
    if (event.pointerId === seekPointer) scrub(event);
  });
  track.addEventListener("lostpointercapture", event => {
    if (event.pointerId === seekPointer) seekPointer = undefined;
  });
  $("play").addEventListener("click", togglePlayback);
  spotlightToggle.addEventListener("click", toggleSpotlight);
  $("save").addEventListener("click", save);
  $("remove").addEventListener("click", removeSelected);
  $("note").addEventListener("input", event => {
    const mark = selectedMark();
    mark.note = event.target.value;
    change(mark);
    const source = $("marks").querySelector('[aria-pressed="true"] .source.agent');
    if (source) source.textContent = "Agent · 已编辑";
  });

  document.addEventListener("keydown", event => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      save();
      return;
    }
    if (event.key.toLowerCase() === "f" && !event.repeat && !event.isComposing &&
        !event.metaKey && !event.ctrlKey && !event.altKey &&
        !event.target.matches("select, textarea, input:not([type=range])") && !event.target.isContentEditable) {
      event.preventDefault();
      toggleSpotlight();
      return;
    }
    if (event.target.matches("button, select, textarea, input:not([type=range])") || gesture ||
        event.metaKey || event.ctrlKey || event.altKey) return;
    if (event.code === "Space") {
      event.preventDefault();
      togglePlayback();
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      const direction = event.key === "ArrowLeft" ? -1 : 1;
      goTo(frame + direction * (event.shiftKey ? 10 : 1));
    } else if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      removeSelected();
    }
  });
  await loadShots();
  window.addEventListener("beforeunload", event => {
    if (revision !== savedRevision) event.preventDefault();
  });
}

setupDetailsSplitter();
init().catch(error => message(error.message));
