// What native/port.py asks of Node: the fingerprints with the C++'s `pow`, and which job each line is of.
//   node native/port-node.mjs [processes]     into native/build-port/node (once, and again when src or the areas change)
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
const out = 'native/build-port/node', many = Number(process.argv[2] ?? 8);
mkdirSync(out, { recursive: true });
await build({
  entryPoints: ['scripts/dev/fingerprints.ts'], bundle: true, platform: 'node', format: 'esm', target: 'node24', outfile: `${out}/fingerprints.mjs`, logLevel: 'warning',
  supported: { 'exponent-operator': false },
  banner: { js: `{\n${readFileSync('scripts/dev/pow.mjs', 'utf8')}}\nimport { createRequire as requireOf } from 'node:module';\nconst require = requireOf(import.meta.url);` },
});
const share = (area, i) => new Promise((done, fail) => {
  const p = spawn(process.execPath, [`${out}/fingerprints.mjs`, area, '--share', `${i}/${many}`], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
  let said = '';
  p.stdout.setEncoding('utf8').on('data', (d) => (said += d));
  p.on('close', (code) => (code ? fail(new Error(`${area}: ${code}`)) : done(said)));
});
for (const area of ['maths', 'tiles', 'props', 'configs', 'clips', 'animals', 'people', 'parts', 'chance']) {
  const all = (await Promise.all(Array.from({ length: many }, (_, i) => share(area, i)))).join('').split('\n').filter(Boolean).sort((a, b) => parseInt(a) - parseInt(b));
  writeFileSync(`${out}/${area}.jobs`, all.join('\n') + '\n');
  const kept = readFileSync(`native/build/node/${area}.txt`, 'utf8').split(/\r?\n/).filter((l) => l && l[0] !== '#'), made = all.map((l) => l.split('\t')[1]);
  console.log(area, made.length, 'lines;', made.join('\n') === kept.join('\n') ? 'as the last run had them' : 'NOT as the last run had them');
}
