import { readFile, writeFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { hash, openGame, step, tick } from './helpers.ts';

test('quick save and load round-trip the match', async ({ page }) => {
  await openGame(page, 3);
  await step(page, 150);
  const saved = { tick: await tick(page), hash: await hash(page) };

  await page.locator('button[data-act="save"]').click();
  await expect(page.locator('#notice')).toContainText('Saved at sol');

  await step(page, 200);
  expect(await tick(page)).toBe(saved.tick + 200);

  await page.locator('button[data-act="load"]').click();
  await expect(page.locator('#notice')).toContainText('Loaded quick save');
  expect(await tick(page)).toBe(saved.tick);
  expect(await hash(page)).toBe(saved.hash);
});

test('Load with no quick save explains it', async ({ page }) => {
  await openGame(page, 3);
  await page.locator('button[data-act="load"]').click();
  await expect(page.locator('#notice')).toHaveText('No quick save found.');
  await expect(page.locator('#notice')).toHaveClass(/\bbad\b/);
});

test('export downloads a save file and import restores it', async ({ page }, info) => {
  await openGame(page, 4);
  await step(page, 120);
  const saved = { tick: await tick(page), hash: await hash(page) };

  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('button[data-act="export"]').click()]);
  expect(download.suggestedFilename()).toMatch(/^mars-colony-seed4-sol\d+\.json$/);
  const file = info.outputPath('export.json');
  await download.saveAs(file);
  const json = JSON.parse(await readFile(file, 'utf8'));
  expect(json.format).toBe('mars-colony-save');
  expect(json.seed).toBe(4);

  await step(page, 300);
  expect(await hash(page)).not.toBe(saved.hash);

  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('button[data-act="import"]').click()]);
  await chooser.setFiles(file);
  await expect(page.locator('#notice')).toContainText('Loaded file');
  expect(await tick(page)).toBe(saved.tick);
  expect(await hash(page)).toBe(saved.hash);
});

test('importing a file that is not a save shows an error and keeps the match', async ({ page }, info) => {
  await openGame(page, 4);
  await step(page, 50);
  const before = await hash(page);

  const bad = info.outputPath('not-a-save.json');
  await writeFile(bad, JSON.stringify({ format: 'something-else', hello: 1 }));
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('button[data-act="import"]').click()]);
  await chooser.setFiles(bad);
  await expect(page.locator('#notice')).toHaveText('That file is not a valid Mars Colony save.');
  await expect(page.locator('#notice')).toHaveClass(/\bbad\b/);
  expect(await hash(page)).toBe(before);
});
