import { FIGHTING, fights } from '../clips/fight';
import { Matrix4, Quaternion, Vector3 } from 'three';
import { addGrid, sweep } from '../../core/builder';
import { clamp, lerp, smoothstep } from '../../core/math';
import { carried, down, lean, QUADRUPED } from '../clips/quadruped';
import { stride } from '../gait';
import type { Kit } from '../kit';
import { curve } from '../kit';
import { ball, box, lathe, sheet } from '../../core/prims';
import { buckle } from '../wear';
import { cells, cloud, edge, noise, spots, stripes, strokes } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import { quadruped, QuadJoints, shaped, Skel, V3, YZ } from '../skel';
import { registerSpecies } from '../types';
import type { AnimalClip, ClipContext, ClipFn, ClipKind, Traits, WearDef } from '../types';

const DEG = Math.PI / 180;

/** An African bull's bones, 0.72 units at the shoulder: legs as columns, a neck that is hardly there, the head hung on it like a bell. */
const JOINTS: QuadJoints = {
  body: [0.58, 0], loin: [0.58, -0.12], hips: [0.56, -0.25], chest: [0.56, 0.12],
  neck: [[0.575, 0.27], [0.6, 0.345]], head: [0.61, 0.415], jaw: [0.535, 0.465],
  tail: [[0.6, -0.385], [0.53, -0.435], [0.45, -0.452], [0.37, -0.452], [0.29, -0.447], [0.2, -0.44]],
  fore: { x: 0.1, blade: [0.6, 0.2], shoulder: [0.42, 0.25], elbow: [0.315, 0.195], wrist: [0.135, 0.205], ball: [0.032, 0.22] },
  hind: { x: 0.098, hip: [0.47, -0.25], knee: [0.28, -0.205], hock: [0.115, -0.275], ball: [0.032, -0.25] },
  eye: [0.099, 0.6, 0.549], ear: [[0.1, 0.615, 0.45], [0.18, 0.615, 0.35], [0.26, 0.615, 0.24]],
};
const N = 10, TRUNK = Array.from({ length: N }, (_, i) => `Trunk${i + 1}`);

const headOf = (t: Traits): number => 1.06 * t.body.head * (1 + 0.16 * t.toon);
/** The line of the trunk from the forehead to its tip as it hangs: as long as it takes to all but reach the ground, and curled up at the end where it is longer. */
function trunkLine(from: V3, long: number): V3[] {
  const want = 0.05, length = (from[1] - want) * 1.03 * long, n = 40, walk = (c: number): V3[] => {
    const p: V3[] = [from];
    for (let i = 0; i < n; i++) { const s = (i + 0.5) / n, a = (lerp(16, -9, smoothstep(0, 0.45, s)) + 8 * smoothstep(0.5, 0.8, s) + c * Math.pow(s, 5)) * DEG, [x, y, z] = p[i]; p.push([x, y - (Math.cos(a) * length) / n, z + (Math.sin(a) * length) / n]); }
    return p;
  };
  let a = 28, b = 300;
  if (Math.min(...walk(a).map((p) => p[1])) < want - 0.004) for (let i = 0; i < 14; i++) { const c = (a + b) / 2; if (Math.min(...walk(c).map((p) => p[1])) < want - 0.004) a = c; else b = c; }
  else b = a;
  const line = walk(b), at = Array.from({ length: N + 1 }, (_, i) => line[Math.round((i / N) * n)]);
  return at;
}
const trunkRoot = (h: (x: number, y: number, z: number) => V3): V3 => h(0, -0.012, 0.19);
/** Which of its rings a place of the trunk is at, by how far down it is: closer together towards the tip. */
const ringAt = (s: number, x: number): number => 15 * Math.pow(s, 1.1) + 0.1 * Math.sin(x * 60 + s * 40);
/** How thick the trunk is along it. */
const trunkWide = (s: number): number => lerp(0.062, 0.0225, Math.pow(s, 0.62));

function jointsOf(t: Traits): QuadJoints {
  const b = t.body, back = t.options.back, low = back === 'sloping' ? 0.86 : 1, j: QuadJoints = JSON.parse(JSON.stringify(JOINTS));
  if (low < 1) {
    // a mammoth's back falls away behind: shorter hind legs, and the hips down with them
    const d = (y: number) => y - (1 - low) * 0.47;
    j.hips[0] = d(j.hips[0]);
    j.loin[0] -= (1 - low) * 0.22;
    j.tail = j.tail.map(([y, z]) => [d(y) * (y < 0.3 ? 1.1 : 1), z + 0.02] as YZ);
    for (const k of ['hip', 'knee', 'hock'] as const) j.hind[k][0] = 0.032 + (j.hind[k][0] - 0.032) * low;
    j.neck = j.neck.map(([y, z]) => [y + 0.03, z] as YZ);
    const up = 0.045;
    j.head[0] += up; j.jaw[0] += up; j.eye![1] += up; j.ear!.forEach((e) => (e[1] += up));
  }
  if (t.options.head === 'domed') { const up = 0.02; j.head[0] += up; j.jaw[0] += up; j.eye![1] += up; j.ear!.forEach((e) => (e[1] += up)); }
  return shaped(j, { legs: b.legs, trunk: b.long, tail: b.tail, head: headOf(t), wide: 0.7 + 0.3 * b.bulk });
}
/** How high the belly is, for whoever lies on it. */
const belly = (t: { body: Record<string, number>; options: Record<string, string> }, bodyY: number): number => bodyY - 0.09 - 0.195 * t.body.bulk;

/** The outline of an ear, [out from its hinge, up], from the top of the hinge round to its foot. */
const EARS: Record<string, [number, number][]> = {
  broad: [[0, 0.1], [0.04, 0.165], [0.115, 0.195], [0.2, 0.17], [0.262, 0.09], [0.275, -0.02], [0.25, -0.12], [0.2, -0.205], [0.135, -0.275], [0.085, -0.25], [0.035, -0.165], [0, -0.1]],
  small: [[0, 0.075], [0.025, 0.115], [0.075, 0.12], [0.125, 0.09], [0.152, 0.03], [0.15, -0.04], [0.13, -0.105], [0.098, -0.165], [0.06, -0.185], [0.035, -0.15], [0.012, -0.105], [0, -0.08]],
  tiny: [[0, 0.05], [0.02, 0.075], [0.05, 0.075], [0.078, 0.05], [0.09, 0.01], [0.085, -0.03], [0.07, -0.065], [0.048, -0.09], [0.03, -0.095], [0.016, -0.08], [0.004, -0.06], [0, -0.045]],
};

// ---- the trunk and the ears, in poses ----------------------------------------------------------------------------------------------------------
/** Where a bone is in a pose before it is solved, reference units: enough of the solver's own reckoning for the trunk to be aimed by. */
function place(p: APose, a: ClipContext, bone: string): { p: Vector3; q: Quaternion } {
  const s = p.skel, way: number[] = [];
  for (let i = s.index[bone]; i >= 0; i = s.parent[i]) way.unshift(i);
  const at = s.at[0].clone().add(new Vector3(p.x, p.y, p.z).multiplyScalar(a.L)), q = new Quaternion().setFromAxisAngle(Y, p.left * DEG).multiply(_q.setFromAxisAngle(X, -p.up * DEG)).multiply(_q.setFromAxisAngle(Z, p.roll * DEG)).multiply(p.turns.get(s.names[0]) ?? _q.identity());
  // (lying, its height is that of its belly, or of its flank)
  if (p.lie > 0) { const w = a.body.bulk; at.y = lerp(at.y, Math.hypot((0.1 + 0.205 * w) * Math.cos(p.roll * DEG), 0.172 * w * Math.sin(p.roll * DEG)) - p.sink * a.L, clamp(p.lie, 0, 1)); }
  for (let i = 1; i < way.length; i++) at.add(s.at[way[i]].clone().sub(s.at[way[i - 1]]).applyQuaternion(q)), q.multiply(p.turns.get(s.names[way[i]]) ?? _q.identity());
  return { p: at, q };
}
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), _q = new Quaternion();
/** A value along the trunk (0 its root, 1 its tip) through a few given at even steps. */
const run = (v: number[] | number, s: number): number => { if (typeof v === 'number') return v; const f = s * (v.length - 1), i = Math.min(v.length - 2, Math.floor(f)), t = f - i; return lerp(v[i], v[i + 1], t * t * (3 - 2 * t)); };
interface Coil {
  /** Added to the way it hangs, degrees: over 0 forward and up. One value, or several from the root to the tip. */
  add?: number | number[];
  /** The way it points, whatever the head does: 0 straight down, 90 ahead, 180 up; under 0 back between the legs. `k` how much of it. */
  to?: number[];
  k?: number;
  /** Swung to its left, and what points ahead turned to the left, degrees. */
  side?: number | number[];
  yaw?: number | number[];
}
/** The trunk set, bone by bone, as directions in the world, so that it hangs whatever the head does. What would go into the ground lies along it. */
function trunk(p: APose, a: ClipContext, o: Coil): APose {
  const s = p.skel, { p: at, q } = place(p, a, 'Head'), k = o.to ? o.k ?? 1 : 0, end = new Vector3(...tipOf(s));
  at.add(s.at[s.index[TRUNK[0]]].clone().sub(s.at[s.index.Head]).applyQuaternion(q));
  for (let i = 0; i < N; i++) {
    const b = s.index[TRUNK[i]], bone = (i < N - 1 ? s.at[b + 1].clone() : end.clone()).sub(s.at[b]), long = bone.length(), f = i / (N - 1);
    const up = lerp(Math.atan2(bone.z, -bone.y) / DEG + run(o.add ?? 0, f), run(o.to ?? [0, 0], f), k) * DEG;
    const d = new Vector3(0, -Math.cos(up), Math.sin(up)).applyAxisAngle(Z, run(o.side ?? 0, f) * DEG).applyAxisAngle(Y, (run(o.yaw ?? 0, f) + p.left) * DEG);
    const floor = trunkWide((i + 1) / N) * 0.9 + 0.004, most = clamp((at.y - floor) / (1.7 * long), -0.5, 1);
    if (-d.y > most) { const g = new Vector3(d.x, 0, d.z + 0.12); g.normalize().multiplyScalar(Math.sqrt(1 - most * most)); d.set(g.x, -most, g.z); }
    const turn = new Quaternion().setFromUnitVectors(bone.clone().normalize(), d.clone().applyQuaternion(q.clone().invert()));
    p.turns.set(TRUNK[i], turn);
    q.multiply(turn);
    at.addScaledVector(d, long);
  }
  return p;
}
/**
 * The tip of the trunk brought to a place (reference units, in the world), `k` of the way from how it is: the whole of
 * it bends as much as the distance asks, more towards the tip, and swings over at its root. `hook` curls the last joints
 * (degrees, over 0 back towards the mouth), `bow` -1 bends it the other way round.
 */
function reach(p: APose, a: ClipContext, to: V3 | Vector3, k = 1, o: { hook?: number; bow?: 1 | -1 } = {}): APose {
  const s = p.skel, { p: at, q } = place(p, a, 'Head'), end = new Vector3(...tipOf(s)), off = TRUNK.map((b, i) => (i < N - 1 ? s.at[s.index[b] + 1].clone() : end).sub(s.at[s.index[b]]));
  at.add(s.at[s.index[TRUNK[0]]].clone().sub(s.at[s.index.Head]).applyQuaternion(q));
  const goal = new Vector3(...(Array.isArray(to) ? to : to.toArray())).sub(at).applyQuaternion(q.clone().invert()), far = goal.length(), root = TRUNK.map(() => new Quaternion()), w = [0.25, 0.4, 0.65, 0.9, 1.1, 1.25, 1.3, 1.2, 1.05, 0.9], hook = (i: number) => (i < N - 4 ? 0 : (o.hook ?? 0) / 4);
  const tip = (c: number, out: Quaternion[] | null = null): Vector3 => {
    const e = new Vector3(), r = new Quaternion();
    for (let i = 0; i < N; i++) { const t = root[i].clone().multiply(_q.setFromAxisAngle(X, (c * w[i] + hook(i)) * DEG)); if (out) out[i] = t; r.multiply(t); e.add(off[i].clone().applyQuaternion(r)); }
    return e;
  };
  let bend = 0;
  for (let n = 0; n < 7; n++) {
    let lo = 0, hi = 46;
    for (let i = 0; i < 15; i++) { const c = (lo + hi) / 2; if (tip(c * (o.bow ?? 1)).length() > far) lo = c; else hi = c; }
    bend = ((lo + hi) / 2) * (o.bow ?? 1);
    const e = tip(bend), t = new Quaternion().setFromUnitVectors(e.normalize(), goal.clone().normalize());
    [0.4, 0.28, 0.2, 0.12].forEach((v, i) => root[i].premultiply(new Quaternion().slerp(t, v)));
  }
  const out: Quaternion[] = [];
  tip(bend, out);
  TRUNK.forEach((b, i) => p.turns.set(b, (p.turns.get(b) ?? new Quaternion()).clone().slerp(out[i], clamp(k, 0, 1))));
  return p;
}
/** The mouth, and a place on the ground before it (leg lengths ahead of the forefeet, and to its left), in the world. */
const mouthAt = (p: APose, a: ClipContext): Vector3 => { const h = place(p, a, 'Head'), s = p.skel, hs = s.at[s.index.LeftEye].x / 0.099; return new Vector3(0, -0.128, 0.128).multiplyScalar(hs).applyQuaternion(h.q).add(h.p); };
const ground = (p: APose, a: ClipContext, ahead: number, left = 0, up = 0): V3 => [left * a.L, 0.018 + up * a.L, p.skel.at[p.skel.index.LeftPaw].z + (ahead + 0.62) * a.L];
/** The ears: `out` degrees out from the neck (about 65 is spread as wide as they go), and a flap of `flap` degrees at `at` rounds that runs out along them. */
function ears(p: APose, o: { out?: number; flap?: number; at?: number; droop?: number }, side?: 'L' | 'R'): APose {
  for (const [S, g] of [['L', 1], ['R', -1]] as const) {
    if (side && side !== S) continue;
    const n = S === 'L' ? 'Left' : 'Right', f = o.flap ?? 0, at = o.at ?? 0, out = Math.max(-16, (o.out ?? 0) + f * wave(at));
    p.turn(n + 'Ear', 0, -out * 0.8 * g, -(o.droop ?? 0) * g).turn(n + 'Ear2', 0, -(out * 0.2 + f * 0.75 * wave(at - 0.15)) * g).turn(n + 'EarLow', 0, -f * 0.6 * wave(at - 0.21) * g);
  }
  return p;
}
/** One of the plan's clips with the ears and the trunk of this animal over it. */
const with_ = (name: string, more: ClipFn, o: Partial<AnimalClip> = {}): AnimalClip => ({ ...QUADRUPED[name], ...o, fn: (p, t, u, a) => { QUADRUPED[name].fn(p, t, u, a); p.turns.delete('LeftEar'); p.turns.delete('RightEar'); more(p, t, u, a); } });
const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: ClipFn, more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** What the trunk does when it does nothing: it swings a little and feels about with its tip. `n` whole rounds in `u`. */
const idle = (u: number, n = 1, much = 1): Coil => ({ add: [2 * much * wave(u * n), 3 * much * wave(u * n - 0.1), 8 * much * wave(u * n - 0.25), 26 * much * Math.max(0, wave(u * n - 0.35)) + 8 * much * wave(u * n * 2)], side: [4 * much * wave(u * n + 0.2), 5 * much * wave(u * n + 0.1), 6 * much * wave(u * n), 8 * much * wave(u * n - 0.12)] });
/** Curled as it holds something before the tusks. */
const HELD = [28, 40, 20, -40, -130, -215];

const GOING: Record<string, Partial<import('../gait').Gait>> = {
  walk: { time: 1.5, stride: 1.24, down: 0.68, beats: { HL: 0, FL: 0.21, HR: 0.5, FR: 0.71 }, lift: [0.085, 0.07], flex: [58, 20], curl: 42, tip: 24, carry: -0.022, bob: { much: 0.011, times: 2, at: 0.1 }, sway: 0.04, roll: 2, bend: 4, nod: { much: 3, times: 2, at: 0.05 } },
  // as fast as an elephant goes: a walk still, one foot always on the ground, the knees bent and the back all but level
  rush: { time: 0.52, stride: 1.62, down: 0.53, beats: { HL: 0, FL: 0.16, HR: 0.5, FR: 0.66 }, lift: [0.15, 0.13], flex: [66, 30], curl: 50, tip: 32, carry: -0.075, bob: { much: 0.016, times: 2, at: 0.36 }, sway: 0.028, roll: 2.6, bend: 4, nod: { much: 3, times: 2, at: 0.2 } },
  stalk: { time: 2.3, stride: 0.95, down: 0.76, beats: { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75 }, lift: [0.17, 0.13], flex: [66, 24], curl: 50, tip: 22, carry: -0.07, bob: { much: 0.012, times: 2, at: 0.1 }, sway: 0.05, roll: 3, bend: 5, nod: { much: 1, times: 2, at: 0 } },
};

/** Down on its belly, `k` of the way: forelegs out ahead, hind legs folded under. */
function rest(p: APose, k: number): void {
  const d = smoothstep(0, 1, k);
  p.lie = d;
  p.sink = 0.015 * d;
  p.leg('H', { lay: d, ahead: 0.34 * d, out: 0.16 * d, splay: 24 * d });
  p.leg('F', { lay: d, ahead: 0.5 * d, out: 0.04 * d });
}
/** The plan's own for a fight, its tusks for horns: the trunk rolled up out of the way of what it does, or hanging where it is hurt, and never on the ground. */
const FIGHT: Record<string, AnimalClip | null> = Object.fromEntries(Object.entries({ ...FIGHTING, ...fights(['Jab', 'Butt', 'Charge', 'Stamp'], 'tusk') }).map(([n, c]) => [n, c && { ...c, fn: (p: APose, t: number, u: number, a: ClipContext) => {
  const calm = /Badly|Hurt|Guard|Step/.test(n);
  c.fn(p, t, u, a);
  if (!/Badly|Hurt|Flee/.test(n)) p.turns.delete('LeftEar'), p.turns.delete('RightEar'), ears(p, { out: calm ? 12 : 44, flap: 6, at: c.loop ? u * 2 : t });
  if (n === 'KnockedDown' || n === 'DieRunning') trunk(p, a, { yaw: 16 }); else trunk(p, a, calm ? idle(u) : { to: [10, -30, -110, -190] });
} }]));
const CLIPS: Record<string, AnimalClip | null> = {
  ...FIGHT,
  Trot: null, Canter: null, Jump: null,
  Idle: with_('Idle', (p, t, u, a) => {
    ears(p, { out: 4, flap: 15 * (0.55 + 0.45 * wave(u - 0.2)), at: u * 4 }).turn('LeftEar', 0, -3 * hold(t, 2, 2.4, 3, 3.6));
    // the free foot rests on its toes for a while
    trunk(p, a, idle(u));
  }),
  LookAround: with_('LookAround', (p, t, u, a) => {
    const l = keys(t - 0.25, [[0, 0], [0.7, 0], [1.3, 42], [2.7, 38], [3.5, -30], [4.9, -44], [5.8, 0], [6.75, 0]]), sniff = hold(t, 1, 1.9, 2.3, 3.1) + hold(t, 3.5, 4.3, 4.8, 5.7);
    ears(p, { out: 14 + 16 * sniff, flap: 7, at: u * 5 });
    trunk(p, a, { ...idle(u, 2, 0.5), to: [30, 62, 82, 96 + 12 * wave(t * 2)], k: 0.75 * sniff, yaw: l * 0.7, side: [l * 0.1, l * 0.22] });
  }),
  Alert: with_('Alert', (p, t, u, a) => {
    ears(p, { out: 58, flap: 3, at: u * 2 });
    p.neck({ up: -4 });
    trunk(p, a, { to: [44, 84, 118, 92 + 14 * wave(t * 1.5)], yaw: [0, 10 * wave(u), 26 * wave(u - 0.05), 40 * wave(u - 0.1)] });
  }),
  Walk: with_('Walk', (p, _t, u, a) => {
    ears(p, { out: 4, flap: 9, at: u * 2 + 0.1 });
    trunk(p, a, { add: [3 * wave(u * 2 + 0.3), 5 * wave(u * 2 + 0.2), 10 * wave(u * 2 + 0.05), 12 + 14 * wave(u * 2 - 0.1)], side: [4 * wave(u + 0.05), 6 * wave(u - 0.03), 9 * wave(u - 0.12), 12 * wave(u - 0.2)] });
  }),
  Run: clip('Hurry', 'move', 'rush', true, (p, _t, u, a) => {
    carried(p, a, 1);
    p.neck({ up: 5 }).head({ up: 2 });
    stride(p, a.gaits.rush, u);
    p.level(0.7);
    p.jaw(5);
    p.tail({ dip: 5, wave: 6, at: u * 2, turns: 0.4 });
    ears(p, { out: 22, flap: 15, at: u * 2 + 0.2 });
    trunk(p, a, { to: [26 + 4 * wave(u * 2), 46 + 6 * wave(u * 2 - 0.1), 30 + 10 * wave(u * 2 - 0.2), 74 + 16 * wave(u * 2 - 0.3)], side: [5 * wave(u), 7 * wave(u - 0.08), 10 * wave(u - 0.16), 10 * wave(u - 0.24)] });
  }),
  WalkBack: with_('WalkBack', (p, _t, u, a) => (ears(p, { out: 30, flap: 6, at: u * 2 }), trunk(p, a, { add: [6, 10, 14, 40 + 12 * wave(u * 2)], side: [4 * wave(u), 8 * wave(u - 0.1)] }))),
  TurnLeft: with_('TurnLeft', (p, _t, u, a) => (ears(p, { out: 8, flap: 9, at: u * 2 }), trunk(p, a, { add: [4, 6, 8, 20 + 10 * wave(u * 2)], side: [10, 14 + 3 * wave(u), 18 + 5 * wave(u)] }))),
  TurnRight: with_('TurnRight', (p, _t, u, a) => (ears(p, { out: 8, flap: 9, at: u * 2 }), trunk(p, a, { add: [4, 6, 8, 20 + 10 * wave(u * 2)], side: [-10, -14 + 3 * wave(u), -18 + 5 * wave(u)] }))),
  // on its toes, which nobody would think it could, feeling out the ground ahead
  Sneak: clip('Tiptoe', 'move', 'stalk', true, (p, _t, u, a) => {
    carried(p, a, 0.5);
    p.neck({ up: -9 }).head({ up: 6 });
    stride(p, a.gaits.stalk, u);
    p.shift('*', { tip: 9 });
    p.y += 0.02;
    p.level(0.8);
    p.tail({ up: 18, wave: 5, at: u, turns: 0.5 });
    p.look(8 * wave(u));
    ears(p, { out: 34, flap: 4, at: u * 2 });
    trunk(p, a, { to: [42, 62, 46 + 8 * wave(u * 2), 74 + 16 * wave(u * 2 - 0.15)], yaw: [6 * wave(u), 12 * wave(u - 0.1), 22 * wave(u - 0.18)] });
  }),
  // the trunk is the pipe it breathes through
  Swim: with_('Swim', (p, _t, u, a) => {
    ears(p, { out: 10, flap: 12, at: u });
    p.neck({ up: 6 });
    trunk(p, a, { to: [96, 132 + 4 * wave(u), 150 + 5 * wave(u - 0.1), 122 + 8 * wave(u - 0.2)], side: 4 * wave(u + 0.2) });
  }, { speed: 0.7, length: 1.3 }),

  LieDown: clip('Lie down', 'rest', 2.6, false, (p, t, u, a) => {
    carried(p, a);
    // on its knees first, then the hips go down and the whole weight after them
    rest(p, keys(t, [[0.4, 0], [2.1, 1.0], [2.6, 1]]));
    const f = hold(t, 0.1, 1, 1.1, 2.2);
    p.up -= 9 * f;
    p.neck({ up: 8 * f });
    p.level(0.6);
    ears(p, { out: 10 * f, flap: 9 * (1 - ramp(t, 2.2, 2.6)), at: u * 2 });
    trunk(p, a, { add: [10 * f, 14 * f, 24 * f + 6 * ramp(t, 1.5, 2.6), 40 * f + 14 * ramp(t, 1.5, 2.6)] });
  }, { into: 'Lie' }),
  Lie: clip('Lie', 'rest', 6, true, (p, t, u, a) => {
    carried(p, a);
    rest(p, 1);
    p.breathe(u * 2, 1.3);
    p.neck({ left: 9 * wave(u), up: 2 * wave(u + 0.3) }).head({ left: 6 * wave(u), tilt: 3 * wave(u + 0.2) });
    p.tail({ sweep: 24, wave: 4, at: u });
    p.blink(blinks(t, 0.7, 2.9, 4.8));
    ears(p, { flap: 12 * (0.6 + 0.4 * wave(u)), at: u * 3 });
    trunk(p, a, { add: [0, 0, 6, 14], yaw: [6 * wave(u), 10 * wave(u - 0.05), 22 + 12 * wave(u - 0.1), 46 + 20 * wave(u - 0.15)] });
  }),
  FallAsleep: clip('Fall asleep', 'rest', 3, false, (p, t, u, a) => {
    carried(p, a);
    rest(p, 1);
    doze(p, a, keys(t, [[0, 0], [0.8, 0.4], [1.3, 0.22], [2.6, 1], [3, 1]]));
    p.blink(keys(t, [[0, 0], [0.7, 0.7], [1.2, 0.3], [2.1, 1]]));
    ears(p, { flap: 8 * (1 - ramp(t, 1.4, 2.4)), at: u * 2, out: -4 * ramp(t, 1.4, 2.6) });
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep', 'rest', 6, true, (p, t, u, a) => {
    carried(p, a);
    rest(p, 1);
    p.breathe(u, 2.4);
    doze(p, a, 1, 7 * wave(u - 0.2));
    p.blink(1);
    ears(p, { out: -4, flap: 13 * hold(t, 3.4, 3.6, 4.1, 4.6), at: t * 1.6 });
  }),
  GetUp: clip('Get up', 'rest', 2.2, false, (p, t, u, a) => {
    carried(p, a);
    // it rocks back, throws its head up, and the forehand comes first
    const back = hold(t, 0, 0.35, 0.45, 0.9);
    rest(p, 1 - ramp(t, 0.45, 1.8));
    p.up += 11 * hold(t, 0.4, 0.9, 1, 1.9);
    p.neck({ up: 9 * hold(t, 0.35, 0.8, 1, 1.8) - 5 * back });
    p.level(0.5);
    ears(p, { out: 16 * hold(t, 0.4, 0.8, 1.3, 2.1), flap: 6 * hold(t, 0.2, 0.6, 1.6, 2.2), at: u * 3 });
    trunk(p, a, { add: [12 * back, 20 * back, lerp(6, 0, ramp(t, 0.3, 1.8)), lerp(14, 0, ramp(t, 0.3, 1.8))], yaw: [0, 10, 22, 46].map((v) => v * (1 - ramp(t, 0, 1))), to: [40, 66, 60, 80], k: 0.6 * hold(t, 0.4, 0.95, 1.1, 2) });
  }, { into: 'Idle' }),

  // the trunk eats: it feels for a tuft, winds round it, pulls, and carries it home under the tusks
  EatStart: clip('Trunk down to eat', 'eat', 1, false, (p, t, _u, a) => (carried(p, a), feed(p, a, 0, ramp(t, 0, 1)), ears(p, { flap: 10 * wave(t * 0.5), at: t }), p.breathe(t * 0.5, 0.6)), { into: 'Eat' }),
  Eat: clip('Pull up grass and eat it', 'eat', 4, true, (p, t, u, a) => {
    carried(p, a);
    p.breathe(u * 2, 0.6);
    p.head({ left: 3 * wave(u), tilt: 2 * wave(u * 2) });
    lean(p, 0.5 * wave(u));
    feed(p, a, t, 1);
    ears(p, { out: 3, flap: 12, at: u * 4 });
    p.tail({ wave: 9, at: u * 2, left: 9 * wave(u * 2) });
    p.blink(blinks(t, 0.7, 2.7));
  }, { marks: { pull: 1.05, mouth: 2.1 } }),
  EatEnd: clip('Trunk up again', 'eat', 1, false, (p, t, _u, a) => (carried(p, a), feed(p, a, 0, 1 - ramp(t, 0, 1)), p.jaw(5 * Math.max(0, wave(t * 2.5)) * (1 - ramp(t, 0.6, 1))), ears(p, { flap: 8 * wave(t * 0.5), at: t })), { into: 'Idle' }),
  Drink: clip('Drink with the trunk', 'eat', 5, true, (p, t, u, a) => {
    carried(p, a);
    // it draws a trunkful, lifts its head, and blows it into its mouth
    const up = hold(t, 1.9, 2.7, 3.7, 4.5), k = keys(t, [[1.7, 0], [2.6, 1], [3.75, 1], [4.7, 0]]);
    p.breathe(u, 1.4);
    p.neck({ up: 12 * up }).head({ up: 13 * up });
    p.jaw(16 * hold(t, 2.3, 2.7, 3.6, 3.95));
    reach(p, a, ground(p, a, 0.12, 0.02 * wave(u), 0.015 + 0.012 * wave(u * 5) * (1 - k)));
    const m = mouthAt(p, a);
    reach(p, a, m, k, { hook: 20 });
    ears(p, { out: 4, flap: 10, at: u * 4 });
    p.blink(Math.max(blinks(t, 0.9), 0.7 * hold(t, 2.7, 2.9, 3.4, 3.7)));
  }, { marks: { draw: 0.3, pour: 2.8 } }),
  Sniff: clip('Feel about with the trunk', 'eat', 4, true, (p, t, u, a) => {
    carried(p, a);
    p.breathe(u * 2, 0.7);
    p.neck({ left: 7 * wave(u - 0.03) }).head({ left: 5 * wave(u - 0.03) });
    p.look(6 * wave(u), -14);
    reach(p, a, ground(p, a, 0.32 + 0.12 * wave(u * 2 + 0.25), 0.42 * wave(u), 0.03 + 0.03 * Math.max(0, wave(t * 1.5))), 1, { hook: -46 });
    ears(p, { out: 10, flap: 8, at: u * 3 });
    p.tail({ wave: 7, at: u * 2 });
    p.blink(blinks(t, 1.7));
  }),

  Call: clip('Trumpet', 'voice', 2, false, (p, t, _u, a) => blare(p, a, hold(t, 0.1, 0.55, 1.25, 1.9), hold(t, 0.4, 0.55, 1.2, 1.45), t), { marks: { call: 0.45 } }),
  Yawn: with_('Yawn', (p, t, _u, a) => { const k = hold(t, 0.3, 1.1, 1.6, 2.3); p.gape *= 0.62; ears(p, { out: 20 * k, flap: 6 * k, at: t }); trunk(p, a, { to: [70, 110, 90, 30], k: 0.8 * k }); }),
  Happy: with_('Happy', (p, _t, u, a) => {
    ears(p, { out: 24, flap: 24, at: u * 2 });
    p.gape *= 0.8;
    trunk(p, a, { to: [52 + 8 * wave(u * 2), 96 + 14 * wave(u * 2 - 0.12), 126 + 18 * wave(u * 2 - 0.22), 92 + 26 * wave(u * 2 - 0.32)], side: [9 * wave(u), 14 * wave(u - 0.08), 20 * wave(u - 0.16)] });
  }),
  Scared: with_('Scared', (p, t, u, a) => {
    p.y += 0.08;
    ears(p, { out: -10, flap: 2, at: t * 5 });
    trunk(p, a, { to: [4, -16, -70 + 3 * wave(t * 10), -150], side: 3 * wave(u) });
  }),
  ShakeOff: with_('ShakeOff', (p, t, _u, a) => {
    const f = (d: number) => hold(t, 0.12 + d, 0.3 + d, 0.8 + d, 1.05 + d) * wave(t * 6 - d * 2.2);
    // the ears slap against the neck, one and then the other
    ears(p, { out: 22 * hold(t, 0.1, 0.3, 0.9, 1.3) + 26 * f(0.04) }, 'L').turn('RightEar', 0, 22 * hold(t, 0.1, 0.3, 0.9, 1.3) - 26 * f(0.04)).both('Ear2', 0, -14 * f(0.1));
    trunk(p, a, { add: [0, 6, 14, 30 * hold(t, 0.1, 0.4, 1, 1.4)], side: [14 * f(0.02), 24 * f(0.06), 34 * f(0.12), 40 * f(0.18)] });
  }),
  Stretch: with_('Stretch', (p, t, _u, a) => { const f = hold(t, 0.1, 0.8, 1.3, 2); ears(p, { out: 14 * f, flap: 5 * f, at: t }); trunk(p, a, { to: [50, 78, 88, 96], k: f }); }),
  // broad and tall: the ears out, the tusks up, a forefoot that scrapes the dust
  Threaten: clip('Threaten', 'fight', 3, true, (p, t, u, a) => {
    carried(p, a);
    const s = hold(t, 0.3, 0.6, 1.5, 1.9), kick = wave((t - 0.45) / 0.55);
    p.up += 4;
    p.z -= 0.03 * wave(u);
    p.neck({ up: 11 }).head({ up: 5 - 5 * wave(u * 2), left: 6 * wave(u), tilt: 3 * wave(u + 0.1) });
    p.leg('FR', { up: 0.07 * s * (1 + 0.4 * kick), ahead: 0.16 * s * kick - 0.04 * s, flex: 26 * s, flat: 1 - 0.6 * s, tip: 14 * s });
    lean(p, 0.8 * s);
    p.jaw(4);
    p.breathe(u * 3);
    p.tail({ up: 32, wave: 5, at: u * 2 });
    ears(p, { out: 66, flap: 5, at: u * 3 });
    p.blink(0.12);
    trunk(p, a, { to: [24, 22 + 10 * wave(u * 2), 8 + 18 * wave(u * 2 - 0.12), 34 + 40 * wave(u * 2 - 0.22)], side: [6 * wave(u), 12 * wave(u - 0.1), 18 * wave(u - 0.2)] });
  }),
  Attack: clip('Strike with the tusks', 'fight', 1.3, false, (p, t, _u, a) => {
    carried(p, a);
    // the head goes down and back, and comes up under whatever is there with the whole forehand behind it
    const w = hold(t, 0, 0.38, 0.42, 0.62), s = hold(t, 0.46, 0.66, 0.76, 1.3);
    p.z += -0.1 * w + 0.2 * s;
    p.y += -0.07 * w - 0.01 * s;
    p.up += -5 * w + 6 * s;
    p.spine({ arch: 8 * w - 6 * s });
    p.neck({ up: -15 * w + 13 * s }).head({ up: -15 * w + 17 * s, tilt: 7 * s });
    p.leg('FL', { ahead: 0.24 * s, up: 0.09 * hold(t, 0.42, 0.54, 0.54, 0.66), flex: 30 * hold(t, 0.42, 0.54, 0.54, 0.66) });
    p.leg('H', { tip: 14 * s });
    p.jaw(8 * s);
    p.tail({ up: 26 * s });
    ears(p, { out: 30 * w + 52 * s, flap: 10 * s, at: t * 2 });
    trunk(p, a, { to: [10, -30, -110, -190], k: Math.max(w, hold(t, 0.3, 0.4, 0.66, 1.2)) });
  }, { marks: { bite: 0.64 } }),
  Hurt: with_('Hurt', (p, t, _u, a) => { const k = hold(t, 0, 0.09, 0.3, 0.75); ears(p, { out: 40 * k, flap: 14 * k, at: t * 3 }); trunk(p, a, { to: [46, 96, 120, 60], k: 0.8 * k }); }),
  Die: with_('Die', (p, t, _u, a) => { p.neck({ up: 8 * ramp(t, 0.8, 1.5) }); ears(p, { out: 30 * hold(t, 0, 0.3, 0.6, 1.1), flap: 10 * hold(t, 0.8, 1, 1.05, 1.5), at: t * 2 }); trunk(p, a, { to: [48, 92, 100, 70], k: 0.8 * hold(t, 0.02, 0.35, 0.5, 1.05), yaw: 16 * ramp(t, 0.8, 1.4) }); }, { length: 2.4 }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, t, u, a) => { QUADRUPED.Dead.fn(p, t, u, a); p.turns.delete('LeftEar'); p.turns.delete('RightEar'); p.neck({ up: 8 }); trunk(p, a, { yaw: 16 }); }),
  Sit: with_('Sit', (p, _t, u, a) => (ears(p, { out: 6, flap: 12, at: u * 3 }), trunk(p, a, idle(u)))),
  SitDown: with_('SitDown', (p, t, _u, a) => (ears(p, { out: 12 * hold(t, 0, 0.4, 0.7, 1.1) + 6 * ramp(t, 0.6, 1.1), flap: 6 * hold(t, 0, 0.4, 0.7, 1.1), at: t }), trunk(p, a, { to: [40, 60, 50, 80], k: 0.6 * hold(t, 0.1, 0.5, 0.6, 1.1) }))),
  StandUp: with_('StandUp', (p, t, _u, a) => (ears(p, { out: 6 * (1 - ramp(t, 0.3, 0.9)), flap: 8 * hold(t, 0, 0.3, 0.5, 0.9), at: t }), trunk(p, a, { to: [40, 60, 50, 80], k: 0.7 * hold(t, 0.0, 0.4, 0.5, 0.9) }))),

  Rumble: clip('Rumble, too low to hear', 'voice', 3, true, (p, t, u, a) => {
    carried(p, a);
    p.breathe(u, 1.6);
    p.neck({ up: 5 }).head({ up: 2 + 0.5 * wave(t * 8), left: 4 * wave(u) });
    p.jaw(4 + 1.2 * wave(t * 8));
    p.turn('Neck1', 0.4 * wave(t * 8));
    p.blink(0.45);
    ears(p, { out: 26, flap: 9, at: u * 2 });
    p.tail({ wave: 7, at: u });
    trunk(p, a, { ...idle(u, 1, 0.6), to: [16, 20, 6, -10], k: 0.4 });
  }),
  Trumpet: clip('Trumpet with a foot in the air', 'voice', 3, false, (p, t, _u, a) => {
    const k = hold(t, 0.35, 0.95, 2, 2.75), f = hold(t, 0.4, 1, 1.9, 2.5);
    blare(p, a, k, hold(t, 0.85, 1, 1.95, 2.25), t);
    p.up += 7 * k;
    p.y -= 0.03 * hold(t, 0, 0.35, 0.4, 0.8);
    p.leg('FL', { up: 0.24 * f, ahead: 0.14 * f, flex: 46 * f, flat: 1 - f, curl: 34 * f });
    lean(p, -1 * f);
    p.z -= 0.05 * f;
    p.tail({ up: 26 * k });
    trunk(p, a, { to: [78, 128, 152 + 3 * wave(t * 9) * k, 104], k });
  }, { marks: { call: 0.95 } }),
  FlapEars: clip('Fan itself with its ears', 'tricks', 4, true, (p, t, u, a) => {
    carried(p, a);
    lean(p, 0.8 * wave(u));
    p.breathe(u * 2);
    p.head({ tilt: 2 * wave(u * 2), up: 1.5 * wave(u * 4) });
    ears(p, { out: 28, flap: 34, at: u * 4 });
    p.tail({ wave: 9, at: u * 2 });
    p.blink(Math.max(0.35, blinks(t, 1.2, 3.1)));
    trunk(p, a, idle(u, 1, 0.8));
  }),
  TrunkUp: clip('Salute with the trunk', 'tricks', 2.8, false, (p, t, _u, a) => {
    carried(p, a);
    const k = keys(t, [[0.1, 0], [0.4, -0.12], [1.05, 1.06], [1.3, 1], [2, 1], [2.75, 0]]), g = clamp(k, 0, 1);
    p.neck({ up: 11 * k }).head({ up: 13 * k });
    p.up += 3 * k;
    p.jaw(13 * hold(t, 0.8, 1.1, 1.9, 2.3));
    ears(p, { out: 40 * g, flap: 6 * g, at: t });
    p.tail({ up: 14 * g });
    p.blink(blinks(t, 1.6));
    trunk(p, a, { to: [104, 158, 184 + 4 * wave(t * 1.4), 224], k });
  }),
  SprayWater: clip('Spray water', 'tricks', 4.2, false, (p, t, _u, a) => {
    carried(p, a);
    // it draws, swings up with a full trunk, and lets go over its own back
    const down_ = hold(t, 0, 0.6, 1.3, 1.9), up = keys(t, [[1.3, 0], [2.1, 1.05], [2.3, 1], [3.3, 1], [4.1, 0]]), blow = hold(t, 2.2, 2.32, 3.1, 3.35);
    p.neck({ up: -4 * down_ + 9 * up }).head({ up: 8 * up });
    p.up += 2.5 * up;
    p.breathe(0.25 * down_, 2.5);
    p.jaw(7 * blow);
    ears(p, { out: 8 * down_ + 34 * clamp(up, 0, 1), flap: 7, at: t * 0.9 });
    p.blink(Math.max(blinks(t, 0.8), 0.85 * hold(t, 2.15, 2.3, 3.2, 3.5)));
    p.tail({ wave: 8, at: t * 0.7 });
    trunk(p, a, { to: [104, 170, 226 + 3 * wave(t * 7) * blow, 262 + 8 * wave(t * 7) * blow], k: clamp(up, 0, 1.05) });
    reach(p, a, ground(p, a, 0.16), down_ * (1 - ramp(t, 1.3, 1.75)));
  }, { marks: { draw: 0.6, spray: 2.3, sprayEnd: 3.2 } }),
  DustBath: clip('Throw dust over its back', 'tricks', 4, true, (p, t, u, a) => {
    carried(p, a);
    const g = hold(t, 0.2, 0.7, 1.2, 1.6), up = keys(t, [[1.2, 0], [1.5, 0.12], [1.95, 1.04], [2.3, 0.94], [3.1, 0]]), side = 26;
    lean(p, 0.7 * wave(u));
    p.breathe(u * 2, 0.7);
    p.neck({ up: 8 * up, left: 5 * g }).head({ up: 6 * up, left: 6 * g - 5 * up });
    // the foot loosens it first
    p.leg('FR', { ahead: 0.1 * wave(t * 2) * hold(t, 3, 3.2, 3.7, 4), up: 0.035 * hold(t, 3, 3.2, 3.7, 4), flex: 14 * hold(t, 3, 3.2, 3.7, 4) });
    ears(p, { out: 18, flap: 14, at: u * 3 });
    p.blink(Math.max(blinks(t, 0.5), hold(t, 1.8, 1.95, 2.3, 2.6)));
    p.tail({ wave: 12, at: u * 2 });
    trunk(p, a, { ...idle(u, 1, 0.5), to: [96, 162, 224, 268], k: clamp(up, 0, 1.04), yaw: 0, side: side * up });
    reach(p, a, ground(p, a, 0.12 + 0.05 * wave(t * 1.5), 0.24), g, { hook: 40 });
  }, { marks: { dust: 1.95 } }),
  Charge: clip('Charge', 'fight', 'rush', true, (p, _t, u, a) => {
    carried(p, a, 1);
    stride(p, a.gaits.rush, u);
    p.neck({ up: 4 }).head({ up: -9 });
    p.level(0.6);
    p.up -= 1.5;
    p.jaw(7);
    p.tail({ up: 26, dip: 4, at: u * 2 });
    ears(p, { out: 62, flap: 6, at: u * 2 });
    p.blink(0.15);
    trunk(p, a, { to: [12, -26, -96 + 5 * wave(u * 2), -172], side: 4 * wave(u) });
  }),
  // (`trunkHold` is the place a load hangs in, from PickUp's mark on)
  PickUp: clip('Pick something up', 'tricks', 2.6, false, (p, t, _u, a) => {
    carried(p, a);
    const d = hold(t, 0.15, 0.9, 1.15, 1.7), up = ramp(t, 1.15, 2.3);
    p.neck({ up: -7 * d }).head({ up: -5 * d }).look(0, -16 * d);
    p.y -= 0.04 * d;
    p.up -= 2 * d;
    ears(p, { out: 10 * d, flap: 7 * (1 - 0.5 * up), at: t * 0.9 });
    p.blink(blinks(t, 0.4, 1.9));
    trunk(p, a, { to: HELD, k: up });
    reach(p, a, ground(p, a, 0.34, 0, 0.05 * (1 - ramp(t, 0.55, 0.95)) + 0.02 + 0.045 * ramp(t, 0.6, 1.05) + 0.75 * ramp(t, 1.05, 1.7)), hold(t, 0, 0.62, 1.35, 1.9), { hook: 150 * ramp(t, 0.6, 1.05) });
  }, { into: 'Carry', marks: { grab: 1.05 } }),
  Carry: clip('Hold it', 'tricks', 5, true, (p, t, u, a) => {
    carried(p, a);
    lean(p, 0.6 * wave(u));
    p.breathe(u * 2);
    p.head({ left: 3 * wave(u) });
    p.blink(blinks(t, 0.8, 3.2));
    p.tail({ wave: 7, at: u * 2 });
    ears(p, { out: 4, flap: 11 * (0.6 + 0.4 * wave(u)), at: u * 3 });
    trunk(p, a, { to: HELD.map((v, i) => v + 2.5 * wave(u * 2 - 0.05 * i)), side: 2 * wave(u) });
  }),
  CarryWalk: clip('Walk with it', 'move', 'walk', true, (p, t, u, a) => {
    QUADRUPED.Walk.fn(p, t, u, a);
    p.turns.delete('LeftEar'); p.turns.delete('RightEar');
    p.neck({ up: 4 });
    ears(p, { out: 4, flap: 9, at: u * 2 + 0.1 });
    trunk(p, a, { to: HELD.map((v, i) => v + 4 * wave(u * 2 - 0.05 * i)), side: 4 * wave(u) });
  }),
  PutDown: clip('Set it down', 'tricks', 2.4, false, (p, t, _u, a) => {
    carried(p, a);
    const d = hold(t, 0.2, 1.1, 1.4, 2.2);
    p.neck({ up: -7 * d }).head({ up: -5 * d }).look(0, -16 * d);
    p.y -= 0.04 * d;
    ears(p, { out: 4 + 6 * d, flap: 7 * hold(t, 0, 0.4, 1.8, 2.4), at: t * 0.9 });
    trunk(p, a, { to: HELD, k: 1 - ramp(t, 0.2, 1) });
    reach(p, a, ground(p, a, 0.34, 0, 0.065 - 0.045 * ramp(t, 1.15, 1.5)), hold(t, 0.3, 1.05, 1.5, 2.3), { hook: 150 * (1 - ramp(t, 1.15, 1.5)) });
  }, { into: 'Idle', marks: { drop: 1.25 } }),
  Bow: clip('Bow', 'tricks', 3.4, false, (p, t, _u, a) => {
    carried(p, a);
    // one knee goes down, the other foot slides ahead, and the trunk is rolled in under the forehead
    const k = keys(t, [[0.1, 0], [1.1, 1.03], [1.35, 1], [2.1, 1], [3.2, 0]]), g = clamp(k, 0, 1);
    p.y -= 0.17 * k;
    p.z -= 0.13 * k;
    p.up -= 15 * k;
    p.leg('FL', { ahead: 0.36 * k, tip: -4 * k });
    p.leg('FR', { lay: g, ahead: -0.36 * k, up: 0.02 * k, tip: 70 * k, flex: 30 * k });
    p.neck({ up: 4 * k }).head({ up: -12 * k });
    ears(p, { out: 26 * g, flap: 5 * g, at: t * 0.8 });
    p.tail({ up: 12 * g });
    p.blink(Math.max(hold(t, 1, 1.3, 2, 2.3), 0));
    trunk(p, a, { to: [30, 34, -10, -100], k });
  }),
  RearUp: clip('Up on its hind legs for a branch', 'tricks', 5, false, (p, t, _u, a) => {
    carried(p, a);
    const w = hold(t, 0.1, 0.7, 0.75, 1.3), k = keys(t, [[0.7, 0], [1.75, 1.04], [2.1, 1], [3.4, 1], [4.5, 0]]), g = clamp(k, 0, 1), land = hold(t, 4.3, 4.5, 4.55, 5);
    // the weight goes back over the hind feet before the forehand can come up at all
    p.y += -0.08 * w + 0.17 * k - 0.05 * land;
    p.z += -0.1 * w - 0.4 * k;
    p.up += -5 * w + 52 * k - 3 * land;
    p.hips(16 * k);
    p.spine({ arch: 6 * w - 4 * k });
    p.leg('H', { out: 0.06 * k, ahead: 0.03 * k });
    p.leg('FL', { free: smoothstep(0.02, 0.3, g), joints: [30 * g, 62 * g, -52 * g, -20 * g] }).leg('FR', { free: smoothstep(0.02, 0.26, g), joints: [18 * g, 74 * g, -60 * g, -24 * g] });
    p.neck({ up: 4 * k }).head({ up: 6 * k + 3 * wave(t * 1.2) * hold(t, 2, 2.3, 3, 3.4) });
    p.jaw(10 * hold(t, 2.2, 2.6, 3, 3.6));
    p.tail({ up: 10 * k });
    ears(p, { out: 30 * g + 10 * w, flap: 9, at: t });
    p.look(0, 14 * g);
    trunk(p, a, { to: [130, 168, 176 + 5 * wave(t * 1.2), lerp(150, 60, hold(t, 2.4, 2.8, 3.2, 3.8))], k: hold(t, 0.8, 1.9, 3.2, 4.4) });
  }, { marks: { up: 2, land: 4.4 } }),
};
/** The head let down until the trunk has laid itself out over the ground. */
function doze(p: APose, a: ClipContext, k: number, more = 0): void {
  p.neck({ up: -13 * k, left: 5 * k }).head({ up: -5 * k, tilt: 5 * k });
  p.tail({ sweep: 40 * k });
  trunk(p, a, { add: [0, 0, lerp(6, 4, k), 14 + more * 0.3], yaw: [0, 8 * k, lerp(22, 60, k), lerp(46, 150, k) + more] });
}
/** One round of eating (4 seconds), `k` of the way into it. */
function feed(p: APose, a: ClipContext, t: number, k: number): void {
  const home = keys(t, [[1.15, 0], [2.05, 1], [2.5, 1], [3.5, 0]]), tug = hold(t, 0.72, 0.95, 1.05, 1.25), left = keys(t, [[0, 0.16], [0.6, 0.24], [1.2, 0.24], [2.4, 0], [3.4, 0.05], [4, 0.16]]);
  p.neck({ up: (-6 * (1 - home) + 2 * home - 3 * tug) * k }).head({ up: (-3 * (1 - home) + 5 * home) * k });
  p.y -= 0.015 * k * (1 - home);
  p.jaw((12 * hold(t, 1.7, 2.05, 2.25, 2.5) + 5 * hold(t, 2.4, 2.6, 3.8, 4) * Math.max(0, wave(t * 2.2)) + 5 * (1 - ramp(t, 0, 0.3)) * Math.max(0, wave(t * 2.2))) * k);
  p.look(0, -12 * k * (1 - home));
  trunk(p, a, idle(0));
  reach(p, a, ground(p, a, 0.2 - 0.12 * tug, left, 0.05 * hold(t, 2.9, 3.4, 3.5, 4) + 0.03 * tug), k, { hook: 90 * hold(t, 0.35, 0.8, 2.1, 2.5) });
  reach(p, a, mouthAt(p, a), k * home, { hook: 60 });
}
/** The trumpet: the trunk out and up in an S, the ears wide, `k` of the pose and `s` of the sound. */
function blare(p: APose, a: ClipContext, k: number, s: number, t: number): void {
  carried(p, a);
  p.neck({ up: 10 * k }).head({ up: 9 * k + 0.8 * s * wave(t * 11) });
  p.up += 3 * k;
  p.jaw(17 * s + 1.5 * s * wave(t * 11));
  p.spine({ arch: 5 * (k - s) - 4 * s });
  p.tail({ up: 20 * k });
  p.blink(0.5 * s);
  ears(p, { out: 52 * k, flap: 7 * s, at: t * 3 });
  trunk(p, a, { to: [66, 112, 128 + 4 * s * wave(t * 11), 84 + 6 * s * wave(t * 11)], k });
}

// ---- what it wears ------------------------------------------------------------------------------------------------------------------------------
/** A tassel: a head and a skirt of threads, hanging down. */
function tassel(k: Kit, at: Vector3, size: number, skin: import('../../core/bones').Skin, thread = 'tassel', knot = 'gold'): void {
  k.bead(knot, at.clone().add(new Vector3(0, -size * 0.12, 0)), [size * 0.17, size * 0.19, size * 0.17], skin, { rows: 5, cols: 8 });
  k.spike(thread, [at.clone().add(new Vector3(0, -size * 0.2, 0)), at.clone().add(new Vector3(0, -size * 0.6, 0)), at.clone().add(new Vector3(0, -size, 0))], size * 0.13, skin, { tip: 1.7, steps: 4, cols: 7 });
}
/** A round boss lying on something: a disc, a ring of petals and a stone. */
function boss(k: Kit, at: Vector3, n: Vector3, r: number, skin: import('../../core/bones').Skin, disc = 'gold', stone = 'stone'): void {
  const x = new Vector3(0, 1, 0).cross(n);
  if (x.lengthSq() < 1e-4) x.set(1, 0, 0);
  x.normalize();
  const y = new Vector3().crossVectors(n, x), lay = (c: Vector3, a: number, b: number, d: number, sink: string) => { const m = new Matrix4().makeBasis(x, y, n).scale(new Vector3(a, b, d)).setPosition(c); ballAt(k, sink, m, skin); };
  lay(at, r, r, r * 0.22, disc);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; lay(at.clone().addScaledVector(x, Math.cos(a) * r * 0.86).addScaledVector(y, Math.sin(a) * r * 0.86), r * 0.26, r * 0.26, r * 0.2, disc); }
  lay(at.clone().addScaledVector(n, r * 0.16), r * 0.46, r * 0.46, r * 0.3, stone);
}
const ballAt = (k: Kit, sink: string, m: Matrix4, skin: import('../../core/bones').Skin): void => ball(k.sink(sink), m, skin, { rows: 5, cols: 9 });
/** A trim along a row or a column of a cloth's grid (`Kit.cover`). */
const trim = (k: Kit, sink: string, pts: Vector3[], w: number, skin: (p: Vector3) => import('../../core/bones').Skin): void => sweep(k.sink(sink), pts, w, skin, { cols: 5, caps: true });
/** The middle line of the trunk for what lies over the back, from the rump (0) to the shoulders (1): longer than from hip joint to chest. */
function over(k: Kit, from: number, to: number, n = 7): V3[] {
  const z0 = k.j('Hips')[2] - 0.1, z1 = k.j('Chest')[2] + 0.1, by = k.j('Body')[1] - 0.09;
  return Array.from({ length: n }, (_, i) => { const z = lerp(z0, z1, lerp(from, to, i / (n - 1))), top = k.flesh.hit([0, by, z], [0, 1, 0], 2, true), low = k.flesh.hit([0, by, z], [0, -1, 0], 2, true); return [0, top && low ? top.y * 0.55 + low.y * 0.45 : by, z] as V3; });
}
/** How far cloth lies out over long hair. */
const puff = (k: Kit): number => (k.b('hair') > 0.45 ? 0.032 * k.b('hair') : 0);
const GOLD = { kind: 'metal', color: '#d9a93c' } as const;

const WEAR: WearDef[] = [
  {
    id: 'elephant-rug', label: 'Procession rug', about: 'A great red cloth with a woven border, a sun on each side and tassels along the hem.', slot: 'body',
    channels: { cloth: { kind: 'cloth', color: '#a5282e' }, border: { kind: 'stripe', color: '#d8a23a' }, gold: GOLD, stone: { kind: 'plastic', color: '#2f8f83' }, tassel: { kind: 'knit', color: '#e0a83c' }, strap: { kind: 'leather', color: '#5b3524' } },
    build(k) {
      const g = k.need('girth'), t = g.r * 0.035, R = 18, C = 30, reach = g.r * 2.35, grid = k.cover('cloth', over(k, 0.13, 0.9), { reach, off: t + puff(k), thick: t, rows: R, cols: C, hem: 'border', flare: 0.1 }), skin = k.trunkAt, last = grid[0].length - 1, out = (i: number, j: number, d: number) => { const p = grid[i][j], q = k.flesh.normal(p.x, p.y, p.z, new Vector3(), undefined, true); return p.clone().addScaledVector(q, d); };
      // the border, as wide as a hand, with a line of gold on either side of it
      const band = (a: number) => { trim(k, 'gold', [...Array.from({ length: R + 1 - 2 * a }, (_, i) => out(i + a, a, t * 0.3)), ...Array.from({ length: last - 2 * a }, (_, j) => out(R - a, j + a + 1, t * 0.3)), ...Array.from({ length: R - 2 * a }, (_, i) => out(R - a - i - 1, last - a, t * 0.3)), ...Array.from({ length: last - 2 * a - 1 }, (_, j) => out(a, last - a - 1 - j, t * 0.3)), out(a, a, t * 0.3)], g.r * 0.018, skin); };
      band(1);
      band(3);
      for (const [i0, i1] of [[0, R]]) for (let i = i0 + 2; i <= i1 - 2; i += 2) for (const j of [2, last - 2]) { const p = out(i, j, t * 0.4); boss(k, p, k.flesh.normal(p.x, p.y, p.z, new Vector3(), undefined, true), g.r * 0.05, skin(p)); }
      for (const j of [7, last - 7]) { const p = out(9, j, t * 0.6); boss(k, p, k.flesh.normal(p.x, p.y, p.z, new Vector3(), undefined, true), g.r * 0.24, skin(p)); }
      for (let i = 0; i <= R; i += 1.5) for (const j of [0, last]) { const p = grid[Math.round(i)][j]; tassel(k, p, g.r * 0.22, skin(p)); }
      const s = k.strap('strap', g.at, [0, 0, 1], { wide: g.r * 0.12, thick: t, off: t * 2.4 + puff(k) }), b = s[Math.round(s.length * 0.44)];
      buckle(k, 'gold', b, g.r * 0.15, new Vector3(0, 1, 0), skin(b.p));
    },
  },
  {
    id: 'elephant-howdah', label: 'Howdah', about: 'A carved box with cushions under a fringed canopy, roped over a thick pad.', slot: 'back',
    channels: { pad: { kind: 'cloth', color: '#3f5a77' }, wood: { kind: 'leather', color: '#8a4b2a' }, dark: { kind: 'leather', color: '#4f2a1c' }, cushion: { kind: 'cloth', color: '#c7433a' }, canopy: { kind: 'stripe', color: '#d9a13b' }, fringe: { kind: 'knit', color: '#a8302f' }, tassel: { kind: 'knit', color: '#a8302f' }, gold: GOLD, rope: { kind: 'braid', color: '#cdb183' } },
    build(k) {
      const a = k.need('saddle'), g = k.need('girth'), r = a.r, t = r * 0.11, line = over(k, 0.33, 0.84), mid = line[Math.floor(line.length / 2)][2], skin = k.on(a.bone);
      const pad = k.cover('pad', line, { reach: r * 1.15, off: t * 0.4 + puff(k), thick: t, rows: 10, cols: 16, hang: false }), top = Math.max(...pad.map((q) => q[8].y)) + r * 0.03, W = r * 0.76, D = Math.min(r * 1.05, Math.abs(line[0][2] - line[line.length - 1][2]) * 0.5), at = (x: number, y: number, z: number) => new Vector3(x * W, top + y * r, mid + z * D), B = (sink: string, c: Vector3, s: V3, rot?: Matrix4) => box(k.sink(sink), (rot ?? new Matrix4()).clone().setPosition(c), s, skin);
      // the frame on its four blocks, the floor, and a carved edge
      for (const x of [-1, 1]) for (const z of [-0.8, 0.8]) B('dark', at(x * 0.92, -0.04, z), [r * 0.16, r * 0.3, r * 0.22]);
      B('wood', at(0, 0.12, 0), [W * 2.16, r * 0.1, D * 2.14]);
      B('gold', at(0, 0.19, 0), [W * 2.22, r * 0.035, D * 2.2]);
      k.bead('cushion', at(0, 0.29, 0), [W * 0.95, r * 0.13, D * 0.94], skin, { rows: 8, cols: 20, warp: (p) => { const m = Math.max(Math.abs(p.x), Math.abs(p.z)) || 1, l = Math.hypot(p.x, p.z) || 1; p.x *= lerp(1, l / m, 0.85); p.z *= lerp(1, l / m, 0.85); } });
      // corner posts, rails and turned spindles, open in front for the driver's legs
      const post = (x: number, z: number, h: number, w: number, sink = 'wood') => { k.spike(sink, [at(x, 0.14, z), at(x, 0.14 + h / 2, z), at(x, 0.14 + h, z)], r * w, skin, { tip: 0.85, steps: 5, cols: 8 }); };
      for (const x of [-1, 1]) for (const z of [-1, 1]) {
        post(x, z, 1.62, 0.055);
        for (const h of [0.34, 0.78, 1.24]) k.bead('gold', at(x, 0.14 + h, z), r * 0.075, skin, { rows: 5, cols: 8 });
      }
      const rail = (p: Vector3, q: Vector3) => k.cord('wood', [p, p.clone().lerp(q, 0.5), q], r * 0.045, skin, { cols: 6 });
      for (const x of [-1, 1]) { rail(at(x, 0.64, -1), at(x, 0.64, 1)); for (let i = 1; i < 6; i++) k.spike('dark', [at(x, 0.18, i / 3 - 1), at(x, 0.4, i / 3 - 1), at(x, 0.64, i / 3 - 1)], r * 0.032, skin, { tip: 0.9, steps: 3, cols: 6 }); }
      rail(at(-1, 0.64, -1), at(1, 0.64, -1));
      for (let i = 1; i < 5; i++) k.spike('dark', [at(i / 2.5 - 1, 0.18, -1), at(i / 2.5 - 1, 0.4, -1), at(i / 2.5 - 1, 0.64, -1)], r * 0.032, skin, { tip: 0.9, steps: 3, cols: 6 });
      // the canopy: a tent on four corners that swings up to a point, with a scalloped fringe
      const roof = (u: number, v: number, out: Vector3) => { const q = u * Math.PI * 2 + Math.PI / 4, c = Math.cos(q), s = Math.sin(q), sq = 1 / Math.max(Math.abs(c), Math.abs(s)), cor = (sq - 1) / 0.414, w = v * 1.24, y = 1.76 + 0.62 * Math.pow(1 - v, 1.6) + 0.1 * Math.pow(v, 3) * cor * cor + 0.05 * Math.sin(Math.PI * v); out.copy(at(c * sq * w, y, s * sq * w)); };
      sheet(k.sink('canopy'), 8, 32, roof, () => skin, (p) => p.clone().sub(at(0, 1.2, 0)), true);
      const eave = Array.from({ length: 32 }, (_, i) => { const p = new Vector3(); roof(i / 32, 1, p); return p; });
      sweep(k.sink('gold'), eave, r * 0.035, skin, { closed: true, cols: 6 });
      sheet(k.sink('fringe'), 2, 64, (u, v, out) => { roof(u, 1, out); out.y -= v * r * (0.15 + 0.07 * Math.abs(Math.sin(u * Math.PI * 16))); }, () => skin, (p) => new Vector3(p.x, 0, p.z - mid), true);
      for (const i of [0, 8, 16, 24]) tassel(k, eave[i], r * 0.34, skin);
      k.bead('gold', at(0, 2.42, 0), [r * 0.09, r * 0.09, r * 0.09], skin);
      k.spike('gold', [at(0, 2.42, 0), at(0, 2.56, 0), at(0, 2.76, 0)], r * 0.05, skin, { steps: 4 });
      // ropes: two girths
      for (const [z, d] of [[g.at.z - 0.005, 0], [mid - D * 0.72, 0.01]]) { const c = new Vector3(0, g.at.y + d, z), s = k.strap('rope', c, [0, 0, 1], { wide: r * 0.13, thick: r * 0.055, off: t * 0.2 + puff(k), round: true }), n = s.length; for (const i of [Math.round(n * 0.2), n - Math.round(n * 0.2)]) { const p = s[i % n]; k.bead('rope', p.p, r * 0.08, k.trunkAt(p.p), { rows: 6, cols: 8 }); } }
      k.anchor('howdah', { bone: a.bone, at: at(0, 0.42, 0), r: W });
    },
  },
  {
    id: 'elephant-crates', label: 'Pack load', about: 'Two crates on ropes, a barrel, and the tent rolled up on top.', slot: 'back',
    channels: { pad: { kind: 'cloth', color: '#8d8456' }, wood: { kind: 'leather', color: '#b98a52' }, dark: { kind: 'leather', color: '#7a5532' }, roll: { kind: 'stripe', color: '#6f8a7a' }, metal: { kind: 'metal', color: '#8f8c86' }, rope: { kind: 'braid', color: '#d3bb8c' }, gold: GOLD },
    build(k) {
      const a = k.need('saddle'), g = k.need('girth'), r = a.r, line = over(k, 0.26, 0.86), mid = line[Math.floor(line.length / 2)][2], t = r * 0.07, skin = k.on(a.bone), D = Math.abs(line[0][2] - line[line.length - 1][2]) * 0.5;
      const pad = k.cover('pad', line, { reach: r * 1.75, off: t * 0.4 + puff(k), thick: t, rows: 12, cols: 22 }), top = Math.max(...pad.map((q) => q[11].y)), side = Math.max(...pad.map((q) => q[3].x)), len = D * 1.55, high = r * 0.72;
      // a crate on each side: a box of boards with corner posts, hung a little askew
      k.sides((s) => {
        const c = new Vector3(s * (side + r * 0.24), top - r * 0.62, mid + 0.01 * s), turn = new Matrix4().makeRotationZ(s * 0.13).multiply(new Matrix4().makeRotationX(0.03 * s)), B = (sink: string, p: V3, z: V3) => box(k.sink(sink), new Matrix4().makeTranslation(c.x, c.y, c.z).multiply(turn).multiply(new Matrix4().makeTranslation(...p)), z, skin), w = r * 0.44;
        B('dark', [0, 0, 0], [w * 0.92, high * 0.92, len * 0.96]);
        for (let i = -1; i <= 1; i++) for (const x of [-1, 1]) B('wood', [x * w * 0.48, i * high * 0.33, 0], [r * 0.05, high * 0.29, len]);
        for (let i = -1; i <= 1; i++) B('wood', [i * w * 0.33, high * 0.48, 0], [w * 0.3, r * 0.05, len]);
        for (const z of [-1, 1]) { for (const x of [-1, 1]) B('dark', [x * w * 0.5, 0, z * len * 0.42], [r * 0.075, high * 1.03, r * 0.11]); for (let i = -1; i <= 1; i++) B('wood', [0, i * high * 0.33, z * len * 0.49], [w * 0.9, high * 0.29, r * 0.045]); }
        for (const z of [-0.27, 0.27]) { const loop = [[-0.56, 0.52], [0.0, 0.565], [0.56, 0.52], [0.585, 0], [0.56, -0.52], [0, -0.555], [-0.56, -0.52], [-0.585, 0]].map(([x, y]) => new Vector3(x * w, y * high, z * len).applyMatrix4(turn).add(c)); sweep(k.sink('rope'), loop, r * 0.035, skin, { closed: true, cols: 6 }); k.cord('rope', [loop[1], new Vector3(s * r * 0.4, top + r * 0.1, mid + z * len), new Vector3(0, top + r * 0.09, mid + z * len)], r * 0.035, skin, { cols: 6 }); }
      });
      // the roll across the top, a barrel behind it
      const R = r * 0.23, y = top + R * 0.9, zr = mid + D * 0.4;
      for (const [q, rr] of [[0, 1], [0.0, 0.62]]) k.spike('roll', [new Vector3(-r * (0.86 + q), y, zr), new Vector3(0, y + r * 0.03, zr), new Vector3(r * (0.86 + q), y, zr)], R * rr, skin, { tip: 1, steps: 8, cols: 14 });
      for (const x of [-0.5, 0.5]) sweep(k.sink('rope'), Array.from({ length: 14 }, (_, i) => new Vector3(x * r, y + 0.015 * r + Math.cos((i / 14) * Math.PI * 2) * R * 1.07, zr + Math.sin((i / 14) * Math.PI * 2) * R * 1.07)), r * 0.035, skin, { closed: true, cols: 6 });
      const bz = mid - D * 0.38, br = r * 0.32, rows = [[0.01, -1], [0.8, -1], [0.84, -0.96], [0.96, -0.5], [1, 0], [0.96, 0.5], [0.84, 0.96], [0.8, 1], [0.76, 0.9], [0.01, 0.9]] as [number, number][], bm = new Matrix4().makeTranslation(0, top + br * 0.95, bz).multiply(new Matrix4().makeRotationZ(Math.PI / 2 - 0.04)).scale(new Vector3(br, r * 0.46, br));
      lathe(k.sink('dark'), rows, bm, skin, { cols: 18 });
      for (const f of [-0.66, 0.66]) lathe(k.sink('metal'), [[0.91, f - 0.09], [0.965, f - 0.08], [0.97, f + 0.08], [0.91, f + 0.09]].map(([a2, b]) => [a2 * 1.045 * (f > 0 ? 1 : 1), b] as [number, number]), bm, skin, { cols: 18 });
      for (const z of [g.at.z, mid - D * 0.62]) { const s = k.strap('rope', [0, g.at.y, z], [0, 0, 1], { wide: r * 0.12, thick: r * 0.05, off: t * 1.3 + puff(k), round: true }), p = s[Math.round(s.length * 0.4)]; buckle(k, 'gold', p, r * 0.16, new Vector3(0, 1, 0), k.trunkAt(p.p)); }
    },
  },
  {
    id: 'elephant-headcloth', label: 'Forehead cloth', about: 'An embroidered cloth over the forehead with a stone in the middle, a pointed end down the trunk and tassels at the temples.', slot: 'head',
    channels: { cloth: { kind: 'cloth', color: '#a5282e' }, gold: GOLD, stone: { kind: 'plastic', color: '#2f8f83' }, tassel: { kind: 'knit', color: '#e0a83c' } },
    build(k) {
      const brow = drape(k, -34, 118, (v) => (v < 0.45 ? lerp(0.7, 0.86, v / 0.45) : lerp(0.86, 0.16, Math.pow((v - 0.45) / 0.55, 0.85))), 0.007), hs = headOf(k.traits), R = brow.length - 1, C = brow[0].length - 1, skin = brow.map((r) => r.map((q) => k.skinAt(q.p)));
      lay(k, 'cloth', brow, skin, 0);
      const line = (pts: [number, number][], w: number, up: number) => trim(k, 'gold', pts.map(([i, j]) => brow[i][j].p.clone().addScaledVector(brow[i][j].n, up)), w * hs, k.skinAt);
      const edgeOf = (d: number): [number, number][] => [...Array.from({ length: R + 1 - d }, (_, i) => [i, d] as [number, number]), ...Array.from({ length: C + 1 - 2 * d }, (_, j) => [R - d, d + j] as [number, number]), ...Array.from({ length: R + 1 - d }, (_, i) => [R - d - i, C - d] as [number, number])];
      line(edgeOf(0), 0.0042, 0.001);
      line(edgeOf(2), 0.0022, 0.0015);
      line(Array.from({ length: C + 1 }, (_, j) => [0, j] as [number, number]), 0.0042, 0.001);
      const c = brow[Math.round(R * 0.5)][C / 2];
      boss(k, c.p.clone().addScaledVector(c.n, 0.003), c.n, 0.024 * hs, k.skinAt(c.p));
      for (const f of [0.7, 0.84]) { const q = brow[Math.round(R * f)][C / 2]; boss(k, q.p.clone().addScaledVector(q.n, 0.002), q.n, 0.0115 * hs, k.skinAt(q.p)); }
      for (const f of [0.14, 0.3]) for (const j of [C / 2 - 4, C / 2 + 4]) { const q = brow[Math.round(R * f)][j]; boss(k, q.p.clone().addScaledVector(q.n, 0.002), q.n, 0.0115 * hs, k.skinAt(q.p)); }
      for (const [f, z] of [[0.46, 1.5], [0.6, 1], [0.74, 0.9], [0.88, 0.8]]) for (const j of [0, C]) { const q = brow[Math.round(R * f)][j]; tassel(k, q.p.clone().addScaledVector(q.n, 0.004), 0.042 * z * hs, k.on('Head')); }
      const e = brow[R][C / 2]; tassel(k, e.p.clone().addScaledVector(e.n, 0.004), 0.05 * hs, k.skinAt(e.p));
    },
  },
  {
    id: 'elephant-warmask', label: 'War mask', about: 'Plates over the forehead and down the trunk, and blades on the tusks.', slot: 'face',
    channels: { plate: { kind: 'metal', color: '#8d9298' }, brass: { kind: 'metal', color: '#b98f45' }, strap: { kind: 'leather', color: '#5a3322' }, blade: { kind: 'metal', color: '#c9ced2' } },
    build(k) {
      const hs = headOf(k.traits), P = drape(k, -20, 106, (v) => (v < 0.5 ? lerp(0.62, 0.92, v / 0.5) : lerp(0.92, 0.5, (v - 0.5) / 0.5)), 0.012), R = P.length - 1, C = P[0].length - 1, head = k.on('Head'), stiff = P.map((r) => r.map(() => head)), h = k.local('Head', hs);
      lay(k, 'plate', P, stiff, 0);
      lay(k, 'plate', P.map((r) => r.map((q) => ({ p: q.p.clone().addScaledVector(q.n, -0.006), n: q.n }))), stiff, 0);
      const up = (i: number, j: number, d = 0.001) => P[i][j].p.clone().addScaledVector(P[i][j].n, d), rim = [...Array.from({ length: R + 1 }, (_, i) => up(i, 0)), ...Array.from({ length: C }, (_, j) => up(R, j + 1)), ...Array.from({ length: R }, (_, i) => up(R - 1 - i, C)), ...Array.from({ length: C - 1 }, (_, j) => up(0, C - 1 - j))];
      sweep(k.sink('brass'), rim, 0.0055 * hs, head, { closed: true, cols: 6 });
      // a ridge down the middle that ends in a horn over the crown, and rivets
      k.cord('brass', Array.from({ length: R + 1 }, (_, i) => up(i, C / 2, 0.002)), [0.006 * hs, 0.004 * hs], head, { cols: 6 });
      { const q = P[Math.round(R * 0.36)][C / 2]; k.spike('blade', [q.p, q.p.clone().addScaledVector(q.n, 0.03 * hs).add(new Vector3(0, 0.004 * hs, 0)), q.p.clone().addScaledVector(q.n, 0.052 * hs).add(new Vector3(0, 0.022 * hs, 0))], 0.013 * hs, head, { steps: 6 }); boss(k, q.p.clone().addScaledVector(q.n, 0.002), q.n, 0.02 * hs, head, 'brass', 'brass'); }
      for (let i = 1; i < R; i += 2) for (const j of [1, C - 1]) k.bead('brass', up(i, j, 0.001), 0.0045 * hs, head, { rows: 4, cols: 6 });
      // straps round behind the ears and under the jaw
      k.sides((s) => { const a = P[Math.round(R * 0.62)][s > 0 ? C : 0].p, b = P[2][s > 0 ? C : 0].p, on = (x: number, y: number, z: number) => { const q = k.flesh.onto(h(x * s, y, z), true); return q.p.addScaledVector(q.n, 0.003); }; k.cord('strap', [a, on(0.1, -0.03, 0.085), on(0.085, -0.1, 0.04), on(0.03, -0.15, 0.03), on(-0.0, -0.155, 0.03)], [0.0028, 0.009 * hs], head, { cols: 6 }); k.cord('strap', [b, on(0.075, 0.13, 0.03), on(0.05, 0.13, -0.01), on(0, 0.13, -0.02)], [0.0028, 0.009 * hs], head, { cols: 6 }); });
      // lames down the front of the trunk, each on its own joint so that they slide over each other
      const T = TRUNK.map((b) => new Vector3(...k.j(b)));
      for (let i = 2; i < 8; i++) {
        const a = T[i - 1].clone().lerp(T[i], 0.62), b = T[i + 1], skin = k.on(TRUNK[i - 1]), low = k.on(TRUNK[i]), w = trunkWide(i / N) * hs * 1.0 + 0.004, d = b.clone().sub(a), fwd = new Vector3(0, -d.z, d.y).normalize().multiplyScalar(d.y < 0 ? -1 : 1), cap = (v: number, u: number, more: number, out: Vector3) => { const q = lerp(-82, 82, u) * DEG; out.copy(a).addScaledVector(d, v * (1 + 0.16 * Math.cos(q))).addScaledVector(fwd, Math.cos(q) * (w + more + 0.0045 * v)).add(new Vector3(Math.sin(q) * (w + more + 0.0045 * v), 0, 0)); };
        void low;
        sheet(k.sink('plate'), 3, 10, (u, v, out) => cap(v, u, 0, out), () => skin, (p) => p.clone().sub(a));
        trim(k, 'brass', Array.from({ length: 11 }, (_, j) => { const o = new Vector3(); cap(1, j / 10, 0.0008, o); return o; }), 0.0032 * hs, () => skin);
      }
      if (k.b('tusks') > 0.25) {
        const q = tuskOf(k.traits, h);
        k.sides((s) => {
          const M = (p: Vector3) => new Vector3(p.x * s, p.y, p.z), n = 8;
          sweep(k.sink('brass'), Array.from({ length: 5 }, (_, i) => M(q.at(0.62 + i * 0.045))), (f) => q.wide(0.62 + f * 0.18) + 0.0035 * hs, head, { cols: 10, caps: true });
          // a blade that goes on where the tusk ends: flat, broad, and back to a point
          const e = q.at(0.8), d = q.at(1).sub(q.at(0.86)).normalize(), L = 0.13 * hs * Math.min(1.5, 0.6 + 0.4 * k.b('tusks')), pts = Array.from({ length: n + 1 }, (_, i) => { const f = i / n; return M(f < 0.45 ? q.at(0.8 + (0.2 * f) / 0.45) : q.at(1).addScaledVector(d, ((f - 0.45) / 0.55) * L)); });
          void e;
          sweep(k.sink('blade'), pts, (f) => { const w = 0.021 * hs * (f < 0.3 ? 0.7 + f : f < 0.45 ? 1 : Math.max(0.03, 1 - Math.pow((f - 0.45) / 0.55, 1.5))); return [w, w * 0.24]; }, head, { cols: 8, caps: true });
          for (const f of [0.66, 0.74]) k.bead('strap', M(q.at(f)).add(new Vector3(0.0 * s, q.wide(f) + 0.004 * hs, 0)), 0.004 * hs, head, { rows: 4, cols: 6 });
        });
      }
    },
  },
  {
    id: 'elephant-barding', label: 'Scale armour', about: 'Rows of iron scales laced on leather, over the back and down both flanks.', slot: 'body',
    channels: { leather: { kind: 'leather', color: '#6a3b28' }, scale: { kind: 'metal', color: '#878d94' }, brass: { kind: 'metal', color: '#b98f45' }, strap: { kind: 'leather', color: '#40261b' } },
    build(k) {
      const g = k.need('girth'), t = g.r * 0.04, R = 19, C = 34, grid = k.cover('leather', over(k, 0.05, 0.94), { reach: (f) => g.r * (2.15 - 0.25 * Math.sin(Math.PI * f)), off: t + puff(k), thick: t, rows: R, cols: C, hem: 'brass', flare: 0.14 }), last = grid[0].length - 1, half = last / 2;
      for (const s of [1, -1]) for (let j = 1; j < half; j += 1.5) for (let i = 0; i < R; i++) {
        // each scale hangs from the row above and lies over the one below it, every other row half a scale over
        const a = half + s * j, b = Math.min(last, Math.max(0, half + s * (j + 1.75))), odd = Math.round(j / 1.5) % 2 ? 0.5 : 0, z0 = Math.min(R, i + odd), z1 = Math.min(R, i + odd + 0.94);
        if (z1 - z0 < 0.4 || j + 1.75 > half) continue;
        const P = (z: number, c: number) => { const i0 = Math.min(R - 1, Math.floor(z)), j0 = Math.min(last - 1, Math.floor(c)), u = z - i0, v = c - j0; return grid[i0][j0].clone().lerp(grid[i0 + 1][j0], u).lerp(grid[i0][j0 + 1].clone().lerp(grid[i0 + 1][j0 + 1], u), v); };
        const p0 = P(z0, a), p1 = P(z1, a), q0 = P(z0, b), q1 = P(z1, b), n = q0.clone().sub(p0).cross(p1.clone().sub(p0)).normalize();
        if (n.dot(new Vector3(p0.x, p0.y - g.at.y, 0)) < 0) n.negate();
        scale(k, p0, p1, q0, q1, n, t * 0.35, t * 1.35, k.trunkAt(p0.clone().lerp(q1, 0.5)));
      }
      trim(k, 'brass', grid.map((r) => r[half].clone().add(new Vector3(0, t * 0.6, 0))), g.r * 0.045, k.trunkAt);
      for (let i = 1; i < R; i += 3) k.bead('brass', grid[i][half].clone().add(new Vector3(0, t * 1.4, 0)), g.r * 0.075, k.trunkAt(grid[i][half]), { rows: 6, cols: 9 });
      const s = k.strap('strap', g.at, [0, 0, 1], { wide: g.r * 0.15, thick: t, off: t * 3.6 + puff(k) }), b = s[Math.round(s.length * 0.46)];
      buckle(k, 'brass', b, g.r * 0.17, new Vector3(0, 1, 0), k.trunkAt(b.p));
    },
  },
  {
    id: 'elephant-garland', label: 'Marigold garland', about: 'Two ropes of orange and yellow flowers over the shoulders and low on the chest.', slot: 'neck',
    channels: { flower: { kind: 'knit', color: '#ec8a1c' }, flower2: { kind: 'knit', color: '#f2c531' }, leaf: { kind: 'cloth', color: '#4f7f3a' } },
    build(k) {
      const c = k.j('Neck1'), hs = headOf(k.traits);
      for (const [n, tilt, size] of [[0, 0.95, 1], [1, 0.5, 0.86]] as const) {
        // a loop that hangs from the top of the shoulders and swings forward under the throat
        const at = new Vector3(0, c[1] - 0.045, c[2] + 0.005 + 0.012 * n), ring = k.ring(at, new Vector3(0, tilt, 1), 72, 0.0165 * size + puff(k) * 0.8), pts: Vector3[] = [];
        let left = 0;
        for (let i = 0; i < 72; i++) { const p = ring[i], q = ring[(i + 1) % 72], l = p.p.distanceTo(q.p), step = 0.03 * size; while (left < l) { pts.push(p.p.clone().lerp(q.p, left / l)); left += step; } left -= l; }
        pts.forEach((p, i) => { const skin = k.skinAt(p), sag = p.y < at.y ? -0.02 * (1 - Math.abs(p.x) / 0.12) : 0; p.y += Math.min(0, sag); k.bead((i + n) % 5 === 0 ? 'leaf' : (i + n) % 2 ? 'flower' : 'flower2', p, 0.0178 * size * ((i + n) % 5 === 0 ? 0.8 : 1), skin, { rows: 6, cols: 10, warp: (v) => { const a = Math.atan2(v.z, v.x), w = 1 + 0.13 * Math.cos(a * 5); v.x *= w; v.z *= w; v.y *= 0.8; }, turn: [(i * 53) % 90, (i * 97) % 360, 0] }); });
      }
      void hs;
    },
  },
  {
    id: 'elephant-bells', label: 'Ankle bells', about: 'Leather bands with a row of brass bells on every foot.', slot: 'feet',
    channels: { band: { kind: 'leather', color: '#8e2f2b' }, gold: GOLD, dark: { kind: 'leather', color: '#3a2219' } },
    build(k) {
      k.sides((_s, side) => {
        for (const b of ['Hand', 'Foot']) {
          const [x, , z] = k.j(side + (b === 'Hand' ? 'Paw' : 'Toe')), y = 0.1, r = 0.05 * (0.68 + 0.42 * k.b('bulk')), skin = k.on(side + b);
          const s = k.strap('band', [x, y, z - (b === 'Foot' ? 0.006 : 0)], [0, 1, 0], { wide: r * 0.36, thick: r * 0.09, limbs: true, off: r * 0.05, skin: () => skin });
          const n = s.length, step = Math.max(1, Math.round(n / 14));
          for (let i = 0; i < n; i += step) { const p = s[i].p.clone().addScaledVector(s[i].n, r * 0.1).add(new Vector3(0, -r * 0.24, 0)); k.bead('gold', p, r * 0.145, skin, { rows: 6, cols: 8 }); k.bead('dark', p.clone().addScaledVector(s[i].n, r * 0.09).add(new Vector3(0, -r * 0.08, 0)), [r * 0.075, r * 0.03, r * 0.075], skin, { rows: 4, cols: 6 }); }
          for (const e of [-1, 1]) sweep(k.sink('gold'), s.map((q) => q.p.clone().add(new Vector3(0, e * r * 0.17, 0))), r * 0.035, skin, { closed: true, cols: 5 });
        }
      });
    },
  },
  {
    id: 'elephant-tuskrings', label: 'Tusk rings', about: 'Gold bands round the tusks with a knob on each point, joined by a chain.', slot: 'face',
    channels: { gold: GOLD, stone: { kind: 'plastic', color: '#b3322f' } },
    build(k) {
      const hs = headOf(k.traits), h = k.local('Head', hs), q = tuskOf(k.traits, h), head = k.on('Head');
      if (k.b('tusks') < 0.2) return;
      k.sides((s) => {
        const M = (p: Vector3) => new Vector3(p.x * s, p.y, p.z);
        for (const [a, b] of [[0.3, 0.38], [0.42, 0.455], [0.72, 0.78]]) sweep(k.sink('gold'), Array.from({ length: 5 }, (_, i) => M(q.at(lerp(a, b, i / 4)))), (f) => q.wide(lerp(a, b, f)) + (0.0022 + 0.0028 * (Math.abs(f - 0.5) > 0.3 ? 1 : 0.2)) * hs, head, { cols: 12, caps: true });
        const e = q.at(1), d = q.at(1).sub(q.at(0.94)).normalize(), r = q.wide(0.94);
        sweep(k.sink('gold'), [q.at(0.93), q.at(0.97), e].map(M), (f) => q.wide(0.93 + 0.07 * f) + 0.003 * hs, head, { cols: 10, caps: true });
        k.bead('gold', M(e.addScaledVector(d, r * 0.9)), r * 1.55, head);
        for (let i = 0; i < 6; i++) { const f = 0.34, c = q.at(f), a = (i / 6) * Math.PI * 2, t = q.at(0.36).sub(q.at(0.32)).normalize(), x = new Vector3(1, 0, 0).addScaledVector(t, -t.x).normalize(), y = new Vector3().crossVectors(t, x); k.bead('stone', M(c.addScaledVector(x, Math.cos(a) * (q.wide(f) + 0.0035 * hs)).addScaledVector(y, Math.sin(a) * (q.wide(f) + 0.0035 * hs))), 0.0042 * hs, head, { rows: 4, cols: 6 }); }
      });
    },
  },
];
/** A place on the front of the head: rays from inside it, `from` to `to` degrees over the crown (0 up, 90 ahead), `wide` of the forehead's width. The skin's place `off` out. */
function drape(k: Kit, from: number, to: number, wide: (v: number) => number, off: number): { p: Vector3; n: Vector3 }[][] {
  const hs = headOf(k.traits), h = k.local('Head', hs), rows = 18, cols = 14, c = h(0, 0.02, 0.095), W = 0.082 * hs;
  return Array.from({ length: rows + 1 }, (_, i) => {
    const v = i / rows, a = lerp(from, to, v) * DEG;
    return Array.from({ length: cols + 1 }, (_, j) => {
      const u = (j / cols) * 2 - 1, x = u * wide(v) * W, p = k.flesh.hit([x * 0.8, c[1], c[2]], [x * 0.2 / (0.1 * hs), Math.cos(a), Math.sin(a)], 1, false) ?? new Vector3(x, c[1], c[2] + 0.1), n = k.flesh.normal(p.x, p.y, p.z, new Vector3(), undefined, false, 0.006);
      return { p: p.addScaledVector(n, off), n };
    });
  });
}
/** A sheet through a grid of places. */
function lay(k: Kit, sink: string, g: { p: Vector3; n: Vector3 }[][], skins: import('../../core/bones').Skin[][], up: number): void {
  const R = g.length, C = g[0].length, P = new Float32Array(R * C * 3), H = new Float32Array(P.length);
  g.forEach((r, i) => r.forEach((q, j) => { const n = (i * C + j) * 3; P.set([q.p.x + q.n.x * up, q.p.y + q.n.y * up, q.p.z + q.n.z * up], n); H.set([q.n.x, q.n.y, q.n.z], n); }));
  addGrid(k.sink(sink), R, C, P, (i, j) => skins[i][j], { hint: H });
}
/** One scale of iron: held flat at its upper edge (p), standing off a little at its lower one (q), with a raised middle. */
function scale(k: Kit, p0: Vector3, p1: Vector3, q0: Vector3, q1: Vector3, n: Vector3, lo: number, hi: number, skin: import('../../core/bones').Skin): void {
  const P = new Float32Array(4 * 5 * 3), H = new Float32Array(P.length);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 5; j++) {
    const v = i / 3, u = j / 4, tuck = v > 0.9 ? 0.22 : 0, end = v * (1 - 0.16 * Math.pow(Math.abs(u * 2 - 1), 2.2)), a = p0.clone().lerp(p1, lerp(0.02, 0.98, u)), b = q0.clone().lerp(q1, lerp(0.02, 0.98, u)), at = a.lerp(b, end).addScaledVector(n, lerp(lo, hi, v) - tuck * hi + hi * 0.5 * (1 - Math.abs(u * 2 - 1)) * (0.4 + 0.6 * v)), o = (i * 5 + j) * 3;
    P.set([at.x, at.y, at.z], o);
    H.set([n.x, n.y, n.z], o);
  }
  addGrid(k.sink('scale'), 4, 5, P, () => skin, { hint: H });
}

registerSpecies({
  id: 'elephant',
  label: 'Elephant',
  about: 'The biggest on land: columns for legs, sails for ears, and a hand on its nose.',
  group: 'savanna',
  plan: 'quadruped',
  scale: 4.4,
  sliders: {
    legs: { label: 'Legs', min: 0.7, max: 1.3 },
    long: { label: 'Length', min: 0.8, max: 1.25 },
    bulk: { label: 'Bulk', min: 0.75, max: 1.3 },
    head: { label: 'Head', min: 0.8, max: 1.35 },
    nose: { label: 'Trunk', min: 0.7, max: 1.35 },
    ears: { label: 'Ears', min: 0.6, max: 1.4 },
    tusks: { label: 'Tusks', min: 0, max: 2.2 },
    tail: { label: 'Tail', min: 0.6, max: 1.4 },
    folds: { label: 'Folds', min: 0, max: 1.8 },
    hair: { label: 'Hair', min: 0, max: 1.5, def: 0 },
  },
  options: {
    ears: { label: 'Ears', values: ['broad', 'small', 'tiny'] },
    head: { label: 'Head', values: ['sloping', 'domed', 'peaked'] },
    back: { label: 'Back', values: ['saddle', 'arched', 'sloping'] },
    tusks: { label: 'Tusks', values: ['curved', 'straight', 'spiral'] },
  },
  patterns: ['plain', 'dusty', 'freckled', 'muddy', 'painted'],
  colors: { coat: '#8d8780', dark: '#5f5a57', light: '#aaa39a', earIn: '#a08f86', pink: '#b99c94', dust: '#98755f', paint: '#c2352c', paint2: '#e9b13a', paint3: '#f4efe2', eyes: '#8a5a24', tusk: '#efe4c8', nail: '#c4b494', hair: '#3b312b', hairLight: '#a8714a', mouth: '#33201f' },
  breeds: {
    african: { label: 'African', about: 'Ears like sails, a hollow back, and tusks on bull and cow.' },
    asian: { label: 'Asian', about: 'Two domes on its forehead, a round back, small ears, and pink freckles where the grey has gone.', size: 0.84, body: { bulk: 1.08, legs: 0.9, tusks: 0.75, long: 1.03 }, options: { ears: 'small', head: 'domed', back: 'arched' }, pattern: 'freckled', colors: { coat: '#7f7a78', dark: '#4f4a4b', light: '#a09894', earIn: '#968480', eyes: '#9a6a2c' } },
    calf: { label: 'Calf', about: 'Knee-high to its mother, fuzzy on top, and not yet sure what the trunk is for.', size: 0.37, body: { head: 1.28, legs: 0.86, long: 0.84, bulk: 0.92, tusks: 0, nose: 0.86, ears: 0.92, folds: 1.5, hair: 0.3, tail: 0.9 }, colors: { coat: '#94867c', dark: '#64564f', light: '#b8a798', earIn: '#b39788' }, manner: { tempo: 1.35, wag: 16, wagRate: 0.8 } },
    desert: { label: 'Desert', about: 'Long in the leg and lean, red with the dust it bathes in.', size: 0.97, body: { legs: 1.18, bulk: 0.8, tusks: 0.55, ears: 1.08, folds: 1.4, nose: 1.04, long: 0.95 }, pattern: 'dusty', colors: { coat: '#9b8c7e', dark: '#65564b', light: '#bdab97', dust: '#9c7159', earIn: '#ad917f' } },
    mammoth: { label: 'Mammoth', about: 'A hill of brown hair with tusks that go round in a curl.', size: 0.98, body: { hair: 1.15, tusks: 2.05, head: 1.12, bulk: 1.12, legs: 0.95, ears: 0.9, tail: 0.62, folds: 0.5 }, options: { ears: 'tiny', head: 'peaked', back: 'sloping', tusks: 'spiral' }, colors: { coat: '#6d452b', dark: '#33201a', light: '#8a5a38', earIn: '#7a5746', hair: '#38211a', hairLight: '#a86f42', tusk: '#e9dab4', eyes: '#7a4a1e', nail: '#8f8270' }, manner: { neck: -4 } },
    festival: { label: 'White festival elephant', about: 'Pale as milk tea and painted from the forehead to the toes for the procession.', size: 0.86, body: { bulk: 1.1, legs: 0.92, tusks: 1.25, long: 1.02 }, options: { ears: 'small', head: 'domed', back: 'arched' }, pattern: 'painted', colors: { coat: '#cdb8aa', dark: '#957c72', light: '#e6d6c8', earIn: '#dcb4a6', pink: '#dcb7aa', eyes: '#6f8aa0', nail: '#f0e2c4' } },
    straighttusk: { label: 'Straight-tusked', about: 'The giant of the old woods, a crest across its forehead and tusks like lances.', size: 1.22, body: { tusks: 2.0, head: 1.2, legs: 1.08, bulk: 1.04, ears: 1.25, folds: 1.2 }, options: { ears: 'small', head: 'domed', back: 'arched', tusks: 'straight' }, pattern: 'muddy', colors: { coat: '#6d6460', dark: '#443c3a', light: '#8f847c', dust: '#7d5c40', earIn: '#837069' } },
    dwarf: { label: 'Island dwarf', about: 'Shrunk by ten thousand years on an island, to the size of a pony.', size: 0.34, body: { head: 1.22, legs: 0.76, bulk: 1.2, long: 0.92, ears: 1.2, tusks: 0.95, nose: 0.95, folds: 0.7 }, options: { ears: 'small', head: 'peaked', back: 'arched', tusks: 'straight' }, colors: { coat: '#8b7f86', dark: '#574c55', light: '#aca0a3', earIn: '#b08f92' }, manner: { tempo: 1.15, wag: 14, wagRate: 0.7 } },
  },
  jawOpen: 8,
  channels: { tusk: { kind: 'plastic', color: 'tusk' }, nail: { kind: 'leather', color: 'nail' }, hair: { kind: 'hair', color: 'hair' } },
  fur: null,
  manner: { neck: 0, head: 0, tail: 0, tailRun: 30, wag: 9, wagRate: 0.35, tempo: 0.85 },
  gaits: GOING,
  clips: CLIPS,
  wear: WEAR,

  skeleton(t) {
    const j = jointsOf(t), s = quadruped(j), hs = headOf(t), at = s.j('Head'), h = (x: number, y: number, z: number): V3 => [at[0] + x * hs, at[1] + y * hs, at[2] + z * hs];
    // (the trunk is a hand with ten joints; the foot of an ear hangs and swings by itself)
    trunkLine(trunkRoot(h), t.body.nose).slice(0, N).forEach((p, i) => s.bone(TRUNK[i], i ? TRUNK[i - 1] : 'Head', p));
    const e = s.j('LeftEar'), big = t.body.ears * hs * (t.options.ears === 'broad' ? 1 : 0.6);
    s.pair('EarLow', 'Ear', [e[0] + 0.05 * big, e[1] - 0.1 * big, e[2] - 0.065 * big]);
    return s;
  },

  flesh(k) {
    const f = k.flesh, w = k.b('bulk'), hs = headOf(k.traits), h = k.local('Head', hs), back = k.opt('back'), dome = k.opt('head'), fold = k.b('folds'), tusks = k.b('tusks');
    f.cell = 0.0132;
    const [, by, bz] = k.j('Body'), [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest');
    // the back's own line: hollow in the middle, round as a loaf, or falling from a hump over the shoulders
    const [b0, b1, b2, b3] = back === 'arched' ? [0.0, 0.035, 0.03, 0.0] : back === 'sloping' ? [0.0, 0.012, 0.05, 0.075] : [0.02, -0.022, -0.012, 0.02];
    f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.055, keys: [
      { p: [0, hy - 0.05, hz - 0.135], r: [0.075 * w, 0.095] },
      { p: [0, hy - 0.05, hz - 0.03], r: [0.14 * w, 0.165 + b0, 0.18] },
      { p: [0, by - 0.085, bz - 0.1], r: [0.172 * w, 0.17 + b1, 0.205 * w + 0.012] },
      { p: [0, by - 0.085, bz + 0.05], r: [0.174 * w, 0.17 + b2, 0.19 * w + 0.02] },
      { p: [0, cy - 0.06, cz + 0.09], r: [0.152 * w, 0.165 + b3, 0.185 * w] },
      { p: [0, cy - 0.07, cz + 0.2], r: [0.1 * w, 0.13 + b3 * 0.6, 0.14 * w] },
    ] });
    // under the skin: the ridge of the back, the blade of the shoulder, the hip bone and the hollow before it, ribs, the fold along the belly
    const topY = (z: number, u: number) => (z > cz ? cy - 0.06 + 0.165 : lerp(hy - 0.05 + 0.165, by + 0.085, clamp((z - hz) / (bz - hz), 0, 1))) - u;
    f.crease([[0, topY(hz - 0.09, 0.03), hz - 0.11], [0, topY(hz, 0) + b0, hz], [0, by + 0.085 + b1, bz - 0.1], [0, by + 0.085 + b2, bz + 0.05], [0, cy + 0.105 + b3, cz + 0.08]], 0.02, -0.008 * (0.5 + 0.5 * fold));
    f.both(() => {
      const [sx, sy, uz] = k.j('LeftUpperArm'), [, ey, ez] = k.j('LeftForearm'), [hx, , ] = k.j('LeftThigh'), [, ky, kz] = k.j('LeftShin');
      f.ball({ part: 'trunk', at: [sx * 1.12 * w, sy + 0.14, uz - 0.055], r: [0.045 * w, 0.115, 0.06], turn: [-14, 0, 0], k: 0.05 });
      f.ball({ part: 'trunk', at: [hx * 0.98 * w, hy + 0.045 + b0 * 0.5, hz - 0.01], r: [0.045 * w, 0.045, 0.07], turn: [24, 0, 0], k: 0.05 });
      f.crease([[sx * 0.9 * w, sy + 0.24 + b3, uz - 0.1], [sx * 1.5 * w, sy + 0.12, uz - 0.125], [sx * 1.6 * w, sy, uz - 0.12], [sx * 1.45, ey + 0.03, ez - 0.075]], 0.024, 0.0075);
      f.crease([[hx * 1.2 * w, hy + 0.05, hz + 0.075], [hx * 1.6 * w, hy - 0.05, hz + 0.095], [hx * 1.7 * w, ky + 0.13, kz + 0.105], [hx * 1.45, ky + 0.02, kz + 0.07]], 0.022, 0.012);
      f.crease([[sx * 1.55 * w, ey + 0.035, ez - 0.09], [0.168 * w, by - 0.245 * w, bz + 0.04], [0.165 * w, by - 0.255 * w, bz - 0.06], [hx * 1.6 * w, ky + 0.07, kz + 0.085]], 0.012, 0.0055 * fold);
      for (let i = 0; i < 4; i++) { const z = bz + 0.085 - 0.052 * i; f.crease([[0.13 * w, by + 0.01, z + 0.012], [0.172 * w, by - 0.075, z], [0.165 * w, by - 0.17, z - 0.026]], 0.011, 0.0035 * (0.6 + 0.4 * fold)); }
      // the breeches: skin that hangs in folds behind the thigh
      for (let i = 0; i < 3; i++) f.crease([[hx * (0.75 + 0.2 * i) * w, hy - 0.05 - 0.035 * i, hz - 0.13 + 0.012 * i], [hx * (1.25 + 0.2 * i) * w, hy - 0.13 - 0.04 * i, hz - 0.1 + 0.03 * i], [hx * (1.5 + 0.06 * i) * w, hy - 0.215 - 0.03 * i, hz - 0.045 + 0.04 * i]], 0.0095, 0.0052 * fold);
    });
    const n1 = k.j('Neck1'), n2 = k.j('Neck2');
    f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Head'], k: 0.05, keys: [
      { p: [0, n1[1] - 0.045, n1[2] - 0.05], r: [0.115 * w, 0.13 + b3 * 0.5, 0.14] },
      { p: [0, n2[1] - 0.035, n2[2] - 0.01], r: [0.098 * w, 0.115, 0.115] },
      { p: h(0, 0, 0.03), r: [0.09 * hs, 0.1 * hs, 0.1 * hs] },
    ] });

    // the head: a high skull, hollow temples, heavy cheeks, and the sheaths of the tusks beside the root of the trunk
    f.ball({ part: 'head', bone: 'Head', at: h(0, 0.045, 0.075), r: [0.098 * hs, 0.112 * hs, 0.105 * hs], k: 0.04 * hs });
    f.ball({ part: 'head', bone: 'Head', at: h(0, 0.02, 0.135), r: [0.078 * hs, 0.1 * hs, 0.075 * hs], turn: [-12, 0, 0], k: 0.04 * hs });
    if (dome === 'domed') f.both(() => f.ball({ part: 'head', bone: 'Head', at: h(0.044, 0.128, 0.085), r: [0.05 * hs, 0.052 * hs, 0.07 * hs], k: 0.028 * hs }));
    if (dome === 'peaked') f.ball({ part: 'head', bone: 'Head', at: h(0, 0.128, 0.075), r: [0.058 * hs, 0.062 * hs, 0.075 * hs], turn: [-10, 0, 0], k: 0.05 * hs });
    f.both(() => {
      f.ball({ part: 'head', bone: 'Head', at: h(0.05, -0.058, 0.075), r: [0.05 * hs, 0.066 * hs, 0.07 * hs], k: 0.035 * hs });
      f.ball({ part: 'head', bone: 'Head', at: h(0.066, 0.03, 0.128), r: [0.028 * hs, 0.018 * hs, 0.036 * hs], turn: [18, 0, 0], k: 0.02 * hs });
      const tw = 0.7 + 0.3 * Math.min(1.4, tusks);
      f.tube({ part: 'head', bones: ['Head'], k: 0.026 * hs, keys: [{ p: h(0.05, 0.0, 0.14), r: 0.03 * hs * tw }, { p: h(0.06, -0.055, 0.168), r: 0.033 * hs * tw }, { p: h(0.066, -0.1, 0.188), r: 0.028 * hs * tw }] });
      // the temple, and the hollow over the eye
      f.crease([h(0.095, 0.095, 0.075), h(0.092, 0.055, 0.1), h(0.09, 0.03, 0.095)], 0.02 * hs, 0.009 * hs);
      f.dig({ cut: 'socket', at: h(0.098, -0.008, 0.1275), r: 0.0165 * hs, k: 0.01 * hs });
    });
    // the lower lip: a spout under the root of the trunk
    f.limb('jaw', 0.03 * hs, () => f.tube({ part: 'jaw', bones: ['Jaw'], k: 0.03 * hs, keys: [
      { p: h(0, -0.108, 0.045), r: [0.062 * hs, 0.045 * hs] },
      { p: h(0, -0.14, 0.1), r: [0.048 * hs, 0.036 * hs] },
      { p: h(0, -0.168, 0.143), r: [0.024 * hs, 0.022 * hs] },
    ] }));
    f.mouth({ corner: h(0, -0.092, 0.072), tip: h(0, -0.113, 0.106), open: 8, gap: 0.008 * hs, sag: -0.008 * hs });

    // the trunk
    const T = TRUNK.map((b) => k.j(b)), end = tipOf(k.skel), all = [...T, end], thick = hs * (0.9 + 0.1 * k.b('nose'));
    f.limb('nose', 0.05 * hs, () => {
      f.tube({ part: 'nose', bones: ['Head', ...TRUNK], k: 0.02, e: 2.3, cap: 0.5, keys: [
        { p: h(0, 0.045, 0.165), r: [0.05 * hs, 0.05 * hs, 0.05 * hs] },
        // (every other joint is enough for its line)
        ...all.map((p, i) => { const r = trunkWide(i / N) * thick; return { p, r: [r, r * 0.98, r * 0.86] as [number, number, number] }; }).filter((_, i) => i % 2 === 0),
      ] });
      // its two fingers
      const d = new Vector3(...end).sub(new Vector3(...T[N - 1])).normalize(), ahead = new Vector3(0, -d.z, d.y).multiplyScalar(d.y < 0 ? -1 : 1), at = (a: number, b: number): V3 => { const v = new Vector3(...end).addScaledVector(ahead, a * thick).addScaledVector(d, b * thick); return [0, v.y, v.z]; };
      f.ball({ part: 'nose', bone: TRUNK[N - 1], at: at(0.015, 0.014), r: [0.011 * thick, 0.017 * thick, 0.009 * thick], k: 0.01 });
      if (k.opt('ears') === 'broad') f.ball({ part: 'nose', bone: TRUNK[N - 1], at: at(-0.014, 0.01), r: [0.011 * thick, 0.014 * thick, 0.008 * thick], k: 0.01 });
      f.both(() => f.dig({ cut: 'nostril', at: [0.0085 * thick, at(0, 0.012)[1], at(0, 0.012)[2]], r: 0.0062 * thick, k: 0.003 }));
    });
    // rings all the way down it, closer together towards the tip
    const c = curve(all.map((p) => new Vector3(...p))), line = Array.from({ length: 33 }, (_, i) => c(i / 32)), top = all[0], x1 = 0.09 * hs, deep = 0.0042 * (0.5 + 0.5 * fold);
    f.relief((x, y, z) => {
      if (x > x1 || x < -x1 || z < top[2] - 0.1 * hs || y > top[1] + 0.05 * hs) return 0;
      let m = Infinity, at = 0;
      for (let i = 0; i < 32; i++) { const a = line[i], b = line[i + 1], dy = b.y - a.y, dz = b.z - a.z, t = clamp(((y - a.y) * dy + (z - a.z) * dz) / (dy * dy + dz * dz), 0, 1), e = Math.hypot(y - a.y - dy * t, z - a.z - dz * t); if (e < m) (m = e), (at = (i + t) / 32); }
      if (m > 0.075 * hs) return 0;
      const s = Math.abs(Math.sin(Math.PI * ringAt(at, x)));
      return -deep * Math.pow(1 - s, 1.7) * smoothstep(0.02, 0.2, at) * smoothstep(0.075, 0.062, m / hs) * (1.15 - 0.55 * at) * (z < top[2] - 0.055 * hs ? 0 : 1);
    }, 0.0045);

    // the legs: columns, baggy at the knee, on round pads
    f.both(() => {
      const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j)), t = 0.68 + 0.42 * w;
      f.limb('fore', 0.045, () => {
        f.tube({ part: 'foreleg', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], side: [1, 0, 0], k: 0.02, keys: [
          { p: [sh[0] * 0.78, sh[1] + 0.13, sh[2] - 0.055], r: [0.055 * w, 0.085] },
          { p: [sh[0] * 0.96, sh[1] + 0.02, sh[2] - 0.03], r: [0.068 * w, 0.085] },
          { p: [el[0], el[1] + 0.005, el[2] + 0.012], r: [0.06 * t, 0.068] },
          { p: [el[0], lerp(el[1], wr[1], 0.55), lerp(el[2], wr[2], 0.55) + 0.006], r: [0.05 * t, 0.052] },
          { p: [wr[0], wr[1], wr[2] + 0.004], r: [0.05 * t, 0.053, 0.048] },
          { p: [ba[0], ba[1] + 0.04, ba[2] - 0.002], r: 0.052 * t },
        ] });
        pad(f, ba, 'LeftPaw', 0.062 * t, 0.066 * t);
      });
      f.limb('hind', 0.05, () => {
        f.tube({ part: 'hindleg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.02, keys: [
          { p: [hp[0] * 0.78, hp[1] + 0.035, hp[2] + 0.0], r: [0.07 * w, 0.115] },
          { p: [hp[0] * 0.98, lerp(hp[1], kn[1], 0.5), lerp(hp[2], kn[2], 0.5) - 0.012], r: [0.066 * w, 0.09] },
          { p: [kn[0], kn[1], kn[2] - 0.01], r: [0.054 * t, 0.064] },
          { p: [ho[0], lerp(kn[1], ho[1], 0.55), lerp(kn[2], ho[2], 0.55)], r: [0.046 * t, 0.05] },
          { p: [ho[0], ho[1], ho[2] + 0.008], r: [0.044 * t, 0.048] },
          { p: [bt[0], bt[1] + 0.035, bt[2]], r: 0.046 * t },
        ] });
        pad(f, bt, 'LeftToe', 0.055 * t, 0.06 * t);
      });
      // stockings that have slipped: folds across the front of the knees and round the ankles
      const fold1 = (x: number, y: number, z: number, r: number, from: number, to: number, dip: number, d: number) => f.crease(Array.from({ length: 6 }, (_, i) => { const a = lerp(from, to, i / 5) * DEG; return [x + Math.sin(a) * r, y - dip * Math.cos(a), z + Math.cos(a) * r] as V3; }), 0.0085, d * fold);
      [0.036, 0.013, -0.011, -0.034].forEach((d, i) => fold1(wr[0], wr[1] + d, wr[2], 0.054 * t, -75 + 8 * i, 80 - 6 * i, 0.006, 0.0042));
      [0.045, 0.02, -0.006].forEach((d, i) => fold1(kn[0], kn[1] + d, kn[2] - 0.006, 0.062 * t, -70, 84 - 9 * i, 0.012, 0.0046));
      fold1(el[0], el[1] + 0.015, el[2] + 0.01, 0.066 * t, -50, 85, 0.02, 0.004);
      fold1(ba[0], 0.072, ba[2], 0.053 * t, -110, 110, 0.004, 0.0048);
      fold1(bt[0], 0.068, bt[2], 0.048 * t, -110, 110, 0.004, 0.0048);
    });
    f.finer('y', 0, 0.06, 1.35);
    f.finer('z', h(0, 0, 0.05)[2], Math.max(end[2], h(0, 0, 0.26)[2]) + 0.03, 1.65);

    const tail = k.skel.roles.tail, te = k.j(tail[tail.length - 1]);
    f.limb('tail', 0.025, () => f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.02, keys: [
      { p: [0, k.j(tail[0])[1] + 0.0, k.j(tail[0])[2] + 0.05], r: 0.03 },
      ...tail.map((b, i) => ({ p: k.j(b), r: 0.022 - 0.003 * i })),
      { p: [0, te[1] - 0.07 * k.b('tail'), te[2] + 0.005], r: 0.008 },
    ] }));
    },

  paint(p, c, t) {
    const m = mapOf(t), pat = t.pattern, ear = p.on === 'ear' || p.on === 'earIn', leg = p.part === 'foreleg' || p.part === 'hindleg' || p.part === 'pad', nose = p.part === 'nose', hair = t.body.hair, seed = t.seed;
    p.set(c.coat);
    if (!leg && !ear) p.mix(c.light, 0.45 * p.under(-28, 26));
    if (nose) p.mix(c.light, 0.35 * p.under(-20, 40));
    // big soft-edged areas a tone apart, as a wash that has dried
    if (!nose && p.part !== 'head') p.mix(c.dark, 0.14 * edge(blot(p, 0.2, seed + 2), 0.57, 0.06)).mix(c.light, 0.18 * edge(blot(p, 0.17, seed + 9), 0.6, 0.06));
    if (p.part === 'pad' && p.y < 0.012) p.mix(c.dark, 0.8);
    let v = 0, a = 0, b = 0;
    if (ear) {
      [a, b] = m.ear(p.x, p.y, p.z);
      v = m.out(a, b);
      if (p.on === 'earIn') p.set(c.earIn).mix(c.coat, 0.25);
      p.mix(c.dark, 0.35 * edge(v, 0.93, 0.05));
    }
    if (pat === 'freckled' || pat === 'painted') {
      // where the grey has gone out of the skin: the edges of the ears, the trunk, the forehead, the throat
      const bias = ear ? 0.5 * edge(v, 0.5, 0.9) - 0.05 : nose ? 0.2 - 0.16 * Math.abs(p.s - 0.35) : p.part === 'head' || p.part === 'jaw' ? 0.13 : p.part === 'neck' ? 0.05 * p.under(0, 60) : -0.1;
      const f = blot(p, 0.05, seed + 3) + bias;
      p.mix(c.pink, 0.85 * edge(f, 0.62, 0.05));
      if (f > 0.45) p.mix(c.pink, 0.75 * spots(p, 0.017, 0.24, seed)).mix(c.dark, f > 0.62 ? 0.6 * spots(p, 0.019, 0.2, seed + 5) : 0);
    }
    if (pat === 'dusty') {
      const up = p.ny * 0.5 + (ear ? 0.35 * v - 0.1 : 0) + (p.y - 0.45) * 0.8 + (blot(p, 0.15, seed + 4) - 0.5) * 2.1;
      p.mix(c.dust, 0.62 * edge(up, 0.32, 0.12)).mix(c.dust, 0.35 * edge(up, 0.62, 0.05)).mix(c.dust, leg ? 0.6 * (1 - edge(p.y + (cloud(p.x, p.y, p.z, 0.06, seed) - 0.5) * 0.12, 0.06, 0.03)) : 0);
    }
    if (pat === 'muddy') {
      const y = p.y + (cloud(p.x, 0, p.z, 0.09, seed) - 0.5) * 0.3 + (noise(p.x, p.y * 0.25, p.z, 0.028, seed + 1) - 0.5) * 0.09, wet = 1 - edge(y, m.belly + 0.02, 0.012);
      p.mix(c.dust, 0.5 * (1 - edge(y, m.belly + 0.06, 0.03))).mix([c.dust[0] * 0.55, c.dust[1] * 0.55, c.dust[2] * 0.55], 0.85 * wet).mix(c.dust, 0.7 * spots(p, 0.06, 0.13, seed + 2) * (1 - wet));
    }
    // the pen: folds round the trunk and the legs, and the net of cracks, thick and thin and broken off
    const pen = 0.62 * (0.4 + 0.6 * t.body.folds) * (hair > 0.5 ? 0.3 : 1), thin = noise(p.x, p.y, p.z, 0.05, 21);
    if (nose && !p.on) { const r = ringAt(m.along(p.y, p.z), p.x), f = Math.abs(r - Math.round(r)), g = Math.abs(r + 0.5 - Math.round(r + 0.5)); p.mix(c.dark, pen * edge(r, 0.35, 0.3) * Math.max(1 - edge(f, 0.06 + 0.1 * thin, 0.05), 0.75 * (1 - edge(g, 0.1 * noise(p.x, p.y, p.z, 0.03, 4), 0.05)))); }
    if (!p.on && !nose) {
      const flat = leg ? 2.4 : 1, q = cells(p.x + (thin - 0.5) * 0.02, p.y * flat, p.z, leg ? 0.034 : 0.0235, 3, 1), crack = 1 - edge(q.d2 - q.d, 0.01 + 0.13 * thin * thin, 0.06);
      p.mix(c.dark, pen * 0.62 * crack * edge(cloud(p.x, p.y, p.z, 0.16, 5), leg ? 0.4 : 0.47, 0.08));
      if (leg) p.mix(c.dark, pen * stripes(p, p.y, 0.021, 0.13 * edge(noise(p.x * 2, p.y, p.z * 2, 0.05, 8), 0.45, 0.2), 0.7, 5, 0.1));
      // rings round the eye
      const d = Math.hypot(Math.abs(p.x) - m.eye[0], (p.y - m.eye[1]) * 1.15, p.z - m.eye[2]) / m.hs;
      if (d < 0.058) p.mix(c.dark, pen * (1 - edge(Math.abs((((d + 0.006 * thin) / 0.0115) % 1) - 0.5) * 2, 0.3 * thin, 0.12)) * edge(d, 0.024, 0.004) * edge(noise(p.x, p.y, p.z, 0.022, 6) + (p.y < m.eye[1] ? 0.2 : -0.05), 0.5, 0.1));
    }
    if (!p.on && (p.part === 'head' || p.part === 'jaw')) {
      // the lips, painted a little wider than the mouth is cut, so that their edge is drawn and not left to the mesh
      const y = (p.y - m.head[1]) / m.hs, z = (p.z - m.head[2]) / m.hs, off = Math.abs(y + 0.092 + 0.62 * (z - 0.072) + 0.004) / 1.18;
      p.mix(c.mouth, 0.95 * edge(z, 0.055, 0.012) * (1 - edge(off, (0.0138 + 0.05 * Math.max(0, z - 0.075)) * edge(z, 0.058, 0.03), 0.003)));
    }
    if (p.on === 'ear') p.mix(c.dark, 0.5 * (1 - edge(Math.abs(Math.sin(Math.atan2(b, a) * 5.5 + 3 * v * v * 0.4)), 0.1 * (1.3 - v), 0.08)) * edge(v, 0.12, 0.1));
    if (pat === 'painted') festival(p, c, m, ear, a, b, v);
    if (hair > 0.4 && !ear) {
      const s1 = strokes(p, 0.09, 0.013, 0.6, 1), s2 = strokes(p, 0.08, 0.017, 0.35, 7);
      p.mix(c.hairLight, 0.5 * s2).mix(c.hair, 0.6 * s1 + (p.part === 'trunk' ? 0.35 * p.under(-10, 40) : 0));
    }
    if (p.on === 'hairLock') p.set(c.coat).mix(c.hair, edge(noise(p.x, p.y, p.z, 0.05, 3), 0.45, 0.1) * 0.6).mix(c.hairLight, 0.55 * edge(noise(p.x, p.y, p.z, 0.04, 9), 0.62, 0.06));
  },

  under: { body: { hair: 0 } },
  parts(k) {
    const hs = headOf(k.traits), h = k.local('Head', hs), head = k.on('Head'), tusks = k.b('tusks'), t = 0.68 + 0.42 * k.b('bulk');
    k.eye({ at: h(0.0965, -0.008, 0.1285), r: 0.0175 * hs, dir: [1, 0.02, 0.62], iris: 0.74, pupil: 0.5, lid: 22, slant: -10 });
    sails(k);
    k.cord('tongue', [h(0, -0.1, 0.06), h(0, -0.108, 0.09), h(0, -0.128, 0.126)], [0.007 * hs, 0.021 * hs], k.on('Jaw'));
    if (tusks > 0.02) { const q = tuskOf(k.traits, h); k.sides((s) => k.spike('tusk', q.line.map(([x, y, z]) => [x * s, y, z] as V3), q.r, head, { tip: q.tip, steps: 14, cols: k.n(10) })); }
    for (const [bone, n, r] of [['Paw', 5, 0.066], ['Toe', 4, 0.06]] as const) nails(k, bone, n, r * t);
    // the end of the tail: two rows of wire
    const tail = k.skel.roles.tail, l = tail[tail.length - 1], [, ty, tz] = k.j(l), len = 0.075 * k.b('tail');
    for (let i = 0; i < 11; i++) { const v = i / 10, y = ty - (0.01 + 0.06 * v) * k.b('tail'); for (const s of [1, -1]) k.lock([0.006 * s, y, tz + 0.004], [0.32 * s, -1, i % 2 ? 0.25 : -0.3], { len: len * (0.8 + 0.3 * ((i * 7) % 3)), wide: 0.0085, thick: 0.6, sink: 'hair', skin: k.on(l), points: 3 }); }
    fleece(k);
    // places: the end of the trunk and what it winds round, the rider behind the ears, a bird's perch
    const end = tipOf(k.skel), t8 = k.j('Trunk8'), on = (y: number, z: number) => k.flesh.hit([0, y, z], [0, 1, 0], 2, true) ?? new Vector3(0, y + 0.15, z), [, ny, nz] = k.j('Neck1');
    k.anchor('trunkTip', { bone: 'Trunk10', at: end, up: [0, 0, 1], ahead: [0, -1, 0], r: 0.025 * hs });
    k.anchor('trunkHold', { bone: 'Trunk8', at: [0, t8[1] - 0.012, t8[2] - 0.062 * hs], up: [0, 0, 1], ahead: [0, -1, 0], r: 0.04 * hs });
    k.anchor('rider', { bone: 'Chest', at: on(ny - 0.03, nz - 0.02), r: 0.13 * k.b('bulk') });
    k.anchor('perch', { bone: 'Hips', at: on(k.j('Hips')[1] - 0.05, k.j('Hips')[2]), r: 0.12 * k.b('bulk') });
    k.anchor('nose', { bone: 'Head', at: h(0, 0.02, 0.215), up: [0, 0.3, 1], ahead: [0, 0, 1], r: 0.06 * hs });
    k.anchor('mouth', { bone: 'Jaw', at: h(0, -0.13, 0.13), r: 0.03 * hs });
    // lashes
    k.sides((s, side) => { for (let i = 0; i < 5; i++) { const v = i / 4 - 0.5, e = h(0.0965 + 0.0145 - 0.01 * Math.abs(v), 0.0062 - 0.006 * v * v, 0.1285 + 0.0115 + v * 0.026); k.lock([e[0] * s, e[1], e[2]], [0.95 * s, 0.16 - 0.3 * Math.abs(v), 0.55 + v * 0.9], { len: 0.0135 * hs, wide: 0.0018 * hs, thick: 0.8, droop: 0.08, sink: 'hair', skin: k.on(side + 'Lid'), points: 3 }); } });
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] + 0.02 && y > 0 ? 1.6 : 1),
});

/** The left tusk: its line from the sheath to the point, and how thick it is at the root. */
function tuskOf(t: Traits, h: (x: number, y: number, z: number) => V3): { line: V3[]; r: number; tip: number; at(f: number): Vector3; wide(f: number): number } {
  const hs = headOf(t), much = t.body.tusks, L = 0.2 * much * hs, o = h(0.066, -0.09, 0.183), kind = t.options.tusks, r = 0.0215 * hs * (0.6 + 0.4 * Math.min(1.7, much)), tip = 0.16;
  const way: V3[] = kind === 'straight' ? [[0, 0, 0], [0.1, -0.3, 0.28], [0.17, -0.55, 0.6], [0.2, -0.7, 0.95]] : kind === 'spiral' ? [[0, 0, 0], [0.16, -0.28, 0.16], [0.36, -0.42, 0.42], [0.46, -0.34, 0.74], [0.36, -0.08, 0.98], [0.1, 0.16, 1.02]] : [[0, 0, 0], [0.09, -0.28, 0.2], [0.17, -0.42, 0.5], [0.2, -0.38, 0.8], [0.17, -0.2, 1.05]];
  const line = way.map(([x, y, z]) => [o[0] + x * L, o[1] + y * L, o[2] + z * L] as V3);
  return { line, r, tip, at: curve(line.map((p) => new Vector3(...p))), wide: (f) => r * lerp(1, tip, Math.pow(f, 1.25)) };
}
/** Where the trunk ends: its last bone has no joint there. */
function tipOf(s: Skel): V3 {
  const a = s.j(TRUNK[N - 1]), b = s.j(TRUNK[N - 2]), c = s.j(TRUNK[N - 3]), d1 = Math.atan2(a[2] - b[2], b[1] - a[1]), d0 = Math.atan2(b[2] - c[2], c[1] - b[1]), l = Math.hypot(a[1] - b[1], a[2] - b[2]), g = d1 + (d1 - d0) * 1.15;
  return [0, a[1] - Math.cos(g) * l, a[2] + Math.sin(g) * l];
}
/** A round foot with a cushion under it. */
function pad(f: import('../flesh').Flesh, at: V3, bone: string, rx: number, rz: number): void {
  f.tube({ part: 'pad', bones: [bone], k: 0.018, cap: 0.35, straight: true, side: [1, 0, 0], keys: [{ p: [at[0], 0.03, at[2] + 0.003], r: [rx * 0.96, rz * 0.96] }, { p: [at[0], 0.35 * Math.min(rx, rz) + 0.001, at[2] + 0.004], r: [rx, rz] }] });
}
function nails(k: Kit, bone: string, n: number, r: number): void {
  k.sides((s, side) => {
    const [x, , z] = k.j(side + bone), skin = k.on(side + bone);
    for (let i = 0; i < n; i++) {
      const a = lerp(-68, 68, i / (n - 1)) + 6 * s, big = 1.05 - 0.3 * Math.abs(i / (n - 1) - 0.5) * 2;
      k.bead('nail', [x + Math.sin(a * DEG) * r * 0.915, 0.0165, z + 0.004 + Math.cos(a * DEG) * r * 0.955], [0.0155 * big, 0.0165 * big, 0.0068], skin, { turn: [-14, a, 0], rows: 7, cols: 10 });
    }
  });
}

/** The plane an ear lies in: its hinge, the way out along it, up, and the way it faces. */
function sail(kind: string, root: V3): { o: Vector3; A: Vector3; B: Vector3; F: Vector3 } {
  const out = (kind === 'broad' ? 40 : 34) * DEG, A = new Vector3(Math.sin(out), -0.02, -Math.cos(out)).normalize(), F = new Vector3(Math.cos(out), 0.1, Math.sin(out)).normalize(), B = new Vector3().crossVectors(A, F).normalize();
  if (B.y < 0) B.negate();
  return { o: new Vector3(root[0] * 0.93, root[1], root[2]), A, B, F };
}
/** Where things are, for the paint, which has only the traits to go by. */
interface Chart { hs: number; eye: V3; head: V3; belly: number; line: V3[]; along(y: number, z: number): number; ear(x: number, y: number, z: number): [number, number]; out(a: number, b: number): number }
let known: { t: Traits; m: Chart } | null = null;
function mapOf(t: Traits): Chart {
  if (known?.t === t) return known.m;
  const j = jointsOf(t), hs = headOf(t), head: V3 = [0, ...j.head], h = (x: number, y: number, z: number): V3 => [x * hs, head[1] + y * hs, head[2] + z * hs], line = trunkLine(trunkRoot(h), t.body.nose), kind = t.options.ears, big = t.body.ears * hs, f = sail(kind, j.ear![0]), q = new Vector3();
  // (how far out the edge of the ear is, by the way it lies from the hinge)
  const c = curve(EARS[kind].map(([a, b]) => new Vector3(a, b, 0))), edgeAt = new Float32Array(181).fill(0.01), way = (a: number, b: number) => clamp(Math.round((Math.atan2(b, Math.max(0, a) + 1e-6) / DEG + 90)), 0, 180);
  for (let i = 0; i <= 900; i++) { const e = c(i / 900), w = way(e.x, e.y); edgeAt[w] = Math.max(edgeAt[w], Math.hypot(e.x, e.y)); }
  const m: Chart = {
    hs, eye: h(0.0965, -0.008, 0.1285), head, belly: belly(t, j.body[0]), line,
    along(y, z) { let best = Infinity, at = 0; for (let i = 0; i < N; i++) { const a = line[i], b = line[i + 1], dy = b[1] - a[1], dz = b[2] - a[2], u = clamp(((y - a[1]) * dy + (z - a[2]) * dz) / (dy * dy + dz * dz), 0, 1), e = Math.hypot(y - a[1] - dy * u, z - a[2] - dz * u); if (e < best) (best = e), (at = (i + u) / N); } return at; },
    ear(x, y, z) { q.set(Math.abs(x), y, z).sub(f.o); return [q.dot(f.A) / big, q.dot(f.B) / big]; },
    out: (a, b) => Math.hypot(a, b) / edgeAt[way(a, b)],
  };
  known = { t, m };
  return m;
}
/** A cloud whose grain lies along none of the body's own lines. */
const blot = (p: import('../paint').Spot, size: number, seed: number): number => cloud(0.74 * p.x + 0.51 * p.y - 0.44 * p.z, 0.8 * p.y - 0.6 * p.x * 0.7 + 0.42 * p.z, 0.77 * p.z + 0.33 * p.x - 0.52 * p.y, size, seed);
/** Powder and brush for a procession: a flower on the forehead, a chain down the trunk, borders on the ears, rings on the legs. */
function festival(p: import('../paint').Spot, c: Record<string, import('../paint').RGB>, m: Chart, ear: boolean, a: number, b: number, v: number): void {
  if (ear) {
    if (p.on !== 'earIn') return;
    const w = Math.atan2(b, a) * 9, wavy = 0.04 * Math.abs(Math.sin(w));
    p.mix(c.paint, edge(v, 0.7 + wavy, 0.03) * (1 - edge(v, 0.9, 0.03))).mix(c.paint2, edge(v, 0.88, 0.03) * (1 - edge(v, 0.97, 0.03))).mix(c.paint2, edge(v, 0.62 + wavy, 0.03) * (1 - edge(v, 0.7 + wavy, 0.03)));
    return;
  }
  const y = (p.y - m.head[1]) / m.hs, x = Math.abs(p.x) / m.hs, z = (p.z - m.head[2]) / m.hs;
  if ((p.part === 'head' || p.part === 'nose') && z > 0.09) {
    const fy = y - 0.075, r = Math.hypot(x, fy), q = Math.atan2(fy, x), leaf = 0.044 + 0.011 * Math.cos(q * 8);
    p.mix(c.paint, 1 - edge(r, leaf, 0.003)).mix(c.paint2, edge(r, leaf - 0.0035, 0.002) * (1 - edge(r, leaf + 0.0025, 0.002)));
    p.mix(c.paint3, 1 - edge(r, 0.0215, 0.003)).mix(c.paint, 1 - edge(r, 0.014, 0.003)).mix(c.paint2, 1 - edge(r, 0.007, 0.003));
    const dot = Math.hypot(r - 0.066, (((q / (Math.PI / 10)) % 1 + 1) % 1 - 0.5) * 0.0205); p.mix(c.paint3, 1 - edge(dot, 0.0045, 0.002));
    // a brow band that runs back under the ear, with leaves on it
    const band = y - (0.03 + 0.35 * Math.max(0, x - 0.045)); if (x > 0.04) p.mix(c.paint2, 1 - edge(Math.abs(band - 0.012), 0.0035, 0.0025)).mix(c.paint, 1 - edge(Math.hypot(band - 0.026, ((z / 0.022) % 1 - 0.5) * 0.014), 0.0065, 0.002));
  }
  if (p.part === 'nose' || (p.part === 'head' && z > 0.12)) {
    const s = m.along(p.y, p.z), u = s * 15, f = Math.abs(u - Math.floor(u) - 0.5) * 2, wide = 0.03 * (1 - 0.62 * s) * m.hs, d = Math.abs(p.x) / wide + f;
    if (s > 0.05 && s < 0.86 && p.nz > 0.1) p.mix(c.paint2, 1 - edge(d, 1.0, 0.08)).mix(c.paint, 1 - edge(d, 0.78, 0.08)).mix(c.paint3, 1 - edge(d, 0.3, 0.08));
    if (s > 0.05 && s < 0.86) p.mix(c.paint2, 1 - edge(Math.abs(Math.abs(p.x) - wide * 1.28), 0.0018, 0.0016));
  }
  if (p.part === 'foreleg' || p.part === 'hindleg' || p.part === 'pad') {
    const w = 0.004 * Math.sin(Math.atan2(p.nx, p.nz) * 8);
    for (const [at, half, col] of [[0.078, 0.004, c.paint2], [0.092, 0.0065, c.paint], [0.106, 0.004, c.paint2], [0.128 + w, 0.0028, c.paint3]] as const) p.mix(col, 1 - edge(Math.abs(p.y - at), half, 0.0025));
  }
}
/** Long hair on the breeds that have it: layers that hang from the sides, a cap on the head, stockings; a little fuzz on a calf. */
function fleece(k: Kit): void {
  const much = k.b('hair');
  if (much < 0.12) return;
  const hs = headOf(k.traits), h = k.local('Head', hs), top = h(0, 0.1, 0)[1], by = k.j('Body')[1];
  if (much < 0.45) {
    k.shag((q) => (q.part === 'head' && q.y > h(0, 0.075, 0)[1] ? 0.9 : q.part === 'neck' && q.round > 55 ? 0.6 : q.part === 'trunk' && q.round > 74 ? 0.4 : 0), { len: 0.13 * much, wide: 0.0021, thick: 0.9, gap: 0.027, rise: 0.62, droop: 0.35, curl: 0.2, sink: 'hair', points: 4 });
    return;
  }
  // (a mammoth has two thousand locks: each is drawn plainly)
  const full = k.detail, g = Math.sqrt(0.42);
  k.detail = 0.42 * full;
  const o = { len: 0.115 * much, wide: 0.02, thick: 0.34, gap: 0.043 * g, rise: 0.2, droop: 0.05, points: 4, on: 'hairLock', vary: 0.6 }, down = (_p: Vector3, n: Vector3): V3 => [n.x * 0.25, -1, -0.28];
  k.shag((q) => (q.part === 'trunk' && q.round > 18 ? 0.95 : q.part === 'neck' && q.round > 0 ? 0.9 : 0), { ...o, len: 0.1 * much, way: (_p, n) => [n.x * 0.6, -0.55, -0.6] });
  k.shag((q) => (q.part === 'trunk' && q.round <= 20 && q.y > by - 0.22 ? 1 : q.part === 'neck' && q.round <= 0 ? 0.9 : 0), { ...o, len: 0.165 * much, way: down });
  // the skirt, almost to the ground
  k.shag((q) => (q.part === 'trunk' && q.y <= by - 0.17 && q.round < 0 && Math.abs(q.x) > 0.05 ? 1 : 0), { ...o, len: 0.18 * much, wide: 0.021, gap: 0.038 * g, rise: 0.12, way: () => [0, -1, -0.06] });
  k.shag((q) => ((q.part === 'foreleg' || q.part === 'hindleg') && q.y > 0.085 && q.s > 0.18 ? 0.9 : 0), { ...o, len: 0.085 * much, wide: 0.0175, gap: 0.04 * g, rise: 0.18, way: () => [0, -1, -0.1] });
  k.shag((q) => (q.part === 'head' && q.y > top - 0.02 * hs ? 1 : q.part === 'head' && q.z < h(0, 0, 0.1)[2] && q.y > h(0, -0.02, 0)[1] ? 0.7 : 0), { ...o, len: 0.095 * much, wide: 0.0135, gap: 0.027 * g, rise: 0.34, droop: 0.2, way: (p) => [Math.sign(p.x) * 0.5, -0.4, p.z > h(0, 0, 0.1)[2] ? 0.9 : -0.6] });
  k.shag((q) => (q.part === 'jaw' || (q.part === 'head' && q.y < h(0, -0.06, 0)[1]) ? 0.9 : q.part === 'nose' && q.s > 0.2 && q.s < 0.72 && q.n.z > -0.4 ? 0.5 : 0), { ...o, len: 0.05 * much, wide: 0.0105, gap: 0.028 * g, rise: 0.13, way: () => [0, -1, 0.05] });
  k.detail = full;
}

/** The ears: a sheet of skin on a hinge, with ribs in it and an edge that is never quite flat. */
function sails(k: Kit): void {
  const kind = k.opt('ears'), hs = headOf(k.traits), big = k.b('ears') * hs, rim = EARS[kind], root = k.j('LeftEar'), rows = 17, cols = k.n(44), c = curve(rim.map(([a, b]) => new Vector3(a, b, 0))), W = Math.max(...rim.map((r) => r[0]));
  const { o, A, B, F } = sail(kind, root);
  k.sides((s, side) => {
    const E = side + 'Ear', E2 = side + 'Ear2', L = side + 'EarLow';
    for (const inner of [false, true])
      k.coat(inner ? 'earIn' : 'ear', (sink) => {
        const P = new Float32Array((rows + 1) * (cols + 1) * 3), H = new Float32Array(P.length), uvs = new Float32Array((rows + 1) * (cols + 1) * 2), ab: [number, number][] = [];
        for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
          const v = i / rows, u = j / cols, e = c(u), hinge = lerp(rim[0][1], rim[rim.length - 1][1], u) * 0.9, a = e.x * v - 0.016 * Math.sin(Math.PI * u) * (1 - v) * (1 - v), b = lerp(hinge, e.y, v), q = a / W, low = smoothstep(-0.05, -0.25, b);
          // it bellies out, falls in again at its edge, and waves along it; ribs run from the hinge to the edge
          const wave = Math.sin(u * 17 + 0.6) * 0.011 * v * v * v + Math.sin(u * 31) * 0.0035 * Math.pow(v, 4), rib = 0.0028 * Math.pow(Math.max(0, Math.cos(u * 6.5 * Math.PI)), 6) * Math.sin(Math.PI * Math.min(1, v * 1.05));
          const roll = kind === 'broad' ? -0.02 * Math.pow(v, 6) * smoothstep(0.42, 0.16, u) : 0.03 * Math.pow(v, 5) * smoothstep(0.5, 0.15, u), d = 0.03 * Math.sin(Math.PI * Math.min(1, q * 0.9 + 0.05)) - 0.035 * q * q + wave + 0.02 * low * v + roll + rib, th = 0.0055 * (1 - Math.pow(v, 5)) * (inner ? 1 : -1);
          const p = o.clone().addScaledVector(A, a * big).addScaledVector(B, (b - (roll ? Math.abs(roll) * 0.6 : 0)) * big).addScaledVector(F, d * big + th), n = (i * (cols + 1) + j) * 3, g = inner ? 1 : -1;
          P.set([p.x * s, p.y, p.z], n);
          H.set([F.x * g * s, F.y * g, F.z * g], n);
          // (the pen's strokes of the hair's texture serve as the grain of the skin: fewer, and long)
          uvs.set([u * 1.5, v * 0.55], (i * (cols + 1) + j) * 2);
          ab.push([a, b]);
        }
        addGrid(sink, rows + 1, cols + 1, P, (i, j) => {
          const [a, b] = ab[i * (cols + 1) + j], held = 0.75 * (1 - smoothstep(0, 0.16 * W, a)), far = smoothstep(0.3 * W, 0.8 * W, a), low = smoothstep(-0.25 * rim[2][1], rim[8][1], b) * smoothstep(0, 0.3 * W, a);
          return k.skel.skin({ Head: held, [E]: (1 - held) * (1 - low) * (1 - far), [E2]: (1 - held) * (1 - low) * far, [L]: (1 - held) * low });
        }, { hint: H, uvs });
      });
  });
}

