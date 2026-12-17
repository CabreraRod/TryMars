import { describe, expect, it } from 'vitest';
import { playScripted } from '../cli/plan.ts';
import { careful, roverPilot, runStrategy } from '../cli/strategies.ts';
import { DEPOSIT_PCT, KIT_PARTS, KIT_ROBOTS, MAX_TOOLS, MINE_KG, MINE_TICKS, PROLOGUE_TICKS, ROBOT_SPEED, SERVO_SPEED, SITE_MOUNTAIN_DIST, SITE_NEST_DIST, STONE_PCT, TILE, TOOLS, TOOL_IDS } from '../engine/constants.ts';
import { Game, robotSpeed } from '../engine/game.ts';
import { currentObjective, operations } from '../engine/objectives.ts';
import { loadGame, parseSave, replayTo, saveGame, serializeSave } from '../engine/persist.ts';
import { FLAT, MOUNTAIN, generateWorld } from '../engine/world.ts';

const start = (seed: number) => new Game(seed, { prologue: true });

/** Everything surveyed, so only the ground itself decides where a ship can land. */
function surveyed(seed: number): Game {
  const g = start(seed);
  g.state.explored.fill(1);
  for (const n of g.state.nests) n.discovered = true;
  return g;
}
function land(g: Game): void {
  const pilot = roverPilot();
  while (g.inPrologue()) {
    for (const o of pilot(g)) g.order(o);
    g.step();
  }
}

describe('the map', () => {
  it('has one mountain, clear of ice and burrows, with mineral veins, on every seed', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const w = generateWorld(seed);
      expect(w.mountainTiles.length).toBeGreaterThan(60);
      expect(w.veins.length).toBeGreaterThanOrEqual(2);
      for (const t of w.mountainTiles) expect(w.ice[t.ty * 48 + t.tx]).toBe(0);
      for (const n of w.nests) expect(w.ground[n.ty * 48 + n.tx]).not.toBe(MOUNTAIN);
      for (const t of w.mineralTiles) expect(w.ground[t.ty * 48 + t.tx]).not.toBe(MOUNTAIN);
    }
  });

  it('always has a valid landing site', () => {
    for (let seed = 1; seed <= 60; seed++) expect(surveyed(seed).bestSite(), `seed ${seed}`).not.toBeNull();
  }, 30_000);
});

describe('the rover', () => {
  it('starts alone, drives where it is sent and surveys on the way', () => {
    const g = start(3);
    expect(g.state.act).toBe(0);
    expect(g.state.tick).toBe(-PROLOGUE_TICKS);
    expect(g.lander()).toBeUndefined();
    expect(g.state.robots).toHaveLength(0);
    expect(g.isExplored(24, 10)).toBe(false);
    g.order({ type: 'rover', tx: 24, ty: 12 });
    for (let i = 0; i < 60; i++) g.step();
    expect(g.state.rover).toMatchObject({ x: 2450, y: 1250, to: null });
    expect(g.isExplored(24, 10)).toBe(true);
  });

  it('does not climb the mountain', () => {
    const g = start(3);
    const deep = g.world.mountainTiles[Math.floor(g.world.mountainTiles.length / 2)];
    g.order({ type: 'rover', ...deep });
    for (let i = 0; i < 300; i++) g.step();
    const v = g.state.rover!;
    expect(v.to).toBeNull();
    expect(g.world.ground[Math.floor(v.y / TILE) * 48 + Math.floor(v.x / TILE)]).not.toBe(MOUNTAIN);
  });

  it('cannot build before the ship is down', () => {
    const g = start(3);
    expect(g.canPlace('solar', 24, 24)).toMatch(/before the cargo ship/);
    expect(operations(g).map((o) => o.id)).toEqual(['00']);
    expect(currentObjective(g)?.mission.id).toBe('inspect');
  });
});

describe('the recommended sites', () => {
  it('are up to three, apart from each other, with at least one good and a trap on most maps', () => {
    let traps = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const g = start(seed);
      const c = g.state.candidates;
      expect(c.length, `seed ${seed}`).toBeGreaterThanOrEqual(2);
      expect(c.every((x) => x.verdict === null)).toBe(true);
      for (const a of c) for (const b of c) if (a !== b) expect(Math.hypot(a.tx - b.tx, a.ty - b.ty)).toBeGreaterThanOrEqual(9);
      const full = surveyed(seed);
      const ok = c.filter((x) => full.siteReport(x.tx, x.ty).why === null);
      expect(ok.length, `seed ${seed}`).toBeGreaterThanOrEqual(1);
      if (ok.length < c.length) traps++;
    }
    expect(traps).toBeGreaterThan(30);
  }, 30_000);

  it('are judged when the rover gets there, and the verdict matches the survey', () => {
    for (const seed of [3, 5, 9]) {
      const g = start(seed);
      for (const c of g.state.candidates) {
        g.order({ type: 'rover', tx: c.tx, ty: c.ty });
        for (let i = 0; i < 250 && !c.verdict; i++) g.step();
        expect(c.verdict).not.toBeNull();
        expect(g.siteReport(c.tx, c.ty).why === null).toBe(c.verdict === 'good');
      }
      expect(g.state.objectivesDone).toContain('inspect');
    }
  });
});

describe('landing', () => {
  it('only accepts surveyed flat ground near the mountain and away from burrows', () => {
    const g = surveyed(5);
    for (let ty = 1; ty < 45; ty++) {
      for (let tx = 1; tx < 45; tx++) {
        const r = g.siteReport(tx, ty);
        if (r.why) continue;
        expect(r.mountain).toBeLessThanOrEqual(SITE_MOUNTAIN_DIST);
        expect(r.nest!).toBeGreaterThanOrEqual(SITE_NEST_DIST);
        for (let y = ty - 1; y <= ty + 2; y++) for (let x = tx - 1; x <= tx + 2; x++) expect(g.world.ground[y * 48 + x]).toBe(FLAT);
      }
    }
    const fresh = start(5);
    const b = g.bestSite()!;
    expect(fresh.siteReport(b.tx, b.ty).why).not.toBeNull(); // not surveyed yet
    fresh.order({ type: 'land', ...b });
    fresh.step();
    expect(fresh.state.descent).toBe(0);
  });

  it('is called off when a burrow nobody had found is too close', () => {
    let g = surveyed(1);
    let spot: { tx: number; ty: number } | null = null;
    // Not every map has a burrow near its mountain: take the first one that does.
    for (let seed = 1; seed <= 40 && !spot; seed++) {
      g = surveyed(seed);
      for (const n of g.state.nests) n.discovered = false;
      for (let ty = 1; ty < 45 && !spot; ty++) for (let tx = 1; tx < 45 && !spot; tx++) {
      if (g.siteReport(tx, ty).why === null && g.state.nests.some((n) => Math.hypot(n.tx - tx - 1, n.ty - ty - 1) < SITE_NEST_DIST - 1)) spot = { tx, ty };
      }
    }
    expect(spot).not.toBeNull();
    g.order({ type: 'land', ...spot! });
    g.step();
    expect(g.state.descent).toBe(0);
    expect(g.state.nests.some((n) => n.discovered)).toBe(true);
    expect(g.siteReport(spot!.tx, spot!.ty).why).toMatch(/burrow/);
  });

  it('puts the lander, its kit and the robots at the chosen site and starts the clock at 0', () => {
    const g = start(3);
    land(g);
    expect(g.state.act).toBe(1);
    expect(g.state.tick).toBe(0);
    const l = g.lander()!;
    expect({ tx: l.tx, ty: l.ty }).toEqual(g.state.site);
    expect(g.stock(l, 'parts')).toBe(KIT_PARTS);
    expect(g.state.robots).toHaveLength(KIT_ROBOTS);
    expect(g.state.robots.every((r) => r.tools.length === 0)).toBe(true);
    expect(g.state.objectivesDone).toEqual(expect.arrayContaining(['rover', 'site', 'touchdown']));
    expect(g.ledger.audit()).toEqual([]);
  });

  it('happens by itself when time runs out', () => {
    const g = start(8);
    for (let i = 0; i < PROLOGUE_TICKS + 10 && g.inPrologue(); i++) g.step();
    expect(g.state.act).toBe(1);
    expect(g.lander()).toBeDefined();
  });

  it('a match with the prologue replays and loads to the same state, at any point', () => {
    const g = start(6);
    g.order({ type: 'rover', tx: 24, ty: 13 });
    for (let i = 0; i < 20; i++) g.step();
    const early = loadGame(parseSave(serializeSave(saveGame(g))));
    expect(early.hashState()).toBe(g.hashState());
    land(g);
    playScripted(g, 2500);
    const save = parseSave(serializeSave(saveGame(g)));
    expect(save.prologue).toBe(true);
    expect(loadGame(save).hashState()).toBe(g.hashState());
    expect(replayTo(save, 0).state.act).toBe(1);
    expect(Game.replay(6, g.orderLog, 2500, { prologue: true }).hashState()).toBe(g.hashState());
  }, 30_000);

  it('a scripted player can win Act 1 from a chosen site, with the ledger closed throughout', () => {
    const g = start(3);
    runStrategy(g, careful, 11_000, (x) => { if (x.state.tick % 250 === 0) expect(x.ledger.audit()).toEqual([]); });
    expect(g.state.act).toBe(2);
  }, 30_000);
});

describe('robot upgrades', () => {
  it('are paid in parts at the lander, at most two per robot', () => {
    const g = new Game(1);
    const l = g.lander()!;
    const r = g.state.robots[0];
    for (const tool of TOOL_IDS.slice(0, MAX_TOOLS)) {
      const before = g.stock(l, 'parts');
      g.order({ type: 'fit', robotId: r.id, tool });
      for (let i = 0; i < 400 && !r.tools.includes(tool); i++) g.step();
      expect(r.tools).toContain(tool);
      expect(g.stock(l, 'parts')).toBe(before - TOOLS[tool].parts);
      expect(g.canFit(r, tool)).toMatch(/already/i);
    }
    expect(g.canFit(r, TOOL_IDS[MAX_TOOLS])).toMatch(/No room/);
    expect(g.ledger.audit()).toEqual([]);
  });

  it('are refused without the parts', () => {
    const g = new Game(1);
    g.ledger.transferAll('b' + g.lander()!.id, 'wreck');
    const r = g.state.robots[0];
    g.order({ type: 'fit', robotId: r.id, tool: 'cargo' });
    g.step();
    expect(r.fitPending).toBeNull();
  });

  it('servo legs walk faster; a drill digs twice as much', () => {
    const g = new Game(1);
    for (const c of ['scout', 'mine', 'haul', 'build', 'repair'] as const) g.order({ type: 'priority', category: c, value: 0 });
    g.step();
    const [a, b] = g.state.robots;
    expect(robotSpeed(a)).toBe(ROBOT_SPEED);
    a.tools = ['servos'];
    expect(robotSpeed(a)).toBe(SERVO_SPEED);
    const dig = (tile: { tx: number; ty: number }, what: 'regolith' | 'ore') => {
      const mined = () => (what === 'ore' ? g.state.stats.oreMined : g.state.stats.stoneMined);
      const before = mined();
      b.task = { type: 'mine', what, dest: g.lander()!.id, x: tile.tx * TILE + 50, y: tile.ty * TILE + 50, phase: 'dig', work: MINE_TICKS - 1 };
      g.step();
      const kg = mined() - before;
      for (let i = 0; i < 400 && b.task; i++) g.step();
      return kg;
    };
    const plain = { tx: 24, ty: 26 };
    expect(g.world.minerals[plain.ty * 48 + plain.tx]).toBe(0);
    expect(dig(plain, 'regolith')).toBe(Math.floor((Math.floor(MINE_KG / 2) * STONE_PCT) / 100));
    b.tools = ['mining'];
    expect(dig(plain, 'regolith')).toBe(Math.floor((MINE_KG * STONE_PCT) / 100));
    expect(dig(g.world.mineralTiles[0], 'ore')).toBe(Math.floor((MINE_KG * DEPOSIT_PCT) / 100));
    expect(g.ledger.audit()).toEqual([]);
  });
});
