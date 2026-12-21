// Operations 07/08 defence and discovery: attacking burrows, alien research,
// creature kinds and the storm raid.

import { describe, expect, it } from 'vitest';
import { STRATEGIES, aggressive, runStrategy } from '../cli/strategies.ts';
import {
  ALIEN_KIND_SPECS,
  ALIEN_RANGE,
  ARMED_DPS,
  ARMED_RANGE,
  BUILDINGS,
  HOST_NEST_DESTROYED,
  HOST_NEST_HIT,
  KG_PER_UNIT,
  LAB_POINTS,
  LAB_TICKS,
  NEST_DEFENDERS,
  NEST_DEFEND_EVERY,
  NEST_HIT_STEP,
  RAID_WARNING,
  ROBOT_BATTERY,
  STORM_RAID_TICK,
  TICKS_PER_SOL,
  TILE,
  TRACKING_WARNING,
  TURRET_DPS,
  TURRET_FIRE_W,
  UPGRADES,
  WEAK_POINTS_PCT,
  type AlienKind,
  type BuildingKind,
} from '../engine/constants.ts';
import { Game, buildingCenter, dropAcc, nestCenter, rAcc, type Alien, type Building, type Nest, type Robot } from '../engine/game.ts';
import { operations } from '../engine/objectives.ts';
import { loadGame, parseSave, saveGame, serializeSave } from '../engine/persist.ts';
import { LANDER_CX, LANDER_CY } from '../engine/world.ts';

function steps(g: Game, n: number, audit = false): void {
  for (let i = 0; i < n && !g.state.outcome; i++) {
    g.step();
    if (audit) expect(g.ledger.audit()).toEqual([]);
  }
}

/** No scouting, mining or hauling of our own: only what the test sets up moves. */
function quiet(g: Game): void {
  for (const c of ['scout', 'mine', 'build', 'repair'] as const) g.order({ type: 'priority', category: c, value: 0 });
  g.step();
}

/** A robot armed in place (the module bookkeeping is not what these tests are about). */
function armedRobot(g: Game, x: number, y: number): Robot {
  const r = g.state.robots.find((x) => !x.armed)!;
  r.armed = true;
  r.x = x;
  r.y = y;
  r.task = null;
  return r;
}

/** A building placed and finished on the spot, for tests. */
function builtAt(g: Game, kind: BuildingKind, tx: number, ty: number): Building {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) g.state.explored[(ty + dy) * 48 + tx + dx] = 1;
  g.order({ type: 'place', kind, tx, ty });
  g.step();
  const b = g.occupied(tx, ty)!;
  expect(b.kind).toBe(kind);
  b.built = true;
  b.hp = BUILDINGS[kind].hp;
  return b;
}

function alien(g: Game, n: Nest, over: Partial<Alien> = {}): Alien {
  const c = nestCenter(n);
  const a: Alien = { id: g.state.nextId++, kind: 'crawler', x: c.x, y: c.y, hp: 50, maxHp: 50, dmg: 2, arrival: false, target: null, role: 'raid', nest: n.id, lvl: 3, timer: 0, wx: c.x, wy: c.y, seen: false, ...over };
  g.state.aliens.push(a);
  return a;
}

/** Discovered burrow 0, with defenders held back so a test can watch the siege alone. */
function siegeSetup(seed = 1): { g: Game; n: Nest; r: Robot } {
  const g = new Game(seed);
  quiet(g);
  const n = g.state.nests[0];
  n.discovered = true;
  n.nextDefence = 1_000_000;
  const c = nestCenter(n);
  const r = armedRobot(g, c.x + 8 * TILE, c.y);
  return { g, n, r };
}

describe('attacking a burrow', () => {
  it('walks an armed robot into range and damages the burrow', () => {
    const { g, n, r } = siegeSetup();
    const c = nestCenter(n);
    const hp0 = n.hp;
    g.order({ type: 'attack', robotId: r.id, nestId: n.id });
    steps(g, 60, true);
    expect(r.task?.type).toBe('attack');
    expect(Math.hypot(r.x - c.x, r.y - c.y)).toBeLessThanOrEqual(ARMED_RANGE);
    expect(n.hp).toBeLessThan(hp0);
    expect(r.firingNest === n.id || n.hp < hp0).toBe(true);
    expect(n.lastHit).toBeGreaterThan(0);
  });

  it('raises the burrow\'s own hostility as it takes damage', () => {
    const { g, n, r } = siegeSetup();
    n.hostility = 100;
    g.order({ type: 'attack', robotId: r.id, nestId: n.id });
    const hp0 = n.hp;
    steps(g, 120);
    const dealt = hp0 - n.hp;
    expect(dealt).toBeGreaterThanOrEqual(NEST_HIT_STEP);
    // Raised by the hits (no hostility update ran: the period is 200 ticks and the colony is quiet).
    expect(n.hostility).toBeGreaterThanOrEqual(100 + Math.floor(dealt / NEST_HIT_STEP) * HOST_NEST_HIT - 10);
  });

  it('destroys it: a ruin that stops raiding, logs it, and enrages every other burrow', () => {
    const { g, n, r } = siegeSetup();
    const others = g.state.nests.filter((x) => x !== n);
    for (const o of others) o.hostility = 300;
    n.hp = 3 * ARMED_DPS;
    n.hostility = 600;
    n.nextRaid = g.state.tick + 5000;
    g.order({ type: 'attack', robotId: r.id, nestId: n.id });
    steps(g, 80, true);
    expect(n.hp).toBe(0);
    expect(g.state.stats.nestsDestroyed).toBe(1);
    expect(g.log.some((e) => e.text.includes('burrow has collapsed'))).toBe(true);
    for (const o of others) expect(o.hostility).toBeGreaterThanOrEqual(300 + HOST_NEST_DESTROYED);
    // The robot gives up the job; the ruin has no territory and no hostility.
    expect(r.task?.type).not.toBe('attack');
    expect(n.hostility).toBe(0);
    const c = nestCenter(n);
    expect(g.territoryAt(n.tx, n.ty)).toBeNull();
    expect(g.nearestKnownNest()).not.toBe(n);
    // No more raids or watchers from it, even at a raid's due tick.
    const before = g.state.aliens.filter((a) => a.nest === n.id).length;
    n.nextRaid = g.state.tick + 1;
    n.nextObserver = g.state.tick + 1;
    steps(g, 400);
    expect(g.state.aliens.filter((a) => a.nest === n.id && Math.hypot(a.x - c.x, a.y - c.y) < 300).length).toBeLessThanOrEqual(before);
    expect(g.state.stats.raids).toBe(0);
    // Further attack orders on the ruin are refused.
    const r2 = armedRobot(g, c.x + 5 * TILE, c.y);
    g.order({ type: 'attack', robotId: r2.id, nestId: n.id });
    g.step();
    expect(r2.task?.type).not.toBe('attack');
  });

  it('makes the burrow fight back with defenders on a cooldown', () => {
    const { g, n, r } = siegeSetup();
    n.nextDefence = 0;
    g.order({ type: 'attack', robotId: r.id, nestId: n.id });
    let first = -1;
    for (let i = 0; i < 400 && first < 0; i++) {
      g.step();
      if (g.state.aliens.some((a) => a.role === 'defender')) first = g.state.tick;
    }
    expect(first).toBeGreaterThan(0);
    const defenders = g.state.aliens.filter((a) => a.role === 'defender');
    expect(defenders.length).toBe(NEST_DEFENDERS);
    expect(defenders.every((a) => a.nest === n.id)).toBe(true);
    expect(n.nextDefence).toBe(first - 1 + NEST_DEFEND_EVERY);
    // They go for the attacker.
    steps(g, 30);
    expect(g.state.aliens.filter((a) => a.role === 'defender').some((a) => a.target?.k === 'r' && a.target.id === r.id) || r.hp < 80).toBe(true);
  });

  it('is refused for unarmed robots and undiscovered burrows, and cancelled by recall', () => {
    const g = new Game(1);
    quiet(g);
    const n = g.state.nests[0];
    const plain = g.state.robots.find((x) => !x.armed && x.id === Math.max(...g.state.robots.map((q) => q.id)))!;
    g.order({ type: 'attack', robotId: plain.id, nestId: n.id });
    g.step();
    expect(plain.task?.type).not.toBe('attack');
    const r = armedRobot(g, plain.x, plain.y);
    g.order({ type: 'attack', robotId: r.id, nestId: n.id });
    g.step();
    expect(r.task?.type).not.toBe('attack'); // not discovered yet
    n.discovered = true;
    g.order({ type: 'attack', robotId: r.id, nestId: n.id });
    g.step();
    expect(r.task?.type).toBe('attack');
    g.order({ type: 'recall', robotId: r.id });
    g.step();
    expect(r.task?.type === 'return' || r.task === null).toBe(true);
    expect(r.firingNest).toBe(0);
  });

  it('is never done by turrets', () => {
    const g = new Game(1);
    quiet(g);
    const n = g.state.nests[0];
    n.discovered = true;
    const t = builtAt(g, 'turret', n.tx + 3, n.ty);
    const hp0 = n.hp;
    steps(g, 200);
    expect(t.powered).toBe(true);
    expect(t.firing).toBe(0);
    expect(n.hp).toBe(hp0);
  });
});

describe('specimens and the research lab', () => {
  it('a kill leaves a specimen from the alien account; a hauler takes it to the lab, which turns it into points', () => {
    const g = new Game(1);
    quiet(g);
    const lab = builtAt(g, 'lab', LANDER_CX + 3, LANDER_CY - 3);
    const n = g.state.nests[0];
    const l = buildingCenter(g.lander()!);
    alien(g, n, { x: l.x + 200, y: l.y + 200, hp: 0 });
    g.step();
    expect(g.state.drops.length).toBe(1);
    const d = g.state.drops[0];
    expect(g.ledger.get(dropAcc(d), 'specimen')).toBe(1);
    expect(g.ledger.get('alien', 'specimen')).toBe(-1);
    expect(g.ledger.audit()).toEqual([]);
    steps(g, 400, true);
    expect(g.state.drops.length).toBe(0);
    expect(g.state.stats.specimens).toBe(1);
    expect(g.state.research.points).toBe(LAB_POINTS);
    expect(g.ledger.get('analysed', 'specimen')).toBe(1);
    expect(g.stock(lab, 'specimen')).toBe(0);
  });

  it('analysis balances: every specimen from the alien account ends on the ground, carried, in a lab or analysed', () => {
    const g = new Game(2);
    quiet(g);
    const lab = builtAt(g, 'lab', LANDER_CX - 3, LANDER_CY + 3);
    const n = g.state.nests[0];
    const l = buildingCenter(g.lander()!);
    for (let i = 0; i < 5; i++) alien(g, n, { x: l.x + 150 + i * 40, y: l.y - 250, hp: 0 });
    steps(g, 1, true);
    expect(g.state.drops.length).toBe(5);
    steps(g, 1500, true);
    const made = -g.ledger.get('alien', 'specimen');
    let held = g.ledger.get('analysed', 'specimen') + g.stock(lab, 'specimen');
    for (const d of g.state.drops) held += g.ledger.get(dropAcc(d), 'specimen');
    for (const r of g.state.robots) held += g.ledger.get('r' + r.id, 'specimen');
    held += g.stock(g.lander()!, 'specimen');
    expect(held).toBe(made);
    expect(made).toBe(5);
    expect(g.state.research.points).toBe(g.state.stats.specimens * LAB_POINTS);
    expect(KG_PER_UNIT.specimen).toBeGreaterThan(0);
    // The lab only works while powered, one specimen per LAB_TICKS.
    expect(g.state.stats.specimens).toBeLessThanOrEqual(Math.floor(1500 / LAB_TICKS));
  });
});

describe('research', () => {
  function labGame(points: number): Game {
    const g = new Game(1);
    quiet(g);
    builtAt(g, 'lab', LANDER_CX + 3, LANDER_CY - 3);
    g.state.research.points = points;
    return g;
  }

  /** The crew is on Mars (weapon upgrades wait for it), with what keeps the match from being lost at once: colonists and a habitat. */
  function crewDown(g: Game): void {
    builtAt(g, 'habitat', LANDER_CX - 3, LANDER_CY - 3);
    g.state.crewLanded = true;
    g.state.crew.colonists = 4;
  }

  it('spends points and applies the upgrade effects', () => {
    const g = labGame(1000);
    crewDown(g);
    expect(g.armedDps()).toBe(ARMED_DPS);
    expect(g.armedRange()).toBe(ARMED_RANGE);
    expect(g.turretFireW()).toBe(TURRET_FIRE_W);
    expect(g.raidWarning()).toBe(RAID_WARNING);
    g.order({ type: 'research', upgrade: 'weapons-1' });
    g.step();
    expect(g.state.research.points).toBe(1000 - UPGRADES['weapons-1'].cost);
    expect(g.armedDps()).toBe(Math.floor((ARMED_DPS * 150) / 100));
    g.order({ type: 'research', upgrade: 'weapons-2' });
    g.order({ type: 'research', upgrade: 'turret-capacitor' });
    g.order({ type: 'research', upgrade: 'tracking' });
    g.step();
    expect(g.armedDps()).toBe(ARMED_DPS * 2);
    expect(g.armedRange()).toBe(ARMED_RANGE + TILE);
    expect(g.turretFireW()).toBe(Math.floor((TURRET_FIRE_W * 7) / 10));
    expect(g.raidWarning()).toBe(RAID_WARNING + TRACKING_WARNING);
    expect(g.state.research.done).toEqual(['weapons-1', 'weapons-2', 'turret-capacitor', 'tracking']);
  });

  it('weapon upgrades wait for the crew; the others do not', () => {
    const g = labGame(1000);
    for (const u of ['weapons-1', 'weapons-2'] as const) {
      expect(g.canResearch(u)).toBe('Available once the crew lands');
      g.order({ type: 'research', upgrade: u });
    }
    g.step();
    expect(g.state.research).toEqual({ points: 1000, done: [] });
    for (const u of ['turret-capacitor', 'weak-points', 'tracking'] as const) expect(g.canResearch(u)).toBeNull();
    g.state.crewLanded = true;
    expect(g.canResearch('weapons-1')).toBeNull();
  });

  it('cannot research twice, without points, out of order, or without a lab', () => {
    const g = labGame(UPGRADES['weapons-1'].cost);
    crewDown(g);
    g.order({ type: 'research', upgrade: 'weapons-2' });
    g.step();
    expect(g.state.research.done).toEqual([]);
    expect(g.canResearch('weapons-2')).toMatch(/Weapons I first/);
    g.order({ type: 'research', upgrade: 'weapons-1' });
    g.order({ type: 'research', upgrade: 'weapons-1' });
    g.step();
    expect(g.state.research.done).toEqual(['weapons-1']);
    expect(g.state.research.points).toBe(0);
    expect(g.canResearch('weapons-1')).toBe('Already researched');
    g.order({ type: 'research', upgrade: 'weak-points' });
    g.step();
    expect(g.hasUpgrade('weak-points')).toBe(false);
    const noLab = new Game(1);
    noLab.state.research.points = 500;
    expect(noLab.canResearch('tracking')).toBe('Needs a research lab');
    noLab.order({ type: 'research', upgrade: 'tracking' });
    noLab.step();
    expect(noLab.state.research.done).toEqual([]);
    expect(noLab.state.research.points).toBe(500);
  });

  it('brutes shrug off half the damage until weak points are researched; weak points add 25% to everything', () => {
    const g = labGame(1000);
    const n = g.state.nests[0];
    const brute = alien(g, n, { kind: 'brute' });
    const crawler = alien(g, n, { kind: 'crawler' });
    expect(g.damageTo(brute, TURRET_DPS)).toBe(Math.floor((TURRET_DPS * ALIEN_KIND_SPECS.brute.armour) / 100));
    expect(g.damageTo(crawler, TURRET_DPS)).toBe(TURRET_DPS);
    g.order({ type: 'research', upgrade: 'weak-points' });
    g.step();
    expect(g.damageTo(brute, TURRET_DPS)).toBe(Math.floor((TURRET_DPS * WEAK_POINTS_PCT) / 100));
    expect(g.damageTo(crawler, TURRET_DPS)).toBe(Math.floor((TURRET_DPS * WEAK_POINTS_PCT) / 100));
  });

  it('tracking: a watcher that is seen gives away its burrow', () => {
    const g = labGame(1000);
    g.order({ type: 'research', upgrade: 'tracking' });
    g.step();
    const n = g.state.nests[0];
    expect(n.discovered).toBe(false);
    const l = buildingCenter(g.lander()!);
    alien(g, n, { role: 'observer', dmg: 0, x: l.x + 100, y: l.y, wx: l.x + 100, wy: l.y, timer: 500 });
    steps(g, 12);
    expect(n.discovered).toBe(true);
    expect(g.log.some((e) => e.text.startsWith('Tracking:'))).toBe(true);
  });

  it('shows up as two Operation 08 missions', () => {
    const g = labGame(1000);
    g.state.nests[0].discovered = true;
    const op = operations(g).find((o) => o.id === '08')!;
    expect(op.missions.map((m) => m.id)).toEqual(['turret', 'berm', 'repair', 'specimen', 'research']);
    g.order({ type: 'research', upgrade: 'tracking' });
    g.step();
    expect(g.state.objectivesDone).toContain('research');
  });
});

describe('creature kinds', () => {
  function raidKinds(seed: number, hostility: number): AlienKind[] {
    const g = new Game(seed);
    quiet(g);
    g.state.act = 2; // raids only come after first contact
    const n = g.state.nests[0];
    n.hostility = hostility;
    n.nextRaid = g.state.tick + 2;
    steps(g, 3);
    return g.state.aliens.filter((a) => a.role === 'raid').map((a) => a.kind);
  }

  it('level 2 sends crawlers only; levels 3 and 4 mix in runners, spitters and brutes', () => {
    const l2 = raidKinds(1, 300);
    expect(l2.length).toBeGreaterThan(0);
    expect(new Set(l2)).toEqual(new Set(['crawler']));
    const l3 = raidKinds(1, 600);
    expect(l3).toContain('runner');
    expect(l3).not.toContain('brute');
    const l4 = raidKinds(1, 1000);
    for (const k of ['crawler', 'runner', 'brute', 'spitter'] as AlienKind[]) expect(l4).toContain(k);
  });

  it('scales hp by kind and mixes kinds into the crew assault', () => {
    const g = new Game(1);
    runStrategy(g, STRATEGIES.guided, 10_201);
    const wave = g.state.aliens.filter((a) => a.role === 'assault');
    expect(wave.length).toBeGreaterThan(3);
    expect(new Set(wave.map((a) => a.kind)).size).toBeGreaterThanOrEqual(3);
    for (const a of wave) expect(a.maxHp).toBe(Math.max(1, Math.floor((100 * ALIEN_KIND_SPECS[a.kind].hpPct) / 100)));
  });

  it('spitters hit buildings from range, out of melee reach', () => {
    const g = new Game(1);
    quiet(g);
    const n = g.state.nests[0];
    const lander = g.lander()!;
    const c = buildingCenter(lander);
    const a = alien(g, n, { kind: 'spitter', x: c.x + 220, y: c.y, dmg: 4, target: { k: 'b', id: lander.id } });
    const hp0 = lander.hp;
    g.step();
    expect(Math.hypot(a.x - c.x, a.y - c.y)).toBeGreaterThan(ALIEN_RANGE);
    expect(lander.hp).toBe(hp0 - 4);
    // A crawler at the same spot walks in instead of hitting.
    const g2 = new Game(1);
    quiet(g2);
    const l2 = g2.lander()!;
    const b = alien(g2, g2.state.nests[0], { kind: 'crawler', x: c.x + 220, y: c.y, dmg: 4, target: { k: 'b', id: l2.id } });
    g2.step();
    expect(l2.hp).toBe(hp0);
    expect(b.x).toBeLessThan(c.x + 220);
  });

  it('turrets and armed robots pick the nearest alien, ties to the lowest id', () => {
    const g = new Game(1);
    quiet(g);
    const n = g.state.nests[0];
    const t = builtAt(g, 'turret', LANDER_CX + 4, LANDER_CY + 4);
    const c = buildingCenter(t);
    const hi = alien(g, n, { x: c.x + 300, y: c.y, hp: 500, maxHp: 500 });
    const lo = alien(g, n, { x: c.x - 300, y: c.y, hp: 500, maxHp: 500 });
    lo.id = hi.id - 1000; // lower id, same distance
    g.step();
    expect(t.firing).toBe(lo.id);
  });
});

describe('the storm\'s cover', () => {
  it('brings a stirred burrow\'s next interference forward to the storm night', () => {
    const g = new Game(1);
    quiet(g);
    while (g.state.tick < STORM_RAID_TICK - 5) {
      g.state.nests[0].hostility = 400; // level 2
      g.state.nests[0].nextMeddle = STORM_RAID_TICK + 900;
      g.step();
    }
    g.state.nests[0].nextMeddle = STORM_RAID_TICK + 900;
    steps(g, 5);
    expect(g.state.nests[0].nextMeddle).toBe(STORM_RAID_TICK);
  });
});

describe('determinism and saves with the new orders', () => {
  /** Plays the aggressive archetype, auditing the ledger every tick. Seeds 3 and 4 research and attack. */
  function aggressiveMatch(seed: number, ticks: number): Game {
    const g = new Game(seed);
    runStrategy(g, aggressive, ticks, (gg) => {
      const p = gg.ledger.audit();
      if (p.length) throw new Error(`tick ${gg.state.tick}: ${p.join('; ')}`);
    });
    return g;
  }

  it('replays an aggressive match (attack and research orders) to identical hashes, with a clean ledger', () => {
    const g = aggressiveMatch(4, 12_000);
    const types = new Set(g.orderLog.map((o) => o.order.type));
    expect(types.has('attack')).toBe(true);
    expect(g.state.research.done.length).toBeGreaterThan(0); // the robots research on their own
    const again = Game.replay(4, g.orderLog, g.state.tick);
    expect(again.state.hashes).toEqual(g.state.hashes);
    expect(again.hashState()).toBe(g.hashState());
    expect(again.state.research).toEqual(g.state.research);
    expect(again.state.nests).toEqual(g.state.nests);
  }, 60_000);

  it('saves and loads a match with attack, recall and research orders', () => {
    const g = aggressiveMatch(4, 10_900);
    const r = g.state.robots.find((x) => x.armed);
    if (r) g.order({ type: 'recall', robotId: r.id });
    steps(g, 5);
    const types = new Set(g.orderLog.map((o) => o.order.type));
    expect(types.has('attack')).toBe(true);
    expect(g.state.research.done.length).toBeGreaterThan(0); // the robots research on their own
    const save = parseSave(serializeSave(saveGame(g)));
    const loaded = loadGame(save);
    expect(loaded.hashState()).toBe(g.hashState());
    runStrategy(g, aggressive, 12_500);
    runStrategy(loaded, aggressive, 12_500);
    expect(loaded.state.hashes).toEqual(g.state.hashes);
    expect(loaded.state.outcome).toBe(g.state.outcome);
  }, 60_000);

  it('rejects malformed new orders in a save', () => {
    const g = new Game(1);
    steps(g, 3);
    const s = JSON.parse(serializeSave(saveGame(g)));
    const bad = (order: unknown) => JSON.stringify({ ...s, orderLog: [{ tick: 0, order }] });
    expect(() => parseSave(bad({ type: 'research', upgrade: 'death-ray' }))).toThrow(/not an upgrade/);
    expect(() => parseSave(bad({ type: 'attack', robotId: 2 }))).toThrow(/nestId must be an integer/);
    expect(() => parseSave(bad({ type: 'recall', robotId: 'x' }))).toThrow(/robotId must be an integer/);
    expect(parseSave(bad({ type: 'attack', robotId: 2, nestId: 3, extra: 1 })).orderLog[0].order).toEqual({ type: 'attack', robotId: 2, nestId: 3 });
  });

  it('a careful match into Act 2 still passes the per-tick audit with specimens flowing', () => {
    const g = new Game(3);
    runStrategy(g, STRATEGIES.guided, 12 * TICKS_PER_SOL, (gg) => {
      const p = gg.ledger.audit();
      if (p.length) throw new Error(`tick ${gg.state.tick}: ${p.join('; ')}`);
    });
    expect(g.state.stats.specimens).toBeGreaterThan(0);
  }, 60_000);
});

describe('review fixes', () => {
  function labGame(points: number): Game {
    const g = new Game(1);
    quiet(g);
    builtAt(g, 'lab', LANDER_CX + 3, LANDER_CY - 3);
    g.state.research.points = points;
    return g;
  }

  it('carries damage remainders so small percentage modifiers are not rounded away', () => {
    const g = labGame(1000);
    const n = g.state.nests[0];
    const brute = alien(g, n, { kind: 'brute', hp: 1000, maxHp: 1000 });
    let dealt = 0;
    for (let i = 0; i < 10; i++) dealt += g.damageTo(brute, 3); // armour halves: 15 in total, not 10
    expect(dealt).toBe(15);
    g.order({ type: 'research', upgrade: 'weak-points' });
    g.step();
    const crawler = alien(g, n);
    dealt = 0;
    for (let i = 0; i < 4; i++) dealt += g.damageTo(crawler, 3); // +25%: 15, not 12
    expect(dealt).toBe(15);
  });

  it('a besieging robot breaks off to recharge instead of draining to zero at the burrow', () => {
    const { g, n, r } = siegeSetup();
    g.order({ type: 'attack', robotId: r.id, nestId: n.id });
    steps(g, 60);
    expect(r.firingNest).toBe(n.id);
    const keep = Math.floor((ROBOT_BATTERY * 10) / 100);
    g.ledger.post('J', rAcc(r), 'used', g.ledger.get(rAcc(r), 'J') - keep);
    g.step();
    expect(r.firingNest).toBe(0);
    expect(r.task?.type).not.toBe('attack');
    expect(r.dead).toBe(false);
    expect(g.log.some((e) => e.text.includes('broke off its attack'))).toBe(true);
  });
});