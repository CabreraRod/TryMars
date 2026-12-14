// A scripted player used by tests and the headless runner: it places a
// sensible colony at fixed times and arms robots when the crew lands.
// It is a baseline for balancing, not an optimal player.

import { DUST_END, DUST_START, MAP_W } from '../engine/constants.ts';
import type { Game, Order } from '../engine/game.ts';
import { LANDER_TX, LANDER_TY } from '../engine/world.ts';

export function scriptedOrders(g: Game): Map<number, Order[]> {
  const plan = new Map<number, Order[]>();
  const at = (tick: number, o: Order) => {
    const list = plan.get(tick) ?? [];
    list.push(o);
    plan.set(tick, list);
  };
  const lx = LANDER_TX;
  const ly = LANDER_TY;
  // Nearest ice tile to the lander, for the water plant.
  let ice = g.world.iceTiles[0];
  let bd = Infinity;
  for (const t of g.world.iceTiles) {
    const d = (t.tx - lx) ** 2 + (t.ty - ly) ** 2;
    if (d < bd) { bd = d; ice = t; }
  }
  const wx = ice.tx + (ice.tx < lx ? 2 : -2);
  const wy = Math.max(0, Math.min(MAP_W - 1, ice.ty));

  at(0, { type: 'place', kind: 'solar', tx: lx - 2, ty: ly });
  at(0, { type: 'place', kind: 'solar', tx: lx - 2, ty: ly + 1 });
  at(0, { type: 'place', kind: 'solar', tx: lx - 3, ty: ly });
  at(0, { type: 'place', kind: 'pad', tx: lx + 3, ty: ly + 1 });
  at(0, { type: 'place', kind: 'battery', tx: lx - 3, ty: ly + 1 });
  at(300, { type: 'place', kind: 'waterplant', tx: wx, ty: wy });
  at(300, { type: 'place', kind: 'printer', tx: lx + 3, ty: ly - 1 });
  at(600, { type: 'place', kind: 'solar', tx: lx - 2, ty: ly + 2 });
  at(600, { type: 'place', kind: 'solar', tx: lx - 3, ty: ly + 2 });
  at(1500, { type: 'place', kind: 'turret', tx: lx + 1, ty: ly - 2 });
  at(1500, { type: 'place', kind: 'habitat', tx: lx + 1, ty: ly + 3 });
  at(2000, { type: 'place', kind: 'electrolyzer', tx: lx + 3, ty: ly + 3 });
  at(2000, { type: 'place', kind: 'solar', tx: lx - 2, ty: ly + 3 });
  at(2000, { type: 'place', kind: 'solar', tx: lx - 3, ty: ly + 3 });
  at(3000, { type: 'place', kind: 'turret', tx: lx - 1, ty: ly + 4 });
  at(3500, { type: 'place', kind: 'battery', tx: lx - 2, ty: ly - 1 });
  at(4000, { type: 'place', kind: 'turret', tx: wx, ty: wy + 1 });
  at(4500, { type: 'place', kind: 'solar', tx: lx - 2, ty: ly + 4 });
  at(4500, { type: 'place', kind: 'solar', tx: lx - 3, ty: ly + 4 });
  at(4600, { type: 'place', kind: 'battery', tx: lx - 1, ty: ly - 1 });
  at(5500, { type: 'place', kind: 'turret', tx: lx + 4, ty: ly + 4 });
  return plan;
}

/** Runs the scripted player to the end (or `maxTicks`). */
export function playScripted(g: Game, maxTicks = 12_000): void {
  const plan = scriptedOrders(g);
  while (!g.state.outcome && g.state.tick < maxTicks) {
    for (const o of plan.get(g.state.tick) ?? []) g.order(o);
    // Shed the factories through the dust storm, like a careful player would.
    if (g.state.tick === DUST_START - 200 || g.state.tick === DUST_END) {
      for (const b of g.state.buildings) {
        if (['waterplant', 'printer', 'electrolyzer'].includes(b.kind)) g.order({ type: 'toggle', id: b.id });
      }
    }
    if (g.state.crewLanded) {
      for (const r of g.state.robots) {
        const l = g.lander();
        if (!r.armed && !r.armPending && l && g.stock(l, 'module') > 0 && r.kind !== 'miner') {
          g.order({ type: 'arm', robotId: r.id });
          break;
        }
      }
    }
    g.step();
  }
}
