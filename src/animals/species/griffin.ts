import { fights } from '../clips/fight';
import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { addGrid, sweep } from '../../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../../core/math';
import { ball, box, facing, lathe } from '../../core/prims';
import { barb, feather, scales, scallops, tufts } from '../birds';
import { carried, HUNTING, lie, QUADRUPED, sit } from '../clips/quadruped';
import { aloft, BEAT, beast, beat, between, blade, clip, feathered, FLIGHT, folded, gem, HIGH, hoop, laid, limbs, neckWay, rigOf, round, SHOWS, slung, stud, tailAt, upon, WINGED, WingPlan, wingBones, wings } from '../fabled';
import type { Flesh } from '../flesh';
import { curve, Kit, RingPoint, v3 } from '../kit';
import { cloud, edge, noise, patches, RGB, Spot, spots, stripes, strokes } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import { QuadJoints, shaped, Skel, V3, YZ } from '../skel';
import { AnimalClip, ChannelLook, ClipContext, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

const DEG = Math.PI / 180, V = (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z);
/** How far the mouth is open as it is modelled. */
const GAPE = 8;

// ---- its build -------------------------------------------------------------------------------------------------------------------------------------
/** A lion's body under an eagle's proud neck, 0.58 at the withers. */
const LION: QuadJoints = {
  body: [0.5, -0.02], loin: [0.5, -0.155], hips: [0.485, -0.27], chest: [0.52, 0.1],
  neck: [[0.578, 0.19], [0.638, 0.238], [0.694, 0.268], [0.744, 0.292]], head: [0.79, 0.326], jaw: [0.778, 0.348],
  tail: [[0.475, -0.345], [0.44, -0.42], [0.375, -0.47], [0.3, -0.5], [0.225, -0.525], [0.16, -0.57], [0.125, -0.64], [0.13, -0.715], [0.165, -0.775]],
  fore: { x: 0.098, foot: 0.115, blade: [0.575, 0.1], shoulder: [0.465, 0.17], elbow: [0.325, 0.1], wrist: [0.15, 0.135], ball: [0.04, 0.17] },
  hind: { x: 0.095, foot: 0.112, hip: [0.46, -0.275], knee: [0.3, -0.185], hock: [0.155, -0.33], ball: [0.035, -0.265] },
};
/** Legs that end in a hoof: straighter, on a long cannon bone. */
const HOOF_FORE: QuadJoints['fore'] = { x: 0.088, foot: 0.084, blade: [0.575, 0.1], shoulder: [0.465, 0.17], elbow: [0.35, 0.105], wrist: [0.2, 0.135], ball: [0.066, 0.13] };
const HOOF_HIND: QuadJoints['hind'] = { x: 0.092, foot: 0.09, hip: [0.46, -0.275], knee: [0.325, -0.19], hock: [0.212, -0.342], ball: [0.068, -0.322] };
const TAILS: Record<string, YZ[]> = {
  horse: [[0.485, -0.345], [0.475, -0.41], [0.42, -0.455], [0.35, -0.475], [0.28, -0.485], [0.21, -0.49], [0.15, -0.495], [0.095, -0.5], [0.05, -0.505]],
  train: [[0.475, -0.345], [0.462, -0.42], [0.42, -0.53], [0.36, -0.65], [0.3, -0.78], [0.24, -0.92], [0.185, -1.06], [0.14, -1.2], [0.11, -1.34]],
};
type Head = 'eagle' | 'lion' | 'cat' | 'horse';
/** The horse's head hangs forward and down: its places are given along it (`a`, from the poll to the lips) and off it (`b`, to the forehead). */
const HANG = 38, headAt = (x: number, b: number, a: number): V3 => [x, b * Math.cos(HANG * DEG) - a * Math.sin(HANG * DEG), b * Math.sin(HANG * DEG) + a * Math.cos(HANG * DEG)];
const EYES: Record<Head, V3> = { eagle: [0.044, 0.05, 0.07], lion: [0.036, 0.05, 0.086], cat: [0.033, 0.045, 0.076], horse: headAt(0.045, 0.026, 0.1) };
const EARS: Record<Head, V3[]> = {
  eagle: [[0.034, 0.082, 0.028], [0.05, 0.115, 0.004], [0.066, 0.165, -0.04]],
  lion: [[0.05, 0.078, 0.022], [0.064, 0.1, 0.016], [0.078, 0.126, 0.008]],
  cat: [[0.036, 0.074, 0.03], [0.05, 0.115, 0.022], [0.058, 0.168, 0.01]],
  horse: [headAt(0.026, 0.048, 0.0), headAt(0.037, 0.082, -0.016), headAt(0.034, 0.135, -0.04)],
};
interface Shape { J: QuadJoints; hs: number; g: number; head: Head; plumed: boolean; talons: boolean; hoofed: [boolean, boolean] }
const SHAPES = new WeakMap<Traits, Shape>();
function shapeOf(t: Traits): Shape {
  const had = SHAPES.get(t);
  if (had) return had;
  const b = t.body, head = t.options.head as Head, fore = t.options.fore, hind = t.options.hind, hs = 1.26 * b.head * (1 + 0.16 * t.toon), [hy, hz] = LION.head, H = ([x, y, z]: V3): V3 => [x, hy + y, hz + z];
  const base: QuadJoints = { ...LION, tail: TAILS[t.options.tail] ?? LION.tail, fore: fore === 'hooves' ? HOOF_FORE : LION.fore, hind: hind === 'hooves' ? HOOF_HIND : LION.hind, eye: H(EYES[head]), ear: EARS[head].map(H) };
  const J = shaped(base, { legs: b.legs, trunk: b.trunk, neck: b.neck, tail: b.tail, head: hs, wide: 0.4 + 0.6 * b.girth });
  // (a tail that would go into the ground lies along it)
  J.tail = J.tail.map(([y, z]) => [y < 0.075 ? 0.03 + 0.045 * Math.exp((y - 0.075) / 0.045) : y, z]);
  const out: Shape = { J, hs, g: b.girth, head, plumed: head === 'eagle', talons: fore === 'talons', hoofed: [fore === 'hooves', hind === 'hooves'] };
  SHAPES.set(t, out);
  return out;
}
/** The folded wing of an eagle: the arm back, the forearm forward, the hand back again, the long feathers along the flank. */
function wingPlan(t: Traits, S: Shape): WingPlan {
  const w = t.body.wings, [cy, cz] = S.J.chest, g = S.g, sh: V3 = [0.09 * g, cy + 0.045 * g, cz - 0.012], at = (x: number, y: number, z: number): V3 => [0.09 * g + x * (0.5 + 0.5 * w) + 0.03 * g, sh[1] + y * w, sh[2] + z * w];
  return {
    shoulder: sh, elbow: at(0.03, 0.022, -0.165), wrist: at(0.05, 0.085, 0.03), tip: at(0.048, -0.005, -0.135), open: [-12, 26, 6],
    rays: [
      { from: 3, rest: [-74], open: [-4], len: [0.5 * w] },
      { from: 2.5, rest: [-76], open: [-32], len: [0.52 * w] },
      { from: 2, rest: [-78], open: [-62], len: [0.4 * w] },
      { from: 1, rest: [-82], open: [-84], len: [0.3 * w] },
      { from: 0, rest: [-88], open: [-94], len: [0.22 * w] },
    ],
    beat: { up: 50, down: 36, fold: 0.6 },
  };
}
function skeleton(t: Traits): Skel {
  const S = shapeOf(t), s = beast(S.J), { ball: [y, z], foot = S.J.fore.x } = S.J.fore;
  if (S.talons) s.pair('Talon', 'Paw', [foot, y - 0.004, z + 0.018]).pair('Spur', 'Paw', [foot, y - 0.004, z - 0.016]);
  return wingBones(s, wingPlan(t, S));
}

// ---- the flesh -------------------------------------------------------------------------------------------------------------------------------------
function headFlesh(k: Kit, S: Shape): void {
  const f = k.flesh, hs = S.hs, h = k.local('Head', hs), r = (...v: number[]): V3 => v.map((x) => x * hs) as V3, m = k.b('muzzle'), eye = k.b('eyes');
  if (S.head === 'eagle') {
    f.ball({ part: 'skull', bone: 'Head', at: h(0, 0.042, 0.03), r: r(0.056, 0.05, 0.066), k: 0.03 * hs });
    f.tube({ part: 'skull', bones: ['Head'], k: 0.018 * hs, keys: [{ p: h(0, 0.05, 0.05), r: r(0.045, 0.034, 0.036) }, { p: h(0, 0.042, 0.092), r: r(0.031, 0.024, 0.026) }] });
    f.both(() => {
      f.ball({ part: 'cheek', bone: 'Head', at: h(0.026, 0.022, 0.05), r: r(0.029, 0.034, 0.042), k: 0.018 * hs });
      // the brow is what makes it look so stern
      f.tube({ part: 'brow', bones: ['Head'], k: 0.009 * hs, keys: [{ p: h(0.021, 0.06, 0.1), r: 0.0075 * hs }, { p: h(0.044, 0.071, 0.073), r: r(0.014, 0.0095, 0.011) }, { p: h(0.054, 0.066, 0.036), r: r(0.013, 0.012, 0.012) }] });
      f.dig({ cut: 'socket', at: h(0.05, 0.05, 0.075), r: 0.0165 * hs * eye, k: 0.008 * hs });
    });
    f.tube({ part: 'chin', bones: ['Jaw'], k: 0.016 * hs, keys: [{ p: h(0, 0.004, 0.012), r: r(0.043, 0.026, 0.028) }, { p: h(0, 0.0, 0.066), r: r(0.028, 0.015, 0.017) }] });
    return;
  }
  if (S.head === 'horse') {
    const q = (x: number, b: number, a: number): V3 => { const [u, v, w] = headAt(x, b, a > 0.12 ? 0.12 + (a - 0.12) * (0.4 + 0.6 * m) : a); return h(u, v, w); };
    f.ball({ part: 'skull', bone: 'Head', at: q(0, 0.012, 0.045), r: r(0.048, 0.05, 0.068), k: 0.024 * hs, turn: [HANG, 0, 0] });
    f.tube({ part: 'muzzle', bones: ['Head'], k: 0.02 * hs, e: 2.3, cap: 0.6, keys: [{ p: q(0, 0.016, 0.06), r: r(0.045, 0.042, 0.046) }, { p: q(0, 0.012, 0.13), r: r(0.034, 0.034, 0.034) }, { p: q(0, 0.005, 0.2), r: r(0.029, 0.031, 0.029) }, { p: q(0, 0.002, 0.25), r: r(0.0335, 0.031, 0.027) }] });
    f.tube({ part: 'jaw', bones: ['Jaw'], k: 0.016 * hs, cap: 0.6, keys: [{ p: q(0, -0.034, 0.05), r: r(0.036, 0.036, 0.036) }, { p: q(0, -0.03, 0.13), r: r(0.026, 0.022, 0.024) }, { p: q(0, -0.026, 0.205), r: r(0.02, 0.014, 0.015) }, { p: q(0, -0.023, 0.24), r: r(0.022, 0.014, 0.015) }] });
    f.both(() => {
      f.ball({ part: 'cheek', bone: 'Head', at: q(0.024, -0.026, 0.066), r: r(0.022, 0.044, 0.046), k: 0.014 * hs, turn: [HANG, 0, 0] });
      f.tube({ part: 'brow', bones: ['Head'], k: 0.01 * hs, keys: [{ p: q(0.034, 0.038, 0.125), r: 0.006 * hs }, { p: q(0.045, 0.042, 0.098), r: 0.0095 * hs }, { p: q(0.043, 0.036, 0.07), r: 0.011 * hs }] });
      f.dig({ cut: 'socket', at: q(0.05, 0.026, 0.101), r: 0.014 * hs * eye, k: 0.008 * hs });
      f.dig({ cut: 'nostril', at: q(0.027, 0.013, 0.252), r: r(0.0045, 0.008, 0.007), k: 0.004 * hs, turn: [HANG - 20, 25, 0] });
    });
    f.mouth({ corner: q(0, -0.013, 0.185), tip: q(0, -0.015, 0.3), open: GAPE, gap: 0.0045 * hs, k: 0.004 });
    f.dig({ cut: 'mouth', at: q(0, -0.013, 0.215), r: r(0.018, 0.009, 0.034), k: 0.004, turn: [HANG, 0, 0] });
    return;
  }
  const cat = S.head === 'cat', L = snout(k.traits), w = cat ? 0.84 : 1;
  f.ball({ part: 'skull', bone: 'Head', at: h(0, 0.036, 0.034), r: r(0.064 * w, cat ? 0.05 : 0.054, 0.066), k: 0.025 * hs });
  f.tube({ part: 'muzzle', bones: ['Head'], k: 0.017 * hs, e: 2.4, cap: 0.6, keys: [{ p: h(0, 0.03, 0.062), r: r(0.042 * w, 0.034, 0.036) }, { p: h(0, 0.02, lerp(0.07, L, 0.5)), r: r(0.036 * w, 0.029, 0.026) }, { p: h(0, 0.01, L - 0.014), r: r(0.031 * w, cat ? 0.019 : 0.026, 0.021) }] });
  f.tube({ part: 'jaw', bones: ['Jaw'], k: 0.013 * hs, e: 2.3, cap: 0.6, keys: [{ p: h(0, -0.016, 0.03), r: r(0.046 * w, 0.024, 0.026) }, { p: h(0, -0.024, lerp(0.07, L, 0.4)), r: r(0.033 * w, 0.016, 0.017) }, { p: h(0, -0.022, L - 0.024), r: r(0.022 * w, 0.0135, 0.0145) }] });
  f.both(() => {
    f.ball({ part: 'cheek', bone: 'Head', at: h(0.041 * w, 0.012, 0.042), r: r(0.027, 0.036, 0.04), k: 0.02 * hs });
    f.ball({ part: 'muzzle', bone: 'Head', at: h(0.0155 * w, 0.003, L - 0.017), r: r(0.0195 * w, cat ? 0.013 : 0.0175, 0.02), k: 0.008 * hs });
    f.tube({ part: 'brow', bones: ['Head'], k: 0.01 * hs, keys: [{ p: h(0.014 * w, 0.058, 0.096), r: 0.008 * hs }, { p: h(0.037 * w, 0.071, 0.082), r: r(0.012, 0.0085, 0.01) }, { p: h(0.054 * w, 0.064, 0.055), r: 0.009 * hs }] });
    f.dig({ cut: 'socket', at: h((cat ? 0.036 : 0.039), cat ? 0.046 : 0.051, cat ? 0.082 : 0.092), r: 0.0145 * hs * eye, k: 0.008 * hs });
  });
  f.mouth({ corner: h(0, -0.006, 0.064), tip: h(0, -0.0105, L + 0.02), open: GAPE, gap: 0.0045 * hs, sag: -0.003 * hs, k: 0.004 });
  f.dig({ cut: 'mouth', at: h(0, -0.009, (0.06 + L - 0.02) / 2), r: r(0.026 * w, 0.0125, (L - 0.075) / 2), k: 0.004 });
}
/** How far ahead of the skull's joint a cat's nose is. */
const snout = (t: Traits): number => 0.07 + (t.options.head === 'cat' ? 0.05 : 0.082) * t.body.muzzle;

interface Feet { fore: V3[]; hind: V3[]; spur: V3 | null }
const FEET = new WeakMap<Kit, Feet>();
/** A lion's paw: a cushion and four round toes. */
function paw(f: Flesh, [x, y, z]: V3, bone: string, r: number): V3[] {
  const ends: V3[] = [], floor = y - 0.034;
  f.ball({ part: 'paw', bone, at: [x, floor + 0.031 * r, z - 0.01 * r], r: [0.042 * r, 0.031 * r, 0.046 * r], k: 0.016 });
  for (const [i, a, l, s] of [[-1, -24, 0.044, 0.94], [-1, -8, 0.056, 1], [1, 8, 0.056, 1], [1, 24, 0.045, 0.94]] as const) {
    const q = a * DEG, w = 0.0168 * r * s, px = x + (Math.sin(q) * l + 0.006 * i) * r, pz = z + Math.cos(q) * l * r;
    f.ball({ part: 'paw', bone, at: [px, floor + w * 1.02, pz], r: [w * 0.94, w, w * 1.35], k: 0.006, turn: [0, a, 0] });
    ends.push([px, floor + w * 1.0, pz + w * 1.05]);
  }
  return ends;
}
/** An eagle's foot: long knuckled toes, three ahead and one behind, that shut on their own bones. */
function talon(f: Flesh, [x, y, z]: V3, r: number): { ends: V3[]; spur: V3 } {
  const ends: V3[] = [], floor = y - 0.04, toe = (a: number, l: number, w: number, bone: string): V3 => {
    const d: [number, number] = [Math.sin(a * DEG), Math.cos(a * DEG)], p = (q: number, up: number): V3 => [x + d[0] * q * r, floor + up * r, z + d[1] * q * r], keys: { p: V3; r: number }[] = [];
    for (const [q, up, g] of [[0.006, 0.04, 1.12], [0.3, 0.036, 0.98], [0.4, 0.034, 1.16], [0.62, 0.024, 0.92], [0.72, 0.021, 1.08], [1, 0.0145, 0.92]] as const) keys.push({ p: p(q < 0.1 ? q : q * l, up), r: w * g * r });
    f.tube({ part: 'toe', bones: ['LeftPaw', bone], k: 0.007, keys });
    return p(l + w * 0.7, 0.0165);
  };
  f.ball({ part: 'toe', bone: 'LeftPaw', at: [x, floor + 0.036 * r, z], r: [0.027 * r, 0.026 * r, 0.029 * r], k: 0.012 });
  for (const [a, l, w] of [[-34, 0.088, 0.0148], [0, 0.108, 0.0158], [32, 0.092, 0.0148]] as const) ends.push(toe(a, l, w, 'LeftTalon'));
  return { ends, spur: toe(184, 0.07, 0.0152, 'LeftSpur') };
}

function flesh(k: Kit): void {
  const S = shapeOf(k.traits), f = k.flesh, { J, g, hs } = S, neck = [...k.skel.roles.neck].reverse(), tail = k.skel.roles.tail, h = k.local('Head', hs), c = 0.35 + 0.65 * g, mane = k.opt('mane') === 'mane' ? k.b('ruff') : 0, thin = lerp(1, hs / 1.12, 0.5), feet: Feet = { fore: [], hind: [], spur: null }, big = k.b('claws') * (0.6 + 0.4 * c), kind = k.opt('tail');
  // (from afar the cells would be too big for a cannon bone: they grow more slowly, and the leg with them)
  f.cell = 0.0132 * Math.pow(clamp(k.detail, 0.2, 1), 0.3);
  const least = (0.66 * f.cell) / Math.min(1, k.detail);
  const [cy, cz] = J.chest, n0 = J.neck[0], horse = S.head === 'horse';
  f.tube({ part: 'trunk', bones: ['Neck1', 'Chest', 'Body', 'Loin', 'Hips', 'Tail1'], k: 0.01, keys: [
    { p: [0, n0[0] - 0.035, n0[1] + 0.012], r: [0.08 * g, 0.08 * g, 0.085 * g] },
    { p: [0, cy - 0.028, cz + 0.03], r: [0.128 * g, 0.108 * g, 0.15 * g] },
    { p: [0, cy - 0.034, cz - 0.05], r: [0.132 * g, 0.108 * g, 0.148 * g] },
    { p: [0, J.body[0] - 0.02, J.body[1] - 0.03], r: [0.122 * g, 0.1 * g, 0.128 * g] },
    { p: [0, J.loin[0] - 0.012, J.loin[1]], r: [0.105 * g, 0.092 * g, 0.1 * g] },
    { p: [0, J.hips[0] - 0.012, J.hips[1]], r: [0.1 * g, 0.092 * g, 0.092 * g] },
    { p: [0, J.tail[0][0] - 0.004, J.tail[0][1] + 0.004], r: [0.055 * g, 0.052 * g, 0.06 * g] },
  ] });
  // (the neck: as deep as broad, so that it does not matter to the paint which side of a steep one is its upper)
  const e = horse ? 1.12 : 1, N = J.neck.map(([y, z], i): { p: V3; r: V3 } => { const q = [0.098 * g, 0.076 * lerp(1, g, 0.7), 0.062 * lerp(1, g, 0.5) * thin, 0.055 * thin][i] * (1 + 0.3 * mane * [0.5, 1, 1, 0.8][i]), d = q * e * [1.12, 1.12, 1.06, 1][i]; return { p: [0, y - [0.022, 0.012, 0.004, 0][i], z + [0.0, 0.0, 0, 0][i]], r: [q, d, d] }; });
  f.tube({ part: 'neck', bones: ['Head', ...neck, 'Chest'], k: 0.012, keys: [{ p: horse ? h(0, 0.0, 0.028) : h(0, 0.022, 0.012), r: [0.046 * hs, 0.047 * hs, 0.047 * hs] }, ...[...N].reverse(), { p: [0, cy - 0.03, cz + 0.045], r: [0.12 * g, 0.125 * g, 0.125 * g] }] });
  // the breast stands out before the legs
  f.ball({ part: 'breast', at: [0, cy - 0.045 * g, cz + 0.088], r: [0.098 * g, 0.108 * g, 0.082 * g], k: 0.05 });
  const dock = kind === 'horse' || kind === 'train' ? 0.85 : 1;
  f.limb('tail', 0.014, () => f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.01, keys: [{ p: [0, J.hips[0] - 0.004, J.hips[1] - 0.02], r: 0.055 * g }, ...J.tail.map(([y, z], i): { p: V3; r: number } => ({ p: [0, y, z], r: dock * lerp(0.031 * Math.sqrt(g), kind === 'train' ? 0.02 : 0.0125, Math.pow(i / (J.tail.length - 1), 0.7)) }))] }));
  headFlesh(k, S);
  f.both(() => {
    f.ball({ part: 'trunk', at: [0.062 * g, cy + 0.02 * g, cz - 0.01], r: [0.058 * g, 0.056 * g, 0.092], k: 0.04 });
    const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j)), mix = (a: V3, b: V3, v: number, dz = 0): V3 => [lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v) + dz];
    f.limb('fore', 0.04, () => {
      const top = [{ p: [sh[0] * 0.72, sh[1] + 0.085, sh[2] - 0.05] as V3, r: [0.044 * g, 0.075 * c] as [number, number] }, { p: [sh[0], sh[1] + 0.01, sh[2] - 0.018] as V3, r: [0.053 * c, 0.07 * c] as [number, number] }, { p: mix(sh, el, 0.55), r: [0.047 * c, 0.058 * c] as [number, number] }];
      const [ax, ay, az] = ba, low: { p: V3; r: [number, number] }[] = S.talons
        // trousers of feathers over a scaly shank
        ? [{ p: [el[0], el[1] - 0.004, el[2] + 0.008], r: [0.043 * c, 0.05 * c] }, { p: mix(el, wr, 0.38, 0.004), r: [0.036 * c, 0.04 * c] }, { p: mix(el, wr, 0.62), r: [0.025 * c, 0.026 * c] }, { p: wr, r: [0.0225 * c, 0.0225 * c] }, { p: mix(wr, ba, 0.55), r: [0.0205 * c, 0.0205 * c] }, { p: [ax, ay + 0.006, az - 0.004], r: [0.023 * c, 0.023 * c] }]
        : S.hoofed[0]
          ? [{ p: [el[0], el[1] - 0.004, el[2] + 0.008], r: [0.039 * c, 0.046 * c] }, { p: mix(el, wr, 0.4, 0.004), r: [0.032 * c, 0.036 * c] }, { p: mix(el, wr, 0.82), r: [0.0225 * c, 0.024 * c] }, { p: wr, r: [0.0255 * c, 0.027 * c] }, { p: mix(wr, ba, 0.45), r: [0.017 * c, 0.0195 * c] }, { p: ba, r: [0.022 * c, 0.024 * c] }, { p: [ax, ay * 0.62, az + 0.02], r: [0.0205 * c, 0.021 * c] }, { p: [ax, 0.018, az + 0.026], r: [0.018 * c, 0.02 * c] }]
          : [{ p: [el[0], el[1] - 0.004, el[2] + 0.008], r: [0.04 * c, 0.046 * c] }, { p: mix(el, wr, 0.35, 0.004), r: [0.039 * c, 0.042 * c] }, { p: mix(el, wr, 0.82), r: [0.031 * c, 0.031 * c] }, { p: wr, r: [0.0315 * c, 0.0315 * c] }, { p: [ax, ay + 0.024, az - 0.018], r: [0.034 * c, 0.03 * c] }];
      f.tube({ part: 'foreleg', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], side: [1, 0, 0], k: 0.018, keys: [...top, ...low.map((q) => ({ p: q.p, r: q.r.map((v) => Math.max(v, least)) as [number, number] }))] });
      if (S.talons) { const t = talon(f, ba, big); feet.fore = t.ends; feet.spur = t.spur; } else if (!S.hoofed[0]) feet.fore = paw(f, ba, 'LeftPaw', big);
    });
    f.limb('hind', 0.045, () => {
      const [ax, ay, az] = bt, hoof = S.hoofed[1];
      f.tube({ part: 'hindleg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.018, keys: [
        { p: [hp[0] * 0.72, hp[1] + 0.028, hp[2] + 0.006], r: [0.06 * c, 0.088 * c] },
        { p: mix(hp, kn, 0.45, -0.014), r: [0.058 * c, 0.08 * c] },
        { p: [kn[0] + 0.004, kn[1], kn[2] - 0.018], r: [0.044 * c, 0.052 * c] },
        { p: mix(kn, ho, 0.45), r: [0.033 * c, 0.042 * c] },
        { p: [ho[0], ho[1] + 0.012, ho[2] + 0.006], r: hoof ? [0.024 * c, 0.031 * c] : [0.0265 * c, 0.031 * c] },
        ...(hoof ? [{ p: mix(ho, bt, 0.5), r: [0.0175 * c, 0.021 * c] }, { p: bt, r: [0.0225 * c, 0.0245 * c] }, { p: [ax, ay * 0.62, az + 0.02], r: [0.021 * c, 0.0215 * c] }, { p: [ax, 0.018, az + 0.026], r: [0.018 * c, 0.02 * c] }] : [{ p: mix(ho, bt, 0.55), r: [0.0275 * c, 0.027 * c] }, { p: [ax, ay + 0.022, az - 0.014], r: [0.032 * c, 0.028 * c] }]) as { p: V3; r: [number, number] }[],
      ].map((q) => ({ p: q.p as V3, r: q.r.map((v) => Math.max(v, least)) as [number, number] })) });
      if (!hoof) feet.hind = paw(f, bt, 'LeftToe', big);
    });
    f.crease([[sh[0] + 0.02, sh[1] + 0.07, sh[2] - 0.095], [sh[0] + 0.045 * c, sh[1], sh[2] - 0.075], [el[0] + 0.03, el[1] + 0.05, el[2] - 0.045]], 0.013, 0.007 * clamp(1 - 9 * (g / Math.sqrt(k.b('trunk')) - 1.06), 0, 1));
    // (on a short fat one this line lies on the belly and would be a slit in it)
    const lean = clamp(1 - 9 * (g / Math.sqrt(k.b('trunk')) - 1.06), 0, 1);
    f.crease([[hp[0] + 0.01, hp[1] + 0.05, hp[2] + 0.088], [hp[0] + 0.04 * c, hp[1] - 0.045, hp[2] + 0.095], [kn[0] + 0.034 * c, kn[1] + 0.03, kn[2] + 0.022]], 0.013, 0.007 * lean);
    f.crease([[hp[0] + 0.05 * c, hp[1] - 0.03, hp[2] - 0.06], [kn[0] + 0.05 * c, kn[1] + 0.05, kn[2] - 0.075], [kn[0] + 0.036 * c, kn[1] - 0.03, kn[2] - 0.075]], 0.012, 0.005);
  });
  FEET.set(k, feet);
  f.finer('y', -0.01, 0.06, 1.45);
  f.finer('y', h(0, -0.05, 0)[1], h(0, 0.1, 0)[1], 1.6);
  f.finer('z', h(0, 0, 0.0)[2], h(0, 0, 0.17)[2], 1.6);
}

// ---- the coat ----------------------------------------------------------------------------------------------------------------------------------------
/** How far a place of the trunk is feathered, 1 on the breast and the shoulders, 0 behind them, with a ragged edge between. */
const plumedAt = (S: Shape, x: number, y: number, z: number): number => { const [cy, cz] = S.J.chest; return smoothstep(-0.02, 0.05, z - (cz - 0.045) - 0.12 * (y - cy) + 0.05 * (noise(x, y, z, 0.05, 9) - 0.5)); };

const pied = (p: Spot, t: Traits): number => patches(p, 0.13, 0.48, t.seed + 2, 0.014);
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const S = shapeOf(t), { J, hs } = S, b = barb(p), wild = cloud(p.x, p.y, p.z, 0.16, 2), pat = t.pattern;
  if (b) return quill(p, b, c, t, S);
  if (p.on === 'lid') { p.set(S.plumed ? c.beak : c.coat).tone(0.9); return; }
  if (p.on === 'earIn') { p.set(c.belly).mix(c.nose, 0.35); return; }
  if (p.on === 'ear') { p.set(c.coat).mix(c.back, 0.4); return; }
  if (p.on === 'mane1' || p.on === 'mane2' || p.on === 'mane3') { p.set(c.mane).mix(c.back, p.on === 'mane3' ? 0.5 : 0).tone(p.on === 'mane1' ? 1.12 : p.on === 'mane2' ? 0.95 : 0.8); return; }
  if (p.on === 'tuft') { p.set(c.tuft); return; }
  const [hy, hz] = J.head, x = Math.abs(p.x) / hs, y = (p.y - hy) / hs, z = (p.z - hz) / hs, face = p.part === 'skull' || p.part === 'cheek' || p.part === 'brow' || p.part === 'chin' || p.part === 'muzzle' || p.part === 'jaw';
  // scales on an eagle's shanks and toes
  if (S.talons && (p.part === 'toe' || (p.part === 'foreleg' && p.y < J.fore.elbow[0] - 0.42 * (J.fore.elbow[0] - J.fore.wrist[0])))) { scales(p, c.legs, c.line, 0.0155); if (p.part !== 'toe') p.mix(c.back, 0.35 * smoothstep(J.fore.wrist[0], J.fore.elbow[0], p.y)); return; }
  if (S.plumed && (face || p.part === 'neck' || p.part === 'breast')) {
    // under the feathers, and small ones drawn on the face
    p.set(c.hood).mix(c.plume, face ? 0 : smoothstep(0.1, 0.75, p.part === 'neck' ? p.s : 1));
    const [rim, id] = scallops(p, face ? 0.021 * hs : 0.035, face ? 11 : 9, 3);
    p.tone(0.93 + 0.14 * id).mix(c.plume, (face ? 0.42 : 0.6) * rim);
    if (face) {
      // the bare skin before the eye, a dark line back from it
      const [ex, ey, ez] = EYES.eagle, d = Math.hypot((y - ey + 0.004) * 1.25, (z - ez - 0.012) * 0.8);
      p.mix(c.beak, 0.9 * (1 - edge(d, 0.021, 0.008)) * edge(x, 0.012, 0.01));
      p.mix(c.mark, 0.7 * (1 - edge(Math.abs(y - ey + 0.006 + 0.25 * Math.max(0, ez - z)), 0.0085, 0.006)) * edge(ez - z, 0.012, 0.01) * (1 - edge(ez - z, 0.055, 0.03)));
      void ex;
    }
    return;
  }
  // the fur: dark along the back, pale below
  const over = p.part === 'trunk' || p.part === 'neck' || p.part === 'breast' ? smoothstep(20, 82, p.round) : p.part === 'tail' ? smoothstep(30, 90, p.round) * 0.6 : 0, under = p.part === 'trunk' || p.part === 'breast' ? smoothstep(-28, -72, p.round + 18 * (wild - 0.5)) : p.part === 'neck' ? 0.5 * smoothstep(0, -80, p.round) : 0, limb = p.part === 'hindleg' || p.part === 'foreleg' || p.part === 'paw';
  p.set(c.coat).tone(0.95 + 0.1 * wild).mix(c.back, 0.75 * over).mix(c.belly, under);
  if (limb) p.mix(c.belly, 0.75 * smoothstep(0.004, -0.02, Math.abs(p.x) - (p.z > -0.05 ? J.fore : J.hind).x) * (S.hoofed[1] && p.z < 0 ? 0.3 : 1));
  if (p.part === 'paw') p.mix(c.belly, 0.45);
  if (pat === 'spotted' || pat === 'dappled') { const d = pat === 'dappled', v = spots(p, d ? 0.08 : 0.058, d ? 0.4 : 0.33, t.seed, d ? 0.22 : 0.06); p.mix(d ? c.belly : c.mark, (d ? 0.72 : 0.85) * v * (1 - under) * (face ? 0.3 : 1)); }
  if (pat === 'barred' || pat === 'tabby') p.mix(c.mark, (pat === 'tabby' ? 0.8 : 0.5) * stripes(p, limb || p.part === 'tail' ? p.along : p.z + 0.12 * p.y, limb || p.part === 'tail' ? 0.05 : 0.058, 0.36 * (1 - under), 0.8, t.seed, 0.12) * (face ? 0 : 1));
  if (pat === 'pied') p.mix(c.belly, pied(p, t));
  if (S.hoofed[p.z > 0 ? 0 : 1] && limb) p.mix(c.socks, 1 - edge(p.y + 0.02 * (wild - 0.5), 0.17, 0.02));
  if (S.plumed && (p.part === 'trunk' || p.part === 'foreleg')) p.mix(c.plume, p.part === 'trunk' ? plumedAt(S, p.x, p.y, p.z) : 1);
  if (face) furFace(p, c, t, S, x, y, z);
  const a = strokes(p, 0.05, 0.012, 0.34, 1), l = strokes(p, 0.04, 0.016, 0.2, 7);
  p.mix([1, 0.97, 0.9], 0.18 * l).tone(1 - 0.34 * a);
}
/** A lion's, a cat's, a horse's face. */
function furFace(p: Spot, c: Record<string, RGB>, t: Traits, S: Shape, x: number, y: number, z: number): void {
  if (S.head === 'horse') {
    const a = -y * Math.sin(HANG * DEG) + z * Math.cos(HANG * DEG), m = t.body.muzzle, L = 0.12 + 0.14 * (0.4 + 0.6 * m);
    p.mix(c.nose, 0.8 * edge(a, L - 0.055, 0.05));
    if (t.pattern !== 'plain') p.mix(c.socks, 0.95 * edge(a, 0.06, 0.03) * (1 - edge(x + 0.006 * Math.sin(a * 60), 0.0135 + 0.006 * edge(a, 0.16, 0.05), 0.004)) * edge(y + 0.8 * a, 0.03, 0.02));
    return;
  }
  const L = snout(t), [ex, ey, ez] = EYES[S.head];
  p.mix(c.belly, 0.9 * (p.part === 'jaw' ? 1 : edge(z, L - 0.05, 0.02) * (1 - edge(y, 0.014, 0.01))));
  p.mix(c.belly, 0.55 * (1 - edge(Math.hypot(x - ex, (y - ey - 0.024) * 1.5), 0.016, 0.01)) * edge(z, 0.05, 0.02));
  // the line down beside the nose, the split under it, the lips
  p.mix(c.line, 0.75 * (1 - edge(Math.abs(x - lerp(ex - 0.012, 0.016, clamp((z - ez) / (L - ez), 0, 1))), 0.0035, 0.003)) * edge(z, ez + 0.004, 0.006) * (1 - edge(z, L - 0.02, 0.01)) * edge(y, 0.016, 0.006));
  p.mix(c.line, 0.8 * (1 - edge(x, 0.002, 0.002)) * edge(z, L - 0.012, 0.004) * (1 - edge(y, 0.014, 0.004)));
  if (S.head === 'cat') {
    // lines of paint back from the eye, and three bars on the brow
    p.mix(c.mark, 0.95 * (1 - edge(Math.abs(y - ey - 0.55 * (ez - z)), 0.0048, 0.003)) * edge(ez - z, 0.004, 0.006) * (1 - edge(ez - z, 0.052, 0.01)));
    p.mix(c.mark, 0.85 * (1 - edge(Math.abs(y - 0.014 - 0.28 * (0.06 - z)), 0.0038, 0.003)) * edge(0.066 - z, 0, 0.006) * (1 - edge(0.066 - z, 0.045, 0.01)));
    if (y > 0.07) p.mix(c.mark, 0.85 * (1 - edge(Math.abs(x - 0.013), 0.0035, 0.003)) + 0.85 * (1 - edge(x, 0.003, 0.003)));
  }
}
/** Every kind of feather. */
function quill(p: Spot, b: { kind: string; i: number; v: number; u: number }, c: Record<string, RGB>, t: Traits, S: Shape): void {
  const { kind, i, v, u } = b, pat = t.pattern, shaft = 1 - edge(Math.abs(u), 0.12, 0.08), rim = Math.max(edge(v, 0.88, 0.07), edge(Math.abs(u), 0.8, 0.16)), own = hash(Math.round(i * 997) * 0.37);
  if (kind === 'primary' || kind === 'secondary' || kind === 'tertial') {
    p.set(c.quill).mix(c.wing, kind === 'primary' ? 0.12 : kind === 'secondary' ? 0.3 : 0.7).tone(0.94 + 0.12 * own);
    if (pat === 'barred' || pat === 'spotted') p.mix(c.under, 0.55 * edge(Math.sin(v * 24 + 2 * own), 0.35, 0.3) * (1 - edge(v, 0.86, 0.06)));
    p.mix(c.line, 0.45 * edge(v, 0.86, 0.12)).mix(c.under, 0.3 * edge(-u, 0.35, 0.2) * (1 - v)).mix(c.line, 0.5 * shaft);
    return;
  }
  if (kind === 'covert' || kind === 'lesser' || kind === 'arm') {
    const row = kind === 'covert' ? Math.floor(i) : 3;
    p.set(c.wing).mix(c.quill, kind === 'covert' ? [0.4, 0.15, 0, 0][row] : 0).tone(0.93 + 0.14 * own);
    p.mix(c.tip, (kind === 'arm' ? 0 : 0.75) * rim).mix(c.line, 0.45 * shaft * (1 - rim));
    if (kind === 'arm') p.mix(c.tip, 0.15);
    return;
  }
  if (kind === 'under') { p.set(c.under).tone(0.94 + 0.12 * own).mix(c.wing, 0.35 * rim).mix(c.line, 0.3 * shaft); return; }
  if (kind === 'train' || kind === 'eye') {
    // the peacock's: a heart, a ring of light round it, bronze and green, loose barbs below
    const r = Math.hypot((v - 0.9) * 8.5, u * 0.95), q = Math.hypot((v - 0.915) * 11, u * 1.25);
    p.set(c.wing).mix(c.quill, 0.5 * edge(Math.sin(v * 60), 0.2, 0.5)).mix(c.line, 0.55 * shaft);
    p.mix(c.tip, 1 - edge(r, 0.92, 0.08)).mix(c.eyeB, 1 - edge(r, 0.7, 0.06)).mix(c.eyeA, 1 - edge(q, 0.5, 0.06));
    return;
  }
  if (kind === 'crest') { p.set(c.crest).mix(c.line, 0.4 * shaft).mix(c.eyeA, S.plumed && t.options.tail === 'train' ? edge(v, 0.7, 0.06) : 0); return; }
  if (kind === 'tuft') { p.set(c.hood).mix(c.mark, 0.35 + 0.55 * edge(v, 0.35, 0.3)).mix(c.line, 0.35 * shaft); return; }
  // what lies on the neck, the breast and the legs
  const deep = kind === 'hackle' ? i : 1;
  p.set(c.hood).mix(c.plume, smoothstep(0.12, 0.8, deep)).tone(0.9 + 0.2 * own);
  if (pat === 'barred' && kind !== 'hackle') p.mix(c.mark, 0.75 * edge(Math.sin(v * 13), 0.4, 0.3));
  if (pat === 'pied') p.mix(c.belly, 0.9 * pied(p, t));
  if (pat === 'spotted') p.mix(c.mark, 0.85 * (1 - edge(Math.hypot((v - 0.8) * 2.6, u * 0.8), 0.34, 0.1)));
  p.mix(c.tip, 0.62 * rim).mix(c.mark, 0.5 * shaft * (1 - rim) * edge(v, 0.25, 0.1)).tone(lerp(0.72, 1, smoothstep(0.1, 0.55, v)));
}

// ---- beak, ears, feathers, hair ------------------------------------------------------------------------------------------------------------------------
/** A beak of its own: broad and high at the root, with a cere over it and a hook that comes down over the lower half. Drawn open by GAPE, as the other mouths here are cut. */
function bill(k: Kit, S: Shape): void {
  const hs = S.hs, h = k.local('Head', hs), m = k.b('muzzle'), z0 = 0.068, P = (y: number, z: number): Vector3 => v3(h(0, 0.022 + (y - 0.022) * (0.5 + 0.5 * m), z0 + (z - z0) * m)), line = (p: [number, number][]) => curve(p.map(([y, z]) => P(y, z)));
  const over = line([[0.064, 0.074], [0.0655, 0.096], [0.062, 0.118], [0.048, 0.141], [0.024, 0.155], [-0.004, 0.158], [-0.022, 0.1525]]), lip = line([[0.02, 0.05], [0.0205, 0.082], [0.018, 0.105], [0.0165, 0.122], [0.013, 0.135], [0.0, 0.1465], [-0.0225, 0.152]]), wide = (f: number) => hs * (0.031 - 0.004 * f) * Math.pow(Math.max(0, 1 - Math.pow(f, 2.6)), 0.62) * (0.6 + 0.4 * m);
  const J = v3(k.j('Jaw')), drop = (q: Vector3): Vector3 => q.sub(J).applyAxisAngle(V(1, 0, 0), GAPE * DEG).add(J), lowT = line([[0.013, 0.046], [0.0145, 0.082], [0.012, 0.106], [0.0095, 0.124], [0.0045, 0.1355]]), lowB = line([[-0.014, 0.05], [-0.0125, 0.082], [-0.0085, 0.106], [-0.003, 0.124], [0.0035, 0.1355]]), wLow = (f: number) => hs * 0.0275 * Math.pow(Math.max(0, 1 - Math.pow(f, 2.4)), 0.6) * (0.6 + 0.4 * m);
  const shell = (ch: string, a: number, b: number, n: number, A: (f: number) => Vector3, B: (f: number) => Vector3, w: (f: number) => number, bone: string, fat = 1, open = false, up = 1, pow = 0.72) => {
    const cols = k.n(12), G = new Float32Array((n + 1) * (cols + 1) * 3), H = new Float32Array(G.length), skin = k.on(bone);
    for (let i = 0; i <= n; i++) { const f = lerp(a, b, i / n), lo = A(f), hi = B(f), W = w(f) * fat; for (let j = 0; j <= cols; j++) { const q = (j / cols) * Math.PI, s = Math.pow(Math.sin(q), pow), p = lo.clone().lerp(hi, open ? 0.42 * s : s); p.addScaledVector(lo.clone().sub(hi).normalize(), (1 - fat) * -0.4 * W * s); p.x = Math.sign(Math.cos(q)) * Math.pow(Math.abs(Math.cos(q)), 0.85) * W; if (bone === 'Jaw') drop(p); const o = (i * (cols + 1) + j) * 3; G.set([p.x, p.y, p.z], o); H.set([open ? 0 : Math.cos(q), (open ? -up : up) * (Math.sin(q) + 0.05), 0.12], o); } }
    addGrid(k.sink(ch), n + 1, cols + 1, G, () => skin, { hint: H });
  };
  shell('cere', 0, 0.36, 5, lip, over, wide, 'Head', 1.05);
  shell('beak', 0.26, 0.72, 7, lip, over, wide, 'Head');
  shell('beakTip', 0.72, 1, 7, lip, over, wide, 'Head');
  shell('mouth', 0, 0.94, 9, lip, over, wide, 'Head', 0.96, true);
  shell('beak', 0, 0.7, 6, lowT, lowB, wLow, 'Jaw', 1, false, -1);
  shell('beakTip', 0.7, 1, 4, lowT, lowB, wLow, 'Jaw', 1, false, -1);
  shell('mouth', 0, 0.96, 7, lowT, lowB, wLow, 'Jaw', 0.95, true, -1);
  k.cord('tongue', [drop(P(0.002, 0.05)), drop(P(0.006, 0.08)), drop(P(0.0065, 0.112))], (f) => [0.0035 * hs, lerp(0.013, 0.006, f) * hs], k.on('Jaw'));
  // the corner of the mouth runs back under the eye
  k.sides((s) => {
    k.cord('cere', [v3(h(0.0315 * s, 0.0185, 0.082)), v3(h(0.041 * s, 0.0175, 0.062)), v3(h(0.0485 * s, 0.016, 0.044))], [0.0042 * hs, 0.003 * hs], k.on('Head'));
    k.bead('nostril', P(0.049, 0.094).add(V(s * wide(0.2) * 0.72, 0, 0)), [0.0032 * hs, 0.0042 * hs, 0.0075 * hs], k.on('Head'), { rows: 5, cols: 7, turn: [-25, 0, 0] });
  });
}
function ears(k: Kit, S: Shape): void {
  const kind = k.opt('ears'), l = k.b('ears'), names = k.skel.roles.ears;
  if (kind === 'none' || l < 0.05) return;
  const at = EARS[S.head], h = k.local('Head', S.hs), grow = ([x, y, z]: V3): V3 => h(at[0][0] + (x - at[0][0]) * l, at[0][1] + (y - at[0][1]) * l, at[0][2] + (z - at[0][2]) * l);
  if (kind === 'tufts') {
    // long feathers that stand up at the back of the brow, as an owl's
    k.sides((s, side) => { const skin = k.chain(names.map((n) => side + n)); [[0, 1, 0], [0.012, 0.8, 0.014], [-0.012, 0.74, 0.016], [0.02, 0.55, -0.01]].forEach(([dx, q, dz], i) => { const p = at.map(([x, y, z]) => grow([at[0][0] + (x - at[0][0]) * q + dx, at[0][1] + (y - at[0][1]) * q - 0.012, at[0][2] + (z - at[0][2]) * q + dz])).map(([x, y, z]): V3 => [x * s, y, z]); feather(k, 'tuft', { line: p, out: [0.35 * s, 0.25, 1], wide: 0.0135 * S.hs * (1 - 0.1 * i), tip: 0.7, cup: 0.35, skin: skin(v3(p[1])), i: i / 4, fine: 1 }); }); });
    return;
  }
  const cat = S.head === 'cat', round = kind === 'round' || S.head === 'lion';
  k.ear({ line: at.map(grow), face: S.head === 'horse' ? [0.45, 0.1, 1] : [0.35, 0.1, 1], wide: round ? (v: number) => 0.0285 * S.hs * Math.sqrt(l) * Math.sqrt(Math.max(0.02, 1 - Math.pow(v, 3.2))) : (cat ? 0.03 : 0.0185) * S.hs * Math.sqrt(l), cup: 0.62, thick: 0.006 * S.hs });
}
function hair(k: Kit, S: Shape): void {
  const { J, hs, g } = S, m = k.b('ruff'), h = k.local('Head', hs), kind = k.opt('mane'), [cy, cz] = J.chest, N = [v3([0, ...J.chest]), ...J.neck.map((q) => v3([0, ...q])), v3([0, ...J.head])], down = (y: number): Vector3 => { const c = curve(N), a = clamp((y - cy) / (J.head[0] - cy), 0.02, 0.98); return c(a - 0.02).sub(c(a + 0.02)).normalize(); };
  if (S.plumed && m > 0.05) {
    // the feathers: long and pointed down the neck, broad on the breast, trousers on the forelegs
    const q = 0.75 + 0.25 * m, el = J.fore.elbow[0], wr = J.fore.wrist[0];
    tufts(k, 'hackle', (p) => (p.part !== 'neck' || p.y < J.neck[0][0] - 0.02 ? 0 : (p.z > h(0, 0, 0.012)[2] && p.y > h(0, 0.0, 0)[1] ? 0 : lerp(0.62, 1.1, smoothstep(0.1, 0.8, p.s)))), { gap: 0.0245, len: 0.074 * q, wide: 0.0145, tip: 0.72, rise: 0.17 + 0.12 * (m - 1), way: (p) => down(p.y).add(V(0, 0, p.z < J.neck[1][1] - 0.02 ? -0.35 : 0)), fine: 0 });
    tufts(k, 'hackle', (p) => ((p.part === 'skull' || p.part === 'cheek') && p.z < h(0, 0, 0.035)[2] ? 0.62 : 0), { gap: 0.0165 * hs, len: 0.058 * q, wide: 0.0125, tip: 0.6, rise: 0.12, way: () => [0, -0.55, -1], fine: 0, seed: 3 });
    tufts(k, 'body', (p) => (p.part === 'breast' || p.part === 'trunk' || (p.part === 'neck' && p.y < J.neck[0][0]) ? (p.part === 'breast' ? 1 : plumedAt(S, p.x, p.y, p.z)) * (p.y > cy - 0.15 * g ? 1 : 0.75) : 0), { gap: 0.032, len: 0.085 * q, wide: 0.0215, tip: 0.25, rise: 0.15, way: (p) => [0, -1 + 0.75 * smoothstep(cy - 0.02, cy + 0.07, p.y), -0.45 - 1.0 * smoothstep(cz + 0.12, cz - 0.04, p.z)], fine: 0, seed: 5 });
    tufts(k, 'fluff', (p) => (p.part === 'foreleg' && p.y > lerp(el, wr, 0.42) && p.y < cy + 0.02 ? lerp(0.75, 1, smoothstep(wr, el, p.y)) : 0), { gap: 0.027, len: 0.072 * q, wide: 0.0165, tip: 0.45, rise: 0.17, way: (p) => [0, -1, p.z < J.fore.elbow[1] ? -0.25 : -0.05], fine: 0, seed: 7 });
  }
  if (S.plumed && k.opt('crest') !== 'none') {
    const peak = k.opt('crest') === 'plumes', R = k.on('Head');
    for (let i = 0; i < (peak ? 9 : 7); i++) {
      const f = i / (peak ? 8 : 6), a = (f - 0.5) * 2;
      if (peak) { const p = v3(h(0.012 * a, 0.09, 0.02 - 0.012 * Math.abs(a))), d = V(0.42 * a, 1, -0.55 + 0.25 * Math.abs(a)); feather(k, 'crest', { line: [p, p.clone().addScaledVector(d, 0.06 * hs), p.clone().addScaledVector(d, 0.125 * hs).add(V(0, 0, 0.012))], out: [0.3 * a, 0.2, 1], wide: 0.0145 * hs, stalk: 0.16, tip: 0.15, skin: R, i: f, fine: 1 }); }
      else { const p = v3(h(0.03 * a, 0.083 - 0.012 * Math.abs(a), -0.008 - 0.01 * (i % 2))), d = V(0.36 * a, 0.3 - 0.12 * (i % 2), -1); feather(k, 'crest', { line: [p, p.clone().addScaledVector(d, 0.05 * hs), p.clone().addScaledVector(d, 0.11 * hs).add(V(0, 0.018 * hs, 0))], out: [0.4 * a, 1, 0.3], wide: 0.014 * hs, tip: 0.75, skin: R, i: f, fine: 1 }); }
    }
  }
  if (kind === 'mane' && m > 0.05) {
    const q = Math.sqrt(m), top = J.neck[0][0];
    k.shag((p) => (p.part === 'neck' || (p.part === 'breast' && p.y > cy - 0.09) || (p.part === 'trunk' && p.z > cz + 0.0 && p.y > cy - 0.05) ? 1 : 0), { gap: 0.034, len: 0.125 * q, wide: 0.0265, rise: 0.4, droop: 0.28, way: (p) => { const d = down(p.y); return [Math.sign(p.x) * 0.12, d.y * 1.1, p.y > top ? d.z - 0.55 : d.z - 0.2]; }, on: 'mane2', points: 5, vary: 0.5 });
    // the wreath round the face
    for (let r = 0; r < 2; r++) for (let i = 0; i < 24; i++) { const a = ((i + 0.5 * r) / 24) * TAU, o = v3(h(0, 0.02, r ? 0.02 : -0.002)), d = V(Math.sin(a), Math.cos(a), 0), p = k.flesh.hit(o, d, 0.3); if (p) k.lock(p.addScaledVector(d, -0.012), d.clone().multiplyScalar(0.8).add(V(0, -0.22, r ? -0.42 : -0.75)), { len: (0.085 + 0.045 * Math.max(0, -Math.cos(a)) + 0.02 * hash(i * 3 + r)) * q * hs, wide: 0.021 * hs, thick: 0.42, droop: 0.15, curl: 0.3 * (hash(i * 7 + r) - 0.5), on: r ? 'mane1' : 'mane2', points: 6 }); }
  } else if (kind === 'crest' && m > 0.05) {
    // a horse's: it stands on the ridge of the neck and falls over to the right, some of it between the ears
    const c = curve([...N.slice(1), v3(h(0, 0.03, 0.005))]);
    const side = (f: number, a: number, off: number): Vector3 => { const g = clamp(f, 0, 1), p = c(g), d = c(Math.min(1, g + 0.03)).sub(c(Math.max(0, g - 0.03))).normalize(), up = V(0, d.z, -d.y), way = up.multiplyScalar(Math.cos(a * DEG)).add(V(-Math.sin(a * DEG), 0, 0)); return (k.flesh.hit(p, way, 0.3) ?? p).addScaledVector(way, off); };
    for (let r = 0; r < 2; r++) for (let i = 0; i < 24; i++) {
      const f = 0.03 + (0.95 * (i + 0.5 * r)) / 24, len = (0.8 + 0.4 * hash(i * 3.3 + r)) * m * (r ? 0.72 : 1), to = 78 * Math.min(1.5, len), pts = Array.from({ length: 8 }, (_, j) => { const u = j / 7; return side(f - 0.1 * u * u * len, lerp(r ? 10 : 4, to, u), 0.007 + 0.011 * Math.sin(Math.PI * Math.min(1, u * 1.3)) + 0.012 * u + 0.008 * r); });
      k.coat(i % 3 ? 'mane2' : 'mane1', (sink) => sweep(sink, pts, (u) => { const w = 0.027 * (1 - 0.25 * r) * Math.pow(Math.sin(Math.PI * Math.min(0.97, 0.3 + 0.67 * u)), 0.75) + 0.0015; return [w * 0.34, w]; }, k.skinAt, { cols: k.n(7), caps: true, up: V(-0.8, 0.6, 0) }));
    }
    for (let i = 0; i < 5; i++) k.lock(v3(h(...(headAt(0.008 * (i - 2), 0.056, -0.002) as V3))), headAt(0.1 * (i - 2), 0.5, 1), { len: 0.095 * hs * (0.85 + 0.3 * hash(i)), wide: 0.0145 * hs, thick: 0.4, droop: 0.15, on: i % 2 ? 'mane1' : 'mane2', points: 5 });
  }
}
function tailEnd(k: Kit, S: Shape): void {
  const { J } = S, T = J.tail.map(([y, z]) => v3([0, y, z])), n = T.length, kind = k.opt('tail'), bones = k.skel.roles.tail, skin = k.chain(bones), c = curve(T), m = k.b('tail');
  if (kind === 'tuft') {
    const e = T[n - 1], d = e.clone().sub(T[n - 2]).normalize();
    for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) { const a = ((i + 0.5 * r) / 8) * TAU, p = e.clone().addScaledVector(d, -0.062 + 0.026 * r); k.lock(p, d.clone().add(V(Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0).multiplyScalar(1 - 0.22 * r)), { len: 0.088 + 0.012 * r + 0.02 * hash(i + r * 9), wide: 0.0205, thick: 0.5, droop: 0.12, curl: 0.2 * (hash(i * 3 + r) - 0.5), on: 'tuft', skin: k.on(bones[bones.length - 1]) }); }
  } else if (kind === 'horse') {
    // long hair from the dock down, each lock moved by the bones it passes
    for (let i = 0; i < 26; i++) { const f0 = 0.04 + 0.3 * ((i % 13) / 13), a = i * 2.4, w = 0.016 + 0.034 * Math.sqrt(hash(i * 1.7)), len = 0.72 + 0.26 * hash(i * 2.9), pts = Array.from({ length: 11 }, (_, j) => { const f = lerp(f0, Math.min(1, f0 + len), j / 10), q = c(f), s = Math.sin(Math.PI * Math.min(1, (j / 10) * 1.1)) * (1 - 0.35 * (j / 10)); return q.add(V(Math.cos(a) * w * s * 1.1, 0.0, Math.sin(a) * w * s - 0.02 * s)); }); k.coat(i % 3 ? 'mane2' : 'mane1', (sink) => sweep(sink, pts, (f) => { const r = 0.0165 * Math.pow(Math.sin(Math.PI * Math.min(0.96, 0.12 + 0.82 * f)), 0.7) + 0.001; return [r * 0.5, r]; }, skin, { cols: 6, caps: true, up: V(Math.sin(a), 0, -Math.cos(a)) })); }
  } else if (kind === 'train') {
    // the train: rows of long feathers that leave the tail one after the other, an eye at the end of each
    const rows: [number, number, number, number][] = [[0.02, 7, 0.42, 0.5], [0.1, 8, 0.62, 0.62], [0.2, 9, 0.82, 0.7], [0.3, 9, 1.0, 0.76]];
    rows.forEach(([f0, count, reach, fan], r) => { for (let i = 0; i < count; i++) { const a = count > 1 ? (i / (count - 1)) * 2 - 1 : 0, f1 = Math.min(1, f0 + reach * (1 - 0.18 * a * a)), pts = Array.from({ length: 6 }, (_, j) => { const u = j / 5, q = c(lerp(f0, f1, u)); return q.add(V(a * fan * 0.42 * Math.pow(u, 1.25) * m, 0.034 - 0.006 * r + 0.045 * (1 - u) + 0.05 * u * (1 - a * a) - 0.01 * (3 - r) * u, 0)); }); feather(k, 'train', { line: pts, out: [0.25 * a, 1, 0], wide: 0.034, stalk: 0.36, tip: 0.12, fine: 3, cup: 0.12, i: i / count, skin: (v) => skin(c(lerp(f0, f1, v))) }); } });
  } else if (kind === 'fan') {
    const e = T[Math.round(n * 0.3)], d = e.clone().sub(T[0]).normalize(), R = k.on(bones[2]);
    for (let i = 0; i < 9; i++) { const a = (i / 8) * 2 - 1; feather(k, 'primary', { line: [e.clone().addScaledVector(d, -0.05), e.clone().addScaledVector(d, 0.05).add(V(a * 0.03, 0.012, 0)), e.clone().addScaledVector(d, 0.27 - 0.03 * a * a).add(V(a * 0.15, 0.006 * (4 - Math.abs(i - 4)), 0))], out: [0, 1, 0.35], wide: 0.031, tip: 0.15, skin: R, i: i / 8 }); }
  }
}
function parts(k: Kit): void {
  const S = shapeOf(k.traits), { hs, J, g } = S, h = k.local('Head', hs), eye = k.b('eyes'), feet = FEET.get(k)!, big = k.b('claws'), at = h(...EYES[S.head]), L = snout(k.traits);
  if (S.head === 'eagle') { k.eye({ at, r: 0.0178 * hs * eye, dir: [1, 0.02, 0.62], iris: 0.9, pupil: 0.46, lid: eye > 1.2 ? 6 : 20, slant: eye > 1.2 ? 0 : -14, rim: 0.3 }); bill(k, S); }
  else if (S.head === 'horse') k.eye({ at, r: 0.0172 * hs * eye, dir: [1, 0.08, 0.6], iris: 0.86, pupil: 0.6, shape: 'bar', lid: 14, slant: -5, rim: 0.3 });
  else {
    const cat = S.head === 'cat';
    k.eye({ at, r: (cat ? 0.0165 : 0.0152) * hs * eye, dir: [0.42, 0.05, 1], iris: 0.88, pupil: cat ? 0.6 : 0.42, shape: cat ? 'slit' : 'round', lid: cat ? 18 : 28, slant: cat ? 14 : 10, rim: 0.34 });
    // nose, teeth, tongue, whiskers
    k.bead('nose', h(0, cat ? 0.022 : 0.029, L - 0.001), [(cat ? 0.0088 : 0.0145) * hs, (cat ? 0.0068 : 0.0098) * hs, 0.0085 * hs], k.on('Head'), { rows: 7, cols: 12, warp: (p) => { if (p.y < 0) p.x *= 1 + 0.75 * p.y; } });
    const mz = (L - 0.02) * 0.0 + L - 0.014, w = cat ? 0.84 : 1;
    k.sides((s) => { for (const [x, y, z, l, d, bone] of [[0.0155 * w, -0.003, mz, cat ? 0.014 : 0.024, -1, 'Head'], [0.0125 * w, -0.016, mz - 0.007, cat ? 0.011 : 0.018, 1, 'Jaw']] as const) { const p = v3(h(x * s, y, z)); k.spike('tooth', [p, p.clone().add(V(0.001 * s, d * l * 0.6, 0.002).multiplyScalar(hs)), p.clone().add(V(0, d * l, -0.002).multiplyScalar(hs))], 0.0042 * hs, k.on(bone), { steps: 4, cols: 6 }); } for (let i = 0; i < 4; i++) { const p = v3(h(0.026 * w * s, 0.006 - 0.0055 * (i % 3), L - 0.02 - 0.004 * i)); k.spike('whisker', [p, p.clone().add(V(0.036 * s, 0.004 - 0.005 * i, -0.004).multiplyScalar(hs)), p.clone().add(V(0.072 * s, -0.004 - 0.009 * i, -0.02).multiplyScalar(hs))], 0.0011 * hs, k.on('Head'), { steps: 5, cols: 4 }); } });
    k.cord('tongue', [h(0, -0.012, 0.055), h(0, -0.01, lerp(0.06, L, 0.5)), h(0, -0.013, L - 0.024)], [0.0035 * hs, 0.015 * hs * w], k.on('Jaw'));
  }
  {
    const [cy, cz] = J.chest, [ny, nz] = J.neck[0], ax = V(0, ny - cy, nz - cz).normalize(), q = V(0, lerp(cy, ny, 0.3), lerp(cz, nz, 0.3)), up = V(0, ax.z, -ax.y), top = k.flesh.hit(q, up, 0.5) ?? q, side = k.flesh.hit(q, [1, 0, 0], 0.5, true) ?? q;
    k.anchor('seat', { bone: 'Chest', at: top, up, ahead: ax, r: side.x });
  }
  ears(k, S);
  hair(k, S);
  tailEnd(k, S);
  if (S.talons) { k.claws('Talon', feet.fore, 0.044 * big, 0.0125 * big, { drop: 0.62, channel: 'talon' }); if (feet.spur) k.claws('Spur', [feet.spur], 0.046 * big, 0.0135 * big, { drop: 0.6, channel: 'talon', ahead: [0, 0, -1] }); }
  else if (S.hoofed[0]) { const b = k.j('LeftPaw'); k.hoof('Paw', [b[0], 0, b[2] + 0.026], [0.0275 * big, 0.034 * big], 0.05); }
  else k.claws('Paw', feet.fore, 0.017 * big, 0.0062 * big, { drop: 0.6 });
  if (S.hoofed[1]) { const b = k.j('LeftToe'); k.hoof('Toe', [b[0], 0, b[2] + 0.026], [0.0275 * big, 0.034 * big], 0.05); }
  else k.claws('Toe', feet.hind, 0.017 * big, 0.0062 * big, { drop: 0.6 });
  const w = k.b('wings');
  feathered(k, { long: [0.3 * w, 0.35 * w, 0.44 * w, 0.55 * w, 0.52 * w], wide: 0.037 * Math.sqrt(w), primaries: 10, secondaries: 10, tertials: 4, tip: 0.3, notch: k.opt('head') === 'eagle' ? 0.52 : undefined, thick: 0.024 * Math.sqrt(w) });
  void g;
}

// ---- what it does ----------------------------------------------------------------------------------------------------------------------------------------
/** The toes of an eagle's foot shut, 0 to 1 (under 0: spread), one foot or both. */
function grip(p: APose, k: number, side?: 'L' | 'R'): void {
  for (const n of ['Left', 'Right']) if (!side || n[0] === side) p.turn(n + 'Talon', 46 * k).turn(n + 'Spur', -40 * k);
}
/** A foot in the air has its toes half shut, as far as there is room under it, and one that rolls off the ground leaves them lying: over every clip that does not say otherwise. */
const shut = (c: AnimalClip): AnimalClip => upon(c, (p, _t, _u, a) => {
  if (!p.skel.has('LeftTalon')) return;
  const L = p.skel.j('LeftUpperArm')[1], high = clamp(p.y * 2.5 + p.up / 45, 0, 1);
  for (const n of ['Left', 'Right']) {
    const l = p.legs['F' + n[0]];
    // (long toes on a short leg: level until there is room for them to hang)
    l.flat = Math.max(l.flat, 1 - clamp((l.up * L) / (0.15 * (a.body.claws ?? 1)) - 0.32, 0, 1));
    const air = (Math.asin(clamp((0.6 * l.up * L) / (0.14 * (a.body.claws ?? 1)), 0, 0.48)) / DEG) * (1 - l.free) + 28 * l.free * high - 110 * l.free * (1 - l.free) * (1 - high); p.turn(n + 'Talon', air - l.tip * l.flat * (1 - l.free)).turn(n + 'Spur', -0.8 * air);
  }
});
/** A look that goes from one place to the next as a bird's does: at once, and then still. `at`: [second, degrees]. */
const jerks = (t: number, at: [number, number][]): number => { let v = at[0][1]; for (let i = 1; i < at.length; i++) v = lerp(v, at[i][1], smoothstep(at[i][0], at[i][0] + 0.13, t)); return v; };
const crying = (p: APose, a: ClipContext, k: number, spread: number): void => { carried(p, a); wings(p, { spread: spread * k, raise: 122 * spread * k + 4 * k, sweep: -8 * k, fold: 0.3 * k, bend: 8 * k }); };

const OWN: Record<string, AnimalClip> = {
  Call: clip('Scream', 'voice', 3, false, (p, t, _u, a) => {
    // the head down on the breast, thrown up, and three cries, each longer than the last
    const inn = hold(t, 0, 0.42, 0.5, 0.74), k = hold(t, 0.48, 0.78, 2.3, 2.9), c = Math.max(hold(t, 0.62, 0.7, 0.82, 0.93), hold(t, 1.0, 1.08, 1.26, 1.4), hold(t, 1.46, 1.56, 2.1, 2.36));
    crying(p, a, k, 0.5);
    p.up += -4 * inn + 6 * k;
    p.y -= 0.04 * inn;
    p.spine({ arch: 7 * inn - 7 * k });
    p.shift('F', { out: 0.03 * k });
    neckWay(p, Math.max(inn, k), lerp(64, 72, k), lerp(-8, 52, k), { look: lerp(-46, 30, k) + 1.6 * c * wave(t * 12), bow: 10 * inn });
    p.jaw(3 * inn + 34 * c + 2 * c * wave(t * 14));
    p.tail({ up: 12 * k, curl: 30 * k, wave: 6 * k, at: t * 0.7 });
    p.ears({ back: 30 * k });
    p.blink(0.6 * hold(t, 1.4, 1.6, 2.1, 2.3) + blinks(t, 0.35));
  }, { marks: { cry: 0.66, long: 1.5 } }),
  Attack: clip('Rake with the talons', 'fight', 1.25, false, (p, t, _u, a) => {
    carried(p, a);
    // up on the hind legs for a moment, both feet out in front with the toes spread, and down with all it weighs
    const c = hold(t, 0, 0.22, 0.26, 0.44), k = hold(t, 0.22, 0.46, 0.56, 0.78), out = hold(t, 0.4, 0.55, 0.6, 0.74), h = hold(t, 0.68, 0.8, 0.84, 1.2), w = hold(t, 0.1, 0.42, 0.7, 1.15);
    p.y += -0.14 * c + 0.1 * k - 0.1 * h;
    p.z += -0.12 * c + 0.16 * out + 0.06 * h;
    p.up += -5 * c + 34 * k - 7 * h;
    p.spine({ arch: 9 * c - 6 * k + 7 * h });
    p.hips(-8 * k);
    limbs(p, 'FL', smoothstep(0.02, 0.4, k), [lerp(30, 74, out), lerp(118, 82, out), lerp(60, 100, out), lerp(96, 150, out)], 7);
    limbs(p, 'FR', smoothstep(0.02, 0.4, k), [lerp(20, 58, out), lerp(104, 74, out), lerp(48, 90, out), lerp(90, 140, out)], 7);
    p.leg('H', { tip: 10 * out });
    grip(p, -0.35 * out + 0.25 * h);
    neckWay(p, Math.max(c, k, h), lerp(70, 58, k), lerp(40, 16, h), { look: lerp(-14, -30, Math.max(k, h)) });
    p.jaw(30 * hold(t, 0.3, 0.45, 0.7, 0.9));
    wings(p, { spread: 0.75 * w, raise: 112 * w, sweep: -10 * w, fold: 0.25 * w, bend: 12 * w });
    p.tail({ up: 20 * k, curl: 40 * k });
    p.ears({ back: 34 * w });
  }, { marks: { hit: 0.72 } }),
  Preen: clip('Preen', 'feel', 6, false, (p, t, _u, a) => {
    carried(p, a);
    // the wing let down off the side, the beak drawn along a feather, three times further out, and all of it shaken straight
    const k = hold(t, 0.1, 0.9, 4.3, 5), n = keys(t, [[1, 0], [1.9, 1], [2.1, 0], [3, 1], [3.2, 0], [4.1, 1]]), s = hold(t, 4.75, 4.95, 5.45, 5.8), nib = hold(t, 0.95, 1.1, 4.1, 4.3) * (0.5 + 0.5 * wave(t * 6.5));
    p.y -= 0.03 * k;
    p.spine({ left: 9 * k });
    p.shift('FR', { out: 0.05 * k });
    neckWay(p, k, 48 - 6 * n, -4 - 10 * n, { left: 116 + 10 * n, look: -34 - 6 * n, turn: 32, tilt: -16 });
    p.jaw(9 * nib);
    wings(p, { spread: (0.27 + 0.05 * n) * k + 0.1 * s, raise: 40 * k + (24 + 8 * wave(t * 7)) * s, sweep: 10 * k, bend: -8 * k }, 'L');
    wings(p, { raise: (24 - 8 * wave(t * 7)) * s, spread: 0.1 * s }, 'R');
    p.neck({ tilt: 9 * s * wave(t * 5.5) }).head({ tilt: 9 * s * wave(t * 5.5 + 0.15) });
    p.roll += 3 * s * wave(t * 5.5);
    p.tail({ sweep: -22 * k, wave: 4, at: t * 0.4 });
    p.blink(Math.max(0.65 * hold(t, 1, 1.4, 4, 4.3), blinks(t, 0.4, 5.6)));
    p.ears({ back: 14 * k + 20 * s });
  }),
  Perch: clip('Sit up on a height', 'rest', 7, true, (p, t, u, a) => {
    carried(p, a);
    // all four feet under it as on the top of a column, the tail hanging down, the head from one place to the next
    const look = jerks(t, [[0, 26], [0.9, 8], [1.5, -30], [2.9, -44], [4.1, -6], [5.2, 38], [6.2, 26]]), up = jerks(t, [[0, -14], [0.9, 2], [2.9, -20], [4.1, 6], [6.2, -14]]), f = hold(t, 3.3, 3.5, 3.75, 4.2);
    p.y -= 0.2 - 0.006 * wave(u * 3);
    p.z -= 0.02;
    p.up += 13;
    p.spine({ arch: 15 });
    p.hips(12);
    p.leg('F', { ahead: -0.2, out: -0.04 });
    p.leg('H', { ahead: 0.3, out: -0.05, splay: 12 });
    grip(p, 0.35);
    neckWay(p, 1, 76, 34, { left: look * 0.55, turn: look * 0.55, look: up, tilt: jerks(t, [[0, 0], [2.9, 9], [4.1, 0]]) });
    wings(p, { raise: 5 + 1.5 * wave(u * 3) + 15 * f, spread: 0.06 + 0.12 * f });
    p.tail({ up: -26, curl: 14, wave: 9, at: u * 2, turns: 0.6 });
    p.breathe(u * 3, 1.4);
    p.blink(blinks(t, 0.92, 2.92, 5.22));
    p.ears({ back: 4 * wave(u * 2) });
  }),
  Pounce: clip('Fall on its prey', 'air', 2.3, false, (p, t, _u, a) => {
    carried(p, a);
    // it hangs, tips over, comes down feet first with the wings thrown up behind it, and stands on what it has
    const fall = 1 - smoothstep(0, 1, clamp((t - 0.28) / 0.6, 0, 1)), k = 1 - ramp(t, 0.72, 0.9), stoop = hold(t, 0.12, 0.42, 0.56, 0.76), reach = hold(t, 0.4, 0.62, 0.8, 0.92), hit = hold(t, 0.84, 0.96, 1.02, 1.42), hold2 = hold(t, 0.9, 1.05, 1.75, 2.15), away = 1 - ramp(t, 1.55, 2.2), { beat: b } = rigOf(p.skel)!;
    aloft(p, k, { up: 10 - 34 * stoop + 16 * reach, hang: 0.25 * ramp(t, 0.35, 0.7), high: 0 });
    p.y += HIGH * fall - 0.2 * hit - 0.05 * hold2 + 0.27 * reach * k;
    p.shift('H', { up: 0.16 * hold(t, 0.6, 0.76, 0.8, 0.94) });
    p.spine({ arch: 12 * hit });
    if (reach > 0) { limbs(p, 'FL', Math.max(k, 0), [lerp(12, 62, reach), lerp(80, 78, reach), lerp(-28, 88, reach), lerp(0, 136, reach)], 6); limbs(p, 'FR', Math.max(k, 0), [lerp(12, 50, reach), lerp(84, 70, reach), lerp(-18, 80, reach), lerp(8, 128, reach)], 6); }
    grip(p, 0.4 * (1 - ramp(t, 0.35, 0.5)) - 0.4 * reach + 0.25 * hold2);
    wings(p, { ...between(between(beat(b, t / BEAT, 0.8), { spread: 0.6, raise: 70, sweep: -30, fold: 0.5, bend: -8 }, stoop), { spread: 0.95, raise: 138, sweep: -14, bend: 16, pitch: -12 }, Math.max(reach, ramp(t, 0.7, 0.8))), ...(away < 1 ? { spread: 0.95 * away, raise: 138 * away, sweep: -14 * away, bend: 16 * away, pitch: -12 * away, fold: 0.5 * away * (1 - away) } : {}) });
    neckWay(p, 1 - ramp(t, 1.7, 2.25), lerp(46, 62, hold2), lerp(4, -26, Math.max(stoop, hold2)), { look: -34 - 14 * hold2 });
    p.jaw(26 * hold(t, 0.55, 0.7, 0.95, 1.2) + 20 * hold(t, 1.2, 1.3, 1.45, 1.6));
    p.tail({ up: 24 * reach + 10 * hit, curl: 44 * Math.max(reach, hit), wave: 6 * hold2, at: t });
    p.ears({ back: 32 * (1 - ramp(t, 1.2, 1.8)) });
  }, { into: 'Idle', marks: { hit: 0.88 } }),
  GuardNest: clip('Brood and keep watch', 'rest', 8, true, (p, t, u, a) => {
    carried(p, a);
    // low over what is under it, the wings let down round it like a tent; a look below, a look about, a hiss at somebody
    lie(p, 1);
    folded(p);
    const under = hold(t, 0.4, 0.9, 2.2, 2.7), w = hold(t, 5, 5.2, 6.1, 6.6), look = jerks(t, [[0, -20], [2.8, 34], [3.9, 48], [4.95, -36], [6.4, -14], [7.4, -20]]) * (1 - under);
    p.sink -= 0.02;
    neckWay(p, 1, lerp(74, 44, under), lerp(34, -58, under), { left: look * 0.6, turn: look * 0.5, look: lerp(-4, -72, under) - 6 * w, tilt: 16 * under * wave(t * 0.6) });
    wings(p, { spread: 0.42 + 0.14 * w, raise: 45 + 12 * w + 1.5 * wave(u * 3), fold: 0.3, bend: -26, pitch: 6 });
    p.tail({ sweep: 130, up: -4, wave: 5, at: u * 2 });
    p.jaw(20 * hold(t, 5.1, 5.3, 5.8, 6.1) + 3 * under * (0.5 + 0.5 * wave(t * 5)));
    p.breathe(u * 2, 1.4);
    p.blink(blinks(t, 2.8, 4.95, 7.4));
    p.ears({ back: 24 * w });
  }),
};
/** With its short neck it lets its breast down between its feet to get the beak to the ground; and its tail is held up while it sits down on it. */
const grazed = (n: string, c: AnimalClip): AnimalClip => /^(Eat|EatStart|EatEnd|Drink|Sniff)$/.test(n)
  ? upon(c, (p, _t, _u, a) => { const k = (p.muzzle?.k ?? 0) * smoothstep(1.35, 0.85, a.body.neck ?? 1); p.shift('F', { ahead: 0.05 * k, out: 0.09 * k, splay: 24 * k }); p.up -= 13 * k; p.y -= 0.17 * k; p.z -= 0.05 * k; })
  : /^(Sit|SitDown|StandUp)$/.test(n) ? upon(c, (p, t) => { const k = n === 'Sit' ? 1 : n === 'SitDown' ? ramp(t, 0, 0.5) : 1 - ramp(t, 0.4, 1); p.tail({ up: 15 * k, curl: 22 * k }); }) : c;
const CLIPS: Record<string, AnimalClip | null> = { ...Object.fromEntries(Object.entries({ ...QUADRUPED, ...HUNTING, ...(fights(['Bite', 'Lunge', 'Leap']) as Record<string, AnimalClip>), ...WINGED, ...FLIGHT, ...SHOWS }).map(([n, c]) => [n, shut(grazed(n, c))])), ...OWN };

/** The others have the voices of their other halves, and what goes with those. */
const LIONS: Record<string, AnimalClip | null> = {
  Call: clip('Roar', 'voice', 3.6, false, (p, t, _u, a) => {
    // it comes up from the belly: one long roar with the chin rising, two short ones after
    const inn = hold(t, 0, 0.5, 0.62, 0.86), c = Math.max(hold(t, 0.7, 0.98, 1.7, 2.1), 0.72 * hold(t, 2.2, 2.32, 2.42, 2.6), 0.6 * hold(t, 2.7, 2.8, 2.9, 3.1)), k = hold(t, 0.1, 0.8, 2.6, 3.5);
    crying(p, a, k, 0.42);
    p.y -= 0.05 * inn;
    p.up += -3 * inn + 3 * c;
    p.breathe(0.25, 5 * inn);
    p.spine({ arch: 8 * inn - 6 * c });
    p.shift('F', { out: 0.04 * k });
    neckWay(p, k, 46 + 6 * c, 10 + 20 * c, { look: -14 * inn + 16 * c + 1.5 * c * wave(t * 11) });
    p.jaw(5 * inn + 40 * c + 2 * c * wave(t * 13));
    p.tail({ up: 10 * k, curl: 24 * k, wave: 10 * k, at: t * 0.8 });
    p.ears({ back: 26 * c });
    p.blink(0.75 * c);
  }, { marks: { roar: 0.9 } }),
  Attack: clip('Strike with the paw', 'fight', 1.1, false, (p, t, _u, a) => {
    carried(p, a);
    const w = hold(t, 0, 0.3, 0.36, 0.52), s = hold(t, 0.38, 0.52, 0.58, 1), k = hold(t, 0.1, 0.32, 0.56, 0.8);
    p.y += -0.07 * w - 0.03 * s;
    p.z += -0.06 * w + 0.14 * s;
    p.up += 12 * k;
    p.roll += -5 * w + 7 * s;
    p.spine({ left: -8 * w + 12 * s, twist: 6 * s });
    p.shift('H', { out: 0.05 });
    limbs(p, 'FL', smoothstep(0.05, 0.6, k), [lerp(54, 78, s), lerp(128, 66, s), lerp(84, 30, s), lerp(120, 40, s)], lerp(26, -16, s));
    neckWay(p, Math.max(w, s), 44, 12, { look: -14, left: -10 * w + 12 * s });
    p.jaw(30 * hold(t, 0.25, 0.42, 0.62, 0.9));
    wings(p, { spread: 0.3 * k, raise: 40 * k, fold: 0.4 * k });
    p.tail({ up: 10 * s, sweep: 40 * w - 50 * s });
    p.ears({ back: 34 * Math.max(w, s) });
  }, { marks: { hit: 0.52 } }),
};
const CATS: Record<string, AnimalClip | null> = {
  ...LIONS,
  ...Object.fromEntries(['Die', 'Dead'].map((n) => [n, upon(CLIPS[n]!, (p) => void (p.sink -= 0.07 * p.lie))])),
  Call: clip('Ask a riddle', 'voice', 3, false, (p, t, _u, a) => {
    // a mew that ends as a question does, the head laid over; then it waits for the answer
    const c = Math.max(hold(t, 0.4, 0.52, 0.72, 0.9), 0.8 * hold(t, 1.0, 1.12, 1.45, 1.7)), k = hold(t, 0.1, 0.5, 2.3, 2.9), q = hold(t, 1.05, 1.5, 2.4, 2.85);
    crying(p, a, k, 0.1);
    neckWay(p, k, 66, 38, { look: 4 + 12 * hold(t, 1, 1.4, 1.6, 2), tilt: 20 * q, left: 8 * q });
    p.jaw(24 * c);
    p.tail({ up: 26 * k, curl: 60 * k, wave: 8, at: t * 0.8 });
    p.ears({ back: -10 * k, turn: 14 * q });
    p.blink(Math.max(blinks(t, 0.3), 0.5 * hold(t, 1.9, 2.1, 2.3, 2.5)));
  }, { marks: { mew: 0.45 } }),
  Groom: clip('Wash its face', 'feel', 5, true, (p, t, u, a) => {
    carried(p, a);
    // sitting: the paw licked, and drawn over the ear and the eye
    sit(p, 1, a);
    const r = (u * 3) % 1, wipe = hold(r, 0.45, 0.6, 0.68, 0.95), lick = 0.5 + 0.5 * wave(u * 15);
    p.tail({ sweep: 60, wave: 6, at: u });
    limbs(p, 'FL', 1, [lerp(44, 76, wipe), lerp(138, 160, wipe), lerp(150, 172, wipe), lerp(108, 96, wipe)], -14 - 6 * wipe);
    neckWay(p, 1, lerp(58, 62, wipe), lerp(4, 10, wipe), { left: 14 + 10 * wipe, look: lerp(-42, -38, wipe) + 7 * lick * (1 - wipe), tilt: -26 * wipe, turn: 6 });
    p.jaw((7 + 5 * lick) * (1 - wipe));
    p.blink(0.8 * Math.max(wipe, 0.4));
    p.ears({ back: 44 * wipe }, 'L');
    wings(p, { raise: 2 + 1.5 * wave(u * 2) });
  }),
};
const HORSES: Record<string, AnimalClip | null> = {
  Call: clip('Neigh', 'voice', 2.6, false, (p, t, _u, a) => {
    const k = hold(t, 0, 0.35, 1.9, 2.5), c = hold(t, 0.3, 0.45, 1.6, 1.95), f = lerp(9, 4, clamp((t - 0.4) / 1.4, 0, 1));
    crying(p, a, k, 0.36);
    p.up += 5 * k;
    neckWay(p, k, 74 - 6 * c, 48, { look: 24 * k + 2.4 * c * wave(t * f), turn: 6 * wave(t * 0.9) * k });
    p.jaw((11 + 5 * wave(t * f)) * c);
    p.shift('FL', { ahead: 0.05 * k });
    p.tail({ up: 26 * k, wave: 8 * k, at: t });
    p.ears({ back: -12 * k });
  }, { marks: { neigh: 0.42 } }),
  Attack: clip('Strike out before it', 'fight', 1.3, false, (p, t, _u, a) => {
    carried(p, a);
    const c = hold(t, 0, 0.2, 0.26, 0.42), k = hold(t, 0.22, 0.48, 0.74, 0.98), h = hold(t, 0.86, 0.98, 1.02, 1.3), b = wave((t - 0.4) / 0.32);
    p.y += -0.1 * c + 0.1 * k - 0.08 * h;
    p.z -= 0.24 * k;
    p.up += -5 * c + 42 * k - 4 * h;
    p.hips(-12 * k);
    limbs(p, 'FL', smoothstep(0.02, 0.35, k), [62 + 18 * b, 84 + 40 * b, 40 + 50 * b, 50], 5);
    limbs(p, 'FR', smoothstep(0.02, 0.35, k), [62 - 18 * b, 84 - 40 * b, 40 - 50 * b, 50], 5);
    neckWay(p, Math.max(k, c), 70, 40, { look: -12 });
    p.jaw(14 * k);
    wings(p, { spread: 0.7 * k, raise: 108 * k, fold: 0.3 * k, bend: 10 * k });
    p.tail({ up: 24 * k });
    p.ears({ back: 42 * Math.max(k, c) });
  }, { marks: { hit: 0.62 } }),
  Preen: null, Perch: null, Pounce: null, GuardNest: null,
  // (its head hangs: what it eats with is lower than an eagle's beak)
  ...Object.fromEntries(['Eat', 'EatStart', 'EatEnd', 'Drink', 'Sniff'].map((n) => [n, upon(CLIPS[n]!, (p) => { if (p.muzzle) p.muzzle.y += 0.15 + 0.6 * p.muzzle.k * (1 - p.muzzle.k); })])),
  Jump: upon(CLIPS.Jump!, (p, t) => { p.y -= 0.07 * hold(t, 0.1, 0.3, 0.42, 0.5); p.leg('F', { tip: 0 }); }),
  Scrape: clip('Paw the ground', 'feel', 2.6, true, (p, t, u, a) => {
    carried(p, a);
    const r = (u * 2) % 1, up = hold(r, 0.05, 0.28, 0.34, 0.52), back = keys(r, [[0, 0], [0.3, 1], [0.44, 1], [0.86, -1], [1, 0]]);
    p.z += 0.02 * back;
    p.roll += 2.5;
    p.leg('FL', { up: 0.2 * up + 0.012, ahead: 0.24 * back, flex: 40 * up, tip: 16 * Math.max(0, -back) });
    neckWay(p, 1, 44 - 3 * back, 4 - 5 * back, { look: -20 + 5 * back });
    wings(p, { raise: 6 + 3 * wave(u * 2), spread: 0.05 });
    p.tail({ up: 12, wave: 8, at: u });
    p.ears({ back: 12 * wave(u) });
    p.blink(blinks(t, 1.3));
  }),
};
const PEACOCKS: Record<string, AnimalClip | null> = {
  Display: clip('Show its hundred eyes', 'tricks', 5, true, (p, _t, u, a) => {
    carried(p, a);
    // the train up behind it and rustling, the wings let down and trembling, small steps on the spot
    const f = wave(u * 40), s = Math.sin(TAU * u * 4);
    p.left += 13 * wave(u);
    p.up += 4;
    p.leg('FL', { up: 0.05 * Math.max(0, s) }).leg('FR', { up: 0.05 * Math.max(0, -s) }).leg('HL', { up: 0.04 * Math.max(0, -s) }).leg('HR', { up: 0.04 * Math.max(0, s) });
    neckWay(p, 1, 86 + 2 * wave(u * 2), 58, { look: -8, turn: 10 * wave(u + 0.3) });
    p.tail({ up: 74, curl: 46, dip: 0.8 * f });
    p.scales.set('Tail1', [1.55, 1, 1]);
    p.scales.set('Tail3', [1.5, 1, 1]);
    wings(p, { spread: 0.3, raise: 22 + 1.4 * f, sweep: 16, bend: -14, fold: 0.3 });
    p.blink(blinks(u * 5, 1.4, 3.3));
  }),
};
const CHICKS: Record<string, AnimalClip | null> = {
  Call: clip('Peep', 'voice', 1.8, false, (p, t, _u, a) => {
    const c = Math.max(hold(t, 0.2, 0.27, 0.32, 0.42), hold(t, 0.55, 0.62, 0.68, 0.78), hold(t, 0.95, 1.03, 1.2, 1.36)), k = hold(t, 0, 0.25, 1.35, 1.75);
    crying(p, a, k, 0.3);
    p.y += 0.05 * c;
    neckWay(p, k, 74, 50, { look: 10 + 22 * c });
    p.jaw(36 * c);
    p.tail({ up: 20 * k, wave: 10 * k, at: t * 2 });
  }, { marks: { peep: 0.24 } }),
  Beg: clip('Beg for food', 'feel', 2.4, true, (p, _t, u, a) => {
    carried(p, a);
    // low, the beak wide open and up, the wings going as fast as they can
    const f = wave(u * 14), s = wave(u * 2);
    p.y -= 0.14;
    p.up += 7;
    p.roll += 2.5 * s;
    neckWay(p, 1, 66, 60, { look: 48 + 5 * wave(u * 4), turn: 9 * s });
    p.jaw(38 + 6 * wave(u * 4));
    wings(p, { spread: 0.34, raise: 40 + 16 * f, bend: 8 * f });
    p.tail({ up: 26, wave: 13, at: u * 4 });
    p.ears({ back: 16 });
  }),
};

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------------------
const BRASS: ChannelLook = { kind: 'metal', color: '#c9983a' }, HIDE: ChannelLook = { kind: 'leather', color: '#6b3f24' };
const EYE_R: Record<Head, number> = { eagle: 0.0178, lion: 0.0152, cat: 0.0165, horse: 0.0172 }, GAZE: Record<Head, V3> = { eagle: [1, 0.02, 0.62], lion: [0.42, 0.05, 1], cat: [0.42, 0.05, 1], horse: [1, 0.08, 0.6] };
const skull = (k: Kit) => { const S = shapeOf(k.traits); return { S, hs: S.hs, h: k.local('Head', S.hs), H: k.on('Head'), r: EYE_R[S.head] * S.hs * k.b('eyes'), eye: (s: number) => { const [x, y, z] = EYES[S.head], g = GAZE[S.head]; return { p: v3(k.local('Head', S.hs)(x * s, y, z)), d: V(g[0] * s, g[1], g[2]).normalize() }; } }; };
/** Round the head in the plane through two of its places, by degrees from the front one, over its left at 90. */
function about(k: Kit, front: V3, back: V3): { n: Vector3; at: (deg: number, off?: number) => RingPoint } {
  const h = k.local('Head', shapeOf(k.traits).hs), a = v3(h(...front)), b = v3(h(...back)), c = a.clone().add(b).multiplyScalar(0.5), d = a.clone().sub(b).normalize();
  return { n: V(0, d.z, -d.y), at: (deg, off = 0) => { const w = d.clone().multiplyScalar(Math.cos(deg * DEG)).add(V(Math.sin(deg * DEG), 0, 0)); return { p: (k.flesh.hit(c, w, 0.3) ?? c.clone().addScaledVector(w, 0.05)).addScaledVector(w, off), n: w }; } };
}
/** The planes a band goes round a head in: past the eyes, and over the brow. A horse's hangs, so that they stand across it. */
const BANDS: Record<Head, [V3, V3]> = { eagle: [[0, 0.052, 0.09], [0, 0.05, -0.04]], lion: [[0, 0.052, 0.1], [0, 0.044, -0.03]], cat: [[0, 0.047, 0.086], [0, 0.04, -0.03]], horse: [headAt(0, 0.03, 0.12), headAt(0, -0.005, -0.04)] };
const BROWS: Record<Head, [V3, V3]> = { eagle: [[0, 0.078, 0.082], [0, 0.056, -0.04]], lion: [[0, 0.086, 0.075], [0, 0.066, -0.03]], cat: [[0, 0.08, 0.07], [0, 0.056, -0.032]], horse: [headAt(0, 0.05, 0.062), headAt(0, -0.045, 0.045)] };
const lathed = (k: Kit, ch: string, prof: [number, number][], at: Vector3, d: Vector3, skin: Skin, cols = 20) => lathe(k.sink(ch), prof, facing(at, d).multiply(new Matrix4().makeRotationX(Math.PI / 2)), skin, { cols: k.n(cols) });
/** A bow: two loops, two ends and the knot, on `q`, across `ahead`, as wide as `w` to each side; the ends hang the way `dn` goes. */
function bow(k: Kit, channel: string, q: RingPoint, ahead: Vector3, dn: Vector3, w: number, skin: Skin): void {
  const X = new Vector3().crossVectors(ahead, q.n).normalize();
  for (const x of [-1, 1]) {
    blade(k.sink(channel), q.p, X.clone().multiplyScalar(x * w).addScaledVector(ahead, w * 0.16), ahead, { wide: w * 0.4, thick: w * 0.13, n: 9, shape: (f) => 0.28 + 0.72 * Math.sin(Math.PI * Math.min(1, 0.1 + 0.76 * f)), bend: q.n.clone().multiplyScalar(w * 0.16), skin });
    blade(k.sink(channel), q.p, X.clone().multiplyScalar(x * w * 0.55).addScaledVector(dn, w * 1.15), X, { wide: w * 0.22, thick: w * 0.035, n: 7, shape: (f) => 0.6 + 0.55 * f, sway: (f) => w * 0.08 * Math.sin(f * 6), skin });
  }
  k.bead(channel, q.p.clone().addScaledVector(q.n, w * 0.03), [w * 0.2, w * 0.2, w * 0.18], skin);
}
const GEAR: WearDef[] = [
  {
    id: 'griffin-hood', label: "Falconer's hood", slot: 'head', for: ['griffin'], about: 'Stitched leather over the eyes, a tuft of feathers on top: under it even a griffin keeps still.',
    channels: { leather: { kind: 'leather', color: '#7c2f2a' }, panel: { kind: 'leather', color: '#2f5a4a' }, seam: { kind: 'cloth', color: '#e2c27a' }, thong: HIDE, plume: { kind: 'cloth', color: '#f0e6cf' }, plume2: { kind: 'cloth', color: '#d8542f' }, brass: BRASS },
    build(k) {
      const { S, hs, h, H, r, eye } = skull(k), [, hy, hz] = h(0, 0, 0), sin = Math.sin(HANG * DEG), cos = Math.cos(HANG * DEG), e = eye(1), horse = S.head === 'horse';
      // cut round the root of the beak or the muzzle, under the cheek and at the nape
      const where = (p: Vector3, part: string): number => {
        if (part === 'chin' || part === 'jaw') return -0.02;
        const x = Math.abs(p.x) / hs, y = (p.y - hy) / hs, z = (p.z - hz) / hs, a = z * cos - y * sin, b = y * cos + z * sin;
        return hs * (horse ? Math.min(0.14 - a, b + 0.012 + 0.1 * a, a + 0.045) : S.head === 'eagle' ? Math.min(0.101 - z - 0.5 * Math.max(0, 0.034 - y), y - 0.004 + 0.1 * z, z + 0.055, x - 0.022 + 3 * Math.max(0, y - 0.022) + 3 * Math.max(0, -z)) : Math.min((S.head === 'cat' ? 0.105 : 0.115) - z, y - 0.016 + 0.08 * z, z + 0.045));
      };
      k.shell('leather', (p) => 0.0055 * hs + 0.22 * r * Math.exp(-((Math.hypot(Math.abs(p.x) - e.p.x, p.y - e.p.y, p.z - e.p.z) / (1.5 * r)) ** 2)), where, { even: 3, hem: 'thong', edge: 0.003 * hs });
      // the panels that stand out before the eyes and do not touch them
      k.sides((s) => {
        const { p, d } = eye(s), R = 1.5 * r;
        k.bead('panel', p, R, H, { rows: 10, cols: 16 });
        hoop(k, 'seam', round(facing(p.clone().addScaledVector(d, 0.72 * r), d), Math.sqrt(R * R - (0.72 * r) ** 2) * 1.01, 1, 18), 0.0019 * hs, H, 5);
      });
      const up = horse ? V(0, cos, sin) : V(0, 1, -0.12).normalize(), c = v3(horse ? h(...headAt(0, 0, 0.055)) : h(0, 0.035, 0.03)), ahead = V(0, -up.z, up.y).normalize(), mid = (a: number) => { const w = up.clone().multiplyScalar(Math.cos(a * DEG)).addScaledVector(ahead, Math.sin(a * DEG)); return (k.flesh.hit(c, w, 0.3) ?? c.clone().addScaledVector(w, 0.05 * hs)).addScaledVector(w, 0.0075 * hs); };
      k.cord('seam', [horse ? 48 : 40, 24, 8, -10, -30, -50, -66].map(mid), 0.0021 * hs, H, { cols: 6 });
      // the tuft: a brass cup, five feathers in two colours
      const top = mid(-4);
      lathed(k, 'brass', [[0.012 * hs, -0.004 * hs], [0.0125 * hs, 0.003 * hs], [0.0085 * hs, 0.009 * hs], [0.0105 * hs, 0.017 * hs], [0.007 * hs, 0.017 * hs]], top, up, H, 14);
      for (let i = 0; i < 7; i++) { const a = i * 0.898 * TAU, w = i ? 0.46 : 0, d = up.clone().add(V(Math.sin(a) * w, 0, 0)).addScaledVector(ahead, Math.cos(a) * w - 0.12).normalize(), x = Math.abs(d.x) > 0.3 ? ahead : V(1, 0, 0); blade(k.sink(i % 2 ? 'plume2' : 'plume'), top.clone().addScaledVector(up, 0.012 * hs), d.clone().multiplyScalar((i ? 0.078 : 0.1) * hs), x, { wide: 0.0135 * hs, thick: 0.0024 * hs, n: 8, shape: (f) => Math.pow(Math.sin(Math.PI * Math.min(0.97, 0.1 + 0.84 * f)), 0.7), bend: d.clone().sub(up).multiplyScalar(0.05 * hs).addScaledVector(up, -0.012 * hs), skin: H }); }
      // the braces that draw it shut at the nape
      const B = about(k, ...BANDS[S.head]), nape = B.at(180, 0.008 * hs);
      k.sides((s) => { const a = B.at(180 - 26 * s, 0.0075 * hs), o = nape.p.clone().add(V(0.006 * s * hs, 0, 0)), end = o.clone().addScaledVector(nape.n, 0.02 * hs).add(V(0.014 * s, -0.05, -0.012).multiplyScalar(hs)); k.cord('thong', [a.p, a.p.clone().lerp(o, 0.5).addScaledVector(nape.n, 0.003 * hs), o, o.clone().lerp(end, 0.5).add(V(0.004 * s, 0.006, -0.008).multiplyScalar(hs)), end], 0.0028 * hs, H, { cols: 6 }); k.bead('brass', end, [0.0045 * hs, 0.007 * hs, 0.0045 * hs], H, { rows: 6, cols: 8 }); });
      k.bead('thong', nape.p, 0.0065 * hs, H, { rows: 6, cols: 8 });
    },
  },
  {
    id: 'griffin-laurel', label: 'Laurel wreath', slot: 'head', for: ['griffin'], about: 'Two branches with their berries, tied at the back with a ribbon, for the winner of whatever it was.',
    channels: { leaf: { kind: 'leather', color: '#5d8a36' }, leaf2: { kind: 'leather', color: '#86ab4b' }, stem: { kind: 'leather', color: '#5b4326' }, berry: { kind: 'plastic', color: '#8e2436' }, ribbon: { kind: 'cloth', color: '#c8322f' } },
    build(k) {
      const { S, hs, H } = skull(k), B = about(k, ...BROWS[S.head]), last = S.head === 'horse' ? 112 : 168, N = 10;
      k.sides((s) => {
        const at = (f: number, off = 0.004 * hs) => B.at(s * lerp(last, 13, f), off);
        k.cord('stem', Array.from({ length: 11 }, (_, i) => at(i / 10).p), (f) => lerp(0.0034, 0.0018, f) * hs, H, { cols: 6 });
        for (let i = 0; i < N; i++) {
          const f = (i + 0.4) / N, q = at(f), go = at(Math.min(1.08, f + 0.05)).p.sub(at(f - 0.05).p).normalize(), l = (0.041 - 0.008 * f) * hs;
          for (const [j, w] of [[1, 0.52], [-1, 0.52], [0, 0.1]] as const) blade(k.sink((i + j + 3) % 3 ? 'leaf' : 'leaf2'), q.p.clone().addScaledVector(B.n, j * 0.002 * hs), go.clone().addScaledVector(B.n, j * w).addScaledVector(q.n, j ? 0.3 : 0.62).normalize().multiplyScalar(l * (j ? 1 : 0.85)), j ? B.n.clone().addScaledVector(go, -j) : B.n, { wide: 0.0098 * hs, thick: 0.0022 * hs, n: 7, shape: (t) => Math.pow(Math.sin(Math.PI * Math.min(0.985, 0.07 + 0.9 * t)), 0.8), bend: q.n.clone().multiplyScalar(-0.005 * hs), skin: H });
          if (i % 3 === 1) k.bead('berry', q.p.clone().addScaledVector(q.n, 0.009 * hs).addScaledVector(B.n, 0.007 * hs * (i % 2 ? 1 : -1)), 0.0052 * hs, H, { rows: 6, cols: 8 });
        }
      });
      // (a horse's stops at the cheeks, with the bow on the left one: behind them comes the neck)
      const q = B.at(last < 120 ? last + 6 : 180, 0.006 * hs);
      bow(k, 'ribbon', q, B.n, B.n.clone().multiplyScalar(-1).addScaledVector(q.n, 0.35), 0.04 * hs, H);
    },
  },
  {
    id: 'griffin-goggles', label: 'Flying goggles', slot: 'face', for: ['griffin'], about: 'Amber glass in brass, padded with leather. At that speed even an eagle’s eye waters.',
    channels: { pad: HIDE, brass: BRASS, lens: { kind: 'glass', color: '#f0a63a', opacity: 0.26 }, strap: { kind: 'leather', color: '#3c2a20' } },
    build(k) {
      const { S, hs, h, H, r, eye } = skull(k), front = S.head === 'lion' || S.head === 'cat', e0 = eye(1), R = Math.min(1.62 * r, front ? e0.p.x * 0.98 : 1), B = about(k, ...BANDS[S.head]), deep = r / Math.max(1, k.b('eyes')) ** 2.5;
      k.sides((s) => {
        const { p, d } = eye(s);
        lathed(k, 'pad', [[R * 1.02, -0.7 * deep], [R * 1.1, -0.3 * deep], [R * 1.12, 0.1 * r], [R * 0.98, 0.2 * r]], p, d, H);
        lathed(k, 'brass', [[R * 1.0, -0.5 * r], [R * 1.0, 0.72 * r], [R * 1.06, 0.78 * r], [R * 1.06, 1.02 * r], [R * 0.97, 1.12 * r], [R * 0.87, 1.02 * r]], p, d, H);
        lathed(k, 'lens', [[R * 0.89, 1.0 * r], [R * 0.6, 1.24 * r], [R * 0.3, 1.34 * r], [0, 1.37 * r]], p, d, H);
        for (let i = 0; i < 4; i++) k.bead('brass', p.clone().add(new Vector3(Math.cos((i + 0.5) * TAU / 4) * R * 1.03, Math.sin((i + 0.5) * TAU / 4) * R * 1.03, 0.45 * r).applyMatrix4(facing(V(0, 0, 0), d))), 0.0026 * hs, H, { rows: 5, cols: 6 });
      });
      // from cup to cup over the root of the beak, and from each round the back of the head
      if (front) k.cord('strap', [-1, 0, 1].map((s) => (s ? eye(s).p.addScaledVector(eye(s).d, 0.5 * r).add(V(-s * R * 0.92, r * 0.25, 0)) : e0.p.clone().setX(0).addScaledVector(e0.d.clone().setX(0), 0.62 * r).add(V(0, r * 0.45, 0)))), [0.0062 * hs, 0.003 * hs], H, { up: V(0, 1, 0) });
      else { const c = v3(h(0, EYES[S.head][1] - 0.008, EYES[S.head][2] - 0.004)), up = S.head === 'horse' ? headAt(0, 1, 0) : [0, 1, 0.1] as V3, over = (a: number) => { const w = v3(up).normalize().multiplyScalar(Math.cos(a * DEG)).add(V(Math.sin(a * DEG), 0, 0)); return (k.flesh.hit(c, w, 0.3) ?? c.clone()).addScaledVector(w, 0.0045 * hs); }; k.cord('strap', [58, 40, 20, 0, -20, -40, -58].map(over), [0.0026 * hs, 0.0085 * hs], H, { up: v3(up) }); }
      const side = Math.atan2(e0.p.x, 0.045 * hs) / DEG, a0 = front ? 62 : side + 26, pts = Array.from({ length: 15 }, (_, i) => B.at(lerp(a0, 360 - a0, i / 14), 0.0035 * hs));
      k.press(pts.map((q) => q.p), 0.02 * hs, { nor: pts.map((q) => q.n), band: true });
      k.cord('strap', [e0.p.clone().addScaledVector(e0.d, -0.1 * r).addScaledVector(B.n, 0).lerp(pts[0].p, 0.6), ...pts.map((q) => q.p), eye(-1).p.addScaledVector(eye(-1).d, -0.1 * r).lerp(pts[14].p, 0.6)], [0.0085 * hs, 0.0026 * hs], H, { up: B.n });
      buckle(k, 'brass', { p: pts[3].p.clone().addScaledVector(pts[3].n, 0.002 * hs), n: pts[3].n }, 0.02 * hs, B.n, H);
    },
  },
  {
    id: 'griffin-scroll', label: 'Sealed scroll', slot: 'face', for: ['griffin'], about: 'A letter that is not to get lost, carried crosswise in the beak, with a seal on a ribbon.',
    channels: { paper: { kind: 'cloth', color: '#efe2bf' }, inside: { kind: 'cloth', color: '#b79a66' }, ribbon: { kind: 'cloth', color: '#a8242c' }, wax: { kind: 'plastic', color: '#b3202c' } },
    build(k) {
      const { S, hs, h } = skull(k), m = k.b('muzzle'), J = k.on('Jaw'), o0 = v3(h(...(S.head === 'eagle' ? [0, 0.022 - 0.0085 * (0.5 + 0.5 * m), 0.068 + 0.036 * m] : S.head === 'horse' ? headAt(0, -0.0145, 0.12 + 0.095 * (0.4 + 0.6 * m)) : [0, -0.011, snout(k.traits) - 0.036]) as V3)), jaw = v3(k.j('Jaw')), o = o0.sub(jaw).applyAxisAngle(V(1, 0, 0), GAPE * 0.6 * DEG).add(jaw), R = 0.0125 * hs, l = 0.082 * hs, p = (x: number, y = 0, z = 0) => o.clone().add(V(x, y, z));
      sweep(k.sink('paper'), Array.from({ length: 13 }, (_, i) => p(lerp(-l, l, i / 12))), (f) => R * (1 + 0.05 * Math.abs(2 * f - 1)), J, { cols: k.n(12), caps: true });
      // its end shows how it is rolled: a dark turn, and the inmost roll that has slipped out
      for (const s of [1, -1]) { sweep(k.sink('inside'), [p(s * (l - 0.001)), p(s * (l + 0.0012 * hs))], R * 0.8, J, { cols: k.n(10), caps: true }); sweep(k.sink('paper'), [p(s * (l - 0.002)), p(s * (l + 0.0045 * hs))], R * 0.52, J, { cols: k.n(10), caps: true }); sweep(k.sink('inside'), [p(s * l), p(s * (l + 0.0052 * hs))], R * 0.24, J, { cols: 7, caps: true }); }
      sweep(k.sink('paper'), [p(-l * 0.98, R * 0.72, R * 0.9), p(l * 0.98, R * 0.72, R * 0.9)], () => [R * 0.12, R * 0.5], J, { cols: 6, caps: true, up: V(0, 0.62, 0.78) });
      const x = l * 0.66, tie = (x0: number) => hoop(k, 'ribbon', Array.from({ length: 14 }, (_, i) => p(x0, Math.cos((i / 14) * TAU) * R * 1.12, Math.sin((i / 14) * TAU) * R * 1.12)), [0.0058 * hs, 0.0016 * hs], J, 6, V(1, 0, 0));
      tie(x);
      k.sides((s) => k.cord('ribbon', [p(x, -R, R * 0.5), p(x + s * 0.004 * hs, -R - 0.024 * hs, R * 0.62), p(x + s * 0.0085 * hs, -R - (s > 0 ? 0.064 : 0.054) * hs, R * 0.4)], [0.001 * hs, 0.0048 * hs], J, { up: V(0, 0, 1) }));
      const seal = p(x, -R - 0.02 * hs, R * 0.78);
      k.bead('wax', seal, [0.0125 * hs, 0.012 * hs, 0.0034 * hs], J, { rows: 7, cols: 14, warp: (q) => { const a = Math.atan2(q.y, q.x), w = 1 + 0.07 * Math.sin(a * 5 + 1) + 0.04 * Math.sin(a * 3); q.x *= w; q.y *= w; } });
      hoop(k, 'wax', round(facing(seal.clone().add(V(0, 0, 0.003 * hs)), V(0, 0, 1)), 0.0078 * hs, 1, 12), 0.0011 * hs, J, 5);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI; k.cord('wax', [-1, 0, 1].map((t) => seal.clone().add(V(Math.cos(a) * 0.0048 * t, Math.sin(a) * 0.0048 * t, 0.0033).multiplyScalar(hs))), 0.0009 * hs, J, { cols: 5 }); }
    },
  },
  {
    id: 'griffin-tabard', label: 'Tabard with a star', slot: 'body', for: ['griffin'], about: 'A breast cloth parted in two colours, a gold star on the seam, and a fringe that has been in the rain.',
    channels: { field: { kind: 'cloth', color: '#b3262e' }, other: { kind: 'cloth', color: '#f0e4c4' }, hem: { kind: 'cloth', color: '#d9a93a' }, star: BRASS, leather: HIDE, brass: BRASS },
    build(k) {
      const c0 = v3(k.j('Chest')), n0 = v3(k.j('Neck1')), g = k.need('girth').r, c = V(0, lerp(c0.y, n0.y, 0.1) - g * 0.5, c0.z - 0.01), sk = (p: Vector3): Skin => { const a = k.on('Chest'), b = k.trunkAt(p); return a.map((w, i) => lerp(w, b[i], 0.6)) as Skin; }, dir = (az: number, el: number) => V(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG));
      const el = (a: number, b: number) => lerp(40 - 9 * (1 - b * b), -56 + 15 * b * b, a), wide = (a: number) => lerp(44, 37, a), half = (s: number) => laid(k, s > 0 ? 'field' : 'other', 12, 9, (a, b) => [c, dir(s * wide(a) * b, el(a, b))], (a, b) => 0.0095 + 0.0035 * a * Math.max(0, Math.sin(b * 9 + 0.6)), 0.0065, { skin: sk, trunk: true, hem: 'hem', hemWide: 0.0042 }), L = half(1), Rr = half(-1);
      const m = L[4][0], dn = L[6][0].p.clone().sub(L[2][0].p).normalize(), x = new Vector3().crossVectors(dn, m.n).normalize(), at = m.p.clone().addScaledVector(m.n, 0.004), S0 = sk(m.p);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, d = dn.clone().multiplyScalar(Math.cos(a)).addScaledVector(x, Math.sin(a)); blade(k.sink('star'), at, d.clone().multiplyScalar(i % 2 ? 0.027 : 0.046), new Vector3().crossVectors(d, m.n), { wide: i % 2 ? 0.007 : 0.0105, thick: 0.0045, n: 5, shape: (f) => Math.pow(1 - f, 0.85), bend: m.n.clone().multiplyScalar(-0.004), skin: S0 }); }
      ball(k.sink('star'), facing(at, m.n, [0.0125, 0.0125, 0.0085]), S0, { rows: 6, cols: 12 });
      hoop(k, 'hem', round(facing(at, m.n), 0.0135, 1, 14), 0.0018, S0, 5);
      // the fringe
      for (const row of [L[12], Rr[12]]) for (let j = 0; j < 9; j++) for (const t of [0.12, 0.62]) { const p = row[j].p.clone().lerp(row[j + 1].p, t), n = row[j].n, d = V(0, -1, 0).addScaledVector(n, 0.12 + n.y * 1).normalize(), l = 0.026 + 0.005 * hash(j * 3 + t * 7); k.cord('hem', [p.clone().addScaledVector(n, -0.002), p.clone().addScaledVector(d, l * 0.5).addScaledVector(n, 0.001), p.clone().addScaledVector(d, l)], (f) => lerp(0.0042, 0.0026, f), sk(p), { cols: 5 }); }
      slung(k, 'leather', 'brass', c, [L[1][8], Rr[1][8]], sk, -30);
    },
  },
  {
    id: 'griffin-jesses', label: 'Jesses with bells', slot: 'feet', for: ['griffin'], about: 'Soft leather round each foreleg, a bell on it, two straps to hold it by, if somebody dares.',
    channels: { leather: { kind: 'leather', color: '#8a4a2a' }, edge: { kind: 'leather', color: '#4a2817' }, bell: BRASS, slit: { kind: 'plastic', color: '#3a2a12' } },
    build(k) {
      k.sides((s, side) => {
        const a = v3(k.j(side + 'Hand')), b = v3(k.j(side + 'Paw')), d = b.clone().sub(a).normalize(), c = a.clone().lerp(b, 0.36), skin = k.on(side + 'Hand'), w = 0.032, o = { limbs: true, skin: () => skin }, q = k.strap('leather', c, d, { ...o, wide: w, thick: 0.0058, off: 0.001 });
        for (const e of [-1, 1]) k.strap('edge', c.clone().addScaledVector(d, (e * w) / 2), d, { ...o, wide: 0.0052, thick: 0.0082, off: 0.001, round: true });
        const near = (w0: Vector3) => q.reduce((u, v) => (v.n.dot(w0) > u.n.dot(w0) ? v : u)), out = near(V(s, 0, 0.35)), back = near(V(0.25 * s, 0, -1)), R = 0.0145;
        for (const t of [-0.3, 0.3]) stud(k, 'bell', { p: near(V(-0.2 * s, 0, 1)).p.clone().addScaledVector(d, t * w), n: V(-0.2 * s, 0, 1) }, 0.0042, skin);
        // the bell on its loop, a slit across its lower half
        const e = out.p.clone().addScaledVector(out.n, R * 0.85).add(V(0, -R * 1.05, 0));
        hoop(k, 'edge', round(facing(e.clone().add(V(0, R * 1.05, 0)), V(0.1, 0, 1)), R * 0.42, 1, 10), R * 0.13, skin, 5);
        k.bead('bell', e, R, skin, { rows: 9, cols: 14 });
        hoop(k, 'bell', round(facing(e, V(0, 1, 0)), R * 1.03, 1, 16), R * 0.09, skin, 5);
        box(k.sink('slit'), facing(e, out.n).multiply(new Matrix4().makeTranslation(0, -R * 0.45, R * 0.8)), [R * 0.95, R * 0.13, R * 0.26], skin);
        for (const x of [-1, 1]) k.bead('slit', new Vector3(x * R * 0.47, -R * 0.45, R * 0.84).applyMatrix4(facing(e, out.n)), R * 0.14, skin, { rows: 5, cols: 6 });
        for (const x of [-1, 1]) { const f = back.p.clone().add(V(x * 0.007, 0, 0)), len = x > 0 ? 0.075 : 0.062; blade(k.sink('leather'), f, V(x * 0.012, -len, -0.022), V(1, 0, 0), { wide: 0.0056, thick: 0.0018, n: 7, shape: (t) => (t > 0.86 ? Math.sqrt(Math.max(0.02, 1 - ((t - 0.86) / 0.15) ** 2)) : 1), bend: V(0, 0, -0.012), skin }); }
      });
    },
  },
  {
    id: 'griffin-tailribbon', label: 'Bow on the tail', slot: 'tail', for: ['griffin'], about: 'A broad silk bow with a gold clasp, tied by a child who was very quick, and quite brave.',
    channels: { ribbon: { kind: 'cloth', color: '#3f6fb5' }, gold: BRASS },
    build(k) {
      const kind = k.opt('tail'), hairy = kind === 'horse', fan = kind === 'train' || kind === 'fan', q = tailAt(k, fan ? 0.04 : hairy ? 0.36 : kind === 'plain' ? 0.72 : 0.62, 20), up = V(0, -q.d.z, q.d.y), R = hairy ? 0.064 : q.r + 0.004, w = hairy ? 0.085 : fan ? 0.085 : 0.066;
      if (up.y < 0 && !hairy) up.negate();
      hoop(k, 'ribbon', Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * TAU; return q.p.clone().add(V(Math.sin(a) * R, 0, 0)).addScaledVector(up, Math.cos(a) * R); }), [hairy ? 0.016 : 0.0125, 0.0035], q.skin, 6, q.d);
      const e = { p: q.p.clone().addScaledVector(up, (fan ? R + 0.03 : R) + 0.006), n: up }, ahead = q.d.clone().multiplyScalar(-1);
      bow(k, 'ribbon', e, ahead, q.d.clone().addScaledVector(up, -0.3), w, q.skin);
      gem(k, { p: e.p.clone().addScaledVector(up, w * 0.16), n: up }, w * 0.15, q.skin, { stone: 'gold', set: 'gold' });
    },
  },
];

registerSpecies({
  id: 'griffin',
  label: 'Griffin',
  about: 'Eagle before and lion behind: king of the birds and of the beasts at once, and proud of both.',
  group: 'tales',
  plan: 'quadruped',
  scale: 2.4,
  sliders: {
    legs: { label: 'Legs', min: 0.65, max: 1.35 }, trunk: { label: 'Body length', min: 0.75, max: 1.3 }, girth: { label: 'Girth', min: 0.75, max: 1.35 }, neck: { label: 'Neck length', min: 0.6, max: 1.7 }, tail: { label: 'Tail length', min: 0.5, max: 1.3 },
    head: { label: 'Head', min: 0.8, max: 1.7 }, muzzle: { label: 'Beak or muzzle', min: 0.6, max: 1.35 }, eyes: { label: 'Eyes', min: 0.8, max: 1.6 }, ears: { label: 'Ears', min: 0, max: 1.6 }, wings: { label: 'Wings', min: 0.5, max: 1.3 }, ruff: { label: 'Ruff or mane', min: 0, max: 1.6 }, claws: { label: 'Feet', min: 0.75, max: 1.4 },
  },
  options: {
    head: { label: 'Head', values: ['eagle', 'lion', 'cat', 'horse'] }, fore: { label: 'Forefeet', values: ['talons', 'paws', 'hooves'] }, hind: { label: 'Hind feet', values: ['paws', 'hooves'] }, ears: { label: 'Ears', values: ['tufts', 'pointed', 'round', 'none'] }, crest: { label: 'Crest', values: ['none', 'nape', 'plumes'] }, mane: { label: 'Mane', values: ['none', 'mane', 'crest'] }, tail: { label: 'Tail', values: ['tuft', 'horse', 'train', 'fan', 'plain'] },
  },
  patterns: ['plain', 'barred', 'spotted', 'dappled', 'tabby', 'pied'],
  colors: {
    coat: '#c88d42', back: '#96602c', belly: '#ecd2a0', mark: '#5e3a1f', hood: '#efc36a', plume: '#b06f2c', tip: '#f3d592', wing: '#8a5527', quill: '#4b2f1e', under: '#dfc194', beak: '#e9ac2f', beakTip: '#3b2f2c', legs: '#e6ae3a', claw: '#2b2321', hoof: '#4d3c31', socks: '#f3ead8', tuft: '#6d3f1f', mane: '#7a4520', crest: '#d99f3f', eyes: '#f4a41c', nose: '#3c2b27', mouth: '#a8484f', tongue: '#d9767a', line: '#2c1b10', eyeA: '#1c3f8f', eyeB: '#1fa39a',
  },
  channels: { cere: { kind: 'leather', color: 'beak' }, beak: { kind: 'leather', color: 'beak' }, beakTip: { kind: 'leather', color: 'beakTip' }, mouth: { kind: 'skin', color: 'mouth' }, tongue: { kind: 'skin', color: 'tongue' }, nostril: { kind: 'rubber', color: '#2b211c' }, talon: { kind: 'leather', color: 'claw' }, claw: { kind: 'leather', color: 'claw' }, hoof: { kind: 'leather', color: 'hoof' }, nose: { kind: 'leather', color: 'nose' }, whisker: { kind: 'plastic', color: '#f4efe6', ink: false } },
  breeds: {
    golden: { label: 'Golden griffin', about: 'The one on the shields: gold on the neck, bronze on the wing, and a temper to match.' },
    white: { label: 'White griffin', about: 'Pale as the snow line it lives on, long in the leg, with a crest it lays back when it is cross.', body: { legs: 1.1, neck: 1.15, head: 0.94, girth: 0.92, wings: 1.08, ruff: 1.15 }, options: { crest: 'nape', ears: 'none' }, pattern: 'plain', colors: { coat: '#e8e4da', back: '#c9c6c0', belly: '#fbf8f0', mark: '#8f959c', hood: '#fdfbf4', plume: '#e3e6e8', tip: '#ffffff', wing: '#cfd8df', quill: '#6b7b8c', under: '#f3f3ef', beak: '#e2b45a', beakTip: '#4c5157', legs: '#d9b36a', claw: '#3a3f46', tuft: '#a9b3bc', crest: '#b9c7d2', eyes: '#4aa3d8', line: '#3f4a55' } },
    dark: { label: 'Dark griffin', about: 'Barred like a thundercloud, thick in the neck, and seldom seen by daylight.', size: 1.1, body: { girth: 1.15, neck: 0.85, muzzle: 1.15, claws: 1.15, ruff: 1.35, ears: 1.3, head: 1.06, legs: 0.94 }, pattern: 'barred', colors: { coat: '#4a4148', back: '#2b262d', belly: '#7d6f70', mark: '#1b181e', hood: '#5a4f58', plume: '#39323a', tip: '#a8949a', wing: '#4a414d', quill: '#1d1a21', under: '#77696c', beak: '#8a7a5c', beakTip: '#1c191d', legs: '#9a8658', claw: '#131115', tuft: '#1a171c', crest: '#2b262d', eyes: '#f0622a', line: '#0e0c10' } },
    hippogriff: { label: 'Hippogriff', about: 'An eagle that ends in a horse: it kicks at one end and bites at the other.', body: { legs: 1.18, neck: 1.3, trunk: 1.06, girth: 0.95, ears: 0.9, head: 0.96 }, options: { hind: 'hooves', tail: 'horse', ears: 'none', crest: 'nape' }, pattern: 'dappled', manner: { tail: 0 }, colors: { coat: '#8d8f98', back: '#5d616c', belly: '#d9dade', mark: '#474b56', hood: '#e6e4de', plume: '#9ea3ad', tip: '#f1efe9', wing: '#737986', quill: '#3b404c', under: '#d3d4d6', beak: '#d99a35', beakTip: '#3a3533', legs: '#d8a23c', hoof: '#3c3532', socks: '#e9e7e2', mane: '#2f323b', tuft: '#2f323b', crest: '#6b707c', eyes: '#e8902a', line: '#22252d' } },
    lion: { label: 'Winged lion', about: 'All lion and a pair of wings: it sits on columns, and gets up when nobody looks.', size: 1.05, body: { girth: 1.08, ruff: 1.1, legs: 0.98, neck: 0.85, head: 1.16 }, options: { head: 'lion', fore: 'paws', ears: 'round', mane: 'mane' }, pattern: 'plain', clips: LIONS, colors: { coat: '#d9a45c', back: '#b57c3c', belly: '#f3dfb6', mark: '#8a5a2c', hood: '#d9a45c', plume: '#d9a45c', tip: '#f7ecd2', wing: '#d8c2a0', quill: '#8b6a4c', under: '#f2e6cf', tuft: '#5a2f1a', mane: '#8f4a20', eyes: '#d8902a', line: '#33200f' } },
    horse: { label: 'Winged horse', about: 'White, light on its feet and fond of clouds; springs are said to rise where it stamps.', body: { legs: 1.26, neck: 1.5, trunk: 1.08, girth: 0.92, head: 1.1, muzzle: 1.15, wings: 1.12, tail: 1.1 }, options: { head: 'horse', fore: 'hooves', hind: 'hooves', ears: 'pointed', mane: 'crest', tail: 'horse' }, pattern: 'plain', manner: { graze: 24 }, clips: HORSES, colors: { coat: '#f0ebe2', back: '#ddd5ca', belly: '#fbf8f2', mark: '#b7aea4', hood: '#f0ebe2', plume: '#f0ebe2', tip: '#ffffff', wing: '#dfe4ea', quill: '#93a3b8', under: '#f7f7f5', hoof: '#a08a6c', socks: '#fffdf8', mane: '#c9b896', tuft: '#c9b896', eyes: '#3e6d9e', nose: '#a58f8c', line: '#4d4a50' } },
    sphinx: { label: 'Winged cat', about: 'Slender, sand-coloured, with painted eyes; it lies before doors and asks riddles with its tail.', size: 0.85, body: { girth: 0.8, legs: 1.08, neck: 0.85, head: 1.04, ears: 1.1, tail: 1.1, wings: 0.95, claws: 0.88, ruff: 0 }, options: { head: 'cat', fore: 'paws', ears: 'pointed', tail: 'plain' }, pattern: 'tabby', clips: CATS, colors: { coat: '#dcb27a', back: '#bd8a4e', belly: '#f6e6c6', mark: '#5a3a2a', hood: '#dcb27a', plume: '#dcb27a', tip: '#f0c85a', wing: '#2f7f8c', quill: '#1f3f66', under: '#e9cf9a', tuft: '#5a3a2a', mane: '#5a3a2a', eyes: '#5cb85a', nose: '#7a4a40', line: '#33211a' } },
    peacock: { label: 'Peacock griffin', about: 'Kept for show in the gardens of the east; it knows, and drags a hundred eyes behind it.', body: { neck: 1.35, girth: 0.92, ears: 0.8, wings: 0.95, tail: 1, head: 0.86, muzzle: 0.85 }, options: { crest: 'plumes', ears: 'none', tail: 'train' }, pattern: 'plain', clips: PEACOCKS, colors: { coat: '#c79a5c', back: '#94683a', belly: '#ecd6ac', mark: '#143a4a', hood: '#1f5fb8', plume: '#157a86', tip: '#3fc0a4', wing: '#2f8a5e', quill: '#6a4a2a', under: '#cfa968', beak: '#c9bfa8', beakTip: '#4a4540', legs: '#b8a68a', tuft: '#1f5fb8', crest: '#2a7fd0', eyes: '#c8782a', line: '#10242e', eyeA: '#1b2f86', eyeB: '#22b0b0' } },
    chick: { label: 'Griffin chick', about: 'Down, feet and appetite: half of it wants to pounce, the other half falls out of the nest.', size: 0.24, body: { legs: 0.7, trunk: 0.8, girth: 1.18, neck: 0.62, head: 1.62, muzzle: 0.78, eyes: 1.42, ears: 0.7, wings: 0.55, tail: 0.6, ruff: 0.9, claws: 1.28 }, manner: { low: true, tempo: 1.15 }, pattern: 'spotted', clips: CHICKS, colors: { coat: '#e6c48c', back: '#c79a5c', belly: '#f8ebcb', mark: '#a8743c', hood: '#f7e6bd', plume: '#ecd09a', tip: '#fdf5df', wing: '#c89a60', quill: '#8a623a', under: '#f3e2bd', beak: '#f0b54a', beakTip: '#6a5a4c', legs: '#f0b750', claw: '#5a4a40', tuft: '#b07a40', eyes: '#d8862a', line: '#4a3420' } },
  },
  jawOpen: GAPE,
  skeleton,
  flesh,
  fur: null,
  paint,
  parts,
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.03 && y > k.j('Head')[1] - 0.06 ? 1.8 : 1),
  clips: CLIPS,
  manner: { bow: 0.6, tail: 0, wag: 7, wagRate: 0.35, graze: 46 },
  gaits: { walk: { tip: 12, curl: 28 }, trot: { tip: 13, curl: 34 }, canter: { tip: 14, curl: 34 }, gallop: { tip: 16, curl: 38 }, slink: { tip: 11, curl: 30 }, stalk: { tip: 8, curl: 22 } },
  wear: GEAR,
});
