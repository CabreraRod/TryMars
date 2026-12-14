// Headless runner: plays the scripted colony for one or more seeds and prints
// the outcome, key stocks and the per-sol hashes.
// Usage: npm run sim -- [seed] [count]

import { TICKS_PER_SOL } from '../engine/constants.ts';
import { Game } from '../engine/game.ts';
import { objectives } from '../engine/objectives.ts';
import { playScripted } from './plan.ts';

const seed = Number(process.argv[2] ?? 1);
const count = Number(process.argv[3] ?? 1);
let wins = 0;
for (let s = seed; s < seed + count; s++) {
  const g = new Game(s);
  const t0 = Date.now();
  playScripted(g);
  const ms = Date.now() - t0;
  const audit = g.ledger.audit();
  const h = g.habitatStatus();
  if (g.state.outcome === 'won') wins++;
  console.log(
    `seed ${s}: ${g.state.outcome ?? 'running'} at sol ${(g.state.tick / TICKS_PER_SOL).toFixed(2)} ` +
      `| habitat water ${h.water} o2 ${h.o2} | robots ${g.state.robots.length} | killed ${g.state.stats.aliensKilled} ` +
      `| ledger ${audit.length === 0 ? 'closed' : audit.join('; ')} | ${ms} ms`,
  );
  if (count === 1) {
    console.log('  ' + g.state.outcomeReason);
    console.log('  objectives: ' + objectives(g).map((o) => (o.done ? '✓' : '·') + o.id).join(' '));
    console.log('  hashes: ' + g.state.hashes.join(' '));
    for (const e of g.log.filter((e) => e.kind !== 'info').slice(-25)) console.log(`  [${(e.tick / TICKS_PER_SOL).toFixed(2)}] ${e.text}`);
  }
}
// Always printed (also for count 1): cli/check-balance.ts parses it.
console.log(`won ${wins}/${count}`);
