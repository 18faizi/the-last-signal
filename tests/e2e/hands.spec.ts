import { expect, test } from './support/fixtures';
import type { Game } from './support/game';

const DOOR = 'fg-door-booth';
const openness = async (game: Game) =>
  (await game.call<{ openFraction: number }>('getDoorState', DOOR)).openFraction;
const held = async (game: Game) =>
  (await game.call<{ grabbedId: string | null }>('getInteractionState')).grabbedId;

/** Presses the mouse button and drags, a little at a time as a hand does. */
async function drag(game: Game, dx: number, dy: number): Promise<void> {
  const { mouse } = game.page;
  const { x, y } = game.pointer;
  await mouse.down();
  await expect.poll(() => held(game)).not.toBeNull();
  await mouse.move(x + dx, y + dy, { steps: 8 });
  await game.page.waitForTimeout(200);
  await mouse.up();
  await expect.poll(() => held(game)).toBeNull();
}

test('the booth door stands open and swings by hand', async ({ game }) => {
  expect(await openness(game)).toBeCloseTo(0.86, 1);
  await game.teleport(-18.7, 0.2, 5.9, Math.PI);
  await game.lookAt(-19.15, 1.2, 4.5);
  await expect(game.page.locator('#interaction-prompt')).toHaveText(/GATE BOOTH/);
  const before = await game.position();
  await drag(game, 0, 170);
  await expect.poll(() => openness(game)).toBeLessThan(0.7);
  expect(await openness(game)).toBeGreaterThan(0.05);
  // The mouse moved the door, not the view.
  expect((await game.position()).yaw).toBeCloseTo(before.yaw, 1);
});

test('a desk drawer slides by hand and with the use key', async ({ game }) => {
  await game.teleport(-15.2, 0.2, 9.35, Math.PI);
  await game.lookAt(-15.2, 0.74, 8.45);
  const prompt = game.page.locator('#interaction-prompt');
  await expect(prompt).toHaveText(/OPEN DRAWER/);
  await drag(game, 0, 160);
  await expect(prompt).toHaveText(/CLOSE DRAWER/);
  await game.page.keyboard.press('KeyE');
  await expect(prompt).toHaveText(/OPEN DRAWER/);
});

test('the generator is made ready by hand, and its breaker thrown', async ({ game }) => {
  interface Generator {
    state: string;
    fuelValve: string;
    starterBattery: string;
    emergencyStop: string;
    selector: string;
    mainBreaker: string;
  }
  const generator = () => game.call<Generator>('getGeneratorSnapshot');
  const face = async (x: number) => {
    await game.teleport(x, 0.2, 4.4, 0);
    await game.lookAt(x, 1.6, 5.75);
  };
  await game.use('fg-gen-ctrl-status-panel');

  await face(45);
  await drag(game, -300, 0);
  expect((await generator()).fuelValve).toBe('Closed');
  await face(45); // the wheel stays part-turned; a second pull opens it
  await drag(game, -330, 0);
  expect((await generator()).fuelValve).toBe('Open');

  await face(46);
  await drag(game, -60, 0); // not far enough: it springs back
  expect((await generator()).starterBattery).toBe('Disconnected');
  await face(46);
  await drag(game, -200, 0);
  expect((await generator()).starterBattery).toBe('Connected');

  await face(47);
  await drag(game, 0, 110);
  expect((await generator()).emergencyStop).toBe('Released');
  await face(48);
  await drag(game, 86, 0);
  expect(await generator()).toMatchObject({ selector: 'Manual', state: 'ReadyToStart' });

  await game.use('fg-gen-ctrl-starter');
  await expect.poll(async () => (await generator()).state, { timeout: 60_000 }).toBe('Running');
  await game.teleport(50, 0.2, 4.4, 0);
  await game.lookAt(50, 1.6, 5.75, 380);
  await drag(game, 0, -280);
  expect((await generator()).mainBreaker).toBe('Closed');
});
