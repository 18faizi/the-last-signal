import type { Camera } from '@babylonjs/core/Cameras/camera';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import { SSAO2RenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline';
import '@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent';
import '@babylonjs/core/Rendering/prePassRendererSceneComponent';
import '@babylonjs/core/Rendering/geometryBufferRendererSceneComponent';
import '@babylonjs/core/Rendering/depthRendererSceneComponent';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { ColorCurves } from '@babylonjs/core/Materials/colorCurves';
import type { Scene } from '@babylonjs/core/scene';
import type { SettingsStore } from '../../../state/settingsStore';
import { LookBlur } from './LookBlur';
import type { GraphicsTier } from '../../../core/engine/graphicsTier';

/** Seconds below the frame-rate floor before an effect is given up. */
const PATIENCE = 4;
const FLOOR_FPS = 42;

/** Hue in degrees, then amount and saturation from -100 to 100. */
type Tone = readonly [hue: number, density: number, saturation: number, exposure: number];
interface Grade {
  readonly shadows: Tone;
  readonly middle: Tone;
  readonly lights: Tone;
}

/**
 * How the film was printed. Outside, blue-green dark against sodium light;
 * in dead rooms the colour drains away; with the power on it comes back warm.
 */
const GRADES = {
  night: { shadows: [205, 46, 8, -7], middle: [212, 16, -6, 0], lights: [38, 34, 6, 5] },
  dark: { shadows: [168, 40, -18, -9], middle: [190, 14, -22, 0], lights: [42, 24, -8, 4] },
  lit: { shadows: [192, 34, 0, -6], middle: [40, 9, -4, 0], lights: [45, 26, 4, 3] },
} as const satisfies Record<string, Grade>;
const PARTS = ['shadows', 'middle', 'lights'] as const;
/** Seconds for the eye to take in another place. */
const ADAPT = 1.6;

/** Camera look: filmic tone curve, bloom, contact shadows and light grain. */
export class PostProcessing {
  private readonly pipeline: DefaultRenderingPipeline | null = null;
  private ssao: SSAO2RenderingPipeline | null = null;
  private slowFor = 0;
  private settled = 0;
  private blur: LookBlur | null = null;
  private readonly curves = new ColorCurves();
  private readonly tones = PARTS.map((part): number[] => [...GRADES.night[part]]);
  private readonly exposure: number;
  private readonly unsubscribe: () => void;
  /** The kind of place the player is in. */
  look: keyof typeof GRADES = 'night';

  constructor(
    private readonly scene: Scene,
    camera: Camera,
    tier: GraphicsTier,
    settings: SettingsStore,
  ) {
    const image = scene.imageProcessingConfiguration;
    image.toneMappingEnabled = true;
    image.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    this.exposure = tier.pbr ? 1.7 : 1.15;
    image.colorCurves = this.curves;
    image.colorCurvesEnabled = true;
    this.grade(0);
    const follow = (): void => {
      const { brightness, motionBlur, reducedMotion } = settings.getState();
      image.exposure = this.exposure * brightness;
      if (this.blur !== null) this.blur.enabled = motionBlur && !reducedMotion;
    };
    follow();
    this.unsubscribe = settings.subscribe(follow);
    image.contrast = 1.12;
    // Half a step of noise breaks up the bands in long, dark gradients.
    image.ditheringEnabled = true;
    image.ditheringIntensity = 1 / 255;
    if (!tier.bloom) return;

    if (tier.ambientOcclusion && SSAO2RenderingPipeline.IsSupported) {
      const ssao = new SSAO2RenderingPipeline(
        'station-ssao',
        scene,
        { ssaoRatio: 0.5, blurRatio: 1 },
        [camera],
      );
      ssao.radius = 1.1;
      ssao.totalStrength = 1.15;
      ssao.samples = 16;
      ssao.maxZ = 60;
      ssao.minZAspect = 0.5;
      ssao.expensiveBlur = true;
      this.ssao = ssao;
    }

    const pipeline = new DefaultRenderingPipeline('station-look', true, scene, [camera]);
    pipeline.samples = tier.preset === 'high' ? 4 : 1;
    pipeline.fxaaEnabled = true;
    pipeline.bloomEnabled = true;
    pipeline.bloomThreshold = 1.05;
    pipeline.bloomWeight = 0.32;
    pipeline.bloomKernel = 72;
    pipeline.bloomScale = 0.5;
    pipeline.grainEnabled = true;
    pipeline.grain.intensity = 5;
    pipeline.grain.animated = true;
    pipeline.imageProcessing.vignetteEnabled = true;
    pipeline.imageProcessing.vignetteWeight = 1.6;
    pipeline.imageProcessing.vignetteColor = new Color4(0, 0, 0, 0);
    this.pipeline = pipeline;
    this.blur = new LookBlur(scene, camera);
    follow();
  }

  /** Gives up expensive effects one by one if the machine cannot keep up. */
  update(seconds: number): void {
    this.grade(seconds);
    this.blur?.update(seconds);
    if (this.pipeline === null || document.hidden) return;
    this.settled += seconds;
    if (this.settled < 6) return;
    const fps = this.scene.getEngine().getFps();
    this.slowFor = fps < FLOOR_FPS ? this.slowFor + seconds : 0;
    if (this.slowFor < PATIENCE) return;
    this.slowFor = 0;
    this.settled = 3;
    if (this.blur !== null) {
      this.blur.dispose();
      this.blur = null;
    } else if (this.ssao !== null) {
      this.ssao.dispose();
      this.ssao = null;
    } else if (this.pipeline.samples > 1) {
      this.pipeline.samples = 1;
      this.pipeline.grainEnabled = false;
    } else {
      const engine = this.scene.getEngine();
      const level = engine.getHardwareScalingLevel();
      if (level < 2) engine.setHardwareScalingLevel(Math.min(2, level * 1.25));
    }
  }

  private grade(seconds: number): void {
    const step = Math.min(1, (seconds * 3) / ADAPT);
    const { curves, tones } = this;
    for (const [i, part] of PARTS.entries()) {
      const now = tones[i];
      if (now === undefined) continue;
      for (const [k, wanted] of GRADES[this.look][part].entries()) {
        now[k] = (now[k] ?? wanted) + (wanted - (now[k] ?? wanted)) * step;
      }
    }
    const [low = [], middle = [], high = []] = tones;
    [curves.shadowsHue = 0, curves.shadowsDensity = 0] = low;
    [, , curves.shadowsSaturation = 0, curves.shadowsExposure = 0] = low;
    [curves.midtonesHue = 0, curves.midtonesDensity = 0] = middle;
    [, , curves.midtonesSaturation = 0, curves.midtonesExposure = 0] = middle;
    [curves.highlightsHue = 0, curves.highlightsDensity = 0] = high;
    [, , curves.highlightsSaturation = 0, curves.highlightsExposure = 0] = high;
  }

  dispose(): void {
    this.unsubscribe();
    this.blur?.dispose();
    this.ssao?.dispose();
    this.pipeline?.dispose();
  }
}
