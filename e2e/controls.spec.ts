import { expect, test } from '@playwright/test';
import { openGame, speedButton, tick } from './helpers.ts';

test('Space toggles pause and the speed buttons set the speed', async ({ page }) => {
  await openGame(page, 1);
  // Paused: the clock does not move.
  const t0 = await tick(page);
  await page.waitForTimeout(300);
  expect(await tick(page)).toBe(t0);

  await page.keyboard.press('Space');
  await expect(speedButton(page, 1)).toHaveClass(/\bon\b/);
  await expect(speedButton(page, 0)).not.toHaveClass(/\bon\b/);
  await expect.poll(() => tick(page)).toBeGreaterThan(t0);

  await page.keyboard.press('Space');
  await expect(speedButton(page, 0)).toHaveClass(/\bon\b/);

  for (const v of [2, 4, 1, 0] as const) {
    await speedButton(page, v).click();
    await expect(speedButton(page, v)).toHaveClass(/\bon\b/);
    await expect(page.locator('#topspeed button.on')).toHaveCount(1);
  }
});

test('Space on a focused button presses the button instead of toggling pause', async ({ page }) => {
  await openGame(page, 1);
  // Focus the 2x button from the keyboard and press Space on it: it sets 2x, it does not unpause to 1x.
  await speedButton(page, 2).focus();
  await page.keyboard.press('Space');
  await expect(speedButton(page, 2)).toHaveClass(/\bon\b/);
  await expect(page.locator('#topspeed button.on')).toHaveCount(1);

  // Back to paused, then Space on a focused Save button saves (notice) and leaves the game paused.
  await speedButton(page, 0).click();
  await page.locator('button[data-act="save"]').focus();
  await page.keyboard.press('Space');
  await expect(page.locator('#notice')).toContainText('Saved');
  await expect(speedButton(page, 0)).toHaveClass(/\bon\b/);
});

test('dragging the map pans it and keeps the grabbed ground under the cursor', async ({ page }) => {
  await openGame(page, 1);
  await page.locator('#map').scrollIntoViewIfNeeded();
  const at = () => page.evaluate(() => { const l = window.game().lander()!; return window.tileOnPage(l.tx, l.ty); });
  const from = await at();
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + 50, from.y + 35, { steps: 4 });
  await page.mouse.up();
  const to = await at();
  // The ground has relief, so allow a few pixels.
  expect(Math.abs(to.x - from.x - 50)).toBeLessThan(6);
  expect(Math.abs(to.y - from.y - 35)).toBeLessThan(6);
  // A drag is not a click: nothing got selected.
  expect(await page.evaluate(() => window.view().selected)).toBeNull();
});
