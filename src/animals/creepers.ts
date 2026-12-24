import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { lerp, TAU } from '../core/math';
import { lathe } from '../core/prims';
import { hoop } from './insects';
import { Kit, turned } from './kit';
import { cloud, edge, noise, RGB, Spot } from './paint';
import type { APose } from './pose';
import type { V3 } from './skel';

/**
 * What scorpions and centipedes share: a long body in plates that bends as a chain does.
 *
 * - `lay(p, bones, way)` sets a chain by which way each bone of it goes (degrees from how it is modelled, against what the
 *   chain hangs on), not by how much it turns against the one before: an arched tail, a body that rears up, a spiral.
 * - `plate` is one ring of armour, a little wider at its hind edge, where it lies over the next one. Draw them from the back
 *   forward. `seams` is the paint of one: its edge, its seam, its light.
 * - `lantern` hangs from a bone that is kept upright.
 */
const DEG = Math.PI / 180, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);

/** Which way a bone goes: its front end up, to its left, its left side up; degrees from how it is modelled. */
export interface Way { up?: number; left?: number; roll?: number }
const turnOf = (w: Way, q = new Quaternion()): Quaternion => q.setFromAxisAngle(Y, (w.left ?? 0) * DEG).multiply(new Quaternion().setFromAxisAngle(X, -(w.up ?? 0) * DEG)).multiply(new Quaternion().setFromAxisAngle(Z, (w.roll ?? 0) * DEG));
/** A chain from its root outward, each bone brought to lie the way `way(i)` says, whatever the ones before it do. `from`: how the bone it hangs on lies. What was said of the bones before stays on top of it. */
export function lay(p: APose, bones: string[], way: (i: number) => Way, from: Way = {}): APose {
  const up = turnOf(from), q = new Quaternion();
  bones.forEach((b, i) => {
    turnOf(way(i), q);
    const t = up.clone().invert().multiply(q), was = p.turns.get(b);
    p.turns.set(b, was ? t.multiply(was) : t);
    up.copy(q);
  });
  return p;
}

// ---- plates --------------------------------------------------------------------------------------------------------------------------------------
/** A ring of armour from `a` to `b` (front to back), `r` half as wide and high as it is: [side, up, down] at its front and at its hind edge, which stands out. */
export function plate(k: Kit, part: string, bones: string[], a: V3, b: V3, r0: V3, r1: V3, o: { k?: number; e?: number; lip?: number } = {}): void {
  const at = (v: number): V3 => [lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v)], w = (v: number, g: number): V3 => [lerp(r0[0], r1[0], v) * g, lerp(r0[1], r1[1], v) * g, lerp(r0[2], r1[2], v) * (0.5 + 0.5 * g)], lip = o.lip ?? 1.05;
  k.flesh.tube({ part, bones, k: o.k ?? 0.003, cap: 0.3, e: o.e ?? 2.4, keys: [{ p: at(-0.12), r: w(0, 0.86) }, { p: at(0.42), r: w(0.42, 0.985) }, { p: at(0.9), r: w(0.9, lip) }, { p: at(1.1), r: w(1, 0.9) }] });
}
/** The hind edge of a plate and the seam under it: `s` along the plate (0 to 1), `rim` the colour of the edge, how much of it. */
export function seams(p: Spot, s: number, rim: RGB, dark: RGB, o: { rim?: number; at?: number; dark?: number } = {}): void {
  const at = o.at ?? 0.72;
  p.mix(rim, (o.rim ?? 0.6) * edge(s, at, 0.05) * (1 - edge(s, 0.93, 0.03))).mix(dark, (o.dark ?? 0.75) * edge(s, 0.94, 0.03));
}
/** Scratches and old scars, 0 to 1: a few long strokes across the plates. */
export function scars(p: Spot, seed: number): number {
  let m = 0;
  for (let i = 0; i < 4; i++) {
    const a = i * 1.9 + seed, x = p.x * Math.cos(a) + p.z * Math.sin(a), z = -p.x * Math.sin(a) + p.z * Math.cos(a), g = 0.17, u = z / g + i * 0.37, n = Math.floor(u), f = u - n;
    if (noise(n * 3.1, i * 7.7, 0.5, 1, seed) < 0.62) continue;
    const off = Math.abs(x - (noise(n, i, 2.5, 1, seed + 3) - 0.5) * 0.3 - 0.012 * Math.sin(z * 40));
    m = Math.max(m, (1 - edge(off, 0.0035 + 0.0035 * Math.sin(Math.PI * f), 0.003)) * edge(f, 0.12, 0.05) * (1 - edge(f, 0.8, 0.05)));
  }
  return m;
}
/** Wear along the edges and dirt between: a plate that has seen things. */
export const grime = (p: Spot, size: number, seed: number, much = 0.5): number => edge(cloud(p.x, p.y, p.z, size, seed), 0.5 + (0.5 - much) * 0.4, 0.05);

// ---- what hangs on them ------------------------------------------------------------------------------------------------------------------------------
/** A storm lantern hung by its ring from `top`, `r` half as wide as its roof: channels `iron`, `pane` (glass), `flame` (glow). Its foot is 2.5 r below. */
export function lantern(k: Kit, top: Vector3, r: number, skin: Skin, ahead = Z): void {
  const x = new Vector3().crossVectors(Y, ahead).normalize(), z = new Vector3().crossVectors(x, Y), m = new Matrix4().makeBasis(x, Y, z).setPosition(top), P = (a: number, b: number, c: number) => new Vector3(a * r, b * r, c * r).applyMatrix4(m), l = (ch: string, prof: [number, number][]) => lathe(k.sink(ch), turned(prof.map(([q, y]): [number, number] => [q * r, y * r])), m, skin, { cols: 16 });
  k.cord('iron', hoop(12, (q) => P(Math.sin(q) * 0.3, -0.26 + Math.cos(q) * 0.3, 0)), r * 0.075, skin, { closed: true, caps: false, cols: 6 });
  l('iron', [[0.0005, -0.42], [0.14, -0.46], [0.2, -0.62], [0.34, -0.72], [0.94, -0.92], [1, -1.04], [0.92, -1.08], [0.0005, -1.05]]);
  l('pane', [[0.56, -1.06], [0.74, -1.34], [0.74, -1.72], [0.58, -1.98]]);
  l('iron', [[0.0005, -1.94], [0.68, -1.96], [0.9, -2.06], [0.92, -2.34], [0.76, -2.46], [0.0005, -2.46]]);
  for (let i = 0; i < 4; i++) { const q = (i / 4) * TAU + 0.78, c = (R: number, y: number) => P(Math.cos(q) * R, y, Math.sin(q) * R); k.cord('iron', [c(0.78, -1.02), c(0.86, -1.5), c(0.78, -2.02)], r * 0.065, skin, { cols: 5 }); }
  k.spike('flame', [P(0, -2.0, 0), P(0, -1.66, 0), P(0.04, -1.16, 0)], r * 0.32, skin, { tip: 0.12, cols: 9 });
}
