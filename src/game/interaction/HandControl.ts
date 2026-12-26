import type { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Grabbable } from './Grab';

export interface HandControlOptions {
  /** World direction the hand moves in to turn the control up, unit length. */
  readonly direction: Vector3;
  /** Hand movement from the first position to the last, in metres. */
  readonly travel: number;
  /** Number of positions it can be set to. */
  readonly positions?: number;
  /** Stays where it is left between positions, like a wheel; others spring back. */
  readonly stays?: boolean;
  /** The position it is set to now, from 0. */
  readonly read: () => number;
  readonly write: (position: number) => void;
}

/** How near a position, as a share of one step, a control must come to set. */
const CATCH = 0.12;

/**
 * A lever, wheel or switch worked by hand. It follows the hand freely and
 * only sets once moved all the way to a position.
 */
export class HandControl implements Grabbable {
  private at: number;
  private seen: number;
  private inHand = false;

  constructor(private readonly options: HandControlOptions) {
    this.seen = options.read();
    this.at = this.seen;
  }

  get direction(): Vector3 {
    return this.options.direction;
  }

  /** Where it stands, from 0 at the first position to 1 at the last. */
  get fraction(): number {
    this.follow();
    return this.at / this.last;
  }

  pull(metres: number): void {
    this.follow();
    this.inHand = true;
    this.at = Math.max(
      0,
      Math.min(this.last, this.at + (metres / this.options.travel) * this.last),
    );
    const nearest = Math.round(this.at);
    if (nearest !== this.seen && Math.abs(this.at - nearest) <= CATCH) {
      this.options.write(nearest);
      this.seen = this.options.read();
    }
  }

  release(): void {
    this.inHand = false;
    if (this.options.stays !== true) this.at = this.seen;
  }

  private get last(): number {
    return (this.options.positions ?? 2) - 1;
  }

  /** Something else set it: the use key, an emergency, a loaded save. */
  private follow(): void {
    const now = this.options.read();
    if (now === this.seen) return;
    this.seen = now;
    if (!this.inHand) this.at = now;
  }
}
