import { describe, expect, it } from 'vitest';
import { ALL_WAVES, BUILDINGS, MATERIALS, TICKS_PER_SOL } from '../engine/constants.ts';
import { Game, bAcc, nestCenter, rAcc, type Building } from '../engine/game.ts';
import { currentObjective } from '../engine/objectives.ts';
import { parseSave, saveGame, serializeSave } from '../engine/persist.ts';
import { HOLD_TICKS, OPENINGS, PATHS, PATH_IDS, WAKE_MAX, WAKE_PERIOD, type Path } from '../engine/truth.ts';
import { journal } from '../web/journal.ts';

/** A colony whose second crew is safe, with everything the paths need at the lander, at the moment Act 3 begins. */
function colony(seed = 1): Game {
  const g = new Game(seed);
  g.step();
  const home = put(g, 'habitat', -4, 3);
  home.hp = g.lander()!.hp = 1_000_000;
  for (const m of ['food', 'water', 'o2'] as const) g.ledger.post(m, 'earth', bAcc(home), 5000);
  for (const [m, q] of [['water', 3000], ['metal', 3000], ['parts', 400]] as const) g.ledger.post(m, 'earth', bAcc(g.lander()!), q);
  Object.assign(g.state, { act: 2, crewLanded: true, ship2Landed: true, tick: 21 * TICKS_PER_SOL + 1, waveIndex: ALL_WAVES.length });
  g.state.crew.colonists = 4;
  g.state.people.next = 1_000_000;
  for (const c of ['scout', 'mine', 'haul', 'build', 'repair'] as const) g.order({ type: 'priority', category: c, value: 0 });
  g.step();
  g.state.people.next = 1_000_000;
  for (const n of g.state.nests) n.nextRaid = 1_000_000;
  return g;
}
function put(g: Game, kind: Building['kind'], dx: number, dy: number): Building {
  const b: Building = { ...structuredClone(g.lander()!), id: g.state.nextId++, kind, tx: g.cx + dx, ty: g.cy + dy, hp: BUILDINGS[kind].hp, built: true, enabled: true, jam: 0, work: 0 };
  g.state.buildings.push(b);
  return b;
}
const run = (g: Game, until: () => boolean, max: number) => { for (let i = 0; i < max && !until() && !g.state.outcome; i++) g.step(); };
function decided(p: Path, seed = 1): Game {
  const g = colony(seed);
  for (const o of g.state.truth.openings) o.heard = true;
  g.order({ type: 'path', path: p });
  g.step();
  expect(g.state.truth.path).toBe(p);
  return g;
}
/** Every opening has what it needs but the last kilo of one, which a robot is standing there to give. */
function lastGift(g: Game): void {
  const p = PATHS[g.state.truth.path!];
  for (const o of g.state.truth.openings) o.given = p.each;
  const o = g.state.truth.openings[0];
  o.given = p.each - 1;
  const r = g.state.robots[0];
  for (const m of MATERIALS) if (m !== 'J') g.ledger.post(m, rAcc(r), 'wreck', g.ledger.get(rAcc(r), m));
  g.ledger.post(p.material, 'earth', rAcc(r), 1);
  Object.assign(r, nestCenter(o), { task: { type: 'give', opening: o.id, phase: 'deliver' } });
  g.step();
  expect(g.state.truth.hold).toBeGreaterThan(0);
}

describe('the ground opens', () => {
  it('when the second assault is beaten, in three places robots can reach', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const g = colony(seed);
      expect(g.state.act).toBe(3);
      expect(g.state.outcome).toBeNull();
      const os = g.state.truth.openings;
      expect(os.length).toBe(OPENINGS.length);
      for (const o of os) {
        expect(g.occupied(o.tx, o.ty)).toBeUndefined();
        expect(g.isExplored(o.tx, o.ty)).toBe(true);
        expect(g.canPlace('solar', o.tx, o.ty)).toContain('open');
      }
    }
  });

  it('robots listen by themselves, and the colony learns one thing at a time', () => {
    const g = colony();
    expect(currentObjective(g)?.mission.id).toBeDefined();
    const before = journal(g).length;
    run(g, () => g.state.truth.openings.some((o) => o.heard), 3000);
    expect(journal(g).length).toBe(before + 1);
    for (const p of PATH_IDS) expect(g.canChoose(p)).toContain('Listen');
    run(g, () => g.state.truth.openings.every((o) => o.heard), 3000);
    expect(g.canChoose('coexistence')).toBeNull();
    expect(g.ledger.audit()).toEqual([]);
  });

  it('left alone, it wakes and the campaign is lost', () => {
    const g = colony();
    const due = g.wakesIn();
    g.state.truth.wake = WAKE_MAX - 1;
    run(g, () => false, WAKE_PERIOD + 1);
    expect(due).toBeGreaterThan(4 * TICKS_PER_SOL);
    expect([g.state.outcome, g.state.ending]).toEqual(['lost', 'awakening']);
  });
});

describe('the choice', () => {
  it('is made once', () => {
    const g = decided('coexistence');
    g.order({ type: 'path', path: 'conquest' });
    g.step();
    expect(g.state.truth.path).toBe('coexistence');
  });

  it('needs the group that stands behind it, and costs the trust of the other', () => {
    for (const p of PATH_IDS) {
      const g = colony();
      for (const o of g.state.truth.openings) o.heard = true;
      g.state.people.stance[PATHS[p].by] = -1;
      expect(g.canChoose(p)).toContain('refuse');
      g.state.people.stance[PATHS[p].by] = 0;
      const was = { ...g.state.people.trust };
      g.order({ type: 'path', path: p });
      g.step();
      expect(g.state.people.trust[PATHS[p].by]).toBeGreaterThan(was[PATHS[p].by]);
      expect(g.state.people.trust[PATHS[p].against]).toBeLessThan(was[PATHS[p].against]);
    }
  });

  it('changes the rules', () => {
    const peace = decided('coexistence');
    const n = peace.state.nests.find((x) => x.hp > 0)!;
    n.discovered = true;
    peace.state.explored.fill(1);
    expect(peace.offLimits()).toBe(true);
    expect(peace.canPlace('solar', n.tx + 3, n.ty)).toMatch(/their ground|Outside|steep/);
    peace.state.robots[0].armed = true;
    peace.order({ type: 'attack', robotId: peace.state.robots[0].id, nestId: n.id });
    peace.step();
    expect(peace.state.robots[0].task?.type).not.toBe('attack');
    const anger = (g: Game) => g.state.nests.reduce((q, x) => q + x.hostility, 0);
    expect(anger(decided('conquest'))).toBeGreaterThan(anger(decided('coexistence')));
  });
});

describe('the endings', () => {
  it('robots carry what the path asks for, and the ledger closes', () => {
    for (const p of PATH_IDS) {
      const g = decided(p);
      run(g, () => g.state.truth.openings.some((o) => o.given > 0), 2000);
      const { material } = PATHS[p];
      const given = g.state.truth.openings.reduce((q, o) => q + o.given, 0);
      expect(given).toBeGreaterThan(0);
      expect(g.ledger.get('deep', material)).toBe(given);
      expect(g.ledger.audit()).toEqual([]);
    }
  });

  it('come one sol after the last opening', () => {
    for (const p of PATH_IDS) {
      const g = decided(p);
      lastGift(g);
      const wake = g.state.truth.wake;
      run(g, () => false, HOLD_TICKS + 5);
      expect([g.state.outcome, g.state.ending]).toEqual(['won', p]);
      expect(g.state.truth.wake).toBe(wake);
      expect(g.ledger.audit()).toEqual([]);
    }
  });

  it('giving the water back calms the burrows; joining it feeds the grid', () => {
    const g = decided('coexistence');
    const n = g.state.nests.find((x) => x.hp > 0)!;
    const before = g.hostilityFloorOf(n);
    lastGift(g);
    expect(g.hostilityFloorOf(n)).toBeLessThan(before);
    const w = decided('awakening');
    lastGift(w);
    w.step();
    expect(w.ledger.get('deep', 'J')).toBeLessThan(0);
    expect(w.ledger.audit()).toEqual([]);
  });

  it('conquest also comes when no burrow is left standing', () => {
    const g = decided('conquest');
    for (const n of g.state.nests) n.hp = 0;
    g.step();
    expect(g.state.ending).toBe('conquest');
  });

  it('a colony that falls with people in it is an extinction', () => {
    const g = colony();
    g.state.crew.colonists = 0;
    g.step();
    expect([g.state.outcome, g.state.ending]).toEqual(['lost', 'extinction']);
  });
});

it('the choice is saved, and nonsense is not', () => {
  const g = new Game(3);
  g.order({ type: 'path', path: 'conquest' });
  g.step();
  const text = serializeSave(saveGame(g));
  expect(parseSave(text)).toBeDefined();
  expect(() => parseSave(text.replace('"conquest"', '"surrender"'))).toThrow(/not a path/);
});
