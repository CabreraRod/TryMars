// Guided objectives for Act 1: the recommended order of work, each with a hint.

import { BUILDINGS, CREW_LANDING_SOL, HABITAT_O2_KG, HABITAT_WATER_KG, type BuildingKind } from './constants.ts';
import type { Game } from './game.ts';

export interface Objective {
  id: string;
  title: string;
  hint: string;
  done: boolean;
}

function count(g: Game, kind: BuildingKind): number {
  return g.state.buildings.filter((b) => b.kind === kind && b.built).length;
}

export function objectives(g: Game): Objective[] {
  const s = g.state;
  const hab = g.habitatStatus();
  const list: Objective[] = [
    {
      id: 'power',
      title: 'Power: build 3 solar panels',
      hint: 'Everything runs on electricity, robots included. Place panels near the lander (key 1). Builders fetch parts from the lander and assemble them.',
      done: count(g, 'solar') >= 3,
    },
    {
      id: 'battery',
      title: 'Storage: build a battery',
      hint: 'Panels give nothing at night. A battery (key 2) stores the daytime surplus.',
      done: count(g, 'battery') >= 1,
    },
    {
      id: 'pad',
      title: 'Charging: build a charging pad',
      hint: 'The lander charges robots slowly. A pad (key 3) charges them at 6 kW. A robot with an empty battery stops until another robot brings it a charge.',
      done: count(g, 'pad') >= 1,
    },
    {
      id: 'water',
      title: 'Water: build a water plant near the ice',
      hint: 'Ice deposits are the pale blue tiles. Place a water plant (key 4) close to one: the miner digs ice and the plant melts it.',
      done: count(g, 'waterplant') >= 1 && s.stats.waterMade >= 20,
    },
    {
      id: 'parts',
      title: 'Parts: build a parts printer',
      hint: `The kit will not cover everything. A printer (key 5) turns regolith into parts. The habitat alone needs ${BUILDINGS.habitat.parts}.`,
      done: count(g, 'printer') >= 1 && s.stats.partsPrinted >= 5,
    },
    {
      id: 'turret',
      title: 'Defence: build a laser turret',
      hint: 'Something native lives here. A turret (key 8) fires while it has power; put it where it covers the lander and the habitat.',
      done: count(g, 'turret') >= 1,
    },
    {
      id: 'habitat',
      title: 'Habitat: build the habitat shell',
      hint: `The crew lands on sol ${CREW_LANDING_SOL}. The habitat (key 7) takes ${BUILDINGS.habitat.parts} parts and a long build.`,
      done: hab.built,
    },
    {
      id: 'oxygen',
      title: 'Oxygen: build an electrolyzer',
      hint: 'An electrolyzer (key 6) splits water into oxygen and hydrogen. Haulers carry its oxygen to the habitat.',
      done: count(g, 'electrolyzer') >= 1 && s.stats.o2Made >= 16,
    },
    {
      id: 'stock',
      title: `Stock the habitat: ${HABITAT_WATER_KG} kg water, ${HABITAT_O2_KG} kg oxygen, powered`,
      hint: `Now: ${hab.water} kg water, ${hab.o2} kg oxygen, ${hab.powered ? 'powered' : 'no power'}. Raise the haul priority if stocks lag.`,
      done: hab.ok || s.crewLanded,
    },
    {
      id: 'crew',
      title: 'Crew landing: protect the humans',
      hint: 'The crew brings weapon modules. Select a robot and fit one, then hold off the waves.',
      done: s.outcome === 'won',
    },
  ];
  // Once reached, an objective stays done even if the building is later lost.
  for (const o of list) if (s.objectivesDone.includes(o.id)) o.done = true;
  return list;
}

/** Called by the engine at the end of every tick. */
export function latchObjectives(g: Game): void {
  for (const o of objectives(g)) if (o.done && !g.state.objectivesDone.includes(o.id)) g.state.objectivesDone.push(o.id);
}
