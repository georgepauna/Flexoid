// The library in C++ (native/src, by hand) built, and held to what Node makes of src/, line by line: the areas of
// tests/fingerprints, and those of native/test, which look further into what these only touch.
// Node is given the C++'s `pow` for it (scripts/dev/pow.mjs): its own is the operating system's.
//   npm run native                      all of it, every area
//   npm run native -- props people      those areas alone; `door` is what a C++ game is given (native/include)
//   npm run native -- --made            what was built last, only asked again
//   npm run native -- --jobs 6          over six processes on each side; as many as there is room for, unless said
// All of it takes Node half an hour, nearly all for `deep` (every garment in every state); what Node made is kept until src/ or an
// area changes, and only the C++ is asked again then.
// It needs a compiler with C++20 and CMake. Which compiler is CMake's to choose, or that of CMAKE_GENERATOR and CXX, with a
// folder of its own in NATIVE_BUILD (native/build if nothing is said). While writing, native/port.py is quicker: one file, one thing.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism, constants, freemem, setPriority } from 'node:os';
import { fileURLToPath } from 'node:url';
import { build as bundle } from 'esbuild';

const at = (p: string): string => fileURLToPath(new URL(`../${p}`, import.meta.url)), build = at(process.env.NATIVE_BUILD ?? 'native/build'), node = `${build}/node`;
const prints = readdirSync(at('tests/fingerprints')).map((f) => f.replace('.txt', '')), own = ['three', 'definitions', 'words', 'motion', 'hands', 'played', 'world', 'export', 'facets', 'deep'], known = [...prints, ...own, 'door'];
const args = process.argv.slice(2), after = args.includes('--jobs') ? args[args.indexOf('--jobs') + 1] : undefined, areas = args.filter((a) => known.includes(a));
const wrong = args.filter((a) => a !== '--made' && a !== '--jobs' && a !== after && !known.includes(a));
if (wrong.length) console.error(`${wrong.join(', ')}: no such area (${known.join(', ')})`), process.exit(1);
const run = (what: string, args: string[]): Promise<{ code: number; said: string; why: string }> => new Promise((done, fail) => {
  const p = spawn(what, args, { cwd: at('.'), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  // (Windows keeps a program without a window on the slow cores otherwise)
  try { if (p.pid) setPriority(p.pid, constants.priority.PRIORITY_ABOVE_NORMAL); } catch { /* then slowly */ }
  let said = '', why = '';
  p.stdout.setEncoding('utf8').on('data', (d: string) => (said += d)), p.stderr.setEncoding('utf8').on('data', (d: string) => (why += d));
  p.on('error', fail).on('close', (code) => done({ code: code ?? 2, said, why }));
});
const step = async (name: string, what: string, args: string[]): Promise<void> => {
  process.stdout.write(`${name} … `);
  const from = performance.now(), { code, said, why } = await run(what, args);
  console.log(`${code ? 'failed after ' : ''}${((performance.now() - from) / 1000).toFixed(1)} s`);
  if (code) console.error(`${said}${why}`.split('\n').slice(-60).join('\n')), process.exit(1);
};

// (a compiler may take a gigabyte for one of the long files)
const many = Math.max(1, Math.min(availableParallelism() >> 1, Math.floor(freemem() / 2 ** 30))), jobs = Number(after ?? Math.min(many, 16));
if (!args.includes('--made')) {
  await step('setting up', 'cmake', ['-S', at('native'), '-B', build]);
  await step('building', 'cmake', ['--build', build, '--config', 'Release', '--parallel', String(many)]);
}
const asked = areas.length ? areas : known, exe = (name: string): string => `${build}/bin/${name}${process.platform === 'win32' ? '.exe' : ''}`;
mkdirSync(node, { recursive: true });
await bundle({
  entryPoints: { fingerprints: at('scripts/dev/fingerprints.ts'), ...Object.fromEntries([...own, 'door'].map((a) => [a, at(`native/test/${a}.ts`)])) }, bundle: true, platform: 'node', format: 'esm', target: 'node24', outdir: node, outExtension: { '.js': '.mjs' }, external: ['esbuild'], logLevel: 'error',
  // (`**` is no call and could not be given another `pow`)
  supported: { 'exponent-operator': false }, banner: { js: `{\n${readFileSync(at('scripts/dev/pow.mjs'), 'utf8')}}\nimport { createRequire as requireOf } from 'node:module';\nconst require = requireOf(import.meta.url);` },
});

/** The lines of an area by their names, each with its hashes by what they are of. */
type Lines = Map<string, Map<string, string>>;
const HASH = / (\S+):([0-9a-f]{12})(?= |$)/g;
async function lines(area: string, what: string, how: (nth: number) => string[], key = ''): Promise<{ of: Lines; failed: string }> {
  const file = `${node}/${area}${key ? '' : '-cpp'}.txt`, of: Lines = new Map(), kept = !!key && existsSync(file) && existsSync(`${file}.of`) && readFileSync(`${file}.of`, 'utf8') === key;
  const all = kept ? [] : await Promise.all(Array.from({ length: jobs }, (_, i) => run(what, how(i))));
  const failed = all.flatMap(({ code, why }, i) => (code ? [`share ${i} ended with ${code}: ${why.trim().split('\n').slice(-3).join(' ')}`] : [])).join('\n');
  const text = kept ? readFileSync(file, 'utf8').trimEnd().split('\n') : all.flatMap(({ said }) => said.split(/\r?\n/)).filter((l) => l.includes('\t')).sort((a, b) => parseInt(a) - parseInt(b)).map((l) => l.slice(l.indexOf('\t') + 1));
  if (!kept) writeFileSync(`${file}.of`, ''), writeFileSync(file, `${text.join('\n')}\n`), key && !failed && writeFileSync(`${file}.of`, key);
  for (const l of text) { const hashes = [...l.matchAll(HASH)]; of.set(l.slice(0, hashes[0]?.index ?? l.length), new Map(hashes.map((m) => [m[1], m[2]]))); }
  return { of, failed };
}
const other: string[] = [];
for (const area of asked) {
  const from = performance.now();
  if (area === 'door') {
    const [a, b] = await Promise.all([run(process.execPath, [`${node}/door.mjs`]), run(exe('door'), [])]);
    writeFileSync(`${node}/door.txt`, a.said), writeFileSync(`${node}/door-cpp.txt`, b.said);
    const held = await run(process.execPath, [`${node}/door.mjs`, `${node}/door.txt`, `${node}/door-cpp.txt`]);
    if (a.code || b.code || held.code) other.push(area);
    console.log(`door: ${`${held.said}${held.why}`.trim()}${b.code ? ` (the C++ ended with ${b.code}: ${b.why.trim()})` : ''}`);
    continue;
  }
  // (each side reads the packs that the other has written, so the C++ writes its own first)
  if (area === 'played') await lines(area, exe('prints'), (i) => [area, String(i), String(jobs)]);
  // (what Node makes goes by its program, which has all of src/ in it; `played` by the packs of the C++ as well)
  const program = `${node}/${own.includes(area) ? area : 'fingerprints'}.mjs`, key = area === 'played' ? `${Date.now()}` : createHash('sha256').update(process.version).update(readFileSync(program)).digest('hex');
  const js = await lines(area, process.execPath, (i) => [program, area, '--share', `${i}/${jobs}`], key);
  if (js.failed) console.error(js.failed), process.exit(1);
  const cpp = await lines(area, exe('prints'), (i) => [area, String(i), String(jobs)]), bad: string[] = [];
  for (const [name, was] of js.of) {
    const now = cpp.of.get(name), keys = now && [...new Set([...was.keys(), ...now.keys()])].filter((k) => was.get(k) !== now.get(k));
    if (!now) bad.push(`${name}: not made`);
    else if (keys!.length) bad.push(`${name}: ${keys!.slice(0, 8).join(', ')}${keys!.length > 8 ? ` and ${keys!.length - 8} more` : ''}`);
  }
  for (const name of cpp.of.keys()) if (!js.of.has(name)) bad.push(`${name}: Node has no such line`);
  if (cpp.failed) console.log(cpp.failed);
  if (bad.length || cpp.failed) other.push(area);
  for (const l of bad.slice(0, 20)) console.log(`  ${l}`);
  console.log(`${area}: ${js.of.size} lines, ${bad.length ? `${bad.length} not as Node makes them` : 'all the same'} (${((performance.now() - from) / 1000).toFixed(0)} s)`);
}
if (!areas.length) {
  const ends = await run(exe('ends'), []);
  if (ends.code) other.push('ends');
  console.log(`threads that end: ${ends.said.trim() || `broke off with ${ends.code}: ${ends.why.trim()}`}`);
}
if (other.length) console.error(`not the same: ${other.join(', ')}`), (process.exitCode = 1);
