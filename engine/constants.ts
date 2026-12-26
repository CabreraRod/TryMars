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

// ---------- Act 2: arrival and growth ----------
// Beating the crew assault completes Act 1 and starts Act 2. A second ship
// lands at CREW2_TICK; it needs room for everyone and a propellant reserve in
// the fuel depots for its return flight, and its landing brings another assault.

/** Colonists on the first crew ship, and on the second. */
export const CREW_COLONISTS = 4;
export const CREW2_COLONISTS = 4;
/** Colonists one habitat holds. */
export const HABITAT_CAPACITY = 4;
/** Food the first crew brings, delivered to the habitat at the landing (kg). */
export const CREW_FOOD_KG = 120;
/** Parts unpacked from the crew ship's cargo hold when Act 2 begins. */
export const ACT2_PARTS = 40;
/** The second ship lands at the start of this sol. */
export const CREW2_SOL = 20;
export const CREW2_TICK = CREW2_SOL * TICKS_PER_SOL;
/** Propellant the second ship needs in the depots for its return flight, kg (methalox, O2:CH4 = 3:1). */
export const RESERVE_CH4_KG = 120;
export const RESERVE_O2_KG = 360;
/** Supplies the second ship brings. */
export const CREW2_FOOD_KG = 100;
export const CREW2_PARTS = 40;
export const CREW2_MODULES = 2;

/**
 * Life support. Every LIFE_PERIOD ticks each colonist uses CREW_O2 kg oxygen,
 * CREW_WATER kg water and CREW_FOOD kg food from the habitats (8 kg of each a
 * sol: game-scaled, about ten times real rates, so stocks matter within a
 * match). A period with any shortfall (or no powered habitat, or more
 * colonists than habitat room) costs CREW_HEALTH_LOSS health; at 0 a
 * colonist dies and the others' health resets to CREW_HEALTH_AFTER_DEATH.
 * A good period restores CREW_HEALTH_GAIN. Health is a percentage.
 */
export const LIFE_PERIOD = 250;
export const CREW_O2 = 2;
export const CREW_WATER = 2;
export const CREW_FOOD = 2;
export const CREW_HEALTH_LOSS = 25;
export const CREW_HEALTH_GAIN = 10;
export const CREW_HEALTH_AFTER_DEATH = 50;
/**
 * Act 2 stocks the haulers keep in the habitat, kg. Water and oxygen above
 * HABITAT_KEEP_KG go to electrolysis and the depots instead (in Act 1 the
 * habitat is filled to the landing requirement).
 */
export const HABITAT_FOOD_TARGET = 150;
export const HABITAT_KEEP_KG = 200;

/** CO2 capture: kg drawn from the atmosphere per cycle, cycle length, and its output buffer (kg). */
export const CO2_CAPTURE_KG = 5;
export const CO2_CAPTURE_TICKS = 25;
export const CO2_CAPTURE_CAP = 60;
/** Methane plus oxygen one fuel depot holds, kg. */
export const DEPOT_CAPACITY_KG = 250;
/**
 * The armory only gets parts while the lander holds at least ARMORY_PARTS_KEEP
 * of them (building and repairs come first) and fewer than ARMORY_MODULE_STOCK
 * weapon modules wait there to be fitted.
 */
export const ARMORY_PARTS_KEEP = 15;
export const ARMORY_MODULE_STOCK = 4;

/** Scripted dust storm (ticks). Solar output falls to DUST_FACTOR / 1000. */
export const DUST_START = 6 * TICKS_PER_SOL;
export const DUST_END = 7 * TICKS_PER_SOL + 600;
export const DUST_FACTOR = 150;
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

export type Material = 'ice' | 'water' | 'o2' | 'h2' | 'regolith' | 'ore' | 'metal' | 'parts' | 'module' | 'specimen' | 'core' | 'co2' | 'ch4' | 'food' | 'J';
export const MATERIALS: Material[] = ['ice', 'water', 'o2', 'h2', 'regolith', 'ore', 'metal', 'parts', 'module', 'specimen', 'core', 'co2', 'ch4', 'food', 'J'];
/** Mass of one unit of each material, kg. Energy has no mass. */
export const KG_PER_UNIT: Record<Material, number> = {
  ice: 1,
  water: 1,
  o2: 1,
  h2: 1,
  /** A drill core from a prospect, on its way to be analysed. */
  core: 1,
  /** Loose ground, sintered in place into foundations and shielding. Shown as "Stone". */
  regolith: 1,
  /** Iron oxide (Fe2O3), from the veins at the foot of the mountain. */
  ore: 1,
  /** Iron. */
  metal: 1,
  parts: 5,
  module: 10,
  /** Remains of a killed alien, carried to a research lab. */
  specimen: 2,
  /** Carbon dioxide drawn from the atmosphere (Act 2). */
  co2: 1,
  /** Methane, the propellant made by the Sabatier reactor (Act 2). */
  ch4: 1,
  /** Crew food, counted as dry carbohydrate from the greenhouse (Act 2). */
  food: 1,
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
  | 'lab'
  | 'co2capture'
  | 'greenhouse'
  | 'sabatier'
  | 'fueldepot'
  | 'armory'
  | 'berm'
  | 'outpost'
  | 'smelter';

export interface BuildingSpec {
  name: string;
  /** Parts needed to build it. */
  parts: number;
  /** Builder-ticks of work once all parts are on site. */
  buildTicks: number;
  hp: number;
  /** Stone the site needs as well, kg: robots sinter it in place into foundations and shielding. */
  stone?: number;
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
  /** First act in which the player may place it (default 1). */
  act?: 1 | 2;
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
  pad: { name: 'Charging pad', parts: 5, stone: 30, buildTicks: 40, hp: 100, power: 0, chargeW: 6000, key: '3', help: 'Recharges robots at 6 kW.' },
  waterplant: {
    name: 'Water plant',
    parts: 8, stone: 20,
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
    parts: 10, stone: 20,
    buildTicks: 70,
    hp: 120,
    power: 3000,
    recipe: { inputs: { metal: 5 }, outputs: { parts: 1 }, ticks: 25 },
    outputCap: 60,
    key: '5',
    help: 'Prints parts from metal (5 kg each). Needs a smelter.',
  },
  // Direct reduction of iron ore with hydrogen: Fe2O3 + 3 H2 -> 2 Fe + 3 H2O.
  // By mass 160 + 6 = 112 + 54, halved to whole kilograms: 80 + 3 = 56 + 27.
  // The 27 kg of water is what electrolysis needs to make the 3 kg of hydrogen again.
  smelter: {
    name: 'Smelter',
    parts: 12, stone: 40,
    buildTicks: 80,
    hp: 150,
    power: 3000,
    recipe: { inputs: { ore: 80, h2: 3 }, outputs: { metal: 56, water: 27 }, ticks: 120 },
    outputCap: 200,
    key: 'e',
    help: 'Turns iron ore into metal with hydrogen from an electrolyzer. The reaction gives the water back, so a little ice goes a long way.',
  },
  electrolyzer: {
    name: 'Electrolyzer',
    parts: 10, stone: 20,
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
    parts: 20, stone: 150,
    buildTicks: 150,
    hp: 300,
    power: 1000,
    key: '7',
    help: `Home for the crew. Needs power, ${HABITAT_WATER_KG} kg water and ${HABITAT_O2_KG} kg oxygen when they land.`,
  },
  turret: { name: 'Laser turret', parts: 8, stone: 20, buildTicks: 50, hp: 200, power: 300, key: '8', help: 'Steady beam, 7-tile range. 0.3 kW idle, 2.5 kW firing.' },
  robotbay: { name: 'Robot bay', parts: 12, stone: 40, buildTicks: 80, hp: 150, power: 3000, key: '9', help: 'Assembles a new robot from 10 parts.' },
  // Off the grid: its own panel and battery (OUTPOST_*), so it has no power, solar or storage here.
  outpost: { name: 'Outpost', parts: 12, stone: 40, buildTicks: 80, hp: 150, power: 0, act: 2, key: 'o', help: 'A forward base beside distant ice or iron ore. It digs them by itself, charges robots and mends fallen ones, off the grid. It uses up parts as supplies: robots bring them, and without them it shuts down.' },
  // Heaped from the ground it stands on: robot time, no parts (and nothing for the ledger to move).
  berm: { name: 'Earth berm', parts: 0, buildTicks: 24, hp: 80, power: 0, key: 'b', help: 'A bank of regolith: drag to draw a line. Aliens go round it or dig through it; robots next to it take half damage, and spit has to clear it. Costs robot time, no parts.' },
  lab: {
    name: 'Research lab',
    parts: 12, stone: 30,
    buildTicks: 80,
    hp: 120,
    power: 2000,
    key: '0',
    help: 'Analyses alien specimens (haulers bring them from where aliens fall) into research points for upgrades.',
  },
  // ---- Act 2: fuel, food and arms. Every recipe balances by mass (KG_PER_UNIT is 1 for
  // co2, h2, ch4, water, o2 and food, 5 for parts, 10 for a weapon module).
  co2capture: {
    name: 'CO2 capture',
    parts: 10, stone: 20,
    buildTicks: 70,
    hp: 120,
    power: 1500,
    outputCap: CO2_CAPTURE_CAP,
    act: 2,
    key: 'c',
    help: `Compresses carbon dioxide out of the thin atmosphere: ${CO2_CAPTURE_KG} kg every ${CO2_CAPTURE_TICKS} ticks. Feeds greenhouses and the Sabatier reactor.`,
  },
  greenhouse: {
    name: 'Greenhouse',
    parts: 12, stone: 40,
    buildTicks: 90,
    hp: 120,
    power: 1500,
    // Photosynthesis, 6 CO2 + 6 H2O -> C6H12O6 + 6 O2 (264 + 108 -> 180 + 192 g), scaled by 1/12 and
    // rounded to whole kg so it still balances: 22 + 9 -> 15 + 16 kg. Food is counted as dry carbohydrate.
    recipe: { inputs: { co2: 22, water: 9 }, outputs: { food: 15, o2: 16 }, ticks: 400 },
    outputCap: 62,
    act: 2,
    key: 'g',
    help: 'Grows food under lights from CO2 and water (22 + 9 kg -> 15 kg food + 16 kg oxygen per 0.4 sol). One feeds about four colonists.',
  },
  sabatier: {
    name: 'Sabatier reactor',
    parts: 12, stone: 20,
    buildTicks: 80,
    hp: 120,
    power: 1000,
    // CO2 + 4 H2 -> CH4 + 2 H2O (44 + 8 -> 16 + 36 g), divided by 4: 11 + 2 -> 4 + 9 kg. Exact.
    recipe: { inputs: { co2: 11, h2: 2 }, outputs: { ch4: 4, water: 9 }, ticks: 30 },
    outputCap: 52,
    act: 2,
    key: 'r',
    help: 'Makes methane propellant from CO2 and hydrogen (11 + 2 kg -> 4 kg CH4 + 9 kg water). Hydrogen comes from the electrolyzer.',
  },
  fueldepot: {
    name: 'Fuel depot',
    parts: 8, stone: 40,
    buildTicks: 50,
    hp: 150,
    power: 0,
    act: 2,
    key: 'p',
    help: `Cryogenic tanks for the propellant reserve: holds ${DEPOT_CAPACITY_KG} kg of methane and oxygen together. Haulers fill it.`,
  },
  armory: {
    name: 'Armory',
    parts: 12, stone: 40,
    buildTicks: 80,
    hp: 150,
    power: 2000,
    // Two parts (10 kg) become one weapon module (10 kg).
    recipe: { inputs: { parts: 2 }, outputs: { module: 1 }, ticks: 200 },
    outputCap: 20,
    act: 2,
    key: 'k',
    help: 'Machines weapon modules from parts (2 parts each, 0.2 sol). Haulers bring them to the lander, where robots are fitted.',
  },
};

export const BUILDABLE: BuildingKind[] = [
  'solar', 'battery', 'pad', 'waterplant', 'electrolyzer', 'smelter', 'printer', 'habitat', 'turret', 'berm', 'robotbay', 'lab',
  'co2capture', 'greenhouse', 'sabatier', 'fueldepot', 'armory', 'outpost',
];

export const TURRET_FIRE_W = 2500;
export const TURRET_RANGE = 7 * TILE;
export const TURRET_DPS = 8; // hp per tick

/** Load shedding: battery share (%) kept back from robot charging and from factories. */
export const CHARGE_RESERVE = 25;
export const FACTORY_RESERVE = 50;

/**
 * Every robot is the same humanoid. What sets them apart is the upgrades
 * bought for them (parts from the lander), each good at certain jobs.
 */
export type Tool = 'construction' | 'mining' | 'cargo' | 'servos';
export interface ToolSpec {
  name: string;
  /** Parts it costs at the lander. */
  parts: number;
  help: string;
}
export const TOOLS: Record<Tool, ToolSpec> = {
  construction: { name: 'Construction arms', parts: 5, help: 'Builds and repairs twice as fast, and takes those jobs first. Scouts when there is nothing to build.' },
  mining: { name: 'Mining drill', parts: 5, help: 'Digs twice as much per trip, and takes mining jobs first.' },
  cargo: { name: 'Cargo frame', parts: 5, help: 'Hauls four times the load, and takes hauling jobs first.' },
  servos: { name: 'Servo legs', parts: 5, help: 'Walks 40% faster on every job, and scouts first.' },
};
export const TOOL_IDS: Tool[] = ['construction', 'mining', 'cargo', 'servos'];
/** Upgrades one robot can carry (the weapon module is separate). */
export const MAX_TOOLS = 2;
/** Walking speed with servo legs, centi-tiles per tick. */
export const SERVO_SPEED = 35;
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
/** Yield (%) of digging ore on a vein, against MINE_KG. */
export const DEPOSIT_PCT = 250;
/** Share (%) of a building's parts that dismantling it gives back. */
export const DISMANTLE_PCT = 50;
/** With this much metal waiting at the lander the smelters are left alone, kg. */
export const METAL_ENOUGH_KG = 150;
/** Act 2: hydrogen goes to the fuel reserve first, unless the lander has fewer parts than this. */
export const PARTS_FEW = 20;
/** Ore miners lay by at the lander while the smelters are full or not there yet, kg. */
export const ORE_PILE_KG = 240;
/** Yield (%) of digging stone: loose ground is easy work. */
export const STONE_PCT = 200;
/** Stone kept at the lander beyond what the open sites need, kg. */
export const STONE_PILE_KG = 60;
export const ARMED_RANGE = 4 * TILE;
export const ARMED_DPS = 3;
export const RESCUE_J = 10 * MJ;
/** A bare robot; its upgrades are bought separately. */
export const ROBOT_BAY_PARTS = 10;
export const ROBOT_BAY_TICKS = 100;
export const ROBOT_BAY_START_J = 15 * MJ;
export const REPAIR_TICKS = 20;
export const REPAIR_HP = 40;

/** Starting kit delivered by the cargo lander. */
/** Includes enough for one upgrade on each of the four robots. */
export const KIT_PARTS = 100;
export const KIT_ROBOTS = 4;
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
  { tick: 10200, count: 32, hp: 100, dmg: 3, arrival: true },
  { tick: 10600, count: 33, hp: 120, dmg: 4, arrival: true },
];
/** The second arrival's assault (Act 2), after the second ship lands at CREW2_TICK. Same scaling as WAVES. */
export const WAVES2: WaveSpec[] = [
  { tick: CREW2_TICK + 200, count: 36, hp: 120, dmg: 4, arrival: true },
  { tick: CREW2_TICK + 600, count: 32, hp: 140, dmg: 5, arrival: true },
];
/** Every scripted assault wave in tick order; state.waveIndex counts through it. */
export const ALL_WAVES: WaveSpec[] = [...WAVES, ...WAVES2];

// ---------- field works and recovery ----------

/** Berm segments a colony may have, planned ones included: field works, not a maze. */
export const BERM_MAX = 40;
/** Damage (%) that gets through to a robot beside a berm, and of spit that crosses one. */
export const COVER_PCT = 50;
/** A robot brought to 0 integrity is out of action, not destroyed: it can be recovered for this long. */
export const DOWN_TICKS = 800;
/** Parts and work it takes to put a recovered robot back on its feet, and the integrity it wakes with. */
export const RECOVER_PARTS = 2;
export const RECOVER_TICKS = 20;
export const RECOVER_HP = 40;
/** Walking speed (%) while dragging another robot. */
export const DRAG_PCT = 60;
/** Unarmed robots leave a fallen one alone while hostile creatures are this close to it, tiles. */
export const RECOVER_DANGER = 5;

// ---------- prospecting ----------
// Ice and iron do not show from the surface. Exploring only finds signs of
// them; a drill core, taken to the lander and analysed, tells which are real.

/** Signs with nothing under them, per map and kind (the map has 3 ice deposits and up to 5 veins). */
export const DECOYS = 3;
/** Distance band of the false signs from the map's centre, tiles, and how far apart any two signs are. */
export const DECOY_MIN = 6;
export const DECOY_MAX = 17;
export const SIGN_SPACING = 4;
/** The rover drills from this close (centi-tiles); a core takes this many ticks, for a robot too. */
export const CORE_REACH = 130;
export const CORE_TICKS = 30;
/** Cores the rover can carry. */
export const ROVER_CORES = 3;
/** The rover hands its cores over from this close to the lander's centre, centi-tiles. */
export const ROVER_UNLOAD = 320;
/** Analysis of one core on the lander's bench, ticks; with a research lab it takes half. */
export const ASSAY_TICKS = 80;
export const ASSAY_W = 500;
/** With the robots in charge, an idle rover looks for something to do after this long. */
export const ROVER_IDLE = 150;

// ---------- the colony plans itself ----------

export const PLAN_EVERY = 20;
/** A building the player cancels is not proposed again for this long. */
export const VETO_TICKS = 1500;

// ---------- the first act's mystery ----------
// Until the crew lands nothing attacks. The burrows answer the colony's
// footprint without showing themselves: machines stop for no reason, and one
// robot working far from the lander disappears. Anomalies in the ground are
// the first evidence that Mars is somebody's home.

export type AnomalyKind = 'signal' | 'stones' | 'filaments';
/** In the order the evidence builds up, with their distance band in tiles: from the lander, or from a burrow for the last. */
export const ANOMALIES: { kind: AnomalyKind; name: string; from: 'lander' | 'burrow'; min: number; max: number }[] = [
  { kind: 'signal', name: 'Buried signal', from: 'lander', min: 7, max: 11 },
  { kind: 'stones', name: 'Ring of stones', from: 'lander', min: 10, max: 15 },
  { kind: 'filaments', name: 'Glowing filaments', from: 'burrow', min: 5, max: 7 },
];
export const ANOMALY_SPACING = 6;
/** The rover or a robot studies one from this close (centi-tiles), for this many ticks; research points it gives. */
export const STUDY_REACH = 150;
export const STUDY_TICKS = 40;
export const STUDY_POINTS = 15;

/** Interference by threat level (index 0 = level 2): ticks between two of them, and how long the machine stays stopped. */
export const MEDDLE: { every: number; ticks: number }[] = [
  { every: 1300, ticks: 250 },
  { every: 1100, ticks: 400 },
  { every: 900, ticks: 600 },
];
export const MEDDLE_FIRST = 400;
export const MEDDLE_JITTER = 400;

/** A robot may disappear from VANISH_FROM on, at night; from VANISH_BY at any hour; never in the last sols before the crew. */
export const VANISH_FROM = 2800;
export const VANISH_BY = 4500;
export const VANISH_UNTIL = CREW_LANDING_TICK - 2500;
/** It has to be this far from the lander, tiles, and the colony must keep enough others. */
export const VANISH_DIST = 7;
/** From VANISH_BY on this is far enough: a compact colony has its mystery too. */
export const VANISH_DIST_LATE = 4;
export const VANISH_TEAM = 4;
/** Where it is kept: this far from the burrow, tiles. Anyone this close to it finds it. */
export const HELD_DIST = 4;
export const FIND_DIST = 3;
/** The other robots only go after it once it has been gone this long: the player gets there first, if they want to. */
export const SEARCH_DELAY = 600;
/** Found, it can still be brought back for this long; what its memory is worth in research points. */
export const HELD_TICKS = 4000;
export const HELD_POINTS = 25;

// ---------- alien tunnels (Act 2 on) ----------
// A burrow at threat 3 or more digs toward the colony. The player feels the
// tremors while it digs; then the mouth opens, a party comes out, and raids
// and assaults use it until robots fill it with stone.

export const TUNNEL_LEVEL = 3;
/** Mouths (open or being dug) at once, over all burrows. */
export const TUNNEL_MAX = 2;
/** From the start of Act 2 to a burrow's first tunnel, between tunnels, the random part of both, and the digging itself, ticks. */
export const TUNNEL_FIRST = 1500;
export const TUNNEL_EVERY = 4000;
export const TUNNEL_JITTER = 1000;
export const TUNNEL_DIG = 500;
/** Distance band of a mouth from the lander, its clearance from buildings and from other mouths, tiles. */
export const TUNNEL_MIN_DIST = 7;
export const TUNNEL_MAX_DIST = 11;
export const TUNNEL_CLEAR = 2;
export const TUNNEL_SPACING = 5;
/** Creatures that come out when a mouth opens, at threat 3 (one more at 4). */
export const TUNNEL_PARTY = 2;
/** Stone it takes to fill one, how much a robot brings at a time, the work to tamp each load, and the hostility that stirs in its burrow. */
export const FILL_STONE_KG = 60;
export const FILL_LOAD_KG = 20;
export const FILL_TICKS = 40;
/** Unarmed robots keep off a new mouth this long: the ground is loose and more may come. Armed ones go at once. */
export const TUNNEL_SETTLE = 400;
export const HOST_FILL = 10;

// ---------- outposts ----------

/** Outposts a colony may have, sites included. */
export const OUTPOST_MAX = 3;
/** An outpost stands at least this far from the lander, and from another outpost, tiles. */
export const OUTPOST_MIN_DIST = 10;
export const OUTPOST_SPACING = 8;
/** Supplies: one part every OUTPOST_UPKEEP ticks; robots bring more when fewer than OUTPOST_LOW are left... */
export const OUTPOST_UPKEEP = 250;
export const OUTPOST_LOW = 4;
/** ...as long as the lander keeps this many for the colony. */
export const OUTPOST_PARTS_KEEP = 8;
/** Its own panel (peak W), battery (J), drill draw (W) and robot charger (W). */
export const OUTPOST_SOLAR_W = 3000;
export const OUTPOST_STORAGE_J = 80 * MJ;
export const OUTPOST_DRILL_W = 400;
export const OUTPOST_CHARGE_W = 4000;
/** What the drill brings up per cycle, kg, the cycle's length, and how much it stores before it stops. */
export const OUTPOST_DIG_KG = 15;
export const OUTPOST_DIG_TICKS = 100;
export const OUTPOST_STORE_KG = 120;

// ---------- the rover prologue (Act 0) ----------
// Time runs from -PROLOGUE_TICKS to 0; tick 0 is the cargo ship's touchdown,
// so every Act 1 date counts from the landing however long the search took.

/** The cargo ship lands by itself this long after the rover does. */
export const PROLOGUE_TICKS = 2 * TICKS_PER_SOL;
/** From the landing order to touchdown. */
export const DESCENT_TICKS = 80;
export const ROVER_SPEED = 35; // centi-tiles per tick
/** Tiles the rover reveals around itself (its mast sees further than a robot). */
export const REVEAL_ROVER = 5;
/** A landing site must have a mountain within this many tiles (shelter and minerals for the base). */
export const SITE_MOUNTAIN_DIST = 8;
/** Sites Mission Control picks from orbit for the rover to inspect, and how close it has to get, tiles. */
export const SITE_NAMES = ['Alpha', 'Bravo', 'Charlie'];
export const SITE_INSPECT_DIST = 3;
/** Recommended sites are at least this far apart, tiles. */
export const SITE_SPREAD = 9;
/** ...and no burrow closer than this. */
export const SITE_NEST_DIST = 11;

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
/**
 * Act 2. When Act 1 ends the burrows regroup: every burrow's hostility drops
 * to its floor. From then on the floor grows with the colony: HOST_EXPANSION
 * per built building beyond the first HOST_EXPANSION_FREE (the lander
 * included), on top of HOST_CREW_FLOOR. Kills and building or digging near a
 * burrow still push it up from there, toward level 4.
 */
export const HOST_EXPANSION = 6;
export const HOST_EXPANSION_FREE = 24;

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
 * - turned: one of our own robots, taken and rewritten; never in a mix, only made by Game.turn.
 */
export type AlienKind = 'crawler' | 'runner' | 'brute' | 'spitter' | 'turned';
export const ALIEN_KINDS: AlienKind[] = ['crawler', 'runner', 'brute', 'spitter', 'turned'];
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
  turned: { name: 'Turned robot', hpPct: 160, dmgPct: 100, bldPct: 120, speed: ROBOT_SPEED, range: ALIEN_RANGE, armour: 100 },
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
/** Composition of the assault waves, by index into ALL_WAVES (two crew-arrival waves, then the second arrival's two). */
export const WAVE_MIX: AlienKind[][] = [
  ['crawler', 'runner', 'crawler', 'spitter'],
  ['crawler', 'brute', 'runner', 'crawler', 'spitter'],
  ['crawler', 'runner', 'brute', 'spitter'],
  ['brute', 'crawler', 'spitter', 'runner', 'crawler'],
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
  /** Only once the human crew has landed: weapons arrive with them. */
  crew?: boolean;
  help: string;
}
export const UPGRADES: Record<Upgrade, UpgradeSpec> = {
  'weapons-1': { name: 'Weapons I', cost: 30, crew: true, help: 'Armed robots deal 50% more damage.' },
  'weapons-2': { name: 'Weapons II', cost: 60, requires: 'weapons-1', crew: true, help: 'Armed robots deal double damage and reach one tile further.' },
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

// ---------- turned robots ----------

/**
 * The robot that was taken and studied strays, once mended: STRAY_FIRST ticks later, then every STRAY_EVERY,
 * STRAY_TIMES in all, and only before the crew lands. It walks up to STRAY_DIST tiles toward the burrow that had it,
 * stacks stones there and stands still until STRAY_TICKS have passed since it left its work.
 */
export const STRAY_FIRST = 500;
export const STRAY_EVERY = 1400;
export const STRAY_TIMES = 3;
export const STRAY_DIST = 5;
export const STRAY_TICKS = 450;
/** After the crew lands, a robot lost this close to a standing burrow (tiles) is taken, and comes back turned after TURN_TICKS. */
export const CAPTURE_DIST = NEST_TERRITORY;
export const TURN_TICKS = 1200;
/** What a captured robot comes back with (scaled by ALIEN_KIND_SPECS.turned). One never found comes with the crew assault, on its wave's numbers. */
export const TURNED_HP = 100;
export const TURNED_DMG = 4;
/** A turned robot knows our controls: it switches a factory off for this long instead of breaking it, then goes for the next. */
export const SABOTAGE_TICKS = 200;

// ---------- what they learn (Act 2) ----------

/**
 * The burrows learn how the colony lives, and answer it. They know only what their own creatures went through:
 * who kills them (`turrets`, `arms`), digging in their ground (`mining`), and solar panels and batteries a
 * creature was close enough to see (`power`). Each is a counter, measured against its own LEARN_MIN (a battle
 * leaves far more dead than a sol leaves digs). At the end of every sol the one furthest above it becomes the habit they
 * answer, and all of them fade to LEARN_KEEP_PCT, so a colony that changes is forgotten.
 */
export type Habit = 'turrets' | 'arms' | 'mining' | 'power';
/** Fixed order: ties go to the first. */
export const HABITS: Habit[] = ['turrets', 'arms', 'mining', 'power'];
/** What the player reads: what they learned, how they answer it, and what makes that answer worth less. */
export const HABIT_TEXT: Record<Habit, { learned: string; answer: string; counter: string }> = {
  turrets: { learned: 'your turrets', answer: 'They go for what no turret covers', counter: 'Cover the open sides, or arm robots to meet them there' },
  arms: { learned: 'your armed robots', answer: 'Every fourth creature of a group is a brute', counter: 'Let turrets do the killing, or research weak points' },
  mining: { learned: 'where you dig', answer: 'They go for miners, water plants, smelters and outposts', counter: 'Dig outside their territory, or guard the plants' },
  power: { learned: 'your power grid', answer: 'They go for solar panels and batteries', counter: 'Stop them further out, and keep panels under turret cover' },
};
export const LEARN_MIN: Record<Habit, number> = { turrets: 100, arms: 80, mining: 40, power: 40 };
export const LEARN_KEEP_PCT = 50;
/** A learned habit is only dropped for another one this much stronger (%), or when it fades below half its LEARN_MIN. */
export const LEARN_SWITCH_PCT = 130;
/** Evidence: one creature killed, one dig in a burrow's territory, one creature with a panel or battery in sight (every LEARN_SIGHT_EVERY ticks). */
export const LEARN_KILL = 10;
export const LEARN_DIG = 6;
export const LEARN_SIGHT = 2;
export const LEARN_SIGHT_EVERY = 20;
/** How far a creature sees, centi-tiles. */
export const LEARN_SIGHT_DIST = 6 * TILE;
/** From the warning to the first creatures that behave differently: time to answer. */
export const LEARN_NOTICE = 300;
/** Answers: how much nearer (%) what they are after seems to them. */
export const LEARN_TARGET_PCT = 30;
/** `arms`: creature i of a group comes as a brute when i % LEARN_BRUTE_EVERY is LEARN_BRUTE_EVERY - 1. */
export const LEARN_BRUTE_EVERY = 4;
