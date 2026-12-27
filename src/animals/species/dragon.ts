import { fights } from '../clips/fight';
import { Euler, Matrix4, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { addGrid, sweep } from '../../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../../core/math';
import { ball, box, facing, lathe } from '../../core/prims';
import { barb } from '../birds';
import { carried, HUNTING, lie } from '../clips/quadruped';
import { aloft, BEAT, beast, blade, clip, FLIGHT, folded, gem, HIGH, hoop, laid, limbs, neckWay, rigOf, round, seat, SHOWS, slung, small, stood, stud, swims, tagged, tailAt, webbed, WINGED, wingless, WingPlan, wingBones, wings } from '../fabled';
import type { Flesh, TubeKey } from '../flesh';
import { curve, Kit, RingPoint, turned, v3 } from '../kit';
import { cells, edge, noise, RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, wave } from '../pose';
import { QuadJoints, shaped, Skel, V3, YZ } from '../skel';
import { AnimalClip, ChannelLook, ClipContext, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

const DEG = Math.PI / 180;
/** How far the mouth is open as it is modelled. */
const GAPE = 8;

// ---- its three builds -----------------------------------------------------------------------------------------------------------------------------
/** With four legs and wings: a deep chest, a neck in an S, a tail as long as all the rest. */
const WINGS4: QuadJoints = {
  body: [0.5, -0.02], loin: [0.5, -0.15], hips: [0.485, -0.27], chest: [0.505, 0.1],
  neck: [[0.55, 0.205], [0.62, 0.275], [0.7, 0.315], [0.78, 0.335], [0.855, 0.362], [0.915, 0.41]], head: [0.945, 0.475], jaw: [0.928, 0.492],
  tail: [[0.468, -0.365], [0.42, -0.465], [0.355, -0.57], [0.285, -0.68], [0.222, -0.795], [0.176, -0.915], [0.148, -1.035], [0.138, -1.155], [0.146, -1.275], [0.17, -1.385]],
  fore: { x: 0.112, foot: 0.128, blade: [0.555, 0.105], shoulder: [0.45, 0.175], elbow: [0.305, 0.105], wrist: [0.125, 0.15], ball: [0.035, 0.195] },
  hind: { x: 0.108, foot: 0.13, hip: [0.45, -0.275], knee: [0.29, -0.175], hock: [0.15, -0.325], ball: [0.035, -0.25] },
};
/** The long one of the east: a body like a snake's that rises in the middle, on short legs. */
const EASTERN: QuadJoints = {
  body: [0.5, 0], loin: [0.39, -0.36], hips: [0.37, -0.46], chest: [0.385, 0.36],
  neck: [[0.425, 0.455], [0.505, 0.525], [0.6, 0.555], [0.69, 0.575], [0.765, 0.62]], head: [0.812, 0.695], jaw: [0.794, 0.712],
  tail: [[0.385, -0.55], [0.43, -0.65], [0.492, -0.745], [0.552, -0.845], [0.592, -0.955], [0.602, -1.075], [0.582, -1.195], [0.553, -1.305], [0.545, -1.41], [0.565, -1.51]],
  fore: { x: 0.092, foot: 0.12, blade: [0.42, 0.34], shoulder: [0.335, 0.4], elbow: [0.222, 0.335], wrist: [0.104, 0.372], ball: [0.032, 0.42] },
  hind: { x: 0.09, foot: 0.12, hip: [0.33, -0.465], knee: [0.222, -0.385], hock: [0.118, -0.5], ball: [0.032, -0.435] },
};
/** On two legs and the wrists of its wings. */
const WYVERN: QuadJoints = { ...WINGS4,
  body: [0.485, -0.02], loin: [0.47, -0.15], hips: [0.455, -0.265], chest: [0.505, 0.1],
  hind: { x: 0.1, foot: 0.125, hip: [0.43, -0.24], knee: [0.29, -0.125], hock: [0.155, -0.27], ball: [0.035, -0.185] },
};
interface Station { p: V3; r: [number, number, number] }
/** All that the bones, the flesh and the paint want to know of its shape, from its sliders alone. */
interface Shape {
  J: QuadJoints;
  more: { front?: YZ[]; back?: YZ[]; noFore?: boolean };
  form: 'winged' | 'wyvern' | 'eastern';
  hs: number;
  /** The middle line from the skull to the end of the tail with how thick it is, [to the side, over it, under it]; where the neck ends in it, and where the tail begins. */
  line: Station[];
  neckTo: number;
  tailFrom: number;
  /** For the paint: how far along that line each piece begins, whether a neck's upper side is its front to `Flesh`, and how many scales there have been at every place. */
  at: { neck: number; trunk: number; tail: number };
  flip: boolean;
  long: number;
  count: Float64Array;
  /** The middle line in N equal steps: [y, z, and which way it goes there] each. */
  way: Float64Array;
  /** Half its thickness over the wings, and the ground its belly has. */
  g: number;
}
const formOf = (t: Traits): Shape['form'] => t.options.form as Shape['form'];
const headOf = (t: Traits): number => t.body.head * (1 + 0.16 * t.toon);
const SHAPES = new WeakMap<Traits, Shape>();
const N = 240;
function shapeOf(t: Traits): Shape {
  const had = SHAPES.get(t);
  if (had) return had;
  const b = t.body, form = formOf(t), base = form === 'eastern' ? EASTERN : form === 'wyvern' ? WYVERN : WINGS4, hs = headOf(t), g = b.girth, h0 = base.head;
  const J = shaped({ ...base, eye: [0.05, h0[0] + 0.048, h0[1] + 0.088], ear: [[0.056, h0[0] + 0.022, h0[1] - 0.004], [0.1, h0[0] + 0.03, h0[1] - 0.06]] }, { legs: b.legs, trunk: b.trunk, neck: b.neck, tail: b.tail, head: hs, wide: 0.45 + 0.55 * g });
  const more: Shape['more'] = { noFore: form === 'wyvern' };
  if (form === 'eastern') { const on = (a: YZ, c: YZ): YZ[] => [1 / 3, 2 / 3].map((f) => [lerp(a[0], c[0], f) + 0.034 * Math.sin(Math.PI * f), lerp(a[1], c[1], f)]); more.front = on(J.body, J.chest); more.back = on(J.body, J.loin); }
  // (a tail that would go into the ground lies along it)
  J.tail = J.tail.map(([y, z], i) => { const low = 0.028 + 0.03 * g * (1 - i / J.tail.length); return [y < low + 0.05 ? low + 0.05 * Math.exp((y - low) / 0.05 - 1) : y, z]; });
  const S: Station[] = [], put = ([y, z]: YZ, dy: number, r: [number, number, number], dz = 0): void => void S.push({ p: [0, y + dy, z + dz], r: r.map((v) => v * g) as V3 });
  const nk = [...J.neck].reverse(), n = nk.length, thin = lerp(1, hs, 0.6) / Math.sqrt(g), east = form === 'eastern', lean = b.waist;
  S.push({ p: [0, J.head[0] + 0.012 * hs, J.head[1] + 0.014 * hs], r: [0.044 * hs, 0.042 * hs, 0.044 * hs] });
  nk.forEach((q, i) => { const f = i / (n - 1), e = Math.pow(f, 1.9); put(q, -0.012 * f, east ? [lerp(0.054 * thin, 0.088, f), lerp(0.054 * thin, 0.088, f), lerp(0.056 * thin, 0.09, f)] : [lerp(0.045 * thin, 0.094, e), lerp(0.048 * thin, 0.096, e), lerp(0.052 * thin, 0.112, e)]); });
  const neckTo = S.length;
  if (east) {
    put(J.chest, -0.012, [0.099, 0.097, 0.1]);
    for (const q of [...more.front!].reverse()) put(q, 0, [0.101, 0.099, 0.099]);
    put(J.body, 0, [0.1, 0.098, 0.098]);
    for (const q of more.back!) put(q, 0, [0.098, 0.096, 0.095]);
    put(J.loin, -0.004, [0.095, 0.093, 0.092]);
    put(J.hips, -0.006, [0.093, 0.09, 0.088]);
  } else {
    put(J.chest, -0.048, [0.144, 0.114, 0.162], 0.02);
    put(J.body, -0.036, [0.138 * lean, 0.106, 0.147 * lean]);
    put(J.loin, -0.022, [0.116 * lean, 0.094, 0.114 * lean]);
    put(J.hips, -0.024, [0.107, 0.092, 0.098]);
  }
  const tailFrom = S.length, T = J.tail.length - 1;
  J.tail.forEach((q, i) => { const f = i / T, w = lerp(east ? 0.086 : 0.086, 0.0125, Math.pow(f, east ? 1.0 : 0.72)); put(q, 0, [w, w * 1.02, w * 0.98]); });
  // lengths, as Flesh measures its tubes
  const along = (from: number, to: number): number[] => { const c = curve(S.slice(from, to + 1).map((q) => v3(q.p))), keys = S.slice(from, to + 1).map((q) => v3(q.p)), len = [0]; for (let i = 1; i < keys.length; i++) len.push(len[i - 1] + keys[i].distanceTo(keys[i - 1])); const all = len[len.length - 1], out = [0]; for (let i = 1; i < keys.length; i++) { let l = 0, was = c(len[i - 1] / all); for (let k = 1; k <= 5; k++) { const p = c(lerp(len[i - 1], len[i], k / 5) / all); l += p.distanceTo(was); was = p; } out.push(out[i - 1] + l); } return out; };
  const nA = along(0, neckTo + 1), tA = along(neckTo - 1, tailFrom + 1), eA = along(tailFrom - 1, S.length - 1), trunk = nA[neckTo] - tA[1], tail = trunk + tA[tailFrom - neckTo + 1] - eA[1], long = tail + eA[eA.length - 1];
  const sOf = S.map((_, i) => (i <= neckTo ? nA[i] : i <= tailFrom ? trunk + tA[i - neckTo + 1] : tail + eA[i - tailFrom + 1])), wide = (s: number): number => { let i = 0; while (i < S.length - 2 && s > sOf[i + 1]) i++; const f = clamp((s - sOf[i]) / (sOf[i + 1] - sOf[i] || 1), 0, 1); return lerp(S[i].r[0] + S[i].r[1], S[i + 1].r[0] + S[i + 1].r[1], f) / 2; };
  const count = new Float64Array(N + 1);
  for (let i = 0; i < N; i++) count[i + 1] = count[i] + long / N / (0.27 * wide(((i + 0.5) * long) / N));
  // (`Flesh.tube` takes for "up" on a steep neck its front)
  let uy = 0, uz = 0;
  for (let i = 0; i <= neckTo; i++) { const a = S[i].p, c = S[i + 1].p, l = Math.hypot(c[1] - a[1], c[2] - a[2]); uy += (c[2] - a[2]) / l; uz -= (c[1] - a[1]) / l; }
  const turned = Math.abs(uy) > 0.7 * Math.abs(uz) ? uy < 0 : uz < 0, flip = !turned && uz > 0 && Math.abs(uy) <= 0.7 * Math.abs(uz);
  // (a smooth line and not the tubes' own: past a bend those give the same place to a whole wedge of the skin)
  const fine = curve(S.map((q) => v3(q.p))), way = new Float64Array((N + 1) * 4);
  for (let i = 0; i <= N; i++) { const p = fine(i / N), d = fine(Math.min(1, (i + 2) / N)).sub(fine(Math.max(0, (i - 2) / N))).normalize(); way.set([p.y, p.z, d.y, d.z], i * 4); }
  // (drawn out where it bends sharper than the body is thick)
  for (let pass = 0; pass < 3; pass++) { const was = way.slice(); for (let i = 1; i < N; i++) { const w = Math.min(i, N - i, Math.round((0.8 * wide((i * long) / N)) / (long / N))); for (let c = 0; c < 4; c++) { let a = 0; for (let j = -w; j <= w; j++) a += was[(i + j) * 4 + c]; way[i * 4 + c] = a / (2 * w + 1); } } }
  for (let i = 0; i <= N; i++) { const l = Math.hypot(way[i * 4 + 2], way[i * 4 + 3]) || 1; way[i * 4 + 2] /= l; way[i * 4 + 3] /= l; }
  const out: Shape = { J, more, form, hs, line: S, neckTo, tailFrom, at: { neck: 0, trunk, tail }, flip, long, count, way, g };
  SHAPES.set(t, out);
  return out;
}

/** The wings of each build. */
function wingPlan(t: Traits, S: Shape): WingPlan {
  const w = t.body.wings, g = S.g, [cy, cz] = S.J.chest, by = cy + 0.06 * g;
  const grow = (p: V3, from: V3): V3 => [from[0] + (p[0] - from[0]) * (0.6 + 0.4 * w), from[1] + (p[1] - from[1]) * w, from[2] + (p[2] - from[2]) * w];
  if (S.form === 'wyvern') {
    const sh: V3 = [0.1 * g, cy - 0.005, cz + 0.045], l = t.body.legs, el: V3 = [0.1 * g + 0.125, sh[1] - 0.075 * l, sh[2] - 0.175];
    return {
      shoulder: sh, elbow: el, wrist: [el[0] + 0.02, 0.03, el[2] + 0.235], open: [-12, 34, 34], walks: true, beat: { up: 48, down: 36, fold: 0.5 },
      rays: [
        { from: 2, rest: [-139, -122], open: [10, -8], len: [0.37 * w, 0.44 * w], x: [el[0] + 0.045, el[0] + 0.07, el[0] + 0.03] },
        { from: 2, rest: [-148, -131], open: [-17, -34], len: [0.37 * w, 0.42 * w], x: [el[0] + 0.035, el[0] + 0.055, el[0] + 0.02] },
        { from: 2, rest: [-156, -141], open: [-42, -57], len: [0.34 * w, 0.36 * w], x: [el[0] + 0.025, el[0] + 0.042, el[0] + 0.01] },
        { from: 2, rest: [-163, -151], open: [-66, -78], len: [0.31 * w, 0.29 * w], x: [el[0] + 0.02, el[0] + 0.03, el[0]] },
        { from: 1, rest: [-112], open: [-92], len: [0.29 * w], x: [el[0], el[0] - 0.03] },
      ],
    };
  }
  const sh: V3 = [0.07 * g, by, cz - 0.02], P = (p: V3) => grow(p, [0.07, 0.565, 0.08]).map((v, i) => v + sh[i] - [0.07, 0.565, 0.08][i]) as V3;
  const el = P([0.158, 0.63, -0.115]), wr = P([0.176, 0.765, 0.078]);
  const X = wr[0];
  return {
    shoulder: sh, elbow: el, wrist: wr, open: [-12, 38, 38],
    rays: [
      { from: 2, rest: [-47, -60], open: [9, -8], len: [0.35 * w, 0.43 * w], x: [X, X + 0.045, X + 0.03] },
      { from: 2, rest: [-55, -67], open: [-17, -33], len: [0.36 * w, 0.4 * w], x: [X, X + 0.034, X + 0.018] },
      { from: 2, rest: [-63, -73], open: [-43, -57], len: [0.32 * w, 0.34 * w], x: [X, X + 0.022, X + 0.006] },
      { from: 2, rest: [-71, -79], open: [-68, -80], len: [0.28 * w, 0.27 * w], x: [X, X + 0.01, X - 0.006] },
      { from: 1, rest: [-83], open: [-92], len: [0.3 * w], x: [el[0], el[0] - 0.01] },
    ],
  };
}

function skeleton(t: Traits): Skel {
  const S = shapeOf(t), s = beast(S.J, S.more), h = (y: number, z: number): V3 => [0, S.J.head[0] + y * S.hs, S.J.head[1] + z * S.hs];
  s.bone('Tongue', 'Jaw', h(-0.026, 0.08));
  // (the flame is kept small in its throat, and grown by the clips that breathe it)
  s.bone('Flame', 'Head', h(-0.012, 0.1)).bone('Flame2', 'Flame', h(-0.012, 0.112)).bone('Flame3', 'Flame2', h(-0.012, 0.124));
  if (S.form !== 'eastern') wingBones(s, wingPlan(t, S));
  else for (let i = 0; i < 3; i++) s.pair(`Whisker${i ? i + 1 : ''}`, i ? `Whisker${i > 1 ? i : ''}` : 'Head', [[0.03, 0.09, 0.135][i] * S.hs, S.J.head[0] + [0.004, 0.006, -0.05][i] * S.hs, S.J.head[1] + [0.21, 0.2, 0.13][i] * S.hs]);
  return s;
}

// ---- the flesh -------------------------------------------------------------------------------------------------------------------------------------
/** How the skull is made: broad, deep, long against the usual; the nose's bump, the brow's ridge, the hollows of a gaunt one. */
interface Skull { w: number; d: number; l: number; nose: number; brow: number; hollow: number; square: number; teeth: number }
const SKULLS: Record<string, Skull> = {
  wedge: { w: 1, d: 1, l: 1, nose: 1, brow: 1, hollow: 0, square: 2.5, teeth: 1 },
  narrow: { w: 0.82, d: 0.86, l: 1.1, nose: 0.85, brow: 0.85, hollow: 0.4, square: 2.2, teeth: 0.85 },
  blunt: { w: 1.45, d: 1.16, l: 0.78, nose: 0.75, brow: 0.8, hollow: 0, square: 2.9, teeth: 0.9 },
  long: { w: 1.02, d: 1.12, l: 1.05, nose: 1.75, brow: 1.25, hollow: 0.2, square: 2.6, teeth: 1 },
  gaunt: { w: 0.84, d: 0.88, l: 1.06, nose: 0.8, brow: 1.25, hollow: 1, square: 2.6, teeth: 1.15 },
  round: { w: 1.05, d: 1.02, l: 0.85, nose: 0.9, brow: 0.45, hollow: 0, square: 2.1, teeth: 0.5 },
};
const skullOf = (t: Traits): Skull => SKULLS[t.options.skull] ?? SKULLS.wedge;
/** How far ahead of the skull's joint the end of the nose is. */
const snout = (t: Traits): number => 0.1 + 0.14 * t.body.muzzle * skullOf(t).l;

function headFlesh(k: Kit, S: Shape): void {
  const f = k.flesh, t = k.traits, hs = S.hs, h = k.local('Head', hs), K = skullOf(t), L = snout(t), r = (...v: number[]): V3 => v.map((x) => x * hs) as V3, m = (a: number) => 0.1 + (a - 0.1) * ((L - 0.1) / 0.14);
  f.ball({ part: 'skull', bone: 'Head', at: h(0, 0.034, 0.045), r: r(0.062 * (0.7 + 0.3 * K.w), 0.05, 0.08), k: 0.025 * hs });
  f.tube({ part: 'muzzle', bones: ['Head'], k: 0.02 * hs, e: K.square, cap: 0.55, keys: [
    { p: h(0, 0.028, 0.06), r: r(0.056 * K.w, 0.036, 0.042 * K.d) },
    { p: h(0, 0.02, m(0.13)), r: r(0.043 * K.w * (1 - 0.1 * K.hollow), 0.031, 0.036 * K.d) },
    { p: h(0, 0.016, m(0.185)), r: r(0.0355 * K.w, 0.025, 0.031 * K.d) },
    { p: h(0, 0.015, L - 0.016), r: r(0.034 * K.w, 0.024, 0.029 * K.d) },
  ] });
  f.tube({ part: 'jaw', bones: ['Jaw'], k: 0.014 * hs, e: K.square, cap: 0.6, keys: [
    { p: h(0, -0.022, 0.024), r: r(0.052 * K.w, 0.024, 0.026) },
    { p: h(0, -0.034, 0.09), r: r(0.044 * K.w, 0.018, 0.02 * K.d) },
    { p: h(0, -0.036, m(0.17)), r: r(0.034 * K.w, 0.015, 0.017 * K.d) },
    { p: h(0, -0.034, L - 0.024), r: r(0.029 * K.w, 0.015, 0.018 * K.d) },
  ] });
  // a ridge down the middle of the nose, and the horn at its end
  f.tube({ part: 'muzzle', bones: ['Head'], k: 0.014 * hs, keys: [{ p: h(0, 0.074, 0.06), r: r(0.016, 0.012, 0.012) }, { p: h(0, 0.052, m(0.13)), r: r(0.0125, 0.01, 0.01) }, { p: h(0, 0.042, m(0.19)), r: r(0.012, 0.009, 0.009) }] });
  f.both(() => {
    // the brow overhangs the eye and runs back into the root of the horn
    f.tube({ part: 'brow', bones: ['Head'], k: 0.011 * hs, keys: [{ p: h(0.03 * K.w, 0.055, 0.14), r: 0.006 * hs * K.brow }, { p: h(0.048 * (0.5 + 0.5 * K.w), 0.071, 0.1), r: r(0.0145 * K.brow, 0.0095 * K.brow, 0.011) }, { p: h(0.056 * (0.5 + 0.5 * K.w), 0.078, 0.055), r: r(0.015 * K.brow, 0.0125 * K.brow, 0.014) }, { p: h(0.05, 0.072, 0.008), r: 0.02 * hs }] });
    f.ball({ part: 'cheek', bone: 'Head', at: h(0.05 * K.w, 0.002, 0.034), r: r(0.028, 0.034, 0.046), k: 0.022 * hs });
    f.ball({ part: 'cheek', bone: 'Jaw', at: h(0.043 * K.w, -0.024, 0.03), r: r(0.026, 0.026, 0.04), k: 0.018 * hs });
    // the nostril in its swelling, the lip over the fang
    f.ball({ part: 'nose', bone: 'Head', at: h(0.02 * K.w, 0.034 + 0.006 * K.nose, L - 0.026), r: r(0.0165 * K.nose, 0.0145 * K.nose, 0.024), k: 0.011 * hs, turn: [-14, 0, 0] });
    f.dig({ cut: 'nostril', at: h(0.028 * K.w + 0.004 * (K.nose - 1), 0.041 + 0.006 * K.nose, L - 0.012), r: r(0.0065, 0.006, 0.0105), turn: [-24, 28, 0], k: 0.004 * hs });
    f.ball({ part: 'muzzle', bone: 'Head', at: h(0.028 * K.w, -0.001, L - 0.036), r: r(0.012, 0.014, 0.018), k: 0.012 * hs });
    f.dig({ cut: 'socket', at: h(0.054 + 0.012 * (K.w - 1), 0.048, 0.092), r: 0.0155 * hs * k.b('eyes'), k: 0.008 * hs });
    f.crease([h(0.046 * K.w, 0.03, 0.12), h(0.04 * K.w, 0.018, m(0.155)), h(0.036 * K.w, 0.02, m(0.2))], 0.008 * hs, 0.004 * hs);
    f.crease([h(0.06 * K.w, 0.018, 0.09), h(0.072 * K.w, -0.002, 0.058), h(0.066 * K.w, -0.03, 0.03)], 0.009 * hs, 0.004 * hs);
    if (K.hollow) f.crease([h(0.05, 0.022, 0.115), h(0.05, 0.004, 0.09), h(0.056, 0.0, 0.066)], 0.017 * hs, 0.012 * hs * K.hollow);
    if (t.options.skull === 'blunt') for (const [x, y, z, q] of [[0.012, 0.062, 0.115, 1], [0.03, 0.054, 0.14, 0.8], [0.037, 0.03, 0.128, 0.7], [0.008, 0.054, 0.16, 0.75], [0.058, 0.0, 0.05, 0.9], [0.05, 0.022, 0.03, 1]]) f.ball({ part: 'wart', bone: 'Head', at: h(x * K.w, y, Math.min(z, L - 0.03)), r: 0.0085 * hs * q, k: 0.005 * hs });
  });
  f.mouth({ corner: h(0, -0.014, 0.052), tip: h(0, -0.0165, L + 0.02), open: GAPE, gap: 0.0045 * hs, sag: -0.0035 * hs, k: 0.004 });
  f.dig({ cut: 'mouth', at: h(0, -0.016, (0.05 + L - 0.02) / 2), r: r(0.03 * K.w, 0.0135, (L - 0.075) / 2), k: 0.004 });
}

/** A foot with claws: `n` thick toes ahead and one behind. */
function foot(f: Flesh, at: V3, bone: string, r: number, spread = 1): V3[] {
  const [x, y, z] = at, ends: V3[] = [];
  f.ball({ part: 'foot', bone, at: [x, y - 0.034 + 0.031 * r, z - 0.012 * r], r: [0.037 * r, 0.03 * r, 0.04 * r], k: 0.014 });
  for (const [deg, l, s] of [[-30, 0.052, 0.94], [0, 0.064, 1], [30, 0.054, 0.94]] as const) {
    const a = deg * spread * DEG, d: [number, number] = [Math.sin(a), Math.cos(a)], w = 0.0165 * r * s, floor = y - 0.034, p = (q: number, up: number): V3 => [x + (d[0] * q + 0.012 * Math.sign(deg)) * r, floor + up, z + d[1] * q * r];
    f.tube({ part: 'toe', bones: [bone], k: 0.008, keys: [{ p: p(0.004, w * 1.5), r: w }, { p: p(l * 0.55, w * 1.75), r: w * 1.02 }, { p: p(l, w * 0.98), r: w * 0.98 }] });
    ends.push(p(l + 0.013, w * 1.05));
  }
  f.tube({ part: 'toe', bones: [bone], k: 0.008, keys: [{ p: [x - 0.012 * r, y - 0.016, z - 0.03 * r], r: 0.013 * r }, { p: [x - 0.018 * r, y - 0.022, z - 0.062 * r], r: 0.012 * r }] });
  return ends;
}
const TOES = new WeakMap<Kit, { fore: V3[]; hind: V3[] }>();

function flesh(k: Kit): void {
  const S = shapeOf(k.traits), f = k.flesh, g = S.g, { neckTo, tailFrom, line } = S, tail = k.skel.roles.tail, neck = [...k.skel.roles.neck].reverse(), east = S.form === 'eastern', L = snout(k.traits), h = k.local('Head', S.hs);
  f.cell = 0.0125;
  const keys = (a: number, b: number, flip = false): TubeKey[] => line.slice(a, b + 1).map(({ p, r }) => ({ p, r: flip ? [r[0], r[2], r[1]] : r }));
  const { front, back } = k.skel.roles;
  f.tube({ part: 'trunk', bones: [neck[neck.length - 1], ...[...front].reverse(), 'Body', ...back, tail[0]], k: 0.008, keys: keys(neckTo - 1, tailFrom + 1) });
  f.tube({ part: 'neck', bones: ['Head', ...neck, 'Chest'], k: 0.008, keys: keys(0, neckTo + 1, S.flip) });
  f.limb('tail', 0.012, () => f.tube({ part: 'tail', bones: ['Loin', 'Hips', ...tail], k: 0.008, keys: keys(tailFrom - 1, line.length - 1) }));
  headFlesh(k, S);
  const toes = { fore: [] as V3[], hind: [] as V3[] }, c = 0.35 + 0.65 * g, ft = k.b('claws') * (0.6 + 0.4 * c);
  f.both(() => {
    // the breast in two halves, the muscle over the shoulder that the wings hang on
    if (!east) {
      const [cy, cz] = S.J.chest;
      f.ball({ part: 'trunk', at: [0.05 * g, cy - 0.085 * g, cz + 0.085], r: [0.066 * g, 0.082 * g, 0.075], k: 0.04 });
      f.ball({ part: 'trunk', at: [0.062 * g, cy + 0.03 * g, cz - 0.005], r: [0.055 * g, 0.055 * g, 0.095], k: 0.04 });
    }
    const [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j));
    if (k.skel.has('LeftForearm')) {
      const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), b = east ? 0.8 : 1;
      f.limb('fore', 0.04, () => {
        f.tube({ part: 'foreleg', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], side: [1, 0, 0], k: 0.018, keys: [
          { p: [sh[0] * 0.72, sh[1] + 0.075 * b, sh[2] - 0.055 * b], r: [0.044 * g * b, 0.07 * c * b] },
          { p: [sh[0], sh[1] + 0.005, sh[2] - 0.02], r: [0.052 * c * b, 0.066 * c * b] },
          { p: [(sh[0] + el[0]) / 2, lerp(sh[1], el[1], 0.55), lerp(sh[2], el[2], 0.55)], r: [0.045 * c * b, 0.056 * c * b] },
          { p: [el[0], el[1] - 0.006, el[2] + 0.008], r: [0.038 * c * b, 0.043 * c * b] },
          { p: [el[0], lerp(el[1], wr[1], 0.3), lerp(el[2], wr[2], 0.3) + 0.006], r: [0.039 * c * b, 0.043 * c * b] },
          { p: [wr[0], lerp(el[1], wr[1], 0.78), lerp(el[2], wr[2], 0.78)], r: [0.029 * c * b, 0.03 * c * b] },
          { p: [wr[0], wr[1], wr[2]], r: [0.029 * c * b, 0.029 * c * b] },
          { p: [ba[0], ba[1] + 0.022, ba[2] - 0.014], r: [0.03 * c * b, 0.026 * c * b] },
        ] });
        toes.fore = foot(f, ba, 'LeftPaw', ft * 0.96 * (east ? 0.86 : 1));
      });
      f.crease([[sh[0] + 0.02, sh[1] + 0.07, sh[2] - 0.095], [sh[0] + 0.045 * c, sh[1] + 0.0, sh[2] - 0.075], [el[0] + 0.03, el[1] + 0.05, el[2] - 0.045]], 0.013, 0.007 * clamp(1 - 9 * (g / Math.sqrt(k.b('trunk')) - 1.06), 0, 1));
      f.crease([[sh[0] + 0.01, sh[1] + 0.055, sh[2] + 0.055], [sh[0] + 0.045 * c, sh[1] - 0.03, sh[2] + 0.035], [el[0] + 0.036, el[1] + 0.035, el[2] + 0.03]], 0.012, 0.006);
    }
    f.limb('hind', 0.045, () => {
      const b = east ? 0.78 : 1;
      f.tube({ part: 'hindleg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.018, keys: [
        { p: [hp[0] * 0.72, hp[1] + 0.024 * b, hp[2] + 0.008], r: [0.06 * c * b, 0.09 * c * b] },
        { p: [hp[0] + 0.004, lerp(hp[1], kn[1], 0.45), lerp(hp[2], kn[2], 0.45) - 0.012], r: [0.057 * c * b, 0.079 * c * b] },
        { p: [kn[0] + 0.004, kn[1], kn[2] - 0.018], r: [0.045 * c * b, 0.053 * c * b] },
        { p: [ho[0], lerp(kn[1], ho[1], 0.42), lerp(kn[2], ho[2], 0.42)], r: [0.036 * c * b, 0.044 * c * b] },
        { p: [ho[0], ho[1] + 0.012, ho[2] + 0.006], r: [0.026 * c * b, 0.03 * c * b] },
        { p: [bt[0], lerp(ho[1], bt[1], 0.55), lerp(ho[2], bt[2], 0.55)], r: [0.027 * c * b, 0.025 * c * b] },
        { p: [bt[0], bt[1] + 0.02, bt[2] - 0.012], r: [0.031 * c * b, 0.027 * c * b] },
      ] });
      toes.hind = foot(f, bt, 'LeftToe', ft * (east ? 0.86 : 1));
    });
    // (on a short fat one this line lies on the belly and would be a slit in it)
    const lean = clamp(1 - 9 * (g / Math.sqrt(k.b('trunk')) - 1.06), 0, 1);
    f.crease([[hp[0] + 0.01, hp[1] + 0.05, hp[2] + 0.088], [hp[0] + 0.04 * c, hp[1] - 0.045, hp[2] + 0.095], [kn[0] + 0.034 * c, kn[1] + 0.03, kn[2] + 0.022]], 0.013, 0.007 * lean);
    f.crease([[hp[0] + 0.05 * c, hp[1] - 0.03, hp[2] - 0.06], [kn[0] + 0.05 * c, kn[1] + 0.05, kn[2] - 0.075], [kn[0] + 0.036 * c, kn[1] - 0.03, kn[2] - 0.075]], 0.012, 0.005);
    // the arm of the wing, as far as its wrist
    if (k.skel.has('LeftWingArm')) {
      const [a, e, w] = ['WingArm', 'WingFore', 'WingHand'].map((j) => k.j('Left' + j)), walks = S.form === 'wyvern', q = Math.sqrt(k.b('wings')) * (walks ? 1.35 : 1), mix = (p: V3, o: V3, v: number): V3 => [lerp(p[0], o[0], v), lerp(p[1], o[1], v), lerp(p[2], o[2], v)];
      f.limb('wing', 0.035, () => {
        f.tube({ part: 'wing', bones: ['Chest', ...(walks ? ['LeftWingRoot'] : []), 'LeftWingArm', 'LeftWingFore', 'LeftWingHand'], side: [1, 0, 0], k: 0.014, keys: [
          { p: [a[0] * 0.62, a[1] - 0.02, a[2] + 0.035], r: 0.042 * q },
          { p: a, r: 0.039 * q },
          { p: mix(a, e, 0.5), r: [0.031 * q, 0.036 * q] },
          { p: e, r: 0.0255 * q },
          { p: mix(e, w, 0.3), r: [0.026 * q, 0.029 * q] },
          { p: mix(e, w, 0.75), r: 0.02 * q },
          { p: walks ? [w[0], w[1] + 0.012, w[2]] : w, r: walks ? 0.027 * q : 0.0205 * q },
        ] });
        if (walks) f.ball({ part: 'foot', bone: 'LeftWingHand', at: [w[0], 0.026, w[2] + 0.012], r: [0.036, 0.026, 0.044], k: 0.016 });
      });
    }
  });
  // plates across the breast and the throat stand out in steps; ribs on a gaunt one
  if (!east) for (let i = 0; i < 9; i++) { const z = lerp(S.J.chest[1] + 0.13, S.J.loin[1] + 0.02, i / 8), p = f.hit([0, S.J.body[0] - 0.05, z], [0, -1, 0], 0.5, true); if (p) f.crease([[-0.075 * g, p.y + 0.028 * g, z], [0, p.y, z - 0.006], [0.075 * g, p.y + 0.028 * g, z]], 0.0085, 0.0045); }
  if (k.b('waist') < 0.85) f.both(() => { for (let i = 0; i < 5; i++) { const z = lerp(S.J.chest[1] - 0.03, S.J.loin[1] + 0.045, i / 4), y = S.J.body[0]; f.crease([[0.09 * g, y + 0.02, z], [0.12 * g, y - 0.05 * g, z - 0.018], [0.075 * g, y - 0.13 * g, z + 0.004]], 0.0105, 0.0075); } });
  TOES.set(k, toes);
  f.finer('y', -0.01, 0.055, 1.45);
  f.finer('y', h(0, -0.06, 0)[1], h(0, 0.1, 0)[1], 1.75);
  f.finer('z', h(0, 0, 0.0)[2], h(0, 0, L + 0.015)[2], 1.75);
}


// ---- the skin --------------------------------------------------------------------------------------------------------------------------------------
/** Scales laid like tiles, their free ends to the tail: at `u` rows along and `v` columns down from the ridge, how far it is to the edge of the scale one is on (in rows), a number of its own, and the angle its middle is at. */
const TILES = 11, _tile = { d: 0, id: 0, ang: 0, row: 0 };
function tile(u: number, down: number): typeof _tile {
  const v = (down / 180) * TILES, i = Math.floor(u);
  for (let r = i - 1; r <= i; r++) {
    const w = v + (r & 1 ? 0.5 : 0), j = Math.floor(w), x = (w - j - 0.5) * 2, d = 1 + 0.66 * (1 - Math.pow(Math.abs(x), 2.4)) - (u - r);
    if (d > 0) { _tile.d = d; _tile.id = hash(r * 7.31 + j * 3.17 + 0.5); _tile.ang = ((j + 0.5 - (r & 1 ? 0.5 : 0)) / TILES) * 180; _tile.row = r; break; }
  }
  return _tile;
}
/** Where a place of the skin is by the middle line of the whole animal: how far along it (in steps of N), and how far down from the ridge, degrees. */
const _mid = { i: 0, down: 0 };
function middle(S: Shape, p: Spot): typeof _mid {
  const W = S.way, step = S.long / N;
  let f = clamp(((S.at[p.part as 'trunk'] + p.along) / S.long) * N, 0, N), h = 0;
  for (let k = 0; k < 5; k++) {
    const i = Math.min(N - 1, Math.floor(f)), t = f - i, o = i * 4, dy = lerp(W[o + 2], W[o + 6], t), dz = lerp(W[o + 3], W[o + 7], t), y = p.y - lerp(W[o], W[o + 4], t), z = p.z - lerp(W[o + 1], W[o + 5], t);
    h = -y * dz + z * dy;
    f = clamp(f + (0.9 * (y * dy + z * dz)) / step, 0, N);
  }
  _mid.i = f;
  _mid.down = 90 - (Math.atan2(h, Math.abs(p.x)) * 180) / Math.PI;
  return _mid;
}
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const S = shapeOf(t), hs = S.hs, line = c.line, b = barb(p);
  if (b) {
    if (b.kind === 'vein') { p.set(c.web).mix(c.line, 0.42); return; }
    if (b.kind === 'finger') { p.set(c.back).mix(c.coat, 0.45).tone(0.92 + 0.16 * noise(p.x, p.y, p.z, 0.03, 4)); return; }
    if (b.kind === 'frill') { p.set(c.frill).mix(c.line, 0.45 * edge(b.v, 0.86, 0.1)).mix(c.coat, 0.6 * (1 - smoothstep(0.05, 0.4, b.v))).mix(c.line, 0.5 * (1 - edge(Math.abs(b.u), 0.12, 0.1)) * (b.v < 0.95 ? 1 : 0)); return; }
    // the skin of the wing: dark at the arm and along the fingers, a lighter heart to every panel, a dark hem
    const inner = b.kind === 'webIn', m = 1 - Math.abs(b.u), cl = noise(p.x * 0.3, p.y, p.z, 0.055, 7);
    p.set(c.web).tone(inner ? 1.06 : 1);
    p.mix(c.belly, (inner ? 0.24 : 0.15) * edge(m * (0.35 + 0.65 * b.v), 0.34 + 0.2 * cl, 0.14));
    p.mix(c.back, 0.55 * (1 - smoothstep(0.08, 0.36, b.v)) + 0.3 * (1 - edge(m, 0.16, 0.2)));
    if (t.pattern === 'eyed' && !inner) { const r = Math.hypot((b.v - 0.6) * 2.6, b.u * 0.9); p.mix(c.mark, 1 - edge(r, 0.52, 0.05)).mix(c.line, (1 - edge(r, 0.34, 0.05))).mix(c.belly, 1 - edge(r, 0.16, 0.05)); }
    if (t.pattern === 'banded' && !inner) p.mix(c.mark, 0.5 * edge(Math.sin(b.v * 15 + 1.5 * cl), 0.45, 0.2));
    p.mix(c.line, 0.4 * edge(b.v, 0.9, 0.12));
    return;
  }
  if (p.on === 'mane' || p.on === 'mane2') { p.set(c.crest).tone(p.on === 'mane2' ? 0.8 : 1); return; }
  if (p.on === 'ear' || p.on === 'earIn') { p.set(p.on === 'ear' ? c.coat : c.mark); return; }
  if (p.cut === 'mouth') { p.set(c.mouth); return; }
  if (p.cut) { p.set(c.line).tone(0.7); return; }
  if (p.on === 'lid') { p.set(c.coat).mix(c.back, 0.5); return; }
  const part = p.part, main = part === 'trunk' || part === 'neck' || part === 'tail', side = Math.abs(p.x);
  if (main) {
    const { i: f, down } = middle(S, p), i = Math.min(N - 1, Math.floor(f)), q = lerp(S.count[i], S.count[i + 1], f - i), s = (f / N) * S.long, end = part === 'tail' ? smoothstep(0.55, 0.85, p.s) : 0, low = 134 + 60 * end;
    // plates across the throat, the breast and the belly, each over the next
    const pl = q / 2.1 + 0.12 * (1 - Math.cos(((180 - down) / 46) * 1.5)), pf = pl - Math.floor(pl), rim = low + 5 * Math.sin(pf * Math.PI), dq = 2.1 / (S.count[i + 1] - S.count[i]) * (S.long / N);
    if (down > rim) {
      p.set(c.belly).tone(0.95 + 0.1 * hash(Math.floor(pl) * 3.3)).tone(lerp(0.86, 1.05, smoothstep(0, 0.5, pf)));
      p.mix(line, 0.85 * edge(pf, 1 - 0.0062 / dq, 0.004 / dq)).mix(line, 0.8 * (1 - edge(down - rim, 4, 4)));
      return;
    }
    const e = tile(q, down), ang = e.ang + (e.id - 0.5) * 16, dark = ang < 46;
    scaleColour(p, c, t, ang, q, e.id, s);
    p.tone(0.92 + 0.15 * e.id);
    // a light along the ridge of each scale, a shade where the one before it lies on it, the pen round its end
    p.tone(1 + 0.09 * (1 - smoothstep(0.1, 0.5, Math.abs(e.d - 0.42)))).tone(1 - 0.13 * edge(e.d, 1.0, 0.4));
    p.mix(line, (dark ? 0.85 : 0.72) * (1 - edge(e.d, 0.13, 0.09)));
    return;
  }
  const H = S.J.head, hy = (p.y - H[0]) / hs, hz = (p.z - H[1]) / hs, onHead = part === 'skull' || part === 'muzzle' || part === 'jaw' || part === 'cheek' || part === 'brow' || part === 'nose' || part === 'wart';
  if (onHead) {
    const L = snout(t), jaw = part === 'jaw' || (part === 'cheek' && hy < -0.02), top = smoothstep(0.02, 0.055, hy);
    // the plates along both lips, one to a tooth
    const lip = Math.abs(hy + 0.0145) < 0.0155 && hz > 0.06, under = jaw && p.ny < -0.35;
    p.set(c.coat).mix(c.back, 0.75 * edge(top + 0.25 * noise(p.x, p.y, p.z, 0.02, 2), 0.72, 0.15));
    if (part === 'brow') p.set(c.back);
    if (t.pattern === 'masked') p.mix(c.mark, edge(hz + 0.02 * noise(p.x, p.y, p.z, 0.03, 5), 0.05, 0.02) * edge(hy, 0.0, 0.02));
    if (under) { p.set(c.belly); const v = p.z / (0.02 * hs), f = v - Math.floor(v); p.mix(line, 0.6 * (1 - edge(f, 0.14, 0.1))); return; }
    if (lip && side > 0.012 * hs) {
      const v = hz / (L * 0.098), f = v - Math.floor(v);
      p.set(c.coat).mix(c.belly, 0.45).tone(0.95 + 0.1 * hash(Math.floor(v) + (jaw ? 9 : 0)));
      p.mix(line, 0.7 * (1 - edge(Math.min(f, 1 - f), 0.07, 0.06))).mix(line, 0.65 * edge(Math.abs(hy + 0.0145), 0.0135, 0.002));
      return;
    }
    const k = cells(p.x, p.y, p.z, 0.0185 * hs, 5, 0.62);
    p.tone(0.92 + 0.16 * k.id).mix(line, 0.62 * (1 - edge(k.d2 - k.d, 0.1, 0.07)));
    // round the eye and the nostril
    p.mix(line, 0.7 * (1 - smoothstep(0.0195, 0.027, Math.hypot(side / hs - 0.056 - 0.012 * (skullOf(t).w - 1), hy - 0.048, hz - 0.092))));
    return;
  }
  // the limbs: broad plates down their front, pebbles behind, darker to the outside and above
  const toe = part === 'toe' || part === 'foot', out = p.nx * Math.sign(p.x || 1), high = smoothstep(0.16, 0.34, p.y);
  p.set(c.coat).mix(c.back, 0.6 * edge(out * 0.6 + p.ny * 0.5 + 0.5 * noise(p.x, p.y, p.z, 0.04, 3), 0.86, 0.1) * high);
  if (part !== 'wing') p.mix(c.belly, 0.4 * edge(-out + 0.4 * noise(p.x, p.y, p.z, 0.05, 6), 0.72, 0.15) * high);
  if (t.pattern === 'banded' && !toe) p.mix(c.mark, 0.8 * edge(Math.sin(p.along * 62 + 2 * noise(p.x, p.y, p.z, 0.05, 8)), 0.25, 0.2) * edge(out, 0.0, 0.3));
  const front = toe ? p.ny > 0.25 : p.nz > 0.52 && p.s > 0.42;
  if (front) { const g = toe ? 0.0165 : 0.024, v = p.along / g, f = v - Math.floor(v); p.mix(c.belly, toe ? 0.1 : 0.22).tone(lerp(0.9, 1.05, f)).mix(line, 0.75 * edge(f, 0.84, 0.1)); return; }
  const z = part === 'wing' ? 0.021 : lerp(0.031, 0.018, smoothstep(0.3, 0.75, p.s)), k = cells(p.x, p.y, p.z, z, 9, 0.62);
  p.tone(0.91 + 0.17 * k.id).mix(line, 0.62 * (1 - edge(k.d2 - k.d, 0.1, 0.08)));
}
/** What colour one scale of the body is, by where its middle is: how far down from the ridge, how many scales from the head, and its own number. */
function scaleColour(p: Spot, c: Record<string, RGB>, t: Traits, ang: number, q: number, id: number, s: number): void {
  const pat = t.pattern, dn = clamp(ang / 136, 0, 1);
  p.set(c.coat);
  if (ang < 46) p.set(c.back);
  else if (ang < 60) p.mix(c.back, 0.45);
  else if (ang > 118) p.mix(c.belly, 0.34);
  if (pat === 'banded') { const w = Math.sin((q / 9) * TAU + 0.5 * Math.sin(ang / 21)); if (w > lerp(0.05, 1.15, dn)) p.set(c.mark).tone(0.97); }
  else if (pat === 'dappled') { if (id > 0.8 && ang > 26 && ang < 122) p.set(c.mark); }
  else if (pat === 'blotched') { const n = noise(q * 0.021, ang * 0.0021, 3, 0.105, t.seed); if (n > 0.56) p.mix(c.mark, 0.92); }
  else if (pat === 'flamed') { const w = Math.abs(((q / 5.2) % 1) * 2 - 1); if (dn > 0.46 + 0.5 * w * w + 0.06 * (id - 0.5)) p.set(c.mark); }
  else if (pat === 'eyed') { const a = ((q / 7) % 1) - 0.5, r = Math.hypot(a * 2.6, (ang - 78) / 34); if (r < 0.62) p.set(r < 0.3 ? c.line : c.mark); }
  void s;
}

// ---- horns, crests, frills, teeth, fire ---------------------------------------------------------------------------------------------------------------
const V = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
function horns(k: Kit, S: Shape): void {
  const kind = k.opt('horns'), l = k.b('horns');
  if (kind === 'none' || l < 0.05) return;
  const h = k.local('Head', S.hs), skin = k.on('Head'), hs = S.hs, w = Math.pow(l, 0.35) * hs, W = skullOf(k.traits).w, root = (s: number, x: number, y: number, z: number) => v3(h(s * x * (0.6 + 0.4 * W), y, z));
  const grow = (a: Vector3, pts: [number, number, number][], s: number, r: number, o: { rings?: number; deep?: number; tip?: number } = {}) => k.spike('horn', [a, ...pts.map(([x, y, z]) => a.clone().add(V(x * s, y, z).multiplyScalar(l * hs)))], r * w, skin, { rings: 10, deep: 0.1, cols: k.n(9), ...o });
  k.sides((s) => {
    const a = root(s, 0.044, 0.074, 0.008);
    if (kind === 'swept') { grow(a, [[0.014, 0.034, -0.062], [0.024, 0.05, -0.14], [0.012, 0.09, -0.215]], s, 0.0215, { rings: 12 }); grow(root(s, 0.056, 0.03, -0.004), [[0.026, 0.004, -0.05], [0.04, 0.02, -0.1]], s, 0.0125, { rings: 5 }); }
    else if (kind === 'long') { grow(a, [[0.024, 0.05, -0.085], [0.05, 0.075, -0.2], [0.046, 0.14, -0.33]], s, 0.021, { rings: 13 }); grow(root(s, 0.034, 0.08, 0.05), [[0.006, 0.03, -0.02], [0.012, 0.06, -0.055]], s, 0.0115, { rings: 4 }); }
    else if (kind === 'curled') grow(a, Array.from({ length: 9 }, (_, i): [number, number, number] => { const q = (i + 1) / 9, g = (0.62 - q * 1.62) * Math.PI, r = lerp(0.068, 0.034, q); return [0.018 + 0.062 * q, r * Math.sin(g) + 0.002 - 0.068 * Math.sin(0.62 * Math.PI) * 0.35, -0.052 + r * Math.cos(g) + 0.02]; }), s, 0.026, { rings: 12, tip: 0.16 });
    else if (kind === 'stub') grow(a, [[0.004, 0.022, -0.012], [0.008, 0.042, -0.03]], s, 0.0165, { rings: 3, tip: 0.35 });
    else if (kind === 'crown') for (const [x, y, z, d, r] of [[0.03, 0.082, 0.02, [0.02, 0.1, -0.11], 0.015], [0.05, 0.07, -0.002, [0.05, 0.08, -0.14], 0.016], [0.058, 0.045, -0.012, [0.075, 0.03, -0.11], 0.013], [0.056, 0.016, -0.01, [0.07, -0.01, -0.075], 0.0105]] as const) grow(root(s, x, y, z), [[d[0] * 0.5, d[1] * 0.42, d[2] * 0.55], [d[0], d[1], d[2]]], s, r, { rings: 0 });
    else if (kind === 'antlers') {
      const beam = [[0.012, 0.045, -0.035], [0.03, 0.075, -0.1], [0.05, 0.135, -0.16], [0.045, 0.2, -0.185]] as [number, number, number][];
      grow(a, beam, s, 0.0165, { rings: 0, tip: 0.2 });
      const c = curve([a, ...beam.map(([x, y, z]) => a.clone().add(V(x * s, y, z).multiplyScalar(l * hs)))]);
      for (const [f, d, r] of [[0.2, [0.012, 0.055, 0.035], 0.0095], [0.5, [0.028, 0.03, -0.085], 0.01], [0.74, [0.0, 0.07, 0.03], 0.0085]] as const) grow(c(f), [[d[0] * 0.5, d[1] * 0.4, d[2] * 0.6], [d[0], d[1], d[2]]], s, r, { rings: 0, tip: 0.2 });
    }
  });
  // the horn on its nose
  const nose = k.b('horns') * (kind === 'swept' ? 0.8 : kind === 'long' ? 1.1 : kind === 'crown' ? 0.6 : 0), L = snout(k.traits);
  if (nose > 0) { const p = v3(h(0, 0.046, L - 0.045)); k.spike('horn', [p, p.clone().add(V(0, 0.022, 0.002).multiplyScalar(nose * hs)), p.clone().add(V(0, 0.042, -0.012).multiplyScalar(nose * hs))], 0.0095 * hs, skin, { steps: 5, cols: 7 }); }
}
/** The ridge of the whole animal by how far along its middle line: 0 the skull, 1 the end of the tail. */
interface Ridge { at(f: number): { p: Vector3; up: Vector3; d: Vector3 }; f: number[] }
function ridge(k: Kit, S: Shape): Ridge {
  const P = S.line.map((q) => v3(q.p)), c = curve(P), len = [0];
  for (let i = 1; i < P.length; i++) len.push(len[i - 1] + P[i].distanceTo(P[i - 1]));
  return { f: len.map((l) => l / len[len.length - 1]), at: (f) => { const p = c(f), d = c(Math.min(1, f + 0.012)).sub(c(Math.max(0, f - 0.012))).normalize(), up = V(0, -d.z, d.y), hit = k.flesh.hit(p, up, 0.4); return { p: hit ?? p, up, d }; } };
}
function crest(k: Kit, S: Shape): void {
  const kind = k.opt('crest'), l = k.b('crest');
  if (kind === 'none' || l < 0.05) return;
  const R = ridge(k, S), n0 = lerp(R.f[1], R.f[2], 0.6), seat = lerp(R.f[S.neckTo], R.f[S.neckTo + 1], 0.1) - 0.02, back = lerp(R.f[S.neckTo], R.f[S.neckTo + 1], 1) + 0.03, tail = R.f[S.tailFrom], end = kind === 'mane' ? 0.97 : 0.9, m = l * (0.6 + 0.4 * S.g) * (S.form === 'eastern' ? 0.8 : 1);
  // (a gap before the wings, where a rider sits)
  const high = (f: number): number => (f < seat ? 0.45 + 0.55 * Math.sin(Math.PI * Math.pow((f - n0) / (seat - n0), 0.8)) - 0.35 * smoothstep(seat - 0.05, seat, f) : f < back ? 0 : f < tail ? lerp(0.35, 0.95, smoothstep(back, lerp(back, tail, 0.6), f)) : lerp(0.95, 0.16, Math.pow((f - tail) / (end - tail), 0.8)));
  const each = (gap: number, draw: (f: number, h: number, i: number) => void): void => { let f = n0, i = 0; while (f < end) { const h = high(f); if (h > 0) draw(f, h, i++); f += (gap * (0.55 + 0.45 * Math.max(0.3, h))) / S.long * Math.max(0.8, Math.sqrt(m)); } };
  if (kind === 'plates') each(0.062, (f, h, i) => { const { p, up, d } = R.at(f), H = 0.083 * h * m * (i % 2 ? 0.86 : 1); blade(k.sink('crest'), p.clone().addScaledVector(up, -0.012), up.clone().multiplyScalar(H + 0.012).addScaledVector(d, H * 0.55), d, { wide: 0.036 * Math.sqrt(h * m), thick: 0.0062 * Math.sqrt(m), n: 6, shape: (t) => [Math.pow(1 - t, 0.75), (1 - t) * (0.85 + 0.5 * t)], skin: k.skinAt(p) }); });
  else if (kind === 'leaves') each(0.05, (f, h, i) => { const { p, up, d } = R.at(f), H = 0.115 * h * m, a = [0, 0.5, -0.5][i % 3]; blade(k.sink('crest'), p.clone().addScaledVector(up, -0.01), up.clone().multiplyScalar(H * 0.75).addScaledVector(d, H * 0.7).add(V(a * H, 0, 0)), d.clone().add(V(a * 0.8, 0, 0)), { wide: 0.026 * Math.sqrt(h * m), thick: 0.0035, n: 11, shape: (t) => Math.pow(Math.sin(Math.PI * Math.pow(clamp(t * 0.98 + 0.02, 0, 1), 0.62)), 0.75) * (1 - 0.24 * (((t * 5.2) % 1))), bend: d.clone().multiplyScalar(H * 0.25), skin: k.skinAt(p) }); });
  else if (kind === 'spikes') each(0.056, (f, h, i) => { const { p, up, d } = R.at(f), H = 0.078 * h * m * (i % 2 ? 0.7 : 1.05); k.spike('crest', [p.clone().addScaledVector(up, -0.012), p.clone().addScaledVector(up, H * 0.5).addScaledVector(d, H * 0.22), p.clone().addScaledVector(up, H * 0.92).addScaledVector(d, H * 0.8)], 0.0135 * Math.sqrt(h * m), k.skinAt(p), { steps: 5, cols: 7 }); });
  else if (kind === 'ice') each(0.05, (f, h, i) => { const { p, up, d } = R.at(f), H = 0.115 * h * m * (0.55 + 0.6 * hash(i * 3.7)), a = (hash(i * 5.3) - 0.5) * 0.7; blade(k.sink('crest'), p.clone().addScaledVector(up, -0.014), up.clone().multiplyScalar(H).addScaledVector(d, H * (0.25 + 0.4 * hash(i * 2.1))).add(V(a * H, 0, 0)), d, { wide: 0.0165 * Math.sqrt(m), thick: 0.0125 * Math.sqrt(m), n: 5, shape: (t) => (t < 0.62 ? lerp(0.8, 1, t / 0.62) : (1 - t) / 0.38 + 0.02), skin: k.skinAt(p) }); });
  else if (kind === 'sail') {
    // a fin on spines, one piece from the skull to the shoulders and another from the wings down the tail
    for (const [a, b, n] of [[n0, seat, 9], [back, 0.86, 20]] as const) {
      const at = Array.from({ length: n + 1 }, (_, i) => { const f = lerp(a, b, i / n), q = R.at(f), H = 0.095 * m * Math.max(0.12, high(f)) * (i === 0 || i === n ? 0.35 : 1); return { ...q, tip: q.p.clone().addScaledVector(q.up, H).addScaledVector(q.d, H * 0.5), skin: k.skinAt(q.p) }; });
      for (const g of [1, -1]) {
        const sub = 4, cols = n * sub + 1, rows = 5, P3 = new Float32Array(rows * cols * 3), H3 = new Float32Array(P3.length), from = k.sink('coat').count, uv: [number, number][] = [];
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = Math.min(n - 1, Math.floor(c / sub)), t = c / sub - i, A = at[i], B = at[i + 1], v = (r / (rows - 1)) * (1 - 0.24 * Math.sin(Math.PI * t)), lo = A.p.clone().lerp(B.p, t).addScaledVector(A.up, -0.008), hi = A.tip.clone().lerp(B.tip, t), q = lo.lerp(hi, v).add(V(g * 0.0018, 0, 0)), m3 = (r * cols + c) * 3; P3.set([q.x, q.y, q.z], m3); H3.set([g, 0, 0], m3); uv.push([v, t === 0 ? 0 : Math.min(t, 1 - t) * 2]); }
        addGrid(k.sink('coat'), rows, cols, P3, (_r, c) => { const i = Math.min(n - 1, Math.floor(c / sub)), t = c / sub - i; return at[i].skin.map((w, j) => lerp(w, at[i + 1].skin[j], t)) as Skin; }, { hint: H3 });
        tagged(k, 'frill', from, (j) => [0, uv[j % uv.length][0], uv[j % uv.length][1]]);
      }
      at.forEach((q) => k.spike('crest', [q.p.clone().addScaledVector(q.up, -0.01), q.p.clone().lerp(q.tip, 0.55), q.tip.clone().addScaledVector(q.tip.clone().sub(q.p).normalize(), 0.012 * m)], 0.0052 * Math.sqrt(m), q.skin, { steps: 5, cols: 6 }));
    }
  } else if (kind === 'mane') each(0.021, (f, h, i) => { const { p, up, d } = R.at(f), H = Math.max(0.5, h) * m, wild = f < seat ? 1 : 0.6; for (const a of f < seat ? [0, 0.9, -0.9, 0.45, -0.45] : [0, 0.7, -0.7]) k.lock(p.clone().add(V(a * 0.024, -0.004 - 0.012 * a * a, 0)), up.clone().multiplyScalar(0.7 - 0.25 * Math.abs(a)).addScaledVector(d, 0.75).add(V(a * 0.62 * wild, 0, 0)), { len: 0.135 * H * (0.8 + 0.45 * hash(i * 3.1 + a)), wide: 0.021 * Math.sqrt(H), thick: 0.45, droop: 0.15, curl: 0.4 * (hash(i * 7.7 + a) - 0.5), points: 6, on: (i + (a > 0 ? 1 : 0)) % 3 ? 'mane' : 'mane2', flat: V(1, 0, 0) }); });
}
function frill(k: Kit, S: Shape): void {
  const kind = k.opt('frill'), hs = S.hs, h = k.local('Head', hs), W = 0.6 + 0.4 * skullOf(k.traits).w, big = lerp(0.8, 1.15, clamp(k.b('crest') / 1.6, 0, 1));
  if (kind === 'ears') { k.ear({ line: [h(0.05 * W, 0.034, 0.002), h(0.084 * W, 0.048, -0.03), h(0.118 * W, 0.048, -0.078)], face: [0.55, 0.1, 0.85], wide: 0.024 * hs, cup: 0.65 }); return; }
  k.sides((s, side) => {
    const skin = k.on(side + 'Ear'), P = (x: number, y: number, z: number) => v3(h(x * W * s, y, z));
    if (kind === 'spikes') for (const [y, z, a, l, r] of [[0.03, -0.012, 26, 0.07, 0.0105], [0.004, -0.008, 2, 0.078, 0.0115], [-0.02, 0.004, -24, 0.062, 0.0105], [-0.036, 0.022, -52, 0.042, 0.008]] as const) { const p = P(0.052, y, z), d = V(0.55 * s, Math.sin((a * Math.PI) / 180), -0.8).normalize().multiplyScalar(l * hs * big); k.spike('horn', [p, p.clone().addScaledVector(d, 0.55), p.clone().add(d).add(V(0, 0.01 * hs, 0))], r * hs, k.on('Head'), { steps: 5, cols: 7 }); }
    else if (kind === 'fins' || kind === 'leaves') {
      const rays = kind === 'fins' ? [[74, 0.1], [40, 0.128], [6, 0.128], [-28, 0.108], [-58, 0.075]] : [[66, 0.1], [36, 0.135], [6, 0.14], [-24, 0.12], [-54, 0.085]], root = (i: number) => P(0.05, lerp(0.034, -0.026, i / 4), lerp(-0.012, 0.016, Math.abs(i / 4 - 0.35))), dir = ([a, l]: number[]) => V(0.6 * s, 0.9 * Math.sin((a * Math.PI) / 180), -0.78 * Math.cos((a * Math.PI) / 180) - 0.12).normalize().multiplyScalar(l * hs * big);
      if (kind === 'leaves') rays.forEach((r, i) => { const d = dir(r); blade(k.sink('crest'), root(i), d, V(0, 1, 0.2), { wide: 0.027 * hs * big, thick: 0.0035 * hs, n: 11, shape: (t) => Math.pow(Math.sin(Math.PI * Math.pow(clamp(t * 0.98 + 0.02, 0, 1), 0.62)), 0.75) * (1 - 0.24 * ((t * 5.2) % 1)), bend: V(0.012 * s, 0.01, -0.012), skin }); });
      else {
        const ends = rays.map((r, i) => root(i).add(dir(r))), sub = 5, cols = 4 * sub + 1, rows = 6;
        for (const g of [1, -1]) {
          const P3 = new Float32Array(rows * cols * 3), H3 = new Float32Array(P3.length), from = k.sink('coat').count, uv: [number, number][] = [];
          for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = Math.min(3, Math.floor(c / sub)), t = c / sub - i, v = (r / (rows - 1)) * (1 - 0.2 * Math.sin(Math.PI * t)), q = root(i).lerp(root(i + 1), t).lerp(ends[i].clone().lerp(ends[i + 1], t), v).add(V(g * s * 0.0014, 0, g * 0.0014)), m = (r * cols + c) * 3; P3.set([q.x, q.y, q.z], m); H3.set([g * s, 0, g * 0.8], m); uv.push([v, t === 0 ? 0 : Math.min(t, 1 - t) * 2]); }
          addGrid(k.sink('coat'), rows, cols, P3, () => skin, { hint: H3 });
          tagged(k, 'frill', from, (j) => [0, uv[j % uv.length][0], uv[j % uv.length][1]]);
        }
        ends.forEach((e, i) => k.spike('horn', [root(i), root(i).lerp(e, 0.6), e.clone().add(e.clone().sub(root(i)).multiplyScalar(0.09))], 0.0056 * hs, skin, { steps: 5, cols: 6 }));
      }
    }
  });
}
function tailEnd(k: Kit, S: Shape): void {
  const kind = k.opt('tailEnd'), T = S.J.tail, a = v3([0, ...T[T.length - 1]] as V3), d = a.clone().sub(v3([0, ...T[T.length - 2]] as V3)).normalize(), skin = k.on(`Tail${T.length - 1}`), X = V(1, 0, 0), up = V(0, -d.z, d.y), m = Math.sqrt(S.g) * (0.75 + 0.25 * k.b('crest'));
  if (kind === 'spade') blade(k.sink('crest'), a.clone().addScaledVector(d, -0.03), d.clone().multiplyScalar(0.185 * m), X, { wide: 0.058 * m, thick: 0.0125 * m, n: 11, shape: (t) => (t < 0.24 ? lerp(0.22, 0.26, t / 0.24) : t < 0.36 ? lerp(0.26, 1, (t - 0.24) / 0.12) : Math.pow((1 - t) / 0.64, 0.8)), skin });
  else if (kind === 'leaf') { blade(k.sink('crest'), a.clone().addScaledVector(d, -0.03), d.clone().multiplyScalar(0.24 * m), X, { wide: 0.06 * m, thick: 0.006 * m, n: 15, shape: (t) => Math.pow(Math.sin(Math.PI * Math.pow(clamp(t * 0.97 + 0.03, 0, 1), 0.62)), 0.8) * (1 - 0.2 * ((t * 6.2) % 1)), bend: up.clone().multiplyScalar(0.03), skin }); }
  else if (kind === 'spikes') for (const [b, w, l, r] of [[0.05, 1, 0.115, 0.0125], [0.05, -1, 0.115, 0.0125], [0.0, 0.8, 0.1, 0.0115], [0.0, -0.8, 0.1, 0.0115], [-0.02, 0, 0.09, 0.0125]] as const) { const p = a.clone().addScaledVector(d, -b), q = X.clone().multiplyScalar(w).addScaledVector(up, 0.35).addScaledVector(d, 0.85 - 0.35 * Math.abs(w)).normalize(); k.spike('horn', [p, p.clone().addScaledVector(q, l * 0.55 * m), p.clone().addScaledVector(q, l * m).addScaledVector(d, 0.018 * m)], r * m, k.skinAt(p), { steps: 5, cols: 7 }); }
  else if (kind === 'ice') for (let i = 0; i < 8; i++) { const w = (i / 8) * TAU, p = a.clone().addScaledVector(d, -0.03 + 0.012 * (i % 3)), q = d.clone().multiplyScalar(0.8).addScaledVector(X, 0.62 * Math.cos(w)).addScaledVector(up, 0.62 * Math.sin(w)).normalize(); blade(k.sink('crest'), p, q.multiplyScalar((0.09 + 0.06 * hash(i * 3.3)) * m), X, { wide: 0.0135 * m, thick: 0.011 * m, n: 5, shape: (t) => (t < 0.62 ? 0.95 : (1 - t) / 0.38 + 0.02), skin }); }
  else if (kind === 'tuft') for (let i = 0; i < 11; i++) { const w = i * 2.4, q = d.clone().addScaledVector(X, 0.42 * Math.cos(w)).addScaledVector(up, 0.42 * Math.sin(w) + 0.1), p = a.clone().addScaledVector(d, -0.075 + 0.085 * (i / 11)); k.lock(p, q, { len: (0.15 + 0.07 * hash(i)) * m, wide: 0.03 * m, thick: 0.5, droop: -0.1, curl: 0.4 * (hash(i * 3) - 0.5), points: 6, on: i % 2 ? 'mane' : 'mane2' }); }
  else if (kind === 'fin') blade(k.sink('crest'), a.clone().addScaledVector(d, -0.1), d.clone().multiplyScalar(0.24 * m), up, { wide: 0.055 * m, thick: 0.005 * m, n: 11, shape: (t) => Math.pow(Math.sin(Math.PI * Math.pow(clamp(t * 0.96 + 0.04, 0, 1), 0.8)), 0.7) * (1 - 0.14 * ((t * 5) % 1)), skin });
}
function mouthful(k: Kit, S: Shape): void {
  const hs = S.hs, h = k.local('Head', hs), K = skullOf(k.traits), L = snout(k.traits), m = (a: number) => 0.1 + (a - 0.1) * ((L - 0.1) / 0.14), blunt = k.opt('skull') === 'blunt', small = K.teeth;
  const up = (z: number) => -0.0125 + (z - 0.052) * 0.05, low = (z: number) => -0.0205 - (z - 0.052) * 0.085;
  k.teeth([h(0.0335 * K.w, up(m(0.17)), m(0.17)), h(0.038 * K.w, up(m(0.13)), m(0.13)), h(0.044 * K.w, up(0.08), 0.08)], 6, (f) => (0.0155 - 0.007 * f) * hs * small, [0.08, -1, 0.05], 'Head');
  k.teeth([h(0.0275 * K.w, low(L - 0.04), L - 0.04), h(0.031 * K.w, low(m(0.17)), m(0.17)), h(0.038 * K.w, low(m(0.12)), m(0.12))], 6, (f) => (0.0125 - 0.004 * f) * hs * small, [0.04, 1, 0], 'Jaw');
  k.teeth([h(0.026 * K.w, up(L) - 0.001, L - 0.013), h(0.0, up(L) - 0.001, L - 0.005)], 3, 0.0105 * hs * Math.min(1, small), [0, -1, 0.1], 'Head');
  if (small > 0.6) k.sides((s) => {
    const fang = (x: number, y: number, z: number, l: number, dir: number, bone: string) => { const p = v3(h(x * s, y, z)); k.spike('tooth', [p, p.clone().add(V(0.004 * s, dir * l * 0.55, 0.003).multiplyScalar(hs)), p.clone().add(V(0.003 * s, dir * l, -0.003).multiplyScalar(hs))], 0.0062 * hs * (blunt && dir > 0 ? 1.35 : 1), k.on(bone), { steps: 4, cols: 6 }); };
    fang(0.0315 * K.w, up(L - 0.02) + 0.004, L - 0.024, 0.029 * small, -1, 'Head');
    fang(0.0335 * K.w, low(L - 0.055) + 0.001, L - 0.055, blunt ? 0.046 : 0.026 * small, 1, 'Jaw');
  });
  // a forked tongue
  const T = k.on('Tongue'), a = [h(0, -0.026, 0.052), h(0, -0.0215, 0.09), h(0, -0.024, m(0.15)), h(0, -0.028, L - 0.055)].map(v3);
  sweep(k.sink('tongue'), Array.from({ length: 9 }, (_, i) => curve(a)(i / 8)), (f) => [lerp(0.0165, 0.0095, f) * hs * K.w, 0.0042 * hs], T, { cols: 8, caps: true, up: V(1, 0, 0) });
  k.sides((s) => k.spike('tongue', [v3(h(0.004 * s, -0.028, L - 0.058)), v3(h(0.008 * s, -0.0285, L - 0.04)), v3(h(0.0125 * s, -0.026, L - 0.024))], 0.0045 * hs, T, { steps: 4, cols: 6 }));
}
/** How many times bigger the breath is than the spark it is modelled as, at the back of the throat. */
const BLAZE = 22;
function breath(k: Kit, S: Shape): void {
  const h = k.local('Head', S.hs);
  k.anchor('fire', { bone: 'Head', at: h(0, -0.014, snout(k.traits) + 0.01), up: [0, 1, 0], ahead: [0, 0, 1], r: 0.03 * S.hs });
  if (k.opt('breath') === 'none') return;
  const o = v3(k.j('Flame')), u = S.hs / BLAZE, skin = k.chain(['Flame', 'Flame2', 'Flame3']), at = (r: number, a: number, z: number) => o.clone().add(V(r * Math.cos(a), r * Math.sin(a), z).multiplyScalar(u)), frost = k.opt('breath') === 'frost', gas = k.opt('breath') === 'gas';
  // a jet from the throat, a body round it that begins in teeth, and tongues that leave that: each shows where the next one ends
  const body = (ch: string, z0: number, z1: number, r: (f: number) => number, jag: number, n = 12) => {
    const c = 15, P = new Float32Array((n + 1) * c * 3), H = new Float32Array(P.length);
    for (let i = 0; i <= n; i++) for (let j = 0; j < c; j++) { const f = i / n, a = (j / c) * TAU, z = lerp(z0 + jag * (0.5 + 0.5 * Math.cos(a * 5)), z1 * (0.86 + 0.14 * Math.cos(a * 3 + 1)), f), q = at(r(f) * (1 + 0.1 * f * Math.cos(a * 5 + f * 5)), a, z), m = (i * c + j) * 3; P.set([q.x, q.y, q.z], m); H.set([Math.cos(a), Math.sin(a), 0], m); }
    addGrid(k.sink(ch), n + 1, c, P, (i, j) => skin(V(P[(i * c + j) * 3], P[(i * c + j) * 3 + 1], P[(i * c + j) * 3 + 2])), { closed: true, hint: H });
  };
  body('fireCore', 0, 0.6, (f) => 0.011 + 0.05 * Math.pow(f, 1.1) * (f > 0.9 ? 0.3 : 1), 0);
  body('fireMid', 0.12, 0.98, (f) => 0.014 + 0.105 * Math.pow(f, 0.85) * Math.sqrt(Math.max(0, 1 - Math.pow(f, 4))), 0.16);
  for (const [z, n, r, l, w] of frost ? [[0.2, 6, 0.04, 0.3, 0.024], [0.42, 8, 0.08, 0.34, 0.032], [0.66, 7, 0.09, 0.42, 0.034]] : [[0.24, 4, 0.03, 0.36, 0.036], [0.42, 6, 0.062, 0.44, 0.05], [0.64, 6, 0.085, 0.5, 0.055]]) for (let j = 0; j < n; j++) {
    const a = ((j + 0.5 * (z > 0.4 && z < 0.6 ? 1 : 0)) / n) * TAU + z * 3, d = V(Math.cos(a), Math.sin(a), 0), t = V(-Math.sin(a), Math.cos(a), 0), L = l * (0.7 + 0.55 * hash(j * 3.3 + z * 17)), p = at(r * 0.85, a, z), turn = hash(j * 5.1 + z * 7) > 0.5 ? 1 : -1;
    // (a flame leaves the rest in an S, its end thrown outward)
    blade(k.sink('fire'), p, V(d.x * 0.2, d.y * 0.2 + (gas ? 0.1 : 0.05), 1).multiplyScalar(L * u), t, { wide: w * u, thick: 0.02 * u, n: 9, shape: frost ? (f) => (f < 0.5 ? 0.9 : (1 - f) * 1.8) : (f) => Math.pow(Math.sin(Math.PI * Math.pow(clamp(f * 0.96 + 0.04, 0, 1), 0.55)), 0.9), sway: frost ? undefined : (f) => 0.045 * u * turn * Math.sin(f * 5.2) * f, bend: d.clone().multiplyScalar(0.05 * u), skin });
  }
}
function parts(k: Kit): void {
  const S = shapeOf(k.traits), hs = S.hs, h = k.local('Head', hs), K = skullOf(k.traits), t = TOES.get(k)!, big = k.b('claws');
  k.eye({ at: h(0.05, 0.048, 0.088), r: 0.0168 * hs * k.b('eyes'), dir: k.opt('pupil') === 'round' ? [0.74, 0.12, 0.7] : [0.85, 0.12, 0.55], shape: k.opt('pupil') === 'round' ? 'round' : 'slit', iris: 0.95, pupil: k.opt('pupil') === 'round' ? 0.62 : 0.55, lid: k.opt('pupil') === 'round' ? 8 : 24, slant: k.opt('pupil') === 'round' ? 0 : -9, rim: 0.3 });
  {
    // where a rider sits: before the wings, where the crest leaves room
    const [cy, cz] = S.J.chest, [ny, nz] = S.J.neck[0], ax = V(0, ny - cy, nz - cz).normalize(), at = V(0, lerp(cy, ny, 0.42), lerp(cz, nz, 0.42)), up = V(0, ax.z, -ax.y), top = k.flesh.hit(at, up, 0.5) ?? at, side = k.flesh.hit(at, [1, 0, 0], 0.5, true) ?? at;
    k.anchor('seat', { bone: 'Chest', at: top, up, ahead: ax, r: side.x });
  }
  mouthful(k, S);
  horns(k, S);
  crest(k, S);
  frill(k, S);
  tailEnd(k, S);
  breath(k, S);
  if (t.fore.length) k.claws('Paw', t.fore, 0.034 * big, 0.0112 * big, { drop: 0.5 });
  if (S.form === 'wyvern') { const w = k.j('LeftWingHand'); k.claws('WingHand', [-0.02, 0.002, 0.024].map((x): V3 => [w[0] + x, 0.022, w[2] + 0.05 - Math.abs(x) * 0.4]), 0.036 * big, 0.0115 * big, { drop: 0.4 }); }
  k.claws('Toe', t.hind, 0.034 * big, 0.0112 * big, { drop: 0.5 });
  if (S.form !== 'eastern') {
    const [cy, cz] = S.J.chest, z1 = S.J.loin[1] - 0.03, torn = k.opt('membrane') === 'torn' ? 0.75 : 0;
    webbed(k, { flank: [[0.12 * S.g, cy + 0.03, cz - 0.1], [0.12 * S.g, cy + 0.01, lerp(cz, z1, 0.6)], [0.1 * S.g, cy, z1]], bone: [0.0125, 0.0045], thumb: 1, nails: 0.8 * big, torn, seed: k.traits.seed, scallop: 0.17, sag: 0.018 });
  } else {
    // whiskers, a beard, flames of hair at the elbows
    k.sides((s, side) => {
      const w = [k.j(side + 'Whisker'), k.j(side + 'Whisker2'), k.j(side + 'Whisker3')].map(v3), end = w[2].clone().add(V(0.045 * s, 0.02, -0.1).multiplyScalar(hs)), c = curve([v3(h(0.026 * s, 0.004, snout(k.traits) - 0.03)), w[1], w[2], end]);
      sweep(k.sink('whisker'), Array.from({ length: 17 }, (_, i) => c(i / 16)), (f) => lerp(0.0062, 0.0014, f) * hs, k.chain([side + 'Whisker', side + 'Whisker2', side + 'Whisker3']), { cols: 6, caps: true });
      for (let i = 0; i < 9; i++) { const a = i / 8, p = v3(h(lerp(0.05, 0.056, a) * K.w * s, lerp(-0.04, 0.05, a), lerp(0.03, -0.012, a) - 0.012 * (i % 2))); k.lock(p, V(0.55 * s, lerp(-0.6, 0.5, a), -0.75), { len: (0.115 + 0.04 * hash(i)) * hs * k.b('crest'), wide: 0.029 * hs, thick: 0.4, droop: 0.1, curl: 0.4 * (hash(i * 3.3) - 0.5), points: 6, on: i % 2 ? 'mane' : 'mane2' }); }
      for (const [b, n] of [['Forearm', 2], ['Foot', 2]] as const) { const q = v3(k.j(side + b)); for (let i = 0; i < n; i++) k.lock(q.clone().add(V(0.01 * s, 0.01 - 0.024 * i, -0.02)), V(0.3 * s, 0.25 - 0.3 * i, -1), { len: 0.095 - 0.02 * i, wide: 0.026, thick: 0.5, droop: 0.1, points: 5, on: i % 2 ? 'mane2' : 'mane' }); }
    });
    for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, z = lerp(0.09, snout(k.traits) - 0.035, Math.floor(i / 2) / 3), p = v3(h(0.011 * s, -0.046, z)); k.lock(p, V(0.14 * s, -0.75, -0.65), { len: (0.085 + 0.03 * hash(i)) * hs, wide: 0.0155 * hs, thick: 0.5, droop: -0.15, points: 5, on: i % 3 ? 'mane' : 'mane2' }); }
  }
}

// ---- what it does ----------------------------------------------------------------------------------------------------------------------------------------
/** The breath, `k` of its full size: it leaps out of the throat, flickers and swells. */
function blaze(p: APose, k: number, t: number): void {
  if (k < 0.02) return;
  const s = BLAZE * k, f = wave(t * 7.3), g = wave(t * 5.1 + 0.3);
  p.scales.set('Flame', [s * (0.94 + 0.07 * f), s * (0.94 + 0.07 * f), s * (0.97 + 0.05 * g)]);
  p.scales.set('Flame2', [1 + 0.1 * g, 1 + 0.1 * g, 1 + 0.05 * f]);
  p.scales.set('Flame3', [1 - 0.13 * f, 1 - 0.13 * f, 1 + 0.14 * g]);
  p.turn('Flame', 6 + 1.5 * f, 2 * g).turn('Flame2', 3 * g, 5 * wave(t * 4.1)).turn('Flame3', 5 * f - 3, 7 * wave(t * 4.1 - 0.2));
  p.turn('Tongue', 14);
}
const CLIPS: Record<string, AnimalClip | null> = {
  ...HUNTING, ...WINGED, ...FLIGHT, ...SHOWS, ...fights(['Bite', 'Lunge', 'Leap', 'Spit']),
  Call: clip('Roar', 'voice', 4, false, (p, t, _u, a) => {
    carried(p, a);
    // a breath in with the neck drawn back, then the whole length of it thrown out and shaken; a grunt after
    const inn = hold(t, 0, 0.65, 0.8, 1.1), out = hold(t, 0.85, 1.12, 2.5, 3.1), g = hold(t, 3.05, 3.2, 3.25, 3.5), w = hold(t, 0.6, 1.2, 2.5, 3.5), k = hold(t, 0, 0.55, 3.1, 3.95), n = small(a);
    stood(p, w);
    p.z += -0.07 * inn + 0.08 * out;
    p.y -= 0.07 * inn + 0.03 * out;
    p.up += -2 * inn + 4 * out;
    p.spine({ arch: 9 * inn - 9 * out });
    p.shift('FL', { ahead: 0.1 * out, out: 0.05 * w }).shift('FR', { ahead: -0.04 * out, out: 0.05 * w });
    neckWay(p, k, lerp(62, 34, out), lerp(48, 24 + 14 * n, out), { left: 16 * out * wave((t - 0.85) * 0.42), look: -14 * inn + 14 * out + 1.4 * out * wave(t * 11), turn: 5 * out * wave((t - 0.8) * 0.42), bow: 12 * inn });
    p.jaw(8 * inn + 44 * out + 22 * g + 2 * out * wave(t * 13));
    p.turn('Tongue', -12 * out);
    wings(p, { spread: 0.92 * w, raise: 112 * w + 5 * out * wave(t * 1.6), bend: 12 * w, pitch: -10 * w, fold: 0.1 * w });
    p.tail({ up: 10 * out, curl: 20 * out, wave: 7 * w, at: t * 0.7, turns: 0.6 });
    p.ears({ back: 26 * out - 8 * inn });
    p.blink(0.55 * out);
  }, { marks: { roar: 1.05 } }),
  Attack: clip('Strike', 'fight', 1.15, false, (p, t, _u, a) => {
    carried(p, a);
    // the neck drawn back into its S, and let go like a whip
    const w = hold(t, 0, 0.36, 0.42, 0.58), s = hold(t, 0.42, 0.55, 0.64, 1.1), k = hold(t, 0, 0.3, 0.75, 1.15), n = small(a);
    p.z += -0.1 * w + 0.2 * s;
    p.y -= 0.08 * w + 0.05 * s;
    p.up += 3 * w - 4 * s;
    p.spine({ arch: 9 * w - 6 * s });
    neckWay(p, k, lerp(88, 26 + 12 * n, s), lerp(58, 2 + 10 * n, s), { look: lerp(-22, 4, s), bow: 16 * w, tilt: 12 * s });
    p.jaw(40 * hold(t, 0.34, 0.5, 0.56, 0.61) + 7 * hold(t, 0.6, 0.66, 0.85, 1.05));
    p.leg('FL', { ahead: 0.26 * s, up: 0.13 * hold(t, 0.42, 0.5, 0.5, 0.58), flex: 26 * hold(t, 0.42, 0.5, 0.5, 0.58) });
    p.leg('H', { tip: 18 * s });
    if (!rigOf(p.skel)?.plan.walks) wings(p, { spread: 0.3 * w + 0.16 * s, raise: 34 * w + 46 * s, sweep: -10 * s, fold: 0.4 });
    p.tail({ up: 8 * s, curl: 14 * w });
    p.ears({ back: 34 * Math.max(w, s) });
  }, { marks: { bite: 0.58 } }),
  BreatheFire: clip('Breathe fire', 'fight', 3.9, false, (p, t, _u, a) => {
    carried(p, a);
    // it swells, holds it, and lays it down from one side to the other; a cough of sparks at the end
    const inn = hold(t, 0, 0.8, 1.0, 1.22), out = hold(t, 1.02, 1.24, 2.7, 3.05), k = hold(t, 0, 0.6, 3.05, 3.85), side = keys(t, [[1.2, 24], [1.5, 22], [2.55, -24], [2.8, -20]]), n = small(a), cough = hold(t, 3.12, 3.2, 3.22, 3.36);
    p.z += -0.12 * inn + 0.07 * out;
    p.y -= 0.06 * inn + 0.06 * out;
    p.up += 6 * inn - 1 * out;
    p.spine({ arch: 10 * inn - 8 * out, left: side * 0.2 * k });
    p.breathe(0.25, 7 * inn);
    p.shift('F', { out: 0.07 * k, ahead: 0.05 * out });
    neckWay(p, k, lerp(86, 40, out), lerp(66, 14 + 16 * n, out), { left: side * out, look: lerp(-18, -5 + 6 * n, out) + 1.2 * out * wave(t * 9), turn: side * 0.4 * out, bow: 14 * inn });
    p.jaw(10 * inn * hold(t, 0, 0.2, 0.5, 0.8) + 44 * out + 24 * cough + 1.6 * out * wave(t * 11));
    blaze(p, hold(t, 1.14, 1.34, 2.72, 2.98) + 0.2 * cough, t);
    if (!rigOf(p.skel)?.plan.walks) wings(p, { spread: 0.5 * out + 0.2 * inn, raise: 62 * out + 26 * inn + 3 * out * wave(t * 5), fold: 0.3, sweep: -8 * out, bend: 6 * out });
    p.tail({ up: 6 * out, curl: 16 * k, wave: 5, at: t * 0.6 });
    p.ears({ back: -10 * inn + 30 * out });
    p.blink(0.5 * out + hold(t, 0.7, 0.8, 0.95, 1.05));
  }, { marks: { fire: 1.2, out: 2.85 } }),
  HoverAndBreathe: clip('Breathe fire in the air', 'air', BEAT * 5, true, (p, t, u, a) => {
    const v = (u * 5) % 1;
    FLIGHT.Hover.fn(p, t, v, a);
    const out = hold(u, 0.24, 0.32, 0.74, 0.82), inn = hold(u, 0.06, 0.18, 0.24, 0.3), side = 26 * Math.sin(TAU * (u - 0.3) * 1.1) * out;
    p.up += 5 * inn - 6 * out;
    p.neck({ up: 9 * inn - 15 * out, left: side }).head({ up: 8 * inn - 6 * out, left: side * 0.4 });
    p.jaw(6 * inn + 44 * out);
    blaze(p, hold(u, 0.26, 0.33, 0.74, 0.8), t);
    p.ears({ back: 22 * out });
  }, { marks: { fire: BEAT * 1.4, out: BEAT * 3.9 } }),
  TailLash: clip('Lash with the tail', 'fight', 1.7, false, (p, t, _u, a) => {
    carried(p, a);
    // drawn round to one side, then the hips throw it across; the head looks where it goes
    const w = hold(t, 0, 0.45, 0.52, 0.8), s = keys(t, [[0.5, 0], [0.84, 1.06], [1.0, 1], [1.62, 0]]), k = hold(t, 0, 0.35, 1.2, 1.7), turn = -14 * w + 22 * s;
    p.y -= 0.1 * k;
    p.left += turn;
    p.roll += 6 * s - 4 * w;
    p.spine({ left: -12 * w + 20 * s });
    p.hips(0, 12 * w - 24 * s);
    p.shift('H', { out: 0.07 * k });
    const over = keys(t, [[0.1, 0], [0.5, 62], [0.86, 70], [1.1, 60], [1.7, 0]]);
    neckWay(p, k, 56, 30, { left: over * 0.8, turn: over * 0.4, look: -6 });
    p.tail({ sweep: 105 * w - 150 * s, up: 4 * k, curl: 14 * k, wave: 12 * k, at: t * 1.4, turns: 0.7 });
    if (!rigOf(p.skel)?.plan.walks) wings(p, { spread: 0.18 * k, raise: 24 * k, fold: 0.5 });
    p.jaw(16 * hold(t, 0.6, 0.8, 1, 1.4));
    p.ears({ back: 26 * k });
  }, { marks: { hit: 0.84 } }),
  GuardHoard: clip('Lie on its hoard', 'rest', 8, true, (p, t, u, a) => {
    carried(p, a);
    // rolled round what is its own, chin on it, one eye open; something moves, and the head is up
    const up = hold(t, 3.1, 3.5, 5.6, 6.7), l = up * keys(t, [[3.4, 0], [3.9, 34], [4.5, 30], [5.1, -26], [5.8, 0]]), n = small(a);
    lie(p, 1);
    folded(p);
    p.spine({ left: 24 });
    p.shift('F', { ahead: -0.1 });
    p.shift('FR', { ahead: 0.14 * hold(t, 6.2, 6.6, 6.9, 7.6) });
    neckWay(p, 1, lerp(-12, 48, up), lerp(-20 + 8 * n, 26, up), { left: lerp(n ? 78 : 118, 46, up) + l, look: lerp(-4, -10, up), turn: 14 + l * 0.3, tilt: -8 * (1 - up), bow: 14 * (1 - up) });
    p.tail({ sweep: 160, up: -4, wave: 6 * hold(t, 5.4, 6, 6.8, 7.6), at: t * 0.8 });
    wings(p, { spread: 0.14 + 0.1 * up, raise: 14 + 12 * up + 2.4 * wave(u * 2), fold: 0.6 }, 'L');
    p.breathe(u * 2, 1.6);
    p.blink(Math.max(0.55 * (1 - up), blinks(t, 2.2, 4.8, 7.2)));
    p.look(10 * up + l * 0.3);
    p.ears({ back: 8 - 22 * up });
    p.jaw(7 * hold(t, 3.8, 4.1, 5, 5.4));
  }),
};
/** What the long one does: it has no wings to show, and a body to show instead. */
const LONG: Record<string, AnimalClip | null> = {
  SpreadWings: null, Rear: null,
  Jump: clip('Leap', 'move', 1.3, false, (p, t, _u, a) => {
    carried(p, a);
    const c = hold(t, 0, 0.26, 0.3, 0.4), k = hold(t, 0.39, 0.47, 0.95, 1.03), x = clamp((t - 0.41) / 0.58, 0, 1), h = hold(t, 1, 1.1, 1.14, 1.3);
    aloft(p, k, { high: 0, up: 9 * Math.cos(Math.PI * x) });
    p.y += -0.22 * c + 3.4 * x * (1 - x) - 0.12 * h;
    p.spine({ arch: 12 * c - 8 * k + 9 * h });
    swims(p, x * 0.9, 13 * k * k, 0);
    p.ears({ back: 24 * k });
  }, { marks: { leave: 0.42, land: 1 } }),
  Stretch: clip('Stretch', 'feel', 3.2, false, (p, t, _u, a) => {
    carried(p, a);
    // the back let down, then a wave of it that runs out into the tail
    const f = hold(t, 0.1, 0.8, 1.3, 1.9), g = hold(t, 1.2, 1.7, 2.3, 3);
    p.up -= 4 * f;
    p.y -= 0.16 * f;
    p.shift('F', { ahead: 0.12 * f });
    p.spine({ arch: -20 * f + 16 * g });
    neckWay(p, Math.max(f, g), 30, 34, { look: 8 * f });
    p.tail({ up: 16 * f, dip: 7 * g, at: t * 0.8, turns: 0.9 });
    p.jaw(18 * hold(t, 0.6, 0.9, 1.3, 1.7));
    p.blink(hold(t, 0.5, 0.9, 1.3, 1.7));
    p.ears({ back: 14 * f });
  }),
  CoilUp: clip('Coil itself up', 'tricks', 6, true, (p, _t, u, a) => {
    carried(p, a);
    lie(p, 1);
    folded(p);
    p.sink -= 0.035;
    p.spine({ left: 118 + 4 * wave(u) });
    p.tail({ sweep: 150, wave: 5, at: u });
    neckWay(p, 1, 78 + 2 * wave(u), 26 + 3 * wave(u + 0.2), { left: 46 + 10 * wave(u), look: -8, turn: 14 * wave(u + 0.1) });
    p.breathe(u * 2, 1.4);
    p.ears({ back: 6 * wave(u * 2) });
    p.blink(blinks(u * 6, 1.4, 4.1));
  }),
  Dance: clip('Dance in the air', 'air', 4.8, true, (p, _t, u, a) => {
    carried(p, a);
    // a figure of eight, the head always ahead of the rest
    aloft(p, 1, { up: 12 * wave(u * 2), bank: 26 * wave(u), swing: 10 * wave(u * 2), hang: 0.4, high: HIGH + 0.35 });
    p.left += 32 * wave(u);
    p.x += 0.5 * wave(u + 0.25);
    p.y += 0.24 * wave(u * 2 + 0.1);
    swims(p, u * 2, 14, 16);
    p.jaw(8 + 8 * wave(u * 2));
    p.ears({ back: 12 });
  }),
};
// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------------
const GOLD: ChannelLook = { kind: 'metal', color: '#e0ac3a' }, STEEL: ChannelLook = { kind: 'metal', color: '#b9c0c6' }, HIDE: ChannelLook = { kind: 'leather', color: '#6d3f22' }, BOTH = ['dragon', 'griffin'];
const head = (k: Kit) => { const S = shapeOf(k.traits); return { S, hs: S.hs, h: k.local('Head', S.hs), H: k.on('Head'), K: skullOf(k.traits), L: snout(k.traits) }; };
/** A direction `a` degrees round from the top, in the plane across `ax`. */
const spoke = (ax: Vector3, up: Vector3, a: number): Vector3 => { const x = new Vector3().crossVectors(up, ax).normalize(); return up.clone().multiplyScalar(Math.cos(a * DEG)).addScaledVector(x, Math.sin(a * DEG)); };
/** The way a strap goes that lies before the shoulders and not over them. */
const before = (ax: Vector3): Vector3 => ax.clone().add(V(0, 0.55, 0)).normalize();
const mixed = (a: Skin, b: Skin, t: number): Skin => a.map((w, i) => lerp(w, b[i], t)) as Skin;
/** Rays down on the skull from inside it: `side` degrees from straight up, at `z` along it. */
const crown = (k: Kit) => { const { h } = head(k); return (z: number, side: number): [Vector3, Vector3] => [v3(h(0, 0.028, z)), V(Math.sin(side * DEG), Math.cos(side * DEG), 0)]; };
const lathed = (k: Kit, ch: string, prof: [number, number][], m: Matrix4, skin: Skin, cols = 18) => lathe(k.sink(ch), prof, m, skin, { cols: k.n(cols) });

const GEAR: WearDef[] = [
  {
    id: 'dragon-saddle', label: 'Flying saddle', slot: 'back', for: BOTH, about: 'A high-backed saddle on a quilted pad before the wings, with a grip, two girths and stirrups.',
    channels: { leather: HIDE, seat: { kind: 'leather', color: '#8a4b2a' }, pad: { kind: 'cloth', color: '#2f4d6b' }, hem: { kind: 'cloth', color: '#d9b25a' }, metal: STEEL },
    build(k) {
      const { c, ax, up, r, top } = seat(k), W = r / 0.115, at = (u: number, a: number): [Vector3, Vector3] => [c.clone().addScaledVector(ax, u * W), spoke(ax, up, a)], sk = (p: Vector3) => mixed(k.on('Chest'), k.trunkAt(p), 0.55), low = 0.72;
      const o = { skin: sk, trunk: true };
      // pad, quilted across; flaps; the seat between a grip and a back as high as a chair's
      laid(k, 'pad', 12, 24, (a, b) => at(lerp(-0.105, 0.1, a) - 0.02 * Math.abs(2 * b - 1), lerp(-94, 94, b)), (a, b) => 0.0095 + 0.0028 * Math.abs(Math.sin(a * 6 * Math.PI) * Math.sin(b * 12 * Math.PI)), 0.008, { ...o, hem: 'hem', hemWide: 0.0052 });
      for (const s of [1, -1]) laid(k, 'leather', 7, 9, (a, b) => at(lerp(-0.052, 0.05, a) * (b > 0.8 ? Math.sqrt(Math.max(0.1, 1 - ((b - 0.8) / 0.24) ** 2)) : 0.86 + 0.18 * b) + 0.012 * b, s * lerp(24, 86, b)), () => 0.0185, 0.0062, o);
      const back = (a: number) => keys(a, [[0, 0.105], [0.1, 0.098], [0.3, 0.04], [0.55, 0.0235], [0.8, 0.036], [0.93, 0.056], [1, 0.054]]);
      const sat = laid(k, 'seat', 16, 12, (a, b) => at(lerp(-0.083, 0.074, a) - (a < 0.2 ? 0.022 * (1 - a / 0.2) : 0), lerp(-1, 1, b) * keys(a, [[0, 27], [0.25, 34], [0.6, 33], [1, 20]])), (a, b) => 0.019 + back(a) * Math.min(1.05, W) * Math.pow(1 - 0.8 * (2 * b - 1) ** 2, 0.55) * (a < 0.25 ? 1 : 0.9), 0.011, { ...o, hem: 'leather', hemWide: 0.0062, floor: 0.012 });
      // the grip stands on the pommel, both its feet in the leather
      const pom = sat[15][6], x = V(1, 0, 0), rise = pom.n.clone().lerp(up, 0.5).normalize();
      sweep(k.sink('metal'), [[-0.03, -0.02], [-0.031, 0.006], [-0.025, 0.028], [-0.012, 0.0385], [0, 0.041], [0.012, 0.0385], [0.025, 0.028], [0.031, 0.006], [0.03, -0.02]].map(([a, b]) => pom.p.clone().addScaledVector(x, a * W * 0.72).addScaledVector(rise, b * W)), 0.0052 * W, k.on('Chest'), { cols: 8, caps: true });
      // the girths: one round the root of the neck, one behind the forelegs
      const g1 = k.strap('leather', at(0.02, 0)[0], before(ax), { wide: 0.03 * W, thick: 0.006, off: 0.002, arc: [82, 278], skin: sk, limbs: true });
      for (const i of [0.07, 0.93]) buckle(k, 'metal', g1[Math.round(g1.length * i)], 0.026 * W, spoke(ax, up, i < 0.5 ? 180 : 180), sk(g1[Math.round(g1.length * i)].p));
      if (k.anchors.girth) { const a = k.need('girth'), q = k.strap('leather', a.at, [0, 0, 1], { wide: 0.024 * W, thick: 0.0055, off: 0.002 }), i = Math.round(q.length * 0.36); buckle(k, 'metal', q[i], 0.022 * W, V(0, 1, 0), k.trunkAt(q[i].p)); for (const s of [1, -1]) { const from = at(-0.085, s * 60), p0 = k.flesh.hit(from[0], from[1], 0.5, true)!, f = q[Math.round(q.length * (s > 0 ? 0.24 : 0.76))].p; k.cord('leather', [0, 0.25, 0.5, 0.75, 1].map((t) => { const m = p0.clone().lerp(f, t), n = k.flesh.onto([m.x, m.y, m.z], true); return n.p.clone().addScaledVector(n.n, 0.006); }), [0.003, 0.0085 * W], sk, { up: V(s, 0.3, 0) }); } }
      k.sides((s, side) => {
        const e = at(0.018, s * 78), p = k.flesh.hit(e[0], e[1], 0.5, true)!.addScaledVector(e[1], 0.021), out = (y: number) => { const q = V(p.x * 0.55, p.y + y * W, p.z), f = k.flesh.hit(q, [s, 0, 0], 0.5); return f && Math.abs(f.x) > Math.abs(p.x) ? f.x : p.x; }, foot = V(out(-0.115) + 0.024 * s, p.y - 0.12 * W, p.z), skin = sk(p), m = (y: number, z: number) => foot.clone().add(V(0, y * W, z * W));
        k.cord('leather', [p, V(out(-0.035) + 0.012 * s, p.y - 0.035 * W, p.z), foot.clone().add(V(0, 0.05 * W, 0))], [0.0028, 0.0085 * W], skin, { up: V(s, 0, 0) });
        sweep(k.sink('metal'), [m(0, -0.026), m(0.024, -0.026), m(0.046, -0.015), m(0.054, 0), m(0.046, 0.015), m(0.024, 0.026), m(0, 0.026)], 0.0036 * W, skin, { cols: 6, caps: true, up: V(1, 0, 0) });
        box(k.sink('metal'), new Matrix4().setPosition(foot), [0.026 * W, 0.006, 0.056 * W], skin);
        k.anchor(`stirrup${side}`, { bone: 'Chest', at: foot, r: 0.03 });
      });
      k.anchor('rider', { bone: 'Chest', at: top.clone().addScaledVector(up, 0.045 * W), up: V(0, 1, 0), ahead: V(0, 0, 1), r: 0.1 });
      void low;
    },
  },
  {
    id: 'dragon-chamfron', label: 'Brow plate', slot: 'head', for: ['dragon'], about: 'A ridged steel plate over the brow and the nose, rimmed in gold, a stone between the eyes.',
    channels: { steel: STEEL, gold: GOLD, leather: HIDE, gem: { kind: 'plastic', color: '#b3202c' } },
    build(k) {
      const { h, H, hs, L } = head(k), ray = crown(k), z1 = L - 0.075, half = (a: number) => keys(a, [[0, 26], [0.15, 44], [0.4, 40], [0.6, 60], [0.85, 62], [1, 30]]), skin = () => H;
      const top = laid(k, 'steel', 14, 12, (a, b) => ray(lerp(0.036, z1, a), lerp(-1, 1, b) * half(a)), (a, b) => (0.0085 + 0.011 * Math.exp(-(((b - 0.5) / 0.07) ** 2)) * (0.4 + 0.6 * Math.sin(Math.PI * a))) * hs, 0.005 * hs, { skin, hem: 'gold', hemWide: 0.0034 * hs });
      for (const b of [1, 11]) for (const a of [2, 7, 12]) stud(k, 'gold', top[a][b], 0.0042 * hs, H);
      gem(k, { p: top[5][6].p, n: top[5][6].n }, 0.0105 * hs, H, { tall: 1.5 });
      // two small wings of steel sweep back over the brows
      k.sides((s) => { const p = top[2][s > 0 ? 11 : 1]; blade(k.sink('steel'), p.p, V(0.03 * s, 0.026, -0.055).multiplyScalar(hs), V(0, 0.6, 1), { wide: 0.012 * hs, thick: 0.0028 * hs, n: 6, shape: (f) => Math.pow(1 - f, 0.7), bend: V(0, 0.012 * hs, 0), skin: H }); });
      const q = k.strap('leather', h(0, 0.012, -0.012), [0, 0.45, 1], { wide: 0.0125 * hs, thick: 0.0045 * hs, off: 0.002, skin, arc: [40, 320] });
      buckle(k, 'gold', q[Math.round(q.length * 0.14)], 0.013 * hs, V(0, 1, 0), H);
      k.sides((s) => { const a = top[1][s > 0 ? 11 : 1].p, b = q[s > 0 ? 0 : q.length - 1].p; k.cord('leather', [a, a.clone().lerp(b, 0.5).add(V(0.006 * s, 0.004, 0).multiplyScalar(hs)), b], [0.0025 * hs, 0.006 * hs], H, { up: V(s, 0.5, 0) }); });
    },
  },
  {
    id: 'dragon-peytral', label: 'Breastplate', slot: 'body', for: BOTH, about: 'Four lames of steel over the breast, each on the next, hung from a collar strap and a girth.',
    channels: { steel: STEEL, gold: GOLD, leather: HIDE, gem: { kind: 'plastic', color: '#2456a8' } },
    build(k) {
      const c0 = v3(k.j('Chest')), n0 = v3(k.j('Neck1')), g = k.need('girth').r, c = V(0, lerp(c0.y, n0.y, 0.1) - g * 0.5, c0.z - 0.01), sk = (p: Vector3) => mixed(k.on('Chest'), k.trunkAt(p), 0.6), dir = (az: number, el: number) => V(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG));
      let last: RingPoint[] = [];
      // (from the lowest up, so that each covers the head of the one under it)
      for (let i = 0; i < 4; i++) {
        const e0 = -48 + i * 15.5, wide = [30, 38, 44, 46][i], rows = laid(k, 'steel', 4, 14, (a, b) => { const u = 2 * b - 1; return [c, dir(u * wide, e0 + a * 19 + 7 * u * u - 4 * (1 - u * u) * (1 - a))]; }, (a, b) => 0.0075 + 0.0105 * (1 - a) + 0.007 * Math.exp(-(((b - 0.5) / 0.05) ** 2)), 0.0055, { skin: sk, trunk: true });
        hoop(k, 'gold', [...rows[0].map((q) => q.p.clone().addScaledVector(q.n, -0.001)), ...[...rows[0]].reverse().map((q) => q.p.clone().addScaledVector(q.n, -0.004).add(V(0, 0.002, 0)))], 0.0028, sk);
        for (const b of [1, 13]) stud(k, 'gold', rows[1][b], 0.0055, sk(rows[1][b].p));
        if (i === 2) gem(k, { p: rows[2][7].p, n: rows[2][7].n }, 0.0165, sk(rows[2][7].p), { tall: 1.3 });
        last = rows[4];
      }
      slung(k, 'leather', 'gold', c, [last[13], last[1]], sk);
    },
  },
  {
    id: 'dragon-hoard-chain', label: 'Treasure chain', slot: 'neck', for: BOTH, about: 'Heavy gold links round the root of the neck, with coins on them and a stone as big as a fist.',
    channels: { gold: GOLD, gem: { kind: 'plastic', color: '#1f9a5b' }, silver: { kind: 'metal', color: '#d3d6da' } },
    build(k) {
      const n0 = v3(k.j('Neck1')), n1 = v3(k.j('Neck2')), c = n0.clone().lerp(n1, 0.3), d = n1.clone().sub(n0).normalize().add(V(0, 0.55, 0.0)).normalize(), ring = k.ring(c, d, 48, 0, false), len = [0];
      for (let i = 1; i <= ring.length; i++) len.push(len[i - 1] + ring[i % 48].p.distanceTo(ring[i - 1].p));
      const all = len[48], count = 2 * Math.round(all / 0.052), at = (f: number): RingPoint => { const s = (((f % 1) + 1) % 1) * all; let i = 0; while (i < 47 && len[i + 1] < s) i++; const t = (s - len[i]) / (len[i + 1] - len[i] || 1), a = ring[i], b = ring[(i + 1) % 48]; return { p: a.p.clone().lerp(b.p, t), n: a.n.clone().lerp(b.n, t).normalize() }; };
      k.press(ring.map((q) => q.p), 0.026, { band: true });
      for (let i = 0; i < count; i++) {
        const q = at(i / count), t = at((i + 0.5) / count).p.sub(at((i - 0.5) / count).p).normalize(), flat = i % 2 === 0, w = flat ? new Vector3().crossVectors(t, q.n).normalize() : q.n, l = (all / count) * 0.88, m = q.p.clone().addScaledVector(q.n, flat ? 0.0075 : 0.0125);
        hoop(k, 'gold', Array.from({ length: 12 }, (_, j) => { const a = (j / 12) * TAU; return m.clone().addScaledVector(t, Math.cos(a) * l).addScaledVector(w, Math.sin(a) * 0.0135); }), 0.0052, k.skinAt(q.p), 6, flat ? q.n : undefined);
      }
      // coins on every fourth link of the breast, the stone in the middle
      for (const f of [0.32, 0.39, 0.61, 0.68]) { const q = at(f), n = q.n.clone(), s = k.skinAt(q.p), y = d.clone().multiplyScalar(-1), p = k.flesh.onto(q.p.clone().addScaledVector(y, 0.03).toArray() as V3, false), m = facing(p.p.clone().addScaledVector(p.n, 0.009), p.n); lathed(k, f < 0.36 || f > 0.64 ? 'silver' : 'gold', turned([[0, 0.003], [0.013, 0.003], [0.0165, 0.0045], [0.0185, 0.0035], [0.0185, -0.003], [0, -0.003]]), m.clone().multiply(new Matrix4().makeRotationX(Math.PI / 2)), s, 14); void n; }
      const q = at(0.5), p = k.flesh.onto(q.p.clone().addScaledVector(d, -0.044).toArray() as V3, false), s = k.skinAt(q.p);
      gem(k, { p: p.p.clone().addScaledVector(p.n, 0.01), n: p.n }, 0.0235, s, { tall: 1.25 });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, e = new Vector3(Math.cos(a) * 0.031, Math.sin(a) * 0.037, 0).applyMatrix4(facing(p.p.clone().addScaledVector(p.n, 0.01), p.n)); k.bead('gold', e, 0.0056, s, { rows: 5, cols: 7 }); }
    },
  },
  {
    id: 'dragon-key', label: 'Key to the treasury', slot: 'face', for: ['dragon'], about: 'An iron key as long as an arm, carried crosswise between its teeth.',
    channels: { iron: { kind: 'metal', color: '#8a8478' }, gold: GOLD, ribbon: { kind: 'cloth', color: '#a8262e' } },
    build(k) {
      const { h, hs, K, L } = head(k), J = k.on('Jaw'), z = L - 0.045, o = v3(h(0, -0.0165, z)), u = hs, p = (x: number, y: number, dz = 0) => o.clone().add(V(x, y, dz).multiplyScalar(u)), a = 0.075 * (0.5 + 0.5 * K.w);
      sweep(k.sink('iron'), [p(-a - 0.035, 0), p(-a, 0), p(0, 0), p(a, 0), p(a + 0.02, 0)], (f) => 0.0062 * u * (f < 0.06 ? 0.9 : 1), J, { cols: 9, caps: true });
      for (const x of [-a - 0.012, a - 0.004, a + 0.012]) hoop(k, 'gold', Array.from({ length: 10 }, (_, i) => p(x, 0.0072 * Math.cos((i / 10) * TAU), 0.0072 * Math.sin((i / 10) * TAU))), 0.0026 * u, J);
      // the bow: three leaves of a clover; the bit: a comb of teeth
      for (const [x, y] of [[0.046, 0], [0.03, 0.02], [0.03, -0.02]]) hoop(k, 'iron', Array.from({ length: 14 }, (_, i) => p(a + x + 0.0165 * Math.cos((i / 14) * TAU), y + 0.0165 * Math.sin((i / 14) * TAU))), 0.0048 * u, J);
      for (const [x, l] of [[-a - 0.029, 0.036], [-a - 0.018, 0.026], [-a - 0.007, 0.036]]) box(k.sink('iron'), new Matrix4().setPosition(p(x, -l / 2)), [0.0065 * u, l * u, 0.0055 * u], J);
      k.cord('ribbon', [p(a + 0.032, -0.036), p(a + 0.036, -0.06, 0.004), p(a + 0.028, -0.085, -0.002), p(a + 0.038, -0.112, 0.003)], [0.0075 * u, 0.0015 * u], J, { up: V(1, 0, 0) });
    },
  },
  {
    id: 'dragon-goblet', label: 'Stolen goblet', slot: 'face', for: ['dragon'], about: 'A gold cup set with stones, held by the stem and not given back.',
    channels: { gold: GOLD, gem: { kind: 'plastic', color: '#c22a3a' }, inside: { kind: 'metal', color: '#8f6a22' } },
    build(k) {
      const { h, hs, K, L } = head(k), J = k.on('Jaw'), a = 0.036 * K.w + 0.008, m = facing(v3(h(0, -0.0165, L - 0.04)), V(1, 0.1, 0), hs).multiply(new Matrix4().makeRotationX(Math.PI / 2)), cup: [number, number][] = [[0.0001, a + 0.012], [0.014, a + 0.013], [0.03, a + 0.028], [0.0355, a + 0.05], [0.034, a + 0.07], [0.0375, a + 0.082]];
      // (its stem along the mouth: the foot on one side, the cup on the other)
      lathed(k, 'gold', [[0.0001, -a - 0.024], [0.028, -a - 0.024], [0.029, -a - 0.02], [0.02, -a - 0.014], [0.008, -a - 0.004], [0.006, -0.012], [0.0095, 0], [0.006, 0.012], [0.007, a + 0.002], [0.012, a + 0.01]], m, J, 18);
      lathed(k, 'gold', cup, m, J, 20);
      lathed(k, 'inside', turned(cup.map(([r, y]): [number, number] => [Math.max(0.0001, r - 0.003), y + (r < 0.01 ? 0.004 : 0.0005)])), m, J, 20);
      const at = (r: number, y: number, i: number) => new Vector3(r * Math.cos(i), y, r * Math.sin(i)).applyMatrix4(m), mid = at(0, a + 0.05, 0);
      hoop(k, 'gold', Array.from({ length: 20 }, (_, i) => at(0.0365, a + 0.0825, (i / 20) * TAU)), 0.0026 * hs, J);
      for (let i = 0; i < 6; i++) { const p = at(0.0352, a + 0.05, (i / 6) * TAU); gem(k, { p, n: p.clone().sub(mid).normalize() }, 0.0068 * hs, J, { tall: 1.3 }); }
    },
  },
  {
    id: 'dragon-tailrings', label: 'Blades for the tail', slot: 'tail', for: ['dragon'], about: 'Three rings of steel round the tail with a pair of short blades on each.',
    channels: { steel: STEEL, gold: GOLD, leather: HIDE },
    build(k) {
      for (const f of [0.5, 0.64, 0.77]) {
        const q = tailAt(k, f, 20, 0.001), w = 0.03 * (1.35 - f), up = V(0, -q.d.z, q.d.y), x = V(1, 0, 0);
        k.strap('leather', q.p, q.d, { wide: w * 1.5, thick: 0.0045, off: 0.001, limbs: true, skin: () => q.skin });
        k.strap('steel', q.p, q.d, { wide: w, thick: 0.0095, off: 0.003, limbs: true, skin: () => q.skin });
        for (const e of [-0.5, 0.5]) k.strap('gold', q.p.clone().addScaledVector(q.d, w * e), q.d, { wide: 0.0055, thick: 0.0125, off: 0.003, limbs: true, round: true, skin: () => q.skin });
        for (const s of [1, -1]) { const e = q.p.clone().addScaledVector(x, s * (q.r + 0.006)); blade(k.sink('steel'), e, x.clone().multiplyScalar(s * 0.055 * (1.4 - f)).addScaledVector(q.d, 0.04 * (1.4 - f)), q.d, { wide: 0.0165, thick: 0.004, n: 7, shape: (t) => Math.pow(1 - t, 0.6), bend: q.d.clone().multiplyScalar(0.016), skin: q.skin }); stud(k, 'gold', { p: e.clone().addScaledVector(x, s * 0.004).addScaledVector(up, 0.003), n: V(s, 0.3, 0) }, 0.006, q.skin); }
      }
    },
  },
  {
    id: 'dragon-clawcaps', label: 'Claw caps', slot: 'feet', for: ['dragon'], about: 'Gold thimbles over every claw, so that the floor of the hall is not scratched.',
    channels: { gold: GOLD, trim: { kind: 'metal', color: '#b4772a' } },
    build(k) {
      const t = TOES.get(k)!, big = k.b('claws'), wy = k.opt('form') === 'wyvern', w = wy ? k.j('LeftWingHand') : null;
      for (const [bone, at, b] of [[wy ? 'WingHand' : 'Paw', wy ? [-0.02, 0.002, 0.024].map((x): V3 => [w![0] + x, 0.022, w![2] + 0.05 - Math.abs(x) * 0.4]) : t.fore, 1], ['Toe', t.hind, 1]] as const) k.sides((s, side) => {
        for (const p of at) {
          const l = 0.034 * big * b, r = 0.0112 * big, a = V(p[0] * s, p[1], p[2]), skin = k.on(side + bone);
          k.spike('gold', [a.clone().add(V(0, 0, 0.004)), a.clone().add(V(0, l * 0.13, l * 0.62)), a.clone().add(V(0, -l * 0.42, l * 1.1))], r * 1.32, skin, { steps: 5, cols: 9, tip: 0.3 });
          hoop(k, 'trim', Array.from({ length: 10 }, (_, i) => a.clone().add(V(Math.cos((i / 10) * TAU) * r * 1.34, Math.sin((i / 10) * TAU) * r * 1.34 + 0.0008, 0.0055))), 0.0026 * big, skin);
        }
      });
    },
  },
  {
    id: 'dragon-spectacles', label: 'Reading glasses', slot: 'face', for: ['dragon'], about: 'Round lenses in horn rims, low on the nose, for the small print in old books.',
    channels: { rim: { kind: 'plastic', color: '#3a2417' }, lens: { kind: 'glass', color: '#9fc4d8', opacity: 0.22 }, metal: GOLD },
    build(k) {
      const { h, hs, H, K, L } = head(k), z = lerp(0.105, L, 0.42), top = k.flesh.hit(h(0, 0.02, z), [0, 1, 0], 0.3)!, r = 0.0295 * hs, y = Math.max(top.y, (k.flesh.hit(h(0.03, 0.02, z), [0, 1, 0], 0.3) ?? top).y) + r * 0.26;
      const ctr = (s: number) => V(s * r * 1.13, y, top.z), n = (s: number) => V(0.16 * s, 0.14, 1).normalize();
      k.sides((s) => {
        const m = facing(ctr(s), n(s));
        hoop(k, 'rim', round(m, r, 1, 20), 0.0036 * hs, H, 7);
        lathed(k, 'lens', turned([[0, 0.0014 * hs], [r * 0.96, 0.0004 * hs], [r * 0.96, -0.0006 * hs], [0, -0.0012 * hs]]), m.clone().multiply(new Matrix4().makeRotationX(Math.PI / 2)), H, 18);
        // the arms go past the brow and hook behind the cheek
        const a = ctr(s).add(V(s * r * 1.0, 0, 0)), e = v3(h(0.07 * (0.35 + 0.65 * K.w) * s, 0.066, 0.075)), f = v3(h(0.071 * (0.35 + 0.65 * K.w) * s, 0.052, 0.012)), g = v3(h(0.066 * (0.35 + 0.65 * K.w) * s, 0.022, -0.012));
        k.cord('rim', [a, a.clone().lerp(e, 0.55), e, f, g], 0.0027 * hs, H, { cols: 6 });
        k.bead('metal', a, 0.0042 * hs, H, { rows: 5, cols: 7 });
      });
      k.cord('metal', [ctr(1).add(V(-r * 0.93, r * 0.28, 0)), V(0, y + r * 0.42, top.z + 0.002), ctr(-1).add(V(r * 0.93, r * 0.28, 0))], 0.003 * hs, H);
    },
  },
  {
    id: 'dragon-knitcap', label: 'Knitted cap', slot: 'head', for: ['dragon'], about: 'Knitted for a head with horns: a hole for each, a ribbed edge, flaps and a bobble.',
    channels: { wool: { kind: 'knit', color: '#c8442f' }, rib: { kind: 'knit', color: '#f0e3c4' }, bobble: { kind: 'fur', color: '#f0e3c4' } },
    build(k) {
      const { h, hs, H, K } = head(k), c = v3(h(0, 0.03, 0.036)), dir = (az: number, pol: number) => V(Math.sin(az) * Math.sin(pol) * (0.9 + 0.1 * K.w), Math.cos(pol), Math.cos(az) * Math.sin(pol)), edgeAt = (az: number) => (62 + 10 * Math.cos(2 * az) + 12 * Math.max(0, -Math.cos(az))) * DEG, skin = () => H, n = 26, m = 7, ch = k.sink('wool');
      const P = new Float32Array((m + 1) * n * 3), N0 = new Float32Array(P.length), rim: Vector3[] = [];
      for (let i = 0; i <= m; i++) for (let j = 0; j < n; j++) { const az = (j / n) * TAU, d = dir(az, edgeAt(az) * Math.max(0.02, i / m)), q = (k.flesh.hit(c, d, 0.4) ?? c).addScaledVector(d, (0.0095 + 0.012 * (1 - i / m) + 0.0011 * Math.cos(j * Math.PI)) * hs), o = (i * n + j) * 3; P.set([q.x, q.y, q.z], o); N0.set([d.x, d.y, d.z], o); if (i === m) rim.push(q); }
      addGrid(ch, m + 1, n, P, () => H, { closed: true, hint: N0 });
      hoop(k, 'rib', rim, [0.0075 * hs, 0.0105 * hs], skin, 8, V(0, 1, 0));
      k.sides((s) => { const a = rim[(s > 0 ? Math.round(n * 0.3) : n - Math.round(n * 0.3)) % n]; blade(k.sink('wool'), a.clone().add(V(0.004 * s * hs, 0, 0)), V(0.014 * s, -0.062, -0.01).multiplyScalar(hs), V(0, 0, 1), { wide: 0.021 * hs, thick: 0.0055 * hs, n: 7, shape: (f) => Math.sqrt(Math.max(0, 1 - Math.pow(f, 2.6))), skin: H }); const e = a.clone().add(V(0.018 * s, -0.06, -0.01).multiplyScalar(hs)); k.cord('rib', [e, e.clone().add(V(0.003 * s, -0.024, 0.004).multiplyScalar(hs)), e.clone().add(V(-0.002 * s, -0.05, 0).multiplyScalar(hs))], 0.0034 * hs, H); k.bead('rib', e.clone().add(V(-0.002 * s, -0.053, 0).multiplyScalar(hs)), 0.0075 * hs, H, { rows: 5, cols: 7 }); });
      // the edge of the hole round the root of each horn
      if (k.opt('horns') !== 'none' && k.b('horns') > 0.05) k.sides((s) => { const p = v3(h(s * 0.044 * (0.6 + 0.4 * K.w), 0.085, 0.004)); hoop(k, 'rib', round(facing(p, V(0.25 * s, 0.62, -0.75)), 0.0235 * hs * Math.pow(k.b('horns'), 0.35), 1, 14), 0.0048 * hs, H); });
      const t = V(P[0], P[1], P[2]);
      k.bead('bobble', t.clone().add(V(0, 0.012 * hs, 0)), 0.0195 * hs, H, { rows: 7, cols: 12, warp: (p) => { p.multiplyScalar(1 + 0.12 * Math.sin(p.x * 11 + p.z * 7) * Math.sin(p.y * 9)); } });
    },
  },
  {
    id: 'dragon-tophat', label: "Sweep's top hat", slot: 'head', for: BOTH, about: 'A dented silk hat with soot on it and a brush in the band: somebody has to see to the chimneys.',
    channels: { silk: { kind: 'felt', color: '#26252b' }, band: { kind: 'cloth', color: '#8d2f35' }, bristle: { kind: 'straw', color: '#5a4632' }, wood: { kind: 'leather', color: '#b08a58' } },
    build(k) {
      const a = k.need('hat'), H = k.on(k.skel.roles.head), r = Math.min(a.r * 0.62, 0.052 * (k.b('head') || 1)), m = k.stand('hat', { up: -r * 0.22, tilt: -5, scale: r }), dent = (p: Vector3, _a: number, i: number) => { if (i > 4) p.x += 0.1 * p.y * p.y * 0.28, p.z += 0.06 * Math.sin(p.y * 2.6); };
      lathe(k.sink('silk'), [[0.0001, 0], [0.9, 0.0], [1.42, -0.02], [1.62, 0.1], [1.66, 0.16], [1.6, 0.17], [1.4, 0.08], [1.0, 0.1], [0.96, 0.3], [0.93, 1.1], [1.06, 1.95], [1.1, 2.12], [1.04, 2.2], [0.0001, 2.16]], m, H, { cols: k.n(22), warp: dent });
      lathe(k.sink('band'), [[0.97, 0.14], [1.03, 0.16], [1.02, 0.52], [0.95, 0.54]], m, H, { cols: k.n(22), warp: dent });
      const at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m), b0 = at(1.0, 0.05, 0.2), b1 = at(1.26, 1.7, 0.05);
      k.cord('wood', [b0, b0.clone().lerp(b1, 0.5), b1], r * 0.06, H, { cols: 6 });
      for (let i = 0; i < 14; i++) { const w = i * 2.4, d = at(1.26 + 0.42 * Math.cos(w), 1.7 + 0.36 * Math.sin(w) + 0.1, 0.05 + 0.42 * Math.sin(w * 1.7)); k.spike('bristle', [b1, b1.clone().lerp(d, 0.6), d], r * 0.05, H, { steps: 2, cols: 5, tip: 0.5 }); }
    },
  },
  {
    id: 'dragon-eggshell', label: 'The rest of the egg', slot: 'head', for: ['dragon'], about: 'Half a speckled shell that has not come off yet. For hatchlings.',
    channels: { shell: { kind: 'plastic', color: '#efe6d0' }, inside: { kind: 'plastic', color: '#fbf7ea' }, spot: { kind: 'plastic', color: '#5f8f8a' } },
    build(k) {
      const { h, hs, H, K } = head(k), R = 0.086 * hs * (0.6 + 0.4 * K.w), m = new Matrix4().makeRotationFromEuler(new Euler(-0.2, 0, 0.14)).setPosition(v3(h(0, 0.04, 0.03))), n = 33, rows = 7, jag = (j: number) => 0.24 * (j % 3 === 0 ? 1 : j % 3 === 1 ? -0.15 : 0.35) * (0.6 + 0.7 * hash((j % n) * 7.7));
      for (const [ch, off, g] of [['shell', 0, 1], ['inside', -0.045, -1]] as const) { const P = new Float32Array((rows + 1) * n * 3), N0 = new Float32Array(P.length); for (let i = 0; i <= rows; i++) for (let j = 0; j < n; j++) { const a = (j / n) * TAU, q = (i / rows) * (1.42 + jag(j)), d = V(Math.sin(q) * Math.cos(a), Math.cos(q) * 1.12, Math.sin(q) * Math.sin(a)), p = d.clone().multiplyScalar(R * (1 + off)).applyMatrix4(m), o = (i * n + j) * 3; P.set([p.x, p.y, p.z], o); d.transformDirection(m).multiplyScalar(g); N0.set([d.x, d.y, d.z], o); } addGrid(k.sink(ch), rows + 1, n, P, () => H, { closed: true, hint: N0 }); }
      for (let i = 0; i < 12; i++) { const a = i * 2.4, q = 0.25 + 0.95 * ((i + 0.5) / 12), d = V(Math.sin(q) * Math.cos(a), Math.cos(q) * 1.12, Math.sin(q) * Math.sin(a)), p = d.clone().multiplyScalar(R).applyMatrix4(m); ball(k.sink('spot'), facing(p, d.transformDirection(m), [0.0085 * hs * (0.6 + 0.8 * hash(i)), 0.007 * hs, 0.0016 * hs]), H, { rows: 4, cols: 8 }); }
      // (the horns have already come through it)
    },
  },
  {
    id: 'dragon-crown', label: 'Crown from the hoard', slot: 'head', for: BOTH, about: 'Somebody else’s crown, a size too small, worn over one brow.',
    channels: { gold: GOLD, gem: { kind: 'plastic', color: '#2456a8' }, velvet: { kind: 'felt', color: '#7a1f38' } },
    build(k) {
      const a = k.need('hat'), H = k.on(k.skel.roles.head), r = Math.min(a.r * 0.66, 0.05 * (k.b('head') || 1)), m = k.stand('hat', { up: -r * 0.2, tilt: -4, left: r * 0.12, scale: r }).multiply(new Matrix4().makeRotationZ(-0.12)), n = 40, P = new Float32Array(5 * n * 3), N0 = new Float32Array(P.length), at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m), c = at(0, 0.4, 0);
      const tip = (j: number) => { const f = ((j / n) * 8) % 1; return 0.55 + 0.62 * Math.pow(1 - Math.abs(2 * f - 1), 1.3); };
      for (let i = 0; i < 5; i++) for (let j = 0; j < n; j++) { const w = (j / n) * TAU, y = [0, 0, tip(j), tip(j), 0][i], q = [0.94, 1.02, 1.12, 1.06, 0.94][i], p = at(Math.cos(w) * q, y, Math.sin(w) * q), o = (i * n + j) * 3, d = at(Math.cos(w) * (i > 2 || i === 0 ? -2 : 2), 0.4, Math.sin(w) * (i > 2 || i === 0 ? -2 : 2)).sub(c); P.set([p.x, p.y, p.z], o); N0.set([d.x, d.y, d.z], o); }
      addGrid(k.sink('gold'), 5, n, P, () => H, { closed: true, hint: N0 });
      hoop(k, 'gold', Array.from({ length: 24 }, (_, i) => at(Math.cos((i / 24) * TAU) * 1.04, 0.06, Math.sin((i / 24) * TAU) * 1.04)), r * 0.085, H);
      ball(k.sink('velvet'), m.clone().multiply(new Matrix4().makeTranslation(0, 0.4, 0)).multiply(new Matrix4().makeScale(0.95, 0.46, 0.95)), H, { rows: 7, cols: k.n(14) });
      for (let i = 0; i < 8; i++) { const w = ((i + 0.5) / 8) * TAU, p = at(Math.cos(w) * 1.13, 1.18, Math.sin(w) * 1.13), q = at(Math.cos(w) * 1.06, 0.36, Math.sin(w) * 1.06); k.bead('gold', p, r * 0.1, H, { rows: 5, cols: 7 }); if (i % 2) gem(k, { p: q, n: q.clone().sub(c).setY(0).normalize() }, r * 0.14, H, { tall: 1.2 }); }
    },
  },
  {
    id: 'dragon-bell', label: 'Bell on a ribbon', slot: 'neck', for: BOTH, about: 'A silk ribbon with a bow and a round bell, so that one hears where the little one has got to.',
    channels: { ribbon: { kind: 'cloth', color: '#d8455a' }, bell: GOLD, slit: { kind: 'plastic', color: '#3a2a12' } },
    build(k) {
      const a = k.need('neck'), w = a.r, out = k.strap('ribbon', a.at, a.ahead, { wide: w * 0.36, thick: w * 0.06, lie: true, skin: k.skinAt }), n = out.length, q = out[Math.round(n / 2)], s = k.skinAt(q.p), dn = a.ahead.clone().multiplyScalar(-1), R = w * 0.24, c = q.p.clone().addScaledVector(dn, w * 0.3).addScaledVector(q.n, R * 0.8), m = facing(c, q.n);
      k.bead('bell', c, R, s, { rows: 9, cols: 14 });
      hoop(k, 'bell', round(facing(c, dn.clone().addScaledVector(q.n, 0.1)), R * 1.03, 1, 18), R * 0.09, s);
      box(k.sink('slit'), m.clone().multiply(new Matrix4().makeTranslation(0, -R * 0.42, R * 0.82)), [R * 0.95, R * 0.13, R * 0.24], s);
      for (const x of [-1, 1]) k.bead('slit', new Vector3(x * R * 0.48, -R * 0.42, R * 0.86).applyMatrix4(m), R * 0.14, s, { rows: 5, cols: 7 });
      // the bow above it, two loops and two ends
      for (const x of [-1, 1]) { const o = q.p.clone().addScaledVector(q.n, w * 0.1), X = new Vector3().crossVectors(a.ahead, q.n).normalize().multiplyScalar(x); blade(k.sink('ribbon'), o, X.clone().multiplyScalar(w * 0.62).addScaledVector(a.ahead, w * 0.1), a.ahead, { wide: w * 0.24, thick: w * 0.075, n: 8, shape: (f) => 0.3 + 0.7 * Math.sin(Math.PI * Math.min(1, 0.12 + 0.75 * f)), bend: q.n.clone().multiplyScalar(-w * 0.12), skin: s }); blade(k.sink('ribbon'), o, X.clone().multiplyScalar(w * 0.36).addScaledVector(dn, w * 0.62), X, { wide: w * 0.13, thick: w * 0.02, n: 6, shape: (f) => 0.65 + 0.5 * f, bend: q.n.clone().multiplyScalar(-w * 0.1), skin: s }); }
      k.bead('ribbon', q.p.clone().addScaledVector(q.n, w * 0.11), [w * 0.13, w * 0.13, w * 0.1], s);
    },
  },
  {
    id: 'dragon-scarf', label: 'Long scarf', slot: 'neck', for: BOTH, about: 'Wound twice round and thrown back over the shoulder; somebody knitted for a year.',
    channels: { wool: { kind: 'stripe', color: '#d98a2b' }, end: { kind: 'knit', color: '#7a2f3a' } },
    build(k) {
      const N = k.skel.roles.neck.map((b) => v3(k.j(b))), c = curve([...N, v3(k.j('Head'))]), low = Math.min(0.42, 0.3 + 0.1 * (1.4 - k.b('neck'))), at = (f: number) => ({ p: c(f), d: c(f + 0.06).sub(c(f - 0.06)).normalize() }), r0 = k.ring(at(low).p, at(low).d, 16).reduce((s, q, _i, l) => s + q.p.distanceTo(at(low).p) / l.length, 0);
      for (const [f, t, w] of [[low - 0.07, 0.5, 0.66], [low + 0.075, -0.45, 0.58]] as const) { const q = at(f), tilt = q.d.clone().add(V(0.16 * t, 0.2 * t, 0)).normalize(); k.strap('wool', q.p, tilt, { wide: r0 * w * 1.4, thick: r0 * 0.27, round: true, lie: true, skin: k.skinAt }); }
      // the end down its left breast
      const q = at(low - 0.06), P: Vector3[] = [], nn: Vector3[] = [];
      for (let i = 0; i <= 8; i++) { const o = q.p.clone().add(V(r0 * (0.75 + 0.04 * i), -r0 * 0.32 * i, r0 * (0.9 - 0.02 * i))), e = k.flesh.onto([o.x, o.y, o.z], true); if (i > 3 && e.p.clone().addScaledVector(e.n, r0 * 0.14).sub(P[i - 1]).normalize().dot(P[i - 1].clone().sub(P[i - 2]).normalize()) < 0.75) break; P.push(e.p.clone().addScaledVector(e.n, r0 * (i < 2 ? 0.26 : 0.14))); nn.push(e.n); }
      const L = curve(P), wide = r0 * 0.36, up = nn[4];
      sweep(k.sink('wool'), Array.from({ length: 15 }, (_, i) => L(i / 14)), () => [wide, r0 * 0.075], k.trunkAt, { cols: 10, caps: true, up: new Vector3().crossVectors(up, L(0.6).sub(L(0.4))).normalize() });
      const e = L(1), d = L(1).sub(L(0.94)).normalize(), x = new Vector3().crossVectors(up, d).normalize(), s = k.trunkAt(e);
      for (let i = 0; i < 7; i++) { const a = e.clone().addScaledVector(x, wide * (i / 3 - 1) * 0.88).addScaledVector(d, -r0 * 0.03); k.cord('end', [a, a.clone().addScaledVector(d, r0 * 0.16), a.clone().addScaledVector(d, r0 * 0.34).addScaledVector(x, r0 * 0.03 * Math.sin(i * 2))], r0 * 0.05, s, { cols: 6 }); }
    },
  },
  {
    id: 'dragon-banner', label: 'Banner on a pole', slot: 'back', for: BOTH, about: 'A swallow-tailed banner on a pole in a leather socket, with a sun on it.',
    channels: { cloth: { kind: 'cloth', color: '#a3262f' }, sign: { kind: 'cloth', color: '#ecc258' }, wood: { kind: 'leather', color: '#8a6238' }, metal: GOLD, leather: HIDE },
    build(k) {
      const { c, ax, up, r, top } = seat(k), W = r / 0.115, C = k.on('Chest'), sk = (p: Vector3) => mixed(C, k.trunkAt(p), 0.55), d = V(0, 1, -0.3).normalize(), foot = top.clone().addScaledVector(ax, -0.02), at = (f: number) => foot.clone().addScaledVector(d, 0.72 * f * Math.sqrt(W)), S0 = Math.sqrt(W);
      const g = k.strap('leather', c.clone().addScaledVector(ax, 0.01), before(ax), { wide: 0.03 * W, thick: 0.006, off: 0.002, skin: sk, limbs: true });
      buckle(k, 'metal', g[Math.round(g.length * 0.3)], 0.026 * W, V(0, 1, 0), sk(g[Math.round(g.length * 0.3)].p));
      laid(k, 'leather', 6, 8, (a, b) => [c.clone().addScaledVector(ax, lerp(-0.07, 0.03, a) * W), spoke(ax, up, lerp(-34, 34, b))], () => 0.012, 0.007, { skin: sk, trunk: true });
      lathed(k, 'leather', [[0.024 * S0, 0], [0.021 * S0, 0.02], [0.0175 * S0, 0.08], [0.02 * S0, 0.086], [0.016 * S0, 0.09], [0.0001, 0.09]], new Matrix4().makeRotationX(-0.29).setPosition(foot), C, 12);
      sweep(k.sink('wood'), Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.0085 * S0, C, { cols: 8, caps: true });
      k.spike('metal', [at(1), at(1.05), at(1.1)], 0.0145 * S0, C, { steps: 4, cols: 6 });
      k.bead('metal', at(1), 0.0135 * S0, C, { rows: 6, cols: 9 });
      // the cloth streams back from the pole in two waves
      const nu = 16, nv = 7, L = 0.46 * S0, T = 0.24 * S0, pt = (u: number, v: number): Vector3 => { const cut = u > 0.72 ? (u - 0.72) / 0.28 : 0, y = v < 0.5 ? v * (1 - 0.0 * cut) : v, m = at(0.97).addScaledVector(d, -T * y), e = L * u * (1 - 0.3 * (1 - Math.abs(2 * v - 1)) * (u > 0.0 ? u : 0)); return m.add(V(0.024 * S0 * Math.sin(u * 7.5 - 0.4) * Math.sqrt(u), -0.06 * S0 * u * u + 0.012 * Math.sin(u * 6 + v), -e)); };
      for (const s of [1, -1]) { const P = new Float32Array((nu + 1) * (nv + 1) * 3), N0 = new Float32Array(P.length); for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const q = pt(i / nu, j / nv), o = (i * (nv + 1) + j) * 3; P.set([q.x + s * 0.0016, q.y, q.z], o); N0.set([s, 0, 0], o); } addGrid(k.sink('cloth'), nu + 1, nv + 1, P, () => C, { hint: N0 }); }
      hoop(k, 'sign', [...Array.from({ length: nu + 1 }, (_, i) => pt(i / nu, 0)), ...Array.from({ length: nv }, (_, j) => pt(1, (j + 1) / nv)), ...Array.from({ length: nu }, (_, i) => pt(1 - (i + 1) / nu, 1))], 0.0042 * S0, C, 6);
      for (const s of [1, -1]) for (let i = 0; i < 9; i++) { const o = pt(0.36, 0.5), w = (i / 8) * TAU, rr = 0.026 * S0; if (i === 8) { ball(k.sink('sign'), facing(o.clone().add(V(s * 0.002, 0, 0)), V(s, 0, 0), [rr, rr, 0.004]), C, { rows: 4, cols: 14 }); continue; } const q = V(0, Math.sin(w), Math.cos(w)), b = o.clone().addScaledVector(q, rr * 1.3), e = pt(0.36 - (Math.cos(w) * rr * 2.3) / L, 0.5 - (Math.sin(w) * rr * 2.3) / T); blade(k.sink('sign'), b.add(V(s * 0.0035, 0, 0)), e.sub(b).add(V(s * 0.0045, 0, 0)), V(0, Math.cos(w), -Math.sin(w)), { wide: rr * 0.42, thick: 0.0012, n: 3, shape: (f) => 1 - f, skin: C }); }
    },
  },
  {
    id: 'dragon-satchel', label: "Messenger's satchel", slot: 'body', for: BOTH, about: 'A leather bag on a strap round the shoulders, a rolled map and a letter sticking out of it.',
    channels: { leather: { kind: 'leather', color: '#8a5a32' }, dark: HIDE, metal: GOLD, paper: { kind: 'cloth', color: '#efe3c2' }, seal: { kind: 'plastic', color: '#a8232c' } },
    build(k) {
      const { c, ax, up, r } = seat(k), W = r / 0.115, C = k.on('Chest'), sk = (p: Vector3) => mixed(C, k.trunkAt(p), 0.5), g = k.strap('dark', c.clone().addScaledVector(ax, 0.02), before(ax), { wide: 0.026 * W, thick: 0.006, off: 0.002, limbs: true, skin: sk });
      const dir = spoke(ax, up, 112), p = k.flesh.hit(c.clone().addScaledVector(ax, 0.02), dir, 0.6, true)!, n = V(1, 0.02, 0.38).normalize(), m = facing(p.clone().addScaledVector(n, 0.03 * W), n, W), skin = sk(p), at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m), bag = (ch: string, x: number, y0: number, y1: number, z0: number, z1: number, e: number) => ball(k.sink(ch), m, skin, { rows: 9, cols: 20, warp: (q) => { const s = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), e); q.set(s(q.x) * x, lerp(y0, y1, (s(q.y) + 1) / 2), lerp(z0, z1, (s(q.z) + 1) / 2)); } });
      bag('leather', 0.058, -0.078, 0.012, -0.024, 0.02, 0.42);
      // the flap over its front, a rim, a strap and a buckle on it
      const F = (x: number, v: number) => at(x * 0.061 * (1 - 0.12 * v * v), 0.0165 - 0.066 * Math.max(0, v - 0.12) * (1 - 0.18 * Math.abs(x) ** 3), v < 0.12 ? lerp(-0.024, 0.0235, v / 0.12) : 0.0245 + 0.002 * Math.sin(v * 3)), nu = 10, nv = 8, P = new Float32Array((nu + 1) * (nv + 1) * 3), N0 = new Float32Array(P.length);
      for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const q = F((i / nu) * 2 - 1, j / nv), o = (i * (nv + 1) + j) * 3; P.set([q.x, q.y, q.z], o); const e = j < 2 ? up : n; N0.set([e.x, e.y, e.z], o); }
      addGrid(k.sink('leather'), nu + 1, nv + 1, P, () => skin, { hint: N0 });
      sweep(k.sink('dark'), [...Array.from({ length: nv }, (_, j) => F(-1, j / nv)), ...Array.from({ length: nu + 1 }, (_, i) => F((i / nu) * 2 - 1, 1)), ...Array.from({ length: nv }, (_, j) => F(1, 1 - (j + 1) / nv))], 0.0028 * W, skin, { cols: 6, caps: true });
      k.cord('dark', [at(0, -0.01, 0.027), at(0, -0.035, 0.0285), at(0, -0.062, 0.026)], [0.0075 * W, 0.0022 * W], skin, { up: V(1, 0, 0) });
      buckle(k, 'metal', { p: at(0, -0.043, 0.0305), n }, 0.018 * W, V(0, 1, 0), skin);
      for (const x of [-0.05, 0.05]) { k.bead('metal', at(x, 0.008, 0.006), 0.0055 * W, skin, { rows: 5, cols: 7 }); const e = g.reduce((a, q) => (q.p.distanceTo(at(x, 0.03, -0.01)) < a.p.distanceTo(at(x, 0.03, -0.01)) ? q : a), g[0]); k.cord('dark', [at(x, 0.008, 0.0), at(x, 0.03, -0.006).lerp(e.p, 0.4), e.p], [0.0024 * W, 0.0075 * W], skin, { up: n }); }
      const roll = [at(-0.034, -0.01, -0.006), at(-0.036, 0.03, -0.004), at(-0.042, 0.058, -0.002)];
      k.cord('paper', roll, 0.0105 * W, skin, { cols: 10 });
      hoop(k, 'seal', round(facing(roll[1].clone().lerp(roll[2], 0.3), roll[2].clone().sub(roll[1])), 0.011 * W, 1, 12), 0.0022 * W, skin);
      box(k.sink('paper'), m.clone().multiply(new Matrix4().makeRotationZ(-0.16)).multiply(new Matrix4().makeTranslation(0.018, 0.016, -0.004)), [0.044, 0.042, 0.003], skin);
    },
  },
];

const FORMS = { form: { label: 'Build', values: ['winged', 'wyvern', 'eastern'] }, skull: { label: 'Skull', values: ['wedge', 'narrow', 'blunt', 'long', 'gaunt', 'round'] }, horns: { label: 'Horns', values: ['swept', 'long', 'curled', 'crown', 'antlers', 'stub', 'none'] }, crest: { label: 'Crest', values: ['plates', 'spikes', 'leaves', 'ice', 'sail', 'mane', 'none'] }, frill: { label: 'Cheeks', values: ['fins', 'spikes', 'leaves', 'ears', 'none'] }, tailEnd: { label: 'End of the tail', values: ['spade', 'spikes', 'leaf', 'ice', 'fin', 'tuft', 'plain'] }, membrane: { label: 'Wing skin', values: ['whole', 'torn'] }, pupil: { label: 'Pupils', values: ['slit', 'round'] }, breath: { label: 'Breath', values: ['fire', 'frost', 'gas', 'none'] } };

registerSpecies({
  id: 'dragon',
  label: 'Dragon',
  about: 'The great worm of the old tales: scales, wings of skin, and a fire in its throat.',
  group: 'tales',
  plan: 'quadruped',
  scale: 4,
  sliders: {
    legs: { label: 'Legs', min: 0.6, max: 1.3 }, trunk: { label: 'Body length', min: 0.75, max: 1.4 }, girth: { label: 'Girth', min: 0.72, max: 1.45 }, waist: { label: 'Belly', min: 0.75, max: 1.25 }, neck: { label: 'Neck length', min: 0.5, max: 1.4 }, tail: { label: 'Tail length', min: 0.5, max: 1.35 },
    head: { label: 'Head', min: 0.8, max: 1.7 }, muzzle: { label: 'Muzzle', min: 0.5, max: 1.4 }, eyes: { label: 'Eyes', min: 0.8, max: 1.7 }, wings: { label: 'Wings', min: 0.5, max: 1.3 }, horns: { label: 'Horns', min: 0, max: 1.7 }, crest: { label: 'Crest', min: 0, max: 1.8 }, claws: { label: 'Feet and claws', min: 0.75, max: 1.4 },
  },
  options: FORMS,
  patterns: ['plain', 'banded', 'dappled', 'blotched', 'flamed', 'eyed', 'masked'],
  shapedBy: ['seed'],
  colors: { coat: '#b8392c', back: '#7c1f22', belly: '#e8b565', mark: '#e07a34', web: '#d4623c', frill: '#e07a34', crest: '#5a1a1f', mane: '#d9a441', claw: '#2e2622', horn: '#e0cda2', eyes: '#f7c23c', mouth: '#5b1d22', tongue: '#d0606a', line: '#3a1213', fire: '#e65a00', fireMid: '#ffae00', fireCore: '#fff0a0' },
  channels: { crest: { kind: 'leather', color: 'crest' }, claw: { kind: 'leather', color: 'claw' }, horn: { kind: 'leather', color: 'horn' }, tongue: { kind: 'skin', color: 'tongue' }, whisker: { kind: 'leather', color: 'crest' }, fire: { kind: 'glow', color: 'fire' }, fireMid: { kind: 'glow', color: 'fireMid' }, fireCore: { kind: 'glow', color: 'fireCore' } },
  breeds: {
    fire: { label: 'Fire dragon', about: 'Red as a forge and as hot: swept horns, a breast like a ship and the oldest temper in the book.', pattern: 'flamed' },
    forest: { label: 'Forest dragon', about: 'Leaves for a crest and a frill, moss on its back; it stands among trees and is one more of them.', body: { neck: 1.05, girth: 0.92, muzzle: 0.95, legs: 1.02, crest: 1.15 }, options: { skull: 'narrow', horns: 'antlers', crest: 'leaves', frill: 'leaves', tailEnd: 'leaf', breath: 'gas' }, pattern: 'blotched', colors: { coat: '#6f8f3e', back: '#3d5a2b', belly: '#d9cf8e', mark: '#8fae4c', web: '#a7a24a', frill: '#b8c25a', crest: '#4f7a2f', horn: '#8a6a45', claw: '#3b2c1e', eyes: '#f0b13a', line: '#1f2c17', mouth: '#5a2a2c', fire: '#4f8f1c', fireMid: '#a4cc24', fireCore: '#eaf78a' } },
    frost: { label: 'Frost dragon', about: 'Pale as a glacier, with ice for a crest; its breath is a snowstorm.', body: { neck: 1.12, girth: 0.95, trunk: 1.05, tail: 1.05, crest: 1.25, muzzle: 1.05 }, options: { horns: 'crown', crest: 'ice', frill: 'spikes', tailEnd: 'ice', breath: 'frost' }, pattern: 'dappled', colors: { coat: '#c4d8e4', back: '#7fa6c2', belly: '#f3f4ee', mark: '#eef6f8', web: '#9cc3da', frill: '#b8dcea', crest: '#d9f1f6', horn: '#e8f4f4', claw: '#4b6274', eyes: '#4fc3e8', line: '#2d4358', mouth: '#4a5c80', tongue: '#8fa3d0', fire: '#4ba6e0', fireMid: '#a4def6', fireCore: '#ffffff' } },
    storm: { label: 'Storm dragon', about: 'Dark as a thunderhead, all horn and wing, and seldom lower than the clouds.', body: { legs: 1.06, girth: 0.86, waist: 0.86, neck: 1.1, tail: 1.12, wings: 1.22, horns: 1.15, muzzle: 1.15, head: 1 }, options: { skull: 'narrow', horns: 'long', crest: 'spikes', frill: 'spikes', tailEnd: 'spikes' }, pattern: 'banded', colors: { coat: '#4a4f6b', back: '#262a40', belly: '#a9a7b8', mark: '#6d78a8', web: '#5d5a86', frill: '#7a78b0', crest: '#1f2234', horn: '#bfb9c9', claw: '#1a1a22', eyes: '#d7f04a', line: '#12131f', mouth: '#3c2440', tongue: '#a35c86', fire: '#6238e0', fireMid: '#a79cff', fireCore: '#ffffff' } },
    wyvern: { label: 'Wyvern', about: 'Two legs, and wings for arms: on the ground it goes on its knuckles, in the air nothing is quicker.', size: 0.8, body: { neck: 0.95, girth: 0.88, tail: 1.08, wings: 1.05, horns: 0.85, legs: 1.0 }, options: { form: 'wyvern', horns: 'curled', crest: 'spikes', frill: 'fins', tailEnd: 'spade' }, pattern: 'banded', gaits: { trot: { flex: [40, 22], lift: [0.2, 0.2] }, canter: { flex: [30, 30], lift: [0.2, 0.24], stride: 2.3 }, gallop: { flex: [16, 40], lift: [0.2, 0.32], stride: 3.1, ahead: [-0.06, 0.1] } }, colors: { coat: '#c08a3e', back: '#7a4a24', belly: '#f0dcae', mark: '#8c5426', web: '#d9a05a', frill: '#c4502c', crest: '#5a3018', horn: '#d8c6a4', claw: '#2c2019', eyes: '#e8452c', line: '#38200f' } },
    eastern: { label: 'Eastern dragon', about: 'Long as a river and as old: whiskers, a mane and four short legs, and it needs no wings to fly.', body: { legs: 0.95, head: 1.12, girth: 0.95, horns: 1.05 }, options: { form: 'eastern', skull: 'long', horns: 'antlers', crest: 'mane', frill: 'ears', tailEnd: 'tuft', breath: 'fire' }, pattern: 'plain', manner: { low: true }, clips: LONG, colors: { coat: '#2f8a78', back: '#1c5a5c', belly: '#f0d48a', mark: '#58b394', web: '#58b394', frill: '#58b394', crest: '#d8482c', horn: '#c9a25e', claw: '#f0e2bc', eyes: '#f2b632', line: '#0f2f33', mouth: '#8a2f2c' } },
    swamp: { label: 'Swamp dragon', about: 'Squat, blunt and warty, with a sail on its back; it waits in the reeds with its eyes out of the water.', size: 0.85, body: { legs: 0.7, girth: 1.32, neck: 0.62, head: 1.22, muzzle: 0.9, wings: 0.78, tail: 0.85, eyes: 1.15, claws: 1.2, trunk: 1.05 }, options: { skull: 'blunt', horns: 'stub', crest: 'sail', frill: 'fins', tailEnd: 'fin', breath: 'gas', membrane: 'torn' }, manner: { low: true }, pattern: 'blotched', colors: { coat: '#7b8450', back: '#4a5636', belly: '#d8cb98', mark: '#5b6a3c', web: '#a4825a', frill: '#c98a4a', crest: '#3f4a30', horn: '#b0a07a', claw: '#3a3626', eyes: '#f08a2c', line: '#23291a', mouth: '#7a3a44', tongue: '#c77a84', fire: '#66801c', fireMid: '#b4c234', fireCore: '#eef58c' } },
    bone: { label: 'Bone dragon', about: 'Pale, gaunt and very old, with holes in its wings; nobody remembers what it guards.', body: { girth: 0.74, waist: 0.76, neck: 1.18, tail: 1.1, head: 1.04, horns: 1.25, legs: 1.08, wings: 1.1, crest: 0.9, claws: 1.15, muzzle: 1.1 }, options: { skull: 'gaunt', horns: 'curled', crest: 'spikes', frill: 'spikes', tailEnd: 'spikes', membrane: 'torn' }, pattern: 'plain', colors: { coat: '#cfc4a6', back: '#a3967a', belly: '#eee6cf', mark: '#8d8168', web: '#8b7768', frill: '#8b7768', crest: '#ece4cc', horn: '#8c7c62', claw: '#3a3128', eyes: '#74e0b0', line: '#3f3627', mouth: '#4a2c2a', tongue: '#8d5a5a', fire: '#169a6c', fireMid: '#6fe0a4', fireCore: '#eafff0' } },
    hatchling: { label: 'Hatchling', about: 'A week out of the egg: all head, feet and belly, and it sets fire to its own straw.', size: 0.14, body: { legs: 0.72, girth: 1.14, neck: 0.52, head: 1.7, muzzle: 0.58, wings: 0.58, tail: 0.56, trunk: 0.8, eyes: 1.5, horns: 0.9, crest: 0.62, claws: 1.1 }, options: { skull: 'round', horns: 'stub', crest: 'plates', frill: 'fins', tailEnd: 'spade', pupil: 'round' }, manner: { low: true, tempo: 1.1, wag: 12, wagRate: 0.9 }, pattern: 'dappled', colors: { coat: '#6fae9a', back: '#3f7f7c', belly: '#f6dfae', mark: '#a8d8b4', web: '#f0a56a', frill: '#f0a56a', crest: '#e0703c', horn: '#f0e2c4', claw: '#5a4a3e', eyes: '#e8842c', line: '#1f3f42', mouth: '#a24450', tongue: '#ef8d92' } },
  },
  jawOpen: GAPE,
  skeleton,
  flesh,
  fur: null,
  paint,
  parts,
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.05 && y > k.j('Head')[1] - 0.1 ? 1.7 : 1),
  clips: CLIPS,
  wear: GEAR,
  manner: { neck: 0, tail: 0, wag: 5, wagRate: 0.3, tempo: 0.9, graze: 68 },
  // (long toes: a heel that comes up high would drive the claws into the ground)
  gaits: { walk: { stride: 1.38, carry: -0.03, tip: 12, curl: 26 }, trot: { stride: 1.95, carry: -0.06, tip: 13, curl: 34 }, canter: { stride: 2.6, carry: -0.07, tip: 14, curl: 34 }, gallop: { stride: 3.9, carry: -0.09, tip: 15, curl: 38 }, slink: { time: 0.75, tip: 11, curl: 28 }, stalk: { tip: 8, curl: 22 } },
});
