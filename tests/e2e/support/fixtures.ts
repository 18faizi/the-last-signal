import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { devices, test as base, expect, type Browser } from '@playwright/test';
import { CIRCUIT, Game } from './game';

/**
 * Tests that need late-game state restore a save made earlier in the same
 * run by actually playing to that point. The save goes through the game's
 * own validated restore path and is cached in the output directory, which
 * Playwright clears at the start of every run. Whichever test needs a save
 * first produces it, so every test can run alone and in any order.
 */

const VIEWPORT = { width: 800, height: 450 };

/** Opaque here: only the game's own restore path interprets it. */
type Save = Record<string, unknown>;

async function savedGame(
  file: string,
  browser: Browser,
  baseURL: string | undefined,
  play: (game: Game) => Promise<void>,
): Promise<Save> {
  try {
    return JSON.parse(await readFile(file, 'utf8')) as Save;
  } catch {
    // Not produced yet in this run.
  }
  // Always a desktop page, whatever device the test itself emulates.
  const { userAgent } = devices['Desktop Chrome'];
  const page = await browser.newPage({
    viewport: VIEWPORT,
    userAgent,
    deviceScaleFactor: 1,
    isMobile: false,
    hasTouch: false,
    ...(baseURL && { baseURL }),
  });
  try {
    const game = new Game(page);
    await game.boot();
    await play(game);
    expect(game.errors).toEqual([]);
    const save = await game.call<Save>('captureSaveSnapshot', 'quicksave');
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(save));
    return save;
  } finally {
    await page.close();
  }
}

export async function restore(game: Game, save: unknown): Promise<void> {
  expect(await game.call('restoreSaveSnapshot', save)).toBe(true);
}

interface TestFixtures {
  /** A freshly booted game; fails the test on any console, page or soft-lock error. */
  game: Game;
  /** `game`, restored to just after the source reveal. */
  revealed: Game;
  /** `game`, restored to just after the encounter was survived. */
  survived: Game;
}
interface WorkerFixtures {
  revealSave: Save;
  survivalSave: Save;
}

export const test = base.extend<TestFixtures, WorkerFixtures>({
  revealSave: [
    async ({ browser }, use, workerInfo) => {
      const { outputDir, use: options } = workerInfo.project;
      await use(
        await savedGame(
          path.join(outputDir, '.saves', 'reveal.json'),
          browser,
          options.baseURL,
          async (game) => {
            await game.startGenerator();
            await game.setCircuit('Control Room', true);
            await game.decodeTransmission();
            await game.setCircuit('Rooftop / Antenna', true);
            await expect.poll(() => game.circuitOn(CIRCUIT.rooftop)).toBe(true);
            await game.routeEastWaveguide();
            await game.analyseSource();
          },
        ),
      );
    },
    { scope: 'worker', timeout: 240_000 },
  ],
  survivalSave: [
    async ({ browser, revealSave }, use, workerInfo) => {
      const { outputDir, use: options } = workerInfo.project;
      await use(
        await savedGame(
          path.join(outputDir, '.saves', 'survival.json'),
          browser,
          options.baseURL,
          async (game) => {
            await restore(game, revealSave);
            await game.reachEncounter();
            await game.surviveEncounter();
          },
        ),
      );
    },
    { scope: 'worker', timeout: 300_000 },
  ],

  viewport: VIEWPORT,
  game: async ({ page }, use) => {
    const game = new Game(page);
    await game.boot();
    await use(game);
    expect(game.errors, 'console, page and soft-lock errors').toEqual([]);
  },
  revealed: async ({ game, revealSave }, use) => {
    await restore(game, revealSave);
    await use(game);
  },
  survived: async ({ game, survivalSave }, use) => {
    await restore(game, survivalSave);
    await use(game);
  },
});

export { expect };
