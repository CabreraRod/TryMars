// Headless runner: plays the scripted colony (Act 1 and Act 2) for one or more
// seeds and prints the outcome, key stocks and the per-sol hashes.
// Usage: npm run sim -- [seed] [count] [--no-rover]
// Each match starts with the rover, like the real game, and the scripted pilot picks the landing site.
// With --no-rover the ship is already down at the map's centre.
//
// Three summary lines; act1 and won are parsed by cli/check-balance.ts:
//   act1 N/M  matches that completed Act 1 (beat the crew assault)
//   act2 N/M  matches that completed Act 2 (beat the second arrival's assault)
//   won N/M   matches that reached a good ending (Act 3)

import { TICKS_PER_SOL } from '../engine/constants.ts';
import { Game } from '../engine/game.ts';
import { objectives } from '../engine/objectives.ts';
import { playScripted } from './plan.ts';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const prologue = !process.argv.includes('--no-rover');
const seed = Number(args[0] ?? 1);
const count = Number(args[1] ?? 1);
let wins = 0;
let act1 = 0;
let act2 = 0;
for (let s = seed; s < seed + count; s++) {
  const g = new Game(s, { prologue });
  const t0 = Date.now();
  playScripted(g);
  const ms = Date.now() - t0;
  const audit = g.ledger.audit();
  const h = g.habitatStatus();
  if (g.state.outcome === 'won') wins++;
  if (g.state.act >= 2) act1++;
  if (g.state.act >= 3) act2++;
  const st = g.state;
  console.log(
    `seed ${s}: ${st.outcome ?? 'running'}${st.ending ? ` (${st.ending})` : ''} at sol ${(st.tick / TICKS_PER_SOL).toFixed(2)} ` +
      `| act 1 ${st.act >= 2 ? `done sol ${(st.act2Tick / TICKS_PER_SOL).toFixed(2)}` : 'failed'} ` +
      `| colonists ${st.crew.colonists} (${st.crew.deaths} died) | depots ch4 ${g.stockOf('fueldepot', 'ch4')} o2 ${g.stockOf('fueldepot', 'o2')} ` +
      `| habitat water ${h.water} o2 ${h.o2} | robots ${st.robots.length} | killed ${st.stats.aliensKilled} ` +
      `| ledger ${audit.length === 0 ? 'closed' : audit.join('; ')} | ${ms} ms`,
  );
  if (count === 1) {
    console.log('  ' + g.state.outcomeReason);
    console.log('  objectives: ' + objectives(g).map((o) => (o.done ? '✓' : '·') + o.id).join(' '));
    console.log('  hashes: ' + g.state.hashes.join(' '));
    for (const e of g.log.filter((e) => e.kind !== 'info').slice(-25)) console.log(`  [${(e.tick / TICKS_PER_SOL).toFixed(2)}] ${e.text}`);
  }
}
// Always printed (also for count 1): cli/check-balance.ts parses them.
console.log(`act1 ${act1}/${count}`);
console.log(`act2 ${act2}/${count}`);
console.log(`won ${wins}/${count}`);
