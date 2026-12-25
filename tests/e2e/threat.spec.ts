import { CIRCUIT, ENCOUNTER_ID, EVENTS } from './support/game';
import { expect, test } from './support/fixtures';

/**
 * Threat, stealth and event-director tests. Each one stands alone: tests that
 * need the encounter restore a save from just after the source reveal (made
 * by playing to it once per run) and let the real director, perception and
 * state machine take it from there.
 */

// Reaching the encounter is paced by the game itself: about fifteen seconds of
// game time, which runs slower than real time under software rendering.
const ENCOUNTER_TEST_MS = 150_000;

test('the threat starts dormant and nothing fires before the reveal', async ({ game }) => {
  expect(await game.threat()).toMatchObject({
    state: 'Dormant',
    active: false,
    suspicion: 0,
    detection: 0,
  });
  expect(await game.threatRuntime()).toMatchObject({
    threatPhase: 'Inactive',
    activeEncounterId: null,
  });
  await expect(game.page.locator('#detection-meter')).toBeHidden();
  await expect(game.page.locator('#hiding-overlay')).toBeHidden();
  const clock = async () =>
    (await game.call<{ clockSeconds: number }>('getEventDirectorSnapshot')).clockSeconds;
  const start = await clock();
  await expect.poll(clock, { timeout: 15_000 }).toBeGreaterThan(start + 1);
  expect(await game.call('getEventDirectorSnapshot')).toMatchObject({ firedEventIds: [] });
});

test('hiding spots exist but refuse the player until the encounter', async ({ game }) => {
  expect((await game.call<string[]>('listHidingSpots')).sort()).toEqual([
    'fg-hide-alcove-relay',
    'fg-hide-cabinet-relay',
    'fg-hide-locker-stairwell',
    'fg-hide-under-desk',
  ]);
  await game.call('teleportTo', 'fg-tp-control-room');
  expect(await game.call('enterHidingSpot', 'fg-hide-under-desk')).toBe(false);
  expect(await game.call('getHidingState')).toMatchObject({
    hidden: false,
    promptsEnabled: false,
  });
});

test('F1 toggles the threat debug overlay without affecting play', async ({ game }) => {
  const overlay = game.page.locator('#threat-debug-overlay');
  await game.page.keyboard.press('F1');
  await expect(overlay).toBeVisible();
  await game.page.keyboard.press('F1');
  await expect(overlay).toBeHidden();
  expect(await game.mode()).toBe('gameplay');
});

test('resetting an untouched threat repeatedly is stable', async ({ game }) => {
  for (let i = 0; i < 3; i++) {
    await game.call('resetThreat');
    expect((await game.threat()).state).toBe('Dormant');
    expect((await game.threatRuntime()).threatPhase).toBe('Inactive');
    expect(await game.call('getEventDirectorSnapshot')).toMatchObject({ firedEventIds: [] });
  }
});

test('the reveal leads through each authored event to the encounter', async ({
  revealed: game,
}) => {
  test.setTimeout(ENCOUNTER_TEST_MS);
  const phase = async () => (await game.threatRuntime()).threatPhase;

  // A: a silhouette on the stairs, which is not the threat itself.
  await expect.poll(() => game.eventFireCount(EVENTS.aftermath), { timeout: 30_000 }).toBe(1);
  await expect.poll(phase).toBe('FirstManifestation');
  await expect
    .poll(async () => {
      const m = await game.call<{ activeId: string | null; completedIds: string[] }>(
        'getManifestationSnapshot',
      );
      return [m.activeId, ...m.completedIds].includes('fg-manifest-stairwell-silhouette');
    })
    .toBe(true);
  expect((await game.threat()).state).toBe('Dormant');

  // B waits for the player to be in the control room.
  expect(await game.eventFireCount(EVENTS.disturbance)).toBe(0);
  await game.teleport(-2, 0.2, 20, Math.PI);
  await expect.poll(() => game.eventFireCount(EVENTS.disturbance), { timeout: 45_000 }).toBe(1);
  await expect.poll(phase).toBe('DisturbanceSequence');
  await expect
    .poll(
      async () =>
        (await game.call<{ physical: string }>('getDoorState', 'fg-door-control-entrance'))
          .physical,
    )
    .toMatch(/closing|closed|blocked/);

  // C starts the encounter and allows hiding.
  await expect.poll(() => game.eventFireCount(EVENTS.investigation), { timeout: 45_000 }).toBe(1);
  expect((await game.threatRuntime()).activeEncounterId).toBe(ENCOUNTER_ID);
  expect(await game.call('getHidingState')).toMatchObject({ promptsEnabled: true });
  await expect.poll(async () => (await game.threat()).active).toBe(true);
  expect(['Unaware', 'Suspicious', 'Investigating']).toContain((await game.threat()).state);

  // The decision stays out of reach while it is hunting.
  expect((await game.endingAccess()).terminal.available).toBe(false);
});

test('sprinting is heard through the floor but is never enough to be seen', async ({
  revealed: game,
}) => {
  test.setTimeout(ENCOUNTER_TEST_MS);
  await game.reachEncounter();
  const { keyboard } = game.page;
  await keyboard.down('ShiftLeft');
  await keyboard.down('KeyW');
  try {
    await expect
      .poll(
        async () => {
          const threat = await game.threat();
          // Upstairs it can hear but not see. Keep the player running on the spot.
          if (threat.position.y > 1.5) await game.teleport(-2, 0.2, 18.5, 0);
          return threat.suspicion > 0.28 || threat.state !== 'Unaware';
        },
        { timeout: 45_000, intervals: [600] },
      )
      .toBe(true);
  } finally {
    await keyboard.up('KeyW');
    await keyboard.up('ShiftLeft');
  }
  expect((await game.threat()).fullDetectionFired).toBe(false);
});

test('hiding conceals the player and puts them back exactly where they were', async ({
  revealed: game,
}) => {
  test.setTimeout(ENCOUNTER_TEST_MS);
  await game.reachEncounter();
  await game.teleport(-8.4, 0.2, 22.5, Math.PI / 2);
  type Pose = { position: { x: number; z: number }; yaw: number; pitch: number };
  const before = await game.call<Pose>('getPlayerState');

  expect(await game.call('enterHidingSpot', 'fg-hide-locker-stairwell')).toBe(true);
  await expect.poll(() => game.mode()).toBe('hiding');
  expect(await game.call('getHidingState')).toMatchObject({
    hidden: true,
    fullyHidden: true,
    spotId: 'fg-hide-locker-stairwell',
  });
  await expect(game.page.locator('#hiding-overlay')).toBeVisible();
  await expect.poll(async () => (await game.threatRuntime()).threatPhase).toBe('StealthRequired');
  // Neither the terminal nor anything else can open from inside a locker.
  expect(await game.call('openFinalDecision')).toBe(false);

  const clock = async () =>
    (await game.call<{ clockSeconds: number }>('getEventDirectorSnapshot')).clockSeconds;
  const start = await clock();
  await expect.poll(clock, { timeout: 40_000 }).toBeGreaterThan(start + 6);
  expect((await game.threat()).fullDetectionFired).toBe(false);
  expect((await game.threatRuntime()).encounterResetCount).toBe(0);

  await game.call('leaveHidingSpot');
  await expect.poll(() => game.mode()).toBe('gameplay');
  const after = await game.call<Pose>('getPlayerState');
  expect(after.position.x).toBeCloseTo(before.position.x, 1);
  expect(after.position.z).toBeCloseTo(before.position.z, 1);
  expect(after.yaw).toBeCloseTo(before.yaw, 2);
  expect(after.pitch).toBeCloseTo(before.pitch, 2);
  expect(await game.call('getPlayerState')).toMatchObject({ horizontalSpeed: 0 });
});

test('being caught restarts the encounter and keeps all progress', async ({ revealed: game }) => {
  test.setTimeout(ENCOUNTER_TEST_MS);
  await game.reachEncounter();
  await game.getDetected(2.5);
  await expect
    .poll(async () => (await game.threatRuntime()).encounterResetCount, { timeout: 60_000 })
    .toBe(1);
  await expect(game.page.locator('#encounter-reset-message')).toHaveText('ENCOUNTER RESET');
  await expect
    .poll(
      async () => {
        const p = await game.position();
        return Math.hypot(p.x + 2, p.z - 19);
      },
      { timeout: 15_000 },
    )
    .toBeLessThan(3);
  await expect.poll(async () => (await game.threat()).state, { timeout: 15_000 }).toBe('Unaware');
  expect(await game.threat()).toMatchObject({ detection: 0, fullDetectionFired: false });

  expect(await game.circuitOn(CIRCUIT.controlRoom)).toBe(true);
  expect(await game.revealComplete()).toBe(true);
  expect(await game.threatRuntime()).toMatchObject({
    activeEncounterId: ENCOUNTER_ID,
    completedEncounterIds: [],
  });
  expect((await game.flow()).chapter).toBe('ThreatAftermath');

  // Failing once does not stop the player winning the retry.
  await game.surviveEncounter();
  expect((await game.flow()).chapter).toBe('FinalDecision');
});

test('escaping to the lobby ends the encounter for good', async ({ revealed: game }) => {
  test.setTimeout(ENCOUNTER_TEST_MS);
  await game.reachEncounter();
  await game.surviveEncounter();
  await expect
    .poll(async () => (await game.threatRuntime()).threatPhase, { timeout: 15_000 })
    .toBe('ThreatFoundationComplete');
  for (const id of Object.values(EVENTS)) expect(await game.eventFireCount(id), id).toBe(1);
  expect((await game.flow()).chapter).toBe('FinalDecision');
  expect((await game.endingAccess()).terminal.available).toBe(true);
});

test('repeated hiding leaks nothing and always returns to play', async ({ survived: game }) => {
  await game.teleport(-4, 0.2, 19.4, 0);
  const baseline = await game.call('getDiagnostics');
  for (let i = 0; i < 6; i++) {
    expect(await game.call('enterHidingSpot', 'fg-hide-under-desk')).toBe(true);
    await expect.poll(() => game.mode()).toBe('hiding');
    await game.call('leaveHidingSpot');
    await expect.poll(() => game.mode()).toBe('gameplay');
  }
  const after = await game.call<Record<string, number>>('getDiagnostics');
  expect(after).toMatchObject({
    beforeRenderObserverCount: (baseline as Record<string, number>)['beforeRenderObserverCount'],
    promptElementCount: (baseline as Record<string, number>)['promptElementCount'],
  });
  expect(await game.call('getHidingState')).toMatchObject({ occupiedSpotId: null });
});

test('a full threat reset after completion allows a clean replay', async ({ survived: game }) => {
  await game.call('resetThreat');
  expect(await game.threat()).toMatchObject({ state: 'Dormant', suspicion: 0 });
  expect(await game.threatRuntime()).toMatchObject({
    threatPhase: 'AntennaAftermathPending', // the reveal is still complete
    completedEventIds: [],
    completedEncounterIds: [],
    encounterResetCount: 0,
  });
  expect(await game.call('getHidingState')).toMatchObject({
    hidden: false,
    promptsEnabled: false,
  });
  await expect.poll(() => game.eventFireCount(EVENTS.aftermath), { timeout: 30_000 }).toBe(1);
  // Chapters never go backwards, even in a developer replay.
  expect((await game.flow()).chapter).toBe('FinalDecision');
});
