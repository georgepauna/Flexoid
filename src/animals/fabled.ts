import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, Sink, sweep } from '../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../core/math';
import { ball, facing } from '../core/prims';
import { feather, FeatherOptions } from './birds';
import { carried, lie, QUADRUPED, sit } from './clips/quadruped';
import { curve, Kit, RingPoint, v3 } from './kit';
import { APose, blinks, hold, keys, ramp, ring, wave } from './pose';
import { QuadJoints, Skel, V3, YZ } from './skel';
import type { AnimalClip, ClipContext, ClipKind } from './types';
import { buckle } from './wear';

/**
 * What the beasts of old tales have in common: four legs and a pair of wings besides, of skin on long fingers or of
 * feathers, folded along the body on the ground; and the clips that go with that.
 *
 * - `beast(joints, more)` is `quadruped()` with a back of more bones, or with no forelegs. `wingBones(skel, plan)` hangs
 *   the wings on it: an arm of three bones and a fan of rays, each with the way it lies folded and the way it is opened.
 *   Where the wings are the forelegs too (`plan.walks`), the leg solver has the arm on the ground and `wings` in the air.
 * - `webbed` draws a wing of skin between the rays, `feathered` one of feathers on them.
 * - Clips: `wings(p, { spread, raise, … })` is the whole pose of them, `neckWay` and `limbs` set a neck and legs by
 *   where they point, `FLIGHT` is the six clips in the air, `WINGED` the plan's clips with what the wings do in them.
 */
const DEG = Math.PI / 180, SIDES = [['Left', 1], ['Right', -1]] as const;
/** Which way something goes in the side view, degrees: 0 down, 90 ahead, -90 back, 180 up. */
const way = (a: Vector3 | V3, b: Vector3 | V3): number => { const p = v3(a), q = v3(b); return Math.atan2(q.z - p.z, -(q.y - p.y)) / DEG; };
const near = (a: number, to: number): number => a + 360 * Math.round((to - a) / 360);

// ---- the skeleton ------------------------------------------------------------------------------------------------------------------------------
export interface BeastMore {
  /** Bones of the back between the root and the chest, and between the root and the loin, from the root outward. */
  front?: YZ[];
  back?: YZ[];
  /** Without forelegs: its wings are those. */
  noFore?: boolean;
}
/** `quadruped()` for a longer back, or for two legs. The same names, with `Front1` … and `Back1` … between. */
export function beast(q: QuadJoints, o: BeastMore = {}): Skel {
  const s = new Skel(), mid = ([y, z]: YZ): V3 => [0, y, z], front = (o.front ?? []).map((_, i) => `Front${i + 1}`), back = (o.back ?? []).map((_, i) => `Back${i + 1}`);
  s.bone('Body', null, mid(q.body));
  back.forEach((n, i) => s.bone(n, i ? back[i - 1] : 'Body', mid(o.back![i])));
  s.bone('Loin', back[back.length - 1] ?? 'Body', mid(q.loin)).bone('Hips', 'Loin', mid(q.hips));
  front.forEach((n, i) => s.bone(n, i ? front[i - 1] : 'Body', mid(o.front![i])));
  s.bone('Chest', front[front.length - 1] ?? 'Body', mid(q.chest));
  const neck = q.neck.map((_, i) => `Neck${i + 1}`), tail = q.tail.slice(0, -1).map((_, i) => `Tail${i + 1}`);
  neck.forEach((n, i) => s.bone(n, i ? neck[i - 1] : 'Chest', mid(q.neck[i])));
  s.bone('Head', neck[neck.length - 1], mid(q.head)).bone('Jaw', 'Head', mid(q.jaw)).pair('Eye', 'Head', q.eye!).pair('Lid', 'Head', q.eye!);
  const ears = q.ear ? q.ear.slice(0, -1).map((_, i) => (i ? `Ear${i + 1}` : 'Ear')) : [];
  ears.forEach((n, i) => s.pair(n, i ? ears[i - 1] : 'Head', q.ear![i]));
  tail.forEach((n, i) => s.bone(n, i ? tail[i - 1] : 'Hips', mid(q.tail[i])));
  const { fore: f, hind: h } = q, out = (l: { x: number; foot?: number }, top: number, low: number) => ([y, z]: YZ): V3 => [lerp(l.x, l.foot ?? l.x, clamp((top - y) / (top - low), 0, 1)), y, z], F = out(f, f.shoulder[0], f.ball[0]), H = out(h, h.hip[0], h.ball[0]);
  if (!o.noFore) {
    s.pair('Blade', 'Chest', [f.x * 0.8, ...f.blade]);
    for (const [n, up, p] of [['UpperArm', 'Blade', f.shoulder], ['Forearm', 'UpperArm', f.elbow], ['Hand', 'Forearm', f.wrist], ['Paw', 'Hand', f.ball]] as const) s.pair(n, up, F(p));
  }
  for (const [n, up, p] of [['Thigh', 'Hips', h.hip], ['Shin', 'Thigh', h.knee], ['Foot', 'Shin', h.hock], ['Toe', 'Foot', h.ball]] as const) s.pair(n, up, H(p));
  for (const [side, sg] of SIDES) {
    if (!o.noFore) s.legs.push({ id: 'F' + side[0], side: sg, kind: 'fore', bones: ['UpperArm', 'Forearm', 'Hand'].map((n) => side + n), toe: side + 'Paw', blade: side + 'Blade', fold: [1, 0.12], axis: [-1, 0, 0] });
    s.legs.push({ id: 'H' + side[0], side: sg, kind: 'hind', bones: ['Thigh', 'Shin', 'Foot'].map((n) => side + n), toe: side + 'Toe', fold: [1, 0.85], axis: [1, 0, 0] });
  }
  s.roles = { front: [...front, 'Chest'], back: [...back, 'Loin', 'Hips'], neck, head: 'Head', jaw: 'Jaw', tail, ears, eye: 'Eye', lid: 'Lid', wing: [] };
  return s;
}

/** One ray of a wing (a finger, the spur at the elbow, a row of feathers): the way each of its bones lies folded and points when the wing is stretched, and how long they are. */
export interface Ray {
  /** Where it grows from: 0 the shoulder, 1 the elbow, 2 the wrist, 3 the end of the hand; 2.5 is half along that. */
  from: number;
  rest: number[];
  open: number[];
  len: number[];
  /** How far out from the middle its joints and its end are. */
  x?: number[];
}
export interface WingPlan {
  shoulder: V3;
  elbow: V3;
  wrist: V3;
  /** The end of the hand, where there is one (a feathered wing; fingers grow from the wrist). */
  tip?: V3;
  /** Stretched, seen from above, degrees: 0 straight out, 90 ahead, -90 back. */
  open: [number, number, number];
  /** From the leading edge of the wing inward. */
  rays: Ray[];
  /** The wing is a foreleg too, and stands on its wrist. */
  walks?: boolean;
  /** How it beats: degrees up and down from level, and how much it folds on its way up. */
  beat?: { up: number; down: number; fold: number };
}
interface WingBone { name: string; up: number; rest: number; open: number; kind: 0 | 1 | 2 }
export interface WingRig { plan: WingPlan; bones: WingBone[]; rays: { bones: string[]; line: Vector3[] }[]; beat: { up: number; down: number; fold: number } }
const RIGS = new WeakMap<Skel, WingRig>();
/** The wings of a skeleton, or null for a beast without. */
export const rigOf = (s: Skel): WingRig | null => RIGS.get(s) ?? null;
const ARM = ['WingArm', 'WingFore', 'WingHand'];

/** Wings hung on the chest: WingArm, WingFore, WingHand, and for every ray `Ray1`, `Ray1b` … */
export function wingBones(s: Skel, w: WingPlan, bone = 'Chest'): Skel {
  const J = [w.shoulder, w.elbow, w.wrist, w.tip ?? w.wrist].map(v3), bones: WingBone[] = [], rays: WingRig['rays'] = [];
  if (w.walks) s.pair('WingRoot', bone, w.shoulder);
  s.pair(ARM[0], w.walks ? 'WingRoot' : bone, w.shoulder).pair(ARM[1], ARM[0], w.elbow).pair(ARM[2], ARM[1], w.wrist);
  const rest = [way(J[0], J[1]), way(J[1], J[2]), w.tip ? way(J[2], J[3]) : way(J[1], J[2])];
  ARM.forEach((name, i) => bones.push({ name, up: i - 1, rest: near(rest[i], w.open[i]), open: w.open[i], kind: i === 0 ? 0 : 1 }));
  w.rays.forEach((r, i) => {
    const a = Math.min(2, Math.floor(r.from)), p = J[a].clone().lerp(J[a + 1], r.from - a), line = [p.clone()], names: string[] = [];
    r.rest.forEach((d, k) => {
      const name = `Ray${i + 1}${k ? 'bcd'[k - 1] : ''}`, l = r.len[k];
      if (r.x) p.x = r.x[k] ?? p.x;
      s.pair(name, k ? names[k - 1] : ARM[a], [p.x, p.y, p.z]);
      names.push(name);
      bones.push({ name, up: k ? bones.length - 1 : a, rest: near(d, r.open[k]), open: r.open[k], kind: 2 });
      p.add(new Vector3(0, -Math.cos(d * DEG) * l, Math.sin(d * DEG) * l));
      if (r.x) p.x = r.x[k + 1] ?? p.x;
      line.push(p.clone());
    });
    line[0].x = s.j('Left' + names[0])[0];
    rays.push({ bones: names, line });
  });
  if (w.walks) for (const [side, sg] of SIDES) s.legs.unshift({ id: 'F' + side[0], side: sg, kind: 'fore', bones: [side + 'WingArm', side + 'WingFore'], toe: side + 'WingHand', blade: side + 'WingRoot', axis: [-1, 0, 0] });
  s.roles.wing = [...ARM];
  RIGS.set(s, { plan: w, bones, rays, beat: { up: 46, down: 34, fold: 0.55, ...w.beat } });
  return s;
}

// ---- the pose of a wing ------------------------------------------------------------------------------------------------------------------------
export interface Wings {
  /** How far the arm and the rays are opened: 0 folded, 1 stretched. */
  spread?: number;
  /** How far the wing is lifted off the side, degrees: 0 as it lies there, 90 straight out, 170 up over the back. */
  raise?: number;
  /** The whole wing ahead (over 0) or back, degrees; its leading edge down. */
  sweep?: number;
  pitch?: number;
  /** The hand and the rays drawn in again on a wing that is spread (0 to 1), as on the way up. */
  fold?: number;
  /** The end of the wing bent up (over 0) or down against its root, degrees. */
  bend?: number;
}
/** Both wings, or one `side`: say it once a frame, it is the whole pose of them. A beast without wings does nothing. */
export function wings(p: APose, o: Wings, side?: 'L' | 'R'): APose {
  const rig = rigOf(p.skel);
  if (!rig) return p;
  const s = o.spread ?? 0, f = o.fold ?? 0, bend = o.bend ?? 0, raise = o.raise ?? 0, { bones, plan } = rig;
  // (every bone's own share of being open; how far it is turned from where it lies, all together)
  const T = bones.map((b, i) => (b.rest - b.open) * s * (1 - f * (i === 0 ? 0 : i === 1 ? 0.42 : i === 2 ? 0.6 : 0.5)));
  // (a wing stood on is off the ground as soon as it opens)
  const free = plan.walks ? smoothstep(0.0, 0.16, Math.max(s, raise / 70)) : 0;
  if (plan.walks && free <= 0) return p;
  const tips = bones.filter((b) => b.kind === 2 && b.name.length > 4).length ? 1 : 0;
  for (const [name, g] of SIDES) {
    if (side && side !== name[0]) continue;
    const root = plan.walks ? 'WingRoot' : ARM[0], t = (b: string, x: number, y = 0, z = 0) => p.turn(name + b, x, y * g, z * g);
    t(root, 0, -(o.sweep ?? 0));
    t(root, 0, 0, raise);
    t(root, -(o.pitch ?? 0));
    if (plan.walks) p.leg('F' + name[0], { free, joints: [-T[0], -(T[1] - T[0]), -(T[2] - T[1])] });
    bones.forEach((b, i) => {
      if (plan.walks && i < 3) return;
      const up = b.up < 0 ? 0 : T[b.up], own = T[i] - up;
      // (a joint further out bends up about the line ahead of the whole wing, wherever its own bone points)
      const bent = bend * (b.kind === 1 ? 0.32 : b.kind === 2 && b.up > 2 ? 0.42 : b.kind === 2 && b.up === 2 && tips ? 0.1 : 0) * (plan.walks && b.up === 2 ? 3 : 1);
      if (bent) t(b.name, -up), t(b.name, 0, 0, bent), t(b.name, T[i]);
      else t(b.name, own);
    });
  }
  return p;
}
/** One beat at `u` (0 to 1): down slowly and spread, up quickly with the hand drawn in, the ends always late. Lifted `mid` degrees in its middle (90 is level). */
export function beat(rig: WingRig['beat'], u: number, much = 1, mid = 94): Wings {
  const v = u - Math.floor(u), d = 0.56, dn = v < d, f = dn ? v / d : (v - d) / (1 - d), e = 0.5 - 0.5 * Math.cos(Math.PI * f), h = dn ? 1 - e : e;
  return { spread: 1, raise: mid + much * lerp(-rig.down, rig.up, h), fold: dn ? 0 : rig.fold * much * Math.sin(Math.PI * Math.pow(f, 0.8)), bend: much * (dn ? 34 * Math.sin(Math.PI * f) : -46 * Math.sin(Math.PI * f)), sweep: much * (dn ? lerp(-6, 13, e) : lerp(13, -6, e)), pitch: (dn ? 9 * Math.sin(Math.PI * f) : -13 * Math.sin(Math.PI * f)) * much };
}
/** One pose of the wings on the way into another. */
export const between = (a: Wings, b: Wings, k: number): Wings => Object.fromEntries((['spread', 'raise', 'sweep', 'pitch', 'fold', 'bend'] as const).map((n) => [n, lerp(a[n] ?? 0, b[n] ?? 0, k)]));
export const OPEN: Wings = { spread: 1, raise: 96, bend: 8, pitch: 3 };
/** Raised over its back and spread, to look as big as it can. */
export const SHOWN: Wings = { spread: 1, raise: 132, bend: 10, sweep: -4, pitch: -16 };

// ---- a neck and legs by where they point --------------------------------------------------------------------------------------------------------
const NECKS = new WeakMap<Skel, number[]>();
/** The neck from its root to the head, `k` of the way to where it is asked: each bone points so many degrees over level, from `low` at the shoulders to `high` at the head (however the trunk is tipped: say that first). `left` bends it round, `look` is where the head points then (up, left), `tilt` its left ear down. `neck`: the neck alone, for what turns the head by itself (`APose.muzzle`). */
export function neckWay(p: APose, k: number, low: number, high: number, o: { left?: number; look?: number; turn?: number; tilt?: number; bow?: number; neck?: boolean } = {}): APose {
  const { neck, head } = p.skel.roles, n = neck.length;
  let rest = NECKS.get(p.skel);
  if (!rest) { const at = [...neck, head].map((b) => p.skel.at[p.skel.index[b]]); NECKS.set(p.skel, (rest = neck.map((_, i) => Math.atan2(at[i + 1].y - at[i].y, at[i + 1].z - at[i].z) / DEG))); }
  let was = 0;
  neck.forEach((b, i) => { const f = n > 1 ? i / (n - 1) : 0.5, T = (lerp(low, high, f) + (o.bow ?? 0) * Math.sin(Math.PI * f) - rest![i] - p.up) * k; p.turn(b, was).turn(b, 0, ((o.left ?? 0) / n) * k).turn(b, -T); was = T; });
  if (o.neck) return p;
  return p.turn(head, was + (p.up - (o.look ?? 0)) * k, (o.turn ?? 0) * k, -(o.tilt ?? 0) * k);
}
/** Its muzzle to the ground, `k` of the way: the whole length of the neck let down ahead, so that `APose.muzzle` has little left to bend. */
export function reach(p: APose, k: number): void {
  const { neck, head } = p.skel.roles, at = (b: string) => p.skel.at[p.skel.index[b]], line = [...neck, head].map(at), long = line.slice(1).reduce((s, q, i) => s + q.distanceTo(line[i]), 0), nose = 2.3 * (at('LeftEye').z - at(head).z), down = -Math.asin(clamp((line[0].y - nose) / long, 0.1, 0.9)) / DEG;
  neckWay(p, k, down * 0.7, down * 1.15, { neck: true });
  if (p.muzzle) p.muzzle.y += 0.045;
}
/** Legs off the ground set by where their bones point, `k` of the way, however the trunk is tipped: degrees as in `way` for each bone down to the foot. */
export function limbs(p: APose, id: string, k: number, to: number[], splay = 0): APose {
  if (k > 0) for (const l of p.skel.legs) {
    if (l.bones.length < 3 || !(l.id === id || id === '*' || (id.length === 1 && l.id[0] === id))) continue;
    const at = [...l.bones, l.toe].map((b) => p.skel.at[p.skel.index[b]]), turn = to.map((v, i) => v - p.up - (i < 3 ? way(at[i], at[i + 1]) : 90));
    p.leg(l.id, { free: k, joints: turn.map((v, i) => v - (i ? turn[i - 1] : 0)), splay: splay * k });
  }
  return p;
}
const mixed = (a: number[], b: number[], k: number): number[] => a.map((v, i) => lerp(v, b[i], k));
/** How high over the ground the clips in the air are flown, in leg lengths: high enough for a stroke of the wings. */
export const HIGH = 1.1;
/** In the air, `k` of the way there from standing: lifted, the trunk tipped `up`, leaning over by `bank` to its left, the legs drawn up under it (`hang` 1: hanging); the forelegs `fore` of the way. */
export function aloft(p: APose, k: number, o: { up?: number; bank?: number; hang?: number; swing?: number; high?: number; fore?: number } = {}): void {
  const h = o.hang ?? 0, w = o.swing ?? 0, kf = o.fore ?? k;
  p.through = k > 0.02;
  p.y += (o.high ?? HIGH) * k;
  p.up += (o.up ?? 0) * k;
  p.roll -= (o.bank ?? 0) * k;
  limbs(p, 'FL', kf, mixed([-40, 74, -28, 0], [12 + w, 30 + w, 2 + w, 34], h), 4);
  limbs(p, 'FR', kf, mixed([-34, 80, -18, 8], [6 - w, 42 - w, 10 - w, 40], h), 4);
  limbs(p, 'HL', k, mixed([-46, -96, -80, -58], [34 - w, -44 - w, 16 - w, 34], h), 5);
  limbs(p, 'HR', k, mixed([-52, -90, -84, -64], [26 + w, -52 + w, 8 + w, 28], h), 5);
}
/** Is it one without wings, that swims through the air as an eel through water? */
export const wingless = (p: APose): boolean => !rigOf(p.skel);
/** Its whole long body in waves from the head back to the end of the tail, `at` in rounds: up and down (`much` degrees), and from side to side. */
export function swims(p: APose, at: number, much: number, side = 0): void {
  const { front, back, neck, tail, head } = p.skel.roles, root = p.skel.names[0], line = [...tail].reverse().concat([...back].reverse(), root, front, neck, [head]), n = line.length, c = line.indexOf(root);
  const T = (i: number): [number, number] => { const f = i / (n - 1), w = lerp(1.5, 0.35, smoothstep(0.3, 1, f)); return [much * w * wave(at + f * 1.35), side * w * wave(at * 1 + f * 1.1 + 0.2)]; };
  // (a bone turns what hangs on it: ahead of the root the front half, behind it the rest)
  const [cu, cl] = T(c);
  p.up += cu;
  p.left += cl;
  line.forEach((b, i) => { if (i === c) return; const [u, l] = T(i), [v, m] = T(i > c ? i - 1 : i + 1); p.turn(b, -(u - v), l - m); });
}

// ---- the clips in the air -----------------------------------------------------------------------------------------------------------------------
export const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** How this kind holds its neck in the air: `neckWay`'s two angles and where the head looks. */
export interface Airs { low: number; high: number; look?: number }
const AIRS: Airs = { low: 24, high: 14, look: -4 };
const airs = (a: ClipContext): Airs => ({ ...AIRS, low: 24 + 18 * ((a.body.neck ?? 1) < 0.75 ? 1 : 0) });
/** How long one beat of its wings is, seconds as `fn` counts them. */
export const BEAT = 0.95;

function takeOff(p: APose, t: number, a: ClipContext): void {
  carried(p, a);
  const A = airs(a), crouch = hold(t, 0, 0.34, 0.42, 0.56), leap = ramp(t, 0.46, 0.7), k = ramp(t, 0.54, 0.98), fore = ramp(t, 0.42, 0.66), climb = hold(t, 0.44, 0.75, 1.2, 1.9), v = t - 0.46, high = (HIGH * ramp(t, 0.38, 1.4)) / Math.max(0.01, k);
  p.y += -0.24 * crouch;
  p.z += -0.08 * crouch;
  p.up += -6 * crouch;
  p.spine({ arch: 14 * crouch - 10 * hold(t, 0.44, 0.6, 0.7, 1.1) });
  p.tail({ up: 10 * crouch + (wingless(p) ? 4 : 26) * climb, curl: (wingless(p) ? 6 : 34) * climb, dip: 5 * k, at: v / BEAT, turns: 0.5 });
  if (wingless(p)) {
    aloft(p, k, { up: 22 * climb, high, fore });
    swims(p, (t - 1.95) / 1.6, 13 * k * k, 5 * k * k);
  } else {
    // (the wings go up in the crouch and come down as the feet leave)
    aloft(p, k, { up: 26 * climb, hang: 0.35 * (1 - ramp(t, 0.8, 1.7)), high, fore });
    const { beat: b } = rigOf(p.skel)!, w = ramp(t, 0.06, 0.4);
    if (t < 0.46) wings(p, { ...between({}, { spread: 1, raise: 94 + b.up, sweep: -6 }, w), fold: 0.7 * (1 - w) });
    else wings(p, beat(b, v / ((1.95 - 0.46) / 2), 1.12));
  }
  // (from the ground up the legs push till the air has it)
  if (k < 1) p.leg('H', { tip: 16 * hold(t, 0.42, 0.52, 0.52, 0.62) });
  neckWay(p, ramp(t, 0.3, 0.9), A.low, A.high, { look: A.look });
  p.head({ up: 6 * crouch });
  p.ears({ back: 20 * k });
}
function fly(p: APose, u: number, a: ClipContext): void {
  carried(p, a);
  const A = airs(a);
  if (wingless(p)) {
    aloft(p, 1, { up: 1 });
    swims(p, u, 15, 6);
    p.y += 0.1 * wave(u + 0.1);
    p.ears({ back: 20 });
    return;
  }
  const { beat: b } = rigOf(p.skel)!, s = Math.sin(TAU * (u - 0.3));
  aloft(p, 1, { up: 3 * Math.sin(TAU * (u - 0.12)), swing: 4 * wave(u + 0.4) });
  p.y += 0.13 * s;
  p.spine({ arch: 6 * Math.sin(TAU * (u - 0.05)) });
  wings(p, beat(b, u));
  neckWay(p, 1, A.low - 5 * s, A.high + 5 * s, { look: (A.look ?? 0) + 2 * wave(u + 0.55) });
  p.tail({ dip: 5.5, at: u + 0.2, turns: 0.6, up: -4 });
  p.ears({ back: 20 + 6 * wave(u + 0.3) });
}
/** The six clips in the air, for whatever hangs on `beast` with or without wings. */
export const FLIGHT: Record<string, AnimalClip> = {
  TakeOff: clip('Take off', 'air', 1.95, false, (p, t, _u, a) => takeOff(p, t, a), { into: 'Fly', marks: { leave: 0.5 } }),
  Fly: clip('Fly', 'air', BEAT, true, (p, _t, u, a) => fly(p, u, a), { speed: 7 }),
  Hover: clip('Hover', 'air', BEAT, true, (p, _t, u, a) => {
    carried(p, a);
    if (wingless(p)) {
      aloft(p, 1, { up: 26, hang: 0.6, swing: 6 * wave(u) });
      swims(p, u, 9, 9);
      neckWay(p, 0.8, 62, 20, { look: -4, left: 8 * wave(u) });
      return;
    }
    const { beat: b } = rigOf(p.skel)!, s = Math.sin(TAU * (u - 0.3));
    aloft(p, 1, { up: 38 + 4 * Math.sin(TAU * (u - 0.1)), hang: 1, swing: 5 * wave(u + 0.3), high: HIGH + 0.45 });
    p.y += 0.12 * s;
    p.spine({ arch: 8 + 5 * Math.sin(TAU * (u - 0.05)) });
    wings(p, { ...beat(b, u, 0.95, 96), sweep: 18 * Math.sin(TAU * (u - 0.3)) + 6 });
    neckWay(p, 1, 74 - 3 * s, 18 + 4 * s, { look: -10 + 2 * wave(u + 0.5) });
    p.tail({ up: 12, dip: 5, at: u + 0.15, turns: 0.55, curl: 52 });
    p.ears({ back: 8 });
  }),
  Glide: clip('Glide', 'air', 5, true, (p, t, u, a) => {
    carried(p, a);
    const s = wave(u), A = airs(a);
    if (wingless(p)) {
      aloft(p, 1, { up: -2, bank: 7 * s });
      swims(p, u, 8, 9);
      return;
    }
    aloft(p, 1, { bank: 8 * s, up: -2 + 1.5 * wave(u * 2) });
    p.y += 0.05 * wave(u * 2 + 0.1);
    wings(p, { ...OPEN, raise: 100 + 4 * s + 1.5 * wave(u * 3), bend: 9 + 3 * wave(u * 3 + 0.1) }, 'L');
    wings(p, { ...OPEN, raise: 100 - 4 * s + 1.5 * wave(u * 3 + 0.2), bend: 9 + 3 * wave(u * 3 + 0.3) }, 'R');
    const look = keys(t, [[0, 0], [1.1, 0], [1.6, 20], [2.5, 17], [3.2, -18], [4, -16], [4.6, 0], [5, 0]]);
    neckWay(p, 1, A.low, A.high, { look: (A.look ?? 0) - 6 * hold(t, 1.1, 1.6, 4, 4.6), left: look * 0.7, turn: look * 0.5, tilt: -5 * s });
    p.tail({ left: 5 * s, wave: 4, at: u * 2, turns: 0.6 });
    p.ears({ back: 16 });
    p.blink(blinks(t, 1.35, 3, 4.5));
  }, { speed: 8 }),
  Dive: clip('Dive', 'air', 2.2, true, (p, t, u, a) => {
    carried(p, a);
    aloft(p, 1, { up: wingless(p) ? -34 : -46, high: HIGH + 0.5 });
    p.roll += 3 * wave(u * 2);
    if (wingless(p)) { swims(p, u * 2, 9, 5); return; }
    // the wings half shut, the ends trembling
    wings(p, { spread: 0.66, raise: 66 + 2 * wave(u * 4), sweep: -34, pitch: 6, fold: 0.5, bend: -10 + 3 * wave(t * 5.45) });
    neckWay(p, 1, -34, -46, { look: -44 + 2 * wave(u * 2), turn: 3 * wave(u) });
    p.tail({ up: 6, wave: 4, at: u * 3, turns: 0.8 });
    p.ears({ back: 34 });
    p.blink(0.3);
  }, { speed: 12 }),
  Land: clip('Land', 'air', 2, false, (p, t, _u, a) => {
    carried(p, a);
    // it stands up in the air against its own wings, the hind feet ahead; they take it, then the forefeet, and the wings are put away
    const down = 1 - ramp(t, 0.1, 0.98), k = 1 - ramp(t, 0.5, 0.8), brake = hold(t, 0.05, 0.5, 0.74, 1.12), hit = hold(t, 0.96, 1.12, 1.16, 1.52), shut = 1 - ramp(t, 1.05, 1.62), A = airs(a);
    aloft(p, k, { up: 4, hang: ramp(t, 0.1, 0.5) * (wingless(p) ? 0.2 : 0.8), high: 0, fore: 1 - ramp(t, 0.86, 1.12) });
    p.y += HIGH * down * down * (3 - 2 * down) - 0.17 * hit + 0.4 * brake;
    p.up += 32 * brake - 5 * hit;
    p.spine({ arch: 12 * hit });
    if (wingless(p)) { p.up -= 14 * brake; p.y += 0.06 * brake; swims(p, t / 1.6 + 0.1, 11 * k * k, 6 * k * k); return; }
    const { beat: b } = rigOf(p.skel)!, f = beat(b, t / 0.5, lerp(1, 0.75, ramp(t, 0.7, 1.05)), 98), r = 0.04 * Math.abs(ring(t - 1.6, 3, 0.4));
    wings(p, { ...between({}, { ...f, sweep: f.sweep! + 16 * brake }, shut), spread: shut + r, fold: lerp(0.6 * hold(shut, 0.05, 0.3, 0.7, 1), f.fold ?? 0, shut) });
    neckWay(p, 1 - ramp(t, 0.7, 1.5), lerp(A.low, 58, brake), lerp(A.high, 10, brake), { look: -14 * brake });
    p.tail({ up: 38 * brake + 10 * hit, curl: 54 * brake, dip: 5 * k, at: t / BEAT, turns: 0.5 });
    p.ears({ back: 16 * k });
    p.blink(blinks(t, 1.05));
  }, { into: 'Idle', marks: { touch: 0.8 } }),
};

// ---- the plan's clips with wings in them ---------------------------------------------------------------------------------------------------------
/** A clip with something laid over it. */
export const upon = (c: AnimalClip, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ ...c, ...more, fn: (p, t, u, a) => { c.fn(p, t, u, a); fn(p, t, u, a); } });
const Q = QUADRUPED;
/** Two-legged and up on them, `k` of the way, for whatever opens the wings it stands on. */
export function stood(p: APose, k: number): void {
  if (!rigOf(p.skel)?.plan.walks || k <= 0) return;
  p.up += 38 * k;
  p.y -= 0.05 * k;
  p.z -= 0.34 * k;
  p.tail({ up: -20 * k, curl: 30 * k });
}
/** What its legs do as it lies (`p.lie` of the way), after `lie`: one with short ones, whose shoulders are on the ground themselves, has them flat beside it, any other its elbows out. */
export function folded(p: APose, k = p.lie): void {
  if (k <= 0 || !p.legs.FL) return;
  const at = (b: string) => p.skel.at[p.skel.index[b]], low = wingless(p) && p.skel.has('LeftForearm') && at('LeftUpperArm').y < 0.38;
  if (low) { limbs(p, 'F', k, [-66, 88, 92, 95], 20); limbs(p, 'H', k, [74, -72, 66, 93], 26); p.spine({ arch: -24 * k }); }
  else p.shift('F', { splay: 38 * k, out: 0.06 * k });
}
/** Dead: down on its breast, over on one shoulder, a wing flung out, the neck along the ground. `k` of the way. */
export function fallen(p: APose, a: ClipContext, k: number, late = k): void {
  lie(p, smoothstep(0.2, 1, k));
  folded(p);
  p.sink -= 0.06 * k;
  p.roll += 13 * k;
  p.left += 5 * k;
  p.spine({ left: 9 * k });
  p.shift('HR', { ahead: -0.5 * k, out: 0.12 * k }).shift('FL', { out: 0.2 * k, ahead: 0.05 * k });
  neckWay(p, late, lerp(-6, -26, clamp(((a.body.neck ?? 1) - 0.6) / 0.4, 0, 1)), 1, { left: 34, look: -2, turn: 20, tilt: 24 });
  p.tail({ sweep: -40 * k, up: -6 * k });
  wings(p, { spread: 0.82 * k, raise: 74 * k, sweep: -14 * k, fold: 0.35 * k, bend: -30 * k }, 'L');
  wings(p, { spread: 0.34 * k, raise: 40 * k, sweep: -16 * k, bend: -20 * k }, 'R');
  p.jaw(10 * k);
  p.ears({ back: 14 * k });
}
/** Asleep, rolled up: the neck round by its left and laid along its own flank, the tail brought round to meet it, a wing over it. */
export function curled(p: APose, a: ClipContext, k: number, breath = 0): void {
  lie(p, k);
  folded(p);
  p.spine({ left: 26 * k });
  p.shift('F', { ahead: -0.12 * k });
  const long = (a.body.neck ?? 1) > 0.75;
  neckWay(p, k, -24, long ? -14 : -30, { left: long ? 158 : 96, look: -6, turn: long ? 18 : 24, tilt: -10, bow: 10 });
  p.tail({ sweep: 165 * k, up: -4 * k });
  wings(p, { spread: 0.16 * k, raise: (16 + 3 * breath) * k, fold: 0.6 * k }, 'L');
  p.ears({ back: 12 * k });
}
/** The plan's clips as a beast with wings does them. */
export const WINGED: Record<string, AnimalClip> = {
  Idle: upon(Q.Idle, (p, t, u) => {
    wings(p, { raise: 1.6 + 1.6 * wave(u * 2 - 0.1) + 7 * hold(t, 3.6, 3.85, 3.95, 4.3), spread: 0.05 * hold(t, 3.6, 3.85, 3.95, 4.5) });
    p.tail({ wave: 5, at: u, turns: 0.6 });
  }),
  Alert: upon(Q.Alert, (p, _t, u) => void wings(p, { raise: 7 + 1.5 * wave(u * 4), spread: 0.08 })),
  Walk: upon(Q.Walk, (p, _t, u) => { wings(p, { raise: 2 + 1.2 * wave(u * 2 + 0.1) }); p.tail({ wave: 5, at: u - 0.1, turns: 0.7 }); }),
  Trot: upon(Q.Trot, (p, _t, u) => void wings(p, { raise: 5 + 3 * wave(u * 2 + 0.1), spread: 0.05 })),
  // (a long tail is not to be cracked like a whip by the back: what that gives it is taken off it again)
  Canter: upon(Q.Canter, (p, _t, u) => { wings(p, { raise: 9 + 6 * wave(u + 0.15), spread: 0.1 + 0.04 * wave(u + 0.1) }); p.tail({ up: -9 - 13 * wave(u - 0.17), wave: 4, at: u }); neckWay(p, 0.35, 46, 14); }),
  Run: upon(Q.Run, (p, _t, u) => { p.tail({ up: -14 - 21 * wave(u - 0.17), wave: 5, at: u }); neckWay(p, 0.65, 36 + 4 * wave(u - 0.1), 6, { look: -4 }); if (!rigOf(p.skel)?.plan.walks) wings(p, { raise: 24 + 11 * wave(u + 0.12), spread: 0.24 + 0.07 * wave(u + 0.1), sweep: -8, fold: 0.5 }); }),
  Jump: upon(Q.Jump, (p, t) => {
    const k = hold(t, 0.28, 0.44, 0.74, 1.05);
    if (!rigOf(p.skel)?.plan.walks) wings(p, { spread: 0.9 * k, raise: (100 + 34 * Math.cos(TAU * (t - 0.42) / 0.62)) * k, fold: 0.2 * k, bend: 14 * k });
  }),
  Sit: upon(Q.Sit, (p, t, u) => { wings(p, { raise: 2 + 1.5 * wave(u * 2) + 5 * hold(t, 2.9, 3.1, 3.2, 3.6) }); p.tail({ sweep: 40, wave: 4, at: u }); }),
  SitDown: upon(Q.SitDown, (p, t) => { p.tail({ sweep: 40 * ramp(t, 0.2, 1.1) }); wings(p, { raise: 2 + 9 * hold(t, 0.3, 0.6, 0.7, 1.05) }); }),
  StandUp: upon(Q.StandUp, (p, t) => { p.tail({ sweep: 40 * (1 - ramp(t, 0, 0.8)) }); wings(p, { raise: 2 + 12 * hold(t, 0, 0.25, 0.4, 0.8) }); }),
  LieDown: upon(Q.LieDown, (p) => folded(p)),
  GetUp: upon(Q.GetUp, (p) => folded(p)),
  Lie: upon(Q.Lie, (p, _t, u) => { folded(p); wings(p, { raise: 2 + 1.6 * wave(u * 2) }); }),
  EatStart: upon(Q.EatStart, (p) => reach(p, p.muzzle?.k ?? 0)),
  Eat: upon(Q.Eat, (p) => reach(p, p.muzzle?.k ?? 0)),
  EatEnd: upon(Q.EatEnd, (p) => reach(p, p.muzzle?.k ?? 0)),
  Drink: upon(Q.Drink, (p) => reach(p, p.muzzle?.k ?? 0)),
  Sniff: upon(Q.Sniff, (p) => reach(p, p.muzzle?.k ?? 0)),
  FallAsleep: clip('Fall asleep', 'rest', 3.2, false, (p, t, _u, a) => {
    carried(p, a);
    lie(p, 1);
    p.tail({ sweep: 24 * (1 - ramp(t, 0.6, 2.6)) });
    curled(p, a, keys(t, [[0, 0], [0.9, 0.3], [1.2, 0.24], [2.9, 1]]));
    p.blink(keys(t, [[0, 0], [0.7, 0.7], [1.1, 0.3], [2.2, 1]]));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep, rolled up', 'rest', 6, true, (p, t, u, a) => {
    carried(p, a);
    curled(p, a, 1, wave(u - 0.1));
    p.breathe(u, 2.2);
    p.blink(1);
    p.jaw(1.5 + 1.5 * wave(u));
    p.ears({ back: 10 * hold(t, 3.4, 3.45, 3.5, 3.7) }, 'L');
  }),
  Happy: upon(Q.Happy, (p, _t, u) => { if (!rigOf(p.skel)?.plan.walks) wings(p, { spread: 0.3, raise: 38 + 16 * wave(u * 2 + 0.1), fold: 0.3, bend: 8 }); }),
  Scared: upon(Q.Scared, (p, t) => void wings(p, { raise: 9 + 1.5 * wave(t * 12.5), spread: 0.1, sweep: 12 })),
  ShakeOff: upon(Q.ShakeOff, (p, t) => { if (rigOf(p.skel)?.plan.walks) return; const k = hold(t, 0.2, 0.4, 0.9, 1.3), f = wave(t * 6); wings(p, { spread: 0.24 * k, raise: (30 + 12 * f) * k }, 'L'); wings(p, { spread: 0.24 * k, raise: (30 - 12 * f) * k }, 'R'); }),
  Stretch: upon(Q.Stretch, (p, t) => { if (!rigOf(p.skel)?.plan.walks) wings(p, between({}, { spread: 0.95, raise: 128, sweep: -24, bend: 12, pitch: -10 }, hold(t, 0.2, 1, 1.4, 2.3))); }),
  Threaten: upon(Q.Threaten, (p, t, u, a) => {
    stood(p, 1);
    neckWay(p, 1, 58 + 3 * wave(u * 2), -22 + 3 * wave(u * 2 + 0.2), { left: 10 * wave(u), look: -16 + 1.2 * wave(t * 10) });
    wings(p, { ...SHOWN, raise: 118 + 5 * wave(u * 2), spread: 0.86, fold: 0.12, bend: 6 + 4 * wave(u * 2 + 0.2) });
    void a;
  }),
  Hurt: upon(Q.Hurt, (p, t) => { if (rigOf(p.skel)?.plan.walks) return; const k = keys(t, [[0, 0], [0.1, 1], [0.3, 0.7], [0.75, 0]]); wings(p, { spread: 0.45 * k, raise: 58 * k }, 'L'); wings(p, { spread: 0.3 * k, raise: 34 * k }, 'R'); }),
  Die: clip('Fall and lie dead', 'fight', 2.4, false, (p, t, _u, a) => {
    carried(p, a);
    // the knees go, it props itself up once more on its wings, and comes down
    const b = hold(t, 0.05, 0.5, 0.75, 1.1), k = keys(t, [[0.55, 0], [1.35, 1.04], [1.55, 0.99], [1.75, 1]]);
    p.y -= 0.24 * b;
    p.up -= 7 * b;
    p.head({ up: 16 * hold(t, 0.1, 0.4, 0.6, 1) });
    fallen(p, a, Math.max(0, k), keys(t, [[0.7, 0], [1.75, 1.02], [2, 1]]));
    if (k <= 0 && !rigOf(p.skel)?.plan.walks) wings(p, { spread: 0.3 * b, raise: 44 * b });
    p.jaw(18 * hold(t, 0, 0.2, 0.5, 1));
    p.blink(ramp(t, 1.2, 1.9));
  }, { into: 'Dead', marks: { fall: 1.3 } }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => { carried(p, a); fallen(p, a, 1); p.blink(1); }),
};
void sit;

/** 1 for one with a short neck and a big head, 0 for a grown one. */
export const small = (a: ClipContext): number => smoothstep(0.75, 0.55, a.body.neck ?? 1);
/** What any of them has to show, on the ground and to a rider. */
export const SHOWS: Record<string, AnimalClip> = {
  SpreadWings: clip('Spread its wings', 'tricks', 4.6, false, (p, t, _u, a) => {
    carried(p, a);
    // up in height, open to the last finger, two slow beats of show, and folded away one after the other
    const k = hold(t, 0.1, 0.95, 3.3, 4.2), f = hold(t, 1.2, 1.5, 2.8, 3.2) * wave((t - 1.2) / 0.85), kr = hold(t, 0.2, 1.05, 3.55, 4.45);
    if (wingless(p)) { p.spine({ arch: 16 * k }); swims(p, t / 1.6, 5 * k, 7 * k); neckWay(p, k, 74, 42, { look: -6 }); p.jaw(14 * k); return; }
    stood(p, k);
    p.up += 5 * k;
    p.y += 0.02 * k - 0.05 * hold(t, 0, 0.3, 0.4, 0.8);
    p.spine({ arch: -8 * k });
    neckWay(p, k, 74, 42, { look: -8 + 3 * f, left: 8 * f });
    for (const [side, q] of [['L', k], ['R', kr]] as const) wings(p, { spread: q, raise: (124 - 22 * f) * q, bend: (12 + 14 * f) * q, pitch: -12 * q, sweep: 4 * f, fold: 0.4 * q * (1 - q) }, side);
    p.tail({ up: 8 * k, curl: 22 * k, wave: 6, at: t * 0.5 });
    p.jaw(9 * hold(t, 1, 1.3, 2.9, 3.2));
    p.blink(blinks(t, 0.8, 3.4));
  }),
  Rear: clip('Rear up', 'fight', 3, false, (p, t, _u, a) => {
    carried(p, a);
    const c = hold(t, 0, 0.32, 0.4, 0.62), k = hold(t, 0.36, 0.92, 2.05, 2.62), h = hold(t, 2.35, 2.64, 2.68, 3), b = wave((t - 0.95) / 0.62) * k;
    p.y += -0.13 * c + 0.12 * k - 0.1 * h;
    p.z += -0.05 * c - 0.42 * k;
    p.up += -6 * c + 54 * k - 4 * h;
    p.spine({ arch: 8 * c - 6 * k + 6 * h });
    p.hips(-16 * k);
    p.leg('H', { out: 0.05 * k, ahead: 0.05 * k });
    limbs(p, 'FL', smoothstep(0.02, 0.35, k), [34 + 12 * b, 74 + 24 * b, 10 + 26 * b, 40], 6);
    limbs(p, 'FR', smoothstep(0.02, 0.35, k), [34 - 12 * b, 74 - 24 * b, 10 - 26 * b, 40], 6);
    neckWay(p, k, 82, 24, { look: -10 + 2 * b, left: 6 * b });
    wings(p, { spread: k, raise: (118 + 16 * b) * k, bend: 12 * k, pitch: -14 * k, fold: 0.1 * k });
    p.tail({ up: -26 * k, curl: 44 * k });
    p.jaw(34 * hold(t, 0.8, 1.05, 1.8, 2.15));
    p.ears({ back: 26 * k });
  }),
  BowToRider: clip('Kneel for a rider', 'tricks', 5, false, (p, t, _u, a) => {
    carried(p, a);
    // the forehand let down, the neck laid low and round to see who comes up, a wing held out for a step
    const k = hold(t, 0.1, 1.2, 3.5, 4.6), n = small(a);
    p.up -= 15 * k;
    p.y -= 0.27 * k;
    p.z -= 0.03 * k;
    p.roll -= 3 * k;
    p.leg('F', { lay: 0.5 * k, ahead: 0.24 * k });
    neckWay(p, k, lerp(12, 34, n), lerp(-14, 4, n), { left: lerp(62, 34, n), look: -6, turn: 26, tilt: 8 * hold(t, 1.4, 1.8, 2.6, 3) });
    if (!rigOf(p.skel)?.plan.walks) wings(p, { spread: 0.5 * k, raise: 46 * k, sweep: -8 * k, pitch: 8 * k, fold: 0.35 * k, bend: -14 * k }, 'L');
    p.tail({ sweep: 26 * k, wave: 4, at: t * 0.4 });
    p.blink(blinks(t, 1.5, 2.9));
    p.ears({ back: -12 * k });
  }),
};

// ---- a wing of skin -----------------------------------------------------------------------------------------------------------------------------
/** What is drawn of a wing is told to the paint as a feather is (`barb` in birds.ts): its kind, and three numbers of a vertex. */
export function tagged(k: Kit, kind: string, from: number, at: (n: number) => [number, number, number]): void {
  const s = k.sink('coat');
  for (let n = from; n < s.count; n++) { const [i, v, u] = at(n - from); k.tags.push({ sink: 'coat', from: n, to: n + 1, on: `~${kind}~${i.toFixed(3)}~${v.toFixed(3)}~${u.toFixed(3)}`, at: null, tip: 1 }); }
  // (the hair of the coat's texture has no place on bare skin: all of it at one spot)
  for (let n = from; n < s.count; n++) (s.uv[n * 2] = 0.02), (s.uv[n * 2 + 1] = 0.02);
}
export interface WebOptions {
  /** Where it joins the body, from the shoulder back: places near the flank, on the left. */
  flank: V3[];
  /** Half as thick as a finger is at its root, and at its end. */
  bone: [number, number];
  /** How far the edge is cut in between two fingers (share of their length), how far the skin sinks in between them. */
  scallop?: number;
  sag?: number;
  /** Rents in the edge, 0 to 1, and which. */
  torn?: number;
  seed?: number;
  /** Claws: at the bend of the wing, and at the ends of the fingers. */
  thumb?: number;
  nails?: number;
  /** How far down the skin of the arm's panel a rib of its own shows. */
  veins?: number;
}
/**
 * Both wings of skin, as they lie folded: panels from ray to ray with the fingers as ridges between them, veins that
 * branch off the fingers, and rents. Painted as `web` (`i` which panel, from the body out; `v` from the arm to the edge,
 * `u` from -1 to 1 across the panel), `webIn` the same on its under side, `vein`, and `finger`.
 */
export function webbed(k: Kit, o: WebOptions): void {
  const rig = rigOf(k.skel);
  if (!rig) return;
  const sh = v3(k.j('LeftWingArm')), fine = clamp(k.detail, 0.3, 1.2), nc = Math.max(6, Math.round(14 * Math.sqrt(fine))), nr = Math.max(7, Math.round(17 * Math.sqrt(fine))), sag = o.sag ?? 0.02, cutIn = o.scallop ?? 0.16, torn = o.torn ?? 0, seed = o.seed ?? 1;
  k.sides((s, side) => {
    const S = (p: Vector3) => new Vector3(p.x * s, p.y, p.z), body = [sh, ...o.flank.map((q) => k.flesh.onto(q, true).p)].map(S), trunk = body.map((q) => k.trunkAt(q));
    // a ray as a line and the bones that move each place of it
    const rays = [{ at: curve(body), skin: (v: number): Skin => { const f = v * (body.length - 1), i = Math.min(body.length - 2, Math.floor(f)), t = f - i; return trunk[i].map((w, n) => lerp(w, trunk[i + 1][n], t)) as Skin; } },
      ...[...rig.rays].reverse().map((r) => { const L = r.line.map(S), len = r.line.slice(1).map((q, i) => q.distanceTo(r.line[i])), all = len.reduce((a, b) => a + b, 0); return { at: curve(L), skin: (v: number): Skin => { const w: Record<string, number> = {}; let left = 1, at = 0; r.bones.forEach((b, i) => { at += len[i] / all; const t = i < r.bones.length - 1 ? smoothstep(at - 0.09, at + 0.09, v) : 0; w[side + b] = left * (1 - t); left *= t; }); return k.skel.skin(w); } }; })];
    const N = rays.length - 1, X = new Vector3(s, 0, 0);
    // how far the skin goes at `t` across a panel
    const rents = (i: number): [number, number, number][] => Array.from({ length: Math.round(torn * (i ? 3.4 : 2)) }, (_, j) => { const h = (n: number) => hash(i * 17.3 + j * 5.1 + n + seed * 3.7 + (s > 0 ? 0 : 50)); return [Math.round(lerp(0.14, 0.86, h(1)) * nc) / nc, 1.2 / nc + 0.05 * h(2), (0.14 + 0.5 * h(3) * h(4)) * Math.min(1, torn + 0.3)]; });
    const tears = Array.from({ length: N }, (_, i) => rents(i)), end = (i: number, t: number): number => { let e = 1 - (i ? cutIn : cutIn * 1.3) * Math.pow(4 * t * (1 - t), 0.8); for (const [c, w, d] of tears[i]) e -= d * Math.max(0, 1 - Math.abs(t - c) / w); return Math.max(0.2, e); };
    const place = (i: number, t: number, v: number, lift: number): Vector3 => { const m = 4 * t * (1 - t), deep = sag * m * smoothstep(0, 0.45, v); return rays[i].at(v).lerp(rays[i + 1].at(v), t).addScaledVector(X, lift - deep); }, skins = (i: number, t: number, v: number): Skin => {
      const a = rays[i].skin(v), b = rays[i + 1].skin(v), near = i < 2 ? (1 - smoothstep(0.02, 0.34, v)) * (v < 0.004 ? 1 : Math.min(1, 7 * t * (1 - t))) : 0;
      // (along the arm it goes with the arm, however the two rays are turned)
      return a.map((w, n) => { const r = lerp(w, b[n], t); return near ? lerp(r, arm[i][n], near) : r; }) as Skin;
    }, arm = [k.on(side + 'WingArm'), k.on(side + 'WingFore')];
    const sink = k.sink('coat');
    // (folded, the panels at the arm lie turned over against how they are opened, and would show the wrong side in one of the two: they are drawn for both)
    const both = (i: number, draw: () => void) => { draw(); if (i > 1) return; const at = sink.idx.length, v = sink.nor.length; draw(); for (let n = v; n < sink.nor.length; n++) sink.nor[n] *= -1; for (let t = at; t < sink.idx.length; t += 3) [sink.idx[t + 1], sink.idx[t + 2]] = [sink.idx[t + 2], sink.idx[t + 1]]; };
    for (let i = 0; i < N; i++) for (const g of [1, -1]) both(i, () => {
      const P = new Float32Array((nr + 1) * (nc + 1) * 3), H = new Float32Array(P.length), w: Skin[] = [], from = sink.count;
      for (let r = 0; r <= nr; r++) for (let c = 0; c <= nc; c++) { const t = c / nc, v = end(i, t) * Math.pow(r / nr, 0.9), q = place(i, t, v, g * 0.0022), n = (r * (nc + 1) + c) * 3; P.set([q.x, q.y, q.z], n); H.set([s * g, 0, 0], n); w.push(skins(i, t, v)); }
      // (moth holes, where it is torn: never at an edge)
      const holes = torn > 0.45 ? Array.from({ length: Math.round(torn * 2) }, (_, j) => [3 + Math.floor(hash(i * 7 + j + seed * 3 + (s > 0 ? 0 : 9)) * (nr - 6)), 2 + Math.floor(hash(i * 11 + j * 3 + seed * 5) * (nc - 4))]) : [];
      addGrid(sink, nr + 1, nc + 1, P, (r, c) => w[r * (nc + 1) + c], { hint: H, cut: holes.length ? (r, c) => holes.some(([a, b]) => (r === a && (c === b || c === b + 1)) || (r === a + 1 && c === b)) : undefined });
      tagged(k, g > 0 ? 'web' : 'webIn', from, (n) => { const c = n % (nc + 1), r = Math.floor(n / (nc + 1)); return [(i + 0.5) / N, (end(i, c / nc) * Math.pow(r / nr, 0.9)), (c / nc) * 2 - 1]; });
    });
    // veins: ridges that leave a finger and run out to the edge, one of them forked
    const vein = (i: number, pts: [number, number][], wide: number) => {
      const c = curve(pts.map(([t, v]) => new Vector3(t, v, 0))), n = 9;
      for (const g of [1, -1]) {
        const P = new Float32Array((n + 1) * 9), H = new Float32Array(P.length), w: Skin[] = [];
        for (let r = 0; r <= n; r++) {
          const q = c(r / n), a = c(Math.max(0, r / n - 0.05)), b = c(Math.min(1, r / n + 0.05)), v = Math.min(q.y, end(i, clamp(q.x, 0, 1)) - 0.015), o0 = place(i, q.x, v, g * 0.003), d = place(i, b.x, b.y, 0).sub(place(i, a.x, a.y, 0)).normalize(), x = new Vector3().crossVectors(d, X).normalize(), h = wide * (1 - 0.72 * (r / n));
          [-1, 0, 1].forEach((e, j) => { const p = o0.clone().addScaledVector(x, e * h).addScaledVector(X, g * (e ? -0.0008 : h * 0.9)), m = (r * 3 + j) * 3; P.set([p.x, p.y, p.z], m); H.set([s * g, 0, 0], m); w.push(skins(i, clamp(q.x, 0, 1), v)); });
        }
        both(i, () => { const from = sink.count; addGrid(sink, n + 1, 3, P, (r, j) => w[r * 3 + j], { hint: H }); tagged(k, 'vein', from, () => [(i + 0.5) / N, 0.5, g]); });
      }
    };
    if ((o.veins ?? 1) > 0) for (let i = 0; i < N; i++) {
      const h = (n: number) => hash(i * 13.7 + n * 3.1 + seed), w = o.bone[0] * 0.3 * (o.veins ?? 1);
      vein(i, [[1, 0.16 + 0.05 * h(1)], [0.72, 0.42], [0.56 + 0.08 * h(2), 0.7], [0.5 + 0.1 * h(3), 0.95]], w);
      vein(i, [[0, 0.34 + 0.08 * h(4)], [0.14, 0.55], [0.22 + 0.06 * h(5), 0.96]], w * 0.8);
      vein(i, [[1, 0.52], [0.88, 0.7], [0.8 - 0.05 * h(6), 0.97]], w * 0.75);
      vein(i, [[0.66, 0.5], [0.42, 0.68], [0.36 + 0.05 * h(7), 0.93]], w * 0.6);
    }
    // the fingers: thick at the root and the knuckle, out to a point that stands over the edge
    rig.rays.forEach((r, j) => {
      const ry = rays[rays.length - 1 - j], len = r.line.slice(1).map((q, i) => q.distanceTo(r.line[i])), all = len.reduce((a, b) => a + b, 0), kn = len[0] / all, spur = r.bones.length < 2, n = spur ? 6 : 12, line = Array.from({ length: n + 1 }, (_, i) => ry.at((i / n) * 1.0).addScaledVector(X, 0.001)), from = sink.count, big = (spur ? 0.7 : 1) * lerp(1, 0.86, j / rig.rays.length);
      const rad = (f: number) => big * lerp(o.bone[0], o.bone[1], Math.pow(f, 0.8)) * (1 + (spur ? 0 : 0.45 * Math.exp(-(((f - kn) / 0.05) ** 2)) + 0.3 * Math.exp(-(((f - 0.0) / 0.05) ** 2))));
      sweep(sink, line, rad, (_p, f) => ry.skin(f), { cols: k.n(7), caps: true, up: X });
      tagged(k, 'finger', from, () => [j / rig.rays.length, 0.5, 0]);
      if ((o.nails ?? 0) > 0 && !spur) { const a = ry.at(1), d = a.clone().sub(ry.at(0.94)).normalize(), l = 0.034 * o.nails!; k.spike('claw', [a.clone().addScaledVector(d, -0.006), a.clone().addScaledVector(d, l * 0.5).add(new Vector3(0, 0, -l * 0.1)), a.clone().addScaledVector(d, l).add(new Vector3(0, -l * 0.18, 0))], o.bone[1] * 1.25, ry.skin(1), { steps: 4, cols: 6 }); }
    });
    // the claw at the bend of the wing, that it climbs with
    if ((o.thumb ?? 1) > 0) { const l = 0.075 * (o.thumb ?? 1), w = S(v3(k.j('LeftWingHand'))), r = o.bone[0] * 1.15, up = rig.plan.walks ? new Vector3(0.25 * s, 0.1, 1).normalize() : new Vector3(0.25 * s, 0.75, 0.6).normalize(), dn = rig.plan.walks ? new Vector3(0, -0.45, 0) : new Vector3(0, -0.3, 0.7); k.spike('claw', [w.clone().addScaledVector(up, r * 0.4), w.clone().addScaledVector(up, l * 0.6), w.clone().addScaledVector(up, l).addScaledVector(dn, l * 0.4)], r * 0.85, k.on(side + 'WingHand'), { steps: 6, cols: 8 }); }
  });
}

// ---- plates, leaves, spades ----------------------------------------------------------------------------------------------------------------------------
/** A flat piece with an edge, solid as a lens is: from `root` along `d` (as long as it is), `across` the way it is wide. `shape` says how wide it is (0 to 1) at each place along it, to one side and the other; `sway` how far the whole goes aside there. */
export function blade(sink: Sink, root: Vector3, d: Vector3, across: Vector3, o: { wide: number; thick: number; shape: (f: number) => number | [number, number]; sway?: (f: number) => number; bend?: Vector3; n?: number; skin: Skin | ((p: Vector3) => Skin) }): void {
  const n = o.n ?? 7, L = d.length(), x = across.clone().addScaledVector(d, -across.dot(d) / (L * L)).normalize(), z = new Vector3().crossVectors(d, x).normalize(), C = [[1, 0], [0.5, 0.8], [0, 1], [-0.5, 0.8], [-1, 0], [-0.5, -0.8], [0, -1], [0.5, -0.8]], P = new Float32Array((n + 1) * 24), H = new Float32Array(P.length), skins: Skin[] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n, w = o.shape(f), [a, b] = typeof w === 'number' ? [w, w] : w, mid = root.clone().addScaledVector(d, f).addScaledVector(x, o.sway?.(f) ?? 0);
    if (o.bend) mid.addScaledVector(o.bend, f * f);
    const t = o.thick * Math.sqrt(Math.max(0, 1 - Math.pow(f, 3))) + 0.0002, s = typeof o.skin === 'function' ? o.skin(mid) : o.skin;
    skins.push(s);
    C.forEach(([u, v], j) => { const p = mid.clone().addScaledVector(x, u * o.wide * (u > 0 ? a : b)).addScaledVector(z, v * t), m = (i * 8 + j) * 3; P.set([p.x, p.y, p.z], m); H.set([z.x * v + x.x * u * 0.3, z.y * v + x.y * u * 0.3, z.z * v + x.z * u * 0.3], m); });
  }
  addGrid(sink, n + 1, 8, P, (i) => skins[i], { closed: true, hint: H });
}

// ---- a wing of feathers ----------------------------------------------------------------------------------------------------------------------------
export interface PlumeOptions {
  /** How long the feathers are at the five rays, from the shoulder (the last ray) to the end of the hand (the first). */
  long: [number, number, number, number, number];
  wide: number;
  primaries?: number;
  secondaries?: number;
  tertials?: number;
  /** The ends of the hand's feathers: 0 round, 1 pointed; and from where on they are fingers. */
  tip?: number;
  notch?: number;
  /** Half as thick as the arm is. */
  thick?: number;
  camber?: number;
}
/**
 * Both feathered wings, folded: the long feathers between the five rays, rows of shorter ones over their roots and under
 * them, and small ones over the arm. Painted by `barb`: `primary`, `secondary`, `tertial`, `covert` (rows: `i` along
 * the wing, 0 the shoulder, 1 the end), `under`, `lesser`, and `arm`.
 */
export function feathered(k: Kit, o: PlumeOptions): void {
  const rig = rigOf(k.skel);
  if (!rig) return;
  const far = 1 / Math.sqrt(clamp(k.detail, 0.3, 1)), few = (n: number) => Math.max(3, Math.round(n / far)), W = o.wide * far, np = few(o.primaries ?? 10), ns = few(o.secondaries ?? 11), nt = few(o.tertials ?? 4), T = o.thick ?? 0.024, camber = o.camber ?? 0.07;
  // from the shoulder out: where each ray is rooted, where it lies, its bone
  const rays = [...rig.rays].reverse(), rest = [...rig.plan.rays].reverse().map((r) => r.rest[0]), five = (a: readonly number[], w: number): number => { const i = Math.min(3, Math.floor(w)); return lerp(a[i], a[i + 1], w - i); };
  k.sides((s, side) => {
    const J = rays.map((r) => r.line[0].clone().multiply(new Vector3(s, 1, 1))), at = (w: number): Vector3 => { const i = Math.min(3, Math.floor(w)); return J[i].clone().lerp(J[i + 1], w - i); };
    const skin = (w: number): Skin => { const i = Math.min(3, Math.floor(w)), t = w - i; return k.skel.skin({ [side + rays[i].bones[0]]: 1 - t, ...(t ? { [side + rays[i + 1].bones[0]]: t } : {}) }); };
    const put = (kind: string, w: number, len: number, wide: number, layer: number, lead: number, more: Partial<FeatherOptions> = {}, turn = 0): void => {
      const a = (five(rest, w) + turn) * DEG, d = new Vector3(0, -Math.cos(a), Math.sin(a)), r = at(w).add(new Vector3(layer * s, 0, 0)).addScaledVector(d, -lead);
      feather(k, kind, { line: [r, r.clone().addScaledVector(d, len)], out: [s, 0, 0], wide, droop: camber, i: w / 4, skin: skin(w), cup: 0.12, ...more });
    };
    const e = T * 0.07, all = np + ns + nt;
    for (let i = 0; i < np; i++) { const t = i / (np - 1), w = 2.03 + 1.97 * t; put('primary', w, five(o.long, w), W * lerp(1, 0.78, t), (np - 1 - i) * e - T * 0.6, T * 0.3, { tip: (o.tip ?? 0.25) * lerp(0.4, 1, t), notch: o.notch !== undefined && t > 0.35 ? lerp(o.notch + 0.2, o.notch, t) : undefined, slim: 0.55 }); }
    for (let i = 0; i < ns; i++) { const t = i / (ns - 1), w = lerp(1.98, 1.04, t); put('secondary', w, five(o.long, w), W, (np + i) * e - T * 0.6, T * 0.3, { tip: 0.05 }); }
    for (let i = 0; i < nt; i++) { const w = 1 - 0.85 * ((i + 0.6) / nt); put('tertial', w, five(o.long, w), W * 1.1, (np + ns + i) * e - T * 0.6, T * 0.2, { tip: 0.1 }); }
    const top = (w: number): number => (w < 2 ? (np + (2 - w) * ns) * e : ((4 - w) / 2) * np * e) - T * 0.6, mid = Math.min(o.long[2], o.long[3]);
    for (let r = 0; r < 3; r++) { const f = 0.54 * Math.pow(0.68, r), n = Math.round(all * lerp(0.62, 0.8, r / 2)); for (let i = 0; i < n; i++) { const w = lerp(3.88, 0.1, (i + (r % 2) * 0.5) / n); put('covert', w, Math.min(five(o.long, w), mid) * f, W * (0.95 - 0.12 * r), top(w) + T * (0.45 + 0.32 * r), T * (0.5 + 0.75 * r), { tip: 0.05, fine: 0, droop: camber * 0.6, i: w / 4 + r }); } }
    // the under side: a long row that covers the roots from below, and a short one up to the bone
    for (const [f, lay, n, lead] of [[0.72, -0.95, all, 0.3], [0.4, -1.2, Math.round(all * 0.8), 0.7]] as const) for (let i = 0; i < n; i++) { const w = lerp(3.85, 0.15, i / (n - 1)); put('under', w, Math.min(five(o.long, w), mid * 1.05) * f, W * 0.98, T * lay, T * lead, { tip: 0.05, fine: 0, droop: -camber * 0.4 }); }
    // the arm, a piece to a bone, round at its ends so that they turn on each other
    const S = k.sink('coat'), B = [at(0), at(1), at(2), at(4)], limb = (a: Vector3, b: Vector3, r0: number, r1: number, bone: string): void => {
      const from = S.count, d = b.clone().sub(a), l = d.length(), pts = Array.from({ length: 7 }, (_, i) => a.clone().addScaledVector(d, lerp(-r0 * 0.5, l + r1 * 0.5, i / 6) / l));
      sweep(S, pts, (f) => { const r = lerp(r0, r1, f) * Math.sqrt(Math.max(0.05, 1 - Math.pow(Math.abs(2 * f - 1), 6))); return [r * 0.62, r]; }, k.on(side + bone), { cols: k.n(9), caps: true, up: new Vector3(s, 0, 0) });
      k.tags.push({ sink: 'coat', from, to: S.count, on: '~arm~0~0.3~0.4', at: null, tip: 1 });
    };
    limb(B[0], B[1], T * 1.7, T * 1.25, 'WingArm');
    limb(B[1], B[2], T * 1.25, T * 1.15, 'WingFore');
    limb(B[2], B[3], T * 1.15, T * 0.7, 'WingHand');
    // the skin before the elbow, from the shoulder to the wrist, tiled with small feathers: the leading edge of the stretched wing
    const n = 6, m = 5, P = new Float32Array((n + 1) * (m + 1) * 3), H = new Float32Array(P.length), web = (f: number, t: number) => B[0].clone().lerp(B[1], f).lerp(B[2].clone().lerp(B[1], f), t), from = S.count;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const p = web((i / n) * 0.96, j / m), q = (i * (m + 1) + j) * 3; p.x += s * T * 0.3; P.set([p.x, p.y, p.z], q); H.set([s, 0, 0], q); }
    addGrid(S, n + 1, m + 1, P, (_i, j) => k.skel.skin({ [side + 'WingArm']: 1 - j / m, [side + 'WingFore']: j / m }), { hint: H });
    k.tags.push({ sink: 'coat', from, to: S.count, on: '~arm~0~0.3~0.4', at: null, tip: 1 });
    const small = mid * 0.3;
    for (const g of [1, -1]) for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) {
      const t = (j + 0.5 * (i % 2)) / 6.6, p = web(i / 6.2, Math.min(0.98, t)), a = lerp(rest[1], rest[0], 0.35) * DEG, d = new Vector3(0, -Math.cos(a), Math.sin(a));
      if (g < 0 && i % 2) continue;
      p.x += s * (g > 0 ? T * 0.75 + top(1.5) * 0.7 + (6 - i) * e * 1.4 : -T * 0.75);
      const b = t < 0.5 ? smoothstep(0, 0.5, t) * 0.5 : 0.5 + 0.5 * smoothstep(0.5, 1, t);
      feather(k, g > 0 ? 'lesser' : 'under', { line: [p, p.clone().addScaledVector(d, small)], out: [s, 0, 0], wide: W * 0.82, tip: 0.05, fine: 0, droop: camber * g, cup: 0.2, i: t * 0.5, skin: k.skel.skin({ [side + 'WingArm']: 1 - b, [side + 'WingFore']: b }) });
    }
  });
}

// ---- what is worn ----------------------------------------------------------------------------------------------------------------------------------
/** A closed cord: a rim, a hoop, a link. */
export const hoop = (k: Kit, channel: string, pts: Vector3[], r: number | [number, number], skin: Skin | ((p: Vector3) => Skin), cols = 6, up?: Vector3): void => sweep(k.sink(channel), pts, typeof r === 'number' ? r : () => r, skin, { closed: true, cols, up });
/** A round frame in the plane of a matrix from `facing`. */
export const round = (m: Matrix4, r: number, tall = 1, n = 14, z = 0): Vector3[] => Array.from({ length: n }, (_, i) => new Vector3(Math.cos((i / n) * TAU) * r, Math.sin((i / n) * TAU) * r * tall, z).applyMatrix4(m));
/** A point of a ring by how far round it is, 0 the top, 0.25 the animal's left side. */
export function ringAt(r: RingPoint[], f: number): RingPoint {
  const n = r.length, a = (((f % 1) + 1) % 1) * n, i = Math.floor(a) % n, j = (i + 1) % n, t = a - Math.floor(a);
  return { p: r[i].p.clone().lerp(r[j].p, t), n: r[i].n.clone().lerp(r[j].n, t).normalize() };
}
/** A stone in its setting, on a point of a strap or a plate. */
export function gem(k: Kit, at: RingPoint, r: number, skin: Skin, o: { set?: string; stone?: string; tall?: number } = {}): void {
  const t = o.tall ?? 1;
  ball(k.sink(o.stone ?? 'gem'), facing(at.p.clone().addScaledVector(at.n, r * 0.12), at.n, [r, r * t, r * 0.62]), skin, { rows: 6, cols: k.n(9) });
  hoop(k, o.set ?? 'gold', round(facing(at.p, at.n), r * 1.06, t), r * 0.26, skin);
}
export const stud = (k: Kit, channel: string, at: RingPoint, r: number, skin: Skin): void => ball(k.sink(channel), facing(at.p, at.n, [r, r, r * 0.6]), skin, { rows: 4, cols: 7 });
/** Where something is on the tail, `f` of its length from the root: its middle, the way it goes, and its own outline there, not the thighs'. */
export function tailAt(k: Kit, f: number, n = 20, off = 0): { p: Vector3; d: Vector3; skin: Skin; ring: RingPoint[]; r: number } {
  const c = curve(k.skel.roles.tail.map((b) => v3(k.j(b)))), p = c(f), d = c(Math.min(1, f + 0.03)).sub(c(Math.max(0, f - 0.03))).normalize(), ringed = k.ring(p, d, n, 0, true), far = ringed.map((e) => e.p.distanceTo(p)), most = 1.3 * Math.min(...far);
  return { p, d, skin: k.skinAt(p), r: Math.min(...far), ring: ringed.map((e, i) => { const q = e.p.clone().sub(p).normalize(); return { p: p.clone().addScaledVector(q, Math.min(far[i], most) + off), n: q }; }) };
}
/** A plate bent over the body: a piece of its outline, `arc` degrees to each side of the top, `wide` along it, its hind edge lifted over what comes next; a rim round it. Returns its middle row. */
export function lame(k: Kit, channel: string, centre: V3 | Vector3, normal: V3 | Vector3, o: { wide: number; thick: number; arc: number; off?: number; lift?: number; rim?: string; peak?: number; limbs?: boolean; skin?: (p: Vector3) => Skin }): RingPoint[] {
  const c = v3(centre), z = v3(normal).normalize(), n = k.n(22), off = o.off ?? 0.004, vs = [-1, -1, -0.6, 0.1, 0.75, 1, 1], hs = [0, 0.9, 1.15, 1.25, 1.1, 0.9, 0], skin = o.skin ?? (o.limbs ? k.skinAt : k.trunkAt), P = new Float32Array(vs.length * (n + 1) * 3), H = new Float32Array(P.length), skins: Skin[] = [];
  const rings = new Map([...new Set(vs)].map((v) => [v, k.ring(c.clone().addScaledVector(z, (v * o.wide) / 2), z, 36, 0, o.limbs)]));
  const at = (v: number, h: number, i: number): RingPoint => { const f = (i / n) * 2 - 1, q = ringAt(rings.get(v)!, (f * o.arc) / 360); return { p: q.p.addScaledVector(q.n, off + h * o.thick + (o.lift ?? 0) * 0.5 * (1 - v) + (o.peak ?? 0) * Math.exp(-((f / 0.12) ** 2))), n: q.n }; };
  vs.forEach((v, r) => { for (let i = 0; i <= n; i++) { const q = at(v, hs[r], i), m = r * (n + 1) + i; P.set([q.p.x, q.p.y, q.p.z], m * 3); H.set([q.n.x, q.n.y, q.n.z], m * 3); skins[m] = r ? skins[m - n - 1] : skin(q.p); } });
  addGrid(k.sink(channel), vs.length, n + 1, P, (r, i) => skins[r * (n + 1) + i], { hint: H });
  const edge = (v: number): RingPoint[] => Array.from({ length: n + 1 }, (_, i) => at(v, 1.1, i));
  if (o.rim) for (const v of [-1, 1]) sweep(k.sink(o.rim), edge(v).map((q) => q.p), o.thick * 0.8, (p) => skin(p), { cols: 6, caps: true });
  return edge(0.1);
}

/** What lies on the skin, a sheet with thick edges: at `a` and `b` (0 to 1) the ray from inside that finds the place (`ray`) and how high over the skin it is (`lift`). A `hem` round it, or nothing at an edge that is let in under something; its edges go down to `floor` over the skin, where it is as high as a seat. Returns its upper side. */
export function laid(k: Kit, channel: string, na: number, nb: number, ray: (a: number, b: number) => [Vector3, Vector3], lift: (a: number, b: number) => number, thick: number, o: { skin?: (p: Vector3) => Skin; hem?: string; hemWide?: number; trunk?: boolean; far?: number; floor?: number } = {}): RingPoint[][] {
  const R = na + 3, C = nb + 3, P = new Float32Array(R * C * 3), H = new Float32Array(P.length), skins: Skin[] = [], out: RingPoint[][] = [], under: Vector3[] = [], nor: Vector3[] = [], skin = o.skin ?? k.skinAt, n = new Vector3();
  for (let i = 0; i < R; i++) {
    const row: RingPoint[] = [];
    for (let j = 0; j < C; j++) {
      const a = clamp((i - 1) / na, 0, 1), b = clamp((j - 1) / nb, 0, 1), rim = i === 0 || j === 0 || i === R - 1 || j === C - 1, [c, d0] = ray(a, b), d = d0.clone().normalize(), q = k.flesh.hit(c, d, o.far ?? 0.8, o.trunk ?? false) ?? c.clone().addScaledVector(d, 0.03);
      k.flesh.normal(q.x, q.y, q.z, n);
      const e = n.clone().lerp(d, 0.45).normalize(), p = q.clone().addScaledVector(e, rim ? o.floor ?? Math.max(0.0005, lift(a, b) - thick) : lift(a, b)), m = i * C + j;
      P.set([p.x, p.y, p.z], m * 3);
      H.set([e.x, e.y, e.z], m * 3);
      skins.push(skin(q));
      if (!rim) { row.push({ p, n: e }); under.push(q); nor.push(e); }
    }
    if (row.length) out.push(row);
  }
  addGrid(k.sink(channel), R, C, P, (i, j) => skins[i * C + j], { hint: H });
  const gap = Math.max(out[0][0].p.distanceTo(out[0][1].p), out[0][0].p.distanceTo(out[1][0].p));
  k.press(under, Math.max(0.018, gap * 0.8), { nor });
  if (o.hem) { const e = [...out[0], ...out.slice(1).map((q) => q[nb]), ...out[na].slice(0, nb).reverse(), ...out.slice(1, na).reverse().map((q) => q[0])]; hoop(k, o.hem, e.map((q) => q.p.clone().addScaledVector(q.n, -thick * 0.35)), o.hemWide ?? thick * 0.75, skin); }
  return out;
}
/** Where a rider sits, before the wings: a point inside the shoulders, the way the back goes there, up from it, and how wide it is. `k.anchors.seat` of a species that has a better one. */
export function seat(k: Kit): { c: Vector3; ax: Vector3; up: Vector3; r: number; top: Vector3 } {
  const a = k.need('seat'), c = a.at.clone().addScaledVector(a.up, -a.r * 0.75);
  return { c, ax: a.ahead.clone(), up: a.up.clone(), r: a.r, top: a.at.clone() };
}
/** What holds a thing that lies on the breast: a strap from each of its upper corners (left, right) over the withers, a girth, and one on each side back to that. `c`: a point inside the breast. */
export function slung(k: Kit, strap: string, metal: string, c: Vector3, top: [RingPoint, RingPoint], skin: (p: Vector3) => Skin, low = -40): void {
  const c0 = v3(k.j('Chest')), n0 = v3(k.j('Neck1')), dir = (az: number, el: number) => new Vector3(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG)), g = k.strap(strap, k.need('girth').at, [0, 0, 1], { wide: 0.024, thick: 0.0055, off: 0.002 }), b = g[Math.round(g.length * 0.3)];
  buckle(k, metal, b, 0.022, new Vector3(0, 1, 0), k.trunkAt(b.p));
  for (const s of [1, -1]) {
    const q = top[s > 0 ? 0 : 1], over = (el: number, az: number) => { const w = dir(az * s, el); return k.flesh.hit([0, n0.y, lerp(c0.z, n0.z, 0.7)], w, 0.6, true)!.addScaledVector(w, 0.006); };
    const way = [q.p, over(18, 78), over(52, 84), over(88, 90)], line = curve(way);
    k.press(Array.from({ length: 12 }, (_, i) => line(i / 11)), 0.03, { band: true });
    k.cord(strap, way, [0.0032, 0.0105], skin, { up: new Vector3(s, 0.4, 0.4) });
    stud(k, metal, { p: q.p.clone().addScaledVector(q.n, 0.003), n: q.n }, 0.007, skin(q.p));
    const from = k.flesh.hit(c, dir(38 * s, low), 0.6, true)!, to = g[Math.round(g.length * (s > 0 ? 0.42 : 0.58))].p;
    const back = [0, 0.33, 0.66, 1].map((t) => { const m = from.clone().lerp(to, t), e = k.flesh.onto([m.x, m.y, m.z], true); return e.p.clone().addScaledVector(e.n, 0.006); });
    k.press(back, 0.03, { band: true });
    k.cord(strap, back, [0.003, 0.009], k.trunkAt, { up: new Vector3(s * 0.4, -1, 0) });
  }
}
