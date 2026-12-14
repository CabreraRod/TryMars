// Balance smoke test: runs the headless scripted player over a seed range and
// fails if the win count drops below a floor. Catches tuning changes that
// make the game unwinnable for a competent player.
// Usage: npx tsx cli/check-balance.ts [seed=1] [count=20] [minWins=14]

import { spawnSync } from 'node:child_process';
import { join } from 'node:path';

const seed = Number(process.argv[2] ?? 1);
const count = Number(process.argv[3] ?? 20);
const minWins = Number(process.argv[4] ?? 14);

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

const m = /^won (\d+)\/(\d+)$/m.exec(res.stdout ?? '');
if (!m) {
  console.error('check-balance: no "won N/M" line in runner output');
  process.exit(1);
}
const wins = Number(m[1]);
const total = Number(m[2]);
if (total !== count) {
  console.error(`check-balance: FAIL, runner reported ${total} matches, expected ${count}`);
  process.exit(1);
}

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

if (wins < minWins) {
  console.error(`check-balance: FAIL, won ${wins}/${total}, need at least ${minWins}`);
  process.exit(1);
}
console.log(`check-balance: ok, won ${wins}/${total} (floor ${minWins}), all ledgers closed`);
