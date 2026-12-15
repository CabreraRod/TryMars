import { describe, expect, it } from 'vitest';
import { checkSource } from '../cli/check-engine.ts';

const check = (src: string) => checkSource(src, 'engine/x.ts');

describe('check-engine: legitimate engine code passes', () => {
  const good: [string, string][] = [
    ['allowed Math members', 'const a = Math.floor(x / 2) + Math.trunc(y / 3) + Math.sqrt(z) + Math.imul(a, b) + Math.clz32(c);'],
    ['more allowed Math members', 'const b = Math.min(Math.max(Math.abs(x), Math.sign(y)), Math.ceil(Math.round(z)));'],
    ['allowed member split across lines', 'const c = Math\n  .floor(x / 2);'],
    ['hex literal', 'const h = 0x9e3779b9 ^ 0xdeadbeef;'],
    ['numeric separator', 'const n = 1_000_000 + 88_775;'],
    ['float in a line comment', 'const k = 3; // 0.5 kW, Math.random, Date.now(), 2 ** 3'],
    ['float in a block comment', '/** 1e-3 per tick; never Math.pow or globalThis */\nconst k = 3;'],
    ['float and banned names in strings', "const s = 'Math.random 0.5 Date process' + \"1e6 Intl\";"],
    ['template text', 'const s = `0.25 Math.random ${a + 1} eval`;'],
    ['sibling imports', "import { Ledger } from './ledger.ts';\nimport type { Rng } from './rng.ts';"],
    ['member named like a global is still an identifier hit only when bare', 'const mathFloor = 3; const MathX = 2; const dateOf = 1;'],
  ];
  for (const [name, src] of good) {
    it(name, () => expect(check(src)).toEqual([]));
  }
});

describe('check-engine: violations are reported', () => {
  const bad: [string, string, string][] = [
    ['Math.random', 'const r = Math.random();', 'Math used'],
    ['transcendental', 'const r = Math.sin(x);', 'Math used'],
    ['Math constant', 'const r = Math.PI;', 'Math used'],
    ['bracket access on Math', "const r = Math['random']();", 'Math used'],
    ['optional access on Math', 'const r = Math?.random();', 'Math used'],
    ['optional bracket on Math', "const r = Math?.['random']();", 'Math used'],
    ['destructuring Math', 'const { random } = Math;', 'Math used'],
    ['Math passed as a value', 'const m = Math; m.random();', 'Math used'],
    ['line-split Math.random', 'const r = Math\n  .random();', 'Math used'],
    ['bracket on globalThis', "const D = globalThis['Date'];", 'DOM / global object access'],
    ['Date', 'const t = Date.now();', 'Date'],
    ['performance', 'const t = performance.now();', 'performance'],
    ['timer', 'setTimeout(f, 1);', 'timer'],
    ['document', 'document.title = "x";', 'DOM'],
    ['window', 'window.foo = 1;', 'DOM'],
    ['self', 'self.postMessage(1);', 'DOM'],
    ['navigator', 'const l = navigator.language;', 'DOM'],
    ['localStorage', "localStorage.getItem('k');", 'DOM'],
    ['process', 'const e = process.env;', 'host API'],
    ['crypto', 'const u = crypto.randomUUID();', 'host API'],
    ['Intl', 'const f = new Intl.NumberFormat();', 'locale-dependent'],
    ['toLocaleString', 'const s = n.toLocaleString();', 'locale-dependent'],
    ['toLocaleUpperCase', 'const s = t.toLocaleUpperCase();', 'locale-dependent'],
    ['localeCompare', 'xs.sort((a, b) => a.localeCompare(b));', 'locale-dependent'],
    ['structuredClone', 'const c = structuredClone(s);', 'structuredClone'],
    ['eval', "eval('1');", 'eval'],
    ['new Function', "const f = new Function('return 1');", 'Function constructor'],
    ['computed dynamic import', 'const m = await import(name);', 'computed dynamic import'],
    ['template dynamic import', 'const m = await import(`./${name}.ts`);', 'computed dynamic import'],
    ['dynamic import from outside engine', "const m = await import('../web/main.ts');", 'import from outside engine/'],
    ['import from web', "import type { X } from '../web/render.ts';", 'import from outside engine/'],
    ['package import', "import fs from 'node:fs';", 'import from outside engine/'],
    ['require', "const fs = require('fs');", 'require()'],
    ['** operator', 'const sq = x ** 2;', '** operator'],
    ['**= operator', 'x **= 2;', '** operator'],
    ['float literal', 'const f = 0.5;', 'float literal'],
    ['leading-dot float', 'const f = .5;', 'float literal'],
    ['exponent literal', 'const f = 1e6;', 'float literal'],
    ['float in template expression', 'const s = `${x * 0.5}`;', 'float literal'],
  ];
  for (const [name, src, rule] of bad) {
    it(name, () => {
      const problems = check(src);
      expect(problems.length).toBeGreaterThan(0);
      expect(problems.join('\n')).toContain(rule);
    });
  }

  it('maps offsets back to the right line', () => {
    const src = 'const a = 1;\n// Math.random in a comment\nconst b = Math\n  .random();\nconst c = 2 ** 3;\n';
    const problems = check(src);
    expect(problems.map((p) => p.split(':').slice(0, 2).join(':'))).toEqual(['engine/x.ts:3', 'engine/x.ts:5']);
  });

  it('reports several rules on one line once each', () => {
    const problems = check('const t = Date.now() * 0.5 + Date.now();');
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('Date (wall clock), float literal');
  });
});
