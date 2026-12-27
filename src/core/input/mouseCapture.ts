/**
 * Whether the browser holds the mouse for the game. iPhones have no mouse to
 * hold: there `pointerLockElement` is not null but missing altogether, and so
 * is `exitPointerLock`.
 */
export function mouseCaptured(): boolean {
  return (document.pointerLockElement ?? null) !== null;
}

/** Gives the mouse back, for a page, a panel or a menu to be used with it. */
export function releaseMouse(): void {
  if (mouseCaptured()) document.exitPointerLock();
}
