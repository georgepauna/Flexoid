import { Matrix4, Quaternion, Vector3 } from 'three';
import { sweep } from '../../core/builder';
import { hash, lerp, smoothstep } from '../../core/math';
import { lathe } from '../../core/prims';
import { carried } from '../clips/quadruped';
import { armed, backMap, bark, bell, bough, boughs, brush, burr, CERVID, clip, clipsOf, drape, EYE, flick, fly, go, GOING, listen, M, mixSkin, present, roar, face, finer, frame, graceful, headBack, headOf, headWays, hooves, hoop, Joints, lantern, leaf, Look, LOOK, lookAt, loose, On, paled, panel, pearl, scut, skull, strand, stud, tape } from '../cervids';
import { curve, Kit } from '../kit';
import { hold, wave } from '../pose';
import { cloud, edge, noise, RGB, Spot } from '../paint';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

/** A red deer's bones as it stands, 1.6 m to a unit: 0.76 at the withers. What a leg stands on is the fetlock: the pastern and the hoof are one piece under it. */
const JOINTS: Joints = {
  body: [0.625, -0.03], loin: [0.64, -0.14], hips: [0.65, -0.235], chest: [0.625, 0.085],
  neck: [[0.665, 0.2], [0.752, 0.262], [0.838, 0.308], [0.918, 0.34]], head: [0.985, 0.36],
  tail: [[0.702, -0.345], [0.664, -0.392], [0.612, -0.412]],
  fore: { x: 0.062, foot: 0.05, blade: [0.71, 0.165], shoulder: [0.53, 0.262], elbow: [0.462, 0.172], wrist: [0.262, 0.182], ball: [0.082, 0.172] },
  hind: { x: 0.062, foot: 0.053, hip: [0.615, -0.262], knee: [0.478, -0.182], hock: [0.302, -0.365], ball: [0.085, -0.35] },
};
const lookOf = (t: Traits): Look => {
  const b = t.body;
  return { ...LOOK, legs: b.legs, trunk: b.trunk, neck: b.neck * (1 + 0.02 * t.toon), tail: b.tail, head: 1.12 * b.head * (1 + 0.16 * t.toon), hang: 36 + 26 * (1 - b.poise), lean: 55 * (b.poise - 1), long: 0.86 * b.muzzle, droop: Math.max(0, b.lip), snout: 1 + 0.55 * Math.max(0, b.lip), roman: b.lip, throat: b.throat, bulk: b.bulk, deep: 0.5 + 0.5 * b.bulk, belly: b.belly, hump: 0.105 * b.hump, croup: 0.035 * b.rump, bone: 0.45 + 0.55 * b.bone, hoof: b.hooves, ears: b.ears, perk: t.options.antlers === 'none' || t.options.antlers === 'spikes' ? 1 : t.options.antlers === 'roe' ? 0.6 : 0.25, eyes: b.eyes };
};

// ---- antlers --------------------------------------------------------------------------------------------------------------------------------------
const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
/** Where the left one grows from, and the way it leaves the skull. */
function pedicle(k: Kit): Vector3 { return new Vector3(...headOf(k.skel, lookOf(k.traits))(0.0195, 0.034, 0.03)); }
function antlers(k: Kit): void {
  const kind = k.opt('antlers'), size = k.b('antlers');
  if (kind === 'none' || size < 0.12) return;
  const l = lookOf(k.traits), root = pedicle(k), S = size * l.head, T = 1.32 * Math.pow(size, 0.65) * l.head, off = (x: number, y: number, z: number) => root.clone().add(V(x * S, y * S, z * S)), seed = k.traits.seed;
  const up = headWays(l).up;
  /** A tine off a beam: from `f` along it the way `d`, `len` long, its tip bent the way `bend`. */
  const tine = (c: (f: number) => Vector3, f: number, d: Vector3, len: number, r: number, bend = V(0, 0.4, 0), pale: [number, number] = [0.45, 1], more: { flat?: number; front?: Vector3; only?: 1 | -1 } = {}) => {
    const a = c(f), w = d.clone().normalize(), L = len * S;
    bough(k, { line: [0, 0.22, 0.45, 0.7, 1].map((v) => a.clone().addScaledVector(w, L * v).addScaledVector(bend, L * v * v)), r: (v) => { const q = r * T * (1.12 * (1 - smoothstep(0, 0.25, v)) * 0.25 + 1 - 0.93 * Math.pow(v, 1.5)); return more.flat ? [q * more.flat, q] : q; }, front: more.front, furrow: 0.05, steps: 7, cols: 8, pale, seed: seed + f * 40 }, more.only);
  };
  const beam = (pts: Vector3[], r: (f: number) => number | [number, number], o: { front?: Vector3; steps?: number; pale?: [number, number]; pearls?: number } = {}) => {
    const c = curve(pts);
    bough(k, { line: pts, r, front: o.front, furrow: 0.07, furrows: 5, steps: o.steps ?? 22, cols: 11, pale: o.pale ?? [0.05, 0.85], seed });
    burr(k, c(0.02), c(0.06).sub(c(0)), 0.021 * T);
    // pearls, thick at the root and thinner up the beam
    for (let i = 0; i < (o.pearls ?? 34); i++) {
      const v = 0.04 + 0.5 * Math.pow(hash(i * 3.3 + seed), 1.3), p = c(v), t = c(v + 0.03).sub(c(v)).normalize(), a = hash(i * 9.1 + seed) * Math.PI * 2, x = new Vector3().crossVectors(t, V(0, 0, 1)).normalize(), y = new Vector3().crossVectors(t, x), w = r(v), R = typeof w === 'number' ? w : w[0], q = (0.0032 + 0.0022 * hash(i * 5.7)) * T;
      if (typeof w === 'number') pearl(k, p.addScaledVector(x, Math.cos(a) * R * 0.98).addScaledVector(y, Math.sin(a) * R * 0.98), q, 0.3 + 0.25 * hash(i));
    }
    return c;
  };
  if (kind === 'spikes') beam([off(0, 0, 0), off(0.012, 0.05, -0.012), off(0.03, 0.12, -0.02), off(0.034, 0.2, -0.004)], (f) => 0.014 * T * (1 - 0.86 * Math.pow(f, 1.4)), { steps: 12, pearls: 20 });
  if (kind === 'roe') {
    const c = beam([off(0, 0, 0), off(0.012, 0.06, -0.006), off(0.032, 0.135, -0.012), off(0.03, 0.2, -0.016), off(0.018, 0.255, -0.012)], (f) => 0.0185 * T * (1 - 0.4 * f) * (1 - 0.75 * smoothstep(0.7, 1, f)), { steps: 16, pearls: 64 });
    tine(c, 0.46, V(0.1, 0.62, 1), 0.105, 0.0115, V(0, 0.45, 0));
    tine(c, 0.68, V(0.12, 0.7, -1), 0.082, 0.0105, V(0, 0.4, 0));
  }
  if (kind === 'stag') {
    const c = beam([off(0, 0, 0), off(0.035, 0.05, -0.03), off(0.1, 0.13, -0.07), off(0.165, 0.235, -0.085), off(0.195, 0.345, -0.06), off(0.185, 0.45, -0.015)], (f) => 0.0215 * T * (1 - 0.5 * f), { steps: 26 });
    tine(c, 0.035, V(0.28, 0.12, 1), 0.165, 0.0145, V(0.05, 0.62, -0.05));
    if (size > 0.55) tine(c, 0.13, V(0.52, 0.2, 1), 0.13, 0.0125, V(0, 0.6, 0));
    tine(c, 0.43, V(0.35, 0.18, 1), 0.15, 0.0135, V(-0.05, 0.55, 0));
    // the crown, a cup of points at the top
    tine(c, 0.8, V(0.95, 0.75, 0.1), 0.115, 0.0118, V(-0.25, 0.4, 0));
    if (size > 0.7) tine(c, 0.88, V(-0.25, 0.8, 0.85), 0.115, 0.0108, V(0, 0.3, 0));
    tine(c, 0.985, V(-0.3, 1, -0.55), 0.125, 0.0112, V(0, 0.2, 0.1));
    if (size > 0.85) tine(c, 0.98, V(0.45, 1, 0.3), 0.14, 0.0112, V(-0.2, 0.2, 0));
  }
  if (kind === 'palms') {
    // the beam of a stag below, and above it a blade that stands fore and aft with fingers down its back edge
    const c = beam([off(0, 0, 0), off(0.035, 0.055, -0.03), off(0.105, 0.135, -0.075), off(0.165, 0.225, -0.1)], (f) => 0.0185 * T * (1 - 0.18 * f), { steps: 14, pale: [0.05, 0.4] });
    tine(c, 0.05, V(0.25, 0.12, 1), 0.145, 0.013, V(0, 0.6, 0));
    tine(c, 0.72, V(0.25, 0.25, 1), 0.12, 0.012, V(0, 0.5, 0));
    const b = [off(0.15, 0.205, -0.094), off(0.19, 0.275, -0.1), off(0.215, 0.35, -0.1), off(0.225, 0.425, -0.085), off(0.215, 0.485, -0.055)], q = curve(b), wide = (f: number) => S * lerp(0.018, 0.092, smoothstep(0, 0.45, f)) * (1 - 0.35 * smoothstep(0.75, 1, f)) * (1 + 0.09 * Math.sin(f * 24)), front = V(0.42, 0, 1).normalize();
    bough(k, { line: b, r: (f) => [0.0085 * T * (1 - 0.35 * f), wide(f)], front, furrow: 0.03, steps: 20, cols: 14, pale: [0.35, 0.95], seed });
    for (let i = 0; i < 6; i++) { const f = 0.26 + 0.148 * i, a = q(f), t = q(Math.min(1, f + 0.05)).sub(q(f - 0.05)).normalize(), back = front.clone().addScaledVector(t, -front.dot(t)).normalize(); tine(() => a.clone().addScaledVector(back, -wide(f) * 0.72), 0, back.clone().multiplyScalar(-1).addScaledVector(t, 0.35 + 0.28 * i), 0.052 + 0.022 * Math.sin(i * 2.4 + 1) + (i === 0 ? 0.03 : 0), 0.0105, V(0, 0.35, 0), [0.7, 1], { flat: 0.6, front: t }); }
    tine(q, 0.96, V(-0.05, 0.8, 0.6), 0.07, 0.012, V(0, 0.1, 0), [0.75, 1], { flat: 0.6, front: V(0, 0, 1) });
  }
  if (kind === 'shovels') {
    // straight out to the sides, and then a great open hand
    const b = [off(-0.004, 0, 0), off(0.05, 0.004, 0.004), off(0.11, 0.022, -0.004), off(0.185, 0.07, -0.03), off(0.255, 0.145, -0.065), off(0.3, 0.235, -0.105), off(0.315, 0.31, -0.14)], q = curve(b), front = V(-0.12, 0.28, 1).normalize();
    const wide = (f: number) => S * lerp(0.019, 0.108, smoothstep(0.16, 0.62, f)) * (1 - 0.5 * smoothstep(0.76, 1, f)) * (1 + 0.05 * Math.sin(f * 30));
    bough(k, { line: b, r: (f) => [T * lerp(0.0195, 0.0085, smoothstep(0.1, 0.5, f)), wide(f)], front, furrow: 0.035, steps: 26, cols: 16, pale: [0.08, 0.85], seed });
    burr(k, q(0.05), q(0.1).sub(q(0)), 0.0185 * T);
    const edgeAt = (f: number, way: number) => { const t = q(Math.min(1, f + 0.04)).sub(q(Math.max(0, f - 0.04))).normalize(), n = front.clone().addScaledVector(t, -front.dot(t)).normalize(); return { a: q(f).addScaledVector(n, way * wide(f) * 0.78), t, n }; };
    for (let i = 0; i < 6; i++) { const f = 0.42 + 0.108 * i, { a, t, n } = edgeAt(f, 1); tine(() => a, 0, n.clone().addScaledVector(t, 0.25 + 0.2 * i), 0.1 - 0.008 * Math.abs(i - 2) + 0.012 * Math.sin(i * 2.1), 0.0135, V(0.02, 0.42, 0), [0.6, 1], { flat: 0.65, front: t }); }
    for (let i = 0; i < 3; i++) { const f = 0.8 + 0.09 * i, { a, t, n } = edgeAt(f, -1); tine(() => a, 0, n.clone().multiplyScalar(-0.75).addScaledVector(t, 0.6 + 0.35 * i), 0.07, 0.0125, V(0, 0.3, 0), [0.65, 1], { flat: 0.65, front: t }); }
    // the small hand before the brow
    const m = q(0.2), fw = V(0.32, 0.12, 1).normalize(), h = [m, m.clone().addScaledVector(fw, 0.05 * S), m.clone().addScaledVector(fw, 0.1 * S).add(V(0, 0.02 * S, 0)), m.clone().addScaledVector(fw, 0.14 * S).add(V(0, 0.045 * S, 0))], g = curve(h);
    bough(k, { line: h, r: (f) => [0.0105 * T * (1 - 0.3 * f), S * lerp(0.013, 0.031, smoothstep(0.1, 0.75, f))], front: V(1, 0, -0.3), furrow: 0.04, steps: 9, cols: 10, pale: [0.35, 0.85], seed });
    for (const [x, y, z, n] of [[-0.35, 0.35, 1, 0.085], [0.25, 0.35, 1, 0.1], [0.85, 0.3, 0.6, 0.085]]) tine(g, 0.9, V(x, y, z), n, 0.0115, V(0, 0.4, 0), [0.7, 1]);
  }
  if (kind === 'reindeer') {
    const c = beam([off(0, 0, 0), off(0.025, 0.045, -0.045), off(0.08, 0.12, -0.12), off(0.14, 0.225, -0.165), off(0.18, 0.345, -0.15), off(0.185, 0.45, -0.085), off(0.16, 0.52, 0.0)], (f) => 0.0165 * T * (1 - 0.4 * f), { steps: 30, pearls: 14 });
    // the shovel over the face, on the one side only; a plain point on the other
    const m = c(0.02), h = [m, m.clone().add(V(-0.004 * S, 0.028 * S, 0.055 * S)), m.clone().add(V(-0.012 * S, 0.04 * S, 0.115 * S)), m.clone().add(V(-0.014 * S, 0.05 * S, 0.165 * S))], g = curve(h);
    bough(k, { line: h, r: (f) => [0.0078 * T, S * lerp(0.0125, 0.046, smoothstep(0.25, 0.92, f))], front: V(0, 1, 0), furrow: 0.04, steps: 12, cols: 12, pale: [0.3, 0.85], seed }, 1);
    for (const [y, z, d, n] of [[0.036, 0, 1.0, 0.06], [0.014, 0.01, 0.3, 0.07], [-0.012, 0.01, -0.15, 0.065], [-0.034, 0, -0.7, 0.05]]) tine(() => g(0.96).add(V(0, y * S, z * S - 0.006 * S)), 0, V(0, d, 1), n, 0.0098, V(0, 0.2, 0), [0.75, 1], { only: 1, flat: 0.7, front: V(0, 1, 0) });
    tine(c, 0.02, V(0.05, 0.4, 1), 0.115, 0.0115, V(0, 0.4, 0), [0.4, 1], { only: -1 });
    // the second, a hand reached out ahead
    const n0 = c(0.13), hw = V(0.42, 0.28, 1).normalize(), b2 = [n0, n0.clone().addScaledVector(hw, 0.075 * S), n0.clone().addScaledVector(hw, 0.15 * S).add(V(0, 0.018 * S, 0)), n0.clone().addScaledVector(hw, 0.2 * S).add(V(0, 0.045 * S, 0))], g2 = curve(b2);
    bough(k, { line: b2, r: (f) => [0.0075 * T, S * lerp(0.0125, 0.028, smoothstep(0.4, 0.95, f))], front: V(0, 1, -0.2), furrow: 0.04, steps: 12, cols: 10, pale: [0.35, 0.85], seed });
    for (const [x, y, z, n] of [[0.2, 1.1, 0.6, 0.075], [0.2, 0.45, 1, 0.085], [0.25, -0.2, 1, 0.06]]) tine(g2, 0.92, V(x, y, z), n, 0.0098, V(0, 0.25, 0), [0.75, 1]);
    tine(c, 0.47, V(0.1, 0.35, -1), 0.075, 0.0105, V(0, 0.4, 0));
    // the top: points along the back of the bow, the last ones broad
    for (let i = 0; i < 4; i++) tine(c, 0.66 + 0.1 * i, V(0.05, 0.9 + 0.1 * i, -0.75 + 0.3 * i), 0.095 + 0.02 * Math.sin(i * 1.9 + 1), 0.0105, V(0, 0.1, 0.25), [0.6, 1], { flat: 0.75, front: V(0, 0, 1) });
    tine(c, 0.98, V(-0.15, 0.25, 1), 0.085, 0.0105, V(0, 0.35, 0), [0.75, 1]);
  }
  void up;
}

// ---- the coat --------------------------------------------------------------------------------------------------------------------------------------
interface Seat { knee: number; hock: number; axis: number; rump: number; tail: [number, number]; withers: number; top: number; throat: Vector3; neck: Vector3; root: Vector3; long: number; face(y: number, z: number): [number, number] }
const seats = new WeakMap<Traits, Seat>();
/** What the paint asks of a body it does not see. */
function seat(t: Traits): Seat {
  let s = seats.get(t);
  if (!s) {
    const l = lookOf(t), S = graceful(JOINTS, l), at = (n: string) => S.at[S.index[n]], neck = at('Head').clone().sub(at('Neck1')), way = neck.clone().normalize();
    seats.set(t, (s = { knee: at('LeftHand').y, hock: at('LeftFoot').y, axis: at('Body').y, rump: at('Hips').z, tail: [at('Tail1').y, at('Tail1').z], withers: at('Chest').z + 0.04, top: at('Chest').y + 0.12, neck: way, throat: new Vector3(0, -way.z, way.y), root: at('Neck1'), long: neck.length(), face: headBack(S, l) }));
  }
  return s;
}
/** Spots in rows along the body, as on a fawn: how much of one a place is. */
function dapples(p: Spot, s: Seat, size: number, seed: number): number {
  const u = p.z / size + 0.4 * (noise(p.x, p.y, p.z, 0.14, seed) - 0.5), arc = (Math.atan2(p.y - s.axis + 0.02, Math.abs(p.x) * 1.5) * 0.14) / size, i0 = Math.floor(u), j0 = Math.floor(arc);
  let m = 9;
  for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const h = hash(i * 17.3 + j * 5.9 + seed + p.side * 3), g = hash(i * 7.1 + j * 23.3 + seed + p.side); if (h < 0.1) continue; m = Math.min(m, Math.hypot(u - i - 0.5 - (h - 0.5) * 0.45, (arc - j - 0.5 - (g - 0.5) * 0.3) * 1.1) / (0.75 + 0.5 * g)); }
  return 1 - edge(m + 0.12 * (noise(p.x, p.y, p.z, 0.012, seed) - 0.5), 0.27, 0.05);
}
/** Antler or horn: dark in the root and its furrows, ivory at the tips, or all of it in velvet. */
function paintBone(p: Spot, c: Record<string, RGB>, t: Traits): boolean {
  const v = paled(p.on);
  if (v === null) return false;
  const n = noise(p.x, p.y, p.z, 0.012, 3) - 0.5;
  if (t.options.velvet === 'velvet') p.set(c.velvet).tone(0.92 + 0.22 * v + 0.2 * n);
  else p.set(c.antler).tone(0.82 + 0.5 * v).mix(c.tine, edge(v + 0.35 * n, 0.72, 0.25));
  return true;
}

/** The long hair of the neck: a stag's mane, a reindeer's white beard. And a moose's bell. */
function ruff(k: Kit, l: Look): void {
  const much = k.b('ruff'), s = seat(k.traits), tundra = k.traits.pattern === 'tundra', P = headOf(k.skel, l);
  if (much > 0.08) k.shag((q) => {
    if (q.part !== 'neck' && !(q.part === 'trunk' && q.z > s.root.z + 0.02)) return 0;
    const f = ((q.y - s.root.y) * s.neck.y + (q.z - s.root.z) * s.neck.z) / s.long, th = q.n.y * s.throat.y + q.n.z * s.throat.z;
    return f < 0.86 && f > (th > 0.2 ? -0.4 : -0.12) && th > (tundra ? -0.2 : -0.75) + 0.8 * Math.max(0, f - 0.5) ? 0.95 : 0;
  }, { len: (tundra ? 0.075 : 0.058) * (0.5 + 0.5 * much), wide: 0.0135, gap: 0.0225, rise: 0.24, droop: 0.12, vary: 0.7, on: 'lock', way: (_p, n) => { const th = Math.max(0, n.y * s.throat.y + n.z * s.throat.z); return [n.x * 0.3, -1, -0.45 + 0.3 * th]; } });
  if (k.opt('bell') === 'yes') for (let i = 0; i < 12; i++) {
    // (its light is that of the cheek beside it: under the chin it would be night)
    const v = i / 11, x = ((i % 3) - 1) * 0.008, a = new Vector3(...P(x, -0.055 - 0.008 * hash(i), 0.03 + 0.055 * v));
    k.coat('mane', (sink) => strand(k, sink, a, V(x * 4, -1, -0.12), (0.1 + 0.07 * Math.sin(Math.PI * (0.2 + 0.7 * v))) * l.head * 0.95, 0.0165 * l.head, k.on('Bell')), new Vector3(...P(x >= 0 ? 0.035 : -0.035, -0.03, 0.06)));
  }
}

// ---- what only a deer does ---------------------------------------------------------------------------------------------------------------------------
const grand = (a: ClipContext) => ['stag', 'palms', 'shovels', 'reindeer'].includes(a.options.antlers);
const CLIPS: Record<string, AnimalClip | null> = {
  Call: clip('Roar', 'voice', 3.4, false, (p, t, _u, a) => { carried(p, a); if (grand(a)) roar(p, t, a); else bark(p, t, a, [0.5, 1.15, 2.1]); }, { marks: { call: 0.7 } }),
  Rut: { ...CERVID.Clash!, label: 'Lock antlers and push', kind: 'tricks' },
  Clash: null,
  RubAntlers: clip('Rub its antlers on a tree', 'tricks', 4, true, (p, t, u, a) => {
    carried(p, a);
    // the brow against the bark, up and down with the whole neck, and round it with a twist
    const s = wave(u * 4), c = wave(u * 4 + 0.2), side = wave(u), g = armed(a) > 0.2 ? 1 : 0.7;
    present(p, a, 0.72 * g, 0.75);
    p.neck({ up: 11 * s, left: 15 + 5 * side }).head({ up: -3 + 7 * c, tilt: 17 * wave(u * 2 + 0.1), left: 6 * c });
    p.z += 0.03 * s;
    p.x += 0.025 * side;
    p.y += 0.012 * s;
    p.spine({ left: 5 + 3 * side, arch: 4 * s });
    p.leg('FL', { ahead: 0.16, out: 0.05 }).leg('FR', { ahead: -0.05, out: 0.04 }).leg('HL', { ahead: -0.13, tip: 8 }).leg('HR', { ahead: 0.02 });
    p.ears({ back: 30, out: 8 });
    listen(p, t, 'R', 36, 2.2, 3.1);
    flick(p, t, 1.1); flick(p, t, 3.0);
    p.blink(0.55 + 0.35 * s);
  }),
  FlagTail: clip('Flee with the flag up', 'tricks', 'flee', true, (p, _t, u, a) => {
    carried(p, a, 1);
    // bound after bound with a sail in each, the white tail swung from side to side for the rest to follow
    p.neck({ up: 9 }).head({ up: 2 + 4 * armed(a), left: 7 });
    go(p, a, 'flee', u, { drop: 26 });
    p.level(0.72);
    p.tail({ up: 104 - M(a).tail, left: 30 * wave(u * 2 + 0.1), dip: 6, at: u });
    p.ears({ back: 18 + 14 * wave(u + 0.3) }).ears({ turn: 40, back: 10 }, 'L');
    p.look(12);
    p.jaw(5);
  }, { strides: 1 }),
  Prance: clip('Prance', 'tricks', 'prance', true, (p, _t, u, a) => {
    carried(p, a, 0.5);
    p.neck({ up: 14 }).head({ up: -13 });
    go(p, a, 'prance', u);
    p.level(0.85);
    p.neck({ left: 3 * wave(u) }).head({ tilt: 4 * wave(u + 0.1) });
    p.tail({ up: 56, wave: 6, at: u * 2 });
    p.ears({ back: -6 + 9 * wave(u * 2) });
  }),
  PullSleigh: clip('Pull a sleigh', 'tricks', 'haul', true, (p, _t, u, a) => {
    carried(p, a, 0.2);
    // all of it leans into the harness, and each step is won
    p.up -= 5;
    p.z += 0.07;
    p.y -= 0.03;
    p.neck({ up: -15 - 0.3 * M(a).neck }).head({ up: -8 });
    go(p, a, 'haul', u);
    p.spine({ arch: 5 + 3 * wave(u * 2 + 0.1) });
    p.level(0.6);
    p.jaw(3 + 3 * wave(u));
    p.ears({ back: 18 + 5 * wave(u * 2) });
    p.tail({ up: 4, wave: 5, at: u });
    p.blink(0.15);
  }),
  SkyRun: clip('Gallop through the air', 'air', 1.5, true, (p, _t, u, a) => {
    carried(p, a, 1);
    // nothing under its hooves but the night: the legs reach and gather in their own time, and all of it rises and sinks
    p.y += 0.85 + 0.09 * wave(u + 0.2);
    p.up += 7 + 6 * wave(u + 0.05);
    p.roll += 3 * wave(u);
    p.spine({ arch: 9 * wave(u + 0.55) });
    const legs: [string, number][] = [['HL', 0], ['HR', 0.13], ['FR', 0.42], ['FL', 0.58]];
    for (const [id, at] of legs) { const q = u - at, s = wave(q), up = Math.max(0, wave(q + 0.27)), fore = id[0] === 'F'; fly(p, a, id, 1, { ahead: (fore ? 0.42 : 0.4) * s + (fore ? 0.12 : -0.05), up: 0.1 + 0.27 * up, flex: (fore ? 92 : 26) * up, curl: 34 + 34 * up }); }
    p.neck({ up: 7 + 3 * wave(u + 0.3) }).head({ up: 6 });
    p.level(0.7);
    p.tail({ up: 62, wave: 9, at: u, turns: 0.5 });
    p.ears({ back: 24 + 8 * wave(u + 0.4) });
    p.jaw(4);
  }, { speed: 5.5 }),
  Bow: clip('Bow for a cracker', 'tricks', 2.6, false, (p, t, _u, a) => {
    carried(p, a);
    // twice, the second time lower, and it looks up to see whether that was enough
    const b = Math.max(0.72 * hold(t, 0.25, 0.6, 0.68, 0.98), hold(t, 1.05, 1.45, 1.6, 2.0)), up = hold(t, 1.9, 2.15, 2.35, 2.6);
    p.neck({ up: (-58 - 0.6 * M(a).neck) * b + 6 * up }).head({ up: -22 * b + 8 * up, tilt: 13 * up });
    p.up -= 7 * b;
    p.y -= 0.04 * b;
    p.leg('FL', { ahead: 0.08 * b });
    p.ears({ back: 24 * b - 10 * up });
    p.blink(0.85 * b);
    p.jaw(5 * hold(t, 2.05, 2.15, 2.3, 2.45));
    p.tail({ up: 40 * hold(t, 1.8, 2, 2.3, 2.6), left: 24 * wave(t * 4) * hold(t, 1.8, 2, 2.3, 2.6) });
  }),
};

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
const metal = { kind: 'metal', color: '#c9a24e' } as const, BOTH = ['deer', 'antelope'];
/** The places of the head its straps go by. */
const heads = (k: Kit) => { const l = lookAt(k), P = headOf(k.skel, l), w = headWays(l); return { l, P: (x: number, b: number, a: number) => V(...P(x, b, a)), ...w, hs: l.head, H: k.on('Head') }; };
/** A long red scarf's round of the neck: where, and which way the neck goes there. */
const neckAt = (k: Kit, f: number): { c: Vector3; way: Vector3; r: number } => { const n = ['Neck1', 'Neck2', 'Neck3', 'Neck4'].map((b) => V(...k.j(b))), c = curve(n), p = c(f), way = c(Math.min(1, f + 0.05)).sub(c(Math.max(0, f - 0.05))).normalize(); return { c: p, way, r: k.flesh.hit(p, [1, 0, 0], 0.5, true)?.x ?? 0.05 }; };
const GEAR: WearDef[] = [
  {
    id: 'deer-harness', label: 'Sleigh harness', slot: 'body', about: 'Red leather with a padded breast collar, brass rings for the traces, and a bell for every step.', for: BOTH,
    channels: { strap: { kind: 'leather', color: '#a3262a' }, pad: { kind: 'felt', color: '#f1e6cf' }, trim: { kind: 'leather', color: '#3c2320' }, metal, slit: { kind: 'leather', color: '#2a1a14' } },
    build(k) {
      const g = k.need('girth'), W = g.r / 0.1, sh = k.j('LeftUpperArm'), m = backMap(k, k.j('Hips')[2] - 0.11, sh[2] + 0.02, 12), n = neckAt(k, 0), T = 0.0075 * W, trunk = (p: Vector3) => k.trunkAt(p);
      // the breast collar: a padded ring round the root of the neck, edged on both sides
      const c = n.c.clone().addScaledVector(n.way, -0.03).add(V(0, -0.012, 0)), way = n.way.clone().add(V(0, 0.15, 0)).normalize(), wide = 0.05 * W;
      const pad = k.strap('pad', c, way, { wide: wide * 1.25, thick: T * 1.3, round: true, cols: 34, skin: loose(k) }), top = k.strap('strap', c, way, { wide: wide * 0.8, thick: T, off: T * 1.45, cols: 34, skin: loose(k) });
      for (const e of [-1, 1]) sweep(k.sink('trim'), pad.map((q) => q.p.clone().addScaledVector(way, e * wide * 0.4).addScaledVector(q.n, T * 0.55)), 0.0028 * W, (p) => loose(k)(p), { closed: true, cols: 6 });
      const N = top.length, bells = 9;
      for (let i = 0; i < bells; i++) { const q = top[Math.round((N * (0.5 + 0.34 * ((i / (bells - 1)) * 2 - 1))) % N) % N]; bell(k, 'metal', 'slit', { p: q.p.clone(), n: q.n.clone().add(V(0, -0.35, 0)).normalize() }, 0.0145 * W * (1.15 - 0.3 * Math.abs((i / (bells - 1)) * 2 - 1)), loose(k)(q.p)); }
      // the girth with its saddle pad, a row of bells over the back
      const z = g.at.z - 0.005, belt = k.strap('strap', [0, g.at.y, z], [0, 0, 1], { wide: 0.032 * W, thick: T * 0.8, off: 0.002, cols: 40 });
      buckle(k, 'metal', belt[Math.round(belt.length * 0.32)], 0.034 * W, V(0, 1, 0), trunk(belt[Math.round(belt.length * 0.32)].p));
      panel(k, m, 'pad', (a, b) => [z + lerp(-0.034, 0.034, a) * W, lerp(-1, 1, b) * 0.115 * W, T * 1.7], 4, 14, T, { hem: 'trim', hemWide: 0.003 * W });
      for (let i = -3; i <= 3; i++) { const q = m.at(z, i * 0.031 * W); bell(k, 'metal', 'slit', { p: q.p.addScaledVector(q.n, T * 1.7), n: q.n }, 0.0125 * W, trunk(q.p)); }
      // the ridge strap to the tail, a hip strap over the rump, and on each side the trace that pulls, with its rings
      const back = (z0: number, z1: number, s: number, s1 = s, num = 7) => Array.from({ length: num }, (_, i) => { const q = m.at(lerp(z0, z1, i / (num - 1)), lerp(s, s1, i / (num - 1))); return q.p; }), rump = k.j('Hips')[2] - 0.055;
      tape(k, 'strap', back(sh[2] - 0.05, k.j('Hips')[2] - 0.1, 0), { wide: 0.02 * W, thick: T * 0.7, off: 0.003, skin: trunk, n: 30 });
      const down = 0.21 * W, hip = tape(k, 'strap', Array.from({ length: 11 }, (_, i) => m.at(rump, ((i / 10) * 2 - 1) * (down + 0.012)).p), { wide: 0.02 * W, thick: T * 0.7, off: 0.004, skin: loose(k), n: 34, trunk: false });
      stud(k, 'metal', hip[Math.round(hip.length / 2)], 0.016 * W, trunk(hip[Math.round(hip.length / 2)].p), 0.45);
      k.sides((s) => {
        const side = pad.reduce((a, q) => (q.p.x * s > a.p.x * s ? q : a)), from = m.at(sh[2] - 0.045, s * down * 0.98).p;
        const t = tape(k, 'strap', [side.p.clone().lerp(from, 0.35), from, ...back(sh[2] - 0.08, rump - 0.02, s * down, s * down, 8)], { wide: 0.024 * W, thick: T * 0.8, off: 0.006, skin: loose(k), n: 40, trunk: false });
        for (const i of [Math.round(t.length * 0.3), t.length - 1]) hoop(k, 'metal', t[i].p.clone().addScaledVector(t[i].n, 0.003), t[i].n, 0.0165 * W, 0.0032 * W, loose(k)(t[i].p));
        for (const f of [0.45, 0.6, 0.75]) stud(k, 'metal', t[Math.round(t.length * f)], 0.0058 * W, loose(k)(t[Math.round(t.length * f)].p));
      });
    },
  },
  {
    id: 'deer-wreath', label: 'Wreath of leaves', slot: 'head', about: 'Oak leaves, ivy and red berries, woven round the brow and up into the antlers.', for: BOTH,
    channels: { leaf: { kind: 'felt', color: '#5f7f3a' }, young: { kind: 'felt', color: '#9aa648' }, fall: { kind: 'felt', color: '#c4722c' }, berry: { kind: 'plastic', color: '#c22f2a' }, twig: { kind: 'leather', color: '#5a4028' } },
    build(k) {
      // it goes round what it has on its head: low behind, over the brow before, above the eyes
      const { P, up, along, hs, H, l } = heads(k), ring = (a: number): { p: Vector3; o: Vector3 } => { const x = Math.cos(a), z = Math.sin(a), c = P(0, 0.018, 0.034), o = V(x, 0, 0).addScaledVector(along, z * (z > 0 ? 0.72 : 0.85)).addScaledVector(up, 0.42 + (z > 0 ? 0.5 * z : 0)).normalize(); return { p: (k.flesh.hit(c, o, 0.2) ?? c.addScaledVector(o, 0.045 * hs)).addScaledVector(o, 0.004 * hs), o }; };
      const n = 40, at = Array.from({ length: n }, (_, i) => ring((i / n) * Math.PI * 2));
      for (const e of [0, Math.PI]) sweep(k.sink('twig'), at.map((q, i) => q.p.clone().addScaledVector(up, 0.004 * Math.sin(i * 1.1 + e)).addScaledVector(q.o, 0.004 * Math.cos(i * 1.1 + e))), 0.0042 * hs, H, { closed: true, cols: 6 });
      for (let i = 0; i < 40; i++) { const q = ring(i * 2.39996), t = along.clone().multiplyScalar(-Math.cos(i * 2.39996)).add(V(Math.sin(i * 2.39996), 0, 0)), h = hash(i * 3.7), d = q.o.clone().multiplyScalar(0.7 + 0.4 * h).addScaledVector(up, 0.25 - 0.55 * hash(i * 5.1)).addScaledVector(t, i % 2 ? 0.9 : -0.9); leaf(k, i % 7 === 3 ? 'fall' : i % 3 ? 'leaf' : 'young', q.p.clone().addScaledVector(q.o, 0.003), d, (0.044 + 0.02 * h) * hs, 0.0155 * hs, H, q.o); }
      for (let i = 0; i < 7; i++) { const q = ring(i * 0.9 + 0.4); for (let j = 0; j < 3; j++) k.bead('berry', q.p.clone().addScaledVector(q.o, 0.0115 * hs).add(V(0.008 * Math.cos(j * 2.1 + i), 0.008 * Math.sin(j * 2.1 + i), 0.005 * j - 0.005).multiplyScalar(hs)), 0.0068 * hs, H, { rows: 5, cols: 8 }); }
      // and a vine round each beam
      for (const s of [1, -1] as const) {
        const b = boughs.get(k)?.find((q) => q.side === s);
        if (!b) continue;
        const far = l.head * 0.36, f1 = Math.min(0.62, far / Math.max(0.1, b.line(0).distanceTo(b.line(1)))), pt = (v: number): { p: Vector3; o: Vector3 } => { const f = v * f1, c = b.line(f), t = b.line(f + 0.02).sub(b.line(Math.max(0, f - 0.02))).normalize(), x = V(0, 0, 1).cross(t).normalize(), y = new Vector3().crossVectors(t, x), a = v * 15, o = x.multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); return { p: c.addScaledVector(o, Math.min(b.r(f), 0.026 * hs) + 0.003 * hs), o }; };
        sweep(k.sink('twig'), Array.from({ length: 34 }, (_, i) => pt(i / 33).p), 0.0034 * hs, H, { cols: 5, caps: true });
        for (let i = 0; i < 12; i++) { const q = pt(0.06 + (0.94 * i) / 11), h = hash(i * 9.3 + s); leaf(k, i % 5 === 2 ? 'fall' : i % 2 ? 'leaf' : 'young', q.p, q.o.clone().add(V(0.5 * (h - 0.5), 0.5 - 0.9 * hash(i * 4.1), 0.5 * (hash(i) - 0.5))), (0.038 + 0.018 * h) * hs, 0.0135 * hs, H); }
      }
    },
  },
  {
    id: 'deer-lanterns', label: 'Lanterns and ribbons', slot: 'head', about: 'Small brass lanterns on the tines, and ribbons between them, to light the last mile home.', for: BOTH,
    channels: { metal: { kind: 'metal', color: '#a8833e' }, light: { kind: 'glow', color: '#ffc45a' }, cord: { kind: 'leather', color: '#4a2f22' }, ribbon: { kind: 'cloth', color: '#c23a35' }, strap: { kind: 'leather', color: '#7a4a2c' } },
    build(k) {
      const { P, hs, H, along } = heads(k), all = boughs.get(k) ?? [], lamp = (p: Vector3, r0: number, way: Vector3, drop: number, size: number) => { hoop(k, 'cord', p, way, r0 * 1.06 + 0.001, 0.0034 * hs, H); const a = p.clone().add(V(0, -r0, 0)), b = a.clone().add(V(0, -drop, 0)); k.cord('cord', [a, a.clone().lerp(b, 0.5), b], 0.0026 * hs, H, { cols: 5 }); lantern(k, b, size, H, { metal: 'metal', light: 'light' }); };
      let hung = 0;
      for (const s of [1, -1] as const) {
        const mine = all.filter((b) => b.side === s), done: Vector3[] = [], R = 0.029 * hs;
        // from the ends of what reaches out furthest, not two in one place and none against the head
        const spots = mine.flatMap((b, i) => (i ? [0.55] : [0.42, 0.72]).map((f) => ({ p: b.line(f), r: b.r(f), way: b.line(f + 0.03).sub(b.line(f - 0.03)) }))).filter((q) => q.r < 0.03 * hs && Math.abs(q.p.x) > 0.045 * hs).sort((a, b) => Math.abs(b.p.x) - Math.abs(a.p.x));
        for (const q of spots) { if (done.length >= 3) break; if (done.some((d) => Math.hypot(d.x - q.p.x, d.z - q.p.z) < 0.075 * hs && Math.abs(d.y - q.p.y) < 0.19 * hs)) continue; lamp(q.p, q.r, q.way, (0.02 + 0.016 * done.length) * hs, R * (1 - 0.12 * done.length)); done.push(q.p); hung++; }
        // a ribbon tied to the beam, its two ends loose
        const b = mine[0];
        if (b) for (const f of [0.2, 0.58]) { const c = b.line(f), w = b.line(f + 0.03).sub(b.line(Math.max(0, f - 0.03))), r0 = Math.min(b.r(f), 0.03 * hs), a = c.clone().add(V(s * r0, 0, r0 * 0.6)); hoop(k, 'ribbon', c, w, r0 + 0.002, [0.003 * hs, 0.0085 * hs], H); k.bead('ribbon', a, 0.0105 * hs, H, { rows: 5, cols: 8 }); for (const e of [-1, 1]) { k.lock(a, V(s * 0.6, 0.35, e), { len: 0.042 * hs, wide: 0.0155 * hs, thick: 0.4, belly: 0.65, skin: H, sink: 'ribbon' }); k.lock(a, V(s * 0.35, -1, e * 0.4), { len: (0.105 + 0.026 * e) * hs, wide: 0.0105 * hs, thick: 0.2, belly: 0.7, curl: 0.16 * e, skin: H, sink: 'ribbon' }); } }
      }
      // on a head with nothing on it: a strap behind the ears, a lantern at each cheek
      if (!hung) { const st = k.strap('strap', P(0, 0, 0.036), along, { wide: 0.016 * hs, thick: 0.004 * hs, off: 0.002, skin: () => H }); k.sides((s) => { const q = st.reduce((a, b) => (b.p.x * s > a.p.x * s ? b : a)); lamp(q.p.clone().add(V(s * 0.008 * hs, 0, 0)), 0.004, V(1, 0, 0), 0.018 * hs, 0.0225 * hs); }); }
    },
  },
  {
    id: 'deer-blanket', label: 'Northern blanket', slot: 'back', about: 'Thick wool with stars and zigzags woven in, a fringe at both ends, and a braided girth.', for: BOTH,
    channels: { wool: { kind: 'knit', color: '#2f4a6b' }, band: { kind: 'knit', color: '#b8332f' }, snow: { kind: 'felt', color: '#f3ead8' }, gold: { kind: 'felt', color: '#dca93f' }, girth: { kind: 'braid', color: '#8a5a36' }, metal },
    build(k) {
      const g = k.need('girth'), W = k.need('saddle').r / 0.1, z0 = k.need('saddle').at.z, H = 0.175 * W, L = 0.2, z1 = z0 - 0.105 - 0.03, m = backMap(k, z1 - 0.02, z1 + L + 0.05, 10), T = 0.0085 * W, skin = drape(k), lay = (u: number, s: number, up: number): [number, number, number] => [z1 + u * L, s * H, up];
      panel(k, m, 'wool', (a, b) => lay(a, lerp(-1, 1, b), T + 0.0025 * Math.sin(b * 60)), 16, 34, T, { hang: true, hem: 'gold', hemWide: 0.0042 * W, skin });
      for (const s of [1, -1]) {
        // across it, from the spine down: a red band between two white lines, a row of stars, and a zigzag over the hem
        panel(k, m, 'band', (a, b) => lay(a, s * lerp(0.7, 0.9, b), T * 1.45), 14, 4, T * 0.7, { hang: true, skin });
        for (const at of [0.66, 0.94]) panel(k, m, 'snow', (a, b) => lay(a, s * lerp(at - 0.013, at + 0.013, b), T * 1.6), 14, 1, T * 0.7, { hang: true, skin });
        const zig = Array.from({ length: 17 }, (_, i) => { const [z, d] = lay(0.03 + (0.94 * i) / 16, s * (i % 2 ? 0.75 : 0.85), 0), q = m.at(z, d, true); return q.p.addScaledVector(q.n, T * 1.5); });
        for (let i = 0; i < 16; i++) tape(k, 'snow', [zig[i], zig[i].clone().lerp(zig[i + 1], 0.5), zig[i + 1]], { wide: 0.0062 * W, thick: 0.002, off: 0, free: true, skin, n: 2, trunk: false });
        // a star of eight points: four long lozenges crossed
        for (const [u, at, big] of [[0.18, 0.46, 1], [0.5, 0.46, 1.25], [0.82, 0.46, 1], [0.34, 0.2, 0.8], [0.66, 0.2, 0.8]] as const) for (let q = 0; q < 4; q++) { const an = (q / 4) * Math.PI, c = Math.cos(an), n = Math.sin(an), R = 0.021 * W * big * (q % 2 ? 0.8 : 1), r = 0.0062 * W * big; panel(k, m, q % 2 ? 'gold' : 'snow', (a, b) => { const x = (a + b - 1) * R, y = (a - b) * r; return [z1 + u * L + x * c - y * n, s * (at * H) + x * n + y * c, T * (1.35 + 0.12 * q) + 0.0008]; }, 3, 3, T * 0.6, { hang: true, skin }); }
      }
      // fringes before and behind
      for (const [u, d] of [[0, -1], [1, 1]] as const) for (let i = 0; i <= 38; i++) { const s = (i / 38) * 2 - 1, [z, y] = lay(u, s, 0), q = m.at(z, y, true); strand(k, k.sink(i % 4 === 1 ? 'gold' : 'snow'), q.p.clone().addScaledVector(q.n, T * 0.7), V(0, 0, d).addScaledVector(q.n, 0.16).add(V(0, -0.55, 0)), 0.027 * W, 0.0042 * W, skin(q.p)); }
      const belt = k.strap('girth', [0, g.at.y, z1 + L * 0.72], [0, 0, 1], { wide: 0.03 * W, thick: T * 0.7, off: 0.003, arc: [96, 264] });
      k.sides((s) => { const q = belt[s > 0 ? 1 : belt.length - 2]; hoop(k, 'metal', q.p.clone().addScaledVector(q.n, 0.002), q.n, 0.017 * W, 0.0032 * W, k.trunkAt(q.p)); });
    },
  },
  {
    id: 'deer-moss', label: 'Cloak of the forest', slot: 'back', about: 'Moss as thick as a hand, ferns, toadstools and white flowers: it slept too long in one place.', for: BOTH,
    channels: { moss: { kind: 'felt', color: '#5d7a35' }, bright: { kind: 'felt', color: '#8fa445' }, deep: { kind: 'felt', color: '#3d5a34' }, fern: { kind: 'felt', color: '#6d9a3f' }, cap: { kind: 'plastic', color: '#c5452f' }, stem: { kind: 'felt', color: '#efe4c8' }, petal: { kind: 'felt', color: '#f6f3ea' }, heart: { kind: 'plastic', color: '#e6b437' } },
    build(k) {
      const W = k.need('saddle').r / 0.1, sh = k.j('LeftUpperArm')[2], z1 = k.j('Hips')[2] - 0.085, z2 = sh - 0.02, m = backMap(k, z1 - 0.01, z2 + 0.03, 12), skin = drape(k), D = 0.19 * W, T = 0.01 * W;
      const edgeAt = (u: number, s: number) => D * (0.86 + 0.16 * Math.sin(u * 17 + s * 2) + 0.1 * Math.sin(u * 41 + s) + 0.1 * Math.sin(Math.PI * u)), at = (u: number, v: number): On => { const s = v < 0 ? -1 : 1, q = m.at(lerp(z1, z2, u), v * edgeAt(u, s), true); return { p: q.p.addScaledVector(q.n, T * (0.75 + 0.35 * Math.sin(u * 23 + v * 9) * Math.sin(v * 13 - u * 5))), n: q.n }; };
      panel(k, m, 'deep', (a, b) => { const v = lerp(-1, 1, b), s = v < 0 ? -1 : 1; return [lerp(z1, z2, a), v * edgeAt(a, s), T * (0.75 + 0.35 * Math.sin(a * 23 + v * 9) * Math.sin(v * 13 - a * 5))]; }, 22, 34, T, { hang: true, skin });
      // the moss itself: tufts that lie over one another down the sides, longer at the hem
      for (let i = 0; i < 330; i++) { const u = 0.02 + 0.96 * hash(i * 1.7), v = (hash(i * 2.9) * 2 - 1) * (i < 90 ? 1 : 0.97), low = i < 90 ? 0.94 + 0.05 * hash(i) : Math.abs(v), q = at(u, (v < 0 ? -1 : 1) * low), d = V(q.n.x * 0.5, -0.8, (hash(i * 5.3) - 0.62) * 0.9).addScaledVector(q.n, 0.42); strand(k, k.sink(i % 5 === 0 ? 'bright' : i % 3 ? 'moss' : 'deep'), q.p.clone().addScaledVector(q.n, -0.003), d, (0.026 + 0.022 * hash(i * 7.7) + (i < 90 ? 0.022 : 0)) * W, 0.0115 * W, skin(q.p)); }
      const frond = (u: number, v: number, way: Vector3, len: number) => { const q = at(u, v), a = way.clone().addScaledVector(q.n, 0.9).normalize(), sk = skin(q.p), c = curve([q.p, q.p.clone().addScaledVector(a, len * 0.5), q.p.clone().addScaledVector(a, len * 0.9).add(V(0, -len * 0.12, 0)), q.p.clone().addScaledVector(a, len * 1.1).add(V(0, -len * 0.4, 0))]); sweep(k.sink('fern'), Array.from({ length: 10 }, (_, i) => c(i / 9)), (f) => 0.0024 * W * (1 - 0.7 * f), sk, { cols: 5, caps: true }); for (let i = 1; i < 11; i++) for (const e of [1, -1]) { const f = 0.12 + 0.085 * i, t = c(Math.min(1, f + 0.04)).sub(c(f - 0.04)).normalize(), x = new Vector3().crossVectors(t, q.n).normalize(); leaf(k, 'fern', c(f), x.multiplyScalar(e).addScaledVector(t, 0.6), len * 0.34 * Math.sin(Math.PI * (0.22 + 0.7 * f)), len * 0.062, sk, q.n); } };
      for (const [u, v, x, z, n] of [[0.94, 0.3, 0.5, 0.5, 0.105], [0.95, -0.34, -0.5, 0.35, 0.095], [0.2, 0.42, 0.4, -0.7, 0.1], [0.16, -0.36, -0.4, -0.8, 0.11], [0.55, 0.66, 0.6, -0.2, 0.085], [0.6, -0.6, -0.6, 0.1, 0.085]] as const) for (const t of [-0.45, 0.35]) frond(u, v, V(x, 0.25, z + t), n * W * (t < 0 ? 0.8 : 1));
      for (const [u, v, n] of [[0.5, 0.12, 1.15], [0.44, 0.2, 0.8], [0.56, 0.02, 0.65], [0.78, -0.22, 1], [0.72, -0.3, 0.7], [0.3, -0.16, 0.8]] as const) { const q = at(u, v), sk = skin(q.p), h = 0.036 * W * n, w = q.n.clone().multiplyScalar(0.55).add(V(0, 0.7, 0)).normalize(), tip = q.p.clone().addScaledVector(w, h); k.spike('stem', [q.p, q.p.clone().lerp(tip, 0.5), tip], 0.0062 * W * n, sk, { tip: 0.7, cols: 8 }); const M4 = new Matrix4().makeRotationFromQuaternion(new Quaternion().setFromUnitVectors(V(0, 1, 0), w)).setPosition(tip), R = 0.0195 * W * n; lathe(k.sink('cap'), [[R * 0.9, -R * 0.18], [R, -R * 0.1], [R * 0.88, R * 0.24], [R * 0.5, R * 0.6], [0.001, R * 0.72]], M4, sk, { cols: 14 }); lathe(k.sink('stem'), [[0.001, 0], [R * 0.5, -R * 0.04], [R * 0.92, -R * 0.17]], M4, sk, { cols: 14 }); for (let i = 0; i < 6; i++) { const a = i * 2.4, f = i ? 0.62 : 0, p = V(Math.cos(a) * R * f, R * (0.72 - 0.42 * f), Math.sin(a) * R * f).applyMatrix4(M4); k.bead('stem', p, R * 0.15, sk, { rows: 4, cols: 6 }); } }
      for (let i = 0; i < 13; i++) { const q = at(0.08 + 0.85 * hash(i * 3.1 + 2), (hash(i * 6.7) * 2 - 1) * 0.8), sk = skin(q.p), c = q.p.clone().addScaledVector(q.n, 0.011 * W), x = V(0, 0, 1).cross(q.n).normalize(), y = new Vector3().crossVectors(q.n, x); for (let j = 0; j < 5; j++) { const a = (j / 5) * Math.PI * 2 + i; leaf(k, 'petal', c, x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)).addScaledVector(q.n, 0.35), 0.0125 * W, 0.0055 * W, sk, q.n); } k.bead('heart', c.addScaledVector(q.n, 0.003), 0.0036 * W, sk, { rows: 4, cols: 6 }); }
    },
  },
  {
    id: 'deer-nose', label: 'Red nose', slot: 'face', about: 'A shining red bobble on an elastic. Somebody has to go in front.', for: BOTH,
    channels: { bobble: { kind: 'plastic', color: '#d8231f' }, shine: { kind: 'glow', color: '#ffd9cf' }, elastic: { kind: 'cloth', color: '#5a2a26' } },
    build(k) {
      const { P, along, up, H, l } = heads(k), n = k.need('nose'), r = Math.max(0.0245 * l.head, n.r * 0.92), c = n.at.clone().addScaledVector(along, r * 0.42).addScaledVector(up, r * 0.18);
      k.bead('bobble', c, r, H, { rows: 14, cols: 22 });
      stud(k, 'shine', { p: c.clone().add(V(0.42, 0.62, 0.62).multiplyScalar(r * 0.98)), n: V(0.42, 0.62, 0.62).normalize() }, r * 0.2, H, 0.2);
      stud(k, 'shine', { p: c.clone().add(V(0.62, 0.3, 0.68).multiplyScalar(r * 0.99)), n: V(0.62, 0.3, 0.68).normalize() }, r * 0.09, H, 0.2);
      k.sides((s) => tape(k, 'elastic', [P(0.018 * s * l.snout, 0.004, 0.272), P(0.03 * s, 0.002, 0.23), P(0.034 * s, -0.004, 0.17), P(0.043 * s, -0.004, 0.115), P(0.044 * s, -0.004, 0.06), P(0.04 * s, 0.004, 0.02), P(0.028 * s, 0.026, -0.008), P(0, 0.034, -0.014)], { wide: 0.0058 * l.head, thick: 0.0022 * l.head, off: 0.001, skin: H, trunk: false, n: 34 }));
    },
  },
  {
    id: 'deer-scarf', label: 'Knitted scarf', slot: 'neck', about: 'Twice round the neck and still two long ends, in stripes, with a fringe.', for: BOTH,
    channels: { wool: { kind: 'knit', color: '#2f7a6a' }, stripe: { kind: 'knit', color: '#f0e4c6' }, fringe: { kind: 'knit', color: '#d9a03c' } },
    build(k) {
      const S = k.need('neck').r / 0.05, wide = 0.052 * Math.sqrt(S), T = 0.0155 * Math.sqrt(S), rounds = [[0.2, 0.12], [0.36, -0.14]] as const;
      const on = rounds.map(([f, tilt], i) => { const n = neckAt(k, f), way = n.way.clone().add(V(0.05, tilt, 0)).normalize(); return { way, ring: k.strap('wool', n.c, way, { wide, thick: T * (1 + 0.15 * i), off: 0.002, round: true, skin: k.skinAt, cols: 30 }) }; });
      // knitted ribs round it, the stripes of the pattern
      for (const { ring, way } of on) for (const e of [-0.27, 0.27]) sweep(k.sink('stripe'), ring.map((q) => q.p.clone().addScaledVector(way, e * wide).addScaledVector(q.n, -T * 0.08)), () => [0.0022, wide * 0.085], (p) => k.skinAt(p), { closed: true, cols: 6, up: way });
      // the knot at the side of the throat, and the ends down over the breast
      const r0 = on[0].ring, knot = r0[Math.round(r0.length * 0.36)], sk = k.skinAt(knot.p);
      k.bead('wool', knot.p.clone().addScaledVector(knot.n, T * 0.15), [wide * 0.42, wide * 0.5, wide * 0.42], sk, { rows: 9, cols: 14 });
      for (const [len, dz, off] of [[0.17, 0.006, 0.016], [0.125, -0.022, 0.008]] as const) {
        const L = len * Math.sqrt(S), n = 9, skin = (p: Vector3) => mixSkin(sk, k.trunkAt(p), 0.75), pts: Vector3[] = [];
        for (let i = 0; i <= n; i++) { const p = knot.p.clone().add(V(-0.012 * (i / n), (-L * i) / n, dz * (1 + (2 * i) / n))), q = k.flesh.onto(p); pts.push(q.p.addScaledVector(q.n, off * (0.7 + (0.3 * i) / n))); }
        const c = curve(pts);
        for (let i = 0; i < 9; i++) tape(k, i % 3 === 1 ? 'stripe' : 'wool', [0, 0.5, 1].map((v) => c((i + v) / 9)), { wide: wide * 0.95, thick: 0.0075, off: 0, free: true, round: true, skin, n: 4, trunk: false });
        const e = c(1), t = c(1).sub(c(0.9)).normalize(), q = k.flesh.onto(e), x = new Vector3().crossVectors(q.n, t).normalize();
        for (let i = 0; i < 8; i++) strand(k, k.sink('fringe'), e.clone().addScaledVector(x, ((i / 7) * 2 - 1) * wide * 0.42).addScaledVector(q.n, 0.004), t.clone().addScaledVector(q.n, 0.12).addScaledVector(x, (hash(i) - 0.5) * 0.2), 0.034 * Math.sqrt(S), 0.0052, skin(e));
      }
    },
  },
  {
    id: 'deer-saddle', label: 'Bow saddle', slot: 'back', about: 'Two carved wooden bows with a sheepskin between them: how the north rides, light and without stirrups.', for: BOTH,
    channels: { wood: { kind: 'leather', color: '#9a6a3a' }, carving: { kind: 'leather', color: '#e6c98c' }, fleece: { kind: 'fur', color: '#efe6d4' }, felt: { kind: 'felt', color: '#7d3b33' }, trim: { kind: 'braid', color: '#d9a441' }, leather: { kind: 'leather', color: '#5a3725' }, metal },
    build(k) {
      const g = k.need('girth'), W = k.need('saddle').r / 0.1, z0 = k.need('saddle').at.z + 0.01, m = backMap(k, z0 - 0.12, z0 + 0.13, 9), b = k.on('Body'), T = 0.0075 * W, y = m.at(z0, 0).p.y;
      panel(k, m, 'felt', (a, c) => { const s = lerp(-1, 1, c); return [z0 + lerp(-0.095, 0.092, a) + 0.012 * s * s * (a - 0.5), s * 0.15 * W, T]; }, 12, 22, T, { hem: 'trim', hemWide: 0.0042 * W });
      // boards along the back carry the bows
      for (const s of [1, -1]) panel(k, m, 'wood', (a, c) => [z0 + lerp(-0.075, 0.075, a), s * lerp(0.042, 0.092, c) * W, T * 2.1 + 0.003], 9, 4, T * 0.9);
      for (const [z, h, tilt] of [[z0 + 0.058, 0.052, 0.2], [z0 - 0.062, 0.07, -0.34]] as const) {
        const foot = m.at(z, 0.088 * W), f = foot.p.clone().addScaledVector(foot.n, T * 2.2), top = m.at(z, 0).p.y + h * W, line = Array.from({ length: 15 }, (_, i) => { const a = lerp(-1, 1, i / 14), u = 1 - Math.pow(Math.abs(a), 2.3); return V(-a * f.x * (1 + 0.1 * u), lerp(f.y, top, u), z + tilt * h * W * u); });
        sweep(k.sink('wood'), line, (v) => { const u = Math.sin(Math.PI * v); return [0.0072 * W, (0.012 + 0.009 * u) * W]; }, b, { cols: 10, caps: true, up: V(0, 0, 1) });
        // carved: a pale line along it, and a knob on its crown
        for (const e of [-1, 1]) sweep(k.sink('carving'), line.map((p) => p.clone().add(V(0, 0, e * 0.0078 * W))), 0.0022 * W, b, { cols: 5, caps: true });
        k.bead('carving', line[7].clone().add(V(0, 0.018 * W, 0)), [0.011 * W, 0.013 * W, 0.011 * W], b, { rows: 7, cols: 10 });
        for (const i of [3, 11]) stud(k, 'metal', { p: line[i].clone().add(V(0, 0, Math.sign(tilt) * 0.008 * W)), n: V(0, 0, Math.sign(tilt)) }, 0.0062 * W, b);
      }
      panel(k, m, 'fleece', (a, c) => { const s = lerp(-1, 1, c); return [z0 + lerp(-0.05, 0.046, a), s * 0.112 * W, T * 2.6 + (0.016 + 0.005 * Math.sin(a * 21 + s * 9) + 0.004 * Math.sin(s * 25)) * W * (1 - 0.5 * s ** 4)]; }, 14, 26, 0.012 * W);
      for (let i = 0; i < 70; i++) { const u = hash(i * 1.9), v = hash(i * 4.3) * 2 - 1, q = m.at(z0 + lerp(-0.05, 0.046, u), v * 0.113 * W); k.lock(q.p.clone().addScaledVector(q.n, T * 2.6 + 0.012 * W), V(v * 0.8, -0.35, u - 0.5).addScaledVector(q.n, 0.4), { len: 0.02 * W, wide: 0.0088 * W, thick: 0.6, belly: 0.4, curl: 0.3 * (hash(i) - 0.5), skin: b, sink: 'fleece' }); }
      const belt = k.strap('leather', [0, g.at.y, z0 + 0.012], [0, 0, 1], { wide: 0.026 * W, thick: T * 0.7, off: 0.003, arc: [62, 298] });
      for (const i of [Math.round(belt.length * 0.12), Math.round(belt.length * 0.88)]) buckle(k, 'metal', belt[i], 0.026 * W, V(0, 1, 0), k.trunkAt(belt[i].p));
      k.anchor('rider', { bone: 'Body', at: V(0, y + T * 2.6 + 0.018 * W, z0), r: 0.09 * W });
    },
  },
];

registerSpecies({
  id: 'deer',
  label: 'Deer',
  about: 'From the royal stag and the spotted fawn to the reindeer and the moose.',
  group: 'forest',
  plan: 'quadruped',
  scale: 1.6,
  sliders: {
    antlers: { label: 'Antlers', min: 0.3, max: 1.5 },
    legs: { label: 'Legs', min: 0.7, max: 1.3 },
    trunk: { label: 'Length', min: 0.8, max: 1.2 },
    bulk: { label: 'Bulk', min: 0.75, max: 1.5 },
    belly: { label: 'Belly', min: 0.8, max: 1.4 },
    neck: { label: 'Neck', min: 0.65, max: 1.25 },
    throat: { label: 'Neck, thick', min: 0.75, max: 1.6 },
    poise: { label: 'Head carried', min: 0.3, max: 1.2 },
    head: { label: 'Head', min: 0.8, max: 1.45 },
    muzzle: { label: 'Muzzle', min: 0.65, max: 1.5 },
    lip: { label: 'Upper lip', min: 0, max: 1.3, def: 0 },
    ears: { label: 'Ears', min: 0.6, max: 1.6 },
    eyes: { label: 'Eyes', min: 0.75, max: 1.3 },
    hump: { label: 'Hump', min: 0, max: 1.3, def: 0 },
    rump: { label: 'Rump', min: 0, max: 1.5, def: 0 },
    bone: { label: 'Bones', min: 0.7, max: 1.6 },
    hooves: { label: 'Hooves', min: 0.75, max: 1.8 },
    ruff: { label: 'Mane', min: 0, max: 1.5, def: 0 },
    tail: { label: 'Tail', min: 0.5, max: 1.6 },
  },
  options: {
    antlers: { label: 'Antlers', values: ['stag', 'none', 'spikes', 'roe', 'palms', 'shovels', 'reindeer'] },
    velvet: { label: 'Antlers are', values: ['clean', 'velvet'] },
    rump: { label: 'Rump', values: ['cream', 'white', 'none'] },
    bell: { label: 'Bell under the chin', values: ['no', 'yes'] },
    tusks: { label: 'Tusks', values: ['no', 'yes'] },
  },
  patterns: ['red', 'spotted', 'tundra', 'dark', 'plain'],
  shapedBy: ['pattern', 'seed'],
  colors: { coat: '#9c5a30', dark: '#4a2a1b', light: '#e3c39a', mark: '#f5ecd8', eyes: '#3a2115', nose: '#241d1c', earIn: '#d9b99a', hoof: '#2f2824', mouth: '#7a3a3c', antler: '#6d4c30', tine: '#efe2c2', velvet: '#7b5a44' },
  breeds: {
    stag: { label: 'Red stag', about: 'The king of the glen, twelve points and a mane.', body: { throat: 1.5, ruff: 1.3, bulk: 1.34, antlers: 1.02, neck: 1.0, bone: 1.08 }, colors: { coat: '#8d5533' } },
    hind: { label: 'Hind', about: 'Slender and never off her guard.', clips: { Rut: null, RubAntlers: null }, size: 0.86, body: { throat: 0.92, bulk: 0.94, ears: 1.12, head: 0.96, neck: 1.06 }, options: { antlers: 'none' }, colors: { coat: '#9c6a42' } },
    fallow: { label: 'Fallow buck', about: 'Spotted like the light under trees, with antlers like open hands.', size: 0.78, body: { throat: 1.1, legs: 0.94, head: 0.98, antlers: 1.05, tail: 1.35, muzzle: 0.92 }, options: { antlers: 'palms', rump: 'white' }, pattern: 'spotted', colors: { coat: '#a86f3f', dark: '#33221a', light: '#ecd9b6' } },
    roe: { label: 'Roebuck', about: 'Small, high behind, all ears, and gone in one bound.', size: 0.56, body: { legs: 1.02, trunk: 0.9, bulk: 0.92, neck: 0.95, head: 1.12, muzzle: 0.8, ears: 1.22, eyes: 1.12, rump: 0.8, throat: 0.88, tail: 0.5, bone: 0.95 }, options: { antlers: 'roe', rump: 'white' }, pattern: 'plain', colors: { coat: '#a86136', dark: '#5a3825', light: '#e6c79c', nose: '#1f1a19' } },
    reindeer: { label: 'Reindeer', about: 'Grey as the tundra, a white collar, and hooves like snowshoes.', size: 0.92, body: { legs: 0.84, bulk: 1.2, belly: 1.15, neck: 0.8, throat: 1.35, poise: 0.55, head: 1.12, muzzle: 1.02, lip: 0.22, ears: 0.68, hooves: 1.6, bone: 1.3, ruff: 1.5, tail: 0.8, eyes: 0.95 }, options: { antlers: 'reindeer', rump: 'white' }, pattern: 'tundra', colors: { coat: '#77685c', dark: '#463b35', light: '#cfc4b4', mark: '#efe8da', antler: '#7a5c42', nose: '#3a302c', earIn: '#b9a898', hoof: '#2b2624' }, manner: { graze: 26 } },
    moose: { label: 'Moose', about: 'Two metres at the hump, on stilts, with shovels for a crown.', size: 1.32, body: { legs: 1.2, trunk: 0.98, bulk: 1.2, neck: 0.68, throat: 1.35, poise: 0.52, head: 1.28, muzzle: 1.42, lip: 1.25, ears: 1.1, eyes: 0.8, hump: 1.15, bone: 1.3, hooves: 1.25, tail: 0.55, antlers: 1.12, ruff: 0.25 }, options: { antlers: 'shovels', rump: 'none', bell: 'yes' }, pattern: 'dark', colors: { coat: '#4b362b', dark: '#241a17', light: '#a18d7a', antler: '#8b6a45', nose: '#3c302b', earIn: '#8d7866' }, manner: { graze: 18 } },
    fawn: { label: 'Fawn', about: 'A week old, mostly legs and eyes.', clips: { Rut: null, RubAntlers: null }, size: 0.5, body: { legs: 1.12, trunk: 0.82, bulk: 0.86, neck: 0.82, throat: 0.82, head: 1.42, muzzle: 0.68, ears: 1.18, eyes: 1.28, bone: 1.1, hooves: 0.9, belly: 0.9, tail: 1.1 }, options: { antlers: 'none' }, pattern: 'spotted', colors: { coat: '#a86d42', dark: '#6b4028', light: '#f0d6b0', earIn: '#e8c0a8' }, manner: { tempo: 1.3 } },
    muntjac: { label: 'Muntjac', about: 'Knee-high, hunched, tusked, and it barks.', size: 0.4, body: { legs: 0.74, trunk: 0.94, bulk: 1.05, neck: 0.74, poise: 0.72, head: 1.32, muzzle: 0.84, ears: 0.85, eyes: 1.1, rump: 1.3, belly: 1.15, tail: 1.3, antlers: 0.5, throat: 1.05 }, options: { antlers: 'spikes', rump: 'none', tusks: 'yes' }, pattern: 'plain', colors: { coat: '#925331', dark: '#40271c', light: '#dfb98c' } },
    white: { label: 'White stag', about: 'The one in the story, seen once and followed for ever.', size: 1.06, body: { throat: 1.2, neck: 1.1, legs: 1.06, ruff: 1.15, antlers: 1.35, ears: 1.05 }, options: { rump: 'none' }, pattern: 'plain', colors: { coat: '#ece7dd', dark: '#b7afae', light: '#faf7f0', antler: '#b99a62', tine: '#fdf3d0', eyes: '#46629a', nose: '#8d6c6a', earIn: '#e8c9bf', hoof: '#a78d5c' } },
  },
  wear: GEAR,
  jawOpen: 6,
  fur: { len: 0.05, gap: 0.0092, much: 0.26, dark: 0.32, light: 0.16 },
  manner: { bend: 125, graze: 44 },
  gaits: { ...GOING, haul: { ...GOING.walk, time: 1.35, stride: 1.35, down: 0.68, ahead: [-0.02, -0.12], bob: { much: 0.014, times: 2, at: 0.2 }, lift: [0.15, 0.1], tip: 44 } },
  clips: clipsOf(CLIPS),

  skeleton(t) {
    const l = lookOf(t), s = graceful(JOINTS, l);
    if (t.options.bell === 'yes') s.bone('Bell', 'Head', headOf(s, l)(0, -0.045, 0.055));
    return s;
  },
  flesh(k) {
    const l = lookOf(k.traits);
    frame(k, l);
    skull(k, l);
    scut(k, l, 0.02);
    finer(k, l);
  },
  paint(p, c, t) {
    if (paintBone(p, c, t)) return;
    const mane = p.on === 'mane' || p.on === 'lock', s = seat(t), pat = t.pattern, leg = p.part === 'foreleg' || p.part === 'hindleg', fore = p.part === 'foreleg', head = p.part === 'head' || p.part === 'muzzle', neck = p.part === 'neck', tail = p.part === 'tail', body = !leg && !head && !neck && !tail;
    const wild = noise(p.x, p.y, p.z, 0.045, t.seed + 5) - 0.5, rough = noise(p.x, p.y, p.z, 0.016, t.seed + 8) - 0.5, [b, a] = head ? s.face(p.y, p.z) : [0, 0];
    // how far down a leg (0 at the knee or the hock, 1 at the fetlock), how much of a place faces the ground, or the throat; how far up the neck
    const low = leg ? (fore ? (s.knee - p.y) / (s.knee - 0.085) : (s.hock - p.y) / (s.hock - 0.088)) : -9, inner = -p.nx * p.side, throat = p.ny * s.throat.y + p.nz * s.throat.z, along = ((p.y - s.root.y) * s.neck.y + (p.z - s.root.z) * s.neck.z) / s.long, pale = pat === 'dark' ? 0.35 : 1;
    p.set(c.coat);
    // darker along the back, and one dark line on the ridge of it; pale under the belly and inside the legs
    if (body || neck) p.mix(c.dark, 0.32 * edge(p.ny + 0.4 * wild, neck ? 0.45 : 0.8, 0.35) * (neck ? 1 - along : 1)).mix(c.light, pale * (neck ? 0 : edge(-p.ny - 0.45 * Math.max(0, p.nz) + 0.35 * wild + 0.2 * rough, 0.42, 0.06)));
    if (leg || p.part === 'haunch' || p.part === 'shoulder') p.mix(c.light, 0.85 * pale * edge(inner + 0.3 * wild, 0.45, 0.08) * (1 - edge(low, 0.1, 0.5)));
    const ridge = (body || neck) && Math.abs(p.x) < 0.02 && p.ny > 0.3 ? 1 - edge(Math.abs(p.x) + 0.012 * rough, 0.0085, 0.004) : 0;
    if (pat === 'red') {
      if (leg) p.mix(c.dark, 0.5 * edge(low + 0.6 * wild, -0.1, 0.35));
      p.mix(c.dark, 0.6 * ridge);
      if (neck || p.part === 'shoulder') p.mix(c.dark, t.body.ruff > 0.4 ? 0.8 * edge(along * 0.9 + 0.55 * throat + 0.5 * wild, 0.35, 0.3) * edge(p.z, s.withers - 0.02, 0.1) : 0);
    } else if (pat === 'spotted') {
      const where = (body || (neck && along < 0.45)) && p.ny > -0.35 && p.nz < 0.5 ? 1 : 0;
      p.mix(c.dark, 0.75 * ridge);
      p.mix(c.mark, 0.95 * where * dapples(p, s, 0.047 * (0.6 + 0.4 * t.body.head), t.seed));
      if (leg) p.mix(c.light, 0.35 * edge(low + 0.4 * wild, 0.1, 0.3));
    } else if (pat === 'tundra') {
      // the neck and the shoulders white, a pale band along the flank, dark legs with white over the hooves
      if (neck || p.part === 'shoulder' || mane) p.mix(c.mark, edge((p.z - s.withers) / 0.3 + 0.55 * throat + 0.7 * wild + 0.3 * rough, 0.42, 0.12));
      if (body) p.mix(c.light, 0.75 * edge(-p.ny + 0.4 * wild, -0.02, 0.07) * (1 - edge(-p.ny + 0.4 * wild, 0.24, 0.07))).mix(c.dark, 0.45 * edge(-p.ny + 0.4 * wild, 0.24, 0.07) * (1 - edge(-p.ny + 0.35 * wild, 0.5, 0.1)));
      if (leg) p.mix(c.dark, 0.75 * edge(low + 0.6 * wild, -0.6, 0.3)).mix(c.mark, 0.9 * edge(low + 0.12 * rough, 0.98, 0.06));
    } else if (pat === 'dark') {
      // (a moose stands in grey stockings)
      if (body || neck) p.mix(c.dark, 0.55 * edge(p.y + 0.12 * wild, s.axis - 0.08, 0.16) * (1 - edge(p.y, s.top + 0.02, 0.1))).mix(c.light, 0.18 * edge(p.y + 0.06 * wild, s.top + 0.03, 0.06));
      if (leg) p.mix(c.light, 0.75 * edge(low + 0.5 * wild, -0.35, 0.25));
    } else {
      p.mix(c.dark, 0.3 * ridge);
      if (leg) p.mix(c.dark, 0.18 * edge(low + 0.5 * wild, 0.2, 0.4));
    }
    // the flag behind: a pale rump with a dark line round it where it is white, and the tail over it
    const rump = t.options.rump;
    if (rump !== 'none' && (body || (leg && !fore))) {
      const d = Math.hypot(p.x * 0.95, (p.y - s.tail[0] + 0.045) * (p.y > s.tail[0] - 0.045 ? 1.15 : 0.72), (p.z - s.tail[1]) * 1.15) + 0.02 * wild + 0.012 * rough, R = rump === 'white' ? 0.088 : 0.1;
      if (p.nz < 0.35) { if (rump === 'white') p.mix(c.dark, 0.8 * (1 - edge(d, R + 0.014, 0.006)) * edge(p.y, s.tail[0] - 0.13, 0.03)); p.mix(rump === 'white' ? c.mark : c.light, 1 - edge(d, R, 0.006)); }
    }
    if (tail || p.on === 'flag') p.set(rump === 'none' && pat !== 'plain' ? c.coat : p.ny < 0.05 && rump !== 'none' ? c.mark : c.coat).mix(c.dark, p.ny > 0.25 ? (rump === 'white' ? 0.9 : 0.4) : 0);
    if (head) {
      const x = Math.abs(p.x) / lookOf(t).head;
      // a dark saddle on the nose, white round the mouth and the eye, a pale throat
      if (pat === 'dark') p.mix(c.light, 0.42 * edge(a + 0.05 * wild, 0.2, 0.07));
      else {
        p.mix(c.dark, 0.5 * edge(b * 1.0 + 0.012 * wild - Math.abs(a - 0.17) * 0.1, 0.019, 0.007) * edge(a, 0.1, 0.05));
        p.mix(c.light, 0.9 * edge(-b + 0.02 * wild + (a - 0.1) * 0.05, 0.029, 0.006));
        p.mix(c.mark, 0.95 * edge(a - 0.55 * Math.max(0, b) + 0.012 * wild, 0.236, 0.006) * (1 - edge(b, 0.024, 0.006)));
        if (pat === 'tundra') p.mix(c.mark, 0.8 * edge(a + 0.03 * wild, 0.222, 0.01));
      }
      p.mix(pat === 'dark' ? c.light : c.mark, (pat === 'dark' ? 0.35 : 0.85) * (1 - edge(Math.hypot(a - EYE[2] + 0.002, b - EYE[1] - 0.002, (x - EYE[0]) * (x < EYE[0] ? 1.15 : 0.5)) + 0.006 * wild, 0.0295 * lookOf(t).eyes, 0.004)));
      if (t.options.tusks === 'yes' && b > 0.012) p.mix(c.dark, 0.9 * (1 - edge(Math.abs(x - 0.0195 * smoothstep(0.17, 0.05, a)) + 0.004 * wild, 0.0052, 0.0025)) * (1 - edge(a, 0.165, 0.01)));
      p.mix(c.nose, edge(a - 0.35 * Math.max(0, -b - 0.004) + 0.01 * wild, 0.2645, 0.005) * edge(b, -0.016, 0.004));
      if (!p.on && a > 0.2) p.mix(c.nose, 0.9 * (1 - edge(Math.abs(b + 0.0185 + 0.06 * (a - 0.226)), 0.0022, 0.002)) * edge(a, 0.222, 0.008));
    }
    if (neck && pat !== 'tundra' && pat !== 'dark') p.mix(c.light, 0.75 * edge(throat + 0.3 * wild + 1.2 * (along - 1), 0.62, 0.08) * (t.body.ruff > 0.4 ? edge(along, 0.8, 0.1) : 1));
    if (p.on === 'ear') p.mix(c.dark, 0.35 + 0.4 * edge(Math.hypot(p.x, 0) - 0, 9, 1));
    if (p.on === 'earIn') p.set(c.earIn);
    if (p.on === 'earHair') p.set(c.earIn).mix(c.mark, 0.45);
    if (p.on === 'lid') p.set(c.coat).mix(c.dark, 0.25);
    // the pen leaves parts of the coat alone, and elsewhere follows the way the hair lies
    if (!p.on && !leg && !tail) { if (cloud(p.x, p.y, p.z, 0.15, 31) > (head ? 0.42 : 0.52) || (head && a < 0.16)) p.on = 'calm'; }
    if (mane && pat === 'dark') p.set(c.coat).mix(c.dark, 0.45);
    if (mane && pat === 'red') p.tone(0.9 + 0.2 * noise(p.x, p.y, p.z, 0.02, 3));
  },
  parts(k) {
    const l = lookOf(k.traits);
    face(k, l, { horned: k.opt('antlers') !== 'none' });
    hooves(k, l);
    antlers(k);
    { const t = k.b('tail'); brush(k, { n: 26, from: 0.06, len: 0.0625 * (0.6 + 0.4 * t), wide: 0.0125 * (0.7 + 0.3 * t), spread: 0.42 }); }
    ruff(k, l);
    if (k.opt('tusks') === 'yes') { const P = headOf(k.skel, l); k.sides((s) => k.spike('tooth', [P(0.021 * s, -0.012, 0.218), P(0.0265 * s, -0.03, 0.213), P(0.0275 * s, -0.052, 0.2)], 0.0046 * l.head, k.on('Head'), { steps: 6, cols: 7 })); }
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.02 && y > k.j('Head')[1] - 0.3 ? 1.9 : 1),
});
