import { expect, type Page } from '@playwright/test';

/**
 * Driver for the facility scene.
 *
 * Bridge discipline: movement, aiming and activation helpers plus read-only
 * snapshots. Every activation goes through the real InteractionSystem, so a
 * locked door or an unavailable control refuses exactly as it would for a
 * player. Nothing here sets inventory, power, signal quality, decode,
 * samples, threat, objective or ending state directly.
 */

export const CIRCUIT = {
  controlRoom: 'fg-circuit-control-room',
  rooftop: 'fg-circuit-rooftop-antenna',
} as const;
export const EVENTS = {
  aftermath: 'fg-event-rooftop-aftermath',
  disturbance: 'fg-event-control-disturbance',
  investigation: 'fg-event-first-investigation',
  resolution: 'fg-event-safe-zone-resolution',
} as const;
export const ENCOUNTER_ID = 'fg-encounter-first-contact';
export const COMMAND_TERMINAL = 'fg-command-terminal';
const EAST_WAVEGUIDE = 'fg-waveguide-east-relay';
const ARRAYS = [
  { id: 'fg-antenna-north-dish', az: 15, el: 25, pol: 10 },
  { id: 'fg-antenna-east-relay', az: 42, el: 18, pol: -35 },
  { id: 'fg-antenna-tower-diagnostic', az: 0, el: 15, pol: 0 },
] as const;

export const CHAPTERS = [
  'CompoundEntry',
  'FacilityInvestigation',
  'PowerRestoration',
  'SignalDiscovery',
  'SourceAnalysis',
  'ThreatAftermath',
  'FinalDecision',
] as const;

export type Ending = 'SILENCE' | 'RESPONSE' | 'ARCHIVE';

export interface ThreatSnapshot {
  state: string;
  active: boolean;
  position: { x: number; y: number; z: number };
  facingYaw: number;
  suspicion: number;
  detection: number;
  fullDetectionFired: boolean;
}
export interface ThreatRuntime {
  threatPhase: string;
  completedEventIds: string[];
  activeEncounterId: string | null;
  completedEncounterIds: string[];
  safeZoneReached: boolean;
  encounterResetCount: number;
  foundationComplete: boolean;
}
export interface EndingAccess {
  terminal: { available: boolean; reason?: string };
  SILENCE: { available: boolean; missingPrerequisites: string[] };
  RESPONSE: { available: boolean; missingPrerequisites: string[] };
  ARCHIVE: { available: boolean; missingPrerequisites: string[] };
}

const IGNORED_CONSOLE = [/falling back to WebGL/i];

export class Game {
  readonly errors: string[] = [];

  constructor(readonly page: Page) {
    page.setDefaultTimeout(15_000);
    page.on('console', (message) => {
      const text = message.text();
      const isError = message.type() === 'error' || text.includes('[ProgressionRecovery]');
      if (isError && !IGNORED_CONSOLE.some((p) => p.test(text))) this.errors.push(text);
    });
    page.on('pageerror', (error) => this.errors.push(error.message));
  }

  async boot(): Promise<void> {
    await this.page.goto('/');
    await expect(this.page.locator('#loading-root')).toBeHidden({ timeout: 30_000 });
    await expect(this.page.locator('#fatal-error-root')).toBeHidden();
    await this.page.locator('#game-canvas').click({ position: { x: 40, y: 40 } });
    await this.call('setPointerLockBypass', true);
  }

  call<T = unknown>(name: string, ...args: unknown[]): Promise<T> {
    return this.page.evaluate(
      ([n, a]) => {
        const fn = (window.__TLS_TEST__ as unknown as Record<string, unknown>)[n];
        if (typeof fn !== 'function') throw new Error(`Test bridge has no "${n}"`);
        return (fn as (...args: unknown[]) => unknown)(...a);
      },
      [name, args] as const,
    ) as Promise<T>;
  }

  // ----- snapshots -------------------------------------------------------

  async position(): Promise<{ x: number; y: number; z: number; yaw: number }> {
    const state = await this.call<{
      position: { x: number; y: number; z: number };
      yaw: number;
    }>('getPlayerState');
    return { ...state.position, yaw: state.yaw };
  }
  async mode(): Promise<string> {
    return (await this.call<{ mode: string }>('getInteractionState')).mode;
  }
  flow(): Promise<{ chapter: string; chosenEndingId: string | null; gameCompleted: boolean }> {
    return this.call('getGameFlowSnapshot');
  }
  chapterHistory(): Promise<string[]> {
    return this.call('getChapterHistory');
  }
  async activeObjective(): Promise<string | null> {
    return (await this.call<{ activeObjectiveId: string | null }>('getObjectiveSnapshot'))
      .activeObjectiveId;
  }
  async facts(): Promise<string[]> {
    return (await this.call<{ discoveredFacts: string[] }>('getNarrativeSnapshot')).discoveredFacts;
  }
  threat(): Promise<ThreatSnapshot> {
    return this.call('getThreatSnapshot');
  }
  threatRuntime(): Promise<ThreatRuntime> {
    return this.call('getThreatRuntimeSnapshot');
  }
  endingAccess(): Promise<EndingAccess> {
    return this.call('getEndingAccess');
  }
  async receiverMode(): Promise<string> {
    return (await this.call<{ mode: string }>('getReceiverSnapshot')).mode;
  }
  async revealComplete(): Promise<boolean> {
    return (await this.call<{ revealComplete: boolean }>('getAntennaRuntimeSnapshot'))
      .revealComplete;
  }
  async circuitOn(id: string): Promise<boolean> {
    const power = await this.call<{ circuits: Array<{ id: string; effective: string }> }>(
      'getPowerSnapshot',
    );
    return power.circuits.find((c) => c.id === id)?.effective === 'energized';
  }
  async items(): Promise<string[]> {
    const inventory = await this.call<{ entries: Array<{ itemId: string }> }>(
      'getInventorySnapshot',
    );
    return inventory.entries.map((e) => e.itemId);
  }
  async eventFireCount(id: string): Promise<number> {
    const director = await this.call<{ events: Array<{ id: string; fireCount: number }> }>(
      'getEventDirectorSnapshot',
    );
    return director.events.find((e) => e.id === id)?.fireCount ?? 0;
  }

  // ----- movement and activation -----------------------------------------

  teleport(x: number, y: number, z: number, yaw = 0): Promise<unknown> {
    return this.call('teleportToPosition', x, y, z, yaw);
  }

  /** Turns on the spot to face a point. */
  async face(x: number, z: number): Promise<void> {
    const p = await this.position();
    await this.teleport(p.x, p.y, p.z, Math.atan2(x - p.x, z - p.z));
  }

  /** Walks there with real key presses, re-aiming on the way. Fails if blocked. */
  /** Where `lookAt` left the mouse. */
  pointer = { x: 0, y: 0 };

  /** Turns and tilts the view to a point, with real mouse movement. */
  async lookAt(x: number, y: number, z: number, mouseY = 40): Promise<void> {
    const at = await this.position();
    const view = this.page.viewportSize() ?? { width: 800, height: 450 };
    // By default high up, so there is room to look down and then drag further.
    let [mx, my] = [view.width / 2, mouseY];
    await this.page.mouse.move(mx, my);
    for (let i = 0; i < 12; i++) {
      const { yaw, pitch, eyeHeight } = await this.call<{
        yaw: number;
        pitch: number;
        eyeHeight: number;
      }>('getViewState');
      const flat = Math.hypot(x - at.x, z - at.z);
      const turn = Math.atan2(x - at.x, z - at.z) - yaw;
      const dYaw = Math.atan2(Math.sin(turn), Math.cos(turn));
      const dPitch = Math.atan2(y - eyeHeight, flat) - pitch;
      if (Math.abs(dYaw) < 0.012 && Math.abs(dPitch) < 0.012) {
        this.pointer = { x: mx, y: my };
        return;
      }
      const step = (radians: number) => Math.max(-150, Math.min(150, radians / 0.0022));
      mx += step(dYaw);
      my -= step(dPitch);
      await this.page.mouse.move(mx, my);
      await this.page.waitForTimeout(120);
    }
    throw new Error('Could not aim');
  }

  async walkTo(x: number, z: number): Promise<void> {
    const { keyboard } = this.page;
    // Only getting closer counts: a player pinned against a wall still jitters.
    let closest = Infinity;
    let lastProgress = Date.now();
    try {
      for (;;) {
        const p = await this.position();
        const distance = Math.hypot(p.x - x, p.z - z);
        if (distance < 0.5) return;
        if (distance < closest - 0.1) {
          closest = distance;
          lastProgress = Date.now();
        } else if (Date.now() - lastProgress > 8_000) {
          throw new Error(
            `Blocked at (${p.x.toFixed(1)}, ${p.y.toFixed(1)}, ${p.z.toFixed(1)}) walking to (${x}, ${z})`,
          );
        }
        // Re-aim only when off course: repositioning also stops the player.
        const wanted = Math.atan2(x - p.x, z - p.z);
        const error = Math.atan2(Math.sin(wanted - p.yaw), Math.cos(wanted - p.yaw));
        if (Math.abs(error) * distance > 0.2) await this.teleport(p.x, p.y, p.z, wanted);
        await keyboard.down('KeyW');
        await keyboard[distance > 4 ? 'down' : 'up']('ShiftLeft');
        await this.page.waitForTimeout(
          distance > 4 ? 350 : Math.max(60, Math.min(250, distance * 150)),
        );
      }
    } finally {
      await keyboard.up('KeyW');
      await keyboard.up('ShiftLeft');
    }
  }

  /** Walks a straight stair flight in one go until the foot height is reached. */
  async climbTo(x: number, z: number, footHeight: number): Promise<void> {
    await this.face(x, z);
    await this.page.keyboard.down('KeyW');
    try {
      await expect
        .poll(async () => (await this.position()).y, { timeout: 20_000, intervals: [100] })
        .toBeGreaterThan(footHeight);
    } finally {
      await this.page.keyboard.up('KeyW');
    }
  }

  /** Looks at a target until the crosshair really has it, then presses [E]. */
  async pressE(targetId: string, x: number, z: number): Promise<void> {
    await this.face(x, z);
    await expect
      .poll(
        async () =>
          (await this.call<{ focusedId: string | null }>('getInteractionState')).focusedId,
        { timeout: 15_000 },
      )
      .toBe(targetId);
    await this.page.keyboard.press('KeyE');
  }

  /** Unlocks/opens a door with [E] and waits for it to stand open. */
  async openDoor(doorId: string, x: number, z: number): Promise<void> {
    await this.pressE(doorId, x, z);
    await expect
      .poll(async () => (await this.call<{ physical: string }>('getDoorState', doorId)).physical, {
        timeout: 15_000,
      })
      .toBe('open');
  }

  /** Activates a target through the interaction system; fails if it is refused. */
  async use(targetId: string): Promise<void> {
    await expect.poll(() => this.mode(), { timeout: 10_000 }).toBe('gameplay');
    expect(await this.call('activateTarget', targetId), `activate ${targetId}`).toBe(true);
  }

  /** Takes an item, through the inspection view where the item has one. */
  async take(pickupId: string, itemId: string): Promise<void> {
    await this.use(pickupId);
    if (await this.mode().then((mode) => mode !== 'gameplay')) {
      await expect(this.page.getByText('TAKE ITEM [E]')).toBeVisible();
      await this.page.keyboard.press('KeyE');
    }
    await expect.poll(() => this.items(), { timeout: 10_000 }).toContain(itemId);
    await expect.poll(() => this.mode(), { timeout: 10_000 }).toBe('gameplay');
  }

  async read(documentTargetId: string): Promise<void> {
    await this.use(documentTargetId);
    await expect.poll(() => this.mode(), { timeout: 10_000 }).toBe('reading');
    await this.page.keyboard.press('Escape');
    await expect.poll(() => this.mode(), { timeout: 10_000 }).toBe('gameplay');
  }

  // ----- progression steps -----------------------------------------------

  async startGenerator(): Promise<void> {
    for (const control of ['status-panel', 'fuel-valve', 'battery', 'estop', 'selector']) {
      await this.use(`fg-gen-ctrl-${control}`);
    }
    const state = async () => (await this.call<{ state: string }>('getGeneratorSnapshot')).state;
    await expect.poll(state, { timeout: 15_000 }).toBe('ReadyToStart');
    await this.use('fg-gen-ctrl-starter');
    await expect.poll(state, { timeout: 60_000 }).toBe('Running');
    await this.use('fg-gen-ctrl-breaker');
    await expect
      .poll(
        async () => (await this.call<{ mainBreaker: string }>('getGeneratorSnapshot')).mainBreaker,
        { timeout: 10_000 },
      )
      .toBe('Closed');
  }

  /** Flips a circuit with the distribution panel's own button. */
  async setCircuit(rowName: string, on: boolean): Promise<void> {
    await this.use('fg-distribution-panel');
    const panel = this.page.locator('#distribution-panel-viewer');
    const row = panel.locator('.power-panel-row', { hasText: rowName });
    await row.getByRole('button', { name: on ? 'TURN ON' : 'TURN OFF' }).click();
    await expect(row).toContainText(on ? 'EFFECTIVE: ENERGIZED' : 'EFFECTIVE: DE-ENERGIZED');
    await this.page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
  }

  /** Tunes the receiver controls to the signal and waits for the real decode. */
  async decodeTransmission(): Promise<void> {
    await expect.poll(() => this.receiverMode(), { timeout: 30_000 }).toBe('Idle');
    await this.use('fg-receiver');
    await this.call('receiverAction', 'setChannel', 3);
    await this.call('receiverAction', 'setFrequency', 117.4);
    await this.call('receiverAction', 'setGain', 0.6);
    await this.call('receiverAction', 'setFilter', 0.65);
    await this.call('receiverAction', 'setPhase', -18);
    await expect.poll(() => this.receiverMode(), { timeout: 60_000 }).toBe('Decoded');
    await this.page.keyboard.press('Escape');
    await expect.poll(() => this.mode()).toBe('gameplay');
  }

  async routeEastWaveguide(): Promise<void> {
    const state = async () =>
      (await this.call<{ state: string }>('getWaveguideSnapshot', EAST_WAVEGUIDE)).state;
    for (let i = 0; i < 3 && (await state()) !== 'Connected'; i++) {
      await this.use('fg-waveguide-junction-east-relay');
    }
    expect(await state()).toBe('Connected');
  }

  /** Aligns and samples all three arrays, then compares them, in the cabinet UI. */
  async analyseSource(): Promise<void> {
    await this.use('fg-antenna-cabinet');
    const samples = async () =>
      (await this.call<{ samples: unknown[] }>('getSourceAnalysisSnapshot')).samples.length;
    for (const [index, array] of ARRAYS.entries()) {
      expect(await this.call('selectAntennaArray', array.id)).toBe(true);
      await this.call('antennaAction', 'setAzimuth', array.az);
      await this.call('antennaAction', 'setElevation', array.el);
      await this.call('antennaAction', 'setPolarization', array.pol);
      await this.waitForAlignment(array.id);
      await this.page.keyboard.press('Enter');
      await expect.poll(samples, { timeout: 10_000 }).toBe(index + 1);
    }
    await this.page.keyboard.press('Enter');
    await expect.poll(() => this.revealComplete(), { timeout: 15_000 }).toBe(true);
    await this.page.keyboard.press('Escape');
    await expect.poll(() => this.mode()).toBe('gameplay');
  }

  /**
   * The motors run on game time, which falls behind real time under software
   * rendering, so this fails on "stopped moving", not on elapsed seconds.
   */
  private async waitForAlignment(arrayId: string): Promise<void> {
    let last = '';
    let lastChange = Date.now();
    for (;;) {
      const snapshot = await this.call<{
        arrays: Array<{ id: string; controlState: string }>;
      }>('getAntennaSnapshot');
      const array = snapshot.arrays.find((a) => a.id === arrayId);
      if (array?.controlState === 'Aligned') return;
      const current = JSON.stringify(array);
      if (current !== last) {
        last = current;
        lastChange = Date.now();
      } else if (Date.now() - lastChange > 10_000) {
        throw new Error(`${arrayId} stopped before aligning: ${current}`);
      }
      await this.page.waitForTimeout(200);
    }
  }

  /** From the reveal to the start of the encounter, through the real director. */
  async reachEncounter(): Promise<void> {
    await expect.poll(() => this.eventFireCount(EVENTS.aftermath), { timeout: 30_000 }).toBe(1);
    await this.teleport(-2, 0.2, 20, Math.PI);
    await expect.poll(() => this.eventFireCount(EVENTS.disturbance), { timeout: 45_000 }).toBe(1);
    await expect.poll(() => this.eventFireCount(EVENTS.investigation), { timeout: 45_000 }).toBe(1);
    await expect.poll(async () => (await this.threat()).active, { timeout: 10_000 }).toBe(true);
  }

  /**
   * Gets noticed for real: stands in the threat's view and strafes until its
   * own perception confirms a detection. It keeps moving, so the player is
   * placed again whenever it looks away.
   */
  async getDetected(distance: number): Promise<'pursuing' | 'captured'> {
    const resetsBefore = (await this.threatRuntime()).encounterResetCount;
    const deadline = Date.now() + 90_000;
    await this.page.keyboard.down('KeyA');
    try {
      let placedAt = 0;
      while (Date.now() < deadline) {
        if ((await this.threatRuntime()).encounterResetCount > resetsBefore) return 'captured';
        const threat = await this.threat();
        if (threat.state === 'Pursuing') return 'pursuing';
        const onGroundFloor = threat.active && threat.position.y < 1.5;
        if (onGroundFloor && Date.now() - placedAt > 2_500) {
          placedAt = Date.now();
          const x = threat.position.x + Math.sin(threat.facingYaw) * distance;
          const z = threat.position.z + Math.cos(threat.facingYaw) * distance;
          await this.teleport(
            Math.min(Math.max(x, -9), 5),
            0.2,
            Math.min(Math.max(z, 17), 26),
            threat.facingYaw + Math.PI,
          );
        }
        await this.page.waitForTimeout(150);
      }
    } finally {
      await this.page.keyboard.up('KeyA');
    }
    throw new Error('The threat never confirmed a detection');
  }

  /** Draws a pursuit and escapes it by running into the lobby. */
  async surviveEncounter(): Promise<void> {
    const deadline = Date.now() + 180_000;
    while (!(await this.threatRuntime()).safeZoneReached) {
      if (Date.now() > deadline) throw new Error('Never escaped to the lobby');
      if ((await this.getDetected(5)) === 'captured') continue;
      await this.teleport(0, 0.2, 17.2, Math.PI);
      await this.page.keyboard.down('ShiftLeft');
      await this.page.keyboard.down('KeyW');
      try {
        await expect
          .poll(async () => (await this.position()).z, { timeout: 8_000, intervals: [100] })
          .toBeLessThan(15);
      } catch {
        continue; // caught or blocked on the way out: the encounter re-arms
      } finally {
        await this.page.keyboard.up('KeyW');
        await this.page.keyboard.up('ShiftLeft');
      }
      const escapedAt = Date.now();
      while (
        !(await this.threatRuntime()).safeZoneReached &&
        (await this.threat()).state === 'Pursuing' &&
        Date.now() - escapedAt < 15_000
      ) {
        await this.page.waitForTimeout(150);
      }
    }
    await expect
      .poll(async () => (await this.threatRuntime()).completedEncounterIds, { timeout: 20_000 })
      .toEqual([ENCOUNTER_ID]);
    await expect
      .poll(async () => (await this.threat()).state, { timeout: 60_000 })
      .toBe('Inactive');
  }

  // ----- endings -----------------------------------------------------------

  async openTerminal(): Promise<void> {
    await this.use(COMMAND_TERMINAL);
    await expect(this.page.locator('#final-decision-terminal')).toBeVisible();
    expect(await this.mode()).toBe('final-decision');
  }

  /** Two real clicks: select the protocol, then confirm it. */
  async chooseEnding(ending: Ending): Promise<void> {
    await this.page.locator(`[data-pathway="${ending}"]`).click();
    await expect(this.page.locator('.decision-confirm-prompt')).toBeVisible();
    expect((await this.flow()).chosenEndingId).toBeNull();
    await this.page.locator('#btn-confirm-pathway').click();
  }

  /** Watches the sequence start, skips it, and checks the debriefing. */
  async finishEnding(ending: Ending): Promise<void> {
    await expect(this.page.locator('#final-decision-terminal')).toBeHidden();
    await expect(this.page.locator('#ending-cinematic-overlay')).toBeVisible();
    expect(await this.flow()).toMatchObject({ chapter: 'Ending', chosenEndingId: ending });
    await this.page.keyboard.press('Space');
    const summary = this.page.locator('#post-ending-summary');
    await expect(summary).toBeVisible({ timeout: 10_000 });
    await expect(summary).toContainText(`ENDING: ${ending}`);
    expect(await this.flow()).toMatchObject({
      chapter: 'PostCompletion',
      chosenEndingId: ending,
      gameCompleted: true,
    });
  }
}
