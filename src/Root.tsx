import { Composition, Folder } from "remotion";
import { FRAME } from "./compile/rules";
import { IntroSlot } from "./components/IntroSlot";
import { SCREEN_CARD_LIST, ScreenCardPreview } from "./components/ScreenCard";
import { OVERLAY_COMPONENTS } from "./components/overlays";
import { Episode, calculateEpisodeMetadata } from "./compositions/Episode";
import { RoughCut, calculateRoughCutMetadata } from "./compositions/RoughCut";
import { DEFAULT_INTRO_FRAMES } from "./script/types";
import { HOOK_TEMPLATES } from "./templates/hooks";
import { CameraWorkbenchStage, DEFAULT_WORKBENCH_SPEC } from "./workbench";

export const RemotionRoot: React.FC = () => (
  <>
    <Composition
      id="Episode"
      component={Episode}
      durationInFrames={90}
      fps={30}
      width={FRAME.width}
      height={FRAME.height}
      defaultProps={{ episode: null }}
      calculateMetadata={calculateEpisodeMetadata}
    />
    <Composition
      id="RoughCut"
      component={RoughCut}
      durationInFrames={90}
      fps={30}
      width={FRAME.width}
      height={FRAME.height}
      defaultProps={{ episode: null }}
      calculateMetadata={calculateRoughCutMetadata}
    />
    <Composition
      id="CameraWorkbench"
      component={CameraWorkbenchStage}
      durationInFrames={DEFAULT_WORKBENCH_SPEC.durationInFrames}
      fps={DEFAULT_WORKBENCH_SPEC.fps}
      width={FRAME.width}
      height={FRAME.height}
      defaultProps={{ spec: DEFAULT_WORKBENCH_SPEC }}
      calculateMetadata={({ props }) => ({
        durationInFrames: Math.max(1, Math.round(props.spec.durationInFrames)),
        fps: props.spec.fps || 30,
      })}
    />
    <Composition
      id="IntroSlotPreview"
      component={IntroSlot}
      durationInFrames={DEFAULT_INTRO_FRAMES}
      fps={30}
      width={FRAME.width}
      height={FRAME.height}
      defaultProps={{
        toolName: "示例工具",
        logoSrc: null,
        intro: { mode: "placeholder" as const, durationInFrames: DEFAULT_INTRO_FRAMES },
        resolvedVideoSrc: null,
        durationInFrames: DEFAULT_INTRO_FRAMES,
      }}
    />
    <Folder name="Cards">
      {SCREEN_CARD_LIST.map((preset) => (
        <Composition
          key={preset.id}
          id={preset.id}
          component={ScreenCardPreview}
          durationInFrames={30}
          fps={30}
          width={1080}
          height={1920}
          defaultProps={{ ratio: preset.ratio, theme: "dark" as const }}
        />
      ))}
    </Folder>
    <Folder name="Hooks">
      {HOOK_TEMPLATES.map(({ meta, component }) => (
        <Composition
          key={meta.id}
          id={`hook-${meta.id}`}
          component={component}
          durationInFrames={meta.durationInFrames}
          fps={meta.fps}
          width={meta.width}
          height={meta.height}
          defaultProps={meta.defaultProps}
        />
      ))}
    </Folder>
    <Folder name="Overlays">
      {OVERLAY_COMPONENTS.map(({ meta, component }) => (
        <Composition
          key={meta.id}
          id={meta.compositionId}
          component={component}
          durationInFrames={meta.durationInFrames}
          fps={meta.fps}
          width={meta.width}
          height={meta.height}
          defaultProps={meta.defaultProps}
        />
      ))}
    </Folder>
  </>
);
