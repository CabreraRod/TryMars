import { expect, test } from '@playwright/test';
import { collectErrors, openGame, openTab } from './helpers.ts';

test('two groups propose, the player backs one, and it shows in the colony panel', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 5);
  await expect(page.locator('#offer')).toBeHidden();
  await page.evaluate(() => {
    const g = window.game();
    g.step();
    const s = g.state;
    // A colony in Act 2 with its people at home.
    const lander = g.lander()!;
    s.buildings.push({ ...lander, id: s.nextId++, kind: 'habitat', tx: g.cx - 5, ty: g.cy + 3, hp: 400 });
    Object.assign(s, { act: 2, crewLanded: true, tick: 12000, waveIndex: 2 });
    s.crew.colonists = 4;
    s.people.offer = { id: 'gunners', rival: 'probe', until: 12600 };
    s.people.next = 1_000_000;
    g.step();
  });
  const card = page.locator('#offer');
  await expect(card.locator('.option')).toHaveCount(2);
  await expect(card.locator('[data-project="gunners"]')).toContainText('Scientists lose trust in you');
  await expect(card.locator('[data-project="probe"]')).toContainText('Soldiers lose trust in you');
  await expect(card.locator('[data-act="answer"][data-v="0"]')).toHaveText('Neither');
  await expect(page.locator('#alerts')).toContainText('Two groups, one choice');
  await card.locator('[data-project="gunners"] [data-act="answer"]').click();
  await expect(card).toBeHidden();
  await openTab(page, 'colony');
  await expect(page.locator('#people')).toContainText('Agreed projects');
  await expect(page.locator('#people .faction')).toHaveCount(4);
  expect(await page.evaluate(() => [window.game().runs('gunners'), window.game().runs('probe')])).toEqual([true, false]);
  expect(errors).toEqual([]);
});
