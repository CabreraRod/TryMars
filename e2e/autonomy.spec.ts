import { expect, test } from '@playwright/test';
import { collectErrors, openTab, pause, step } from './helpers.ts';

/** The game as it starts for a player, robots in charge, with the ship already down. */
async function openAutonomous(page: import('@playwright/test').Page, seed: number) {
  await page.goto(`/?seed=${seed}&rover=0&quality=low`);
  await page.waitForFunction(() => typeof window.game === 'function');
  await pause(page);
}

test('the robots build on their own, say why, and take a no', async ({ page }) => {
  const errors = collectErrors(page);
  await openAutonomous(page, 5);
  await step(page, 60);
  const plan = page.locator('#auto');
  await expect(plan).toContainText('What the robots are doing');
  await expect(plan.locator('.intent').first()).toContainText('Nothing works without power');
  const n = await page.evaluate(() => window.game().state.buildings.length);
  expect(n).toBeGreaterThan(2);
  await plan.locator('button[data-act="cancel"]').first().click();
  await expect.poll(() => page.evaluate(() => window.game().state.auto.vetoes.length)).toBe(1);

  await plan.locator('[data-v="defence"]').click();
  await expect(plan.locator('[data-v="defence"]')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => window.game().state.auto.focus)).toBe('defence');
  await plan.locator('[data-act="auto"]').click();
  await expect(plan).toContainText('The robots wait for you');
  expect(await page.evaluate(() => window.game().state.auto.on)).toBe(false);
  expect(errors).toEqual([]);
});

test('a sign is sampled, analysed at the lander, and only then known', async ({ page }) => {
  await openAutonomous(page, 5);
  await page.evaluate(() => { const g = window.game(); for (let i = 0; i < 2000 && !g.state.prospects.some((p) => p.seen && p.status === 'new'); i++) g.step(); });
  const button = page.locator('#signs button[data-act="sample"]').first();
  await expect(button).toBeVisible();
  const id = Number(await button.getAttribute('data-id'));
  await button.click();
  expect(await page.evaluate((id) => window.game().state.prospects.find((p) => p.id === id)!.first, id)).toBe(true);
  await page.evaluate((id) => { const g = window.game(); const p = g.state.prospects.find((x) => x.id === id)!; for (let i = 0; i < 3000 && p.status !== 'done'; i++) g.step(); }, id);
  await expect(page.locator('#signs')).toContainText('Proved so far');
  await openTab(page, 'log');
  await expect(page.locator('#log')).toContainText('Core analysed');
});

test('the tabs switch panels, and a selection shows above them', async ({ page }) => {
  await openAutonomous(page, 5);
  await expect(page.locator('#selection')).toBeHidden();
  for (const id of ['build', 'colony', 'log', 'plan'] as const) await openTab(page, id);
  await expect(page.locator('#tab-build')).toBeHidden();
  await page.locator('#robots button[data-act="selrobot"]').first().click();
  await expect(page.locator('#selection h3').first()).toContainText('Robot #');
  await expect(page.locator('#stocks')).toContainText('Parts at the lander');
});
