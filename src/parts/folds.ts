import { clamp, smoothstep, TAU } from '../core/math';
import { chance } from '../facet/cut';

/**
 * The folds of cloth that hangs, in the faceted look. No picture of them lies on the cloth there, and they are no shape of
 * their own either: the triangles are as even as anywhere, and a fold is a run of lighter ones beside a run of darker
 * ones (`shade`, by the middle of each). It begins somewhere under the belt or the shoulder, widens downwards and ends, or
 * runs out at the hem; none is as long as the cloth. The cloth stands out by a finger's breadth where it is light, for the outline and the hem.
 */
export interface Folds {
  /** How many there is room for side by side, and whether the last is beside the first. */
  n: number;
  round: boolean;
  /** For each, the long one and the short one between it and the next, six numbers: where its middle is and how far that drifts on the way, where it begins and ends, how much there is of it (less than 0: dark on the other side), and how broad it gets. */
  of: number[];
}
const kept = new Map<number, Folds>();
export function folds(n: number, round = true): Folds {
  const key = round ? n : -n, was = kept.get(key);
  if (was) return was;
  const of: number[] = [];
  for (let i = 0; i < n; i++) {
    const c = (k: number) => chance(i, n, k, 21);
    of.push(i + 0.5 + 0.4 * (c(1) - 0.5), 0.7 * (c(2) - 0.5), 0.01 + 0.3 * c(3), 0.62 + 0.7 * c(4), (c(5) < 0.22 ? -1 : 1) * (0.8 + 0.2 * c(6)), 0.34 + 0.2 * c(7));
    of.push(i + 1 + 0.4 * (c(8) - 0.5), 0.5 * (c(9) - 0.5), 0.36 + 0.34 * c(10), 0.8 + 0.5 * c(11), c(12) < 0.3 ? 0 : 0.55 + 0.25 * c(13), 0.2 + 0.14 * c(14));
  }
  const made = { n, round, of };
  return kept.set(key, made), made;
}
/** By how a skirt hangs, close or full (a figure has one of the two for all its skirts: the cloth beneath lies in the folds of the cloth above); and a sleeve. */
export const CLOSE = 13, FULL = 18, SLEEVE = 6;
/** Columns to a fold, for the cloth to have its shape. */
export const COLS = 6;
/** What a fold does to the cloth at a place, `u` in folds across and `v` from where they may begin to where the longest end: 1 where it is lightest, -1 where it is darkest, 0 where there is none. */
export function foldAt({ n, round, of }: Folds, u: number, v: number): number {
  const i = Math.floor(u);
  let sum = 0;
  for (let k = i - 1; k <= i + 1; k++) {
    if (!round && (k < 0 || k >= n)) continue;
    const m = ((k % n) + n) % n;
    for (let j = m * 12; j < m * 12 + 12; j += 6) {
      const t = (v - of[j + 2]) / (of[j + 3] - of[j + 2]);
      if (t <= 0 || t >= 1 || !of[j + 4]) continue;
      const x = (u - (k - m) - of[j] - of[j + 1] * (t - 0.4)) / (of[j + 5] * (0.3 + 0.7 * Math.pow(t, 0.7)));
      if (x <= -1 || x >= 1) continue;
      sum -= of[j + 4] * Math.sin(Math.PI * x) * Math.min(1, 9 * t, 5 * (1 - t)) * 1.25;
    }
  }
  return clamp(sum, -1, 1);
}
/** How far down a skirt a height is, of which `belt` is the top and the ground the end. (Not by the skirt: a short one over a long one lies in the same folds.) */
export const down = (belt: number, y: number): number => clamp((belt - y) / (belt - 0.1), 0, 1);
export const across = (n: number, theta: number): number => (theta / TAU) * n;
/** How far the cloth stands out there, as a share of the most. */
export const stands = (f: number): number => 0.5 + 0.5 * f;
/** How light a triangle is painted where a fold does `f`, and `much` of it shows. */
export const shade = (f: number, much: number): number => 1 + much * (f > 0 ? 0.4 : 0.56) * f;
/** What stands so far off an arm falls in folds: they go in from where it would stand, less than it stands off, so that what lies over it still does. */
const OFF = 0.024;
export const sleeve = (off: number, theta: number, v: number): number => (off > OFF ? off - Math.min(0.014, 0.4 * (off - OFF)) * (1 - stands(foldAt(folds(SLEEVE), across(SLEEVE, theta), v))) : off);
export const wide = (off: number): number => smoothstep(OFF, OFF + 0.03, off);
