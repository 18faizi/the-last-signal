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
import { Constants } from '@babylonjs/core/Engines/constants';
import { artRootFor, type ArtLibrary, type PlacedArt } from './ArtLibrary';
import { BakedLightPlugin, LightMapPair } from './BakedLight';
import { divideIntoBlocks, isOnOtherStorey, isWalledOff } from './RoomBlocks';
import type { LightZone } from './StationLights';
import { ZONE_SPECS, type ZoneId } from './zones';
import type { SurfaceId, SurfaceMaterials } from './Surfaces';

/** Rooms rebuilt to final quality (see `art/rooms`) and the zones each covers. */
export const FINISHED_ROOMS = {
  booth: ['booth'],
  control: ['control', 'lobby', 'archive'],
  upper: ['relay'],
  generator: ['generator'],
  staff: ['dormitory', 'kitchen'],
  office: ['office'],
} as const satisfies Record<string, readonly ZoneId[]>;
export type FinishedRoomId = keyof typeof FINISHED_ROOMS;
export const FINISHED_ROOM_IDS = Object.keys(FINISHED_ROOMS) as FinishedRoomId[];
export const FINISHED_ZONES: ReadonlySet<ZoneId> = new Set(Object.values(FINISHED_ROOMS).flat());

const GAP = new Vector3();

/** Metres from a place to the nearest part of a room, 0 inside it. */
export function distanceToRoom(id: FinishedRoomId, from: Vector3): number {
  let nearest = Infinity;
  for (const zone of FINISHED_ROOMS[id]) {
    const volume = ZONE_SPECS.find((spec) => spec.id === zone)?.volume;
    if (volume === undefined) continue;
    const [x0, y0, z0] = volume.min;
    const [x1, y1, z1] = volume.max;
    GAP.set(
      Math.max(x0 - from.x, 0, from.x - x1),
      Math.max(y0 - from.y, 0, from.y - y1),
      Math.max(z0 - from.z, 0, from.z - z1),
    );
    nearest = Math.min(nearest, GAP.length());
  }
  return nearest;
}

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
  private readonly cladding: AbstractMesh[] = [];
  private visible = true;
  private held = true;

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
    let prints: Material | undefined;
    const shells = new Map<string, Material>();
    const inside: AbstractMesh[] = [];
    for (const mesh of this.art.meshes) {
      const surface = /^surface:(\w+)/.exec(mesh.material?.name ?? '')?.[1] as
        SurfaceId | undefined;
      mesh.isPickable = false;
      if (surface === OUTSIDE_FINISH) {
        mesh.material = surfaces.get(surface, outside);
        outside.add(mesh);
        mesh.setParent(null); // seen from anywhere, whether or not the room is
        this.cladding.push(mesh);
        continue;
      }
      if (mesh.material?.name === 'prints') {
        prints ??= this.printsMaterial(scene, zone);
        mesh.material = prints;
        inside.push(mesh);
        continue;
      }
      if (surface === undefined) {
        mesh.material = props;
        // Moving parts are small and stay whole.
        inside.push(...divideIntoBlocks(mesh));
        continue;
      }
      inside.push(mesh);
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

  /** Whether the room is drawn; from far off its windows are painted. */
  get shown(): boolean {
    return this.visible;
  }

  /**
   * Shows the room to someone `distance` metres away at `eye`. Small machines also
   * let go of its pictures, or six rooms would fill a phone's memory.
   */
  approach(distance: number, eye: Vector3): void {
    const [show, keep] = this.tier.preset === 'low' ? [20, 27] : [38, Infinity];
    const near = distance < (this.visible ? show + 3 : show) && !isWalledOff(this.id, eye);
    if (near !== this.visible) {
      this.visible = near;
      this.art.root.setEnabled(near);
    }
    if (near) {
      for (const mesh of this.meshes) {
        const seen = !isOnOtherStorey(this.id, eye, mesh);
        if (mesh.isVisible !== seen) mesh.isVisible = seen;
      }
    }
    const hold = distance < keep;
    if (hold === this.held) return;
    this.held = hold;
    for (const texture of [...this.textures, this.maps.battery, this.maps.power]) {
      if (hold) texture.delayLoad();
      else {
        texture.releaseInternalTexture();
        texture.delayLoadState = Constants.DELAYLOADSTATE_NOTLOADED;
      }
    }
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

  /** Charts, labels and papers share one sharp picture between all rooms. */
  private printsMaterial(scene: Scene, zone: LightZone): Material {
    const picture = new Texture(`${artRootFor(this.tier)}rooms/printed.webp`, scene, {
      gammaSpace: true,
      invertY: false,
    });
    picture.anisotropicFilteringLevel = this.tier.preset === 'high' ? 16 : 4;
    this.textures.push(picture);
    if (!this.tier.pbr) {
      const simple = new StandardMaterial(`${this.id}-prints`, scene);
      simple.diffuseTexture = picture;
      simple.specularColor.setAll(0.02);
      simple.maxSimultaneousLights = this.tier.maxLightsPerSurface;
      new BakedLightPlugin(simple, this.maps);
      return simple;
    }
    const material = new PBRMaterial(`${this.id}-prints`, scene);
    material.albedoTexture = picture;
    material.metallic = 0;
    material.roughness = 0.8;
    material.reflectionTexture = zone.environment;
    material.environmentIntensity = zone.environmentIntensity;
    material.maxSimultaneousLights = this.tier.maxLightsPerSurface;
    new BakedLightPlugin(material, this.maps);
    return material;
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
