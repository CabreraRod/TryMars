// Seeded map: flat regolith with a few ice deposits around the landing site,
// and 2–3 alien burrows further out.

import { MAP_H, MAP_W, NEST_COUNT_MIN, NEST_ICE_DIST, NEST_MAX_DIST, NEST_MIN_DIST, NEST_SPACING } from './constants.ts';
import { Rng } from './rng.ts';

export interface World {
  /** 1 where the tile holds subsurface ice. */
  ice: Uint8Array;
  /** Ground shade 0–3, for drawing only. */
  shade: Uint8Array;
  iceTiles: { tx: number; ty: number }[];
  /** Ice deposits: centre tile and the tile indices (ty * MAP_W + tx) of each. */
  iceClusters: { tx: number; ty: number; tiles: number[] }[];
  /** Alien burrows (tile coordinates), in generation order. */
  nests: { tx: number; ty: number }[];
}

export const LANDER_TX = 23;
export const LANDER_TY = 23;
/** Centre of the 2x2 lander, in tiles (the corner shared by its four tiles). */
export const LANDER_CX = LANDER_TX + 1;
export const LANDER_CY = LANDER_TY + 1;

/** Squared distance, in tiles², from the lander's centre to the centre of tile (tx, ty), times 4 (exact integers). */
function landerD2x4(tx: number, ty: number): number {
  const dx = 2 * tx + 1 - 2 * LANDER_CX;
  const dy = 2 * ty + 1 - 2 * LANDER_CY;
  return dx * dx + dy * dy;
}

export function generateWorld(seed: number): World {
  const rng = new Rng(seed ^ 0x9e3779b9);
  const ice = new Uint8Array(MAP_W * MAP_H);
  const shade = new Uint8Array(MAP_W * MAP_H);
  for (let i = 0; i < shade.length; i++) shade[i] = rng.int(4);

  const cx = LANDER_CX;
  const cy = LANDER_CY;
  const iceClusters: World['iceClusters'] = [];
  let placed = 0;
  let guard = 0;
  while (placed < 3 && guard++ < 1000) {
    const dx = rng.int(31) - 15;
    const dy = rng.int(31) - 15;
    const d2 = dx * dx + dy * dy;
    if (d2 < 81 || d2 > 225) continue;
    const r = 2 + rng.int(2);
    const tiles: number[] = [];
    for (let y = -r; y <= r; y++) {
      for (let x = -r; x <= r; x++) {
        if (x * x + y * y > r * r + rng.int(3)) continue;
        const tx = cx + dx + x;
        const ty = cy + dy + y;
        if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) continue;
        ice[ty * MAP_W + tx] = 1;
        tiles.push(ty * MAP_W + tx);
      }
    }
    iceClusters.push({ tx: cx + dx, ty: cy + dy, tiles });
    placed++;
  }
  const iceTiles: { tx: number; ty: number }[] = [];
  for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) if (ice[ty * MAP_W + tx]) iceTiles.push({ tx, ty });
  const nests = placeNests(rng, ice, nearestCluster(iceClusters));
  return { ice, shade, iceTiles, iceClusters, nests };
}

/** Centre of the ice deposit nearest the lander (first on ties), or null. */
function nearestCluster(clusters: World['iceClusters']): { tx: number; ty: number } | null {
  let best: { tx: number; ty: number } | null = null;
  let bd = Infinity;
  for (const c of clusters) {
    const d = landerD2x4(c.tx, c.ty);
    if (d < bd) { bd = d; best = c; }
  }
  return best;
}

/**
 * Burrows: NEST_COUNT_MIN + (0 or 1), each NEST_MIN_DIST–NEST_MAX_DIST tiles
 * from the lander, at least NEST_SPACING apart, not on ice and one tile clear
 * of the map edge. The first is within NEST_ICE_DIST of the centre of the
 * ice deposit nearest the lander, so expanding toward water means
 * approaching the aliens. Random tries first; a
 * deterministic scan in tile order guarantees the count if the tries run out.
 */
function placeNests(rng: Rng, ice: Uint8Array, near: { tx: number; ty: number } | null): { tx: number; ty: number }[] {
  const want = NEST_COUNT_MIN + rng.int(2);
  const nests: { tx: number; ty: number }[] = [];
  const nearIce = (tx: number, ty: number) =>
    !near || (near.tx - tx) * (near.tx - tx) + (near.ty - ty) * (near.ty - ty) <= NEST_ICE_DIST * NEST_ICE_DIST;
  let requireIce = near !== null;
  const ok = (tx: number, ty: number) => {
    if (tx < 1 || ty < 1 || tx >= MAP_W - 1 || ty >= MAP_H - 1) return false;
    if (ice[ty * MAP_W + tx]) return false;
    const d = landerD2x4(tx, ty);
    if (d < 4 * NEST_MIN_DIST * NEST_MIN_DIST || d > 4 * NEST_MAX_DIST * NEST_MAX_DIST) return false;
    for (const n of nests) if ((n.tx - tx) * (n.tx - tx) + (n.ty - ty) * (n.ty - ty) < NEST_SPACING * NEST_SPACING) return false;
    if (nests.length === 0 && requireIce && !nearIce(tx, ty)) return false;
    return true;
  };
  let guard = 0;
  while (nests.length < want && guard++ < 2000) {
    const tx = LANDER_CX + rng.int(2 * NEST_MAX_DIST + 1) - NEST_MAX_DIST;
    const ty = LANDER_CY + rng.int(2 * NEST_MAX_DIST + 1) - NEST_MAX_DIST;
    if (ok(tx, ty)) nests.push({ tx, ty });
  }
  // Fallback scans: first keep the ice rule, then (no candidate near ice at all) drop it.
  for (let pass = 0; pass < 2 && nests.length < want; pass++) {
    if (pass === 1) requireIce = false;
    for (let i = 0; nests.length < want && i < MAP_W * MAP_H; i++) {
      const tx = i % MAP_W;
      const ty = Math.floor(i / MAP_W);
      if (ok(tx, ty)) nests.push({ tx, ty });
    }
  }
  return nests;
}
