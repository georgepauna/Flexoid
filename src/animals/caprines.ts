import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, sweep } from '../core/builder';
import { clamp, hash, hyp, lerp, smoothstep, TAU } from '../core/math';
import { ball, facing, lathe } from '../core/prims';
import type { Flesh } from './flesh';
import { curve, Kit, v3, turned } from './kit';
import { edge, RGB, Spot } from './paint';
import { quadruped, QuadJoints, shaped, Skel, V3, YZ } from './skel';
import { carried, lean, QUADRUPED } from './clips/quadruped';
import { APose, blinks, hold, keys, ramp, ring, wave } from './pose';
import type { Gait } from './gait';
import { AnimalClip, ClipContext, ClipKind, registerWear, Traits } from './types';
import { buckle, quad } from './wear';

/** What sheep and goats have in common: the bones of the leg, the wedge of the head, cloven hooves, horns, wool, and how they go about things. */

const DEG = Math.PI / 180;
/** Places of the head by the line of the face: `y` out of its bridge, `z` along it from the poll to the nose, whatever way the head is carried. */
export type HeadFrame = (x: number, y: number, z: number) => V3;
export const headFrame = (j: V3, size: number, slope: number): HeadFrame => {
  const s = Math.sin(slope * DEG), c = Math.cos(slope * DEG);
  return (x, y, z) => [j[0] + x * size, j[1] + (y * c - z * s) * size, j[2] + (y * s + z * c) * size];
};
export interface Build {
  legs: number; trunk: number; neck: number; tail: number; head: number; wide: number;
  /** How steeply the face points down, degrees. */
  slope: number;
  jaw: V3; eye: V3; ear: V3[];
}
/** The skeleton: the joints in other proportions, and what sits on the head put there by the line of the face. */
export function caprine(J: QuadJoints, o: Build): Skel {
  const q = shaped(J, o), h = headFrame([0, ...q.head], o.head, o.slope), jaw = h(...o.jaw), s = quadruped({ ...q, jaw: [jaw[1], jaw[2]] as YZ, eye: h(...o.eye), ear: o.ear.map((p) => h(...p)) }), lips = h(0, -0.014, 0.242);
  noses.set(s, [lips[1], lips[2]]);
  frames.set(s, { h, hs: o.head, ear: o.ear, reach: (z) => z });
  return s;
}
/** The end of the lips of a head as it stands: what the clips bring to the ground. */
const noses = new WeakMap<Skel, YZ>();
/** The head by its own line, for what is worn on it. */
const frames = new WeakMap<Skel, { h: HeadFrame; hs: number; ear: V3[]; reach: (z: number) => number }>();
/** The left horn as it was drawn, row by row: its middle, its way, its front and side, and how thick it is that way. */
const hornOf = new WeakMap<Kit, { p: Vector3; t: Vector3; f: Vector3; x: Vector3; r: [number, number] }[]>();

/** What the paint has to know of the body it is on: kept by the traits it was built from, for a coat is painted again without being built again. */
const kept = new Map<string, unknown>();
let lastT: Traits | null = null, lastK: unknown;
const keyOf = (id: string, t: Traits) => id + JSON.stringify([t.body, t.options, t.toon]);
export function keep<T>(id: string, t: Traits, v: T): T {
  kept.set(keyOf(id, t), v);
  if (kept.size > 80) kept.delete(kept.keys().next().value!);
  lastT = null;
  return v;
}
export function recall<T>(id: string, t: Traits): T | undefined {
  if (t !== lastT) (lastT = t), (lastK = kept.get(keyOf(id, t)));
  return lastK as T | undefined;
}

/**
 * The four legs: `w` how muscled at the top, `thin` how thick the dry part is, `wool` how much of a trouser is on them
 * (units) and how far down it comes (`to`, 0 the knee to 1 the hock).
 */
export function legs(k: Kit, o: { w: number; thin: number; wool?: number; to?: number }): void {
  const f = k.flesh, { w, thin: t } = o, wl = o.wool ?? 0, J = (n: string) => k.j('Left' + n);
  // (built coarse, a leg this thin falls between the cells: there it is a little thicker, and the cells across it finer)
  const cell = f.cell / k.detail, coarse = k.detail < 0.8, R = (x: number, z: number): [number, number] => (coarse ? [Math.max(x, cell * 0.46), Math.max(z, cell * 0.72)] : [x, z]);
  if (coarse) for (const x of [k.j('LeftPaw')[0], k.j('LeftToe')[0]]) for (const s of [1, -1]) f.finer('x', x * s - 0.02, x * s + 0.02, 1.6);
  f.both(() => {
    const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map(J), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map(J), mid = (a: V3, b: V3, v: number, z = 0): V3 => [lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v) + z];
    const foot = (b: V3, bone: string) => {
      f.ball({ part: 'hoofskin', bone, at: [b[0], 0.032, b[2] + 0.012], r: [R(0.019 * t, 0)[0], coarse ? 0.029 : 0.021, R(0, 0.022)[1]], k: 0.01 });
    };
    f.limb('fore', 0.045, () => {
      f.tube({ part: 'foreleg', straight: true, bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], k: 0.018, keys: [
        { p: [sh[0] * 0.7, sh[1] + 0.13, sh[2] - 0.075], r: [0.034 * w + wl * 0.4, 0.07 + wl * 0.4] },
        { p: [sh[0] * 0.98, sh[1] + 0.01, sh[2] - 0.02], r: [0.045 * w + wl * 0.6, 0.066 * (0.6 + 0.4 * w) + wl * 0.6] },
        { p: [el[0], el[1] + 0.004, el[2] + 0.008], r: [0.034 * (0.5 + 0.5 * w) + wl * 0.55, 0.05 + wl * 0.55] },
        { p: mid(el, wr, 0.45, 0.004), r: R(0.0225 * t, 0.029 * t) },
        { p: mid(el, wr, 0.84), r: R(0.0185 * t, 0.021 * t) },
        { p: [wr[0], wr[1] + 0.004, wr[2] + 0.003], r: R(0.0225 * t, 0.0255 * t) },
        { p: mid(wr, ba, 0.26), r: R(0.0155 * t, 0.0175 * t) },
        { p: mid(wr, ba, 0.6), r: R(0.0145 * t, 0.0165 * t) },
        { p: [ba[0], ba[1] + 0.034, ba[2] - 0.002], r: R(0.0185 * t, 0.021 * t) },
        { p: [ba[0], ba[1] + 0.006, ba[2] + 0.01], r: R(0.0175 * t, 0.018 * t) },
      ] });
      foot(ba, 'LeftPaw');
    });
    f.limb('hind', 0.05, () => {
      f.tube({ part: 'hindleg', straight: true, bones: ['LeftThigh', 'LeftShin', 'LeftFoot', 'LeftToe'], k: 0.018, keys: [
        { p: [hp[0] * 0.72, hp[1] + 0.025, hp[2] + 0.005], r: [0.052 * w + wl * 0.4, 0.088 + wl * 0.4] },
        { p: mid(hp, kn, 0.5, -0.016), r: [0.052 * w + wl * 0.6, 0.079 * (0.6 + 0.4 * w) + wl * 0.6] },
        { p: [kn[0], kn[1], kn[2] - 0.018], r: [0.036 * (0.5 + 0.5 * w) + wl * 0.6, 0.05 + wl * 0.6] },
        { p: mid(kn, ho, 0.5, -0.004), r: R(0.022 * t + wl * 0.3, 0.031 * t + wl * 0.3) },
        { p: mid(kn, ho, 0.86, 0.002), r: R(0.0155 * t, 0.021 * t) },
        { p: [ho[0], ho[1] - 0.006, ho[2] + 0.005], r: R(0.0185 * t, 0.025 * t) },
        { p: mid(ho, bt, 0.28, 0.004), r: R(0.0155 * t, 0.0185 * t) },
        { p: mid(ho, bt, 0.62), r: R(0.0145 * t, 0.0165 * t) },
        { p: [bt[0], bt[1] + 0.034, bt[2] - 0.004], r: R(0.0185 * t, 0.021 * t) },
        { p: [bt[0], bt[1] + 0.006, bt[2] + 0.009], r: R(0.0175 * t, 0.018 * t) },
      ] });
      // the point of the hock, with its tendon
      f.ball({ part: 'hindleg', bone: 'LeftFoot', at: [ho[0], ho[1] + 0.014, ho[2] - 0.0135], r: [0.012 * t, 0.026, 0.0125 * t], k: 0.022, turn: [22, 0, 0] });
      foot(bt, 'LeftToe');
    });
  });
  f.finer('y', 0, 0.075, 1.5);
}
/** Cloven hooves on all fours, and the dewclaws behind them. */
export function hooves(k: Kit, thin: number): void {
  for (const [bone, j] of [['Paw', 'LeftPaw'], ['Toe', 'LeftToe']] as const) {
    const [x, , z] = k.j(j);
    k.hoof(bone, [x, 0, z + 0.014], [0.0285 * thin, 0.036], 0.044, true);
    k.sides((s, side) => { for (const c of [-1, 1]) k.bead('hoof', [(x + c * 0.011 * thin) * s, 0.058, z - 0.021], [0.0062, 0.009, 0.0068], k.on(side + (bone === 'Paw' ? 'Hand' : 'Foot')), { rows: 5, cols: 6 }); });
  }
}

/** The wedge of the head, on the frame `h` at size `hs`: `long` the muzzle, `roman` how much its bridge bows out (under 0: dished), `wide` across, `jaw` how deep. */
export function skull(k: Kit, h: HeadFrame, hs: number, o: { long: number; roman: number; wide?: number; jaw?: number; slope: number; open: number; dome?: number }): (z: number) => number {
  const f = k.flesh, w = (o.wide ?? 1) * hs, L = o.long, z = (v: number) => (v < 0.09 ? v : 0.09 + (v - 0.09) * L), S: V3 = [o.slope, 0, 0], dome = o.dome ?? 1, jw = (o.jaw ?? 1) * hs, rn = o.roman;
  f.ball({ part: 'head', bone: 'Head', at: h(0, 0.026, 0.042), r: [0.052 * w, 0.055 * hs, 0.066 * hs], k: 0.03 * hs, turn: S });
  f.ball({ part: 'head', bone: 'Head', at: h(0, 0.046 + 0.006 * dome, 0.072), r: [0.04 * w, 0.034 * hs * dome, 0.046 * hs], k: 0.024 * hs, turn: S });
  f.tube({ part: 'muzzle', bones: ['Head'], k: 0.026 * hs, e: 2.4, cap: 0.85, keys: [
    { p: h(0, 0.026, 0.085), r: [0.043 * w, (0.038 + 0.004 * rn) * hs, 0.048 * jw] },
    { p: h(0, 0.019, z(0.135)), r: [0.0355 * w, (0.035 + 0.013 * rn) * hs, 0.041 * jw] },
    { p: h(0, 0.01, z(0.18)), r: [0.031 * w, (0.033 + 0.01 * rn) * hs, 0.036 * jw] },
    { p: h(0, 0.001, z(0.219)), r: [0.0325 * w, (0.0315 + 0.003 * rn) * hs, 0.033 * jw] },
  ] });
  f.both(() => {
    f.ball({ part: 'head', bone: 'Head', at: h(0.0265 * (o.wide ?? 1), -0.006, 0.068), r: [0.023 * w, 0.044 * jw, 0.048 * hs], k: 0.022 * hs, turn: S });
    // the eye sits in a ring of bone that stands out of the side of the head
    f.ball({ part: 'head', bone: 'Head', at: h(0.041 * (o.wide ?? 1), 0.053, 0.086), r: [0.017 * hs, 0.017 * hs, 0.025 * hs], k: 0.016 * hs, turn: S });
    // the nostrils: slanting slits with a wing over them
    f.ball({ part: 'muzzle', bone: 'Head', at: h(0.0175 * (o.wide ?? 1), 0.0135, z(0.234)), r: [0.0125 * w, 0.0125 * hs, 0.016 * hs], k: 0.01 * hs, turn: S });
    f.dig({ cut: 'nostril', at: h(0.018 * (o.wide ?? 1), 0.0125, z(0.248)), r: [0.0038 * hs, 0.0092 * hs, 0.0105 * hs], turn: [o.slope + 24, 0, 36], k: 0.004 * hs });
    // the cheekbone, down from the eye
    f.crease([h(0.05, 0.03, 0.075), h(0.044, 0.022, z(0.115)), h(0.034, 0.012, z(0.15))], 0.008 * hs, -0.0035 * hs, null);
    f.crease([h(0.048, 0.01, 0.105), h(0.04, 0.003, z(0.135)), h(0.03, -0.004, z(0.16))], 0.008 * hs, 0.0035 * hs, null);
  });
  // the chin
  f.ball({ part: 'muzzle', bone: 'Jaw', at: h(0, -0.0225, z(0.212)), r: [0.0195 * w, 0.0145 * jw, 0.027 * hs], k: 0.012 * hs, turn: S });
  // (cut a little wider than the jaw shuts it: the lips meet and do not go through each other)
  f.mouth({ corner: h(0, -0.009, z(0.158)), tip: h(0, -0.0105, z(0.245)), open: o.open + 2.5, gap: 0.006 * hs, sag: -0.003 * hs });
  const a = h(0, -0.055, z(0.27)), b = h(0, 0.1, 0), fr = frames.get(k.skel);
  if (fr) fr.reach = z;
  f.finer('y', a[1], b[1], 1.7);
  return z;
}

// ---- strewn things: curls of wool, ringlets ------------------------------------------------------------------------------------------------------
export interface Clump {
  c: Vector3;
  n: Vector3;
  /** Two ways along the skin there. */
  a: Vector3;
  b: Vector3;
  r: number;
  h: number;
  /** A number of its own, 0 to 1. */
  id: number;
}
/** Curls of wool on a body: each stands out as a round cushion, and the paint draws a spiral on it. */
export class Wool {
  clumps: Clump[] = [];
  most = 0;
  /** Things are worn on top of the wool, not in it: while they are laid on, the coat is as high everywhere as its highest curls. */
  pressed = false;
  press(): void {
    this.pressed = true;
    this.index();
  }
  private cell = 0.05;
  private lo = [0, 0, 0];
  private n = [1, 1, 1];
  private grid: (Clump[] | undefined)[] = [];
  /** Curls about `gap` apart on the skin of `f` as it is so far, near the points `seeds` gives; `size` how big and how high one is there (0: none). */
  constructor(private f: Flesh, seeds: V3[], private size: (p: Vector3) => { gap: number; high: number } | null, private over: (x: number, y: number, z: number, pressed: boolean) => number) {
    const put: { p: Vector3; gap: number }[] = [], near = (p: Vector3, gap: number, list: { p: Vector3 }[]) => list.some((q) => q.p.distanceToSquared(p) < gap * gap), order = seeds.map((_, i) => i).sort((a, b) => hash(a * 1.7 + 3) - hash(b * 1.7 + 3)), n = new Vector3();
    for (const i of order) {
      const p = new Vector3(...seeds[i]), s = size(p);
      if (!s || near(p, s.gap * 0.8, put)) continue;
      for (let t = 0; t < 4; t++) { const d = f.at(p.x, p.y, p.z); f.normal(p.x, p.y, p.z, n); p.addScaledVector(n, -clamp(d, -0.05, 0.05)); }
      const e = size(p);
      if (!e || near(p, e.gap * 0.8, put)) continue;
      put.push({ p, gap: e.gap });
      const id = hash(i * 3.1 + 7), a = new Vector3(0, 1, 0).addScaledVector(n, -n.y);
      if (a.lengthSq() < 0.02) a.set(0, 0, 1).addScaledVector(n, -n.z);
      a.normalize();
      this.clumps.push({ c: p, n: n.clone(), a, b: new Vector3().crossVectors(n, a), r: e.gap * (0.86 + 0.2 * id), h: e.high * (0.8 + 0.4 * hash(i * 5.3)), id });
      this.most = Math.max(this.most, e.high * 1.2);
    }
    this.index();
  }
  private index(): void {
    // (what lies on the wool is further from the curls, and asks for more of them at once)
    const hi = [-9, -9, -9], lo = [9, 9, 9], reach = (q: Clump) => (this.pressed ? Math.max(q.r * 1.3, 0.1) : Math.max(q.r, q.h * 2));
    for (const q of this.clumps) [q.c.x, q.c.y, q.c.z].forEach((v, i) => { lo[i] = Math.min(lo[i], v - reach(q)); hi[i] = Math.max(hi[i], v + reach(q)); });
    this.lo = lo;
    this.grid = [];
    this.n = lo.map((v, i) => Math.max(1, Math.ceil((hi[i] - v) / this.cell)));
    for (const q of this.clumps) {
      const R = reach(q), [i0, j0, k0] = [q.c.x, q.c.y, q.c.z].map((v, i) => Math.max(0, Math.floor((v - R - lo[i]) / this.cell))), [i1, j1, k1] = [q.c.x, q.c.y, q.c.z].map((v, i) => Math.min(this.n[i] - 1, Math.floor((v + R - lo[i]) / this.cell)));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) (this.grid[i + this.n[0] * (j + this.n[1] * k)] ??= []).push(q);
    }
  }
  private at(x: number, y: number, z: number): Clump[] | undefined {
    const i = Math.floor((x - this.lo[0]) / this.cell), j = Math.floor((y - this.lo[1]) / this.cell), k = Math.floor((z - this.lo[2]) / this.cell);
    return i < 0 || j < 0 || k < 0 || i >= this.n[0] || j >= this.n[1] || k >= this.n[2] ? undefined : this.grid[i + this.n[0] * (j + this.n[1] * k)];
  }
  /** How high the wool stands over the skin at a place. */
  height = (x: number, y: number, z: number): number => {
    const list = this.at(x, y, z);
    let v = 0;
    if (this.pressed) {
      // (smooth from one curl to the next, and out where the wool ends)
      let sum = 0, all = 0, near = 9;
      if (list) for (const q of list) {
        const dx = x - q.c.x, dy = y - q.c.y, dz = z - q.c.z, up = dx * q.n.x + dy * q.n.y + dz * q.n.z, r2 = (dx * dx + dy * dy + dz * dz - up * up) / (q.r * q.r);
        const w = Math.exp(-2 * r2) * (1 - smoothstep(0.05, 0.1, Math.abs(up)));
        if (r2 > 2.5 || w < 1e-4) continue;
        (sum += w), (all += w * q.h), (near = Math.min(near, r2));
      }
      return sum ? ((all / sum) * 1.1 + 0.007) * (1 - smoothstep(0.95, 1.5, near)) + this.over(x, y, z, this.pressed) : this.over(x, y, z, this.pressed);
    }
    if (list) for (const q of list) {
      const dx = x - q.c.x, dy = y - q.c.y, dz = z - q.c.z, up = dx * q.n.x + dy * q.n.y + dz * q.n.z, r2 = (dx * dx + dy * dy + dz * dz - up * up) / (q.r * q.r);
      if (r2 >= 1 || Math.abs(up) > 0.05) continue;
      const h = q.h * Math.sqrt(1 - r2);
      if (h > v) v = h;
    }
    return v + this.over(x, y, z, this.pressed);
  };
  /** The curl a place is on: how far out from its middle (0 to 1), the angle round it, how deep between it and the next (0 on the line between them). */
  on(p: Spot): { q: Clump; r: number; a: number; gap: number } | null {
    const list = this.at(p.x, p.y, p.z);
    if (!list) return null;
    let best = -1, next = -1, top: Clump | null = null, r = 0, a = 0;
    for (const q of list) {
      const dx = p.x - q.c.x, dy = p.y - q.c.y, dz = p.z - q.c.z, up = dx * q.n.x + dy * q.n.y + dz * q.n.z, r2 = (dx * dx + dy * dy + dz * dz - up * up) / (q.r * q.r);
      if (r2 >= 1 || Math.abs(up) > 0.06) continue;
      const h = q.h * Math.sqrt(1 - r2);
      if (h > best) (next = best), (best = h), (top = q), (r = Math.sqrt(r2)), (a = Math.atan2(dx * q.b.x + dy * q.b.y + dz * q.b.z, dx * q.a.x + dy * q.a.y + dz * q.a.z));
      else if (h > next) next = h;
    }
    return top && { q: top, r, a, gap: next < 0 ? 1 : (best - next) / top.h };
  }
}
/** Long hair on the trunk and the neck, once it is drawn: what is worn from now on lies on it, `high` over the skin, and not in it. */
export function overcoat(k: Kit, high: number): void {
  const belly = k.j('LeftForearm')[1] - 0.03, [, ny, nz] = k.j('Neck3'), [, hy] = k.j('Head'), end = k.j(k.skel.roles.tail[0])[2];
  k.flesh.relief((_x, y, z) => high * smoothstep(belly - 0.04, belly + 0.02, y) * smoothstep(end + 0.02, end + 0.07, z) * (z < nz - 0.02 ? 1 : 1 - smoothstep(ny - 0.02, lerp(ny, hy, 0.6), y)), high);
}
/** Points about `step` apart round a line of ovals: where wool may start from. `keys` as for a tube, [half width, up, down]. */
export function round(keys: { p: V3; r: [number, number, number] }[], step: number, ends = true): V3[] {
  const out: V3[] = [];
  for (let i = 0; i + 1 < keys.length; i++) {
    const a = keys[i], b = keys[i + 1], dy = b.p[1] - a.p[1], dz = b.p[2] - a.p[2], l = hyp(dy, dz), m = Math.max(1, Math.round(l / step));
    // (up: across the line, in the side view)
    const uy = Math.abs(dz) / (l || 1), uz = (dz > 0 ? -dy : dy) / (l || 1);
    for (let j = 0; j < m; j++) {
      const f = (j + 0.5) / m, p = a.p.map((v, c) => lerp(v, b.p[c], f)), r = a.r.map((v, c) => lerp(v, b.r[c], f)), n = Math.max(6, Math.round((TAU * (r[0] + r[1] + r[2])) / 3 / step));
      for (let e = 0; e < n; e++) { const q = ((e + 0.5 * (out.length % 2)) / n) * TAU, u = Math.sin(q) * (Math.sin(q) > 0 ? r[1] : r[2]); out.push([p[0] + Math.cos(q) * r[0], p[1] + u * uy, p[2] + u * uz]); }
    }
  }
  if (ends) for (const [k, s] of [[keys[0], -1], [keys[keys.length - 1], 1]] as const) out.push(...globe(k.p, [k.r[0], (k.r[1] + k.r[2]) / 2, Math.min(...k.r)], step).filter((p) => (p[2] - k.p[2]) * s > 0));
  return out;
}
/** Points about `step` apart on an egg. */
export function globe(c: V3, r: V3, step: number): V3[] {
  const n = Math.max(8, Math.round((12.57 * Math.pow((r[0] * r[1] * r[2]) ** (1 / 3), 2)) / (step * step)));
  return Array.from({ length: n }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / n, q = i * 2.39996, s = Math.sqrt(1 - y * y); return [c[0] + Math.cos(q) * s * r[0], c[1] + y * r[1], c[2] + Math.sin(q) * s * r[2]]; });
}

/** A corkscrew of hair hanging from a point: `len` long, `r` as thick, wound `turns` times with a width of `wind`. */
export function ringlet(k: Kit, root: Vector3, dir: Vector3, o: { len: number; r: number; wind: number; turns: number; droop?: number; phase?: number; on?: string; tip?: number }): void {
  const n = k.n(Math.max(7, Math.round(o.turns * 6.5))), d = dir.clone().normalize(), x = new Vector3(0, 1, 0).cross(d);
  if (x.lengthSq() < 1e-3) x.set(1, 0, 0);
  x.normalize();
  const y = new Vector3().crossVectors(d, x), pts = Array.from({ length: n + 1 }, (_, i) => { const v = i / n, q = v * o.turns * TAU + (o.phase ?? 0), w = o.wind * Math.min(1, v * 3) * (1 - 0.55 * v); return root.clone().addScaledVector(d, o.len * v * (1 - 0.25 * (o.droop ?? 0))).add(new Vector3(0, -(o.droop ?? 0) * o.len * v * v, 0)).addScaledVector(x, Math.cos(q) * w - Math.cos(o.phase ?? 0) * o.wind * 0.3).addScaledVector(y, Math.sin(q) * w); });
  k.coat(o.on ?? 'lock', (s) => sweep(s, pts, (v) => o.r * (v < 0.15 ? 0.75 + 1.7 * v : 1 - 0.72 * Math.pow((v - 0.15) / 0.85, 1.6)), k.skinAt(root), { cols: 5, caps: true }), root, o.tip ?? 1);
}
/** Places on the skin about `gap` apart where `where` says so (0 to 1), as `Kit.shag` finds them, for whatever is to be put there. */
export function strew(k: Kit, gap: number, where: (p: { x: number; y: number; z: number; part: string; s: number; round: number; n: Vector3 }) => number, put: (p: Vector3, n: Vector3, id: number) => void): void {
  const m = k.skinMesh!, got: Vector3[] = [], g = gap / Math.sqrt(clamp(k.detail, 0.3, 1.5));
  for (const i of Array.from({ length: m.pos.length / 3 }, (_, i) => i).sort((a, b) => hash(a) - hash(b))) {
    if (m.dug[i]) continue;
    const p = new Vector3().fromArray(m.pos, i * 3), n = new Vector3().fromArray(m.nor, i * 3), at = k.flesh.place(m.form[i], p.x, p.y, p.z), w = where({ x: p.x, y: p.y, z: p.z, part: at.part, s: at.s, round: at.round, n });
    if (w <= 0 || hash(i * 3.7 + 1) > w || got.some((q) => q.distanceToSquared(p) < g * g)) continue;
    got.push(p);
    put(p, n, hash(i * 1.9 + 5));
  }
}

// ---- horns -----------------------------------------------------------------------------------------------------------------------------------------
export interface HornOptions {
  /** The left one, from its root (inside the head) to its tip. */
  line: V3[];
  /** Half its width at the root, across and fore and aft. */
  r: [number, number];
  tip?: number;
  /** How it narrows: 1 evenly, over 1 late (a horn that stays thick). */
  hold?: number;
  /** A keel along its front, how sharp (0 to 0.5). */
  keel?: number;
  rings?: number;
  deep?: number;
  /** How often its section turns round on the way: the thread of a screw. */
  screw?: number;
  /** Which way its front is, at the root. */
  front?: V3;
  cols?: number;
  steps?: number;
}
/** A pair of horns: a keeled section carried along a line, pressed into rings that stand over each other. Their ends and roots are places to tie things to (`hornTip`, `hornRoot`). */
export function horns(k: Kit, o: HornOptions, name = 'horn'): void {
  const cols = k.n(o.cols ?? 12), rings = o.rings ?? 0, steps = o.steps ?? Math.max(16, rings * 4), hold2 = o.hold ?? 1, deep = o.deep ?? 0.12, skin = k.on('Head');
  k.sides((s) => {
    const c = curve(o.line.map((p) => new Vector3(p[0] * s, p[1], p[2]))), P = new Float32Array((steps + 3) * cols * 3), H = new Float32Array(P.length), f = new Vector3(...(o.front ?? [0, 0, 1])), t = new Vector3(), x = new Vector3(), v = new Vector3(), q = new Vector3();
    f.x *= s;
    let row = 0;
    const seen: { p: Vector3; t: Vector3; f: Vector3; x: Vector3; r: [number, number] }[] = [];
    if (s > 0) hornOf.set(k, seen);
    const emit = (u: number, size: number) => {
      q.copy(c(u));
      t.copy(c(Math.min(1, u + 0.02))).sub(c(Math.max(0, u - 0.02))).normalize();
      f.addScaledVector(t, -f.dot(t)).normalize();
      x.crossVectors(t, f).multiplyScalar(s);
      // (a ring rises slowly and breaks off, each standing over the next)
      const g = rings ? (u * rings) % 1 : 1, ring = rings ? 1 - deep * (1 - 0.6 * u) * (1 - Math.pow(Math.sin(Math.PI * Math.pow(g, 0.7)), 0.5)) : 1, w = lerp(1, o.tip ?? 0.1, Math.pow(u, hold2)) * ring * size, turn = (o.screw ?? 0) * u * TAU;
      for (let j = 0; j < cols; j++) {
        const a = (j / cols) * TAU, ca = Math.cos(a - turn), key = 1 + (o.keel ?? 0) * (Math.pow(Math.max(0, ca), 4) - 0.35 * Math.pow(Math.max(0, -ca), 2));
        v.copy(f).multiplyScalar(Math.cos(a) * o.r[1] * key).addScaledVector(x, Math.sin(a) * o.r[0] * key).multiplyScalar(Math.max(1e-4, w));
        const n = (row * cols + j) * 3;
        P.set([q.x + v.x, q.y + v.y, q.z + v.z], n);
        H.set([v.x + t.x * (size < 0.5 ? (u > 0.5 ? 1 : -1) * 0.01 : 0), v.y + t.y * 0.001, v.z + t.z * 0.001], n);
      }
      if (size === 1) seen.push({ p: q.clone(), t: t.clone(), f: f.clone(), x: x.clone(), r: [o.r[0] * (w / ring), o.r[1] * (w / ring)] });
      row++;
    };
    for (let i = 0; i <= steps; i++) emit(i / steps, 1);
    emit(1, 0.45);
    emit(1, 0.001);
    addGrid(k.sink(name), row, cols, P, () => skin, { closed: true, hint: H });
    if (s > 0) {
      const e = c(1), d = e.clone().sub(c(0.95)).normalize(), r0 = c(0.16), d0 = c(0.24).sub(c(0.1)).normalize();
      k.anchor('hornTip', { bone: 'Head', at: e, up: d, ahead: Math.abs(d.z) > 0.9 ? [0, 1, 0] : [0, 0, 1], r: Math.max(o.r[0], o.r[1]) * 0.4 });
      k.anchor('hornRoot', { bone: 'Head', at: r0, up: d0, ahead: Math.abs(d0.z) > 0.9 ? [0, 1, 0] : [0, 0, 1], r: Math.max(...o.r) });
    }
  });
}
/** A horn that winds round the ear: from `root` over the back of the head, down and forward again, `turns` of a round, going out to the side by `out`. `big` is the first radius, `end` what is left of it. */
export function curl(root: V3, o: { big: number; end: number; turns: number; out: number; lean?: number; tall?: number }): V3[] {
  const n = 22, L = (o.lean ?? 0) * DEG;
  return Array.from({ length: n + 1 }, (_, i) => {
    const v = i / n, q = v * o.turns * TAU, R = o.big * lerp(1, o.end, Math.pow(v, 0.8)), cy = Math.cos(q) * R * (o.tall ?? 1), cz = -Math.sin(q) * R;
    return [root[0] + o.out * Math.pow(v, 0.85), root[1] - o.big * (o.tall ?? 1) * Math.cos(L) + cy * Math.cos(L) - cz * Math.sin(L), root[2] + o.big * Math.sin(L) * (o.tall ?? 1) + cz * Math.cos(L) - cy * Math.sin(L)] as V3;
  });
}
/** A horn in one sweep back over the neck: `up` how steeply it leaves the head, `bend` how far it bends back over its whole `len` (degrees), `out` how far apart the tips are. */
export function sweepBack(root: V3, o: { len: number; up: number; bend: number; out: number; hook?: number }): V3[] {
  const n = 14, pts: V3[] = [root];
  let y = root[1], z = root[2];
  for (let i = 1; i <= n; i++) {
    const v = i / n, a = (o.up + o.bend * Math.pow(v, 0.9)) * DEG;
    y += (Math.sin(a) * o.len) / n;
    z += (Math.cos(a) * o.len) / n;
    pts.push([root[0] + o.out * Math.pow(v, 1.3) - (o.hook ?? 0) * Math.pow(v, 5), y, z]);
  }
  return pts;
}
export { hash, smoothstep, v3, type Skin };
/** The way back: where a place is on the head's frame. */
export const onHead = (j: V3, size: number, slope: number) => {
  const s = Math.sin(slope * DEG), c = Math.cos(slope * DEG);
  return (x: number, y: number, z: number): V3 => { const dy = (y - j[1]) / size, dz = (z - j[2]) / size; return [(x - j[0]) / size, dy * c + dz * s, dz * c - dy * s]; };
};
/** What shows of the body where no wool hides it: the edge of the shoulder and of the haunch, the ribs, the hollow of the flank, the hip bone. `much` how dry it is (1). */
export function dry(k: Kit, w: number, much: number): void {
  if (much <= 0) return;
  const f = k.flesh, J = (n: string) => k.j('Left' + n), [sh, el] = ['UpperArm', 'Forearm'].map(J), [hp, kn] = ['Thigh', 'Shin'].map(J), [, hy, hz] = k.j('Hips'), [, by, bz] = k.j('Body');
  f.both(() => {
    f.crease([[sh[0] + 0.01, sh[1] + 0.15, sh[2] - 0.13], [sh[0] + 0.03, sh[1] + 0.05, sh[2] - 0.115], [el[0] + 0.035, el[1] + 0.03, el[2] - 0.05]], 0.012, 0.008 * much);
    f.crease([[sh[0] + 0.02, sh[1] + 0.09, sh[2] + 0.02], [sh[0] + 0.045 * w, sh[1] + 0.02, sh[2] + 0.028], [sh[0] + 0.03, sh[1] - 0.05, sh[2] + 0.01]], 0.011, 0.006 * much);
    f.crease([[hp[0], hp[1] + 0.09, hp[2] + 0.06], [hp[0] + 0.035, hp[1] - 0.01, hp[2] + 0.085], [kn[0] + 0.035, kn[1] + 0.02, kn[2] + 0.055]], 0.014, 0.009 * much);
    f.crease([[hp[0] + 0.03, hp[1] - 0.06, hp[2] - 0.05], [kn[0] + 0.035, kn[1] - 0.02, kn[2] - 0.03], [kn[0] + 0.02, kn[1] - 0.07, kn[2] - 0.055]], 0.011, 0.005 * much);
    for (let i = 0; i < 4; i++) f.crease([[0.09 * w, by + 0.035, bz + 0.045 - i * 0.034], [0.125 * w, by - 0.05, bz + 0.05 - i * 0.036], [0.095 * w, by - 0.125, bz + 0.06 - i * 0.03]], 0.008, 0.0045 * much);
    f.ball({ part: 'trunk', at: [0.052 * w, hy + 0.028, hz + 0.05], r: [0.02, 0.016, 0.026], k: 0.022 });
  });
}
/** Points along a screw that climbs from `root` the way `dir` for `len`, winding out by `wind`. */
export function corkscrew(root: V3, dir: V3, o: { len: number; wind: number; turns: number }): V3[] {
  const d = new Vector3(...dir).normalize(), x = new Vector3(0, 0, 1).cross(d).normalize(), y = new Vector3().crossVectors(d, x), n = Math.round(o.turns * 10) + 4;
  return Array.from({ length: n + 1 }, (_, i) => { const v = i / n, q = v * o.turns * TAU, w = o.wind * Math.sin(Math.min(1, v * 2.5) * Math.PI * 0.5) * (1 - 0.75 * v); return [root[0] + d.x * o.len * v + (x.x * Math.cos(q) + y.x * Math.sin(q)) * w, root[1] + d.y * o.len * v + (x.y * Math.cos(q) + y.y * Math.sin(q)) * w, root[2] + d.z * o.len * v + (x.z * Math.cos(q) + y.z * Math.sin(q)) * w] as V3; });
}
/** A way told in the world's own directions (`up` is up), as the head's frame has it: for an ear that hangs however the face points. */
export const level = (slope: number) => { const s = Math.sin(slope * DEG), c = Math.cos(slope * DEG); return (p: V3, x: number, up: number, ahead: number): V3 => [p[0] + x, p[1] + up * c + ahead * s, p[2] + ahead * c - up * s]; };
/** What is in the mouth: a tongue, and the front teeth, which these have only below. */
export function mouthful(k: Kit, h: HeadFrame, hs: number, z: (v: number) => number): void {
  k.cord('tongue', [h(0, -0.0225, z(0.152)), h(0, -0.0195, z(0.18)), h(0, -0.021, z(0.216))], [0.0055 * hs, 0.0145 * hs], k.on('Jaw'), { up: v3(h(0, 1, 0)).sub(v3(h(0, 0, 0))).normalize() });
  k.teeth([h(0.003, -0.02, z(0.227)), h(0.0115, -0.02, z(0.22))], 2, 0.0058 * hs, v3(h(0, 1, 0.25)).sub(v3(h(0, 0, 0))).toArray() as V3, 'Jaw');
}
/** A beard: locks under the chin on the jaw. */
export function beard(k: Kit, h: HeadFrame, hs: number, z: (v: number) => number, much: number): void {
  if (much <= 0.05) return;
  const skin = k.on('Jaw');
  for (let i = 0; i < 20; i++) {
    const a = hash(i * 7.7), b = hash(i * 3.3 + 2), x = (i % 5 - 2) * 0.0068, v = Math.floor(i / 5) / 3;
    k.lock(h(x, -0.03 + 0.004 * v, z(0.228) - 0.042 * v), [x * 5, -1, -0.02 - 0.02 * v + 0.08 * (a - 0.5)], { len: (0.075 + 0.035 * a) * much * hs * (1 - 0.35 * Math.abs(i % 5 - 2) / 2) * (1 - 0.45 * v), wide: 0.0155 * hs * (0.6 + 0.4 * Math.sqrt(much)), thick: 0.8, droop: 0.1, curl: (b - 0.5) * 0.25, skin, on: 'beard', belly: 0.25 });
  }
}
/**
 * The mouth from inside: red, with the rim of the lips dark, so that shut it is one line of ink. Says whether it was
 * that. (Whether a place is lip or mouth goes by which way it faces: by the triangles of the mesh the edge is a saw.)
 */
export function gob(p: Spot, c: Record<string, RGB>, x: number, y: number, z: number, slope: number): boolean {
  if (z < 0.14 || p.on !== '') return false;
  if (p.cut === 'mouth') p.cut = null;
  const up = Math.abs(p.ny * Math.cos(slope * DEG) + p.nz * Math.sin(slope * DEG)), gap = 0.0065 + Math.max(0, z - 0.158) * 0.095;
  if (up < 0.6 || Math.abs(y + 0.0098) > gap || z < 0.15) return false;
  p.set(c.mouth).mix(c.dark, Math.max(edge(x, 0.017, 0.008), edge(z, 0.214, 0.012)));
  return true;
}

// ---- how they move ----------------------------------------------------------------------------------------------------------------------------------
/** Their way of going: short in the leg's reach, the forefeet set down well before the shoulder, the trunk a little lower the faster it goes. */
export const GOING: Record<string, Partial<Gait>> = {
  trot: { stride: 2, carry: -0.045, ahead: [0.08, 0], flex: [58, 22], lift: [0.2, 0.17] },
  canter: { time: 0.64, stride: 2.6, carry: -0.07, ahead: [0.13, 0.03], flex: [62, 28], lift: [0.23, 0.2], bob: { much: 0.06, times: 1, at: 0.95 }, pitch: { much: 6, at: 0.05 } },
  gallop: { time: 0.48, stride: 3.8, carry: -0.085, ahead: [0.13, 0.08], flex: [62, 36], lift: [0.32, 0.28], arch: { much: 20, at: 0.93 } },
};
const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
const neckOf = (a: ClipContext) => a.manner.neck ?? 0;
/** How freely the tail goes up: a woolly one is as good as part of the rump. */
const tailOf = (a: ClipContext) => (a.body.wool === undefined || a.options.coat === 'hair' ? 1 : 1 - 0.75 * Math.min(1, a.body.wool));
/** Up on its hind legs by so many degrees (under 0: down before), turned about the hips, which stay where they are over the hind feet. */
export function rear(p: APose, a: ClipContext, deg: number): void {
  const r = p.skel.at[0], h = p.skel.at[p.skel.index.LeftThigh], y = h.y - r.y, z = h.z - r.z, c = Math.cos(deg * DEG), s = Math.sin(deg * DEG);
  p.up += deg;
  p.y += (y - y * c - z * s) / a.L;
  p.z += (z - z * c + y * s) / a.L;
}
/**
 * The lips brought to a height over the ground (leg lengths), `k` of the way, the head turned `pitch` degrees from how
 * it is modelled (under 0: down). The neck goes down from the withers as far as it has to and no further, and only where
 * it is too short the forehand comes down after it. (Called after what else moves the trunk and the neck.)
 */
export function lips(p: APose, a: ClipContext, k: number, over: number, pitch: number): void {
  const s = p.skel, at = (n: string) => s.at[s.index[n]], root = s.at[0], neck = s.roles.neck, end = noses.get(s) ?? [at('Head').y, at('Head').z + 0.2], turned = (n: string) => { const q = p.turns.get(n); return q ? (-2 * Math.atan2(q.x, q.w)) / DEG : 0; }, hip = at('LeftThigh'), w = [1.35, 1, 0.8].slice(0, neck.length), sum = w.reduce((x, y) => x + y, 0), base = [turned('Chest'), ...neck.map(turned)];
  const chain = ['Chest', ...neck, 'Head'].map(at);
  /** How high the lips are with the neck bent by `b` and the forehand let down by `d` degrees. */
  const high = (b: number, d: number): number => {
    const u = p.up - d, dy = hip.y - root.y, dz = hip.z - root.z, c = Math.cos(-d * DEG), n = Math.sin(-d * DEG);
    let y = root.y + p.y * a.L + (d ? dy - dy * c - dz * n : 0), ang = u;
    const go = (from: Vector3, to: { y: number; z: number }) => { y += (to.y - from.y) * Math.cos(ang * DEG) + (to.z - from.z) * Math.sin(ang * DEG); };
    go(root, chain[0]);
    ang += base[0];
    for (let i = 1; i < chain.length; i++) { go(chain[i - 1], chain[i]); if (i < chain.length - 1) ang += base[i] - (b * w[i - 1]) / sum; }
    ang = pitch;
    go(chain[chain.length - 1], { y: end[0], z: end[1] });
    return y;
  };
  const goal = over * a.L;
  let bend = 0, d = 0;
  for (; d <= 26; d += 1) { let best = Infinity; for (let b = 0; b <= 125; b += 2.5) { const y = high(b, d); if (y < best) (best = y), (bend = b); if (y <= goal) break; } if (best <= goal) break; }
  if (d) rear(p, a, -d * k);
  neck.forEach((n, i) => p.turn(n, (bend * k * w[i]) / sum));
  const now = p.up + base.reduce((x, y) => x + y, 0) - bend * k;
  p.head({ up: k * (pitch - now) });
  p.shift('FL', { ahead: 0.14 * k + 0.006 * d * k, out: 0.006 * d * k }).shift('FR', { ahead: -0.1 * k + 0.006 * d * k, out: 0.006 * d * k });
}
/** The foreleg folded in the knee (the wrist), the shank lying back under it. */
const KNEEL = [24, 2, -92, 10], TUCKED = [-38, 122, -166, -14];
/** Down on its knees before, `k` of the way, the rump still up. */
export function kneel(p: APose, a: ClipContext, k: number, late = 0.0): void {
  const J = (n: string) => p.skel.at[p.skel.index['Left' + n]], drop = J('Hand').y - 0.03, long = J('UpperArm').z - J('Thigh').z, deg = Math.asin(clamp(drop / long, 0, 0.8)) / DEG;
  rear(p, a, -deg * k);
  for (const [id, d] of [['FL', 0], ['FR', late]] as const) { const f = smoothstep(d, 0.55 + d, k); p.leg(id, { free: f, joints: [KNEEL[0] + deg - 22, ...KNEEL.slice(1)] }); }
}
/** Lying as what has hooves lies: the forelegs folded under the breast, the hind ones to one side of the belly. */
export function couch(p: APose, k: number, free = 1): void {
  const d = smoothstep(0, 1, k);
  p.lie = Math.max(p.lie, d);
  p.sink = 0.03 * d;
  p.roll += 3 * d;
  p.leg('HL', { lay: d, ahead: 0.4 * d, out: 0.26 * d, splay: 32 * d }).leg('HR', { lay: d, ahead: 0.5 * d, out: 0.1 * d, splay: 16 * d });
  for (const [id, e] of [['FL', 0], ['FR', 1]] as const) { const l = p.legs[id], was = l.free ? l.joints : TUCKED; l.joints = TUCKED.map((v, i) => lerp(was[i] ?? 0, v + e * [6, -10, 4, 0][i], d)); l.free = Math.max(l.free, d * free); }
}
/** From standing (0) over the knees (0.4) to lying (1): down with the forehand first, up with it last. */
export function settle(p: APose, a: ClipContext, s: number): void {
  kneel(p, a, smoothstep(0, 0.42, s) * (1 - smoothstep(0.48, 0.92, s)), 0.2);
  if (s > 0.42) for (const id of ['FL', 'FR']) p.legs[id].free = 1;
  if (s > 0.42 && p.legs.FL.joints.length === 0) for (const id of ['FL', 'FR']) p.legs[id].joints = [...KNEEL];
  couch(p, smoothstep(0.45, 1, s));
}
/** A foot that takes steps: each [from, until, where to], in seconds and leg lengths ahead of where it stands at rest. */
function step(p: APose, id: string, t: number, s: [number, number, number][], high = 0.16): void {
  let at = 0, up = 0, v = 0;
  for (const [a, b, to] of s) { if (t < a) break; v = clamp((t - a) / (b - a), 0, 1); const e = v * v * (3 - 2 * v); if (v < 1) up = high * Math.sin(Math.PI * Math.pow(v, 0.8)); at = lerp(at, to, e); }
  p.shift(id, { ahead: at, up, flex: up > 0 ? (id[0] === 'F' ? 60 : 16) * (up / high) : 0 });
  if (up > 0) p.leg(id, { flat: 1 - 0.8 * Math.sin(Math.PI * v), curl: 40 * Math.sin(Math.PI * v) });
}
/**
 * The bleat: the neck stretched ahead, the mouth open and all of it trembling. `long` seconds of voice, `rate` how fast
 * it trembles, `wide` how far the jaw drops, `up` how far the nose goes up.
 */
export function bleat(p: APose, t: number, a: ClipContext, o: { long: number; rate: number; wide: number; up: number }): void {
  const k = hold(t, 0.1, 0.38, 0.3 + o.long, 0.62 + o.long), v = hold(t, 0.3, 0.42, 0.24 + o.long, 0.42 + o.long), tremble = v * Math.sin(TAU * o.rate * t);
  p.neck({ up: (0.35 * o.up - 0.4 * neckOf(a)) * k + 0.7 * tremble }).head({ up: o.up * k + 1.1 * tremble, tilt: 4 * k });
  p.jaw(o.wide * v + 0.16 * o.wide * tremble);
  // the belly pushes
  p.spine({ arch: -5 * hold(t, 0.05, 0.28, 0.3, 0.5) + 7 * hold(t, 0.35, 0.5 + 0.6 * o.long, 0.4 + o.long, 0.7 + o.long) });
  p.z += 0.045 * k;
  p.ears({ back: 12 * k + 2 * tremble, out: 6 * k });
  p.tail({ up: 10 * k * tailOf(a), wave: 12 * v, at: t * 3 });
  p.blink(0.45 * v);
}
/** The jaw goes round sideways as it grinds: `at` in rounds. */
const chew = (p: APose, at: number, much = 1): APose => p.jaw(much * (5 + 5 * Math.cos(TAU * at))).turn('Jaw', 0, 8 * much * Math.sin(TAU * at), 3 * much * Math.sin(TAU * at));

export const CAPRINE: Record<string, AnimalClip | null> = {
  // (they do not sit as a dog does)
  SitDown: null, Sit: null, StandUp: null,
  LieDown: clip('Lie down, knees first', 'rest', 2.4, false, (p, t, _u, a) => {
    carried(p, a);
    settle(p, a, keys(t, [[0.1, 0], [0.95, 0.42], [1.15, 0.45], [2.1, 1]]));
    p.neck({ up: -16 * hold(t, 0.1, 0.8, 1.2, 2.1) }).head({ up: 16 * hold(t, 0.3, 0.9, 1.3, 2.1) });
    p.ears({ back: 10 * hold(t, 0.4, 0.8, 1.6, 2) });
    p.blink(hold(t, 1.7, 1.85, 1.95, 2.15));
  }, { into: 'Lie' }),
  Lie: clip('Lie', 'rest', 6, true, (p, t, u, a) => {
    carried(p, a);
    couch(p, 1);
    p.breathe(u * 2, 1.3);
    p.neck({ left: 10 * wave(u), up: 3 * wave(u + 0.3) }).head({ left: 9 * wave(u), tilt: 4 * wave(u + 0.2) });
    p.ears({ turn: 16 * hold(t, 1.4, 1.55, 2.1, 2.4) }, 'R').ears({ back: 14 * hold(t, 3.8, 3.9, 4, 4.2) }, 'L');
    p.blink(blinks(t, 0.7, 2.9, 4.8) + 0.12);
  }),
  FallAsleep: clip('Fall asleep', 'rest', 3, false, (p, t, _u, a) => {
    carried(p, a);
    couch(p, 1);
    // the head nods, comes up once more, and is laid down
    doze(p, a, keys(t, [[0, 0], [0.7, 0.3], [1.05, 0.12], [1.5, 0.3], [2.7, 1]]));
    p.blink(keys(t, [[0, 0.1], [0.6, 0.8], [1.02, 0.3], [1.7, 1]]));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep', 'rest', 5, true, (p, t, u, a) => {
    carried(p, a);
    couch(p, 1);
    doze(p, a, 1);
    p.spine({ arch: 2.4 * wave(u) });
    p.blink(1);
    p.ears({ back: 12 * hold(t, 3, 3.05, 3.1, 3.25) }, 'L');
    p.turn('Jaw', 0, 3 * hold(t, 1, 1.2, 1.3, 1.6) * wave(t * 2));
  }),
  GetUp: clip('Get up, rump first', 'rest', 2, false, (p, t, _u, a) => {
    carried(p, a);
    settle(p, a, keys(t, [[0, 1], [0.15, 1], [0.85, 0.44], [1.05, 0.42], [1.7, 0]]));
    // a swing of the head to throw its weight ahead
    p.neck({ up: keys(t, [[0, 0], [0.3, 10], [0.75, -20], [1.3, 6], [2, 0]]) }).head({ up: keys(t, [[0, 0], [0.75, 16], [1.4, 0]]) });
    p.ears({ back: 12 * hold(t, 0.3, 0.6, 1, 1.4) });
  }, { into: 'Idle' }),

  EatStart: clip('Head down to eat', 'eat', 0.9, false, (p, t, _u, a) => (carried(p, a), lips(p, a, keys(t, [[0, 0], [0.75, 1.02], [0.9, 1]]), 0.09, -GRAZE)), { into: 'Eat' }),
  Eat: clip('Graze', 'eat', 4, true, (p, t, u, a) => {
    carried(p, a);
    lips(p, a, 1, 0.09 + 0.09 * hold(t, 2.5, 2.75, 3.3, 3.75), -GRAZE + 6 * hold(t, 2.5, 2.75, 3.3, 3.75));
    crop(p, t, u);
    p.breathe(u * 2, 0.4);
    p.tail({ wave: 12 * hold(t, 1, 1.1, 1.6, 1.9), at: t * 4 });
    p.ears({ turn: 14 * hold(t, 1, 1.2, 1.7, 2) }, 'L').ears({ back: 4 * wave(t * 1.5) }, 'R');
    p.blink(blinks(t, 0.6, 2.5));
  }),
  EatEnd: clip('Head up again, chewing', 'eat', 1, false, (p, t, _u, a) => (carried(p, a), lips(p, a, 1 - ramp(t, 0, 0.95), 0.09, -GRAZE), chew(p, t * 3, 1 - ramp(t, 0.7, 1))), { into: 'Idle' }),
  Drink: clip('Drink', 'eat', 3, true, (p, t, u, a) => {
    carried(p, a);
    lips(p, a, 1, 0.03, -GRAZE + 14);
    // (it does not lap: it sucks, and one sees it run up the neck)
    p.jaw(3 + 2 * wave(t * 2));
    p.neck({ up: 1.2 * wave(t * 2 + 0.2) }).head({ up: -1 * wave(t * 2 + 0.1) });
    p.breathe(u * 2, 0.4);
    p.ears({ back: 6 + 5 * wave(t * 2) });
    p.tail({ wave: 10 * hold(t, 1.4, 1.5, 2, 2.3), at: t * 4 });
    p.blink(blinks(t, 1.4));
  }),
  Sniff: clip('Sniff the ground', 'eat', 3, true, (p, t, u, a) => {
    carried(p, a);
    lips(p, a, 1, 0.13 + 0.04 * wave(t), -GRAZE + 12);
    p.neck({ left: 15 * wave(u) }).head({ left: 9 * wave(u + 0.06), up: 2 * wave(t * 4) });
    p.breathe(t * 2, 0.4);
    p.ears({ back: -8 });
    p.jaw(1.5 + 1.5 * wave(t * 4));
    p.tail({ wave: 8, at: t });
    p.blink(blinks(t, 1.8));
  }),
  Chew: clip('Chew the cud', 'eat', 6, true, (p, t, u, a) => {
    carried(p, a);
    lean(p, 0.7 * wave(u));
    p.breathe(u * 2, 0.8);
    const c = 1 - hold(t, 4.7, 4.85, 5.75, 5.95);
    chew(p, t * 1.5, c);
    p.head({ up: 1.4 * wave(t * 1.5 + 0.2) * c, left: 5 * wave(u + 0.1), tilt: 2.5 * wave(t * 1.5) * c }).neck({ left: 4 * wave(u) });
    // it swallows, and the next ball of grass comes up the throat
    p.neck({ up: 7 * hold(t, 4.75, 5, 5.05, 5.3) - 4 * hold(t, 5.25, 5.4, 5.45, 5.7) }).head({ up: -5 * hold(t, 4.75, 5, 5.05, 5.3) });
    p.ears({ out: 5, turn: 12 * hold(t, 2, 2.15, 2.6, 2.9) }, 'R').ears({ out: 5, back: 16 * hold(t, 3.3, 3.36, 3.4, 3.6) }, 'L');
    p.tail({ wave: 14 * hold(t, 1.1, 1.2, 1.7, 2), at: t * 4 });
    p.blink(Math.max(0.28, blinks(t, 1.3, 3.4, 5.1)));
  }),
  EatKneeling: clip('Graze on its knees', 'eat', 4, true, (p, t, u, a) => {
    carried(p, a);
    kneel(p, a, 1);
    lips(p, a, 1, 0.05 + 0.08 * hold(t, 2.5, 2.7, 3, 3.4), -22);
    p.leg('FL', { ahead: 0, out: 0 }).leg('FR', { ahead: 0, out: 0 });
    crop(p, t, u);
    p.tail({ wave: 12 * hold(t, 1, 1.1, 1.6, 1.9), at: t * 4 });
    p.ears({ back: 5 * wave(t * 1.5) }, 'L');
    p.blink(blinks(t, 0.8, 2.7));
  }),
  Suckle: clip('Drink at its mother', 'eat', 1.6, true, (p, t, u, a) => {
    carried(p, a);
    const push = hold(t, 0.7, 0.8, 0.86, 1.1);
    p.y -= 0.17;
    p.up -= 3;
    p.z += 0.08 * push;
    p.leg('F', { out: 0.09 }).leg('H', { ahead: -0.08, out: 0.05 });
    p.neck({ up: 4 + 10 * push - neckOf(a) }).head({ up: 46 + 8 * push, tilt: 7 });
    p.jaw(9 + 4 * wave(t * 5));
    p.tail({ up: 38 * tailOf(a), left: 34 * wave(t * 5) * (0.4 + 0.6 * tailOf(a)), wave: 16, at: t * 5, turns: 0.3 });
    p.hips(0, 3 * wave(t * 5));
    p.ears({ back: 14, out: 8 });
    p.blink(0.5);
    p.breathe(u, 0.6);
  }),

  Threaten: clip('Lower its head and paw', 'fight', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    p.up -= 3;
    p.y -= 0.05;
    p.neck({ up: -neckOf(a) - 30, left: 4 * wave(u) }).head({ up: -16 + 1.5 * wave(t * 5), tilt: 6 * wave(u + 0.2) });
    // a foreleg scrapes, twice
    const s = hold(t, 0.25, 0.45, 0.5, 0.75) + hold(t, 1, 1.2, 1.25, 1.5), back = hold(t, 0.45, 0.72, 0.76, 1) + hold(t, 1.2, 1.47, 1.55, 1.9);
    p.leg('FL', { up: 0.13 * s, ahead: 0.2 * s - 0.24 * back, flex: 44 * s, tip: 34 * back });
    p.x -= 0.05 * hold(t, 0, 0.3, 1.6, 2.2);
    p.shift('FR', { ahead: 0.06 });
    p.ears({ back: 30, out: 6 });
    p.tail({ up: 10 });
    p.blink(0.22);
    p.breathe(u * 3);
  }),
  Attack: clip('Butt', 'fight', 1, false, (p, t, _u, a) => {
    carried(p, a);
    const w = hold(t, 0, 0.28, 0.3, 0.42), s = hold(t, 0.32, 0.44, 0.5, 0.95), hook = keys(t, [[0.38, 0], [0.5, 1], [0.62, 0.5], [0.95, 0]]);
    p.z += -0.16 * w + 0.32 * s;
    p.y += -0.14 * w - 0.05 * s;
    p.up += -7 * w - 3 * s + 6 * hook;
    p.spine({ arch: 14 * w - 8 * s });
    // the brow goes in low, and comes up under what it has hit
    p.neck({ up: -(neckOf(a) + 34) * Math.max(w, s) + 26 * hook }).head({ up: -30 * Math.max(w, s * 0.9) + 34 * hook });
    p.leg('FL', { ahead: 0.36 * s, up: 0.12 * hold(t, 0.3, 0.38, 0.38, 0.46), flex: 40 * hold(t, 0.3, 0.38, 0.38, 0.46) });
    p.leg('FR', { ahead: 0.22 * s, up: 0.1 * hold(t, 0.34, 0.42, 0.42, 0.5) });
    p.leg('H', { tip: 24 * s });
    p.ears({ back: 34 * Math.max(w, s) });
    p.tail({ up: 16 * s });
    p.blink(hold(t, 0.4, 0.45, 0.5, 0.62));
  }, { marks: { butt: 0.46 } }),
  ButtHeads: clip('Run up and butt heads', 'tricks', 3, false, (p, t, _u, a) => {
    carried(p, a);
    // two steps back, a crouch, a leap in, the crack of the horns, and a dazed walk home
    p.z += keys(t, [[0, 0], [0.12, 0.02], [0.72, -0.64], [0.96, -0.74], [1.2, -0.12], [1.44, 0.84], [1.52, 0.7], [1.8, 0.64], [2.1, 0.5], [2.75, 0], [3, 0]]);
    const crouch = hold(t, 0.72, 0.95, 1, 1.14), fly = hold(t, 1.1, 1.24, 1.32, 1.45), hit = t < 1.44 ? 0 : ring(t - 1.44, 3.2, 0.6), down1 = hold(t, 0.85, 1.12, 1.5, 1.8);
    p.y += -0.14 * crouch + 0.16 * fly - 0.07 * hold(t, 1.43, 1.5, 1.55, 1.8);
    p.up += -6 * crouch + 12 * hold(t, 1.04, 1.16, 1.18, 1.34) - 7 * hold(t, 1.3, 1.42, 1.5, 1.75);
    p.spine({ arch: 15 * crouch - 12 * hold(t, 1.1, 1.22, 1.26, 1.4) + 12 * hold(t, 1.4, 1.47, 1.52, 1.8) });
    for (const [id, s] of [['FL', [[0.12, 0.4, -0.64], [1.02, 1.43, 1], [1.95, 2.2, 0.42], [2.45, 2.7, 0]]], ['FR', [[0.38, 0.66, -0.67], [1.06, 1.46, 0.92], [2.18, 2.44, 0.08], [2.68, 2.88, 0]]], ['HR', [[0.14, 0.42, -0.6], [1.12, 1.38, 0.6], [2.0, 2.26, 0.3], [2.5, 2.74, 0]]], ['HL', [[0.4, 0.68, -0.66], [1.15, 1.4, 0.52], [2.24, 2.5, 0]]]] as [string, [number, number, number][]][]) step(p, id, t, s, t > 0.9 && t < 1.5 ? (id[0] === 'F' ? 0.58 : 0.3) : 0.12);
    p.neck({ up: -(neckOf(a) + 24) * down1 + 9 * hit, left: 5 * hit }).head({ up: -34 * down1 + 18 * hit, tilt: 13 * hit * smoothstep(1.44, 1.6, t) });
    p.neck({ up: -8 * hold(t, 1.7, 2, 2.4, 2.9) }).head({ tilt: 9 * hold(t, 1.7, 1.9, 2.5, 2.9) * wave(t * 1.6) });
    p.ears({ back: 34 * down1, out: 16 * hold(t, 1.5, 1.7, 2.4, 2.9) });
    p.tail({ up: 18 * down1 });
    p.blink(Math.max(hold(t, 1.4, 1.44, 1.56, 1.72), blinks(t, 2, 2.3), 0.35 * hold(t, 1.6, 1.8, 2.4, 2.8)));
  }, { marks: { leap: 1.1, clash: 1.44 } }),
  Stamp: clip('Stamp its foot', 'feel', 1.8, false, (p, t, _u, a) => {
    carried(p, a);
    // up slowly, down all at once, twice
    const up = hold(t, 0.12, 0.5, 0.56, 0.64) + 0.7 * hold(t, 0.8, 1.05, 1.1, 1.17), k = hold(t, 0, 0.3, 1.3, 1.75), jolt = t > 0.63 ? ring(t - 0.63, 5, 0.25) : 0, j2 = t > 1.165 ? ring(t - 1.165, 5, 0.25) : 0;
    p.leg('FL', { up: 0.3 * up, ahead: 0.1 * up, flex: 78 * up, flat: 1 - 0.7 * up });
    p.x -= 0.05 * k;
    p.y -= 0.018 * (jolt + j2);
    p.neck({ up: 14 * k }).head({ up: -8 * k - 5 * (jolt + j2) });
    p.up += 2.5 * k;
    p.ears({ back: -14 * k });
    p.tail({ up: 18 * k });
    p.breathe(t, 0.6);
  }, { marks: { stamp: 0.63, again: 1.165 } }),
  ScratchWithHorn: clip('Scratch its back', 'tricks', 3.4, false, (p, t, _u, a) => {
    carried(p, a);
    // the nose goes up and over its shoulder, and what stands on its head is drawn up and down the back
    const k = hold(t, 0.1, 0.8, 2.6, 3.3), rub = hold(t, 0.7, 0.95, 2.35, 2.65), r = rub * wave(t * 2.6);
    p.spine({ left: 16 * k, arch: -8 * k });
    // (without horns it nibbles at its flank instead)
    if (a.options.horns === 'none') p.neck({ left: 96 * k + 3 * r, up: (-16 - neckOf(a)) * k + 3 * r }).head({ left: 34 * k, up: -8 * k + 5 * r, tilt: -14 * k }).jaw(rub * (5 + 4 * wave(t * 5)));
    else p.neck({ left: 36 * k + 4 * r, up: (30 - neckOf(a)) * k + 7 * r }).head({ left: 14 * k, up: 50 * k + 13 * r, tilt: 24 * k }).jaw(4 * rub);
    lean(p, -0.9 * k);
    p.hips(0, 0, 3 * r);
    p.leg('HL', { out: 0.06 * k }).leg('FR', { out: 0.06 * k, ahead: 0.08 * k });
    p.ears({ back: 12 * k, out: 14 * k });
    p.tail({ up: 10 * k, left: 12 * r, wave: 10 * rub, at: t * 3 });
    p.blink(0.75 * hold(t, 0.9, 1.2, 2.2, 2.6));
  }),
  // (a chest this deep on legs this short: the forefeet are drawn up higher over the thing it leaps)
  Jump: { ...QUADRUPED.Jump, fn: (p, t, u, a) => { QUADRUPED.Jump.fn(p, t, u, a); p.shift('F', { up: 0.22 * hold(t, 0.34, 0.45, 0.52, 0.68) }); p.tail({ up: 20 * hold(t, 0.4, 0.6, 0.7, 1) * tailOf(a) }); } },
  Pronk: clip('Leap off all fours', 'move', 0.78, true, (p, t, _u, a) => {
    carried(p, a, 1);
    // straight up on four stiff legs: as high as the time in the air makes it, and a small one is sooner down again
    const T = clamp(0.52 * Math.sqrt(a.leg / 0.34), 0.36, 0.52), up = 0.13, v = clamp((t - up) / T, 0, 1), high = (9.81 * T * T) / 8 / a.leg, rise = 4 * v * (1 - v) * high, air = hold(t, up - 0.01, up + 0.06, up + T - 0.05, up + T), land = t > up + T ? Math.sin(Math.PI * (t - up - T) / (0.78 - T)) : t < up ? Math.sin(Math.PI * (t + 0.78 - up - T) / (0.78 - T)) : 0;
    p.y += rise - 0.17 * land;
    p.up += 7 * hold(t, up, up + 0.12, up + 0.16, up + T * 0.6) - 7 * hold(t, up + T * 0.45, up + T * 0.75, up + T * 0.8, up + T);
    p.spine({ arch: 10 * land + 8 * air });
    // (on the ground a foot goes back as fast as the body goes on)
    const g = t < up ? (t + 0.78 - up - T) / (0.78 - T) : t > up + T ? (t - up - T) / (0.78 - T) : 0, far = 1.4 * (0.78 - T), ahead = t >= up && t <= up + T ? lerp(-far / 2, far / 2, smoothstep(0.1, 0.9, v)) : lerp(far / 2, -far / 2, g);
    p.leg('*', { up: rise, ahead, flat: 1 - air, curl: 14 * air });
    p.neck({ up: 14 * air - 4 * land }).level(0.6);
    p.head({ tilt: 5 * wave(v) });
    p.tail({ up: (34 * air + 10) * tailOf(a), curl: 20 * air * tailOf(a) });
    p.ears({ back: -10 * air + 22 * hold(t, up + T * 0.4, up + T * 0.7, up + T, 0.76), out: 10 * land });
  }, { speed: 1.4, tempo: false, marks: { leap: 0.13, land: 0.65 } }),
};
/** How far the head is turned down where it grazes: the face stands steep, not upright. */
const GRAZE = 24;
/** Grass torn off and ground on the way to the next bite. */
function crop(p: APose, t: number, u: number): void {
  const pull = hold(t % 1, 0.1, 0.2, 0.26, 0.4);
  chew(p, t * 2, 1.1);
  p.neck({ left: 12 * wave(u) }).head({ left: 5 * wave(u + 0.1) - 4 * pull, up: -5 * pull });
}
/** The head laid back along its flank, as the flock sleeps. */
function doze(p: APose, a: ClipContext, k: number): void {
  const w = a.options.coat === 'hair' ? 0 : Math.min(1, a.body.wool ?? 0);
  p.neck({ left: (118 - 24 * w) * k, up: -46 * k }).head({ left: (44 - 6 * w) * k, up: (-4 + 6 * w) * k, tilt: (-10 - 14 * w) * k });
  p.spine({ left: 14 * k });
  p.ears({ back: 10 * k, out: 14 * k });
}

// ---- what they wear --------------------------------------------------------------------------------------------------------------------------------
const leather = (color: string) => ({ kind: 'leather' as const, color }), metal = (color: string) => ({ kind: 'metal' as const, color }), cloth = (color: string) => ({ kind: 'cloth' as const, color }), knit = (color: string) => ({ kind: 'knit' as const, color }), felt = (color: string) => ({ kind: 'felt' as const, color });
type Skinned = Skin | ((p: Vector3) => Skin);
/** Two ways across a normal: the level one, and the one that goes up. */
const across = (n: Vector3): [Vector3, Vector3] => { const x = new Vector3(0, 1, 0).cross(n); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); x.normalize(); return [x, n.clone().cross(x).normalize()]; };
/** Round a thin part of the body, measured from its inside; what lies further off than `most` middling half widths belongs to something else. */
function loop(k: Kit, c: Vector3, n: Vector3, cols: number, off: number, most = 1.35): { p: Vector3; n: Vector3 }[] {
  const [x, y] = across(n.clone().normalize()), q = Array.from({ length: cols }, (_, i) => { const a = (i / cols) * TAU, d = y.clone().multiplyScalar(Math.cos(a)).addScaledVector(x, Math.sin(a)), h = k.flesh.hit(c, d, 0.4); return { d, l: h ? h.distanceTo(c) : 0.4 }; }), mid = q.map((e) => e.l).sort((a, b) => a - b)[Math.floor(cols / 2)], l = q.map((e) => Math.min(e.l, mid * most));
  return q.map((e, i) => ({ p: c.clone().addScaledVector(e.d, Math.max(l[i], (l[i] + l[(i + 1) % cols] + l[(i + cols - 1) % cols]) / 3) + off), n: e.d }));
}
/** The middle line of the trunk over the back: `a` and `b` how far along, 0 the hips and 1 the withers; under 0 it goes on over the rump. */
function spineLine(k: Kit, a: number, b: number, n = 8): V3[] {
  const h = v3(k.j('Hips')).add(new Vector3(0, -0.045, 0)), s = v3(k.j('Chest')).add(new Vector3(0, -0.035, 0)), end = k.flesh.hit(h, [0, 0, -1], 0.6, true), low = end ? end.z + 0.035 : h.z;
  return Array.from({ length: n }, (_, i) => { const f = lerp(a, b, i / (n - 1)), z = Math.max(low + 0.004 * i, lerp(h.z, s.z, f)), y = lerp(h.y, s.y, clamp(f, 0, 1)), t = k.flesh.hit([0, y, z], [0, 1, 0], 0.6, true), u = k.flesh.hit([0, y, z], [0, -1, 0], 0.6, true); return [0, t && u ? t.y * 0.55 + u.y * 0.45 : y, z] as V3; });
}
/** A thin strap from one side of the crown to the other, under the jaw and not round the neck behind it. */
function chin(k: Kit, ch: string, wide: number, thick: number): void {
  const { h, hs } = frames.get(k.skel)!, n = v3(h(0, 0.42, 1)).sub(v3(h(0, 0, 0))).normalize(), q = loop(k, v3(h(0, 0.008, 0.074)), n, 40, thick * 0.6, 1.5).filter((_, i) => i > 3 && i < 37);
  sweep(k.sink(ch), q.map((e) => e.p), () => [wide, thick], k.on('Head'), { cols: 6, caps: true, up: n });
  const low = q[16];
  k.bead(ch, low.p.clone().addScaledVector(low.n, thick), [0.0065 * hs, 0.0075 * hs, 0.0065 * hs], k.on('Head'), { rows: 5, cols: 8 });
}
/** A bow of ribbon: tied at a point, seen from the side `n`, its loops along `x`. `ends` how long the ends are, in sizes. */
function bow(k: Kit, ch: string, at: Vector3, n: Vector3, x: Vector3, size: number, skin: Skinned, ends = 1.1): void {
  const y = n.clone().cross(x).normalize(), s = k.sink(ch), w = size * 0.27, th = size * 0.03;
  if (y.y < 0) y.negate();
  for (const g of [1, -1]) {
    const P = (a: number, b: number, c: number) => at.clone().addScaledVector(x, a * g * size).addScaledVector(n, b * size).addScaledVector(y, c * size), run = (p: Vector3[], m: number) => { const c = curve(p); return Array.from({ length: m + 1 }, (_, i) => c(i / m)); };
    sweep(s, run([P(0.02, 0.14, 0), P(0.4, 0.34, 0.08), P(0.86, 0.34, 0.14), P(1, 0.2, 0.14), P(0.82, 0.08, 0.1), P(0.4, 0.05, 0.04), P(0.02, 0.05, 0)], 16), (f) => [w * (0.36 + 0.64 * Math.pow(Math.sin(Math.PI * clamp(f, 0.02, 0.98)), 0.7)), th], skin, { cols: 6, caps: true, up: y });
    if (ends > 0) sweep(s, run([P(0.02, 0.1, 0), P(0.24, 0.16, -0.32 * ends), P(0.34, 0.08, -0.66 * ends), P(0.5, 0.16, -ends)], 10), (f) => [th, w * (0.4 + 0.5 * Math.min(1, f * 2.5))], skin, { cols: 6, caps: true, up: n });
  }
  ball(s, facing(at.clone().addScaledVector(n, size * 0.13), n, [size * 0.17, size * 0.22, size * 0.14]), skin, { rows: 6, cols: 8 });
}
/** A meadow flower: petals round a knob, facing `n`. */
function flower(k: Kit, petal: string, heart: string, at: Vector3, n: Vector3, r: number, skin: Skin, m = 6): void {
  const [x, y] = across(n);
  for (let i = 0; i < m; i++) { const q = (i / m) * TAU + r * 90, d = x.clone().multiplyScalar(Math.cos(q)).addScaledVector(y, Math.sin(q)); k.lock(at.clone().addScaledVector(d, r * 0.1), d.clone().addScaledVector(n, 0.28), { len: r * 0.95, wide: (r * 2.1) / m, thick: 0.28, belly: 0.66, points: 3, flat: n.clone().cross(d), skin, sink: petal }); }
  ball(k.sink(heart), facing(at.clone().addScaledVector(n, r * 0.13), n, [r * 0.3, r * 0.3, r * 0.2]), skin, { rows: 5, cols: 8 });
}
function tassel(k: Kit, ch: string, at: Vector3, len: number, skin: Skin, n = 7): void {
  k.bead(ch, at, len * 0.2, skin, { rows: 5, cols: 7 });
  for (let i = 0; i < n; i++) k.lock(at, new Vector3(Math.cos(i * 2.4) * 0.3, -1, Math.sin(i * 2.4) * 0.3), { len, wide: len * 0.12, thick: 0.8, belly: 0.75, points: 3, skin, sink: ch });
}
const pompon = (k: Kit, ch: string, at: Vector3, r: number, skin: Skin, seed = 0) => k.bead(ch, at, r, skin, { rows: 7, cols: 10, warp: (p) => { const v = 1 + 0.16 * Math.sin(p.x * 9 + seed) * Math.sin(p.y * 9 + seed * 2) + 0.12 * Math.sin(p.z * 11 + seed); p.multiplyScalar(v); } });
/** The points of a strap or a cloth `f` round it, turned out a little. */
const round2 = (out: { p: Vector3; n: Vector3 }[], f: number) => out[((Math.round(f * out.length) % out.length) + out.length) % out.length];

registerWear(
  {
    id: 'sheep-bell', label: 'Sheep bell', about: 'A beaten bell with its clapper on a stitched strap.', slot: 'neck', for: ['sheep', 'goat'],
    channels: { strap: leather('#6b3d24'), stitch: cloth('#e3c68c'), metal: metal('#c9a24e'), clapper: metal('#5d564c') },
    build(k) {
      const a = k.need('neck'), r = Math.min(a.r, 0.085), w = r * 0.5, t = 0.0055 + r * 0.03, out = k.strap('strap', a.at, a.ahead, { wide: w, thick: t, cols: 36, skin: k.skinAt }), low = round2(out, 0.5), side = round2(out, 0.17), sk = k.skinAt(low.p);
      for (const q of out) for (const s of [-1, 1]) k.bead('stitch', q.p.clone().addScaledVector(a.ahead, s * w * 0.36), w * 0.055, k.skinAt(q.p), { rows: 3, cols: 5 });
      // the buckle, its pin, and the loose end of the strap through a keeper
      const along = new Vector3().crossVectors(a.ahead, side.n).normalize(), b = { p: side.p.clone().addScaledVector(side.n, t * 0.4), n: side.n };
      buckle(k, 'metal', b, w * 1.12, along);
      k.cord('metal', [b.p.clone().addScaledVector(along, -w * 0.55), b.p.clone().addScaledVector(side.n, t * 0.6), b.p.clone().addScaledVector(along, w * 0.55)], w * 0.075, k.skinAt(b.p), { cols: 6 });
      const keep2 = round2(out, 0.25);
      k.cord('strap', [-1, 0, 1].map((s) => keep2.p.clone().addScaledVector(a.ahead, s * w * 0.56).addScaledVector(keep2.n, t * (s ? 0.1 : 0.7))), [t * 0.45, w * 0.13], k.skinAt(keep2.p), { cols: 6, up: keep2.n });
      // the bell hangs from a loop: a mouth that flares, a rib round it, a shoulder
      const top = low.p.clone().addScaledVector(low.n, t * 0.6), R = r * 0.5, m = new Matrix4().makeTranslation(top.x, top.y - R * 2.32, top.z + R * 0.25);
      lathe(k.sink('metal'), turned(([[0.001, 1.98], [0.34, 1.96], [0.55, 1.82], [0.64, 1.55], [0.7, 1.05], [0.78, 0.62], [0.84, 0.58], [0.84, 0.5], [0.8, 0.46], [0.9, 0.2], [1.04, 0], [1.02, -0.05], [0.93, 0], [0.76, 0.3], [0.5, 1.5], [0.001, 1.7]] as [number, number][]).map(([x, y]) => [x * R, y * R])), m, sk, { cols: 20 });
      k.cord('metal', Array.from({ length: 9 }, (_, i) => { const q = (i / 8) * TAU; return new Vector3(top.x + Math.sin(q) * R * 0.3, top.y - R * 0.12 + Math.cos(q) * R * 0.32, top.z + R * 0.25); }), R * 0.075, sk, { cols: 6 });
      k.cord('clapper', [[top.x, top.y - R * 0.9, top.z + R * 0.25], [top.x, top.y - R * 2.2, top.z + R * 0.25]], R * 0.07, sk, { cols: 5 });
      k.bead('clapper', [top.x, top.y - R * 2.36, top.z + R * 0.25], [R * 0.24, R * 0.28, R * 0.24], sk, { rows: 6, cols: 9 });
    },
  },
  {
    id: 'sheep-wreath', label: 'Flower wreath', about: 'Daisies, poppies and cornflowers wound round the brow.', slot: 'head', for: ['sheep', 'goat'],
    channels: { stem: { kind: 'braid', color: '#5f7a3a' }, leaf: cloth('#6f9440'), daisy: cloth('#f6f1e2'), poppy: cloth('#d8412f'), corn: cloth('#5573c8'), heart: knit('#eab832') },
    build(k) {
      const { h, hs } = frames.get(k.skel)!, sk = k.on('Head'), n = new Vector3(0, 1, 0.08).normalize(), ring = loop(k, v3(h(0, 0.056, 0.036)), n, 26, 0.006 * hs, 1.3);
      sweep(k.sink('stem'), ring.map((q) => q.p), 0.0075 * hs, sk, { closed: true, cols: 7 });
      ring.forEach((q, i) => {
        const up = q.n.clone().addScaledVector(n, 0.55).normalize(), p = q.p.clone().addScaledVector(up, 0.006 * hs).addScaledVector(n, (hash(i * 3) - 0.4) * 0.012 * hs);
        for (const d of [-1, 1]) k.lock(q.p, new Vector3().crossVectors(n, q.n).multiplyScalar(d).addScaledVector(q.n, 0.7).addScaledVector(n, 0.7 * (hash(i * 5 + d) - 0.35)), { len: (0.026 + 0.012 * hash(i + d)) * hs, wide: 0.0068 * hs, thick: 0.25, belly: 0.45, points: 3, flat: n, skin: sk, sink: 'leaf' });
        if (i % 2 === 0) flower(k, ['daisy', 'poppy', 'daisy', 'corn'][(i / 2) % 4], 'heart', p, up, (0.0185 + 0.006 * hash(i * 7)) * hs, sk, (i / 2) % 4 === 1 ? 5 : 8);
      });
    },
  },
  {
    id: 'sheep-scarf', label: 'Knitted scarf', about: 'Two turns round the neck and two fringed ends, knitted out of its own wool.', slot: 'neck', for: ['sheep', 'goat'],
    channels: { knit: knit('#b8473a'), stripe: knit('#f0e2c0') },
    build(k) {
      const a = k.need('neck'), th = 0.011 + a.r * 0.07, w = a.r * 0.3 + 0.012, turnTo = (d: number) => a.ahead.clone().applyAxisAngle(new Vector3(1, 0, 0), d * DEG);
      const at = a.at.clone().addScaledVector(a.ahead, -w * 0.4), wrap = (ch: string, c: Vector3, tilt: number, off: number, wide: number, roll: number) => { const z = turnTo(tilt), q = loop(k, c, z, 30, off); sweep(k.sink(ch), q.map((e) => e.p), () => [wide, roll], k.skinAt, { closed: true, cols: 10, up: z }); return q; };
      wrap('knit', at.clone().addScaledVector(a.ahead, w * 0.62), -9, th * 0.5, w * 0.62, th);
      const under = wrap('knit', at.clone().addScaledVector(a.ahead, -w * 0.5), 9, th * 0.75, w * 0.62, th * 1.05);
      // the ends come out from under it on the left of the breast, one longer than the other
      for (const [f, long, seed] of [[0.4, 1, 1], [0.47, 0.72, 2]] as const) {
        const s = round2(under, f), L = (0.16 + a.r * 0.6) * long, m = 16, pts: Vector3[] = [s.p.clone()];
        for (let i = 1; i <= m; i++) { const v = i / m, last = pts[i - 1], q = last.clone().add(new Vector3((seed === 1 ? 0.05 : -0.02) * L / m, -L / m, 0)), on = k.flesh.onto(q), o = on.p.addScaledVector(on.n, th * (seed === 1 ? 1.5 : 1.1) * (0.6 + 0.4 * v)); pts.push(new Vector3(q.x, q.y, Math.max(o.z, last.z - (0.35 * L) / m))); }
        const c = curve(pts), up = new Vector3(0.25, 0.1, 1).normalize(), piece = (ch: string, f0: number, f1: number, fat = 1) => sweep(k.sink(ch), Array.from({ length: 7 }, (_, i) => c(lerp(f0, f1, i / 6))), () => [th * 0.62 * fat, w * 0.72 * fat], k.skinAt, { cols: 9, caps: true, up });
        piece('knit', 0, 0.62); piece('stripe', 0.61, 0.71, 1.02); piece('knit', 0.7, 0.8); piece('stripe', 0.79, 0.89, 1.02); piece('knit', 0.88, 1);
        const e = c(0.99), sk = k.skinAt(e), x = new Vector3(0, -1, 0).cross(up).normalize();
        for (let i = 0; i < 7; i++) k.lock(e.clone().addScaledVector(x, (i / 3 - 1) * w * 0.64), [0.06 * (i - 3) * 0.3, -1, 0.05 * Math.sin(i * 5)], { len: w * (0.85 + 0.25 * hash(i + seed)), wide: w * 0.1, thick: 0.9, belly: 0.7, points: 3, skin: sk, sink: i % 2 ? 'stripe' : 'knit' });
      }
    },
  },
  {
    id: 'sheep-legwarmers', label: 'Leg warmers', about: 'Ribbed, a little too long, and sliding down on all four legs.', slot: 'feet', for: ['sheep', 'goat'],
    channels: { knit: knit('#d9843b'), cuff: knit('#f0e2c0') },
    build(k) {
      k.sides((_s, side) => {
        for (const [a, b] of [['Hand', 'Paw'], ['Foot', 'Toe']]) {
          const p = v3(k.j(side + a)), q = v3(k.j(side + b)), m = p.clone().lerp(q, 0.5), h = k.flesh.hit(m, [1, 0, 0], 0.2), r = (h ? Math.abs(h.x - m.x) : 0.016) + 0.0055, sk = k.on(side + a), n = 22, at = (v: number) => p.clone().lerp(q, lerp(0.13, 0.86, v)), up = new Vector3(1, 0, 0);
          // it lies in folds, more of them the further down
          const fold = (v: number) => r * (1.02 + 0.12 * v + 0.42 * Math.pow(Math.abs(Math.sin(Math.PI * 4 * Math.pow(v, 0.75))), 0.6) * (0.3 + 0.7 * v));
          sweep(k.sink('knit'), Array.from({ length: n + 1 }, (_, i) => at(i / n)), fold, sk, { cols: 12, up });
          for (const v of [0, 1]) for (const d of [0, 0.055]) { const c = at(v ? 1 - d : d), t = q.clone().sub(p).normalize(), [x, y] = across(t); sweep(k.sink('cuff'), Array.from({ length: 14 }, (_, i) => { const e = (i / 14) * TAU; return c.clone().addScaledVector(x, Math.cos(e) * r * 1.16).addScaledVector(y, Math.sin(e) * r * 1.16); }), r * 0.3, sk, { closed: true, cols: 6, up: t }); }
        }
      });
    },
  },
  {
    id: 'sheep-wolfmask', label: 'Wolf mask', about: 'A felt wolf\'s face on an elastic. It fools nobody.', slot: 'face', for: ['sheep'],
    channels: { felt: felt('#7b7f88'), pale: felt('#d8d4c8'), hem: cloth('#3f424b'), eye: { kind: 'plastic', color: '#f0c03a' }, dark: { kind: 'rubber', color: '#241f22' }, tooth: { kind: 'plastic', color: '#f7f1df' }, cord: { kind: 'braid', color: '#3f424b' } },
    build(k) {
      const { h, hs, reach } = frames.get(k.skel)!, sk = k.on('Head'), d3 = (x: number, y: number, z: number) => v3(h(x, y, z)).sub(v3(h(0, 0, 0))).normalize(), cols = 14, e = 0.09, grid: { p: Vector3; n: Vector3 }[][] = [];
      // over the bridge of the nose from the brow to the lips, cut out for its own eyes
      const most = (z: number) => 82 - 47 * Math.exp(-(((z - e) / 0.03) ** 2)) - 26 * smoothstep(0.07, 0.04, z);
      for (let i = 0; i <= 15; i++) {
        const z = lerp(0.048, 0.226, i / 15), c = v3(h(0, 0.012 * smoothstep(0.12, 0.16, z), reach(z)));
        grid.push(Array.from({ length: cols + 1 }, (_, j) => { const q = lerp(most(z), -most(z), j / cols) * DEG, d = d3(Math.sin(q), Math.cos(q), 0), p = k.flesh.hit(c, d, 0.3) ?? c.clone().addScaledVector(d, 0.03 * hs); return { p: p.addScaledVector(d, (0.006 + 0.005 * Math.exp(-((q / 0.35) ** 2))) * hs), n: d }; }));
      }
      // (and down over the end of the nose)
      for (const f of [0.45, 0.85, 1.25]) { const c = v3(h(0, 0.012, reach(0.222))); grid.push(Array.from({ length: cols + 1 }, (_, j) => { const q = lerp(66, -66, j / cols) * DEG, d = d3(Math.sin(q), Math.cos(q), f), p = k.flesh.hit(c, d, 0.3) ?? c.clone().addScaledVector(d, 0.03 * hs); return { p: p.addScaledVector(d, 0.008 * hs), n: d }; })); }
      const rows = grid.length - 1, put = (lift: number, sign: number) => { const P = new Float32Array((rows + 1) * (cols + 1) * 3), H = new Float32Array(P.length); grid.forEach((r, i) => r.forEach((q, j) => { const p = q.p.clone().addScaledVector(q.n, lift), m = (i * (cols + 1) + j) * 3; P.set([p.x, p.y, p.z], m); H.set([q.n.x * sign, q.n.y * sign, q.n.z * sign], m); })); addGrid(k.sink('felt'), rows + 1, cols + 1, P, () => sk, { hint: H }); };
      put(0.003 * hs, 1); put(0, -1);
      const edge2 = [...grid.map((r) => r[0]), ...grid[rows].slice(1), ...grid.slice(0, -1).reverse().map((r) => r[cols]), ...grid[0].slice(1, -1).reverse()];
      sweep(k.sink('hem'), edge2.map((q) => q.p.clone().addScaledVector(q.n, 0.0015 * hs)), 0.0027 * hs, sk, { closed: true, cols: 6 });
      const on = (z: number, deg: number, off = 0) => { const c = v3(h(0, 0.012 * smoothstep(0.12, 0.16, z), reach(z))), d = d3(Math.sin(deg * DEG), Math.cos(deg * DEG), 0), p = k.flesh.hit(c, d, 0.3)!; return { p: p.addScaledVector(d, (0.009 + 0.005 * Math.exp(-(((deg * DEG) / 0.35) ** 2)) + off) * hs), n: d }; };
      for (const s of [1, -1]) {
        // a grim yellow eye beside the bridge, under a brow
        const q = on(0.118, 27 * s), way = d3(0.75 * s, 0, -1);
        ball(k.sink('dark'), facing(q.p, q.n, [0.0135 * hs, 0.0115 * hs, 0.0025 * hs]), sk, { rows: 6, cols: 12 });
        ball(k.sink('eye'), facing(q.p.clone().addScaledVector(q.n, 0.0012 * hs), q.n, [0.0105 * hs, 0.0085 * hs, 0.0035 * hs]), sk, { rows: 6, cols: 12 });
        ball(k.sink('dark'), facing(q.p.clone().addScaledVector(q.n, 0.0042 * hs), q.n, [0.003 * hs, 0.0062 * hs, 0.0014 * hs]), sk, { rows: 4, cols: 8 });
        k.lock(on(0.122, 6 * s, 0.003).p, way, { len: 0.044 * hs, wide: 0.0075 * hs, thick: 0.5, belly: 0.5, flat: q.n.clone().cross(way), skin: sk, sink: 'dark' });
        // the pale cheek with its ruff, and the teeth
        for (let i = 0; i < 6; i++) { const z = 0.122 + 0.012 * i, c = on(z, 62 * s, -0.001); k.lock(c.p, d3(0.35 * s, -0.55, -1), { len: (0.042 - 0.003 * i) * hs, wide: 0.0085 * hs, thick: 0.3, belly: 0.4, points: 4, flat: c.n.clone().cross(d3(0, 0, -1)), skin: sk, sink: 'pale' }); }
        for (let i = 0; i < 5; i++) { const c = on(0.172 + 0.0145 * i, 80 * s, -0.002), big = i === 3 ? 0.02 : 0.0115; k.spike('tooth', [c.p, c.p.clone().addScaledVector(d3(0.05 * s, -1, 0.1), big * hs)], 0.0046 * hs, sk, { tip: 0.05, cols: 7, steps: 4 }); }
        // ears that stand, one of them bent
        const r = on(0.066, 36 * s, -0.006).p, u = new Vector3(0.3 * s, 1, 0.12).normalize(), bent = s < 0, tip = r.clone().addScaledVector(u, 0.088 * hs).add(new Vector3(0, bent ? -0.02 * hs : 0, bent ? 0.028 * hs : 0));
        k.spike('felt', [r, r.clone().addScaledVector(u, 0.046 * hs), tip], 0.024 * hs, sk, { tip: 0.05, flat: 0.32, up: new Vector3(0, 0, 1), cols: 12, steps: 10 });
        const f = new Vector3(0, 0, 0.0052 * hs);
        k.spike('pale', [r.clone().add(f).addScaledVector(u, 0.012 * hs), r.clone().add(f).addScaledVector(u, 0.042 * hs), tip.clone().add(f).lerp(r, 0.18)], 0.0125 * hs, sk, { tip: 0.05, flat: 0.32, up: new Vector3(0, 0, 1), cols: 10, steps: 8 });
      }
      const nose = grid[rows - 1][cols / 2];
      ball(k.sink('dark'), facing(nose.p, nose.n, [0.019 * hs, 0.0145 * hs, 0.0115 * hs]), sk, { rows: 8, cols: 12 });
      chin(k, 'cord', 0.003 * hs, 0.0024 * hs);
    },
  },
  {
    id: 'sheep-wolfpelt', label: 'Wolf\'s clothing', about: 'A shaggy grey pelt with paws, a brush and a head with buttons for eyes, tied on over the wool.', slot: 'body', for: ['sheep'],
    channels: { hide: { kind: 'fur', color: '#777982' }, fur: { kind: 'fur', color: '#92949c' }, pale: { kind: 'fur', color: '#d3cdbf' }, button: { kind: 'plastic', color: '#e2ad35' }, dark: { kind: 'rubber', color: '#2a2529' }, cord: { kind: 'braid', color: '#8a5a34' }, claw: { kind: 'plastic', color: '#efe6cf' } },
    build(k) {
      const g = k.need('girth'), t = g.r * 0.05, rows = 18, cols = 24, u = Math.min(g.r, 0.16) / 0.15, out = k.cover('hide', spineLine(k, -0.32, 1.1, 10), { reach: (f, s) => g.r * (1.35 + 0.16 * Math.sin(f * 17 + s) + 0.12 * Math.sin(f * 31) + 0.35 * Math.max(smoothstep(0.75, 1, f), smoothstep(0.2, 0, f))), off: t * 0.5, thick: t, rows, cols }), mid = cols / 2;
      out.forEach((r, i) => r.forEach((p, j) => {
        const on = k.flesh.onto(p, true), v = Math.abs(j - mid) / mid, s = Math.sign(j - mid) * -1, id = hash(i * 31 + j), way = new Vector3(s * 0.55 * v, -0.95 * v - 0.05, -0.75 + 0.4 * v);
        k.lock(p.clone().addScaledVector(on.n, -0.004), way.addScaledVector(on.n, 0.22), { len: (0.05 + 0.03 * id) * u, wide: 0.0155 * u, thick: 0.35, droop: 0.15, points: 3, flat: on.n.clone().cross(way), skin: k.trunkAt(p), sink: v > 0.8 ? 'pale' : id > 0.72 ? 'hide' : 'fur' });
      }));
      // the four paws hang down at its corners
      for (const s of [1, -1]) for (const front of [1, 0]) {
        const j = s > 0 ? 1 : cols - 1, a = out[front ? rows - 2 : 2][j], sk = k.trunkAt(a), L = 0.115 * u, x = s * 0.012, pts = [a.clone().add(new Vector3(-x * 0.6, 0.03, 0)), a.clone().add(new Vector3(x, -L * 0.45, 0)), a.clone().add(new Vector3(x * 1.4, -L, 0.004))];
        sweep(k.sink('fur'), Array.from({ length: 9 }, (_, i) => curve(pts)(i / 8)), (f) => [0.0105 * u, (0.03 - 0.009 * f) * u], sk, { cols: 9, caps: true, up: new Vector3(1, 0, 0) });
        const e = pts[2].clone().add(new Vector3(x * 0.3, -0.008, 0.006));
        k.bead('pale', e, [0.015 * u, 0.019 * u, 0.026 * u], sk, { rows: 7, cols: 10 });
        for (const d of [-1, 0, 1]) k.spike('claw', [e.clone().add(new Vector3(s * 0.006, -0.012 * u, d * 0.0135 * u)), e.clone().add(new Vector3(s * 0.01, -0.034 * u, d * 0.0165 * u))], 0.0042 * u, sk, { tip: 0.1, cols: 6, steps: 4 });
      }
      // the brush over the rump
      const r0 = out[0][mid], sh = k.on('Hips'), tl = curve([r0.clone().add(new Vector3(0, 0.012, 0.03)), ...[0.25, 0.6, 1, 1.4, 1.8].map((v) => { const x = 0.012 * v * v, y = r0.y - 0.15 * v * u + 0.03, e = k.flesh.hit([x, y, r0.z - 0.4], [0, 0, 1], 0.8); return new Vector3(x, y, Math.min(e ? e.z : r0.z, r0.z) - 0.022 * u); })]);
      sweep(k.sink('fur'), Array.from({ length: 13 }, (_, i) => tl(i / 12)), (f) => (0.014 + 0.021 * Math.sin(Math.PI * Math.pow(f, 1.2))) * u, sh, { cols: 9, caps: true });
      for (let i = 0; i < 46; i++) { const f = 0.12 + 0.88 * (i / 45), q = i * 2.4, p = tl(f), w = tl(Math.min(1, f + 0.05)).sub(tl(f - 0.05)).normalize(), [x, y] = across(w), d = x.multiplyScalar(Math.cos(q)).addScaledVector(y, Math.sin(q)); k.lock(p.addScaledVector(d, 0.018 * u * Math.sin(Math.PI * f)), w.addScaledVector(d, 0.5), { len: 0.055 * u, wide: 0.0135 * u, points: 3, skin: sh, sink: f > 0.8 ? 'pale' : 'fur' }); }
      // the head lies on the neck and looks out over the sheep's own
      const n1 = v3(k.j('Neck1')), n3 = v3(k.j('Neck3')), z = n3.clone().sub(n1).normalize(), y = new Vector3(0, z.z, -z.y), c = k.flesh.hit(n1.clone().lerp(n3, 0.42), y, 0.4) ?? n1, H = 1.3 * u, sk = k.skinAt(c), P = (a: number, b: number, d: number) => c.clone().add(new Vector3(a * H, 0, 0)).addScaledVector(y, b * H).addScaledVector(z, d * H), B = (ch: string, a: number, b: number, d: number, r: V3, rc: [number, number] = [8, 12]) => ball(k.sink(ch), facing(P(a, b, d), z, r.map((v) => v * H) as V3), sk, { rows: rc[0], cols: rc[1] });
      B('fur', 0, 0.018, -0.01, [0.058, 0.034, 0.06], [10, 16]); B('fur', 0, 0.016, 0.058, [0.03, 0.022, 0.052], [9, 12]); B('pale', 0, 0.006, 0.05, [0.033, 0.015, 0.055]); B('dark', 0, 0.024, 0.107, [0.013, 0.011, 0.011], [6, 9]);
      for (const s of [1, -1]) {
        const e = P(0.026 * s, 0.043, 0.022), en = y.clone().addScaledVector(z, 0.45).add(new Vector3(0.45 * s, 0, 0)).normalize(), [ex, ey] = across(en);
        ball(k.sink('button'), facing(e, en, [0.0115 * H, 0.0115 * H, 0.0035 * H]), sk, { rows: 6, cols: 12 });
        for (const m of [1, -1]) k.cord('dark', [e.clone().addScaledVector(ex, 0.006 * H).addScaledVector(ey, 0.006 * m * H).addScaledVector(en, 0.0025 * H), e.clone().addScaledVector(en, 0.0048 * H), e.clone().addScaledVector(ex, -0.006 * H).addScaledVector(ey, -0.006 * m * H).addScaledVector(en, 0.0025 * H)], 0.0012 * H, sk, { cols: 5 });
        k.spike('fur', [P(0.036 * s, 0.03, -0.028), P(0.05 * s, 0.066, -0.036), P(0.06 * s, 0.092, -0.052)], 0.021 * H, sk, { tip: 0.05, flat: 0.34, up: z, cols: 10, steps: 8 });
        k.spike('pale', [P(0.038 * s, 0.042, -0.02), P(0.05 * s, 0.068, -0.029), P(0.058 * s, 0.084, -0.043)], 0.0115 * H, sk, { tip: 0.05, flat: 0.3, up: z, cols: 8, steps: 6 });
        for (let i = 0; i < 7; i++) k.lock(P(0.05 * s, 0.022 - 0.004 * i, -0.02 - 0.008 * i), new Vector3(0.8 * s, 0, 0).addScaledVector(y, -0.35).addScaledVector(z, -0.8), { len: 0.045 * H, wide: 0.012 * H, points: 3, skin: sk, sink: i % 2 ? 'pale' : 'fur' });
        k.spike('claw', [P(0.016 * s, 0.002, 0.088), P(0.018 * s, -0.02, 0.092)], 0.0045 * H, sk, { tip: 0.05, cols: 6, steps: 4 });
      }
      const s2 = k.strap('cord', g.at, [0, 0, 1], { wide: g.r * 0.075, thick: t * 0.8, off: t * 1.7, round: true }), b = round2(s2, 0.32);
      bow(k, 'cord', b.p, b.n, new Vector3(0, 0, 1), g.r * 0.2, k.trunkAt(b.p));
    },
  },
  {
    id: 'goat-hat', label: 'Shepherd\'s hat', about: 'An old felt hat with a cord, a feather and a chin strap.', slot: 'head', for: ['sheep', 'goat'],
    channels: { felt: felt('#6b5a41'), band: { kind: 'braid', color: '#a8402f' }, feather: cloth('#4f7f8f'), vane: cloth('#e9dfc4'), strap: leather('#4a3020') },
    build(k) {
      const a = k.need('hat'), { hs } = frames.get(k.skel)!, sk = k.on('Head'), R = Math.max(a.r * 0.98, 0.05 * hs), m = k.stand('hat', { up: -R * 0.16, ahead: -R * 0.12, tilt: 9 });
      lathe(k.sink('felt'), ([[0.9, -0.06], [1.3, -0.02], [1.75, -0.03], [2.02, -0.05], [2.07, 0], [2.02, 0.05], [1.75, 0.055], [1.3, 0.05], [1.06, 0.1], [1, 0.22], [0.98, 0.55], [0.93, 0.85], [0.8, 1.06], [0.55, 1.12], [0.28, 1.08], [0.001, 1.06]] as [number, number][]).map(([x, y]) => [x * R, y * R]), m, sk, { cols: 30, warp: (p, q, i) => {
        const l = Math.hypot(p.x, p.z) / R;
        // the brim has been sat on: up at the sides, down before and behind, and a crease in the crown
        if (i < 9) p.y += R * Math.max(0, l - 1.05) * (0.3 * Math.cos(2 * q) + 0.1 * Math.sin(3 * q + 1) - 0.06);
        else { p.y -= 0.26 * R * Math.exp(-((p.x / (0.26 * R)) ** 2)) * smoothstep(0.7, 1.05, p.y / R); p.x *= 1 - 0.1 * smoothstep(0.4, 1, p.y / R); }
      } });
      const at = (q: number, r: number, y: number) => new Vector3(Math.cos(q) * r * R, y * R, Math.sin(q) * r * R).applyMatrix4(m), dir = (x: number, y: number, z: number) => new Vector3(x, y, z).transformDirection(m);
      for (const y of [0.17, 0.26]) sweep(k.sink('band'), Array.from({ length: 28 }, (_, i) => at((i / 28) * TAU, 1.035, y)), 0.055 * R, sk, { closed: true, cols: 6, up: dir(0, 1, 0) });
      // the feather in the cord, on the left
      const q0 = at(-0.35, 1.07, 0.16), w = dir(0.28, 1, -0.75), f = curve([q0, q0.clone().addScaledVector(w, R * 0.7), q0.clone().addScaledVector(w, R * 1.35).addScaledVector(dir(0, 0, -1), R * 0.4)]), side = dir(1, 0, 0.1);
      sweep(k.sink('vane'), Array.from({ length: 9 }, (_, i) => f(i / 8)), (v) => R * (0.035 - 0.02 * v), sk, { cols: 6, caps: true });
      for (let i = 0; i < 15; i++) for (const s of [1, -1]) { const v = 0.24 + 0.72 * (i / 14), p = f(v), t = f(Math.min(1, v + 0.04)).sub(f(v - 0.04)).normalize(), o = side.clone().cross(t).multiplyScalar(s); k.lock(p, t.clone().addScaledVector(o, 0.75), { len: R * (0.34 - 0.13 * v), wide: R * 0.062, thick: 0.25, belly: 0.4, points: 3, flat: side.clone().cross(t), skin: sk, sink: i > 10 || i % 5 === 4 ? 'vane' : 'feather' }); }
      chin(k, 'strap', 0.0048 * hs, 0.002 * hs);
    },
  },
  {
    id: 'goat-ribbons', label: 'Fair-day ribbons', about: 'Horns wound in two colours, with a bow at the root and a brass cap on the tip; bows at the ears for one without horns.', slot: 'head', for: ['sheep', 'goat'],
    channels: { ribbon: cloth('#c2332d'), ribbon2: cloth('#f3ead4'), metal: metal('#d3a944') },
    build(k) {
      const { h, hs, ear } = frames.get(k.skel)!, sk = k.on('Head'), line = hornOf.get(k);
      k.sides((s) => {
        const M = (p: Vector3) => p.clone().setX(p.x * s);
        if (!line) { const e = ear[0], p = v3(h(e[0] * s, e[1] + 0.02, e[2] + 0.004)), n = new Vector3(0.8 * s, 0.35, 0.75).normalize(), on = k.flesh.onto(p); bow(k, 'ribbon', on.p.addScaledVector(n, 0.004 * hs), n, across(n)[0], 0.048 * hs, sk, 1.7); return; }
        const L = line.length - 1, at = (u: number) => line[Math.round(clamp(u, 0, 1) * L)], ring = (ch: string, u: number, wide: number, fat = 1) => { const q = at(u); sweep(k.sink(ch), Array.from({ length: 14 }, (_, i) => { const e = (i / 14) * TAU; return M(q.p.clone().addScaledVector(q.x, Math.cos(e) * q.r[0] * fat).addScaledVector(q.f, Math.sin(e) * q.r[1] * fat)); }), () => [wide, 0.0022 * hs * fat], sk, { closed: true, cols: 6, up: M(q.t) }); };
        const long = line.reduce((a2, q, i) => a2 + (i ? q.p.distanceTo(line[i - 1].p) : 0), 0), w = Math.min(0.0085 * hs, long * 0.045), step = (w * 2.05) / long;
        for (let i = 0; i < 7; i++) ring(i % 2 ? 'ribbon2' : 'ribbon', 0.17 + step * i, w * 1.02, 1.12);
        const b = at(0.17 + step * 7), t0 = M(b.t), out = new Vector3(0.75 * s, 0.1, 0.65), way = new Vector3();
        out.addScaledVector(t0, -out.dot(t0)).normalize();
        way.copy(across(out)[0]);
        ring('ribbon', 0.17 + step * 7, w * 0.8, 1.2);
        bow(k, 'ribbon', M(b.p).addScaledVector(out, Math.max(...b.r) * 0.95), out, way, Math.max(0.026, Math.min(0.038, long * 0.16)) * hs, sk, 1.9);
        const cap = [0.86, 0.9, 0.95, 1].map(at);
        sweep(k.sink('metal'), cap.map((q) => M(q.p)), (f) => Math.max(...at(0.86 + 0.14 * f).r) * 1.02 + 0.002 * hs, sk, { cols: 10, caps: true });
        ring('metal', 0.86, 0.003 * hs, 1.2);
        k.bead('metal', M(at(1).p), Math.max(0.008 * hs, Math.max(...at(1).r) * 1.7), sk, { rows: 7, cols: 10 });
      });
    },
  },
  {
    id: 'goat-pack', label: 'Pack saddle', about: 'A wooden sawbuck on a pad with two canvas bags, a blanket roll and a breast strap.', slot: 'back', for: ['goat', 'sheep'],
    channels: { pad: { kind: 'check', color: '#4f6f63' }, hem: cloth('#e3d3ae'), wood: { kind: 'straw', color: '#9a6b3a' }, bag: { kind: 'denim', color: '#a98d5c' }, trim: leather('#6a4128'), strap: leather('#4e3020'), metal: metal('#c0b8a6'), roll: { kind: 'stripe', color: '#a8443a' } },
    build(k) {
      const at = k.need('girth'), sad = k.need('saddle'), g = { at: at.at, r: Math.min(at.r, 0.28 * sad.at.y) }, t = g.r * 0.05, body = k.on('Body'), z0 = sad.at.z + g.r * 0.25, up = new Vector3(0, 1, 0), top = (z: number) => k.flesh.hit([0, g.at.y, z], [0, 1, 0], 2, true) ?? sad.at, side = (y: number, z: number, s: number) => k.flesh.hit([0, y, z], [s, 0, 0], 2, true) ?? new Vector3(s * g.r, y, z), T = top(z0);
      k.cover('pad', spineLine(k, 0.22, 0.98), { reach: Math.min(at.r * 1.75, 0.42 * sad.at.y), off: 0.006, thick: t, hem: 'hem', rows: 12 });
      for (const dz of [0.42, -0.62]) { const st = k.strap('strap', [0, g.at.y, z0 + dz * g.r], [0, 0, 1], { wide: g.r * 0.17, thick: t * 0.8, off: 0.0055 + t * 1.3 }), b = round2(st, 0.36); buckle(k, 'metal', b, g.r * 0.21, up, k.trunkAt(b.p)); }
      // a strap round the breast keeps it from sliding back
      const br = k.j('LeftUpperArm'), rn = k.ring([0, br[1] + 0.01, (z0 + br[2]) / 2], [0, 1, 0.12], 40, t * 0.8, true).filter((q) => q.p.z > z0 + g.r * 0.45);
      const l = rn.filter((q) => q.p.x > 0.002).sort((p, q) => p.p.z - q.p.z), r = rn.filter((q) => q.p.x <= 0.002).sort((p, q) => q.p.z - p.p.z);
      k.cord('strap', [...l, ...r].map((q) => q.p), [t * 0.45, g.r * 0.08], k.trunkAt, { cols: 6, up: undefined });
      // two crosses of wood, joined by a board on either side
      for (const dz of [0.46, -0.46]) for (const s of [1, -1]) { const q = top(z0 + dz * g.r), lo = side(q.y - g.r * 0.5, q.z, s).add(new Vector3(s * t * 2.2, 0, 0)), hi = q.clone().add(new Vector3(-s * g.r * 0.27, g.r * 0.42, s * g.r * 0.045)); k.cord('wood', [lo, lo.clone().lerp(hi, 0.5).add(new Vector3(s * g.r * 0.11, g.r * 0.1, 0)), hi], [g.r * 0.055, g.r * 0.085], body, { cols: 8, up: new Vector3(s, 0.6, 0) }); k.bead('metal', q.clone().add(new Vector3(0, g.r * 0.21, g.r * 0.12)), g.r * 0.035, body, { rows: 4, cols: 7 }); }
      for (const s of [1, -1]) {
        const p = side(T.y - g.r * 0.42, z0, s), x = p.x + s * t * 3;
        k.cord('wood', [[x, T.y - g.r * 0.36, z0 - g.r * 0.72], [x, T.y - g.r * 0.36, z0 + g.r * 0.72]], [g.r * 0.05, g.r * 0.13], body, { cols: 8, up: new Vector3(s, 0.35, 0).normalize() });
        // the bag: full, with a flap over it, two straps and a sewn bottom
        const w = g.r * 0.34, hi = g.r * 0.62, lo = g.r * 0.66, c = new Vector3(side(T.y - g.r * 0.95, z0, s).x + s * (w + t * 1.6), T.y - g.r * 0.98, z0), sq = (e: number) => (q: Vector3) => { for (const a of ['x', 'y', 'z'] as const) q[a] = Math.sign(q[a]) * Math.pow(Math.abs(q[a]), e); };
        k.bead('bag', c, [w, hi, lo], body, { rows: 14, cols: 22, warp: (q) => { sq(0.6)(q); const b2 = 1 + 0.1 * Math.max(0, -q.y); q.x *= b2; q.z *= 0.96 + 0.05 * Math.sin(q.y * 5); } });
        k.bead('trim', c.clone().add(new Vector3(0, -hi * 0.7, 0)), [w * 1.06, hi * 0.36, lo * 1.02], body, { rows: 9, cols: 22, warp: sq(0.55) });
        k.bead('bag', c.clone().add(new Vector3(s * w * 0.12, hi * 0.52, 0)), [w * 1.08, hi * 0.56, lo * 1.07], body, { rows: 10, cols: 22, warp: sq(0.5) });
        for (const dz of [-0.5, 0.5]) {
          const e = (yy: number, xx: number) => new Vector3(c.x + s * w * xx, c.y + hi * yy, z0 + dz * lo);
          k.cord('strap', [e(1.12, -0.5), e(1.12, 0.5), e(0.9, 1.16), e(0.3, 1.27), e(-0.1, 1.2), e(-0.5, 1.14)], [t * 0.4, g.r * 0.06], body, { cols: 6, up: new Vector3(s, 0.35, 0).normalize() });
          buckle(k, 'metal', { p: e(0.02, 1.27), n: new Vector3(s, 0, 0) }, g.r * 0.17, up, body);
        }
        k.cord('strap', [new Vector3(x, T.y - g.r * 0.36, z0), new Vector3(c.x, c.y + hi * 1.06, z0)], [t * 0.4, g.r * 0.07], body, { cols: 6, up });
      }
      // the roll lies between the crosses
      const R = g.r * 0.25, a = new Vector3(0, T.y + g.r * 0.2 + R, z0), n = 4;
      for (const e of [-1, 1]) sweep(k.sink('roll'), Array.from({ length: 40 }, (_, i) => { const q = (i / 39) * TAU * n, rr = R * lerp(0.16, 0.95, i / 39); return a.clone().add(new Vector3(e * g.r * 0.74, Math.sin(q) * rr, Math.cos(q) * rr)); }), R * 0.1, body, { cols: 5, up: new Vector3(1, 0, 0) });
      lathe(k.sink('roll'), [[0.001, -0.7], [0.93, -0.7], [1, -0.66], [0.97, -0.3], [1.02, 0], [0.97, 0.3], [1, 0.66], [0.93, 0.7], [0.001, 0.7]].map(([p, q]) => [p * R, q * g.r] as [number, number]), new Matrix4().makeRotationZ(Math.PI / 2).setPosition(a), body, { cols: 18 });
      for (const e of [-0.4, 0.4]) { const o = a.clone().setX(e * g.r); sweep(k.sink('strap'), Array.from({ length: 16 }, (_, i) => { const q = (i / 16) * TAU; return o.clone().add(new Vector3(0, Math.sin(q) * R * 1.03, Math.cos(q) * R * 1.03)); }), () => [g.r * 0.05, t * 0.4], body, { closed: true, cols: 6, up: new Vector3(1, 0, 0) }); buckle(k, 'metal', { p: o.clone().add(new Vector3(0, R * 0.75, R * 0.8)), n: new Vector3(0, 0.7, 0.7) }, g.r * 0.13, new Vector3(0, 0.7, -0.7), body); }
    },
  },
  {
    id: 'goat-blanket', label: 'Festival blanket', about: 'Woven in stripes with a row of diamonds, a border, and pompons all along its edge.', slot: 'body', for: ['goat', 'sheep'],
    channels: { cloth: { kind: 'stripe', color: '#b23a35' }, border: cloth('#2f5f73'), hem: { kind: 'braid', color: '#e6b23c' }, diamond: cloth('#f0dfb2'), pompon: knit('#e6b23c'), pompon2: knit('#3f8a7a'), strap: { kind: 'braid', color: '#2f5f73' }, metal: metal('#d3a944') },
    build(k) {
      const at = k.need('girth'), high = k.need('saddle').at.y, g = { at: at.at, r: Math.min(at.r, 0.3 * high) }, t = g.r * 0.05, rows = 22, cols = 26, mid = cols / 2, out = k.cover('cloth', spineLine(k, (k.traits.body.wool ?? 0) > 0.3 && k.opt('coat') !== 'hair' ? -0.12 : 0.2, 0.98), { reach: Math.min(at.r * 1.95, 0.55 * high), off: 0.0065, thick: t, hem: 'hem', rows, cols }), nor = (i: number, j: number) => { const n = out[Math.min(rows, i + 1)][j].clone().sub(out[Math.max(0, i - 1)][j]).cross(out[i][Math.min(cols, j + 1)].clone().sub(out[i][Math.max(0, j - 1)])).normalize(); return n.dot(new Vector3(out[i][j].x, 0.05, 0)) < 0 ? n.negate() : n; }, lift = (i: number, j: number, l = 0.3) => out[i][j].clone().addScaledVector(nor(i, j), t * l), sk = (p: Vector3) => k.trunkAt(p);
      for (const s of [1, -1]) {
        const c = (m: number) => mid + s * m, run = (ch: string, j: number, r: [number, number], from = 1) => sweep(k.sink(ch), Array.from({ length: rows + 1 - 2 * from }, (_, i) => lift(i + from, c(j), 0.05)), () => r, sk, { cols: 6, caps: true, up: new Vector3(s, 0.4, 0).normalize() });
        run('border', mid - 2, [t * 0.45, g.r * 0.1]); run('hem', mid - 4, [t * 0.4, g.r * 0.022]); run('border', 2, [t * 0.45, g.r * 0.05]);
        for (let i = 3; i < rows - 1; i += 4) { const p = lift(i, c(mid - 7), 0.1), n = nor(i, c(mid - 7)), [x, y] = across(n); for (const [f, ch] of [[1, 'diamond'], [0.45, 'border']] as const) { const q = p.clone().addScaledVector(n, t * (f < 1 ? 0.75 : 0.45)); quad(k, ch, [[-1, 0], [0, -1.25], [1, 0], [0, 1.25]].map(([a, b]) => q.clone().addScaledVector(x, a * f * g.r * 0.17).addScaledVector(y, b * f * g.r * 0.17))); } }
        for (let i = 0; i <= rows; i += 2) pompon(k, i % 4 ? 'pompon2' : 'pompon', out[i][c(mid)].clone().add(new Vector3(0, -g.r * 0.055, 0)), g.r * 0.075, k.trunkAt(out[i][c(mid)]), i);
        for (const i of [0, rows]) tassel(k, 'pompon2', out[i][c(mid)].clone().add(new Vector3(0, -g.r * 0.1, 0)), g.r * 0.3, k.trunkAt(out[i][c(mid)]));
      }
      const st = k.strap('strap', g.at, [0, 0, 1], { wide: g.r * 0.17, thick: t * 0.8, off: 0.006 + t * 1.3, arc: [112, 248] });
      for (const f of [0.08, 0.92]) { const b = st[Math.round(f * (st.length - 1))]; ball(k.sink('metal'), facing(b.p, b.n, [g.r * 0.085, g.r * 0.085, t * 0.5]), k.trunkAt(b.p), { rows: 6, cols: 12 }); }
    },
  },
  {
    id: 'goat-tailbow', label: 'Tail bow', about: 'A wide ribbon tied round the tail, with a small bell in it.', slot: 'tail', for: ['goat', 'sheep'],
    channels: { ribbon: cloth('#3f7fae'), metal: metal('#d3a944') },
    build(k) {
      const a = k.need('tail'), sk = k.on(a.bone), q = loop(k, a.at, a.ahead, 14, 0.002, 1.25), r = q.reduce((s, e) => s + e.p.distanceTo(a.at), 0) / 14;
      sweep(k.sink('ribbon'), q.map((e) => e.p), () => [Math.max(0.008, r * 0.3), 0.0028], sk, { closed: true, cols: 6, up: a.ahead });
      // (on the side of it that is seen from behind, whether it stands up or hangs)
      const n = new Vector3(0, -a.ahead.z, a.ahead.y);
      if (n.z > 0) n.negate();
      n.normalize();
      const face = n.clone().lerp(new Vector3(0, 0, -1), 0.6).normalize();
      const back = q.reduce((m, e) => (e.n.dot(n) > m.n.dot(n) ? e : m)), size = 0.04 + r * 0.5;
      bow(k, 'ribbon', back.p, face, new Vector3(1, 0, 0), size, sk, 1.4);
      k.bead('metal', back.p.clone().addScaledVector(face, size * 0.26).add(new Vector3(0, -size * 0.34, 0)), size * 0.17, sk, { rows: 8, cols: 12 });
      k.cord('metal', [-1, 0, 1].map((s) => back.p.clone().addScaledVector(face, size * (0.26 + (s ? 0.1 : 0.175))).add(new Vector3(s * size * 0.13, -size * 0.36, 0))), size * 0.025, sk, { cols: 5 });
    },
  },
);
