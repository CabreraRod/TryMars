import { TILE } from '../engine/constants.ts';
// Threat alerts: watches the event log for raids and waves.

import { nestCenter, type Game, type GameEvent } from '../engine/game.ts';

export function isRaidEvent(e: GameEvent): boolean {
  if (e.kind === 'warn' && e.text.startsWith('Movement detected')) return true; // the raid's advance warning
  return e.kind === 'bad' && (e.text.startsWith('Alien raid') || e.text.startsWith('A large alien wave'));
}

/**
 * Returns raid events that appeared since the last call. The engine trims its
 * log to the last 300 entries, so events are tracked by identity, not index.
 */
export class ThreatWatch {
  private game: Game | null = null;
  private seen = new WeakSet<GameEvent>();

  poll(g: Game): GameEvent[] {
    if (g !== this.game) {
      this.game = g;
      this.seen = new WeakSet();
      for (const e of g.log) this.seen.add(e);
      return [];
    }
    const fresh: GameEvent[] = [];
    for (let i = g.log.length - 1; i >= 0; i--) {
      const e = g.log[i];
      if (this.seen.has(e)) break;
      this.seen.add(e);
      if (isRaidEvent(e)) fresh.unshift(e);
    }
    return fresh;
  }
}

/**
 * Centroid of the living hostile aliens in centi-tiles (watchers excluded);
 * with none about, the burrow whose raid is due next (the one a "movement
 * detected" warning names), or null.
 */
export function alienCentroid(g: Game): { x: number; y: number } | null {
  // Only what the colony can see: aliens on explored ground, burrows already discovered.
  const a = g.state.aliens.filter((e) => e.role !== 'observer' && g.isExplored(Math.floor(e.x / TILE), Math.floor(e.y / TILE)));
  if (!a.length) {
    const next = g.state.nests.filter((n) => n.nextRaid > 0 && n.discovered).sort((p, q) => p.nextRaid - q.nextRaid || p.id - q.id)[0];
    return next ? nestCenter(next) : null;
  }
  let x = 0;
  let y = 0;
  for (const e of a) { x += e.x; y += e.y; }
  return { x: x / a.length, y: y / a.length };
}
