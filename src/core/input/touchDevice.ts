/**
 * Phones and tablets. They have no mouse to capture, and less memory than the
 * full art needs. An iPad claims to be a Mac, but no Mac has a touch screen.
 */
export function isHandheld(userAgent: string, maxTouchPoints: number): boolean {
  return (
    /iphone|ipad|ipod|android/i.test(userAgent) ||
    (/macintosh/i.test(userAgent) && maxTouchPoints > 1)
  );
}

/** Whether this device is played by touch. */
export function usesTouch(): boolean {
  const device = globalThis.navigator as Navigator | undefined;
  return isHandheld(device?.userAgent ?? '', device?.maxTouchPoints ?? 0);
}

/** Removes keyboard hints such as "[ESC]" or "(Esc)" from a label. */
export function withoutKeyHint(label: string): string {
  return label
    .replace(/\s*[[(](?:j \/ esc|esc|[cefhqr]|tab|space|enter|[1-3])[\])]\s*/gi, ' ')
    .trim();
}

/** A label as it should read on this device. */
export function controlLabel(label: string): string {
  return usesTouch() ? withoutKeyHint(label) : label;
}
