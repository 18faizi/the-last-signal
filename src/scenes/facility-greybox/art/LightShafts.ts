import type { Camera } from '@babylonjs/core/Cameras/camera';
import { Constants } from '@babylonjs/core/Engines/constants';
import { FresnelParameters } from '@babylonjs/core/Materials/fresnelParameters';
import '@babylonjs/core/Materials/fresnelParameters';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import type { Scene } from '@babylonjs/core/scene';
import { snowNoise } from './Terrain';

interface Shaft {
  readonly mesh: Mesh;
  readonly from: Vector3;
}

/** One cone inside another, so that the light thickens towards its middle. */
const SHELLS = [1, 0.72, 0.46] as const;
const ROUND = 40;

/**
 * The air under the yard's floodlights: cones of lit haze, and the flakes
 * that fall through them. Both thicken as the storm comes in.
 */
export class LightShafts {
  private readonly shafts: Shaft[] = [];
  private readonly haze: Texture;
  private readonly flake: DynamicTexture;
  private readonly material: StandardMaterial;
  private readonly flakes: ParticleSystem;
  private readonly emitter = new Vector3();
  private nearest: Shaft | null = null;
  private readonly gain: number;

  constructor(
    private readonly scene: Scene,
    private readonly camera: Camera,
    lamps: ReadonlyArray<{ readonly position: Vector3; readonly aim: Vector3 }>,
    rich: boolean,
  ) {
    this.gain = rich ? 2.1 : 1.5;
    this.haze = this.paintHaze();
    const material = new StandardMaterial('light-shaft', scene);
    material.disableLighting = true;
    material.diffuseColor = Color3.Black();
    material.specularColor = Color3.Black();
    material.emissiveTexture = this.haze;
    material.emissiveColor = Color3.Black(); // the picture is added to it
    // Bright where one looks through the thick of it, nothing at the rim.
    const rim = new FresnelParameters();
    rim.leftColor = Color3.Black();
    rim.rightColor = Color3.White();
    rim.bias = 0;
    rim.power = 2;
    material.emissiveFresnelParameters = rim;
    material.alphaMode = Constants.ALPHA_ADD;
    material.alpha = 0.99;
    material.disableDepthWrite = true;
    material.fogEnabled = false;
    material.backFaceCulling = true;
    this.material = material;

    for (const [index, { position, aim }] of lamps.entries()) {
      const mesh = this.cone(`light-shaft-${index}`, position, aim);
      mesh.material = material;
      mesh.isPickable = false;
      mesh.alphaIndex = 60 + index;
      this.shafts.push({ mesh, from: position });
    }

    this.flake = new DynamicTexture('lit-flake', 32, scene, false);
    const ctx = this.flake.getContext();
    const soft = ctx.createRadialGradient(16, 16, 0, 16, 16, 15);
    soft.addColorStop(0, 'rgb(255,250,240)');
    soft.addColorStop(0.35, 'rgb(153,144,129)');
    soft.addColorStop(1, 'rgb(0,0,0)');
    ctx.fillStyle = soft;
    ctx.fillRect(0, 0, 32, 32);
    this.flake.update();
    const flakes = new ParticleSystem('lit-snow', rich ? 520 : 160, scene);
    flakes.particleTexture = this.flake;
    flakes.emitter = this.emitter;
    flakes.minEmitBox = new Vector3(-2.6, -3.4, -2.6);
    flakes.maxEmitBox = new Vector3(2.6, 0.2, 2.6);
    flakes.minSize = 0.018;
    flakes.maxSize = 0.042;
    flakes.minLifeTime = 0.9;
    flakes.maxLifeTime = 2.2;
    const lit = rich ? 1.7 : 0.9;
    for (const [age, shown] of [
      [0, 0],
      [0.25, 1],
      [0.7, 0.8],
      [1, 0],
    ] as const) {
      const glow = lit * shown;
      flakes.addColorGradient(age, new Color4(glow, glow * 0.9, glow * 0.72, 1));
    }
    flakes.blendMode = ParticleSystem.BLENDMODE_ONEONE;
    flakes.gravity = new Vector3(-0.3, -0.5, 0.2);
    flakes.emitRate = 0;
    flakes.start();
    this.flakes = flakes;
    this.update(0, 0, 0);
  }

  update(_seconds: number, now: number, storm: number): void {
    const eye = this.camera.globalPosition;
    let best: Shaft | null = null;
    let least = 42 * 42;
    for (const shaft of this.shafts) {
      const away = Vector3.DistanceSquared(shaft.from, eye);
      if (away < least) [best, least] = [shaft, away];
    }
    if (best !== null && best !== this.nearest) {
      this.nearest = best;
      this.emitter.copyFrom(best.from);
      this.flakes.reset();
    }
    this.flakes.emitRate =
      best === null ? 0 : this.flakes.getCapacity() * (0.28 + 0.4 * Math.min(1, storm * 1.4));
    const speed = 0.5 + 4.5 * storm;
    this.flakes.direction1.set(-1.6 * speed, -1.1, 0.1 * speed);
    this.flakes.direction2.set(-0.5 * speed, -0.5, 0.9 * speed);
    // The haze drifts down and across, slowly.
    this.haze.uOffset = now * (0.006 + 0.03 * storm);
    const strength =
      this.gain * (0.36 + 1.55 * Math.min(1, storm * 1.3) + (snowNoise(now * 0.5, 4) - 0.5) * 0.1);
    this.material.emissiveFresnelParameters?.rightColor.set(strength, strength, strength);
  }

  /** `v` runs down the shaft; the light spends itself on the way. */
  private paintHaze(): Texture {
    const [w, h] = [256, 128];
    const texture = new DynamicTexture('shaft-haze', { width: w, height: h }, this.scene, true);
    const ctx = texture.getContext() as CanvasRenderingContext2D;
    const image = ctx.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const down = 1 - y / (h - 1);
      const fade = ((1 - down) ** 1.5 * 2.4) / (1 + 5 * down);
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const drift = snowNoise(u * 9, down * 3) * (1 - u) + snowNoise((u - 1) * 9, down * 3) * u;
        const lit = 255 * 0.42 * fade * (0.68 + 0.64 * drift);
        image.data.set([lit, lit * 0.88, lit * 0.69, 255], (y * w + x) * 4);
      }
    }
    ctx.putImageData(image, 0, 0);
    texture.update(false);
    texture.wrapU = Texture.WRAP_ADDRESSMODE;
    texture.wrapV = Texture.CLAMP_ADDRESSMODE;
    return texture;
  }

  private cone(name: string, from: Vector3, aim: Vector3): Mesh {
    const length = 5.4 / Math.max(0.4, -aim.y);
    const side = Vector3.Cross(aim, new Vector3(0.3, 0, 1)).normalize();
    const other = Vector3.Cross(side, aim).normalize();
    const data = new VertexData();
    const [p, n, uv, index]: [number[], number[], number[], number[]] = [[], [], [], []];
    const [narrow, wide, rows] = [0.2, 3.5, 6];
    for (const shell of SHELLS) {
      const first = p.length / 3;
      for (let j = 0; j <= rows; j++) {
        const down = j / rows;
        const r = (narrow + (wide - narrow) * down) * shell;
        for (let i = 0; i <= ROUND; i++) {
          const a = (i / ROUND) * Math.PI * 2;
          const out = side.scale(Math.cos(a)).addInPlace(other.scale(Math.sin(a)));
          const at = from.add(aim.scale(length * down)).addInPlace(out.scale(r));
          p.push(at.x, at.y, at.z);
          n.push(out.x, out.y, out.z);
          uv.push(i / ROUND + shell, 1 - down);
          if (j === rows || i === ROUND) continue;
          const k = first + j * (ROUND + 1) + i;
          index.push(k, k + 1, k + ROUND + 1, k + 1, k + ROUND + 2, k + ROUND + 1);
        }
      }
    }
    data.positions = p;
    data.normals = n;
    data.uvs = uv;
    data.indices = index;
    const mesh = new Mesh(name, this.scene);
    data.applyToMesh(mesh);
    return mesh;
  }

  dispose(): void {
    for (const { mesh } of this.shafts) mesh.dispose();
    this.flakes.dispose();
    this.flake.dispose();
    this.material.dispose();
    this.haze.dispose();
  }
}
