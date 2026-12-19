// The evidence panel: what the colony knows about Mars so far, in the order the
// story unfolds. Pure function of the state, so it needs no memory of its own.

import { ANOMALIES } from '../engine/constants.ts';
import type { Game } from '../engine/game.ts';

export interface Clue {
  id: string;
  title: string;
  text: string;
  /** Seen but not understood yet. */
  open?: boolean;
}

export function journal(g: Game): Clue[] {
  const s = g.state;
  const out: Clue[] = [];
  const studied = {
    signal: 'It repeats every 88,775 seconds: one Martian day, to the second. No machine of ours sends it.',
    stones: 'Older than any wind that could have moved them, and warm underneath.',
    filaments: 'Alive. They run down, deeper than the radar reaches.',
  };
  for (const k of ANOMALIES) {
    const a = s.anomalies.find((x) => x.kind === k.kind);
    if (a?.seen) out.push({ id: k.kind, title: k.name, text: a.done ? studied[k.kind] : 'Seen, not studied yet. Take the rover up to it.', open: !a.done });
  }
  if (s.stats.observersSeen) out.push({ id: 'watcher', title: 'Something watches', text: 'It stands at the edge of what we can see, looks at the colony for a while, and goes.' });
  if (s.stats.meddled) out.push({ id: 'meddled', title: 'Machines that stop', text: `${s.stats.meddled} time${s.stats.meddled > 1 ? 's' : ''} so far. Nothing is broken when it happens. It follows where we build and dig.` });
  const held = s.robots.find((r) => r.held);
  if (s.missing) out.push({ id: 'missing', title: `Robot #${s.missing.robot.id} is missing`, text: 'It did not break down: something moved it. The marks on the ground lead away from the colony.', open: true });
  else if (held) out.push({ id: 'missing', title: `Robot #${held.id}, opened`, text: 'Its panels were taken off one by one and laid in a row. Whoever did it was trying to understand it.', open: true });
  else if (s.stats.robotsFreed) out.push({ id: 'missing', title: 'The robot that came back', text: 'Its memory holds six hours of a signal it never recorded. It is the same pulse that comes from the ground.' });
  if (s.nests.some((n) => n.discovered)) out.push({ id: 'burrow', title: 'The burrows', text: 'Built, not dug. The readings are strongest there, and grow when we come close.' });
  if (s.crewLanded) out.push({ id: 'contact', title: 'First contact', text: 'They came out only when people landed. Before that, they never attacked.' });
  return out;
}
