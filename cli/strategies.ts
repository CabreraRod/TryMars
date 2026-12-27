// Scripted player archetypes for automated balance playthroughs.
//
// A strategy is a factory `(g) => controller`; the controller is called once
// per tick, before `g.step()`, and returns the orders to issue that tick. It
// can read the live state, so it may react (arm robots when modules arrive,
// shed load before the storm). Everything is a pure function of the game
// state, so a match is fully determined by (seed, strategy).

import { CREW2_TICK, CREW_LANDING_TICK, DUST_END, DUST_START, MAP_H, MAP_W, PROLOGUE_TICKS, type BuildingKind, type Tool, type Upgrade } from '../engine/constants.ts';
import type { Game, Order } from '../engine/game.ts';
import type { Path } from '../engine/truth.ts';
import { PROJECTS, TRUST_AGAINST, TRUST_LOW, type Faction, type Project } from '../engine/factions.ts';

export type Controller = (g: Game) => Order[];
export type Strategy = (g: Game) => Controller;

/** Tick budget for a whole campaign (Act 1 and Act 2; the second assault ends around sol 21; Act 3 lasts ten more at most). */
export const MATCH_TICKS = 36_000;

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
  const { tx: lx, ty: ly } = g.state.site;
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
  const { tx: lx, ty: ly } = g.state.site;
  let best: Layout | null = null;
  let bd = Infinity;
  for (const t of g.world.iceTiles) {
    if (!g.iceKnown(t.tx, t.ty)) continue;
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

const FACTORIES: BuildingKind[] = ['waterplant', 'printer', 'electrolyzer', 'smelter'];

// ---------------------------------------------------------------- timetables

/** The original scripted colony (cli/plan.ts), kept tile-for-tile. */
export const CAREFUL: Timetable = [
  { at: 0, kind: 'solar', dx: -2, dy: 0 },
  { at: 0, kind: 'solar', dx: -2, dy: 1 },
  { at: 0, kind: 'solar', dx: -3, dy: 0 },
  { at: 0, kind: 'pad', dx: 3, dy: 1 },
  { at: 0, kind: 'battery', dx: -3, dy: 1 },
  { at: 300, kind: 'waterplant', dx: 0, dy: 0, rel: 'water' },
  { at: 300, kind: 'electrolyzer', dx: 3, dy: 3 },
  { at: 300, kind: 'smelter', dx: 5, dy: -1 },
  { at: 300, kind: 'printer', dx: 3, dy: -1 },
  { at: 600, kind: 'solar', dx: -2, dy: 2 },
  { at: 600, kind: 'solar', dx: -3, dy: 2 },
  { at: 1500, kind: 'turret', dx: 3, dy: 1, rel: 'nest' },
  { at: 1500, kind: 'habitat', dx: 1, dy: 3 },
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
  { at: 300, kind: 'electrolyzer', dx: 3, dy: 3 },
  { at: 300, kind: 'smelter', dx: 5, dy: -1 },
  { at: 300, kind: 'printer', dx: 3, dy: -1 },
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
  { at: 300, kind: 'electrolyzer', dx: 3, dy: 3 },
  { at: 300, kind: 'smelter', dx: 5, dy: -1 },
  { at: 300, kind: 'printer', dx: 3, dy: -1 },
  { at: 1600, kind: 'turret', dx: -1, dy: 4 },
  { at: 600, kind: 'solar', dx: -2, dy: 2 },
  { at: 2000, kind: 'battery', dx: -2, dy: -1 },
  { at: 1600, kind: 'solar', dx: -3, dy: 2 },
  { at: 1800, kind: 'habitat', dx: 1, dy: 3 },
  { at: 2400, kind: 'turret', dx: 0, dy: 1, rel: 'water' },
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
  { at: 300, kind: 'electrolyzer', dx: 3, dy: 3 },
  { at: 300, kind: 'smelter', dx: 5, dy: -1 },
  { at: 300, kind: 'printer', dx: 3, dy: -1 },
  { at: 0, kind: 'solar', dx: -2, dy: 0 },
  { at: 0, kind: 'solar', dx: -2, dy: 1 },
  { at: 0, kind: 'solar', dx: -3, dy: 0 },
  { at: 0, kind: 'battery', dx: -3, dy: 1 },
  { at: 300, kind: 'waterplant', dx: 0, dy: 0, rel: 'water' },
  { at: 2400, kind: 'pad', dx: 3, dy: 1 },
  { at: 1600, kind: 'solar', dx: -2, dy: 2 },
  { at: 1600, kind: 'solar', dx: -3, dy: 2 },
  { at: 2200, kind: 'turret', dx: 1, dy: -2 },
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
        if (taken.has(y * MAP_W + x) || g.canPlace('solar', x, y) !== null) continue;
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
      if (!n) return gg.state.tick >= s.at + 800 ? { tx: gg.state.site.tx + s.dy, ty: gg.state.site.ty - 2 } : null;
      // dx tiles from the lander's centre toward the burrow.
      const { cx, cy } = gg;
      const vx = n.tx - cx;
      const vy = n.ty - cy;
      const d = Math.max(1, Math.round(Math.sqrt(vx * vx + vy * vy)));
      return { tx: cx + Math.round((vx * s.dx) / d), ty: cy + Math.round((vy * s.dx) / d) };
    }
    return { tx: gg.state.site.tx + s.dx, ty: gg.state.site.ty + s.dy };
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
    if (!r.armed && !r.armPending && !r.tools.includes('mining')) return [{ type: 'arm', robotId: r.id }];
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
 * to attack the nearest discovered burrow (checked every 50 ticks). In Act 2
 * only armed robots with one of `act2Tools` go (the haulers keep food and fuel moving),
 * and the first `act2KeepHome` of those stay home.
 */
export function attackPlan(minArmed: number, act2Tools: Tool[] = ['construction'], act2KeepHome = 2): Controller {
  return (g) => {
    if (g.state.tick % 50 !== 0) return [];
    let armed = g.state.robots.filter((r) => r.armed && !r.dead && !r.down && (g.state.act < 2 || r.tools.some((t) => act2Tools.includes(t))));
    // Act 2: the first `act2KeepHome` of them (lowest ids) stay to build and repair.
    if (g.state.act >= 2) armed = armed.slice(act2KeepHome);
    if (armed.length < minArmed) return [];
    const n = g.nearestKnownNest();
    if (!n) return [];
    return armed
      .filter((r) => !(r.task?.type === 'attack' && r.task.nest === n.id) && g.batteryPct(r) >= 60)
      .map((r) => ({ type: 'attack', robotId: r.id, nestId: n.id }) as Order);
  };
}

// ---------------------------------------------------------------- upgrades

/** One upgrade for each of the four robots of the kit. */
export const KIT_TOOLS: Tool[] = ['construction', 'construction', 'mining', 'cargo'];

/**
 * Gives every robot without an upgrade the one the team is shortest of, in
 * the order of `wanted` (a robot lost is replaced by one of its kind).
 */
export function fitPlan(wanted: Tool[]): Controller {
  return (g) => {
    if (g.state.tick % 5 !== 0) return [];
    const bare = g.state.robots.filter((r) => !r.tools.length && !r.fitPending && r.task?.type !== 'fit');
    if (!bare.length) return [];
    const left = wanted.slice();
    for (const r of g.state.robots) {
      const t = r.tools[0] ?? r.fitPending ?? (r.task?.type === 'fit' ? r.task.tool : null);
      const i = t ? left.indexOf(t) : -1;
      if (i >= 0) left.splice(i, 1);
    }
    const out: Order[] = [];
    for (const r of bare) {
      const tool = left.shift();
      if (!tool || g.canFit(r, tool) !== null) break;
      out.push({ type: 'fit', robotId: r.id, tool });
    }
    return out;
  };
}

// ---------------------------------------------------------------- the rover

/**
 * Prologue pilot: drives a loop around the map's middle until the mountain
 * shows, then along its foot, and lands on the best site it surveyed.
 */
export function roverPilot(): Controller {
  const loop = [[0, -11], [11, -8], [13, 2], [8, 10], [-8, 10], [-13, 2], [-11, -8], [0, -11]];
  let next = 0;
  return (g) => {
    const s = g.state;
    if (s.act !== 0 || s.descent > 0 || !s.rover || s.rover.to) return [];
    if (next < loop.length && s.tick < -Math.floor(PROLOGUE_TICKS / 5)) {
      const [dx, dy] = loop[next++];
      return [{ type: 'rover', tx: 24 + dx, ty: 24 + dy }];
    }
    const b = g.bestSite();
    return b ? [{ type: 'land', ...b }] : [];
  };
}

// ---------------------------------------------------------------- Act 2

/**
 * The Act 2 colony, as steps relative to the tick Act 2 began: food first
 * (greenhouse and CO2 capture: the crew's food lasts about three sols), then
 * the fuel chain (Sabatier reactor next to the electrolyzer, two depots), the
 * second habitat, more power, an armory, a second greenhouse and a robot bay.
 */
export const ACT2: Timetable = [
  { at: 0, kind: 'greenhouse', dx: 5, dy: 3 },
  { at: 0, kind: 'co2capture', dx: 5, dy: 4 },
  { at: 0, kind: 'solar', dx: -4, dy: 0 },
  { at: 0, kind: 'solar', dx: -4, dy: 1 },
  { at: 200, kind: 'sabatier', dx: 4, dy: 2 },
  { at: 200, kind: 'fueldepot', dx: 6, dy: 2 },
  { at: 400, kind: 'solar', dx: -4, dy: 2 },
  { at: 400, kind: 'solar', dx: -4, dy: 3 },
  { at: 400, kind: 'robotbay', dx: 6, dy: 0 },
  { at: 600, kind: 'habitat', dx: 2, dy: 5 },
  { at: 1200, kind: 'fueldepot', dx: 6, dy: 3 },
  { at: 1200, kind: 'battery', dx: -4, dy: -1 },
  { at: 1800, kind: 'armory', dx: 5, dy: -1 },
  { at: 1800, kind: 'greenhouse', dx: 5, dy: 5 },
  { at: 2400, kind: 'solar', dx: -4, dy: 4 },
  { at: 2400, kind: 'solar', dx: -5, dy: 0 },
];

/** Robots the Act 2 robot bay assembles, in order, by the upgrade each one gets. */
export const ACT2_ROBOTS: Tool[] = ['cargo', 'mining', 'cargo'];
/** Haul priority in Act 2: food, water and the fuel chain all move by robot. */
export const ACT2_HAUL_PRIORITY = 4;

/**
 * Act 2 keeps these running: if none stands (not even a site), one is placed
 * again at its usual spot (the water plant at the water site). The crew
 * assault often wrecks part of the Act 1 colony, and Act 2 needs all of them.
 */
export const ACT2_ENSURE: { kind: BuildingKind; dx: number; dy: number }[] = [
  { kind: 'waterplant', dx: 0, dy: 0 },
  { kind: 'electrolyzer', dx: 3, dy: 3 },
  { kind: 'smelter', dx: 5, dy: -1 },
  { kind: 'printer', dx: 3, dy: -1 },
  { kind: 'pad', dx: 3, dy: 1 },
  { kind: 'robotbay', dx: 6, dy: 0 },
];

/**
 * Act 2 play: once Act 2 begins, follows `table` (ticks relative to the start
 * of Act 2) with the same fog-aware placement as Act 1, re-places what the
 * aliens destroy (every 100 ticks, on the same tile, and ACT2_ENSURE every
 * 200 from 1,000 ticks in), and has the robot bay assemble `robots` one after another.
 */
export function act2Plan(table: Timetable = ACT2, robots: Tool[] = ACT2_ROBOTS, opts: TimetableOptions = { avoid: true }): Controller {
  let inner: Controller | null = null;
  let queued = 0;
  const fitter = fitPlan([...KIT_TOOLS, ...robots]);
  return (g) => {
    if (g.state.act < 2) return [];
    const out: Order[] = [];
    if (!inner) {
      inner = timetable(g, table.map((s) => ({ ...s, at: s.at + g.state.act2Tick })), { rebuild: 100, ...opts });
      out.push({ type: 'priority', category: 'haul', value: ACT2_HAUL_PRIORITY });
    }
    out.push(...inner(g));
    // From 1,000 ticks into Act 2 (the timetable places its own robot bay first).
    if (g.state.tick % 200 === 100 && g.state.tick >= g.state.act2Tick + 1000) {
      const taken = new Set<number>();
      for (const e of ACT2_ENSURE) {
        if (g.state.buildings.some((b) => b.kind === e.kind)) continue;
        let want: { tx: number; ty: number } | null = { tx: g.state.site.tx + e.dx, ty: g.state.site.ty + e.dy };
        if (e.kind === 'waterplant') {
          const site = findWaterSite(g, !!opts.avoid);
          want = site ? { tx: site.wx, ty: site.wy } : null;
        }
        const tile = want && freeTileNear(g, want.tx, want.ty, taken, opts.avoid);
        if (!tile) continue;
        taken.add(tile.ty * MAP_W + tile.tx);
        out.push({ type: 'place', kind: e.kind, tx: tile.tx, ty: tile.ty });
      }
    }
    if (queued < robots.length && g.state.tick % 50 === 0) {
      const bay = g.state.buildings.find((b) => b.kind === 'robotbay' && b.built && b.queue === 0);
      if (bay) { out.push({ type: 'queueRobot', id: bay.id }); queued++; }
    }
    out.push(...fitter(g));
    return out;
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
  compose(fitPlan(KIT_TOOLS), scoutPlan(3, 1), timetable(g, CAREFUL_LAB, { avoid: true }), legacyStormToggle, armRobots, researchPlan(CAREFUL_RESEARCH), act2Plan());
/** The careful colony without its storm battery (the one due at tick 4600, just before the storm). */
export const CAREFUL_LAB_NO_STORM_BATTERY: Timetable = CAREFUL_LAB.filter((s) => !(s.kind === 'battery' && s.at === 4600));

/** 'careful' without any storm preparation: no storm battery, factories left on. */
export const noStormPrep: Strategy = (g) =>
  compose(fitPlan(KIT_TOOLS), scoutPlan(3, 1), timetable(g, CAREFUL_LAB_NO_STORM_BATTERY, { avoid: true }), armRobots, researchPlan(CAREFUL_RESEARCH), act2Plan());
/** Act 2 robots for 'aggressive': the careful ones plus two builders, who become the attack group. */
export const AGGRESSIVE_ACT2_ROBOTS: Tool[] = [...ACT2_ROBOTS, 'construction', 'construction'];
/** 'guided' that, once two robots are armed, sends them to destroy the nearest burrow. */
export const aggressive: Strategy = (g) => { const base = guided(g); const attack = attackPlan(2); return (gg) => [...base(gg), ...attack(gg)]; };
/** Builds wherever is nearest, territory or not; default scouting. */
export const greedyEco: Strategy = (g) => compose(fitPlan(KIT_TOOLS), timetable(g, GREEDY_ECO), shedFactoriesForStorm, armRobots, act2Plan(ACT2, ACT2_ROBOTS, {}));
export const turtle: Strategy = (g) => compose(fitPlan(KIT_TOOLS), timetable(g, TURTLE, { avoid: true }), shedFactoriesForStorm, armRobots, act2Plan());
export const rushHabitat: Strategy = (g) => compose(fitPlan(KIT_TOOLS), timetable(g, RUSH_HABITAT, { avoid: true }), shedFactoriesForStorm, armRobots, act2Plan());
export const idle: Strategy = () => () => [];
/** Hands the colony to its own robots and never touches it again: what a player gets for doing nothing but landing. */
export const autonomous: Strategy = () => (g) => (g.state.auto.on ? [] : [{ type: 'auto', on: true }]);
/** Defence before each landing, industry after it. */
const guidedFocus = (g: Game): 'defence' | 'balanced' => {
  const s = g.state;
  const left = (s.crewLanded ? CREW2_TICK : CREW_LANDING_TICK) - s.tick;
  return left < 3500 || (s.crewLanded && s.act === 1) ? 'defence' : 'balanced';
};
/** The robots build; the player only turns them to defence before each landing and back to industry after it. */
const guidedBy = (paths: Path[], says: (g: Game, asked: Project[]) => Project | 'no' | null = (_g, asked) => asked[0]): Strategy => () => (g) => {
  const s = g.state;
  if (!s.auto.on) return [{ type: 'auto', on: true }];
  // The player hears people out: `says` picks one of those the colony can pay for, or turns them all down.
  const offer = s.people.offer;
  if (offer) {
    const asked = (offer.rival ? [offer.id, offer.rival] : [offer.id]).filter((p) => g.canAccept(p) === null);
    const yes = asked.length ? says(g, asked) : null;
    if (yes === 'no' || (asked.length === 0 && offer.until - s.tick < 50)) return [{ type: 'answer', project: offer.id, yes: false }];
    if (yes) return [{ type: 'answer', project: yes, yes: true }];
  }
  const path = paths.find((p) => g.canChoose(p) === null);
  if (path) return [{ type: 'path', path }];
  const want = guidedFocus(g);
  return s.auto.focus === want ? [] : [{ type: 'focus', focus: want }];
};
const ANY_PATH: Path[] = ['coexistence', 'conquest', 'awakening'];
export const guided = guidedBy(ANY_PATH);
/** Diagnostics: 'guided' takes whatever it is asked first; these turn everything down, say nothing, or read the card. */
export const guidedNo = guidedBy(ANY_PATH, () => 'no');
export const guidedSilent = guidedBy(ANY_PATH, () => null);
export const guidedPicks = guidedBy(ANY_PATH, (g, asked) => picks(g, asked));
/** Diagnostics: always the same side, when it asks. */
export const guidedSide = (f: Faction): Strategy => guidedBy(ANY_PATH, (_g, asked) => asked.find((p) => PROJECTS[p].by === f) ?? asked[0]);
/** Whom the colony can least do without, in tenths of a project's worth. */
const NEEDED: Record<Faction, number> = { colonists: 20, military: 15, company: 10, science: 5 };
/** What somebody who reads the card would pick: what helps now, promises that can be kept, and nobody pushed into refusing. */
function picks(g: Game, asked: Project[]): Project {
  const s = g.state;
  const { trust } = s.people;
  const worth = (p: Project): number => {
    if (p === 'advance') return g.stock(g.lander()!, 'parts') < 20 ? 30 : 10;
    if (p === 'gunners') return g.maxHostility() >= 600 ? 30 : 15;
    if (p === 'pantry') return s.buildings.filter((b) => b.kind === 'greenhouse' && b.built).length >= 2 ? 25 : 0;
    return p === 'shelter' || p === 'quiet' ? 20 : 10;
  };
  const offer = s.people.offer!;
  const score = (p: Project): number => {
    const other = p === offer.id ? offer.rival : offer.id;
    const f = other ? PROJECTS[other].by : PROJECTS[p].against;
    return worth(p) - (trust[f] + TRUST_AGAINST <= TRUST_LOW ? NEEDED[f] : 0);
  };
  return asked.reduce((best, p) => (score(p) > score(best) ? p : best), asked[0]);
}
/** Diagnostics: 'guided' set on another ending. */
export const guidedConquest = guidedBy(['conquest']);
export const guidedAwakening = guidedBy(['awakening']);

/**
 * Diagnostic: 'careful' through Act 1 (never attacks), then in Act 2 the robot
 * bay adds two builders and every armed builder beyond the first two attacks
 * the nearest burrow. Isolates whether attacking pays off once the armory
 * makes modules.
 */
export const carefulAttack2: Strategy = (g) => {
  const attack = attackPlan(2);
  return compose(fitPlan(KIT_TOOLS), scoutPlan(3, 1), timetable(g, CAREFUL_LAB, { avoid: true }), legacyStormToggle, armRobots, researchPlan(CAREFUL_RESEARCH),
    act2Plan(ACT2, AGGRESSIVE_ACT2_ROBOTS), (gg) => (gg.state.act >= 2 ? attack(gg) : []));
};

/** Diagnostic variants, not in the default 'all' set. */
export const carefulRebuild: Strategy = (g) =>
  compose(fitPlan(KIT_TOOLS), scoutPlan(3, 1), timetable(g, CAREFUL, { avoid: true, rebuild: 50 }), legacyStormToggle, armRobots, act2Plan());
export const greedyNoEarlyTurret: Strategy = (g) =>
  compose(fitPlan(KIT_TOOLS), timetable(g, GREEDY_NO_EARLY_TURRET), shedFactoriesForStorm, armRobots, act2Plan(ACT2, ACT2_ROBOTS, {}));
/** Diagnostic: 'careful' that keeps its storm battery but never sheds factories. */
export const noStormShed: Strategy = (g) =>
  compose(fitPlan(KIT_TOOLS), scoutPlan(3, 1), timetable(g, CAREFUL_LAB, { avoid: true }), armRobots, researchPlan(CAREFUL_RESEARCH), act2Plan());
/** Diagnostic: 'careful' without the lab and research (the 0.2 careful colony). */
export const carefulNoLab: Strategy = (g) =>
  compose(fitPlan(KIT_TOOLS), scoutPlan(3, 1), timetable(g, CAREFUL, { avoid: true }), legacyStormToggle, armRobots, act2Plan());
/**
 * A bank of five berms across the line to the nearest known burrow, two tiles
 * beyond the first turret; gaps are raised again every 200 ticks.
 */
export function bermPlan(from: number): Controller {
  return (g) => {
    const t = g.state.tick;
    const n = g.nearestKnownNest();
    if (!n || t < from || t % 200 !== 0) return [];
    const vx = n.tx - g.cx;
    const vy = n.ty - g.cy;
    const d = Math.max(1, Math.round(Math.sqrt(vx * vx + vy * vy)));
    const out: Order[] = [];
    for (let k = -2; k <= 2; k++) {
      const tx = g.cx + Math.round((vx * 6 - vy * k) / d);
      const ty = g.cy + Math.round((vy * 6 + vx * k) / d);
      if (g.canPlace('berm', tx, ty) === null) out.push({ type: 'place', kind: 'berm', tx, ty });
    }
    return out;
  };
}
/** Diagnostic: 'guided' that also raises a berm in front of its first turret. */
export const guidedBerms: Strategy = (g) => { const base = guided(g); const berms = bermPlan(2000); return (gg) => [...base(gg), ...berms(gg)]; };
/** From `after` ticks into Act 2: an outpost at the nearest free ice outside known territory, then one at minerals. */
export function outpostPlan(after: number): Controller {
  return (g) => {
    const s = g.state;
    if (s.act < 2 || s.tick < s.act2Tick + after || s.tick % 100 !== 0) return [];
    const have = s.buildings.filter((b) => b.kind === 'outpost');
    if (have.length >= 2 || have.some((b) => !b.built)) return [];
    const tiles = have.length === 0 ? g.world.iceTiles : g.world.mineralTiles;
    let best: { tx: number; ty: number } | null = null;
    let bd = Infinity;
    for (const t of tiles) {
      if (g.territoryAt(t.tx, t.ty) || g.canPlace('outpost', t.tx, t.ty) !== null) continue;
      const d = (t.tx - g.cx) * (t.tx - g.cx) + (t.ty - g.cy) * (t.ty - g.cy);
      if (d < bd) { bd = d; best = t; }
    }
    return best ? [{ type: 'place', kind: 'outpost', ...best }] : [];
  };
}
/** Diagnostic: 'guided' that founds outposts in Act 2. */
export const guidedOutposts: Strategy = (g) => { const base = guided(g); const out = outpostPlan(1500); return (gg) => [...base(gg), ...out(gg)]; };
export const rushHabitatNaive: Strategy = (g) =>
  compose(fitPlan(KIT_TOOLS), timetable(g, RUSH_HABITAT_NAIVE, { avoid: true }), shedFactoriesForStorm, armRobots, act2Plan());

export const STRATEGIES: Record<string, Strategy> = {
  careful,
  'greedy-eco': greedyEco,
  turtle,
  'no-storm-prep': noStormPrep,
  idle,
  autonomous,
  guided,
  'rush-habitat': rushHabitat,
  aggressive,
};

/** The archetypes run by `--strategies all`. */
export const STRATEGY_NAMES = Object.keys(STRATEGIES);

export const VARIANTS: Record<string, Strategy> = {
  'careful-attack2': carefulAttack2,
  'careful-rebuild': carefulRebuild,
  'greedy-no-early-turret': greedyNoEarlyTurret,
  'rush-habitat-naive': rushHabitatNaive,
  'no-storm-shed': noStormShed,
  'careful-no-lab': carefulNoLab,
  'guided-berms': guidedBerms,
  'guided-outposts': guidedOutposts,
  'guided-no': guidedNo,
  'guided-picks': guidedPicks,
  'guided-science': guidedSide('science'),
  'guided-military': guidedSide('military'),
  'guided-company': guidedSide('company'),
  'guided-colonists': guidedSide('colonists'),
  'guided-conquest': guidedConquest,
  'guided-awakening': guidedAwakening,
  'guided-silent': guidedSilent,
};

/**
 * Plays `strategy` until the match ends or `maxTicks`. `afterStep` is called
 * after every tick (metrics collection).
 */
export function runStrategy(g: Game, strategy: Strategy, maxTicks = MATCH_TICKS, afterStep?: (g: Game) => void): void {
  const pilot = roverPilot();
  while (g.inPrologue()) {
    for (const o of pilot(g)) g.order(o);
    g.step();
    afterStep?.(g);
  }
  const ctl = strategy(g);
  while (!g.state.outcome && g.state.tick < maxTicks) {
    for (const o of ctl(g)) g.order(o);
    g.step();
    afterStep?.(g);
  }
}
