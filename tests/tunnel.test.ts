import { describe, expect, it } from 'vitest';
import { careful, runStrategy } from '../cli/strategies.ts';
import { BUILDINGS, CREW2_TICK, FILL_STONE_KG, HOSTILITY_MAX, TILE, TUNNEL_DIG, TUNNEL_EVERY, TUNNEL_FIRST, TUNNEL_JITTER, TUNNEL_MAX, TUNNEL_MAX_DIST, TUNNEL_MIN_DIST, TUNNEL_SETTLE } from '../engine/constants.ts';
import { Game, bAcc, rAcc, type Mouth } from '../engine/game.ts';
import { deriveAlerts } from '../web/alertRules.ts';

/** Act 2 under angry burrows, with robots that only repair (filling is part of it) and nobody to lose. */
function war(): Game {
  const g = new Game(1);
  g.state.act = 2;
  g.state.explored.fill(1);
  for (const c of ['scout', 'mine', 'build', 'haul'] as const) g.order({ type: 'priority', category: c, value: 0 });
  for (const n of g.state.nests) { n.discovered = true; n.hostility = HOSTILITY_MAX; n.nextRaid = 1e9; }
  g.step();
  return g;
}
/** One tick with the colony kept alive and the burrows kept angry, so only the tunnels are under test. */
function tick(g: Game, raids = false): void {
  for (const b of g.state.buildings) b.hp = BUILDINGS[b.kind].hp;
  for (const r of g.state.robots) { r.hp = 80; if (g.batteryPct(r) < 60) g.ledger.post('J', 'earth', rAcc(r), 10_000_000); }
  for (const n of g.state.nests) { n.hostility = HOSTILITY_MAX; if (!raids) n.nextRaid = 1e9; }
  g.step();
}
function firstMouth(g: Game): Mouth {
  for (let i = 0; i < TUNNEL_FIRST + TUNNEL_JITTER + 10 && !g.state.mouths.length; i++) tick(g);
  expect(g.state.mouths.length).toBeGreaterThan(0);
  return g.state.mouths[0];
}
const until = (g: Game, t: number) => { while (g.state.tick < t) tick(g); };

describe('alien tunnels', () => {
  it('are never dug in Act 1, nor by calm burrows', () => {
    const g = new Game(3);
    runStrategy(g, careful, 10_000, (x) => expect(x.state.mouths).toEqual([]));
    const calm = war();
    for (let i = 0; i < TUNNEL_FIRST + TUNNEL_JITTER + TUNNEL_EVERY; i++) {
      for (const n of calm.state.nests) { n.hostility = 0; n.nextRaid = 1e9; n.nextObserver = 1e9; }
      calm.state.hostilityFloor = 0;
      calm.state.act2Tick = 0;
      calm.step();
      if (calm.state.outcome) break;
    }
    expect(calm.state.stats.tunnelsOpened).toBe(0);
  }, 30_000);

  it('give themselves away with tremors, then open with a party coming out', () => {
    const g = war();
    const m = firstMouth(g);
    expect(g.mouthOpen(m)).toBe(false);
    expect(deriveAlerts(g).map((a) => a.kind)).toContain('tremors');
    const d = Math.floor(Math.hypot(m.tx - g.cx, m.ty - g.cy));
    expect(d).toBeGreaterThanOrEqual(TUNNEL_MIN_DIST);
    expect(d).toBeLessThanOrEqual(TUNNEL_MAX_DIST);
    expect(g.canPlace('solar', m.tx, m.ty)).toMatch(/tunnel/);
    until(g, m.opens);
    g.state.aliens = [];
    tick(g);
    expect(m.opens).toBe(g.state.tick - 1);
    const out = g.state.aliens.filter((a) => a.role === 'raid');
    expect(out.length).toBeGreaterThanOrEqual(2);
    for (const a of out) expect(Math.hypot(a.x - m.tx * TILE - 50, a.y - m.ty * TILE - 50)).toBeLessThan(250);
    expect(deriveAlerts(g).map((a) => a.kind)).toContain('tunnel');
  });

  it('come up where no turret reaches, when there is such a place', () => {
    const g = war();
    const n = g.state.nests[0];
    const d = Math.hypot(n.tx - g.cx, n.ty - g.cy);
    const tx = Math.round(g.cx + ((n.tx - g.cx) * 8) / d);
    const ty = Math.round(g.cy + ((n.ty - g.cy) * 8) / d);
    g.order({ type: 'place', kind: 'turret', tx, ty });
    tick(g);
    g.occupied(tx, ty)!.built = true;
    const m = firstMouth(g);
    expect(Math.hypot(m.tx - tx, m.ty - ty)).toBeGreaterThan(7);
  });

  it('serve the raids of their burrow while open', () => {
    const g = war();
    const m = firstMouth(g);
    g.order({ type: 'priority', category: 'repair', value: 0 });
    until(g, m.opens + 5);
    g.state.aliens = [];
    const n = g.nest(m.nest)!;
    n.nextRaid = g.state.tick;
    tick(g, true);
    const raid = g.state.aliens.filter((a) => a.nest === n.id && a.role === 'raid');
    expect(raid.length).toBeGreaterThan(2);
    for (const a of raid) expect(Math.hypot(a.x - m.tx * TILE - 50, a.y - m.ty * TILE - 50)).toBeLessThan(250);
  });

  it('are filled with stone by robots, once the ground settles and the creatures are gone', () => {
    const g = war();
    g.ledger.post('regolith', 'ground', bAcc(g.lander()!), 200);
    const m = firstMouth(g);
    while (g.state.tick < m.opens + TUNNEL_SETTLE) { tick(g); g.state.aliens = []; }
    expect(m.filled).toBe(0); // unarmed robots kept off
    for (let i = 0; i < 1200 && g.state.mouths.includes(m); i++) { tick(g); g.state.aliens = []; }
    expect(g.state.mouths).not.toContain(m);
    expect(g.state.stats.tunnelsFilled).toBe(1);
    expect(g.stock(g.lander()!, 'regolith')).toBeLessThanOrEqual(200 - FILL_STONE_KG);
    expect(g.state.objectivesDone).toContain('tunnel');
    expect(g.ledger.audit()).toEqual([]);
  });

  it('armed robots do not wait', () => {
    const g = war();
    g.ledger.post('regolith', 'ground', bAcc(g.lander()!), 200);
    const m = firstMouth(g);
    until(g, m.opens);
    for (const r of g.state.robots) r.armed = true;
    for (let i = 0; i < TUNNEL_SETTLE && g.state.mouths.includes(m); i++) { tick(g); g.state.aliens = []; }
    expect(g.state.mouths).not.toContain(m);
  });

  it('stay few, stop before the second landing, and fall in with their burrow', () => {
    const g = war();
    g.order({ type: 'priority', category: 'repair', value: 0 });
    for (let i = 0; i < 9000; i++) { tick(g); expect(g.state.mouths.length).toBeLessThanOrEqual(TUNNEL_MAX); }
    expect(g.state.mouths.length).toBe(TUNNEL_MAX);
    for (const n of g.state.nests) n.hp = 0;
    tick(g);
    expect(g.state.mouths).toEqual([]);
    expect(TUNNEL_DIG).toBeLessThan(CREW2_TICK);
  }, 30_000);

  it('a whole campaign with tunnels replays exactly, with the ledger closed', () => {
    const g = new Game(5);
    runStrategy(g, careful, 19_500, (x) => { if (x.state.tick % 250 === 0) expect(x.ledger.audit()).toEqual([]); });
    expect(g.state.stats.tunnelsOpened).toBeGreaterThan(0);
    expect(Game.replay(5, g.orderLog, g.state.tick).hashState()).toBe(g.hashState());
  }, 60_000);
});
