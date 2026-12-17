import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { playScripted } from '../cli/plan.ts';
import { careful, runStrategy } from '../cli/strategies.ts';
import { TICKS_PER_SOL } from '../engine/constants.ts';
import { Game } from '../engine/game.ts';
import {
  DesyncError,
  Replay,
  SAVE_FORMAT,
  SAVE_VERSION,
  SaveFormatError,
  SaveVersionError,
  loadGame,
  loadGameFromText,
  parseSave,
  replayTo,
  saveGame,
  serializeSave,
  type SaveFile,
} from '../engine/persist.ts';
import { Rng } from '../engine/rng.ts';

const MATCH_END = 12_000;

/** Plays the scripted match of `seed` to tick `t` and saves it (through text, like a real save). */
function savedAt(seed: number, t: number): { g: Game; save: SaveFile } {
  const g = new Game(seed);
  runStrategy(g, careful, t); // a player who places everything by hand: a long order log
  const save = parseSave(serializeSave(saveGame(g)));
  return { g, save };
}

/** Saves at `t`, loads, plays both games to the end and checks they are the same match. */
function expectRoundTrip(seed: number, t: number): void {
  const { g, save } = savedAt(seed, t);
  const loaded = loadGame(save);
  expect(loaded.state.tick).toBe(g.state.tick);
  expect(loaded.hashState()).toBe(g.hashState());
  playScripted(g, MATCH_END);
  playScripted(loaded, MATCH_END);
  expect(loaded.state.hashes).toEqual(g.state.hashes);
  expect(loaded.state.outcome).toBe(g.state.outcome);
  expect(loaded.state.tick).toBe(g.state.tick);
  expect(loaded.hashState()).toBe(g.hashState());
  expect(loaded.orderLog).toEqual(g.orderLog);
}

describe('save round trip', () => {
  it.each([0, 1, 300, 999, 1000, 2500, 5000, 7777, 10_000])('seed 1, saved at tick %i, plays on identically', (t) => {
    expectRoundTrip(1, t);
  }, 30_000);

  it('round-trips at seeded random points over several seeds', () => {
    const pick = new Rng(20261214);
    for (const seed of [2, 3, 4, 9]) {
      const end = new Game(seed);
      playScripted(end, MATCH_END);
      for (let k = 0; k < 2; k++) expectRoundTrip(seed, pick.int(end.state.tick + 1));
    }
  }, 120_000);

  it('keeps orders that were queued but not yet applied', () => {
    const g = new Game(5);
    playScripted(g, 1234);
    g.order({ type: 'priority', category: 'mine', value: 5 });
    g.order({ type: 'minerMode', mode: 'ice' });
    const save = parseSave(serializeSave(saveGame(g)));
    expect(save.pendingOrders).toHaveLength(2);
    const loaded = loadGame(save);
    expect(loaded.pendingOrders()).toEqual(g.pendingOrders());
    playScripted(g, 4000);
    playScripted(loaded, 4000);
    expect(loaded.state.minerMode).toBe('ice');
    expect(loaded.hashState()).toBe(g.hashState());
    expect(loaded.orderLog).toEqual(g.orderLog);
  }, 30_000);

  it('can save a finished match and load it back', () => {
    // Nobody builds anything on seed 2, so the match is lost when the crew arrives.
    const g = new Game(2);
    while (!g.state.outcome) g.step();
    const save = parseSave(serializeSave(saveGame(g)));
    expect(g.state.outcome).not.toBeNull();
    const loaded = loadGame(save);
    expect(loaded.state.outcome).toBe(g.state.outcome);
    expect(loaded.state.hashes).toEqual(g.state.hashes);
  }, 30_000);

  it('serializes deterministically and stays small', () => {
    const { g } = savedAt(1, 6000);
    const a = serializeSave(saveGame(g));
    expect(serializeSave(saveGame(g))).toBe(a);
    expect(a.length).toBeLessThan(10_000);
  });
});

describe('replay', () => {
  it('replayTo gives the same state as the live game at every sol', () => {
    const g = new Game(1);
    const states: string[] = [];
    while (g.state.tick < 4 * TICKS_PER_SOL) {
      playScripted(g, g.state.tick + TICKS_PER_SOL);
      states.push(g.hashState());
    }
    const save = saveGame(g);
    for (let i = 0; i < states.length; i++) expect(replayTo(save, (i + 1) * TICKS_PER_SOL).hashState()).toBe(states[i]);
  }, 30_000);

  it('steps forward and seeks back to identical states', () => {
    const { save } = savedAt(2, 3000);
    const r = new Replay(save);
    r.seek(2000);
    const at2000 = r.game.hashState();
    r.step(1000);
    expect(r.tick).toBe(3000);
    expect(r.done).toBe(true);
    expect(r.game.hashState()).toBe(save.hash);
    r.seek(2000);
    expect(r.game.hashState()).toBe(at2000);
    expect(() => r.seek(3001)).toThrow(RangeError);
  }, 30_000);
});

describe('tampered saves', () => {
  const base = () => savedAt(1, 4000).save;

  it('rejects an edited order with a DesyncError', () => {
    const s = base();
    const e = s.orderLog.find((x) => x.order.type === 'place')!;
    if (e.order.type === 'place') e.order.tx += 1;
    expect(() => loadGame(s)).toThrow(DesyncError);
  }, 30_000);

  it('rejects a removed order with a DesyncError', () => {
    const s = base();
    s.orderLog.splice(3, 1);
    expect(() => loadGame(s)).toThrow(DesyncError);
  }, 30_000);

  it('rejects an edited final hash with a DesyncError', () => {
    const s = base();
    s.hash = s.hash === '00000000' ? '00000001' : '00000000';
    expect(() => loadGame(s)).toThrow(DesyncError);
    try {
      loadGame(s);
    } catch (e) {
      expect((e as DesyncError).tick).toBe(4000);
      expect((e as DesyncError).message).toMatch(/does not replay/);
    }
  }, 30_000);

  it('reports the first divergent sol when a per-sol hash is edited', () => {
    const s = base();
    s.savedHashes[1] = s.savedHashes[1] === '00000000' ? '00000001' : '00000000';
    expect(() => loadGame(s)).toThrow(/end of sol 2/);
  }, 30_000);

  it('rejects a different seed with a DesyncError', () => {
    const s = base();
    s.seed = 2;
    expect(() => loadGame(s)).toThrow(DesyncError);
  }, 30_000);
});

describe('malformed saves', () => {
  const good = () => JSON.parse(serializeSave(saveGame(new Game(1)))) as Record<string, unknown>;
  const text = (o: unknown) => JSON.stringify(o);

  it('rejects text that is not JSON', () => {
    expect(() => parseSave('{"format": "mars-colony-save",')).toThrow(SaveFormatError);
    expect(() => parseSave('')).toThrow(/not valid JSON/);
  });

  it('rejects JSON that is not a save', () => {
    expect(() => parseSave('[1,2,3]')).toThrow(/not a JSON object/);
    expect(() => parseSave(text({ ...good(), format: 'other-game-save' }))).toThrow(/Not a Mars Colony save/);
    expect(() => parseSave(text({ hello: 'world' }))).toThrow(SaveFormatError);
  });

  it('rejects a save from a newer version with a clear message', () => {
    expect(() => parseSave(text({ ...good(), version: SAVE_VERSION + 1 }))).toThrow(SaveVersionError);
    expect(() => parseSave(text({ ...good(), version: SAVE_VERSION + 1 }))).toThrow(/newer than this game supports/);
    expect(() => parseSave(text({ ...good(), version: 0 }))).toThrow(/invalid version/);
    expect(() => parseSave(text({ ...good(), version: '1' }))).toThrow(/invalid version/);
  });

  it('accepts any uint32 seed', () => {
    expect(parseSave(text({ ...good(), seed: 0 })).seed).toBe(0);
    expect(parseSave(text({ ...good(), seed: 4294967295 })).seed).toBe(4294967295);
  });

  it('rejects bad fields', () => {
    expect(() => parseSave(text({ ...good(), seed: 1.5 }))).toThrow(/seed/);
    expect(() => parseSave(text({ ...good(), seed: -1 }))).toThrow(/seed must be an integer from 0 to 4294967295/);
    expect(() => parseSave(text({ ...good(), seed: 4294967296 }))).toThrow(/seed/);
    expect(() => parseSave(text({ ...good(), seed: Number.MAX_SAFE_INTEGER }))).toThrow(/seed/);
    expect(() => parseSave(text({ ...good(), tick: -1 }))).toThrow(/tick/);
    expect(() => parseSave(text({ ...good(), hash: 'xyz' }))).toThrow(/hash/);
    expect(() => parseSave(text({ ...good(), savedHashes: ['abcdef01'] }))).toThrow(/savedHashes/);
    expect(() => parseSave(text({ ...good(), orderLog: {} }))).toThrow(/orderLog/);
    expect(() => parseSave(text({ ...good(), pendingOrders: [{ type: 'nuke' }] }))).toThrow(/pendingOrders\[0\]\.type/);
    expect(() => parseSave(text({ ...good(), pendingOrders: [{ type: 'place', kind: 'castle', tx: 1, ty: 1 }] }))).toThrow(/building kind/);
  });

  it('rejects an order log that is out of order or past the save tick', () => {
    const s = JSON.parse(serializeSave(savedAt(1, 700).save)) as SaveFile;
    const late = { ...s, orderLog: [...s.orderLog, { tick: 700, order: { type: 'toggle', id: 1 } }] };
    expect(() => parseSave(text(late))).toThrow(/not before the save tick/);
    const unsorted = { ...s, orderLog: [...s.orderLog].reverse() };
    expect(() => parseSave(text(unsorted))).toThrow(/earlier than the entry before it/);
  });

  it('drops unknown fields instead of carrying them along', () => {
    const s = parseSave(text({ ...good(), cheat: true }));
    expect(s).not.toHaveProperty('cheat');
    expect(s.format).toBe(SAVE_FORMAT);
  });
});

describe('stored v2 save (regression: old saves keep loading)', () => {
  // tests/fixtures/save-v2-seed1.json is a real save written by the v2 code
  // (seed 1, scripted player, tick 5500, one pending order). It must keep
  // loading and replaying to its recorded hash. If it fails:
  //   - a save-format change: add a migration in engine/persist.ts (MIGRATIONS),
  //     do NOT touch this file;
  //   - a rules or balance change that legitimately alters outcomes: every
  //     existing player save would fail the same way. That is a deliberate,
  //     breaking decision: bump GAME_VERSION in engine/game.ts, say so in the
  //     changelog, then regenerate the fixture with
  //       npx tsx tests/fixtures/make-save-v2-seed1.ts
  //     and commit it together with the change that caused it.
  const fixture = readFileSync(new URL('./fixtures/save-v2-seed1.json', import.meta.url), 'utf8');

  it('loads to its recorded hash and keeps its pending order', () => {
    const save = parseSave(fixture);
    expect(save.version).toBe(2);
    const g = loadGameFromText(fixture);
    expect(g.state.tick).toBe(save.tick);
    expect(g.hashState()).toBe(save.hash);
    expect(g.state.hashes).toEqual(save.savedHashes);
    expect(g.pendingOrders()).toEqual(save.pendingOrders);
    expect(g.ledger.audit()).toEqual([]);
  }, 30_000);
});

describe('v1 saves', () => {
  it('are migrated: they had no prologue', () => {
    const { prologue: _, ...rest } = saveGame(new Game(4));
    const save = parseSave(JSON.stringify({ ...rest, version: 1 }));
    expect(save.version).toBe(SAVE_VERSION);
    expect(save.prologue).toBe(false);
    expect(loadGame(save).state.act).toBe(1);
  });
});

describe('long saves', () => {
  it('loads a sol-10 save to the saved state', () => {
    const { save } = savedAt(1, 10 * TICKS_PER_SOL);
    expect(save.tick).toBe(10 * TICKS_PER_SOL);
    const g = loadGame(save);
    expect(g.hashState()).toBe(save.hash);
    expect(g.ledger.audit()).toEqual([]);
  }, 30_000);
});
