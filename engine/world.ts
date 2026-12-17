// Seeded map: flat regolith with a few ice deposits around the landing site,
// 2–3 alien burrows further out, and a mountain on one edge with mineral
// deposits at its foot. The map's centre is where the rover touches down (and
// the landing site of a match without the prologue).

import { MAP_H, MAP_W, NEST_COUNT_MIN, NEST_ICE_DIST, NEST_MAX_DIST, NEST_MIN_DIST, NEST_SPACING } from './constants.ts';
import { Rng } from './rng.ts';

/** Ground classes: what a ship can land on and what can be built on. */
export const FLAT = 0;
export const ROUGH = 1;
export const MOUNTAIN = 2;

export interface World {
  /** FLAT, ROUGH (craters and foothills: fine to build on, not to land a ship) or MOUNTAIN, per tile. */
  ground: Uint8Array;
  mountainTiles: { tx: number; ty: number }[];
  /** Map edge the mountain stands on. Never the south: the camera looks from there. */
  mountainSide: 'north' | 'east' | 'west';
  /** Shallow craters, centi-tiles. */
  craters: { x: number; y: number; r: number }[];
  /** 1 where a mineral deposit surfaces. */
  minerals: Uint8Array;
  mineralTiles: { tx: number; ty: number }[];
  /** Centre tile of each mineral deposit. */
  veins: { tx: number; ty: number }[];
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
  return { ice, shade, iceTiles, iceClusters, nests, ...placeRelief(new Rng(seed ^ 0x2f6e2b1), ice, nests) };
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

const SIDES: World['mountainSide'][] = ['north', 'east', 'west'];

/**
 * The mountain, the craters and the mineral deposits. It has its own random
 * stream, so ice and burrows do not depend on it, and it never covers either.
 */
function placeRelief(
  rng: Rng,
  ice: Uint8Array,
  nests: { tx: number; ty: number }[],
): Pick<World, 'ground' | 'mountainTiles' | 'mountainSide' | 'craters' | 'minerals' | 'mineralTiles' | 'veins'> {
  const ground = new Uint8Array(MAP_W * MAP_H);
  const nearNest = (tx: number, ty: number, d: number) => nests.some((n) => (n.tx - tx) * (n.tx - tx) + (n.ty - ty) * (n.ty - ty) <= d * d);

  // The mountain: a ridge along one edge, deepest in the middle. Of several
  // candidates, the one that overlaps ice and burrow territory least.
  let best: { side: World['mountainSide']; tiles: number[] } | null = null;
  let bestClash = Infinity;
  for (let k = 0; k < 16; k++) {
    const side = SIDES[rng.int(3)];
    const mid = 14 + rng.int(20);
    const half = 10 + rng.int(4);
    const depth = 9 + rng.int(3);
    const tiles: number[] = [];
    let wob = 0;
    let clash = 0;
    for (let a = Math.max(0, mid - half); a <= Math.min(MAP_W - 1, mid + half); a++) {
      wob = Math.max(-1, Math.min(1, wob + rng.int(3) - 1));
      const d = depth - Math.floor((depth * (a - mid) * (a - mid)) / (half * half)) + wob;
      for (let i = 0; i < d; i++) {
        const tx = side === 'north' ? a : side === 'west' ? i : MAP_W - 1 - i;
        const ty = side === 'north' ? i : a;
        tiles.push(ty * MAP_W + tx);
        if (ice[ty * MAP_W + tx] || nearNest(tx, ty, 6)) clash++;
      }
    }
    if (clash < bestClash) { bestClash = clash; best = { side, tiles }; }
  }
  const nearIce = (tx: number, ty: number) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = tx + dx;
      const y = ty + dy;
      if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H && ice[y * MAP_W + x]) return true;
    }
    return false;
  };
  for (const i of best!.tiles) {
    const tx = i % MAP_W;
    const ty = Math.floor(i / MAP_W);
    if (!nearIce(tx, ty) && !nearNest(tx, ty, 3)) ground[i] = MOUNTAIN;
  }
  const mountainTiles: World['mountainTiles'] = [];
  for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) if (ground[ty * MAP_W + tx] === MOUNTAIN) mountainTiles.push({ tx, ty });
  /** Tiles whose nearest mountain tile is at most `d` away in both axes. */
  const foot = (tx: number, ty: number, d: number) => {
    for (let y = Math.max(0, ty - d); y <= Math.min(MAP_H - 1, ty + d); y++)
      for (let x = Math.max(0, tx - d); x <= Math.min(MAP_W - 1, tx + d); x++) if (ground[y * MAP_W + x] === MOUNTAIN) return true;
    return false;
  };
  const foothills: number[] = [];
  for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) if (ground[ty * MAP_W + tx] === FLAT && foot(tx, ty, 1)) foothills.push(ty * MAP_W + tx);
  for (const i of foothills) ground[i] = ROUGH;

  // Craters, clear of the centre.
  const craters: World['craters'] = [];
  for (let guard = 0; guard < 200 && craters.length < 7; guard++) {
    const x = rng.int(MAP_W * 100);
    const y = rng.int(MAP_H * 100);
    const r = 180 + rng.int(220);
    const dx = x - LANDER_CX * 100;
    const dy = y - LANDER_CY * 100;
    if (dx * dx + dy * dy < (r + 500) * (r + 500)) continue;
    if (foot(Math.floor(x / 100), Math.floor(y / 100), 2)) continue;
    craters.push({ x, y, r });
    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const ex = tx * 100 + 50 - x;
        const ey = ty * 100 + 50 - y;
        if (ex * ex + ey * ey <= (r + 60) * (r + 60) && ground[ty * MAP_W + tx] === FLAT) ground[ty * MAP_W + tx] = ROUGH;
      }
    }
  }

  // Minerals: four veins along the mountain's foot, and one out on the plain.
  const minerals = new Uint8Array(MAP_W * MAP_H);
  const vein = (cx: number, cy: number) => {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        if (tx < 0 || ty < 0 || tx >= MAP_W || ty >= MAP_H) continue;
        const i = ty * MAP_W + tx;
        if (ground[i] === MOUNTAIN || ice[i] || (dx !== 0 && dy !== 0 && rng.int(2) === 0)) continue;
        minerals[i] = 1;
      }
    }
  };
  const veins: { tx: number; ty: number }[] = [];
  for (let guard = 0; guard < 300 && veins.length < 4 && foothills.length; guard++) {
    const i = foothills[rng.int(foothills.length)];
    const tx = i % MAP_W;
    const ty = Math.floor(i / MAP_W);
    if (nearNest(tx, ty, 5) || veins.some((v) => (v.tx - tx) * (v.tx - tx) + (v.ty - ty) * (v.ty - ty) < 25)) continue;
    veins.push({ tx, ty });
    vein(tx, ty);
  }
  for (let guard = 0; guard < 300; guard++) {
    const tx = LANDER_CX + rng.int(19) - 9;
    const ty = LANDER_CY + rng.int(19) - 9;
    const d = landerD2x4(tx, ty);
    if (d < 4 * 49 || d > 4 * 81 || ice[ty * MAP_W + tx] || ground[ty * MAP_W + tx] === MOUNTAIN) continue;
    vein(tx, ty);
    veins.push({ tx, ty });
    break;
  }
  const mineralTiles: World['mineralTiles'] = [];
  for (let ty = 0; ty < MAP_H; ty++) for (let tx = 0; tx < MAP_W; tx++) if (minerals[ty * MAP_W + tx]) mineralTiles.push({ tx, ty });
  return { ground, mountainTiles, mountainSide: best!.side, craters, minerals, mineralTiles, veins };
}
