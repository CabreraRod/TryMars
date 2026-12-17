import { describe, expect, it } from 'vitest';
import { careful, roverPilot } from '../cli/strategies.ts';
import { ANOMALIES, BUILDINGS, FIND_DIST, HELD_DIST, SEARCH_DELAY, STUDY_POINTS, STUDY_TICKS, TILE, VANISH_BY, VANISH_FROM } from '../engine/constants.ts';
import { Game, nestCenter } from '../engine/game.ts';
import { deriveAlerts } from '../web/alertRules.ts';
import { journal } from '../web/journal.ts';

/** Plays the careful colony until `stop`, the crew's landing or `max`. */
function play(g: Game, stop: (g: Game) => boolean, max = 10_000, each?: (g: Game) => void): Game {
  const pilot = roverPilot();
  while (g.inPrologue()) { for (const o of pilot(g)) g.order(o); g.step(); }
  const c = careful(g);
  while (g.state.tick < max && !g.state.outcome && !stop(g)) { for (const o of c(g)) g.order(o); g.step(); each?.(g); }
  return g;
}

describe('before the crew lands', () => {
  it('nothing attacks: no raids, no damage, and only watchers show themselves', () => {
    for (const seed of [1, 2, 3]) {
      const g = play(new Game(seed), () => false, 9_900, (x) => { if (x.state.aliens.some((a) => a.role !== 'observer')) throw new Error(`attack at ${x.state.tick}`); });
      expect(g.state.stats.raids).toBe(0);
      expect(g.state.buildings.every((b) => !b.built || b.hp === BUILDINGS[b.kind].hp)).toBe(true);
    }
  }, 60_000);

  it('a stirred burrow stops a factory for a while; a calm one never does', () => {
    const g = play(new Game(2), (x) => x.state.stats.meddled > 0);
    const b = g.state.buildings.find((x) => x.jam > 0)!;
    expect(b).toBeDefined();
    const work = b.work;
    g.step();
    expect(b.powered).toBe(false);
    expect(b.work).toBe(work);
    expect(deriveAlerts(g).some((a) => a.kind === 'jammed')).toBe(true);
    for (let i = 0; i < 650 && b.jam; i++) g.step();
    expect(b.jam).toBe(0); // it comes back on its own

    const calm = new Game(2);
    for (let i = 0; i < 4000; i++) { for (const n of calm.state.nests) n.hostility = 0; calm.step(); }
    expect(calm.state.stats.meddled).toBe(0);
  });
});

describe('anomalies', () => {
  it('are placed on open ground on every map, one of each kind', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const g = new Game(seed);
      expect(g.state.anomalies.map((a) => a.kind), `seed ${seed}`).toEqual(ANOMALIES.map((a) => a.kind));
    }
  });

  it('are studied by the rover standing next to them, once, for research points', () => {
    const g = play(new Game(3, { prologue: true }), () => true);
    const a = g.state.anomalies[0];
    g.state.explored.fill(1);
    a.seen = true;
    g.order({ type: 'priority', category: 'scout', value: 0 });
    const c = nestCenter(a);
    Object.assign(g.state.rover!, { x: c.x + 100, y: c.y, to: null });
    const before = g.state.research.points;
    for (let i = 0; i < STUDY_TICKS + 20; i++) g.step();
    expect(a.done).toBe(true);
    expect(g.state.research.points).toBe(before + STUDY_POINTS);
    expect(g.canPlace('solar', a.tx, a.ty)).toMatch(/something in the ground/i);
    expect(journal(g).find((x) => x.id === a.kind)?.open).toBe(false);
  });
});

describe('the robot that disappears', () => {
  it('happens once on every map, leaves a trail toward a burrow, and is audited', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const g = play(new Game(seed), (x) => x.state.missing !== null, 7000);
      const m = g.state.missing!;
      expect(m, `seed ${seed}`).not.toBeNull();
      expect(m.since).toBeGreaterThanOrEqual(VANISH_FROM);
      expect(g.state.robots).not.toContain(m.robot);
      const end = m.trail[m.trail.length - 1];
      const near = Math.min(...g.state.nests.map((n) => Math.hypot(nestCenter(n).x - end.x, nestCenter(n).y - end.y)));
      expect(near).toBeLessThanOrEqual(HELD_DIST * TILE + TILE);
      expect(g.ledger.audit()).toEqual([]);
      expect(deriveAlerts(g).some((a) => a.kind === 'missing')).toBe(true);
    }
  }, 60_000);

  it('the rover finds it at the end of the trail, before the others start looking', () => {
    const g = play(new Game(3, { prologue: true }), (x) => x.state.missing !== null, VANISH_BY + 1500);
    const m = g.state.missing!;
    const end = m.trail[m.trail.length - 1];
    g.order({ type: 'rover', tx: Math.floor(end.x / TILE), ty: Math.floor(end.y / TILE) });
    for (let i = 0; i < SEARCH_DELAY - 10 && g.state.missing; i++) g.step();
    expect(g.state.missing).toBeNull();
    const r = g.robot(m.robot.id)!;
    expect(r.held).toBe(true);
    expect(Math.hypot(g.state.rover!.x - r.x, g.state.rover!.y - r.y)).toBeLessThanOrEqual((FIND_DIST + 1) * TILE);
    expect(g.ledger.audit()).toEqual([]);
  });

  it('is found, brought home and mended by the other robots on their own', () => {
    for (const seed of [1, 5, 9]) {
      const g = play(new Game(seed), (x) => x.state.stats.robotsFreed > 0);
      expect(g.state.stats.robotsFreed, `seed ${seed}`).toBe(1);
      expect(g.state.robots.every((r) => !r.held)).toBe(true);
      expect(g.state.objectivesDone).toContain('missing');
    }
  }, 60_000);

  it('the panel never mentions it before it happens', () => {
    const g = new Game(1);
    expect(JSON.stringify(journal(g))).not.toMatch(/robot/i);
  });

  it('replays to the same hashes', () => {
    const g = play(new Game(5), () => false, 8000);
    const r = Game.replay(5, g.orderLog, 8000);
    expect(r.state.hashes).toEqual(g.state.hashes);
  }, 60_000);
});
