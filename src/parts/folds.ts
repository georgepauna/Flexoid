import { clamp, TAU } from '../core/math';

/**
 * The folds of cloth that hangs, in the faceted look: no picture of folds lies on the cloth there, so they are its shape.
 * Each has a broad flank and a steep one, and stands out the more the broader it is; between two the cloth is painted
 * darker, for by a light from the front a fold has no dark side.
 */
export interface Folds {
  /** How many columns go round it: every crest and every hollow lies on one. */
  cols: number;
  /** By column: how far the cloth stands out there, as a share of what it does on a fold of the usual breadth. */
  out: number[];
  /** By column: 0 in a hollow, 1 on a crest. */
  crest: number[];
}
const folds = (broad: number[]): Folds => {
  const cols = broad.reduce((a, b) => a + b, 0), crest = broad.flatMap((w) => { const top = Math.round(0.6 * w); return Array.from({ length: w }, (_, k) => (k <= top ? k / top : (w - k) / (w - top))); });
  let at = 0;
  return { cols, crest, out: broad.flatMap((w) => Array.from({ length: w }, () => (crest[at++] * w * broad.length) / cols)) };
};
/** By the direction from the middle of the figure, for a skirt that hangs close and for a full one. A figure has one of the two for all its skirts: the cloth beneath lies in the folds of the cloth above. */
export const CLOSE = folds([7, 5, 8, 6, 5, 8, 6, 4, 7, 6, 8, 5, 7, 8]), FULL = folds([5, 4, 7, 5, 6, 4, 6, 5, 7, 4, 5, 6, 5, 7, 4, 6, 5, 6, 4, 7]);
export const SLEEVE = folds([6, 5, 7, 6, 5, 7]);
/** `out` or `crest` in any direction. */
export function foldAt(of: number[], theta: number): number {
  const u = (theta / TAU - Math.floor(theta / TAU)) * of.length, i = Math.floor(u) % of.length, f = u - Math.floor(u);
  return of[i] + (of[(i + 1) % of.length] - of[i]) * f;
}
/** How far a skirt stands out in its folds at a height, of which `belt` is the top and the ground the end. (Not by the skirt: a short one over a long one stands out as far as that.) */
export const deep = (belt: number, y: number): number => Math.pow(clamp((belt - y) / (belt - 0.1), 0, 1), 0.6);
/** How light cloth is painted where a fold is `k` of its depth. */
export const hollow = (k: number, crest: number): number => 1 - 0.62 * k * (1 - crest) + 0.1 * k * crest;
/** What stands so far off an arm falls in folds: they go in from where it would stand, less than it stands off, so that what lies over it still does. */
const OFF = 0.024;
export const sleeve = (off: number, theta: number): number => (off > OFF ? off - Math.min(0.026, 0.5 * (off - OFF)) * (1 - foldAt(SLEEVE.crest, theta)) : off);
export const wide = (off: number): number => clamp((off - OFF) / 0.03, 0, 1);
