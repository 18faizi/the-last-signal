import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { nth } from './nth';
import type { Camera } from '@babylonjs/core/Cameras/camera';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { SettingsStore } from '../../../state/settingsStore';
import { detectGraphicsTier, type GraphicsTier } from '../../../core/engine/graphicsTier';
import { PoweredStateBinding } from '../../../game/electrical/PoweredStateBinding';
import { isReceiverPowered } from '../../../game/receiver/ReceiverMode';
import type { FacilitySceneContext } from '../FacilitySceneContext';
import { WAVEGUIDE_EAST_RELAY_ID } from '../antenna/facilityAntennaDefinitions';
import { FACILITY_POWER_CIRCUITS } from '../power/facilityPowerDefinitions';
import {
  ArtLibrary,
  ART_ROOT,
  artRootFor,
  type PlacedArt,
  type PlacementOptions,
} from './ArtLibrary';
import type { PresenceStage } from '../presence/StationPresence';
import { Breath } from './Breath';
import { Cctv } from './Cctv';
import { Halos } from './Halos';
import { Ice } from './Ice';
import { buildPowerLine } from './PowerLine';
import { LightShafts } from './LightShafts';
import { Exhaust } from './Exhaust';
import { Weather } from './Weather';
import { Footprints } from './Footprints';
import { buildFacades, STACKS } from './Facades';
import { buildDrifts } from './Drifts';
import { buildFences } from './Fences';
import { layOldTracks } from './OldTracks';
import { HandControl } from '../../../game/interaction/HandControl';
import {
  FINISHED_ROOM_IDS,
  FINISHED_ROOMS,
  FINISHED_ZONES,
  FinishedRoom,
  distanceToRoom,
  type FinishedRoomId,
} from './FinishedRoom';
import { Gauge, Hinge, Lamp, PushButton, type Tick } from './liveControls';
import { PickupGlint } from './PickupGlint';
import { PLACEMENTS } from './placements';
import { PostProcessing } from './PostProcessing';
import { buildSigns } from './Signs';
import { Sky } from './Sky';
import { Snowfall } from './Snowfall';
import { SnowStreams } from './SnowStreams';
import { SHADOWLESS, StationLights, type LightZone } from './StationLights';
import { applyOutdoorLight } from './OutdoorLight';
import { skinStructure } from './StructureSkin';
import { SurfaceMaterials } from './Surfaces';
import { buildTerrain, groundHeight, type Rect, type SnowHeight } from './Terrain';
import { buildWindows, WINDOW_OPENINGS } from './Windows';
import type { TelephoneModel } from '../presence/DutyPhone';
import {
  FACILITY_THREAT_FIXTURES,
  LIGHT_ROOFTOP_WARNING,
  PHONE_DUTY_DESK,
} from '../threat/facilityThreatDefinitions';
import { ROOM_PLANS, type RoomPlan } from '../rooms/roomPlans';
import { FLOOD_MASTS, zoneAt, type ZoneId } from './zones';

const DOORS: Readonly<Record<string, { model: string; zone: ZoneId; flipped?: boolean }>> = {
  'fg-door-compound-gate': { model: 'door_gate', zone: 'outside' },
  'fg-door-booth': { model: 'door_office', zone: 'booth' },
  'fg-door-control-entrance': { model: 'door_control', zone: 'outside' },
  'fg-door-archive': { model: 'door_archive', zone: 'control' },
  'fg-door-generator': { model: 'door_generator', zone: 'outside' },
  'fg-door-tunnel-maintenance': { model: 'door_tunnel', zone: 'generator' },
  'fg-door-tunnel-shortcut': { model: 'door_tunnel', zone: 'tunnel', flipped: true },
  'fg-door-supervisor': { model: 'door_office', zone: 'outside' },
  'fg-door-rooftop': { model: 'door_rooftop', zone: 'outside' },
  'fg-door-relay-room': { model: 'door_relay', zone: 'relay' },
};

const PICKUPS: ReadonlyArray<readonly [RegExp, string]> = [
  [/compound-gate-key/, 'key_gate'],
  [/generator-key/, 'key_generator'],
  [/supervisor-key/, 'key_supervisor'],
  [/archive-key/, 'key_archive'],
  [/antenna-access-card/, 'card_antenna'],
  [/maintenance-card/, 'card_maintenance'],
  [/override-seal/, 'seal_override'],
];

/** Structural boxes that receive scanned materials instead of a model. */
const STRUCTURE = /^fac-(wall|floor|ceiling|step|tun|barrier|embank)/;
/** Block-outs that the terrain or a model replaces outright. */
const SUPERSEDED =
  /^fac-(outdoor|approach|floor-path|wall-approach|dish|waveguide|tower|lamp|tunnel-hatch|truck|eq|railing|antenna|barrier|ramp)|^approach-barrier/;

const N = Math.PI;
const E = Math.PI / 2;

export interface FacilityArtDependencies {
  readonly ctx: FacilitySceneContext;
  readonly scene: Scene;
  readonly camera: Camera;
  /** 0 in a clear night sky, 1 when the signal distorts it. */
  readonly signalStrength: () => number;
  /** Rooms nearer than this are finished before anything is shown. */
  readonly sight?: number;
}

/**
 * Turns the playable block-out into the finished station. Gameplay geometry
 * (colliders, ray targets, door leaves) keeps its exact size and place and is
 * only made invisible; the art is placed over it and follows game state.
 */
export class FacilityArt {
  readonly tier: GraphicsTier;
  private readonly library: ArtLibrary;
  private readonly surfaces: SurfaceMaterials;
  private lights!: StationLights;
  private readonly ticks: Tick[] = [];
  private readonly cleanups: Array<() => void> = [];
  private readonly culled: Array<{ mesh: AbstractMesh; at: Vector3; range: number }> = [];
  /** A room's lamps have just come on, at this place. */
  onLit: ((place: Vector3) => void) | null = null;
  private cullTimer = 0;
  private clock = 0;

  /** What the presence may use to show itself. */
  stage: PresenceStage | null = null;
  weather: Weather | null = null;
  private sky: Sky | null = null;
  private puff!: BaseTexture;
  private readonly walker = { speed: 0 };
  /** The player's torch, which also lights their breath. */
  torchOn = false;
  /** Seen from the start screen: there is nobody there to breathe. */
  onTitle = false;

  constructor(
    private readonly scene: Scene,
    private readonly settings: SettingsStore,
  ) {
    this.tier = detectGraphicsTier(scene.getEngine());
    const engine = scene.getEngine();
    const { pixelSize } = this.tier;
    if (pixelSize > 1) {
      const before = engine.getHardwareScalingLevel();
      engine.setHardwareScalingLevel(before * pixelSize);
      this.cleanups.push(() => engine.setHardwareScalingLevel(before));
    }
    this.library = new ArtLibrary(scene, this.tier);
    this.surfaces = new SurfaceMaterials(scene, this.tier, artRootFor(this.tier));
  }

  /** Downloads the models; safe to run while the level is still being built. */
  async load(onProgress?: (fraction: number) => void): Promise<void> {
    const names = new Set<string>([
      'switchboard',
      'gen_status',
      'gen_fuel_valve',
      'gen_battery',
      'gen_estop',
      'gen_selector',
      'gen_starter',
      'gen_breaker',
      'receiver',
      'command_terminal',
      'antenna_cabinet',
      'waveguide_junction',
      'dish',
      'railing',
      'snow_pole',
      'flood_mast',
      'snow_figure',
      'telephone',
      'card_reader',
      'wardrobe_open',
      'cabinet_open',
      'snow_barrier',
      'prop_clipboard',
      'bulkhead_lamp',
      'prop_table',
      ...Object.values(DOORS).map((d) => d.model),
      ...PICKUPS.map(([, model]) => model),
      'light_strip',
      ...Object.values(PLACEMENTS).flatMap((list) => list.map(([model]) => model)),
    ]);
    await this.library.load([...names], onProgress);
  }

  async apply({
    ctx,
    scene,
    camera,
    signalStrength,
    sight = 14,
  }: FacilityArtDependencies): Promise<void> {
    // Whatever the block-out drew is hidden; it keeps colliding and picking.
    const blockout = scene.meshes.filter((mesh) => !this.library.owns(mesh));
    for (const mesh of blockout) mesh.visibility = 0;
    for (const light of [...scene.lights]) light.setEnabled(false);
    scene.blockMaterialDirtyMechanism = true; // one refresh at the end, not thousands

    const lights = new StationLights(scene, this.tier, ART_ROOT);
    this.lights = lights;
    this.cleanups.push(() => lights.dispose());
    const outside = lights.zone('outside');

    const named = (pattern: RegExp): AbstractMesh[] => blockout.filter((m) => pattern.test(m.name));
    const structure = named(STRUCTURE).filter((m) => !SUPERSEDED.test(m.name));
    skinStructure(scene, structure, this.surfaces, lights, FINISHED_ZONES, WINDOW_OPENINGS);
    const snowHeight = buildTerrain(scene, this.surfaces, outside, this.tier.detail);
    const piers = named(/pillar|fac-lamp-|fac-barrier-|stanchion|booth-step|doorstep/).map(
      (mesh): Rect => {
        mesh.computeWorldMatrix(true);
        const { minimumWorld: a, maximumWorld: b } = mesh.getBoundingInfo().boundingBox;
        return [a.x, a.z, b.x, b.z];
      },
    );
    buildDrifts(scene, this.surfaces, outside, snowHeight, piers, this.tier.detail);
    this.cleanups.push(layOldTracks(scene, outside, this.tier.pbr, snowHeight));
    const ice = new Ice(scene, outside, this.tier, artRootFor(this.tier));
    this.cleanups.push(() => ice.dispose());
    buildFences(scene, named(/^fac-fence-/), this.surfaces, outside);
    const veilWires = buildPowerLine(scene, outside, (at, yaw) => {
      this.place('snow_pole', outside, at, yaw);
    });
    buildFacades(scene, this.surfaces, lights.zone('outside'));
    this.updateWindows = buildWindows(
      scene,
      lights,
      this.surfaces,
      (id) => this.rooms.get(id)?.shown ?? false,
    );
    buildSigns(scene, lights, this.tier);

    this.placeProps();
    this.placeRoomLamps();
    this.placeYard(blockout);
    this.dressDoors(ctx);
    this.dressPickups(blockout, camera);
    this.dressPower(ctx, blockout);
    this.dressSignals(ctx, blockout);
    this.dressThreat(blockout);
    const cctv = this.placeMonitor(ctx, camera);
    this.stage = this.setStage(snowHeight, cctv);
    for (const zone of lights.all()) zone.attachLights();
    if (!this.tier.pbr) applyOutdoorLight(lights.zone('outside').members);

    lights.onLit = (place) => this.onLit?.(place);
    lights.bindPower(
      (circuit, set) => {
        const binding = PoweredStateBinding.forCircuit(ctx.powerNetwork, circuit, set);
        this.cleanups.push(() => binding.dispose());
      },
      () => camera.globalPosition,
    );

    const sky = new Sky(scene, artRootFor(this.tier), lights.moon.direction, !this.tier.pbr);
    this.sky = sky;
    this.cleanups.push(() => sky.dispose());
    this.ticks.push((seconds, now) => sky.update(seconds, now, signalStrength()));
    const snow = new Snowfall(scene, camera, this.tier.snowParticles);
    this.cleanups.push(() => snow.dispose());
    const streams = new SnowStreams(scene, camera);
    this.cleanups.push(() => streams.dispose());
    const weather = new Weather(scene, sky, snow, streams, lights.moon);
    this.weather = weather;
    this.ticks.push((seconds, now) => weather.update(seconds, now));
    this.ticks.push(() => snow.update());
    const breath = new Breath(scene, camera, this.puff);
    this.cleanups.push(() => breath.dispose());
    this.ticks.push((seconds) => {
      const { x, y, z } = camera.globalPosition;
      const room = zoneAt(x, y, z);
      const light = this.onTitle ? 0 : room === undefined ? 0.42 : this.torchOn ? 0.3 : 0.05;
      breath.update(
        seconds,
        this.walker.speed,
        room === undefined || !lights.isPowered(room),
        light,
      );
    });
    const shafts = new LightShafts(
      scene,
      camera,
      outside.spec.lights.flatMap(({ position, aim }) => (aim ? [{ position, aim }] : [])),
      this.tier.pbr,
    );
    this.cleanups.push(() => shafts.dispose());
    this.ticks.push((seconds, now) => {
      shafts.update(seconds, now, weather.strength);
      veilWires(weather.strength);
    });
    ice.reflect([
      ...sky.meshes,
      ...outside.members.filter((mesh) => {
        const { center, extendSizeWorld: size } = mesh.getBoundingInfo().boundingBox;
        const near = Math.hypot(mesh.getAbsolutePosition().x + center.x + 6, 0) < 60;
        const fine = mesh.getTotalIndices() / 3 > 20000;
        return near && !fine && size.y > 0.6 && !mesh.name.startsWith('terrain-');
      }),
    ]);
    // First of all, so that lamps and rooms change in the same frame.
    this.ticks.unshift((seconds, now) => lights.update(seconds, now));

    // What the player can see from here has to be there from the start.
    camera.computeWorldMatrix();
    const near = FINISHED_ROOM_IDS.filter(
      (id) => distanceToRoom(id, camera.globalPosition) < sight,
    );
    for (const id of near) {
      await this.finishRoom(id, ctx).catch((error: unknown) => {
        console.warn(`Room ${id} did not load; trying again later`, error);
      });
    }
    await this.surfaces.whenLoaded();
    lights.enableShadows();
    const post = new PostProcessing(scene, camera, this.tier, this.settings);
    scene.blockMaterialDirtyMechanism = false;
    this.cleanups.push(() => post.dispose());
    this.ticks.push((seconds) => {
      const { x, y, z } = camera.globalPosition;
      const room = zoneAt(x, y, z);
      post.look = room === undefined ? 'night' : lights.isPowered(room) ? 'lit' : 'dark';
      post.update(seconds);
    });

    const observer = scene.onBeforeRenderObservable.add(() => {
      const seconds = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
      this.clock += seconds;
      for (const tick of this.ticks) tick(seconds, this.clock);
      this.cull(seconds, camera);
    });
    this.cleanups.push(() => observer.remove());
    void this.streamRooms(ctx, camera);
  }

  dispose(): void {
    this.disposed = true;
    for (const cleanup of this.cleanups.reverse()) cleanup();
    this.surfaces.dispose();
    this.library.dispose();
  }

  // ----- Finished rooms -----------------------------------------------------

  private readonly rooms = new Map<FinishedRoomId, FinishedRoom>();
  private updateWindows: (() => void) | null = null;
  private disposed = false;

  /** Fetches the other rooms while the player walks, the nearest first. */
  private async streamRooms(ctx: FacilitySceneContext, camera: Camera): Promise<void> {
    for (;;) {
      const [next] = FINISHED_ROOM_IDS.filter((id) => !this.rooms.has(id)).sort(
        (a, b) =>
          distanceToRoom(a, camera.globalPosition) - distanceToRoom(b, camera.globalPosition),
      );
      if (next === undefined || this.disposed) return;
      try {
        await this.finishRoom(next, ctx);
      } catch (error) {
        if (this.disposed) return;
        console.warn(`Room ${next} did not load; trying again`, error);
        await new Promise((resolve) => setTimeout(resolve, 4000));
      }
    }
  }

  private async finishRoom(id: FinishedRoomId, ctx: FacilitySceneContext): Promise<void> {
    await this.library.loadRoom(id);
    if (this.disposed) return;
    const [zone] = FINISHED_ROOMS[id];
    const room = new FinishedRoom(
      this.scene,
      this.library,
      this.surfaces,
      this.tier,
      id,
      this.lights.zone(zone),
      this.lights.zone('outside'),
    );
    this.rooms.set(id, room);
    this.cleanups.push(() => room.dispose());
    for (const drawer of room.drawers()) {
      ctx.interactionRegistry.register(drawer);
      this.cleanups.push(() => drawer.dispose());
    }
    this.ticks.push(() => {
      room.maps.mains = this.lights.mainsLevel(zone);
    });
  }

  /** The lamps hang where the light in the rooms' pictures comes from. */
  private placeRoomLamps(): void {
    for (const plan of Object.values(ROOM_PLANS) as RoomPlan[]) {
      for (const [x = 0, y = 0, z = 0, yaw = 0, works] of plan.strips) {
        const at = new Vector3(x, y, z);
        const id = zoneAt(x, y - 0.3, z) ?? 'control';
        const art = this.place('light_strip', this.lights.zone(id), at, yaw, {
          live: ['tube'],
          drawDistance: 40,
        });
        if (works) this.glowWithZone(art, id, true);
        else new Lamp(art, 'tube').set(0);
      }
      for (const [x = 0, y = 0, z = 0, yaw = 0, red] of plan.bulkheads) {
        const at = new Vector3(x, y, z);
        const id = zoneAt(x + Math.sin(yaw) * 0.3, y, z + Math.cos(yaw) * 0.3) ?? 'control';
        const art = this.place('bulkhead_lamp', this.lights.zone(id), at, yaw, {
          live: ['tube'],
          drawDistance: 40,
        });
        for (const material of red ? art.materials('tube') : []) {
          if (material instanceof PBRMaterial || material instanceof StandardMaterial) {
            material.emissiveColor.set(1.2, 0.1, 0.04);
          }
        }
        this.glowWithZone(art, id, false);
      }
    }
  }

  // ----- Placement ----------------------------------------------------------

  private place(
    model: string,
    zone: LightZone,
    position: Vector3,
    yaw = 0,
    options: Partial<PlacementOptions> = {},
  ): PlacedArt {
    const art = this.library.place(model, { zone, position, yaw, ...options });
    if (options.drawDistance !== undefined) {
      for (const mesh of art.meshes) {
        this.culled.push({
          mesh,
          at: position,
          range: options.drawDistance * (0.4 + 0.6 * this.tier.detail),
        });
      }
    }
    return art;
  }

  private placeProps(): void {
    for (const [zoneId, list] of Object.entries(PLACEMENTS)) {
      const zone = this.lights.zone(zoneId as ZoneId);
      for (const [model, x, y, z, yaw, scale] of list) {
        const lamp = model === 'light_strip' || model === 'bulkhead_lamp';
        const live = lamp ? ['tube'] : model === 'generator' ? ['fan'] : undefined;
        // Things out in the snow stand on it, whatever its height there.
        const ground = model.startsWith('snow_') ? groundHeight(x, z) : 0;
        const art = this.place(model, zone, new Vector3(x, y + ground, z), yaw ?? 0, {
          scale: scale ?? 1,
          ...(live ? { live } : {}),
          drawDistance: zone.indoor ? 26 : model.startsWith('prop_') ? 60 : 400,
        });
        if (model === 'generator') this.generators.push(art);
        if (lamp) this.glowWithZone(art, zoneId as ZoneId, model === 'light_strip');
      }
    }
  }

  /** The telephone on the duty desk, once it is in place. */
  telephone: TelephoneModel | null = null;

  private readonly generators: PlacedArt[] = [];

  /** A fitting's tube is bright when its circuit is live, dull on battery. */
  private glowWithZone(art: PlacedArt, zone: ZoneId, tube: boolean): void {
    const lamp = new Lamp(art, 'tube');
    const dim = tube ? undefined : this.halo(art, 0.55, 24);
    let level = -1;
    const dead = FINISHED_ZONES.has(zone) ? 0 : 0.8;
    // Behind the milky cover nothing catches the light of a dark room.
    for (const material of art.materials('tube')) {
      if (material instanceof PBRMaterial) material.environmentIntensity *= 0.12;
    }
    this.ticks.push((seconds) => {
      const powered = this.lights.isPowered(zone);
      if (tube) {
        // The tube is what lights the room: they start, stutter and dip as one.
        const now = powered ? Math.max(dead, 3.4 * this.lights.mainsLevel(zone)) : dead;
        if (now !== level) lamp.set((level = now));
        return;
      }
      const target = powered ? 2.6 : 1.6;
      if (level === target) return;
      level = level < 0 ? target : level + (target - level) * Math.min(1, seconds * 2);
      if (Math.abs(level - target) < 0.02) level = target;
      lamp.set(level);
      dim?.(level / 2.6);
    });
    for (const mesh of art.meshes) SHADOWLESS.add(mesh);
  }

  private halos: Halos | null = null;

  /** Shine around the middle of a lamp, where there is no bloom. */
  private halo(art: PlacedArt, size: number, range: number): ((level: number) => void) | undefined {
    if (this.tier.bloom) return undefined;
    const tube = art.part('tube');
    if (tube === undefined) return undefined;
    if (this.halos === null) {
      const halos = (this.halos = new Halos(this.scene));
      const { scene } = this;
      this.ticks.push(() => {
        if (scene.activeCamera !== null) halos.update(scene.activeCamera);
      });
      this.cleanups.push(() => halos.dispose());
    }
    const { min, max } = tube.getHierarchyBoundingVectors(true);
    return this.halos.add(min.add(max).scaleInPlace(0.5), size, range);
  }

  private placeYard(blockout: readonly AbstractMesh[]): void {
    const outside = this.lights.zone('outside');
    for (const { x, z, yaw } of FLOOD_MASTS) {
      const mast = this.place('flood_mast', outside, new Vector3(x, 0, z), yaw, { live: ['tube'] });
      new Lamp(mast, 'tube').set(6);
      this.halo(mast, 2.6, 120);
      for (const mesh of mast.part('tube')?.getChildMeshes() ?? []) {
        SHADOWLESS.add(mesh);
      }
    }
    for (const mesh of blockout) {
      if (!mesh.name.startsWith('fac-railing-')) continue;
      mesh.computeWorldMatrix(true);
      const { minimumWorld: a, maximumWorld: b } = mesh.getBoundingInfo().boundingBox;
      const alongX = b.x - a.x > b.z - a.z;
      const length = alongX ? b.x - a.x : b.z - a.z;
      const count = Math.round(length);
      for (let i = 0; i < count; i++) {
        const t = ((i + 0.5) * length) / count;
        const at = alongX
          ? new Vector3(a.x + t, mesh.position.y, mesh.position.z)
          : new Vector3(mesh.position.x, mesh.position.y, a.z + t);
        this.place('railing', outside, at, alongX ? 0 : E, { drawDistance: 70 });
      }
    }
    for (const mesh of blockout) {
      if (!/^fac-barrier-/.test(mesh.name)) continue;
      const south = mesh.name.includes('-s-');
      const offsets = south ? [-1.3, 0.3] : [0];
      for (const dx of offsets) {
        this.place(
          'snow_barrier',
          outside,
          new Vector3(mesh.position.x + dx, 0, mesh.position.z),
          south ? 0.03 * dx : E + 0.05,
          { scale: south ? 1 : 1.25 },
        );
      }
    }
  }

  // ----- Doors and pickups --------------------------------------------------

  private dressDoors(ctx: FacilitySceneContext): void {
    for (const door of ctx.doorRegistry.getAll()) {
      const spec = DOORS[door.id];
      const leaf = door.motion.meshes[0];
      if (spec === undefined || leaf === undefined) continue;
      const zone = this.lights.zone(spec.zone);
      const art = this.library.place(spec.model, {
        zone,
        yaw: spec.flipped ? N : 0,
        parent: leaf,
        live: ['leaf', 'handle'],
      });
      for (const mesh of art.meshes) SHADOWLESS.add(mesh);
      // The frame belongs to the wall, not to the moving leaf.
      const frame = art.part('frame');
      leaf.computeWorldMatrix(true);
      frame?.setParent(null);

      const handle = new Hinge(art.part('handle'), 'z', 0, 14);
      let lastFraction = door.doorState.openFraction;
      let turned = 0;
      this.ticks.push((seconds) => {
        const { openFraction } = door.doorState;
        if (openFraction !== lastFraction) turned = 0.35;
        lastFraction = openFraction;
        turned = Math.max(0, turned - seconds);
        handle.aim(turned > 0.1 ? -0.62 : 0);
        handle.update(seconds);
      });

      const readerAt = READERS[door.id];
      if (readerAt !== undefined) this.placeReader(readerAt, () => door.isLocked);
    }
  }

  private placeReader(
    [x, y, z, yaw, zone]: readonly [number, number, number, number, ZoneId],
    isLocked: () => boolean,
  ): void {
    const art = this.place('card_reader', this.lights.zone(zone), new Vector3(x, y, z), yaw, {
      live: ['lamp'],
    });
    const emissives = art
      .materials('lamp')
      .flatMap((m) =>
        m instanceof PBRMaterial || m instanceof StandardMaterial ? [m.emissiveColor] : [],
      );
    let shown: boolean | null = null;
    this.ticks.push(() => {
      const locked = isLocked();
      if (locked === shown) return;
      shown = locked;
      for (const color of emissives) {
        if (locked) color.set(3, 0.12, 0.06);
        else color.set(0.1, 2.6, 0.35);
      }
    });
  }

  private dressPickups(blockout: readonly AbstractMesh[], camera: Camera): void {
    const glint = new PickupGlint(this.scene, camera);
    this.ticks.push((seconds) => glint.update(seconds));
    this.cleanups.push(() => glint.dispose());
    for (const mesh of blockout) {
      const match = PICKUPS.find(
        ([pattern]) => mesh.name.startsWith('pickup-mesh-') && pattern.test(mesh.name),
      );
      if (match !== undefined) {
        const zone = this.zoneOf(mesh.position);
        const art = this.library.place(match[1], {
          zone,
          parent: mesh,
          yaw: 0.6,
          // A touch over life size so a key reads across a dark room.
          scale: match[1].startsWith('key') ? 1.5 : 1.35,
          pitch: match[1] === 'seal_override' ? 0 : -0.35,
        });
        this.followPickup(mesh, art);
        glint.add(mesh);
        continue;
      }
    }
    for (const mesh of blockout) {
      if (
        !/^doc-|document|-sheet$|readable/i.test(mesh.name) ||
        mesh.name.startsWith('pickup-mesh-')
      )
        continue;
      this.library.place('prop_clipboard', {
        zone: this.zoneOf(mesh.getAbsolutePosition()),
        parent: mesh,
        scale: 1.1,
      });
    }
  }

  /** Collected items are switched off by the game; their art goes with them. */
  private followPickup(mesh: AbstractMesh, art: PlacedArt): void {
    let shown = true;
    this.ticks.push(() => {
      // Not `isVisible`: a key's anchor is an invisible box from the start.
      const visible = mesh.isEnabled();
      if (visible === shown) return;
      shown = visible;
      art.root.setEnabled(visible);
    });
  }

  // ----- Power --------------------------------------------------------------

  private dressPower(ctx: FacilitySceneContext, blockout: readonly AbstractMesh[]): void {
    const over = (
      mesh: string,
      model: string,
      zone: ZoneId,
      yaw: number,
      live: string[],
    ): PlacedArt | null => {
      const target = blockout.find((m) => m.name === mesh);
      if (target === undefined) return null;
      return this.place(model, this.lights.zone(zone), target.position, yaw, {
        live,
        drawDistance: 34,
      });
    };

    const six = [0, 1, 2, 3, 4, 5];
    const board = over('fg-distribution-panel-mesh', 'switchboard', 'control', E, [
      'lever',
      ...six.map((i) => `breaker_${i}`),
      ...six.map((i) => `lamp_${i}`),
      'needle_0',
      'needle_1',
      'needle_2',
    ]);
    if (board !== null) {
      const lever = new Hinge(board.part('lever'), 'x', -1.15);
      const needles = [0, 1, 2].map((i) => new Gauge(board, `needle_${i}`));
      const rows = FACILITY_POWER_CIRCUITS.slice(0, 6).map((circuit, i) => ({
        id: circuit.id,
        toggle: new Hinge(board.part(`breaker_${i}`), 'x', 0, 16),
        lamp: new Lamp(board, `lamp_${i}`),
      }));
      this.ticks.push((seconds, now) => {
        const running = ctx.generatorController.snapshot;
        const live = running.state === 'Running' && running.mainBreaker === 'Closed';
        lever.aim(live ? 0 : -1.15);
        lever.update(seconds);
        let on = 0;
        for (const row of rows) {
          const energized = ctx.powerNetwork.isCircuitEnergized(row.id);
          if (energized) on++;
          row.toggle.aim(energized ? -0.35 : 0.35);
          row.toggle.update(seconds);
          row.lamp.set(energized ? 1 : 0);
        }
        const hum = Math.sin(now * 9) * 0.004;
        nth(needles, 0).show(live ? 0.83 + hum : on > 0 ? 0.42 : 0);
        nth(needles, 1).show(on * 0.12 + (on > 0 ? hum : 0));
        nth(needles, 2).show(live ? 0.83 : 0);
        for (const needle of needles) needle.update(seconds);
      });
    }

    const status = over('fg-gen-status-panel', 'gen_status', 'generator', N, [
      'needle_0',
      'needle_1',
      'needle_2',
      ...[0, 1, 2, 3, 4].map((i) => `lamp_${i}`),
    ]);
    const valve = over('fg-gen-fuel-valve', 'gen_fuel_valve', 'generator', N, ['wheel']);
    const battery = over('fg-gen-battery-isolator', 'gen_battery', 'generator', N, [
      'handle',
      'lamp',
    ]);
    const estop = over('fg-gen-estop', 'gen_estop', 'generator', N, ['button']);
    const selector = over('fg-gen-selector', 'gen_selector', 'generator', N, ['knob']);
    const starter = over('fg-gen-starter', 'gen_starter', 'generator', N, [
      'button',
      'lamp_0',
      'lamp_1',
      'lamp_2',
      'lamp_3',
    ]);
    const breaker = over('fg-gen-main-breaker', 'gen_breaker', 'generator', N, ['lever', 'lamp']);
    if (!status || !valve || !battery || !estop || !selector || !starter || !breaker) return;

    const needles = [0, 1, 2].map((i) => new Gauge(status, `needle_${i}`));
    const lamps = [0, 1, 2, 3, 4].map((i) => new Lamp(status, `lamp_${i}`));
    const wheel = new Hinge(valve.part('wheel'), 'z', 0, 5);
    const isolator = new Hinge(battery.part('handle'), 'z', E, 9);
    const batteryLamp = new Lamp(battery, 'lamp');
    const stop = new PushButton(estop.part('button'), 0.022);
    const knob = new Hinge(selector.part('knob'), 'z', -0.85, 12);
    const start = new PushButton(starter.part('button'), 0.016);
    const charge = [0, 1, 2, 3].map((i) => new Lamp(starter, `lamp_${i}`));
    const throwLever = new Hinge(breaker.part('lever'), 'x', -0.55, 12);
    const breakerLamp = new Lamp(breaker, 'lamp');
    // Where each control stands while a hand is on it.
    const hand = (id: string): (() => number) => {
      const grab = ctx.interactionRegistry.get(`fg-gen-ctrl-${id}`)?.grab;
      return () => (grab instanceof HandControl ? grab.fraction : 0);
    };
    const valveAt = hand('fuel-valve');
    const batteryAt = hand('battery');
    const stopAt = hand('estop');
    const selectorAt = hand('selector');
    const breakerAt = hand('breaker');
    let spin = 0;
    let crank = 0;
    const smoke = new Exhaust(
      this.scene,
      nth(STACKS, 0).add(new Vector3(0, 0.05, 0)),
      this.tier.pbr,
    );
    this.cleanups.push(() => smoke.dispose());
    this.puff = smoke.texture;

    this.ticks.push((seconds, now) => {
      const g = ctx.generatorController.snapshot;
      const running = g.state === 'Running' || g.state === 'RunningUnstable';
      const cranking = g.state === 'Cranking';
      const steady = g.state === 'Running';
      const shake = running ? Math.sin(now * 23) * (steady ? 0.004 : 0.03) : 0;
      nth(needles, 0).show(running ? 0.62 + shake : cranking ? 0.14 : 0);
      nth(needles, 1).show(running ? 0.2 + 0.46 * (steady ? 1 : g.warmUpProgress) : 0.08);
      nth(needles, 2).show(running ? 0.75 + shake * 2 : cranking ? 0.12 + shake : 0);
      for (const needle of needles) needle.update(seconds);
      const blink = Math.sin(now * 7) > 0 ? 1 : 0;
      nth(lamps, 0).set(steady ? 1 : running ? blink : 0);
      nth(lamps, 1).set(cranking ? blink : 0);
      nth(lamps, 2).set(g.fuelValve === 'Closed' ? 1 : 0);
      nth(lamps, 3).set(g.emergencyStop === 'Engaged' ? 1 : 0);
      nth(lamps, 4).set(g.starterBattery === 'Depleted' ? blink : 0);

      wheel.aim(-Math.PI * 3 * valveAt());
      wheel.update(seconds);
      isolator.aim(E * (1 - batteryAt()));
      isolator.update(seconds);
      batteryLamp.set(g.starterBattery === 'Connected' ? 1 : 0);
      stop.hold(stopAt() < 0.5);
      stop.update(seconds);
      knob.aim(1.7 * selectorAt() - 0.85);
      knob.update(seconds);
      start.hold(cranking);
      start.update(seconds);
      crank = cranking ? Math.min(1, crank + seconds / 2) : Math.max(0, crank - seconds * 2);
      charge.forEach((lamp, i) => lamp.set(running || crank > i / 4 + 0.02 ? 1 : 0));
      throwLever.aim(1.1 * breakerAt() - 0.55);
      throwLever.update(seconds);
      breakerLamp.set(g.mainBreaker === 'Closed' && running ? 1 : 0);

      smoke.update(running, cranking, seconds);
      spin += ((running ? 34 : cranking ? 9 : 0) - spin) * Math.min(1, seconds * 1.2);
      this.generators.forEach((art, i) => {
        const fan = art.part('fan');
        if (fan) fan.rotation.x += spin * seconds * (i === 0 ? 1 : 0);
        if (i === 0) art.root.position.y = 1.24 + (running ? Math.sin(now * 71) * 0.0012 : 0);
      });
    });
  }

  // ----- Signal room and roof ----------------------------------------------

  private dressSignals(ctx: FacilitySceneContext, blockout: readonly AbstractMesh[]): void {
    const find = (name: string): AbstractMesh | undefined => blockout.find((m) => m.name === name);
    const control = this.lights.zone('control');
    const outside = this.lights.zone('outside');

    const receiverMesh = find('fg-receiver-mesh');
    if (receiverMesh !== undefined) {
      const art = this.place('receiver', control, receiverMesh.position, E, {
        live: ['screen', 'tuning', 'needle_0', 'needle_1', 'lamp'],
        drawDistance: 34,
      });
      this.useScreen(art, find('fg-receiver-screen'));
      const lamp = new Lamp(art, 'lamp');
      const needles = [new Gauge(art, 'needle_0'), new Gauge(art, 'needle_1')];
      const tuning = new Hinge(art.part('tuning'), 'z', 0, 3);
      this.ticks.push((seconds, now) => {
        const { mode, metrics, controls } = ctx.receiverController.getSnapshot();
        const powered = isReceiverPowered(mode);
        const strength = mode === 'Decoded' ? 1 : (metrics?.overallQuality ?? 0);
        lamp.set(powered ? 1 : 0);
        nth(needles, 0).show(powered ? 0.08 + 0.8 * strength + 0.03 * Math.sin(now * 7.7) : 0);
        nth(needles, 1).show(powered ? 0.15 + 0.5 * controls.gain + 0.05 * Math.sin(now * 5.3) : 0);
        for (const needle of needles) needle.update(seconds);
        tuning.aim((-controls.frequencyMHz * 60 * Math.PI) / 180);
        tuning.update(seconds);
      });
    }

    const terminalMesh = find('fg-command-terminal-mesh');
    if (terminalMesh !== undefined) {
      const art = this.place('command_terminal', control, terminalMesh.position, N, {
        live: ['screen'],
        drawDistance: 34,
      });
      this.useScreen(art, find('fg-command-terminal-screen'));
    }

    const cabinetMesh = find('fg-antenna-cabinet-mesh');
    if (cabinetMesh !== undefined) {
      const art = this.place('antenna_cabinet', outside, cabinetMesh.position, N, {
        live: ['needle_0', 'needle_1', 'wheel_0', 'wheel_1', 'lamp_0', 'lamp_1', 'lamp_2'],
      });
      const lamps = [0, 1, 2].map((i) => new Lamp(art, `lamp_${i}`));
      const needles = [new Gauge(art, 'needle_0'), new Gauge(art, 'needle_1')];
      const wheels = [
        new Hinge(art.part('wheel_0'), 'z', 0, 4),
        new Hinge(art.part('wheel_1'), 'z', 0, 4),
      ];
      this.ticks.push((seconds) => {
        const controller = ctx.antennaController;
        const id = controller.selectedArray ?? controller.listArrayIds()[0];
        const state = id === undefined ? undefined : controller.getMechanicalState(id);
        const azimuth = (((state?.currentAzimuthDeg ?? 0) % 360) + 360) % 360;
        const elevation = state?.currentElevationDeg ?? 0;
        nth(lamps, 0).set(controller.isPowered ? 1 : 0);
        nth(lamps, 1).set(controller.isPowered && controller.selectedArray !== null ? 1 : 0);
        nth(lamps, 2).set(controller.isPowered ? 0.6 : 0);
        nth(needles, 0).show(azimuth / 360);
        nth(needles, 1).show(elevation / 90);
        nth(wheels, 0).aim((-azimuth * Math.PI) / 30);
        nth(wheels, 1).aim((-elevation * Math.PI) / 15);
        for (const item of [...needles, ...wheels]) item.update(seconds);
      });
    }

    const junctionMesh = find('fg-waveguide-junction-mesh');
    if (junctionMesh !== undefined) {
      const art = this.place('waveguide_junction', outside, junctionMesh.position, N, {
        live: ['lever'],
      });
      const lever = new Hinge(art.part('lever'), 'z', 0, 9);
      const ports = ctx.waveguideController.listPortOptions(WAVEGUIDE_EAST_RELAY_ID);
      this.ticks.push((seconds) => {
        const current = ctx.waveguideController.getCurrentPortId(WAVEGUIDE_EAST_RELAY_ID);
        const index = Math.max(
          0,
          ports.findIndex((p) => p.id === current),
        );
        lever.aim((index / Math.max(1, ports.length)) * Math.PI * 2);
        lever.update(seconds);
      });
    }

    for (const node of [...this.scene.transformNodes]) {
      if (!node.name.startsWith('fac-antenna-az-')) continue;
      const id = node.name.replace('fac-antenna-az-', '');
      const elevation = this.scene.getTransformNodeByName(`fac-antenna-el-${id}`);
      const small = Math.abs(node.position.x) < 1;
      const art = this.library.place('dish', {
        zone: outside,
        parent: node,
        live: ['dish', 'feed', 'lamp'],
        scale: small ? 0.42 : 0.85,
      });
      for (const name of ['dish', 'feed']) {
        const part = art.part(name);
        if (part && elevation) part.setParent(elevation);
      }
      const lamp = new Lamp(art, 'lamp');
      this.ticks.push((_, now) => {
        lamp.set(
          ctx.antennaController.isPowered && Math.sin(now * 3 + node.position.x) > 0.2 ? 1.4 : 0,
        );
      });
    }

    for (const name of ['fg-hide-mesh-cabinet-back', 'fg-hide-mesh-locker-back']) {
      const back = find(name);
      if (back === undefined) continue;
      const cabinet = name.includes('cabinet');
      this.place(
        cabinet ? 'cabinet_open' : 'wardrobe_open',
        this.lights.zone(cabinet ? 'relay' : 'control'),
        // The wardrobe stands clear of the receiver beside it.
        new Vector3(cabinet ? 8.65 : -9.25, back.position.y + 0.02, cabinet ? 24 : 23.02),
        cabinet ? -E : E,
        { drawDistance: 26, scale: cabinet ? 1 : new Vector3(0.85, 1, 1) },
      );
    }
    const phone = FACILITY_THREAT_FIXTURES.find(({ id }) => id === PHONE_DUTY_DESK);
    if (phone !== undefined) {
      const at = new Vector3(phone.position.x, 0.925, phone.position.z);
      const art = this.place('telephone', control, at, 0, { live: ['handset', 'cord'] });
      const [handset, cord] = [art.part('handset'), art.part('cord')];
      if (handset === undefined || cord === undefined) return;
      const reach = CreateBox(
        'duty-phone-reach',
        { width: 0.3, height: 0.24, depth: 0.27 },
        this.scene,
      );
      reach.position.copyFrom(at).addInPlaceFromFloats(0, 0.12, 0);
      reach.visibility = 0;
      const socket = at.add(new Vector3(-0.1, 0.018, -0.055));
      this.telephone = { reach, handset, cord, socket };
    }
  }

  /** Puts the picture the game already draws onto the modelled tube. */
  private useScreen(art: PlacedArt, original: AbstractMesh | undefined): void {
    const source = original?.material;
    if (!(source instanceof StandardMaterial)) return;
    const screen = new StandardMaterial(`${source.name}-tube`, this.scene);
    screen.emissiveTexture = source.diffuseTexture;
    screen.disableLighting = true; // it glows; room lamps are far too strong for it
    screen.backFaceCulling = false; // the tube is a single open sheet
    for (const mesh of art.part('screen')?.getChildMeshes(true) ?? []) {
      mesh.material = screen;
      const points = mesh.getVerticesData(VertexBuffer.PositionKind);
      if (points === null) continue;
      // Spread the picture over the tube as seen by someone facing it.
      const { minimum, maximum } = mesh.getBoundingInfo().boundingBox;
      const uv: number[] = [];
      for (let i = 0; i < points.length; i += 3) {
        uv.push(
          (maximum.x - nth(points, i)) / (maximum.x - minimum.x),
          (nth(points, i + 1) - minimum.y) / (maximum.y - minimum.y),
        );
      }
      (mesh as Mesh).makeGeometryUnique();
      mesh.setVerticesData(VertexBuffer.UVKind, uv);
    }
    this.cleanups.push(() => screen.dispose());
  }

  // ----- The figure ---------------------------------------------------------

  private dressThreat(blockout: readonly AbstractMesh[]): void {
    const roots = new Set<TransformNode>();
    for (const mesh of blockout) {
      if (!mesh.name.endsWith('-torso') || !(mesh.parent instanceof TransformNode)) continue;
      roots.add(mesh.parent);
    }
    for (const root of roots) {
      // One body for each place's light; only that of the place it is in shows.
      const bodies = (['relay', 'control', 'lobby', 'outside'] as const).map((zone) => {
        const art = this.library.place('snow_figure', {
          zone: this.lights.zone(zone),
          parent: root,
          live: ['body'],
        });
        for (const mesh of art.meshes) SHADOWLESS.add(mesh);
        // Indoors it is seen against lit walls: more shape than person.
        for (const material of zone === 'outside' ? [] : art.materials('body')) {
          if (material instanceof PBRMaterial) material.albedoColor.scaleInPlace(0.42);
          else if (material instanceof StandardMaterial) material.diffuseColor.scaleInPlace(0.42);
        }
        return { zone, art };
      });
      this.ticks.push((_, now) => {
        if (!root.isEnabled()) return;
        const { x, y, z } = root.getAbsolutePosition();
        const room = zoneAt(x, y + 1, z) ?? 'outside';
        const lit = bodies.some(({ zone }) => zone === room) ? room : 'control';
        for (const { zone, art } of bodies) {
          art.root.setEnabled(zone === lit);
          art.root.scaling.y = 1.06 + 0.012 * Math.sin(now * 1.3);
          art.root.rotation.z = 0.02 * Math.sin(now * 0.7);
        }
      });
    }
    // Warning lights keep their own behaviour, inside a real lamp. The one on
    // the duty desk is gone: the telephone rings instead.
    for (const mesh of blockout) {
      const id = mesh.name.replace('fg-threat-light-', '');
      if (id === mesh.name) continue;
      mesh.isVisible = false;
      const signal = mesh.material;
      if (id === PHONE_DUTY_DESK || !(signal instanceof StandardMaterial)) continue;
      const roof = id === LIGHT_ROOFTOP_WARNING;
      const { x, y, z } = mesh.position;
      const art = this.place(
        'bulkhead_lamp',
        this.lights.zone(roof ? 'outside' : 'control'),
        roof ? new Vector3(x, 7.9, 16.83) : new Vector3(x, y + 0.13, z),
        roof ? N : 0,
        { live: ['tube'], drawDistance: 60 },
      );
      if (!roof) art.root.rotation.x = Math.PI / 2; // on the ceiling
      for (const glass of art.materials('tube')) {
        if (glass instanceof StandardMaterial || glass instanceof PBRMaterial) {
          this.ticks.push(() => glass.emissiveColor.copyFrom(signal.emissiveColor));
        }
      }
    }
  }

  /** The television on the control desk shows the station's cameras. */
  private placeMonitor(ctx: FacilitySceneContext, camera: Camera): Cctv {
    const outside = this.lights.zone('outside');
    const cctv = new Cctv({
      scene: this.scene,
      outside: () => [...(this.sky?.meshes ?? []), ...outside.members],
      physical: this.tier.pbr,
      rate: this.tier.preset === 'high' ? 8 : this.tier.pbr ? 4 : 1.5,
      powered: () => this.lights.isPowered('control'),
    });
    ctx.interactionRegistry.register(cctv);
    this.cleanups.push(() => cctv.dispose());
    this.ticks.push((seconds) => cctv.update(seconds, camera.globalPosition));
    return cctv;
  }

  /** Prints in the snow, and somebody to leave them. */
  private setStage(snowHeight: SnowHeight, monitor: Cctv): PresenceStage {
    const outside = this.lights.zone('outside');
    const footprints = new Footprints(this.scene, outside, this.tier.pbr, snowHeight);
    this.cleanups.push(() => footprints.dispose());
    const root = new TransformNode('watcher', this.scene);
    const art = this.library.place('snow_figure', { zone: outside, parent: root, live: ['body'] });
    for (const mesh of art.meshes) SHADOWLESS.add(mesh);
    root.setEnabled(false);
    this.ticks.push((_, now) => {
      if (root.isEnabled()) art.root.rotation.z = 0.015 * Math.sin(now * 0.6);
    });
    return {
      footprints,
      monitor,
      watcher: {
        show: (at, facing) => {
          root.position.copyFrom(at);
          root.rotation.y = facing;
          root.setEnabled(true);
        },
        hide: () => root.setEnabled(false),
        get visible() {
          return root.isEnabled();
        },
      },
      falter: (zone, seconds) => this.lights.falter(zone, seconds),
    };
  }

  /** The player's feet this frame: they leave prints in the snow outside. */
  walk(feet: Vector3, speed: number, grounded: boolean): void {
    this.walker.speed = speed;
    const outside = feet.y < 0.6 && zoneAt(feet.x, feet.y + 0.5, feet.z) === undefined;
    this.stage?.footprints.walk(feet.x, feet.z, grounded && outside);
  }

  // ----- Upkeep -------------------------------------------------------------

  private zoneOf(position: Vector3): LightZone {
    return this.lights.zone(zoneAt(position.x, position.y, position.z) ?? 'outside');
  }

  /** Small things far away are not worth drawing. */
  private cull(seconds: number, camera: Camera): void {
    this.cullTimer -= seconds;
    if (this.cullTimer > 0) return;
    this.cullTimer = 0.25;
    const eye = camera.globalPosition;
    for (const { mesh, at, range } of this.culled) {
      const near = Vector3.DistanceSquared(eye, at) < range * range;
      if (mesh.isVisible !== near) mesh.isVisible = near;
    }
    for (const [id, room] of this.rooms) {
      room.approach(distanceToRoom(id, eye), eye);
    }
    this.updateWindows?.();
  }
}

/** Card readers beside the doors that need a card. */
const READERS: Readonly<Record<string, readonly [number, number, number, number, ZoneId]>> = {
  'fg-door-generator': [42.4, 1.35, -6.21, N, 'outside'],
  'fg-door-rooftop': [-1.15, 7.45, 16.84, N, 'roof-house'],
};
