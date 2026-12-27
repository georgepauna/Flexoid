import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { type Sink, sweep } from '../core/builder';
import { lerp, smoothstep } from '../core/math';
import { sheet } from '../core/prims';
import { carried, HUNTING, QUADRUPED } from './clips/quadruped';
import type { Flesh } from './flesh';
import { Gait, stride } from './gait';
import { curve, type Kit, type RingPoint } from './kit';
import { APose, blinks, hold, keys, LegPose, ramp, wave } from './pose';
import { quadruped, QuadJoints, shaped, Skel, V3 } from './skel';
import type { AnimalClip, ClipContext, ClipKind, SliderDef, Traits } from './types';

/** What bears and pandas have in common: the heavy trunk on flat soles, the broad face with small eyes, the claws, the fur. */
export const URSID_SLIDERS: Record<string, SliderDef> = {
  legs: { label: 'Legs', min: 0.65, max: 1.3 },
  trunk: { label: 'Length', min: 0.75, max: 1.25 },
  bulk: { label: 'Bulk', min: 0.65, max: 1.4 },
  belly: { label: 'Belly', min: 0, max: 2.2 },
  hump: { label: 'Hump', min: 0, max: 1.8 },
  neck: { label: 'Neck', min: 0.6, max: 1.8 },
  head: { label: 'Head', min: 0.7, max: 1.6 },
  muzzle: { label: 'Muzzle', min: 0.5, max: 1.5 },
  cheeks: { label: 'Cheeks', min: 0.5, max: 1.8 },
  brow: { label: 'Forehead', min: 0, max: 2 },
  ears: { label: 'Ears', min: 0.55, max: 2 },
  paws: { label: 'Paws', min: 0.75, max: 1.4 },
  claws: { label: 'Claws', min: 0.3, max: 1.7 },
  fur: { label: 'Fur', min: 0, max: 1.8 },
};

/** How big its head is drawn: more than life, and more so in a cartoon. */
export const headOf = (t: Traits): number => 1.12 * t.body.head * (1 + 0.2 * t.toon);
const legOf = (w: number): number => 1.08 * (0.6 + 0.4 * w);

/** The mouth: the same slit for `Flesh.mouth` and for the lips the paint lays round it, which is what keeps their edge clean. */
const mouthOf = (h: (x: number, y: number, z: number) => V3, mz: number, hs: number) => ({ corner: h(0, -0.016, 0.1), tip: h(0, -0.024, 0.13 + 0.1 * mz), open: 9, gap: 0.0055 * hs });
/** How much of a place is lip, 0 to 1. */
export function lips(p: { x: number; y: number; z: number }, h: (x: number, y: number, z: number) => V3, mz: number, hs: number): number {
  const m = mouthOf(h, mz, hs), dy = m.tip[1] - m.corner[1], dz = m.tip[2] - m.corner[2], l = Math.hypot(dy, dz), y = p.y - m.corner[1], z = p.z - m.corner[2], f = (y * dy + z * dz) / l, n = Math.abs((y * dz - z * dy) / l), d = f < 0 ? Math.hypot(f * 0.6, n) - m.gap / 2 : n - m.gap / 2 - f * Math.tan((m.open * Math.PI) / 360);
  return 1 - smoothstep(0.003 * hs, 0.0055 * hs, d);
}
/** Where things are on a body, for the paint, which is told its traits only: the head's own places by `h`, any joint by `j`. */
export function places(q: QuadJoints): (t: Traits) => { hs: number; h: (x: number, y: number, z: number) => V3; j: (n: string) => V3 } {
  const made = new WeakMap<Traits, { hs: number; h: (x: number, y: number, z: number) => V3; j: (n: string) => V3 }>();
  return (t) => {
    let m = made.get(t);
    if (!m) { const s = ursidSkeleton(q, t), hs = headOf(t), o = s.j('Head'); made.set(t, (m = { hs, h: (x, y, z) => [o[0] + x * hs, o[1] + y * hs, o[2] + z * hs], j: (n) => s.j(n) })); }
    return m;
  };
}

export function ursidSkeleton(q: QuadJoints, t: Traits, tail = 1): Skel {
  const b = t.body;
  return quadruped(shaped(q, { legs: b.legs, trunk: b.trunk, neck: b.neck, tail, head: headOf(t), wide: 0.55 + 0.45 * b.bulk }));
}

/** The whole body. `tail` draws the tail (a stump if it is left out). */
export function ursidFlesh(k: Kit, tail?: (f: Flesh) => void): void {
  const f = k.flesh, w = k.b('bulk'), hs = headOf(k.traits), mz = k.b('muzzle'), brow = k.b('brow'), ck = k.b('cheeks'), hump = k.b('hump'), belly = k.b('belly'), fat = 0.012 * k.b('fur'), th = legOf(w), pw = k.b('paws');
  f.cell = 0.0142;
  const [, by, bz] = k.j('Body'), [, hy] = k.j('Hips'), [, cy, cz] = k.j('Chest'), [, , tz] = k.j('LeftThigh');
  // the trunk: a barrel that is widest at the belly, a broad round rump, a deep breast
  f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.05, keys: [
    { p: [0, hy - 0.045, tz - 0.115], r: [0.08 * w, 0.085] },
    { p: [0, hy - 0.05, tz - 0.03], r: [0.142 * w + fat, 0.125 + fat, 0.125 * w] },
    { p: [0, by - 0.07, bz - 0.1], r: [(0.15 + 0.014 * belly) * w + fat, 0.125 + fat, (0.13 + 0.036 * belly) * w + fat] },
    { p: [0, by - 0.075, bz + 0.03], r: [(0.154 + 0.012 * belly) * w + fat, 0.13 + fat, (0.137 + 0.034 * belly) * w + fat] },
    { p: [0, cy - 0.065, cz + 0.05], r: [0.148 * w + fat, 0.135 + fat, 0.158 * w + fat] },
    { p: [0, cy - 0.07, cz + 0.17], r: [0.115 * w + fat, 0.107 + fat, 0.132 * w + fat] },
  ] });
  // the hump: muscle over the shoulder blades, the highest place of it
  if (hump > 0.02) f.tube({ part: 'hump', bones: ['Chest'], k: 0.07, keys: [
    { p: [0, cy + 0.03 + 0.038 * hump, cz + 0.105], r: [0.066 * w, 0.045 + 0.02 * hump] },
    { p: [0, cy + 0.036 + 0.045 * hump, cz + 0.035], r: [0.088 * w, 0.055 + 0.022 * hump] },
    { p: [0, cy + 0.02 + 0.026 * hump, cz - 0.045], r: [0.07 * w, 0.045 + 0.014 * hump] },
  ] });
  // the neck, as wide as the head behind its cheeks
  const n = [1, 2, 3].map((i) => k.j(`Neck${i}`)), h = k.local('Head', hs), nk = 0.55 + 0.45 * w, thin = 1 / Math.sqrt(Math.max(1, k.b('neck')));
  f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'], k: 0.055, keys: [
    { p: [0, n[0][1] - 0.05, n[0][2] - 0.06], r: [0.118 * nk + fat, 0.12] },
    { p: [0, n[1][1] - 0.03, n[1][2] - 0.01], r: [(0.1 * nk + fat) * thin, 0.092 * thin + fat, 0.105 * thin + fat] },
    { p: [0, n[2][1] - 0.012, n[2][2]], r: [(0.088 * nk + fat) * thin, 0.08 * thin + fat, 0.09 * thin + fat] },
    { p: h(0, 0.02, 0.015), r: [0.074 * hs, 0.066 * hs] },
  ] });
  // the head: a wide skull, a ruff of cheeks, a brow that drops to a square muzzle (tubes all, from the front back, as the fur lies)
  f.tube({ part: 'head', bones: ['Head'], k: 0.03 * hs, keys: [
    { p: h(0, 0.04, 0.085), r: [0.07 * hs, 0.056 * hs] },
    { p: h(0, 0.043, 0.04), r: [0.092 * hs, 0.071 * hs] },
    { p: h(0, 0.034, -0.01), r: [0.078 * hs, 0.063 * hs] },
  ] });
  if (brow > 0.02) f.tube({ part: 'head', bones: ['Head'], k: 0.035 * hs, keys: [{ p: h(0, 0.055 + 0.016 * brow, 0.09), r: [0.05 * hs, (0.024 + 0.01 * brow) * hs] }, { p: h(0, 0.055 + 0.016 * brow, 0.05), r: [0.05 * hs, (0.024 + 0.01 * brow) * hs] }] });
  const mw = 0.85 + 0.15 / Math.max(0.5, mz);
  f.tube({ part: 'muzzle', bones: ['Head'], k: 0.026 * hs, e: 2.7, cap: 0.75, keys: [
    { p: h(0, 0.022, 0.085), r: [0.056 * hs * mw, 0.036 * hs, 0.046 * hs] },
    { p: h(0, 0.011, 0.1 + 0.05 * mz), r: [0.045 * hs * mw, 0.033 * hs, 0.037 * hs] },
    { p: h(0, 0.008, 0.105 + 0.1 * mz), r: [0.04 * hs * mw, 0.033 * hs, 0.03 * hs] },
  ] });
  f.tube({ part: 'muzzle', bones: ['Jaw'], k: 0.02 * hs, e: 2.4, cap: 0.8, keys: [
    { p: h(0, -0.026, 0.06), r: [0.05 * hs * mw, 0.026 * hs] },
    { p: h(0, -0.036, 0.1 + 0.04 * mz), r: [0.034 * hs * mw, 0.018 * hs] },
    { p: h(0, -0.036, 0.1 + 0.083 * mz), r: [0.026 * hs * mw, 0.0165 * hs] },
  ] });
  f.both(() => {
    f.tube({ part: 'cheek', bones: ['Head'], k: 0.032 * hs, side: [1, 0.3, 0.3], keys: [
      { p: h(0.036 + 0.014 * ck, 0.012, 0.066), r: [(0.022 + 0.018 * ck) * hs, 0.047 * hs] },
      { p: h(0.038 + 0.021 * ck, 0.006, 0.026), r: [(0.026 + 0.026 * ck) * hs + fat * 0.6, (0.05 + 0.01 * ck) * hs] },
    ] });
    // the brow over the eye, the hollow it lies in, the lips over the jaw
    f.ball({ part: 'head', bone: 'Head', at: h(0.042, 0.079, 0.1), r: [0.027 * hs, 0.014 * hs, 0.022 * hs], k: 0.02 * hs, turn: [0, 0, -14] });
    f.dig({ cut: 'socket', at: h(0.045, 0.056, 0.115), r: 0.014 * hs, k: 0.01 * hs });
    f.crease([h(0.05 * mw, 0.012, 0.088), h(0.041 * mw, -0.006, 0.1 + 0.05 * mz), h(0.028 * mw, -0.012, 0.1 + 0.105 * mz)], 0.008 * hs, -0.004 * hs, null);
    f.crease([h(0.03, 0.045, 0.14), h(0.05, 0.02, 0.105), h(0.066, -0.01, 0.095)], 0.009 * hs, 0.004 * hs, null);
  });
  f.mouth(mouthOf(h, mz, hs));
  f.crease([h(0, 0.125, 0.05), h(0, 0.1, 0.1), h(0, 0.06, 0.13)], 0.01 * hs, 0.005 * hs);

  // the legs: thick from top to bottom, on broad flat feet
  f.both(() => {
    const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j));
    f.limb('fore', 0.05, () => {
      f.tube({ part: 'foreleg', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], side: [1, 0, 0], k: 0.02, keys: [
        { p: [sh[0] * 0.7, sh[1] + 0.09, sh[2] - 0.05], r: [0.052 * w, 0.095] },
        { p: [sh[0], sh[1], sh[2] - 0.035], r: [0.066 * w, 0.088] },
        { p: [el[0] + 0.004, el[1] + 0.01, el[2] + 0.016], r: [0.06 * th, 0.066, 0.07] },
        { p: [el[0] + 0.002, (el[1] + wr[1]) / 2, (el[2] + wr[2]) / 2 + 0.004], r: [0.053 * th, 0.054, 0.058] },
        { p: [wr[0], wr[1] + 0.004, wr[2]], r: [0.048 * th, 0.047, 0.044] },
        { p: [ba[0], ba[1] + 0.012, ba[2] - 0.02], r: [0.05 * th, 0.032] },
      ] });
      paw(f, ba, 'LeftPaw', pw, 1);
    });
    f.limb('hind', 0.055, () => {
      f.tube({ part: 'hindleg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot'], side: [1, 0, 0], k: 0.02, keys: [
        { p: [hp[0] * 0.8, hp[1] + 0.01, hp[2] + 0.005], r: [0.075 * w, 0.115] },
        { p: [kn[0] - 0.002, (hp[1] + kn[1]) / 2, (hp[2] + kn[2]) / 2 - 0.02], r: [0.074 * w, 0.105] },
        { p: [kn[0] + 0.004, kn[1] - 0.005, kn[2] - 0.045], r: [0.062 * th, 0.075] },
        { p: [ho[0], (kn[1] + ho[1]) / 2 - 0.01, (kn[2] + ho[2]) / 2 - 0.015], r: [0.05 * th, 0.055] },
        { p: [ho[0], ho[1] + 0.012, ho[2] + 0.012], r: [0.045 * th, 0.045] },
      ] });
      // the sole, from the heel to the toes
      f.tube({ part: 'paw', bones: ['LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.02, keys: [
        { p: [ho[0], 0.036, ho[2] - 0.004], r: [0.038 * pw, 0.036] },
        { p: [(ho[0] + bt[0]) / 2, 0.036, (ho[2] + bt[2]) / 2], r: [0.043 * pw, 0.038, 0.034] },
        { p: [bt[0], 0.034, bt[2]], r: [0.05 * pw, 0.034, 0.032] },
      ] });
      paw(f, bt, 'LeftToe', pw * 0.95, 0.85);
    });
    // the muscles are drawn in: the edge of the shoulder, the haunch, the fold of the elbow
    f.crease([[sh[0] + 0.02, sh[1] + 0.15, sh[2] - 0.13], [sh[0] + 0.05, sh[1] + 0.03, sh[2] - 0.135], [el[0] + 0.05, el[1] + 0.02, el[2] - 0.06]], 0.016, 0.01);
    f.crease([[hp[0] + 0.02, hp[1] + 0.1, hp[2] + 0.1], [hp[0] + 0.05, hp[1] - 0.03, hp[2] + 0.125], [kn[0] + 0.05, kn[1] + 0.03, kn[2] + 0.035]], 0.017, 0.01);
    f.crease([[sh[0] + 0.05, sh[1] - 0.03, sh[2] + 0.05], [el[0] + 0.05, el[1] + 0.04, el[2] + 0.03], [el[0] + 0.05, el[1] + 0.03, el[2] - 0.05]], 0.014, 0.007);
  });
  f.finer('y', 0, 0.075, 1.5);
  f.finer('y', h(0, 0.08, 0)[1], h(0, 0.17, 0)[1], 1.6);
  f.finer('z', h(0, 0, 0.07)[2], h(0, 0, 0.24)[2], 1.7);
  if (tail) tail(f);
  else { const [t0, t1] = [k.j('Tail1'), k.j('Tail2')]; f.tube({ part: 'tail', bones: ['Hips', 'Tail1', 'Tail2'], k: 0.03, keys: [{ p: [0, t0[1], t0[2] + 0.02], r: 0.036 }, { p: t0, r: 0.032 }, { p: [0, t1[1] - 0.012, t1[2] - 0.008], r: 0.024 }] }); }
}

/** A broad foot with five toes in a shallow bow. */
function paw(f: Flesh, [x, , z]: V3, bone: string, w: number, long: number): void {
  f.ball({ part: 'paw', bone, at: [x, 0.036, z + 0.002], r: [0.057 * w, 0.034, 0.05 * long], k: 0.018 });
  for (const [dx, dz, r] of [[-0.043, 0.02, 0.0135], [-0.0225, 0.036, 0.0155], [0, 0.041, 0.016], [0.0225, 0.036, 0.0155], [0.043, 0.02, 0.0135]]) f.ball({ part: 'paw', bone, at: [x + dx * w, 0.024, z + dz * long], r: [r * w, 0.0205, 0.0235], k: 0.005 });
}

/** A round ear of the head's own skin, thick with fur and hollow in front. */
export function roundEar(k: Kit, at: V3, r: number, out = 24, thick = 0.46): void {
  const f = k.flesh;
  f.both(() => {
    f.ball({ part: 'ear', bone: 'LeftEar', at, r: [r, r * 1.02, r * thick], k: 0.012, turn: [-8, out, -14] });
    const a = (out * Math.PI) / 180;
    f.dig({ cut: 'ear', at: [at[0] + Math.sin(a) * r * 0.5, at[1] + r * 0.02, at[2] + Math.cos(a) * r * 0.52], r: [r * 0.62, r * 0.66, r * 0.42], turn: [-8, out, -14], k: 0.006 });
  });
}

export function ursidParts(k: Kit): void {
  const hs = headOf(k.traits), h = k.local('Head', hs), mz = k.b('muzzle'), head = k.on('Head'), jaw = k.on('Jaw'), cl = k.b('claws'), pw = k.b('paws');
  k.eye({ at: h(0.0435, 0.056, 0.114), r: 0.0142 * hs, dir: [0.34, 0.02, 1], iris: 0.84, pupil: 0.56, lid: 20, slant: -9 });
  const nw = 0.022 * hs;
  k.bead('nose', h(0, 0.026, 0.123 + 0.1 * mz), [nw, 0.0165 * hs, 0.0155 * hs], head, { rows: 9, cols: 16, warp: (p) => { p.x *= 1 + 0.22 * p.y; if (p.z > 0.1) p.z -= 0.4 * Math.exp(-(((Math.abs(p.x) - 0.52) / 0.22) ** 2) - ((p.y + 0.05) / 0.32) ** 2); if (p.y < 0) p.x *= 1 - 0.25 * p.y * p.y; } });
  k.teeth([h(0.022, -0.009, 0.1 + 0.092 * mz), h(0.03, -0.008, 0.1 + 0.04 * mz)], 5, (f) => hs * (f < 0.1 ? 0.0135 : 0.0045), [0, -1, 0], 'Head');
  k.teeth([h(0.018, -0.037, 0.1 + 0.084 * mz), h(0.026, -0.035, 0.1 + 0.04 * mz)], 5, (f) => hs * (f < 0.1 ? 0.012 : 0.0045), [0, 1, 0], 'Jaw');
  k.cord('tongue', [h(0, -0.028, 0.085), h(0, -0.029, 0.1 + 0.05 * mz), h(0, -0.034, 0.1 + 0.09 * mz)], [0.006 * hs, 0.02 * hs], jaw);
  // long claws that do not draw in, the fore ones the longest
  for (const [bone, j, l, len] of [['Paw', 'LeftPaw', 1, 0.046], ['Toe', 'LeftToe', 0.85, 0.03]] as const) { const [x, , z] = k.j(j); k.claws(bone, [[-0.043, 0.036], [-0.0225, 0.053], [0, 0.058], [0.0225, 0.053], [0.043, 0.036]].map(([dx, dz]) => [x + dx * pw, 0.026, z + dz * l] as V3), len * cl, 0.0072 * (0.7 + 0.3 * cl), { drop: 0.42 }); }
  // where a hat stands (on the crown between the ears, a little ahead of them) and what it carries hangs
  const top = k.flesh.hit(h(0, 0.05, 0.05), [0, 1, 0]);
  if (top) k.anchor('hat', { bone: 'Head', at: top, up: [0, 1, 0.1], r: 0.066 * hs });
  k.anchor('mouth', { bone: 'Jaw', at: h(0, -0.022, 0.1 + 0.062 * mz), r: 0.036 * hs });
  // a collar goes round behind the ears and up to the throat: so thick a neck cut straight across would hang it between the forelegs
  const nk = [1, 2, 3].map((i) => new Vector3(...k.j(`Neck${i}`))), na = new Vector3(...k.j('Head')).sub(nk[0]).normalize().add(new Vector3(0, 0.2, 0)).normalize(), round = k.ring(nk[1].clone().lerp(nk[2], 0.4), na, 16), nc = round.reduce((a, q) => a.add(q.p), new Vector3()).multiplyScalar(1 / 16).setX(0);
  k.anchor('neck', { bone: 'Neck2', at: nc, up: [0, na.z, -na.y], ahead: na, r: round.reduce((a, q) => a + q.p.distanceTo(nc), 0) / 16 });
  ursidFur(k);
  remember(k);
}

/** The fur where it is long: over all of the trunk in broad flat clumps, and in a fringe under the throat and the belly, behind the legs, round the cheeks and over the hump. */
function ursidFur(k: Kit): void {
  const fur = k.b('fur'), hs = headOf(k.traits), h = k.local('Head', hs), cheek = h(0, 0.045, 0.075);
  if (fur < 0.15) return;
  const o = { wide: 0.024, thick: 0.3, belly: 0.4, points: 4 }, down = (back: number) => (_p: unknown, n: { x: number; y: number; z: number }): V3 => [n.x * 0.2, -1, -back];
  // clumps that lie flat, one over the next
  k.shag((q) => (q.part === 'trunk' && q.s > 0.04 ? 0.85 : q.part === 'neck' && q.s < 0.8 ? 0.85 : q.part === 'hindleg' && q.s < 0.45 ? 0.8 : q.part === 'foreleg' && q.s < 0.42 ? 0.8 : 0) * (q.n.y < -0.5 ? 0 : 1), { ...o, len: 0.085 * (0.6 + 0.4 * fur), gap: 0.05, rise: 0.05, droop: 0.05, way: (_p, n) => [n.x * 0.2, -0.75 - 0.4 * Math.abs(n.x), -0.55 - 1.4 * Math.max(0, n.y)] });
  k.shag((q) => (q.part === 'hump' ? 0.9 : 0), { ...o, len: 0.06 * (0.6 + 0.4 * fur), wide: 0.02, gap: 0.04, rise: 0.03, droop: 0.22, seed: 5, way: (_p, n) => [n.x * 0.9, -0.35 * Math.abs(n.x), -1] });
  // and the fringes, that stand out
  const under = (q: { part: string; s: number; n: Vector3 }) => ((q.part === 'trunk' || q.part === 'neck') && q.n.y < -0.35 && q.s > 0.2 ? 0.85 : 0), breast = (q: { part: string; n: Vector3 }) => q.n.z > 0.12 || q.part === 'neck';
  k.shag((q) => (breast(q) ? 0 : under(q)), { ...o, len: 0.06 * fur, wide: 0.02, gap: 0.034, rise: 0.4, way: down(0.45), seed: 1 });
  // (flatter on the breast and the throat, where things are worn)
  k.shag((q) => (breast(q) ? under(q) : 0), { ...o, len: 0.06 * fur, wide: 0.02, gap: 0.036, rise: 0.1, way: down(0.3), seed: 7 });
  k.shag((q) => (q.part === 'foreleg' && q.s > 0.35 && q.s < 0.78 && q.n.z < -0.3 ? 0.9 : q.part === 'hindleg' && q.s < 0.75 && q.n.z < -0.45 ? 0.9 : 0), { ...o, len: 0.055 * fur, wide: 0.018, gap: 0.03, rise: 0.3, way: down(0.35), seed: 2 });
  k.shag((q) => ((q.part === 'head' || q.part === 'cheek') && q.z < cheek[2] && q.y < cheek[1] + 0.01 && Math.abs(q.n.x) > 0.25 ? 0.95 : 0), { ...o, len: 0.05 * hs * (0.5 + 0.5 * fur), wide: 0.019 * hs, gap: 0.027 * hs, rise: 0.24, seed: 3, way: () => [0, -1, -0.75] });
}

// ---- what they wear -----------------------------------------------------------------------------------------------------------------------------
const coats = new WeakMap<Kit, Sink>();
/** The fur that would stick out through what is worn is pressed flat under it: every lock's points `near` the ones given. */
export function tuck(k: Kit, pts: Vector3[], near: number): void {
  const s = coats.get(k), cells = new Map<string, Vector3[]>(), c = (v: number) => Math.floor(v / near), p = new Vector3(), low = new Vector3(Infinity, Infinity, Infinity), high = low.clone().negate();
  if (!s) return;
  for (const q of pts) { const n = `${c(q.x)},${c(q.y)},${c(q.z)}`; cells.set(n, [...(cells.get(n) ?? []), q]); low.min(q); high.max(q); }
  low.addScalar(-near);
  high.addScalar(near);
  const under = (): boolean => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let d = -1; d <= 1; d++) for (const q of cells.get(`${c(p.x) + a},${c(p.y) + b},${c(p.z) + d}`) ?? []) if (q.distanceTo(p) < near) return true; return false; };
  for (const t of k.tags) if (t.on === 'lock' && t.sink === 'coat') for (let i = t.from; i < t.to; i++) {
    p.set(s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]);
    if (p.x < low.x || p.y < low.y || p.z < low.z || p.x > high.x || p.y > high.y || p.z > high.z || !under()) continue;
    const q = k.flesh.onto(p);
    q.p.addScaledVector(q.n, -0.004);
    [s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]] = [q.p.x, q.p.y, q.p.z];
  }
}
/** `Kit.strap` with the fur pressed down under it. */
export function belt(k: Kit, channel: string, at: V3 | Vector3, normal: V3 | Vector3, o: Parameters<Kit['strap']>[3]): RingPoint[] {
  const out = k.strap(channel, at, normal, o), pts = out.flatMap((q, i) => (o.arc && i === out.length - 1 ? [q.p] : [q.p, q.p.clone().lerp(out[(i + 1) % out.length].p, 0.5)]));
  tuck(k, pts, Math.max(o.wide * 0.75, 0.022));
  return out;
}
/** `Kit.cover` with the fur pressed down under it. */
export function cloth(k: Kit, channel: string, line: V3[], o: Parameters<Kit['cover']>[2]): Vector3[][] {
  const g = k.cover(channel, line, o), pts = g.flatMap((r, i) => r.flatMap((p, j) => [p, ...(j + 1 < r.length ? [p.clone().lerp(r[j + 1], 0.5)] : []), ...(i + 1 < g.length ? [p.clone().lerp(g[i + 1][j], 0.5)] : [])]));
  tuck(k, pts, 0.03);
  return g;
}
/** The trunk's middle line between two places, 0 where the rump ends and 1 at the breast: longer than `backLine`, which goes from joint to joint. */
export function spine(k: Kit, from: number, to: number, n = 6): V3[] {
  const z0 = k.j('LeftThigh')[2] - 0.1, z1 = k.j('Chest')[2] + 0.14, y = k.j('Body')[1] - 0.07;
  return Array.from({ length: n }, (_, i) => { const z = lerp(z0, z1, lerp(from, to, i / (n - 1))), top = k.flesh.hit([0, y, z], [0, 1, 0], 2, true), low = k.flesh.hit([0, y, z], [0, -1, 0], 2, true); return [0, top && low ? top.y * 0.52 + low.y * 0.48 : y, z] as V3; });
}
/** A piece laid on the body round a place: a plate, a pocket, a badge. `r` is half its width and height, `square` 0 round to 1 with corners, `bulge` how far its middle stands out. Gives points of its outside by place on it (-1 to 1). */
export function patch(k: Kit, channel: string, at: V3 | Vector3, o: { r: [number, number]; up?: Vector3; square?: number; off?: number; thick: number; bulge?: number; hem?: string; edge?: number; skin?: Skin | ((p: Vector3) => Skin); rows?: number; cols?: number; trunk?: boolean }): (u: number, v: number, lift?: number) => RingPoint {
  const c = k.flesh.onto(at, o.trunk), y = (o.up ?? new Vector3(0, 1, 0)).clone(), rows = o.rows ?? 5, cols = k.n(o.cols ?? 20), e = 2 + 8 * (o.square ?? 0), off = (o.off ?? 0.004) + o.thick;
  y.addScaledVector(c.n, -y.dot(c.n)).normalize();
  const x = new Vector3().crossVectors(y, c.n), skin = o.skin ?? k.skinAt, place = (u: number, v: number, lift = 0): RingPoint => {
    const q = k.flesh.onto(c.p.clone().addScaledVector(x, u * o.r[0]).addScaledVector(y, v * o.r[1]), o.trunk), n = q.n.lerp(c.n, 0.4).normalize();
    return { p: q.p.addScaledVector(n, off + lift + (o.bulge ?? 0) * Math.max(0, 1 - (u * u + v * v) * 0.9)), n };
  };
  const round = (a: number): [number, number] => { const p = Math.cos(a), q = Math.sin(a), l = Math.pow(Math.pow(Math.abs(p), e) + Math.pow(Math.abs(q), e), -1 / e); return [p * l, q * l]; };
  sheet(k.sink(channel), rows, cols, (u, v, out) => { const [p, q] = round(u * Math.PI * 2); out.copy(place(p * Math.max(0.01, v), q * Math.max(0.01, v)).p); }, (p) => (typeof skin === 'function' ? skin(p) : skin), c.n, true);
  const w = o.edge ?? o.thick * 0.8, rim = Array.from({ length: cols }, (_, i) => { const [p, q] = round((i / cols) * Math.PI * 2), m = place(p, q); return m.p.addScaledVector(m.n, -w * 0.45); });
  sweep(k.sink(o.hem ?? channel), rim, w, skin, { closed: true, cols: 6 });
  return place;
}
/** A flat ribbon through points: `wide` across, lying against `n`. */
export function ribbon(k: Kit, channel: string, pts: (V3 | Vector3)[], wide: number | ((f: number) => number), thick: number, n: Vector3, skin: Skin | ((p: Vector3) => Skin) = k.skinAt): void {
  const c = curve(pts.map((p) => (Array.isArray(p) ? new Vector3(...p) : p))), m = Math.max(5, pts.length * 3), line = Array.from({ length: m + 1 }, (_, i) => c(i / m));
  sweep(k.sink(channel), line, (f) => [thick, typeof wide === 'number' ? wide : wide(f)], skin, { cols: 8, caps: true, up: n });
}
/** A way down over the body's front or side from a place: points `len` apart in all, `off` out from the skin at least; `lay` keeps it on the skin. */
export function hang(k: Kit, from: Vector3, dir: Vector3, len: number, off: number, n = 5, lay = false): Vector3[] {
  const out = [from.clone()], d = dir.clone().normalize();
  for (let i = 1; i <= n; i++) { const p = out[i - 1].clone().addScaledVector(d, len / n), q = k.flesh.onto(p, !lay), high = p.clone().sub(q.p).dot(q.n); if (lay || high < off) p.copy(q.p).addScaledVector(q.n, lay ? Math.max(off, high * 0.35) : off); out.push(p); }
  return out;
}
/** The skull without its ears, as a cap has it: its middle, and how far it reaches from there. */
export function skull(k: Kit): { c: Vector3; r: V3; hs: number } {
  const hs = headOf(k.traits), h = k.local('Head', hs), c = new Vector3(...h(0, 0.062, 0.035)), up = k.flesh.hit(c, [0, 1, 0]), out = k.flesh.hit(c, [1, 0, 0]), z = k.flesh.hit(h(0, 0.09, 0.04), [0, 0, 1]);
  return { c, hs, r: [(out ? out.x : 0.09 * hs) * 1.0, up ? up.y - c.y : 0.055 * hs, Math.max(0.075 * hs, z ? z.z - c.z : 0.08 * hs)] };
}
/** A cap that fits the skull: `off` out from it, `tall` its height over the skull's, `tilt` its rim up in front; the ears come through it. `rows` heights of its profile. */
export function cap(k: Kit, channel: string, o: { off: number; tall?: number; tilt?: number; point?: number; cols?: number }): { m: Matrix4; rim: Vector3[]; at: (a: number, v: number, lift?: number) => Vector3; skin: Skin; hs: number } {
  const { c, r, hs } = skull(k), m = new Matrix4().makeRotationX(((o.tilt ?? 12) * -Math.PI) / 180).setPosition(c), skin = k.on('Head'), cols = k.n(o.cols ?? 32), s = [r[0] + o.off, r[1] * (o.tall ?? 1) + o.off, r[2] + o.off], R = 9;
  const at = (a: number, v: number, lift = 0): Vector3 => { const f = Math.min(1, v) * Math.PI * 0.5, w = Math.pow(Math.cos(f), o.point ?? 0.9), n = new Vector3(Math.sin(a) * w, Math.sin(f), Math.cos(a) * w); return new Vector3(Math.sin(a) * w * s[0], Math.sin(f) * s[1], Math.cos(a) * w * s[2]).addScaledVector(n, lift).applyMatrix4(m); };
  sheet(k.sink(channel), R, cols, (u, v, out) => out.copy(at(u * Math.PI * 2, v * 0.995)), () => skin, (p) => p.clone().sub(c), true);
  return { m, skin, hs, at, rim: Array.from({ length: cols }, (_, i) => at((i / cols) * Math.PI * 2, 0)) };
}
/** An edge round each ear where it comes through a cap or a brim. */
export function earholes(k: Kit, channel: string, wide: number, down = 0.3): void {
  const hs = headOf(k.traits), e = k.b('ears'), [x, y, z] = k.local('Head', hs)(0.064 + 0.008 * e, 0.102 + 0.013 * e, 0.012), r = 0.032 * e * hs, skin = k.on('Head');
  k.sides((s) => {
    const d = new Vector3(0.62 * s, 0.8, -0.05).normalize(), a = new Vector3(0.8 * s, -0.62, 0), b = new Vector3(0, 0, 1), c = new Vector3(x * s, y, z).addScaledVector(d, -r * down);
    sweep(k.sink(channel), Array.from({ length: 20 }, (_, i) => c.clone().addScaledVector(a, Math.cos((i / 10) * Math.PI) * r * 1.03).addScaledVector(b, Math.sin((i / 10) * Math.PI) * r * 0.66)), wide, skin, { closed: true, cols: 6, up: d });
  });
}
/** What holds a hat: a thin band from under its brim down behind the cheeks and round the throat. */
export function chinstrap(k: Kit, channel: string, wide: number, from = 48): RingPoint[] {
  const hs = headOf(k.traits);
  return belt(k, channel, k.local('Head', hs)(0, 0.02, 0.046), [0, 0.12, 1], { wide: wide * hs, thick: 0.004 * hs, arc: [from, 360 - from], skin: k.skinAt });
}
/** A round stud with its shine. */
export function stud(k: Kit, channel: string, q: RingPoint, r: number, skin: Skin = k.skinAt(q.p)): void {
  k.bead(channel, q.p, [r, r, r * 0.55], skin, { rows: 5, cols: 9, turn: [-Math.asin(Math.max(-1, Math.min(1, q.n.y))) / DEG, Math.atan2(q.n.x, q.n.z) / DEG, 0] });
}

// ---- how they move ------------------------------------------------------------------------------------------------------------------------------
/** Points of the trunk's skin by animal, to know in a clip how low a body lies that sits up, rolls or stands on its head. */
const bodies = new WeakMap<Skel, { skin: { at: Vector3; bones: [number, number][] }[]; nose: Vector3 }>();
function remember(k: Kit): void {
  const m = k.skinMesh!, limb = new Set(k.skel.legs.flatMap((l) => [...l.bones, l.toe, ...(l.blade ? [l.blade] : [])]).concat(k.skel.roles.tail).map((n) => k.skel.index[n])), own: number[] = [];
  for (let v = 0; v < m.form.length; v++) if (!limb.has(m.si[v * 4])) own.push(v);
  const step = Math.max(1, Math.floor(own.length / 260));
  const nose = new Vector3(...k.local('Head', headOf(k.traits))(0, -0.012, 0.118 + 0.1 * k.b('muzzle')));
  coats.set(k, k.sink('coat'));
  bodies.set(k.skel, { nose, skin: own.filter((_, i) => i % step === 0).map((v) => ({ at: new Vector3(m.pos[v * 3], m.pos[v * 3 + 1], m.pos[v * 3 + 2]), bones: [0, 1, 2, 3].filter((e) => m.sw[v * 4 + e] > 0).map((e) => [m.si[v * 4 + e], m.sw[v * 4 + e]] as [number, number]) })) });
}
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1), DEG = Math.PI / 180;
/** The bones of a pose as the solver will have them (all but the legs, which it brings to where their feet are asked). */
class Body {
  private q: Quaternion[] = [];
  private o: Vector3[] = [];
  constructor(private p: APose, private a: ClipContext) {
    const s = p.skel, t = new Quaternion();
    s.names.forEach((n, i) => {
      const own = p.turns.get(n)?.clone() ?? new Quaternion(), up = s.parent[i];
      if (up < 0) own.premultiply(t.setFromAxisAngle(Z, p.roll * DEG)).premultiply(t.setFromAxisAngle(X, -p.up * DEG)).premultiply(t.setFromAxisAngle(Y, p.left * DEG));
      this.q[i] = up < 0 ? own : this.q[up].clone().multiply(own);
      this.o[i] = up < 0 ? s.at[i].clone().add(new Vector3(p.x, p.y, p.z).multiplyScalar(a.L)) : s.at[i].clone().sub(s.at[up]).applyQuaternion(this.q[up]).add(this.o[up]);
    });
  }
  /** Where a place of the standing animal is that moves with a bone (its joint, if no place is given). */
  at(bone: string, place?: V3 | Vector3): Vector3 {
    const i = this.p.skel.index[bone];
    if (!place) return this.o[i].clone();
    return (Array.isArray(place) ? new Vector3(...place) : place.clone()).sub(this.p.skel.at[i]).applyQuaternion(this.q[i]).add(this.o[i]);
  }
  lowest(): number {
    let low = Infinity;
    for (const b of bodies.get(this.p.skel)?.skin ?? []) low = Math.min(low, b.bones.reduce((y, [i, w]) => y + w * this.at(this.p.skel.names[i], b.at).y, 0));
    return isFinite(low) ? low : 0;
  }
  /** The end of the muzzle. */
  nose(): Vector3 {
    return this.at('Head', bodies.get(this.p.skel)?.nose);
  }
  /** The foot of a leg brought to a place, hanging from it as a hand does. */
  reach(id: string, to: Vector3, o: Partial<LegPose> = {}): this {
    const l = this.p.skel.legs.find((q) => q.id === id)!, r = this.p.skel.at[this.p.skel.index[l.toe]], { L } = this.a;
    this.p.leg(id, { out: ((to.x - r.x) * l.side) / L, up: (to.y - r.y) / L, ahead: (to.z - r.z) / L, flat: 0, free: 0, ...o });
    return this;
  }
}
/** The trunk let down (or lifted) until its lowest place is on the ground, `k` of the way, and never further. */
function settle(p: APose, a: ClipContext, k = 1, sink = 0.02): void {
  const y = -new Body(p, a).lowest() / a.L - sink;
  p.y += Math.max(k * y, y);
}
/** The muzzle brought down to `over` leg lengths off the ground, `k` of the way, pointing `pitch` degrees down: a short thick neck bends only so far, and the forehand comes down for the rest. */
function stoop(p: APose, a: ClipContext, k: number, over = 0.04, pitch = 48): void {
  if (k <= 0) return;
  const put = (q: APose, u: number, m: number): APose => {
    const d = Math.max(0, (u - 0.3) / 0.7) * m;
    q.y -= 0.42 * d;
    q.z -= 0.06 * d;
    q.up -= 17 * d;
    q.neck({ up: -72 * Math.min(1, u / 0.7) * m });
    q.level(m);
    return q.head({ up: -pitch * m });
  };
  let lo = 0, hi = 1;
  for (let i = 0; i < 10; i++) {
    const u = (lo + hi) / 2, q = Object.assign(new APose(p.skel), { x: p.x, y: p.y, z: p.z, up: p.up, left: p.left, roll: p.roll });
    p.turns.forEach((v, n) => q.turns.set(n, v.clone()));
    if (new Body(put(q, u, 1), a).nose().y > over * a.L) lo = u;
    else hi = u;
  }
  put(p, (lo + hi) / 2, k);
  const wide = Math.max(0, (lo + hi) / 2 - 0.3) * k;
  p.shift('F', { out: 0.16 * wide }).shift('FL', { ahead: 0.16 * k }).shift('FR', { ahead: -0.04 * k });
}
/** Soles on the ground: a bear walks on all of its foot. The heel comes up last and is put down first; the forefeet point inward. */
function soles(p: APose): void {
  for (const l of p.skel.legs) {
    const g = p.legs[l.id];
    if (l.kind === 'hind') g.lay = Math.max(g.lay, (1 - smoothstep(4, 30, g.tip)) * lerp(smoothstep(-0.1, 0.2, g.ahead), 1, g.flat));
    else if (g.lay < 0.5) (g.toe -= 13 * g.flat), (g.lay = Math.max(g.lay, 0.35 * smoothstep(0, 0.55, g.ahead) * g.flat));
  }
}
/** No leg is asked further than it is long: a paw that cannot stay where it was leaves the ground. */
function within(p: APose, a: ClipContext): void {
  if (p.lie > 0 || p.muzzle) return;
  const b = new Body(p, a), s = p.skel;
  for (const l of s.legs) {
    const g = p.legs[l.id];
    if (g.free >= 1 || (l.kind === 'hind' && !g.free)) continue;
    const js = [...l.bones, l.toe].map((n) => new Vector3(...s.j(n))), long = (l.kind === 'hind' ? 0.82 : 0.9) * js.slice(1).reduce((d, j, i) => d + j.distanceTo(js[i]), 0), hang = b.at(l.bones[0]), r = js[js.length - 1], to = new Vector3(r.x + g.out * l.side * a.L, r.y + g.up * a.L, r.z + g.ahead * a.L).sub(hang), far = to.length();
    if (far > long) (to.multiplyScalar(long / far).add(hang)), (g.out = ((to.x - r.x) * l.side) / a.L), (g.up = (to.y - r.y) / a.L), (g.ahead = (to.z - r.z) / a.L), (g.flat *= 1 - smoothstep(1, 1.2, far / long));
  }
}
const own = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn: (p, t, u, a) => { fn(p, t, u, a); soles(p); if (typeof length === 'number') within(p, a); }, ...more });

/** The forelegs hanging as arms do, `k` of the way: the left and the right one `[shoulder, elbow, wrist, paw]`, degrees; `out` away from the body. */
function arms(p: APose, k: number, l: number[], r: number[] = l, out = 0, outR = out): void {
  p.leg('FL', { free: k, joints: l, splay: out }).leg('FR', { free: k, joints: r, splay: outR });
}
/** Up on its hind legs, `k` of the way: the hips over the feet, the back a little round, the paws hanging before the breast. `bend` lets it down in its knees (leg lengths). */
export function upright(p: APose, a: ClipContext, k: number, o: { bend?: number; ahead?: number; lean?: number; arms?: boolean } = {}): void {
  const s = p.skel, hip = s.j('LeftThigh'), kn = s.j('LeftShin'), ho = s.j('LeftFoot'), bt = s.j('LeftToe'), long = Math.hypot(hip[1] - kn[1], hip[2] - kn[2]) + Math.hypot(kn[1] - ho[1], kn[2] - ho[2]);
  p.up += (70 + (o.lean ?? 0)) * k;
  p.spine({ arch: 16 * k });
  p.hips(12 * k);
  p.neck({ up: -30 * k });
  const now = new Body(p, a).at('LeftThigh'), y = lerp(hip[1], ho[1] + 0.95 * long, k) - (o.bend ?? 0) * a.L * k, z = lerp(hip[2], lerp(ho[2], bt[2], 0.3), k) + (o.ahead ?? 0) * a.L * k;
  p.y += (y - now.y) / a.L;
  p.z += (z - now.z) / a.L;
  p.shift('H', { out: 0.1 * k, toe: 10 * k });
  if (o.arms !== false) arms(p, smoothstep(0.12, 0.55, k), [-28, 25, -45, -50], [-22, 20, -42, -46], 4);
}
/** Down on its rump with the hind legs out before it and their soles to be seen, `k` of the way; `up` is how upright the back is. */
export function seated(p: APose, a: ClipContext, k: number, up = 60): void {
  p.up += up * k;
  p.spine({ arch: 22 * k });
  p.hips(20 * k);
  p.neck({ up: -0.42 * up * k });
  // (thighs level, shins down to heels on the ground, toes up, however far the back leans)
  const f = smoothstep(0.55, 1, k), pass = Math.pow(4 * f * (1 - f), 0.5);
  p.leg('H', { free: f, joints: [22 - up + 62 * pass, 58 - 62 * pass, -46 + 24 * pass, 0], splay: 20 * k, ahead: 0.5 * k, up: 0.16 * f, tip: -40 * f, flat: 1 - f });
  settle(p, a, k);
  // (it drops the last bit onto its rump, as the legs shoot out from under it)
  p.y += 0.34 * pass;
}
/** A foreleg stood on the ground under its shoulder. */
function propped(p: APose, a: ClipContext, k: number, ahead = 0.1): void {
  const b = new Body(p, a);
  for (const l of p.skel.legs) if (l.kind === 'fore') p.shift(l.id, { ahead: k * ((b.at(l.bones[0]).z - p.skel.at[p.skel.index[l.bones[0]]].z) / a.L + ahead) });
}
const eyes = (p: APose, t: number, ...at: number[]): APose => p.blink(blinks(t, ...at));

/** A roar out of an open throat, `k` of it: the head thrust out, shaking, the lips drawn back. */
function roar(p: APose, t: number, k: number): void {
  p.jaw(46 * k + 3 * k * wave(t * 9)).head({ left: 2.2 * k * wave(t * 7.3), tilt: 5 * k * wave(t * 1.6), up: 1.5 * k * wave(t * 8.6) });
  p.turn('Tongue', -8 * k).ears({ back: 30 * k }).blink(0.35 * k);
}

/** The plan's clips on flat soles, and what every one of them does its own way. */
export const URSID_CLIPS: Record<string, AnimalClip> = {
  ...Object.fromEntries(Object.entries({ ...QUADRUPED, ...HUNTING }).filter(([n]) => n !== 'Stand').map(([n, c]) => [n, { ...c, fn: (p, t, u, a) => { c.fn(p, t, u, a); soles(p); if (n === 'Attack') within(p, a); if (n === 'Die') p.shift('H', { up: 0.12 * hold(t, 0.25, 0.5, 0.75, 1) }); } } as AnimalClip])),
  Call: own('Roar', 'voice', 2, false, (p, t, _u, a) => {
    carried(p, a);
    const w = hold(t, 0, 0.35, 0.42, 0.62), k = hold(t, 0.42, 0.6, 1.4, 1.8);
    p.z += -0.07 * w + 0.08 * k;
    p.y -= 0.06 * w + 0.03 * k;
    p.up += -3 * w + 3 * k;
    p.spine({ arch: 9 * w - 5 * k });
    p.neck({ up: -9 * w + 13 * k, left: 9 * wave((t - 0.5) * 0.6) * k }).head({ up: -6 * w + 7 * k });
    p.shift('F', { out: 0.05 * k });
    roar(p, t, hold(t, 0.46, 0.62, 1.3, 1.56));
    p.breathe(0.25 * k, 1.5);
  }, { marks: { call: 0.5 } }),
  SitUpright: own('Sit like a person', 'rest', 6, true, (p, t, u, a) => {
    lounge(p, t, u, a);
    eyes(p, t, 1.1, 3.4, 3.65, 5.3);
  }),
  Wave: own('Sit and wave', 'tricks', 3, false, (p, t, u, a) => {
    const k = hold(t, 0.1, 0.6, 2.2, 2.8);
    lounge(p, t, u, a, 1 - 0.7 * k);
    p.head({ tilt: 9 * k, left: 7 * k });
    p.turn('LeftBlade', -20 * k, 0, 22 * k);
    p.leg('FL', { free: 1, joints: [lerp(-26, 69, k), lerp(30, 21 + 7 * wave(t * 2.2), k), lerp(-38, -28, k), lerp(-44, -26 + 14 * wave(t * 2.2 - 0.12), k)], splay: lerp(6, 24 + 12 * wave(t * 2.2 - 0.05), k) });
    p.jaw(9 * k).ears({ back: -6 * k }).blink(0.2 * k);
    eyes(p, t, 1.5);
  }, { into: 'SitUpright', marks: { wave: 0.6 } }),

  EatStart: own('Head down to eat', 'eat', 0.9, false, (p, t, _u, a) => (carried(p, a), stoop(p, a, ramp(t, 0, 0.9))), { into: 'Eat' }),
  Eat: own('Eat off the ground', 'eat', 4, true, (p, t, u, a) => {
    carried(p, a);
    p.neck({ left: 9 * wave(u) });
    stoop(p, a, 1, 0.04 + 0.1 * hold(t, 2.4, 2.7, 3.3, 3.8));
    p.jaw(8 + 8 * wave(t * 2)).head({ up: 3 * wave(t * 2 + 0.2), left: 8 * wave(u), tilt: 5 * wave(u * 2) });
    p.breathe(u * 2, 0.5).ears({ turn: 14 * hold(t, 1, 1.2, 1.7, 2) }, 'L').ears({ back: 4 * wave(t * 1.5) }, 'R');
    eyes(p, t, 0.6, 2.5);
  }),
  EatEnd: own('Head up again', 'eat', 0.9, false, (p, t, _u, a) => (carried(p, a), stoop(p, a, 1 - ramp(t, 0, 0.9)), p.jaw(8 * wave(t * 2.5) * (1 - ramp(t, 0.6, 0.9)))), { into: 'Idle' }),
  Drink: own('Drink', 'eat', 3, true, (p, t, u, a) => {
    carried(p, a);
    stoop(p, a, 1, 0.02, 40);
    p.jaw(8 + 6 * wave(t * 3)).head({ up: 1.5 * wave(t * 3) }).turn('Tongue', 14 * wave(t * 3)).breathe(u * 2, 0.6).ears({ back: 5 + 3 * wave(u) });
    eyes(p, t, 1.4);
  }),
  Sniff: own('Sniff the ground', 'eat', 3, true, (p, t, u, a) => {
    carried(p, a);
    p.neck({ left: 16 * wave(u) });
    stoop(p, a, 1, 0.08 + 0.03 * wave(t), 40);
    p.head({ left: 8 * wave(u + 0.06), up: 2 * wave(t * 4) }).breathe(t * 2, 0.45).ears({ back: -5 });
    eyes(p, t, 1.8);
  }),

  StandOnHind: own('Get up on its hind legs', 'tricks', 1.6, false, (p, t, _u, a) => {
    carried(p, a);
    // down in the haunches first, the forehand thrown up, and a last sway back
    const w = hold(t, 0, 0.35, 0.4, 0.75), k = keys(t, [[0.3, 0], [1.15, 1.04], [1.38, 0.985], [1.6, 1]]);
    p.y -= 0.1 * w;
    p.up -= 7 * w;
    upright(p, a, Math.max(0, k), { bend: 0.16 * hold(t, 0.4, 0.7, 0.9, 1.4) });
    p.level(0.85);
    p.ears({ back: 12 * w });
  }, { into: 'Upright' }),
  Upright: own('Stand on its hind legs', 'tricks', 6, true, (p, t, u, a) => {
    carried(p, a);
    const s = wave(u);
    upright(p, a, 1, { bend: 0.02 + 0.015 * wave(u * 2), arms: false });
    p.x += 0.05 * s;
    p.roll -= 2.5 * s;
    p.hips(0, 0, -3 * s);
    p.neck({ left: 16 * wave(u + 0.06), up: 4 * wave(u * 2) }).level(0.85).head({ left: 14 * wave(u + 0.03), up: 4 * wave(u * 3) });
    arms(p, 1, [-28 + 3 * wave(u * 2), 25 + 4 * wave(u * 2 + 0.1), -45, -50], [-22 + 3 * wave(u * 2 + 0.2), 20 + 4 * wave(u * 2 + 0.3), -42, -46], 4 + 2 * s, 4 - 2 * s);
    p.ears({ turn: 14 * hold(t, 1.2, 1.4, 2.1, 2.5) }, 'L');
    eyes(p, t, 0.9, 3.1, 5.2);
  }),
  WalkUpright: own('Walk on its hind legs', 'tricks', 'upright', true, (p, _t, u, a) => {
    carried(p, a);
    const s = wave(u);
    upright(p, a, 1, { bend: 0.1, lean: -3, arms: false });
    stride(p, a.gaits.upright, u);
    p.neck({ up: 2 * wave(u * 2) }).level(0.85).head({ tilt: 4 * s });
    arms(p, 1, [-26 + 13 * wave(u + 0.5), 25 + 6 * wave(u * 2), -42, -46], [-26 + 13 * s, 25 + 6 * wave(u * 2 + 0.2), -42, -46], 8 + 3 * s, 8 - 3 * s);
  }),
  DropDown: own('Down onto all fours', 'tricks', 1.1, false, (p, t, _u, a) => {
    carried(p, a);
    const k = keys(t, [[0, 1], [0.12, 1.02], [0.62, 0]]), land = hold(t, 0.58, 0.72, 0.76, 1.1);
    upright(p, a, Math.max(0, k), { bend: 0.1 * hold(t, 0, 0.2, 0.3, 0.6) });
    p.y -= 0.1 * land;
    p.up -= 5 * land;
    p.spine({ arch: 7 * land });
    p.neck({ up: -10 * land }).level(0.7);
  }, { into: 'Idle', marks: { land: 0.62 } }),
  Rear: own('Rear up and roar', 'fight', 3.4, false, (p, t, _u, a) => {
    carried(p, a);
    const w = hold(t, 0, 0.3, 0.35, 0.65), k = keys(t, [[0.25, 0], [0.95, 1.05], [1.15, 0.98], [1.3, 1], [2.3, 1], [2.85, 0]]), r = hold(t, 0.95, 1.2, 2.05, 2.35), land = hold(t, 2.8, 2.94, 3, 3.4);
    p.y -= 0.1 * w + 0.12 * land;
    p.up -= 7 * w + 6 * land;
    upright(p, a, Math.max(0, k), { arms: false, lean: 6 * r });
    p.x += 0.05 * wave((t - 1) * 0.8) * r;
    p.neck({ up: 16 * r, left: 14 * wave((t - 1.1) * 0.7) * r }).level(0.8).head({ up: 9 * r });
    const f = smoothstep(0.12, 0.5, k), s = 5 * wave(t * 2.3) * r;
    arms(p, f, [lerp(-28, 40, r) + s, lerp(25, 34, r), lerp(-45, -14, r), lerp(-50, -34, r)], [lerp(-22, 48, r) - s, lerp(20, 30, r), lerp(-42, -12, r), lerp(-46, -30, r)], 4 + 34 * r, 4 + 40 * r);
    roar(p, t, r);
    p.neck({ up: -10 * land });
  }, { into: 'Idle', marks: { call: 1.1, land: 2.85 } }),
  Swipe: own('Strike with a paw', 'fight', 1.25, false, (p, t, _u, a) => {
    carried(p, a);
    const w = hold(t, 0, 0.36, 0.4, 0.54), s = hold(t, 0.4, 0.54, 0.6, 1.05), go = keys(t, [[0.36, 0], [0.56, 1], [0.66, 1.15], [1.1, 1]]), lift = hold(t, 0.1, 0.38, 0.62, 0.98);
    p.z += -0.1 * w + 0.17 * s;
    p.x += -0.06 * lift;
    p.y += 0.05 * lift - 0.03 * s;
    p.up += 21 * w + 10 * s;
    p.roll += 9 * w - 8 * s;
    p.spine({ left: 16 * w - 20 * s, twist: 12 * w - 14 * s });
    p.neck({ up: -4 * w - 6 * s, left: 8 * w + 6 * s }).level(0.7).head({ tilt: 6 * w });
    p.leg('FL', { flat: 1 - lift, up: 1.12 * lift * (1 - 0.42 * go), out: lerp(0.62, -0.5, go) * lift, ahead: lerp(0.34, 0.86, Math.sin(Math.min(1, go) * Math.PI * 0.62)) * lift, flex: 24 * w, curl: 30 * w - 30 * s, splay: 34 * lift });
    p.leg('FR', { ahead: 0.06 * s });
    p.jaw(24 * hold(t, 0.34, 0.5, 0.66, 0.95)).ears({ back: 30 * Math.max(w, s) });
  }, { marks: { hit: 0.55 } }),
  ScratchBack: own('Rub its back on a tree', 'tricks', 2.4, true, (p, _t, u, a) => {
    carried(p, a);
    // the tree stands behind it: up and down in the knees, and from side to side
    const s = wave(u * 2);
    upright(p, a, 1, { bend: 0.17 + 0.13 * s, ahead: 0.22, lean: 14, arms: false });
    p.x += 0.07 * wave(u);
    p.spine({ left: 7 * wave(u + 0.15), arch: -8 + 5 * wave(u * 2 + 0.2) }).hips(0, 0, 6 * wave(u));
    p.neck({ up: 20, left: 9 * wave(u + 0.2) }).level(0.35).head({ tilt: 11 * wave(u + 0.3), up: 6 * wave(u * 2 + 0.1) });
    arms(p, 1, [-34 + 12 * s, 40 + 10 * wave(u * 2 + 0.1), -40, -44], [-20 + 12 * wave(u * 2 + 0.12), 32 + 10 * wave(u * 2 + 0.3), -36, -40], 12, 18);
    p.jaw(8 + 4 * wave(u * 2 + 0.2)).blink(0.85).ears({ back: 14 + 8 * s });
  }),
  Hug: own('Hug', 'tricks', 3.6, false, (p, t, _u, a) => {
    carried(p, a);
    const k = keys(t, [[0, 0], [0.8, 1.03], [1, 1], [2.9, 1], [3.6, 0]]), open = hold(t, 0.5, 0.95, 1, 1.45), h = hold(t, 1.05, 1.5, 2.5, 2.9), sway = wave((t - 1.4) * 0.85) * h;
    p.x += 0.05 * sway;
    p.roll -= 4 * sway;
    upright(p, a, Math.max(0, k), { lean: -6 * h, bend: 0.06 * h, arms: false });
    p.neck({ up: -4 * h, left: 14 * h }).level(0.8).head({ tilt: 16 * h });
    p.turn('LeftBlade', -10 * h, -16 * h).turn('RightBlade', -10 * h, 16 * h);
    arms(p, smoothstep(0.12, 0.5, k) * (1 - 0.999 * h), [lerp(-28, 26, open), lerp(25, 30, open), lerp(-45, 4, open), lerp(-50, -14, open)], [lerp(-22, 20, open), lerp(20, 30, open), lerp(-42, 4, open), lerp(-46, -14, open)], 4 + 50 * open);
    if (h > 0) {
      // round whoever stands before it, one paw over the other
      const b = new Body(p, a), l = b.at('LeftUpperArm'), r = b.at('RightUpperArm'), z = Math.max(l.z, r.z) + 0.66 * a.L;
      b.reach('FL', new Vector3(-0.02, l.y - 0.02 * a.L, z), { splay: 46, curl: 26, free: p.legs.FL.free }).reach('FR', new Vector3(0.03, r.y - 0.26 * a.L, z - 0.05), { splay: 46, curl: 26, free: p.legs.FR.free });
    }
    p.blink(h).ears({ back: 10 * h });
  }, { into: 'Idle', marks: { hold: 1.5, release: 2.5 } }),
  Climb: own('Climb a trunk', 'tricks', 1.8, true, (p, _t, u, a) => {
    carried(p, a);
    // hugging a trunk before its breast: a foreleg reaches while the other holds, the hind legs push after them, crosswise
    const b = p.skel, s = wave(u);
    p.up += 82;
    p.spine({ arch: 6, left: 7 * s });
    p.y += 1.15 + 0.05 * wave(u * 2);
    p.x += 0.03 * s;
    p.roll -= 3 * s;
    p.neck({ up: -26, left: -5 * s }).level(0.55).head({ up: 8 });
    const body = new Body(p, a), sh = body.at('Chest'), hp = body.at('Hips'), belly = body.at('Body', [0, b.j('Body')[1] - 0.25 * (0.6 + 0.4 * a.body.bulk), 0]).z + 0.02;
    const step = (v: number) => { const f = v - Math.floor(v); return f < 0.62 ? 1 - (2 * f) / 0.62 : -1 + 2 * smoothstep(0.62, 1, f); }, off = (v: number) => { const f = v - Math.floor(v); return f < 0.62 ? 0 : Math.sin((Math.PI * (f - 0.62)) / 0.38); };
    for (const [id, c, sd] of [['FL', 0, 1], ['FR', 0.5, -1], ['HR', 0.12, -1], ['HL', 0.62, 1]] as const) {
      const fore = id[0] === 'F', v = u + c;
      body.reach(id, new Vector3(sd * (fore ? 0.075 : 0.1), fore ? sh.y + (0.42 + 0.34 * step(v)) * a.L : hp.y - (0.52 - 0.24 * step(v)) * a.L, belly - 0.02 + (0.05 - 0.07 * off(v))), { curl: fore ? -20 : -34, splay: fore ? 34 : 30 });
    }
    p.ears({ back: 8 });
  }),
  Dance: own('Dance', 'tricks', 2.4, true, (p, _t, u, a) => {
    carried(p, a);
    const s = wave(u), c = wave(u + 0.25), v = 0.5 + 0.5 * wave(u * 2 - 0.12);
    upright(p, a, 1, { bend: 0.06 + 0.05 * v, arms: false });
    p.x += 0.13 * s;
    p.left += 16 * c;
    p.roll -= 7 * s;
    p.hips(0, 0, -9 * s);
    p.neck({ left: -8 * c }).level(0.85).head({ tilt: 13 * wave(u - 0.06), up: 5 * wave(u * 2) });
    for (const [id, g] of [['HL', -s], ['HR', s]] as const) { const f = Math.max(0, g); p.shift(id, { up: 0.26 * f * f, out: 0.06 * f }); p.leg(id, { flat: 1 - 0.5 * f }); }
    const L = 0.5 + 0.5 * wave(u + 0.02), R = 1 - L;
    arms(p, 1, [lerp(-24, 62, L), lerp(34, 24, L), lerp(-20, -20, L), -34], [lerp(-24, 62, R), lerp(34, 24, R), -20, -34], 14 + 18 * L, 14 + 18 * R);
    p.jaw(9).blink(0.15).ears({ back: 8 * wave(u * 2) });
  }),
  Hibernate: own('Sleep through the winter', 'rest', 8, true, (p, t, u, a) => {
    // rolled up on its side with its nose on its paws; it breathes slowly and deep
    const b = 0.5 - 0.5 * Math.cos(2 * Math.PI * keys(u, [[0, 0], [0.4, 0.5], [1, 1]]));
    p.roll = 66;
    p.spine({ arch: 50 - 5 * b, left: -10 });
    p.hips(34);
    p.neck({ up: -58 + 2 * b, left: -8 }).head({ up: -26, tilt: 8 });
    p.leg('FL', { free: 1, joints: [34 + 2 * b, 74, 0, -40] }).leg('FR', { free: 1, joints: [22, 86, 0, -40] });
    p.leg('HL', { free: 1, joints: [44 + 2 * b, -6, 20, 0], splay: 4 }).leg('HR', { free: 1, joints: [36, -2, 16, 0], splay: 8 });
    settle(p, a, 1, 0.03);
    p.blink(1).ears({ back: 16 + 14 * hold(t, 5.2, 5.25, 5.3, 5.5) }).tail({ curl: -20 });
  }),
  RollAbout: own('Roll on its back', 'tricks', 3.2, true, (p, _t, u, a) => {
    const s = wave(u);
    p.roll = 180 + 30 * s;
    p.spine({ left: 12 * wave(u * 2 + 0.1), arch: 14 });
    p.hips(16, 8 * wave(u * 2));
    p.neck({ up: -22, left: 10 * wave(u + 0.1) }).head({ up: -8, left: 14 * wave(u * 2 + 0.2), tilt: 8 * s });
    const w = (o: number) => wave(u * 2 + o);
    p.leg('FL', { free: 1, joints: [18 + 16 * w(0), 50 + 14 * w(0.2), 16, -34 + 12 * w(0.3)], splay: 16 }).leg('FR', { free: 1, joints: [26 + 16 * w(0.45), 42 + 14 * w(0.6), 16, -34 + 12 * w(0.7)], splay: 12 });
    p.leg('HL', { free: 1, joints: [22 + 12 * w(0.25), 18 + 16 * w(0.4), -20, 0], splay: 24 }).leg('HR', { free: 1, joints: [14 + 12 * w(0.7), 26 + 16 * w(0.9), -20, 0], splay: 26 });
    settle(p, a, 1, 0.01);
    p.jaw(12 + 4 * wave(u * 6)).blink(0.25).ears({ back: 10 });
    p.through = true;
  }),
};
/** Sitting down, sitting and getting up again: `up` is how upright the back is; under 50 the forepaws stay on the ground, over it they lie in its lap. */
export function sitting(up: number): Record<string, AnimalClip> {
  const lap = up > 50, go = (p: APose, a: ClipContext, k: number): void => {
    carried(p, a);
    seated(p, a, Math.max(0, k), up);
    if (lap) arms(p, smoothstep(0.35, 0.95, k), [-26, 30, -38, -44], [-20, 24, -36, -42], 6);
    else propped(p, a, Math.min(1, Math.max(0, k)));
    p.level(0.9);
  };
  return {
    SitDown: own('Sit down', 'rest', 1.5, false, (p, t, _u, a) => go(p, a, keys(t, [[0, 0], [1.1, 1.03], [1.5, 1]])), { into: 'Sit' }),
    Sit: own('Sit', 'rest', 6, true, (p, t, u, a) => {
      if (lap) lounge(p, t, u, a, 1, up);
      else {
        carried(p, a);
        p.spine({ left: 3 * wave(u), arch: 1.4 * wave(u * 2) }).roll += 1.5 * wave(u);
        p.neck({ left: 10 * wave(u + 0.05), up: 3 * wave(u * 2) });
        seated(p, a, 1, up);
        propped(p, a, 1);
        p.level(0.9).head({ left: 9 * wave(u), tilt: 5 * wave(u + 0.3) });
      }
      p.ears({ turn: 16 * hold(t, 2, 2.2, 2.8, 3.1) }, 'L').ears({ back: 10 * hold(t, 4.1, 4.2, 4.6, 4.9) }, 'R');
      eyes(p, t, 0.8, 2.6, 5.1);
    }),
    StandUp: own('Stand up from sitting', 'rest', 1.3, false, (p, t, _u, a) => go(p, a, keys(t, [[0, 1], [1, -0.02], [1.3, 0]])), { into: 'Idle' }),
  };
}
/** Sitting on its rump like a person, its paws in its lap. */
export function lounge(p: APose, _t: number, u: number, a: ClipContext, much = 1, up = 64): void {
  carried(p, a);
  p.spine({ left: 4 * wave(u) * much }).roll += 2 * wave(u) * much;
  p.neck({ left: 12 * wave(u + 0.05) * much });
  seated(p, a, 1, up);
  p.level(0.9).head({ left: 10 * wave(u) * much, tilt: 6 * wave(u + 0.3) * much });
  p.spine({ arch: 1.4 * wave(u * 2) });
  arms(p, 1, [-26, 30 + 2 * wave(u * 2), -38, -44], [-20, 24 + 2 * wave(u * 2 + 0.2), -36, -42], 6);
}
export const URSID_GAITS: Record<string, Partial<Gait>> = {
  walk: { time: 1.25, stride: 1.62, down: 0.66, lift: [0.17, 0.13], flex: [58, 6], tip: 26, sway: 0.065, roll: 4.6, bend: 8, out: -0.05, bob: { much: 0.02, times: 2, at: 0.12 }, nod: { much: 3.5, times: 2, at: 0.05 } },
  trot: { time: 0.86, stride: 2.1, down: 0.46, lift: [0.24, 0.18], roll: 3.4, sway: 0.03, bend: 5, tip: 30, out: -0.03 },
  canter: { stride: 2.7, time: 0.62, roll: 2.5, arch: { much: 12, at: 0 }, tip: 32 },
  gallop: { stride: 3.6, time: 0.52, flex: [52, 26], curl: 55, arch: { much: 26, at: 0.93 }, bob: { much: 0.085, times: 1, at: 0.88 }, tip: 36, pitch: { much: 8, at: 0.14 } },
  slink: { time: 0.82, carry: -0.3 },
  stalk: { carry: -0.16, stride: 1.05 },
  upright: { time: 1.15, stride: 0.86, down: 0.64, lift: 0.15, tip: 20, flex: [0, 4], curl: 20, sway: 0.1, roll: 6, bend: 3, bob: { much: 0.025, times: 2, at: 0.3 }, beats: { HL: 0, HR: 0.5, FL: 0.5, FR: 0 } },
};
/** What only bears do that eat what swims. */
export const FISHING: Record<string, AnimalClip> = {
  Fish: own('Watch for fish', 'tricks', 5, true, (p, t, u, a) => {
    carried(p, a);
    // the head follows what goes by under it, and a paw is held ready
    const l = keys(t, [[0, -10], [0.9, 14], [1.15, 20], [2.3, 16], [2.5, -4], [3.6, -16], [4.2, -14], [5, -10]]), up = 0.5 + 0.5 * wave(u - 0.2);
    p.x -= 0.05 * up;
    p.neck({ left: l * 0.8 });
    stoop(p, a, 1, 0.42 + 0.03 * wave(u * 2), 58);
    p.head({ left: l * 0.6, tilt: l * 0.4 }).breathe(u * 2, 0.6).ears({ back: -12 });
    p.leg('FL', { up: 0.2 * up, flat: 1 - 0.8 * smoothstep(0, 0.4, up), curl: 30 * up, flex: 20 * up });
    eyes(p, t, 1.7, 3.9);
  }),
  FishStrike: own('Strike and catch', 'tricks', 2.4, false, (p, t, _u, a) => {
    carried(p, a);
    const w = hold(t, 0, 0.42, 0.46, 0.62), s = hold(t, 0.46, 0.64, 0.95, 1.4), h = hold(t, 1.2, 1.6, 1.95, 2.35), sh = wave((t - 1.5) * 4.5) * hold(t, 1.5, 1.6, 1.8, 2.1);
    p.z += -0.1 * w + 0.22 * s;
    p.up += 20 * w;
    p.y += 0.1 * w;
    p.neck({ left: 14 * sh });
    stoop(p, a, 0.35 * w * (1 - s) + s, 0.02, 62);
    p.shift('F', { ahead: 0.34 * s + 0.1 * w });
    p.leg('FL', { up: 0.85 * hold(t, 0.1, 0.4, 0.5, 0.64), flat: 1 - hold(t, 0.05, 0.3, 0.5, 0.66), curl: 20 * w }).leg('FR', { up: 0.6 * hold(t, 0.18, 0.44, 0.52, 0.66), flat: 1 - hold(t, 0.1, 0.35, 0.52, 0.68), curl: 20 * w });
    p.neck({ up: 14 * h }).head({ up: 12 * h, tilt: 12 * sh });
    p.jaw(40 * hold(t, 0.4, 0.56, 0.62, 0.72) + 11 * hold(t, 0.7, 0.76, 1.9, 2.3)).ears({ back: 24 * s }).blink(0.6 * hold(t, 0.56, 0.62, 0.75, 0.9));
  }, { marks: { splash: 0.62, bite: 0.7 } }),
};
/** What only pandas do. */
export const BAMBOO: Record<string, AnimalClip> = {
  EatBamboo: own('Eat bamboo', 'eat', 6, true, (p, t, u, a) => {
    lounge(p, t, u, a, 0.5, 66);
    // both paws bring the stalk to a corner of the mouth, pull at it, and go down with what is left while it chews
    const up = hold(t, 0, 0.7, 3.2, 3.9), bite = hold(t, 0.8, 1, 1.15, 1.5) + hold(t, 2, 2.2, 2.35, 2.7), pull = hold(t, 1.1, 1.35, 1.5, 1.9) + hold(t, 2.3, 2.55, 2.7, 3.1);
    p.neck({ up: -8 * up, left: 10 * pull }).head({ left: 9 * up, tilt: 12 * up + 7 * pull, up: 5 * pull - 6 * up });
    const b = new Body(p, a), m = b.nose(), low = b.at('Body', [0, p.skel.j('Body')[1] - 0.2, p.skel.j('Body')[2] + 0.12]);
    const at = (x: number, y: number, z: number, lx: number, ly: number, lz: number): Vector3 => new Vector3(lerp(low.x + lx, m.x + x, up), lerp(low.y + ly, m.y + y, up), lerp(low.z + lz, m.z + z, up));
    b.reach('FL', at(0.045, -0.045 - 0.07 * pull, 0.03 + 0.05 * pull, 0.07, 0.02, 0.07), { splay: 30, curl: 34 }).reach('FR', at(-0.035, -0.11 - 0.07 * pull, 0.02 + 0.05 * pull, -0.06, -0.01, 0.075), { splay: 30, curl: 34 });
    p.jaw(24 * bite + (1 - Math.min(1, bite)) * (5 + 6 * wave(t * 2)) * smoothstep(0, 0.4, Math.min(t, 6 - t) + 0.4)).ears({ back: 5 * wave(t * 2) });
    eyes(p, t, 1.4, 3.6, 5.2);
  }),
  Tumble: own('Somersault', 'tricks', 2.8, false, (p, t, u, a) => {
    // it goes as far as it rolls: `speed` carries it over the ground, and the pose makes good what a steady speed gets wrong
    const D = 3.4, turn = keys(t, [[0.4, 0], [1.15, 0.42], [1.8, 0.95], [2.05, 1.01], [2.35, 1]]), slip = D * turn - (D / a.length) * t, c = hold(t, 0.1, 0.55, 1.5, 2.05), e = smoothstep(1.5, 2.1, t), w = hold(t, 0, 0.35, 0.4, 0.6);
    carried(p, a);
    p.z += slip;
    p.y -= 0.18 * w;
    p.up -= 10 * w + 360 * turn;
    p.spine({ arch: 46 * c }).hips(22 * c).neck({ up: -70 * c }).head({ up: -24 * c });
    p.up += 64 * e;
    p.spine({ arch: 22 * e }).hips(20 * e).neck({ up: -27 * e }).head({ up: -37 * e * 0.9 });
    const f = smoothstep(0.02, 0.14, turn), h = smoothstep(0.06, 0.2, turn), j = (x: number[], y: number[]) => x.map((v, i) => lerp(v, y[i], e));
    p.shift('*', { ahead: slip });
    p.leg('FL', { free: h, joints: j([36, 78, 6, -30], [-26, 30, -38, -44]), splay: 6 }).leg('FR', { free: h, joints: j([28, 84, 6, -30], [-20, 24, -36, -42]), splay: 6 });
    p.leg('H', { free: f, joints: j([40, 34, -30, 0], [-42, 58, -46, 0]), splay: 12 + 8 * e });
    settle(p, a, Math.max(e, smoothstep(0.06, 0.24, turn)));
    p.blink(0.9 * c).ears({ back: 10 * c });
    void u;
  }, { into: 'Sit', tempo: false, speed: 3.4 / 2.8, marks: { roll: 0.5 } }),
  Handstand: own('Handstand', 'tricks', 3.8, false, (p, t, _u, a) => {
    carried(p, a);
    // forepaws planted, the hips thrown up over them, and there it stands with its hind legs in the air
    const w = hold(t, 0, 0.38, 0.42, 0.7), k = Math.max(0, keys(t, [[0.38, 0], [1.05, 1.05], [1.3, 0.97], [1.55, 1], [2.7, 1], [3.35, 0]])), up = hold(t, 1, 1.4, 2.6, 2.9), land = hold(t, 3.25, 3.4, 3.45, 3.8), s = p.skel, sh = s.j('LeftUpperArm'), el = s.j('LeftForearm'), wr = s.j('LeftHand'), ba = s.j('LeftPaw'), sway = wave((t - 1) * 0.9) * up;
    p.y -= 0.14 * w + 0.1 * land;
    p.up -= 5 * w + 96 * k;
    p.spine({ arch: -14 * k + 4 * sway, left: 4 * sway }).hips(-10 * k);
    p.neck({ up: 34 * k }).head({ up: 16 * k, tilt: 6 * sway });
    const now = new Body(p, a).at('LeftUpperArm'), long = Math.hypot(sh[1] - el[1], sh[2] - el[2]) + Math.hypot(el[1] - wr[1], el[2] - wr[2]) + (wr[1] - ba[1]);
    p.y += ((lerp(sh[1], ba[1] + 0.93 * long, k) - now.y) / a.L) * smoothstep(0, 0.1, k);
    p.z += ((lerp(sh[2], ba[2] - 0.02, k) - now.z) / a.L) * smoothstep(0, 0.1, k);
    const f = smoothstep(0.05, 0.4, k);
    p.leg('HL', { free: f, joints: [-34 + 14 * sway, 26 + 10 * wave(t * 1.3) * up, -20, -10], splay: 16 }).leg('HR', { free: f, joints: [10 - 14 * sway, 44 + 10 * wave(t * 1.3 + 0.3) * up, -20, -10], splay: 20 });
    p.shift('F', { out: 0.06 * k });
    // (a cub's head is too big for its arms: it looks further up)
    const low = new Body(p, a).lowest();
    if (low < 0.03) p.neck({ up: 200 * (0.03 - low) * k }).head({ up: 120 * (0.03 - low) * k });
    p.jaw(8 * up).ears({ back: -8 * k });
    eyes(p, t, 1.6, 2.4);
  }, { into: 'Idle', marks: { up: 1.1, land: 3.3 } }),
};
