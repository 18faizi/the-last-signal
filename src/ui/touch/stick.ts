/** How far, in pixels, the thumb travels from the centre to full speed. */
export const STICK_RADIUS = 52;
const DEAD_ZONE = 0.14;

/** Turns a thumb offset (screen pixels, y down) into walking axes. */
export function stickAxes(dx: number, dy: number): { x: number; z: number } {
  const length = Math.hypot(dx, dy);
  const amount = Math.min(1, length / STICK_RADIUS);
  if (amount < DEAD_ZONE) return { x: 0, z: 0 };
  const scaled = (amount - DEAD_ZONE) / (1 - DEAD_ZONE);
  return { x: (dx / length) * scaled, z: (-dy / length) * scaled };
}
