// Shared helpers for the browser end-to-end tests.
//
// Time is driven deterministically: every test pauses the game first, then
// advances it with game.step() inside page.evaluate instead of waiting on the
// wall clock. The page exposes two debug hooks (web/main.ts):
//   window.game() -> the live Game (engine API: state, order(), step(), hashState())
//   window.tileOnPage(tx, ty) -> page position of a tile through the 3D camera
//   window.control() -> what Mission Control is saying, has waiting and has said
//   window.view() -> a read-only copy of the camera / selection / placing mode

import { expect, type Locator, type Page } from '@playwright/test';
import type { Game } from '../engine/game.ts';
import type { View } from '../web/view.ts';

declare global {
  interface Window {
    game: () => Game;
    view: () => View;
    control: () => { current: string | null; waiting: string[]; said: string[] };
    tileOnPage: (tx: number, ty: number) => { x: number; y: number };
  }
}

/**
 * Console errors and uncaught exceptions seen by the page, for tests that assert none happened.
 * The browser's automatic /favicon.ico request is ignored: index.html declares no icon, so the
 * dev server answers 404 (cosmetic, not an app error).
 */
export function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() !== 'error' || m.location().url.endsWith('/favicon.ico')) return;
    errors.push(`${m.text()} (${m.location().url})`);
  });
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

/** Opens the game on a fixed seed, with the ship already down (no rover prologue) and the robots waiting for orders, at low graphics quality (several browsers share the machine), waits for the debug hook and pauses it. */
export async function openGame(page: Page, seed: number): Promise<void> {
  await page.goto(`/?seed=${seed}&rover=0&auto=0&quality=low`);
  await page.waitForFunction(() => typeof window.game === 'function' && typeof window.view === 'function');
  await pause(page);
}

/** Opens one of the side panel's tabs. */
export async function openTab(page: Page, id: 'plan' | 'build' | 'colony' | 'log'): Promise<void> {
  await page.locator(`#tabbtn-${id}`).click();
  await expect(page.locator(`#tab-${id}`)).toBeVisible();
}

export function speedButton(page: Page, v: 0 | 1 | 2 | 4): Locator {
  return page.locator(`#topspeed button[data-act="speed"][data-v="${v}"]`);
}

/** Clicks the pause button and waits until the speed bar shows it pressed. */
export async function pause(page: Page): Promise<void> {
  await speedButton(page, 0).click();
  await expect(speedButton(page, 0)).toHaveClass(/\bon\b/);
}

/** Advances the paused game by `n` ticks (no wall clock involved). */
export async function step(page: Page, n: number): Promise<number> {
  return page.evaluate((count) => {
    const g = window.game();
    for (let i = 0; i < count && !g.state.outcome; i++) g.step();
    return g.state.tick;
  }, n);
}

export const tick = (page: Page) => page.evaluate(() => window.game().state.tick);
export const hash = (page: Page) => page.evaluate(() => window.game().hashState());
export const view = (page: Page) => page.evaluate(() => window.view());

/**
 * A tile where `kind` can be placed, near the lander, whose centre is on screen
 * and not covered by an overlay (alerts column, minimap); with its page coordinates.
 * Goes through the page's own camera (window.tileOnPage).
 */
export async function placeableTileOnScreen(page: Page, kind: string): Promise<{ tx: number; ty: number; x: number; y: number }> {
  await page.locator('#map').scrollIntoViewIfNeeded();
  const found = await page.evaluate((kind) => {
    const g = window.game();
    const canvas = document.getElementById('map')!;
    const r = canvas.getBoundingClientRect();
    const l = g.lander()!;
    const cx = l.tx + 1;
    const cy = l.ty + 1;
    const cands: { tx: number; ty: number; d: number }[] = [];
    for (let ty = cy - 8; ty <= cy + 8; ty++) for (let tx = cx - 8; tx <= cx + 8; tx++) cands.push({ tx, ty, d: (tx - cx) ** 2 + (ty - cy) ** 2 });
    cands.sort((a, b) => a.d - b.d || a.ty - b.ty || a.tx - b.tx);
    for (const c of cands) {
      if (g.canPlace(kind as never, c.tx, c.ty) !== null) continue;
      const { x, y } = window.tileOnPage(c.tx, c.ty);
      if (x < r.left + 2 || y < r.top + 2 || x > r.right - 2 || y > r.bottom - 2) continue;
      if (document.elementFromPoint(x, y) !== canvas) continue;
      return { tx: c.tx, ty: c.ty, x, y };
    }
    return null;
  }, kind);
  expect(found, `no placeable ${kind} tile on screen`).not.toBeNull();
  return found!;
}
