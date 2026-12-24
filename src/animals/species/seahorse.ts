import { Matrix4, Quaternion, Vector3 } from 'three';
import { addGrid, sweep } from '../../core/builder';
import { Skin } from '../../core/bones';
import { clamp, hash, lerp, smoothstep, TAU } from '../../core/math';
import { lathe, sheet } from '../../core/prims';
import { shift, strand } from '../cetaceans';
import { clip, rounds } from '../clips/swimmer';
import type { TubeKey } from '../flesh';
import { curve, Kit } from '../kit';
import { cloud, edge, noise, spots } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import type { V3, YZ } from '../skel';
import { about, addFin, at3, blade, drawFin, Fin, finOf, hoop, moveFin, Place, rayed, ribbon, stud, SwimSkel } from '../swimmers';
import { AnimalClip, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

/**
 * A seahorse stands in the water. Its body is one line in the side view, from the nape down over the belly and out along
 * the tail, with a head set on it at a right angle; `Shape.near` says where on that line a place is, and everything
 * goes by it: the rings of its armour and the keels that cross them (relief, paint, thorns), its bones, what it wears.
 * The tail is modelled as an open hook and wound up or let go by `coil` (in the clips).
 *
 * Hidden in it, forty times smaller than they are shown: `Stem` (the twig it holds on to), `Brood` (its young) and
 * `Prey`.
 */
interface Build {
  /** From the nape to the root of the tail: y, z, half its width, how far its front and its back are from the line. */
  sp: [number, number, number, number, number][];
  /** The tail: how long, which way it sets out and how it ends (degrees from straight down towards the front), half as thick at both ends, how late it curls. */
  tail: { l: number; from: number; to: number; r: [number, number]; late: number };
  /** The joint of the head, and how far the snout points down. */
  head: YZ;
  tilt: number;
  size: number;
  /** The snout: how long, half as thick. */
  snout: [number, number];
  crown: number;
  /** The fin on its back: where along the line it begins and ends (0 the nape, 1 the root of the tail), how far it stands out. */
  fin: [number, number, number];
  rings: number;
}
const BUILDS: Record<string, Build> = {
  classic: {
    sp: [[0.3, 0.018, 0.03, 0.03, 0.032], [0.253, -0.027, 0.037, 0.041, 0.036], [0.2, -0.051, 0.044, 0.052, 0.04], [0.135, -0.045, 0.057, 0.076, 0.046], [0.06, -0.014, 0.07, 0.1, 0.054], [-0.02, 0.004, 0.073, 0.106, 0.058], [-0.09, -0.012, 0.06, 0.078, 0.053], [-0.145, -0.036, 0.045, 0.048, 0.044], [-0.19, -0.06, 0.036, 0.035, 0.036]],
    tail: { l: 0.64, from: -24, to: 232, r: [0.035, 0.0085], late: 1.25 }, head: [0.315, -0.002], tilt: 19, size: 1, snout: [0.145, 0.0185], crown: 1, fin: [0.66, 0.99, 0.085], rings: 1,
  },
  // all belly, and a face like a pug's
  pot: {
    sp: [[0.31, 0.01, 0.03, 0.03, 0.032], [0.26, -0.026, 0.036, 0.04, 0.036], [0.205, -0.046, 0.043, 0.05, 0.04], [0.14, -0.054, 0.058, 0.08, 0.046], [0.065, -0.034, 0.08, 0.128, 0.054], [-0.02, -0.01, 0.096, 0.172, 0.064], [-0.095, -0.006, 0.089, 0.158, 0.064], [-0.157, -0.03, 0.06, 0.08, 0.052], [-0.2, -0.06, 0.04, 0.038, 0.038]],
    tail: { l: 0.7, from: -26, to: 262, r: [0.038, 0.009], late: 1.35 }, head: [0.325, -0.004], tilt: 13, size: 1.06, snout: [0.098, 0.021], crown: 0.62, fin: [0.68, 0.98, 0.09], rings: 1.12,
  },
  // a thumb with a tail
  stub: {
    sp: [[0.215, 0.012, 0.045, 0.045, 0.045], [0.165, -0.012, 0.055, 0.06, 0.048], [0.11, -0.02, 0.068, 0.082, 0.054], [0.045, -0.008, 0.086, 0.112, 0.064], [-0.03, 0.002, 0.092, 0.122, 0.07], [-0.1, -0.012, 0.078, 0.095, 0.064], [-0.155, -0.038, 0.056, 0.057, 0.05], [-0.195, -0.062, 0.043, 0.04, 0.041]],
    tail: { l: 0.56, from: -26, to: 250, r: [0.041, 0.0105], late: 1.2 }, head: [0.235, 0.004], tilt: 10, size: 1.22, snout: [0.05, 0.024], crown: 0.75, fin: [0.6, 0.93, 0.062], rings: 1.15,
  },
  // no knight's horse but a drifting weed: it leans ahead, and what is behind it does not hold on to anything
  dragon: {
    sp: [[0.2, 0.148, 0.021, 0.022, 0.022], [0.175, 0.118, 0.023, 0.025, 0.023], [0.135, 0.088, 0.027, 0.03, 0.027], [0.085, 0.056, 0.036, 0.044, 0.035], [0.035, 0.022, 0.046, 0.062, 0.042], [-0.02, -0.018, 0.049, 0.066, 0.046], [-0.07, -0.062, 0.041, 0.05, 0.041], [-0.105, -0.104, 0.03, 0.031, 0.031], [-0.128, -0.142, 0.025, 0.024, 0.025]],
    tail: { l: 0.56, from: -62, to: 12, r: [0.024, 0.0068], late: 1.0 }, head: [0.222, 0.142], tilt: 24, size: 0.84, snout: [0.225, 0.0145], crown: 0.55, fin: [0.86, 1.32, 0.062], rings: 0.92,
  },
};
const TAILS = 14, DEG = Math.PI / 180;
interface On {
  /** How far along the line (units, from the nape), how many rings that is, and how far on the tail (0 to 1; under 0 on the trunk). */
  u: number;
  ring: number;
  tail: number;
  /** Off it to the front, and how thick it is there: to the side, to the front, to the back. */
  d: number;
  w: number;
  f: number;
  b: number;
}
interface Point extends On { p: Vector3; t: Vector3; n: Vector3 }
interface Shape {
  b: Build;
  line: Point[];
  /** Where the tail begins, and how long the line is. */
  root: number;
  long: number;
  at: (u: number) => Point;
  near: (y: number, z: number) => On;
  /** A place on the skin: `u` along the line, `round` in degrees (90 the front, 0 its left side, -90 the back), `out` from it. */
  on: (u: number, round: number, out?: number) => Vector3;
  /** A place of the head: to its left, up and ahead of its joint, before it was tipped down. */
  P: (x: number, up: number, ahead: number) => V3;
  size: number;
  eye: V3;
  er: number;
  tip: V3;
  snout: number;
  crown: V3;
  joints: { chest: V3; neck: V3[]; loin: V3; tail: V3[] };
  fins: Fin[];
  /** A pygmy's warts, by the ring they are on (-1: on the head). */
  warts: Map<number, [V3, number][]> | null;
}
const MADE = new WeakMap<Traits, Shape>();
function shape(t: Traits): Shape {
  const had = MADE.get(t);
  if (had) return had;
  const b = BUILDS[t.options.build] ?? BUILDS.classic, B = (n: string) => t.body[n] ?? 1, H = B('long'), fat = B('belly');
  // the trunk's line, and the tail's as it bends
  const S = b.sp.map(([y, z, w, f, k], i) => { const g = lerp(1, fat, Math.sin((Math.PI * i) / (b.sp.length - 1)) ** 1.2); return { p: new Vector3(0, y * H, z), w: w * lerp(1, g, 0.6), f: f * g, b: k * lerp(1, g, 0.3) }; }), way = curve(S.map((q) => q.p)), line: Point[] = [], n0 = 32, n1 = 44, end = S[S.length - 1], put = (p: Vector3, w: number, f: number, k: number, tail: number) => line.push({ p, w, f, b: k, tail, u: 0, ring: 0, d: 0, t: new Vector3(), n: new Vector3() });
  for (let i = 0; i <= n0; i++) { const v = (i / n0) * (S.length - 1), j = Math.min(S.length - 2, Math.floor(v)), g = v - j; put(way(i / n0), lerp(S[j].w, S[j + 1].w, g), lerp(S[j].f, S[j + 1].f, g), lerp(S[j].b, S[j + 1].b, g), -1); }
  const T = b.tail, l = T.l * B('tail'), q = end.p.clone(), more = B('curl');
  for (let i = 1; i <= n1; i++) { const v = i / n1, a = (T.from + (T.to - T.from) * more * Math.pow(v, T.late)) * DEG, r = lerp(T.r[0], T.r[1], Math.pow(v, 0.8)); q.add(new Vector3(0, -Math.cos(a), Math.sin(a)).multiplyScalar(l / n1)); put(q.clone(), r * 0.96, r, r * 1.04, v); }
  let u = 0, ring = 0.4;
  line.forEach((e, i) => { if (i) { const d = e.p.distanceTo(line[i - 1].p); (u += d), (ring += d / clamp(0.39 * b.rings * ((e.w + e.f + e.b) / 3), 0.0115, 0.034)); } e.u = u; e.ring = ring; });
  line.forEach((e, i) => { e.t.copy(line[Math.min(line.length - 1, i + 1)].p).sub(line[Math.max(0, i - 1)].p).normalize(); e.n.set(0, e.t.z, -e.t.y); });
  const root = line[n0].u, mix = (a: Point, c: Point, g: number): Point => ({ p: a.p.clone().lerp(c.p, g), t: a.t.clone().lerp(c.t, g).normalize(), n: a.n.clone().lerp(c.n, g).normalize(), u: lerp(a.u, c.u, g), ring: lerp(a.ring, c.ring, g), tail: a.tail < 0 && c.tail < 0 ? -1 : lerp(Math.max(0, a.tail), Math.max(0, c.tail), g), d: 0, w: lerp(a.w, c.w, g), f: lerp(a.f, c.f, g), b: lerp(a.b, c.b, g) });
  const at = (v: number): Point => { let i = 0; while (i < line.length - 2 && line[i + 1].u < v) i++; return mix(line[i], line[i + 1], clamp((v - line[i].u) / (line[i + 1].u - line[i].u), 0, 1)); };
  const Y = Float64Array.from(line.map((e) => e.p.y)), Z = Float64Array.from(line.map((e) => e.p.z)), out: On = { u: 0, ring: 0, tail: -1, d: 0, w: 0, f: 0, b: 0 };
  const near = (y: number, z: number): On => {
    let best = Infinity, bi = 0, bg = 0;
    for (let i = 0; i < Y.length - 1; i++) { const dy = Y[i + 1] - Y[i], dz = Z[i + 1] - Z[i], a = y - Y[i], c = z - Z[i], g = clamp((a * dy + c * dz) / (dy * dy + dz * dz), 0, 1), e = (a - dy * g) ** 2 + (c - dz * g) ** 2; if (e < best) (best = e), (bi = i), (bg = g); }
    const a = line[bi], c = line[bi + 1], ny = lerp(a.n.y, c.n.y, bg), nz = lerp(a.n.z, c.n.z, bg);
    out.u = lerp(a.u, c.u, bg); out.ring = lerp(a.ring, c.ring, bg); out.tail = c.tail < 0 ? -1 : lerp(Math.max(0, a.tail), c.tail, bg);
    out.w = lerp(a.w, c.w, bg); out.f = lerp(a.f, c.f, bg); out.b = lerp(a.b, c.b, bg);
    out.d = (y - lerp(Y[bi], Y[bi + 1], bg)) * ny + (z - lerp(Z[bi], Z[bi + 1], bg)) * nz;
    return out;
  };
  const on = (v: number, round: number, o = 0): Vector3 => { const e = at(v), c = Math.cos(round * DEG), d = Math.sin(round * DEG), r = d > 0 ? e.f : e.b, k = 1 / Math.pow(Math.abs(c) ** 2.5 + Math.abs(d) ** 2.5, 0.4); return e.p.clone().add(new Vector3(c * (e.w * k + o), 0, 0)).addScaledVector(e.n, d * (r * k + o)); };
  // the head, set on it like a chess knight's
  const size = b.size * B('head') * (1 + 0.07 * t.toon), J: V3 = [0, b.head[0] * H, b.head[1]], ct = Math.cos(b.tilt * DEG), st = Math.sin(b.tilt * DEG), P = (x: number, up: number, ahead: number): V3 => [x * size, J[1] + (up * ct - ahead * st) * size, J[2] + (ahead * ct + up * st) * size];
  const er = 0.0225 * B('eyes') * (1 + 0.15 * t.toon) * Math.sqrt(size), snout = 0.075 + b.snout[0] * B('snout'), s: Shape = { b, line, root, long: u, at, near, on, P, size, eye: P(0.0375, 0.056, 0.046), er, tip: P(0, 0.028, snout), snout, crown: P(0, 0.09, -0.004), joints: null!, fins: [], warts: null };
  // its joints: the root of all of it is the place of the line nearest to the origin
  let mid = 0;
  for (const e of line) if (e.tail < 0 && e.p.lengthSq() < at(mid).p.lengthSq()) mid = e.u;
  const j = (v: number): V3 => at(v).p.toArray() as V3;
  s.joints = { chest: j(mid * 0.64), neck: [j(mid * 0.38), j(mid * 0.16)], loin: j(lerp(mid, root, 0.55)), tail: Array.from({ length: TAILS }, (_, i) => j(lerp(root * 0.99, u, i / TAILS))) };
  // the sail on its back that drives it, and the two small ones behind its cheeks that steer
  const F = B('fin'), [f0, f1, fo] = b.fin, edgeAt = (v: number, o: number): V3 => { const e = at(v * root); return e.p.clone().addScaledVector(e.n, -e.b * 0.86 - o).toArray() as V3; }, tall = [0.62, 0.95, 1.05, 0.95, 0.55], along = [0, 0.25, 0.5, 0.75, 1];
  s.fins.push({ name: 'Dorsal', role: 'back', on: 'Loin', chains: 4, joints: 2, rays: 13, thick: 0.0042, scallop: 0.09, lines: [0, 0.35, 0.7, 1].map((v) => along.map((g, i) => edgeAt(lerp(f0, f1, 0.5 + (g - 0.5) * (1 + 0.16 * v)), fo * F * v * tall[i]))) });
  s.fins.push(blade('Gill', 'Head', 'arm', [P(0.036, 0.004, 0.008), P(0.05, 0.006, -0.016), P(0.06, 0.012, -0.044)], [0.034 * size, 0.052 * size, 0.056 * size], { pair: true, joints: 2, rays: 8, thick: 0.0035, scallop: 0.08, ahead: [0, 1, 0.35] }));
  if (t.options.trim === 'warts') s.warts = warts(s, B('trim'));
  MADE.set(t, s);
  return s;
}
/** The keels its rings are broken by, degrees round it: seven on the trunk, four on the tail. */
const KEELS = [90, 36, -10, -52], SQUARE = [44, -44];
function armour(s: Shape, x: number, y: number, z: number): { q: On; ring: number; off: number; keel: number; round: number } {
  const q = s.near(y, z), n = Math.round(q.ring), off = q.ring - n, round = Math.atan2(q.d / (q.d > 0 ? q.f : q.b), Math.abs(x) / q.w) / DEG, tail = smoothstep(-0.02, 0.06, q.tail);
  let keel = 0;
  if (tail < 1) for (const k of KEELS) keel = Math.max(keel, (1 - tail) * Math.exp(-(((round - k) / 7.5) ** 2)));
  if (tail > 0) for (const k of SQUARE) keel = Math.max(keel, tail * Math.exp(-(((round - k) / 13) ** 2)));
  return { q, ring: Math.exp(-((off / 0.17) ** 2)), off, keel, round };
}

// ---- movement ---------------------------------------------------------------------------------------------------------------------------------
const X1 = new Vector3(1, 0, 0), Y1 = new Vector3(0, 1, 0), Z1 = new Vector3(0, 0, 1), HIDE = 40;
/** The tail wound up by so many degrees more than it is modelled (under 0: let go), most of it towards its end; `aside` leads its end off to the left. */
function coil(p: APose, deg: number, late = 1.2, aside = 0): void {
  const t = p.skel.roles.tail, n = t.length, w = t.map((_, i) => Math.pow((i + 1) / n, late)), sum = w.reduce((a, b) => a + b, 0), at = p.skel.at, X = p.skel.index;
  t.forEach((b, i) => { p.turn(b, (-deg * w[i]) / sum); if (aside && i > n * 0.55) about(p, b, at[X[t[Math.min(n - 1, i + 1)]]].clone().sub(at[X[t[Math.min(n - 2, i)]]]).normalize().cross(X1), aside / (n * 0.45)); });
}
/** The fins that carry it, `at` in rounds: a ripple down the back one, the small ones fanning. */
function flutter(p: APose, at: number, much = 1): void {
  moveFin(p, 'Dorsal', { wave: 17 * much, at, turns: 1.3 });
  for (const [side, o] of [['L', 0], ['R', 0.4]] as const) moveFin(p, 'Gill', { flap: 5 + 15 * much * wave(at * 1 + o), twist: 14 * much * wave(at + o + 0.25), curl: 9 * much * wave(at + o - 0.2) }, side);
}
/** Its eyes go each their own way: [left, up] of the left one and of the right one. */
const eyes = (p: APose, l: [number, number], r: [number, number]): void => { p.turn('LeftEye', -l[1], l[0]).turn('RightEye', -r[1], r[0]); };
/** Hanging upright in the water, up and down a little. */
const hover = (p: APose, u: number, much = 1): void => { p.y += 0.014 * much * wave(u * 2); p.up += 2.4 * much * wave(u + 0.2); p.roll += 2.2 * much * wave(u + 0.45); p.neck({ up: 2.5 * much * wave(u * 2 - 0.15) }).head({ up: -2 * much * wave(u * 2 - 0.25) }); };
/** Where a joint is in this pose, and how it is turned: the solver's own sum, for what has to stay in its place. */
function where(p: APose, bone: string): { p: Vector3; q: Quaternion } {
  const k = p.skel, line: number[] = [], q = new Quaternion(), D = Math.PI / 180, own = (i: number) => p.turns.get(k.names[i]);
  for (let i = k.index[bone]; i > 0; i = k.parent[i]) line.unshift(i);
  q.setFromAxisAngle(Y1, p.left * D).multiply(new Quaternion().setFromAxisAngle(X1, -p.up * D)).multiply(new Quaternion().setFromAxisAngle(Z1, p.roll * D));
  const at = k.at[0].clone().add(new Vector3(p.x, p.y, p.z)), r = own(0);
  if (r) q.multiply(r);
  for (const i of line) { at.add(k.at[i].clone().sub(k.at[k.parent[i]]).applyQuaternion(q)); const t = own(i); if (t) q.multiply(t); }
  return { p: at, q };
}
/** So many degrees a bone from `GRIP` on is what goes once round a twig. */
const GRIP = 6, WRAP = 29;
/**
 * It holds on: the end of its tail goes round a twig and stays there, whatever the body does (which must be posed before),
 * `k` of the way; the piece between takes up the difference.
 */
function hang(p: APose, k = 1): void {
  const t = p.skel.roles.tail, q0 = where(p, 'Loin').q, I = new Quaternion(), was = q0.clone();
  for (let i = 0; i < GRIP - 1; i++) { const v = (i + 1) / (GRIP - 1), to = q0.clone().slerp(I, smoothstep(0, 1, v)); p.turns.set(t[i], was.clone().invert().multiply(to)); was.copy(to); }
  const now = where(p, t[GRIP - 1]).p, home = p.skel.at[p.skel.index[t[GRIP - 1]]];
  p.x += (home.x - now.x) * k;
  p.y += (home.y - now.y) * k;
  p.z += (home.z - now.z) * k;
  t.forEach((b, i) => { if (i >= GRIP) p.turn(b, -WRAP * k); });
  about(p, t[TAILS - 5], p.skel.at[p.skel.index[t[TAILS - 4]]].clone().sub(p.skel.at[p.skel.index[t[TAILS - 5]]]).normalize().cross(X1), 11 * k);
  if (p.skel.has('Stem')) p.scales.set('Stem', [1 + (HIDE - 1) * k, 1 + (HIDE - 1) * k, 1 + (HIDE - 1) * k]);
}
/** Something hidden shown, `k` of its size. */
const show = (p: APose, bone: string, k: number): void => { if (p.skel.has(bone) && k > 0) p.scales.set(bone, [1 + (HIDE - 1) * k, 1 + (HIDE - 1) * k, 1 + (HIDE - 1) * k]); };
const BEATS = 7, REST = 70;
const CLIPS: Record<string, AnimalClip | null> = {
  Idle: clip('Hang in the water', 'stand', 6, true, (p, _t, u, a) => {
    hover(p, u);
    coil(p, REST + 34 * wave(u + 0.1));
    flutter(p, u * rounds(a, 4));
    p.spine({ left: 5 * wave(u) }).head({ left: 5 * wave(u - 0.12) });
    const l = hold(u, 0.12, 0.17, 0.4, 0.45), r = hold(u, 0.3, 0.35, 0.72, 0.77);
    eyes(p, [22 * l - 14 * hold(u, 0.6, 0.64, 0.85, 0.9), 12 * l], [18 * r, -10 * r]);
    p.blink(blinks(u * 6, 3.3)).jaw(3 * Math.max(0, wave(u * 6)));
  }),
  LookAround: clip('Look about, one eye at a time', 'stand', 7, true, (p, t, u, a) => {
    hover(p, u, 0.7);
    const l = keys(t, [[0, 0], [1, 0], [1.8, 44], [2.9, 40], [4, -36], [5.3, -42], [6.4, 0], [7, 0]]), v = keys(t, [[0, 0], [1.6, 8], [3.2, -6], [4.8, 10], [7, 0]]);
    p.left += l * 0.5;
    p.spine({ left: l * 0.35 }).neck({ left: l * 0.25, up: v * 0.7 }).head({ left: l * 0.3, up: v, tilt: l * 0.12 });
    // (the eyes have been there long before the head comes)
    eyes(p, [28 * hold(t, 0.5, 0.65, 1.3, 1.9) - 20 * hold(t, 3, 3.2, 3.6, 4), 14 * hold(t, 2, 2.15, 2.6, 2.8)], [26 * hold(t, 2.2, 2.4, 3.3, 3.8) + 18 * hold(t, 5, 5.2, 5.8, 6.2), -12 * hold(t, 4.3, 4.4, 5, 5.2)]);
    coil(p, REST + 40 * wave(u - 0.1), 1.2, 0.3 * l);
    flutter(p, u * rounds(a, 4.4));
    p.blink(blinks(t, 2.05, 5.55));
  }),
  Alert: clip('Take notice', 'stand', 4, true, (p, t, u, a) => {
    hover(p, u, 0.4);
    p.y += 0.02;
    p.up += 4;
    p.spine({ arch: -7 }).neck({ up: 9 }).head({ up: -4, left: 14 * hold(t, 1.4, 1.55, 2.6, 2.9) });
    coil(p, REST + 90 + 6 * wave(u * 2));
    flutter(p, u * rounds(a, 7), 0.8);
    moveFin(p, 'Gill', { flap: 16 });
    eyes(p, [18, 6], [-18 + 30 * hold(t, 1.2, 1.3, 2.5, 2.7), 6]);
    p.blink(blinks(t, 3.3));
  }),
  Swim: clip('Swim', 'move', 'swim', true, (p, _t, u) => {
    // it leans into it a little, stays upright, and gets nowhere fast
    p.up -= 15 - 2.5 * wave(u + 0.1);
    p.y += 0.013 * wave(u);
    p.neck({ up: 6 + 2.5 * wave(u - 0.15) }).head({ up: 7 - 2.5 * wave(u - 0.25) });
    p.roll += 1.6 * wave(u + 0.3);
    coil(p, REST - 20 + 20 * wave(u - 0.2));
    p.tail({ up: -6, sweep: 4 * wave(u) });
    flutter(p, u * 4, 1.15);
  }),
  SwimFast: clip('Swim as fast as it can', 'move', 'swimfast', true, (p, _t, u) => {
    // nose ahead and the tail let out behind: this is all there is
    p.up -= 44 - 3 * wave(u + 0.1);
    p.y += 0.012 * wave(u);
    p.spine({ arch: -5 + 3 * wave(u) }).neck({ up: 20 }).head({ up: 17 - 3 * wave(u - 0.2) });
    coil(p, -150 + 18 * wave(u - 0.25), 0.5);
    p.tail({ up: 16, wave: 4, at: u, turns: 0.6 });
    flutter(p, u * 3, 1.35);
    p.jaw(4);
    p.roll += 2.5 * wave(u + 0.3);
  }),
  Glide: clip('Glide', 'move', 5, true, (p, _t, u) => {
    hover(p, u, 1.4);
    p.up -= 9;
    p.neck({ up: 5 }).head({ up: 4 });
    coil(p, 10 + 22 * wave(u - 0.1));
    flutter(p, u * 5, 0.28);
    moveFin(p, 'Gill', { flap: 14 });
    eyes(p, [8 * wave(u), 0], [8 * wave(u + 0.5), 4]);
    p.blink(blinks(u * 5, 3.1));
  }, { speed: 0.07 }),
  SwimBack: clip('Swim backward', 'move', 'swim', true, (p, _t, u) => {
    p.up += 13 + 2 * wave(u);
    p.y += 0.01 * wave(u);
    p.neck({ up: -7 }).head({ up: -9 });
    coil(p, REST + 60 + 14 * wave(u));
    flutter(p, -u * 4, 1.1);
    eyes(p, [30, 0], [-30, 0]);
  }, { speed: -0.05 }),
  TurnLeft: clip('Turn to its left', 'move', 'swim', true, (p, _t, u) => veer(p, u, 1), { speed: 0.05 }),
  TurnRight: clip('Turn to its right', 'move', 'swim', true, (p, _t, u) => veer(p, u, -1), { speed: 0.05 }),
  Circle: clip('Swim in a circle', 'move', 'swim', true, (p, t, u, a) => {
    const R = Math.max(0.3, (BEATS * a.gaits.swim.stride) / TAU), q = TAU * t;
    p.x += R * (1 - Math.cos(q));
    p.z += R * Math.sin(q);
    p.left += 360 * t;
    p.up -= 14;
    p.y += 0.013 * wave(u) + 0.02 * wave(t * 2);
    p.roll -= 9;
    p.spine({ left: 10 }).neck({ left: 10, up: 7 }).head({ left: 10, up: 6 });
    coil(p, REST + 16 * wave(u), 1.2, -14);
    flutter(p, u * 4, 1.1);
  }, { strides: BEATS, speed: 0 }),
  Dive: clip('Sink', 'move', 'swim', true, (p, _t, u) => {
    // rolled up, chin on its chest: that is how a seahorse goes down
    p.up -= 30;
    p.spine({ arch: 16 }).neck({ up: -13 }).head({ up: -12 });
    p.roll += 4 * wave(u);
    p.y += 0.008 * wave(u);
    coil(p, REST + 200 + 14 * wave(u));
    flutter(p, u * 3, 0.45);
  }),
  Rise: clip('Rise', 'move', 'swim', true, (p, _t, u) => {
    // and stretched like a cork out of a bottle when it goes up
    p.up += 9;
    p.y += 0.014 * wave(u);
    p.spine({ arch: -8 }).neck({ up: 10 }).head({ up: 22 + 2 * wave(u - 0.2) });
    coil(p, -170 + 16 * wave(u - 0.2), 0.6);
    p.tail({ wave: 3, at: u, turns: 0.6 });
    flutter(p, u * 5, 1.35);
    eyes(p, [8, 18], [-8, 18]);
  }),
  Dart: clip('Dart off', 'move', 1.3, false, (p, t) => {
    // rolled up to a ball, and let go like a spring
    const w = hold(t, 0, 0.18, 0.22, 0.34), go = hold(t, 0.22, 0.34, 0.6, 1.3);
    p.z += -0.05 * w + 0.3 * go;
    p.y += -0.03 * w + 0.03 * go;
    p.up += 10 * w - 46 * go;
    p.spine({ arch: 20 * w - 10 * go }).neck({ up: -16 * w + 20 * go }).head({ up: -12 * w + 20 * go });
    coil(p, REST + 210 * w - (REST + 140) * go, lerp(1.2, 0.5, go));
    flutter(p, t * 9, 1.4 * hold(t, 0.2, 0.3, 0.8, 1.3));
    p.blink(0.4 * w);
  }, { marks: { go: 0.24 } }),
  Leap: null,
  Eat: clip('Pick at the water', 'eat', 4, true, (p, t, u, a) => {
    hover(p, u, 0.6);
    const at = [0.75, 1.75, 3.05], aim = at.reduce((m, q) => m + hold(t, q - 0.45, q - 0.12, q - 0.03, q + 0.01), 0), hit = at.reduce((m, q) => m + hold(t, q - 0.02, q + 0.03, q + 0.08, q + 0.32), 0), side = keys(t, [[0, 0], [0.4, 16], [1, 16], [1.5, -20], [2.1, -20], [2.7, 4], [4, 0]]);
    p.left += side;
    p.up -= 9 + 6 * aim - 3 * hit;
    p.neck({ up: -9 * aim + 6 * hit }).head({ up: -12 * aim + 15 * hit });
    p.z += 0.025 * hit;
    p.jaw(26 * hit);
    coil(p, REST + 24 * hit);
    flutter(p, u * rounds(a, 5));
    eyes(p, [30 * aim + 8 * wave(u), -10 * aim], [-30 * aim + 8 * wave(u + 0.3), -10 * aim]);
    p.blink(0.5 * hit);
  }, { marks: { bite: 0.76 } }),
  Attack: clip('Butt with its crown', 'fight', 1.15, false, (p, t) => {
    const w = hold(t, 0, 0.26, 0.31, 0.42), s = hold(t, 0.31, 0.43, 0.52, 1.05);
    p.up += 20 * w - 34 * s;
    p.z += -0.07 * w + 0.17 * s;
    p.y += 0.02 * w;
    // the neck drawn back, the chin on the chest, and all of it let go at once
    p.spine({ arch: -14 * w + 16 * s }).neck({ up: 20 * w - 24 * s }).head({ up: -20 * w - 26 * s });
    coil(p, REST + 120 * w - 160 * s, lerp(1.2, 0.8, s));
    p.tail({ up: -14 * w + 26 * s });
    flutter(p, t * 8, 1.3);
    p.blink(0.8 * hold(t, 0.36, 0.43, 0.56, 0.75));
  }, { marks: { hit: 0.45 } }),
  Threaten: clip('Rear up', 'fight', 2.4, true, (p, t, u) => {
    hover(p, u, 0.4);
    p.y += 0.02;
    p.up += 9;
    p.spine({ arch: -14 }).neck({ up: 8 }).head({ up: -24 + 3 * wave(u * 2), left: 6 * wave(u) });
    coil(p, 20 + 60 * wave(u * 2), 1);
    p.tail({ sweep: 30 * wave(u * 2 + 0.2) });
    flutter(p, u * 14, 0.5);
    moveFin(p, 'Dorsal', { sweep: -14 });
    moveFin(p, 'Gill', { flap: 34 });
    p.jaw(12 * Math.max(0, wave(t * 5))).blink(0.25);
    eyes(p, [26, -4], [-26, -4]);
  }),
  Hurt: clip('Hit', 'fight', 0.9, false, (p, t) => {
    const k = keys(t, [[0, 0], [0.09, 1], [0.26, 0.7], [0.62, -0.1], [0.9, 0]]);
    p.x -= 0.05 * k;
    p.z -= 0.07 * k;
    p.up += 24 * k;
    p.roll += 13 * k;
    p.spine({ arch: 26 * k }).neck({ up: -12 * k }).head({ up: 24 * hold(t, 0, 0.07, 0.12, 0.3) - 8 * k });
    coil(p, REST + 200 * Math.max(0, k));
    flutter(p, t * 8, 0.8);
    p.jaw(18 * hold(t, 0, 0.07, 0.2, 0.45)).blink(hold(t, 0, 0.13, 0.3, 0.46));
  }),
  Die: clip('Keel over', 'fight', 3.4, false, (p, t) => {
    const k = keys(t, [[0.5, 0], [1.6, 1.05], [2.1, 0.97], [2.6, 1.01], [3, 1]]), limp = ramp(t, 0.6, 2.4), hit = keys(t, [[0, 0], [0.12, 1], [0.5, 0.4], [0.9, 0]]);
    p.up += 16 * hit;
    p.spine({ arch: 20 * hit });
    coil(p, REST * (1 - limp) + 180 * hit);
    flutter(p, t * 6, 1 - limp);
    dead(p, k, limp);
    p.y += -0.05 * hold(t, 0.4, 1, 1.4, 2.6);
    p.jaw(14 * hold(t, 0, 0.1, 0.4, 0.8));
  }, { into: 'Dead', marks: { over: 1.5 } }),
  Dead: clip('Float dead', 'fight', 5, true, (p, _t, u) => {
    dead(p, 1, 1);
    p.y += 0.013 * wave(u);
    p.roll += 4 * wave(u + 0.3);
    p.up += 2 * wave(u + 0.55);
    coil(p, 8 * wave(u));
  }),
  Sleep: clip('Sleep, holding on', 'rest', 7, true, (p, _t, u) => {
    p.up -= 8 - 3 * wave(u);
    p.roll += 7 * wave(u + 0.22);
    p.spine({ arch: 12 }).neck({ up: -13 + 1.6 * wave(u * 2) }).head({ up: -21 + 1.6 * wave(u * 2 - 0.1), tilt: 5 * wave(u) });
    flutter(p, u * 7, 0.16);
    p.jaw(2 + 2 * wave(u * 2)).blink(1);
    hang(p);
  }),
  Call: clip('Click its crown', 'voice', 2.3, false, (p, t, u, a) => {
    // the back of its skull snaps against its crown: tk, tk-tk. Far-reaching, for the size of it
    const at = [0.55, 1.05, 1.3], wind = at.reduce((m, q) => m + hold(t, q - 0.2, q - 0.05, q - 0.02, q), 0), snap = at.reduce((m, q) => m + hold(t, q - 0.015, q + 0.015, q + 0.05, q + 0.18), 0), up = Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.7;
    p.y += 0.018 * snap;
    p.up += 5 * up;
    p.spine({ arch: -6 * up }).neck({ up: -9 * wind + 8 * snap }).head({ up: -13 * wind + 25 * snap });
    p.jaw(15 * snap);
    coil(p, REST - 60 * snap + 30 * wind);
    flutter(p, u * rounds(a, 5), 0.9);
    moveFin(p, 'Gill', { flap: 22 * snap });
    p.blink(0.6 * snap);
  }, { marks: { call: 0.55, call2: 1.05, call3: 1.3 } }),
  Happy: clip('Bounce', 'feel', 2.4, true, (p, _t, u) => {
    // up on an unrolled tail, down on a rolled one, like a toy on a spring
    const b = wave(u * 3);
    p.y += 0.05 * b;
    p.roll += 11 * wave(u * 1.0 + 0.1);
    p.left += 18 * wave(u);
    p.spine({ arch: -8 * b }).neck({ up: 7 * wave(u * 3 - 0.1) }).head({ up: 9 * wave(u * 3 - 0.2) + 4, tilt: 9 * wave(u) });
    coil(p, REST - 110 * wave(u * 3 - 0.08));
    flutter(p, u * 12, 1.2);
    p.jaw(8 + 4 * b).blink(0.42);
  }),
  Scared: clip('Make itself small', 'feel', 2.4, true, (p, t, u) => {
    const j = wave(t * 10);
    p.z -= 0.05;
    p.up -= 3;
    p.x += 0.0025 * j;
    p.spine({ arch: 27 }).neck({ up: -19 }).head({ up: -17 + 0.7 * j });
    coil(p, REST + 270 + 6 * wave(u));
    flutter(p, u * 12, 0.45);
    moveFin(p, 'Gill', { flap: -8, sweep: 18 });
    eyes(p, [24 * wave(u), 14], [24 * wave(u + 0.35), 14]);
    p.blink(0.7 * hold(t, 1.1, 1.18, 1.26, 1.4));
  }),
  Beached: clip('Flop on the shore', 'feel', 2.4, true, (p, t, u) => {
    // on its side, and the tail slaps the sand
    const k = hold(t, 0.2, 0.34, 0.42, 0.75) + 0.8 * hold(t, 1.1, 1.22, 1.3, 1.6);
    p.lie = 1;
    p.sink = 0.006 - 0.02 * hold(t, 0.4, 0.48, 0.52, 0.62);
    p.roll += 86;
    p.left += 5 * wave(u);
    p.spine({ arch: 6 + 14 * k }).neck({ up: 8 * k }).head({ up: 12 * k });
    coil(p, 30 + 170 * k - 120 * (hold(t, 0.55, 0.72, 0.85, 1.05) + hold(t, 1.45, 1.6, 1.75, 2)));
    flutter(p, u * 8, 0.5);
    p.jaw(8 + 8 * wave(u * 3)).blink(blinks(t, 2));
  }),

  Drift: clip('Drift', 'stand', 9, true, (p, _t, u) => {
    // it lets the sea do it: round once, over to one side and to the other, the tail rolled in and out by nothing but water
    p.left += 360 * u;
    p.y += 0.03 * wave(u * 2) + 0.012 * wave(u * 3 + 0.2);
    p.x += 0.05 * wave(u);
    p.roll += 17 * wave(u * 2 + 0.1);
    p.up += 11 * wave(u + 0.3) - 6;
    p.spine({ arch: 7 * wave(u * 2 + 0.4), left: 9 * wave(u + 0.2) }).neck({ up: 6 * wave(u * 2 + 0.2) }).head({ up: 6 * wave(u * 2 + 0.05), tilt: 7 * wave(u * 2) });
    coil(p, 40 + 95 * wave(u * 2 - 0.1), 1, 16 * wave(u));
    p.tail({ sweep: 14 * wave(u + 0.1) });
    flutter(p, u * 9, 0.25);
    p.blink(0.45 + 0.2 * wave(u * 2));
  }, { speed: 0.03 }),
  HoldOn: clip('Hold on to a twig', 'tricks', 6, true, (p, t, u) => {
    // the current comes and goes, and everything it has gives way but the tail
    const gust = 0.55 * wave(u) + 0.45 * wave(u * 2 + 0.15);
    p.up += 13 * gust;
    p.roll += 12 * wave(u + 0.3);
    p.left += 10 * wave(u + 0.55);
    p.spine({ arch: -9 * gust, left: 6 * wave(u + 0.4) }).neck({ up: 5 * wave(u - 0.1) }).head({ up: -8 * wave(u - 0.18), left: 8 * wave(u + 0.5) });
    flutter(p, u * 18, 0.7);
    eyes(p, [16 * wave(u), 6], [16 * wave(u + 0.4), -4]);
    p.blink(blinks(t, 2.4, 4.7));
    hang(p);
  }),
  Bow: clip('Bow', 'tricks', 3, false, (p, t, u, a) => {
    // a courtier's: up first, a small one with the head, and then from the hips, one fin held out
    const up = hold(t, 0, 0.4, 0.5, 0.8), b = keys(t, [[0.6, 0], [1.25, 1.04], [1.5, 0.98], [2, 1], [2.6, 0]]);
    p.y += 0.02 * up - 0.02 * b;
    p.up += 7 * up - 30 * b;
    p.spine({ arch: -9 * up + 27 * b }).neck({ up: 9 * up - 23 * b }).head({ up: 5 * up - 26 * b, tilt: 6 * b });
    coil(p, REST - 80 * up + 170 * b);
    p.tail({ up: 20 * b });
    flutter(p, u * rounds(a, 4.5), 0.8 - 0.4 * b);
    moveFin(p, 'Gill', { flap: 44 * b, sweep: -10 * b }, 'L');
    moveFin(p, 'Gill', { flap: -8 * b, sweep: 26 * b }, 'R');
    p.blink(0.85 * hold(t, 1, 1.3, 1.9, 2.3));
  }, { marks: { low: 1.35 } }),
  CourtshipDance: clip('Dance at dawn', 'tricks', 8, true, (p, t, u) => {
    // a bow to each other, round and up on a stretched tail, a quiver at the top, and down again the other way round
    const nod = hold(t, 0.1, 0.5, 0.75, 1.2), rise = keys(t, [[0.9, 0], [3.2, 1], [4.6, 1], [7, 0]]), spin = keys(t, [[1, 0], [3.3, 1], [4.5, 1], [7, 0]]), top = hold(t, 3, 3.4, 4.4, 4.9), sway = wave(t * 0.75) * hold(t, 1, 1.6, 6.4, 7);
    p.left += 720 * spin;
    p.y += 0.2 * rise - 0.04 * nod;
    p.x += 0.05 * Math.sin(TAU * 2 * spin) * rise;
    p.up += -20 * nod + 7 * top;
    p.roll += 9 * sway;
    p.spine({ arch: 16 * nod - 14 * top }).neck({ up: -20 * nod + 12 * top }).head({ up: -26 * nod - 12 * top + 6 * sway });
    coil(p, REST + 110 * nod - (REST + 130) * rise * (1 - 0.35 * top), lerp(1.2, 0.7, rise));
    p.tail({ sweep: 16 * sway });
    p.x += 0.0035 * wave(t * 9) * top;
    p.roll += 1.6 * wave(t * 9) * top;
    flutter(p, u * 40, 1 + 0.4 * top);
    moveFin(p, 'Gill', { flap: 24 * top });
    p.blink(0.5 * top + 0.4 * nod);
  }),
  Snick: clip('Suck in a shrimp', 'eat', 2.6, false, (p, t, u, a) => {
    // it comes nearer by a hair at a time, both eyes on it. Then it has already happened
    const aim = hold(t, 0.1, 0.9, 1.36, 1.4), hit = hold(t, 1.38, 1.43, 1.5, 1.85), glad = hold(t, 1.8, 2, 2.2, 2.5);
    p.up -= 11 * aim - 5 * hit;
    p.z += 0.03 * aim + 0.02 * hit;
    p.spine({ arch: 5 * aim }).neck({ up: -13 * aim + 9 * hit }).head({ up: -15 * aim + 19 * hit + 8 * glad * wave(t * 2.6) });
    p.jaw(30 * hold(t, 1.37, 1.41, 1.47, 1.6) + 5 * Math.max(0, wave(t * 3)) * glad);
    coil(p, REST + 50 * aim - 40 * hit + 40 * glad * wave(t * 2.6));
    flutter(p, u * rounds(a, 4), 1 - 0.75 * aim);
    eyes(p, [42 * aim, -8 * aim], [-42 * aim, -8 * aim]);
    p.blink(0.55 * hit + 0.5 * glad);
    // (into the mouth by growing small: its bone is there)
    show(p, 'Prey', hold(t, 0.06, 0.24, 1.38, 1.45));
    p.turn('Prey', 0, 14 * wave(t * 1.7), 9 * wave(t * 2.3));
  }, { marks: { snick: 1.4 } }),
  Brood: clip('Let the young out to play', 'tricks', 7, false, (p, t, u, a) => {
    // the father carries them: he folds himself together three times, each time a handful shoots out of the pouch; they tumble about him, and at a click they are back in
    const at = [0.9, 1.7, 2.5], push = at.reduce((m, q) => m + hold(t, q - 0.35, q, q + 0.08, q + 0.4), 0), back = hold(t, 0, 0.4, 0.5, 0.7), call = hold(t, 5.35, 5.45, 5.55, 5.9), proud = hold(t, 3, 3.5, 5, 5.3);
    p.up += 7 * back - 12 * push + 5 * proud;
    p.spine({ arch: -8 * back + 26 * push - 7 * proud }).neck({ up: -9 * push + 5 * proud }).head({ up: -11 * push + 20 * call - 13 * proud, left: 16 * wave(t * 0.4) * proud });
    p.tail({ up: -16 * push });
    coil(p, REST + 90 * push);
    p.jaw(12 * call);
    flutter(p, u * rounds(a, 4.5));
    eyes(p, [22 * wave(t * 0.5) * proud, -14 * proud], [22 * wave(t * 0.5 + 0.3) * proud, -14 * proud]);
    at.forEach((q, i) => { const k = keys(t, [[q - 0.05, 0], [q + 0.22, 0.95], [q + 0.6, 1], [5.45, 1], [5.95 + 0.1 * i, 0]]); show(p, `Brood${i + 1}`, k); p.turn(`Brood${i + 1}`, 16 * wave(t * 0.37 + i * 0.3), (i % 2 ? -1 : 1) * 26 * (t - q) * hold(t, q, q + 0.2, 9, 10), 9 * wave(t * 0.6 + i * 0.4)); });
    p.blink(0.7 * push + 0.4 * proud);
  }, { marks: { out: 0.95, back: 5.5 } }),
  Gallop: clip('Gallop, as it has seen it done', 'tricks', 0.9, true, (p, _t, u) => {
    // a rocking horse without the rockers
    p.up += 19 * wave(u) - 8;
    p.y += 0.035 * wave(u + 0.28);
    p.z += 0.03 * wave(u + 0.5);
    p.spine({ arch: 9 * wave(u + 0.5) }).neck({ up: -13 * wave(u - 0.08) }).head({ up: -13 * wave(u - 0.16) - 6 });
    coil(p, REST - 10 + 70 * wave(u + 0.35));
    p.tail({ up: 12 * wave(u + 0.45) });
    flutter(p, u * 4, 1.2);
    p.blink(0.2);
  }, { speed: 0.12 }),
};
function veer(p: APose, u: number, way: 1 | -1): void {
  p.up -= 11;
  p.roll -= 10 * way;
  p.y += 0.011 * wave(u);
  p.spine({ left: 22 * way }).neck({ left: 14 * way, up: 6 }).head({ left: 16 * way, up: 5 });
  coil(p, REST + 14 * wave(u), 1.2, -26 * way);
  p.tail({ sweep: -16 * way });
  flutter(p, u * 4);
  moveFin(p, 'Gill', { flap: 22 }, way > 0 ? 'R' : 'L');
  eyes(p, [18 * way, 0], [18 * way, 0]);
}
/** On its side, with nothing held any more. */
function dead(p: APose, k: number, limp: number): void {
  p.roll += 84 * k;
  p.up += 12 * k;
  p.spine({ arch: -9 * limp }).neck({ up: 17 * limp }).head({ up: 13 * limp });
  coil(p, -60 * limp, 0.8);
  p.tail({ up: 14 * limp });
  moveFin(p, 'Gill', { flap: -6 * limp, sweep: 14 * limp });
  p.blink(limp).jaw(9 * limp);
}

// ---- what it wears ----------------------------------------------------------------------------------------------------------------------------
// (`flank` and `rig` of the swimmers think of a body that lies along Z: here everything goes by the line it is built on)
/** A place on the skin itself, by where along the line it is and how far round (`Shape.on`), `out` from it; on its right side with `g` -1. */
function skinOn(k: Kit, s: Shape, u: number, round: number, out = 0, g = 1): Place {
  const e = s.at(u), d = s.on(u, round).sub(e.p);
  d.x *= g;
  d.normalize();
  const p = (k.flesh.hit(e.p, d) ?? s.on(u, round)).addScaledVector(d, out);
  return { p, n: d, skin: k.skinAt(p) };
}
/** A place on the head: from a point inside it straight out, `a` degrees from the top to its left. */
function brow(k: Kit, s: Shape, ahead: number, a: number, out = 0, most = 9, far?: number): Place {
  const up = lerp(0.046, 0.029, smoothstep(0.03, 0.1, ahead)), c = new Vector3(...s.P(0, up, ahead)), y = new Vector3(...s.P(0, up + 1, ahead)).sub(c).normalize(), d = y.multiplyScalar(Math.cos(a * DEG)).add(new Vector3(Math.sin(a * DEG), 0, 0)), h = far === undefined ? k.flesh.hit(c, d) : null, l = Math.min(far ?? (h ? h.distanceTo(c) : 0.02), most * s.size);
  return { p: c.addScaledVector(d, l + out), n: d, skin: k.on('Head') };
}
/** `n` + 1 points of a smooth line through some. */
const curveOf = (pts: Vector3[], n: number): Vector3[] => { const c = curve(pts); return Array.from({ length: n + 1 }, (_, i) => c(i / n)); };
/** Between bones: `f` of the way along a row of them. */
function mixed(list: Skin[], f: number): Skin { const i = Math.min(list.length - 2, Math.floor(f * (list.length - 1))), g = f * (list.length - 1) - i, a = list[i], b = list[i + 1]; return a.map((v, j) => lerp(v, b[j], g)) as Skin; }
/** Where a strap that goes round behind its eyes and under its throat is, `a` degrees round the head from the top. */
const throat = (a: number): number => { const c = -Math.cos(a * DEG); return c < 0 ? -0.013 * c : 0.05 * c ** 1.4; };
/** Cloth, leather or plate laid over places: `at(u, v)` across and along, `thick`, with a hem round it if it is to have one. `ring`: it closes on itself across. Its outside's places come back, [along][across]. */
function plate(k: Kit, ch: string, cols: number, rows: number, thick: number, at: (u: number, v: number) => Place, hem?: string, ring = false, fat = 0.72): Place[][] {
  const n = ring ? cols : cols + 1, G = Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: n }, (_, j) => at(j / cols, i / rows)));
  for (const [up, sign] of [[thick, 1], [0, -1]] as const) {
    const P = new Float32Array((rows + 1) * n * 3), H = new Float32Array(P.length);
    G.forEach((r, i) => r.forEach((q, j) => { const m = (i * n + j) * 3; P.set(q.p.clone().addScaledVector(q.n, up).toArray(), m); H.set([q.n.x * sign, q.n.y * sign, q.n.z * sign], m); }));
    addGrid(k.sink(ch), rows + 1, n, P, (i, j) => G[i][j].skin, { closed: ring, hint: H });
  }
  const edges = ring ? [G[0], G[rows]] : [[...G[0], ...G.slice(1, -1).map((r) => r[n - 1]), ...[...G[rows]].reverse(), ...G.slice(1, -1).reverse().map((r) => r[0])]];
  for (const e of edges) sweep(k.sink(hem ?? ch), e.map((q) => q.p.clone().addScaledVector(q.n, thick * 0.5)), thick * (hem ? fat : 0.56), (_p, f) => e[Math.round(f * e.length) % e.length].skin, { closed: true, cols: 6 });
  return G.map((r) => r.map((q) => ({ p: q.p.clone().addScaledVector(q.n, thick), n: q.n, skin: q.skin })));
}
/** A band round it at `u`: `tilt` lets it hang down in front (units), `skin` holds all of it to one bone. */
const belt = (k: Kit, s: Shape, ch: string, u: number, wide: number, thick: number, o: { tilt?: number; hem?: string; skin?: Skin; cols?: number } = {}): Place[][] => plate(k, ch, k.n(o.cols ?? 30), 2, thick, (a, v) => { const w = a * TAU, q = skinOn(k, s, u + (v - 0.5) * wide + (o.tilt ?? 0) * Math.max(0, Math.sin(w)) ** 1.6, Math.atan2(Math.sin(w), Math.abs(Math.cos(w))) / DEG, 0.0012, Math.cos(w) < 0 ? -1 : 1); return o.skin ? { ...q, skin: o.skin } : q; }, o.hem, true);
/** The shell of a scallop, its hinge at the origin of `m`, spread along +Z, its back up. */
function scallop(k: Kit, ch: string, m: Matrix4, r: number, skin: Skin, ribs = 7): void {
  sheet(k.sink(ch), 6, ribs * 4, (u, v, p) => { const a = (u * 2 - 1) * 1.22, w = 0.5 + 0.5 * Math.cos(u * ribs * TAU + Math.PI), q = r * v * (1 + 0.055 * w * v) * (1 - 0.06 * (u * 2 - 1) ** 2); p.set(Math.sin(a) * q, r * (0.42 * Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.06)) * (1 - 0.55 * (u * 2 - 1) ** 2) + 0.07 * w * v), Math.cos(a) * q).applyMatrix4(m); }, () => skin, new Vector3(0, 1, 0).transformDirection(m));
  k.cord(ch, [at3(m, -r * 0.3, r * 0.05, r * 0.02), at3(m, 0, r * 0.1, -r * 0.03), at3(m, r * 0.3, r * 0.05, r * 0.02)], [r * 0.05, r * 0.11], skin, { cols: 6, up: new Vector3(0, 1, 0).transformDirection(m) });
}
const GOLD = { kind: 'metal', color: '#d8a94a' } as const, THREAD = { kind: 'cloth', color: '#ecd9ae' } as const;
/** A seam: short stitches along places. */
function stitches(k: Kit, ch: string, line: Place[], r: number): void { for (let i = 0; i + 1 < line.length; i += 2) k.cord(ch, [line[i].p, line[i].p.clone().lerp(line[i + 1].p, 0.5).addScaledVector(line[i].n, r * 0.5), line[i + 1].p], r, line[i].skin, { cols: 4 }); }
const WEAR: WearDef[] = [
  {
    id: 'seahorse-chanfron', label: 'Tournament face plate', about: 'Steel for the brow and the nose, brass for the edges, and feathers, for the look of it. The crown stays out: it is a crown.', slot: 'head',
    channels: { steel: { kind: 'metal', color: '#aeb9c0' }, brass: GOLD, plume: { kind: 'fur', color: '#c5343c' }, pale: { kind: 'fur', color: '#f6ead2' }, strap: { kind: 'leather', color: '#6b3a26' } },
    build(k) {
      const s = shape(k.traits), z = s.size, sk = k.on('Head'), t = 0.0034 * z, L = s.snout, end = Math.max(0.062, L - 0.03), er = s.er / z;
      // it goes round the eyes: wide behind them, narrow between them, wide again over the nose
      const half = (a: number) => lerp(70, 84, smoothstep(0.02, 0.09, a)) - (lerp(70, 84, smoothstep(0.02, 0.09, a)) - clamp(80 - (er * 1.42) / 0.041 / DEG, 14, 50)) * Math.exp(-(((a - 0.046) / (er * 1.12)) ** 4)), nu = 24, nv = 34, on = (u: number, v: number, far?: number) => { const a = lerp(-0.03, end, v); return brow(k, s, a, (u * 2 - 1) * half(a) * (1 - 0.35 * smoothstep(0.86, 1, v)), 0.0036 * z, a < 0.03 ? 0.052 : 9, far); };
      // (it is beaten out over the highest of what is under it and near: a wart, the ridge over an eye)
      const raw = Array.from({ length: nv + 1 }, (_, i) => Array.from({ length: nu + 1 }, (_, j) => { const f = lerp(-0.03, end, i / nv), up = lerp(0.046, 0.029, smoothstep(0.03, 0.1, f)); return on(j / nu, i / nv).p.distanceTo(new Vector3(...s.P(0, up, f))) - 0.0036 * z; })), over = (m: number[][], f: (l: number[]) => number) => m.map((r, i) => r.map((_, j) => f([-1, 0, 1].flatMap((a) => [-1, 0, 1].map((b) => m[clamp(i + a, 0, nv)][clamp(j + b, 0, nu)]))))), far = over(over(raw, (l) => Math.max(...l)), (l) => l.reduce((a, b) => a + b) / 9);
      const at = (u: number, v: number): Place => { const x = u * nu, y = v * nv, i = Math.min(nv - 1, Math.floor(y)), j = Math.min(nu - 1, Math.floor(x)); return on(u, v, lerp(lerp(far[i][j], far[i][j + 1], x - j), lerp(far[i + 1][j], far[i + 1][j + 1], x - j), y - i)); };
      const G = plate(k, 'steel', 24, 34, t, at, 'brass', false, 0.95), mid = (v: number, up: number) => { const q = at(0.5, v); return q.p.addScaledVector(q.n, t + up); };
      // a ridge down the middle, with plates that overlap on the nose
      strand(k, 'brass', Array.from({ length: 9 }, (_, i) => mid(lerp(0.44, 0.98, i / 8), t * 0.3)), (f) => [t * lerp(1.3, 0.8, f), t * lerp(1.5, 0.9, f)], sk, { cols: 6 });
      for (const v of [0.66, 0.77, 0.88]) if (lerp(-0.03, end, v) > 0.07) sweep(k.sink('steel'), Array.from({ length: 11 }, (_, i) => { const q = at(lerp(0.03, 0.97, i / 10), v + 0.012 * Math.cos((i / 10 - 0.5) * Math.PI)); return q.p.addScaledVector(q.n, t * 1.05); }), t * 0.6, sk, { cols: 5, caps: true });
      for (const [i, j] of [[1, 2], [1, 22], [9, 2], [9, 22], [29, 2], [29, 22], [33, 7], [33, 17]]) { const q = G[i][j]; k.bead('brass', q.p.clone().addScaledVector(q.n, t * 0.2), t * 0.85, sk, { rows: 4, cols: 7 }); }
      // the shell on its brow
      { const q = at(0.5, 0.42), a = at(0.5, 0.3).p, m = stud({ p: q.p.clone().addScaledVector(q.n, t * 1.3), n: q.n }, a.clone().sub(q.p)); scallop(k, 'brass', m, 0.025 * z, sk, 5); }
      // a collar round the crown, and the strap under its chin with the buckle on the left
      const C = s.P(0, 0.1015, -0.0075), up = new Vector3(...s.P(0, 1, -0.12)).sub(new Vector3(...s.P(0, 0, 0))), cm = stud({ p: new Vector3(...C), n: up });
      if (k.b('crown') * s.b.crown > 0.05) hoop(k, 'brass', cm, 0.0245 * z, 0.001 * z, t * 1.05, sk);
      const chin = [68, 90, 110, 132, 156, 180, 204, 228, 250, 270, 292].map((a) => brow(k, s, throat(a), a, t * 0.7));
      sweep(k.sink('strap'), curveOf(chin.map((q) => q.p), 28), () => [0.0052 * z, t * 0.6], sk, { cols: 6, up: new Vector3(...s.P(0, 0, 1)).sub(new Vector3(...s.P(0, 0, 0))), caps: true });
      buckle(k, 'brass', { p: chin[2].p.clone().addScaledVector(chin[2].n, t * 0.7), n: chin[2].n }, 0.0125 * z, chin[3].p.clone().sub(chin[1].p), sk);
      // the holder at the back, and five feathers out of it that nod backwards
      const h = brow(k, s, -0.034, 0, 0, 0.052), hm = stud({ p: h.p, n: new Vector3(...s.P(0, 0.75, -0.65)).sub(new Vector3(...s.P(0, 0, 0))) }, [0, 0, 1]);
      lathe(k.sink('brass'), ([[0.0075, -0.012], [0.0078, 0.004], [0.0062, 0.009], [0.0092, 0.018], [0.0098, 0.02], [0.007, 0.02]] as [number, number][]).map(([x, y]) => [x * z, y * z]), hm, sk, { cols: 10 });
      [[0, 0.125, 0], [-26, 0.105, 1], [26, 0.105, 1], [-13, 0.085, 1], [13, 0.085, 0]].forEach(([a, len, c], i) => {
        const l = len * z, m = shift(hm, 0, 0.014 * z, i > 2 ? 0.003 * z : 0, i > 2 ? 14 : 0, 0, a), q = (f: number) => at3(m, 0, l * Math.sin(f * 1.75) * 0.62, -l * (1 - Math.cos(f * 1.9)) * 0.62), side = new Vector3(1, 0, 0).transformDirection(m);
        strand(k, c ? 'pale' : 'plume', [0, 0.2, 0.4, 0.6, 0.8, 1].map(q), (f) => { const w = l * 0.15 * Math.sin(Math.PI * Math.min(1, 0.1 + f * 0.82)) ** 0.7 * (1 + 0.13 * Math.sin(f * 24)); return [w * 0.42, w]; }, sk, { cols: 9, up: new Vector3().crossVectors(side, q(0.6).sub(q(0.4))).normalize() });
        strand(k, c ? 'plume' : 'pale', [0.05, 0.25, 0.45, 0.65, 0.82].map((f) => q(f).addScaledVector(new Vector3().crossVectors(side, q(f + 0.05).sub(q(f - 0.05))).normalize(), -l * 0.055)), (f) => l * lerp(0.022, 0.008, f), sk, { cols: 5 });
      });
    },
  },
  {
    id: 'seahorse-bridle', label: 'Bridle and reins', about: 'Red leather with brass at the cheeks. It may be led, it says, but not hurried.', slot: 'face',
    channels: { strap: { kind: 'leather', color: '#8e2f2a' }, brass: GOLD, rosette: { kind: 'cloth', color: '#f0e2bd' }, blue: { kind: 'cloth', color: '#2f6f8f' }, thread: THREAD },
    build(k) {
      const s = shape(k.traits), z = s.size, sk = k.on('Head'), t = 0.0032 * z, w = 0.0115 * z, L = s.snout, nose = Math.max(0.071, 0.045 + (L - 0.045) * 0.5), ring = (ahead: (a: number) => number, wide: number) => plate(k, 'strap', 26, 2, t, (u, v) => { const a = u * 360; return brow(k, s, ahead(a) + (v - 0.5) * wide, a, 0.0012 * z); }, undefined, true);
      const N = ring(() => nose, w), H = Array.from({ length: 24 }, (_, i) => brow(k, s, throat(i * 15), i * 15, t * 0.7).p);
      sweep(k.sink('strap'), H, () => [w * 0.42, t * 0.62], sk, { closed: true, cols: 6, up: new Vector3(...s.P(0, 0, 1)).sub(new Vector3(...s.P(0, 0, 0))) });
      stitches(k, 'thread', Array.from({ length: 26 }, (_, i) => N[1][i]), 0.0009 * z);
      // the cheek straps under its eyes, the brass rings at the mouth, a rosette behind each eye, and the reins from the rings over its cheeks to its nape
      k.sides((g) => {
        const q = (ahead: number, a: number, out = 0) => brow(k, s, ahead, g > 0 ? a : 360 - a, out), low = (f: number) => lerp(nose, -0.002, f), way = [0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => q(low(f), lerp(98, 102, f) + 22 * Math.sin(Math.PI * f) ** 0.8, t * 0.8));
        sweep(k.sink('strap'), curveOf(way.map((e) => e.p), 18), () => [t * 0.55, w * 0.36], sk, { cols: 6, up: new Vector3(g, -0.35, 0).normalize(), caps: true });
        const r = q(nose, 100, t * 1.7), rm = stud(r, [0, 0, 1]), R = 0.0088 * z;
        k.cord('brass', Array.from({ length: 15 }, (_, i) => at3(rm, Math.cos((i / 14) * TAU) * R, 0, Math.sin((i / 14) * TAU) * R)), t * 0.62, sk, { cols: 6 });
        const o = q(-0.002, 98, t * 1.4), om = stud(o, [0, 1, 0]), petals = 10, Q = 0.0145 * z;
        for (const [ch, f, y, lift] of [['blue', 1, 0, 0.1], ['rosette', 0.7, 0.0016, 0.16]] as const) sheet(k.sink(ch), 3, petals * 3, (u, v, p) => { const a = u * TAU; p.set(Math.cos(a) * Q * f * v * (1 + 0.09 * Math.cos(a * petals)), y * z + Q * (lift * v + 0.07 * v * Math.cos(a * petals)), Math.sin(a) * Q * f * v * (1 + 0.09 * Math.cos(a * petals))).applyMatrix4(om); }, () => sk, o.n);
        k.bead('brass', at3(om, 0, Q * 0.2, 0), [Q * 0.3, Q * 0.3, Q * 0.3], sk, { rows: 5, cols: 9 });
        buckle(k, 'brass', { p: way[3].p.clone().addScaledVector(way[3].n, t * 0.4), n: way[3].n }, w * 0.85, way[4].p.clone().sub(way[2].p), sk);
        // (over the small fin, not through it)
        const u1 = s.near(k.j('Neck1')[1], k.j('Neck1')[2]).u, e = [skinOn(k, s, u1 * 0.7, -30, 0.006 * z, g), skinOn(k, s, u1 * 1.15, -62, 0.0035 * z, g), skinOn(k, s, u1 * 1.35, -88, 0.0035 * z, g)], over = new Vector3(...s.P(0.053 * g, 0.058, -0.008)), low1 = new Vector3(...s.P(0.05 * g, 0.022, 0.05));
        const pts = [r.p.clone().addScaledVector(r.n, t * 0.4), low1, over, e[0].p, e[1].p, e[2].p], hs = [sk, sk, sk, e[0].skin, e[1].skin, e[2].skin], line = curveOf(pts, 30);
        sweep(k.sink('strap'), line, () => [t * 0.5, w * 0.24], (_p, f) => mixed(hs, f), { cols: 6, up: new Vector3(g, 0.2, 0).normalize(), caps: true });
      });
      const u1 = s.near(k.j('Neck1')[1], k.j('Neck1')[2]).u, knot = skinOn(k, s, u1 * 1.37, -90, 0.005 * z);
      k.bead('strap', knot.p, [0.007 * z, 0.0075 * z, 0.0065 * z], knot.skin, { rows: 6, cols: 9 });
      for (const g of [1, -1]) { const q = skinOn(k, s, u1 * 1.62, -84, 0.004 * z, g); sweep(k.sink('strap'), curveOf([knot.p, knot.p.clone().lerp(q.p, 0.5).addScaledVector(knot.n, 0.004 * z), q.p], 6), () => [t * 0.45, w * 0.26], (_p, f) => mixed([knot.skin, q.skin], f), { cols: 6, up: knot.n, caps: true }); }
    },
  },
  {
    id: 'seahorse-saddle', label: 'Saddle', about: 'For a rider the size of a thumb, who sits up straight because the horse does. The shelf behind is so that he stays on.', slot: 'back',
    channels: { cloth: { kind: 'knit', color: '#2f5f86' }, trim: { kind: 'cloth', color: '#f1dfae' }, leather: { kind: 'leather', color: '#8a4a24' }, dark: { kind: 'leather', color: '#55290f' }, brass: GOLD, thread: THREAD },
    build(k) {
      const s = shape(k.traits), a = k.need('saddle'), sk = k.on(a.bone), u0 = s.near(k.j('Chest')[1], k.j('Chest')[2]).u * 0.98, e = s.at(u0), R = (e.w + e.f + e.b) / 3, t = R * 0.055;
      // the blanket: to the middle of its sides, with a border
      const reach = 92, long = R * 1.42, g0 = (e.w + e.f + e.b) / 3, soft = (x: number) => 1 - 0.13 * smoothstep(0.75, 1, Math.abs(x)), firm = (x: number, v: number, out = 0): Place => { const u = u0 + (v - 0.5) * 2 * long * soft(x), a = -90 + Math.abs(x) * reach, q = s.on(u, a, g0 * 0.27 + out), n = s.on(u, a, 1).sub(s.on(u, a)).normalize(); if (x < 0) (q.x *= -1), (n.x *= -1); return { p: q, n, skin: sk }; }, quilt = (x: number, v: number, out = 0) => { const u = u0 + (v - 0.5) * 2 * long * soft(x), a = -90 + Math.abs(x) * reach, q = skinOn(k, s, u, a, 0, x < 0 ? -1 : 1), p = s.at(u).p; q.p.copy(p).addScaledVector(q.n, Math.max(q.p.distanceTo(p), s.on(u, a, g0 * 0.09).distanceTo(p)) + out); return q; };
      plate(k, 'cloth', 24, 12, t, (u, v) => quilt(u * 2 - 1, v, R * 0.02), 'trim', false, 1.1);
      for (const g of [1, -1]) for (const v of [0.1, 0.9]) sweep(k.sink('trim'), Array.from({ length: 12 }, (_, i) => quilt(g * lerp(0.05, 0.93, i / 11), v, R * 0.02 + t).p), t * 0.42, (p) => k.skinAt(p), { cols: 5, caps: true });
      // two girths, buckled in front
      for (const v of [0.24, 0.76]) { const B = belt(k, s, 'dark', u0 + (v - 0.5) * 2 * long * 0.86, R * 0.2, t * 0.8), q = B[1][Math.round(B[1].length * 0.17)], q2 = B[1][Math.round(B[1].length * 0.2)]; buckle(k, 'brass', { p: q.p.clone().addScaledVector(q.n, t * 0.4), n: q.n }, R * 0.27, q2.p.clone().sub(q.p)); }
      // the flaps, cut round below, and the seat: hollow in the middle, a shelf at its lower end, a pommel at the upper one
      for (const g of [1, -1]) { const F = plate(k, 'dark', 9, 12, t * 0.9, (u, v) => { const f = (v - 0.5) * 2, x = lerp(0.12, 0.2 + 0.6 * Math.sqrt(Math.max(0, 1 - Math.abs(f) ** 3.2)), u); return firm(g * x, 0.5 + f * 0.36, t * 0.5); }, 'dark'); stitches(k, 'thread', F.slice(1, -1).map((r) => r[8]), t * 0.2); }
      const seat = (u: number, v: number): Place => {
        const x = u * 2 - 1, f = (v - 0.5) * 2, low = smoothstep(0.4, 0.95, f), high = smoothstep(0.55, 0.98, -f), wide = lerp(0.36, 0.5, smoothstep(-0.6, 0.8, f)), rim = (1 - Math.abs(x) ** 3.5) * (1 - Math.abs(f) ** 14), q = firm(x * wide, 0.5 + f * 0.38, t * 0.6);
        return { ...q, p: q.p.addScaledVector(e.n, -rim * R * (0.17 + 0.95 * low * (1 - 0.3 * x * x) + 0.36 * high * (1 - 0.8 * x * x))).addScaledVector(e.t, -rim * R * 0.3 * low) };
      }, S = plate(k, 'leather', 14, 22, t * 0.5, seat, 'dark', false, 1.6);
      sweep(k.sink('dark'), Array.from({ length: 11 }, (_, i) => S[21][Math.round(lerp(2, 12, i / 10))].p), t * 0.5, sk, { cols: 6, caps: true });
      for (const j of [3, 11]) stitches(k, 'thread', S.slice(5, 16).map((r) => r[j]), t * 0.2);
      // the horn, wound with cord
      const top = S[2][7], hm = stud({ p: top.p, n: e.n.clone().negate().addScaledVector(e.t, -0.55) }, [0, 1, 0]);
      lathe(k.sink('dark'), ([[0.1, -0.12], [0.085, 0.1], [0.08, 0.2], [0.13, 0.27], [0.145, 0.32], [0.11, 0.37], [0, 0.385]] as [number, number][]).map(([x, y]) => [x * R, y * R]), hm, sk, { cols: 12 });
      hoop(k, 'brass', hm, R * 0.145, R * 0.315, t * 0.3, sk);
      // stirrups: they hang down the way everything does, whatever the horse is doing upright
      const down = e.t.clone().lerp(new Vector3(0, -1, 0), 0.5).normalize();
      k.sides((g) => {
        const q = firm(g * 0.6, 0.46, t * 1.6), side = new Vector3(g, 0, 0), foot = q.p.clone().addScaledVector(down, R * 1.0).add(new Vector3(g * R * 0.12, 0, 0)), W = R * 0.31;
        for (const o of [-1, 1]) sweep(k.sink('leather'), curveOf([q.p, q.p.clone().lerp(foot, 0.5).addScaledVector(side, R * 0.05), foot], 8), () => [t * 0.4, R * 0.095], sk, { cols: 6, up: new Vector3(g, 0, 0.01 * o).normalize(), caps: true });
        const across = new Vector3(0, -down.z, down.y), P = (x: number, y: number) => foot.clone().addScaledVector(across, x * W).addScaledVector(down, y * W);
        buckle(k, 'brass', { p: q.p.clone().lerp(foot, 0.42).addScaledVector(side, R * 0.075), n: side }, R * 0.19, down, sk);
        k.cord('brass', [P(0, -0.12), P(0.42, 0.1), P(0.72, 0.62), P(0.82, 1.18), P(0.4, 1.26), P(-0.4, 1.26), P(-0.82, 1.18), P(-0.72, 0.62), P(-0.42, 0.1), P(0, -0.12)], t * 0.62, sk, { cols: 6 });
        k.cord('brass', [P(-0.8, 1.24), P(0, 1.3), P(0.8, 1.24)], [t * 0.5, R * 0.1], sk, { cols: 7, up: down });
      });
    },
  },
  {
    id: 'seahorse-lance', label: 'Lance and shield', about: 'It has been in every tournament of the reef. Nobody has told it that the others were only standing about.', slot: 'body',
    channels: { strap: { kind: 'leather', color: '#6b3a26' }, brass: GOLD, wood: { kind: 'straw', color: '#c98f4e' }, paint: { kind: 'cloth', color: '#b8343a' }, pale: { kind: 'cloth', color: '#f3e8cc' }, steel: { kind: 'metal', color: '#aeb9c0' } },
    build(k) {
      const s = shape(k.traits), uc = s.near(k.j('Chest')[1], k.j('Chest')[2]).u, u = lerp(uc, s.root, 0.3), e = s.at(u), R = (e.w + e.f + e.b) / 3, t = R * 0.05, sk = k.on('Chest'), B = belt(k, s, 'strap', u, R * 0.3, t), n = B[1].length, up = new Vector3(0, 1, 0);
      { const q = B[1][Math.round(n * 0.25)], x = B[1][Math.round(n * 0.25) + 1].p.clone().sub(q.p); buckle(k, 'brass', { p: q.p.clone().addScaledVector(q.n, t * 0.4), n: q.n }, R * 0.34, x); for (const f of [0.31, 0.34, 0.37]) { const h = B[1][Math.round(n * f)]; k.bead('brass', h.p, t * 0.55, h.skin, { rows: 4, cols: 6 }); } }
      // the lance along its right side, in a leather cup with a hook over it: couched, the tip a little up
      const hold = skinOn(k, s, u, 8, 0, -1), o = hold.p.clone().add(new Vector3(-R * 0.36, 0, 0)), dir = new Vector3(0.1, 0.15, 1).normalize(), m = stud({ p: o, n: dir }, up), P = (q: [number, number][]) => q.map(([x, y]) => [x * R, y * R] as [number, number]);
      lathe(k.sink('wood'), P([[0, -1.62], [0.1, -1.6], [0.15, -1.5], [0.145, -1.3], [0.1, -1.05], [0.095, -0.5], [0.095, 0.3], [0.13, 0.62], [0.17, 0.8], [0.155, 1.3], [0.11, 3], [0.06, 4.7], [0.05, 4.76]]), m, sk, { cols: 14 });
      // painted round in a spiral, from the hand guard to the tip
      for (const [ch, o2] of [['paint', 0], ['pale', 0.5]] as const) sheet(k.sink(ch), 4, 72, (a, v, p) => { const y = lerp(1.0, 4.5, a), rr = lerp(0.176, 0.082, a) + 0.006, w = (a * 5 + o2 + (v - 0.5) * 0.34) * TAU; p.set(Math.cos(w) * rr * R, y * R, Math.sin(w) * rr * R).applyMatrix4(m); }, () => sk, (p) => { const q = p.clone().sub(o); return q.addScaledVector(dir, -q.dot(dir)); });
      lathe(k.sink('steel'), P([[0.1, 0.34], [0.36, 0.48], [0.44, 0.64], [0.46, 0.62], [0.42, 0.82], [0.17, 0.98]]), m, sk, { cols: 18 });
      hoop(k, 'brass', m, R * 0.455, R * 0.64, t * 0.6, sk);
      lathe(k.sink('steel'), P([[0.075, 4.62], [0.085, 4.72], [0.05, 4.86], [0.035, 5.02], [0, 5.12]]), m, sk, { cols: 10 });
      for (const y of [4.62, -1.08, 0.3]) hoop(k, 'brass', m, R * (y > 4 ? 0.08 : 0.105), R * y, t * 0.42, sk);
      // the cup and the hook
      lathe(k.sink('strap'), P([[0.13, -0.42], [0.165, -0.42], [0.175, 0], [0.165, 0.2], [0.125, 0.2]]), m, sk, { cols: 12 });
      for (const y of [-0.36, 0.14]) hoop(k, 'brass', m, R * 0.17, R * y, t * 0.36, sk);
      for (const y of [-0.3, 0.08]) { const c = at3(m, 0, y * R, 0), q = skinOn(k, s, u - (y + 0.1) * R * 0.02, 8 + 30 * y, 0, -1).p; k.cord('strap', [q.clone().add(new Vector3(R * 0.06, 0, 0)), c.clone().add(new Vector3(R * 0.13, 0, 0))], [R * 0.09, R * 0.05], sk, { up }); }
      // the pennon under the tip, blown back, cut like a swallow's tail
      const F = (x: number, y: number) => at3(m, 0, (4.42 - x * 1.9) * R, 0).addScaledVector(up, -0.06 * R - R * (y * 0.62 * (1 - 0.35 * x) + 0.16 * x)).add(new Vector3(-R * 0.13 * Math.sin(x * 6.5 + y) * x - R * 0.03, 0, 0));
      for (const [ch, y0, y1] of [['paint', 0, 0.5], ['pale', 0.5, 1]] as const) for (const sg of [1, -1]) sheet(k.sink(ch), 4, 14, (a, v, p) => { const y = lerp(y0, y1, v), cut = 1 - 0.42 * (1 - Math.abs(y - 0.5) * 2); p.copy(F(a * cut, y)).x += sg * t * 0.2; }, () => sk, new Vector3(sg, 0, 0));
      for (const y of [0, 1]) k.cord('brass', Array.from({ length: 9 }, (_, i) => F(i / 8, y)), t * 0.28, sk, { cols: 5 });
      // the shield before its left side: halved, a shell on it, rivets round the rim
      const g = skinOn(k, s, u, 40, R * 0.2), sm = stud({ p: g.p, n: new Vector3(g.n.x, 0, g.n.z).normalize() }, up), H = R * 1.12, wide = (y: number) => 0.74 * (y > 0.1 ? 1 + 0.05 * smoothstep(0.5, 1, y) : Math.sqrt(Math.max(0, 1 - ((0.1 - y) / 1.18) ** 2.1))), D = (x: number, y: number, lift = 0) => at3(sm, x * wide(y) * H, H * (0.2 * (1 - 0.8 * x * x) - 0.08 * y * y) + lift, H * (y + (y > 0 ? 0.07 * (Math.abs(x) - 0.5) * y : 0)));
      for (const [ch, x0, x1] of [['paint', 0, 1], ['pale', -1, 0]] as const) sheet(k.sink(ch), 16, 7, (a, v, p) => { p.copy(D(lerp(x0, x1, a), lerp(-1.07, 0.92, v))); }, () => sk, g.n);
      sheet(k.sink('strap'), 16, 10, (a, v, p) => { p.copy(D(a * 2 - 1, lerp(-1.07, 0.92, v), -t * 1.1)); }, () => sk, g.n.clone().negate());
      const rim = [...Array.from({ length: 17 }, (_, i) => D(1, lerp(0.92, -1.07, i / 16), -t * 0.4)), ...Array.from({ length: 16 }, (_, i) => D(-1, lerp(-1.07, 0.92, (i + 1) / 16), -t * 0.4)), ...Array.from({ length: 7 }, (_, i) => D(lerp(-1, 1, (i + 1) / 8), 0.92, -t * 0.4))];
      sweep(k.sink('steel'), rim, t * 1.15, sk, { closed: true, cols: 6 });
      for (let i = 1; i < 40; i += 3) k.bead('brass', rim[i].clone().addScaledVector(g.n, t * 0.95), t * 0.55, sk, { rows: 4, cols: 6 });
      scallop(k, 'brass', shift(stud({ p: D(0, -0.38, t * 0.4), n: g.n }, up), 0, 0, 0, 0), H * 0.72, sk, 7);
      for (const y of [0.3, -0.3]) k.cord('strap', [D(0, y, -t), skinOn(k, s, u - y * R * 0.3, 40).p], [R * 0.12, R * 0.05], sk, { up });
    },
  },
  {
    id: 'seahorse-garland', label: 'Garland of shells', about: 'Kelp, anemones, scallops and a starfish that has not agreed to this.', slot: 'neck',
    channels: { kelp: { kind: 'cloth', color: '#5d7f3c' }, stem: { kind: 'cloth', color: '#3f5a2c' }, shell: { kind: 'plastic', color: '#f2a58c' }, cream: { kind: 'plastic', color: '#fbecd2' }, pearl: { kind: 'plastic', color: '#f6f1ea' }, star: { kind: 'felt', color: '#e0662f' }, bloom: { kind: 'cloth', color: '#b04a8c' } },
    build(k) {
      const s = shape(k.traits), a = k.need('neck'), u0 = s.near(a.at.y, a.at.z).u, r = Math.max(a.r, 0.03) * 1.12, N = k.n(44), at = (f: number, out = 0, down = 0): Place => { const w = f * TAU, c = Math.cos(w), d = Math.sin(w); return skinOn(k, s, u0 + down + r * 0.9 * Math.max(0, d) ** 1.5, Math.atan2(d, Math.abs(c)) / DEG, out, c < 0 ? -1 : 1); };
      // two stems wound round each other
      const ring = Array.from({ length: N }, (_, i) => at(i / N, r * 0.13));
      for (const o of [0, Math.PI]) sweep(k.sink('stem'), ring.map((q, i) => q.p.clone().addScaledVector(q.n, r * 0.07 * Math.cos((i / N) * TAU * 7 + o)).add(new Vector3(0, r * 0.07 * Math.sin((i / N) * TAU * 7 + o), 0))), r * 0.06, (_p, f) => ring[Math.round(f * N) % N].skin, { closed: true, cols: 5 });
      // leaves of kelp that hang from it, ruffled at the edges
      for (let i = 0; i < 17; i++) { const f = (i + 0.3 * hash(i * 3)) / 17, q = at(f, r * 0.13), len = r * (0.85 + 0.5 * hash(i * 1.7)), d = q.n.clone().multiplyScalar(0.5).add(new Vector3((hash(i * 7) - 0.5) * 0.6, -1, (hash(i * 9) - 0.5) * 0.5)).normalize(), side = new Vector3().crossVectors(d, q.n).normalize(); strand(k, 'kelp', [0, 0.35, 0.7, 1].map((v) => q.p.clone().addScaledVector(d, len * v).addScaledVector(q.n, r * 0.1 * Math.sin(v * 5 + i)).addScaledVector(side, r * 0.06 * Math.sin(v * 7 + i * 2))), (v) => [r * 0.022, r * 0.17 * Math.sin(Math.PI * Math.min(1, 0.12 + v * 0.8)) * (1 + 0.2 * Math.sin(v * 25 + i))], q.skin, { cols: 6, up: q.n }); }
      // and what is stuck in it: the big shell in front, then by turns
      const put = (f: number, kind: number, g: number) => {
        const q = at(f, r * 0.2), n = q.n.clone().add(new Vector3(0, 0.12, 0)).normalize(), R = r * g, m = stud({ p: q.p, n }, new Vector3(0, -1, 0));
        if (kind < 2) { scallop(k, kind ? 'cream' : 'shell', shift(m, 0, 0, -R * 0.5), R, q.skin, 6); k.bead('pearl', at3(m, 0, R * 0.22, -R * 0.55), R * 0.17, q.skin, { rows: 5, cols: 8 }); }
        else if (kind === 2) { for (let j = 0; j < 11; j++) { const w = (j / 11) * TAU, x = j % 2 ? 0.92 : 0.72; strand(k, 'bloom', [[0.12, 0.05], [0.42 * x, 0.34], [0.78 * x, 0.36], [x, 0.16]].map(([d, y]) => at3(m, Math.cos(w) * d * R, y * R, Math.sin(w) * d * R)), (v) => R * lerp(0.13, 0.085, v), q.skin, { cols: 5 }); } k.bead('cream', at3(m, 0, R * 0.22, 0), [R * 0.24, R * 0.2, R * 0.24], q.skin, { rows: 5, cols: 8 }); }
        else { for (let j = 0; j < 5; j++) { const w = (j / 5) * TAU + 0.3; strand(k, 'star', [[0, 0.12], [0.45, 0.17], [0.85, 0.1], [1.05, 0.02 + 0.12 * (j % 2)]].map(([d, y]) => at3(m, Math.cos(w) * d * R, y * R, Math.sin(w) * d * R)), (v) => [R * lerp(0.17, 0.06, v), R * lerp(0.27, 0.09, v)], q.skin, { cols: 7, up: n }); for (const d of [0.25, 0.5, 0.75]) k.bead('cream', at3(m, Math.cos(w) * d * R, R * (0.31 - 0.13 * d), Math.sin(w) * d * R), R * 0.045, q.skin, { rows: 3, cols: 5 }); } }
      };
      put(0.25, 0, 0.8);
      for (const [f, kind, g] of [[0.13, 2, 0.52], [0.375, 3, 0.62], [0.015, 1, 0.55], [0.49, 2, 0.5], [0.9, 0, 0.5], [0.61, 1, 0.52], [0.755, 2, 0.5]]) put(f, kind, g);
      for (let i = 0; i < 16; i++) { const q = at((i + 0.5) / 16, r * 0.24, (hash(i) - 0.5) * r * 0.2); k.bead('pearl', q.p, r * (0.07 + 0.035 * hash(i * 5)), q.skin, { rows: 5, cols: 7 }); }
    },
  },
  {
    id: 'seahorse-ribbon', label: 'Ribbon and bell', about: 'Wound round its tail like a barber\'s pole. The bell is so that you know when it lets go.', slot: 'tail',
    channels: { ribbon: { kind: 'cloth', color: '#2f8a86' }, edge: { kind: 'cloth', color: '#f3e3b4' }, brass: GOLD, dark: { kind: 'metal', color: '#4a3a22' } },
    build(k) {
      const s = shape(k.traits), tail = s.long - s.root, turns = 4.5, u = (v: number) => s.root + tail * lerp(0.12, 0.76, v), wide = tail * 0.03, wind = (v: number, w: number): Place => { const a = v * turns * 360 + 90, c = Math.cos(a * DEG), d = Math.sin(a * DEG), e = s.at(u(v)); return skinOn(k, s, u(v) + (w - 0.5) * 2 * wide * clamp(e.w / 0.028, 0.45, 1), Math.atan2(d, Math.abs(c)) / DEG, 0.001, c < 0 ? -1 : 1); }, first = s.at(u(0)), thick = first.w * 0.055;
      plate(k, 'ribbon', 3, 120, thick, (w, v) => wind(v, w), 'edge', false, 0.85);
      // tied in front, above, and at its other end a bell
      const q = skinOn(k, s, u(0) - wide * 0.2, 90, thick);
      ribbon(k, 'ribbon', q, new Vector3(1, 0, 0), first.w * 2.3, first.t.clone().multiplyScalar(0.7).addScaledVector(first.n, 0.45));
      const z = wind(1, 0.5), R = first.w * 0.5, b = z.p.clone().addScaledVector(z.n, R * 1.25), m = stud({ p: b, n: z.n.clone().negate() }, [1, 0, 0]);
      lathe(k.sink('brass'), ([[0, -1], [0.5, -0.86], [0.87, -0.5], [1, -0.06], [1.08, -0.04], [1.08, 0.06], [1, 0.08], [0.87, 0.5], [0.5, 0.86], [0.2, 0.98], [0, 1]] as [number, number][]).map(([x, y]) => [x * R, y * R]), m, z.skin, { cols: 16 });
      hoop(k, 'brass', shift(m, 0, R * 1.12, 0, 90), R * 0.22, 0, R * 0.08, z.skin);
      for (const a of [0, 90]) k.cord('dark', [-1, -0.5, 0, 0.5, 1].map((f) => { const w = f * 0.85; return at3(m, Math.cos(a * DEG) * Math.sin(w) * R * 1.01, -Math.cos(w) * R * 1.01, Math.sin(a * DEG) * Math.sin(w) * R * 1.01); }), R * 0.075, z.skin, { cols: 5 });
      for (const [f, g] of [[0.9, 0], [0.9, 90], [0.9, 180], [0.9, 270]]) k.bead('dark', at3(m, Math.cos(g * DEG) * Math.sin(f) * R, -Math.cos(f) * R, Math.sin(g * DEG) * Math.sin(f) * R), R * 0.14, z.skin, { rows: 4, cols: 6 });
      const over = wind(0.985, 0.5);
      sweep(k.sink('edge'), curveOf([-0.4, 0.5, 1.4].map((w) => { const h = wind(0.985, w); return h.p.addScaledVector(over.n, thick * 1.5); }), 6), () => [thick, first.w * 0.16], z.skin, { cols: 6, up: over.n, caps: true });
    },
  },
];

registerSpecies({
  id: 'seahorse',
  label: 'Seahorse',
  about: 'The front of a horse, the tail of a monkey, a suit of armour, and it is a fish.',
  group: 'water',
  plan: 'swimmer',
  scale: 0.24,
  sliders: {
    long: { label: 'Height', min: 0.85, max: 1.22 },
    belly: { label: 'Belly', min: 0.72, max: 1.4 },
    head: { label: 'Head', min: 0.8, max: 1.3 },
    snout: { label: 'Snout', min: 0.35, max: 1.6 },
    eyes: { label: 'Eyes', min: 0.7, max: 1.6 },
    crown: { label: 'Crown', min: 0, max: 2 },
    trim: { label: 'Thorns and leaves', min: 0.4, max: 1.7 },
    fin: { label: 'Back fin', min: 0.6, max: 1.7 },
    tail: { label: 'Tail', min: 0.7, max: 1.35 },
    curl: { label: 'Curl of the tail', min: 0.5, max: 1.25 },
  },
  options: { build: { label: 'Build', values: Object.keys(BUILDS) }, trim: { label: 'Trimmings', values: ['bumps', 'thorns', 'warts', 'mane', 'leaves'] } },
  patterns: ['golden', 'saddles', 'zebra', 'tiger', 'freckles', 'warts', 'pearls', 'dragon'],
  colors: { coat: '#e3a12f', dark: '#8a4a1c', light: '#f8e3a4', mark: '#fff3cf', fin: '#f3cf7a', eyes: '#d98a2b', mouth: '#8c4a3a', prey: '#f0a08a', stem: '#c4515a', leaf: '#7f9a3a' },
  breeds: {
    common: { label: 'Common seahorse', about: 'Gold, gallant, and a very bad swimmer.' },
    thorny: { label: 'Thorny seahorse', about: 'Nobody has swallowed one twice.', size: 0.9, options: { trim: 'thorns' }, body: { snout: 1.12, crown: 1.35, belly: 0.9 }, pattern: 'saddles', colors: { coat: '#a9b27a', dark: '#4c5534', light: '#e9e6bd', mark: '#f0ecd0', fin: '#cdd19b', eyes: '#c9b04a' } },
    bigbelly: { label: 'Big-bellied seahorse', about: 'The biggest of them, and most of it is in front.', size: 1.7, options: { build: 'pot' }, pattern: 'freckles', colors: { coat: '#e2c47e', dark: '#5f4426', light: '#fbf1d2', mark: '#f6d56a', fin: '#ecd69c', eyes: '#b9772b' }, manner: { tempo: 0.9 } },
    zebra: { label: 'Zebra seahorse', about: 'A horse in stripes. It has heard the joke.', size: 0.6, pattern: 'zebra', body: { belly: 0.88, long: 1.05 }, colors: { coat: '#f0e7c8', dark: '#2a2320', light: '#fbf6e2', mark: '#ffffff', fin: '#d8caa0', eyes: '#c7a53c' } },
    tigertail: { label: 'Tiger-tail seahorse', about: 'Black velvet above, and a yellow tail with rings to hold on with.', size: 1.05, body: { tail: 1.18, curl: 1.08 }, pattern: 'tiger', colors: { coat: '#3a332e', dark: '#17130f', light: '#e8b92f', mark: '#f7dc7c', fin: '#c99a2b', eyes: '#e0b63a' } },
    maned: { label: 'Maned seahorse', about: 'Short in the face, and it has never been to a barber.', size: 0.6, options: { build: 'pot', trim: 'mane' }, body: { belly: 0.86, snout: 0.85, crown: 1.1 }, pattern: 'pearls', colors: { coat: '#8c5a8f', dark: '#46294f', light: '#e6b9cf', mark: '#fbe9f0', fin: '#d58fb1', eyes: '#d9b14a' } },
    pygmy: { label: 'Pygmy seahorse', about: 'As big as a grain of rice, and dressed up as the coral it sits on.', size: 0.2, options: { build: 'stub', trim: 'warts' }, body: { eyes: 1.05 }, pattern: 'warts', colors: { coat: '#eccfcf', dark: '#b98a96', light: '#fbeeea', mark: '#e2405a', fin: '#f2dfdc', eyes: '#d8607a' }, manner: { tempo: 1.1 } },
    leafy: { label: 'Leafy sea dragon', about: 'It is not a weed. It would like you to go on thinking so.', size: 1.9, options: { build: 'dragon', trim: 'leaves' }, body: { trim: 1.25 }, pattern: 'dragon', colors: { coat: '#d98a2c', dark: '#6f3f63', light: '#f7dc8a', mark: '#f3e7a0', fin: '#e8c868', eyes: '#d8c04a', leaf: '#7f9a3a' }, manner: { tempo: 0.85 } },
  },
  clips: CLIPS,
  wear: WEAR,
  gaits: { swim: { time: 1.6, stride: 0.26 }, swimfast: { time: 0.95, stride: 0.42 } },
  channels: { coral: { kind: 'felt', color: 'stem' }, polyp: { kind: 'cloth', color: '#f6dfa8' }, young: { kind: 'plastic', color: 'light' }, prey: { kind: 'plastic', color: 'prey' } },
  jawOpen: 0,
  fur: null,
  bare: ['feet'],
  fine: (_x, y, z, k) => { const s = shape(k.traits), j = k.skel.at[k.skel.index.Head]; return y > j.y - 0.05 && z > j.z - 0.06 ? 1.9 : s.near(y, z).tail > 0.5 ? 1.25 : 1; },
  skeleton(t) {
    const s = shape(t), k = new SwimSkel(), J = s.joints, tails = J.tail.map((_, i) => `Tail${i + 1}`);
    k.afloat = true;
    k.bone('Body', null, [0, 0, 0]).bone('Chest', 'Body', J.chest).bone('Neck1', 'Chest', J.neck[0]).bone('Neck2', 'Neck1', J.neck[1]).bone('Head', 'Neck2', s.P(0, 0, 0)).bone('Jaw', 'Head', s.P(0, 0.022, s.snout - 0.022));
    k.pair('Eye', 'Head', s.eye).pair('Lid', 'Head', s.eye).bone('Loin', 'Body', J.loin);
    tails.forEach((n, i) => k.bone(n, i ? tails[i - 1] : 'Loin', J.tail[i]));
    k.roles = { front: ['Chest'], back: ['Loin'], neck: ['Neck1', 'Neck2'], head: 'Head', jaw: 'Jaw', tail: tails, ears: [], eye: 'Eye', lid: 'Lid', wing: [] };
    k.nose.set(...s.tip);
    k.end.copy(s.line[s.line.length - 1].p);
    Object.assign(k.style, { axis: 'side', much: 0, arms: 0.7, armRate: 2.2, soft: 1, bank: 10, gape: 0 });
    for (const f of s.fins) addFin(k, f);
    // what is hidden in it: the twig, inside the tail that will hold it; its young, at the door of the pouch; and what it eats, in its mouth
    k.bone('Stem', tails[GRIP - 1], J.tail[GRIP - 1]);
    const door = s.on(s.root * 0.74, 90, -0.02).toArray() as V3;
    for (const n of [1, 2, 3]) k.bone(`Brood${n}`, 'Loin', door);
    k.bone('Prey', 'Head', s.P(0, 0.034, s.snout - 0.012));
    return k;
  },

  flesh(k) {
    const s = shape(k.traits), f = k.flesh, { b, P, size, eye, er } = s, trim = k.opt('trim'), R = (e: Point): [number, number, number] => [e.w, e.f, e.b], key = (u: number): TubeKey => { const e = s.at(u); return { p: e.p.toArray() as V3, r: R(e) }; }, tails = k.skel.roles.tail;
    f.cell = 0.0094;
    f.tube({ part: 'trunk', bones: ['Head', 'Neck2', 'Neck1', 'Chest', 'Body', 'Loin', tails[0]], k: 0.026, e: 2.5, keys: Array.from({ length: 11 }, (_, i) => key((s.root * 1.06 * i) / 10)) });
    for (const [a, c, n] of [[0, 0.52, 7], [0.44, 1, 9]]) f.tube({ part: 'tail', bones: a ? tails.slice(5) : ['Loin', ...tails.slice(0, 8)], k: a ? 0.002 : 0.02, e: 2.8, keys: Array.from({ length: n }, (_, i) => key(lerp(s.root, s.long, lerp(a, c, i / (n - 1))))) });
    // the skull, the plate over its gills, the snout with a small trumpet at its end
    f.ball({ part: 'head', bone: 'Head', at: P(0, 0.047, 0.018), r: [0.041 * size, 0.045 * size, 0.054 * size], k: 0.03, turn: [b.tilt, 0, 0] });
    f.ball({ part: 'head', bone: 'Head', at: P(0, 0.058, -0.012), r: [0.03 * size, 0.04 * size, 0.036 * size], k: 0.03 });
    f.both(() => f.ball({ part: 'head', bone: 'Head', at: P(0.017, 0.022, 0.026), r: [0.028 * size, 0.034 * size, 0.043 * size], k: 0.02, turn: [b.tilt, 0, 0] }));
    const r = b.snout[1] * size, L = s.snout, long = L - 0.045;
    f.tube({ part: 'snout', bones: ['Head'], k: 0.026, cap: 0.35, keys: ([[0.042, 1.7, 1.75, 1.5], [0.045 + long * 0.22, 1.12, 1.25, 1.1], [0.045 + long * 0.55, 0.86, 0.92, 0.88], [L - 0.02, 0.92, 0.9, 0.95], [L, 1.1, 0.98, 1.1]] as const).map(([z, w, u, d]) => ({ p: P(0, lerp(0.04, 0.028, z / L), z), r: [r * w, r * u, r * d] as [number, number, number] })) });
    f.ball({ part: 'snout', bone: 'Jaw', at: P(0, 0.028 - b.snout[1] * 0.62, L - 0.006), r: [r * 0.92, r * 0.62, r * 0.85], k: 0.006 });
    // (its mouth is as small as a coin's slot, at the very end, and looks up)
    f.dig({ cut: 'mouth', keys: [-1, 0, 1].map((x) => ({ p: P(x * b.snout[1] * 0.5, 0.028 + b.snout[1] * 0.14, L + 0.006 - Math.abs(x) * 0.004), r: r * (x ? 0.24 : 0.32) })), k: 0.004 });
    f.both(() => {
      const [ex, ey, ez] = eye, q = (x: number, up: number, ahead: number): V3 => { const o = P(0, up, ahead), z = P(0, 0, 0); return [ex + x * er, ey + (o[1] - z[1]) / size * er, ez + (o[2] - z[2]) / size * er]; };
      f.ball({ part: 'head', bone: 'Head', at: q(-0.35, 0, 0), r: [er * 0.95, er * 1.28, er * 1.32], k: 0.016 });
      f.tube({ part: 'head', bones: ['Head'], k: 0.01, keys: [{ p: q(-0.05, 0.55, 1.25), r: er * 0.24 }, { p: q(0.3, 1.05, 0.15), r: er * 0.36 }, { p: q(-0.05, 0.55, -1.25), r: er * 0.24 }] });
      f.dig({ cut: 'socket', at: [ex + er * 0.28, ey, ez], r: er, k: 0.005 });
      // the edge of the gill's plate
      f.crease([P(0.036, 0.058, -0.016), P(0.043, 0.034, -0.018), P(0.043, 0.012, -0.004), P(0.036, -0.006, 0.018)], 0.0075, 0.0075);
      f.dig({ cut: 'nostril', at: P(0.0135, 0.062, 0.084), r: 0.0048 * size, k: 0.003 });
    });
    // the crown: a stalk that opens into points (`parts` draws them)
    const C = k.b('crown') * b.crown;
    if (C > 0.05) f.tube({ part: 'crown', bones: ['Head'], k: 0.014, keys: [[-0.03, 0.021], [0.012 * C, 0.0155], [0.026 * C, 0.018]].map(([y, w]) => ({ p: P(0, 0.088 + y, -0.006 - y * 0.25), r: w * size * lerp(1, Math.sqrt(C), 0.5) })) });
    if (s.warts) for (const l of s.warts.values()) for (const [q, w] of l) f.ball({ part: 'wart', at: q, r: w, k: 0.005 });
    // rings and keels, a knob where they cross
    f.relief((x, y, z) => {
      const a = armour(s, x, y, z), q = a.q;
      if (q.u < 0.004 || q.u > s.long - 0.004) return 0;
      const g = ((q.w + q.f + q.b) / 3) * smoothstep(0.0, 0.04, q.u) * (trim === 'warts' ? 0.6 : 1);
      return g * (0.055 * a.ring + 0.06 * a.keel + 0.15 * a.ring * a.keel - 0.03);
    }, 0.02);
    f.finer('y', P(0, 0, 0)[1] - 0.02, P(0, 0.1, 0)[1], 1.6);
    f.finer('z', P(0, 0.028, 0.1)[2], s.tip[2] + 0.02, 1.3);
  },

  paint(p, c, t) {
    const s = shape(t), fin = finOf(p), pat = t.pattern, trim = t.options.trim, leaf = p.on.startsWith('leaf|') ? p.on.split('|').map(Number) : null;
    if (fin) {
      p.set(c.fin);
      if (pat === 'zebra' || pat === 'tiger') p.mix(c.dark, 0.7 * edge(Math.sin(fin.v * 15 + 0.6), 0.2, 0.2));
      else p.mix(c.dark, 0.55 * edge(fin.v, 0.8, 0.05) * (1 - edge(fin.v, 0.93, 0.03))).mix(c.coat, 0.6 * (1 - edge(fin.v, 0.2, 0.2)));
      rayed(p, fin, c.dark, 0.5);
      return;
    }
    const a = armour(s, p.x, p.y, p.z), q = a.q, head = p.part === 'head' || p.part === 'snout' || p.part === 'crown' || q.u < 0.012, n = cloud(p.x, p.y, p.z, 0.07, t.seed), wild = noise(p.x, p.y, p.z, 0.045, t.seed) - 0.5, front = head ? 0 : a.round, ahead = (p.z - s.P(0, 0, 0)[2]) / s.size;
    p.cut = null;
    if (leaf) { const [, v, side, dark] = leaf; p.set(c.coat).mix(c.leaf ?? c.mark, smoothstep(0.05, 0.6, v)).mix(c.dark, 0.45 * (1 - edge(Math.abs(side), 0.1, 0.06)) * (1 - v) + 0.4 * dark).mix(c.light, 0.5 * edge(Math.abs(side), 0.72, 0.1)); return; }
    p.set(c.coat);
    // the face: from the brow down the snout, and the lines that run out from its eye
    const e = s.eye, dy = p.y - e[1], dz = p.z - e[2], far = Math.hypot(dy, dz) / s.er, turn = Math.atan2(dy, dz) / DEG, rays = head && p.part !== 'crown' ? edge(Math.sin(turn * DEG * 9 + 0.7), 0.35, 0.25) * edge(far, 1.45, 0.1) * (1 - edge(far, 2.7 + wild * 1.4, 0.25)) : 0, snout = p.part === 'snout' ? edge(ahead, 0.07, 0.02) : 0, belly = edge(front, 52 + wild * 26, 8), plate = belly * (0.55 + 0.45 * (1 - a.ring));
    if (pat === 'golden') p.mix(c.dark, 0.5 * edge(n, 0.57, 0.05)).mix(c.light, 0.8 * plate).mix(c.light, 0.65 * spots(p, 0.034, 0.2, t.seed + 4) * (1 - belly)).mix(c.light, 0.75 * rays).mix(c.light, 0.35 * snout);
    else if (pat === 'saddles') {
      const v = q.ring / 6 + 0.3 + 0.1 * wild, d = Math.abs(v - Math.round(v));
      p.mix(c.light, 0.7 * plate).mix(c.dark, 0.35 * edge(n, 0.55, 0.05)).mix(c.dark, head ? 0 : 0.85 * (1 - edge(d, 0.16 - 0.0011 * (front + 90), 0.03)) * (1 - belly)).mix(c.mark, 0.7 * spots(p, 0.03, 0.18, t.seed)).mix(c.light, 0.8 * rays).mix(c.light, 0.85 * snout * (1 - edge(Math.abs((((ahead / 0.052) % 1) + 1) % 1 - 0.5), 0.2, 0.06)));
    } else if (pat === 'zebra') {
      const v = head ? (p.part === 'snout' ? ahead / 0.034 : turn / 30) : q.ring / 2 + 0.0035 * Math.abs(front - 20) + 0.5 * wild, d = Math.abs((((v % 1) + 1) % 1) - 0.5) * 2, w = head && p.part !== 'snout' ? edge(far, 1.5, 0.2) : 1;
      p.mix(c.light, 0.6 * plate).mix(c.dark, 0.95 * w * edge(d, 0.5 + 0.4 * wild, 0.1));
    } else if (pat === 'tiger') {
      const g = q.tail < 0 ? 0 : edge(q.tail, 0.03 + 0.1 * wild, 0.06), v = q.ring / 4.4, d = Math.abs(v - Math.round(v)) * 2;
      p.mix(c.light, 0.35 * edge(n, 0.6, 0.04)).mix(c.light, 0.95 * g * edge(d, 0.4, 0.06)).mix(c.dark, 0.6 * g * (1 - edge(d, 0.4, 0.06))).mix(c.light, 0.85 * plate * (1 - g)).mix(c.light, 0.9 * rays).mix(c.light, 0.9 * snout * edge(Math.sin((ahead / 0.046) * TAU), 0.1, 0.3)).mix(c.mark, 0.6 * spots(p, 0.03, 0.16, t.seed) * (1 - g));
    } else if (pat === 'freckles') {
      const v = q.ring / 5, d = Math.abs(v - Math.round(v)) * 2;
      p.mix(c.light, 0.75 * plate).mix(c.mark, 0.6 * edge(n, 0.55, 0.05) * (1 - belly)).mix(c.dark, 0.85 * spots(p, 0.034, 0.2, t.seed) * (1 - 0.6 * belly)).mix(c.dark, head ? 0 : 0.65 * smoothstep(0.04, 0.1, q.tail) * (1 - edge(d, 0.4 + wild * 0.4, 0.07))).mix(c.dark, 0.6 * rays);
    } else if (pat === 'warts') p.mix(c.dark, 0.35 * edge(n, 0.55, 0.05)).mix(c.light, 0.7 * plate).mix(c.dark, 0.35 * rays).mix(c.mark, 0.3 * snout);
    else if (pat === 'pearls') p.mix(c.dark, 0.55 * edge(n, 0.5, 0.05)).mix(c.light, 0.65 * plate).mix(c.light, 0.85 * rays).mix(c.mark, 0.9 * spots(p, 0.023, 0.22, t.seed + 2) * (head ? 0.8 : edge(a.ring, 0.3, 0.2))).mix(c.light, 0.4 * snout);
    else if (pat === 'dragon') {
      // violet bars with a pale edge across the neck and the chest, and dots of light everywhere else
      const v = q.ring / 2.6, d = Math.abs(v - Math.round(v)) * 2, z = q.tail < 0 && !head ? 1 - edge(front, 60, 20) * 0.4 : 0;
      p.mix(c.light, 0.75 * plate).mix(c.mark, 0.8 * z * (1 - edge(d, 0.62, 0.08))).mix(c.dark, 0.95 * z * (1 - edge(d, 0.42, 0.08))).mix(c.light, 0.8 * spots(p, 0.024, 0.2, t.seed) * (z ? edge(d, 0.6, 0.1) : 1)).mix(c.dark, 0.7 * rays).mix(c.light, 0.4 * snout);
    }
    if (s.warts) {
      // (what has no bones of its own has no name either: by where they are)
      let d = 9;
      for (const n of head ? [-1, 1] : [Math.round(q.ring) - 1, Math.round(q.ring), Math.round(q.ring) + 1]) for (const [o, r] of s.warts.get(n) ?? []) d = Math.min(d, Math.hypot(p.x - o[0], p.y - o[1], p.z - o[2]) / r);
      p.mix(c.dark, 0.7 * (1 - edge(d, 1.32, 0.08))).mix(c.mark, 1 - edge(d, 1.16, 0.06)).mix(c.light, 0.45 * (1 - edge(d, 1.16, 0.06)) * edge(p.ny, 0.5, 0.15));
    }
    if (p.on === 'thorn' || p.on === 'crown' || p.part === 'crown') p.mix(c.light, p.on === 'thorn' ? 0.45 : 0.3);
    // the rings, as a pen would have them: a line under each, light on the knobs, and where the keels run
    if (!head && !p.on) {
      const small = smoothstep(0.96, 0.6, q.tail), dark = p.c[0] + p.c[1] + p.c[2] < 0.9;
      const line = 1 - edge(Math.abs(a.off - 0.31), 0.052, 0.05);
      p.tone(1 - 0.44 * line * small * (trim === 'warts' ? 0.5 : 1)).mix(c.light, (dark ? 0.32 : 0.5) * a.ring * a.keel).mix(c.light, 0.13 * a.ring * (1 - belly));
    }
    if (p.on === 'lid') p.tone(0.92);
    const [mx, my, mz] = s.tip, o = Math.hypot(p.x - mx, p.y - my, p.z - mz);
    if (p.part === 'snout') p.tone(1 - 0.5 * (1 - edge(Math.abs(o - s.b.snout[1] * 2.1), 0.0016, 0.0014)));
    { const w = s.b.snout[1] * s.size, d = p.part === 'snout' && p.nz > -0.3 ? p.from([-0.5, 0.5].map((x) => s.P(x * s.b.snout[1], 0.028 + s.b.snout[1] * 0.14, s.snout + 0.004)), false) / w : 9; p.tone(1 - 0.6 * (1 - edge(d, 0.5, 0.07))).mix(c.mouth, 0.85 * (1 - edge(d, 0.36, 0.05))); }
    const gl = p.from([s.P(0.036, 0.058, -0.016), s.P(0.043, 0.034, -0.018), s.P(0.043, 0.012, -0.004), s.P(0.036, -0.006, 0.018)], true), no = s.P(0.0135, 0.062, 0.084);
    p.tone(1 - 0.6 * (1 - edge(gl, 0.0042, 0.003))).tone(1 - 0.8 * Math.max(p.near(no, 0.0075, 0.35), p.near([-no[0], no[1], no[2]], 0.0075, 0.35)));
    p.tone(1 - 0.6 * Math.max(p.near(e, s.er * 1.12, 0.1), p.near([-e[0], e[1], e[2]], s.er * 1.12, 0.1)));
  },

  parts(k) {
    const s = shape(k.traits), { P, size } = s, trim = k.opt('trim'), T = k.b('trim'), H = k.on('Head');
    k.eye({ at: s.eye, r: s.er, dir: [1, 0.05, 0.3], iris: 0.74, pupil: 0.52, lid: 17, slant: 3, rim: 0.15 });
    drawFin(k, 'Dorsal');
    drawFin(k, 'Gill');
    // the points of the crown
    const C = k.b('crown') * s.b.crown, c = new Vector3(...P(0, 0.088 + 0.024 * C, -0.006 - 0.006 * C)), up = new Vector3(...P(0, 1, -0.2)).sub(new Vector3(...P(0, 0, 0))).normalize(), fore = new Vector3(0, up.z, -up.y).multiplyScalar(-1);
    if (C > 0.05) for (let i = 0; i < 5; i++) { const q = (i / 5) * TAU, d = new Vector3(1, 0, 0).multiplyScalar(Math.sin(q)).addScaledVector(fore, Math.cos(q)), w = size * (0.6 + 0.4 * C), L = (trim === 'thorns' ? 0.036 : trim === 'warts' ? 0.012 : 0.024) * w; k.coat('crown', (sink) => sweep(sink, [c.clone().addScaledVector(d, 0.008 * w), c.clone().addScaledVector(d, 0.016 * w + L * 0.25).addScaledVector(up, L * 0.35), c.clone().addScaledVector(d, 0.02 * w + L * 0.42).addScaledVector(up, L)], (f) => 0.0074 * w * (1 - 0.8 * f), H, { cols: 6, caps: true })); }
    if (trim === 'thorns') thorns(k, s, T);
    if (trim === 'mane') mane(k, s, T);
    if (trim === 'leaves') leaves(k, s, T);
    twig(k, s);
    brood(k);
    prey(k);
    places(k, s);
  },
});

/** The middle of the ring its tail makes when it holds on (`hang`), as the skeleton stands, and how wide that is. */
function grasp(k: SwimSkel): { at: Vector3; r: number } {
  const t = k.roles.tail, at = (i: number) => k.at[k.index[t[i]]], p = at(GRIP).clone(), q = new Quaternion(), pts: Vector3[] = [p.clone()];
  for (let i = GRIP; i < TAILS - 1; i++) { q.multiply(new Quaternion().setFromAxisAngle(X1, (-WRAP * Math.PI) / 180)); p.add(at(i + 1).clone().sub(at(i)).applyQuaternion(q)); pts.push(p.clone()); }
  const c = pts.reduce((a, b) => a.add(b), new Vector3()).multiplyScalar(1 / pts.length);
  return { at: c, r: pts.reduce((a, b) => a + b.distanceTo(c), 0) / pts.length };
}
/** A coral beside it with a twig of the right thickness, all of it hidden at the bone. */
function twig(k: Kit, s: Shape): void {
  const { r, at: mid } = grasp(k.skel as SwimSkel), o = new Vector3(...k.j('Stem')), off = mid.clone().sub(o), sk = k.on('Stem'), thick = Math.max(0.011, r * 0.95 - s.at(lerp(s.root, s.long, 0.6)).w), at = (x: number, y: number, z: number) => o.clone().add(new Vector3(x, y, z).add(off).multiplyScalar(1 / HIDE)), arm = (pts: V3[], a: number, b: number) => { const way = curve(pts.map((q) => at(...q))), n = pts.length * 4; sweep(k.sink('coral'), Array.from({ length: n + 1 }, (_, i) => way(i / n)), (f) => (lerp(a, b, f) * (1 + 0.09 * Math.sin(f * 23 + a * 900))) / HIDE, sk, { cols: 7, caps: true }); for (let i = 1; i < n; i++) { const q = way(i / n), w = i * 2.4 + a * 99, R = lerp(a, b, i / n) / HIDE; k.bead('polyp', q.add(new Vector3(Math.cos(w) * R * 0.35, Math.sin(w) * R, Math.cos(w) * R * 0.9)), R * 0.26, sk, { rows: 3, cols: 5 }); } };
  // (the held one runs from right to left, where the ring is open; the trunk stands off to its right)
  arm([[-0.2, -0.07, 0], [-0.1, -0.012, 0], [0, 0, 0], [0.1, 0.012, 0], [0.19, 0.055, -0.01]], thick * 1.2, thick * 0.62);
  arm([[-0.17, -0.36, 0.02], [-0.2, -0.22, 0], [-0.2, -0.07, 0], [-0.225, 0.08, -0.01], [-0.2, 0.22, 0.0], [-0.23, 0.33, 0.02]], thick * 1.6, thick * 0.6);
  arm([[-0.21, 0.02, 0], [-0.3, 0.1, 0.02], [-0.32, 0.22, 0.01]], thick * 0.9, thick * 0.5);
  arm([[-0.2, -0.2, 0], [-0.29, -0.13, -0.02], [-0.36, -0.02, -0.02]], thick * 0.9, thick * 0.5);
  arm([[-0.215, 0.13, 0], [-0.13, 0.2, 0.01], [-0.11, 0.29, 0.0]], thick * 0.75, thick * 0.45);
  arm([[0.12, 0.018, 0], [0.17, -0.03, 0.02], [0.24, -0.04, 0.03]], thick * 0.6, thick * 0.4);
}
/** Its young, fifteen of them in three handfuls. */
function brood(k: Kit): void {
  for (let g = 0; g < 3; g++) {
    const o = new Vector3(...k.j(`Brood${g + 1}`)), sk = k.on(`Brood${g + 1}`);
    for (let i = 0; i < 5; i++) {
      const n = g * 5 + i, a = (i / 5) * TAU + g * 0.42, far = 0.25 + 0.13 * hash(n * 3.1), c = new Vector3(Math.sin(a) * far, 0.02 + 0.3 * (hash(n * 1.7) - 0.42), Math.cos(a) * far * 0.85 + 0.05), L = 0.105 + 0.025 * hash(n), yaw = a + 1.2 * (hash(n * 7) - 0.5), at = (y: number, z: number, x = 0) => o.clone().add(c.clone().add(new Vector3(x * Math.cos(yaw) + z * Math.sin(yaw), y, z * Math.cos(yaw) - x * Math.sin(yaw)).multiplyScalar(L)).multiplyScalar(1 / HIDE));
      const way = curve([at(0.34, 0.02), at(0.16, -0.05), at(0, 0.02), at(-0.2, 0), at(-0.38, -0.02), at(-0.5, 0.08), at(-0.42, 0.18), at(-0.34, 0.12)]);
      sweep(k.sink('young'), Array.from({ length: 15 }, (_, j) => way(j / 14)), (f) => ((f < 0.35 ? lerp(0.05, 0.105, Math.sin((f / 0.35) * Math.PI) * 0.9) : lerp(0.075, 0.02, (f - 0.35) / 0.65)) * L) / HIDE, sk, { cols: 6, caps: true });
      k.bead('young', at(0.41, 0.05), [(0.1 * L) / HIDE, (0.11 * L) / HIDE, (0.12 * L) / HIDE], sk, { rows: 5, cols: 8 });
      sweep(k.sink('young'), [at(0.41, 0.1), at(0.385, 0.22), at(0.37, 0.31)], () => (0.036 * L) / HIDE, sk, { cols: 5, caps: true });
      for (const x of [1, -1]) k.bead('pupil', at(0.43, 0.09, x * 0.085), (0.034 * L) / HIDE, sk, { rows: 3, cols: 6 });
    }
  }
}
/** A shrimp that has not noticed anything. */
function prey(k: Kit): void {
  const o = new Vector3(...k.j('Prey')), sk = k.on('Prey'), at = (x: number, y: number, z: number) => o.clone().add(new Vector3(x * 1.45, y * 1.45 - 0.012, z * 1.45 + 0.13).multiplyScalar(1 / HIDE)), q = 1.45 / HIDE;
  k.cord('prey', [at(0, 0.005, -0.018), at(0, 0.01, -0.002), at(0, 0.004, 0.014), at(0, -0.008, 0.02)], 0.0068 * q, sk, { cols: 6 });
  k.bead('prey', at(0, 0.004, -0.02), 0.0082 * q, sk, { rows: 5, cols: 7 });
  for (const x of [1, -1]) { k.cord('prey', [at(x * 0.004, 0.006, -0.024), at(x * 0.016, 0.02, -0.03), at(x * 0.03, 0.022, -0.012)], 0.0014 * q, sk, { cols: 4 }); k.bead('pupil', at(x * 0.007, 0.008, -0.022), 0.003 * q, sk, { rows: 3, cols: 5 }); for (let i = 0; i < 3; i++) k.cord('prey', [at(x * 0.003, 0, -0.012 + 0.01 * i), at(x * 0.01, -0.012, -0.014 + 0.01 * i)], 0.0012 * q, sk, { cols: 4 }); }
}
/** Where a hat, a collar, a harness, a saddle go on something that stands. */
function places(k: Kit, s: Shape): void {
  const ring = (name: string, bone: string, u: number) => { const e = s.at(u); k.anchor(name, { bone, at: e.p.clone().addScaledVector(e.n, (e.f - e.b) / 2), up: e.n.clone().negate(), ahead: e.t.clone().negate(), r: (e.w + (e.f + e.b) / 2) / 2 }); };
  const J = (n: string) => s.near(k.j(n)[1], k.j(n)[2]).u, girth = lerp(J('Chest'), 0, -0.12), up = new Vector3(...s.P(0, 1, 0.55)).sub(new Vector3(...s.P(0, 0, 0)));
  // (before its crown, not over it)
  k.anchor('hat', { bone: 'Head', at: s.P(0, 0.087, 0.026), up, ahead: [0, 0, 1], r: 0.036 * s.size });
  ring('neck', 'Neck1', J('Neck1') * 0.92);
  ring('girth', 'Chest', girth);
  const b = s.at(J('Chest') * 0.98), back = s.on(b.u, -90);
  k.anchor('saddle', { bone: 'Chest', at: back, up: b.n.clone().negate(), ahead: b.t.clone().negate(), r: b.w });
  ring('tail', 'Tail5', J('Tail5'));
  k.anchor('nose', { bone: 'Head', at: s.tip, up: [0, 0.4, 1], ahead: [0, 0, 1], r: s.b.snout[1] * s.size });
}
/** Where a pygmy has its warts, and how big. */
function warts(s: Shape, much: number): Map<number, [V3, number][]> {
  const out = new Map<number, [V3, number][]>(), add = (n: number, at: V3, r: number) => { const l = out.get(n); if (l) l.push([at, r]); else out.set(n, [[at, r]]); };
  for (let n = 2; ; n++) {
    const e = s.line.find((q) => q.ring >= n);
    if (!e || e.tail > 0.8) break;
    const step = e.tail < 0 ? 2 : 3;
    if (n % step) continue;
    for (const [i, a] of ((n / step) % 2 ? [70, 14, -44] : [42, -14, -74]).entries()) for (const x of [1, -1]) { const h = hash(n * 7 + i * 3 + x + 1), r = ((e.w + e.f) / 2) * (0.17 + 0.09 * h) * much, q = s.on(e.u, a + 14 * (h - 0.5), r * 0.2); q.x *= x; if (h > 0.1) add(n, q.toArray() as V3, r); }
  }
  for (const [x, y, z, r] of [[0.013, 0.094, 0.024, 0.0115], [0.03, 0.089, -0.012, 0.0105], [0, 0.082, 0.052, 0.0105], [0.037, 0.008, 0.036, 0.0095], [0.022, 0.066, 0.075, 0.0075], [0.018, 0.075, -0.044, 0.01]]) for (const g of x ? [1, -1] : [1]) add(-1, s.P(x * g, y, z), r * s.size * much);
  return out;
}
/** A thorn on every knob of every other ring, long and short by turns; and over its eyes. */
function thorns(k: Kit, s: Shape, much: number): void {
  const one = (p: Vector3, d: Vector3, L: number, r: number, skin: Skin) => k.coat('thorn', (sink) => sweep(sink, [p.clone().addScaledVector(d, -r), p.clone().addScaledVector(d, L * 0.45), p.clone().addScaledVector(d, L).add(new Vector3(0, L * 0.12, 0))], (f) => r * (1 - 0.86 * f), skin, { cols: 6, caps: true }), p, 0.72);
  for (let n = 1; ; n++) {
    const e = s.line.find((q) => q.ring >= n);
    if (!e || e.tail > 0.86) break;
    const g = (e.w + e.f + e.b) / 3, on = e.tail < 0 ? [90, 36, -10, -52] : [44, -44], L = clamp(g * 0.62, 0.008, 0.038) * much * (n % 2 ? 1 : 0.5);
    for (const a of on) for (const x of a === 90 ? [1] : [1, -1]) { if (a === 90 && n % 2 === 0) continue; const p = s.on(e.u, a, g * 0.1), d = p.clone().sub(e.p).normalize().addScaledVector(e.t, -0.15); p.x *= x; d.x *= x; one(p, d.normalize(), L * (a === 90 ? 0.7 : 1), clamp(L * 0.24, 0.0032, 0.0075), k.skinAt(p)); }
  }
  k.sides((x) => { for (const [a, d, L] of [[s.P(0.04, 0.084, 0.044), [0.5, 0.85, 0.1], 0.026], [s.P(0.04, 0.0, 0.04), [0.6, -0.75, 0.1], 0.018], [s.P(0.016, 0.066, 0.09), [0.2, 0.9, 0.3], 0.013]] as [V3, V3, number][]) one(new Vector3(a[0] * x, a[1], a[2]), new Vector3(d[0] * x, d[1], d[2]).normalize(), L * much * s.size, 0.0055, k.on('Head')); });
}
/** Tassels of skin on its crown, down its nape and its back. */
function mane(k: Kit, s: Shape, much: number): void {
  const one = (p: Vector3, d: Vector3, L: number, r: number, skin: Skin, i: number) => { for (let j = 0; j < 3; j++) { const e = d.clone().add(new Vector3((hash(i * 3 + j) - 0.5) * 0.9, 0.25 + 0.5 * hash(i * 5 + j), (hash(i * 7 + j) - 0.5) * 0.5)).normalize(), l = L * (0.6 + 0.5 * hash(i + j * 9)); k.coat('mane', (sink) => sweep(sink, [p.clone().addScaledVector(d, -r), p.clone().addScaledVector(e, l * 0.4), p.clone().addScaledVector(e, l * 0.75).add(new Vector3(0, -l * 0.05, 0)), p.clone().addScaledVector(e, l).add(new Vector3(0, -l * 0.25, -l * 0.08))], (f) => r * (0.9 - 0.45 * f + 0.3 * Math.sin(f * 3)), skin, { cols: 5, caps: true }), p, 1.35); } };
  for (let i = 0; i < 15; i++) { const u = lerp(0.012, s.root * 1.25, i / 14), e = s.at(u), p = s.on(u, -90, 0); one(p, e.n.clone().negate(), lerp(0.078, 0.036, i / 14) * much, 0.0048, k.skinAt(p), i); }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, c = s.P(Math.sin(a) * 0.014, 0.1, -0.006 + Math.cos(a) * 0.014); one(new Vector3(...c), new Vector3(Math.sin(a) * 0.6, 0.8, Math.cos(a) * 0.6).normalize(), 0.044 * much * s.size, 0.0042, k.on('Head'), i + 40); }
  k.sides((x) => { for (const [i, a] of [s.P(0.03, 0.09, 0.05), s.P(0.032, -0.012, 0.04), s.P(0.036, -0.012, 0.016)].entries()) one(new Vector3(a[0] * x, a[1], a[2]), new Vector3(0.6 * x, i ? -0.7 : 0.7, 0).normalize(), 0.026 * much * s.size, 0.0036, k.on('Head'), i + 60 + x); });
}
/** The weeds it is dressed in: stalks that end in ragged leaves, on its head, its back, its belly and all along the tail. */
function leaves(k: Kit, s: Shape, much: number): void {
  const leaf = (p: Vector3, d: Vector3, face: Vector3, L: number, wide: number, skin: Skin, i: number) => {
    // a stalk, and a blade cut into lobes that is never quite flat; its colours come from how far out on it a place is
    const x = new Vector3().crossVectors(face, d).normalize(), n = new Vector3().crossVectors(d, x).normalize(), rows = 11, cols = 6, sink = k.sink('coat'), bend = (v: number) => p.clone().addScaledVector(d, L * v).addScaledVector(n, L * 0.16 * Math.sin(v * 3 + i)).add(new Vector3(0, -L * 0.16 * v * v, 0)), w = (v: number) => wide * (v < 0.28 ? 0.085 : (0.12 + Math.sin(Math.PI * Math.pow((v - 0.28) / 0.72, 0.72)) ** 0.8) * (0.78 + 0.3 * Math.sin(v * 26 + i * 2)));
    for (const g of [1, -1]) {
      const P = new Float32Array((rows + 1) * (cols + 1) * 3), Q = new Float32Array(P.length), from = sink.count;
      for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) { const v = r / rows, u = (c / cols) * 2 - 1, q = bend(v).addScaledVector(x, u * w(v)).addScaledVector(n, wide * 0.18 * Math.abs(u) * Math.sin(v * 9 + i) + g * 0.0028 * (1 - u * u) * (1 - 0.6 * v)), m = (r * (cols + 1) + c) * 3; P.set(q.toArray(), m); Q.set([n.x * g, n.y * g, n.z * g], m); }
      addGrid(sink, rows + 1, cols + 1, P, () => skin, { hint: Q });
      for (let m = from; m < sink.count; m++) { const r = Math.floor((m - from) / (cols + 1)), c = (m - from) % (cols + 1); k.tags.push({ sink: 'coat', from: m, to: m + 1, on: `leaf|${(r / rows).toFixed(2)}|${((c / cols) * 2 - 1).toFixed(2)}|${hash(i * 5.3).toFixed(1)}`, at: null, tip: 1 }); }
    }
  };
  let i = 0;
  const side = new Vector3(1, 0, 0), put = (u: number, round: number, L: number, wide: number, lean = 0) => { const e = s.at(u), p = s.on(u, round, -0.004); for (const x of Math.abs(round) === 90 ? [1] : [1, -1]) { const d = p.clone().sub(e.p).normalize().addScaledVector(e.t, lean), q = p.clone(); q.x *= x; d.x *= x; leaf(q, d.normalize(), Math.abs(d.x) > 0.5 ? new Vector3(0, 0, 1) : side, L * much, wide * much, k.skinAt(q), ++i); } };
  put(s.root * 0.1, -90, 0.1, 0.024, -0.2);
  put(s.root * 0.46, -90, 0.17, 0.034, 0.1);
  put(s.root * 0.6, 40, 0.13, 0.03, 0.3);
  put(s.root * 0.6, 90, 0.12, 0.03, 0.4);
  put(s.root * 0.93, 90, 0.16, 0.036, 0.2);
  put(s.root * 0.95, 20, 0.12, 0.028, 0.4);
  put(s.root * 0.84, -90, 0.13, 0.03, -0.35);
  for (let j = 0; j < 6; j++) { const u = lerp(s.root * 1.3, s.long * 0.97, j / 5); put(u, j % 2 ? 90 : -90, lerp(0.13, 0.08, j / 5), lerp(0.032, 0.022, j / 5), 0.35); if (j % 2 === 0) put(u - 0.02, 0, lerp(0.09, 0.06, j / 5), 0.022, 0.4); }
  // on the head: one over the brow, one under the chin, a small one on the nose
  const H = k.on('Head'), at = (a: V3) => new Vector3(...a);
  leaf(at(s.P(0, 0.09, 0.0)), new Vector3(0, 1, -0.25).normalize(), side, 0.11 * much, 0.026 * much, H, ++i);
  leaf(at(s.P(0, -0.012, 0.03)), new Vector3(0, -1, 0.1).normalize(), side, 0.09 * much, 0.024 * much, H, ++i);
  leaf(at(s.P(0, 0.05, 0.12)), new Vector3(0, 0.9, 0.35).normalize(), side, 0.05 * much, 0.013 * much, H, ++i);
  k.sides((x) => leaf(at(s.P(0.036 * x, 0.075, 0.0)), new Vector3(0.6 * x, 0.75, -0.3).normalize(), side, 0.075 * much, 0.018 * much, H, ++i));
}
