import { CIRCUIT, CHAPTERS, COMMAND_TERMINAL, ENCOUNTER_ID, EVENTS } from './support/game';
import { expect, restore, test } from './support/fixtures';

/**
 * Saves, checkpoints and restarts. The late-game saves used across the suite
 * go through the same restore path tested here.
 */

interface Diagnostics {
  cameraCount: number;
  meshCount: number;
  beforeRenderObserverCount: number;
  promptElementCount: number;
}

test('an invalid save is refused and leaves the game untouched', async ({ game, revealSave }) => {
  const before = await game.flow();
  for (const broken of [
    null,
    {},
    { ...revealSave, player: undefined },
    { ...revealSave, saveVersion: 999 },
  ]) {
    const accepted = await game.page.evaluate(async (save) => {
      const bridge = window.__TLS_TEST__ as unknown as {
        restoreSaveSnapshot(s: unknown): Promise<boolean>;
      };
      try {
        return await bridge.restoreSaveSnapshot(save);
      } catch {
        return false;
      }
    }, broken);
    expect(accepted).toBe(false);
  }
  game.errors.length = 0; // refusals are logged; that is the point
  expect(await game.flow()).toEqual(before);
  expect(await game.revealComplete()).toBe(false);
  expect(await game.mode()).toBe('gameplay');
});

test('a save during the generator chapter resumes there', async ({ game }) => {
  await game.teleport(1.4, 0.2, 18, 0);
  await game.take('fg-pickup-generator-key', 'fg-generator-key');
  await game.teleport(46.5, 0.2, 5.2, 0);
  await game.use('fg-gen-ctrl-status-panel');
  await game.use('fg-gen-ctrl-fuel-valve');
  await expect.poll(async () => (await game.flow()).chapter).toBe('PowerRestoration');
  const save = await game.call('captureSaveSnapshot');

  await game.call('restartGame');
  expect((await game.flow()).chapter).toBe('Arrival');
  await restore(game, save);

  expect((await game.flow()).chapter).toBe('PowerRestoration');
  expect(await game.activeObjective()).toBe('obj-restore-power');
  expect(await game.items()).toContain('fg-generator-key');
  expect(await game.call('getGeneratorSnapshot')).toMatchObject({
    state: 'NotReady',
    fuelValve: 'Open',
    starterBattery: 'Disconnected',
  });
  // Still finishable from here.
  await game.use('fg-gen-ctrl-battery');
  await game.use('fg-gen-ctrl-estop');
  await game.use('fg-gen-ctrl-selector');
  await expect
    .poll(async () => (await game.call<{ state: string }>('getGeneratorSnapshot')).state)
    .toBe('ReadyToStart');
});

test('a save after the reveal resumes with every system as it was', async ({ revealed: game }) => {
  expect((await game.flow()).chapter).toBe('ThreatAftermath');
  expect(await game.activeObjective()).toBe('obj-survive-threat');
  expect(await game.revealComplete()).toBe(true);
  expect(await game.circuitOn(CIRCUIT.controlRoom)).toBe(true);
  expect(await game.circuitOn(CIRCUIT.rooftop)).toBe(true);
  expect(await game.call('getGeneratorSnapshot')).toMatchObject({ state: 'Running' });
  expect(
    (await game.call<{ decodedSignalIds: string[] }>('getReceiverSnapshot')).decodedSignalIds,
  ).toHaveLength(1);
  await expect.poll(() => game.receiverMode(), { timeout: 20_000 }).not.toBe('Booting');
  await game.use('fg-receiver');
  await expect.poll(() => game.receiverMode()).toBe('Decoded');
  await game.page.keyboard.press('Escape');
  // The threat sequence starts from its beginning, not half-way.
  await expect.poll(() => game.eventFireCount(EVENTS.aftermath), { timeout: 20_000 }).toBe(1);
});

test('a save after the encounter never brings the threat back', async ({ survived: game }) => {
  await game.teleport(-2, 0.2, 20, 0);
  await expect.poll(async () => (await game.position()).z).toBeGreaterThan(19);
  const clock = async () =>
    (await game.call<{ clockSeconds: number }>('getEventDirectorSnapshot')).clockSeconds;
  const start = await clock();
  await expect.poll(clock, { timeout: 30_000 }).toBeGreaterThan(start + 5);
  expect((await game.threat()).state).toBe('Inactive');
  for (const id of Object.values(EVENTS)) expect(await game.eventFireCount(id), id).toBe(1);
  expect((await game.threatRuntime()).completedEncounterIds).toEqual([ENCOUNTER_ID]);
  expect((await game.flow()).chapter).toBe('FinalDecision');
  expect((await game.endingAccess()).terminal.available).toBe(true);
});

test('a finished game restores as finished', async ({ survived: game }) => {
  await game.openTerminal();
  await game.chooseEnding('SILENCE');
  await game.finishEnding('SILENCE');
  const save = await game.call('captureSaveSnapshot');
  await game.call('restartGame');
  expect((await game.flow()).chosenEndingId).toBeNull();
  await restore(game, save);
  expect(await game.flow()).toMatchObject({
    chapter: 'PostCompletion',
    chosenEndingId: 'SILENCE',
    gameCompleted: true,
  });
  expect(await game.call('activateTarget', COMMAND_TERMINAL)).toBe(false);
});

test('a checkpoint returns the player without losing progress', async ({ game }) => {
  await game.call('teleportTo', 'fg-tp-courtyard');
  await expect.poll(async () => (await game.position()).x).toBeGreaterThan(5);
  expect(await game.call('captureCheckpointSnapshot', 'fg-cp-courtyard')).toBe(true);
  await game.teleport(-58, 0.1, 0);
  expect(await game.call('restoreCheckpointSnapshot', 'fg-cp-courtyard')).toBe(true);
  await expect.poll(async () => (await game.position()).x).toBeGreaterThan(-30);
  expect((await game.flow()).chapter).toBe('CompoundEntry');
  expect(await game.call('restoreCheckpointSnapshot', 'no-such-checkpoint')).toBe(false);
});

test('restarting after an ending resets everything, repeatedly', async ({
  survived: game,
  survivalSave,
}) => {
  const visited: Diagnostics[] = [];
  for (let round = 0; round < 2; round++) {
    if (round > 0) await restore(game, survivalSave);
    await game.openTerminal();
    await game.chooseEnding('SILENCE');
    await game.finishEnding('SILENCE');
    await game.page.locator('#btn-restart-game').click();

    await expect(game.page.locator('#post-ending-summary')).toBeHidden();
    await expect.poll(() => game.mode()).toBe('gameplay');
    expect(await game.flow()).toMatchObject({
      chapter: 'Arrival',
      chosenEndingId: null,
      gameCompleted: false,
    });
    expect(await game.activeObjective()).toBe('obj-reach-gate');
    expect(await game.facts()).toEqual([]);
    expect(await game.items()).toEqual([]);
    expect((await game.position()).x).toBeLessThan(-55);
    expect(await game.call('getGeneratorSnapshot')).toMatchObject({ state: 'Offline' });
    expect(await game.circuitOn(CIRCUIT.controlRoom)).toBe(false);
    expect(await game.receiverMode()).toBe('Offline');
    expect(await game.revealComplete()).toBe(false);
    expect((await game.threatRuntime()).completedEncounterIds).toEqual([]);
    expect((await game.endingAccess()).terminal.available).toBe(false);
    expect(await game.call('getDoorState', 'fg-door-generator')).toMatchObject({
      physical: 'closed',
      access: 'locked',
    });
    visited.push(await game.call<Diagnostics>('getDiagnostics'));
  }
  expect(visited[1]).toEqual(visited[0]);

  // And the restarted game is really playable, not just reset.
  await game.teleport(1.4, 0.2, 18, 0);
  await game.take('fg-pickup-generator-key', 'fg-generator-key');
  await game.startGenerator();
  await game.setCircuit('Control Room', true);
  await expect.poll(async () => (await game.flow()).chapter).toBe('SignalDiscovery');
  await game.decodeTransmission();
  expect((await game.flow()).chapter).toBe('SourceAnalysis');
  expect((await game.chapterHistory()).slice(-5)).toEqual(CHAPTERS.slice(0, 5));
});
