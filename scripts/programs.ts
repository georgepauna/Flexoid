// The programs that `npm test` and `npm run native` run: a test, or an area of the comparison, bundled with only what it needs of
// src/. The same program gives the same answer, so an answer is kept until the program is another one: a new clip changes no
// program that a coat is tested with. What a program is said not to need is not taken on trust: it is cut out of it, and
// throws as soon as anything is asked of it.
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync } from 'node:fs';
import { availableParallelism, cpus, freemem } from 'node:os';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build, type Plugin } from 'esbuild';

/** (as the disk has it: a program has its own place in it, and one started from `d:` is to be the same as one from `D:`) */
export const ROOT = realpathSync.native(fileURLToPath(new URL('..', import.meta.url)));
export const at = (p: string): string => resolve(ROOT, p);
export const sha = (...of: (string | Uint8Array)[]): string => of.reduce((h, x) => h.update(x), createHash('sha256')).digest('hex');
const rel = (p: string): string => relative(ROOT, p).replaceAll('\\', '/');

/** The files whose only business is to bring others, a line each: everything there is to wear, and every species. */
export const LISTS = { parts: 'src/parts/all.ts', species: 'src/animals/species/index.ts' } as const;
const BRINGS = /^import '\.\/(\w+)';/;
/** What such a file brings, in its order. */
export const brought = (list: keyof typeof LISTS): string[] => readFileSync(at(LISTS[list]), 'utf8').split('\n').flatMap((l) => BRINGS.exec(l)?.[1] ?? []);

export interface Of {
  /** Files of src/, or folders of it, that the program has to do without. */
  without?: string[];
  /** Of these lists only so much (and what that imports itself); all of it where nothing is said. */
  only?: Partial<Record<keyof typeof LISTS, string[]>>;
  /** Files that are written here and not on the disk, by the name others import them by; they stand in tests/. */
  written?: Record<string, string>;
  /** What a file of tests/ gets in place of a package. */
  instead?: Record<string, string>;
  /** Text ahead of everything else. */
  ahead?: string;
  /** Packages stay outside (they are those of package-lock.json then), or are in it as well. */
  packages?: 'external' | 'bundle';
  external?: string[];
  /** Where it is going to lie, for a map from there to the sources. */
  to?: string;
  /** Leave out what nothing uses. Not where the program stands for the files themselves: what is left out could fail as it loads. */
  shake?: boolean;
}

const cutOut = ({ without = [], only = {}, written = {}, instead = {} }: Of): Plugin => ({
  name: 'cut-out',
  setup(b) {
    const cut = (p: string) => without.some((w) => p === w || p.startsWith(`${w}/`));
    b.onResolve({ filter: /.*/ }, (a) => (Object.hasOwn(written, a.path) ? { path: a.path, namespace: 'written' }
      : Object.hasOwn(instead, a.path) && (a.namespace === 'written' || rel(a.importer).startsWith('tests/')) ? { path: at(instead[a.path]) } : undefined));
    b.onLoad({ filter: /.*/, namespace: 'written' }, (a) => ({ contents: written[a.path], loader: 'ts', resolveDir: at('tests') }));
    // (as a module of the old kind, whose names are looked up when they are used and not before)
    b.onLoad({ filter: /.*/, namespace: 'cut' }, (a) => ({
      contents: `const asked = new Proxy(Object.create(null), { get(_, k) { globalThis.__cut = '${a.path}'; throw new Error('${a.path} was cut out of this program (scripts/programs.ts), and ' + String(k) + ' of it is asked for'); } });
module.exports = new Proxy({}, { getPrototypeOf: () => asked });`,
      loader: 'js',
    }));
    b.onResolve({ filter: /^\.\.?\// }, (a) => {
      if (!without.length || a.kind === 'entry-point' || a.namespace !== 'file') return;
      const p = rel(resolve(a.resolveDir, a.path)), file = [`${p}.ts`, `${p}/index.ts`].find(cut);
      return file ? { path: file.replace(/\.ts$/, '.cjs'), namespace: 'cut' } : undefined;
    });
    b.onLoad({ filter: /\.ts$/ }, (a) => {
      const p = rel(a.path), list = (Object.keys(LISTS) as (keyof typeof LISTS)[]).find((k) => LISTS[k] === p), some = list && only[list];
      const text = readFileSync(a.path, 'utf8');
      if (some) return { contents: text.split('\n').filter((l) => !BRINGS.test(l) || some.includes(BRINGS.exec(l)![1])).join('\n'), loader: 'ts' };
      // (a file goes on finding what is beside it)
      return /import\.meta\.url|__dirname/.test(text) ? { contents: text.replaceAll('import.meta.url', JSON.stringify(pathToFileURL(a.path).href)).replaceAll('__dirname', JSON.stringify(dirname(a.path))), loader: 'ts' } : undefined;
    });
  },
});

/** The text of a program, and those of its files that go to the disk or start something, which nobody here can see. */
export async function program(entry: string, of: Of = {}): Promise<{ text: string; map: string; reaches: string[]; files: string[] }> {
  const r = await build({
    entryPoints: [Object.hasOwn(of.written ?? {}, entry) ? entry : at(entry)], bundle: true, write: false, metafile: true, platform: 'node', format: 'esm', target: 'node24', logLevel: 'warning', absWorkingDir: ROOT,
    ...(of.to ? { outfile: of.to, sourcemap: 'external', sourcesContent: false } as const : {}),
    packages: of.packages ?? 'external', external: of.external, treeShaking: of.shake ?? false, plugins: [cutOut(of)],
    // (`**` is no call and could not be given another `pow`)
    ...(of.ahead ? { banner: { js: of.ahead }, supported: { 'exponent-operator': false } } : {}),
  });
  const reaches = Object.entries(r.metafile.inputs).filter(([, f]) => f.imports.some((i) => i.external && /^(node:)?(fs|child_process)\b/.test(i.path))).map(([p]) => p);
  const file = (end: string) => r.outputFiles.find((f) => f.path.endsWith('.map') === (end === '.map'))?.text ?? '';
  return { text: file(''), map: file('.map'), reaches, files: Object.keys(r.metafile.inputs).filter((f) => !f.startsWith('written:') && !f.startsWith('cut:')) };
}

/** So many processes at a time, whoever else is at work on this computer; and more only while its cores idle. */
export const FEW = Math.min(8, Math.max(2, availableParallelism() >> 1));
const MOST = (): number => Math.max(FEW, Math.min(Math.ceil(availableParallelism() * 0.8), Math.floor(freemem() / 6e8)));
const spent = () => cpus().reduce((of, { times: t }) => ({ idle: of.idle + t.idle, all: of.all + t.idle + t.user + t.sys + t.nice + t.irq }), { idle: 0, all: 0 });
/** How many processors had nothing to do since it was last asked. */
let last = spent();
function idle(): number {
  const now = spent(), all = now.all - last.all, n = all > 0 ? ((now.idle - last.idle) / all) * availableParallelism() : 0;
  last = now;
  return n;
}
/** How many processes there is room for from now on, for a run that has to know beforehand. */
export async function roomNow(): Promise<number> {
  idle(), await new Promise((done) => setTimeout(done, 1000));
  return Math.max(FEW, Math.min(MOST(), Math.floor(idle()) - 2));
}
/** A queue of jobs that start processes, what takes longest first. With `many` it is that many at a time. */
export function queueOf(many?: number): <T>(long: number, job: () => Promise<T>) => Promise<T> {
  const waiting: { long: number; go: () => Promise<void> }[] = [];
  let busy = 0, more = 0, watch: NodeJS.Timeout | undefined;
  const next = (): void => {
    while (waiting.length && (many ? busy < many : busy < FEW || (more > 0 && busy < MOST()))) {
      if (busy >= FEW) more--;
      busy++, void waiting.shift()!.go().finally(() => { busy--, next(); });
    }
    // (two are left for whoever wants something next)
    if (!many && waiting.length && !watch) idle(), watch = setInterval(() => { more = Math.floor(idle()) - 2; if (waiting.length) next(); else clearInterval(watch), (watch = undefined); }, 1500);
  };
  return (long, job) => new Promise((done, fail) => {
    const i = waiting.findIndex((q) => q.long < long);
    waiting.splice(i < 0 ? waiting.length : i, 0, { long, go: () => job().then(done, fail) });
    setImmediate(next);
  });
}

/** Runs all of them, so many at a time, each as soon as there is room. */
export async function pooled<T>(jobs: (() => Promise<T>)[], many: number): Promise<T[]> {
  const out: T[] = Array(jobs.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(many, jobs.length) }, async () => { while (next < jobs.length) { const i = next++; out[i] = await jobs[i](); } }));
  return out;
}
