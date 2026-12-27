// Alert rules for the alerts column: pure functions of the game state (plus a
// small client-side memory of recent history), so they can be unit-tested
// without a DOM. Reads the engine; never changes it.

import {
  BUILDINGS,
  CREW2_TICK,
  CREW_LANDING_TICK,
  LIFE_PERIOD,
  RESERVE_CH4_KG,
  RESERVE_O2_KG,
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
  OUTPOST_PARTS_KEEP,
  FILL_LOAD_KG,
  HABIT_TEXT,
} from '../engine/constants.ts';
import { FACTIONS, FACTION_SPECS, PROJECTS } from '../engine/factions.ts';
import { PATHS } from '../engine/truth.ts';
import { buildingCenter, inDustStorm, levelOf, nestCenter, sunFactor, threatName, type Building, type Game } from '../engine/game.ts';

export type Severity = 'bad' | 'warn' | 'info';

export type AlertKind =
  | 'raid'
  | 'aliensInside'
  | 'robotDown'
  | 'missing'
  | 'jammed'
  | 'anomaly'
  | 'tunnel'
  | 'tremors'
  | 'outpostCut'
  | 'stranded'
  | 'nightBattery'
  | 'unpowered'
  | 'crew'
  | 'habitat'
  | 'buildingDamaged'
  | 'hostility'
  | 'learned'
  | 'proposal'
  | 'refusal'
  | 'waking'
  | 'dust'
  | 'robotLow'
  | 'robotDamaged'
  | 'sitesNoParts'
  | 'sitesNoStone'
  | 'partsRunningOut'
  | 'factoriesOff'
  | 'colonists'
  | 'food'
  | 'ship2';

/** Display and tie-break order inside one severity (more urgent first). */
export const ALERT_ORDER: AlertKind[] = [
  'raid', 'aliensInside', 'tunnel', 'colonists', 'missing', 'robotDown', 'outpostCut', 'stranded', 'nightBattery', 'unpowered', 'partsRunningOut', 'crew', 'ship2', 'habitat', 'food', 'buildingDamaged',
  'jammed', 'tremors', 'waking', 'proposal', 'refusal', 'learned', 'hostility', 'dust', 'robotLow', 'robotDamaged', 'sitesNoParts', 'sitesNoStone', 'anomaly', 'factoriesOff',
];

/** Glyph per alert kind: the shape carries the meaning, never colour alone. */
export const ALERT_ICONS: Record<AlertKind, string> = {
  raid: '➤',
  aliensInside: '✸',
  robotDown: '☓',
  missing: '?',
  jammed: '≈',
  anomaly: '◈',
  tunnel: '◎',
  tremors: '∿',
  outpostCut: '⛌',
  stranded: '⊘',
  nightBattery: '☾',
  unpowered: '⚡',
  crew: '⇩',
  habitat: '⌛',
  buildingDamaged: '⚒',
  hostility: '▲',
  learned: '⟲',
  proposal: '✎',
  refusal: '⊗',
  waking: '◎',
  dust: '≋',
  robotLow: '◔',
  robotDamaged: '✚',
  sitesNoParts: '▦',
  sitesNoStone: '▤',
  partsRunningOut: '⚙',
  factoriesOff: '⏻',
  colonists: '♥',
  food: '❦',
  ship2: '⇊',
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
/** Act 2: warn when the habitat's food covers fewer than this many sols at the current rate of use. */
export const FOOD_LOW_SOLS = 1;
/** Act 2: the second-ship card appears this many ticks before it lands if it could not land now. */
export const SHIP2_WARN = 3 * TICKS_PER_SOL;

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
  if (g.inPrologue()) return out; // no colony yet, nothing to warn about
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
  // Read from the burrows, not the log: the warning lead time grows with Tracking.
  const warn = g.raidWarning();
  for (const n of s.nests) {
    if (n.hp > 0 && n.nextRaid >= s.tick && n.nextRaid - s.tick <= warn) raids.push({ nest: n, left: n.nextRaid - s.tick });
  }
  if (raids.length) {
    raids.sort((a, b) => a.left - b.left || a.nest.id - b.nest.id);
    const first = raids[0];
    const c = nestCenter(first.nest);
    add({
      kind: 'raid',
      severity: 'bad',
      title: raids.length > 1 ? `Raids incoming: ${raids.length}` : 'Raid incoming',
      detail: `From the ${g.dir(c.x, c.y)} burrow in ${sols(first.left)} sol`,
      count: raids.length,
      // Only burrows the colony has found are shown; an unknown one is not revealed.
      targets: raids.filter((r) => r.nest.discovered).map((r) => nestCenter(r.nest)),
    });
  }

  const open = s.mouths.filter((m) => g.mouthOpen(m));
  const digging = s.mouths.filter((m) => !g.mouthOpen(m));
  if (open.length) {
    const c = nestCenter(open[0]);
    add({
      kind: 'tunnel', severity: 'bad', title: open.length > 1 ? `Alien tunnels open: ${open.length}` : 'Alien tunnel open',
      detail: lander && g.stock(lander, 'regolith') < FILL_LOAD_KG ? 'No stone at the lander to fill it' : `To the ${g.dir(c.x, c.y)}: robots fill it once it is clear`,
      count: open.length, targets: open.map(nestCenter),
    });
  }
  if (digging.length) {
    const first = digging.reduce((a, m) => (m.opens < a.opens ? m : a));
    const c = nestCenter(first);
    add({
      kind: 'tremors', severity: 'warn', title: 'Tremors underground',
      detail: `To the ${g.dir(c.x, c.y)}, a tunnel opens in ${sols(first.opens - s.tick)} sol`, count: digging.length, targets: digging.map(nestCenter),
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
  const cut = built.filter((b) => b.kind === 'outpost' && b.enabled && !g.supplied(b));
  if (cut.length) {
    add({
      kind: 'outpostCut', severity: 'bad', title: cut.length > 1 ? `Outposts without supplies: ${cut.length}` : 'Outpost without supplies',
      detail: lander && g.stock(lander, 'parts') < OUTPOST_PARTS_KEEP ? 'The lander has no parts to spare' : 'Shut down until robots bring parts',
      count: cut.length, targets: cut.map(bTarget),
    });
  }
  if (s.missing) {
    const at = s.missing.trail[0];
    add({
      kind: 'missing', severity: 'bad', title: `Robot #${s.missing.robot.id} is not answering`,
      detail: `Last seen to the ${g.dir(at.x, at.y)}: follow the marks on the ground`, count: 1, targets: [{ x: at.x, y: at.y }],
    });
  }
  const jammed = built.filter((b) => b.jam > 0);
  if (jammed.length) {
    add({
      kind: 'jammed', severity: 'warn', title: `Stopped on its own: ${BUILDINGS[jammed[0].kind].name.toLowerCase()}${jammed.length > 1 ? ` and ${jammed.length - 1} more` : ''}`,
      detail: `Nothing is broken. Back in about ${sols(Math.max(...jammed.map((b) => b.jam)))} sol`, count: jammed.length, targets: jammed.map(bTarget),
    });
  }
  if (s.act === 3 && !s.truth.hold) {
    const t = s.truth;
    const left = g.wakesIn();
    const mute = t.openings.filter((o) => !o.heard);
    add({
      kind: 'waking', severity: left < 1500 ? 'bad' : 'warn', title: mute.length ? 'Something is waking' : t.path ? PATHS[t.path].name : 'Time to decide',
      detail: `It wakes in ${sols(left)} sol. ${mute.length ? `Openings to listen to: ${mute.length}` : t.path ? `Openings left: ${t.openings.filter((o) => g.openingLacks(o)).length}` : 'Choose what to do in the Plan tab'}`,
      count: 1, targets: (mute.length ? mute : t.openings.filter((o) => g.openingLacks(o))).map(nestCenter),
    });
  }
  if (s.people.offer) {
    const { id, rival, until } = s.people.offer;
    add({
      kind: 'proposal', severity: until - s.tick < 250 ? 'warn' : 'info', title: rival ? 'Two groups, one choice' : `${FACTION_SPECS[PROJECTS[id].by].name}: a proposal`,
      detail: `${PROJECTS[id].title}${rival ? `, or ${PROJECTS[rival].title.toLowerCase()}` : ''}. Answer in the Plan tab, ${sols(until - s.tick)} sol left`, count: 1, targets: [],
    });
  }
  const no = FACTIONS.filter((f) => g.refuses(f));
  if (no.length) {
    add({
      kind: 'refusal', severity: 'warn', title: no.length > 1 ? `Groups refusing: ${no.length}` : `${FACTION_SPECS[no[0]].name}: refusing`,
      detail: no.map((f) => FACTION_SPECS[f].low).join('. '), count: no.length, targets: [],
    });
  }
  const habit = s.learned.habit;
  if (habit && s.act >= 2) {
    const t = HABIT_TEXT[habit];
    const wait = s.learned.from - s.tick;
    add({
      kind: 'learned', severity: wait > 0 ? 'warn' : 'info', title: `They have learned ${t.learned}`,
      detail: `${t.answer}${wait > 0 ? `, in ${sols(wait)} sol` : ''}. ${t.counter}`, count: 1, targets: [],
    });
  }
  const odd = s.anomalies.filter((a) => a.seen && !a.done);
  if (odd.length) {
    const c = nestCenter(odd[0]);
    add({
      kind: 'anomaly', severity: 'info', title: odd.length > 1 ? `Anomalies to study: ${odd.length}` : 'Anomaly to study',
      detail: `To the ${g.dir(c.x, c.y)}: send the rover or leave it to an idle robot`, count: odd.length, targets: odd.map(nestCenter),
    });
  }
  const down = robots.filter((r) => r.down > 0);
  if (down.length) {
    const left = Math.min(...down.map((r) => r.down - s.tick));
    add({
      kind: 'robotDown', severity: 'bad', title: `Robots down: ${down.length}`,
      detail: `Recover within ${sols(left)} sol or lose it`, count: down.length, targets: down.map(rTarget),
    });
  }
  const stranded = robots.filter((r) => r.dead && !r.down);
  if (stranded.length) {
    add({
      kind: 'stranded', severity: 'bad', title: `Robots stranded: ${stranded.length}`,
      detail: 'Battery empty: another robot must bring a charge', count: stranded.length, targets: stranded.map(rTarget),
    });
  }
  const low = robots.filter((r) => !r.dead && !r.down && !r.charging && g.batteryPct(r) < ROBOT_LOW_PCT);
  if (low.length) {
    add({
      kind: 'robotLow', severity: 'warn', title: `Robots low on battery: ${low.length}`,
      detail: `Below ${ROBOT_LOW_PCT}%: they head for a charger`, count: low.length, targets: low.map(rTarget),
    });
  }
  const hurt = robots.filter((r) => !r.down && r.hp * 100 < ROBOT_HP * DAMAGED_PCT);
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
    if (sp.power <= 0 || !b.enabled || b.powered || b.jam) return false;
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

  // Short of parts with the metal chain unfinished: the one corner a colony can paint itself into.
  const links = (['waterplant', 'electrolyzer', 'smelter', 'printer'] as const).filter((k) => !s.buildings.some((b) => b.kind === k && b.built));
  const need = links.reduce((a, k) => a + BUILDINGS[k].parts - (s.buildings.find((b) => b.kind === k)?.partsDelivered ?? 0), 0);
  if (links.length && s.stats.partsPrinted === 0 && parts < need) {
    add({
      kind: 'partsRunningOut', severity: parts === 0 ? 'bad' : 'warn', title: 'Parts are running out',
      detail: `${need - parts} short for: ${links.map((k) => BUILDINGS[k].name.toLowerCase()).join(', ')}. Cancel or dismantle something`,
      count: links.length, targets: lander ? [bTarget(lander)] : [],
    });
  }
  const noStone = s.buildings.filter((b) => !b.built && g.siteLacks(b, 'regolith') > 0);
  if (noStone.length && lander && g.stock(lander, 'regolith') === 0 && s.priorities.mine === 0) {
    add({
      kind: 'sitesNoStone', severity: 'warn', title: `Sites waiting for stone: ${noStone.length}`,
      detail: 'Nobody is digging: raise the "Mine" priority', count: noStone.length, targets: noStone.map(bTarget),
    });
  }

  // Burrows that rose a level in the last sol (and are still there).
  if (mem) {
    const rose = s.nests
      .filter((n) => {
        const r = mem.rises.get(n.id);
        // Known, standing burrows only: the threat meter already covers unknown ones without counting them.
        return r && n.discovered && n.hp > 0 && s.tick - r.tick < TICKS_PER_SOL && levelOf(n.hostility) >= r.to;
      })
      .sort((a, b) => b.hostility - a.hostility || a.id - b.id);
    // Before first contact the alert column does not name what nobody has understood yet.
    if (rose.length && (s.crewLanded || s.act >= 2)) {
      const n = rose[0];
      const lvl = levelOf(n.hostility);
      const c = nestCenter(n);
      add({
        kind: 'hostility', severity: lvl >= 3 ? 'bad' : 'warn',
        title: rose.length > 1 ? `Hostility rising: ${rose.length} burrows` : 'Hostility rising',
        detail: `The ${g.dir(c.x, c.y)} burrow is now level ${lvl} · ${threatName(lvl)}`,
        count: rose.length, targets: rose.map((q) => nestCenter(q)),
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

  // Act 2 life support: colonists in danger, food running low.
  if (s.crewLanded && s.crew.colonists > 0) {
    const habB = g.habitat();
    const habs = g.habitats();
    const need = g.crewNeeds();
    const water = habs.reduce((q, h) => q + g.stock(h, 'water'), 0);
    const o2 = habs.reduce((q, h) => q + g.stock(h, 'o2'), 0);
    const food = habs.reduce((q, h) => q + g.stock(h, 'food'), 0);
    const short = [
      o2 < need.o2 ? 'oxygen' : '', water < need.water ? 'water' : '', food < need.food ? 'food' : '',
      habs.length && !habs.some((h) => h.powered) ? 'power' : '', g.habitatCapacity() < s.crew.colonists ? 'room' : '',
    ].filter(Boolean);
    if (s.crew.health < 100 || short.length) {
      add({
        kind: 'colonists', severity: short.length || s.crew.health <= 50 ? 'bad' : 'warn',
        title: `Colonists in danger: health ${s.crew.health}%`,
        detail: short.length ? `Short of ${short.join(', ')}: a colonist dies when health reaches 0` : 'Recovering: keep the habitat stocked and powered',
        count: s.crew.colonists, targets: habB ? [bTarget(habB)] : [],
      });
    }
    const perSol = Math.floor((need.food * TICKS_PER_SOL) / LIFE_PERIOD);
    if (s.act >= 2 && perSol > 0 && food < perSol * FOOD_LOW_SOLS) {
      const gh = built.filter((b) => b.kind === 'greenhouse');
      add({
        kind: 'food', severity: food < need.food * 2 ? 'bad' : 'warn', title: 'Food running low',
        detail: `${food} kg in the habitat, ${perSol} kg eaten a sol${gh.length ? '' : ': build a greenhouse (key G)'}`,
        count: 1, targets: habB ? [bTarget(habB)] : gh.map(bTarget),
      });
    }
  }

  // Act 2: the second ship's landing requirements near the deadline.
  const left2 = CREW2_TICK - s.tick;
  if (s.act >= 2 && !s.ship2Landed && left2 > 0 && left2 <= SHIP2_WARN) {
    const st = g.ship2Status();
    if (!st.ok) {
      const missing = [
        st.room < st.need ? `room ${st.room}/${st.need}` : '',
        st.ch4 < RESERVE_CH4_KG ? `methane ${st.ch4}/${RESERVE_CH4_KG} kg` : '',
        st.o2 < RESERVE_O2_KG ? `oxygen ${st.o2}/${RESERVE_O2_KG} kg` : '',
      ].filter(Boolean);
      const depots = built.filter((b) => b.kind === 'fueldepot');
      add({
        kind: 'ship2', severity: left2 <= TICKS_PER_SOL ? 'bad' : 'warn', title: `Second ship in ${sols(left2)} sol`,
        detail: `Not ready: ${missing.join(', ')}`,
        count: 1, targets: depots.length ? depots.map(bTarget) : lander ? [bTarget(lander)] : [],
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
