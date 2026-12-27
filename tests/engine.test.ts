import { describe, expect, it } from 'vitest';
import { playScripted } from '../cli/plan.ts';
import { guided, runStrategy } from '../cli/strategies.ts';
import { TICKS_PER_SOL } from '../engine/constants.ts';
import { Game } from '../engine/game.ts';
import { Ledger } from '../engine/ledger.ts';
import { Rng } from '../engine/rng.ts';

describe('ledger', () => {
  it('rejects a recipe that does not balance by mass', () => {
    const l = new Ledger();
    l.post('water', 'ground', 'a', 9);
    expect(() => l.convert('a', { water: 9 }, { o2: 9, h2: 1 })).toThrow(/does not balance/);
  });

  it('refuses to overdraw an account', () => {
    const l = new Ledger();
    expect(() => l.post('parts', 'a', 'b', 1)).toThrow(/overdraw/);
  });

  it('closes after electrolysis', () => {
    const l = new Ledger();
    l.post('water', 'ground', 'plant', 18);
    l.convert('plant', { water: 9 }, { o2: 8, h2: 1 });
    expect(l.audit()).toEqual([]);
    expect(l.get('plant', 'o2')).toBe(8);
  });
});

describe('rng', () => {
  it('is reproducible from its seed', () => {
    const a = new Rng(42);
    const b = new Rng(42);
    const xs = Array.from({ length: 5 }, () => a.next());
    expect(Array.from({ length: 5 }, () => b.next())).toEqual(xs);
  });
});

describe('simulation', () => {
  it('conserves energy and every material on every tick of a full match', () => {
    const g = new Game(1);
    // The scripted 'careful' player, audited after every single tick.
    runStrategy(g, guided, 11_000, (gg) => {
      const problems = gg.ledger.audit();
      if (problems.length) throw new Error(`tick ${gg.state.tick}: ${problems.join('; ')}`);
    });
    expect(g.state.tick).toBeGreaterThan(10 * TICKS_PER_SOL);
  });

  it('replays to identical per-sol hashes from the seed and the order log', () => {
    const g = new Game(7);
    playScripted(g, 8 * TICKS_PER_SOL);
    const again = Game.replay(7, g.orderLog, g.state.tick);
    expect(again.state.hashes).toEqual(g.state.hashes);
    expect(again.hashState()).toBe(g.hashState());
  });

  it('gives different matches for different seeds', () => {
    const a = new Game(1);
    const b = new Game(2);
    for (let i = 0; i < TICKS_PER_SOL; i++) { a.step(); b.step(); }
    expect(a.state.hashes[0]).not.toBe(b.state.hashes[0]);
  });

  it('a careful scripted player completes Act 1 (seed 1)', () => {
    const g = new Game(1);
    playScripted(g, 12_000);
    expect(g.state.crewLanded).toBe(true);
    expect(g.state.act).toBe(2);
    expect(g.state.outcome).toBeNull();
  });

  it('a careful scripted player can win the whole campaign (seed 5)', () => {
    const w = new Game(5);
    playScripted(w);
    expect(w.state.outcome).toBe('won');
    expect(w.state.ship2Landed).toBe(true);
  }, 60_000);

  it('is lost when nothing is built before the crew lands', () => {
    const g = new Game(3);
    while (!g.state.outcome && g.state.tick < 11 * TICKS_PER_SOL) g.step();
    expect(g.state.outcome).toBe('lost');
  });
});
