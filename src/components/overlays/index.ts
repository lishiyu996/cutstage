import type { ComponentType } from "react";
import type { TemplateMeta } from "../../../market/types";
import { SubtitleBar } from "./subtitle-bar";
import { meta as subtitleBarMeta } from "./subtitle-bar/meta";
import { SubtitleBarGreen } from "./subtitle-bar-green";
import { meta as subtitleBarGreenMeta } from "./subtitle-bar-green/meta";
import { SpotlightFocus } from "./spotlight-focus";
import { meta as spotlightFocusMeta } from "./spotlight-focus/meta";
import { HighlightSweep } from "./highlight-sweep";
import { meta as highlightSweepMeta } from "./highlight-sweep/meta";
import { BadgePop } from "./badge-pop";
import { meta as badgePopMeta } from "./badge-pop/meta";
import { BubbleBlueRight } from "./bubble-blue-right";
import { meta as bubbleBlueRightMeta } from "./bubble-blue-right/meta";
import { BubbleGreenLeft } from "./bubble-green-left";
import { meta as bubbleGreenLeftMeta } from "./bubble-green-left/meta";

import { PopCards } from "./pop-cards";
import { meta as popCardsMeta } from "./pop-cards/meta";
import { ClaudeCodeWindow } from "./claude-code-window";
import { meta as claudeCodeWindowMeta } from "./claude-code-window/meta";
import { SkewRibbonTag } from "./skew-ribbon-tag";
import { meta as skewRibbonTagMeta } from "./skew-ribbon-tag/meta";

type OverlayEntry = {
  meta: TemplateMeta & Required<Pick<TemplateMeta, "compositionId" | "fps" | "width" | "height">>;
  component: ComponentType<Record<string, unknown>>;
};

export const OVERLAY_COMPONENTS: OverlayEntry[] = [
  { meta: subtitleBarMeta, component: SubtitleBar as OverlayEntry["component"] },
  { meta: subtitleBarGreenMeta, component: SubtitleBarGreen as OverlayEntry["component"] },
  { meta: spotlightFocusMeta, component: SpotlightFocus as OverlayEntry["component"] },
  { meta: highlightSweepMeta, component: HighlightSweep as OverlayEntry["component"] },
  { meta: badgePopMeta, component: BadgePop as OverlayEntry["component"] },
  { meta: bubbleBlueRightMeta, component: BubbleBlueRight as OverlayEntry["component"] },
  { meta: bubbleGreenLeftMeta, component: BubbleGreenLeft as OverlayEntry["component"] },
  { meta: popCardsMeta, component: PopCards as OverlayEntry["component"] },
  { meta: claudeCodeWindowMeta, component: ClaudeCodeWindow as OverlayEntry["component"] },
  { meta: skewRibbonTagMeta, component: SkewRibbonTag as OverlayEntry["component"] },
];
