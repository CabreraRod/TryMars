// Scripted player archetypes for automated balance playthroughs.
//
// A strategy is a factory `(g) => controller`; the controller is called once
// per tick, before `g.step()`, and returns the orders to issue that tick. It
// can read the live state, so it may react (arm robots when modules arrive,
// shed load before the storm). Everything is a pure function of the game
// state, so a match is fully determined by (seed, strategy).

import { DUST_END, DUST_START, MAP_H, MAP_W, type BuildingKind } from '../engine/constants.ts';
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

export function layout(g: Game): Layout {
  const lx = LANDER_TX;
  const ly = LANDER_TY;
  let ice = g.world.iceTiles[0];
  let bd = Infinity;
  for (const t of g.world.iceTiles) {
    const d = (t.tx - lx) ** 2 + (t.ty - ly) ** 2;
    if (d < bd) { bd = d; ice = t; }
  }
  const wx = ice.tx + (ice.tx < lx ? 2 : -2);
  const wy = Math.max(0, Math.min(MAP_W - 1, ice.ty));
  return { lx, ly, ice, wx, wy };
}

/** A build step: place `kind` at (dx, dy) from the lander, or from the water plant with `rel: 'water'`. */
export interface Step {
  at: number;
  kind: BuildingKind;
  dx: number;
  dy: number;
  rel?: 'lander' | 'water';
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
  { at: 1500, kind: 'turret', dx: 1, dy: -2 },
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

/** Absolute tile of a timetable step. */
export function stepTile(L: Layout, s: Step): { tx: number; ty: number } {
  return s.rel === 'water' ? { tx: L.wx + s.dx, ty: L.wy + s.dy } : { tx: L.lx + s.dx, ty: L.ly + s.dy };
}

/** Nearest free in-map tile to (tx, ty) in a deterministic square spiral, skipping `taken`. */
export function freeTileNear(g: Game, tx: number, ty: number, taken: Set<number>): { tx: number; ty: number } | null {
  for (let r = 0; r < 8; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const x = tx + dx;
        const y = ty + dy;
        if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
        if (taken.has(y * MAP_W + x) || g.occupied(x, y)) continue;
        return { tx: x, ty: y };
      }
    }
  }
  return null;
}

/** Orders for a timetable as a Map<tick, Order[]> (fixed tiles, no collision handling). */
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

/**
 * Timetable controller. `exact` places on the planned tile even if taken (the
 * engine then rejects the order, as the original script did); otherwise the
 * nearest free tile is used, so a seed whose ice overlaps the base still gets
 * its building.
 */
function timetable(g: Game, table: Timetable, exact: boolean): Controller {
  if (exact) {
    const plan = timetableOrders(g, table);
    return (gg) => plan.get(gg.state.tick) ?? [];
  }
  const L = layout(g);
  return (gg) => {
    const due = table.filter((s) => s.at === gg.state.tick);
    if (!due.length) return [];
    const taken = new Set<number>();
    const out: Order[] = [];
    for (const s of due) {
      const want = stepTile(L, s);
      const t = freeTileNear(gg, want.tx, want.ty, taken);
      if (!t) continue;
      taken.add(t.ty * MAP_W + t.tx);
      out.push({ type: 'place', kind: s.kind, tx: t.tx, ty: t.ty });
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
 * Rebuild: every `every` ticks, re-place any timetable building whose time has
 * come but whose tile is empty (it was destroyed). Reacts to raid damage.
 */
export function rebuildLost(g: Game, table: Timetable, every = 50): Controller {
  const L = layout(g);
  return (gg) => {
    const t = gg.state.tick;
    if (t === 0 || t % every !== 0) return [];
    const out: Order[] = [];
    for (const s of table) {
      if (s.at >= t) continue;
      const { tx, ty } = stepTile(L, s);
      if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H || gg.occupied(tx, ty)) continue;
      out.push({ type: 'place', kind: s.kind, tx, ty });
    }
    return out;
  };
}

function compose(...parts: Controller[]): Controller {
  return (g) => parts.flatMap((p) => p(g));
}

// ---------------------------------------------------------------- strategies

export const careful: Strategy = (g) => compose(timetable(g, CAREFUL, true), legacyStormToggle, armRobots);
export const noStormPrep: Strategy = (g) => compose(timetable(g, CAREFUL, true), armRobots);
export const greedyEco: Strategy = (g) => compose(timetable(g, GREEDY_ECO, false), shedFactoriesForStorm, armRobots);
export const turtle: Strategy = (g) => compose(timetable(g, TURTLE, false), shedFactoriesForStorm, armRobots);
export const rushHabitat: Strategy = (g) => compose(timetable(g, RUSH_HABITAT, false), shedFactoriesForStorm, armRobots);
export const idle: Strategy = () => () => [];

/** Diagnostic variants, not in the default 'all' set. */
export const carefulRebuild: Strategy = (g) => compose(timetable(g, CAREFUL, true), rebuildLost(g, CAREFUL), legacyStormToggle, armRobots);
export const greedyNoEarlyTurret: Strategy = (g) => compose(timetable(g, GREEDY_NO_EARLY_TURRET, false), shedFactoriesForStorm, armRobots);
export const rushHabitatNaive: Strategy = (g) => compose(timetable(g, RUSH_HABITAT_NAIVE, false), shedFactoriesForStorm, armRobots);

export const STRATEGIES: Record<string, Strategy> = {
  careful,
  'greedy-eco': greedyEco,
  turtle,
  'no-storm-prep': noStormPrep,
  idle,
  'rush-habitat': rushHabitat,
};

/** The archetypes run by `--strategies all`. */
export const STRATEGY_NAMES = Object.keys(STRATEGIES);

export const VARIANTS: Record<string, Strategy> = {
  'careful-rebuild': carefulRebuild,
  'greedy-no-early-turret': greedyNoEarlyTurret,
  'rush-habitat-naive': rushHabitatNaive,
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
