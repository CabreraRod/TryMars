import { expect, test } from '@playwright/test';
import { collectErrors, pause, view } from './helpers.ts';

/** The normal start, rover included (openGame skips it). */
async function openWithRover(page: import('@playwright/test').Page, seed: number) {
  await page.goto(`/?seed=${seed}&quality=low`);
  await page.waitForFunction(() => typeof window.game === 'function' && typeof window.view === 'function');
  await pause(page);
}

test('a click drives the rover; nothing can be built yet', async ({ page }) => {
  const errors = collectErrors(page);
  await openWithRover(page, 3);
  await expect(page.locator('#act')).toHaveText('Landing');
  await expect(page.locator('#build button[data-act="place"]')).toHaveCount(0);
  await expect(page.locator('#colony')).toBeHidden();
  await expect(page.locator('button[data-act="autosite"]')).toBeDisabled();

  await page.locator('#map').scrollIntoViewIfNeeded();
  const at = await page.evaluate(() => window.tileOnPage(24, 21));
  await page.mouse.click(at.x, at.y);
  const y0 = await page.evaluate(() => window.game().state.rover!.y);
  await page.evaluate(() => { for (let i = 0; i < 5; i++) window.game().step(); });
  expect(await page.evaluate(() => window.game().state.rover!.y)).toBeLessThan(y0);

  await page.keyboard.press('1');
  expect((await view(page)).placing).toBeNull();
  expect(errors).toEqual([]);
});

test('choosing a site brings the ship down there, then a robot can buy an upgrade', async ({ page }) => {
  await openWithRover(page, 3);
  // Survey west of the centre, where seed 3 has its mountain.
  await page.evaluate(() => {
    const g = window.game();
    for (const [tx, ty] of [[12, 20], [11, 15], [14, 24]]) {
      g.order({ type: 'rover', tx, ty });
      for (let i = 0; i < 70; i++) g.step();
    }
  });
  await page.locator('button[data-act="siting"]').click();
  await expect(page.locator('button[data-act="siting"]')).toHaveClass(/\bon\b/);
  await page.keyboard.press('Escape');
  await expect(page.locator('button[data-act="siting"]')).not.toHaveClass(/\bon\b/);

  const site = await page.evaluate(() => window.game().bestSite());
  expect(site).not.toBeNull();
  await page.locator('button[data-act="autosite"]').click();
  await expect(page.locator('#topinfo')).toContainText('descending');
  await page.evaluate(() => { const g = window.game(); for (let i = 0; i < 200 && g.state.act === 0; i++) g.step(); });
  await expect(page.locator('#act')).toHaveText('Act 1');
  expect(await page.evaluate(() => window.game().state.site)).toEqual(site);
  await expect(page.locator('#robots button[data-act="selrobot"]')).toHaveCount(4);

  await page.locator('#robots button[data-act="selrobot"]').first().click();
  await page.locator('#selection button[data-act="fit"][data-t="mining"]').click();
  await page.evaluate(() => { for (let i = 0; i < 100; i++) window.game().step(); });
  await expect(page.locator('#selection button[data-act="fit"][data-t="mining"]')).toContainText('Fitted');
});

test('the rover can be skipped', async ({ page }) => {
  await openWithRover(page, 4);
  await page.locator('button[data-act="skiprover"]').click();
  await expect(page.locator('#act')).toHaveText('Act 1');
  await expect(page).toHaveURL(/rover=0/);
});
