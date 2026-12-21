import { describe, expect, it } from 'vitest';
import { playScripted } from '../cli/plan.ts';
import { guided, runStrategy } from '../cli/strategies.ts';
import {
  HOSTILITY_PERIOD,
  HOST_CREW_FLOOR,
  HOST_DECAY,
  HOST_KILL,
  HOST_MINE,
  MAP_H,
  MAP_W,
  MINE_TICKS,
  NEST_ICE_DIST,
  NEST_MAX_DIST,
  NEST_MIN_DIST,
  NEST_SPACING,
  REVEAL_LANDER,
  REVEAL_ROBOT,
  TICKS_PER_SOL,
  TILE,
} from '../engine/constants.ts';
import { Game, levelOf, nestCenter, type Alien, type Nest } from '../engine/game.ts';
import { currentObjective, operations } from '../engine/objectives.ts';
import { LANDER_CX, LANDER_CY, generateWorld } from '../engine/world.ts';

/** Tile-centre distance from the lander's centre, in tiles (float, test-side only). */
const fromLander = (tx: number, ty: number) => Math.hypot(tx + 0.5 - LANDER_CX, ty + 0.5 - LANDER_CY);

function steps(g: Game, n: number): void {
  for (let i = 0; i < n && !g.state.outcome; i++) g.step();
}

/** Steps an idle game to just past the next hostility update. */
function toNextPeriod(g: Game): void {
  steps(g, HOSTILITY_PERIOD - (g.state.tick % HOSTILITY_PERIOD) + 1);
}

/** Quietens a game: no scouting, no mining, so the only robot activity is ours. */
function quiet(g: Game): void {
  g.order({ type: 'priority', category: 'scout', value: 0 });
  g.order({ type: 'priority', category: 'mine', value: 0 });
  g.step();
}

function alienAt(g: Game, n: Nest, over: Partial<Alien> = {}): Alien {
  const c = nestCenter(n);
  return { id: g.state.nextId++, kind: 'crawler', x: c.x, y: c.y, hp: 10, maxHp: 10, dmg: 1, arrival: false, target: null, role: 'raid', nest: n.id, lvl: 2, timer: 0, wx: c.x, wy: c.y, seen: false, ...over };
}

describe('fog of war', () => {
  it('starts with the ground around the lander revealed and nothing far away', () => {
    const g = new Game(1);
    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const d = fromLander(tx, ty);
        if (d <= REVEAL_LANDER - 0.01) expect(g.isExplored(tx, ty)).toBe(true);
        if (d > REVEAL_LANDER + 0.01 && d > REVEAL_ROBOT + 3) expect(g.isExplored(tx, ty)).toBe(false);
      }
    }
  });

  it('reveals the ground around every robot', () => {
    const g = new Game(1);
    quiet(g);
    const r = g.state.robots[0];
    r.x = 5 * TILE + 50;
    r.y = 5 * TILE + 50;
    r.task = null;
    expect(g.isExplored(5, 5)).toBe(false);
    steps(g, 10);
    expect(g.isExplored(5, 5)).toBe(true);
    expect(g.isExplored(5 + REVEAL_ROBOT, 5)).toBe(true);
    expect(g.isExplored(5 + REVEAL_ROBOT + 2, 5)).toBe(false);
  });

  it('refuses to place a building on unexplored ground', () => {
    const g = new Game(1);
    expect(g.canPlace('solar', 2, 2)).toMatch(/Unexplored/);
    expect(g.canPlace('solar', LANDER_CX + 2, LANDER_CY)).toBeNull();
    const before = g.state.buildings.length;
    g.order({ type: 'place', kind: 'solar', tx: 2, ty: 2 });
    g.step();
    expect(g.state.buildings.length).toBe(before);
  });

  it('sends idle robots out to scout the frontier', () => {
    const g = new Game(2);
    const start = g.exploredPct(16);
    steps(g, 1500);
    expect(g.exploredPct(16)).toBeGreaterThan(start + 10);
  });
});

describe('alien burrows', () => {
  it('are placed deterministically, 13–20 tiles out, 8 apart, one near the nearest ice', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const w = generateWorld(seed);
      expect(generateWorld(seed).nests).toEqual(w.nests);
      expect(w.nests.length).toBeGreaterThanOrEqual(2);
      expect(w.nests.length).toBeLessThanOrEqual(3);
      for (const n of w.nests) {
        const d = fromLander(n.tx, n.ty);
        expect(d).toBeGreaterThanOrEqual(NEST_MIN_DIST);
        expect(d).toBeLessThanOrEqual(NEST_MAX_DIST);
        expect(w.ice[n.ty * MAP_W + n.tx]).toBe(0);
      }
      for (let i = 0; i < w.nests.length; i++) {
        for (let j = i + 1; j < w.nests.length; j++) {
          expect(Math.hypot(w.nests[i].tx - w.nests[j].tx, w.nests[i].ty - w.nests[j].ty)).toBeGreaterThanOrEqual(NEST_SPACING);
        }
      }
      const near = [...w.iceClusters].sort((a, b) => fromLander(a.tx, a.ty) - fromLander(b.tx, b.ty))[0];
      expect(w.nests.some((n) => Math.hypot(n.tx - near.tx, n.ty - near.ty) <= NEST_ICE_DIST)).toBe(true);
    }
  });

  it('are discovered when the ground next to them is explored', () => {
    const g = new Game(1);
    quiet(g);
    const n = g.state.nests[0];
    expect(n.discovered).toBe(false);
    const r = g.state.robots[0];
    r.x = n.tx * TILE + 50 + 3 * TILE;
    r.y = n.ty * TILE + 50;
    steps(g, 10);
    expect(n.discovered).toBe(true);
    expect(g.log.some((e) => e.text.startsWith('Unknown structure detected'))).toBe(true);
  });
});

describe('hostility', () => {
  it('maps hostility to the four threat levels', () => {
    expect([0, 249, 250, 499, 500, 749, 750, 1000].map(levelOf)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
  });

  it('grows slowly on its own, so a quiet colony reaches level 2 around sol 5', () => {
    const g = new Game(4);
    quiet(g);
    steps(g, 4 * TICKS_PER_SOL);
    expect(g.threatLevel()).toBe(1);
    steps(g, 2 * TICKS_PER_SOL);
    expect(g.threatLevel()).toBeGreaterThanOrEqual(2);
  });

  it('rises with buildings near a burrow, more when closer', () => {
    const g = new Game(1);
    const n = g.state.nests[0];
    const p0 = g.buildingPressure(n);
    expect(p0).toBe(0);
    const far = { ...g.state.buildings[0], id: 9001, kind: 'solar' as const, tx: n.tx + 9, ty: n.ty, built: true };
    g.state.buildings.push(far);
    const pFar = g.buildingPressure(n);
    const near = { ...far, id: 9002, tx: n.tx + 2 };
    g.state.buildings.push(near);
    const pBoth = g.buildingPressure(n);
    expect(pFar).toBeGreaterThan(0);
    expect(pBoth - pFar).toBeGreaterThan(pFar);
    const control = new Game(1);
    quiet(g);
    quiet(control);
    toNextPeriod(g);
    toNextPeriod(control);
    expect(g.state.nests[0].hostility).toBeGreaterThan(control.state.nests[0].hostility);
  });

  it('rises when a robot digs inside a burrow territory', () => {
    const g = new Game(1);
    quiet(g);
    const n = g.state.nests[0];
    const l = g.lander()!;
    const r = g.state.robots[2];
    const c = nestCenter(n);
    r.x = c.x + 2 * TILE;
    r.y = c.y;
    r.task = { type: 'mine', what: 'regolith', dest: l.id, x: r.x, y: r.y, phase: 'dig', work: MINE_TICKS - 1 };
    const before = n.hostility;
    g.step();
    expect(n.hostility).toBe(before + HOST_MINE);
  });

  it('rises when one of its creatures is killed', () => {
    const g = new Game(1);
    const n = g.state.nests[1];
    g.state.aliens.push(alienAt(g, n, { hp: 0 }));
    const before = n.hostility;
    g.step();
    expect(n.hostility).toBe(before + HOST_KILL);
    expect(g.state.stats.aliensKilled).toBe(1);
  });

  it('decays when the colony leaves a burrow alone', () => {
    const g = new Game(1);
    quiet(g);
    const n = g.state.nests[0];
    n.hostility = 400;
    toNextPeriod(g);
    expect(n.hostility).toBe(400 - HOST_DECAY);
  });
});

describe('alien behaviour by level', () => {
  it('never sends damaging aliens at level 1, only watchers', () => {
    const g = new Game(6);
    quiet(g);
    let watchers = 0;
    while (g.state.tick < 4500) {
      g.step();
      expect(g.threatLevel()).toBe(1);
      for (const a of g.state.aliens) {
        expect(a.role).toBe('observer');
        expect(a.dmg).toBe(0);
        if (a.role === 'observer') watchers++;
      }
    }
    expect(watchers).toBeGreaterThan(0);
    expect(g.state.robots.every((r) => r.hp === 80)).toBe(true);
    expect(g.lander()!.hp).toBe(400);
  });

  it('spawns raids at the burrow, with a warning first', () => {
    const g = new Game(1);
    quiet(g);
    g.state.act = 2; // raids only come after first contact
    const n = g.state.nests[0];
    n.hostility = 600; // level 3
    n.nextRaid = g.state.tick + 160;
    steps(g, 12);
    expect(g.log.some((e) => e.text.startsWith('Movement detected near the'))).toBe(true);
    steps(g, 160);
    const raiders = g.state.aliens.filter((a) => a.role === 'raid');
    expect(raiders.length).toBeGreaterThanOrEqual(3);
    expect(raiders.every((a) => a.nest === n.id && a.lvl === 3)).toBe(true);
    expect(g.log.some((e) => e.text.startsWith('Alien raid'))).toBe(true);
    // They left from the burrow: still close to it a few ticks later.
    const c = nestCenter(n);
    for (const a of raiders) expect(Math.hypot(a.x - c.x, a.y - c.y)).toBeLessThan(12 * 50 + 200); // runners cover 50 a tick
  });

  it('raises every burrow to at least level 3 when the crew lands', () => {
    const g = new Game(1);
    playScripted(g, 10_000 + HOSTILITY_PERIOD * 3);
    expect(g.state.crewLanded).toBe(true);
    for (const n of g.state.nests) expect(n.hostility).toBeGreaterThanOrEqual(HOST_CREW_FLOOR);
    expect(g.threatLevel()).toBeGreaterThanOrEqual(3);
    expect(g.state.hostilityFloor).toBe(HOST_CREW_FLOOR);
  });
});

describe('operations', () => {
  it('start with reconnaissance and infrastructure active, the rest locked', () => {
    const g = new Game(1);
    const ops = Object.fromEntries(operations(g).map((o) => [o.id, o.status]));
    expect(ops).toEqual({ '01': 'active', '02': 'active', '03': 'locked', '05': 'locked', '07': 'locked', '08': 'locked', '06': 'locked', '04': 'locked' });
    expect(currentObjective(g)?.mission.id).toBe('power');
    expect(operations(g).find((o) => o.id === '04')!.missions).toEqual([]);
  });

  it('unlock and complete as the colony grows, and stay latched', () => {
    const g = new Game(1);
    const seen: Record<string, Set<string>> = {};
    runStrategy(g, guided, 12_000, (gg) => {
      if (gg.state.tick % 10) return;
      for (const o of operations(gg)) (seen[o.id] ??= new Set()).add(o.status);
    });
    // Tick 12,000: Act 1 is complete and Act 2 under way.
    expect(g.state.act).toBe(2);
    expect(g.state.objectivesDone).toContain('crew');
    const end = Object.fromEntries(operations(g).map((o) => [o.id, o.status]));
    for (const [id, st] of Object.entries(end)) seen[id].add(st);
    expect(end['02']).toBe('done');
    // Act 2 reopens 03, 05 and 06 with new missions and unlocks 04.
    expect(end['03']).toBe('active');
    expect(end['04']).toBe('active');
    expect(end['06']).toBe('active');
    for (const id of ['03', '05']) expect([...seen[id]].slice(0, 3)).toEqual(['locked', 'active', 'done']);
    expect([...seen['04']]).toEqual(['locked', 'active']);
    // Latched: losing buildings does not undo a mission.
    g.state.buildings = g.state.buildings.filter((b) => b.kind !== 'solar');
    expect(operations(g).find((o) => o.id === '02')!.status).toBe('done');
  });
});

describe('determinism with the new systems', () => {
  it('replays a whole match to identical per-sol hashes', () => {
    const a = new Game(3);
    playScripted(a);
    const b = new Game(3);
    playScripted(b);
    expect(b.state.hashes).toEqual(a.state.hashes);
    expect(b.hashState()).toBe(a.hashState());
    const r = Game.replay(3, a.orderLog, a.state.tick);
    expect(r.state.hashes).toEqual(a.state.hashes);
    expect(r.state.explored).toEqual(a.state.explored);
    expect(r.state.nests).toEqual(a.state.nests);
    expect(r.ledger.audit()).toEqual([]);
  }, 60_000); // a whole campaign (Act 1 and Act 2), played twice and replayed
});

describe('review fixes', () => {
  it('refuses to build on or right next to a burrow, even once it is explored', () => {
    const g = new Game(2);
    const n = g.state.nests[0];
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) g.state.explored[(n.ty + dy) * 48 + n.tx + dx] = 1;
    expect(g.canPlace('solar', n.tx, n.ty)).toBe('Too close to an alien burrow');
    expect(g.canPlace('turret', n.tx + 1, n.ty - 1)).toBe('Too close to an alien burrow');
    expect(g.canPlace('solar', n.tx + 2, n.ty)).not.toBe('Too close to an alien burrow');
  });

  it('keeps the generator state drawn during setup', () => {
    const g = new Game(5);
    expect(g.state.rng).toBe(g.rng.state);
  });

  it('does not leave the watcher mission blocking Operation 07 once the aliens are at war', () => {
    const g = new Game(3);
    g.state.nests[0].discovered = true;
    g.state.threat = 3;
    const op = operations(g).find((o) => o.id === '07')!;
    expect(op.missions.find((m) => m.id === 'observer')!.done).toBe(true);
  });
});
