// Transient visual effects ("juice"): floating damage numbers, hit flashes,
// destruction flicker, sparks and fading debris. The engine has no damage
// events, so this module diffs entity hp between rendered frames. It only
// reads the game; it never changes it.

import { TICKS_PER_SOL, TILE } from '../engine/constants.ts';
import type { Game } from '../engine/game.ts';
import { PX } from './view.ts';

type Kind = 'b' | 'r' | 'a';

interface Snap {
  kind: Kind;
  hp: number;
  /** Centre in map pixels. */
  x: number;
  y: number;
  /** Footprint in map pixels (buildings) or radius-ish size. */
  size: number;
  built: boolean;
  /** It can be taken down on purpose even when finished (everything but the lander). */
  soft?: boolean;
}

interface FloatText {
  key: string;
  x: number;
  y: number;
  value: number;
  color: string;
  born: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  born: number;
  life: number;
  color: string;
}

interface Flicker {
  x: number;
  y: number;
  size: number;
  round: boolean;
  born: number;
}

interface Debris {
  x: number;
  y: number;
  w: number;
  h: number;
  shade: string;
  tick: number;
}

const FLOAT_MS = 950;
/** A new hit on the same entity within this window adds to the existing number. */
const MERGE_MS = 350;
const FLASH_MS = 140;
/** A creature that vanishes within this long of being hit counts as killed. */
const KILL_WINDOW_MS = 1200;
const FLICKER_MS = 650;
const DEBRIS_TICKS = TICKS_PER_SOL;

const px = (v: number) => (v * PX) / TILE;

export class Fx {
  private game: Game | null = null;
  private snaps = new Map<string, Snap>();
  private floats: FloatText[] = [];
  private flashes = new Map<string, number>();
  private lastHit = new Map<string, number>();
  private sparks: Spark[] = [];
  private flickers: Flicker[] = [];
  private debris: Debris[] = [];
  /** Construction sites the client cancelled → game tick when the cancel was sent. */
  private cancelled = new Map<number, number>();
  private seq = 0;

  /**
   * The client cancelled this site or had this building dismantled: its removal
   * is not a destruction. Ignored for the lander and unknown ids, and forgotten a
   * tick later if the building still stands, so it cannot hide a real destruction.
   */
  markCancelled(id: number): void {
    const s = this.snaps.get('b' + id);
    if (!this.game || !s || (s.built && !s.soft)) return;
    this.cancelled.set(id, this.game.state.tick);
  }

  private reset(g: Game): void {
    this.game = g;
    this.snaps.clear();
    this.floats = [];
    this.flashes.clear();
    this.lastHit.clear();
    this.sparks = [];
    this.flickers = [];
    this.debris = [];
    this.cancelled.clear();
    this.collect(g, this.snaps);
  }

  private collect(g: Game, out: Map<string, Snap>): void {
    for (const b of g.state.buildings) {
      const size = (b.kind === 'lander' ? 2 : 1) * PX;
      out.set('b' + b.id, { kind: 'b', hp: b.hp, x: b.tx * PX + size / 2, y: b.ty * PX + size / 2, size, built: b.built, soft: b.kind !== 'lander' });
    }
    for (const r of g.state.robots) out.set('r' + r.id, { kind: 'r', hp: r.hp, x: px(r.x), y: px(r.y), size: 9, built: true });
    // Watchers never fight, and aliens in the fog must not give their position away.
    for (const a of g.state.aliens) if (a.role !== 'observer' && g.isExplored(Math.floor(a.x / TILE), Math.floor(a.y / TILE))) out.set('a' + a.id, { kind: 'a', hp: a.hp, x: px(a.x), y: px(a.y), size: a.arrival ? 12 : 10, built: true });
  }

  /** Diff the game against the last frame and spawn effects. Call once per rendered frame. */
  update(g: Game, now: number): void {
    if (g !== this.game) return this.reset(g);
    const next = new Map<string, Snap>();
    this.collect(g, next);

    for (const [key, cur] of next) {
      const prev = this.snaps.get(key);
      if (!prev) continue;
      const d = cur.hp - prev.hp;
      if (d < 0) {
        this.addFloat(key, cur, d, now, cur.kind === 'a' ? '#f0d0ff' : '#ff8a6b');
        this.flashes.set(key, now);
        this.lastHit.set(key, now);
        if (cur.kind !== 'a') this.burst(cur.x, cur.y, 2, '#ffd27a', now);
      } else if (d > 0 && cur.kind === 'b' && prev.built && cur.built) {
        // Repairs. Sites gain hp as they are assembled; that is not shown.
        this.addFloat(key, cur, d, now, '#7ff0a0');
      }
    }

    // A cancel order applies on the next tick. If the site is still there
    // after that (the order was refused) or has been finished, forget the mark.
    for (const [id, tick] of this.cancelled) {
      const cur = next.get('b' + id);
      if (cur && (cur.built || g.state.tick > tick)) this.cancelled.delete(id);
    }

    for (const [key, prev] of this.snaps) {
      if (next.has(key)) continue;
      const id = Number(key.slice(1));
      if (prev.kind === 'a') {
        // Only a creature hit just before it vanished died; otherwise it walked home or into the fog.
        const hit = this.lastHit.get(key);
        if (hit !== undefined && now - hit < KILL_WINDOW_MS) this.burst(prev.x, prev.y, 8, '#d06bff', now);
      } else if (prev.kind === 'b' && this.cancelled.has(id)) {
        this.cancelled.delete(id);
      } else {
        this.destroyed(prev, g.state.tick, now);
      }
    }
    this.snaps = next;

    // Expire.
    this.floats = this.floats.filter((f) => now - f.born < FLOAT_MS);
    this.sparks = this.sparks.filter((s) => now - s.born < s.life);
    this.flickers = this.flickers.filter((f) => now - f.born < FLICKER_MS);
    this.debris = this.debris.filter((d) => g.state.tick - d.tick < DEBRIS_TICKS && g.state.tick >= d.tick);
    for (const [k, t] of this.flashes) if (now - t > FLASH_MS) this.flashes.delete(k);
    for (const [k, t] of this.lastHit) if (now - t > KILL_WINDOW_MS) this.lastHit.delete(k);
  }

  private addFloat(key: string, at: Snap, d: number, now: number, color: string): void {
    const live = this.floats.find((f) => f.key === key && now - f.born < MERGE_MS && Math.sign(f.value) === Math.sign(d));
    if (live) {
      live.value += d;
      live.x = at.x;
      live.y = at.y - at.size / 2;
      return;
    }
    // Small horizontal stagger so consecutive numbers do not stack exactly.
    const jitter = ((this.seq++ % 3) - 1) * 3;
    this.floats.push({ key, x: at.x + jitter, y: at.y - at.size / 2, value: d, color, born: now });
  }

  private burst(x: number, y: number, n: number, color: string, now: number): void {
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = 10 + Math.random() * 22; // map px per second
      this.sparks.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, born: now, life: 300 + Math.random() * 300, color });
    }
  }

  private destroyed(s: Snap, tick: number, now: number): void {
    this.flickers.push({ x: s.x, y: s.y, size: s.size, round: s.kind === 'r', born: now });
    this.burst(s.x, s.y, s.kind === 'b' ? 14 : 8, '#ffb347', now);
    const pieces = s.kind === 'b' ? 5 + Math.round(s.size / 8) : 3;
    const shades = ['#3b302c', '#4a3e38', '#5c524c', '#2a2321'];
    for (let i = 0; i < pieces; i++) {
      const spread = s.kind === 'b' ? s.size * 0.6 : 7;
      this.debris.push({
        x: s.x + (Math.random() - 0.5) * spread,
        y: s.y + (Math.random() - 0.5) * spread,
        w: 1.5 + Math.random() * 2.5,
        h: 1 + Math.random() * 2,
        shade: shades[i % shades.length],
        tick,
      });
    }
  }

  /** 0–1 strength of the hit flash for an entity key ('b12', 'r3', 'a40'). */
  flash(key: string, now: number): number {
    const t = this.flashes.get(key);
    if (t === undefined) return 0;
    return Math.max(0, 1 - (now - t) / FLASH_MS);
  }

  /** Debris on the ground, oldest first; positions and sizes in map pixels. */
  debrisItems(): readonly Readonly<Debris>[] {
    return this.debris;
  }

  /**
   * Flicker, sparks and numbers, drawn over the scene in CSS pixels. `at` turns
   * a map-pixel point into a screen point; `k` is the scale of the marks.
   */
  drawTop(ctx: CanvasRenderingContext2D, now: number, at: (x: number, y: number) => { x: number; y: number; front: boolean }, k: number): void {
    for (const f of this.flickers) {
      const p = at(f.x, f.y);
      if (!p.front) continue;
      const t = (now - f.born) / FLICKER_MS;
      const on = Math.floor((now - f.born) / 60) % 2 === 0;
      ctx.globalAlpha = (1 - t) * (on ? 0.9 : 0.35);
      ctx.strokeStyle = on ? '#ffffff' : '#ffb347';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, (f.size * 1.2 + t * 30) * k, (f.size * 0.8 + t * 20) * k, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const s of this.sparks) {
      const t = (now - s.born) / s.life;
      const dt = (now - s.born) / 1000;
      const p = at(s.x + s.vx * dt, s.y + s.vy * dt);
      if (!p.front) continue;
      const r = 4 * k;
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = s.color;
      // Sparks hop: up, then back down.
      ctx.fillRect(p.x - r / 2, p.y - Math.sin(t * Math.PI) * 18 * k - r / 2, r, r);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = `bold ${Math.round(17 * k)}px system-ui`;
    ctx.lineJoin = 'round';
    for (const f of this.floats) {
      const p = at(f.x, f.y);
      if (!p.front) continue;
      const t = (now - f.born) / FLOAT_MS;
      const y = p.y - (6 + t * 26) * k;
      ctx.globalAlpha = t < 0.6 ? 1 : 1 - (t - 0.6) / 0.4;
      const text = (f.value > 0 ? '+' : '−') + Math.abs(f.value);
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.lineWidth = 4;
      ctx.strokeText(text, p.x, y);
      ctx.fillStyle = f.color;
      ctx.fillText(text, p.x, y);
    }
    ctx.globalAlpha = 1;
  }
}
