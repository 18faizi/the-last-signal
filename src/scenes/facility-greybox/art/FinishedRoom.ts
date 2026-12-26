import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Material } from '@babylonjs/core/Materials/material';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { GraphicsTier } from '../../../core/engine/graphicsTier';
import { DrawerTarget } from '../../../game/interaction/DrawerTarget';
import { artRootFor, type ArtLibrary, type PlacedArt } from './ArtLibrary';
import { BakedLightPlugin, LightMapPair } from './BakedLight';
import type { LightZone } from './StationLights';
import type { SurfaceId, SurfaceMaterials } from './Surfaces';

/** Rooms rebuilt to final quality, by zone: see `art/rooms`. */
export const FINISHED_ROOMS = ['booth'] as const;
export type FinishedRoomId = (typeof FINISHED_ROOMS)[number];

/** Matches how far they were pulled out when their light was worked out. */
const DRAWER_TRAVEL = 0.36;

/** Outer cladding is lit by the moon and floodlights like other buildings. */
const OUTSIDE_FINISH: SurfaceId = 'corrugated';

/**
 * A room made as one model with its light worked out in advance. It replaces
 * the skin and furniture generated for other rooms; colliders stay as built.
 */
export class FinishedRoom {
  readonly maps: LightMapPair;
  /** Everything lit by the maps: extra lamps such as a flashlight add to it. */
  readonly meshes: readonly AbstractMesh[];
  private readonly textures: Texture[] = [];
  private readonly art: PlacedArt;

  constructor(
    private readonly scene: Scene,
    library: ArtLibrary,
    surfaces: SurfaceMaterials,
    private readonly tier: GraphicsTier,
    readonly id: FinishedRoomId,
    zone: LightZone,
    outside: LightZone,
  ) {
    const folder = `${artRootFor(tier)}rooms/${id}/`;
    this.maps = new LightMapPair(scene, folder);
    this.art = library.placeRoom(id);
    const props = this.propsMaterial(scene, folder, zone);
    new BakedLightPlugin(props, this.maps);
    const shells = new Map<string, Material>();
    const inside: AbstractMesh[] = [];
    for (const mesh of this.art.meshes) {
      const surface = /^surface:(\w+)/.exec(mesh.material?.name ?? '')?.[1] as
        SurfaceId | undefined;
      mesh.isPickable = false;
      if (surface === OUTSIDE_FINISH) {
        mesh.material = surfaces.get(surface, outside);
        outside.add(mesh);
        continue;
      }
      inside.push(mesh);
      if (surface === undefined) {
        mesh.material = props;
        continue;
      }
      let shell = shells.get(surface);
      if (shell === undefined) {
        shell = surfaces.create(surface, `${id}-baked/${surface}`, zone);
        new BakedLightPlugin(shell, this.maps);
        shells.set(surface, shell);
      }
      mesh.material = shell;
    }
    this.meshes = inside;
  }

  /** The desk drawers, ready to be opened. */
  drawers(): DrawerTarget[] {
    const drawers: DrawerTarget[] = [];
    for (let i = 1; ; i++) {
      const node = this.art.part(`drawer_${i}`);
      if (node === undefined) return drawers;
      drawers.push(this.drawer(node, i));
    }
  }

  private drawer(node: TransformNode, index: number): DrawerTarget {
    const { min, max } = node.getHierarchyBoundingVectors(true);
    const front = CreateBox(
      `${this.id}-drawer-${index}`,
      { width: max.x - min.x, height: max.y - min.y, depth: DRAWER_TRAVEL },
      this.scene,
    );
    front.position.set((min.x + max.x) / 2, (min.y + max.y) / 2, max.z + 0.02 - DRAWER_TRAVEL / 2);
    // The whole tray: pulled out, it is what one looks down into.
    front.visibility = 0;
    const drawer = new DrawerTarget(this.scene, {
      id: `${this.id}-drawer-${index}`,
      label: 'DRAWER',
      front,
      direction: new Vector3(0, 0, 1),
      travel: DRAWER_TRAVEL,
    });
    drawer.carry(node);
    return drawer;
  }

  dispose(): void {
    this.maps.dispose();
    for (const texture of this.textures) texture.dispose();
  }

  private propsMaterial(scene: Scene, folder: string, zone: LightZone): Material {
    const load = (name: string, linear: boolean): Texture => {
      const texture = new Texture(`${folder}props_${name}.webp`, scene, {
        gammaSpace: !linear,
        invertY: false,
      });
      texture.anisotropicFilteringLevel = this.tier.preset === 'high' ? 8 : 2;
      this.textures.push(texture);
      return texture;
    };
    if (!this.tier.pbr) {
      const simple = new StandardMaterial(`${this.id}-props`, scene);
      simple.diffuseTexture = load('diff', false);
      simple.specularColor.setAll(0.03);
      simple.maxSimultaneousLights = this.tier.maxLightsPerSurface;
      return simple;
    }
    const material = new PBRMaterial(`${this.id}-props`, scene);
    material.albedoTexture = load('diff', false);
    material.bumpTexture = load('nor', true);
    material.metallicTexture = load('arm', true);
    material.metallic = 1;
    material.roughness = 1;
    material.useRoughnessFromMetallicTextureGreen = true;
    material.useRoughnessFromMetallicTextureAlpha = false;
    material.useMetallnessFromMetallicTextureBlue = true;
    material.invertNormalMapX = true; // exported right-handed
    material.reflectionTexture = zone.environment;
    material.environmentIntensity = zone.environmentIntensity;
    material.maxSimultaneousLights = this.tier.maxLightsPerSurface;
    return material;
  }
}
