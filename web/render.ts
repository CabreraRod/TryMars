// Draws the match on a 2D canvas. Reads the engine state; never changes it.

import { BUILDINGS, MAP_H, MAP_W, ROBOT_BATTERY, TILE, TURRET_RANGE, type BuildingKind } from '../engine/constants.ts';
import { buildingCenter, inDustStorm, sunFactor, type Building, type Game } from '../engine/game.ts';

export const PX = 16; // canvas pixels per tile

export interface View {
  placing: BuildingKind | null;
  hover: { tx: number; ty: number } | null;
  selected: { k: 'b' | 'r'; id: number } | null;
  /** Camera: zoom factor and top-left corner in map pixels. */
  zoom: number;
  camX: number;
  camY: number;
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

function drawBuilding(ctx: CanvasRenderingContext2D, g: Game, b: Building, selected: boolean) {
  const spec = BUILDINGS[b.kind];
  const size = b.kind === 'lander' ? 2 : 1;
  const x = b.tx * PX;
  const y = b.ty * PX;
  const w = size * PX;
  if (!b.built) {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fillRect(x + 1, y + 1, w - 2, w - 2);
    ctx.setLineDash([3, 2]);
    ctx.strokeStyle = COLORS[b.kind];
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 1.5, y + 1.5, w - 3, w - 3);
    ctx.setLineDash([]);
    const parts = b.partsDelivered / spec.parts;
    const work = b.progress / spec.buildTicks;
    bar(ctx, x + 1, y + w - 4, w - 2, parts < 1 ? parts : work, parts < 1 ? '#bbb' : '#ffd23f');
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
    } else {
      ctx.fillStyle = b.kind === 'habitat' || b.kind === 'lander' ? '#2a2220' : 'rgba(255,255,255,0.9)';
      ctx.font = b.kind === 'lander' ? 'bold 7px system-ui' : 'bold 6px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(LABELS[b.kind], x + w / 2, y + w / 2 + 0.5);
    }
    const needsPower = spec.power > 0 && b.enabled;
    const idleFactory = spec.recipe && !b.powered && b.work === 0;
    if (needsPower && !b.powered && !idleFactory && b.kind !== 'robotbay') {
      ctx.fillStyle = '#ff3b3b';
      ctx.beginPath();
      ctx.arc(x + w - 3, y + 3, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    if (b.kind === 'battery' || b.kind === 'lander') {
      const frac = g.stock(b, 'J') / spec.storage!;
      bar(ctx, x + 1, y + w - 4, w - 2, frac, '#6fd08c');
    }
    if (spec.recipe && b.work > 0) bar(ctx, x + 1, y + w - 4, w - 2, b.work / spec.recipe.ticks, '#ffd23f');
  }
  if (b.hp < (b.built ? spec.hp : Math.floor(spec.hp / 4))) bar(ctx, x + 1, y - 1, w - 2, b.hp / spec.hp, '#ff6b6b');
  if (selected) {
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x - 1, y - 1, w + 2, w + 2);
  }
}

export function render(ctx: CanvasRenderingContext2D, g: Game, view: View): void {
  const s = g.state;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const z = (view.zoom * ctx.canvas.width) / MAP_PX;
  ctx.setTransform(z, 0, 0, z, -view.camX * z, -view.camY * z);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(ground(g), 0, 0);

  for (const b of s.buildings) drawBuilding(ctx, g, b, view.selected?.k === 'b' && view.selected.id === b.id);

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

  // Robots.
  for (const r of s.robots) {
    const x = px(r.x);
    const y = px(r.y);
    ctx.fillStyle = r.dead ? '#666' : ROBOT_COLORS[r.kind];
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = r.armed ? '#ff3b3b' : 'rgba(0,0,0,0.6)';
    ctx.lineWidth = r.armed ? 2 : 1;
    ctx.stroke();
    if (g.carrying(r)) {
      ctx.fillStyle = '#fff';
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
    if (r.dead) {
      ctx.fillStyle = '#ff3b3b';
      ctx.font = 'bold 9px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('!', x, y - 7);
    }
    const pct = g.battery(r) / ROBOT_BATTERY;
    bar(ctx, x - 5, y + 6, 10, pct, pct < 0.25 ? '#ff6b6b' : pct < 0.5 ? '#f2c14e' : '#6fd08c');
    if (view.selected?.k === 'r' && view.selected.id === r.id) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 7.5, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Aliens.
  for (const a of s.aliens) {
    const x = px(a.x);
    const y = px(a.y);
    const r = a.arrival ? 6 : 5;
    ctx.fillStyle = a.arrival ? '#5a1a6e' : '#3d1450';
    ctx.strokeStyle = '#d06bff';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (a.hp < a.maxHp) bar(ctx, x - 5, y - r - 4, 10, a.hp / a.maxHp, '#d06bff');
  }

  // Night and dust.
  // Darkness fades in only near dusk and night, so mornings stay readable.
  const dark = Math.max(0, (350 - sunFactor(s.tick)) / 350);
  if (dark > 0) {
    ctx.fillStyle = `rgba(8,10,30,${(dark * 0.4).toFixed(3)})`;
    ctx.fillRect(0, 0, MAP_W * PX, MAP_H * PX);
  }
  if (inDustStorm(s.tick)) {
    ctx.fillStyle = 'rgba(190,110,50,0.28)';
    ctx.fillRect(0, 0, MAP_W * PX, MAP_H * PX);
  }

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
    if (view.placing === 'turret') ring(ctx, tx * PX + PX / 2, ty * PX + PX / 2, px(TURRET_RANGE));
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
