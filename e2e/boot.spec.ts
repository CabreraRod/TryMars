import { expect, test } from '@playwright/test';
import { collectErrors, openGame, openTab } from './helpers.ts';

test('boots with no console errors and shows the HUD', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 1);

  const top = page.locator('#topinfo');
  await expect(top).toContainText('Sol');
  await expect(top).toContainText('Unexplained activity');
  await expect(top).toContainText('Seed 1');

  const ops = page.locator('#objectives');
  await expect(ops.locator('h3')).toHaveText('Operations');
  await expect.poll(() => ops.locator('.op').count()).toBeGreaterThanOrEqual(3);
  await expect(ops.locator('.op-num').first()).toHaveText(/^\d+$/);

  await expect(page.locator('#map')).toBeVisible();
  await expect(page.locator('#minimap-canvas')).toBeVisible();
  await openTab(page, 'build');
  await expect(page.locator('#build button[data-act="place"]').first()).toBeVisible();

  expect(errors).toEqual([]);
});
