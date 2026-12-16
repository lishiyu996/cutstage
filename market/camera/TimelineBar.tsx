import React, { useMemo, useRef, useState } from "react";
import { clamp, sortKeyframes, type CameraWorkbenchSpec } from "../../src/workbench";

type TimelineBarProps = {
  spec: CameraWorkbenchSpec;
  currentFrame: number;
  isSmoothEase: boolean;
  shotALabel: string;
  shotBLabel: string;
  hasCustomA: boolean;
  hasCustomB: boolean;
  onSeek: (frame: number) => void;
  onMoveKeyframe: (id: string, nextFrame: number) => void;
  onAddOrSelectKeyframeAtCurrent: () => void;
  onRemoveKeyframeAtCurrent: () => void;
  onToggleEase: (smooth: boolean) => void;
  onToggleCut: (enabled: boolean) => void;
  onMoveCutFrame: (nextFrame: number) => void;
  onUploadShot: (slot: "A" | "B", file: File) => void;
  onResetShot: (slot: "A" | "B") => void;
};

type DragState =
  | null
  | { kind: "playhead" }
  | { kind: "cut" }
  | { kind: "kf"; id: string };

export const TimelineBar: React.FC<TimelineBarProps> = ({
  spec,
  currentFrame,
  isSmoothEase,
  shotALabel,
  shotBLabel,
  hasCustomA,
  hasCustomB,
  onSeek,
  onMoveKeyframe,
  onAddOrSelectKeyframeAtCurrent,
  onRemoveKeyframeAtCurrent,
  onToggleEase,
  onToggleCut,
  onMoveCutFrame,
  onUploadShot,
  onResetShot,
}) => {
  const lanesRef = useRef<HTMLDivElement | null>(null);
  const [drag, setDrag] = useState<DragState>(null);

  const total = Math.max(2, spec.durationInFrames);
  const maxFrame = total - 1;
  const sortedKfs = useMemo(() => sortKeyframes(spec.keyframes), [spec.keyframes]);
  const kfAtCurrent = useMemo(
    () => sortedKfs.find((k) => k.frame === currentFrame),
    [sortedKfs, currentFrame]
  );

  const frameToPct = (f: number) => (clamp(f, 0, maxFrame) / maxFrame) * 100;

  const clientXToFrame = (clientX: number) => {
    const el = lanesRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = clamp((clientX - rect.left) / Math.max(1, rect.width), 0, 1);
    return Math.round(ratio * maxFrame);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag) return;
    const f = clientXToFrame(e.clientX);
    if (drag.kind === "playhead") {
      onSeek(f);
    } else if (drag.kind === "cut") {
      const next = clamp(f, 1, maxFrame - 1);
      onMoveCutFrame(next);
      onSeek(next);
    } else if (drag.kind === "kf") {
      onMoveKeyframe(drag.id, f);
      onSeek(f);
    }
  };

  const ticks = useMemo(() => {
    const step = total <= 45 ? 15 : total <= 90 ? 15 : 30;
    const list: number[] = [];
    for (let f = 0; f <= maxFrame; f += step) list.push(f);
    if (list[list.length - 1] !== maxFrame) list.push(maxFrame);
    return list;
  }, [total, maxFrame]);

  const cutPct = frameToPct(spec.cut.cutAtFrame);

  return (
    <section className="tl-panel" aria-label="关键帧与换图时间轴">
      {/* 左侧轨道表头 */}
      <div className="tl-sidebar">
        <div className="tl-side-head">
          <span className="tl-side-title">时间轴</span>
          <div className="tl-ease-switch" role="group" aria-label="过渡加减速">
            <button
              type="button"
              className={"tl-ease-btn" + (isSmoothEase ? " active" : "")}
              onClick={() => onToggleEase(true)}
              title="关键帧之间采用 AE F9 平滑缓入缓出"
            >
              F9平滑
            </button>
            <button
              type="button"
              className={"tl-ease-btn" + (!isSmoothEase ? " active" : "")}
              onClick={() => onToggleEase(false)}
              title="关键帧之间匀速线性移动"
            >
              匀速
            </button>
          </div>
        </div>

        {/* 轨道 1 标题：摄像机关键帧 */}
        <div className="tl-row-label">
          <span className="tl-row-name">摄像机轨迹</span>
          <div className="tl-row-actions">
            {kfAtCurrent ? (
              <button
                type="button"
                className="tl-mini-btn danger"
                disabled={sortedKfs.length <= 2}
                onClick={onRemoveKeyframeAtCurrent}
                title={
                  sortedKfs.length <= 2
                    ? "至少保留首尾 2 个关键帧"
                    : "删除当前帧的关键帧"
                }
              >
                删帧
              </button>
            ) : (
              <button
                type="button"
                className="tl-mini-btn"
                onClick={onAddOrSelectKeyframeAtCurrent}
                title="在当前时间点打一个关键帧（也可直接拉右侧滑块自动打帧）"
              >
                + 打帧
              </button>
            )}
          </div>
        </div>

        {/* 轨道 2 标题：占位图切换与自定义传图 */}
        <div className="tl-row-label">
          <button
            type="button"
            className={"tl-cut-toggle" + (spec.cut.enabled ? " on" : "")}
            onClick={() => onToggleCut(!spec.cut.enabled)}
            title="开启后可在指定时间点将背后的占位图 A 替换为占位图 B"
          >
            <span className="tl-cut-dot" />
            <span>{spec.cut.enabled ? "途中换图 B" : "单张占位图"}</span>
          </button>

          <div className="tl-slot-uploads">
            <span className="tl-upload-group">
              <label className="tl-upload-chip slot-a" title={`点击上传本地图替换：${shotALabel}`}>
                图A
                <input
                  type="file"
                  accept="image/*,video/*"
                  hidden
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) onUploadShot("A", f);
                    e.target.value = "";
                  }}
                />
              </label>
              {hasCustomA && (
                <button
                  type="button"
                  className="tl-reset-chip"
                  onClick={() => onResetShot("A")}
                  title="恢复默认占位画面 A"
                >
                  ×
                </button>
              )}
            </span>

            {spec.cut.enabled && (
              <span className="tl-upload-group">
                <label className="tl-upload-chip slot-b" title={`点击上传本地图替换：${shotBLabel}`}>
                  图B
                  <input
                    type="file"
                    accept="image/*,video/*"
                    hidden
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) onUploadShot("B", f);
                      e.target.value = "";
                    }}
                  />
                </label>
                {hasCustomB && (
                  <button
                    type="button"
                    className="tl-reset-chip"
                    onClick={() => onResetShot("B")}
                    title="恢复默认占位画面 B"
                  >
                    ×
                  </button>
                )}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 右侧可拖拽双轨时间区 */}
      <div
        ref={lanesRef}
        className="tl-lanes"
        onPointerDown={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest(".tl-kf-diamond") || target.closest(".tl-swap-handle")) {
            return;
          }
          e.currentTarget.setPointerCapture(e.pointerId);
          setDrag({ kind: "playhead" });
          onSeek(clientXToFrame(e.clientX));
        }}
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDrag(null)}
        onPointerCancel={() => setDrag(null)}
      >
        {/* 顶部时间刻度尺 */}
        <div className="tl-ruler">
          {ticks.map((f) => {
            const pct = frameToPct(f);
            const align =
              f === 0 ? "start" : f === maxFrame ? "end" : "center";
            return (
              <span
                key={f}
                className={`tl-tick align-${align}`}
                style={{ left: `${pct}%` }}
              >
                {(f / spec.fps).toFixed(1)}s <em className="tl-tick-f">F{f}</em>
              </span>
            );
          })}
        </div>

        {/* 轨道 1：摄像机关键帧菱形轨 */}
        <div className="tl-lane tl-camera-lane">
          <div className="tl-camera-rail" />
          {sortedKfs.map((kf, idx) => {
            const pct = frameToPct(kf.frame);
            const active = kf.frame === currentFrame;
            return (
              <button
                key={kf.id}
                type="button"
                className={"tl-kf-diamond" + (active ? " active" : "")}
                style={{ left: `${pct}%` }}
                title={`关键帧 #${idx + 1}（第 ${kf.frame} 帧 / ${(kf.frame / spec.fps).toFixed(2)}s）— 左右拖动可调整时间点`}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSeek(kf.frame);
                  lanesRef.current?.setPointerCapture(e.pointerId);
                  setDrag({ kind: "kf", id: kf.id });
                }}
              >
                <span className="tl-kf-shape" />
                <span className="tl-kf-caption">F{kf.frame}</span>
              </button>
            );
          })}
        </div>

        {/* 轨道 2：占位图 A / B 切换轨 */}
        <div className="tl-lane tl-media-lane">
          {!spec.cut.enabled ? (
            <div className="tl-clip clip-a full">
              <span className="tl-clip-tag">A</span>
              <span className="tl-clip-text">{shotALabel}（全程）</span>
            </div>
          ) : (
            <>
              <div className="tl-clip clip-a" style={{ width: `${cutPct}%` }}>
                <span className="tl-clip-tag">A</span>
                <span className="tl-clip-text">{shotALabel}</span>
              </div>
              <div
                className="tl-clip clip-b"
                style={{ left: `${cutPct}%`, width: `${100 - cutPct}%` }}
              >
                <span className="tl-clip-text">{shotBLabel}</span>
                <span className="tl-clip-tag">B</span>
              </div>
              <button
                type="button"
                className="tl-swap-handle"
                style={{ left: `${cutPct}%` }}
                title="左右拖动指定切换为占位图 B 的时间点"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  lanesRef.current?.setPointerCapture(e.pointerId);
                  setDrag({ kind: "cut" });
                  onSeek(spec.cut.cutAtFrame);
                }}
              >
                <span className="tl-swap-pill">
                  换图 F{spec.cut.cutAtFrame} ({(spec.cut.cutAtFrame / spec.fps).toFixed(2)}s)
                </span>
              </button>
            </>
          )}
        </div>

        {/* 贯穿双轨的播放头竖线 */}
        <div className="tl-playhead" style={{ left: `${frameToPct(currentFrame)}%` }}>
          <span className="tl-playhead-cap" />
        </div>
      </div>
    </section>
  );
};
