import type { Rect } from '../art/Terrain';

/**
 * Whether nothing stands between two points on the ground. Buildings that
 * contain the second point do not count: somebody on a roof is in plain view.
 */
export function inPlainView(
  [ax, az]: readonly [number, number],
  [bx, bz]: readonly [number, number],
  buildings: readonly Rect[],
  /** Room kept from every corner, so that no half of a figure shows. */
  margin = 0.8,
): boolean {
  const [dx, dz] = [bx - ax, bz - az];
  return buildings.every(([x0, z0, x1, z1]) => {
    if (bx > x0 && bx < x1 && bz > z0 && bz < z1) return true;
    // The stretch of the line, 0 to 1, that lies within both pairs of walls.
    let [from, to] = [0, 1];
    for (const [start, along, low, high] of [
      [ax, dx, x0 - margin, x1 + margin],
      [az, dz, z0 - margin, z1 + margin],
    ] as const) {
      if (Math.abs(along) < 1e-6) {
        if (start < low || start > high) return true;
        continue;
      }
      const [p, q] = [(low - start) / along, (high - start) / along];
      from = Math.max(from, Math.min(p, q));
      to = Math.min(to, Math.max(p, q));
    }
    return from > to;
  });
}
