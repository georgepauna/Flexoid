// Fingerprints of what the generators make, for a second implementation of them (docs/NATIVE.md) to be held against:
//   npx tsx scripts/dev/fingerprints.ts people          one area into tests/fingerprints/people.txt (areas: AREAS below)
//   npx tsx scripts/dev/fingerprints.ts people --check  makes it again and names the lines that are not as in the file
//   … --jobs 4                                           the work over four processes side by side
// A line is a thing and, for each array of it, the first 12 hex digits of the SHA-256 of its bytes, little-endian, in
// the type it has here. Numbers that are in no typed array are hashed as 64-bit floats, words as UTF-8. The head of a
// file says which source (the git tree of `src`), which V8 and which system made it: `Math.pow` is the system's own, and
// Windows and Linux differ in the last bit of about one in 1,600.
import { execSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { BufferGeometry, SkinnedMesh } from 'three';
import { Flexoid, FlexoidConfig, GameArrays, listParts, PRESETS, PROP_IDS, propPieces, randomConfig, rng, SLOTS, THEMES, WORLD_IDS } from '../../src';
import { Animal, getSpecies, listSpecies } from '../../src/animals';
import { getTextures } from '../../src/textures';

type Data = ArrayBufferView | string | readonly number[];
const hash = (...all: Data[]) => {
  const h = createHash('sha256');
  for (const d of all) {
    if (typeof d === 'string') h.update(d);
    else {
      const a = ArrayBuffer.isView(d) ? d : Float64Array.from(d);
      h.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
    }
  }
  return h.digest('hex').slice(0, 12);
};
const line = (name: string, of: Record<string, Data | null | undefined>) => `${name} ${Object.entries(of).filter(([, d]) => d != null).map(([k, d]) => `${k}:${hash(d!)}`).join(' ')}`;
const geometry = (g: BufferGeometry): Data[] => [...Object.entries(g.attributes).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, a]) => a.array as Float32Array), g.index!.array as Uint32Array];

/** Each area as jobs, a line or more each, so that shares of it can be made side by side. */
const AREAS: Record<string, () => (() => string[])[]> = {
  // JavaScript's own functions, over numbers from near nothing to a few thousand: where these differ nothing else can agree
  maths: () => {
    // (the numbers themselves by multiplying alone, or they would differ first)
    const N = 200000, r = rng(1), to = (sizes: number[]) => Array.from({ length: N }, () => (r() - 0.5) * sizes[Math.floor(r() * sizes.length)]);
    const xs = to([1e-4, 1e-2, 1, 8, 100, 2000]), ys = to([0.1, 1, 6, 30]), unit = xs.map(() => r() * 2 - 1);
    const of: Record<string, (x: number, y: number, u: number) => number> = {
      sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: (_x, _y, u) => Math.asin(u), acos: (_x, _y, u) => Math.acos(u), atan: Math.atan, atan2: (x, y) => Math.atan2(x, y),
      exp: (_x, y) => Math.exp(y), log: (x) => Math.log(Math.abs(x)), pow: (x, y) => Math.pow(Math.abs(x), y), cbrt: Math.cbrt, tanh: Math.tanh, sqrt: (x) => Math.sqrt(Math.abs(x)),
      hypot2: (x, y) => Math.hypot(x, y), hypot3: (x, y, u) => Math.hypot(x, y, u), round: Math.round, fround: Math.fround,
    };
    return [() => [line('inputs', { x: xs, y: ys, u: unit })], ...Object.entries(of).map(([name, f]) => () => [line(name, { out: xs.map((x, i) => f(x, ys[i], unit[i])) })])];
  },
  // what is there, in the order it is registered, and what chance makes of it
  configs: () => [
    () => SLOTS.map((s) => line(`slot ${s}`, { ids: listParts(s).map((p) => p.id).join() })),
    () => [line('props', { ids: PROP_IDS.join() }), line('clips', { ids: Flexoid.animations.join() }), line('species', { ids: listSpecies().map((s) => `${s.id}:${Object.keys(s.breeds)}`).join() }), line('presets', { all: JSON.stringify(PRESETS) })],
    ...Array.from({ length: 200 }, (_, i) => () => [line(`random ${i + 1}`, { json: JSON.stringify(randomConfig(i + 1)) })]),
    ...THEMES.map((theme) => () => [1, 2, 3].map((seed) => line(`random ${seed} theme ${theme}`, { json: JSON.stringify(randomConfig(seed, { theme })) }))),
    ...WORLD_IDS.map((world) => () => [1, 2, 3].map((seed) => line(`random ${seed} world ${world}`, { json: JSON.stringify(randomConfig(seed, { world })) }))),
  ],
  tiles: () =>
    (['cloth', 'camo', 'stripe', 'check', 'braid', 'denim', 'knit', 'felt', 'straw', 'leather', 'rubber', 'metal', 'mail', 'skin', 'hair', 'fur', 'glass', 'plastic', 'eye', 'glow'] as const).flatMap((kind) =>
      [0, 1, 2, 3].map((wear) => () => { const t = getTextures(kind, wear); return t ? [line(`${kind} ${wear}`, { map: t.map.image.data as Uint8Array })] : []; })),
  // game builds, at every level: array by array, so that a difference says where it is
  people: () => Object.keys(PRESETS).filter((_, i) => i % 40 === 0).flatMap((name) => ([0, 1, 2, 3] as const).map((lod) => () => {
    const d = Flexoid.gameData(PRESETS[name], { lod, face: true }, undefined, 'all'), at = `${name} ${lod}`;
    const mesh = (what: string, a: GameArrays | null) => (a ? [line(`${at} ${what}`, { position: a.position, normal: a.normal, uv: a.uv, inkId: a.inkId, color: a.color, skinIndex: a.skinIndex, skinWeight: a.skinWeight, index: a.index, ...Object.fromEntries((['shapes', 'turns', 'tints'] as const).filter((k) => a[k]).map((k) => [k, hash(...Object.entries(a[k]!).flat())])) })] : []);
    return [line(at, { skeleton: d.source!.skeleton, atlas: d.atlas, made: d.made, glow: d.glow, carry: JSON.stringify(d.carry ?? null) }), ...mesh('opaque', d.opaque), ...mesh('face', d.face), ...mesh('glass', d.glass), ...(d.things ?? []).flatMap((t) => mesh(t.id, t.arrays))];
  })),
  // every part by itself on the usual body, as the full build has it, and the body as the part leaves it
  parts: () => SLOTS.flatMap((slot) => listParts(slot).map((p) => () => {
    const f = new Flexoid({ parts: { [slot]: p.id } } as FlexoidConfig, { faceResolution: 64 }), of: Record<string, Data[]> = {};
    f.object.traverse((o) => { const m = o as SkinnedMesh; if (m.isSkinnedMesh) (of[m.name.startsWith(`${slot}_`) ? m.name.slice(slot.length + 1) : 'rest'] ??= []).push(m.name, ...geometry(m.geometry)); });
    f.dispose();
    return [`${slot} ${p.id} ${Object.entries(of).map(([k, all]) => `${k}:${hash(...all)}`).join(' ')}`];
  })),
  clips: () => ([['usual', {}], ['child', { age: 'child' }]] as [string, FlexoidConfig][]).flatMap(([who, config]) => {
    let f: Flexoid | null = null;
    return Flexoid.animations.map((name) => () => { const c = (f ??= new Flexoid(config, { faceResolution: 64 })).clipData([name])[0]; return [line(`${who} ${name}`, { tracks: c.tracks.join(), keys: c.keys, times: c.times, values: c.values })]; });
  }),
  props: () => PROP_IDS.map((id) => () => { const all = propPieces(id); return [`${id} ${all.map((p) => `${p.part ? `${p.part}/` : ''}${p.channel}:${hash(...geometry(p.geometry))}`).join(' ')}`]; }),
  // the first breed of every kind: its flesh, its coat's picture, every mesh
  animals: () => listSpecies().map(({ id }) => () => {
    const breed = Object.keys(getSpecies(id).breeds)[0], a = new Animal({ species: id, breed, detail: 0.4 }), { skin } = a.inside, meshes: Data[] = [], coats: Data[] = [];
    a.object.traverse((o) => { const m = o as SkinnedMesh; if (!m.isSkinnedMesh) return; meshes.push(m.name, ...geometry(m.geometry)); const map = (m.material as { map?: { name: string; image: { data: Uint8Array } } | null }).map; if (map?.name === 'coat') coats.push(map.image.data); });
    const at = line(`${id} ${breed}`, { position: skin.pos, normal: skin.nor, index: skin.idx, skinIndex: skin.si, skinWeight: skin.sw });
    a.dispose();
    return [`${at} meshes:${hash(...meshes)}${coats.length ? ` coat:${hash(...coats)}` : ''}`];
  }),
};

const args = process.argv.slice(2), area = args.find((a) => a in AREAS), after = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
if (!area) throw new Error(`Which area? ${Object.keys(AREAS).join(', ')}`);
const t0 = performance.now(), share = after('--share')?.split('/').map(Number), many = Number(after('--jobs') ?? 1);
/** The lines of every `of`-th job from the `nth` on, each after the number of its job. */
const made = (nth: number, of: number) => AREAS[area]().flatMap((job, i) => (i % of === nth ? job().map((l) => `${i}\t${l}`) : []));
/** The same made in a process of its own. */
const child = (nth: number) => new Promise<string[]>((done, fail) => {
  const c = spawn(process.execPath, [...process.execArgv, process.argv[1], area, '--share', `${nth}/${many}`], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
  let out = '';
  c.stdout.setEncoding('utf8').on('data', (d: string) => (out += d));
  c.on('close', (code) => (code ? fail(new Error(`${area}: share ${nth} of ${many} ended with ${code}`)) : done(out.split('\n').filter(Boolean))));
});
async function run(area: string): Promise<void> {
  const all = many > 1 ? (await Promise.all(Array.from({ length: many }, (_, n) => child(n)))).flat() : made(0, 1);
  const lines = all.map((l) => l.split('\t')).sort(([a], [b]) => +a - +b).map(([, l]) => l), nameOf = (l: string) => l.slice(0, l.search(/ \S+:[0-9a-f]{12}/));
  const file = `tests/fingerprints/${area}.txt`, git = (cmd: string) => execSync(`git ${cmd}`, { encoding: 'utf8' }).trim();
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
    if (!existsSync('tests/fingerprints')) mkdirSync('tests/fingerprints');
    const dirty = git('status --porcelain src') ? ' and changes not committed' : '';
    writeFileSync(file, `# ${area}: made by scripts/dev/fingerprints.ts of src ${git('rev-parse HEAD:src').slice(0, 12)}${dirty}, Node ${process.versions.node}, V8 ${process.versions.v8}, ${process.platform} ${process.arch}\n${lines.join('\n')}\n`);
  }
  console.error(`${area}: ${lines.length} lines in ${((performance.now() - t0) / 1000).toFixed(1)} s`);
}
if (share) process.stdout.write(made(share[0], share[1]).join('\n') + '\n');
else void run(area);
