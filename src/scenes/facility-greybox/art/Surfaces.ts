import type { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import type { GraphicsTier } from '../../../core/engine/graphicsTier';
import type { LightZone } from './StationLights';

export interface SurfaceSpec {
  /** Texture set in `public/art/surfaces`. */
  readonly texture: string;
  /** Size of one repeat in metres. */
  readonly tile: number;
  readonly tint?: string;
  /** Multiplies the scanned roughness. */
  readonly roughness?: number;
  readonly metallic?: number;
  readonly bump?: number;
  /** Crystals that show from close by. */
  readonly grain?: boolean;
}

/** Repeats of the grain within one repeat of the snow. */
const SNOW_GRAINS = 7;

/** Every finish used on floors, walls, ceilings and terrain. */
export const SURFACES = {
  dadoGreen: { texture: 'paint', tile: 2.2, tint: '#6f8a72', roughness: 0.62 },
  dadoBrown: { texture: 'paint', tile: 2.2, tint: '#8f7355', roughness: 0.62 },
  dadoBlue: { texture: 'paint', tile: 2.2, tint: '#64809a', roughness: 0.62 },
  lino: { texture: 'paint', tile: 1.3, tint: '#7c927f', roughness: 0.75 },
  stripe: { texture: 'paint', tile: 2.2, tint: '#2b2d2b', roughness: 0.6 },
  plaster: { texture: 'paint', tile: 2.6, tint: '#e0dfd3', bump: 1.2 },
  wallPeel: { texture: 'paint_peel', tile: 3.4, tint: '#d0cdba', bump: 1.2 },
  dadoPeel: { texture: 'paint_peel', tile: 2.9, tint: '#5d7862', roughness: 0.8, bump: 1.2 },
  floorWorn: { texture: 'tiles_worn', tile: 1.9, tint: '#c9c6b8', roughness: 0.8 },
  concrete: { texture: 'concrete', tile: 3, tint: '#bcc6d2' },
  concreteStained: { texture: 'concrete_stained', tile: 2.6, tint: '#d8d4cc' },
  concreteBlock: { texture: 'concrete_block', tile: 2.4, tint: '#c4c9cc' },
  concreteSlab: { texture: 'concrete_slab', tile: 3, tint: '#c9cdd0' },
  corrugated: { texture: 'corrugated', tile: 2.2, tint: '#c2ccd2', metallic: 0.5 },
  cladding: { texture: 'profile_sheet', tile: 2.4, tint: '#b9a59c' },
  floorConcrete: { texture: 'concrete_floor', tile: 2.5, tint: '#d8d4cb', roughness: 0.75 },
  floorDark: { texture: 'concrete_floor_dark', tile: 2.5, tint: '#ffffff', roughness: 0.55 },
  floorTiles: { texture: 'tiles', tile: 1.8, tint: '#b9c2b6', roughness: 0.6 },
  floorWood: { texture: 'wood_floor', tile: 2.4, tint: '#8d8474' },
  floorCheck: { texture: 'vinyl_check', tile: 2.4, tint: '#b9b7a6', roughness: 0.7 },
  floorPaint: { texture: 'floor_paint', tile: 3.2, tint: '#b8c2b4', roughness: 0.8 },
  floorMosaic: { texture: 'tiles_mosaic', tile: 1.6, tint: '#c4bfb2', roughness: 0.8 },
  wallTiles: { texture: 'tiles_white', tile: 1.5, tint: '#e2dfd2', roughness: 0.7 },
  ceilingWhite: { texture: 'paint', tile: 3, tint: '#ece9df' },
  ceiling: { texture: 'paint', tile: 3.1, tint: '#eceae1', bump: 0.7 },
  treadPlate: { texture: 'tread_plate', tile: 1.2, tint: '#b9bdbd', metallic: 0.7 },
  steel: { texture: 'steel', tile: 1.6, tint: '#c0c9c6', metallic: 0.35 },
  galvanised: { texture: 'corrugated', tile: 6, tint: '#c8d0d6', metallic: 0.8, bump: 0.2 },
  snow: { texture: 'snow', tile: 8.5, tint: '#f2f6fc', bump: 0.8, grain: true },
  snowTrodden: { texture: 'snow_trodden', tile: 6, tint: '#e6ebf2', grain: true },
  road: { texture: 'road', tile: 2.8, tint: '#aeb6c2' },
} as const satisfies Record<string, SurfaceSpec>;

export type SurfaceId = keyof typeof SURFACES;

export class SurfaceMaterials {
  private readonly materials = new Map<string, Material>();
  private readonly textures = new Map<string, Texture>();

  constructor(
    private readonly scene: Scene,
    private readonly tier: GraphicsTier,
    private readonly artRoot: string,
  ) {}

  get(id: SurfaceId, zone: LightZone): Material {
    const key = `${id}/${zone.indoor ? zone.spec.ambient : 'out'}`;
    let material = this.materials.get(key);
    if (material === undefined) {
      material = this.create(id, key, zone);
    }
    return material;
  }

  /** Resolves once every requested texture has arrived. */
  whenLoaded(): Promise<unknown> {
    return Promise.all(
      [...this.textures.values()].map(
        (t) =>
          new Promise<void>((resolve) => {
            if (t.isReady()) resolve();
            else t.onLoadObservable.addOnce(() => resolve());
            setTimeout(resolve, 15000);
          }),
      ),
    );
  }

  dispose(): void {
    for (const material of this.materials.values()) material.dispose();
    for (const texture of this.textures.values()) texture.dispose();
    this.materials.clear();
    this.textures.clear();
  }

  private texture(name: string, linear: boolean): Texture {
    let texture = this.textures.get(name);
    if (texture === undefined) {
      texture = new Texture(`${this.artRoot}surfaces/${name}.webp`, this.scene, {
        gammaSpace: !linear,
      });
      texture.anisotropicFilteringLevel = this.tier.preset === 'high' ? 8 : 2;
      this.textures.set(name, texture);
    }
    return texture;
  }

  /** A material of its own for a finish, for callers that change it. */
  create(id: SurfaceId, key: string, zone: LightZone): Material {
    const material = this.build(id, key, zone);
    this.materials.set(key, material);
    return material;
  }

  private build(id: SurfaceId, key: string, zone: LightZone): Material {
    const spec: SurfaceSpec = SURFACES[id];
    const tint = Color3.FromHexString(spec.tint ?? '#ffffff');
    if (!this.tier.pbr) {
      const simple = new StandardMaterial(`surface-${key}`, this.scene);
      simple.diffuseTexture = this.texture(`${spec.texture}_diff`, false);
      simple.diffuseColor = tint;
      simple.specularColor.setAll(0.03);
      simple.maxSimultaneousLights = this.tier.maxLightsPerSurface;
      if (spec.grain === true) {
        simple.bumpTexture = this.texture(`${spec.texture}_nor`, true);
        (simple.bumpTexture as Texture).level = spec.bump ?? 1;
      }
      return simple;
    }
    const material = new PBRMaterial(`surface-${key}`, this.scene);
    material.albedoTexture = this.texture(`${spec.texture}_diff`, false);
    material.albedoColor = tint.toLinearSpace();
    const bump = this.texture(`${spec.texture}_nor`, true);
    material.bumpTexture = bump;
    bump.level = spec.bump ?? 1;
    material.metallicTexture = this.texture(`${spec.texture}_arm`, true);
    material.useAmbientOcclusionFromMetallicTextureRed = true;
    material.useRoughnessFromMetallicTextureGreen = true;
    material.useRoughnessFromMetallicTextureAlpha = false;
    material.useMetallnessFromMetallicTextureBlue = spec.metallic === undefined;
    material.metallic = spec.metallic ?? 1;
    material.roughness = spec.roughness ?? 1;
    if (spec.grain === true) {
      const grain = this.texture('snow_detail', true);
      grain.uScale = grain.vScale = SNOW_GRAINS;
      material.detailMap.texture = grain;
      material.detailMap.diffuseBlendLevel = 0.5;
      material.detailMap.roughnessBlendLevel = 0.6;
      material.detailMap.bumpLevel = 0.6;
      material.detailMap.isEnabled = true;
    }
    // Scans use OpenGL normals; the engine's world is left-handed.
    material.invertNormalMapY = false;
    material.reflectionTexture = zone.environment;
    material.environmentIntensity = zone.environmentIntensity;
    material.maxSimultaneousLights = this.tier.maxLightsPerSurface;
    return material;
  }
}
