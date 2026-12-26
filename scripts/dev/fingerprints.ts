// Fingerprints of what the generators make, for a second implementation of them (docs/NATIVE.md) to be held against:
//   npx tsx scripts/dev/fingerprints.ts people          one area into tests/fingerprints/people.txt (areas: AREAS below)
//   npx tsx scripts/dev/fingerprints.ts people --check  makes it again and names the lines that are not as in the file
//   … --jobs 4                                           the work over four processes side by side
//   … --check --by native/build/bin/prints               made by that program instead, the C++ (scripts/native.ts)
//   … --match '^top '                                    those whose names match, where an area can say so beforehand (`parts`)
//   … --into some/folder                                 the files are there, not in tests/fingerprints
// A line is a thing and, for each array of it, the first 12 hex digits of the SHA-256 of its bytes, little-endian, in
// the type it has here. Numbers that are in no typed array are hashed as 64-bit floats, words as UTF-8. The head of a
// file says which source (the git tree of `src`), which V8 and which system made it: `Math.pow` is the system's own, and
// Windows and Linux differ in the last bit of about one in 1,600.
import { execSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { AREAS } from './prints';

const args = process.argv.slice(2), area = args.find((a) => a in AREAS), after = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
if (!area) throw new Error(`Which area? ${Object.keys(AREAS).join(', ')}`);
const t0 = performance.now(), share = after('--share')?.split('/').map(Number), many = Number(after('--jobs') ?? 1), by = after('--by'), into = after('--into') ?? 'tests/fingerprints';
/** The lines of every `of`-th job from the `nth` on, each after the number of its job. */
const only = after('--only')?.split(',').map(Number);
const match = after('--match') ? new RegExp(after('--match')!) : null;
const made = (nth: number, of: number) => AREAS[area](match ? (name) => match.test(name) : undefined).flatMap((job, i) => (i % of === nth && (!only || only.includes(i)) ? job().map((l) => `${i}\t${l}`) : []));
/** The same made in a process of its own. */
const child = (nth: number) => new Promise<string[]>((done, fail) => {
  const c = spawn(by ?? process.execPath, by ? [area, String(nth), String(many)] : [...process.execArgv, process.argv[1], area, '--share', `${nth}/${many}`], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
  let out = '';
  c.stdout.setEncoding('utf8').on('data', (d: string) => (out += d));
  c.on('close', (code) => (code ? fail(new Error(`${area}: share ${nth} of ${many} ended with ${code}`)) : done(out.split(/\r?\n/).filter(Boolean))));
});
async function run(area: string): Promise<void> {
  const all = many > 1 || by ? (await Promise.all(Array.from({ length: many }, (_, n) => child(n)))).flat() : made(0, 1);
  const lines = all.map((l) => l.split('\t')).sort(([a], [b]) => +a - +b).map(([, l]) => l), nameOf = (l: string) => l.slice(0, l.search(/ \S+:[0-9a-f]{12}/));
  const file = `${into}/${area}.txt`, git = (cmd: string) => execSync(`git ${cmd}`, { encoding: 'utf8' }).trim();
  if (args.includes('--check')) {
    const kept = new Map(readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => l && !l.startsWith('#')).map((l) => [nameOf(l), l]));
    let off = 0;
    for (const l of lines) {
      const name = nameOf(l), was = kept.get(name), had = was?.split(' ') ?? [], now = l.split(' '), key = (w: string) => w.split(':')[0];
      kept.delete(name);
      if (was === l) continue;
      off++;
      console.log(`${name}: ${was ? [...now.filter((w) => !had.includes(w)), ...had.filter((w) => !now.some((n) => key(n) === key(w)))].map(key).join(', ') : 'not in the file'}`);
    }
    for (const name of kept.keys()) off++, console.log(`${name}: no longer made`);
    console.log(`${area}: ${lines.length} lines, ${off} not as in the file`);
    process.exitCode = off ? 1 : 0;
  } else {
    mkdirSync(into, { recursive: true });
    const dirty = git('status --porcelain src') ? ' and changes not committed' : '';
    writeFileSync(file, `# ${area}: made by scripts/dev/fingerprints.ts of src ${git('rev-parse HEAD:src').slice(0, 12)}${dirty}, Node ${process.versions.node}, V8 ${process.versions.v8}, ${process.platform} ${process.arch}\n${lines.join('\n')}\n`);
  }
  console.error(`${area}: ${lines.length} lines in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}
if (share) process.stdout.write(made(share[0], share[1]).join('\n') + '\n');
else void run(area);
