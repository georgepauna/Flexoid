import { Vector3 } from 'three';
import { BONE_COUNT, Skin } from '../core/bones';
import { LoftGrid, LoftOpts, Sink } from '../core/builder';
import { clamp, smoothstep, TAU } from '../core/math';
import type { Dims } from '../core/rig';
import { Tube } from '../core/tube';

/**
 * What is sewn to a garment lies on the garment as it is drawn: on its flat faces, not on the round surface they stand
 * for. The two are up to a millimetre or two apart, which is more than a stripe or an inked seam stands off, so one
 * laid on the round surface shows as dashes. A floor is a piece of cloth remembered for this: `lay` puts what comes
 * later in the same part on the face under it, by as much over it as it asks for, and moves it with the same bones.
 */
export interface Floor {
  tube: Tube;
  sink: Sink;
  grid: LoftGrid;
  /** The gap the piece asked for: how far over it something is meant to be is told from this. */
  off: (theta: number, t: number) => number;
  /** How much of the piece is still what is seen at a place (0..1): the body of a garment gives way to the cloth over its shoulder. */
  seen?: (p: Vector3) => number;
  /** Where a second, rounder cloth may lie over the piece (0..1), and the angles of that cloth's columns. */
  round?: (p: Vector3, theta: number) => number;
  cloth?: number[];
}

/** The part of the chest and the back where a garment's body gives way to the cloth over its shoulder (`shoulderCaps`): 0..1, `wide` metres further out for what has to be clear of the change. */
export const capped = (d: Dims, p: Vector3, wide = 0): number => smoothstep(d.shX - 0.08 - wide, d.shX - 0.065 - wide, Math.abs(p.x)) * smoothstep(d.shoulderY - 0.105 - wide, d.shoulderY - 0.09 - wide, p.y) * (1 - smoothstep(d.shoulderY + 0.045 + wide, d.shoulderY + 0.06 + wide, p.y));

/** How far round from the side the shoulder cloth reaches on the trunk, in how many columns; and the angles of those, both sides. */
export const CAP = { sweep: 1.08, cols: 26 };
export const CAP_COLS = [0, Math.PI].flatMap((side) => Array.from({ length: CAP.cols + 1 }, (_, i) => side + CAP.sweep * ((2 * i) / CAP.cols - 1)));

/** What is meant to be further off than this is worn over the cloth, and not sewn to it. */
const REACH = 0.014;
/** Past the end of a piece its lie fades out over this much of the tube. */
const FADE = 0.02;

const _a = new Vector3();
const _n = new Vector3();
const _f = new Vector3();

/** The face of a floor at an angle and a height (held to its ends): its three points, and how much of each. */
interface Hit { i: [number, number, number]; w: [number, number, number]; past: number; t: number }
const hit: Hit = { i: [0, 0, 0], w: [0, 0, 0], past: 0, t: 0 };

function face(f: Floor, theta: number, t: number): Hit | null {
  const g = f.grid, n = g.thetas.length;
  let j = 0, u = 0;
  if (g.closed) {
    const th = (((theta - g.thetas[0]) % TAU) + TAU) % TAU + g.thetas[0];
    while (j < n - 1 && g.thetas[j + 1] <= th) j++;
    u = (th - g.thetas[j]) / ((j < n - 1 ? g.thetas[j + 1] : g.thetas[0] + TAU) - g.thetas[j]);
  } else {
    let th = theta;
    while (th < g.thetas[0] - 0.02) th += TAU;
    while (th > g.thetas[n - 1] + 0.02) th -= TAU;
    if (th < g.thetas[0] - 0.02) return null;
    while (j < n - 2 && g.thetas[j + 1] <= th) j++;
    u = clamp((th - g.thetas[j]) / (g.thetas[j + 1] - g.thetas[j]), 0, 1);
  }
  // (the last column of a closed grid is drawn twice, so the next one is always there)
  const j2 = g.closed ? (j + 1) % n : j + 1;
  const at = (i: number) => g.t[i * n + j] * (1 - u) + g.t[i * n + j2] * u;
  const lo = at(0), hi = at(g.rows - 1);
  hit.past = t < lo ? lo - t : t > hi ? t - hi : 0;
  hit.t = clamp(t, lo, hi);
  let a = 0, b = g.rows - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (at(m) <= hit.t) a = m;
    else b = m;
  }
  const v = clamp((hit.t - at(a)) / Math.max(1e-7, at(b) - at(a)), 0, 1);
  const p = g.base + a * g.vc + j;
  if (u + v <= 1) (hit.i = [p, p + 1, p + g.vc]), (hit.w = [1 - u - v, u, v]);
  else (hit.i = [p + g.vc + 1, p + g.vc, p + 1]), (hit.w = [u + v - 1, 1 - u, 1 - v]);
  return hit;
}

/** The piece that something `off` from the tube lies on there: the outermost one it is over. */
export function under(floors: Floor[], tube: Tube, theta: number, t: number, off: number): Floor | null {
  let best: Floor | null = null, most = -1;
  for (const f of floors) {
    if (f.tube !== tube) continue;
    const o = f.off(theta, t);
    // (asked for past a piece's edges, its gap need not be a number)
    if (!(o <= off + 0.0007 && o >= off - REACH && o >= most)) continue;
    const h = face(f, theta, t);
    if (!h || h.past * Math.abs(tube.length) > FADE) continue;
    best = f, most = o;
  }
  return best;
}

/** Move a point that is `off` from the tube at (theta, t) to that far over the cloth it lies on, and give it that cloth's weights. */
export function lay(floors: Floor[], tube: Tube, theta: number, t: number, off: number, p: Vector3, skin?: Skin): void {
  const f = under(floors, tube, theta, t, off);
  const h = f && face(f, theta, t);
  if (!f || !h) return;
  const { sink } = f, gone = (h.past * Math.abs(tube.length)) / FADE;
  _f.set(0, 0, 0);
  for (let k = 0; k < 3; k++) {
    const o = h.i[k] * 3;
    _f.x += sink.pos[o] * h.w[k]; _f.y += sink.pos[o + 1] * h.w[k]; _f.z += sink.pos[o + 2] * h.w[k];
  }
  tube.surf(h.t, theta, _a, _n);
  _f.sub(_a.addScaledVector(_n, f.off(theta, h.t)));
  // (by the shoulder there are two, the body and the round cloth over it: what lies on them is outside both)
  const near = f.seen ? f.seen(p) : 1, round = f.round ? f.round(p, theta) : 0, deep = _f.dot(_n);
  // (a face that falls away under it is the edge of something, not cloth to lie on)
  const share = (deep < 0 ? near * (1 - round) : near) * smoothstep(-0.007, -0.004, deep);
  p.addScaledVector(_f, (1 - gone) * share).addScaledVector(_n, 0.0005 * round);
  if (!skin || gone > 0 || share < 1) return;
  for (let b = 0; b < BONE_COUNT; b++) skin[b] = 0;
  for (let k = 0; k < 3; k++) for (let q = 0; q < 4; q++) skin[sink.si[h.i[k] * 4 + q]] += sink.sw[h.i[k] * 4 + q] * h.w[k];
}

/** The weave of a piece runs on from the cloth it is cut from: each point of `grid` takes the texture that `f` has at its place on the tube. */
export function runOn(f: Floor, sink: Sink, grid: LoftGrid): void {
  const n = grid.thetas.length;
  for (let i = 0; i < grid.rows; i++) for (let j = 0; j < grid.vc; j++) weaveAt(f, grid.thetas[j % n], grid.t[i * n + (j % n)], sink, grid.base + i * grid.vc + j);
}
/** The same for one point of a sink; `n` takes the way the cloth faces there. */
export function weaveAt(f: Floor, theta: number, t: number, sink: Sink, vertex: number, n?: Vector3): void {
  const uv = f.sink.uv, g = f.grid, turn = g.closed ? uv[(g.base + g.vc - 1) * 2] - uv[g.base * 2] : 0, h = face(f, theta, t);
  if (!h) return;
  if (n) {
    n.set(0, 0, 0);
    for (let k = 0; k < 3; k++) for (let a = 0, o = h.i[k] * 3; a < 3; a++) n.setComponent(a, n.getComponent(a) + f.sink.nor[o + a] * h.w[k]);
    n.normalize();
  }
  let u = 0, v = 0;
  for (let k = 0; k < 3; k++) (u += uv[h.i[k] * 2] * h.w[k]), (v += uv[h.i[k] * 2 + 1] * h.w[k]);
  sink.uv[vertex * 2] = u + turn * Math.floor((theta - g.thetas[0]) / TAU);
  sink.uv[vertex * 2 + 1] = v;
}

const value = (e: number | ((th: number) => number) | undefined, th: number, or: number) => (typeof e === 'function' ? e(th) : (e ?? or));

/** Remember a piece of cloth to lay things on, if it is big enough to be one. */
export function floorOf(tube: Tube, sink: Sink, o: LoftOpts, grid: LoftGrid): Floor | null {
  const n = grid.thetas.length, L = Math.abs(tube.length), sweep = o.theta ? o.theta[1] - o.theta[0] : TAU;
  const span = (j: number) => (grid.t[(grid.rows - 1) * n + j] - grid.t[j]) * L;
  if (sweep < 1 || n < 6 || Math.max(span(0), span(n >> 1), span(n >> 2)) < 0.06) return null;
  const off = o.offset ?? 0;
  const own = typeof off === 'function' ? (th: number, t: number) => { const a = value(o.from, th, 0); return off(clamp((t - a) / Math.max(1e-4, value(o.to, th, 1) - a), 0, 1), th, t); } : () => off;
  return { tube, sink, grid, off: own };
}

/**
 * A trim's loft, laid on what it is sewn to: with that cloth's columns, and its rows where it is long. `held`: the weights of a piece on this tube that brings none of its own (`Ctx.held`).
 */
export function laid(floors: Floor[], tube: Tube, own: LoftOpts, held?: LoftOpts['skin']): LoftOpts {
  const o = { ...own, skin: own.skin ?? held };
  if (o.warp || !floors.length) return o;
  const [th0, th1] = o.theta ?? [0, TAU], mid = (th0 + th1) / 2;
  const a = value(o.from, mid, 0), b = value(o.to, mid, 1), long = (b - a) * Math.abs(tube.length);
  const off = o.offset ?? 0, own0 = typeof off === 'function' ? off(0.5, mid, (a + b) / 2) : off;
  const f = under(floors, tube, mid, (a + b) / 2, own0);
  // a piece as big as a garment is one of its own, unless it is the same cloth in another colour
  if (!f || (long > 0.1 && th1 - th0 > 2.6 && own0 - f.off(mid, (a + b) / 2) > 0.0045)) return o;
  const g = f.grid, n = g.thetas.length, across: number[] = [...(o.across ?? [])], through: number[] = [...(o.through ?? [])];
  for (const th of g.thetas) for (const w of [-TAU, 0, TAU]) if (th + w > th0 - 1e-6 && th + w < th1 - 1e-6) across.push(th + w);
  if (f.cloth) {
    tube.surf(b, mid, _a, _n);
    if (f.round && (f.round(_a, 0) > 0 || (tube.surf((a + b) / 2, mid, _a, _n), f.round(_a, 0) > 0))) for (const th of f.cloth) for (const w of [-TAU, 0, TAU]) if (th + w > th0 && th + w < th1) across.push(th + w);
  }
  if (long > 0.03) {
    let j = 0;
    for (let k = 1; k < n; k++) if (Math.abs(Math.sin((g.thetas[k] - mid) / 2)) < Math.abs(Math.sin((g.thetas[j] - mid) / 2))) j = k;
    for (let i = 0; i < g.rows; i++) through.push(g.t[i * n + j]);
  }
  return { ...o, across: across.sort((x, y) => x - y), through, lay: (p, theta, t, d, s) => lay(floors, tube, theta, t, d, p, own.skin ? undefined : s) };
}

/** Where a line over a tube crosses the edges of the faces it lies on: the places on it (0..1) that it needs a point at, with its own `n`. */
export function crossings(floors: Floor[], tube: Tube, path: (f: number) => [number, number], off: (theta: number, t: number) => number, n: number): number[] {
  const own = Array.from({ length: n + 1 }, (_, i) => i / n);
  if (!floors.length) return own;
  const out: number[] = [], cell = (f: number): [Floor | null, number, number] => {
    const [t, th] = path(f), fl = under(floors, tube, th, t, off(th, t)), h = fl && face(fl, th, t);
    if (!fl || !h) return [null, 0, 0];
    const v = h.i[0] - fl.grid.base - (h.w[0] >= 0 && h.i[1] === h.i[0] + 1 ? 0 : fl.grid.vc + 1);
    return [fl, v % fl.grid.vc, Math.floor(v / fl.grid.vc)];
  };
  // close steps along it, and halving between two that are on different faces
  const m = Math.max(n * 3, 24);
  let last = cell(0);
  for (let i = 1; i <= m; i++) {
    const next = cell(i / m);
    if (last[0] && next[0] === last[0] && (next[1] !== last[1] || next[2] !== last[2])) {
      let x = (i - 1) / m, y = i / m;
      for (let k = 0; k < 5; k++) {
        const z = (x + y) / 2, c = cell(z);
        if (c[0] === last[0] && c[1] === last[1] && c[2] === last[2]) x = z;
        else y = z;
      }
      out.push((x + y) / 2);
    }
    last = next;
  }
  // its own points stay where there is no crossing close by
  const gap = 0.4 / n, all = out.filter((f, i) => f > 0.15 / n && f < 1 - 0.15 / n && (!i || f - out[i - 1] > 0.12 / n));
  return [...own.filter((f) => f === 0 || f === 1 || all.every((g) => Math.abs(g - f) > gap)), ...all].sort((x, y) => x - y);
}
