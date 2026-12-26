/**
 * Inspect-before-collect pickup interaction target.
 *
 * The player first opens the inspection view of the item (kind: 'inspect').
 * Inside the overlay, a "TAKE ITEM" button appears; pressing it collects the
 * item and returns to gameplay.
 *
 * The inspect flow delegates to InspectionController exactly like any other
 * InspectableTarget. InspectionOverlay detects `collectAfterInspect = true`
 * and surfaces the TAKE button alongside the standard close hints.
 */
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder';
import { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { InventoryService } from '../inventory/InventoryService';
import {
  AVAILABLE,
  type InspectableTarget,
  type InteractionAvailability,
  type InteractionContext,
  type InteractionPromptSpec,
  type InteractionResult,
} from '../interaction/InteractionTarget';
import { PICKUP_AIM_RADIUS, type PickupDefinition } from './PickupDefinition';

/** Size on screen of what is held up, in metres at the view's distance. */
const HELD_SIZE = 0.68;

/** Copies the finished model on a pickup, centred and at a size to look at. */
function copyForHand(pickup: AbstractMesh, scene: Scene): TransformNode | null {
  const parts = pickup
    .getChildMeshes()
    .filter(
      (m) =>
        !m.name.endsWith('-glint') &&
        m.isEnabled() &&
        m.visibility > 0 &&
        m.isVisible &&
        m.getTotalVertices() > 0,
    );
  if (parts.length === 0) return null;
  // Measured in the model's own space, so how it lies in the world is undone.
  const own = pickup.getChildTransformNodes(true).find((node) => parts[0]?.isDescendantOf(node));
  if (own === undefined) return null;
  const upright = own.computeWorldMatrix(true).clone().invert();
  const min = new Vector3(Infinity, Infinity, Infinity);
  const max = min.negate();
  for (const part of parts) {
    const place = part.computeWorldMatrix(true).multiply(upright);
    for (const corner of part.getBoundingInfo().boundingBox.vectors) {
      const at = Vector3.TransformCoordinates(corner, place);
      min.minimizeInPlace(at);
      max.maximizeInPlace(at);
    }
  }
  const size = max.subtract(min);
  const scale = HELD_SIZE / Math.max(size.x, size.y, size.z, 0.001);
  const centre = min.add(max).scale(0.5);
  const root = new TransformNode(`${pickup.name}-held`, scene);
  const fit = upright.multiply(
    Matrix.Translation(-centre.x, -centre.y, -centre.z).multiply(
      // It lies flat in the world; held up, its top faces the player.
      Matrix.RotationX(-Math.PI / 2).multiply(Matrix.Scaling(scale, scale, scale)),
    ),
  );
  for (const part of parts) {
    const source = part instanceof InstancedMesh ? part.sourceMesh : (part as Mesh);
    const copy = source.clone(`${part.name}-held`, null, true);
    copy.setEnabled(true);
    part.getWorldMatrix().multiply(fit).decomposeToTransformNode(copy);
    copy.parent = root;
    copy.isPickable = false;
    // Its own, because closing the view throws the model's materials away.
    copy.material = source.material?.clone(`${part.name}-held`) ?? null;
  }
  return root;
}

export class InspectablePickupTarget implements InspectableTarget {
  readonly kind = 'inspect' as const;
  readonly inspectionTitle: string;
  readonly inspectionDescription?: string;
  readonly meshes: readonly AbstractMesh[];

  /**
   * Signals to InspectionOverlay that a "TAKE ITEM" button should appear.
   * Checked by the overlay via duck typing: `'collectAfterInspect' in target`.
   */
  readonly collectAfterInspect = true;

  readonly id: string;
  readonly aimRadius = PICKUP_AIM_RADIUS;

  private readonly def: PickupDefinition;
  private readonly inventory: InventoryService;
  private collected = false;

  /** Called by InspectionOverlay's TAKE button after building the session. */
  onCollect: (() => void) | null = null;

  constructor(def: PickupDefinition, meshes: readonly AbstractMesh[], inventory: InventoryService) {
    this.def = def;
    this.id = def.id;
    this.meshes = meshes;
    this.inventory = inventory;
    this.inspectionTitle = def.inspectionTitle ?? def.label;
    if (def.inspectionDescription !== undefined) {
      this.inspectionDescription = def.inspectionDescription;
    }
  }

  getPrompt(_context: InteractionContext): InteractionPromptSpec {
    return { verb: 'INSPECT', label: this.def.label };
  }

  getAvailability(_context: InteractionContext): InteractionAvailability {
    if (this.collected) {
      return { status: 'disabled', reason: 'COLLECTED' };
    }
    return AVAILABLE;
  }

  interact(_context: InteractionContext): InteractionResult {
    // The framework will open InspectionController because kind === 'inspect'.
    return { status: 'completed' };
  }

  buildInspectionModel(scene: Scene): TransformNode {
    const held = this.meshes[0] && copyForHand(this.meshes[0], scene);
    if (held) return held;
    const root = CreateBox(
      `pickup-inspect-${this.id}`,
      {
        width: 0.32,
        height: 0.14,
        depth: 0.1,
      },
      scene,
    );
    root.isPickable = false;
    const mat = new StandardMaterial(`pickup-inspect-mat-${this.id}`, scene);
    mat.diffuseColor = new Color3(0.7, 0.62, 0.4);
    mat.specularColor = new Color3(0.2, 0.2, 0.2);
    root.material = mat;
    return root;
  }

  /**
   * Called by the InspectionOverlay TAKE button or the PickupController
   * when the player confirms collection.
   */
  collect(): void {
    if (this.collected) {
      return;
    }
    this.collected = true;
    this.inventory.add(this.def.itemId, this.def.quantity ?? 1);
    this.applyMeshState();
    this.onCollect?.();
  }

  get isCollected(): boolean {
    return this.collected;
  }

  /**
   * Sets the collected state without touching the inventory (restart and
   * save restore own the inventory separately).
   */
  setCollected(collected: boolean): void {
    this.collected = collected;
    this.applyMeshState();
  }

  private applyMeshState(): void {
    for (const mesh of this.meshes) {
      mesh.setEnabled(!this.collected);
      mesh.isPickable = !this.collected;
    }
  }
}
