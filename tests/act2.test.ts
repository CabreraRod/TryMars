// Act 2 "Arrival and growth": continuation after the crew assault, colonists
// and life support, the fuel/food/arms production chains, fuel depots, the
// second ship and Operation 04. Some tests set up a situation by poking state
// directly (test-side only); the engine itself is only driven by orders.

import { beforeAll, describe, expect, it } from 'vitest';
import { guided, runStrategy } from '../cli/strategies.ts';
import {
  ACT2_PARTS,
  ALL_WAVES,
  BUILDINGS,
  CO2_CAPTURE_KG,
  CO2_CAPTURE_TICKS,
  CREW2_COLONISTS,
  CREW2_TICK,
  CREW_COLONISTS,
  CREW_FOOD,
  CREW_HEALTH_AFTER_DEATH,
  CREW_HEALTH_LOSS,
  CREW_O2,
  CREW_WATER,
  DEPOT_CAPACITY_KG,
  HOST_CREW,
  HOST_CREW_FLOOR,
  KG_PER_UNIT,
  LIFE_PERIOD,
  RESERVE_CH4_KG,
  RESERVE_O2_KG,
  TICKS_PER_SOL,
  WAVES,
  type BuildingKind,
  type Material,
  HOST_EXPANSION,
  HOST_EXPANSION_FREE,
  HOSTILITY_MAX,
  HABITAT_CAPACITY,
} from '../engine/constants.ts';
import { Game, bAcc, rAcc, type Building } from '../engine/game.ts';
import { Ledger } from '../engine/ledger.ts';
import { operations } from '../engine/objectives.ts';
import { loadGame, parseSave, saveGame, serializeSave } from '../engine/persist.ts';
import { LANDER_TX, LANDER_TY } from '../engine/world.ts';
import { SHIP2_WARN, deriveAlerts } from '../web/alertRules.ts';

/** A careful campaign seed that completes Act 1 and wins Act 2. */
const WIN_SEED = 5;

function steps(g: Game, n: number): void {
  for (let i = 0; i < n && !g.state.outcome; i++) {
    g.step();
    const p = g.ledger.audit();
    if (p.length) throw new Error(`tick ${g.state.tick}: ${p.join('; ')}`);
  }
}

/** A fresh game already in Act 2 with every robot job switched off (so nothing moves stocks but what a test asks for). */
function act2Game(jobs: Partial<Record<'build' | 'repair' | 'mine' | 'haul' | 'scout', number>> = {}): Game {
  const g = new Game(1);
  g.state.act = 2;
  for (const c of ['build', 'repair', 'mine', 'haul', 'scout'] as const) g.order({ type: 'priority', category: c, value: jobs[c] ?? 0 });
  g.step();
  return g;
}

/** Places `kind` at (dx, dy) from the lander and finishes it at once (test-side). */
function put(g: Game, kind: BuildingKind, dx: number, dy: number): Building {
  const tx = LANDER_TX + dx;
  const ty = LANDER_TY + dy;
  expect(g.canPlace(kind, tx, ty)).toBeNull();
  g.order({ type: 'place', kind, tx, ty });
  g.step();
  const b = g.occupied(tx, ty)!;
  b.built = true;
  b.hp = BUILDINGS[kind].hp;
  return b;
}

/** Charges a battery from 'earth' (test-side), so factories can draw on it. */
function chargedBattery(g: Game, dx: number, dy: number): Building {
  const b = put(g, 'battery', dx, dy);
  g.ledger.post('J', 'earth', bAcc(b), BUILDINGS.battery.storage!);
  return b;
}

function give(g: Game, b: Building, m: Material, q: number): void {
  g.ledger.post(m, 'earth', bAcc(b), q);
}

/** A habitat with the crew in it, stocked from 'earth' (test-side). */
function crewIn(g: Game, hab: Building, colonists: number, stock: { o2?: number; water?: number; food?: number } = {}): void {
  g.state.crewLanded = true;
  g.state.crew.colonists = colonists;
  g.state.crew.health = 100;
  give(g, hab, 'o2', stock.o2 ?? 500);
  give(g, hab, 'water', stock.water ?? 500);
  give(g, hab, 'food', stock.food ?? 500);
}

/** Steps until state.tick is the next multiple of LIFE_PERIOD, then one more tick (the life-support tick). */
function nextLifeTick(g: Game): void {
  steps(g, LIFE_PERIOD - (g.state.tick % LIFE_PERIOD) + 1);
}

describe('continuation: Act 1 completes, Act 2 begins', () => {
  const g = new Game(WIN_SEED);
  let act2Tick = -1;
  let partsBefore = 0;
  let partsAfter = 0;
  let raidsAtAct2 = 0;
  let raidsAtShip2 = 0;
  let raidsAtAct3 = 0;
  const audits: string[] = [];
  beforeAll(() => runStrategy(g, guided, undefined, (gg) => {
    if (gg.state.tick % 50 === 0) {
      const p = gg.ledger.audit();
      if (p.length) audits.push(`tick ${gg.state.tick}: ${p.join('; ')}`);
    }
    if (act2Tick < 0 && gg.state.act === 2) {
      act2Tick = gg.state.tick;
      partsAfter = gg.stock(gg.lander()!, 'parts');
      raidsAtAct2 = gg.state.stats.raids;
    }
    if (act2Tick < 0) partsBefore = gg.stock(gg.lander()!, 'parts');
    if (gg.state.tick === CREW2_TICK) raidsAtShip2 = gg.state.stats.raids;
    if (gg.state.act === 3 && !raidsAtAct3) raidsAtAct3 = gg.state.stats.raids;
  }), 60_000);

  it('does not end the match when the crew assault is beaten', () => {
    expect(act2Tick).toBeGreaterThan(WAVES[WAVES.length - 1].tick);
    expect(g.state.act2Tick).toBe(act2Tick - 1);
    expect(g.state.objectivesDone).toContain('crew');
    expect(g.log.some((e) => e.text.includes('Act 1 complete'))).toBe(true);
    // The crew's cargo: ACT2_PARTS more parts at the lander (minus what builders took that tick).
    expect(partsAfter - partsBefore).toBeLessThanOrEqual(ACT2_PARTS);
    expect(partsAfter - partsBefore).toBeGreaterThan(ACT2_PARTS - 20);
  });

  it('resumes the raids in Act 2 and stops them when the second ship lands', () => {
    expect(raidsAtShip2).toBeGreaterThan(raidsAtAct2);
    expect(raidsAtAct3).toBe(raidsAtShip2);
  });

  it('wins the campaign with the second crew, and the books close on every audited tick', () => {
    expect(audits).toEqual([]);
    expect(g.ledger.audit()).toEqual([]);
    expect(g.state.outcome).toBe('won');
    expect(g.state.ship2Landed).toBe(true);
    expect(g.state.crew.colonists).toBe(CREW_COLONISTS + CREW2_COLONISTS);
    expect(g.state.waveIndex).toBe(ALL_WAVES.length);
    // Every colonist ate: the crew's sink holds what they used.
    expect(g.ledger.get('metabolised', 'food')).toBeGreaterThan(0);
    expect(g.ledger.get('ship', 'ch4')).toBe(RESERVE_CH4_KG);
    expect(g.ledger.get('ship', 'o2')).toBe(RESERVE_O2_KG);
  });

  it('keeps Act 2 buildings locked in Act 1', () => {
    const a = new Game(1);
    a.step();
    const tx = LANDER_TX + 3;
    const ty = LANDER_TY;
    for (const k of ['co2capture', 'greenhouse', 'sabatier', 'fueldepot', 'armory'] as BuildingKind[]) {
      expect(a.canPlace(k, tx, ty)).toMatch(/Act 2/);
    }
    expect(a.canPlace('solar', tx, ty)).toBeNull();
    a.order({ type: 'place', kind: 'greenhouse', tx, ty });
    a.step();
    expect(a.occupied(tx, ty)).toBeUndefined();
  });
});

describe('colonists and life support', () => {
  it('uses 8 kg each of oxygen, water and food a sol per colonist', () => {
    const perSol = (q: number) => (q * TICKS_PER_SOL) / LIFE_PERIOD;
    expect([perSol(CREW_O2), perSol(CREW_WATER), perSol(CREW_FOOD)]).toEqual([8, 8, 8]);
  });

  it('each colonist uses oxygen, water and food every life period', () => {
    const g = act2Game();
    const hab = put(g, 'habitat', 1, 3);
    chargedBattery(g, -2, 0);
    crewIn(g, hab, 4, { o2: 100, water: 100, food: 100 });
    nextLifeTick(g);
    expect(g.stock(hab, 'o2')).toBe(100 - 4 * CREW_O2);
    expect(g.stock(hab, 'water')).toBe(100 - 4 * CREW_WATER);
    expect(g.stock(hab, 'food')).toBe(100 - 4 * CREW_FOOD);
    expect(g.ledger.get('metabolised', 'food')).toBe(4 * CREW_FOOD);
    expect(g.state.crew.health).toBe(100);
    expect(g.ledger.audit()).toEqual([]);
  });

  it('a shortfall costs health; at zero a colonist dies, and when all die the match is lost', () => {
    const g = act2Game();
    const hab = put(g, 'habitat', 1, 3);
    chargedBattery(g, -2, 0);
    crewIn(g, hab, 2, { food: 0 });
    nextLifeTick(g);
    expect(g.state.crew.health).toBe(100 - CREW_HEALTH_LOSS);
    expect(g.log.some((e) => e.text.includes('suffering (no food)'))).toBe(true);
    const periodsToDeath = Math.ceil(100 / CREW_HEALTH_LOSS);
    for (let i = 1; i < periodsToDeath; i++) nextLifeTick(g);
    expect(g.state.crew.colonists).toBe(1);
    expect(g.state.crew.deaths).toBe(1);
    expect(g.state.crew.health).toBe(CREW_HEALTH_AFTER_DEATH);
    for (let i = 0; i < Math.ceil(CREW_HEALTH_AFTER_DEATH / CREW_HEALTH_LOSS); i++) nextLifeTick(g);
    expect(g.state.crew.colonists).toBe(0);
    expect(g.state.outcome).toBe('lost');
    expect(g.state.outcomeReason).toBe('Every colonist has died.');
  });

  it('too many colonists for the habitats is a shortfall too', () => {
    const g = act2Game();
    const hab = put(g, 'habitat', 1, 3);
    chargedBattery(g, -2, 0);
    crewIn(g, hab, 5);
    nextLifeTick(g);
    expect(g.habitatCapacity()).toBe(4);
    expect(g.state.crew.health).toBe(100 - CREW_HEALTH_LOSS);
    expect(g.log.some((e) => e.text.includes('no room'))).toBe(true);
    put(g, 'habitat', 2, 3);
    expect(g.habitatCapacity()).toBe(8);
    nextLifeTick(g);
    expect(g.state.crew.health).toBe(100 - CREW_HEALTH_LOSS + 10);
  });
});

describe('production chains', () => {
  it('every recipe balances by mass and closes the books', () => {
    for (const [kind, spec] of Object.entries(BUILDINGS)) {
      const r = spec.recipe;
      if (!r) continue;
      const kg = (side: Partial<Record<Material, number>>) => Object.entries(side).reduce((s, [m, q]) => s + q * KG_PER_UNIT[m as Material], 0);
      expect(kg(r.inputs), kind).toBe(kg(r.outputs));
      const l = new Ledger();
      for (const [m, q] of Object.entries(r.inputs)) l.post(m as Material, 'ground', 'f', q);
      l.convert('f', r.inputs, r.outputs);
      expect(l.audit(), kind).toEqual([]);
    }
    expect(BUILDINGS.greenhouse.recipe).toEqual({ inputs: { co2: 22, water: 9 }, outputs: { food: 15, o2: 16 }, ticks: 400 });
    expect(BUILDINGS.sabatier.recipe).toEqual({ inputs: { co2: 11, h2: 2 }, outputs: { ch4: 4, water: 9 }, ticks: 30 });
    expect(BUILDINGS.armory.recipe).toEqual({ inputs: { parts: 2 }, outputs: { module: 1 }, ticks: 200 });
  });

  it('CO2 capture draws CO2 from the atmosphere while powered, up to its buffer', () => {
    const g = act2Game();
    chargedBattery(g, -2, 0);
    const c = put(g, 'co2capture', 3, 0);
    steps(g, CO2_CAPTURE_TICKS * 4 + 2);
    expect(g.stock(c, 'co2')).toBeGreaterThanOrEqual(CO2_CAPTURE_KG * 3);
    expect(g.ledger.get('atmosphere', 'co2')).toBe(-g.stock(c, 'co2'));
    steps(g, 2000);
    expect(g.stock(c, 'co2')).toBe(BUILDINGS.co2capture.outputCap);
    expect(g.state.stats.co2Captured).toBe(BUILDINGS.co2capture.outputCap);
  });

  it('a greenhouse turns CO2 and water into food and oxygen', () => {
    const g = act2Game();
    chargedBattery(g, -2, 0);
    const gh = put(g, 'greenhouse', 3, 0);
    give(g, gh, 'co2', 22);
    give(g, gh, 'water', 9);
    steps(g, BUILDINGS.greenhouse.recipe!.ticks + 2);
    expect(g.stock(gh, 'food')).toBe(15);
    expect(g.stock(gh, 'o2')).toBe(16);
    expect(g.stock(gh, 'co2')).toBe(0);
    expect(g.state.stats.foodMade).toBe(15);
  });

  it('a Sabatier reactor turns CO2 and electrolyzer hydrogen into methane and water', () => {
    const g = act2Game();
    chargedBattery(g, -2, 0);
    const sb = put(g, 'sabatier', 3, 0);
    give(g, sb, 'co2', 22);
    give(g, sb, 'h2', 4);
    steps(g, 2 * BUILDINGS.sabatier.recipe!.ticks + 2);
    expect(g.stock(sb, 'ch4')).toBe(8);
    expect(g.stock(sb, 'water')).toBe(18);
    expect(g.state.stats.ch4Made).toBe(8);
  });

  it('haulers take electrolyzer hydrogen to the Sabatier reactor, its methane to a depot and its water back to the electrolyzer', () => {
    const g = act2Game({ haul: 5 });
    chargedBattery(g, -2, 0);
    const el = put(g, 'electrolyzer', 3, 3);
    const sb = put(g, 'sabatier', 4, 2);
    const dp = put(g, 'fueldepot', 5, 2);
    give(g, el, 'h2', 6);
    give(g, sb, 'co2', 22);
    steps(g, 600);
    // 6 kg H2 + 22 kg CO2 -> two batches: 8 kg methane in the depot, 18 kg water back to the electrolyzer.
    expect(g.stock(dp, 'ch4')).toBe(8);
    expect(g.stock(sb, 'water')).toBe(0);
    expect(g.stock(sb, 'h2') + g.stock(el, 'h2')).toBeGreaterThanOrEqual(2);
    expect(g.state.stats.o2Made).toBeGreaterThan(0);
  });
});

describe('fuel depots', () => {
  it('never hold more than their capacity; the rest goes back to the lander', () => {
    const g = act2Game({ haul: 5 });
    const l = g.lander()!;
    const dp = put(g, 'fueldepot', 3, 0);
    give(g, dp, 'ch4', RESERVE_CH4_KG); // methane reserve met: the rest of the tanks may take oxygen
    give(g, l, 'o2', 400);
    let max = 0;
    for (let i = 0; i < 3000 && !g.state.outcome; i++) {
      steps(g, 1);
      max = Math.max(max, DEPOT_CAPACITY_KG - g.depotRoom(dp));
    }
    expect(max).toBe(DEPOT_CAPACITY_KG);
    expect(g.stock(dp, 'o2')).toBe(DEPOT_CAPACITY_KG - RESERVE_CH4_KG);
    expect(g.depotRoom(dp)).toBe(0);
    // Nothing lost: what is not in the depot is back at the lander (or in a robot on its way).
    let carried = 0;
    for (const r of g.state.robots) carried += g.ledger.get(rAcc(r), 'o2');
    expect(g.stock(l, 'o2') + carried).toBe(400 - (DEPOT_CAPACITY_KG - RESERVE_CH4_KG));
  });

  it('keep methane its share of the tanks while oxygen arrives', () => {
    const g = act2Game({ haul: 5 });
    const dp = put(g, 'fueldepot', 3, 0);
    give(g, g.lander()!, 'o2', 400);
    steps(g, 3000);
    // One depot holds less than both reserves: methane keeps its share (reserves in proportion).
    const ch4Share = Math.floor((DEPOT_CAPACITY_KG * RESERVE_CH4_KG) / (RESERVE_CH4_KG + RESERVE_O2_KG));
    expect(g.stock(dp, 'o2')).toBe(DEPOT_CAPACITY_KG - ch4Share);
    expect(g.depotAccepts(dp, 'o2')).toBe(0);
    expect(g.depotAccepts(dp, 'ch4')).toBe(ch4Share);
  });

  it('fill toward the reserve target only, leaving room for methane', () => {
    const g = act2Game({ haul: 5 });
    const l = g.lander()!;
    const d1 = put(g, 'fueldepot', 3, 0);
    const d2 = put(g, 'fueldepot', 3, 1);
    give(g, l, 'o2', 500);
    steps(g, 4000);
    expect(g.stockOf('fueldepot', 'o2')).toBeGreaterThanOrEqual(RESERVE_O2_KG);
    expect(g.stockOf('fueldepot', 'o2')).toBeLessThan(RESERVE_O2_KG + 41);
    expect(g.depotRoom(d1) + g.depotRoom(d2)).toBeGreaterThanOrEqual(RESERVE_CH4_KG);
  });
});

describe('armory', () => {
  it('machines weapon modules from lander parts, and haulers bring them to the lander', () => {
    const g = act2Game({ haul: 5 });
    chargedBattery(g, -2, 0);
    const l = g.lander()!;
    const ar = put(g, 'armory', 3, 0);
    const parts0 = g.stock(l, 'parts');
    steps(g, 1200);
    expect(g.state.stats.modulesMade).toBeGreaterThanOrEqual(2);
    expect(g.stock(l, 'module') + g.stock(ar, 'module')).toBeGreaterThanOrEqual(1);
    expect(parts0 - g.stock(l, 'parts')).toBeGreaterThanOrEqual(2 * g.state.stats.modulesMade);
    // A fitted robot can take one: the module counts as attack hardware now.
    const r = g.state.robots.find((x) => !x.armed)!;
    g.order({ type: 'arm', robotId: r.id });
    steps(g, 300);
    expect(r.armed).toBe(true);
    expect(g.ledger.get(rAcc(r), 'module')).toBe(1);
  });

  it('an armed hauler keeps its own module when it delivers modules', () => {
    const g = act2Game({ haul: 5 });
    chargedBattery(g, -2, 0);
    const ar = put(g, 'armory', 3, 0);
    g.order({ type: 'toggle', id: ar.id }); // switched off: it makes nothing, its modules still go out
    const h = g.state.robots.find(() => true)!;
    h.tools.push('cargo');
    g.ledger.post('module', 'earth', rAcc(h), 1);
    h.armed = true;
    give(g, ar, 'module', 2);
    steps(g, 400);
    expect(h.armed).toBe(true);
    expect(g.ledger.get(rAcc(h), 'module')).toBe(1);
    expect(g.stock(g.lander()!, 'module')).toBe(2);
  });

  it('stops asking for parts while enough modules wait at the lander', () => {
    const g = act2Game({ haul: 5 });
    const l = g.lander()!;
    const ar = put(g, 'armory', 3, 0);
    give(g, l, 'module', 4);
    expect(g.haulJobs().some((j) => j.to === ar.id && j.material === 'parts')).toBe(false);
    g.ledger.post('module', bAcc(l), 'wreck', 1);
    expect(g.haulJobs().some((j) => j.to === ar.id && j.material === 'parts')).toBe(true);
  });
});

describe('the second ship', () => {
  /** An Act 2 colony one tick before the second ship, with the crew in one habitat. */
  function beforeShip2(): { g: Game; hab: Building } {
    const g = act2Game();
    const hab = put(g, 'habitat', 1, 3);
    chargedBattery(g, -2, 0);
    crewIn(g, hab, CREW_COLONISTS);
    g.state.hostilityFloor = HOST_CREW_FLOOR;
    g.state.waveIndex = WAVES.length;
    return { g, hab };
  }
  /** Jumps to two ticks before the second ship (test-side) and runs `n` ticks. */
  function arrive(g: Game, n: number): void {
    g.state.tick = CREW2_TICK - 2;
    steps(g, n);
  }

  it('turns back without room and the propellant reserve: the match is lost', () => {
    const { g } = beforeShip2();
    arrive(g, 3);
    expect(g.state.outcome).toBe('lost');
    expect(g.state.outcomeReason).toMatch(/second ship could not land/);
    expect(g.state.outcomeReason).toMatch(/room for 4 of 8/);
    expect(g.state.outcomeReason).toMatch(new RegExp(`methane 0/${RESERVE_CH4_KG}`));
    expect(g.state.ship2Landed).toBe(false);
  });

  it('turns back if only the reserve is missing', () => {
    const { g } = beforeShip2();
    put(g, 'habitat', 2, 3);
    arrive(g, 3);
    expect(g.state.outcome).toBe('lost');
    expect(g.state.outcomeReason).not.toMatch(/room/);
  });

  it('lands with room and the reserve: loads the propellant, brings colonists and an assault; the match is won when it is beaten', () => {
    const { g } = beforeShip2();
    put(g, 'habitat', 2, 3);
    const d1 = put(g, 'fueldepot', 3, 0);
    const d2 = put(g, 'fueldepot', 3, 1);
    give(g, d1, 'ch4', RESERVE_CH4_KG);
    give(g, d1, 'o2', DEPOT_CAPACITY_KG - RESERVE_CH4_KG);
    give(g, d2, 'o2', RESERVE_O2_KG - (DEPOT_CAPACITY_KG - RESERVE_CH4_KG) + 20);
    const host = g.state.nests.map((n) => n.hostility);
    arrive(g, 2);
    expect(g.state.ship2Landed).toBe(true);
    expect(g.state.outcome).toBeNull();
    expect(g.state.crew.colonists).toBe(CREW_COLONISTS + CREW2_COLONISTS);
    expect(g.ledger.get('ship', 'ch4')).toBe(RESERVE_CH4_KG);
    expect(g.ledger.get('ship', 'o2')).toBe(RESERVE_O2_KG);
    expect(g.stockOf('fueldepot', 'o2')).toBe(20);
    g.state.nests.forEach((n, i) => expect(n.hostility).toBe(Math.max(HOST_CREW_FLOOR, Math.min(1000, host[i] + HOST_CREW))));
    expect(g.ledger.audit()).toEqual([]);
    // The second assault arrives at the burrows.
    steps(g, 201);
    expect(g.state.waveIndex).toBe(WAVES.length + 1);
    expect(g.state.aliens.some((a) => a.role === 'assault')).toBe(true);
    // Beaten (test-side: the last wave is over and every attacker gone): Act 2 is complete, and Act 3 begins.
    g.state.waveIndex = ALL_WAVES.length;
    g.state.aliens = [];
    steps(g, 1);
    expect(g.state.act).toBe(3);
    expect(g.state.outcome).toBeNull();
  });
});

describe('Act 2 alerts', () => {
  const find = (g: Game, kind: string) => deriveAlerts(g).find((a) => a.kind === kind);

  it('warns when food runs low, and when the colonists are short of something', () => {
    const g = act2Game();
    const hab = put(g, 'habitat', 1, 3);
    chargedBattery(g, -2, 0);
    crewIn(g, hab, 4, { food: 20 });
    steps(g, 1);
    const food = find(g, 'food')!;
    expect(food.severity).toBe('warn');
    expect(food.detail).toMatch(/20 kg in the habitat, 32 kg eaten a sol/);
    expect(find(g, 'colonists')).toBeUndefined();
    g.ledger.post('food', bAcc(hab), 'wreck', 20);
    const c = find(g, 'colonists')!;
    expect(c.severity).toBe('bad');
    expect(c.detail).toMatch(/Short of food/);
    expect(find(g, 'food')!.severity).toBe('bad');
  });

  it('warns about the second ship near the deadline while room or the reserve is missing', () => {
    const g = act2Game();
    const hab = put(g, 'habitat', 1, 3);
    chargedBattery(g, -2, 0);
    crewIn(g, hab, 4);
    g.state.tick = CREW2_TICK - SHIP2_WARN - 10;
    expect(find(g, 'ship2')).toBeUndefined();
    g.state.tick = CREW2_TICK - SHIP2_WARN + 10;
    const a = find(g, 'ship2')!;
    expect(a.severity).toBe('warn');
    expect(a.detail).toMatch(/room 4\/8/);
    expect(a.detail).toContain(`methane 0/${RESERVE_CH4_KG} kg`);
    g.state.tick = CREW2_TICK - 500;
    expect(find(g, 'ship2')!.severity).toBe('bad');
  });
});

describe('operations in Act 2', () => {
  it('Operation 04 is locked in Act 1 and unlocks with its missions in Act 2; 05, 06 and 08 gain missions', () => {
    const g = new Game(1);
    g.step();
    const op = (id: string) => operations(g).find((o) => o.id === id)!;
    expect(op('04').status).toBe('locked');
    expect(op('04').missions).toEqual([]);
    expect(op('05').missions.map((m) => m.id)).toEqual(['habitat', 'oxygen', 'stock']);
    g.state.act = 2;
    expect(op('04').status).toBe('active');
    expect(op('04').missions.map((m) => m.id)).toEqual(['co2', 'sabatier', 'depot', 'propellant']);
    expect(op('05').missions.map((m) => m.id)).toEqual(['habitat', 'oxygen', 'stock', 'greenhouse', 'food']);
    expect(op('06').missions.map((m) => m.id)).toEqual(['landing', 'crew', 'habitat2', 'ship2', 'assault2']);
    expect(op('08').missions.map((m) => m.id)).toContain('armory');
  });

  it('latches Operation 04 missions as the chain comes up', () => {
    const g = act2Game({ haul: 5 });
    chargedBattery(g, -2, 0);
    put(g, 'co2capture', 3, 0);
    put(g, 'fueldepot', 3, 1);
    steps(g, CO2_CAPTURE_TICKS * 5);
    expect(g.state.objectivesDone).toContain('co2');
    expect(g.state.objectivesDone).toContain('depot');
    expect(g.state.objectivesDone).not.toContain('propellant');
  });
});

describe('determinism across the acts', () => {
  it('replays a whole campaign to identical per-sol hashes', () => {
    const a = new Game(WIN_SEED);
    runStrategy(a, guided);
    expect(a.state.outcome).toBe('won');
    expect(a.state.ending).toBe('coexistence');
    expect(a.state.hashes.length).toBeGreaterThanOrEqual(20);
    const r = Game.replay(WIN_SEED, a.orderLog, a.state.tick);
    expect(r.state.hashes).toEqual(a.state.hashes);
    expect(r.hashState()).toBe(a.hashState());
    expect(r.state.crew).toEqual(a.state.crew);
  }, 60_000);

  const ref = new Game(WIN_SEED);
  beforeAll(() => runStrategy(ref, guided), 60_000);
  for (const [when, from] of [['just before Act 2', () => ref.state.act2Tick - 30], ['as Act 2 begins', () => ref.state.act2Tick + 1], ['in Act 2', () => ref.state.act2Tick + 1500], ['in Act 3', () => ref.state.act3Tick + 1200]] as const) {
    it(`a save made ${when} loads and plays on identically`, () => {
      const at = from();
      const g = new Game(WIN_SEED);
      runStrategy(g, guided, at);
      const save = parseSave(serializeSave(saveGame(g)));
      const loaded = loadGame(save);
      expect(loaded.hashState()).toBe(g.hashState());
      // Both continue with a fresh controller from the same state, so they must stay identical.
      runStrategy(g, guided);
      runStrategy(loaded, guided);
      expect(loaded.state.act).toBe(3);
      expect(loaded.state.hashes).toEqual(g.state.hashes);
      expect(loaded.state.outcome).toBe(g.state.outcome);
      expect(loaded.hashState()).toBe(g.hashState());
    }, 60_000);
  }
});

describe('Act 2 expansion hostility (review follow-up)', () => {
  it('raises the floor by HOST_EXPANSION per built building beyond the free count, capped at the maximum', () => {
    const g = act2Game();
    const lander = g.lander()!;
    const built = () => g.state.buildings.filter((b) => b.built).length;
    const pad = (n: number) => {
      for (let i = 0; i < n; i++) g.state.buildings.push({ ...lander, id: g.state.nextId++, kind: 'solar', tx: 0, ty: 0 });
    };
    pad(Math.max(0, HOST_EXPANSION_FREE - built()));
    expect(g.expansionHostility()).toBe(0);
    pad(10);
    expect(g.expansionHostility()).toBe(10 * HOST_EXPANSION);
    const n = g.state.nests.find((x) => x.hp > 0)!;
    expect(g.hostilityFloorOf(n)).toBeGreaterThanOrEqual(g.state.hostilityFloor + 10 * HOST_EXPANSION);
    pad(1000);
    expect(g.hostilityFloorOf(n)).toBe(HOSTILITY_MAX);
  });

  it('is zero in Act 1, whatever the colony size', () => {
    const g = new Game(1);
    const lander = g.lander()!;
    for (let i = 0; i < 60; i++) g.state.buildings.push({ ...lander, id: g.state.nextId++, kind: 'solar', tx: 0, ty: 0 });
    expect(g.expansionHostility()).toBe(0);
  });

  it('a switched-off habitat is no room for the second ship', () => {
    const g = act2Game();
    const hab = put(g, 'habitat', 3, 3);
    expect(g.habitatCapacity()).toBe(HABITAT_CAPACITY);
    hab.enabled = false;
    expect(g.habitatCapacity()).toBe(0);
  });
});
