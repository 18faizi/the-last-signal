import { expect, test } from '@playwright/test';

test('the production build starts a new game and exposes no test surface', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto('/');
  await expect(page.locator('#loading-root')).toBeHidden({ timeout: 40_000 });
  await expect(page.locator('#fatal-error-root')).toBeHidden();

  const start = page.locator('#game-start-overlay');
  await expect(start).toContainText('CLICK ANYWHERE OR PRESS SPACE TO BEGIN');
  await page.keyboard.press('Space');
  await expect(start).toBeHidden();
  await expect(page.locator('#objective-hud')).toContainText('Reach the Station Perimeter');

  // Neither the test bridge nor any of its save/ending helpers ship.
  const globals = await page.evaluate(() =>
    Object.keys(window).filter((name) => name.startsWith('__TLS_TEST')),
  );
  expect(globals).toEqual([]);
  // Developer shortcuts are inert.
  await page.keyboard.press('F1');
  await expect(page.locator('#threat-debug-overlay')).toHaveCount(0);

  expect(errors).toEqual([]);
});
