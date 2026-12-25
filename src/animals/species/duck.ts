import { Matrix4, Vector3 } from 'three';
import { addGrid, sweep } from '../../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { lathe, sheet } from '../../core/prims';
import { Barb, barb, bird, birdOf, BirdJoints, BIRD_CHANNELS, chestOf, claws, feather, globe, headAt, legs, neckTo, places, plumage, ribbon, scales, shapedBird, tailFan, trunk, tufts, webs, wing } from '../birds';
import { alive, beat, BIRD, brood, carried, dangling, darts, fan, over, reach, settle, toes, tread, wings } from '../clips/bird';
import { stride } from '../gait';
import { curve, Kit, v3, turned } from '../kit';
import { cells, cloud, edge, noise, patches, RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import type { V3 } from '../skel';
import { AnimalClip, ClipContext, ClipKind, registerSpecies, Traits, WearDef } from '../types';

// ---- three builds and their young ------------------------------------------------------------------------------------------------------------------
type KindName = 'duck' | 'goose' | 'swan' | 'young';
interface Build {
  joints: BirdJoints;
  /** The trunk in its own frame, from the breast to the stern: [along, up, half width, over the axis, under it]. */
  trunk: [number, number, number, number, number][];
  stern: [number, number];
  /** Half widths of the neck where it leaves the breast, at its joints and under the skull. */
  neck: number[];
  /** The skull and the cheeks, from the head's joint: [up, ahead, half width, half height, half length]. */
  skull: [number, number, number, number, number];
  cheek: [number, number, number, number, number];
  eye: number;
  thigh: [number, number];
  shank: number;
  toe: number;
  wing: [number, number, number, number, number];
  tail: number;
}
const BUILD: Record<KindName, Build> = {
  // a mallard on dry land, bill to tail 1 unit: a boat with a head on it
  duck: {
    joints: {
      body: [0.285, -0.02], hips: [0.272, -0.15], chest: [0.302, 0.11],
      neck: [[0.385, 0.195], [0.445, 0.222], [0.505, 0.226]], head: [0.56, 0.226], jaw: [0.556, 0.276], beak: [0.53, 0.468],
      eye: [0.041, 0.62, 0.283],
      tail: [[0.315, -0.3], [0.345, -0.43]],
      leg: { x: 0.076, foot: 0.088, hip: [0.225, -0.055], knee: [0.178, 0.022], hock: [0.098, -0.058], ball: [0.019, 0.004] },
      toes: { In: [0.122, -32], Mid: [0.142, 0], Out: [0.128, 31], Back: [0.032, 172] },
      wing: { x: [0.1, 0.148, 0.156, 0.14], shoulder: [0.385, 0.135], elbow: [0.362, -0.1], wrist: [0.302, 0.115], tip: [0.312, -0.055], lie: [-94, -91, -88, -90, -92] },
    },
    trunk: [[0.255, 0.03, 0.078, 0.07, 0.078], [0.175, 0.005, 0.13, 0.11, 0.128], [0.04, -0.01, 0.16, 0.108, 0.142], [-0.11, 0, 0.145, 0.092, 0.124], [-0.23, 0.02, 0.09, 0.062, 0.082]],
    stern: [0.05, 0.036], neck: [0.098, 0.066, 0.05, 0.045, 0.044], skull: [0.05, 0.034, 0.053, 0.054, 0.069], cheek: [0.02, 0.05, 0.048, 0.037, 0.05],
    eye: 0.0185, thigh: [0.06, 0.068], shank: 0.0165, toe: 0.0118, wing: [0.17, 0.195, 0.205, 0.25, 0.25], tail: 0.135,
  },
  // longer in the leg, the trunk carried up, the neck a post
  goose: {
    joints: {
      body: [0.42, -0.03], hips: [0.385, -0.16], chest: [0.457, 0.1],
      neck: [[0.55, 0.178], [0.63, 0.206], [0.708, 0.212], [0.785, 0.206]], head: [0.855, 0.206], jaw: [0.85, 0.248], beak: [0.822, 0.386],
      eye: [0.0385, 0.9, 0.256],
      tail: [[0.388, -0.32], [0.398, -0.47]],
      leg: { x: 0.082, foot: 0.09, hip: [0.34, -0.055], knee: [0.268, 0.034], hock: [0.148, -0.05], ball: [0.022, 0.004] },
      toes: { In: [0.112, -32], Mid: [0.132, 0], Out: [0.118, 31], Back: [0.032, 172] },
      wing: { x: [0.1, 0.15, 0.156, 0.138], shoulder: [0.545, 0.115], elbow: [0.485, -0.12], wrist: [0.44, 0.105], tip: [0.42, -0.07], lie: [-82, -79, -76, -78, -80] },
    },
    trunk: [[0.25, 0.03, 0.072, 0.07, 0.078], [0.17, 0.01, 0.124, 0.112, 0.13], [0.03, -0.015, 0.158, 0.115, 0.156], [-0.12, -0.005, 0.146, 0.1, 0.142], [-0.24, 0.015, 0.088, 0.066, 0.092]],
    stern: [0.05, 0.036], neck: [0.095, 0.062, 0.049, 0.044, 0.042, 0.041], skull: [0.045, 0.036, 0.046, 0.046, 0.06], cheek: [0.02, 0.055, 0.04, 0.032, 0.042],
    eye: 0.0148, thigh: [0.066, 0.08], shank: 0.0175, toe: 0.0125, wing: [0.19, 0.215, 0.225, 0.27, 0.26], tail: 0.15,
  },
  // all neck: up out of the breast, back over it, and forward again at the top with the bill let down
  swan: {
    joints: {
      body: [0.335, -0.07], hips: [0.322, -0.22], chest: [0.352, 0.09],
      neck: [[0.44, 0.2], [0.505, 0.27], [0.585, 0.296], [0.67, 0.28], [0.75, 0.244], [0.83, 0.214], [0.91, 0.206], [0.98, 0.226]], head: [1.03, 0.268], jaw: [1.018, 0.306], beak: [0.93, 0.422],
      eye: [0.031, 1.045, 0.32],
      tail: [[0.345, -0.42], [0.365, -0.56]],
      leg: { x: 0.09, foot: 0.1, hip: [0.26, -0.08], knee: [0.205, 0.015], hock: [0.115, -0.075], ball: [0.022, 0.004] },
      toes: { In: [0.138, -32], Mid: [0.162, 0], Out: [0.146, 31], Back: [0.036, 172] },
      wing: { x: [0.115, 0.172, 0.182, 0.16], shoulder: [0.455, 0.125], elbow: [0.44, -0.165], wrist: [0.36, 0.1], tip: [0.385, -0.13], lie: [-96, -93, -90, -93, -97] },
    },
    trunk: [[0.27, 0.035, 0.085, 0.078, 0.085], [0.185, 0.01, 0.148, 0.125, 0.142], [0.03, -0.01, 0.186, 0.13, 0.165], [-0.15, 0, 0.168, 0.11, 0.145], [-0.29, 0.025, 0.105, 0.072, 0.095]],
    stern: [0.055, 0.04], neck: [0.108, 0.07, 0.054, 0.046, 0.042, 0.0395, 0.038, 0.0375, 0.031], skull: [0.022, 0.044, 0.038, 0.037, 0.055], cheek: [0.0, 0.066, 0.033, 0.026, 0.04],
    eye: 0.0138, thigh: [0.066, 0.08], shank: 0.0178, toe: 0.0128, wing: [0.23, 0.265, 0.28, 0.33, 0.31], tail: 0.16,
  },
  // a few days old: a ball of down with a bill
  young: {
    joints: {
      body: [0.33, -0.03], hips: [0.322, -0.13], chest: [0.342, 0.06],
      neck: [[0.45, 0.092], [0.51, 0.098]], head: [0.565, 0.125], jaw: [0.558, 0.205], beak: [0.535, 0.372],
      eye: [0.077, 0.635, 0.21],
      tail: [[0.36, -0.25], [0.4, -0.34]],
      leg: { x: 0.08, foot: 0.092, hip: [0.245, -0.045], knee: [0.19, 0.025], hock: [0.105, -0.05], ball: [0.02, 0.01] },
      toes: { In: [0.12, -32], Mid: [0.142, 0], Out: [0.126, 31], Back: [0.03, 172] },
      wing: { x: [0.125, 0.165, 0.168, 0.16], shoulder: [0.42, 0.06], elbow: [0.39, -0.07], wrist: [0.335, 0.045], tip: [0.32, -0.04], lie: [-86, -82, -78, -76, -74] },
    },
    trunk: [[0.2, 0.02, 0.1, 0.09, 0.1], [0.1, 0.0, 0.165, 0.14, 0.16], [-0.04, -0.005, 0.178, 0.14, 0.17], [-0.17, 0.02, 0.12, 0.1, 0.12]],
    stern: [0.06, 0.05], neck: [0.13, 0.1, 0.09, 0.088], skull: [0.065, 0.055, 0.1, 0.094, 0.108], cheek: [0.032, 0.09, 0.082, 0.058, 0.074],
    eye: 0.0275, thigh: [0.062, 0.068], shank: 0.0185, toe: 0.0135, wing: [0.07, 0.085, 0.09, 0.09, 0.065], tail: 0.07,
  },
};
const kindOf = (o: Record<string, string>): KindName => (o.age === 'young' ? 'young' : (o.kind as KindName) || 'duck');
const buildOf = (t: Traits): Build => BUILD[kindOf(t.options)];
const headOf = (t: Traits): number => ({ duck: 1.22, goose: 1.16, swan: 1.45, young: 1.06 })[kindOf(t.options)] * t.body.head * (1 + 0.2 * t.toon);
const jointsOf = (t: Traits): BirdJoints => {
  const b = t.body;
  return shapedBird(buildOf(t).joints, { legs: b.legs, neck: b.neck, tail: b.tail, wing: b.wings, head: headOf(t), wide: 0.5 + 0.5 * b.bulk, stance: b.stance, toes: b.feet, trunk: b.length });
};
const FACE = new WeakMap<Traits, BirdJoints>();
const faceOf = (t: Traits): BirdJoints => { let j = FACE.get(t); if (!j) FACE.set(t, (j = jointsOf(t))); return j; };

// ---- the bill --------------------------------------------------------------------------------------------------------------------------------------
interface BillOptions {
  /** The middle of the line between its corners, and its end, both on the middle line. */
  at: V3;
  tip: V3;
  /** Half its width at the root, and how many times that near its end. */
  wide: number;
  spoon: number;
  /** How high it is over the lips at the root and how much of that is left where it is flat; how deep the lower one. */
  high: number;
  flat: number;
  low: number;
  /** How far the corners of the lips are drawn up. */
  smile: number;
  /** Little teeth along its edge: a goose grazes with them. */
  comb?: boolean;
  nostril?: number;
}
/** Where a bill's middle line is and how it is shaped, `f` 0 at its root and 1 at its end. */
const billShape = (o: BillOptions) => {
  const len = Math.hypot(o.tip[1] - o.at[1], o.tip[2] - o.at[2]), dz = (o.tip[2] - o.at[2]) / len, dy = (o.tip[1] - o.at[1]) / len;
  return {
    len, dz, dy,
    w: (f: number) => o.wide * lerp(1, o.spoon, smoothstep(0.05, 0.72, f)) * Math.pow(Math.max(0, 1 - Math.pow(clamp((f - 0.72) / 0.28, 0, 1), 2.3)), 0.5),
    // (its back is hollow, and runs out flat)
    h: (f: number) => o.high * lerp(o.flat, 1, Math.pow(clamp(1 - f, 0, 1.2), 1.9)) * Math.pow(Math.max(0, 1 - Math.pow(clamp((f - 0.8) / 0.2, 0, 1), 2)), 0.5),
    lip: (f: number) => o.smile * (Math.pow(clamp(1 - f / 0.55, 0, 1.4), 2) + 0.35 * smoothstep(0.55, 1, f)),
    p: (f: number, x: number, up: number): V3 => [x, o.at[1] + dy * len * f + up * dz, o.at[2] + dz * len * f - up * dy],
  };
};
/** A flat bill with a nail at its end: the upper half on the head, the lower on the jaw. Painted as `bill`. */
function bill(k: Kit, o: BillOptions): void {
  const S = billShape(o), H = k.on('Head'), J = k.on('Jaw'), rows = 22, cols = 16;
  const half = (s: 1 | -1) => {
    const skin = s > 0 ? H : J, end = s > 0 ? 1 : 0.965, wide = s > 0 ? 1 : 0.86, first = s > 0 ? -0.3 : -0.2;
    const P = new Float32Array((rows + 1) * (cols + 1) * 3), N = new Float32Array(P.length);
    for (let i = 0; i <= rows; i++) {
      const f = lerp(first, end, Math.pow(i / rows, 0.8)), g = Math.max(0, f) / end, w = Math.max(0.0006, S.w(Math.min(1, g)) * wide), h = s > 0 ? Math.max(0.0006, S.h(Math.min(1, g))) : Math.max(0.0006, o.low * lerp(0.55, 1, 1 - g) * Math.pow(Math.max(0, 1 - Math.pow(g, 7)), 0.5));
      for (let j = 0; j <= cols; j++) {
        // a ridge along the top at the root, flat with rolled edges at the end
        const q = (j / cols) * Math.PI, c = Math.cos(q), n = Math.sin(q), m = (i * (cols + 1) + j) * 3, e = lerp(1.15, 0.55, smoothstep(0, 0.6, g)), roll = s > 0 ? 0.0 : 0;
        P.set(S.p(f, Math.sign(c) * Math.pow(Math.abs(c), 0.85) * w, S.lip(Math.max(0, f)) + s * Math.pow(n, e) * h + roll), m);
        N.set([c, s * n + 0.001, 0.1], m);
      }
    }
    k.coat('bill', (sink) => addGrid(sink, rows + 1, cols + 1, P, () => skin, { hint: N }));
    // what is seen when it opens
    const M = new Float32Array((rows + 1) * 5 * 3), Mn = new Float32Array(M.length);
    for (let i = 0; i <= rows; i++) { const f = lerp(first, end * 0.985, i / rows), g = Math.max(0, f), w = Math.max(0.0005, S.w(g / end) * wide * 0.95), h = s > 0 ? S.h(g) : o.low * 0.8; for (let j = 0; j < 5; j++) { const u = j / 2 - 1; M.set(S.p(f, u * w, S.lip(g) + s * (0.1 + 0.4 * (1 - u * u)) * h), (i * 5 + j) * 3); Mn.set([0, -s, 0], (i * 5 + j) * 3); } }
    addGrid(k.sink('mouth'), rows + 1, 5, M, () => skin, { hint: Mn });
  };
  half(1);
  half(-1);
  k.cord('tongue', [0.02, 0.35, 0.7, 0.86].map((f) => S.p(f, 0, S.lip(f) - o.low * 0.1)), [o.low * 0.16, o.wide * 0.5], J);
  // the nail, bent a little over the end
  k.bead('beakTip', S.p(0.955, 0, S.lip(1) + S.h(0.86) * 0.62), [o.wide * o.spoon * 0.36, S.h(0.8) * 0.85, S.len * 0.055], H, { rows: 7, cols: 10, turn: [28, 0, 0] });
  const ns = o.nostril ?? 0.3;
  k.sides((s) => k.bead('nostril', S.p(ns, s * S.w(ns) * 0.56, S.lip(ns) + S.h(ns) * 0.8), [o.wide * 0.07, S.h(ns) * 0.16, S.len * 0.045], H, { rows: 5, cols: 8, turn: [12, 0, 0] }));
  if (o.comb) for (const [bone, s] of [['Head', -1], ['Jaw', 1]] as const) k.teeth([0.12, 0.3, 0.5, 0.7].map((f) => S.p(f, S.w(f) * 0.78, S.lip(f) + (s < 0 ? 0.001 : -0.001))), 11, o.high * 0.16, [0, s, 0], bone);
}
const billOf = (t: Traits): BillOptions => {
  const kind = kindOf(t.options), j = faceOf(t), hs = headOf(t), [hy, hz] = j.head, at = (y: number, z: number): V3 => [0, hy + y * hs, hz + z * hs], tip: V3 = [0, j.beak[0], j.beak[1]], b = t.body.bill, long = (a: V3): V3 => [0, lerp(a[1], tip[1], b), lerp(a[2], tip[2], b)];
  if (kind === 'goose') { const a = at(0.006, 0.082); return { at: a, tip: long(a), wide: 0.03 * hs, spoon: 0.94, high: 0.047 * hs, flat: 0.24, low: 0.02 * hs, smile: 0.004 * hs, comb: true, nostril: 0.34 }; }
  if (kind === 'swan') { const a = at(-0.008, 0.09); return { at: a, tip: long(a), wide: 0.022 * hs, spoon: 1.12, high: 0.034 * hs, flat: 0.27, low: 0.013 * hs, smile: 0.003 * hs, nostril: 0.42 }; }
  if (kind === 'young') { const a = at(0.02, 0.145), swan = t.options.kind === 'swan'; return { at: a, tip: long(a), wide: 0.043 * hs, spoon: swan ? 1.0 : 1.12, high: 0.04 * hs, flat: 0.32, low: 0.017 * hs, smile: 0.009 * hs, nostril: 0.34 }; }
  const a = at(0.008, 0.088);
  return { at: a, tip: long(a), wide: 0.03 * hs, spoon: 1.3, high: 0.04 * hs, flat: 0.24, low: 0.015 * hs, smile: 0.012 * hs, nostril: 0.24 };
};

// ---- its own ways ----------------------------------------------------------------------------------------------------------------------------------
const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** A clip of the plan with something more to it. */
const over_ = (name: string, fn: (p: APose, t: number, a: ClipContext) => void): AnimalClip => ({ ...BIRD[name], fn: (p, t, u, a) => { BIRD[name].fn(p, t, u, a); fn(p, t, a); } });
const level = (a: ClipContext) => a.manner.head ?? 0;
/** Where the head is when the trunk is moved and the neck goes along with it, in neck lengths over that. */
const headOn = (p: APose, a: ClipContext, o: { up?: number; ahead?: number; left?: number } = {}, much = 1): Vector3 => headAt(p, o).add(new Vector3(p.x, p.y * much, p.z).multiplyScalar(a.L));
/** The end of the bill brought to a place, `y` over the ground or the water and `ahead` of where the neck leaves the breast (reference units), pointing `pitch` down and `look` to its left. */
function billTo(p: APose, a: ClipContext, k: number, o: { y: number; ahead: number; left?: number; pitch: number; look?: number; tilt?: number; arch?: number }): void {
  if (k <= 0) return;
  const s = p.skel, { beak } = birdOf(s), h = s.j(s.roles.head), q = (o.pitch * Math.PI) / 180, l = ((o.look ?? 0) * Math.PI) / 180, by = beak[1] - h[1], bz = beak[2] - h[2], y = by * Math.cos(q) - bz * Math.sin(q), z = bz * Math.cos(q) + by * Math.sin(q);
  const c = chestOf(p, a.L), root = v3(s.j(s.roles.neck[0])).sub(v3(s.j('Chest'))).applyQuaternion(c.q).add(c.at);
  neckTo(p, a.L, new Vector3(root.x + (o.left ?? 0) - Math.sin(l) * z, o.y - y, root.z + o.ahead - Math.cos(l) * z), { up: -o.pitch, left: o.look ?? 0, tilt: o.tilt ?? 0, arch: o.arch }, k);
}
/** Afloat: the water is at y = 0, the trunk lies level in it. `rise` leg lengths out of it. */
function afloat(p: APose, a: ClipContext, u: number, rise = 0): void {
  p.through = true;
  p.up += (4 - birdOf(p.skel).slope) * 0.85 + 1.1 * wave(u * 2);
  p.y += (draft(a.options) - p.skel.at[0].y) / a.L + rise + 0.012 * wave(u * 2 + 0.2);
  p.roll += 1.4 * wave(u + 0.05);
}
/** A foot where it would be if its bones pointed so (degrees from straight down, as `dangling` has them, which keeps every foot out of the ground: this one may go under the water). Say where the trunk is first. */
export function under(p: APose, a: ClipContext, id: 'L' | 'R', to: [number, number, number, number], out = 0): void {
  const s = p.skel, g = id === 'L' ? 1 : -1, J = ['Thigh', 'Shin', 'Foot', 'Toe'].map((n) => v3(s.j((g > 0 ? 'Left' : 'Right') + n))), { root, rootQ } = chestOf(p, a.L), at = J[0].clone().sub(s.at[0]).applyQuaternion(rootQ).add(root);
  for (let i = 0; i < 3; i++) { const l = J[i].distanceTo(J[i + 1]), r = (to[i] * Math.PI) / 180; at.y -= Math.cos(r) * l; at.z += Math.sin(r) * l; }
  p.leg(id, { up: (at.y - J[3].y) / a.L, ahead: (at.z - J[3].z) / a.L, out: (g * (at.x - J[3].x)) / a.L + out, flat: 1, tip: 90 - to[3], splay: 5 });
}
/** One foot under water at `v` of its round: pushed back with its toes spread, brought ahead with them shut. */
function paddle(p: APose, a: ClipContext, id: 'L' | 'R', v: number, much = 1): void {
  const w = v - Math.floor(v), push = w < 0.42, e = push ? smoothstep(0, 0.42, w) : 1 - smoothstep(0.42, 1, w), up = push ? 0 : Math.sin((Math.PI * (w - 0.42)) / 0.58), m = (x: number, y: number, z: number) => lerp(z, lerp(x, y, e), much);
  under(p, a, id, [m(48, 28, 40), m(-34, -56, -44), m(58, -40, 20) + 10 * up * much, m(112, 22, 70) - 50 * up * much], 0.06);
  toes(p, { shut: 0.85 * up * much, grip: 24 * up * much - 4 }, id);
}
/** The tail wagged from side to side, `k` of it: after every bath, every quack and every thought. */
const wag = (p: APose, t: number, k: number, hz = 6.5): void => void (p.tail({ left: 17 * k * wave(t * hz) }), p.hips(0, 3.2 * k * wave(t * hz - 0.1), 0));
/** The bill put away among the feathers of the back, `k` of the way there. */
function snug(p: APose, a: ClipContext, k: number, side = 1): void {
  if (k <= 0) return;
  const s = p.skel, c = chestOf(p, a.L), sh = s.j('LeftArm'), long = a.options.kind === 'swan' || a.options.kind === 'goose', e = smoothstep(0, 1, k);
  // (high over the back, or the cheek would be in it; the bill goes in slantwise)
  const to = new Vector3(side * sh[0] * 0.3, sh[1] + (long ? 0.055 : 0.075), sh[2] - (long ? 0.13 : 0.045)).sub(s.at[s.index.Chest]).applyQuaternion(c.q).add(c.at), mid = headOn(p, a, { up: 0.02, ahead: -0.22, left: 0.4 * side });
  neckTo(p, a.L, e < 0.5 ? headOn(p, a).lerp(mid, e * 2) : mid.clone().lerp(to, e * 2 - 1), { left: side * 170 * e, up: -33 * e, tilt: -6 * e * side, arch: -e }, Math.min(1, k * 4));
}
/** One quack at `t` = 0. */
const quack = (t: number, long = 0.16): number => hold(t, -0.05, 0.02, long * 0.6, long + 0.09);
const VOICES: Record<KindName, (p: APose, t: number, a: ClipContext) => void> = {
  // one loud and drawn out, and then the others after it, each a little less
  duck(p, t, a) {
    const n = 1.2 * quack(t - 0.4, 0.34) + quack(t - 0.95) + 0.85 * quack(t - 1.27) + 0.7 * quack(t - 1.57) + 0.55 * quack(t - 1.85), k = hold(t, 0.1, 0.35, 1.9, 2.3);
    p.up += 4 * k + 5 * n;
    p.y += 0.04 * n;
    neckTo(p, a.L, headOn(p, a, { up: 0.06 * k + 0.12 * n, ahead: 0.05 * k + 0.13 * n }, 0.7), { up: level(a) + 5 * k + 9 * n, left: darts(t, [[0, 0], [0.2, 8], [1.15, -10], [2.2, 0]]) });
    p.jaw(27 * n + 2 * n * wave(t * 14));
    p.tail({ up: 9 * n });
    wag(p, t, hold(t, 2.05, 2.15, 2.7, 2.9));
    p.blink(Math.max(0.3 * n, blinks(t, 2.35)));
  },
  // the neck thrown up and ahead, a-HONK, twice, and the whole goose after it
  goose(p, t, a) {
    const pre = quack(t - 0.35, 0.08) + quack(t - 1.35, 0.08), big = hold(t, 0.5, 0.62, 0.95, 1.15) + hold(t, 1.5, 1.62, 2.0, 2.25), k = hold(t, 0.05, 0.35, 2.1, 2.7);
    p.up += 5 * k - 3 * big;
    p.y += 0.04 * k;
    neckTo(p, a.L, headOn(p, a, { up: 0.1 * k - 0.06 * pre - 0.04 * big, ahead: 0.05 * pre + 0.34 * big }, 0.7), { up: level(a) + 14 * k + 12 * big });
    p.jaw(11 * pre + 30 * big + 2 * big * wave(t * 10));
    wings(p, a, { raise: 5 * pre + 17 * big, spread: 0.1 * big });
    p.tail({ up: 5 * pre + 8 * big });
    wag(p, t, hold(t, 2.3, 2.4, 2.75, 2.95), 5.5);
    p.blink(Math.max(0.5 * big, blinks(t, 2.5)));
  },
  // drawn up as tall as it can be, a trumpet with a crack in it
  swan(p, t, a) {
    const k = hold(t, 0.05, 0.6, 2.0, 2.7), n = hold(t, 0.62, 0.72, 1.02, 1.16) + 1.15 * hold(t, 1.3, 1.42, 1.86, 2.02);
    p.up += 7 * k;
    neckTo(p, a.L, headOn(p, a, { up: 0.12 * k + 0.02 * n, ahead: -0.08 * k + 0.1 * n }, 0.7), { up: level(a) + 24 * k + 8 * n, tilt: 2 * n * wave(t * 8) });
    p.jaw(26 * n + 2 * n * wave(t * 11));
    wings(p, a, { raise: 12 * k + 9 * n, spread: 0.04 * k });
    p.tail({ up: 6 * k });
    p.breathe(t * 1.5, 1.3 * k);
    p.blink(Math.max(0.5 * n, blinks(t, 2.45)));
  },
  young(p, t, a) {
    const n = [0.3, 0.62, 0.94, 1.62, 1.94, 2.26].reduce((s, b) => s + hold(t, b - 0.07, b, b + 0.09, b + 0.2), 0);
    p.up += 9 * n;
    p.y += 0.05 * n;
    neckTo(p, a.L, headOn(p, a, { up: 0.05 + 0.18 * n, ahead: 0.06 * n }, 0.7), { up: 15 * n, left: darts(t, [[0, 0], [0.5, 18], [1.4, -22], [2.5, 0]]) });
    p.jaw(26 * n);
    wings(p, a, { raise: 30 * n, spread: 0.3 * n });
    p.tail({ up: 10 * n });
    p.blink(0.3 * n);
  },
};
const CLIPS: Record<string, AnimalClip | null> = {
  ...alive({
    Call: clip('Call', 'voice', 3, false, (p, t, _u, a) => { carried(p, a); VOICES[kindOf(a.options)](p, t, a); }, { into: 'Idle', marks: { call: 0.5 } }),
    WagTail: clip('Wag its tail', 'feel', 2.4, true, (p, t, u, a) => {
      carried(p, a);
      const k = hold(t, 0.15, 0.3, 0.75, 0.95) + hold(t, 1.15, 1.3, 1.95, 2.2);
      p.y -= 0.03 * k;
      p.roll += 2.4 * k * wave(t * 6.5 - 0.2);
      wag(p, t, 1.25 * k);
      fan(p, 12 * k);
      p.breathe(u * 2, 0.7);
      neckTo(p, a.L, headOn(p, a, { up: -0.03 * k, ahead: 0.03 * k + 0.02 * k * wave(t * 6.5) }, 0.6), { up: level(a) + 4 * k, tilt: 7 * wave(u) });
      p.jaw(5 * k);
      p.blink(0.35 * k);
    }),
    HeadPump: clip('Nod to one another', 'feel', 2.4, true, (p, t, u, a) => {
      carried(p, a);
      // up and down with the whole neck, the bill kept level: come along, shall we?
      const n = 0.5 - 0.5 * Math.cos(TAU * u * 3), v = wave(u * 3);
      p.up += 3 - 5 * n;
      p.y -= 0.05 * n;
      neckTo(p, a.L, headOn(p, a, { up: 0.12 - 0.44 * n, ahead: 0.02 + 0.17 * n }, 0.7), { up: level(a) + 7 - 12 * n + 4 * v, left: 8 * wave(u) });
      p.tail({ up: 5 * n, left: 5 * wave(u * 2) });
      p.jaw(4 * n);
      p.blink(blinks(t, 0.9, 2.0));
    }),
    OneLeg: clip('Doze on one leg', 'rest', 7, true, (p, t, u, a) => {
      carried(p, a);
      over(p, a, 1);
      p.roll += 0.8 * wave(u * 2 + 0.1);
      p.x += 0.012 * wave(u * 2);
      p.y -= 0.04;
      p.up -= 2;
      // (its other leg is drawn up into the feathers of the belly)
      dangling(p, 'R', 1, [78, -58, 74, 40], 2);
      toes(p, { grip: 34, shut: 0.9 }, 'R');
      snug(p, a, 1);
      p.breathe(u * 2, 1.2);
      p.tail({ up: wave(u * 2) });
      wag(p, t, 0.6 * hold(t, 4.4, 4.5, 4.8, 5.1));
      wings(p, a, { raise: 3 + 1.2 * wave(u * 2) });
      p.blink(1 - 0.75 * hold(t, 1.5, 1.65, 2.3, 2.8) - 0.6 * hold(t, 4.4, 4.5, 5, 5.5));
    }),
    FallAsleep: clip('Put its bill in its back', 'rest', 2.8, false, (p, t, _u, a) => {
      carried(p, a);
      const nod = hold(t, 0.1, 0.8, 0.86, 1), k = ramp(t, 1.2, 2.5);
      brood(p, a, 1, 1 - smoothstep(0, 0.15, k));
      p.neck({ up: -14 * nod }).head({ up: -10 * nod });
      snug(p, a, k);
      wings(p, a, { raise: 4 + 7 * hold(t, 1.7, 2.2, 2.35, 2.7) });
      wag(p, t, 0.6 * hold(t, 2.2, 2.3, 2.5, 2.7));
      p.blink(keys(t, [[0, 0], [0.7, 0.9], [1, 0.1], [2.2, 1]]));
    }, { into: 'Sleep' }),
    Sleep: clip('Sleep with its bill in its back', 'rest', 5, true, (p, t, u, a) => {
      carried(p, a);
      brood(p, a, 1, 0);
      snug(p, a, 1);
      p.breathe(u, 1.8);
      wings(p, a, { raise: 4 + 1.5 * wave(u) + 3 * hold(t, 3.4, 3.5, 3.55, 3.8) });
      p.tail({ up: 1.5 * wave(u), left: 6 * hold(t, 3.4, 3.45, 3.7, 3.9) * wave(t * 6) });
      p.blink(1);
    }),
    Hiss: clip('Hiss', 'fight', 2.8, true, (p, t, u, a) => {
      carried(p, a);
      // the neck laid out along the ground and drawn like a bow, a snake with a goose behind it
      const lunge = hold(t, 1.0, 1.16, 1.35, 1.8), s = wave(u);
      p.y -= 0.16 + 0.05 * lunge;
      p.up -= birdOf(p.skel).slope * 0.6 + 5 + 4 * lunge;
      p.z += 0.14 * lunge;
      p.leg('L', { ahead: 0.16 + 0.12 * lunge }).leg('R', { ahead: -0.12 });
      reach(p, a, lerp(4, -5, lunge) + 5 * wave(u * 2 + 0.1), 0.8 + 0.14 * lunge, 1, { up: 4 + 3 * lunge, left: 14 * s * (1 - lunge), tilt: 7 * wave(u + 0.2) });
      p.jaw(17 + 9 * lunge + 1.5 * wave(t * 12.5));
      wings(p, a, { raise: 30 + 9 * lunge + 2 * wave(t * 5), spread: 0.34 + 0.1 * lunge, bend: -4, pitch: -12, sweep: -8 });
      p.tail({ up: 12, left: 5 * wave(u * 2) });
      fan(p, 30);
      p.breathe(u * 3, 1.3);
      p.blink(0.14);
    }, { marks: { lunge: 1.12 } }),
    Chase: clip('Chase somebody off', 'fight', 'trot', true, (p, t, u, a) => {
      carried(p, a, 1);
      // flat out, the neck a lance and the wings beating the grass
      p.up -= birdOf(p.skel).slope * 0.7 + 5;
      stride(p, { ...a.gaits.trot, carry: -0.13, roll: 7, sway: 0.05, bend: 2, nod: undefined }, u);
      tread(p);
      p.turn('Body', 0, 4 * wave(u + 0.25));
      reach(p, a, -2 + 4 * wave(u * 2), 0.93, 1, { up: 3 - 3 * wave(u * 2), left: 6 * wave(u + 0.3) });
      p.jaw(20 + 6 * wave(u * 2));
      const f = beat(u * 2 + 0.1, { up: 24, down: 20, fold: 0.5 }, 1, 60);
      wings(p, a, { ...f, spread: 0.72 });
      p.tail({ up: 10 + 4 * wave(u * 2) });
      fan(p, 32);
      p.blink(0.1);
    }),
    March: clip('March', 'tricks', 'march', true, (p, _t, u, a) => {
      carried(p, a);
      const g = a.gaits.march, s = birdOf(p.skel).slope;
      p.up += 9 - s * 0.15;
      stride(p, { ...g, nod: undefined }, u);
      // the leg goes up straight, the web turned to those who look on, and is set down with a smack
      for (const [id, o] of [['L', 0], ['R', 0.5]] as const) {
        const v = (u - o + 1) % 1, air = hold(v, g.down, g.down + 0.14, 0.86, 1);
        const high = hold(v, g.down, g.down + 0.2, 0.8, 0.99);
        p.leg(id, { up: p.legs[id].up + 0.34 * high, ahead: p.legs[id].ahead + 0.5 * high, curl: -34 * hold(v, g.down + 0.12, g.down + 0.26, 0.88, 0.99) + 22 * hold(v, g.down, g.down + 0.05, g.down + 0.08, g.down + 0.18) });
        toes(p, { grip: -7 * air }, id);
      }
      neckTo(p, a.L, headOn(p, a, { up: 0.1 + 0.02 * wave(u * 2), ahead: -0.03 + 0.03 * wave(u * 2 + 0.2) }, 0.5), { up: level(a) + 8 });
      wings(p, a, { raise: 4 });
      p.tail({ up: 14 + 3 * wave(u * 2), left: 8 * wave(u) });
      p.blink(0.22);
    }),
  } as Record<string, AnimalClip>),

  // ---- on the water, which is y = 0 (not through `alive`, which lays the toes of a tipped foot flat on a ground that is not there)
  Swim: clip('Swim', 'water', 1.4, true, (p, _t, u, a) => {
    carried(p, a);
    afloat(p, a, u);
    p.turn('Body', 0, 2.4 * wave(u + 0.3));
    paddle(p, a, 'L', u);
    paddle(p, a, 'R', u + 0.5);
    neckTo(p, a.L, headOn(p, a, { ahead: 0.02 + 0.035 * wave(u * 2 + 0.1), up: -0.03 }), { up: level(a) - 1.5 * wave(u * 2 + 0.1) });
    p.tail({ left: 6 * wave(u + 0.55), up: 4 + 2 * wave(u * 2) });
  }, { speed: 3.6 }),
  Float: clip('Rest on the water', 'water', 6, true, (p, t, u, a) => {
    carried(p, a);
    afloat(p, a, u);
    const row = hold(t, 2.6, 2.9, 3.9, 4.3);
    paddle(p, a, 'L', t * 0.5, 0.25 + 0.5 * row);
    paddle(p, a, 'R', t * 0.5 + 0.5, 0.25);
    p.turn('Body', 0, 5 * wave(u));
    const left = darts(t, [[0, 0], [0.7, 24], [2.1, -16], [3.6, -34], [4.9, 6], [5.6, 0]]);
    neckTo(p, a.L, headOn(p, a, { up: -0.05, left: left * 0.002 }), { up: level(a), left, tilt: darts(t, [[0, 0], [0.7, 9], [2.1, 0], [3.6, -10], [4.9, 0]]) });
    p.tail({ up: 4 });
    wag(p, t, hold(t, 5, 5.1, 5.6, 5.8));
    p.breathe(u * 2, 0.8);
    p.blink(blinks(t, 0.72, 2.12, 3.62, 5.2));
  }),
  Dabble: clip('Dabble', 'water', 4, true, (p, t, u, a) => {
    carried(p, a);
    afloat(p, a, u);
    p.up -= 4;
    paddle(p, a, 'L', u * 3);
    paddle(p, a, 'R', u * 3 + 0.5);
    // the bill runs along the top of the water and sieves it, now to one side and now to the other
    const s = wave(u), up = hold(t, 2.9, 3.1, 3.4, 3.65), N = headAt(p, { up: 1 }).y - headAt(p).y;
    billTo(p, a, 1, { y: 0.004 + 0.12 * N * up + 0.004 * wave(t * 4), ahead: 1.0 * N + 0.05 * N * wave(u * 2) + (a.options.age === 'young' ? 0.12 : 0.13), left: 0.3 * N * s, pitch: 12 - 20 * up, look: 13 * s, arch: 0.7 });
    p.jaw((5 + 5 * wave(t * 9)) * (1 - 0.4 * up));
    p.tail({ up: 9, left: 6 * wave(u * 3 + 0.2) });
    p.blink(blinks(t, 0.8, 3.15));
  }, { speed: 1.2 }),
  Upend: clip('Upend', 'water', 5.6, false, (p, t, _u, a) => {
    carried(p, a);
    // a nod, over it goes, the tail points at the sky and the feet keep it there; and back with a shake
    const pre = hold(t, 0, 0.3, 0.36, 0.55), k = clamp(keys(t, [[0.35, 0], [0.95, 1.06], [1.25, 1], [4.1, 1], [4.65, -0.08], [4.95, 0]]), -0.1, 1.1), down = keys(t, [[0.3, 0], [0.8, 1], [4.15, 1], [4.6, 0]]), sway = k * wave(t * 0.62), dig = k * wave(t * 1.45);
    afloat(p, a, t / 2.8, 0);
    const lvl = p.up;
    p.up += 5 * pre - (80 + 6 * dig + lvl) * k;
    p.y += (0.05 + 0.015 * dig) * k / a.L;
    p.z -= 0.05 * k / a.L;
    p.roll += 5 * sway;
    p.turn('Body', 0, 9 * sway);
    for (const [id, o] of [['L', 0], ['R', 0.5]] as const) { const s = wave(t * 2.3 + o), q = clamp(k, 0, 1), m = (x: number, y: number, z: number) => lerp(x, y, q) + s * z; under(p, a, id, [m(38, -24, 10), m(-45, -96, 14), m(10, -66, 32), m(66, -34, 40)], 0.06 + 0.2 * q); toes(p, { grip: -5, shut: 0.35 - 0.35 * s }, id); }
    
    neckTo(p, a.L, headOn(p, a, { up: 0.12 * pre, ahead: -0.05 * pre }), { up: level(a) }, 1 - smoothstep(0, 0.3, down));
    reach(p, a, lerp(20, -84 + 14 * dig, down), 0.95, smoothstep(0, 0.35, down), { up: -76 * down, left: 26 * sway });
    p.jaw((6 + 6 * wave(t * 7)) * k);
    wag(p, t, 0.55 * hold(t, 1.3, 1.5, 1.9, 2.1) + 0.55 * hold(t, 2.9, 3.0, 3.4, 3.6) + hold(t, 4.75, 4.85, 5.25, 5.5));
    p.tail({ up: 8 * k });
    const shake = hold(t, 4.7, 4.8, 5.05, 5.25) * wave(t * 7);
    p.head({ tilt: 22 * shake, left: 9 * shake });
    p.neck({ tilt: 12 * shake });
    p.blink(Math.max(0.6 * clamp(down, 0, 1), hold(t, 4.65, 4.72, 5.1, 5.25)));
  }, { into: 'Float', marks: { under: 0.75, up: 4.55 } }),
  Busk: clip('Raise its wings like sails', 'water', 2.6, true, (p, t, u, a) => {
    carried(p, a);
    afloat(p, a, u);
    // both feet at once: it comes on in surges, the neck laid back between the wings
    const push = 0.5 + 0.5 * wave(u * 2 - 0.1), w = 0.5 + 0.5 * wave(u * 2 + 0.12), long = a.options.kind === 'swan';
    p.up += 4 + 3 * push;
    p.z += (0.06 * wave(u * 2 + 0.2));
    p.y += 0.02 * push;
    paddle(p, a, 'L', u * 2);
    paddle(p, a, 'R', u * 2 + 0.06);
    neckTo(p, a.L, headOn(p, a, { up: long ? -0.3 : -0.16, ahead: (long ? -0.17 : -0.1) + 0.05 * w }), { up: level(a) - (long ? 16 : 8), left: 7 * wave(u) });
    // (the folded wing turned up about the shoulder: its tip stands over the back)
    wings(p, a, { raise: 60 + 9 * w, spread: 0.07, pitch: 38 + 5 * w });
    p.tail({ up: 12 + 3 * w });
    fan(p, 16);
    p.breathe(u * 2, 1);
    p.jaw(3 * hold(t, 1, 1.1, 1.3, 1.5));
    p.blink(0.12 + blinks(t, 1.9));
  }, { speed: 3.4 }),
  RearUp: clip('Rear up and flap', 'water', 2.9, false, (p, t, _u, a) => {
    carried(p, a);
    const { ways: { beat: b }, slope } = birdOf(p.skel), k = hold(t, 0.2, 0.55, 1.65, 2.1), dip = hold(t, 0, 0.18, 0.2, 0.42) + 0.8 * hold(t, 1.95, 2.12, 2.16, 2.4), n = Math.max(0, t - 0.4) * Math.min(b.rate, 4.2);
    afloat(p, a, t / 2.9);
    p.up += (54 - slope * 0.3) * k - 5 * dip;
    p.y += (0.13 * k - 0.02 * dip + 0.012 * k * wave(n)) / a.L;
    paddle(p, a, 'L', t * 2.6);
    paddle(p, a, 'R', t * 2.6 + 0.5);
    neckTo(p, a.L, headOn(p, a, { up: 0.12 * k, ahead: -0.1 * k }, 1).add(new Vector3(0, 0.02 * k, 0)), { up: level(a) + 9 * k });
    const f = beat(n, b, 0.95, 86), s = settle(p, t - 2.05);
    wings(p, a, { ...f, raise: f.raise! * k + s.raise!, spread: 0.96 * k + s.spread! });
    fan(p, 26 * k);
    wag(p, t, hold(t, 2.15, 2.25, 2.65, 2.85));
    p.blink(blinks(t, 2.05));
  }, { into: 'Float' }),
  Patter: clip('Run over the water', 'water', 0.62, true, (p, _t, u, a) => {
    carried(p, a, 1);
    // two beats of the wings to a stride, the feet slap the water by turns
    const { ways: { beat: b }, slope } = birdOf(p.skel);
    p.through = true;
    p.up += 17 - slope;
    p.y += (-0.02 + 0.014 * wave(u * 2 + 0.3)) / a.L;
    p.roll += 4 * wave(u + 0.25);
    for (const [id, o] of [['L', 0], ['R', 0.5]] as const) {
      const v = (u + o) % 1, down = v < 0.45, e = down ? v / 0.45 : 1 - smoothstep(0, 1, (v - 0.45) / 0.55), up = down ? 0 : Math.sin((Math.PI * (v - 0.45)) / 0.55);
      under(p, a, id, [lerp(62, 2, e) + 18 * up, lerp(-6, -40, e) - 34 * up, lerp(30, -32, e) + 24 * up, lerp(104, 52, e) - 30 * up], 0.05);
      toes(p, { shut: 0.6 * up, grip: 22 * up - 5 }, id);
    }
    reach(p, a, 26 + 3 * wave(u * 2), 0.93, 1, { up: 4 - 3 * wave(u * 2) });
    wings(p, a, { spread: 1, ...beat(u * 2, { up: b.up, down: b.down * 0.7, fold: b.fold }, 1, 96) });
    p.tail({ up: 4 });
    fan(p, 26);
  }, { speed: 9 }),
  SplashLand: clip('Come down on the water', 'water', 2.4, false, (p, t, _u, a) => {
    carried(p, a);
    // the feet ahead like two skis, the wings against the air, the breast into the wave it makes, and all of it put away
    const { ways: { beat: b }, slope } = birdOf(p.skel), sit = ramp(t, 0.75, 1.35), ski = 1 - ramp(t, 0.85, 1.3), shut = 1 - ramp(t, 1.25, 1.6), dip = hold(t, 1.05, 1.28, 1.34, 1.75);
    p.through = true;
    const from = 0.17 + (kindOf(a.options) === 'young' ? 0.2 : 0.42) * (1 - ramp(t, 0, 0.62));
    afloat(p, a, t / 2.4);
    const float = p.y;
    p.y = lerp((from + draft(a.options) - p.skel.at[0].y) / a.L, float, sit) - (0.022 * dip) / a.L;
    p.up += lerp(34, 0, sit) - 6 * dip - slope * 0.1 * (1 - sit);
    for (const [id, o] of [['L', 0], ['R', 0.4]] as const) {
      const w = wave(t * 1.4 + o), j = 5 * wave(t * 7 + o) * hold(t, 0.45, 0.6, 0.9, 1.1), m = (x: number, y: number) => lerp(y, x + j, ski);
      under(p, a, id, [m(74, 38 + 8 * w), m(24, -44 - 8 * w), m(62, 14 + 34 * w), m(122, 66 + 34 * w)], 0.1);
    }
    toes(p, { grip: -7 * ski });
    const f = beat(t / 0.26, b, 0.75, 88), s = settle(p, t - 1.6);
    wings(p, a, { ...f, raise: f.raise! * shut + s.raise!, spread: shut + s.spread!, sweep: 20 * shut });
    fan(p, 40 * shut);
    neckTo(p, a.L, headOn(p, a, { up: -0.06 * dip, ahead: 0.14 * ski }), { up: level(a) - 8 * ski });
    wag(p, t, hold(t, 1.65, 1.75, 2.1, 2.3));
    p.blink(blinks(t, 1.3));
  }, { into: 'Float', marks: { touch: 0.62 } }),
  // the plan's own, with room under it for so big a foot
  Stretch: over_('Stretch', (p, t) => {
    // (the leg by where its foot is, not by its bones: held up well as the toes come round under it)
    const k = hold(t, 0.15, 0.9, 1.4, 1.9), b = smoothstep(0.35, 1, k), l = smoothstep(0, 0.4, k), mid = 4 * b * (1 - b);
    toes(p, { grip: -200 * b * (1 - b) + 8 * b }, 'L');
    p.y += 0.12 * mid;
    p.legs.L.free = 0;
    p.leg('L', { up: 0.62 * l + 0.22 * mid - 0.02 * b, ahead: -0.95 * b + 0.05 * mid, out: 0.18 * b, flat: 1, tip: 26 * l * (1 - b) + 146 * b, curl: 0 });
    toes(p, { grip: 46 * mid }, 'L');
  }),
  TakeOff: over_('TakeOff', (p, t) => { p.y += 0.3 * hold(t, 0.42, 0.6, 0.75, 1.12); }),
  Land: over_('Land', (p, t) => { p.y += 0.62 * hold(t, 0, 0.16, 0.36, 0.6) + 0.15 * hold(t, 0.06, 0.2, 0.3, 0.5); toes(p, { grip: -17 * hold(t, 0.06, 0.2, 0.52, 0.66) }); }),
  Die: over_('Die', (p, t) => { p.y += 0.22 * hold(t, 0.4, 0.62, 0.78, 1.05); }),
  // (a flat foot is no use on a branch, and they beat their wings from the pond to the south)
  Perch: null,
  Soar: null,
};

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
/** A thing turned round the axis of the hat's place, `c` of the head's half width to the unit: how it is put, and points in it. */
export function hatOn(k: Kit, c: number, o: { ahead?: number; up?: number; tilt?: number; roll?: number } = {}) {
  const a = k.need('hat'), r = a.r * c, m = k.stand('hat', { up: (o.up ?? 0) * r, ahead: (o.ahead ?? 0) * r, tilt: o.tilt }).multiply(new Matrix4().makeRotationZ(((o.roll ?? 0) * Math.PI) / 180)).scale(new Vector3(r, r, r));
  return { r, m, s: k.on(a.bone), P: (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m) };
}
export const hoop = (P: (x: number, y: number, z: number) => Vector3, r: number, y: number | ((q: number) => number), n = 36, wide = 1): Vector3[] => Array.from({ length: n }, (_, i) => { const q = (i / n) * TAU; return P(Math.sin(q) * r * wide, typeof y === 'number' ? y : y(q), Math.cos(q) * r); });
/** Round the neck `f` of the way up it: its middle, its way and how thick it is there. */
export function neckRing(k: Kit, f: number): { at: Vector3; ahead: Vector3; r: number } {
  const c = curve([...k.skel.roles.neck, 'Head'].map((b) => v3(k.j(b)))), p = c(f), d = c(Math.min(1, f + 0.12)).sub(c(Math.max(0, f - 0.12))).normalize(), q = k.ring(p, d, 14), at = q.reduce((m, e) => m.add(e.p), new Vector3()).multiplyScalar(1 / 14);
  return { at, ahead: d, r: q.reduce((s, e) => s + e.p.distanceTo(at), 0) / 14 };
}
/** A thong under the chin: from both sides of a hat, `from` the left one's, down over the cheeks, with a slider. */
export function chinStrap(k: Kit, channel: string, from: Vector3, r: number, slider?: string): void {
  // (the throat: where the head goes over into the neck in front)
  const j = v3(k.j('Jaw')), h = k.on('Head'), low = k.flesh.hit([0, j.y - r * 0.6, k.j('Head')[2]], [0, -0.75, 1], 1) ?? j;
  k.sides((s) => {
    const a = from.clone().setX(from.x * s), pts = [a, ...[0.35, 0.7].map((f) => { const g = k.flesh.hit([0, lerp(a.y, low.y, f), lerp(a.z, low.z, f)], [s, 0, 0.05], 1) ?? a.clone().lerp(low, f); return g.add(new Vector3(s * r * 0.9, 0, 0)); }), low.clone().add(new Vector3(s * r * 1.5, -r * 0.8, 0)), low.clone().add(new Vector3(0, -r * 1.1, 0))];
    k.cord(channel, pts, [r * 0.45, r], h, { cols: 6 });
  });
  if (slider) k.bead(slider, low.clone().add(new Vector3(0, -r * 1.4, 0)), [r * 1.7, r * 1.2, r * 1.7], h, { rows: 6, cols: 9 });
}
/** One end of a scarf down over the breast: a band that lies on it, striped across, with a fringe. */
function scarfEnd(k: Kit, from: Vector3, way: Vector3, len: number, w: number, t: number, main: string, other: string): void {
  const n = 12, pts: Vector3[] = [], nor: Vector3[] = [], d = way.clone().normalize();
  for (let i = 0; i <= n; i++) { const p = from.clone().addScaledVector(d, (len * i) / n), on = k.flesh.onto(p, true); pts.push(on.p.addScaledVector(on.n, t * (0.9 + 0.5 * (i / n)))); nor.push(on.n); }
  pts[0].lerp(from, 0.8);
  const c = curve(pts), side = (f: number) => new Vector3().crossVectors(c(Math.min(1, f + 0.05)).sub(c(Math.max(0, f - 0.05))), nor[Math.round(f * n)]).normalize(), W = (f: number) => w * (0.62 + 0.38 * smoothstep(0, 0.35, f));
  const piece = (ch: string, a: number, b: number, thick: number) => {
    const m = Math.max(3, Math.round((b - a) * 16));
    for (const g of [1, -1]) sheet(k.sink(ch), m, 6, (u, v, out) => { const f = lerp(a, b, v), e = u * 2 - 1; out.copy(c(f)).addScaledVector(side(f), e * W(f)).addScaledVector(nor[Math.round(f * n)], g * thick * Math.sqrt(Math.max(0, 1 - e ** 4)) + 0.12 * w * Math.cos(e * 5 + f * 6)); }, (p) => k.trunkAt(p), nor[Math.round(((a + b) / 2) * n)].clone().multiplyScalar(g));
  };
  piece(main, 0, 1, t * 0.5);
  for (const [a, b] of [[0.34, 0.45], [0.58, 0.69], [0.82, 0.93]]) piece(other, a, b, t * 0.62);
  const e = c(1), x = side(1), dn = c(1).sub(c(0.93)).normalize(), sk = k.trunkAt(e);
  for (let i = -3; i <= 3; i++) k.lock(e.clone().addScaledVector(x, (i / 3) * W(1) * 0.86), dn.clone().addScaledVector(x, i * 0.06), { len: w * 0.95, wide: w * 0.15, thick: 0.8, skin: sk, sink: i % 2 ? other : main, points: 3 });
}
const BOTH = ['duck', 'penguin'];
export const cloth_ = (color: string) => ({ kind: 'cloth' as const, color }), metal = (color: string) => ({ kind: 'metal' as const, color }), leather = (color: string) => ({ kind: 'leather' as const, color }), knit = (color: string) => ({ kind: 'knit' as const, color }), rubber = (color: string) => ({ kind: 'rubber' as const, color }), felt = (color: string) => ({ kind: 'felt' as const, color }), straw = (color: string) => ({ kind: 'straw' as const, color });

const WEAR: WearDef[] = [
  {
    id: 'duck-sailor', label: 'Sailor\'s hat', slot: 'head', for: BOTH, about: 'White canvas with its brim turned up all round and an anchor sewn on: he has been to the other side of the pond.',
    channels: { canvas: cloth_('#f3efe3'), thread: cloth_('#2f4a78') },
    build(k) {
      const { r, m, s, P } = hatOn(k, 0.86, { up: -0.2, tilt: -5, roll: -13 });
      // a crown of eight gores, a little sunk in the middle, and the brim stiff with stitching
      lathe(k.sink('canvas'), [[1.0, -0.05], [1.04, 0.3], [1.0, 0.66], [0.84, 0.92], [0.5, 1.03], [0.18, 1.0], [0.001, 0.98]], m, s, { cols: k.n(40), warp: (p, q) => { const g = Math.pow(Math.abs(Math.cos(q * 4)), 0.4); if (p.y > 0.5) p.y -= 0.05 * (1 - g); p.x *= 0.97 + 0.03 * g; p.z *= 0.97 + 0.03 * g; } });
      const brim: [number, number][] = [[1.02, -0.02], [1.12, -0.08], [1.2, 0.02], [1.3, 0.52], [1.29, 0.58], [1.23, 0.57], [1.12, 0.12], [1.03, 0.06]], wave1 = (p: Vector3, q: number) => { if (p.y > 0.3) p.y += 0.035 * Math.sin(q * 3 + 1) + 0.03 * Math.sin(q * 2); };
      lathe(k.sink('canvas'), brim, m, s, { cols: k.n(40), warp: wave1 });
      for (const h of [0.12, 0.27, 0.42]) sweep(k.sink('thread'), hoop(P, 1.2 + 0.2 * h + 0.012, h, 48), r * 0.012, s, { closed: true, cols: 5 });
      k.bead('canvas', P(0, 1.0, 0), [r * 0.12, r * 0.07, r * 0.12], s, { rows: 6, cols: 10 });
      // the anchor, on the side that is up
      const c = 0.62, on = (x: number, y: number) => { const q = c + x * 0.8, R = 1.27 + 0.2 * (0.28 + y); return P(Math.sin(q) * R, 0.28 + y, Math.cos(q) * R); }, w = r * 0.032;
      k.cord('thread', [on(0, 0.15), on(0, 0), on(0, -0.17)], w, s, { cols: 6 });
      k.cord('thread', [on(-0.09, 0.09), on(0, 0.095), on(0.09, 0.09)], w, s, { cols: 6 });
      k.cord('thread', [on(-0.17, -0.02), on(-0.12, -0.14), on(0, -0.19), on(0.12, -0.14), on(0.17, -0.02)], w, s, { cols: 6 });
      sweep(k.sink('thread'), Array.from({ length: 10 }, (_, i) => on(Math.cos((i / 10) * TAU) * 0.045, 0.2 + Math.sin((i / 10) * TAU) * 0.045)), w * 0.7, s, { closed: true, cols: 5 });
    },
  },
  {
    id: 'duck-rainhat', label: 'Rain hat', slot: 'head', for: BOTH, about: 'Yellow oilskin with a long brim behind, so that the rain runs down the back it was made for.',
    channels: { oilskin: rubber('#e9b52c'), lining: cloth_('#7d8a5a'), strap: leather('#5b4a35'), metal: metal('#c9b27a') },
    build(k) {
      const { r, m, s, P } = hatOn(k, 0.92, { up: -0.24, tilt: -3 }), back = (q: number) => 0.5 - 0.5 * Math.sin(q);
      const droop = (p: Vector3, q: number) => { const e = Math.hypot(p.x, p.z); if (e < 1.06) return; const f = (e - 1.05) / 0.55, b = back(q), l = 1.05 + (e - 1.05) * (0.78 + 1.0 * b * b), u = l / e; p.x *= u * (1 - 0.1 * b); p.z *= u; p.y -= f * f * 0.2 + f * (0.1 + 0.42 * b * b) - 0.17 * f * (1 - b) ** 2 - 0.05 * Math.sin(q * 3 + 0.5) * f; };
      lathe(k.sink('oilskin'), [[1.6, 0.0], [1.62, 0.035], [1.45, 0.06], [1.05, 0.08], [1.02, 0.3], [0.95, 0.62], [0.72, 0.9], [0.36, 1.03], [0.001, 1.06]], m, s, { cols: k.n(44), warp: (p, q) => { droop(p, q); if (p.y > 0.2 && Math.hypot(p.x, p.z) < 1.04) { const g = 0.965 + 0.035 * Math.abs(Math.sin(q * 3)); p.x *= g; p.z *= g; } } });
      lathe(k.sink('lining'), [[1.6, 0.0], [1.3, 0.02], [1.04, 0.03], [0.96, 0.3]], m, s, { cols: k.n(44), warp: droop, flip: true });
      // taped seams over the crown and two rows of stitching round the brim
      for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU; k.cord('oilskin', [[1.03, 0.1], [1.02, 0.32], [0.95, 0.63], [0.7, 0.93], [0.36, 1.05], [0.05, 1.08]].map(([e, y]) => P(Math.sin(q) * e, y, Math.cos(q) * e)), [r * 0.02, r * 0.055], s, { cols: 6, up: new Vector3(Math.cos(q), 0, -Math.sin(q)) }); }
      for (const e of [1.24, 1.44]) sweep(k.sink('strap'), Array.from({ length: 48 }, (_, i) => { const q = (i / 48) * TAU, p = new Vector3(Math.cos(q) * e, 0.075, Math.sin(q) * e); droop(p, q); return P(p.x, p.y, p.z); }), r * 0.011, s, { closed: true, cols: 5 });
      sweep(k.sink('oilskin'), hoop(P, 1.05, 0.1), r * 0.05, s, { closed: true, cols: 7 });
      k.bead('oilskin', P(0, 1.08, 0), [r * 0.13, r * 0.08, r * 0.13], s, { rows: 6, cols: 10 });
      k.sides((g) => { k.bead('metal', P(1.05 * g, 0.03, 0.05), [r * 0.05, r * 0.09, r * 0.09], s, { rows: 6, cols: 9 }); });
      chinStrap(k, 'strap', P(1.02, 0.0, 0.05), r * 0.05, 'metal');
    },
  },
  {
    id: 'duck-topper', label: 'Top hat', slot: 'head', for: BOTH, about: 'Silk, brushed the right way round, with a ribbon and a white rose: he is expected somewhere.',
    channels: { silk: felt('#26242b'), ribbon: cloth_('#7d2338'), rose: cloth_('#f3ece0'), leaf: felt('#4d7a4a') },
    build(k) {
      const { r, m, s, P } = hatOn(k, 0.8, { up: -0.16, tilt: -6, roll: 7 }), curl = (p: Vector3) => { const e = Math.hypot(p.x, p.z); if (e > 1.05) p.y += (e - 1.05) * (0.75 * (p.x / e) ** 2 - 0.22 * (p.z / e) ** 2); };
      lathe(k.sink('silk'), [[1.0, 0.0], [1.3, 0.0], [1.58, 0.01], [1.62, 0.05], [1.58, 0.09], [1.3, 0.08], [1.03, 0.09], [0.99, 0.2], [0.96, 0.9], [1.03, 1.55], [1.1, 1.86], [1.09, 1.92], [1.02, 1.94], [0.6, 1.92], [0.001, 1.92]], m, s, { cols: k.n(36), warp: curl });
      lathe(k.sink('ribbon'), [[1.0, 0.1], [1.045, 0.12], [1.02, 0.5], [0.97, 0.52]], m, s, { cols: k.n(36) });
      // the rose, in the ribbon on one side
      const at = P(0.88, 0.42, 0.62), n = at.clone().sub(P(0, 0.42, 0)).normalize(), x = new Vector3(0, 1, 0).cross(n).normalize(), y = new Vector3().crossVectors(n, x);
      for (const [cnt, R, len, up] of [[6, 0.13, 0.24, 0.35], [5, 0.07, 0.2, 0.9], [3, 0.02, 0.15, 2]]) for (let i = 0; i < cnt; i++) { const q = (i / cnt) * TAU + R * 9, d = x.clone().multiplyScalar(Math.cos(q)).addScaledVector(y, Math.sin(q)); k.lock(at.clone().addScaledVector(d, r * R * 0.5).addScaledVector(n, r * 0.05), d.clone().addScaledVector(n, up), { len: r * len, wide: r * 0.12, thick: 0.35, belly: 0.65, droop: -0.1, skin: s, sink: 'rose', flat: n.clone().cross(d) }); }
      for (const q of [0.5, 2.6, 4.4]) { const d = x.clone().multiplyScalar(Math.cos(q)).addScaledVector(y, Math.sin(q)); k.lock(at.clone().addScaledVector(d, r * 0.1), d.clone().addScaledVector(n, 0.12), { len: r * 0.34, wide: r * 0.1, thick: 0.3, skin: s, sink: 'leaf', flat: n.clone().cross(d) }); }
    },
  },
  {
    id: 'duck-crown', label: 'Lake crown', slot: 'head', about: 'A thin silver crown of reed leaves and pearls. The lake has to belong to somebody.',
    channels: { silver: metal('#d9dbe0'), pearl: { kind: 'plastic', color: '#f7f1e4' }, stone: { kind: 'plastic', color: '#3f86b8' } },
    build(k) {
      const { r, s, P } = hatOn(k, 0.84, { up: -0.1, ahead: 0.06, tilt: -8 }), n = 7;
      for (const [y, e] of [[0.02, 0.055], [0.2, 0.035]]) sweep(k.sink('silver'), hoop(P, 1.02 + y * 0.16, y, 42), r * e, s, { closed: true, cols: 7 });
      for (let i = 0; i < n; i++) {
        const q = (i / n) * TAU, tall = lerp(0.62, 1.05, 0.5 + 0.5 * Math.cos(q)), C = (dq: number, y: number, o = 0) => { const R = 1.03 + 0.17 * y + o; return P(Math.sin(q + dq) * R, y, Math.cos(q + dq) * R); };
        // a leaf bent out at its tip, two tendrils beside it, and a pearl on top
        const W = 0.23;
        for (const g of [1, -1]) sheet(k.sink('silver'), 9, 6, (u, v, out) => { const a = u * 2 - 1; out.copy(C(a * W * Math.sin(Math.PI * Math.pow(v, 0.8)) * 0.9 + 0.0001 * a, 0.16 + v * tall, 0.12 * v * v + (g > 0 ? 0.03 : -0.01) * (1 - a * a) + 0.035 * (1 - Math.abs(a)) ** 3)); }, () => s, C(0, 0.4).sub(P(0, 0.4, 0)).multiplyScalar(g));
        k.bead('pearl', C(0, 0.2 + tall, 0.13), r * 0.075, s, { rows: 6, cols: 9 });
        const o = Math.PI / n;
        for (const g of [1, -1]) k.cord('silver', [C(o, 0.18), C(o + g * 0.04, 0.42), C(o + g * 0.13, 0.5), C(o + g * 0.14, 0.39), C(o + g * 0.08, 0.38)], r * 0.028, s, { cols: 6 });
        k.bead('stone', C(o, 0.11, 0.03), [r * 0.07, r * 0.07, r * 0.07], s, { rows: 6, cols: 9 });
      }
    },
  },
  {
    id: 'duck-monocle', label: 'Monocle', slot: 'face', for: BOTH, about: 'For the small print on the bread bag. It hangs on a chain, for when he is surprised.',
    channels: { gold: metal('#d8ab3f'), glint: cloth_('#f4fbfb') },
    build(k) {
      const e = v3(k.j('LeftEye')), s = k.on('Head'), out = k.flesh.normal(e.x + 0.02, e.y, e.z, new Vector3()).normalize(), q = k.need('hat').r * 0.44, hi = k.flesh.hit([0, e.y, e.z], [out.x, 0, out.z], 1) ?? e, c = e.clone().addScaledVector(out, Math.max(0, hi.clone().sub(e).dot(out)) + q * 0.42);
      const x = new Vector3(0, 1, 0).cross(out).normalize(), y = new Vector3().crossVectors(out, x), at = (a: number, r: number, f = 0) => c.clone().addScaledVector(x, Math.cos(a) * r).addScaledVector(y, Math.sin(a) * r).addScaledVector(out, f);
      sweep(k.sink('gold'), Array.from({ length: 28 }, (_, i) => at((i / 28) * TAU, q)), q * 0.12, s, { closed: true, cols: 8 });
// (a pane would hide what the eye does behind it: only the light on it is there)
      for (const [a0, a1, w] of [[1.9, 2.75, 0.075], [2.92, 3.1, 0.06]]) sheet(k.sink('glint'), 2, 10, (u, v, o) => { const a = lerp(a0, a1, u); o.copy(at(a, q * (0.8 + (v - 0.5) * 2 * w * Math.sin(Math.PI * u) ** 0.6), q * 0.2)); }, () => s, out);
      // the rim it is held by, and the chain down to the neck
      const low = at(-1.9, q * 1.1), n = neckRing(k, k.opt('kind') === 'swan' ? 0.68 : 0.3), end = k.flesh.hit(n.at, [0.9, 0, 0.35], 1) ?? n.at;
      k.bead('gold', low, q * 0.14, s, { rows: 5, cols: 8 });
      const p = curve([low, low.clone().lerp(end, 0.35).add(new Vector3(q * 0.5, -q * 0.5, q * 0.1)), low.clone().lerp(end, 0.75).add(new Vector3(q * 0.55, -q * 0.5, q * 0.2)), end.clone().addScaledVector(out, q * 0.12)]), len = low.distanceTo(end), m = Math.round(clamp(len / (q * 0.2), 8, 40)), h = k.on('Head'), b = k.skinAt(end);
      const mix = (f: number) => { const w = smoothstep(0.1, 0.95, f), z = h.slice(); for (let i = 0; i < z.length; i++) z[i] = h[i] * (1 - w) + b[i] * w; return z; };
      for (let i = 0; i <= m; i++) { const f = i / m, a = p(Math.max(0, f - 0.02)), d = p(Math.min(1, f + 0.02)).sub(a).normalize(), g = new Vector3(i % 2, 0, 1 - (i % 2)).cross(d).normalize(), z = p(f), l = (len / m) * 0.78; sweep(k.sink('gold'), Array.from({ length: 8 }, (_, j) => z.clone().addScaledVector(d, Math.cos((j / 8) * TAU) * l).addScaledVector(g, Math.sin((j / 8) * TAU) * l * 0.55)), q * 0.035, mix(f), { closed: true, cols: 4 }); }
      k.bead('gold', p(1), q * 0.16, b, { rows: 5, cols: 8 });
    },
  },
  {
    id: 'duck-bow', label: 'Bow and bell', slot: 'neck', about: 'A wide satin ribbon with a bow at the breast and a small bell, for the goose that has been invited.',
    channels: { ribbon: cloth_('#3f74b5'), bell: metal('#e0b64a') },
    build(k) {
      const young = k.opt('age') === 'young', a = neckRing(k, young ? 0.55 : k.opt('kind') === 'swan' ? 0.22 : 0.3), t = a.r * 0.08, out = k.strap('ribbon', a.at, a.ahead, { wide: a.r * 0.42, thick: t, skin: k.skinAt }), q = out[Math.round(out.length * 0.5)], s = k.skinAt(q.p), n = q.n.clone().add(new Vector3(0, 0.15, 0)).normalize(), c = q.p.clone().addScaledVector(q.n, t * 0.4);
      ribbon(k, 'ribbon', c, n, a.r * (young ? 0.82 : 1.15), s, 1.0);
      const b = a.r * 0.24, w = c.clone().addScaledVector(n, a.r * 0.3).add(new Vector3(0, -a.r * 0.5, 0)), m = new Matrix4().makeScale(b, b, b).setPosition(w);
      lathe(k.sink('bell'), turned([[0.001, 1.0], [0.4, 0.95], [0.62, 0.6], [0.7, 0.1], [0.92, -0.3], [1.0, -0.42], [0.9, -0.46], [0.6, -0.3]]), m, s, { cols: 16 });
      k.bead('bell', w.clone().add(new Vector3(0, -b * 0.5, 0)), b * 0.26, s, { rows: 6, cols: 8 });
      sweep(k.sink('bell'), Array.from({ length: 10 }, (_, i) => w.clone().add(new Vector3(Math.cos((i / 10) * TAU) * b * 0.26, b * (1.15 + 0.26 * Math.sin((i / 10) * TAU)), 0))), b * 0.08, s, { closed: true, cols: 5 });
    },
  },
  {
    id: 'duck-scarf', label: 'Striped scarf', slot: 'neck', for: BOTH, about: 'Wool, wound twice round, with a fringe. The pond is freezing over and somebody has to stay.',
    channels: { wool: knit('#c4492f'), stripe: knit('#efe3c8') },
    build(k) {
      const young = k.opt('age') !== 'grown', a = neckRing(k, young ? 0.62 : k.opt('kind') === 'swan' ? 0.16 : 0.26), r = a.r * (young ? 0.8 : 1), t = r * 0.17, lean = (d: number) => a.ahead.clone().add(new Vector3(0, 0, d)).normalize(), fur = k.fur;
      // (the feathers are laid flat once, not for each of its twenty pieces)
      k.fur = null;
      // two turns that cross, striped as they go round
      // (a ring begins at its top; on a neck that stands upright that may be the front)
      const turn = (at: Vector3, n: Vector3, off: number, w: number) => { const o = k.ring(at, n, 2), front = o[0].n.z > o[1].n.z ? 0 : 4; const m = 10; let out: ReturnType<Kit['strap']> = []; for (let i = 0; i < m; i++) { const e = k.strap(i % 2 ? 'stripe' : 'wool', at, n, { wide: w * (i % 2 ? 0.97 : 1), thick: t * (i % 2 ? 0.95 : 1), off, round: true, skin: k.skinAt, cols: 40, arc: i % 2 ? [i * 36 + 9, i * 36 + 27] : [i * 36 - 10, i * 36 + 46] }); if (i === front) out = e; } return out; };
      const rings = [[-0.24, 0.2], [0.14, -0.2]].flatMap(([o, l]) => k.ring(a.at.clone().addScaledVector(a.ahead, r * o), lean(l), 28)).flatMap((e) => [-0.22, 0.22].map((f) => e.p.clone().addScaledVector(a.ahead, r * f)));
      turn(a.at.clone().addScaledVector(a.ahead, -r * 0.24), lean(0.2), 0.004, r * 0.6);
      const e = turn(a.at.clone().addScaledVector(a.ahead, r * 0.14), lean(-0.2), 0.004 + t * 0.3, r * 0.56), q = e[Math.round(e.length * 0.5)], sk = k.skinAt(q.p), kn = q.p.clone().addScaledVector(q.n, t * 0.15).add(new Vector3(0, -r * 0.18, 0));
      scarfEnd(k, kn, new Vector3(0.1, -1, 0.05), r * 1.85, r * 0.36, t * 0.7, 'wool', 'stripe');
      scarfEnd(k, kn, new Vector3(0.62, -1, -0.12), r * 1.45, r * 0.34, t * 0.9, 'wool', 'stripe');
      k.bead('wool', kn, [r * 0.3, r * 0.3, r * 0.24], sk, { rows: 9, cols: 14, warp: (p) => { p.x *= 1 - 0.12 * Math.cos(p.y * 9); } });
      k.fur = fur;
      k.press(rings, Math.max(r * 0.36, 0.02));
    },
  },
  {
    id: 'duck-daisies', label: 'Daisy chain', slot: 'neck', for: BOTH, about: 'Eleven daisies, each through the stalk of the last. Not to be eaten before the photograph.',
    channels: { petal: cloth_('#fbf7ec'), middle: cloth_('#eab42f'), stalk: felt('#5b8a45') },
    build(k) {
      const a = neckRing(k, k.opt('age') !== 'grown' ? 0.45 : k.opt('kind') === 'swan' ? 0.1 : 0.16), n = a.ahead.clone().add(new Vector3(0, 0.1, -0.5)).normalize(), count = k.opt('kind') === 'swan' ? 9 : 11, q = k.ring(a.at.clone().addScaledVector(a.ahead, -a.r * 0.1), n, count * 4, a.r * 0.1), size = a.r * 0.34;
      sweep(k.sink('stalk'), q.map((e, i) => e.p.clone().addScaledVector(n, Math.sin(i * 1.9) * a.r * 0.05)), a.r * 0.045, (p) => k.skinAt(p), { closed: true, cols: 6 });
      k.press(q.map((e) => e.p), size * 0.9);
      for (let i = 0; i < count; i++) {
        const e = q[i * 4 + 2], s = k.skinAt(e.p), z = e.n.clone().add(new Vector3(0, 0.25, 0)).normalize(), x = n.clone().cross(z).normalize(), y = new Vector3().crossVectors(z, x), c = e.p.clone().addScaledVector(e.n, a.r * 0.09).addScaledVector(n, (i % 2 ? 1 : -1) * a.r * 0.07), m = size * (0.86 + 0.24 * ((i * 0.618) % 1));
        for (let j = 0; j < 11; j++) { const w = (j / 11) * TAU + i, d = x.clone().multiplyScalar(Math.cos(w)).addScaledVector(y, Math.sin(w)); k.lock(c.clone().addScaledVector(d, m * 0.1), d.clone().addScaledVector(z, 0.16 + 0.1 * (j % 2)), { len: m * 0.92, wide: m * 0.17, thick: 0.34, belly: 0.72, droop: 0.06, skin: s, sink: 'petal', flat: z.clone().cross(d) }); }
        k.bead('middle', c.clone().addScaledVector(z, m * 0.1), [m * 0.27, m * 0.27, m * 0.27], s, { rows: 6, cols: 10 });
        k.lock(e.p, x.clone().addScaledVector(z, 0.2), { len: m * 0.8, wide: m * 0.14, thick: 0.4, skin: s, sink: 'stalk' });
      }
    },
  },
  {
    id: 'duck-lifering', label: 'Life ring', slot: 'body', about: 'Cork and canvas, with a rope round it. He says it is only for the look of it.',
    channels: { ring: rubber('#d8452e'), band: cloth_('#f4eee0'), rope: straw('#d8bd85') },
    build(k) {
      // round the breast before the wings, on a slant, and as round as a ring has to be
      const T = trunk(k), L = k.b('length'), kind = kindOf(k.traits.options), n = new Vector3(0, 0.52, 0.86), c = v3(T(0, kind === 'young' ? 0.04 : 0.03, (kind === 'young' ? 0.1 : 0.17) * L)), N = 48, q = k.ring(c, n, N), up = new Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize(), x = new Vector3(1, 0, 0), wide = Math.max(...q.map((e) => Math.abs(e.p.clone().sub(c).dot(x)))), hi = Math.max(...q.map((e) => e.p.clone().sub(c).dot(up))), lo = Math.min(...q.map((e) => e.p.clone().sub(c).dot(up))), t = wide * 0.3;
      const mid = c.clone().addScaledVector(up, (hi + lo) / 2), H = (hi - lo) / 2 + t * 0.72, W = wide + t * 0.72, s = k.on('Chest'), at = (a: number, R = 1) => mid.clone().addScaledVector(up, Math.cos(a) * H * R).addScaledVector(x, Math.sin(a) * W * R), out = (a: number) => up.clone().multiplyScalar(Math.cos(a) * W).addScaledVector(x, Math.sin(a) * H).normalize();
      sweep(k.sink('ring'), Array.from({ length: 56 }, (_, i) => at((i / 56) * TAU)), t, s, { closed: true, cols: 14 });
      k.press(Array.from({ length: 56 }, (_, i) => at((i / 56) * TAU, 0.82)), t * 1.15);
      const bands = [0.25, 0.75, 1.25, 1.75].map((f) => f * Math.PI);
      for (const b of bands) {
        const arc = Array.from({ length: 9 }, (_, i) => at(b + (i / 8 - 0.5) * 0.42));
        sweep(k.sink('band'), arc, t * 1.045, s, { cols: 14, caps: true });
        for (const e of [0, 8]) { const d = arc[Math.min(8, e + 1)].clone().sub(arc[Math.max(0, e - 1)]).normalize(), o = out(b), y = new Vector3().crossVectors(d, o); sweep(k.sink('rope'), Array.from({ length: 16 }, (_, i) => arc[e].clone().addScaledVector(o, Math.cos((i / 16) * TAU) * t * 1.07).addScaledVector(y, Math.sin((i / 16) * TAU) * t * 1.07)), t * 0.07, s, { closed: true, cols: 5 }); }
      }
      // the rope hangs in slack loops from band to band
      const rope: Vector3[] = [];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 10; j++) { const f = j / 10, a = bands[i] + f * Math.PI * 0.5; rope.push(at(a).addScaledVector(out(a), t * (1.13 + (out(a).y > 0.4 ? -0.02 : 0.24) * Math.sin(Math.PI * f))).addScaledVector(n, t * (out(a).y > 0.4 ? -0.5 : 0.3) * Math.sin(Math.PI * f))); }
      for (const o of [0, Math.PI]) sweep(k.sink('rope'), rope.map((p, i) => p.clone().addScaledVector(out(bands[0] + (i / 40) * TAU), Math.cos(i * 1.7 + o) * t * 0.045).addScaledVector(n, Math.sin(i * 1.7 + o) * t * 0.045)), t * 0.075, s, { closed: true, cols: 6 });
    },
  },
  {
    id: 'duck-satchel', label: 'Post satchel', slot: 'back', about: 'A leather bag between the wings with a letter looking out of it. Air mail, or, in a headwind, not.',
    channels: { leather: leather('#8a5530'), strap: leather('#5f3a22'), brass: metal('#d3ab53'), paper: cloth_('#f4ecd6'), seal: { kind: 'plastic', color: '#b0322b' } },
    build(k) {
      const g = k.need('girth'), T = trunk(k), kind = kindOf(k.traits.options), L = k.b('length'), slope = birdOf(k.skel).slope, z0 = kind === 'young' ? -0.03 : -0.02, top = k.flesh.hit(T(0, 0, z0 * L), [0, 1, 0], 1, true) ?? k.need('saddle').at, r = g.r * (kind === 'young' ? 0.62 : 0.5), s = k.on('Body'), q = ((slope - 4) * Math.PI) / 180, U = new Vector3(0, Math.cos(q), -Math.sin(q)), Z = new Vector3(0, Math.sin(q), Math.cos(q)), c = top.clone().addScaledVector(U, r * 0.2), P = (x: number, y: number, z: number) => c.clone().add(new Vector3(x * r, 0, 0)).addScaledVector(U, y * r).addScaledVector(Z, z * r);
      // a soft box, fuller at the bottom, lying on the back with its flap behind
      const body = (g2: number) => (u: number, v: number, o: Vector3) => { const a = u * TAU, e = Math.pow(Math.abs(Math.cos(a)), 0.5) * Math.sign(Math.cos(a)), f = Math.pow(Math.abs(Math.sin(a)), 0.5) * Math.sign(Math.sin(a)), h = v, w = (1.12 - 0.1 * h + 0.05 * Math.sin(h * 3)) * g2; o.copy(P(e * w, h * 1.0, f * 0.82 * (1.02 - 0.12 * h) * g2)); };
      sheet(k.sink('leather'), 8, 40, body(1), () => s, (p) => p.clone().sub(P(0, 0.5, 0)), true);
      for (const [y, e] of [[0.0, 0.09], [0.97, 0.07]]) sweep(k.sink('strap'), Array.from({ length: 40 }, (_, i) => { const o = new Vector3(); body(1.0)(i / 40, y, o); return o; }), r * e, s, { closed: true, cols: 7 });
      // the flap over it, with a stitched edge and two straps
      const flap = (u: number, v: number, o: Vector3, l = 0) => { const a = u * 2 - 1, over = smoothstep(0, 0.5, v), dn = Math.max(0, v - 0.42) / 0.58, x = a * (1.12 - 0.12 * dn * dn * Math.abs(a)), z = lerp(0.8, -0.84, Math.min(1, v / 0.45)) - 0.1 * smoothstep(0.4, 0.6, v) + 0.02 * dn, y = 1.0 + 0.12 * Math.sin(Math.PI * Math.min(1, v / 0.45)) - dn * (0.72 - 0.16 * a * a) + 0.02 * over; o.copy(P(x, y + l * (1 - dn), z - l * smoothstep(0.35, 0.5, v))); };
      for (const e of [0.06, 0]) sheet(k.sink('leather'), 14, 10, (u, v, o) => flap(u, v, o, e), () => s, e ? (p) => p.clone().sub(P(0, 0.3, 0)) : (p) => P(0, 0.3, 0).sub(p));
      const rim: Vector3[] = [];
      for (let i = 0; i <= 12; i++) { const o = new Vector3(); flap(0, 0.2 + (i / 12) * 0.8, o, 0.03); rim.push(o); }
      for (let i = 1; i < 12; i++) { const o = new Vector3(); flap(i / 12, 1, o, 0.03); rim.push(o); }
      for (let i = 12; i >= 0; i--) { const o = new Vector3(); flap(1, 0.2 + (i / 12) * 0.8, o, 0.03); rim.push(o); }
      sweep(k.sink('strap'), rim, r * 0.045, s, { cols: 6, caps: true });
      for (const u of [0.24, 0.76]) {
        const w = Array.from({ length: 8 }, (_, i) => { const o = new Vector3(); flap(u, 0.42 + (i / 7) * 0.6, o, 0.1); return o; });
        w.push(w[7].clone().addScaledVector(U, -r * 0.14));
        sweep(k.sink('strap'), w, () => [r * 0.035, r * 0.1], s, { cols: 6, caps: true, up: new Vector3(1, 0, 0).cross(U).normalize() });
        const b = w[6], X = new Vector3(1, 0, 0), e = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => b.clone().addScaledVector(X, i * r * 0.14).addScaledVector(U, j * r * 0.12).addScaledVector(Z, -r * 0.06));
        for (let i = 0; i < 4; i++) k.cord('brass', [e[i], e[i].clone().lerp(e[(i + 1) % 4], 0.5), e[(i + 1) % 4]], r * 0.026, s, { cols: 6 });
        k.cord('brass', [b.clone().addScaledVector(Z, -r * 0.07).addScaledVector(X, -r * 0.13), b.clone().addScaledVector(Z, -r * 0.08).addScaledVector(X, r * 0.02)], r * 0.02, s, { cols: 5 });
      }
      // letters looking out at the side
      for (const [x, z, a, ch] of [[1.02, 0.25, -0.5, 0], [1.0, -0.2, -0.28, 1]] as const) {
        const ax = new Vector3(Math.cos(a), 0, 0).addScaledVector(U, -Math.sin(a)), ay = new Vector3(Math.sin(a), 0, 0).addScaledVector(U, Math.cos(a)), o = P(x - 0.25, 0.78, z);
        for (const g2 of [1, -1]) sheet(k.sink('paper'), 1, 1, (u, v, out) => { out.copy(o).addScaledVector(ax, u * r * 0.75).addScaledVector(ay, (v - 0.3) * r * 0.62).addScaledVector(Z, g2 * r * 0.012); }, () => s, Z.clone().multiplyScalar(g2));
        if (!ch) k.bead('seal', o.clone().addScaledVector(ax, r * 0.55).addScaledVector(ay, r * 0.12).addScaledVector(Z, r * 0.02), [r * 0.08, r * 0.08, r * 0.03], s, { rows: 5, cols: 9 });
      }
      // one strap before the wings, one under the belly behind the legs' feathers
      const n = Z.clone().add(new Vector3(0, 0.62, 0)), t = r * 0.055, w = r * 0.24, f = k.strap('strap', T(0, 0, (kind === 'young' ? 0.09 : 0.155) * L), n, { wide: w, thick: t, off: 0.004 }), m = f[Math.round(f.length * 0.5)], y = new Vector3().crossVectors(m.n, new Vector3(1, 0, 0)).normalize(), e = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => m.p.clone().addScaledVector(m.n, t * 0.4).add(new Vector3(i * w * 0.5, 0, 0)).addScaledVector(y, j * w * 0.68)), sk = k.skinAt(m.p);
      for (let i = 0; i < 4; i++) k.cord('brass', [e[i], e[i].clone().lerp(e[(i + 1) % 4], 0.5), e[(i + 1) % 4]], w * 0.1, sk, { cols: 6 });
      for (const g2 of [1, -1]) { const a = f[Math.round(f.length * (g2 > 0 ? 0.07 : 0.93)) % f.length], b = P(0.55 * g2, 0.1, 0.84); k.cord('strap', [a.p, a.p.clone().lerp(b, 0.5).addScaledVector(U, r * 0.1), b], [t * 0.7, w * 0.42], (p) => k.trunkAt(p)); }
    },
  },
  {
    id: 'duck-boots', label: 'Puddle boots', slot: 'feet', for: BOTH, about: 'Red rubber boots, made on a last nobody else could use: wide enough for a web. She likes the noise they make.',
    channels: { rubber: rubber('#c23a35'), sole: rubber('#35302e'), band: rubber('#f1e4c4') },
    build(k) {
      const all = birdOf(k.skel).joints.toes ?? {}, toe = (n: 'In' | 'Mid' | 'Out' | 'Back'): [number, number] => all[n] ?? [0.1, 0];
      k.sides((s, side) => {
        const b = v3(k.j(side + 'Toe')), h = v3(k.j(side + 'Foot')), S = (o: Record<string, number>) => k.skel.skin(Object.fromEntries(Object.entries(o).map(([n, w]) => [side + n, w]))), len = toe('Mid')[0] + 0.03, heel = 0.036, R0 = 0.034, edgeOf = (n: 'In' | 'Out'): number => Math.abs(Math.tan((toe(n)[1] * Math.PI) / 180)), kIn = edgeOf('In'), kOut = edgeOf('Out');
        // its outline is the web's, rounded: how far it goes to both sides, and how high it stands there
        const round = (v: number) => Math.pow(Math.max(0, 1 - Math.pow(clamp((v - 0.74) / 0.26, 0, 1), 2.6)), 0.5) * Math.sqrt(clamp(v / 0.1, 0, 1)), wideAt = (z: number, e: number) => R0 * lerp(1, 0.7, clamp(z / len, 0, 1)) + Math.max(0, z) * e * 0.93, line = (v: number): [number, number, number, number] => { const z = lerp(-heel, len, v), q = round(v); return [z, wideAt(z, kIn) * q, wideAt(z, kOut) * q, lerp(0.05, 0.03, smoothstep(0.25, 0.8, v)) * Math.pow(q, 0.8)]; };
        const skin = (x: number, z: number) => { const w = smoothstep(0.18, 0.4, z / len), e = smoothstep(0.52, 0.78, z / len), o = clamp((x * s) / Math.max(0.02, z * (x * s > 0 ? kOut : kIn)), -1, 1), near = o > 0 ? 'Out' : 'In', mid = 1 - Math.abs(o), W: Record<string, number> = { Toe: 1 - w }; for (const [n, q] of [['Mid', mid], [near, 1 - mid]] as const) if (q > 0) (W[`Toe${n}`] = w * q * (1 - e)), (W[`Tip${n}`] = w * q * e); return S(W); };
        const rows = 20, cols = 18, P = new Float32Array((rows + 1) * cols * 3), H = new Float32Array(P.length), sk: Float32Array[] = [];
        for (let i = 0; i <= rows; i++) { const [z, wi, wo, y] = line(i / rows); for (let j = 0; j < cols; j++) { const q = (j / cols) * TAU, c = Math.cos(q), n = Math.sin(q), px = Math.sign(c) * Math.pow(Math.abs(c), 0.7) * (c * s > 0 ? wo : wi), rib = 1 + 0.16 * Math.cos(clamp(px * s / Math.max(0.01, c * s > 0 ? wo : wi), -1, 1) * TAU) * smoothstep(0.35, 0.8, i / rows), py = 0.008 + (n > 0 ? Math.pow(n, 0.75) * y * rib : 0), o = (i * cols + j) * 3; P.set([b.x + px, py, b.z + z], o); H.set([c, n > 0 ? n : -0.4, i < 2 ? -0.6 : i > rows - 3 ? 0.8 : 0], o); sk.push(skin(px, z)); } }
        addGrid(k.sink('rubber'), rows + 1, cols, P, (i, j) => sk[i * cols + j], { closed: true, hint: H });
        const edge = Array.from({ length: 48 }, (_, i) => { const f = (i / 48) * 2, v = f < 1 ? f : 2 - f, [z, wi, wo] = line(clamp(v, 0.012, 0.988)); return new Vector3(b.x + (f < 1 ? wo * s : -wi * s) * 1.03, 0.0068, b.z + z); });
        sweep(k.sink('sole'), edge, () => [0.0068, 0.0068], (p) => skin(p.x - b.x, p.z - b.z), { closed: true, cols: 6 });
        // the leg of it, wide at the top, with a turned rim
        const up = h.clone().sub(b).setLength(1), at = (f: number) => b.clone().add(new Vector3(0, 0.014, 0.002)).lerp(h.clone().addScaledVector(up, 0.012), f), R = (f: number) => lerp(R0 + 0.001, 0.045, f) - 0.006 * Math.exp(-(((f - 0.36) / 0.18) ** 2)), leg = (f: number) => { const w = smoothstep(0.02, 0.34, f); return S({ Toe: 1 - w, Foot: w }); }, pts = Array.from({ length: 13 }, (_, i) => at(0.1 + (i / 12) * 0.9));
        sweep(k.sink('rubber'), pts, (f) => R(0.1 + f * 0.9), (_p, f) => leg(0.1 + f * 0.9), { cols: 16, up: new Vector3(0, 0, 1) });
        const top = at(1), x = new Vector3(1, 0, 0), y = new Vector3().crossVectors(up, x).normalize(), circle = (c: Vector3, r: number) => Array.from({ length: 24 }, (_, i) => c.clone().addScaledVector(x, Math.cos((i / 24) * TAU) * r).addScaledVector(y, Math.sin((i / 24) * TAU) * r));
        sweep(k.sink('band'), circle(top, R(1) + 0.001), () => [0.0045, 0.0085], leg(1), { closed: true, cols: 7, up });
        sweep(k.sink('band'), circle(at(0.78), R(0.78) + 0.0005), 0.0022, leg(0.78), { closed: true, cols: 5, up });
        const S2 = k.sink('sole'), n0 = S2.count;
        S2.vertex(top.clone().addScaledVector(up, -0.008), up, 0, 0, leg(1));
        circle(top.clone().addScaledVector(up, -0.004), R(1)).forEach((p) => S2.vertex(p, up, p.x * 4, p.z * 4, leg(1)));
        for (let i = 0; i < 24; i++) S2.idx.push(n0, n0 + 1 + ((i + 1) % 24), n0 + 1 + i);
      });
    },
  },
];

registerSpecies({
  id: 'duck',
  label: 'Duck, goose and swan',
  about: 'Whatever has a flat bill, webbed feet and an opinion: ducks, geese and swans, and their young.',
  group: 'water',
  plan: 'bird',
  scale: 0.56,
  sliders: {
    neck: { label: 'Neck', min: 0.7, max: 1.6 },
    bulk: { label: 'Bulk', min: 0.65, max: 1.45 },
    length: { label: 'Length', min: 0.8, max: 1.25 },
    legs: { label: 'Legs', min: 0.7, max: 1.6 },
    head: { label: 'Head', min: 0.8, max: 1.5 },
    bill: { label: 'Bill', min: 0.6, max: 1.4 },
    stance: { label: 'Stance', min: -4, max: 52, def: 0 },
    wings: { label: 'Wings', min: 0.7, max: 1.35 },
    tail: { label: 'Tail', min: 0.6, max: 1.8 },
    feet: { label: 'Feet', min: 0.75, max: 1.4 },
  },
  options: {
    kind: { label: 'Kind', values: ['duck', 'goose', 'swan'] },
    age: { label: 'Age', values: ['grown', 'young'] },
    tail: { label: 'Tail', values: ['plain', 'curls'] },
    face: { label: 'Face', values: ['smooth', 'knob', 'warts'] },
    crest: { label: 'Crest', values: ['none', 'pompon', 'mane'] },
    sails: { label: 'On the back', values: ['none', 'sails', 'ruffles'] },
  },
  patterns: ['plain', 'drake', 'scalloped', 'edged', 'darkneck', 'mandarin', 'pied'],
  shapedBy: ['pattern'],
  colors: { coat: '#cbc6ba', back: '#8d7f6f', breast: '#7a3c28', head: '#1f6b4c', sheen: '#3c4f8f', ring: '#f4efe2', tail: '#e9e4d8', wing: '#8f8274', primary: '#4f463d', mirror: '#2f58b5', dark: '#2a2624', light: '#f3eee1', crest: '#1f6b4c', sail: '#e0812c', face: '#c8322b', eyes: '#4a2a1a', beak: '#d9b53c', beakMark: '#2b2723', beakTip: '#2f2a24', mouth: '#a3554a', tongue: '#d98a80', legs: '#e8792c', scale: '#a34c18', claws: '#3a2f28' },
  breeds: {
    mallard: { label: 'Mallard drake', about: 'A green head, a white collar and two curls in his tail: he knows how he looks.', options: { tail: 'curls' }, pattern: 'drake' },
    mallardduck: { label: 'Mallard duck', about: 'Brown as last year\'s reeds, every feather edged, and the loudest quack on the pond.', size: 0.94, pattern: 'scalloped', colors: { coat: '#a9794c', back: '#8a5f3b', breast: '#ab7a4a', head: '#c39c6c', ring: '#c39c6c', tail: '#b58c5c', wing: '#94694a', primary: '#5a4535', dark: '#46301f', light: '#dcbb8a', beak: '#dd8a3a', beakMark: '#5a4030', beakTip: '#4a3a2c' } },
    farm: { label: 'White farm duck', about: 'Broad, white and always hungry.', size: 1.15, body: { bulk: 1.2, stance: 12, length: 0.98, neck: 1.12, head: 1.05, tail: 1.05 }, options: { tail: 'curls' }, colors: { coat: '#f4f0e6', back: '#f4f0e6', breast: '#f6f2e8', head: '#f8f5ec', ring: '#f8f5ec', tail: '#f4f0e6', wing: '#efeade', primary: '#ebe6d9', mirror: '#efeade', dark: '#c9c2b2', light: '#fdfbf4', crest: '#f8f5ec', eyes: '#3b5f8c', beak: '#f0a23a', beakTip: '#e8b765', beakMark: '#f0a23a', legs: '#ee7f2b' } },
    mandarin: { label: 'Mandarin', about: 'Dressed for a wedding from October to June.', size: 0.82, body: { bill: 0.72, head: 1.14, length: 0.93, neck: 0.9, tail: 1.1 }, options: { crest: 'mane', sails: 'sails' }, pattern: 'mandarin', colors: { coat: '#c98f4a', back: '#6a5a45', breast: '#5b2d59', head: '#f3ead8', ring: '#c4632b', tail: '#6b5c48', wing: '#6d5e4b', primary: '#54493c', mirror: '#2d6f86', crest: '#2f6a57', sheen: '#7a3b2c', sail: '#e2822d', beak: '#d1343a', beakMark: '#d1343a', beakTip: '#f0dcc6', legs: '#d9a43c', scale: '#94681d', eyes: '#2c1a14' } },
    muscovy: { label: 'Muscovy', about: 'Heavy, warty and wagging his tail: he hisses where the others quack.', size: 1.3, body: { bulk: 1.18, length: 1.14, neck: 1.02, tail: 1.6, head: 1.04, legs: 0.95, bill: 0.94 }, options: { face: 'warts' }, pattern: 'pied', colors: { coat: '#232826', back: '#1f2926', breast: '#2b2c2a', head: '#262a29', ring: '#262a29', tail: '#1e2624', wing: '#22302b', primary: '#20302b', mirror: '#2f6a55', dark: '#16191a', light: '#f3efe5', sheen: '#2f6a55', eyes: '#c79a3a', beak: '#d98d86', beakMark: '#3a2c2c', beakTip: '#e6b0a2', legs: '#5c5a50', scale: '#33322c' } },
    runner: { label: 'Runner', about: 'A bottle on two legs, that never flies and never walks if it can run.', size: 1.02, body: { stance: 46, neck: 1.42, bulk: 0.76, length: 1.06, legs: 1.25, head: 0.96, tail: 0.9, wings: 0.86 }, options: { tail: 'curls' }, pattern: 'edged', colors: { coat: '#d9a566', back: '#c98f52', breast: '#dcae74', head: '#8a5c38', ring: '#f5eee0', tail: '#a26d40', wing: '#cc955a', primary: '#f1e8d6', mirror: '#8a5c38', dark: '#8f5f36', light: '#f5ead4', crest: '#8a5c38', beak: '#8a9a5a', beakMark: '#5e6b3a', beakTip: '#3b3a28', legs: '#df7d34' }, manner: { neck: 4 } },
    greylag: { label: 'Greylag goose', about: 'Grey, wild and sure of where south is.', size: 1.5, options: { kind: 'goose' }, pattern: 'edged', colors: { coat: '#9a8d7d', back: '#7d7063', breast: '#a99c8b', head: '#8a7b6a', ring: '#8a7b6a', tail: '#efe9dc', wing: '#857a70', primary: '#4c443d', mirror: '#5b5047', dark: '#584c42', light: '#dcd2c0', eyes: '#4a2c1c', beak: '#e78a45', beakMark: '#e78a45', beakTip: '#f0e2cc', legs: '#e39a86', scale: '#a55e4c' } },
    farmgoose: { label: 'White goose', about: 'Better than any dog at the gate.', size: 1.62, body: { bulk: 1.24, neck: 1.08, legs: 0.86, length: 1.02 }, options: { kind: 'goose', face: 'knob' }, colors: { coat: '#f3efe5', back: '#efeadf', breast: '#f5f1e8', head: '#f7f4eb', ring: '#f7f4eb', tail: '#f3efe5', wing: '#eee9dd', primary: '#e9e3d5', mirror: '#eee9dd', dark: '#c6bfae', light: '#fdfbf4', eyes: '#5b86b4', beak: '#ee8a2e', beakMark: '#ee8a2e', beakTip: '#f3cf9b', face: '#ee8a2e', legs: '#ec8030' } },
    darkneck: { label: 'Dark-necked goose', about: 'A black stocking over the neck and a white strap under the chin.', size: 1.58, body: { neck: 1.2, bulk: 1.02, length: 1.04, bill: 0.86 }, options: { kind: 'goose' }, pattern: 'darkneck', colors: { coat: '#8f7a62', back: '#6d5a48', breast: '#cdbfa8', head: '#242222', ring: '#242222', tail: '#262322', wing: '#75624e', primary: '#3b332c', mirror: '#5a4a3b', dark: '#4e4033', light: '#efe6d4', eyes: '#3a2418', beak: '#2a2725', beakMark: '#2a2725', beakTip: '#3b3733', legs: '#37332f', scale: '#151312', claws: '#1e1b19' } },
    swan: { label: 'Mute swan', about: 'White, silent and not to be crossed: the pond is his.', size: 2.1, options: { kind: 'swan', face: 'knob' }, colors: { coat: '#f7f5ee', back: '#f7f5ee', breast: '#faf8f2', head: '#fbf9f3', ring: '#fbf9f3', tail: '#f7f5ee', wing: '#f5f2ea', primary: '#f1ede3', mirror: '#f5f2ea', dark: '#c9c5ba', light: '#ffffff', eyes: '#3a2418', beak: '#ea7a2e', beakMark: '#231f1d', beakTip: '#2a2522', face: '#231f1d', legs: '#46423e', scale: '#211e1c', claws: '#1e1b19' } },
    blackswan: { label: 'Black swan', about: 'Curled feathers over the back, a red bill, and nobody believes in him until they meet him.', size: 1.9, body: { neck: 1.18, bulk: 0.95, length: 0.95, head: 0.96 }, options: { kind: 'swan', sails: 'ruffles' }, pattern: 'edged', colors: { coat: '#2b2a2e', back: '#26252a', breast: '#2f2e33', head: '#29282c', ring: '#29282c', tail: '#242327', wing: '#2d2c31', primary: '#f1ece2', mirror: '#2d2c31', dark: '#17161a', light: '#6d6a72', eyes: '#c8352c', beak: '#c9302f', beakMark: '#f3e6dc', beakTip: '#e8c7ba', legs: '#3b3836', scale: '#1b1918', claws: '#171514' } },
    duckling: { label: 'Duckling', about: 'Yellow, brown and in a hurry not to be last.', size: 0.42, options: { age: 'young' }, pattern: 'drake', colors: { coat: '#f0cb55', back: '#7a5a2f', breast: '#f5d871', head: '#f5d364', ring: '#f5d364', tail: '#8a6635', wing: '#8f6d3a', primary: '#8f6d3a', dark: '#5f4423', light: '#fbe99c', eyes: '#2a1a12', beak: '#c98f4c', beakMark: '#a97038', beakTip: '#8b5a2b', legs: '#d58a3c', scale: '#93571c', claws: '#6b4520' }, manner: { tempo: 1.3 } },
    cygnet: { label: 'Cygnet', about: 'Grey, fluffy, and told once too often what he is not.', size: 0.72, body: { neck: 1.75, length: 1.06, head: 0.84, feet: 1.05 }, options: { kind: 'swan', age: 'young' }, colors: { coat: '#b9b4ad', back: '#a49e97', breast: '#d9d4cb', head: '#c4beb6', ring: '#c4beb6', tail: '#a8a29a', wing: '#ada79f', primary: '#a59f97', dark: '#6f6a64', light: '#efebe2', eyes: '#241814', beak: '#4d4a4c', beakMark: '#3a373a', beakTip: '#6b6668', legs: '#5a5753', scale: '#2f2c2a', claws: '#35312e' }, manner: { tempo: 1.15 } },
  },
  fur: { len: 0.036, gap: 0.0078, much: 0.3, dark: 0.17, light: 0.14 },
  channels: { ...BIRD_CHANNELS, knob: { kind: 'leather', color: 'face' } },
  manner: { tail: 0, graze: 52 },
  gaits: { walk: { stride: 1.35, time: 1.1, lift: 0.34, down: 0.6, curl: 17, tip: 13, sway: 0.05 }, trot: { stride: 2.2, time: 0.74, lift: 0.4, curl: 20, tip: 16 }, stalk: { lift: 0.3, curl: 15, tip: 10 }, bound: { stride: 1.7, time: 0.62, lift: 0.3 }, march: { stride: 1.45, time: 1.5, lift: 0.5, ahead: [0, 0.06], down: 0.54, curl: 0, tip: 18, sway: 0.05, roll: 5, bend: 2, bob: { much: 0.03, times: 2, at: 0.25 } } },
  clips: CLIPS,
  wear: WEAR,

  skeleton(t) {
    const kind = kindOf(t.options);
    return bird(jointsOf(t), { bob: 0.06, waddle: kind === 'goose' ? 2.6 : kind === 'swan' ? 3 : 3.8, legs: 'behind', neck: 1, fan: 26, open: { arm: -14, fore: 26, hand: -24, quills: [-98, -94, -84, -66, -36] }, beat: { rate: kind === 'swan' ? 2.6 : kind === 'goose' ? 3.6 : 6, up: 52, down: 40, fold: 0.6 } });
  },

  flesh(k) {
    const f = k.flesh, t = k.traits, kind = kindOf(t.options), B = buildOf(t), w = k.b('bulk'), deep = 0.45 + 0.55 * w, L = k.b('length'), hs = headOf(t), T = trunk(k), h = k.local('Head', hs), names = k.skel.roles.neck, n = names.map((b) => k.j(b)), tr = k.j('Tail1');
    f.cell = kind === 'young' ? 0.0135 : 0.0125;
    f.tube({ part: 'trunk', bones: ['Chest', 'Body', 'Hips'], k: 0.05, keys: [
      ...B.trunk.map(([z, y, s, u, d]) => ({ p: T(0, y * deep, z * L), r: [s * w, u * (0.6 + 0.4 * w), d * deep] as V3 })),
      { p: [0, tr[1] - 0.006, tr[2] + 0.004], r: B.stern },
    ] });
    const thick = 0.75 + 0.25 * w;
    f.tube({ part: 'neck', bones: ['Chest', ...names, 'Head'], k: 0.045, keys: [
      { p: [0, lerp(n[0][1], k.j('Chest')[1], 0.35), lerp(n[0][2], k.j('Chest')[2], 0.3)], r: B.neck[0] * thick },
      ...n.map((p, i) => ({ p, r: B.neck[i + 1] * (i ? 0.5 + 0.5 * thick : thick) })),
      { p: h(0, kind === 'swan' ? -0.002 : 0.008, 0.012), r: B.neck[B.neck.length - 1] * hs * 0.92 },
    ] });
    const ball = ([y, z, a, b, c]: [number, number, number, number, number], kk: number, turn = 0) => f.ball({ part: 'head', bone: 'Head', at: h(0, y, z), r: [a * hs, b * hs, c * hs], k: kk * hs, turn: [turn, 0, 0] });
    ball(B.skull, 0.03, kind === 'swan' ? 26 : 6);
    ball(B.cheek, 0.028, kind === 'swan' ? 34 : 10);
    // a brow over the eye, that gives it its look
    const e = k.j('LeftEye'), r = B.eye * hs;
    if (kind !== 'young') f.both(() => f.ball({ part: 'head', bone: 'Head', at: [e[0] * 0.86, e[1] + r * 0.98, e[2] - r * 0.1], r: [r * 0.55, r * 0.42, r * 1.25], k: r * 0.9, turn: [8, 0, 0] }));
    if (k.opt('face') === 'warts') {
      // bare lumpy skin from the bill back past the eye
      const c = h(0, 0.045, 0.075);
      f.relief((x, y, z) => { const d = Math.hypot((y - c[1]) / 0.052, (z - c[2]) / 0.06) / hs; return d > 1.15 || Math.abs(x) < 0.006 ? 0 : (1 - smoothstep(0.75, 1.1, d)) * (0.002 + 0.008 * Math.max(0, 1 - cells(x, y, z, 0.021 * hs, 3).d * 2.1)) * hs; }, 0.011 * hs);
    }
    if (kind === 'goose' && t.pattern !== 'darkneck') {
      // the feathers of a goose's neck lie in slanting furrows
      const c = curve([...n, k.j('Head')].map(v3)), y0 = n[0][1], y1 = k.j('Head')[1];
      f.relief((x, y, z) => { const v = (y - y0) / (y1 - y0); if (v < 0.02 || v > 1) return 0; const a = Math.atan2(x, z - c(v).z); return -0.0042 * (0.5 + 0.5 * Math.cos(Math.abs(a) * 11 + v * 16)) * smoothstep(0.02, 0.16, v) * (1 - smoothstep(0.84, 1, v)); }, 0.001);
    }
    legs(k, { thigh: [B.thigh[0] * (0.6 + 0.4 * w), B.thigh[1]], drum: [B.shank * 1.6, B.shank * 1.8], shank: B.shank, toe: B.toe });
    f.finer('y', h(0, -0.04, 0)[1], h(0, 0.12, 0)[1], kind === 'young' ? 1.3 : kind === 'swan' ? 1.9 : 1.6);
  },

  paint(p, c, t) {
    if ((p.part === 'shank' || p.part === 'toe') && !p.on) { scales(p, c.legs, c.scale); p.on = 'skin'; return; }
    if (p.on === 'bill') return paintBill(p, c, t);
    const b = barb(p);
    if (b) return plume(p, b, c, t);
    if (kindOf(t.options) === 'young') return paintDown(p, c, t);
    paintSkin(p, c, t);
  },

  parts(k) {
    const t = k.traits, kind = kindOf(t.options), B = buildOf(t), hs = headOf(t), h = k.local('Head', hs), T = trunk(k), L = k.b('length'), w = k.b('bulk'), wl = k.b('wings'), names = k.skel.roles.neck, n0 = k.j(names[0]), young = kind === 'young', r = B.eye * hs;
    k.eye({ at: k.j('LeftEye'), r, dir: [1, 0.04, young ? 0.55 : 0.42], iris: young ? 0.98 : 0.9, pupil: young ? 0.8 : 0.56, lid: young ? 10 : kind === 'goose' ? 20 : 15, slant: kind === 'swan' ? 16 : kind === 'goose' ? 12 : 2, rim: kind === 'swan' ? 0.2 : 0.28, glint: young ? 0.3 : 0.26 });
    bill(k, billOf(t));
    if (young) {
      const o = { len: 0.046, wide: 0.0155, thick: 0.6, gap: 0.0275, rise: 0.38, droop: 0.12, vary: 0.8 }, eye = k.j('LeftEye'), front = billOf(t).at[2] - 0.01;
      k.shag((q) => (q.part === 'trunk' || (q.part === 'neck' && q.s < 0.9) ? 1 : q.part === 'thigh' ? 0.8 : 0), { ...o, way: (_p, n) => [n.x * 0.2, -0.45, -0.9] });
      k.shag((q) => (q.part === 'head' && Math.hypot(Math.abs(q.x) - eye[0], q.y - eye[1], q.z - eye[2]) > r * 1.55 && q.z < front ? 1 : 0), { ...o, len: 0.036, wide: 0.0125, gap: 0.025, rise: 0.3, way: (p, n) => [n.x * 0.2, p.y < h(0, 0.04, 0)[1] ? -0.6 : 0, -0.9] });
      wing(k, { long: B.wing.map((l) => l * wl) as V5, wide: 0.02, primaries: 6, secondaries: 6, tertials: 2, coverts: 2, off: 0.016, thick: 0.022 });
      tailFan(k, { n: 7, len: B.tail * k.b('tail'), wide: 0.016, open: 26, tent: 10, coverts: 1 });
    } else {
      const g = kind === 'swan' ? 0.058 : kind === 'goose' ? 0.05 : 0.049, low = k.j('LeftShin')[1];
      const line = [T(0, 0.01, 0.31 * L), T(0, 0, 0.2 * L), T(0, 0, 0.05 * L), T(0, 0, -0.1 * L), T(0, 0.015, -0.22 * L), k.j('Tail1')];
      plumage(k, { line, gap: g, len: g * 2, wide: g * 0.7, rise: 0.13, where: ({ p, s, part }) => (part === 'head' ? 0 : part === 'neck' ? (p.y > n0[1] + 0.012 ? 0 : 0.55) : (p.y < low ? 0.85 : 1) * lerp(0.62, 1.06, smoothstep(0.02, 0.3, s))) });
      // from the breast into the neck they get smaller and smaller
      const nl = k.j(names[1] ?? 'Head');
      plumage(k, { kind: 'collar', line: [[0, lerp(n0[1], nl[1], 0.55), lerp(n0[2], nl[2], 0.55)], n0, [0, n0[1] - 0.045, n0[2] - 0.03]], gap: g * 0.48, len: g * 0.95, wide: g * 0.33, rise: 0.1, fine: 0, way: (_p, q) => new Vector3(q.x * 0.3, -1, -0.35) });
      tufts(k, 'fluff', (q) => (q.part === 'thigh' && q.s > 0.12 ? (q.s > 0.86 ? 0.65 : 1) : 0), { gap: 0.034, len: 0.066, wide: 0.022, rise: 0.18, way: (_p, q) => [q.x * 0.2, -1, -0.4] });
      const long = B.wing.map((l) => l * wl) as V5;
      hug(k, w, () => wing(k, { long, wide: kind === 'swan' ? 0.036 : 0.031, off: 0.012 + 0.01 * (w - 1), thick: 0.02, tip: kind === 'duck' ? 0.5 : 0.35, primaries: 10, secondaries: kind === 'swan' ? 13 : 11, camber: 0.09, coverts: 3 }));
      const tl = B.tail * k.b('tail');
      tailFan(k, { n: 12, len: (m) => tl * (1.12 - 0.34 * m * m), wide: 0.026 * (0.8 + 0.2 * k.b('tail')), open: 20, tent: 14, droop: 0.02, tip: 0.25, coverts: 2 });
      if (k.opt('tail') === 'curls') curls(k, tl);
      if (k.opt('sails') === 'sails') sails(k);
      if (k.opt('sails') === 'ruffles') ruffles(k);
      if (k.opt('crest') === 'pompon') globe(k, h(0, 0.082, 0.002), 0.05 * hs, 0.016 * hs);
      if (k.opt('crest') === 'mane') mane(k, h, hs);
      if (k.opt('face') === 'knob') knob(k, kind);
      claws(k, 0.017, 0.0052);
    }
    webs(k, 0.93, 0.005);
    places(k, young ? [0.034, 0.03] : [0.018, 0.012]);
    const [, by, bz] = k.j('Body');
    // how deep it lies in the water, for its clips and for a game
    k.anchor('water', { bone: 'Body', at: [0, by - draft(t.options), bz], r: B.trunk[2][2] * w });
  },
  fine: (_x, y, _z, k) => (y > k.j('Head')[1] - 0.05 ? 2.4 : y < 0.12 ? 1.3 : 1),
});
type V5 = [number, number, number, number, number];
type RGBs = Record<string, RGB>;
/** How far under the middle of the trunk the water stands. */
const draft = (o: Record<string, string>): number => ({ duck: 0.055, goose: 0.065, swan: 0.06, young: 0.06 })[kindOf(o)];

// ---- its colours -----------------------------------------------------------------------------------------------------------------------------------
/** Where a place is on the head, in head sizes from its joint. */
const onHead = (p: Spot, t: Traits): [number, number, number] => { const j = faceOf(t), hs = headOf(t); return [Math.abs(p.x) / hs, (p.y - j.head[0]) / hs, (p.z - j.head[1]) / hs]; };
/** What is not feathered in the round: the head and the neck, in short velvet, and what is under the feathers. */
function paintSkin(p: Spot, c: RGBs, t: Traits): void {
  const pat = t.pattern, neck = p.part === 'neck', head = p.part === 'head' || p.on === 'lid', [x, y, z] = onHead(p, t), kind = kindOf(t.options);
  p.set(p.part === 'trunk' ? (p.s < 0.27 ? c.breast : p.ny > 0.4 ? c.back : pat === 'drake' && p.s > 0.84 ? c.dark : c.coat) : p.part === 'thigh' ? c.coat : c.head);
  if (!neck && !head) return void p.tone(0.9);
  const e = buildOf(t).joints, ey = (e.eye[1] - e.head[0]), ez = e.eye[2] - e.head[1];
  if (pat === 'drake') {
    if (neck && p.s < 0.3) p.set(c.breast);
    else if (neck && p.s < 0.42) p.set(c.ring);
    else p.mix(c.sheen, 0.55 * edge(cloud(p.x, p.y, p.z, 0.07, 3) + 0.25 * (z < 0.02 ? 1 : 0) - 0.2 * (y > 0.05 ? 1 : 0), 0.62, 0.12));
  } else if (pat === 'scalloped') {
    // a dark cap and a dark line through the eye
    p.mix(c.dark, 0.6 * edge(noise(p.x, p.y, p.z, 0.013, 5), 0.62, 0.1));
    if (head || (neck && p.s > 0.8)) p.mix(c.dark, 0.85 * Math.max(edge(y, ey + 0.026 - (z - ez) * 0.12, 0.008), (1 - edge(Math.abs(y - ey + 0.004 + (z - ez) * 0.12), 0.0085, 0.005)) * edge(x, 0.02, 0.01)));
  } else if (pat === 'mandarin') {
    if (neck && p.s < 0.34) p.set(c.breast);
    else {
      // orange whiskers over the neck, a white sweep round the eye to the nape, a green and copper cap
      p.set(c.ring);
      const sweep = Math.hypot((y - ey + 0.002) / 0.033, (z - ez + 0.026) / 0.062), cap = edge(y, ey + 0.026 + Math.max(0, ez - z) * 0.1 - Math.max(0, z - ez - 0.008) * 1.5, 0.006);
      if (head) p.mix(c.head, 1 - edge(sweep, 1, 0.08)).mix(c.crest, cap).mix(c.sheen, cap * edge(z, ez + 0.01, 0.01));
      if (neck) p.mix(c.light, 0.35 * edge(noise(p.x, p.y * 0.3, p.z, 0.02, 2), 0.6, 0.1));
    }
  } else if (pat === 'darkneck') {
    if (neck) p.mix(c.breast, 1 - edge(p.s, 0.23 + 0.012 * Math.sin(p.round * 0.09), 0.012));
    // the strap: from behind the eye down under the chin
    const strap = Math.hypot((z - ez + 0.017) / lerp(0.03, 0.019, clamp((y + 0.02) / 0.06, 0, 1)), (y - 0.012) / 0.046);
    if (head || (neck && p.s > 0.75)) p.mix(c.light, 1 - edge(strap, 1, 0.09));
  } else if (pat === 'pied') {
    if (neck) p.mix(c.light, patches(p, 0.09, 0.42, t.seed, 0.03));
    p.mix(c.light, head ? 0.9 * patches(p, 0.05, 0.3, t.seed + 3, 0.03) : 0);
  } else if (pat === 'edged') {
    if (kind === 'duck' && neck) p.mix(c.ring, 1 - edge(p.s, 0.62 + 0.03 * Math.sin(p.round * 0.04), 0.014)).mix(c.breast, 1 - edge(p.s, 0.2, 0.012));
    else if (neck) p.mix(c.dark, 0.16 * edge(noise(p.x, p.y, p.z, 0.03, 4), 0.55, 0.1));
  }
  if (t.options.face === 'warts') { const d = Math.hypot((y - 0.045) / 0.052, (z - 0.075) / 0.06); if (d < 1) p.set(c.face).tone(0.82 + 0.34 * Math.max(0, 1 - cells(p.x, p.y, p.z, 0.021 * headOf(t), 3).d * 1.6)), (p.on = p.on || 'skin'); }
  // a swan's bare face, black from the bill to the eye
  if (kind === 'swan') { const o = billOf(t), S = billShape(o), hs = headOf(t), dy = p.y - o.at[1], dz = p.z - o.at[2], f = (dy * S.dy + dz * S.dz) / hs, up = (dy * S.dz - dz * S.dy) / hs, far = clamp((f + 0.05) / 0.05, 0, 1); p.mix(t.options.face === 'knob' ? c.beakMark : c.beak, edge(f, -0.05, 0.005) * (1 - edge(Math.abs(up - 0.018), lerp(0.001, 0.023, far), 0.004))); }
  if (p.on === 'lid') p.tone(0.86);
}
/** The down of the young. */
function paintDown(p: Spot, c: RGBs, t: Traits): void {
  const [x, y, z] = onHead(p, t), e = buildOf(t).joints, ey = e.eye[1] - e.head[0], ez = e.eye[2] - e.head[1], head = p.part === 'head' || p.on === 'lid';
  p.set(head || p.part === 'neck' ? c.head : c.coat);
  if (!head) p.mix(c.breast, 0.9 * p.under(-8, 34));
  if (t.pattern === 'plain') return void (!head && p.mix(c.back, 0.7 * edge(p.ny, 0.35, 0.3)));
  // a wild duck's: a dark back with four yellow spots, a cap, and a line through the eye
  if (p.part === 'trunk') { p.mix(c.back, edge(p.ny + 0.14 * noise(p.x, p.y, p.z, 0.05, 2) - 1.4 * Math.max(0, p.nz - 0.1), 0.2, 0.08)); for (const at of [0.045, -0.17]) p.mix(c.light, 1 - edge(Math.hypot(Math.abs(p.x) - 0.105, (p.z - at) * 0.9), 0.042, 0.015)); }
  if (p.part === 'neck') p.mix(c.back, edge(p.round, 40, 14) * (p.nz < 0.1 ? 1 : 0));
  if (head) p.mix(c.back, Math.max(edge(y, ey + 0.046 - (z - ez) * 0.1, 0.012), (1 - edge(Math.abs(y - ey + 0.002), 0.012, 0.006)) * edge(x, 0.03, 0.01) * (z > ez ? 0.9 : 1)));
}
function paintBill(p: Spot, c: RGBs, t: Traits): void {
  const o = billOf(t), S = billShape(o), dy = p.y - o.at[1], dz = p.z - o.at[2], f = (dy * S.dy + dz * S.dz) / S.len, up = dy * S.dz - dz * S.dy, kind = kindOf(t.options), h = Math.max(1e-4, S.h(clamp(f, 0, 1))), v = (up - S.lip(clamp(f, 0, 1))) / h;
  p.set(c.beak);
  if (kind === 'swan') {
    // orange between black: the root, the edges and the slits of the nose; a black swan has a white bar instead
    if (t.options.face === 'knob') p.mix(c.beakMark, Math.max(1 - edge(f, 0.1 + 0.1 * Math.max(0, v), 0.03), 1 - edge(v, 0.12, 0.08)));
    else p.mix(c.beakMark, edge(f, 0.7, 0.03) * (1 - edge(f, 0.8, 0.03)) * edge(v, 0.0, 0.05));
  } else if (t.pattern === 'scalloped') p.mix(c.beakMark, 0.85 * edge(v, 0.42 + 0.3 * noise(p.x, p.y, p.z, 0.02, 2), 0.1) * edge(f, 0.16, 0.05) * (1 - edge(f, 0.74, 0.08)));
  else if (t.pattern === 'pied') p.mix(c.beakMark, Math.max(1 - edge(f, 0.17, 0.04), edge(f, 0.5, 0.05) * (1 - edge(f, 0.72, 0.05))));
  else if (t.pattern !== 'plain' && t.pattern !== 'mandarin' && kind === 'duck') p.mix(c.beakMark, 0.35 * edge(v, 0.6, 0.12) * (1 - edge(f, 0.62, 0.2)));
  // (a darker edge where it lies on the lower one, and a light along its back)
  p.tone(1 - 0.2 * (1 - edge(Math.abs(v), 0.16, 0.12))).tone(v < -0.1 ? 0.86 : 1);
}
/** Ahead of the wings along the trunk (a feather on the flank of a long-legged one may count itself to the first rows). */
const onBreast = (p: Spot, t: Traits): boolean => { const { body: b, chest: c } = faceOf(t), y = c[0] - b[0], z = c[1] - b[1]; return ((p.y - b[0]) * y + (p.z - b[1]) * z) / (y * y + z * z) > 0.35; };
/** One feather's colours. */
function plume(p: Spot, b: Barb, c: RGBs, t: Traits): void {
  const pat = t.pattern, kind = kindOf(t.options), small = b.kind === 'body' || b.kind === 'collar' || b.kind === 'covert' || b.kind === 'lesser' || b.kind === 'fluff' || b.kind === 'under' || b.kind === 'crest' || b.kind === 'uppertail' || b.kind === 'undertail', rim = small ? Math.max(edge(Math.abs(b.u), 0.65, 0.06), edge(b.v, 0.83, 0.04)) : Math.max(edge(Math.abs(b.u), 0.76, 0.12), edge(b.v, 0.93, 0.05)), tip = edge(b.v, 0.83, 0.04), shaft = Math.abs(b.u) < 0.05;
  const onWing = b.kind === 'covert' || b.kind === 'lesser' || b.kind === 'wing' || b.kind === 'tertial', body = b.kind === 'body' || b.kind === 'collar' || b.kind === 'fluff', tail = b.kind === 'tail' || b.kind === 'uppertail' || b.kind === 'undertail', up = p.ny > 0.42;
  p.set(c.coat);
  if (kind === 'young') { p.set(pat === 'plain' ? c.wing : c.back).tone(1 - 0.16 * edge(Math.abs(b.u), 0.85, 0.1)); return; }
  if (body) { if (b.kind === 'collar' || (b.i < 0.3 && onBreast(p, t))) p.set(c.breast); else if (b.kind !== 'fluff' && up) p.set(c.back); else if (b.kind === 'fluff') p.set(c.coat); }
  if (onWing) p.set(c.wing);
  if (tail) p.set(c.tail);
  if (b.kind === 'primary') p.set(c.primary);
  if (b.kind === 'under') p.set(c.light).mix(c.wing, 0.35);
  if (b.kind === 'crest') p.set(c.crest);
  if (b.kind === 'whisker') return void p.set(c.ring).mix(c.light, 0.45 * edge(b.v, 0.5, 0.5) * (Math.floor(b.i * 5) % 2)).tone(shaft ? 0.8 : 1);
  if (b.kind === 'curl') return void p.set(pat === 'plain' ? c.tail : c.dark).tone(shaft ? 1.3 : 1 - 0.2 * rim);
  if (b.kind === 'ruffle') return void p.set(c.back).mix(c.light, 0.5 * edge(b.v, 0.8, 0.12) + 0.35 * edge(Math.abs(b.u), 0.75, 0.1)).tone(shaft ? 0.8 : 1);
  if (b.kind === 'sail') return void p.set(c.sail).mix(c.light, 0.8 * edge(b.v, 0.86, 0.04)).mix(c.dark, edge(b.v, 0.93, 0.03) + 0.8 * edge(-b.u, 0.8, 0.1)).tone(shaft ? 0.7 : 1);
  if (b.kind === 'secondary') {
    p.set(c.wing);
    // the mirror: a bar of light on the wing, shut in between black and white
    if (kind === 'duck') p.mix(c.light, 0.95 * edge(b.v, 0.36, 0.03)).mix(c.dark, 0.95 * edge(b.v, 0.44, 0.03)).mix(c.mirror, edge(b.v, 0.5, 0.03)).mix(c.dark, 0.95 * edge(b.v, 0.84, 0.03)).mix(c.light, edge(b.v, 0.93, 0.03));
    else p.mix(c.mirror, 0.8 * edge(b.v, 0.3, 0.3)).mix(c.light, 0.75 * edge(b.v, 0.945, 0.03));
    if (shaft) p.tone(1.2);
    return;
  }
  const plain = pat === 'plain' || pat === 'mandarin' || pat === 'pied' || pat === 'drake';
  if (pat === 'drake') {
    if (tail) p.set(b.kind === 'tail' ? c.tail : c.dark);
    if (b.kind === 'body' && b.i > 0.8) p.set(c.dark);
    // (the light flank is drawn over with waves finer than a pen can follow)
    else if (body && b.i >= 0.3 && !up) p.tone(1 - 0.09 * (b.v > 0.3 && b.v < 0.66 ? 1 : 0));
  } else if (pat === 'scalloped') {
    // a dark leaf in every feather
    if (small) p.set(c.light).mix(c.coat, 0.35).mix(up || onWing ? c.back : c.coat, 1 - rim).mix(c.dark, 0.85 * (1 - edge(Math.abs(b.u) + (b.v > 0.7 ? 0.4 : 0), 0.5, 0.2)) * edge(b.v, 0.25, 0.1));
    else p.mix(c.light, 0.7 * rim).mix(c.dark, b.kind === 'tail' ? 0.6 * edge(Math.cos(b.v * 26), 0.2, 0.3) : 0);
  } else if (pat === 'edged' || pat === 'darkneck') {
    if (small || b.kind === 'tertial') p.mix(c.dark, 0.38 * edge(b.v, 0.45, 0.2) * (1 - tip)).mix(c.light, (b.kind === 'collar' || b.i < 0.2 ? 0.3 : 0.7) * Math.max(tip, 0.45 * rim));
    // white under the tail, and a white band round it
    if (body && b.i > 0.84 && !up && kind === 'goose') p.set(c.light).tone(1 - 0.1 * rim);
    if (kind === 'goose' && (b.kind === 'undertail' || b.kind === 'uppertail')) p.set(c.light).tone(1 - 0.12 * rim);
    if (b.kind === 'tail') p.mix(c.light, 0.9 * edge(b.v, 0.93, 0.04)).mix(c.dark, kind === 'goose' && pat === 'edged' ? 0.7 * edge(b.v, 0.3, 0.1) * (1 - edge(b.v, 0.86, 0.04)) : 0);
  } else if (pat === 'mandarin') {
    // purple breast, two white bars and two black, golden flanks, a white belly
    if (body && p.ny < -0.45) p.set(c.light);
    else if (body && !up) { const bar = b.i; p.set(bar < 0.24 ? c.breast : c.coat); if (bar >= 0.24 && bar < 0.42) p.set(Math.floor((bar - 0.24) / 0.045) % 2 ? c.dark : c.light); if (b.i > 0.72 && b.v > 0.5) p.set(b.v > 0.8 ? c.dark : c.light); }
    if (body && b.kind === 'collar') p.set(c.breast);
    if (b.kind === 'primary') p.mix(c.light, 0.8 * edge(Math.abs(b.u), 0.8, 0.1));
  } else if (pat === 'pied') {
    if (body && !up) p.mix(c.light, b.i < 0.45 ? patches(p, 0.16, 0.5, t.seed, 0.01) : 0);
    if (b.kind === 'lesser' || (b.kind === 'covert' && b.i < 0.6 && b.i > 0.3)) p.set(c.light);
    else if (onWing || up) p.mix(c.sheen, 0.45 * (1 - rim) * edge(b.v, 0.3, 0.2));
  }
  if (plain) p.tone(1 - (c.coat[0] > 0.85 ? (onWing ? 0.2 : 0.12) : 0.22) * rim * (b.kind === 'collar' ? 0.7 : 1));
  if (b.kind === 'primary') p.tone(1 - 0.18 * rim);
  if (shaft && !body) p.tone(p.c[0] > 0.8 ? 0.9 : 1.22);
}

/** A folded wing is no board: what `draw` puts into the coat is bent in over the back and round the stern, as the trunk under it goes. */
function hug(k: Kit, w: number, draw: () => void): void {
  const s = k.sink('coat'), from = s.count, B = buildOf(k.traits), L = k.b('length'), [, by, bz] = k.j('Body'), a = (birdOf(k.skel).slope * Math.PI) / 180, C = Math.cos(a), S = Math.sin(a), wide = B.trunk[2][2] * w, high = B.trunk[2][3], n = new Vector3();
  const g = (y: number, z: number): number => { const u = (y - by) * C - (z - bz) * S, v = ((z - bz) * C + (y - by) * S) / L; return wide * (0.52 * smoothstep(-0.02, -0.38, v) + 0.24 * smoothstep(0.05, 0.17, v) + 0.42 * smoothstep(0.1 * high, 1.35 * high, u)); };
  draw();
  for (let i = from * 3; i < s.count * 3; i += 3) {
    const x = s.pos[i], y = s.pos[i + 1], z = s.pos[i + 2], sg = x > 0 ? 1 : -1, v = g(y, z), e = 0.004;
    n.set(s.nor[i], s.nor[i + 1] + (sg * s.nor[i] * (g(y + e, z) - v)) / e, s.nor[i + 2] + (sg * s.nor[i] * (g(y, z + e) - v)) / e).normalize();
    s.pos[i] = x - sg * v;
    s.nor[i] = n.x; s.nor[i + 1] = n.y; s.nor[i + 2] = n.z;
  }
}

// ---- what only some have --------------------------------------------------------------------------------------------------------------------------
/** The last feathers of a black swan's wings, each curled up at its end: a frill over the whole back. */
function ruffles(k: Kit): void {
  const T = trunk(k), L = k.b('length'), w = k.b('bulk');
  for (let i = 0; i < 7; i++) for (let j = 0; j < 6; j++) {
    const z = lerp(0.0, -0.27, i / 6) * L, x = (j - 2.5 + (i % 2 ? 0.25 : -0.25)) * 0.04 * w * (1 - 0.05 * i), p = k.flesh.hit([x, T(0, 0, z)[1], T(0, 0, z)[2]], [0, 1, 0], 1, true);
    if (!p) continue;
    const n = k.flesh.normal(p.x, p.y, p.z, new Vector3()), v = (i * 5 + j * 3) % 7, l = 0.082 + 0.004 * v, side = Math.sign(x) * 0.3 + (v - 3) * 0.05, B = new Vector3(side, 0, -1).addScaledVector(n, new Vector3(side, 0, -1).dot(n) * -1).normalize(), q = (b: number, u: number) => p.clone().addScaledVector(B, b * l).addScaledVector(n, 0.036 + u * l);
    feather(k, 'ruffle', { line: [q(0, 0), q(0.42, 0.12), q(0.78, 0.36), q(0.86, 0.66), q(0.62, 0.8)], out: n, wide: 0.0155, tip: 0.5, cup: 0.18, skin: k.skinAt(p), i: i / 6, flat: 0.6 });
  }
}
/** The curled feathers over a drake's tail. */
function curls(k: Kit, tl: number): void {
  const a = v3(k.j('Tail1')), d = new Vector3(0, ...birdOf(k.skel).joints.tail[1]).sub(a).normalize(), up = new Vector3(0, -d.z, d.y), skin = k.on('Tail1');
  if (up.y < 0) up.negate();
  for (const [s, R, from, i] of [[1, 0.036, 0.32, 0], [-1, 0.03, 0.2, 1], [1, 0.026, 0.08, 0.5]] as const) {
    const root = a.clone().addScaledVector(d, tl * from).addScaledVector(up, 0.024).add(new Vector3(s * 0.012, 0, 0)), pts = [root];
    for (let j = 0; j <= 9; j++) { const q = lerp(-0.35, 3.9, j / 9) , r = R * lerp(1.25, 0.72, j / 9); pts.push(root.clone().addScaledVector(d, tl * 0.2 + Math.sin(q) * r * 1.15).addScaledVector(up, R * 1.3 - Math.cos(q) * r).add(new Vector3(s * 0.008 * (j / 9), 0, 0))); }
    feather(k, 'curl', { line: pts, out: new Vector3(s * 0.25, 0.3, 1), wide: 0.0135, tip: 0.35, fine: 3, cup: 0.2, i, skin });
  }
}
/** Two orange sails that stand up from the wings of a mandarin. */
function sails(k: Kit): void {
  k.sides((s, side) => {
    const e = v3(k.j(side + 'Forearm')), a = v3(k.j(side + 'Arm')), root = a.clone().lerp(e, 0.72).add(new Vector3(-s * 0.012, 0.018, 0)), skin = k.on(side + 'Arm');
    const pts = [[0, 0, 0], [0.004, 0.035, -0.035], [0.002, 0.082, -0.058], [-0.004, 0.128, -0.06], [-0.012, 0.165, -0.038]].map(([x, y, z]) => root.clone().add(new Vector3(x * s, y, z)));
    feather(k, 'sail', { line: pts, out: new Vector3(s, 0.1, 0.15), wide: 0.044, tip: 0.5, fine: 2, cup: 0.12, i: 0, skin });
    feather(k, 'sail', { line: pts.map((p, i) => p.clone().add(new Vector3(-s * 0.006, -0.012 * i * 0.4, -0.022 - 0.004 * i))), out: new Vector3(s, 0.1, 0.15), wide: 0.034, tip: 0.5, fine: 2, cup: 0.12, i: 1, skin });
  });
}
/** A mandarin's mane: long feathers back from the crown, and orange whiskers down over the cheeks. */
function mane(k: Kit, h: (x: number, y: number, z: number) => V3, hs: number): void {
  const H = k.on('Head'), N = k.skel.roles.neck, W = k.skel.skin({ Head: 0.65, [N[N.length - 1]]: 0.35 });
  for (let i = 0; i < 15; i++) {
    const t = i / 14, x = ((i % 3) - 1) * 0.016, root = h(x, 0.09 - 0.045 * t * t, 0.045 - 0.075 * t), l = (0.115 - 0.03 * t) * hs;
    feather(k, 'crest', { line: [root, v3(root).add(new Vector3(x * 0.3, 0.012 * hs * (1 - t), -l * 0.5)), v3(root).add(new Vector3(x * 0.6, -0.024 * hs, -l))], out: new Vector3(x * 22, 1, -0.15), wide: 0.017 * hs, tip: 0.55, fine: 0, cup: 0.3, skin: t > 0.6 ? W : H, i: t, flat: 0.4 });
  }
  k.sides((s) => {
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) {
      const t = i / 5, root = k.flesh.onto(h(0.05 * s, 0.022 - 0.02 * r - 0.012 * t, 0.056 - 0.07 * t - 0.008 * r)), l = (0.062 + 0.02 * t) * hs;
      feather(k, 'whisker', { line: [root.p, root.p.clone().addScaledVector(root.n, 0.009).add(new Vector3(0, -l * 0.45, -l * 0.4)), root.p.clone().addScaledVector(root.n, 0.012).add(new Vector3(0, -l * 0.95, -l * 0.72))], out: root.n, wide: 0.0085 * hs, tip: 0.9, fine: 4, cup: 0.15, skin: W, i: t, flat: 0.5 });
    }
  });
}
/** The knob on the bill: round and black over a swan's, a lump over a farm goose's. */
function knob(k: Kit, kind: KindName): void {
  const o = billOf(k.traits), S = billShape(o), H = k.on('Head'), r = o.high;
  if (kind === 'swan') { k.bead('knob', S.p(0.02, 0, S.h(0) * 1.02), [r * 0.52, r * 0.62, r * 0.66], H, { rows: 10, cols: 14 }); return; }
  k.bead('knob', S.p(0.0, 0, S.h(0) * 0.98), [o.wide * 0.72, r * 0.5, r * 0.62], H, { rows: 10, cols: 14, turn: [-18, 0, 0] });
}
