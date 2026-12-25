// What a figure has in its hands, where the fingerprints (scripts/dev/prints.ts) have only the things themselves: the hand
// closed on them on many bodies, how a thing is taken and handled, an arm that reaches, cords, what hangs, what an outfit
// keeps and a clip takes out, what a clip throws and works, packs of things and a person out of one. This is Node's half;
// native/src/test/area_hands.cpp is the same for the C++, line for line. How both are called: native/test/notes.ts.
import { Bone, BoxGeometry, BufferAttribute, BufferGeometry, CylinderGeometry, Group, Matrix4, Mesh, Object3D, Quaternion, Skeleton, SkinnedMesh, Vector3 } from 'three';
import '../../src/node';
import '../../src/parts/all';
import { usualCarry } from '../../src/anim/carry';
import { bakeClip, CLIP_INFO, type ClipName } from '../../src/anim/clips';
import { HANDLE } from '../../src/anim/handle';
import { limiting } from '../../src/anim/limits';
import { POCKETS } from '../../src/anim/pockets';
import { elbowOf, forced, reachClear, type Reacher, reachEnd, reachTo } from '../../src/anim/reach';
import { CARRY_IDS, CARRY_NAMES, type CarryId, carryPoints, carryTurn, type Kept, mirrorCarry, mirrorKept, mirrorUse, nearHand, underTails } from '../../src/carry';
import { type Cord, type CordAround, cordOf, cordsOf } from '../../src/cord';
import { BONE_NAMES, BONE_PARENT, type BoneName } from '../../src/core/bones';
import { BODY_PARAMS, type BodyParams } from '../../src/core/params';
import { buildRig, type Rig } from '../../src/core/rig';
import type { FlexoidConfig } from '../../src/config';
import { Flexoid } from '../../src/Flexoid';
import type { GameData } from '../../src/game/data';
import { packGame, unpackGame } from '../../src/game/pack';
import { clipProps, packProps, type PropAsk, PropPack, propPackData, unpackProps } from '../../src/game/props';
import { serveBuilds } from '../../src/game/serve';
import { bestGrip, type Grasp, graspsFor, type Grip, gripOn, handLaid, HANDLED_KINDS, handled, handledAs, type Handling, handlingFor, handlingOf, handOn, handOpen, handPads, laidGap, ownBox, type P3, type Pads, pointFor, spot, thingTurn, weightOf } from '../../src/handling';
import { closedHand, fingerBones, fistOn, type Girth, girthIn, girthOf, gripFrame, GRIP_NAMES, type Hand, HandGrip, handSize, hangPlumb, levelBar, type Levelled, pinchedHand, plumb, undoLevel } from '../../src/hold';
import { type Aid, aidOf } from '../../src/limbs';
import { PlayFigure } from '../../src/play';
import { PRESETS } from '../../src/presets';
import { makeProp, PROP_IDS, type PropId, propPart, propParts } from '../../src/props';
import { DEFS } from '../../src/props/base';
import { randomConfig, rng } from '../../src/random';
import { reachOf } from '../../src/reach';
import { keyed, tossAt, tossed, type TossWay, workParts } from '../../src/works';
import { area, comes, type Job, Log, type Notes, pick, refusal } from './notes';

type Chance = () => number;
const SIDES = ['L', 'R'] as const;
/** A place around the middle, and any turn. */
const place = (r: Chance, k = 1): Vector3 => { const x = r() * 2 - 1, y = r() * 2 - 1, z = r() * 2 - 1; return new Vector3(x * k, y * k, z * k); };
const turned = (r: Chance, most = 6): Quaternion => { const v = place(r), by = (r() - 0.5) * most; return new Quaternion().setFromAxisAngle(v.normalize(), by); };

// ---- bodies ----------------------------------------------------------------------------------------------------------------
/** The usual one, one with real proportions, a child, a woman, all sliders at their least and at their most, and some by chance. */
const BODIES = ['usual', 'real', 'child', 'woman', 'least', 'most', 'chance1', 'chance2', 'chance3'] as const;
type Who = (typeof BODIES)[number];
const rigs: Partial<Record<Who, Rig>> = {};
function rigOf(who: Who): Rig {
  const had = rigs[who];
  if (had) return had;
  const r = rng(BODIES.indexOf(who)), p: Partial<BodyParams> = {};
  if (who === 'child') p.height = 1.2, p.headSize = 1.25, p.cheeks = 1.4;
  if (who === 'woman') p.bust = 0.9, p.hips = 1.15, p.waist = 0.85, p.shoulders = 0.9, p.seat = 1.6;
  if (who === 'least') for (const s of BODY_PARAMS) p[s.key] = s.min;
  if (who === 'most') for (const s of BODY_PARAMS) p[s.key] = s.max;
  if (who.startsWith('chance')) for (const s of BODY_PARAMS) p[s.key] = s.min + r() * (s.max - s.min);
  return (rigs[who] = buildRig(p, who === 'real' || who === 'most' ? 1 : who === 'woman' ? 0.7 : 0));
}
interface Body { root: Object3D; bones: Record<BoneName, Bone>; grips: Record<Hand, Object3D>; rig: Rig; getBone(n: BoneName): Bone }
/** Its bones and grips alone, as a figure has them. */
function bodyOf(rig: Rig): Body {
  const root = new Object3D(), bones = {} as Record<BoneName, Bone>, grips = {} as Record<Hand, Object3D>;
  for (const n of BONE_NAMES) {
    const b = new Bone(), p = BONE_PARENT[n];
    b.name = n, bones[n] = b;
    b.position.copy(rig.joints[n]);
    if (p) b.position.sub(rig.joints[p]);
    b.position.multiplyScalar(rig.K);
    (p ? bones[p] : root).add(b);
  }
  for (const h of SIDES) {
    const g = new Object3D(), f = gripFrame(rig, h);
    g.name = GRIP_NAMES[h], g.position.copy(f.position), g.quaternion.copy(f.quaternion);
    g.userData.closed = closedHand(rig, h), g.userData.pinch = pinchedHand(rig, h);
    bones[h === 'L' ? 'LeftHand' : 'RightHand'].add(g);
    grips[h] = g;
  }
  return { root, bones, grips, rig, getBone: (n) => bones[n] };
}
const fingers = (f: Record<string, number[]>) => Object.entries(f);

// ---- the hand --------------------------------------------------------------------------------------------------------------
const GIRTHS: Girth[] = [[-0.005, 0.005, -0.005, 0.005], [-0.015, 0.015, -0.015, 0.015], [-0.025, 0.025, -0.01, 0.01], [-0.01, 0.01, -0.03, 0.03], [-0.045, 0.045, -0.045, 0.045], [-0.06, 0.06, -0.06, 0.06], [-0.003, 0.021, -0.012, 0.034], [0.0125, 0.0312, -0.0041, 0.0083]];
const box = (x: number, y: number, z: number) => new BoxGeometry(x, y, z), rod = () => new CylinderGeometry(0.012, 0.02, 0.3, 9);
function hold(to: Notes, who: Who): void {
  const rig = rigOf(who), r = rng(20 + BODIES.indexOf(who)), f = bodyOf(rig);
  for (const h of SIDES) {
    const g = gripFrame(rig, h), p = pinchedHand(rig, h);
    to.say(`${h}-frame`, handSize(rig), g.position, g.quaternion);
    to.say(`${h}-closed`, [undefined, 0, 0.2, 0.45, 0.62, 1].map((c) => fingers(closedHand(rig, h, c))));
    to.say(`${h}-pinched`, fingers(p.fingers), p.at);
    to.say(`${h}-fists`, GIRTHS.map((girth) => { const x = fistOn(rig, h, girth); return [fingers(x.fingers), x.at, x.curl, x.thumb]; }));
  }
  // what a fist closes on, measured
  const girths = new Log();
  for (let i = 0; i < 8; i++) {
    const thing = new Group(), add = (g: BufferGeometry) => { const m = new Mesh(g); m.position.copy(place(r, 0.02)), m.quaternion.copy(turned(r)), thing.add(m); };
    add(box(0.03, 0.2, 0.02)), add(rod()), add(box(0.01, 0.1, 0.03).toNonIndexed());
    thing.position.copy(place(r)), thing.quaternion.copy(turned(r));
    girths.add((i % 2 ? girthIn(thing, handSize(rig)) : girthIn(thing, 1, 0.03)) ?? 'none');
  }
  to.say('girths', girths);
  for (const [n, id] of [['Hips', 'hipL'], ['Chest', 'backR'], ['Head', 'seatL']] as [BoneName, CarryId][]) { const o = new Object3D(); o.name = n === 'Head' ? 'other' : CARRY_NAMES[id]; o.userData.carry = { id }; f.bones[n].add(o); }
  to.say('carries', Object.entries(carryPoints(f.root)).map(([id, c]) => [id, c.bone]));
  // hands that close and let go while something else turns their fingers
  const left = new HandGrip(f.root, 'L'), right = new HandGrip(f.root, 'R', 'pinch'), wide = new HandGrip(f.root, 'L', 'closed', fistOn(rig, 'L', GIRTHS[4]).fingers), closing = new Log();
  const look = () => closing.add(SIDES.flatMap((h) => fingerBones(h).map((n) => f.bones[n].quaternion)));
  to.say('pinch', right.pinchAt);
  for (let i = 0; i < 12; i++) {
    if (i % 3 !== 1) for (const n of ['LeftIndexProximal', 'RightThumbDistal', 'RightRingIntermediate'] as BoneName[]) f.bones[n].quaternion.copy(turned(r));
    const k = r() * 1.2;
    left.apply(k), right.apply(k * 0.7);
    if (i === 5) left.release(), wide.after(left);
    if (i > 5) wide.apply(k * 0.8);
    if (i === 8) wide.arrived();
    if (i === 9) wide.refresh();
    look();
  }
  left.release(), right.release(), wide.release(), look();
  to.say('closing', closing);
  // what hangs from it, and a bar it keeps level
  const lasts: Record<Hand, Levelled | null> = { L: null, R: null };
  let log = new Log();
  for (let i = 0; i < 24; i++) {
    const h = i % 2 ? 'L' : 'R', S = i % 2 ? 'Left' : 'Right', lower = f.bones[`${S}LowerArm`], hand = f.bones[`${S}Hand`], grip = f.grips[h];
    if (i % 5 !== 4) for (const n of ['Hips', 'Chest', `${S}UpperArm`] as BoneName[]) f.bones[n].quaternion.copy(turned(r));
    if (i % 3) lower.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), (i % 2 ? -1 : 1) * r() * 2), hand.quaternion.setFromAxisAngle(new Vector3(1, 0, 0), r() - 0.5);
    const l = (lasts[h] = levelBar(lower, hand, grip, h === 'R', lasts[h], i % 4 === 3 ? 0.5 : 1));
    log.add(l.lower, l.hand, l.lowerWas, l.handWas);
    log.add(plumb(grip, turned(r), new Quaternion()), plumb(grip, turned(r), new Quaternion(), 0.4));
    const o = new Object3D();
    hangPlumb(o), grip.add(o), hangPlumb(o), log.add(o.quaternion);
    hangPlumb(o, turned(r), [0.1, 0.2, 0.03], [0, 0.4, -0.1]), log.add(o.quaternion, o.position);
    if (i % 7 === 6) undoLevel(lower, hand, l), log.add(lower.quaternion, hand.quaternion);
    if (i % 6 === 5) to.say(`hangs${i + 1}`, log), (log = new Log());
  }
  // how far a skinned mesh comes from a bone, first with no skin at all
  f.root.position.copy(place(r)), f.root.quaternion.copy(turned(r)), f.root.updateMatrixWorld(true);
  const list = BONE_NAMES.filter((_, i) => i % 7 !== 3).map((n) => f.bones[n]), n = 400, g = new BufferGeometry();
  const at = new Float32Array(n * 3), of = new Uint16Array(n * 4), weight = new Float32Array(n * 4);
  for (let i = 0; i < n * 3; i++) at[i] = r() * 1.6 - 0.8;
  for (let i = 0; i < n * 4; i++) (of[i] = Math.floor(r() * list.length)), (weight[i] = i % 4 && comes(r, 0.5) ? 0 : r());
  g.setAttribute('position', new BufferAttribute(at, 3));
  const mesh = new SkinnedMesh(g), from = place(r, 0.1), turn = turned(r);
  mesh.bind(new Skeleton(list), new Matrix4().compose(from, turn, new Vector3(1.1, 1, 0.9)));
  const bare = reachOf(mesh, f.bones.Hips);
  g.setAttribute('skinIndex', new BufferAttribute(of, 4)), g.setAttribute('skinWeight', new BufferAttribute(weight, 4));
  to.say('reach', bare, reachOf(mesh, f.bones.Hips), reachOf(mesh, f.bones.Head), reachOf(mesh, new Bone()));
}

// ---- how a thing is taken --------------------------------------------------------------------------------------------------
const graspNotes = (g: Grasp) => ('handle' in g
  ? ['handle', g.hand ?? 'any', !!g.round, g.handle, g.along ?? [0, 1, 0], g.front ?? [0, 0, 1], g.thick ?? 0.03, !!g.either, g.arc ?? 180]
  : ['spot', g.hand ?? 'any', !!g.round, g.thumb, g.fingers, g.palm, !!g.flat]);
const howNotes = (h: Handling) => [(h.grasps ?? []).map(graspNotes), h.mouth, h.tip, h.base, h.up, h.level, h.weight, h.mass, h.box ? [h.box.at, h.box.size] : 'no box', h.hangs,
  Object.entries(h.lies ?? {}).map(([k, l]) => [k, l.base, l.up]), Object.entries(h.spots ?? {}), (h.seats ?? []).map((s) => [s.at, s.turn, s.tuck])];
const padNotes = (p: Pads) => [p.thumb, p.fingers, p.thumbFaces, p.fingersFace, p.lies, fingers(p.q)];
const gripNotes = (g: Grip) => [g.spin, g.roll, g.lift, g.position, g.quaternion, fingers(g.fingers), fingers(g.open)];
const SIZES: P3[] = [[0.02, 0.06, 0.003], [0.21, 0.004, 0.29], [0.03, 0.03, 0.8], [0.08, 0.1, 0.08], [0.3, 0.32, 0.3], [0.06, 0.2, 0.12], [0.004, 0.2, 0.15], [0.15, 0.22, 0.03]];
function kinds(to: Notes): void {
  const r = rng(40), three = (v: Vector3): P3 => [v.x, v.y, v.z];
  HANDLED_KINDS.forEach((kind) => to.say(kind, SIZES.map((size) => [howNotes(handlingFor(kind, { size })), howNotes(handlingFor(kind, { at: three(place(r, 0.1)), size }))])));
  for (let i = 0; i < 10; i++) {
    const root = new Group(), thing = new Group(), add = (g: BufferGeometry) => { const m = new Mesh(g); m.position.copy(place(r, 0.1)), m.quaternion.copy(turned(r)), thing.add(m); };
    root.position.copy(place(r)), root.quaternion.copy(turned(r)), thing.position.copy(place(r)), thing.quaternion.copy(turned(r)), root.add(thing);
    if (i) add(box(0.03, 0.2, 0.02)), add(rod());
    const own = ownBox(thing);
    handledAs(thing, HANDLED_KINDS[i % 8], undefined, { tip: 12, mass: 0.4, spots: { clasp: [0.1, 0.2, -0.3] } });
    const how = handlingOf(thing)!;
    to.say(`thing${i}`, own.at ?? [0, 0, 0], own.size, howNotes(how), spot(thing, 'clasp')(), weightOf(how), weightOf(null), weightOf({ mass: 2 }), refusal(() => spot(thing, 'eye')));
  }
}
function handling(to: Notes, who: Who): void {
  const rig = rigOf(who), r = rng(60 + BODIES.indexOf(who));
  for (const h of SIDES) {
    const g = gripFrame(rig, h), shapes = new Log();
    to.say(`${h}-pads`, [-0.3, 0, 0.2, 0.55, 1, 1.1].map((c) => padNotes(handPads(rig, h, c))));
    for (let i = 0; i < 10; i++) shapes.add(padNotes(handPads(rig, h, { curl: r(), index: i % 3 ? undefined : 0, thumb: i % 2 ? r() : undefined, oppose: r(), flat: r(), span: r(), lay: i % 4 === 1 })));
    to.say(`${h}-shapes`, shapes);
    for (const w of [0, 0.004, 0.013, 0.031, 0.05, 0.077, 0.1, 0.4]) to.say(`${h}-wide${w}`, padNotes(handOpen(rig, h, w)), padNotes(handOpen(rig, h, w, true)), [0, 0.3, 0.85, 1.2].map((lift) => { const p = handLaid(rig, h, w, lift); return [padNotes(p), laidGap(p)]; }));
    const things: Object3D[] = HANDLED_KINDS.map((kind, i) => handledAs(new Object3D(), kind, { size: SIZES[i] }));
    things.push(
      handled(new Object3D(), { grasps: [{ thumb: [0, 0.01, -0.03], fingers: [0.01, 0, 0.03], hand: 'L' }, { thumb: [0.01, 0.02, 0], fingers: [0, 0.03, 0.05], round: true }], up: [0.1, 1, 0.2], mouth: [0.001, 0.2, 0] }),
      handled(new Object3D(), { grasps: [{ thumb: [0, -0.02, 0.01], fingers: [0.01, 0.03, 0.03], flat: true }, { handle: [0, 0.1, 0], thick: 0.07, hand: 'R' }] }),
      new Object3D(),
      handled(new Object3D(), { grasps: [{ thumb: [0, 0.085, -0.034], fingers: [0, 0.065, 0.034], palm: [-1, 0, 0], round: true, hand: h }], mouth: [0, 0.15, -0.034], tip: 40, base: [0, 0, 0], level: true }),
    );
    things.forEach((thing, t) => {
      thing.position.copy(place(r)), thing.quaternion.copy(turned(r));
      const grasps = graspsFor(thing, h), taken = new Log();
      to.say(`${h}-grasps${t}`, grasps.map(graspNotes), [null, ...grasps].map((grasp) => [[0, 0, 1], [1.3, 2.2, 0.32], [-0.4, 0.5, 0]].map(([spin, roll, lift]) => gripNotes(gripOn(rig, h, thing, grasp, spin, roll, lift)))));
      for (let i = 0; i < 3; i++) {
        const from = place(r), left = i === 1 ? undefined : place(r).normalize(), best = i === 2 ? bestGrip(rig, h, thing, from, left, undefined, 0) : bestGrip(rig, h, thing, from, left);
        const at = place(r), turn = turned(r), up = place(r), toward = place(r), along = i === 1 ? undefined : place(r), outAt = new Vector3(), outTurn = new Quaternion();
        taken.add(gripNotes(best), gripNotes(bestGrip(rig, h, thing, from, left, i ? { at, turn, grip: best } : { at, turn })));
        taken.add(pointFor(thing, best, h, [0.1, 0.2, 0.3]), pointFor(null, null, h, [0.1, 0.2, 0.3]));
        const way = thingTurn(thing, best, h, up, toward, new Quaternion(), along, i === 2, i ? undefined : [0, 0.3, 1]);
        handOn(best, at, way, g.position, outAt, outTurn);
        taken.add(way, outAt, outTurn);
      }
      to.say(`${h}-taken${t}`, taken);
    });
    // (asked again the other way about: nothing may hang on the order)
    to.say(`${h}-again`, things.map((thing, t) => gripNotes(bestGrip(rig, h, thing, new Vector3(0.1 * t, 1, 0.2)))));
  }
}

// ---- an arm that reaches ---------------------------------------------------------------------------------------------------
function reaching(to: Notes, who: Who): void {
  const rig = rigOf(who), r = rng(80 + BODIES.indexOf(who)), f = bodyOf(rig), small = (a: number) => turned(r, a), whole = f as unknown as Reacher, bare = { getBone: f.getBone, grips: f.grips } as unknown as Reacher;
  to.say('none', !!elbowOf(whole, 'L'));
  let log = new Log();
  forced.most = 0;
  for (let i = 0; i < 400; i++) {
    const h = i % 3 ? 'R' : 'L', P = h === 'L' ? 'Left' : 'Right', s = h === 'L' ? 1 : -1, body = i % 10 === 7 ? bare : whole, arm = () => log.add((['UpperArm', 'LowerArm', 'Hand'] as const).map((n) => f.bones[`${P}${n}`].quaternion));
    if (i % 4 === 0) {
      f.root.position.copy(place(r)), f.root.quaternion.copy(small(6));
      for (const n of ['Hips', 'Spine', 'Chest', 'Neck', 'Head', 'LeftShoulder', 'RightShoulder'] as const) f.bones[n].quaternion.copy(small(0.6));
      for (const S of ['Left', 'Right'] as const) {
        const w = S === 'Left' ? -1 : 1;
        f.bones[`${S}UpperArm`].quaternion.setFromAxisAngle(new Vector3(0, 0, 1), w * r() * 1.4).multiply(small(0.8));
        f.bones[`${S}LowerArm`].quaternion.setFromAxisAngle(new Vector3(0, 1, 0), w * r() * 2);
        f.bones[`${S}Hand`].quaternion.copy(small(1));
      }
    }
    f.bones.Chest.updateWorldMatrix(true, false);
    const kind = i % 5, p = place(r), at = kind === 0 ? new Vector3(p.x * 0.15, p.y * 0.3, p.z * 0.15) : kind === 1 ? new Vector3(p.x * 0.9, p.y * 0.9, p.z * 0.9) : new Vector3(s * (0.15 + 0.25 * p.x), 0.1 + 0.6 * p.y, 0.3 + 0.35 * p.z);
    const target = f.bones.Chest.localToWorld(at.multiplyScalar(rig.K)), w = i % 6 === 0 ? 1 : i % 6 === 5 ? 0 : r(), how: NonNullable<Parameters<typeof reachTo>[4]> = {};
    if (i % 2) how.turn = turned(r);
    if (i % 7 === 2) how.pole = place(r).normalize();
    if (i % 5 === 3) how.wrist = true;
    if (i % 11 === 4) how.whole = true;
    if (i % 13 > 9) how.again = true;
    if (i % 17 === 5) how.pin = place(r).normalize();
    limiting.on = i % 19 !== 8;
    if (i % 23 === 0) forced.most = 0;
    log.add(i % 9 ? reachTo(body, h, target, w, how) : reachTo(body, h, target), forced.most);
    const e = elbowOf(body, h)!;
    log.add(e.side, e.line), arm();
    if (i % 10 === 9) reachClear(body, h), arm();
    if (i % 12 === 11) reachEnd(body, h), arm();
    if (i % 25 === 24) to.say(`${i + 1}`, log), (log = new Log());
  }
  limiting.on = true;
}

// ---- cords -----------------------------------------------------------------------------------------------------------------
function cord(to: Notes, id: PropId, mirror: boolean): void {
  const g = makeProp(id, { mirror }), root = new Group(), meshes: Mesh[] = [], cords = cordsOf(g), r = rng(100), last = cords[cords.length - 1];
  root.add(g), g.traverse((o) => { if ((o as Mesh).isMesh) meshes.push(o as Mesh); });
  to.say('names', cords.map((c) => c.name), cordOf(g) === cords[0], cordOf(g, last.name) === last, !!cordOf(g, 'nothing'), cordsOf(root).length);
  let log = new Log();
  const tell = () => {
    for (const c of cords) log.add(c.length, c.open, c.flying, c.tied, c.points);
    for (const m of meshes) { const ball = m.geometry.boundingSphere; log.add(m.visible, m.geometry.getAttribute('position').array, m.geometry.getAttribute('normal').array, ball && [ball.center, ball.radius]); }
  };
  const said = (what: string) => { to.say(what, log), (log = new Log()); };
  const frames = (n: number, what: string, around: (c: Cord, i: number) => CordAround, dt = 1 / 60) => {
    for (let i = 0; i < n; i++) { for (const c of cords) c.update(dt, around(c, i)); if (i % 5 === 4 || i === n - 1) tell(); }
    said(what);
  };
  tell(), said('rest');
  root.position.set(0.3, 1.2, -0.2), root.quaternion.copy(turned(r));
  const solids = new Float32Array(21), hand = (x = 0.5) => ({ ground: 0, other: new Vector3(x, 1, 0.1) });
  for (let i = 0; i < 3; i++) { const a = place(r, 0.6), b = place(r, 0.6); solids.set([a.x, a.y + 0.6, a.z, b.x, b.y + 0.6, b.z, 0.08 + 0.1 * r()], i * 7); }
  frames(6, 'still', () => ({ solids }));
  frames(20, 'moved', (_, i) => { root.position.x += 0.02, g.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), 0.08 * i), solids[2] += 0.01, solids[5] -= 0.01; return { ground: 0.1, solids }; });
  frames(6, 'slope', () => ({ ground: (x: number, z: number) => 0.2 * x - 0.1 * z + 0.3 }));
  frames(20, 'swung', (c, i) => { c.swing(new Vector3(Math.cos(i * 0.5), 0.1, Math.sin(i * 0.5)), 0.8); return { ground: 0 }; });
  frames(10, 'hand', (c) => { c.swing(null), (c.other = true); return hand(); });
  frames(10, 'handmoved', (_, i) => hand(0.5 + 0.01 * i), 1 / 30);
  for (const c of cords) c.other = false;
  frames(4, 'let', () => ({ ground: 0 }));
  for (const c of cords) c.fly([1.5, 1.8, 2.5], { holds: true });
  frames(50, 'thrown', () => hand());
  root.position.y += 0.1;
  frames(5, 'held', () => ({}));
  for (const c of cords) c.loose();
  frames(5, 'loose', () => ({}));
  for (const c of cords) c.back();
  frames(5, 'back', () => ({ ground: 0 }));
  for (const c of cords) c.fly(new Vector3(1, 0.2, 1.4), { time: 0.4 });
  frames(5, 'flying', () => ({ ground: 0 }));
  frames(1, 'long', () => ({ ground: 0 }), 0.3);
  frames(35, 'flown', () => ({ ground: 0 }));
  const post = new Object3D();
  post.position.set(1, 1, 0.4), post.quaternion.copy(turned(r));
  for (const c of cords) c.tie(post, [0.1, 0.2, 0]);
  frames(10, 'tied', () => { post.position.x += 0.01; return { ground: 0 }; });
  for (const c of cords) c.settle();
  frames(3, 'settled', () => ({ ground: 0 }));
  for (const c of cords) c.tie(new Vector3(0.4, 0.9, 0.5));
  frames(6, 'place', () => ({ ground: 0 }));
  for (const c of cords) c.tie(null), (c.ground = 0.25);
  frames(8, 'own', () => ({ ground: 0 }));
  frames(2, 'nothing', () => ({}), 0);
  root.position.x += 3;
  frames(2, 'away', () => ({}), 0);
  root.scale.setScalar(1.4);
  frames(10, 'large', () => ({}), 0.007);
}

// ---- aids, and what an outfit keeps ----------------------------------------------------------------------------------------
const AIDED: ClipName[] = ['TPose', 'Idle', 'Walk', 'Stroll', 'Limp', 'Drunk', 'Sneak', 'March', 'Run', 'Jog', 'WalkBack', 'StrafeLeft', 'Skip', 'Shamble', 'Carry', 'Wave', 'Bow', 'Sit', 'SitDown', 'SitGround', 'StandUp', 'Kneel', 'KneelBoth', 'Squat', 'Crouch', 'Sleep', 'Lie', 'Fall', 'Die', 'Stagger', 'Dance', 'Jump', 'Leap', 'TurnLeft', 'Talk', 'Nod', 'Point', 'Drink', 'Give', 'PickUp', 'Throw', 'HandsOnHips', 'ArmsCrossed', 'Shrug', 'CarryHung', 'Climb', 'Roll', 'Pray', 'Mantle', 'Swim'];
const AIDS: Record<string, (rig: Rig) => Aid> = {
  cane: (rig) => aidOf(rig, null, ['cane']), staff: (rig) => aidOf(rig, null, ['staff']), crutch: (rig) => aidOf(rig, null, ['crutch'], true), left: (rig) => aidOf(rig, { hand: 'R' }, ['staff']),
};
const tracks = (all: { name: string; times: ArrayLike<number>; values: ArrayLike<number> }[]) => all.map((t) => [t.name, t.times.length, t.times, t.values]);
/** A clip with each aid, on one body after the other. */
function aided(to: Notes, n: ClipName, i: number): void {
  Object.entries(AIDS).forEach(([key, aid], k) => { const rig = rigOf(BODIES[(i + k) % BODIES.length]); to.say(key, tracks(bakeClip(n, rig, 0.1, [], (i + k) % 2 === 1, false, aid(rig)).tracks)); });
}
/** The clips that take a thing from where it is kept, or put it back. */
const CARRIED = { ...HANDLE, ...POCKETS };
function carried(to: Notes, n: ClipName): void {
  const use = CARRIED[n].carry!;
  for (const who of ['usual', 'child'] as const) {
    const rig = rigOf(who), kept = use.points.flatMap((id) => use.holds.map((holds) => usualCarry(rig, id, holds))).filter((k): k is Kept => !!k);
    to.say(`${who}-kept`, kept.map((k) => [k.id, k.bone, k.holds, !!k.thing, !!k.inside, k.at, k.q, k.pull]));
    // (each of the ways on one of the two is enough)
    if (who === 'usual') to.say('plain', tracks(bakeClip(n, rig, 0.1, kept).tracks)), to.say('swept', tracks(bakeClip(n, rig, 0.1, kept, false, true).tracks));
    else to.say('mirror', tracks(bakeClip(n, rig, 0.1, kept.map(mirrorKept), true).tracks)), to.say('second', tracks(bakeClip(n, rig, 0.1, kept.slice(1)).tracks));
  }
}
function carrying(to: Notes): void {
  const r = rng(120), turns = new Log(), kept = new Log();
  to.say('names', CARRY_IDS.map((id) => { const u = underTails(id); return [id, CARRY_NAMES[id], mirrorCarry(id), u ? [u.bone, u.to] : 'nothing']; }));
  to.say('near', ['item', 'sword', 'canteen', 'keys', 'datapad', 'pistol', ''].map((h) => nearHand(h)));
  for (let i = 0; i < 40; i++) {
    const y = place(r), z = place(r), at = place(r), q = turned(r), k = mirrorKept({ id: CARRY_IDS[i % CARRY_IDS.length], bone: 'LeftUpperLeg', at, q, holds: 'sword', pull: [0, -1, 0], thing: true });
    turns.add(carryTurn(y, z)), kept.add(k.id, k.bone, k.at, k.q, k.holds, k.pull);
  }
  to.say('turns', turns), to.say('mirrored', kept);
  to.say('uses', Object.values(CARRIED).filter((d) => d.carry).map((d) => { const u = mirrorUse(d.carry!); return [u.hand, u.points, u.holds, !!u.both]; }));
  to.say('girths', girthOf(0.04), girthOf([0.04, 0.02]));
  for (const who of BODIES) to.say(`aids-${who}`, Object.values(AIDS).map((of) => { const a = of(rigOf(who)); return [a.hand, a.how, a.foot, a.tip, a.fwd]; }));
}

// ---- what a clip throws and works ------------------------------------------------------------------------------------------
function throwing(to: Notes): void {
  const r = rng(140);
  let log = new Log();
  for (let i = 0; i < 200; i++) {
    const keys = Array.from({ length: 1 + Math.floor(r() * 4) }, (_, k): [number, number] => { const t = k * 0.4 + r() * 0.3; return [t, r()]; });
    log.add(keyed(keys, r() * 2));
    const end = (): TossWay['a'] => { const p = place(r, 0.5), q = turned(r); return [p.x, p.y, p.z, q.x, q.y, q.z, q.w]; };
    const ways = Array.from({ length: 1 + Math.floor(r() * 3) }, (_, k): TossWay => {
      const from = k * 0.5 + r() * 0.2, until = from + 0.1 + r() * 0.4, into = comes(r, 0.5) ? 'L' : 'R', bounce = comes(r, 0.4), spin = comes(r, 0.4) ? r() * 3 : 0, a = end(), b = end();
      return { from, to: until, into, ...(bounce ? { bounce } : {}), ...(spin ? { spin } : {}), a, b };
    });
    const hand = comes(r, 0.5) ? 'L' : 'R', T = 0.6 + r(), loop = comes(r, 0.5), t = r() * T, at = tossAt({ hand, ways }, t, T, loop);
    if ('way' in at) log.add(ways.indexOf(at.way), at.u);
    else log.add(at.hand);
    const p = new Vector3(), q = new Quaternion(), u = r(), middle = place(r, 0.1), size = r() * 0.1;
    tossed(ways[0], u, [middle.x, middle.y, middle.z], size, p, q);
    log.add(p, q);
    if (i % 20 === 19) to.say(`${i + 1}`, log), (log = new Log());
  }
}
/** The parts of the things a clip works: a bolt that is drawn, a drawer, a page. */
function working(to: Notes, n: ClipName): void {
  const info = CLIP_INFO[n];
  for (const id of new Set(info.works!.map((w) => w.prop!).filter(Boolean))) for (const mirror of [false, true]) {
    const thing = makeProp(id, { mirror }), root = new Object3D(), L = new Object3D(), R = new Object3D(), log = new Log();
    root.position.set(0.1, 1.2, 0.3), L.position.set(0.2, 0.1, 0.05), L.quaternion.set(0.1, 0.2, 0.3, 0.9).normalize(), R.position.set(-0.2, 0.15, 0.1), R.quaternion.set(-0.3, 0.1, 0.2, 0.8).normalize();
    root.add(L, R), R.add(thing);
    for (let k = 0; k <= 12; k++) {
      workParts(thing, info.works!.filter((w) => w.prop === id), (info.duration * k) / 12, { L, R }, mirror ? 'R' : 'L');
      for (const [name, o] of Object.entries(propParts(thing))) log.add(name, o.visible, o.position, o.quaternion, o.scale);
    }
    to.say(mirror ? `${id}-mirrored` : id, log);
  }
}

// ---- packs of things -------------------------------------------------------------------------------------------------------
/** A thing as it comes out of a pack: all that hangs on it, and what it says of itself. */
function made(g: Group): Log {
  for (const name of [...Object.keys(propParts(g)), ...((g.userData.bends as string[] | undefined) ?? [])]) propPart(g, name, 0.4);
  const u = g.userData, log = new Log().add(u.prop, !!u.pinch, !!u.mirrored, u.bends ?? [], u.girth ?? 'no girth', u.strung ? [u.strung.reach, u.strung.nock, u.strung.with] : 'not strung');
  g.traverse((o) => {
    log.add(o.name, o.visible, o.position, o.quaternion);
    const m = o as Mesh;
    if (m.isMesh) log.add(m.userData.channel ?? '', m.userData.noInk ?? '', m.geometry.getAttribute('position').array, m.geometry.getAttribute('normal').array, m.geometry.index!.array, (m.geometry.morphAttributes.position ?? []).map((a) => [a.name, a.array]), m.morphTargetInfluences ?? []);
  });
  return log;
}
/** Every seventh thing, in pieces and whole, through a pack and back. */
function packed(to: Notes, id: PropId): void {
  const pack = new PropPack(unpackProps(packProps(propPackData([id, { id, key: 'whole', whole: true }], { lod: 1 }))));
  for (const key of [id, 'whole']) for (const mirror of [false, true]) to.say(`${key}${mirror ? '-mirrored' : ''}`, made(pack.make(key, { mirror })!));
}
function packs(to: Notes): void {
  const asks: (PropId | PropAsk)[] = ['cup', 'sword', 'axe', 'signshield', 'book', 'saw', { id: 'cup', key: 'redcup', colors: { main: '#aa2211' }, hand: 0.8, condition: 'torn' }, { id: 'rifle', whole: true }], whole = packProps(propPackData(asks, { atlas: 512 }));
  const data = unpackProps(whole), pack = new PropPack(data), g = data.game.opaque!, r = rng(160);
  to.say('entries', data.props.map((p) => [p.key, p.id, p.hand ?? 1, p.body ?? 1, !!p.whole]), pack.keys);
  to.say('mesh', g.position, g.normal, g.uv, g.index);
  to.say('atlas', data.game.atlas);
  to.say('near', [0.7, 0.75, 0.9, 0.95, 1].map((hand) => pack.keyFor('cup', hand) ?? 'none'), pack.keyFor('cup', 1, 'redcup') ?? 'none', pack.keyFor('spade') ?? 'none');
  to.say('none', !!pack.make('spade'));
  const other = whole.slice(), later = whole.slice();
  other[0] = 0, later[4] = 9;
  to.say('damaged', [new Uint8Array(0), other, later].map((b) => refusal(() => unpackProps(b))), refusal(() => propPackData(['cup', 'cup'])), refusal(() => unpackProps(packGame(data.game))));
  // (one that is cut short is refused by both, here by the engine and so in its words)
  to.say('short', refusal(() => unpackProps(whole.slice(0, whole.length - 5000))) !== 'nothing');
  to.say('clips', (Object.keys(CLIP_INFO) as ClipName[]).map((n) => [n, clipProps([n]).join(), clipProps([n], true).join()]));
  to.say('several', Array.from({ length: 30 }, () => { const some = [0, 1, 2, 3].map(() => pick(r, Object.keys(CLIP_INFO) as ClipName[])); return clipProps(some, true).join(); }));
}

// ---- a person out of a pack ------------------------------------------------------------------------------------------------
const PLAYED: Record<string, () => FlexoidConfig> = { knight: () => PRESETS.Knight, armed: () => JSON.parse(ARMED), anyone: () => randomConfig(31) };
const ARMED = '{"parts":{"belt":"gunbelt","glasses":"goggles","hat":"none"},"body":{"height":1.62}}';
/** Who walks and jumps by the clips that were kept, comes nearer, and takes a thing. */
function playing(to: Notes, who: string): void {
  const f = PlayFigure.fromGameData(unpackGame(packGame(Flexoid.gameData(PLAYED[who](), [{ lod: 3 }, { lod: 2, atlas: 256 }], undefined, 'all', ['Walk', 'Wave', 'Idle', 'Jump'])))), marks = new Log();
  const pose = () => {
    const log = new Log();
    f.object.updateMatrixWorld(true);
    log.add(f.skeleton.bones.map((b) => b.matrixWorld.elements), f.eyePoint(new Vector3(), false), f.playing ?? 'nothing', f.clipTime);
    f.object.traverse((o) => { if ((o as Mesh).isMesh) log.add((o as Mesh).morphTargetInfluences ?? []); });
    return log;
  };
  const step = (n: number, what: string) => { const log = new Log(); for (let i = 1; i <= n; i++) { f.update(1 / 30); if (i % 8 === 0 || i === n) log.add(pose()); } to.say(what, log); };
  f.seed = 5, f.onMark = (m, clip) => void marks.add(m.kind, m.bone, clip);
  to.say('clips', f.clipNames, !!f.getClip('Walk'), !!f.getClip('Walk', true), !!f.getClip('Run'), f.levels.length, pose());
  f.play('Walk'), step(40, 'walk');
  f.expression.face = 'grin', f.expression.say('Good morning to you all');
  f.play('Jump', { fade: 0.1, speed: 1.3 }), step(40, 'jump');
  f.setLevel(1), step(4, 'near');
  const thing = f.thingsOut()[0];
  if (thing) f.hold(thing, 'R'), step(9, 'holds');
  to.say('refused', refusal(() => f.play('Run')), refusal(() => f.play('Walk', { mirror: true })));
  f.stop(), to.say('stopped', pose(), marks);
}
/** What a worker builds for another thread, and what it says of what cannot be built. */
function served(to: Notes): void {
  let ask: (e: { data: unknown }) => void = () => {}, reply: { data?: GameData; error?: string } = {};
  serveBuilds({ addEventListener: (_, l) => (ask = l), postMessage: (m) => (reply = m) });
  [ARMED, '{"parts":{"hat":"nothing of ours"}}', '{"parts":{"top":"tshirt"}}'].forEach((config, i) => {
    ask({ data: { flexoid: 'build', id: i, config: JSON.parse(config), game: i === 2 ? { lod: 2, atlas: 64 } : { lod: 3 }, face: i ? undefined : 64, out: i ? [] : ['hipR'] } });
    const d = reply.data, all = new Log().add(reply.error ?? 'built');
    if (d) all.add(d.K, d.opaque.position, d.opaque.normal, d.opaque.uv, d.opaque.color, d.opaque.index, d.atlas, d.stats.triangles, (d.things ?? []).map((t) => [t.id, t.arrays.position]));
    // (in C++ there are three ways to it, and each has to give this)
    for (const way of ['answer', 'local', 'thread']) to.say(`${way}${i}`, all);
  });
}

// ---- all of it -------------------------------------------------------------------------------------------------------------
area('hands', (): Job[] => [
  ['kinds', kinds],
  ['carrying', carrying],
  ['throwing', throwing],
  ['packs', packs],
  ['served', served],
  ...Object.keys(PLAYED).map((who): Job => [`playing ${who}`, (to) => playing(to, who)]),
  ...BODIES.flatMap((who): Job[] => [[`hold ${who}`, (to) => hold(to, who)], [`handling ${who}`, (to) => handling(to, who)], [`reaching ${who}`, (to) => reaching(to, who)]]),
  ...[...DEFS.values()].filter((d) => d.cords).map((d) => d.id).sort().flatMap((id) => [false, true].map((mirror): Job => [`cord ${id}${mirror ? ' mirrored' : ''}`, (to) => cord(to, id, mirror)])),
  ...AIDED.map((n, i): Job => [`aided ${n}`, (to) => aided(to, n, i)]),
  ...(Object.keys(CARRIED) as ClipName[]).filter((n) => CARRIED[n].carry).map((n): Job => [`carried ${n}`, (to) => carried(to, n)]),
  ...(Object.keys(CLIP_INFO) as ClipName[]).filter((n) => CLIP_INFO[n].works?.some((w) => w.prop)).map((n): Job => [`working ${n}`, (to) => working(to, n)]),
  ...PROP_IDS.filter((_, i) => i % 7 === 0).map((id): Job => [`packed ${id}`, (to) => packed(to, id)]),
]);
