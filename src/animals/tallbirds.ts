import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, sweep } from '../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { ball, lathe } from '../core/prims';
import { Barb, bird, birdOf, BirdJoints, BirdWays, chestOf, feather, headAt, neckTo, plumage, press, shapedBird, trunk, tufts, wing, WingOptions } from './birds';
import { alive, BIRD, brood, carried, wings } from './clips/bird';
import { curve, Kit, v3 } from './kit';
import { edge, RGB, Spot } from './paint';
import { APose, hold, keys, ramp, wave } from './pose';
import type { Skel, V3 } from './skel';
import type { AnimalClip, ClipContext, ClipKind, Traits } from './types';

/**
 * What the birds on long legs and with long tails share: flamingos, storks and cranes, ostriches and their kin, peacocks
 * and pheasants. A `Build` is the joints and the measures of one of them; `family` makes its traits' joints of a table of
 * them; `figure` draws the skin, `coat` the feathers and wings; `bill` any bill that has a line; `loose` a plume that does
 * not hold together. At the end what their clothes are made with.
 */
export const X = new Vector3(1, 0, 0), UP = new Vector3(0, 1, 0);
export type V5 = [number, number, number, number, number];
export type RGBs = Record<string, RGB>;
export interface Build {
  joints: BirdJoints;
  ways: BirdWays;
  /** The trunk in its own frame, from the breast to the stern: [along, up, half width, over the axis, under it]. */
  trunk: V5[];
  stern: [number, number];
  /** Half widths of the neck where it leaves the breast, at each of its joints and under the skull. */
  neck: number[];
  /** The skull and the cheeks, from the head's joint: [up, ahead, half width, half height, half length, tipped by]. */
  skull: number[];
  cheek: number[];
  /** Bigger than life by so much. */
  head: number;
  eye: number;
  thigh: [number, number];
  drum?: [number, number];
  shank: number;
  toe: number;
  /** The ankle, halfway up what looks like its leg, thicker than the leg by so much (1.5). */
  knob?: number;
  /** How far down the shin its feathers go (0.86 a hen's; a wader's 0.4). */
  bare?: number;
  wing: V5;
  /** Half the width of a feather of the wing. */
  wide?: number;
  tail: number;
}

/** A table of builds, `t.options.build` says which: how big the head is, the joints with the sliders on them (and `last` once more over them), and where on the head a place is. */
export function family(builds: Record<string, Build>, last: (j: BirdJoints, t: Traits) => BirdJoints = (j) => j) {
  const buildOf = (t: Traits): Build => builds[t.options.build], headOf = (t: Traits): number => buildOf(t).head * (t.body.head ?? 1) * (1 + 0.18 * t.toon), made = new WeakMap<Traits, BirdJoints>();
  const jointsOf = (t: Traits): BirdJoints => {
    let j = made.get(t);
    if (!j) { const b = t.body, q = buildOf(t).joints, l = b.bill ?? 1; made.set(t, (j = last(shapedBird({ ...q, beak: [lerp(q.jaw[0], q.beak[0], l), lerp(q.jaw[1], q.beak[1], l)] }, { legs: b.legs, neck: b.neck, tail: b.tail, wing: b.wings, head: headOf(t), wide: 0.5 + 0.5 * (b.bulk ?? 1), stance: b.stance, toes: b.feet, trunk: b.length }), t))); }
    return j;
  };
  return {
    buildOf, headOf, jointsOf, skeleton: (t: Traits, fans = 1): Skel => bird(jointsOf(t), buildOf(t).ways, fans),
    /** Where a place is on the head, in head sizes from its joint: to the side, up, ahead; the last two from the eye as well. */
    onHead: (p: Spot, t: Traits): { x: number; y: number; z: number; ey: number; ez: number } => { const j = jointsOf(t), hs = headOf(t), y = (p.y - j.head[0]) / hs, z = (p.z - j.head[1]) / hs; return { x: Math.abs(p.x) / hs, y, z, ey: y - (j.eye[1] - j.head[0]) / hs, ez: z - (j.eye[2] - j.head[1]) / hs }; },
    /** The same place in the trunk's own frame: [up from its axis, along it]. */
    inside: (t: Traits, y: number, z: number): [number, number] => { const { body: [by, bz], hips: h, chest: c } = jointsOf(t), a = Math.atan2(c[0] - h[0], c[1] - h[1]), C = Math.cos(a), S = Math.sin(a); return [(y - by) * C - (z - bz) * S, (z - bz) * C + (y - by) * S]; },
  };
}

/** In `flesh`: the whole bird by its build. `hs` is how big its head is. */
export function figure(k: Kit, B: Build, hs: number, o: { join?: number; brow?: number; finer?: number } = {}): void {
  const f = k.flesh, w = k.b('bulk'), L = k.b('length'), deep = 0.45 + 0.55 * w, T = trunk(k), h = k.local('Head', hs), names = k.skel.roles.neck, n = names.map((b) => k.j(b)), tr = k.j('Tail1'), c = k.j('Chest'), thick = 0.75 + 0.25 * w;
  f.tube({ part: 'trunk', bones: ['Chest', 'Body', 'Hips'], k: 0.05, keys: [
    ...B.trunk.map(([z, y, s, u, d]) => ({ p: T(0, y * deep, z * L), r: [s * w, u * (0.6 + 0.4 * w), d * deep] as V3 })),
    { p: [0, tr[1] - 0.006, tr[2] + 0.004], r: B.stern },
  ] });
  const slim = k.traits.body.neckwide ?? 1;
  f.tube({ part: 'neck', bones: ['Chest', ...names, 'Head'], k: o.join ?? 0.045, keys: [
    { p: [0, lerp(n[0][1], c[1], 0.35), lerp(n[0][2], c[2], 0.3)], r: B.neck[0] * thick },
    ...n.map((p, i) => ({ p, r: B.neck[i + 1] * (i ? 0.5 + 0.5 * thick : thick) * lerp(1, slim, Math.min(1, i / 2)) })),
    { p: h(0, 0, 0.006), r: B.neck[B.neck.length - 1] * hs },
  ] });
  for (const [[y, z, a, b, l, turn], kk] of [[B.skull, 0.03], [B.cheek, 0.026]] as [number[], number][]) if (a) f.ball({ part: 'head', bone: 'Head', at: h(0, y, z), r: [a * hs, b * hs, l * hs], k: kk * hs, turn: [turn ?? 0, 0, 0] });
  const e = k.j('LeftEye'), r = B.eye * hs, br = o.brow ?? 1;
  if (br > 0) f.both(() => f.ball({ part: 'head', bone: 'Head', at: [e[0] * 0.86, e[1] + r * 0.98, e[2] - r * 0.1], r: [r * 0.55 * br, r * 0.42 * br, r * 1.25], k: r * 0.9, turn: [8, 0, 0] }));
  const drum = B.drum ?? [B.shank * 1.6, B.shank * 1.9];
  stilts(k, { thigh: [B.thigh[0] * (0.6 + 0.4 * w), B.thigh[1]], drum, shank: B.shank, toe: B.toe, bare: B.bare ?? 0.86, knob: B.knob ?? 1.15 });
  f.finer('y', h(0, -0.045, 0)[1], h(0, 0.1, 0)[1], o.finer ?? 1.8);
}

/** Both legs, as `legs` in birds.ts draws them, with the shin bare from `bare` of its way down on (`shin`), and a knob for an ankle. */
export function stilts(k: Kit, o: { thigh: [number, number]; drum: [number, number]; shank: number; toe: number; bare: number; knob: number; flesh?: boolean }): void {
  k.flesh.cell *= Math.pow(clamp(k.detail, 0.2, 1), 0.3);
  const f = k.flesh, least = (0.66 * f.cell) / Math.min(1, k.detail), R = Math.max(o.shank, least), toe = Math.max(o.toe, least * 0.62), q = birdOf(k.skel).joints, all = q.toes ?? {};
  f.both(() => f.limb('leg', 0.045, () => {
    const [h, n, c, b] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => v3(k.j('Left' + j))), on = (v: number) => n.clone().lerp(c, v), m = on(o.bare * 0.6), low = on(o.bare), foot = (v: number) => c.clone().lerp(b, v).toArray() as V3;
    f.tube({ part: 'thigh', bones: ['LeftThigh', 'LeftShin'], side: [1, 0, 0], k: 0.018, keys: [
      { p: [h.x, h.y - 0.02, h.z], r: o.thigh }, { p: [n.x, n.y + 0.02, n.z - 0.03], r: [o.thigh[0] * 0.92, o.thigh[1] * 0.86] }, { p: m.toArray() as V3, r: [lerp(o.thigh[0], o.drum[0], 0.5), lerp(o.thigh[1], o.drum[1], 0.55)] }, { p: low.toArray() as V3, r: o.drum },
    ] });
    // dry and scaly, thick at the joints
    const shin: { p: V3; r: [number, number] }[] = o.bare < 0.8 ? [{ p: on(o.bare - 0.06).toArray() as V3, r: [R * 1.06, R * 1.16] }, { p: on(lerp(o.bare, 1, 0.5)).toArray() as V3, r: [R * 0.96, R * 1.04] }] : [{ p: low.toArray() as V3, r: [R * 1.02, R * 1.02] }];
    f.tube({ part: 'shank', bones: ['LeftShin', 'LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.01, keys: [
      ...shin, { p: c.toArray() as V3, r: [R * Math.max(1, o.knob * 0.92), R * o.knob * 1.1] }, { p: foot(0.22), r: [R * 0.92, R * 1.04] }, { p: foot(0.75), r: [R * 0.92, R * 1.02] }, { p: [b.x, Math.max(b.y, toe * 1.1) + toe * 0.3, b.z], r: [R * 1.18, R * 1.12] },
    ] });
    for (const t of ['In', 'Mid', 'Out', 'Back'] as const) {
      const d = all[t];
      if (!d) continue;
      const a = (d[1] * Math.PI) / 180, at = (v: number, y: number): V3 => [b.x + Math.sin(a) * d[0] * v, y * toe, b.z + Math.cos(a) * d[0] * v], g = t === 'Mid' ? 1.06 : 1;
      f.tube({ part: 'toe', bones: ['LeftToe', `LeftToe${t}`, `LeftTip${t}`], side: [Math.cos(a), 0, -Math.sin(a)], k: 0.006, keys: [
        { p: at(0, 1.25), r: toe * 1.05 * g }, { p: at(0.28, 1.15), r: [toe * 1.02 * g, toe * 1.08] }, { p: at(0.46, 1.0), r: [toe * 0.84 * g, toe * 0.88] }, { p: at(0.64, 1.02), r: [toe * 0.95 * g, toe * 0.98] }, { p: at(0.8, 0.86), r: [toe * 0.74 * g, toe * 0.76] }, { p: at(0.93, 0.86), r: [toe * 0.78 * g, toe * 0.8] },
      ] });
    }
  }));
  f.finer('y', 0, toe * 3.2, 2);
}

/** In `parts`: the rows of the body, smaller and smaller into the neck, trousers and the folded wings. */
export function coat(k: Kit, B: Build, o: { gap?: number; long?: number; collar?: number; collarLong?: number; fluff?: number; wing?: Partial<WingOptions>; under?: number; back?: (p: Vector3) => number; fine?: 0 | 1 } = {}): void {
  const T = trunk(k), L = k.b('length'), wl = k.b('wings'), fl = k.b('fluff'), names = k.skel.roles.neck, n = names.map((b) => k.j(b)), g = o.gap ?? 0.048, low = k.j('LeftShin')[1];
  const line = [T(0, 0.01, 0.31 * L), T(0, 0, 0.2 * L), T(0, 0, 0.05 * L), T(0, 0, -0.1 * L), T(0, 0.01, -0.22 * L), k.j('Tail1')];
  plumage(k, { line, gap: g, len: g * (o.long ?? 2.1) * (0.6 + 0.4 * fl), wide: g * 0.7, rise: 0.12, fine: o.fine ?? 0, where: ({ p, s, part }) => (part === 'head' ? 0 : part === 'neck' ? (p.y > n[0][1] + 0.012 ? 0 : 0.55) : (p.y < low ? 0.85 : 1) * (o.back?.(p) ?? 1) * lerp(0.62, 1.06, smoothstep(0.02, 0.3, s))) });
  // from the breast into the neck they get smaller and smaller, `collar` joints up
  const up = o.collar ?? 1;
  if (up > 0) { const i = Math.min(n.length - 1, Math.floor(up)), a = v3(n[i]).lerp(v3(n[Math.min(n.length - 1, i + 1)]), up - i); plumage(k, { kind: 'collar', line: [a.toArray() as V3, ...n.slice(0, i + 1).reverse(), [0, n[0][1] - 0.05, n[0][2] - 0.035]], gap: g * 0.5, len: g * (o.collarLong ?? 1.05), wide: g * 0.33, rise: 0.09, fine: o.collarLong ? 4 : 0, tip: o.collarLong ? 0.7 : 0.1, way: (_p, q) => new Vector3(q.x * 0.3, -1, -0.35), where: ({ s }) => lerp(0.72, 1, s) }); }
  if (o.fluff !== 0) tufts(k, 'fluff', (q) => (q.part === 'thigh' && q.s > 0.12 ? (q.s > 0.86 ? 0.65 : 1) : 0), { gap: g * 0.7, len: g * 1.35 * fl * (o.fluff ?? 1), wide: g * 0.45, rise: 0.17, way: (_p, q) => [q.x * 0.2, -1, -0.35] });
  const long = B.wing.map((l) => l * wl) as V5;
  wrap(k, B, 0, () => { wing(k, { long, wide: B.wide ?? 0.033, off: 0, thick: 0.02, tip: 0.35, primaries: 10, secondaries: 12, camber: 0.08, coverts: 3, ...o.wing }); underwing(k, o.under ?? 1.45); });
}
/**
 * A folded wing is flat; a body is not. What `draw` puts on the coat is laid round the trunk: over the back at its upper edge,
 * in to the tail behind. (The joints stay where they are, so an open wing is a little hollow, as a wing is.)
 */
export function wrap(k: Kit, B: Build, off: number, draw: () => void): void {
  const s = k.sink('coat'), from = s.count, w = k.b('bulk'), L = k.b('length'), deep = 0.45 + 0.55 * w, at = inTrunk(k), x0 = k.j('LeftArm')[0] + off, rows = [...B.trunk].sort((a, b) => b[0] - a[0]), p = new Vector3();
  draw();
  for (let i = from; i < s.count; i++) {
    p.set(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]);
    const [y, z] = at(p), f = z / L, n = rows.findIndex((r) => r[0] < f), j = n < 0 ? rows.length - 1 : Math.max(1, n), a = rows[j - 1], c = rows[Math.min(j, rows.length - 1)], t = n < 0 ? 1 : clamp((a[0] - f) / (a[0] - c[0] || 1), 0, 1), g = (e: number) => lerp(a[e], c[e], t);
    // (behind the last row the tail takes over)
    const past = Math.max(0, rows[rows.length - 1][0] - f), W = Math.max(0.03, g(2) * w * (1 - 1.6 * past)), up = y - g(1) * deep, h = up > 0 ? g(3) * (0.6 + 0.4 * w) + 0.018 : g(4) * deep, e = clamp(up / h, -1.15, 1.35), x = Math.max(0.3, 1 - (up > 0 ? 0.52 : 0.3) * e * e) * (W + 0.012) + (Math.abs(p.x) - x0);
    s.pos[i * 3] = Math.sign(p.x) * Math.max(0.006, x);
  }
}
/** The row of small feathers under the wing made longer (straight after `wing()`): what is seen of a wing from below is then the lining, and not the colour of its upper side. */
export function underwing(k: Kit, longer = 1.5): void {
  const s = k.sink('coat'), P = (i: number) => new Vector3(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]);
  let all: { i: number; v: number }[] = [], was = -1;
  const done = () => {
    if (!all.length) return;
    const top = Math.max(...all.map((e) => e.v)), mid = (v: number) => { const q = all.filter((e) => e.v === v); return q.reduce((m, e) => m.add(P(e.i)), new Vector3()).multiplyScalar(1 / q.length); }, root = mid(0), d = mid(top).sub(root), len = d.length();
    for (const e of all) { s.pos[e.i * 3] += d.x * e.v * (longer - 1) - Math.sign(root.x) * len * 0.14 * e.v; s.pos[e.i * 3 + 1] += d.y * e.v * (longer - 1); s.pos[e.i * 3 + 2] += d.z * e.v * (longer - 1); }
    all = [];
  };
  for (const t of k.tags) if (t.sink === 'coat' && t.on.startsWith('~under~')) { const v = +t.on.split('~')[3]; if (v < was) done(); was = v; all.push({ i: t.from, v }); }
  done();
}

// ---- bills -----------------------------------------------------------------------------------------------------------------------------------------
export interface BillLine {
  /** The line of the lips on the middle line, from inside the head to its end: straight, bent, whatever it is. */
  line: V3[];
  /** Along it (0 to 1): half its width, how high the upper one stands over the line, how deep the lower one hangs under it. */
  wide: (f: number) => number;
  high: (f: number) => number;
  low: (f: number) => number;
  /** How far the lower one goes (0.97 of the line), and how wide it is against the upper (0.9). */
  lower?: number;
  slim?: number;
  /** A round back (1), a ridge (1.6) or a flat one (0.5); the lower one's too. */
  ridge?: number;
  keel?: number;
  /** Where a colour ends, 0 to 1 along it: there it has rows for a clean edge. */
  cuts?: number[];
  /** The nostril: how far along, how high up its side, how long. 0: none. */
  nostril?: [number, number, number];
  tongue?: boolean;
  rows?: number;
}
/** Where a bill's line is, and the way up from it, `f` of the way along. */
export const along = (line: V3[]): { at: (f: number) => Vector3; up: (f: number) => Vector3; t: (f: number) => Vector3 } => { const c = curve(line.map(v3)), t = (f: number) => c(Math.min(1, f + 0.02)).sub(c(Math.max(0, f - 0.02))).normalize(); return { at: c, t, up: (f) => { const d = t(f); return new Vector3(0, d.z, -d.y); } }; };
/**
 * A bill, painted by `paint` as feathers are: `barb(p)` has the kind `bill` (the upper half, on the head) or `billLow` (on
 * the jaw), `v` along it from the root to the tip and `u` -1 and 1 at its edges and 0 on its back.
 */
export function bill(k: Kit, o: BillLine): void {
  const { at, up } = along(o.line), n = o.rows ?? 22, cols = k.n(14), cuts = (o.cuts ?? []).flatMap((c) => [c - 0.004, c + 0.004]);
  for (const s of [1, -1] as const) {
    const skin = k.on(s > 0 ? 'Head' : 'Jaw'), end = s > 0 ? 1 : o.lower ?? 0.97, kind = s > 0 ? 'bill' : 'billLow', H = s > 0 ? o.high : o.low, e = (s > 0 ? o.ridge : o.keel) ?? 1;
    const fs = [...Array.from({ length: n + 1 }, (_, i) => 1 - Math.pow(1 - i / n, 1.25)), ...cuts].sort((a, b) => a - b), nr = fs.length, P = new Float32Array(nr * (cols + 1) * 3), N = new Float32Array(P.length);
    fs.forEach((g, i) => {
      const f = g * end, c = at(f), y = up(f), w = Math.max(0.0005, o.wide(g) * (s > 0 ? 1 : o.slim ?? 0.9)), h = Math.max(0.0005, H(g));
      for (let j = 0; j <= cols; j++) { const q = (j / cols) * Math.PI, x = Math.cos(q), v = Math.sin(q), m = (i * (cols + 1) + j) * 3; const p = c.clone().addScaledVector(y, s * Math.pow(v, e) * h); P.set([Math.sign(x) * Math.pow(Math.abs(x), 0.85) * w, p.y, p.z], m); N.set([x, y.y * s * v + 0.001 * s, y.z * s * v], m); }
    });
    const S = k.sink('coat'), base = S.count;
    addGrid(S, nr, cols + 1, P, () => skin, { hint: N });
    fs.forEach((g, i) => { for (let j = 0; j <= cols; j++) k.tags.push({ sink: 'coat', from: base + i * (cols + 1) + j, to: base + i * (cols + 1) + j + 1, on: `~${kind}~0~${g.toFixed(3)}~${Math.cos((j / cols) * Math.PI).toFixed(3)}`, at: null, tip: 1 }); });
    // what is seen when it opens
    const M = new Float32Array((n + 1) * 5 * 3), Mn = new Float32Array(M.length);
    for (let i = 0; i <= n; i++) { const g = (i / n) * 0.985, c = at(g * end), y = up(g * end), w = Math.max(0.0005, o.wide(g) * (s > 0 ? 1 : o.slim ?? 0.9) * 0.95), h = Math.min(H(g), o.wide(g)); for (let j = 0; j < 5; j++) { const u = j / 2 - 1, p = c.clone().addScaledVector(y, s * (0.08 + 0.4 * (1 - u * u)) * h); M.set([u * w, p.y, p.z], (i * 5 + j) * 3); Mn.set([0, -s * y.y, -s * y.z], (i * 5 + j) * 3); } }
    addGrid(k.sink('mouth'), n + 1, 5, M, () => skin, { hint: Mn });
  }
  if (o.tongue !== false) k.cord('tongue', [0.2, 0.4, 0.6, 0.72].map((f) => at(f).addScaledVector(up(f), -Math.min(o.low(f), 0.012) * 0.12)), [Math.min(o.low(0.4), 0.02) * 0.16, o.wide(0.4) * 0.45], k.on('Jaw'));
  if (o.nostril) { const [f, y, l] = o.nostril, c = at(f).addScaledVector(up(f), o.high(f) * y), t = along(o.line).t(f), q = Math.acos(clamp(y, 0, 1)) , x = o.wide(f) * Math.pow(Math.sin(q), 0.85) * 0.98; k.sides((s) => k.bead('nostril', [s * x, c.y, c.z], [0.0016 + l * 0.08, l * 0.2, l * 0.5], k.on('Head'), { rows: 5, cols: 8, turn: [-Math.atan2(t.y, t.z) * (180 / Math.PI), 0, 0] })); }
}
/** The usual run of a bill's width or height: `a` at its root, `b` before its end, and a round end from `round` on (1: a point). */
export const taper = (a: number, b: number, round = 0.85, bend = 1) => (f: number): number => lerp(a, b, Math.pow(clamp(f, 0, 1), bend)) * (round >= 1 ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow(clamp((f - round) / (1 - round), 0, 1), 2.2))));

// ---- paint -----------------------------------------------------------------------------------------------------------------------------------------
/** What a feather is, by its kind. */
export const sort = (b: Barb) => { const small = /^(body|collar|covert|lesser|fluff|under|uppertail|undertail|head|cape)$/.test(b.kind), quill = b.kind === 'primary' || b.kind === 'secondary' || b.kind === 'tertial', tail = b.kind === 'tail'; return { small, quill, tail, shaft: Math.abs(b.u) < 0.05, rim: small ? Math.max(edge(Math.abs(b.u), 0.65, 0.06), edge(b.v, 0.83, 0.04)) : Math.max(edge(Math.abs(b.u), 0.76, 0.12), edge(b.v, 0.93, 0.05)) }; };
/** Last on a feather: its edge darker and its shaft drawn, or a white one is a blot and a black one a hole. */
export function drawn(p: Spot, b: Barb, much = 1): void {
  const { rim, shaft, quill, tail } = sort(b), v = p.c[0] + p.c[1] + p.c[2], pale = v > 1.75, dark = v < 0.6;
  if (dark) p.mix([0.62, 0.66, 0.78], 0.1 * rim * much);
  else p.tone(1 - (pale ? 0.16 : 0.25) * rim * much);
  if (shaft) dark ? p.mix([0.62, 0.66, 0.78], 0.12) : p.tone(tail || quill ? (pale ? 0.82 : 1.25) : 0.92);
}
/** Bars across a feather, `n` of them, `fill` of the way dark: 0 or 1. */
export const bars = (b: Barb, n: number, fill = 0.45, slant = 0.18): number => { const f = b.v * n + slant * Math.abs(b.u), d = Math.abs(f - Math.floor(f) - 0.5) * 2; return 1 - edge(d, fill, 0.12); };

// ---- plumes ----------------------------------------------------------------------------------------------------------------------------------------
const wild = (n: number): number => { const s = Math.sin(n * 78.23 + 1.7) * 43758.5; return s - Math.floor(s); };
/**
 * A plume whose barbs do not hold together: broad, its edges in locks, its end curled over (an ostrich's, a boa's). As
 * `feather`: painted with `barb` where it goes to the coat; into a `sink` of its own it is a thing worn.
 */
export function loose(k: Kit, kind: string, o: { line: (V3 | Vector3)[]; out: V3 | Vector3; wide: number; skin: Skin | ((v: number) => Skin); i?: number; seed?: number; rows?: number; flat?: number; sink?: string; cup?: number }): void {
  const pts = o.line.map(v3), c = curve(pts), out0 = v3(o.out).normalize(), rows = Math.max(6, Math.round((o.rows ?? 13) * (k.detail < 0.65 ? 0.7 : 1))), us = [-1, -0.55, 0, 0.55, 1], P = new Float32Array((rows + 1) * 5 * 3), H = new Float32Array(P.length), side = new Vector3(), out = new Vector3(), p = new Vector3(), sd = o.seed ?? 0, skins: Skin[] = [];
  for (let r = 0; r <= rows; r++) {
    const v = r / rows, q = c(v), t = c(Math.min(1, v + 0.05)).sub(c(Math.max(0, v - 0.05))).normalize();
    side.crossVectors(out0, t).normalize();
    out.crossVectors(t, side);
    const full = Math.sqrt(Math.max(0.0004, 1 - Math.pow(Math.max(0, (v - 0.55) / 0.45), 2.2))) * lerp(0.35, 1, smoothstep(0, 0.35, v));
    us.forEach((u, j) => {
      // (locks: in and out by turns, each lock running a little ahead)
      const lock = Math.abs(u) < 0.1 ? 0 : (r % 2 ? 0.16 : -0.14) + 0.14 * (wild(sd + r * 3.1 + j) - 0.5), w = o.wide * full * (1 + lock * Math.abs(u));
      p.copy(q).addScaledVector(side, u * w).addScaledVector(out, -(o.cup ?? 0.34) * w * u * u + 0.1 * o.wide * Math.sin(r * 1.7 + j * 2 + sd) * Math.abs(u)).addScaledVector(t, Math.abs(u) * o.wide * 0.3 * (r % 2 ? 1 : 0.2) * (r < rows ? 1 : 0));
      P.set([p.x, p.y, p.z], (r * 5 + j) * 3);
      H.set([out.x, out.y, out.z], (r * 5 + j) * 3);
    });
    skins.push(typeof o.skin === 'function' ? o.skin(v) : o.skin);
  }
  const s = k.sink(o.sink ?? 'coat'), base = s.count;
  addGrid(s, rows + 1, 5, P, (i) => skins[i], { hint: H });
  const flat = o.flat ?? 0;
  if (flat) for (let i = base; i < s.count; i++) { p.set(s.nor[i * 3], s.nor[i * 3 + 1], s.nor[i * 3 + 2]).multiplyScalar(1 - flat).addScaledVector(out0, flat).normalize(); s.nor[i * 3] = p.x; s.nor[i * 3 + 1] = p.y; s.nor[i * 3 + 2] = p.z; }
  if (!o.sink) for (let r = 0; r <= rows; r++) for (let j = 0; j < 5; j++) k.tags.push({ sink: 'coat', from: base + r * 5 + j, to: base + r * 5 + j + 1, on: `~${kind}~${(o.i ?? 0).toFixed(3)}~${(r / rows).toFixed(3)}~${(us[j] * (r % 2 ? 1 : 0.8)).toFixed(2)}`, at: null, tip: 1 });
}

export interface PlumeRows {
  /** From the stern (behind) to the breast, in trunk lengths, and how many rows on that way. */
  from?: number;
  to?: number;
  rows?: number;
  /** Half the number round the trunk, and how far down its sides they go (degrees from the top). */
  n?: number;
  round?: number;
  len: number | ((f: number, q: number) => number);
  wide: number;
  /** Off the body in its middle, and its end curled up again, in its own lengths. */
  lift?: number;
  curl?: number;
  /** How far it hangs down its side instead of lying along the back (1). */
  hang?: number;
}
/** The trunk in rows of loose plumes, the hindmost first. */
export function plumes(k: Kit, kind: string, o: PlumeRows): void {
  const T = trunk(k), L = k.b('length'), far = k.detail < 0.65 ? 0.6 : 1, rows = Math.max(4, Math.round((o.rows ?? 8) * Math.sqrt(far))), n = Math.max(4, Math.round((o.n ?? 6) * far)), from = o.from ?? -0.24, to = o.to ?? 0.2, back = v3(T(0, 0, -1)).sub(v3(T(0, 0, 0)));
  for (let r = 0; r < rows; r++) for (let i = -n; i < n + (r % 2 ? 0 : 1); i++) {
    const f = r / (rows - 1), q = ((i + (r % 2 ? 0.5 : 0)) / n), a = q * (o.round ?? 140) * (Math.PI / 180), z = lerp(from, to, f) * L, c = v3(T(0, 0, z)), d = v3(T(Math.sin(a), Math.cos(a), z)).sub(c).normalize(), p = k.flesh.hit(c, d, 1, true), sd = r * 31 + i * 7.3;
    if (!p) continue;
    const m = k.flesh.normal(p.x, p.y, p.z, new Vector3()), way = back.clone().add(new Vector3(0, -(o.hang ?? 1) * Math.abs(q) * 1.1, 0)).add(new Vector3(0.24 * (wild(sd) - 0.5), 0, 0)), len = (typeof o.len === 'number' ? o.len : o.len(f, Math.abs(q))) * (0.85 + 0.3 * wild(sd + 3)), up = o.lift ?? 0.16, curl = o.curl ?? 0.22;
    way.addScaledVector(m, -way.dot(m)).normalize();
    p.addScaledVector(m, -0.006);
    loose(k, kind, { line: [0, 0.32, 0.68, 1].map((v) => p.clone().addScaledVector(way, len * v * (1 - 0.1 * v)).addScaledVector(m, len * (up * Math.sin(Math.PI * Math.min(1, v * 1.15)) + curl * v * v * v)).add(new Vector3(0, -len * 0.16 * v * v, 0))), out: m, wide: o.wide, skin: k.skinAt(p), i: f, seed: sd, rows: 9, flat: 0.35 });
  }
}
/** Feathers like hair, that hang down both sides from a parting along the back. `where` as in `k.shag`. */
export const hair = (k: Kit, where: Parameters<Kit['shag']>[0], o: { len: number; wide: number; gap: number; droop?: number; rise?: number; back?: number; vary?: number }): void => k.shag(where, { thick: 0.42, belly: 0.4, points: 4, ...o, droop: o.droop ?? 0.35, rise: o.rise ?? 0.3, vary: o.vary ?? 0.7, way: (_p, n) => [Math.sign(n.x || 1) * Math.min(0.5, Math.abs(n.x)) * 0.8, -0.75, -(o.back ?? 0.75)] });
/** Lashes on both upper lids, `len` eye radii long: they go down with the lid. */
export function lashes(k: Kit, r: number, dir: V3, o: { n?: number; len?: number; channel?: string } = {}): void {
  const N = o.n ?? 7, len = r * (o.len ?? 1.1), n0 = v3(dir).normalize();
  k.sides((s, side) => {
    const e = v3(k.j(side + 'Eye')), n = n0.clone().setX(n0.x * s), x = new Vector3().crossVectors(UP, n).normalize(), y = new Vector3().crossVectors(n, x).normalize();
    for (let i = 0; i < N; i++) {
      const q = lerp(-64, 58, i / (N - 1)) * (Math.PI / 180) * s, d = x.clone().multiplyScalar(Math.sin(q)).addScaledVector(y, Math.cos(q)), a = e.clone().addScaledVector(d, r * 0.86).addScaledVector(n, r * 0.62), way = n.clone().multiplyScalar(0.8).addScaledVector(d, 0.55), l = len * (1 - 0.22 * Math.abs((i / (N - 1)) * 2 - 1));
      k.spike(o.channel ?? 'lash', [a, a.clone().addScaledVector(way, l * 0.5), a.clone().addScaledVector(way, l * 0.85).addScaledVector(y, l * 0.42)], r * 0.1, k.on(side + 'Lid'), { tip: 0.2, cols: 5, steps: 4 });
    }
  });
}

// ---- words for their clips ----------------------------------------------------------------------------------------------------------------------------
export const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** A clip with something more to it; and one of the plan. */
export const more = (c: AnimalClip, fn: AnimalClip['fn'], o: Partial<AnimalClip> = {}): AnimalClip => ({ ...c, ...o, fn: (p, t, u, a) => { c.fn(p, t, u, a); fn(p, t, u, a); } });
export const upon = (name: string, fn: AnimalClip['fn'], o: Partial<AnimalClip> = {}): AnimalClip => more(BIRD[name], fn, o);
/** The head laid on its own back between the wings, the bill along it or in the feathers (`up` degrees), `k` of the way: how whoever has a long neck or a long bill sleeps. `high` over the shoulder, `back` behind it. */
export function nestle(p: APose, a: ClipContext, k: number, o: { up?: number; high?: number; back?: number } = {}): void {
  if (k <= 0) return;
  const s = p.skel, c = chestOf(p, a.L), sh = s.j('LeftArm'), e = smoothstep(0, 1, k), to = new Vector3(sh[0] * 0.22, sh[1] + (o.high ?? 0.07), sh[2] - (o.back ?? 0.13)).sub(s.at[s.index.Chest]).applyQuaternion(c.q).add(c.at), mid = headOn(p, a, { up: 0.02, ahead: -0.22, left: 0.4 });
  neckTo(p, a.L, e < 0.5 ? headOn(p, a).lerp(mid, e * 2) : mid.clone().lerp(to, e * 2 - 1), { left: 170 * e, up: (o.up ?? -22) * e, tilt: -6 * e, arch: -e }, Math.min(1, k * 4));
}
type Bed = (o: Record<string, string>) => { up?: number; high?: number; back?: number };
const inBed = (o: Bed): Record<string, AnimalClip> => ({
  FallAsleep: { ...BIRD.FallAsleep, label: 'Put its bill in its back', fn: (p, t, _u, a) => {
    carried(p, a);
    const nod = hold(t, 0.1, 0.8, 0.86, 1), k = ramp(t, 1.2, 2.5);
    brood(p, a, 1, 1 - smoothstep(0, 0.15, k));
    p.neck({ up: -14 * nod }).head({ up: -10 * nod });
    nestle(p, a, k, o(a.options));
    wings(p, a, { raise: 4 + 7 * hold(t, 1.7, 2.2, 2.35, 2.7) });
    p.blink(keys(t, [[0, 0], [0.7, 0.9], [1, 0.1], [2.2, 1]]));
  } },
  Sleep: { ...BIRD.Sleep, label: 'Sleep with its bill in its back', fn: (p, t, u, a) => {
    carried(p, a);
    brood(p, a, 1, 0);
    nestle(p, a, 1, o(a.options));
    p.breathe(u, 1.8);
    wings(p, a, { raise: 4 + 1.5 * wave(u) + 3 * hold(t, 3.4, 3.5, 3.55, 3.8) });
    p.tail({ up: 1.5 * wave(u), left: 6 * hold(t, 3.4, 3.45, 3.7, 3.9) * wave(t * 6) });
    p.blink(1);
  } },
});
/** The plan's clips on the ground and out of the air, for legs as long as these: the shins need more room under it (`sink`, leg lengths, and the knees turned out) and the feet more air before they touch. */
export const folded = (sink: number, splay = 12, air = 0.12, bed?: Bed): Record<string, AnimalClip> => ({ ...Object.fromEntries(Object.entries({ SitDown: BIRD.SitDown, Sit: BIRD.Sit, StandUp: BIRD.StandUp, FallAsleep: BIRD.FallAsleep, Sleep: BIRD.Sleep, ...(bed ? alive(inBed(bed)) : {}) }).map(([n, c]) => [n, more(c, (p) => { p.sink -= sink * p.lie; p.leg('*', { splay: splay * p.lie }); })])), Land: upon('Land', (p, t) => void (p.y += air * hold(t, 0.02, 0.2, 0.42, 0.6))) });
export const level = (a: ClipContext): number => a.manner.head ?? 0;
/** Where the head is when the trunk is moved and the neck goes along with it, in neck lengths over that. */
export const headOn = (p: APose, a: ClipContext, o: { up?: number; ahead?: number; left?: number } = {}, much = 1): Vector3 => headAt(p, o).add(new Vector3(p.x, p.y * much, p.z).multiplyScalar(a.L));
/** How the head is turned in a pose, before the ground has its say. */
export function headTurn(p: APose, L: number): Quaternion {
  const q = chestOf(p, L).q.clone();
  for (const b of [...p.skel.roles.neck, 'Head']) { const t = p.turns.get(b); if (t) q.multiply(t); }
  return q;
}
/** What hangs from the head (`bones`, children of it) hangs straight down, `much` of the way, whatever the head does; it swings from there. After everything else. */
export function plumb(p: APose, a: ClipContext, bones: string[], much = 1): void {
  if (!bones.some((b) => p.skel.has(b))) return;
  const q = headTurn(p, a.L), x = X.clone().applyQuaternion(q), back = q.clone().invert().multiply(new Quaternion().setFromAxisAngle(UP, Math.atan2(-x.z, x.x)));
  // (a head upside down has its wattles on its cheeks, and not through its skull)
  const w = 2 * Math.acos(clamp(Math.abs(back.w), 0, 1)), k = much * Math.min(1, 1.9 / Math.max(w, 0.01)), t = new Quaternion().slerp(back, k);
  for (const b of bones) if (p.skel.has(b)) p.turns.set(b, t.clone().multiply(p.turns.get(b) ?? new Quaternion()));
}
/** All the clips of a species, those of the plan too, with something done after each: what hangs hung. */
export function hung(clips: Record<string, AnimalClip | null>, bones: string[], much = 1): Record<string, AnimalClip | null> {
  const out: Record<string, AnimalClip | null> = { ...clips };
  for (const [n, c] of Object.entries({ ...BIRD, ...clips })) if (c && n !== 'Stand') out[n] = { ...c, fn: (p, t, u, a) => { c.fn(p, t, u, a); plumb(p, a, bones, much); } };
  return out;
}

// ---- what they wear is made with ------------------------------------------------------------------------------------------------------------------------
export const cloth_ = (color: string) => ({ kind: 'cloth' as const, color }), metal = (color: string) => ({ kind: 'metal' as const, color }), leather = (color: string) => ({ kind: 'leather' as const, color }), knit = (color: string) => ({ kind: 'knit' as const, color }), rubber = (color: string) => ({ kind: 'rubber' as const, color }), felt = (color: string) => ({ kind: 'felt' as const, color }), straw = (color: string) => ({ kind: 'straw' as const, color }), plastic = (color: string) => ({ kind: 'plastic' as const, color });
/** A point in the trunk's own frame: [up from its axis, along it]. The other way round is `trunk(k)`. */
export function inTrunk(k: Kit): (p: Vector3) => [number, number] {
  const { joints: { body: [by, bz] }, slope } = birdOf(k.skel), c = Math.cos((slope * Math.PI) / 180), s = Math.sin((slope * Math.PI) / 180);
  return (p) => [(p.y - by) * c - (p.z - bz) * s, (p.z - bz) * c + (p.y - by) * s];
}
/** `turn` of a bead whose Z is to look along `n`. */
export const facing = (n: Vector3): V3 => [-Math.asin(clamp(n.y, -1, 1)) / (Math.PI / 180), Math.atan2(n.x, n.z) / (Math.PI / 180), 0];
export const upright = (at: Vector3, y: Vector3, size = 1, ahead = new Vector3(0, 0, 1)): Matrix4 => { const u = y.clone().normalize(), z = ahead.clone().addScaledVector(u, -ahead.dot(u)); if (z.lengthSq() < 1e-4) z.set(1, 0, 0).addScaledVector(u, -u.x); z.normalize(); return new Matrix4().makeBasis(new Vector3().crossVectors(u, z).multiplyScalar(size), u.clone().multiplyScalar(size), z.multiplyScalar(size)).setPosition(at); };
/** A round line about `at`, square to `n`. */
export const circle = (at: Vector3, n: Vector3, r: number, steps = 18): Vector3[] => { const m = upright(at, n, r); return Array.from({ length: steps }, (_, i) => new Vector3(Math.sin((i / steps) * TAU), 0, Math.cos((i / steps) * TAU)).applyMatrix4(m)); };
export const loop = (k: Kit, channel: string, pts: Vector3[], r: number | [number, number], skin: Skin | ((p: Vector3) => Skin), up?: Vector3): void => sweep(k.sink(channel), pts, typeof r === 'number' ? r : () => r, skin, { closed: true, cols: 7, up });
/** The feathers of the body laid flat along what lies on them. */
export const flat = (k: Kit, at: Vector3[], near: number): void => press(k, (p) => (at.some((q) => q.distanceToSquared(p) < near * near) ? 1 : -1), ['body', 'collar', 'cape', 'head', 'hackle']);
/** A flat band along points, each with its own way out: a strap that turns as the body does. */
export function ribbonOn(k: Kit, channel: string, pts: Vector3[], out: Vector3[], wide: number | ((f: number) => number), thick: number, skin: (p: Vector3) => Skin): void {
  const n = pts.length, prof: [number, number][] = [[-1, 0], [-1, 0.8], [-0.8, 1], [0.8, 1], [1, 0.8], [1, 0]], P = new Float32Array(n * prof.length * 3), N = new Float32Array(P.length), sk = pts.map((p) => skin(p).slice());
  pts.forEach((p, i) => {
    const t = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), o = out[i].clone().addScaledVector(t, -out[i].dot(t)).normalize(), x = new Vector3().crossVectors(o, t), w = typeof wide === 'number' ? wide : wide(i / (n - 1));
    prof.forEach(([a, b], j) => { const q = p.clone().addScaledVector(x, a * w * 0.5).addScaledVector(o, b * thick), m = (i * prof.length + j) * 3; P.set([q.x, q.y, q.z], m); N.set([o.x + a * 0.4 * x.x, o.y + a * 0.4 * x.y, o.z + a * 0.4 * x.z], m); });
  });
  addGrid(k.sink(channel), n, prof.length, P, (i) => sk[i], { hint: N });
}
/** A box with soft corners, `r` its half sizes along `m`'s axes. */
export const bale = (k: Kit, channel: string, m: Matrix4, r: V3, skin: Skin, hard = 0.45, warp?: (p: Vector3) => void): void => { const q = new Matrix4().copy(m).scale(new Vector3(...r)), s = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), hard); ball(k.sink(channel), q, skin, { rows: 14, cols: k.n(24), warp: (p) => { p.set(s(p.x), s(p.y), s(p.z)); warp?.(p); } }); };
/** The leg between the hock and the toes, `f` of the way down: the place, the way up along it, and how thick it is there. */
export const shankOf = (k: Kit, side: 'Left' | 'Right', f: number): { p: Vector3; up: Vector3; r: number } => { const a = v3(k.j(side + 'Foot')), b = v3(k.j(side + 'Toe')), p = a.clone().lerp(b, f), h = k.flesh.hit(p, new Vector3(side === 'Left' ? 1 : -1, 0, 0), 0.1); return { p, up: a.sub(b).normalize(), r: h ? h.distanceTo(p) : 0.02 }; };
/** Round the neck `f` of the way up it: its middle, its way and how thick it is there. */
export function neckRing(k: Kit, f: number): { at: Vector3; ahead: Vector3; r: number } {
  const c = curve([...k.skel.roles.neck, 'Head'].map((b) => v3(k.j(b)))), p = c(f), d = c(Math.min(1, f + 0.08)).sub(c(Math.max(0, f - 0.08))).normalize(), q = k.ring(p, d, 14), at = q.reduce((m, e) => m.add(e.p), new Vector3()).multiplyScalar(1 / 14);
  return { at, ahead: d, r: q.reduce((s, e) => s + e.p.distanceTo(at), 0) / 14 };
}
/** A thing turned round the axis of the hat's place, `c` of the head's half width to the unit: how it is put, and points in it. */
export function hatOn(k: Kit, c: number, o: { ahead?: number; up?: number; tilt?: number; roll?: number } = {}) {
  const a = k.need('hat'), r = a.r * c, m = k.stand('hat', { up: (o.up ?? 0) * r, ahead: (o.ahead ?? 0) * r, tilt: o.tilt }).multiply(new Matrix4().makeRotationZ(((o.roll ?? 0) * Math.PI) / 180)).scale(new Vector3(r, r, r));
  return { r, m, s: k.on(a.bone), P: (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m) };
}
export const hoop = (P: (x: number, y: number, z: number) => Vector3, r: number, y: number | ((q: number) => number), n = 36, wide = 1): Vector3[] => Array.from({ length: n }, (_, i) => { const q = (i / n) * TAU; return P(Math.sin(q) * r * wide, typeof y === 'number' ? y : y(q), Math.cos(q) * r); });
/** A band under the chin, from both sides of a hat (`from` the left one's end) over the cheeks to the throat, with a slider or a buckle. */
export function chinStrap(k: Kit, channel: string, from: Vector3, r: number, slider?: string): void {
  const j = v3(k.j('Jaw')), hz = k.j('Head')[2], h = k.on('Head'), low = k.flesh.hit([0, j.y - r * 0.6, hz], [0, -0.75, 1], 1) ?? j;
  k.sides((s) => {
    const a = from.clone().setX(from.x * s), pts = [a, ...[0.35, 0.7].map((f) => { const g = k.flesh.hit([0, lerp(a.y, low.y, f), lerp(a.z, low.z, f)], [s, 0, 0.05], 1) ?? a.clone().lerp(low, f); return g.add(new Vector3(s * r * 0.9, 0, 0)); }), low.clone().add(new Vector3(s * r * 1.5, -r * 0.8, 0)), low.clone().add(new Vector3(0, -r * 1.1, 0))];
    k.cord(channel, pts, [r * 0.45, r], h, { cols: 6 });
  });
  if (slider) k.bead(slider, low.clone().add(new Vector3(0, -r * 1.4, 0)), [r * 1.7, r * 1.2, r * 1.7], h, { rows: 6, cols: 9 });
}
/** A tied bow without ends: two wings of pleated cloth and a knot, standing out along `n`, `size` from the knot to an end. `level` is the way along it. */
export function tie(k: Kit, channel: string, knot: string, at: Vector3, n: Vector3, size: number, skin: Skin, level = X): void {
  const z = n.clone().normalize(), x = level.clone().addScaledVector(z, -level.dot(z)).normalize(), y = new Vector3().crossVectors(z, x);
  for (const s of [1, -1]) {
    const m = new Matrix4().makeBasis(x.clone().multiplyScalar(size * 0.52 * s), y.clone().multiplyScalar(size * 0.5), z.clone().multiplyScalar(size * 0.2 * s)).setPosition(at.clone().addScaledVector(x, s * size * 0.56).addScaledVector(z, size * 0.1));
    ball(k.sink(channel), m, skin, { rows: 14, cols: 22, warp: (p) => { const f = (p.x + 1) / 2, sq = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 0.6), e = lerp(0.3, 1, smoothstep(0, 0.85, f)); p.x = sq(p.x) - 0.12 * (1 - p.y * p.y) * smoothstep(0.7, 1, f); p.y = sq(p.y) * e; p.z = p.z * (0.55 + 0.45 * f) + 0.3 * (1 - f) * Math.cos(p.y * 7); } });
  }
  bale(k, knot, new Matrix4().makeBasis(x, y, z).setPosition(at.clone().addScaledVector(z, size * 0.13)), [size * 0.14, size * 0.2, size * 0.13], skin, 0.7);
}
/** A straw hat with rows of plait in its brim: `brim` and `high` in the head's half widths, `soft` how much the brim hangs and waves. Its ribbon goes to `band`. Gives the hat's own place. */
export function strawHat(k: Kit, o: { c?: number; brim?: number; high?: number; soft?: number; up?: number; tilt?: number; roll?: number; ahead?: number }): ReturnType<typeof hatOn> {
  const H = hatOn(k, o.c ?? 0.95, { up: o.up ?? -0.25, tilt: o.tilt ?? -6, roll: o.roll ?? 5, ahead: o.ahead }), B = o.brim ?? 2.4, h = o.high ?? 1, soft = o.soft ?? 0.2, bend = (p: Vector3, q: number) => { const e = Math.max(0, Math.hypot(p.x, p.z) - 1); p.y += soft * e * (0.45 * Math.sin(q * 3 + 0.8) + 0.3 * Math.sin(q * 2) - 0.35 * e); };
  const top: [number, number][] = [[B - 0.02, -0.03], [B + 0.04, 0.02]], dome: [number, number][] = [];
  for (let i = 0; i <= 16; i++) top.push([lerp(B, 1.0, i / 16), 0.05 + (i % 2 ? 0.024 : 0)]);
  for (let i = 0; i <= 14; i++) { const q = (i / 14) * Math.PI * 0.5; dome.push([Math.max(0.001, Math.pow(Math.cos(q), 0.5) * (i % 2 ? 1.0 : 0.965)), 0.08 + Math.pow(Math.sin(q), 0.85) * h]); }
  lathe(k.sink('straw'), [...top, ...dome], H.m, H.s, { cols: k.n(38), warp: bend });
  lathe(k.sink('straw'), [[B - 0.02, -0.03], [lerp(1, B, 0.5), 0], [0.96, 0.01]], H.m, H.s, { cols: k.n(38), warp: bend, flip: true });
  lathe(k.sink('band'), [[0.99, 0.08], [1.07, 0.1], [1.055, 0.4], [0.97, 0.42]], H.m, H.s, { cols: k.n(28) });
  tuckAway(k, H.m, h);
  return H;
}
/** The feathers of the crown that would come through a hat (in its own place `m`, a dome of radius 1 and `h` high) are laid down under it. */
export const tuckAway = (k: Kit, m: Matrix4, h = 1): void => { const back = m.clone().invert(), q = new Vector3(); press(k, (p) => { q.copy(p).applyMatrix4(back); return q.y > -0.15 && Math.hypot(q.x, q.z) < 1.12 ? 1 : -1; }, ['crest', 'head', 'body', 'collar', 'plume']); void h; };
export { feather, trunk };
