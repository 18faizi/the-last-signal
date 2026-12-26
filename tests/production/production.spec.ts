import { devices, expect, test } from '@playwright/test';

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

test.describe('on a phone', () => {
  const { userAgent, isMobile, hasTouch } = devices['iPhone 15 landscape'];
  test.use({
    userAgent,
    deviceScaleFactor: 1, // drawn in software here, and 3 is far too slow
    isMobile,
    hasTouch,
    viewport: { width: 734, height: 300 },
  });

  test('a tap starts the game and the thumb stick reaches the gate', async ({ page }) => {
    test.setTimeout(120_000);
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    const art: string[] = [];
    page.on('request', (request) => {
      if (/\/art\/.*\.(glb|webp)/.test(request.url())) art.push(request.url());
    });
    await page.goto('/');
    await expect(page.locator('#loading-root')).toBeHidden({ timeout: 40_000 });
    expect(art.filter((url) => !url.includes('/art/lite/'))).toEqual([]);

    const start = page.locator('#game-start-overlay');
    await expect(start).toContainText('TAP ANYWHERE TO BEGIN');
    await expect(page.locator('.touch-stick')).toBeHidden();
    await start.tap();
    await expect(start).toHaveCount(0);
    await expect(page.locator('.touch-stick')).toBeVisible();
    await expect(page.locator('#pointer-lock-prompt')).toHaveCount(0);

    const session = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x?: number, y?: number) =>
      session.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: x === undefined || y === undefined ? [] : [{ id: 1, x, y }],
      });
    // Turn to face along the road, a little left of the barrier arm, then walk it.
    await touch('touchStart', 330, 130);
    for (let x = 340; x <= 606; x += 7) await touch('touchMove', x, 130);
    await touch('touchEnd');
    await touch('touchStart', 90, 220);
    await touch('touchMove', 90, 160);
    await expect(page.locator('#objective-hud')).not.toContainText('Reach the Station Perimeter', {
      timeout: 60_000,
    });
    await touch('touchEnd');
    expect(errors).toEqual([]);
  });
});
