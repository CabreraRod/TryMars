// Draws the match on a 2D canvas. Reads the engine state; never changes it.

import { ALIEN_KIND_SPECS, BUILDINGS, CO2_CAPTURE_TICKS, DEPOT_CAPACITY_KG, LAB_TICKS, MAP_H, MAP_SURVEY_RADIUS, MAP_W, NEST_HP, NEST_TERRITORY, ROBOT_BATTERY, TILE, TURRET_RANGE, type BuildingKind } from '../engine/constants.ts';
import { buildingCenter, inDustStorm, levelOf, nestCenter, sunFactor, type Alien, type Building, type Drop, type Game, type Nest, type Robot } from '../engine/game.ts';
import { LANDER_CX, LANDER_CY } from '../engine/world.ts';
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
  lab: '#4f8f8a',
  co2capture: '#7d7f86',
  greenhouse: '#3f9f3f',
  sabatier: '#b07a2a',
  fueldepot: '#d8d8e0',
  armory: '#5a5a3a',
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
  lab: 'LAB',
  co2capture: 'CO₂',
  greenhouse: 'GH',
  sabatier: 'CH₄',
  fueldepot: 'FUEL',
  armory: 'ARM',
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
    } else drawAct2Glyph(ctx, b.kind, x, y);
  }
  if (flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${(flash * 0.7).toFixed(3)})`;
    ctx.fillRect(x + 1, y + 1, w - 2, w - 2);
  }
}

/**
 * Act 2 buildings get a shape as well as a colour and a label, so they read
 * apart at a glance: greenhouse a glazed dome, CO2 capture a fan, Sabatier
 * reactor a vessel, fuel depot two round tanks, armory crossed barrels.
 */
function drawAct2Glyph(ctx: CanvasRenderingContext2D, kind: BuildingKind, x: number, y: number) {
  ctx.lineWidth = 1;
  if (kind === 'greenhouse') {
    ctx.strokeStyle = 'rgba(210,255,200,0.7)';
    ctx.beginPath();
    ctx.arc(x + 8, y + 13, 6, Math.PI, 0);
    ctx.moveTo(x + 5, y + 13); ctx.lineTo(x + 5, y + 8.5);
    ctx.moveTo(x + 8, y + 13); ctx.lineTo(x + 8, y + 7);
    ctx.moveTo(x + 11, y + 13); ctx.lineTo(x + 11, y + 8.5);
    ctx.stroke();
  } else if (kind === 'co2capture') {
    ctx.strokeStyle = 'rgba(230,230,240,0.6)';
    ctx.beginPath();
    ctx.arc(x + 8, y + 8, 5.5, 0, Math.PI * 2);
    ctx.moveTo(x + 4, y + 4); ctx.lineTo(x + 12, y + 12);
    ctx.moveTo(x + 12, y + 4); ctx.lineTo(x + 4, y + 12);
    ctx.stroke();
  } else if (kind === 'sabatier') {
    ctx.strokeStyle = 'rgba(255,220,160,0.7)';
    ctx.strokeRect(x + 5, y + 3, 6, 10);
    ctx.beginPath();
    ctx.moveTo(x + 3, y + 13.5); ctx.lineTo(x + 13, y + 13.5);
    ctx.stroke();
  } else if (kind === 'fueldepot') {
    ctx.fillStyle = 'rgba(90,110,150,0.55)';
    ctx.beginPath();
    ctx.arc(x + 5, y + 8, 3.5, 0, Math.PI * 2);
    ctx.arc(x + 11, y + 8, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'armory') {
    ctx.strokeStyle = 'rgba(255,240,180,0.6)';
    ctx.beginPath();
    ctx.moveTo(x + 3, y + 3); ctx.lineTo(x + 13, y + 13);
    ctx.moveTo(x + 13, y + 3); ctx.lineTo(x + 3, y + 13);
    ctx.stroke();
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
      ctx.fillStyle = b.kind === 'habitat' || b.kind === 'lander' || b.kind === 'fueldepot' ? '#2a2220' : 'rgba(255,255,255,0.95)';
      ctx.font = b.kind === 'lander' ? 'bold 7px system-ui' : 'bold 6px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(LABELS[b.kind], x + w / 2, y + w / 2 + 0.5);
    }
    if (spec.power > 0) {
      const gx = x + w - 3.5;
      const gy = y + 3.5;
      const idleFactory = (spec.recipe || b.kind === 'lab') && !b.powered && b.work === 0;
      if (!b.enabled) offGlyph(ctx, gx, gy);
      else if (b.powered) boltGlyph(ctx, gx, gy, false);
      else if (!idleFactory && b.kind !== 'robotbay') boltGlyph(ctx, gx, gy, true);
    }
    if (b.kind === 'battery' || b.kind === 'lander') bar(ctx, x + 1, y + w - 4, w - 2, g.stock(b, 'J') / spec.storage!, '#6fd08c');
    if (spec.recipe && b.work > 0) bar(ctx, x + 1, y + w - 4, w - 2, b.work / spec.recipe.ticks, '#ffd23f');
    if (b.kind === 'lab' && b.work > 0) bar(ctx, x + 1, y + w - 4, w - 2, b.work / LAB_TICKS, '#9be8d8');
    if (b.kind === 'co2capture' && b.work > 0) bar(ctx, x + 1, y + w - 4, w - 2, b.work / CO2_CAPTURE_TICKS, '#ffd23f');
    if (b.kind === 'fueldepot') bar(ctx, x + 1, y + w - 4, w - 2, 1 - g.depotRoom(b) / DEPOT_CAPACITY_KG, '#9fb8ff');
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

let iceCache: { seed: number; found: number; tiles: { tx: number; ty: number }[] } | null = null;

/** Tiles of the ice deposit closest to the lander (4-connected flood fill, at most 4 tiles from its nearest tile). */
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

function drawGuidance(ctx: CanvasRenderingContext2D, g: Game, view: View, now: number) {
  const pulse = 0.5 + 0.5 * Math.sin(now / 450);
  if (view.objective === 'water') {
    ctx.fillStyle = `rgba(220,245,255,${(0.08 + pulse * 0.17).toFixed(3)})`;
    for (const t of nearestIceDeposit(g)) ctx.fillRect(t.tx * PX, t.ty * PX, PX, PX);
  } else if (view.objective === 'map' || view.objective === 'ice' || view.objective === 'nest') {
    // The survey circle of Operation 01.
    ctx.strokeStyle = `rgba(200,230,255,${(0.2 + pulse * 0.2).toFixed(3)})`;
    ctx.setLineDash([3, 5]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(LANDER_CX * PX, LANDER_CY * PX, MAP_SURVEY_RADIUS * PX, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (view.objective === 'turret') {
    const l = g.lander();
    if (!l) return;
    const c = buildingCenter(l);
    const n = g.nearestKnownNest();
    if (n) {
      // Point from the lander toward the burrow the turret should face.
      const nc = nestCenter(n);
      ctx.strokeStyle = `rgba(255,200,120,${(0.35 + pulse * 0.3).toFixed(3)})`;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(px(c.x), px(c.y));
      ctx.lineTo(px(nc.x), px(nc.y));
      ctx.stroke();
      ctx.setLineDash([]);
    }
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

/** Watchers: a hollow eye. They never attack, so they must not look like raiders. */
function drawObserver(ctx: CanvasRenderingContext2D, a: Alien) {
  const x = px(a.x);
  const y = px(a.y);
  ctx.strokeStyle = '#c9a6ff';
  ctx.fillStyle = 'rgba(40,10,60,0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(x, y, 5, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#e8d8ff';
  ctx.beginPath();
  ctx.arc(x, y, 1.4, 0, Math.PI * 2);
  ctx.fill();
}

/** Drawn radius of an alien, map pixels (also used for its hp bar). */
function alienRadius(a: Alien): number {
  const base = a.arrival ? 6 : 5;
  return a.kind === 'brute' ? base + 2 : a.kind === 'runner' ? base - 1 : base;
}

/** Closed polygon from (angle offset, radius) points around (x, y). */
function poly(ctx: CanvasRenderingContext2D, x: number, y: number, pts: [number, number][]) {
  ctx.beginPath();
  pts.forEach(([ang, rr], i) => {
    const vx = x + Math.cos(ang) * rr;
    const vy = y + Math.sin(ang) * rr;
    if (i === 0) ctx.moveTo(vx, vy);
    else ctx.lineTo(vx, vy);
  });
  ctx.closePath();
}

/**
 * Creatures are told apart by shape, never by colour alone (and none of them
 * is round like a robot): crawler a spiky eight-point star, runner a narrow
 * arrowhead, brute a heavy hexagon with a thick rim, spitter a four-point star
 * with a hollow core. Defenders get a dotted halo.
 */
function drawAlien(ctx: CanvasRenderingContext2D, a: Alien, flash: number) {
  if (a.role === 'observer') return drawObserver(ctx, a);
  const x = px(a.x);
  const y = px(a.y);
  const r = alienRadius(a);
  ctx.fillStyle = flash > 0 ? `rgb(${Math.round(90 + flash * 165)},${Math.round(30 + flash * 200)},${Math.round(120 + flash * 135)})` : a.arrival ? '#5a1a6e' : '#3d1450';
  ctx.strokeStyle = '#d06bff';
  ctx.lineWidth = 1;
  const up = -Math.PI / 2;
  if (a.kind === 'runner') {
    poly(ctx, x, y, [[up, r * 1.2], [up + 2.5, r], [up + Math.PI, r * 0.3], [up - 2.5, r]]);
  } else if (a.kind === 'brute') {
    poly(ctx, x, y, Array.from({ length: 6 }, (_, i) => [(i * Math.PI) / 3, r] as [number, number]));
    ctx.lineWidth = 2;
  } else if (a.kind === 'spitter') {
    poly(ctx, x, y, Array.from({ length: 8 }, (_, i) => [(i * Math.PI) / 4 + up, i % 2 === 0 ? r : r * 0.3] as [number, number]));
  } else {
    poly(ctx, x, y, Array.from({ length: 8 }, (_, i) => [(i * Math.PI) / 4 + up, i % 2 === 0 ? r : r * 0.55] as [number, number]));
  }
  ctx.fill();
  ctx.stroke();
  if (a.kind === 'spitter') {
    ctx.strokeStyle = '#b8ff7a';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(x, y, 1.4, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (a.role === 'defender') {
    ctx.strokeStyle = 'rgba(208,107,255,0.8)';
    ctx.setLineDash([1, 2]);
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.arc(x, y, r + 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** A spitter in reach of its building: a dotted arc of spit. */
function drawSpit(ctx: CanvasRenderingContext2D, g: Game, a: Alien, now: number) {
  if (a.kind !== 'spitter' || a.target?.k !== 'b') return;
  const b = g.building(a.target.id);
  if (!b) return;
  const c = buildingCenter(b);
  const reach = ALIEN_KIND_SPECS.spitter.range;
  if ((a.x - c.x) ** 2 + (a.y - c.y) ** 2 > reach * reach) return;
  ctx.strokeStyle = 'rgba(184,255,122,0.85)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([1.5, 2.5]);
  ctx.lineDashOffset = -now / 60;
  ctx.beginPath();
  const mx = (px(a.x) + px(c.x)) / 2;
  const my = (px(a.y) + px(c.y)) / 2 - 6;
  ctx.moveTo(px(a.x), px(a.y));
  ctx.quadraticCurveTo(mx, my, px(c.x), px(c.y));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.lineDashOffset = 0;
}

/** A specimen on the ground: a small capsule with a cap, so it reads as an item, not a creature. */
function drawDrop(ctx: CanvasRenderingContext2D, d: Drop) {
  const x = px(d.x);
  const y = px(d.y);
  ctx.fillStyle = '#9be8d8';
  ctx.strokeStyle = '#123';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.rect(x - 1.5, y - 2.5, 3, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#123';
  ctx.fillRect(x - 1.5, y - 2.5, 3, 1.2);
}

// ---------- burrows and fog ----------

/** Threat-level colours; the level number is always shown next to them. */
export const LEVEL_COLORS = ['#9fd08c', '#f2c14e', '#ff8a3d', '#ff4d4d'];

/** A destroyed burrow: grey rubble with a crack, no territory ring. */
function drawRuin(ctx: CanvasRenderingContext2D, n: Nest) {
  const c = nestCenter(n);
  const x = px(c.x);
  const y = px(c.y);
  ctx.fillStyle = '#4a403c';
  ctx.strokeStyle = '#8a7d76';
  ctx.lineWidth = 1;
  for (const [dx, dy, r] of [[-3, 1, 3.5], [2.5, 2, 3], [0, -2.5, 3.2], [4, -2, 2]] as const) {
    ctx.beginPath();
    ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.strokeStyle = '#1a1412';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(x - 5, y - 4); ctx.lineTo(x - 1, y); ctx.lineTo(x - 2, y + 2); ctx.lineTo(x + 4, y + 5);
  ctx.stroke();
}

function drawNest(ctx: CanvasRenderingContext2D, n: Nest, now: number) {
  if (n.hp <= 0) return drawRuin(ctx, n);
  const c = nestCenter(n);
  const x = px(c.x);
  const y = px(c.y);
  const lvl = levelOf(n.hostility);
  const col = LEVEL_COLORS[lvl - 1];
  // Territory boundary: a dashed ring in the burrow's level colour.
  ctx.strokeStyle = col;
  ctx.globalAlpha = 0.55;
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(x, y, NEST_TERRITORY * PX + PX / 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
  // The burrow: a dark mound with three ridges and a breathing glow.
  const glow = 0.5 + 0.5 * Math.sin(now / 700 + n.id);
  ctx.fillStyle = '#2a1036';
  ctx.beginPath();
  ctx.arc(x, y, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d06bff';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3 - Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang) * 3, y + Math.sin(ang) * 3);
    ctx.lineTo(x + Math.cos(ang) * 8, y + Math.sin(ang) * 8);
    ctx.stroke();
  }
  ctx.fillStyle = `rgba(208,107,255,${(0.4 + glow * 0.5).toFixed(3)})`;
  ctx.beginPath();
  ctx.arc(x, y, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

/** Level badge over a burrow, and its hp bar once damaged (drawn above the night overlay). */
function drawNestHud(ctx: CanvasRenderingContext2D, n: Nest) {
  const c = nestCenter(n);
  const ruin = n.hp <= 0;
  const lvl = levelOf(n.hostility);
  ctx.font = 'bold 6px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#000';
  const label = ruin ? 'RUIN' : `BURROW · L${lvl}`;
  ctx.strokeText(label, px(c.x), px(c.y) - 9);
  ctx.fillStyle = ruin ? '#bbb' : LEVEL_COLORS[lvl - 1];
  ctx.fillText(label, px(c.x), px(c.y) - 9);
  if (!ruin && n.hp < NEST_HP) bar(ctx, px(c.x) - 8, px(c.y) + 9, 16, n.hp / NEST_HP, '#d06bff');
}

let fogCache: { seed: number; count: number; canvas: HTMLCanvasElement } | null = null;

/** Unexplored tiles as near-black with a little noise, cached until the fog changes. */
function fog(g: Game): HTMLCanvasElement {
  let count = 0;
  for (const e of g.state.explored) count += e;
  if (fogCache && fogCache.seed === g.state.seed && fogCache.count === count) return fogCache.canvas;
  const c = fogCache?.canvas ?? document.createElement('canvas');
  c.width = MAP_W * PX;
  c.height = MAP_H * PX;
  const f = c.getContext('2d')!;
  f.clearRect(0, 0, c.width, c.height);
  const shades = ['#0b0807', '#0e0a08', '#090706', '#100b09'];
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      const i = ty * MAP_W + tx;
      if (g.state.explored[i]) continue;
      f.fillStyle = shades[(g.world.shade[i] + tx * 7 + ty * 3) % 4];
      f.fillRect(tx * PX, ty * PX, PX, PX);
      // A few specks of noise, so the dark reads as ground not yet seen.
      f.fillStyle = 'rgba(120,80,60,0.12)';
      f.fillRect(tx * PX + ((tx * 5 + ty * 11) % 13), ty * PX + ((tx * 3 + ty * 7) % 13), 1, 1);
    }
  }
  // Soften the frontier: a faint dark band on explored tiles next to the fog.
  f.fillStyle = 'rgba(0,0,0,0.25)';
  for (let ty = 0; ty < MAP_H; ty++) {
    for (let tx = 0; tx < MAP_W; tx++) {
      const i = ty * MAP_W + tx;
      if (!g.state.explored[i]) continue;
      const edge = (tx > 0 && !g.state.explored[i - 1]) || (tx < MAP_W - 1 && !g.state.explored[i + 1]) ||
        (ty > 0 && !g.state.explored[i - MAP_W]) || (ty < MAP_H - 1 && !g.state.explored[i + MAP_W]);
      if (edge) f.fillRect(tx * PX, ty * PX, PX, PX);
    }
  }
  fogCache = { seed: g.state.seed, count, canvas: c };
  return c;
}

function visible(g: Game, x: number, y: number): boolean {
  return g.isExplored(Math.floor(x / TILE), Math.floor(y / TILE));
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
    const a = r.firing ? s.aliens.find((x) => x.id === r.firing) : undefined;
    const n = !a && r.firingNest ? g.nest(r.firingNest) : undefined;
    const to = a ?? (n ? nestCenter(n) : undefined);
    if (!to) continue;
    ctx.strokeStyle = 'rgba(120,255,255,0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(px(r.x), px(r.y));
    ctx.lineTo(px(to.x), px(to.y));
    ctx.stroke();
  }

  for (const d of s.drops) drawDrop(ctx, d);
  for (const a of s.aliens) drawSpit(ctx, g, a, now);
  for (const r of s.robots) drawRobotBody(ctx, r, fx.flash('r' + r.id, now));
  for (const a of s.aliens) drawAlien(ctx, a, fx.flash('a' + a.id, now));

  // Fog of war over everything on the ground: what has not been explored stays dark.
  ctx.drawImage(fog(g), 0, 0);
  // A discovered burrow stays marked even where its own tile is still in the fog.
  for (const n of s.nests) if (n.discovered) drawNest(ctx, n, now);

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
    const r = alienRadius(a);
    if (a.hp < a.maxHp && visible(g, a.x, a.y)) bar(ctx, px(a.x) - 5, px(a.y) - r - 4, 10, a.hp / a.maxHp, '#d06bff');
  }
  for (const n of s.nests) if (n.discovered) drawNestHud(ctx, n);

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
    const why = g.canPlace(view.placing, tx, ty);
    const terr = g.territoryAt(tx, ty);
    const note = why ?? (terr ? (terr.inside ? 'Inside alien territory: raises hostility' : 'Near alien territory: raises hostility') : null);
    if (note) {
      ctx.font = 'bold 6px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#000';
      ctx.strokeText(note, tx * PX + PX / 2, ty * PX - 2);
      ctx.fillStyle = why ? '#ffb0b0' : terr?.inside ? '#ff8a3d' : '#f2c14e';
      ctx.fillText(note, tx * PX + PX / 2, ty * PX - 2);
    }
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
    if (a.role === 'observer') continue; // watchers are not a threat
    if (!g.isExplored(Math.floor(a.x / TILE), Math.floor(a.y / TILE))) continue; // never point at aliens hidden in the fog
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
