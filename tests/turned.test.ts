import { describe, expect, it } from 'vitest';
import { BUILDINGS, DOWN_TICKS, STRAY_TICKS, TILE, TURN_TICKS, WAVES } from '../engine/constants.ts';
import { Game, bAcc, nestCenter, rAcc, type Robot } from '../engine/game.ts';

/** A colony with the ship down, the map known and nothing else asked of the robots. */
function colony(seed = 1): Game {
  const g = new Game(seed);
  g.state.explored.fill(1);
  for (const c of ['scout', 'mine', 'haul', 'build', 'repair'] as const) g.order({ type: 'priority', category: c, value: 0 });
  g.step();
  return g;
}
/** The crew is down, in a habitat (or the match would end there and then). */
function landed(g: Game): void {
  g.order({ type: 'place', kind: 'habitat', tx: g.cx - 4, ty: g.cy + 3 });
  g.step();
  const h = g.state.buildings.find((b) => b.kind === 'habitat')!;
  Object.assign(h, { built: true, hp: BUILDINGS.habitat.hp });
  g.state.crewLanded = true;
  g.state.crew.colonists = 4;
}
const steps = (g: Game, n: number) => { for (let i = 0; i < n; i++) { g.step(); expect(g.ledger.audit()).toEqual([]); } };
const nearestNest = (g: Game, r: { x: number; y: number }) =>
  g.liveNests().slice().sort((a, b) => {
    const d = (n: typeof a) => (nestCenter(n).x - r.x) * (nestCenter(n).x - r.x) + (nestCenter(n).y - r.y) * (nestCenter(n).y - r.y);
    return d(a) - d(b) || a.id - b.id;
  })[0];

describe('the robot they studied', () => {
  it('leaves its work, walks toward the burrow, stacks stones and comes back to work', () => {
    const g = colony();
    const r = g.state.robots[0];
    g.state.stray = { robot: r.id, next: g.state.tick, left: 1 };
    const n = nearestNest(g, r);
    const before = (nestCenter(n).x - r.x) * (nestCenter(n).x - r.x) + (nestCenter(n).y - r.y) * (nestCenter(n).y - r.y);
    g.step();
    expect(r.task?.type).toBe('stray');
    steps(g, 200);
    expect(g.state.cairns.length).toBe(1);
    const after = (nestCenter(n).x - r.x) * (nestCenter(n).x - r.x) + (nestCenter(n).y - r.y) * (nestCenter(n).y - r.y);
    expect(after).toBeLessThan(before);
    steps(g, STRAY_TICKS);
    expect(r.task?.type).not.toBe('stray');
    expect(g.state.stray).toBeNull(); // that was its last time
    expect(g.state.stats.strays).toBe(1);
  });

  it('stops straying once the crew has landed', () => {
    const g = colony();
    const r = g.state.robots[0];
    g.state.stray = { robot: r.id, next: g.state.tick, left: 3 };
    g.state.crewLanded = true;
    g.step();
    expect(r.task?.type).not.toBe('stray');
    expect(g.state.stray).toBeNull();
  });
});

describe('a robot never found', () => {
  it('comes back with the first wave, turned, and is ours again once it is down and mended', () => {
    const g = colony();
    for (const n of g.state.nests) n.hostility = 100;
    const r = g.state.robots[g.state.robots.length - 1];
    g.state.robots = g.state.robots.filter((x) => x !== r);
    // Kept by the burrow, far from anyone who could find it.
    const c = nestCenter(nearestNest(g, r));
    g.state.missing = { robot: r, since: g.state.tick, trail: [{ x: c.x + 4 * TILE, y: c.y }] };
    g.state.tick = WAVES[0].tick - 1;
    g.step();
    g.step();
    const a = g.state.aliens.find((x) => x.kind === 'turned');
    expect(a?.robot).toBe(r);
    expect(g.state.missing).toBeNull();
    expect(g.state.robots.includes(r)).toBe(false);
    expect(g.state.stats.robotsTurned).toBe(1);

    // Brought down: no specimen, the robot itself lies there.
    const drops = g.state.drops.length;
    a!.hp = 0;
    g.step();
    expect(g.state.aliens.includes(a!)).toBe(false);
    expect(g.state.drops.length).toBe(drops);
    expect(g.state.robots.includes(r)).toBe(true);
    expect(r.down).toBeGreaterThan(g.state.tick);
    expect(r.reclaim).toBe(true);
    expect(g.ledger.audit()).toEqual([]);
  });
});

describe('after the crew lands', () => {
  function downNear(g: Game): Robot {
    const r = g.state.robots[0];
    const n = g.liveNests()[0];
    const c = nestCenter(n);
    Object.assign(r, { x: c.x + 2 * TILE, y: c.y, hp: 0, down: g.state.tick + 1, task: null });
    return r;
  }

  it('a robot lost beside a burrow is taken, and comes back turned', () => {
    const g = colony();
    landed(g);
    const r = downNear(g);
    steps(g, 2);
    expect(g.state.robots.includes(r)).toBe(false);
    expect(g.state.taken.map((t) => t.robot)).toEqual([r]);
    steps(g, TURN_TICKS);
    expect(g.state.taken).toEqual([]);
    expect(g.state.aliens.some((a) => a.kind === 'turned' && a.robot === r)).toBe(true);
  });

  it('before the crew lands, a robot lost there is only lost', () => {
    const g = colony();
    const r = downNear(g);
    steps(g, 2);
    expect(g.state.robots.includes(r)).toBe(false);
    expect(g.state.taken).toEqual([]);
  });

  it('a robot taken by a burrow that falls meanwhile is lost with it', () => {
    const g = colony();
    landed(g);
    const r = downNear(g);
    steps(g, 2);
    for (const n of g.state.nests) if (n.id === g.state.taken[0].nest) n.hp = 0;
    steps(g, TURN_TICKS);
    expect(g.state.taken).toEqual([]);
    expect(g.state.aliens.some((a) => a.robot === r)).toBe(false);
  });

  it('a downed turned robot is recovered and mended like any other, and then it is ours', () => {
    const g = colony();
    g.order({ type: 'priority', category: 'repair', value: 5 });
    const l = g.lander()!;
    g.ledger.post('parts', 'earth', bAcc(l), 20);
    const r = g.state.robots[0];
    Object.assign(r, { x: l.tx * TILE + 3 * TILE, y: l.ty * TILE, hp: 0, down: g.state.tick + DOWN_TICKS, task: null, reclaim: true });
    for (let i = 0; i < DOWN_TICKS && r.down; i++) {
      for (const x of g.state.robots) if (x !== r && g.batteryPct(x) < 60) g.ledger.post('J', 'earth', rAcc(x), 10_000_000);
      g.step();
    }
    expect(r.down).toBe(0);
    expect(r.reclaim).toBe(false);
    expect(g.state.stats.robotsReclaimed).toBe(1);
    expect(g.ledger.audit()).toEqual([]);
  });
});
