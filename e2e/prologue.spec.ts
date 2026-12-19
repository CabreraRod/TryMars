import { expect, test } from '@playwright/test';
import { collectErrors, pause, view } from './helpers.ts';

/** The normal start, rover included (openGame skips it), past the title and the landing scene, seen from above. */
async function openWithRover(page: import('@playwright/test').Page, seed: number) {
  await page.goto(`/?seed=${seed}&quality=low&intro=0`);
  await page.waitForFunction(() => typeof window.game === 'function' && typeof window.view === 'function');
  await pause(page);
  await page.keyboard.press('v');
  expect((await view(page)).chase).toBe(false);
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

test('title, landing with the voice over, then the rover', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?seed=3&quality=low');
  const begin = page.locator('#title [data-act="begin"]');
  await expect(begin).toBeFocused();
  const t0 = await page.evaluate(() => window.game().state.tick);

  // The voice can be changed before starting, and the choice is kept.
  await page.locator('#title [data-v="es"]').click();
  await expect(page.locator('#title-line')).toHaveAttribute('lang', 'es');
  await begin.click();
  await expect(page.locator('#title')).toBeHidden();
  await expect(page.locator('#mc-text')).toContainText('centro de control', { timeout: 10_000 });
  await expect(page.locator('#side')).toBeHidden();
  expect(await page.evaluate(() => window.game().state.tick)).toBe(t0); // the match waits

  await page.keyboard.press('Escape');
  await pause(page);
  const v = await view(page);
  expect(v.intro).toBeNull();
  expect(v.chase).toBe(true);
  await expect(page.locator('#mc-text')).toContainText('haces de luz');
  await expect(page.locator('#opt-voice')).toHaveValue(/^es/);
  await page.locator('#control button[data-act="skipline"]').click();
  await expect.poll(() => page.evaluate(() => window.control().current)).not.toBe('sites');
  expect(errors).toEqual([]);
});

test('the arrow keys drive the rover from behind, and a site is judged on arrival', async ({ page }) => {
  await page.goto('/?seed=3&quality=low&intro=0');
  await page.waitForFunction(() => typeof window.view === 'function');
  const rover = () => page.evaluate(() => { const v = window.game().state.rover!; return { x: v.x, y: v.y }; });
  const a = await rover();
  await page.keyboard.down('ArrowUp');
  await expect.poll(async () => { const b = await rover(); return Math.hypot(b.x - a.x, b.y - a.y); }, { timeout: 15_000 }).toBeGreaterThan(150);
  await page.keyboard.up('ArrowUp');
  const yaw = (await view(page)).yaw;
  await page.keyboard.down('ArrowLeft');
  await expect.poll(async () => (await view(page)).yaw, { timeout: 15_000 }).toBeGreaterThan(yaw);
  await page.keyboard.up('ArrowLeft');

  await pause(page);
  await page.locator('[data-act="gosite"][data-i="0"]').click();
  await page.evaluate(() => { const g = window.game(); for (let i = 0; i < 200 && !g.state.candidates[0].verdict; i++) g.step(); });
  await expect(page.locator('#build .site').first()).toContainText('Fit to land');
  await page.locator('[data-act="landsite"][data-i="0"]').click();
  await expect(page.locator('#topinfo')).toContainText('descending');
  expect((await view(page)).chase).toBe(false);
});

test('the missing robot: alert, evidence panel, and the rover finds it', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?seed=3&rover=0&quality=low');
  await page.waitForFunction(() => typeof window.game === 'function');
  await pause(page);
  await expect(page.locator('#topinfo')).toContainText('Unexplained activity');
  await expect(page.locator('#journal')).toBeHidden();
  // The scripted colony plays until one of its robots does not come back.
  await page.evaluate(async () => {
    const g = window.game();
    const path = '/cli/strategies.ts';
    const play = (await import(/* @vite-ignore */ path)).careful(g);
    while (g.state.tick < 7000 && !g.state.missing) { for (const o of play(g)) g.order(o); g.step(); }
  });
  await expect(page.locator('#journal')).toContainText('is missing');
  await expect(page.locator('#alerts')).toContainText('is not answering');
  await expect(page.locator('#goal')).toContainText(/Find robot #\d+/);
  await page.evaluate(() => { const g = window.game(); for (let i = 0; i < 4000 && g.state.missing; i++) g.step(); });
  await expect(page.locator('#journal')).toContainText('opened');
  expect(errors).toEqual([]);
});
