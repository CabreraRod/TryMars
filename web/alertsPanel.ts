// Alerts column: a stack of urgent-state cards over the top-left of the map.
// Derived from the game state about five times a second (see alertRules.ts);
// a card only changes in the DOM when its text changes, so hover and focus
// survive the refresh. Reads state; the only things it changes are the camera
// and the selection, through the hooks main.ts passes in.

import type { Game } from '../engine/game.ts';
import { ALERT_ICONS, AlertMemory, deriveAlerts, severityWord, type Alert, type AlertKind } from './alertRules.ts';
import type { View } from './view.ts';

/** What the map overlays (alerts column, minimap) need from the client. */
export interface HudHooks {
  game(): Game;
  view: View;
  /** Centre the camera on a point in centi-tiles. */
  centreOn(x: number, y: number): void;
  /** Corners of the ground the camera sees, in centi-tiles (the minimap outlines it). */
  footprint?(): { x: number; y: number }[];
  /** Select a robot or building (and refresh the panels). */
  select(sel: View['selected']): void;
}

export const MAX_CARDS = 6;
const REFRESH_MS = 200;

interface Card { el: HTMLButtonElement; sig: string; alert: Alert }

export class AlertsPanel {
  readonly root: HTMLDivElement;
  private list: HTMLDivElement;
  private more: HTMLDivElement;
  private live: HTMLDivElement;
  private cards = new Map<AlertKind, Card>();
  private cycle = new Map<AlertKind, number>();
  private mem = new AlertMemory();
  private alerts: Alert[] = [];
  private lastRefresh = -Infinity;
  private game: Game | null = null;

  constructor(wrap: HTMLElement, private canvas: HTMLCanvasElement, private hooks: HudHooks) {
    this.root = document.createElement('div');
    this.root.id = 'alerts';
    this.root.setAttribute('role', 'region');
    this.root.setAttribute('aria-label', 'Colony alerts');
    this.list = document.createElement('div');
    this.list.className = 'alerts-list';
    this.more = document.createElement('div');
    this.more.className = 'alerts-more';
    this.more.hidden = true;
    this.live = document.createElement('div');
    this.live.className = 'sr-only';
    this.live.setAttribute('aria-live', 'polite');
    this.live.setAttribute('role', 'status');
    this.root.append(this.list, this.more, this.live);
    wrap.appendChild(this.root);
    this.list.addEventListener('click', (ev) => {
      const el = (ev.target as HTMLElement).closest<HTMLButtonElement>('.alert-card');
      if (!el) return;
      // A mouse click must not leave focus on the card (Space would press it again).
      if (ev.detail > 0) el.blur();
      const kind = el.dataset.kind as AlertKind;
      const a = this.alerts.find((x) => x.kind === kind);
      if (a) this.jump(a);
    });
  }

  /** Called every frame; does the work at most every REFRESH_MS. */
  update(now: number): void {
    this.place();
    if (now - this.lastRefresh < REFRESH_MS) return;
    this.lastRefresh = now;
    this.refresh();
  }

  /** Recompute the alerts now and sync the cards. */
  refresh(): void {
    const g = this.hooks.game();
    const fresh = g !== this.game;
    this.game = g;
    this.mem.observe(g);
    const before = new Set(this.alerts.map((a) => a.kind));
    this.alerts = deriveAlerts(g, this.mem);
    this.sync();
    // Announce new urgent states (text only). Raids are announced by the toast already.
    if (!fresh) {
      const news = this.alerts.filter((a) => a.severity === 'bad' && a.kind !== 'raid' && !before.has(a.kind));
      if (news.length) this.live.textContent = news.map((a) => `${a.title}. ${a.detail}.`).join(' ');
    }
  }

  /** Current alerts, most severe first. */
  current(): Alert[] {
    return this.alerts;
  }

  /** Jump to the most severe alert (key '.'). Returns false when there is none. */
  jumpToMostSevere(): boolean {
    this.refresh();
    const a = this.alerts.find((x) => x.targets.length);
    if (!a) return false;
    this.jump(a);
    return true;
  }

  /** Centre on the alert's next target, selecting it when it is a robot or building. */
  private jump(a: Alert): void {
    if (!a.targets.length) return;
    const i = (this.cycle.get(a.kind) ?? -1) + 1;
    const t = a.targets[i % a.targets.length];
    this.cycle.set(a.kind, i % a.targets.length);
    this.hooks.centreOn(t.x, t.y);
    if (t.select) this.hooks.select(t.select);
  }

  /** Keep the column on the canvas's top-left corner (the canvas is centred in #mapwrap). */
  private place(): void {
    const left = `${this.canvas.offsetLeft + 8}px`;
    const top = `${this.canvas.offsetTop + 8}px`;
    if (this.root.style.left !== left) this.root.style.left = left;
    if (this.root.style.top !== top) this.root.style.top = top;
  }

  private sync(): void {
    const shown = this.alerts.length > MAX_CARDS ? this.alerts.slice(0, MAX_CARDS) : this.alerts;
    const keep = new Set(shown.map((a) => a.kind));
    for (const [k, c] of this.cards) {
      if (!keep.has(k)) {
        c.el.remove();
        this.cards.delete(k);
        this.cycle.delete(k);
      }
    }
    shown.forEach((a, i) => {
      let c = this.cards.get(a.kind);
      const sig = `${a.severity}|${a.title}|${a.detail}|${a.targets.length > 0}`;
      if (!c) {
        const el = document.createElement('button');
        el.type = 'button';
        el.className = 'alert-card enter';
        el.dataset.kind = a.kind;
        el.addEventListener('animationend', () => el.classList.remove('enter'), { once: true });
        c = { el, sig: '', alert: a };
        this.cards.set(a.kind, c);
      }
      c.alert = a;
      if (c.sig !== sig) {
        c.sig = sig;
        fillCard(c.el, a);
      }
      // Move only when out of place, so an unchanged column is not touched.
      if (this.list.children[i] !== c.el) this.list.insertBefore(c.el, this.list.children[i] ?? null);
    });
    const extra = this.alerts.length - shown.length;
    const moreText = extra > 0 ? `+${extra} more` : '';
    if (this.more.textContent !== moreText) {
      this.more.textContent = moreText;
      this.more.title = this.alerts.slice(MAX_CARDS).map((a) => a.title).join('\n');
      this.more.hidden = extra === 0;
    }
  }
}

function fillCard(el: HTMLButtonElement, a: Alert): void {
  el.classList.remove('sev-bad', 'sev-warn', 'sev-info');
  el.classList.add(`sev-${a.severity}`);
  el.classList.toggle('no-target', !a.targets.length);
  el.setAttribute('aria-label', `${severityWord(a.severity)}: ${a.title}. ${a.detail}.${a.targets.length ? ' Press to show it on the map.' : ''}`);
  el.title = a.targets.length ? 'Show on the map' : '';
  if (!el.firstChild) {
    // Built once; later refreshes only change the text, so the button itself is never replaced.
    el.innerHTML = '<span class="al-ico" aria-hidden="true"></span><span class="al-text" aria-hidden="true"><span class="al-title"></span><span class="al-detail"></span></span>';
  }
  const set = (sel: string, t: string) => {
    const n = el.querySelector(sel)!;
    if (n.textContent !== t) n.textContent = t;
  };
  set('.al-ico', ALERT_ICONS[a.kind]);
  set('.al-title', a.title);
  set('.al-detail', a.detail);
}
