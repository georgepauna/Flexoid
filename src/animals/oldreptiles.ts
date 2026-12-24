import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, sweep } from '../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { curve, Kit, v3 } from './kit';
import { APose } from './pose';
import type { Skel, V3, YZ } from './skel';
import type { AnimalClip, ClipKind } from './types';

/**
 * What the old reptiles of the air and of the sea have in common, and what is drawn alike on both: a bill of horn in two
 * halves (`bill`), a thin upright blade between two lines (`blade`: a crest, a vane on a tail, a keel), things carried in
 * the body until a clip shows them (`Prop`), a bone turned about any line (`spin`), and the buckles, seams and laces of
 * what they wear.
 */
export const D = Math.PI / 180;
export const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
export const V = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
export const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
export type At = (x: number, y: number, z: number) => V3;

// ---- poses ---------------------------------------------------------------------------------------------------------------------------------------
/** A bone turned further, about any line of its own space at rest. */
export function spin(p: APose, bone: string, axis: Vector3, deg: number): void {
  if (deg) give(p, bone, new Quaternion().setFromAxisAngle(axis, deg * D));
}
export function give(p: APose, bone: string, q: Quaternion, k = 1): void {
  if (!p.skel.has(bone)) return;
  const e = k >= 1 ? q.clone() : new Quaternion().slerp(q, Math.max(0, k)), at = p.turns.get(bone);
  if (at) at.multiply(e);
  else p.turns.set(bone, e);
}
/** The same turn on the other side of the body. */
export const mirrored = (q: Quaternion): Quaternion => new Quaternion(q.x, -q.y, -q.z, q.w);

// ---- a thing that is not always there --------------------------------------------------------------------------------------------------------------
/** How small a thing is as it is kept in the body: `show` makes it as big as it is. */
export const SMALL = 0.02;
/** Places of a thing kept at a bone's joint, in units, as they are once it is shown. */
export const kept = (k: Kit, bone: string): ((x: number, y: number, z: number) => Vector3) => { const j = v3(k.j(bone)); return (x, y, z) => V(x, y, z).multiplyScalar(SMALL).add(j); };
export function show(p: APose, bone: string, k: number): void {
  if (k <= 0.001 || !p.skel.has(bone)) return;
  const s = lerp(1, 1 / SMALL, k);
  p.scales.set(bone, [s, s, s]);
}
/** A fish for them, its head to +Z, `long` units: on a bone it is kept at. Channels `fish`, `fishFin`, `fishEye`. */
export function fish(k: Kit, bone: string, long: number, o: { at?: V3; turn?: V3 } = {}): void {
  const T = kept(k, bone), sk = k.on(bone), at = o.at ?? [0, 0, 0], e = o.turn ?? [0, 0, 0], q = new Quaternion().setFromAxisAngle(Y, e[1] * D).multiply(new Quaternion().setFromAxisAngle(X, e[0] * D)).multiply(new Quaternion().setFromAxisAngle(Z, e[2] * D)), P = (x: number, y: number, z: number): Vector3 => { const v = V(x, y, z).multiplyScalar(long).applyQuaternion(q); return T(v.x + at[0], v.y + at[1], v.z + at[2]); };
  const S = long * SMALL, c = curve([P(0, 0, -0.34), P(0, 0.01, 0), P(0, 0, 0.42)]), up = V(0, 1, 0).applyQuaternion(q);
  sweep(k.sink('fish'), Array.from({ length: 15 }, (_, i) => c(i / 14)), (f) => { const w = Math.pow(Math.sin(Math.PI * Math.pow(clamp(0.06 + 0.92 * f, 0, 1), 0.72)), 0.8); return [Math.max(0.03, 0.165 * w) * S, Math.max(0.016, 0.085 * w) * S]; }, sk, { cols: 12, caps: true, up });
  const fin = (pts: [number, number][], t = 0.008) => { const line = curve(pts.map(([y, z]) => V(0, y, z))); for (const g of [1, -1]) { const n = 16, A = new Float32Array(2 * (n + 1) * 3), B = new Float32Array(A.length), mid = pts.reduce((a, b) => [a[0] + b[0] / pts.length, a[1] + b[1] / pts.length], [0, 0]), nx = V(g, 0, 0).applyQuaternion(q); for (let i = 0; i <= n; i++) { const v = line(i / n), a = P(g * t, mid[0], mid[1]), b = P(g * t * 0.3, v.y, v.z); A.set([a.x, a.y, a.z], i * 3); A.set([b.x, b.y, b.z], (n + 1 + i) * 3); B.set([nx.x, nx.y, nx.z], i * 3); B.set([nx.x, nx.y, nx.z], (n + 1 + i) * 3); } addGrid(k.sink('fishFin'), 2, n + 1, A, () => sk, { hint: B }); } };
  fin([[0.03, -0.3], [0.16, -0.5], [0.04, -0.44], [-0.04, -0.44], [-0.16, -0.5], [-0.03, -0.3], [0.03, -0.3]]);
  fin([[0.12, 0.12], [0.24, -0.02], [0.17, -0.1], [0.1, -0.16], [0.12, 0.12]]);
  for (const s of [1, -1]) k.bead('fishEye', P(0.055 * s, 0.03, 0.29), 0.026 * S, sk, { rows: 5, cols: 8 });
}

// ---- a bill ------------------------------------------------------------------------------------------------------------------------------------------
/** A bill at a place of its length: the height of the lips there, half its width, how high it is over them and how deep under them. */
export interface Lip { z: number; y: number; w: number; up: number; dn: number }
export const L = (z: number, y: number, w: number, up: number, dn: number): Lip => ({ z, y, w, up, dn });
/** The bill between its places, drawn smooth. */
export function lipAt(rows: Lip[], z: number): Lip {
  const n = rows.length;
  let i = 0;
  while (i < n - 2 && z > rows[i + 1].z) i++;
  const h = rows[i + 1].z - rows[i].z || 1e-6, u = clamp((z - rows[i].z) / h, 0, 1), g = (c: 'y' | 'w' | 'up' | 'dn'): number => {
    const s = (j: number) => { if (j <= 0) return (rows[1][c] - rows[0][c]) / (rows[1].z - rows[0].z); if (j >= n - 1) return (rows[n - 1][c] - rows[n - 2][c]) / (rows[n - 1].z - rows[n - 2].z); const a = (rows[j][c] - rows[j - 1][c]) / (rows[j].z - rows[j - 1].z), b = (rows[j + 1][c] - rows[j][c]) / (rows[j + 1].z - rows[j].z); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
    const u2 = u * u, u3 = u2 * u;
    return rows[i][c] * (2 * u3 - 3 * u2 + 1) + s(i) * h * (u3 - 2 * u2 + u) + rows[i + 1][c] * (3 * u2 - 2 * u3) + s(i + 1) * h * (u3 - u2);
  };
  return { z, y: g('y'), w: Math.max(0, g('w')), up: Math.max(0, g('up')), dn: Math.max(0, g('dn')) };
}
/**
 * A bill: two solid halves that shut on each other, the upper on Head and the lower on Jaw, by its places in the head's
 * own frame `H`. Tags for the paint: `bill` and `billLow` outside, `palate` inside. `ridge` is how sharp its back is
 * (1.2 a roof, 2.4 round), `from` where the lower half begins.
 */
export function bill(k: Kit, H: At, rows: Lip[], o: { ridge?: number; keel?: number; from?: number; n?: number; in?: number } = {}): void {
  const z0 = rows[0].z, z1 = rows[rows.length - 1].z, n = k.n(o.n ?? 26), nc = k.n(12), low0 = o.from ?? z0, half = (bone: 'Head' | 'Jaw') => {
    const up = bone === 'Head', g = up ? 1 : -1, a0 = up ? z0 : low0, a1 = up ? z1 : z1 - 0.012 * (z1 - z0), pw = up ? o.ridge ?? 1.5 : o.keel ?? 1.9, skin = k.on(bone);
    for (const inside of [false, true]) {
      const P = new Float32Array((n + 1) * (nc + 1) * 3), Q = new Float32Array(P.length);
      for (let i = 0; i <= n; i++) {
        // (closer together towards the tip)
        const f = 1 - Math.pow(1 - i / n, 1.25), q = lipAt(rows, lerp(a0, a1, f)), end = Math.pow(1 - Math.pow(f, 24), 0.5), w = q.w * (up ? 1 : 0.93) * end, h = (up ? q.up : q.dn) * end;
        for (let j = 0; j <= nc; j++) {
          const s = Math.sin(((j / nc) * 2 - 1) * Math.PI * 0.5), v = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), pw)), 1 / 1.35), at = H(w * s, inside ? q.y + g * h * (o.in ?? 0.22) * (1 - s * s) : q.y + g * h * v, q.z), c = (i * (nc + 1) + j) * 3;
          P.set(at, c);
          Q.set([inside ? 0 : s, inside ? -g : g * 0.6, 0], c);
        }
      }
      k.coat(inside ? 'palate' : up ? 'bill' : 'billLow', (sink) => addGrid(sink, n + 1, nc + 1, P, () => skin, { hint: Q }));
    }
  };
  half('Head');
  half('Jaw');
}
/** Teeth along the lips of a bill, both sides: from `a` to `b`, `n` of them, each `size(f)` long, up from the jaw or down from the head; `out` leans them to the side, `lean` ahead. */
export function pegs(k: Kit, H: At, rows: Lip[], bone: 'Head' | 'Jaw', a: number, b: number, n: number, size: (f: number) => number, o: { out?: number; lean?: number; thick?: number; channel?: string; cols?: number } = {}): void {
  const g = bone === 'Head' ? -1 : 1, skin = k.on(bone), s0 = H(1, 0, 0)[0] - H(0, 0, 0)[0];
  for (let i = 0; i < n; i++) {
    const f = n > 1 ? i / (n - 1) : 0.5, z = lerp(a, b, f), q = lipAt(rows, z), l = size(f), x = q.w * (g < 0 ? 0.86 : 0.8);
    if (l <= 0) continue;
    k.sides((s) => k.spike(o.channel ?? 'tooth', [H(x * s, q.y - g * l * 0.25, z), H((x + (o.out ?? 0.15) * l * 0.6) * s, q.y + g * l * 0.5, z + (o.lean ?? 0) * l * 0.35), H((x + (o.out ?? 0.15) * l) * s, q.y + g * l, z + (o.lean ?? 0) * l)], l * (o.thick ?? 0.2) * s0, skin, { cols: o.cols ?? 6, steps: 3, tip: 0.12 }));
  }
}

// ---- a blade ------------------------------------------------------------------------------------------------------------------------------------------
/**
 * A thin upright blade from a line it stands on to the line of its edge, both of them given from its front to its back:
 * a crest of horn, a vane on a tail, a keel. `thick(f, v)` is half as thick as it is at a place (`f` along it, `v` up to
 * its edge); its last quarter is tagged `<on>Rim`.
 */
export function blade(k: Kit, on: string, foot: Vector3[], edge: Vector3[], thick: number | ((f: number, v: number) => number), skin: Skin | ((p: Vector3, f: number, v: number) => Skin), o: { n?: number; rows?: number; side?: Vector3; bulge?: number } = {}): void {
  const a = curve(foot), b = curve(edge), n = k.n(o.n ?? 30), rows = Math.max(5, k.n(o.rows ?? 9)), side = o.side ?? X, cut = Math.round(rows * 0.75), th = typeof thick === 'number' ? (f: number, v: number) => thick * Math.pow(Math.max(0, 1 - Math.pow(v, 3)), 0.6) * Math.pow(Math.sin(Math.PI * clamp(0.03 + 0.94 * f, 0, 1)), 0.4) : thick;
  for (const [tag, r0, r1] of [[on, 0, cut], [on + 'Rim', cut, rows]] as const) k.coat(tag, (s) => {
    for (const g of [1, -1]) {
      const m = r1 - r0 + 1, P = new Float32Array(m * (n + 1) * 3), H = new Float32Array(P.length), S: Skin[] = [];
      for (let i = 0; i < m; i++) for (let j = 0; j <= n; j++) {
        const f = j / n, v = (r0 + i) / rows, p = a(f).lerp(b(f), v), c = i * (n + 1) + j;
        S.push(typeof skin === 'function' ? skin(p, f, v) : skin);
        p.addScaledVector(side, g * th(f, v));
        P.set([p.x, p.y, p.z], c * 3);
        H.set([side.x * g, side.y * g, side.z * g], c * 3);
      }
      addGrid(s, m, n + 1, P, (i, j) => S[i * (n + 1) + j], { hint: H });
    }
  });
}

// ---- for what they wear ----------------------------------------------------------------------------------------------------------------------------------
/** A frame that stands on a place: `up` out of it, `ahead` as near as that lets it. */
export function stand(at: Vector3, up: Vector3, ahead: Vector3, s = 1): Matrix4 {
  const y = up.clone().normalize(), z = ahead.clone().addScaledVector(y, -ahead.dot(y)).normalize(), x = new Vector3().crossVectors(y, z);
  return new Matrix4().makeBasis(x, y, z).scale(new Vector3(s, s, s)).setPosition(at);
}
/** A solid turned on a lathe, by its outline [radius, height] from the bottom up its outside, on a frame. `warp` bends it in the frame's own measures. */
export function round(k: Kit, ch: string, m: Matrix4, prof: [number, number][], skin: Skin | ((p: Vector3) => Skin), o: { cols?: number; warp?: (p: Vector3) => void } = {}): void {
  const cols = k.n(o.cols ?? 20), P = new Float32Array(prof.length * cols * 3), H = new Float32Array(P.length), p = new Vector3(), S: Skin[] = [];
  prof.forEach(([r, y], i) => {
    const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], tr = b[0] - a[0], ty = b[1] - a[1];
    for (let j = 0; j < cols; j++) {
      const q = (j / cols) * TAU, c = (i * cols + j) * 3;
      p.set(Math.cos(q) * r, y, Math.sin(q) * r);
      o.warp?.(p);
      p.applyMatrix4(m);
      P.set([p.x, p.y, p.z], c);
      S.push(typeof skin === 'function' ? skin(p) : skin);
      p.set(Math.cos(q) * ty, -tr, Math.sin(q) * ty).transformDirection(m);
      H.set([p.x, p.y, p.z], c);
    }
  });
  addGrid(k.sink(ch), prof.length, cols, P, (i, j) => S[i * cols + j], { closed: true, hint: H });
}
/** A cord through points of a frame. */
export function wire(k: Kit, ch: string, m: Matrix4 | null, pts: V3[], r: number | ((f: number) => number | [number, number]), skin: Skin | ((p: Vector3) => Skin), o: { n?: number; cols?: number; closed?: boolean; up?: Vector3 } = {}): void {
  const at = pts.map((p) => (m ? V(...p).applyMatrix4(m) : V(...p)));
  if (o.closed) at.push(at[0].clone());
  const c = curve(at), n = o.n ?? Math.max(8, pts.length * 4), line = Array.from({ length: o.closed ? n : n + 1 }, (_, i) => c(i / n));
  sweep(k.sink(ch), line, r, skin, { cols: k.n(o.cols ?? 8), caps: !o.closed, closed: o.closed, up: o.up });
}
/** A buckle on a strap: a frame of metal with its pin, `w` half as wide as the strap, lying on a place with the strap running `along`. */
export function buckle(k: Kit, ch: string, at: Vector3, n: Vector3, along: Vector3, w: number, skin: Skin): void {
  const m = stand(at, n, along), a = w * 1.35, b = w * 1.05, r = w * 0.2;
  wire(k, ch, m, [[-a, r, -b], [0, r * 1.3, -b * 1.06], [a, r, -b], [a * 1.05, r, 0], [a, r, b], [0, r * 1.3, b * 1.06], [-a, r, b], [-a * 1.05, r, 0]], r, skin, { closed: true, n: 24, cols: 7 });
  wire(k, ch, m, [[0, r * 1.2, -b], [0, r * 2.4, 0], [0, r * 1.6, b * 1.05]], r * 0.7, skin, { cols: 6 });
}
/** Stitches along a line, `gap` apart, each a short thread lying on it. */
export function stitch(k: Kit, ch: string, line: Vector3[], r: number, gap: number, skin: Skin | ((p: Vector3) => Skin)): void {
  const c = curve(line), long = line.reduce((a, p, i) => (i ? a + p.distanceTo(line[i - 1]) : 0), 0), n = Math.max(2, Math.floor(long / gap));
  for (let i = 0; i < n; i++) { const a = c((i + 0.2) / n), b = c((i + 0.7) / n); sweep(k.sink(ch), [a, a.clone().lerp(b, 0.5), b], r, skin, { cols: 5, caps: true }); }
}
/** A flat plate of cloth, leather or wood by its outline in a frame (x to the side, z ahead), `t` thick, its middle raised by `dome`. */
export function slab(k: Kit, ch: string, m: Matrix4, outline: [number, number][], t: number, skin: Skin | ((p: Vector3) => Skin), o: { dome?: number; hem?: string; r?: number } = {}): void {
  const n = outline.length, mid = outline.reduce((a, b) => [a[0] + b[0] / n, a[1] + b[1] / n], [0, 0]), rows = [0, 0.35, 0.7, 1], put = (y: (f: number) => number, g: number) => {
    const P = new Float32Array(rows.length * n * 3), H = new Float32Array(P.length), S: Skin[] = [], p = new Vector3(), u = V(0, g, 0).transformDirection(m);
    rows.forEach((f, i) => outline.forEach(([x, z], j) => { p.set(lerp(mid[0], x, f), y(f), lerp(mid[1], z, f)).applyMatrix4(m); const c = (i * n + j) * 3; P.set([p.x, p.y, p.z], c); H.set([u.x, u.y, u.z], c); S.push(typeof skin === 'function' ? skin(p) : skin); }));
    addGrid(k.sink(ch), rows.length, n, P, (i, j) => S[i * n + j], { closed: true, hint: H });
  }, d = o.dome ?? 0;
  put((f) => t + d * (1 - f * f), 1);
  put((f) => d * (1 - f * f), -1);
  wire(k, o.hem ?? ch, m, outline.map(([x, z]): V3 => [x, t * 0.5, z]), o.r ?? t * 0.62, skin, { closed: true, n: outline.length * 2, cols: 6 });
}
/** The outline of an oval, or of a rounded square (`e` over 2). */
export const oval = (a: number, b: number, e = 2, n = 24): [number, number][] => Array.from({ length: n }, (_, i) => { const q = (i / n) * TAU, c = Math.cos(q), s = Math.sin(q), g = Math.pow(Math.pow(Math.abs(c), e) + Math.pow(Math.abs(s), e), -1 / e); return [a * c * g, b * s * g]; });

export { addGrid, curve, sweep, Matrix4, Quaternion, Vector3, clamp, lerp, smoothstep, TAU, v3 };
export type { Skel, Skin, V3, YZ };
