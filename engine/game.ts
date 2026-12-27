// The deterministic simulation. Pure TypeScript: no DOM, no Math.random, no
// floating-point state. The same seed and the same order log always produce
// the same per-sol hashes.

import {
  ACT2_PARTS,
  ALL_WAVES,
  ARMORY_MODULE_STOCK,
  BERM_MAX,
  FILL_LOAD_KG,
  FILL_STONE_KG,
  TUNNEL_SETTLE,
  FILL_TICKS,
  HOST_FILL,
  TUNNEL_CLEAR,
  TUNNEL_DIG,
  TUNNEL_EVERY,
  TUNNEL_FIRST,
  TUNNEL_JITTER,
  TUNNEL_LEVEL,
  TUNNEL_MAX,
  TUNNEL_MAX_DIST,
  TUNNEL_MIN_DIST,
  TUNNEL_PARTY,
  TUNNEL_SPACING,
  COVER_PCT,
  DOWN_TICKS,
  DRAG_PCT,
  RECOVER_DANGER,
  RECOVER_HP,
  RECOVER_PARTS,
  RECOVER_TICKS,
  ARMORY_PARTS_KEEP,
  CHARGE_RESERVE,
  CO2_CAPTURE_CAP,
  CO2_CAPTURE_KG,
  CO2_CAPTURE_TICKS,
  CREW2_COLONISTS,
  CREW2_FOOD_KG,
  CREW2_MODULES,
  CREW2_PARTS,
  CREW2_TICK,
  CREW_COLONISTS,
  CREW_FOOD,
  CREW_FOOD_KG,
  CREW_HEALTH_AFTER_DEATH,
  CREW_HEALTH_GAIN,
  CREW_HEALTH_LOSS,
  CREW_O2,
  CREW_WATER,
  DEPOT_CAPACITY_KG,
  HABITAT_CAPACITY,
  HABITAT_FOOD_TARGET,
  HABITAT_KEEP_KG,
  LIFE_PERIOD,
  RESERVE_CH4_KG,
  RESERVE_O2_KG,
  FACTORY_RESERVE,
  ALIEN_KIND_SPECS,
  ARMED_DPS,
  ARMED_RANGE,
  BUILDINGS,
  CAPACITOR_PCT,
  COLLECT_KEEP_OUT,
  CREW_LANDING_TICK,
  CREW_MODULES,
  DUST_END,
  DUST_FACTOR,
  DUST_START,
  DEPOSIT_PCT,
  DESCENT_TICKS,
  DISMANTLE_PCT,
  HABITAT_O2_KG,
  HABITAT_WATER_KG,
  HOSTILITY_MAX,
  HOSTILITY_PERIOD,
  HOST_BASE_PER_SOL,
  HOST_BUILDING,
  HOST_CREW,
  HOST_CREW_FLOOR,
  HOST_DECAY,
  HOST_EXPANSION,
  HOST_EXPANSION_FREE,
  HOST_KILL,
  HOST_MINE,
  HOST_NEAR,
  HOST_NEST_DESTROYED,
  HOST_NEST_HIT,
  JOB_CATEGORIES,
  KG_PER_UNIT,
  KIT_LANDER_J,
  KIT_PARTS,
  KIT_ROBOTS,
  KIT_ROBOT_CHARGE,
  LAB_POINTS,
  LAB_SPECIMEN_CAP,
  LAB_TICKS,
  MAP_H,
  MAP_W,
  MAX_TOOLS,
  ORE_PILE_KG,
  METAL_ENOUGH_KG,
  PARTS_FEW,
  STONE_PCT,
  STONE_PILE_KG,
  PROLOGUE_TICKS,
  REVEAL_ROVER,
  ROVER_SPEED,
  SERVO_SPEED,
  SITE_MOUNTAIN_DIST,
  SITE_NEST_DIST,
  SITE_INSPECT_DIST,
  SITE_NAMES,
  SITE_SPREAD,
  TOOLS,
  MATERIALS,
  MINE_KG,
  MINE_TICKS,
  NEST_ALERT_TICKS,
  NEST_DEFENDERS,
  NEST_DEFENDER_DMG,
  NEST_DEFENDER_HP,
  NEST_DEFEND_EVERY,
  NEST_DEFEND_REACH,
  NEST_DETECT,
  NEST_HIT_STEP,
  NEST_HP,
  NEST_TERRITORY,
  OBSERVER_EVERY,
  OBSERVER_JITTER,
  OBSERVER_WATCH,
  RAIDS,
  RAID_MIX,
  RAID_FIRST_DELAY,
  RAID_REACH,
  RAID_STEP,
  RAID_WARNING,
  RUNNER_HUNT,
  REPAIR_HP,
  REPAIR_TICKS,
  RESCUE_J,
  REVEAL_EVERY,
  REVEAL_LANDER,
  REVEAL_ROBOT,
  ROBOT_ACTIVE_W,
  ROBOT_ARMED_FIRE_W,
  ROBOT_BATTERY,
  ROBOT_BAY_PARTS,
  ROBOT_BAY_START_J,
  OUTPOST_CHARGE_W,
  OUTPOST_DIG_KG,
  OUTPOST_DIG_TICKS,
  OUTPOST_DRILL_W,
  OUTPOST_LOW,
  OUTPOST_MAX,
  OUTPOST_MIN_DIST,
  OUTPOST_PARTS_KEEP,
  OUTPOST_SOLAR_W,
  OUTPOST_SPACING,
  OUTPOST_STORAGE_J,
  OUTPOST_STORE_KG,
  OUTPOST_UPKEEP,
  ROBOT_BAY_TICKS,
  ROBOT_FULL,
  ROBOT_HP,
  ROBOT_IDLE_W,
  ROBOT_LOW,
  ROBOT_SPEED,
  SCOUT_RADIUS,
  STORM_RAID_TICK,
  THREAT_LEVELS,
  THREAT_NAMES,
  TICKS_PER_SOL,
  TILE,
  TRACKING_WARNING,
  TURRET_DPS,
  HABITS,
  LEARN_BRUTE_EVERY,
  LEARN_DIG,
  LEARN_KEEP_PCT,
  LEARN_KILL,
  LEARN_MIN,
  LEARN_NOTICE,
  LEARN_SIGHT,
  LEARN_SIGHT_DIST,
  LEARN_SIGHT_EVERY,
  LEARN_SWITCH_PCT,
  LEARN_TARGET_PCT,
  SABOTAGE_TICKS,
  type Habit,
  TURRET_FIRE_W,
  TURRET_RANGE,
  UPGRADES,
  WAVES,
  WAVE_MIX,
  WEAK_POINTS_PCT,
  WEAPONS_1_PCT,
  WEAPONS_2_PCT,
  WEAPONS_2_RANGE,
  joulesPerTick,
  ANOMALIES,
  ASSAY_TICKS,
  ASSAY_W,
  CORE_REACH,
  CORE_TICKS,
  DECOYS,
  DECOY_MAX,
  DECOY_MIN,
  PLAN_EVERY,
  ROVER_CORES,
  ROVER_IDLE,
  ROVER_UNLOAD,
  SIGN_SPACING,
  VETO_TICKS,
  ANOMALY_SPACING,
  FIND_DIST,
  HELD_DIST,
  HELD_POINTS,
  HELD_TICKS,
  STRAY_FIRST,
  STRAY_EVERY,
  STRAY_TIMES,
  STRAY_DIST,
  STRAY_TICKS,
  CAPTURE_DIST,
  TURN_TICKS,
  TURNED_HP,
  TURNED_DMG,
  MEDDLE,
  MEDDLE_FIRST,
  MEDDLE_JITTER,
  SEARCH_DELAY,
  STUDY_POINTS,
  STUDY_REACH,
  STUDY_TICKS,
  VANISH_BY,
  VANISH_DIST,
  VANISH_DIST_LATE,
  VANISH_FROM,
  VANISH_TEAM,
  VANISH_UNTIL,
  type AlienKind,
  type AnomalyKind,
  type BuildingKind,
  type JobCategory,
  type Material,
  type Tool,
  type Upgrade,
} from './constants.ts';
import { fnv1a } from './hash.ts';
import { Ledger } from './ledger.ts';
import { latchObjectives } from './objectives.ts';
import { Paths } from './path.ts';
import {
  ADVANCE_METAL_KG, ADVANCE_PARTS, COLONISTS_HIGH_LOSS, COMPANY_HIGH_PARTS, FACTION_SPECS, GUNNERS_PCT, MILITARY_HIGH_PCT, MISTAKE_ONE_IN,
  OFFER_EVERY, OFFER_FIRST, OFFER_OPEN, OFFER_QUIET, PANTRY_KG, PROBE_ANGER, PROBE_POINTS, PROJECTS, PROJECT_IDS, QUIET_CALM, QUIET_POINTS, SCIENCE_HIGH_POINTS,
  STRIKE_ANGER, STRIKE_PCT, TRUST_AGAINST, TRUST_BROKEN, TRUST_DEATH, TRUST_HIGH, TRUST_HIGH_END, TRUST_KEPT, TRUST_LOW, TRUST_LOW_END, TRUST_NEST_MILITARY,
  TRUST_NEST_SCIENCE, TRUST_NO, TRUST_NO_RIVAL, TRUST_SHORTAGE, TRUST_SILENCE, TRUST_STUDY, TRUST_YES, newPeople, type Faction, type People, type Project,
} from './factions.ts';
import {
  CONQUEST_ANGER, HOLD_TICKS, JOIN_ANGER, JOIN_W, LAST_ASSAULT, LAST_ASSAULT_DELAY, LISTEN_POINTS, LISTEN_TICKS, OPENINGS, OPENING_REVEAL, OPENING_SPACING, PACT_CALM, PATHS, TRUST_PATH_AGAINST, TRUST_PATH_FOR,
  TRUTHS, WAKE_BASE, WAKE_DIG, WAKE_MAX, WAKE_PERIOD, WAKE_RUIN, newTruth, type Ending, type Opening, type Path, type Truth,
} from './truth.ts';
import { planColony, type Focus, type Intent } from './planner.ts';
import { Rng } from './rng.ts';
import { FLAT, LANDER_CX, LANDER_CY, LANDER_TX, LANDER_TY, MOUNTAIN, generateWorld, type World } from './world.ts';

export interface Building {
  id: number;
  kind: BuildingKind;
  tx: number;
  ty: number;
  hp: number;
  built: boolean;
  /** Builder-ticks of work done on a construction site. */
  progress: number;
  partsDelivered: number;
  enabled: boolean;
  powered: boolean;
  /** Ticks into the current recipe batch, or into the current robot (bay). */
  work: number;
  /** Alien being fired at (turrets), 0 = none. */
  firing: number;
  /** Robot bay: robots still to assemble. */
  queue: number;
  /** Stopped by interference from a burrow: ticks left. */
  jam: number;
  /** Why the robots decided to build it; empty when the player did. */
  why: string;
}

export type Task =
  | { type: 'build'; site: number; phase: 'fetch' | 'deliver' | 'work' }
  | { type: 'repair'; target: number; phase: 'fetch' | 'deliver' | 'work'; work: number }
  | { type: 'mine'; what: Dug; dest: number; x: number; y: number; phase: 'go' | 'dig' | 'deliver'; work: number }
  | { type: 'haul'; from: number; to: number; material: Material; phase: 'pickup' | 'deliver' }
  | { type: 'rescue'; target: number }
  /** Fill an open tunnel mouth with stone. */
  | { type: 'fill'; mouth: number; phase: 'fetch' | 'deliver' | 'work'; work: number }
  /** Drag a robot that is out of action to the lander and put it back on its feet. */
  | { type: 'recover'; target: number; phase: 'go' | 'drag' | 'mend'; work: number; /** Where it is mended: the lander or an outpost. */ at: number }
  | { type: 'charge'; at: number }
  | { type: 'arm' }
  | { type: 'fit'; tool: Tool }
  | { type: 'scout'; tx: number; ty: number }
  | { type: 'return' }
  /** Look closely at an anomaly. */
  | { type: 'study'; anomaly: number }
  /** Listen at an opening (Act 3), or carry it what the chosen path asks for. */
  | { type: 'listen'; opening: number }
  | { type: 'give'; opening: number; phase: 'fetch' | 'deliver' }
  /** Drill a core at a prospect and take it to the lander. */
  | { type: 'sample'; prospect: number; phase: 'go' | 'deliver' }
  /** Follow the trail of a robot that disappeared. */
  | { type: 'search' }
  /** Ordered: walk to a burrow and fire at it from ARMED_RANGE. */
  | { type: 'attack'; nest: number }
  /** Pick up a specimen lying on the ground and take it to a lab. */
  | { type: 'collect'; drop: number; to: number; phase: 'pickup' | 'deliver' }
  /** Nobody ordered it: the studied robot walks toward the burrow that had it, and stands there until `until`. */
  | { type: 'stray'; x: number; y: number; until: number; there: boolean };

export interface Robot {
  id: number;
  /** Upgrades fitted, in order (at most MAX_TOOLS). */
  tools: Tool[];
  /** Upgrade ordered and not yet fitted. */
  fitPending: Tool | null;
  x: number;
  y: number;
  hp: number;
  armed: boolean;
  armPending: boolean;
  task: Task | null;
  /** Battery empty: the robot stands still until another robot brings a charge. */
  dead: boolean;
  /** Out of action (integrity 0): the tick at which it is lost unless recovered. 0 = on its feet. */
  down: number;
  /** At a charger and drawing power this tick. */
  charging: boolean;
  firing: number;
  /** Burrow being fired at (attack order), 0 = none. */
  firingNest: number;
  /** Did something (moved, worked) this tick: draws active power. */
  active: boolean;
  /** Wrapped in filaments: it was taken, and nobody has cut it free yet. */
  held: boolean;
  /** Fought against the colony: once mended, it is ours again. */
  reclaim: boolean;
}

/** Frost on the ground, or a rust-dark patch: a sign of ice or iron that may mean nothing. */
export type Sign = 'frost' | 'rust';

export interface Prospect {
  id: number;
  sign: Sign;
  tx: number;
  ty: number;
  /** On explored ground. */
  seen: boolean;
  /** Where its core is: still in the ground, with a robot (`by`), with the rover, on the bench, or analysed. */
  status: 'new' | 'robot' | 'rover' | 'bench' | 'done';
  by: number;
  /** Ticks of drilling, then of analysis. */
  work: number;
  /** The player asked for this one first. */
  first: boolean;
  /** Index of the deposit under it, -1 for none. The client must not show it before the analysis is done. */
  deposit: number;
}

/** The robots in charge of building. */
export interface Auto {
  on: boolean;
  focus: Focus;
  /** What they want next, for the player to see. */
  next: Intent | null;
  vetoes: { kind: BuildingKind; until: number }[];
  /** Turning points already passed (see planColony). */
  stage: number;
}

/** Something in the ground that should not be there. */
export interface Anomaly {
  id: number;
  kind: AnomalyKind;
  tx: number;
  ty: number;
  seen: boolean;
  /** Ticks of study so far; done at STUDY_TICKS. */
  work: number;
  done: boolean;
}

/** A robot that stopped answering. Where it was taken is the end of the trail; the colony only knows the start. */
export interface Missing {
  robot: Robot;
  since: number;
  trail: { x: number; y: number }[];
}

/**
 * 'raid': sent by a burrow at threat level `lvl` (2â€“4). 'observer': watches
 * from the territory edge and goes home; never attacks and is never shot at.
 * 'assault': the crew-arrival waves.
 */
export type AlienRole = 'raid' | 'observer' | 'assault' | 'defender';

export interface Alien {
  id: number;
  /** Creature kind (ALIEN_KIND_SPECS): speed, reach, armour, what it hunts. */
  kind: AlienKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  dmg: number;
  arrival: boolean;
  target: { k: 'b' | 'r'; id: number } | null;
  role: AlienRole;
  /** Burrow it came from (nest id). */
  nest: number;
  /** Threat level of the burrow when it was sent (raids). */
  lvl: number;
  /** Observer: ticks left to watch once at its post. -1 = went home (removed, not a kill). */
  timer: number;
  /** Observer: destination (its post, then home), centi-tiles. */
  wx: number;
  wy: number;
  /** Observer: seen by the colony (stood on an explored tile). */
  seen: boolean;
  /** A turned robot: the robot itself, given back where it falls. */
  robot?: Robot | null;
  /** What hit it last: a turret or an armed robot. Its burrow learns from it. */
  by?: 'turrets' | 'arms';
  /** Hundredths of hp of damage carried over between hits (see damageTo). */
  chip?: number;
}

/** An alien burrow. Hostility is 0..HOSTILITY_MAX; see updateHostility. */
export interface Nest {
  id: number;
  tx: number;
  ty: number;
  hp: number;
  hostility: number;
  discovered: boolean;
  /** Tick of the next raid (0 = none scheduled). */
  nextRaid: number;
  /** Tick of the next observer. */
  nextObserver: number;
  /** Hostility added by mining and kills since the last hostility update (blocks decay). */
  pressure: number;
  /** Tick the burrow was last hit by the colony (0 = never). */
  lastHit: number;
  /** Earliest tick of its next group of defenders. */
  nextDefence: number;
  /** Damage taken not yet turned into hostility (see NEST_HIT_STEP). */
  hitDamage: number;
  /** Tick of its next tunnel (0 = none planned). */
  nextTunnel: number;
  /** Before the crew lands: tick of its next interference with the colony's machines (0 = none planned). */
  nextMeddle: number;
}

/** The end of an alien tunnel. It opens at tick `opens`; before that only the tremors give it away. */
export interface Mouth {
  id: number;
  /** The burrow it was dug from. */
  nest: number;
  tx: number;
  ty: number;
  opens: number;
  /** Stone already in it, kg. */
  filled: number;
}

/** A specimen lying where an alien fell; its ledger account is dropAcc(drop). */
export interface Drop {
  id: number;
  x: number;
  y: number;
}

/** The rover that scouts the landing site, and the colony's scout car afterwards. Centi-tiles. */
export interface Rover {
  x: number;
  y: number;
  /** Ticks parked with nothing to do. */
  idle: number;
  /** Where it is heading, or null when parked. */
  to: { x: number; y: number } | null;
}

/** What the survey says about a landing site: null distances are unknown. */
export interface SiteReport {
  /** Why a ship cannot land there, or null if it can. */
  why: string | null;
  /** Distances in tiles to the nearest known mountain, ice, mineral deposit and burrow. */
  mountain: number | null;
  ice: number | null;
  minerals: number | null;
  nest: number | null;
}

/** What robots dig: water ice, stone (loose regolith) or iron ore. */
export type Dug = 'ice' | 'regolith' | 'ore';
/** What an inspection found: fit to land, or what is wrong with the place. */
export type SiteVerdict = 'good' | 'uneven' | 'burrow' | 'far';

/** A landing site recommended from orbit. From up there it looks fine; the rover finds out. */
export interface Candidate {
  name: string;
  /** The ship's top-left tile. */
  tx: number;
  ty: number;
  /** Null until the rover has been there. */
  verdict: SiteVerdict | null;
}

export type MinerMode = 'auto' | Dug;

export interface State {
  seed: number;
  tick: number;
  rng: number;
  nextId: number;
  buildings: Building[];
  robots: Robot[];
  aliens: Alien[];
  ledger: Record<string, number>;
  priorities: Record<JobCategory, number>;
  minerMode: MinerMode;
  crewLanded: boolean;
  /** Act 0: the rover looks for a landing site. Act 1: build the colony and survive the crew assault. Act 2: arrival and growth (second ship). Act 3: what lies under Mars. */
  act: 0 | 1 | 2 | 3;
  /** The lander's top-left tile (the map's centre until a site is chosen). */
  site: { tx: number; ty: number };
  /** Null in a match played without the prologue. */
  rover: Rover | null;
  /** Ticks until touchdown, 0 when no ship is coming down. */
  descent: number;
  mountainFound: boolean;
  /** Prologue: the sites Mission Control wants inspected. */
  candidates: Candidate[];
  /** Tick Act 2 began (0 while in Act 1). */
  act2Tick: number;
  act3Tick: number;
  /** What lies under Mars, and what the colony does about it (Act 3). */
  truth: Truth;
  /** The colonists (counted, not simulated one by one); health is a percentage shared by all. */
  crew: { colonists: number; health: number; deaths: number };
  /** What the four groups of the colony think, ask for and are doing (Act 2). */
  people: People;
  /** The second ship has landed (Act 2). */
  ship2Landed: boolean;
  outcome: 'won' | 'lost' | null;
  outcomeReason: string;
  /** Which of the four endings it was; null while playing, or when the mission failed before people landed. */
  ending: Ending | null;
  waveIndex: number;
  stats: {
    waterMade: number;
    o2Made: number;
    partsPrinted: number;
    /** Stone and iron ore dug, and metal smelted, kg. */
    stoneMined: number;
    oreMined: number;
    metalMade: number;
    /** Robot upgrades fitted. */
    toolsFitted: number;
    aliensKilled: number;
    robotsBuilt: number;
    repairs: number;
    bermsBuilt: number;
    /** Ice and minerals brought up by outposts, kg. */
    outpostKg: number;
    robotsRecovered: number;
    tunnelsOpened: number;
    tunnelsFilled: number;
    observersSeen: number;
    anomaliesStudied: number;
    coresTaken: number;
    coresAnalysed: number;
    meddled: number;
    robotsTaken: number;
    robotsFreed: number;
    strays: number;
    robotsTurned: number;
    robotsReclaimed: number;
    raids: number;
    /** Times the burrows changed how they attack, and factories a turned robot switched off. */
    adapted: number;
    /** Projects of the colony's groups: agreed to, and gone wrong or not kept. */
    projects: number;
    projectsFailed: number;
    sabotaged: number;
    /** Specimens analysed by labs. */
    specimens: number;
    nestsDestroyed: number;
    /** Act 2 production, kg (modules: count). */
    co2Captured: number;
    ch4Made: number;
    foodMade: number;
    modulesMade: number;
  };
  /** Fog of war: 1 = explored, one entry per tile (ty * MAP_W + tx). */
  explored: number[];
  nests: Nest[];
  anomalies: Anomaly[];
  /** The robot that disappeared, until it is found. */
  missing: Missing | null;
  /** The robot that was found and mended, while it still strays: robot id, next tick, times left. */
  stray: { robot: number; next: number; left: number } | null;
  /** Robots taken by a burrow after the crew landed, and the tick each comes back turned. */
  taken: { robot: Robot; nest: number; back: number }[];
  /** Stones stacked by a straying robot, centi-tiles. */
  cairns: { x: number; y: number }[];
  /** What the burrows have learned of the colony (LEARN_*): the evidence, the habit they answer, and the tick they start to. */
  learned: { seen: Record<Habit, number>; habit: Habit | null; from: number };
  /** Alien tunnel mouths, open or being dug. */
  mouths: Mouth[];
  /** Colony threat level 1â€“4 (max over the burrows), as last announced. */
  threat: number;
  /** Hostility never falls below this (set when the crew lands). */
  hostilityFloor: number;
  /** Indices into world.iceClusters of the deposits found so far. */
  iceFound: number[];
  /** The same for world.veins. */
  oreFound: number[];
  prospects: Prospect[];
  auto: Auto;
  /** Specimens on the ground. */
  drops: Drop[];
  /** Research points not yet spent, and the upgrades researched (in order). */
  research: { points: number; done: Upgrade[] };
  objectivesDone: string[];
  /** State hash at the end of each sol. */
  hashes: string[];
}

export type Order =
  | { type: 'place'; kind: BuildingKind; tx: number; ty: number }
  | { type: 'cancel'; id: number }
  | { type: 'toggle'; id: number }
  | { type: 'priority'; category: JobCategory; value: number }
  | { type: 'minerMode'; mode: MinerMode }
  | { type: 'arm'; robotId: number }
  | { type: 'queueRobot'; id: number }
  /** Buys an upgrade for a robot: it walks to the lander to have it fitted. */
  | { type: 'fit'; robotId: number; tool: Tool }
  /** Sends the rover to a tile. */
  | { type: 'rover'; tx: number; ty: number }
  /** Prologue: calls the cargo ship down, its top-left tile at (tx, ty). */
  | { type: 'land'; tx: number; ty: number }
  /** Drill this prospect before any other. */
  | { type: 'sample'; id: number }
  /** Puts the robots in charge of building, or takes it back. */
  | { type: 'auto'; on: boolean }
  /** Answers the proposal that is open (Act 2). */
  | { type: 'answer'; project: Project; yes: boolean }
  /** Chooses, once, what to do about what lies under Mars (Act 3). */
  | { type: 'path'; path: Path }
  /** What the robots should favour. */
  | { type: 'focus'; focus: Focus }
  /** An armed robot walks to a discovered burrow and fires at it until it collapses. */
  | { type: 'attack'; robotId: number; nestId: number }
  /** Cancels a robot's current job (an attack included) and sends it back to the lander. */
  | { type: 'recall'; robotId: number }
  /** Spends research points on an upgrade (needs a built lab). */
  | { type: 'research'; upgrade: Upgrade };

export interface LoggedOrder {
  tick: number;
  order: Order;
}

export interface GameEvent {
  tick: number;
  kind: 'info' | 'good' | 'warn' | 'bad';
  text: string;
}

export interface PowerReport {
  generatedJ: number;
  demandJ: number;
  servedJ: number;
  curtailedJ: number;
  storedJ: number;
  capacityJ: number;
  shortfall: boolean;
}

/** Local Mars time of day, 0â€“999. The game starts mid-morning. */
export function timeOfDay(tick: number): number {
  return (((tick + 300) % TICKS_PER_SOL) + TICKS_PER_SOL) % TICKS_PER_SOL; // ticks are negative in the prologue
}

/** Sunlight factor 0â€“1000: a parabola over daylight hours (250â€“750). */
export function sunFactor(tick: number): number {
  const s = timeOfDay(tick);
  if (s < 250 || s >= 750) return 0;
  const u = s - 250;
  return Math.floor((4 * u * (500 - u) * 1000) / 250_000);
}

export function dustFactor(tick: number): number {
  return tick >= DUST_START && tick < DUST_END ? DUST_FACTOR : 1000;
}

export function inDustStorm(tick: number): boolean {
  return tick >= DUST_START && tick < DUST_END;
}

export function bAcc(b: { id: number }): string {
  return 'b' + b.id;
}
export function rAcc(r: { id: number }): string {
  return 'r' + r.id;
}
export function dropAcc(d: { id: number }): string {
  return 'd' + d.id;
}

export function buildingCenter(b: Building): { x: number; y: number } {
  if (b.kind === 'lander') return { x: (b.tx + 1) * TILE, y: (b.ty + 1) * TILE };
  return { x: b.tx * TILE + TILE / 2, y: b.ty * TILE + TILE / 2 };
}

function moveToward(e: { x: number; y: number }, tx: number, ty: number, speed: number): boolean {
  const dx = tx - e.x;
  const dy = ty - e.y;
  const d2 = dx * dx + dy * dy;
  if (d2 <= speed * speed) {
    e.x = tx;
    e.y = ty;
    return true;
  }
  const d = Math.floor(Math.sqrt(d2));
  e.x += Math.trunc((dx * speed) / d);
  e.y += Math.trunc((dy * speed) / d);
  return false;
}

function dist2(ax: number, ay: number, bx: number, by: number): number {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

/** Threat level 1â€“4 for a hostility value. */
export function levelOf(h: number): number {
  let l = 1;
  for (const t of THREAT_LEVELS) if (h >= t) l++;
  return l;
}

export function threatName(level: number): string {
  return THREAT_NAMES[Math.max(1, Math.min(4, level)) - 1];
}

/** Eight-point compass direction of (x, y) seen from `from` (default the map's centre), centi-tiles. See Game.dir for the lander's. */
export function compassDir(x: number, y: number, from: { x: number; y: number } = { x: LANDER_CX * TILE, y: LANDER_CY * TILE }): string {
  const dx = x - from.x;
  const dy = y - from.y;
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ax > 2 * ay) return dx > 0 ? 'east' : 'west';
  if (ay > 2 * ax) return dy > 0 ? 'south' : 'north';
  return (dy > 0 ? 'south' : 'north') + (dx > 0 ? '-east' : '-west');
}

export function nestCenter(n: { tx: number; ty: number }): { x: number; y: number } {
  return { x: n.tx * TILE + TILE / 2, y: n.ty * TILE + TILE / 2 };
}

/** Whole-tile distance between two tiles, floored. */
export function tileDist(ax: number, ay: number, bx: number, by: number): number {
  return Math.floor(Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by)));
}

/**
 * Job categories each upgrade makes a robot prefer (+20 score) and do at
 * double speed. Construction robots double as surveyors: they scout whenever
 * no site needs them, so exploration happens without micromanagement
 * (scouting has no speed bonus).
 */
const SPECIALTY: Record<Tool, JobCategory[]> = {
  construction: ['build', 'repair', 'scout'],
  mining: ['mine'],
  cargo: ['haul'],
  servos: ['scout'],
};
/** True when one of the robot's upgrades is for this job. */
export function skilled(r: Robot, c: JobCategory): boolean {
  return r.tools.some((t) => SPECIALTY[t].includes(c));
}
/** Walking speed, centi-tiles per tick. */
export function robotSpeed(r: Robot): number {
  return r.tools.includes('servos') ? SERVO_SPEED : ROBOT_SPEED;
}

/**
 * Version of the simulation rules. Bump it whenever a change can alter the
 * outcome of an existing order log (balance, rules, RNG use); saves record it.
 */
export const GAME_VERSION = '0.17.0';

export class Game {
  state: State;
  world: World;
  ledger: Ledger;
  rng: Rng;
  log: GameEvent[] = [];
  orderLog: LoggedOrder[] = [];
  power: PowerReport = { generatedJ: 0, demandJ: 0, servedJ: 0, curtailedJ: 0, storedJ: 0, capacityJ: 0, shortfall: false };
  private pending: Order[] = [];
  /** Derived from the map (not state). */
  private paths: Paths;
  /** The same for creatures, which berms stop; rebuilt when the berms change (derived from the buildings). */
  private alienPaths: Paths;
  private bermKey = '';
  /** Derived from state.explored (not state): unexplored tiles next to explored ones, rebuilt after each reveal. */
  private frontierCache: number[] | null = null;
  /** Derived from state.explored: exploredPct results by radius, cleared after each reveal. */
  private pctCache = new Map<number, number>();

  /**
   * With `prologue` the match starts in Act 0, with a rover looking for the landing site; without
   * it the ship is already down at the map's centre.
   */
  constructor(seed: number, opts: { prologue?: boolean } = {}) {
    this.world = generateWorld(seed);
    this.paths = new Paths(this.world.ground);
    this.alienPaths = this.paths;
    this.rng = new Rng(seed);
    this.ledger = new Ledger();
    this.state = {
      seed,
      tick: opts.prologue ? -PROLOGUE_TICKS : 0,
      rng: this.rng.state,
      nextId: 1,
      buildings: [],
      robots: [],
      aliens: [],
      ledger: this.ledger.balances,
      priorities: { build: 3, repair: 4, mine: 3, haul: 3, scout: 2 },
      minerMode: 'auto',
      crewLanded: false,
      act: opts.prologue ? 0 : 1,
      site: { tx: LANDER_TX, ty: LANDER_TY },
      rover: null,
      descent: 0,
      mountainFound: false,
      candidates: [],
      act2Tick: 0,
      act3Tick: 0,
      truth: newTruth(),
      crew: { colonists: 0, health: 100, deaths: 0 },
      people: newPeople(),
      ship2Landed: false,
      outcome: null,
      outcomeReason: '',
      ending: null,
      waveIndex: 0,
      stats: { waterMade: 0, o2Made: 0, partsPrinted: 0, stoneMined: 0, oreMined: 0, metalMade: 0, toolsFitted: 0, aliensKilled: 0, robotsBuilt: 0, repairs: 0, bermsBuilt: 0, outpostKg: 0, robotsRecovered: 0, tunnelsOpened: 0, tunnelsFilled: 0, observersSeen: 0, anomaliesStudied: 0, coresTaken: 0, coresAnalysed: 0, meddled: 0, robotsTaken: 0, robotsFreed: 0, strays: 0, robotsTurned: 0, robotsReclaimed: 0, raids: 0, adapted: 0, projects: 0, projectsFailed: 0, sabotaged: 0, specimens: 0, nestsDestroyed: 0, co2Captured: 0, ch4Made: 0, foodMade: 0, modulesMade: 0 },
      objectivesDone: [],
      hashes: [],
      explored: new Array<number>(MAP_W * MAP_H).fill(0),
      nests: [],
      anomalies: [],
      missing: null,
      stray: null,
      taken: [],
      cairns: [],
      learned: { seen: { turrets: 0, arms: 0, mining: 0, power: 0 }, habit: null, from: 0 },
      mouths: [],
      threat: 1,
      hostilityFloor: 0,
      iceFound: [],
      oreFound: [],
      prospects: [],
      auto: { on: false, focus: 'balanced', next: null, vetoes: [], stage: 0 },
      drops: [],
      research: { points: 0, done: [] },
    };
    this.mapDeposits();
    this.setupProspects();
    if (opts.prologue) this.setupRover();
    else {
      this.unpackLander();
      this.setupNests();
      this.setupAnomalies();
      this.reveal(this.cx * TILE, this.cy * TILE, REVEAL_LANDER);
    }
    // Setup drew from the generator; store its state so step() does not rewind it.
    this.state.rng = this.rng.state;
  }

  /** Centre of the lander's 2x2 footprint, in tiles. */
  get cx(): number {
    return this.state.site.tx + 1;
  }
  get cy(): number {
    return this.state.site.ty + 1;
  }
  /** True while the rover is still looking for a landing site. */
  inPrologue(): boolean {
    return this.state.act === 0;
  }
  /** Compass direction of a point (centi-tiles) from the lander, or from the rover before there is one. */
  dir(x: number, y: number): string {
    const r = this.state.rover;
    return compassDir(x, y, this.state.act === 0 && r ? r : { x: this.cx * TILE, y: this.cy * TILE });
  }

  /** One tick of walking toward a point, around the mountain if it is in the way. True on arrival. */
  private walk(e: { x: number; y: number }, tx: number, ty: number, speed: number): boolean {
    const h = this.paths.heading(e.x, e.y, tx, ty);
    const to = { x: e.x, y: e.y };
    const there = moveToward(to, h.x, h.y, speed) && h.x === tx && h.y === ty;
    // (Arriving is arriving, even at a spot on a slope.)
    const at = there ? to : this.paths.settle(e, to);
    e.x = at.x;
    e.y = at.y;
    return there;
  }

  /** Brings the creatures' routes up to date with the berms standing now. */
  private updateBerms(): void {
    const berms = this.state.buildings.filter((b) => b.kind === 'berm' && b.built);
    const key = berms.map((b) => b.ty * MAP_W + b.tx).join(',');
    if (key === this.bermKey) return;
    this.bermKey = key;
    if (!berms.length) {
      this.alienPaths = this.paths;
      return;
    }
    const walls = new Uint8Array(MAP_W * MAP_H);
    for (const b of berms) walls[b.ty * MAP_W + b.tx] = 1;
    this.alienPaths = new Paths(this.world.ground, walls);
  }

  /** A creature walks toward a point; a berm in its way has to be dug through first. */
  private alienWalk(a: Alien, tx: number, ty: number, speed: number): boolean {
    const h = this.alienPaths.heading(a.x, a.y, tx, ty);
    const to = { x: a.x, y: a.y };
    const there = moveToward(to, h.x, h.y, speed);
    const cx = Math.floor(to.x / TILE);
    const cy = Math.floor(to.y / TILE);
    if (this.alienPaths.wall(cx, cy) && (cx !== Math.floor(a.x / TILE) || cy !== Math.floor(a.y / TILE))) {
      const b = this.occupied(cx, cy);
      if (b && b.hp > 0) {
        b.hp -= Math.max(1, Math.floor((a.dmg * ALIEN_KIND_SPECS[a.kind].bldPct) / 100));
        return false;
      }
    }
    const done = there && h.x === tx && h.y === ty;
    const at = done ? to : this.paths.settle(a, to);
    a.x = at.x;
    a.y = at.y;
    return done;
  }

  /** True when a berm stands on or right next to the tile a robot is on. */
  inCover(r: { x: number; y: number }): boolean {
    const tx = Math.floor(r.x / TILE);
    const ty = Math.floor(r.y / TILE);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (this.alienPaths.wall(tx + dx, ty + dy)) return true;
    return false;
  }

  // ---------- setup ----------

  /** Touchdown: the lander at the chosen site, with its kit and four identical robots. */
  private unpackLander(): void {
    const lander = this.addBuilding('lander', this.state.site.tx, this.state.site.ty);
    lander.built = true;
    this.ledger.post('parts', 'earth', bAcc(lander), KIT_PARTS);
    this.ledger.post('J', 'earth', bAcc(lander), KIT_LANDER_J);
    const c = buildingCenter(lander);
    for (let i = 0; i < KIT_ROBOTS; i++) {
      const r = this.addRobot(c.x - 150 + i * 100, c.y + 150);
      this.ledger.post('J', 'earth', rAcc(r), Math.floor((ROBOT_BATTERY * KIT_ROBOT_CHARGE) / 100));
    }
    this.event('info', `Cargo lander down. ${KIT_ROBOTS} humanoid robots unpacked, all alike: buy upgrades to make them good at a job.`);
  }

  private setupNests(): void {
    for (const n of this.world.nests) {
      this.state.nests.push({
        id: this.state.nextId++,
        tx: n.tx,
        ty: n.ty,
        hp: NEST_HP,
        hostility: 0,
        discovered: false,
        nextRaid: 0,
        nextObserver: Math.floor(OBSERVER_EVERY / 2) + this.rng.int(OBSERVER_JITTER),
        pressure: 0,
        lastHit: 0,
        nextDefence: 0,
        hitDamage: 0,
        nextTunnel: 0,
        nextMeddle: 0,
      });
    }
  }

  /** Which deposit each tile belongs to, or -1. */
  private iceOf = new Int8Array(MAP_W * MAP_H).fill(-1);
  private veinOf = new Int8Array(MAP_W * MAP_H).fill(-1);
  private mapDeposits(): void {
    this.world.iceClusters.forEach((c, k) => { for (const i of c.tiles) if (this.iceOf[i] < 0) this.iceOf[i] = k; });
    for (const t of this.world.mineralTiles) {
      let bd = Infinity;
      this.world.veins.forEach((v, k) => {
        const d = (v.tx - t.tx) * (v.tx - t.tx) + (v.ty - t.ty) * (v.ty - t.ty);
        if (d < bd) { bd = d; this.veinOf[t.ty * MAP_W + t.tx] = k; }
      });
    }
  }
  /** Ice the colony has proved with a core. What merely looks like it is a prospect. */
  iceKnown(tx: number, ty: number): boolean {
    const k = this.iceOf[ty * MAP_W + tx];
    return k >= 0 && this.state.iceFound.includes(k);
  }
  oreKnown(tx: number, ty: number): boolean {
    const k = this.veinOf[ty * MAP_W + tx];
    return k >= 0 && this.state.oreFound.includes(k);
  }

  /** One sign on every deposit, and some with nothing under them. Its own random stream, shuffled so ids give nothing away. */
  private setupProspects(): void {
    const s = this.state;
    const rng = new Rng(s.seed ^ 0x71c3b5);
    const list: { sign: Sign; tx: number; ty: number; deposit: number }[] = [];
    this.world.iceClusters.forEach((c, deposit) => {
      const own = c.tiles.filter((i) => this.iceOf[i] === deposit && this.world.ground[i] !== MOUNTAIN);
      if (!own.length) return;
      const i = own[rng.int(own.length)];
      list.push({ sign: 'frost', tx: i % MAP_W, ty: Math.floor(i / MAP_W), deposit });
    });
    this.world.veins.forEach((_, deposit) => {
      const own = this.world.mineralTiles.filter((t) => this.veinOf[t.ty * MAP_W + t.tx] === deposit);
      if (own.length) list.push({ sign: 'rust', ...own[rng.int(own.length)], deposit });
    });
    for (const sign of ['frost', 'rust'] as const) {
      for (let n = 0, guard = 0; n < DECOYS && guard < 400; guard++) {
        const tx = rng.int(MAP_W);
        const ty = rng.int(MAP_H);
        const i = ty * MAP_W + tx;
        const d = tileDist(tx, ty, LANDER_CX, LANDER_CY);
        if (d < DECOY_MIN || d > DECOY_MAX || this.world.ground[i] === MOUNTAIN || this.iceOf[i] >= 0 || this.veinOf[i] >= 0) continue;
        if (list.some((p) => tileDist(p.tx, p.ty, tx, ty) < SIGN_SPACING) || this.world.nests.some((q) => tileDist(q.tx, q.ty, tx, ty) < SIGN_SPACING)) continue;
        list.push({ sign, tx, ty, deposit: -1 });
        n++;
      }
    }
    for (let i = list.length - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      [list[i], list[j]] = [list[j], list[i]];
    }
    s.prospects = list.map((p, i) => ({ id: i + 1, ...p, seen: false, status: 'new', by: 0, work: 0, first: false }));
  }

  /** Cores in the rover's hands, the bench in the lander, and cores lost on the way. */
  private prospecting(): void {
    const s = this.state;
    const L = this.ledger;
    const v = s.rover;
    const l = this.lander();
    if (v) {
      const aboard = s.prospects.filter((p) => p.status === 'rover');
      if (l && aboard.length && dist2(v.x, v.y, this.cx * TILE, this.cy * TILE) <= ROVER_UNLOAD * ROVER_UNLOAD) {
        for (const p of aboard) { L.post('core', 'rover', bAcc(l), 1); p.status = 'bench'; p.work = 0; }
        this.event('info', `The rover handed over ${aboard.length} core${aboard.length > 1 ? 's' : ''} for analysis.`);
      } else if (aboard.length < ROVER_CORES) {
        const p = s.prospects.find((x) => x.seen && x.status === 'new' && dist2(v.x, v.y, x.tx * TILE + 50, x.ty * TILE + 50) <= CORE_REACH * CORE_REACH);
        if (p && this.drill(p)) {
          L.post('core', 'ground', 'rover', 1);
          p.status = 'rover';
          const where = `${p.sign === 'frost' ? 'the frost' : 'the dark patch'} to the ${this.dir(p.tx * TILE, p.ty * TILE)}`;
          this.event('info', `The rover has a core from ${where}. ${l ? 'Take it to the lander to be analysed.' : 'It can be analysed once the ship is down.'}`);
        }
      }
    }
    // Its carrier is gone for good: the place can be drilled again.
    for (const p of s.prospects) if (p.status === 'robot' && !this.robot(p.by) && s.missing?.robot.id !== p.by) { p.status = 'new'; p.work = 0; }
    const p = s.prospects.find((x) => x.status === 'bench');
    if (!p || !l) return;
    L.post('J', bAcc(l), 'used', Math.min(this.stock(l, 'J'), joulesPerTick(ASSAY_W)));
    p.work += s.buildings.some((b) => b.kind === 'lab' && b.built && b.enabled) ? 2 : 1;
    if (p.work < ASSAY_TICKS) return;
    L.post('core', bAcc(l), 'analysed', 1);
    p.status = 'done';
    s.stats.coresAnalysed++;
    const where = `to the ${this.dir(p.tx * TILE + 50, p.ty * TILE + 50)}, ${tileDist(p.tx, p.ty, this.cx, this.cy)} tiles from the lander`;
    if (p.deposit < 0) this.event('warn', `Core analysed: ${p.sign === 'frost' ? 'only frozen CO2, no water' : 'only dust, too poor in iron'}. Nothing to dig ${where}.`);
    else if (p.sign === 'frost') {
      s.iceFound.push(p.deposit);
      this.event('good', `Core analysed: water ice, ${where}.`);
    } else {
      s.oreFound.push(p.deposit);
      this.event('good', `Core analysed: rich iron ore, ${where}.`);
    }
  }
  /** One tick of drilling at `p`; true when the core is out. */
  private drill(p: Prospect): boolean {
    if (++p.work < CORE_TICKS) return false;
    p.work = 0;
    p.first = false;
    this.state.stats.coresTaken++;
    return true;
  }

  /** The next prospect for robot `r`: what the player asked for, then the kind the colony lacks, then the nearest. */
  private sampleJob(r: Robot, only?: 'first' | 'lacking'): Task | null {
    const s = this.state;
    const lacks = (p: Prospect) => (p.sign === 'frost' ? !s.iceFound.length : !s.oreFound.length);
    // Not in a burrow's territory, unless asked to or nothing else is left to try for what the colony lacks.
    const safe = (p: Prospect) => !this.territoryAt(p.tx, p.ty)?.inside;
    const stuck = (p: Prospect) => lacks(p) && !s.prospects.some((q) => q.sign === p.sign && q.seen && q.status !== 'done' && safe(q));
    const free = s.prospects.filter((p) => p.seen && p.status === 'new' && (p.first || safe(p) || stuck(p))
      && (only !== 'first' || p.first) && (only !== 'lacking' || lacks(p)) && !this.reservedBy((t) => t.type === 'sample' && t.prospect === p.id));
    const p = this.nearest(r, free.filter((x) => x.first), nestCenter) ?? this.nearest(r, free.filter(lacks), nestCenter) ?? this.nearest(r, free, nestCenter);
    return p ? { type: 'sample', prospect: p.id, phase: 'go' } : null;
  }

  /** While the robots are in charge: apply what they decide, and give an idle rover something to do. */
  private direct(): void {
    const s = this.state;
    const v = s.rover;
    if (v) {
      v.idle = v.to ? 0 : v.idle + 1;
      if (v.idle >= ROVER_IDLE) {
        v.idle = 0;
        const aboard = s.prospects.filter((p) => p.status === 'rover').length;
        const open = s.prospects.filter((x) => x.seen && x.status === 'new' && !this.territoryAt(x.tx, x.ty)?.inside && !this.reservedBy((t) => t.type === 'sample' && t.prospect === x.id));
        const p = open.length ? open.reduce((a, b) => (dist2(v.x, v.y, b.tx * TILE, b.ty * TILE) < dist2(v.x, v.y, a.tx * TILE, a.ty * TILE) ? b : a)) : undefined;
        if (aboard && (aboard >= ROVER_CORES || !p || !s.iceFound.length || !s.oreFound.length)) v.to = { x: this.cx * TILE, y: this.cy * TILE + 200 };
        else if (p) v.to = nestCenter(p);
        else if (!s.iceFound.length || !s.oreFound.length) {
          // No signs left to try: look further out, at the nearest ground nobody has seen.
          let bd = Infinity;
          for (let ty = 1; ty < MAP_H - 1; ty++) {
            for (let tx = 1; tx < MAP_W - 1; tx++) {
              if (s.explored[ty * MAP_W + tx] || this.world.ground[ty * MAP_W + tx] === MOUNTAIN) continue;
              const d = dist2(v.x, v.y, tx * TILE + 50, ty * TILE + 50);
              if (d < bd) { bd = d; v.to = { x: tx * TILE + 50, y: ty * TILE + 50 }; }
            }
          }
        }
      }
    }
    if (s.tick % PLAN_EVERY !== 0) return;
    s.auto.vetoes = s.auto.vetoes.filter((x) => x.until > s.tick);
    const plan = planColony(this);
    s.auto.next = plan.next;
    for (const { order, why } of plan.orders) {
      this.applyOrder(order);
      if (order.type === 'priority') s.auto.stage = s.act >= 2 ? 3 : s.auto.stage + 1;
      if (order.type !== 'place') continue;
      const b = this.occupied(order.tx, order.ty);
      if (!b) continue;
      b.why = why ?? '';
      this.event('info', `The robots are building: ${BUILDINGS[b.kind].name.toLowerCase()}. ${b.why}.`);
    }
  }

  /** Places the anomalies once the landing site is known, from a random stream of their own. */
  private setupAnomalies(): void {
    const s = this.state;
    const rng = new Rng(s.seed ^ 0x3a9d17);
    const near = this.primaryNest();
    for (const a of ANOMALIES) {
      const c = a.from === 'burrow' && near ? near : { tx: this.cx, ty: this.cy };
      const free: { tx: number; ty: number }[] = [];
      for (let ty = 1; ty < MAP_H - 1; ty++) {
        for (let tx = 1; tx < MAP_W - 1; tx++) {
          const i = ty * MAP_W + tx;
          const d = tileDist(tx, ty, c.tx, c.ty);
          if (d < a.min || d > a.max || this.world.ground[i] !== FLAT || this.isIce(tx, ty) || this.world.minerals[i]) continue;
          if (tileDist(tx, ty, this.cx, this.cy) < ANOMALY_SPACING || s.anomalies.some((o) => tileDist(o.tx, o.ty, tx, ty) < ANOMALY_SPACING)) continue;
          if (s.nests.some((n) => tileDist(n.tx, n.ty, tx, ty) < HELD_DIST)) continue;
          free.push({ tx, ty });
        }
      }
      if (!free.length) continue;
      const at = free[rng.int(free.length)];
      s.anomalies.push({ id: s.nextId++, kind: a.kind, tx: at.tx, ty: at.ty, seen: false, work: 0, done: false });
    }
  }

  private setupRover(): void {
    const s = this.state;
    s.rover = { x: LANDER_CX * TILE, y: LANDER_CY * TILE, to: null, idle: 0 };
    this.setupNests();
    this.reveal(s.rover.x, s.rover.y, REVEAL_ROVER + 1);
    s.candidates = this.pickCandidates();
    this.event('info', `Rover down on Mars. The cargo ship follows within ${PROLOGUE_TICKS / TICKS_PER_SOL} sols: find it flat ground near a mountain.`);
  }

  /** The truth about a landing site, whatever the colony has seen of it. Only for setting up and inspecting sites. */
  private siteTruth(tx: number, ty: number): { verdict: SiteVerdict; score: number } {
    const cx = tx + 1;
    const cy = ty + 1;
    const near = (tiles: { tx: number; ty: number }[]) => this.nearestKnown(tiles, cx, cy, true) ?? MAP_W;
    const nest = near(this.state.nests);
    const mountain = near(this.world.mountainTiles);
    const score = near(this.world.iceTiles) * 3 + mountain + near(this.world.mineralTiles) + Math.max(0, 16 - nest) * 3;
    let verdict: SiteVerdict = 'good';
    for (let y = ty - 1; y <= ty + 2; y++) {
      for (let x = tx - 1; x <= tx + 2; x++) if (this.world.ground[y * MAP_W + x] !== FLAT) verdict = 'uneven';
    }
    if (verdict === 'good' && nest < SITE_NEST_DIST) verdict = 'burrow';
    if (verdict === 'good' && mountain > SITE_MOUNTAIN_DIST) verdict = 'far';
    return { verdict, score };
  }

  /**
   * Two good sites near the mountain and one that only looks good from orbit,
   * in a random order (its own random stream, so nothing else depends on it).
   */
  private pickCandidates(): Candidate[] {
    const good: { tx: number; ty: number; score: number }[] = [];
    const bad: { tx: number; ty: number }[] = [];
    for (let ty = 2; ty < MAP_H - 3; ty++) {
      for (let tx = 2; tx < MAP_W - 3; tx++) {
        const t = this.siteTruth(tx, ty);
        if (t.verdict === 'good') good.push({ tx, ty, score: t.score });
        else if (t.verdict !== 'far' && this.world.ground[ty * MAP_W + tx] !== MOUNTAIN && (this.nearestKnown(this.world.mountainTiles, tx + 1, ty + 1, true) ?? MAP_W) <= SITE_MOUNTAIN_DIST) bad.push({ tx, ty });
      }
    }
    good.sort((a, b) => a.score - b.score || a.ty - b.ty || a.tx - b.tx);
    const rng = new Rng(this.state.seed ^ 0x51a7e5);
    const picked: { tx: number; ty: number }[] = [];
    const apart = (p: { tx: number; ty: number }) => picked.every((q) => tileDist(p.tx, p.ty, q.tx, q.ty) >= SITE_SPREAD);
    for (const p of good) if (picked.length < 2 && apart(p)) picked.push(p);
    const traps = bad.filter(apart);
    if (traps.length) picked.push(traps[rng.int(traps.length)]);
    for (let i = picked.length - 1; i > 0; i--) {
      const j = rng.int(i + 1);
      [picked[i], picked[j]] = [picked[j], picked[i]];
    }
    return picked.map((p, i) => ({ name: SITE_NAMES[i], tx: p.tx, ty: p.ty, verdict: null }));
  }

  /** The rover looks over the recommended sites it has come close to. */
  private inspectSites(): void {
    const s = this.state;
    const v = s.rover!;
    for (const c of s.candidates) {
      if (c.verdict || s.act !== 0 || dist2(v.x, v.y, (c.tx + 1) * TILE, (c.ty + 1) * TILE) > SITE_INSPECT_DIST * TILE * (SITE_INSPECT_DIST * TILE)) continue;
      c.verdict = this.siteTruth(c.tx, c.ty).verdict;
      // The inspection maps the surroundings too, as far as the mountain it has to be near.
      if (this.reveal((c.tx + 1) * TILE, (c.ty + 1) * TILE, SITE_MOUNTAIN_DIST + 1) > 0) this.checkDiscoveries();
      if (c.verdict === 'burrow') for (const n of s.nests) if (tileDist(n.tx, n.ty, c.tx + 1, c.ty + 1) < SITE_NEST_DIST + 1) n.discovered = true;
      const what = { good: 'flat, firm and near the mountain. The ship can land here', uneven: 'the ground is too uneven for the ship', burrow: 'there is an alien burrow too close by', far: 'too far from the mountain' }[c.verdict];
      this.event(c.verdict === 'good' ? 'good' : 'warn', `Site ${c.name} inspected: ${what}.`);
    }
  }

  private addBuilding(kind: BuildingKind, tx: number, ty: number): Building {
    const b: Building = {
      id: this.state.nextId++,
      kind,
      tx,
      ty,
      hp: Math.floor(BUILDINGS[kind].hp / 4),
      built: false,
      progress: 0,
      partsDelivered: 0,
      enabled: true,
      powered: false,
      work: 0,
      firing: 0,
      queue: 0,
      jam: 0,
      why: '',
    };
    if (kind === 'lander') b.hp = BUILDINGS.lander.hp;
    this.state.buildings.push(b);
    return b;
  }

  private addRobot(x: number, y: number): Robot {
    const r: Robot = { id: this.state.nextId++, tools: [], fitPending: null, x, y, hp: ROBOT_HP, armed: false, armPending: false, task: null, dead: false, down: 0, charging: false, firing: 0, firingNest: 0, active: false, held: false, reclaim: false };
    this.state.robots.push(r);
    return r;
  }

  event(kind: GameEvent['kind'], text: string): void {
    this.log.push({ tick: this.state.tick, kind, text });
    if (this.log.length > 300) this.log.splice(0, this.log.length - 300);
  }

  // ---------- queries ----------

  building(id: number): Building | undefined {
    return this.state.buildings.find((b) => b.id === id);
  }
  robot(id: number): Robot | undefined {
    return this.state.robots.find((r) => r.id === id);
  }
  lander(): Building | undefined {
    return this.state.buildings.find((b) => b.kind === 'lander');
  }
  habitat(): Building | undefined {
    return this.state.buildings.find((b) => b.kind === 'habitat' && b.built);
  }
  battery(r: Robot): number {
    return this.ledger.get(rAcc(r), 'J');
  }
  batteryPct(r: Robot): number {
    return Math.floor((this.battery(r) * 100) / ROBOT_BATTERY);
  }
  stock(b: Building, m: Material): number {
    return this.ledger.get(bAcc(b), m);
  }
  carrying(r: Robot): { m: Material; q: number } | null {
    for (const m of MATERIALS) {
      if (m === 'J') continue;
      const q = this.cargo(r, m);
      if (q > 0) return { m, q };
    }
    return null;
  }
  /** What a robot carries of `m`: everything it holds, less the weapon module fitted to an armed robot. */
  cargo(r: Robot, m: Material): number {
    const q = this.ledger.get(rAcc(r), m);
    return m === 'module' && r.armed ? Math.max(0, q - 1) : q;
  }
  isIce(tx: number, ty: number): boolean {
    return this.world.ice[ty * MAP_W + tx] === 1;
  }
  occupied(tx: number, ty: number): Building | undefined {
    return this.state.buildings.find((b) =>
      b.kind === 'lander' ? tx >= b.tx && tx <= b.tx + 1 && ty >= b.ty && ty <= b.ty + 1 : b.tx === tx && b.ty === ty,
    );
  }
  isExplored(tx: number, ty: number): boolean {
    return tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H && this.state.explored[ty * MAP_W + tx] === 1;
  }
  /** Share (%) of the tiles within `radius` tiles of the lander that are explored. */
  exploredPct(radius: number): number {
    const hit = this.pctCache.get(radius);
    if (hit !== undefined) return hit;
    let all = 0;
    let seen = 0;
    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const dx = 2 * tx + 1 - 2 * this.cx;
        const dy = 2 * ty + 1 - 2 * this.cy;
        if (dx * dx + dy * dy > 4 * radius * radius || this.world.ground[ty * MAP_W + tx] === MOUNTAIN) continue;
        all++;
        if (this.state.explored[ty * MAP_W + tx]) seen++;
      }
    }
    const pct = all ? Math.floor((seen * 100) / all) : 100;
    this.pctCache.set(radius, pct);
    return pct;
  }
  nest(id: number): Nest | undefined {
    return this.state.nests.find((n) => n.id === id);
  }
  /** Colony threat level 1â€“4: the angriest burrow decides. */
  threatLevel(): number {
    return levelOf(this.maxHostility());
  }
  maxHostility(): number {
    let h = 0;
    for (const n of this.state.nests) if (n.hp > 0) h = Math.max(h, n.hostility);
    return h;
  }
  /** Burrows still standing. */
  liveNests(): Nest[] {
    return this.state.nests.filter((n) => n.hp > 0);
  }
  /** True while the burrow has been hit within NEST_ALERT_TICKS. */
  nestUnderAttack(n: Nest): boolean {
    return n.hp > 0 && n.lastHit > 0 && this.state.tick - n.lastHit < NEST_ALERT_TICKS;
  }
  hasUpgrade(u: Upgrade): boolean {
    return this.state.research.done.includes(u);
  }
  /** Why no robot can be armed now, or null if one can. */
  canArm(): string | null {
    if (this.refuses('military')) return 'The soldiers refuse to arm more robots.';
    const l = this.lander();
    return !l || this.stock(l, 'module') < 1 ? 'No weapon modules at the lander.' : null;
  }
  /** Why `u` cannot be researched now, or null if it can. */
  canResearch(u: Upgrade): string | null {
    const spec = UPGRADES[u];
    if (!spec) return 'Unknown upgrade';
    if (this.hasUpgrade(u)) return 'Already researched';
    if (spec.crew && !this.state.crewLanded) return 'Available once the crew lands';
    if (spec.requires && !this.hasUpgrade(spec.requires)) return `Needs ${UPGRADES[spec.requires].name} first`;
    if (!this.state.buildings.some((b) => b.kind === 'lab' && b.built)) return 'Needs a research lab';
    if (this.refuses('science')) return 'The scientists refuse';
    if (this.state.research.points < spec.cost) return `Needs ${spec.cost} research points`;
    return null;
  }
  /** How hard turrets hit, %: harder with people aiming them, or with soldiers who trust the player. */
  turretPct(): number {
    return 100 + (this.trusts('military') ? MILITARY_HIGH_PCT : 0) + (this.runs('gunners') ? GUNNERS_PCT : 0);
  }
  /** Damage per tick of one armed robot, after upgrades (before weak points). */
  armedDps(): number {
    const pct = this.hasUpgrade('weapons-2') ? WEAPONS_2_PCT : this.hasUpgrade('weapons-1') ? WEAPONS_1_PCT : 100;
    return Math.floor((ARMED_DPS * pct) / 100);
  }
  /** Firing reach of armed robots, centi-tiles. */
  armedRange(): number {
    return ARMED_RANGE + (this.hasUpgrade('weapons-2') ? WEAPONS_2_RANGE : 0);
  }
  /** Extra draw of a turret while firing, W. */
  turretFireW(): number {
    return this.hasUpgrade('turret-capacitor') ? Math.floor((TURRET_FIRE_W * CAPACITOR_PCT) / 100) : TURRET_FIRE_W;
  }
  /** Ticks of warning before a raid leaves its burrow. */
  raidWarning(): number {
    return RAID_WARNING + (this.hasUpgrade('tracking') ? TRACKING_WARNING : 0);
  }
  /** Damage an alien actually takes from a hit of `base` hp at `boost`%: weak points, else its armour. */
  damageTo(a: Alien, base: number, boost = 100): number {
    // Percent modifiers on small integer hits would round away (3 x 125% = 3), so the
    // hundredths left over from each hit are kept on the alien and paid out later.
    const pct = this.hasUpgrade('weak-points') ? WEAK_POINTS_PCT : ALIEN_KIND_SPECS[a.kind].armour;
    const total = Math.floor((base * boost * pct) / 100) + (a.chip ?? 0);
    a.chip = total % 100;
    return Math.floor(total / 100);
  }
  /**
   * The discovered burrow whose territory (or its margin of HOST_NEAR tiles)
   * contains tile (tx, ty), nearest first, or null. Undiscovered burrows are
   * not reported: the UI must not leak them.
   */
  territoryAt(tx: number, ty: number): { nest: Nest; inside: boolean } | null {
    let best: { nest: Nest; inside: boolean } | null = null;
    let bd = Infinity;
    for (const n of this.state.nests) {
      if (!n.discovered || n.hp <= 0) continue; // a ruin has no territory
      const d = tileDist(tx, ty, n.tx, n.ty);
      if (d <= NEST_TERRITORY + HOST_NEAR && d < bd) {
        bd = d;
        best = { nest: n, inside: d <= NEST_TERRITORY };
      }
    }
    return best;
  }
  /** Nearest discovered, standing burrow to the lander, or undefined. */
  nearestKnownNest(): Nest | undefined {
    let best: Nest | undefined;
    let bd = Infinity;
    for (const n of this.state.nests) {
      if (!n.discovered || n.hp <= 0) continue;
      const c = nestCenter(n);
      const d = dist2(c.x, c.y, this.cx * TILE, this.cy * TILE);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
  canPlace(kind: BuildingKind, tx: number, ty: number): string | null {
    if (this.state.anomalies.some((a) => a.seen && a.tx === tx && a.ty === ty)) return 'There is something in the ground here';
    if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) return 'Outside the map';
    if (this.state.truth.openings.some((o) => o.tx === tx && o.ty === ty)) return 'The ground is open here';
    if (this.state.truth.path === 'coexistence' && this.territoryAt(tx, ty)?.inside) return 'This is their ground: we agreed to leave it alone';
    if (this.state.act === 0) return 'Nothing can be built before the cargo ship lands';
    if (!this.isExplored(tx, ty)) return 'Unexplored ground: let robots scout it first';
    if (this.world.ground[ty * MAP_W + tx] === MOUNTAIN) return 'Too steep to build on';
    if (this.occupied(tx, ty)) return 'Tile already in use';
    if (this.state.nests.some((n) => Math.abs(n.tx - tx) <= 1 && Math.abs(n.ty - ty) <= 1)) return 'Too close to an alien burrow';
    if (this.state.mouths.some((m) => m.tx === tx && m.ty === ty)) return 'An alien tunnel comes up here';
    if (kind === 'lander') return 'Cannot build a lander';
    if (kind === 'berm' && this.state.buildings.filter((b) => b.kind === 'berm').length >= BERM_MAX) return `At most ${BERM_MAX} berm segments`;
    if ((BUILDINGS[kind].act ?? 1) > this.state.act) return 'Available in Act 2, once the crew assault is beaten';
    if (kind === 'outpost') return this.outpostWhy(tx, ty);
    return null;
  }
  /** Parts that dismantling a finished building gives back. */
  dismantleParts(b: Building): number {
    return b.built ? Math.floor((BUILDINGS[b.kind].parts * DISMANTLE_PCT) / 100) : 0;
  }
  /** What a site still needs of `m`, in units. */
  siteLacks(b: Building, m: 'parts' | 'regolith'): number {
    if (b.built) return 0;
    const spec = BUILDINGS[b.kind];
    return Math.max(0, (m === 'parts' ? spec.parts : (spec.stone ?? 0)) - this.stock(b, m));
  }
  /** Why an outpost cannot stand on tile (tx, ty), or null. */
  private outpostWhy(tx: number, ty: number): string | null {
    const all = this.state.buildings.filter((b) => b.kind === 'outpost');
    if (all.length >= OUTPOST_MAX) return `At most ${OUTPOST_MAX} outposts`;
    if (tileDist(tx, ty, this.cx, this.cy) < OUTPOST_MIN_DIST) return `Too close to the lander: at least ${OUTPOST_MIN_DIST} tiles`;
    if (all.some((b) => tileDist(tx, ty, b.tx, b.ty) < OUTPOST_SPACING)) return 'Too close to another outpost';
    if (!this.depositAt(tx, ty)) return 'Needs ice or iron ore right beside it, proved by a core';
    return null;
  }
  /** What an outpost on tile (tx, ty) digs: the commoner of ice and minerals on it and around it (ice on ties). */
  depositAt(tx: number, ty: number): 'ice' | 'ore' | null {
    let ice = 0;
    let ore = 0;
    for (let y = ty - 1; y <= ty + 1; y++) {
      for (let x = tx - 1; x <= tx + 1; x++) {
        if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
        if (this.iceKnown(x, y)) ice++;
        else if (this.oreKnown(x, y)) ore++;
      }
    }
    return ice + ore === 0 ? null : ice >= ore ? 'ice' : 'ore';
  }
  /** A built outpost with supplies left: the only kind that works. */
  supplied(b: Building): boolean {
    return b.kind === 'outpost' && b.built && b.enabled && this.stock(b, 'parts') > 0;
  }
  /** The way a robot walks between two buildings, as corner points in centi-tiles. */
  route(from: Building, to: Building): { x: number; y: number }[] {
    const a = buildingCenter(from);
    const b = buildingCenter(to);
    return this.paths.route(a.x, a.y, b.x, b.y);
  }
  /** True while hostile creatures are within RECOVER_DANGER tiles of a point. */
  private danger(x: number, y: number): boolean {
    const near = RECOVER_DANGER * TILE;
    return this.state.aliens.some((a) => a.role !== 'observer' && a.hp > 0 && dist2(a.x, a.y, x, y) < near * near);
  }
  /** Why `tool` cannot be bought for this robot now, or null if it can. */
  canFit(r: Robot, tool: Tool): string | null {
    const spec = TOOLS[tool];
    if (!spec) return 'Unknown upgrade';
    if (r.down) return 'This robot is out of action';
    if (r.tools.includes(tool)) return 'Already fitted';
    if (r.fitPending) return 'Another upgrade is on its way';
    if (r.tools.length >= MAX_TOOLS) return `No room: ${MAX_TOOLS} upgrades per robot`;
    const l = this.lander();
    if (!l || this.stock(l, 'parts') < spec.parts) return `Needs ${spec.parts} parts at the lander`;
    return null;
  }

  // ---------- landing site ----------

  /** Distance in tiles from (cx, cy) to the nearest of `tiles` (only explored ones unless `known`), or null. */
  private nearestKnown(tiles: { tx: number; ty: number }[], cx: number, cy: number, known = false): number | null {
    let bd = Infinity;
    for (const t of tiles) {
      if (!known && !this.isExplored(t.tx, t.ty)) continue;
      const dx = 2 * t.tx + 1 - 2 * cx;
      const dy = 2 * t.ty + 1 - 2 * cy;
      const d = dx * dx + dy * dy;
      if (d < bd) bd = d;
    }
    return bd === Infinity ? null : Math.floor(Math.floor(Math.sqrt(bd)) / 2);
  }

  /** The survey of a landing site whose top-left tile is (tx, ty). Only says what the colony knows. */
  siteReport(tx: number, ty: number): SiteReport {
    const cx = tx + 1;
    const cy = ty + 1;
    const mountain = this.nearestKnown(this.world.mountainTiles, cx, cy);
    const nest = this.nearestKnown(this.state.nests.filter((n) => n.discovered), cx, cy, true);
    // Signs not yet ruled out: nothing is proved before the first cores.
    const signs = (sign: Sign) => this.state.prospects.filter((p) => p.sign === sign && p.seen && (p.status !== 'done' || p.deposit >= 0));
    const out: SiteReport = {
      why: null,
      mountain,
      ice: this.nearestKnown(signs('frost'), cx, cy, true),
      minerals: this.nearestKnown(signs('rust'), cx, cy, true),
      nest,
    };
    // The ship needs its 2x2 pad and one clear tile all around.
    let unseen = false;
    let uneven = false;
    for (let y = ty - 1; y <= ty + 2; y++) {
      for (let x = tx - 1; x <= tx + 2; x++) {
        if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) out.why = 'Too close to the edge of the survey area';
        else if (!this.isExplored(x, y)) unseen = true;
        else if (this.world.ground[y * MAP_W + x] !== FLAT) uneven = true;
      }
    }
    if (out.why) return out;
    if (unseen) out.why = 'Not surveyed yet: drive the rover closer';
    else if (uneven) out.why = 'Uneven ground: the ship needs a flat 4x4 area';
    else if (nest !== null && nest < SITE_NEST_DIST) out.why = `Too close to an alien burrow (${nest} tiles)`;
    else if (mountain === null) out.why = 'No mountain in sight: the base needs its shelter and minerals';
    else if (mountain > SITE_MOUNTAIN_DIST) out.why = `Too far from the mountain (${mountain} tiles, at most ${SITE_MOUNTAIN_DIST})`;
    return out;
  }

  /** The best site surveyed so far (near ice and the mountain, far from burrows), or null. */
  bestSite(): { tx: number; ty: number } | null {
    let best: { tx: number; ty: number } | null = null;
    let bs = Infinity;
    for (let ty = 1; ty < MAP_H - 2; ty++) {
      for (let tx = 1; tx < MAP_W - 2; tx++) {
        if (!this.isExplored(tx, ty) || this.world.ground[ty * MAP_W + tx] !== FLAT) continue;
        const r = this.siteReport(tx, ty);
        if (r.why) continue;
        const score = (r.ice ?? 30) * 3 + r.mountain! + (r.minerals ?? 12) + Math.max(0, 16 - (r.nest ?? 16)) * 3;
        if (score < bs) { bs = score; best = { tx, ty }; }
      }
    }
    return best;
  }
  habitatStatus(): { built: boolean; powered: boolean; water: number; o2: number; ok: boolean } {
    const h = this.habitat();
    if (!h) return { built: false, powered: false, water: 0, o2: 0, ok: false };
    const water = this.stock(h, 'water');
    const o2 = this.stock(h, 'o2');
    return { built: true, powered: h.powered, water, o2, ok: h.powered && water >= HABITAT_WATER_KG && o2 >= HABITAT_O2_KG };
  }
  /** Every built habitat, in id order (the first one is where haulers deliver life support). */
  habitats(): Building[] {
    return this.state.buildings.filter((b) => b.kind === 'habitat' && b.built);
  }
  /** Colonists the built habitats can hold. */
  habitatCapacity(): number {
    // A habitat switched off is not room anyone can live in.
    return this.habitats().filter((b) => b.enabled).length * HABITAT_CAPACITY;
  }
  /** Total of `m` held by every built building of `kind`. */
  stockOf(kind: BuildingKind, m: Material): number {
    let q = 0;
    for (const b of this.state.buildings) if (b.kind === kind && b.built) q += this.stock(b, m);
    return q;
  }
  /** Room left in a fuel depot, kg (methane and oxygen share the tanks). */
  depotRoom(b: Building): number {
    return Math.max(0, DEPOT_CAPACITY_KG - this.stock(b, 'ch4') * KG_PER_UNIT.ch4 - this.stock(b, 'o2') * KG_PER_UNIT.o2);
  }
  /**
   * Kilograms of `m` (methane or oxygen) depot `b` takes now: its free room,
   * less the room the depots keep for the other propellant until its reserve
   * is met. With too little capacity for both reserves, each propellant is
   * guaranteed its share of the tanks (in proportion to the reserves), so
   * oxygen cannot crowd out methane or the reverse.
   */
  depotAccepts(b: Building, m: Material): number {
    if (m !== 'ch4' && m !== 'o2') return 0;
    const other: Material = m === 'ch4' ? 'o2' : 'ch4';
    const reserve = other === 'ch4' ? RESERVE_CH4_KG : RESERVE_O2_KG;
    let cap = 0;
    let room = 0;
    for (const d of this.state.buildings) {
      if (d.kind !== 'fueldepot' || !d.built) continue;
      cap += DEPOT_CAPACITY_KG;
      room += this.depotRoom(d);
    }
    const share = Math.floor((cap * reserve) / (RESERVE_CH4_KG + RESERVE_O2_KG));
    const keep = Math.max(0, Math.min(reserve, share) - this.stockOf('fueldepot', other) * KG_PER_UNIT[other]);
    return Math.max(0, Math.min(this.depotRoom(b), room - keep));
  }
  /** What the second ship needs when it lands, and what the colony has. */
  ship2Status(): { room: number; need: number; ch4: number; o2: number; ok: boolean } {
    const need = this.state.crew.colonists + CREW2_COLONISTS;
    const room = this.habitatCapacity();
    const ch4 = this.stockOf('fueldepot', 'ch4');
    const o2 = this.stockOf('fueldepot', 'o2');
    return { room, need, ch4, o2, ok: room >= need && ch4 >= RESERVE_CH4_KG && o2 >= RESERVE_O2_KG };
  }
  /** Food, water and oxygen the colonists use per LIFE_PERIOD right now. */
  crewNeeds(): { o2: number; water: number; food: number } {
    const n = this.state.crew.colonists;
    return { o2: n * CREW_O2, water: n * CREW_WATER, food: n * CREW_FOOD };
  }
  sol(): number {
    return Math.floor(this.state.tick / TICKS_PER_SOL);
  }
  carryKg(r: Robot): number {
    return r.tools.includes('cargo') ? 40 : 20;
  }
  /** What a robot takes on one haul: a full load if hauling is its specialty, half otherwise. */
  private loadKg(r: Robot): number {
    return skilled(r, 'haul') ? this.carryKg(r) : Math.floor(this.carryKg(r) / 2);
  }
  hashState(): string {
    return fnv1a(JSON.stringify(this.state));
  }

  // ---------- orders ----------

  /** Queues an order; it takes effect at the start of the next tick and goes into the order log. */
  order(o: Order): void {
    this.pending.push(o);
  }

  /** Orders queued with order() that the next step() will apply (a copy). */
  pendingOrders(): Order[] {
    return this.pending.slice();
  }

  private applyOrder(o: Order): void {
    const s = this.state;
    const L = this.ledger;
    switch (o.type) {
      case 'place': {
        const why = this.canPlace(o.kind, o.tx, o.ty);
        if (why) return this.event('warn', why);
        this.addBuilding(o.kind, o.tx, o.ty);
        return;
      }
      case 'cancel': {
        const b = this.building(o.id);
        if (!b || b.kind === 'lander') return;
        const l = this.lander();
        // The robots take it as a no, for a while.
        if (s.auto.on) s.auto.vetoes.push({ kind: b.kind, until: s.tick + VETO_TICKS });
        if (b.built && b.kind !== 'berm') {
          // Dismantled: part of what it is made of comes back, with what it held (its charge is lost).
          L.post('J', bAcc(b), 'curtailed', this.stock(b, 'J'));
          if (l) L.post('parts', 'embodied', bAcc(l), this.dismantleParts(b));
          this.event('info', `${BUILDINGS[b.kind].name} dismantled.`);
        }
        if (l) this.ledger.transferAll(bAcc(b), bAcc(l));
        else this.ledger.transferAll(bAcc(b), 'wreck');
        s.buildings = s.buildings.filter((x) => x !== b);
        return;
      }
      case 'toggle': {
        const b = this.building(o.id);
        if (b && b.kind !== 'lander') b.enabled = !b.enabled;
        return;
      }
      case 'priority':
        s.priorities[o.category] = Math.max(0, Math.min(5, Math.floor(o.value)));
        return;
      case 'sample': {
        const p = s.prospects.find((x) => x.id === o.id);
        if (p && p.seen && p.status === 'new') p.first = true;
        return;
      }
      case 'auto':
        s.auto.on = o.on;
        s.auto.next = null;
        return;
      case 'focus':
        s.auto.focus = o.focus;
        return;
      case 'answer':
        return this.answer(o.project, o.yes);
      case 'path':
        return this.choosePath(o.path);
      case 'minerMode':
        s.minerMode = o.mode;
        return;
      case 'arm': {
        const r = this.robot(o.robotId);
        if (!r || r.armed || r.down) return;
        const why = this.canArm();
        if (why) return this.event('warn', why);
        r.armPending = true;
        if (r.task && r.task.type !== 'charge' && r.task.type !== 'return') this.dropTask(r);
        return;
      }
      case 'queueRobot': {
        const b = this.building(o.id);
        if (!b || b.kind !== 'robotbay') return;
        if (b.queue < 5) b.queue++;
        return;
      }
      case 'fit': {
        const r = this.robot(o.robotId);
        if (!r) return;
        const why = this.canFit(r, o.tool);
        if (why) return this.event('warn', `${TOOLS[o.tool]?.name ?? 'Upgrade'}: ${why.toLowerCase()}.`);
        r.fitPending = o.tool;
        if (r.task && r.task.type !== 'charge' && r.task.type !== 'return') this.dropTask(r);
        return;
      }
      case 'rover': {
        const v = s.rover;
        if (!v) return;
        if (o.tx < 0 || o.ty < 0 || o.tx >= MAP_W || o.ty >= MAP_H) return;
        if (this.isExplored(o.tx, o.ty) && this.world.ground[o.ty * MAP_W + o.tx] === MOUNTAIN) return this.event('warn', 'The rover cannot climb the mountain.');
        v.to = { x: o.tx * TILE + TILE / 2, y: o.ty * TILE + TILE / 2 };
        return;
      }
      case 'land': {
        if (s.act !== 0 || s.descent > 0) return;
        const why = this.siteReport(o.tx, o.ty).why;
        if (why) return this.event('warn', `${why}.`);
        // The ship's radar sees what the rover missed, before it commits.
        for (const n of s.nests) {
          if (n.discovered || tileDist(n.tx, n.ty, o.tx + 1, o.ty + 1) >= SITE_NEST_DIST) continue;
          n.discovered = true;
          const c = nestCenter(n);
          return this.event('bad', `Landing called off: the ship's radar shows a burrow to the ${this.dir(c.x, c.y)}, too close to that site.`);
        }
        this.beginDescent(o.tx, o.ty);
        return;
      }
      case 'attack': {
        const r = this.robot(o.robotId);
        const n = this.nest(o.nestId);
        if (!r || r.down) return;
        if (s.truth.path === 'coexistence') return this.event('warn', 'We agreed to leave the burrows alone.');
        if (!r.armed) return this.event('warn', 'Only a robot with a weapon module can attack a burrow.');
        if (!n || !n.discovered || n.hp <= 0) return this.event('warn', 'No standing burrow there to attack.');
        this.dropTask(r);
        r.task = { type: 'attack', nest: n.id };
        const c = nestCenter(n);
        this.event('warn', `Robot #${r.id} is moving to attack the ${this.dir(c.x, c.y)} burrow.`);
        return;
      }
      case 'recall': {
        const r = this.robot(o.robotId);
        if (!r || r.down) return;
        this.dropTask(r);
        r.firingNest = 0;
        r.task = { type: 'return' };
        return;
      }
      case 'research': {
        const why = this.canResearch(o.upgrade);
        if (why) return this.event('warn', `${UPGRADES[o.upgrade]?.name ?? 'Research'}: ${why.toLowerCase()}.`);
        const spec = UPGRADES[o.upgrade];
        s.research.points -= spec.cost;
        s.research.done.push(o.upgrade);
        this.event('good', `Research complete: ${spec.name}. ${spec.help}`);
        return;
      }
    }
  }

  // ---------- the tick ----------

  step(): void {
    const s = this.state;
    if (s.outcome) return;
    this.rng.state = s.rng;

    for (const o of this.pending) {
      this.orderLog.push({ tick: s.tick, order: o });
      this.applyOrder(o);
    }
    this.pending = [];

    this.roverStep();
    this.prospecting();
    if (s.act === 0) return this.prologueStep();
    if (s.auto.on) this.direct();

    this.updateBerms();
    if (s.tick % REVEAL_EVERY === 0) this.updateFog();
    if (s.tick > 0 && s.tick % HOSTILITY_PERIOD === 0) this.updateHostility();
    if (s.crewLanded) this.learn();
    if (s.act >= 2) this.politics();
    if (s.act === 3) this.truth();
    this.nestActivity();
    this.mystery();
    this.tunnels();
    this.spawnWaves();
    this.returnTaken();
    this.chooseTargets();
    for (const r of s.robots) this.robotStep(r);
    this.dispatchPower();
    this.runOutposts();
    this.runFactories();
    this.lifeSupport();
    this.combat();
    this.drainRobots();
    for (const a of s.aliens) this.alienStep(a);
    this.cleanup();
    this.checkCrew();
    this.checkShip2();
    this.checkOutcome();
    latchObjectives(this);

    s.rng = this.rng.state;
    s.tick++;
    if (s.tick % TICKS_PER_SOL === 0) {
      s.hashes.push(this.hashState());
      this.event('info', `Sol ${s.tick / TICKS_PER_SOL} begins.`);
    }
    if (s.tick === DUST_START - 300) this.event('warn', `Forecast: a regional dust storm reaches the site in 0.3 sol. Solar output will fall to ${Math.floor(DUST_FACTOR / 10)}%.`);
    if (s.tick === DUST_START) this.event('warn', `Dust storm: solar output down to ${Math.floor(DUST_FACTOR / 10)}%.`);
    if (s.tick === DUST_END) this.event('good', 'The dust storm has passed.');
  }

  // ---------- the rover prologue ----------

  private beginDescent(tx: number, ty: number): void {
    this.state.site = { tx, ty };
    this.state.descent = DESCENT_TICKS;
    this.event('good', 'Landing site confirmed. The cargo ship is coming down.');
  }

  private roverStep(): void {
    const v = this.state.rover;
    if (!v || !v.to) return;
    const bx = v.x;
    const by = v.y;
    const there = this.walk(v, v.to.x, v.to.y, ROVER_SPEED);
    // Barely moving: it is pressed against the slope its target is on.
    if (!there && dist2(v.x, v.y, bx, by) * 16 < ROVER_SPEED * ROVER_SPEED) {
      v.to = null;
      this.event('warn', 'The rover stopped: the ground ahead is too steep.');
    } else if (there) v.to = null;
    if (this.reveal(v.x, v.y, REVEAL_ROVER) > 0) this.checkDiscoveries();
    this.inspectSites();
  }

  /** One tick of Act 0: only the rover moves, until the ship is down and the clock restarts at 0. */
  private prologueStep(): void {
    const s = this.state;
    if (s.descent > 0) {
      s.descent--;
      if (s.descent === 0) {
        s.tick = 0;
        s.act = 1;
        this.unpackLander();
        this.setupAnomalies();
        this.pctCache.clear();
        this.frontierCache = null;
        if (this.reveal(this.cx * TILE, this.cy * TILE, REVEAL_LANDER) > 0) this.checkDiscoveries();
        latchObjectives(this);
        s.rng = this.rng.state;
        return;
      }
    } else if (s.tick >= -DESCENT_TICKS - 5) {
      // Out of time: the ship picks the best site surveyed, or the open ground where the rover landed.
      const b = this.bestSite() ?? { tx: LANDER_TX, ty: LANDER_TY };
      this.event('warn', 'The cargo ship cannot wait any longer: it is choosing its own landing site.');
      this.beginDescent(b.tx, b.ty);
    }
    s.tick++;
    latchObjectives(this);
    s.rng = this.rng.state;
  }

  // ---------- exploration ----------

  /** Marks every tile whose centre is within `r` tiles of (x, y) (centi-tiles) as explored. */
  private reveal(x: number, y: number, r: number): number {
    const ex = this.state.explored;
    const lim = r * TILE * (r * TILE);
    const tx0 = Math.max(0, Math.floor(x / TILE) - r - 1);
    const tx1 = Math.min(MAP_W - 1, Math.floor(x / TILE) + r + 1);
    const ty0 = Math.max(0, Math.floor(y / TILE) - r - 1);
    const ty1 = Math.min(MAP_H - 1, Math.floor(y / TILE) + r + 1);
    let fresh = 0;
    for (let ty = ty0; ty <= ty1; ty++) {
      for (let tx = tx0; tx <= tx1; tx++) {
        const i = ty * MAP_W + tx;
        if (ex[i]) continue;
        if (dist2(x, y, tx * TILE + TILE / 2, ty * TILE + TILE / 2) > lim) continue;
        ex[i] = 1;
        fresh++;
      }
    }
    if (fresh > 0) {
      this.frontierCache = null;
      this.pctCache.clear();
    }
    return fresh;
  }

  /** Robots reveal the ground around them; then check what has been found. */
  private updateFog(): void {
    const s = this.state;
    let fresh = 0;
    for (const r of s.robots) fresh += this.reveal(r.x, r.y, REVEAL_ROBOT);
    if (fresh > 0) this.checkDiscoveries();
    for (const a of s.aliens) {
      if (a.role !== 'observer' || a.seen) continue;
      if (!this.isExplored(Math.floor(a.x / TILE), Math.floor(a.y / TILE))) continue;
      a.seen = true;
      s.stats.observersSeen++;
      this.event('warn', `Something is watching the colony from the ${this.dir(a.x, a.y)}.`);
      // Tracking: the watcher's trail gives its burrow away.
      const n = this.nest(a.nest);
      if (n && !n.discovered && this.hasUpgrade('tracking')) {
        n.discovered = true;
        const c = nestCenter(n);
        this.event('warn', `Tracking: the watcher's trail leads to a burrow to the ${this.dir(c.x, c.y)}.`);
      }
    }
  }

  private checkDiscoveries(): void {
    const s = this.state;
    const ex = s.explored;
    if (!s.mountainFound) {
      const m = this.world.mountainTiles.find((t) => ex[t.ty * MAP_W + t.tx] === 1);
      if (m) {
        s.mountainFound = true;
        this.event('good', `Mountain sighted to the ${this.dir(m.tx * TILE, m.ty * TILE)}. If there is iron, most of it will be along its foot.`);
      }
    }
    for (const p of s.prospects) {
      if (p.seen || ex[p.ty * MAP_W + p.tx] !== 1) continue;
      p.seen = true;
      const ice = p.sign === 'frost';
      this.event('info', `${ice ? 'Frost on the ground' : 'A dark, rusty patch'} to the ${this.dir(p.tx * TILE + 50, p.ty * TILE + 50)}. It could be ${ice ? 'ice' : 'iron ore'}: only a core will tell.`);
    }
    for (const a of s.anomalies) {
      if (a.seen || s.act === 0 || !this.isExplored(a.tx, a.ty)) continue;
      a.seen = true;
      const c = nestCenter(a);
      const what = { signal: 'A radio pulse is coming from the ground', stones: 'Stones lie in a ring no wind could have made', filaments: 'Something in the ground is glowing' }[a.kind];
      this.event('warn', `${what}, to the ${this.dir(c.x, c.y)}. Send the rover or a robot to look.`);
    }
    for (const n of s.nests) {
      if (n.discovered) continue;
      let seen = false;
      for (let dy = -NEST_DETECT; dy <= NEST_DETECT && !seen; dy++) {
        for (let dx = -NEST_DETECT; dx <= NEST_DETECT && !seen; dx++) {
          if (dx * dx + dy * dy <= NEST_DETECT * NEST_DETECT && this.isExplored(n.tx + dx, n.ty + dy)) seen = true;
        }
      }
      if (!seen) continue;
      n.discovered = true;
      const c = nestCenter(n);
      this.event('warn', `Unknown structure detected to the ${this.dir(c.x, c.y)}. It looks like a burrow: the ground around it is theirs.`);
    }
  }

  /** Unexplored tiles within SCOUT_RADIUS of the lander that touch an explored tile, in tile order. */
  frontier(): number[] {
    if (this.frontierCache) return this.frontierCache;
    const ex = this.state.explored;
    const out: number[] = [];
    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const i = ty * MAP_W + tx;
        if (ex[i]) continue;
        const dx = 2 * tx + 1 - 2 * this.cx;
        const dy = 2 * ty + 1 - 2 * this.cy;
        if (dx * dx + dy * dy > 4 * SCOUT_RADIUS * SCOUT_RADIUS || this.world.ground[i] === MOUNTAIN) continue;
        if ((tx > 0 && ex[i - 1]) || (tx < MAP_W - 1 && ex[i + 1]) || (ty > 0 && ex[i - MAP_W]) || (ty < MAP_H - 1 && ex[i + MAP_W])) out.push(i);
      }
    }
    this.frontierCache = out;
    return out;
  }

  private scoutJob(r: Robot): Task | null {
    const s = this.state;
    if (s.missing && s.tick >= s.missing.since + SEARCH_DELAY && !this.reservedBy((t) => t.type === 'search')) return { type: 'search' };
    const core = this.sampleJob(r);
    if (core) return core;
    const odd = this.nearest(r, s.anomalies.filter((a) => a.seen && !a.done && !this.reservedBy((t) => t.type === 'study' && t.anomaly === a.id)), nestCenter);
    if (odd) return { type: 'study', anomaly: odd.id };
    const others: { tx: number; ty: number }[] = [];
    for (const x of this.state.robots) if (x !== r && x.task?.type === 'scout') others.push(x.task);
    let best = -1;
    let bd = Infinity;
    for (const i of this.frontier()) {
      const tx = i % MAP_W;
      const ty = Math.floor(i / MAP_W);
      // Stay out of known alien ground, and spread out from the other scouts.
      if (this.territoryAt(tx, ty)?.inside) continue;
      if (others.some((o) => (o.tx - tx) * (o.tx - tx) + (o.ty - ty) * (o.ty - ty) < 25)) continue;
      const d = dist2(r.x, r.y, tx * TILE + TILE / 2, ty * TILE + TILE / 2);
      if (d < bd) { bd = d; best = i; }
    }
    if (best < 0) return null;
    return { type: 'scout', tx: best % MAP_W, ty: Math.floor(best / MAP_W) };
  }

  // ---------- hostility ----------

  /** The burrow nearest the lander feels the colony first: it gets the full time floor, the others half. */
  private primaryNest(): Nest | undefined {
    let best: Nest | undefined;
    let bd = Infinity;
    for (const n of this.state.nests) {
      if (n.hp <= 0) continue;
      const c = nestCenter(n);
      const d = dist2(c.x, c.y, this.cx * TILE, this.cy * TILE);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  /** Hostility floor for a burrow now: slow baseline growth over time, or the crew-landing floor (raised by expansion in Act 2). */
  hostilityFloorOf(n: Nest): number {
    const base = Math.floor((this.state.tick * HOST_BASE_PER_SOL) / TICKS_PER_SOL);
    const time = n === this.primaryNest() ? base : Math.floor(base / 2);
    return Math.max(0, Math.min(HOSTILITY_MAX, Math.max(time, this.state.hostilityFloor + this.expansionHostility())) - this.state.people.calm);
  }
  /** Act 2: extra hostility floor from the colony's size (HOST_EXPANSION per built building beyond HOST_EXPANSION_FREE). */
  expansionHostility(): number {
    if (this.state.act < 2) return 0;
    let built = 0;
    for (const b of this.state.buildings) if (b.built && b.kind !== 'berm') built++;
    return Math.max(0, built - HOST_EXPANSION_FREE) * HOST_EXPANSION;
  }

  /** Hostility pressure per period from the colony's built buildings near burrow `n`. */
  buildingPressure(n: Nest): number {
    let p = 0;
    for (const b of this.state.buildings) {
      if (!b.built || b.kind === 'berm') continue; // heaped earth is nothing to them
      const bx = b.kind === 'lander' ? b.tx + 1 : b.tx;
      const by = b.kind === 'lander' ? b.ty + 1 : b.ty;
      const d = tileDist(bx, by, n.tx, n.ty);
      if (d <= NEST_TERRITORY + HOST_NEAR) p += (NEST_TERRITORY + HOST_NEAR + 1 - d) * HOST_BUILDING;
    }
    return p;
  }

  private addHostility(n: Nest, amount: number): void {
    n.hostility = Math.min(HOSTILITY_MAX, n.hostility + amount);
    n.pressure += amount;
  }

  /**
   * Every HOSTILITY_PERIOD ticks: buildings near a burrow add pressure; a burrow
   * that had no pressure at all (no buildings near it, no digging in its
   * territory, none of its creatures killed) calms down by HOST_DECAY; then
   * hostility is held between its floor and HOSTILITY_MAX.
   */
  private updateHostility(): void {
    const s = this.state;
    for (const n of s.nests) {
      if (n.hp <= 0) {
        n.hostility = 0; // a ruin: no hostility, no pressure
        n.pressure = 0;
        continue;
      }
      const p = this.buildingPressure(n);
      if (p > 0) n.hostility += p;
      else if (n.pressure === 0) n.hostility -= HOST_DECAY;
      n.pressure = 0;
      n.hostility = Math.max(this.hostilityFloorOf(n), Math.min(HOSTILITY_MAX, n.hostility));
    }
    const lvl = this.threatLevel();
    if (lvl === s.threat) return;
    const up = lvl > s.threat;
    s.threat = lvl;
    const why = [
      'It is quiet again out there.',
      'The aliens are defending their ground: expect small raids on whatever is near their territory.',
      'Territorial war: coordinated raids on factories and power.',
      'Planetary resistance: large raids on power and the habitat.',
    ][lvl - 1];
    // Before the crew lands the colony does not know what it is dealing with.
    if (!s.crewLanded) {
      this.event(up ? 'warn' : 'good', up ? `More readings we cannot explain (activity level ${lvl}). They grow where we build and dig.` : 'The strange readings are fading.');
      return;
    }
    this.event(up ? 'bad' : 'good', `Threat level ${lvl} Â· ${threatName(lvl)}. ${why}`);
  }

  /** What the burrows are answering right now, or null: nothing learned, or not in effect yet (`state.learned.from`). */
  habit(): Habit | null {
    const l = this.state.learned;
    return this.state.act >= 2 && this.state.tick >= l.from ? l.habit : null;
  }
  /** Something their own creatures went through. Before the crew lands they have nothing to learn from. */
  private teach(h: Habit, n: number): void {
    if (this.state.crewLanded) this.state.learned.seen[h] += n;
  }
  /** Digging in a burrow's territory angers it, and tells it what the colony is after. */
  private dugNear(n: Nest): void {
    this.addHostility(n, HOST_MINE);
    this.teach('mining', LEARN_DIG);
    if (this.state.act === 3) this.state.truth.wake += WAKE_DIG;
  }
  /** Creature `i` of a group: the usual mix, stiffened with brutes once armed robots are what kills them. */
  private kindOf(mix: AlienKind[], i: number): AlienKind {
    return this.habit() === 'arms' && i % LEARN_BRUTE_EVERY === LEARN_BRUTE_EVERY - 1 ? 'brute' : mix[i % mix.length];
  }
  private canSabotage(b: Building): boolean {
    return b.built && b.enabled && !b.jam && !!BUILDINGS[b.kind].recipe;
  }

  /** Collects what the creatures see and, once a sol in Act 2, settles which habit of the colony they answer. */
  private learn(): void {
    const s = this.state;
    const l = s.learned;
    if (s.aliens.length && s.tick % LEARN_SIGHT_EVERY === 0) {
      const power = s.buildings.filter((b) => b.built && (b.kind === 'solar' || b.kind === 'battery')).map(buildingCenter);
      for (const a of s.aliens) if (a.hp > 0 && power.some((p) => dist2(a.x, a.y, p.x, p.y) <= LEARN_SIGHT_DIST * LEARN_SIGHT_DIST)) this.teach('power', LEARN_SIGHT);
    }
    if (s.act < 2 || s.tick % TICKS_PER_SOL !== 0) return;
    const weight = (h: Habit) => Math.floor((l.seen[h] * 100) / LEARN_MIN[h]); // 100 = enough to be learned
    let top: Habit = HABITS[0];
    for (const h of HABITS) if (weight(h) > weight(top)) top = h;
    const old = l.habit;
    let next = old;
    if (!old || weight(old) < 50) next = weight(top) >= 100 ? top : null;
    else if (weight(top) >= 100 && weight(top) * 100 >= weight(old) * LEARN_SWITCH_PCT) next = top;
    for (const h of HABITS) l.seen[h] = Math.floor((l.seen[h] * LEARN_KEEP_PCT) / 100);
    if (next === old) return;
    l.habit = next;
    l.from = next ? s.tick + LEARN_NOTICE : 0;
    if (!next) return this.event('good', 'The burrows no longer expect anything of us: what they had learned is out of date.');
    s.stats.adapted++;
    this.event('bad', {
      turrets: 'The burrows have learned from our turrets. The next ones will go for what no turret covers.',
      arms: 'The burrows have learned from our armed robots. The next groups will bring more brutes.',
      mining: 'The burrows have learned where our ice and metal come from. The next ones will go for the miners and what they feed.',
      power: 'The burrows have learned what our panels and batteries are for. The next ones will go for the power.',
    }[next]);
  }

  /** Observers and raids, per burrow, on deterministic (Rng-jittered) timers. */
  private nestActivity(): void {
    const s = this.state;
    for (const n of s.nests) {
      if (n.hp <= 0) continue;
      const lvl = levelOf(n.hostility);
      // A burrow under attack fights back, before and after the landing.
      if (this.nestUnderAttack(n) && s.tick >= n.nextDefence) {
        for (let i = 0; i < NEST_DEFENDERS; i++) this.spawnAlien(n, 'defender', lvl, NEST_DEFENDER_HP, NEST_DEFENDER_DMG, i % 2 === 0 ? 'crawler' : 'runner');
        n.nextDefence = s.tick + NEST_DEFEND_EVERY;
        const c = nestCenter(n);
        this.event('bad', `The ${this.dir(c.x, c.y)} burrow is sending out ${NEST_DEFENDERS} defenders.`);
      }
      if (s.crewLanded && (s.act === 1 || (s.act === 2 && s.tick >= CREW2_TICK))) {
        n.nextRaid = 0; // the arrival assaults replace the raids; between them (Act 2) the raids resume
        continue;
      }
      if (lvl <= 2 && s.tick >= n.nextObserver) {
        this.spawnObserver(n);
        n.nextObserver = s.tick + OBSERVER_EVERY + this.rng.int(OBSERVER_JITTER);
      }
      // Nobody to drive out yet: they stay out of sight, and meddle instead of attacking.
      if (s.act === 1) {
        n.nextRaid = 0;
        this.meddle(n, lvl);
        continue;
      }
      if (lvl < 2) {
        n.nextRaid = 0;
        continue;
      }
      if (n.nextRaid === 0) n.nextRaid = s.tick + RAID_FIRST_DELAY + this.rng.int(RAIDS[0].jitter);
      const c = nestCenter(n);
      if (s.tick === n.nextRaid - this.raidWarning()) this.event('warn', `Movement detected near the ${this.dir(c.x, c.y)} burrow.`);
      if (s.tick < n.nextRaid) continue;
      const spec = RAIDS[lvl - 2];
      const mix = RAID_MIX[lvl - 2];
      const lo = THREAT_LEVELS[lvl - 2];
      const count = spec.count + Math.floor((n.hostility - lo) / RAID_STEP);
      const mouth = this.openMouth(n);
      for (let i = 0; i < count; i++) this.spawnAlien(n, 'raid', lvl, spec.hp, spec.dmg, this.kindOf(mix, i), mouth);
      s.stats.raids++;
      const from = mouth ? nestCenter(mouth) : c;
      this.event('bad', mouth ? `Alien raid: ${count} creatures coming out of the tunnel to the ${this.dir(from.x, from.y)}.` : `Alien raid: ${count} creatures leaving the ${this.dir(c.x, c.y)} burrow.`);
      n.nextRaid = s.tick + spec.cooldown + this.rng.int(spec.jitter);
    }
  }

  /**
   * Interference: a stirred burrow stops the factory nearest to it for a while. From level 3 it goes for what
   * makes most of the rest work. It uses the storm's cover: one due after STORM_RAID_TICK is brought forward to it.
   */
  private meddle(n: Nest, lvl: number): void {
    const s = this.state;
    if (lvl < 2) {
      n.nextMeddle = 0;
      return;
    }
    if (n.nextMeddle === 0) n.nextMeddle = s.tick + MEDDLE_FIRST + this.rng.int(MEDDLE_JITTER);
    if (s.tick === STORM_RAID_TICK - 1 && n.nextMeddle > STORM_RAID_TICK) n.nextMeddle = STORM_RAID_TICK;
    if (s.tick < n.nextMeddle) return;
    const spec = MEDDLE[lvl - 2];
    n.nextMeddle = s.tick + spec.every + this.rng.int(MEDDLE_JITTER);
    let best: Building | undefined;
    let bs = Infinity;
    for (const b of s.buildings) {
      if (!b.built || b.jam || !b.enabled || !BUILDINGS[b.kind].recipe) continue;
      let d = tileDist(b.tx, b.ty, n.tx, n.ty);
      if (lvl > 2 && (b.kind === 'electrolyzer' || b.kind === 'printer')) d = Math.floor(d / 2);
      if (d < bs) { bs = d; best = b; }
    }
    if (!best) return;
    best.jam = spec.ticks;
    s.stats.meddled++;
    this.event('warn', `The ${BUILDINGS[best.kind].name.toLowerCase()} stopped on its own. Nothing is broken: its controls are answering to something else.`);
  }

  /** The robot that disappears, whoever finds it, and the rover's look at the anomalies. */
  private mystery(): void {
    const s = this.state;
    for (const b of s.buildings) if (b.jam > 0 && --b.jam === 0) this.event('good', `The ${BUILDINGS[b.kind].name.toLowerCase()} is running again, as if nothing had happened.`);
    if (s.rover) for (const a of s.anomalies) this.study(a, s.rover);
    this.strayStep();
    const m = s.missing;
    if (!m) return this.vanish();
    const at = m.trail[m.trail.length - 1];
    const reach = FIND_DIST * TILE * (FIND_DIST * TILE);
    const near = (e: { x: number; y: number }) => dist2(e.x, e.y, at.x, at.y) <= reach;
    if (!(s.rover && near(s.rover)) && !s.robots.some((r) => !r.dead && !r.down && near(r))) return;
    // Found: it lies where they left it, until another robot cuts it free and carries it home.
    const r = m.robot;
    r.x = at.x;
    r.y = at.y;
    r.hp = 0;
    r.dead = false;
    r.down = s.tick + HELD_TICKS;
    r.held = true;
    s.robots.push(r);
    s.robots.sort((a, b) => a.id - b.id);
    s.missing = null;
    if (this.reveal(at.x, at.y, REVEAL_ROBOT) > 0) this.checkDiscoveries();
    this.event('warn', `Robot #${r.id} found, wrapped in glowing filaments. Nothing attacked it: it has been opened, and studied.`);
  }

  /** The robot they studied leaves its work, now and then, and walks toward the burrow that had it. */
  private strayStep(): void {
    const s = this.state;
    const st = s.stray;
    if (!st) return;
    if (s.crewLanded || st.left <= 0) { s.stray = null; return; }
    if (s.tick < st.next) return;
    const r = s.robots.find((x) => x.id === st.robot);
    if (!r) { s.stray = null; return; }
    // Not while it is out, charging or carrying something: it waits for a quiet moment.
    if (r.dead || r.down || r.held || r.task?.type === 'charge' || this.carrying(r)) { st.next = s.tick + 50; return; }
    let n: Nest | undefined;
    let nd = Infinity;
    for (const x of this.liveNests()) {
      const c = nestCenter(x);
      const d = dist2(r.x, r.y, c.x, c.y);
      if (d < nd) { nd = d; n = x; }
    }
    if (!n) { s.stray = null; return; }
    const c = nestCenter(n);
    const d = Math.max(1, Math.floor(Math.sqrt(nd)));
    const go = Math.max(0, Math.min(STRAY_DIST * TILE, d - 2 * TILE));
    const x = r.x + Math.trunc(((c.x - r.x) * go) / d);
    const y = r.y + Math.trunc(((c.y - r.y) * go) / d);
    this.dropTask(r);
    r.task = { type: 'stray', x, y, until: s.tick + STRAY_TICKS, there: false };
    st.left--;
    st.next = s.tick + STRAY_EVERY;
    s.stats.strays++;
    this.event('warn', `Robot #${r.id} dropped what it was doing and is walking to the ${this.dir(x, y)}. Nobody sent it.`);
  }

  /** Robot `r`, taken by burrow `n`, comes out of it on their side. */
  private turn(r: Robot, n: Nest, hp: number, dmg: number): void {
    const s = this.state;
    const a = this.spawnAlien(n, 'assault', 4, hp, dmg, 'turned');
    a.robot = r;
    r.task = null;
    r.down = 0;
    r.held = false;
    r.reclaim = false;
    s.stats.robotsTurned++;
    this.event('bad', `Robot #${r.id} came out of the ${this.dir(a.x, a.y)} burrow with them. Its lamps are red, and it does not answer.`);
  }

  /** One robot, working alone far out, stops answering. */
  private vanish(): void {
    const s = this.state;
    if (s.stats.robotsTaken || s.tick < VANISH_FROM || s.tick > VANISH_UNTIL || s.crewLanded) return;
    if (s.tick < VANISH_BY && sunFactor(s.tick) > 0) return;
    const up = s.robots.filter((r) => !r.dead && !r.down);
    if (up.length < VANISH_TEAM) return;
    let who: Robot | undefined;
    const least = (s.tick < VANISH_BY ? VANISH_DIST : VANISH_DIST_LATE) * TILE;
    let far = least * least - 1;
    for (const r of up) {
      const d = dist2(r.x, r.y, this.cx * TILE, this.cy * TILE);
      if (d > far) { far = d; who = r; }
    }
    const n = who && this.nearest(who, this.liveNests(), nestCenter);
    if (!who || !n) return;
    // Drag marks toward the burrow, as far as they took it.
    const c = nestCenter(n);
    const e = { x: who.x, y: who.y };
    const trail = [{ x: e.x, y: e.y }];
    for (let i = 0; i < 60 && dist2(e.x, e.y, c.x, c.y) > HELD_DIST * TILE * (HELD_DIST * TILE); i++) {
      this.walk(e, c.x, c.y, TILE);
      trail.push({ x: e.x, y: e.y });
    }
    this.dropTask(who);
    s.robots = s.robots.filter((r) => r !== who);
    s.missing = { robot: who, since: s.tick, trail };
    s.stats.robotsTaken++;
    this.event('bad', `Robot #${who.id} has stopped answering. Its last position was to the ${this.dir(who.x, who.y)}. There are marks on the ground there.`);
  }

  /** A rover or robot close enough to anomaly `a` studies it. Returns true once there is no more to learn. */
  private study(a: Anomaly, by: { x: number; y: number }): boolean {
    const s = this.state;
    if (a.done) return true;
    const c = nestCenter(a);
    if (!a.seen || dist2(by.x, by.y, c.x, c.y) > STUDY_REACH * STUDY_REACH) return false;
    if (++a.work < STUDY_TICKS) return false;
    a.done = true;
    s.stats.anomaliesStudied++;
    this.sway('science', TRUST_STUDY);
    s.research.points += STUDY_POINTS;
    const what = {
      signal: 'The pulse repeats every 88 775 seconds: one Martian day, to the second. No machine of ours sends it.',
      stones: 'The stones are older than any wind that could have moved them, and warm underneath.',
      filaments: 'The filaments are alive. They run down, deeper than the radar reaches.',
    }[a.kind];
    this.event('good', `${what} (+${STUDY_POINTS} research)`);
    return true;
  }

  /** An open tunnel of burrow `n`, the oldest first. */
  private openMouth(n: Nest): Mouth | undefined {
    return this.state.mouths.find((m) => m.nest === n.id && this.state.tick >= m.opens);
  }
  /** True once creatures can come out of it. */
  mouthOpen(m: Mouth): boolean {
    return this.state.tick >= m.opens;
  }

  /** Act 2: angry burrows dig toward the colony, and come up where its turrets cover least. */
  private tunnels(): void {
    const s = this.state;
    if (s.act < 2) return;
    // A collapsed burrow's tunnels collapse with it.
    if (s.mouths.length) s.mouths = s.mouths.filter((m) => (this.nest(m.nest)?.hp ?? 0) > 0);
    for (const m of s.mouths) {
      if (s.tick !== m.opens) continue;
      const n = this.nest(m.nest)!;
      const lvl = Math.max(TUNNEL_LEVEL, levelOf(n.hostility));
      const spec = RAIDS[lvl - 2];
      const mix = RAID_MIX[lvl - 2];
      const count = TUNNEL_PARTY + (lvl > TUNNEL_LEVEL ? 1 : 0);
      for (let i = 0; i < count; i++) this.spawnAlien(n, 'raid', lvl, spec.hp, spec.dmg, this.kindOf(mix, i), m);
      s.stats.tunnelsOpened++;
      const c = nestCenter(m);
      this.event('bad', `An alien tunnel has opened to the ${this.dir(c.x, c.y)}, ${tileDist(m.tx, m.ty, this.cx, this.cy)} tiles from the lander. Fill it with stone, or more will come.`);
    }
    if (s.tick >= CREW2_TICK - TUNNEL_DIG) return; // no new ones once the second landing is at hand
    for (const n of s.nests) {
      if (n.hp <= 0) continue;
      if (n.nextTunnel === 0) n.nextTunnel = s.act2Tick + TUNNEL_FIRST + this.rng.int(TUNNEL_JITTER);
      if (s.tick < n.nextTunnel || levelOf(n.hostility) < TUNNEL_LEVEL || s.mouths.length >= TUNNEL_MAX) continue;
      const at = this.tunnelSite(n);
      n.nextTunnel = s.tick + TUNNEL_EVERY + this.rng.int(TUNNEL_JITTER);
      if (!at) continue;
      const m: Mouth = { id: s.nextId++, nest: n.id, tx: at.tx, ty: at.ty, opens: s.tick + TUNNEL_DIG, filled: 0 };
      s.mouths.push(m);
      const c = nestCenter(m);
      this.event('warn', `Tremors to the ${this.dir(c.x, c.y)}: something is digging toward the colony.`);
    }
  }

  /** Where burrow `n` comes up: in reach of the colony, under as few turrets as possible, then nearest to it. */
  private tunnelSite(n: Nest): { tx: number; ty: number } | null {
    const s = this.state;
    const turrets = s.buildings.filter((b) => b.kind === 'turret' && b.built).map(buildingCenter);
    let best: { tx: number; ty: number } | null = null;
    let bs = Infinity;
    for (let ty = 1; ty < MAP_H - 1; ty++) {
      for (let tx = 1; tx < MAP_W - 1; tx++) {
        const d = tileDist(tx, ty, this.cx, this.cy);
        if (d < TUNNEL_MIN_DIST || d > TUNNEL_MAX_DIST || this.world.ground[ty * MAP_W + tx] === MOUNTAIN) continue;
        if (s.buildings.some((b) => Math.abs(b.tx - tx) <= TUNNEL_CLEAR && Math.abs(b.ty - ty) <= TUNNEL_CLEAR)) continue;
        if (s.mouths.some((m) => tileDist(m.tx, m.ty, tx, ty) < TUNNEL_SPACING)) continue;
        const c = nestCenter({ tx, ty });
        const cover = turrets.filter((t) => dist2(t.x, t.y, c.x, c.y) <= TURRET_RANGE * TURRET_RANGE).length;
        const score = cover * 10_000 + (tx - n.tx) * (tx - n.tx) + (ty - n.ty) * (ty - n.ty);
        if (score < bs) { bs = score; best = { tx, ty }; }
      }
    }
    return best;
  }

  /** A creature of burrow `n`, coming out of the burrow or of `mouth`. Its way home is the burrow either way. */
  private spawnAlien(n: Nest, role: Alien['role'], lvl: number, hp: number, dmg: number, kind: AlienKind = 'crawler', mouth?: Mouth): Alien {
    const c = nestCenter(n);
    const from = mouth ? nestCenter(mouth) : c;
    const k = ALIEN_KIND_SPECS[kind];
    const life = Math.max(1, Math.floor((hp * k.hpPct) / 100));
    const a: Alien = {
      id: this.state.nextId++,
      kind,
      x: from.x + this.rng.int(200) - 100,
      y: from.y + this.rng.int(200) - 100,
      hp: life,
      maxHp: life,
      dmg,
      arrival: role === 'assault',
      target: null,
      role,
      nest: n.id,
      lvl,
      timer: 0,
      wx: c.x,
      wy: c.y,
      seen: false,
      robot: null,
    };
    this.state.aliens.push(a);
    return a;
  }

  /** An observer walks to the edge of its territory on the colony's side, watches, and goes home. */
  private spawnObserver(n: Nest): void {
    const a = this.spawnAlien(n, 'observer', 1, 30, 0);
    const c = nestCenter(n);
    const dx = this.cx * TILE - c.x;
    const dy = this.cy * TILE - c.y;
    const d = Math.max(1, Math.floor(Math.sqrt(dx * dx + dy * dy)));
    const reach = NEST_TERRITORY * TILE;
    a.wx = c.x + Math.trunc((dx * reach) / d);
    a.wy = c.y + Math.trunc((dy * reach) / d);
    a.timer = OBSERVER_WATCH;
  }

  // ---------- waves and aliens ----------

  /** The crew-arrival assault: spawned at the burrows, scaled by the angriest burrow's hostility. */
  /** Sends a wave from every burrow left, the angriest first, and returns them. */
  private assault(w: { count: number; hp: number; dmg: number }, mix: AlienKind[]): Nest[] {
    const nests = this.liveNests().sort((a, b) => b.hostility - a.hostility || a.id - b.id);
    if (!nests.length) return nests;
    const total = Math.max(1, Math.floor((w.count * this.maxHostility()) / HOSTILITY_MAX));
    // Half of a burrow's share comes through its tunnel, if it has one open.
    for (let i = 0; i < total; i++) {
      const n = nests[i % nests.length];
      this.spawnAlien(n, 'assault', 4, w.hp, w.dmg, this.kindOf(mix, i), Math.floor(i / nests.length) % 2 === 1 ? this.openMouth(n) : undefined);
    }
    const dirs = nests.slice(0, Math.min(total, nests.length)).map((n) => this.dir(nestCenter(n).x, nestCenter(n).y));
    this.event('bad', `A large alien wave (${total}) is coming from the ${dirs.join(' and ')} burrow${dirs.length > 1 ? 's' : ''}!`);
    return nests;
  }

  private spawnWaves(): void {
    const s = this.state;
    // `<=` rather than `===`: a wave whose tick has passed (a late second landing) still comes.
    while (s.waveIndex < ALL_WAVES.length && ALL_WAVES[s.waveIndex].tick <= s.tick) {
      // The second arrival's waves only come if the second ship has landed.
      if (s.waveIndex >= WAVES.length && !s.ship2Landed) return;
      const w = ALL_WAVES[s.waveIndex++];
      const nests = this.assault(w, WAVE_MIX[Math.min(s.waveIndex - 1, WAVE_MIX.length - 1)]);
      if (!nests.length) continue;
      const m = s.missing;
      if (s.waveIndex === 1 && m) {
        // Never found: it comes back with the first wave, from the burrow it was taken to.
        const at = m.trail[m.trail.length - 1];
        let n = nests[0];
        for (const x of nests) if (dist2(at.x, at.y, nestCenter(x).x, nestCenter(x).y) < dist2(at.x, at.y, nestCenter(n).x, nestCenter(n).y)) n = x;
        s.missing = null;
        this.turn(m.robot, n, w.hp, w.dmg);
      }
    }
  }

  /** Robots taken after the crew landed come back, turned, when their time is up; with their burrow gone, they are lost. */
  private returnTaken(): void {
    const s = this.state;
    if (!s.taken.length) return;
    for (const t of [...s.taken]) {
      if (s.tick < t.back) continue;
      s.taken = s.taken.filter((x) => x !== t);
      const n = this.nest(t.nest);
      if (n && n.hp > 0) this.turn(t.robot, n, TURNED_HP, TURNED_DMG);
      else {
        this.ledger.transferAll(rAcc(t.robot), 'wreck');
        this.event('warn', `Robot #${t.robot.id} went down with the burrow that had it.`);
      }
    }
  }

  private alienStep(a: Alien): void {
    const s = this.state;
    if (a.hp <= 0) return; // killed this tick: cleanup counts it
    if (a.role === 'observer') return this.observerStep(a);
    const k = ALIEN_KIND_SPECS[a.kind];
    let pos = this.targetPos(a);
    if (!pos || (s.tick + a.id) % 25 === 0) {
      this.retarget(a);
      pos = this.targetPos(a);
    }
    if (!pos) {
      // Nothing worth attacking within reach: go home.
      if (this.alienWalk(a, a.wx, a.wy, k.speed)) {
        a.hp = 0;
        a.timer = -1; // went home (not a kill)
      }
      return;
    }
    const d2 = dist2(a.x, a.y, pos.x, pos.y);
    if (d2 > k.range * k.range) {
      this.alienWalk(a, pos.x, pos.y, k.speed);
      return;
    }
    if (a.target!.k === 'b') {
      const b = this.building(a.target!.id);
      if (b && a.robot && this.canSabotage(b)) {
        b.jam = SABOTAGE_TICKS;
        s.stats.sabotaged++;
        this.event('bad', `Turned robot #${a.robot.id} has switched off the ${BUILDINGS[b.kind].name.toLowerCase()}. It knows our controls.`);
        this.retarget(a);
        return;
      }
      // Spit flies in an arc from range; a berm on the way stops half of it.
      const pct = a.kind === 'spitter' && !this.alienPaths.clear(a.x, a.y, pos.x, pos.y) ? COVER_PCT : 100;
      if (b) b.hp -= Math.max(1, Math.floor((a.dmg * k.bldPct * pct) / 10_000));
    } else {
      const r = this.robot(a.target!.id);
      if (!r) return;
      const dmg = Math.max(1, Math.floor((a.dmg * k.dmgPct) / 100));
      // In cover every other blow lands (halving a blow of 1 would round to nothing).
      if (this.inCover(r) && ((s.tick + a.id) * COVER_PCT) % 100 >= COVER_PCT) return;
      r.hp -= dmg;
    }
  }

  private observerStep(a: Alien): void {
    if (!this.walk(a, a.wx, a.wy, ALIEN_KIND_SPECS[a.kind].speed)) return;
    if (a.timer > 0) {
      a.timer--;
      if (a.timer === 0) {
        const n = this.nest(a.nest);
        const c = n ? nestCenter(n) : { x: a.x, y: a.y };
        a.wx = c.x;
        a.wy = c.y;
      }
      return;
    }
    a.hp = 0; // home: it goes underground (not a kill)
    a.timer = -1;
  }

  private targetPos(a: Alien): { x: number; y: number } | null {
    if (!a.target) return null;
    if (a.target.k === 'b') {
      const b = this.building(a.target.id);
      return b ? buildingCenter(b) : null;
    }
    const r = this.robot(a.target.id);
    return r && !r.down ? { x: r.x, y: r.y } : null;
  }

  /**
   * Picks the nearest target, weighted by what the raid is after:
   * level 2 goes for mining equipment and miners near its territory (and
   * nothing further than NEST_TERRITORY + RAID_REACH from its burrow);
   * level 3 for factories and power; level 4 for power, then the habitat;
   * the arrival assault for the habitat and anything powered.
   */
  private retarget(a: Alien): void {
    const n = this.nest(a.nest);
    const home = n ? nestCenter(n) : { x: a.x, y: a.y };
    const leash =
      a.role === 'defender' ? NEST_DEFEND_REACH * TILE : a.role === 'raid' && a.lvl <= 2 ? (NEST_TERRITORY + RAID_REACH) * TILE : 0;
    const inReach = (x: number, y: number) => !leash || dist2(x, y, home.x, home.y) <= leash * leash;
    const habit = a.role === 'defender' ? null : this.habit();
    const turrets = habit === 'turrets' ? this.state.buildings.filter((b) => b.kind === 'turret' && b.built).map(buildingCenter) : [];
    let best: Alien['target'] = null;
    let bestScore = Infinity;
    for (const b of this.state.buildings) {
      if (b.kind === 'berm') continue; // an obstacle, never a goal
      if (a.robot && b.jam) continue; // it has done what it came to do there
      const c = buildingCenter(b);
      if (!inReach(c.x, c.y)) continue;
      let score = dist2(a.x, a.y, c.x, c.y);
      const k = b.kind;
      if (a.role === 'raid' && a.lvl <= 2) {
        if (k === 'waterplant' || k === 'printer' || k === 'smelter' || k === 'outpost') score = Math.floor((score * 3) / 10);
      } else if (a.role === 'raid' && a.lvl === 3) {
        if (k === 'waterplant' || k === 'printer' || k === 'smelter' || k === 'electrolyzer' || k === 'robotbay' || k === 'outpost' || k === 'solar' || k === 'battery') score = Math.floor((score * 3) / 10);
      } else if (a.role === 'raid') {
        if (k === 'solar' || k === 'battery') score = Math.floor((score * 2) / 10);
        else if (k === 'habitat') score = Math.floor((score * 4) / 10);
      } else {
        if (k === 'habitat') score = Math.floor((score * 5) / 10);
        else if (b.powered || BUILDINGS[k].solar) score = Math.floor((score * 7) / 10);
      }
      if (a.robot && this.canSabotage(b)) score = Math.floor((score * LEARN_TARGET_PCT) / 100);
      if (habit === 'turrets') {
        // They go around: what turrets cover seems further away, the more of them the further.
        for (const t of turrets) if (dist2(t.x, t.y, c.x, c.y) <= TURRET_RANGE * TURRET_RANGE) score += dist2(a.x, a.y, c.x, c.y);
      } else if ((habit === 'power' && (k === 'solar' || k === 'battery')) || (habit === 'mining' && (k === 'waterplant' || k === 'smelter' || k === 'outpost'))) {
        score = Math.floor((score * LEARN_TARGET_PCT) / 100);
      }
      if (score < bestScore) { bestScore = score; best = { k: 'b', id: b.id }; }
    }
    for (const r of this.state.robots) {
      if (a.kind === 'spitter') break; // spitters only attack buildings
      if (r.down) continue; // they lose interest in what no longer moves
      if (!inReach(r.x, r.y)) continue;
      let d = dist2(a.x, a.y, r.x, r.y);
      // Defenders go for the robots attacking their burrow; runners hunt robots
      // within RUNNER_HUNT; level-2 raids hunt the miners digging in their ground.
      if (a.role === 'defender') d = Math.floor((d * 2) / 10);
      else if (a.kind === 'runner' && d < RUNNER_HUNT * RUNNER_HUNT) d = Math.floor((d * 2) / 10);
      else if ((leash || (habit === 'mining' && d < RUNNER_HUNT * RUNNER_HUNT)) && r.tools.includes('mining')) d = Math.floor((d * 3) / 10);
      else if (d >= 300 * 300) continue;
      if (d < bestScore) { bestScore = d; best = { k: 'r', id: r.id }; }
    }
    a.target = best;
  }

  /** Target priority for turrets and armed robots: the nearest alien in range, ties to the lowest id. */
  private nearestAlien(x: number, y: number, range: number): Alien | undefined {
    let best: Alien | undefined;
    let bd = range * range;
    for (const a of this.state.aliens) {
      if (a.role === 'observer' || a.hp <= 0) continue; // watchers are left alone
      const d = dist2(x, y, a.x, a.y);
      if (d > bd || (best && d === bd && a.id > best.id)) continue;
      bd = d;
      best = a;
    }
    return best;
  }

  private chooseTargets(): void {
    for (const b of this.state.buildings) {
      b.firing = 0;
      if (b.kind !== 'turret' || !b.built || !b.enabled) continue;
      const c = buildingCenter(b);
      const a = this.nearestAlien(c.x, c.y, TURRET_RANGE);
      if (a) b.firing = a.id;
    }
    const range = this.armedRange();
    for (const r of this.state.robots) {
      r.firing = 0;
      r.firingNest = 0;
      if (!r.armed || r.dead || r.down) continue;
      const a = this.nearestAlien(r.x, r.y, range);
      if (a) {
        r.firing = a.id; // creatures first, also on the way to a burrow
        continue;
      }
      if (r.task?.type !== 'attack') continue;
      const n = this.nest(r.task.nest);
      if (!n || n.hp <= 0) continue;
      const c = nestCenter(n);
      if (dist2(r.x, r.y, c.x, c.y) <= range * range) r.firingNest = n.id;
    }
  }

  private combat(): void {
    const s = this.state;
    for (const b of s.buildings) {
      if (!b.firing || !b.powered) continue;
      const a = s.aliens.find((x) => x.id === b.firing);
      if (!a) continue;
      a.hp -= this.damageTo(a, TURRET_DPS, this.turretPct());
      a.by = 'turrets';
    }
    const dps = this.armedDps();
    for (const r of s.robots) {
      if (r.dead || r.down) continue;
      if (r.firing) {
        const a = s.aliens.find((x) => x.id === r.firing);
        if (!a) continue;
        a.hp -= this.damageTo(a, dps);
        a.by = 'arms';
      } else if (r.firingNest) {
        const n = this.nest(r.firingNest);
        if (n && n.hp > 0) this.hitNest(n, dps);
      }
    }
  }

  /** The colony damages a burrow: it grows angrier, sends defenders (nestActivity), and may collapse. */
  private hitNest(n: Nest, dmg: number): void {
    const s = this.state;
    n.hp = Math.max(0, n.hp - dmg);
    n.lastHit = s.tick;
    n.hitDamage += dmg;
    while (n.hitDamage >= NEST_HIT_STEP) {
      n.hitDamage -= NEST_HIT_STEP;
      this.addHostility(n, HOST_NEST_HIT);
    }
    if (n.hp > 0) return;
    // Destroyed: a ruin. No more raids, watchers or territory; every other burrow is enraged.
    n.hostility = 0;
    n.pressure = 0;
    n.nextRaid = 0;
    n.hitDamage = 0;
    s.stats.nestsDestroyed++;
    this.sway('military', TRUST_NEST_MILITARY);
    this.sway('science', TRUST_NEST_SCIENCE);
    const c = nestCenter(n);
    this.event('good', `The ${this.dir(c.x, c.y)} burrow has collapsed. Nothing more will come out of it.`);
    const others = s.nests.filter((o) => o.hp > 0);
    for (const o of others) this.addHostility(o, HOST_NEST_DESTROYED);
    // Neutral wording: the count would give away burrows the colony has not found.
    if (others.length) this.event('bad', `The ground trembles: the aliens felt the loss. Hostility surges by ${HOST_NEST_DESTROYED}.`);
  }

  private cleanup(): void {
    const s = this.state;
    for (const a of s.aliens) {
      if (a.hp > 0 || a.timer === -1) continue;
      if (a.robot) {
        // No specimen: the robot lies where it fell, for anyone to bring home.
        const r = a.robot;
        Object.assign(r, { x: a.x, y: a.y, hp: 0, dead: false, down: s.tick + DOWN_TICKS, task: null, charging: false, firing: 0, firingNest: 0, held: false, reclaim: true });
        s.robots.push(r);
        s.robots.sort((p, q) => p.id - q.id);
        this.event('good', `Turned robot #${r.id} is down. Bring it to the lander and its controller can be written back.`);
        continue;
      }
      s.stats.aliensKilled++;
      const n = this.nest(a.nest);
      if (n && n.hp > 0) this.addHostility(n, HOST_KILL);
      if (a.by) this.teach(a.by, LEARN_KILL);
      // It leaves a specimen where it fell (from the 'alien' source account).
      const d: Drop = { id: s.nextId++, x: a.x, y: a.y };
      s.drops.push(d);
      this.ledger.post('specimen', 'alien', dropAcc(d), 1);
    }
    s.aliens = s.aliens.filter((a) => a.hp > 0);

    for (const b of [...s.buildings]) {
      if (b.hp > 0) continue;
      this.ledger.transferAll(bAcc(b), 'wreck');
      s.buildings = s.buildings.filter((x) => x !== b);
      this.event('bad', `${BUILDINGS[b.kind].name}${b.built ? '' : ' (site)'} destroyed by aliens.`);
    }
    for (const r of [...s.robots]) {
      if (r.hp > 0) continue;
      if (!r.down) {
        // Out of action where it fell; whatever it carried stays with it.
        this.dropTask(r);
        r.hp = 0;
        r.down = s.tick + DOWN_TICKS;
        r.firing = 0;
        r.firingNest = 0;
        this.event('bad', `Robot #${r.id} is down. Another robot can bring it back to the lander within ${DOWN_TICKS} ticks.`);
        continue;
      }
      if (s.tick < r.down) continue;
      s.robots = s.robots.filter((x) => x !== r);
      const n = s.crewLanded && !r.held ? this.capturer(r) : undefined;
      if (n) {
        // What it carried goes with it: its account stays its own until it comes back.
        Object.assign(r, { down: 0, hp: ROBOT_HP, task: null, charging: false, firing: 0, firingNest: 0, reclaim: false });
        s.taken.push({ robot: r, nest: n.id, back: s.tick + TURN_TICKS });
        this.event('bad', `Robot #${r.id} was dragged into the ${this.dir(nestCenter(n).x, nestCenter(n).y)} burrow before anyone reached it.`);
        continue;
      }
      this.ledger.transferAll(rAcc(r), 'wreck');
      this.event('bad', `Robot #${r.id} was not recovered in time and is lost.`);
    }
  }

  /** The standing burrow that takes robot `r`, lost within CAPTURE_DIST of it (the nearest, by id on a tie). */
  private capturer(r: Robot): Nest | undefined {
    let best: Nest | undefined;
    let bd = CAPTURE_DIST * TILE * (CAPTURE_DIST * TILE);
    for (const n of this.liveNests()) {
      const c = nestCenter(n);
      const d = dist2(r.x, r.y, c.x, c.y);
      if (d <= bd && (!best || d < bd)) { bd = d; best = n; }
    }
    return best;
  }

  // ---------- crew and outcome ----------

  private checkCrew(): void {
    const s = this.state;
    if (s.tick !== CREW_LANDING_TICK - 1 || s.crewLanded) return;
    const h = this.habitatStatus();
    if (!h.ok) {
      const missing: string[] = [];
      if (!h.built) missing.push('no habitat');
      else {
        if (!h.powered) missing.push('habitat unpowered');
        if (h.water < HABITAT_WATER_KG) missing.push(`water ${h.water}/${HABITAT_WATER_KG} kg`);
        if (h.o2 < HABITAT_O2_KG) missing.push(`oxygen ${h.o2}/${HABITAT_O2_KG} kg`);
      }
      s.outcome = 'lost';
      s.outcomeReason = `The habitat was not ready when the crew arrived (${missing.join(', ')}). The landing was aborted.`;
      this.event('bad', s.outcomeReason);
      return;
    }
    s.crewLanded = true;
    s.crew.colonists = CREW_COLONISTS;
    s.crew.health = 100;
    const l = this.lander();
    if (l) this.ledger.post('module', 'earth', bAcc(l), CREW_MODULES);
    const hab = this.habitat();
    if (hab) this.ledger.post('food', 'earth', bAcc(hab), CREW_FOOD_KG);
    this.event('good', `The crew has landed! ${CREW_COLONISTS} colonists moved into the habitat with ${CREW_FOOD_KG} kg of food. They brought ${CREW_MODULES} weapon modules: select a robot and fit one.`);
    // Humans change everything: every burrow is roused, and stays at level 3 or more.
    s.hostilityFloor = HOST_CREW_FLOOR;
    for (const n of s.nests) n.hostility = Math.max(HOST_CREW_FLOOR, Math.min(HOSTILITY_MAX, n.hostility + HOST_CREW));
    this.event('bad', 'Every burrow felt the landing. The aliens are gathering to drive the humans out: an assault is coming.');
  }

  /**
   * The second ship, one tick before CREW2_TICK (like the first landing): it
   * needs room for everyone and the propellant reserve in the depots, which it
   * loads for its return flight. Its landing rouses the burrows again.
   */
  private checkShip2(): void {
    const s = this.state;
    // `>=`: should Act 2 ever begin after the ship is due, it is checked at once instead of never.
    if (s.tick < CREW2_TICK - 1 || s.act !== 2 || s.ship2Landed) return;
    const st = this.ship2Status();
    if (!st.ok) {
      const missing: string[] = [];
      if (st.room < st.need) missing.push(`habitat room for ${st.room} of ${st.need} colonists`);
      if (st.ch4 < RESERVE_CH4_KG) missing.push(`methane ${st.ch4}/${RESERVE_CH4_KG} kg`);
      if (st.o2 < RESERVE_O2_KG) missing.push(`oxygen ${st.o2}/${RESERVE_O2_KG} kg in the depots`);
      s.outcome = 'lost';
      s.outcomeReason = `The second ship could not land (${missing.join(', ')}). It turned back to Earth.`;
      this.event('bad', s.outcomeReason);
      return;
    }
    s.ship2Landed = true;
    // The ship loads its return propellant from the depots, in id order.
    let ch4 = RESERVE_CH4_KG;
    let o2 = RESERVE_O2_KG;
    for (const d of s.buildings) {
      if (d.kind !== 'fueldepot' || !d.built) continue;
      const a = Math.min(ch4, this.stock(d, 'ch4'));
      const b = Math.min(o2, this.stock(d, 'o2'));
      this.ledger.post('ch4', bAcc(d), 'ship', a);
      this.ledger.post('o2', bAcc(d), 'ship', b);
      ch4 -= a;
      o2 -= b;
    }
    s.crew.colonists += CREW2_COLONISTS;
    const parts = this.refuses('company') ? 0 : CREW2_PARTS + (this.trusts('company') ? COMPANY_HIGH_PARTS : 0);
    const l = this.lander();
    if (l) {
      this.ledger.post('parts', 'earth', bAcc(l), parts);
      this.ledger.post('module', 'earth', bAcc(l), CREW2_MODULES);
    }
    const hab = this.habitat();
    if (hab) this.ledger.post('food', 'earth', bAcc(hab), CREW2_FOOD_KG);
    this.event('good', `The second ship has landed: ${CREW2_COLONISTS} more colonists, ${CREW2_FOOD_KG} kg of food, ${parts ? `${parts} parts` : 'none of the parts the company had promised'} and ${CREW2_MODULES} weapon modules. It loaded the propellant reserve for its return.`);
    for (const n of s.nests) if (n.hp > 0) n.hostility = Math.max(s.hostilityFloor, Math.min(HOSTILITY_MAX, n.hostility + HOST_CREW));
    this.event('bad', 'The burrows felt the second landing. Another assault is coming.');
  }

  /**
   * Life support, every LIFE_PERIOD ticks once the crew has landed: the
   * colonists use oxygen, water and food from the habitats (in id order).
   * A period with any shortfall, no powered habitat or too little room
   * costs health; at zero health a colonist dies.
   */
  private lifeSupport(): void {
    const s = this.state;
    const c = s.crew;
    if (!s.crewLanded || c.colonists <= 0 || s.tick % LIFE_PERIOD !== 0) return;
    const habs = this.habitats();
    const need = this.crewNeeds();
    const short: string[] = [];
    for (const m of ['o2', 'water', 'food'] as const) {
      let left = need[m];
      for (const h of habs) {
        const q = Math.min(left, this.stock(h, m));
        this.ledger.post(m, bAcc(h), 'metabolised', q);
        left -= q;
      }
      if (left > 0) short.push(m === 'o2' ? 'oxygen' : m);
    }
    if (!habs.some((h) => h.powered)) short.push('power');
    if (habs.length * HABITAT_CAPACITY < c.colonists) short.push('room');
    if (!short.length) {
      c.health = Math.min(100, c.health + CREW_HEALTH_GAIN);
      return;
    }
    c.health = Math.max(0, c.health - (this.trusts('colonists') ? COLONISTS_HIGH_LOSS : CREW_HEALTH_LOSS));
    this.sway('colonists', TRUST_SHORTAGE);
    if (c.health > 0) {
      this.event('warn', `The colonists are suffering (no ${short.join(', no ')}): health ${c.health}%.`);
      return;
    }
    c.colonists--;
    c.deaths++;
    this.sway('colonists', TRUST_DEATH);
    c.health = CREW_HEALTH_AFTER_DEATH;
    this.event('bad', `A colonist has died (no ${short.join(', no ')}). ${c.colonists} left.`);
  }

  // ---------- the people of the colony (Act 2) ----------

  /** True while a group trusts the player enough to give more, or so little that it refuses. */
  trusts(f: Faction): boolean {
    return this.state.people.stance[f] > 0;
  }
  refuses(f: Faction): boolean {
    return this.state.people.stance[f] < 0;
  }
  /** True while an accepted project is under way. */
  runs(p: Project): boolean {
    return this.state.people.running.some((r) => r.id === p);
  }
  /** Turrets whose reach covers a habitat: those at work, or those still being built. */
  turretsAtHome(done = true): number {
    const homes = this.habitats().map(buildingCenter);
    let n = 0;
    for (const b of this.state.buildings) {
      if (b.kind !== 'turret' || b.built !== done || !b.enabled) continue;
      const c = buildingCenter(b);
      if (homes.some((h) => dist2(h.x, h.y, c.x, c.y) <= TURRET_RANGE * TURRET_RANGE)) n++;
    }
    return n;
  }
  /** How far a promise has come, for those that are measured, or null. */
  promise(p: Project, from: number): { have: number; need: number } | null {
    if (p === 'advance') return { have: Math.max(0, this.state.stats.metalMade - from), need: ADVANCE_METAL_KG };
    if (p === 'pantry') return { have: this.habitats().reduce((q, h) => q + this.stock(h, 'food'), 0), need: PANTRY_KG };
    if (p === 'shelter') return { have: Math.max(0, this.turretsAtHome() - from), need: 1 };
    return null;
  }
  /** Why the open proposal cannot be accepted now, or null if it can. */
  canAccept(p: Project): string | null {
    const o = this.state.people.offer;
    if (!o || (o.id !== p && o.rival !== p)) return 'Nobody is asking for that now';
    const l = this.lander();
    const parts = PROJECTS[p].parts;
    return parts && (!l || this.stock(l, 'parts') < parts) ? `Needs ${parts} parts at the lander` : null;
  }
  /** The burrow the soldiers would strike: the nearest one known and standing. */
  private strikeTarget(): Nest | undefined {
    let best: Nest | undefined;
    let bd = Infinity;
    for (const n of this.state.nests) {
      if (n.hp <= 0 || !n.discovered) continue;
      const d = tileDist(n.tx, n.ty, this.cx, this.cy);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }
  /** Whether a project makes sense in the colony as it is. */
  private worthAsking(p: Project): boolean {
    const built = (k: BuildingKind) => this.state.buildings.some((b) => b.kind === k && b.built);
    if (p === 'quiet' || p === 'probe') return this.state.nests.some((n) => n.hp > 0);
    if (p === 'gunners') return built('turret');
    if (p === 'strike') return !!this.strikeTarget();
    if (p === 'advance') return built('smelter');
    if (p === 'overdrive') return built('smelter') || built('electrolyzer');
    // Nobody asks for full shelves in front of full shelves.
    if (p === 'pantry') return this.habitats().length > 0 && this.promise(p, 0)!.have < PANTRY_KG;
    return this.habitats().length > 0;
  }

  /** Moves a group's trust, once there are people. Crossing a limit changes what it will do. */
  private sway(f: Faction, by: number): void {
    const p = this.state.people;
    if (!this.state.crewLanded) return;
    p.trust[f] = Math.max(0, Math.min(100, p.trust[f] + by));
    const t = p.trust[f];
    const was = p.stance[f];
    const now = t <= TRUST_LOW || (was < 0 && t < TRUST_LOW_END) ? -1 : t >= TRUST_HIGH || (was > 0 && t > TRUST_HIGH_END) ? 1 : 0;
    if (now === was) return;
    p.stance[f] = now;
    const { name, high, low } = FACTION_SPECS[f];
    if (now < 0) this.event('bad', `${name}: they no longer trust you. ${low}.`);
    else if (now > 0) this.event('good', `${name}: they trust you. ${high}.`);
    else this.event(was < 0 ? 'good' : 'warn', was < 0 ? `${name}: they are back at work.` : `${name}: they are not so sure of you any more.`);
  }

  /** Proposals, one at a time, and the end of the projects under way. */
  private politics(): void {
    const s = this.state;
    const p = s.people;
    for (const r of [...p.running]) {
      // A promise is kept the moment it is met; anything else runs its time.
      const goal = this.promise(r.id, r.from);
      if (s.tick < r.end && !(goal && goal.have >= goal.need)) continue;
      p.running = p.running.filter((x) => x !== r);
      this.settleProject(r.id, r.from);
    }
    if (p.offer && s.tick >= p.offer.until) {
      const { id, rival } = p.offer;
      p.offer = null;
      for (const x of rival ? [id, rival] : [id]) {
        p.asked.push(x);
        const { by, title } = PROJECTS[x];
        this.event('warn', `${FACTION_SPECS[by].name}: "${title}" never got an answer.`);
        this.sway(by, TRUST_SILENCE);
      }
    }
    if (p.next === 0) p.next = s.tick + OFFER_FIRST;
    if (s.tick < p.next || p.offer || (s.act === 2 && s.tick >= CREW2_TICK - OFFER_QUIET)) return;
    p.next = s.tick + OFFER_EVERY;
    // Whoever has been given least goes first; between them, chance. Then the group most against it brings its own.
    const times = (f: Faction) => p.asked.filter((x) => PROJECTS[x].by === f).length;
    const left = PROJECT_IDS.filter((x) => !p.asked.includes(x) && !this.runs(x) && this.worthAsking(x));
    const fresh = left.filter((x) => !p.last.includes(x));
    const open = fresh.length ? fresh : left;
    if (!open.length) return;
    const least = open.reduce((m, x) => Math.min(m, times(PROJECTS[x].by)), 99);
    const pool = open.filter((x) => times(PROJECTS[x].by) === least);
    const id = pool[this.rng.int(pool.length)];
    const { by, against, title } = PROJECTS[id];
    const others = left.filter((x) => PROJECTS[x].by !== by);
    const foes = others.filter((x) => PROJECTS[x].by === against);
    const set = foes.length ? foes : others;
    const rival = set.length ? set[this.rng.int(set.length)] : null;
    p.offer = { id, rival, until: s.tick + OFFER_OPEN };
    p.last = rival ? [id, rival] : [id];
    this.event('info', rival
      ? `Two proposals, and only one can go ahead: "${title}" (${FACTION_SPECS[by].name}) or "${PROJECTS[rival].title}" (${FACTION_SPECS[PROJECTS[rival].by].name}).`
      : `${FACTION_SPECS[by].name}: a proposal, "${title}".`);
  }

  private answer(id: Project, yes: boolean): void {
    const s = this.state;
    const p = s.people;
    const o = p.offer;
    if (!o || (o.id !== id && o.rival !== id)) return;
    const other = o.id === id ? o.rival : o.id;
    const { by, against, title, parts, ticks } = PROJECTS[id];
    if (!yes) {
      p.offer = null;
      if (other) {
        // Neither: nobody is pleased, and nobody insists.
        p.asked.push(id, other);
        this.event('info', `You turned down both "${title}" and "${PROJECTS[other].title}".`);
        this.sway(PROJECTS[other].by, TRUST_NO);
        return this.sway(by, TRUST_NO);
      }
      p.asked.push(id);
      this.event('info', `You turned down "${title}".`);
      this.sway(against, TRUST_NO_RIVAL);
      return this.sway(by, TRUST_NO);
    }
    const why = this.canAccept(id);
    if (why) return this.event('warn', why);
    p.offer = null;
    p.asked.push(id);
    const l = this.lander();
    if (l) {
      if (parts) this.ledger.post('parts', bAcc(l), 'projects', parts);
      if (id === 'advance') this.ledger.post('parts', 'earth', bAcc(l), ADVANCE_PARTS);
    }
    p.running.push({ id, end: s.tick + ticks, from: id === 'advance' ? s.stats.metalMade : id === 'shelter' ? this.turretsAtHome() : 0 });
    s.stats.projects++;
    this.event('good', `"${title}" goes ahead.`);
    this.sway(by, TRUST_YES);
    this.sway(other ? PROJECTS[other].by : against, TRUST_AGAINST);
  }

  /** What comes of a project when its time is up. */
  private settleProject(id: Project, from: number): void {
    const s = this.state;
    const { by, title } = PROJECTS[id];
    const goal = this.promise(id, from);
    if (goal) {
      const kept = goal.have >= goal.need;
      if (!kept) s.stats.projectsFailed++;
      if (kept && id === 'pantry') s.crew.health = 100;
      this.event(kept ? 'good' : 'bad', kept ? `You kept your word on "${title}".` : `"${title}": you did not keep your word (${goal.have} of ${goal.need}).`);
      return this.sway(by, kept ? TRUST_KEPT : TRUST_BROKEN);
    }
    if (id === 'quiet') {
      s.people.calm += QUIET_CALM;
      for (const n of s.nests) if (n.hp > 0) n.hostility = Math.max(this.hostilityFloorOf(n), n.hostility - QUIET_CALM);
      s.research.points += QUIET_POINTS;
      this.event('good', `Nobody dug, and the ground went quiet. Every burrow is calmer (−${QUIET_CALM}), and the scientists have recordings (+${QUIET_POINTS} research).`);
      return this.sway(by, TRUST_KEPT);
    }
    const mistake = this.rng.int(MISTAKE_ONE_IN) === 0;
    if (mistake) s.stats.projectsFailed++;
    if (id === 'probe') {
      s.research.points += PROBE_POINTS;
      this.event('good', `The instrument heard something moving in time, far below (+${PROBE_POINTS} research).`);
      let near: Nest | undefined;
      for (const n of s.nests) if (n.hp > 0 && (!near || tileDist(n.tx, n.ty, this.cx, this.cy) < tileDist(near.tx, near.ty, this.cx, this.cy))) near = n;
      if (mistake && near) {
        this.addHostility(near, PROBE_ANGER);
        const c = nestCenter(near);
        this.event('bad', `The instrument was felt too: something stirs to the ${this.dir(c.x, c.y)}.`);
      }
    } else if (id === 'strike') {
      const n = this.strikeTarget();
      if (!n) return;
      const c = nestCenter(n);
      if (mistake) {
        for (const o of s.nests) if (o.hp > 0) this.addHostility(o, STRIKE_ANGER);
        this.event('bad', `The charges fell short of the ${this.dir(c.x, c.y)} burrow. All it did was wake them.`);
      } else {
        this.event('good', `The charges went off inside the ${this.dir(c.x, c.y)} burrow.`);
        this.hitNest(n, Math.floor((NEST_HP * STRIKE_PCT) / 100));
      }
    } else if (id === 'gunners') {
      const r = mistake ? s.robots.find((x) => !x.down && !x.held) : undefined;
      if (r) {
        r.hp = Math.max(1, r.hp - Math.floor(ROBOT_HP / 2));
        this.event('bad', `Somebody tired at a turret fired on robot #${r.id}. The soldiers have stepped down.`);
      } else this.event('info', 'The soldiers have stepped down from the turrets.');
    } else {
      const b = mistake ? s.buildings.find((x) => x.built && x.enabled && BUILDINGS[x.kind].recipe) : undefined;
      if (b) {
        b.hp = Math.max(1, b.hp - Math.floor(BUILDINGS[b.kind].hp / 2));
        this.event('bad', `The ${BUILDINGS[b.kind].name.toLowerCase()} could not take the pace and broke. The plants are back to normal.`);
      } else this.event('info', 'The plants are back to their normal pace.');
    }
    this.sway(by, mistake ? 0 : TRUST_KEPT);
  }

  /** Act 1 has been completed: Act 2 begins, with the cargo the crew brought. */
  private startAct2(): void {
    const s = this.state;
    s.act = 2;
    s.act2Tick = s.tick;
    const l = this.lander();
    if (l) this.ledger.post('parts', 'earth', bAcc(l), ACT2_PARTS);
    // The burrows regroup after the assault: each falls back to its floor (expansion and kills raise it again).
    for (const n of s.nests) {
      if (n.hp <= 0) continue;
      n.hostility = this.hostilityFloorOf(n);
      n.pressure = 0;
    }
    this.event('good', 'The crew is safe and the arrival assault is beaten. Act 1 complete!');
    this.event('warn', 'The burrows have pulled back to regroup. They will grow angrier as the colony expands, and every creature killed counts.');
    this.event(
      'info',
      `Act 2 · Arrival and growth. The second ship lands on sol ${CREW2_TICK / TICKS_PER_SOL} with ${CREW2_COLONISTS} more colonists: ` +
        `it needs habitat room for everyone and ${RESERVE_CH4_KG} kg methane + ${RESERVE_O2_KG} kg oxygen in fuel depots. ` +
        `The crew unpacked ${ACT2_PARTS} parts; greenhouses, CO2 capture, the Sabatier reactor, fuel depots and the armory can now be built.`,
    );
  }

  // ---------- what lies under Mars (Act 3) ----------

  /** Nobody digs on a burrow's ground: for a while (the scientists' project), or for good (the agreement). */
  offLimits(): boolean {
    return this.runs('quiet') || this.state.truth.path === 'coexistence';
  }
  /** What an opening still needs for the chosen path, in units of its material. */
  openingLacks(o: Opening): number {
    const p = this.state.truth.path;
    return p ? Math.max(0, PATHS[p].each - o.given) : 0;
  }
  /** How much closer to waking it gets every WAKE_PERIOD ticks, digging aside. */
  wakeRate(): number {
    const { path } = this.state.truth;
    return WAKE_BASE + this.state.nests.filter((n) => n.hp <= 0).length * WAKE_RUIN + (path ? PATHS[path].wake : 0);
  }
  /** Ticks until it wakes by itself, at the present rate. */
  wakesIn(): number {
    return Math.max(0, Math.ceil((WAKE_MAX - this.state.truth.wake) / this.wakeRate()) * WAKE_PERIOD);
  }
  /** Why a path cannot be chosen now, or null if it can. */
  canChoose(p: Path): string | null {
    const t = this.state.truth;
    if (this.state.act !== 3) return 'There is nothing to decide yet';
    if (t.path) return 'It is decided';
    if (t.openings.some((o) => !o.heard)) return 'Listen at every opening first';
    const { by } = PATHS[p];
    return this.refuses(by) ? `${FACTION_SPECS[by].name} refuse${by === 'company' ? 's' : ''}: win back their trust first` : null;
  }

  /** The second crew is safe: the ground opens. */
  private startAct3(): void {
    const s = this.state;
    s.act = 3;
    s.act3Tick = s.tick;
    const rng = new Rng(s.seed ^ 0x5d1e33);
    const near = this.primaryNest() ?? s.nests[0];
    const list = s.truth.openings;
    for (const spec of OPENINGS) {
      const c = spec.from === 'burrow' && near ? near : { tx: this.cx, ty: this.cy };
      // Crowded ground: look a little further out each time.
      for (let wider = 0; wider < 20; wider++) {
        const free: { tx: number; ty: number }[] = [];
        for (let ty = 1; ty < MAP_H - 1; ty++) {
          for (let tx = 1; tx < MAP_W - 1; tx++) {
            const i = ty * MAP_W + tx;
            const d = tileDist(tx, ty, c.tx, c.ty);
            if (d < spec.min || d > spec.max + wider || this.world.ground[i] !== FLAT || this.isIce(tx, ty) || this.world.minerals[i] || this.occupied(tx, ty)) continue;
            if (list.some((o) => tileDist(o.tx, o.ty, tx, ty) < OPENING_SPACING) || s.anomalies.some((a) => a.tx === tx && a.ty === ty) || s.mouths.some((m) => m.tx === tx && m.ty === ty)) continue;
            if (s.nests.some((n) => tileDist(n.tx, n.ty, tx, ty) < 3)) continue;
            free.push({ tx, ty });
          }
        }
        if (!free.length) continue;
        list.push({ id: s.nextId++, ...free[rng.int(free.length)], work: 0, heard: false, given: 0 });
        break;
      }
    }
    let fresh = 0;
    for (const o of list) { const c = nestCenter(o); fresh += this.reveal(c.x, c.y, OPENING_REVEAL); }
    if (fresh > 0) this.checkDiscoveries();
    for (const n of s.nests) {
      if (n.hp <= 0) continue;
      n.hostility = this.hostilityFloorOf(n);
      n.pressure = 0;
      n.nextRaid = 0;
    }
    // The groups may bring back what they asked for before.
    s.people.asked = [];
    s.people.last = [];
    s.people.next = s.tick + OFFER_FIRST;
    this.event('good', `The second crew is safe and its arrival assault is beaten: ${s.crew.colonists} colonists live on Mars. Act 2 complete!`);
    this.event('bad', `The ground has opened in ${list.length} places, and something under it is pulsing. Every burrow has gone still.`);
    this.event('warn', 'Act 3 · The truth. The pulse is getting faster. Robots will listen at each opening; then somebody has to decide.');
  }

  /** The clock under the ground. */
  private truth(): void {
    const s = this.state;
    const t = s.truth;
    if (s.rover) for (const o of t.openings) { const c = nestCenter(o); if (dist2(s.rover.x, s.rover.y, c.x, c.y) <= STUDY_REACH * STUDY_REACH) this.listen(o); }
    if (t.path && t.hold && s.tick === t.hold - HOLD_TICKS + LAST_ASSAULT_DELAY && PATHS[t.path].assault) this.assault({ count: PATHS[t.path].assault, ...LAST_ASSAULT }, WAVE_MIX[WAVE_MIX.length - 1]);
    if (s.tick % WAKE_PERIOD !== 0 || t.hold) return;
    const before = t.wake;
    t.wake += this.wakeRate();
    for (const pct of [50, 75, 90]) {
      const at = Math.floor((WAKE_MAX * pct) / 100);
      if (before < at && t.wake >= at) this.event('bad', `The pulse under Mars is at ${pct}% of the rhythm it is climbing to. ${t.path ? 'There is less time than we thought.' : 'Nobody has decided what to do.'}`);
    }
  }

  private listen(o: Opening): void {
    if (o.heard || ++o.work < LISTEN_TICKS) return;
    const s = this.state;
    const n = s.truth.openings.filter((x) => x.heard).length;
    o.heard = true;
    s.research.points += LISTEN_POINTS;
    this.sway('science', TRUST_STUDY);
    this.event('good', `${TRUTHS[Math.min(n, TRUTHS.length - 1)]} (+${LISTEN_POINTS} research)`);
    if (s.truth.openings.every((x) => x.heard)) this.event('warn', 'We know what it is. Now the colony has to choose what to do about it.');
  }

  private choosePath(p: Path): void {
    const why = this.canChoose(p);
    if (why) return this.event('warn', `${why}.`);
    const s = this.state;
    s.truth.path = p;
    const { name, goal, by, against } = PATHS[p];
    this.event('good', `It is decided: "${name}". ${goal}.`);
    this.sway(by, TRUST_PATH_FOR);
    this.sway(against, TRUST_PATH_AGAINST);
    if (p === 'conquest') for (const n of s.nests) if (n.hp > 0) this.addHostility(n, CONQUEST_ANGER);
    if (p === 'coexistence') for (const r of s.robots) if (r.task?.type === 'attack' || r.task?.type === 'mine') this.dropTask(r);
  }

  /** Listening comes before any other work, one robot at each opening; then carrying, a few at a time. */
  private openingJob(r: Robot): Task | null {
    const t = this.state.truth;
    const l = this.lander();
    const safe = t.openings.filter((o) => { const c = nestCenter(o); return !this.danger(c.x, c.y); });
    const mute = this.nearest(r, safe.filter((o) => !o.heard && !this.reservedBy((x) => x.type === 'listen' && x.opening === o.id)), nestCenter);
    if (mute) return { type: 'listen', opening: mute.id };
    if (!t.path || t.hold || !l) return null;
    const { material, keep } = PATHS[t.path];
    const load = Math.floor(this.loadKg(r) / KG_PER_UNIT[material]);
    let carriers = 0;
    for (const x of this.state.robots) if (x.task?.type === 'give') carriers++;
    if (carriers * 2 >= this.state.robots.length) return null; // the colony still has to live
    // One opening at a time, the nearest first: each one finished counts.
    const o = safe.filter((x) => this.openingLacks(x) > 0).sort((a, b) => tileDist(a.tx, a.ty, this.cx, this.cy) - tileDist(b.tx, b.ty, this.cx, this.cy) || a.id - b.id)[0];
    if (!o || this.stock(l, material) - keep < Math.min(load, 4, this.openingLacks(o))) return null;
    return { type: 'give', opening: o.id, phase: 'fetch' };
  }

  /** A robot puts its load into an opening. */
  private give(o: Opening, r: Robot): void {
    const s = this.state;
    const t = s.truth;
    if (!t.path) return;
    const { material } = PATHS[t.path];
    const q = Math.min(this.cargo(r, material), this.openingLacks(o));
    this.ledger.post(material, rAcc(r), 'deep', q);
    o.given += q;
    if (this.openingLacks(o)) return;
    const c = nestCenter(o);
    const where = `The opening to the ${this.dir(c.x, c.y)}`;
    if (t.path === 'coexistence') {
      s.people.calm += PACT_CALM;
      for (const n of s.nests) n.hostility = Math.max(0, n.hostility - PACT_CALM);
      this.event('good', `${where} has its water back. The burrows felt it: hostility falls by ${PACT_CALM}.`);
    } else if (t.path === 'awakening') {
      for (const n of s.nests) if (n.hp > 0) this.addHostility(n, JOIN_ANGER);
      this.event('good', `${where} is joined to the colony. It gives us power, and the burrows do not like it.`);
    } else this.event('good', `${where} is mined.`);
    if (t.openings.some((x) => this.openingLacks(x))) return;
    t.hold = s.tick + HOLD_TICKS;
    this.event('warn', {
      coexistence: 'The pulse is slowing. If the colony lasts one more sol, they will know that we meant it.',
      conquest: 'Every charge is in place. The soldiers need one sol to clear the tunnels under our own feet. Hold on.',
      awakening: 'It has noticed us. In one sol it will be awake, and we have to be here to answer.',
    }[t.path]);
  }

  private checkEnding(): void {
    const s = this.state;
    const t = s.truth;
    const end = (outcome: 'won' | 'lost', ending: Ending, reason: string) => { s.outcome = outcome; s.ending = ending; s.outcomeReason = reason; };
    const people = `${s.crew.colonists} people live on Mars`;
    if (t.path === 'conquest' && (s.nests.every((n) => n.hp <= 0) || (t.hold && s.tick >= t.hold))) {
      for (const n of s.nests) n.hp = 0;
      end('won', 'conquest', `The burrows are gone, and what they tended has gone silent under us. ${people}, and nothing else does.`);
    } else if (t.hold && s.tick >= t.hold) {
      if (t.path === 'coexistence') end('won', 'coexistence', `The pulse has slowed to one beat a day again. ${people}, beside those who were here first, within limits both have to keep.`);
      else end('won', 'awakening', `It is awake, and the first thing it heard was us. ${people}. The war was a small part of something neither side understands yet.`);
    } else if (!t.hold && t.wake >= WAKE_MAX) end('lost', 'awakening', 'It woke by itself, and nobody was there to answer. The ground closed over the colony and the burrows alike.');
  }

  private checkOutcome(): void {
    const s = this.state;
    if (s.outcome) return;
    const calm = !s.aliens.some((a) => a.role !== 'observer');
    if (!this.lander()) {
      s.outcome = 'lost';
      s.outcomeReason = 'The lander was destroyed.';
    } else if (s.crewLanded && !this.habitat()) {
      s.outcome = 'lost';
      s.outcomeReason = 'The habitat was destroyed with the crew inside.';
    } else if (s.crewLanded && s.crew.colonists <= 0) {
      s.outcome = 'lost';
      s.outcomeReason = 'Every colonist has died.';
    } else if (s.act === 1 && s.crewLanded && s.waveIndex >= WAVES.length && calm) {
      this.startAct2();
    } else if (s.act === 2 && s.ship2Landed && s.waveIndex >= ALL_WAVES.length && calm) {
      this.startAct3();
    } else if (s.act === 3) this.checkEnding();
    if (s.outcome === 'lost' && s.crewLanded && !s.ending) s.ending = 'extinction';
    const end = s.outcome as State['outcome']; // checkEnding may have set it
    if (end) this.event(end === 'won' ? 'good' : 'bad', s.outcomeReason);
  }

  // ---------- power ----------

  private dispatchPower(): void {
    const s = this.state;
    const L = this.ledger;
    for (const b of s.buildings) b.powered = false;
    let gen = 0;
    const sun = sunFactor(s.tick);
    const dust = dustFactor(s.tick);
    for (const b of s.buildings) {
      const peak = BUILDINGS[b.kind].solar;
      if (!peak || !b.built || !b.enabled) continue;
      const e = joulesPerTick(Math.floor((peak * sun * dust) / 1_000_000));
      if (e > 0) L.post('J', 'sun', 'grid', e);
      gen += e;
    }
    if (s.truth.path === 'awakening') {
      const e = joulesPerTick(JOIN_W * s.truth.openings.filter((o) => this.openingLacks(o) === 0).length);
      L.post('J', 'deep', 'grid', e);
      gen += e;
    }
    const stores = s.buildings.filter((b) => b.built && BUILDINGS[b.kind].storage);
    // Loads in priority order. `reserve` is load shedding: a load may only draw
    // on the batteries while they hold more than that percentage, so life
    // support and defence keep power through the night.
    const demands: { amount: number; to: string; reserve: number; b?: Building }[] = [];
    for (const b of s.buildings) {
      if (b.kind === 'habitat' && b.built && b.enabled) demands.push({ amount: joulesPerTick(BUILDINGS.habitat.power), to: 'used', reserve: 0, b });
    }
    for (const b of s.buildings) {
      if (b.kind === 'turret' && b.built && b.enabled)
        demands.push({ amount: joulesPerTick(BUILDINGS.turret.power + (b.firing ? this.turretFireW() : 0)), to: 'used', reserve: 0, b });
    }
    for (const r of s.robots) {
      if (!r.charging || r.task?.type !== 'charge') continue;
      const c = this.building(r.task.at);
      if (!c) continue;
      const need = Math.min(joulesPerTick(BUILDINGS[c.kind].chargeW ?? 0), ROBOT_BATTERY - this.battery(r));
      if (need > 0) demands.push({ amount: need, to: rAcc(r), reserve: CHARGE_RESERVE });
    }
    for (const b of s.buildings) {
      if (b.kind === 'robotbay' && b.built && b.enabled && b.queue > 0 && this.stock(b, 'parts') >= ROBOT_BAY_PARTS)
        demands.push({ amount: joulesPerTick(BUILDINGS.robotbay.power), to: bAcc(b), reserve: FACTORY_RESERVE, b });
    }
    // Life support before industry: the plants that make water and oxygen draw first, then the rest in id order.
    const lifeFirst = (b: Building) => (b.kind === 'waterplant' ? 0 : b.kind === 'electrolyzer' ? 1 : 2);
    const byNeed = s.buildings.slice().sort((x, y) => lifeFirst(x) - lifeFirst(y) || x.id - y.id);
    for (const b of byNeed) {
      if (BUILDINGS[b.kind].recipe && b.built && b.enabled && !b.jam && this.canWork(b))
        demands.push({ amount: joulesPerTick(BUILDINGS[b.kind].power), to: 'used', reserve: FACTORY_RESERVE, b });
      else if (b.kind === 'lab' && b.built && b.enabled && (b.work > 0 || this.stock(b, 'specimen') >= 1))
        demands.push({ amount: joulesPerTick(BUILDINGS.lab.power), to: 'used', reserve: FACTORY_RESERVE, b });
      else if (b.kind === 'co2capture' && b.built && b.enabled && (b.work > 0 || this.stock(b, 'co2') * KG_PER_UNIT.co2 < CO2_CAPTURE_CAP))
        demands.push({ amount: joulesPerTick(BUILDINGS.co2capture.power), to: 'used', reserve: FACTORY_RESERVE, b });
    }

    let demandJ = 0;
    let servedJ = 0;
    let shortfall = false;
    const usable = (st: Building, reserve: number) =>
      Math.max(0, L.get(bAcc(st), 'J') - Math.floor((BUILDINGS[st.kind].storage! * reserve) / 100));
    for (const d of demands) {
      demandJ += d.amount;
      let avail = L.get('grid', 'J');
      for (const st of stores) avail += usable(st, d.reserve);
      if (avail < d.amount) {
        shortfall = true;
        continue;
      }
      let need = d.amount;
      const fromGrid = Math.min(need, L.get('grid', 'J'));
      L.post('J', 'grid', d.to, fromGrid);
      need -= fromGrid;
      for (const st of stores) {
        if (need === 0) break;
        const take = Math.min(need, usable(st, d.reserve));
        L.post('J', bAcc(st), d.to, take);
        need -= take;
      }
      servedJ += d.amount;
      if (d.b) d.b.powered = true;
    }
    let surplus = L.get('grid', 'J');
    let storedJ = 0;
    let capacityJ = 0;
    for (const st of stores) {
      const cap = BUILDINGS[st.kind].storage!;
      const room = cap - L.get(bAcc(st), 'J');
      const q = Math.max(0, Math.min(room, surplus));
      L.post('J', 'grid', bAcc(st), q);
      surplus -= q;
      storedJ += L.get(bAcc(st), 'J');
      capacityJ += cap;
    }
    if (surplus > 0) L.post('J', 'grid', 'curtailed', surplus);
    this.power = { generatedJ: gen, demandJ, servedJ, curtailedJ: surplus, storedJ, capacityJ, shortfall };
  }

  /** Outposts live off their own panel, and work only while they have supplies. */
  private runOutposts(): void {
    const s = this.state;
    const L = this.ledger;
    for (const b of s.buildings) {
      if (b.kind !== 'outpost' || !b.built) continue;
      const acc = bAcc(b);
      const sun = joulesPerTick(Math.floor((OUTPOST_SOLAR_W * sunFactor(s.tick) * dustFactor(s.tick)) / 1_000_000));
      L.post('J', 'sun', acc, Math.max(0, Math.min(sun, OUTPOST_STORAGE_J - L.get(acc, 'J'))));
      if (!this.supplied(b)) continue;
      if ((s.tick + b.id) % OUTPOST_UPKEEP === 0) {
        L.post('parts', acc, 'embodied', 1);
        if (this.stock(b, 'parts') === 0) this.event('bad', `The outpost to the ${this.dir(b.tx * TILE, b.ty * TILE)} has run out of supplies and shut down.`);
      }
      for (const r of s.robots) {
        if (!r.charging || r.task?.type !== 'charge' || r.task.at !== b.id) continue;
        L.post('J', acc, rAcc(r), Math.min(joulesPerTick(OUTPOST_CHARGE_W), ROBOT_BATTERY - this.battery(r), L.get(acc, 'J')));
      }
      if (this.offLimits() && this.territoryAt(b.tx, b.ty)?.inside) continue;
      const what = this.depositAt(b.tx, b.ty);
      const need = joulesPerTick(OUTPOST_DRILL_W);
      if (!what || L.get(acc, 'J') < need || this.stock(b, what) >= OUTPOST_STORE_KG) continue;
      L.post('J', acc, 'used', need);
      b.powered = true;
      b.work++;
      if (b.work < OUTPOST_DIG_TICKS) continue;
      b.work = 0;
      L.post(what, 'ground', acc, OUTPOST_DIG_KG);
      s.stats.outpostKg += OUTPOST_DIG_KG;
      if (what === 'ore') s.stats.oreMined += OUTPOST_DIG_KG;
      for (const n of s.nests) if (n.hp > 0 && tileDist(b.tx, b.ty, n.tx, n.ty) <= NEST_TERRITORY) this.dugNear(n);
    }
  }

  private outputKg(b: Building): number {
    const rec = BUILDINGS[b.kind].recipe!;
    let kg = 0;
    for (const m of Object.keys(rec.outputs) as Material[]) kg += this.stock(b, m) * KG_PER_UNIT[m];
    return kg;
  }

  private canWork(b: Building): boolean {
    const spec = BUILDINGS[b.kind];
    const rec = spec.recipe!;
    if (b.work > 0) return true;
    if (this.outputKg(b) >= (spec.outputCap ?? Infinity)) return false;
    for (const [m, q] of Object.entries(rec.inputs) as [Material, number][]) if (this.stock(b, m) < q) return false;
    return true;
  }

  private runFactories(): void {
    const s = this.state;
    for (const b of s.buildings) {
      if (!b.powered) continue;
      const rec = BUILDINGS[b.kind].recipe;
      if (rec) {
        // The company's overdrive adds half again to everything; colonists who stop work make no weapons.
        if (b.kind === 'armory' && this.refuses('colonists')) continue;
        b.work += this.runs('overdrive') && s.tick % 2 === 0 ? 2 : 1;
        if (b.work >= rec.ticks) {
          this.ledger.convert(bAcc(b), rec.inputs, rec.outputs);
          b.work = 0;
          s.stats.waterMade += b.kind === 'waterplant' ? (rec.outputs.water ?? 0) : 0;
          s.stats.o2Made += rec.outputs.o2 ?? 0;
          s.stats.partsPrinted += rec.outputs.parts ?? 0;
          s.stats.metalMade += rec.outputs.metal ?? 0;
          s.stats.ch4Made += rec.outputs.ch4 ?? 0;
          s.stats.foodMade += rec.outputs.food ?? 0;
          s.stats.modulesMade += rec.outputs.module ?? 0;
        }
      } else if (b.kind === 'co2capture') {
        // No inputs but power: the CO2 comes from the 'atmosphere' source account.
        b.work++;
        if (b.work >= CO2_CAPTURE_TICKS) {
          b.work = 0;
          this.ledger.post('co2', 'atmosphere', bAcc(b), CO2_CAPTURE_KG);
          s.stats.co2Captured += CO2_CAPTURE_KG;
        }
      } else if (b.kind === 'lab') {
        // Analysis: the specimen's mass goes to the 'analysed' sink; the result is research points (state, not a material).
        b.work++;
        if (b.work >= LAB_TICKS) {
          b.work = 0;
          this.ledger.post('specimen', bAcc(b), 'analysed', 1);
          s.research.points += LAB_POINTS + (this.trusts('science') ? SCIENCE_HIGH_POINTS : 0);
          s.stats.specimens++;
          if (s.stats.specimens === 1) this.event('good', `First alien specimen analysed: +${LAB_POINTS} research points. Spend them in the colony panel.`);
        }
      } else if (b.kind === 'robotbay') {
        if (this.refuses('colonists')) continue;
        b.work++;
        if (b.work >= ROBOT_BAY_TICKS) {
          b.work = 0;
          b.queue--;
          this.ledger.post('parts', bAcc(b), 'embodied', ROBOT_BAY_PARTS);
          const c = buildingCenter(b);
          const r = this.addRobot(c.x, c.y + 60);
          this.ledger.post('J', bAcc(b), rAcc(r), Math.min(ROBOT_BAY_START_J, this.stock(b, 'J')));
          this.ledger.post('J', bAcc(b), 'used', this.stock(b, 'J'));
          s.stats.robotsBuilt++;
          this.event('good', `Robot bay assembled robot #${r.id}. It has no upgrades yet.`);
        }
      }
    }
  }

  // ---------- robots ----------

  private drainRobots(): void {
    for (const r of this.state.robots) {
      if (r.dead || r.down) continue;
      let w = r.active ? ROBOT_ACTIVE_W : ROBOT_IDLE_W;
      if (r.firing || r.firingNest) w += ROBOT_ARMED_FIRE_W;
      const need = joulesPerTick(w);
      const has = this.battery(r);
      if (has >= need) {
        this.ledger.post('J', rAcc(r), 'used', need);
        continue;
      }
      this.ledger.post('J', rAcc(r), 'used', has);
      r.dead = true;
      r.charging = false;
      r.firing = 0;
      r.firingNest = 0;
      this.event('warn', `Robot #${r.id} ran out of battery and stopped. Another robot must bring it a charge.`);
    }
  }

  private dropTask(r: Robot): void {
    r.task = null;
    r.charging = false;
  }

  private robotStep(r: Robot): void {
    r.active = false;
    if (r.dead || r.down) return;
    // Critically low while besieging a burrow: break off and go charge, or the robot
    // drains to zero in front of the burrow and every rescue walks into the defenders.
    if (r.firingNest && r.task?.type === 'attack' && this.batteryPct(r) < ROBOT_LOW / 2) {
      r.firingNest = 0;
      this.event('warn', `Robot #${r.id} broke off its attack to recharge.`);
      this.dropTask(r);
    }
    if (r.firing || r.firingNest) {
      r.active = true;
      return; // stand and fight
    }
    if (r.task && r.task.type !== 'charge' && r.task.type !== 'rescue' && this.batteryPct(r) < ROBOT_LOW / 2 && !this.carrying(r)) {
      if (r.task.type === 'attack') this.event('warn', `Robot #${r.id} broke off its attack to recharge.`);
      this.dropTask(r); // critically low: drop the job and go charge
    }
    if (!r.task) r.task = this.chooseTask(r);
    if (!r.task) return;
    this.doTask(r);
  }

  private reservedBy(pred: (t: Task) => boolean): boolean {
    return this.state.robots.some((x) => x.task !== null && pred(x.task));
  }

  private nearest<T>(r: Robot, items: T[], pos: (t: T) => { x: number; y: number }): T | undefined {
    let best: T | undefined;
    let bd = Infinity;
    for (const it of items) {
      const p = pos(it);
      const d = dist2(r.x, r.y, p.x, p.y);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  private chargers(): Building[] {
    // An outpost charges from its own battery: worth the walk only while it holds a good part of a charge.
    return this.state.buildings.filter((b) => b.built && b.enabled && (BUILDINGS[b.kind].chargeW || (this.supplied(b) && this.stock(b, 'J') > Math.floor(ROBOT_BATTERY / 2))));
  }

  private chooseTask(r: Robot): Task | null {
    if (this.carrying(r)) return { type: 'return' };
    const pct = this.batteryPct(r);
    if (pct < ROBOT_LOW) {
      const c = this.nearest(r, this.chargers(), buildingCenter);
      if (c) return { type: 'charge', at: c.id };
    }
    if (r.fitPending) {
      const tool = r.fitPending;
      r.fitPending = null;
      return { type: 'fit', tool };
    }
    if (r.armPending) {
      r.armPending = false;
      return { type: 'arm' };
    }
    if (pct > 50) {
      const dead = this.state.robots.filter((x) => x.dead && !x.down && x !== r && !this.reservedBy((t) => t.type === 'rescue' && t.target === x.id));
      const d = this.nearest(r, dead, (x) => x);
      if (d) return { type: 'rescue', target: d.id };
      const fallen = this.state.robots.filter((x) => x.down && x !== r && this.canRecover(r, x) && !this.reservedBy((t) => t.type === 'recover' && t.target === x.id));
      const f = this.nearest(r, fallen, (x) => x);
      const at = f && this.mendingPlace(f);
      if (f && at) return { type: 'recover', target: f.id, phase: 'go', work: 0, at: at.id };
    }
    const asked = this.sampleJob(r, 'first');
    if (asked) return asked;
    const deep = this.state.act === 3 ? this.openingJob(r) : null;
    if (deep) return deep;
    const cats = JOB_CATEGORIES.filter((c) => this.state.priorities[c] > 0)
      .map((c, i) => ({ c, score: this.state.priorities[c] * 10 + (skilled(r, c) ? 20 : 0) - i }))
      .sort((a, b) => b.score - a.score);
    for (const { c } of cats) {
      const t = this.findJob(c, r);
      if (t) return t;
    }
    return null;
  }

  /**
   * Sites that may draw on `parts` parts at the lander: oldest first, each taking all it lacks before
   * the next. Spread over every site at once, scarce parts would finish none of them.
   */
  private fundedSites(parts: number): Set<number> {
    const out = new Set<number>();
    let left = parts;
    for (const b of this.state.buildings) {
      const lack = this.siteLacks(b, 'parts');
      if (lack === 0) continue;
      if (left <= 0) break;
      out.add(b.id);
      left -= lack;
    }
    return out;
  }

  /** An open, known mouth that robot `r` may go and fill: unarmed ones wait until no creature is near it. */
  private canFill(r: Robot, m: Mouth): boolean {
    const c = nestCenter(m);
    return this.mouthOpen(m) && this.isExplored(m.tx, m.ty) && (r.armed || (this.state.tick >= m.opens + TUNNEL_SETTLE && !this.danger(c.x, c.y)));
  }

  /** Is it worth going for a fallen robot now? Not without parts to mend it, nor unarmed into a fight. */
  private canRecover(r: Robot, fallen: Robot): boolean {
    return !!this.mendingPlace(fallen) && (r.armed || !this.danger(fallen.x, fallen.y));
  }
  /** The nearest place that can mend a fallen robot now: the lander or a supplied outpost, with the parts for it. */
  private mendingPlace(fallen: Robot): Building | undefined {
    return this.nearest(fallen, this.state.buildings.filter((b) => (b.kind === 'lander' || this.supplied(b)) && this.stock(b, 'parts') >= RECOVER_PARTS), buildingCenter);
  }

  private findJob(c: JobCategory, r: Robot): Task | null {
    const l = this.lander();
    if (!l) return null;
    const lp = this.stock(l, 'parts');
    if (c === 'build') {
      const funded = this.fundedSites(lp);
      const sites = this.state.buildings.filter(
        (b) => {
          if (b.built || this.reservedBy((t) => t.type === 'build' && t.site === b.id)) return false;
          const parts = this.siteLacks(b, 'parts');
          const stone = this.siteLacks(b, 'regolith');
          // Ready to assemble, or something it lacks is waiting at the lander.
          return (!parts && !stone) || (parts > 0 && funded.has(b.id)) || (stone > 0 && this.stock(l, 'regolith') > 0);
        },
      );
      const site = this.nearest(r, sites, buildingCenter);
      if (site) return { type: 'build', site: site.id, phase: this.siteLacks(site, 'parts') || this.siteLacks(site, 'regolith') ? 'fetch' : 'work' };
    }
    if (c === 'repair') {
      if (this.stock(l, 'regolith') >= FILL_LOAD_KG) {
        const open = this.state.mouths.filter((m) => this.canFill(r, m) && !this.reservedBy((t) => t.type === 'fill' && t.mouth === m.id));
        const m = this.nearest(r, open, nestCenter);
        if (m) return { type: 'fill', mouth: m.id, phase: 'fetch', work: 0 };
      }
      const hurt = this.state.buildings.filter(
        (b) => b.built && (lp > 0 || b.kind === 'berm') && b.hp < BUILDINGS[b.kind].hp && !this.reservedBy((t) => t.type === 'repair' && t.target === b.id),
      );
      const b = this.nearest(r, hurt, buildingCenter);
      if (b) return { type: 'repair', target: b.id, phase: 'fetch', work: 0 };
    }
    // Nothing to dig until somebody finds out where: that is mining work too.
    if (c === 'mine') return (this.reservedBy((t) => t.type === 'sample') ? null : this.sampleJob(r, 'lacking')) ?? this.mineJob(r);
    if (c === 'scout') return this.scoutJob(r);
    if (c === 'haul') {
      // Act 1: specimens first, but one collector at a time so life-support hauling goes on.
      // Act 2: the colonists' food, water and the fuel chain come first; specimens when nothing else waits.
      const act2 = this.state.act >= 2;
      if (!act2 && !this.reservedBy((t) => t.type === 'collect')) {
        const t = this.collectJob(r);
        if (t) return t;
      }
      // One hauler for each load waiting, so a far plant is not left full while robots stand idle.
      const jobs = this.haulJobs().filter((j) => {
        let going = 0;
        for (const x of this.state.robots) if (x.task?.type === 'haul' && x.task.phase === 'pickup' && x.task.from === j.from && x.task.material === j.material) going += this.loadKg(x);
        return this.stock(this.building(j.from)!, j.material) * KG_PER_UNIT[j.material] > going;
      });
      const j = this.nearest(r, jobs, (x) => buildingCenter(this.building(x.from)!));
      if (j) return { type: 'haul', from: j.from, to: j.to, material: j.material, phase: 'pickup' };
      if (act2 && !this.reservedBy((t) => t.type === 'collect')) return this.collectJob(r);
    }
    return null;
  }

  /** A lab that still wants specimens (counting those on their way), or undefined. */
  private labWanting(): Building | undefined {
    for (const b of this.state.buildings) {
      if (b.kind !== 'lab' || !b.built) continue;
      let coming = 0;
      for (const x of this.state.robots) if (x.task?.type === 'collect' && x.task.to === b.id) coming++;
      if (this.stock(b, 'specimen') + coming < LAB_SPECIMEN_CAP) return b;
    }
    return undefined;
  }

  /** Fetch the nearest specimen on the ground (not right next to a standing burrow) for a lab. */
  private collectJob(r: Robot): Task | null {
    const s = this.state;
    if (!s.drops.length) return null;
    const lab = this.labWanting();
    if (!lab) return null;
    const keepOut = COLLECT_KEEP_OUT * TILE;
    const free = s.drops.filter((d) => {
      for (const n of s.nests) {
        const c = nestCenter(n);
        if (n.hp > 0 && dist2(d.x, d.y, c.x, c.y) < keepOut * keepOut) return false;
      }
      return !this.reservedBy((t) => t.type === 'collect' && t.drop === d.id);
    });
    const d = this.nearest(r, free, (x) => x);
    return d ? { type: 'collect', drop: d.id, to: lab.id, phase: 'pickup' } : null;
  }

  /** The smelters have work to do: not while plenty of metal lies waiting. */
  private wantsMetal(): boolean {
    const l = this.lander();
    return !!l && this.stock(l, 'metal') < METAL_ENOUGH_KG;
  }

  /**
   * What the colony is short of, most pressing first: stone for the open
   * sites, then ice for a water plant running dry, ore for the smelters, and
   * only then stocks to lay by. Nobody digs ice before there is a plant to melt it.
   */
  private digOrder(): Dug[] {
    const s = this.state;
    const l = this.lander()!;
    const built = s.buildings.filter((b) => b.built);
    const plants = built.filter((b) => b.kind === 'waterplant');
    const smelters = this.wantsMetal() ? built.filter((b) => b.kind === 'smelter') : [];
    let stone = 0;
    for (const b of s.buildings) stone += this.siteLacks(b, 'regolith');
    const haveStone = this.stock(l, 'regolith');
    const out: Dug[] = [];
    if (stone > haveStone) out.push('regolith');
    if (plants.some((b) => this.stock(b, 'ice') < 20)) out.push('ice');
    if (smelters.some((b) => this.stock(b, 'ore') < 80)) out.push('ore');
    if (haveStone < stone + STONE_PILE_KG) out.push('regolith');
    if (plants.some((b) => this.stock(b, 'ice') < 60)) out.push('ice');
    if (smelters.some((b) => this.stock(b, 'ore') < 160) || this.stock(l, 'ore') < ORE_PILE_KG) out.push('ore');
    return out;
  }

  private mineJob(r: Robot): Task | null {
    const mode = this.state.minerMode;
    for (const what of this.digOrder()) {
      if (mode !== 'auto' && what !== mode) continue;
      const t = this.digTask(r, what);
      if (t) return t;
    }
    return null;
  }

  /** The nearest place to dig `what`, and where to take it, or null when none is known. */
  private digTask(r: Robot, what: Dug): Task | null {
    const s = this.state;
    const l = this.lander()!;
    const pool = what === 'ice'
      ? s.buildings.filter((b) => b.kind === 'waterplant' && b.built && this.stock(b, 'ice') < 60)
      : what === 'ore' ? s.buildings.filter((b) => b.kind === 'smelter' && b.built && this.stock(b, 'ore') < 160) : [];
    const dest = this.nearest(r, pool, buildingCenter) ?? l;
    const dc = buildingCenter(dest);
    if (what === 'regolith') {
      // Stone is everywhere: the first side of the lander that is not a slope.
      const sides = [[0, 150], [150, 0], [-150, 0], [0, -150]].map(([dx, dy]) => ({ x: dc.x + dx, y: dc.y + dy }));
      const at = sides.find((p) => p.x >= 0 && p.y >= 0 && p.x < MAP_W * TILE && p.y < MAP_H * TILE && this.world.ground[Math.floor(p.y / TILE) * MAP_W + Math.floor(p.x / TILE)] !== MOUNTAIN) ?? sides[0];
      return { type: 'mine', what, dest: dest.id, x: at.x, y: at.y, phase: 'go', work: 0 };
    }
    // The known tile closest to where it goes, avoiding alien territory unless it is four times closer.
    let best: { tx: number; ty: number } | undefined;
    let bd = Infinity;
    for (const it of what === 'ice' ? this.world.iceTiles : this.world.mineralTiles) {
      if (!(what === 'ice' ? this.iceKnown(it.tx, it.ty) : this.oreKnown(it.tx, it.ty)) || (what === 'ore' && this.occupied(it.tx, it.ty))) continue;
      let d = dist2(dc.x, dc.y, it.tx * TILE + 50, it.ty * TILE + 50);
      if (this.territoryAt(it.tx, it.ty)?.inside) {
        if (this.offLimits()) continue; // the scientists asked for silence there, or it was promised
        d *= 4;
      }
      if (d < bd) { bd = d; best = it; }
    }
    if (!best) return null;
    return { type: 'mine', what, dest: dest.id, x: best.tx * TILE + 50, y: best.ty * TILE + 50, phase: 'go', work: 0 };
  }

  /** Everything that should be moved between buildings right now. */
  haulJobs(): { from: number; to: number; material: Material }[] {
    const s = this.state;
    const l = this.lander();
    if (!l) return [];
    const jobs: { from: number; to: number; material: Material }[] = [];
    const add = (from: Building, to: Building | undefined, material: Material) => {
      if (to && to !== from) jobs.push({ from: from.id, to: to.id, material });
    };
    const built = s.buildings.filter((b) => b.built);
    const act2 = s.act >= 2;
    const hab = this.habitat();
    const habWater = hab ? this.stock(hab, 'water') : 0;
    const habO2 = hab ? this.stock(hab, 'o2') : 0;
    const habFood = hab ? this.stock(hab, 'food') : 0;
    // Act 1 fills the habitat to the landing requirement; Act 2 keeps a smaller buffer and
    // sends the rest of the water and oxygen to fuel production.
    const waterTarget = act2 ? HABITAT_KEEP_KG : HABITAT_WATER_KG + 20;
    const o2Target = act2 ? HABITAT_KEEP_KG : HABITAT_O2_KG + 20;
    const electrolyzers = built.filter((b) => b.kind === 'electrolyzer' && this.stock(b, 'water') < 27);
    const plants = built.filter((b) => b.kind === 'waterplant' && this.stock(b, 'ice') < 30);
    const printers = built.filter((b) => b.kind === 'printer' && this.stock(b, 'metal') < 60);
    const smelters = built.filter((b) => b.kind === 'smelter' && b.enabled);
    // Metal promised to the openings is not printed, unless there is hardly a part left.
    const saveMetal = this.state.truth.path === 'awakening' && !this.state.truth.hold && this.stock(l, 'parts') >= Math.floor(PARTS_FEW / 2);
    const oreDest = (): Building | undefined => smelters.find((b) => this.stock(b, 'ore') < 160);
    // Hydrogen on its way round: the smelters need some in stock to keep going.
    const wantMetal = this.wantsMetal();
    const needH2 = wantMetal && smelters.some((b) => this.stock(b, 'h2') < 6);
    const bays = built.filter((b) => b.kind === 'robotbay' && b.queue > 0 && this.stock(b, 'parts') < ROBOT_BAY_PARTS);
    const greenhouses = built.filter((b) => b.kind === 'greenhouse' && b.enabled);
    const sabatiers = built.filter((b) => b.kind === 'sabatier' && b.enabled);
    const depotFor = (m: Material) => built.find((b) => b.kind === 'fueldepot' && this.depotAccepts(b, m) > 0);
    const armory = built.find((b) => b.kind === 'armory' && b.enabled && this.stock(b, 'parts') < 4);
    const needO2 = hab ? habO2 < o2Target : true;
    const waterDest = (): Building => {
      if (!act2) {
        if (electrolyzers.length && (needO2 || needH2)) return electrolyzers[0];
        if (hab && habWater < waterTarget) return hab;
        return l;
      }
      if (electrolyzers.length && needH2 && habWater >= Math.floor(waterTarget / 2)) return electrolyzers[0];
      if (hab && habWater < waterTarget) return hab;
      const gh = greenhouses.find((b) => this.stock(b, 'water') < 18);
      if (gh) return gh;
      // Promised water goes to the openings, by way of the lander, before it is split for anything but breathing.
      if (this.state.truth.path === 'coexistence' && !this.state.truth.hold && !needO2) return l;
      return electrolyzers[0] ?? l;
    };
    const o2Dest = (): Building | undefined => {
      if (hab && habO2 < o2Target) return hab;
      const d = depotFor('o2');
      if (d && this.stockOf('fueldepot', 'o2') < RESERVE_O2_KG) return d;
      return l;
    };
    const ch4Dest = (): Building | undefined => {
      const d = depotFor('ch4');
      return d && this.stockOf('fueldepot', 'ch4') < RESERVE_CH4_KG ? d : l;
    };
    const h2Dest = (): Building | undefined => {
      const smelter = wantMetal ? smelters.find((b) => this.stock(b, 'h2') < 9) : undefined;
      const fuel = sabatiers.find((b) => this.stock(b, 'h2') < 10);
      return (this.stock(l, 'parts') < PARTS_FEW ? smelter ?? fuel : fuel ?? smelter) ?? l;
    };
    // Greenhouses first (food), then the Sabatier reactors.
    const co2Dest = (): Building | undefined =>
      greenhouses.find((b) => this.stock(b, 'co2') < 44) ?? sabatiers.find((b) => this.stock(b, 'co2') < 22);
    const foodDest = (): Building | undefined => (hab && habFood < HABITAT_FOOD_TARGET ? hab : l);
    for (const b of built) {
      if (b.kind === 'waterplant' && this.stock(b, 'water') >= 10) add(b, waterDest(), 'water');
      if (b.kind === 'electrolyzer') {
        if (this.stock(b, 'o2') >= 8) add(b, o2Dest(), 'o2');
        if (this.stock(b, 'h2') >= 3) add(b, h2Dest(), 'h2');
      }
      if (b.kind === 'printer' && this.stock(b, 'parts') >= 2) add(b, l, 'parts');
      if (b.kind === 'smelter') {
        if (this.stock(b, 'metal') >= 10) add(b, (saveMetal ? undefined : printers[0]) ?? l, 'metal');
        if (this.stock(b, 'water') >= 9) add(b, waterDest(), 'water');
      }
      if (b.kind === 'co2capture' && this.stock(b, 'co2') >= 10) add(b, co2Dest(), 'co2');
      if (b.kind === 'greenhouse') {
        if (this.stock(b, 'food') >= 15) add(b, foodDest(), 'food');
        if (this.stock(b, 'o2') >= 16) add(b, o2Dest(), 'o2');
      }
      if (b.kind === 'sabatier') {
        if (this.stock(b, 'ch4') >= 4) add(b, ch4Dest(), 'ch4');
        if (this.stock(b, 'water') >= 9) add(b, waterDest(), 'water');
      }
      if (b.kind === 'armory' && this.stock(b, 'module') >= 1) add(b, l, 'module');
    }
    if (this.stock(l, 'ice') >= 10 && plants.length) jobs.push({ from: l.id, to: plants[0].id, material: 'ice' });
    if (this.stock(l, 'ore') >= 10) add(l, oreDest(), 'ore');
    if (this.stock(l, 'metal') >= 5 && printers.length && !saveMetal) jobs.push({ from: l.id, to: printers[0].id, material: 'metal' });
    if (this.stock(l, 'parts') >= 1 && bays.length) jobs.push({ from: l.id, to: bays[0].id, material: 'parts' });
    else if (armory && this.stock(l, 'parts') >= ARMORY_PARTS_KEEP && this.stock(l, 'module') < ARMORY_MODULE_STOCK) add(l, armory, 'parts');
    if (this.stock(l, 'water') >= 10) add(l, waterDest(), 'water');
    if (this.stock(l, 'o2') >= 8) add(l, o2Dest(), 'o2');
    if (this.stock(l, 'h2') >= 2) add(l, h2Dest(), 'h2');
    if (this.stock(l, 'ch4') >= 4) add(l, ch4Dest(), 'ch4');
    if (this.stock(l, 'co2') >= 10) add(l, co2Dest(), 'co2');
    if (this.stock(l, 'food') >= 10) add(l, foodDest(), 'food');
    for (const b of built) {
      if (b.kind !== 'outpost' || !b.enabled) continue;
      const c = buildingCenter(b);
      if (this.danger(c.x, c.y)) continue; // nobody walks into a raid: this is how an outpost gets cut off
      if (this.stock(b, 'parts') < OUTPOST_LOW && this.stock(l, 'parts') >= OUTPOST_PARTS_KEEP) add(l, b, 'parts');
      if (this.stock(b, 'ice') >= 20) add(b, plants[0] ?? l, 'ice');
      if (this.stock(b, 'ore') >= 20) add(b, oreDest() ?? l, 'ore');
    }
    const lab = built.find((b) => b.kind === 'lab' && this.stock(b, 'specimen') < LAB_SPECIMEN_CAP);
    if (this.stock(l, 'specimen') >= 1 && lab) jobs.push({ from: l.id, to: lab.id, material: 'specimen' });
    return jobs;
  }

  /** Puts the core a robot carries on the lander's bench. */
  private handCore(r: Robot, l: Building): void {
    const q = this.cargo(r, 'core');
    if (!q) return;
    const p = this.state.prospects.find((x) => x.status === 'robot' && x.by === r.id);
    this.ledger.post('core', rAcc(r), p ? bAcc(l) : 'analysed', q);
    if (p) { p.status = 'bench'; p.work = 0; }
  }

  private goTo(r: Robot, b: Building): boolean {
    const c = buildingCenter(b);
    const off = ((r.id % 5) - 2) * 18;
    r.active = true;
    return this.walk(r, c.x + off, c.y + off, robotSpeed(r));
  }

  private doTask(r: Robot): void {
    const t = r.task!;
    const L = this.ledger;
    const l = this.lander();
    const fast = (c: JobCategory) => skilled(r, c);
    const speed = robotSpeed(r);
    switch (t.type) {
      case 'return': {
        if (!l) return this.dropTask(r);
        if (!this.goTo(r, l)) return;
        this.handCore(r, l);
        for (const m of MATERIALS) if (m !== 'J') L.post(m, rAcc(r), bAcc(l), this.cargo(r, m));
        return this.dropTask(r);
      }
      case 'charge': {
        const c = this.building(t.at);
        if (!c || !c.built) return this.dropTask(r);
        if (!r.charging) {
          if (this.goTo(r, c)) r.charging = true;
          return;
        }
        // Full, or the outpost has no more to give: try elsewhere.
        if (this.batteryPct(r) >= ROBOT_FULL || (c.kind === 'outpost' && (!this.supplied(c) || this.stock(c, 'J') === 0))) this.dropTask(r);
        return;
      }
      case 'arm': {
        if (!l) return this.dropTask(r);
        if (!this.goTo(r, l)) return;
        if (this.stock(l, 'module') >= 1) {
          L.post('module', bAcc(l), rAcc(r), 1);
          r.armed = true;
          this.event('good', `Robot #${r.id} fitted with a weapon module.`);
        }
        return this.dropTask(r);
      }
      case 'fit': {
        if (!l) return this.dropTask(r);
        if (!this.goTo(r, l)) return;
        const spec = TOOLS[t.tool];
        if (this.stock(l, 'parts') >= spec.parts && r.tools.length < MAX_TOOLS) {
          L.post('parts', bAcc(l), 'embodied', spec.parts);
          r.tools.push(t.tool);
          this.state.stats.toolsFitted++;
          this.event('good', `Robot #${r.id} fitted with ${spec.name.toLowerCase()}.`);
        } else this.event('warn', `${spec.name}: not enough parts left at the lander.`);
        return this.dropTask(r);
      }
      case 'rescue': {
        const d = this.robot(t.target);
        if (!d || !d.dead) return this.dropTask(r);
        r.active = true;
        if (!this.walk(r, d.x + 40, d.y, speed)) return;
        const give = Math.min(RESCUE_J, this.battery(r) - Math.floor(ROBOT_BATTERY / 5));
        if (give > 0) {
          L.post('J', rAcc(r), rAcc(d), give);
          d.dead = false;
          this.event('good', `Robot #${r.id} recharged robot #${d.id}.`);
        }
        return this.dropTask(r);
      }
      case 'fill': {
        const m = this.state.mouths.find((x) => x.id === t.mouth);
        if (!m || !l) return this.dropTask(r);
        const held = L.get(rAcc(r), 'regolith');
        if (t.phase === 'fetch') {
          if (held < FILL_LOAD_KG) {
            if (!this.goTo(r, l)) return;
            const q = Math.min(FILL_LOAD_KG - held, this.stock(l, 'regolith'));
            if (held + q < FILL_LOAD_KG) return this.dropTask(r);
            L.post('regolith', bAcc(l), rAcc(r), q);
          }
          t.phase = 'deliver';
          return;
        }
        if (!this.canFill(r, m)) return this.dropTask(r);
        r.active = true;
        const c = nestCenter(m);
        if (t.phase === 'deliver') {
          if (this.walk(r, c.x, c.y, speed)) t.phase = 'work';
          return;
        }
        t.work += fast('repair') ? 2 : 1;
        if (t.work < FILL_TICKS) return;
        L.post('regolith', rAcc(r), 'embodied', FILL_LOAD_KG);
        m.filled += FILL_LOAD_KG;
        if (m.filled < FILL_STONE_KG) return this.dropTask(r); // another load, by whoever is free
        this.state.mouths = this.state.mouths.filter((x) => x !== m);
        this.state.stats.tunnelsFilled++;
        const n = this.nest(m.nest);
        if (n && n.hp > 0) this.addHostility(n, HOST_FILL);
        this.event('good', `Robot #${r.id} filled the tunnel to the ${this.dir(c.x, c.y)}.`);
        return this.dropTask(r);
      }
      case 'recover': {
        const d = this.robot(t.target);
        const place = this.building(t.at);
        if (!d || !d.down || !place) return this.dropTask(r);
        if (t.phase === 'go') {
          if (!this.canRecover(r, d)) return this.dropTask(r);
          r.active = true;
          if (this.walk(r, d.x, d.y, speed)) t.phase = 'drag';
          return;
        }
        d.down++; // in good hands: its time stops running out
        if (t.phase === 'drag') {
          const c = buildingCenter(place);
          r.active = true;
          const there = this.walk(r, c.x, c.y + 60, Math.floor((speed * DRAG_PCT) / 100));
          d.x = r.x;
          d.y = r.y;
          if (there) t.phase = 'mend';
          return;
        }
        r.active = true;
        t.work += fast('repair') ? 2 : 1;
        if (t.work < RECOVER_TICKS) return;
        if (this.stock(place, 'parts') < RECOVER_PARTS) return this.dropTask(r); // used up meanwhile: pick a place again
        L.post('parts', bAcc(place), 'embodied', RECOVER_PARTS);
        d.down = 0;
        d.hp = RECOVER_HP;
        this.state.stats.robotsRecovered++;
        if (d.held) {
          d.held = false;
          this.state.stats.robotsFreed++;
          this.state.research.points += HELD_POINTS;
          if (!this.state.crewLanded) this.state.stray = { robot: d.id, next: this.state.tick + STRAY_FIRST, left: STRAY_TIMES };
          this.event('good', `Robot #${d.id} is back on its feet. Its memory holds six hours of a signal it never recorded. (+${HELD_POINTS} research)`);
        } else if (d.reclaim) {
          d.reclaim = false;
          this.state.stats.robotsReclaimed++;
          this.event('good', `Robot #${d.id} is ours again: its controller was written over, and we wrote it back.`);
        } else this.event('good', `Robot #${r.id} brought robot #${d.id} back and mended it.`);
        return this.dropTask(r);
      }
      case 'build': {
        const site = this.building(t.site);
        if (!site || site.built || !l) return this.dropTask(r);
        const loads = ['parts', 'regolith'] as const;
        if (t.phase === 'fetch') {
          if (loads.some((m) => L.get(rAcc(r), m) > 0)) { t.phase = 'deliver'; return; }
          // Parts first, then the stone for its foundations: whichever the lander has.
          const m = loads.find((x) => this.siteLacks(site, x) > 0 && this.stock(l, x) > 0 && (x !== 'parts' || this.fundedSites(this.stock(l, 'parts')).has(site.id)));
          if (!m) return this.dropTask(r);
          if (!this.goTo(r, l)) return;
          L.post(m, bAcc(l), rAcc(r), Math.min(Math.floor(this.carryKg(r) / KG_PER_UNIT[m]), this.siteLacks(site, m), this.stock(l, m)));
          t.phase = 'deliver';
          return;
        }
        if (t.phase === 'deliver') {
          if (!this.goTo(r, site)) return;
          site.partsDelivered += L.get(rAcc(r), 'parts');
          for (const m of loads) L.post(m, rAcc(r), bAcc(site), L.get(rAcc(r), m));
          t.phase = loads.some((m) => this.siteLacks(site, m) > 0) ? 'fetch' : 'work';
          return;
        }
        if (!this.goTo(r, site)) return;
        site.progress += fast('build') ? 2 : 1;
        if (site.progress >= BUILDINGS[site.kind].buildTicks) {
          site.built = true;
          site.hp = BUILDINGS[site.kind].hp;
          for (const m of ['parts', 'regolith'] as const) L.post(m, bAcc(site), 'embodied', this.stock(site, m));
          if (site.kind === 'berm') this.state.stats.bermsBuilt++;
          else this.event('good', `${BUILDINGS[site.kind].name} complete.`);
          this.dropTask(r);
        }
        return;
      }
      case 'repair': {
        const b = this.building(t.target);
        if (!b || !l) return this.dropTask(r);
        if (t.phase === 'fetch') {
          if (b.kind !== 'berm' && L.get(rAcc(r), 'parts') < 1) {
            if (!this.goTo(r, l)) return;
            if (this.stock(l, 'parts') < 1) return this.dropTask(r);
            L.post('parts', bAcc(l), rAcc(r), 1);
          }
          t.phase = 'deliver';
          return;
        }
        if (!this.goTo(r, b)) return;
        t.work += fast('repair') ? 2 : 1;
        if (t.work >= REPAIR_TICKS) {
          b.hp = Math.min(BUILDINGS[b.kind].hp, b.hp + REPAIR_HP);
          if (b.kind !== 'berm') {
            L.post('parts', rAcc(r), 'embodied', 1);
            this.state.stats.repairs++;
          }
          this.dropTask(r);
        }
        return;
      }
      case 'mine': {
        const dest = this.building(t.dest);
        if (!dest) return this.dropTask(r);
        if (t.phase === 'go') {
          r.active = true;
          if (this.walk(r, t.x, t.y, speed)) t.phase = 'dig';
          return;
        }
        if (t.phase === 'dig') {
          r.active = true;
          t.work++;
          if (t.work >= MINE_TICKS) {
            let kg = fast('mine') ? MINE_KG : Math.floor(MINE_KG / 2);
            if (t.what === 'regolith') {
              kg = Math.floor((kg * STONE_PCT) / 100);
              this.state.stats.stoneMined += kg;
            } else if (t.what === 'ore') {
              kg = Math.floor((kg * DEPOSIT_PCT) / 100);
              this.state.stats.oreMined += kg;
            }
            L.post(t.what, 'ground', rAcc(r), kg);
            t.phase = 'deliver';
            // Digging in a burrow's territory angers it.
            const mx = Math.floor(t.x / TILE);
            const my = Math.floor(t.y / TILE);
            for (const n of this.state.nests) if (n.hp > 0 && tileDist(mx, my, n.tx, n.ty) <= NEST_TERRITORY) this.dugNear(n);
          }
          return;
        }
        if (!this.goTo(r, dest)) return;
        L.post(t.what, rAcc(r), bAcc(dest), L.get(rAcc(r), t.what));
        return this.dropTask(r);
      }
      case 'scout': {
        if (this.isExplored(t.tx, t.ty)) return this.dropTask(r);
        r.active = true;
        if (!this.walk(r, t.tx * TILE + TILE / 2, t.ty * TILE + TILE / 2, speed)) return;
        if (this.reveal(r.x, r.y, REVEAL_ROBOT) > 0) this.checkDiscoveries();
        return this.dropTask(r);
      }
      case 'sample': {
        const p = this.state.prospects.find((x) => x.id === t.prospect);
        if (!p || !l) return this.dropTask(r);
        r.active = true;
        if (t.phase === 'go') {
          if (p.status !== 'new') return this.dropTask(r);
          const c = nestCenter(p);
          if (dist2(r.x, r.y, c.x, c.y) > 60 * 60) {
            this.walk(r, c.x, c.y, speed);
            return;
          }
          if (fast('mine')) p.work++;
          if (!this.drill(p)) return;
          L.post('core', 'ground', rAcc(r), 1);
          p.status = 'robot';
          p.by = r.id;
          t.phase = 'deliver';
          return;
        }
        if (!this.goTo(r, l)) return;
        this.handCore(r, l);
        return this.dropTask(r);
      }
      case 'stray': {
        if (this.state.tick >= t.until) return this.dropTask(r);
        if (t.there) return; // it stands still, facing them
        r.active = true;
        if (!this.walk(r, t.x, t.y, speed)) return;
        t.there = true;
        this.state.cairns.push({ x: r.x, y: r.y });
        this.event('warn', `Robot #${r.id} stopped, stacked three stones and stood still, facing the ${this.dir(r.x, r.y)}. Its log shows nothing for those minutes.`);
        return;
      }
      case 'study': {
        const a = this.state.anomalies.find((x) => x.id === t.anomaly);
        if (!a || a.done) return this.dropTask(r);
        r.active = true;
        const c = nestCenter(a);
        if (dist2(r.x, r.y, c.x, c.y) > TILE * TILE) {
          this.walk(r, c.x, c.y, speed);
          return;
        }
        if (this.study(a, r)) this.dropTask(r);
        return;
      }
      case 'listen': {
        const o = this.state.truth.openings.find((x) => x.id === t.opening);
        if (!o || o.heard) return this.dropTask(r);
        r.active = true;
        const c = nestCenter(o);
        if (dist2(r.x, r.y, c.x, c.y) > TILE * TILE) this.walk(r, c.x, c.y, speed);
        else this.listen(o);
        return;
      }
      case 'give': {
        const o = this.state.truth.openings.find((x) => x.id === t.opening);
        const path = this.state.truth.path;
        if (!o || !path || !l || !this.openingLacks(o)) return this.dropTask(r);
        const { material, keep } = PATHS[path];
        if (t.phase === 'fetch') {
          if (!this.goTo(r, l)) return;
          const q = Math.min(Math.floor(this.loadKg(r) / KG_PER_UNIT[material]), this.openingLacks(o), this.stock(l, material) - keep);
          if (q <= 0) return this.dropTask(r);
          L.post(material, bAcc(l), rAcc(r), q);
          t.phase = 'deliver';
          return;
        }
        r.active = true;
        const c = nestCenter(o);
        if (!this.walk(r, c.x, c.y, speed)) return;
        this.give(o, r);
        return this.dropTask(r);
      }
      case 'search': {
        const m = this.state.missing;
        if (!m) return this.dropTask(r);
        r.active = true;
        const at = m.trail[m.trail.length - 1];
        this.walk(r, at.x, at.y, speed); // mystery() notices when it gets there
        return;
      }
      case 'attack': {
        const n = this.nest(t.nest);
        if (!n || n.hp <= 0) return this.dropTask(r);
        const c = nestCenter(n);
        const reach = this.armedRange() - 40;
        if (dist2(r.x, r.y, c.x, c.y) <= reach * reach) return; // in range: chooseTargets opens fire
        r.active = true;
        this.walk(r, c.x, c.y, speed);
        return;
      }
      case 'collect': {
        if (t.phase === 'pickup') {
          const d = this.state.drops.find((x) => x.id === t.drop);
          if (!d) return this.dropTask(r);
          r.active = true;
          if (!this.walk(r, d.x, d.y, speed)) return;
          L.post('specimen', dropAcc(d), rAcc(r), L.get(dropAcc(d), 'specimen'));
          this.state.drops = this.state.drops.filter((x) => x !== d);
          t.phase = 'deliver';
          return;
        }
        const lab = this.building(t.to);
        if (!lab) {
          r.task = { type: 'return' };
          return;
        }
        if (!this.goTo(r, lab)) return;
        L.post('specimen', rAcc(r), bAcc(lab), L.get(rAcc(r), 'specimen'));
        return this.dropTask(r);
      }
      case 'haul': {
        const from = this.building(t.from);
        const to = this.building(t.to);
        if (t.phase === 'pickup') {
          if (!from || !to) return this.dropTask(r);
          if (!this.goTo(r, from)) return;
          const q = Math.min(Math.floor(this.loadKg(r) / KG_PER_UNIT[t.material]), this.stock(from, t.material));
          if (q <= 0) return this.dropTask(r);
          L.post(t.material, bAcc(from), rAcc(r), q);
          t.phase = 'deliver';
          return;
        }
        if (!to) {
          r.task = { type: 'return' };
          return;
        }
        if (!this.goTo(r, to)) return;
        let q = this.cargo(r, t.material);
        // A fuel depot takes no more than its tanks hold (keeping room for the other propellant's
        // reserve); the rest goes back to the lander.
        if (to.kind === 'fueldepot') q = Math.min(q, Math.floor(this.depotAccepts(to, t.material) / KG_PER_UNIT[t.material]));
        L.post(t.material, rAcc(r), bAcc(to), q);
        if (this.carrying(r)) {
          r.task = { type: 'return' };
          return;
        }
        return this.dropTask(r);
      }
    }
  }

  // ---------- replay ----------

  /** Runs a fresh game with the same seed, start and order log up to `ticks`. */
  static replay(seed: number, orders: LoggedOrder[], ticks: number, opts: { prologue?: boolean } = {}): Game {
    const g = new Game(seed, opts);
    let i = 0;
    while (g.state.tick < ticks && !g.state.outcome) {
      while (i < orders.length && orders[i].tick === g.state.tick) g.order(orders[i++].order);
      g.step();
    }
    return g;
  }
}
