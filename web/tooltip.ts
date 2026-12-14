// Hover tooltip for the map: what is under the cursor, in words.

import { BUILDINGS, MAP_H, MAP_W, ROBOT_HP, ROBOT_NAMES, TILE } from '../engine/constants.ts';
import type { Game } from '../engine/game.ts';
import { esc, taskText } from './format.ts';
import { PX } from './render.ts';

/** Pick radius for robots and aliens, centi-tiles (same as click selection). */
export const PICK_R = 70;

/** HTML for the thing at map pixel (x, y), or '' when there is nothing to say. */
export function tooltipHtml(g: Game, mx: number, my: number): string {
  const x = (mx * TILE) / PX;
  const y = (my * TILE) / PX;
  const tx = Math.floor(mx / PX);
  const ty = Math.floor(my / PX);
  if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return '';
  const near = <T extends { x: number; y: number }>(list: T[]): T | undefined => {
    let best: T | undefined;
    let bd = PICK_R * PICK_R;
    for (const e of list) {
      const d = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  };

  const r = near(g.state.robots);
  if (r) {
    return `<b>${ROBOT_NAMES[r.kind]} #${r.id}</b>${r.armed ? ' · armed' : ''}
      <div>Battery ${g.batteryPct(r)}% · HP ${r.hp}/${ROBOT_HP}</div>
      <div class="tt-muted">${esc(taskText(g, r))}</div>`;
  }
  const a = near(g.state.aliens);
  if (a) return `<b>${a.arrival ? 'Large alien' : 'Alien'}</b><div>HP ${a.hp}/${a.maxHp}</div>`;

  const b = g.occupied(tx, ty);
  const ice = g.isIce(tx, ty);
  if (b) {
    const sp = BUILDINGS[b.kind];
    let html = `<b>${esc(sp.name)}</b>`;
    if (!b.built) {
      html += `<div>Site · parts ${b.partsDelivered}/${sp.parts} · assembly ${Math.floor((b.progress * 100) / sp.buildTicks)}%</div>`;
    } else if (sp.power > 0) {
      const st = !b.enabled
        ? '⏻ Switched off'
        : b.powered
          ? '⚡ Powered'
          : sp.recipe && b.work === 0
            ? '◌ Idle: no power or no input'
            : '⚠ Unpowered';
      html += `<div>${st}</div>`;
    } else if (sp.solar) {
      html += `<div>Generator</div>`;
    }
    html += `<div>HP ${b.hp}/${sp.hp}</div>`;
    if (ice) html += `<div class="tt-muted">On an ice deposit</div>`;
    return html;
  }
  if (ice) return `<b>Ice deposit</b><div class="tt-muted">A miner can dig ice here for a water plant.</div>`;
  return '';
}
