import { Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import type { ClipToss, GunWork } from './anim/gait';
import { propPart, propParts, PropMove } from './props';

/**
 * What the parts of a thing do while a clip plays, and where a thing is that has left the hand and is on its way back
 * to one. `Flexoid.propAt` does both for the things of a clip; the guns' own way with their parts is `workGun`.
 */
const _m = new Matrix4(), _n = new Matrix4(), _p = new Vector3(), _q = new Quaternion(), _s = new Vector3(), _y = new Vector3(), _z = new Vector3(), _c = new Vector3(), _t = new Quaternion(), X = new Vector3(1, 0, 0), G = 9.81;

/** How far of its way a part is at `t`: straight from key to key. */
export function keyed(keys: [number, number][], t: number): number {
  let i = 0;
  while (i < keys.length && keys[i][0] <= t) i++;
  if (!i) return keys[0][1];
  if (i === keys.length) return keys[i - 1][1];
  const [a, x] = keys[i - 1], [b, y] = keys[i];
  return x + ((y - x) * (t - a)) / (b - a);
}

/** Where on the thing a hand has a part of it (`PropMove.hand`), as the frame the hand's grip point has there; the other way round in a thing that is. */
function handleOf(mv: PropMove, s: number, out: Matrix4): Matrix4 {
  const h = mv.hand ?? { at: mv.at.map((v, i) => (i ? v : s * v)) as [number, number, number], up: [0, 1, 0] as [number, number, number] };
  _y.set(s * h.up[0], h.up[1], h.up[2]).normalize();
  _z.set(s * (h.fwd?.[0] ?? 0), h.fwd?.[1] ?? 0, h.fwd?.[2] ?? 1);
  if (Math.abs(_y.dot(_z)) > 0.99) _z.set(1, 0, 0);
  _z.addScaledVector(_y, -_y.dot(_z)).normalize();
  return out.makeBasis(_p.crossVectors(_y, _z), _y, _z).setPosition(s * h.at[0], h.at[1], h.at[2]);
}

/** Seconds over which a part goes from its place on the thing into the hand, or back into its place. */
const EASE = 0.09;
/**
 * The parts of a thing as a clip has them `t` seconds in (`ClipInfo.works`): so far of their way, in a hand (`grips`, by
 * the hand as the clip is played), or nowhere. What the clip says nothing of is left as it is.
 */
export function workParts(thing: Object3D, works: GunWork[], t: number, grips: { L: Object3D; R: Object3D }, other: 'L' | 'R'): void {
  const s = thing.userData.mirrored ? -1 : 1, parts = propParts(thing);
  for (const w of works) {
    const node = propPart(thing, w.part, w.keys ? keyed(w.keys, t) : 0) ?? null;
    if (!node || !parts[w.part]) continue;
    const mv = node.userData.moves as PropMove, had = w.held?.find(([from, to]) => t >= from && t < to), away = (at: number) => !!w.gone?.some(([from, to]) => at >= from - 1e-6 && at < to + 1e-6);
    node.visible = !!had || (w.gone ? !w.gone.some(([from, to]) => t >= from && t < to) : !mv.loose);
    if (!had) continue;
    const grip = grips[w.hand ? (s < 0 ? (w.hand === 'L' ? 'R' : 'L') : w.hand) : other];
    grip.updateWorldMatrix(true, false);
    thing.updateWorldMatrix(true, false);
    _m.copy(thing.matrixWorld).invert().multiply(grip.matrixWorld).multiply(handleOf(mv, s, _n).invert()).multiply(_n.makeTranslation(mv.at[0], mv.at[1], mv.at[2]));
    // (out of its place and into it again without a jump, where it does come from there)
    const k = Math.min(1, away(had[0]) ? 1 : (t - had[0]) / EASE, away(had[1]) ? 1 : (had[1] - t) / EASE);
    _m.decompose(_p, _q, _s);
    node.position.lerp(_p, k), node.quaternion.slerp(_q, k);
    node.scale.set(1, 1, 1);
  }
}

/** One way of a thing through the air on one body: where the hand lets go of it and where a hand has it again, in the character's space, and which way it is turned there. */
export interface TossWay {
  from: number;
  to: number;
  into: 'L' | 'R';
  bounce?: true;
  spin?: number;
  a: [number, number, number, number, number, number, number];
  b: [number, number, number, number, number, number, number];
}

/** Which way a tossed thing is on `t` seconds into its clip (one of `T` seconds that goes round, if `loop`), and how far, 0..1; or the hand that has it. */
export function tossAt<W extends { from: number; to: number; into: 'L' | 'R' }>(toss: { hand: 'L' | 'R'; ways: W[] }, t: number, T: number, loop: boolean): { way: W; u: number } | { hand: 'L' | 'R' } {
  for (const w of toss.ways)
    for (const at of loop ? [t, t + T] : [t]) if (at >= w.from && at < w.to) return { way: w, u: (at - w.from) / (w.to - w.from) };
  // (where it came down last: in this round of the clip, or in the one before)
  let hand = toss.hand, last = -Infinity;
  for (const w of toss.ways) for (const to of loop ? [w.to - T, w.to] : [w.to]) if (t >= to && to > last) hand = w.into, last = to;
  return { hand };
}

/** Where a thing on its way is: its place and turn, in the character's space. `middle` is the middle of it in its own frame, which is what flies and what bounces, `r` above the floor. */
export function tossed(w: TossWay, u: number, middle: [number, number, number], r: number, at: Vector3, turn: Quaternion): void {
  const T = w.to - w.from, qa = _q.fromArray(w.a, 3), qb = turn.fromArray(w.b, 3);
  const a = _p.fromArray(middle).applyQuaternion(qa).add(_c.fromArray(w.a)), b = _s.fromArray(middle).applyQuaternion(qb).add(_c.fromArray(w.b));
  _c.lerpVectors(a, b, u);
  if (w.bounce) {
    // down faster than it falls, and up again a little slower: the floor under it where it is half way, near enough
    const down = 0.46, y = (y0: number, y1: number, k: number, D: number) => y0 + (y1 - y0) * k + 0.5 * G * D * D * k * (1 - k);
    _c.y = u < down ? y(a.y, r, u / down, T * down) : y(r, b.y, (u - down) / (1 - down), T * (1 - down));
  } else _c.y += 0.5 * G * T * T * u * (1 - u);
  turn.copy(qa).slerp(_t.fromArray(w.b, 3), u);
  if (w.spin) turn.premultiply(_t.setFromAxisAngle(X, w.spin * 2 * Math.PI * u));
  at.fromArray(middle).applyQuaternion(turn).negate().add(_c);
}
export type { ClipToss };
