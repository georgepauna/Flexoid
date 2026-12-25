// What the areas motion, hands, words, definitions and three are written with (native/src/test/notes.h has the same for the C++): a job
// notes numbers and words under a key, and each key becomes a hash in the job's line. And how their lines are made:
//
//   npx tsx native/test/motion.ts [processes] [--match REGEX]     Node's lines, once and again when src/ changes, into native/build-port/node:
//                                                                 all of them, or only those whose name matches, beside what is there
//   python native/port.py check motion --match '^clip ' --as NAME --jobs 2         (`dump`: and the first number that differs)
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import { hash } from '../../scripts/dev/hash';

/** Numbers and words as they come, each kind in its order, taken at once: a bone that is noted may turn on. Nothing at all is 1e9, and -0 is 0. */
export class Log {
  private numbers: number[] = [];
  private words: string[] = [];
  add(...all: unknown[]): this {
    for (const what of all) this.take(what);
    return this;
  }
  private take(what: unknown): void {
    if (what == null) this.numbers.push(1e9);
    else if (typeof what === 'number' || typeof what === 'boolean') this.numbers.push(Number(what) || (what === what ? 0 : NaN));
    else if (typeof what === 'string') this.words.push(what);
    else if (what instanceof Log) this.take(what.numbers), this.take(what.words);
    else if (typeof what === 'object' && 'toArray' in what) this.take((what as { toArray(): number[] }).toArray());
    else if (typeof what === 'object' && Symbol.iterator in what) for (const x of what as Iterable<unknown>) this.take(x);
    else throw new Error(`cannot be noted: ${JSON.stringify(what)}`);
  }
  hash(): string { return hash(this.numbers, this.words.join('\n')); }
}
/** What a job comes to. */
export class Notes {
  readonly of: [string, string][] = [];
  say(key: string, ...what: unknown[]): void { this.of.push([key, new Log().add(...what).hash()]); }
}
/** A line, and what fills it. */
export type Job = [name: string, make: (to: Notes) => void | Promise<void>];

/** Why it is refused. */
export const refusal = (f: () => void): string => { try { f(); return 'nothing'; } catch (e) { return (e as Error).message; } };
/** One of them by chance. */
export const pick = <T>(r: () => number, all: readonly T[]): T => all[Math.floor(r() * all.length)];
/** Whether a chance of so much came. */
export const comes = (r: () => number, much: number): boolean => r() < much;

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
/** JSON with the names of each object in order but for the parts, which lie over each other as they stand, and without what is empty. */
function inOrder(v: Json, stay = false): string {
  if (Array.isArray(v)) return `[${v.map((x) => inOrder(x)).join()}]`;
  if (!v || typeof v !== 'object') return JSON.stringify(v);
  return `{${(stay ? Object.keys(v) : Object.keys(v).sort()).map((k) => [k, inOrder(v[k], k === 'parts')]).filter(([, x]) => x !== '{}').map(([k, x]) => `${k}:${x}`).join()}}`;
}
export const ordered = (v: unknown): string => inOrder(JSON.parse(JSON.stringify(v)));

// ---- running -----------------------------------------------------------------------------------------------------------------
const OUT = 'native/build-port/node', args = process.argv.slice(2), after = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
/** Some of the lines, each after the number of its job, as scripts/dev/fingerprints.ts writes them. */
async function make(jobs: Job[], nth: number, shares: number, only: Set<number> | null, match: RegExp | null): Promise<void> {
  let k = 0;
  for (const [i, [name, fill]] of jobs.entries()) {
    if ((only && !only.has(i)) || (match && !match.test(name)) || k++ % shares !== nth) continue;
    const to = new Notes();
    await fill(to);
    process.stdout.write(`${i}\t${name} ${to.of.map(([key, h]) => `${key}:${h}`).join(' ')}\n`);
  }
}
async function run(area: string): Promise<void> {
  const { build } = await import('esbuild'), many = Number(args.find((a) => /^\d+$/.test(a)) ?? 4), match = after('--match'), there = `${OUT}/${area}.jobs`;
  fs.mkdirSync(OUT, { recursive: true });
  await build({
    entryPoints: [`native/test/${area}.ts`], bundle: true, platform: 'node', format: 'esm', target: 'node24', outfile: `${OUT}/${area}.mjs`, external: ['esbuild'], logLevel: 'warning',
    supported: { 'exponent-operator': false },
    // (that of native/ has a `three` of its own)
    tsconfig: 'tsconfig.json',
    banner: { js: `{\n${fs.readFileSync('scripts/dev/pow.mjs', 'utf8')}}\nimport { createRequire as requireOf } from 'node:module';\nconst require = requireOf(import.meta.url);` },
  });
  const t0 = performance.now(), nameOf = (l: string) => l.slice(l.indexOf('\t') + 1).split(/ \S+:[0-9a-f]{12}/)[0];
  const made = (await Promise.all(Array.from({ length: many }, (_, i) => new Promise<string>((done, fail) => {
    const p = spawn(process.execPath, [`${OUT}/${area}.mjs`, area, '--share', `${i}/${many}`, ...(match ? ['--match', match] : [])], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
    // (a program without a window is kept on the slow cores otherwise)
    try { if (p.pid) os.setPriority(p.pid, os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch { /* then slowly */ }
    let said = '';
    p.stdout.setEncoding('utf8').on('data', (d: string) => (said += d));
    p.on('close', (code) => (code ? fail(new Error(`share ${i} ended with ${code}`)) : done(said)));
  })))).join('').split('\n').filter(Boolean);
  // (by its name, not its number: that is another one as soon as somebody puts a job before it)
  const all = new Map((match && fs.existsSync(there) ? fs.readFileSync(there, 'utf8').split('\n').filter(Boolean) : []).map((l) => [nameOf(l), l]));
  for (const l of made) all.set(nameOf(l), l);
  const lines = [...all.values()].sort((a, b) => parseInt(a) - parseInt(b));
  for (const [file, text] of [[there, lines], [`${OUT}/${area}.txt`, lines.map((l) => l.slice(l.indexOf('\t') + 1))]] as const) fs.writeFileSync(`${file}.${process.pid}`, `${text.join('\n')}\n`), fs.renameSync(`${file}.${process.pid}`, file);
  console.log(`${area}: ${made.length} lines made in ${((performance.now() - t0) / 1000).toFixed(0)} s, ${lines.length} there`);
}
/** What an area's file ends with. */
export function area(name: string, jobs: () => Job[]): void {
  const share = after('--share')?.split('/').map(Number);
  (share ? make(jobs(), share[0], share[1], after('--only') ? new Set(after('--only')!.split(',').map(Number)) : null, after('--match') ? new RegExp(after('--match')!) : null) : run(name)).catch((e: Error) => { console.error(e.message); process.exit(2); });
}
