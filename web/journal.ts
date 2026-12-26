// The evidence panel: what the colony knows about Mars so far, in the order the
// story unfolds. Pure function of the state, so it needs no memory of its own.

import { ANOMALIES, HABIT_TEXT } from '../engine/constants.ts';
import type { Game } from '../engine/game.ts';
import { TRUTHS } from '../engine/truth.ts';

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
  if (s.stats.strays) {
    out.push({ id: 'stray', title: 'It goes back', text: `${s.stats.strays > 1 ? `${s.stats.strays} times now, the` : 'The'} robot that came back has left its work and walked out toward where it was found. It stacks three stones and stands there, still. Its log shows nothing for those minutes.`, open: !s.crewLanded && !!s.stray });
  }
  if (s.stats.robotsTurned) {
    out.push({ id: 'turned', title: 'One of ours, on their side', text: s.stats.robotsReclaimed
      ? 'Its controller had been written over, line by line, by something that has learned our code. We wrote it back. It does not remember.'
      : 'It came out of a burrow with them, lamps red, and does not answer. Bring it down, carry it home, and its controller can be written back.', open: !s.stats.robotsReclaimed });
  }
  if (s.stats.adapted) {
    const h = s.learned.habit;
    out.push({ id: 'learned', title: 'They are watching how we live', text: h
      ? `The attacks change after we do. Now it is ${HABIT_TEXT[h].learned}. ${HABIT_TEXT[h].answer}. If we change, they will have to learn again.`
      : 'The attacks changed after we did. Then we changed, and what they had learned stopped being true. They learn from what happens to them, and they forget.', open: !!h });
  }
  if (s.nests.some((n) => n.discovered)) out.push({ id: 'burrow', title: 'The burrows', text: 'Built, not dug. The readings are strongest there, and grow when we come close.' });
  if (s.crewLanded) out.push({ id: 'contact', title: 'First contact', text: 'They came out only when people landed. Before that, they never attacked.' });
  const heard = s.truth.openings.filter((o) => o.heard).length;
  if (s.act >= 3) out.push({ id: 'openings', title: 'The ground opened', text: heard ? 'The pulse we first heard in the buried signal comes from here. It was never a message.' : 'Three places, the same pulse. Nobody has listened to it from this close.', open: heard < s.truth.openings.length });
  TRUTHS.slice(0, heard).forEach((text, i) => out.push({ id: `truth-${i + 1}`, title: ['One body', 'What the burrows are for', 'Nobody holds it'][i], text }));
  return out;
}
