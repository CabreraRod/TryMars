import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openGame } from './helpers.ts';

/**
 * Known serious violations, found when this suite was added. They are real and
 * reported, not silenced: each is listed here by rule and selector, the test
 * fails on anything else, and it also fails once a listed one is fixed so the
 * entry gets removed. Fix them in web/ and delete the entry.
 *
 * None at the moment: the locked-operation contrast and the minimap toggle's
 * label (both found when this suite was added) are fixed.
 */
const KNOWN: { rule: string; selector: RegExp }[] = [];

test('title screen has no serious or critical axe violations', async ({ page }) => {
  await page.goto('/?seed=1&quality=low');
  await expect(page.locator('#title [data-act="begin"]')).toBeFocused();
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).exclude('#map').analyze();
  const found = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(', ')}`);
  expect(found).toEqual([]);
});

test('main page has no new serious or critical axe violations', async ({ page }, info) => {
  await openGame(page, 1);
  await expect(page.locator('#objectives .op').first()).toBeVisible();
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .exclude('#map') // the game board is a canvas; its contents are not in the DOM
    .analyze();
  await info.attach('axe-results.json', { body: JSON.stringify(results.violations, null, 2), contentType: 'application/json' });

  const found = results.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .flatMap((v) => v.nodes.map((n) => ({ rule: v.id, impact: v.impact, selector: n.target.join(' '), help: v.help })));
  const isKnown = (f: { rule: string; selector: string }) => KNOWN.some((k) => k.rule === f.rule && k.selector.test(f.selector));

  for (const k of KNOWN.filter((k) => found.some((f) => f.rule === k.rule && k.selector.test(f.selector)))) {
    info.annotations.push({ type: 'known a11y issue', description: `${k.rule} on ${k.selector}` });
  }
  const unexpected = found.filter((f) => !isKnown(f)).map((f) => `${f.impact} ${f.rule} at ${f.selector}: ${f.help}`);
  expect(unexpected, unexpected.join('\n')).toEqual([]);

  const fixed = KNOWN.filter((k) => !found.some((f) => f.rule === k.rule && k.selector.test(f.selector)));
  expect(fixed.map((k) => k.rule), 'known issue no longer reported: remove it from KNOWN').toEqual([]);
});
