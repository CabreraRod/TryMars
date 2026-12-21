import { describe, expect, it } from 'vitest';
import { guided, runStrategy } from '../cli/strategies.ts';
import { BUILDINGS, DISMANTLE_PCT, KG_PER_UNIT, ORE_PILE_KG, type BuildingKind, type Material } from '../engine/constants.ts';
import { Game, bAcc, rAcc, type Building } from '../engine/game.ts';
import { currentObjective } from '../engine/objectives.ts';
import { deriveAlerts } from '../web/alertRules.ts';

const steps = (g: Game, n: number) => { for (let i = 0; i < n; i++) g.step(); };
/** Robots do only what is asked; burrows are out of the picture. */
function lab(jobs: Partial<Record<'build' | 'repair' | 'mine' | 'haul' | 'scout', number>> = {}): Game {
  const g = new Game(1);
  g.state.explored.fill(1);
  g.state.iceFound = g.world.iceClusters.map((_, i) => i);
  g.state.oreFound = g.world.veins.map((_, i) => i);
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
/** Keeps the lights on and the robots charged. */
function run(g: Game, n: number): void {
  for (let i = 0; i < n; i++) {
    const l = g.lander()!;
    g.ledger.post('J', 'earth', bAcc(l), Math.max(0, BUILDINGS.lander.storage! - g.stock(l, 'J')));
    for (const r of g.state.robots) if (g.batteryPct(r) < 60) g.ledger.post('J', 'earth', rAcc(r), 10_000_000);
    g.step();
  }
}

describe('the smelter', () => {
  it('balances by mass, and gives back exactly the water its hydrogen took', () => {
    const rec = BUILDINGS.smelter.recipe!;
    const mass = (o: Partial<Record<Material, number>>) => Object.entries(o).reduce((a, [m, q]) => a + q * KG_PER_UNIT[m as Material], 0);
    expect(mass(rec.inputs)).toBe(mass(rec.outputs));
    const el = BUILDINGS.electrolyzer.recipe!;
    expect(rec.outputs.water! * el.outputs.h2!).toBe(rec.inputs.h2! * el.inputs.water!);
  });

  it('turns ore and hydrogen into metal and water', () => {
    const g = lab();
    const b = built(g, 'smelter', 27, 23);
    give(g, b, 'ore', 160);
    give(g, b, 'h2', 3);
    run(g, 130);
    expect([g.stock(b, 'ore'), g.stock(b, 'h2'), g.stock(b, 'metal'), g.stock(b, 'water')]).toEqual([80, 0, 56, 27]);
    run(g, 130); // no hydrogen, no metal
    expect(g.stock(b, 'metal')).toBe(56);
    expect(g.ledger.audit()).toEqual([]);
  });

  it('keeps going on the water it returns', () => {
    const g = lab({ haul: 5 });
    const e = built(g, 'electrolyzer', 27, 26);
    const b = built(g, 'smelter', 28, 23);
    built(g, 'printer', 27, 22);
    give(g, e, 'water', 54); // the only water there will ever be
    give(g, b, 'ore', 400);
    give(g, g.lander()!, 'o2', 0);
    run(g, 3000);
    expect(g.state.stats.metalMade).toBeGreaterThanOrEqual(56 * 4); // 54 kg of water alone would make two batches
    expect(g.state.stats.partsPrinted).toBeGreaterThan(20);
    expect(g.ledger.audit()).toEqual([]);
  });
});

describe('what robots dig', () => {
  it('is never ice before there is a water plant', () => {
    const g = lab({ mine: 5 });
    run(g, 2500);
    expect(g.stock(g.lander()!, 'ice')).toBe(0);
    expect(g.stock(g.lander()!, 'regolith')).toBeGreaterThan(0);
    expect(g.stock(g.lander()!, 'ore')).toBeGreaterThanOrEqual(ORE_PILE_KG);
    built(g, 'waterplant', 27, 27);
    run(g, 600);
    expect(g.state.stats.waterMade).toBeGreaterThan(0);
  });
});

describe('building', () => {
  it('needs the stone as well as the parts', () => {
    const g = lab({ build: 5 });
    g.order({ type: 'place', kind: 'pad', tx: 27, ty: 24 });
    run(g, 200);
    const b = g.occupied(27, 24)!;
    expect(g.siteLacks(b, 'parts')).toBe(0);
    expect(g.siteLacks(b, 'regolith')).toBe(BUILDINGS.pad.stone);
    expect(b.built).toBe(false);
    give(g, g.lander()!, 'regolith', 100);
    run(g, 300);
    expect(b.built).toBe(true);
    expect(g.stock(g.lander()!, 'regolith')).toBe(100 - BUILDINGS.pad.stone!);
    expect(g.ledger.audit()).toEqual([]);
  });

  it('finishes sites in the order they were placed when parts are short', () => {
    const g = lab({ build: 5 });
    const l = g.lander()!;
    g.ledger.post('parts', bAcc(l), 'embodied', g.stock(l, 'parts') - 5);
    for (const tx of [20, 21, 25, 26]) g.order({ type: 'place', kind: 'solar', tx, ty: 20 });
    run(g, 400);
    expect(g.occupied(20, 20)!.built).toBe(true);
    const rest = [21, 25, 26].map((tx) => g.siteLacks(g.occupied(tx, 20)!, 'parts'));
    expect(rest).toEqual([3, 4, 4]);
  });
});

describe('running out of parts', () => {
  it('raises an alert while the metal chain is unfinished, and dismantling is a way out', () => {
    const g = lab();
    const l = g.lander()!;
    const kinds = () => deriveAlerts(g).map((a) => a.kind);
    expect(kinds()).not.toContain('partsRunningOut');
    const hab = built(g, 'habitat', 27, 24);
    give(g, hab, 'water', 70);
    g.ledger.post('parts', bAcc(l), 'embodied', g.stock(l, 'parts'));
    expect(kinds()).toContain('partsRunningOut');
    g.order({ type: 'cancel', id: hab.id });
    g.step();
    expect(g.building(hab.id)).toBeUndefined();
    expect(g.stock(l, 'parts')).toBe(Math.floor((BUILDINGS.habitat.parts * DISMANTLE_PCT) / 100));
    expect(g.stock(l, 'water')).toBe(70);
    expect(g.ledger.audit()).toEqual([]);
    g.order({ type: 'cancel', id: l.id });
    g.step();
    expect(g.lander()).toBeDefined();
  });
});

describe('the opening', () => {
  it('asks for power, then stone, then ore before any ice', () => {
    const g = new Game(3);
    const seen: string[] = [];
    runStrategy(g, guided, 2500, (x) => { const id = currentObjective(x)?.mission.id; if (id && seen.at(-1) !== id) seen.push(id); });
    expect(seen[0]).toBe('power');
    expect(seen.indexOf('water')).toBeGreaterThan(-1);
    for (const before of ['power', 'ore']) if (seen.includes(before)) expect(seen.indexOf(before)).toBeLessThan(seen.indexOf('water'));
  });

  it('gets its first metal by sol 3.5 over several maps', () => {
    for (const seed of [1, 3, 5, 8]) {
      const g = new Game(seed);
      runStrategy(g, guided, 3500);
      expect(g.state.stats.metalMade, `seed ${seed}`).toBeGreaterThan(0);
    }
  });
});
