// A scripted player used by tests and the headless runner: it places a
// sensible colony at fixed times and arms robots when the crew lands.
// It is a baseline for balancing, not an optimal player. The colony itself
// lives in cli/strategies.ts as the 'careful' archetype; these exports keep
// the original API.

import type { Game, Order } from '../engine/game.ts';
import { CAREFUL, careful, runStrategy, timetableOrders } from './strategies.ts';

export function scriptedOrders(g: Game): Map<number, Order[]> {
  return timetableOrders(g, CAREFUL);
}

/** Runs the scripted player to the end (or `maxTicks`). */
export function playScripted(g: Game, maxTicks = 12_000): void {
  runStrategy(g, careful, maxTicks);
}
