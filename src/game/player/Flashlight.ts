import type { Camera } from '@babylonjs/core/Cameras/camera';
import { SpotLight } from '@babylonjs/core/Lights/spotLight';
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { PhysicsRaycastResult } from '@babylonjs/core/Physics/physicsRaycastResult';
import type { PhysicsEngine } from '@babylonjs/core/Physics/v2/physicsEngine';
import type { Scene } from '@babylonjs/core/scene';
import { FILTER_GROUP_PLAYER, FILTER_GROUP_WORLD } from '../physics/PhysicsFilters';
import { InputAction } from '../../core/input/InputAction';
import type { InputManager } from '../../core/input/InputManager';

/** Metres to whatever the beam falls on at which it shines at full strength. */
const FULL_AT = 5.5;

/**
 * Eyes, like cameras, close up against something lit from close by. Without
 * that a wall at arm's length is a white disc.
 */
export function torchLevel(distance: number): number {
  const near = Math.min(1, Math.max(0.35, distance) / FULL_AT);
  return Math.pow(near, 1.45);
}

/** Metres beyond which nothing casts a shadow in the beam. */
const SHADOW_REACH = 14;

export interface FlashlightOptions {
  readonly scene: Scene;
  readonly camera: Camera;
  readonly input: InputManager;
  /** Physically based materials take real-world strengths. */
  readonly physical: boolean;
  /** Redrawn every frame, so only for fast graphics cards. */
  readonly shadows: boolean;
  /** False while a menu, document or hiding place has the player's hands. */
  readonly usable: () => boolean;
  readonly onSwitch?: (on: boolean) => void;
}

/** A torch in the player's right hand; its beam trails a quick turn slightly. */
export class Flashlight {
  readonly light: SpotLight;
  private readonly full: number;
  private level = 1;
  private readonly hit = new PhysicsRaycastResult();
  private readonly end = new Vector3();
  private readonly forward = new Vector3();
  private readonly side = new Vector3();
  private readonly cleanups: Array<() => void> = [];

  constructor(private readonly options: FlashlightOptions) {
    const { scene, camera, input, physical } = options;
    const light = new SpotLight(
      'flashlight',
      Vector3.Zero(),
      Vector3.Forward(),
      0.95,
      physical ? 14 : 38,
      scene,
    );
    light.innerAngle = 0.35;
    light.diffuse = new Color3(1, 0.93, 0.8);
    light.specular = new Color3(1, 0.93, 0.8);
    this.full = physical ? 190 : 2.3;
    light.intensity = this.full;
    light.range = 26;
    light.renderPriority = 10; // never the one dropped when a surface has too many
    light.setEnabled(false);
    if (options.shadows) this.castShadows(light);
    this.light = light;
    this.cleanups.push(
      input.onAction((action) => {
        if (action === InputAction.Flashlight && options.usable()) this.set(!this.on);
      }),
    );
    const observer = scene.onBeforeRenderObservable.add(() => {
      if (!this.on) return;
      const seconds = Math.min(0.1, scene.getEngine().getDeltaTime() / 1000);
      this.aim(camera, 1 - Math.exp(-seconds * 14));
      this.adapt(1 - Math.exp(-seconds * 7));
    });
    this.cleanups.push(() => observer.remove());
  }

  get on(): boolean {
    return this.light.isEnabled();
  }

  set(on: boolean): void {
    if (on === this.on) return;
    if (on) {
      this.aim(this.options.camera, 1);
      this.adapt(1);
    }
    this.light.setEnabled(on);
    this.options.onSwitch?.(on);
  }

  dispose(): void {
    for (const cleanup of this.cleanups) cleanup();
    this.light.dispose();
  }

  private castShadows(light: SpotLight): void {
    const { scene } = this.options;
    light.shadowMinZ = 0.35;
    light.shadowMaxZ = SHADOW_REACH;
    const generator = new ShadowGenerator(1024, light);
    generator.usePercentageCloserFiltering = true;
    generator.bias = 0.0008;
    generator.normalBias = 0.008;
    const map = generator.getShadowMap();
    if (map === null) return;
    map.renderList = [];
    // Only what is close enough to matter, looked up a few times a second.
    let wait = 0;
    const observer = scene.onBeforeRenderObservable.add(() => {
      if (!this.on || --wait > 0) return;
      wait = 20;
      map.renderList = scene.meshes.filter((mesh) => {
        if (!mesh.isEnabled() || mesh.visibility === 0 || !mesh.isVisible) return false;
        if (mesh.infiniteDistance || mesh.material?.needAlphaBlending() === true) return false;
        const { centerWorld, radiusWorld } = mesh.getBoundingInfo().boundingSphere;
        const away = Vector3.Distance(centerWorld, light.position) - radiusWorld;
        if (away > SHADOW_REACH) return false;
        mesh.receiveShadows = true;
        return true;
      });
    });
    this.cleanups.push(
      () => observer.remove(),
      () => generator.dispose(),
    );
  }

  private adapt(follow: number): void {
    const engine = this.options.scene.getPhysicsEngine() as PhysicsEngine | null;
    if (engine === null) return;
    const { position, direction } = this.light;
    direction.scaleToRef(FULL_AT, this.end);
    this.end.addInPlace(position);
    engine.raycastToRef(position, this.end, this.hit, {
      membership: FILTER_GROUP_PLAYER,
      collideWith: FILTER_GROUP_WORLD,
    });
    const away = this.hit.hasHit ? Vector3.Distance(position, this.hit.hitPointWorld) : FULL_AT;
    this.level += (torchLevel(away) - this.level) * follow;
    this.light.intensity = this.full * this.level;
  }

  private aim(camera: Camera, follow: number): void {
    camera.getDirectionToRef(Vector3.LeftHandedForwardReadOnly, this.forward);
    camera.getDirectionToRef(Vector3.RightReadOnly, this.side);
    const { direction, position } = this.light;
    Vector3.LerpToRef(direction, this.forward, follow, direction);
    direction.normalize();
    position.copyFrom(camera.globalPosition);
    this.side.scaleAndAddToRef(0.2, position);
    position.y -= 0.16;
  }
}
