import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { openGame } from './helpers.ts';

/**
 * Known serious violations, found when this suite was added. They are real and
 * reported, not silenced: each is listed here by rule and selector, the test
 * fails on anything else, and it also fails once a listed one is fixed so the
 * entry gets removed. Fix them in web/ and delete the entry.
 *
 * - color-contrast on locked operations (`.op.locked { opacity: 0.5 }` in
 *   web/style.css): text drops to 2.5–4.3:1 against the panel (AA needs 4.5:1).
 * - label-content-name-mismatch on the minimap toggle (web/minimap.ts): visible
 *   text "Map ▾" is not part of its aria-label "Hide the minimap (M)" (WCAG 2.5.3).
 */
const KNOWN: { rule: string; selector: RegExp }[] = [
  { rule: 'color-contrast', selector: /^\.locked\.op/ },
  { rule: 'label-content-name-mismatch', selector: /^\.mm-toggle$/ },
];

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
