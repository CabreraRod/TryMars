import { expect, test } from '@playwright/test';
import { collectErrors, openGame, view } from './helpers.ts';

test('an outpost shows its supplies, and an alert once it is cut off', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 1);
  // Test-only shortcut to Act 2 on a surveyed map.
  const tile = await page.evaluate(() => {
    const g = window.game();
    g.state.act = 2;
    g.state.explored.fill(1); g.state.iceFound = g.world.iceClusters.map((_, n) => n);
    const t = g.world.iceTiles.find((x) => g.canPlace('outpost', x.tx, x.ty) === null)!;
    g.order({ type: 'priority', category: 'haul', value: 0 });
    g.order({ type: 'place', kind: 'outpost', tx: t.tx, ty: t.ty });
    g.step();
    const b = g.occupied(t.tx, t.ty)!;
    b.built = true;
    g.ledger.post('parts', 'earth', 'b' + b.id, 3);
    return t;
  });
  await page.keyboard.press('o');
  await expect.poll(async () => (await view(page)).placing).toBe('outpost');
  await page.keyboard.press('Escape');

  const card = page.locator('#alerts .alert-card[data-kind="outpostCut"]');
  await expect(card).toHaveCount(0);
  await page.evaluate(({ tx, ty }) => { const g = window.game(); const b = g.occupied(tx, ty)!; g.ledger.post('parts', 'b' + b.id, 'embodied', 3); g.step(); }, tile);
  await expect(card).toBeVisible();
  await card.click();
  await expect(page.locator('#selection h3').first()).toHaveText('Outpost');
  await expect(page.locator('#selection')).toContainText('Stopped: no supplies');
  expect(errors).toEqual([]);
});

test('tremors and an open tunnel show up as alerts', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 1);
  await page.evaluate(() => {
    const g = window.game();
    g.state.explored.fill(1);
    g.state.mouths.push({ id: 9001, nest: g.state.nests[0].id, tx: 30, ty: 30, opens: g.state.tick + 300, filled: 0 });
  });
  const tremors = page.locator('#alerts .alert-card[data-kind="tremors"]');
  const open = page.locator('#alerts .alert-card[data-kind="tunnel"]');
  await expect(tremors).toBeVisible();
  await expect(open).toHaveCount(0);
  await page.evaluate(() => { window.game().state.mouths[0].opens = window.game().state.tick; });
  await expect(open).toBeVisible();
  await expect(tremors).toHaveCount(0);
  expect(errors).toEqual([]);
});
