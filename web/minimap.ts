// Minimap: the whole map at a glance in the bottom-right corner of the map
// area. Explored ground, ice, buildings, discovered burrows with their
// territory, robots, aliens on explored ground only, and the camera's view.
// Click or drag to move the camera. Reads state; changes only the camera.

import { MAP_H, MAP_W, NEST_TERRITORY, TILE } from '../engine/constants.ts';
import { levelOf, type Alien, type Game } from '../engine/game.ts';
import { MOUNTAIN } from '../engine/world.ts';
import type { HudHooks } from './alertsPanel.ts';
import { LEVEL_COLORS, MAP_PX, type View } from './view.ts';

/** CSS size of the minimap, pixels (before the UI-scale setting). */
export const MINIMAP_SIZE = 144;
const DYNAMIC_MS = 100;
const OPT_MINIMAP = 'mars.minimap';

// ---------- pure helpers (tested) ----------

/** Point on the minimap (pixels from its top-left, minimap of `size` pixels) to map centi-tiles, clamped to the map. */
export function minimapToCenti(mx: number, my: number, size: number): { x: number; y: number } {
  const cx = Math.max(0, Math.min(size, mx));
  const cy = Math.max(0, Math.min(size, my));
  return { x: Math.floor((cx * MAP_W * TILE) / size), y: Math.floor((cy * MAP_H * TILE) / size) };
}

/** Map centi-tiles to minimap pixels. */
export function centiToMinimap(x: number, y: number, size: number): { x: number; y: number } {
  return { x: (x * size) / (MAP_W * TILE), y: (y * size) / (MAP_H * TILE) };
}

/** The camera's view as a rectangle in minimap pixels. */
export function viewportRect(view: Pick<View, 'camX' | 'camY' | 'zoom'>, size: number): { x: number; y: number; w: number; h: number } {
  const k = size / MAP_PX;
  const span = MAP_PX / view.zoom;
  return { x: view.camX * k, y: view.camY * k, w: span * k, h: span * k };
}

/** Changes whenever the static layer (fog, ice, buildings, burrows) must be redrawn. */
export function staticKey(g: Game): string {
  let explored = 0;
  for (const e of g.state.explored) explored += e;
  const b = g.state.buildings.map((x) => `${x.id}${x.built ? 'b' : 's'}${x.enabled ? '' : 'o'}`).join(',');
  const n = g.state.nests.filter((x) => x.discovered).map((x) => `${x.id}:${levelOf(x.hostility)}:${x.hp > 0 ? 1 : 0}`).join(',');
  return `${g.state.seed}|${explored}|${b}|${n}`;
}

/** Aliens the colony can see: those standing on explored ground. Hidden ones never reach the minimap. */
export function visibleAliens(g: Game): Alien[] {
  return g.state.aliens.filter((a) => g.isExplored(Math.floor(a.x / TILE), Math.floor(a.y / TILE)));
}

// ---------- component ----------

const ROBOT_COLORS = { construction: '#ffd23f', mining: '#ff8a3d', cargo: '#3dd6c6', servos: '#7fb8ff' } as const;

export class Minimap {
  readonly root: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private toggleBtn: HTMLButtonElement;
  private layer: HTMLCanvasElement;
  private layerKey = '';
  private lastDraw = -Infinity;
  private dragging = false;
  private open: boolean;
  /** Internal canvas pixels (CSS size × 2, for sharp dots on high-density screens). */
  private readonly res = MINIMAP_SIZE * 2;

  constructor(wrap: HTMLElement, private mapCanvas: HTMLCanvasElement, private hooks: HudHooks) {
    this.root = document.createElement('div');
    this.root.id = 'minimap';
    this.toggleBtn = document.createElement('button');
    this.toggleBtn.type = 'button';
    this.toggleBtn.className = 'mm-toggle';
    this.toggleBtn.title = 'Show or hide the minimap (M)';
    this.toggleBtn.setAttribute('aria-controls', 'minimap-canvas');
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'minimap-canvas';
    this.canvas.width = this.res;
    this.canvas.height = this.res;
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Minimap of the whole map. Click or drag on it to move the camera.');
    this.ctx = this.canvas.getContext('2d')!;
    this.layer = document.createElement('canvas');
    this.layer.width = this.res;
    this.layer.height = this.res;
    this.root.append(this.toggleBtn, this.canvas);
    wrap.appendChild(this.root);

    let stored: string | null = null;
    try { stored = localStorage.getItem(OPT_MINIMAP); } catch { /* storage disabled */ }
    this.open = stored !== '0';
    this.applyOpen();

    this.toggleBtn.addEventListener('click', (ev) => {
      if (ev.detail > 0) this.toggleBtn.blur(); // give the keyboard back to the game
      this.toggle();
    });
    this.canvas.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return;
      this.dragging = true;
      this.canvas.setPointerCapture(ev.pointerId);
      this.moveCamera(ev);
      ev.preventDefault();
    });
    this.canvas.addEventListener('pointermove', (ev) => { if (this.dragging) this.moveCamera(ev); });
    const end = (ev: PointerEvent) => {
      this.dragging = false;
      if (this.canvas.hasPointerCapture(ev.pointerId)) this.canvas.releasePointerCapture(ev.pointerId);
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
    // Keep the wheel from scrolling the page while over the minimap.
    this.canvas.addEventListener('wheel', (ev) => ev.preventDefault(), { passive: false });
  }

  isOpen(): boolean {
    return this.open;
  }

  toggle(): void {
    this.open = !this.open;
    try { localStorage.setItem(OPT_MINIMAP, this.open ? '1' : '0'); } catch { /* keep the in-memory value */ }
    this.applyOpen();
    this.lastDraw = -Infinity;
  }

  private applyOpen(): void {
    this.canvas.hidden = !this.open;
    this.root.classList.toggle('collapsed', !this.open);
    this.toggleBtn.textContent = this.open ? 'Map ▾' : 'Map ▸';
    this.toggleBtn.setAttribute('aria-expanded', String(this.open));
    this.toggleBtn.setAttribute('aria-label', this.open ? 'Map: hide the minimap (M)' : 'Map: show the minimap (M)');
  }

  /** Called every frame; redraws the dots at most every DYNAMIC_MS and the static layer only when it changed. */
  update(now: number): void {
    this.place();
    if (!this.open || now - this.lastDraw < DYNAMIC_MS) return;
    this.lastDraw = now;
    const g = this.hooks.game();
    const key = staticKey(g);
    if (key !== this.layerKey) {
      this.layerKey = key;
      this.drawStatic(g);
    }
    this.drawDynamic(g);
  }

  private moveCamera(ev: PointerEvent): void {
    const r = this.canvas.getBoundingClientRect();
    if (r.width <= 0) return;
    // Rect is in screen pixels (it includes the UI-scale transform); normalise to MINIMAP_SIZE.
    const p = minimapToCenti(((ev.clientX - r.left) * MINIMAP_SIZE) / r.width, ((ev.clientY - r.top) * MINIMAP_SIZE) / r.height, MINIMAP_SIZE);
    this.hooks.centreOn(p.x, p.y);
    this.lastDraw = -Infinity; // show the new viewport at once
  }

  /** Bottom-right corner of the map canvas (the canvas is centred in #mapwrap). */
  private place(): void {
    const wrap = this.root.parentElement;
    if (!wrap) return;
    const right = `${wrap.clientWidth - (this.mapCanvas.offsetLeft + this.mapCanvas.offsetWidth) + 8}px`;
    const bottom = `${wrap.clientHeight - (this.mapCanvas.offsetTop + this.mapCanvas.offsetHeight) + 8}px`;
    if (this.root.style.right !== right) this.root.style.right = right;
    if (this.root.style.bottom !== bottom) this.root.style.bottom = bottom;
  }

  private drawStatic(g: Game): void {
    const c = this.layer.getContext('2d')!;
    const T = this.res / MAP_W; // pixels per tile
    c.clearRect(0, 0, this.res, this.res);
    for (let ty = 0; ty < MAP_H; ty++) {
      for (let tx = 0; tx < MAP_W; tx++) {
        const i = ty * MAP_W + tx;
        if (!g.state.explored[i]) c.fillStyle = '#0d0908';
        else if (g.iceKnown(tx, ty)) c.fillStyle = '#b4d7e4';
        else if (g.oreKnown(tx, ty)) c.fillStyle = '#e0a43a';
        else if (g.world.ground[i] === MOUNTAIN) c.fillStyle = (tx + ty) % 2 ? '#4a2a22' : '#59352a';
        else c.fillStyle = g.world.shade[i] % 2 ? '#9c4a2c' : '#a4512f';
        c.fillRect(tx * T, ty * T, T, T);
      }
    }
    // Discovered burrows: territory ring in the level colour (dashed) and a dark mound.
    for (const n of g.state.nests) {
      if (!n.discovered) continue;
      const x = (n.tx + 0.5) * T;
      const y = (n.ty + 0.5) * T;
      const ruin = n.hp <= 0; // a ruin holds no territory
      if (!ruin) {
        c.strokeStyle = LEVEL_COLORS[levelOf(n.hostility) - 1];
        c.lineWidth = 2;
        c.setLineDash([5, 4]);
        c.beginPath();
        c.arc(x, y, (NEST_TERRITORY + 0.5) * T, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([]);
      }
      c.fillStyle = ruin ? '#3a3330' : '#2a1036';
      c.strokeStyle = ruin ? '#7a6f6a' : '#35f2dc';
      c.lineWidth = 2;
      c.beginPath();
      c.arc(x, y, T * 1.1, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    // Buildings: filled squares; construction sites are outlines.
    for (const b of g.state.buildings) {
      const w = (b.kind === 'lander' ? 2 : 1) * T;
      const x = b.tx * T;
      const y = b.ty * T;
      if (b.built) {
        c.fillStyle = b.kind === 'lander' || b.kind === 'habitat' ? '#f4ede4' : b.enabled ? '#e8d9c8' : '#6b6360';
        c.fillRect(x, y, w, w);
        c.strokeStyle = '#1a120e';
        c.lineWidth = 1;
        c.strokeRect(x + 0.5, y + 0.5, w - 1, w - 1);
      } else {
        c.strokeStyle = '#f4ede4';
        c.lineWidth = 1.5;
        c.strokeRect(x + 1, y + 1, w - 2, w - 2);
      }
    }
  }

  private drawDynamic(g: Game): void {
    const c = this.ctx;
    const T = this.res / MAP_W;
    const k = (v: number) => (v * T) / TILE;
    c.drawImage(this.layer, 0, 0);
    for (const r of g.state.robots) {
      c.fillStyle = r.dead || r.down ? '#777' : r.tools.length ? ROBOT_COLORS[r.tools[0]] : '#f4f7fa';
      c.strokeStyle = '#000';
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(k(r.x), k(r.y), 3.2, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }
    // Signs still to be settled: small diamonds, pale for frost and dark for rust.
    for (const p of g.state.prospects) {
      if (!p.seen || p.status === 'done') continue;
      const x = (p.tx + 0.5) * T;
      const y = (p.ty + 0.5) * T;
      c.beginPath();
      c.moveTo(x, y - 5); c.lineTo(x + 5, y); c.lineTo(x, y + 5); c.lineTo(x - 5, y);
      c.closePath();
      c.fillStyle = p.sign === 'frost' ? '#d8f0ff' : '#5a1f10';
      c.strokeStyle = '#fff';
      c.lineWidth = 1.5;
      c.fill();
      c.stroke();
    }
    // Evidence: turquoise crosses for anomalies, a ring where the missing robot was last heard.
    c.strokeStyle = '#35f2dc';
    c.lineWidth = 2.5;
    for (const a of g.state.anomalies) {
      if (!a.seen) continue;
      const x = (a.tx + 0.5) * T;
      const y = (a.ty + 0.5) * T;
      c.beginPath();
      c.moveTo(x - 4, y); c.lineTo(x + 4, y); c.moveTo(x, y - 4); c.lineTo(x, y + 4);
      c.stroke();
    }
    for (const o of g.state.truth.openings) {
      for (const r of [T * 0.8, T * 1.7]) {
        c.beginPath();
        c.arc((o.tx + 0.5) * T, (o.ty + 0.5) * T, r, 0, Math.PI * 2);
        c.stroke();
      }
    }
    if (g.state.missing) {
      c.beginPath();
      c.arc(k(g.state.missing.trail[0].x), k(g.state.missing.trail[0].y), T * 1.2, 0, Math.PI * 2);
      c.stroke();
    }
    for (const m of g.state.mouths) {
      if (!g.isExplored(m.tx, m.ty)) continue;
      c.strokeStyle = g.mouthOpen(m) ? '#ff5a9a' : '#ffd257';
      c.lineWidth = 2.5;
      c.beginPath();
      c.arc((m.tx + 0.5) * T, (m.ty + 0.5) * T, T * 1.1, 0, Math.PI * 2);
      c.stroke();
    }
    // Recommended landing sites: amber until inspected, then green or a red cross.
    if (g.inPrologue()) {
      for (const s of g.state.candidates) {
        const x = (s.tx + 1) * T;
        const y = (s.ty + 1) * T;
        c.strokeStyle = !s.verdict ? '#ffd257' : s.verdict === 'good' ? '#7dffa8' : '#ff7a6a';
        c.lineWidth = 3;
        c.beginPath();
        if (s.verdict && s.verdict !== 'good') { c.moveTo(x - 6, y - 6); c.lineTo(x + 6, y + 6); c.moveTo(x + 6, y - 6); c.lineTo(x - 6, y + 6); }
        else c.arc(x, y, T * 1.3, 0, Math.PI * 2);
        c.stroke();
      }
    }
    const v = g.state.rover;
    if (v) {
      c.fillStyle = '#fff';
      c.strokeStyle = '#000';
      c.lineWidth = 1.5;
      c.fillRect(k(v.x) - 4, k(v.y) - 3, 8, 6);
      c.strokeRect(k(v.x) - 4, k(v.y) - 3, 8, 6);
    }
    // Aliens: diamonds (round = robot), hollow for watchers; only on explored ground.
    for (const a of visibleAliens(g)) {
      const x = k(a.x);
      const y = k(a.y);
      const s = a.arrival ? 5 : 4;
      c.beginPath();
      c.moveTo(x, y - s); c.lineTo(x + s, y); c.lineTo(x, y + s); c.lineTo(x - s, y);
      c.closePath();
      c.lineWidth = 1.5;
      if (a.role === 'observer') {
        c.strokeStyle = '#35f2dc';
        c.stroke();
      } else {
        c.fillStyle = '#ff4a38';
        c.strokeStyle = '#fff';
        c.fill();
        c.stroke();
      }
    }
    // The camera's view.
    const pts = this.hooks.footprint?.().map((p) => centiToMinimap(p.x, p.y, this.res));
    c.beginPath();
    if (pts?.length) {
      for (const p of pts) c.lineTo(p.x, p.y);
      c.closePath();
    } else {
      const v = viewportRect(this.hooks.view, this.res);
      c.rect(v.x + 1, v.y + 1, v.w - 2, v.h - 2);
    }
    c.strokeStyle = 'rgba(0,0,0,0.6)';
    c.lineWidth = 4;
    c.stroke();
    c.strokeStyle = '#fff';
    c.lineWidth = 2;
    c.stroke();
  }
}
