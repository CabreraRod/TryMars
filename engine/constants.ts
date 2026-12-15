// Game constants. Every quantity in the engine is an integer:
// energy in joules (J), mass in kilograms (kg), positions in centi-tiles
// (1 tile = 100 units), time in ticks. No floating point in the simulation.

/** One sol (Mars day) is 88,775 s; it is split into 1,000 ticks of 88.775 s. */
export const TICKS_PER_SOL = 1000;
/** Mars seconds per tick, times 1,000 (88.775 s). */
export const MILLIS_PER_TICK = 88_775;

export const MAP_W = 48;
export const MAP_H = 48;
export const TILE = 100; // centi-tiles per tile

/** The crew lands at the start of this sol; the habitat must be ready by then. */
export const CREW_LANDING_SOL = 10;
export const CREW_LANDING_TICK = CREW_LANDING_SOL * TICKS_PER_SOL;

/** Habitat stocks required when the crew lands. */
export const HABITAT_WATER_KG = 500;
export const HABITAT_O2_KG = 400;

/** Scripted dust storm (ticks). Solar output falls to DUST_FACTOR / 1000. */
export const DUST_START = 6 * TICKS_PER_SOL;
export const DUST_END = 7 * TICKS_PER_SOL + 600;
export const DUST_FACTOR = 200;
/**
 * The burrows use the storm's cover: every burrow at threat level 2 or more
 * whose next raid is due later raids at this tick instead (the storm's last
 * night, when an unprepared colony's batteries are flat).
 */
export const STORM_RAID_TICK = DUST_END - 100;

/** Energy delivered in one tick by a load or source of `watts`. */
export function joulesPerTick(watts: number): number {
  return Math.floor((watts * MILLIS_PER_TICK) / 1000);
}

export const MJ = 1_000_000;

export type Material = 'ice' | 'water' | 'o2' | 'h2' | 'regolith' | 'parts' | 'module' | 'specimen' | 'J';
export const MATERIALS: Material[] = ['ice', 'water', 'o2', 'h2', 'regolith', 'parts', 'module', 'specimen', 'J'];
/** Mass of one unit of each material, kg. Energy has no mass. */
export const KG_PER_UNIT: Record<Material, number> = {
  ice: 1,
  water: 1,
  o2: 1,
  h2: 1,
  regolith: 1,
  parts: 5,
  module: 10,
  /** Remains of a killed alien, carried to a research lab. */
  specimen: 2,
  J: 0,
};

export type BuildingKind =
  | 'lander'
  | 'solar'
  | 'battery'
  | 'pad'
  | 'waterplant'
  | 'electrolyzer'
  | 'printer'
  | 'turret'
  | 'habitat'
  | 'robotbay'
  | 'lab';

export interface BuildingSpec {
  name: string;
  /** Parts needed to build it. */
  parts: number;
  /** Builder-ticks of work once all parts are on site. */
  buildTicks: number;
  hp: number;
  /** Draw while working, W. */
  power: number;
  /** Peak generation, W. */
  solar?: number;
  /** Energy storage capacity, J. */
  storage?: number;
  /** Charge rate for robots, W. */
  chargeW?: number;
  /** Recipe: inputs → outputs over `ticks` of powered work. Mass must balance. */
  recipe?: { inputs: Partial<Record<Material, number>>; outputs: Partial<Record<Material, number>>; ticks: number };
  /** Output buffer limit, kg; the factory stops when its outputs reach it. */
  outputCap?: number;
  key: string;
  help: string;
}

export const BUILDINGS: Record<BuildingKind, BuildingSpec> = {
  lander: {
    name: 'Lander',
    parts: 0,
    buildTicks: 0,
    hp: 400,
    power: 0,
    solar: 2000,
    storage: 60 * MJ,
    chargeW: 3000,
    key: '',
    help: 'Depot for parts and stocks. Small solar array, battery and a robot charging port.',
  },
  solar: { name: 'Solar panel', parts: 4, buildTicks: 40, hp: 80, power: 0, solar: 3000, key: '1', help: '3 kW peak in daylight. Dust storms cut output.' },
  battery: { name: 'Battery', parts: 6, buildTicks: 50, hp: 100, power: 0, storage: 150 * MJ, key: '2', help: 'Stores 150 MJ for the night.' },
  pad: { name: 'Charging pad', parts: 5, buildTicks: 40, hp: 100, power: 0, chargeW: 6000, key: '3', help: 'Recharges robots at 6 kW.' },
  waterplant: {
    name: 'Water plant',
    parts: 8,
    buildTicks: 60,
    hp: 120,
    power: 3000,
    recipe: { inputs: { ice: 10 }, outputs: { water: 10 }, ticks: 30 },
    outputCap: 60,
    key: '4',
    help: 'Melts and filters ice into water. Needs ice from a miner.',
  },
  printer: {
    name: 'Parts printer',
    parts: 10,
    buildTicks: 70,
    hp: 120,
    power: 3000,
    recipe: { inputs: { regolith: 5 }, outputs: { parts: 1 }, ticks: 25 },
    outputCap: 60,
    key: '5',
    help: 'Sinters regolith into parts (5 kg each). Needs regolith from a miner.',
  },
  electrolyzer: {
    name: 'Electrolyzer',
    parts: 10,
    buildTicks: 70,
    hp: 120,
    power: 4000,
    recipe: { inputs: { water: 9 }, outputs: { o2: 8, h2: 1 }, ticks: 30 },
    outputCap: 60,
    key: '6',
    help: 'Splits water into oxygen and hydrogen.',
  },
  habitat: {
    name: 'Habitat',
    parts: 20,
    buildTicks: 150,
    hp: 300,
    power: 1000,
    key: '7',
    help: `Home for the crew. Needs power, ${HABITAT_WATER_KG} kg water and ${HABITAT_O2_KG} kg oxygen when they land.`,
  },
  turret: { name: 'Laser turret', parts: 8, buildTicks: 50, hp: 200, power: 300, key: '8', help: 'Steady beam, 7-tile range. 0.3 kW idle, 2.5 kW firing.' },
  robotbay: { name: 'Robot bay', parts: 12, buildTicks: 80, hp: 150, power: 3000, key: '9', help: 'Assembles a new robot from 15 parts.' },
  lab: {
    name: 'Research lab',
    parts: 12,
    buildTicks: 80,
    hp: 120,
    power: 2000,
    key: '0',
    help: 'Analyses alien specimens (haulers bring them from where aliens fall) into research points for upgrades.',
  },
};

export const BUILDABLE: BuildingKind[] = ['solar', 'battery', 'pad', 'waterplant', 'printer', 'electrolyzer', 'habitat', 'turret', 'robotbay', 'lab'];

export const TURRET_FIRE_W = 2500;
export const TURRET_RANGE = 7 * TILE;
export const TURRET_DPS = 8; // hp per tick

/** Load shedding: battery share (%) kept back from robot charging and from factories. */
export const CHARGE_RESERVE = 25;
export const FACTORY_RESERVE = 50;

export type RobotKind = 'builder' | 'miner' | 'hauler';
export const ROBOT_NAMES: Record<RobotKind, string> = { builder: 'Builder', miner: 'Miner', hauler: 'Hauler' };
export const ROBOT_BATTERY = 40 * MJ;
export const ROBOT_IDLE_W = 50;
export const ROBOT_ACTIVE_W = 300;
export const ROBOT_ARMED_FIRE_W = 1500;
export const ROBOT_SPEED = 25; // centi-tiles per tick
export const ROBOT_HP = 80;
export const ROBOT_LOW = 25; // percent: go recharge below this
export const ROBOT_FULL = 95; // percent: leave the charger above this
export const ROBOT_CARRY_KG = 30;
export const MINE_KG = 25;
export const MINE_TICKS = 25;
export const ARMED_RANGE = 4 * TILE;
export const ARMED_DPS = 3;
export const RESCUE_J = 10 * MJ;
export const ROBOT_BAY_PARTS = 15;
export const ROBOT_BAY_TICKS = 100;
export const ROBOT_BAY_START_J = 15 * MJ;
export const REPAIR_TICKS = 20;
export const REPAIR_HP = 40;

/** Starting kit delivered by the cargo lander. */
export const KIT_PARTS = 60;
export const KIT_LANDER_J = 40 * MJ;
export const KIT_ROBOT_CHARGE = 80; // percent
export const CREW_MODULES = 4;

export const ALIEN_SPEED = 30;
export const ALIEN_RANGE = 110; // melee reach, centi-tiles

/**
 * The crew-arrival assault. Before the crew lands there are no timed raids:
 * attacks come from the alien burrows (see NEST_* and HOSTILITY_* below).
 * These two waves spawn at the burrows; `count` is scaled by the angriest
 * burrow's hostility (count * hostility / 1000) and shared out between them.
 */
export interface WaveSpec {
  tick: number;
  count: number;
  hp: number;
  dmg: number;
  arrival: boolean;
}
export const WAVES: WaveSpec[] = [
  { tick: 10200, count: 13, hp: 100, dmg: 3, arrival: true },
  { tick: 10600, count: 11, hp: 120, dmg: 4, arrival: true },
];

// ---------- exploration ----------

/** Tiles revealed around the lander at the start. */
export const REVEAL_LANDER = 6;
/** Tiles each robot reveals around itself. */
export const REVEAL_ROBOT = 4;
/** The fog is updated every this many ticks. */
export const REVEAL_EVERY = 10;
/** Scouts look for unexplored tiles no further than this from the lander (tiles). */
export const SCOUT_RADIUS = 20;
/** Operation 01: share (%) of the tiles within MAP_SURVEY_RADIUS of the lander to explore. */
export const MAP_SURVEY_RADIUS = 16;
export const MAP_SURVEY_PCT = 60;
/** A nest is discovered when a tile this close to it (tiles) is explored. */
export const NEST_DETECT = 2;

// ---------- alien burrows ----------

/** Burrows per map: NEST_COUNT_MIN plus 0 or 1. */
export const NEST_COUNT_MIN = 2;
/** Distance band from the lander's centre, tiles. */
export const NEST_MIN_DIST = 13;
export const NEST_MAX_DIST = 20;
/** Minimum distance between two burrows, tiles. */
export const NEST_SPACING = 8;
/** At least one burrow lies within this many tiles of an ice deposit. */
export const NEST_ICE_DIST = 9;
/** Territory radius around each burrow, tiles. */
export const NEST_TERRITORY = 7;
export const NEST_HP = 600;

// ---------- hostility ----------
// Per-burrow integer 0..HOSTILITY_MAX. The colony threat level is the maximum
// over the burrows. All numbers below are integers; see engine/game.ts
// (updateHostility) for how they combine.

export const HOSTILITY_MAX = 1000;
/** Level thresholds: level 1 below the first, 2, 3, 4 from each value. */
export const THREAT_LEVELS = [250, 500, 750];
export const THREAT_NAMES = ['Observation', 'Hostility', 'Territorial war', 'Planetary resistance'];
/** Hostility bookkeeping runs every this many ticks (5 times a sol). */
export const HOSTILITY_PERIOD = 200;
/** Baseline growth: a time floor of this much hostility per sol (sol 5 = level 2). */
export const HOST_BASE_PER_SOL = 50;
/** Buildings within NEST_TERRITORY + HOST_NEAR tiles of a burrow add pressure. */
export const HOST_NEAR = 3;
/** Pressure per period from one building: (NEST_TERRITORY + HOST_NEAR + 1 - distance in tiles) * this. */
export const HOST_BUILDING = 3;
/** One dig (ice or regolith) inside a burrow's territory. */
export const HOST_MINE = 8;
/** One of the burrow's creatures killed. */
export const HOST_KILL = 12;
/** Decay per period for a burrow under no pressure, down to the floor. */
export const HOST_DECAY = 5;
/** Crew landing: every burrow gains this, and hostility never falls below the floor again. */
export const HOST_CREW = 300;
export const HOST_CREW_FLOOR = 500;

/** Observers (levels 1 and 2): one every OBSERVER_EVERY + jitter ticks per burrow, watching for OBSERVER_WATCH ticks. */
export const OBSERVER_EVERY = 700;
export const OBSERVER_JITTER = 400;
export const OBSERVER_WATCH = 200;

/** Raids by level (index 0 = level 2). Size grows by 1 per RAID_STEP hostility inside the level. */
export interface RaidSpec {
  count: number;
  hp: number;
  dmg: number;
  cooldown: number;
  jitter: number;
}
export const RAIDS: RaidSpec[] = [
  { count: 2, hp: 40, dmg: 1, cooldown: 1500, jitter: 400 },
  { count: 3, hp: 50, dmg: 2, cooldown: 1200, jitter: 300 },
  { count: 5, hp: 55, dmg: 2, cooldown: 1000, jitter: 300 },
];
export const RAID_STEP = 125;
/** Delay before a burrow's first raid once it reaches level 2. */
export const RAID_FIRST_DELAY = 500;
/** The "movement detected" warning comes this many ticks before a raid. */
export const RAID_WARNING = 150;
/** Level-2 raiders only go after things within NEST_TERRITORY + RAID_REACH tiles of their burrow. */
export const RAID_REACH = 3;

export type JobCategory = 'build' | 'repair' | 'mine' | 'haul' | 'scout';
export const JOB_CATEGORIES: JobCategory[] = ['build', 'repair', 'mine', 'haul', 'scout'];

// ---------- creatures ----------

/**
 * Alien kinds. Percentages scale the hp and damage of the raid or wave spec
 * that sent the creature (integers, floored, at least 1).
 * - crawler: the baseline.
 * - runner: fast and frail; hunts robots.
 * - brute: slow, tough, smashes buildings; armoured (takes `armour`% damage) unless 'weak-points' is researched.
 * - spitter: attacks buildings from `range` (2.5 tiles), out of reach of melee.
 */
export type AlienKind = 'crawler' | 'runner' | 'brute' | 'spitter';
export const ALIEN_KINDS: AlienKind[] = ['crawler', 'runner', 'brute', 'spitter'];
export interface AlienKindSpec {
  name: string;
  hpPct: number;
  /** Damage per tick to robots, % of the spec. */
  dmgPct: number;
  /** Damage per tick to buildings, % of the spec. */
  bldPct: number;
  /** Centi-tiles per tick. */
  speed: number;
  /** Attack reach, centi-tiles. */
  range: number;
  /** Share (%) of incoming damage it takes. */
  armour: number;
}
export const ALIEN_KIND_SPECS: Record<AlienKind, AlienKindSpec> = {
  crawler: { name: 'Crawler', hpPct: 100, dmgPct: 100, bldPct: 100, speed: ALIEN_SPEED, range: ALIEN_RANGE, armour: 100 },
  runner: { name: 'Runner', hpPct: 60, dmgPct: 100, bldPct: 50, speed: 50, range: 110, armour: 100 },
  brute: { name: 'Brute', hpPct: 250, dmgPct: 150, bldPct: 250, speed: 18, range: 120, armour: 50 },
  spitter: { name: 'Spitter', hpPct: 70, dmgPct: 100, bldPct: 100, speed: 26, range: 250, armour: 100 },
};
/** Runners prefer robots within this distance, centi-tiles. */
export const RUNNER_HUNT = 8 * TILE;
/**
 * Composition of a group by threat level (index 0 = level 2): creature i of a
 * group is MIX[i % MIX.length]. Deterministic, no RNG.
 */
export const RAID_MIX: AlienKind[][] = [
  ['crawler'],
  ['crawler', 'runner', 'crawler', 'spitter'],
  ['crawler', 'runner', 'brute', 'crawler', 'spitter'],
];
/** Composition of the two crew-arrival waves. */
export const WAVE_MIX: AlienKind[][] = [
  ['crawler', 'runner', 'crawler', 'spitter'],
  ['crawler', 'brute', 'runner', 'crawler', 'spitter'],
];

// ---------- attacking burrows ----------

/** A burrow that took damage within this many ticks counts as under attack. */
export const NEST_ALERT_TICKS = 60;
/** While under attack, a burrow sends this many defenders every NEST_DEFEND_EVERY ticks. */
export const NEST_DEFENDERS = 2;
export const NEST_DEFEND_EVERY = 150;
export const NEST_DEFENDER_HP = 50;
export const NEST_DEFENDER_DMG = 3;
/** Defenders do not chase further than this from their burrow, tiles. */
export const NEST_DEFEND_REACH = NEST_TERRITORY + 2;
/** Each NEST_HIT_STEP hp of damage raises the burrow's own hostility by HOST_NEST_HIT. */
export const NEST_HIT_STEP = 50;
export const HOST_NEST_HIT = 20;
/** Destroying a burrow raises every other burrow's hostility by this. */
export const HOST_NEST_DESTROYED = 250;

// ---------- research ----------

/** Research points from one analysed specimen, and lab ticks per specimen. */
export const LAB_POINTS = 10;
export const LAB_TICKS = 60;
/** Robots do not fetch specimens lying within this many tiles of a standing burrow. */
export const COLLECT_KEEP_OUT = 4;
/** The lab stops asking for specimens above this many. */
export const LAB_SPECIMEN_CAP = 6;

export type Upgrade = 'weapons-1' | 'weapons-2' | 'turret-capacitor' | 'weak-points' | 'tracking';
export interface UpgradeSpec {
  name: string;
  cost: number;
  /** Must be researched first. */
  requires?: Upgrade;
  help: string;
}
export const UPGRADES: Record<Upgrade, UpgradeSpec> = {
  'weapons-1': { name: 'Weapons I', cost: 30, help: 'Armed robots deal 50% more damage.' },
  'weapons-2': { name: 'Weapons II', cost: 60, requires: 'weapons-1', help: 'Armed robots deal double damage and reach one tile further.' },
  'turret-capacitor': { name: 'Turret capacitors', cost: 40, help: 'Turrets draw 30% less power while firing.' },
  'weak-points': { name: 'Weak points', cost: 40, help: 'All damage to aliens +25%; brutes lose their armour.' },
  tracking: { name: 'Tracking', cost: 20, help: 'Raid warnings come 300 ticks earlier, and a watcher you see gives away its burrow.' },
};
/** Display and validation order. */
export const UPGRADE_ORDER: Upgrade[] = ['weapons-1', 'weapons-2', 'turret-capacitor', 'weak-points', 'tracking'];
/** Upgrade effects, all integer percentages. */
export const WEAPONS_1_PCT = 150;
export const WEAPONS_2_PCT = 200;
export const WEAPONS_2_RANGE = TILE;
export const CAPACITOR_PCT = 70;
export const WEAK_POINTS_PCT = 125;
export const TRACKING_WARNING = 300;
