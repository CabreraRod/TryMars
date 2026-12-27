import { expect, test } from '@playwright/test';
import { collectErrors, openGame, openTab } from './helpers.ts';

test('the ground opens, the player chooses what to do, and the ending is shown', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 5);
  await expect(page.locator('#truth')).toBeHidden();
  await page.evaluate(() => {
    const g = window.game();
    g.step();
    const s = g.state;
    // The second crew is safe: Act 3 begins on the next tick.
    const lander = g.lander()!;
    lander.hp = 1_000_000;
    s.buildings.push({ ...lander, id: s.nextId++, kind: 'habitat', tx: g.cx - 5, ty: g.cy + 3 });
    Object.assign(s, { act: 2, crewLanded: true, ship2Landed: true, tick: 21_001, waveIndex: 99 });
    s.crew.colonists = 8;
    g.step();
    s.people.next = 1_000_000;
  });
  const card = page.locator('#truth');
  await expect(page.locator('#act')).toHaveText('Act 3');
  await expect(card).toContainText('Under Mars');
  await expect(card.locator('[data-act="goto"]')).toHaveCount(3);
  await expect(card.locator('.path')).toHaveCount(0); // nothing to choose until somebody has listened
  await expect(page.locator('#alerts')).toContainText('Something is waking');

  await page.evaluate(() => { for (const o of window.game().state.truth.openings) o.heard = true; });
  await expect(card.locator('.path')).toHaveCount(3);
  await expect(card.locator('[data-path="conquest"]')).toContainText('Soldiers');
  await card.locator('[data-path="coexistence"] [data-act="path"]').click();
  await expect(card.locator('.path')).toHaveCount(0);
  await expect(card).toContainText('Live beside them');
  expect(await page.evaluate(() => window.game().state.truth.path)).toBe('coexistence');
  await openTab(page, 'log');
  await expect(page.locator('#journal')).toContainText('What the burrows are for');

  await page.evaluate(() => {
    const g = window.game();
    for (const o of g.state.truth.openings) o.given = 1000;
    g.state.truth.hold = g.state.tick;
    g.step();
  });
  await expect(page.locator('#overlay h2')).toHaveText('Coexistence');
  await expect(page.locator('#overlay')).toContainText('Live beside them');
  expect(errors).toEqual([]);
});
