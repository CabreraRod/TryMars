import { describe, expect, it } from 'vitest';
import { careful, runStrategy } from '../cli/strategies.ts';
import { MAP_H, MAP_W, TILE } from '../engine/constants.ts';
import { Game } from '../engine/game.ts';
import { Paths } from '../engine/path.ts';
import { MOUNTAIN } from '../engine/world.ts';

/** A map with a wall of mountain along x = 10, rows 5 to 20. */
function walled(): Uint8Array {
  const g = new Uint8Array(MAP_W * MAP_H);
  for (let y = 5; y <= 20; y++) g[y * MAP_W + 10] = MOUNTAIN;
  return g;
}
const onMountain = (g: Uint8Array, x: number, y: number) => g[Math.floor(y / TILE) * MAP_W + Math.floor(x / TILE)] === MOUNTAIN;

describe('Paths', () => {
  it('goes straight when nothing is in the way', () => {
    expect(new Paths(walled()).heading(550, 350, 1550, 350)).toEqual({ x: 1550, y: 350 });
  });

  it('walks round a wall without stepping on it', () => {
    const g = walled();
    const p = new Paths(g);
    const e = { x: 550, y: 1050 };
    let ticks = 0;
    while ((e.x !== 1550 || e.y !== 1050) && ticks++ < 400) {
      const h = p.heading(e.x, e.y, 1550, 1050);
      const dx = h.x - e.x;
      const dy = h.y - e.y;
      const d = Math.hypot(dx, dy);
      if (d <= 25) { e.x = h.x; e.y = h.y; } else { e.x += Math.trunc((dx * 25) / d); e.y += Math.trunc((dy * 25) / d); }
      expect(onMountain(g, e.x, e.y)).toBe(false);
    }
    expect(e).toEqual({ x: 1550, y: 1050 });
    expect(ticks).toBeLessThan(90); // the way round is about 17 tiles
  });

  it('gets out when it starts on the mountain', () => {
    const p = new Paths(walled());
    const h = p.heading(1050, 1250, 1550, 1250);
    expect(h).toEqual({ x: 1150, y: 1250 });
  });
});

describe('in a match', () => {
  it('robots, aliens and the rover stay off the mountain', () => {
    for (const seed of [1, 3, 6]) {
      const g = new Game(seed, { prologue: true });
      let steps = 0;
      let climbing = 0;
      runStrategy(g, careful, 12_000, (x) => {
        for (const e of [...x.state.robots, ...x.state.aliens, ...(x.state.rover ? [x.state.rover] : [])]) {
          steps++;
          if (onMountain(x.world.ground, e.x, e.y)) climbing++;
        }
      });
      expect(steps).toBeGreaterThan(10_000);
      expect(climbing, `seed ${seed}`).toBe(0);
    }
  }, 60_000);
});
