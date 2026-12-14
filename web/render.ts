// Draws the match on a 2D canvas. Reads the engine state; never changes it.

import { BUILDINGS, MAP_H, MAP_W, ROBOT_BATTERY, TILE, TURRET_RANGE, type BuildingKind } from '../engine/constants.ts';
import { buildingCenter, inDustStorm, sunFactor, type Alien, type Building, type Game, type Robot } from '../engine/game.ts';
import type { Fx } from './fx.ts';

export const PX = 16; // canvas pixels per tile

export interface View {
  placing: BuildingKind | null;
  hover: { tx: number; ty: number } | null;
  selected: { k: 'b' | 'r'; id: number } | null;
  /** Camera: zoom factor and top-left corner in map pixels. */
  zoom: number;
  camX: number;
  camY: number;
  /** Id of the current objective, for on-map guidance. */
  objective?: string | null;
}

export const MAP_PX = MAP_W * PX;

export function clampCamera(v: View): void {
  v.zoom = Math.max(1, Math.min(4, v.zoom));
  const span = MAP_PX / v.zoom;
  v.camX = Math.max(0, Math.min(MAP_PX - span, v.camX));
  v.camY = Math.max(0, Math.min(MAP_PX - span, v.camY));
}

const COLORS: Record<BuildingKind, string> = {
  lander: '#c9c2b8',
  solar: '#2f4f8f',
  battery: '#3f8f5f',
  pad: '#7a6a2f',
  waterplant: '#2f7f9f',
  printer: '#8f5f3f',
  electrolyzer: '#5f7fbf',
  habitat: '#e0d6c8',
  turret: '#9f3f4f',
  robotbay: '#6f4f8f',
};
const LABELS: Record<BuildingKind, string> = {
  lander: 'LANDER',
  solar: 'SP',
  battery: 'BT',
  pad: 'CH',
  waterplant: 'H₂O',
  printer: 'PR',
  electrolyzer: 'O₂',
  habitat: 'HAB',
  turret: 'LZ',
  robotbay: 'RB',
};
const ROBOT_COLORS = { builder: '#ffd23f', miner: '#ff8a3d', hauler: '#3dd6c6' };
/** Robot kinds also carry a letter, so they never rely on colour alone. */
const ROBOT_LETTER = { builder: 'B', miner: 'M', hauler: 'H' };

const GROUND = ['#9c4a2c', '#a4512f', '#954628', '#ab5934'];

let groundCache: HTMLCanvasElement | null = null;
let groundSeed = -1;

function ground(g: Game): HTMLCanvasElement {
  if (groundCache && groundSeed === g.state.seed) return groundCache;
  const c = document.createElement('canvas');
  c.width = MAP_W * PX;
  c.height = MAP_H * PX;
  const ctx = c.getContext('2d')!;
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      const i = ty * MAP_W + tx;
      ctx.fillStyle = g.world.ice[i] ? (g.world.shade[i] % 2 ? '#bcdbe6' : '#a9cfdd') : GROUND[g.world.shade[i]];
      ctx.fillRect(tx * PX, ty * PX, PX, PX);
    }
  }
  groundCache = c;
  groundSeed = g.state.seed;
  return c;
}

const px = (v: number) => (v * PX) / TILE;

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, frac: number, color: string) {
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(x, y, w, 3);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, 3);
}

/** Canvas pixels per map pixel for the current camera. */
export function camScale(canvasWidth: number, view: View): number {
  return (view.zoom * canvasWidth) / MAP_PX;
}

// ---------- buildings ----------

function footprint(b: Building) {
  const w = (b.kind === 'lander' ? 2 : 1) * PX;
  return { x: b.tx * PX, y: b.ty * PX, w };
}

/** Body of a building: drawn under the night overlay. */
function drawBuildingBody(ctx: CanvasRenderingContext2D, b: Building, flash: number) {
  const { x, y, w } = footprint(b);
  if (!b.built) {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x + 1, y + 1, w - 2, w - 2);
    ctx.setLineDash([3, 2]);
    ctx.strokeStyle = COLORS[b.kind];
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, w - 3);
    ctx.setLineDash([]);
  } else {
    ctx.fillStyle = b.enabled ? COLORS[b.kind] : '#555';
    ctx.fillRect(x + 1, y + 1, w - 2, w - 2);
    if (b.kind === 'solar') {
      ctx.strokeStyle = 'rgba(160,200,255,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 2); ctx.lineTo(x + 8, y + 14);
      ctx.moveTo(x + 2, y + 8); ctx.lineTo(x + 14, y + 8);
      ctx.stroke();
    }
  }
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${(flash * 0.7).toFixed(3)})`;
    ctx.fillRect(x + 1, y + 1, w - 2, w - 2);
  }
}

/** Labels, bars, power glyphs and selection: drawn over the night overlay. */
function drawBuildingHud(ctx: CanvasRenderingContext2D, g: Game, b: Building, selected: boolean) {
  const spec = BUILDINGS[b.kind];
  const { x, y, w } = footprint(b);
  if (!b.built) {
    const parts = b.partsDelivered / spec.parts;
    const work = b.progress / spec.buildTicks;
    bar(ctx, x + 1, y + w - 4, w - 2, parts < 1 ? parts : work, parts < 1 ? '#bbb' : '#ffd23f');
  } else {
    if (b.kind !== 'solar') {
      ctx.fillStyle = b.kind === 'habitat' || b.kind === 'lander' ? '#2a2220' : 'rgba(255,255,255,0.95)';
      ctx.font = b.kind === 'lander' ? 'bold 7px system-ui' : 'bold 6px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(LABELS[b.kind], x + w / 2, y + w / 2 + 0.5);
    }
    if (spec.power > 0) {
      const gx = x + w - 3.5;
      const gy = y + 3.5;
      const idleFactory = spec.recipe && !b.powered && b.work === 0;
      if (!b.enabled) offGlyph(ctx, gx, gy);
      else if (b.powered) boltGlyph(ctx, gx, gy, false);
      else if (!idleFactory && b.kind !== 'robotbay') boltGlyph(ctx, gx, gy, true);
    }
    if (b.kind === 'battery' || b.kind === 'lander') bar(ctx, x + 1, y + w - 4, w - 2, g.stock(b, 'J') / spec.storage!, '#6fd08c');
    if (spec.recipe && b.work > 0) bar(ctx, x + 1, y + w - 4, w - 2, b.work / spec.recipe.ticks, '#ffd23f');
  }
  if (b.hp < (b.built ? spec.hp : Math.floor(spec.hp / 4))) bar(ctx, x + 1, y - 1, w - 2, b.hp / spec.hp, '#ff6b6b');
  if (selected) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x - 1, y - 1, w + 2, w + 2);
  }
}

function boltPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, s: number) {
  const pts = [[0.2, -0.5], [-0.3, 0.08], [0, 0.08], [-0.2, 0.5], [0.3, -0.08], [0, -0.08]];
  ctx.beginPath();
  pts.forEach(([px_, py], i) => (i ? ctx.lineTo(cx + px_ * s, cy + py * s) : ctx.moveTo(cx + px_ * s, cy + py * s)));
  ctx.closePath();
}

/** Lightning bolt; with `cut`, a slash across it means "no power". Shape, not colour, carries the state. */
function boltGlyph(ctx: CanvasRenderingContext2D, cx: number, cy: number, cut: boolean) {
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
  boltPath(ctx, cx, cy, 5);
  ctx.fillStyle = cut ? '#ffe9a8' : '#ffd23f';
  ctx.fill();
  if (cut) {
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx - 2.4, cy - 2.4); ctx.lineTo(cx + 2.4, cy + 2.4);
    ctx.stroke();
    ctx.strokeStyle = '#ff4d4d';
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.lineCap = 'butt';
  }
}

/** Power-button symbol: the building was switched off. */
function offGlyph(ctx: CanvasRenderingContext2D, cx: number, cy: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ddd';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(cx, cy + 0.3, 1.8, -Math.PI / 2 + 0.7, -Math.PI / 2 - 0.7 + Math.PI * 2);
  ctx.moveTo(cx, cy - 2.2); ctx.lineTo(cx, cy);
  ctx.stroke();
}

// ---------- guidance ----------

let iceCache: { seed: number; tiles: { tx: number; ty: number }[] } | null = null;

/** Tiles of the ice deposit closest to the lander (4-connected flood fill, at most 4 tiles from its nearest tile). */
export function nearestIceDeposit(g: Game): { tx: number; ty: number }[] {
  if (iceCache && iceCache.seed === g.state.seed) return iceCache.tiles;
  const l = g.lander();
  const cx = l ? l.tx + 1 : MAP_W / 2;
  const cy = l ? l.ty + 1 : MAP_H / 2;
  let start: { tx: number; ty: number } | null = null;
  let bd = Infinity;
  for (const t of g.world.iceTiles) {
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
        if (nx < 0 || ny < 0 || nx >= MAP_W || ny >= MAP_H || seen.has(i) || !g.world.ice[i]) continue;
        // Deposits can touch; stay near the closest tile so the hint points at one spot.
        if ((nx - start.tx) ** 2 + (ny - start.ty) ** 2 > 16) continue;
        seen.add(i);
        stack.push({ tx: nx, ty: ny });
      }
    }
  }
  iceCache = { seed: g.state.seed, tiles };
  return tiles;
}

function drawGuidance(ctx: CanvasRenderingContext2D, g: Game, view: View, now: number) {
  const pulse = 0.5 + 0.5 * Math.sin(now / 450);
  if (view.objective === 'water') {
    ctx.fillStyle = `rgba(220,245,255,${(0.08 + pulse * 0.17).toFixed(3)})`;
    for (const t of nearestIceDeposit(g)) ctx.fillRect(t.tx * PX, t.ty * PX, PX, PX);
  } else if (view.objective === 'turret') {
    const l = g.lander();
    if (!l) return;
    const c = buildingCenter(l);
    ctx.strokeStyle = `rgba(255,200,120,${(0.25 + pulse * 0.2).toFixed(3)})`;
    ctx.setLineDash([2, 5]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(px(c.x), px(c.y), px(TURRET_RANGE), 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '5px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(255,220,170,0.8)';
    ctx.fillText('a turret inside this circle covers the lander', px(c.x), px(c.y) - px(TURRET_RANGE) - 2);
  }
}

// ---------- robots and aliens ----------

function drawRobotBody(ctx: CanvasRenderingContext2D, r: Robot, flash: number) {
  const x = px(r.x);
  const y = px(r.y);
  // Robots are round (aliens are spiky diamonds).
  ctx.fillStyle = r.dead ? '#666' : ROBOT_COLORS[r.kind];
  ctx.beginPath();
  ctx.arc(x, y, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.7)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (r.armed) {
    // Armed: a double ring, so it reads without the red.
    ctx.strokeStyle = '#ff3b3b';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, y, 5.8, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${(flash * 0.8).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRobotHud(ctx: CanvasRenderingContext2D, g: Game, r: Robot, selected: boolean) {
  const x = px(r.x);
  const y = px(r.y);
  ctx.font = 'bold 5px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1a120e';
  ctx.fillText(ROBOT_LETTER[r.kind], x, y + 0.3);
  if (g.carrying(r)) {
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 0.6;
    ctx.fillRect(x + 2.5, y - 5.5, 3, 3);
    ctx.strokeRect(x + 2.5, y - 5.5, 3, 3);
  }
  if (r.dead) {
    ctx.fillStyle = '#ff3b3b';
    ctx.font = 'bold 9px system-ui';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('!', x, y - 7);
  }
  const pct = g.battery(r) / ROBOT_BATTERY;
  bar(ctx, x - 5, y + 6, 10, pct, pct < 0.25 ? '#ff6b6b' : pct < 0.5 ? '#f2c14e' : '#6fd08c');
  if (selected) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 7.5, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawAlien(ctx: CanvasRenderingContext2D, a: Alien, flash: number) {
  const x = px(a.x);
  const y = px(a.y);
  const r = a.arrival ? 6 : 5;
  // Spiky diamond: eight points, so it never looks like a round robot.
  ctx.fillStyle = flash > 0 ? `rgb(${Math.round(90 + flash * 165)},${Math.round(30 + flash * 200)},${Math.round(120 + flash * 135)})` : a.arrival ? '#5a1a6e' : '#3d1450';
  ctx.strokeStyle = '#d06bff';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.55;
    const vx = x + Math.cos(ang) * rr;
    const vy = y + Math.sin(ang) * rr;
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

// ---------- frame ----------

export function render(ctx: CanvasRenderingContext2D, g: Game, view: View, fx: Fx, now: number): void {
  const s = g.state;
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  const z = camScale(W, view);
  ctx.setTransform(z, 0, 0, z, -view.camX * z, -view.camY * z);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(ground(g), 0, 0);
  fx.drawGround(ctx, s.tick);

  for (const b of s.buildings) drawBuildingBody(ctx, b, fx.flash('b' + b.id, now));

  // Turret and robot beams.
  for (const b of s.buildings) {
    if (!b.firing || !b.powered) continue;
    const a = s.aliens.find((x) => x.id === b.firing);
    if (!a) continue;
    const c = buildingCenter(b);
    ctx.strokeStyle = 'rgba(255,80,220,0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px(c.x), px(c.y));
    ctx.lineTo(px(a.x), px(a.y));
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,200,255,0.9)';
    ctx.beginPath();
    ctx.arc(px(a.x), px(a.y), 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const r of s.robots) {
    if (!r.firing) continue;
    const a = s.aliens.find((x) => x.id === r.firing);
    if (!a) continue;
    ctx.strokeStyle = 'rgba(120,255,255,0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px(r.x), px(r.y));
    ctx.lineTo(px(a.x), px(a.y));
    ctx.stroke();
  }

  for (const r of s.robots) drawRobotBody(ctx, r, fx.flash('r' + r.id, now));
  for (const a of s.aliens) drawAlien(ctx, a, fx.flash('a' + a.id, now));

  // Night and dust. Darkness fades in only near dusk and night, so mornings stay readable.
  const dark = Math.max(0, (350 - sunFactor(s.tick)) / 350);
  if (dark > 0) {
    ctx.fillStyle = `rgba(8,10,30,${(dark * 0.4).toFixed(3)})`;
    ctx.fillRect(0, 0, MAP_W * PX, MAP_H * PX);
  }
  if (inDustStorm(s.tick)) {
    ctx.fillStyle = 'rgba(190,110,50,0.28)';
    ctx.fillRect(0, 0, MAP_W * PX, MAP_H * PX);
  }

  // Everything below sits above the overlays so it stays readable at night and in dust.
  for (const b of s.buildings) drawBuildingHud(ctx, g, b, view.selected?.k === 'b' && view.selected.id === b.id);
  for (const r of s.robots) drawRobotHud(ctx, g, r, view.selected?.k === 'r' && view.selected.id === r.id);
  for (const a of s.aliens) {
    const r = a.arrival ? 6 : 5;
    if (a.hp < a.maxHp) bar(ctx, px(a.x) - 5, px(a.y) - r - 4, 10, a.hp / a.maxHp, '#d06bff');
  }

  drawGuidance(ctx, g, view, now);

  // Turret range for the selected turret or a turret being placed.
  const sel = view.selected?.k === 'b' ? g.building(view.selected.id) : undefined;
  if (sel?.kind === 'turret') {
    const c = buildingCenter(sel);
    ring(ctx, px(c.x), px(c.y), px(TURRET_RANGE));
  }

  // Placement ghost.
  if (view.placing && view.hover) {
    const { tx, ty } = view.hover;
    const ok = g.canPlace(view.placing, tx, ty) === null;
    ctx.fillStyle = ok ? 'rgba(111,208,140,0.45)' : 'rgba(255,90,90,0.45)';
    ctx.fillRect(tx * PX, ty * PX, PX, PX);
    if (!ok) {
      // A cross as well as the red tint.
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tx * PX + 4, ty * PX + 4); ctx.lineTo(tx * PX + PX - 4, ty * PX + PX - 4);
      ctx.moveTo(tx * PX + PX - 4, ty * PX + 4); ctx.lineTo(tx * PX + 4, ty * PX + PX - 4);
      ctx.stroke();
    }
    if (view.placing === 'turret') ring(ctx, tx * PX + PX / 2, ty * PX + PX / 2, px(TURRET_RANGE));
  }

  fx.drawTop(ctx, now);

  // Screen space: arrows at the edge for aliens outside the view.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  drawOffscreenArrows(ctx, g, view, z, W, H);
}

/** One arrow per 22.5° sector, with a count when several aliens share it. */
function drawOffscreenArrows(ctx: CanvasRenderingContext2D, g: Game, view: View, z: number, W: number, H: number) {
  const SECTORS = 16;
  const groups = new Map<number, { n: number; dx: number; dy: number }>();
  for (const a of g.state.aliens) {
    const sx = (px(a.x) - view.camX) * z;
    const sy = (px(a.y) - view.camY) * z;
    if (sx >= 0 && sx <= W && sy >= 0 && sy <= H) continue;
    const dx = sx - W / 2;
    const dy = sy - H / 2;
    const sec = Math.round((Math.atan2(dy, dx) / (Math.PI * 2)) * SECTORS + SECTORS) % SECTORS;
    const gr = groups.get(sec) ?? { n: 0, dx: 0, dy: 0 };
    gr.n++;
    gr.dx += dx;
    gr.dy += dy;
    groups.set(sec, gr);
  }
  const margin = 26;
  for (const gr of groups.values()) {
    const dx = gr.dx / gr.n;
    const dy = gr.dy / gr.n;
    const t = Math.min((W / 2 - margin) / Math.max(1e-6, Math.abs(dx)), (H / 2 - margin) / Math.max(1e-6, Math.abs(dy)));
    const ax = W / 2 + dx * t;
    const ay = H / 2 + dy * t;
    const ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(-8, -11);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-8, 11);
    ctx.closePath();
    ctx.fillStyle = 'rgba(208,107,255,0.92)';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    if (gr.n > 1) {
      const lx = ax - Math.cos(ang) * 22;
      const ly = ay - Math.sin(ang) * 22;
      ctx.font = 'bold 16px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#000';
      ctx.strokeText(String(gr.n), lx, ly);
      ctx.fillStyle = '#fff';
      ctx.fillText(String(gr.n), lx, ly);
    }
  }
}

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.strokeStyle = 'rgba(255,120,220,0.6)';
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}
