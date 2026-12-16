// Getting around the mountain. Everything that moves walks straight at its
// target while nothing steep is in the way; otherwise it follows a distance
// field to the target, cutting corners as soon as it can see past them.
//
// Pure and derived: a step depends only on the map, the walker's position and
// its target, so nothing here is game state (the fields are just cached).

import { MAP_H, MAP_W, TILE } from './constants.ts';
import { MOUNTAIN } from './world.ts';

/** Step costs between neighbouring tiles (10 straight, 14 diagonal); climbing is a last resort. */
const STRAIGHT = 10;
const DIAGONAL = 14;
const CLIMB = 500;
/** What going through a berm is worth: creatures walk about six tiles further rather than dig. */
const WALL = 60;
/** Line-of-sight samples are this far apart, centi-tiles. */
const SAMPLE = 20;
/** How many tiles of the route to look ahead for a shortcut. */
const LOOK_AHEAD = 12;

const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const tileOf = (x: number, y: number) => Math.floor(y / TILE) * MAP_W + Math.floor(x / TILE);

export class Paths {
  /** Cost to reach each target tile, by target tile. */
  private fields = new Map<number, Int32Array>();

  /** `walls` marks tiles with a berm, for those it stops (creatures; robots know the gaps). */
  constructor(private ground: Uint8Array, private walls: Uint8Array | null = null) {}

  private steep(tx: number, ty: number): boolean {
    return tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H && this.ground[ty * MAP_W + tx] === MOUNTAIN;
  }

  /** True when there is a berm on tile (tx, ty). */
  wall(tx: number, ty: number): boolean {
    return this.walls !== null && tx >= 0 && ty >= 0 && tx < MAP_W && ty < MAP_H && this.walls[ty * MAP_W + tx] === 1;
  }

  /** True when the straight line between two points (centi-tiles) crosses no mountain or berm. */
  clear(ax: number, ay: number, bx: number, by: number): boolean {
    const dx = bx - ax;
    const dy = by - ay;
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / SAMPLE));
    for (let i = 0; i <= n; i++) {
      const x = ax + Math.trunc((dx * i) / n);
      const y = ay + Math.trunc((dy * i) / n);
      const tx = Math.floor(x / TILE);
      const ty = Math.floor(y / TILE);
      if (this.steep(tx, ty) || this.wall(tx, ty)) return false;
    }
    return true;
  }

  /** Cost of stepping from tile (tx, ty) by (dx, dy). A diagonal past a steep corner counts as climbing. */
  private cost(tx: number, ty: number, dx: number, dy: number): number {
    const climb = this.steep(tx + dx, ty + dy) || (dx !== 0 && dy !== 0 && (this.steep(tx + dx, ty) || this.steep(tx, ty + dy)));
    const wall = this.wall(tx + dx, ty + dy) || (dx !== 0 && dy !== 0 && (this.wall(tx + dx, ty) || this.wall(tx, ty + dy)));
    return (dx !== 0 && dy !== 0 ? DIAGONAL : STRAIGHT) + (climb ? CLIMB : 0) + (wall ? WALL : 0);
  }

  private field(target: number): Int32Array {
    const hit = this.fields.get(target);
    if (hit) return hit;
    const f = new Int32Array(MAP_W * MAP_H).fill(1_000_000);
    const queued = new Uint8Array(MAP_W * MAP_H);
    f[target] = 0;
    const queue = [target];
    for (let head = 0; head < queue.length; head++) {
      const i = queue[head];
      queued[i] = 0;
      const tx = i % MAP_W;
      const ty = Math.floor(i / MAP_W);
      for (const [dx, dy] of STEPS) {
        const x = tx + dx;
        const y = ty + dy;
        if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
        const j = y * MAP_W + x;
        // The walker comes from j to i.
        const c = f[i] + this.cost(x, y, -dx, -dy);
        if (c >= f[j]) continue;
        f[j] = c;
        if (!queued[j]) { queued[j] = 1; queue.push(j); }
      }
    }
    this.fields.set(target, f);
    return f;
  }

  /**
   * Rounding can carry a step a hair over the edge of a slope at a corner. Returns `to`, or the
   * same step slid along the edge when it would go from open ground onto the mountain.
   */
  settle(from: { x: number; y: number }, to: { x: number; y: number }): { x: number; y: number } {
    const on = (x: number, y: number) => this.steep(Math.floor(x / TILE), Math.floor(y / TILE));
    if (!on(to.x, to.y) || on(from.x, from.y)) return to;
    if (!on(from.x, to.y)) return { x: from.x, y: to.y };
    if (!on(to.x, from.y)) return { x: to.x, y: from.y };
    return from;
  }

  /** The whole way from one point to another, as the corners a walker turns at (both ends included). */
  route(ax: number, ay: number, bx: number, by: number): { x: number; y: number }[] {
    const out = [{ x: ax, y: ay }];
    for (let k = 0; k < 60; k++) {
      const at = out[out.length - 1];
      if (at.x === bx && at.y === by) break;
      out.push(this.heading(at.x, at.y, bx, by));
    }
    return out;
  }

  /** Where to head now to get from (ax, ay) to (bx, by): the target itself, or a point on the way round. */
  heading(ax: number, ay: number, bx: number, by: number): { x: number; y: number } {
    const target = { x: bx, y: by };
    const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < MAP_W * TILE && y < MAP_H * TILE;
    if (!inside(ax, ay) || !inside(bx, by) || tileOf(ax, ay) === tileOf(bx, by) || this.clear(ax, ay, bx, by)) return target;
    const f = this.field(tileOf(bx, by));
    let at = tileOf(ax, ay);
    let best: { x: number; y: number } | null = null;
    for (let k = 0; k < LOOK_AHEAD && f[at] > 0; k++) {
      const tx = at % MAP_W;
      const ty = Math.floor(at / MAP_W);
      let next = at;
      let nc = 2_000_000;
      for (const [dx, dy] of STEPS) {
        const x = tx + dx;
        const y = ty + dy;
        if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) continue;
        const c = f[y * MAP_W + x] + this.cost(tx, ty, dx, dy);
        if (c < nc) { nc = c; next = y * MAP_W + x; }
      }
      at = next;
      const p = { x: (at % MAP_W) * TILE + TILE / 2, y: Math.floor(at / MAP_W) * TILE + TILE / 2 };
      // The next tile always; further ones only while they are in plain sight.
      if (best && !this.clear(ax, ay, p.x, p.y)) break;
      best = p;
    }
    return best ?? target;
  }
}
