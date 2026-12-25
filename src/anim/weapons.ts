import { hyp } from '../core/math';
import type { Pose } from './pose';

/**
 * Weapons: how a blow is written, and the stances that carry one. A blow is a way of the fist and a way of the blade, and
 * the arm is what the two leave it: written by its joints a fist comes to lie across the handle, and the handle goes
 * through the fingers.
 */
export type V3 = [number, number, number];

/** A moment of a blow: when, where the fist is (`Reach.space` 'body': metres from the chest joint and square to the world, but here x is to the figure's left), which way the blade points and which way its edge faces, and where the elbow is, if not where it was. */
export type Station = [t: number, fist: V3, blade: V3, edge: V3, elbow?: V3];

/** Through keys at their times on one line without a corner, and without going past a key where the way turns back. */
export function through(keys: [number, number][]): (t: number) => number {
  const n = keys.length, slope = keys.slice(1).map(([t, v], i) => (v - keys[i][1]) / (t - keys[i][0]));
  // (the speed at a key: what the ways before and after it agree on, none where they do not)
  const speed = keys.map((_, i) => {
    const a = slope[i - 1], b = slope[i];
    if (a === undefined || b === undefined || a * b <= 0) return 0;
    const ha = keys[i][0] - keys[i - 1][0], hb = keys[i + 1][0] - keys[i][0];
    return (3 * (ha + hb)) / ((2 * hb + ha) / a + (hb + 2 * ha) / b);
  });
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (t >= keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], k = (t - keys[i][0]) / h, k2 = k * k, k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * keys[i][1] + (k3 - 2 * k2 + k) * h * speed[i] + (3 * k2 - 2 * k3) * keys[i + 1][1] + (k3 - k2) * h * speed[i + 1];
  };
}
const three = (keys: [number, V3][]): ((t: number) => V3) => {
  const [x, y, z] = [0, 1, 2].map((c) => through(keys.map(([t, v]) => [t, v[c]])));
  return (t) => [x(t), y(t), z(t)];
};
const way = (v: V3): V3 => { const l = hyp(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** What a blow asks of the arm that strikes it, at a moment. */
export interface Struck {
  fist: V3;
  blade: V3;
  edge: V3;
  elbow: V3;
}
/** A blow by its stations. Between two of them the blade goes round as it would by itself: put one wherever it is to go another way. */
export function blow(stations: Station[]): (t: number) => Struck {
  let elbow: V3 = stations.find((s) => s[4])?.[4] ?? [-0.6, -1, -0.4];
  const fist = three(stations.map((s) => [s[0], s[1]])), blade = three(stations.map((s) => [s[0], way(s[2])])), edge = three(stations.map((s) => [s[0], way(s[3])])), pole = three(stations.map((s) => [s[0], (elbow = s[4] ?? elbow)]));
  return (t) => ({ fist: fist(t), blade: way(blade(t)), edge: way(edge(t)), elbow: pole(t) });
}
/** The arm of a blow, and the weapon in a fist that keeps hold of it. `mix`: how far the arm has gone over to it from how it is posed. */
export function strikes(p: Pose, side: 'L' | 'R', b: Struck, mix = 1): void {
  const s = side === 'L' ? 1 : -1;
  p.reachOver(side, { at: [s * b.fist[0], b.fist[1], b.fist[2]], space: 'body', point: 'grip', elbow: [s * b.elbow[0], b.elbow[1], b.elbow[2]], mix });
  p.grip(side, { up: b.blade, fwd: b.edge, mix, firm: true });
}
