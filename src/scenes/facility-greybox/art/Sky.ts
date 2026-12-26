import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import { buildStars } from './Stars';

const RADIUS = 420;

/** Night sky with a moon, mountains, and an aurora that rises with the signal. */
export class Sky {
  readonly meshes: Mesh[] = [];
  private readonly textures: Texture[] = [];
  private readonly auroras: StandardMaterial[] = [];
  private auroraLevel = 0.3;
  private readonly veil: StandardMaterial;
  /** 0 a clear night, 1 nothing but blowing snow. */
  haze = 0;

  constructor(
    private readonly scene: Scene,
    artRoot: string,
    moonDirection: Vector3,
    /** Fewer, larger stars, where the picture has fewer dots to show them. */
    coarse = false,
  ) {
    const photo = new Texture(`${artRoot}sky/night.webp`, scene);
    photo.wrapV = Texture.CLAMP_ADDRESSMODE;
    photo.level = Math.pow(1 / 6, 1 / 2.2); // stored brighter, for finer steps
    const night = this.glow('sky-dome', photo);
    night.backFaceCulling = false;
    const dome = this.band('sky-dome', 0, 90, RADIUS);
    dome.material = night;
    this.keep(dome, photo);
    this.keep(buildStars(scene, RADIUS - 5, coarse ? 1500 : 2600, coarse ? 1.7 : 1));

    const moon = CreatePlane('sky-moon', { size: 26 }, scene);
    moon.position.copyFrom(moonDirection.scale(-(RADIUS - 30)));
    moon.lookAt(moon.position.scale(2));
    const face = this.paintMoon();
    moon.material = this.glow('sky-moon', face, true);
    this.keep(moon, face);

    // Mountains all round, rendered beforehand by the same moon.
    const range = new Texture(`${artRoot}sky/mountains.webp`, scene);
    range.wrapV = Texture.CLAMP_ADDRESSMODE;
    range.hasAlpha = true;
    const hills = this.glow('sky-mountains', range);
    // Its outline comes from a copy: dimming one picture for both would let
    // the aurora shine through the rock.
    const outline = range.clone();
    outline.wrapV = Texture.CLAMP_ADDRESSMODE;
    outline.hasAlpha = true;
    this.textures.push(outline);
    hills.opacityTexture = outline;
    range.level = 0.8;
    hills.backFaceCulling = false;
    const strip = this.band('sky-mountains', -4, 26, RADIUS - 60);
    strip.material = hills;

    for (const name of ['b', 'a', 'c']) {
      const picture = new Texture(`${artRoot}sky/aurora_${name}.webp`, scene);
      picture.wrapV = Texture.CLAMP_ADDRESSMODE;
      const material = this.glow(`sky-aurora-${name}`, picture, true);
      material.backFaceCulling = false;
      this.auroras.push(material);
      const curtain = this.band(`sky-aurora-${name}`, 0, 90, RADIUS - 20);
      curtain.material = material;
      this.keep(curtain, picture);
    }
    this.keep(strip, range); // last, so that it hides what is behind it

    const fog = this.paintVeil();
    this.veil = this.glow('sky-veil', fog);
    this.veil.opacityTexture = fog;
    this.veil.backFaceCulling = false;
    const veil = this.band('sky-veil', -6, 90, RADIUS - 100);
    veil.material = this.veil;
    this.keep(veil, fog);
  }

  /** Part of a sphere between two elevations; the picture starts at +Z. */
  private band(name: string, low: number, high: number, radius: number): Mesh {
    const [across, up] = [72, 14];
    const data = new VertexData();
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let j = 0; j <= up; j++) {
      const elevation = ((low + ((high - low) * j) / up) * Math.PI) / 180;
      for (let i = 0; i <= across; i++) {
        const azimuth = (i / across) * Math.PI * 2;
        const flat = Math.cos(elevation) * radius;
        positions.push(
          Math.sin(azimuth) * flat,
          Math.sin(elevation) * radius,
          Math.cos(azimuth) * flat,
        );
        uvs.push(i / across, j / up);
        if (i === across || j === up) continue;
        const a = j * (across + 1) + i;
        const b = a + across + 1;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    data.positions = positions;
    data.uvs = uvs;
    data.indices = indices;
    const mesh = new Mesh(name, this.scene);
    data.applyToMesh(mesh);
    return mesh;
  }

  /** `strength` 0 is a faint shimmer, 1 the full signal display. */
  update(seconds: number, now: number, strength: number): void {
    this.veil.alpha = Math.max(0.001, this.haze);
    const target = 0.3 + strength * 0.7;
    this.auroraLevel += (target - this.auroraLevel) * Math.min(1, seconds * 0.6);
    for (const [index, material] of this.auroras.entries()) {
      // The sheets brighten and fade in turn, and slowly slide past each other.
      const wave = Math.sin(now * (0.043 + index * 0.017) + index * 2.1);
      const flicker = 0.93 + 0.07 * Math.sin(now * (0.9 + index * 0.37));
      const calm = index === 1 ? 0.75 + 0.25 * wave : 0.35 + 0.35 * wave;
      const level = this.auroraLevel * flicker * (calm + (1 - calm) * strength);
      const picture = material.emissiveTexture as Texture;
      // Dimmed as light, not as paint: phones apply the film curve to each
      // sheet by itself, and a bright green faded afterwards turns grey.
      picture.level = Math.pow(Math.max(0.001, level), 1 / 2.2);
      picture.uOffset = 0.012 * Math.sin(now * 0.011 * (index + 1) + index);
    }
  }

  dispose(): void {
    for (const mesh of this.meshes) mesh.dispose(false, true);
    for (const texture of this.textures) texture.dispose();
  }

  private keep(mesh: Mesh, texture?: Texture): void {
    mesh.isPickable = false;
    mesh.infiniteDistance = true;
    mesh.applyFog = false;
    mesh.renderingGroupId = 0;
    mesh.alphaIndex = this.meshes.length - 100; // one behind the other, before all else
    mesh.alwaysSelectAsActiveMesh = true;
    this.meshes.push(mesh);
    if (texture) this.textures.push(texture);
  }

  private glow(name: string, texture: Texture, additive = false): StandardMaterial {
    const material = new StandardMaterial(name, this.scene);
    material.emissiveTexture = texture;
    material.emissiveColor = Color3.Black(); // added to the texture, not multiplied
    material.diffuseColor = Color3.Black();
    material.specularColor = Color3.Black();
    material.disableLighting = true;
    material.disableDepthWrite = true;
    if (additive) {
      material.alphaMode = Constants.ALPHA_ADD;
      material.alpha = 0.999;
    }
    return material;
  }

  /** Blown snow: thick at the horizon, thinner overhead. */
  private paintVeil(): DynamicTexture {
    const size = { width: 4, height: 128 };
    const texture = new DynamicTexture('sky-veil', size, this.scene, false);
    const ctx = texture.getContext() as CanvasRenderingContext2D;
    const shade = ctx.createLinearGradient(0, 0, 0, size.height);
    shade.addColorStop(0, 'rgba(22,28,38,0.82)');
    shade.addColorStop(0.55, 'rgba(32,41,55,0.94)');
    shade.addColorStop(0.85, 'rgba(46,58,76,1)');
    shade.addColorStop(1, 'rgba(50,62,80,1)');
    ctx.clearRect(0, 0, size.width, size.height);
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, size.width, size.height);
    texture.hasAlpha = true;
    texture.wrapV = Texture.CLAMP_ADDRESSMODE;
    texture.update();
    return texture;
  }

  private paintMoon(): DynamicTexture {
    const size = 256;
    const texture = new DynamicTexture('moon-face', size, this.scene, true);
    const ctx = texture.getContext() as CanvasRenderingContext2D;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, size, size);
    const halo = ctx.createRadialGradient(128, 128, 30, 128, 128, 128);
    halo.addColorStop(0, 'rgba(150,180,220,0.55)');
    halo.addColorStop(0.35, 'rgba(90,120,170,0.16)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, size, size);
    const disc = ctx.createRadialGradient(118, 118, 4, 128, 128, 36);
    disc.addColorStop(0, '#fffdf4');
    disc.addColorStop(0.85, '#e6e9ee');
    disc.addColorStop(1, '#a9b4c4');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(128, 128, 35, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.22;
    ctx.fillStyle = '#7c8796';
    for (const [x, y, r] of [
      [116, 114, 11],
      [133, 122, 8],
      [122, 138, 9],
      [143, 138, 6],
      [138, 106, 5],
    ] as const) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    texture.update();
    return texture;
  }
}
