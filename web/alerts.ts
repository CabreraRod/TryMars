// Threat alerts: watches the event log for raids and waves.

import type { Game, GameEvent } from '../engine/game.ts';

export function isRaidEvent(e: GameEvent): boolean {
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

/** Centroid of the living aliens in centi-tiles, or null when there are none. */
export function alienCentroid(g: Game): { x: number; y: number } | null {
  const a = g.state.aliens;
  if (!a.length) return null;
  let x = 0;
  let y = 0;
  for (const e of a) { x += e.x; y += e.y; }
  return { x: x / a.length, y: y / a.length };
}
