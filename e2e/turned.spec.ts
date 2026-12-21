import { expect, test } from '@playwright/test';
import { collectErrors, openTab, pause } from './helpers.ts';

test('the robot that came back walks off on its own, and the evidence panel says so', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?seed=5&rover=0&quality=low');
  await page.waitForFunction(() => typeof window.game === 'function');
  await pause(page);
  await openTab(page, 'log');
  // The robots run the colony; one goes missing, is found and mended, and then strays.
  const strays = await page.evaluate(() => {
    const g = window.game();
    while (g.state.tick < 9900 && !g.state.stats.strays) g.step();
    return g.state.stats.strays;
  });
  expect(strays).toBeGreaterThan(0);
  await expect(page.locator('#journal')).toContainText('It goes back');
  // It stacks its stones where it stops.
  const cairns = await page.evaluate(() => { const g = window.game(); for (let i = 0; i < 300 && !g.state.cairns.length; i++) g.step(); return g.state.cairns.length; });
  expect(cairns).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});
