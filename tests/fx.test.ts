import { describe, expect, it } from 'vitest';
import { MAP_H, MAP_W } from '../engine/constants.ts';
import { Game } from '../engine/game.ts';
import { Fx } from '../web/fx.ts';

/** Debris pieces currently on the ground: a destruction leaves some, a cancel none. */
const debris = (fx: Fx) => (fx as unknown as { debris: unknown[] }).debris.length;
const marks = (fx: Fx) => (fx as unknown as { cancelled: Map<number, number> }).cancelled.size;

/** A game with one fresh solar construction site; returns its id. */
function withSite(): { g: Game; fx: Fx; id: number } {
  const g = new Game(1);
  const fx = new Fx();
  let placed = false;
  for (let ty = 0; ty < MAP_H && !placed; ty++) {
    for (let tx = 0; tx < MAP_W && !placed; tx++) {
      if (g.canPlace('solar', tx, ty) === null) {
        g.order({ type: 'place', kind: 'solar', tx, ty });
        placed = true;
      }
    }
  }
  g.step();
  const site = g.state.buildings.find((b) => b.kind === 'solar' && !b.built)!;
  expect(site).toBeDefined();
  fx.update(g, 0);
  return { g, fx, id: site.id };
}

describe('Fx cancelled-site marks', () => {
  it('a cancelled site disappears without destruction effects', () => {
    const { g, fx, id } = withSite();
    fx.markCancelled(id);
    g.order({ type: 'cancel', id });
    g.step();
    fx.update(g, 16);
    expect(g.building(id)).toBeUndefined();
    expect(debris(fx)).toBe(0);
    expect(marks(fx)).toBe(0);
  });

  it('ignores marks for built buildings and unknown ids', () => {
    const { g, fx } = withSite();
    const lander = g.lander()!;
    fx.markCancelled(lander.id);
    fx.markCancelled(99_999);
    expect(marks(fx)).toBe(0);
  });

  it('drops the mark if the site is still there a tick later', () => {
    const { g, fx, id } = withSite();
    fx.markCancelled(id);
    fx.update(g, 16); // same tick: the order has not applied yet, keep the mark
    expect(marks(fx)).toBe(1);
    g.step(); // no cancel order was sent, so the site stays
    fx.update(g, 32);
    expect(g.building(id)).toBeDefined();
    expect(marks(fx)).toBe(0);
  });
});
