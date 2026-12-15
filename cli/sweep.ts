// Balance sweep: plays every strategy on every seed across worker threads and
// writes reports/balance-<set>.json plus a readable reports/BALANCE.md.
//
//   npx tsx cli/sweep.ts --seeds 1-100 --strategies all [--workers 4] [--label name] [--no-md]
//
// Each match is independent and fully determined by (seed, strategy); results
// are stored by job index, so the output does not depend on scheduling or on
// the number of workers (only meta.runtime does).

import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { BUILDINGS, CREW_LANDING_TICK, DUST_END, DUST_START, HABITAT_O2_KG, HABITAT_WATER_KG, TICKS_PER_SOL, type BuildingKind } from '../engine/constants.ts';
import { Game } from '../engine/game.ts';
import { STRATEGIES, STRATEGY_NAMES, VARIANTS, runStrategy } from './strategies.ts';

const ALL_STRATEGIES = { ...STRATEGIES, ...VARIANTS };

const MAX_TICKS = 12_000;

export type ReasonCategory =
  | 'won'
  | 'deadline-water'
  | 'deadline-o2'
  | 'deadline-power'
  | 'no-habitat'
  | 'lander-destroyed'
  | 'habitat-destroyed'
  | 'timeout';

export interface MatchResult {
  seed: number;
  strategy: string;
  outcome: 'won' | 'lost' | 'timeout';
  /** Primary reason; for a failed landing, the first missing item (power, then water, then O2). */
  reason: ReasonCategory;
  /** Every missing item at a failed landing (a landing can miss water and O2 at once). */
  reasons: ReasonCategory[];
  outcomeReason: string;
  endTick: number;
  /** Objectives in completion order with the tick they latched. */
  objectives: { id: string; tick: number }[];
  /** First tick the habitat met every landing requirement, or null. */
  habitatReadyTick: number | null;
  /** Habitat status at the landing check (tick 9,999). */
  atLanding: { built: boolean; powered: boolean; water: number; o2: number } | null;
  /** Ticks where the power dispatcher could not serve every load. */
  shortfallTicks: number;
  stormShortfallTicks: number;
  /** Ticks where a built, enabled habitat or turret was unpowered. */
  criticalTicks: number;
  stormCriticalTicks: number;
  robotsLost: number;
  buildingsLost: number;
  buildingsLostByKind: Partial<Record<BuildingKind, number>>;
  /** Every building and robot destroyed, with the tick. */
  losses: { tick: number; what: string }[];
  /** Losses split by phase: early raids (< storm), storm and late raids (< landing), arrival waves. */
  lostByPhase: { early: { robots: number; buildings: number }; mid: { robots: number; buildings: number }; arrival: { robots: number; buildings: number } };
  landerMinHp: number;
  aliensKilled: number;
  /** Aliens killed before the crew landed. */
  aliensKilledPreLanding: number;
  partsPrinted: number;
  waterMade: number;
  o2Made: number;
  robotsBuilt: number;
  /** Specimens analysed, upgrades researched (with the tick), burrows destroyed. */
  specimens: number;
  research: { upgrade: string; tick: number }[];
  nestsDestroyed: number;
  final: {
    robots: number;
    armedRobots: number;
    buildingsBuilt: Partial<Record<BuildingKind, number>>;
    habitatWater: number;
    habitatO2: number;
    landerParts: number;
    landerWater: number;
    landerO2: number;
    storedJ: number;
  };
  /** State hash at the end, for determinism checks. */
  hash: string;
}

// ---------------------------------------------------------------- one match

function phase(tick: number): 'early' | 'mid' | 'arrival' {
  return tick < DUST_START ? 'early' : tick < CREW_LANDING_TICK ? 'mid' : 'arrival';
}

function categorise(g: Game): { reason: ReasonCategory; reasons: ReasonCategory[] } {
  const s = g.state;
  if (s.outcome === 'won') return { reason: 'won', reasons: ['won'] };
  if (!s.outcome) return { reason: 'timeout', reasons: ['timeout'] };
  const why = s.outcomeReason;
  if (why.includes('lander was destroyed')) return { reason: 'lander-destroyed', reasons: ['lander-destroyed'] };
  if (why.includes('habitat was destroyed')) return { reason: 'habitat-destroyed', reasons: ['habitat-destroyed'] };
  const reasons: ReasonCategory[] = [];
  if (why.includes('no habitat')) reasons.push('no-habitat');
  if (why.includes('habitat unpowered')) reasons.push('deadline-power');
  if (why.includes('water ')) reasons.push('deadline-water');
  if (why.includes('oxygen ')) reasons.push('deadline-o2');
  if (!reasons.length) reasons.push('timeout');
  return { reason: reasons[0], reasons };
}

export function playMatch(seed: number, strategy: string): MatchResult {
  const strat = ALL_STRATEGIES[strategy];
  if (!strat) throw new Error(`unknown strategy ${strategy}`);
  const g = new Game(seed);
  const s = g.state;
  const objectives: { id: string; tick: number }[] = [];
  let habitatReadyTick: number | null = null;
  let atLanding: MatchResult['atLanding'] = null;
  let shortfallTicks = 0;
  let stormShortfallTicks = 0;
  let criticalTicks = 0;
  let stormCriticalTicks = 0;
  let robotsLost = 0;
  let buildingsLost = 0;
  const buildingsLostByKind: Partial<Record<BuildingKind, number>> = {};
  const losses: { tick: number; what: string }[] = [];
  const lostByPhase = { early: { robots: 0, buildings: 0 }, mid: { robots: 0, buildings: 0 }, arrival: { robots: 0, buildings: 0 } };
  let landerMinHp = BUILDINGS.lander.hp;
  let aliensKilledPreLanding = 0;
  const research: { upgrade: string; tick: number }[] = [];
  let prevRobots = new Map(s.robots.map((r) => [r.id, r.kind]));
  let prevBuildings = new Map(s.buildings.map((b) => [b.id, b.kind]));

  runStrategy(g, strat, MAX_TICKS, (gg) => {
    const t = s.tick - 1; // the tick that just ran
    const storm = t >= DUST_START && t < DUST_END;
    while (objectives.length < s.objectivesDone.length) objectives.push({ id: s.objectivesDone[objectives.length], tick: t });
    while (research.length < s.research.done.length) research.push({ upgrade: s.research.done[research.length], tick: t });
    if (gg.power.shortfall) {
      shortfallTicks++;
      if (storm) stormShortfallTicks++;
    }
    let critical = false;
    for (const b of s.buildings) {
      if (b.built && b.enabled && !b.powered && (b.kind === 'habitat' || b.kind === 'turret')) { critical = true; break; }
    }
    if (critical) {
      criticalTicks++;
      if (storm) stormCriticalTicks++;
    }
    if (habitatReadyTick === null && t < CREW_LANDING_TICK && gg.habitatStatus().ok) habitatReadyTick = t;
    if (t === CREW_LANDING_TICK - 1) {
      const h = gg.habitatStatus();
      atLanding = { built: h.built, powered: h.powered, water: h.water, o2: h.o2 };
    }
    if (!s.crewLanded) aliensKilledPreLanding = s.stats.aliensKilled;
    // Losses: anything that vanished this tick (only aliens remove robots and buildings).
    const ph = phase(t);
    const nowRobots = new Map(s.robots.map((r) => [r.id, r.kind]));
    for (const [id, kind] of prevRobots) {
      if (nowRobots.has(id)) continue;
      robotsLost++;
      lostByPhase[ph].robots++;
      losses.push({ tick: t, what: `robot:${kind}` });
    }
    const nowBuildings = new Map(s.buildings.map((b) => [b.id, b.kind]));
    for (const [id, kind] of prevBuildings) {
      if (nowBuildings.has(id)) continue;
      buildingsLost++;
      lostByPhase[ph].buildings++;
      buildingsLostByKind[kind] = (buildingsLostByKind[kind] ?? 0) + 1;
      losses.push({ tick: t, what: kind });
    }
    prevRobots = nowRobots;
    prevBuildings = nowBuildings;
    const l = gg.lander();
    landerMinHp = Math.min(landerMinHp, l ? l.hp : 0);
  });

  const { reason, reasons } = categorise(g);
  const h = g.habitatStatus();
  const l = g.lander();
  const buildingsBuilt: Partial<Record<BuildingKind, number>> = {};
  for (const b of s.buildings) if (b.built) buildingsBuilt[b.kind] = (buildingsBuilt[b.kind] ?? 0) + 1;
  return {
    seed,
    strategy,
    outcome: s.outcome ?? 'timeout',
    reason,
    reasons,
    outcomeReason: s.outcomeReason,
    endTick: s.tick,
    objectives,
    habitatReadyTick,
    atLanding,
    shortfallTicks,
    stormShortfallTicks,
    criticalTicks,
    stormCriticalTicks,
    robotsLost,
    buildingsLost,
    buildingsLostByKind,
    losses,
    lostByPhase,
    landerMinHp,
    aliensKilled: s.stats.aliensKilled,
    aliensKilledPreLanding,
    partsPrinted: s.stats.partsPrinted,
    waterMade: s.stats.waterMade,
    o2Made: s.stats.o2Made,
    robotsBuilt: s.stats.robotsBuilt,
    specimens: s.stats.specimens,
    research,
    nestsDestroyed: s.stats.nestsDestroyed,
    final: {
      robots: s.robots.length,
      armedRobots: s.robots.filter((r) => r.armed).length,
      buildingsBuilt,
      habitatWater: h.water,
      habitatO2: h.o2,
      landerParts: l ? g.stock(l, 'parts') : 0,
      landerWater: l ? g.stock(l, 'water') : 0,
      landerO2: l ? g.stock(l, 'o2') : 0,
      storedJ: g.power.storedJ,
    },
    hash: g.hashState(),
  };
}

// ---------------------------------------------------------------- worker side

interface Job { i: number; seed: number; strategy: string }

if (!isMainThread) {
  parentPort!.on('message', (job: Job | null) => {
    if (job === null) return process.exit(0);
    parentPort!.postMessage({ i: job.i, result: playMatch(job.seed, job.strategy) });
  });
}

// ---------------------------------------------------------------- statistics

/** Wilson score interval for a binomial proportion (95 %). */
export function wilson(k: number, n: number, z = 1.96): [number, number] {
  if (n === 0) return [0, 1];
  const p = k / n;
  const d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, c - h), Math.min(1, c + h)];
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const a = [...xs].sort((x, y) => x - y);
  const m = a.length >> 1;
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}
function mean(xs: number[]): number | null {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
}
function pct(xs: number[], p: number): number | null {
  if (!xs.length) return null;
  const a = [...xs].sort((x, y) => x - y);
  return a[Math.min(a.length - 1, Math.floor((p / 100) * a.length))];
}

const OBJECTIVE_IDS = ['power', 'battery', 'pad', 'water', 'parts', 'turret', 'habitat', 'oxygen', 'stock', 'crew'];
const REASONS: ReasonCategory[] = ['won', 'deadline-water', 'deadline-o2', 'deadline-power', 'no-habitat', 'lander-destroyed', 'habitat-destroyed', 'timeout'];

export function summarise(results: MatchResult[], strategies: string[]) {
  const out: Record<string, unknown> = {};
  for (const st of strategies) {
    const rs = results.filter((r) => r.strategy === st);
    const n = rs.length;
    const wins = rs.filter((r) => r.outcome === 'won').length;
    const [lo, hi] = wilson(wins, n);
    const reasons: Record<string, number> = {};
    const anyMissing: Record<string, number> = {};
    for (const r of rs) {
      reasons[r.reason] = (reasons[r.reason] ?? 0) + 1;
      for (const x of r.reasons) anyMissing[x] = (anyMissing[x] ?? 0) + 1;
    }
    const objectives: Record<string, { reached: number; medianTick: number | null }> = {};
    for (const id of OBJECTIVE_IDS) {
      const ts = rs.flatMap((r) => r.objectives.filter((o) => o.id === id).map((o) => o.tick));
      objectives[id] = { reached: ts.length, medianTick: median(ts) };
    }
    const ready = rs.map((r) => r.habitatReadyTick).filter((x): x is number => x !== null);
    const landed = rs.map((r) => r.atLanding).filter((x): x is NonNullable<MatchResult['atLanding']> => x !== null && x.built);
    out[st] = {
      n,
      wins,
      winRate: n ? wins / n : 0,
      ci95: [lo, hi],
      reasons,
      anyMissing,
      objectives,
      habitatReady: { reached: ready.length, medianTick: median(ready), p10Tick: pct(ready, 10), p90Tick: pct(ready, 90), medianSlackTicks: ready.length ? CREW_LANDING_TICK - median(ready)! : null },
      atLanding: {
        medianWater: median(landed.map((x) => x.water)),
        medianO2: median(landed.map((x) => x.o2)),
        p10O2: pct(landed.map((x) => x.o2), 10),
        poweredShare: landed.length ? landed.filter((x) => x.powered).length / landed.length : null,
      },
      storm: {
        medianShortfallTicks: median(rs.map((r) => r.stormShortfallTicks)),
        meanShortfallTicks: mean(rs.map((r) => r.stormShortfallTicks)),
        medianCriticalTicks: median(rs.map((r) => r.stormCriticalTicks)),
        meanCriticalTicks: mean(rs.map((r) => r.stormCriticalTicks)),
      },
      medianShortfallTicks: median(rs.map((r) => r.shortfallTicks)),
      meanCriticalTicks: mean(rs.map((r) => r.criticalTicks)),
      mean: {
        robotsLost: mean(rs.map((r) => r.robotsLost)),
        buildingsLost: mean(rs.map((r) => r.buildingsLost)),
        earlyBuildingsLost: mean(rs.map((r) => r.lostByPhase.early.buildings)),
        earlyRobotsLost: mean(rs.map((r) => r.lostByPhase.early.robots)),
        midBuildingsLost: mean(rs.map((r) => r.lostByPhase.mid.buildings)),
        midRobotsLost: mean(rs.map((r) => r.lostByPhase.mid.robots)),
        arrivalBuildingsLost: mean(rs.map((r) => r.lostByPhase.arrival.buildings)),
        arrivalRobotsLost: mean(rs.map((r) => r.lostByPhase.arrival.robots)),
        landerMinHp: mean(rs.map((r) => r.landerMinHp)),
        aliensKilled: mean(rs.map((r) => r.aliensKilled)),
        aliensKilledPreLanding: mean(rs.map((r) => r.aliensKilledPreLanding)),
        partsPrinted: mean(rs.map((r) => r.partsPrinted)),
        waterMade: mean(rs.map((r) => r.waterMade)),
        o2Made: mean(rs.map((r) => r.o2Made)),
        specimens: mean(rs.map((r) => r.specimens)),
        nestsDestroyed: mean(rs.map((r) => r.nestsDestroyed)),
      },
      research: Object.fromEntries(['weak-points', 'weapons-1', 'weapons-2', 'turret-capacitor', 'tracking'].map((u) => {
        const ts = rs.flatMap((r) => r.research.filter((x) => x.upgrade === u).map((x) => x.tick));
        return [u, { reached: ts.length, medianTick: median(ts) }];
      })),
      burrowWins: rs.filter((r) => r.nestsDestroyed > 0 && r.outcome === 'won').length,
      burrowMatches: rs.filter((r) => r.nestsDestroyed > 0).length,
    };
  }
  return out;
}

// ---------------------------------------------------------------- markdown

type Summary = ReturnType<typeof summarise>;
const FINDINGS_MARKER = '<!-- FINDINGS: everything below this line is hand-written and kept when the sweep regenerates the report -->';

const f0 = (x: number | null | undefined) => (x === null || x === undefined ? '–' : Math.round(x).toString());
const f1 = (x: number | null | undefined) => (x === null || x === undefined ? '–' : x.toFixed(1));
const pc = (x: number) => `${(x * 100).toFixed(0)}%`;
const sol = (t: number | null | undefined) => (t === null || t === undefined ? '–' : (t / TICKS_PER_SOL).toFixed(2));

function markdown(meta: Record<string, unknown>, summary: Summary, strategies: string[], existing: string | null): string {
  const S = (st: string) => summary[st] as any;
  const L: string[] = [];
  L.push('# Balance report: Mars Colony Act 1', '');
  L.push(`Generated by \`npx tsx cli/sweep.ts ${meta.args}\`. Seeds ${meta.seeds}; ${meta.matches} matches; ` +
    `${meta.workers} worker threads; wall time ${(Number(meta.runtimeMs) / 1000).toFixed(1)} s. Raw data: \`${meta.json}\`.`, '');
  L.push('Every match is deterministic in (seed, strategy). Times are in sols (1 sol = 1,000 ticks); the crew lands at sol 10.00, ' +
    `the dust storm runs sol ${sol(DUST_START)}–${sol(DUST_END)}; raids come from the burrows once one reaches threat level 2.`, '');

  L.push('## Win rate per strategy', '');
  L.push('| Strategy | Wins | Win rate | 95% CI (Wilson) | Habitat ready (median sol) | Slack before landing (median ticks) | O2 at landing (median / p10 kg) |');
  L.push('|---|---:|---:|---|---:|---:|---:|');
  for (const st of strategies) {
    const x = S(st);
    L.push(`| ${st} | ${x.wins}/${x.n} | ${pc(x.winRate)} | ${pc(x.ci95[0])}–${pc(x.ci95[1])} | ${sol(x.habitatReady.medianTick)} | ${f0(x.habitatReady.medianSlackTicks)} | ${f0(x.atLanding.medianO2)} / ${f0(x.atLanding.p10O2)} |`);
  }
  L.push('');

  L.push('## Loss reasons', '');
  L.push('Primary reason per match (a landing that misses several items counts under the first of power, water, O2); the last column counts every match where O2 was short, alone or with something else.', '');
  const shown = REASONS.filter((r) => strategies.some((st) => S(st).reasons[r]));
  L.push(`| Strategy | ${shown.join(' | ')} | O2 short (any) |`);
  L.push(`|---|${shown.map(() => '---:').join('|')}|---:|`);
  for (const st of strategies) L.push(`| ${st} | ${shown.map((r) => S(st).reasons[r] ?? 0).join(' | ')} | ${S(st).anyMissing['deadline-o2'] ?? 0} |`);
  L.push('');

  L.push('## Median objective timings (sol)', '');
  L.push('Median sol at which each guided objective latched, over the matches that reached it (count in brackets when not every match did).', '');
  L.push(`| Strategy | ${OBJECTIVE_IDS.join(' | ')} |`);
  L.push(`|---|${OBJECTIVE_IDS.map(() => '---:').join('|')}|`);
  for (const st of strategies) {
    const x = S(st);
    L.push(`| ${st} | ${OBJECTIVE_IDS.map((id) => {
      const o = x.objectives[id];
      if (!o.reached) return '–';
      return sol(o.medianTick) + (o.reached < x.n ? ` (${o.reached})` : '');
    }).join(' | ')} |`);
  }
  L.push('');

  L.push('## Dust-storm crisis', '');
  L.push(`Storm window: ticks ${DUST_START}–${DUST_END - 1} (${DUST_END - DUST_START} ticks). "Shortfall" = at least one load (often a factory held back by the 50% battery reserve) went unserved that tick. ` +
    '"Critical" = a built, switched-on habitat or turret had no power that tick.', '');
  L.push('| Strategy | Storm shortfall ticks (median / mean) | Storm critical ticks (median / mean) | Whole-match shortfall ticks (median) | Whole-match critical ticks (mean) |');
  L.push('|---|---:|---:|---:|---:|');
  for (const st of strategies) {
    const x = S(st);
    L.push(`| ${st} | ${f0(x.storm.medianShortfallTicks)} / ${f1(x.storm.meanShortfallTicks)} | ${f0(x.storm.medianCriticalTicks)} / ${f1(x.storm.meanCriticalTicks)} | ${f0(x.medianShortfallTicks)} | ${f1(x.meanCriticalTicks)} |`);
  }
  L.push('');

  L.push('## Combat and economy (means per match)', '');
  L.push('Phases: early = raids before the storm (< sol 6), mid = storm and late raids (sol 6–10), arrival = the two post-landing waves.', '');
  L.push('| Strategy | Aliens killed (pre-landing / total) | Buildings lost early / mid / arrival | Robots lost early / mid / arrival | Lander min HP | Parts printed | Water made | O2 made |');
  L.push('|---|---:|---:|---:|---:|---:|---:|---:|');
  for (const st of strategies) {
    const m = S(st).mean;
    L.push(`| ${st} | ${f1(m.aliensKilledPreLanding)} / ${f1(m.aliensKilled)} | ${f1(m.earlyBuildingsLost)} / ${f1(m.midBuildingsLost)} / ${f1(m.arrivalBuildingsLost)} | ` +
      `${f1(m.earlyRobotsLost)} / ${f1(m.midRobotsLost)} / ${f1(m.arrivalRobotsLost)} | ${f0(m.landerMinHp)} | ${f1(m.partsPrinted)} | ${f0(m.waterMade)} | ${f0(m.o2Made)} |`);
  }
  L.push('');
  L.push(`Landing requirement: ${HABITAT_WATER_KG} kg water, ${HABITAT_O2_KG} kg O2, habitat powered.`, '');

  L.push('## Research and burrows', '');
  L.push('Specimens analysed and burrows destroyed are means per match; each upgrade shows the matches that researched it and the median sol it was bought.', '');
  const UPG = ['weak-points', 'weapons-1', 'weapons-2', 'turret-capacitor', 'tracking'];
  L.push(`| Strategy | Specimens analysed | ${UPG.join(' | ')} | Burrows destroyed | Won after destroying one |`);
  L.push(`|---|---:|${UPG.map(() => '---:').join('|')}|---:|---:|`);
  for (const st of strategies) {
    const x = S(st);
    L.push(`| ${st} | ${f1(x.mean.specimens)} | ${UPG.map((u) => (x.research[u].reached ? `${x.research[u].reached} @ ${sol(x.research[u].medianTick)}` : '–')).join(' | ')} | ${f1(x.mean.nestsDestroyed)} | ${x.burrowWins}/${x.burrowMatches} |`);
  }
  L.push('');

  L.push(FINDINGS_MARKER);
  const i = existing ? existing.indexOf(FINDINGS_MARKER) : -1;
  if (existing && i >= 0) L.push(existing.slice(i + FINDINGS_MARKER.length).replace(/^\n/, ''));
  else L.push('', '## Findings and recommended tuning', '', '_Not written yet._', '');
  return L.join('\n');
}

// ---------------------------------------------------------------- main

/** A bad command line: reported as a one-line message, exit 1. */
class UsageError extends Error {}

export function parseSeeds(spec: string): number[] {
  const out: number[] = [];
  for (const part of spec.split(',')) {
    const m = part.trim().match(/^(\d+)(?:-(\d+))?$/);
    if (!m) throw new UsageError(`bad --seeds '${spec}': expected N, N-M or a comma list of those`);
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    if (a > b) throw new UsageError(`bad --seeds '${spec}': range ${a}-${b} has from > to`);
    for (let s = a; s <= b; s++) out.push(s);
  }
  if (out.length === 0) throw new UsageError(`bad --seeds '${spec}': no seeds`);
  return out;
}

export function parseWorkers(spec: string): number {
  const n = Number(spec);
  if (spec.trim() === '' || !Number.isInteger(n) || n < 1) {
    throw new UsageError(`bad --workers '${spec}': expected a positive integer`);
  }
  return n;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  const opt = (name: string, def: string) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : def;
  };
  const seedSpec = opt('seeds', '1-100');
  const stratSpec = opt('strategies', 'all');
  const workers = parseWorkers(opt('workers', String(Math.min(4, availableParallelism()))));
  const seeds = parseSeeds(seedSpec);
  const strategies = stratSpec === 'all' ? STRATEGY_NAMES : stratSpec === 'variants' ? Object.keys(VARIANTS) : stratSpec.split(',');
  for (const st of strategies) if (!ALL_STRATEGIES[st]) throw new UsageError(`unknown strategy ${st}; known: ${Object.keys(ALL_STRATEGIES).join(', ')}`);
  const setName = opt('label', stratSpec === 'all' ? 'all' : strategies.join('+'));
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const reports = join(root, 'reports');
  mkdirSync(reports, { recursive: true });

  const jobs: Job[] = [];
  for (const st of strategies) for (const seed of seeds) jobs.push({ i: jobs.length, seed, strategy: st });
  const results: MatchResult[] = new Array(jobs.length);

  const t0 = Date.now();
  if (workers === 1) {
    for (const j of jobs) results[j.i] = playMatch(j.seed, j.strategy);
  } else {
    let next = 0;
    let done = 0;
    await new Promise<void>((resolve, reject) => {
      const pool = Array.from({ length: Math.min(workers, jobs.length) }, () => new Worker(fileURLToPath(import.meta.url)));
      /** Workers that were told to stop (sent null); only those may exit. */
      const released = new Set<Worker>();
      let settled = false;
      const fail = (e: unknown) => {
        if (settled) return;
        settled = true;
        for (const w of pool) void w.terminate();
        reject(e instanceof Error ? e : new Error(String(e)));
      };
      const feed = (w: Worker) => {
        if (next < jobs.length) w.postMessage(jobs[next++]);
        else { released.add(w); w.postMessage(null); }
      };
      for (const w of pool) {
        w.on('message', (m: { i: number; result: MatchResult }) => {
          if (settled) return;
          results[m.i] = m.result;
          done++;
          if (done % 50 === 0 || done === jobs.length) process.stderr.write(`\r${done}/${jobs.length} matches`);
          if (done === jobs.length) { settled = true; process.stderr.write('\n'); resolve(); }
          feed(w);
        });
        w.on('error', fail);
        w.on('messageerror', fail);
        w.on('exit', (code) => {
          if (settled) return;
          if (code !== 0 || !released.has(w)) {
            fail(new Error(`sweep worker exited (code ${code}) with work unfinished: ${done}/${jobs.length} matches done`));
          }
        });
        feed(w);
      }
    });
  }
  const runtimeMs = Date.now() - t0;

  const summary = summarise(results, strategies);
  const jsonName = `balance-${setName}.json`;
  const meta = {
    args: argv.join(' '),
    seeds: seedSpec,
    strategies,
    matches: jobs.length,
    workers,
    maxTicks: MAX_TICKS,
    runtimeMs,
    msPerMatch: runtimeMs / jobs.length,
    node: process.version,
    json: `reports/${jsonName}`,
  };
  writeFileSync(join(reports, jsonName), JSON.stringify({ meta, summary, matches: results }, null, 1));
  if (!argv.includes('--no-md')) {
    const mdPath = join(reports, 'BALANCE.md');
    writeFileSync(mdPath, markdown(meta, summary, strategies, existsSync(mdPath) ? readFileSync(mdPath, 'utf8') : null));
  }

  console.log(`${jobs.length} matches (${seeds.length} seeds x ${strategies.length} strategies) on ${workers} workers in ${(runtimeMs / 1000).toFixed(1)} s`);
  console.log('strategy        wins   rate   95% CI        top loss reason');
  for (const st of strategies) {
    const x = summary[st] as any;
    const losses = Object.entries(x.reasons as Record<string, number>).filter(([k]) => k !== 'won').sort((a, b) => b[1] - a[1]);
    console.log(`${st.padEnd(15)} ${String(x.wins).padStart(3)}/${x.n}  ${pc(x.winRate).padStart(4)}  ${pc(x.ci95[0]).padStart(4)}–${pc(x.ci95[1]).padEnd(5)}  ${losses.map(([k, v]) => `${k} ${v}`).join(', ')}`);
  }
  console.log(`wrote reports/${jsonName}${argv.includes('--no-md') ? '' : ' and reports/BALANCE.md'}`);
}

if (isMainThread && process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => {
    if (e instanceof UsageError) console.error(`sweep: ${e.message}`);
    else console.error(e);
    process.exit(1);
  });
}
