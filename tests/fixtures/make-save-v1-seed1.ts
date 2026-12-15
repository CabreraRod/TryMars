// Regenerates tests/fixtures/save-v1-seed1.json, the stored save that
// tests/persist.test.ts must keep loading to its recorded hash.
//
// Usage: npx tsx tests/fixtures/make-save-v1-seed1.ts
//
// Only run this on purpose (see the note on the fixture test): regenerating it
// accepts that saves written by earlier builds no longer load.

import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { playScripted } from '../../cli/plan.ts';
import { Game } from '../../engine/game.ts';
import { saveGame, serializeSave } from '../../engine/persist.ts';

const g = new Game(1);
playScripted(g, 5500); // mid-sol 5: buildings, robots, a dust storm forecast behind us
// A queued, not yet applied order, so the fixture also covers pendingOrders.
g.order({ type: 'priority', category: 'haul', value: 4 });
const save = saveGame(g);
const out = fileURLToPath(new URL('./save-v1-seed1.json', import.meta.url));
writeFileSync(out, JSON.stringify(save, null, 1) + '\n');
console.log(`wrote ${out}: tick ${save.tick}, ${save.orderLog.length} orders, hash ${save.hash}`);
