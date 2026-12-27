import { describe, expect, it } from 'vitest';
import { Game } from '../engine/game.ts';
import { guided, roverPilot } from '../cli/strategies.ts';
import { pickVoice } from '../web/control/control.ts';
import { CUES, LANDING_LINES, dueLines, pastLines } from '../web/control/script.ts';
import { tileAhead, turnTo } from '../web/view.ts';

/** Plays a campaign the way the client does, collecting every line as it falls due. */
function listen(seed: number, ticks: number) {
  const g = new Game(seed, { prologue: true });
  const said = new Set<string>();
  const heard: { id: string; tick: number }[] = [];
  const hear = () => { for (const l of dueLines(g, said)) { said.add(l.id); heard.push({ id: l.id, tick: g.state.tick }); } };
  hear();
  const pilot = roverPilot();
  while (g.inPrologue()) { for (const o of pilot(g)) g.order(o); g.step(); hear(); }
  const play = guided(g);
  // Every fifth tick is enough, but for the choice in Act 3: this player makes it at once.
  const choosing = () => g.state.act === 3 && !g.state.truth.path;
  while (g.state.tick < ticks && !g.state.outcome) { for (const o of play(g)) g.order(o); g.step(); if (g.state.tick % 5 === 0 || g.state.outcome || choosing()) hear(); }
  return { g, heard, said };
}

describe('Mission Control script', () => {
  it('says everything in both languages, under ids of its own', () => {
    const lines = [...LANDING_LINES, ...CUES];
    expect(new Set(lines.map((l) => l.id)).size).toBe(lines.length);
    for (const l of lines) for (const t of [l.text.en, l.text.es]) {
      expect(t.length, l.id).toBeGreaterThan(20);
      expect(t.length, l.id).toBeLessThan(260); // a subtitle has to fit
    }
  });

  it('guides a whole campaign, each line once and the landing first', () => {
    const { g, heard } = listen(3, 36_000);
    const ids = heard.map((h) => h.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.slice(0, 2)).toEqual(['sites', 'drive']);
    for (const id of ['mountain', 'descent', 'sign', 'touchdown', 'stone', 'chain', 'metal', 'storm', 'crew']) expect(ids).toContain(id);
    expect(ids.indexOf('descent')).toBeLessThan(ids.indexOf('touchdown'));
    expect(ids.indexOf('stone')).toBeLessThan(ids.indexOf('metal'));
    if (g.state.outcome === 'won') for (const id of ['act3', 'choose', 'hold', `end-${g.state.ending}`]) expect(ids).toContain(id);
    else expect(ids).toContain(g.state.ending === 'awakening' ? 'woke-alone' : 'lost');
  }, 60_000);

  it('does not retell the past of a loaded match', () => {
    const { g } = listen(3, 4000);
    expect(dueLines(g, new Set(pastLines(g)))).toEqual([]);
  });

  it('tells the verdict of each site', () => {
    const g = new Game(3, { prologue: true });
    const c = g.state.candidates[0];
    g.order({ type: 'rover', tx: c.tx, ty: c.ty });
    for (let i = 0; i < 250 && !c.verdict; i++) g.step();
    const line = dueLines(g, new Set()).find((l) => l.id === `site-${c.name}`)!;
    expect(line.text.en).toContain(`Site ${c.name}`);
    expect(line.text.es).toContain(`sitio ${c.name}`);
  });
});

describe('choosing a voice', () => {
  const v = (name: string, lang: string) => ({ name, lang }) as SpeechSynthesisVoice;
  it('prefers a natural voice, then the nearest accent', () => {
    const list = [v('Pablo', 'es-ES'), v('Sabina', 'es-MX'), v('Elena Online (Natural)', 'es-AR'), v('David', 'en-US')];
    expect(pickVoice(list, 'es')!.name).toContain('Elena');
    expect(pickVoice(list.slice(0, 2), 'es')!.name).toBe('Sabina');
    expect(pickVoice(list, 'en')!.name).toBe('David');
  });
  it('never reads one language with a voice for another', () => {
    expect(pickVoice([v('David', 'en-US')], 'es')).toBeNull();
    expect(pickVoice([], 'en')).toBeNull();
  });
});

describe('steering', () => {
  it('aims ahead of the rover and stays on the map', () => {
    expect(tileAhead(2450, 2450, 0, 4)).toEqual({ tx: 24, ty: 28 }); // south
    expect(tileAhead(2450, 2450, Math.PI / 2, 4)).toEqual({ tx: 28, ty: 24 }); // east
    expect(tileAhead(100, 100, Math.PI, 8).ty).toBe(0);
  });
  it('turns the short way round', () => {
    expect(turnTo(3, -3)).toBeCloseTo(2 * Math.PI - 6);
    expect(turnTo(0.5, 0.2)).toBeCloseTo(-0.3);
  });
});
