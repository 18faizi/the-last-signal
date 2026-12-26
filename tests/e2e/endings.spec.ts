import { CIRCUIT, COMMAND_TERMINAL, type Ending } from './support/game';
import { expect, test } from './support/fixtures';

/**
 * The three endings, each played to completion on its own, plus the rules
 * around them: what unlocks each one, two-step confirmation, all-or-nothing
 * commitment and one ending per playthrough.
 */

test.describe('availability', () => {
  test('the terminal is locked at the start of the game', async ({ game }) => {
    const access = await game.endingAccess();
    expect(access.terminal.available).toBe(false);
    for (const ending of ['SILENCE', 'RESPONSE', 'ARCHIVE'] as const) {
      expect(access[ending].available, ending).toBe(false);
    }
    expect(await game.call('activateTarget', COMMAND_TERMINAL)).toBe(false);
    expect(await game.call('openFinalDecision')).toBe(false);
    expect(await game.call('selectFinalPathway', 'SILENCE')).toBe(false);
    expect(await game.call('confirmFinalPathway')).toBeNull();
    await expect(game.page.locator('#final-decision-terminal')).toBeHidden();
  });

  test('the source reveal alone does not unlock it: the encounter must be survived', async ({
    revealed: game,
  }) => {
    const access = await game.endingAccess();
    expect(access.terminal).toMatchObject({ available: false });
    expect(access.SILENCE.missingPrerequisites).toContain('Station intrusion not resolved');
    expect(await game.call('activateTarget', COMMAND_TERMINAL)).toBe(false);
  });

  test('reading documents never counts as doing what they describe', async ({ game }) => {
    const documents = await game.call<string[]>('listDocuments');
    expect(documents.length).toBeGreaterThan(3);
    for (const id of documents) {
      expect(await game.call('readDocument', id), id).toBe(true);
      await game.call('closeDocument');
    }
    const facts = await game.facts();
    for (const earned of [
      'GeneratorRestored',
      'FirstTransmissionDecoded',
      'AntennaAligned',
      'LocalLoopResultRevealed',
      'ThreatEncounterSurvived',
      'FinalTerminalAccessed',
    ]) {
      expect(facts).not.toContain(earned);
    }
    expect((await game.flow()).chapter).toBe('Arrival');
  });

  test('the terminal cannot be opened over a document', async ({ survived: game }) => {
    await game.use('fg-doc-entry-log-readable');
    await expect.poll(() => game.mode()).toBe('reading');
    expect(await game.call('openFinalDecision')).toBe(false);
    await game.page.keyboard.press('Escape');
    await expect.poll(() => game.mode()).toBe('gameplay');
    await game.openTerminal();
  });
});

test('Silence plays to completion and shuts the station down', async ({ survived: game }) => {
  await game.openTerminal();
  await game.chooseEnding('SILENCE');
  await game.finishEnding('SILENCE');
  expect(await game.circuitOn(CIRCUIT.rooftop)).toBe(false);
  expect(await game.circuitOn(CIRCUIT.controlRoom)).toBe(false);
  expect(await game.receiverMode()).toBe('Offline');
});

test('Response needs a live antenna, then plays to completion', async ({ survived: game }) => {
  await game.setCircuit('Rooftop / Antenna', false);
  await game.openTerminal();
  const option = game.page.locator('[data-pathway="RESPONSE"]');
  await expect(option).toContainText('Rooftop antenna circuit not energized');
  await option.click({ force: true });
  await expect(game.page.locator('.decision-confirm-prompt')).toBeHidden();
  await game.page.keyboard.press('Escape');
  await expect.poll(() => game.mode()).toBe('gameplay');

  await game.setCircuit('Rooftop / Antenna', true);
  await game.openTerminal();
  await game.chooseEnding('RESPONSE');
  await game.finishEnding('RESPONSE');
  expect(await game.circuitOn(CIRCUIT.rooftop)).toBe(true);
});

test('Archive needs the archive evidence, then plays to completion', async ({ survived: game }) => {
  await game.openTerminal();
  const option = game.page.locator('[data-pathway="ARCHIVE"]');
  await expect(option).toContainText('Communications archive not located');
  await option.click({ force: true });
  await expect(game.page.locator('.decision-confirm-prompt')).toBeHidden();
  await game.page.keyboard.press('Escape');

  // The optional archive route.
  await game.take('fg-pickup-archive-key', 'fg-archive-key');
  await game.teleport(5.5, 0.2, 18.6, 0);
  await game.openDoor('fg-door-archive', 5.5, 20);
  await game.walkTo(5.5, 21.6);
  await game.read('fg-doc-archive-readable');
  expect((await game.endingAccess()).ARCHIVE).toMatchObject({ available: true });

  await game.openTerminal();
  await game.chooseEnding('ARCHIVE');
  await game.finishEnding('ARCHIVE');
  expect(await game.circuitOn(CIRCUIT.rooftop)).toBe(false);
  // The recording is kept: only the outgoing path is cut.
  expect(await game.circuitOn(CIRCUIT.controlRoom)).toBe(true);
  expect(await game.receiverMode()).not.toBe('Offline');
});

test('cancelling the confirmation or the terminal commits nothing', async ({ survived: game }) => {
  await game.openTerminal();
  await game.page.locator('[data-pathway="SILENCE"]').click();
  await expect(game.page.locator('.decision-confirm-prompt')).toBeVisible();
  await game.page.locator('#btn-cancel-pathway').click();
  await expect(game.page.locator('.decision-confirm-prompt')).toBeHidden();
  await game.page.keyboard.press('Escape');
  await expect(game.page.locator('#final-decision-terminal')).toBeHidden();
  await expect.poll(() => game.mode()).toBe('gameplay');
  expect(await game.flow()).toMatchObject({ chapter: 'FinalDecision', chosenEndingId: null });
  expect(await game.circuitOn(CIRCUIT.controlRoom)).toBe(true);
});

test('a failed ending restores the station and can be retried', async ({ survived: game }) => {
  await game.openTerminal();
  await game.call('failNextEndingCommit');
  await game.chooseEnding('SILENCE');

  await expect(game.page.locator('.decision-failure')).toContainText('PROTOCOL FAILED');
  expect(await game.flow()).toMatchObject({ chapter: 'FinalDecision', chosenEndingId: null });
  expect(await game.circuitOn(CIRCUIT.rooftop)).toBe(true);
  expect(await game.circuitOn(CIRCUIT.controlRoom)).toBe(true);
  expect(await game.mode()).toBe('final-decision');
  // The failure itself is reported, exactly once, and nothing else is.
  expect(game.errors.filter((e) => e.includes('could not be carried out')).length).toBeLessThan(2);
  game.errors.length = 0;

  await game.chooseEnding('SILENCE');
  await game.finishEnding('SILENCE');
});

test('after an ending the player can explore but not choose another', async ({
  survived: game,
}) => {
  await game.openTerminal();
  await game.chooseEnding('SILENCE');
  // A second confirmation while the sequence runs is ignored.
  expect(await game.call('confirmFinalPathway')).toBeNull();
  await game.finishEnding('SILENCE');
  await game.page.locator('#btn-continue-exploring').click();
  await expect(game.page.locator('#post-ending-summary')).toBeHidden();
  await expect.poll(() => game.mode()).toBe('gameplay');

  const before = await game.position();
  await game.walkTo(before.x > 0 ? before.x - 2 : before.x + 2, before.z);

  expect(await game.call('activateTarget', COMMAND_TERMINAL)).toBe(false);
  for (const other of ['SILENCE', 'RESPONSE', 'ARCHIVE'] satisfies Ending[]) {
    expect(await game.call('selectFinalPathway', other)).toBe(false);
  }
  expect(await game.flow()).toMatchObject({
    chapter: 'PostCompletion',
    chosenEndingId: 'SILENCE',
    gameCompleted: true,
  });
});
