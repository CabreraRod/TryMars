import { expect, test } from '@playwright/test';
import { openGame, placeableTileOnScreen, view } from './helpers.ts';

const solarButton = (page: import('@playwright/test').Page) => page.locator('#build button[data-act="place"][data-k="solar"]');

test('key 1 then a click on an explored tile places a solar site', async ({ page }) => {
  await openGame(page, 1);
  const before = await page.evaluate(() => window.game().state.buildings.length);

  await page.keyboard.press('1');
  await expect.poll(async () => (await view(page)).placing).toBe('solar');
  await expect(solarButton(page)).toHaveClass(/\bon\b/);

  const t = await placeableTileOnScreen(page, 'solar');
  await page.mouse.click(t.x, t.y);

  // The order is queued and applied on the next tick.
  await page.evaluate(() => window.game().step());
  const site = await page.evaluate(({ tx, ty }) => {
    const b = window.game().state.buildings.find((x) => x.tx === tx && x.ty === ty);
    return b ? { kind: b.kind, built: b.built } : null;
  }, t);
  expect(site).toEqual({ kind: 'solar', built: false });
  expect(await page.evaluate(() => window.game().state.buildings.length)).toBe(before + 1);
  // A plain click (no Shift) leaves placing mode.
  expect((await view(page)).placing).toBeNull();
});

test('right-click and Esc cancel placing mode', async ({ page }) => {
  await openGame(page, 1);
  const map = page.locator('#map');

  await page.keyboard.press('1');
  await expect.poll(async () => (await view(page)).placing).toBe('solar');
  await map.click({ button: 'right' });
  await expect.poll(async () => (await view(page)).placing).toBeNull();
  await expect(solarButton(page)).not.toHaveClass(/\bon\b/);

  await page.keyboard.press('1');
  await expect.poll(async () => (await view(page)).placing).toBe('solar');
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await view(page)).placing).toBeNull();

  // Neither cancel placed anything.
  await page.evaluate(() => window.game().step());
  expect(await page.evaluate(() => window.game().state.buildings.filter((b) => !b.built).length)).toBe(0);
});

test('dragging with the berm draws a line of segments and leaves the camera alone', async ({ page }) => {
  await openGame(page, 1);
  await page.locator('#map').scrollIntoViewIfNeeded();
  await page.keyboard.press('b');
  await expect.poll(async () => (await view(page)).placing).toBe('berm');
  const before = await view(page);
  const [from, to] = await page.evaluate(() => [window.tileOnPage(22, 27), window.tileOnPage(25, 27)]);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await page.mouse.up();
  await page.evaluate(() => window.game().step());
  const berms = await page.evaluate(() => window.game().state.buildings.filter((b) => b.kind === 'berm').map((b) => [b.tx, b.ty]));
  expect(berms).toEqual([[22, 27], [23, 27], [24, 27], [25, 27]]);
  const after = await view(page);
  expect([after.camX, after.camY]).toEqual([before.camX, before.camY]);
  await page.keyboard.press('Escape');
  expect((await view(page)).placing).toBeNull();
});
