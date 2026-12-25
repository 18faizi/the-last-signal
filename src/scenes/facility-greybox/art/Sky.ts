import { CreateRibbon } from '@babylonjs/core/Meshes/Builders/ribbonBuilder';
import { CreateSphere } from '@babylonjs/core/Meshes/Builders/sphereBuilder';
import { CreatePlane } from '@babylonjs/core/Meshes/Builders/planeBuilder';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Constants } from '@babylonjs/core/Engines/constants';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';

const RADIUS = 420;

/** Photographed night sky, a moon, and an aurora that rises with the signal. */
export class Sky {
  readonly meshes: Mesh[] = [];
  private readonly textures: Texture[] = [];
  private readonly auroras: StandardMaterial[] = [];
  private readonly curtain: DynamicTexture;
  private auroraLevel = 0.16;

  constructor(
    private readonly scene: Scene,
    artRoot: string,
    moonDirection: Vector3,
  ) {
    const dome = CreateSphere(
      'sky-dome',
      { diameter: RADIUS * 2, segments: 32, slice: 0.5 },
      scene,
    );
    const photo = new Texture(`${artRoot}sky/night.webp`, scene, { invertY: true });
    photo.wrapV = Texture.CLAMP_ADDRESSMODE;
    // The picture covers the upper half of the sphere only.
    photo.vScale = 2;
    photo.vOffset = 0;
    photo.level = 1.35;
    const night = this.glow('sky-dome', photo);
    night.backFaceCulling = false;
    dome.material = night;
    this.keep(dome, photo);

    const moon = CreatePlane('sky-moon', { size: 26 }, scene);
    moon.position.copyFrom(moonDirection.scale(-(RADIUS - 30)));
    moon.lookAt(moon.position.scale(2));
    const face = this.paintMoon();
    moon.material = this.glow('sky-moon', face, true);
    this.keep(moon, face);

    const curtain = this.paintAurora();
    this.curtain = curtain;
    for (const [index, spread] of [0.9, 1.25].entries()) {
      const ribbon = this.auroraRibbon(index, spread);
      const material = this.glow(`sky-aurora-${index}`, curtain, true);
      material.backFaceCulling = false;
      this.auroras.push(material);
      ribbon.material = material;
      this.keep(ribbon);
    }
    this.textures.push(curtain);
  }

  /** `strength` 0 is a faint shimmer, 1 the full signal display. */
  update(seconds: number, now: number, strength: number): void {
    const target = 0.1 + strength * 0.75;
    this.auroraLevel += (target - this.auroraLevel) * Math.min(1, seconds * 0.6);
    for (const [index, material] of this.auroras.entries()) {
      const pulse = 0.8 + 0.2 * Math.sin(now * (0.21 + index * 0.13));
      const level = this.auroraLevel * pulse;
      material.alpha = Math.min(0.99, level);
    }
    this.curtain.uOffset = now * 0.0025;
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

  private paintAurora(): DynamicTexture {
    const w = 1024;
    const h = 256;
    const texture = new DynamicTexture('aurora', { width: w, height: h }, this.scene, true);
    const ctx = texture.getContext() as CanvasRenderingContext2D;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    for (let x = 0; x < w; x += 2) {
      const t = (x / w) * Math.PI * 2;
      const ray = 0.5 + 0.5 * Math.sin(t * 19 + Math.sin(t * 5) * 2.4);
      const fold = 0.55 + 0.45 * Math.sin(t * 3 + 0.6);
      const strength = fold * (0.25 + 0.75 * ray * ray);
      const reach = h * (0.45 + 0.45 * fold * ray);
      const g = ctx.createLinearGradient(0, h, 0, h - reach);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.1, `rgba(120,255,190,${0.55 * strength})`);
      g.addColorStop(0.45, `rgba(50,200,150,${0.3 * strength})`);
      g.addColorStop(1, 'rgba(110,60,170,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, h - reach, 2.5, reach);
    }
    ctx.globalCompositeOperation = 'source-over';
    texture.wrapU = Texture.WRAP_ADDRESSMODE;
    texture.wrapV = Texture.CLAMP_ADDRESSMODE;
    texture.update();
    return texture;
  }

  private auroraRibbon(index: number, spread: number): Mesh {
    const bottom: Vector3[] = [];
    const top: Vector3[] = [];
    const n = 70;
    for (let i = 0; i <= n; i++) {
      const f = i / n - 0.5;
      const angle = f * Math.PI * spread + index * 0.7 + 0.5;
      const r = 300 + 34 * Math.sin(f * 11 + index * 2);
      const x = Math.sin(angle) * r;
      const z = Math.cos(angle) * r;
      const base = 88 + 22 * Math.sin(f * 7 + index);
      bottom.push(new Vector3(x, base, z));
      top.push(new Vector3(x * 0.96, base + 150 + index * 30, z * 0.96));
    }
    return CreateRibbon(`sky-aurora-${index}`, { pathArray: [bottom, top] }, this.scene);
  }
}
