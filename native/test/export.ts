// What the export writes: whole files, held against each other byte for byte. People with different garments in every style, each
// option of `ExportOptions` alone and some together, game builds of every level, every prop of the library in a hand, all clips,
// and an animal. This is Node's half; native/src/test/area_export.cpp is the same for the C++, line for line.
//
//   npx tsx native/test/export.ts [processes] [--match REGEX]    Node's lines, into native/build-port/node: all of them, or only
//                                                                those whose name matches, beside what is there
//   python native/port.py check export --match '^Knight ' --as NAME --jobs 2        (`dump`: and the first number that differs)
//   npx tsx native/test/export.ts --orders                       writes native/src/extras_orders.cpp (`CLIP_ORDERS`)
//
// A line is a file: `Knight merge`. Its hashes: `json` the text in it, `numbers` each array by what it says of itself,
// `pictures` the PNGs, `file` all of it, and `after` the character once it is exported, which has to be as it was.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import { AnimationClip, type Color, Group, type Mesh, type MeshStandardMaterial, type Object3D, QuaternionKeyframeTrack, VectorKeyframeTrack } from 'three';
import '../../src/node';
import '../../src/animals/species';
import '../../src/animals/wardrobe';
import { type Data, hash } from '../../scripts/dev/hash';
import { exportClips, exportGLTF, type ExportOptions, Flexoid, type FlexoidConfig, makeProp, PRESETS, PROP_IDS, propHandling } from '../../src';
import { Animal } from '../../src/animals/Animal';
import { exportAnimal } from '../../src/animals/export';
import type { AnimalConfig } from '../../src/animals/types';
import { PropPack, propPackData } from '../../src/game/props';
import { Hologram } from '../../src/hologram';
import { handled, handledAs, HANDLED_KINDS } from '../../src/handling';
import type { HoldOptions } from '../../src/hold';

// A relief on a mesh without tangents (real cloth, once its meshes are merged) is turned about by three.js on a canvas it draws it
// on first. No canvas draws pixels that are only numbers, that of src/node.ts as little as a browser's, so the exporter stops there;
// the C++ writes the file. Here the canvas draws them, so that this can be held against what three.js would write.
type Pixels = { data: Uint8ClampedArray; width: number; height: number };
const canvas = OffscreenCanvas.prototype as unknown as { pixels: Pixels; getContext(): { putImageData(p: Pixels): void; drawImage(p: Pixels | { pixels: Pixels }): void; getImageData(): Pixels } }, plain = canvas.getContext;
canvas.getContext = function () {
  const c = plain.call(this);
  c.drawImage = (image) => { const p = 'pixels' in image ? image.pixels : image; c.putImageData({ data: Uint8ClampedArray.from(p.data), width: p.width, height: p.height }); };
  c.getImageData = () => this.pixels;
  return c;
};

// ---- what a file comes to ----------------------------------------------------------------------------------------------------
const KIND = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array } as unknown as Record<number, typeof Uint8Array>;
const MOST = 20000;
type Piece = [string, string];
function read(file: ArrayBuffer | object): Piece[] {
  // (as text it has its pictures in it in a browser and in C++; the canvas of src/node.ts gives the exporter none to write, so they are not compared)
  if (!(file instanceof ArrayBuffer)) return [['json', hash(JSON.stringify(file))]];
  const head = new DataView(file), length = head.getUint32(12, true), text = new TextDecoder().decode(new Uint8Array(file, 20, length)), json = JSON.parse(text), bin = file.byteLength > 28 + length ? file.slice(28 + length) : new ArrayBuffer(0);
  const numbers: Data[] = [], pictures: Data[] = [];
  const array = (name: string, view: number, kind: number) => { const v = json.bufferViews[view]; numbers.push(name, new KIND[kind](bin.slice(v.byteOffset, v.byteOffset + (v.byteLength - (v.byteLength % KIND[kind].BYTES_PER_ELEMENT))))); };
  (json.accessors ?? []).forEach((a: any, i: number) => {
    if (a.sparse) array(`${i} at`, a.sparse.indices.bufferView, a.sparse.indices.componentType), array(`${i} by`, a.sparse.values.bufferView, 5126);
    else array(`${i} ${a.type}`, a.bufferView, a.componentType);
  });
  for (const m of json.images ?? []) { const v = json.bufferViews[m.bufferView]; pictures.push(new Uint8Array(bin, v.byteOffset, v.byteLength)); }
  // (a file of clips has more arrays than a call takes)
  const parts = Array.from({ length: Math.ceil(numbers.length / MOST) || 1 }, (_, i): Piece => [`numbers${i || ''}`, hash(...numbers.slice(i * MOST, (i + 1) * MOST))]);
  return [['json', hash(text)], ...parts, ['pictures', hash(...pictures)], ['file', hash(new Uint8Array(file))]];
}
/** Things that say how they are taken: what the library knows of its own, each kind of `handledAs`, and what a game lays over it. */
const HANDLED: [what: string, make: () => Object3D][] = [
  ...(['cup', 'sack', 'basketball'] as const).map((id): [string, () => Object3D] => [id, () => handled(makeProp(id), propHandling(id)!)]),
  ...HANDLED_KINDS.map((kind): [string, () => Object3D] => [`as a ${kind}`, () => handledAs(makeProp('book'), kind)]),
  ['as a square box', () => handledAs(makeProp('book'), 'box', { at: [0, 0.1, 0], size: [0.08, 0.2, 0.08] })],
  ['as a long box', () => handledAs(makeProp('book'), 'box', { size: [0.2, 0.1, 0.06] })],
  ['as a seat', () => handledAs(makeProp('book'), 'box', undefined, { mass: 4.5, lies: { flat: { base: [0, 0.1, 0], up: [0, 0, 1] } }, spots: { clasp: [0, 0.2, 0.1] }, seats: [{ at: [0, 0.45, 0] }, { at: [0.5, 0.45, 0], turn: 90, tuck: 0.2 }] })],
];
/** Everything about an object that an export moves for a while. */
function state(root: Object3D): Data[] {
  const all: Data[] = [root.parent?.name ?? 'nowhere'];
  const see = (o: Object3D) => {
    all.push(o.name, [...o.position.toArray(), ...o.quaternion.toArray(), ...o.scale.toArray(), Number(o.visible), ...o.matrixWorld.elements, ...((o as Mesh).morphTargetInfluences ?? [])]);
    for (const c of o.children) see(c);
  };
  see(root);
  return all;
}

// ---- what is exported --------------------------------------------------------------------------------------------------------
interface Look { who: string; make: () => Flexoid; as: [what: string, options: ExportOptions, first?: (f: Flexoid) => void][] }
type Options = NonNullable<ConstructorParameters<typeof Flexoid>[1]>;
const person = (preset: string, more: FlexoidConfig = {}, options: Options = {}): Flexoid => new Flexoid({ ...PRESETS[preset as keyof typeof PRESETS], ...more }, { faceResolution: 64, ...options });
/** In the middle of something, somewhere: none of it goes into the file. */
function busy(f: Flexoid): Flexoid {
  const room = new Group();
  room.name = 'room';
  room.add(f.object);
  f.object.position.set(1, 0.5, -2), f.object.quaternion.set(0, 0.6, 0, 0.8), f.object.scale.setScalar(1.5);
  f.play('Run', { fade: 0 }), f.update(0.3);
  return f;
}
const own = (): AnimationClip => new AnimationClip('Own', 1.25, [new QuaternionKeyframeTrack('Head.quaternion', [0, 0.5, 1.25], [0, 0, 0, 1, 0, 0.6, 0, 0.8, 0, 0, 0, 1]), new VectorKeyframeTrack('Hips.position', [0, 1.25], [0, 1, 0, 0, 0.9, 0.1])]);
/** Each as tall as no other: how a fist closes is kept for a body, by the thing's size to the millimetre, so that what was held before would count. */
const holder = (nth: number) => (): Flexoid => new Flexoid({ body: { height: 1.7 + nth / 100 } }, { faceResolution: 32, game: { lod: 3, atlas: 128 } });
function take(f: Flexoid, thing: Object3D, hand: 'L' | 'R' = 'R', how: HoldOptions = {}): void {
  f.release('L'), f.release('R');
  f.hold(thing, hand, how);
}
let packed: PropPack | undefined;
const pack = (): PropPack => (packed ??= new PropPack(propPackData(['lantern', 'knife', 'carbine', 'whip', 'book', { id: 'book', key: 'red', colors: { main: '#aa2211' } }], { lod: 2, atlas: 256 })));
const LIGHT: ExportOptions = { animations: 'none', merge: true, quantize: true, bones: 'used' }, PLAIN: ExportOptions = { animations: 'none' };

const looks = (): Look[] => [
  {
    who: 'Outlaw', make: () => busy(person('Outlaw')), as: [
      ['with clips', { animations: ['Idle', 'Walk', 'DrawPistol'] }],
      ['plain', PLAIN],
      ['own clip', { animations: ['Nod'], extraClips: [own()] }],
      ['as text', { animations: ['Nod'], binary: false }],
      ['no tangents', { ...PLAIN, tangents: false }],
      ['used bones', { animations: ['Idle', 'DrawPistol'], bones: 'used' }],
      ['no relief', { ...PLAIN, faceNormalMap: false }],
      ['small face', { ...PLAIN, faceResolution: 16 }],
      ['merged', { ...PLAIN, merge: true }],
      ['merged bare', { ...PLAIN, merge: true, inkIds: false }],
      ['quantized', { ...PLAIN, quantize: true }],
      ['light', LIGHT],
      ['no body', { animations: ['Idle', 'DrawPistol'], bones: 'used', skeletonOnly: true }],
      ['face', { ...PLAIN, face: true }],
      ['face again', PLAIN, (f) => { f.expression.face = 'grin'; f.update(0.4); }],
      ['face dense', { ...PLAIN, sparse: false }],
      ['face light', LIGHT],
      ['face quantized', { ...PLAIN, quantize: true, sparse: false }],
      ['things out', PLAIN, (f) => void f.thingsOut()],
      ['things light', { ...LIGHT, animations: ['HolsterPistol'] }],
    ],
  },
  // what people wear: capes, robes, sheaths, quivers, wings, a bag, a mail coat; each as it is and as light as it goes
  ...['Nomad', 'Knight', 'Goth', 'Sergeant', 'Bowman', 'Fairy', 'Legionary', 'Templechild', 'ClanMother', 'Samurai', 'Teamaster', 'Trainguard', 'Beekeeper', 'Survivor'].map((who): Look => ({ who, make: () => person(who), as: [['plain', { animations: ['Walk'] }], ['light', { ...LIGHT, animations: ['Walk'] }]] })),
  ...(['realistic', 'semirealistic', 'inked'] as const).flatMap((style) => ['Outlaw', 'Goth', 'Fairy'].map((who): Look => ({ who: `${style} ${who}`, make: () => person(who, { style }), as: [['plain', PLAIN], ['light', { ...LIGHT, face: true }], ['small face', { ...PLAIN, faceResolution: 32 }]] }))),
  { who: 'torn Knight', make: () => person('Knight', { condition: 'torn' }), as: [['plain', PLAIN], ['light', LIGHT]] },
  { who: 'bare', make: () => new Flexoid({}, { faceResolution: 128 }), as: [['plain', PLAIN], ['light', LIGHT], ['small face', { ...PLAIN, faceResolution: 48 }], ['cut out', PLAIN, (f) => f.object.traverse((o) => { if (o.name === 'body_nail') ((o as Mesh).material as MeshStandardMaterial).alphaTest = 0.4; })]] },
  // game builds
  ...['Outlaw', 'Knight', 'Goth', 'Sergeant', 'Survivor'].flatMap((who, i) => ([0, 1, 2, 3] as const).map((lod): Look => ({
    who: `game ${who} ${lod}`, make: () => person(who, {}, { game: { lod, face: (lod + i) % 2 === 0 } }), as: [['plain', { animations: ['Walk'] }], ['quantized', { ...PLAIN, quantize: true, inkIds: false }], ['face', { ...PLAIN, face: true }], ['things out', { ...PLAIN, sparse: false }, (f) => void f.thingsOut()], ['light', LIGHT]],
  }))),
  { who: 'game realistic Outlaw', make: () => { const f = person('Outlaw', { style: 'realistic' }, { game: { lod: 1, face: true } }); f.thingsOut(); return f; }, as: [['plain', PLAIN], ['no tangents', { ...PLAIN, tangents: false }], ['light', LIGHT]] },
  { who: 'game few', make: () => person('Knight', {}, { game: { lod: 2, bones: 'few', lines: 'ink', sharp: true, atlas: 256 } }), as: [['plain', { animations: ['Walk'] }], ['all bones', { ...PLAIN, bones: 'all' }]] },
  { who: 'game glowing', make: () => person('Operator', {}, { game: { lod: 1, sharp: true } }), as: [['plain', PLAIN], ['quantized', { ...PLAIN, quantize: true }]] },
  { who: 'game arms', make: () => person('Outlaw', {}, { game: { only: 'arms' } }), as: [['plain', { animations: ['ViewIdle'] }]] },
  { who: 'game levels', make: () => { const f = person('Goth', {}, { game: [{ lod: 1, face: true }, { lod: 3 }] }); f.setLevel(1); return f; }, as: [['plain', PLAIN], ['first', PLAIN, (f) => f.setLevel(0)]] },
  { who: 'game kept', make: () => Flexoid.fromGameData(Flexoid.gameData(PRESETS.Sergeant, { lod: 2, face: true }, undefined, 'all')), as: [['plain', { animations: ['DrawSword'] }]] },
  // things in the hands: every prop of the library once, some the other way round, some out of a pack
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((of): Look => ({ who: 'hand', make: holder(of), as: PROP_IDS.filter((_, i) => i % 8 === of).map((id) => [id, PLAIN, (f) => take(f, f.prop(id))]) })),
  { who: 'left hand', make: holder(8), as: (['lantern', 'pistol', 'bow', 'book', 'whip', 'umbrella', 'carbine'] as const).map((id) => [id, PLAIN, (f) => take(f, f.prop(id, { mirror: true }), 'L')]) },
  { who: 'made alone', make: holder(9), as: [['hammer', PLAIN, (f) => take(f, makeProp('hammer'), 'R', { fingers: 'pinch' })], ['book', PLAIN, (f) => take(f, makeProp('book', { hand: 0.8, colors: { main: '#335577' } }), 'L')]] },
  // (a thing says how it is taken, and the file says it after it)
  { who: 'handled', make: holder(11), as: HANDLED.map(([what, make]) => [what, PLAIN, (f) => take(f, make())]) },
  // (in C++ the pack's `GameData` is lent to the export, which has the colours and pictures of its things)
  { who: 'packed', make: holder(10), as: ['lantern', 'knife', 'carbine', 'whip', 'book', 'red'].map((key, i) => [key, PLAIN, (f) => take(f, pack().make(key, { mirror: i % 2 === 1 })!, i % 2 ? 'L' : 'R')]) },
];

/** Files of clips alone. */
const clipFiles: [name: string, make: () => Promise<ArrayBuffer>][] = [
  ['clips usual', () => exportClips(new Flexoid({}, { faceResolution: 32 }))],
  ['clips left-handed', () => exportClips(new Flexoid({ leftHanded: true, body: { height: 1.95 } }, { faceResolution: 32 }), { bones: 'used' })],
  ['clips told', () => {
    const f = new Flexoid({ age: 'child' }, { faceResolution: 32 });
    f.workAt('Stir', { height: 0.4 }), f.workAt('Slice', { height: 0.7, ahead: 0.05 }), f.armed('pumpgun');
    return exportClips(f, { animations: ['Stir', 'Slice', 'ViewReload', 'ViewAim', 'Sit', 'Drive', 'Juggle'], extraClips: [own()], bones: 'used' });
  }],
  ['clips one', () => exportClips(person('Sergeant'), { animations: ['DrawSword'] })],
];
const animals: [name: string, config: AnimalConfig, animations?: string[] | 'none'][] = [
  ['dog', { species: 'dog', detail: 0.4 }],
  ['dog pug dressed', { species: 'dog', breed: 'pug', detail: 0.4, wear: { neck: 'collar' } }, 'none'],
  ['dog in glasses', { species: 'dog', detail: 0.4, wear: { face: 'roundglasses' } }, 'none'],
  ...['cat', 'horse', 'duck', 'octopus', 'bee'].map((species): [string, AnimalConfig] => [species, { species, detail: 0.4 }]),
  ['dog realistic', { species: 'dog', breed: 'poodle', detail: 0.4, style: 'realistic' }, ['Walk']],
];

/** A character made of light (`Hologram`), as far as it is no shader: what it is drawn by, what is held, and that all is as before when it is let go of. */
async function hologram(): Promise<string[]> {
  const f = person('Outlaw'), holo = new Hologram({ color: '#ff8855', own: 0.3, lines: 0, time: 7300.5 }), out: string[] = [];
  const say = async (what: string) => {
    const marks: Data[] = [];
    f.object.traverse((o) => marks.push(o.name, String(o.userData.noInk ?? ''), [Number(o.castShadow)]));
    holo.update();
    const light = Object.values((holo as unknown as { uniforms: Record<string, { value: number | Color }> }).uniforms).flatMap(({ value }) => (typeof value === 'number' ? [value] : value.toArray()));
    out.push(line(`hologram ${what}`, [...read(await exportGLTF(f, PLAIN)), ['light', hash(light, [holo.materials.length])], ['marks', hash(...marks)]]));
  };
  f.hold(f.prop('lantern'));
  holo.add(f.object).add(f.object);
  await say('held');
  f.setPart('hat', 'cowboy'), holo.add(f.object);
  await say('changed');
  holo.remove(f.bones.RightHand), holo.time = 12;
  await say('in part');
  holo.remove();
  await say('gone');
  return out;
}

/** A thing to be made, and what its lines are called: known before it is, so that nothing else has to be made. */
interface Job { names: string[]; make: (want: (name: string) => boolean) => Promise<string[]> }
const line = (name: string, of: Piece[]): string => `${name} ${of.map(([k, h]) => `${k}:${h}`).join(' ')}`;
const jobs = (): Job[] => [
  ...looks().map(({ who, make, as }): Job => ({
    names: as.map(([what]) => `${who} ${what}`),
    make: async (want) => {
      const f = make(), out: string[] = [];
      for (const [what, options, first] of as) {
        // (what comes before is done whether its file is asked for or not)
        first?.(f);
        if (options.face) void f.expression, await f.ready;
        if (!want(`${who} ${what}`)) continue;
        const of = read(await exportGLTF(f, options));
        out.push(line(`${who} ${what}`, [...of, ['after', hash(...state(f.object))]]));
      }
      return out;
    },
  })),
  { names: ['hologram held', 'hologram changed', 'hologram in part', 'hologram gone'], make: hologram },
  ...clipFiles.map(([name, make]): Job => ({ names: [name], make: async () => [line(name, read(await make()))] })),
  ...animals.map(([name, config, animations]): Job => ({
    names: [name],
    make: async () => {
      const a = new Animal(config);
      a.object.position.set(1, 2, 3), a.play(a.clipNames[1]), a.update(0.3);
      const of = read(await exportAnimal(a, { animations }));
      return [line(name, [...of, ['after', hash(...state(a.object))]])];
    },
  })),
];

// ---- the order of a clip's fields ---------------------------------------------------------------------------------------------
/** The order native/src/extras.cpp writes them in, by the place they are at; everything else in a clip has one order everywhere. */
const ORDERS: Record<string, string> = {
  '': 'label,group,duration,loop,turn,speed,heading,travels,paced,holds,sized,fine,armed,carry,from,whirl,into,ends,loops,blow,with,hands,tossed,borne,world,takes,works,marks,toEye,gesture,squares,seat,face,work,mirrored,beforeEye,calm,contacts,ways,of,part',
  hands: 'R,L', 'hands.*': 'thing,grip,mouth,prop,from,also,hangs,to',
  world: 'thing,at,prop,made,body,goes,end,up,fwd,from,lets,time,holds,again,hand', works: 'prop,part,keys,hand,held,gone', 'face.keys': 't,face,amount,talk,ease,look,dart,blink',
  whirl: 'cord,from,to,turns,round,leaves', tossed: 'prop,also,hand,ways', borne: 'prop,bone,spot,at,up,fwd,hangs', marks: 't,kind,bone', with: 'clip,left,ahead,yaw', takes: 'height,ahead', blow: 'free,reach,arc,by', seat: 'on,thing,wheel,desk', face: 'keys,rounds',
};
/** What goes without saying, and is not written where a clip says it all the same. */
const SILENT = ['holds', 'held', 'blink'];
async function orders(): Promise<void> {
  const file = await exportClips(new Flexoid({}, { faceResolution: 32 })), json = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 20, new DataView(file).getUint32(12, true))));
  const all: string[] = [];
  let odd = 0;
  for (const { name, extras } of json.animations) {
    const of: string[] = [];
    const see = (place: string, kind: string, o: Record<string, unknown>) => {
      const known = ORDERS[kind].split(','), keys = Object.keys(o), at = keys.map((k) => known.indexOf(k));
      if (at.includes(-1)) throw new Error(`${name}: ${place} says "${keys[at.indexOf(-1)]}", which extras.cpp does not write`);
      const silent = keys.filter((k) => SILENT.includes(k) && (o[k] === false || (Array.isArray(o[k]) && !(o[k] as unknown[]).length)));
      if (silent.length || at.some((x, i) => i && x < at[i - 1])) odd++, of.push(`{"${place}", "${keys.map((k) => (silent.includes(k) ? `${k}=${JSON.stringify(o[k])}` : k)).join(',')}"}`);
    };
    see('', '', extras);
    for (const k of ['hands', 'whirl', 'borne', 'seat', 'face']) if (extras[k]) see(k, k, extras[k]);
    for (const h of ['R', 'L']) if (extras.hands?.[h]) see(`hands.${h}`, 'hands.*', extras.hands[h]);
    for (const k of ['world', 'works', 'tossed', 'marks', 'with']) (extras[k] ?? []).forEach((o: Record<string, unknown>, i: number) => see(`${k}.${i}`, k, o));
    (extras.face?.keys ?? []).forEach((o: Record<string, unknown>, i: number) => see(`face.keys.${i}`, 'face.keys', o));
    if (of.length) all.push(`    {"${name}", {${of.join(', ')}}},`);
  }
  fs.writeFileSync('native/src/extras_orders.cpp', `// Made by \`npx tsx native/test/export.ts --orders\`: which clips have their fields in another order than extras.cpp.\n#include "extras.h"\n\nnamespace fx {\n\nconst Named<Named<Str>>& CLIP_ORDERS() {\n  static const Named<Named<Str>> all{\n${all.join('\n')}\n  };\n  return all;\n}\n\n}  // namespace fx\n`);
  console.log(`native/src/extras_orders.cpp: ${odd} objects of ${all.length} clips, out of ${json.animations.length}`);
}

// ---- running -----------------------------------------------------------------------------------------------------------------
const OUT = 'native/build-port/node', args = process.argv.slice(2), after = (flag: string) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
/** Some of the lines, each after the number of its job, as scripts/dev/fingerprints.ts writes them. */
async function make(nth: number, shares: number, only: Set<number> | null, match: RegExp | null): Promise<void> {
  const all = jobs(), want = (name: string) => !match || match.test(name);
  let k = 0;
  for (let i = 0; i < all.length; i++) {
    if ((only && !only.has(i)) || !all[i].names.some(want) || k++ % shares !== nth) continue;
    for (const l of await all[i].make(want)) process.stdout.write(`${i}\t${l}\n`);
  }
}
async function run(): Promise<void> {
  const { build } = await import('esbuild'), many = Number(args.find((a) => /^\d+$/.test(a)) ?? 4), match = after('--match'), there = `${OUT}/export.jobs`;
  fs.mkdirSync(OUT, { recursive: true });
  await build({
    entryPoints: ['native/test/export.ts'], bundle: true, platform: 'node', format: 'esm', target: 'node24', outfile: `${OUT}/export.mjs`, external: ['esbuild'], logLevel: 'warning',
    supported: { 'exponent-operator': false },
    // (that of native/ has a `three` of its own)
    tsconfig: 'tsconfig.json',
    banner: { js: `{\n${fs.readFileSync('scripts/dev/pow.mjs', 'utf8')}}\nimport { createRequire as requireOf } from 'node:module';\nconst require = requireOf(import.meta.url);` },
  });
  const start = (more: string[]) => new Promise<string>((done, fail) => {
    const p = spawn(process.execPath, [`${OUT}/export.mjs`, 'export', ...more], { stdio: ['ignore', 'pipe', 'inherit'], windowsHide: true });
    // (a program without a window is kept on the slow cores otherwise)
    try { if (p.pid) os.setPriority(p.pid, os.constants.priority.PRIORITY_ABOVE_NORMAL); } catch { /* then slowly */ }
    let said = '';
    p.stdout.setEncoding('utf8').on('data', (d: string) => (said += d));
    p.on('close', (code) => (code ? fail(new Error(`${more.join(' ')} ended with ${code}`)) : done(said)));
  });
  if (args.includes('--orders')) return void process.stdout.write(await start(['--made-orders']));
  const t0 = performance.now(), nameOf = (l: string) => l.slice(l.indexOf('\t') + 1).split(/ \S+:[0-9a-f]{12}/)[0];
  const made = (await Promise.all(Array.from({ length: many }, (_, i) => start(['--share', `${i}/${many}`, ...(match ? ['--match', match] : [])])))).join('').split('\n').filter(Boolean);
  // (by its name, not its number: that is another one as soon as somebody puts a look before it)
  const all = new Map((match && fs.existsSync(there) ? fs.readFileSync(there, 'utf8').split('\n').filter(Boolean) : []).map((l) => [nameOf(l), l]));
  for (const l of made) all.set(nameOf(l), l);
  const lines = [...all.values()].sort((a, b) => parseInt(a) - parseInt(b));
  for (const [file, text] of [[there, lines], [`${OUT}/export.txt`, lines.map((l) => l.slice(l.indexOf('\t') + 1))]] as const) fs.writeFileSync(`${file}.${process.pid}`, `${text.join('\n')}\n`), fs.renameSync(`${file}.${process.pid}`, file);
  console.log(`export: ${made.length} lines made in ${((performance.now() - t0) / 1000).toFixed(0)} s, ${lines.length} there`);
}
const share = after('--share')?.split('/').map(Number);
(args.includes('--made-orders') ? orders() : share ? make(share[0], share[1], after('--only') ? new Set(after('--only')!.split(',').map(Number)) : null, after('--match') ? new RegExp(after('--match')!) : null) : run()).catch((e: Error) => { console.error(e.stack); process.exit(2); });
