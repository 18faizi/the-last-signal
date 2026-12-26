import type { Camera } from '@babylonjs/core/Cameras/camera';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import '@babylonjs/core/Particles/particleSystemComponent';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';

/** The player's own breath, hanging in the frozen air. */
export class Breath {
  private readonly system: ParticleSystem;
  private readonly mouth = new Vector3();
  private readonly ahead = new Vector3();
  /** Colours along a puff's life; the gradients read them every frame. */
  private readonly fresh = new Color4(0, 0, 0, 0);
  private readonly full = new Color4(0, 0, 0, 0);
  private readonly spent = new Color4(0, 0, 0, 0);
  private phase = 0;
  private effort = 0;

  constructor(
    scene: Scene,
    private readonly camera: Camera,
    smoke: BaseTexture,
  ) {
    const system = new ParticleSystem('breath', 40, scene);
    system.particleTexture = smoke;
    system.emitter = this.mouth;
    system.minEmitBox = system.maxEmitBox = Vector3.Zero();
    system.minLifeTime = 0.9;
    system.maxLifeTime = 1.7;
    system.addSizeGradient(0, 0.05, 0.08);
    system.addSizeGradient(1, 0.42, 0.62);
    system.addColorGradient(0, this.fresh);
    system.addColorGradient(0.15, this.full);
    system.addColorGradient(1, this.spent);
    system.minInitialRotation = 0;
    system.maxInitialRotation = Math.PI * 2;
    system.minAngularSpeed = -0.5;
    system.maxAngularSpeed = 0.5;
    system.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    system.gravity = new Vector3(-0.25, 0.18, 0.12);
    system.emitRate = 0;
    system.disposeOnStop = false;
    this.system = system;
    system.start();
  }

  /**
   * `cold` is false in heated rooms, `speed` is in metres per second and
   * `light`, 0 to 1, is what falls on the breath: it has no glow of its own.
   */
  update(seconds: number, speed: number, cold: boolean, light: number): void {
    this.fresh.set(0.7 * light, 0.78 * light, 0.9 * light, 0);
    this.full.set(0.7 * light, 0.78 * light, 0.9 * light, 0.2 * Math.min(1, 0.25 + light));
    this.spent.set(0.6 * light, 0.7 * light, 0.85 * light, 0);
    this.effort += ((speed > 3.6 ? 1 : 0) - this.effort) * Math.min(1, seconds * 0.25);
    this.phase = (this.phase + seconds / (3.9 - 2.2 * this.effort)) % 1;
    this.camera.getDirectionToRef(Vector3.Forward(), this.ahead);
    this.mouth.copyFrom(this.camera.globalPosition).addInPlace(this.ahead.scale(0.32));
    this.mouth.y -= 0.17;
    const push = this.ahead.scale(0.55 + 0.5 * this.effort);
    this.system.direction1 = push.add(new Vector3(-0.08, -0.12, -0.08));
    this.system.direction2 = push.add(new Vector3(0.08, 0.02, 0.08));
    const out = this.phase < 0.3;
    this.system.emitRate = cold && out ? 16 + 10 * this.effort : 0;
  }

  dispose(): void {
    this.system.dispose(false);
  }
}
