import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { speechOf } from '../src/expression';
import { hash } from '../scripts/dev/hash';
import { bytesOf, textOf } from '../native/stand/host';
import { hash as ownHash } from '../native/stand/hash';

// what stays in the browser, or has a version of its own in the C++ (`OWN` in scripts/native.ts)
const APART = new Set(['host.ts', 'studio.ts', 'ink.ts', 'cull.ts', 'hologram.ts', 'paint.ts', 'export.ts', 'node.ts', 'worker.ts', 'play.ts', 'index.ts', 'game/lend.ts', 'game/serve.ts', 'animals/export.ts', 'animals/index.ts']);
const sources = (readdirSync('src', { recursive: true, encoding: 'utf8' }) as string[]).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.ts') && !APART.has(f));

describe('what the C++ is made from', () => {
  it('uses nothing that only a browser or JavaScript has', () => {
    const NOT: [RegExp, string, RegExp?][] = [
      [/\bMath\.random\b|\bperformance\.now\b|\bDate\.now\b|\bnew Date\b/, 'a clock or dice: src/host.ts has them'],
      [/\bqueueMicrotask\(|\bsetTimeout\(|\bnew Promise\b|\bPromise\.(resolve|all)\b|\bawait\b/, 'something done later: src/host.ts'],
      [/\bnew (Proxy|DataView|TextEncoder|TextDecoder)\b|\.normalize\('NF/, 'what the C++ has no version of'],
      [/\bfunction ?\*|^\s*((private|protected|static|override|public) )*\*\w+\(|\byield\*? /, 'a generator: give a list'],
      [/\[\] & \{/, 'a list with a field on it: a Map beside it'],
      [/\bc\.worn\b/, 'asks what is worn without noting it in C++: c.wears(slot)', /^(?!animals)/],
    ];
    const found: string[] = [];
    for (const f of sources) readFileSync(`src/${f}`, 'utf8').split('\n').forEach((l, i) => {
      if (/^\s*(\*|\/\/|\/\*)/.test(l)) return;
      // (what stands in quotes or after two strokes is said, not done)
      const code = l.replace(/'(\\.|[^'\\])*'|"(\\.|[^"\\])*"/g, "''").replace(/\/\/.*$/, '');
      for (const [what, why, where] of NOT) if (what.test(code) && (!where || where.test(f))) found.push(`src/${f}:${i + 1}: ${why}`);
    });
    expect(sources.length).toBeGreaterThan(300);
    expect(found).toEqual([]);
  });
  it('hashes and writes text as Node does', () => {
    for (let n = 0; n < 200; n += 7) {
      const bytes = new Uint8Array(n).map((_, i) => (i * 37 + n) & 255), numbers = Array.from({ length: n % 50 }, (_, i) => i / 7 - n), text = 'é€😀a'.repeat(n % 30) + n;
      expect(ownHash(bytes, text, numbers, bytes.subarray(3))).toBe(hash(bytes, text, numbers, bytes.subarray(3)));
      expect(textOf(bytesOf(text))).toBe(text);
    }
  });
  it('says a letter with a mark as the letter', () => {
    const lens = (t: string) => speechOf(t).sounds.map((s) => [s.open, s.len]);
    expect(lens('Où est l’élève')).toEqual(lens('Ou est l’eleve'));
    // (two in a row stay two: only the plain ones are one long sound)
    expect(lens('créé').length).toBeGreaterThanOrEqual(lens('cree').length);
  });
});
