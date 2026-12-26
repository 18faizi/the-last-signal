/**
 * Per-door runtime controller: owns the state machine, animation, obstruction
 * probing, and access evaluation for one door.
 *
 * The controller is updated via update(deltaSeconds) once per frame from the
 * DoorInteractionTarget's onBeforeRender hook. It does NOT subclass or extend
 * InteractionTarget; instead DoorInteractionTarget wraps it.
 *
 * Lifecycle:
 *  scene setup → new DoorController → register DoorInteractionTarget → game loop
 *  scene teardown → dispose()
 */
import type { Scene } from '@babylonjs/core/scene';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { InventoryService } from '../inventory/InventoryService';
import type { InventoryRegistry } from '../inventory/InventoryRegistry';
import { AccessEvaluator } from '../access/AccessEvaluator';
import type { LockDefinition } from '../access/LockDefinition';
import { createLock } from '../access/LockState';
import type { LockState } from '../access/LockState';
import type { PowerAccessQuery } from '../access/PowerAccessQuery';
import type { DoorDefinition } from './DoorDefinition';
import { createDoorState } from './DoorState';
import type { DoorState } from './DoorState';
import type { DoorMotion } from './DoorMotion';
import {
  HingedDoorMotion,
  DOOR_COLOR,
  DOOR_COLOR_LOCKED,
  DOOR_COLOR_UNLOCKED,
} from './HingedDoorMotion';
import { SlidingDoorMotion } from './SlidingDoorMotion';
import { Coast } from '../interaction/Grab';
import { DoorObstructionProbe } from './DoorObstructionProbe';

export type DoorEventKind =
  | 'door-opening'
  | 'door-opened'
  | 'door-closing'
  | 'door-closed'
  | 'door-blocked'
  | 'door-unlocked';

export interface DoorEvent {
  readonly kind: DoorEventKind;
  readonly doorId: string;
}

type DoorListener = (event: DoorEvent) => void;

/** Radians per second for animation at speed multiplier = 1. */
const BASE_ANGULAR_SPEED = Math.PI / 1.5; // 90° in ~1.5 s

export class DoorController {
  readonly id: string;
  readonly definition: DoorDefinition;
  readonly motion: DoorMotion;

  private readonly state: DoorState;
  private readonly lockState: LockState | null;
  private readonly lockDef: LockDefinition | null;
  private readonly evaluator: AccessEvaluator | null;
  private readonly probe: DoorObstructionProbe;
  private readonly speed: number;
  private readonly listeners = new Set<DoorListener>();
  private readonly coast = new Coast();
  private held = false;
  private swinging = false;

  constructor(
    definition: DoorDefinition,
    worldPosition: Vector3,
    scene: Scene,
    inventory: InventoryService | null,
    itemRegistry: InventoryRegistry,
    /**
     * Optional power query, enabling AccessRequirement trees that reference
     * `requirePower(circuitId)` (alone or combined via allOf/anyOf with item
     * requirements). DoorController itself stays generic — it never special-
     * cases power; it just forwards this to the same composable
     * AccessEvaluator every other lock uses.
     */
    powerQuery: PowerAccessQuery | null = null,
  ) {
    this.id = definition.id;
    this.definition = definition;
    this.speed = definition.speedMultiplier ?? 1;

    const hasDef = definition.lock !== undefined;
    const initialAccess = hasDef ? 'locked' : 'unlocked';
    this.state = createDoorState(initialAccess);

    if (hasDef && inventory !== null) {
      this.lockDef = definition.lock ?? null;
      this.lockState = createLock(this.lockDef.id, 'locked');
      this.evaluator = new AccessEvaluator(inventory, itemRegistry, powerQuery);
    } else {
      this.lockDef = null;
      this.lockState = null;
      this.evaluator = null;
    }

    if (definition.motionConfig.motionType === 'hinged') {
      this.motion = new HingedDoorMotion(
        definition.id,
        definition.motionConfig,
        worldPosition,
        scene,
      );
    } else {
      this.motion = new SlidingDoorMotion(
        definition.id,
        definition.motionConfig,
        worldPosition,
        scene,
      );
    }

    this.probe = new DoorObstructionProbe(scene, this.motion.meshes);
    this.updateColor();
    this.restAtStart();
  }

  // ----- public API ------------------------------------------------------

  get doorState(): Readonly<DoorState> {
    return this.state;
  }

  get isLocked(): boolean {
    return this.state.access === 'locked';
  }

  get isOpen(): boolean {
    return this.state.physical === 'open';
  }

  /** Subscribe to door lifecycle events. Returns unsubscribe fn. */
  onEvent(listener: DoorListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Why the door cannot be unlocked right now, or null when it can (already
   * unlocked, or the player meets the requirement). Changes nothing.
   */
  getDeniedReason(): string | null {
    if (this.state.access !== 'locked') return null;
    if (this.evaluator === null || this.lockDef === null || this.lockState === null) {
      return 'LOCKED';
    }
    const result = this.evaluator.evaluate(this.lockDef, this.lockState);
    return result.status === 'denied' ? result.userFacingReason : null;
  }

  /**
   * Attempt to interact with the door (called by DoorInteractionTarget.interact).
   * Returns the user-facing reason string when access is denied, null otherwise.
   */
  interact(): string | null {
    if (this.state.physical === 'opening' || this.state.physical === 'open') {
      this.startClose();
      return null;
    }

    if (
      this.state.access === 'locked' &&
      this.evaluator !== null &&
      this.lockDef !== null &&
      this.lockState !== null
    ) {
      const result = this.evaluator.evaluate(this.lockDef, this.lockState);
      if (result.status === 'denied') {
        return result.userFacingReason;
      }
      // Apply atomically.
      const applied = this.evaluator.applyPlan(result.consumptionPlan, this.lockState);
      if (!applied) {
        return 'ACCESS DENIED';
      }
      this.state.access = 'unlocked';
      this.emit({ kind: 'door-unlocked', doorId: this.id });
      this.updateColor();
    }

    if (this.state.physical === 'closed' || this.state.physical === 'blocked') {
      this.startOpen();
    }
    return null;
  }

  /**
   * Instantly snaps the door to the open state (used by save/restore and debugging).
   */
  forceOpen(): void {
    this.state.physical = 'open';
    this.state.openFraction = 1;
    this.motion.applyFraction(1);
  }

  /**
   * Instantly snaps the door to the closed state (used by save/restore and debugging).
   */
  forceClosed(): void {
    this.state.physical = 'closed';
    this.state.openFraction = 0;
    this.motion.applyFraction(0);
  }

  /**
   * Forces the door lock state to unlocked, updating LED visuals.
   */
  forceUnlock(): void {
    this.state.access = 'unlocked';
    if (this.lockState !== null) {
      this.lockState.value = 'unlocked';
    }
    this.updateColor();
  }

  /**
   * Forces the door lock state to locked, updating LED visuals. A door with
   * no lock stays open to all: a save from before the door existed does not
   * name it as unlocked, and must not shut the player in.
   */
  forceLock(): void {
    if (this.definition.lock === undefined) return;
    this.state.access = 'locked';
    if (this.lockState !== null) {
      this.lockState.value = 'locked';
    }
    this.updateColor();
  }

  /** Back to how the door starts a new game: closed, and locked if it has a lock. */
  resetToInitial(): void {
    if (this.lockDef !== null) {
      this.forceLock();
    } else {
      this.forceUnlock();
    }
    this.forceClosed();
    this.restAtStart();
  }

  /**
   * Moves the door by hand: its handle travels this many metres, positive to
   * open. A locked door does not give.
   */
  pull(metres: number): void {
    if (this.state.access === 'locked') return;
    if (this.state.physical !== 'open') {
      if (metres <= 0 && this.state.physical === 'closed') return;
      if (this.state.physical === 'closed') this.emit({ kind: 'door-opening', doorId: this.id });
      this.state.physical = 'open';
    }
    this.state.autoCloseCountdown = Number.NaN;
    this.held = true;
    this.swinging = true;
    this.coast.push(metres);
  }

  letGo(): void {
    this.held = false;
  }

  /**
   * Per-frame update. Call from the scene's onBeforeRender observer.
   * deltaSeconds: time since last frame, capped externally.
   */
  update(deltaSeconds: number): void {
    if (this.state.physical === 'opening') {
      const increment = (BASE_ANGULAR_SPEED * this.speed * deltaSeconds) / (Math.PI / 2);
      this.state.openFraction = Math.min(1, this.state.openFraction + increment);
      this.motion.applyFraction(this.state.openFraction);

      if (this.state.openFraction >= 1) {
        this.state.physical = 'open';
        const autoClose = this.definition.autoCloseSeconds ?? 0;
        if (autoClose > 0) {
          this.state.autoCloseCountdown = autoClose;
        }
        this.emit({ kind: 'door-opened', doorId: this.id });
      }
      return;
    }

    if (this.state.physical === 'closing') {
      const increment = (BASE_ANGULAR_SPEED * this.speed * deltaSeconds) / (Math.PI / 2);
      this.state.openFraction = Math.max(0, this.state.openFraction - increment);
      this.motion.applyFraction(this.state.openFraction);

      if (this.state.openFraction <= 0) {
        // Check obstruction before declaring closed.
        if (this.probe.isObstructed(this.state.openFraction)) {
          this.state.physical = 'blocked';
          this.emit({ kind: 'door-blocked', doorId: this.id });
        } else {
          this.state.physical = 'closed';
          this.emit({ kind: 'door-closed', doorId: this.id });
        }
      }
      return;
    }

    if (this.swinging && this.state.physical === 'open') this.swing(deltaSeconds);

    if (this.state.physical === 'open') {
      if (!Number.isNaN(this.state.autoCloseCountdown)) {
        this.state.autoCloseCountdown -= deltaSeconds;
        if (this.state.autoCloseCountdown <= 0) {
          this.state.autoCloseCountdown = Number.NaN;
          this.startClose();
        }
      }
    }

    if (this.state.physical === 'blocked') {
      // Retry opening every frame; once clear, switch back to closing.
      if (!this.probe.isObstructed(0)) {
        this.startClose();
      }
    }
  }

  dispose(): void {
    this.probe.dispose();
    this.motion.dispose();
    this.listeners.clear();
  }

  // ----- private ---------------------------------------------------------

  private restAtStart(): void {
    const start = this.definition.startsOpen ?? 0;
    if (start <= 0) return;
    this.state.physical = 'open';
    this.state.openFraction = start;
    this.motion.applyFraction(start);
  }

  /** Follows the hand, then coasts; a door left just ajar falls shut. */
  private swing(seconds: number): void {
    const moved = this.coast.step(seconds, this.held) / this.motion.handleTravel;
    const before = this.state.openFraction;
    this.state.openFraction = Math.max(0, Math.min(1, before + moved));
    this.motion.applyFraction(this.state.openFraction);
    if (this.held || Math.abs(moved) > 1e-5) return;
    this.swinging = false;
    if (this.state.openFraction < 0.06) this.startClose();
    else if (before < 1) this.emit({ kind: 'door-opened', doorId: this.id });
  }

  private startOpen(): void {
    this.stopSwing();
    this.state.physical = 'opening';
    this.state.autoCloseCountdown = Number.NaN;
    this.emit({ kind: 'door-opening', doorId: this.id });
  }

  private stopSwing(): void {
    this.swinging = false;
    this.held = false;
    this.coast.stop();
  }

  private startClose(): void {
    this.stopSwing();
    this.state.physical = 'closing';
    this.state.autoCloseCountdown = Number.NaN;
    this.emit({ kind: 'door-closing', doorId: this.id });
  }

  private updateColor(): void {
    if (
      'setColor' in this.motion &&
      typeof (this.motion as { setColor?: unknown }).setColor === 'function'
    ) {
      const setColor = (this.motion as { setColor: (c: Color3) => void }).setColor.bind(
        this.motion,
      );
      if (this.state.access === 'locked') {
        setColor(DOOR_COLOR_LOCKED);
      } else if (this.state.access === 'unlocked' && this.lockDef !== null) {
        // Briefly show unlocked colour; fades to normal on next updateColor.
        setColor(DOOR_COLOR_UNLOCKED);
      } else {
        setColor(DOOR_COLOR);
      }
    }

    for (const mesh of this.motion.meshes) {
      const updateFn = (mesh as unknown as Record<string, unknown>)?.['updateLockLed'];
      if (typeof updateFn === 'function') {
        (updateFn as (locked: boolean) => void)(this.state.access === 'locked');
      }
    }
  }

  private emit(event: DoorEvent): void {
    for (const listener of this.listeners) {
      try {
        listener(event);
      } catch {
        // Swallow.
      }
    }
  }
}
