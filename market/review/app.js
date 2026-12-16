const $ = id => document.getElementById(id);
const video = $("video");
const overlay = $("overlay");
const input = $("note");
const projectSelect = $("project");
const versionSelect = $("version");
const seek = $("seek");
const fps = 30;
const labels = ["运镜/构图", "字幕/文案", "贴纸/高亮", "音频/节奏", "剪辑/时长"];
const controls = ["play", "play-full", "previous", "next", "speed", "seek"];
const draftHelp = "可连续点击/画框标多处 · Space 播本镜 · ↑↓ 切镜";

let project = "";
let versions = [];
let version;
let shots = [];
let notes = [];
let selected;
let draft;
let drag;
let tag = "";
let frame = 0;
let frames = 0;
let playMode = "shot";
let activeShot;
let rafGuard = 0;
let saving = false;
let projectRequest = 0;
let undoStack = [];

function endpoint(route, params = {}) {
  return "/api/review/" + route + "?" + new URLSearchParams(params);
}

async function api(route, params, data) {
  const response = await fetch(endpoint(route, params), data === undefined ? undefined : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "请求失败");
  return result;
}

function message(text = "") {
  $("message").textContent = text;
  $("message").hidden = !text;
}

function element(tagName, className, text) {
  const node = document.createElement(tagName);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function setOptions(select, choices, empty) {
  select.replaceChildren(...choices.map(([value, label]) => new Option(label, value)));
  if (!choices.length) select.add(new Option(empty, ""));
  select.disabled = !choices.length;
}

function timecode(value) {
  return [Math.floor(value / (fps * 3600)), Math.floor(value / (fps * 60)) % 60,
    Math.floor(value / fps) % 60, value % fps].map(part => String(part).padStart(2, "0")).join(":");
}

const shotAt = at => shots.find(shot => at >= shot.from && at < shot.to);
const shotEndFrame = shot => Math.max(shot.from, Math.min(shot.to, frames) - 1);
const filename = id => id.split("/").at(-1);
const canWrite = () => version?.isLatest && !saving && video.readyState >= 2 && !video.seeking;

function noteMarks(item) {
  if (!item) return [];
  if (Array.isArray(item.marks)) return item.marks;
  if (item.kind === "point") return [{ kind: "point", x: item.x, y: item.y }];
  if (item.kind === "box") return [{ kind: "box", x: item.x, y: item.y, w: item.w, h: item.h }];
  return [];
}

function removeDraftMark(index) {
  if (!draft || draft.frame !== frame) return;
  draft.marks.splice(index, 1);
  if (!draft.marks.length) draft = undefined;
  paintMark();
  updateControls();
}

function annotations(item, { removable = false } = {}) {
  return noteMarks(item).map((mark, index) => {
    const node = element("span", "annotation " + mark.kind + (removable ? " removable" : ""));
    node.style.left = mark.x * 100 + "%";
    node.style.top = mark.y * 100 + "%";
    if (mark.kind === "box") {
      node.style.width = mark.w * 100 + "%";
      node.style.height = mark.h * 100 + "%";
    }
    const badge = element("span", "mark-badge", String(index + 1));
    if (removable) {
      const trigger = mark.kind === "point" ? node : badge;
      trigger.title = "点击移除标注 #" + (index + 1);
      trigger.addEventListener("pointerdown", event => {
        event.stopPropagation();
        event.preventDefault();
        removeDraftMark(index);
      });
    }
    node.append(badge);
    return node;
  });
}

function paintMark() {
  const activeDraft = draft?.frame === frame ? draft : null;
  const activeSelected = !activeDraft && selected?.targetFile === version?.id && selected?.frame === frame ? selected : null;
  const count = activeDraft ? activeDraft.marks.length : 0;
  const nodes = activeDraft ? annotations(activeDraft, { removable: true })
    : activeSelected ? annotations(activeSelected) : [];
  overlay.replaceChildren(...nodes);
  $("clear-mark").hidden = count === 0;
  $("draft-hint").textContent = count > 0
    ? `第 ${frame} 帧已标 ${count} 处（可继续点/框叠加 · 点序号或 Cmd+Z 撤销）`
    : draftHelp;
}

function clearDraftMark() {
  draft = drag = undefined;
  paintMark();
  updateControls();
}

function updateControls() {
  const playing = !video.paused;
  $("play").textContent = playing && playMode === "shot" ? "暂停" : "播放本镜";
  $("play-full").textContent = playing && playMode === "full" ? "暂停全片" : "全片播放";
  const hasShots = Boolean(frames && shots.length);
  $("prev-shot").disabled = !hasShots;
  $("next-shot").disabled = !hasShots;
  $("submit").disabled = !canWrite();
  overlay.classList.toggle("editable", Boolean(canWrite()));
}

function showFrame(value) {
  const next = frames ? Math.max(0, Math.min(frames - 1, value)) : 0;
  if (next !== frame) {
    frame = next;
    paintMark();
  }
  const shot = shotAt(frame);
  seek.value = frame;
  $("clock").textContent = "第 " + frame + " 帧 · " + timecode(frame) + " · " + (shot?.id ?? "—");
  $("clock").title = shot ? [shot.camera, shot.note].filter(Boolean).join(" · ") : "";
  for (const segment of $("segments").children) segment.classList.toggle("active", segment.dataset.shot === shot?.id);
}

function drawTimeline() {
  const segments = [];
  for (const shot of shots) {
    const duration = Math.min(shot.to, frames) - shot.from;
    if (duration <= 0) continue;
    const segment = element("span", "segment", shot.id);
    segment.dataset.shot = shot.id;
    segment.style.left = shot.from / frames * 100 + "%";
    segment.style.width = duration / frames * 100 + "%";
    segments.push(segment);
  }
  $("segments").replaceChildren(...segments);
}

function seekToFrame(value) {
  const target = Math.max(0, Math.min(frames - 1, value));
  video.currentTime = Math.min((target + 0.25) / fps, (target / fps + video.duration) / 2);
  showFrame(target);
}

function goToFrame(value, manual = true) {
  if (!frames) return;
  if (manual) {
    video.pause();
    activeShot = undefined;
  }
  seekToFrame(value);
  updateControls();
}

function stopAtShotBoundary() {
  if (playMode !== "shot" || !activeShot || video.paused) return false;
  const stopAt = Math.min(activeShot.to, frames);
  if (video.ended || video.currentTime >= (stopAt - 0.05) / fps) {
    const endFrame = shotEndFrame(activeShot);
    video.pause();
    seekToFrame(endFrame);
    updateControls();
    return true;
  }
  return false;
}

function runBoundaryGuard() {
  cancelAnimationFrame(rafGuard);
  if (video.paused || playMode !== "shot" || !activeShot) return;
  if (stopAtShotBoundary()) return;
  rafGuard = requestAnimationFrame(runBoundaryGuard);
}

function syncPlayback(current) {
  if (!frames || video.seeking) return;
  if (playMode === "shot" && activeShot && (!video.paused || video.ended)) {
    const stopAt = Math.min(activeShot.to, frames);
    if (current >= stopAt || stopAtShotBoundary()) {
      if (!video.paused) video.pause();
      seekToFrame(shotEndFrame(activeShot));
      updateControls();
      return;
    }
  }
  showFrame(current);
}

function toggleShotPlayback() {
  if (!frames) return;
  if (!video.paused) {
    video.pause();
    return;
  }
  const current = shotAt(frame);
  if (!current) {
    toggleFullPlayback();
    return;
  }
  playMode = "shot";
  activeShot = current;
  const endFrame = shotEndFrame(current);
  if (frame >= endFrame) seekToFrame(current.from);
  video.play().then(runBoundaryGuard).catch(error => message(error.message));
  updateControls();
}

function toggleFullPlayback() {
  if (!frames) return;
  if (!video.paused) {
    if (playMode === "shot") {
      playMode = "full";
      activeShot = undefined;
      cancelAnimationFrame(rafGuard);
      updateControls();
      return;
    }
    video.pause();
    return;
  }
  playMode = "full";
  activeShot = undefined;
  if (frame >= frames - 1) seekToFrame(0);
  video.play().catch(error => message(error.message));
  updateControls();
}

function stepShot(delta) {
  if (!frames || !shots.length) return;
  message();
  if (delta > 0) {
    const next = shots.find(shot => shot.from > frame);
    if (!next) {
      message("已是最后一个片段");
      return;
    }
    goToFrame(next.from);
    return;
  }
  const index = shots.findIndex(shot => frame >= shot.from && frame < shot.to);
  if (index > 0) {
    goToFrame(shots[index - 1].from);
    return;
  }
  if (index === 0) {
    if (frame !== shots[0].from) goToFrame(shots[0].from);
    else message("已是第一个片段");
    return;
  }
  const prev = [...shots].reverse().find(shot => shot.from < frame);
  if (prev) goToFrame(prev.from);
  else message("已是第一个片段");
}

if ("requestVideoFrameCallback" in video) {
  const onFrame = (_now, metadata) => {
    syncPlayback(Math.round(metadata.mediaTime * fps));
    video.requestVideoFrameCallback(onFrame);
  };
  video.requestVideoFrameCallback(onFrame);
} else {
  video.addEventListener("timeupdate", () => syncPlayback(Math.floor(video.currentTime * fps)));
}
video.addEventListener("ended", () => syncPlayback(frames));
video.addEventListener("pause", () => cancelAnimationFrame(rafGuard));
for (const event of ["play", "pause", "seeking", "seeked", "loadeddata"]) video.addEventListener(event, updateControls);

video.addEventListener("loadedmetadata", () => {
  frames = Math.ceil(video.duration * fps - 1e-5);
  $("picture").style.setProperty("--ratio", video.videoWidth / video.videoHeight);
  $("picture").hidden = false;
  $("placeholder").hidden = true;
  for (const control of controls) $(control).disabled = !frames;
  drawTimeline();
  seek.max = Math.max(0, frames - 1);
  frame = 0;
  showFrame(0);
  updateControls();
  if (selected && selected.targetFile === version?.id) goToFrame(selected.frame);
});
video.addEventListener("error", () => {
  if (version) message("无法播放 " + version.name);
});

function resetDraft() {
  draft = drag = undefined;
  input.value = "";
  selectTag("");
  paintMark();
}

function chooseVersion(id, note) {
  version = versions.find(item => item.id === id);
  versionSelect.value = version?.id ?? "";
  selected = note && note.targetFile === version?.id ? note : undefined;
  activeShot = undefined;
  playMode = "shot";
  frames = 0;
  frame = 0;
  video.pause();
  for (const control of controls) $(control).disabled = true;
  seek.max = 0;
  drawTimeline();
  showFrame(0);
  resetDraft();
  $("picture").hidden = true;
  $("placeholder").hidden = false;
  $("placeholder").textContent = version ? "正在载入视频…" : "没有可审片的 MP4";
  $("composer").hidden = !version?.isLatest;
  $("readonly").hidden = !version || version.isLatest;
  $("history").open = false;
  if (version) {
    video.src = endpoint("video", { project, file: version.id });
    video.playbackRate = Number($("speed").value);
  } else {
    video.removeAttribute("src");
    video.load();
  }
  updateControls();
  renderNotes();
}

async function loadProject(name) {
  const request = ++projectRequest;
  project = name;
  versions = shots = notes = [];
  undoStack = [];
  setOptions(versionSelect, [], "正在读取…");
  chooseVersion();
  $("placeholder").textContent = "正在读取版本…";
  $("station").setAttribute("aria-busy", "true");
  message();
  try {
    const params = { project: name };
    const [files, stored, context] = await Promise.all([
      api("versions", params), api("notes", params), api("context", params).catch(error => ({ shots: [], error })),
    ]);
    if (request !== projectRequest) return;
    versions = files;
    notes = stored.notes;
    shots = context.shots;
    setOptions(versionSelect, files.map(file => [file.id, file.name + " · " + file.dir +
      (file.isLatest ? " · 最新" : " · 只读回看")]), "无版本");
    chooseVersion(files[0]?.id);
    if (context.error) message(context.error.message);
  } catch (error) {
    if (request === projectRequest) {
      $("placeholder").textContent = "读取项目失败";
      message(error.message);
    }
  } finally {
    if (request === projectRequest) $("station").setAttribute("aria-busy", "false");
  }
}

function jump(note) {
  if (saving) return;
  if (note.targetFile !== version?.id) {
    if (!versions.some(file => file.id === note.targetFile)) {
      return message("原版本文件已移除 · " + filename(note.targetFile));
    }
    message();
    return chooseVersion(note.targetFile, note);
  }
  selected = note;
  draft = undefined;
  goToFrame(note.frame);
  paintMark();
  paintSelection();
}

function noteCard(note) {
  const card = element("article", "card " + note.status);
  card.dataset.note = note.id;
  const otherVersion = note.targetFile !== version?.id;
  const marks = noteMarks(note);
  const link = element("button", "card-jump");
  link.addEventListener("click", () => jump(note));
  if (otherVersion && note.screenshot) {
    const thumb = element("span", "thumbnail");
    const image = document.createElement("img");
    image.alt = "原帧截图";
    image.loading = "lazy";
    image.src = endpoint("screenshot", { project, file: note.screenshot });
    thumb.append(image, ...annotations(note));
    link.append(thumb);
  }
  const info = element("span");
  const markSummary = marks.length > 1 ? marks.length + " 处标注" : marks.length === 1 ? "1 处标注" : "";
  const meta = [note.tag, "第 " + note.frame + " 帧", note.timecode, note.shotId, markSummary,
    otherVersion ? "来自 " + filename(note.targetFile) : ""].filter(Boolean);
  info.append(element("span", "card-meta", meta.join(" · ")), element("span", "card-text", note.text));
  link.append(info);
  const actions = element("div", "actions");
  const resolved = note.status === "resolved";
  const status = element("button", "", resolved ? "重新打开" : "标为已解决");
  const remove = element("button", "", "删除");
  status.addEventListener("click", () => save({ op: "status", id: note.id, status: resolved ? "open" : "resolved" }));
  remove.addEventListener("click", () => save({ op: "delete", id: note.id }));
  actions.append(status, remove);
  card.append(link, actions);
  return card;
}

function paintSelection() {
  for (const card of document.querySelectorAll(".card")) {
    card.classList.toggle("selected", card.dataset.note === selected?.id);
  }
}

function renderNotes() {
  const current = notes.filter(note => note.targetFile === version?.id);
  const former = version?.isLatest ? notes.filter(note => note.targetFile !== version.id) : [];
  $("notes-list").replaceChildren(...current.map(noteCard));
  $("history-list").replaceChildren(...former.map(noteCard));
  $("history").hidden = !former.length;
  $("history-title").textContent = "历史版本记录（" + former.length + "）";
  $("empty").hidden = Boolean(current.length);
  const openCurrent = current.filter(note => note.status === "open");
  $("copy").disabled = !openCurrent.length;
  $("copy").textContent = openCurrent.length ? `复制待修改意见 (${openCurrent.length})` : "复制待修改意见";
  paintSelection();
}

async function save(operation, { recordUndo = true, notice = "" } = {}) {
  if (saving) return;
  const previousStatus = operation.op === "status" ? notes.find(item => item.id === operation.id)?.status : undefined;
  saving = input.readOnly = projectSelect.disabled = versionSelect.disabled = true;
  updateControls();
  message();
  try {
    const result = await api("notes", { project }, operation);
    notes = result.notes;
    if (recordUndo) {
      if (operation.op === "add") {
        undoStack.push({ op: "delete", id: operation.note.id, label: "已撤销刚提交的意见" });
      } else if (operation.op === "status" && previousStatus) {
        undoStack.push({ op: "status", id: operation.id, status: previousStatus, label: "已还原意见状态" });
      }
    }
    const found = notes.find(note => note.id === selected?.id);
    selected = found?.targetFile === version?.id ? found : undefined;
    if (operation.op === "add") {
      selected = notes.find(note => note.id === operation.note.id);
      resetDraft();
    }
    renderNotes();
    paintMark();
    if (notice) message(notice);
  } catch (error) {
    message(error.message);
  } finally {
    saving = input.readOnly = projectSelect.disabled = false;
    versionSelect.disabled = !versions.length;
    updateControls();
  }
}

function selectTag(value) {
  tag = value;
  for (const button of $("tags").children) button.setAttribute("aria-pressed", String(button.textContent === tag));
}
for (const label of labels) {
  const button = element("button", "", label);
  button.type = "button";
  button.setAttribute("aria-pressed", "false");
  button.addEventListener("click", () => { if (!saving) selectTag(tag === label ? "" : label); });
  $("tags").append(button);
}

$("composer").addEventListener("submit", event => {
  event.preventDefault();
  if (!canWrite() || !input.value.trim()) return;
  video.pause();
  const marks = draft?.frame === frame ? draft.marks : [];
  const note = {
    id: crypto.randomUUID(), targetFile: version.id, frame,
    timecode: timecode(frame), shotId: shotAt(frame)?.id ?? null,
    marks, tag, text: input.value.trim(), status: "open",
  };
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, 720 / Math.max(video.videoWidth, video.videoHeight));
  canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
  canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
  try {
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    save({ op: "add", note, screenshotDataUrl: canvas.toDataURL("image/jpeg", 0.85) });
  } catch (error) {
    message("无法截取视频帧：" + error.message);
  }
});
input.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
    event.preventDefault();
    $("composer").requestSubmit();
  }
});
input.addEventListener("focus", () => video.pause());

function pointerPosition(event, rect) {
  const unit = value => Math.min(1, Math.max(0, value));
  return { x: unit((event.clientX - rect.left) / rect.width), y: unit((event.clientY - rect.top) / rect.height) };
}

function moveMark(event) {
  if (event.pointerId !== drag?.pointerId) return;
  const { x, y } = pointerPosition(event, drag.rect);
  const start = drag.start;
  const left = Math.min(x, start.x);
  const top = Math.min(y, start.y);
  const w = Math.min(Math.abs(x - start.x), 1 - left);
  const h = Math.min(Math.abs(y - start.y), 1 - top);
  const current = w * drag.rect.width >= 4 && h * drag.rect.height >= 4
    ? { kind: "box", x: left, y: top, w, h }
    : { kind: "point", ...start };
  draft = { frame: drag.frame, marks: [...drag.baseMarks, current] };
  paintMark();
}

overlay.addEventListener("pointerdown", event => {
  if (!canWrite() || drag || event.button !== 0) return;
  event.preventDefault();
  video.pause();
  selected = undefined;
  paintSelection();
  const rect = overlay.getBoundingClientRect();
  const baseMarks = draft?.frame === frame ? [...draft.marks] : [];
  if (baseMarks.length >= 20) {
    message("单条意见最多叠加 20 处标注");
    return;
  }
  drag = { pointerId: event.pointerId, rect, start: pointerPosition(event, rect), frame, baseMarks };
  overlay.setPointerCapture(event.pointerId);
  moveMark(event);
});
overlay.addEventListener("pointermove", moveMark);
overlay.addEventListener("pointerup", event => {
  if (event.pointerId !== drag?.pointerId) return;
  moveMark(event);
  drag = undefined;
  input.focus({ preventScroll: true });
});
overlay.addEventListener("pointercancel", event => {
  if (event.pointerId !== drag?.pointerId) return;
  draft = drag.baseMarks.length ? { frame: drag.frame, marks: drag.baseMarks } : undefined;
  drag = undefined;
  paintMark();
});

$("clear-mark").addEventListener("click", clearDraftMark);
$("play").addEventListener("click", toggleShotPlayback);
$("play-full").addEventListener("click", toggleFullPlayback);
$("prev-shot").addEventListener("click", () => stepShot(-1));
$("next-shot").addEventListener("click", () => stepShot(1));
$("previous").addEventListener("click", () => goToFrame(frame - 1));
$("next").addEventListener("click", () => goToFrame(frame + 1));
$("speed").addEventListener("change", event => { video.playbackRate = Number(event.target.value); });
seek.addEventListener("input", () => goToFrame(Number(seek.value)));

function performUndo() {
  if (draft?.frame === frame && draft.marks.length) {
    draft.marks.pop();
    if (!draft.marks.length) draft = undefined;
    paintMark();
    updateControls();
    message(draft ? `已撤销上一处标注（剩余 ${draft.marks.length} 处）` : "已清空当前标注");
    return true;
  }
  if (!saving && undoStack.length) {
    const item = undoStack.pop();
    save({ op: item.op, id: item.id, status: item.status }, { recordUndo: false, notice: item.label });
    return true;
  }
  return false;
}

document.addEventListener("keydown", event => {
  if (event.defaultPrevented || event.isComposing) return;
  const inEditable = Boolean(event.target.closest("input, textarea, select, [contenteditable]"));
  if (event.key === "Escape" && draft?.frame === frame && draft.marks.length) {
    event.preventDefault();
    clearDraftMark();
    return;
  }
  if ((event.metaKey || event.ctrlKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "z") {
    if (inEditable && !(event.target === input && input.value === "")) return;
    if (performUndo()) event.preventDefault();
    return;
  }
  if (event.ctrlKey || event.altKey || event.metaKey || inEditable) return;
  if (event.key.toLowerCase() === "n" && !event.shiftKey && canWrite()) {
    event.preventDefault();
    video.pause();
    selected = undefined;
    paintSelection();
    input.focus({ preventScroll: true });
  } else if (event.code === "Space" && !event.target.closest("summary") && frames) {
    event.preventDefault();
    if (event.shiftKey) toggleFullPlayback();
    else toggleShotPlayback();
  } else if ((event.key === "ArrowUp" || event.key === "ArrowDown") && frames && shots.length) {
    event.preventDefault();
    stepShot(event.key === "ArrowDown" ? 1 : -1);
  } else if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && frames) {
    event.preventDefault();
    goToFrame(frame + (event.key === "ArrowLeft" ? -1 : 1));
  }
});

function formatMarkCoords(mark) {
  return ["x", "y", "w", "h"].filter(axis => mark[axis] !== undefined)
    .map(axis => axis + "=" + mark[axis].toFixed(4)).join(", ");
}

function markdown(note) {
  const marks = noteMarks(note);
  const coords = marks.length > 1
    ? marks.map((mark, index) => `标注${index + 1}(${formatMarkCoords(mark)})`).join(" + ")
    : marks.length === 1 ? formatMarkCoords(marks[0]) : "";
  const file = filename(note.targetFile).replace(/([\\*_])/g, "\\$1");
  const meta = ["**" + file + "**", "第 " + note.frame + " 帧", note.timecode,
    "镜头 " + (note.shotId ?? "—"), coords, note.tag || "未分类"].filter(Boolean);
  return "- " + meta.join(" · ") + "\n  " + note.text.replace(/\r?\n/g, "\n  ");
}

$("copy").addEventListener("click", async () => {
  const pending = notes.filter(note => note.targetFile === version?.id && note.status === "open");
  try {
    await navigator.clipboard.writeText("## 待修改意见\n\n" + pending.map(markdown).join("\n"));
    message("已复制当前版本 " + pending.length + " 条待修改意见");
  } catch (error) {
    message("无法复制意见：" + error.message);
  }
});

projectSelect.addEventListener("change", () => loadProject(projectSelect.value));
versionSelect.addEventListener("change", () => {
  if (saving) {
    versionSelect.value = version?.id ?? "";
    return;
  }
  message();
  chooseVersion(versionSelect.value);
});

try {
  const { projects, active } = await api("projects");
  setOptions(projectSelect, projects.map(name => [name, name]), "无项目");
  if (projects.length) {
    projectSelect.value = projects.includes(active) ? active : projects[0];
    await loadProject(projectSelect.value);
  } else {
    $("placeholder").textContent = "没有可审片的项目";
  }
} catch (error) {
  $("placeholder").textContent = "读取项目失败";
  message(error.message);
} finally {
  $("station").setAttribute("aria-busy", "false");
}
