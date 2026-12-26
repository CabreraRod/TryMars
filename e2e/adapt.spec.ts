import { expect, test } from '@playwright/test';
import { collectErrors, openTab, pause } from './helpers.ts';

test('in Act 2 the burrows learn, and the screen says what they learned and what to do', async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto('/?seed=5&rover=0&quality=low');
  await page.waitForFunction(() => typeof window.game === 'function');
  await pause(page);
  await openTab(page, 'log');
  await expect(page.locator('#journal')).not.toContainText('They are watching how we live');
  // The end of a sol in Act 2, with a sol of turret kills behind it.
  const habit = await page.evaluate(() => {
    const g = window.game();
    g.step();
    Object.assign(g.state, { act: 2, crewLanded: true, tick: 12000 });
    g.state.learned.seen.turrets = 400;
    g.step();
    return g.state.learned.habit;
  });
  expect(habit).toBe('turrets');
  await expect(page.locator('#journal')).toContainText('They are watching how we live');
  await expect(page.locator('#alerts')).toContainText('They have learned your turrets');
  expect(errors).toEqual([]);
});
