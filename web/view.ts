// Camera and selection state shared by the 3D scene, the overlay and the HUD.
// No DOM and no Three.js here, so tests can import it.

import { MAP_H, MAP_W, type BuildingKind } from '../engine/constants.ts';
import type { Game } from '../engine/game.ts';

/** Map pixels per tile: the unit of the camera, the picking code and the effects. */
export const PX = 16;
export const MAP_PX = MAP_W * PX;
/** Closest zoom. */
export const MAX_ZOOM = 6;

export interface View {
  placing: BuildingKind | null;
  hover: { tx: number; ty: number } | null;
  /** A building, a robot or the rover ('v', id 0). */
  selected: { k: 'b' | 'r' | 'v'; id: number } | null;
  /** Prologue: picking where the ship lands. */
  siting?: boolean;
  /** Tile where a berm line being dragged starts. */
  lineFrom?: { tx: number; ty: number } | null;
  /**
   * Camera: zoom factor, and the top-left corner (map pixels) of the square of
   * ground it frames. The 3D camera looks at the centre of that square.
   */
  zoom: number;
  camX: number;
  camY: number;
  /** Rover view: the camera rides behind the rover instead of looking down on the map. */
  chase?: boolean;
  /** Heading of the rover view, radians: 0 looks south, a quarter turn east. */
  yaw: number;
  /** How far behind the rover the rover view is, tiles. */
  chaseDist: number;
  /** Seconds into the landing scene, or null when it is not playing. */
  intro?: number | null;
  /** Id of the current objective, for on-map guidance. */
  objective?: string | null;
}

export function clampCamera(v: View): void {
  v.zoom = Math.max(1, Math.min(MAX_ZOOM, v.zoom));
  const span = MAP_PX / v.zoom;
  v.camX = Math.max(0, Math.min(MAP_PX - span, v.camX));
  v.camY = Math.max(0, Math.min(MAP_PX - span, v.camY));
}

/** True while the camera is behind the rover. Choosing a spot on the map needs the view from above. */
export function chasing(v: View): boolean {
  return !!v.chase && !v.siting && !v.placing;
}

/** Shortest turn from one heading to another, radians. */
export function turnTo(from: number, to: number): number {
  const d = to - from;
  return Math.atan2(Math.sin(d), Math.cos(d));
}

/** Tile `dist` tiles from (x, y) (centi-tiles) along a heading, kept on the map. */
export function tileAhead(x: number, y: number, yaw: number, dist: number): { tx: number; ty: number } {
  const on = (v: number, max: number) => Math.max(0, Math.min(max - 1, Math.floor(v)));
  return { tx: on(x / 100 + Math.sin(yaw) * dist, MAP_W), ty: on(y / 100 + Math.cos(yaw) * dist, MAP_H) };
}

/** Threat-level colours; the level number is always shown next to them. */
export const LEVEL_COLORS = ['#9fd08c', '#f2c14e', '#ff8a3d', '#ff4d4d'];

/** Tiles per side of a survey sector. */
export const SECTOR_TILES = 8;

/** Name of the survey sector a tile is in: a column letter and a row number ("C4"). */
export function sectorName(tx: number, ty: number): string {
  return String.fromCharCode(65 + Math.floor(tx / SECTOR_TILES)) + (Math.floor(ty / SECTOR_TILES) + 1);
}

/** Longest berm line one drag lays. */
export const LINE_MAX = 16;

/** Tiles of a straight line from `a` toward `b`, both included, at most LINE_MAX of them. */
export function lineTiles(a: { tx: number; ty: number }, b: { tx: number; ty: number }): { tx: number; ty: number }[] {
  const n = Math.max(Math.abs(b.tx - a.tx), Math.abs(b.ty - a.ty));
  const out: { tx: number; ty: number }[] = [];
  for (let i = 0; i <= n && out.length < LINE_MAX; i++) {
    out.push({ tx: a.tx + Math.round(((b.tx - a.tx) * i) / (n || 1)), ty: a.ty + Math.round(((b.ty - a.ty) * i) / (n || 1)) });
  }
  return out;
}

let iceCache: { seed: number; found: number; tiles: { tx: number; ty: number }[] } | null = null;

/** Tiles of the known ice deposit closest to the lander (4-connected flood fill, at most 4 tiles from its nearest tile). */
export function nearestIceDeposit(g: Game): { tx: number; ty: number }[] {
  if (iceCache && iceCache.seed === g.state.seed && iceCache.found === g.state.iceFound.length) return iceCache.tiles;
  const l = g.lander();
  const cx = l ? l.tx + 1 : MAP_W / 2;
  const cy = l ? l.ty + 1 : MAP_H / 2;
  let start: { tx: number; ty: number } | null = null;
  let bd = Infinity;
  for (const t of g.world.iceTiles) {
    if (!g.isExplored(t.tx, t.ty)) continue; // only ice the colony knows about
    const d = (t.tx + 0.5 - cx) ** 2 + (t.ty + 0.5 - cy) ** 2;
    if (d < bd) { bd = d; start = t; }
  }
  const tiles: { tx: number; ty: number }[] = [];
  if (start) {
    const seen = new Set<number>([start.ty * MAP_W + start.tx]);
    const stack = [start];
    while (stack.length) {
      const t = stack.pop()!;
      tiles.push(t);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = t.tx + dx;
        const ny = t.ty + dy;
        const i = ny * MAP_W + nx;
        if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H || seen.has(i) || !g.world.ice[i] || !g.state.explored[i]) continue;
        // Deposits can touch; stay near the closest tile so the hint points at one spot.
        if ((nx - start.tx) ** 2 + (ny - start.ty) ** 2 > 16) continue;
        seen.add(i);
        stack.push({ tx: nx, ty: ny });
      }
    }
  }
  iceCache = { seed: g.state.seed, found: g.state.iceFound.length, tiles };
  return tiles;
}
