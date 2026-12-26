/** A finger that travels further than this, in pixels, is not tapping. */
const TAP_SLOP = 14;
/** Browsers send their own click up to this long after the finger lifts. */
const NATIVE_CLICK_MS = 700;
/** These act on the press itself, or need the browser's own click. */
const NOT_TAPPED = 'canvas, #touch-controls, #interaction-prompt, input, select, textarea';

/**
 * Turns every tap into a click as the finger lifts.
 *
 * Browsers send no click at all while another finger is on the screen, and a
 * thumb usually still rests on the stick when a page opens: its close button
 * would be dead. The browser's own click, when it does come, is dropped.
 */
export function installDirectTaps(): () => void {
  const taps = new Map<number, { target: HTMLElement; x: number; y: number }>();
  let lastTap = -Infinity;

  const down = (event: PointerEvent): void => {
    const { target } = event;
    if (event.pointerType !== 'touch' || !(target instanceof HTMLElement)) return;
    if (target.closest(NOT_TAPPED) !== null) return;
    taps.set(event.pointerId, { target, x: event.clientX, y: event.clientY });
  };
  const up = (event: PointerEvent): void => {
    const tap = taps.get(event.pointerId);
    taps.delete(event.pointerId);
    if (tap === undefined || !tap.target.isConnected) return;
    if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > TAP_SLOP) return;
    lastTap = performance.now();
    tap.target.click();
  };
  const cancel = (event: PointerEvent): void => {
    taps.delete(event.pointerId);
  };
  const click = (event: MouseEvent): void => {
    if (!event.isTrusted || performance.now() - lastTap > NATIVE_CLICK_MS) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  window.addEventListener('pointerdown', down, true);
  window.addEventListener('pointerup', up, true);
  window.addEventListener('pointercancel', cancel, true);
  window.addEventListener('click', click, true);
  return () => {
    window.removeEventListener('pointerdown', down, true);
    window.removeEventListener('pointerup', up, true);
    window.removeEventListener('pointercancel', cancel, true);
    window.removeEventListener('click', click, true);
  };
}
