import { turned } from '../kit';
import { carried, graze, HUNTING, lean, lie, QUADRUPED } from '../clips/quadruped';
import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { addGrid, sweep } from '../../core/builder';
import { lathe, sheet } from '../../core/prims';
import type { Flesh } from '../flesh';
import type { Kit } from '../kit';
import { edge, noise, patches, Spot, spots, stripes } from '../paint';
import { stride } from '../gait';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import { quadruped, QuadJoints, shaped, Skel, V3 } from '../skel';
import { AnimalClip, ClipContext, ClipKind, registerSpecies, Traits, WearDef } from '../types';
import { backLine, buckle } from '../wear';

/** A shorthair's bones as it stands, 1 unit = half a metre: 23 cm at the withers. */
const JOINTS: QuadJoints = {
  body: [0.365, -0.02], loin: [0.374, -0.105], hips: [0.372, -0.225], chest: [0.346, 0.112],
  neck: [[0.388, 0.172], [0.422, 0.2], [0.455, 0.222]], head: [0.486, 0.238], jaw: [0.478, 0.29],
  tail: [[0.388, -0.302], [0.374, -0.362], [0.342, -0.413], [0.302, -0.455], [0.26, -0.495], [0.224, -0.54], [0.2, -0.592], [0.194, -0.65], [0.208, -0.706], [0.24, -0.754]],
  fore: { x: 0.06, foot: 0.05, blade: [0.402, 0.104], shoulder: [0.297, 0.168], elbow: [0.212, 0.098], wrist: [0.074, 0.118], ball: [0.022, 0.138] },
  hind: { x: 0.062, foot: 0.064, hip: [0.345, -0.24], knee: [0.222, -0.152], hock: [0.11, -0.302], ball: [0.022, -0.252] },
  eye: [0.0425, 0.53, 0.337], ear: [[0.05, 0.586, 0.28], [0.064, 0.63, 0.275], [0.08, 0.68, 0.275]],
};
const headOf = (t: Traits): number => 1.34 * t.body.head * (1 + 0.18 * t.toon);
const joints = (t: Traits): QuadJoints => shaped(JOINTS, { legs: t.body.legs, trunk: t.body.trunk, neck: t.body.neck, tail: t.body.tail, head: headOf(t), wide: 0.6 + 0.4 * t.body.bulk });

/** A supple back: one more joint in the ribs and one in the waist than an animal on four legs has. */
function supple(s: Skel): Skel {
  const out = new Skel(), more: Record<string, [string, number]> = { Chest: ['Ribs', 0.5], Hips: ['Waist', 0.5] };
  s.names.forEach((n, i) => {
    const up = s.parent[i] < 0 ? null : s.names[s.parent[i]], m = more[n];
    if (m) out.bone(m[0], up, s.at[s.parent[i]].clone().lerp(s.at[i], m[1]).toArray() as V3);
    out.bone(n, m ? m[0] : up, s.at[i].toArray() as V3);
  });
  out.legs = s.legs;
  out.roles = { ...s.roles, front: ['Ribs', 'Chest'], back: ['Loin', 'Waist', 'Hips'] };
  return out;
}

const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** The end of the tail, which is never quite still: `much` degrees, `at` in rounds. */
function tip(p: APose, at: number, much = 14): void {
  const t = p.skel.roles.tail, n = t.length;
  for (let i = Math.floor(n * 0.45); i < n; i++) p.turn(t[i], 0, much * 0.4 * wave(at - 0.05 * i));
}
/**
 * The tail laid as the world has it and not as the hips do, `k` of the way from how it is: `way` is, for each bone of
 * it, the way it goes over the ground (degrees from straight behind, over 0 round to its left) and how steeply up.
 */
function trail(p: APose, k: number, way: (f: number) => [number, number]): void {
  if (k <= 0) return;
  const { tail, back } = p.skel.roles, at = (i: number) => p.skel.at[p.skel.index[tail[i]]], rear = new Vector3(0, 0, -1).applyQuaternion(world(p, back[back.length - 1])), head = Math.atan2(-rear.x, -rear.z) / D;
  let rest = 0;
  tail.forEach((b, i) => {
    if (i < tail.length - 1) { const d = at(i + 1).clone().sub(at(i)); rest = Math.atan2(d.y, -d.z) / D; } else rest += 20;
    const [yaw, slope] = way(i / (tail.length - 1));
    aim(p, b, k, head - yaw, rest - slope);
  });
}
const D = Math.PI / 180, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
/** How a bone lies in the world, by what the pose has turned so far. */
function world(p: APose, bone: string): Quaternion {
  const q = new Quaternion();
  for (let i = p.skel.index[bone]; i >= 0; i = p.skel.parent[i]) { const t = p.turns.get(p.skel.names[i]); if (t) q.premultiply(t); }
  return q.premultiply(new Quaternion().setFromAxisAngle(Z, p.roll * D)).premultiply(new Quaternion().setFromAxisAngle(X, -p.up * D)).premultiply(new Quaternion().setFromAxisAngle(Y, p.left * D));
}
/** A bone turned to where the world wants it, `k` of the way, whatever the bones before it do: round to its left, up, and tilted (its left side up). */
function aim(p: APose, bone: string, k: number, left: number, up: number, tilt = 0): void {
  const i = p.skel.parent[p.skel.index[bone]], q = world(p, p.skel.names[i]).invert().multiply(new Quaternion().setFromAxisAngle(Y, left * D)).multiply(new Quaternion().setFromAxisAngle(X, -up * D)).multiply(new Quaternion().setFromAxisAngle(Z, tilt * D));
  p.turns.set(bone, (p.turns.get(bone) ?? new Quaternion()).clone().slerp(q, k));
}
/** Round the feet of a sitting cat, `end` the tip's own way: it is lifted and laid down again. */
const ROUND = [48, 92, 130, 156, 168, 178, 190, 214, 244];
const round = (p: APose, k: number, end = 0, lift = 0, drop = -18): void => trail(p, k, (f) => { const i = f * (ROUND.length - 1), a = Math.floor(i), b = Math.min(ROUND.length - 1, a + 1), late = Math.max(0, f - 0.55) / 0.45; return [ROUND[a] + (ROUND[b] - ROUND[a]) * (i - a) + end * late, (f < 0.2 ? drop : 0) + lift * late * late]; });
/** How this cat is built: the leg length poses go by, where its joints are as it stands, and how far they are along the back. A munchkin has the back of the others on half their legs. */
const BUILT = new WeakMap<Skel, { L: number; body: Vector3; hips: Vector3; chest: Vector3; toe: Vector3; paw: Vector3; rear: number; front: number; head: number }>();
function built(p: APose) {
  const { skel: s } = p, at = (b: string) => s.at[s.index[b]];
  let m = BUILT.get(s);
  if (!m) BUILT.set(s, (m = { L: s.legs.reduce((a, l) => a + at(l.bones[0]).y - at(l.toe).y, 0) / s.legs.length, body: at('Body'), hips: at('Hips'), chest: at('Chest'), toe: at('LeftToe'), paw: at('LeftPaw'), rear: at('Body').z - at('Hips').z, front: at('Chest').z - at('Body').z, head: at('LeftEye').x / 0.057 }));
  return m;
}
/** Sitting as a cat does: upright on folded haunches, the forepaws together before them and the tail round it all. As upright as its forelegs are long, or `up` degrees. */
function sit(p: APose, k: number, o: { tail?: number; end?: number; lift?: number; up?: number } = {}): void {
  const b = built(p), seat = Math.min(0.141, 0.5 * b.hips.y), s = o.up ? Math.sin(o.up * D) : Math.min(0.75, Math.max(0.2, (b.chest.y + 0.06 * b.L - seat) / (1.05 * b.rear + 0.76 * b.front))), up = Math.asin(s) / D, f = Math.min(1, up / 45), z = b.body.z - 0.2 * b.L;
  p.y += k * (seat + 1.05 * b.rear * s - b.body.y) / b.L;
  p.z -= 0.2 * k;
  p.up += up * k;
  p.spine({ arch: 34 * f * k });
  p.hips(10 * k);
  p.leg('H', { lay: k, ahead: k * Math.min(0.5, (z - 0.94 * b.rear * Math.cos(up * D) + 0.036 - b.toe.z) / b.L), out: 0.1 * k, splay: 12 * k });
  p.leg('F', { ahead: (k * (z + b.front * (1 - 0.15 * f) - 0.017 * f - b.paw.z)) / b.L, out: -0.04 * k });
  p.neck({ up: (4 - 20 * f) * k }).head({ up: (-4 - 20 * f) * k });
  round(p, (o.tail ?? 1) * k, o.end, o.lift);
}
/** Lying like bread: everything folded away under it. */
function loaf(p: APose, k: number): void {
  const d = ramp(k, 0, 1);
  p.lie = d;
  p.sink = 0.02 * d;
  p.up += 9 * d;
  p.spine({ arch: 14 * d });
  p.leg('H', { lay: d, ahead: 0.38 * d, out: 0.06 * d, splay: 16 * d });
  p.leg('F', { free: d, joints: [-30, 106, -158, -10] });
  round(p, d, 10, 0, -40);
}
/** Curled up on its side, nose to tail (to its left): `k` of the way. */
function curl(p: APose, k: number, breath = 0): void {
  const d = ramp(k, 0, 1);
  p.lie = Math.max(p.lie, d);
  p.sink = 0.03 * d - 0.2 * hold(k, 0.05, 0.4, 0.5, 0.95);
  p.roll += 42 * d;
  // (bent about the upright, whatever way up the body is)
  p.spine({ left: 112 * d, arch: 92 * d });
  // the neck goes on round, and the head is laid down on its hind paws
  const n = p.skel.roles.neck, f = new Vector3(0, 0, 1).applyQuaternion(world(p, 'Chest')), way = Math.atan2(f.x, f.z) / D;
  n.forEach((b, i) => aim(p, b, d, way + 18 + 22 * i, -58, 20));
  aim(p, 'Head', d, way + 84, -10 + 1.5 * breath, 22);
  for (const [id, js] of [['FL', [20, 40, -60, -10]], ['FR', [6, 50, -80, -10]], ['HL', [44, -50, 40, -10]], ['HR', [40, -56, 44, -10]]] as const) p.leg(id, { free: d, joints: [...js] });
  trail(p, d, (f) => [20 + 165 * f, f < 0.1 ? -10 : 0]);
}
/** How high the muzzle is held over a thing on the ground: a big head on short legs has its chin further under its nose than those are long. */
const above = (p: APose, over: number): number => over + 0.115 * ((built(p).head * 0.3) / built(p).L - 1);
/** 1 for a cat whose legs go with its back, less the shorter they are: what is a leap for one is a hop for the other. */
const rangy = (p: APose): number => { const b = built(p); return Math.min(1, (b.L / (b.rear + b.front)) * 1.13); };
/** Crouched over a bowl on all four, its tail on the ground: `k` of the way; the muzzle `over` leg lengths up. */
function dine(p: APose, a: ClipContext, k: number, over = 0.09): void {
  p.y -= 0.3 * k;
  p.z -= 0.05 * k;
  p.hips(14 * k);
  p.leg('H', { lay: 0.6 * k, ahead: 0.14 * k, splay: 10 * k });
  graze(p, a, k, above(p, over));
  trail(p, k, (f) => [22 + 70 * f, f < 0.5 ? -52 : 0]);
}
/** On its back with its paws in the air, `k` of the way over. */
function belly(p: APose, k: number, u: number): void {
  p.roll += 172 * k;
  p.lie = ramp(k, 0.1, 0.5);
  // (over its own legs, which are under it halfway)
  p.sink = 0.02 - 0.34 * hold(k, 0.02, 0.35, 0.6, 0.9);
  const f = ramp(k, 0.1, 0.8), s = wave(u);
  p.spine({ arch: 14 * k, left: 16 * k * s });
  for (const [id, js] of [['FL', [30 + 8 * s, 70, -75, -20]], ['FR', [16 - 8 * s, 84, -85, -20]], ['HL', [26 - 6 * s, -36, 30, -10]], ['HR', [40 + 6 * s, -52, 40, -10]]] as const) p.leg(id, { free: f, joints: [...js], splay: 14 * k });
  p.neck({ up: -22 * k, left: 14 * k * wave(u + 0.1) }).head({ up: -4 * k, left: 16 * k * wave(u + 0.12), tilt: 16 * k * s });
  trail(p, k, (f) => [f * 50 * wave(u + 0.2 - 0.2 * f), f > 0.7 ? 16 : 0]);
}
/** The hair of the tail on end. (Its own bones only get thicker from the root on, so it is held straight from there.) */
const bristle = (p: APose, k: number): void => void p.scales.set('Tail1', [1 + 0.85 * k, 1 + 0.85 * k, 1]);
/** One forepaw: from where it stands to a place before the face, `k` of the way. */
const reach = (p: APose, id: 'FL' | 'FR', k: number, o: { up: number; ahead: number; out?: number; flex?: number; curl?: number }): APose => p.leg(id, { flat: 1 - ramp(k, 0, 0.35), up: p.legs[id].up + o.up * k, ahead: p.legs[id].ahead + o.ahead * k, out: p.legs[id].out + (o.out ?? 0) * k, flex: (o.flex ?? 40) * k, curl: (o.curl ?? 30) * k });

const CLIPS: Record<string, AnimalClip> = {
  ...HUNTING,
  Idle: clip('Stand', 'stand', 6, true, (p, t, u, a) => {
    carried(p, a);
    const s = wave(u);
    lean(p, 0.8 * s);
    p.breathe(u * 2);
    p.neck({ up: 2 * wave(u + 0.2), left: 6 * wave(u + 0.05) }).head({ left: 8 * wave(u + 0.02), tilt: 3 * wave(u * 2) });
    p.ears({ turn: 22 * hold(t, 1.2, 1.35, 2.1, 2.3) }, 'L').ears({ turn: 16 * hold(t, 3.4, 3.5, 3.9, 4.1), back: 10 * hold(t, 3.4, 3.5, 3.9, 4.1) }, 'R');
    p.tail({ left: 9 * wave(u + 0.1), wave: 3.5, at: u * 2, turns: 0.8 });
    tip(p, u * 3, 16);
    p.blink(blinks(t, 0.9, 3.2, 5.1));
  }),
  Alert: clip('Prick up its ears', 'stand', 4, true, (p, t, u, a) => {
    carried(p, a);
    p.neck({ up: 16, left: 3 * wave(u) }).head({ up: -8, left: 5 * wave(u) });
    p.up += 3;
    p.ears({ back: -12, turn: -10 }).ears({ turn: 34 * hold(t, 1.6, 1.72, 2.3, 2.45) }, 'R');
    p.breathe(u * 4, 0.6);
    reach(p, 'FR', 1, { up: 0.16, ahead: 0.02, flex: 46, curl: 50 });
    p.x += 0.03;
    p.tail({ up: -6 });
    tip(p, u * 4, 20);
    p.blink(blinks(t, 2.9));
  }),
  Sneak: clip('Stalk', 'move', 'stalk', true, (p, _t, u, a) => {
    carried(p, a, 0);
    stride(p, a.gaits.stalk, u);
    p.neck({ up: -30 }).level(0.95);
    p.head({ up: 3 });
    p.ears({ back: -10, turn: -8 });
    p.tail({ up: -26, wave: 2, at: u });
    tip(p, u * 3, 24);
  }),
  Run: clip('Run', 'move', 'gallop', true, (p, _t, u, a) => {
    carried(p, a, 1);
    p.neck({ up: -10 });
    const g = a.gaits.gallop, soft = (0.35 + 0.65 * rangy(p)) / Math.max(1, a.manner.tempo ?? 1), less = (v: number | [number, number] = 0): [number, number] => (typeof v === 'number' ? [v * soft, v * soft] : [v[0] * soft, v[1] * soft]);
    stride(p, { ...g, flex: less(g.flex), lift: less(g.lift), arch: { much: 46 * soft, at: 0.93 } }, u);
    p.level(0.8);
    p.tail({ dip: 3.4, at: u, turns: 0.5 });
    p.ears({ back: 24 + 8 * wave(u + 0.3) });
  }),
  Trot: clip('Trot', 'move', 'trot', true, (p, _t, u, a) => {
    carried(p, a, 0.7);
    stride(p, a.gaits.trot, u);
    p.level(0.7);
    p.tail({ wave: 3, at: u, turns: 0.5, dip: 1.4 });
    p.ears({ back: 5 + 5 * wave(u * 2 + 0.2) });
  }),
  Canter: clip('Bound along', 'move', 'canter', true, (p, _t, u, a) => {
    carried(p, a, 0.8);
    stride(p, a.gaits.canter, u);
    p.level(0.75);
    p.tail({ dip: 2.6, at: u, turns: 0.5 });
    p.ears({ back: 10 + 8 * wave(u + 0.3) });
  }),
  Jump: { ...QUADRUPED.Jump, fn: (p, t, u, a) => { QUADRUPED.Jump.fn(p, t, u, a); p.up *= 0.45 + 0.55 * rangy(p); } },
  EatStart: clip('Crouch to its bowl', 'eat', 0.9, false, (p, t, _u, a) => (carried(p, a), dine(p, a, ramp(t, 0, 0.9))), { into: 'Eat' }),
  Eat: clip('Eat from a bowl', 'eat', 4, true, (p, t, u, a) => {
    carried(p, a);
    const up = hold(t, 2.5, 2.75, 3.3, 3.7);
    dine(p, a, 1, 0.09 + 0.3 * up);
    // small quick bites with its head on one side, and it looks up to chew
    p.jaw(8 + 8 * wave(t * 3));
    p.head({ up: 3 * wave(t * 3 + 0.2) + 26 * up, tilt: 12 * wave(u) * (1 - up), left: 14 * up });
    p.breathe(u * 2, 0.4);
    p.ears({ back: 8, turn: 20 * hold(t, 1, 1.15, 1.7, 1.9) }, 'L').ears({ back: 8 }, 'R');
    p.blink(Math.max(0.35 * (1 - up), blinks(t, 0.6, 3)));
  }),
  EatEnd: clip('Head up again', 'eat', 0.9, false, (p, t, _u, a) => (carried(p, a), dine(p, a, 1 - ramp(t, 0, 0.9)), p.turn('Tongue', 16 * hold(t, 0.2, 0.4, 0.5, 0.7)), p.jaw(9 * hold(t, 0.15, 0.35, 0.55, 0.75))), { into: 'Idle' }),
  Drink: clip('Lap', 'eat', 3, true, (p, t, u, a) => {
    carried(p, a);
    dine(p, a, 1, 0.12);
    p.jaw(9 + 3 * wave(t * 4));
    p.turn('Tongue', 14 + 20 * wave(t * 4));
    p.head({ up: 1.5 * wave(t * 4) });
    p.breathe(u * 2, 0.5);
    p.ears({ back: 6, turn: 18 * hold(t, 1.8, 1.95, 2.3, 2.5) });
    p.blink(Math.max(0.3, blinks(t, 1.4)));
  }),
  Sniff: clip('Sniff at something', 'eat', 3, true, (p, t, u, a) => {
    carried(p, a);
    p.y -= 0.12;
    p.z += 0.04;
    p.up -= 4;
    graze(p, a, 0.8, above(p, 0.15));
    p.neck({ left: 14 * wave(u) }).head({ left: 8 * wave(u + 0.06), up: 6 + 1.6 * wave(t * 4) });
    p.breathe(t * 2, 0.4);
    p.ears({ back: -8 });
    tip(p, u * 2, 18);
    p.blink(blinks(t, 1.8));
  }),
  SitDown: clip('Sit down', 'rest', 1.1, false, (p, t, _u, a) => (carried(p, a), sit(p, keys(t, [[0, 0], [0.75, 1.015], [1.1, 1]]), { tail: ramp(t, 0.35, 1.05) })), { into: 'Sit' }),
  Sit: clip('Sit, tail round its feet', 'rest', 6, true, (p, t, u, a) => {
    carried(p, a);
    sit(p, 1, { end: 22 * wave(u * 3), lift: 14 + 14 * wave(u * 3 + 0.2) });
    p.breathe(u * 2);
    p.neck({ left: 12 * wave(u) }).head({ left: 10 * wave(u + 0.03), tilt: 5 * wave(u + 0.3), up: 2 * wave(u * 2) });
    p.ears({ turn: 20 * hold(t, 2, 2.15, 2.8, 3) }, 'L').ears({ back: 9 * hold(t, 4.3, 4.4, 4.7, 4.9) }, 'R');
    // the slow blink of a cat that trusts you
    p.blink(Math.max(blinks(t, 0.8, 5.2), hold(t, 2.8, 3.4, 3.8, 4.5)));
  }),
  StandUp: clip('Stand up from sitting', 'rest', 0.9, false, (p, t, _u, a) => (carried(p, a), sit(p, keys(t, [[0, 1], [0.7, -0.03], [0.9, 0]]), { tail: 1 - ramp(t, 0, 0.5) })), { into: 'Idle' }),
  Loaf: clip('Loaf', 'rest', 7, true, (p, t, u, a) => {
    carried(p, a);
    loaf(p, 1);
    p.breathe(u * 2, 1.4);
    p.neck({ up: -10 + 3 * wave(u + 0.3), left: 8 * wave(u) }).head({ up: -2, tilt: 4 * wave(u + 0.2) });
    p.ears({ turn: 20 * hold(t, 2.4, 2.55, 3.3, 3.5) }, 'R');
    p.blink(0.55 + 0.45 * hold(t, 3.6, 4.4, 5.4, 6.4));
  }),
  FallAsleep: clip('Curl up', 'rest', 2.8, false, (p, t, _u, a) => {
    carried(p, a);
    const k = keys(t, [[0.1, 0], [2.3, 1.02], [2.8, 1]]);
    lie(p, 1 - 0.8 * ramp(t, 0.5, 1.7));
    p.lie = 1;
    curl(p, k);
    p.blink(ramp(t, 1.4, 2.4));
  }, { into: 'Sleep' }),
  Sleep: clip('Asleep, curled up', 'rest', 5, true, (p, t, u, a) => {
    carried(p, a);
    curl(p, 1, wave(u));
    p.breathe(u, 2.4);
    p.blink(1);
    p.ears({ back: 14 * hold(t, 3, 3.05, 3.1, 3.25) }, 'L').ears({ back: 8 });
  }),

  Call: clip('Meow', 'voice', 1.5, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.1, 0.36, 0.9, 1.3), m = keys(t, [[0.18, 0], [0.34, 15], [0.55, 33], [0.8, 20], [1.02, 0]]);
    p.neck({ up: 14 * k }).head({ up: 12 * k, tilt: 7 * k });
    p.up += 3 * k;
    p.jaw(m);
    p.turn('Chest', -4 * k);
    p.ears({ back: 7 * k, out: 5 * k });
    p.tail({ up: 26 * k, curl: 40 * k });
    p.blink(0.6 * hold(t, 0.3, 0.5, 0.7, 1));
  }, { marks: { call: 0.24 } }),
  Purr: clip('Purr', 'voice', 4, true, (p, t, u, a) => {
    carried(p, a);
    sit(p, 1, { end: 18 * wave(u * 2), lift: 10 + 10 * wave(u * 2 + 0.2) });
    p.breathe(u * 2, 1.4);
    p.y += 0.004 * wave(t * 9);
    p.neck({ up: 8 + 0.8 * wave(t * 9), left: 5 * wave(u) }).head({ up: 9 + 3 * wave(u), tilt: 9 * wave(u + 0.1) });
    p.ears({ back: 7, out: 6 });
    p.blink(1);
  }),
  Happy: clip('Greet, tail up', 'feel', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    // it treads on the spot, its tail a hook in the air, and lays its cheek along a leg that is not there
    const s = wave(u);
    p.tail({ up: 78 - (a.manner.tail ?? 0) + 4 * wave(u * 2), curl: 66 });
    tip(p, u * 4, 18);
    p.x += 0.05 * s;
    p.roll -= 5 * s;
    p.y += 0.012 * wave(u * 2);
    for (const [id, d] of [['FL', 0], ['FR', 0.5], ['HR', 0.1], ['HL', 0.6]] as const) { const l = Math.max(0, wave(u * 2 + d)); p.leg(id, { up: 0.12 * l, flex: 40 * l, curl: 30 * l, flat: 1 - 0.5 * l }); }
    p.spine({ left: 16 * s });
    p.neck({ up: 8, left: 20 * s, tilt: 10 * s }).head({ left: 10 * wave(u + 0.04), tilt: 24 * wave(u + 0.05), up: 6 });
    p.ears({ back: 6 + 4 * wave(u * 2) });
    p.blink(0.35 + 0.65 * hold(Math.abs(s), 0.4, 0.8, 1.1, 1.2));
    void t;
  }),
  Arch: clip('Hunch its back and hiss', 'fight', 2, true, (p, t, u, a) => {
    carried(p, a);
    const j = 1.2 * wave(t * 9);
    p.y += 0.29 + 0.015 * wave(u * 2);
    p.left += 16;
    p.spine({ arch: 150 + 4 * wave(u * 2), left: 14 });
    p.leg('F', { ahead: -0.3, tip: 22 }).leg('H', { ahead: 0.36, tip: 26 });
    p.neck({ up: 42, left: 22 }).head({ up: 30 + j, left: 16, tilt: 6 });
    p.jaw(30 + 3 * wave(t * 7));
    p.ears({ back: 52, out: 34 });
    trail(p, 1, (f) => [4 * wave(u * 2 - 0.1 * f), 82 + 10 * f]);
    bristle(p, 1);
    p.blink(0.12);
  }),
  Threaten: clip('Hiss', 'fight', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    p.y -= 0.24;
    p.z -= 0.1;
    p.up -= 3;
    p.hips(16);
    p.spine({ arch: 24, left: 10 });
    p.neck({ up: -24, left: 5 * wave(u) }).head({ up: 24 + 1.2 * wave(u * 22), tilt: 8, left: 4 * wave(u) });
    p.jaw(26 + 3 * wave(u * 19));
    p.ears({ back: 56, out: 40 });
    reach(p, 'FL', 1, { up: 0.42 + 0.03 * wave(u * 3), ahead: 0.24, out: 0.1, flex: 30, curl: -10 });
    p.tail({ up: -14 - (a.manner.tail ?? 0), left: 26 * wave(u * 2), wave: 14, at: u * 2 - 0.1 });
    p.breathe(u * 4);
    p.blink(0.15);
  }),
  Attack: clip('Box its ears', 'fight', 1.15, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0, 0.18, 0.85, 1.15), one = (d: number) => hold(t, 0.1 + d, 0.2 + d, 0.2 + d, 0.31 + d), hit = (d: number) => hold(t, 0.17 + d, 0.31 + d, 0.32 + d, 0.43 + d);
    const far = rangy(p), q = (0.35 + 0.65 * far) / Math.max(1, a.manner.tempo ?? 1) ** 2;
    p.up += 17 * far * k;
    p.z -= 0.06 * k;
    p.y -= 0.08 * k;
    p.hips(16 * k);
    p.x += -0.03 * k;
    p.leg('H', { splay: 10 * k });
    // left, right, left again
    const L = Math.max(one(0), one(0.44)), R = one(0.22), l = Math.max(hit(0), hit(0.44)), r = hit(0.22);
    reach(p, 'FL', Math.max(L, l), { up: q * (1.25 * L + 0.85 * l), ahead: q * (0.24 * L + 0.86 * l), out: 0.3 * L - 0.16 * l, flex: 40 * q * L, curl: -40 });
    reach(p, 'FR', Math.max(R, r), { up: q * (1.25 * R + 0.85 * r), ahead: q * (0.24 * R + 0.86 * r), out: 0.3 * R - 0.16 * r, flex: 40 * q * R, curl: -40 });
    p.spine({ twist: 9 * (r - l), left: 10 * (r - l) });
    p.neck({ up: 6 * k }).level(0.7);
    p.head({ tilt: 8 * (l - r) });
    p.ears({ back: 50 * k, out: 30 * k });
    p.jaw(18 * hold(t, 0.1, 0.25, 0.7, 0.9));
    p.tail({ up: -10 * k, left: 24 * wave(t * 2) * k });
    p.blink(0.3 * Math.max(l, r));
  }, { marks: { hit: 0.3, hit2: 0.52, hit3: 0.74 } }),
  Scared: clip('Cower', 'feel', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    p.y -= 0.42;
    p.z -= 0.08;
    p.spine({ arch: 20 });
    p.hips(16);
    p.leg('H', { lay: 0.6, ahead: 0.16 });
    p.neck({ up: -18 }).head({ up: 10 + 0.8 * wave(u * 22), left: 8 * wave(u) });
    p.x += 0.003 * wave(u * 22);
    p.ears({ back: 46, out: 44 });
    p.tail({ up: -20 - (a.manner.tail ?? 0), sweep: 120 });
    p.blink(blinks(t, 1.3));
    p.breathe(u * 4);
  }),

  Groom: clip('Wash its face', 'tricks', 5, true, (p, t, u, a) => {
    carried(p, a);
    sit(p, 1, { end: 16 * wave(u * 2), lift: 8 + 8 * wave(u * 2 + 0.2) });
    p.breathe(u * 2, 0.6);
    // it licks the paw three times, and wipes with it twice from behind the ear down
    const up = hold(t, 0.1, 0.6, 4.4, 4.9), lick = hold(t, 0.5, 0.7, 2, 2.2), w = hold(t, 2.1, 2.5, 4.1, 4.5), s = wave((t - 2.1) / 1 + 0.25) * w, tongue = Math.max(0, wave(t * 2)) * lick;
    p.x -= 0.04 * up;
    reach(p, 'FL', up, { up: 1.33 + 0.05 * tongue + (0.36 + 0.24 * s) * w, ahead: 1.0 - (0.28 + 0.2 * s) * w, out: 0.04 + 0.16 * w, flex: 30, curl: 40 + 30 * tongue });
    p.neck({ up: -14 * up, left: 10 * up }).head({ up: (-8 + 10 * tongue) * lick - (14 + 12 * s) * w, left: 6 * up + 8 * w, tilt: 6 * lick + (20 + 6 * s) * w });
    p.jaw(10 * lick + 4 * tongue);
    p.turn('Tongue', -26 * tongue + 6 * lick);
    p.ears({ back: 22 * w * (0.5 + 0.5 * s), out: 20 * w }, 'L').ears({ back: 5 * up }, 'R');
    p.blink(Math.max(0.6 * lick, w));
  }),
  Knead: clip('Knead', 'tricks', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    p.y -= 0.16;
    p.z -= 0.03;
    p.hips(14);
    p.leg('H', { lay: 0.3, ahead: 0.1 });
    const s = wave(u * 2);
    p.roll -= 3.5 * s;
    p.x += 0.025 * s;
    p.leg('FL', { ahead: 0.22, up: 0.16 * Math.max(0, -s), flex: 46 * Math.max(0, -s), curl: 40 * Math.max(0, -s), tip: 16 * Math.max(0, s) });
    p.leg('FR', { ahead: 0.22, up: 0.16 * Math.max(0, s), flex: 46 * Math.max(0, s), curl: 40 * Math.max(0, s), tip: 16 * Math.max(0, -s) });
    p.neck({ up: -12, left: 6 * wave(u * 2 + 0.1) }).head({ up: 4, tilt: 7 * wave(u * 2 + 0.15) });
    p.ears({ back: 10, out: 10 });
    p.blink(0.8 + 0.2 * wave(u));
    p.tail({ up: 20, curl: 30 });
    tip(p, u * 2, 16);
    void t;
  }),
  Pounce: clip('Pounce', 'tricks', 2.9, false, (p, t, _u, a) => {
    carried(p, a);
    // down flat, the hips dance from side to side, and off
    const far = rangy(p), high = 0.56 / Math.pow(Math.max(1, a.manner.tempo ?? 1), 2) * (0.75 + 0.25 * far), c = hold(t, 0, 0.45, 1.44, 1.7), wig = hold(t, 0.5, 0.75, 1.3, 1.48) * wave(t * 4.5), v = Math.min(1, Math.max(0, (t - 1.6) / 0.44)), rise = 4 * v * (1 - v), air = hold(t, 1.55, 1.68, 1.94, 2.02), land = hold(t, 1.98, 2.16, 2.32, 2.85);
    p.y += (-0.42 * c - 0.26 * land) * (0.7 + 0.3 * far) + high * rise;
    p.z += -0.12 * c + 0.1 * land + 0.1 * rise;
    p.up += -5 * c + far * keys(t, [[1.48, 0], [1.64, 27], [1.8, 2], [1.98, -26], [2.2, -9], [2.85, 0]]);
    p.spine({ arch: 12 * c - 20 * hold(t, 1.55, 1.7, 1.74, 1.86) + 34 * hold(t, 1.8, 2, 2.2, 2.8) });
    p.hips(-8 * c, 20 * wig, 12 * wig);
    p.x += 0.07 * wig;
    p.leg('F', { flat: 1 - air, up: 0.6 * rise + 0.32 * hold(t, 1.5, 1.72, 1.8, 1.98), ahead: (0.4 + 0.6 * far) * keys(t, [[0, 0], [0.45, 0.1], [1.5, 0.1], [1.72, 0.42], [1.98, 0.26], [2.3, 0.24], [2.85, 0]]), flex: 70 * hold(t, 1.52, 1.68, 1.74, 1.94), curl: -30 * air });
    p.leg('H', { flat: 1 - air, up: 0.6 * rise + 0.1 * hold(t, 1.75, 1.88, 1.92, 2.04), ahead: keys(t, [[0, 0], [1.5, 0], [1.68, -0.4], [1.86, -0.1], [2.04, 0.22], [2.4, 0.2], [2.85, 0]]), tip: 40 * hold(t, 1.5, 1.6, 1.6, 1.7), curl: 50 * air });
    p.shift('HL', { up: 0.05 * Math.max(0, wig) }).shift('HR', { up: 0.05 * Math.max(0, -wig) });
    p.neck({ up: -24 * c - 14 * land }).level(0.85);
    p.head({ up: -16 * land, left: 14 * land * wave(t * 1.6) });
    p.ears({ back: -12 * c + 26 * air });
    p.tail({ up: -30 * c + 26 * air, left: 26 * hold(t, 0.3, 0.5, 1.3, 1.5) * wave(t * 1.8) });
    p.jaw(8 * air);
    p.blink(blinks(t, 0.3));
  }, { marks: { leap: 1.6, land: 2.04 } }),
  ScratchPost: clip('Scratch a post', 'tricks', 1.8, true, (p, t, u, a) => {
    carried(p, a);
    // up on its hind legs against a post before it, one paw after the other hauled down
    const s = wave(u), l = 0.5 + 0.5 * s, r = 1 - l;
    const b = built(p), y = 0.62 * b.hips.y + 0.83 * b.rear, z = b.toe.z - 0.16 * b.L + 0.04 + 0.556 * b.rear, paw = (l: number) => (y + 0.81 * b.front - 0.06 + 0.13 * l * (b.L / 0.3)) / b.L, ahead = (z + 0.6 * b.front + 0.92 * b.L - b.paw.z) / b.L;
    p.up += 60;
    p.y += (y - b.body.y) / b.L;
    p.z += (z - b.body.z) / b.L;
    p.hips(-16);
    p.spine({ arch: -14, twist: 7 * s });
    p.roll += 3 * s;
    p.leg('H', { ahead: -0.16, out: 0.05 });
    p.leg('FL', { flat: 0, up: paw(l), ahead, out: 0.02, curl: -34 + 26 * r }).leg('FR', { flat: 0, up: paw(r), ahead, out: 0.02, curl: -34 + 26 * l });
    p.neck({ up: -10 }).head({ up: -42 + 4 * wave(u * 2), tilt: 8 * s });
    p.ears({ back: 22 + 8 * wave(u * 2) });
    p.tail({ up: 10, wave: 7, at: u, turns: 0.6 });
    p.blink(0.3 + 0.3 * wave(u * 2));
    void t;
  }),
  RollOver: clip('Roll over', 'tricks', 1.8, false, (p, t, _u, a) => {
    carried(p, a);
    const down = ramp(t, 0, 0.8);
    lie(p, down);
    belly(p, keys(t, [[0.45, 0], [1.35, 1.05], [1.8, 1]]), 0);
    p.lie = Math.max(p.lie, down);
    p.blink(0.5 * ramp(t, 0.8, 1.4));
  }, { into: 'BellyUp' }),
  BellyUp: clip('Belly up', 'tricks', 3.2, true, (p, t, u, a) => {
    carried(p, a);
    belly(p, 1, u);
    p.breathe(u * 2);
    p.blink(Math.max(0.35, hold(t, 1.8, 2.1, 2.5, 2.9)));
    p.ears({ out: 14 });
    tip(p, u * 2, 16);
  }),
  RollBack: clip('Back onto its feet', 'tricks', 1.5, false, (p, t, _u, a) => {
    carried(p, a);
    const k = keys(t, [[0.05, 1], [0.8, -0.04], [1, 0]]);
    lie(p, 1 - ramp(t, 0.8, 1.45));
    belly(p, Math.max(0, k), 0);
    p.lie = Math.max(p.lie, 1 - ramp(t, 0.8, 1.45));
  }, { into: 'Idle' }),
  Nudge: clip('Push it off the table', 'tricks', 4.4, true, (p, t, u, a) => {
    carried(p, a);
    sit(p, 1, { end: 30 * wave(u * 4), lift: 20 + 16 * wave(u * 4 + 0.2) });
    // tap, tap, a look at you, and over it goes; then it looks after it
    const up = hold(t, 0.2, 0.55, 2.9, 3.3), tap = hold(t, 0.6, 0.68, 0.72, 0.9) + hold(t, 1.05, 1.13, 1.17, 1.35), push = hold(t, 2.1, 2.7, 2.8, 3.2), you = hold(t, 1.4, 1.6, 1.95, 2.15), fall = hold(t, 2.7, 2.95, 3.5, 4.1);
    p.z += 0.05 * push;
    reach(p, 'FR', up, { up: 0.56 - 0.12 * tap - 0.06 * push, ahead: 0.5 + 0.1 * tap + 0.32 * push, out: 0.06, flex: 24 - 20 * push, curl: 10 - 30 * push });
    p.neck({ up: -14 * up + 8 * you - 12 * fall, left: 16 * you - 5 * up }).head({ up: -18 * up + 22 * you - 14 * fall, left: 34 * you, tilt: 9 * tap - 12 * fall });
    p.ears({ back: -8 * up, turn: 14 * you });
    p.breathe(u * 2, 0.7);
    p.blink(Math.max(blinks(t, 1.75, 4.1)));
  }, { marks: { push: 2.75 } }),
  Play: clip('Bat at a string', 'tricks', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    // up on its haunches, both paws after something that swings above it
    const s = wave(u * 2), at = 26 * wave(u);
    sit(p, 1, { tail: 0.3, up: 65 });
    p.z -= 0.1;
    p.spine({ left: at * 0.4 });
    for (const [id, g] of [['FL', 1], ['FR', -1]] as const) p.leg(id, { free: 1, joints: [52 + 34 * g * s, 46 - 26 * g * s, -20 + 16 * g * s, 24], splay: 8 + 8 * g * wave(u) });
    p.neck({ up: 10, left: at * 0.5 }).head({ up: 12 + 4 * wave(u * 2), left: at * 0.6, tilt: 9 * wave(u + 0.1) });
    p.look(at * 0.3, 10);
    p.ears({ back: -10 });
    p.jaw(5 + 4 * s);
    trail(p, 1, (f) => [20 + 130 * f + 44 * f * wave(u * 2 - 0.25 * f), f < 0.2 ? -14 : 20 * f * f]);
    p.blink(blinks(t, 1.7));
  }),
  TailChase: clip('Chase its tail', 'tricks', 1.3, true, (p, t, u, a) => {
    carried(p, a);
    const turn = 360 * u, D = Math.PI / 180, root = p.skel.at[0];
    p.left += turn;
    p.y -= 0.12 - 0.03 * wave(u * 4);
    p.spine({ left: 74 });
    p.neck({ left: 44, up: -14 }).head({ left: 26, tilt: 14 * wave(u * 2) });
    trail(p, 1, (f) => [30 + 76 * f + 8 * wave(u * 2 - f), 6]);
    p.jaw(12 + 10 * wave(u * 4));
    p.ears({ back: 12 });
    // each foot goes round with the body, one stride after the other
    for (const l of p.skel.legs) {
      const r = p.skel.at[p.skel.index[l.toe]], beat = { FL: 0, HR: 0.1, FR: 0.5, HL: 0.6 }[l.id]!, f = (u * 4 + beat) % 1, on = Math.floor(u * 4 + beat) - beat, lift = f < 0.45 ? 0 : (f - 0.45) / 0.55, g = 90 * (on + 0.5 + ramp(lift, 0, 1)) - 45, x = r.x - root.x + (l.kind === 'fore' ? 0.1 : 0.12) * a.L * 2, z = (r.z - root.z) * 0.8, c = Math.cos(g * D), s = Math.sin(g * D);
      const nx = root.x + x * c + z * s, nz = root.z - x * s + z * c;
      p.leg(l.id, { ahead: (nz - r.z) / a.L, out: ((nx - r.x) / a.L) * l.side, toe: (((g + (l.kind === 'fore' ? 37 : -37)) + 540) % 360 - 180) * l.side, up: 0.2 * Math.sin(Math.PI * lift), flex: 40 * Math.sin(Math.PI * lift), curl: 30 * Math.sin(Math.PI * lift) });
    }
    void t;
  }),
};

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
/** The face's measures, for what is worn on it. */
const face = (k: Kit) => { const hs = headOf(k.traits), h = k.local('Head', hs); return { hs, h, pz: 0.109 + 0.036 * k.b('muzzle'), eye: h(0.0425, 0.044, 0.099), er: 0.0245 * k.b('eyes') * hs }; };
/**
 * Cloth that is the skin itself, `off` out from it, wherever `where` is over 0: it bends with the body as the skin does
 * and nothing comes through. Cut clean along the line where `where` is 0; returns those edges, each a closed line.
 */
function shell(k: Kit, channel: string, off: (p: Vector3, n: Vector3) => number, where: (p: Vector3, part: string) => number): { p: Vector3; skin: Skin }[][] {
  const m = k.skinMesh!, nv = m.pos.length / 3, s = k.sink(channel), P = (i: number) => new Vector3(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]), N = (i: number) => new Vector3(m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]);
  const f = Float32Array.from({ length: nv }, (_, i) => { const v = where(P(i), k.flesh.forms[m.form[i]].part); return v === 0 ? 1e-7 : v; }), made = new Map<number, number>(), out: { p: Vector3; skin: Skin }[] = [], next = new Map<number, number>();
  const bones = (i: number, w: number, into: Skin) => { for (let e = 0; e < 4; e++) into[m.si[i * 4 + e]] += w * m.sw[i * 4 + e]; return into; };
  const put = (a: number, b: number): number => {
    const key = Math.min(a, b) * nv + Math.max(a, b);
    let i = made.get(key);
    if (i !== undefined) return i;
    const t = a === b ? 0 : f[a] / (f[a] - f[b]), p = P(a).lerp(P(b), t), n = N(a).lerp(N(b), t).normalize(), skin = bones(b, t, bones(a, 1 - t, k.on('Body').fill(0)));
    const q = p.clone().addScaledVector(n, off(p, n));
    i = s.vertex(q, n, (Math.abs(n.x) > 0.55 ? q.y : q.x) * 5, q.z * 5, skin);
    made.set(key, i);
    out[i] = { p: q, skin };
    return i;
  };
  for (let t = 0; t < m.idx.length; t += 3) {
    const v = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], poly: number[] = [], cut: number[] = [];
    for (let e = 0; e < 3; e++) {
      const a = v[e], b = v[(e + 1) % 3];
      if (f[a] > 0) poly.push(put(a, a));
      if (f[a] > 0 !== f[b] > 0) { const c = f[a] > 0 ? put(a, b) : put(b, a); poly.push(c); cut.push(f[a] > 0 ? c : -c - 1); }
    }
    for (let e = 1; e + 1 < poly.length; e++) s.idx.push(poly[0], poly[e], poly[e + 1]);
    // (the edge runs from where the outline leaves the cloth to where it comes back)
    if (cut.length === 2) { const from = cut.find((c) => c >= 0)!, to = -cut.find((c) => c < 0)! - 1; next.set(from, to); }
  }
  const lines: { p: Vector3; skin: Skin }[][] = [];
  while (next.size) {
    const line: number[] = [];
    let i = next.keys().next().value as number;
    while (next.has(i)) { line.push(i); const n = next.get(i)!; next.delete(i); i = n; }
    if (line.length > 8) lines.push(line.map((l) => out[l]));
  }
  return lines;
}
/** The coat of the cat that is being dressed, so that what is worn can lay the long hair under it. */
const COATS = new WeakMap<Kit, ReturnType<Kit['sink']>>();
/** No lock grows where `where` is over 0: it is under the cloth. */
function tuck(k: Kit, where: (p: Vector3, part: string) => number): void {
  const s = COATS.get(k);
  if (s) for (const t of k.tags) if (t.on === 'lock' && t.at && where(t.at, k.flesh.weigh(t.at.x, t.at.y, t.at.z).form?.part ?? '') > 0) for (let i = t.from; i < t.to; i++) (s.pos[i * 3] = t.at.x * 0.8), (s.pos[i * 3 + 1] = t.at.y - 0.02), (s.pos[i * 3 + 2] = t.at.z);
}
/** A hem along an edge of a `shell`: evened out, `r` thick. */
function hem(k: Kit, channel: string, line: { p: Vector3; skin: Skin }[], r: number | [number, number]): void {
  const n = line.length, w = Math.max(2, Math.round(n / 40)), pts = line.map((_, i) => { const m = new Vector3(); for (let d = -w; d <= w; d++) m.add(line[(i + d + n) % n].p); return m.multiplyScalar(1 / (2 * w + 1)); }), step = Math.max(1, Math.floor(n / 48)), pick = pts.map((_, i) => i).filter((i) => i % step === 0 && n - i >= step);
  sweep(k.sink(channel), pick.map((i) => pts[i]), typeof r === 'number' ? r : () => r, (_p, f) => line[pick[Math.round(f * pick.length) % pick.length]].skin, { closed: true, cols: 8 });
}
/** A bow of ribbon, standing out along `n`: two loops, two ends and a knot, `size` from its middle to a loop's end. */
function bow(k: Kit, channel: string, at: Vector3, n: Vector3, size: number, skin: Skin, ends = 0.7): void {
  const x = new Vector3(0, 1, 0).cross(n).normalize(), y = new Vector3().crossVectors(n, x).normalize();
  for (const s of [1, -1]) {
    const grid = (side: number) => sheet(k.sink(channel), 8, 8, (u, v, out) => {
      // a loop seen from the front is wide at its end and pinched at the knot, with two folds running out of it
      const a = u * 2 - 1, w = 0.2 + 0.42 * Math.pow(v, 0.7) - 0.1 * Math.pow(v, 6), deep = Math.sin(Math.PI * Math.min(1, v * 0.96 + 0.04)) * 0.17 * (1 - a * a * 0.7) + 0.035 * (v < 0.98 ? 1 : 0), fold = 0.035 * Math.cos(a * 7) * (1 - v * 0.6) * v * 2;
      out.copy(at).addScaledVector(x, s * size * (0.04 + v * (1 - 0.07 * a * a))).addScaledVector(y, a * w * size).addScaledVector(n, size * (0.1 + side * deep + fold));
    }, () => skin, n.clone().multiplyScalar(side));
    grid(1);
    grid(-1);
    if (ends) k.lock(at.clone().addScaledVector(n, size * 0.04), x.clone().multiplyScalar(s * 0.5).addScaledVector(y, -1).addScaledVector(n, 0.12), { len: size * ends, wide: size * 0.2, thick: 0.18, belly: 0.75, flat: x, skin, sink: channel });
  }
  k.bead(channel, at.clone().addScaledVector(n, size * 0.14), [size * 0.2, size * 0.23, size * 0.17], skin, { rows: 7, cols: 10, warp: (p) => { p.x *= 1 - 0.18 * Math.cos(p.y * 6); } });
}
/** The band that a collar, a bow tie and a cone hang on; returns its lowest place, in front. */
function band(k: Kit, channel: string, wide = 0.24, thick = 0.075): { p: Vector3; n: Vector3; ring: { p: Vector3; n: Vector3 }[]; r: number } {
  const a = k.need('neck'), ring = k.strap(channel, a.at, a.ahead, { wide: a.r * wide, thick: a.r * thick, off: 0.004 + 0.008 * k.b('fur'), skin: k.skinAt }), low = ring[Math.round(ring.length / 2)];
  return { p: low.p, n: low.n, ring, r: a.r };
}
/** A thing turned round the axis of the hat's place: a profile of [radius, height] in half widths of the head. */
const onHead = (k: Kit, o: { ahead?: number; up?: number; tilt?: number; roll?: number } = {}): Matrix4 => k.stand('hat', { ahead: o.ahead ?? 0, up: o.up ?? 0, tilt: o.tilt ?? 0 }).multiply(new Matrix4().makeRotationZ((o.roll ?? 0) * D));
/** A star of five points, flat on a surface. */
function star(k: Kit, channel: string, at: Vector3, n: Vector3, r: number, skin: Skin): void {
  const x = new Vector3(0, 1, 0).cross(n).normalize(), y = new Vector3().crossVectors(n, x), s = k.sink(channel), base = s.count;
  s.vertex(at.clone().addScaledVector(n, r * 0.22), n, 0, 0, skin);
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2, q = i % 2 ? r * 0.45 : r; s.vertex(at.clone().addScaledVector(y, Math.cos(a) * q).addScaledVector(x, -Math.sin(a) * q), n, Math.sin(a), Math.cos(a), skin); }
  for (let i = 0; i < 10; i++) s.idx.push(base, base + 1 + i, base + 1 + ((i + 1) % 10));
}

const WEAR: WearDef[] = [
  {
    id: 'cat-bell', label: 'Collar with a bell', about: 'A thin collar with a brass bell that warns the birds.', slot: 'neck',
    channels: { strap: { kind: 'leather', color: '#b23a36' }, stitch: { kind: 'cloth', color: '#f0dcae' }, metal: { kind: 'metal', color: '#e0b23c' }, slot: { kind: 'rubber', color: '#2a2018' } },
    build(k) {
      const b = band(k, 'strap', 0.26, 0.085), r = b.r, side = b.ring[Math.round(b.ring.length * 0.3)], skin = k.skinAt(b.p), ahead = k.need('neck').ahead;
      buckle(k, 'metal', side, r * 0.25, new Vector3().crossVectors(ahead, side.n));
      // a line of stitches on both edges
      for (const e of [-1, 1]) for (let i = 0; i < b.ring.length; i++) { const p = b.ring[i], q = b.ring[(i + 1) % b.ring.length], at = (f: number) => p.p.clone().lerp(q.p, f).addScaledVector(ahead, e * r * 0.085).addScaledVector(p.n, r * 0.004); k.cord('stitch', [at(0.2), at(0.5), at(0.8)], r * 0.011, k.skinAt(p.p), { cols: 4 }); }
      const c = b.p.clone().addScaledVector(b.n, r * 0.12).add(new Vector3(0, -r * 0.33, 0)), R = r * 0.27;
      k.cord('metal', Array.from({ length: 9 }, (_, i) => c.clone().add(new Vector3(0, R * 1.12, 0)).add(new Vector3(0, Math.cos(i * 0.7) * R * 0.34, Math.sin(i * 0.7) * R * 0.34))), R * 0.1, skin, { cols: 6 });
      k.bead('metal', c, R, skin, { rows: 10, cols: 16 });
      k.cord('metal', Array.from({ length: 17 }, (_, i) => c.clone().add(new Vector3(Math.cos((i / 16) * Math.PI * 2) * R * 1.02, 0, Math.sin((i / 16) * Math.PI * 2) * R * 1.02))), [R * 0.1, R * 0.07], skin, { cols: 6 });
      k.cord('slot', [-1, -0.5, 0, 0.5, 1].map((f) => c.clone().add(new Vector3(f * R * 0.62, -R * Math.sqrt(1 - f * f * 0.384) * 0.8, R * Math.sqrt(1 - f * f * 0.384) * 0.62))), R * 0.075, skin, { cols: 6 });
      for (const f of [-1, 1]) k.bead('slot', c.clone().add(new Vector3(f * R * 0.62, -R * 0.64, R * 0.5)), R * 0.14, skin, { rows: 5, cols: 8 });
    },
  },
  {
    id: 'cat-bowtie', label: 'Bow tie', about: 'For a cat with somewhere to be.', slot: 'neck',
    channels: { strap: { kind: 'cloth', color: '#23222a' }, bow: { kind: 'cloth', color: '#a8283a' } },
    build(k) { const b = band(k, 'strap', 0.2, 0.06), n = b.n.clone().add(new Vector3(0, 0.35, 0.5)).normalize(); bow(k, 'bow', b.p.clone().addScaledVector(b.n, b.r * 0.02), n, b.r * 0.72, k.skinAt(b.p), 0); },
  },
  {
    id: 'cat-cone', label: 'The cone', about: 'The vet said ten days. It has been told, and does not agree.', slot: 'neck', not: [],
    channels: { cone: { kind: 'glass', color: '#dce8ee', opacity: 0.38 }, rim: { kind: 'plastic', color: '#4d86a8' }, strap: { kind: 'cloth', color: '#4d86a8' } },
    build(k) {
      const a = k.need('neck'), { hs, h, pz } = face(k), skin = k.on('Head'), front = new Vector3(...h(0, 0.03, pz + 0.012)), from = a.at.clone().addScaledVector(a.ahead, a.r * 0.1), ax = front.clone().sub(from), len = ax.length();
      ax.normalize();
      const m = new Matrix4().lookAt(new Vector3(), ax.clone().negate(), new Vector3(0, 1, 0)).multiply(new Matrix4().makeRotationX(Math.PI / 2)).setPosition(from), e = k.b('ears') * (k.opt('ears') === 'folded' ? 0.3 : k.opt('ears') === 'tufted' ? 1.2 : 1), r0 = a.r * 1.12 + 0.006, R = Math.max(0.2 * hs, r0 + (Math.hypot(0.058 + 0.078 * e, 0.052 + 0.02 * e) * hs + 0.012 - r0) / 0.7), at = (f: number) => r0 + (R - r0) * (0.2 * f + 0.8 * Math.pow(f, 0.3));
      for (const g of [0, 0.003]) lathe(k.sink('cone'), [0, 0.05, 0.12, 0.22, 0.36, 0.55, 0.78, 1].map((f) => [at(f) + g, f * len] as [number, number]), m, skin, { cols: 28, flip: !g });
      const ring = (f: number, w: number, ch: string) => sweep(k.sink(ch), Array.from({ length: 32 }, (_, i) => new Vector3(Math.cos((i / 32) * Math.PI * 2) * at(f), f * len, Math.sin((i / 32) * Math.PI * 2) * at(f)).applyMatrix4(m)), w, skin, { closed: true, cols: 7 });
      ring(1, 0.0046 * hs, 'rim');
      ring(0, 0.0075 * hs, 'strap');
      // where its ends lie over each other: a seam and three press studs
      const seam = (f: number, d: number) => new Vector3(Math.sin(2.5 + d) * (at(f) + 0.004), f * len, Math.cos(2.5 + d) * (at(f) + 0.004)).applyMatrix4(m);
      k.cord('rim', [0, 0.33, 0.66, 1].map((f) => seam(f, 0)), 0.0028 * hs, skin, { cols: 5 });
      for (const f of [0.2, 0.5, 0.8]) k.bead('rim', seam(f, 0.1), 0.007 * hs, skin, { rows: 5, cols: 8 });
    },
  },
  {
    id: 'cat-wizard', label: 'Wizard\'s hat', about: 'A tall hat with a bent tip, for a familiar that has been promoted.', slot: 'head',
    channels: { felt: { kind: 'felt', color: '#3d3f86' }, band: { kind: 'leather', color: '#6a4326' }, metal: { kind: 'metal', color: '#d9b44a' }, star: { kind: 'plastic', color: '#f0cf5c' } },
    build(k) {
      const a = k.need('hat'), r = a.r * 0.6, m = onHead(k, { ahead: -a.r * 0.06, up: -r * 0.16, tilt: -9, roll: -5 }), s = k.on(a.bone), P = (x: number, y: number, z: number) => new Vector3(x * r, y * r, z * r).applyMatrix4(m);
      // the crown, folded where it has been sat on, its tip hanging to one side
      const line = [[0, 0, 0], [0, 0.7, -0.02], [0.02, 1.35, -0.1], [0.12, 1.95, -0.3], [0.3, 2.42, -0.6], [0.62, 2.62, -0.88], [0.98, 2.46, -1.06]].map(([x, y, z]) => P(x, y, z));
      const wide = [1, 0.86, 0.7, 0.55, 0.38, 0.22, 0.05], at = (f: number) => { const i = Math.min(5, Math.floor(f * 6)), t = f * 6 - i; return wide[i] + (wide[i + 1] - wide[i]) * t; };
      const c = Array.from({ length: 25 }, (_, i) => { const f = (i / 24) * 6, j = Math.min(5, Math.floor(f)), t = f - j, p0 = line[Math.max(0, j - 1)], p1 = line[j], p2 = line[j + 1], p3 = line[Math.min(6, j + 2)]; return new Vector3().addScaledVector(p0, -0.5 * t + t * t - 0.5 * t * t * t).addScaledVector(p1, 1 - 2.5 * t * t + 1.5 * t * t * t).addScaledVector(p2, 0.5 * t + 2 * t * t - 1.5 * t * t * t).addScaledVector(p3, -0.5 * t * t + 0.5 * t * t * t); });
      sweep(k.sink('felt'), c, (f) => r * at(f) * (1 - 0.07 * Math.exp(-(((f - 0.36) / 0.025) ** 2)) - 0.09 * Math.exp(-(((f - 0.58) / 0.025) ** 2))), s, { cols: 18, caps: true, up: new Vector3(0, 0, 1) });
      // the brim waves, and lets the ears through
      lathe(k.sink('felt'), turned([[0.92, 0.02], [1.3, 0.05], [1.75, 0.03], [2.12, -0.06], [2.16, -0.1], [2.1, -0.13], [1.72, -0.05], [1.3, -0.03], [0.92, -0.06]]), m.clone().scale(new Vector3(r, r, r)), s, { cols: 32, warp: (p, q) => { p.y += 0.13 * Math.sin(q * 3 + 0.7) * Math.max(0, Math.hypot(p.x, p.z) - 1) - 0.1 * Math.max(0, p.z - 0.8); } });
      lathe(k.sink('band'), [[1.0, 0.04], [1.035, 0.06], [1.0, 0.36], [0.95, 0.37]], m.clone().scale(new Vector3(r, r, r)), s, { cols: 24 });
      const b = [[-0.2, 0.02], [0.2, 0.02], [0.2, 0.4], [-0.2, 0.4]].map(([x, y]) => P(x, y, 1.07 - 0.12 * y));
      sweep(k.sink('metal'), b.flatMap((q, i) => [q, q.clone().lerp(b[(i + 1) % 4], 0.5)]), r * 0.045, s, { closed: true, cols: 6 });
      for (const [f, q, z] of [[0.17, 0.75, 0.2], [0.3, -0.5, 0.17], [0.22, 2.3, 0.2], [0.42, 0.9, 0.13], [0.2, -2, 0.19], [0.36, 2.9, 0.15]]) { const i = Math.round(f * 24), n = new Vector3(Math.sin(q), 0.22, Math.cos(q)).transformDirection(m); star(k, 'star', c[i].clone().addScaledVector(n, r * at(f) * 1.0), n, r * z, s); }
    },
  },
  {
    id: 'cat-crown', label: 'Little crown', about: 'What every cat believes it is wearing.', slot: 'head',
    channels: { gold: { kind: 'metal', color: '#e3b63f' }, lining: { kind: 'cloth', color: '#8c2438' }, jewel: { kind: 'plastic', color: '#c4304a' }, pearl: { kind: 'plastic', color: '#f3ecdc' } },
    build(k) {
      const a = k.need('hat'), r = a.r * 0.46, m = onHead(k, { ahead: -a.r * 0.02, up: -r * 0.12, tilt: -6, roll: 9 }), s = k.on(a.bone), n = 6, y = (q: number) => { const f = (((q * n) / (Math.PI * 2)) % 1 + 1) % 1; return 0.42 + 0.62 * Math.pow(Math.abs(f * 2 - 1), 1.3); };
      const wall = (g: number, sign: number) => sheet(k.sink('gold'), 5, 60, (u, v, out) => { const q = u * Math.PI * 2, R = r * (1 + 0.16 * v) + g; out.set(Math.sin(q) * R, r * v * y(q), Math.cos(q) * R).applyMatrix4(m); }, () => s, (p) => p.clone().sub(new Vector3().applyMatrix4(m)).multiplyScalar(sign), true);
      wall(0, 1);
      wall(-r * 0.07, -1);
      const ring = (h: number, w: number) => sweep(k.sink('gold'), Array.from({ length: 28 }, (_, i) => new Vector3(Math.sin((i / 28) * Math.PI * 2) * r * (1 + 0.1 * h), r * h, Math.cos((i / 28) * Math.PI * 2) * r * (1 + 0.1 * h)).applyMatrix4(m)), r * w, s, { closed: true, cols: 7 });
      ring(0.03, 0.085);
      ring(0.36, 0.05);
      k.bead('lining', new Vector3(0, r * 0.1, 0).applyMatrix4(m), [r * 0.93, r * 0.52, r * 0.93], s, { rows: 8, cols: 16 });
      for (let i = 0; i < n; i++) {
        const q = (i / n) * Math.PI * 2, on = (h: number, o: number, t = q) => new Vector3(Math.sin(t) * r * (1 + 0.16 * h + o), r * h, Math.cos(t) * r * (1 + 0.16 * h + o)).applyMatrix4(m);
        k.bead('pearl', on(1.08, 0), r * 0.115, s, { rows: 6, cols: 9 });
        k.bead('jewel', on(0.2, 0.03, q + Math.PI / n), [r * 0.1, r * 0.1, r * 0.1], s, { rows: 5, cols: 8 });
      }
    },
  },
  {
    id: 'cat-jumper', label: 'Knitted jumper', about: 'A roll-neck somebody\'s grandmother made, with short sleeves and a stripe.', slot: 'body',
    channels: { knit: { kind: 'knit', color: '#b5483a' }, stripe: { kind: 'knit', color: '#f0e2c4' }, rib: { kind: 'knit', color: '#7e2c28' } },
    build(k) {
      const a = k.need('neck'), g = k.need('girth'), [, ly, lz] = k.j('Waist'), [, ey, ez] = k.j('LeftForearm'), [, wy] = k.j('LeftHand'), off = 0.0085 + 0.013 * k.b('fur'), cuff = ey + (wy - ey) * 0.28, neck = a.at.clone().addScaledVector(a.ahead, -a.r * 0.12);
      const inside = (p: Vector3, part: string) => (/^(head|muzzle|tail|hindleg)$/.test(part) ? -0.02 : part === 'paw' ? -0.02 : Math.min(-p.clone().sub(neck).dot(a.ahead), p.z - (lz + 0.025 + 0.5 * (ly - p.y)), part === 'foreleg' || p.y < ey ? p.y - cuff : 1));
      // two light stripes let into it, their edges on the same cloth
      const zs = g.at.z - 0.012, stripe = (p: Vector3) => 0.011 - Math.min(Math.abs(p.z - zs), Math.abs(p.z - zs + 0.05)), leg = (p: Vector3) => p.z > ez - 0.045 && p.y < g.at.y - 0.02;
      const lines = shell(k, 'knit', () => off, inside);
      tuck(k, (p, part) => inside(p, part) + (part === 'neck' ? 0.04 : 0));
      shell(k, 'stripe', () => off + 0.0014, (p, part) => Math.min(inside(p, part), part === 'foreleg' || leg(p) ? -0.01 : stripe(p)));
      for (const l of lines) {
        const c = l.reduce((m, q) => m.add(q.p), new Vector3()).multiplyScalar(1 / l.length), up = c.distanceTo(neck) < a.r * 0.9, low = c.y < ey + 0.02;
        hem(k, 'rib', l, up ? a.r * 0.17 : low ? 0.0085 : 0.0095);
        if (up) hem(k, 'rib', l.map((q) => ({ p: q.p.clone().addScaledVector(a.ahead, a.r * 0.2), skin: q.skin })), a.r * 0.15);
      }
    },
  },
  {
    id: 'cat-socks', label: 'Knitted socks', about: 'Four of them. It walks as if the floor were wet.', slot: 'feet',
    channels: { knit: { kind: 'knit', color: '#e8dcc2' }, toe: { kind: 'knit', color: '#4f86a0' }, rib: { kind: 'knit', color: '#4f86a0' } },
    build(k) {
      const top = 0.022 + (k.j('LeftHand')[1] - 0.022) * 0.92, off = (_p: Vector3, n: Vector3) => (n.y < -0.5 ? 0.0022 : 0.006 + 0.005 * k.b('fur')), leg = (part: string) => /^(foreleg|hindleg|paw)$/.test(part);
      const toe = (p: Vector3) => p.z - (p.z > k.j('Body')[2] ? k.j('LeftPaw')[2] : k.j('LeftToe')[2]) - 0.018;
      const sock = (p: Vector3, part: string) => (leg(part) ? top - p.y : -0.02);
      tuck(k, sock);
      for (const l of shell(k, 'knit', off, sock)) hem(k, 'rib', l, [0.0095, 0.0075]);
      shell(k, 'toe', (p, n) => off(p, n) + 0.0012, (p, part) => (leg(part) ? Math.min(top - p.y, toe(p)) : -0.02));
    },
  },
  {
    id: 'cat-cape', label: 'Hero\'s cape', about: 'A cape with a high collar and a clasp, for deeds done at four in the morning.', slot: 'back',
    channels: { cloth: { kind: 'cloth', color: '#b02e3a' }, hem: { kind: 'cloth', color: '#e0b140' }, clasp: { kind: 'metal', color: '#e6bc4a' } },
    build(k) {
      const a = k.need('neck'), g = k.need('girth'), t = g.r * 0.062, off = 0.007 + 0.016 * k.b('fur'), [, hy, hz] = k.j('Hips'), [, ky] = k.j('LeftShin'), [, cy] = k.j('Chest'), c = a.at.clone().addScaledVector(a.ahead, -a.r * 0.35);
      // from the collar over the back and the haunches, wider the further back; it stands off and falls in folds towards its edge
      const end = hz - 0.088, rim = (z: number) => { const f = Math.min(1, Math.max(0, (z - end) / (c.z - end))); return ky + (hy - ky) * 0.12 + (cy + 0.042 - ky - (hy - ky) * 0.12) * Math.pow(f, 0.75) + 0.007 * Math.cos(z * 78); };
      const cape = (p: Vector3, part: string) => (/^(head|muzzle|tail|paw)$/.test(part) ? -0.02 : Math.min(-p.clone().sub(c).dot(a.ahead) + 0.004, p.z - end, p.y - rim(p.z)));
      const fall = (p: Vector3) => { const f = Math.min(1, Math.max(0, 1 - (p.y - rim(p.z)) / 0.085)); return off + f * f * (0.016 + 0.007 * Math.cos(p.z * 78 + 2.6)); };
      tuck(k, cape);
      for (const l of shell(k, 'cloth', fall, cape)) hem(k, 'hem', l, [t * 1.15, t * 0.9]);
      // the collar, open under the chin and standing up at the back of the neck
      const ring = k.strap('cloth', c, a.ahead, { wide: a.r * 0.3, thick: t, off, skin: k.skinAt }), n = ring.length;
      const flap = (g2: number, sign: number) => sheet(k.sink('cloth'), 4, 24, (u, v, out) => {
        const q = ((u - 0.5) * 0.72 * n + n) % n, i = Math.floor(q), e = q - i, p = ring[i % n], w = ring[(i + 1) % n], m = p.n.clone().lerp(w.n, e).normalize();
        out.copy(p.p).lerp(w.p, e).addScaledVector(a.ahead, a.r * (0.1 + 0.52 * v * Math.pow(Math.sin(Math.PI * (0.06 + 0.88 * u)), 0.4))).addScaledVector(m, a.r * 0.32 * v * v + g2 - t * 0.3);
      }, (p) => k.skinAt(p.clone()), (p) => p.clone().sub(a.at).multiplyScalar(sign));
      flap(t * 0.7, 1);
      flap(0, -1);
      const low = ring[Math.round(n / 2)], s = k.skinAt(low.p);
      k.bead('clasp', low.p.clone().addScaledVector(low.n, t * 0.4), [a.r * 0.26, a.r * 0.26, a.r * 0.1], s, { turn: [-15, 0, 0], cols: 16 });
      star(k, 'hem', low.p.clone().addScaledVector(low.n, t * 0.4 + a.r * 0.095), low.n.clone().add(new Vector3(0, 0.1, 0)).normalize(), a.r * 0.18, s);
    },
  },
  {
    id: 'cat-backpack', label: 'Little rucksack', about: 'A canvas rucksack with a rolled blanket: it is leaving, and will be back for supper.', slot: 'back',
    channels: { canvas: { kind: 'cloth', color: '#7a8450' }, flap: { kind: 'cloth', color: '#5f6a3c' }, strap: { kind: 'leather', color: '#7b4a2a' }, metal: { kind: 'metal', color: '#cdb368' }, roll: { kind: 'stripe', color: '#c8623c' } },
    build(k) {
      const a = k.need('saddle'), g = k.need('girth'), r = a.r * 1.12, up = 0.004 + 0.012 * k.b('fur'), t = g.r * 0.05, s = k.on('Body');
      const boxy = (p: Vector3) => { const m = Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) || 1, d = p.length(); p.multiplyScalar((d / m) * 0.52 + 0.48); };
      const at = (x: number, y: number, z: number) => a.at.clone().addScaledVector(a.up, up + y * r).addScaledVector(a.ahead, z * r).add(new Vector3(x * r, 0, 0));
      k.bead('canvas', at(0, 0.42, 0.1), [r * 0.62, r * 0.46, r * 0.78], s, { rows: 12, cols: 20, warp: boxy });
      // the flap over its back end, two pockets, and the blanket rolled up on top
      k.bead('flap', at(0, 0.62, 0.02), [r * 0.66, r * 0.3, r * 0.74], s, { rows: 10, cols: 20, warp: (p) => { boxy(p); if (p.y < 0) p.y *= 0.4; } });
      k.sides((x) => { k.bead('canvas', at(x * 0.64, 0.32, 0.02), [r * 0.17, r * 0.28, r * 0.42], s, { rows: 8, cols: 14, warp: boxy }); k.bead('flap', at(x * 0.68, 0.5, 0.02), [r * 0.17, r * 0.12, r * 0.45], s, { rows: 7, cols: 14, warp: boxy }); k.bead('metal', at(x * 0.86, 0.44, 0.02), r * 0.05, s, { rows: 5, cols: 8 }); });
      k.cord('roll', [at(-0.8, 1.08, 0.1), at(0, 1.1, 0.1), at(0.8, 1.08, 0.1)], r * 0.2, s, { cols: 14 });
      k.sides((x) => { sweep(k.sink('strap'), Array.from({ length: 16 }, (_, i) => { const q = (i / 16) * Math.PI * 2; return at(x * 0.42, 1.09 + Math.cos(q) * 0.225, 0.1 + Math.sin(q) * 0.225); }), () => [r * 0.025, r * 0.06], s, { closed: true, cols: 6 }); k.cord('strap', [at(x * 0.42, 0.9, 0.3), at(x * 0.42, 0.88, 0.62), at(x * 0.42, 0.55, 0.88), at(x * 0.42, 0.3, 0.9)], [r * 0.025, r * 0.06], s); k.bead('metal', at(x * 0.42, 0.5, 0.9), [r * 0.09, r * 0.1, r * 0.03], s, { rows: 5, cols: 8 }); });
      // straps: round the chest behind the forelegs, and before the shoulders
      const s1 = k.strap('strap', g.at, [0, 0, 1], { wide: g.r * 0.2, thick: t, off: up * 0.8 }), n = k.need('neck'), s2 = k.strap('strap', n.at.clone().addScaledVector(n.ahead, -n.r * 0.75), n.ahead.clone().add(new Vector3(0, 0, 0.5)), { wide: g.r * 0.17, thick: t, off: up * 0.8, skin: k.skinAt }), b = s1[Math.round(s1.length * 0.3)];
      buckle(k, 'metal', b, g.r * 0.24, new Vector3(0, 1, 0), k.trunkAt(b.p));
      k.sides((x) => { const f = s2[Math.round(s2.length * (x > 0 ? 0.08 : 0.92))], line = [0, 0.33, 0.66, 1].map((e) => { const p = k.flesh.onto(f.p.clone().lerp(at(x * 0.36, 0.1, 0.5), e)); return p.p.addScaledVector(p.n, up * 0.8 + t * 0.6); }); k.cord('strap', line, [t * 0.55, g.r * 0.09], k.trunkAt); });
    },
  },
  {
    id: 'cat-glasses', label: 'Round spectacles', about: 'Wire spectacles for reading the paper by lying on it.', slot: 'face',
    channels: { wire: { kind: 'metal', color: '#a87d3a' }, glass: { kind: 'glass', color: '#cfe6ee', opacity: 0.2 } },
    build(k) {
      const { hs, h, pz, eye, er } = face(k), s = k.on('Head'), R = Math.max(er * 1.32, 0.031 * hs), n = new Vector3(0.24, 0.02, 1).normalize(), c = new Vector3(eye[0] * 1.02, eye[1] - 0.002 * hs, eye[2] + er * 1.02 + 0.006 * hs), w = 0.0026 * hs;
      k.sides((x) => {
        const m = n.clone().setX(n.x * x), o = c.clone().setX(c.x * x), a = new Vector3(0, 1, 0).cross(m).normalize(), b = new Vector3().crossVectors(m, a), at = (q: number, r = R) => o.clone().addScaledVector(a, Math.cos(q) * r).addScaledVector(b, Math.sin(q) * r);
        sweep(k.sink('wire'), Array.from({ length: 28 }, (_, i) => at((i / 28) * Math.PI * 2)), w, s, { closed: true, cols: 7 });
        sheet(k.sink('glass'), 3, 24, (u, v, out) => { out.copy(at(u * Math.PI * 2, R * 0.97 * v)).addScaledVector(m, 0.004 * hs * (1 - v * v)); }, () => s, m, true);
        // round the cheek and up to the root of the ear
        const out = at(x > 0 ? 0.25 : Math.PI - 0.25), skin = (u: number, v: number, z: number) => { const q = k.flesh.onto(h(u * x, v, z)); return q.p.addScaledVector(q.n, w * 1.6); };
        k.cord('wire', [out, out.clone().lerp(skin(0.085, 0.052, 0.06), 0.5).add(new Vector3(x * 0.007 * hs, 0, 0)), skin(0.088, 0.054, 0.052), skin(0.086, 0.062, 0.01), skin(0.075, 0.05, -0.02)], w * 0.8, s, { cols: 6 });
      });
      const top = (x: number) => c.clone().setX((c.x - R * 0.93) * x).add(new Vector3(0, R * 0.3, 0.004 * hs)), on = k.flesh.hit(h(0, 0.045, 0.05), [0, 0, 1])!;
      k.cord('wire', [top(1), new Vector3(0, Math.max(top(1).y, on.y) + 0.006 * hs, Math.max(top(1).z, on.z + w * 1.5) + 0.003 * hs), top(-1)], w, s, { cols: 7 });
      void pz;
    },
  },
  {
    id: 'cat-fish', label: 'Stolen fish', about: 'A whole fish across its mouth. Nobody saw anything.', slot: 'face',
    channels: { fish: { kind: 'plastic', color: '#8fb0bd' }, belly: { kind: 'plastic', color: '#e6e3d2' }, fin: { kind: 'cloth', color: '#5b7f92' }, eye: { kind: 'eye', color: '#f4f0e0' }, pupil: { kind: 'eye', color: '#17120f' } },
    build(k) {
      const { hs, h, pz } = face(k), s = k.on('Head'), P = (x: number, y = 0, z = 0) => new Vector3(...h(x, -0.013 + y - 2.1 * x * x, pz + 0.021 + z - 1.3 * x * x)), L = 0.105, line = Array.from({ length: 19 }, (_, i) => P(L * (1 - (2 * i) / 18)));
      // a fat body from its head (to the cat's left) to the root of its tail
      const w = (f: number) => 0.0215 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.09 + f * 0.85)), 0.75) + 0.0035;
      sweep(k.sink('fish'), line, (f) => [w(f) * hs, w(f) * 0.62 * hs], s, { cols: 14, caps: true, up: new Vector3(0, 1, 0) });
      sweep(k.sink('belly'), line.map((p, i) => p.clone().add(new Vector3(0, -w(i / 18) * 0.3 * hs, 0.0008 * hs))), (f) => [w(f) * 0.74 * hs, w(f) * 0.56 * hs], s, { cols: 12, caps: true, up: new Vector3(0, 1, 0) });
      const fin = (at: Vector3, d: [number, number, number], len: number, wide: number, thick = 0.16) => k.lock(at, d, { len: len * hs, wide: wide * hs, thick, belly: 0.6, flat: [0, 0, 1].some(Boolean) ? new Vector3(...d).cross(new Vector3(0, 0, 1)) : undefined, skin: s, sink: 'fin' });
      fin(P(-L * 0.93), [-1, 0.62, 0], 0.044, 0.0125);
      fin(P(-L * 0.93), [-1, -0.75, 0], 0.044, 0.0125);
      for (const [x, l] of [[0.035, 0.024], [0.022, 0.028], [0.008, 0.025], [-0.006, 0.02]]) fin(P(x, 0.017), [-0.75, 1, 0], l, 0.0065);
      fin(P(-0.02, -0.016), [-0.8, -1, 0], 0.02, 0.006);
      fin(P(0.05, -0.004, 0.0125), [-1, -0.35, 0.3], 0.026, 0.008);
      // the gill, the eye with nothing behind it, the mouth
      const gill = [0.014, 0.007, 0, -0.008, -0.014].map((y, i) => P(0.066 - [0, 0.005, 0.007, 0.005, 0][i], y, 0.0125 - Math.abs(y) * 0.42));
      k.cord('fin', gill, 0.0014 * hs, s, { cols: 5 });
      k.bead('eye', P(0.082, 0.004, 0.0095), [0.0058 * hs, 0.0058 * hs, 0.0032 * hs], s, { rows: 6, cols: 10 });
      k.bead('pupil', P(0.082, 0.004, 0.0122), [0.0027 * hs, 0.0027 * hs, 0.0014 * hs], s, { rows: 5, cols: 8 });
      k.cord('fin', [P(0.109, 0.0, 0.0035), P(0.103, -0.006, 0.0075), P(0.096, -0.008, 0.009)], 0.0012 * hs, s, { cols: 5 });
    },
  },
  {
    id: 'cat-ribbon', label: 'Ribbon on the tail', about: 'Tied there by a child who has since been forgiven.', slot: 'tail',
    channels: { ribbon: { kind: 'cloth', color: '#d77a9b' } },
    build(k) {
      const t = k.skel.roles.tail, i = Math.min(t.length - 2, 5), a = new Vector3(...k.j(t[i])), d = new Vector3(...k.j(t[i + 1])).sub(a).normalize(), c = a.clone().addScaledVector(d, 0.02), side = k.flesh.hit(c, [1, 0, 0], 0.3), r = (side ? side.x : 0.02) + 0.02 * k.b('fur'), skin = k.on(t[i]);
      // (round its own bone: the tail's fur is thicker than its skin)
      const up = new Vector3(1, 0, 0).cross(d).normalize();
      if (up.y < 0) up.negate();
      // (it sits a little to the left, or it is a line from the side)
      const top = up.clone().add(new Vector3(0.7, 0, 0)).normalize();
      for (const e of [-1, 0, 1]) sweep(k.sink('ribbon'), Array.from({ length: 18 }, (_, j) => { const q = (j / 18) * Math.PI * 2; return c.clone().addScaledVector(d, e * r * 0.28).addScaledVector(up, Math.cos(q) * r * 1.05).add(new Vector3(Math.sin(q) * r * 1.05, 0, 0)); }), r * 0.17, skin, { closed: true, cols: 6 });
      bow(k, 'ribbon', c.clone().addScaledVector(top, r * 1.1), top, Math.max(0.068, r * 2.2), skin, 0.8);
    },
  },
];

registerSpecies({
  id: 'cat',
  label: 'Cat',
  about: 'The one who owns the house, from a naked sphynx to a Maine Coon with a ruff.',
  group: 'pets',
  plan: 'quadruped',
  scale: 0.5,
  sliders: {
    legs: { label: 'Legs', min: 0.45, max: 1.25 },
    trunk: { label: 'Length', min: 0.75, max: 1.3 },
    bulk: { label: 'Bulk', min: 0.75, max: 1.6 },
    neck: { label: 'Neck', min: 0.6, max: 1.5 },
    head: { label: 'Head', min: 0.75, max: 1.5 },
    muzzle: { label: 'Muzzle', min: 0.1, max: 1.8 },
    eyes: { label: 'Eyes', min: 0.75, max: 1.3 },
    ears: { label: 'Ears', min: 0.6, max: 1.7 },
    tail: { label: 'Tail', min: 0.2, max: 1.25 },
    fur: { label: 'Fur', min: 0, max: 1.6, def: 0.3 },
  },
  options: { ears: { label: 'Ears', values: ['pricked', 'tufted', 'folded'] }, pupils: { label: 'Pupils', values: ['oval', 'slit', 'wide'] }, white: { label: 'White', values: ['none', 'socks', 'bib'] }, coat: { label: 'Coat', values: ['furred', 'naked'] } },
  patterns: ['tabby', 'marble', 'spotted', 'solid', 'tuxedo', 'calico', 'points'],
  colors: { coat: '#a08a6c', dark: '#3b3029', light: '#efe6d4', patch: '#d98a3d', eyes: '#b9c24a', nose: '#c9786c', earIn: '#dba898', pads: '#c98a84', mouth: '#9c4048', lips: '#4a2a2a' },
  breeds: {
    tabby: { label: 'Tabby', about: 'A striped shorthair with an M on its brow.' },
    ginger: { label: 'Ginger', about: 'A fat orange tom with a white shirt front, king of the sofa.', size: 1.12, body: { bulk: 1.42, legs: 0.85, neck: 0.8, head: 1.04, muzzle: 1.15, tail: 0.88, ears: 0.88, eyes: 0.92 }, options: { white: 'bib' }, pattern: 'marble', colors: { coat: '#e09a4c', dark: '#b5622a', light: '#f7ecd9', eyes: '#c9a43a', nose: '#d98a7c' }, manner: { tempo: 0.85 } },
    tuxedo: { label: 'Tuxedo', about: 'Black, with a white shirt front and white gloves.', pattern: 'tuxedo', body: { bulk: 1.06 }, colors: { coat: '#34313a', dark: '#19171c', light: '#f3f0ea', eyes: '#d8c33c', nose: '#3a3033', pads: '#4a3c40' } },
    calico: { label: 'Calico', about: 'White, with patches of black and orange, and a temper.', size: 0.95, pattern: 'calico', body: { fur: 0.45, tail: 0.95, muzzle: 0.85 }, colors: { coat: '#f3ede2', dark: '#3a2f31', light: '#fbf8f1', patch: '#d8863a', eyes: '#8fb046' } },
    black: { label: 'Black', about: 'A witch\'s cat: thin, black and all eyes.', body: { bulk: 0.88, legs: 1.1, neck: 1.12, eyes: 1.14, ears: 1.12, tail: 1.1, fur: 0.15 }, options: { pupils: 'slit' }, pattern: 'solid', colors: { coat: '#2f2c36', dark: '#1b191f', light: '#4a4553', eyes: '#f0b52c', nose: '#2a2428', earIn: '#7d5f66', pads: '#4a3c44' }, manner: { neck: 4, tail: 24 } },
    siamese: { label: 'Siamese', about: 'Slender and loud, with a dark mask and blue eyes.', size: 0.96, body: { bulk: 0.8, legs: 1.16, neck: 1.3, head: 0.93, muzzle: 1.45, ears: 1.32, tail: 1.12, fur: 0 }, pattern: 'points', colors: { coat: '#eadfc9', dark: '#4a352c', light: '#f5eddc', eyes: '#58a6e2', nose: '#4a3531', earIn: '#8d6a5e', pads: '#6b4c44' }, manner: { neck: 6 } },
    persian: { label: 'Persian', about: 'A flat face in an enormous amount of fur.', size: 1, body: { fur: 1.5, legs: 0.68, bulk: 1.12, trunk: 0.9, neck: 0.65, head: 1.12, muzzle: 0.12, ears: 0.68, eyes: 1.12, tail: 0.72 }, options: { pupils: 'wide' }, pattern: 'solid', colors: { coat: '#e6ddd0', dark: '#a99a8d', light: '#f8f4ec', eyes: '#e08a34', nose: '#c98a80' }, manner: { tempo: 0.8, tail: 6 } },
    sphynx: { label: 'Sphynx', about: 'Naked, wrinkled, warm as a loaf, with ears like sails.', body: { fur: 0, bulk: 0.92, legs: 1.04, neck: 1.15, head: 0.96, muzzle: 0.95, ears: 1.6, eyes: 1.1, tail: 1 }, options: { coat: 'naked' }, pattern: 'solid', colors: { coat: '#e0b39d', dark: '#a87466', light: '#efcdb9', eyes: '#7cc0a8', nose: '#c67f76', earIn: '#d98f82', pads: '#c97f76' }, manner: { neck: 5 } },
    mainecoon: { label: 'Maine Coon', about: 'Twice the cat: a ruff, tufted ears and a tail like a fox\'s.', size: 1.38, body: { fur: 1.15, legs: 1.04, bulk: 1.16, trunk: 1.12, head: 1, muzzle: 1.6, ears: 1.2, eyes: 0.88, tail: 1.1 }, options: { ears: 'tufted' }, pattern: 'tabby', colors: { coat: '#9c8468', dark: '#3a2d26', light: '#e9dcc6', eyes: '#c2a942' }, manner: { tempo: 0.9 } },
    munchkin: { label: 'Munchkin', about: 'A whole cat on half its legs.', size: 0.92, body: { legs: 0.5, trunk: 1.12, head: 1.08, tail: 1.05, eyes: 1.08, fur: 0.4 }, options: { white: 'socks', pupils: 'wide' }, pattern: 'tabby', colors: { coat: '#8f9094', dark: '#45464d', light: '#f1efea', eyes: '#9ec56a' } },
    fold: { label: 'Fold', about: 'Blue-grey and round as an owl, its ears folded down.', body: { bulk: 1.18, legs: 0.84, neck: 0.75, head: 1.18, muzzle: 0.55, eyes: 1.2, tail: 0.9, fur: 0.55 }, options: { ears: 'folded', pupils: 'wide' }, pattern: 'solid', colors: { coat: '#8b93a1', dark: '#5b6270', light: '#aab1bd', eyes: '#d99a30', nose: '#59545c', pads: '#6b6670' } },
    kitten: { label: 'Kitten', about: 'All head and eyes, with a tail like an exclamation mark.', size: 0.52, body: { head: 1.45, legs: 0.7, trunk: 0.84, bulk: 1.02, neck: 0.65, muzzle: 0.45, eyes: 1.2, ears: 0.92, tail: 0.55, fur: 0.5 }, options: { white: 'bib', pupils: 'wide' }, pattern: 'tabby', colors: { coat: '#dba262', dark: '#b06a30', light: '#f9efdf', eyes: '#6fa6cc', nose: '#dd9488' }, manner: { tempo: 1.12, tail: 34 } },
  },
  clips: CLIPS,
  wear: WEAR,
  lidShut: 100,
  jawOpen: 8,
  manner: { neck: 0, head: 0, tail: 22, tailRun: 30, wag: 3, wagRate: 0.4, graze: 40 },
  gaits: {
    // on a line, soft, and with the hips; and at a gallop bent and stretched like a spring
    walk: { time: 1.6, stride: 1.65, lift: [0.13, 0.1], out: -0.05, bob: { much: 0.01, times: 2, at: 0.12 }, roll: 3, bend: 9, nod: { much: 2, times: 2, at: 0.05 } },
    trot: { time: 1, out: -0.03, flex: [60, 22] },
    canter: { time: 0.86, flex: [60, 30], arch: { much: 18, at: 0 } },
    gallop: { time: 0.79, stride: 4.9, flex: [52, 36], arch: { much: 46, at: 0.93 }, bob: { much: 0.1, times: 1, at: 0.88 } },
    slink: { time: 0.98, out: -0.03 },
    stalk: { time: 3.4, stride: 1.05, carry: -0.36, out: -0.04 },
  },

  skeleton(t) {
    const s = supple(quadruped(joints(t))), [, y, z] = s.j('Head'), hs = headOf(t);
    return s.bone('Tongue', 'Jaw', [0, y - 0.0165 * hs, z + 0.1 * hs]);
  },

  flesh(k) {
    const f = k.flesh, w = k.b('bulk'), fur = k.b('fur'), hs = headOf(k.traits), mz = k.b('muzzle'), fat = 0.012 * fur, big = Math.max(0, w - 1), ey = k.b('eyes');
    f.cell = 0.0115;
    const [, by, bz] = k.j('Body'), [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest'), [, ly, lz] = k.j('Waist'), [, sy, sz] = k.j('LeftUpperArm');
    // the trunk: narrow and deep at the ribs, a tucked waist, a round rump; what a fat one has hangs under its belly
    f.tube({ part: 'trunk', bones: ['Hips', 'Waist', 'Loin', 'Body', 'Ribs', 'Chest'], k: 0.045, keys: [
      { p: [0, hy - 0.026, hz - 0.098], r: [0.044 * w, 0.046] },
      { p: [0, hy - 0.03, hz - 0.03], r: [0.086 * w + fat, 0.083 + fat, 0.08 * w + fat] },
      { p: [0, ly - 0.032, lz + 0.012], r: [0.074 * w + fat + 0.03 * big, 0.066 + fat, 0.075 * w + fat + 0.09 * big] },
      { p: [0, by - 0.034, bz - 0.02], r: [0.086 * w + fat + 0.03 * big, 0.069 + fat, 0.093 * w + fat + 0.095 * big] },
      { p: [0, cy - 0.022, cz - 0.045], r: [0.092 * w + fat, 0.08 + fat, 0.109 * w + fat + 0.02 * big] },
      { p: [0, cy - 0.022, cz + 0.03], r: [0.082 * w + fat, 0.084 + fat, 0.096 * w + fat] },
      { p: [0, sy + 0.022, sz + 0.022], r: [0.056 * w + fat, 0.062, 0.062 * w + fat] },
    ] });
    const n = [1, 2, 3].map((i) => k.j(`Neck${i}`)), h = k.local('Head', hs);
    f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'], k: 0.045, keys: [
      { p: [0, n[0][1] - 0.05, n[0][2] - 0.045], r: [0.07 * w + fat, 0.075] },
      { p: [0, n[1][1] - 0.018, n[1][2] - 0.01], r: [0.064 * w + fat * 1.5, 0.068 + fat, 0.07 + fat * 1.8] },
      { p: [0, n[2][1], n[2][2]], r: [0.062 * w + fat * 1.5, 0.062 + fat, 0.064 + fat * 1.8] },
      { p: h(0, 0.02, 0.03), r: 0.05 * hs },
    ] });
    // the head: a ball of a skull, wide cheeks, two round pads and a small chin
    const pz = 0.109 + 0.036 * mz;
    f.ball({ part: 'head', bone: 'Head', at: h(0, 0.042, 0.044), r: [0.088 * hs, 0.066 * hs, 0.081 * hs], k: 0.03 * hs });
    f.tube({ part: 'muzzle', bones: ['Head'], k: 0.026 * hs, keys: [
      { p: h(0, 0.058, 0.1), r: [0.024 * hs, 0.02 * hs] },
      { p: h(0, 0.024, pz - 0.001), r: [0.0185 * hs, 0.0165 * hs, 0.02 * hs] },
    ] });
    // (a muzzle that comes out of the face with its underside, not a beak set on it)
    f.tube({ part: 'muzzle', bones: ['Head'], k: 0.024 * hs, keys: [{ p: h(0, 0.004, 0.075), r: [0.042 * hs, 0.034 * hs] }, { p: h(0, 0.003, pz - 0.012), r: [0.029 * hs, 0.0225 * hs, 0.026 * hs] }] });
    f.ball({ part: 'muzzle', bone: 'Head', at: h(0, -0.0225, pz - 0.009), r: [0.0205 * hs, 0.0165 * hs, 0.0205 * hs], k: 0.012 * hs });
    f.both(() => {
      f.ball({ part: 'head', bone: 'Head', at: h(0.05, 0.01, 0.058), r: [0.043 * hs, 0.041 * hs, 0.044 * hs], k: 0.028 * hs });
      f.ball({ part: 'muzzle', bone: 'Head', at: h(0.0185, 0.0055, pz), r: [0.0225 * hs, 0.019 * hs, 0.0215 * hs], k: 0.01 * hs });
      f.dig({ cut: 'socket', at: h(0.0445, 0.044, 0.108), r: [0.0225 * ey * hs, 0.0195 * ey * hs, 0.02 * hs], k: 0.012 * hs });
    });
    f.crease([h(0, 0.016, pz + 0.024), h(0, 0.004, pz + 0.024), h(0, -0.012, pz + 0.018)], 0.0045 * hs, 0.006 * hs);
    f.mouth({ corner: h(0, -0.008, 0.111), tip: h(0, -0.0125, pz + 0.03), open: 8, gap: 0.0036 * hs });
    // (called something else than the inside of the mouth, so that the paint has a say in it: how deep it is says what is lip and what is red)
    for (const m of (f as unknown as { wedges: { cut: string }[] }).wedges) m.cut = 'lips';
    frameOf(k.traits).flesh = f;

    f.both(() => {
      const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j)), thin = 0.7 + 0.3 * w + 0.12 * fur;
      f.limb('fore', 0.038, () => {
        f.tube({ part: 'foreleg', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], side: [1, 0, 0], k: 0.018, keys: [
          { p: [sh[0] * 0.72, sh[1] + 0.105, sh[2] - 0.06], r: [0.024 * w, 0.05] },
          { p: [sh[0] * 0.95, sh[1] + 0.01, sh[2] - 0.022], r: [0.034 * w, 0.05] },
          { p: [el[0] * 1.02, el[1] + 0.008, el[2] + 0.014], r: [0.028 * thin, 0.036] },
          { p: [el[0], el[1] + (wr[1] - el[1]) * 0.45, el[2] + (wr[2] - el[2]) * 0.45 + 0.006], r: [0.022 * thin, 0.024 * thin] },
          { p: wr, r: [0.0175 * thin, 0.019 * thin] },
          { p: [ba[0], ba[1] + 0.022, ba[2] - 0.008], r: 0.019 * thin },
        ] });
        paw(f, ba, 'LeftPaw', thin);
      });
      f.limb('hind', 0.042, () => {
        f.tube({ part: 'hindleg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.018, keys: [
          { p: [hp[0] * 0.78, hp[1] + 0.005, hp[2] + 0.0], r: [0.044 * w, 0.074] },
          { p: [kn[0] + 0.004, (hp[1] + kn[1]) / 2, (hp[2] + kn[2]) / 2 - 0.014], r: [0.046 * w, 0.071] },
          { p: [kn[0] + 0.006, kn[1], kn[2] - 0.018], r: [0.034 * thin, 0.046] },
          { p: [ho[0], (kn[1] + ho[1]) / 2, (kn[2] + ho[2]) / 2 - 0.004], r: [0.0195 * thin, 0.027] },
          { p: [ho[0], ho[1] + 0.004, ho[2] + 0.002], r: [0.0155 * thin, 0.019] },
          { p: [bt[0], (ho[1] + bt[1]) / 2, (ho[2] + bt[2]) / 2], r: [0.0165 * thin, 0.0165] },
          { p: [bt[0], bt[1] + 0.014, bt[2] - 0.002], r: 0.0185 * thin },
        ] });
        paw(f, bt, 'LeftToe', thin);
      });
      f.crease([[sh[0] * 0.8, sh[1] + 0.12, sh[2] - 0.105], [sh[0] + 0.02, sh[1] + 0.03, sh[2] - 0.085], [el[0] + 0.026, el[1] + 0.035, el[2] - 0.028]], 0.011, 0.006);
      f.crease([[hp[0] * 0.8, hp[1] + 0.05, hp[2] + 0.07], [hp[0] + 0.02, hp[1] - 0.045, hp[2] + 0.082], [kn[0] + 0.024, kn[1] + 0.02, kn[2] + 0.028]], 0.011, 0.006);
    });
    if (k.opt('coat') === 'naked') f.both(() => {
      // folds of a skin a size too big: over the brow, round the neck, behind the elbow, before the knee
      for (const [y, z] of [[0.072, 0.112], [0.084, 0.103], [0.095, 0.09]]) f.crease([h(-0.03, y - 0.006, z), h(0, y + 0.002, z + 0.004), h(0.03, y - 0.001, z - 0.004), h(0.052, y - 0.014, z - 0.02)], 0.0045 * hs, 0.007 * hs);
      for (const d of [0, 0.024, 0.048]) f.crease([[0, n[1][1] - 0.075 - d * 0.5, n[1][2] + 0.075 - d * 0.2], [0.05, n[1][1] - 0.045 - d, n[1][2] + 0.045 - d * 0.3], [0.068, n[1][1] + 0.0 - d, n[1][2] - 0.01 - d], [0.03, n[1][1] + 0.05 - d * 0.9, n[1][2] - 0.045 - d]], 0.007, 0.0075);
      const [ex, eyy, ez] = k.j('LeftForearm'), [kx, ky, kz] = k.j('LeftShin');
      for (const d of [0, 0.02, 0.04]) (f.crease([[ex + 0.03, eyy + 0.05 + d, ez - 0.04 - d * 0.6], [ex + 0.036, eyy + 0.085 + d * 0.8, ez - 0.055 - d], [ex + 0.02, eyy + 0.13, ez - 0.07 - d]], 0.007, 0.01), f.crease([[kx + 0.02, ky + 0.035 + d, kz + 0.035 + d * 0.5], [kx + 0.034, ky + 0.07 + d, kz + 0.02 + d * 0.6]], 0.007, 0.01));
    });
    f.finer('y', 0, 0.05, 1.8);
    f.finer('y', h(0, -0.045, 0)[1], h(0, 0.1, 0)[1], 2);
    f.finer('z', h(0, 0, 0.08)[2], h(0, 0, 0.17)[2], 1.9);

    const tail = k.skel.roles.tail, end = k.j(tail[tail.length - 1]), plume = 0.024 * fur;
    f.limb('tail', 0.016, () => f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.02, keys: [
      { p: [0, hy - 0.004, hz - 0.06], r: 0.028 },
      ...tail.map((b, i) => ({ p: k.j(b), r: 0.0215 - 0.0007 * i + plume * Math.sin(Math.min(1, (i + 1) / 5) * Math.PI * 0.62) })),
      { p: [0, end[1] + 0.029 * k.b('tail'), end[2] - 0.046 * k.b('tail')], r: 0.0125 + 0.4 * plume },
    ] }));
  },

  paint(p, c, t) {
    const F = frameOf(t), hs = F.hs, leg = p.part === 'foreleg' || p.part === 'hindleg' || p.part === 'paw', head = p.part === 'head' || p.part === 'muzzle', pat = t.pattern, ear = p.on === 'ear';
    // the head has places of its own: out from the middle, up and ahead of its joint, whatever its size
    const u = Math.abs(p.x) / hs, v = (p.y - F.y) / hs, w = (p.z - F.z) / hs, front = head && w > 0.055, wild = (noise(p.x, p.y, p.z, 0.03, t.seed) - 0.5) * 2;
    const line = (a: number, b: number, pts: [number, number][], wide: number): number => { let m = 9, at = 0; pts.slice(1).forEach(([x1, y1], i) => { const [x0, y0] = pts[i], dx = x1 - x0, dy = y1 - y0, k = Math.min(1, Math.max(0, ((a - x0) * dx + (b - y0) * dy) / (dx * dx + dy * dy))), d = Math.hypot(a - x0 - dx * k, b - y0 - dy * k); if (d < m) (m = d), (at = (i + k) / (pts.length - 1)); }); return 1 - edge(m, wide * (0.35 + 0.9 * Math.sin(Math.PI * Math.min(1, 0.12 + 0.8 * at))), wide * 0.45); };
    p.set(c.coat);
    const striped = pat === 'tabby' || pat === 'marble' || pat === 'spotted', pale = striped || pat === 'solid' ? 1 : 0;
    if (pale) {
      const k = pat === 'solid' ? 0.35 : 0.8;
      if (!leg && !head && p.part !== 'tail') p.mix(c.light, k * p.under(-38 + 14 * wild, 22));
      if (leg && p.nx * p.side < -0.35) p.mix(c.light, 0.5 * k);
      if (head) p.mix(c.light, k * Math.max(1 - edge(v, 0.0 + 0.016 * edge(w, 0.09, 0.05) + 0.004 * wild, 0.008), front ? 0.75 * (1 - edge(Math.hypot((u - 0.043) * 1.0, v - 0.05), 0.037 * t.body.eyes, 0.005)) * edge(u, 0.012, 0.008) : 0));
    }
    let dark = 0;
    if (striped || pat === 'calico' || pat === 'patch') dark = tabby(p, t, u, v, w, front, leg, head, wild, line);
    if (striped) p.mix(c.dark, dark * (ear ? 0 : 0.92));
    if (ear && striped) p.mix(c.dark, 0.35 + 0.5 * edge(p.y, F.y + 0.14 * hs, 0.02));
    if (pat === 'solid') p.mix(c.dark, 0.35 * edge(p.round, 58, 40) * (leg || head ? 0 : 1));
    if (t.options.coat === 'naked') {
      const fold = head ? (front ? Math.max(...[0.074, 0.086, 0.098].map((b) => line(u, v, [[0, b + 0.002], [0.03, b - 0.002], [0.055, b - 0.014]], 0.0026))) : 0) : p.part === 'neck' ? stripes(p, p.along, 0.03, 0.14, 0.6, t.seed) : p.part === 'trunk' ? stripes(p, p.z + 0.5 * p.y, 0.046, 0.13, 0.5, t.seed) * edge(Math.abs(p.s - 0.5), 0.27, 0.1) : leg && p.s < 0.5 ? stripes(p, p.along, 0.034, 0.12, 0.6, t.seed) : 0;
      p.mix(c.dark, 0.55 * fold).mix(c.nose, 0.35 * patches(p, 0.09, 0.4, t.seed));
    }
    if (pat === 'points') {
      const mask = 1 - edge(Math.hypot(u * 1.05, v - 0.018, (w - 0.13) * 0.9) + 0.006 * wild, 0.068, 0.03), low = leg ? edge(p.s + (p.part === 'paw' ? 1 : 0) + 0.05 * wild, 0.6, 0.22) : 0;
      p.mix(c.light, 0.6 * p.under(-30, 30) * (leg || head ? 0 : 1)).mix(c.dark, 0.95 * Math.max(head ? mask : 0, ear ? 1 : 0, low, p.part === 'tail' ? edge(p.s, 0.12, 0.2) : 0));
    }
    if (pat === 'calico') {
      const a = patches(p, 0.17, 0.48, t.seed + 3), b = patches(p, 0.15, 0.4, t.seed + 40), up = leg ? (p.part === 'paw' ? 0 : 1 - edge(p.s, 0.45, 0.1)) : 1 - p.under(-30, 12);
      const L = head && !(front && (u < 0.012 + 0.004 * wild || v < 0.012)) ? 1 : head ? 0 : up;
      p.mix(c.patch, L * (head ? (p.x > 0 ? 1 : 0) : a)).mix(c.dark, L * (head ? (p.x < 0 ? 1 : 0) : b));
      if (head && p.x > 0) p.mix(c.dark, 0.3 * dark * L);
      if (p.part === 'tail') p.mix(p.s > 0.5 ? c.dark : c.patch, 1);
    }
    // white: a shirt front, gloves, a blaze up the nose
    const white = pat === 'tuxedo' ? 'bib' : t.options.white;
    if (white !== 'none' && pat !== 'calico' && !ear) {
      let k = leg ? 1 - edge(p.y, (p.part === 'hindleg' ? 0.075 : 0.05) + 0.014 * wild, 0.004) : 0;
      if (white === 'bib') {
        if (head) k = Math.max(1 - edge(v, 0.016 * edge(w, 0.09, 0.06) + 0.003 * wild, 0.004), front ? 1 - edge(u, 0.026 - 0.36 * Math.max(0, v - 0.012) + 0.002 * wild, 0.004) : 0);
        else if (p.part === 'neck' || p.part === 'trunk') k = Math.max(p.part === 'trunk' ? p.under(-46 + 16 * wild, 5) : 0, (p.part === 'neck' || p.s > 0.7 ? 1 : 0) * edge(0.8 * p.nz - 0.5 * p.ny, 0.36 + 0.22 * wild, 0.05));
      }
      p.mix(c.light, k);
    }
    if (p.part === 'muzzle' && !p.on) for (const [a, b] of [[0.018, 0.01], [0.027, 0.012], [0.022, 0.003], [0.031, 0.004]]) p.mix(c.dark, 0.8 * (1 - edge(Math.hypot(u - a, v - b), 0.0016, 0.0012)));
    // the lips: a dark line along both edges, and red behind it, ever darker down the throat
    if (!p.on && head) {
      const pz = 0.109 + 0.036 * t.body.muzzle, f = w - 0.111, off = Math.abs(v + 0.008 + (0.0045 * f) / (pz - 0.081)), d = f < 0 ? Math.hypot(off, f) - 0.0018 : off - 0.0018 - 0.07 * f, deep = p.cut === 'lips' || d < 0.0025 ? -F.flesh!.at(p.x, p.y, p.z) / hs : 0;
      p.mix(c.lips, 0.95 * Math.max(1 - edge(d, 0.0034, 0.0008), edge(deep, 0.0022, 0.001)));
      if (deep > 0) p.mix(c.mouth, edge(deep, 0.0075, 0.002)).tone(1 - 0.6 * edge(deep, 0.03, 0.02));
    }
    if (p.on === 'earIn') p.set(c.earIn).mix(c.dark, pat === 'points' ? 0.35 : 0.08);
    if (p.on === 'earFur') p.set(c.light).mix(c.coat, 0.2);
    // (the pen leaves alone what has no way to go along: the ball of the head, the ends of the trunk)
    if (!p.on && (head || p.part === 'paw' || (p.part === 'trunk' && (p.s > 0.95 || p.s < 0.04)) || (p.part === 'neck' && p.s < 0.04) || t.options.coat === 'naked')) p.on = 'skin';
  },

  channels: { eyeWhite: { kind: 'eye', color: '#2a211d' }, whisker: { kind: 'hair', color: '#fffaf0', ink: false }, pads: { kind: 'skin', color: 'pads' } },
  parts(k) {
    const hs = headOf(k.traits), h = k.local('Head', hs), mz = k.b('muzzle'), ey = k.b('eyes'), pz = 0.109 + 0.036 * mz, head = k.on('Head');
    const lid = k.opt('pupils') === 'wide' ? 6 : 13;
    k.eye({ at: h(0.0425, 0.044, 0.099), r: 0.0245 * ey * hs, dir: [0.4, 0.03, 1], iris: 0.96, pupil: { slit: 0.32, oval: 0.75, wide: 1.6 }[k.opt('pupils')], shape: 'slit', lid, slant: 10, rim: 0.2, glint: 0 });
    lids(k, h(0.0425, 0.044, 0.099), 0.0245 * ey * hs * (1 + 0.12 * k.traits.toon), [0.4, 0.03, 1], lid, 10);
    k.cord('tongue', [h(0, -0.0155, 0.1), h(0, -0.0145, pz - 0.006), h(0, -0.0155, pz + 0.007)], [0.0032 * hs, 0.0105 * hs], k.on('Tongue'), { up: undefined });
    k.teeth([h(0.0105, -0.004, pz + 0.0145), h(0.0135, -0.004, pz + 0.011)], 1, 0.011 * hs, [0, -1, 0.1], 'Head');
    k.teeth([h(0.0085, -0.02, pz + 0.007), h(0.012, -0.02, pz + 0.004)], 1, 0.008 * hs, [0, 1, 0], 'Jaw');
    k.bead('nose', h(0, 0.023, pz + 0.0165), [0.0105 * hs, 0.0072 * hs, 0.007 * hs], head, { warp: (p) => { p.x *= 0.72 + 0.42 * p.y; } });
    const e = k.b('ears'), fur = k.b('fur'), E = (x: number, y: number, z: number) => h(0.052 + x * e, 0.088 + y * e, 0.034 + z * e);
    const folded = k.opt('ears') === 'folded', broad = (v: number) => 0.047 * e * hs * Math.pow(1 - v, 0.62) * (0.62 + 1.6 * v * Math.exp(-2.2 * v)) + 0.0025;
    if (folded) k.ear({ line: [h(0.045, 0.088, 0.012), h(0.056, 0.106, 0.03), h(0.066, 0.1, 0.06), h(0.071, 0.077, 0.084)], face: [-0.2, -1, 0], wide: (v) => 0.04 * e * hs * Math.pow(1 - v, 0.55) * (0.8 + 0.6 * v) + 0.002, cup: 0.5 });
    else k.ear({ line: [E(-0.006, -0.022, 0.002), E(0.006, 0.026, -0.004), E(0.02, 0.078, -0.002)], face: [0.42, 0.05, 1], wide: broad, cup: 0.6 });
    k.sides((s, side) => {
      const skin = k.on(side + 'Ear');
      // long hairs out of the ear from its inner edge, and the whiskers
      if (!folded && k.opt('coat') !== 'naked') for (let i = 0; i < 5; i++) { const [x, y, z] = E(-0.022 + 0.004 * i, 0.0 + 0.006 * i, 0.018); k.lock([x * s, y, z], [(0.75 - 0.08 * i) * s, 1, 0.3], { len: 0.04 * e * hs * (1 - 0.08 * i), wide: 0.0055 * hs, thick: 0.3, curl: 0.1 * s, skin, on: 'earFur' }); }
      if (k.opt('ears') === 'tufted') for (const [a, l] of [[-0.12, 0.8], [0.1, 1], [0.3, 0.65]]) k.lock((([x, y, z]) => [x * s, y, z] as V3)(E(0.0185, 0.07, -0.003)), [(0.28 + a) * s, 1, -0.1 - a], { len: 0.042 * e * hs * l, wide: 0.0058 * hs, skin: k.on(side + 'Ear2' in k.skel.index ? side + 'Ear2' : side + 'Ear'), on: 'ear' });
      if (k.opt('coat') !== 'naked') for (const [y, up, len] of [[0.012, 0.34, 0.082], [0.007, 0.08, 0.09], [0.002, -0.2, 0.078]]) { const a = h(0.034 * s, y, pz + 0.008), d = (f: number, drop: number) => [a[0] + s * len * hs * f, a[1] + len * hs * (up * f - drop), a[2] - len * hs * 0.22 * f * f + 0.012 * hs * f] as V3; sweep(k.sink('whisker'), [0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => new Vector3(...d(f, -0.06 * Math.sin(Math.PI * f) + 0.06 * f * f))), (f) => (0.0018 - 0.0009 * f) * hs, head, { cols: 4 }); }
    });
    // where the coat is long: whiskered cheeks, a shirt front, breeches, a brush of a tail; and on a Maine Coon or a Persian a ruff and skirts
    if (fur > 0.12) {
      const o = { len: 0.024 + 0.036 * fur, wide: 0.0105 + 0.004 * fur, gap: 0.021 + 0.004 * fur + (fur > 0.8 ? 0.002 : 0), rise: 0.13 + 0.12 * Math.min(1, fur), droop: 0.12, thick: 0.3, points: fur > 0.8 ? 3 : 4 }, long = Math.max(0, fur - 0.6), H = (y: number) => (y - h(0, 0, 0)[1]) / hs, W = (z: number) => (z - h(0, 0, 0)[2]) / hs;
      k.shag((q) => (q.part === 'head' && Math.abs(q.n.x) > 0.45 && H(q.y) < 0.03 && H(q.y) > -0.04 && W(q.z) < 0.062 && W(q.z) > 0 ? 0.9 : 0), { ...o, len: o.len * 1.1, way: (p) => [Math.sign(p.x) * 0.55, -0.75, -0.75] });
      k.shag((q) => (q.part === 'trunk' && q.s > 0.86 && q.round < 24 && q.n.y > -0.75 ? 0.85 : q.part === 'neck' && q.s > 0.2 && q.s < 0.86 && q.round < 5 + 60 * long ? 0.75 + long : 0), { ...o, len: o.len * (1 + 0.5 * long), way: (p, n) => [n.x * 0.35 + (long ? p.x * 2 : 0), -1, -0.3 + 0.3 * n.z] });
      k.shag((q) => (q.part === 'hindleg' && q.s < 0.4 && q.n.z < -0.5 ? 0.9 : q.part === 'foreleg' && q.s > 0.34 && q.s < 0.6 && q.n.z < -0.6 ? 0.7 : 0), { ...o, way: () => [0, -1, -0.3] });
      if (fur > 0.5) {
        k.shag((q) => (q.part === 'tail' && q.s > 0.1 ? 0.95 : 0), { ...o, len: 0.05 * fur, gap: 0.021, rise: 0.25 });
        k.shag((q) => (q.part === 'trunk' && q.s > 0.12 && q.s < 0.9 && q.round < -4 && q.round > -72 ? 0.85 : 0), { ...o, len: 0.052 * fur, way: (_p, n) => [n.x * 0.15, -1, -0.45] });
        k.shag((q) => (q.part === 'hindleg' && q.s < 0.42 ? 0.6 : q.part === 'trunk' && q.s < 0.12 ? 0.7 : 0), { ...o, len: 0.045 * fur, rise: 0.16, way: () => [0, -1, -0.5] });
        // (the long-haired have cheeks like a lion's)
        k.shag((q) => (q.part === 'head' && W(q.z) < (Math.abs(q.n.x) > 0.6 ? 0.068 : 0.02) && H(q.y) < 0.09 && H(q.y) > -0.05 ? 0.85 : 0), { ...o, len: 0.05 * fur, wide: 0.015, gap: 0.026, rise: 0.2, way: (p) => [Math.sign(p.x) * 0.3, -1, -0.6] });
        k.shag((q) => (q.part === 'paw' && q.y < 0.03 && q.n.z > 0.2 && q.n.y > -0.2 ? 0.5 : 0), { ...o, len: 0.018 * fur, wide: 0.007, gap: 0.014, way: () => [0, -0.35, 1] });
      }
    }
    // the beans under its feet
    k.sides((s, side) => {
      for (const b of ['Paw', 'Toe']) {
        const [x, y, z] = k.j(side + b), skin = k.on(side + b);
        k.bead('pads', [x, y - 0.0165, z - 0.003], [0.013, 0.0055, 0.011], skin, { rows: 5, cols: 8 });
        for (const [dx, dz] of [[-0.02, 0.016], [-0.0075, 0.027], [0.0075, 0.027], [0.02, 0.016]]) k.bead('pads', [x + dx * s, y - 0.0158, z + dz], [0.0062, 0.005, 0.0078], skin, { rows: 4, cols: 7 });
      }
    });
    COATS.set(k, k.sink('coat'));
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.01 && y > k.j('Head')[1] - 0.08 ? 2.2 : 1),
});

/** Where the head is and how big, for the paint, and the flesh itself: worked out once for each animal. */
type Frame = { hs: number; y: number; z: number; flesh?: Flesh };
const FRAMES = new WeakMap<Traits['body'], Frame>();
function frameOf(t: Traits): Frame {
  let f = FRAMES.get(t.body);
  if (!f) { const q = joints(t); FRAMES.set(t.body, (f = { hs: headOf(t), y: q.head[0], z: q.head[1] })); }
  return f;
}

type Line = (a: number, b: number, pts: [number, number][], wide: number) => number;
/** The dark of a tabby, 0 to 1: bars down the flanks (or a whorl, or spots), rings round the legs and the tail, and on the head an M and the lines from the eyes. */
function tabby(p: Spot, t: Traits, u: number, v: number, w: number, front: boolean, leg: boolean, head: boolean, wild: number, line: Line): number {
  const seed = t.seed, pat = t.pattern;
  if (head) {
    const m = front ? Math.max(line(u, v, [[0.068, 0.07], [0.048, 0.098], [0.032, 0.103], [0.02, 0.078], [0.014, 0.066]], 0.0042), line(u, v, [[0, 0.088], [0, 0.116]], 0.004)) : 0;
    const crown = v > 0.07 && w < 0.09 ? Math.max(line(u, w, [[0.016, 0.1], [0.013, 0.05], [0.012, -0.02]], 0.005), line(u, w, [[0.042, 0.09], [0.034, 0.05], [0.032, -0.02]], 0.005), line(u, w, [[0, 0.08], [0, -0.03]], 0.004)) : 0;
    const cheek = u > 0.045 ? Math.max(line(w, v, [[0.108, 0.036], [0.075, 0.024], [0.04, 0.03], [0.015, 0.04]], 0.0044), line(w, v, [[0.098, 0.006], [0.068, -0.006], [0.035, 0.0]], 0.0046), line(w, v, [[0.05, -0.03], [0.02, -0.018]], 0.005)) : 0;
    // (and a dark line from the corners of the eye, down beside the nose and out: what makes it an almond)
    return Math.max(m, crown, cheek);
  }
  if (p.part === 'tail') return Math.max(stripes(p, p.along, 0.062, 0.42, 0.12, seed), edge(p.s, 0.9, 0.02));
  if (p.part === 'neck') return Math.max(stripes(p, p.along, 0.05, 0.4 * (1 - p.under(-30, 40)), 0.35, seed) * (1 - edge(p.round, 62, 8)), edge(p.round, 76 + 6 * wild, 8));
  if (leg && (p.s > 0.36 || p.part === 'paw')) return p.part === 'paw' ? 0 : stripes(p, p.along, 0.042, 0.44 * edge(p.nx * p.side, -0.35, 0.5) * (1 - edge(p.s, 0.93, 0.08)), 0.3, seed);
  const spine = leg ? 0 : edge(p.round, 74 + 7 * wild, 7), low = leg ? 1 : edge(p.round, -44 + 16 * wild, 24) * (1 - 0.85 * edge(p.nz, 0.5, 0.3));
  if (pat === 'spotted') return Math.max(spine, spots(p, 0.058, 0.33, seed) * low);
  if (pat === 'marble') { const d = Math.hypot((p.z + 0.07) * 0.85, (p.y - 0.36) * 1.25) + 0.012 * wild; return Math.max(spine, stripes(p, d + 0.02, 0.062, 0.52, 0.1, seed) * low); }
  return Math.max(spine, stripes(p, p.z + 0.2 * p.y, 0.047, low * (0.2 + 0.52 * noise(p.x, p.y, p.z, 0.05, seed + 9)), 0.55, seed));
}

/** A round paw with four toes let into its front. */
function paw(f: Flesh, at: V3, bone: string, thin: number): void {
  const [x, y, z] = at;
  f.ball({ part: 'paw', bone, at: [x, y + 0.002, z + 0.002], r: [0.029 * thin, 0.022, 0.034], k: 0.012 });
  for (const [dx, dz] of [[-0.021, 0.018], [-0.0076, 0.029], [0.0076, 0.029], [0.021, 0.018]]) f.ball({ part: 'paw', bone, at: [x + dx * thin, y - 0.006, z + dz], r: [0.0094 * thin, 0.0135, 0.0165], k: 0.0035 });
}

/** The lower lids, so that the ball of the eye comes out between two lids; over the upper ones a finer shell with a dark edge, which shuts without a gap; and a glint that lies flat, under them. */
function lids(k: Kit, at: V3, r: number, dir: V3, lid: number, slant: number): void {
  const rows = 5, cols = k.n(14), R = r * 1.06;
  k.sides((s, side) => {
    const c = new Vector3(at[0] * s, at[1], at[2]), z = new Vector3(dir[0] * s, dir[1], dir[2]).normalize(), x = new Vector3(0, 1, 0).cross(z).normalize(), y = new Vector3().crossVectors(z, x), p = new Vector3();
    k.coat('lid', (sink) => {
      const P = new Float32Array((rows + 1) * (cols + 1) * 3), H = new Float32Array(P.length);
      for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
        // (its edge is highest at the outer corner)
        const a = ((j / cols) * 2 - 1) * 86 * D, e = -(46 + 10 * Math.cos(a) - 9 * Math.sin(a) * s + (i / rows) * 80) * D, n = (i * (cols + 1) + j) * 3, q = i ? R : R * 0.97;
        p.copy(c).addScaledVector(x, Math.sin(a) * q).addScaledVector(z, Math.cos(a) * Math.cos(e) * q).addScaledVector(y, Math.cos(a) * Math.sin(e) * q);
        P.set([p.x, p.y, p.z], n);
        H.set([p.x - c.x, p.y - c.y, p.z - c.z], n);
      }
      addGrid(sink, rows + 1, cols + 1, P, () => k.on('Head'), { hint: H });
    }, [c.x + z.x * r * 0.5, c.y - r * 1.5, c.z + z.z * r * 0.5]);
    const skin = k.on(side + 'Lid'), over = (u: number, v: number, q: number) => { const a = (u * 2 - 1) * 88 * D, e = 62 - lid + (178 - 62 + lid) * v, t = (e - Math.sin(a) * slant * s * (1 - v)) * D; return c.clone().addScaledVector(x, Math.sin(a) * q).addScaledVector(z, Math.cos(a) * Math.cos(t) * q).addScaledVector(y, Math.cos(a) * Math.sin(t) * q); };
    k.coat('lid', (sink) => sheet(sink, 14, k.n(18), (u, v, out) => { out.copy(over(u, v, r * 1.1)); }, () => skin, (q) => q.clone().sub(c)), [c.x + z.x * r * 0.5, c.y + r * 1.4, c.z + z.z * r * 0.5]);
    sweep(k.sink('eyeWhite'), Array.from({ length: 15 }, (_, i) => over(0.02 + (i / 14) * 0.96, 0, r * 1.085)), (f) => r * (0.02 + 0.05 * Math.sin(Math.PI * f)), skin, { cols: 6 });
    // (a ball of light would shine through a lid that is shut)
    const g = new Vector3().addScaledVector(z, Math.cos(0.72)).addScaledVector(x, Math.sin(0.72) * Math.cos(118 * D)).addScaledVector(y, Math.sin(0.72) * Math.sin(118 * D)), gx = new Vector3(0, 1, 0).cross(g).normalize(), gy = new Vector3().crossVectors(g, gx);
    sheet(k.sink('glint'), 3, 14, (u, v, out) => { const a = u * Math.PI * 2, w = 0.25 * v; out.copy(c).addScaledVector(g, Math.cos(w) * r * (1.05 - 0.015 * v * v)).addScaledVector(gx, Math.sin(w) * Math.cos(a) * r * 1.05).addScaledVector(gy, Math.sin(w) * Math.sin(a) * r * 1.05); }, () => k.on(side + 'Eye'), g, true);
  });
}
