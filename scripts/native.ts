// The library in C++ (native/src, by hand) built, and held to what Node makes of src/, line by line: the areas of
// tests/fingerprints, and those of native/test, which look further into what these only touch.
// Node is given the C++'s `pow` for it (scripts/dev/pow.mjs): its own is the operating system's.
//   npm run native                      all of it, every area
//   npm run native -- props people      those areas alone; `door` is what a C++ game is given (native/include)
//   npm run native -- --made            what was built last, only asked again
//   npm run native -- --again           with nothing kept of the last time
//   npm run native -- --jobs 6          so many processes; unless said, eight, and more only while cores idle
//   npm run native -- deep --for 480    begins nothing more after so many seconds: said again, it goes on from there (it ends with 75 until it is through)
// What a program made is kept as long as it is the same program. So that it is, each has only what it needs in it
// (scripts/programs.ts): Node one for an area, and for the garments one for each file of src/parts; the C++ `still`, which has
// neither clips nor animals in it, and `prints` for all else (native/CMakeLists.txt). Every line is compared every time.
// It needs a compiler with C++20 and CMake. Which compiler is CMake's to choose, or that of CMAKE_GENERATOR and CXX, with a
// folder of its own in NATIVE_BUILD (native/build if nothing is said). While writing, native/port.py is quicker: one file, one thing.
import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import fullSpeed from '../tests/fullspeed';
import { at, brought, FEW, type Of, pooled, program, queueOf, sha } from './programs';

const build = at(process.env.NATIVE_BUILD ?? 'native/build'), node = `${build}/node`;
const prints = readdirSync(at('tests/fingerprints')).map((f) => f.replace('.txt', '')), own = ['three', 'definitions', 'words', 'motion', 'hands', 'played', 'world', 'export', 'facets', 'deep'], known = [...prints, ...own, 'door'];
const args = process.argv.slice(2), after = args.includes('--jobs') ? args[args.indexOf('--jobs') + 1] : undefined, areas = args.filter((a) => known.includes(a)), again = args.includes('--again'), only = args.includes('--for') ? args[args.indexOf('--for') + 1] : undefined;
const wrong = args.filter((a) => a !== '--made' && a !== '--again' && a !== '--jobs' && a !== after && a !== '--for' && a !== only && !known.includes(a));
if (wrong.length) console.error(`${wrong.join(', ')}: no such area (${known.join(', ')})`), process.exit(1);
const t0 = performance.now(), since = (from = t0) => `${((performance.now() - from) / 1000).toFixed(0)} s`;

// ---- processes ---------------------------------------------------------------------------------------------------------------
const going = new Set<ChildProcess>();
process.on('exit', () => { for (const p of going) p.kill(); });
const slow = fullSpeed();
const run = (what: string, args: string[], env?: Record<string, string>): Promise<{ code: number; said: string; why: string; seconds: number }> => new Promise((done, fail) => {
  const from = performance.now(), p = spawn(what, args, { cwd: at('.'), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true, env: { ...process.env, ...env } });
  going.add(p);
  let said = '', why = '';
  p.stdout.setEncoding('utf8').on('data', (d: string) => (said += d)), p.stderr.setEncoding('utf8').on('data', (d: string) => (why += d));
  p.on('error', fail).on('close', (code) => { going.delete(p); done({ code: code ?? 2, said, why, seconds: (performance.now() - from) / 1000 }); });
});
const step = async (name: string, what: string, args: string[]): Promise<void> => {
  // (Microsoft's compiler would start one of itself for every core)
  const { code, said, why, seconds } = await run(what, args, { _CL_: `/MP${FEW}` });
  console.log(`${name}: ${code ? 'failed after ' : ''}${seconds.toFixed(1)} s`);
  if (!code) return;
  // (what went wrong first: many files are compiled at once, and what the others say comes after it)
  const all = `${said}${why}`.split('\n'), wrong = all.filter((l) => /\b(error|fatal)\b/i.test(l));
  console.error([...new Set(wrong)].slice(0, 40).concat('---', all.slice(-20)).join('\n')), process.exit(1);
};
/** One queue for both sides of every area, what takes longest first (and `played` before all, whose sides wait for each other): no core waits for the last share of an area. */
const queued = queueOf(after ? Number(after) : undefined);

// ---- what each area needs ------------------------------------------------------------------------------------------------------
const BEASTS = 'src/animals', MOVES = ['src/anim/clips.ts', 'src/world'], PEOPLE = ['src/Flexoid.ts', 'src/presets.ts', 'src/random.ts', 'src/game', ...MOVES];
const NEEDS: Record<string, Of> = {
  maths: { without: [BEASTS, 'src/Flexoid.ts', 'src/presets.ts', 'src/parts/types.ts', 'src/props', ...MOVES], only: { parts: [] } },
  tiles: { without: [BEASTS, 'src/props', ...PEOPLE], only: { parts: [] } },
  props: { without: [BEASTS, ...PEOPLE], only: { parts: [] } },
  animals: { without: ['src/props', ...PEOPLE], only: { parts: [] } },
  clips: { without: [BEASTS, 'src/world'] },
  people: { without: [BEASTS, ...MOVES] },
  parts: { without: [BEASTS, 'src/presets.ts', 'src/random.ts', ...MOVES] },
  deep: { without: [BEASTS, 'src/presets.ts', 'src/random.ts', ...MOVES] },
  chance: { without: MOVES },
};
/** The areas `still` can say as well as `prints`. */
const STILL = ['maths', 'tiles', 'props', 'people', 'parts', 'deep'];
/** What the outfits of `deep` are made of (native/test/deep.ts): the first files' clothes, which every garment is worn with. */
const FIRST = ['hair', 'beards', 'hats', 'glasses', 'tops', 'bottoms', 'boots', 'gloves', 'capes', 'neck', 'back', 'gear', 'historic', 'modern', 'everyday'];
const AHEAD = `{\n${readFileSync(at('scripts/dev/pow.mjs'), 'utf8')}}\nimport { createRequire as requireOf } from 'node:module';\nconst require = requireOf(import.meta.url);`;
const entry = (area: string): string => (prints.includes(area) ? 'scripts/dev/fingerprints.ts' : `native/test/${area}.ts`);
const bundled = async (area: string, of: Of = {}): Promise<string> => (await program(entry(area), { ...NEEDS[area], ...of, ahead: AHEAD, packages: 'bundle', external: ['esbuild'], shake: true })).text;

/** Lines that are made together, by one side: a garment's by the file it is from. */
interface Batch { name: string; text: string; args: string[] }
/** Which parts each file of parts brings, by asking the list of them after every file. */
async function partsBy(): Promise<[string, string[]][]> {
  const names = brought('parts'), mark = (f: string) => `import { listParts, SLOTS } from '../src/parts/types'; const g = globalThis; g.__seen ??= new Set();
(g.__parts ??= []).push(['${f}', SLOTS.flatMap((s) => listParts(s).map((p) => s + ' ' + p.id)).filter((p) => !g.__seen.has(p) && g.__seen.add(p))]);`;
  const { text } = await program('index.ts', { packages: 'bundle', written: { 'index.ts': names.map((f) => `import '../src/parts/${f}'; import 'after ${f}';`).join('\n'), ...Object.fromEntries(names.map((f) => [`after ${f}`, mark(f)])) } });
  writeFileSync(`${node}/parts-by-file.mjs`, text);
  await import(pathToFileURL(`${node}/parts-by-file.mjs`).href);
  return (globalThis as unknown as { __parts: [string, string[]][] }).__parts.filter(([, of]) => of.length);
}
async function batches(area: string): Promise<Batch[]> {
  if (area !== 'deep' && area !== 'parts') return [{ name: area, text: await bundled(area), args: [] }];
  const of = (await parts).map(([file, ids]) => async (): Promise<Batch> => ({ name: `${area}-${file}`, text: await bundled(area, { only: { parts: [...(area === 'deep' ? FIRST : []), file, 'about'] } }), args: ['--match', `^(?:${ids.join('|')}) `] }));
  if (area === 'deep') of.push(async () => ({ name: 'deep-props', text: await bundled(area, { only: { parts: [] } }), args: ['--match', '^prop '] }));
  return pooled(of, 8);
}

// ---- what a side makes -----------------------------------------------------------------------------------------------------------
interface Kept { key: string; seconds: number }
/** `left`: there was no time for all of it (`--for`). */
interface Made { lines: string[]; failed: string; seconds: number; left?: boolean }
async function made(name: string, key: string, what: string, how: (nth: number, of: number) => string[], first = false): Promise<Made> {
  const file = `${node}/kept/${name}.txt`, was: Kept | null = existsSync(`${file}.of`) ? (JSON.parse(readFileSync(`${file}.of`, 'utf8')) as Kept) : null;
  if (!again && was?.key === key) return { lines: readFileSync(file, 'utf8').split('\n').filter(Boolean), failed: '', seconds: 0 };
  const long = was?.seconds ?? 200, shares = Math.max(1, Math.min(64, Math.round(long / (what === process.execPath ? 45 : 15))));
  // (each share is kept by itself until all of them are there: a run that ends before that is gone on with)
  const mine = (i: number) => `${file}.${i}-${shares}`, all: Awaited<ReturnType<typeof run>>[] = [];
  await Promise.all(Array.from({ length: shares }, (_, i) => queued(first ? Infinity : long / shares, async () => {
    const had = !again && existsSync(mine(i)) ? (JSON.parse(readFileSync(mine(i), 'utf8')) as { key: string; one: (typeof all)[number] }) : null;
    if (had?.key === key) return void (all[i] = had.one);
    if (only && performance.now() - t0 > Number(only) * 1000) return;
    all[i] = await run(what, how(i, shares));
    if (!all[i].code) writeFileSync(mine(i), JSON.stringify({ key, one: all[i] }));
  })));
  for (let i = 0; i < shares; i++) if (!all[i]) return { lines: [], failed: '', seconds: 0, left: true };
  const failed = all.flatMap(({ code, why }, i) => (code ? [`${name}, share ${i} of ${shares} ended with ${code}: ${why.trim().split('\n').slice(-3).join(' ')}`] : [])).join('\n'), seconds = all.reduce((s, a) => s + a.seconds, 0);
  const lines = all.flatMap(({ said }) => said.split(/\r?\n/)).filter((l) => l.includes('\t')).sort((a, b) => parseInt(a) - parseInt(b)).map((l) => l.slice(l.indexOf('\t') + 1));
  writeFileSync(file, `${lines.join('\n')}\n`), writeFileSync(`${file}.of`, JSON.stringify({ key: failed ? '' : key, seconds }));
  for (let i = 0; i < shares; i++) rmSync(mine(i), { force: true });
  return { lines, failed, seconds };
}

/** The lines of an area by their names, each with its hashes by what they are of. */
type Lines = Map<string, Map<string, string>>;
const HASH = / (\S+):([0-9a-f]{12})(?= |$)/g, nameOf = (l: string) => l.slice(0, / \S+:[0-9a-f]{12}(?= |$)/.exec(l)?.index ?? l.length);
const read = (lines: string[]): Lines => new Map(lines.map((l) => [nameOf(l), new Map([...l.matchAll(HASH)].map((m) => [m[1], m[2]]))]));
const other: string[] = [], left: string[] = [], exe = (name: string): string => `${build}/bin/${name}${process.platform === 'win32' ? '.exe' : ''}`;

async function door(): Promise<void> {
  const text = await bundled('door'), program = `${node}/door.mjs`;
  writeFileSync(program, text);
  const say = async (name: string, key: () => string, what: string, args: string[], first?: Promise<void>): Promise<{ code: number; why: string }> => {
    await first;
    const file = `${node}/${name}.txt`, of = `${node}/kept/${name}.of`, k = key();
    if (!again && existsSync(file) && existsSync(of) && readFileSync(of, 'utf8') === k) return { code: 0, why: '' };
    const { code, said, why } = await queued(30, () => run(what, args));
    writeFileSync(file, said), writeFileSync(of, code ? '' : k);
    return { code, why };
  };
  const [a, b] = await Promise.all([say('door', () => sha(process.version, text), process.execPath, [program]), say('door-cpp', () => sha(readFileSync(exe('door'))), exe('door'), [], ready)]);
  const held = await run(process.execPath, [program, `${node}/door.txt`, `${node}/door-cpp.txt`]);
  if (a.code || b.code || held.code) other.push('door');
  console.log(`door: ${`${held.said}${held.why}`.trim().replace(/^door: /, '')}${a.code ? ` (Node ended with ${a.code}: ${a.why.trim()})` : ''}${b.code ? ` (the C++ ended with ${b.code}: ${b.why.trim()})` : ''}`);
}
async function compared(area: string): Promise<void> {
  if (area === 'door') return door();
  const cppSide = async (name = `${area}-cpp`, beside = ''): Promise<Made> => {
    await ready;
    const which = STILL.includes(area) && existsSync(exe('still')) ? 'still' : 'prints';
    return made(name, sha(which, digest(which), beside), exe(which), (i, of) => [area, String(i), String(of)], !!beside);
  };
  const nodeSide = async (all: Batch[], beside = ''): Promise<Made> => {
    const each = await Promise.all(all.map(({ name, text, args }) => {
      const file = `${node}/${name}.mjs`;
      if (!existsSync(file) || readFileSync(file, 'utf8') !== text) writeFileSync(file, text);
      return made(name, sha(process.version, text, ...args, beside), process.execPath, (i, of) => [file, area, '--share', `${i}/${of}`, ...args], !!beside);
    }));
    return { lines: each.flatMap((m) => m.lines), failed: each.map((m) => m.failed).filter(Boolean).join('\n'), seconds: each.reduce((s, m) => s + m.seconds, 0), left: each.some((m) => m.left) };
  };
  const all = await batches(area);
  let js: Made, cpp: Made;
  if (area === 'played') {
    // (each side reads the packs that the other has written, so the C++ writes its own first; and what a side says goes by both programs)
    await ready;
    const both = sha(all[0].text, digest('prints'));
    await cppSide('played-packs', both), js = await nodeSide(all, both), cpp = await cppSide('played-cpp', both);
  } else [js, cpp] = await Promise.all([nodeSide(all), cppSide()]);
  if (js.failed) console.error(js.failed), process.exit(1);
  if (js.left || cpp.left) return void (left.push(area), console.log(`${area}: not through yet (${since()})`));
  const was = read(js.lines), now = read(cpp.lines), bad: string[] = [], order = new Map(cpp.lines.map((l, i) => [nameOf(l), i]));
  writeFileSync(`${node}/${area}.txt`, `${js.lines.map((l) => [order.get(nameOf(l)) ?? 1e9, l] as const).sort(([a], [b]) => a - b).map(([, l]) => l).join('\n')}\n`), writeFileSync(`${node}/${area}-cpp.txt`, `${cpp.lines.join('\n')}\n`);
  for (const [name, of] of was) {
    const by = now.get(name), keys = by && [...new Set([...of.keys(), ...by.keys()])].filter((k) => of.get(k) !== by.get(k));
    if (!by) bad.push(`${name}: not made`);
    else if (keys!.length) bad.push(`${name}: ${keys!.slice(0, 8).join(', ')}${keys!.length > 8 ? ` and ${keys!.length - 8} more` : ''}`);
  }
  for (const name of now.keys()) if (!was.has(name)) bad.push(`${name}: Node has no such line`);
  if (bad.length || cpp.failed) other.push(area);
  const work = (side: string, m: Made) => (m.seconds ? `${side} ${m.seconds.toFixed(0)} s of work` : `${side} as it was`);
  console.log([cpp.failed, ...bad.slice(0, 20).map((l) => `  ${l}`), `${area}: ${was.size} lines, ${bad.length ? `${bad.length} not as Node makes them` : 'all the same'} (${work('Node', js)}, ${work('C++', cpp)}; ${since()})`].filter(Boolean).join('\n'));
}

mkdirSync(`${node}/kept`, { recursive: true });
/** The C++ is there to be asked. (Node does not wait for it.) */
const ready: Promise<void> = (async () => {
  if (args.includes('--made')) return;
  await step('setting up', 'cmake', ['-S', at('native'), '-B', build]);
  await step('building', 'cmake', ['--build', build, '--config', 'Release', '--parallel', '4']);
})();
const digests: Record<string, string> = {}, digest = (which: string): string => (digests[which] ??= sha(readFileSync(exe(which))));
const asked = areas.length ? areas : known, parts = asked.some((a) => a === 'deep' || a === 'parts') ? partsBy() : Promise.resolve([]);
await Promise.all(asked.map(compared));
if (!areas.length) {
  const ends = await run(exe('ends'), []);
  if (ends.code) other.push('ends');
  console.log(`threads that end: ${ends.said.trim() || `broke off with ${ends.code}: ${ends.why.trim()}`}`);
}
if (other.length) console.error(`not the same: ${other.join(', ')} (${since()})`), (process.exitCode = 1);
else if (left.length) console.log(`all the same so far; to be gone on with: ${left.join(', ')} (${since()})`), (process.exitCode = 75);
else console.log(`all the same (${since()})`);
slow?.();
