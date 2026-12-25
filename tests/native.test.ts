import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { listed, order } from '../native/order';
import { speechOf } from '../src/expression';

// `native/src` is this library in C++, by hand, file for file. What it makes is held to Node by `npm run native`; here only that
// nothing was forgotten there, which needs no compiler.

/** What has no file of its own in C++, and why. */
const APART: Record<string, string> = {
  'index.ts': 'what native/include/flexoid.h is there', 'node.ts': 'a canvas for Node', 'worker.ts': 'a thread is the game\'s there',
  'parts/all.ts': 'leaves.txt', 'props/index.ts': 'leaves.txt', 'animals/index.ts': 'leaves.txt', 'animals/species/index.ts': 'leaves.txt', 'animals/wardrobe/index.ts': 'leaves.txt',
};
const read = (f: string): string => readFileSync(f, 'utf8');

describe('the library in C++', () => {
  it('has a file for every file of src', () => {
    const files = (readdirSync('src', { recursive: true, encoding: 'utf8' }) as string[]).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(300);
    expect(files.filter((f) => !APART[f] && !['.cpp', '.h'].some((e) => existsSync(`native/src/${f.slice(0, -3)}${e}`)))).toEqual([]);
  });
  it('brings the same parts, things and animals, in the order JavaScript comes to them', async () => {
    const leaves = listed();
    expect(leaves).toEqual(await order());      // (after a new file: npx tsx native/order.ts --write)
    expect(leaves.length).toBeGreaterThan(170);
    for (const l of leaves) expect(read(`native/src/${l}.cpp`), l).toContain(`void bring_${l.replaceAll('/', '_')}()`);
  });
  it('has every id that is registered here', () => {
    // (an id is a word in quotes on both sides, so a part, a clip or a thing that is only here is one the C++ never says)
    const said = new Set([...(readdirSync('native/src', { recursive: true, encoding: 'utf8' }) as string[]).filter((f) => /\.(cpp|h)$/.test(f)).map((f) => read(`native/src/${f}`)).join('\n').matchAll(/"([^"\\\n]*)"/g)].map((m) => m[1]));
    const ids = ['configs', 'parts', 'clips', 'props', 'animals'].flatMap((a) => read(`tests/fingerprints/${a}.txt`).split(/\r?\n/).filter((l) => l && l[0] !== '#').map((l) => l.split(':')[0].trim().split(' ')).flatMap((w) => (a === 'parts' || a === 'clips' ? [w[1]] : a === 'props' || a === 'animals' ? [w[0]] : [])));
    expect(ids.length).toBeGreaterThan(2000);
    expect([...new Set(ids)].filter((id) => !said.has(id))).toEqual([]);
  });
  it('says a letter with a mark as the letter', () => {
    const lens = (t: string) => speechOf(t).sounds.map((s) => [s.open, s.len]);
    expect(lens('Où est l’élève')).toEqual(lens('Ou est l’eleve'));
    // (two in a row stay two: only the plain ones are one long sound)
    expect(lens('créé').length).toBeGreaterThanOrEqual(lens('cree').length);
  });
});
