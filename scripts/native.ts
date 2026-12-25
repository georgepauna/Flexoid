// The library as C++: made from the TypeScript, built, and held to what Node makes of the same sources, line by line as in
// tests/fingerprints. Node is given the C++'s `pow` for it (scripts/dev/pow.mjs): its own is the operating system's.
//   npm run native                      all of it, every area
//   npm run native -- props people      those areas alone; `door` is what a C++ game is given (native/flexoid.ts, native/test)
//   npm run native -- --made            what was built last, only asked again
// It needs a compiler with C++20 and CMake, and once before `npm ci --prefix native`. Which compiler is CMake's to choose, or
// that of CMAKE_GENERATOR and CXX, with a folder of its own in NATIVE_BUILD (native/build if nothing is said).
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism, freemem } from 'node:os';
import { fileURLToPath } from 'node:url';
import { build as bundle } from 'esbuild';

/** What the C++ has of its own instead of three.js and of what belongs to a browser. */
const OWN = { three: 'native/three/index.ts', 'src/host.ts': 'native/stand/host.ts', 'src/studio.ts': 'native/stand/studio.ts', 'src/ink.ts': 'native/stand/ink.ts', 'src/game/lend.ts': 'native/stand/lend.ts', 'src/cull.ts': 'native/stand/cull.ts', 'scripts/dev/hash.ts': 'native/stand/hash.ts' };
const at = (p: string): string => fileURLToPath(new URL(`../${p}`, import.meta.url)), build = at(process.env.NATIVE_BUILD ?? 'native/build');
const args = process.argv.slice(2), known = [...readdirSync(at('tests/fingerprints')).map((f) => f.replace('.txt', '')), 'door'], areas = args.filter((a) => known.includes(a));
const wrong = args.filter((a) => a !== '--made' && !known.includes(a));
if (wrong.length) console.error(`${wrong.join(', ')}: no such area (${known.join(', ')})`), process.exit(1);
const run = (what: string, args: string[]): Promise<{ code: number; said: string }> => new Promise((done, fail) => {
  const p = spawn(what, args, { cwd: at('.'), stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
  let said = '';
  for (const s of [p.stdout, p.stderr]) s.setEncoding('utf8').on('data', (d: string) => (said += d));
  p.on('error', fail).on('close', (code) => done({ code: code ?? 2, said }));
});
const step = async (name: string, what: string, args: string[]): Promise<string> => {
  process.stdout.write(`${name} … `);
  const from = performance.now(), { code, said } = await run(what, args);
  console.log(`${code ? 'failed after ' : ''}${((performance.now() - from) / 1000).toFixed(1)} s`);
  if (code) console.error(said.split('\n').slice(-60).join('\n')), process.exit(1);
  return said;
};

// (a compiler may take a gigabyte for one of the long files)
const many = Math.max(1, Math.min(availableParallelism() >> 1, Math.floor(freemem() / 2 ** 30)));
if (!args.includes('--made')) {
  if (!existsSync(at('native/node_modules/typescript'))) console.error('first: npm ci --prefix native'), process.exit(1);
  // (the sources with the small three.js in place of the real one; what has a stand-in is not looked at)
  const lacks = (await run(process.execPath, [at('native/node_modules/typescript/bin/tsc'), '--noEmit', '-p', at('native')])).said.split('\n').filter((l) => /^\S+\(\d+,\d+\): error/.test(l) && !Object.keys(OWN).some((f) => l.startsWith(f)));
  if (lacks.length) console.error(lacks.join('\n')), process.exit(1);
  console.log((await step('making the C++', process.execPath, ['--max-old-space-size=8000', at('native/translate/translate.mjs'), at('native/prints.ts'), at('native/gen'), '--api', 'flexoid', '--ts', at('native/package.json'), ...Object.entries(OWN).flatMap(([from, to]) => ['--map', `${from}=${to}`])])).trim());
  await step('setting up', 'cmake', ['-S', at('native'), '-B', build]);
  await step('building', 'cmake', ['--build', build, '--config', 'Release', '--parallel', String(many)]);
}
const node = `${build}/node`, jobs = String(Math.min(many, 10)), other: string[] = [];
await bundle({
  entryPoints: { fingerprints: at('scripts/dev/fingerprints.ts'), door: at('native/test/door.ts') }, bundle: true, platform: 'node', format: 'esm', target: 'node24', outdir: node, outExtension: { '.js': '.mjs' }, logLevel: 'error',
  // (`**` is no call and could not be given another `pow`)
  supported: { 'exponent-operator': false }, banner: { js: `{\n${readFileSync(at('scripts/dev/pow.mjs'), 'utf8')}}\nimport { createRequire as requireOf } from 'node:module';\nconst require = requireOf(import.meta.url);` },
});
const exe = (name: string): string => `${build}/bin/${name}${process.platform === 'win32' ? '.exe' : ''}`;
for (const area of areas.length ? areas : known) {
  if (area === 'door') {
    const [a, b] = await Promise.all([run(process.execPath, [`${node}/door.mjs`]), run(exe('door'), [])]);
    writeFileSync(`${node}/door.txt`, a.said), writeFileSync(`${node}/door-cpp.txt`, b.said);
    const held = await run(process.execPath, [`${node}/door.mjs`, `${node}/door.txt`, `${node}/door-cpp.txt`]);
    if (a.code || b.code || held.code) other.push(area);
    console.log(`${held.said.trimEnd()}${b.code ? ` (the C++ ended with ${b.code})` : ''}`);
    continue;
  }
  const made = await run(process.execPath, [`${node}/fingerprints.mjs`, area, '--into', node, '--jobs', jobs]);
  if (made.code) console.error(made.said), process.exit(1);
  const held = await run(process.execPath, [`${node}/fingerprints.mjs`, area, '--check', '--into', node, '--by', exe('prints'), '--jobs', jobs]);
  if (held.code) other.push(area);
  console.log(held.said.split('\n').filter((l) => l && !/ \d+ of \d+: |lines in /.test(l)).join('\n').replace('not as in the file', 'not as Node makes them'));
}
if (other.length) console.error(`not the same: ${other.join(', ')}`), (process.exitCode = 1);
