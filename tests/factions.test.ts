import { describe, expect, it } from 'vitest';
import { ALL_WAVES, BUILDINGS, CREW2_PARTS, CREW2_TICK, LIFE_PERIOD, NEST_HP, TICKS_PER_SOL } from '../engine/constants.ts';
import {
  ADVANCE_METAL_KG, ADVANCE_PARTS, COMPANY_HIGH_PARTS, FACTIONS, OFFER_FIRST, OFFER_OPEN, PROJECTS, PROJECT_IDS, QUIET_CALM, TRUST_AGAINST, TRUST_BROKEN,
  TRUST_KEPT, TRUST_NO, TRUST_NO_RIVAL, TRUST_SILENCE, TRUST_START, TRUST_YES, type Faction, type Project,
} from '../engine/factions.ts';
import { Game, bAcc, type Building } from '../engine/game.ts';
import { planColony } from '../engine/planner.ts';
import { deriveAlerts } from '../web/alertRules.ts';

/** A quiet colony at the start of Act 2: crew at home, burrows known, robots told to do nothing. */
function colony(seed = 1): Game {
  const g = new Game(seed);
  g.state.explored.fill(1);
  for (const c of ['scout', 'mine', 'haul', 'build', 'repair'] as const) g.order({ type: 'priority', category: c, value: 0 });
  g.step();
  const home = put(g, 'habitat', -4, 3);
  home.hp = g.lander()!.hp = 1_000_000; // whatever comes out of a tunnel does not end the test
  for (const m of ['food', 'water', 'o2'] as const) g.ledger.post(m, 'earth', bAcc(home), 300);
  g.ledger.post('J', 'sun', bAcc(g.lander()!), 1_000_000);
  Object.assign(g.state, { crewLanded: true, act: 2, act2Tick: 11 * TICKS_PER_SOL, tick: 11 * TICKS_PER_SOL + 1 });
  g.state.waveIndex = ALL_WAVES.filter((w) => w.tick < CREW2_TICK).length; // the first assault is over
  g.state.crew.colonists = 4;
  for (const n of g.state.nests) Object.assign(n, { discovered: true, nextRaid: 1_000_000 }); // nobody attacks
  return g;
}
function put(g: Game, kind: Building['kind'], dx: number, dy: number): Building {
  const b: Building = { ...structuredClone(g.lander()!), id: g.state.nextId++, kind, tx: g.cx + dx, ty: g.cy + dy, hp: BUILDINGS[kind].hp, built: true, enabled: true, jam: 0, work: 0 };
  g.state.buildings.push(b);
  return b;
}
const steps = (g: Game, n: number) => { for (let i = 0; i < n; i++) { g.step(); expect(g.ledger.audit()).toEqual([]); } };
function offer(g: Game, id: Project, rival: Project | null = null): void {
  g.state.people.offer = { id, rival, until: g.state.tick + OFFER_OPEN };
  g.state.people.next = 1_000_000; // nothing else is put to the player
}
function answer(g: Game, id: Project, yes: boolean): void {
  offer(g, id);
  g.order({ type: 'answer', project: id, yes });
  g.step();
}
/** Brings an accepted project to its end. */
function finish(g: Game, id: Project): void {
  g.state.people.running.find((r) => r.id === id)!.end = g.state.tick;
  g.step();
}
/** Puts a group's trust just beside a limit and lets an answer push it over. */
function lose(g: Game, f: Faction): void {
  g.state.people.trust[f] = 30;
  answer(g, PROJECT_IDS.find((p) => PROJECTS[p].by === f)!, false);
  expect(g.refuses(f)).toBe(true);
}

describe('proposals', () => {
  it('come in Act 2, one at a time, and lapse without an answer', () => {
    const g = colony();
    steps(g, OFFER_FIRST + 1);
    const { id, rival } = g.state.people.offer!;
    expect(deriveAlerts(g).some((a) => a.kind === 'proposal')).toBe(true);
    steps(g, OFFER_OPEN + 1);
    expect(g.state.people.offer).toBeNull();
    for (const p of [id, rival!]) expect(g.state.people.trust[PROJECTS[p].by]).toBe(TRUST_START + TRUST_SILENCE);
    expect(g.state.people.asked).toEqual([id, rival]);
  });

  it('never come before Act 2', () => {
    const g = colony();
    g.state.act = 1;
    g.state.waveIndex = 0;
    g.state.tick = 9000;
    g.state.crewLanded = false;
    for (let i = 0; i < 900; i++) g.step();
    expect(g.state.people.offer).toBeNull();
    expect(g.state.people.asked).toEqual([]);
  });

  it('come in pairs from different groups, the rival first, and never the same one twice running', () => {
    const g = colony();
    put(g, 'turret', 4, 0);
    put(g, 'smelter', 4, 3);
    let last: Project[] = [];
    for (let i = 0; i < 4; i++) {
      g.state.people.next = g.state.tick + 1;
      steps(g, 2);
      const { id, rival } = g.state.people.offer!;
      expect(PROJECTS[rival!].by).not.toBe(PROJECTS[id].by);
      if (i === 0) expect(PROJECTS[rival!].by).toBe(PROJECTS[id].against);
      expect(last).not.toContain(id);
      last = [id, rival!];
      g.order({ type: 'answer', project: id, yes: true });
      g.step();
      expect(g.state.people.asked).toContain(id);
      expect(g.state.people.asked).not.toContain(rival);
    }
  });

  it('only one of a pair goes ahead: the other group loses trust, and nobody else does', () => {
    for (const chosen of ['gunners', 'probe'] as const) {
      const g = colony();
      offer(g, 'gunners', 'probe');
      g.order({ type: 'answer', project: chosen, yes: true });
      g.step();
      const [won, lost] = chosen === 'gunners' ? ['military', 'science'] as const : ['science', 'military'] as const;
      expect(g.state.people.running.map((r) => r.id)).toEqual([chosen]);
      expect(g.state.people.trust).toEqual({ company: TRUST_START, colonists: TRUST_START, [won]: TRUST_START + TRUST_YES, [lost]: TRUST_START + TRUST_AGAINST });
      expect(g.state.people.offer).toBeNull();
    }
  });

  it('turning both down costs both, and neither insists', () => {
    const g = colony();
    offer(g, 'gunners', 'probe');
    g.order({ type: 'answer', project: 'gunners', yes: false });
    g.step();
    expect(g.state.people.trust).toMatchObject({ military: TRUST_START + TRUST_NO, science: TRUST_START + TRUST_NO });
    expect(g.state.people.running).toEqual([]);
    expect(g.state.people.asked).toEqual(['gunners', 'probe']);
  });

  it('alone, please one group and annoy another; a no costs less than silence', () => {
    const g = colony();
    answer(g, 'gunners', true);
    expect(g.state.people.trust.military).toBe(TRUST_START + TRUST_YES);
    expect(g.state.people.trust.science).toBe(TRUST_START + TRUST_AGAINST);
    answer(g, 'pantry', false);
    expect(g.state.people.trust.colonists).toBe(TRUST_START + TRUST_NO);
    expect(g.state.people.trust.company).toBe(TRUST_START + TRUST_NO_RIVAL);
    expect(TRUST_NO).toBeGreaterThan(TRUST_SILENCE);
  });

  it('cannot be accepted without the parts, or answered when nobody asked', () => {
    const g = colony();
    const l = g.lander()!;
    g.ledger.post('parts', bAcc(l), 'wreck', g.stock(l, 'parts'));
    answer(g, 'probe', true);
    expect(g.state.people.offer?.id).toBe('probe');
    expect(g.state.people.running).toEqual([]);
    g.order({ type: 'answer', project: 'strike', yes: true });
    g.step();
    expect(g.state.people.running).toEqual([]);
  });
});

describe('what a refusal costs', () => {
  it('scientists stop the upgrades', () => {
    const g = colony();
    put(g, 'lab', 6, 0);
    g.state.research.points = 100;
    expect(g.canResearch('weak-points')).toBeNull();
    lose(g, 'science');
    expect(g.canResearch('weak-points')).toContain('refuse');
  });

  it('soldiers arm no more robots', () => {
    const g = colony();
    g.ledger.post('module', 'earth', bAcc(g.lander()!), 1);
    expect(g.canArm()).toBeNull();
    lose(g, 'military');
    g.order({ type: 'arm', robotId: g.state.robots[0].id });
    g.step();
    expect(g.state.robots[0].armPending).toBe(false);
  });

  it('colonists build no robots', () => {
    const g = colony();
    lose(g, 'colonists');
    const bay = put(g, 'robotbay', 6, 0);
    bay.queue = 1;
    g.ledger.post('parts', 'earth', bAcc(bay), 50);
    g.state.crew.health = 100;
    for (let i = 0; i < 50; i++) g.step();
    expect(bay.work).toBe(0);
  });

  it('the company sends no parts with the second ship, or more if it is pleased', () => {
    const landed = (trust: number, stance: number) => {
      const g = colony();
      put(g, 'habitat', -8, 3);
      for (let i = 0; i < 3; i++) {
        const d = put(g, 'fueldepot', 6 + i * 3, 6);
        g.ledger.post('ch4', 'earth', bAcc(d), 200);
        g.ledger.post('o2', 'earth', bAcc(d), 300);
      }
      g.state.people.trust.company = trust;
      g.state.people.stance.company = stance;
      g.state.people.next = 1_000_000;
      g.state.tick = CREW2_TICK - 1;
      const before = g.stock(g.lander()!, 'parts');
      for (let i = 0; i < 3 && !g.state.ship2Landed; i++) g.step();
      expect(g.state.ship2Landed).toBe(true);
      return g.stock(g.lander()!, 'parts') - before;
    };
    expect(landed(50, 0)).toBe(CREW2_PARTS);
    expect(landed(10, -1)).toBe(0);
    expect(landed(90, 1)).toBe(CREW2_PARTS + COMPANY_HIGH_PARTS);
  });

  it('is lifted only once trust is clearly back', () => {
    const g = colony();
    lose(g, 'military');
    g.state.people.trust.military = 20;
    answer(g, 'gunners', true); // 30: not enough
    expect(g.refuses('military')).toBe(true);
    answer(g, 'gunners', true); // 40
    expect(g.refuses('military')).toBe(false);
  });
});

describe('what the projects do', () => {
  it('listening calms every burrow for good', () => {
    const g = colony();
    const n = g.state.nests.find((x) => x.hp > 0)!;
    const high = g.hostilityFloorOf(n);
    answer(g, 'quiet', true);
    expect(g.runs('quiet')).toBe(true);
    finish(g, 'quiet');
    expect(g.hostilityFloorOf(n)).toBeLessThanOrEqual(high - QUIET_CALM + 1);
  });

  it('a strike hurts the nearest burrow, or misses and angers them all', () => {
    let hit = 0;
    let missed = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const g = colony(seed);
      answer(g, 'strike', true);
      finish(g, 'strike');
      const hurt = g.state.nests.some((n) => n.hp > 0 && n.hp < NEST_HP);
      if (hurt) hit++;
      else { missed++; expect(g.state.stats.projectsFailed).toBe(1); }
    }
    expect(hit).toBeGreaterThan(0);
    expect(missed).toBeGreaterThan(0);
  });

  it('the advance gives parts now, and trust hangs on the metal', () => {
    for (const kept of [true, false]) {
      const g = colony();
      const before = g.stock(g.lander()!, 'parts');
      answer(g, 'advance', true);
      expect(g.stock(g.lander()!, 'parts')).toBe(before + ADVANCE_PARTS);
      if (kept) g.state.stats.metalMade += ADVANCE_METAL_KG;
      finish(g, 'advance');
      expect(g.state.people.trust.company).toBe(TRUST_START + TRUST_YES + (kept ? TRUST_KEPT : TRUST_BROKEN));
      expect(g.ledger.audit()).toEqual([]);
    }
  });

  it('a turret by the door counts only if it is a new one', () => {
    const g = colony();
    put(g, 'turret', -4, 6);
    answer(g, 'shelter', true);
    expect(g.promise('shelter', g.state.people.running[0].from)).toEqual({ have: 0, need: 1 });
    put(g, 'turret', -7, 3);
    expect(g.promise('shelter', g.state.people.running[0].from)).toEqual({ have: 1, need: 1 });
  });

  it('a promise is kept the moment it is met, not on its last day', () => {
    const g = colony();
    answer(g, 'shelter', true);
    put(g, 'turret', -4, 6);
    g.step();
    expect(g.runs('shelter')).toBe(false);
    expect(g.state.people.trust.colonists).toBe(TRUST_START + TRUST_YES + TRUST_KEPT);
  });

  it('the robots build the turret that was promised, where it covers the habitat', () => {
    const g = colony();
    const asked = () => planColony(g).orders.find((o) => o.why === 'We promised a turret by the door')?.order;
    expect(asked()).toBeUndefined();
    answer(g, 'shelter', true);
    const o = asked();
    expect(o).toMatchObject({ type: 'place', kind: 'turret' });
    g.order(o!);
    g.step();
    expect(g.turretsAtHome(false)).toBe(1);
    expect(asked()).toBeUndefined(); // one is on its way
  });

  it('people at the turrets make them hit harder, while it lasts', () => {
    const g = colony();
    const usual = g.turretPct();
    answer(g, 'gunners', true);
    expect(g.turretPct()).toBeGreaterThan(usual);
    finish(g, 'gunners');
    expect(g.turretPct()).toBe(usual);
  });
});

it('going hungry costs the colonists’ trust', () => {
  const g = colony();
  g.state.people.next = 1_000_000;
  const h = g.habitat()!;
  g.ledger.post('food', bAcc(h), 'wreck', g.stock(h, 'food'));
  for (let i = 0; i <= LIFE_PERIOD; i++) g.step();
  expect(g.state.people.trust.colonists).toBeLessThan(TRUST_START);
});

it('every group asks for two things, and has someone against each', () => {
  for (const f of FACTIONS) expect(PROJECT_IDS.filter((p) => PROJECTS[p].by === f).length).toBe(2);
  for (const p of PROJECT_IDS) expect(PROJECTS[p].against).not.toBe(PROJECTS[p].by);
});
