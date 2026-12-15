// Scripted player archetypes for automated balance playthroughs.
//
// A strategy is a factory `(g) => controller`; the controller is called once
// per tick, before `g.step()`, and returns the orders to issue that tick. It
// can read the live state, so it may react (arm robots when modules arrive,
// shed load before the storm). Everything is a pure function of the game
// state, so a match is fully determined by (seed, strategy).

import { DUST_END, DUST_START, MAP_H, MAP_W, type BuildingKind, type Upgrade } from '../engine/constants.ts';
import type { Game, Order } from '../engine/game.ts';
import { LANDER_TX, LANDER_TY } from '../engine/world.ts';

export type Controller = (g: Game) => Order[];
export type Strategy = (g: Game) => Controller;

// ---------------------------------------------------------------- layout

export interface Layout {
  /** Lander's top-left tile (the lander covers 2x2). */
  lx: number;
  ly: number;
  /** Ice tile nearest to the lander. */
  ice: { tx: number; ty: number };
  /** Water plant tile: two tiles from the ice, on the lander side. */
  wx: number;
  wy: number;
}

function plantTileFor(ice: { tx: number; ty: number }, lx: number): { wx: number; wy: number } {
  return { wx: ice.tx + (ice.tx < lx ? 2 : -2), wy: Math.max(0, Math.min(MAP_W - 1, ice.ty)) };
}

/**
 * The original fixed layout, from the whole map's ice (it ignores the fog of
 * war). Only used by timetableOrders, the static order list kept for old callers.
 */
export function layout(g: Game): Layout {
  const lx = LANDER_TX;
  const ly = LANDER_TY;
  let ice = g.world.iceTiles[0];
  let bd = Infinity;
  for (const t of g.world.iceTiles) {
    const d = (t.tx - lx) * (t.tx - lx) + (t.ty - ly) * (t.ty - ly);
    if (d < bd) { bd = d; ice = t; }
  }
  return { lx, ly, ice, ...plantTileFor(ice, lx) };
}

/**
 * Where to put the water plant, from what the colony knows: the explored ice
 * tile nearest the lander whose plant tile is explored. With `avoid`, ice whose
 * plant tile lies inside a discovered burrow's territory is skipped while any
 * other choice exists. Null while no ice has been found.
 */
export function findWaterSite(g: Game, avoid: boolean): Layout | null {
  const lx = LANDER_TX;
  const ly = LANDER_TY;
  let best: Layout | null = null;
  let bd = Infinity;
  for (const t of g.world.iceTiles) {
    if (!g.isExplored(t.tx, t.ty)) continue;
    const p = plantTileFor(t, lx);
    if (!g.isExplored(p.wx, p.wy)) continue;
    let d = (t.tx - lx) * (t.tx - lx) + (t.ty - ly) * (t.ty - ly);
    if (avoid && g.territoryAt(p.wx, p.wy)) d += 10_000;
    if (d < bd) { bd = d; best = { lx, ly, ice: t, ...p }; }
  }
  return best;
}

/**
 * A build step: place `kind` at (dx, dy) from the lander, from the water plant
 * with `rel: 'water'`, or `dx` tiles from the lander toward the nearest
 * discovered burrow with `rel: 'nest'` (falls back to (dy, -2) from the lander
 * when no burrow is known 800 ticks after the step was due).
 */
export interface Step {
  at: number;
  kind: BuildingKind;
  dx: number;
  dy: number;
  rel?: 'lander' | 'water' | 'nest';
}

export type Timetable = Step[];

const FACTORIES: BuildingKind[] = ['waterplant', 'printer', 'electrolyzer'];

// ---------------------------------------------------------------- timetables

/** The original scripted colony (cli/plan.ts), kept tile-for-tile. */
export const CAREFUL: Timetable = [
  { at: 0, kind: 'solar', dx: -2, dy: 0 },
  { at: 0, kind: 'solar', dx: -2, dy: 1 },
  { at: 0, kind: 'solar', dx: -3, dy: 0 },
  { at: 0, kind: 'pad', dx: 3, dy: 1 },
  { at: 0, kind: 'battery', dx: -3, dy: 1 },
  { at: 300, kind: 'waterplant', dx: 0, dy: 0, rel: 'water' },
  { at: 300, kind: 'printer', dx: 3, dy: -1 },
  { at: 600, kind: 'solar', dx: -2, dy: 2 },
  { at: 600, kind: 'solar', dx: -3, dy: 2 },
  { at: 1500, kind: 'turret', dx: 3, dy: 1, rel: 'nest' },
  { at: 1500, kind: 'habitat', dx: 1, dy: 3 },
  { at: 2000, kind: 'electrolyzer', dx: 3, dy: 3 },
  { at: 2000, kind: 'solar', dx: -2, dy: 3 },
  { at: 2000, kind: 'solar', dx: -3, dy: 3 },
  { at: 3000, kind: 'turret', dx: -1, dy: 4 },
  { at: 3500, kind: 'battery', dx: -2, dy: -1 },
  { at: 4000, kind: 'turret', dx: 0, dy: 1, rel: 'water' },
  { at: 4500, kind: 'solar', dx: -2, dy: 4 },
  { at: 4500, kind: 'solar', dx: -3, dy: 4 },
  { at: 4600, kind: 'battery', dx: -1, dy: -1 },
  { at: 5500, kind: 'turret', dx: 4, dy: 4 },
];

/** The careful colony plus a research lab once the habitat and the defences are up. */
export const CAREFUL_LAB: Timetable = [...CAREFUL, { at: 3200, kind: 'lab', dx: 5, dy: 1 }];

/**
 * Economy first: every factory in the opening, more panels, the habitat at sol 1,
 * a single turret just before the first raid (sol 3.0) and the rest only from sol 5.5.
 */
export const GREEDY_ECO: Timetable = [
  { at: 0, kind: 'solar', dx: -2, dy: 0 },
  { at: 0, kind: 'solar', dx: -2, dy: 1 },
  { at: 0, kind: 'solar', dx: -3, dy: 0 },
  { at: 0, kind: 'pad', dx: 3, dy: 1 },
  { at: 0, kind: 'battery', dx: -3, dy: 1 },
  { at: 0, kind: 'waterplant', dx: 0, dy: 0, rel: 'water' },
  { at: 0, kind: 'printer', dx: 3, dy: -1 },
  { at: 300, kind: 'electrolyzer', dx: 3, dy: 3 },
  { at: 300, kind: 'solar', dx: -2, dy: 2 },
  { at: 300, kind: 'solar', dx: -3, dy: 2 },
  { at: 1000, kind: 'habitat', dx: 1, dy: 3 },
  { at: 1000, kind: 'solar', dx: -2, dy: 3 },
  { at: 1000, kind: 'solar', dx: -3, dy: 3 },
  { at: 2000, kind: 'battery', dx: -2, dy: -1 },
  { at: 2000, kind: 'solar', dx: -2, dy: 4 },
  { at: 2000, kind: 'solar', dx: -3, dy: 4 },
  { at: 3000, kind: 'turret', dx: 1, dy: -2 },
  { at: 3000, kind: 'battery', dx: -1, dy: -1 },
  { at: 3000, kind: 'solar', dx: -4, dy: 0 },
  { at: 3000, kind: 'solar', dx: -4, dy: 1 },
  { at: 5500, kind: 'turret', dx: -1, dy: 4 },
  { at: 6000, kind: 'turret', dx: 0, dy: 1, rel: 'water' },
  { at: 7000, kind: 'turret', dx: 4, dy: 4 },
];

/** Diagnostic variant of greedy-eco: no turret at all until sol 5.5. */
export const GREEDY_NO_EARLY_TURRET: Timetable = GREEDY_ECO.map((s) => (s.kind === 'turret' && s.at === 3000 ? { ...s, at: 5500 } : s));

/** Defence first: a turret and a battery in the opening, five turrets and three batteries by sol 4.5. */
export const TURTLE: Timetable = [
  { at: 0, kind: 'solar', dx: -2, dy: 0 },
  { at: 0, kind: 'solar', dx: -2, dy: 1 },
  { at: 0, kind: 'solar', dx: -3, dy: 0 },
  { at: 0, kind: 'pad', dx: 3, dy: 1 },
  { at: 0, kind: 'battery', dx: -3, dy: 1 },
  { at: 0, kind: 'turret', dx: 1, dy: -2 },
  { at: 300, kind: 'waterplant', dx: 0, dy: 0, rel: 'water' },
  { at: 300, kind: 'printer', dx: 3, dy: -1 },
  { at: 600, kind: 'turret', dx: -1, dy: 4 },
  { at: 600, kind: 'solar', dx: -2, dy: 2 },
  { at: 1000, kind: 'battery', dx: -2, dy: -1 },
  { at: 1000, kind: 'solar', dx: -3, dy: 2 },
  { at: 1500, kind: 'habitat', dx: 1, dy: 3 },
  { at: 1500, kind: 'turret', dx: 0, dy: 1, rel: 'water' },
  { at: 2000, kind: 'electrolyzer', dx: 3, dy: 3 },
  { at: 2000, kind: 'solar', dx: -2, dy: 3 },
  { at: 2000, kind: 'solar', dx: -3, dy: 3 },
  { at: 2500, kind: 'turret', dx: 4, dy: 4 },
  { at: 3000, kind: 'battery', dx: -1, dy: -1 },
  { at: 3500, kind: 'solar', dx: -2, dy: 4 },
  { at: 3500, kind: 'solar', dx: -3, dy: 4 },
  { at: 4500, kind: 'turret', dx: 4, dy: -2 },
];

/**
 * Habitat first: the shell, the printer and three panels in the opening (48 of
 * the 60 kit parts), then the careful colony around it.
 */
export const RUSH_HABITAT: Timetable = [
  { at: 0, kind: 'habitat', dx: 1, dy: 3 },
  { at: 0, kind: 'printer', dx: 3, dy: -1 },
  { at: 0, kind: 'solar', dx: -2, dy: 0 },
  { at: 0, kind: 'solar', dx: -2, dy: 1 },
  { at: 0, kind: 'solar', dx: -3, dy: 0 },
  { at: 0, kind: 'battery', dx: -3, dy: 1 },
  { at: 300, kind: 'waterplant', dx: 0, dy: 0, rel: 'water' },
  { at: 600, kind: 'pad', dx: 3, dy: 1 },
  { at: 600, kind: 'solar', dx: -2, dy: 2 },
  { at: 600, kind: 'solar', dx: -3, dy: 2 },
  { at: 1500, kind: 'turret', dx: 1, dy: -2 },
  { at: 1500, kind: 'electrolyzer', dx: 3, dy: 3 },
  { at: 2000, kind: 'solar', dx: -2, dy: 3 },
  { at: 2000, kind: 'solar', dx: -3, dy: 3 },
  { at: 3000, kind: 'turret', dx: -1, dy: 4 },
  { at: 3500, kind: 'battery', dx: -2, dy: -1 },
  { at: 4000, kind: 'turret', dx: 0, dy: 1, rel: 'water' },
  { at: 4500, kind: 'solar', dx: -2, dy: 4 },
  { at: 4500, kind: 'solar', dx: -3, dy: 4 },
  { at: 4600, kind: 'battery', dx: -1, dy: -1 },
  { at: 5500, kind: 'turret', dx: 4, dy: 4 },
];

/**
 * Diagnostic variant: habitat, pad, two panels, battery and water plant before
 * the printer. The printer comes at tick 600 and needs 10 parts, but the opening
 * has already spent 51 of the 60 kit parts, so it never gets built.
 */
export const RUSH_HABITAT_NAIVE: Timetable = [
  { at: 0, kind: 'habitat', dx: 1, dy: 3 },
  { at: 0, kind: 'solar', dx: -2, dy: 0 },
  { at: 0, kind: 'solar', dx: -2, dy: 1 },
  { at: 0, kind: 'pad', dx: 3, dy: 1 },
  { at: 300, kind: 'solar', dx: -3, dy: 0 },
  { at: 300, kind: 'battery', dx: -3, dy: 1 },
  { at: 300, kind: 'waterplant', dx: 0, dy: 0, rel: 'water' },
  ...RUSH_HABITAT.filter((s) => s.at >= 600 && s.kind !== 'pad').map((s) => (s.kind === 'electrolyzer' ? { ...s, at: 2000 } : s)),
  { at: 600, kind: 'printer', dx: 3, dy: -1 },
];

// ---------------------------------------------------------------- helpers

/** Absolute tile of a lander- or water-relative step under a fixed layout (no fog, no 'nest'). */
export function stepTile(L: Layout, s: Step): { tx: number; ty: number } {
  return s.rel === 'water' ? { tx: L.wx + s.dx, ty: L.wy + s.dy } : { tx: L.lx + s.dx, ty: L.ly + s.dy };
}

/**
 * Nearest free, explored in-map tile to (tx, ty) in a deterministic square
 * spiral, skipping `taken` and, with `avoid`, discovered burrow territory.
 */
export function freeTileNear(g: Game, tx: number, ty: number, taken: Set<number>, avoid = false): { tx: number; ty: number } | null {
  for (let r = 0; r < 8; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = tx + dx;
        const y = ty + dy;
        if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
        if (taken.has(y * MAP_W + x) || g.occupied(x, y) || !g.isExplored(x, y)) continue;
        if (avoid && g.territoryAt(x, y)?.inside) continue;
        return { tx: x, ty: y };
      }
    }
  }
  return null;
}

/** Orders for a timetable as a Map<tick, Order[]> (fixed omniscient layout, no fog handling). */
export function timetableOrders(g: Game, table: Timetable): Map<number, Order[]> {
  const L = layout(g);
  const plan = new Map<number, Order[]>();
  for (const s of table) {
    const { tx, ty } = stepTile(L, s);
    const list = plan.get(s.at) ?? [];
    list.push({ type: 'place', kind: s.kind, tx, ty });
    plan.set(s.at, list);
  }
  return plan;
}

export interface TimetableOptions {
  /** Place on the planned tile even if taken (the engine then rejects it), as the original script did. */
  exact?: boolean;
  /** Keep buildings (and the water plant) out of discovered burrow territory. */
  avoid?: boolean;
  /** Every this many ticks, re-place any placed building that was destroyed, on its tile. */
  rebuild?: number;
}

/**
 * Timetable controller under the fog of war. A step becomes due at its tick
 * and stays pending until it can be placed: its anchor must be known (the
 * water site once ice is found; the nearest burrow for 'nest' steps) and its
 * tile explored. Pending steps are retried every 10 ticks, in table order.
 */
export function timetable(g: Game, table: Timetable, opts: TimetableOptions = {}): Controller {
  const pending: Step[] = [];
  let site: Layout | null = null;
  let next = 0;
  const sorted = table.map((s, i) => ({ s, i })).sort((a, b) => a.s.at - b.s.at || a.i - b.i).map((x) => x.s);
  const resolve = (gg: Game, s: Step): { tx: number; ty: number } | null => {
    if (s.rel === 'water') {
      if (!site) site = findWaterSite(gg, !!opts.avoid);
      return site ? { tx: site.wx + s.dx, ty: site.wy + s.dy } : null;
    }
    if (s.rel === 'nest') {
      const n = gg.nearestKnownNest();
      if (!n) return gg.state.tick >= s.at + 800 ? { tx: LANDER_TX + s.dy, ty: LANDER_TY - 2 } : null;
      // dx tiles from the lander's centre toward the burrow.
      const cx = LANDER_TX + 1;
      const cy = LANDER_TY + 1;
      const vx = n.tx - cx;
      const vy = n.ty - cy;
      const d = Math.max(1, Math.round(Math.sqrt(vx * vx + vy * vy)));
      return { tx: cx + Math.round((vx * s.dx) / d), ty: cy + Math.round((vy * s.dx) / d) };
    }
    return { tx: LANDER_TX + s.dx, ty: LANDER_TY + s.dy };
  };
  const placed: { kind: BuildingKind; tx: number; ty: number }[] = [];
  return (gg) => {
    const t = gg.state.tick;
    while (next < sorted.length && sorted[next].at <= t) pending.push(sorted[next++]);
    const out: Order[] = [];
    if (opts.rebuild && t > 0 && t % opts.rebuild === 0) {
      for (const p of placed) if (!gg.occupied(p.tx, p.ty)) out.push({ type: 'place', kind: p.kind, tx: p.tx, ty: p.ty });
    }
    if (!pending.length || t % 10 !== 0) return out;
    const taken = new Set<number>();
    for (let i = 0; i < pending.length; i++) {
      const s = pending[i];
      const want = resolve(gg, s);
      if (!want) continue;
      let tile: { tx: number; ty: number } | null = want;
      if (opts.exact) {
        if (!gg.isExplored(want.tx, want.ty)) continue;
      } else {
        tile = freeTileNear(gg, want.tx, want.ty, taken, opts.avoid);
        if (!tile) continue;
      }
      taken.add(tile.ty * MAP_W + tile.tx);
      out.push({ type: 'place', kind: s.kind, tx: tile.tx, ty: tile.ty });
      placed.push({ kind: s.kind, tx: tile.tx, ty: tile.ty });
      pending.splice(i--, 1);
    }
    return out;
  };
}

/** The original storm handling: toggle every factory 200 ticks before the storm and again when it ends. */
function legacyStormToggle(g: Game): Order[] {
  const t = g.state.tick;
  if (t !== DUST_START - 200 && t !== DUST_END) return [];
  return g.state.buildings.filter((b) => FACTORIES.includes(b.kind)).map((b) => ({ type: 'toggle', id: b.id }) as Order);
}

/** Robust storm handling: switch factories off before the storm and back on after it (idempotent). */
export function shedFactoriesForStorm(g: Game, lead = 200): Order[] {
  const t = g.state.tick;
  if (t !== DUST_START - lead && t !== DUST_END) return [];
  const want = t === DUST_END;
  return g.state.buildings
    .filter((b) => FACTORIES.includes(b.kind) && b.enabled !== want)
    .map((b) => ({ type: 'toggle', id: b.id }) as Order);
}

/** After the crew lands, fit one weapon module per tick to a non-miner robot while modules remain. */
export function armRobots(g: Game): Order[] {
  if (!g.state.crewLanded) return [];
  const l = g.lander();
  if (!l || g.stock(l, 'module') <= 0) return [];
  for (const r of g.state.robots) {
    if (!r.armed && !r.armPending && r.kind !== 'miner') return [{ type: 'arm', robotId: r.id }];
  }
  return [];
}

/**
 * Research: every 10 ticks, buys the first upgrade of `wanted` that is not
 * done yet, as soon as it is affordable (a strict order: it waits for that one).
 */
export function researchPlan(wanted: Upgrade[]): Controller {
  return (g) => {
    if (g.state.tick % 10 !== 0) return [];
    const next = wanted.find((u) => !g.hasUpgrade(u));
    if (!next || g.canResearch(next) !== null) return [];
    return [{ type: 'research', upgrade: next }];
  };
}

/**
 * Burrow assault: once at least `minArmed` armed robots are working, sends
 * every armed robot with a battery of 60% or more that is not already on it
 * to attack the nearest discovered burrow (checked every 50 ticks).
 */
export function attackPlan(minArmed: number): Controller {
  return (g) => {
    if (g.state.tick % 50 !== 0) return [];
    const armed = g.state.robots.filter((r) => r.armed && !r.dead);
    if (armed.length < minArmed) return [];
    const n = g.nearestKnownNest();
    if (!n) return [];
    return armed
      .filter((r) => !(r.task?.type === 'attack' && r.task.nest === n.id) && g.batteryPct(r) >= 60)
      .map((r) => ({ type: 'attack', robotId: r.id, nestId: n.id }) as Order);
  };
}

function compose(...parts: Controller[]): Controller {
  return (g) => parts.flatMap((p) => p(g));
}

/**
 * Scouting: priority `early` from the start (robots scout when nothing else
 * is queued), `late` once Operation 01's map mission has latched.
 */
export function scoutPlan(early: number, late: number): Controller {
  let phase = 0;
  return (g) => {
    if (phase === 0) {
      phase = 1;
      return early === g.state.priorities.scout ? [] : [{ type: 'priority', category: 'scout', value: early }];
    }
    if (phase === 1 && g.state.objectivesDone.includes('map')) {
      phase = 2;
      return [{ type: 'priority', category: 'scout', value: late }];
    }
    return [];
  };
}

// ---------------------------------------------------------------- strategies

/** What 'careful' (and its variants) research, in this order. */
export const CAREFUL_RESEARCH: Upgrade[] = ['weak-points', 'weapons-1'];

/**
 * Scouts hard, keeps out of burrow territory, faces its first turret toward the
 * nearest burrow, builds a lab and researches weak points then weapons I. It
 * never attacks a burrow.
 */
export const careful: Strategy = (g) =>
  compose(scoutPlan(3, 1), timetable(g, CAREFUL_LAB, { avoid: true }), legacyStormToggle, armRobots, researchPlan(CAREFUL_RESEARCH));
/** The careful colony without its storm battery (the one due at tick 4600, just before the storm). */
export const CAREFUL_LAB_NO_STORM_BATTERY: Timetable = CAREFUL_LAB.filter((s) => !(s.kind === 'battery' && s.at === 4600));

/** 'careful' without any storm preparation: no storm battery, factories left on. */
export const noStormPrep: Strategy = (g) =>
  compose(scoutPlan(3, 1), timetable(g, CAREFUL_LAB_NO_STORM_BATTERY, { avoid: true }), armRobots, researchPlan(CAREFUL_RESEARCH));
/** 'careful' that, once two robots are armed, sends them to destroy the nearest burrow. */
export const aggressive: Strategy = (g) =>
  compose(scoutPlan(3, 1), timetable(g, CAREFUL_LAB, { avoid: true }), legacyStormToggle, armRobots, researchPlan(CAREFUL_RESEARCH), attackPlan(2));
/** Builds wherever is nearest, territory or not; default scouting. */
export const greedyEco: Strategy = (g) => compose(timetable(g, GREEDY_ECO), shedFactoriesForStorm, armRobots);
export const turtle: Strategy = (g) => compose(timetable(g, TURTLE, { avoid: true }), shedFactoriesForStorm, armRobots);
export const rushHabitat: Strategy = (g) => compose(timetable(g, RUSH_HABITAT, { avoid: true }), shedFactoriesForStorm, armRobots);
export const idle: Strategy = () => () => [];

/** Diagnostic variants, not in the default 'all' set. */
export const carefulRebuild: Strategy = (g) =>
  compose(scoutPlan(3, 1), timetable(g, CAREFUL, { avoid: true, rebuild: 50 }), legacyStormToggle, armRobots);
export const greedyNoEarlyTurret: Strategy = (g) => compose(timetable(g, GREEDY_NO_EARLY_TURRET), shedFactoriesForStorm, armRobots);
/** Diagnostic: 'careful' that keeps its storm battery but never sheds factories. */
export const noStormShed: Strategy = (g) =>
  compose(scoutPlan(3, 1), timetable(g, CAREFUL_LAB, { avoid: true }), armRobots, researchPlan(CAREFUL_RESEARCH));
/** Diagnostic: 'careful' without the lab and research (the 0.2 careful colony). */
export const carefulNoLab: Strategy = (g) => compose(scoutPlan(3, 1), timetable(g, CAREFUL, { avoid: true }), legacyStormToggle, armRobots);
export const rushHabitatNaive: Strategy = (g) => compose(timetable(g, RUSH_HABITAT_NAIVE, { avoid: true }), shedFactoriesForStorm, armRobots);

export const STRATEGIES: Record<string, Strategy> = {
  careful,
  'greedy-eco': greedyEco,
  turtle,
  'no-storm-prep': noStormPrep,
  idle,
  'rush-habitat': rushHabitat,
  aggressive,
};

/** The archetypes run by `--strategies all`. */
export const STRATEGY_NAMES = Object.keys(STRATEGIES);

export const VARIANTS: Record<string, Strategy> = {
  'careful-rebuild': carefulRebuild,
  'greedy-no-early-turret': greedyNoEarlyTurret,
  'rush-habitat-naive': rushHabitatNaive,
  'no-storm-shed': noStormShed,
  'careful-no-lab': carefulNoLab,
};

/**
 * Plays `strategy` until the match ends or `maxTicks`. `afterStep` is called
 * after every tick (metrics collection).
 */
export function runStrategy(g: Game, strategy: Strategy, maxTicks = 12_000, afterStep?: (g: Game) => void): void {
  const ctl = strategy(g);
  while (!g.state.outcome && g.state.tick < maxTicks) {
    for (const o of ctl(g)) g.order(o);
    g.step();
    afterStep?.(g);
  }
}
