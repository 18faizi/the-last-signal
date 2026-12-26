import type { Camera } from '@babylonjs/core/Cameras/camera';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import type { Scene } from '@babylonjs/core/scene';
import { zoneAt } from './zones';

/** Wind-driven snow around the player; none falls inside the buildings. */
export class Snowfall {
  private readonly texture: DynamicTexture;
  private readonly system: ParticleSystem;
  private readonly emitter = new Vector3();
  private readonly fullRate: number;
  /** 0 a few flakes, 1 a blizzard. */
  storm = 0;

  constructor(
    scene: Scene,
    private readonly camera: Camera,
    count: number,
  ) {
    this.texture = new DynamicTexture('snowflake', 64, scene, false);
    const ctx = this.texture.getContext() as CanvasRenderingContext2D;
    const soft = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
    soft.addColorStop(0, 'rgba(255,255,255,1)');
    soft.addColorStop(0.3, 'rgba(240,246,255,0.75)');
    soft.addColorStop(1, 'rgba(220,232,255,0)');
    ctx.fillStyle = soft;
    ctx.fillRect(0, 0, 64, 64);
    this.texture.hasAlpha = true;
    this.texture.update();

    const system = new ParticleSystem('snowfall', count, scene);
    system.particleTexture = this.texture;
    system.emitter = this.emitter;
    system.minEmitBox = new Vector3(-18, -1, -18);
    system.maxEmitBox = new Vector3(18, 9, 18);
    system.color1 = new Color4(0.78, 0.86, 1, 0.75);
    system.color2 = new Color4(0.62, 0.72, 0.9, 0.45);
    system.colorDead = new Color4(0.6, 0.7, 0.9, 0);
    system.minSize = 0.012;
    system.maxSize = 0.036;
    system.minLifeTime = 1.6;
    system.maxLifeTime = 3.6;
    this.fullRate = count / 2.6;
    system.emitRate = this.fullRate;
    // Flakes only ever catch light; blended, far ones came out as dark specks.
    system.blendMode = ParticleSystem.BLENDMODE_ADD;
    system.gravity = new Vector3(-0.5, -0.7, 0.3);
    system.minAngularSpeed = -2;
    system.maxAngularSpeed = 2;
    // Start with the air already full of snow.
    system.preWarmCycles = 90;
    system.preWarmStepOffset = 2;
    this.system = system;
    this.update();
    system.start();
  }

  update(): void {
    const eye = this.camera.globalPosition;
    this.emitter.copyFrom(eye);
    const indoors = zoneAt(eye.x, eye.y, eye.z) !== undefined;
    const { storm, system } = this;
    system.emitRate = indoors ? 0 : this.fullRate * (0.4 + 1.1 * storm);
    // Slow flakes in still air, long flat streams in the storm.
    const speed = 1 + 4.2 * storm;
    system.direction1.set(-2.6 * speed, -1.1 - 0.9 * storm, 0.3 * speed);
    system.direction2.set(-1 * speed, -0.45, 1.5 * speed);
    system.minLifeTime = 1.6 - 0.7 * storm;
    system.maxLifeTime = 3.6 - 1.6 * storm;
    system.maxSize = 0.036 + 0.036 * storm;
    // The stream passes the player from where the wind comes.
    this.emitter.x += 5 * storm;
    this.emitter.z -= 2.5 * storm;
  }

  dispose(): void {
    this.system.dispose();
    this.texture.dispose();
  }
}
