import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Scene } from '@babylonjs/core/scene';
import { Coast, type Grabbable } from './Grab';
import {
  AVAILABLE,
  type InteractionAvailability,
  type InteractionPromptSpec,
  type InteractionResult,
  type InteractionTarget,
} from './InteractionTarget';

export type DrawerSound = 'open' | 'shut';

export interface DrawerOptions {
  readonly id: string;
  readonly label: string;
  /** Invisible box over the drawer's front that the player aims at. */
  readonly front: AbstractMesh;
  /** World direction it slides open. */
  readonly direction: Vector3;
  /** Metres it slides out. */
  readonly travel: number;
}

/** A drawer pulled by hand, or opened and shut with the use key. */
export class DrawerTarget implements InteractionTarget {
  readonly kind = 'immediate' as const;
  readonly maxDistance = 2;
  readonly id: string;
  readonly meshes: readonly AbstractMesh[];
  readonly grab: Grabbable;
  onSound: ((sound: DrawerSound, at: Vector3) => void) | null = null;
  private readonly coast = new Coast();
  private readonly closedAt: Vector3;
  private readonly followers: Array<{ node: TransformNode; closed: Vector3 }> = [];
  private readonly stopUpdates: () => void;
  private distance = 0;
  private goal: number | null = null;
  private held = false;

  constructor(
    scene: Scene,
    private readonly options: DrawerOptions,
  ) {
    this.id = options.id;
    this.meshes = [options.front];
    this.closedAt = options.front.position.clone();
    this.grab = {
      direction: options.direction,
      pull: (metres) => {
        if (!this.held && this.distance < 0.01 && metres > 0) this.sound('open');
        this.held = true;
        this.goal = null;
        this.coast.push(metres);
      },
      release: () => {
        this.held = false;
      },
    };
    const observer = scene.onBeforeRenderObservable.add(() => {
      this.update(Math.min(0.05, scene.getEngine().getDeltaTime() / 1000));
    });
    this.stopUpdates = () => observer.remove();
  }

  /** 0 shut, 1 fully out. */
  get fraction(): number {
    return this.distance / this.options.travel;
  }

  /** Something that slides with the drawer, given where it is now. */
  carry(node: TransformNode): void {
    this.followers.push({
      node,
      closed: node.position.subtract(this.options.direction.scale(this.distance)),
    });
    this.place();
  }

  getPrompt(): InteractionPromptSpec {
    return { verb: this.isOut() ? 'CLOSE' : 'OPEN', label: this.options.label };
  }

  getAvailability(): InteractionAvailability {
    return AVAILABLE;
  }

  interact(): InteractionResult {
    const opening = !this.isOut();
    this.goal = opening ? this.options.travel : 0;
    this.coast.stop();
    if (opening) this.sound('open');
    return { status: 'completed' };
  }

  dispose(): void {
    this.stopUpdates();
  }

  private sound(sound: DrawerSound): void {
    this.onSound?.(sound, this.options.front.getAbsolutePosition());
  }

  private isOut(): boolean {
    return (this.goal ?? this.distance) > this.options.travel * 0.3;
  }

  private update(seconds: number): void {
    const before = this.distance;
    if (this.goal === null) {
      this.distance += this.coast.step(seconds, this.held);
      if (!this.held && this.distance > 0 && this.distance < 0.025) this.goal = 0;
    } else {
      const step = Math.min(1, seconds * 9);
      this.distance += (this.goal - this.distance) * step;
      if (Math.abs(this.goal - this.distance) < 0.002) {
        this.distance = this.goal;
        this.goal = null;
      }
    }
    this.distance = Math.max(0, Math.min(this.options.travel, this.distance));
    if (this.distance === before) return;
    if (this.distance === 0) {
      this.coast.stop();
      this.sound('shut');
    }
    this.place();
  }

  private place(): void {
    const { front, direction } = this.options;
    direction.scaleAndAddToRef(this.distance, front.position.copyFrom(this.closedAt));
    for (const { node, closed } of this.followers) {
      direction.scaleAndAddToRef(this.distance, node.position.copyFrom(closed));
    }
  }
}
