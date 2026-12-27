import type { Page } from '@playwright/test';

/**
 * Takes away what Safari on an iPhone does not have. The tests run in a
 * desktop browser made to look like a phone, which still has all of it.
 */
export async function withoutDesktopFeatures(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const drop = (from: object, ...names: string[]): void => {
      for (const name of names) Reflect.deleteProperty(from, name);
    };
    drop(Document.prototype, 'pointerLockElement', 'exitPointerLock');
    drop(Document.prototype, 'exitFullscreen', 'fullscreenElement', 'fullscreenEnabled');
    drop(Element.prototype, 'requestPointerLock', 'requestFullscreen');
    drop(Navigator.prototype, 'vibrate', 'deviceMemory', 'keyboard', 'getBattery', 'connection');
    drop(window, 'requestIdleCallback', 'cancelIdleCallback');
  });
}
