// Static determinism guard for engine/.
//
// The simulation must give bit-identical results on every JS engine, so the
// files in engine/ may not touch anything nondeterministic or platform-bound.
// This script scans engine/*.ts line by line and fails (exit 1) listing
// file:line for every violation. Usage: npx tsx cli/check-engine.ts
//
// It is a deliberately simple lexical check, not a type-aware linter:
// comments and string contents are blanked first so prose such as
// "0.3 kW" or "no Math.random" does not trigger a rule. Regex literals are
// not understood; the engine has none, keep it that way or extend `strip`.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ENGINE_DIR = join(import.meta.dirname, '..', 'engine');

interface Rule {
  name: string;
  /** Tested against code with comments AND string contents blanked. */
  pattern: RegExp;
}

const RULES: Rule[] = [
  { name: 'Math.random (use engine/rng.ts)', pattern: /\bMath\s*\.\s*random\b/ },
  { name: 'Date (wall clock)', pattern: /\bDate\b/ },
  { name: 'performance (wall clock)', pattern: /\bperformance\b/ },
  { name: 'timer (setTimeout/setInterval/setImmediate/requestAnimationFrame)', pattern: /\b(setTimeout|setInterval|setImmediate|requestAnimationFrame)\b/ },
  // Transcendental functions are not required to be correctly rounded, so
  // results differ between engines. Math.sqrt is exact and allowed.
  {
    name: 'engine-dependent Math function',
    pattern: /\bMath\s*\.\s*(sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|asinh|acosh|atanh|exp|expm1|log|log1p|log2|log10|pow|hypot|cbrt)\b/,
  },
  { name: 'DOM access (document/window)', pattern: /\b(document|window|globalThis)\b/ },
  { name: 'require() (engine uses ES imports from ./ only)', pattern: /\brequire\s*\(/ },
  // Float literals: 0.5, .5, 1e-3, 1E6. Lookbehind skips identifiers and hex
  // (0x9e37 contains "9e3"). Exponent forms are banned even when integral, to
  // keep "every quantity is an integer" obvious to the reader.
  { name: 'float literal', pattern: /(?<![\w.$])(\d[\d_]*\.\d|\.\d|\d[\d_]*(\.\d*)?[eE][+-]?\d)/ },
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
 */
function badImport(line: string): string | null {
  const m = /\b(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/.exec(line);
  if (!m) return null;
  const spec = m[1]!;
  return spec.startsWith('./') && !spec.includes('..') ? null : spec;
}

const problems: string[] = [];
const files = readdirSync(ENGINE_DIR).filter((f) => f.endsWith('.ts')).sort();
for (const file of files) {
  const { code, noComments } = strip(readFileSync(join(ENGINE_DIR, file), 'utf8'));
  const codeLines = code.split('\n');
  const importLines = noComments.split('\n');
  codeLines.forEach((line, idx) => {
    const where = `engine/${file}:${idx + 1}`;
    const found: string[] = [];
    for (const r of RULES) if (r.pattern.test(line)) found.push(r.name);
    const spec = badImport(importLines[idx] ?? '');
    if (spec) found.push(`import from outside engine/ ('${spec}')`);
    if (found.length === 0) return;
    if (ALLOW[where]) return;
    problems.push(`${where}: ${found.join(', ')}\n    ${(importLines[idx] ?? '').trim()}`);
  });
}

if (problems.length > 0) {
  console.error(`check-engine: ${problems.length} violation(s) in engine/:\n` + problems.join('\n'));
  process.exit(1);
}
console.log(`check-engine: ${files.length} engine files clean`);
