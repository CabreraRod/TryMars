// Flat marks over the 3D board: hexagon markers for ice and burrows, status
// badges, bars, names, notes and off-screen arrows. Drawn on a 2D canvas on
// top of the scene, so they stay sharp and readable at night and in dust.
// Reads the state; never changes it.

import { ALIEN_KIND_SPECS, ASSAY_TICKS, BUILDINGS, CO2_CAPTURE_TICKS, CORE_TICKS, DEPOT_CAPACITY_KG, DOWN_TICKS, FILL_STONE_KG, MAP_W, NEST_HP, ROBOT_BATTERY, STUDY_TICKS, TILE, TUNNEL_DIG, TURRET_RANGE } from '../../engine/constants.ts';
import { buildingCenter, levelOf, nestCenter, type Building, type Game } from '../../engine/game.ts';
import { LISTEN_TICKS, PATHS } from '../../engine/truth.ts';
import type { Fx } from '../fx.ts';
import { LEVEL_COLORS, PX, chasing, type View } from '../view.ts';
import { buildingModel } from './models.ts';
import { Scene3D } from './scene.ts';

const FONT = "'Barlow Condensed', 'Bahnschrift SemiCondensed', 'Arial Narrow', sans-serif";
const px = (v: number) => (v * PX) / TILE;

export class Overlay {
  private ctx: CanvasRenderingContext2D;
  private w = 0;
  private h = 0;
  /** Scale of marks: grows a little as the camera gets closer. */
  private k = 1;

  constructor(private canvas: HTMLCanvasElement, private scene: Scene3D) {
    this.ctx = canvas.getContext('2d')!;
  }

  draw(g: Game, view: View, fx: Fx, now: number): void {
    const { ctx, scene } = this;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.w = scene.canvas.clientWidth;
    this.h = scene.canvas.clientHeight;
    const cw = Math.round(this.w * dpr);
    const ch = Math.round(this.h * dpr);
    if (this.canvas.width !== cw || this.canvas.height !== ch) { this.canvas.width = cw; this.canvas.height = ch; }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    ctx.lineJoin = 'round';
    this.k = Math.max(0.75, Math.min(1.5, scene.tilePx() / 42));

    if (view.intro != null) return; // nothing over the landing scene

    this.sites(g, view);
    this.ice(g, view);
    this.landmarks(g, view);
    for (const b of g.state.buildings) this.building(g, b, view);
    this.robots(g, view);
    this.aliens(g, now);
    this.nests(g);
    this.mouths(g);
    this.signs(g);
    this.evidence(g);
    this.placement(g, view);
    this.turretHint(g, view);
    fx.drawTop(ctx, now, (x, y) => scene.project(x, y, 0.5), this.k);
    this.arrows(g);
  }

  // ---------- primitives ----------

  private hex(x: number, y: number, r: number, fill: string, stroke: string): void {
    const { ctx } = this;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) ctx.lineTo(x + Math.cos((i * Math.PI) / 3) * r, y + Math.sin((i * Math.PI) / 3) * r * 0.9);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }

  private text(s: string, x: number, y: number, size: number, color: string): void {
    const { ctx } = this;
    ctx.font = `600 ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(4,12,24,0.85)';
    ctx.strokeText(s, x, y);
    ctx.fillStyle = color;
    ctx.fillText(s, x, y);
  }

  private bar(x: number, y: number, w: number, frac: number, color: string): void {
    const { ctx } = this;
    ctx.fillStyle = 'rgba(4,14,28,0.85)';
    ctx.fillRect(x - w / 2 - 1, y - 1, w + 2, 6);
    ctx.fillStyle = color;
    ctx.fillRect(x - w / 2, y, w * Math.max(0, Math.min(1, frac)), 4);
  }

  private bolt(x: number, y: number, s: number): void {
    const { ctx } = this;
    const pts = [[0.2, -0.6], [-0.35, 0.1], [0, 0.1], [-0.2, 0.6], [0.35, -0.1], [0, -0.1]];
    ctx.beginPath();
    for (const [a, b] of pts) ctx.lineTo(x + a * s, y + b * s);
    ctx.closePath();
    ctx.fillStyle = '#ffe9a8';
    ctx.fill();
  }

  // ---------- marks ----------

  /** A blue hexagon with a drop over each known ice deposit. */
  private ice(g: Game, view: View): void {
    const { ctx } = this;
    g.world.iceClusters.forEach((c, n) => {
      if (!g.state.iceFound.includes(n)) return;
      const known = c.tiles;
      const mx = known.reduce((a, i) => a + (i % MAP_W) + 0.5, 0) / known.length;
      const my = known.reduce((a, i) => a + Math.floor(i / MAP_W) + 0.5, 0) / known.length;
      const p = this.scene.project(mx * PX, my * PX, 0.9);
      if (!p.front) return;
      const r = 13 * this.k;
      ctx.globalAlpha = view.zoom > 4 ? 0.6 : 0.95;
      this.hex(p.x, p.y, r, '#1d5f9c', '#cfeaff');
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - r * 0.6);
      ctx.bezierCurveTo(p.x + r * 0.55, p.y, p.x + r * 0.4, p.y + r * 0.5, p.x, p.y + r * 0.5);
      ctx.bezierCurveTo(p.x - r * 0.4, p.y + r * 0.5, p.x - r * 0.55, p.y, p.x, p.y - r * 0.6);
      ctx.fillStyle = '#a9ecff';
      ctx.fill();
      ctx.globalAlpha = 1;
    });
  }

  /** The mountain (twin peaks) and the mineral veins (a cut gem), once seen. */
  private landmarks(g: Game, view: View): void {
    const { ctx } = this;
    const r = 13 * this.k;
    for (const [n, v] of g.world.veins.entries()) {
      if (!g.state.oreFound.includes(n)) continue;
      const p = this.scene.project((v.tx + 0.5) * PX, (v.ty + 0.5) * PX, 0.9);
      if (!p.front) continue;
      ctx.globalAlpha = view.zoom > 4 ? 0.6 : 0.95;
      this.hex(p.x, p.y, r, '#7a4a0c', '#ffe0a0');
      ctx.beginPath();
      for (const [a, b] of [[-0.5, -0.15], [-0.25, -0.5], [0.25, -0.5], [0.5, -0.15], [0, 0.55]]) ctx.lineTo(p.x + a * r, p.y + b * r);
      ctx.closePath();
      ctx.fillStyle = '#ffc94a';
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    const known = g.world.mountainTiles.filter((t) => g.state.explored[t.ty * MAP_W + t.tx]);
    if (!known.length) return;
    const mx = known.reduce((a, t) => a + t.tx + 0.5, 0) / known.length;
    const my = known.reduce((a, t) => a + t.ty + 0.5, 0) / known.length;
    const p = this.scene.project(mx * PX, my * PX, 1.2);
    if (!p.front) return;
    this.hex(p.x, p.y, r, '#5b5570', '#e8e4f4');
    ctx.beginPath();
    for (const [a, b] of [[-0.65, 0.4], [-0.2, -0.4], [0.05, 0], [0.25, -0.2], [0.65, 0.4]]) ctx.lineTo(p.x + a * r, p.y + b * r);
    ctx.closePath();
    ctx.fillStyle = '#fff';
    ctx.fill();
    this.text('MOUNTAIN', p.x, p.y - r - 7 * this.k, 13 * this.k, '#e8e4f4');
  }

  /** The sites Mission Control picked: a question mark until the rover has been there. Off screen, an arrow at the edge points the way. */
  private sites(g: Game, view: View): void {
    if (!g.inPrologue() || g.state.descent) return;
    const { ctx, w: W, h: H } = this;
    const rover = g.state.rover;
    for (const c of g.state.candidates) {
      const p = this.scene.project((c.tx + 1) * PX, (c.ty + 1) * PX, chasing(view) ? 2.6 : 1.2);
      const good = c.verdict === 'good';
      const fill = !c.verdict ? '#6b4c08' : good ? '#0f5a33' : '#6e1a1c';
      const stroke = !c.verdict ? '#ffd257' : good ? '#7dffa8' : '#ff9a8c';
      const r = 15 * this.k;
      const dist = rover ? Math.round(Math.hypot(rover.x / TILE - c.tx - 1, rover.y / TILE - c.ty - 1)) : 0;
      const name = `SITE ${c.name.toUpperCase()}`;
      const pad = 46;
      // Clear of the mission tab above and the robot strip and subtitles below.
      const top = 70;
      const bottom = H - 190;
      if (p.front && p.x >= pad && p.x <= W - pad && p.y >= 0 && p.y <= H) {
        this.hex(p.x, p.y, r, fill, stroke);
        this.text(!c.verdict ? '?' : good ? '✓' : '✕', p.x, p.y + 1, 18 * this.k, '#fff');
        this.text(name, p.x, p.y - r - 8 * this.k, 15 * this.k, stroke);
        if (!c.verdict) this.text(`${dist} tiles`, p.x, p.y + r + 9 * this.k, 13 * this.k, '#fff');
        continue;
      }
      if ((c.verdict && !good) || dist < 4) continue; // ruled out: no need to find it again
      // Behind the camera the projection is mirrored.
      const dx = (p.x - W / 2) * (p.front ? 1 : -1);
      const dy = (p.y - H / 2) * (p.front ? 1 : -1);
      let x: number;
      let y: number;
      let ang: number;
      if (chasing(view)) {
        // On the ground only left or right matters; stacked, so two on one side do not overlap.
        x = dx >= 0 ? W - pad : pad;
        y = H * 0.3 + g.state.candidates.indexOf(c) * 78 * this.k;
        ang = dx >= 0 ? 0 : Math.PI;
      } else {
        const t = Math.min((W / 2 - pad) / Math.max(1e-6, Math.abs(dx)), (H / 2 - pad) / Math.max(1e-6, Math.abs(dy)));
        x = W / 2 + dx * t;
        y = Math.max(top, Math.min(Math.max(top, bottom), H / 2 + dy * t));
        ang = Math.atan2(dy, dx);
      }
      this.hex(x, y, r, fill, stroke);
      ctx.beginPath();
      for (const [a, b] of [[-0.35, -0.5], [0.5, 0], [-0.35, 0.5]]) ctx.lineTo(x + (a * Math.cos(ang) - b * Math.sin(ang)) * r, y + (a * Math.sin(ang) + b * Math.cos(ang)) * r);
      ctx.closePath();
      ctx.fillStyle = '#fff';
      ctx.fill();
      this.text(c.name.toUpperCase(), x, y - r - 8 * this.k, 14 * this.k, stroke);
      this.text(String(dist), x, y + r + 9 * this.k, 13 * this.k, '#fff');
    }
  }

  private nests(g: Game): void {
    for (const n of g.state.nests) {
      if (!n.discovered) continue;
      const c = nestCenter(n);
      const ruin = n.hp <= 0;
      const lvl = levelOf(n.hostility);
      const p = this.scene.project(px(c.x), px(c.y), ruin ? 0.8 : 1.7);
      if (!p.front) continue;
      const r = 14 * this.k;
      this.hex(p.x, p.y, r, ruin ? '#4a4441' : '#0e4448', ruin ? '#a59b95' : LEVEL_COLORS[lvl - 1]);
      this.text(ruin ? '×' : String(lvl), p.x, p.y + 1, 17 * this.k, '#fff');
      this.text(ruin ? 'RUIN' : 'BURROW', p.x, p.y - r - 7 * this.k, 13 * this.k, ruin ? '#cfc6c0' : LEVEL_COLORS[lvl - 1]);
      if (!ruin && n.hp < NEST_HP) this.bar(p.x, p.y + r + 2, 40 * this.k, n.hp / NEST_HP, '#35f2dc');
    }
  }

  /** Tunnel mouths: the time left while one is dug, a warning triangle once it is open. */
  private mouths(g: Game): void {
    const { ctx } = this;
    for (const m of g.state.mouths) {
      if (!g.isExplored(m.tx, m.ty)) continue;
      const open = g.mouthOpen(m);
      const p = this.scene.project((m.tx + 0.5) * PX, (m.ty + 0.5) * PX, 1);
      if (!p.front) continue;
      const r = 13 * this.k;
      this.hex(p.x, p.y, r, open ? '#6b1030' : '#5a3a10', open ? '#ff9ac0' : '#ffd257');
      ctx.beginPath();
      ctx.arc(p.x, p.y + r * 0.35, r * 0.5, Math.PI, 0);
      ctx.closePath();
      ctx.fillStyle = open ? '#fff' : '#ffd257';
      ctx.fill();
      this.text(open ? 'TUNNEL' : 'TREMORS', p.x, p.y - r - 7 * this.k, 13 * this.k, open ? '#ffb0cc' : '#ffd257');
      if (open && m.filled) this.bar(p.x, p.y + r + 2, 34 * this.k, m.filled / FILL_STONE_KG, '#d9c8a8');
      if (!open) this.bar(p.x, p.y + r + 2, 34 * this.k, 1 - (m.opens - g.state.tick) / TUNNEL_DIG, '#ffd257');
    }
  }

  /** Signs of ice and iron: a question mark until the core is analysed; ruled-out ones disappear. */
  private signs(g: Game): void {
    for (const s of g.state.prospects) {
      if (!s.seen || s.status === 'done') continue;
      const p = this.scene.project((s.tx + 0.5) * PX, (s.ty + 0.5) * PX, 0.8);
      if (!p.front) continue;
      const r = 11 * this.k;
      const frost = s.sign === 'frost';
      this.hex(p.x, p.y, r, frost ? '#33566b' : '#4d2213', s.first ? '#ffb454' : frost ? '#cfeaff' : '#e09a78');
      this.text(s.status === 'new' ? '?' : s.status === 'bench' ? '⚗' : '↟', p.x, p.y + 1, 15 * this.k, '#fff');
      if (s.work) this.bar(p.x, p.y + r + 2, 28 * this.k, s.work / (s.status === 'bench' ? ASSAY_TICKS : CORE_TICKS), '#ffb454');
    }
  }

  /** Anomalies, and where a missing robot was last heard. */
  private evidence(g: Game): void {
    const s = g.state;
    const mark = (x: number, y: number, up: number, sign: string, label: string, done: boolean) => {
      const p = this.scene.project(x, y, up);
      if (!p.front) return null;
      const r = 12 * this.k;
      this.hex(p.x, p.y, r, '#0e4448', done ? '#7fb8b2' : '#35f2dc');
      this.text(sign, p.x, p.y + 1, 16 * this.k, '#fff');
      if (label) this.text(label, p.x, p.y - r - 7 * this.k, 13 * this.k, '#8ff5e6');
      return { x: p.x, y: p.y + r + 2 };
    };
    for (const a of s.anomalies) {
      if (!a.seen) continue;
      const q = mark((a.tx + 0.5) * PX, (a.ty + 0.5) * PX, 1.3, a.done ? '✓' : '?', a.done ? '' : 'ANOMALY', a.done);
      if (q && a.work && !a.done) this.bar(q.x, q.y, 32 * this.k, a.work / STUDY_TICKS, '#35f2dc');
    }
    const need = s.truth.path ? PATHS[s.truth.path].each : 0;
    for (const o of s.truth.openings) {
      const done = o.heard && need > 0 && !g.openingLacks(o);
      const q = mark((o.tx + 0.5) * PX, (o.ty + 0.5) * PX, 1.9, done ? '✓' : o.heard ? '◎' : '?', done ? '' : 'OPENING', done);
      if (q && !done && (o.given || (o.work && !o.heard))) this.bar(q.x, q.y, 36 * this.k, o.heard ? o.given / need : o.work / LISTEN_TICKS, '#35f2dc');
    }
    if (s.missing) mark(px(s.missing.trail[0].x), px(s.missing.trail[0].y), 1, '!', `ROBOT #${s.missing.robot.id} LAST SEEN`, false);
  }

  private building(g: Game, b: Building, view: View): void {
    const spec = BUILDINGS[b.kind];
    const c = buildingCenter(b);
    const selected = view.selected?.k === 'b' && view.selected.id === b.id;
    const hovered = !!view.hover && g.occupied(view.hover.tx, view.hover.ty)?.id === b.id;
    const top = this.scene.project(px(c.x), px(c.y), buildingModel(b.kind).top + 0.15);
    if (!top.front || top.x < -60 || top.x > this.w + 60 || top.y < -60 || top.y > this.h + 60) return;
    const w = Math.min((b.kind === 'lander' ? 52 : 30) * this.k, this.scene.tilePx() * (b.kind === 'lander' ? 1.4 : 0.8));
    let y = top.y;
    if (!b.built) {
      // Delivered so far, parts and stone together.
      const want = spec.parts + (spec.stone ?? 0) / 10;
      const parts = want ? 1 - (g.siteLacks(b, 'parts') + g.siteLacks(b, 'regolith') / 10) / want : 1;
      this.bar(top.x, y, w, parts < 1 ? parts : b.progress / spec.buildTicks, parts < 1 ? '#c9d6e2' : '#ffd257');
      y -= 9;
    } else {
      const full = b.kind === 'battery' || b.kind === 'lander' ? g.stock(b, 'J') / spec.storage!
        : b.kind === 'fueldepot' ? 1 - g.depotRoom(b) / DEPOT_CAPACITY_KG : null;
      const work = b.kind === 'co2capture' && b.work > 0 ? b.work / CO2_CAPTURE_TICKS : Scene3D.work(b);
      // Bars on every building would be clutter from afar; the low battery is the exception.
      const close = view.zoom >= 2.6 || selected || hovered;
      if (full !== null && (close || (spec.storage && full < 0.25))) { this.bar(top.x, y, w, full, spec.storage && full < 0.25 ? '#ff8577' : '#7fe3a4'); y -= 9; }
      else if (work !== null && close) { this.bar(top.x, y, w, work, '#ffd257'); y -= 9; }
    }
    if (b.hp < (b.built ? spec.hp : Math.floor(spec.hp / 4))) { this.bar(top.x, y, w, b.hp / spec.hp, '#ff6b5e'); y -= 9; }
    if (b.built && b.kind === 'outpost') {
      // Supplies left; a crossed crate once it is cut off.
      const n = g.stock(b, 'parts');
      const r = 10 * this.k;
      this.hex(top.x, y - r, r, n ? '#1d5f9c' : '#8c1f22', n ? '#cfeaff' : '#ffb3a6');
      const { ctx } = this;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(top.x - r * 0.42, y - r * 1.35, r * 0.84, r * 0.7);
      if (n) this.text(String(n), top.x, y - r + 1, 12 * this.k, '#fff');
      else {
        ctx.beginPath();
        ctx.moveTo(top.x - r * 0.65, y - r * 1.6);
        ctx.lineTo(top.x + r * 0.65, y - r * 0.4);
        ctx.stroke();
      }
      y -= r * 2 + 2;
    }
    // State badge: shape carries the meaning, not the colour.
    if (b.built && spec.power > 0) {
      const r = 9 * this.k;
      if (b.jam) {
        // Stopped from outside: a turquoise wave, not the red of a power cut.
        this.hex(top.x, y - r, r, '#0e4448', '#35f2dc');
        this.text('∿', top.x, y - r, 17 * this.k, '#8ff5e6');
        y -= r * 2 + 2;
      }
      const waiting = !!b.jam || (spec.recipe || b.kind === 'lab') && b.work === 0;
      if (!b.enabled) {
        this.hex(top.x, y - r, r, '#2a3a4a', '#cfd8e0');
        const { ctx } = this;
        ctx.strokeStyle = '#fff';
        ctx.beginPath();
        ctx.arc(top.x, y - r + 1, r * 0.42, -Math.PI / 2 + 0.7, Math.PI * 1.5 - 0.7);
        ctx.moveTo(top.x, y - r * 1.6);
        ctx.lineTo(top.x, y - r);
        ctx.stroke();
        y -= r * 2 + 2;
      } else if (!b.powered && !waiting && b.kind !== 'robotbay') {
        this.hex(top.x, y - r, r, '#8c1f22', '#ffb3a6');
        this.bolt(top.x, y - r, r * 1.2);
        const { ctx } = this;
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(top.x - r * 0.6, y - r * 1.5);
        ctx.lineTo(top.x + r * 0.6, y - r * 0.5);
        ctx.stroke();
        y -= r * 2 + 2;
      }
    }
    if (selected || hovered || (view.zoom >= 4 && b.kind !== 'solar' && b.kind !== 'berm')) this.text(spec.name, top.x, y - 6 * this.k, 14 * this.k, '#fff');
  }

  private robots(g: Game, view: View): void {
    for (const r of g.state.robots) {
      const pct = g.battery(r) / ROBOT_BATTERY;
      const selected = view.selected?.k === 'r' && view.selected.id === r.id;
      if (!selected && !r.dead && !r.down && pct >= 0.5 && view.zoom < 4) continue;
      const p = this.scene.project(px(r.x), px(r.y), 1.05);
      if (r.down && p.front) {
        // Time left to recover it.
        this.hex(p.x, p.y - 12 * this.k, 11 * this.k, '#8c1f22', '#ffb3a6');
        this.text('✚', p.x, p.y - 11 * this.k, 15 * this.k, '#fff');
        this.bar(p.x, p.y + 2, 26 * this.k, (r.down - g.state.tick) / DOWN_TICKS, '#ff8577');
        continue;
      }
      if (!p.front) continue;
      this.bar(p.x, p.y, 22 * this.k, pct, pct < 0.25 ? '#ff6b5e' : pct < 0.5 ? '#ffd257' : '#7fe3a4');
      if (r.dead) this.text('!', p.x, p.y - 11 * this.k, 20 * this.k, '#ff8577');
    }
  }

  private aliens(g: Game, now: number): void {
    const { ctx } = this;
    const reach = ALIEN_KIND_SPECS.spitter.range;
    for (const a of g.state.aliens) {
      if (!g.isExplored(Math.floor(a.x / TILE), Math.floor(a.y / TILE))) continue;
      const p = this.scene.project(px(a.x), px(a.y), 0.75);
      if (!p.front) continue;
      if (a.hp < a.maxHp) this.bar(p.x, p.y, 22 * this.k, a.hp / a.maxHp, '#ff5a48');
      if (a.kind !== 'spitter' || a.role === 'observer' || a.target?.k !== 'b') continue;
      const b = g.building(a.target.id);
      if (!b) continue;
      const c = buildingCenter(b);
      if ((a.x - c.x) ** 2 + (a.y - c.y) ** 2 > reach * reach) continue;
      const q = this.scene.project(px(c.x), px(c.y), 0.4);
      ctx.strokeStyle = 'rgba(190,255,122,0.95)';
      ctx.lineWidth = 3;
      ctx.setLineDash([3, 6]);
      ctx.lineDashOffset = -now / 25;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.quadraticCurveTo((p.x + q.x) / 2, Math.min(p.y, q.y) - 22 * this.k, q.x, q.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private placement(g: Game, view: View): void {
    if (!view.placing || !view.hover) return;
    const { tx, ty } = view.hover;
    const why = g.canPlace(view.placing, tx, ty);
    const terr = g.territoryAt(tx, ty);
    const p = this.scene.project((tx + 0.5) * PX, (ty + 0.5) * PX, buildingModel(view.placing).top + 0.3);
    if (why) {
      // A cross as well as the red tint.
      const { ctx } = this;
      const c = this.scene.project((tx + 0.5) * PX, (ty + 0.5) * PX, 0.1);
      const s = 9 * this.k;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(c.x - s, c.y - s); ctx.lineTo(c.x + s, c.y + s);
      ctx.moveTo(c.x + s, c.y - s); ctx.lineTo(c.x - s, c.y + s);
      ctx.stroke();
    }
    const note = why ?? (terr && view.placing !== 'berm' ? (terr.inside ? 'Inside alien territory: raises hostility' : 'Near alien territory: raises hostility') : null);
    if (note) this.text(note, p.x, p.y, 17, why ? '#ffc0b5' : terr?.inside ? '#ffa05a' : '#ffd257');
  }

  private turretHint(g: Game, view: View): void {
    const l = g.lander();
    if (view.objective !== 'turret' || !l) return;
    const c = buildingCenter(l);
    const p = this.scene.project(px(c.x), px(c.y - TURRET_RANGE), 0.2);
    this.text('A turret inside this circle covers the lander', p.x, p.y - 10, 15, '#ffdca8');
  }

  /** One arrow per 22.5° sector for aliens outside the view, with a count when several share it. */
  private arrows(g: Game): void {
    const { ctx, w: W, h: H } = this;
    const SECTORS = 16;
    const groups = new Map<number, { n: number; dx: number; dy: number }>();
    for (const a of g.state.aliens) {
      if (a.role === 'observer') continue; // watchers are not a threat
      if (!g.isExplored(Math.floor(a.x / TILE), Math.floor(a.y / TILE))) continue; // never point at aliens hidden in the fog
      const p = this.scene.project(px(a.x), px(a.y));
      if (p.front && p.x >= 0 && p.x <= W && p.y >= 0 && p.y <= H) continue;
      // Behind the camera the projection is mirrored.
      const dx = (p.x - W / 2) * (p.front ? 1 : -1);
      const dy = (p.y - H / 2) * (p.front ? 1 : -1);
      const sec = Math.round((Math.atan2(dy, dx) / (Math.PI * 2)) * SECTORS + SECTORS) % SECTORS;
      const gr = groups.get(sec) ?? { n: 0, dx: 0, dy: 0 };
      gr.n++;
      gr.dx += dx;
      gr.dy += dy;
      groups.set(sec, gr);
    }
    const margin = 30;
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
      ctx.fillStyle = 'rgba(230,58,42,0.95)';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2;
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      if (gr.n > 1) this.text(String(gr.n), ax - Math.cos(ang) * 22, ay - Math.sin(ang) * 22, 18, '#fff');
    }
  }
}
