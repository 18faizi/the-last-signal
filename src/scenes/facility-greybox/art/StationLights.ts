import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import type { Light } from '@babylonjs/core/Lights/light';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { RenderTargetTexture } from '@babylonjs/core/Materials/Textures/renderTargetTexture';
import { CubeTexture } from '@babylonjs/core/Materials/Textures/cubeTexture';
import '@babylonjs/core/Materials/Textures/Loaders/envTextureLoader';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Scene } from '@babylonjs/core/scene';
import type { GraphicsTier } from '../../../core/engine/graphicsTier';
import type { PowerCircuitId } from '../../../game/power/PowerCircuitId';
import { ZONE_SPECS, type ZoneId, type ZoneSpec } from './zones';

/** How much of a room's light stays on from the emergency battery. */
const EMERGENCY_LEVEL = 0.6;

/** Makes up for the lower exposure phones are shown at (see PostProcessing). */
const SIMPLE_GAIN = 1.25;

/** Moving or glowing parts that are left out of the still shadow maps. */
export const SHADOWLESS = new WeakSet<AbstractMesh>();

/** A part of the station whose surfaces share the same lights. */
export class LightZone {
  readonly lights: Light[] = [];
  readonly members: AbstractMesh[] = [];
  private readonly fullIntensity = new Map<Light, number>();
  private level = 1;

  constructor(
    readonly spec: ZoneSpec,
    readonly environment: BaseTexture | null,
    readonly environmentIntensity: number,
  ) {}

  get id(): ZoneId {
    return this.spec.id;
  }

  get indoor(): boolean {
    return this.spec.indoor;
  }

  get currentLevel(): number {
    return this.level;
  }

  /** Lamps on the battery stay lit whatever the zone's circuit does. */
  addLight(light: Light, onBattery = false): void {
    if (!onBattery) this.fullIntensity.set(light, light.intensity);
    this.lights.push(light);
  }

  add(mesh: AbstractMesh): void {
    this.members.push(mesh);
  }

  /** Restricts the lights to this zone; call once it is furnished. */
  attachLights(): void {
    for (const light of this.lights) light.includedOnlyMeshes = this.members;
  }

  setLevel(level: number): void {
    if (Math.abs(level - this.level) < 0.002) return;
    this.level = level;
    for (const [light, full] of this.fullIntensity) light.intensity = full * level;
  }
}

/** Seconds between switching on and light, per metre from the player, and at most. */
const SPREAD = 0.06;
const MAX_WAIT = 2.2;

/**
 * All station lighting: moonlight and yard floodlights outside, and one or
 * two fittings per room that only light that room. Rooms run on dim
 * emergency lighting until their circuit is powered.
 */
export class StationLights {
  readonly moon: DirectionalLight;
  private readonly zones = new Map<ZoneId, LightZone>();
  private readonly targets = new Map<ZoneId, { value: number; current: number; wait: number }>();
  /** A room's lamps have just been switched on: where they are. */
  onLit: ((place: Vector3) => void) | null = null;
  private readonly shadows: ShadowGenerator[] = [];
  private readonly textures: BaseTexture[] = [];

  constructor(
    private readonly scene: Scene,
    private readonly tier: GraphicsTier,
    artRoot: string,
  ) {
    const load = (file: string): BaseTexture | null => {
      if (!tier.pbr) return null;
      const texture = CubeTexture.CreateFromPrefilteredData(`${artRoot}sky/${file}.env`, scene);
      this.textures.push(texture);
      return texture;
    };
    const indoor = load('indoor');
    const outdoor = load('outdoor');
    scene.environmentTexture = outdoor;

    for (const spec of ZONE_SPECS) {
      this.zones.set(spec.id, new LightZone(spec, spec.indoor ? indoor : outdoor, spec.ambient));
    }

    this.moon = new DirectionalLight('station-moon', new Vector3(0.52, -0.62, 0.42), scene);
    this.moon.position = new Vector3(-60, 80, -50);
    this.moon.diffuse = new Color3(0.62, 0.76, 1);
    this.moon.specular = new Color3(0.62, 0.76, 1);
    this.moon.intensity = tier.pbr ? 2.8 : (2.8 / Math.PI) * SIMPLE_GAIN;
    this.zone('outside').addLight(this.moon);

    for (const zone of this.zones.values()) {
      if (!tier.pbr) {
        const fill = new HemisphericLight(`fill-${zone.id}`, new Vector3(0, 1, 0), scene);
        fill.intensity = zone.indoor ? 1.5 : 0.14;
        fill.diffuse = zone.indoor ? new Color3(1, 0.96, 0.88) : new Color3(0.5, 0.72, 1);
        fill.groundColor = zone.indoor ? new Color3(0.25, 0.27, 0.3) : new Color3(0.3, 0.42, 0.6);
        zone.addLight(fill);
      }
      for (const [index, lamp] of zone.spec.lights.entries()) {
        const light =
          lamp.aim === undefined
            ? new PointLight(`light-${zone.id}-${index}`, lamp.position.clone(), scene)
            : new SpotLight(
                `light-${zone.id}-${index}`,
                lamp.position.clone(),
                lamp.aim.clone(),
                lamp.angle ?? 2.2,
                0.6,
                scene,
              );
        light.diffuse = lamp.color.clone();
        light.specular = lamp.color.scale(0.6);
        // Indoors, phones fade light evenly over its range instead of by distance
        // squared, so a small lamp close to what it lights needs more.
        const close = (lamp.range ?? 18) <= 5;
        if (tier.pbr) light.intensity = lamp.intensity;
        else if (!zone.indoor) light.intensity = lamp.intensity * SIMPLE_GAIN;
        else light.intensity = Math.min(1.3, lamp.intensity / (close ? 4 : 30));
        light.range = lamp.range ?? 18;
        zone.addLight(light, lamp.battery);
      }
    }
  }

  zone(id: ZoneId): LightZone {
    const zone = this.zones.get(id);
    if (zone === undefined) throw new Error(`Unknown lighting zone: ${id}`);
    return zone;
  }

  all(): Iterable<LightZone> {
    return this.zones.values();
  }

  /** Dims the zone to emergency level while its circuit is dead. */
  bindPower(
    subscribe: (circuit: PowerCircuitId, set: (on: boolean) => void) => void,
    player: () => Vector3,
  ): void {
    for (const zone of this.zones.values()) {
      const circuit = zone.spec.circuitId;
      if (circuit === undefined) continue;
      const target = { value: EMERGENCY_LEVEL, current: EMERGENCY_LEVEL, wait: 0 };
      this.targets.set(zone.id, target);
      zone.setLevel(EMERGENCY_LEVEL);
      subscribe(circuit, (on) => {
        const lamp = zone.spec.lights[0]?.position;
        // Light spreads away from the player, room by room.
        const away = lamp === undefined ? 0 : Vector3.Distance(lamp, player());
        target.wait = on ? Math.min(MAX_WAIT, 0.15 + away * SPREAD) : 0;
        target.value = on ? 1 : EMERGENCY_LEVEL;
      });
    }
  }

  isPowered(id: ZoneId): boolean {
    const target = this.targets.get(id);
    return target === undefined || (target.value > EMERGENCY_LEVEL && target.wait <= 0);
  }

  /** 0 on battery, 1 with the room's circuit live, in between as lamps start. */
  mainsLevel(id: ZoneId): number {
    if (!this.targets.has(id)) return 1;
    return Math.max(0, (this.zone(id).currentLevel - EMERGENCY_LEVEL) / (1 - EMERGENCY_LEVEL));
  }

  /** Makes a lit room's lamps stumble for a while. False if they are off. */
  falter(id: ZoneId, seconds: number): boolean {
    const target = this.targets.get(id);
    if (target === undefined || target.value <= EMERGENCY_LEVEL || target.current < target.value) {
      return false;
    }
    this.faltering.set(id, seconds);
    return true;
  }

  private readonly faltering = new Map<ZoneId, number>();

  /** Slow, uneven dips rather than a strobe, and a last long one. */
  private stumble(seconds: number, now: number): void {
    for (const [id, left] of this.faltering) {
      const target = this.targets.get(id);
      const rest = left - seconds;
      if (target === undefined || rest <= 0 || target.value <= EMERGENCY_LEVEL) {
        this.faltering.delete(id);
        if (target !== undefined) this.zone(id).setLevel(target.current);
        continue;
      }
      this.faltering.set(id, rest);
      const dip = 0.5 + 0.5 * Math.sin(now * 9 + Math.sin(now * 5.3) * 2);
      const level = rest < 0.9 ? 0.12 : 0.35 + 0.65 * dip;
      const lit = EMERGENCY_LEVEL + (target.current - EMERGENCY_LEVEL) * level;
      this.zone(id).setLevel(lit);
    }
  }

  /** Fades rooms towards their target, with a fluorescent stutter on start. */
  update(seconds: number, now: number): void {
    if (this.faltering.size > 0) this.stumble(seconds, now);
    for (const [id, target] of this.targets) {
      if (target.current === target.value) continue;
      if (target.wait > 0) {
        target.wait -= seconds;
        if (target.wait > 0) continue;
        const lamp = this.zone(id).spec.lights[0]?.position;
        if (lamp !== undefined) this.onLit?.(lamp);
      }
      const step = Math.min(1, seconds * 1.6);
      target.current += (target.value - target.current) * step;
      if (Math.abs(target.current - target.value) < 0.01) target.current = target.value;
      const starting = target.value > target.current;
      const stutter = starting && Math.sin(now * 61) + Math.sin(now * 37.7) > 0.9 ? 0.45 : 1;
      this.zone(id).setLevel(target.current * stutter);
    }
  }

  /**
   * Shadows are drawn once: the station does not move, and one frame's work
   * then costs nothing afterwards. `refresh` redraws them.
   */
  enableShadows(): void {
    if (this.tier.shadowMapSize === 0) return;
    const outside = this.zone('outside');
    // The map covers the station and its road, not the snowfields around.
    this.moon.position = this.moon.direction.normalizeToNew().scale(-130);
    this.moon.shadowFrustumSize = 172;
    this.moon.autoCalcShadowZBounds = false;
    this.moon.shadowMinZ = 1;
    this.moon.shadowMaxZ = 260;
    // Coarser maps need more room, or a slope shades itself in stripes.
    const coarse = 1024 / this.tier.shadowMapSize;
    const [bias, slope] = coarse > 1 ? [0.0016, 0.1] : [0.0005, 0.025];
    this.addShadow(this.moon, outside, this.tier.shadowMapSize * 2, bias, slope);
    if (this.tier.preset !== 'high') return;
    for (const zone of this.zones.values()) {
      if (!zone.indoor) continue;
      const main = zone.lights.find((l): l is SpotLight => l instanceof SpotLight);
      if (main !== undefined) this.addShadow(main, zone, 1024, 0.0006);
    }
  }

  refreshShadows(): void {
    for (const shadow of this.shadows) {
      const map = shadow.getShadowMap();
      if (map) map.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    }
  }

  dispose(): void {
    for (const shadow of this.shadows) shadow.dispose();
    for (const texture of this.textures) texture.dispose();
    this.scene.environmentTexture = null;
  }

  private addShadow(
    light: DirectionalLight | SpotLight,
    zone: LightZone,
    size: number,
    bias: number,
    normalBias = 0.01,
  ): void {
    const generator = new ShadowGenerator(size, light);
    generator.usePercentageCloserFiltering = true;
    generator.filteringQuality = ShadowGenerator.QUALITY_MEDIUM;
    generator.bias = bias;
    generator.normalBias = normalBias;
    const map = generator.getShadowMap();
    if (map === null) return;
    const casters: AbstractMesh[] = [];
    for (const mesh of zone.members) {
      if (SHADOWLESS.has(mesh)) continue;
      const instances = (mesh as { instances?: AbstractMesh[] }).instances ?? [];
      if (mesh.isEnabled()) casters.push(mesh);
      casters.push(...instances);
      mesh.receiveShadows = true;
    }
    map.renderList = casters;
    map.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
    this.shadows.push(generator);
  }
}
