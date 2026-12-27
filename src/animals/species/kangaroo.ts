import { carried, QUADRUPED } from '../clips/quadruped';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { airOf, along, arm, bone, bow, box, clip, curve, cutAs, D, ear, ears, Edge, eyes, hem, hopping, jag, leap, legOf, Matrix4, note, noted, overGround, point, pulse, put, Quaternion, reach, roomFor, settle, sheet, shell, sole, step, stitches, stoop, sweep, tailTo, tape, tilt, turned, Vector3, whiskers, within } from '../hoppers';
import { ball } from '../../core/prims';
import { buckle } from '../wear';
import type { Flesh } from '../flesh';
import type { Kit } from '../kit';
import { edge, noise, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, ring, waterline, wave } from '../pose';
import { quadruped, QuadJoints, Skel, V3, YZ } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';

/** A red kangaroo as it stands about, sitting back on its tail: 1 unit = 1.35 m. The arms hang before the chest and never reach the ground of themselves. */
const JOINTS: QuadJoints = {
  body: [0.645, -0.032], loin: [0.552, -0.1], hips: [0.45, -0.155], chest: [0.735, 0.042],
  neck: [[0.806, 0.08], [0.85, 0.102], [0.89, 0.116]], head: [0.928, 0.128], jaw: [0.913, 0.158],
  tail: [],
  fore: { x: 0.09, foot: 0.072, blade: [0.8, 0.026], shoulder: [0.742, 0.104], elbow: [0.622, 0.082], wrist: [0.556, 0.172], ball: [0.53, 0.216] },
  hind: { x: 0.088, foot: 0.078, hip: [0.415, -0.12], knee: [0.318, 0.078], hock: [0.044, -0.168], ball: [0.034, 0.032] },
};
/** The tail from its root: how long each piece is and how steeply it goes down, until it lies on the ground. */
const TAIL: [number, number][] = [[0.125, 43], [0.135, 45], [0.14, 40], [0.14, 27], [0.145, 14], [0.145, 5], [0.14, 2]];
const tailR = (f: number, b: number): number => 0.082 * b * Math.pow(1 - f, 1.6) + 0.024 + 0.022 * Math.sin(Math.PI * f);
const headOf = (t: Traits): number => 1.24 * t.body.head * (1 + 0.18 * t.toon);

/** The joints with the sliders in them: legs from the ground up, the trunk out from the hips along its own slope, arms from the shoulder, the tail out behind. */
function joints(t: Traits): QuadJoints {
  const { legs, trunk, arms, tail, feet, bulk } = t.body, J = JOINTS, h = J.hind, up = (legs - 1) * (h.hip[0] - h.ball[0]), wide = 0.55 + 0.45 * bulk, len = 0.7 + 0.3 * arms;
  const leg = ([y, z]: YZ): YZ => [h.ball[0] + (y - h.ball[0]) * legs, z], fwd = ([y, z]: YZ): YZ => [h.hip[0] + up + (y - h.hip[0]) * trunk, h.hip[1] + (z - h.hip[1]) * trunk], sh = fwd(J.fore.shoulder), arm = ([y, z]: YZ): YZ => [sh[0] + (y - J.fore.shoulder[0]) * len, sh[1] + (z - J.fore.shoulder[1]) * len];
  const line: YZ[] = [[J.hips[0] + up - 0.05, J.hips[1] - 0.075]];
  TAIL.forEach(([l, a], i) => { const [y, z] = line[i], L = l * tail, low = tailR((i + 1) / 7, bulk) * 0.92, ny = Math.max(low, y - L * Math.sin(a * D * (0.75 + 0.25 * legs))); line.push([ny, z - Math.sqrt(Math.max(0, L * L - (ny - y) ** 2))]); });
  return {
    body: fwd(J.body), loin: fwd(J.loin), hips: fwd(J.hips), chest: fwd(J.chest), neck: J.neck.map(fwd), head: fwd(J.head), jaw: ((q: YZ): YZ => [q[0] - 0.015, q[1] + 0.03])(fwd(J.head)), tail: line,
    fore: { x: J.fore.x * wide, foot: J.fore.foot! * wide, blade: fwd(J.fore.blade), shoulder: sh, elbow: arm(J.fore.elbow), wrist: arm(J.fore.wrist), ball: arm(J.fore.ball) },
    hind: { x: h.x * wide, foot: h.foot! * wide, hip: leg(h.hip), knee: leg(h.knee), hock: [h.hock[0], h.ball[1] + (h.hock[1] - h.ball[1]) * feet], ball: h.ball },
  };
}
type H = (x: number, y: number, z: number) => V3;
const eyeAt = (h: H): V3 => h(0.041, 0.034, 0.064);
/** The left ear from its root to its tip, in head sizes. */
const earLine = (t: Traits, h: H): V3[] => { const e = t.body.ears; return [h(0.02, 0.056, 0.004), h(0.031, 0.075 + 0.026 * e, -0.001), h(0.042 + 0.006 * e, 0.08 + 0.085 * e, -0.008), h(0.045 + 0.014 * e, 0.08 + 0.14 * e, -0.012)]; };
/** Where the joey is: its own joint deep in the pouch, its head, and how big that is. */
const joeyOf = (q: QuadJoints, t: Traits): { at: V3; head: V3; s: number } => { const s = 0.86 * (0.4 + 0.6 * t.body.trunk), y = lerp(q.loin[0], q.hips[0], 0.2), z = lerp(q.loin[1], q.hips[1], 0.2) + 0.13 * t.body.bulk; return { at: [0, y - 0.085, z - 0.035], head: [0, y + 0.006, z + 0.078], s }; };

/** How high the mouth of the pouch is. */
const rimAt = (q: QuadJoints): number => lerp(q.loin[0], q.hips[0], 0.42);

function skeleton(t: Traits): Skel {
  const hs = headOf(t), q = joints(t), h: H = (x, y, z) => [x * hs, q.head[0] + y * hs, q.head[1] + z * hs], s = quadruped({ ...q, eye: eyeAt(h), ear: [earLine(t, h)[0], earLine(t, h)[2], earLine(t, h)[3]] }), out = new Skel(), more: Record<string, [string, number]> = { Chest: ['Ribs', 0.5], Hips: ['Waist', 0.5] };
  s.names.forEach((n, i) => {
    const up = s.parent[i] < 0 ? null : s.names[s.parent[i]], m = more[n];
    if (m) out.bone(m[0], up, s.at[s.parent[i]].clone().lerp(s.at[i], m[1]).toArray() as V3);
    // (the elbows stand clear of the ribs)
    const e = n.endsWith('Forearm') ? 0.036 : n.endsWith('Hand') ? 0.014 : 0, p = s.at[i].toArray() as V3;
    out.bone(n, m ? m[0] : up, [p[0] + Math.sign(p[0]) * e * (0.5 + 0.5 * t.body.bulk), p[1], p[2]]);
  });
  if (t.options.pouch === 'joey') {
    const { at, head, s: k } = joeyOf(q, t), l: H = (x, y, z) => [x * k, head[1] + y * k, head[2] + z * k];
    out.bone('Joey', 'Waist', at).bone('JoeyHead', 'Joey', head).pair('JoeyEye', 'JoeyHead', l(...JEYE)).pair('JoeyLid', 'JoeyHead', l(...JEYE)).pair('JoeyEar', 'JoeyHead', l(...JEAR[0])).pair('JoeyEar2', 'JoeyEar', l(...JEAR[2]));
  }
  out.legs = s.legs;
  out.roles = { ...s.roles, front: ['Ribs', 'Chest'], back: ['Loin', 'Waist', 'Hips'] };
  return out;
}
const JEYE: V3 = [0.043, 0.034, 0.05], JEAR: V3[] = [[0.028, 0.046, 0.008], [0.052, 0.072, 0.014], [0.08, 0.092, 0.02], [0.108, 0.106, 0.024]];

interface Notes { hs: number; h: H; flesh: Flesh; tip: number; eye: V3; ear: V3[]; joey: ReturnType<typeof joeyOf> | null; rim: number; hips: V3; chest: V3; wrist: V3; toe: V3 }
function flesh(k: Kit): void {
  const t = k.traits, f = k.flesh, w = k.b('bulk'), a = k.b('arms'), hs = headOf(t), h = k.local('Head', hs), mz = k.b('muzzle'), ft = k.b('feet'), fat = 0.01 * k.b('fur'), pz = 0.108 + 0.057 * mz, q = joints(t), pouch = t.options.pouch, male = pouch === 'none' ? 1 : 0.88, joey = pouch === 'joey' ? joeyOf(q, t) : null;
  note(t, { hs, h, flesh: f, tip: pz, eye: k.j('LeftEye'), ear: earLine(t, h), joey, rim: rimAt(q), hips: k.j('Hips'), chest: k.j('Chest'), wrist: k.j('LeftHand'), toe: k.j('LeftToe') } satisfies Notes);
  f.cell = 0.0125;
  const [, hy, hz] = k.j('Hips'), [, ly, lz] = k.j('Loin'), [, by, bz] = k.j('Body'), [, cy, cz] = k.j('Chest'), n = [1, 2, 3].map((i) => k.j(`Neck${i}`)), m = 0.7 * w + 0.3;
  // the trunk: a pear on a slope, all its weight in the hips
  f.tube({ part: 'trunk', bones: ['Hips', 'Waist', 'Loin', 'Body', 'Ribs', 'Chest'], k: 0.05, keys: [
    { p: [0, hy - 0.056, hz - 0.052], r: [0.09 * m + fat, 0.088] },
    { p: [0, hy + 0.0, hz + 0.012], r: [0.116 * m + fat, 0.118 + fat, 0.13 * m + fat] },
    { p: [0, ly - 0.004, lz + 0.016], r: [0.122 * w + fat, 0.12 + fat, 0.136 * w + fat] },
    { p: [0, by, bz + 0.01], r: [0.107 * w + fat, 0.106 + fat, 0.118 * w + fat] },
    { p: [0, cy, cz + 0.004], r: [0.086 * w * (0.72 + 0.28 * a) + fat, 0.086 + fat, 0.088 * w * (0.75 + 0.25 * a) + fat] },
    { p: [0, n[0][1] - 0.02, n[0][2] - 0.008], r: [0.06 * m + fat, 0.058, 0.06 * m] },
  ] });
  f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'], k: 0.04, keys: [
    { p: [0, cy + 0.028, cz + 0.022], r: [0.062 * m + fat, 0.066] },
    { p: n[0], r: [0.051 * w * male + fat, 0.054 * m + fat] },
    { p: n[1], r: [0.0435 * w * male + fat, 0.045 * m + fat] },
    { p: [0, n[2][1], n[2][2]], r: [0.04 * hs * m + fat, 0.041 * hs * m + fat] },
    { p: h(0, 0.012, 0.012), r: [0.038 * hs, 0.038 * hs] },
  ] });
  // the head of a small deer: a long face that hardly narrows, square at the nose
  f.tube({ part: 'head', bones: ['Head'], k: 0.022 * hs, keys: [
    { p: h(0, -0.0035, pz - 0.016), r: [0.0235 * hs, 0.0245 * hs, 0.022 * hs] },
    { p: h(0, 0.0045, lerp(0.078, pz, 0.4)), r: [0.0275 * hs, 0.031 * hs, 0.027 * hs] },
    { p: h(0, 0.0205, 0.072), r: [0.0385 * hs, 0.04 * hs, 0.038 * hs] },
    { p: h(0, 0.0265, 0.036), r: [0.0445 * hs, 0.0455 * hs, 0.044 * hs] },
    { p: h(0, 0.02, 0.0), r: [0.039 * hs, 0.041 * hs, 0.04 * hs] },
  ] });
  f.tube({ part: 'chin', bones: ['Jaw'], k: 0.014 * hs, keys: [
    { p: h(0, -0.018, 0.046), r: [0.03 * hs, 0.026 * hs] },
    { p: h(0, -0.0245, lerp(0.078, pz, 0.35)), r: [0.0205 * hs, 0.0165 * hs] },
    { p: h(0, -0.0265, pz - 0.022), r: [0.0165 * hs, 0.0125 * hs] },
  ] });
  f.both(() => {
    f.ball({ part: 'cheek', bone: 'Head', at: h(0.025, 0.0, 0.05), r: [0.0235 * hs + 0.4 * fat, 0.035 * hs, 0.037 * hs], k: 0.022 * hs, turn: [22, 0, 0] });
    f.ball({ part: 'lip', bone: 'Head', at: h(0.0125, -0.0085, pz - 0.012), r: [0.0175 * hs, 0.0165 * hs, 0.021 * hs], k: 0.012 * hs });
    f.ball({ part: 'head', bone: 'Head', at: h(0.033, 0.0535, 0.056), r: [0.0165 * hs, 0.0095 * hs, 0.026 * hs], k: 0.016 * hs, turn: [14, 0, -28] });
    f.dig({ cut: 'socket', at: ((e: V3): V3 => [e[0] + 0.007 * hs, e[1], e[2] + 0.003 * hs])(k.j('LeftEye')), r: [0.016 * hs, 0.0175 * hs * k.b('eyes'), 0.019 * hs * k.b('eyes')], k: 0.008 * hs });
    // nostrils like two commas in the square of the nose
    f.dig({ cut: 'nostril', at: h(0.0128, 0.0035, pz + 0.0055), r: [0.005 * hs, 0.0035 * hs, 0.007 * hs], k: 0.002 * hs });
  });
  f.mouth({ corner: h(0, -0.018, 0.082 + 0.012 * mz), tip: h(0, -0.0215, pz + 0.02), open: 6, gap: 0.003 * hs, sag: 0.002 * hs });
  cutAs(f, 'lips');

  f.both(() => {
    const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j)), at = (p: V3, q: V3, v: number): V3 => [lerp(p[0], q[0], v), lerp(p[1], q[1], v), lerp(p[2], q[2], v)];
    f.limb('fore', 0.03, () => {
      f.tube({ part: 'arm', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], side: [1, 0, 0], k: 0.014, keys: [
        { p: [sh[0] * 0.75, sh[1] + 0.045, sh[2] - 0.05], r: [0.034 * m, 0.046] },
        { p: [sh[0] + 0.008 * (a - 1), sh[1] - 0.004, sh[2] - 0.008], r: [0.0345 * a + 0.4 * fat, 0.042 * a + 0.4 * fat] },
        { p: at(sh, el, 0.6), r: [0.0285 * a + 0.4 * fat, 0.034 * a + 0.4 * fat] },
        { p: el, r: [0.0225 * a + 0.4 * fat, 0.0255 * a + 0.4 * fat] },
        { p: at(el, wr, 0.38), r: [0.0235 * a + 0.4 * fat, 0.0255 * a + 0.4 * fat] },
        { p: wr, r: [0.0145 * (0.6 + 0.4 * a), 0.0135 * (0.6 + 0.4 * a)] },
        { p: at(wr, ba, 0.7), r: [0.0185 * (0.6 + 0.4 * a), 0.0115 * (0.6 + 0.4 * a)] },
      ] });
      hand(f, wr, ba, 0.6 + 0.4 * a);
    });
    f.limb('hind', 0.036, () => {
      // the haunch, a wheel as wide as the hips, and the long shin that comes out from under it
      f.ball({ part: 'haunch', bone: 'LeftThigh', at: [hp[0] + 0.006, lerp(hp[1], kn[1], 0.42), lerp(hp[2], kn[2], 0.42) - 0.006], r: [0.07 * m + 0.6 * fat, 0.124 * (0.75 + 0.25 * w) + 0.4 * fat, 0.158 * (0.8 + 0.2 * w)], k: 0.034, turn: [22, 0, 0] });
      f.tube({ part: 'hindleg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot'], side: [1, 0, 0], k: 0.02, keys: [
        { p: [hp[0] * 0.8, hp[1], hp[2]], r: [0.055 * m, 0.085] },
        { p: at(hp, kn, 0.6), r: [0.052 * m, 0.072] },
        { p: [kn[0], kn[1] - 0.012, kn[2] - 0.018], r: [0.043 * m, 0.049 * m] },
        { p: at(kn, ho, 0.36), r: [0.04 * m, 0.049 * m] },
        { p: at(kn, ho, 0.72), r: [0.024 * (0.6 + 0.4 * m), 0.0275 * (0.6 + 0.4 * m)] },
        { p: [ho[0], ho[1] + 0.006, ho[2] + 0.004], r: [0.0215 * (0.6 + 0.4 * m), 0.0235] },
      ] });
      foot(f, ho, bt, ft, 0.6 + 0.4 * m);
    });
    // where the shoulder lies on the ribs
    if (a > 1.15) f.crease([[sh[0] * 0.2, sh[1] - 0.052, sh[2] + 0.06], [sh[0] * 0.8, sh[1] - 0.07, sh[2] + 0.02], [sh[0] + 0.02, sh[1] - 0.05, sh[2] - 0.02]], 0.012, 0.007 * Math.min(1, (a - 1) * 2));
    if (a > 1.15) f.ball({ part: 'trunk', at: [0.036 * w, sh[1] - 0.022, sh[2] + 0.012], r: [0.042 * w, 0.046, 0.034 * a], k: 0.022 });
  });
  // the tail: as thick at its root as the thigh, a leg as good as the others
  const tl = [1, 2, 3, 4, 5, 6, 7].map((i) => k.j(`Tail${i}`)), end = q.tail[7];
  f.limb('tail', 0.045, () => f.tube({ part: 'tail', bones: ['Hips', 'Tail1', 'Tail2', 'Tail3', 'Tail4', 'Tail5', 'Tail6', 'Tail7'], k: 0.05, keys: [
    { p: [0, hy - 0.012, hz - 0.03], r: [0.08 * m, 0.082] },
    ...tl.map((p, i) => ({ p: [p[0], p[1], p[2]] as V3, r: tailR(i / 7, 0.4 + 0.6 * w) + 0.25 * fat })),
    { p: [0, end[0], end[1]], r: 0.017 },
  ] }));
  if (pouch !== 'none') {
    // the pouch: a fold of the belly that hangs a little, its mouth turned up
    const full = joey ? 1 : 0.3, y = lerp(ly, hy, 0.4), z = lerp(lz, hz, 0.4);
    f.ball({ part: 'pouch', at: [0, y - 0.052, z + 0.1 * w + 0.016 * full], r: [0.084 * w + 0.004 * full, 0.076 + 0.008 * full, 0.052 + 0.024 * full], k: 0.03, turn: [30, 0, 0] });
  }
  if (joey) child(f, joey);
  // where the haunch lies on the flank (last: a flesh once asked where its skin is takes no more limbs into account)
  const hp = k.j('LeftThigh'), kn = k.j('LeftShin'), hc = [lerp(hp[1], kn[1], 0.42), lerp(hp[2], kn[2], 0.42) - 0.006];
  f.both(() => f.crease([118, 92, 66, 40, 14].map((q): V3 => { const c = Math.cos((q - 22) * D) * 0.158 * (0.8 + 0.2 * w), e = Math.sin((q - 22) * D) * 0.124 * (0.75 + 0.25 * w), s = Math.sin(22 * D), g = Math.cos(22 * D); return f.onto([hp[0] + 0.05, hc[0] + 1.04 * (e * g - c * s), hc[1] + 1.04 * (c * g + e * s)]).p.toArray() as V3; }), 0.011, 0.006));
  f.finer('y', 0, 0.05, 1.7);
  f.finer('y', h(0, -0.045, 0)[1], h(0, 0.07, 0)[1], 1.8);
  f.finer('z', wr0(k), h(0, 0, pz + 0.03)[2], 1.35);
}
const wr0 = (k: Kit): number => k.j('LeftHand')[2] - 0.02;
/** A hand: a palm and five fingers, a claw's length apart, hanging from the wrist. */
const FINGERS: [number, number, number][] = [[-0.0155, 0.008, 0.021], [-0.0085, 0.015, 0.031], [0.0, 0.018, 0.035], [0.0085, 0.0155, 0.031], [0.0155, 0.009, 0.022]];
function hand(f: Flesh, wr: V3, ba: V3, g: number): void {
  const d = new Vector3(0, ba[1] - wr[1], ba[2] - wr[2]).normalize();
  f.ball({ part: 'hand', bone: 'LeftPaw', at: [ba[0], ba[1], ba[2]], r: [0.0205 * g, 0.0125 * g, 0.021 * g], k: 0.008, turn: [-Math.atan2(d.y, d.z) / D, 0, 0] });
  for (const [dx, a, b] of FINGERS) f.tube({ part: 'finger', bones: ['LeftPaw'], k: 0.003, keys: [{ p: [ba[0] + dx * g * 0.8, ba[1] + d.y * a * g, ba[2] + d.z * a * g], r: 0.0065 * g }, { p: [ba[0] + dx * g * 1.18, ba[1] + d.y * b * g - 0.003 * g, ba[2] + d.z * b * g], r: 0.0052 * g }] });
}
/** The hind foot: a ski of a sole, one toe that does all the work, one beside it, and two thin ones grown together to comb with. */
function foot(f: Flesh, ho: V3, bt: V3, ft: number, g: number): void {
  const at = (v: number): V3 => [lerp(ho[0], bt[0], v), lerp(ho[1], bt[1], v), lerp(ho[2], bt[2], v)];
  f.tube({ part: 'foot', bones: ['LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.012, keys: [
    { p: [ho[0], ho[1] - 0.006, ho[2] - 0.008], r: [0.0245 * g, 0.036, 0.034] },
    { p: ((p: V3): V3 => [p[0], 0.033, p[2]])(at(0.4)), r: [0.024 * g, 0.031] },
    { p: [bt[0], 0.0295, bt[2] - 0.004], r: [0.0305 * g, 0.0275] },
    { p: [bt[0] + 0.004, 0.0245, bt[2] + 0.034 * ft], r: [0.0265 * g, 0.0225] },
  ] });
  f.tube({ part: 'toes', bones: ['LeftToe'], side: [1, 0, 0], k: 0.006, keys: [{ p: [bt[0] + 0.0015, 0.0235, bt[2] + 0.02], r: [0.0185 * g, 0.02] }, { p: [bt[0] + 0.002, 0.0205, bt[2] + 0.108 * ft], r: [0.0175 * g, 0.0185] }] });
  f.tube({ part: 'toes', bones: ['LeftToe'], side: [1, 0, 0], k: 0.005, keys: [{ p: [bt[0] + 0.0245 * g, 0.019, bt[2] + 0.004], r: [0.013 * g, 0.0155] }, { p: [bt[0] + 0.0325 * g, 0.0155, bt[2] + 0.06 * ft], r: [0.0122 * g, 0.0135] }] });
  f.tube({ part: 'toes', bones: ['LeftToe'], side: [1, 0, 0], k: 0.005, keys: [{ p: [bt[0] - 0.0225 * g, 0.019, bt[2] + 0.0], r: [0.0095 * g, 0.0135] }, { p: [bt[0] - 0.0265 * g, 0.0145, bt[2] + 0.044 * ft], r: [0.0095 * g, 0.0115] }] });
}
/** The joey that looks out of the pouch: a head, a neck that goes down into it, and two paws on the edge. */
function child(f: Flesh, j: { at: V3; head: V3; s: number }): void {
  const { at, head: o, s } = j, h: H = (x, y, z) => [x * s, o[1] + y * s, o[2] + z * s];
  f.limb('joey', 0.012, () => {
    f.tube({ part: 'joey', bones: ['Joey', 'JoeyHead'], k: 0.012, keys: [{ p: at, r: 0.042 * s }, { p: h(0, -0.05, -0.028), r: 0.042 * s }, { p: h(0, 0.004, 0.002), r: 0.037 * s }] });
    f.tube({ part: 'joeyhead', bones: ['JoeyHead'], k: 0.014, keys: [
      { p: h(0, -0.001, 0.108), r: [0.0235 * s, 0.022 * s] },
      { p: h(0, 0.014, 0.066), r: [0.0375 * s, 0.0385 * s] },
      { p: h(0, 0.026, 0.026), r: [0.0465 * s, 0.0465 * s] },
      { p: h(0, 0.02, 0.0), r: [0.04 * s, 0.041 * s] },
    ] });
    // (one by one: what is mirrored has a limb of its own on the other side)
    for (const g of [1, -1]) {
      f.ball({ part: 'joeyhead', bone: 'JoeyHead', at: h(0.012 * g, -0.012, 0.106), r: [0.0165 * s, 0.0145 * s, 0.018 * s], k: 0.008 });
      f.dig({ cut: 'socket', at: h((JEYE[0] + 0.007) * g, JEYE[1], JEYE[2] + 0.004), r: [0.0165 * s, 0.021 * s, 0.022 * s], k: 0.006 });
    }
  });
}

type C = Record<string, [number, number, number]>;
function paint(p: Spot, c: C, t: Traits): void {
  const N = noted<Notes>(t), { hs, joey } = N, o = N.h(0, 0, 0), u = Math.abs(p.x) / hs, v = (p.y - o[1]) / hs, z = (p.z - o[2]) / hs, pat = t.pattern, wild = (noise(p.x, p.y, p.z, 0.03, t.seed) - 0.5) * 2, fine = (noise(p.x, p.y, p.z, 0.01, t.seed + 3) - 0.5) * 2;
  const head = p.part === 'head' || p.part === 'cheek' || p.part === 'lip' || p.part === 'chin', arm = p.part === 'arm' || p.part === 'hand' || p.part === 'finger', foot = p.part === 'foot' || p.part === 'toes', leg = p.part === 'hindleg' || p.part === 'haunch', trunk = p.part === 'trunk' || p.part === 'pouch' || p.part === 'neck', young = joey && (p.part === 'joey' || p.part === 'joeyhead'), isEar = p.on === 'ear' || p.on === 'earIn', tail = p.part === 'tail';
  p.set(c.coat);
  // how far down the breast and the belly a place is (0 to 1), whatever slope it is on
  const low = p.part === 'pouch' ? 1 : p.part === 'neck' ? 1 - edge(0.5 * p.ny - 0.85 * p.nz + 0.2 * wild, -0.5, 0.1) : p.part === 'trunk' ? p.under(-30 + 12 * wild + 14 * jag(p, 0.07, t.seed), 6) : 0, back = p.part === 'trunk' || p.part === 'neck' || tail ? edge(p.round + 14 * wild, 52, 26) : 0, inner = p.nx * p.side < -0.35 ? 1 : 0;
  const hand = arm ? (p.part === 'arm' ? edge(p.s + 0.03 * wild, 0.8, 0.06) : 1) : 0, toes = foot ? (p.part === 'toes' ? 1 : edge(p.z + 0.02 * wild, N.toe[2] - 0.05, 0.05)) : 0;
  if (young || (isEar && joey && p.y < o[1] - 0.12)) {
    const s = joey!.s, y = (p.y - joey!.head[1]) / s, q = (p.z - joey!.head[2]) / s;
    p.mix(c.light, 0.18);
    if (p.on === 'earIn') p.set(c.earIn);
    if (p.part === 'joeyhead' && !p.on) p.mix(c.light, 0.85 * (1 - edge(y + 0.004 * wild - 0.05 * q, -0.007, 0.004))).mix(c.dark, 0.35 * edge(q, 0.075, 0.025) * edge(y, 0.004, 0.01));
    return;
  }
  // every one of them: darker along the back, pale below and inside the legs
  const pale = pat === 'red' ? 0.9 : pat === 'tree' ? 1 : 0.85;
  p.mix(c.dark, (pat === 'rock' || pat === 'tree' ? 0.15 : 0.3) * back * (tail ? 0.7 : 1));
  if (trunk) p.mix(c.light, pale * low * (p.part === 'trunk' ? edge(p.s, 0.16, 0.1) : 1));
  if ((arm || leg || foot) && inner) p.mix(c.light, 0.55 * (1 - hand));
  if (leg) p.mix(c.light, 0.4 * (p.part === 'hindleg' ? edge(p.s + 0.04 * wild, 0.62, 0.16) : 0));
  if (pat === 'red') {
    if (arm) p.mix(c.light, 0.45 * edge(p.s, 0.4, 0.2) * (1 - hand)).mix(c.dark, 0.75 * hand);
    if (foot) p.mix(c.light, 0.6 * (1 - toes)).mix(c.dark, 0.6 * toes);
    if (tail) p.mix(c.light, 0.5 * edge(p.s + 0.03 * wild, 0.42, 0.3));
  }
  if (pat === 'plain') {
    if (arm) p.mix(c.dark, 0.85 * hand);
    if (foot) p.mix(c.dark, 0.75 * toes);
    if (tail) p.mix(c.dark, 0.85 * edge(p.s + 0.05 * jag(p, 0.05, t.seed), 0.74, 0.03));
  }
  if (pat === 'wallaby') {
    // rust over the nape and the shoulders, and everything it touches the world with is black
    const cape = p.part === 'neck' ? 1 - low : p.part === 'trunk' ? edge(p.s + 0.05 * wild, 0.72, 0.1) * (1 - low) : arm ? 1 - edge(p.s, 0.3, 0.2) : 0;
    p.mix(c.rust, 0.85 * cape);
    if (arm) p.mix(c.dark, 0.92 * hand);
    if (foot) p.mix(c.dark, 0.35 + 0.57 * toes);
    if (tail) p.mix(c.light, 0.3 * edge(p.s, 0.2, 0.2)).mix(c.dark, 0.9 * edge(p.s + 0.05 * jag(p, 0.05, t.seed), 0.8, 0.03));
  }
  if (pat === 'rock') {
    // legs of orange, a white line along the flank with a dark one over it, a tail in rings
    if (arm || leg || foot) p.set(c.rust).mix(c.light, 0.6 * inner * (1 - hand)).mix(c.dark, 0.7 * hand + 0.35 * toes);
    if (p.part === 'trunk') { const r = p.round + 5 * wild; p.mix(c.dark, 0.8 * edge(r, 74, 4) * edge(p.s, 0.3, 0.2)).mix(c.dark, 0.75 * (1 - edge(Math.abs(r + 3), 6, 2)) * edge(p.s, 0.38, 0.06) * (1 - edge(p.s, 0.86, 0.05))).mix(c.light, 0.95 * (1 - edge(Math.abs(r + 18), 8, 2)) * edge(p.s, 0.38, 0.06) * (1 - edge(p.s, 0.86, 0.05))); }
    if (p.part === 'neck') p.mix(c.dark, 0.7 * edge(p.round + 5 * wild, 76, 4));
    if (tail) { const r = p.along * 13 + 0.25 * wild, f = r - Math.floor(r); p.mix(c.rust, 0.75 * edge(p.s, 0.16, 0.1)).mix(c.dark, 0.88 * edge(p.s, 0.16, 0.05) * edge(f, 0.5, 0.05) * (1 - edge(f, 0.95, 0.04))).mix(c.dark, 0.88 * edge(p.s, 0.93, 0.02)); }
  }
  if (pat === 'tree') {
    // gold below, on the limbs and in two stripes down the back
    if (arm || leg || foot) p.mix(c.light, leg ? 0.95 * edge(p.part === 'hindleg' ? p.s + 0.06 * wild : 0, 0.42, 0.1) : arm ? 0.95 * edge(p.s + 0.05 * wild, 0.24, 0.08) : 1).mix(c.dark, 0.35 * Math.max(hand * (p.part === 'arm' ? 0 : 1), p.part === 'toes' ? 1 : 0));
    if (p.part === 'trunk') p.mix(c.light, 0.9 * (1 - edge(Math.abs(p.round - 72 + 4 * wild), 5, 2)) * edge(p.s, 0.14, 0.1) * (1 - edge(p.s, 0.82, 0.08)));
    if (p.part === 'neck') p.mix(c.light, 0.6 * (1 - edge(p.round + 10 * wild, 20, 30)));
    if (tail) { const spot = edge(noise(p.x, p.y, p.z, 0.05, t.seed + 7), 0.55, 0.05); p.mix(c.light, 0.85 * edge(p.s, 0.1, 0.05) * (0.35 + 0.65 * spot)); }
  }
  if (isEar) {
    const L = N.ear, top = L[3][1], at = clamp((p.y - L[0][1]) / (top - L[0][1]), 0, 1);
    if (p.on === 'ear') p.mix(c.dark, 0.3 + (pat === 'wallaby' || pat === 'plain' ? 0.5 : 0.25) * edge(at + 0.03 * wild, 0.68, 0.1));
    else p.set(c.earIn).tone(0.88 + 0.14 * at).mix(c.light, 0.45 * edge(at + 0.08 * fine, 0.55, 0.4)).mix(c.dark, 0.5 * edge(at + 0.03 * wild, 0.93, 0.04));
  }
  if (head && !p.on) face(p, c, t, N, u, v, z, wild);
  if (p.on === 'lid') p.mix(c.dark, 0.25);
  if (p.on === 'pouch') p.mix(c.light, pale * 0.8).tone(0.94);
  // (the shade inside the mouth of the pouch)
  if (t.options.pouch !== 'none' && !p.on && trunk && p.nz > 0.1 && Math.abs(p.x) < 0.062) p.mix(c.dark, 0.7 * (1 - edge(Math.abs(p.y - N.rim - 0.012 - 1.6 * p.x * p.x), 0.006, 0.006)));
  if (!p.on && (p.part === 'lip' || p.part === 'hand' || p.part === 'finger' || p.part === 'toes' || p.part === 'joeyhead' || (p.part === 'trunk' && (p.s > 0.97 || p.s < 0.03)))) p.on = 'skin';
}
/** The mask of its kind, and the lips: dark along both edges, red behind them and ever darker down the throat. */
function face(p: Spot, c: C, t: Traits, N: Notes, u: number, v: number, z: number, wild: number): void {
  const { hs, tip: pz } = N, pat = t.pattern, E = N.eye, eyeD = Math.hypot(Math.abs(p.x) - E[0], p.y - E[1], p.z - E[2]) / (hs * t.body.eyes), z0 = 0.082 + 0.012 * t.body.muzzle;
  // how far a place is above the line from the corner of the lips to the root of the ear
  const line = (za: number, va: number, zb: number, vb: number): number => { const dz = zb - za, dv = vb - va, f = clamp(((z - za) * dz + (v - va) * dv) / (dz * dz + dv * dv), 0, 1); return Math.hypot(z - za - dz * f, v - va - dv * f) + 0.0016 * wild; }, muz = edge(z, z0 - 0.005, 0.02);
  p.mix(c.light, 0.9 * (1 - edge(v + 0.004 * wild + 0.09 * (z - 0.05), -0.016, 0.005)));
  if (pat === 'red') {
    // white from the lip to under the eye, and a black smear before it
    p.mix(c.light, 0.95 * (1 - edge(line(pz - 0.008, -0.0125, 0.045, 0.002), 0.0088 - 0.0025 * muz, 0.002)));
    p.mix(c.dark, 0.85 * (1 - edge(line(pz - 0.018, 0.0, pz - 0.05, 0.0075), 0.0052, 0.002)) * edge(u, 0.013, 0.003));
    p.mix(c.dark, 0.3 * edge(v, 0.012, 0.012) * muz);
  } else if (pat === 'plain') p.mix(c.dark, 0.5 * muz * edge(v, -0.004, 0.01)).mix(c.light, 0.35 * (1 - edge(line(z0 - 0.02, -0.004, 0.03, 0.004), 0.011, 0.005)));
  else if (pat === 'wallaby') {
    p.mix(c.dark, 0.88 * edge(z + 0.35 * v + 0.004 * wild, z0 + 0.008, 0.012) * edge(v, -0.008, 0.004));
    p.mix(c.light, 0.95 * (1 - edge(line(pz - 0.012, -0.0135, 0.038, -0.001), 0.006, 0.002))).mix(c.dark, 0.45 * edge(v, 0.04, 0.012) * (1 - edge(u, 0.028, 0.01)));
  } else if (pat === 'rock') p.mix(c.dark, 0.8 * (1 - edge(u + 0.002 * wild, 0.008, 0.003)) * edge(v, 0.01, 0.01)).mix(c.dark, 0.7 * (1 - edge(line(pz - 0.02, 0.004, 0.075, 0.022), 0.0055, 0.002))).mix(c.light, 0.95 * (1 - edge(line(pz - 0.014, -0.0115, 0.022, 0.004), 0.0075, 0.002)));
  else if (pat === 'tree') p.mix(c.light, 0.85 * (1 - edge(v + 0.3 * (0.05 - z) + 0.004 * wild, 0.012, 0.008))).mix(c.dark, 0.35 * edge(z, z0, 0.03) * edge(v, 0.002, 0.01));
  p.mix(c.light, 0.55 * (1 - edge(eyeD + 0.0012 * wild, 0.0245, 0.003)));
  const tip = pz + 0.02, on = clamp((z - z0) / (tip - z0), 0, 1), f = z - z0, off = Math.abs(v + 0.018 + 0.0035 * on + 0.002 * Math.sin(Math.PI * on)), d = f < 0 ? Math.hypot(off, f) - 0.0016 : off - 0.0016 - 0.052 * f, deep = p.cut === 'lips' || d < 0.0025 ? -N.flesh.at(p.x, p.y, p.z) / hs : 0;
  p.mix(c.lips, 0.9 * Math.max(1 - edge(d, 0.0028, 0.0008), edge(deep, 0.0022, 0.001), p.cut === 'nostril' ? 1 : 0));
  if (deep > 0) p.mix(c.mouth, edge(deep, 0.0075, 0.002)).tone(1 - 0.6 * edge(deep, 0.03, 0.02));
  if (p.part === 'lip') for (const [y, q] of [[0.002, 0], [-0.0035, 0.0045], [-0.0085, 0]]) p.mix(c.dark, 0.7 * (1 - edge(Math.hypot(z - pz + 0.022 + q, v - y), 0.0013, 0.001)));
}

function parts(k: Kit): void {
  const N = noted<Notes>(k.traits), { hs, h, tip: pz, joey } = N, head = k.on('Head'), e = k.b('ears'), ft = k.b('feet'), g = 0.6 + 0.4 * (0.7 * k.b('bulk') + 0.3), ga = 0.6 + 0.4 * k.b('arms');
  eyes(k, { at: k.j('LeftEye'), r: 0.0172 * k.b('eyes') * hs, dir: [1, 0.08, 0.55], iris: 0.96, pupil: 0.55, lid: 17, slant: -6, rim: 0.24, glint: 0.3, lash: 0.11 });
  k.ear({ line: earLine(k.traits, h), face: [0.5, 0, 1], wide: (v) => hs * (0.45 + 0.55 * Math.min(1.3, e)) * (0.0125 + 0.0225 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(v, 0, 1), 0.78)), 0.8)) * (v > 0.84 ? Math.sqrt(Math.max(0.004, 1 - ((v - 0.84) / 0.16) ** 2)) : 1), cup: 0.85, thick: 0.007 * hs, bones: ['Ear', 'Ear2'], rows: 15 });
  // the nose: a square black cushion with a notch below
  k.bead('nose', h(0, 0.0042, pz + 0.0012), [0.0185 * hs, 0.0155 * hs, 0.0118 * hs], head, { rows: 12, cols: 20, warp: (p) => { p.x = Math.sign(p.x) * Math.pow(Math.abs(p.x), 0.8) * (0.86 + 0.16 * p.y); p.y = Math.sign(p.y) * Math.pow(Math.abs(p.y), 0.85); if (p.z > 0) p.z -= 0.75 * Math.exp(-(((Math.abs(p.x) - 0.58) / 0.2) ** 2) - ((p.y - 0.05) / 0.3) ** 2); } });
  k.cord('tongue', [h(0, -0.022, 0.095), h(0, -0.022, pz - 0.03), h(0, -0.0235, pz - 0.012)], [0.0025 * hs, 0.0085 * hs], k.on('Jaw'));
  for (const s of [1, -1]) k.bead('tooth', h(0.0042 * s, -0.0215, pz - 0.01), [0.0038 * hs, 0.0055 * hs, 0.0028 * hs], head, { rows: 5, cols: 8 });
  whiskers(k, h, hs, [0.028, -0.004, pz - 0.012], [[0.005, 0.2, 0.05], [-0.001, -0.05, 0.055], [-0.006, -0.3, 0.045]]);
  coat(k);
  // (the girth of a trunk that stands on end goes round its middle, behind the elbows)
  const mid = [0, 1, 2].map((i) => lerp(k.j('Loin')[i], k.j('Body')[i], 0.3)) as V3, half = k.flesh.hit(mid, [1, 0, 0], 1, true);
  k.anchor('girth', { bone: 'Loin', at: mid, r: half?.x ?? 0.11 });
  // claws: small ones to scratch with, and one like a spike on the great toe
  const wr = k.j('LeftHand'), ba = k.j('LeftPaw'), d = new Vector3(0, ba[1] - wr[1], ba[2] - wr[2]).normalize(), bt = k.j('LeftToe');
  k.claws('Paw', FINGERS.map(([dx, , b]) => [ba[0] + dx * ga * 1.18, ba[1] + d.y * b * ga - 0.002, ba[2] + d.z * b * ga]), 0.017 * ga, 0.0042 * ga, { ahead: [0, d.y, d.z], drop: 0.35 });
  k.claws('Toe', [[bt[0] + 0.002, 0.0235, bt[2] + 0.115 * ft]], 0.046 * ft, 0.0125 * g, { drop: 0.3 });
  k.claws('Toe', [[bt[0] + 0.0335 * g, 0.0175, bt[2] + 0.066 * ft]], 0.027 * ft, 0.008 * g, { drop: 0.3 });
  k.claws('Toe', [[bt[0] - 0.031 * g, 0.0145, bt[2] + 0.049 * ft], [bt[0] - 0.023 * g, 0.0145, bt[2] + 0.051 * ft]], 0.014, 0.0036, { drop: 0.3 });
  if (joey) {
    const { head: o, s } = joey, l: H = (x, y, z) => [x * s, o[1] + y * s, o[2] + z * s], js = k.on('JoeyHead');
    eyes(k, { at: l(...JEYE), r: 0.0205 * s, dir: [1, 0.08, 0.6], iris: 0.97, pupil: 0.58, lid: 10, slant: -4, rim: 0.2, glint: 0.32, lash: 0.1, bone: 'JoeyEye', lidBone: 'JoeyLid' });
    k.ear({ line: JEAR.map((p) => l(...p)), face: [0.55, 0, 1], wide: (v) => s * (0.012 + 0.021 * Math.pow(Math.sin(Math.PI * Math.pow(clamp(v, 0, 1), 0.78)), 0.8)) * (v > 0.84 ? Math.sqrt(Math.max(0.004, 1 - ((v - 0.84) / 0.16) ** 2)) : 1), cup: 0.8, thick: 0.006 * s, bones: ['JoeyEar', 'JoeyEar2'], rows: 11 });
    k.bead('nose', l(0, 0.004, 0.1285), [0.0145 * s, 0.0105 * s, 0.007 * s], js, { rows: 8, cols: 14 });
  }
}
/** The mouth of the pouch, a soft roll of skin; and the fur where it is long enough to stand out. */
function coat(k: Kit): void {
  const N = noted<Notes>(k.traits), fur = k.b('fur'), { h, hs } = N;
  if (N.joey || k.opt('pouch') !== 'none') {
    const z = lerp(k.j('Loin')[2], k.j('Hips')[2], 0.42), full = N.joey ? 1 : 0, pts = Array.from({ length: 17 }, (_, i) => { const a = (-1 + i / 8) * 46 * D, d = new Vector3(Math.sin(a), 0, Math.cos(a)), p = k.flesh.hit([0, N.rim + 0.05 * Math.sin(a) ** 2, z], d, 1, true) ?? new Vector3(0, N.rim, z); return p.addScaledVector(d, 0.002 + full * 0.03 * Math.pow(Math.cos(a), 10)); });
    k.coat('pouch', (sink) => sweep(sink, pts, (f) => 0.0035 + (0.008 + 0.002 * full) * Math.sin(Math.PI * f), k.trunkAt, { cols: k.n(8), caps: true }));
  }
  if (fur < 0.1) return;
  const o = { len: 0.02 + 0.03 * fur, wide: 0.0085 + 0.004 * fur, gap: 0.021 + 0.003 * fur, rise: 0.12 + 0.1 * fur, droop: 0.1, thick: 0.32, points: 4 }, shaggy = clamp((fur - 0.45) * 2, 0, 1);
  if (shaggy) k.shag((q) => (q.part === 'cheek' && q.n.z < 0.2 && Math.abs(q.n.x) > 0.3 && q.y < h(0, 0.02, 0)[1] ? 0.7 : 0), { ...o, len: o.len * 0.8 * hs, way: (p) => [Math.sign(p.x) * 0.3, -0.7, -0.9] });
  k.shag((q) => (q.part === 'neck' && q.round < -20 && q.s < 0.6 ? 0.7 : q.part === 'trunk' && q.s > 0.86 && q.round < -30 ? 0.6 : 0), { ...o, len: o.len * 1.15, way: (_p, n) => [n.x * 0.3, -1, 0.15] });
  k.shag((q) => (q.part === 'haunch' && q.n.z < -0.2 && q.n.y < 0.3 ? 0.55 : q.part === 'arm' && q.s > 0.4 && q.s < 0.62 && q.n.y < 0 ? 0.7 : 0), { ...o, way: () => [0, -1, -0.4] });
  if (shaggy) k.shag((q) => (q.part === 'trunk' || q.part === 'neck' ? 0.75 * shaggy : q.part === 'haunch' ? 0.6 * shaggy : q.part === 'tail' && q.s < 0.9 ? 0.5 * shaggy : q.part === 'arm' && q.s < 0.6 ? 0.5 * shaggy : 0), { ...o, len: o.len * 1.1, seed: 4, way: (_p, n) => [n.x * 0.25, -1, -0.35] });
}
// ---- how it goes about --------------------------------------------------------------------------------------------------------------------------------
const ARMS = ['FL', 'FR'] as const, FEET = ['HL', 'HR'] as const;
/** As it stands about, on the whole of its feet. */
const stand = (p: APose, a: ClipContext): void => { carried(p, a); p.leg('H', { lay: 1 }); };
type Arm = Parameters<typeof arm>[2];
/** The arms, that hang from the chest and go with it, both or one; what is not said is as modelled. */
function hands(p: APose, o: Arm = {}, only?: 'FL' | 'FR'): void {
  for (const id of ARMS) if (!only || only === id) arm(p, id, o), reach(p, id);
}
/** The tail stands where it stands at rest, whatever the hips do over it: a third leg. `z` leg lengths further ahead. */
const prop = (p: APose, k = 1, z = 0): void => { const [, y, tz] = p.skel.j('Tail5'); tailTo(p, y, tz + z * legOf(p.skel), 4, k); };
/** A hand put on the ground, `k` of the way from where it is, `lift` over it: at a place ahead, in the animal's own units. */
function paw(p: APose, id: 'FL' | 'FR', z: number, k = 1, lift = 0, out = 0): void {
  const s = p.skel, x = s.j('LeftPaw')[0], g = p.legs[id], was = g.up, L = legOf(s);
  put(p, id, new Vector3((x + out * L) * (id === 'FL' ? 1 : -1), 0.017 + lift * L, z), k);
  g.up += 0.5 * k * (1 - k) * Math.max(0, was - g.up);
  reach(p, id, 0.3);
  g.flat = Math.max(g.flat, ramp(k, 0.5, 1)) * (1 - ramp(lift, 0.05, 0.2));
  g.tip = -28 * g.flat;
  g.curl = 50 * ramp(lift, 0.04, 0.2) + g.curl * (1 - k);
}
const armLong = (p: APose): number => { const [a, b, c, d] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map((n) => new Vector3(...p.skel.j('Left' + n))); return a.distanceTo(b) + b.distanceTo(c) + c.distanceTo(d); };
/** Down on all fours as it grazes, `k` of the way: the shoulders between the arms, the hips the highest of it, the tail behind. `high` is how long the arms are held, 0 to 1. */
function crouch(p: APose, k: number, high = 0.86): void {
  p.y += 0.1 * k;
  p.z -= 0.1 * k;
  stoop(p, armLong(p) * high + 0.017, k);
  hands(p, { up: 0.12 * k, ahead: 0.1 * k });
  for (const [id, d] of [['FL', 0.035], ['FR', -0.01]] as const) paw(p, id, bone(p, 'LeftUpperArm').p.z + d, k);
  prop(p);
}
/** The joey in the pouch: `out` over 0 leans out over the edge and under 0 dives; its head turned; its eyes shut. */
function young(p: APose, o: { out?: number; left?: number; up?: number; tilt?: number; shut?: number; ear?: number }): void {
  if (!p.skel.has('Joey')) return;
  const out = o.out ?? 0, dive = Math.max(0, -out);
  p.turn('Joey', out > 0 ? 16 * out : -52 * dive);
  p.turn('JoeyHead', -(o.up ?? 0) - 10 * Math.max(0, out) + 62 * dive, (o.left ?? 0) * (1 - dive), -(o.tilt ?? 0));
  // (it is small in there)
  if (dive) { const s = 1 - 0.62 * Math.min(1, dive); p.scales.set('JoeyHead', [s, s, s]); }
  for (const [side, g] of [['Left', 1], ['Right', -1]] as const) {
    p.turn(`${side}JoeyEar`, -34 * dive - (o.ear ?? 0) * (g > 0 ? 1 : 0.3), 0, -20 * dive * g);
    if (o.shut) p.turns.set(`${side}JoeyLid`, new Quaternion().setFromAxisAngle(new Vector3(0.6, 0, -g).normalize(), 98 * D * o.shut));
  }
}
/** Whoever sits in the pouch looks at the world, whatever the mother does; when she makes haste it keeps its head down. */
const JOEYS: Record<string, number> = { Run: -0.35, Canter: -0.1, Jump: -0.5, Attack: -0.8, Threaten: -0.4, Hurt: -1, Die: -1, Dead: -1, Scared: -1, Sleep: -1, FallAsleep: -1, Box: -0.7, KickOnTail: -1, Swim: 0.2, Lounge: 0.2, LoungeDown: 0.1, Lie: -1, LieDown: -1, GetUp: -1 };
function alive(name: string, c: AnimalClip): AnimalClip {
  if (name === 'JoeyPeek') return c;
  const len = typeof c.length === 'number' ? c.length : 1, n = Math.max(1, Math.round(len / 2.6)), out = JOEYS[name] ?? 0;
  return { ...c, fn: (p, t, u, a) => {
    c.fn(p, t, u, a);
    if (name !== 'Swim') { const y = p.skel.j('Tail6')[1] / tailR(5 / 7, 1); overGround(p, (i) => 0.94 * y * tailR(i / 7, 1)); }
    const at = (t / len) * n, calm = typeof c.length === 'number' && c.loop ? 1 : 0.2;
    young(p, { out, left: 16 * calm * Math.sin(TAU * at) + 9 * calm * Math.sin(TAU * at * 2 + 1), up: 5 * calm * Math.sin(TAU * at + 2) + (typeof c.length === 'string' ? 5 * Math.sin(TAU * t) : 0), tilt: 7 * calm * Math.sin(TAU * at + 0.6), ear: 14 * calm * Math.max(0, Math.sin(TAU * at * 2)), shut: name === 'Sleep' || name === 'Dead' ? 1 : 0 });
  } };
}
/**
 * The hop: down on both feet at once at `u` nought, the legs give and throw it up again, and in the air the feet swing
 * ahead under it. The tail goes down as the legs push and up as they come forward, or the trunk would nod with every one.
 */
function hopOn(p: APose, u: number, g: { time: number; stride: number }, o: { down: number; low: number; high: number; mid: number; lift: number; tuck: number; trail: number; nod: number; tail: number; swing: number }): void {
  const y = hopping(u, o.down, g.time), mid = o.down * 0.5;
  tilt(p, -o.low + o.nod * Math.cos(TAU * (u - o.down - 0.05)));
  // (no higher than the legs are long at the two ends of the step)
  const s0 = p.skel, L = legOf(s0), [, hy] = s0.j('LeftThigh'), far = ['LeftShin', 'LeftFoot', 'LeftToe'].reduce((m, n, i) => m + new Vector3(...s0.j(n)).distanceTo(new Vector3(...s0.j(['LeftThigh', 'LeftShin', 'LeftFoot'][i]))), 0);
  p.y += Math.min(o.high, (Math.sqrt(Math.max(0.01, (0.965 * far) ** 2 - ((g.stride * o.down * L) / 2 + 0.03) ** 2)) + s0.j('LeftToe')[1] - hy) / L) + y;
  for (const id of FEET) sole(p, id, step(u, id === 'HL' ? 0 : 0.012, o.down), { half: (g.stride * o.down) / 2, mid: o.mid, lift: o.lift, over: Math.max(0, y), roll: 0.34, tuck: o.tuck, curl: 34, trail: o.trail, toes: 0.16 });
  within(p, 'H');
  p.spine({ arch: 5 + 7 * Math.cos(TAU * (u - mid)) });
  // (highest as the feet are furthest ahead, lowest as they leave)
  p.tail({ up: o.tail + o.swing * Math.cos(TAU * (u - 0.98)), curl: -34 + 16 * Math.cos(TAU * (u - 1.12)) });
  p.level(0.86);
  // the arms are held to the breast and shaken by it a little
  const s = Math.cos(TAU * (u - mid - 0.08));
  hands(p, { up: 0.24 - 0.09 * s, ahead: 0.02 + 0.05 * s, out: -0.03, curl: 34 });
}
/**
 * The slow walk, on five: down on the hands and the tail, which carries the hips as well as any leg while both hind feet
 * swing ahead of the hands together; and on the hind feet again while the hands and the tail are moved up.
 */
function five(p: APose, u: number, g: { stride: number }, much = 1, o: { high?: number; way?: 1 | -1; head?: number } = {}): void {
  const s = p.skel, L = legOf(s), st = g.stride * much, hind = 0.56, fore = 0.54, way = o.way ?? 1, v = way > 0 ? u : 1 - u;
  const up = pulse(v, 0.78, 0.34);
  p.y += 0.16 + 0.16 * up * Math.min(1, much + 0.2);
  p.z += 0.1 * much * wave(v - 0.55);
  stoop(p, armLong(p) * (o.high ?? 0.83) - 0.01 * up);
  p.spine({ arch: 7 - 9 * wave(v - 0.55) });
  for (const id of FEET) { const q = step(v, id === 'HL' ? 0 : 0.02, hind); sole(p, id, q, { half: (st * hind) / 2, mid: 0.16, lift: 0.2 * Math.min(1, much + 0.2), out: 0.1, roll: 0.62, curl: 20, trail: 0.05, toes: 0.1 }); }
  const sh = bone(p, 'LeftUpperArm').p.z;
  for (const [id, b] of [['FL', 0.5], ['FR', 0.535]] as const) {
    const q = step(v, b, fore), z = sh + 0.02 + (q.way * st * fore * L) / 2;
    p.legs[id].flat = 1;
    paw(p, id, z, 1, q.air >= 0 ? 0.26 * Math.sin(Math.PI * q.air) : 0, -0.09);
  }
  // the tail takes its step with the hands
  const n = 5, q = step(v, 0.53, 0.5), rest = s.at[s.index.Tail6], t1 = bone(p, 'Tail1').p, whole = s.roles.tail.slice(0, n).reduce((m, b, i) => m + s.at[s.index[b]].distanceTo(s.at[s.index[s.roles.tail[i + 1]]]), 0), mid = t1.z - Math.sqrt(Math.max(0.01, (0.93 * whole) ** 2 - t1.y ** 2)) + (st * 0.5 * L) / 2;
  tailTo(p, rest.y + (q.air >= 0 ? 0.1 * L * Math.sin(Math.PI * q.air) : 0), mid + (q.way * st * 0.5 * L) / 2, n);
}
/** The trunk raised about the hips and the legs stretched under it, `k` of the way: how it looks over the grass. */
function tall(p: APose, k: number, deg = 20, high = 0.42): void {
  tilt(p, deg * k);
  p.y += high * k;
  p.z += 0.12 * k;
  p.neck({ up: -0.3 * deg * k }).head({ up: -0.5 * deg * k });
}
/** Sitting on its rump like somebody on a beach, `k` of the way: the legs out ahead, the belly between them. */
function sat(p: APose, k: number): void {
  const [, y, z] = p.skel.j('Tail1');
  tilt(p, 14 * k);
  p.hips(12 * k);
  p.spine({ arch: 16 * k });
  p.neck({ up: -8 * k }).head({ up: -9 * k });
  settle(p, ramp(k, 0, 1), [['Hips', [0, y - 0.055, z + 0.035]], ['Hips', [0, y - 0.07, z - 0.05]]], 0.02);
  p.z -= 0.28 * k;
  p.leg('H', { ahead: 0.52 * k, out: 0.26 * k, lay: 1, splay: 16 * k, toe: 14 * k });
  prop(p);
}
/** Lying on its belly like a hare in its form, `k` of the way: the hind legs folded beside it, the arms out ahead. */
function loaf(p: APose, k: number): void {
  const s = p.skel, L = legOf(s), J = (n: string) => new Vector3(...s.j(n)), thigh = J('LeftThigh').distanceTo(J('LeftShin')), shin = J('LeftShin').distanceTo(J('LeftFoot')), over = lerp(0.98, 1.16, clamp((p.skel.j('LeftThigh')[0] / 0.088 - 0.9) * 3, 0, 1));
  tilt(p, -30 * k);
  // (the hips as high as the thighs under them are thick, the heels behind them: the shin is longer than the thigh)
  p.y += ((0.94 * thigh * over - bone(p, 'LeftThigh').p.y) / L) * k;
  p.z -= 0.1 * k;
  stoop(p, armLong(p) * 0.66, k);
  p.leg('H', { ahead: ((bone(p, 'LeftThigh').p.z - 1.16 * (shin - thigh) - s.j('LeftFoot')[2]) / L) * k, out: 0.2 * k, lay: 1, splay: 16 * k, toe: 5 * k });
  hands(p, { ahead: 0.12 * k });
  const at = bone(p, 'LeftUpperArm').p;
  for (const [id, d] of [['FL', 0.68], ['FR', 0.58]] as const) paw(p, id, at.z + d * armLong(p), k, 0, -0.06);
  prop(p);
}
/** Over on its side (its right), `k` of the way: the whole of it lies as flat as its shadow, the legs loose. */
function side(p: APose, k: number, o: { chest?: number; legs?: number; u?: number } = {}): void {
  const s = p.skel, [, hy, hz] = s.j('Hips'), [tx, ty, tz] = s.j('LeftThigh'), f = ramp(k, 0.1, 0.85), c = o.chest ?? 0, [ax, , az] = s.j('LeftUpperArm'), w = tx + 0.08;
  p.roll += 84 * k;
  settle(p, ramp(k, 0, 0.8), [['Hips', [-w, ty - 0.03, tz + 0.05]], ['Hips', [-0.1, hy, hz]], ...(c ? [] : [['Chest', [-ax - 0.045, s.j('Chest')[1], az - 0.03]] as [string, V3]]), ['Tail2', [-0.07, s.j('Tail2')[1], s.j('Tail2')[2]]]], c ? 0.02 : -0.02);
  const slack = o.legs ?? 1, b = 0.01 * wave(o.u ?? 0);
  for (const [id, at] of [['HL', [tx, ty - 0.33 + 0.05 * slack, tz + 0.24 + b]], ['HR', [-tx, ty - 0.36, tz + 0.12]]] as [string, V3][]) {
    const g = p.legs[id];
    put(p, id, point(p, 'Hips', at), f);
    Object.assign(g, { flat: 1 - f, lay: 1 - ramp(f, 0.45, 1), up: Math.max(g.up, 0.05 * f + 0.8 * f * (1 - f)), curl: 24 * f });
    if (f > 0) roomFor(p, id, 0.4);
  }
}

const OWN: Record<string, AnimalClip | null> = {
  Idle: clip('Stand about', 'stand', 6, true, (p, t, u, a) => {
    stand(p, a);
    const s = wave(u);
    p.x += 0.035 * s;
    p.roll -= 1.4 * s;
    p.up += 1.2 * wave(u * 2);
    p.breathe(u * 3, 1.1);
    p.neck({ up: 3 * wave(u + 0.2), left: 8 * wave(u + 0.05) }).head({ left: 9 * wave(u + 0.02), tilt: 4 * wave(u * 2) });
    ear(p, 'L', { turn: 44 * hold(t, 1.2, 1.35, 2.2, 2.5), back: 5 * wave(u) });
    ear(p, 'R', { turn: 34 * hold(t, 3.3, 3.45, 4.2, 4.4), back: 6 + 14 * hold(t, 3.3, 3.5, 4.2, 4.5) });
    hands(p, { up: 0.015 * wave(u * 3 + 0.1), ahead: 0.02 * wave(u * 3) });
    // (one hand goes over the other now and then)
    const k = hold(t, 4, 4.4, 5, 5.5);
    if (k) hands(p, { up: 0.12 * k + 0.05 * k * wave(t * 3), ahead: 0.06 * k, out: -0.16 * k, curl: 30 * k }, 'FR');
    prop(p);
    p.blink(blinks(t, 0.9, 3.1, 3.35, 5.2));
  }),
  LookAround: clip('Look about', 'stand', 7, true, (p, t, u, a) => {
    stand(p, a);
    const l = keys(t, [[0, 0], [0.7, 0], [1.2, 48], [2.7, 44], [3.4, -36], [4.9, -50], [5.8, 0], [7, 0]]), k = hold(t, 0.4, 1.1, 5.2, 6.4);
    tall(p, 0.45 * k);
    p.spine({ left: l * 0.24 });
    p.neck({ left: l * 0.5, up: 4 * k }).head({ left: l * 0.42, tilt: l * 0.12 });
    p.breathe(u * 3);
    ear(p, 'L', { back: -8 * k, turn: 52 * hold(t, 3.1, 3.25, 4.5, 4.9) });
    ear(p, 'R', { back: -6 * k, turn: 52 * hold(t, 0.9, 1.05, 2.5, 2.9) });
    hands(p, { up: 0.05 * k, ahead: 0.02 * wave(u * 3) });
    prop(p);
    p.look(l * 0.2 * hold(t, 0.8, 1.0, 1.4, 1.9));
    p.blink(blinks(t, 1.05, 3.15, 5.5));
  }),
  Alert: clip('Stand tall and listen', 'stand', 4, true, (p, t, u, a) => {
    stand(p, a);
    tall(p, 1, 22, 0.5 + 0.012 * wave(u * 2));
    p.neck({ up: 8, left: 4 * wave(u) }).head({ up: -4, left: 6 * wave(u + 0.03) });
    ear(p, 'L', { back: -12, turn: -10 });
    ear(p, 'R', { back: -10, turn: -10 + 62 * hold(t, 1.6, 1.72, 2.5, 2.65) });
    p.breathe(u * 4, 0.8);
    hands(p, { up: 0.12, ahead: -0.02, out: -0.05, curl: 24 });
    p.leg('H', { lay: 0.55 });
    prop(p, 1, 0.1);
    p.blink(blinks(t, 2.95));
  }),

  Walk: clip('Walk on five legs', 'move', 'walk', true, (p, _t, u, a) => {
    stand(p, a);
    five(p, u, a.gaits.walk);
    p.neck({ up: 18 + 4 * wave(u) }).level(0.72);
    ears(p, { back: 6 + 7 * wave(u - 0.1) });
  }),
  WalkBack: clip('Back away', 'move', 'walk', true, (p, _t, u, a) => {
    stand(p, a);
    five(p, u, a.gaits.walk, 0.45, { way: -1 });
    p.neck({ up: 22 }).level(0.75);
    ears(p, { back: 16 });
  }, { speed: -0.45 }),
  TurnLeft: clip('Turn on the spot, left', 'move', 'walk', true, (p, _t, u, a) => round(p, u, a, 1)),
  TurnRight: clip('Turn on the spot, right', 'move', 'walk', true, (p, _t, u, a) => round(p, u, a, -1)),
  Trot: null, LungeReady: null, LungeHold: null, LungeStrike: null, SpringBack: null, KnockedDown: null, Held: null, DieRunning: null, RunBadly: null,
  Canter: clip('Hop along', 'move', 'canter', true, (p, _t, u, a) => {
    stand(p, a);
    hopOn(p, u, a.gaits.canter, { down: 0.4, low: 20, high: 0.42, mid: 0.0, lift: 0.36, tuck: 0, trail: 0.24, nod: 4, tail: 20, swing: 9 });
    ears(p, { back: 12 + 10 * wave(u - 0.1), bend: 8 * wave(u - 0.2) });
  }),
  Run: clip('Hop at full speed', 'move', 'gallop', true, (p, _t, u, a) => {
    stand(p, a);
    hopOn(p, u, a.gaits.gallop, { down: 0.29, low: 33, high: 0.42, mid: 0.0, lift: 0.5, tuck: 0, trail: 0.5, nod: 5, tail: 14, swing: 12 });
    ears(p, { back: 30 + 12 * wave(u - 0.1), bend: 14 * wave(u - 0.2) });
    p.jaw(4);
  }),
  Sneak: clip('Creep', 'move', 'stalk', true, (p, _t, u, a) => {
    stand(p, a);
    p.y -= 0.16;
    five(p, u, a.gaits.stalk, 1, { high: 0.68 });
    p.neck({ up: 4 + 3 * wave(u * 2) }).level(0.9);
    ear(p, 'L', { back: 16 + 10 * wave(u), turn: 26 });
    ear(p, 'R', { back: 20 - 10 * wave(u), turn: 26 });
  }),
  Swim: { ...QUADRUPED.Swim, fn: (p, _t, u, a) => {
    p.draft = waterline(p.skel, a.L, 0.7);
    stand(p, a);
    p.through = true;
    tilt(p, -30 + 2 * wave(u * 2));
    p.y += 0.24 + 0.02 * wave(u * 2);
    p.neck({ up: 16 }).level(0.92);
    // (in the water its hind legs go one after the other, as they never do on land)
    for (const [id, d] of [['HL', 0], ['HR', 0.5]] as const) p.leg(id, { flat: 0, lay: 0, up: 0.42 + 0.18 * wave(u + d + 0.25), ahead: 0.05 + 0.5 * wave(u + d), curl: 20 + 26 * wave(u + d + 0.1) });
    for (const [id, d] of [['FL', 0.5], ['FR', 0]] as const) hands(p, { up: 0.1 + 0.2 * wave(u + d + 0.25), ahead: 0.24 + 0.24 * wave(u + d), curl: 20 }, id);
    p.tail({ up: 22, curl: -20, wave: 9, at: u });
    ears(p, { back: 26 + 4 * wave(u) });
  } },
  Jump: clip('Leap', 'move', 1.25, false, (p, t, _u, a) => {
    stand(p, a);
    const T = airOf(a, 0.46, 1.25), o = { low: 0.24, off: 0.4, on: 0.4 + T, sunk: 0.53 + T, rest: 0.85 + T, crouch: 0.28, sink: 0.26, tall: 0.36, land: 0.26 }, q = leap(t, a, o), at = (v: number) => o.off + v * T, v = clamp((t - o.off) / T, 0, 1), h = q.up ? Math.max(0, q.y - 0.3 * (1 - v)) : 0, tiptoe = hold(t, o.off - 0.1, o.off, o.off, o.off + 0.2 * T), g = hold(t, 0, 0.24, at(0.9), o.rest);
    p.y += q.y;
    tilt(p, keys(t, [[0, 0], [0.24, -26], [at(0.05), -6], [at(0.45), -24], [at(0.95), -20], [at(1) + 0.16, -30], [o.rest, 0]]));
    p.spine({ arch: keys(t, [[0, 0], [0.24, 16], [at(0.05), -12], [at(0.5), 14], [at(1) + 0.14, 18], [o.rest, 0]]) });
    const air = hold(t, o.off - 0.02, o.off + 0.16 * T, o.on - 0.2 * T, o.on), back = hold(t, o.off - 0.12, o.off + 0.08 * T, o.off + 0.2 * T, o.on - 0.35 * T), out = hold(v, 0.45, 0.85, 1, 1.6) * (1 - ramp(t, o.on, o.on + 0.25));
    p.leg('H', { up: 0.17 * tiptoe + h * hold(v, 0, 0.08, 0.92, 1) + 0.46 * hold(v, 0.12, 0.5, 0.62, 0.98), ahead: -0.5 * back + 0.34 * out, lay: 1 - hold(t, o.off - 0.13, o.off - 0.01, o.on - 0.14 * T, o.on), flat: 1 - air, tip: 34 * tiptoe, curl: 34 * air });
    p.level(0.8);
    p.tail({ up: keys(t, [[0, 0], [0.24, 26], [at(0.05), 4], [at(0.7), 30], [at(1.05), 20], [o.rest, 0]]), curl: -24 * g });
    hands(p, { up: 0.2 * g, ahead: 0.05 * g + 0.16 * back, curl: 30 * g });
    ears(p, { back: 40 * hold(t, at(-0.15), at(0.2), at(0.6), at(1.4)) });
  }, { marks: { leap: 0.4, land: 0.86 } }),

  SitDown: clip('Sit down', 'rest', 1.2, false, (p, t, _u, a) => { stand(p, a); const k = keys(t, [[0, 0], [0.8, 1.03], [1.2, 1]]); sat(p, k); hands(p, { up: 0.1 * hold(t, 0.1, 0.5, 0.6, 1.1), ahead: 0.1 * k }); }, { into: 'Sit' }),
  Sit: clip('Sit on its rump', 'rest', 6, true, (p, t, u, a) => {
    stand(p, a);
    sat(p, 1);
    p.breathe(u * 3, 1.4);
    p.neck({ left: 10 * wave(u) }).head({ left: 10 * wave(u + 0.02), tilt: 7 * wave(u + 0.3) });
    ear(p, 'L', { back: 6, turn: 50 * hold(t, 2, 2.15, 3, 3.2) });
    ear(p, 'R', { back: 22 + 4 * wave(u), turn: 30 * hold(t, 4.3, 4.4, 4.9, 5.1) });
    hands(p, { ahead: 0.1, up: 0.02 * wave(u * 3) });
    p.leg('HL', { toe: 14 + 6 * wave(u * 2) });
    p.blink(blinks(t, 0.8, 3.9));
  }),
  StandUp: clip('Stand up from sitting', 'rest', 1.1, false, (p, t, _u, a) => { stand(p, a); const k = keys(t, [[0, 1], [0.2, 1.02], [0.85, -0.03], [1.1, 0]]); tilt(p, -16 * hold(t, 0.05, 0.4, 0.5, 1)); sat(p, k); hands(p, { ahead: 0.1 * k + 0.14 * hold(t, 0.1, 0.4, 0.5, 0.9) }); }, { into: 'Idle' }),
  LieDown: clip('Lie down', 'rest', 1.7, false, (p, t, _u, a) => { stand(p, a); loaf(p, keys(t, [[0, 0], [1.4, 1.02], [1.7, 1]])); p.neck({ up: 16 * ramp(t, 0.3, 1.3) }).level(0.75); }, { into: 'Lie' }),
  Lie: clip('Lie on its belly', 'rest', 6, true, (p, t, u, a) => {
    stand(p, a);
    loaf(p, 1);
    p.breathe(u * 3, 1.2);
    p.neck({ up: 16 + 3 * wave(u + 0.3), left: 10 * wave(u) }).level(0.75);
    p.head({ left: 7 * wave(u), tilt: 5 * wave(u + 0.2) });
    ear(p, 'L', { back: 14, turn: 46 * hold(t, 2.2, 2.35, 3.2, 3.5) });
    ear(p, 'R', { back: 20 + 5 * wave(u) });
    p.blink(Math.max(0.25, blinks(t, 1.4, 4.4)));
  }),
  FallAsleep: clip('Fall asleep', 'rest', 2.6, false, (p, t, _u, a) => { stand(p, a); loaf(p, 1); p.neck({ up: 16 }).level(0.75); nod(p, keys(t, [[0, 0], [0.7, 0.4], [1.1, 0.2], [2.2, 1]])); p.blink(keys(t, [[0, 0.25], [0.6, 0.8], [1, 0.3], [1.8, 1]])); }, { into: 'Sleep' }),
  Sleep: clip('Sleep', 'rest', 5, true, (p, t, u, a) => { stand(p, a); loaf(p, 1); p.neck({ up: 16 }).level(0.75); nod(p, 1); p.breathe(u * 2, 1.9); p.blink(1); ear(p, 'R', { turn: 34 * hold(t, 3, 3.05, 3.1, 3.3) }); }),
  GetUp: clip('Get up', 'rest', 1.4, false, (p, t, _u, a) => { stand(p, a); const k = 1 - ramp(t, 0.1, 1.2); loaf(p, k); p.neck({ up: 16 * k }).level(0.75 * k); }, { into: 'Idle' }),

  EatStart: clip('Bend down to graze', 'eat', 1, false, (p, t, _u, a) => feed(p, a, ramp(t, 0, 1)), { into: 'Eat' }),
  Eat: clip('Graze', 'eat', 4, true, (p, t, u, a) => {
    const up = hold(t, 2.4, 2.75, 3.3, 3.8);
    feed(p, a, 1, 0.06 + 0.5 * up);
    p.jaw(6 + 6 * wave(t * 2.5));
    p.head({ up: 3 * wave(t * 2.5 + 0.2) + 16 * up, left: 8 * wave(u), tilt: 4 * wave(u * 2) });
    p.neck({ left: 8 * wave(u) });
    ear(p, 'L', { back: 10, turn: 40 * hold(t, 1, 1.15, 1.8, 2) });
    ear(p, 'R', { back: 14 - 16 * up, turn: 40 * hold(t, 2.8, 2.95, 3.3, 3.5) });
    p.blink(blinks(t, 0.6, 2.5));
  }),
  EatEnd: clip('Up again', 'eat', 1, false, (p, t, _u, a) => { feed(p, a, 1 - ramp(t, 0, 1)); p.jaw(7 * Math.max(0, wave(t * 3)) * (1 - ramp(t, 0.6, 1))); }, { into: 'Idle' }),
  Drink: clip('Drink', 'eat', 3, true, (p, t, u, a) => {
    feed(p, a, 1, 0.045);
    p.jaw(7 + 5 * wave(t * 3));
    p.head({ up: 1.5 * wave(t * 3) });
    ear(p, 'L', { back: 16 + 3 * wave(u) });
    ear(p, 'R', { back: 12, turn: 46 * hold(t, 1.6, 1.75, 2.3, 2.5) });
    p.blink(blinks(t, 1.3));
  }),
  Sniff: clip('Sniff the ground', 'eat', 3, true, (p, t, u, a) => {
    feed(p, a, 1, 0.2 + 0.06 * wave(u * 2));
    p.neck({ left: 16 * wave(u) }).head({ left: 9 * wave(u + 0.06), up: 5 + 2.4 * wave(t * 4) });
    p.breathe(t * 2, 0.4);
    ears(p, { back: 0 });
    p.blink(blinks(t, 1.8));
  }),

  Call: clip('Chuck and cough', 'voice', 1.6, false, (p, t, _u, a) => {
    stand(p, a);
    // two chucks with the tongue, then a cough that comes up from the belly
    const c = hold(t, 0.12, 0.18, 0.2, 0.3) + hold(t, 0.38, 0.44, 0.46, 0.56), k = hold(t, 0.62, 0.76, 0.8, 1.35), b = hold(t, 0.74, 0.8, 0.84, 1.0) + 0.6 * hold(t, 0.96, 1.02, 1.06, 1.24);
    tall(p, 0.25 * hold(t, 0, 0.3, 1.1, 1.5));
    p.spine({ arch: 6 * c + 15 * b - 6 * k });
    p.neck({ up: -5 * c + 8 * k - 14 * b }).head({ up: 5 * c + 9 * k + 6 * b });
    p.jaw(7 * c + 7 * k + 20 * b);
    ears(p, { back: 10 * c + 26 * b });
    hands(p, { up: 0.05 * c + 0.12 * b, ahead: 0.03 * b });
    prop(p);
    p.blink(0.5 * b);
  }, { marks: { chuck: 0.18, call: 0.8 } }),
  Yawn: clip('Yawn', 'voice', 2.6, false, (p, t, _u, a) => {
    stand(p, a);
    const k = hold(t, 0.3, 1.1, 1.6, 2.2);
    tilt(p, 8 * k);
    p.spine({ arch: -8 * k });
    p.neck({ up: 8 * k }).head({ up: 20 * k, tilt: 7 * k });
    p.jaw(38 * hold(t, 0.4, 1.1, 1.6, 1.95));
    ears(p, { back: 30 * k });
    hands(p, { up: 0.1 * k, out: 0.12 * k, ahead: -0.05 * k });
    prop(p);
    p.blink(hold(t, 0.6, 1, 1.7, 2.3));
    p.breathe(0.25 * k, 2);
  }),

  Happy: clip('Bounce', 'feel', 1.3, true, (p, t, u, a) => {
    stand(p, a);
    // twice up on its springs, to one side and the other
    const half = 0.65, q = t % half, s = t < half ? 1 : -1, T = airOf(a, 0.26, 1.3), o = { low: 0.1, off: 0.2, on: 0.2 + T, sunk: 0.3 + T, rest: half, crouch: 0.12, sink: 0.14, tall: 0.34, land: 0.22 }, j = leap(q, a, o), v = clamp((q - o.off) / T, 0, 1), h = Math.max(0, j.y - 0.24) * j.up;
    p.y += j.y;
    p.left += 10 * wave(u);
    p.up += 5 * wave(u * 2 + 0.1);
    p.leg('H', { up: h + 0.12 * hold(v, 0.1, 0.4, 0.6, 0.95) + 0.12 * hold(q, 0.12, 0.2, 0.22, 0.32), lay: 1 - hold(q, 0.08, 0.2, o.on - 0.02, o.on + 0.06), tip: 24 * hold(q, 0.12, 0.2, 0.22, 0.32), curl: 24 * j.up * hold(v, 0, 0.3, 0.7, 1) });
    p.neck({ up: 4 }).head({ up: 5 * wave(u * 2), tilt: 13 * wave(u + 0.1), left: 6 * wave(u) });
    ear(p, 'L', { back: 12 + 18 * wave(u * 2 - 0.15), bend: 16 * wave(u * 2 - 0.3) });
    ear(p, 'R', { back: 12 + 18 * wave(u * 2 - 0.2), bend: 16 * wave(u * 2 - 0.35) });
    hands(p, { up: 0.2 + 0.12 * wave(u * 2 + 0.3), ahead: 0.12, out: 0.05, curl: 20 });
    p.tail({ up: 12 + 14 * wave(u * 2 + 0.2), left: 9 * s * hold(q, 0.1, 0.3, 0.4, 0.6) });
    p.jaw(7);
    p.blink(0.3);
  }),
  Scared: clip('Crouch and freeze', 'feel', 2.4, true, (p, t, u, a) => {
    stand(p, a);
    p.y -= 0.34;
    tilt(p, -20);
    p.spine({ arch: 16 });
    p.neck({ up: -8 }).level(0.8);
    p.head({ up: 1 * wave(u * 26), left: 9 * wave(u) });
    p.x += 0.008 * wave(u * 26);
    ears(p, { back: 58, out: 10 });
    hands(p, { up: 0.16, ahead: -0.02, out: -0.12, curl: 40 });
    p.breathe(u * 8);
    prop(p);
    p.blink(blinks(t, 1.3));
  }),
  ShakeOff: clip('Shake itself', 'feel', 1.5, false, (p, t, _u, a) => {
    stand(p, a);
    const k = hold(t, 0.05, 0.25, 0.9, 1.3), f = (d: number) => hold(t, 0.1 + d, 0.28 + d, 0.8 + d, 1.05 + d) * wave(t * 6 - d * 2.2);
    tilt(p, -14 * k);
    p.head({ tilt: 28 * f(0) }).neck({ up: -8 * k, tilt: 16 * f(0.05) });
    p.spine({ twist: 12 * f(0.12) });
    p.hips(0, 0, 6 * f(0.22));
    ear(p, 'L', { out: 28 * k + 36 * f(0.04), back: 16 * k, droop: 24 * f(0.1) });
    ear(p, 'R', { out: 28 * k - 36 * f(0.04), back: 16 * k, droop: -24 * f(0.1) });
    hands(p, { up: 0.14 * k, out: 0.12 * k + 0.05 * f(0.1), curl: 30 * k });
    prop(p, 1);
    p.blink(hold(t, 0.05, 0.15, 0.9, 1.05));
  }),
  Stretch: clip('Stretch', 'feel', 3.1, false, (p, t, _u, a) => {
    stand(p, a);
    // forward on its hands with the hips high, then up with the chest out and the arms behind it
    const f = hold(t, 0.1, 0.8, 1.1, 1.65), b = hold(t, 1.6, 2.15, 2.45, 3.05);
    p.y += 0.16 * f;
    p.spine({ arch: -18 * f - 22 * b });
    if (f) crouch(p, f, 0.9);
    p.neck({ up: 18 * f });
    p.level(0.5 * f);
    tall(p, b, 24, 0.4);
    if (!f) hands(p, { up: 0.22 * b, out: 0.34 * b, ahead: -0.42 * b });
    p.head({ up: 14 * b });
    prop(p);
    p.jaw(18 * hold(t, 0.5, 0.8, 1, 1.3) + 14 * hold(t, 1.85, 2.15, 2.45, 2.75));
    ears(p, { back: 24 * f + 20 * b });
    p.blink(Math.max(hold(t, 0.4, 0.8, 1, 1.4), hold(t, 1.75, 2.15, 2.45, 2.85)));
  }),

  Threaten: clip('Show how big it is', 'fight', 2.6, true, (p, t, u, a) => {
    stand(p, a);
    // up on its toes and its tail, the chest out, the arms away from it
    tall(p, 1, 24, 0.72 + 0.03 * wave(u * 2));
    p.spine({ arch: -12, twist: 7 * wave(u) });
    p.x += 0.06 * wave(u);
    p.leg('H', { lay: 0, tip: 0, out: 0.06 });
    p.neck({ up: 2 }).head({ up: 6 + 0.8 * wave(u * 26), left: 8 * wave(u + 0.1) });
    p.jaw(11 + 2.5 * wave(u * 26));
    ears(p, { back: 40, out: 8 });
    hands(p, { up: 0.3 + 0.05 * wave(u * 2), out: 0.42, ahead: 0.02, curl: 34 + 18 * wave(u * 4) });
    prop(p, 1, 0.24);
    p.blink(0.2);
    p.breathe(u * 4, 1.4);
  }),
  Attack: clip('Rake with both hands', 'fight', 1, false, (p, t, _u, a) => {
    stand(p, a);
    const w = hold(t, 0, 0.24, 0.27, 0.42), s = hold(t, 0.26, 0.4, 0.52, 0.95), hit = keys(t, [[0.24, 0], [0.4, 1], [0.54, 1.5], [0.9, 0]]);
    tall(p, w + s, 14, 0.42);
    tilt(p, 10 * w - 16 * s);
    p.z += -0.16 * w + 0.36 * s;
    p.leg('H', { lay: 1 - Math.max(w, s), tip: 20 * s, up: 0.1 * s });
    p.neck({ up: 8 * w - 6 * s }).head({ up: 10 * w + 8 * s });
    p.jaw(24 * hold(t, 0.2, 0.36, 0.46, 0.6));
    // up over the head, and down across the other's face
    for (const [id, d] of [['FL', 0], ['FR', 0.04]] as const) { const h = keys(t - d, [[0.0, 0], [0.24, 1], [0.38, 0.72], [0.52, 0.12], [0.9, 0]]); hands(p, { up: 0.92 * h, ahead: 0.1 * w + 0.62 * Math.min(1, hit) * s, out: 0.1 * w - 0.05 * s, curl: 30 * s - 30 * w }, id); }
    prop(p, 1, 0.3 * s);
    ears(p, { back: 48 * Math.max(w, s) });
  }, { marks: { hit: 0.42 } }),
  Hurt: clip('Hit', 'fight', 0.8, false, (p, t, _u, a) => {
    stand(p, a);
    const k = keys(t, [[0, 0], [0.09, 1], [0.24, 0.7], [0.62, -0.06], [0.8, 0]]);
    p.x -= 0.14 * k;
    p.z -= 0.14 * k;
    p.y -= 0.1 * k;
    tilt(p, 9 * k);
    p.roll += 6 * k;
    p.spine({ left: 16 * k, arch: 18 * k });
    p.neck({ up: 6 * k, left: 14 * k }).head({ tilt: 14 * k, up: 10 * k });
    p.jaw(20 * hold(t, 0, 0.08, 0.2, 0.4));
    ears(p, { back: 44 * k });
    hands(p, { up: 0.24 * k, out: 0.2 * k, ahead: 0.12 * k });
    prop(p);
    p.blink(hold(t, 0, 0.08, 0.25, 0.4));
  }),
  Die: clip('Fall and lie dead', 'fight', 2, false, (p, t, _u, a) => {
    stand(p, a);
    const b = hold(t, 0, 0.35, 0.5, 0.95), k = Math.max(0, keys(t, [[0.35, 0], [1.05, 1.03], [1.22, 0.985], [1.38, 1]]));
    p.y -= 0.3 * b;
    tilt(p, 8 * b);
    prop(p, 1 - ramp(k, 0, 0.5));
    side(p, k);
    limp(p, ramp(t, 0.7, 1.5));
    p.head({ tilt: 5 * ring(t - 1.1, 2, 0.5) });
    p.jaw(10 * ramp(t, 0.6, 1.2));
    p.blink(ramp(t, 1.1, 1.5));
  }, { into: 'Dead', marks: { fall: 1.05 } }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => { stand(p, a); side(p, 1); limp(p, 1); p.jaw(10); p.blink(1); }),

  Box: clip('Box', 'fight', 2.4, true, (p, t, u, a) => {
    stand(p, a);
    // light on its feet, left and right and left again, and then the head out of the way
    const w = u * 4, away = hold(t, 1.55, 1.75, 1.95, 2.25), jab = (d: number, n: number[]) => Math.max(...n.map((c) => hold(t - d, c, c + 0.11, c + 0.13, c + 0.32))), l = jab(0, [0.05, 0.75]), r = jab(0, [0.4, 1.1]), s = wave(u * 2);
    tall(p, 1, 18 + 8 * away, 0.55 + 0.05 * wave(w));
    tilt(p, -7 * (l + r) + 6 * away);
    p.x += 0.07 * s;
    p.z += 0.12 * (l + r) - 0.18 * away;
    p.spine({ twist: 13 * (r - l), arch: 9 });
    p.leg('HL', { lay: 0.35, up: 0.05 * Math.max(0, s), ahead: 0.14, out: 0.06 }).leg('HR', { lay: 0.35, up: 0.05 * Math.max(0, -s), ahead: -0.1, out: 0.06 });
    p.neck({ up: 2 - 12 * away }).head({ up: -4 - 6 * away, tilt: 6 * s, left: 5 * (l - r) });
    for (const [id, j] of [['FL', l], ['FR', r]] as const) hands(p, { up: 0.34 + 0.36 * j + 0.03 * wave(w + (id === 'FL' ? 0 : 0.5)), ahead: 0.12 + 0.62 * j, out: -0.04 - 0.1 * j, curl: 62 - 40 * j }, id);
    prop(p, 1, 0.12);
    ears(p, { back: 38 + 8 * wave(w) });
    p.jaw(4);
    p.blink(0.18);
  }, { marks: { hit: 0.17, hit2: 0.52, hit3: 0.87, hit4: 1.22 } }),
  KickOnTail: clip('Kick, standing on its tail', 'fight', 1.8, false, (p, t, _u, a) => {
    stand(p, a);
    // back on to the tail, both feet up and out, and down again
    const g = hold(t, 0, 0.26, 0.34, 0.5), k = hold(t, 0.26, 0.68, 1.02, 1.5), kick = keys(t, [[0.58, 0], [0.68, 0.12], [0.84, 1], [0.96, 0.9], [1.18, 0.1], [1.4, 0]]), draw = hold(t, 0.46, 0.65, 0.72, 0.84);
    p.y += -0.2 * g + 0.62 * k;
    tilt(p, -12 * g + 26 * k);
    p.z += -0.12 * g - 0.5 * k;
    p.hips(18 * k);
    p.spine({ arch: 20 * k - 6 * kick });
    p.neck({ up: -14 * k }).head({ up: -12 * k });
    const L = legOf(p.skel), [x] = p.skel.j('LeftThigh');
    for (const id of FEET) {
      const s = id === 'HL' ? 1 : -1, q = p.legs[id], at = new Vector3(x * s, bone(p, 'LeftThigh').p.y - (0.52 - 0.5 * kick) * L, bone(p, 'LeftThigh').p.z + (0.62 + 1.25 * kick - 0.1 * draw) * L);
      put(p, id, at, k);
      q.up = Math.max(0, q.up);
      Object.assign(q, { lay: 1 - ramp(k, 0, 0.25), flat: 1 - ramp(k, 0, 0.4), curl: -46 * k * (1 - 0.3 * kick), out: q.out });
    }
    // (all of it stands on the tail while the feet are up)
    const [, ty, tz] = p.skel.j('Tail5');
    tailTo(p, ty, tz + 0.02 * k, 4);
    hands(p, { up: 0.2 * g + 0.34 * k, ahead: 0.1 + 0.3 * k, out: 0.08 * k, curl: 20 });
    ears(p, { back: 40 * Math.max(g, k) });
    p.jaw(16 * hold(t, 0.65, 0.8, 1.0, 1.2));
    p.blink(0.3 * k);
  }, { marks: { hit: 0.84 } }),
  LeanBack: clip('Lean back on its tail', 'tricks', 3.4, false, (p, t, _u, a) => {
    stand(p, a);
    // as others lean on a fence, one foot over the other
    const k = keys(t, [[0, 0], [0.7, 1.04], [1, 1], [2.6, 1], [3.3, -0.02], [3.4, 0]]), w = hold(t, 1.1, 1.4, 2.2, 2.6);
    tilt(p, 29 * k);
    p.z -= 0.6 * k;
    p.y -= 0.04 * k;
    p.hips(16 * k);
    p.spine({ arch: 10 * k });
    p.neck({ up: -10 * k }).head({ up: -14 * k + 10 * w, tilt: 9 * w * wave(t * 0.8) });
    p.leg('H', { lay: 1 - 0.0 * k });
    p.leg('HL', { ahead: 0.24 * k, up: 0.16 * k, out: -0.18 * k, lay: 1 - ramp(k, 0, 0.4), flat: 1 - ramp(k, 0, 0.4), curl: -30 * k });
    p.shift('HR', { ahead: 0.05 * k });
    hands(p, { up: 0.16 * k, ahead: -0.02 * k, out: -0.2 * k, curl: 30 * k });
    ears(p, { back: 10 * k, out: 8 * k });
    prop(p);
    p.blink(Math.max(0.35 * k, blinks(t, 1.2, 2.3)));
  }),
  ScratchBelly: clip('Scratch its belly', 'tricks', 3, true, (p, t, u, a) => {
    stand(p, a);
    // slow, thorough and with nobody else in mind
    const s = wave(t * 3), k = 0.75 + 0.25 * hold(t, 0.3, 0.7, 2.3, 2.8);
    tilt(p, 13);
    p.z -= 0.14;
    p.spine({ arch: 15, left: 5 * wave(u) });
    p.neck({ up: -12 }).head({ up: -16 + 1.5 * s, tilt: 9 * wave(u), left: 8 });
    hands(p, { up: 0.02 + 0.09 * s * k, ahead: -0.17, out: -0.05, curl: 44 + 26 * wave(t * 3 + 0.2) }, 'FL');
    hands(p, { up: 0.2 + 0.02 * wave(u), ahead: 0.02, out: 0.06, curl: 26 }, 'FR');
    ear(p, 'L', { back: 16 + 5 * wave(u) });
    ear(p, 'R', { back: 10, turn: 40 * hold(t, 1.2, 1.35, 2, 2.2) });
    p.breathe(u * 2, 1.2);
    prop(p);
    p.blink(0.42 + 0.4 * hold(t, 0.9, 1.2, 2.1, 2.5));
  }),
  LickArms: clip('Lick its arms cool', 'tricks', 3, true, (p, t, u, a) => {
    stand(p, a);
    // what it does in the heat: wet arms in the wind
    const s = t < 1.5 ? 1 : -1, q = (t % 1.5) / 1.5, k = hold(q, 0.02, 0.22, 0.8, 0.98), l = wave(t * 4);
    p.spine({ arch: 12, twist: 5 * s * k });
    p.neck({ up: -10, left: 10 * s * k }).head({ up: -20 + 5 * l * k, left: 6 * s * k });
    const id = s > 0 ? 'FL' : 'FR', mouth = point(p, 'Head', ((o: V3, hs: number): V3 => [0.012 * s * hs, o[1] - 0.05 * hs, o[2] + 0.17 * hs])(p.skel.j('Head'), p.skel.j('LeftEye')[0] / 0.041));
    hands(p, { up: 0.06 * wave(u), curl: 20 });
    put(p, id, mouth, 0.92 * k);
    reach(p, id);
    p.legs[id].up += 0.05 * l * k;
    p.legs[id].curl = 20 + 46 * k;
    p.jaw(9 * k + 5 * k * l);
    ears(p, { back: 18 + 6 * wave(u * 2) });
    p.breathe(u * 3);
    prop(p);
    p.blink(Math.max(0.3 * k, blinks(t, 1.5)));
  }),
  LoungeDown: clip('Lie down on its side', 'rest', 1.9, false, (p, t, _u, a) => { stand(p, a); const k = keys(t, [[0, 0], [1.5, 1.03], [1.9, 1]]); lounge(p, k, 0); p.blink(blinks(t, 1.2)); }, { into: 'Lounge' }),
  Lounge: clip('Lounge on its side', 'rest', 6, true, (p, t, u, a) => {
    stand(p, a);
    lounge(p, 1, u);
    p.breathe(u * 3, 1.3);
    ear(p, 'L', { back: 6, turn: 46 * hold(t, 2, 2.15, 3, 3.2) });
    ear(p, 'R', { back: 18, turn: 30 * hold(t, 4.3, 4.4, 4.9, 5.1) });
    p.blink(Math.max(0.3, blinks(t, 1.1, 3.6)));
  }),
  JoeyPeek: clip('Somebody looks out of the pouch', 'tricks', 5, true, (p, t, u, a) => {
    stand(p, a);
    // it dives, there is a stir, and it comes up again to a nose as big as its head
    const out = keys(t, [[0, 0], [0.4, 0], [0.8, -1], [1.7, -1], [2.05, 1.15], [2.4, 0.9], [4.2, 0.9], [5, 0]]), see = hold(t, 0.7, 1.4, 4, 4.8), near = hold(t, 2.3, 2.9, 3.5, 4);
    p.spine({ arch: 20 * see + 8 * near });
    p.z -= 0.1 * see;
    p.neck({ up: -30 * see - 16 * near }).head({ up: -34 * see - 6 * near, tilt: 9 * hold(t, 1, 1.4, 1.9, 2.2), left: 3 * wave(u) });
    hands(p, { out: 0.12 * see, up: 0.05 * see, ahead: 0.04 * see, curl: 20 * see });
    p.y += 0.012 * hold(t, 1, 1.1, 1.5, 1.6) * wave(t * 6);
    young(p, { out, left: 26 * hold(t, 2.3, 2.5, 2.8, 3) - 22 * hold(t, 4, 4.2, 4.4, 4.7), up: 26 * near, tilt: 10 * wave(u * 3) * hold(t, 2, 2.3, 4.4, 5), ear: 24 * hold(t, 3.4, 3.5, 3.6, 3.8), shut: blinks(t, 2.5, 3.3) });
    ears(p, { back: 6 - 10 * see });
    p.breathe(u * 3);
    prop(p);
    p.jaw(3 * near * (1 + wave(t * 4)));
    p.blink(Math.max(0.2 * see, blinks(t, 0.8, 3.7)));
  }),
  Thump: clip('Thump the ground', 'tricks', 1.7, false, (p, t, _u, a) => {
    stand(p, a);
    // both great feet down flat, twice, for everybody to hear, and up to see who comes
    const f = hold(t, 0.12, 0.24, 0.26, 0.33) + hold(t, 0.42, 0.52, 0.54, 0.61), hit = hold(t, 0.31, 0.34, 0.36, 0.5) + hold(t, 0.59, 0.62, 0.64, 0.82), k = hold(t, 0.7, 1, 1.3, 1.7);
    tilt(p, -8 * hold(t, 0, 0.12, 0.6, 0.8));
    tall(p, k, 18, 0.4);
    p.y += -0.03 * hit;
    p.leg('H', { up: 0.34 * f, lay: 1, flat: 1 });
    p.y += 0.2 * f;
    ears(p, { back: 26 * f - 10 * k });
    p.head({ up: -4 * hit, left: 14 * k * wave(t * 1.4) });
    hands(p, { up: 0.12 * f + 0.06 * k, curl: 20 * k });
    prop(p);
    p.blink(blinks(t, 0.34, 0.62));
  }, { marks: { thump: 0.33, thump2: 0.61 } }),
};
/** Down to the grass on its hands, `k` of the way, the muzzle `over` leg lengths over the ground. */
function feed(p: APose, a: ClipContext, k: number, over = 0.06): void {
  stand(p, a);
  crouch(p, k);
  p.muzzle = { k, y: over + 0.03, pitch: -(a.manner.graze ?? 60) };
}
/** Round on the spot in small hops, to its left (`way` 1), the tail swung after it. */
function round(p: APose, u: number, a: ClipContext, way: 1 | -1): void {
  stand(p, a);
  const down = 0.55, y = Math.max(0, 0.2 * Math.sin((Math.PI * (u - down)) / (1 - down))) * (u > down ? 1 : 0) - 0.05 * pulse(u, 0.12, 0.2), A = 26, q = step(u, 0, down), turn = (q.way * A * way) / 2, s = p.skel, L = legOf(s), o = s.at[0];
  p.y += y + 0.06;
  tilt(p, -8);
  for (const l of s.legs) if (l.kind === 'hind') {
    const r = s.at[s.index[l.toe]], x = r.x - o.x, z = r.z - o.z, c = Math.cos(turn * D), n = Math.sin(turn * D), g = p.legs[l.id];
    g.out += ((x * c + z * n - x) * l.side) / L;
    g.ahead += (z * c - x * n - z) / L;
    g.toe += turn * l.side;
    g.up += y + 0.12 * Math.sin(Math.PI * Math.max(0, q.air));
    g.lay = q.on >= 0 ? 1 - ramp(q.on, 0.75, 1) : ramp(q.air, 0.6, 1);
  }
  p.spine({ left: way * (9 + 7 * wave(u - 0.55)) });
  p.neck({ left: 16 * way }).head({ left: 14 * way });
  hands(p, { up: 0.12 + 0.4 * Math.max(0, y), curl: 20 });
  prop(p, 1);
  p.tail({ sweep: -way * (18 + 10 * wave(u - 0.4)) });
  ears(p, { back: 10 + 8 * wave(u) });
}
/** Asleep with its head let down on its arms. */
function nod(p: APose, k: number): void {
  p.neck({ up: -30 * k, left: 8 * k }).head({ up: 4 * k, tilt: 9 * k });
  ears(p, { back: 24 * k, out: 10 * k });
}
const limp = (p: APose, k: number): void => { p.spine({ left: -5 * k }); p.neck({ up: 6 * k, tilt: -8 * k }).head({ up: 4 * k, tilt: -6 * k }); hands(p, { up: 0.12 * k, ahead: 0.2 * k }, 'FL'); hands(p, { ahead: 0.05 * k }, 'FR'); p.tail({ left: -4 * k }); ears(p, { back: 16 * k }); };
/** On its side with the chest up on one elbow, `k` of the way, as nobody lies who has to be anywhere. */
function lounge(p: APose, k: number, u: number): void {
  for (const b of ['Body', 'Ribs', 'Chest']) p.turn(b, 0, b === 'Body' ? 0 : 16 * k, b === 'Body' ? 0 : -13 * k);
  side(p, k, { chest: 1, legs: 0.6, u });
  p.neck({ up: -6 * k, tilt: 30 * k }).head({ up: -22 * k, tilt: 26 * k + 4 * k * wave(u), left: 8 * k * wave(u + 0.1) });
  hands(p, { up: 0.1 * k, ahead: 0.05 * k, out: 0.06 * k, curl: 20 * k }, 'FL');
  hands(p, { ahead: 0.1 * k }, 'FR');
  const s = bone(p, 'RightUpperArm').p;
  put(p, 'FR', new Vector3(s.x - 0.06, 0.02, s.z + 0.16), ramp(k, 0.4, 1));
  reach(p, 'FR');
  p.legs.FR.flat = ramp(k, 0.6, 1);
  p.tail({ left: -6 * k, sweep: 14 * k * wave(u) });
}
const CLIPS: Record<string, AnimalClip | null> = Object.fromEntries(Object.entries({ ...QUADRUPED, ...OWN }).map(([n, c]) => [n, c && n !== 'Stand' ? alive(n, c) : c]));

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
/** The lines of its trunk a thing is cut by: the way up along it, the way out of the belly, and the waist. */
function lines(k: Kit) {
  const J = (n: string) => new Vector3(...k.j(n)), loin = J('Loin'), up = J('Body').sub(J('Hips')).normalize(), out = new Vector3(0, -up.z, up.y), d = new Vector3();
  // (a waistband lies flatter than the trunk leans, or it would leave the thighs bare in front)
  const level = up.clone().lerp(new Vector3(0, 1, 0), 0.62).normalize();
  return { J, loin, up, out, level, waist: (p: Vector3) => d.copy(p).sub(loin).dot(level) };
}
/** A frame at a place on the body: `y` up along it, `z` out of it. */
const frameAt = (p: Vector3, n: Vector3, y: Vector3): Matrix4 => { const u = y.clone().addScaledVector(n, -y.dot(n)).normalize(); return new Matrix4().makeBasis(new Vector3().crossVectors(u, n), u, n.clone()).setPosition(p); };
/** A ball pressed into a box with round corners: `e` 1 is a ball, 0.3 nearly a box. */
const boxy = (e: number) => (p: Vector3): void => { const m = Math.max(Math.abs(p.x), Math.abs(p.y), Math.abs(p.z)) || 1, l = p.length() || 1; p.multiplyScalar(lerp(l / m, 1, e) / l); };
const star = (n: number, deep: number) => (a: number): number => { const f = ((a / TAU) * n) % 1, t = Math.abs(((f + 1) % 1) * 2 - 1); return lerp(deep, 1, t); };
const WEAR: WearDef[] = [
  {
    id: 'kangaroo-gloves', label: 'Boxing gloves', about: 'Red leather, laced, and tied with the teeth.', slot: 'feet',
    channels: { leather: { kind: 'leather', color: '#c5302c' }, cuff: { kind: 'leather', color: '#a32522' }, trim: { kind: 'cloth', color: '#f6eedd' }, lace: { kind: 'cloth', color: '#fffaf0' } },
    build(k) {
      const g = (0.6 + 0.4 * k.b('arms')) * 1.12;
      k.sides((s, side) => {
        const wr = new Vector3(...k.j(side + 'Hand')), ba = new Vector3(...k.j(side + 'Paw')), d = ba.clone().sub(wr).normalize(), up = new Vector3(0, 1, 0).addScaledVector(d, -d.y).normalize(), x = new Vector3().crossVectors(up, d), hand = k.on(side + 'Paw'), wrist = k.skel.skin({ [side + 'Hand']: 0.8, [side + 'Paw']: 0.2 }), at = (a: number, b: number, c: number) => wr.clone().addScaledVector(x, a * g).addScaledVector(up, b * g).addScaledVector(d, c * g);
        // the mitt: a fist in a pillow, flat before and fat on top; the thumb lies along its inner side
        ball(k.sink('leather'), new Matrix4().makeBasis(x, up, d).scale(new Vector3(0.0405, 0.0385, 0.048).multiplyScalar(g)).setPosition(at(0, 0.004, 0.0665)), hand, { rows: 14, cols: k.n(20), warp: (p) => { boxy(0.72)(p); if (p.z < 0) p.x *= 1 + 0.25 * p.z, p.y *= 1 + 0.22 * p.z; p.y += 0.12 * Math.exp(-((p.z - 0.25) ** 2) / 0.18) * Math.max(0, p.y); } });
        k.spike('leather', [at(-0.026 * s, 0.006, 0.03), at(-0.043 * s, 0.012, 0.05), at(-0.043 * s, 0.013, 0.076), at(-0.032 * s, 0.008, 0.092)], 0.0165 * g, hand, { tip: 0.72, steps: 9, cols: 10 });
        // (the seam between the thumb and the fist, and one round the knuckles)
        k.cord('cuff', Array.from({ length: 15 }, (_, i) => { const a = lerp(-1.25, 1.25, i / 14); return at(Math.sin(a) * 0.0385, 0.0275 + 0.017 * Math.cos(a), 0.094 - 0.004 * Math.cos(a)); }), 0.0014 * g, hand, { cols: 5 });
        // the cuff, long and stiff, with a white roll at its end and the laces on the inside of the arm
        const m = new Matrix4().makeBasis(x, d, up.clone().negate()).setPosition(wr);
        turned(k, 'cuff', [[0.0215, -0.036], [0.028, -0.037], [0.0295, -0.02], [0.027, 0.004], [0.027, 0.02], [0.031, 0.032]].map(([r, y]) => [r * g, y * g] as [number, number]), m, wrist, 22);
        for (const [y, r, w] of [[-0.0365, 0.027, 0.0042], [0.0215, 0.0282, 0.0036]]) sweep(k.sink('trim'), Array.from({ length: 24 }, (_, i) => at(Math.cos((i / 24) * TAU) * r, Math.sin((i / 24) * TAU) * r, y)), w * g, wrist, { closed: true, cols: 7 });
        const lace = (a: number, y: number) => at(Math.sin(a) * 0.0296, -Math.cos(a) * 0.0296, y);
        for (let i = 0; i < 5; i++) { const y = -0.028 + i * 0.0092; k.cord('lace', [lace(-0.34, y), lace(0, y + 0.0045), lace(0.34, y + 0.0088)], 0.0014 * g, wrist, { cols: 5 }); k.cord('lace', [lace(0.34, y), lace(0, y + 0.0045), lace(-0.34, y + 0.0088)], 0.0014 * g, wrist, { cols: 5 }); }
        bow(k, 'lace', lace(0, -0.032), up.clone().negate(), 0.019 * g, wrist, { up: d, ends: 1.1 });
      });
    },
  },
  {
    id: 'kangaroo-shorts', label: 'Boxing shorts', about: 'Satin, with room for a very large tail.', slot: 'body',
    channels: { satin: { kind: 'cloth', color: '#2f6fb0' }, band: { kind: 'cloth', color: '#f6eedd' }, stripe: { kind: 'cloth', color: '#f2c14a' }, cord: { kind: 'cloth', color: '#fffaf0' } },
    build(k) {
      const { J, waist, loin, level: up } = lines(k), out = new Vector3(0, -up.z, up.y), hp = J('LeftThigh'), kn = J('LeftShin'), t1 = J('Tail1'), td = J('Tail2').sub(t1).normalize(), leg = kn.clone().sub(hp), long = leg.length(), q = new Vector3(), w = k.b('bulk');
      leg.normalize();
      const thigh = (p: Vector3) => q.set(Math.abs(p.x), p.y, p.z).sub(hp).dot(leg), brim = (p: Vector3) => 0.012 - waist(p), tail = (p: Vector3) => 0.052 - q.copy(p).sub(t1).dot(td), hemAt = (p: Vector3) => 0.86 * long - thigh(p), low = (p: Vector3) => p.y - (kn.y - 0.045 - 0.35 * (kn.z - p.z));
      const f = (p: Vector3, part: string) => { if (part === 'trunk' || part === 'pouch') return Math.min(brim(p), tail(p)); if (part === 'haunch' || part === 'hindleg') return Math.min(brim(p), tail(p), hemAt(p), low(p)); return part === 'tail' ? Math.min(brim(p), tail(p)) : -1; };
      // (it stands off towards the hem, as wide shorts do, and falls in folds)
      const legs = (p: Vector3) => smoothstep(0.1, 0.0, Math.min(hemAt(p), low(p))), off = (p: Vector3) => 0.009 + (Math.abs(p.x) > 0.035 ? 0.016 * legs(p) + 0.0035 * legs(p) * Math.sin(p.x * 150 + p.y * 60) : 0);
      const all = shell(k, 'satin', off, f), mean = (l: Edge[], g: (p: Vector3) => number) => l.reduce((m, e) => m + Math.abs(g(e.p)), 0) / l.length;
      for (const l of all) {
        const top = mean(l, brim) < 0.02;
        if (top) hem(k, 'band', l, [0.007, 0.017], 0.001);
        else hem(k, mean(l, tail) < 0.025 ? 'satin' : 'band', l, mean(l, tail) < 0.025 ? [0.005, 0.007] : [0.0045, 0.0085]);
      }
      // a stripe down each side
      k.sides((s) => {
        const pts = Array.from({ length: 7 }, (_, i) => { const v = i / 6, c = loin.clone().addScaledVector(out, 0.015).lerp(hp.clone().addScaledVector(leg, 0.84 * long), v).multiply(new Vector3(s, 1, 1)), h = k.flesh.hit(c, [s, 0, 0], 1); return h ?? c; }), line = along(k, pts, 0, 26).filter((e) => f(e.p, 'haunch') > 0.004);
        tape(k, 'stripe', line.map((e) => ({ ...e, p: e.p.clone().addScaledVector(e.n, off(e.p) + 0.0015) })), 0.0125, 0.0022);
        for (const g of [1, -1]) tape(k, 'band', line.map((e, i) => { const t = (line[i + 1] ?? e).p.clone().sub((line[i - 1] ?? e).p).normalize(), x = new Vector3().crossVectors(t, e.n); return { ...e, p: e.p.clone().addScaledVector(e.n, off(e.p) + 0.0015).addScaledVector(x, 0.0145 * g) }; }), 0.0025, 0.0028);
      });
      // the cord it is tied with (where there is a pouch the front stays open for whoever lives there)
      if ((k.traits.options.pouch ?? 'none') !== 'none') return;
      const c = k.flesh.hit(loin.clone().addScaledVector(up, -0.012), out, 1)!, n = k.flesh.normal(c.x, c.y, c.z, new Vector3());
      bow(k, 'cord', c.addScaledVector(n, 0.017), n, 0.036 * (0.7 + 0.3 * w), k.trunkAt(loin), { ends: 1.25 });
    },
  },
  {
    id: 'kangaroo-belt', label: 'Champion\'s belt', about: 'A plate of gold as big as a pan. It goes over the shorts, or over nothing at all.', slot: 'back',
    channels: { strap: { kind: 'leather', color: '#2f2a33' }, gold: { kind: 'metal', color: '#e3b23c' }, inlay: { kind: 'metal', color: '#b5312f' }, silver: { kind: 'metal', color: '#e8e6df' } },
    build(k) {
      const { loin, level: up } = lines(k), out = new Vector3(0, -up.z, up.y), c = loin.clone().addScaledVector(up, 0.048), pts = k.strap('strap', c, up, { wide: 0.044, thick: 0.0065, off: 0.0125, cols: 40 }), w = 0.85 + 0.15 * k.b('bulk'), skin = k.trunkAt(c);
      stitches(k, 'gold', [...pts, pts[0]].map((e) => ({ p: e.p.clone().addScaledVector(up, 0.017), n: e.n, skin: k.trunkAt(e.p) })), 0.0011, 1);
      stitches(k, 'gold', [...pts, pts[0]].map((e) => ({ p: e.p.clone().addScaledVector(up, -0.017), n: e.n, skin: k.trunkAt(e.p) })), 0.0011, 1);
      const plate = (dir: Vector3, r: number, big: boolean) => {
        const p = k.flesh.hit(c, dir, 1, true)!, n = dir.clone().addScaledVector(up, -dir.dot(up)).normalize(), m = frameAt(p.clone().addScaledVector(n, 0.0165), n, up), at = (x: number, y: number, z: number) => new Vector3(x * r, y * r, z * r).applyMatrix4(m), s = big ? skin : k.trunkAt(p), e = big ? 2.6 : 2;
        const shape = (a: number) => Math.pow(Math.pow(Math.abs(Math.cos(a)) / 1.22, e) + Math.pow(Math.abs(Math.sin(a)), e), -1 / e) * (big ? 1 + 0.045 * Math.cos(a * 12) : 1), bend = (x: number) => -0.2 * x * x;
        // a shield with a rolled rim, a field of colour in it, and a star on that
        const disc = (ch: string, f0: number, f1: number, z0: number, z1: number, form = shape) => sheet(k.sink(ch), 4, 48, (u, v, o) => { const a = u * TAU, q = lerp(f0, f1, v) * form(a), x = Math.cos(a) * q; o.copy(at(x, Math.sin(a) * q, lerp(z0, z1, v) + bend(x))); }, () => s, n, true);
        disc('gold', 0.0, 1, 0.12, 0.08);
        disc('gold', 1, 1.0, 0.08, -0.1);
        disc('inlay', 0.0, 0.7, 0.155, 0.15);
        for (const [f, t] of [[1, 0.075], [0.72, 0.05]]) sweep(k.sink('gold'), Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * TAU, x = Math.cos(a) * f * shape(a); return at(x, Math.sin(a) * f * shape(a), 0.11 + bend(x)); }), t * r, s, { closed: true, cols: 7 });
        disc('silver', 0.0, 0.52, 0.3, 0.17, (a) => star(5, 0.42)(a + TAU / 20));
        if (big) for (let i = 0; i < 12; i++) { const a = ((i + 0.5) / 12) * TAU, x = Math.cos(a) * 0.86 * shape(a); k.bead('silver', at(x, Math.sin(a) * 0.86 * shape(a), 0.13 + bend(x)), 0.05 * r, s, { rows: 5, cols: 8 }); }
      };
      // (with somebody looking out of the pouch the plate is worn on the hip)
      const full = k.traits.options.pouch === 'joey';
      plate(full ? out.clone().multiplyScalar(0.5).add(new Vector3(1, 0, 0)).normalize() : out, (full ? 0.054 : 0.062) * w, true);
      for (const s of full ? [-1] : [1, -1]) plate(out.clone().multiplyScalar(0.42).add(new Vector3(s, 0, 0)).normalize(), 0.028, false);
    },
  },
  {
    id: 'kangaroo-bushhat', label: 'Bush hat with corks', about: 'Felt, turned up on one side, with a cork for every fly.', slot: 'head',
    channels: { felt: { kind: 'felt', color: '#8a6a45' }, band: { kind: 'braid', color: '#4a3020' }, cork: { kind: 'leather', color: '#d2a26a' }, string: { kind: 'cloth', color: '#efe4cc' }, quill: { kind: 'cloth', color: '#e8e2d6' }, vane: { kind: 'cloth', color: '#b8443c' } },
    build(k) {
      const { hs, h, ear: line } = noted<Notes>(k.traits), m = new Matrix4().makeTranslation(...h(0, 0.0615, 0.041)).multiply(new Matrix4().makeRotationX(4 * D)).multiply(new Matrix4().makeRotationZ(-3 * D)).scale(new Vector3(hs, hs, hs)), s = k.on('Head'), at = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(m);
      // the brim dips before and behind, and is pinned up at its left
      const warp = (p: Vector3, a: number) => { const r = Math.hypot(p.x, p.z), o = Math.max(0, r - 0.05), up = Math.pow(Math.max(0, Math.cos(a)), 3) * smoothstep(0, 0.05, o); p.y += -0.16 * o * Math.sin(a) ** 2 + 0.003 * Math.sin(a * 5 + 1) * (o / 0.05) + up * 0.055; p.x -= up * o * 0.86; p.z *= 1.1; if (p.y > 0.043 && r < 0.03) p.y -= 0.012 * Math.exp(-((p.x / 0.012) ** 2)); };
      turned(k, 'felt', [[0.0005, 0.059], [0.014, 0.0595], [0.027, 0.0565], [0.0345, 0.049], [0.0385, 0.035], [0.0425, 0.014], [0.0455, 0.004], [0.06, 0.001], [0.079, 0], [0.0975, 0.0005], [0.099, -0.0015], [0.0965, -0.003], [0.07, -0.003], [0.045, -0.0015]], m, s, 44, warp);
      sweep(k.sink('band'), Array.from({ length: 44 }, (_, i) => { const a = (i / 44) * TAU, p = new Vector3(Math.cos(a) * 0.098, -0.001, Math.sin(a) * 0.098); warp(p, a); return p.applyMatrix4(m); }), 0.0019 * hs, s, { closed: true, cols: 6 });
      turned(k, 'band', [[0.0445, 0.0055], [0.047, 0.007], [0.0452, 0.0165], [0.0425, 0.018]], m, s, 36, (p) => { p.z *= 1.1; });
      // where the ears come through
      const inv = m.clone().invert();
      k.sides((g) => {
        const c = curve(line.map((p) => new Vector3(p[0] * g, p[1], p[2]))), q = Array.from({ length: 12 }, (_, i) => c(i * 0.03).applyMatrix4(inv)), i = Math.max(1, q.findIndex((p) => p.y > 0.002)), f = clamp((0.002 - q[i - 1].y) / (q[i].y - q[i - 1].y || 1), 0, 1), o = q[i - 1].clone().lerp(q[i], f), e = 0.45 + 0.55 * Math.min(1.3, k.b('ears'));
        sweep(k.sink('band'), Array.from({ length: 20 }, (_, j) => { const a = (j / 20) * TAU; return at(o.x + Math.cos(a) * 0.024 * e, 0.0035 + (g > 0 ? 0.004 : 0), o.z + Math.sin(a) * 0.017 * e); }), 0.0026 * hs, s, { closed: true, cols: 6 });
      });
      // corks on strings, but for the side that is turned up
      for (let i = 0; i < 9; i++) {
        const a = (52 + i * 32) * D, p = new Vector3(Math.cos(a) * 0.0965, -0.003, Math.sin(a) * 0.0965);
        warp(p, a);
        const top = p.applyMatrix4(m), l = (0.026 + 0.007 * ((i * 5) % 3)) * hs, end = top.clone().add(new Vector3(0.0015 * Math.sin(i * 3), -l, 0.0015 * Math.cos(i * 2)));
        k.cord('string', [top, top.clone().lerp(end, 0.5), end], 0.0009 * hs, s, { cols: 4 });
        turned(k, 'cork', [[0.0005, -0.016], [0.0046, -0.016], [0.0054, -0.0148], [0.0063, -0.001], [0.0054, 0], [0.0005, 0]].map(([r, y]) => [r * hs, y * hs] as [number, number]), new Matrix4().makeRotationZ(0.16 * Math.sin(i * 2.3)).multiply(new Matrix4().makeRotationX(0.16 * Math.cos(i * 1.7))).setPosition(end), s, 10);
      }
      // a red feather under the pin
      const f0 = at(0.049, 0.011, 0.008), way = new Vector3(0.42, 1, -0.75).normalize();
      k.lock(f0, way, { len: 0.105 * hs, wide: 0.0135 * hs, thick: 0.16, droop: 0.24, belly: 0.55, flat: new Vector3(1, -0.4, 0).normalize(), skin: s, sink: 'vane', points: 7 });
      k.cord('quill', [0, 0.35, 0.7, 1].map((v) => f0.clone().addScaledVector(way, 0.1 * hs * v).add(new Vector3(0.002 * hs, -0.24 * 0.105 * hs * v * v, 0))), 0.0011 * hs, s, { cols: 5 });
      k.bead('cork', at(0.0485, 0.012, 0.009), 0.0055 * hs, s, { rows: 6, cols: 10 });
    },
  },
  {
    id: 'kangaroo-satchel', label: 'Post bag', about: 'For letters that have to be there yesterday.', slot: 'back',
    channels: { leather: { kind: 'leather', color: '#9a5a30' }, strap: { kind: 'leather', color: '#6e3d22' }, metal: { kind: 'metal', color: '#d8b252' }, paper: { kind: 'plastic', color: '#fbf5e6' }, seal: { kind: 'plastic', color: '#b7322c' }, thread: { kind: 'cloth', color: '#e9c98c' } },
    build(k) {
      const { J, up, out } = lines(k), c = J('Body').lerp(J('Chest'), 0.1), tilt = 40 * D, nrm = up.clone().multiplyScalar(Math.cos(tilt)).add(new Vector3(Math.sin(tilt), 0, 0)).normalize(), pts = k.strap('strap', c, nrm, { wide: 0.021, thick: 0.0048, off: 0.004, cols: 44 });
      stitches(k, 'thread', [...pts, pts[0]].map((e) => ({ p: e.p.clone().addScaledVector(nrm, 0.0072), n: e.n, skin: k.trunkAt(e.p) })), 0.0009, 1);
      buckle(k, 'metal', pts.reduce((a, b) => (b.p.dot(out) - 0.75 * b.p.x > a.p.dot(out) - 0.75 * a.p.x ? b : a)), 0.026, up, undefined);
      // the bag hangs where the strap is lowest at the left
      const low = pts.reduce((a, b) => (b.p.x - 0.9 * b.p.dot(up) > a.p.x - 0.9 * a.p.dot(up) ? b : a)), n = new Vector3(1, 0, 0).addScaledVector(low.n, 0.25).normalize(), y = new Vector3(0, 0.9, 0.3), p = low.p.clone().add(new Vector3(0.019, -0.012, 0)), m = frameAt(p, n, y), s = k.trunkAt(low.p), at = (a: number, b: number, z: number) => new Vector3(a, b, z).applyMatrix4(m), put = (ch: string, r: V3, o: V3, e = 0.35) => ball(k.sink(ch), m.clone().multiply(new Matrix4().makeTranslation(...o)).scale(new Vector3(...r)), s, { rows: 12, cols: k.n(24), warp: boxy(e) });
      put('leather', [0.062, 0.043, 0.0205], [0, 0, 0], 0.24);
      // the flap over it, with a seam round its edge and two straps through their buckles
      const flap = (v: number, x: number, lift: number): Vector3 => { const top = 0.0455, z = v < 0.34 ? lerp(-0.012, 0.0235, v / 0.34) : 0.0235 + 0.002 * Math.sin((v - 0.34) * 4), yy = v < 0.34 ? top + 0.002 * Math.sin((v / 0.34) * Math.PI) : lerp(top - 0.001, -0.017 + 0.012 * x * x, (v - 0.34) / 0.66); return at(x * 0.0645, yy + (v < 0.34 ? lift : 0), z + (v < 0.34 ? 0 : lift)); };
      for (const g of [1, -1]) sheet(k.sink('leather'), 14, 16, (u, v, o) => { o.copy(flap(v, u * 2 - 1, g > 0 ? 0.0035 : 0.0005)); }, () => s, n.clone().multiplyScalar(g).addScaledVector(up, 0.2 * g));
      const rim = [...Array.from({ length: 9 }, (_, i) => flap(0.34 + 0.66 * (i / 8), -1, 0.002)), ...Array.from({ length: 13 }, (_, i) => flap(1, -1 + (i + 1) / 7, 0.002)), ...Array.from({ length: 9 }, (_, i) => flap(1 - 0.66 * (i / 8), 1, 0.002))];
      k.cord('strap', rim, 0.0026, s, { cols: 6 });
      const seam = Array.from({ length: 24 }, (_, i) => ({ p: flap(0.93, -0.88 + (i / 23) * 1.76, 0.004), n, skin: s }));
      stitches(k, 'thread', seam, 0.001, 1);
      for (const x of [-0.5, 0.5]) {
        tape(k, 'strap', Array.from({ length: 9 }, (_, i) => ({ p: i < 7 ? flap(0.36 + 0.106 * i, x, 0.0045) : at(x * 0.0645, -0.02 - 0.0075 * (i - 6), 0.026), n, skin: s })), 0.0068, 0.0022);
        buckle(k, 'metal', { p: at(x * 0.0645, -0.0165, 0.031), n }, 0.0165, new Vector3().crossVectors(y, n), s);
      }
      // two letters that would not go in
      for (const [x, lift, turn] of [[-0.012, 0.027, 9], [0.018, 0.018, -7]]) {
        const e = m.clone().multiply(new Matrix4().makeTranslation(x, 0.028 + lift, x > 0 ? -0.0035 : -0.0095)).multiply(new Matrix4().makeRotationZ(turn * D));
        box(k.sink('paper'), e, [0.058, 0.044, 0.003], s);
        const q = (a: number, b: number) => new Vector3(a, b, 0.0022).applyMatrix4(e);
        k.cord('strap', [q(-0.028, 0.021), q(-0.013, 0.008), q(0, -0.002), q(0.013, 0.008), q(0.028, 0.021)], 0.0007, s, { cols: 4 });
        k.bead('seal', q(0, 0.001), [0.0058, 0.0058, 0.0022], s, { rows: 5, cols: 12 });
      }
    },
  },
  {
    id: 'kangaroo-medal', label: 'Gold medal', about: 'For the long jump. Nobody else turned up twice.', slot: 'neck',
    channels: { ribbon: { kind: 'stripe', color: '#2d5da8' }, edge: { kind: 'cloth', color: '#d93a35' }, gold: { kind: 'metal', color: '#e8b93f' }, dark: { kind: 'metal', color: '#b98622' } },
    build(k) {
      const { J, up, out } = lines(k), ch = J('Chest'), w = 0.0115, c = k.flesh.hit(ch.clone().addScaledVector(up, 0.004), out, 1, true)!, nrm = k.flesh.normal(c.x, c.y, c.z, new Vector3(), undefined, true).lerp(new Vector3(0, 0, 1), 0.35).normalize(), skin = k.trunkAt(c);
      // round the back of the neck, and both ends down over the breast to the ring
      const n1 = J('Neck1'), base = n1.clone().lerp(J('Neck2'), 0.35), dir = J('Neck2').sub(n1).normalize(), ring = k.ring(base, dir, 36, 0, false);
      k.sides((s) => {
        const half = ring.filter((e) => e.p.x * s > -1e-4).sort((p, q) => q.p.clone().sub(base).dot(out) * -1 + p.p.clone().sub(base).dot(out)), pts: Vector3[] = [ring[0].p.clone(), ...[0.25, 0.5, 0.75].map((v) => half[Math.round(v * (half.length - 1))].p)], end = c.clone().addScaledVector(up, 0.012).add(new Vector3(0.007 * s, 0, 0));
        const line = along(k, [...pts, pts[3].clone().lerp(end, 0.5), end], 0.004, 34);
        k.press(line.map((e) => e.p), 0.024);
        tape(k, 'ribbon', line, w * 0.72, 0.0026);
        for (const g of [1, -1]) tape(k, 'edge', line.map((e, i) => { const t = (line[i + 1] ?? e).p.clone().sub((line[i - 1] ?? e).p).normalize(); return { ...e, p: e.p.clone().addScaledVector(new Vector3().crossVectors(t, e.n), w * 0.82 * g) }; }), w * 0.2, 0.003);
      });
      const y = up.clone().addScaledVector(nrm, -up.dot(nrm)).normalize(), R = 0.033, o = c.clone().addScaledVector(nrm, 0.0095).addScaledVector(y, -R * 0.75), m = new Matrix4().makeBasis(y, nrm, new Vector3().crossVectors(y, nrm)).setPosition(o), f = frameAt(o, nrm, y), at = (x: number, v: number, z: number) => new Vector3(x * R, v * R, z * R).applyMatrix4(f);
      turned(k, 'gold', [[0.0005, -0.12], [0.95, -0.12], [1.05, -0.03], [1.05, 0.06], [0.95, 0.15], [0.84, 0.13], [0.8, 0.07], [0.0005, 0.08]].map(([r, v]) => [r * R, v * R] as [number, number]), m, skin, 32);
      sheet(k.sink('dark'), 3, 40, (u, v, p) => { const b = u * TAU, q = star(5, 0.46)(b + TAU / 20) * 0.6 * v; p.copy(at(Math.cos(b) * q, Math.sin(b) * q, 0.24 - 0.13 * v)); }, () => skin, nrm, true);
      for (let i = 0; i < 20; i++) { const b = (i / 20) * TAU; k.bead('dark', at(Math.cos(b) * 0.72, Math.sin(b) * 0.72, 0.09), R * 0.045, skin, { rows: 4, cols: 6 }); }
      k.cord('gold', Array.from({ length: 11 }, (_, i) => { const b = (i / 10) * TAU; return at(Math.sin(b) * 0.2, 1.2 + Math.cos(b) * 0.2, 0.08 + 0.05 * Math.cos(b)); }), R * 0.06, skin, { cols: 6 });
    },
  },
  {
    id: 'kangaroo-stalk', label: 'Stalk of grass', about: 'Chewed slowly, while looking at the horizon.', slot: 'face',
    channels: { stem: { kind: 'straw', color: '#b9b04f' }, seed: { kind: 'straw', color: '#dcc46a' }, blade: { kind: 'cloth', color: '#7f9c46' } },
    build(k) {
      const { hs, h, tip: pz } = noted<Notes>(k.traits), s = k.on('Jaw'), a = new Vector3(...h(0.016, -0.0215, pz - 0.028)), line = [a, new Vector3(...h(0.045, -0.018, pz + 0.004)), new Vector3(...h(0.092, -0.016, pz + 0.026)), new Vector3(...h(0.138, -0.03, pz + 0.04))], c = curve(line);
      k.cord('stem', Array.from({ length: 9 }, (_, i) => c(i / 8)), 0.0019 * hs, s, { cols: 6 });
      // the ear of it, heavy with seed
      for (let i = 0; i < 18; i++) { const v = 0.66 + 0.34 * (i / 17), p = c(v), d = c(Math.min(1, v + 0.02)).sub(c(v - 0.02)).normalize(), b = i * 2.4; k.lock(p, d.clone().multiplyScalar(1.1).add(new Vector3(Math.cos(b) * 0.6, Math.sin(b) * 0.6, Math.sin(b * 1.7) * 0.4)), { len: 0.0165 * hs, wide: 0.0042 * hs, thick: 0.8, belly: 0.45, skin: s, sink: 'seed', points: 3 }); }
      for (const [v, x, z] of [[0.2, 0.2, 1], [0.34, 1, 0.1]]) k.lock(c(v), new Vector3(x, 0.55, z), { len: 0.052 * hs, wide: 0.0048 * hs, thick: 0.2, droop: 0.55, belly: 0.3, skin: s, sink: 'blade', points: 5 });
    },
  },
  {
    id: 'kangaroo-pennant', label: 'Pennant', about: 'So that it is seen over the grass by whoever drives there.', slot: 'tail',
    channels: { strap: { kind: 'leather', color: '#4a3a33' }, metal: { kind: 'metal', color: '#c9c3b4' }, pole: { kind: 'plastic', color: '#f4efe2' }, flag: { kind: 'cloth', color: '#ef7a22' }, mark: { kind: 'cloth', color: '#fdf3df' } },
    build(k) {
      const J = (n: string) => new Vector3(...k.j(n)), t2 = J('Tail2'), t3 = J('Tail3'), d = t3.clone().sub(t2).normalize(), c = t2.clone().lerp(t3, 0.62), s = k.skel.skin({ Tail2: 1 }), by = k.chain(['Tail1', 'Tail2', 'Tail3', 'Tail4']), back = new Vector3(0, -d.z, d.y).multiplyScalar(-d.z > 0 ? 1 : -1);
      let top = c;
      for (const f of [-0.024, 0.024]) {
        const at = c.clone().addScaledVector(d, f), q = Array.from({ length: k.n(28) + 1 }, (_, i, all = k.n(28)) => { const a = (i / all) * TAU, w = back.clone().multiplyScalar(Math.cos(a)).add(new Vector3(Math.sin(a), 0, 0)), p = k.flesh.hit(at, w, 0.2) ?? at.clone().addScaledVector(w, 0.09); p.addScaledVector(w, 0.0035); return { p, n: w, skin: by(p) }; }), b = { p: q[Math.round(q.length * 0.2)].p.clone().addScaledVector(q[Math.round(q.length * 0.2)].n, 0.004), n: q[Math.round(q.length * 0.2)].n };
        k.press(q.map((e) => e.p), 0.03);
        tape(k, 'strap', q, 0.0155, 0.0042);
        buckle(k, 'metal', b, 0.0185, new Vector3().crossVectors(d, b.n), by(b.p));
        top = top === c ? q[0].p.clone() : top.lerp(q[0].p, 0.5);
      }
      // a socket, and a whip of a pole that bends under its flag
      const up = back.clone().lerp(new Vector3(0, 1, 0), 0.72).normalize(), len = 0.5, bend = (v: number) => top.clone().addScaledVector(up, len * v).add(new Vector3(0, -0.045 * v * v, -0.07 * v * v));
      ball(k.sink('strap'), frameAt(top.clone().addScaledVector(back, 0.004), back, d).scale(new Vector3(0.014, 0.036, 0.008)), s, { rows: 8, cols: 14, warp: boxy(0.4) });
      k.cord('metal', [bend(0), bend(0.05), bend(0.1)], 0.0068, s, { cols: 9 });
      k.cord('pole', Array.from({ length: 13 }, (_, i) => bend(i / 12)), 0.0032, s, { cols: 7 });
      k.bead('metal', bend(1.005), 0.0062, s, { rows: 6, cols: 10 });
      const flag = (u: number, v: number, lift: number): Vector3 => { const p = bend(0.985 - 0.235 * lerp(v, 0.5, u * 0.94)); return p.add(new Vector3(lift + 0.013 * Math.sin(u * 6.5 + 0.6) * u, -0.012 * u * u, -0.2 * u)); };
      for (const g of [1, -1]) sheet(k.sink('flag'), 6, 16, (u, v, o) => { o.copy(flag(u, v, 0.0012 * g)); }, () => s, new Vector3(g, 0, 0));
      for (const g of [1, -1]) sheet(k.sink('mark'), 3, 12, (u, v, o) => { o.copy(flag(lerp(0.24, 0.42, u), v, 0.0026 * g)); }, () => s, new Vector3(g, 0, 0));
      k.cord('mark', [...Array.from({ length: 9 }, (_, i) => flag(i / 8, 0, 0)), ...Array.from({ length: 9 }, (_, i) => flag(1 - i / 8, 1, 0))], 0.0018, s, { cols: 5 });
    },
  },
];

registerSpecies({
  id: 'kangaroo',
  label: 'Kangaroo',
  about: 'Goes on springs, stands on its tail and carries the family in front.',
  group: 'savanna',
  plan: 'quadruped',
  scale: 1.35,
  sliders: {
    legs: { label: 'Legs', min: 0.75, max: 1.2 },
    trunk: { label: 'Trunk', min: 0.8, max: 1.15 },
    bulk: { label: 'Bulk', min: 0.75, max: 1.4 },
    arms: { label: 'Arms', min: 0.75, max: 1.6 },
    head: { label: 'Head', min: 0.8, max: 1.6 },
    muzzle: { label: 'Muzzle', min: 0.3, max: 1.3 },
    eyes: { label: 'Eyes', min: 0.8, max: 1.4 },
    ears: { label: 'Ears', min: 0.3, max: 1.4 },
    tail: { label: 'Tail', min: 0.55, max: 1.2 },
    feet: { label: 'Feet', min: 0.7, max: 1.2 },
    fur: { label: 'Fur', min: 0, max: 1.6, def: 0.25 },
  },
  options: { pouch: { label: 'Pouch', values: ['none', 'pouch', 'joey'] } },
  patterns: ['red', 'plain', 'wallaby', 'rock', 'tree'],
  colors: { coat: '#b8683d', dark: '#4a3128', light: '#f0e0c8', rust: '#c98050', eyes: '#3a2115', nose: '#2b2224', earIn: '#dfb19c', mouth: '#a14a50', lips: '#3a2626', rim: '#2e211d' },
  breeds: {
    red: { label: 'Red kangaroo', about: 'The big one of the red plains, that clears a truck in one bound.' },
    grey: { label: 'Grey kangaroo', about: 'A mother of the open woods, with somebody in her pouch.', size: 0.92, body: { bulk: 0.94, arms: 0.88, muzzle: 0.95, ears: 0.96, fur: 0.35 }, options: { pouch: 'joey' }, pattern: 'plain', colors: { coat: '#a08f7d', dark: '#4b413b', light: '#ece2d2', rust: '#b08a68', earIn: '#d9b3a2' } },
    wallaby: { label: 'Wallaby', about: 'Half the size, twice as shy: a red neck, a black nose and black gloves.', size: 0.62, body: { head: 1.12, muzzle: 0.8, ears: 0.82, legs: 0.94, arms: 0.88, bulk: 1.0, tail: 0.94, eyes: 1.1, feet: 0.94, fur: 0.4 }, pattern: 'wallaby', colors: { coat: '#9c8874', dark: '#3a302c', light: '#f0e7d8', rust: '#b9653a' } },
    rock: { label: 'Rock wallaby', about: 'Orange boots, a white line down each side and a tail in rings.', size: 0.52, body: { head: 1.14, muzzle: 0.72, ears: 0.92, legs: 0.9, arms: 0.92, bulk: 0.9, tail: 1.08, eyes: 1.12, feet: 0.84, fur: 0.3 }, pattern: 'rock', colors: { coat: '#b0a08e', dark: '#54382b', light: '#f8f0e0', rust: '#d98a3c' } },
    tree: { label: 'Tree kangaroo', about: 'Went back up into the trees: long arms, short feet, a coat of chestnut and gold.', size: 0.56, body: { head: 1.12, muzzle: 0.55, ears: 0.3, legs: 0.8, arms: 1.42, bulk: 1.08, tail: 1.12, eyes: 1.05, feet: 0.74, fur: 0.62, trunk: 1.02 }, pattern: 'tree', colors: { coat: '#8f4a28', dark: '#3f2519', light: '#ecc277', rust: '#c07a3a', earIn: '#d9a47a', nose: '#8a5a50' } },
    wallaroo: { label: 'Wallaroo', about: 'Shaggy, dark and thickset, from the rocky hills.', size: 0.95, body: { bulk: 1.22, arms: 1.25, legs: 0.92, trunk: 0.96, head: 1.06, muzzle: 0.95, ears: 0.92, tail: 0.9, fur: 1.0 }, pattern: 'plain', colors: { coat: '#6d5648', dark: '#2f2624', light: '#b39c86', earIn: '#c29a88' } },
    albino: { label: 'White kangaroo', about: 'White from ear to tail, with rosy eyes. One in ten thousand.', size: 0.96, body: { bulk: 0.95, arms: 0.95 }, options: { pouch: 'pouch' }, pattern: 'red', colors: { coat: '#f3ece1', dark: '#d8c6b8', light: '#fffaf2', rust: '#ecd9c6', eyes: '#c2485a', nose: '#dc9c98', earIn: '#f0b9b0', lips: '#a86a68', rim: '#c89088', mouth: '#c0686a' } },
    boxer: { label: 'Boxer', about: 'Old, proud and as broad as a door.', size: 1.18, body: { bulk: 1.3, arms: 1.58, head: 0.94, muzzle: 1.12, ears: 0.88, trunk: 1.06, tail: 1.06, fur: 0.2 }, colors: { coat: '#a9542f', dark: '#3d2620' } },
    joey: { label: 'Joey', about: 'Out of the pouch for the first time, all ears and feet.', size: 0.42, body: { head: 1.5, legs: 0.92, bulk: 0.86, arms: 0.88, muzzle: 0.42, eyes: 1.25, ears: 1.08, tail: 0.84, feet: 1.1, trunk: 0.88, fur: 0.35 }, colors: { coat: '#c08258' } },
  },
  lidShut: 98,
  jawOpen: 6,
  clips: CLIPS,
  wear: WEAR,
  manner: { neck: 0, head: 0, tail: 0, tailRun: 0, wag: 0, wagRate: 0.5, graze: 62, bow: 0.6 },
  gaits: {
    walk: { time: 2.05, stride: 1.95 },
    canter: { time: 0.84, stride: 4.4 },
    gallop: { time: 0.78, stride: 8.4 },
    stalk: { time: 3.4, stride: 1.25 },
  },
  channels: { whisker: { kind: 'hair', color: '#e9dfd0', ink: false }, eyeWhite: { kind: 'eye', color: '#241812' }, lash: { kind: 'eye', color: '#2a1a14' } },
  skeleton,
  flesh,
  paint,
  parts,
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.02 && y > k.j('Head')[1] - 0.07 ? 2.2 : 1),
});
