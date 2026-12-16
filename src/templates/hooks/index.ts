import { SlideTiltEnter, slideTiltEnterMeta } from "./slide-tilt-enter";
import { ZoomBehindHeadline, zoomBehindHeadlineMeta } from "./zoom-behind-headline";
import { SlideDropHeadline, slideDropHeadlineMeta } from "./slide-drop-headline";
import { Swish3DEnter, swish3DEnterMeta } from "./swish-3d-enter";
import { SkewWhipEnter, skewWhipEnterMeta } from "./skew-whip-enter";
import type { HookTemplateEntry } from "./types";

export * from "./types";
export { SlideTiltEnter, slideTiltEnterMeta } from "./slide-tilt-enter";
export type { SlideTiltEnterProps } from "./slide-tilt-enter";
export { ZoomBehindHeadline, zoomBehindHeadlineMeta } from "./zoom-behind-headline";
export type { ZoomBehindHeadlineProps } from "./zoom-behind-headline";
export { SlideDropHeadline, slideDropHeadlineMeta } from "./slide-drop-headline";
export type { SlideDropHeadlineProps } from "./slide-drop-headline";
export { Swish3DEnter, swish3DEnterMeta } from "./swish-3d-enter";
export type { Swish3DEnterProps } from "./swish-3d-enter";
export { SkewWhipEnter, skewWhipEnterMeta } from "./skew-whip-enter";
export type { SkewWhipEnterProps } from "./skew-whip-enter";

export const HOOK_TEMPLATES: HookTemplateEntry[] = [
  { meta: slideTiltEnterMeta, component: SlideTiltEnter as HookTemplateEntry["component"] },
  { meta: zoomBehindHeadlineMeta, component: ZoomBehindHeadline as HookTemplateEntry["component"] },
  { meta: slideDropHeadlineMeta, component: SlideDropHeadline as HookTemplateEntry["component"] },
  { meta: swish3DEnterMeta, component: Swish3DEnter as HookTemplateEntry["component"] },
  { meta: skewWhipEnterMeta, component: SkewWhipEnter as HookTemplateEntry["component"] },
];
