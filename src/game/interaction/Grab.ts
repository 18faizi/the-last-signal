import { Vector3 } from '@babylonjs/core/Maths/math.vector';

/** A part the player can take hold of and move by hand: a door, a drawer. */
export interface Grabbable {
  /** World direction its handle moves in when it opens further, unit length. */
  readonly direction: Vector3;
  /** Moves the handle this far along `direction`, in metres; negative closes. */
  pull(metres: number): void;
  /** Large things: whether a touch at this point is on the part one holds. */
  isHandle?(point: Vector3): boolean;
  /** Let go: it coasts to a stop, or shuts if nearly closed. */
  release(): void;
}

/** Metres of travel per unit of mouse movement. */
const REACH = 0.0021;
const right = new Vector3();
const up = new Vector3();

/**
 * How far a drag across the screen moves a handle. Sideways and up-down
 * travel follow the drag; travel toward the player follows a downward drag,
 * the way a drawer is pulled open.
 */
export function dragToTravel(
  direction: Vector3,
  view: Vector3,
  deltaX: number,
  deltaY: number,
): number {
  right.set(view.z, 0, -view.x);
  const flat = right.length();
  if (flat < 1e-4) return 0;
  right.scaleInPlace(1 / flat);
  Vector3.CrossToRef(view, right, up);
  const across = Vector3.Dot(direction, right);
  const toward = -Vector3.Dot(direction, view);
  const lift = Vector3.Dot(direction, up);
  return (deltaX * across + deltaY * (toward - lift)) * REACH;
}

/** Travel that carries on after letting go, and slows down. */
export class Coast {
  private speed = 0;
  private pending = 0;

  push(metres: number): void {
    this.pending += metres;
  }

  /** Distance to move this frame. */
  step(seconds: number, held: boolean): number {
    if (seconds <= 0) return 0;
    if (held) {
      const moved = this.pending;
      this.pending = 0;
      this.speed += (moved / seconds - this.speed) * Math.min(1, seconds * 18);
      return moved;
    }
    this.pending = 0;
    this.speed *= Math.exp(-seconds * 5);
    if (Math.abs(this.speed) < 0.02) this.speed = 0;
    return Math.max(-2.5, Math.min(2.5, this.speed)) * seconds;
  }

  stop(): void {
    this.speed = 0;
    this.pending = 0;
  }
}
