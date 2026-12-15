// A scripted player used by tests and the headless runner: it scouts, places
// a sensible colony as the fog allows (first turret toward the nearest known
// burrow, nothing inside burrow territory) and arms robots when the crew
// lands. It is a baseline for balancing, not an optimal player. The colony
// itself lives in cli/strategies.ts as the 'careful' archetype; these exports
// keep the original API.

import type { Game, Order } from '../engine/game.ts';
import { CAREFUL, MATCH_TICKS, careful, runStrategy, timetableOrders } from './strategies.ts';

/**
 * The careful timetable as fixed orders on the omniscient layout. It ignores
 * the fog of war (the water plant's tile may still be unexplored when its
 * order fires); prefer playScripted / runStrategy.
 */
export function scriptedOrders(g: Game): Map<number, Order[]> {
  return timetableOrders(g, CAREFUL);
}

/** Runs the scripted player to the end (or `maxTicks`). */
export function playScripted(g: Game, maxTicks = MATCH_TICKS): void {
  runStrategy(g, careful, maxTicks);
}
