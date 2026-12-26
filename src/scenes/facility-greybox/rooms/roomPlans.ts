import type { FacilityGeometryHelper } from '../FacilityGeometryHelper';
import control from './control.json';
import generator from './generator.json';
import office from './office.json';
import staff from './staff.json';
import upper from './upper.json';

/**
 * What the game needs to know about each finished room, written by the script
 * that modelled it (`art/rooms`): furniture to collide with and its lamps.
 */
export interface RoomPlan {
  readonly solids: ReadonlyArray<{
    readonly name: string;
    readonly min: readonly number[];
    readonly max: readonly number[];
  }>;
  /** x, y, z, yaw, and whether the tube still works. */
  readonly strips: readonly (readonly number[])[];
  /** x, y, z, yaw, and whether it is a red one. */
  readonly bulkheads: readonly (readonly number[])[];
}

export const ROOM_PLANS = { control, upper, generator, staff, office } as const satisfies Record<
  string,
  RoomPlan
>;

/** Colliders for a room's furniture. */
export function buildRoomSolids(
  geo: FacilityGeometryHelper,
  room: keyof typeof ROOM_PLANS,
): void {
  const plan: RoomPlan = ROOM_PLANS[room];
  plan.solids.forEach(({ name, min, max }, i) => {
    const [x0 = 0, y0 = 0, z0 = 0] = min;
    const [x1 = 0, y1 = 0, z1 = 0] = max;
    geo.equipmentSolid(`room-${room}-${i}-${name}`, {
      cx: (x0 + x1) / 2,
      cy: (y0 + y1) / 2,
      cz: (z0 + z1) / 2,
      w: x1 - x0,
      h: y1 - y0,
      d: z1 - z0,
    });
  });
}
