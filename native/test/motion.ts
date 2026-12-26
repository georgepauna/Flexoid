// How a figure moves, where the fingerprints (scripts/dev/prints.ts) have only the clips as they are first baked: all that is
// said of a clip, the clips on another body, calmed, mirrored, with an aid or at a bench, laid over each other, the walk that is
// put together of them, the weight they carry, and the face and the bearing over time. This is Node's half;
// native/src/test/area_motion.cpp is the same for the C++, line for line. How both are called: native/test/notes.ts.
import { type AnimationClip, AnimationMixer, Bone, BufferGeometry, Group, Mesh, Object3D, Vector3 } from 'three';
import '../../src/node';
import '../../src/parts/all';
import { actingHand, ARMED, bakeClip, CLIP_GROUPS, CLIP_INFO, type ClipName, clipsOf, isHanded, itemHand, mouthHand, placesOf, swings } from '../../src/anim/clips';
import { clipFace, FACES, mirrorFace } from '../../src/anim/face';
import { fitClip, stanceOf } from '../../src/anim/fit';
import { Gestures, halvesOf, lowerBody, upperBody } from '../../src/anim/layer';
import { limiting } from '../../src/anim/limits';
import { clipMotion, HELD_UP, weightFaults } from '../../src/anim/motion';
import { LEADS, RESPONSES } from '../../src/anim/respond';
import { Bearing, BEARING_NAMES, BEARINGS, BODY_LANGUAGE, ONSET_LENGTH, POSTURE } from '../../src/bearing';
import type { FlexoidConfig } from '../../src/config';
import { BONE_NAMES } from '../../src/core/bones';
import type { Rig } from '../../src/core/rig';
import { Expression, EXPRESSION_FAMILIES, EXPRESSIONS, EYE_SHAPES, FACE_NAMES, FACE_SHAPES, type FaceName, type FaceTrack, faceAt, GLANCES, HEAD_SHAPES, speechOf } from '../../src/expression';
import { Flexoid } from '../../src/Flexoid';
import { GRIP_NAMES } from '../../src/hold';
import { aidOf } from '../../src/limbs';
import { Locomotion, type LocomotionOptions } from '../../src/locomotion';
import { PROP_IDS } from '../../src/props';
import { rng } from '../../src/random';
import { area, comes, type Job, Log, type Notes, pick, refusal } from './notes';

const CLIPS = Object.keys(CLIP_INFO) as ClipName[];
const PEOPLE = { usual: {}, child: { age: 'child' }, elder: { age: 'elder' } } satisfies Record<string, FlexoidConfig>;
type Who = keyof typeof PEOPLE;
const rigs: Partial<Record<Who, Rig>> = {};
const rigOf = (who: Who): Rig => (rigs[who] ??= new Flexoid(PEOPLE[who], { faceResolution: 64 }).rig);

// ---- what is said of a clip ------------------------------------------------------------------------------------------------
/** All that a table says, a line each and by its path; what is false, empty or a function is left out. */
function said(what: unknown): string {
  const lines: string[] = [];
  const walk = (v: unknown, path: string): void => {
    if (v == null || v === false || v === '' || typeof v === 'function') return;
    if (typeof v === 'object') for (const k of Object.keys(v)) walk((v as Record<string, unknown>)[k], `${path}.${k}`);
    else lines.push(`${path}=${v === true ? 'yes' : v}`);
  };
  walk(what, '');
  return lines.sort().join('\n');
}
function told(to: Notes, n: ClipName): void {
  const info = CLIP_INFO[n], face = info.face!;
  to.say('info', said(info));
  to.say('responses', said(RESPONSES[n]));
  to.say('places', said(placesOf(n)));
  to.say('at', said(placesOf(n, { height: 0.62, ahead: 0.5, fire: 0.6 })));
  to.say('hands', isHanded(n), swings(n), ...[itemHand(n), itemHand(n, true), mouthHand(n), actingHand(n, rigOf('child'))].map((h) => h ?? 'none'));
  to.say('mirrored', said(mirrorFace(face)));
  to.say('moments', Array.from({ length: 40 }, (_, i) => { const k = faceAt(face, (i / 39) * info.duration * (face.rounds ?? 1), i % 2 === 0); return k ? face.keys.indexOf(k) : -1; }));
}

// ---- clips made otherwise --------------------------------------------------------------------------------------------------
/** One of every kind: gaits, seats, tools, guns, what is thrown and what needs both hands. */
const SOME: ClipName[] = ['Idle', 'Walk', 'Run', 'Jump', 'Sit', 'Dance', 'Wave', 'Cheer', 'Roll', 'Stir', 'Drink', 'Juggle', 'Dribble', 'Drive', 'Ride', 'Write', 'PocketTake', 'DrawBack', 'Salute', 'SitGround', 'Climb', 'TPose', 'Slice', 'Hammer', 'Spyglass', 'Binoculars', 'Sleep', 'Hang', 'Swim', 'Punch', 'AimRifle', 'FirePistol', 'Row', 'Limp', 'Crouch', 'PourOut', 'DriveCart', 'HandsOnHips'];
const keys = (c: AnimationClip) => [c.name, c.duration, c.tracks.map((t) => [t.name, t.times.length, t.times, t.values])];
function baked(to: Notes, n: ClipName): void {
  const usual = rigOf('usual'), child = rigOf('child'), plain = bakeClip(n, usual);
  to.say('fit', keys(fitClip(plain, stanceOf(usual), stanceOf(child))));
  to.say('fitback', keys(fitClip(bakeClip(n, child, 0), stanceOf(child), stanceOf(usual))));
  to.say('calm', keys(bakeClip(n, usual, 0.1, [], false, false, null, null, [0, 0], 0.6)));
  to.say('calmest', keys(bakeClip(n, child, 0.1, [], true, false, null, null, [0, 0], 1)));
  to.say('mirror', keys(bakeClip(n, usual, 0.1, [], true, true)));
  to.say('eye', keys(bakeClip(n, usual, 0, [], false, false, null, null, [0.03, 0.05])));
  to.say('cane', keys(bakeClip(n, usual, 0.1, [], false, false, aidOf(usual, null, []))));
  to.say('crutch', keys(bakeClip(n, child, 0.1, [], true, false, aidOf(child, null, ['crutch'], true))));
  to.say('staff', keys(bakeClip(n, usual, 0.1, [], false, false, aidOf(usual, null, ['staff']))));
  to.say('bench', keys(bakeClip(n, usual, 0.1, [], false, false, null, { height: 0.7 })));
  to.say('upper', keys(upperBody(plain)));
  to.say('right', keys(upperBody(plain, 'R')));
  to.say('lower', keys(lowerBody(plain)));
  to.say('halves', halvesOf(plain).map(keys));
}
/** Where a clip touches what, what it throws and when: beside its turns, which are in the fingerprints. */
function touching(to: Notes, n: ClipName): void {
  const u = bakeClip(n, rigOf('child')).userData;
  to.say('says', said({ speed: u.speed, contacts: u.contacts, ways: u.ways, marks: u.marks }));
}
/** Gestures over a walk that begin, cross, wait and are let go. */
function gestures(to: Notes): void {
  const root = new Group();
  for (const n of [...BONE_NAMES, GRIP_NAMES.L, GRIP_NAMES.R]) { const o = new Object3D(); o.name = n; root.add(o); }
  const mixer = new AnimationMixer(root), g = new Gestures(mixer), clip = (n: ClipName) => clips[n];
  const clips = Object.fromEntries((['Walk', 'Wave', 'Salute', 'Cheer', 'Drink'] as ClipName[]).map((n) => [n, bakeClip(n, rigOf('usual'))]));
  mixer.clipAction(clip('Walk')).play();
  let log = new Log();
  for (let i = 0; i < 260; i++) {
    if (i === 5) g.play(clip('Wave'), { fade: 0.3 });
    if (i === 30) g.play(clip('Salute'), { hold: 0.8, part: 'R' });
    if (i === 60) g.play(clip('Drink'), { part: 'L', speed: 1.4 });
    if (i === 110) g.stop();
    if (i === 150) g.play(clip('Cheer'), { fade: 0 });
    if (i === 160) g.play(clip('Wave'), { part: 'head' });
    if (i === 200) g.stop(0.1, 'head');
    if (i === 230) g.stop(0);
    g.update(1 / 45);
    mixer.update(1 / 45);
    log.add(g.all.length, g.all.map((a) => [a.action.time, a.action.getEffectiveWeight()]), root.children.map((o) => o.quaternion));
    if (i % 20 === 19) to.say(`${i + 1}`, log), (log = new Log());
  }
}

// ---- weight and going ------------------------------------------------------------------------------------------------------
const WEIGHED: ClipName[] = ['Walk', 'Run', 'Jump', 'Idle', 'Hit', 'Sit', 'Roundhouse', 'Punch', 'Climb', 'Swim', 'Cheer', 'TPose'];
function weighed(to: Notes, who: Who, n: ClipName): void {
  const f = new Flexoid(PEOPLE[who], { faceResolution: 64 }), m = clipMotion(f, n), w = m.worst;
  to.say('frames', m.stands, m.frames.map((x) => [x.t, x.com, x.v, x.a, x.down, x.off]));
  to.say('worst', w.fall, w.push, w.side, w.air, w.airFall, w.off, w.offAt, w.turn, w.turnBone, w.turnAt);
  to.say('faults', weightFaults(f, n));
}
const GOING: Record<string, LocomotionOptions> = { plain: {}, sprint: { top: 'sprint' }, far: { blend: false, lean: 0 }, own: { gaits: ['Sneak', 'Limp', 'Jog'], idle: 'Crouch', accel: Infinity } };
/** And going any way, facing ahead. */
const ROUND: typeof GOING = { round: { top: 'sprint', fit: true }, roundFar: { blend: false }, roundOwn: { gaits: ['Sneak', 'Limp', 'Jog'] } };
function going(to: Notes, who: Who, opts: LocomotionOptions, round = false): void {
  const f = new Flexoid(PEOPLE[who], { faceResolution: 64 }), go = new Locomotion(f, opts), up = new Vector3(0, 1, 0);
  to.say('gaits', go.walk, go.most, go.gaits.map((g) => [g, go.speedOf(g)]));
  let want = 0, log = new Log();
  for (let i = 0; i < 1500; i++) {
    if (i % 90 === 20) want = [1.2, 3, 0, 5, 9, 2, 0.7, 7, 0, 1.9, 4][Math.floor(i / 90) % 11];
    if (round && i % 70 === 10) go.heading = [0, 45, 80, -30, 100, 170, -100, -60, 135, 106, -180, 270, 97][Math.floor(i / 70) % 13];
    if (i === 100 || i === 420) go.jump();
    if (i === 220) go.jump(1.1);
    if (i === 330) go.jump(0.05);
    if (i === 500 || i === 700) go.leap(6);
    if (i === 560 || i === 1200) go.roll();
    if (i === 640) (go.stride = 0.7), (go.trim = 0.9);
    if (i === 760) (go.stride = 1), (go.trim = 1);
    if (i === 900) go.jump(2.5);
    if (i === 1000) f.play('Wave'), go.reset();
    f.object.quaternion.setFromAxisAngle(up, 0.4 * Math.sin(i / 40));
    f.object.updateMatrixWorld(true);
    const at = go.leapIn(), v = go.update(1 / 50, want, i > 1300);
    f.update(1 / 50);
    const p = f.bearing.pull;
    if (round) log.add(go.way, f.bearing.steer);
    log.add(v, go.clip ?? 'none', go.airborne, go.flight, go.rise, go.busy, p.ahead, p.aside, at ? [at.to, at.step, at.air, at.most] : 'none');
    if (i % 5 === 0) log.add(f.bones.Hips.position, (['Hips', 'LeftUpperLeg', 'RightLowerLeg', 'Chest', 'LeftUpperArm', 'RightHand', 'Head'] as const).map((n) => f.bones[n].quaternion));
    if (i % 50 === 49) to.say(`${i + 1}`, log), (log = new Log());
  }
}

// ---- the face --------------------------------------------------------------------------------------------------------------
const TEXTS = [
  'Hello there, my old friend!', '(softly) I never said that. [pause] Well... did I?', 'Ça va très bien, merci – à bientôt, señor Müller.', '"Quick zebras, phantom judges & 42 boxes" she sang; why?',
  'mmm… mama, papa — bubble', '', '...', 'Straße, Øystein, Łódź, naïve façade, Žižek, ŒUVRE Æsir ß Þór đ', 'The shepherd thought the ring was enough. Oh! Ooh, see the moon…', 'AAAA eee iii ooo uuu yyy',
  'Привет, как дела? 你好 😀 hi', "that's it: well-known, week-end; no?\ttab and  double  spaces", '(unclosed bracket and [another one) here] too', 'İstanbul IĞDIR ışık ÀÉÎÕÜ',
];
const LETTERS = Array.from('abcdefghijklmnopqrstuvwxyzaeiouaeioushchthphngooeeckwhqu      ,.;:!?-–—…0123456789\'"()[]éèêëàâäåãçñöøüûßæœłđþıİŞşČčžŽÁÓÚÝABCDEFGHIJKLMNOPQRSTUVWXYZЖя好😀\t');
const sounds = (text: string) => { const s = speechOf(text); return [s.length, s.sounds.map((x) => [x.open, x.round, x.wide, x.len, !!x.shut])]; };
function speech(to: Notes): void {
  TEXTS.forEach((t, i) => to.say(`text${i}`, sounds(t)));
  const r = rng(11);
  for (let i = 0; i < 40; i++) {
    const log = new Log();
    for (let k = 0; k < 10; k++) { let t = ''; const n = Math.floor(r() * 40); for (let j = 0; j < n; j++) t += pick(r, LETTERS); log.add(sounds(t)); }
    to.say(`letters${i}`, log);
  }
}
/** A head with the shapes of a figure's, and nothing else. */
function head() {
  const root = new Object3D(), chest = new Bone(), skull = new Bone(), g = new BufferGeometry();
  skull.name = 'Head';
  root.add(chest), chest.add(skull);
  const mesh = (shapes: readonly string[]) => { const m = new Mesh(g); m.morphTargetDictionary = Object.fromEntries(shapes.map((s, i) => [s, i])); m.morphTargetInfluences = shapes.map(() => 0); root.add(m); return m; };
  return { root, chest, skull, face: mesh(HEAD_SHAPES), eyes: mesh(['other', ...EYE_SHAPES]) };
}
const shown = (e: Expression) => [e.shown.mouth, e.shown.eyes, e.shown.look.x, e.shown.look.y, FACE_SHAPES.map((s) => e.shown.shapes[s])];
function worn(to: Notes, n: FaceName): void {
  to.say('shapes', FACE_SHAPES.map((s) => (EXPRESSIONS[n] as Record<string, number>)[s] ?? 0));
  for (const side of ['L', 'R'] as const) for (const much of [1, 0.55]) {
    const f = head(), e = new Expression(f.root, 5), log = new Log();
    e.side = side, e.face = n, e.amount = much, e.mood = much < 1 ? 'smug' : 'neutral';
    e.settle();
    log.add(shown(e), f.face.morphTargetInfluences, f.eyes.morphTargetInfluences);
    for (let i = 0; i < 40; i++) e.update(1 / 30), log.add(shown(e));
    to.say(`${side}${much}`, log);
  }
  for (const side of ['L', 'R'] as const) carried(to, side, FACE_NAMES.indexOf(n), side === 'L' ? 0.25 : 0.6, 90, (b, e, i) => {
    if (i === 0) (b.follow = true), (e.side = side);
    if (i === 4) e.face = n;
    if (i === 75) e.face = null;
    b.update(1 / 30, e);
  });
}
const SEEDS = [0, 1, 2, 7, 42, 97.5, -3, 123456789, 2147483648, 4294967295, 1e12, 0.25];
function faced(to: Notes, run: number): void {
  const r = rng(400 + run), f = head(), e = new Expression(f.root, SEEDS[run % SEEDS.length] + (run >= SEEDS.length ? run : 0));
  f.chest.position.set(0.1, 1.2, -0.05), f.chest.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), 0.4 * run), f.skull.position.set(0, 0.2, 0.02);
  if (run % 3 === 1) e.side = 'R';
  let clip: { userData: { face: FaceTrack }; duration: number } | null = null, time = 0, loop = true, log = new Log();
  for (let i = 0; i < 600; i++) {
    const what = Math.floor(r() * 60);
    if (what === 0) e.face = pick(r, FACE_NAMES);
    else if (what === 1) e.face = null;
    else if (what === 2) e.amount = r() * 1.3;
    else if (what === 3) e.mood = pick(r, FACE_NAMES);
    else if (what === 4) e.talking = !e.talking;
    else if (what === 5) { const t = pick(r, TEXTS); log.add(comes(r, 0.5) ? e.say(t, 2 * r() + 0.2) : e.say(t)); }
    else if (what === 6) { const x = 4 * r() - 2, y = 2 * r() + 0.2, z = 4 * r() - 1, firm = comes(r, 0.5); e.lookAt(new Vector3(x, y, z), firm); }
    else if (what === 7) e.lookAt(null);
    else if (what === 8) e.blink();
    else if (what === 9) { const s = pick(r, FACE_SHAPES); e.shapes[s] = r(); }
    else if (what === 10) e.mouth = r();
    else if (what === 11) e.eyes = 0.5 * r();
    else if (what === 12) e.wandering = !e.wandering;
    else if (what === 13) e.glancing = !e.glancing;
    else if (what === 14) e.blinking = !e.blinking;
    else if (what === 15) e.look.x = 2 * r() - 1;
    else if (what === 16) e.side = e.side === 'L' ? 'R' : 'L';
    else if (what === 17) e.acting = !e.acting;
    else if (what === 18) e.on = !e.on;
    else if (what === 19) e.settle();
    else if (what === 20) e.refresh();
    else if (what === 21) e.shapes.smile = e.shapes.irisSmall = 0;
    else if (what < 26) { const info = CLIP_INFO[pick(r, CLIPS)]; clip = { userData: { face: info.face! }, duration: info.duration }, time = 0, loop = info.loop; }
    const dt = what > 55 ? 0 : what > 53 ? 0.4 : 0.01 + 0.03 * r();
    if (clip) {
      time += dt;
      if (time >= clip.duration) time = loop ? time % clip.duration : clip.duration;
      if (what === 30) e.act(clip as never, time, loop, 3.7);
      else e.act(clip as never, time, loop);
    } else if (what === 31) e.act(null);
    e.update(dt);
    log.add(shown(e), e.speaking);
    if (i % 60 === 59) to.say(`${i + 1}`, log, f.face.morphTargetInfluences, f.eyes.morphTargetInfluences), (log = new Log());
  }
}

// ---- the bearing -----------------------------------------------------------------------------------------------------------
const TREE = [['Hips', -1], ['Spine', 0], ['Chest', 1], ['Neck', 2], ['Head', 3], ['LeftShoulder', 2], ['LeftUpperArm', 5], ['LeftLowerArm', 6], ['RightShoulder', 2], ['RightUpperArm', 8], ['RightLowerArm', 9]] as const;
/** A bearing on bones that something else turns, step by step. A key for each 30 steps. */
function carried(to: Notes, key: string, seed: number, wild: number, steps: number, each: (b: Bearing, e: Expression, i: number) => void): void {
  const root = new Object3D(), bones: Bone[] = [];
  root.position.set(0.3, 0.1, -2), root.quaternion.setFromAxisAngle(new Vector3(0.1, 1, 0.05).normalize(), 0.7), root.scale.set(1.13, 1.13, 1.13);
  for (const [name, of] of TREE) { const b = new Bone(); b.name = name; b.position.set(name.startsWith('Left') ? 0.07 : name.startsWith('Right') ? -0.07 : 0, 0.13, 0.01); (of < 0 ? root : bones[of]).add(b); bones.push(b); }
  const b = new Bearing(root, seed), e = new Expression(root, 1);
  let log = new Log();
  for (let i = 0; i < steps; i++) {
    const t = 0.04 * i;
    if (i % 17 !== 5) bones.forEach((o, k) => o.quaternion.setFromAxisAngle(new Vector3(Math.sin(k + 1), Math.cos(2 * k), Math.sin(3 * k + 2)).normalize(), wild * Math.sin(t * (0.7 + 0.1 * k) + k)));
    root.updateMatrixWorld(true);
    each(b, e, i);
    log.add(POSTURE.map((p) => b.shown[p]), bones.map((o) => [o.quaternion, o.matrixWorld]));
    if (i % 30 === 29) to.say(`${key}${i + 1}`, log), (log = new Log());
  }
}
const held = (to: Notes, n: (typeof BEARING_NAMES)[number]): void => {
  to.say('posture', POSTURE.map((p) => (BEARINGS[n] as Record<string, number>)[p] ?? 0));
  carried(to, '', 3, 0.4, 30, (b, _, i) => { b.as = n, b.amount = 1.4; if (i === 10) b.side = 'R'; if (i) b.update(0.05); else b.settle(); });
};
function borne(to: Notes, run: number): void {
  const r = rng(700 + run);
  limiting.on = run % 4 !== 3;
  carried(to, '', run * 31.7 - 200, 0.1 + 0.03 * run, 300, (b, e) => {
    const what = Math.floor(r() * 40);
    if (what < 3) e.face = pick(r, FACE_NAMES);
    else if (what === 3) e.face = null;
    else if (what === 4) e.amount = r() * 1.2;
    else if (what === 5) b.follow = !b.follow;
    else if (what === 6) b.as = pick(r, BEARING_NAMES);
    else if (what === 7) b.as = null;
    else if (what === 8) b.amount = 2 * r();
    else if (what === 9) b.much = 1.5 * r();
    else if (what === 10) b.moving = !b.moving;
    else if (what === 11) b.on = !b.on;
    else if (what === 12) b.pull.ahead = 20 * r() - 8;
    else if (what === 13) b.pull.aside = 16 * r() - 8;
    else if (what === 14) b.pull.ahead = b.pull.aside = 0;
    else if (what === 15) e.side = e.side === 'L' ? 'R' : 'L';
    else if (what === 16) b.refresh();
    else if (what === 17) b.settle(e);
    if (what === 18) b.update(0.02, null);
    else b.update(what > 37 ? 0.5 : 0.01 + 0.03 * r(), e);
  });
  limiting.on = true;
}

// ---- all of it -------------------------------------------------------------------------------------------------------------
function tables(to: Notes): void {
  to.say('clips', CLIPS), to.say('armed', ARMED), to.say('groups', CLIP_GROUPS), to.say('heldup', Object.entries(HELD_UP));
  to.say('responses', Object.keys(RESPONSES)), to.say('leads', LEADS), to.say('faced', Object.keys(FACES));
  to.say('expressions', FACE_NAMES), to.say('families', Object.entries(EXPRESSION_FAMILIES)), to.say('bearings', BEARING_NAMES);
  to.say('glances', Object.entries(GLANCES).map(([n, g]) => [n, g.look ?? 'nowhere', g.hold, g.dart, g.blinks]));
  to.say('body', Object.entries(BODY_LANGUAGE).map(([n, b]) => [n, b.as, b.much ?? 1, b.move ?? 'none', b.onset ?? 'none']));
  to.say('onsets', Object.entries(ONSET_LENGTH));
  to.say('rounds', refusal(() => clipFace('Walk', { ...CLIP_INFO.Walk, loop: false })));
  to.say('mark', refusal(() => clipFace('Punch', { ...CLIP_INFO.Punch, marks: [] })));
  const f = head(), bare = new Object3D(), other = new Mesh(new BufferGeometry());
  other.morphTargetDictionary = { other: 0 }, other.morphTargetInfluences = [0], bare.add(other);
  to.say('has', [f.root, f.chest, f.eyes, bare, other].map((o) => Expression.has(o)));
  for (const who of ['usual', 'child', 'elder'] as const) { const s = stanceOf(rigOf(who)); to.say(`stance-${who}`, s.hips, s.leg, s.thigh, s.ankle, s.toes, s.hip, s.skeleton); }
}
area('motion', (): Job[] => [
  ['tables', tables],
  ['props', (to) => { for (const p of PROP_IDS) to.say(p, clipsOf(p).map((c) => [c.clip, c.hand])); }],
  ...CLIPS.map((n): Job => [`clip ${n}`, (to) => told(to, n)]),
  ...SOME.map((n): Job => [`baked ${n}`, (to) => baked(to, n)]),
  ...CLIPS.filter((n) => CLIP_INFO[n].seat || CLIP_INFO[n].tossed || SOME.includes(n)).map((n): Job => [`touching ${n}`, (to) => touching(to, n)]),
  ['gestures', gestures],
  ...(Object.keys(PEOPLE) as Who[]).flatMap((who) => [
    ...WEIGHED.map((n): Job => [`weight ${who} ${n}`, (to) => weighed(to, who, n)]),
    ...Object.entries(GOING).map(([kind, opts]): Job => [`going ${who} ${kind}`, (to) => going(to, who, opts)]),
    ...Object.entries(ROUND).map(([kind, opts]): Job => [`going ${who} ${kind}`, (to) => going(to, who, opts, true)]),
  ]),
  ['speech', speech],
  ...FACE_NAMES.map((n): Job => [`expression ${n}`, (to) => worn(to, n)]),
  ...Array.from({ length: 36 }, (_, run): Job => [`face ${run}`, (to) => faced(to, run)]),
  ...BEARING_NAMES.map((n): Job => [`held ${n}`, (to) => held(to, n)]),
  ...Array.from({ length: 24 }, (_, run): Job => [`bearing ${run}`, (to) => borne(to, run)]),
]);
