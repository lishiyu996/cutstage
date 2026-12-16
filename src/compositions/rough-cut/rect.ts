export function roughCutRect(srcW: number, srcH: number) {
  const scale = Math.min(1040 / srcW, 1260 / srcH);
  const w = srcW * scale;
  const h = srcH * scale;
  return { x: 540 - w / 2, y: 750 - h / 2, w, h };
}
