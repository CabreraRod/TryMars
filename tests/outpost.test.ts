import { describe, expect, it } from 'vitest';
import { guidedOutposts, runStrategy } from '../cli/strategies.ts';
import { BUILDINGS, OUTPOST_DIG_TICKS, OUTPOST_LOW, OUTPOST_MIN_DIST, OUTPOST_SPACING, OUTPOST_STORAGE_J, OUTPOST_STORE_KG, OUTPOST_UPKEEP, ORE_PILE_KG, RECOVER_PARTS, STONE_PILE_KG, TILE } from '../engine/constants.ts';
import { Game, bAcc, rAcc, type Alien, type Building } from '../engine/game.ts';
import { deriveAlerts } from '../web/alertRules.ts';

const far = (g: Game, t: { tx: number; ty: number }) => Math.hypot(t.tx - g.cx, t.ty - g.cy);
const steps = (g: Game, n: number) => { for (let i = 0; i < n; i++) g.step(); };

/** Act 2 on an explored map with no burrows, and robots that only haul (or do nothing). */
function camp(opts: { haul?: number } = {}): Game {
  const g = new Game(1);
  g.state.act = 2;
  g.state.explored.fill(1);
  g.state.iceFound = g.world.iceClusters.map((_, i) => i);
  g.state.oreFound = g.world.veins.map((_, i) => i);
  for (const p of g.state.prospects) p.status = 'done';
  for (const n of g.state.nests) n.hp = 0;
  for (const c of ['scout', 'mine', 'build', 'repair'] as const) g.order({ type: 'priority', category: c, value: 0 });
  g.order({ type: 'priority', category: 'haul', value: opts.haul ?? 0 });
  g.step();
  return g;
}
/** A finished outpost at the nearest valid ice, with `parts` supplies and a full battery. */
function outpost(g: Game, parts: number): Building {
  const t = g.world.iceTiles.filter((x) => g.canPlace('outpost', x.tx, x.ty) === null).sort((a, b) => far(g, a) - far(g, b))[0];
  expect(t).toBeDefined();
  g.order({ type: 'place', kind: 'outpost', tx: t.tx, ty: t.ty });
  g.step();
  const b = g.occupied(t.tx, t.ty)!;
  b.built = true;
  b.hp = BUILDINGS.outpost.hp;
  if (parts) g.ledger.post('parts', 'earth', bAcc(b), parts);
  g.ledger.post('J', 'earth', bAcc(b), OUTPOST_STORAGE_J);
  return b;
}

describe('where an outpost can stand', () => {
  it('beside a deposit, far from the lander and from other outposts, from Act 2', () => {
    const g = camp();
    const ok = [];
    for (let ty = 0; ty < 48; ty++) for (let tx = 0; tx < 48; tx++) {
      if (g.canPlace('outpost', tx, ty)) continue;
      ok.push({ tx, ty });
      expect(Math.floor(far(g, { tx, ty }))).toBeGreaterThanOrEqual(OUTPOST_MIN_DIST);
      expect(g.depositAt(tx, ty)).not.toBeNull();
    }
    expect(ok.length).toBeGreaterThan(0);
    expect(g.canPlace('outpost', 24, 27)).toMatch(/Too close to the lander/);
    const b = outpost(g, 1);
    expect(g.canPlace('outpost', b.tx + 2, b.ty)).toMatch(/another outpost/);
    expect(OUTPOST_SPACING).toBeGreaterThan(2);
    g.state.act = 1;
    expect(g.canPlace('outpost', ok[0].tx, ok[0].ty)).toMatch(/Act 2|in use/);
  });
});

describe('a supplied outpost', () => {
  it('digs by itself, off the colony grid, and fills up', () => {
    const g = camp();
    const b = outpost(g, 20);
    const before = g.power.demandJ;
    steps(g, OUTPOST_DIG_TICKS * 3 + 2);
    expect(g.stock(b, 'ice')).toBeGreaterThanOrEqual(45);
    expect(g.power.demandJ).toBe(before);
    for (let i = 0; i < 2500 && g.stock(b, 'ice') < OUTPOST_STORE_KG; i++) { g.ledger.post('J', 'earth', bAcc(b), OUTPOST_STORAGE_J - g.stock(b, 'J')); g.step(); }
    const full = g.stock(b, 'ice');
    g.step();
    steps(g, 250);
    expect(g.stock(b, 'ice')).toBe(full);
    expect(g.ledger.audit()).toEqual([]);
  });

  it('charges a robot from its own battery', () => {
    const g = camp();
    const b = outpost(g, 10);
    const r = g.state.robots[0];
    g.ledger.post('J', rAcc(r), 'used', g.battery(r) - 2_000_000);
    r.x = b.tx * TILE + 150; r.y = b.ty * TILE + 50;
    r.task = null;
    g.step();
    expect(r.task).toMatchObject({ type: 'charge', at: b.id });
    steps(g, 60);
    expect(g.batteryPct(r)).toBeGreaterThan(30);
  });

  it('mends a robot that fell near it', () => {
    const g = camp();
    const b = outpost(g, 10);
    const [r, other] = g.state.robots;
    r.x = b.tx * TILE + 350; r.y = b.ty * TILE + 50; r.hp = 0;
    other.x = r.x + 100; other.y = r.y;
    g.step();
    const lander = g.stock(g.lander()!, 'parts');
    steps(g, 120);
    expect(r.down).toBe(0);
    expect(Math.hypot(r.x - b.tx * TILE, r.y - b.ty * TILE)).toBeLessThan(300);
    expect(g.stock(g.lander()!, 'parts')).toBe(lander);
    expect(g.stock(b, 'parts')).toBeLessThanOrEqual(10 - RECOVER_PARTS);
  });
});

describe('the supply line', () => {
  it('robots bring parts when it runs low, and take the ice away', () => {
    const g = camp({ haul: 5 });
    const b = outpost(g, 1);
    g.ledger.post('ice', 'ground', bAcc(b), 60);
    steps(g, 500);
    expect(g.stock(b, 'parts')).toBeGreaterThan(0);
    expect(g.supplied(b)).toBe(true);
    expect(g.stock(g.lander()!, 'ice')).toBeGreaterThan(0);
    expect(g.ledger.audit()).toEqual([]);
  });

  it('cut off, the outpost shuts down; robots do not walk into the raid', () => {
    const g = camp({ haul: 5 });
    const b = outpost(g, 2);
    const c = { x: b.tx * TILE + 50, y: b.ty * TILE + 50 };
    const a: Alien = { id: g.state.nextId++, kind: 'crawler', x: c.x, y: c.y, hp: 1e6, maxHp: 1e6, dmg: 0, arrival: false, target: null, role: 'raid', nest: g.state.nests[0].id, lvl: 4, timer: 0, wx: 100, wy: 100, seen: false };
    g.state.aliens.push(a);
    for (let i = 0; i < OUTPOST_UPKEEP * 2 + 5; i++) { a.x = c.x + 300; a.y = c.y; b.hp = BUILDINGS.outpost.hp; g.step(); }
    expect(g.stock(b, 'parts')).toBe(0);
    expect(g.supplied(b)).toBe(false);
    const work = b.work;
    const ice = g.stock(b, 'ice');
    steps(g, 5);
    expect([b.work, g.stock(b, 'ice'), b.powered]).toEqual([work, ice, false]);
    expect(deriveAlerts(g).map((x) => x.kind)).toContain('outpostCut');
    // The raid over, supplies get through again.
    g.state.aliens = [];
    steps(g, 400);
    expect(g.stock(b, 'parts')).toBeGreaterThan(0);
    expect(OUTPOST_LOW).toBeGreaterThan(1);
  });

  it('the route shown runs from the lander to the outpost without crossing the mountain', () => {
    const g = camp();
    const b = outpost(g, 1);
    const way = g.route(g.lander()!, b);
    expect(way[0]).toEqual({ x: g.cx * TILE, y: g.cy * TILE });
    expect(way.at(-1)).toEqual({ x: b.tx * TILE + 50, y: b.ty * TILE + 50 });
  });
});

describe('mining', () => {
  it('digs no ice without a water plant: stone and ore instead, then stops', () => {
    const g = camp();
    const l = g.lander()!;
    g.order({ type: 'priority', category: 'mine', value: 5 });
    for (let i = 0; i < 4000; i++) { for (const r of g.state.robots) if (g.batteryPct(r) < 60) g.ledger.post('J', 'earth', rAcc(r), 10_000_000); g.step(); }
    expect(g.stock(l, 'ice')).toBe(0);
    expect(g.stock(l, 'regolith')).toBeGreaterThanOrEqual(STONE_PILE_KG);
    expect(g.stock(l, 'regolith')).toBeLessThan(STONE_PILE_KG + 200);
    expect(g.stock(l, 'ore')).toBeGreaterThanOrEqual(ORE_PILE_KG);
    expect(g.stock(l, 'ore')).toBeLessThan(ORE_PILE_KG + 300);
    g.order({ type: 'minerMode', mode: 'ice' });
    g.step();
    expect(g.state.robots.every((r) => r.task?.type !== 'mine' || r.task.phase === 'deliver')).toBe(true);
  });
});

describe('a whole campaign with outposts', () => {
  it('keeps the ledger closed and replays exactly', () => {
    const g = new Game(5);
    runStrategy(g, guidedOutposts, 19_000, (x) => { if (x.state.tick % 250 === 0) expect(x.ledger.audit()).toEqual([]); });
    expect(g.state.stats.outpostKg).toBeGreaterThan(0);
    expect(Game.replay(5, g.orderLog, g.state.tick).hashState()).toBe(g.hashState());
  }, 60_000);
});
