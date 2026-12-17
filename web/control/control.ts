// Mission Control: the voice that guides the player, and its subtitles.
// Speech is the browser's own (speechSynthesis): no audio files and nothing
// to download. The subtitles always show, so the game works without sound.

import type { Game } from '../../engine/game.ts';
import { dueLines, pastLines, type Lang, type Line } from './script.ts';

const OPT_VOICE = 'mars.voice';
const OPT_LANG = 'mars.lang';
/** A line that has waited this long is dropped: the moment has passed. */
const STALE_MS = 45_000;
/** Silence between two lines. */
const GAP_MS = 500;

const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* keep the in-memory value */ } },
};

/** How long a subtitle stays up when nothing is spoken. */
export const readingMs = (text: string) => Math.max(2600, text.length * 62);

/** The best installed voice for a language: a natural-sounding one if there is any, in the nearest accent. */
export function pickVoice(voices: readonly SpeechSynthesisVoice[], lang: Lang): SpeechSynthesisVoice | null {
  const accents = lang === 'es' ? ['es-AR', 'es-UY', 'es-419', 'es-MX', 'es-US', 'es-CO', 'es-CL', 'es'] : ['en-US', 'en-GB', 'en'];
  let best: SpeechSynthesisVoice | null = null;
  let bs = -1;
  for (const v of voices) {
    const code = v.lang.replace('_', '-');
    const at = accents.findIndex((a) => code === a || (a.length === 2 && code.startsWith(a)));
    if (at < 0) continue;
    const score = (/natural|neural|premium|enhanced/i.test(v.name) ? 100 : /google|siri/i.test(v.name) ? 50 : 0) + (accents.length - at);
    if (score > bs) { bs = score; best = v; }
  }
  return best;
}

export class MissionControl {
  lang: Lang;
  voiceOn: boolean;
  private said = new Set<string>();
  private queue: { line: Line; at: number }[] = [];
  private current: Line | null = null;
  private until = 0;
  private speaking = false;
  private turn = 0;
  private game: Game | null = null;
  private audio: AudioContext | null = null;
  /** Holds the match's own lines back while the landing plays. */
  hold = false;

  constructor(private root: HTMLElement, private text: HTMLElement, private who: HTMLElement) {
    const l = store.get(OPT_LANG);
    this.lang = l === 'es' || l === 'en' ? l : navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en';
    this.voiceOn = store.get(OPT_VOICE) !== '0';
    // Some browsers load the list of voices late; asking early gets it started.
    window.speechSynthesis?.getVoices();
    window.addEventListener('pagehide', () => window.speechSynthesis?.cancel());
  }

  setLang(l: Lang): void {
    this.lang = l;
    store.set(OPT_LANG, l);
    // Say the line on screen again in the new language.
    if (this.current) { const line = this.current; this.stop(); this.start(line, performance.now()); }
  }
  setVoice(on: boolean): void {
    this.voiceOn = on;
    store.set(OPT_VOICE, on ? '1' : '0');
    if (!on) {
      window.speechSynthesis?.cancel();
      if (this.current) { this.speaking = false; this.until = performance.now() + readingMs(this.current.text[this.lang]); }
    }
  }

  /** Whether the browser has a voice for the current language. */
  hasVoice(): boolean {
    return !!window.speechSynthesis && pickVoice(window.speechSynthesis.getVoices(), this.lang) !== null;
  }

  /** Forgets everything waiting; `fresh` false = a match already under way, whose past is not retold. */
  begin(g: Game, fresh: boolean): void {
    this.stop();
    this.queue = [];
    this.game = g;
    this.hold = false;
    this.said = new Set(fresh ? [] : pastLines(g));
  }

  say(line: Line, now = performance.now()): void {
    if (this.said.has(line.id)) return;
    this.said.add(line.id);
    if (line.urgent) this.queue.unshift({ line, at: now });
    else this.queue.push({ line, at: now });
  }

  /** Cuts the line being said short. */
  skip(): void {
    this.stop();
  }

  /** Everything on screen or waiting, for tests and debugging. */
  status(): { current: string | null; waiting: string[]; said: string[] } {
    return { current: this.current?.id ?? null, waiting: this.queue.map((q) => q.line.id), said: [...this.said] };
  }

  /** Called every frame. */
  update(g: Game, now: number): void {
    if (!this.hold && g === this.game) {
      // Reversed, so that of several urgent lines the first in the script is said first.
      const due = dueLines(g, this.said);
      for (const l of due.filter((x) => x.urgent).reverse()) this.say(l, now);
      for (const l of due.filter((x) => !x.urgent)) this.say(l, now);
    }
    if (this.current) {
      if (this.speaking || now < this.until) return;
      this.stop();
      this.until = now + GAP_MS;
    }
    if (now < this.until) return;
    this.queue = this.queue.filter((q) => q.line.urgent || now - q.at < STALE_MS);
    const next = this.queue.shift();
    if (next) this.start(next.line, now);
  }

  /** The short tone that opens a transmission, like the ones on the Apollo radio loop. */
  private beep(): void {
    // Browsers only allow sound once the player has clicked or pressed something.
    if (!navigator.userActivation?.hasBeenActive) return;
    this.audio ??= new AudioContext();
    const t = this.audio.currentTime;
    const osc = this.audio.createOscillator();
    const gain = this.audio.createGain();
    osc.frequency.value = 2525;
    gain.gain.setValueAtTime(0.025, t);
    gain.gain.setValueAtTime(0.025, t + 0.13);
    gain.gain.linearRampToValueAtTime(0, t + 0.15);
    osc.connect(gain).connect(this.audio.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  private start(line: Line, now: number): void {
    const text = line.text[this.lang];
    this.current = line;
    this.who.textContent = this.lang === 'es' ? 'Centro de control' : 'Mission Control';
    this.text.textContent = text;
    this.text.lang = this.lang;
    this.root.hidden = false;
    this.until = now + readingMs(text);
    this.speaking = false;
    const synth = window.speechSynthesis;
    if (!this.voiceOn || !synth) return;
    // A voice for another language would make nonsense of it: better only the subtitles.
    const v = pickVoice(synth.getVoices(), this.lang);
    if (!v) return;
    const turn = ++this.turn;
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v;
    u.lang = v.lang;
    u.rate = 1;
    u.pitch = 0.95;
    const done = () => { if (turn === this.turn) { this.speaking = false; this.until = performance.now() + 700; } };
    u.onstart = () => { if (turn === this.turn) { this.speaking = true; this.root.classList.add('talking'); } };
    u.onend = done;
    // No voice could say it: the subtitle's reading time, already set, takes over.
    u.onerror = () => { if (turn === this.turn) { this.speaking = false; this.root.classList.remove('talking'); } };
    synth.cancel();
    this.beep();
    synth.speak(u);
    // Some browsers never report the end of an utterance: do not wait for it for ever.
    window.setTimeout(() => { if (turn === this.turn && this.speaking) done(); }, readingMs(text) * 2.5 + 4000);
  }

  private stop(): void {
    this.turn++;
    window.speechSynthesis?.cancel();
    this.current = null;
    this.speaking = false;
    this.until = 0;
    this.root.hidden = true;
    this.root.classList.remove('talking');
  }
}
