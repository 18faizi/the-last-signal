import { Ray } from '@babylonjs/core/Culling/ray';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { InteractionRegistry } from './InteractionRegistry';
import type { InteractionTarget } from './InteractionTarget';

/** What an item rests on may reach this far, in metres, in front of its centre. */
const CONTACT_MARGIN = 0.12;

export type FocusCandidateKind = 'none' | 'target' | 'target-out-of-range';

/** Result of one focus raycast. The instance is reused every frame. */
export interface FocusCandidate {
  kind: FocusCandidateKind;
  target: InteractionTarget | null;
  distance: number;
  /** World-space hit data for debug visualization; valid when hit is true. */
  hit: boolean;
  readonly hitPoint: Vector3;
  readonly hitNormal: Vector3;
}

/**
 * Center-camera interaction raycasting.
 *
 * One `scene.pickWithRay` per update with a reused Ray/result: the predicate
 * accepts only pickable meshes, which by construction excludes debug
 * visuals and development labels (`isPickable = false`). Because world
 * geometry is pickable, line-of-sight blocking falls out naturally — the
 * nearest hit wins, and a wall in front of a target simply produces a
 * non-target hit. Transparent-looking materials still block unless a mesh
 * is explicitly made non-pickable.
 */
export class InteractionRaycaster {
  private readonly scene: Scene;
  private readonly registry: InteractionRegistry;
  private readonly defaultDistance: number;
  private readonly probeDistance: number;

  private readonly ray = new Ray(Vector3.Zero(), Vector3.Forward(), 1);
  private readonly candidate: FocusCandidate = {
    kind: 'none',
    target: null,
    distance: Number.POSITIVE_INFINITY,
    hit: false,
    hitPoint: new Vector3(),
    hitNormal: new Vector3(),
  };

  private readonly toTarget = new Vector3();

  constructor(
    scene: Scene,
    registry: InteractionRegistry,
    options: { defaultDistance: number; probeDistance: number },
  ) {
    this.scene = scene;
    this.registry = registry;
    this.defaultDistance = options.defaultDistance;
    this.probeDistance = options.probeDistance;
  }

  /**
   * Casts from the camera and classifies the nearest pickable hit.
   * The returned object is reused; consumers must not retain it.
   */
  cast(origin: Vector3, direction: Vector3): FocusCandidate {
    this.ray.origin.copyFrom(origin);
    this.ray.direction.copyFrom(direction);
    this.ray.length = this.probeDistance;

    const pick = this.scene.pickWithRay(this.ray, isRaycastRelevant, false);

    const result = this.candidate;
    result.kind = 'none';
    result.target = null;
    result.distance = Number.POSITIVE_INFINITY;
    result.hit = false;

    if (pick === null || !pick.hit || pick.pickedMesh === null) {
      return this.assist(result, origin, direction);
    }

    result.hit = true;
    result.distance = pick.distance;
    if (pick.pickedPoint !== null) {
      result.hitPoint.copyFrom(pick.pickedPoint);
    }
    const normal = pick.getNormal(true);
    if (normal !== null) {
      result.hitNormal.copyFrom(normal);
    }

    const target = this.registry.resolveFromMesh(pick.pickedMesh);
    if (target === undefined) {
      // Plain world geometry: blocks anything behind it (line of sight).
      return this.assist(result, origin, direction);
    }

    const limit = Math.min(this.defaultDistance, target.maxDistance ?? Number.POSITIVE_INFINITY);
    if (pick.distance <= limit) {
      result.kind = 'target';
      result.target = target;
    } else {
      result.kind = 'target-out-of-range';
      result.target = target;
    }
    return result;
  }

  /** Focuses the small target nearest to the crosshair, if one is close by. */
  private assist(result: FocusCandidate, origin: Vector3, direction: Vector3): FocusCandidate {
    let nearest = Number.POSITIVE_INFINITY;
    for (const target of this.registry.all()) {
      const { aimRadius } = target;
      const mesh = target.meshes[0];
      if (aimRadius === undefined || mesh?.isEnabled() !== true || !mesh.isPickable) continue;

      const centre = mesh.getAbsolutePosition();
      centre.subtractToRef(origin, this.toTarget);
      const along = Vector3.Dot(this.toTarget, direction);
      const limit = Math.min(this.defaultDistance, target.maxDistance ?? Number.POSITIVE_INFINITY);
      const distance = this.toTarget.length();
      if (along <= 0 || distance > limit) continue;
      const miss = Math.sqrt(Math.max(0, distance * distance - along * along));
      if (miss > aimRadius || miss >= nearest) continue;

      this.ray.origin.copyFrom(origin);
      this.toTarget.scaleToRef(1 / distance, this.ray.direction);
      this.ray.length = distance;
      const blocker = this.scene.pickWithRay(this.ray, isRaycastRelevant, false);
      if (
        blocker?.hit === true &&
        blocker.pickedMesh !== null &&
        blocker.distance < distance - CONTACT_MARGIN &&
        this.registry.resolveFromMesh(blocker.pickedMesh) !== target
      ) {
        continue;
      }
      nearest = miss;
      result.kind = 'target';
      result.target = target;
      result.distance = distance;
    }
    return result;
  }
}

function isRaycastRelevant(mesh: AbstractMesh): boolean {
  // Debug meshes and development labels are created with isPickable=false,
  // so this single check keeps the pick loop narrow without name matching.
  return mesh.isPickable && mesh.isEnabled() && mesh.isVisible;
}
