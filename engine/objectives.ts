// The campaign as Operations: numbered groups of missions with hints. Act 2
// unlocks Operation 04 and adds missions to 05, 06 and 08 (shown from Act 2 on).
// Mission completion latches in state (state.objectivesDone, by mission id),
// so a mission stays done even if the building is later lost.

import {
  BUILDINGS,
  CO2_CAPTURE_KG,
  CO2_CAPTURE_TICKS,
  CREW2_COLONISTS,
  CREW2_SOL,
  CREW_LANDING_SOL,
  DEPOT_CAPACITY_KG,
  HABITAT_CAPACITY,
  RESERVE_CH4_KG,
  RESERVE_O2_KG,
  HABITAT_O2_KG,
  HABITAT_WATER_KG,
  LAB_POINTS,
  MAP_SURVEY_PCT,
  MAP_SURVEY_RADIUS,
  MAX_TOOLS,
  OUTPOST_MIN_DIST,
  SITE_MOUNTAIN_DIST,
  SITE_NEST_DIST,
  TOOLS,
  TILE,
  TURRET_RANGE,
  UPGRADES,
  UPGRADE_ORDER,
  type BuildingKind,
} from './constants.ts';
import { buildingCenter, nestCenter, type Game } from './game.ts';
import { PATHS } from './truth.ts';

export interface Mission {
  id: string;
  text: string;
  hint: string;
  done: boolean;
}

export type OperationStatus = 'locked' | 'active' | 'done';

export interface Operation {
  /** Two-digit operation number, e.g. '01'. */
  id: string;
  title: string;
  status: OperationStatus;
  /** Shown for locked operations: what unlocks them. */
  lockedHint: string;
  missions: Mission[];
}

/** Flat mission view (the pre-Operations API, used by cli/run.ts). */
export interface Objective {
  id: string;
  title: string;
  hint: string;
  done: boolean;
}

/** Order in which missions are suggested (the guidance the panel highlights). */
const SUGGEST = [
  'listen', 'choose', 'openings', 'hold', // Act 3: nothing else matters as much
  'inspect', 'rover', 'site', 'touchdown', 'power', 'minerals', 'tool', 'battery', 'pad', 'ice', 'vein', 'ore', 'water', 'oxygen', 'smelter', 'parts', 'missing', 'anomaly', 'nest', 'turret', 'habitat', 'berm',
  'reserve', 'stock', 'map', 'observer', 'repair', 'specimen', 'research', 'landing', 'crew',
  'greenhouse', 'co2', 'sabatier', 'depot', 'habitat2', 'food', 'armory', 'tunnel', 'outpost', 'propellant', 'ship2', 'assault2',
];

/** Act 2: the food reserve Operation 05 asks for, kg in the habitat. */
export const FOOD_RESERVE_KG = 100;

/** A mission that only exists from Act 2 on. */
type RawMission = Mission & { act2?: boolean };

/** Berm segments Operation 08 asks for. */
const BERM_GOAL = 4;
/** Stone and iron ore the first missions ask for, kg. */
const FIRST_STONE_KG = 50;
const FIRST_ORE_KG = 80;

/** Display order of the operations. */
const OP_ORDER = ['00', '01', '02', '03', '05', '07', '08', '06', '04', '09'];

const PARTS_RESERVE = 20;
/** A defence turret must stand within this many tiles of the lander. */
const TURRET_COLONY_TILES = 12;

function count(g: Game, kind: BuildingKind): number {
  return g.state.buildings.filter((b) => b.kind === kind && b.built).length;
}

/**
 * A built turret that covers the approach from the nearest discovered burrow:
 * within TURRET_COLONY_TILES of the lander and closer to that burrow than the
 * lander is.
 */
export function turretFacesNest(g: Game): boolean {
  const n = g.nearestKnownNest();
  if (!n) return false;
  const nc = nestCenter(n);
  const lx = g.cx * TILE;
  const ly = g.cy * TILE;
  const landerD2 = (nc.x - lx) * (nc.x - lx) + (nc.y - ly) * (nc.y - ly);
  for (const b of g.state.buildings) {
    if (b.kind !== 'turret' || !b.built) continue;
    const c = buildingCenter(b);
    const toLander = (c.x - lx) * (c.x - lx) + (c.y - ly) * (c.y - ly);
    const toNest = (c.x - nc.x) * (c.x - nc.x) + (c.y - nc.y) * (c.y - nc.y);
    if (toLander <= TURRET_COLONY_TILES * TILE * (TURRET_COLONY_TILES * TILE) && toNest < landerD2) return true;
  }
  return false;
}

export function operations(g: Game): Operation[] {
  const s = g.state;
  const hab = g.habitatStatus();
  const l = g.lander();
  const parts = l ? g.stock(l, 'parts') : 0;
  const mapped = g.exploredPct(MAP_SURVEY_RADIUS);
  const known = g.nearestKnownNest();
  const nestDir = known ? g.dir(nestCenter(known).x, nestCenter(known).y) : '';
  const damaged = s.buildings.some((b) => b.built && b.hp < BUILDINGS[b.kind].hp);
  const hasLab = count(g, 'lab') > 0;
  const cheapest = Math.min(...UPGRADE_ORDER.filter((u) => !UPGRADES[u].requires && (!UPGRADES[u].crew || s.crewLanded)).map((u) => UPGRADES[u].cost));
  const act2 = s.act >= 2;
  const hab1 = g.habitat();
  const food = hab1 ? g.stock(hab1, 'food') : 0;
  const ship = g.ship2Status();
  const held = s.robots.find((r) => r.held);
  const need2 = s.ship2Landed ? s.crew.colonists : ship.need;

  const raw: { id: string; title: string; lockedHint: string; unlocked: boolean; missions: RawMission[] }[] = [
    {
      id: '00',
      title: 'Landing',
      lockedHint: '',
      unlocked: true,
      missions: [
        {
          id: 'rover',
          text: 'Drive the rover until it sights a mountain',
          hint: 'Click the ground to send the rover there. It reveals the terrain around it. The map holds one mountain, along its north, east or west edge.',
          done: s.mountainFound,
        },
        {
          id: 'inspect',
          text: `Inspect the sites Mission Control picked (${s.candidates.filter((c) => c.verdict).length}/${s.candidates.length})`,
          hint: 'They look good from orbit, but not all of them are. Drive the rover to the light beams, or press "Go" beside a site. Arrow keys or WASD steer in the rover view (V). You can also land anywhere else that is fit.',
          done: s.act > 0 || s.descent > 0 || s.candidates.every((c) => c.verdict),
        },
        {
          id: 'site',
          text: 'Survey flat ground near the mountain',
          hint: `The ship needs a flat, surveyed 4x4 area within ${SITE_MOUNTAIN_DIST} tiles of the mountain and at least ${SITE_NEST_DIST} from any burrow. Ice and ore veins nearby will save the robots long walks.`,
          done: s.act > 0 || s.descent > 0 || (s.tick % 10 === 0 && s.mountainFound && g.bestSite() !== null),
        },
        {
          id: 'touchdown',
          text: 'Land the cargo ship',
          hint: 'Press "Choose landing site" and click a green spot, or let the computer pick the best one you have surveyed. The base goes up around the ship, so choose well.',
          done: s.act > 0,
        },
      ],
    },
    {
      id: '01',
      title: 'Reconnaissance',
      lockedHint: '',
      unlocked: true,
      missions: [
        {
          id: 'map',
          text: `Map the area: explore ${MAP_SURVEY_PCT}% of the ground within ${MAP_SURVEY_RADIUS} tiles of the lander (${mapped}%)`,
          hint: 'Idle robots scout on their own (job priority "Scout"). Raise it to explore faster, or set it to 0 to keep them home. Nothing can be built on dark, unexplored ground.',
          done: mapped >= MAP_SURVEY_PCT,
        },
        {
          id: 'ice',
          text: `Prove water ice with a soil sample (${s.stats.coresAnalysed} analysed)`,
          hint: 'Frost on the ground may be water ice or only frozen CO2. A robot or the rover drills a core, takes it to the lander, and the analysis tells. Robots do it on their own; press "Sample" on a sign to send one there first.',
          done: s.iceFound.length > 0,
        },
        {
          id: 'vein',
          text: 'Prove iron ore with a soil sample',
          hint: 'Dark, rusty patches may be rich ore or just dust. Most of the real ones lie along the foot of the mountain.',
          done: s.oreFound.length > 0,
        },
      ],
    },
    {
      id: '02',
      title: 'Energy & stone',
      lockedHint: '',
      unlocked: true,
      missions: [
        {
          id: 'power',
          text: 'Build 3 solar panels',
          hint: 'Everything runs on electricity, robots included. The robots will see to it. To place one yourself, open the Build tab (key 1).',
          done: count(g, 'solar') >= 3,
        },
        {
          id: 'minerals',
          text: `Dig ${FIRST_STONE_KG} kg of stone (${Math.min(FIRST_STONE_KG, s.stats.stoneMined)} kg)`,
          hint: 'Robots dig on their own (job priority "Mine"), anywhere around the lander. They sinter the stone in place into foundations, and into the habitat\'s radiation shield: most buildings need some besides parts.',
          done: s.stats.stoneMined >= FIRST_STONE_KG,
        },
        {
          id: 'tool',
          text: 'Buy an upgrade for a robot',
          hint: `The robots are all alike. Select one and spend parts on an upgrade for a job: ${TOOLS.construction.name.toLowerCase()}, ${TOOLS.mining.name.toLowerCase()}, ${TOOLS.cargo.name.toLowerCase()} or ${TOOLS.servos.name.toLowerCase()}. Each robot carries up to ${MAX_TOOLS}.`,
          done: s.stats.toolsFitted > 0,
        },
        {
          id: 'battery',
          text: 'Build a battery',
          hint: 'Panels give nothing at night. A battery (key 2) stores the daytime surplus.',
          done: count(g, 'battery') >= 1,
        },
        {
          id: 'pad',
          text: 'Build a charging pad',
          hint: 'The lander charges robots slowly. A pad (key 3) charges them at 6 kW. A robot with an empty battery stops until another robot brings it a charge.',
          done: count(g, 'pad') >= 1,
        },
      ],
    },
    {
      id: '03',
      title: 'Resource extraction',
      lockedHint: 'Prove ice or iron ore with a sample first (Operation 01).',
      unlocked: s.iceFound.length > 0 || s.oreFound.length > 0,
      missions: [
        {
          id: 'ore',
          text: `Mine ${FIRST_ORE_KG} kg of iron ore (${Math.min(FIRST_ORE_KG, s.stats.oreMined)} kg)`,
          hint: 'Robots dig the nearest vein a core has proved, and lay the ore by at the lander until there is a smelter.',
          done: s.stats.oreMined >= FIRST_ORE_KG,
        },
        {
          id: 'water',
          text: 'Build a water plant near the ice',
          hint: 'A little ice is enough for now: its hydrogen starts the smelter, which gives the water back. The crew\'s water and oxygen come later. Place the plant (key 4) close to a known deposit; robots dig no ice until it stands. Digging inside a burrow\'s territory angers it, so prefer ice away from them.',
          done: count(g, 'waterplant') >= 1 && s.stats.waterMade >= 20,
        },
        {
          id: 'smelter',
          text: 'Smelt iron in a smelter',
          hint: `A smelter (key E, ${BUILDINGS.smelter.parts} parts) turns 80 kg of ore and 3 kg of hydrogen into 56 kg of iron and 27 kg of water. The hydrogen comes from an electrolyzer (key 6), so build that too. Keep the kit's parts for this chain: without it there are no more.`,
          done: s.stats.metalMade >= 56,
        },
        {
          id: 'parts',
          text: 'Build a parts printer',
          hint: `The kit will not cover everything. Place a printer (key 5) before the kit's parts run out: it makes one part from 5 kg of metal, and the habitat alone needs ${BUILDINGS.habitat.parts}.`,
          done: count(g, 'printer') >= 1 && s.stats.partsPrinted >= 5,
        },
        {
          id: 'reserve',
          text: `Build up a reserve of ${PARTS_RESERVE} parts at the lander (${parts})`,
          hint: 'Repairs and rebuilding need parts on hand. Let the printer run; lower the build priority for a while if the stock never grows.',
          done: count(g, 'printer') >= 1 && s.stats.partsPrinted >= PARTS_RESERVE && parts >= PARTS_RESERVE,
        },
        {
          id: 'outpost',
          act2: true,
          text: `Found an outpost at a distant deposit (${s.stats.outpostKg} kg dug)`,
          hint: `An outpost (key O, ${BUILDINGS.outpost.parts} parts) stands beside ice or iron ore at least ${OUTPOST_MIN_DIST} tiles from the lander and digs by itself. Robots bring it parts as supplies along the line on the map; raiders know the way too, so guard it with a turret or berms.`,
          done: s.stats.outpostKg >= 45,
        },
      ],
    },
    {
      id: '05',
      title: 'Habitats & life support',
      lockedHint: 'Get a water plant running (Operation 03).',
      unlocked: s.objectivesDone.includes('water'),
      missions: [
        {
          id: 'habitat',
          text: 'Build the habitat shell',
          hint: `The crew lands on sol ${CREW_LANDING_SOL}. The habitat (key 7) takes ${BUILDINGS.habitat.parts} parts and a long build.`,
          done: hab.built,
        },
        {
          id: 'oxygen',
          text: 'Build an electrolyzer',
          hint: 'An electrolyzer (key 6) splits water into oxygen and hydrogen. Haulers carry its oxygen to the habitat.',
          done: count(g, 'electrolyzer') >= 1 && s.stats.o2Made >= 16,
        },
        {
          id: 'stock',
          text: `Stock the habitat: ${HABITAT_WATER_KG} kg water, ${HABITAT_O2_KG} kg oxygen, powered`,
          hint: `Now: ${hab.water} kg water, ${hab.o2} kg oxygen, ${hab.powered ? 'powered' : 'no power'}. Raise the haul priority if stocks lag.`,
          done: hab.ok || s.crewLanded,
        },
        {
          id: 'greenhouse',
          act2: true,
          text: 'Grow food: build a greenhouse',
          hint: `The crew's food runs out in about three sols. A greenhouse (key G) turns CO2 and water into food (and some oxygen); it needs CO2 from a capture unit (key C) and water. One feeds about four colonists.`,
          done: count(g, 'greenhouse') >= 1 && s.stats.foodMade >= 15,
        },
        {
          id: 'food',
          act2: true,
          text: `Keep a food reserve of ${FOOD_RESERVE_KG} kg in the habitat (${food} kg)`,
          hint: 'Haulers carry food from the greenhouses to the habitat. Eight colonists after the second landing eat twice as much: a second greenhouse helps.',
          done: food >= FOOD_RESERVE_KG,
        },
      ],
    },
    {
      id: '07',
      title: 'Evidence',
      lockedHint: 'Explore further (Operation 01).',
      unlocked: s.objectivesDone.includes('ice') || s.objectivesDone.includes('map') || s.nests.some((n) => n.discovered) || s.stats.observersSeen > 0 || s.stats.robotsTaken > 0 || s.anomalies.some((a) => a.seen),
      missions: [
        {
          id: 'anomaly',
          text: `Study the anomalies (${s.stats.anomaliesStudied}/${s.anomalies.length})`,
          hint: 'Things in the ground that should not be there. Drive the rover up to one and wait a moment, or let an idle robot do it (job priority "Scout"). Each one is worth research points.',
          done: s.anomalies.length > 0 && s.anomalies.every((a) => a.done),
        },
        // Only once it has happened: the panel must not give it away.
        ...(s.stats.robotsTaken > 0 ? [{
          id: 'missing',
          text: held ? `Bring robot #${held.id} home` : s.missing ? `Find robot #${s.missing.robot.id}` : 'Bring the missing robot home',
          hint: held
            ? 'Another robot will cut it free and carry it to the lander, where it takes 2 parts to mend. It must get there before its time runs out.'
            : 'It left marks on the ground where it was last seen. Follow them with the rover. The other robots start searching on their own after a while.',
          done: s.stats.robotsFreed > 0,
        }] : []),
        {
          id: 'nest',
          text: 'Find the source of the strange readings',
          hint: 'They grow stronger in one direction. Scouts or the rover will find the source. Building or digging close to it makes them worse: keep your distance until you know what it is.',
          done: s.nests.some((n) => n.discovered),
        },
        {
          id: 'observer',
          text: 'Catch sight of whatever is watching',
          hint: 'Something moves at the edge of the explored ground, looks at the colony and goes away. Keep that ground explored and you will see it. It does no harm.',
          // Watchers only come at threat 1-2 before the crew lands; once that window has closed the mission
          // can no longer be done, so it stops blocking Operation 07.
          done: s.stats.observersSeen > 0 || s.threat >= 3 || s.crewLanded,
        },
      ],
    },
    {
      id: '08',
      title: 'Defence & survival',
      lockedHint: 'Find out what is out there first (Operation 07).',
      unlocked: s.nests.some((n) => n.discovered) || s.stats.robotsTaken > 0 || s.crewLanded,
      missions: [
        {
          id: 'turret',
          text: known ? `Build a laser turret facing the ${nestDir} burrow` : 'Build a laser turret facing the nearest burrow (find one first)',
          hint: known
            ? `${s.crewLanded ? 'They come from the burrows.' : 'Nothing has attacked us. But four people are about to land, and something out there takes our machines.'} Put a turret (key 8) between the lander and the ${nestDir} burrow, within ${TURRET_COLONY_TILES} tiles of the lander. Its range is ${TURRET_RANGE / TILE} tiles.`
            : 'You need to know where they would come from. Scout until a burrow is found.',
          done: turretFacesNest(g),
        },
        {
          id: 'berm',
          text: `Raise ${BERM_GOAL} berm segments in the raiders' way (${Math.min(BERM_GOAL, s.stats.bermsBuilt)})`,
          hint: 'Drag a line with the earth berm (key B), across the approach and inside your turret\'s reach. Creatures go round a short line and dig through a long one, under fire either way. Berms cost robot time, not parts.',
          done: s.stats.bermsBuilt >= BERM_GOAL,
        },
        {
          id: 'repair',
          text: 'Repair a damaged building',
          hint: damaged
            ? 'Robots repair damaged buildings with one part per 40 HP (job "Repair"). Keep parts at the lander.'
            : 'Nothing is damaged yet. When something is, robots repair it with parts from the lander.',
          done: s.stats.repairs > 0,
        },
        {
          id: 'specimen',
          text: 'Analyse an alien specimen',
          hint: hasLab
            ? `Every creature killed leaves a specimen where it fell. Haulers carry them to the lab (job "Haul"), which turns each into ${LAB_POINTS} research points.`
            : `Build a research lab (key ${BUILDINGS.lab.key}, ${BUILDINGS.lab.parts} parts). Every creature killed leaves a specimen; haulers carry them to the lab.`,
          done: s.stats.specimens > 0,
        },
        {
          id: 'research',
          text: `Research an upgrade (${s.research.points} points)`,
          hint: `Spend research points in the colony panel. The cheapest upgrade costs ${cheapest}. Weak points help turrets and armed robots alike.`,
          done: s.research.done.length > 0,
        },
        {
          id: 'tunnel',
          act2: true,
          text: 'Fill an alien tunnel',
          hint: 'An angry burrow digs toward the colony: tremors give it away half a sol before the mouth opens, where your turrets cover least. Raids use it from then on. Robots fill it with 60 kg of stone (job "Repair") once the ground settles and no creature is near; armed ones go at once.',
          done: s.stats.tunnelsFilled > 0,
        },
        {
          id: 'armory',
          act2: true,
          text: 'Machine a weapon module at an armory',
          hint: `An armory (key K, ${BUILDINGS.armory.parts} parts) turns 2 parts into a weapon module. Haulers bring modules to the lander; fit them on robots. With enough armed robots, attacking a burrow becomes a real option.`,
          done: s.stats.modulesMade >= 1,
        },
      ],
    },
    {
      id: '06',
      title: 'Colonization',
      lockedHint: 'Stock the habitat (Operation 05).',
      unlocked: s.objectivesDone.includes('stock') || s.crewLanded,
      missions: [
        {
          id: 'landing',
          text: `The crew lands on sol ${CREW_LANDING_SOL}`,
          hint: `Keep the habitat powered and stocked until sol ${CREW_LANDING_SOL}. The landing will rouse every burrow (threat level 3 or more).`,
          done: s.crewLanded,
        },
        {
          id: 'crew',
          text: 'Survive the arrival assault',
          hint: 'The crew brings weapon modules. Select a robot and fit one, then hold off the waves from the burrows.',
          done: act2 || s.outcome === 'won',
        },
        {
          id: 'habitat2',
          act2: true,
          text: `Make room for ${need2} colonists (${g.habitatCapacity()} now)`,
          hint: `Each habitat holds ${HABITAT_CAPACITY}. The second ship brings ${CREW2_COLONISTS} more colonists on sol ${CREW2_SOL}: build a second habitat (key 7) and keep it powered.`,
          done: g.habitatCapacity() >= need2,
        },
        {
          id: 'ship2',
          act2: true,
          text: `Receive the second ship on sol ${CREW2_SOL}`,
          hint: `It lands only if there is room for everyone and ${RESERVE_CH4_KG} kg methane + ${RESERVE_O2_KG} kg oxygen wait in the fuel depots (Operation 04). Its landing rouses the burrows again.`,
          done: s.ship2Landed,
        },
        {
          id: 'assault2',
          act2: true,
          text: 'Survive the second arrival assault',
          hint: 'The second crew brings weapon modules too. Keep turrets powered and armed robots near the habitats.',
          done: s.act >= 3,
        },
      ],
    },
    {
      id: '04',
      title: 'Fuel production',
      lockedHint: 'Act 2: beat the crew assault first.',
      unlocked: act2,
      missions: [
        {
          id: 'co2',
          act2: true,
          text: 'Capture CO2 from the atmosphere',
          hint: `A CO2 capture unit (key C) compresses ${CO2_CAPTURE_KG} kg of CO2 every ${CO2_CAPTURE_TICKS} ticks while powered. Haulers take it to greenhouses first, then to the Sabatier reactor.`,
          done: count(g, 'co2capture') >= 1 && s.stats.co2Captured >= 20,
        },
        {
          id: 'sabatier',
          act2: true,
          text: 'Make methane in a Sabatier reactor',
          hint: 'The reactor (key R) combines CO2 with hydrogen from the electrolyzer: 11 kg CO2 + 2 kg H2 -> 4 kg methane + 9 kg water. The electrolyzer must keep running, so it needs water.',
          done: count(g, 'sabatier') >= 1 && s.stats.ch4Made >= 8,
        },
        {
          id: 'depot',
          act2: true,
          text: 'Build a fuel depot',
          hint: `A depot (key P) holds ${DEPOT_CAPACITY_KG} kg of methane and oxygen together. The reserve needs ${RESERVE_CH4_KG + RESERVE_O2_KG} kg, so plan for two.`,
          done: count(g, 'fueldepot') >= 1,
        },
        {
          id: 'propellant',
          act2: true,
          text: `Fill the depots: ${RESERVE_CH4_KG} kg methane, ${RESERVE_O2_KG} kg oxygen (${ship.ch4} / ${ship.o2})`,
          hint: `The second ship loads this reserve for its return flight when it lands on sol ${CREW2_SOL}. Oxygen beyond the habitat's buffer goes to the depots automatically.`,
          done: s.ship2Landed || (ship.ch4 >= RESERVE_CH4_KG && ship.o2 >= RESERVE_O2_KG),
        },
      ],
    },
    {
      id: '09',
      title: 'Under Mars',
      lockedHint: '',
      unlocked: s.act >= 3,
      missions: [
        {
          id: 'listen',
          text: `Listen at the openings (${s.truth.openings.filter((o) => o.heard).length}/${s.truth.openings.length})`,
          hint: 'Robots go by themselves when no creature is near; the rover can listen too. What lies there wakes when the pulse is complete.',
          done: s.act >= 3 && s.truth.openings.every((o) => o.heard),
        },
        {
          id: 'choose',
          text: 'Decide what to do about it',
          hint: 'The Plan tab shows the three ways, what each takes and who stands behind it. It is decided once.',
          done: s.truth.path !== null,
        },
        {
          id: 'openings',
          text: s.truth.path ? `${PATHS[s.truth.path].name}: ${s.truth.openings.filter((o) => !g.openingLacks(o)).length}/${s.truth.openings.length} openings` : 'Do what was decided at every opening',
          hint: s.truth.path ? `${PATHS[s.truth.path].cost}, from the lander. Robots carry it while no creature is near.` : 'First listen, then decide.',
          done: s.truth.hold > 0,
        },
        {
          id: 'hold',
          text: 'Hold on for one more sol',
          hint: 'Keep the lander, the habitats and the people safe until it is over.',
          done: s.outcome === 'won',
        },
      ],
    },
  ];

  const byId = new Map(raw.map((o) => [o.id, o]));
  // The landing operation belongs to matches played with the prologue; until touchdown it is the only one.
  return OP_ORDER.filter((id) => (id === '00' ? s.rover !== null : id === '09' ? s.act >= 3 : s.act > 0)).map((id) => {
    const o = byId.get(id)!;
    const missions: Mission[] = o.missions
      .filter((m) => act2 || !m.act2)
      .map((m) => ({ id: m.id, text: m.text, hint: m.hint, done: m.done || s.objectivesDone.includes(m.id) }));
    const allDone = missions.length > 0 && missions.every((m) => m.done);
    const status: OperationStatus = allDone ? 'done' : o.unlocked ? 'active' : 'locked';
    return { id: o.id, title: o.title, status, lockedHint: o.lockedHint, missions };
  });
}

/** Every mission as a flat list, in display order. */
export function objectives(g: Game): Objective[] {
  return operations(g).flatMap((o) => o.missions.map((m) => ({ id: m.id, title: m.text, hint: m.hint, done: m.done })));
}

/** The next suggested mission among the active operations, or null when none is left. */
export function currentObjective(g: Game): { op: Operation; mission: Mission } | null {
  const ops = operations(g);
  for (const id of SUGGEST) {
    for (const op of ops) {
      if (op.status !== 'active') continue;
      const m = op.missions.find((x) => x.id === id);
      if (m && !m.done) return { op, mission: m };
    }
  }
  return null;
}

/** Called by the engine at the end of every tick. Only active operations' missions latch. */
export function latchObjectives(g: Game): void {
  const done = g.state.objectivesDone;
  for (const op of operations(g)) {
    if (op.status === 'locked') continue;
    for (const m of op.missions) if (m.done && !done.includes(m.id)) done.push(m.id);
  }
}
