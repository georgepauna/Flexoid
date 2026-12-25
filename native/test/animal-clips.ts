// What the fingerprints do not have of a species, made by the C++ and by Node and held against each other: every breed, every
// pattern and choice, everything it wears, and every clip of every breed. A species is done when this ends in `the same`.
//
//   npx tsx native/test/animal-clips.ts dog                      all of it
//   npx tsx native/test/animal-clips.ts dog wolf --match clips   only the lines whose name matches: `dog pug`, `dog pug clips`, `dog pug dressed 2`, `dog pattern merle`
//   npx tsx native/test/animal-clips.ts dog --wardrobe           dressed in all that fits it of animals/wardrobe as well
//   ... --leaves animals/species/lion,animals/species/tiger      where the file has another name than the species
//   npx tsx native/test/animal-clips.ts all --wardrobe --jobs 5   every species, each in what the others lend it as well
//   ... --jobs 3                                                 how many programs of each kind run side by side (2)
//
// Where something differs it says which mesh or clip, and the first numbers in it that do. The C++ is built by native/port.py
// (what nobody has written yet stops only what calls it); Node's lines are kept until src/ changes.
import '../../src/node';
import '../../src/animals/wear';
import '../../src/animals/wardrobe';
import '../../src/animals/species';
import { type ChildProcess, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { SkinnedMesh } from 'three';
import { type Data, hash } from '../../scripts/dev/hash';
import { Animal } from '../../src/animals/Animal';
import { type AnimalConfig, getSpecies, type SpeciesDef, type WearDef, wearFor } from '../../src/animals/types';

// ---- Node's half: the same as native/src/test/animal_clips.cpp ---------------------------------------------------------------------------------
/** `again`: painted anew after it was built, and after another one was built. */
interface Look { name: string; config: AnimalConfig; clips?: boolean; again?: AnimalConfig }
function looksOf(s: SpeciesDef, wardrobe: boolean): Look[] {
  const out: Look[] = [], breeds = Object.entries(s.breeds), first = breeds[0][0], of = (breed: string): AnimalConfig => ({ species: s.id, breed, detail: 0.4 });
  for (const [b] of breeds) out.push({ name: `${s.id} ${b}`, config: of(b), clips: true });
  const channel = Object.keys(s.colors)[0], anew = { seed: 7, colors: { [channel]: '#4a8f6c' } };
  for (const [i, pattern] of (s.patterns ?? [undefined]).entries()) out.push({ name: `${s.id} again ${pattern ?? ''}`, config: of(breeds[i % breeds.length][0]), again: { ...of(breeds[i % breeds.length][0]), ...anew, ...(pattern && { pattern }) } });
  const patterns = breeds.map(([, b]) => b.pattern ?? s.patterns?.[0]);
  for (const p of s.patterns ?? []) if (!patterns.includes(p)) out.push({ name: `${s.id} pattern ${p}`, config: { ...of(first), pattern: p } });
  for (const [o, d] of Object.entries(s.options ?? {})) for (const v of d.values) if (!breeds.some(([, b]) => (b.options?.[o] ?? d.values[0]) === v)) out.push({ name: `${s.id} ${o} ${v}`, config: { ...of(first), options: { [o]: v } } });
  const slots = new Map<WearDef['slot'], string[]>();
  for (const w of wardrobe ? wearFor(s.id) : (s.wear ?? [])) slots.set(w.slot, [...(slots.get(w.slot) ?? []), w.id]);
  const rounds = Math.max(0, ...[...slots.values()].map((l) => l.length));
  const dressed = (breed: string, r: number) => out.push({ name: `${s.id} ${breed} dressed ${r + 1}`, config: { ...of(breed), wear: Object.fromEntries([...slots].map(([k, l]) => [k, l[r % l.length]])) } });
  for (let r = 0; r < rounds; r++) dressed(first, r);
  if (rounds) breeds.slice(1).forEach(([b], i) => dressed(b, (i + 1) % rounds));
  return out;
}
const written = (name: string, of: [string, string][]): string => [name, ...of.map(([k, h]) => `${k}:${h}`)].join('\t');
function body(l: Look, a: Animal): string {
  const { skin } = a.inside, of: [string, string][] = [['body', hash(skin.pos, skin.nor, skin.idx, skin.si, skin.sw)]];
  a.object.traverse((o) => {
    const m = o as SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    const g = m.geometry;
    of.push([m.name, hash(m.name, ...Object.keys(g.attributes).sort().map((k) => g.attributes[k].array as unknown as Data), g.index!.array as unknown as Data)]);
    const map = (m.material as { map?: { name: string; image: { data: Uint8Array } } | null }).map;
    if (map?.name === 'coat' && of.length === 2) of.push(['painted', hash(map.image.data)]);
  });
  // (an outfit goes by its place in the list of what there is: with a garment not written yet it is another one)
  if (l.config.wear) of.push(['wears', Object.values(l.config.wear).join()]);
  return written(l.name, of);
}
function clips(l: Look, a: Animal): string {
  return written(`${l.name} clips`, a.clipNames.map((name) => {
    const i = a.info(name), clip = a.getClip(name), marks = Object.entries(i.marks);
    const said = [i.label, i.kind, i.loop ? 'loop' : 'once', i.into ?? '', ...marks.map(([k]) => k)].join('|');
    return [name, hash(said, [i.duration, i.speed, ...marks.map(([, t]) => t)], ...clip.tracks.flatMap((t): Data[] => [t.name, t.times, t.values]))];
  }));
}
function make([share, shares, wardrobe, match, ...species]: string[]): void {
  const wanted = new RegExp(match);
  let nth = 0;
  for (const id of species) for (const l of looksOf(getSpecies(id), wardrobe === 'wardrobe')) {
    const look = wanted.test(l.name), move = !!l.clips && wanted.test(`${l.name} clips`);
    if ((!look && !move) || nth++ % Number(shares) !== Number(share)) continue;
    const a = new Animal(l.config);
    if (l.again) new Animal({ ...l.config, seed: 3 }).dispose(), a.set(l.again);
    if (look) console.log(body(l, a));
    if (move) console.log(clips(l, a));
    a.dispose();
  }
}

// ---- running both ------------------------------------------------------------------------------------------------------------------------------
const PORT = 'native/build-port', BANNER = () => `{\n${fs.readFileSync('scripts/dev/pow.mjs', 'utf8')}}\nimport { createRequire as requireOf } from 'node:module';\nconst require = requireOf(import.meta.url);`;
/** (A program without a window is kept on the slow cores otherwise.) */
const quick = (p: ChildProcess) => { try { if (p.pid) os.setPriority(p.pid, os.constants.priority.PRIORITY_HIGH); } catch { /* then slowly */ } };
async function shares(cmd: string, args: (i: number) => string[], many: number, env = process.env): Promise<{ lines: string[]; said: string }> {
  const all = await Promise.all(Array.from({ length: many }, (_, i) => new Promise<{ out: string; err: string }>((done) => {
    const p = spawn(cmd, args(i), { windowsHide: true, env });
    let out = '', err = '';
    quick(p);
    p.stdout.setEncoding('utf8').on('data', (d) => (out += d));
    p.stderr.setEncoding('utf8').on('data', (d) => (err += d));
    p.on('close', (code) => done({ out, err: err || (code ? `${path.basename(cmd)} ended with 0x${(code >>> 0).toString(16)}\n` : '') }));
  })));
  return { lines: all.flatMap((a) => a.out.split(/\r?\n/)).filter(Boolean), said: all.map((a) => a.err).join('') };
}
/** This file for Node, with the C++'s `pow` in it; its name goes by what is in it, so that what Node made before is taken again. */
async function bundled(): Promise<{ file: string; key: string }> {
  const { build } = await import('esbuild');
  const r = await build({ entryPoints: ['native/test/animal-clips.ts'], bundle: true, platform: 'node', format: 'esm', target: 'node24', write: false, external: ['esbuild'], logLevel: 'warning', supported: { 'exponent-operator': false }, banner: { js: BANNER() } });
  const key = createHash('sha256').update(r.outputFiles[0].contents).digest('hex').slice(0, 12), file = `${PORT}/beasts/${key}/make.mjs`;
  if (!fs.existsSync(file)) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.${process.pid}`, r.outputFiles[0].contents);
    fs.renameSync(`${file}.${process.pid}`, file);
  }
  return { file, key };
}
/** The C++ half: port.py builds the ground and the leaves, and this links them with its own `main`. */
function built(leaves: string[], as: string, jobs: number): string {
  const r = spawnSync('python', ['native/port.py', 'check', 'animals', '--match', '^nothing$', '--leaves', leaves.join(), '--as', as, '--jobs', String(jobs)], { encoding: 'utf8', windowsHide: true });
  if (!/^built in/m.test(r.stdout)) throw new Error(`port.py: ${r.stdout}${r.stderr}`);
  console.log(r.stdout.split(/\r?\n/).filter((l) => l && !l.startsWith('animals: ')).join('\n'));
  const dir = `${PORT}/as/${as}`, exe = path.resolve(dir, 'animal_clips.exe'), own = `${PORT}/cxx.txt`, cxx = process.env.CXX ?? (fs.existsSync(own) ? fs.readFileSync(own, 'utf8').trim() : 'g++');
  const lacks = fs.readFileSync(`${dir}/leaves.cpp`, 'utf8').includes('flex_not_written') ? [`${dir}/lacks.s`] : [];
  const env = { ...process.env, PATH: `${path.dirname(cxx)}${path.delimiter}${process.env.PATH}` };
  const l = spawnSync(cxx, ['-std=c++20', '-O1', '-Inative/src', `${dir}/leaves.cpp`, ...lacks, `${PORT}/obj/test/animal_clips.o`, ...leaves.map((f) => `${PORT}/obj/${f}.o`), `${dir}/ground.a`, '-Wl,--stack,33554432', '-static', '-o', exe], { encoding: 'utf8', windowsHide: true, env });
  if (l.status) throw new Error(l.stderr.slice(0, 4000));
  return exe;
}
/** The pieces of one hash on both sides, and in the first few that are not the same the first number that is not. */
function compare(what: string, a: string, ha: string, b: string, hb: string): void {
  const files = (dir: string, h: string) => fs.readdirSync(dir).filter((f) => f.startsWith(`${h}.`)).sort((x, y) => parseInt(x.split('.')[1]) - parseInt(y.split('.')[1]));
  const A = files(a, ha), B = files(b, hb);
  if (A.length !== B.length) console.log(`  ${what}: Node has ${A.length} pieces, C++ ${B.length}`);
  let shown = 0, name = '';
  for (let i = 0; i < Math.min(A.length, B.length) && shown < 3; i++) {
    const x = fs.readFileSync(`${a}/${A[i]}`), y = fs.readFileSync(`${b}/${B[i]}`), kind = A[i].split('.')[2], kind2 = B[i].split('.')[2];
    if (kind === 's' && x.length < 60) name = x.toString();
    if (x.equals(y)) continue;
    shown++;
    if (kind !== kind2) { console.log(`  ${what}, piece ${i} (${name}): Node has ${kind}, C++ ${kind2}`); continue; }
    if (kind === 's') { console.log(`  ${what}, piece ${i}: Node "${x.toString().slice(0, 160)}", C++ "${y.toString().slice(0, 160)}"`); continue; }
    const size = { f: 4, d: 8, B: 1, H: 2, I: 4, i: 4 }[kind]!, read = (d: Buffer, k: number) => (kind === 'f' ? d.readFloatLE(k) : kind === 'd' ? d.readDoubleLE(k) : kind === 'B' ? d[k] : kind === 'H' ? d.readUInt16LE(k) : kind === 'I' ? d.readUInt32LE(k) : d.readInt32LE(k));
    const n = Math.min(x.length, y.length) / size;
    let many = 0, first = n, most = 0;
    for (let k = 0; k < n; k++) if (!x.subarray(k * size, (k + 1) * size).equals(y.subarray(k * size, (k + 1) * size))) (first = Math.min(first, k)), many++, (most = Math.max(most, Math.abs(read(x, k * size) - read(y, k * size))));
    const show = (d: Buffer) => Array.from({ length: Math.min(6, d.length / size - first) }, (_, k) => Number(read(d, (first + k) * size).toPrecision(9))).join(' ');
    console.log(`  ${what}, piece ${i} (${name}): Node ${x.length / size} numbers, C++ ${y.length / size}; ${many} differ, by ${most.toPrecision(3)} at most, the first at ${first}\n    Node ${show(x)}\n    C++  ${show(y)}`);
  }
}
async function run(): Promise<number> {
  const species: string[] = [], o: Record<string, string> = {};
  for (let i = 2; i < process.argv.length; i++) { const a = process.argv[i]; if (a === '--wardrobe') o.wardrobe = 'wardrobe'; else if (a.startsWith('--')) o[a.slice(2)] = process.argv[++i]; else species.push(a); }
  if (species[0] === 'all') species.splice(0, 1, ...fs.readdirSync('src/animals/species').map((f) => f.replace('.ts', '')).filter((f) => f !== 'index'));
  if (!species.length) throw new Error('which species? npx tsx native/test/animal-clips.ts dog');
  const jobs = Number(o.jobs ?? 2), wardrobe = o.wardrobe ?? 'own', match = o.match ?? '';
  const there = fs.readFileSync('native/src/leaves.txt', 'utf8').split(/\r?\n/).map((l) => l.split('#')[0].trim()).filter(Boolean);
  const asked = o.leaves ? o.leaves.split(',') : species.map((s) => `animals/species/${s}`), wear = o.wardrobe ? there.filter((l) => (l === 'animals/wear' || l.startsWith('animals/wardrobe/')) && fs.existsSync(`native/src/${l}.cpp`)) : [];
  const as = `kinds-${asked.map((l) => path.basename(l)).join('-').slice(0, 40)}${o.wardrobe ? '-dressed' : ''}`, exe = built(there.filter((l) => asked.includes(l) || wear.includes(l)), as, jobs);
  const { file, key } = await bundled(), args = (i: number, many: number, want: string) => [String(i), String(many), wardrobe, want, ...species];
  // Node's lines are the same until its program is another
  const kept = `${PORT}/beasts/${key}/${species.length > 12 ? `${species.length}-${createHash('sha256').update(species.join()).digest('hex').slice(0, 8)}` : species.join('-')}.${wardrobe}.${createHash('sha256').update(match).digest('hex').slice(0, 6)}.txt`;
  const t0 = Date.now();
  let t1 = 0;
  const [cpp, node] = await Promise.all([
    shares(exe, (i) => args(i, jobs, match), jobs).then((r) => ((t1 = Date.now() - t0), r)),
    fs.existsSync(kept) ? { lines: fs.readFileSync(kept, 'utf8').split('\n').filter(Boolean), said: '' } : shares(process.execPath, (i) => [file, '--make', ...args(i, jobs, match)], jobs),
  ]);
  if (node.said) throw new Error(`Node: ${node.said}`);
  if (!node.lines.length) throw new Error('nothing there is called so');
  fs.writeFileSync(`${kept}.${process.pid}`, node.lines.join('\n')), fs.renameSync(`${kept}.${process.pid}`, kept);
  // (what stops many lines is said once)
  const stops = new Map<string, string[]>();
  for (const l of cpp.said.split(/\r?\n/).filter(Boolean)) { const [, name, why] = /^(\S+(?: \S+){1,3}): (.*)$/.exec(l) ?? ['', '', l]; stops.set(why, [...(stops.get(why) ?? []), name]); }
  for (const [why, of] of stops) console.log(of[0] ? `${why.slice(0, 200)}\n  stops ${of.length}: ${of.slice(0, 4).join(', ')}${of.length > 4 ? ' ...' : ''}` : why);
  const read = (lines: string[]) => new Map(lines.map((l) => { const [name, ...of] = l.split('\t'); return [name, of.map((w): [string, string] => [w.slice(0, w.lastIndexOf(':')), w.slice(w.lastIndexOf(':') + 1)])]; }));
  const want = read(node.lines), got = read(cpp.lines), wrong: { name: string; what: string; a: string; b: string }[] = [];
  const worn = (l: [string, string][]) => l.find(([k]) => k === 'wears')?.[1].split(',') ?? [];
  const lacks = new Set<string>();
  let off = 0, things = 0, missing = 0, other = 0;
  for (const [name, a] of want) {
    const b = got.get(name);
    things += a.filter(([k]) => k !== 'wears').length;
    if (!b) { missing++; continue; }
    if (worn(a).join() !== worn(b).join()) { other++; for (const w of worn(a)) if (!worn(b).includes(w)) lacks.add(w); continue; }
    const names = (l: [string, string][]) => l.map(([k]) => k).join(' '), bad = a.filter(([k, h], i) => (b[i]?.[0] === k ? b[i][1] : b.find((e) => e[0] === k)?.[1]) !== h);
    if (!bad.length && names(a) === names(b)) continue;
    off++;
    console.log(`${name}: ${bad.map(([k]) => (b.some((e) => e[0] === k) ? k : `${k} (not made)`)).join(', ') || 'another order or more of them'}${names(a) !== names(b) ? `\n  Node has ${names(a)}\n  C++ has  ${names(b)}` : ''}`);
    for (const [k, h] of bad) { const e = b.find((x) => x[0] === k); if (e) wrong.push({ name, what: k, a: h, b: e[1] }); }
  }
  for (const name of got.keys()) if (!want.has(name)) off++, console.log(`${name}: Node has none`);
  if (other) console.log(`${other} lines are dressed otherwise in C++ and are not compared: its list of clothes is another one (not written yet?). Node wears there ${[...lacks].join(', ')}`);
  const some = [...new Map(wrong.map((w) => [w.name, w])).keys()].slice(0, 4);
  if (some.length) {
    const only = `^(${some.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})$`, dirs = ['node', 'cpp'].map((d) => path.resolve(PORT, 'as', as, `beasts-${d}`));
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }), fs.mkdirSync(d);
    await Promise.all([shares(process.execPath, (i) => [file, '--make', ...args(i, jobs, only)], jobs, { ...process.env, FLEX_DUMP: dirs[0] }), shares(exe, (i) => args(i, jobs, only), jobs, { ...process.env, FLEX_DUMP: dirs[1] })]);
    for (const s of some) for (const w of wrong.filter((x) => x.name === s).slice(0, 4)) compare(`${w.name} ${w.what}`, dirs[0], w.a, dirs[1], w.b);
  }
  console.log(`${species.join(', ')}: ${want.size} lines of ${things} things, ${off || missing || other ? `${off} not as Node makes them, ${missing} not made${other ? `, ${other} in other clothes` : ''}` : 'all the same'}; C++ ${(t1 / 1000).toFixed(1)} s`);
  return off || missing || other ? 1 : 0;
}

if (process.argv[2] === '--make') make(process.argv.slice(3));
else run().then((code) => process.exit(code), (e: Error) => { console.error(e.message); process.exit(2); });
