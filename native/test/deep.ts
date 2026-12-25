// The deep check: what the fingerprints (scripts/dev/prints.ts) do not have of a garment, which they make only new, on the usual
// body and close up, and of a prop, which they make only as it usually is. Here each is made worn, ragged and torn, in every
// variant, with each slider at both ends, on other bodies, with a limb missing, over and under other clothes and at the levels a
// game draws. This is Node's half; native/src/test/area_deep.cpp is the same for the C++, line for line.
//
//   npx tsx native/test/deep.ts [processes] [--match REGEX]     Node's lines, once and again when src/ changes, into native/build-port/node:
//                                                               all of them, or only those whose name matches, beside what is there;
//                                                               with --missing only those that are not there yet
//   python native/port.py check deep --match '^top jacket ' --leaves parts/tops --as NAME --jobs 2         (`dump`: and the first number that differs)
//
// A line is a garment or a prop and a group of cases: `top jacket wear`, `prop axe moves`. Its hashes are named by the case and the
// channel, `torn/lining`; `rest` is all that is not the garment's own: the body under it and what else is worn.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import type { BufferGeometry, Mesh, Object3D, SkinnedMesh } from 'three';
import { Vector3 } from 'three';
import '../../src/node';
import '../../src/parts/all';
import { type Data, hash } from '../../scripts/dev/hash';
import { CONDITIONS, type FlexoidConfig, type PartSelection } from '../../src/config';
import { Flexoid } from '../../src/Flexoid';
import type { GameArrays, GameOptions } from '../../src/game/data';
import { listParts, type PartDef, type SlotId, SLOTS } from '../../src/parts/types';
import type { Filed } from '../../src/parts/worlds';
import { getProp, makeProp, PROP_IDS, propPart, propPieces, propSpots, type PropOptions } from '../../src/props';

type Hashes = [string, string][];
const line = (name: string, of: Hashes) => `${name} ${of.map(([k, h]) => `${k}:${h}`).join(' ')}`;
const geometry = (g: BufferGeometry): Data[] => [...Object.entries(g.attributes).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, a]) => a.array as Float32Array), g.index!.array as Uint32Array];

// ---- garments ----------------------------------------------------------------------------------------------------------------
type Worn = Record<string, string>;
interface Case { name: string; config: FlexoidConfig }

/** What a garment is tried with: a few outfits a slot, of the first files' clothes alone. The last is worn ragged, all of it. */
const HOODED: Worn = { cape: 'hooded', neck: 'scarf' };
const OUTFITS: Record<SlotId, Record<string, Worn>> = {
  hair: { cap: { hat: 'cap', top: 'coat', neck: 'scarf' }, hood: { cape: 'hooded', top: 'tee' }, plate: { top: 'plate', cape: 'classic' } },
  beard: { scarf: { top: 'coat', neck: 'scarf' }, hood: { cape: 'hooded', top: 'robe' }, plate: { top: 'plate', hat: 'knight' } },
  hat: { long: { hair: 'long', top: 'coat', neck: 'scarf' }, hood: { hair: 'bun', cape: 'hooded', top: 'tee' }, afro: { hair: 'afro', beard: 'full', top: 'plate' } },
  glasses: { cap: { hat: 'cap', hair: 'long' }, hood: { hair: 'bob', ...HOODED }, knight: { hat: 'knight' } },
  top: { hood: { ...HOODED, bottom: 'jeans', belt: 'utility' }, skirt: { bottom: 'longskirt', harness: 'bandolier', boots: 'tall' }, cargo: { bottom: 'cargo', cape: 'classic', back: 'backpack', hair: 'long' } },
  bottom: { coat: { top: 'coat', boots: 'tall', belt: 'utility' }, hood: { top: 'tunic', ...HOODED, boots: 'sneakers' }, plate: { top: 'plate', legs: 'wraps', boots: 'combat' } },
  boots: { cargo: { bottom: 'cargo', top: 'coat' }, skirt: { bottom: 'longskirt', top: 'tee' }, jeans: { bottom: 'jeans', legs: 'shinguards' } },
  gloves: { coat: { top: 'coat' }, plate: { top: 'plate', arms: 'bracer' }, longsleeve: { top: 'longsleeve', arms: 'wraps' } },
  cape: { coat: { top: 'coat', neck: 'scarf', belt: 'utility' }, plate: { top: 'plate', back: 'backpack', hair: 'long' }, dress: { top: 'dress', harness: 'bandolier' } },
  neck: { hood: { top: 'coat', cape: 'hooded' }, plate: { top: 'plate', hair: 'long' }, hoodie: { top: 'hoodie', harness: 'straps' } },
  back: { coat: { top: 'coat', cape: 'classic' }, hood: { top: 'plate', ...HOODED }, robe: { top: 'robe', harness: 'bandolier' } },
  belt: { coat: { top: 'coat', bottom: 'cargo' }, robe: { top: 'robe', cape: 'classic' }, skirt: { top: 'tee', bottom: 'skirt', harness: 'bandolier' } },
  harness: { coat: { top: 'coat', neck: 'scarf' }, plate: { top: 'plate', cape: 'classic' }, dress: { top: 'dress', belt: 'utility' } },
  arms: { coat: { top: 'coat' }, plate: { top: 'plate' }, longsleeve: { top: 'longsleeve' } },
  legs: { cargo: { bottom: 'cargo', boots: 'tall' }, robe: { top: 'robe' }, jeans: { bottom: 'jeans', boots: 'sneakers', top: 'coat' } },
  mask: { hood: { ...HOODED, top: 'coat' }, cap: { hat: 'cap', hair: 'long' }, beard: { beard: 'long', hair: 'bun' } },
  shoulders: { coat: { top: 'coat', neck: 'scarf' }, plate: { top: 'plate', cape: 'classic' }, tunic: { top: 'tunic', harness: 'bandolier' } },
  hip: { coat: { top: 'coat', belt: 'utility', bottom: 'jeans' }, plate: { top: 'plate', bottom: 'plate' }, robe: { top: 'robe', cape: 'classic' } },
  wear: { coat: { top: 'coat', bottom: 'cargo' }, tee: { top: 'tee', bottom: 'shorts' }, dress: { top: 'dress', hat: 'cap', boots: 'tall' } },
  falseleg: { cargo: { bottom: 'cargo', boots: 'tall' }, skirt: { bottom: 'longskirt', boots: 'sneakers' }, coat: { top: 'coat', bottom: 'jeans' } },
  falsehand: { coat: { top: 'coat' }, tee: { top: 'tee', arms: 'bracer' }, plate: { top: 'plate' } },
  aid: { coat: { top: 'coat', bottom: 'jeans' }, hood: { top: 'robe', ...HOODED }, plate: { top: 'plate' } },
  ears: { cap: { hat: 'cap', hair: 'long' }, hood: { hair: 'bun', ...HOODED }, knight: { hat: 'knight' } },
  marks: { tee: { top: 'tee', bottom: 'shorts' }, dress: { top: 'dress', boots: 'tall' }, coat: { top: 'coat', bottom: 'jeans' } },
};
/** What the clothes on a limb look like where it ends. */
const ON_LIMBS: SlotId[] = ['top', 'bottom', 'boots', 'gloves', 'arms', 'legs', 'hip', 'falseleg', 'falsehand', 'aid'];

/** A garment alone: on a slot for a missing limb with that limb missing. */
function alone(p: PartDef, more: FlexoidConfig = {}, sel: Partial<PartSelection> = {}): FlexoidConfig {
  const { parts, ...rest } = more, missing = p.slot === 'falseleg' ? { leg: 'L' as const } : p.slot === 'falsehand' ? { hand: 'R' as const } : undefined;
  return { ...(missing ? { missing } : {}), ...rest, parts: { ...parts, [p.slot]: { id: p.id, ...sel } } } as FlexoidConfig;
}
/** What of a figure is a garment's own, channel by channel, and the rest. */
function figure(of: Hashes, p: PartDef, { name, config }: Case): void {
  const f = new Flexoid(config, { faceResolution: 64 }), by: Record<string, Data[]> = {};
  f.object.traverse((o) => { const m = o as SkinnedMesh; if (m.isSkinnedMesh) (by[m.name.startsWith(`${p.slot}_`) ? m.name.slice(p.slot.length + 1) : 'rest'] ??= []).push(m.name, ...geometry(m.geometry)); });
  const kept = Object.values(f.carry);
  if (kept.length) by.carry = kept.flatMap((k): Data[] => [`${k.id} ${k.bone} ${k.slot} ${k.holds} ${yes(k.thing)} ${yes(k.filled)} ${yes(k.inside)}`, k.node.position.toArray(), k.node.quaternion.toArray(), k.pull]);
  f.dispose();
  for (const [k, all] of Object.entries(by)) of.push([`${name}/${k}`, hash(...all)]);
}
/** A game build, array by array (area_people.cpp has the same for the presets). */
function game(of: Hashes, at: string, config: FlexoidConfig, o: GameOptions, all: boolean): void {
  const d = Flexoid.gameData(config, o, undefined, all ? 'all' : []);
  const put = (what: string, data: Record<string, Data | null | undefined>) => { for (const [k, x] of Object.entries(data)) if (x != null) of.push([`${at}/${what}${k}`, hash(x)]); };
  const mesh = (what: string, a: GameArrays | null | undefined) => { if (a) put(`${what}/`, { position: a.position, normal: a.normal, uv: a.uv, inkId: a.inkId, color: a.color, skinIndex: a.skinIndex, skinWeight: a.skinWeight, index: a.index, ...Object.fromEntries((['shapes', 'turns', 'tints'] as const).filter((k) => a[k]).map((k) => [k, hash(...Object.entries(a[k]!).flat())])) }); };
  put('', { skeleton: d.source!.skeleton, atlas: d.atlas, made: d.made, glow: d.glow, relief: d.relief, stuff: d.stuff, carry: JSON.stringify(d.carry ?? null) });
  mesh('opaque', d.opaque), mesh('face', d.face), mesh('glass', d.glass);
  for (const t of d.things ?? []) mesh(t.id, t.arrays);
}

const list = (l?: readonly string[] | null) => (l ? `[${l.join()}]` : '-'), num = (x?: number | null) => (x == null ? '-' : String(x)), yes = (x: unknown) => (x ? 'yes' : 'no');
const files = (f: Filed): string => [f, ...(f.also ?? [])].map((a) => `${list(a.eras)} ${list(a.cultures)} ${list(a.genres)}`).join(' | ');
const channels = (all: PartDef['channels']) => Object.entries(all).map(([k, c]) => `channel ${k}: ${c.label}, ${c.color} ${c.kind ?? 'cloth'} ${num(c.opacity ?? 1)} ${yes(c.ink !== false)}`);
/** All a garment says of itself in words and numbers, a line each. */
const garment = (p: PartDef): string[] => [
  p.label, `filed ${files(p)}`, `themes ${list(p.themes)}`, `tags ${(p.tags ?? []).filter((t) => t !== 'weapon').join()}`,
  ...Object.entries(p.keeps ?? {}).map(([k, holds]) => `keeps ${k}: ${holds}`),
  ...Object.entries(p.variants ?? {}).map(([k, v]) => `variant ${k}: ${v.label}, ${list(v.tags)} from ${num(v.from)}`),
  ...Object.entries(p.shape ?? {}).map(([k, s]) => `slider ${k}: ${s.label}, ${num(s.min)} to ${num(s.max)}, ${num(s.base)}: ${s.about}`),
  ...channels(p.channels),
  p.hat ? `hat ${num(p.hat.line)} ${p.hat.hair ?? 'tuck'} ${yes(p.hat.hidesEars)} ${num(p.hat.low)} ${p.hat.band ? p.hat.band.map(num).join() : '-'}` : 'no hat',
];

/** And what of it src/parts/about.ts may have filled in: it can only be compared once that is there. */
const table = (p: PartDef): string[] => [p.about ?? '', `walks ${list(p.walks)}`, `frame ${p.frame ?? ''}`, ...(p.tags?.includes('weapon') ? ['weapon'] : [])];

type Job = [name: string, make: (of: Hashes) => void];
function garments(): Job[] {
  return SLOTS.flatMap((slot) => listParts(slot).flatMap((p): Job[] => {
    const cases = (group: string, all: Case[]): Job[] => (all.length ? [[`${slot} ${p.id} ${group}`, (of) => { for (const c of all) figure(of, p, c); }]] : []);
    const variants = Object.keys(p.variants ?? {}), sliders = Object.entries(p.shape ?? {}), out = Object.entries(OUTFITS[slot]);
    return [
      [`${slot} ${p.id} says`, (of) => { of.push(['words', hash(...garment(p))]); }],
      ...cases('wear', CONDITIONS.map((condition) => ({ name: condition, config: alone(p, { condition }) }))),
      ...cases('variants', variants.flatMap((variant) => ['pristine', 'torn'].map((c) => ({ name: `${variant}-${c}`, config: alone(p, { condition: c as 'torn' }, { variant }) })))),
      ...cases('sliders', sliders.flatMap(([k, s]) => [{ name: `${k}-least`, config: alone(p, {}, { shape: { [k]: s.min } }) }, { name: `${k}-most`, config: alone(p, {}, { shape: { [k]: s.max } }) }])),
      ...cases('styles', slot === 'hair' || slot === 'beard' ? [{ name: 'realistic', config: alone(p, { style: 'realistic' }) }, { name: 'cartoon', config: alone(p, { style: 'cartoon' }) }] : []),
      ...cases('mirror', p.keeps || slot === 'aid' ? [{ name: 'mirror', config: alone(p, {}, { mirror: true }) }, { name: 'empty', config: alone(p, {}, { filled: false }) }, { name: 'both', config: alone(p, { condition: 'torn' }, { mirror: true, filled: false }) }] : []),
      ...cases('bodies', [
        { name: 'woman', config: alone(p, { build: 'slight', frame: 'feminine', body: { height: 1.55, bust: 0.9 } }) },
        { name: 'big', config: alone(p, { build: 'heavy', body: { height: 1.98 }, condition: 'ragged' }) },
        { name: 'child', config: alone(p, { age: 'child' }) },
      ]),
      ...cases('limbs', ON_LIMBS.includes(slot) ? [{ name: 'high', config: alone(p, { missing: { leg: 'R', legAt: 'thigh', hand: 'L', handAt: 'forearm' } }) }, { name: 'low', config: alone(p, { missing: { leg: 'L', legAt: 'shin', hand: 'R', handAt: 'wrist' }, condition: 'torn' }) }] : []),
      ...cases('outfits', out.map(([name, parts], i) => ({ name, config: alone(p, { parts, ...(i === out.length - 1 ? { condition: 'ragged' } : {}) } as FlexoidConfig) }))),
      // (what one figure needs: near, its face moves; further off its things may be out; in a crowd it may be in rags)
      [`${slot} ${p.id} levels`, (of) => {
        game(of, '1', alone(p), { lod: 1, face: true }, false);
        game(of, '2', alone(p, { condition: 'worn' }), { lod: 2 }, true);
        game(of, '3', alone(p, { condition: 'ragged' }), { lod: 3 }, false);
      }],
    ];
  }));
}

// ---- props -------------------------------------------------------------------------------------------------------------------
const triple = (a?: readonly number[] | null) => (a ? `[${a.map((x) => num(x + 0)).join()}]` : '-');
const pieces = (of: Hashes, at: string, id: string, o: PropOptions): void => { for (const q of propPieces(id as never, o)) of.push([`${at}/${q.part ? `${q.part}/` : ''}${q.channel}`, hash(...geometry(q.geometry), q.sink.grids, q.sink.frame, q.sink.pos, q.sink.nor, q.sink.uv)]); };
/** A thing as it is in a scene: where each of its nodes is, whether it is shown, how far it is bent. */
function scene(g: Object3D): Data[] {
  const out: Data[] = [];
  g.updateMatrixWorld(true);
  g.traverse((o) => { out.push(`${o.name} ${yes(o.visible)}`, o.matrixWorld.elements); const m = o as Mesh; if (m.isMesh && m.morphTargetInfluences?.length) out.push(m.morphTargetInfluences); });
  return out;
}
/** All a prop says of itself, a line each; and what its cords do with a few points. */
function thing(id: string): string[] {
  const p = getProp(id)!, out = [p.label, `about ${p.about}`, `kind ${p.kind ?? ''}`, `filed ${files(p)}`, `ages ${list(p.ages)}`, `grip ${p.grip} ${yes(p.pinch)} ${yes(p.wide)} ${yes(p.hangs)} ${num(p.tall)} ${p.thick == null ? '-' : (typeof p.thick === 'number' ? [p.thick, p.thick] : p.thick).map(num).join()}`, ...channels(p.channels)];
  if (p.draws) out.push(`draws ${num(p.draws.reach)} ${triple(p.draws.nock)} ${(p.draws.with ?? []).join()}`);
  for (const [k, m] of Object.entries(p.moves ?? {})) out.push(`move ${k}: ${m.about}, ${triple(m.at)} ${triple(m.slide)} ${triple(m.turn)} ${yes(m.loose)} ${yes(m.shift)} ${m.hand ? `${triple(m.hand.at)} ${triple(m.hand.up)} ${triple(m.hand.fwd)}` : '-'}`);
  for (const [k, c] of Object.entries(p.cords ?? {})) {
    out.push(`cord ${k}: ${c.about}, ${triple(c.at)} ${triple(c.out ?? [0, 0, 1])} ${[c.length, c.thick, c.points, c.taper ?? 1, c.weight ?? 0, c.stiff ?? 0, c.drag ?? 0.35, c.tip ?? 0, c.tipThick ?? 0, c.runs, c.other, c.idle].map(num).join(' ')}`);
    const o = c.opens;
    if (o) out.push(`opens ${o.part ?? ''} ${num(o.from ?? 2)} ${yes(o.thrown)} ${num(o.rate ?? 9)} ${yes(o.level)} ${num(o.holds ?? 1)}`);
    if (o?.to) for (let i = 0; i < 24; i++) { const q = new Vector3(0.05 * Math.sin(i * 1.7), 0.05 * Math.cos(i * 2.3), -0.2 + i * 0.03), r = q.clone(); o.to(q, r); out.push(`to ${i} ${triple(r.toArray())}`); }
    if (c.rest) for (let i = 0; i <= 10; i++) out.push(`rest ${i} ${triple(c.rest(i / 10))}`);
  }
  for (const [name, o] of [['usual', {}], ['small', { hand: 0.85, body: 1.2 }], ['mirror', { mirror: true }]] as [string, PropOptions][]) for (const [k, s] of Object.entries(propSpots(id as never, o) ?? {})) out.push(`spot ${name} ${k} ${triple(s)}`);
  return out;
}
function props(): Job[] {
  return PROP_IDS.flatMap((id): Job[] => {
    const moves = Object.keys(getProp(id)!.moves ?? {});
    return [
      [`prop ${id} says`, (of) => { of.push(['words', hash(...thing(id))]); }],
      [`prop ${id} wear`, (of) => { for (const condition of CONDITIONS) for (const plain of [false, true]) pieces(of, plain ? `${condition}-plain` : condition, id, { condition, plain }); }],
      [`prop ${id} sizes`, (of) => { pieces(of, 'small', id, { hand: 0.83, body: 0.75, tall: 0.7, across: 0.3 }); pieces(of, 'big', id, { hand: 1.17, body: 1.2, tall: 1.1, condition: 'torn' }); }],
      [`prop ${id} made`, (of) => {
        for (const [at, o] of [['usual', {}], ['mirror', { mirror: true, hand: 1.1, condition: 'pristine' }]] as [string, PropOptions][]) {
          const g = makeProp(id, o), u = g.userData, all: Data[] = [];
          g.traverse((x) => { const m = x as Mesh; if (!m.isMesh) return; all.push(m.name, ...geometry(m.geometry)); for (const s of m.geometry.morphAttributes.position ?? []) all.push(s.name, s.array as Float32Array); });
          of.push([`${at}/meshes`, hash(...all)], [`${at}/scene`, hash(...scene(g))]);
          of.push([`${at}/says`, hash(`${yes(u.pinch)} ${list(u.bends ?? [])} ${u.strung ? `${num(u.strung.reach)} ${triple(u.strung.nock)} ${list(u.strung.with)}` : '-'}`, (u.girth ?? []) as number[])]);
        }
      }],
      ...(moves.length ? [[`prop ${id} moves`, (of) => { for (const name of moves) { const g = makeProp(id); for (const [when, k] of [['rest', 0], ['half', 0.5], ['end', 1]] as [string, number][]) { propPart(g, name, k); of.push([`${name}/${when}`, hash(...scene(g))]); } } }] as Job] : []),
    ];
  });
}

// ---- running -----------------------------------------------------------------------------------------------------------------
const OUT = 'native/build-port/node', args = process.argv.slice(2), after = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
const abouts = (): Job[] => SLOTS.flatMap((slot) => listParts(slot).map((p): Job => [`${slot} ${p.id} about`, (of) => { of.push(['words', hash(...table(p))]); }]));
const jobs = (): Job[] => [...garments(), ...props(), ...abouts()];
/** Some of the lines, each after the number of its job, as scripts/dev/fingerprints.ts writes them. */
function make(nth: number, shares: number, only: Set<number> | null, match: RegExp | null): void {
  jobs().forEach(([name, job], i) => {
    // (scattered: a garment's groups come one after another, and its game builds take the longest)
    if ((only && !only.has(i)) || (match && !match.test(name)) || (Math.imul(i, 0x9e3779b1) >>> 16) % shares !== nth) return;
    const of: Hashes = [];
    job(of);
    process.stdout.write(`${i}\t${line(name, of)}\n`);
  });
}
/** The lines that are kept, by the number of their job. */
const THERE = `${OUT}/deep.jobs`, kept = () => new Map((fs.existsSync(THERE) ? fs.readFileSync(THERE, 'utf8') : '').split('\n').filter(Boolean).map((l): [number, string] => [parseInt(l), l]));
function keep(by: Map<number, string>): void {
  const lines = [...by].sort(([a], [b]) => a - b).map(([, l]) => l);
  for (const [file, text] of [[THERE, lines], [`${OUT}/deep.txt`, lines.map((l) => l.slice(l.indexOf('\t') + 1))]] as const) fs.writeFileSync(`${file}.new`, `${text.join('\n')}\n`), fs.renameSync(`${file}.new`, file);
}
async function run(): Promise<void> {
  const { build } = await import('esbuild'), many = Number(args.find((a) => /^\d+$/.test(a)) ?? 6), match = after('--match'), missing = args.includes('--missing');
  fs.mkdirSync(OUT, { recursive: true });
  await build({
    entryPoints: ['native/test/deep.ts'], bundle: true, platform: 'node', format: 'esm', target: 'node24', outfile: `${OUT}/deep.mjs`, external: ['esbuild'], logLevel: 'warning',
    supported: { 'exponent-operator': false },
    banner: { js: `{\n${fs.readFileSync('scripts/dev/pow.mjs', 'utf8')}}\nimport { createRequire as requireOf } from 'node:module';\nconst require = requireOf(import.meta.url);` },
  });
  const t0 = performance.now(), by = match || missing ? kept() : new Map<number, string>();
  let made = 0;
  await Promise.all(Array.from({ length: many }, (_, i) => new Promise<void>((done, fail) => {
    const p = spawn(process.execPath, [`${OUT}/deep.mjs`, 'deep', '--share', `${i}/${many}`, ...(match ? ['--match', match] : []), ...(missing ? ['--missing'] : [])], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
    // (a program without a window is kept on the slow cores otherwise)
    try { if (p.pid) os.setPriority(p.pid, os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch { /* then slowly */ }
    let said = '';
    // (what is made can be compared while the rest is on its way)
    p.stdout.setEncoding('utf8').on('data', (d: string) => { const lines = (said + d).split('\n'); said = lines.pop()!; for (const l of lines) { by.set(parseInt(l), l); if (++made % 50 === 0) keep(by); } });
    p.on('close', (code) => (code ? fail(new Error(`share ${i} ended with ${code}`)) : done()));
  })));
  keep(by);
  console.log(`deep: ${made} lines made in ${((performance.now() - t0) / 1000).toFixed(0)} s, ${by.size} there of ${jobs().length}`);
}
const share = after('--share')?.split('/').map(Number);
const there = share && args.includes('--missing') ? kept() : null;
if (share) make(share[0], share[1], after('--only') ? new Set(after('--only')!.split(',').map(Number)) : there ? new Set(jobs().map((_, i) => i).filter((i) => !there.has(i))) : null, after('--match') ? new RegExp(after('--match')!) : null);
else run().catch((e: Error) => { console.error(e.message); process.exit(2); });
