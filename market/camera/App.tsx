import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Player, type PlayerRef } from "@remotion/player";
import {
  CameraWorkbenchStage,
  SKETCH_STARTER_PRESETS,
  buildAgentProtocol,
  buildCameraSketchPacket,
  clamp,
  evaluatePoseAtFrame,
  sortKeyframes,
  type CameraKeyframe,
  type CameraPresetProtocol,
  type CameraWorkbenchSpec,
  type CubicBezierTuple,
} from "../../src/workbench";
import { TimelineBar } from "./TimelineBar";

const F9_BEZIER: CubicBezierTuple = [0.333, 0, 0.667, 1];
const LINEAR_BEZIER: CubicBezierTuple = [0, 0, 1, 1];
const DEFAULT_PERSPECTIVE = 1333;

function cloneSpec(spec: CameraWorkbenchSpec): CameraWorkbenchSpec {
  return JSON.parse(JSON.stringify(spec));
}

/** 将任意预设归一为纯粹的 6 轴控制（zoom 折算入 z，关闭呼吸抖动与双窗花哨参数） */
function normalizeToSixAxisSpec(raw: CameraWorkbenchSpec): CameraWorkbenchSpec {
  const base = cloneSpec(raw);
  const perspective = DEFAULT_PERSPECTIVE;
  const keyframes = sortKeyframes(base.keyframes).map((kf, idx) => {
    const zoomEquivZ =
      Math.abs(kf.zoom - 1) > 0.005 ? perspective * (1 - 1 / Math.max(0.25, kf.zoom)) : 0;
    const mergedZ = clamp(Math.round(kf.z + zoomEquivZ), -700, 850);
    return {
      ...kf,
      label: kf.label || `关键帧 ${idx + 1}`,
      fx: clamp(Number(kf.fx.toFixed(3)), -0.1, 1.1),
      fy: clamp(Number(kf.fy.toFixed(3)), -0.1, 1.1),
      zoom: 1,
      z: mergedZ,
      rx: clamp(Number(kf.rx.toFixed(1)), -40, 40),
      ry: clamp(Number(kf.ry.toFixed(1)), -45, 45),
      rz: clamp(Number(kf.rz.toFixed(1)), -30, 30),
      wiggleAmp: 0,
    };
  });

  return {
    ...base,
    fps: 30,
    perspective,
    originX: 540,
    originY: 840,
    backdrop: "project-purple",
    shadow: { ...base.shadow, enabled: false },
    keyframes,
    cut: {
      ...base.cut,
      mode: "motion-swap",
      cutAtFrame: clamp(
        Math.round(base.cut?.cutAtFrame ?? Math.floor(base.durationInFrames / 2)),
        1,
        Math.max(2, base.durationInFrames - 2)
      ),
      relayOffsetX: 0,
      relayOffsetY: 0,
    },
    shotA: base.shotA ?? { kind: "builtin-placeholder-a", label: "占位画面 A" },
    shotB: base.shotB ?? { kind: "builtin-placeholder-b", label: "占位画面 B" },
  };
}

/* 统一 1.75px 矢量图标 */
const IconPlay = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
    <path d="M4.5 2.8a.8.8 0 0 1 1.22-.68l8.1 5.2a.8.8 0 0 1 0 1.36l-8.1 5.2A.8.8 0 0 1 4.5 13.2V2.8Z" />
  </svg>
);

const IconPause = () => (
  <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
    <rect x="3.5" y="2.5" width="3.2" height="11" rx="1" />
    <rect x="9.3" y="2.5" width="3.2" height="11" rx="1" />
  </svg>
);

const IconStepPrev = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <line x1="3.5" y1="3.5" x2="3.5" y2="12.5" />
    <polyline points="11.5 3.5 6.5 8 11.5 12.5" />
  </svg>
);

const IconStepNext = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <line x1="12.5" y1="3.5" x2="12.5" y2="12.5" />
    <polyline points="4.5 3.5 9.5 8 4.5 12.5" />
  </svg>
);

const IconReset = () => (
  <svg
    width="13"
    height="13"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <path d="M3.2 6.2A5.3 5.3 0 1 1 2.8 9.5" />
    <polyline points="3 2.6 3 6.4 6.8 6.4" />
  </svg>
);

const IconCopy = () => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <rect x="5.5" y="5.5" width="8" height="8" rx="1.8" />
    <path d="M10.5 5.5V3.8A1.3 1.3 0 0 0 9.2 2.5H3.8A1.3 1.3 0 0 0 2.5 3.8v5.4a1.3 1.3 0 0 0 1.3 1.3h1.7" />
  </svg>
);

const IconCheck = () => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 16 16"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <polyline points="3.2 8.4 6.6 11.8 12.8 4.5" />
  </svg>
);

type AxisSliderProps = {
  label: string;
  hint: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  onChange: (next: number) => void;
};

const AxisSlider: React.FC<AxisSliderProps> = ({
  label,
  hint,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}) => {
  const zeroPct = ((0 - min) / (max - min)) * 100;
  const valPct = ((clamp(value, min, max) - min) / (max - min)) * 100;
  const barLeft = Math.min(zeroPct, valPct);
  const barWidth = Math.abs(valPct - zeroPct);
  const isNonZero = Math.abs(value) >= (step < 1 ? 0.2 : 1);
  const formatted = step < 1 ? value.toFixed(1) : String(Math.round(value));

  return (
    <div className="axis-row">
      <div className="axis-head">
        <button
          type="button"
          className="axis-label-btn"
          onClick={() => onChange(0)}
          title="点击将该轴归零"
        >
          <span className="axis-name">{label}</span>
          <span className="axis-hint">{hint}</span>
        </button>

        <div className="axis-num-wrap">
          <input
            type="number"
            className={"axis-num mono" + (isNonZero ? " active" : "")}
            min={min}
            max={max}
            step={step}
            value={formatted}
            aria-label={label}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              if (!Number.isNaN(parsed)) {
                onChange(clamp(parsed, min, max));
              }
            }}
          />
          <span className="axis-unit mono">{unit}</span>
        </div>
      </div>

      <div className="axis-track-wrap" onDoubleClick={() => onChange(0)} title="双击归零">
        <div className="axis-rail">
          <div
            className="axis-fill"
            style={{ left: `${barLeft}%`, width: `${barWidth}%` }}
          />
          <div className="axis-zero-tick" style={{ left: `${zeroPct}%` }} />
        </div>
        <input
          type="range"
          className="axis-range"
          min={min}
          max={max}
          step={step}
          value={clamp(value, min, max)}
          aria-label={label}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      </div>
    </div>
  );
};

const DURATION_OPTIONS = [
  { label: "1.5s", frames: 45 },
  { label: "2.0s", frames: 60 },
  { label: "3.0s", frames: 90 },
  { label: "4.0s", frames: 120 },
];

export const WorkbenchApp: React.FC = () => {
  const starter = SKETCH_STARTER_PRESETS[0];
  const playerRef = useRef<PlayerRef | null>(null);

  const [spec, setSpec] = useState<CameraWorkbenchSpec>(() =>
    normalizeToSixAxisSpec(starter.spec)
  );
  const [activePresetId, setActivePresetId] = useState<string>(starter.presetId);
  const [customPresets, setCustomPresets] = useState<CameraPresetProtocol[]>([]);

  const [currentFrame, setCurrentFrame] = useState<number>(0);
  const [playing, setPlaying] = useState<boolean>(false);
  const [loop, setLoop] = useState<boolean>(true);
  const [showSafeGuides, setShowSafeGuides] = useState<boolean>(false);

  const [intentNote, setIntentNote] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);
  const [showPacketPreview, setShowPacketPreview] = useState<boolean>(false);
  const [saveTitle, setSaveTitle] = useState<string>("");
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // 加载用户保存的自定义模板
  useEffect(() => {
    fetch("/api/camera/presets")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.presets)) {
          setCustomPresets(data.presets);
        }
      })
      .catch(() => {});
  }, []);

  // 同步 Remotion Player 帧状态
  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;

    const onFrame = () => setCurrentFrame(player.getCurrentFrame());
    const onPlay = () => setPlaying(true);
    const onPause = () => {
      setPlaying(false);
      setCurrentFrame(player.getCurrentFrame());
    };
    const onEnded = () => setPlaying(false);

    player.addEventListener("frameupdate", onFrame);
    player.addEventListener("play", onPlay);
    player.addEventListener("pause", onPause);
    player.addEventListener("ended", onEnded);

    return () => {
      player.removeEventListener("frameupdate", onFrame);
      player.removeEventListener("play", onPlay);
      player.removeEventListener("pause", onPause);
      player.removeEventListener("ended", onEnded);
    };
  }, [spec.durationInFrames, spec.fps]);

  const seekTo = useCallback(
    (frame: number) => {
      const f = clamp(Math.round(frame), 0, Math.max(0, spec.durationInFrames - 1));
      setCurrentFrame(f);
      playerRef.current?.seekTo(f);
    },
    [spec.durationInFrames]
  );

  const togglePlay = useCallback(() => {
    const player = playerRef.current;
    if (!player) return;
    if (player.isPlaying()) {
      player.pause();
    } else {
      player.play();
    }
  }, []);

  // 全局键盘快捷键：空格播放/暂停，左右方向键逐帧步进
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName ?? "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        playerRef.current?.pause();
        seekTo(currentFrame - (e.shiftKey ? 5 : 1));
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        playerRef.current?.pause();
        seekTo(currentFrame + (e.shiftKey ? 5 : 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentFrame, seekTo, togglePlay]);

  const sortedKfs = useMemo(() => sortKeyframes(spec.keyframes), [spec.keyframes]);

  const isSmoothEase = useMemo(() => {
    const first = sortedKfs[0]?.bezierOut ?? F9_BEZIER;
    return !(
      Math.abs(first[0] - first[1]) < 0.01 && Math.abs(first[2] - first[3]) < 0.01
    );
  }, [sortedKfs]);

  // 当前播放头处的实时 6 轴姿态
  const livePose = useMemo(
    () => evaluatePoseAtFrame(spec, currentFrame).pose,
    [spec, currentFrame]
  );

  const kfAtCurrent = useMemo(
    () => sortedKfs.find((k) => k.frame === currentFrame) ?? null,
    [sortedKfs, currentFrame]
  );

  // 拖动任一滑块：若当前帧已有关键帧则更新，否则在当前帧自动打关键帧（对齐 AE 码表手感）
  const updatePoseAtCurrentFrame = useCallback(
    (patch: Partial<Pick<CameraKeyframe, "fx" | "fy" | "z" | "rx" | "ry" | "rz">>) => {
      playerRef.current?.pause();
      setSpec((prev) => {
        const existing = prev.keyframes.find((k) => k.frame === currentFrame);
        if (existing) {
          return {
            ...prev,
            keyframes: prev.keyframes.map((k) =>
              k.id === existing.id ? { ...k, ...patch } : k
            ),
          };
        }
        const sampled = evaluatePoseAtFrame(prev, currentFrame).pose;
        const curve: CubicBezierTuple = isSmoothEase ? F9_BEZIER : LINEAR_BEZIER;
        const created: CameraKeyframe = {
          id: `kf-${Date.now().toString(36)}`,
          label: `F${currentFrame}`,
          frame: currentFrame,
          fx: sampled.fx,
          fy: sampled.fy,
          zoom: 1,
          z: Math.round(sampled.z),
          rx: Number(sampled.rx.toFixed(1)),
          ry: Number(sampled.ry.toFixed(1)),
          rz: Number(sampled.rz.toFixed(1)),
          wiggleAmp: 0,
          bezierOut: curve,
          ...patch,
        };
        return {
          ...prev,
          keyframes: sortKeyframes([...prev.keyframes, created]),
        };
      });
    },
    [currentFrame, isSmoothEase]
  );

  const resetCurrentPose = () => {
    updatePoseAtCurrentFrame({
      fx: 0.5,
      fy: 0.5,
      z: 0,
      rx: 0,
      ry: 0,
      rz: 0,
    });
  };

  const addKeyframeAtCurrent = () => {
    if (kfAtCurrent) return;
    updatePoseAtCurrentFrame({});
    showToast(`已在第 ${currentFrame} 帧打上关键帧`);
  };

  const removeKeyframeAtCurrent = () => {
    if (!kfAtCurrent || sortedKfs.length <= 2) return;
    setSpec((prev) => ({
      ...prev,
      keyframes: sortKeyframes(prev.keyframes.filter((k) => k.id !== kfAtCurrent.id)),
    }));
    showToast(`已移除第 ${currentFrame} 帧的关键帧`);
  };

  const moveKeyframe = (id: string, nextFrame: number) => {
    const maxF = spec.durationInFrames - 1;
    const clamped = clamp(Math.round(nextFrame), 0, maxF);
    setSpec((prev) => {
      if (prev.keyframes.some((k) => k.id !== id && k.frame === clamped)) {
        return prev;
      }
      return {
        ...prev,
        keyframes: sortKeyframes(
          prev.keyframes.map((k) => (k.id === id ? { ...k, frame: clamped } : k))
        ),
      };
    });
  };

  const toggleEase = (smooth: boolean) => {
    const nextCurve = smooth ? F9_BEZIER : LINEAR_BEZIER;
    setSpec((prev) => ({
      ...prev,
      keyframes: prev.keyframes.map((k) => ({ ...k, bezierOut: nextCurve })),
    }));
  };

  const changeDuration = (nextFrames: number) => {
    const dur = clamp(Math.round(nextFrames), 30, 180);
    playerRef.current?.pause();
    setSpec((prev) => {
      const oldMax = Math.max(1, prev.durationInFrames - 1);
      const newMax = dur - 1;
      const ratio = newMax / oldMax;
      const sorted = sortKeyframes(prev.keyframes);
      const scaled = sorted.map((kf, idx) => ({
        ...kf,
        frame:
          idx === 0
            ? 0
            : idx === sorted.length - 1
              ? newMax
              : clamp(Math.round(kf.frame * ratio), 1, newMax - 1),
      }));
      return {
        ...prev,
        durationInFrames: dur,
        keyframes: scaled,
        cut: {
          ...prev.cut,
          cutAtFrame: clamp(Math.round(prev.cut.cutAtFrame * ratio), 1, newMax - 1),
        },
      };
    });
    setCurrentFrame((f) => clamp(f, 0, dur - 1));
  };

  const applyPreset = (preset: CameraPresetProtocol) => {
    playerRef.current?.pause();
    const normalized = normalizeToSixAxisSpec(preset.spec);
    setSpec(normalized);
    setActivePresetId(preset.presetId);
    setCurrentFrame(0);
    setTimeout(() => playerRef.current?.seekTo(0), 0);
  };

  const handleUploadShot = (slot: "A" | "B", file: File) => {
    const url = URL.createObjectURL(file);
    const isVideo = file.type.startsWith("video/") || /\.(mp4|mov|webm)$/i.test(file.name);
    const media = {
      kind: "custom-url" as const,
      src: url,
      isVideo,
      videoStartSec: 0,
      label: file.name,
    };
    setSpec((prev) => (slot === "A" ? { ...prev, shotA: media } : { ...prev, shotB: media }));
    showToast(`已替换占位图 ${slot}：${file.name}`);
  };

  const handleResetShot = (slot: "A" | "B") => {
    setSpec((prev) =>
      slot === "A"
        ? { ...prev, shotA: { kind: "builtin-placeholder-a", label: "占位画面 A" } }
        : { ...prev, shotB: { kind: "builtin-placeholder-b", label: "占位画面 B" } }
    );
  };

  const agentPacket = useMemo(
    () => buildCameraSketchPacket(intentNote, spec),
    [intentNote, spec]
  );

  const copyForAgent = async () => {
    try {
      await navigator.clipboard.writeText(agentPacket);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setShowPacketPreview(true);
      showToast("浏览器限制自动复制，请在下方文本框全选复制");
    }
  };

  const saveAsCustomTemplate = async () => {
    const title = saveTitle.trim();
    if (!title) {
      showToast("请先输入一个简短模板名");
      return;
    }
    const slug = `custom-${Date.now().toString(36)}`;
    const payload = buildAgentProtocol(
      {
        presetId: slug,
        name: title,
        usageNote: intentNote.trim() || "自定义 3D 轨迹模板",
        tags: ["自定义轨迹"],
      },
      spec
    );
    try {
      const res = await fetch("/api/camera/presets", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || "保存失败");
      if (Array.isArray(data.presets)) setCustomPresets(data.presets);
      setActivePresetId(payload.presetId);
      setSaveTitle("");
      showToast(`已存为顶栏模板：${title}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : "保存失败");
    }
  };

  const deleteCustomTemplate = async (presetId: string) => {
    try {
      const res = await fetch(`/api/camera/presets?id=${encodeURIComponent(presetId)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data.presets)) {
        setCustomPresets(data.presets);
      }
    } catch {}
  };

  const posX = Number(((livePose.fx - 0.5) * 100).toFixed(1));
  const posY = Number(((livePose.fy - 0.5) * 100).toFixed(1));
  const distZ = Math.round(livePose.z);
  const rotX = Number(livePose.rx.toFixed(1));
  const rotY = Number(livePose.ry.toFixed(1));
  const rotZ = Number(livePose.rz.toFixed(1));

  const shotALabel =
    spec.shotA.kind === "custom-url" && spec.shotA.label
      ? spec.shotA.label
      : "占位画面 A";
  const shotBLabel =
    spec.shotB.kind === "custom-url" && spec.shotB.label
      ? spec.shotB.label
      : "占位画面 B";

  return (
    <div className="sketch-app">
      {/* 顶栏：标题 + 起步示意模板 + 时长/安全区 */}
      <header className="sketch-topbar">
        <div className="brand-group">
          <span className="brand-mark" aria-hidden />
          <h1 className="brand-title">3D 运镜示意台</h1>
        </div>

        <nav className="preset-bar" aria-label="起步轨迹模板">
          {SKETCH_STARTER_PRESETS.map((p) => (
            <button
              key={p.presetId}
              type="button"
              className={"preset-chip" + (activePresetId === p.presetId ? " active" : "")}
              onClick={() => applyPreset(p)}
              title={p.usageNote}
            >
              {p.name}
            </button>
          ))}
          {customPresets.map((p) => (
            <span
              key={p.presetId}
              className={"preset-chip custom" + (activePresetId === p.presetId ? " active" : "")}
            >
              <button type="button" onClick={() => applyPreset(p)} title={p.usageNote}>
                {p.name}
              </button>
              <button
                type="button"
                className="preset-chip-del"
                aria-label={`删除 ${p.name}`}
                onClick={() => deleteCustomTemplate(p.presetId)}
              >
                ×
              </button>
            </span>
          ))}
        </nav>

        <div className="top-tools">
          <div className="duration-group" role="group" aria-label="片段总时长">
            {DURATION_OPTIONS.map((opt) => (
              <button
                key={opt.frames}
                type="button"
                className={
                  "dur-btn mono" + (spec.durationInFrames === opt.frames ? " active" : "")
                }
                onClick={() => changeDuration(opt.frames)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className={"guide-btn" + (showSafeGuides ? " active" : "")}
            onClick={() => setShowSafeGuides((v) => !v)}
            title="叠加显示 1080×1920 橙框安全区与绿框视觉重心"
          >
            安全框
          </button>
        </div>
      </header>

      {/* 主体左侧：9:16 实时舞台 + 紧凑播放控制 */}
      <main className="stage-viewport">
        <div className="canvas-frame">
          <Player
            ref={playerRef}
            component={CameraWorkbenchStage}
            inputProps={{
              spec,
              guides: {
                showSafeArea: showSafeGuides,
                showFocusBox: showSafeGuides,
                showSubtitleBand: showSafeGuides,
                showHud: false,
              },
            }}
            durationInFrames={spec.durationInFrames}
            fps={spec.fps}
            compositionWidth={1080}
            compositionHeight={1920}
            loop={loop}
            clickToPlay
            style={{ width: "100%", height: "100%" }}
          />
        </div>

        <div className="transport-strip">
          <button
            type="button"
            className="play-btn"
            onClick={togglePlay}
            aria-label={playing ? "暂停" : "播放"}
          >
            {playing ? <IconPause /> : <IconPlay />}
            <span>{playing ? "暂停" : "播放"}</span>
          </button>

          <div className="step-group">
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                playerRef.current?.pause();
                seekTo(currentFrame - 1);
              }}
              title="上一帧 (←)"
              aria-label="上一帧"
            >
              <IconStepPrev />
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => {
                playerRef.current?.pause();
                seekTo(currentFrame + 1);
              }}
              title="下一帧 (→)"
              aria-label="下一帧"
            >
              <IconStepNext />
            </button>
          </div>

          <span className="timecode mono">
            {(currentFrame / spec.fps).toFixed(2)}s
            <span className="timecode-sep">/</span>
            F{String(currentFrame).padStart(2, "0")}
          </span>

          <button
            type="button"
            className={"loop-toggle" + (loop ? " active" : "")}
            onClick={() => setLoop((v) => !v)}
          >
            循环
          </button>
        </div>
      </main>

      {/* 主体右侧：一屏无分页 6 轴摄像机控制面板 */}
      <aside className="control-dock" aria-label="摄像机参数控制">
        {/* 当前帧与关键帧导航 */}
        <section className="dock-section kf-status-bar">
          <div className="kf-status-head">
            <div className="kf-current-info">
              <span className="kf-frame-readout mono">
                第 {currentFrame} 帧 ({(currentFrame / spec.fps).toFixed(2)}s)
              </span>
              <span className={"kf-state-tag" + (kfAtCurrent ? " is-kf" : "")}>
                {kfAtCurrent
                  ? `关键帧 #${sortedKfs.findIndex((k) => k.id === kfAtCurrent.id) + 1}`
                  : "拉滑块自动打帧"}
              </span>
            </div>

            <button
              type="button"
              className="reset-pose-btn"
              onClick={resetCurrentPose}
              title="将当前帧的位置与角度全部归零回正"
            >
              <IconReset />
              <span>回正</span>
            </button>
          </div>

          <div className="kf-jump-list" role="list" aria-label="关键帧快捷跳转">
            {sortedKfs.map((kf, idx) => (
              <button
                key={kf.id}
                type="button"
                className={"kf-jump-pill mono" + (kf.frame === currentFrame ? " active" : "")}
                onClick={() => {
                  playerRef.current?.pause();
                  seekTo(kf.frame);
                }}
              >
                #{idx + 1} · F{kf.frame}
              </button>
            ))}
          </div>
        </section>

        {/* 组 1：拍摄位置与距离 */}
        <section className="dock-section">
          <h2 className="dock-heading">拍摄位置与距离</h2>
          <div className="sliders-stack">
            <AxisSlider
              label="水平位置 X"
              hint="左 ← 0 → 右"
              value={posX}
              min={-60}
              max={60}
              step={1}
              unit="%"
              onChange={(v) =>
                updatePoseAtCurrentFrame({ fx: Number((0.5 + v / 100).toFixed(3)) })
              }
            />
            <AxisSlider
              label="垂直位置 Y"
              hint="上 ← 0 → 下"
              value={posY}
              min={-60}
              max={60}
              step={1}
              unit="%"
              onChange={(v) =>
                updatePoseAtCurrentFrame({ fy: Number((0.5 + v / 100).toFixed(3)) })
              }
            />
            <AxisSlider
              label="推近距离 Z"
              hint="拉远 ← 0 → 推近"
              value={distZ}
              min={-700}
              max={850}
              step={10}
              unit="px"
              onChange={(v) => updatePoseAtCurrentFrame({ z: Math.round(v) })}
            />
          </div>
        </section>

        {/* 组 2：拍摄角度 */}
        <section className="dock-section">
          <h2 className="dock-heading">拍摄角度</h2>
          <div className="sliders-stack">
            <AxisSlider
              label="俯仰角 X"
              hint="仰视 ← 0° → 俯视"
              value={rotX}
              min={-40}
              max={40}
              step={0.5}
              unit="°"
              onChange={(v) => updatePoseAtCurrentFrame({ rx: v })}
            />
            <AxisSlider
              label="侧转角 Y"
              hint="右偏 ← 0° → 左偏"
              value={rotY}
              min={-45}
              max={45}
              step={0.5}
              unit="°"
              onChange={(v) => updatePoseAtCurrentFrame({ ry: v })}
            />
            <AxisSlider
              label="倾斜角 Z"
              hint="逆时针 ← 0° → 顺时针"
              value={rotZ}
              min={-30}
              max={30}
              step={0.5}
              unit="°"
              onChange={(v) => updatePoseAtCurrentFrame({ rz: v })}
            />
          </div>
        </section>

        {/* 底部主交付区：复制轨迹给 Agent */}
        <section className="dock-section dock-footer">
          <input
            type="text"
            className="note-input"
            value={intentNote}
            onChange={(e) => setIntentNote(e.target.value)}
            placeholder="补一句意图给 Agent（可选，如：推近右上角按钮停住）"
            aria-label="画面意图备注"
          />

          <button
            type="button"
            className={"cta-copy-btn" + (copied ? " copied" : "")}
            onClick={copyForAgent}
          >
            {copied ? <IconCheck /> : <IconCopy />}
            <span>{copied ? "已复制，直接粘贴发给 Agent" : "复制运镜轨迹给 Agent"}</span>
          </button>

          <div className="dock-sub-links">
            <button
              type="button"
              className="text-link-btn"
              onClick={() => setShowPacketPreview((v) => !v)}
            >
              {showPacketPreview ? "收起导出文本" : "查看导出文本 / 存为模板"}
            </button>
          </div>

          {showPacketPreview && (
            <div className="packet-drawer">
              <div className="save-template-row">
                <input
                  type="text"
                  className="note-input"
                  value={saveTitle}
                  onChange={(e) => setSaveTitle(e.target.value)}
                  placeholder="起个名字保存到顶栏..."
                />
                <button
                  type="button"
                  className="save-tpl-btn"
                  onClick={saveAsCustomTemplate}
                >
                  保存
                </button>
              </div>
              <textarea
                readOnly
                className="packet-textarea mono"
                value={agentPacket}
                onFocus={(e) => e.currentTarget.select()}
              />
            </div>
          )}
        </section>
      </aside>

      {/* 底部双轨时间轴：关键帧 + 指定时刻替换占位图 */}
      <TimelineBar
        spec={spec}
        currentFrame={currentFrame}
        isSmoothEase={isSmoothEase}
        shotALabel={shotALabel}
        shotBLabel={shotBLabel}
        hasCustomA={spec.shotA.kind === "custom-url"}
        hasCustomB={spec.shotB.kind === "custom-url"}
        onSeek={(f) => {
          playerRef.current?.pause();
          seekTo(f);
        }}
        onMoveKeyframe={moveKeyframe}
        onAddOrSelectKeyframeAtCurrent={addKeyframeAtCurrent}
        onRemoveKeyframeAtCurrent={removeKeyframeAtCurrent}
        onToggleEase={toggleEase}
        onToggleCut={(enabled) =>
          setSpec((prev) => ({
            ...prev,
            cut: { ...prev.cut, enabled },
          }))
        }
        onMoveCutFrame={(nextF) =>
          setSpec((prev) => ({
            ...prev,
            cut: { ...prev.cut, cutAtFrame: nextF },
          }))
        }
        onUploadShot={handleUploadShot}
        onResetShot={handleResetShot}
      />

      {toast && (
        <div className="sketch-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
};

const container = document.getElementById("root");
if (container) {
  createRoot(container).render(<WorkbenchApp />);
}
