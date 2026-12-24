import { Quaternion, Vector3 } from 'three';
import { addGrid } from '../core/builder';
import { lerp, TAU } from '../core/math';
import type { Skin } from '../core/bones';
import type { Flesh, TubeKey } from './flesh';
import { type Kit, v3 } from './kit';
import { APose, wave } from './pose';
import type { Skel, V3 } from './skel';
import type { AnimalClip, ClipKind } from './types';

/**
 * What seals and turtles have in common: they are at home on land and in the water, on limbs that are paddles.
 *
 * **Limbs.** `limb` makes the bones of a pair: a bone the limb hangs by (`Fin` before, `Stern` behind), then the upper
 * and the lower arm down to the wrist, which the solver keeps on the ground, then the blade (`Palm`, `Tips`; `Sole`,
 * `Toes`). In a clip the feet stay where they stand, as with any animal; `aim` takes a limb off the ground and points
 * its arm and its blade any way that is wanted, said in the space of the trunk it hangs on.
 *
 * **The line of the body.** `line(p, { body, chest, neck, head, loin, … }, k)` says how steeply every piece of the back
 * goes, so one clip fits a seal that lies and a sea lion that stands: both are straight in the water and both are a
 * banana in the sun. `gaze` points the head whatever is under it does.
 */
const DEG = Math.PI / 180, X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);

export const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** Clips of an animal's plan it has no use for. */
export const none = (...names: string[]): Record<string, null> => Object.fromEntries(names.map((n) => [n, null]));

// ---- limbs ---------------------------------------------------------------------------------------------------------------------------------------
export const FORE = ['Fin', 'UpperArm', 'Forearm', 'Hand', 'Palm', 'Tips'], HIND = ['Stern', 'Thigh', 'Shin', 'Foot', 'Sole', 'Toes'], CROOK = { F: 'Elbow', H: 'Knee' };
export interface LimbJoints {
  root: V3;
  elbow: V3;
  /** What stands on the ground: the heel of the hand. */
  wrist: V3;
  /** Where the blade begins (just past the wrist), where it bends, and its end. */
  palm: V3;
  tips: V3;
  end: V3;
  /** The way out of the blade's upper side as it lies. */
  top?: V3;
  /** A bone more in its elbow (`Elbow`, `Knee`), so that `fold` can shut the limb any way there is room for it. */
  crook?: boolean;
}
const tops = new WeakMap<Skel, Record<string, { arm: Vector3; blade: Vector3; top: Vector3 }>>();
const ends = new WeakMap<Skel, Record<string, Vector3>>();
/** A pair of limbs on a bone of the trunk. `stands` false: nothing of it is put on the ground by the solver, it only trails. */
export function limb(s: Skel, which: 'F' | 'H', parent: string, j: LimbJoints, stands = true): void {
  const n = which === 'F' ? FORE : HIND;
  s.pair(n[0], parent, j.root).pair(n[1], n[0], j.root);
  if (j.crook) s.pair(CROOK[which], n[1], j.elbow);
  s.pair(n[2], j.crook ? CROOK[which] : n[1], j.elbow).pair(n[3], n[2], j.wrist).pair(n[4], n[3], j.palm).pair(n[5], n[4], j.tips);
  if (stands) for (const [side, sg, c] of [['Left', 1, 'L'], ['Right', -1, 'R']] as const) s.legs.push({ id: which + c, side: sg, kind: which === 'F' ? 'fore' : 'hind', bones: [side + n[1], side + n[2]], toe: side + n[3] });
  const blade = v3(j.end).sub(v3(j.palm)).normalize(), top = v3(j.top ?? [0, 1, 0]);
  top.addScaledVector(blade, -top.dot(blade)).normalize();
  ends.set(s, { ...ends.get(s), [which]: v3(j.end).sub(v3(j.tips)) });
  tops.set(s, { ...tops.get(s), [which]: { arm: v3(j.wrist).sub(v3(j.root)).normalize(), blade, top } });
}
export interface Aim {
  /** Which way the arm goes from its shoulder, on the left side: [1, 0, 0] out, [0, 0, -1] back along the body. */
  arm?: V3;
  /** Which way the blade goes from the wrist (the arm's), and what its upper side is turned to. */
  blade?: V3;
  face?: V3;
  /** The end of the blade bent to its upper side, degrees. */
  curl?: number;
  /** The elbow folded, degrees about the animal's own X. */
  elbow?: number;
  /** The directions are said for a trunk that lies level, not for one as it is modelled: for what swims or lies. */
  flat?: boolean;
}
const _a = new Quaternion(), _m = new Vector3();
const basis = (z: Vector3, y: Vector3): Quaternion => { const x = new Vector3().crossVectors(y, z), q = new Quaternion(), w = 1 + x.x + y.y + z.z; if (w > 1e-4) return q.set(y.z - z.y, z.x - x.z, x.y - y.x, w).normalize(); if (x.x > y.y && x.x > z.z) return q.set(1 + x.x - y.y - z.z, x.y + y.x, z.x + x.z, y.z - z.y).normalize(); if (y.y > z.z) return q.set(x.y + y.x, 1 + y.y - x.x - z.z, y.z + z.y, z.x - x.z).normalize(); return q.set(z.x + x.z, y.z + z.y, 1 + z.z - x.x - y.y, x.y - y.x).normalize(); };
const lay = (p: APose, bone: string, q: Quaternion, k: number): void => { if (!p.skel.has(bone)) return; const e = new Quaternion().slerp(q, k), at = p.turns.get(bone); if (at) at.multiply(e); else p.turns.set(bone, e); };
/** A limb taken off the ground, `k` of the way, and pointed: one side ('L', 'R') or both alike (''). */
export function aim(p: APose, which: 'F' | 'H', side: 'L' | 'R' | '', o: Aim, k = 1): void {
  if (!side) return aim(p, which, 'L', o, k), aim(p, which, 'R', o, k);
  const r = tops.get(p.skel)?.[which];
  if (!r || k <= 0) return;
  const g = side === 'L' ? 1 : -1, n = which === 'F' ? FORE : HIND, S = g > 0 ? 'Left' : 'Right', m = (v: Vector3): Vector3 => new Vector3(v.x * g, v.y, v.z), rest = o.flat ? restLine(p.skel) : null, tilt = rest ? (which === 'F' ? -(rest.front[0] ?? 0) : rest.back[rest.back.length - 1] ?? 0) * DEG : 0, to = (v: V3): Vector3 => new Vector3(v[0] * g, v[1], v[2]).normalize().applyAxisAngle(X, tilt);
  const a0 = m(r.arm), a1 = o.arm ? to(o.arm) : a0, b0 = m(r.blade), t0 = m(r.top), b1 = o.blade ? to(o.blade) : a1.clone(), t1 = o.face ? to(o.face) : t0.clone();
  t1.addScaledVector(b1, -t1.dot(b1));
  if (t1.lengthSq() < 1e-4) t1.set(0, 0, 1).addScaledVector(b1, -b1.z);
  t1.normalize();
  const fin = new Quaternion().setFromUnitVectors(a0, a1), bent = fin.clone().multiply(_a.setFromAxisAngle(X, -(o.elbow ?? 0) * DEG));
  lay(p, S + n[0], fin, k);
  const l = p.legs[which + side];
  if (l) (l.free = Math.max(l.free, k)), (l.joints = [0, o.elbow ?? 0, 0]);
  else if (o.elbow) p.turn(S + n[2], -o.elbow * k);
  lay(p, S + n[4], bent.invert().multiply(basis(b1, t1)).multiply(basis(b0, t0).invert()), k);
  if (o.curl) curl(p, which, side, o.curl * k);
}
/**
 * A limb with a `crook` taken off the ground and shut like a pocket knife, `k` of the way: which way its upper arm, its
 * lower arm and its blade go (on the left side, in the space of the trunk as it is modelled), and what the blade's upper side is turned to.
 */
export function fold(p: APose, which: 'F' | 'H', side: 'L' | 'R' | '', o: { upper: V3; lower: V3; blade?: V3; face?: V3 }, k = 1): void {
  if (!side) return fold(p, which, 'L', o, k), fold(p, which, 'R', o, k);
  const r = tops.get(p.skel)?.[which], g = side === 'L' ? 1 : -1, n = which === 'F' ? FORE : HIND, S = g > 0 ? 'Left' : 'Right', s = p.skel, l = p.legs[which + side];
  if (!r || k <= 0 || !s.has(S + CROOK[which])) return;
  const at = (b: string): Vector3 => s.at[s.index[S + b]], m = (v: Vector3): Vector3 => new Vector3(v.x * g, v.y, v.z).normalize(), to = (v: V3): Vector3 => m(v3(v)), fin = new Quaternion().setFromUnitVectors(at(n[2]).clone().sub(at(n[1])).normalize(), to(o.upper)), crook = new Quaternion().setFromUnitVectors(at(n[3]).clone().sub(at(n[2])).normalize(), to(o.lower).applyQuaternion(fin.clone().invert()));
  lay(p, S + n[0], fin, k);
  lay(p, S + CROOK[which], crook, k);
  if (l) (l.free = Math.max(l.free, k)), (l.joints = [0, 0, 0]);
  const b1 = to(o.blade ?? o.lower), t1 = to(o.face ?? [0, 1, 0]);
  t1.addScaledVector(b1, -t1.dot(b1));
  if (t1.lengthSq() < 1e-4) t1.set(0, 0, 1).addScaledVector(b1, -b1.z);
  lay(p, S + n[4], fin.multiply(crook).invert().multiply(basis(b1, t1.normalize())).multiply(basis(m(r.blade), m(r.top)).invert()), k);
}
/** The end of a blade bent to its upper side. */
export function curl(p: APose, which: 'F' | 'H', side: 'L' | 'R' | '', deg: number): void {
  if (!side) return curl(p, which, 'L', deg), curl(p, which, 'R', deg);
  const r = tops.get(p.skel)?.[which], g = side === 'L' ? 1 : -1;
  if (!r || !deg) return;
  _m.crossVectors(r.blade, r.top);
  // (a turn is the other way round in the mirror)
  lay(p, (g > 0 ? 'Left' : 'Right') + (which === 'F' ? 'Tips' : 'Toes'), new Quaternion().setFromAxisAngle(new Vector3(_m.x, _m.y * g, _m.z * g).normalize(), deg * DEG), 1);
}

// ---- the line of the body --------------------------------------------------------------------------------------------------------------------------
export interface Line {
  /** Degrees each piece goes up on its way ahead: the trunk about its root, the breast, the neck (one for all of it, or from its root on). */
  body?: number;
  chest?: number;
  neck?: number | number[];
  /** The head: 0 looks level. */
  head?: number;
  /** Degrees each piece goes up on its way back: from the loin to the end. */
  loin?: number;
  rump?: number;
  hips?: number;
}
interface Rest { body: number; front: number[]; back: number[] }
const rests = new WeakMap<Skel, Rest>();
/** How steeply the pieces of the back go as the animal is modelled. */
export function restLine(s: Skel): Rest {
  let r = rests.get(s);
  if (!r) {
    const at = (n: string) => s.at[s.index[n]], rise = (a: string, b: string, ahead: 1 | -1) => { const p = at(a), q = at(b); return Math.atan2(q.y - p.y, (q.z - p.z) * ahead) / DEG; }, root = s.names[0], F = [...s.roles.front, ...s.roles.neck, s.roles.head], B = [...s.roles.back, s.roles.tail[0]].filter(Boolean);
    r = { body: F.length ? rise(root, F[0], 1) : 0, front: F.slice(0, -1).map((b, i) => rise(b, F[i + 1], 1)), back: B.slice(0, -1).map((b, i) => rise(b, B[i + 1], -1)) };
    rests.set(s, r);
  }
  return r;
}
/** The back laid along a line, `k` of the way from how it is modelled. What is not said goes on as what is before it. Twice adds up. */
export function line(p: APose, o: Line, k = 1): void {
  const s = p.skel, r = restLine(s), { front, neck, back, head } = s.roles, c0 = o.body === undefined ? 0 : -(o.body - r.body) * k;
  p.up -= c0;
  let c = c0;
  const nk = o.neck, neckAt = (i: number): number | undefined => (nk === undefined || typeof nk === 'number' ? nk : lerp(nk[Math.floor((i / Math.max(1, neck.length - 1)) * (nk.length - 1))], nk[Math.min(nk.length - 1, Math.floor((i / Math.max(1, neck.length - 1)) * (nk.length - 1)) + 1)], ((i / Math.max(1, neck.length - 1)) * (nk.length - 1)) % 1));
  [...front, ...neck].forEach((b, i) => {
    const to = i < front.length ? o.chest : neckAt(i - front.length);
    if (to === undefined) return;
    const d = -(to - r.front[i]) * k;
    p.turn(b, d - c);
    c = d;
  });
  if (o.head !== undefined) p.turn(head, -o.head * k - c);
  c = c0;
  back.forEach((b, i) => {
    const to = [o.loin, o.rump, o.hips][Math.min(2, i)];
    if (to === undefined) return;
    const d = (to - r.back[i]) * k;
    p.turn(b, d - c);
    c = d;
  });
}
/** Rolled about the line it lies along, not about the one it is modelled on: what stands steep would go round like a top. Say it after `line`; left side up. */
export function over(p: APose, deg: number): void {
  p.turn(p.skel.names[0], -p.up);
  p.up = 0;
  p.roll += deg;
}
/** So many degrees up ahead for each piece of the trunk, over how it lies: `at` 0 the tail, 1 the breast. A wave that runs along it is `(at) => 10 * wave(u - 0.5 * at)`. */
export function ripple(p: APose, fn: (at: number) => number): void {
  const { front, back } = p.skel.roles, B = back.length, n = B + front.length - 1 || 1, root = fn((B - 0.5) / n), v = (j: number): number => fn(j / n) - root;
  p.up += root;
  // (what turns a piece turns all that hangs on it, so each takes only what it is more than the last)
  back.forEach((b, i) => p.turn(b, -(v(B - 1 - i) - (i ? v(B - i) : 0))));
  front.forEach((b, i) => p.turn(b, -(v(B + i) - (i ? v(B + i - 1) : 0))));
}
/** How a bone lies in the animal's space, by the pose alone (not the legs' own bones, which the solver sets). */
export function turned(p: APose, bone: string): Quaternion {
  const s = p.skel, chain: number[] = [];
  for (let i = s.index[bone]; i > 0; i = s.parent[i]) chain.push(i);
  const q = new Quaternion().setFromAxisAngle(Y, p.left * DEG).multiply(_a.setFromAxisAngle(X, -p.up * DEG)).multiply(_a.setFromAxisAngle(Z, p.roll * DEG)), own = p.turns.get(s.names[0]);
  if (own) q.multiply(own);
  for (const i of chain.reverse()) { const t = p.turns.get(s.names[i]); if (t) q.multiply(t); }
  return q;
}
/** Where a bone's joint is, by the pose alone, from where the root is (the animal's own units). */
export function placed(p: APose, bone: string): Vector3 {
  const s = p.skel, i = s.index[bone], up = s.parent[i];
  if (up < 0) return new Vector3();
  return s.at[i].clone().sub(s.at[up]).applyQuaternion(turned(p, s.names[up])).add(placed(p, s.names[up]));
}
/** The head brought to look so many degrees up, to its left and tilted, whatever is under it does; `k` of it. Say it last. */
export function gaze(p: APose, o: { up?: number; left?: number; tilt?: number }, k = 1): void {
  const s = p.skel, head = s.roles.head, up = turned(p, s.names[s.parent[s.index[head]]]).invert(), want = up.multiply(new Quaternion().setFromAxisAngle(Y, (o.left ?? 0) * DEG)).multiply(_a.setFromAxisAngle(X, -(o.up ?? 0) * DEG)).multiply(_a.setFromAxisAngle(Z, -(o.tilt ?? 0) * DEG)), now = p.turns.get(head) ?? new Quaternion();
  p.turns.set(head, now.clone().slerp(want, k));
}
/** How much longer the animal's own units are than its legs: `p.y += 0.1 * unit(a)` moves it a tenth of its length. */
export const unit = (a: { L: number }): number => 1 / a.L;
/** A limb that stands set down somewhere else: so far out, up and ahead of where it is modelled (the animal's own units), `toe` turned out, `tip` on its fingers. */
export function put(p: APose, a: { L: number }, id: string, o: { out?: number; up?: number; ahead?: number; toe?: number; tip?: number }, k = 1): void {
  const u = k / a.L;
  p.shift(id, { out: (o.out ?? 0) * u, up: (o.up ?? 0) * u, ahead: (o.ahead ?? 0) * u, toe: (o.toe ?? 0) * k, tip: (o.tip ?? 0) * k });
}
/** Breath that is seen on a fat animal: the back rises and the head with it. */
export function breath(p: APose, at: number, much = 1): void {
  const { front, back, neck } = p.skel.roles, s = wave(at) * much;
  if (front[0]) p.turn(front[0], -1.6 * s);
  if (back[0]) p.turn(back[0], 1.2 * s);
  if (neck[0]) p.turn(neck[0], 1.2 * s);
}

// ---- the ground -------------------------------------------------------------------------------------------------------------------------------------
/** What the animal lies on, as rings about its trunk, its neck and its head: half as wide, over and under their middle. A second bone where two meet. */
export interface Ring { bone: string; and?: string; at: V3; r: V3 }
const hulls = new WeakMap<Skel, Ring[]>();
export const hull = (s: Skel, rings: Ring[]): void => void hulls.set(s, rings);
const _d = new Vector3(), _q = new Quaternion();
/** How far under its middle a ring goes, turned so. */
const under = (r: V3, q: Quaternion): number => { _d.set(0, -1, 0).applyQuaternion(_q.copy(q).invert()); return Math.hypot(r[0] * _d.x, (_d.y < 0 ? r[2] : r[1]) * _d.y); };
/** How high the root is once the solver has laid the animal down (its own units), as near as the rings know it. */
export function rootOver(p: APose, a: { L: number }): number {
  const s = p.skel, y = s.at[0].y + p.y * a.L, h = hulls.get(s);
  if (!h || p.lie <= 0) return y;
  let low = Infinity;
  for (const g of h) {
    const q = turned(p, g.bone), c = v3(g.at).sub(s.at[s.index[g.bone]]).applyQuaternion(q).add(placed(p, g.bone)), d = g.and ? (under(g.r, q) + under(g.r, turned(p, g.and))) / 2 : under(g.r, q);
    low = Math.min(low, c.y - d);
  }
  return lerp(y, -low - p.sink * a.L, Math.min(1, p.lie));
}
/**
 * The limbs made to fit the ground, last of all: a foot asked for where its arm does not reach is taken as far as it
 * does, and a blade that would go into the ground is laid on it (not in water: there only the first). `thick`, `wide`: half as thick and as wide as a blade is.
 */
export function settle(p: APose, a: { L: number }, thick = 0.012, wide = 0.04): void {
  const wet = p.through, s = p.skel, root = new Vector3(s.at[0].x + p.x * a.L, rootOver(p, a), s.at[0].z + p.z * a.L), at = (b: string): Vector3 => s.at[s.index[b]];
  for (const [w, n] of [['F', FORE], ['H', HIND]] as const) for (const [side, g] of [['Left', 1], ['Right', -1]] as const) {
    if (!s.has(side + n[0])) continue;
    const l = s.legs.find((x) => x.id === w + side[0]);
    if (wet && (!l || p.legs[l.id].free >= 1)) continue;
    const free = l ? Math.min(1, p.legs[l.id].free) : 1, b = n.map((x) => side + x), hip = placed(p, b[1]).add(root), wrist = new Vector3(), hand = new Quaternion();
    if (l && free > 0) {
      const e = at(b[2]).clone().sub(at(b[1])), q = turned(p, b[0]), low = at(b[3]).y * 0.8, crook = p.turns.get(side + CROOK[w]);
      hand.copy(q);
      if (crook) hand.multiply(crook);
      hand.multiply(_q.setFromAxisAngle(X, -(p.legs[l.id].joints[1] ?? 0) * DEG));
      e.applyQuaternion(q).add(at(b[3]).clone().sub(at(b[2])).applyQuaternion(hand));
      wrist.copy(e).add(hip);
      // (as the solver does it: all of it turned up at the shoulder)
      if (wrist.y < low && !wet) { const far = e.length(), up = Math.min(0.9, (low - hip.y) / far), to = new Vector3(e.x, 0, e.z).normalize().multiplyScalar(Math.sqrt(1 - up * up)).setY(up); hand.premultiply(_q.setFromUnitVectors(e.multiplyScalar(1 / far), to)); wrist.copy(to).multiplyScalar(far).add(hip); }
    } else if (!l) wrist.copy(placed(p, b[3])).add(root), hand.copy(turned(p, b[3]));
    if (l && free < 1) {
      const f = p.legs[l.id];
      f.flat = 1;
      const up = at(b[2]).distanceTo(at(b[1])), low = at(b[3]).distanceTo(at(b[2])), ball = at(b[3]), to = new Vector3(ball.x + f.out * g * a.L, ball.y + f.up * a.L, ball.z + f.ahead * a.L), d = to.clone().sub(hip), far = 0.985 * (up + low), near = Math.abs(up - low) + 0.22 * Math.min(up, low);
      if (d.length() > far || d.length() < near) {
        const r = d.length() > far ? far : near, y = Math.max(-r * 0.995, Math.min(r * 0.995, d.y)), flat = Math.hypot(d.x, d.z) || 1e-6, k = Math.sqrt(r * r - y * y) / flat;
        if (flat < 1e-5) d.x = g * 1e-5;
        d.set(d.x * k, y, d.z * k);
        to.copy(hip).add(d);
        f.out = ((to.x - ball.x) * g) / a.L;
        f.up = (to.y - ball.y) / a.L;
        f.ahead = (to.z - ball.z) / a.L;
      }
      const stand = new Quaternion().setFromAxisAngle(Y, f.toe * g * DEG).multiply(_a.setFromAxisAngle(X, f.tip * DEG));
      if (free > 0) wrist.lerpVectors(to, wrist, free), hand.slerpQuaternions(stand, hand, free);
      else wrist.copy(to), hand.copy(stand);
    }
    if (!wet) {
      const palm = p.turns.get(b[4]) ?? new Quaternion(), tips = p.turns.get(b[5]) ?? new Quaternion(), from = at(b[4]).clone().sub(at(b[3])).applyQuaternion(hand).add(wrist), q = hand.clone().multiply(palm), mid = at(b[5]).clone().sub(at(b[4])).applyQuaternion(q), end = ends.get(s)![w].clone(), blade = (end.x *= g, end).applyQuaternion(q.clone().multiply(tips)).add(mid);
      // (the lower of its end and its middle counts, by how steeply each goes down)
      // (a hand on its way off the ground is lifted; how the solver gets it there is only guessed)
      const T = tops.get(s)![w], edge = new Vector3().crossVectors(T.blade, T.top), deep = thick + wide * Math.abs(edge.set(edge.x, edge.y * g, edge.z * g).applyQuaternion(q).y) + 0.2 * free * (1 - free);
      const need = (v: Vector3): number => Math.asin(Math.max(-1, Math.min(0.95, (deep - from.y) / v.length()))) - Math.asin(Math.max(-1, Math.min(1, v.y / v.length()))), more = Math.max(need(blade), need(mid));
      if (more > 0) {
        const axis = new Vector3(-blade.z, 0, blade.x);
        if (axis.lengthSq() < 1e-8) axis.set(1, 0, 0);
        p.turns.set(b[4], hand.clone().invert().multiply(_q.setFromAxisAngle(axis.normalize(), more)).multiply(q));
      }
    }
  }
}

// ---- blades of flesh --------------------------------------------------------------------------------------------------------------------------------
/** A fan of toes with skin between them, drawn on the left side: from its root to the ends of the toes, one after the other. */
export function web(f: Flesh, o: { part: string; bones: string[]; root: V3; ends: V3[]; r: number | ((i: number) => number); thick: number; from?: number; notch?: number; k?: number }): void {
  const at = (e: V3, v: number): V3 => [lerp(o.root[0], e[0], v), lerp(o.root[1], e[1], v), lerp(o.root[2], e[2], v)], n = o.ends.length, r = (i: number) => (typeof o.r === 'number' ? o.r : o.r(i)), k = o.k ?? 0.01, v0 = o.from ?? 0.12;
  o.ends.forEach((e, i) => f.tube({ part: o.part, bones: o.bones, k, keys: [{ p: at(e, v0), r: r(i) * 1.15 }, { p: at(e, 0.6), r: r(i) }, { p: e, r: r(i) * 0.72 }] }));
  for (let i = 0; i + 1 < n; i++) {
    const a = o.ends[i], b = o.ends[i + 1], mid: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], side: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = Math.hypot(...side) / 2, end = 1 - (o.notch ?? 0.14);
    f.tube({ part: o.part, bones: o.bones, k: k * 0.6, side, cap: 0.6, keys: [{ p: at(mid, v0), r: [Math.max(o.thick, w * v0 * 1.4), o.thick] }, { p: at(mid, end), r: [Math.max(o.thick, w * end), o.thick] }] });
  }
}
/** A long oar, drawn on the left side: its line from the wrist to its end, half as wide as `w` there, its leading edge thick and rounded, its trailing one thin. `lead` is the way to the leading edge. */
export function oar(f: Flesh, o: { part: string; bones: string[]; at: { p: V3; w: number }[]; lead: V3; thick: number; edge: number; k?: number }): void {
  const keys: TubeKey[] = o.at.map(({ p, w }, i) => ({ p, r: [w, o.thick * (1 - 0.35 * (i / (o.at.length - 1)))] })), l = v3(o.lead).normalize();
  f.tube({ part: o.part, bones: o.bones, k: o.k ?? 0.014, side: o.lead, keys, cap: 0.8 });
  f.tube({ part: o.part, bones: o.bones, k: 0.012, keys: o.at.map(({ p, w }, i) => { const r = o.edge * (1 - 0.45 * (i / (o.at.length - 1))), d = Math.max(0, w - r * 0.9); return { p: [p[0] + l.x * d, p[1] + l.y * d, p[2] + l.z * d], r }; }) });
}

// ---- things of rubber -------------------------------------------------------------------------------------------------------------------------------
/** A ball sewn of gores, one after the other in these colours, its poles along `y`. */
export function gores(k: Kit, channels: string[], c: Vector3, r: number, y: Vector3, skin: Skin): void {
  const n = channels.length, x = new Vector3().crossVectors(y, Math.abs(y.z) < 0.9 ? Z : X).normalize(), z = new Vector3().crossVectors(x, y), rows = 12, cols = Math.max(3, Math.round(k.n(24) / n));
  channels.forEach((ch, g) => {
    const P = new Float32Array((rows + 1) * (cols + 1) * 3), H = new Float32Array(P.length);
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
      // (each a little fuller than the ball: the seams lie in a groove)
      const a = lerp(0.04, 0.96, i / rows) * Math.PI, f = j / cols, b = ((g + f) / n) * TAU, d = y.clone().multiplyScalar(Math.cos(a)).addScaledVector(x, Math.sin(a) * Math.cos(b)).addScaledVector(z, Math.sin(a) * Math.sin(b)), m = (i * (cols + 1) + j) * 3;
      P.set(d.clone().multiplyScalar(r * (0.985 + 0.03 * Math.pow(Math.sin(Math.PI * f), 0.6) * Math.sin(a))).add(c).toArray(), m);
      H.set(d.toArray(), m);
    }
    addGrid(k.sink(ch), rows + 1, cols + 1, P, () => skin, { hint: H });
  });
}
/** A tyre along a closed line that lies in a plane with the normal `z`, in `parts` pieces of these colours by turns. */
export function tyre(k: Kit, channels: string[], parts: number, mid: Vector3[], z: Vector3, r: number, skin: Skin): void {
  const n = mid.length, c = mid.reduce((a, p) => a.add(p), new Vector3()).multiplyScalar(1 / n), cols = k.n(14), each = n / parts, at = (f: number): Vector3 => { const i = Math.floor(f), t = f - i; return mid[((i % n) + n) % n].clone().lerp(mid[(((i + 1) % n) + n) % n], t); };
  for (let g = 0; g < parts; g++) {
    const rows = 7, P = new Float32Array((rows + 1) * cols * 3), H = new Float32Array(P.length);
    for (let i = 0; i <= rows; i++) for (let j = 0; j < cols; j++) {
      const p = at(g * each + (i / rows) * each), o = p.clone().sub(c), a = (j / cols) * TAU, m = (i * cols + j) * 3;
      o.addScaledVector(z, -o.dot(z)).normalize().multiplyScalar(Math.cos(a)).addScaledVector(z, Math.sin(a));
      P.set(p.addScaledVector(o, r * (0.985 + 0.03 * Math.sin(Math.PI * (i / rows)))).toArray(), m);
      H.set(o.toArray(), m);
    }
    addGrid(k.sink(channels[g % channels.length]), rows + 1, cols, P, () => skin, { closed: true, hint: H });
  }
}
