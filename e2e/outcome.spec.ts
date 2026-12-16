import { expect, test } from '@playwright/test';
import { openGame, step, tick } from './helpers.ts';

test('an idle colony loses; the overlay offers Retry and New map; Retry restarts the seed', async ({ page }) => {
  test.slow(); // ~11 sols of simulation
  await openGame(page, 5);

  // No orders at all: step in chunks until the match ends (the habitat never gets built).
  let outcome: string | null = null;
  for (let i = 0; i < 30 && !outcome; i++) {
    await step(page, 1000);
    outcome = await page.evaluate(() => window.game().state.outcome);
  }
  expect(outcome).toBe('lost');

  const overlay = page.locator('#overlay');
  await expect(overlay).toBeVisible();
  await expect(overlay.locator('h2')).toHaveText('Mission failed');
  await expect(overlay.locator('button[data-act="retry"]')).toBeVisible();
  await expect(overlay.locator('button[data-act="new"]')).toBeVisible();

  await overlay.locator('button[data-act="retry"]').click();
  await expect(overlay).toBeHidden();
  // Retry restarts at 1x; pause again before reading the clock.
  await page.locator('#topspeed button[data-v="0"]').click();
  expect(await page.evaluate(() => window.game().state.seed)).toBe(5);
  expect(await page.evaluate(() => window.game().state.outcome)).toBeNull();
  expect(await tick(page)).toBeLessThan(50); // 0 plus at most a few ticks before the pause click landed
  await expect(page).toHaveURL(/\?seed=5&rover=0$/);
});
