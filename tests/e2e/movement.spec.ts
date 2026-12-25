import { expect, test, type Page } from '@playwright/test';

/**
 * Milestone 0.2 movement smoke tests.
 *
 * Drives the first-person controller through the development test bridge
 * (`window.__TLS_TEST__`, dev-only — see docs/development/testing.md).
 * Headless Chromium does not reliably grant pointer lock, so after a real
 * click on the canvas the test enables the bridge's pointer-lock bypass if
 * lock was not acquired; every assertion beyond that point exercises the
 * same movement path a locked player uses.
 */

interface BridgePlayerState {
  position: { x: number; y: number; z: number };
  horizontalSpeed: number;
  verticalVelocity: number;
  grounded: boolean;
  mode: string;
  crouched: boolean;
  pointerLocked: boolean;
  yaw: number;
  pitch: number;
}

async function getPlayerState(page: Page): Promise<BridgePlayerState> {
  const state = await page.evaluate(() => window.__TLS_TEST__?.getPlayerState());
  expect(state, 'test bridge must be installed in development').toBeDefined();
  return state as BridgePlayerState;
}

async function bootIntoMovementScene(
  page: Page,
  errors: { console: string[]; page: string[] },
): Promise<void> {
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.console.push(message.text());
    }
  });
  page.on('pageerror', (error) => {
    errors.page.push(error.message);
  });

  await page.goto('/');
  await expect(page.locator('#loading-root')).toBeHidden({ timeout: 30_000 });
  await expect(page.locator('#fatal-error-root')).toBeHidden();

  // Pointer-lock prompt is visible before any interaction.
  await expect(page.locator('#pointer-lock-prompt')).toBeVisible();
  await expect(page.locator('#pointer-lock-prompt')).toContainText('Click to enter');

  // A real user gesture on the canvas requests pointer lock. Click near the
  // corner: the centered prompt element would otherwise intercept the click
  // (clicking the prompt works too, but the milestone requires a canvas click).
  await page.locator('#game-canvas').click({ position: { x: 40, y: 40 } });
  await page.waitForTimeout(300);
  const locked = (await getPlayerState(page)).pointerLocked;
  if (!locked) {
    // Headless environment denied the lock; fall back to the dev bypass.
    await page.evaluate(() => window.__TLS_TEST__?.setPointerLockBypass(true));
  }
}

test('player can walk, stop, jump and crouch through the movement course', async ({ page }) => {
  const errors = { console: [] as string[], page: [] as string[] };
  await bootIntoMovementScene(page, errors);

  const start = await getPlayerState(page);
  expect(start.grounded).toBe(true);
  expect(start.mode).toBe('idle');

  // Each step waits for its outcome rather than a fixed time: the game clock
  // runs slower than real time when software rendering is under load.
  const settle = { timeout: 10_000, intervals: [50] };

  // Walk forward. The spawn faces +X (yaw=π/2), so use horizontal distance to
  // avoid axis coupling.
  await page.keyboard.down('KeyW');
  await expect
    .poll(async () => {
      const { position } = await getPlayerState(page);
      return Math.hypot(position.x - start.position.x, position.z - start.position.z);
    }, settle)
    .toBeGreaterThan(1);
  const walking = await getPlayerState(page);
  expect(walking.mode).toBe('walking');
  expect(walking.horizontalSpeed).toBeGreaterThan(1);

  // Releasing input decelerates to a stop.
  await page.keyboard.up('KeyW');
  await expect.poll(async () => (await getPlayerState(page)).mode, settle).toBe('idle');
  await expect
    .poll(async () => (await getPlayerState(page)).horizontalSpeed, settle)
    .toBeLessThan(0.05);

  // Jump: airborne, then back on the ground. The jump is shorter than one
  // round trip to the page can be under load, so the page watches every frame
  // itself, from before the key is pressed.
  const leftTheGround = page.waitForFunction(
    () => {
      const state = window.__TLS_TEST__?.getPlayerState();
      return state?.grounded === false && state.mode === 'airborne';
    },
    undefined,
    { polling: 'raf', timeout: 10_000 },
  );
  await page.keyboard.press('Space');
  await leftTheGround;
  await expect.poll(async () => (await getPlayerState(page)).grounded, settle).toBe(true);

  // Crouch: mode and stance flags change while held, and revert on release.
  await page.keyboard.down('KeyC');
  await expect
    .poll(async () => {
      const { crouched, mode } = await getPlayerState(page);
      return { crouched, mode };
    }, settle)
    .toEqual({ crouched: true, mode: 'crouching' });
  await page.keyboard.up('KeyC');
  await expect.poll(async () => (await getPlayerState(page)).crouched, settle).toBe(false);

  // Sprint: hold shift + forward and verify the sprint mode engages.
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  await expect
    .poll(async () => (await getPlayerState(page)).horizontalSpeed, settle)
    .toBeGreaterThan(4);
  expect((await getPlayerState(page)).mode).toBe('sprinting');
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');

  expect(errors.page, `Unexpected page errors:\n${errors.page.join('\n')}`).toEqual([]);
  expect(errors.console, `Unexpected console errors:\n${errors.console.join('\n')}`).toEqual([]);
});

test('debug overlay exposes controller state fields', async ({ page }) => {
  const errors = { console: [] as string[], page: [] as string[] };
  await bootIntoMovementScene(page, errors);

  await page.keyboard.press('Backquote');
  const overlay = page.locator('#debug-overlay-root');
  await expect(overlay).toBeVisible();
  await expect(overlay).toContainText('Player pos');
  await expect(overlay).toContainText('Mode');
  await expect(overlay).toContainText('Grounded');
  await expect(overlay).toContainText('Crouch');
  await expect(overlay).toContainText('Pointer lock');
  await expect(overlay).toContainText('Yaw/Pitch');
  await page.keyboard.press('Backquote');
  await expect(overlay).toBeHidden();

  expect(errors.page).toEqual([]);
  expect(errors.console).toEqual([]);
});
