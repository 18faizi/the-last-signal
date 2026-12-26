import { devices, type CDPSession, type Locator, type Page } from '@playwright/test';
import { expect, test } from './support/fixtures';

const { userAgent, isMobile, hasTouch } = devices['iPhone 15 landscape'];
test.use({
  userAgent,
  deviceScaleFactor: 1, // drawn in software here, and 3 is far too slow
  isMobile,
  hasTouch,
  // What Safari leaves of an iPhone's screen with its bars showing.
  viewport: { width: 734, height: 300 },
});

type Finger = readonly [id: number, x: number, y: number];

/** Several fingers at once, which Playwright's own touchscreen cannot do. */
class Fingers {
  private constructor(private readonly session: CDPSession) {}
  static async on(page: Page): Promise<Fingers> {
    return new Fingers(await page.context().newCDPSession(page));
  }
  private send(type: 'touchStart' | 'touchMove' | 'touchEnd', fingers: readonly Finger[]) {
    return this.session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: fingers.map(([id, x, y]) => ({ id, x, y })),
    });
  }
  down(...fingers: Finger[]) {
    return this.send('touchStart', fingers);
  }
  move(...fingers: Finger[]) {
    return this.send('touchMove', fingers);
  }
  up() {
    return this.send('touchEnd', []);
  }
}

async function box(locator: Locator) {
  const bounds = await locator.boundingBox();
  if (bounds === null) throw new Error(`Not on screen: ${locator.toString()}`);
  return bounds;
}

const STICK = { x: 90, y: 220 };

test('one thumb walks while the other looks, with no mouse capture', async ({ game }) => {
  await game.call('setPointerLockBypass', false); // as on a real phone
  await expect(game.page.locator('#pointer-lock-prompt')).toHaveCount(0);
  const fingers = await Fingers.on(game.page);
  const start = await game.position();

  await fingers.down([1, STICK.x, STICK.y]);
  await fingers.move([1, STICK.x, STICK.y - 60]);
  await expect.poll(async () => (await game.position()).z).toBeGreaterThan(start.z + 1);
  expect((await game.position()).yaw).toBeCloseTo(start.yaw, 2);

  await fingers.down([1, STICK.x, STICK.y - 60], [2, 400, 120]);
  for (let x = 410; x <= 480; x += 10) {
    await fingers.move([1, STICK.x, STICK.y - 60], [2, x, 120]);
  }
  await expect.poll(async () => (await game.position()).yaw).toBeGreaterThan(start.yaw + 0.25);

  await fingers.up();
  const speed = async () =>
    (await game.call<{ horizontalSpeed: number }>('getPlayerState')).horizontalSpeed;
  await expect.poll(speed).toBeLessThan(0.05);
});

test('crouch stays on until it is tapped again', async ({ game }) => {
  const crouched = async () => (await game.call<{ crouched: boolean }>('getPlayerState')).crouched;
  const button = game.page.getByRole('button', { name: 'Crouch' });
  await button.tap();
  await expect.poll(crouched).toBe(true);
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await button.tap();
  await expect.poll(crouched).toBe(false);
});

test('the bag, notes and objectives open and close by touch', async ({ game }) => {
  const { page } = game;
  await page.getByRole('button', { name: 'Inventory' }).tap();
  await expect(page.locator('#inventory-viewer')).toBeVisible();
  await expect(page.locator('.touch-stick')).toBeHidden();
  await page.locator('.inv-viewer-close').tap();
  await expect(page.locator('.touch-stick')).toBeVisible();

  await page.getByRole('button', { name: 'Field notes' }).tap();
  await expect(page.locator('#field-notes-modal')).toBeVisible();
  await page.locator('#field-notes-modal').getByRole('button', { name: 'CLOSE' }).tap();
  await expect(page.locator('#field-notes-modal')).toBeHidden();
  await expect(page.locator('.touch-stick')).toBeVisible();
});

test('the prompt itself can be tapped, and the power panel fits the screen', async ({ game }) => {
  const { page } = game;
  await game.teleport(-7.6, 0.3, 18, -Math.PI / 2);
  const prompt = page.locator('#interaction-prompt');
  await expect(prompt).toHaveText('OPEN DISTRIBUTION PANEL');
  await prompt.tap();

  const panel = page.locator('#distribution-panel-viewer .power-panel');
  await expect(panel).toBeVisible();
  const { y, height } = await box(panel);
  expect(y).toBeGreaterThanOrEqual(0);
  expect(y + height).toBeLessThanOrEqual(300);
  await panel.getByRole('button', { name: 'CLOSE' }).tap();
  await expect(panel).toBeHidden();
});

test('holding USE runs the starter, and an inspected key can be taken', async ({ game }) => {
  const { page } = game;
  for (const control of ['status-panel', 'fuel-valve', 'battery', 'estop', 'selector']) {
    await game.use(`fg-gen-ctrl-${control}`);
  }
  const state = async () => (await game.call<{ state: string }>('getGeneratorSnapshot')).state;
  await expect.poll(state).toBe('ReadyToStart');
  // Stand where the starter is in view and look at it.
  await game.teleport(49, 0.2, 4.4, 0);
  const prompt = page.locator('#interaction-prompt');
  await expect(prompt).toContainText('HOLD TO START GENERATOR');
  const use = await box(page.getByRole('button', { name: 'Use', exact: true }));
  const fingers = await Fingers.on(page);
  await fingers.down([1, use.x + use.width / 2, use.y + use.height / 2]);
  await expect.poll(state, { timeout: 20_000 }).not.toBe('ReadyToStart');
  await fingers.up();

  await game.use('fg-pickup-compound-gate-key');
  if ((await game.mode()) !== 'gameplay') await page.getByText('TAKE ITEM').tap();
  await expect.poll(() => game.items()).toContain('fg-compound-gate-key');
});

test('the receiver and the antenna cabinet work without a keyboard', async ({ revealed }) => {
  const { page } = revealed;
  await expect.poll(() => revealed.receiverMode()).not.toMatch(/Offline|Booting/);
  await revealed.use('fg-receiver');
  const receiver = page.locator('#receiver-panel-viewer');
  const frequency = receiver.locator('[data-row="frequency"] .receiver-control-value');
  const before = await frequency.textContent();
  await receiver.getByRole('button', { name: 'Increase FREQUENCY' }).tap();
  await expect(frequency).not.toHaveText(before ?? '');
  await receiver.getByRole('button', { name: 'CLOSE' }).tap();
  await expect.poll(() => revealed.mode()).toBe('gameplay');

  await revealed.use('fg-antenna-cabinet');
  const cabinet = page.locator('#antenna-panel-viewer');
  const array = cabinet.locator('[data-row="array"] .antenna-control-value');
  const first = await array.textContent();
  await cabinet.getByRole('button', { name: 'Increase ARRAY' }).tap();
  await expect(array).not.toHaveText(first ?? '');
  const azimuth = cabinet.locator('[data-row="azimuth"] .antenna-control-value');
  const angle = await azimuth.textContent();
  await cabinet.getByRole('button', { name: 'Increase AZIMUTH' }).tap();
  await expect(azimuth).not.toHaveText(angle ?? '');
  await expect(cabinet.getByRole('button', { name: 'TAKE SAMPLE' })).toBeVisible();
  await cabinet.getByRole('button', { name: 'CLOSE' }).tap();
  await expect.poll(() => revealed.mode()).toBe('gameplay');
});

test('the ending can be chosen and seen through by touch', async ({ survived }) => {
  const { page } = survived;
  await survived.use('fg-command-terminal');
  const terminal = page.locator('#final-decision-terminal');
  await expect(terminal).toBeVisible();
  await page.getByRole('button', { name: 'Go back' }).tap();
  await expect(terminal).toBeHidden();

  await survived.use('fg-command-terminal');
  await page.locator('#decision-card-silence').tap();
  await page.locator('#btn-confirm-pathway').tap();
  await page.getByText('SKIP TO DEBRIEFING').tap();
  await page.locator('#btn-continue-exploring').tap();
  await expect.poll(() => survived.mode()).toBe('gameplay');
  await expect(page.locator('.touch-stick')).toBeVisible();
});

test('a hiding place can be left by touch', async ({ revealed }) => {
  test.setTimeout(180_000);
  await revealed.reachEncounter();
  await revealed.teleport(-8.4, 0.2, 22.5, Math.PI / 2);
  expect(await revealed.call('enterHidingSpot', 'fg-hide-locker-stairwell')).toBe(true);
  await expect.poll(() => revealed.mode()).toBe('hiding');
  await revealed.page.getByRole('button', { name: 'Leave hiding place' }).tap();
  await expect.poll(() => revealed.mode()).toBe('gameplay');
});
