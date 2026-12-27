import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { FresnelParameters } from '@babylonjs/core/Materials/fresnelParameters';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { MirrorTexture } from '@babylonjs/core/Materials/Textures/mirrorTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Plane } from '@babylonjs/core/Maths/math.plane';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { GraphicsTier } from '../../../core/engine/graphicsTier';
import { SHADOWLESS, type LightZone } from './StationLights';
import { fromIce, ICE_BASINS, ICE_LEVEL, snowNoise } from './Terrain';

const CELL = 0.11;
const TILE = 4.2;

/** Meltwater that froze again in the dips of the yard, and mirrors it. */
export class Ice {
  private readonly mirror: MirrorTexture | null = null;
  private readonly meshes: Mesh[] = [];
  private readonly textures: Texture[] = [];

  constructor(scene: Scene, zone: LightZone, tier: GraphicsTier, artRoot: string) {
    const material = tier.pbr
      ? new PBRMaterial('yard-ice', scene)
      : new StandardMaterial('yard-ice', scene);
    const picture = (map: string, linear = false): Texture => {
      const texture = new Texture(`${artRoot}surfaces/ice_${map}.webp`, scene);
      texture.gammaSpace = !linear;
      texture.anisotropicFilteringLevel = 8;
      this.textures.push(texture);
      return texture;
    };
    const [bumps, colour] = [picture('nor', true), picture('diff')];
    if (material instanceof PBRMaterial) {
      const mirror = new MirrorTexture(
        'ice-mirror',
        tier.preset === 'high' ? 1024 : 512,
        scene,
        true,
      );
      mirror.mirrorPlane = new Plane(0, -1, 0, ICE_LEVEL);
      mirror.gammaSpace = false;
      this.mirror = mirror;
      material.albedoTexture = colour;
      material.useAlphaFromAlbedoTexture = false;
      material.metallicTexture = picture('arm', true);
      material.useRoughnessFromMetallicTextureGreen = true;
      material.useRoughnessFromMetallicTextureAlpha = false;
      material.useMetallnessFromMetallicTextureBlue = true;
      material.metallic = 0;
      material.roughness = 1;
      material.bumpTexture = bumps;
      bumps.level = 0.7;
      material.reflectionTexture = mirror;
      material.indexOfRefraction = 1.85;
      material.environmentIntensity = 1;
      material.enableSpecularAntiAliasing = true;
      material.maxSimultaneousLights = tier.maxLightsPerSurface;
    } else {
      material.diffuseTexture = colour;
      material.diffuseColor = new Color3(0.93, 0.83, 0.78); // the moon is blue enough
      material.specularColor = new Color3(0.9, 0.95, 1);
      material.specularPower = 220;
      // No mirror on a phone: it would draw the station a second time. The night
      // sky lies on the ice where one looks along it.
      const sky = new FresnelParameters();
      sky.leftColor = new Color3(0.1, 0.15, 0.19);
      sky.rightColor = new Color3(0.008, 0.014, 0.02);
      sky.bias = 0.02;
      sky.power = 2.2;
      material.emissiveColor = Color3.White();
      material.emissiveFresnelParameters = sky;
      material.bumpTexture = bumps;
      bumps.level = 0.6;
      material.maxSimultaneousLights = tier.maxLightsPerSurface;
    }
    material.zOffset = -6;

    for (const [index, basin] of ICE_BASINS.entries()) {
      const mesh = sheet(scene, `yard-ice-${index}`, basin);
      mesh.material = material;
      mesh.alphaIndex = 20; // over the trodden snow
      mesh.isPickable = false;
      mesh.receiveShadows = true;
      SHADOWLESS.add(mesh);
      mesh.freezeWorldMatrix();
      zone.add(mesh);
      this.meshes.push(mesh);
    }
  }

  /** What the ice shows: only large things, as each is drawn once more. */
  reflect(things: readonly AbstractMesh[]): void {
    if (this.mirror !== null) this.mirror.renderList = things.filter((m) => !this.owns(m));
  }

  private owns(mesh: AbstractMesh): boolean {
    return this.meshes.includes(mesh as Mesh);
  }

  dispose(): void {
    for (const mesh of this.meshes) mesh.dispose(false, true);
    for (const texture of this.textures) texture.dispose();
    this.mirror?.dispose();
  }
}

/** A flat sheet that fades out under the snow along its shore. */
function sheet(scene: Scene, name: string, [cx, cz, rx, rz]: (typeof ICE_BASINS)[number]): Mesh {
  const [w, d] = [rx * 1.6, rz * 1.6];
  const [nx, nz] = [Math.ceil((2 * w) / CELL), Math.ceil((2 * d) / CELL)];
  const data = new VertexData();
  const [p, n, uv, c, index, t]: number[][] = [[], [], [], [], [], []] as number[][];
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= nz; j++) {
      const [x, z] = [cx - w + (2 * w * i) / nx, cz - d + (2 * d * j) / nz];
      // The shore: where snow lies on the ice, ragged close to.
      const edge = fromIce(x, z) + (snowNoise(x * 7.3, z * 7.3) - 0.5) * 0.12;
      const inside = Math.min(1, Math.max(0, (1.06 - edge) / 0.11));
      // White frost has grown in from the shore.
      const frost = 1 + 1.7 * Math.min(1, Math.max(0, (edge - 0.72) / 0.3)) ** 2;
      p?.push(x, ICE_LEVEL, z);
      n?.push(0, 1, 0);
      t?.push(1, 0, 0, -1);
      uv?.push(x / TILE, z / TILE);
      c?.push(frost, frost, frost, inside);
    }
  }
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const a = i * (nz + 1) + j;
      const [b, e, f] = [a + nz + 1, a + nz + 2, a + 1];
      const shown = [a, b, e, f].some((k) => (c?.[k * 4 + 3] ?? 0) > 0);
      if (shown) index?.push(a, b, e, a, e, f);
    }
  }
  data.positions = p ?? [];
  data.normals = n ?? [];
  data.tangents = t ?? [];
  data.uvs = uv ?? [];
  data.colors = c ?? [];
  data.indices = index ?? [];
  const mesh = new Mesh(name, scene);
  data.applyToMesh(mesh);
  mesh.hasVertexAlpha = true;
  return mesh;
}
