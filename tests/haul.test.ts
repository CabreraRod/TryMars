import { describe, expect, it } from 'vitest';
import { BUILDINGS, FACTORY_RESERVE, joulesPerTick, type BuildingKind, type Material } from '../engine/constants.ts';
import { Game, bAcc, rAcc, sunFactor, type Building } from '../engine/game.ts';

/** Robots do only what is asked; burrows are out of the picture. */
function lab(jobs: Partial<Record<'build' | 'repair' | 'mine' | 'haul' | 'scout', number>> = {}): Game {
  const g = new Game(1);
  g.state.explored.fill(1);
  g.state.iceFound = g.world.iceClusters.map((_, i) => i);
  for (const p of g.state.prospects) p.status = 'done';
  for (const n of g.state.nests) n.hp = 0;
  for (const c of ['scout', 'mine', 'haul', 'build', 'repair'] as const) g.order({ type: 'priority', category: c, value: jobs[c] ?? 0 });
  g.step();
  return g;
}
function built(g: Game, kind: BuildingKind, tx: number, ty: number): Building {
  g.order({ type: 'place', kind, tx, ty });
  g.step();
  const b = g.occupied(tx, ty)!;
  b.built = true;
  b.hp = BUILDINGS[kind].hp;
  return b;
}
const give = (g: Game, b: Building, m: Material, q: number) => g.ledger.post(m, 'earth', bAcc(b), q);

describe('hauling', () => {
  it('sends one robot for each load waiting, not one per building', () => {
    const g = lab({ haul: 5 });
    for (const r of g.state.robots) g.ledger.post('J', 'earth', rAcc(r), 50_000_000);
    const plant = built(g, 'waterplant', g.cx + 9, g.cy + 6);
    give(g, plant, 'water', 60);
    let most = 0;
    for (let i = 0; i < 40; i++) {
      g.step();
      const going = g.state.robots.filter((r) => r.task?.type === 'haul' && r.task.from === plant.id).length;
      most = Math.max(most, going);
    }
    expect(most).toBeGreaterThanOrEqual(2);
    expect(g.ledger.audit()).toEqual([]);
  });
});

describe('power', () => {
  it('goes to the water and oxygen plants before the rest of the industry', () => {
    const g = lab();
    while (sunFactor(g.state.tick) > 0) g.step(); // night: the batteries are all there is
    const smelter = built(g, 'smelter', g.cx + 4, g.cy - 4); // placed first, so the lower id
    const plant = built(g, 'waterplant', g.cx - 5, g.cy + 4);
    give(g, smelter, 'ore', 160);
    give(g, smelter, 'h2', 3);
    give(g, plant, 'ice', 30);
    const l = g.lander()!;
    // Enough above the factory reserve for one plant's tick, not for two.
    const floor = Math.floor((BUILDINGS.lander.storage! * FACTORY_RESERVE) / 100);
    const want = floor + joulesPerTick(BUILDINGS.waterplant.power) + 1;
    const have = g.stock(l, 'J');
    if (have > want) g.ledger.post('J', bAcc(l), 'used', have - want);
    for (const b of g.state.buildings) if (b.kind === 'battery' && b.id !== l.id) g.ledger.post('J', bAcc(b), 'used', g.stock(b, 'J'));
    for (const r of g.state.robots) r.charging = false;
    g.step();
    expect(plant.powered).toBe(true);
    expect(smelter.powered).toBe(false);
    expect(g.ledger.audit()).toEqual([]);
  });
});
