// Seeded map: flat regolith with a few ice deposits around the landing site.

import { MAP_H, MAP_W } from './constants.ts';
import { Rng } from './rng.ts';

export interface World {
  /** 1 where the tile holds subsurface ice. */
  ice: Uint8Array;
  /** Ground shade 0–3, for drawing only. */
  shade: Uint8Array;
  iceTiles: { tx: number; ty: number }[];
}

export const LANDER_TX = 23;
export const LANDER_TY = 23;

export function generateWorld(seed: number): World {
  const rng = new Rng(seed ^ 0x9e3779b9);
  const ice = new Uint8Array(MAP_W * MAP_H);
  const shade = new Uint8Array(MAP_W * MAP_H);
  for (let i = 0; i < shade.length; i++) shade[i] = rng.int(4);

  const cx = LANDER_TX + 1;
  const cy = LANDER_TY + 1;
  let placed = 0;
  let guard = 0;
  while (placed < 3 && guard++ < 1000) {
    const dx = rng.int(31) - 15;
    const dy = rng.int(31) - 15;
    const d2 = dx * dx + dy * dy;
    if (d2 < 81 || d2 > 225) continue;
    const r = 2 + rng.int(2);
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y > r * r + rng.int(3)) continue;
        const tx = cx + dx + x;
        const ty = cy + dy + y;
        if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) continue;
        ice[ty * MAP_W + tx] = 1;
      }
    }
    placed++;
  }
  const iceTiles: { tx: number; ty: number }[] = [];
  for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) if (ice[ty * MAP_W + tx]) iceTiles.push({ tx, ty });
  return { ice, shade, iceTiles };
}
