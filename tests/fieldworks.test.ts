import { describe, expect, it } from 'vitest';
import { carefulBerms, runStrategy } from '../cli/strategies.ts';
import { BERM_MAX, BUILDINGS, DOWN_TICKS, RECOVER_HP, RECOVER_PARTS, TILE } from '../engine/constants.ts';
import { Game, bAcc, rAcc, type Alien, type Building, type Robot } from '../engine/game.ts';
import { deriveAlerts } from '../web/alertRules.ts';
import { LINE_MAX, lineTiles } from '../web/view.ts';

/** A game where robots take no jobs of their own (recovery and charging are not jobs). */
function quiet(seed = 1): Game {
  const g = new Game(seed);
  for (const c of ['scout', 'mine', 'haul', 'build', 'repair'] as const) g.order({ type: 'priority', category: c, value: 0 });
  g.step();
  return g;
}
function berm(g: Game, tx: number, ty: number): Building {
  g.state.explored[ty * 48 + tx] = 1;
  g.order({ type: 'place', kind: 'berm', tx, ty });
  g.step();
  const b = g.occupied(tx, ty)!;
  expect(b.kind).toBe('berm');
  b.built = true;
  b.hp = BUILDINGS.berm.hp;
  return b;
}
function alien(g: Game, x: number, y: number, over: Partial<Alien> = {}): Alien {
  const a: Alien = { id: g.state.nextId++, kind: 'crawler', x, y, hp: 500, maxHp: 500, dmg: 2, arrival: true, target: null, role: 'assault', nest: g.state.nests[0].id, lvl: 4, timer: 0, wx: x, wy: y, seen: false, ...over };
  g.state.aliens.push(a);
  return a;
}
const steps = (g: Game, n: number) => { for (let i = 0; i < n; i++) g.step(); };

describe('berm lines', () => {
  it('cover every tile from one end to the other, up to the limit', () => {
    expect(lineTiles({ tx: 3, ty: 3 }, { tx: 3, ty: 3 })).toEqual([{ tx: 3, ty: 3 }]);
    expect(lineTiles({ tx: 2, ty: 5 }, { tx: 5, ty: 5 }).map((t) => t.tx)).toEqual([2, 3, 4, 5]);
    const l = lineTiles({ tx: 0, ty: 0 }, { tx: 40, ty: 13 });
    expect(l).toHaveLength(LINE_MAX);
    for (let i = 1; i < l.length; i++) expect(Math.max(Math.abs(l[i].tx - l[i - 1].tx), Math.abs(l[i].ty - l[i - 1].ty))).toBe(1);
  });
});

describe('berms', () => {
  it('are raised by robots without parts, and can be levelled', () => {
    const g = new Game(1);
    const parts = g.stock(g.lander()!, 'parts');
    g.order({ type: 'priority', category: 'mine', value: 0 });
    g.order({ type: 'place', kind: 'berm', tx: 24, ty: 27 });
    steps(g, 150);
    const b = g.occupied(24, 27)!;
    expect(b.built).toBe(true);
    expect(g.state.stats.bermsBuilt).toBe(1);
    expect(g.stock(g.lander()!, 'parts')).toBe(parts);
    expect(g.ledger.audit()).toEqual([]);
    g.order({ type: 'cancel', id: b.id });
    g.step();
    expect(g.occupied(24, 27)).toBeUndefined();
  });

  it('are limited in number', () => {
    const g = quiet();
    g.state.explored.fill(1);
    let n = 0;
    for (let ty = 30; ty < 46 && n < BERM_MAX; ty++) for (let tx = 16; tx < 32 && n < BERM_MAX; tx++) {
      if (g.canPlace('berm', tx, ty)) continue;
      g.order({ type: 'place', kind: 'berm', tx, ty });
      g.step();
      n++;
    }
    expect(n).toBe(BERM_MAX);
    expect(g.canPlace('berm', 20, 20)).toMatch(/At most/);
    expect(g.canPlace('solar', 20, 20)).toBeNull();
  });

  it('a short one is walked around, untouched', () => {
    const g = quiet();
    const b = berm(g, 24, 30);
    const a = alien(g, 2450, 3350);
    steps(g, 60);
    expect(a.y).toBeLessThan(2900);
    expect(b.hp).toBe(BUILDINGS.berm.hp);
  });

  it('a long one holds creatures until they dig through it', () => {
    const open = quiet();
    const a0 = alien(open, 2450, 3350);
    const g = quiet();
    for (let tx = 14; tx <= 34; tx++) berm(g, tx, 30);
    const a = alien(g, 2450, 3350);
    steps(open, 20);
    steps(g, 20);
    expect(a0.y).toBeLessThan(2900);
    expect(a.y).toBeGreaterThan(3050);
    steps(g, 80);
    expect(a.y).toBeLessThan(2950); // through in the end
    expect(g.state.buildings.filter((b) => b.kind === 'berm').length).toBe(20);
  });

  it('halve the damage to a robot beside one', () => {
    const hurt = (cover: boolean) => {
      const g = quiet();
      const r = g.state.robots[0];
      if (cover) berm(g, 30, 30);
      r.x = 3150; r.y = 3050;
      r.hp = 80;
      alien(g, 3230, 3050, { dmg: 1, target: { k: 'r', id: r.id } });
      for (let i = 0; i < 20; i++) { r.x = 3150; r.y = 3050; r.task = null; g.step(); }
      return 80 - r.hp;
    };
    const bare = hurt(false);
    expect(bare).toBeGreaterThan(10);
    expect(hurt(true)).toBe(Math.floor(bare / 2));
  });

  it('do not anger the burrows', () => {
    const g = quiet();
    const n = g.state.nests[0];
    const before = g.buildingPressure(n);
    berm(g, n.tx + 3, n.ty);
    expect(g.buildingPressure(n)).toBe(before);
  });
});

describe('robots out of action', () => {
  /** Knocks robot `i` down at a spot away from the lander. */
  function fell(g: Game, i: number, x: number, y: number): Robot {
    const r = g.state.robots[i];
    r.x = x; r.y = y;
    r.hp = -3;
    g.step();
    return r;
  }

  it('are dragged to the lander and mended by another robot', () => {
    const g = quiet();
    const parts = g.stock(g.lander()!, 'parts');
    const r = fell(g, 0, 2950, 2450);
    expect(r.down).toBeGreaterThan(0);
    expect(r.hp).toBe(0);
    expect(g.canFit(r, 'cargo')).toMatch(/out of action/);
    expect(deriveAlerts(g).map((a) => a.kind)).toContain('robotDown');
    steps(g, 200);
    expect(r.down).toBe(0);
    expect(r.hp).toBe(RECOVER_HP);
    expect(g.state.stats.robotsRecovered).toBe(1);
    expect(g.stock(g.lander()!, 'parts')).toBe(parts - RECOVER_PARTS);
    expect(g.ledger.audit()).toEqual([]);
  });

  it('are lost if nobody comes in time', () => {
    const g = quiet();
    g.ledger.post('parts', bAcc(g.lander()!), 'embodied', g.stock(g.lander()!, 'parts')); // nothing to mend it with
    const r = fell(g, 0, 2950, 2450);
    g.ledger.post('parts', 'earth', rAcc(r), 2); // it was carrying something
    steps(g, DOWN_TICKS - 5);
    expect(g.robot(r.id)).toBeDefined();
    steps(g, 10);
    expect(g.robot(r.id)).toBeUndefined();
    expect(g.ledger.audit()).toEqual([]);
  });

  it('unarmed robots wait until the creatures have gone; creatures ignore the fallen', () => {
    const g = quiet();
    const r = fell(g, 0, 3350, 2450);
    const a = alien(g, 3400, 2450, { role: 'raid', lvl: 2, wx: 100, wy: 100 });
    for (let i = 0; i < 40; i++) { a.x = 3400; a.y = 2450; g.step(); }
    expect(a.target).not.toEqual({ k: 'r', id: r.id });
    expect(g.state.robots.some((x) => x.task?.type === 'recover')).toBe(false);
    g.state.aliens = [];
    steps(g, 5);
    expect(g.state.robots.some((x) => x.task?.type === 'recover')).toBe(true);
  });
});

describe('a whole match with field works', () => {
  it('keeps the ledger closed and replays exactly', () => {
    const g = new Game(3);
    runStrategy(g, carefulBerms, 11_500, (x) => { if (x.state.tick % 200 === 0) expect(x.ledger.audit()).toEqual([]); });
    expect(g.state.stats.bermsBuilt).toBeGreaterThan(0);
    expect(Game.replay(3, g.orderLog, g.state.tick).hashState()).toBe(g.hashState());
  }, 60_000);
});
