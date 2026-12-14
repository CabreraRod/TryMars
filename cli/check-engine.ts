// Static determinism guard for engine/.
//
// The simulation must give bit-identical results on every JS engine, so the
// files in engine/ (recursively) may not touch anything nondeterministic or
// platform-bound. This script scans engine/**/*.ts and fails (exit 1) listing
// file:line for every violation. Usage: npx tsx cli/check-engine.ts
//
// It is a deliberately simple lexical check, not a type-aware linter:
// comments and string contents are blanked first so prose such as
// "0.3 kW" or "no Math.random" does not trigger a rule. Rules run over the
// whole stripped file (so `Math\n  .random` is caught) and offsets are mapped
// back to line numbers. `Math` is whitelisted per member: any use that is not
// `Math.<allowed member>` (bracket access, optional chaining, destructuring,
// passing Math around) is a violation. Regex literals are not understood; the
// engine has none, keep it that way or extend `strip`.
//
// Not checked (review rules instead): that every division is floored.

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const ENGINE_DIR = join(import.meta.dirname, '..', 'engine');

interface Rule {
  name: string;
  /** Global regex tested against the whole file with comments AND string contents blanked. */
  pattern: RegExp;
}

/** Math members the engine may use: exact integer or correctly rounded operations. */
const MATH_ALLOWED = ['abs', 'floor', 'ceil', 'trunc', 'round', 'min', 'max', 'sign', 'sqrt', 'imul', 'clz32'];

/** Not preceded by an identifier character (so `fooDate` or `$self` are not hits). */
const B = '(?<![\\w$])';
/** Not followed by an identifier character. */
const E = '(?![\\w$])';

const RULES: Rule[] = [
  {
    // Whitelist, not blacklist: Math.random, transcendental functions
    // (not required to be correctly rounded), float constants (Math.PI),
    // Math['random'], Math?.random, `const { random } = Math`, `f(Math)`.
    name: `Math used other than as Math.<${MATH_ALLOWED.join('|')}> (use engine/rng.ts for randomness)`,
    pattern: new RegExp(`${B}Math${E}(?!\\s*\\.\\s*(?:${MATH_ALLOWED.join('|')})${E})`, 'g'),
  },
  { name: 'Date (wall clock)', pattern: new RegExp(`${B}Date${E}`, 'g') },
  { name: 'performance (wall clock)', pattern: new RegExp(`${B}performance${E}`, 'g') },
  {
    name: 'timer (setTimeout/setInterval/setImmediate/requestAnimationFrame/queueMicrotask)',
    pattern: new RegExp(`${B}(setTimeout|setInterval|setImmediate|requestAnimationFrame|queueMicrotask)${E}`, 'g'),
  },
  { name: 'DOM / global object access', pattern: new RegExp(`${B}(document|window|globalThis|self|navigator|localStorage|sessionStorage)${E}`, 'g') },
  { name: 'host API (process/crypto)', pattern: new RegExp(`${B}(process|crypto)${E}`, 'g') },
  { name: 'locale-dependent API (Intl/toLocale*/localeCompare)', pattern: new RegExp(`${B}(Intl|toLocale\\w*|localeCompare)${E}`, 'g') },
  { name: 'structuredClone (host API)', pattern: new RegExp(`${B}structuredClone${E}`, 'g') },
  { name: 'eval / Function constructor', pattern: new RegExp(`${B}(eval|Function)${E}`, 'g') },
  { name: 'require() (engine uses ES imports from ./ only)', pattern: new RegExp(`${B}require\\s*\\(`, 'g') },
  // A dynamic import whose argument is not a plain string literal; literal
  // specifiers are checked by the import rule below.
  { name: 'computed dynamic import()', pattern: new RegExp(`${B}import\\s*\\((?!\\s*['"])`, 'g') },
  // `**` is Math.pow, which is not required to be correctly rounded and
  // yields fractions for negative exponents; write explicit multiplication.
  { name: '** operator (use explicit multiplication)', pattern: /\*\*/g },
  // Float literals: 0.5, .5, 1e-3, 1E6. Lookbehind skips identifiers and hex
  // (0x9e37 contains "9e3"). Exponent forms are banned even when integral, to
  // keep "every quantity is an integer" obvious to the reader.
  { name: 'float literal', pattern: /(?<![\w.$])(\d[\d_]*\.\d|\.\d|\d[\d_]*(\.\d*)?[eE][+-]?\d)/g },
];

/**
 * Known, reviewed exceptions: "file:line" → reason. Keep this empty; if the
 * engine ever needs one, document why it is still deterministic.
 */
const ALLOW: Record<string, string> = {};

/**
 * Returns two views of `src`, both with the same line structure:
 * - `code`: comments and the contents of string/template literals replaced by
 *   spaces (template `${...}` expressions are kept, they are code);
 * - `noComments`: only comments blanked, strings kept (for import checks).
 */
function strip(src: string): { code: string; noComments: string } {
  let code = '';
  let noComments = '';
  // Stack of open contexts; a template literal pushes 'tpl', a `${` inside it
  // pushes a brace depth counter so we know when the expression ends.
  const stack: ({ kind: 'tpl' } | { kind: 'expr'; depth: number })[] = [];
  let i = 0;
  const blank = (c: string) => (c === '\n' ? '\n' : ' ');
  const emit = (c: string, keepInCode: boolean, keepInNoComments: boolean) => {
    code += keepInCode ? c : blank(c);
    noComments += keepInNoComments ? c : blank(c);
  };
  while (i < src.length) {
    const c = src[i]!;
    const top = stack[stack.length - 1];
    if (top?.kind === 'tpl') {
      // Inside a template literal's text.
      if (c === '\\') { emit(c, false, true); emit(src[i + 1] ?? '', false, true); i += 2; continue; }
      if (c === '`') { stack.pop(); emit(c, true, true); i++; continue; }
      if (c === '$' && src[i + 1] === '{') { stack.push({ kind: 'expr', depth: 0 }); emit('$', true, true); emit('{', true, true); i += 2; continue; }
      emit(c, false, true); i++; continue;
    }
    // Ordinary code (top level or inside a `${...}`).
    if (c === '/' && src[i + 1] === '/') {
      while (i < src.length && src[i] !== '\n') { emit(src[i]!, false, false); i++; }
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i + 2);
      const stop = end < 0 ? src.length : end + 2;
      while (i < stop) { emit(src[i]!, false, false); i++; }
      continue;
    }
    if (c === "'" || c === '"') {
      emit(c, true, true); i++;
      while (i < src.length && src[i] !== c && src[i] !== '\n') {
        if (src[i] === '\\') { emit(src[i]!, false, true); i++; }
        emit(src[i] ?? '', false, true); i++;
      }
      if (i < src.length) { emit(src[i]!, true, true); i++; }
      continue;
    }
    if (c === '`') { stack.push({ kind: 'tpl' }); emit(c, true, true); i++; continue; }
    if (top?.kind === 'expr') {
      if (c === '{') top.depth++;
      if (c === '}') {
        if (top.depth === 0) { stack.pop(); emit(c, true, true); i++; continue; }
        top.depth--;
      }
    }
    emit(c, true, true); i++;
  }
  return { code, noComments };
}

/**
 * Engine files may import only sibling engine modules ("./x.ts"). Anything
 * else (packages, node: builtins, ../web, ../cli) is a violation, including
 * `import type`: the engine must not even depend on UI or CLI types.
 * Returns [offset, specifier] for each bad import in `noComments`.
 */
function badImports(noComments: string): [number, string][] {
  const out: [number, string][] = [];
  for (const m of noComments.matchAll(/\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
    const spec = m[1]!;
    if (!(spec.startsWith('./') && !spec.includes('..'))) out.push([m.index!, spec]);
  }
  return out;
}

/** 1-based line number of `offset` in a text whose line starts are `starts`. */
function lineOf(starts: number[], offset: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid]! <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

/**
 * Checks one engine source file. `file` is the label used in messages and
 * allow-list keys (e.g. "engine/game.ts"). Returns one message per offending
 * line, `file:line: rule, rule\n    source`, in line order; [] when clean.
 */
export function checkSource(text: string, file: string): string[] {
  const { code, noComments } = strip(text);
  const starts = [0];
  for (let i = 0; i < code.length; i++) if (code[i] === '\n') starts.push(i + 1);
  const byLine = new Map<number, string[]>();
  const add = (offset: number, what: string) => {
    const line = lineOf(starts, offset);
    const list = byLine.get(line) ?? [];
    if (!list.includes(what)) list.push(what);
    byLine.set(line, list);
  };
  for (const r of RULES) for (const m of code.matchAll(r.pattern)) add(m.index!, r.name);
  for (const [offset, spec] of badImports(noComments)) add(offset, `import from outside engine/ ('${spec}')`);
  const srcLines = text.split('\n');
  const problems: string[] = [];
  for (const line of [...byLine.keys()].sort((a, b) => a - b)) {
    const where = `${file}:${line}`;
    if (ALLOW[where]) continue;
    problems.push(`${where}: ${byLine.get(line)!.join(', ')}\n    ${(srcLines[line - 1] ?? '').trim()}`);
  }
  return problems;
}

/** All .ts files under `dir`, recursively, as sorted paths relative to it (with '/'). */
function listTs(dir: string, prefix = ''): string[] {
  const out: string[] = [];
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix + ent.name;
    if (ent.isDirectory()) out.push(...listTs(join(dir, ent.name), rel + '/'));
    else if (ent.isFile() && ent.name.endsWith('.ts')) out.push(rel);
  }
  return out.sort();
}

function main(): void {
  const files = listTs(ENGINE_DIR);
  if (files.length === 0) {
    console.error(`check-engine: no .ts files found under ${ENGINE_DIR}`);
    process.exit(1);
  }
  const problems: string[] = [];
  for (const file of files) problems.push(...checkSource(readFileSync(join(ENGINE_DIR, file), 'utf8'), `engine/${file}`));
  if (problems.length > 0) {
    console.error(`check-engine: ${problems.length} violation(s) in engine/:\n` + problems.join('\n'));
    process.exit(1);
  }
  console.log(`check-engine: ${files.length} engine files clean`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href.toLowerCase() === import.meta.url.toLowerCase()) main();
