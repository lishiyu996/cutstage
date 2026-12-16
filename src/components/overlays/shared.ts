import { interpolate } from "remotion";

export const overlayValue = (frame: number, frames: number[], values: number[]) =>
  interpolate(frame, frames, values, {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

export const expoOut = (progress: number) =>
  progress >= 1 ? 1 : 1 - 2 ** (-10 * Math.max(0, progress));
