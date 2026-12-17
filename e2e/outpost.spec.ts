import { expect, test } from '@playwright/test';
import { collectErrors, openGame, view } from './helpers.ts';

test('an outpost shows its supplies, and an alert once it is cut off', async ({ page }) => {
  const errors = collectErrors(page);
  await openGame(page, 1);
  // Test-only shortcut to Act 2 on a surveyed map.
  const tile = await page.evaluate(() => {
    const g = window.game();
    g.state.act = 2;
    g.state.explored.fill(1);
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
