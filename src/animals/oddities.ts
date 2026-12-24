import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, sweep } from '../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../core/math';
import { ball, lathe, sheet } from '../core/prims';
import { carried, QUADRUPED } from './clips/quadruped';
import type { TubeKey } from './flesh';
import { curve, type Kit, type RingPoint, v3 } from './kit';
import { noise, type Spot } from './paint';
import { APose, LegPose } from './pose';
import type { QuadJoints, Skel, V3 } from './skel';
import type { AnimalClip, ClipContext, ClipFn, ClipKind, Traits } from './types';

/** What the hippo, the sloth and the anteater have in common with their kin, which is little enough: bodies given by numbers, a pose that knows where its bones are, and the tools their things are made with. */

export const DEG = Math.PI / 180, UP = new Vector3(0, 1, 0), AHEAD = new Vector3(0, 0, 1);
export type Place = (x: number, y: number, z: number) => V3;
/** Something worked out once for an animal's traits: the paint, which is told those only, asks a million times. */
export function once<T>(make: (t: Traits) => T): (t: Traits) => T {
  const all = new WeakMap<Traits, T>();
  return (t) => { let m = all.get(t); if (!m) all.set(t, (m = make(t))); return m; };
}
export const placed = (at: V3, s: number): Place => (x, y, z) => [at[0] + x * s, at[1] + y * s, at[2] + z * s];
/** Joints with forelegs and hind legs of their own length each, and arms that hang further out. */
export function limbs(q: QuadJoints, fore: number, hind: number): QuadJoints {
  const j: QuadJoints = JSON.parse(JSON.stringify(q)), F = j.fore, H = j.hind, fy = q.fore.ball[0], hy = q.hind.ball[0], up = (F.shoulder[0] - fy) * (fore - 1), dn = (H.hip[0] - hy) * (hind - 1);
  for (const n of ['shoulder', 'elbow', 'wrist'] as const) F[n] = [fy + (F[n][0] - fy) * fore, F[n][1]];
  for (const n of ['hip', 'knee', 'hock'] as const) H[n] = [hy + (H[n][0] - hy) * hind, H[n][1]];
  F.blade = [F.blade[0] + up, F.blade[1]];
  const at = (z: number) => lerp(dn, up, clamp((z - q.hind.hip[1]) / (q.fore.shoulder[1] - q.hind.hip[1]), 0, 1)), T = ([y, z]: [number, number]): [number, number] => [y + at(z), z];
  j.body = T(q.body); j.loin = T(q.loin); j.hips = T(q.hips); j.chest = T(q.chest); j.tail = q.tail.map(([y, z]) => [y + dn, z]);
  j.neck = q.neck.map(([y, z]) => [y + up, z]); j.head = [q.head[0] + up, q.head[1]]; j.jaw = [q.jaw[0] + up, q.jaw[1]];
  if (j.eye) j.eye = [j.eye[0], j.eye[1] + up, j.eye[2]];
  if (j.ear) j.ear = j.ear.map(([x, y, z]) => [x, y + up, z]);
  return j;
}

// ---- the body --------------------------------------------------------------------------------------------------------------------------------------
/** A place along the trunk: by a joint and so far ahead of it, how high the back is over that joint, how deep the belly under it, half the width. */
export type Band = [joint: string, ahead: number, over: number, under: number, wide: number];
export function trunk(k: Kit, bands: Band[], o: { fat?: number; join?: number; e?: number; low?: number; part?: string } = {}): void {
  const fat = o.fat ?? 0;
  k.flesh.tube({ part: o.part ?? 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: o.join ?? 0.045, e: o.e, keys: bands.map(([j, dz, up, low, wide]): TubeKey => { const [, y, z] = k.j(j), a = y + up + fat, b = Math.max(o.low ?? 0.03, y - low - fat); return { p: [0, (a + b) / 2, z + dz], r: [wide + fat, (a - b) / 2] }; }) });
}
/** A ring round a leg between two of its joints (named without the side): how far from the one to the other, its widths, and how far its middle is off that line. */
export type Ring = [a: string, b: string, v: number, r: TubeKey['r'], dx?: number, dy?: number, dz?: number];
/** One pair of legs, drawn inside `Flesh.both`: a tube through its rings, and what `more` adds to the same limb. */
export function leg(k: Kit, name: string, part: string, bones: string[], rings: Ring[], o: { join?: number; k?: number; cap?: number; more?: () => void } = {}): void {
  k.flesh.limb(name, o.join ?? 0.045, () => {
    k.flesh.tube({ part, bones: bones.map((b) => 'Left' + b), side: [1, 0, 0], k: o.k ?? 0.018, cap: o.cap ?? 0.4, keys: rings.map(([a, b, v, r, x = 0, y = 0, z = 0]) => { const p = k.j('Left' + a), q = k.j('Left' + b); return { p: [lerp(p[0], q[0], v) + x, lerp(p[1], q[1], v) + y, lerp(p[2], q[2], v) + z] as V3, r }; }) });
    o.more?.();
  });
}
export const FORE = ['Blade', 'UpperArm', 'Forearm', 'Hand', 'Paw'], HIND = ['Thigh', 'Shin', 'Foot'];
/** The half circle of folds round a limb: `n` of them `gap` apart below one another. */
export function wraps(k: Kit, x: number, y: number, z: number, r: number, n: number, gap: number, deep: number, o: { from?: number; to?: number; wide?: number; dip?: number; part?: string } = {}): void {
  for (let i = 0; i < n; i++) k.flesh.crease(Array.from({ length: 6 }, (_, j) => { const a = lerp(o.from ?? -100, o.to ?? 110, j / 5) * DEG; return [x + Math.sin(a) * r, y - i * gap - (o.dip ?? 0.005) * Math.cos(a), z + Math.cos(a) * r] as V3; }), o.wide ?? 0.008, deep, o.part ?? null);
}

// ---- the coat --------------------------------------------------------------------------------------------------------------------------------------
/** A border as fur has it: teeth `gap` long along the form that point the way the hair lies, about -0.4 to 0.7, to be added to the place where one colour gives way to the next. */
export function jag(p: Spot, gap: number, seed = 0): number {
  const v = p.along / gap + 1.6 * noise(p.x, p.y, p.z, gap * 1.7, seed) + p.side * 0.37, i = Math.floor(v), f = v - i;
  return (f < 0.74 ? f / 0.74 : (1 - f) / 0.26) * (0.45 + 0.75 * hash(i * 7.3 + p.side * 3.1 + seed)) - 0.4;
}
/** The same for a border across the form: teeth side by side round it. */
export function fringe(p: Spot, n: number, seed = 0): number {
  const v = ((p.round * p.side + 180) / 360) * n + 0.8 * noise(p.x, p.y, p.z, 0.05, seed), i = Math.floor(v), f = v - i;
  return (1 - Math.abs(f * 2 - 1)) * (0.45 + 0.75 * hash(i * 5.7 + p.side + seed)) - 0.4;
}
/** The way the pen's strokes lie, set by hand: along and across, in units. */
export const lies = (p: Spot, along: number, across: number): void => { p.along = along; p.past = 0; p.girth = 1; p.round = across / DEG; };

// ---- how they move ----------------------------------------------------------------------------------------------------------------------------------
export const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: ClipFn, more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** One of the plan's clips with something of this animal's own over it. */
export const also = (name: string, more: ClipFn, o: Partial<AnimalClip> = {}): AnimalClip => ({ ...QUADRUPED[name], ...o, fn: (p, t, u, a) => { QUADRUPED[name].fn(p, t, u, a); more(p, t, u, a); } });
/** Points of the skin with the bones that move them, by skeleton: how low a body lies in a pose. `trunk`: those the solver lays on the ground; `head`: those of the head and the jaw. */
interface Hide { at: Vector3; bones: [number, number][]; trunk: boolean; head: boolean }
const hides = new WeakMap<Skel, { all: Hide[]; nose: V3 }>();
/** How far the mouths here are open as they are modelled, degrees: `jawOpen` of each of them. */
export const AJAR = 9;
/** To be called once by a species' `parts`, for `settle`, `tidy` and `chin`; `nose` is the place of the muzzle that touches the ground when it eats. */
export function remember(k: Kit, nose: V3): void {
  const m = k.skinMesh!, n = m.pos.length / 3, { head, jaw, tail } = k.skel.roles, limb = new Set([...tail, ...k.skel.legs.flatMap((l) => [...l.bones, l.toe])].map((b) => k.skel.index[b])), face = new Set([head, jaw ?? head, 'Snout1', 'Snout2', 'Snout3'].map((b) => k.skel.index[b])), all: Hide[] = [];
  for (let v = 0; v < n; v += Math.max(1, Math.round(n / 1500))) {
    const bones: [number, number][] = [];
    for (let j = 0; j < 4; j++) if (m.sw[v * 4 + j] > 0) bones.push([m.si[v * 4 + j], m.sw[v * 4 + j]]);
    if (!limb.has(m.si[v * 4])) all.push({ at: new Vector3(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]), bones, trunk: !k.flesh.forms[m.form[v]].group, head: face.has(m.si[v * 4]) });
  }
  hides.set(k.skel, { all, nose });
  k.anchor('nose', { bone: head, at: nose, up: [0, 0.3, 1] });
}
const X = new Vector3(1, 0, 0);
/** Where the bones are in a pose as it is so far, in the animal's own units (its legs apart, which the solver brings to where their feet are asked). */
export class Now {
  q: Quaternion[] = [];
  o: Vector3[] = [];
  constructor(private p: APose, a: ClipContext) {
    const s = p.skel, t = new Quaternion();
    s.names.forEach((n, i) => {
      const own = p.turns.get(n)?.clone() ?? new Quaternion(), up = s.parent[i];
      if (up < 0) own.premultiply(t.setFromAxisAngle(AHEAD, p.roll * DEG)).premultiply(t.setFromAxisAngle(X, -p.up * DEG)).premultiply(t.setFromAxisAngle(UP, p.left * DEG));
      if (n === s.roles.jaw && p.gape) own.multiply(t.setFromAxisAngle(X, (p.gape - AJAR) * DEG));
      this.q[i] = up < 0 ? own : this.q[up].clone().multiply(own);
      this.o[i] = up < 0 ? s.at[i].clone().add(new Vector3(p.x, p.y, p.z).multiplyScalar(a.L)) : s.at[i].clone().sub(s.at[up]).applyQuaternion(this.q[up]).add(this.o[up]);
    });
  }
  /** Where a place of the standing animal has come to that goes with a bone (its joint, if none is given). */
  at(bone: string, place?: V3): Vector3 {
    const i = this.p.skel.index[bone];
    return place ? new Vector3(...place).sub(this.p.skel.at[i]).applyQuaternion(this.q[i]).add(this.o[i]) : this.o[i].clone();
  }
  private y(h: Hide): number {
    return h.bones.reduce((y, [i, w]) => y + w * h.at.clone().sub(this.p.skel.at[i]).applyQuaternion(this.q[i]).add(this.o[i]).y, 0);
  }
  /** How low the skin comes: all but the legs and the tail, or only what the solver goes by when it lays a body down. */
  lowest(trunk = false): number {
    let low = Infinity;
    for (const h of hides.get(this.p.skel)?.all ?? []) if (!trunk || h.trunk) low = Math.min(low, this.y(h));
    return isFinite(low) ? low : 0;
  }
  /** The lowest point of the head, and how far ahead of the neck's root it is. */
  chin(): { y: number; ahead: number } {
    const root = this.at(this.p.skel.roles.neck[0]), v = new Vector3();
    let y = Infinity, ahead = 0.1;
    for (const h of hides.get(this.p.skel)?.all ?? []) if (h.head) { const g = this.y(h); if (g < y) (y = g), (ahead = this.at(this.p.skel.names[h.bones[0][0]], h.at.toArray() as V3).sub(v.copy(root)).setY(0).length()); }
    return { y, ahead };
  }
}
/** A deep jaw kept out of the ground: lifted at the neck where the head hangs low, or held as much higher where the muzzle is brought down to eat. */
export function chin(p: APose, a: ClipContext, clear = 0.008): void {
  const s = p.skel, hide = hides.get(s);
  if (!hide || Math.abs(p.roll) > 50) return;
  if (p.muzzle) {
    const J = s.index[s.roles.jaw!], jaw = s.at[J], n = new Vector3(...hide.nose), head = s.at[s.index[s.roles.head]], own = p.turns.get(s.roles.head) ?? new Quaternion(), g = new Quaternion().setFromAxisAngle(X, (p.gape - AJAR) * DEG), q = new Quaternion(), was = p.muzzle, face = hide.all.filter((h) => h.head).map((h) => { const v = h.at.clone(); return (h.bones[0][0] === J ? v.sub(jaw).applyQuaternion(g).add(jaw) : v).sub(n).applyQuaternion(own); });
    // (steeply if it can; a head too big for its neck is laid down flatter)
    for (let f = 1; f >= 0; f -= 0.2) {
      q.setFromAxisAngle(X, -was.pitch * f * DEG);
      const goal = Math.max(was.y * a.L, clear - face.reduce((y, v) => Math.min(y, v.clone().applyQuaternion(q).y), 0)), now = new Now(p, a), at = now.at(s.roles.head), long = at.distanceTo(now.at(s.roles.neck[0])), up = goal - at.y - n.clone().sub(head).applyQuaternion(own).applyQuaternion(q).y;
      if (up > 0.55 * long && f > 0.1) continue;
      p.muzzle = { ...was, y: goal / a.L, pitch: was.pitch * f };
      if (up > 0) p.neck({ up: (Math.min(1, up / long) / DEG) * 1.2 * was.k });
      return;
    }
    return;
  }
  for (let i = 0; i < 5; i++) {
    const now = new Now(p, a), c = now.chin(), y = c.y - (p.lie > 0 ? p.lie * (now.lowest(true) + p.sink * a.L) : 0) - clear;
    if (y >= 0) return;
    p.neck({ up: Math.min(30, (1.1 * Math.atan2(-y, Math.max(0.06, c.ahead))) / DEG) });
  }
}
/** The trunk let down or lifted until its lowest place is on the ground, `k` of the way. */
export const settle = (p: APose, a: ClipContext, k = 1, sink = 0.02): void => void (p.y += k * (-new Now(p, a).lowest() / a.L - sink));
/** A foot brought to a place, `k` of the way from where it stands; it hangs from its leg. */
export function reach(p: APose, a: ClipContext, id: string, to: Vector3, k = 1, o: Partial<LegPose> = {}): void {
  const l = p.skel.legs.find((q) => q.id === id)!, r = p.skel.at[p.skel.index[l.toe]], g = p.legs[id];
  p.leg(id, { out: lerp(g.out, ((to.x - r.x) * l.side) / a.L, k), up: lerp(g.up, (to.y - r.y) / a.L, k), ahead: lerp(g.ahead, (to.z - r.z) / a.L, k), flat: lerp(g.flat, 0, k), free: 0, ...o });
}
/** No part of the trunk or the head in the ground, and no foot asked for further than its leg is long (it leaves the ground instead). `floor` false for one that hangs or swims. */
export function tidy(p: APose, a: ClipContext, floor = true): void {
  if (p.lie > 0 || p.muzzle) return;
  if (floor) { const low = new Now(p, a).lowest() - 0.004; if (low < 0) p.y -= low / a.L; }
  const now = new Now(p, a), s = p.skel;
  for (const l of s.legs) {
    const g = p.legs[l.id];
    if (g.free >= 1) continue;
    const js = [...l.bones, l.toe].map((b) => s.at[s.index[b]]), long = 0.95 * js.slice(1).reduce((n, j, i) => n + j.distanceTo(js[i]), 0), foot = js[js.length - 1], hip = now.at(l.bones[0]), to = new Vector3(foot.x + g.out * l.side * a.L, foot.y + g.up * a.L, foot.z + g.ahead * a.L), d = to.clone().sub(hip), far = d.length();
    if (far > long) to.copy(hip).addScaledVector(d, long / far), (g.out = ((to.x - foot.x) * l.side) / a.L), (g.up = (to.y - foot.y) / a.L), (g.ahead = (to.z - foot.z) / a.L);
  }
}
/** Up on its hind legs, `k` of the way: `up` degrees nose up, the hips over the feet, `crouch` how far its knees are bent (0 to 1), `tip` degrees up on its toes; the head goes on looking ahead. */
export function upright(p: APose, a: ClipContext, k: number, o: { up?: number; crouch?: number; ahead?: number; arch?: number; tip?: number; tail?: number; wide?: number } = {}): void {
  const s = p.skel, hip = s.j('LeftThigh'), kn = s.j('LeftShin'), ho = s.j('LeftFoot'), bt = s.j('LeftToe'), long = Math.hypot(hip[1] - kn[1], hip[2] - kn[2]) + Math.hypot(kn[1] - ho[1], kn[2] - ho[2]), up = o.up ?? 76, tip = (o.tip ?? 0) * DEG, sole = Math.hypot(ho[1] - bt[1], ho[2] - bt[2]);
  p.up += up * k;
  p.spine({ arch: (o.arch ?? 8) * k });
  p.hips(10 * k);
  p.tail({ up: (o.tail ?? 0.78) * up * k });
  p.neck({ up: -0.5 * up * k }).head({ up: -0.42 * up * k });
  const now = new Now(p, a).at('LeftThigh'), y = lerp(hip[1], ho[1] * 0.6 + sole * Math.sin(tip) + (0.96 - 0.34 * (o.crouch ?? 0.3)) * long, k), z = lerp(hip[2], lerp(ho[2], bt[2], 0.45 + 0.4 * Math.sin(tip)) + (o.ahead ?? 0) * a.L, k);
  p.y += (y - now.y) / a.L;
  p.z += (z - now.z) / a.L;
  p.shift('H', { out: (o.wide ?? 0.06) * k, toe: 10 * k, splay: 10 * k, tip: (o.tip ?? 0) * k });
  p.leg('H', { lay: k * (1 - Math.min(1, (o.tip ?? 0) / 30)) });
}
/** On its rump with its back `up` degrees and its hind feet before it, `k` of the way; the head goes on looking ahead. */
export function squat(p: APose, a: ClipContext, k: number, o: { up?: number; arch?: number; out?: number; splay?: number; feet?: number } = {}): void {
  const up = o.up ?? 58;
  p.up += up * k;
  p.spine({ arch: (o.arch ?? 26) * k });
  p.hips(26 * k);
  p.tail({ up: (0.66 * up + 38) * k, curl: -56 * k });
  p.neck({ up: -0.4 * up * k }).head({ up: -0.38 * up * k });
  settle(p, a, k);
  const hip = new Now(p, a).at('LeftThigh'), bt = p.skel.j('LeftToe');
  // (the feet stay where they stood, and the rump comes to them)
  p.z += k * ((bt[2] - hip.z) / a.L - (o.feet ?? 0.42));
  p.shift('H', { out: (o.out ?? 0.2) * k, splay: (o.splay ?? 34) * k, toe: 16 * k });
  p.leg('H', { lay: k });
}
/** Both forefeet somewhere before it: `ahead` and `up` from between the shoulders, `apart` from the middle, in leg lengths as the world has them (turned with `p.left` only). `own` moves one of them (1 the left): out, up, ahead. */
export function hands(p: APose, a: ClipContext, k: number, at: { ahead: number; up: number; apart: number; curl?: number; splay?: number }, own?: (side: 1 | -1) => V3): void {
  const now = new Now(p, a), mid = now.at('LeftUpperArm').lerp(now.at('RightUpperArm'), 0.5), turn = new Quaternion().setFromAxisAngle(UP, p.left * DEG);
  for (const [id, g] of [['FL', 1], ['FR', -1]] as const) {
    const [x, y, z] = own?.(g) ?? [0, 0, 0];
    reach(p, a, id, new Vector3((at.apart + x) * g, at.up + y, at.ahead + z).multiplyScalar(a.L).applyQuaternion(turn).add(mid), k, { curl: (at.curl ?? 40) * k, splay: (at.splay ?? 12) * k });
  }
}
export { carried };

// ---- what they wear --------------------------------------------------------------------------------------------------------------------------------
/** A frame to make a thing in: at a place, +Y out of it (`n`), +Z the way `ahead` says. */
export function frameAt(p: V3 | Vector3, n: V3 | Vector3, ahead: V3 | Vector3 = AHEAD): Matrix4 {
  const y = v3(n).normalize(), z = v3(ahead);
  z.addScaledVector(y, -z.dot(y));
  if (z.lengthSq() < 1e-6) z.set(1, 0, 0).addScaledVector(y, -y.x);
  z.normalize();
  return new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z).setPosition(v3(p));
}
/** Points of a frame, their distances times `s`. */
export const inside = (m: Matrix4, s = 1) => (x: number, y: number, z: number): Vector3 => new Vector3(x * s, y * s, z * s).applyMatrix4(m);
/** A ball with corners: a pouch, a cushion, a loaf. `square` 0 is a ball. */
export function pad(k: Kit, channel: string, m: Matrix4, r: V3, skin: Skin | ((p: Vector3) => Skin), square = 0.6, warp?: (p: Vector3) => void): void {
  const e = 1 - square;
  ball(k.sink(channel), m.clone().scale(new Vector3(...r)), skin, { rows: 10, cols: k.n(16), warp: (p) => { for (const c of ['x', 'y', 'z'] as const) p[c] = Math.sign(p[c]) * Math.pow(Math.abs(p[c]), e); p.divideScalar(Math.max(1, p.length() / 1.35)); warp?.(p); } });
}
/** A turned thing in a frame: `prof` its [half width, height] from below upward. */
export const turned = (k: Kit, channel: string, m: Matrix4, prof: [number, number][], skin: Skin | ((p: Vector3) => Skin), cols = 18, warp?: (p: Vector3, a: number, i: number) => void): void => lathe(k.sink(channel), prof, m, skin, { cols: k.n(cols), warp });
/** A thin plate in a frame, its outline by the angle round it: a leaf, a petal, a patch. `dome` lifts its middle. */
export const plate = (k: Kit, channel: string, m: Matrix4, outline: (a: number) => number, thick: number, skin: Skin, o: { dome?: number; cols?: number; wave?: (p: Vector3, a: number) => number } = {}): void => lathe(k.sink(channel), [[0.001, -thick], [0.55, -thick], [1, -thick * 0.4], [1, thick * 0.4], [0.55, thick], [0.001, thick]], m, skin, { cols: o.cols ?? 24, warp: (p, a) => { const r = outline(a), f = Math.hypot(p.x, p.z); p.x *= r; p.z *= r; p.y += (o.dome ?? 0) * (1 - f * f) + (o.wave?.(p, a) ?? 0); } });
/** A ring of wire, or a hem. */
export const hoop = (k: Kit, channel: string, m: Matrix4, r: number, w: number, skin: Skin | ((p: Vector3) => Skin), squash = 1, n = 20): void => sweep(k.sink(channel), Array.from({ length: n }, (_, i) => new Vector3(Math.cos((i / n) * TAU) * r, 0, Math.sin((i / n) * TAU) * r * squash).applyMatrix4(m)), w, skin, { closed: true, cols: 6 });
/** A round stud with its shine. */
export function stud(k: Kit, channel: string, q: RingPoint, r: number, skin: Skin = k.skinAt(q.p)): void {
  k.bead(channel, q.p, [r, r, r * 0.55], skin, { rows: 5, cols: 9, turn: [-Math.asin(clamp(q.n.y, -1, 1)) / DEG, Math.atan2(q.n.x, q.n.z) / DEG, 0] });
}
/** A flat ribbon through points: `wide` across, lying against `n`. */
export function ribbon(k: Kit, channel: string, pts: (V3 | Vector3)[], wide: number | ((f: number) => number), thick: number, n: Vector3, skin: Skin | ((p: Vector3) => Skin) = k.skinAt): void {
  const c = curve(pts.map(v3)), m = Math.max(5, pts.length * 3), line = Array.from({ length: m + 1 }, (_, i) => c(i / m));
  sweep(k.sink(channel), line, (f) => [thick, typeof wide === 'number' ? wide : wide(f)], skin, { cols: 8, caps: true, up: n });
}
/** A way down over the body from a place: `len` in all, never nearer than `off` to the skin. */
export function hang(k: Kit, from: Vector3, dir: Vector3, len: number, off: number, n = 5): Vector3[] {
  const out = [from.clone()], d = dir.clone().normalize();
  for (let i = 1; i <= n; i++) { const p = out[i - 1].clone().addScaledVector(d, len / n), q = k.flesh.onto(p); if (p.clone().sub(q.p).dot(q.n) < off) p.copy(q.p).addScaledVector(q.n, off); out.push(p); }
  return out;
}
/** A strap laid along the skin through points near it, its face out; its fur is pressed flat. */
export function lash(k: Kit, channel: string, way: (V3 | Vector3)[], o: { wide: number; thick: number; off?: number; trunk?: boolean; skin?: Skin; n?: number }): RingPoint[] {
  const c = curve(way.map(v3)), n = o.n ?? 18, got = Array.from({ length: n + 1 }, (_, i) => k.flesh.onto(c(i / n), o.trunk)), prof: [number, number][] = [[-1, -0.4], [-1, 0.75], [-0.8, 1], [0.8, 1], [1, 0.75], [1, -0.4]], P = new Float32Array(prof.length * (n + 1) * 3), H = new Float32Array(P.length), off = o.off ?? 0.002, skins = got.map((q) => o.skin ?? (o.trunk ? k.trunkAt(q.p) : k.skinAt(q.p)));
  got.forEach((q, j) => {
    const side = got[Math.min(n, j + 1)].p.clone().sub(got[Math.max(0, j - 1)].p).cross(q.n).normalize();
    prof.forEach(([a, b], i) => { const p = q.p.clone().addScaledVector(side, (a * o.wide) / 2).addScaledVector(q.n, off + b * o.thick), m = (i * (n + 1) + j) * 3; P.set([p.x, p.y, p.z], m); H.set([q.n.x, q.n.y, q.n.z], m); });
  });
  addGrid(k.sink(channel), prof.length, n + 1, P, (_i, j) => skins[j], { hint: H });
  k.press(got.map((q) => q.p), Math.max(0.02, o.wide * 0.7));
  return got.map((q) => ({ p: q.p.clone().addScaledVector(q.n, off + o.thick), n: q.n }));
}
/** A piece laid on the body round a place: a pocket, a badge, a plate. `r` is half its width and height, `square` 0 round to 1 with corners, `bulge` how far its middle stands out. Gives points of its outside by place on it (-1 to 1). */
export function patch(k: Kit, channel: string, at: V3 | Vector3, o: { r: [number, number]; up?: Vector3; square?: number; off?: number; thick: number; bulge?: number; hem?: string; edge?: number; skin?: Skin | ((p: Vector3) => Skin); trunk?: boolean; cols?: number }): (u: number, v: number, lift?: number) => RingPoint {
  const c = k.flesh.onto(at, o.trunk), y = (o.up ?? UP).clone(), e = 2 + 8 * (o.square ?? 0), off = (o.off ?? 0.004) + o.thick, cols = k.n(o.cols ?? 20);
  y.addScaledVector(c.n, -y.dot(c.n)).normalize();
  const x = new Vector3().crossVectors(y, c.n), skin = o.skin ?? k.skinAt, place = (u: number, v: number, lift = 0): RingPoint => {
    const q = k.flesh.onto(c.p.clone().addScaledVector(x, u * o.r[0]).addScaledVector(y, v * o.r[1]), o.trunk), n = q.n.lerp(c.n, 0.4).normalize();
    return { p: q.p.addScaledVector(n, off + lift + (o.bulge ?? 0) * Math.max(0, 1 - (u * u + v * v) * 0.9)), n };
  };
  const round = (a: number): [number, number] => { const p = Math.cos(a), q = Math.sin(a), l = Math.pow(Math.pow(Math.abs(p), e) + Math.pow(Math.abs(q), e), -1 / e); return [p * l, q * l]; };
  sheet(k.sink(channel), 5, cols, (u, v, out) => { const [p, q] = round(u * TAU); out.copy(place(p * Math.max(0.01, v), q * Math.max(0.01, v)).p); }, (p) => (typeof skin === 'function' ? skin(p) : skin), c.n, true);
  const w = o.edge ?? o.thick * 0.8, rim = Array.from({ length: cols }, (_, i) => { const [p, q] = round((i / cols) * TAU), m = place(p, q); return m.p.addScaledVector(m.n, -w * 0.45); });
  sweep(k.sink(o.hem ?? channel), rim, w, skin, { closed: true, cols: 6 });
  k.press([-0.7, 0, 0.7].flatMap((u) => [-0.7, 0, 0.7].map((v) => place(u, v).p)), Math.max(0.02, Math.min(...o.r) * 0.8));
  return place;
}
/** The head's own frame for hats: over the skull between the ears, `r` half as wide as the skull is there; places in it are in that measure. */
export function crown(k: Kit, tilt = 0): { at: (x: number, y: number, z: number) => Vector3; m: Matrix4; r: number; skin: Skin } {
  const a = k.need('hat'), m = frameAt(a.at, a.up, a.ahead).multiply(new Matrix4().makeRotationX(tilt * DEG));
  return { at: inside(m, a.r), m: m.clone().scale(new Vector3(a.r, a.r, a.r)), r: a.r, skin: k.on(a.bone) };
}
/** The middle line of the trunk for what lies over the back, 0 over the hind legs and 1 over the shoulders. */
export function over(k: Kit, from: number, to: number, n = 7): V3[] {
  const z0 = k.j('LeftThigh')[2] - 0.06, z1 = k.j('LeftUpperArm')[2] + 0.02, [ya, yb] = [k.j('Hips')[1], k.j('Chest')[1]];
  return Array.from({ length: n }, (_, i) => { const f = lerp(from, to, i / (n - 1)), z = lerp(z0, z1, f), y = lerp(ya, yb, f) - 0.03, top = k.flesh.hit([0, y, z], [0, 1, 0], 2, true), low = k.flesh.hit([0, y, z], [0, -1, 0], 2, true); return [0, top && low ? top.y * 0.55 + low.y * 0.45 : y, z] as V3; });
}
/** A bow: two loops, a knot and two tails, in a frame (+Y out of what it sits on, +X along it). */
export function bow(k: Kit, channel: string, m: Matrix4, r: number, skin: Skin | ((p: Vector3) => Skin), knot = channel): void {
  const P = inside(m, r);
  for (const s of [1, -1]) {
    sweep(k.sink(channel), [P(0, 0.1, 0), P(s * 0.35, 0.42, 0.02), P(s * 0.85, 0.52, 0), P(s * 1.12, 0.22, 0), P(s * 0.86, -0.02, 0), P(s * 0.38, 0.02, 0), P(0, 0.08, 0)], (f) => [r * 0.05, r * (0.16 + 0.3 * Math.sin(Math.PI * f))], skin, { cols: 8, caps: true, up: UP.clone().transformDirection(m) });
    ribbon(k, channel, [P(s * 0.05, 0.06, 0.1), P(s * 0.3, 0.12, 0.5), P(s * 0.52, 0.02, 1.0), P(s * 0.6, 0.06, 1.35)], (f) => r * (0.12 + 0.15 * f), r * 0.045, UP.clone().transformDirection(m), skin);
  }
  pad(k, knot, m.clone().multiply(new Matrix4().makeTranslation(0, r * 0.14, 0)), [r * 0.2, r * 0.2, r * 0.24], skin, 0.3);
}
export const rot = (x: number, y = 0, z = 0): Matrix4 => new Matrix4().makeRotationZ(z * DEG).multiply(new Matrix4().makeRotationY(y * DEG)).multiply(new Matrix4().makeRotationX(x * DEG));
/** All of a species' clips over the plan's, with no jaw in the ground and no leg asked for more than its length. */
export const tidied = (own: Record<string, AnimalClip | null>): Record<string, AnimalClip | null> => Object.fromEntries(Object.entries({ ...QUADRUPED, ...own }).map(([n, c]) => [n, neat(n, c)]));
export const neat = (name: string, c: AnimalClip | null): AnimalClip | null => (!c || name === 'Stand' || c.kind === 'water' ? c : { ...c, fn: (p, t, u, a) => { c.fn(p, t, u, a); if (!p.through) chin(p, a), tidy(p, a); } });
export { smoothstep };
/** Gathered cloth that stands out from a ring of points: tulle, a frill, a petal collar. `out` says which way and how far it goes at each of them, `folds` how many pleats go round and `deep` how deep they are at the edge. */
export function frill(k: Kit, channel: string, ring: RingPoint[], out: (q: RingPoint, i: number) => Vector3, along: Vector3, folds: number, deep: number, thick: number, skin: (p: Vector3) => Skin = k.skinAt): void {
  const n = ring.length, skins = ring.map((q) => skin(q.p)), at = (u: number, v: number, lift: number, o: Vector3): void => {
    const f = (((u % 1) + 1) % 1) * n, i = Math.floor(f) % n, j = (i + 1) % n, t = f - Math.floor(f), d = out(ring[i], i).lerp(out(ring[j], j), t);
    o.copy(ring[i].p).lerp(ring[j].p, t).addScaledVector(d, v).addScaledVector(along, deep * Math.sin(u * TAU * folds) * Math.pow(v, 0.7) + lift);
  };
  for (const s of [1, -1]) sheet(k.sink(channel), 4, folds * 6, (u, v, o) => at(u, v, (s * thick) / 2, o), (_p, u) => skins[Math.round(u * n) % n], along.clone().multiplyScalar(s), true);
}
/** A forefoot that digs, at `s` of its round: down and out ahead, and the earth drawn back under the belly. */
export function scoop(p: APose, id: string, s: number, k = 1): void {
  const v = s - Math.floor(s), back = v < 0.55, e = back ? smoothstep(0, 0.55, v) : 1 - smoothstep(0.55, 1, v), w = smoothstep(0, 0.12, v) * (1 - smoothstep(0.43, 0.55, v)), up = back ? 0 : Math.sin((Math.PI * (v - 0.55)) / 0.45);
  p.leg(id, { ahead: lerp(0.42, -0.22, e) * k, up: (0.03 * w + 0.3 * up) * k, flat: 1 - 0.8 * k, curl: (20 + 14 * w - 14 * up) * k, flex: 46 * up * k, out: 0.04 * k });
}

/** A mouth, as `Flesh.mouth` takes it. */
export interface Mouth { corner: V3; tip: V3; open: number; gap: number; sag?: number }
/**
 * Its lips drawn to a pixel, for the top of the paint. What the mesh knows of a cut is one cell coarse and its edge drips: what is
 * mouth goes by which way a place faces, into the gap or out of the cheek. `from` is how squarely it has to.
 */
export function lips(p: Spot, m: Mouth, from = 0.8): void {
  if (p.on || p.cut !== 'mouth') return;
  const dy = m.tip[1] - m.corner[1], dz = m.tip[2] - m.corner[2], l = Math.hypot(dy, dz), cy = dy / l, cz = dz / l, qy = p.y - m.corner[1], qz = p.z - m.corner[2], f = qy * cy + qz * cz, u = clamp(f / (l * 1.6), 0, 1), off = qy * cz - qz * cy + (m.sag ?? 0) * 4 * u * (1 - u);
  const into = -Math.sign(off) * (p.ny * cz - p.nz * cy), ahead = p.ny * cy + p.nz * cz;
  if (into < from && !(f < m.gap * 1.5 && ahead > from)) p.cut = null;
}
