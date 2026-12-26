import { describe, expect, it } from 'vitest';
import { BUILDINGS, HABITS, LEARN_MIN, LEARN_NOTICE, SABOTAGE_TICKS, TICKS_PER_SOL, TILE, type Habit } from '../engine/constants.ts';
import { Game, buildingCenter, nestCenter, type Alien, type Building } from '../engine/game.ts';
import { deriveAlerts } from '../web/alertRules.ts';
import { journal } from '../web/journal.ts';

/** A quiet colony with its crew down, at the end of a sol of the given act. */
function colony(act: 1 | 2 = 2): Game {
  const g = new Game(1);
  g.state.explored.fill(1);
  for (const c of ['scout', 'mine', 'haul', 'build', 'repair'] as const) g.order({ type: 'priority', category: c, value: 0 });
  g.step();
  put(g, 'habitat', -4, 3);
  g.state.crewLanded = true;
  g.state.crew.colonists = 4;
  g.state.act = act;
  g.state.tick = 11 * TICKS_PER_SOL;
  return g;
}
function put(g: Game, kind: Building['kind'], dx: number, dy: number): Building {
  const b: Building = { ...structuredClone(g.lander()!), id: g.state.nextId++, kind, tx: g.cx + dx, ty: g.cy + dy, hp: BUILDINGS[kind].hp, built: true, enabled: true, jam: 0, work: 0 };
  g.state.buildings.push(b);
  return b;
}
/** A creature standing at (x, y), as a burrow would have sent it. */
function creature(g: Game, x: number, y: number, over: Partial<Alien> = {}): Alien {
  const a: Alien = { id: g.state.nextId++, kind: 'crawler', x, y, hp: 500, maxHp: 500, dmg: 1, arrival: false, target: null, role: 'assault', nest: g.state.nests[0].id, lvl: 4, timer: 0, wx: x, wy: y, seen: false, ...over };
  g.state.aliens.push(a);
  return a;
}
/** Runs to the next end of sol, with the evidence as given. */
function settle(g: Game, seen: Partial<Record<Habit, number>>): void {
  Object.assign(g.state.learned.seen, seen);
  g.state.tick = Math.ceil(g.state.tick / TICKS_PER_SOL) * TICKS_PER_SOL;
  g.step();
}
/** What a creature decides to go for from where it stands. */
function choice(g: Game, a: Alien): Alien['target'] {
  a.target = null;
  g.step();
  return a.target;
}

describe('what the burrows learn', () => {
  it.each(HABITS)('answers %s once there is enough of it, after a warning', (h) => {
    const g = colony();
    settle(g, { [h]: LEARN_MIN[h] - 1 });
    expect(g.state.learned.habit).toBeNull();
    settle(g, { [h]: LEARN_MIN[h] });
    expect(g.state.learned.habit).toBe(h);
    expect(g.habit()).toBeNull(); // announced, not in effect yet
    expect(g.log.some((e) => e.text.includes('have learned'))).toBe(true);
    g.state.tick += LEARN_NOTICE;
    expect(g.habit()).toBe(h);
  });

  it('forgets a colony that changes, and says so', () => {
    const g = colony();
    settle(g, { turrets: LEARN_MIN.turrets });
    for (let i = 0; i < 3; i++) settle(g, {});
    expect(g.state.learned.habit).toBeNull();
    expect(g.state.stats.adapted).toBe(1);
  });

  it('does not change its mind for a small difference', () => {
    const g = colony();
    settle(g, { turrets: LEARN_MIN.turrets * 2 });
    settle(g, { turrets: LEARN_MIN.turrets, arms: Math.floor(LEARN_MIN.arms * 11 / 10) });
    expect(g.state.learned.habit).toBe('turrets');
    settle(g, { turrets: LEARN_MIN.turrets, arms: LEARN_MIN.arms * 2 });
    expect(g.state.learned.habit).toBe('arms');
  });

  it('learns nothing before the crew lands, and answers nothing in Act 1', () => {
    const g = colony(1);
    settle(g, { turrets: LEARN_MIN.turrets * 3 });
    expect(g.state.learned.habit).toBeNull();
    g.state.crewLanded = false;
    g.state.learned.seen.power = 0;
    const p = put(g, 'solar', 6, 0);
    creature(g, buildingCenter(p).x + 2 * TILE, buildingCenter(p).y);
    for (let i = 0; i < 40; i++) g.step();
    expect(g.state.learned.seen.power).toBe(0);
  });

  it('knows about the panels only once a creature is near enough to see them', () => {
    const g = colony();
    const p = put(g, 'solar', 6, 0);
    const c = nestCenter(g.state.nests[0]);
    const a = creature(g, c.x, c.y, { role: 'observer', timer: 5000 });
    for (let i = 0; i < 40; i++) g.step();
    expect(g.state.learned.seen.power).toBe(0);
    Object.assign(a, { x: buildingCenter(p).x + 2 * TILE, y: buildingCenter(p).y });
    Object.assign(a, { wx: a.x, wy: a.y });
    for (let i = 0; i < 40; i++) g.step();
    expect(g.state.learned.seen.power).toBeGreaterThan(0);
  });
});

describe('how they answer', () => {
  const learned = (g: Game, habit: Habit | null) => { g.state.learned.habit = habit; g.state.learned.from = 0; if (habit) g.state.learned.seen[habit] = 1000; };

  it('goes around what the turrets cover', () => {
    const g = colony();
    const near = put(g, 'lab', 10, 0);
    put(g, 'turret', 10, 3);
    put(g, 'turret', 12, 3);
    const open = put(g, 'lab', 10, -12);
    const c = buildingCenter(near);
    const a = creature(g, c.x, c.y - 5 * TILE);
    expect(choice(g, a)).toEqual({ k: 'b', id: near.id });
    learned(g, 'turrets');
    expect(choice(g, a)).toEqual({ k: 'b', id: open.id });
  });

  it.each([['power', 'battery'], ['mining', 'smelter']] as const)('%s: goes for a %s over something closer', (habit, kind) => {
    const g = colony();
    const near = put(g, 'lab', 8, 0);
    const wanted = put(g, kind, 14, 0);
    const c = buildingCenter(near);
    const a = creature(g, c.x + 260, c.y);
    expect(choice(g, a)).toEqual({ k: 'b', id: near.id });
    learned(g, habit);
    expect(choice(g, a)).toEqual({ k: 'b', id: wanted.id });
  });

  it('brings brutes against armed robots', () => {
    const brutes = (habit: Habit | null) => {
      const g = colony();
      learned(g, habit);
      const n = g.state.nests[0];
      for (const m of g.state.nests) if (m !== n) m.hp = 0;
      n.hostility = 1000;
      n.nextRaid = g.state.tick;
      g.step();
      const raid = g.state.aliens.filter((x) => x.role === 'raid');
      expect(raid.length).toBeGreaterThan(3);
      return raid.filter((x) => x.kind === 'brute').length;
    };
    expect(brutes('arms')).toBeGreaterThan(brutes(null));
  });
});

describe('a turned robot inside the base', () => {
  it('switches a factory off without breaking it, then goes for another', () => {
    const g = colony();
    const a1 = put(g, 'printer', 8, 0);
    const a2 = put(g, 'smelter', 13, 0);
    const r = g.state.robots.pop()!;
    const c = buildingCenter(a1);
    const a = creature(g, c.x + 50, c.y, { kind: 'turned', robot: r });
    for (let i = 0; i < 40 && !a1.jam; i++) g.step();
    expect(a1.jam).toBeGreaterThan(SABOTAGE_TICKS - 5);
    expect(a1.hp).toBe(BUILDINGS.printer.hp);
    expect(a.target).toEqual({ k: 'b', id: a2.id });
    expect(g.state.stats.sabotaged).toBe(1);
  });
});

describe('what the player is told', () => {
  it('has a card with what to do about it, and an entry in the evidence', () => {
    const g = colony();
    expect(deriveAlerts(g).some((a) => a.kind === 'learned')).toBe(false);
    settle(g, { mining: LEARN_MIN.mining });
    const card = deriveAlerts(g).find((a) => a.kind === 'learned');
    expect(card?.title).toContain('where you dig');
    expect(card?.detail).toContain('Dig outside their territory');
    expect(journal(g).some((c) => c.id === 'learned')).toBe(true);
  });
});
