import { expect, test } from '@playwright/test';
import { openGame, view } from './helpers.ts';

test('a damaged robot raises an alert card; clicking it selects the robot', async ({ page }) => {
  await openGame(page, 2);
  // Test-only state mutation: hit points are not ledger stock, so this cannot break conservation.
  const id = await page.evaluate(() => {
    const r = window.game().state.robots[0];
    r.hp = 10;
    return r.id;
  });

  const card = page.locator('#alerts .alert-card[data-kind="robotDamaged"]');
  await expect(card).toBeVisible();
  await expect(card).toContainText('Robots damaged: 1');
  await card.click();

  await expect.poll(async () => (await view(page)).selected).toEqual({ k: 'r', id });
  await expect(page.locator('#selection h3').first()).toContainText(`#${id}`);
  await expect(page.locator('#selection')).toContainText('10/80');
});

test("'.' jumps to the most urgent alert", async ({ page }) => {
  await openGame(page, 2);
  await page.evaluate(() => { window.game().state.robots[0].hp = 10; });
  await expect(page.locator('#alerts .alert-card').first()).toBeVisible();

  // Move the camera to a corner first so any jump shows up as a camera change.
  await page.locator('#map').hover({ position: { x: 5, y: 5 } });
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowUp');
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowLeft');
  const before = await view(page);
  expect([before.camX, before.camY]).toEqual([0, 0]);

  await page.keyboard.press('.');
  await expect.poll(async () => {
    const v = await view(page);
    return v.camX !== before.camX || v.camY !== before.camY || v.selected !== null;
  }).toBe(true);
});

test('clicking the minimap moves the camera; M collapses it', async ({ page }) => {
  await openGame(page, 1);
  const mm = page.locator('#minimap-canvas');
  await expect(mm).toBeVisible();
  await mm.scrollIntoViewIfNeeded();
  const before = await view(page);

  // Top-left corner of the minimap: the camera goes to the map's top-left.
  await mm.click({ position: { x: 4, y: 4 } });
  await expect.poll(async () => { const v = await view(page); return [v.camX, v.camY]; }).toEqual([0, 0]);
  expect([before.camX, before.camY]).not.toEqual([0, 0]);

  // Bottom-right corner: the camera goes to the far corner.
  const box = (await mm.boundingBox())!;
  await mm.click({ position: { x: box.width - 4, y: box.height - 4 } });
  await expect.poll(async () => (await view(page)).camX).toBeGreaterThan(before.camX);

  await page.locator('body').click({ position: { x: 1, y: 1 } }); // keyboard back on the page
  await page.keyboard.press('m');
  await expect(page.locator('#minimap')).toHaveClass(/\bcollapsed\b/);
  await expect(mm).toBeHidden();
  await expect(page.locator('#minimap .mm-toggle')).toHaveAttribute('aria-expanded', 'false');

  await page.keyboard.press('M');
  await expect(mm).toBeVisible();
  await expect(page.locator('#minimap .mm-toggle')).toHaveAttribute('aria-expanded', 'true');
});
