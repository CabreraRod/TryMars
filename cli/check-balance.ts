// Balance smoke test: runs the headless scripted player ('careful', the whole
// campaign) over a seed range and fails if either act's count drops below its
// floor. Catches tuning changes that make the game unwinnable for a competent
// player.
// Usage: npx tsx cli/check-balance.ts [seed=1] [count=20] [minAct1=14] [minWon=ACT2_FLOOR]
//
// Two counts, two floors:
//   act1  matches that completed Act 1 (beat the crew assault). Act 1 is
//         unchanged by Act 2, so this keeps its old floor (14/20).
//   won   matches that won the campaign (Act 2 complete: the second ship
//         landed and its assault was beaten). Its floor is ACT2_FLOOR unless
//         a fifth argument overrides it.

import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

/** Default floor for whole-campaign wins on seeds 1-20 (careful wins 14/20 at GAME_VERSION 0.4.0; 55% is the low end of the Act 2 target). */
export const ACT2_FLOOR = 11;

const seed = Number(process.argv[2] ?? 1);
const count = Number(process.argv[3] ?? 20);
const minAct1 = Number(process.argv[4] ?? 14);
const minWon = Number(process.argv[5] ?? ACT2_FLOOR);

// Spawn the real runner so this checks exactly what `npm run sim` reports.
const run = join(import.meta.dirname, 'run.ts');
const res = spawnSync(process.execPath, ['--import', 'tsx', run, String(seed), String(count)], {
  encoding: 'utf8',
  stdio: ['ignore', 'pipe', 'inherit'],
});
process.stdout.write(res.stdout ?? '');
if (res.status !== 0) {
  console.error(`check-balance: runner exited with ${res.status}`);
  process.exit(1);
}

function count2(label: string): { n: number; total: number } {
  const m = new RegExp(`^${label} (\\d+)/(\\d+)$`, 'm').exec(res.stdout ?? '');
  if (!m) {
    console.error(`check-balance: no "${label} N/M" line in runner output`);
    process.exit(1);
  }
  const total = Number(m[2]);
  if (total !== count) {
    console.error(`check-balance: FAIL, runner reported ${total} matches, expected ${count}`);
    process.exit(1);
  }
  return { n: Number(m[1]), total };
}
const act1 = count2('act1');
const won = count2('won');

// Every per-seed line must report a closed ledger (audit clean at the end).
const seedLines = (res.stdout ?? '').split('\n').filter((l) => /^seed \d+:/.test(l));
if (seedLines.length !== count) {
  console.error(`check-balance: FAIL, ${seedLines.length} per-seed lines, expected ${count}`);
  process.exit(1);
}
const open = seedLines.filter((l) => !/\| ledger closed \|/.test(l));
if (open.length > 0) {
  console.error(`check-balance: FAIL, ledger not closed on ${open.length} seed(s):\n  ${open.join('\n  ')}`);
  process.exit(1);
}

let fail = false;
if (act1.n < minAct1) {
  console.error(`check-balance: FAIL, Act 1 completed ${act1.n}/${act1.total}, need at least ${minAct1}`);
  fail = true;
}
if (won.n < minWon) {
  console.error(`check-balance: FAIL, campaign won ${won.n}/${won.total}, need at least ${minWon}`);
  fail = true;
}
if (fail) process.exit(1);
console.log(`check-balance: ok, Act 1 ${act1.n}/${act1.total} (floor ${minAct1}), campaign won ${won.n}/${won.total} (floor ${minWon}), all ledgers closed`);
