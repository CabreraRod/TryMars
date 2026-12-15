// The Act 1 campaign as Operations: numbered groups of missions with hints.
// Mission completion latches in state (state.objectivesDone, by mission id),
// so a mission stays done even if the building is later lost.

import {
  BUILDINGS,
  CREW_LANDING_SOL,
  HABITAT_O2_KG,
  HABITAT_WATER_KG,
  LAB_POINTS,
  MAP_SURVEY_PCT,
  MAP_SURVEY_RADIUS,
  TILE,
  TURRET_RANGE,
  UPGRADES,
  UPGRADE_ORDER,
  type BuildingKind,
} from './constants.ts';
import { buildingCenter, compassDir, nestCenter, type Game } from './game.ts';
import { LANDER_CX, LANDER_CY } from './world.ts';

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
  'power', 'ice', 'battery', 'pad', 'water', 'parts', 'nest', 'turret', 'habitat', 'oxygen',
  'reserve', 'stock', 'map', 'observer', 'repair', 'specimen', 'research', 'landing', 'crew',
];

/** Display order of the operations. */
const OP_ORDER = ['01', '02', '03', '05', '07', '08', '06', '04'];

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
  const lx = LANDER_CX * TILE;
  const ly = LANDER_CY * TILE;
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
  const nestDir = known ? compassDir(nestCenter(known).x, nestCenter(known).y) : '';
  const damaged = s.buildings.some((b) => b.built && b.hp < BUILDINGS[b.kind].hp);
  const hasLab = count(g, 'lab') > 0;
  const cheapest = Math.min(...UPGRADE_ORDER.filter((u) => !UPGRADES[u].requires).map((u) => UPGRADES[u].cost));

  const raw: { id: string; title: string; lockedHint: string; unlocked: boolean; missions: Mission[] }[] = [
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
          text: 'Locate water ice',
          hint: 'Ice deposits lie 9–15 tiles from the lander, beyond what you can see at first. Let the robots scout until one shows up as pale blue tiles.',
          done: s.iceFound.length > 0,
        },
      ],
    },
    {
      id: '02',
      title: 'Infrastructure & energy',
      lockedHint: '',
      unlocked: true,
      missions: [
        {
          id: 'power',
          text: 'Build 3 solar panels',
          hint: 'Everything runs on electricity, robots included. Place panels near the lander (key 1). Builders fetch parts from the lander and assemble them.',
          done: count(g, 'solar') >= 3,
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
      lockedHint: 'Locate water ice first (Operation 01).',
      unlocked: s.iceFound.length > 0,
      missions: [
        {
          id: 'water',
          text: 'Build a water plant near the ice',
          hint: 'Place a water plant (key 4) close to a known ice deposit: the miner digs ice and the plant melts it. Digging inside a burrow\'s territory angers it, so prefer ice away from them.',
          done: count(g, 'waterplant') >= 1 && s.stats.waterMade >= 20,
        },
        {
          id: 'parts',
          text: 'Build a parts printer',
          hint: `The kit will not cover everything. Place a printer (key 5) before the kit's parts run out: it turns regolith into parts, and the habitat alone needs ${BUILDINGS.habitat.parts}.`,
          done: count(g, 'printer') >= 1 && s.stats.partsPrinted >= 5,
        },
        {
          id: 'reserve',
          text: `Build up a reserve of ${PARTS_RESERVE} parts at the lander (${parts})`,
          hint: 'Repairs and rebuilding need parts on hand. Let the printer run; lower the build priority for a while if the stock never grows.',
          done: count(g, 'printer') >= 1 && s.stats.partsPrinted >= PARTS_RESERVE && parts >= PARTS_RESERVE,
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
      ],
    },
    {
      id: '07',
      title: 'Discovery',
      lockedHint: 'Explore further (Operation 01).',
      unlocked: s.objectivesDone.includes('ice') || s.objectivesDone.includes('map') || s.nests.some((n) => n.discovered) || s.stats.observersSeen > 0,
      missions: [
        {
          id: 'nest',
          text: 'Detect alien activity: find a burrow',
          hint: 'Something lives out there. Scouts find burrows; their territory (a dashed ring) is theirs, and building or digging there angers them.',
          done: s.nests.some((n) => n.discovered),
        },
        {
          id: 'observer',
          text: 'Observe the watchers',
          hint: 'While the burrows are calm they send a watcher to the edge of their ground. Keep that ground explored and you will see one. It does no harm. Once the aliens turn to war (threat 3) they stop watching.',
          // Watchers only come at threat 1-2 before the crew lands; once that window has closed the mission
          // can no longer be done, so it stops blocking Operation 07.
          done: s.stats.observersSeen > 0 || s.threat >= 3 || s.crewLanded,
        },
      ],
    },
    {
      id: '08',
      title: 'Defence & survival',
      lockedHint: 'Find a burrow, or wait until the aliens grow hostile.',
      unlocked: s.nests.some((n) => n.discovered) || s.threat >= 2,
      missions: [
        {
          id: 'turret',
          text: known ? `Build a laser turret facing the ${nestDir} burrow` : 'Build a laser turret facing the nearest burrow (find one first)',
          hint: known
            ? `Raids come from the burrows. Put a turret (key 8) between the lander and the ${nestDir} burrow, within ${TURRET_COLONY_TILES} tiles of the lander. Its range is ${TURRET_RANGE / TILE} tiles.`
            : 'Raids come from the burrows, so you need to know where they are. Scout until one is found.',
          done: turretFacesNest(g),
        },
        {
          id: 'repair',
          text: 'Repair a damaged building',
          hint: damaged
            ? 'Builders repair damaged buildings with one part per 40 HP (job "Repair"). Keep parts at the lander.'
            : 'Nothing is damaged yet. When a raid hits, builders repair with parts from the lander.',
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
          done: s.outcome === 'won',
        },
      ],
    },
    {
      id: '04',
      title: 'Fuel production',
      lockedHint: 'Act 2.',
      unlocked: false,
      missions: [],
    },
  ];

  const byId = new Map(raw.map((o) => [o.id, o]));
  return OP_ORDER.map((id) => {
    const o = byId.get(id)!;
    for (const m of o.missions) if (s.objectivesDone.includes(m.id)) m.done = true;
    const allDone = o.missions.length > 0 && o.missions.every((m) => m.done);
    const status: OperationStatus = allDone ? 'done' : o.unlocked ? 'active' : 'locked';
    return { id: o.id, title: o.title, status, lockedHint: o.lockedHint, missions: o.missions };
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
