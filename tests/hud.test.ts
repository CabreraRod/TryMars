// Client-side logic of the map overlays: alert derivation, the habitat
// projection, and minimap coordinate mapping. Pure functions of a Game; some
// tests poke state fields directly to set up a situation (test-side only).

import { describe, expect, it } from 'vitest';
import { careful, runStrategy } from '../cli/strategies.ts';
import { CREW_LANDING_TICK, DUST_START, MAP_H, MAP_W, RAID_WARNING, TICKS_PER_SOL, TILE } from '../engine/constants.ts';
import { Game, nestCenter, type Alien } from '../engine/game.ts';
import { AlertMemory, DUST_FORECAST, deriveAlerts, projectStock, sortAlerts, type Alert } from '../web/alertRules.ts';
import { MINIMAP_SIZE, centiToMinimap, minimapToCenti, staticKey, viewportRect, visibleAliens } from '../web/minimap.ts';
import { MAP_PX } from '../web/view.ts';

function stepTo(g: Game, tick: number, mem?: AlertMemory): void {
  while (g.state.tick < tick && !g.state.outcome) {
    g.step();
    if (mem && g.state.tick % 10 === 0) mem.observe(g);
  }
}
const kinds = (list: Alert[]) => list.map((a) => a.kind);
const find = (g: Game, kind: Alert['kind'], mem?: AlertMemory) => deriveAlerts(g, mem).find((a) => a.kind === kind);

describe('projectStock', () => {
  it('extrapolates linearly with integer maths', () => {
    expect(projectStock(100, 50, 1000, 2000)).toBe(200);
    expect(projectStock(100, 100, 1000, 5000)).toBe(100);
    expect(projectStock(10, 0, 3, 1)).toBe(13); // floor(10 / 3) = 3
  });
  it('never goes below zero and handles no history', () => {
    expect(projectStock(10, 50, 100, 1000)).toBe(0);
    expect(projectStock(42, 0, 0, 1000)).toBe(42);
  });
});

describe('alert derivation', () => {
  it('a fresh match has no alerts', () => {
    const g = new Game(1);
    g.step();
    expect(deriveAlerts(g, new AlertMemory())).toEqual([]);
  });

  it('forecasts the dust storm, then reports it active', () => {
    const g = new Game(1);
    stepTo(g, DUST_START - DUST_FORECAST - 1);
    expect(find(g, 'dust')).toBeUndefined();
    stepTo(g, DUST_START - DUST_FORECAST);
    expect(find(g, 'dust')?.title).toBe('Dust storm in 0.30 sol');
    stepTo(g, DUST_START);
    expect(find(g, 'dust')?.title).toBe('Dust storm');
  });

  it('groups stranded robots and targets each one in turn', () => {
    const g = new Game(1);
    g.step();
    const [a, b] = g.state.robots;
    a.dead = true;
    b.dead = true;
    const al = find(g, 'stranded')!;
    expect(al.severity).toBe('bad');
    expect(al.title).toBe('Robots stranded: 2');
    expect(al.targets.map((t) => t.select)).toEqual([{ k: 'r', id: a.id }, { k: 'r', id: b.id }]);
  });

  it('shows a raid from the "Movement detected" warning until it spawns', () => {
    const g = new Game(3);
    g.state.act = 2; // raids only come after first contact
    const n = g.state.nests[0];
    n.hostility = 600; // level 3: raids are scheduled
    let warnedAt = -1;
    for (let i = 0; i < 3000 && warnedAt < 0; i++) {
      g.step();
      if (g.log.some((e) => e.text.startsWith('Movement detected'))) warnedAt = g.state.tick;
    }
    expect(warnedAt).toBeGreaterThan(0);
    const raider = g.state.nests.find((q) => q.nextRaid === warnedAt - 1 + RAID_WARNING)!;
    const al = find(g, 'raid')!;
    expect(al.severity).toBe('bad');
    // An undiscovered burrow is never revealed by the card.
    expect(al.targets).toEqual(raider.discovered ? [nestCenter(raider)] : []);
    stepTo(g, raider.nextRaid);
    expect(find(g, 'raid')).toBeDefined();
    g.step(); // the raid leaves the burrow
    expect(find(g, 'raid')).toBeUndefined();
  });

  it('with Tracking, shows the raid card for the whole longer warning', () => {
    const g = new Game(3);
    g.state.research.done.push('tracking');
    const n = g.state.nests[0];
    n.nextRaid = g.state.tick + g.raidWarning() - 10; // well past the base 150-tick window
    expect(g.raidWarning()).toBeGreaterThan(RAID_WARNING);
    expect(find(g, 'raid')).toBeDefined();
  });

  it('flags a burrow that rose a level in the last sol, for one sol', () => {
    const g = new Game(1);
    g.state.act = 2; // before first contact the card stays quiet
    const mem = new AlertMemory();
    g.step();
    mem.observe(g);
    expect(find(g, 'hostility', mem)).toBeUndefined();
    const n = g.state.nests[0];
    n.discovered = true; // only known burrows get the card
    n.hostility = 300; // level 2
    g.step();
    mem.observe(g);
    const al = find(g, 'hostility', mem)!;
    expect(al.detail).toMatch(/level 2 · Hostility/);
    const at = g.state.tick;
    while (g.state.tick < at + TICKS_PER_SOL) {
      n.hostility = Math.max(n.hostility, 300);
      g.step();
    }
    mem.observe(g);
    expect(find(g, 'hostility', mem)).toBeUndefined();
  });

  it('only counts aliens inside the colony on explored ground near buildings', () => {
    const g = new Game(1);
    g.step();
    const l = g.lander()!;
    const alien: Alien = {
      id: 9999, x: l.tx * TILE + 150, y: l.ty * TILE + 150, hp: 10, maxHp: 10, dmg: 1, arrival: false, target: null,
      kind: 'crawler', role: 'raid', nest: g.state.nests[0].id, lvl: 2, timer: 0, wx: 0, wy: 0, seen: false,
    };
    g.state.aliens.push(alien);
    expect(find(g, 'aliensInside')?.title).toBe('Aliens in the colony: 1');
    alien.role = 'observer';
    expect(find(g, 'aliensInside')).toBeUndefined();
  });

  it('warns about the unbuilt habitat and counts down the crew landing', () => {
    const g = new Game(1);
    g.order({ type: 'priority', category: 'scout', value: 0 });
    stepTo(g, CREW_LANDING_TICK - 3 * TICKS_PER_SOL - 1);
    expect(find(g, 'habitat')).toBeUndefined();
    stepTo(g, CREW_LANDING_TICK - 3 * TICKS_PER_SOL);
    expect(find(g, 'habitat')?.title).toBe('Habitat not built');
    stepTo(g, CREW_LANDING_TICK - 500);
    const crew = find(g, 'crew')!;
    expect(crew.title).toBe('Crew lands in 0.50 sol');
    expect(crew.severity).toBe('bad');
    expect(crew.detail).toMatch(/habitat/);
  });

  it('a careful colony that stocks its habitat in time is not reported behind schedule at the end', () => {
    const g = new Game(1);
    const mem = new AlertMemory();
    runStrategy(g, careful, CREW_LANDING_TICK - 50, (q) => { if (q.state.tick % 10 === 0) mem.observe(q); });
    mem.observe(g);
    const hab = g.habitatStatus();
    expect(hab.built).toBe(true);
    const behind = find(g, 'habitat', mem);
    // Behind schedule only when the projection at the last sol's rate misses a target.
    const old = mem.oldest()!;
    const left = CREW_LANDING_TICK - g.state.tick;
    const dt = g.state.tick - old.tick;
    const miss = projectStock(hab.water, old.water, dt, left) < 500 || projectStock(hab.o2, old.o2, dt, left) < 400;
    expect(!!behind).toBe(miss && !(hab.water >= 500 && hab.o2 >= 400));
  });

  it('sorts urgent first, then by the fixed kind order', () => {
    const mk = (kind: Alert['kind'], severity: Alert['severity']): Alert => ({ kind, severity, title: kind, detail: '', count: 1, targets: [] });
    expect(kinds(sortAlerts([mk('factoriesOff', 'info'), mk('dust', 'warn'), mk('stranded', 'bad'), mk('raid', 'bad')])))
      .toEqual(['raid', 'stranded', 'dust', 'factoriesOff']);
  });
});

describe('minimap mapping', () => {
  it('maps minimap pixels to centi-tiles and back, clamped to the map', () => {
    expect(minimapToCenti(0, 0, MINIMAP_SIZE)).toEqual({ x: 0, y: 0 });
    expect(minimapToCenti(MINIMAP_SIZE, MINIMAP_SIZE, MINIMAP_SIZE)).toEqual({ x: MAP_W * TILE, y: MAP_H * TILE });
    expect(minimapToCenti(MINIMAP_SIZE / 2, MINIMAP_SIZE / 4, MINIMAP_SIZE)).toEqual({ x: (MAP_W * TILE) / 2, y: (MAP_H * TILE) / 4 });
    expect(minimapToCenti(-20, 999, MINIMAP_SIZE)).toEqual({ x: 0, y: MAP_H * TILE });
    const p = centiToMinimap(1200, 3600, MINIMAP_SIZE);
    expect(minimapToCenti(p.x, p.y, MINIMAP_SIZE)).toEqual({ x: 1200, y: 3600 });
  });

  it('draws the camera viewport to scale', () => {
    expect(viewportRect({ camX: 0, camY: 0, zoom: 1 }, MINIMAP_SIZE)).toEqual({ x: 0, y: 0, w: MINIMAP_SIZE, h: MINIMAP_SIZE });
    const v = viewportRect({ camX: MAP_PX / 4, camY: MAP_PX / 2, zoom: 2 }, MINIMAP_SIZE);
    expect(v).toEqual({ x: MINIMAP_SIZE / 4, y: MINIMAP_SIZE / 2, w: MINIMAP_SIZE / 2, h: MINIMAP_SIZE / 2 });
  });

  it('never shows aliens on unexplored ground', () => {
    const g = new Game(1);
    g.step();
    let hidden: { tx: number; ty: number } | null = null;
    for (let i = 0; i < MAP_W * MAP_H && !hidden; i++) if (!g.state.explored[i]) hidden = { tx: i % MAP_W, ty: Math.floor(i / MAP_W) };
    const l = g.lander()!;
    const mk = (id: number, x: number, y: number): Alien => ({
      id, x, y, hp: 10, maxHp: 10, dmg: 1, arrival: false, target: null, kind: 'crawler', role: 'raid', nest: 0, lvl: 2, timer: 0, wx: 0, wy: 0, seen: false,
    });
    g.state.aliens.push(mk(1, hidden!.tx * TILE + 50, hidden!.ty * TILE + 50), mk(2, l.tx * TILE + 50, l.ty * TILE + 50));
    expect(visibleAliens(g).map((a) => a.id)).toEqual([2]);
  });

  it('static layer key changes with exploration and buildings only', () => {
    const g = new Game(1);
    g.step();
    const k0 = staticKey(g);
    g.state.robots[0].x += 100;
    expect(staticKey(g)).toBe(k0);
    g.state.explored[0] = g.state.explored[0] ? 0 : 1;
    expect(staticKey(g)).not.toBe(k0);
  });
});
