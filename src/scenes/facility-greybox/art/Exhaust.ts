import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import '@babylonjs/core/Particles/particleSystemComponent';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';

/** Diesel smoke and steam drifting from a stack into cold air. */
export class Exhaust {
  /** A soft puff, shared with anything else that needs one. */
  readonly texture: DynamicTexture;
  private readonly system: ParticleSystem;
  private flow = 0;

  constructor(scene: Scene, mouth: Vector3, rich: boolean) {
    const size = 128;
    this.texture = new DynamicTexture('smoke', size, scene, false);
    const ctx = this.texture.getContext() as CanvasRenderingContext2D;
    let seed = 5;
    const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 46; i++) {
      const [a, d] = [random() * Math.PI * 2, random() ** 0.7 * size * 0.27];
      const [x, y] = [size / 2 + Math.cos(a) * d, size / 2 + Math.sin(a) * d];
      const r = size * (0.08 + random() * 0.13);
      const puff = ctx.createRadialGradient(x, y, 0, x, y, r);
      puff.addColorStop(0, 'rgba(255,255,255,0.13)');
      puff.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = puff;
      ctx.fillRect(0, 0, size, size);
    }
    this.texture.hasAlpha = true;
    this.texture.update();

    const system = new ParticleSystem('exhaust', rich ? 90 : 40, scene);
    system.particleTexture = this.texture;
    system.emitter = mouth;
    system.createConeEmitter(0.1, 0.25);
    system.minLifeTime = 3.2;
    system.maxLifeTime = 5.5;
    system.addSizeGradient(0, 0.35, 0.5);
    system.addSizeGradient(0.4, 1.5, 2.1);
    system.addSizeGradient(1, 3.4, 4.8);
    system.addColorGradient(0, new Color4(0.2, 0.22, 0.25, 0));
    system.addColorGradient(0.05, new Color4(0.26, 0.29, 0.34, 0.75));
    system.addColorGradient(0.4, new Color4(0.23, 0.27, 0.34, 0.34));
    system.addColorGradient(1, new Color4(0.18, 0.22, 0.29, 0));
    system.minEmitPower = 1.3;
    system.maxEmitPower = 2;
    system.gravity = new Vector3(-0.62, 0.12, 0.34);
    system.minInitialRotation = 0;
    system.maxInitialRotation = Math.PI * 2;
    system.minAngularSpeed = -0.35;
    system.maxAngularSpeed = 0.35;
    system.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    system.emitRate = 0;
    this.full = rich ? 15 : 7;
    this.system = system;
  }

  private readonly full: number;

  /** Smoke thickens while the engine is cranked and settles as it runs. */
  update(running: boolean, cranking: boolean, seconds: number): void {
    const wanted = running ? 1 : cranking ? 0.5 : 0;
    this.flow += (wanted - this.flow) * Math.min(1, seconds * 0.8);
    const rate = this.flow < 0.02 ? 0 : this.full * this.flow;
    this.system.emitRate = rate;
    if (rate > 0 && !this.system.isStarted()) this.system.start();
  }

  dispose(): void {
    this.system.dispose();
    this.texture.dispose();
  }
}
