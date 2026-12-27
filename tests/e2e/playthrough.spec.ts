import { CHAPTERS, CIRCUIT, ENCOUNTER_ID, EVENTS } from './support/game';
import { expect, test } from './support/fixtures';

/**
 * The whole game in one sitting: from the first frame of a new game, on
 * foot, to an ending. No saved state and no shortcuts past a lock, a puzzle
 * or the encounter. The driver aims for the player and re-positions them
 * during the chase; everything else is walked, pressed or clicked.
 */
test('the game can be played from the first frame to an ending', async ({ game }) => {
  // A real playthrough, not a slow step: each step below has its own limit.
  test.setTimeout(600_000);
  const { page } = game;
  expect(await game.flow()).toMatchObject({ chapter: 'Arrival', chosenEndingId: null });
  expect(await game.items()).toEqual([]);

  await test.step('enter the compound', async () => {
    await game.walkTo(-21.6, 4.2);
    await game.walkTo(-19.2, 5);
    await game.take('fg-pickup-compound-gate-key', 'fg-compound-gate-key');
    await expect.poll(async () => (await game.flow()).chapter).toBe('CompoundEntry');
    expect(await game.activeObjective()).toBe('obj-unlock-gate');
    await game.walkTo(-21.6, 4.2);
    await game.walkTo(-21.7, 3.3);
    await expect(game.walkTo(-17.5, 3.3), 'the locked gate blocks the way').rejects.toThrow(
      'Blocked',
    );
    await game.walkTo(-21.7, 3.3);
    await game.openDoor('fg-door-compound-gate', -20, 3.2);
    await game.walkTo(-17.5, 3.3);
  });

  await test.step('search the control building', async () => {
    await game.walkTo(0, 10.2);
    await game.openDoor('fg-door-control-entrance', 0.55, 12);
    await game.walkTo(0.4, 14);
    await expect.poll(async () => (await game.flow()).chapter).toBe('FacilityInvestigation');
    await game.walkTo(0, 18.2);
    // Nothing works yet: no power, no terminal.
    expect(await game.call('activateTarget', 'fg-receiver')).toBe(false);
    expect((await game.endingAccess()).terminal.available).toBe(false);
    await game.walkTo(1.4, 18);
    await game.take('fg-pickup-generator-key', 'fg-generator-key');
    await expect.poll(async () => (await game.flow()).chapter).toBe('PowerRestoration');
    expect(await game.activeObjective()).toBe('obj-restore-power');
  });

  await test.step('start the generator', async () => {
    await game.walkTo(0, 17.6);
    await game.walkTo(0.4, 14);
    await game.walkTo(0.4, 10);
    await game.walkTo(36.4, 0); // round the snow carrier
    await game.walkTo(36.4, -9);
    await game.walkTo(43.5, -7.8);
    await game.openDoor('fg-door-generator', 43.5, -6);
    await game.walkTo(43.5, -4);
    await game.walkTo(51, -3.6);
    await game.walkTo(51, 5.2);
    await game.walkTo(46.5, 5.2);
    await game.startGenerator();
  });

  await test.step('collect the roof access card', async () => {
    await game.walkTo(51, 5.2);
    await game.walkTo(51, -3.6);
    await game.walkTo(43.5, -4);
    await game.walkTo(43.5, -8);
    await game.walkTo(48, -8.5);
    await game.walkTo(48, -11.6);
    await game.walkTo(46, -15);
    await game.walkTo(56.5, -17.8);
    await game.walkTo(56.5, -20.2);
    await game.take('fg-pickup-supervisor-key', 'fg-supervisor-key');
    await game.walkTo(56.5, -17.8);
    await game.walkTo(46, -15);
    await game.walkTo(48, -11.6);
    await game.walkTo(48, -8.5);
    await game.walkTo(36, -10);
    await game.walkTo(36, -24);
    await game.walkTo(23.3, -24);
    await game.openDoor('fg-door-supervisor', 23.4, -22);
    await game.walkTo(23.65, -24);
    await game.walkTo(23.65, -20);
    await game.walkTo(25.4, -16.4);
    await game.take('fg-pickup-antenna-access-card', 'fg-antenna-access-card');
  });

  await test.step('power the control room and decode the transmission', async () => {
    await game.walkTo(23.65, -20);
    await game.walkTo(23.65, -24);
    await game.walkTo(17, -24);
    await game.walkTo(12, -5);
    await game.walkTo(0.4, 10);
    await game.walkTo(0.4, 14);
    await game.walkTo(-1, 18);
    await game.walkTo(-1.4, 20.2);
    await game.walkTo(-8.2, 20.2);
    await game.walkTo(-8.4, 18);
    await game.setCircuit('Control Room', true);
    await expect.poll(async () => (await game.flow()).chapter).toBe('SignalDiscovery');
    await game.setCircuit('Rooftop / Antenna', true);
    await game.walkTo(-8.4, 22);
    await game.decodeTransmission();
    expect((await game.flow()).chapter).toBe('SourceAnalysis');
    expect(await game.activeObjective()).toBe('obj-analyze-source');
  });

  await test.step('climb to the roof and find the source', async () => {
    await game.walkTo(-8.2, 20.2);
    await game.walkTo(-1.4, 20.2);
    await game.walkTo(0, 17.6);
    await game.walkTo(0.4, 14.6);
    await game.walkTo(2.4, 13.2);
    await game.climbTo(9, 13.2, 3.1);
    await game.walkTo(8.4, 16.4);
    await game.walkTo(-6.8, 17);
    await game.walkTo(-7.2, 14.5);
    await game.climbTo(0, 14.5, 6.05);
    await game.walkTo(0, 15.6);
    await game.openDoor('fg-door-rooftop', 0, 17);
    await game.walkTo(0, 18.6);
    await game.walkTo(3, 19.6);
    await game.routeEastWaveguide();
    await game.walkTo(-7.8, 21.2);
    await game.analyseSource();
    expect((await game.flow()).chapter).toBe('ThreatAftermath');
    expect((await game.endingAccess()).terminal.available).toBe(false);
  });

  await test.step('survive the encounter', async () => {
    await game.reachEncounter();
    await game.surviveEncounter();
    await expect.poll(async () => (await game.flow()).chapter).toBe('FinalDecision');
    expect(await game.activeObjective()).toBe('obj-execute-decision');
  });

  await test.step('choose and complete an ending', async () => {
    await game.teleport(0, 0.2, 18, 0);
    await game.walkTo(-2, 21.8);
    await game.openTerminal();
    await game.chooseEnding('SILENCE');
    await game.finishEnding('SILENCE');
    expect(await game.activeObjective()).toBeNull();
  });

  await test.step('nothing happened twice', async () => {
    expect(await game.chapterHistory()).toEqual([...CHAPTERS, 'Ending', 'PostCompletion']);
    for (const id of Object.values(EVENTS)) expect(await game.eventFireCount(id), id).toBe(1);
    expect((await game.threatRuntime()).completedEncounterIds).toEqual([ENCOUNTER_ID]);
    const facts = await game.facts();
    expect(new Set(facts).size).toBe(facts.length);
    expect(await game.circuitOn(CIRCUIT.rooftop)).toBe(false);
    await page.locator('#btn-continue-exploring').click();
    await expect.poll(() => game.mode()).toBe('gameplay');
  });
});

test('a new game shows the first objective, and [Q] toggles it', async ({ game }) => {
  expect((await game.flow()).chapter).toBe('Arrival');
  expect(await game.activeObjective()).toBe('obj-reach-gate');
  const hud = game.page.locator('#objective-hud');
  await expect(hud).toContainText('Reach the Station Perimeter');
  await expect(hud).toBeHidden({ timeout: 20_000 }); // it goes by itself
  await game.page.keyboard.press('KeyQ');
  await expect(hud).toBeVisible();
  await game.page.waitForTimeout(6_500);
  await expect(hud).toBeVisible(); // called up, it stays
  await game.page.keyboard.press('KeyQ');
  await expect(hud).toBeHidden();
});

test('hints follow the active objective and start silent', async ({ game }) => {
  expect(await game.call('getHintSnapshot')).toMatchObject({
    activeObjectiveId: 'obj-reach-gate',
    currentTier: 'None',
  });
});

test('a locked door refuses [E] without its key', async ({ game }) => {
  await game.teleport(43.5, 0.1, -7.8, 0);
  await game.pressE('fg-door-generator', 43.5, -6);
  await expect(game.page.getByText('REQUIRES GENERATOR KEY')).toBeVisible();
  expect(await game.call('getDoorState', 'fg-door-generator')).toMatchObject({
    physical: 'closed',
    access: 'locked',
  });
});
