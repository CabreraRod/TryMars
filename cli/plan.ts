// The reference player used by tests and the headless runner: 'guided' in
// cli/strategies.ts. The robots decide what to build; the player only turns
// them to defence before each landing. It is the baseline for balancing, not
// an optimal player.

import type { Game, Order } from '../engine/game.ts';
import { CAREFUL, MATCH_TICKS, guided, runStrategy, timetableOrders } from './strategies.ts';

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
  runStrategy(g, guided, maxTicks);
}
