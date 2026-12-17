import { describe, expect, it } from 'vitest';
import { autonomous, guided, runStrategy } from '../cli/strategies.ts';
import { ASSAY_TICKS, BUILDINGS, DECOYS, MAP_W, ROVER_CORES, TILE, VETO_TICKS } from '../engine/constants.ts';
import { Game, nestCenter, rAcc, type Prospect } from '../engine/game.ts';
import { loadGame, parseSave, saveGame, serializeSave } from '../engine/persist.ts';

const steps = (g: Game, n: number) => { for (let i = 0; i < n; i++) g.step(); };
/** A fresh colony that knows its whole surroundings, with robots that only do what they are asked. */
function surveyed(seed: number): Game {
  const g = new Game(seed);
  g.state.explored.fill(1);
  for (const p of g.state.prospects) p.seen = true;
  for (const c of ['scout', 'mine', 'build', 'haul', 'repair'] as const) g.order({ type: 'priority', category: c, value: 0 });
  g.step();
  return g;
}
const charge = (g: Game) => { for (const r of g.state.robots) if (g.batteryPct(r) < 70) g.ledger.post('J', 'earth', rAcc(r), 8_000_000); };

describe('signs in the ground', () => {
  it('mark every deposit and some places with nothing, and their order gives nothing away', () => {
    const firstIsReal: boolean[] = [];
    for (let seed = 1; seed <= 30; seed++) {
      const g = new Game(seed);
      const s = g.state.prospects;
      for (const sign of ['frost', 'rust'] as const) expect(s.filter((p) => p.sign === sign && p.deposit < 0).length, `seed ${seed}`).toBe(DECOYS);
      expect(new Set(s.filter((p) => p.sign === 'frost' && p.deposit >= 0).map((p) => p.deposit)).size).toBeGreaterThanOrEqual(2);
      for (const p of s.filter((x) => x.deposit >= 0)) expect((p.sign === 'frost' ? g.world.ice : g.world.minerals)[p.ty * MAP_W + p.tx]).toBe(1);
      firstIsReal.push(s[0].deposit >= 0);
    }
    expect(new Set(firstIsReal).size).toBe(2);
  });

  it('exploring alone proves nothing: no digging, no outposts', () => {
    const g = surveyed(1);
    g.order({ type: 'minerMode', mode: 'ore' });
    expect(g.state.iceFound).toEqual([]);
    expect(g.world.iceTiles.some((t) => g.iceKnown(t.tx, t.ty))).toBe(false);
    g.state.act = 2;
    for (const t of g.world.iceTiles) expect(g.canPlace('outpost', t.tx, t.ty)).not.toBeNull();
  });
});

describe('taking a core', () => {
  function sample(g: Game, p: Prospect) {
    g.order({ type: 'sample', id: p.id });
    for (let i = 0; i < 1500 && p.status !== 'done'; i++) { charge(g); g.step(); if (i % 20 === 0) expect(g.ledger.audit()).toEqual([]); }
    expect(p.status).toBe('done');
  }
  it('a robot drills it, carries it home, and the analysis tells what is there', () => {
    const g = surveyed(1);
    const real = g.state.prospects.find((p) => p.sign === 'frost' && p.deposit >= 0)!;
    const fake = g.state.prospects.find((p) => p.sign === 'frost' && p.deposit < 0)!;
    sample(g, fake);
    expect(g.state.iceFound).toEqual([]);
    expect(g.log.at(-1)!.text).toMatch(/no water/);
    sample(g, real);
    expect(g.state.iceFound).toEqual([real.deposit]);
    expect(g.iceKnown(real.tx, real.ty)).toBe(true);
    expect(g.ledger.get('analysed', 'core')).toBe(2);
  }, 30_000);

  it('if its carrier is lost, the place can be drilled again', () => {
    const g = surveyed(1);
    const p = g.state.prospects[0];
    g.order({ type: 'sample', id: p.id });
    for (let i = 0; i < 1500 && p.status !== 'robot'; i++) { charge(g); g.step(); }
    const r = g.robot(p.by)!;
    r.hp = 0;
    r.down = g.state.tick + 1;
    steps(g, 3);
    expect(g.robot(r.id)).toBeUndefined();
    expect(p.status).toBe('new');
    expect(g.ledger.audit()).toEqual([]);
  }, 30_000);

  it('the rover drills where it parks, carries a few, and hands them over at the lander', () => {
    const g = new Game(3, { prologue: true });
    g.state.explored.fill(1);
    for (const p of g.state.prospects) p.seen = true;
    const v = g.state.rover!;
    for (const p of g.state.prospects.slice(0, ROVER_CORES + 1)) {
      Object.assign(v, nestCenter(p), { to: null });
      steps(g, 40);
    }
    expect(g.state.prospects.filter((p) => p.status === 'rover').length).toBe(ROVER_CORES);
    const at = g.bestSite()!;
    g.order({ type: 'land', ...at });
    while (g.state.act === 0) g.step();
    Object.assign(v, { x: g.cx * TILE + 200, y: g.cy * TILE, to: null });
    steps(g, 2);
    expect(g.stock(g.lander()!, 'core')).toBe(ROVER_CORES);
    steps(g, ASSAY_TICKS * ROVER_CORES + 5);
    expect(g.state.stats.coresAnalysed).toBe(ROVER_CORES);
    expect(g.ledger.audit()).toEqual([]);
  });
});

describe('the robots decide', () => {
  it('build a working colony with no orders but one, saying why each time', () => {
    const g = new Game(5);
    runStrategy(g, autonomous, 9000, (x) => { if (x.state.tick % 250 === 0) expect(x.ledger.audit()).toEqual([]); });
    expect(g.orderLog.length).toBe(1);
    expect(g.state.buildings.filter((b) => b.kind !== 'lander').every((b) => b.why.length > 5)).toBe(true);
    for (const k of ['solar', 'waterplant', 'smelter', 'printer', 'habitat', 'turret'] as const) expect(g.state.buildings.some((b) => b.kind === k && b.built), k).toBe(true);
    for (const b of g.state.buildings) expect(g.territoryAt(b.tx, b.ty)?.inside ?? false).toBe(false);
  }, 30_000);

  it('do nothing until they are put in charge, and stop when told to', () => {
    const g = new Game(5);
    steps(g, 200);
    expect(g.state.buildings.length).toBe(1);
    g.order({ type: 'auto', on: true });
    steps(g, 200);
    const n = g.state.buildings.length;
    expect(n).toBeGreaterThan(3);
    g.order({ type: 'auto', on: false });
    steps(g, 400);
    expect(g.state.buildings.length).toBe(n);
  });

  it('take a cancelled site as a no, for a while', () => {
    const g = new Game(5);
    g.order({ type: 'auto', on: true });
    for (let i = 0; i < 400 && !g.state.buildings.some((b) => b.kind === 'battery'); i++) g.step();
    g.order({ type: 'cancel', id: g.state.buildings.find((b) => b.kind === 'battery')!.id });
    steps(g, 600);
    expect(g.state.buildings.some((b) => b.kind === 'battery')).toBe(false);
    steps(g, VETO_TICKS);
    expect(g.state.auto.vetoes).toEqual([]);
  });

  it('follow the focus: more turrets when told to defend', () => {
    const turrets = (focus: 'balanced' | 'defence') => {
      const g = new Game(5);
      g.order({ type: 'auto', on: true });
      g.order({ type: 'focus', focus });
      while (g.state.tick < 9000) g.step();
      return g.state.buildings.filter((b) => b.kind === 'turret').length;
    };
    expect(turrets('defence')).toBeGreaterThan(turrets('balanced'));
  }, 30_000);

  it('never spend the parts the metal chain needs before it runs', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const g = new Game(seed, { prologue: true });
      runStrategy(g, guided, 4500);
      expect(g.state.stats.partsPrinted, `seed ${seed}`).toBeGreaterThan(0);
      expect(BUILDINGS.waterplant.parts).toBeLessThan(20);
    }
  }, 60_000);

  it('are saved and replayed with the match', () => {
    const g = new Game(4);
    g.order({ type: 'auto', on: true });
    g.order({ type: 'focus', focus: 'industry' });
    steps(g, 2500);
    const back = loadGame(parseSave(serializeSave(saveGame(g))));
    expect(back.hashState()).toBe(g.hashState());
    expect(back.state.auto.focus).toBe('industry');
    expect(() => parseSave(serializeSave(saveGame(g)).replace('industry', 'chaos'))).toThrow(/focus/);
  });
});
