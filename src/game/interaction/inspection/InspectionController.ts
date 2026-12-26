import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import type { Disposable } from '../../../app/lifecycle/Disposable';
import type { InputSnapshot } from '../../../core/input/InputSnapshot';
import type { FirstPersonController } from '../../player/FirstPersonController';
import type { InputLockToken } from '../../player/InputLock';
import type { InspectionOverlay } from '../../../ui/interaction/InspectionOverlay';
import type { InspectableTarget } from '../InteractionTarget';
import {
  DEFAULT_INSPECTION_VIEW_CONFIG,
  initialInspectionView,
  rotateInspectionView,
  zoomInspectionView,
  flipInspectionView,
  type InspectionViewState,
} from './InspectionOrientation';

/**
 * Object-inspection mode.
 *
 * The inspected object is a fresh model built by the target
 * (`buildInspectionModel`), held up in front of the player's own camera, so
 * the room stays in view behind it. It is drawn over the scene, so a nearby
 * wall cannot cut into it, has no physics, and has a light of its own. The
 * holder and the light are created once and reused across sessions.
 *
 * Pointer-lock strategy: inspection **keeps pointer lock** and reroutes the
 * frame's mouse deltas from camera look to model rotation. Pressing Escape
 * exits pointer lock natively — the controller treats that lock loss as
 * "close inspection". In dev bypass mode (no real lock), an explicit Escape
 * keydown listener closes it instead.
 */
/** Drawn after the world, with a fresh depth buffer. */
const HELD_GROUP = 1;

export class InspectionController implements Disposable {
  private readonly scene: Scene;
  private readonly player: FirstPersonController;
  private readonly overlay: InspectionOverlay;

  private holder: TransformNode | null = null;
  private light: HemisphericLight | null = null;
  private model: TransformNode | null = null;
  private currentTarget: InspectableTarget | null = null;
  private lockToken: InputLockToken | null = null;
  private view: InspectionViewState = initialInspectionView(DEFAULT_INSPECTION_VIEW_CONFIG);
  private closeRequested = false;
  private takeItem: (() => void) | null = null;
  private clueDiscoveryListener: ((clueId: string) => void) | null = null;

  private readonly keyListener = (event: KeyboardEvent): void => {
    if (event.code === 'Escape') {
      this.closeRequested = true;
    } else if (event.code === 'KeyE' && !event.repeat) {
      // The only way to take an item: the pointer is locked while inspecting,
      // so the button cannot be clicked. Ignoring repeats keeps the key press
      // that opened the inspection from also taking the item.
      this.takeItem?.();
    } else if (event.code === 'KeyF') {
      this.flip();
    } else if (event.code === 'KeyH') {
      this.highlight();
    } else if (event.code === 'KeyR') {
      this.resetView();
    }
  };

  constructor(scene: Scene, player: FirstPersonController, overlay: InspectionOverlay) {
    this.scene = scene;
    this.player = player;
    this.overlay = overlay;
  }

  public onClueDiscovered(listener: (clueId: string) => void): void {
    this.clueDiscoveryListener = listener;
  }

  get isOpen(): boolean {
    return this.model !== null;
  }

  /** Test/debug visibility into the current view state. */
  get viewState(): InspectionViewState {
    return this.view;
  }

  /** Throws on setup failure; the caller restores gameplay state. */
  open(target: InspectableTarget): void {
    if (this.isOpen) {
      throw new Error('Inspection is already open');
    }
    this.lockToken = this.player.acquireInputLock('inspection');
    try {
      const model = target.buildInspectionModel(this.scene);
      this.model = model;

      this.ensureRig();
      const meshes = model.getChildMeshes(false);
      if (model instanceof AbstractMesh) meshes.push(model);
      for (const mesh of meshes) mesh.renderingGroupId = HELD_GROUP;
      if (this.light !== null) this.light.includedOnlyMeshes = meshes;
      model.parent = this.holder;

      this.view = initialInspectionView(DEFAULT_INSPECTION_VIEW_CONFIG);
      this.applyView();

      this.currentTarget = target;
      this.overlay.show(target.inspectionTitle, target.inspectionDescription);

      // Inspect-before-collect pickups: wire the TAKE ITEM button.
      const collectAfterInspect =
        'collectAfterInspect' in target &&
        (target as { collectAfterInspect: boolean }).collectAfterInspect === true;
      if (collectAfterInspect) {
        const collectTarget = target as unknown as {
          collect: () => void;
          onCollect: (() => void) | null;
        };
        collectTarget.onCollect = () => {
          this.closeRequested = true;
        };
        this.takeItem = () => collectTarget.collect();
        this.overlay.showTakeButton(this.takeItem);
      }

      // Wire flip and highlight buttons on overlay
      this.overlay.setFlipCallback(() => this.flip());
      if ('inspectionClueId' in target) {
        this.overlay.setHighlightCallback(() => this.highlight());
      }

      this.closeRequested = false;
      document.addEventListener('keydown', this.keyListener);
    } catch (error) {
      // Failed setup must never leave input suspended or a half-built rig.
      this.teardownSession();
      throw error;
    }
  }

  /**
   * Per-frame drive from the interaction system. Returns false when the
   * session ended this frame (Escape, pointer-lock loss).
   */
  update(snapshot: InputSnapshot | null, pointerActive: boolean): boolean {
    if (!this.isOpen) {
      return false;
    }
    if (this.closeRequested || !pointerActive) {
      this.close();
      return false;
    }
    if (snapshot !== null) {
      const { deltaX, deltaY } = snapshot.pointer;
      if (deltaX !== 0 || deltaY !== 0) {
        this.view = rotateInspectionView(this.view, deltaX, deltaY, DEFAULT_INSPECTION_VIEW_CONFIG);
      }
      if (snapshot.wheelDelta !== 0) {
        this.view = zoomInspectionView(
          this.view,
          snapshot.wheelDelta,
          DEFAULT_INSPECTION_VIEW_CONFIG,
        );
      }
      this.applyView();
    }
    return true;
  }

  flip(): void {
    if (!this.isOpen) return;
    this.view = flipInspectionView(this.view);
    this.applyView();

    if (this.currentTarget && 'flipClueId' in this.currentTarget) {
      const clueId = (this.currentTarget as { flipClueId: string }).flipClueId;
      if (typeof clueId === 'string') {
        this.clueDiscoveryListener?.(clueId);
        this.overlay.showClueBanner('Inscription revealed on reverse');
      }
    }
  }

  highlight(): void {
    if (!this.isOpen) return;

    if (this.currentTarget && 'inspectionClueId' in this.currentTarget) {
      const clueId = (this.currentTarget as { inspectionClueId: string }).inspectionClueId;
      if (typeof clueId === 'string') {
        this.clueDiscoveryListener?.(clueId);
        this.overlay.showClueBanner('Critical markings analyzed');
      }
    }
  }

  resetView(): void {
    if (this.isOpen) {
      this.view = initialInspectionView(DEFAULT_INSPECTION_VIEW_CONFIG);
      this.applyView();
    }
  }

  close(): void {
    if (!this.isOpen) {
      return;
    }
    this.teardownSession();
  }

  dispose(): void {
    this.teardownSession();
    this.holder?.dispose();
    this.holder = null;
    this.light?.dispose();
    this.light = null;
  }

  private teardownSession(): void {
    document.removeEventListener('keydown', this.keyListener);
    this.takeItem = null;
    if (this.light !== null) {
      this.light.includedOnlyMeshes = [];
    }
    this.model?.dispose(false, true);
    this.model = null;
    this.currentTarget = null;
    this.overlay.setFlipCallback(null);
    this.overlay.setHighlightCallback(null);
    this.overlay.hide();
    if (this.lockToken !== null) {
      this.player.releaseInputLock(this.lockToken);
      this.lockToken = null;
    }
  }

  /** Holder and light are lazily created once and reused across sessions. */
  private ensureRig(): void {
    if (this.holder === null) {
      this.holder = new TransformNode('inspection-holder', this.scene);
      this.holder.parent = this.player.viewCamera;
    }
    if (this.light === null) {
      this.light = new HemisphericLight('inspection-light', new Vector3(0.3, 1, -0.5), this.scene);
      this.light.intensity = 1.1;
      this.light.groundColor = new Color3(0.25, 0.25, 0.3);
    }
  }

  private applyView(): void {
    if (this.model === null) return;
    this.model.rotation.set(this.view.pitch, this.view.yaw, 0);
    // A little above the middle, clear of the text underneath.
    this.model.position.set(0, 0.17 * this.view.radius, this.view.radius);
  }
}
