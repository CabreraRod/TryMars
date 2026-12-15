// Alert rules for the alerts column: pure functions of the game state (plus a
// small client-side memory of recent history), so they can be unit-tested
// without a DOM. Reads the engine; never changes it.

import {
  BUILDINGS,
  CREW_LANDING_TICK,
  DUST_END,
  DUST_FACTOR,
  DUST_START,
  HABITAT_O2_KG,
  HABITAT_WATER_KG,
  RAID_WARNING,
  ROBOT_HP,
  ROBOT_BAY_PARTS,
  TICKS_PER_SOL,
  TILE,
} from '../engine/constants.ts';
import { buildingCenter, compassDir, inDustStorm, levelOf, nestCenter, sunFactor, threatName, type Building, type Game } from '../engine/game.ts';

export type Severity = 'bad' | 'warn' | 'info';

export type AlertKind =
  | 'raid'
  | 'aliensInside'
  | 'stranded'
  | 'nightBattery'
  | 'unpowered'
  | 'crew'
  | 'habitat'
  | 'buildingDamaged'
  | 'hostility'
  | 'dust'
  | 'robotLow'
  | 'robotDamaged'
  | 'sitesNoParts'
  | 'factoriesOff';

/** Display and tie-break order inside one severity (more urgent first). */
export const ALERT_ORDER: AlertKind[] = [
  'raid', 'aliensInside', 'stranded', 'nightBattery', 'unpowered', 'crew', 'habitat', 'buildingDamaged',
  'hostility', 'dust', 'robotLow', 'robotDamaged', 'sitesNoParts', 'factoriesOff',
];

/** Glyph per alert kind: the shape carries the meaning, never colour alone. */
export const ALERT_ICONS: Record<AlertKind, string> = {
  raid: '➤',
  aliensInside: '✸',
  stranded: '⊘',
  nightBattery: '☾',
  unpowered: '⚡',
  crew: '⇩',
  habitat: '⌛',
  buildingDamaged: '⚒',
  hostility: '▲',
  dust: '≋',
  robotLow: '◔',
  robotDamaged: '✚',
  sitesNoParts: '▦',
  factoriesOff: '⏻',
};

export interface AlertTarget {
  /** Point to centre the camera on, centi-tiles. */
  x: number;
  y: number;
  /** Robot or building to select when the card is clicked. */
  select?: { k: 'b' | 'r'; id: number };
}

export interface Alert {
  kind: AlertKind;
  severity: Severity;
  title: string;
  detail: string;
  /** Things the alert groups (buildings, robots, raids); 1 for a single state. */
  count: number;
  /** Where clicking the card goes; several targets are visited in turn. */
  targets: AlertTarget[];
}

const SEV_RANK: Record<Severity, number> = { bad: 0, warn: 1, info: 2 };

/** Thresholds, percent. */
export const ROBOT_LOW_PCT = 25;
export const NIGHT_BATTERY_PCT = 15;
export const DAMAGED_PCT = 50;
/** An alien counts as "inside the colony" within this many centi-tiles of a building. */
export const COLONY_RADIUS = 4 * TILE;
/** Minimum history (ticks) before the habitat projection is trusted. */
export const MIN_PROJECTION_TICKS = 100;
/** Warn that the habitat is not built when the crew lands in this many ticks or fewer. */
export const HABITAT_UNBUILT_WARN = 3 * TICKS_PER_SOL;
/** The dust-storm card appears when the engine's forecast does (0.3 sol ahead). */
export const DUST_FORECAST = 300;

const sols = (ticks: number) => (ticks / TICKS_PER_SOL).toFixed(2);

// ---------- projection ----------

/**
 * Linear projection of a stock at `ahead` ticks from now, from its value `dt`
 * ticks ago (`old`) and now (`cur`). Integer maths; a falling stock projects
 * down, never below zero.
 */
export function projectStock(cur: number, old: number, dt: number, ahead: number): number {
  if (dt <= 0) return cur;
  return Math.max(0, cur + Math.floor(((cur - old) * ahead) / dt));
}

// ---------- memory ----------

interface Sample { tick: number; water: number; o2: number }

/**
 * What the rules need to remember between refreshes: habitat stocks over the
 * last sol (for the projection) and each burrow's threat level (to notice a
 * rise). Resets itself when the game object changes or time goes backwards.
 */
export class AlertMemory {
  private game: Game | null = null;
  private lastTick = -1;
  samples: Sample[] = [];
  private levels = new Map<number, number>();
  /** Burrow id -> the latest rise into a higher level. */
  rises = new Map<number, { tick: number; from: number; to: number }>();

  observe(g: Game): void {
    const t = g.state.tick;
    if (g !== this.game || t < this.lastTick) {
      this.game = g;
      this.samples = [];
      this.levels.clear();
      this.rises.clear();
    }
    this.lastTick = t;
    const hab = g.habitatStatus();
    const lastSample = this.samples[this.samples.length - 1];
    if (!hab.built) this.samples = [];
    else if (!lastSample || lastSample.tick !== t) this.samples.push({ tick: t, water: hab.water, o2: hab.o2 });
    // Keep one sample at or before the one-sol window, so the rate spans a full sol when possible.
    while (this.samples.length > 2 && this.samples[1].tick <= t - TICKS_PER_SOL) this.samples.shift();
    for (const n of g.state.nests) {
      const lvl = levelOf(n.hostility);
      const prev = this.levels.get(n.id);
      if (prev !== undefined && lvl > prev) this.rises.set(n.id, { tick: t, from: prev, to: lvl });
      this.levels.set(n.id, lvl);
    }
  }

  /** Oldest sample in the window, for the rate. */
  oldest(): Sample | undefined {
    return this.samples[0];
  }
}

// ---------- rules ----------

/** Every active alert, most severe first. `mem` should have observed `g` just before. */
export function deriveAlerts(g: Game, mem?: AlertMemory): Alert[] {
  const s = g.state;
  const out: Alert[] = [];
  const add = (a: Alert) => out.push(a);
  const lander = g.lander();
  const bTarget = (b: Building): AlertTarget => {
    const c = buildingCenter(b);
    return { x: c.x, y: c.y, select: { k: 'b', id: b.id } };
  };
  const rTarget = (r: { id: number; x: number; y: number }): AlertTarget => ({ x: r.x, y: r.y, select: { k: 'r', id: r.id } });
  const storm = inDustStorm(s.tick);

  // Raids announced by "Movement detected" and not yet spawned.
  const raids: { nest: (typeof s.nests)[number]; left: number }[] = [];
  for (let i = g.log.length - 1; i >= 0; i--) {
    const e = g.log[i];
    if (e.tick < s.tick - RAID_WARNING - 1) break;
    if (e.kind !== 'warn' || !e.text.startsWith('Movement detected')) continue;
    const n = s.nests.find((q) => q.hp > 0 && q.nextRaid >= s.tick && q.nextRaid === e.tick + RAID_WARNING);
    if (n && !raids.some((r) => r.nest === n)) raids.push({ nest: n, left: n.nextRaid - s.tick });
  }
  if (raids.length) {
    raids.sort((a, b) => a.left - b.left || a.nest.id - b.nest.id);
    const first = raids[0];
    const c = nestCenter(first.nest);
    add({
      kind: 'raid',
      severity: 'bad',
      title: raids.length > 1 ? `Raids incoming: ${raids.length}` : 'Raid incoming',
      detail: `From the ${compassDir(c.x, c.y)} burrow in ${sols(first.left)} sol`,
      count: raids.length,
      // Only burrows the colony has found are shown; an unknown one is not revealed.
      targets: raids.filter((r) => r.nest.discovered).map((r) => nestCenter(r.nest)),
    });
  }

  // Hostile aliens near the colony's buildings, on ground the colony can see.
  const built = s.buildings.filter((b) => b.built);
  const inside = s.aliens.filter((a) => {
    if (a.role === 'observer') return false;
    if (!g.isExplored(Math.floor(a.x / TILE), Math.floor(a.y / TILE))) return false;
    return built.some((b) => {
      const c = buildingCenter(b);
      return (c.x - a.x) ** 2 + (c.y - a.y) ** 2 <= COLONY_RADIUS * COLONY_RADIUS;
    });
  });
  if (inside.length) {
    let x = 0;
    let y = 0;
    for (const a of inside) { x += a.x; y += a.y; }
    add({
      kind: 'aliensInside',
      severity: 'bad',
      title: `Aliens in the colony: ${inside.length}`,
      detail: 'Turrets and armed robots engage them in range',
      count: inside.length,
      targets: [{ x: Math.floor(x / inside.length), y: Math.floor(y / inside.length) }],
    });
  }

  // Robots.
  const robots = [...s.robots].sort((a, b) => a.id - b.id);
  const stranded = robots.filter((r) => r.dead);
  if (stranded.length) {
    add({
      kind: 'stranded', severity: 'bad', title: `Robots stranded: ${stranded.length}`,
      detail: 'Battery empty: another robot must bring a charge', count: stranded.length, targets: stranded.map(rTarget),
    });
  }
  const low = robots.filter((r) => !r.dead && !r.charging && g.batteryPct(r) < ROBOT_LOW_PCT);
  if (low.length) {
    add({
      kind: 'robotLow', severity: 'warn', title: `Robots low on battery: ${low.length}`,
      detail: `Below ${ROBOT_LOW_PCT}%: they head for a charger`, count: low.length, targets: low.map(rTarget),
    });
  }
  const hurt = robots.filter((r) => r.hp * 100 < ROBOT_HP * DAMAGED_PCT);
  if (hurt.length) {
    add({
      kind: 'robotDamaged', severity: 'warn', title: `Robots damaged: ${hurt.length}`,
      detail: `Integrity below ${DAMAGED_PCT}%`, count: hurt.length, targets: hurt.map(rTarget),
    });
  }

  // Power.
  const p = g.power;
  if (p.capacityJ > 0 && sunFactor(s.tick) === 0 && p.storedJ * 100 < p.capacityJ * NIGHT_BATTERY_PCT) {
    add({
      kind: 'nightBattery', severity: 'bad', title: 'Batteries low at night',
      detail: `${Math.floor((p.storedJ * 100) / p.capacityJ)}% stored: factories and chargers are cut first`,
      count: 1, targets: lander ? [bTarget(lander)] : [],
    });
  }
  const unpowered = built.filter((b) => {
    const sp = BUILDINGS[b.kind];
    if (sp.power <= 0 || !b.enabled || b.powered) return false;
    if (b.kind === 'robotbay') return b.queue > 0 && g.stock(b, 'parts') >= ROBOT_BAY_PARTS;
    // A factory with no batch under way is idle (no input), not short of power.
    if (sp.recipe) return b.work > 0;
    return true;
  });
  if (unpowered.length) {
    const vital = unpowered.some((b) => b.kind === 'habitat' || b.kind === 'turret');
    const names = [...new Set(unpowered.map((b) => BUILDINGS[b.kind].name.toLowerCase()))];
    add({
      kind: 'unpowered', severity: vital ? 'bad' : 'warn', title: `Unpowered buildings: ${unpowered.length}`,
      detail: `${names.join(', ')}: not enough power`, count: unpowered.length, targets: unpowered.map(bTarget),
    });
  }
  const off = built.filter((b) => !b.enabled && BUILDINGS[b.kind].recipe);
  if (off.length && !storm) {
    add({
      kind: 'factoriesOff', severity: 'info', title: `Factories switched off: ${off.length}`,
      detail: 'No dust storm now: switch them back on', count: off.length, targets: off.map(bTarget),
    });
  }

  // Buildings and sites.
  const damaged = built.filter((b) => b.hp * 100 < BUILDINGS[b.kind].hp * DAMAGED_PCT);
  if (damaged.length) {
    const vital = damaged.some((b) => b.kind === 'habitat' || b.kind === 'lander');
    add({
      kind: 'buildingDamaged', severity: vital ? 'bad' : 'warn', title: `Damaged buildings: ${damaged.length}`,
      detail: `Integrity below ${DAMAGED_PCT}%: builders repair them (Repair priority)`, count: damaged.length, targets: damaged.map(bTarget),
    });
  }
  const parts = lander ? g.stock(lander, 'parts') : 0;
  const waiting = s.buildings.filter((b) => !b.built && b.partsDelivered < BUILDINGS[b.kind].parts);
  if (waiting.length && parts === 0) {
    add({
      kind: 'sitesNoParts', severity: 'warn', title: `Sites waiting for parts: ${waiting.length}`,
      detail: 'No parts at the lander: print more or cancel a site', count: waiting.length, targets: waiting.map(bTarget),
    });
  }

  // Burrows that rose a level in the last sol (and are still there).
  if (mem) {
    const rose = s.nests
      .filter((n) => {
        const r = mem.rises.get(n.id);
        return r && s.tick - r.tick < TICKS_PER_SOL && levelOf(n.hostility) >= r.to;
      })
      .sort((a, b) => b.hostility - a.hostility || a.id - b.id);
    if (rose.length) {
      const n = rose[0];
      const lvl = levelOf(n.hostility);
      const c = nestCenter(n);
      add({
        kind: 'hostility', severity: lvl >= 3 ? 'bad' : 'warn',
        title: rose.length > 1 ? `Hostility rising: ${rose.length} burrows` : 'Hostility rising',
        detail: `${n.discovered ? `The ${compassDir(c.x, c.y)} burrow` : 'An unknown burrow'} is now level ${lvl} · ${threatName(lvl)}`,
        count: rose.length, targets: rose.filter((q) => q.discovered).map((q) => nestCenter(q)),
      });
    }
  }

  // Habitat against the crew deadline.
  const left = CREW_LANDING_TICK - s.tick;
  if (!s.crewLanded && left > 0) {
    const hab = g.habitatStatus();
    const habB = g.habitat();
    if (!hab.built) {
      if (left <= HABITAT_UNBUILT_WARN) {
        const site = s.buildings.find((b) => b.kind === 'habitat');
        add({
          kind: 'habitat', severity: 'bad', title: 'Habitat not built',
          detail: `The crew lands in ${sols(left)} sol${site ? ': the site is still under construction' : ': place one (key 7)'}`,
          count: 1, targets: site ? [bTarget(site)] : [],
        });
      }
    } else if (mem && !(hab.water >= HABITAT_WATER_KG && hab.o2 >= HABITAT_O2_KG)) {
      const old = mem.oldest();
      const dt = old ? s.tick - old.tick : 0;
      if (old && dt >= MIN_PROJECTION_TICKS) {
        const w = Math.min(HABITAT_WATER_KG, projectStock(hab.water, old.water, dt, left));
        const o = Math.min(HABITAT_O2_KG, projectStock(hab.o2, old.o2, dt, left));
        if (w < HABITAT_WATER_KG || o < HABITAT_O2_KG) {
          const short = [w < HABITAT_WATER_KG ? `water ~${w}/${HABITAT_WATER_KG} kg` : '', o < HABITAT_O2_KG ? `oxygen ~${o}/${HABITAT_O2_KG} kg` : '']
            .filter(Boolean).join(', ');
          add({
            kind: 'habitat', severity: 'warn', title: 'Habitat behind schedule',
            detail: `At the last sol's rate: ${short} at landing`, count: 1, targets: habB ? [bTarget(habB)] : [],
          });
        }
      }
    }
    if (left < TICKS_PER_SOL) {
      const missing = [!hab.built ? 'habitat' : '', hab.built && !hab.powered ? 'power' : '', hab.water < HABITAT_WATER_KG ? 'water' : '', hab.o2 < HABITAT_O2_KG ? 'oxygen' : '']
        .filter(Boolean);
      add({
        kind: 'crew', severity: hab.ok ? 'info' : 'bad', title: `Crew lands in ${sols(left)} sol`,
        detail: hab.ok ? 'The habitat is ready' : `Habitat not ready: needs ${missing.join(', ')}`,
        count: 1, targets: habB ? [bTarget(habB)] : lander ? [bTarget(lander)] : [],
      });
    }
  }

  // Dust storm: forecast, then active.
  const pct = Math.floor(DUST_FACTOR / 10);
  if (storm) {
    add({
      kind: 'dust', severity: 'warn', title: 'Dust storm',
      detail: `Solar at ${pct}% for ${sols(DUST_END - s.tick)} more sol`, count: 1, targets: [],
    });
  } else if (s.tick < DUST_START && s.tick >= DUST_START - DUST_FORECAST) {
    add({
      kind: 'dust', severity: 'warn', title: `Dust storm in ${sols(DUST_START - s.tick)} sol`,
      detail: `Solar will fall to ${pct}%: charge batteries, shed factories`, count: 1, targets: [],
    });
  }

  return sortAlerts(out);
}

export function sortAlerts(list: Alert[]): Alert[] {
  return list.sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity] || ALERT_ORDER.indexOf(a.kind) - ALERT_ORDER.indexOf(b.kind));
}

/** Words for a severity, for screen readers and tooltips. */
export function severityWord(s: Severity): string {
  return s === 'bad' ? 'Urgent' : s === 'warn' ? 'Warning' : 'Note';
}
