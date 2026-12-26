// Somebody who is alive in a game: shown out of a build that was kept, near and far, changed while they walk, with things the
// clips ask for, with a build that somebody else makes, seen through their own eyes. The other areas have what is made; this
// one has what is done with it afterwards. This is Node's half; native/src/test/area_played.cpp is the same for the C++, line
// for line. How both are called: native/test/notes.ts.
//
// The jobs `pack …` give each side's packs to the other: each writes its own into native/build-port/tmp/played and reads
// the other's there. A side that finds none says so, and its line is another one then. So the first time:
//   npx tsx native/test/played.ts 4                                     (Node's packs are there now)
//   python native/port.py check played --as played --jobs 4             (and the C++'s: only the lines `pack` still differ)
//   npx tsx native/test/played.ts 4 --match '^pack '                    (Node has read them)
//   python native/port.py check played --match '^pack ' --as played
import fs from 'node:fs';
import { type BufferGeometry, Group, type Mesh, type MeshStandardMaterial, Object3D, Quaternion, Vector3 } from 'three';
import '../../src/node';
import '../../src/parts/all';
import { type Data, hash } from '../../scripts/dev/hash';
import { CLIP_INFO, type ClipName } from '../../src/anim/clips';
import type { ClipMark } from '../../src/anim/gait';
import { limiting } from '../../src/anim/limits';
import type { CarryId } from '../../src/carry';
import { cordsOf } from '../../src/cord';
import { BONE_NAMES } from '../../src/core/bones';
import type { FlexoidConfig } from '../../src/config';
import { type BuildWorker, type ClipProp, Flexoid } from '../../src/Flexoid';
import { type GameData, type GameOptions, tintGame } from '../../src/game/data';
import { packGame, unpackGame } from '../../src/game/pack';
import { clipProps, packProps, type PropAsk, PropPack, propPackData, unpackProps } from '../../src/game/props';
import { localWorker } from '../../src/game/serve';
import { graspsFor, gripOn, handledAs } from '../../src/handling';
import { PlayFigure } from '../../src/play';
import { makeProp, type PropId } from '../../src/props';
import { Aimer } from '../../src/world/aim';
import { FirstPerson } from '../../src/world/firstperson';
import { armWithin, handEnd, handTo, leanTrunk, legWithin, stepEnd, stepTo, turnChest, turnHead } from '../../src/world/legs';
import { area, type Job, type Json, Log, type Notes, ordered, refusal } from './notes';

const SIDES = ['L', 'R'] as const;
/** Turned about its up. */
const face = (o: Object3D, by: number): void => void o.quaternion.set(0, Math.sin(by / 2), 0, Math.cos(by / 2));

// ---- who it is -------------------------------------------------------------------------------------------------------------
/**
 * A swordsman of real stuff who sees with one glass, a sailor with a hook, a wooden leg and a crutch, a lady in a long
 * skirt and a cape with a dagger, and a left-handed child of a cartoon with a backpack and a pistol. (Drawn as coarsely as
 * can be: this is about what is done with them.)
 */
const PEOPLE: Record<string, string> = {
  guard: '{"style":"realistic","detail":0.3,"parts":{"hair":"short","top":"gambeson","bottom":"hose","boots":"tall","glasses":"monocle","hip":"scabbard","hat":null}}',
  sailor: '{"detail":0.3,"missing":{"leg":"L","hand":"R"},"parts":{"hair":"ponytail","top":"tee","bottom":"shorts","boots":"sneakers","falseleg":"pegleg","falsehand":"hook","aid":"crutch","hip":"flashlight"}}',
  lady: '{"frame":"feminine","style":"semirealistic","detail":0.3,"parts":{"hair":"ponytail","top":"tee","bottom":"longskirt","boots":"tall","cape":"classic","neck":"amulet","glasses":"round","hip":"dagger"}}',
  pupil: '{"age":"child","leftHanded":true,"style":"cartoon","detail":0.3,"parts":{"hair":"pigtails","top":"hoodie","bottom":"shorts","boots":"sneakers","back":"backpack","belt":"gunbelt","glasses":"goggles"}}',
};
const WHO = Object.keys(PEOPLE);
const config = (who: string): FlexoidConfig => JSON.parse(PEOPLE[who]);
/**
 * The same with lips of a colour nobody else has. A full build shows a face that was painted finer before where there is
 * one, whoever it was painted for (`faceTextures`): what a line says of it would go by what came before it in its process.
 */
const lips = (who: string, nth: number): FlexoidConfig => ({ ...config(who), colors: { mouth: `#a0404${nth}` } });
/** The clips that take what they keep, and put it back. */
const DRAWS: Record<string, [ClipName, ClipName]> = { guard: ['DrawSword', 'SheatheSword'], sailor: ['BeltTake', 'BeltPut'], lady: ['DrawDagger', 'SheatheDagger'], pupil: ['DrawPistol', 'HolsterPistol'] };
/** From as far off as a figure is made for. */
const FAR: GameOptions = { lod: 3, atlas: 256, detail: 0.3 };
/** Two levels: one with a face, one from far off. (What is relief in the guard's cloth wants a picture of 512.) */
const near = (who: string): GameOptions[] => [{ lod: 2, face: true, detail: 0.3, atlas: who === 'guard' ? 512 : 256 }, { ...FAR }];
const keptBuild = (who: string): GameData => Flexoid.gameData(config(who), near(who), undefined, 'all', ['Walk', 'Jump', ...DRAWS[who]]);

// ---- how it is written down ------------------------------------------------------------------------------------------------
/** A pack as words: its fields in the order of the alphabet, and for an array what it is of, how long, and its hash. What says nothing (null, false, 0, empty) is left out: whether a pack says so is each side's own affair. */
function wordsOf(bytes: Uint8Array): (v: Json, name?: string) => string {
  const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(8, true), body = (12 + length + 3) & ~3, size: Record<string, number> = { f32: 4, u8: 1, u16: 2, u32: 4 };
  const words = (v: Json, name = ''): string => {
    if (Array.isArray(v)) return `[${v.map((x) => words(x)).join()}]`;
    if (!v || typeof v !== 'object') return JSON.stringify(v);
    if (v.$ === 'n') return v.v as string;
    if (typeof v.$ === 'string') return `${v.$} ${v.n as number} ${hash(bytes.slice(body + (v.at as number), body + (v.at as number) + (v.n as number) * size[v.$]))}`;
    const all = Object.keys(v).map((k): [string, string] => [k, words(v[k], k)]).filter(([, x]) => !NOTHING.includes(x));
    // (the parts lie over each other as they stand)
    if (name !== 'parts') all.sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${all.map(([k, x]) => `${k}:${x}`).join()}}`;
  };
  return words;
}
const NOTHING = ['null', 'false', '0', '""', '[]', '{}'];
const headOf = (bytes: Uint8Array): Record<string, Json> => JSON.parse(new TextDecoder().decode(bytes.subarray(12, 12 + new DataView(bytes.buffer, bytes.byteOffset).getUint32(8, true))));
/** Each field of a pack for itself, all arrays and all fields of a build that way. */
function sayPack(to: Notes, at: string, bytes: Uint8Array): void {
  const head = headOf(bytes), words = wordsOf(bytes);
  for (const k of Object.keys(head).sort()) {
    const said = words(head[k], k);
    if (!NOTHING.includes(said)) to.say(`${at}.${k}`, said);
  }
}
/** The build a figure shows. */
const shownBuild = (f: Flexoid | PlayFigure): GameData | null => (f as unknown as { data: GameData | null }).data;
const sayBuild = (to: Notes, at: string, f: Flexoid | PlayFigure): void => { const d = shownBuild(f); if (d) sayPack(to, at, packGame(d)); else to.say(at, 'no build'); };

/** A clip as a pack has it, with all it says of itself. */
const clipWords = (f: Flexoid, name: ClipName): string => { const bytes = packGame({ clips: f.clipData([name]) } as GameData); return wordsOf(bytes)(headOf(bytes).clips); };

/** Everything under it as it stands: where each is, whether it is seen, and how far a face is in its shapes. */
function stands(o: Object3D): Log {
  const log = new Log();
  o.updateMatrixWorld(true);
  o.traverse((x) => { log.add(x.name, x.visible, x.matrixWorld.elements); if ((x as Mesh).isMesh) log.add((x as Mesh).morphTargetInfluences ?? []); });
  return log;
}
/** The places the outfit gives, what is kept there, and what the hands have. */
function keeps(f: Flexoid | PlayFigure): Log {
  const log = new Log();
  for (const c of Object.values(f.carry)) log.add(c!.id, c!.slot, c!.holds, c!.bone, c!.pull, !!c!.thing, !!c!.filled, !!c!.inside, c!.node.matrixWorld.elements);
  for (const id of Object.keys(f.carry) as CarryId[]) { const o = f instanceof Flexoid ? (f as unknown as { things: Map<string, Group> }).things.get(id) : f.thing(id); log.add(o ? [o.name, o.visible, o.parent?.name ?? 'nowhere', o.matrixWorld.elements] : 'not out'); }
  for (const h of SIDES) log.add(f.holding(h)?.name ?? 'nothing', f.canHold(h), f.fromOf(h)?.name ?? 'nowhere');
  return log;
}
/** What a mesh is made of. */
function stuff(m: MeshStandardMaterial, pictures: boolean): Log {
  const log = new Log().add(m.name, m.color, m.roughness, m.metalness, m.emissive, m.emissiveIntensity, m.envMapIntensity, m.opacity, m.transparent, m.depthWrite, m.forceSinglePass, m.alphaTest, m.alphaToCoverage, m.vertexColors, m.side === 2);
  // (a tile is known by its name; what is painted for this one face is looked at)
  if (pictures) for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.emissiveMap]) { const i = t?.image as { data: Uint8Array; width: number } | undefined; log.add(t ? t.name : 'no picture', i && i.width <= 128 ? hash(i.data) : ''); }
  return pictures ? log.add(m.normalScale) : log;
}
const meshesOf = (o: Object3D): Mesh[] => { const all: Mesh[] = []; o.traverse((x) => (x as Mesh).isMesh && all.push(x as Mesh)); return all; };
/** All attributes of a geometry by their names, its index and its shapes. */
const geometry = (g: BufferGeometry): string => hash(...Object.entries(g.attributes).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, a]): Data => a.array as Float32Array), g.index!.array as Uint32Array, ...(g.morphAttributes.position ?? []).flatMap((a): Data[] => [a.name, a.array as Float32Array]));
/** What is worn, mesh by mesh, of a full build. */
const worn = (f: Flexoid): Log => { const log = new Log(); for (const m of meshesOf(f.object)) log.add(m.name, m.castShadow, m.receiveShadow, geometry(m.geometry), stuff(m.material as MeshStandardMaterial, true)); return log; };
/** The meshes of a game build as they were made of its arrays. (Their colours and pictures are in the build itself.) */
const drawn = (f: Flexoid | PlayFigure): Log => {
  const log = new Log();
  for (const m of meshesOf(f.object)) {
    const g = m.geometry, s = g.boundingSphere;
    log.add(m.name, m.castShadow, m.receiveShadow, g.getAttribute('position')?.array ?? [], g.getAttribute('normal')?.array ?? [], g.index?.array ?? [], (g.morphAttributes.position ?? []).map((a) => [a.name, a.array]), s ? [s.center.toArray(), s.radius] : 'no sphere', stuff(m.material as MeshStandardMaterial, false));
  }
  return log;
};
const statsOf = (f: Flexoid | PlayFigure): unknown[] => { const s = f.stats(); return [s.triangles, s.vertices, s.meshes, s.game ? [s.game.triangles, s.game.from, s.game.hidden, s.game.worst, s.game.tile, s.game.things ?? 0] : 'no build']; };
/** Goes on for so many frames, and says every fourth how it all stands. */
function step(to: Notes, f: Flexoid | PlayFigure, n: number, what: string, each?: (i: number) => void): void {
  const log = new Log();
  for (let i = 1; i <= n; i++) {
    f.update(1 / 30);
    each?.(i);
    if (i % 4 === 0 || i === n) log.add(stands(f.object), keeps(f), f.playing ?? 'nothing', f.clipTime);
  }
  to.say(what, log);
}

// ---- 1. a build that was kept is shown again -------------------------------------------------------------------------------
/** A life in short: walks, leaps before the step is done, makes a face and speaks, waves, draws what is kept and puts it back, and is given it by hand. */
function life(to: Notes, f: Flexoid | PlayFigure, who: string, at: string): void {
  const whole = f instanceof Flexoid, marks = new Log(), go = (n: ClipName, o: { fade?: number; speed?: number; at?: number } = {}) => (f as PlayFigure).play(n, o);
  f.seed = 5, f.onMark = (m: ClipMark, clip: string) => void marks.add(m.kind, m.bone, clip);
  const say = (key: string, ...what: unknown[]) => to.say(`${at}-${key}`, ...what), on = (n: number, key: string) => step(to, f, n, `${at}-${key}`);
  say('first', stands(f.object), keeps(f), f.eyePoint(new Vector3(), false), f.beforeEye, f.mouthAt, f.level, f.levels.map((l) => [l.lod, l.atlas, l.face, l.triangles]));
  say('drawn', drawn(f), statsOf(f));
  go('Walk', { fade: 0 }), on(16, 'walk');
  go('Jump', { fade: 0.25, speed: 1.3 }), on(5, 'cross');
  go('Walk', { fade: 0.2, at: 0.3 }), on(5, 'back');
  f.expression.face = 'grin', f.expression.amount = 0.8, f.expression.say('Good morning to you all'), f.expression.lookAt(new Vector3(0.6, 1.4, 2));
  on(12, 'face');
  f.express('angry', { amount: 0.7, body: 1 });
  if (whole) f.gesture('Wave', { fade: 0.1 });
  on(16, 'angry');
  f.express(null), f.expression.lookAt(null);
  if (whole) f.gesture(null, { fade: 0.1 });
  go(DRAWS[who][0]), on(44, 'draw');
  f.setLevel(1), on(4, 'far');
  go(DRAWS[who][1]), on(52, 'put');
  // and by hand, from the place it is kept at into either hand, and back
  const id = (Object.keys(f.carry) as CarryId[]).find((k) => f.carry[k]!.thing), thing = id && f.thing(id);
  if (thing) for (const h of SIDES) {
    f.hold(thing, h, { ease: 0.15 }), on(6, `hold${h}`);
    // (from now on it is a bar, and taken as one)
    f.regrip(h, gripOn(f.rig, h, thing, graspsFor(handledAs(thing, 'bar'), h).at(-1)!));
    say(`regrip${h}`, stands(f.object), keeps(f), f.gripOf(h)?.position ?? 'no grip', f.gripOf(h)?.quaternion ?? '');
    if (h === 'L') f.stow(h, id);
    else say('let-go', f.release(h, 0.2)?.name ?? 'nothing');
    on(4, `after${h}`);
  }
  const cup = handledAs(makeProp('cup'), 'cup');
  f.shape('L', gripOn(f.rig, 'L', cup, graspsFor(cup, 'L')[0]).open, 0.6), on(3, 'shaped');
  f.setLevel(0), f.stop(), on(2, 'stopped');
  f.resetPose(), say('rest', stands(f.object), marks);
}
function shown(to: Notes, who: string): void {
  const data = unpackGame(packGame(keptBuild(who)));
  sayPack(to, 'data', packGame(data));
  for (const share of [false, true]) twoOf(to, data, who, share, share ? 'shared-' : '');
}
/** One who can be anybody and one who is only shown, of the same build. (Of those who share it one is changed.) */
function twoOf(to: Notes, data: GameData, who: string, share: boolean, at: string): void {
  const one = Flexoid.fromGameData(data, { share }), other = PlayFigure.fromGameData(data, { share });
  // (who shares a build shows the same meshes of it, and who does not has his own)
  const of = (f: Flexoid | PlayFigure) => meshesOf(f.object).filter((m) => m.name.startsWith('game_')).map((m) => m.geometry);
  to.say(`${at}shares`, of(one).map((g, i) => g === of(other)[i]));
  to.say(`${at}clips`, other.clipNames, other.clipNames.map((n) => [!!other.getClip(n, false), !!other.getClip(n, true)]), refusal(() => other.play('Run')), refusal(() => other.play('Walk', { mirror: !other.getClip('Walk', true) })));
  to.say(`${at}kept`, one.getClip('Walk').tracks.length, one.playing ?? 'nothing', ordered(one.toJSON()), one.isLeftHanded, one.getMissing()?.hand ?? 'both', one.aid?.hand ?? 'no aid');
  life(to, one, who, `${at}whole`), life(to, other, who, `${at}light`);
  if (!share) return;
  const third = PlayFigure.fromGameData(data, { share }), before = drawn(other);
  one.setPart('hat', 'cowboy');
  to.say('changed', drawn(one)), sayBuild(to, 'other', one);
  to.say('stays', before, drawn(other), of(third).map((g, i) => g === of(other)[i]));
}

// ---- 2. a pack of the other side's -----------------------------------------------------------------------------------------
const PACKS = 'native/build-port/tmp/played';
function exchanged(to: Notes, who: string): void {
  const mine = who === 'things' ? packProps(propPackData(['cup', 'signshield', 'saw', { id: 'cup', key: 'redcup', colors: { main: '#aa2211' }, hand: 0.8, condition: 'torn' }, { id: 'carbine', whole: true }, 'lasso'], { atlas: 256 })) : packGame(keptBuild(who));
  fs.mkdirSync(PACKS, { recursive: true });
  fs.writeFileSync(`${PACKS}/${who}.node.pack`, mine);
  const theirs = fs.existsSync(`${PACKS}/${who}.cpp.pack`) ? new Uint8Array(fs.readFileSync(`${PACKS}/${who}.cpp.pack`)) : null;
  // (the bytes of both, so that a pack of another day is seen)
  to.say('node', hash(mine)), to.say('cpp', theirs ? hash(theirs) : 'Node has found no pack of the C++');
  const again = (b: Uint8Array) => (who === 'things' ? packProps(unpackProps(b)) : packGame(unpackGame(b)));
  to.say('again', hash(again(mine)) === hash(mine));
  sayPack(to, 'mine', again(mine));
  if (!theirs) return;
  sayPack(to, 'theirs', again(theirs));
  if (who === 'things') {
    const pack = new PropPack(unpackProps(theirs));
    for (const key of pack.keys) { const g = pack.make(key)!; to.say(key, stands(g), meshesOf(g).map((m) => [m.geometry.getAttribute('position').array, m.geometry.index!.array])); }
    return;
  }
  for (const f of [Flexoid.fromGameData(unpackGame(theirs)), PlayFigure.fromGameData(unpackGame(theirs))]) {
    const at = f instanceof Flexoid ? 'whole' : 'light';
    to.say(at, stands(f.object), keeps(f), drawn(f));
    (f as PlayFigure).play('Walk', { fade: 0 }), step(to, f, 12, `${at}-walk`);
    (f as PlayFigure).play(DRAWS[who][0]), step(to, f, 24, `${at}-draw`);
  }
}

// ---- 3. near and far, and changed ------------------------------------------------------------------------------------------
/** Levels that are built when they are first asked for (`made`), or were kept with the build. */
function levels(to: Notes, who: string, made: boolean): void {
  const game = near(who), f = made ? new Flexoid(config(who), { game }) : Flexoid.fromGameData(unpackGame(packGame(keptBuild(who))), { share: true });
  const say = (key: string) => { to.say(key, stands(f.object), keeps(f), f.level, statsOf(f)); sayBuild(to, key, f); };
  f.seed = 3;
  f.play(DRAWS[who][0], { fade: 0 }), f.expression.face = 'grin';
  step(to, f, 20, 'near');
  // with the thing in the hand to the other level, where it is made anew, and back
  f.setLevel(1), say('far'), step(to, f, 6, 'far-on');
  f.setLevel(1), to.say('same', f.level);
  f.setLevel(0), say('near-again'), step(to, f, 6, 'near-on');
  to.say('none', refusal(() => f.setLevel(2)), f.level);
  // changed near: far off is as he is now too
  f.setPart('hat', 'cowboy').setColor('hair', '#c23a2a');
  say('hat'), f.setLevel(1), say('hat-far'), step(to, f, 5, 'hat-on');
  // the things given back to the costume, far off, and one taken out again near
  f.thingsOut(false), say('given-back');
  f.setLevel(0), say('given-back-near');
  const id = (Object.keys(f.carry) as CarryId[]).find((k) => f.carry[k]!.thing);
  if (id) f.hold(f.thing(id)!, 'L'), say('taken'), f.setLevel(1), step(to, f, 3, 'taken-far'), f.thing(id, false), step(to, f, 3, 'taken-back');
  f.setBody({ height: f.getBody().height * 0.9 }), say('smaller');
}
/** Whatever changes one who is alive, in turns that go together. */
const CHANGES: Record<string, [string, (f: Flexoid) => unknown][]> = {
  parts: [
    ['hat', (f) => f.setPart('hat', 'cowboy')], ['off', (f) => f.setPart('glasses', null)], ['other', (f) => f.setPart('top', { id: 'shirt', variant: 'rolled', colors: { main: '#336655' }, condition: 'worn' })],
    ['emptied', (f) => (f.getPart('hip') ? f.setPart('hip', { ...f.getPart('hip')!, filled: false }) : f.setPart('hip', 'canteen'))], ['skirt', (f) => f.setPart('bottom', 'longskirt')], ['no-such', (f) => f.setPart('boots', 'nothing of ours')],
  ],
  colours: [
    ['part', (f) => f.setPartColor('top', 'main', '#7a2f2f')], ['bare-slot', (f) => f.setPartColor('arms', 'main', '#7a2f2f')], ['skin', (f) => f.setColor('skin', '#8a5a3a')], ['hair', (f) => f.setColor('hair', '#c23a2a')], ['brows', (f) => f.setColor('brows', '#101010')],
    ['brows-back', (f) => f.setColor('brows', null)], ['nails', (f) => f.setColor('nails', '#aa1133')], ['nails-back', (f) => f.setColor('nails', null)], ['eyes', (f) => f.setColor('eyes', '#2a7a3a').setColor('mouth', '#aa3344')], ['kept', (f) => { for (const s of ['hip', 'belt'] as const) f.setPartColor(s, 'main', '#205080'), f.setPartColor(s, 'metal', '#c0a040'); }],
  ],
  wear: [['torn', (f) => f.setCondition('torn')], ['one', (f) => f.setCondition('pristine', 'top')], ['one-back', (f) => f.setCondition(null, 'top')], ['none', (f) => f.setCondition('worn', 'arms')], ['whole', (f) => f.setCondition(null)], ['finer', (f) => f.setDetail(0.8)]],
  body: [['taller', (f) => f.setBody({ height: 1.9, belly: 0.6 })], ['elder', (f) => f.setPerson({ age: 'elder', build: 'slight' })], ['wide', (f) => f.setCaricature(true).setBody({ noseSize: 2.4 })], ['usual', (f) => f.setCaricature(false)], ['face', (f) => f.setFace({ stubble: 'heavy', lines: 'aged' })]],
  style: [['cartoon', (f) => f.setStyle('cartoon')], ['between', (f) => f.setStyle({ shape: 0.2, surface: 0.35, lines: 0.1, motion: 0 })], ['real', (f) => f.setStyle('realistic')], ['inked', (f) => f.setStyle('inked')]],
  sides: [['left', (f) => f.setLeftHanded(!f.isLeftHanded)], ['no-hand', (f) => f.setPart('falsehand', null).setMissing({ hand: 'L' })], ['no-leg', (f) => f.setMissing({ leg: 'R', legAt: 'thigh' })], ['pegleg', (f) => f.setPart('falseleg', 'pegleg').setPart('aid', { id: 'cane', mirror: true })], ['whole', (f) => f.setPart('aid', null).setMissing(null)], ['all-new', (f) => f.setConfig(lips('pupil', shownBuild(f) ? 0 : 7))]],
};
/** Who is changed so: as a game build, and then as they are drawn in full. */
const CHANGED: Record<string, string[]> = { parts: ['sailor', 'pupil', 'lady'], colours: ['lady', 'guard', 'pupil'], wear: ['pupil', 'sailor'], body: ['sailor', 'lady'], style: ['lady', 'pupil'], sides: ['pupil', 'sailor', 'lady'] };
function changed(to: Notes, who: string, how: string, full: boolean): void {
  const f = full ? new Flexoid(lips(who, 1 + Object.keys(CHANGES).indexOf(how)), { faceResolution: 64 }) : new Flexoid(config(who), { game: [FAR, { ...FAR, only: 'arms' }] });
  f.seed = 7;
  const walk = f.play('Walk', { fade: 0 }), wave = f.gesture('Wave', { fade: 0 })!, id = (Object.keys(f.carry) as CarryId[]).find((k) => f.carry[k]!.thing);
  f.expression.face = 'grin';
  if (id) f.hold(f.thing(id)!, 'L');
  step(to, f, 8, 'before');
  for (const [key, change] of CHANGES[how]) {
    change(f);
    to.say(key, stands(f.object), keeps(f), statsOf(f), f.beforeEye, ordered(f.toJSON()), (['skin', 'hair', 'eyes', 'brows', 'mouth', 'nails'] as const).map((k) => f.getColor(k)));
    if (full) to.say(`${key}-worn`, worn(f));
    else sayBuild(to, key, f);
    step(to, f, 3, `${key}-on`);
    const a = f.renewed(walk), b = f.renewed(wave);
    to.say(`${key}-goes-on`, a.time, a.getClip().duration, a.isRunning(), b.time, b.getClip().duration, b.isRunning(), f.gestures);
  }
  // (from far off, or from within, he is as he is by now)
  if (!full) f.setLevel(1), sayBuild(to, 'arms', f), step(to, f, 3, 'arms-on');
}
/** What changes the clips of one who is alive: the place the work is done at, the gun, somebody else's clips, several at once. */
function clipsChanged(to: Notes, who: string): void {
  const f = new Flexoid(config(who), { faceResolution: 32 }), of = new Flexoid({ age: 'elder', detail: 0.3, body: { height: 1.7 } }, { faceResolution: 32 });
  const clip = (n: ClipName) => { const c = f.getClip(n); return [c.duration, c.tracks.map((t) => [t.name, t.times, t.values])]; };
  f.seed = 7;
  f.play('Stir', { fade: 0 }), step(to, f, 6, 'stir');
  f.workAt('Stir', { height: 0.4, ahead: 0.5 }), to.say('low', f.workOf('Stir')!.height, clip('Stir')), step(to, f, 6, 'low-on');
  f.workAt('Stir', { height: 0.4, ahead: 0.5 }), f.workAt('Stir', null), to.say('usual', !!f.workOf('Stir'), clip('Stir')), step(to, f, 3, 'usual-on');
  f.play('AimGun', { fade: 0 }), f.armed('sidearm'), to.say('sidearm', f.workOf('AimGun')!.gun!, clip('AimGun')), step(to, f, 3, 'sidearm-on');
  f.armed(null), to.say('unarmed', !!f.workOf('AimGun'), clip('AimGun'));
  f.play('Walk', { fade: 0 }), f.gesture('Nod', { fade: 0 }), step(to, f, 7, 'walk');
  f.clipsFrom(of), to.say('lent', clip('Walk'), clip('Wave'), clip('Run')), step(to, f, 5, 'lent-on');
  f.clipsFrom(null), to.say('own', clip('Walk')), step(to, f, 3, 'own-on');
  step(to, f, 12, 'mixed', (i) => void f.mix([{ name: 'Walk', weight: 12 - i, time: i / 30 }, { name: 'Run', weight: i, time: i / 40 }, { name: 'Sneak', weight: 2, time: i / 30 }], 0.1));
  f.setBody({ height: 1.5 }), step(to, f, 4, 'mixed-smaller');
  f.play('Idle'), step(to, f, 8, 'unmixed');
  const sits = f.contacts('Sit')!;
  to.say('sits', sits.seat, !!f.contacts('Walk'));
}
/** A face that is painted finer while somebody waits, or is another by then. */
async function refined(to: Notes): Promise<void> {
  const f = new Flexoid(lips('lady', 9), { faceResolution: 64 });
  const finer = f.refineFace(96, Infinity);
  to.say('finer', await finer, worn(f));
  const never = f.refineFace(128, 0), again = f.refineFace(112, 0);
  f.setColor('skin', '#8a5a3a');
  to.say('dropped', await never, await again, worn(f));
  f.setFaceResolution(32), to.say('coarse', worn(f));
  const small = new Flexoid(config('lady'), { game: FAR });
  to.say('build', await small.refineFace(96));
}

// ---- 4. the things a clip asks for ------------------------------------------------------------------------------------------
/** Clips whose things are held, borne, stood, tossed, worked, drawn, tied and thrown, and what else each takes (`also`). */
const ASKING: [ClipName, PropId?][] = [
  ['Attack', 'katana'], ['Drink', 'tankard'], ['Juggle', 'apple'], ['Dribble', 'basketball'], ['Stir'], ['TakeUpPail', 'milkpail'], ['CarryArms', 'firewood'], ['CarryCrook'], ['Cradle'], ['PaintPicture'], ['Lasso'], ['Fish'], ['Weave'], ['Span'],
  ['Ramrod'], ['CastLots', 'dice'], ['Give', 'key'], ['Winnow'], ['PlantFlag'], ['SetBeacon', 'probe'], ['TugSack'], ['Couch'], ['SipTea'], ['Plough', 'plough'], ['TakeNotes', 'slate'], ['Lead'], ['SkipRope'], ['Fiddle'], ['ThrowSpear', 'harpoon'], ['Falcon'], ['Read', 'scroll'],
];
/** What a clip's thing says of itself, in numbers and words. */
const asked = (p: ClipProp): Log => {
  const log = new Log().add(p.id, p.hand, p.hold.fingers === undefined || p.hold.fingers === true ? 'closed' : p.hold.fingers || 'open', !!p.hold.hangs, p.from, p.to, p.strung, !!p.goes, !!p.world, p.works?.length ?? 0);
  log.add(p.stands ? [p.stands.position, p.stands.quaternion] : 'does not stand', (p.cords ?? []).map((c) => [c.name, c.at, c.from, c.time, !!c.holds, !!c.lets, c.again]));
  log.add(p.whirl ? [p.whirl.cord, !!p.whirl.mirrored] : 'no whirl', p.tossed ? [p.tossed.hand, p.tossed.middle, p.tossed.r, p.tossed.duration, p.tossed.loop, p.tossed.ways.map((w) => [w.from, w.to, w.into, w.a, w.b])] : 'not tossed');
  return log.add(p.borne ? [p.borne.bone, p.borne.position, p.borne.quaternion, p.borne.hangs] : 'not borne');
};
/** The thing itself: what it is, its meshes and the colours of its materials. */
const itself = (o: Object3D): Log => {
  const log = new Log().add(o.name, o.userData.prop, !!o.userData.packed, !!o.userData.mirrored, !!o.userData.pinch);
  for (const m of meshesOf(o)) log.add(m.name, m.geometry.getAttribute('position').array, m.geometry.index!.array, (m.material as MeshStandardMaterial).name, (m.material as MeshStandardMaterial).color, (m.material as MeshStandardMaterial).roughness);
  return log;
};
function asking(to: Notes, name: ClipName, other?: PropId): void {
  const who = CLIP_INFO[name].duration > 2 ? 'lady' : 'pupil', f = new Flexoid({ ...config(who), parts: {} }, { faceResolution: 32 }), scene = new Group(), id = other ?? clipProps([name])[0];
  scene.name = 'scene', scene.position.set(2, 0.5, -1), face(scene, 0.4), f.object.position.set(0.3, 0, 0.2), face(f.object, -1.1), scene.add(f.object);
  f.seed = 2;
  // (the same thing twice in the pack, one of them for a small hand and red)
  const asks: PropAsk[] = [...new Set([...clipProps([name]), id])].map((p) => ({ id: p }));
  const colors = { [meshesOf(makeProp(id))[0].userData.channel as string]: '#b03020' }, red: PropAsk = { id, key: 'red', colors, hand: 0.75 };
  const pack = new PropPack(unpackProps(packProps(propPackData([...asks, red], FAR))));
  const ways: [string, Parameters<Flexoid['propsFor']>[1]][] = [
    ['usual', {}], ['prefer', { prefer: [id, 'cup'], colors: { [id]: colors }, condition: 'torn' }], ['mirror', { prefer: [id], mirror: !f.isLeftHanded }], ['pack', { prefer: [id], pack }], ['red', { prefer: [id], pack, keys: { [id]: 'red' }, mirror: true }],
  ];
  for (const [key, how] of ways) {
    const all = f.propsFor(name, how), duration = CLIP_INFO[name].duration;
    to.say(key, all.map((p) => [asked(p), itself(p.object), stands(p.object)]));
    f.play(name, { fade: 0, mirror: how!.mirror });
    const log = new Log(), tell = () => { scene.updateMatrixWorld(true); log.add(f.clipTime, stands(scene), all.map((p) => [p.object.parent?.name ?? 'nowhere', p.object.matrixWorld.elements, cordsOf(p.object).map((c) => [c.tied, c.flying, c.length, c.points])]), SIDES.map((h) => f.holding(h)?.name ?? 'nothing')); };
    // (once through it, and a step into the next round)
    for (let i = 0, n = 9; i <= n; i++) {
      f.update(i ? duration / n : 0.02);
      for (const p of all) f.propAt(p, f.clipTime);
      if (i % 3 === 0) tell();
    }
    // each by itself, where it stands and where it is borne, and all of it gone
    for (const h of SIDES) f.release(h);
    for (const p of all) p.object.removeFromParent(), f.standProp(p), tell(), f.bearProp(p), tell();
    f.object.position.x += 0.5, f.update(1 / 30), tell();
    for (const p of all) p.object.removeFromParent();
    f.update(1 / 30), tell();
    to.say(`${key}-at`, log);
    f.stop();
  }
}
/** The thing of a clip where the character itself was told where: what stands there is made for the place, or is the game's own. */
function placed(to: Notes): void {
  const f = new Flexoid({ detail: 0.3, body: { height: 1.6 } }, { faceResolution: 32 }), scene = new Group();
  scene.add(f.object), f.object.position.set(1, 0.2, 0);
  for (const [key, clip, at] of [['low', 'Stir', { height: 0.4 }], ['fire', 'Stir', { height: 0.5, fire: 0.2, ahead: 0.45 }], ['own', 'Stir', { height: 0.8, deep: 0.2, across: 0.3 }], ['bench', 'TakeUpPail', { height: 0.6 }], ['gun', 'ViewIdle', { gun: 'sidearm' }]] as const) {
    f.workAt(clip, at);
    const all = f.propsFor(clip);
    f.play(clip, { fade: 0 }), f.update(0.4);
    for (const p of all) f.propAt(p, f.clipTime);
    to.say(key, all.map((p) => [asked(p), itself(p.object)]), stands(scene));
    for (const p of all) p.object.removeFromParent();
  }
}

// ---- 5. builds made elsewhere ------------------------------------------------------------------------------------------------
/** The same person built here, by whoever builds on this thread later, and by a thread. (The last is the C++'s alone: here it is the second again.) */
async function elsewhere(to: Notes, who: string): Promise<void> {
  const game: GameOptions = { ...FAR, face: true, channels: true };
  for (const way of ['here', 'local', 'thread']) {
    const f = new Flexoid(config(who), { game, worker: way === 'here' ? undefined : localWorker(), out: way === 'here' ? undefined : [] });
    f.seed = 4, f.play('Walk', { fade: 0 });
    await f.ready;
    sayBuild(to, way, f), step(to, f, 6, `${way}-walk`);
    const id = (Object.keys(f.carry) as CarryId[]).find((k) => f.carry[k]!.thing);
    // (what is taken out is in the hand at once, whoever builds)
    if (id) f.hold(f.thing(id)!, 'L');
    to.say(`${way}-held`, keeps(f));
    f.setPart('hat', 'cowboy').setBody({ height: 1.5 });
    await f.ready;
    to.say(`${way}-then`, stands(f.object), keeps(f)), sayBuild(to, `${way}-then`, f), step(to, f, 4, `${way}-on`);
    to.say(`${way}-tinted`, tintGame(shownBuild(f)!.opaque, { top_main: '#4080c0', body_skin: '#604020' }));
  }
}
/** A worker that answers when it is told to. */
class Patient implements BuildWorker {
  orders: { id: number; config: FlexoidConfig; game: GameOptions; face: number; out: CarryId[] }[] = [];
  private listeners = new Set<(e: { data: any }) => void>();
  postMessage(m: any): void { this.orders.push(structuredClone(m)); }
  addEventListener(_: 'message', l: (e: { data: any }) => void): void { this.listeners.add(l); }
  removeEventListener(_: 'message', l: (e: { data: any }) => void): void { this.listeners.delete(l); }
  /** What was asked for as the nth is answered: with the build, or with why there is none. */
  answer(n: number, error?: string): void {
    const m = this.orders[n], data = error ? undefined : Flexoid.gameData(m.config, m.game, m.face, m.out);
    for (const l of [...this.listeners]) l({ data: { flexoid: 'built', id: m.id, data, error } });
  }
}
const later = (): Promise<void> => new Promise((done) => setTimeout(done, 0));
async function orders(to: Notes, who: string): Promise<void> {
  const worker = new Patient(), f = new Flexoid(config(who), { game: [FAR, { ...FAR, atlas: 128 }], worker });
  const wrong: string[] = [], was = console.error, waits: Record<string, string> = {};
  console.error = (e: Error) => void wrong.push(e.message);
  const wait = (key: string) => { waits[key] = 'waits'; f.ready.then(() => (waits[key] = 'there'), (e: Error) => (waits[key] = e.message)); };
  /** How it stands: what was asked for so far, what is shown, who has been told. */
  const say = async (key: string) => {
    await later();
    f.update(1 / 30);
    const last = worker.orders.at(-1);
    to.say(key, worker.orders.length, last ? [ordered(last.config), last.game.lod, last.game.atlas, last.face, last.out] : 'nothing asked', stands(f.object), keeps(f), f.level, statsOf(f), Object.entries(waits).map(([k, v]) => [k, v]), wrong);
    sayBuild(to, key, f);
  };
  f.seed = 6, f.play('Walk', { fade: 0 }), wait('first');
  to.say('at-once', worker.orders.length);
  await say('asked');
  worker.answer(0), await say('there');
  // several changes in a row are one order, and one that comes while it is on its way another, for how it is by then
  f.setPart('hat', 'cowboy').setColor('skin', '#8a5a3a').setBody({ height: 1.6 }), wait('second'), await say('changed');
  f.setPart('hat', null), await say('changed-again'), f.setBody({ height: 1.7 }), await say('and-again');
  worker.answer(1), await say('overtaken'), worker.answer(1), await say('answered-twice');
  worker.answer(2), await say('caught-up');
  // to the other level and back before anybody has built it; then for good; and back while that is on its way
  f.setLevel(1).setLevel(0), wait('third'), await say('to-and-fro');
  f.setLevel(1), wait('fourth'), await say('far-asked'), f.setLevel(0), await say('left-again');
  worker.answer(3), await say('put-by'), f.setLevel(1), await say('at-hand');
  // changed there, left for the other, and what comes is of neither any more
  f.setPart('hat', 'cowboy'), await say('hat'), f.setLevel(0), f.setColor('hair', '#c23a2a'), await say('hat-left');
  for (let n = 4; n < 8 && n < worker.orders.length; n++) worker.answer(n), await say(`answer-${n}`);
  // a thing taken out is there at once, its costume without it when the build is
  const id = (Object.keys(f.carry) as CarryId[]).find((k) => f.carry[k]!.thing), sofar = worker.orders.length;
  if (id) f.hold(f.thing(id)!, 'L'), await say('taken'), worker.answer(sofar), await say('taken-there'), f.thing(id, false), await say('given-back'), worker.answer(sofar + 1), await say('given-back-there');
  // one that fails, with somebody waiting and with nobody
  f.setPart('hat', 'crown'), wait('fifth'), await say('will-fail'), worker.answer(worker.orders.length - 1, 'no reason'), await say('failed');
  f.setPart('hat', 'cap'), await say('will-fail-again'), worker.answer(worker.orders.length - 1, 'no reason either'), await say('failed-again');
  f.setPart('hat', null), wait('last'), await say('mended'), worker.answer(worker.orders.length - 1), await say('mended-there');
  // and one that comes when he is gone
  f.setPart('hat', 'cap'), await later(), f.dispose(), worker.answer(worker.orders.length - 1), await later();
  to.say('gone', worker.orders.length, wrong);
  console.error = was;
}
/** Several who share one who builds: each is given his own, in the order they asked. */
async function crowd(to: Notes): Promise<void> {
  for (const way of ['local', 'thread']) {
    const worker = localWorker(), told: string[] = [], all = WHO.map((who) => new Flexoid(config(who), { game: FAR, worker }));
    all[1].setPart('hat', 'cap');
    await Promise.all(all.map((f, i) => f.ready.then(() => told.push(WHO[i]))));
    to.say(`${way}-order`, told);
    all.forEach((f, i) => sayBuild(to, `${way}-${WHO[i]}`, f));
  }
}
/** What cannot be. */
async function refused(to: Notes): Promise<void> {
  const data = Flexoid.gameData(config('sailor'), FAR), dyed = Flexoid.gameData({ ...config('sailor'), colors: { hair: '#c23a2a' } }, FAR), small = Flexoid.gameData({ age: 'child' }, FAR), bytes = packGame(data), { source: _source, ...unsaid } = data;
  to.say('options', refusal(() => new Flexoid({}, { worker: localWorker() })), refusal(() => new Flexoid({}, { data })), refusal(() => new Flexoid(config('sailor'), { game: { lod: 3 }, data: { ...data, further: [data] } })));
  to.say('another', refusal(() => new Flexoid({ body: { height: 1.4 } }, { game: { lod: 3 }, data })), refusal(() => new Flexoid(config('sailor'), { game: [{ lod: 3 }, { lod: 3 }], data: { ...data, further: [small] } })));
  for (const [key, of] of [['whole', Flexoid.fromGameData], ['light', PlayFigure.fromGameData]] as const) to.say(key, refusal(() => of({ ...data, further: [small] })), refusal(() => of({ ...data, further: [dyed] })), refusal(() => of(unsaid)));
  // (a build that does not say what it was made from is taken at its word by who says it)
  const old = new Flexoid(config('sailor'), { game: FAR, data: unsaid });
  to.say('unsaid', drawn(old), keeps(old));
  const other = bytes.slice(), later = bytes.slice();
  other[0] = 0, later[4] = 9;
  to.say('packs', [new Uint8Array(0), bytes.slice(0, 11), other, later].map((b) => refusal(() => unpackGame(b))));
  const f = Flexoid.fromGameData(data);
  to.say('figure', refusal(() => f.stow('L', 'chest')), refusal(() => tintGame(data.opaque, { top_main: '#ffffff' })), f.release('L')?.name ?? 'nothing', f.thing('backR') ? 'there' : 'nothing', f.carried('L') ? 'there' : 'nothing');
  await f.ready;
}

// ---- 6. the world on other builds ---------------------------------------------------------------------------------------------
/** Before the camera of who plays: the arms alone, near and far, and somebody whole. */
const EYES: Record<string, [string, GameOptions]> = { arms: ['pupil', { only: 'arms', detail: 0.3 }], 'arms small': ['guard', { ...FAR, only: 'arms', lod: 1, atlas: 512 }], 'level 1': ['lady', { ...FAR, lod: 1, atlas: 512 }], 'level 2': ['sailor', { ...FAR, lod: 2 }] };
function eyes(to: Notes, how: string): void {
  const [who, game] = EYES[how], f = new Flexoid(config(who), { game }), camera = new Object3D(), view = new FirstPerson(f), mirror = f.isLeftHanded, gun = makeProp('carbine', { mirror }), side = makeProp('sidearm', { mirror });
  camera.position.set(1, 1.6, -2), face(camera, 0.7), camera.add(view.object);
  sayBuild(to, 'build', f), to.say('first', stands(camera), statsOf(f));
  const on = (clip: ClipName, key: string = clip, thing?: Object3D) => {
    const log = new Log(), n = 16;
    if (thing) view.play(clip, { fade: 0, thing });
    else view.play(clip, { fade: 0 });
    for (let i = 0; i <= n; i++) view.update(i ? CLIP_INFO[clip].duration / n : 0), i % 2 === 0 && log.add(view.time, stands(camera));
    to.say(key, log);
  };
  view.onLeave = (o, m, clip) => to.say(`left-${clip}`, o.name, m.elements);
  f.seed = 1;
  to.say('had', view.take(gun)?.name ?? 'nothing');
  for (const clip of ['ViewRaise', 'ViewAim', 'ViewFireAim', 'ViewReload'] as ClipName[]) on(clip);
  on('ViewThrow', 'ViewThrow', makeProp('fraggrenade', { mirror }));
  view.empty = true, on('ViewReloadEmpty');
  to.say('took', view.take(side)?.name ?? 'nothing'), on('ViewFire', 'sidearm');
  // changed with the gun in the hand
  f.setPart('gloves', 'work').setColor('skin', '#8a5a3a'), sayBuild(to, 'gloves', f), on('ViewIdle', 'gloved');
  view.dispose(), to.say('over', stands(f.object), f.object.parent ? 1 : 0);
}
/** A gun kept on its target by one who is a build, by one who was only kept, and without limits. */
function aims(to: Notes, who: string): void {
  const all: Record<string, () => Flexoid | PlayFigure> = {
    one: () => new Flexoid(config(who), { game: { ...FAR, lod: 1, atlas: 512 } }), two: () => new Flexoid(config(who), { game: { ...FAR, lod: 2 } }),
    light: () => PlayFigure.fromGameData(Flexoid.gameData(config(who), FAR, undefined, [], ['AimGun', 'FireGun'])),
  };
  for (const [key, make] of Object.entries(all)) {
    const f = make(), hand = f.carry && config(who).leftHanded ? 'L' : 'R', aim = new Aimer(f, hand);
    f.seed = 1, face(f.object, 0.8);
    if (f instanceof Flexoid) f.armed('carbine');
    f.hold(makeProp('carbine', { mirror: hand === 'L' }), hand, { fingers: false });
    (f as PlayFigure).play('AimGun', { fade: 0 });
    for (const on of [true, false]) {
      const log = new Log();
      limiting.on = on;
      for (const [yaw, pitch, lean, weight] of [[0, 0, 0, 1], [0, -40, 0, 1], [45, 0, 0, 1], [-30, 10, -20, 0.6], [80, 70, 0, 1], [0, 0, 0, 0]]) for (let i = 0; i < 2; i++) {
        f.update(1 / 15), Object.assign(aim, { yaw, pitch, lean, weight }), aim.update();
        log.add(aim.short, stands(f.object));
      }
      aim.release(), limiting.on = true;
      to.say(on ? key : `${key}-unlimited`, log, stands(f.object));
    }
  }
}
/** What bends a body otherwise, where no joint is held to what it does: clips as they are baked, a bearing, a reach, a step. */
function unlimited(to: Notes, who: string): void {
  const NAMES: ClipName[] = ['Kick', 'Sit', 'Stretch', 'Climb', 'Bow', 'Throw', DRAWS[who][0], 'Sneak'];
  for (const on of [true, false]) {
    const f = new Flexoid(config(who), { faceResolution: 32 }), at = (key: string) => (on ? key : `${key}-unlimited`);
    limiting.on = on;
    for (const name of NAMES) to.say(at(name), clipWords(f, name));
    f.seed = 9, f.object.position.set(0.5, 0, 1), face(f.object, 0.6);
    f.play('Walk', { fade: 0 }), f.express('ashamed', { body: 1.5 }), step(to, f, 20, at('bearing'));
    f.bearing.on = false;
    const log = new Log(), tell = (...more: unknown[]) => log.add(...more, stands(f.object)), v = (x: number, y: number, z: number) => f.object.localToWorld(new Vector3(x, y, z));
    for (let i = 0; i < 12; i++) {
      f.update(1 / 15), f.object.updateMatrixWorld(true);
      leanTrunk(f, f.object, 60 - i * 12, i * 5, 20), tell();
      turnChest(f, f.object, i * 9, 10), turnHead(f, f.object, 100 - i * 15, i * 6), tell();
      for (const h of SIDES) tell(handTo(f, h, v((h === 'L' ? 1 : -1) * (0.7 - i * 0.12), 0.6 + i * 0.12, 0.35 - i * 0.05), i % 3 ? 1 : 0.5, { turn: new Quaternion(0.1 * i, 0.3, -0.2, 0.7).normalize(), firm: i % 2 === 0 })), armWithin(f, h), tell();
      for (const s of SIDES) tell(stepTo(f, s, v((s === 'L' ? 0.1 : -0.1) + i * 0.02, 0.1 + i * 0.04, 0.3 - i * 0.06), new Quaternion(0, i * 0.1, 0, 1).normalize())), legWithin(f, s), tell();
      if (i % 4 === 3) { for (const h of SIDES) handEnd(f, h), stepEnd(f, h); tell(); }
    }
    to.say(at('legs'), log);
    limiting.on = true;
  }
}

// ---- all of it -----------------------------------------------------------------------------------------------------------------
area('played', (): Job[] => [
  ...WHO.map((who): Job => [`shown ${who}`, (to) => shown(to, who)]),
  ...[...WHO, 'things'].map((who): Job => [`pack ${who}`, (to) => exchanged(to, who)]),
  ['levels sailor', (to) => levels(to, 'sailor', true)],
  ['levels lady kept', (to) => levels(to, 'lady', false)],
  ...Object.keys(CHANGES).flatMap((how): Job[] => { const [build, ...full] = CHANGED[how]; return [[`changed ${how} build`, (to) => changed(to, build, how, false)], ...full.map((who): Job => [`changed ${how} ${who}`, (to) => changed(to, who, how, true)])]; }),
  ...['lady', 'pupil'].map((who): Job => [`changed clips ${who}`, (to) => clipsChanged(to, who)]),
  ['changed face', refined],
  ...ASKING.map(([name, other]): Job => [`things ${name}`, (to) => asking(to, name, other)]),
  ['things placed', placed],
  ...['sailor', 'lady'].map((who): Job => [`elsewhere ${who}`, (to) => elsewhere(to, who)]),
  ['orders', (to) => orders(to, 'pupil')],
  ['crowd', crowd],
  ['refused', refused],
  ...Object.keys(EYES).map((how): Job => [`eyes ${how}`, (to) => eyes(to, how)]),
  ...['sailor', 'pupil'].map((who): Job => [`aims ${who}`, (to) => aims(to, who)]),
  ...['lady', 'pupil'].map((who): Job => [`unlimited ${who}`, (to) => unlimited(to, who)]),
]);
