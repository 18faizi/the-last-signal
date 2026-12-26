import type { Camera } from '@babylonjs/core/Cameras/camera';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import { SSAO2RenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/ssao2RenderingPipeline';
import '@babylonjs/core/PostProcesses/RenderPipeline/postProcessRenderPipelineManagerSceneComponent';
import '@babylonjs/core/Rendering/prePassRendererSceneComponent';
import '@babylonjs/core/Rendering/geometryBufferRendererSceneComponent';
import '@babylonjs/core/Rendering/depthRendererSceneComponent';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import type { GraphicsTier } from '../../../core/engine/graphicsTier';

/** Seconds below the frame-rate floor before an effect is given up. */
const PATIENCE = 4;
const FLOOR_FPS = 42;

/** Camera look: filmic tone curve, bloom, contact shadows and light grain. */
export class PostProcessing {
  private readonly pipeline: DefaultRenderingPipeline | null = null;
  private ssao: SSAO2RenderingPipeline | null = null;
  private slowFor = 0;
  private settled = 0;

  constructor(
    private readonly scene: Scene,
    camera: Camera,
    tier: GraphicsTier,
  ) {
    const image = scene.imageProcessingConfiguration;
    image.toneMappingEnabled = true;
    image.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    image.exposure = tier.pbr ? 1.7 : 1.15;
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
    if (tier.preset === 'high') {
      pipeline.sharpenEnabled = true;
      pipeline.sharpen.edgeAmount = 0.16;
    }
    this.pipeline = pipeline;
  }

  /** Gives up expensive effects one by one if the machine cannot keep up. */
  update(seconds: number): void {
    if (this.pipeline === null || document.hidden) return;
    this.settled += seconds;
    if (this.settled < 6) return;
    const fps = this.scene.getEngine().getFps();
    this.slowFor = fps < FLOOR_FPS ? this.slowFor + seconds : 0;
    if (this.slowFor < PATIENCE) return;
    this.slowFor = 0;
    this.settled = 3;
    if (this.ssao !== null) {
      this.ssao.dispose();
      this.ssao = null;
    } else if (this.pipeline.samples > 1) {
      this.pipeline.samples = 1;
      this.pipeline.grainEnabled = false;
      this.pipeline.sharpenEnabled = false;
    } else {
      const engine = this.scene.getEngine();
      const level = engine.getHardwareScalingLevel();
      if (level < 2) engine.setHardwareScalingLevel(Math.min(2, level * 1.25));
    }
  }

  dispose(): void {
    this.ssao?.dispose();
    this.pipeline?.dispose();
  }
}
