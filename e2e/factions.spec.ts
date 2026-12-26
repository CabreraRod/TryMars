import { expect, test } from '@playwright/test';
import { collectErrors, openGame, openTab } from './helpers.ts';

test('a group of colonists proposes a project, the player agrees, and it shows in the colony panel', async ({ page }) => {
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
    s.people.offer = { id: 'gunners', until: 12600 };
    s.people.next = 1_000_000;
    g.step();
  });
  const card = page.locator('#offer');
  await expect(card).toContainText('Soldiers: people at the turrets');
  await expect(card).toContainText('Scientists'); // who is against it
  await expect(page.locator('#alerts')).toContainText('Soldiers: a proposal');
  await card.locator('[data-act="answer"][data-v="1"]').click();
  await expect(card).toBeHidden();
  await openTab(page, 'colony');
  await expect(page.locator('#people')).toContainText('Agreed projects');
  await expect(page.locator('#people .faction')).toHaveCount(4);
  expect(await page.evaluate(() => window.game().runs('gunners'))).toBe(true);
  expect(errors).toEqual([]);
});
