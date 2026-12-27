import { Quaternion, Vector3 } from 'three';
import { addGrid, sweep } from '../../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { lathe, sheet } from '../../core/prims';
import { boxed, drape, feather, laid } from '../canids';
import { ringAt } from '../felids';
import { aim, type Aim, breath, clip, curl, gaze, gores, hull, limb, type LimbJoints, line, none, oar, over, placed, put, restLine, ripple, settle, tyre, unit, web } from '../flippers';
import { type Gait, stride } from '../gait';
import { type Kit, type RingPoint, v3 } from '../kit';
import { cells, cloud, edge, noise, type RGB, type Spot } from '../paint';
import '../clips/quadruped';
import { APose, blinks, hold, keys, ramp, ring, submerged, wave } from '../pose';
import { Skel, type V3, type YZ } from '../skel';
import { type AnimalClip, type ClipContext, registerSpecies, type Traits, type WearDef } from '../types';
import { hang, ribbon, stud } from '../ursids';
import { cloth_, felt, hatOn, hoop, knit, metal, leather, rubber, straw } from './duck';

const DEG = Math.PI / 180;

// ---- how it is put together ------------------------------------------------------------------------------------------------------------------------
/** The trunk at a place along it: how high its belly is over the ground, half its width, how far it goes up and down from its middle. */
interface Node { z: number; lift: number; w: number; up: number; dn: number }
interface Build {
  /** From the tail to the root of the neck: the end, the hips, the rump, the loin, the root bone, the breast, the neck. */
  trunk: Node[];
  /** The middle of the neck: [y, z, half width, up, down]; and where the head sits. */
  neck: [number, number, number, number, number][];
  head: YZ;
  fore: LimbJoints;
  hind: LimbJoints;
  /** Its hind flippers come forward under it and carry it. */
  walks: boolean;
}
const n_ = (z: number, lift: number, w: number, up: number, dn: number): Node => ({ z, lift, w, up, dn });
/** A true seal lies on its belly with its feet tied behind it; a sea lion stands on its arms; a walrus does as well, with a ton to carry. */
const BUILDS: Record<string, Build> = {
  seal: {
    trunk: [n_(-0.46, 0.056, 0.046, 0.038, 0.04), n_(-0.36, 0.022, 0.092, 0.08, 0.08), n_(-0.24, 0.003, 0.15, 0.13, 0.126), n_(-0.11, 0, 0.192, 0.165, 0.158), n_(0.02, 0, 0.206, 0.176, 0.166), n_(0.14, 0.003, 0.192, 0.166, 0.158), n_(0.235, 0.048, 0.156, 0.142, 0.138)],
    neck: [[0.255, 0.3, 0.131, 0.118, 0.122], [0.312, 0.346, 0.112, 0.102, 0.108]],
    head: [0.358, 0.382],
    fore: { root: [0.095, 0.2, 0.165], elbow: [0.168, 0.1, 0.072], wrist: [0.186, 0.024, 0.148], palm: [0.196, 0.022, 0.16], tips: [0.238, 0.017, 0.2], end: [0.292, 0.014, 0.248] },
    hind: { root: [0.024, 0.096, -0.445], elbow: [0.03, 0.098, -0.465], wrist: [0.034, 0.1, -0.48], palm: [0.038, 0.102, -0.49], tips: [0.074, 0.122, -0.58], end: [0.116, 0.146, -0.68], top: [-0.6, 1, 0.25] },
    walks: false,
  },
  sealion: {
    trunk: [n_(-0.4, 0.03, 0.042, 0.036, 0.038), n_(-0.32, 0.008, 0.076, 0.068, 0.068), n_(-0.215, 0.003, 0.112, 0.102, 0.1), n_(-0.1, 0.018, 0.142, 0.128, 0.124), n_(0, 0.075, 0.158, 0.148, 0.142), n_(0.098, 0.14, 0.158, 0.156, 0.15), n_(0.168, 0.258, 0.124, 0.116, 0.122)],
    neck: [[0.47, 0.21, 0.094, 0.086, 0.092], [0.556, 0.236, 0.077, 0.072, 0.076]],
    head: [0.628, 0.256],
    fore: { root: [0.098, 0.285, 0.14], elbow: [0.156, 0.165, 0.078], wrist: [0.162, 0.028, 0.142], palm: [0.174, 0.025, 0.14], tips: [0.262, 0.018, 0.098], end: [0.35, 0.014, 0.014] },
    hind: { root: [0.05, 0.128, -0.31], elbow: [0.092, 0.08, -0.372], wrist: [0.1, 0.024, -0.338], palm: [0.106, 0.022, -0.322], tips: [0.14, 0.017, -0.246], end: [0.172, 0.013, -0.168] },
    walks: true,
  },
  walrus: {
    trunk: [n_(-0.38, 0.035, 0.066, 0.056, 0.058), n_(-0.305, 0.004, 0.126, 0.108, 0.108), n_(-0.2, 0, 0.18, 0.158, 0.156), n_(-0.085, 0, 0.212, 0.19, 0.186), n_(0.035, 0.028, 0.224, 0.205, 0.2), n_(0.15, 0.085, 0.212, 0.198, 0.196), n_(0.245, 0.19, 0.17, 0.154, 0.164)],
    neck: [[0.42, 0.3, 0.14, 0.126, 0.138], [0.478, 0.342, 0.115, 0.106, 0.114]],
    head: [0.525, 0.372],
    fore: { root: [0.135, 0.255, 0.19], elbow: [0.2, 0.14, 0.14], wrist: [0.21, 0.026, 0.19], palm: [0.224, 0.024, 0.188], tips: [0.284, 0.019, 0.168], end: [0.338, 0.015, 0.128] },
    hind: { root: [0.075, 0.13, -0.3], elbow: [0.128, 0.078, -0.35], wrist: [0.138, 0.025, -0.312], palm: [0.145, 0.023, -0.296], tips: [0.178, 0.018, -0.23], end: [0.208, 0.014, -0.166] },
    walks: true,
  },
};
/** How big its head is drawn: more than life. */
const headOf = (t: Traits): number => 1.2 * t.body.head * (1 + 0.2 * t.toon);
interface Form extends Build { hs: number; h: (x: number, y: number, z: number) => V3; j: Record<string, V3> }
const FORMS = new WeakMap<Traits, Form>();
/** The build with its sliders: everything asks here where things are, the paint too. */
function formOf(t: Traits): Form {
  let f = FORMS.get(t);
  if (f) return f;
  const b = t.body, B = BUILDS[t.options.build] ?? BUILDS.seal, long = b.trunk, bw = b.bulk, bv = 0.35 + 0.65 * b.bulk, z0 = B.trunk[4].z, Z = (z: number) => z0 + (z - z0) * long;
  const trunk = B.trunk.map((n) => ({ z: Z(n.z), lift: n.lift, w: n.w * bw, up: n.up * bv, dn: n.dn * bv })), y = (n: Node) => n.lift + n.dn, was = B.trunk[6], now = trunk[6], nk = b.neck, thin = 1 / Math.sqrt(Math.max(1, nk)), full = 0.5 + 0.5 * bw;
  const N = (p: YZ): YZ => [y(now) + (p[0] - y(was)) * nk, now.z + (p[1] - was.z) * nk];
  const neck = B.neck.map(([ny, nz, w, up, dn]) => [...N([ny, nz]), w * full * thin, up * full * thin, dn * full * thin] as Build['neck'][0]), head = N(B.head);
  // (the arms go with the breast, the feet with the hips; what stands stays on the ground)
  const dx = (n: number) => (B.trunk[n].w * (bw - 1)) * 0.8, FL = b.flippers;
  const move = (l: LimbJoints, n: number): LimbJoints => {
    const d = dx(n), z = trunk[n].z - B.trunk[n].z, up = y(trunk[n]) - y(B.trunk[n]), J = (p: V3, raise = 0): V3 => [p[0] + d, p[1] + up * raise, p[2] + z], P = l.palm, out = (p: V3): V3 => J([P[0] + (p[0] - P[0]) * FL, P[1] + (p[1] - P[1]) * FL, P[2] + (p[2] - P[2]) * FL], B.walks || n ? 0 : 1);
    return { root: J(l.root, 1), elbow: J(l.elbow, B.walks || n ? 0.5 : 1), wrist: J(l.wrist, B.walks || n ? 0 : 1), palm: J(P, B.walks || n ? 0 : 1), tips: out(l.tips), end: out(l.end), top: l.top };
  };
  const fore = move(B.fore, 5), hind = move(B.hind, B.walks ? 1 : 0), hs = headOf(t);
  const J = (n: Node): V3 => [0, y(n), n.z];
  f = { ...B, trunk, neck, head, fore, hind, hs, h: (x, u, z) => [x * hs, head[0] + u * hs, head[1] + z * hs], j: { End: J(trunk[0]), Hips: J(trunk[1]), Rump: J(trunk[2]), Loin: J(trunk[3]), Body: J(trunk[4]), Chest: J(trunk[5]), Neck1: J(trunk[6]) } };
  FORMS.set(t, f);
  return f;
}
/** How far the muzzle reaches before the head's joint, in head sizes. */
const snout = (t: Traits): number => 0.092 + 0.045 * t.body.muzzle;
const EYE = (t: Traits): V3 => { const wide = 1 + 0.12 * (t.body.muzzle - 1); return t.options.build === 'walrus' ? [0.056, 0.05, 0.062] : [0.0505 * wide, 0.034, 0.081 - 0.012 * (t.body.muzzle - 1)]; };

function skeleton(t: Traits): Skel {
  const f = formOf(t), s = new Skel(), { h, j } = f, m = snout(t);
  s.bone('Body', null, j.Body).bone('Loin', 'Body', j.Loin).bone('Rump', 'Loin', j.Rump).bone('Hips', 'Rump', j.Hips).bone('Chest', 'Body', j.Chest);
  s.bone('Neck1', 'Chest', j.Neck1).bone('Neck2', 'Neck1', [0, f.neck[0][0], f.neck[0][1]]).bone('Neck3', 'Neck2', [0, f.neck[1][0], f.neck[1][1]]);
  s.bone('Head', 'Neck3', h(0, 0, 0)).bone('Jaw', 'Head', h(0, -0.01, 0.03)).bone('Tongue', 'Jaw', h(0, -0.028, 0.06));
  s.pair('Eye', 'Head', h(...EYE(t))).pair('Lid', 'Head', h(...EYE(t)));
  if (t.options.build === 'sealion') s.pair('Ear', 'Head', h(0.078, 0.035, 0.005));
  if (t.body.nose > 0.05) { const n = t.body.nose; s.bone('Snout1', 'Head', h(0, 0.026, m - 0.03)).bone('Snout2', 'Snout1', h(0, 0.012, m + 0.025 * n)).bone('Snout3', 'Snout2', h(0, -0.03 * n, m + 0.045 * n)); }
  s.pair('Nostril', t.body.nose > 0.05 ? 'Snout3' : 'Head', nostril(t));
  s.bone('Tail1', 'Hips', [0, j.End[1] + 0.015, j.End[2] + 0.02]).bone('Tail2', 'Tail1', [0, j.End[1] + 0.02, j.End[2] - 0.03]);
  limb(s, 'F', 'Chest', f.fore);
  limb(s, 'H', 'Hips', f.hind, f.walks);
  const T = f.trunk, bone = ['Hips', 'Hips', 'Rump', 'Loin', 'Body', 'Chest', 'Neck1'], ring = (n: Node): V3 => [n.w, n.up, n.dn], half = (a: V3, b: V3): V3 => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], mid = (n: Node): V3 => [0, n.lift + n.dn, n.z];
  hull(s, [
    ...T.map((n, i) => ({ bone: bone[i], and: i > 1 ? bone[i - 1] : undefined, at: mid(n), r: ring(n) })),
    ...T.slice(1).map((n, i) => ({ bone: ['Hips', 'Hips', 'Rump', 'Loin', 'Body', 'Chest'][i], at: half(mid(T[i]), mid(n)), r: half(ring(T[i]), ring(n)) })),
    ...f.neck.map(([y, z, w, up, dn], i) => ({ bone: `Neck${i + 2}`, and: `Neck${i + 1}`, at: [0, y, z] as V3, r: [w, up, dn] as V3 })),
    { bone: 'Head', at: h(0, 0.02, 0.0), r: [0.078 * f.hs, 0.07 * f.hs, 0.066 * f.hs] }, { bone: 'Head', at: h(0, -0.012, m - 0.03), r: [0.03 * f.hs, 0.03 * f.hs, 0.036 * f.hs] },
  ]);
  s.roles = { front: ['Chest'], back: ['Loin', 'Rump', 'Hips'], neck: ['Neck1', 'Neck2', 'Neck3'], head: 'Head', jaw: 'Jaw', tail: ['Tail1', 'Tail2'], ears: t.options.build === 'sealion' ? ['Ear'] : [], eye: 'Eye', lid: 'Lid', wing: [] };
  return s;
}
const nostril = (t: Traits): V3 => { const { h } = formOf(t), m = snout(t), n = t.body.nose; return n > 0.05 ? h(0.013, -0.052 * n, m + 0.062 * n) : h(0.0115, 0.0155, m + 0.0165); };

// ---- flesh ----------------------------------------------------------------------------------------------------------------------------------------
function flesh(k: Kit): void {
  const f = k.flesh, t = k.traits, F = formOf(t), { h, hs, trunk, neck, fore, hind } = F, b = t.body, m = snout(t), mz = b.muzzle, walrus = t.options.build === 'walrus', lion = t.options.build === 'sealion';
  f.cell = 0.0138;
  const P = (n: Node): V3 => [0, n.lift + n.dn, n.z];
  f.tube({ part: 'trunk', bones: ['Hips', 'Rump', 'Loin', 'Body', 'Chest'], k: 0.05, keys: trunk.map((n) => ({ p: P(n), r: [n.w, n.up, n.dn] as [number, number, number] })) });
  f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'], k: 0.05, keys: [
    { p: [0, P(trunk[6])[1] - 0.012, trunk[6].z - 0.01], r: [trunk[6].w * 0.94, trunk[6].up * 0.94, trunk[6].dn * 0.94] },
    ...neck.map(([y, z, w, up, dn]) => ({ p: [0, y, z] as V3, r: [w, up, dn] as [number, number, number] })),
    { p: h(0, 0.014, 0.012), r: [0.078 * hs, 0.07 * hs] },
  ] });
  // the head: a round skull that goes over into the neck, two cushions of whiskers, a short jaw under them
  const wide = 1 + 0.1 * (mz - 1), flat = lion ? 0.9 : 1;
  f.tube({ part: 'head', bones: ['Head'], k: 0.03 * hs, keys: [
    { p: h(0, 0.02, 0.068), r: [0.062 * hs * wide, 0.046 * hs * flat, 0.044 * hs] },
    { p: h(0, 0.028, 0.03), r: [0.083 * hs * wide, 0.064 * hs * flat, 0.06 * hs] },
    { p: h(0, 0.02, -0.02), r: [0.078 * hs, 0.066 * hs] },
  ] });
  const pad = walrus ? 2.05 : lion ? 0.94 : 1, low = walrus ? -0.012 : -0.004;
  f.tube({ part: 'muzzle', bones: ['Head'], k: 0.024 * hs, keys: [
    { p: h(0, 0.008, 0.06), r: [0.048 * hs * wide, 0.032 * hs, 0.034 * hs] },
    { p: h(0, 0.004, m - 0.022), r: [0.034 * hs * (0.6 + 0.4 * pad), 0.025 * hs, 0.022 * hs] },
    { p: h(0, 0.004, m - 0.004), r: [0.02 * hs * (0.6 + 0.4 * pad), 0.017 * hs] },
  ] });
  f.tube({ part: 'muzzle', bones: ['Jaw'], k: 0.018 * hs, keys: [
    { p: h(0, -0.026, 0.03), r: [0.048 * hs * wide, 0.024 * hs] },
    { p: h(0, -0.036, m - 0.045), r: [0.031 * hs * wide, 0.017 * hs] },
    { p: h(0, -0.034, m - 0.02), r: [0.018 * hs * (walrus ? 1.4 : 1), 0.013 * hs] },
  ] });
  f.both(() => {
    f.tube({ part: 'muzzle', bones: ['Head'], k: 0.012 * hs, keys: [
      { p: h(0.021 * (0.4 + 0.6 * pad), low, m - 0.034), r: [0.024 * hs * pad, 0.021 * hs * (0.5 + 0.5 * pad)] },
      { p: h(0.0185 * (0.4 + 0.6 * pad), low - 0.001, m - 0.012 + (walrus ? 0.008 : 0)), r: [0.0225 * hs * pad, 0.0205 * hs * (0.4 + 0.6 * pad)] },
    ] });
    // a cheek under the eye, the brow over it, the hollow it lies in
    f.ball({ part: 'head', bone: 'Head', at: h(0.045 * wide, -0.008, 0.045), r: [0.038 * hs, 0.038 * hs, 0.042 * hs], k: 0.03 * hs });
    const [ex, ey, ez] = EYE(t);
    f.ball({ part: 'head', bone: 'Head', at: h(ex * 0.84, ey + 0.0225, ez - 0.004), r: [0.026 * hs, 0.013 * hs, 0.022 * hs], k: 0.018 * hs, turn: [0, 0, -18] });
    f.dig({ cut: 'socket', at: h(ex + 0.003, ey, ez + 0.004), r: 0.0195 * hs * eyeSize(t), k: 0.01 * hs });
  });
  // a groove between the cushions down from the nose, and the smile
  f.crease([h(0, 0.004, m + 0.014), h(0, -0.012, m + 0.012), h(0, -0.024, m - 0.002)], 0.006 * hs, 0.006 * hs);
  f.mouth(mouthOf(t));
  if (b.nose > 0.05) {
    // the trunk of a bull: it stands out over the mouth and hangs down before it, in rolls
    const n = b.nose;
    f.tube({ part: 'snout', bones: ['Head', 'Snout1', 'Snout2', 'Snout3'], k: 0.022 * hs, keys: [
      { p: h(0, 0.036, 0.06), r: [0.036 * hs, 0.03 * hs] },
      { p: h(0, 0.038 + 0.004 * n, m - 0.022), r: [(0.032 + 0.012 * n) * hs, (0.026 + 0.012 * n) * hs] },
      { p: h(0, 0.022 + 0.006 * n, m + 0.022 * n), r: [(0.03 + 0.015 * n) * hs, (0.026 + 0.014 * n) * hs] },
      { p: h(0, -0.014 * n, m + 0.044 * n), r: [(0.028 + 0.013 * n) * hs, (0.022 + 0.01 * n) * hs] },
      { p: h(0, -0.044 * n, m + 0.05 * n), r: [(0.024 + 0.008 * n) * hs, (0.018 + 0.006 * n) * hs] },
    ] });
    for (const [y, z, d] of [[0.03, -0.03, 0.3], [0.03, 0.01, 0.55], [0.006, 0.05, 0.9]]) f.crease([-1, -0.6, 0, 0.6, 1].map((x) => h(x * 0.05 * n, y * n + 0.03 - 0.02 * x * x * n, m + z * n + 0.03 * d * n * (1 - x * x))), 0.007 * hs, 0.006 * hs, 'snout');
  }
  // the arm comes out of the side low down; from the wrist it is all paddle
  f.both(() => {
    const { root: r, elbow: e, wrist: w, palm: p, tips: q, end: z } = fore, FL = b.flippers;
    f.limb('fore', 0.04, () => {
      f.tube({ part: 'arm', bones: ['LeftFin', 'LeftForearm', 'LeftHand'], k: 0.02, side: [0, 0, 1], keys: F.walks ? [
        { p: [r[0], r[1] - 0.01, r[2]], r: [0.082, 0.05] },
        { p: [e[0] * 0.97, e[1] + 0.03, e[2] + 0.012], r: [walrus ? 0.076 : 0.062, 0.038] },
        { p: [lerp(e[0], w[0], 0.6), lerp(e[1], w[1], 0.6), lerp(e[2], w[2], 0.55)], r: [walrus ? 0.056 : 0.046, 0.027] },
        { p: [w[0], w[1] + 0.004, w[2]], r: [0.042 * FL, 0.021] },
      ] : [
        { p: [r[0] * 1.05, r[1] - 0.05, r[2] - 0.02], r: [0.066, 0.05] },
        { p: [e[0] * 0.98, e[1] - 0.006, e[2] + 0.03], r: [0.056, 0.036] },
        { p: [w[0], w[1] + 0.008, w[2] - 0.004], r: [0.045 * FL, 0.022] },
      ] });
      if (F.walks) {
        const at = (v: number): V3 => (v < 0.45 ? mix3(p, q, v / 0.45) : mix3(q, z, (v - 0.45) / 0.55)), W = walrus ? 1.12 : 1;
        oar(f, { part: 'flipper', bones: ['LeftHand', 'LeftPalm', 'LeftTips'], lead: [0.35, 0, 1], thick: 0.0125, edge: 0.017, at: [{ p: [w[0], w[1] - 0.002, w[2]], w: 0.044 * FL }, { p: at(0.22), w: 0.066 * FL * W }, { p: at(0.6), w: 0.058 * FL * W }, { p: at(0.96), w: 0.032 * FL * W }] });
        // the fingers under the skin
        for (const s of [-0.55, -0.05, 0.4]) f.crease([0.18, 0.5, 0.9].map((v) => { const c = at(v), d = (0.05 - 0.024 * v) * FL * s; return [c[0] + 0.33 * d, 0.03, c[2] + 0.94 * d] as V3; }), 0.007, 0.0045, 'flipper');
      } else {
        const dir = v3(z).sub(v3(p)), L = dir.length(), a = Math.atan2(dir.z, dir.x), end = (deg: number, l: number): V3 => { const c = a + (deg * Math.PI) / 180; return [p[0] + Math.cos(c) * L * l, z[1], p[2] + Math.sin(c) * L * l]; };
        web(f, { part: 'flipper', bones: ['LeftHand', 'LeftPalm', 'LeftTips'], root: [w[0] - 0.03, w[1], w[2] - 0.03], ends: FINGERS.map(([d, l]) => end(d, l)), r: 0.0155 * (0.6 + 0.4 * FL), thick: 0.0125, notch: 0.06 });
      }
    });
    const { wrist: a, palm: s, end: g } = hind;
    f.limb('hind', 0.03, () => {
      const d = v3(g).sub(v3(s)), L = d.length(), u = d.normalize(), top = v3(hind.top ?? [0, 1, 0]), n = top.addScaledVector(u, -top.dot(u)).normalize(), x = new Vector3().crossVectors(n, u), end = (deg: number, l: number): V3 => { const c = (deg * Math.PI) / 180, v = v3(s).addScaledVector(u, Math.cos(c) * L * l).addScaledVector(x, Math.sin(c) * L * l); return [v.x, v.y, v.z]; };
      if (F.walks) {
        f.tube({ part: 'leg', bones: ['LeftStern', 'LeftShin', 'LeftFoot'], k: 0.02, keys: [{ p: hind.root, r: 0.05 }, { p: hind.elbow, r: [0.038, 0.042] }, { p: [a[0], a[1] + 0.008, a[2]], r: [0.034, 0.024] }] });
        web(f, { part: 'flipper', bones: ['LeftFoot', 'LeftSole', 'LeftToes'], root: [a[0], a[1], a[2] - 0.01], ends: [end(-26, 1), end(-13, 0.94), end(0, 0.92), end(13, 0.94), end(26, 1)], r: 0.013, thick: 0.0115, notch: 0.12 });
      } else {
        f.tube({ part: 'leg', bones: ['LeftStern'], k: 0.02, keys: [{ p: [hind.root[0] * 0.8, hind.root[1], hind.root[2] + 0.03], r: 0.032 }, { p: s, r: [0.026, 0.02] }] });
        // the outer toes are the longest: spread, the foot is a crescent
        web(f, { part: 'flipper', bones: ['LeftStern', 'LeftSole', 'LeftToes'], root: hind.root, ends: [end(-34, 1.06), end(-17, 0.93), end(0, 0.86), end(17, 0.93), end(34, 1.08)], r: (i) => (i === 0 || i === 4 ? 0.015 : 0.0125), thick: 0.0115, notch: 0.16 });
      }
    });
  });
  const T1 = k.j('Tail1'), T2 = k.j('Tail2');
  f.tube({ part: 'tail', bones: ['Tail1', 'Tail2'], k: 0.02, keys: [{ p: T1, r: [0.024, 0.018] }, { p: T2, r: [0.016, 0.011] }] });
  // rolls of fat behind the neck, and the hide of an old bull
  const roll = (n: [number, number, number, number, number] | null, tn: Node | null, depth: number) => { const [y, z, w, up] = n ?? [tn!.lift + tn!.dn, tn!.z, tn!.w, tn!.up]; f.crease([-1.05, -0.8, -0.4, 0, 0.4, 0.8, 1.05].map((q) => { const c = q * 1.75, x = Math.sin(c), v = Math.cos(c); return [x * w, y + v * up * 0.86, z - v * up * 0.52] as V3; }), 0.017, depth, null); };
  const fat = 0.003 + 0.004 * b.folds;
  if (b.folds > 0.05 || b.bulk > 0.95) { roll(neck[0], null, fat); roll(neck[1], null, fat * 0.8); if (b.folds > 0.4) { roll(null, trunk[6], fat); roll(null, trunk[5], fat * 0.7); } }
  if (b.folds > 0.5) f.relief((x, y, z) => { const q = z - 0.4 * y; return 0.0075 * b.folds * (Math.pow(furrow(x, y, q, 0.046, 3), 0.5) - 0.7) * smoothstep(trunk[1].z, trunk[3].z, z) * (z > F.head[1] + 0.02 && y > F.head[0] - 0.12 ? 0.25 : 1); }, 0.0075 * b.folds);
}
/** The fingers of a true seal's hand: how far each is turned out of the middle, and how long it is. The first is the longest. */
const FINGERS: [number, number][] = [[31, 1.06], [15, 1.05], [-2, 0.98], [-20, 0.88], [-40, 0.74]];
const mix3 = (a: V3, b: V3, v: number): V3 => [lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v)];
/** Furrows round the body, one about every `gap` along `q`, that wander and run into each other: 0 in one, 1 between two. */
const furrow = (x: number, y: number, q: number, gap: number, seed: number): number => { const v = q / gap + 2.6 * noise(x, y, q * 0.5, gap * 3.4, seed) + 0.9 * noise(x, y, q, gap * 1.1, seed + 1); return Math.abs(v - Math.floor(v) - 0.5) * 2; };
const eyeSize = (t: Traits): number => t.body.eyes * (t.options.build === 'walrus' ? 0.72 : 1);
function mouthOf(t: Traits) {
  const { h, hs } = formOf(t), m = snout(t), w = t.options.build === 'walrus';
  return { corner: h(0, w ? -0.03 : -0.0165, 0.052 - 0.012 * (t.body.muzzle - 1)), tip: h(0, w ? -0.036 : -0.0265, m), open: 8, gap: 0.0055 * hs, sag: (w ? -0.002 : 0.0045) * hs };
}
/** How much of a place is lip, 0 to 1. */
function lips(p: Spot, t: Traits): number {
  const { hs } = formOf(t), m = mouthOf(t), dy = m.tip[1] - m.corner[1], dz = m.tip[2] - m.corner[2], l = Math.hypot(dy, dz), y = p.y - m.corner[1], z = p.z - m.corner[2], f = (y * dy + z * dz) / l, u = clamp(f / (l * 1.6), 0, 1), n = Math.abs((y * dz - z * dy) / l - m.sag * 4 * u * (1 - u)), d = f < 0 ? Math.hypot(f * 0.6, n) - m.gap / 2 : n - m.gap / 2 - f * Math.tan((m.open * Math.PI) / 360);
  return 1 - smoothstep(0.002 * hs, 0.0045 * hs, d);
}

/** How far round the neck a place is, as `Spot.round` has it on a trunk: 90 the nape, -90 the throat, however steeply the neck stands. */
function roundNeck(p: Spot, F: Form): number {
  const a = F.j.Neck1, l: [number, number][] = [[a[1], a[2]], [F.neck[0][0], F.neck[0][1]], [F.neck[1][0], F.neck[1][1]], F.head];
  let best = 9, q = 0;
  for (let i = 0; i < 3; i++) { const [y, z] = l[i], dy = l[i + 1][0] - y, dz = l[i + 1][1] - z, L = Math.hypot(dy, dz), v = clamp(((p.y - y) * dy + (p.z - z) * dz) / (L * L), 0, 1), ey = p.y - y - dy * v, ez = p.z - z - dz * v, d = Math.hypot(ey, ez, p.x); if (d < best) (best = d), (q = Math.atan2((ey * dz - ez * dy) / L, Math.abs(p.x))); }
  return (q * 180) / Math.PI;
}
// ---- its coat --------------------------------------------------------------------------------------------------------------------------------------
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const F = formOf(t), { h, hs, trunk } = F, pat = t.pattern, head = p.part === 'head' || p.part === 'muzzle' || p.part === 'snout', body = p.part === 'trunk' || p.part === 'neck' || p.part === 'arm' || p.part === 'leg', fin = p.part === 'flipper' || p.part === 'tail', n = cloud(p.x, p.y, p.z, 0.08, t.seed) - 0.5, m = snout(t);
  const up = p.part === 'neck' ? roundNeck(p, F) : p.round;
  p.set(c.coat);
  // darker on the back, pale under it, with an edge a brush has left
  const under = p.part === 'leg' ? 0 : body || head ? (1 - edge(up + 70 * n, pat === 'counter' ? 2 : -24, pat === 'counter' ? 10 : 16)) * edge(p.z + 0.1 * n, trunk[1].z - 0.02, 0.03) : 0;
  if (pat !== 'white') p.mix(c.back, 0.75 * edge(up + 80 * n, 38, 18) * (body || p.part === 'head' ? 1 : 0));
  p.mix(c.belly, under);
  if (fin) p.set(c.flipper);
  if (p.part === 'arm') p.mix(c.flipper, edge(p.s + 0.3 * n, 0.72, 0.1));
  if (pat === 'spots' && !fin) {
    // dark spots with a pale ring round them, closer together on the back; small ones on the head
    const s = head ? 0.03 : 0.052, w = s * 0.3, q = cells(p.x + (noise(p.x, p.y, p.z, w, 3) - 0.5) * w, p.y + (noise(p.x, p.y, p.z, w, 5) - 0.5) * w, p.z, s, t.seed, 0.8), r = (0.24 + 0.17 * q.id) * (under > 0.5 ? 0.6 : 1) * (p.round > 30 ? 1.12 : 1);
    if (!head || p.y > h(0, 0.012, 0)[1]) p.mix(c.ring, 0.8 * (1 - edge(q.d, r * 1.62, 0.07))).mix(c.spot, 1 - edge(q.d, r, 0.06));
  }
  if (pat === 'blotches' && !fin) {
    // a cow's are dark on pale and a bull's pale on dark, but no two of them alike
    const v = cloud(p.x, p.y, p.z, 0.055, t.seed + 2), u = cloud(p.x, p.y, p.z, 0.03, t.seed + 9);
    p.mix(c.spot, edge(v, 0.6, 0.03) * (head ? 0.7 : 1)).mix(c.ring, edge(u, 0.69, 0.02) * 0.8);
  }
  if (pat === 'harp') {
    // a black face, and on the back a harp: one bow over the shoulders, that comes down both flanks and runs out at the hips
    const Z = (i: number, u: number) => lerp(trunk[i].z, trunk[i + 1].z, u), R = 0.16, a = Math.max(-20, p.round), line: [number, number][] = [[Z(5, 0.45), 92], [Z(5, 0.1), 62], [Z(4, 0.2), 28], [Z(3, 0.1), 10], [Z(2, 0.2), 14], [Z(1, 0.35), 40]], wide = [0.03, 0.036, 0.05, 0.052, 0.04, 0.012];
    let d = 9;
    for (let i = 0; i + 1 < line.length; i++) { const [z0, a0] = line[i], [z1, a1] = line[i + 1], K = (R * Math.PI) / 180, dz = z1 - z0, da = (a1 - a0) * K, u = clamp(((p.z - z0) * dz + (a - a0) * K * da) / (dz * dz + da * da), 0, 1); d = Math.min(d, Math.hypot(p.z - z0 - dz * u, (a - a0) * K - da * u) - lerp(wide[i], wide[i + 1], u)); }
    if (p.part === 'trunk' || p.part === 'neck') p.mix(c.mark, 1 - edge(d + 0.05 * n, 0, 0.008));
    if (head || p.part === 'neck') p.mix(c.mark, edge(p.z - F.head[1] + 0.62 * Math.min(0, p.y - F.head[0]) - 0.2 * Math.max(0, p.y - F.head[0]) + 0.05 * n, 0.016 * hs, 0.01));
  }
  if (pat === 'counter' && !fin) {
    const q = cells(p.x, p.y, p.z, 0.034, t.seed, 0.9);
    p.mix(under > 0.5 ? c.spot : c.ring, (1 - edge(q.d, 0.16 + 0.12 * q.id, 0.06)) * edge(Math.abs(p.round + 5), 4, 6) * (p.round < 24 ? 0.85 : 0));
  }
  if (pat === 'hide') {
    // furrows, rubbed pale where it folds, and the knobs on the neck of a bull
    const q = p.z - 0.4 * p.y, a = furrow(p.x, p.y, q, 0.046, 3), w = furrow(p.x, p.y, q, 0.021, 8);
    if (!fin) p.mix(c.dark, 0.6 * (1 - edge(a, 0.1, 0.06)) + 0.25 * (1 - edge(w, 0.1, 0.06)) * edge(noise(p.x, p.y, p.z, 0.05, 2), 0.42, 0.1)).mix(c.belly, 0.4 * edge(cloud(p.x, p.y, p.z, 0.07, t.seed + 4), 0.6, 0.05));
  }
  if (pat === 'scars' && (p.part === 'neck' || p.part === 'trunk')) {
    // what the other bulls have written on his neck
    const front = edge(p.z + 0.3 * n, trunk[5].z, 0.05);
    p.mix(c.mark, front * 0.75 * edge(noise(p.x, p.y, p.z, 0.045, 5), 0.52, 0.12) * (p.round < 50 ? 1 : 0.4));
    const l = noise(p.x * 2.2 + p.y * 1.4, p.y * 0.35, p.z * 0.35 + p.y * 0.8, 0.02, t.seed + 8);
    p.mix(c.ring, front * (1 - edge(Math.abs(l - 0.5), 0.035, 0.02)) * edge(noise(p.x, p.y, p.z, 0.06, 6), 0.5, 0.1) * 0.8);
  }
  if (pat === 'mane' && (p.part === 'neck' || p.part === 'trunk' || p.part === 'head')) p.mix(c.dark, 0.7 * edge(p.z + 0.2 * p.y + 0.14 * n, trunk[5].z + 0.02, 0.05) * edge(up, -58, 20)).mix(c.ring, 0.5 * edge(noise(p.x, p.y, p.z, 0.012, 4), 0.72, 0.05));
  if (head) {
    // the cushions the whiskers grow on, the lips, a tear under the eye
    const q = h(0, -0.004, m - 0.008), d = Math.hypot(p.x * 0.8, (p.y - q[1]) * 1.05, (p.z - q[2]) * 0.8) / hs;
    if (pat !== 'harp') p.mix(c.pad, (1 - edge(d + 0.05 * n, 0.036, 0.008)) * (p.part === 'snout' ? 0 : 0.9));
    if (p.part !== 'snout' || p.y < q[1]) for (const [i, y] of [[0, 0.004], [1, -0.004], [2, -0.012], [3, 0.0], [4, -0.009]] as const) { const e = h(0.021 + 0.0075 * (i % 3) + 0.003 * (i > 2 ? 1 : 0), y, m - 0.002 - 0.0085 * i); p.mix(c.nose, 0.55 * (1 - edge(Math.hypot(Math.abs(p.x) - e[0], p.y - e[1], (p.z - e[2]) * 0.8) / hs, 0.0026, 0.0014))); }
    if (p.part === 'muzzle') p.mix(c.mouth, p.on ? 0 : 0.85 * lips(p, t));
    if (p.part === 'snout') p.mix(c.dark, 0.45 * (1 - edge(Math.abs(noise(p.x * 0.3, p.y, p.z, 0.02, 2) - 0.5), 0.06, 0.05)));
  }
  if (fin) {
    // lines between the toes, and the skin paler towards the end of the web
    p.mix(c.dark, 0.35 * edge(noise(p.x, p.y, p.z, 0.025, t.seed), 0.6, 0.06));
  }
  if (p.on === 'lid') p.set(pat === 'harp' ? c.mark : c.coat).mix(c.dark, pat === 'white' ? 0.16 : 0.45);
  if (p.on === 'earIn') p.set(c.mouth);
  if (p.on === 'lock') p.tone(0.93 + 0.14 * noise(p.x, p.y, p.z, 0.012, 5));
}

// ---- eyes, whiskers, claws, tusks, fluff -----------------------------------------------------------------------------------------------------------
function parts(k: Kit): void {
  const t = k.traits, F = formOf(t), { h, hs, fore } = F, b = t.body, m = snout(t), build = t.options.build, head = k.on('Head'), wl = b.whiskers;
  k.eye({ at: h(...EYE(t)), r: 0.0205 * hs * eyeSize(t), dir: build === 'walrus' ? [0.8, 0.12, 0.8] : [0.62, 0.16, 1], iris: 0.98, pupil: 0.72, lid: build === 'walrus' ? 24 : 6, slant: 12, glint: 0.3, rim: 0.2 });
  // the nose: a dark heart between the cushions; its slits shut by themselves under water
  const [nx, ny, nz] = nostril(t), big = b.nose > 0.05, nb = big ? 'Snout3' : 'Head', s = k.on(nb);
  if (!big) k.bead('nose', h(0, 0.012, m + 0.0065), [0.0165 * hs, 0.0125 * hs, 0.0125 * hs], s, { rows: 8, cols: 14, warp: (p) => { if (p.y < 0) p.x *= 1 - 0.55 * p.y * p.y; p.z *= 1 - 0.2 * p.y; } });
  k.sides((g, side) => k.bead('nostril', [nx * g, ny, nz], [0.0032 * hs, 0.0072 * hs, 0.0034 * hs], k.on(side + 'Nostril'), { rows: 5, cols: 8, turn: big ? [70, 0, 20 * g] : [-20, 0, -34 * g] }));
  // the whiskers: rows of them, stiff and bent down, thick as quills on a walrus; and two over each eye
  const walrus = build === 'walrus', rows = walrus ? 4 : 3, each = walrus ? 8 : 5;
  k.sides((g) => {
    for (let r = 0; r < rows; r++) for (let i = 0; i < each; i++) {
      const u = i / (each - 1), from = k.flesh.onto(walrus ? h(g * (0.012 + 0.042 * u), 0.008 - 0.013 * r, m + 0.012 - 0.03 * u * u) : h(g * (0.02 + 0.017 * u), 0.004 - 0.0085 * r, m + 0.004 - 0.034 * u)), d = new Vector3(g * (walrus ? 0.35 + 0.7 * u : 0.9), walrus ? -0.75 - 0.1 * r : 0.08 - 0.2 * r, walrus ? 0.7 - 0.6 * u : 0.42 - 0.75 * u).normalize(), l = (walrus ? 0.036 + 0.02 * u : 0.05 + 0.022 * Math.sin((u + 0.2) * 2.4)) * hs * wl;
      const a = from.p.clone().addScaledVector(from.n, -0.002), e = a.clone().addScaledVector(d, l).add(new Vector3(0, -l * (walrus ? 0.18 : 0.22), 0));
      k.spike('whisker', [a, a.clone().addScaledVector(d, l * 0.55), e], (walrus ? 0.0024 : 0.0013) * hs, head, { steps: 4, cols: 4, tip: 0.25 });
    }
    if (!walrus) for (const [x, y] of [[0.034, 0.064], [0.042, 0.066], [0.05, 0.063]]) { const q = k.flesh.onto(h(g * x, y, 0.072)), d = new Vector3(g * 0.35, 0.9, 0.55).normalize(); k.spike('whisker', [q.p, q.p.clone().addScaledVector(d, 0.02 * hs * wl), q.p.clone().addScaledVector(d, 0.034 * hs * wl).add(new Vector3(0, 0, -0.006 * hs))], 0.0011 * hs, head, { steps: 4, cols: 4, tip: 0.25 }); }
  });
  if (b.tusks > 0.02) k.sides((g) => { const l = 0.17 * b.tusks, a = h(g * 0.0265, -0.02, m - 0.012); k.spike('tusk', [a, [a[0] + g * 0.004 * hs, a[1] - 0.45 * l * hs, a[2] + 0.004 * hs], [a[0] - g * 0.004 * hs, a[1] - l * hs, a[2] - 0.022 * hs]], 0.0165 * hs * (0.7 + 0.3 * b.tusks), head, { tip: 0.2, cols: 10, steps: 9, flat: 1 }); });
  // teeth, for a leopard seal's grin and a sea lion's bark
  if (!walrus) {
    const big_ = b.muzzle > 1.6 ? 1.45 : 1, w = 0.024 * (1 + 0.1 * (b.muzzle - 1));
    k.teeth([h(w * 0.55, -0.0175, m - 0.012), h(w * 0.95, -0.0165, m - 0.035), h(w * 1.25, -0.0155, m - 0.06)], 6, (f) => hs * big_ * (f > 0.1 && f < 0.3 ? 0.0125 : 0.0055), [0, -1, 0], 'Head');
    k.teeth([h(w * 0.45, -0.034, m - 0.018), h(w * 0.85, -0.033, m - 0.04), h(w * 1.1, -0.031, m - 0.062)], 6, (f) => hs * big_ * (f > 0.1 && f < 0.3 ? 0.0115 : 0.005), [0, 1, 0], 'Jaw');
  }
  k.cord('tongue', [h(0, -0.029, 0.055), h(0, -0.029, m - 0.05), h(0, -0.032, m - 0.022)], [0.006 * hs, 0.018 * hs], k.chain(['Jaw', 'Tongue']));
  if (build === 'sealion') k.ear({ line: [h(0.074, 0.03, 0.01), h(0.092, 0.024, -0.008), h(0.098, 0.008, -0.026)], face: [0.4, -0.5, 0.75], wide: 0.0095 * hs, cup: 0.75, thick: 0.004 });
  // claws: a true seal has five good ones on each hand; a sea lion three little nails on its feet
  if (!F.walks) {
    const dir = v3(fore.end).sub(v3(fore.palm)), L = dir.length(), a = Math.atan2(dir.z, dir.x);
    k.sides((g, side) => { for (const [deg, l] of FINGERS) { const c = a + (deg * Math.PI) / 180, d = new Vector3(Math.cos(c) * g, 0, Math.sin(c)), p = new Vector3(fore.palm[0] * g, fore.end[1] + 0.008, fore.palm[2]).addScaledVector(new Vector3(d.x, 0, d.z), L * l - 0.004); k.spike('claw', [p, p.clone().addScaledVector(d, 0.014).add(new Vector3(0, 0.002, 0)), p.clone().addScaledVector(d, 0.027).add(new Vector3(0, -0.01, 0))], 0.0055, k.on(side + 'Tips'), { steps: 4, cols: 6 }); } });
  }
  if (b.fluff > 0.05) fluff(k, b.fluff);
  const top = k.flesh.hit(h(0, 0.02, 0.02), [0, 1, 0]);
  if (top) k.anchor('hat', { bone: 'Head', at: top, up: [0, 1, -0.05], r: 0.074 * hs });
  k.anchor('mouth', { bone: 'Head', at: h(0, -0.022, m - 0.016), r: 0.024 * hs });
  const g = along(k, 3.3);
  k.anchor('girth', { bone: 'Body', at: g.c, up: [0, g.z.z, -g.z.y], ahead: g.z, r: (k.flesh.hit(g.c, [1, 0, 0], 2, true) ?? g.c).x });
  k.anchor('nose', { bone: nb, at: [0, ny, nz + 0.003], up: [0, 0.35, 1], ahead: [0, 0, 1], r: 0.02 * hs });
  const [a, z] = F.neck.map(([y, q]) => new Vector3(0, y, q)), na = z.clone().sub(a).normalize().lerp(new Vector3(0, 0.35, 1).normalize(), 0.35).normalize(), mid = a.clone().lerp(z, 0.55), ring = k.ring(mid, na, 16), nc = ring.reduce((v, q) => v.add(q.p), new Vector3()).multiplyScalar(1 / 16).setX(0);
  k.anchor('neck', { bone: 'Neck3', at: nc, up: [0, na.z, -na.y], ahead: na, r: ring.reduce((v, q) => v + q.p.distanceTo(nc), 0) / 16 });
}
/** A pup's first coat, a fur seal's cape. */
function fluff(k: Kit, much: number): void {
  const t = k.traits, F = formOf(t), hs = F.hs, cape = t.pattern === 'mane', z0 = F.trunk[4].z;
  if (cape) k.shag((q) => (q.part === 'neck' || (q.part === 'trunk' && q.z > z0 + 0.05) ? (q.n.y < -0.5 ? 0 : 0.85) : 0), { len: 0.05 * much, wide: 0.012, thick: 0.35, gap: 0.021, rise: 0.12, belly: 0.4, points: 4, droop: 0.1 });
  else {
    k.shag((q) => (q.part === 'trunk' || q.part === 'neck' ? (q.n.y < -0.72 ? 0 : 0.9) : 0), { len: 0.04 * much, wide: 0.0125, thick: 0.4, gap: 0.026, rise: 0.22, belly: 0.4, points: 4, droop: 0.12 });
    k.shag((q) => (q.part === 'head' && q.z < F.head[1] + 0.045 * hs ? 0.9 : 0), { len: 0.026 * hs * much, wide: 0.0085 * hs, thick: 0.4, gap: 0.019 * hs, rise: 0.2, belly: 0.4, points: 4, seed: 3 });
  }
}

// ---- how it moves -----------------------------------------------------------------------------------------------------------------------------------
type A = ClipContext;
const walks = (a: A): boolean => a.options.build !== 'seal';
/** How big a move is for its weight: a walrus and a fat bull do everything a little less. */
const light = (a: A): number => (a.options.build === 'walrus' ? 0.62 : clamp(1.25 - 0.45 * Math.max(0, a.body.bulk - 0.7), 0.75, 1));
/** On land it lies with whatever is lowest. The nostrils open and shut with the breath. */
function ashore(p: APose, a: A, at = 0, much = 1): void {
  p.lie = 1;
  p.sink = 0.012 * unit(a);
  breath(p, at, much);
  nose(p, 0.35 + 0.65 * smoothstep(-0.2, 0.9, Math.sin(at * TAU + 0.6)));
}
/** The nostrils open, 0 to 1. */
const nose = (p: APose, open: number): void => { for (const s of ['Left', 'Right']) p.scales.set(s + 'Nostril', [lerp(0.3, 1.15, open), 1, 1]); };
/** The trunk of an old bull blown up, `k` of the way, and swung. */
function trumpet(p: APose, k: number, up = 0): void {
  if (!p.skel.has('Snout1')) return;
  const s = 1 + 0.2 * k;
  p.scales.set('Snout1', [s, s, s]);
  p.turn('Snout1', -14 * k - up).turn('Snout2', -10 * k - up).turn('Snout3', 8 * k - up);
}
/** The breast lifted off the ground and the neck straight up, `k` of the way. */
function rise(p: APose, a: A, k: number): void {
  if (walks(a)) line(p, { body: a.options.build === 'walrus' ? 30 : 42, chest: a.options.build === 'walrus' ? 36 : 54, neck: a.options.build === 'walrus' ? [58, 64, 66] : [80, 86, 82] }, k);
  else line(p, { body: 13, chest: 40, neck: [60, 72, 72], loin: 0, rump: -1, hips: 6 }, k), put(p, a, 'F', { ahead: -0.012, out: -0.01 }, k);
}
/** Flat on its belly, `k` of the way, the chin on the ground. */
function flat(p: APose, a: A, k: number, chin = 1): void {
  if (walks(a)) {
    line(p, { body: 5, chest: 6, neck: lerp3([26, 40, 34], [-8, -26, -26], chin), loin: -4, rump: -2, hips: -2 }, k);
    put(p, a, 'F', { out: 0.14, ahead: -0.02, toe: 34 }, k);
  } else line(p, { body: 0, chest: 1, neck: lerp3([26, 40, 40], [-10, -36, -34], chin), loin: 1, rump: 0, hips: -4 }, k), put(p, a, 'F', { out: 0.02, ahead: 0.005, toe: 8 }, k);
}
const lerp3 = (x: number[], y: number[], k: number): number[] => x.map((v, i) => lerp(v, y[i], k));
/** Both ends in the air, `k` of the way: how a seal keeps its feet dry. */
function banana(p: APose, a: A, k: number, more = 0): void {
  line(p, { body: 3, chest: 20 + 4 * more, neck: [40 + 6 * more, 54 + 6 * more, 58 + 6 * more], loin: 5, rump: 20 + 4 * more, hips: 38 + 8 * more }, k);
  put(p, a, 'F', { out: walks(a) ? 0.13 : 0.02, toe: walks(a) ? 30 : 10 }, k);
}
/** The hind feet: `up` degrees over the way the body goes, spread and turned; both, or one. In the water they are held sole to sole, a fan that stands. */
function fan(p: APose, k: number, o: { up?: number; left?: number; open?: number; soles?: number } = {}, side: 'L' | 'R' | '' = ''): void {
  if (!side) return fan(p, k, o, 'L'), fan(p, k, o, 'R');
  const g = side === 'L' ? 1 : -1, u = ((o.up ?? 0) * Math.PI) / 180, y = ((o.open ?? 12) * Math.PI) / 180 + (g * (o.left ?? 0) * Math.PI) / 180, s = o.soles ?? 1, d: V3 = [Math.sin(y) * Math.cos(u), Math.sin(u), -Math.cos(y) * Math.cos(u)];
  aim(p, 'H', side, { arm: [d[0] * 0.5 + 0.15, d[1], d[2]], blade: d, face: [s, 1.02 - s, 0.25 * (1 - s)], flat: true }, k);
}
/** In the water, which is y = 0: all of it straight, its middle `y` (its own units) over the surface, `up` degrees nose up; the hands laid on its sides. */
function afloat(p: APose, a: A, y: number, up = 0, neck: number | number[] = [6, 10, 10]): void {
  p.through = true;
  line(p, { body: up, chest: up + 1, neck: Array.isArray(neck) ? neck.map((v) => v + up) : neck + up, loin: -up, rump: -up, hips: -up });
  p.y += (y - p.skel.at[0].y) / a.L;
  nose(p, 0);
}
const TUCKED: Aim & { arm: V3; blade: V3; face: V3 } = { arm: [0.5, -0.62, -0.6], blade: [0.22, -0.3, -1], face: [1, 0.45, 0], flat: true };
const tucked = (p: APose, k = 1, side: 'L' | 'R' | '' = ''): void => aim(p, 'F', side, TUCKED, k);
/** A hand on its way from its side to somewhere: what it is rolled over is not to be stabbed into the ground. */
const drawn = (o: typeof TUCKED, k: number): Aim => ({ ...o, arm: mix3(TUCKED.arm, o.arm, k), blade: mix3(TUCKED.blade, o.blade, k), face: mix3(TUCKED.face, o.face, k) });
/** A stroke that runs down the hind part from side to side and ends in the fan: how a true seal swims. */
function scull(p: APose, at: number, much = 1): void {
  const s = (d: number) => much * wave(at - d);
  p.turn('Chest', 0, 3 * s(0.45)).turn('Loin', 0, -5 * s(0.1)).turn('Rump', 0, -10 * s(0.2)).turn('Hips', 0, -15 * s(0.3));
  p.neck({ left: 5 * s(0.5) });
  // (the foot that pushes is spread, the other shut and laid behind it)
  for (const [side, g] of [['L', 1], ['R', -1]] as const) fan(p, 1, { left: 30 * s(0.42), open: 7 + 7 * Math.max(0, g * s(0.36)) }, side), p.turn((g > 0 ? 'Left' : 'Right') + 'Toes', 0, -24 * s(0.52));
}
/** One beat of the long arms at `v`: up and ahead edge on, down and back with the palm: how a sea lion flies. */
function row(p: APose, v: number, much = 1, side: 'L' | 'R' | '' = ''): void {
  const down = 0.5 - 0.5 * Math.cos(TAU * v), lag = wave(v), y = lerp(0.42, -0.95, lerp(0.5, down, much)), z = lerp(0.25, -0.75, lerp(0.5, down, much)) - 0.12 * lag;
  aim(p, 'F', side, { arm: [1, y, z], blade: [1, y + 0.32 * lag * much, z - 0.4], face: [0.55 * down, 1, -0.5 + 0.9 * lag * much], curl: -16 * lag * much, flat: true }, 1);
}
/** Swimming as its build does, `at` rounds of its stroke. */
function stroke(p: APose, a: A, at: number, much = 1): void {
  if (walks(a) && a.options.build === 'sealion') {
    row(p, at, much);
    fan(p, 1, { soles: 0.25, up: 6 * wave(at - 0.4), open: 9 });
    ripple(p, (x) => 4 * much * wave(at + 0.1 + 0.35 * x));
  } else tucked(p), scull(p, at, much);
}
/** Haul after haul on its belly: a wave that begins at the tail, lifts all of it along its length and throws the breast ahead, where the hands catch it. */
function haul(p: APose, a: A, u: number, much: number): void {
  const k = much * light(a), hump = (x: number) => 11 * k * wave(u + 0.34 - 0.62 * x) * (0.75 + 0.45 * x);
  line(p, { chest: 12, neck: [38, 50, 50], hips: 4 }, 0.8);
  ripple(p, hump);
  p.z += 0.035 * k * wave(u - 0.3) * unit(a);
  p.neck({ up: 9 * k * wave(u - 0.42) });
  for (const s of ['L', 'R'] as const) curl(p, 'H', s, 14 * k * wave(u + 0.2 + (s === 'L' ? 0 : 0.06)));
  aim(p, 'H', '', { blade: [0.42, 0.62, -0.8], face: [-0.5, 1, 0.5] }, 0.5 + 0.35 * wave(u + 0.25));
}
/** The walk of a sea lion: hand after hand, the head swinging out over the one that carries, the hips following in short hops. */
function swagger(p: APose, a: A, u: number, much: number): void {
  const k = much * light(a), s = wave(u - 0.02), c = Math.cos(TAU * u);
  p.lie = 0;
  p.y += (0.012 + 0.008 * wave(u * 2 + 0.1)) * unit(a);
  p.x += 0.022 * k * s * unit(a);
  p.roll -= 5 * k * s;
  p.turn('Body', 0, 6 * k * c).turn('Chest', 0, -5 * k * c);
  p.turn('Loin', 0, 5 * k * c).turn('Rump', 0, 7 * k * wave(u + 0.16)).turn('Hips', 0, 8 * k * wave(u + 0.08));
  line(p, { neck: [66, 72, 72] }, 0.7);
  p.neck({ left: 17 * k * wave(u + 0.02), up: 4 * wave(u * 2) });
}
const HANDS = { FL: 0, FR: 0.05, HL: 0.5, HR: 0.55 }, STEPS = { FL: 0.02, FR: 0.52, HL: 0.36, HR: 0.86 };
const gait = (a: A, name: string): Gait => ({ ...a.gaits[name], beats: walks(a) && name !== 'gallop' ? STEPS : HANDS, lift: walks(a) ? [0.3, 0.12] : [0.24, 0.2] });

const LOOK = (t: number, keysAt: [number, number][]): number => keys(t, keysAt);
/** The bark of a sea lion, the drum of a bull, the moan of the rest: how far the mouth is open at `t`, and how it is thrown. */
const barks = [0.22, 0.62, 1.0, 1.36, 1.72];

const CLIPS: Record<string, AnimalClip | null> = {
  // (it has its own `Attack`: what fights on legs does not go on a belly)
  ...none('Trot', 'Canter', 'Jump', 'EatStart', 'EatEnd', 'Drink', 'BiteReady', 'BiteHold', 'BiteStrike', 'LungeReady', 'LungeHold', 'LungeStrike', 'Guard', 'SpringBack', 'Dazed', 'Stagger', 'KnockedDown', 'Held', 'DieRunning'),
  Idle: clip('Lie about', 'stand', 6, true, (p, t, u, a) => {
    ashore(p, a, u * 2);
    const l = LOOK(t, [[0, 0], [1.1, 14], [2.4, 11], [3.3, -16], [4.7, -12], [6, 0]]);
    p.neck({ left: l * 0.6, up: 2.5 * wave(u + 0.2) });
    p.spine({ left: l * 0.18 });
    // (never quite still: a hind foot spreads its toes, the skin of the neck settles)
    fan(p, 0.7 * hold(t, 3.5, 3.9, 4.5, 5), { up: 26, open: 30, soles: 0.4 }, 'L');
    curl(p, 'H', 'R', 10 * hold(t, 1.6, 1.9, 2.3, 2.7));
    p.ears({ back: 14 * hold(t, 2.4, 2.5, 2.7, 2.9) }, 'L');
    trumpet(p, 0.15 * wave(u * 2));
    gaze(p, { left: l * 1.5, up: 3 + 2 * wave(u * 2 + 0.1), tilt: l * 0.25 });
    p.blink(Math.max(blinks(t, 0.8, 3.2, 3.45, 5.3)));
  }),
  LookAround: clip('Look about', 'stand', 7, true, (p, t, u, a) => {
    ashore(p, a, u * 3);
    const l = LOOK(t, [[0, 0], [0.6, 0], [1.3, 52], [2.7, 48], [3.6, -36], [5, -55], [6, 0], [7, 0]]), k = hold(t, 0.3, 1, 5.6, 6.6);
    rise(p, a, 0.6 * k);
    p.neck({ left: l * 0.75 });
    p.spine({ left: l * 0.3 });
    gaze(p, { left: l * 1.35, up: 5 * k + 3 * wave(u * 3), tilt: -l * 0.12 });
    p.look(l * 0.16 * hold(t, 0.5, 0.8, 1.2, 1.7));
    p.blink(blinks(t, 0.7, 3.1, 5.5));
  }),
  Alert: clip('Put its head up', 'stand', 4, true, (p, t, u, a) => {
    ashore(p, a, u * 4, 0.6);
    const n = hold(t, 0, 0.3, 3.6, 4) * 0.12;
    rise(p, a, 1 + n);
    nose(p, 0.6 + 0.4 * wave(u * 4));
    const d = LOOK(t, [[0, 0], [1.2, 0], [1.4, 22], [2.3, 22], [2.5, -8], [3.5, -8], [4, 0]]);
    p.neck({ left: d * 0.5 });
    gaze(p, { left: d, up: 4 + 3 * hold(t, 2.4, 2.6, 3.3, 3.7) });
    p.ears({ back: -20 });
    fan(p, 0.55, { up: 14, open: 8, soles: 0.8 });
    p.blink(blinks(t, 2.42));
  }),

  Walk: clip('Haul itself along', 'move', 'walk', true, (p, _t, u, a) => {
    ashore(p, a, u, 0);
    if (walks(a)) swagger(p, a, u, 1);
    else haul(p, a, u, 1);
    stride(p, gait(a, 'walk'), u);
    gaze(p, walks(a) ? { up: 5 * wave(u * 2 + 0.3), left: 9 * wave(u - 0.06), tilt: -7 * wave(u) } : { up: 4 + 7 * wave(u - 0.5), tilt: 2 * wave(u) }, 0.9);
    p.blink(0.3 * hold(u, 0.45, 0.55, 0.6, 0.75));
  }),
  Run: clip('Hurry', 'move', 'gallop', true, (p, _t, u, a) => {
    ashore(p, a, u, 0);
    if (walks(a)) {
      // both hands, then both feet, and the back bent and stretched between them
      const k = light(a);
      p.lie = 0;
      line(p, { body: 30, chest: 34, neck: [50, 58, 56] }, 0.6);
      ripple(p, (x) => 13 * k * wave(u + 0.02 - 0.42 * x));
      p.y += (0.012 + 0.032 * k * wave(u - 0.3)) * unit(a);
      p.neck({ up: 10 * k * wave(u - 0.36) });
    } else haul(p, a, u, 1.2), (p.y -= 0.004 * unit(a));
    stride(p, gait(a, 'gallop'), u);
    gaze(p, { up: 3 + 8 * wave(u - 0.46), left: 4 * wave(u) }, 0.85);
    p.jaw(9 + 5 * wave(u - 0.3));
    p.ears({ back: 20 });
  }),
  WalkBack: clip('Shuffle backward', 'move', 'walk', true, (p, _t, u, a) => {
    ashore(p, a, u, 0);
    if (walks(a)) swagger(p, a, 1 - u, 0.55);
    else haul(p, a, 1 - u, 0.6);
    stride(p, gait(a, 'walk'), 1 - u, { much: 0.55 });
    gaze(p, { up: 8, left: 6 * wave(u) }, 0.9);
  }, { speed: -0.55 }),
  TurnLeft: clip('Turn on the spot, left', 'move', 'walk', true, (p, _t, u, a) => pivot(p, a, u, 1)),
  TurnRight: clip('Turn on the spot, right', 'move', 'walk', true, (p, _t, u, a) => pivot(p, a, u, -1)),
  Sneak: clip('Creep up on something', 'move', 'stalk', true, (p, _t, u, a) => {
    ashore(p, a, u, 0.4);
    flat(p, a, 0.8, 0.6);
    ripple(p, (x) => 3.5 * wave(u - 0.6 * x));
    p.spine({ left: 5 * wave(u) });
    stride(p, { ...gait(a, 'stalk'), beats: STEPS }, u);
    fan(p, 0.8, { up: 3, soles: 0.7 });
    gaze(p, { up: 5, left: 4 * wave(u + 0.2) });
  }),

  SitDown: clip('Sit up', 'rest', 1.1, false, (p, t, _u, a) => {
    ashore(p, a, t);
    rise(p, a, keys(t, [[0, 0], [0.16, -0.12], [0.75, 1.08], [1.1, 1]]));
    gaze(p, { up: 6 * hold(t, 0.1, 0.5, 0.6, 1) }, ramp(t, 0, 0.4));
  }, { into: 'Sit' }),
  Sit: clip('Sit with its breast up', 'rest', 5, true, (p, t, u, a) => {
    ashore(p, a, u * 2);
    rise(p, a, 1);
    const l = 14 * wave(u);
    p.neck({ left: l });
    gaze(p, { left: l * 1.4, tilt: 9 * wave(u + 0.3) * hold(t, 0, 1.2, 4, 5) });
    fan(p, 0.5 * hold(t, 2, 2.3, 3, 3.5), { up: 20, open: 28, soles: 0.4 }, 'R');
    p.ears({ back: 12 * hold(t, 2, 2.1, 2.4, 2.6) }, 'R');
    p.blink(blinks(t, 0.8, 2.6, 4.1));
  }),
  StandUp: clip('Let its breast down', 'rest', 0.9, false, (p, t, _u, a) => {
    ashore(p, a, t);
    rise(p, a, keys(t, [[0, 1], [0.55, -0.07], [0.9, 0]]));
    gaze(p, {}, 1 - ramp(t, 0.4, 0.9));
  }, { into: 'Idle' }),
  LieDown: clip('Lie down', 'rest', 1.7, false, (p, t, _u, a) => {
    ashore(p, a, t * 0.6);
    const k = keys(t, [[0, 0], [0.85, 1.03], [1.05, 0.98], [1.7, 1]]);
    flat(p, a, k, 0.15 * k);
    // (all that fat goes on for a moment when the rest has stopped)
    ripple(p, (x) => 4 * ring(t - 0.8 - 0.12 * (1 - x), 2.6, 0.8) * light(a));
    gaze(p, { up: -4 * hold(t, 0.3, 0.8, 0.9, 1.4) }, 0.8 * ramp(t, 0, 0.5));
    p.blink(hold(t, 0.6, 0.85, 1, 1.3));
  }, { into: 'Lie' }),
  Lie: clip('Lie', 'rest', 6, true, (p, t, u, a) => {
    ashore(p, a, u * 2, 1.2);
    flat(p, a, 1, 0.15);
    const l = 13 * wave(u);
    p.neck({ left: l });
    ripple(p, () => 0);
    gaze(p, { left: l * 1.5, up: 2 * wave(u * 2), tilt: 5 * wave(u + 0.2) }, 0.8);
    fan(p, 0.6 * hold(t, 1, 1.4, 2.6, 3.2), { up: 18, open: 26, soles: 0.6 });
    p.ears({ back: 14 * hold(t, 4, 4.1, 4.3, 4.6) }, 'R');
    p.blink(Math.max(0.2, blinks(t, 0.7, 2.9, 4.8)));
  }),
  FallAsleep: clip('Fall asleep', 'rest', 2.8, false, (p, t, _u, a) => {
    ashore(p, a, t / 2.8, 1.4);
    // the head sinks, comes up once more, and goes down for good
    const k = keys(t, [[0, 0.15], [0.9, 0.62], [1.3, 0.4], [2.4, 1.04], [2.8, 1]]);
    flat(p, a, 1, k);
    gaze(p, { up: -3 * k, tilt: 6 * k, left: 8 * k }, 0.8);
    p.blink(keys(t, [[0, 0.2], [0.8, 0.8], [1.2, 0.35], [2, 1]]));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep', 'rest', 6, true, (p, t, u, a) => {
    ashore(p, a, u, 2.4);
    flat(p, a, 1, 1);
    // one breath, and then for a long while none
    nose(p, 0.05 + 1.1 * hold(t, 1, 1.3, 2, 2.5));
    p.neck({ up: 4 * hold(t, 1, 1.5, 1.8, 2.6) });
    trumpet(p, 0.8 * hold(t, 1.2, 1.7, 1.9, 2.6));
    gaze(p, { up: -3 + 3 * hold(t, 1, 1.5, 1.8, 2.6), tilt: 6, left: 8 }, 0.8);
    put(p, a, 'FL', { up: 0.014, toe: 14 }, hold(t, 4, 4.15, 4.3, 4.5));
    curl(p, 'H', 'L', 12 * hold(t, 4.3, 4.45, 4.6, 4.9));
    p.blink(1);
  }),
  GetUp: clip('Get up', 'rest', 1.5, false, (p, t, _u, a) => {
    ashore(p, a, t * 0.7);
    flat(p, a, keys(t, [[0, 1], [0.3, 1.02], [1, -0.06], [1.5, 0]]), 0.15);
    ripple(p, (x) => 5 * hold(t, 0.1, 0.45, 0.5, 1.1) * (x - 0.4));
    gaze(p, { up: 6 * hold(t, 0.2, 0.6, 0.7, 1.2) }, 0.8 * (1 - ramp(t, 0.9, 1.5)));
    p.blink(1 - ramp(t, 0, 0.3) + blinks(t, 0.9));
  }, { into: 'Idle' }),

  Eat: clip('Swallow a fish', 'eat', 3.8, true, (p, t, u, a) => {
    ashore(p, a, u * 2, 0.6);
    // down for it, two bites to turn it round, the head thrown up, and it goes down in one piece
    const d = hold(t, 0.1, 0.6, 0.95, 1.4), g = hold(t, 1.5, 1.95, 2.7, 3.4);
    stoop(p, a, d);
    rise(p, a, 0.55 * g);
    p.neck({ up: 6 * g * wave(t * 2.6) * hold(t, 1.9, 2.1, 2.5, 2.8) });
    gaze(p, { up: -30 * d + 52 * g, left: 12 * hold(t, 0.9, 1.1, 1.2, 1.5) * wave(t * 3) }, Math.max(d, g, 0.3));
    p.jaw(26 * hold(t, 0.35, 0.55, 0.62, 0.76) + 13 * hold(t, 1.0, 1.1, 1.14, 1.26) + 13 * hold(t, 1.36, 1.46, 1.5, 1.62) + 17 * hold(t, 1.8, 1.95, 2.1, 2.35));
    p.blink(Math.max(0.9 * hold(t, 2.05, 2.2, 2.6, 2.9), blinks(t, 0.5, 3.4)));
  }, { marks: { bite: 0.65 } }),
  Sniff: clip('Nose about', 'eat', 3, true, (p, t, u, a) => {
    ashore(p, a, u * 3, 0.5);
    stoop(p, a, 0.9);
    p.neck({ left: 17 * wave(u) });
    p.spine({ left: 6 * wave(u) });
    nose(p, 0.55 + 0.5 * wave(t * 4));
    gaze(p, { up: -20 + 3 * wave(t * 4), left: 24 * wave(u + 0.05) });
    p.jaw(1.5 + 1.5 * wave(t * 2));
    p.blink(blinks(t, 1.8));
  }),

  Call: clip('Call', 'voice', 2.4, false, (p, t, _u, a) => {
    ashore(p, a, t * 0.5, 0.5);
    const k = hold(t, 0, 0.3, 1.9, 2.35);
    if (a.options.build === 'sealion') {
      // five barks, each thrown from the breast up
      const b = barks.reduce((s, x) => s + hold(t, x - 0.1, x, x + 0.06, x + 0.22), 0);
      rise(p, a, 0.9 * k);
      p.neck({ up: 8 * b });
      p.spine({ arch: -4 * b });
      put(p, a, 'FL', { up: 0.02, toe: 6 }, b * k);
      gaze(p, { up: 14 * k + 17 * b, left: 5 * wave(t * 0.6) * k }, k);
      p.jaw(30 * b);
      p.blink(0.6 * b);
    } else if (a.body.nose > 0.05) {
      // the nose blown up and laid in the mouth, the head back, and a drum that is heard a mile away
      const b = 0.5 + 0.5 * wave(t * 5), roar = hold(t, 0.6, 0.8, 1.7, 2);
      rise(p, a, 1.25 * k);
      trumpet(p, 1.5 * k + 0.35 * roar * b, -8 * roar);
      gaze(p, { up: 34 * roar + 10 * k + 3 * roar * b, tilt: 4 * roar * wave(t * 1.2) }, k);
      p.jaw(34 * roar - 7 * roar * b);
      p.blink(0.5 * roar);
    } else {
      const roar = hold(t, 0.45, 0.8, 1.45, 1.9), w = a.options.build === 'walrus';
      rise(p, a, 0.7 * k);
      p.neck({ up: 8 * roar });
      gaze(p, { up: 10 * k + (w ? 16 : 30) * roar + 2 * roar * wave(t * 7), left: 7 * roar * wave(t * 0.7) }, k);
      p.jaw((w ? 20 : 27) * roar + 3 * roar * wave(t * 7));
      p.blink(0.75 * roar);
    }
  }, { marks: { call: 0.6 } }),
  Yawn: clip('Yawn', 'voice', 2.8, false, (p, t, _u, a) => {
    ashore(p, a, t / 2.8, 2);
    const k = hold(t, 0.2, 1.1, 1.7, 2.4);
    rise(p, a, 0.35 * k);
    gaze(p, { up: 24 * k, tilt: 9 * k, left: -7 * k }, ramp(t, 0, 0.4) * (1 - ramp(t, 2.3, 2.8)));
    p.jaw(40 * hold(t, 0.35, 1.15, 1.7, 2.05));
    p.turn('Tongue', -14 * k);
    fan(p, 0.7 * k, { up: 22, open: 32, soles: 0.3 });
    p.ears({ back: 24 * k });
    p.blink(hold(t, 0.55, 1, 1.8, 2.4));
  }),

  Happy: clip('Happy', 'feel', 1.8, true, (p, t, u, a) => {
    ashore(p, a, u, 0);
    // it bounces on its own fat and slaps the ground with its hands, one after the other
    const b = Math.abs(wave(u)), k = light(a);
    rise(p, a, 0.45 + 0.3 * b);
    ripple(p, (x) => 7 * k * wave(u * 2 - 0.4 * x));
    for (const [id, o] of [['FL', 0], ['FR', 0.5]] as const) put(p, a, id, { up: 0.07 * k, out: 0.02, tip: -20 }, Math.pow(Math.max(0, wave(u + o)), 0.8));
    p.neck({ left: 9 * wave(u) });
    p.turn('Hips', 0, 11 * wave(u * 2)).turn('Rump', 0, 6 * wave(u * 2 + 0.1));
    fan(p, 0.8, { up: 24, open: 26 + 14 * wave(u * 2), soles: 0.35 });
    gaze(p, { up: 12 + 6 * wave(u * 2), left: 12 * wave(u + 0.05), tilt: 13 * wave(u + 0.1) });
    p.jaw(13 + 4 * wave(u * 4));
    p.blink(0.35 + 0.5 * hold(t, 0.8, 0.95, 1.2, 1.4));
  }),
  Scared: clip('Make itself small', 'feel', 2.4, true, (p, t, u, a) => {
    ashore(p, a, u * 5, 0.8);
    // the neck drawn into its fat, the eyes huge
    flat(p, a, 0.75, 0.2);
    p.turn('Neck1', 18).turn('Neck2', -40).turn('Neck3', -4);
    p.x += 0.0025 * wave(t * 12.5) * unit(a);
    p.z -= 0.03 * unit(a);
    fan(p, 0.9, { up: 4, open: 2 });
    put(p, a, 'F', { out: -0.02, toe: -10 });
    gaze(p, { up: -4 + 1.2 * wave(t * 12.5), left: LOOK(t, [[0, -12], [0.7, -12], [0.85, 16], [1.7, 16], [1.9, -12], [2.4, -12]]) });
    p.look(LOOK(t, [[0, -10], [0.6, -10], [0.7, 12], [1.6, 12], [1.75, -10], [2.4, -10]]));
    p.ears({ back: 40 });
    p.blink(0.7 * blinks(t, 0.75, 1.85));
  }),
  ShakeOff: clip('Shake the water off', 'feel', 1.7, false, (p, t, _u, a) => {
    ashore(p, a, 0, 0);
    const k = hold(t, 0, 0.25, 1.3, 1.65), f = (d: number) => hold(t, 0.12 + d, 0.3 + d, 0.85 + d, 1.15 + d) * wave(t * 5.5 - d * 2.4) * light(a);
    rise(p, a, 0.45 * k);
    p.turn('Chest', 0, 6 * f(0.14), 8 * f(0.14)).turn('Loin', 0, 0, 7 * f(0.24)).turn('Rump', 0, -8 * f(0.3), 6 * f(0.3)).turn('Hips', 0, -14 * f(0.36));
    p.neck({ left: 14 * f(0.04), tilt: 22 * f(0.05), up: -8 * k });
    gaze(p, { up: -6 * k, left: 13 * f(0), tilt: 42 * f(0) }, k);
    fan(p, 0.7 * k, { up: 16, open: 20 + 16 * f(0.4), soles: 0.5 });
    p.jaw(7 * k);
    p.blink(hold(t, 0.1, 0.2, 1, 1.2));
  }),
  Stretch: clip('Stretch', 'feel', 3.2, false, (p, t, _u, a) => {
    ashore(p, a, t / 3.2, 1);
    // both ends up as far as they go, the toes spread, the mouth wide
    const k = keys(t, [[0, 0], [0.25, -0.05], [1.2, 1], [2.1, 1.05], [2.8, 0]]);
    banana(p, a, k, 1.6);
    gaze(p, { up: 32 * k, tilt: 7 * k }, clamp(k, 0, 1));
    fan(p, clamp(k, 0, 1), { up: 40, open: 34 + 10 * hold(t, 1.3, 1.6, 2, 2.3), soles: 0.35 });
    p.jaw(24 * hold(t, 1, 1.4, 1.9, 2.3));
    p.blink(hold(t, 0.8, 1.2, 2, 2.5));
  }),

  Threaten: clip('Threaten', 'fight', 2.4, true, (p, t, u, a) => {
    ashore(p, a, u * 3, 0.6);
    // the neck held back like a spring, the mouth wide, the head from side to side
    const s = wave(u);
    line(p, walks(a) ? { neck: [96, 84, 40] } : { body: 9, chest: 34, neck: [84, 78, 20] }, 0.85);
    p.neck({ left: 13 * s });
    p.spine({ left: 7 * s });
    trumpet(p, 0.9 + 0.2 * wave(t * 7.5));
    gaze(p, { up: 6 + 1.2 * wave(t * 10), left: 16 * s, tilt: -7 * s });
    p.jaw(26 + 3 * wave(t * 10));
    fan(p, 0.6, { up: 16, open: 26, soles: 0.4 });
    p.ears({ back: 34 });
    p.blink(0.22);
  }),
  Attack: clip('Strike and bite', 'fight', 1, false, (p, t, _u, a) => {
    ashore(p, a, 0, 0);
    const w = hold(t, 0, 0.26, 0.3, 0.42), s = hold(t, 0.31, 0.43, 0.52, 0.95), k = light(a);
    line(p, walks(a) ? { body: 34, chest: 44, neck: [100, 96, 50] } : { body: 9, chest: 36, neck: [92, 88, 30] }, w);
    line(p, walks(a) ? { body: 30, chest: 26, neck: [24, 12, 2] } : { body: 5, chest: 10, neck: [14, 6, 0] }, s);
    p.z += (-0.03 * w + 0.075 * s * k) * unit(a);
    gaze(p, { up: 8 * w - 3 * s, tilt: 16 * s }, Math.max(w, s));
    p.jaw(38 * hold(t, 0.2, 0.36, 0.42, 0.48) + 5 * hold(t, 0.46, 0.52, 0.7, 0.9));
    put(p, a, 'FL', { ahead: 0.05, up: 0.03 * hold(t, 0.3, 0.38, 0.38, 0.48) }, s);
    p.ears({ back: 34 * Math.max(w, s) });
    p.blink(0.4 * hold(t, 0.38, 0.45, 0.55, 0.7));
  }, { marks: { bite: 0.45 } }),
  Hurt: clip('Hit', 'fight', 0.8, false, (p, t, _u, a) => {
    ashore(p, a, 0, 0);
    const k = keys(t, [[0, 0], [0.09, 1], [0.26, 0.7], [0.62, -0.07], [0.8, 0]]);
    p.x -= 0.02 * k * unit(a);
    p.roll += 11 * k;
    p.spine({ left: 17 * k, arch: 8 * k });
    p.neck({ up: 8 * k, left: 16 * k });
    ripple(p, (x) => 5 * ring(t - 0.1 - 0.1 * (1 - x), 3.5, 0.6) * hold(t, 0.08, 0.1, 0.5, 0.8));
    p.head({ tilt: 14 * k, up: 8 * k });
    put(p, a, 'FL', { up: 0.05, out: 0.02 }, Math.max(0, k));
    fan(p, 0.7 * Math.max(0, k), { up: 26, open: 30, soles: 0.3 });
    p.jaw(22 * hold(t, 0, 0.08, 0.22, 0.42));
    p.ears({ back: 34 * Math.max(0, k) });
    p.blink(hold(t, 0, 0.06, 0.28, 0.45));
  }),
  Die: clip('Fall and lie dead', 'fight', 2.2, false, (p, t, _u, a) => {
    ashore(p, a, 0, 0);
    // it rears once, sinks, and rolls on to its side
    const up = hold(t, 0, 0.32, 0.45, 0.95), k = keys(t, [[0.5, 0], [1.25, 1.06], [1.5, 0.97], [1.75, 1]]);
    rise(p, a, 0.8 * up);
    gaze(p, { up: 22 * up, tilt: 12 * up }, up);
    gone(p, a, Math.max(0, k));
    p.jaw(16 * hold(t, 0.05, 0.25, 0.5, 0.8) + 9 * ramp(t, 0.8, 1.3));
    p.blink(ramp(t, 1.2, 1.7));
  }, { into: 'Dead', marks: { fall: 1.2 } }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => {
    ashore(p, a, 0, 0);
    gone(p, a, 1);
    p.jaw(9);
    p.blink(1);
  }),

  // ---- what it is loved for
  Bask: clip('Bask like a banana', 'tricks', 7, true, (p, t, u, a) => {
    ashore(p, a, u * 2, 1.3);
    banana(p, a, 1, 0.5 * wave(u * 2) * 0.4 + 0.3);
    const itch = hold(t, 3.2, 3.6, 5, 5.5);
    p.neck({ left: 9 * wave(u) - 8 * itch });
    p.spine({ left: 5 * wave(u + 0.1) - 6 * itch });
    gaze(p, { up: 16 + 4 * wave(u * 2), left: 13 * wave(u) - 14 * itch, tilt: 9 * wave(u + 0.25) });
    // (the feet are kept off the cold, sole to sole, and spread now and then for the sun)
    fan(p, 1, { up: 34 + 4 * wave(u * 2 + 0.2), open: 6 + 30 * hold(t, 1, 1.6, 2.4, 3), soles: 0.75 - 0.4 * hold(t, 1, 1.6, 2.4, 3) });
    aim(p, 'F', 'L', { arm: [0.75, -0.35, -0.55], blade: [0.35 - 0.1 * wave(t * 3), 0.22 + 0.25 * wave(t * 3), -1], face: [0.9, 0.6, 0] }, itch);
    p.jaw(4);
    p.blink(Math.max(0.55, hold(t, 0.4, 0.9, 2.8, 3.2)));
  }),
  Clap: clip('Clap', 'tricks', 1.5, true, (p, t, u, a) => {
    ashore(p, a, u, 0);
    // up on its belly, the hands before the breast, three claps and a pause that asks for a fish
    const c = 0.5 - 0.5 * Math.cos(TAU * t * 2.67), open = c * hold(t, 0, 0.1, 1.4, 1.5) , k = 1;
    propped(p, a, k);
    for (const s of ['L', 'R'] as const) aim(p, 'F', s, clapping(a, open), k);
    ripple(p, (x) => 2.5 * wave(t * 2.67 - 0.4 * x));
    p.neck({ left: 6 * wave(u) });
    gaze(p, { up: 13 + 5 * wave(t * 2.67 + 0.2), left: 9 * wave(u), tilt: 8 * wave(u + 0.15) });
    fan(p, 0.8, { up: 22, open: 24 + 8 * wave(u * 2), soles: 0.4 });
    p.jaw(13 + 5 * wave(t * 2.67));
    p.blink(blinks(t, 0.7));
  }, { marks: { clap: 0.37 } }),
  BalanceBall: clip('Balance a ball', 'tricks', 4.8, true, (p, t, u, a) => {
    ashore(p, a, u * 2, 0.5);
    // the ball stands still; it is all the rest that goes to and fro under it
    const x = 0.6 * wave(u) + 0.4 * wave(u * 3 + 0.2), z = 0.6 * wave(u * 2 + 0.1) + 0.3 * wave(u * 5);
    rise(p, a, 0.95);
    p.x += 0.035 * x * unit(a);
    p.z += 0.025 * z * unit(a);
    p.roll -= 5 * x;
    p.spine({ left: 7 * x });
    p.neck({ up: 7 * z, tilt: 9 * x, left: -6 * x });
    for (const [id, o] of [['FL', 0.1], ['FR', 0.6]] as const) put(p, a, id, { up: 0.035, out: 0.03 }, hold((u * 2 + o) % 1, 0.1, 0.22, 0.26, 0.4));
    gaze(p, { up: 62 + 3 * z, tilt: -6 * x });
    p.look(0, 16);
    fan(p, 0.8, { up: 20 + 6 * z, open: 22 + 8 * x, soles: 0.4 });
    p.blink(0.6 * blinks(t, 2.2));
  }),
  Wave: clip('Wave', 'tricks', 2.4, false, (p, t, _u, a) => {
    ashore(p, a, t * 0.4, 0.5);
    const k = hold(t, 0.1, 0.55, 1.75, 2.3), w = wave(t * 2.4);
    rise(p, a, 0.8 * k);
    p.x -= 0.03 * k * unit(a);
    p.roll += 7 * k;
    p.neck({ left: -9 * k, tilt: 6 * k });
    aim(p, 'F', 'L', { arm: [1, 0.1 + 0.1 * w, 0.25], blade: [0.62 + 0.45 * w, 1, 0.2], face: [0.1, -0.15, -1], curl: -13 * w }, k);
    gaze(p, { up: 7 * k, left: 10 * k, tilt: 12 * k }, k);
    p.jaw(11 * k);
    p.blink(Math.max(0.4 * k, blinks(t, 0.4)));
  }, { marks: { wave: 0.7 } }),
  RollOver: clip('Roll over and wriggle', 'tricks', 5, false, (p, t, _u, a) => {
    ashore(p, a, t * 0.6, 0.6);
    // over on to its back, a good scratch, and back the way it came
    const q = keys(t, [[0, 0], [0.25, -0.05], [1.15, 1.04], [1.45, 1], [3.6, 1], [4.4, -0.03], [4.8, 0]]), k = clamp(q, 0, 1), i = hold(t, 1.4, 1.7, 3.2, 3.6), s = i * wave(t * 1.6);
    flat(p, a, clamp(k * 3, 0, 1), 0.3);
    over(p, 180 * q);
    p.x += 0.05 * Math.sin(Math.PI * k) * unit(a);
    p.spine({ left: 20 * s, arch: -10 * k });
    p.turn('Hips', 0, -16 * i * wave(t * 1.6 - 0.15));
    p.neck({ left: 16 * i * wave(t * 1.6 + 0.12), up: -4 * k });
    for (const [side, g] of [['L', 1], ['R', -1]] as const) aim(p, 'F', side, drawn({ arm: [1, -0.35 + 0.25 * g * s, -0.35], blade: [0.8, -0.9 + 0.4 * g * s, -0.2], face: [0.4, 0.8, 0], flat: true }, smoothstep(0.35, 0.9, k)), clamp(k * 5, 0, 1));
    fan(p, clamp(k * 6, 0, 1), { up: -16 + 10 * s, open: 20 * smoothstep(0.5, 0.95, k) + 4 + 8 * s, soles: 0.8 - 0.4 * smoothstep(0.5, 0.95, k) });
    onShoulder(p, a, k);
    p.head({ tilt: 7 * s, up: 10 * k });
    p.jaw(12 * i);
    p.blink(Math.max(0.85 * i, blinks(t, 0.5, 4.4)));
  }, { into: 'Idle' }),
  SlapBelly: clip('Slap its belly', 'tricks', 2.4, true, (p, t, u, a) => {
    ashore(p, a, u * 2, 0.8);
    // on its back, like a drummer: left, right, left-right
    flat(p, a, 1, 0.3);
    over(p, 180);
    p.spine({ arch: -9 });
    const L = [0.3, 1.1, 1.9].reduce((s, x) => s + hold(t, x - 0.22, x - 0.04, x - 0.03, x + 0.03), 0), R = [0.7, 1.5, 2.1].reduce((s, x) => s + hold(t, x - 0.2, x - 0.04, x - 0.03, x + 0.03), 0), jig = [0.33, 0.73, 1.13, 1.53, 1.93, 2.13].reduce((s, x) => s + ring(t - x, 5, 0.35), 0);
    for (const [side, v] of [['L', L], ['R', R]] as const) aim(p, 'F', side, { arm: [0.75, lerp(-0.75, -0.3, v), -0.45], blade: [lerp(-0.55, 0.65, v), lerp(-0.42, -1, v), -0.7], face: [lerp(0.6, 0.9, v), lerp(-0.8, -0.3, v), 0], curl: -14 * v, flat: true });
    ripple(p, (x) => 1.6 * jig * (x > 0.5 ? 1 : -1));
    p.neck({ left: 6 * wave(u), up: 7 });
    p.head({ up: 16, tilt: 5 * wave(u * 2) });
    fan(p, 1, { up: -14 + 6 * wave(u * 2), open: 18 + 8 * wave(u * 2 + 0.2), soles: 0.4 });
    p.jaw(8);
    p.blink(Math.max(0.3, blinks(t, 0.72, 1.92)));
  }, { marks: { slap: 0.3 } }),
  Duel: clip('Fight breast to breast', 'fight', 3.4, true, (p, t, u, a) => {
    ashore(p, a, u * 3, 0.4);
    // up against each other; the head goes back, and all the weight comes down with it, once from this side and once from that
    const hit = (x: number) => hold(t, x - 0.55, x - 0.12, x - 0.1, x + 0.02), blow = (x: number) => hold(t, x - 0.1, x + 0.03, x + 0.12, x + 0.55), w = hit(1.1) + hit(2.6), b = blow(1.1) + blow(2.6), s = hold(t, 0.4, 0.9, 1.2, 1.6) - hold(t, 1.9, 2.4, 2.7, 3.1), tusk = a.options.build === 'walrus';
    rise(p, a, 0.95 + 0.2 * w - 0.35 * b);
    p.up += 4 * w - 5 * b;
    p.z += (0.05 * b - 0.02 * w) * unit(a);
    p.spine({ left: 9 * s });
    p.neck({ left: 20 * s, up: 10 * w - 34 * b });
    ripple(p, (x) => 4 * (ring(t - 1.14, 3, 0.7) * (t > 1.12 ? 1 : 0) + ring(t - 2.64, 3, 0.6) * (t > 2.62 ? 1 : 0)) * (x - 0.5));
    trumpet(p, 1.1);
    gaze(p, { up: (tusk ? 44 : 30) * w - (tusk ? 26 : 14) * b + 8, left: 24 * s - 12 * b * Math.sign(s), tilt: 12 * s });
    p.jaw((tusk ? 8 : 22) * w + 12 * b);
    fan(p, 0.7, { up: 14, open: 24, soles: 0.4 });
    p.ears({ back: 30 });
    p.blink(0.25 + 0.6 * b);
  }, { marks: { hit: 1.1 } }),

  // ---- in the water, which is y = 0 (what swims under it has it far above)
  Swim: clip('Swim', 'water', 1.5, true, (p, _t, u, a) => {
    afloat(p, a, -0.055 + 0.008 * wave(u * 2), 3 + 1.5 * wave(u * 2 + 0.2), [18, 34, 36]);
    p.roll += 3 * wave(u);
    stroke(p, a, u, 0.8);
    nose(p, 0.8);
    gaze(p, { up: 3 + 2 * wave(u * 2), left: 4 * wave(u + 0.2) });
    p.blink(blinks(u * 1.5, 1.1));
  }, { speed: 6 }),
  SwimUnder: clip('Swim under water', 'water', 1.4, true, (p, _t, u, a) => {
    p.draft = submerged(p.skel, a.L);
    afloat(p, a, p.skel.at[0].y + 0.03 + 0.012 * wave(u + 0.3), 0, 1);
    p.roll += 7 * wave(u + 0.1);
    p.z += 0.02 * wave(u * 2 - 0.1) * unit(a);
    stroke(p, a, u, 1.15);
    gaze(p, { left: 5 * wave(u + 0.25), tilt: 3 * wave(u) }, 0.8);
  }, { speed: 12 }),
  Float: clip('Stand in the water', 'water', 6, true, (p, t, u, a) => {
    // upright like a bottle, the head out and nothing else
    const l = LOOK(t, [[0, 0], [0.9, 34], [2.3, 30], [3.3, -28], [4.7, -34], [5.7, 0], [6, 0]]), up = 74 + 3 * wave(u);
    p.through = true;
    line(p, { body: up, chest: up + 2, neck: [up - 2, up - 14, up - 34], loin: -up, rump: 8 - up, hips: 16 - up });
    p.y += (0.055 + 0.014 * wave(u * 2) - reachUp(p)) * unit(a) - p.skel.at[0].y * unit(a);
    p.left += l * 0.3;
    p.neck({ left: l * 0.35 });
    tucked(p);
    for (const [side, g] of [['L', 1], ['R', -1]] as const) aim(p, 'F', side, { arm: [1, -0.5, 0.2 * wave(u * 3)], blade: [1, -0.4 + 0.2 * wave(u * 3 + 0.2), -0.3 + 0.3 * g * wave(u * 3)], face: [0.3, 1, 0], flat: true }, 0.6);
    fan(p, 1, { left: 12 * wave(u * 3), open: 10 + 6 * wave(u * 3 + 0.3) });
    nose(p, 0.1 + 0.9 * hold(t, 1, 1.2, 1.9, 2.3) + 0.9 * hold(t, 4, 4.2, 4.9, 5.3));
    gaze(p, { up: 6 + 4 * wave(u * 2 + 0.1), left: l, tilt: 4 * wave(u) });
    p.blink(blinks(t, 0.8, 2.6, 4.2, 5.4));
  }),
  Dive: clip('Dive', 'water', 2.2, false, (p, t, _u, a) => {
    // a breath, the nostrils shut, the nose goes down and all of it follows the nose, the feet last
    const k = ramp(t, 0.35, 1.25), up = lerp(74, -62, k), b = (d: number) => lerp(74, -62, ramp(t, 0.35 + d, 1.25 + d));
    p.through = true;
    p.up += up - restLine(p.skel).body;
    line(p, { body: restLine(p.skel).body, chest: b(-0.08) + 2 - up + restLine(p.skel).body, neck: [b(-0.12) - up, b(-0.2) - 10 * (1 - k) - up, b(-0.28) - 26 * (1 - k) - up].map((v) => v + restLine(p.skel).body), loin: -b(0.12) + up - restLine(p.skel).body, rump: -b(0.22) + up - restLine(p.skel).body, hips: -b(0.32) + up - restLine(p.skel).body });
    p.y += keys(t, [[0, 0.055 - 0.4], [0.35, 0.09 - 0.4], [0.9, -0.24], [2.2, -1.2]]) * unit(a) - p.skel.at[0].y * unit(a);
    p.z += 0.14 * k * unit(a);
    stroke(p, a, t * 1.1, 0.3 + 0.9 * k);
    nose(p, 1 - ramp(t, 0.2, 0.35));
    p.neck({ up: 5 * hold(t, 0.05, 0.25, 0.3, 0.5) });
    p.blink(hold(t, 0.55, 0.7, 0.9, 1.1));
  }, { marks: { under: 1 } }),
  Surface: clip('Come up for air', 'water', 2.9, false, (p, t, _u, a) => {
    // up out of the deep, too far, a snort, and it settles
    const y = keys(t, [[0, -1.15], [1.1, -0.4], [1.42, -0.22], [1.9, -0.44], [2.35, -0.36], [2.9, -0.35]]), snort = hold(t, 1.32, 1.42, 1.7, 1.95), k = ramp(t, 0.8, 1.45), up = 80 - 6 * k;
    p.through = true;
    line(p, { body: up, chest: up + 2, neck: [lerp(80, up - 2, k), lerp(80, up - 14, k), lerp(80, up - 34, k)], loin: -up, rump: 8 * k - up, hips: 16 * k - up });
    p.y += y * unit(a) - p.skel.at[0].y * unit(a);
    stroke(p, a, t * 1.1, 0.9 * (1 - k) + 0.25);
    nose(p, 1.3 * hold(t, 1.2, 1.3, 2.9, 3));
    gaze(p, { up: lerp(74, 8, k) + 12 * snort, tilt: 9 * hold(t, 1.9, 1.98, 2.2, 2.35) * wave(t * 5) }, 1);
    p.jaw(13 * snort);
    p.blink(Math.max(hold(t, 1.28, 1.36, 1.7, 1.9), blinks(t, 2.5)));
  }, { into: 'Float', marks: { up: 1.2 } }),
  Porpoise: clip('Leap along', 'water', 1.7, true, (p, _t, u, a) => {
    const s = wave(u), c = Math.cos(TAU * u), below = smoothstep(0.2, -0.4, s);
    p.through = true;
    const at = (d: number) => 38 * Math.cos(TAU * (u + d));
    line(p, { body: at(0), chest: at(0.03), neck: [at(0.05), at(0.07), at(0.08)], loin: -at(-0.03), rump: -at(-0.06), hips: -at(-0.1) });
    p.y += (0.2 * s + 0.02) * unit(a) - p.skel.at[0].y * unit(a);
    nose(p, s > 0.3 ? 1 : 0);
    if (below > 0.02) stroke(p, a, u * 3, 0.9 * below);
    else tucked(p), fan(p, 1, { open: 8, up: -8 * c });
    p.head({ up: 4 * c });
    p.jaw(5 * hold(u, 0.08, 0.16, 0.3, 0.42));
  }, { speed: 14, tempo: false }),
  HaulOut: clip('Come out on the ice', 'water', 4, false, (p, s, _u, a) => {
    const t = s * 0.9;
    // y = 0 is the edge: a look over it, down once for the run, out it shoots on its belly, slides and stops
    const y = keys(t, [[0, -0.41], [0.35, -0.38], [0.72, -0.45], [1.68, 0.0], [1.86, 0.04], [2.05, 0]]), z = keys(t, [[0, -0.46], [0.7, -0.5], [2.1, -0.14], [2.9, 0]]), up = keys(t, [[0, 66], [0.85, 60], [1.5, 38], [1.95, -5], [2.2, 2], [2.4, 0]]), on = ramp(t, 1.8, 2.1), k = 1 - ramp(t, 2.5, 3.4);
    p.through = t < 1.9;
    p.lie = on;
    p.sink = 0.012 * unit(a);
    line(p, { body: 0, chest: 2, neck: [12 + 40 * (1 - ramp(t, 0.4, 1.1)) * -0.4, 16, 16], loin: 0, rump: -2, hips: -2 }, k);
    p.up += up;
    p.y += y * unit(a) - p.skel.at[0].y * (1 - on) * unit(a) + 0.14 * unit(a) * ramp(t, 1.0, 1.7) * (1 - on);
    p.z += z * unit(a);
    ripple(p, (x) => 7 * ring(t - 2.0 - 0.12 * (1 - x), 2.4, 0.9) * (t > 2.0 + 0.12 * (1 - x) ? 1 : 0) * light(a));
    stroke(p, a, t * 2, 0.8 * (1 - on));
    if (on > 0) { for (const l of p.skel.legs) { const g = p.legs[l.id]; g.free *= 1 - ramp(t, 2.5, 3.1); } unwind(p, ramp(t, 2.5, 3.1)); }
    gaze(p, { up: 8 + 14 * hold(t, 1, 1.4, 1.7, 2.1) }, 0.9 * k);
    nose(p, 1 - hold(t, 0.5, 0.6, 1.3, 1.5));
    p.jaw(8 * hold(t, 1.98, 2.05, 2.2, 2.5));
    p.blink(Math.max(hold(t, 1.96, 2.04, 2.2, 2.4), blinks(t, 0.3, 3)));
  }, { into: 'Idle', marks: { land: 2.2 } }),
  SplashDive: clip('Slide into the water', 'water', 3, false, (p, t, _u, a) => {
    // y = 0 is the edge it goes over: one haul to get going, the nose down, and the feet wave goodbye
    const k = ramp(t, 0.55, 1.2), run = hold(t, 0, 0.3, 0.35, 0.65), up = (d: number) => -58 * ramp(t, 0.6 + d, 1.5 + d);
    ashore(p, a, 0, 0);
    p.through = t > 0.7;
    p.lie = 1 - ramp(t, 0.6, 0.85);
    haul(p, a, 0.55 + t * 0.9, 0.9 * (1 - k));
    line(p, { body: up(0), chest: up(-0.1), neck: [up(-0.14), up(-0.18), up(-0.22)], loin: -up(0.1), rump: -up(0.18), hips: -up(0.26) }, k);
    p.y += keys(t, [[0.6, 0], [0.95, -0.05], [2, -0.85], [3, -1.35]]) * unit(a);
    p.z += (0.05 * run + keys(t, [[0.4, 0], [1.2, 0.34], [2.1, 0.7], [3, 0.85]])) * unit(a);
    tucked(p, ramp(t, 0.5, 0.8));
    fan(p, ramp(t, 0.6, 1), { up: 20 * hold(t, 0.9, 1.2, 1.4, 1.8), open: 14 + 16 * hold(t, 1, 1.2, 1.4, 1.7), left: 16 * wave(t * 2.2) });
    nose(p, 1 - ramp(t, 0.6, 0.75));
    p.blink(hold(t, 0.75, 0.9, 1.1, 1.3));
  }, { marks: { under: 1.15 } }),
};
/** How high its brow is over the root, by the pose alone: to bring it out of the water whatever its size. */
const reachUp = (p: APose): number => placed(p, 'Neck3').y;
/** What `aim` and `fan` have turned, given back to the ground, `k` of the way. */
function unwind(p: APose, k: number): void {
  for (const s of ['Left', 'Right']) for (const b of ['Fin', 'Palm', 'Tips', 'Stern', 'Sole', 'Toes']) { const q = p.turns.get(s + b); if (q) q.slerp(new Quaternion(), k); }
}
/** Round on the spot: a seal on its belly, a sea lion hand over hand. */
function pivot(p: APose, a: A, u: number, way: 1 | -1): void {
  ashore(p, a, u, 0);
  if (walks(a)) p.lie = 0, (p.y += 0.02 * unit(a));
  else ripple(p, (x) => 4 * wave(u * 2 - 0.4 * x));
  stride(p, { ...gait(a, 'walk'), beats: STEPS }, u, { much: 0.6, turn: way });
  p.spine({ left: 22 * way });
  p.neck({ left: 24 * way + 4 * wave(u) });
  gaze(p, { left: 44 * way, up: 3 * wave(u * 2), tilt: -5 * way }, 0.9);
}
/** The muzzle down to what lies before it, `k` of the way. */
function stoop(p: APose, a: A, k: number): void {
  if (walks(a)) line(p, a.options.build === 'walrus' ? { body: 14, chest: 6, neck: [2, -22, -34], hips: 0 } : { body: 17, chest: 6, neck: [-14, -48, -56] }, k), put(p, a, 'F', { out: 0.07, ahead: 0.03, toe: 10 }, k);
  else line(p, { body: 2, chest: 4, neck: [12, -20, -30] }, k);
}
/** The breast held up with no hands, `k` of the way: on its belly and the strength of its back; a sea lion sits on its hips. */
function propped(p: APose, a: A, k: number): void {
  if (walks(a)) line(p, a.options.build === 'walrus' ? { body: 40, chest: 48, neck: [62, 62, 62], loin: -22, rump: 6, hips: 14 } : { body: 52, chest: 62, neck: [80, 80, 78], loin: -30, rump: 4, hips: 16 }, k);
  else line(p, { body: 17, chest: 44, neck: [62, 70, 70], loin: 4, rump: 12, hips: 26 }, k);
}
/** The hands before the breast, together at 0 and apart at 1. */
const clapping = (a: A, open: number): Aim => (walks(a)
  ? { arm: [lerp(0.16, 0.85, open), -0.42, 0.9], blade: [lerp(-0.72, 0.4, open), -0.12, 0.8], face: [lerp(0.95, 0.75, open), 0.5, 0.5] }
  : { arm: [lerp(0.75, 1, open), -0.45, 0.35], blade: [lerp(-0.8, 0.45, open), -0.55, 0.75], face: [lerp(0.7, 0.8, open), 0.6, 0.6] });
/** What it rolls over is thick: the shoulder, and the hand that is laid on it. */
const onShoulder = (p: APose, a: A, k: number): void => void (p.sink -= (walks(a) ? 0.11 : 0.055 * a.body.flippers - 0.012 + 0.16 * Math.max(0, a.body.flippers - 1.1)) * Math.pow(Math.max(0, Math.sin(Math.PI * k)), 0.55) * unit(a));
/** Rolled on to its right side and gone limp, `k` of the way. */
function gone(p: APose, a: A, k: number): void {
  const c = clamp(k, 0, 1);
  line(p, { body: 0, chest: 1, neck: [4, 2, 0], loin: 0, rump: 0, hips: -2 }, c);
  over(p, 96 * k);
  p.spine({ left: -7 * c });
  p.neck({ left: -11 * c });
  p.head({ tilt: 4 * c });
  aim(p, 'F', 'L', { arm: [0.55, -0.8, -0.25], blade: [-0.25, -0.85, -0.5], face: [0.9, -0.3, 0], flat: true }, clamp(4 * c, 0, 1));
  aim(p, 'F', 'R', drawn({ arm: [0.08, -0.8, 0.5], blade: [0.12, -0.75, 0.7], face: [0.9, 0.2, 0], flat: true }, smoothstep(0.4, 1, c)), clamp(9 * c, 0, 1));
  fan(p, clamp(6 * c, 0, 1), { up: 0, open: 7, soles: 0.8 });
  onShoulder(p, a, c);
  if (walks(a)) p.sink -= 0.028 * c * unit(a);
  trumpet(p, -0.4 * c);
}

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
/** A place inside the trunk by its joints, 0 the hips, 4 the breast, 5 the root of the neck, 8 the head, and the way the body goes there. */
function along(k: Kit, f: number): { c: Vector3; z: Vector3 } {
  const at = ['Hips', 'Rump', 'Loin', 'Body', 'Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'].map((b) => v3(k.j(b))), P = (q: number): Vector3 => { const i = clamp(Math.floor(q), 0, 7); return at[i].clone().lerp(at[i + 1], q - i); };
  return { c: P(f), z: P(Math.min(8, f + 0.45)).sub(P(Math.max(0, f - 0.45))).normalize() };
}
const WEAR: WearDef[] = [
  {
    id: 'seal-ball', label: 'Ball on the nose', slot: 'face', about: 'Six gores of rubber, blown up hard. It has never been dropped.',
    channels: { red: rubber('#d5402f'), white: rubber('#f4eee0'), blue: rubber('#2f7fb0'), yellow: rubber('#efbf3a'), cap: rubber('#d5402f') },
    build(k) {
      const a = k.need('nose'), hs = formOf(k.traits).hs, r = 0.088 * hs, s = k.on(a.bone), d = new Vector3(0, 0.5, 0.87), c = a.at.clone().addScaledVector(d, r * 0.99), y = new Vector3(0.42, 0.75, -0.5).normalize();
      gores(k, ['red', 'white', 'blue', 'white', 'yellow', 'white'], c, r, y, s);
      for (const g of [1, -1]) k.bead('cap', c.clone().addScaledVector(y, g * r * 0.985), [r * 0.24, r * 0.05, r * 0.24], s, { rows: 6, cols: 14, turn: [Math.atan2(y.z, y.y) / DEG, 0, -Math.asin(y.x) / DEG] });
      const v = c.clone().addScaledVector(y, r * 1.02);
      k.cord('white', [v, v.clone().addScaledVector(y, r * 0.07)], r * 0.045, s);
    },
  },
  {
    id: 'seal-fish', label: 'Herring', slot: 'face', about: 'Paid for work done. It is held, not eaten: the next trick is still to come.',
    channels: { silver: { kind: 'plastic', color: '#c3ccd0' }, back: { kind: 'plastic', color: '#3d6078' }, fin: { kind: 'plastic', color: '#8fa3ab' }, eye: { kind: 'plastic', color: '#20262b' }, gill: { kind: 'plastic', color: '#b5706a' } },
    build(k) {
      const a = k.need('mouth'), hs = formOf(k.traits).hs * (k.opt('build') === 'walrus' ? 1.2 : 1), s = k.on('Head'), P = (x: number, y: number, z = 0): Vector3 => a.at.clone().add(new Vector3(x * hs, (y - 0.55 * x * x * 9) * hs, (z + 0.006 - 0.4 * x * x * 6) * hs)), U = new Vector3(0, 1, 0), deep = (f: number) => 0.036 * keys(f, [[0, 0.24], [0.16, 0.42], [0.45, 0.95], [0.62, 1], [0.78, 0.84], [0.9, 0.55], [1, 0.14]]);
      const line = (up: number): Vector3[] => Array.from({ length: 21 }, (_, i) => P(lerp(-0.135, 0.108, i / 20), up * deep(i / 20)));
      sweep(k.sink('silver'), line(0), (f) => { const d = deep(f) * hs; return [d, d * 0.56]; }, s, { cols: 12, caps: true, up: U });
      sweep(k.sink('back'), line(0.42), (f) => { const d = deep(f) * hs; return [d * 0.66, d * 0.53]; }, s, { cols: 12, caps: true, up: U });
      // the tail, the fins on its back and its belly, the eye, the edge of the gill
      for (const g of [1, -1]) k.lock(P(-0.125, 0), new Vector3(-0.8, 0.62 * g - 0.25, -0.1), { len: 0.062 * hs, wide: 0.017 * hs, thick: 0.18, belly: 0.65, flat: new Vector3(0.6, 0.8 * g, 0), skin: s, sink: 'fin' });
      k.lock(P(-0.062, 0.027), new Vector3(-0.9, 0.55, 0), { len: 0.036 * hs, wide: 0.012 * hs, thick: 0.2, belly: 0.4, flat: new Vector3(0.7, 0.7, 0), skin: s, sink: 'fin' });
      k.lock(P(-0.03, -0.028), new Vector3(-0.85, -0.6, 0), { len: 0.03 * hs, wide: 0.01 * hs, thick: 0.2, belly: 0.4, flat: new Vector3(0.7, -0.7, 0), skin: s, sink: 'fin' });
      for (const g of [1, -1]) {
        k.bead('silver', P(0.083, 0.006, 0.0125 * g), [0.0085 * hs, 0.0085 * hs, 0.004 * hs], s, { rows: 6, cols: 10 });
        k.bead('eye', P(0.084, 0.006, 0.0155 * g), [0.005 * hs, 0.005 * hs, 0.003 * hs], s, { rows: 6, cols: 10 });
        k.cord('gill', [P(0.066, 0.02, 0.0125 * g), P(0.059, 0.002, 0.0185 * g), P(0.066, -0.016, 0.013 * g)], 0.0016 * hs, s, { cols: 5 });
      }
    },
  },
  {
    id: 'seal-monocle', label: 'Monocle', slot: 'face', about: 'A gold rim, a black cord and an opinion of everybody else on this beach.',
    channels: { rim: metal('#c9a24c'), lens: { kind: 'glass', color: '#dfeef2', opacity: 0.28 }, cord: leather('#241f1e') },
    build(k) {
      const t = k.traits, { h, hs } = formOf(t), r = 0.0205 * hs * eyeSize(t) * 1.42, d = v3(k.opt('build') === 'walrus' ? [0.8, 0.12, 0.8] : [0.62, 0.16, 1]).normalize(), e = v3(h(...EYE(t))), c = e.clone().addScaledVector(d, 0.0215 * hs * eyeSize(t) * 1.12), x = new Vector3(0, 1, 0).cross(d).normalize(), y = new Vector3().crossVectors(d, x), s = k.on('Head'), at = (q: number, R = r): Vector3 => c.clone().addScaledVector(x, Math.cos(q) * R).addScaledVector(y, Math.sin(q) * R);
      sweep(k.sink('rim'), Array.from({ length: 28 }, (_, i) => at((i / 28) * TAU)), () => [0.0052 * hs, 0.0038 * hs], s, { closed: true, cols: 8, up: d });
      sheet(k.sink('lens'), 4, 24, (u, v, out) => out.copy(at(u * TAU, r * Math.max(0.01, v)).addScaledVector(d, 0.005 * hs * (1 - v * v))), () => s, d, true);
      // milled edge, the little ring, and the cord that goes down to where a waistcoat would be
      for (let i = 0; i < 24; i++) { const p = at((i / 24) * TAU, r + 0.0045 * hs); k.bead('rim', p, 0.0017 * hs, s, { rows: 4, cols: 5 }); }
      const low = at(-1.1, r + 0.009 * hs), n = k.need('neck'), end = ringAt(k.ring(n.at.clone().addScaledVector(n.ahead, -n.r * 0.2), n.ahead, 32, 0.004, true), 0.36);
      sweep(k.sink('rim'), Array.from({ length: 12 }, (_, i) => low.clone().addScaledVector(x, Math.cos((i / 12) * TAU) * 0.006 * hs).addScaledVector(y, Math.sin((i / 12) * TAU) * 0.006 * hs)), 0.0016 * hs, s, { closed: true, cols: 5 });
      const way = [low, ...[0.3, 0.6, 0.85].map((f) => { const p = low.clone().lerp(end.p, f), q = k.flesh.onto(p); return q.p.addScaledVector(q.n, Math.max(0.006, p.clone().sub(q.p).dot(q.n) + 0.012 * Math.sin(Math.PI * f))); }), end.p];
      k.cord('cord', way, 0.0024 * hs, (p: Vector3) => (p.distanceTo(low) < 0.02 * hs ? s : k.skinAt(p)), { cols: 6 });
      k.bead('rim', end.p, 0.009 * hs, k.skinAt(end.p), { rows: 6, cols: 10 });
    },
  },
  {
    id: 'seal-sailor', label: "Sailor's cap", slot: 'head', about: 'White as the foam, with two ribbons that have been in every wind there is.',
    channels: { cloth: cloth_('#f3f0e6'), band: cloth_('#27406b'), trim: cloth_('#d8b65a'), pompon: knit('#c93a34') },
    build(k) {
      const { r, m, s, P } = hatOn(k, 0.98, { up: -0.44, ahead: -0.05, tilt: -4, roll: 9 }), puff = (p: Vector3, q: number, i: number) => { if (i > 1) p.y += 0.035 * Math.sin(q * 3 + 1) + 0.09 * (p.x / 1.4), (p.z -= 0.05); };
      lathe(k.sink('band'), [[0.98, 0], [1.05, 0.01], [1.07, 0.06], [1.06, 0.4], [1.02, 0.44]], m, s, { cols: k.n(36) });
      lathe(k.sink('cloth'), [[1.0, 0.36], [1.12, 0.44], [1.34, 0.56], [1.44, 0.68], [1.4, 0.8], [1.18, 0.9], [0.7, 0.96], [0.3, 0.97], [0.001, 0.97]], m, s, { cols: k.n(40), warp: puff });
      sweep(k.sink('cloth'), hoop(P, 1.445, 0.68).map((p, i) => { const q = (i / 36) * TAU; return p.addScaledVector(k.need('hat').up, r * (0.035 * Math.sin((Math.PI / 2 - q) * 3 + 1) + 0.09 * Math.sin(q))).addScaledVector(k.need('hat').ahead, -0.05 * r); }), r * 0.035, s, { closed: true, cols: 6 });
      for (const y of [0.05, 0.38]) sweep(k.sink('trim'), hoop(P, 1.075, y), r * 0.022, s, { closed: true, cols: 5 });
      // the ribbons, from a flat knot behind
      const back = P(0, 0.2, -1.08);
      k.bead('band', back, [r * 0.17, r * 0.13, r * 0.06], s, { rows: 6, cols: 10 });
      for (const g of [1, -1]) { const w = [back, P(0.16 * g, -0.12, -1.34), P(0.34 * g, -0.62, -1.42), P(0.36 * g, -1.12, -1.5 + 0.08 * g)]; k.cord('band', w, [r * 0.022, r * 0.115], s, { cols: 6, up: new Vector3(0, 0.2, -1) }); k.cord('trim', [w[3].clone().add(new Vector3(0, r * 0.07, 0)), w[3]], [r * 0.03, r * 0.12], s, { cols: 6, up: new Vector3(0, 0.2, -1) }); }
      const top = P(0.04, 1.08, -0.05);
      k.bead('pompon', top, r * 0.2, s, { rows: 7, cols: 12 });
      for (let i = 0; i < 26; i++) { const q = i * 2.4, u = 1 - (i / 26) * 1.6, w = Math.sqrt(Math.max(0, 1 - u * u)); k.lock(top, new Vector3(Math.cos(q) * w, u, Math.sin(q) * w), { len: r * 0.26, wide: r * 0.06, thick: 0.7, skin: s, sink: 'pompon', points: 3 }); }
    },
  },
  {
    id: 'seal-bowler', label: 'Bowler hat', slot: 'head', about: 'Stiff felt, a curled brim and a herring feather, which is to say a gull one.',
    channels: { felt: felt('#37302e'), band: cloth_('#7b2f36'), feather: { kind: 'plastic', color: '#e8e2d2' }, quill: { kind: 'plastic', color: '#b48f4a' } },
    build(k) {
      const { r, m, s, P } = hatOn(k, 1.0, { up: -0.42, tilt: -4, roll: -7 }), roll = (p: Vector3) => { const e = Math.hypot(p.x, p.z); if (e > 1.08) p.y += (e - 1.08) * (0.85 * (p.x / e) ** 2 - 0.12); };
      lathe(k.sink('felt'), [[0.98, 0.02], [1.2, 0.0], [1.42, 0.03], [1.5, 0.1], [1.47, 0.15], [1.36, 0.12], [1.14, 0.08], [1.04, 0.12], [1.03, 0.45], [0.98, 0.76], [0.82, 1.02], [0.52, 1.18], [0.22, 1.23], [0.001, 1.24]], m, s, { cols: k.n(40), warp: roll });
      lathe(k.sink('band'), [[1.03, 0.1], [1.075, 0.12], [1.07, 0.36], [1.03, 0.38]], m, s, { cols: k.n(36) });
      // the bow on the left, the feather stuck in it
      const at = P(1.07, 0.24, 0.12), flat = new Vector3(1, 0, 0);
      for (const g of [1, -1]) k.lock(at, new Vector3(0.1, 0.1, g), { len: r * 0.34, wide: r * 0.12, thick: 0.3, belly: 0.75, flat: new Vector3(0, 1, 0), skin: s, sink: 'band' });
      k.bead('band', at.clone().addScaledVector(flat, r * 0.02), [r * 0.05, r * 0.11, r * 0.06], s, { rows: 6, cols: 8 });
      feather(k, 'feather', 'quill', at.clone().addScaledVector(flat, r * 0.03), new Vector3(0.14, 1, -0.42), r * 1.0, r * 0.13, flat, s);
    },
  },
  {
    id: 'seal-earmuffs', label: 'Earmuffs', slot: 'head', about: 'For one whose ears are two small holes: it is the thought that keeps warm.',
    channels: { fluff: { kind: 'fur', color: '#e58fa4' }, band: { kind: 'plastic', color: '#f1ead8' }, cup: { kind: 'plastic', color: '#c9607c' } },
    build(k) {
      const { h, hs } = formOf(k.traits), s = k.on('Head'), at = (a: number): Vector3 => { const d = new Vector3(Math.sin(a), Math.cos(a), 0), c = v3(h(0, 0.015, 0.012)), p = k.flesh.hit(c, d) ?? c.clone().addScaledVector(d, 0.08 * hs); return p.addScaledVector(d, 0.007 * hs); }, up = new Vector3(0, 0, 1);
      sweep(k.sink('band'), Array.from({ length: 21 }, (_, i) => at(lerp(-1.5, 1.5, i / 20))), () => [0.011 * hs, 0.0042 * hs], s, { cols: 8, caps: true, up });
      k.sides((g) => {
        const c = at(1.58 * g), n = new Vector3(g, -0.02, 0).normalize();
        k.bead('cup', c.clone().addScaledVector(n, 0.012 * hs), [0.011 * hs, 0.03 * hs, 0.03 * hs], s, { rows: 8, cols: 16 });
        k.bead('fluff', c.clone().addScaledVector(n, 0.002 * hs), [0.013 * hs, 0.034 * hs, 0.034 * hs], s, { rows: 8, cols: 16 });
        for (let i = 0; i < 44; i++) { const q = i * 2.4, e = Math.sqrt((i + 0.5) / 44), out = new Vector3(0, Math.cos(q), Math.sin(q)); k.lock(c.clone().addScaledVector(out, 0.026 * hs * Math.min(1, e * 1.15)).addScaledVector(n, 0.004 * hs + 0.013 * hs * (e < 0.62 ? 1 : 0.2)), out.clone().multiplyScalar(e < 0.62 ? 0.35 : 1).addScaledVector(n, e < 0.62 ? 0.9 : 0.35), { len: 0.02 * hs, wide: 0.0062 * hs, thick: 0.6, droop: 0.15, skin: s, sink: 'fluff', points: 3 }); }
      });
    },
  },
  {
    id: 'seal-ruff', label: 'Circus ruff', slot: 'neck', about: 'Two rows of starched pleats, a satin band and a bow. The show begins at eight.',
    channels: { cloth: cloth_('#f6f0e2'), under: cloth_('#d6473d'), edge: cloth_('#e8b440'), band: cloth_('#d6473d') },
    build(k) {
      const a = k.need('neck'), n = 72, pleats = 18, rings = (d: number) => k.ring(a.at.clone().addScaledVector(a.ahead, d * a.r), a.ahead, n, 0.002, true);
      for (const [ch, d, w, lean] of [['under', -0.3, 0.92, -0.1], ['cloth', -0.12, 0.74, 0.16]] as const) {
        const base = rings(d), rows = 6, skins = base.map((q) => k.skinAt(q.p)), at = (i: number, j: number): Vector3 => { const f = i / rows, q = base[j]; return q.p.clone().addScaledVector(q.n, w * a.r * f).addScaledVector(a.ahead, a.r * (lean * f + 0.17 * Math.pow(f, 0.7) * Math.cos((j / n) * TAU * pleats))); }, P = new Float32Array((rows + 1) * n * 3);
        for (let i = 0; i <= rows; i++) for (let j = 0; j < n; j++) P.set(at(i, j).toArray(), (i * n + j) * 3);
        for (const g of [1, -1]) { const H = new Float32Array(P.length); for (let i = 0; i < H.length; i += 3) H.set([a.ahead.x * g, a.ahead.y * g, a.ahead.z * g], i); addGrid(k.sink(ch), rows + 1, n, P.slice(), (_i, j) => skins[j], { closed: true, hint: H }); }
        sweep(k.sink(ch === 'cloth' ? 'edge' : 'cloth'), Array.from({ length: n }, (_, j) => at(rows, j)), a.r * 0.035, (_p, f) => skins[Math.min(n - 1, Math.round(f * n)) % n], { closed: true, cols: 5 });
      }
      const s = k.strap('band', a.at.clone().addScaledVector(a.ahead, a.r * 0.02), a.ahead, { wide: a.r * 0.3, thick: a.r * 0.08, round: true, skin: k.skinAt }), low = s[Math.round(s.length / 2)], sk = k.skinAt(low.p), c = low.p.clone().addScaledVector(low.n, a.r * 0.05);
      for (const g of [1, -1]) {
        k.lock(c, new Vector3(g, 0.32, 0.2), { len: a.r * 0.62, wide: a.r * 0.19, thick: 0.4, belly: 0.72, flat: new Vector3(0, 1, 0), skin: sk, sink: 'band' });
        k.cord('band', [c, c.clone().add(new Vector3(0.16 * g, -0.26, 0.1).multiplyScalar(a.r)), c.clone().add(new Vector3(0.24 * g, -0.6, 0.06).multiplyScalar(a.r))], [a.r * 0.02, a.r * 0.085], sk, { cols: 6, up: low.n });
      }
      k.bead('band', c.clone().addScaledVector(low.n, a.r * 0.04), a.r * 0.12, sk);
    },
  },
  {
    id: 'seal-scarf', label: 'Scarf', slot: 'neck', about: 'Knitted by somebody who had no idea how long a neck is, and went on to be safe.',
    channels: { wool: { kind: 'stripe', color: '#2f7a72' }, fringe: knit('#e9c65a') },
    build(k) {
      const a = k.need('neck'), t = a.r * 0.13, z = a.ahead;
      k.strap('wool', a.at.clone().addScaledVector(z, -a.r * 0.12), z.clone().add(new Vector3(0.1, 0, 0)).normalize(), { wide: a.r * 0.52, thick: t, round: true, skin: k.skinAt });
      const s = k.strap('wool', a.at.clone().addScaledVector(z, a.r * 0.14), z.clone().add(new Vector3(-0.12, 0, 0)).normalize(), { wide: a.r * 0.46, thick: t * 1.1, off: t * 0.7, round: true, skin: k.skinAt }), q = ringAt(s, 0.4), sk = k.skinAt(q.p);
      k.bead('wool', q.p.clone().addScaledVector(q.n, t * 0.2), [a.r * 0.24, a.r * 0.27, a.r * 0.2], sk, { rows: 8, cols: 12 });
      for (const [side, len] of [[0.35, 1.5], [-0.75, 1.1]] as const) {
        const w = hang(k, q.p.clone().addScaledVector(q.n, t * 0.3), new Vector3(side * 0.6, -1, -0.35), a.r * len, t * 0.9, 6, true), end = w[w.length - 1], d = end.clone().sub(w[w.length - 2]).normalize(), e = k.flesh.onto(end), x = new Vector3().crossVectors(d, e.n).normalize();
        ribbon(k, 'wool', w, (f) => a.r * lerp(0.15, 0.25, Math.min(1, f * 2)), t * 0.4, e.n);
        for (let i = 0; i < 7; i++) { const p = end.clone().addScaledVector(x, ((i / 6) * 2 - 1) * a.r * 0.21).addScaledVector(d, -a.r * 0.02); k.lock(p, d.clone().addScaledVector(x, ((i / 6) * 2 - 1) * 0.15).addScaledVector(e.n, 0.12), { len: a.r * 0.24, wide: a.r * 0.036, thick: 0.8, droop: 0.05, skin: k.skinAt(p), sink: 'fringe', points: 3 }); }
      }
    },
  },
  {
    id: 'seal-napkin', label: 'Napkin', slot: 'neck', about: 'Tied on before the fish is so much as ordered. The embroidery is a hint.',
    channels: { linen: cloth_('#f5efdf'), hem: cloth_('#c9473d'), thread: cloth_('#3a6f94') },
    build(k) {
      const a = k.need('neck'), t = a.r * 0.05, s = k.strap('linen', a.at.clone().addScaledVector(a.ahead, -a.r * 0.05), a.ahead, { wide: a.r * 0.2, thick: t, round: true, skin: k.skinAt }), low = s[Math.round(s.length / 2)], up = low.p.clone().sub(k.flesh.onto(low.p.clone().add(new Vector3(0, -a.r, -a.r * 0.3))).p).normalize();
      const at = laid(k, 'linen', low.p.clone().addScaledVector(up, -a.r * 0.72), { r: [a.r * 0.82, a.r * 0.86], thick: t * 0.7, off: 0.004, shape: (q) => (Math.sin(q) > 0 ? boxed(4)(q) * 0.92 : 1 / (0.9 * Math.abs(Math.sin(q)) + Math.abs(Math.cos(q)))), up, hem: 'hem', edge: t * 0.55, rows: 8, cols: 36 });
      // a fish in back stitch
      const P = (u: number, v: number) => at(u, v, t * 0.25).p, fish: [number, number][] = [[0.42, 0.02], [0.28, 0.16], [0.02, 0.2], [-0.22, 0.09], [-0.42, 0.22], [-0.38, 0.02], [-0.42, -0.18], [-0.22, -0.05], [0.02, -0.16], [0.28, -0.12]];
      sweep(k.sink('thread'), fish.flatMap(([u, v], i) => { const [x, y] = fish[(i + 1) % fish.length]; return [P(u, v), P((u + x) / 2, (v + y) / 2)]; }), a.r * 0.022, k.skinAt, { closed: true, cols: 5 });
      k.bead('thread', P(0.27, 0.05), a.r * 0.035, k.skinAt(P(0.27, 0.05)), { rows: 5, cols: 7 });
      k.cord('thread', [P(0.13, 0.13), P(0.08, 0.02), P(0.13, -0.09)], a.r * 0.018, k.skinAt, { cols: 5 });
      // the knot at the nape, two ears of linen
      const top = s[0], sk = k.skinAt(top.p);
      k.bead('linen', top.p.clone().addScaledVector(top.n, t * 0.6), a.r * 0.13, sk);
      for (const g of [1, -1]) k.lock(top.p.clone().addScaledVector(top.n, t), new Vector3(g * 0.9, 0.55, -0.25), { len: a.r * 0.6, wide: a.r * 0.16, thick: 0.25, droop: 0.35, belly: 0.7, skin: sk, sink: 'linen' });
    },
  },
  {
    id: 'seal-ring', label: 'Rubber ring', slot: 'body', about: 'It swims like a torpedo and wears this all the same. Rules of the pool.',
    channels: { red: rubber('#d8492f'), white: rubber('#f3ede0'), rope: straw('#d9b877'), valve: rubber('#33383c') },
    build(k) {
      const lies = k.opt('build') === 'seal', { c, z } = along(k, lies ? 5.35 : 5.0), n = 64, q = k.ring(c, z, n, 0, false), R = 0.23 * q.reduce((a, e) => a + e.p.distanceTo(c), 0) / n + 0.008, skin = k.trunkAt(ringAt(q, 0).p.clone().lerp(c, 0.3));
      // (a ring is a ring: as round as what is in it allows)
      const most = Math.max(...q.map((e) => e.p.distanceTo(c))), mid = q.map((e) => { const d = e.p.clone().sub(c), l = d.length(); return c.clone().addScaledVector(d, (lerp(l, most, 0.45) + R * 0.86) / l); });
      tyre(k, ['red', 'white'], 8, mid, z, R, skin);
      // the rope, held by four bands
      const out = (i: number, more: number): Vector3 => { const p = mid[((i % n) + n) % n]; return p.clone().addScaledVector(p.clone().sub(c).normalize(), R + more); }, grip = [0, 1, 2, 3].map((i) => i * 16 + 4);
      for (const g of grip) {
        const p = mid[g], o = p.clone().sub(c).normalize();
        for (const e of [-1, 1]) { const u = mid[(g + e * 2 + n) % n]; sweep(k.sink('rope'), Array.from({ length: 16 }, (_, i) => { const b = (i / 16) * TAU; return u.clone().addScaledVector(u.clone().sub(c).normalize(), Math.cos(b) * R * 1.04).addScaledVector(z, Math.sin(b) * R * 1.04); }), R * 0.09, skin, { closed: true, cols: 6 }); }
        k.bead('rope', p.clone().addScaledVector(o, R * 1.06), R * 0.2, skin);
        k.cord('rope', [0, 4, 8, 12, 16].map((d, i) => out(g + d, R * (0.1 + 0.42 * Math.sin((i / 4) * Math.PI)))), R * 0.09, skin, { cols: 6 });
      }
      const v = mid[56].clone().addScaledVector(z, R * 0.98);
      k.cord('valve', [v, v.clone().addScaledVector(z, R * 0.22)], R * 0.16, skin);
    },
  },
  {
    id: 'seal-captain', label: "Captain's coat", slot: 'body', about: 'Navy cloth, two rows of brass and gold on the shoulders. He went down with nothing: he swam.',
    channels: { cloth: cloth_('#27365c'), braid: cloth_('#d9b04e'), button: metal('#d8b152'), collar: cloth_('#a83236'), shirt: cloth_('#f2ecdd') },
    build(k) {
      const lies = k.opt('build') === 'seal', secs = (lies ? [[1.7, 82, 0.012], [2.6, 86, 0.012], [3.5, 80, 0.013], [4.1, 72, 0.016], [4.75, 128, 0.014], [5.1, 180, 0.012], [6.0, 180, 0.01]] : [[1.9, 82, 0.012], [2.8, 86, 0.012], [3.5, 80, 0.014], [4.0, 74, 0.018], [4.6, 128, 0.014], [4.95, 180, 0.012], [5.9, 180, 0.01]]).map(([f, a, off]) => { const { c, z } = along(k, f); return { c, z, off: off * 0.7, arc: [-a, a] as [number, number] }; });
      const t = 0.007, { grid, nor } = drape(k, 'cloth', secs, { thick: t, rows: 26, cols: 48, hem: 'braid', limbs: false, skin: k.trunkAt }), nc = grid[0].length - 1, last = grid.length - 1;
      // where it closes: the lapels, two rows of buttons
      const front = (row: number, deg: number): RingPoint => { const j = ((deg + 180) / 360) * nc, a = Math.floor(clamp(j, 0, nc - 1)), g = grid[row], o = nor[row]; return { p: g[a].clone().lerp(g[a + 1], j - a), n: o[a].clone().lerp(o[a + 1], j - a).normalize() }; }, r = k.need('neck').r;
      for (const row of [last - 5, last - 3, last - 1]) for (const g of [1, -1]) { const q = front(row, g * 158); stud(k, 'button', q, r * 0.1); }
      k.cord('braid', [last, last - 2, last - 4, last - 6].map((row) => { const q = front(row, 179.5); return q.p.addScaledVector(q.n, 0.002); }), [0.0035, 0.007], k.trunkAt, { up: front(last - 3, 180).n });
      // a standing collar with its braid, a piece of shirt in it
      const { c, z } = along(k, 6.05);
      k.strap('collar', c, z, { wide: r * 0.42, thick: r * 0.11, off: 0.006, skin: k.skinAt });
      k.strap('braid', c.clone().addScaledVector(z, r * 0.2), z, { wide: r * 0.09, thick: r * 0.17, off: 0.004, round: true, skin: k.skinAt });
      k.strap('shirt', c.clone().addScaledVector(z, r * 0.29), z, { wide: r * 0.14, thick: r * 0.09, off: 0.003, round: true, skin: k.skinAt });
      // the shoulders: a board, a brush of gold thread
      const { c: sc, z: sz } = along(k, lies ? 4.5 : 4.45);
      k.sides((g) => {
        const q = ringAt(k.ring(sc, sz, 48, 0.012 + t), g * 0.155), at = laid(k, 'braid', q.p, { r: [r * 0.4, r * 0.34], thick: 0.008, off: 0.014 + t, up: sz, shape: boxed(3), rows: 4, cols: 20, trunk: true, skin: k.trunkAt }), sk = k.trunkAt(q.p);
        for (let i = 0; i < 13; i++) { const a = lerp(-1.15, 1.15, i / 12), e = at(-Math.cos(a) * 0.98, Math.sin(a) * 0.98), d = q.n.clone().multiplyScalar(-0.25).add(new Vector3(g * 0.75, -0.75, 0)); k.lock(e.p.clone().addScaledVector(e.n, -0.003), d, { len: r * 0.42, wide: r * 0.055, thick: 0.9, droop: 0.25, belly: 0.5, skin: sk, sink: 'braid', points: 3 }); }
        stud(k, 'button', at(0.45, 0, 0.004), r * 0.07, sk);
      });
      // half a belt behind, with a button at each end
      const row = Math.round(last * 0.3), half = Array.from({ length: 13 }, (_, i) => front(row, lerp(-46, 46, i / 12)));
      ribbon(k, 'cloth', half.map((q) => q.p.clone().addScaledVector(q.n, 0.004)), r * 0.1, 0.0045, half[6].n, k.trunkAt);
      for (const i of [0, 12]) stud(k, 'button', { p: half[i].p.clone().addScaledVector(half[i].n, 0.008), n: half[i].n }, r * 0.075);
    },
  },
];

registerSpecies({
  id: 'seal',
  label: 'Seal',
  about: 'A sausage on land and a bird under water, with the biggest eyes on the beach.',
  group: 'cold',
  plan: 'quadruped',
  scale: 1.5,
  sliders: {
    trunk: { label: 'Length', min: 0.75, max: 1.35 },
    bulk: { label: 'Fat', min: 0.65, max: 1.35 },
    neck: { label: 'Neck', min: 0.7, max: 1.5 },
    head: { label: 'Head', min: 0.7, max: 1.5 },
    muzzle: { label: 'Muzzle', min: 0.6, max: 2.2 },
    eyes: { label: 'Eyes', min: 0.6, max: 1.35 },
    whiskers: { label: 'Whiskers', min: 0.4, max: 1.8 },
    flippers: { label: 'Flippers', min: 0.7, max: 1.4 },
    nose: { label: 'Trunk of a nose', min: 0, max: 1.5, def: 0 },
    tusks: { label: 'Tusks', min: 0, max: 1.6, def: 0 },
    folds: { label: 'Folds of hide', min: 0, max: 1.5, def: 0.2 },
    fluff: { label: 'Fluff', min: 0, max: 1.5, def: 0 },
  },
  options: { build: { label: 'Build', values: ['seal', 'sealion', 'walrus'] } },
  patterns: ['spots', 'blotches', 'plain', 'white', 'harp', 'counter', 'scars', 'mane', 'hide'],
  shapedBy: ['pattern'],
  colors: { coat: '#9aa3a8', back: '#737d85', belly: '#d9d6c8', spot: '#434a52', ring: '#cfd2cb', mark: '#2c2b30', dark: '#3b4046', flipper: '#6b747b', pad: '#c9c7ba', eyes: '#2a1b14', nose: '#26262b', mouth: '#6b3a40', tongue: '#d97f86', tusk: '#f1e6c9' },
  breeds: {
    harbour: { label: 'Harbour seal', about: 'Round, spotted and curious: the head that watches from between the moored boats.' },
    grey: { label: 'Grey seal', about: 'Bigger, with a long straight nose and a coat like wet rock.', size: 1.3, body: { muzzle: 1.45, head: 0.95, eyes: 0.88, trunk: 1.06, folds: 0.5 }, pattern: 'blotches', colors: { coat: '#7d8076', back: '#54584f', belly: '#aaa796', spot: '#33352f', ring: '#c4c1ae', flipper: '#4c4f49', pad: '#97968a', dark: '#2b2c29' } },
    harp: { label: 'Harp seal', about: 'Silver, with a black face and a black harp on its back.', size: 1.08, body: { bulk: 1.04, muzzle: 0.95 }, pattern: 'harp', colors: { coat: '#cdd2cf', back: '#c2c9c8', belly: '#ecebe0', mark: '#2a2a30', flipper: '#8f979a', dark: '#4b5054' } },
    pup: { label: 'White pup', about: 'Three weeks old, all eyes and wool, and waiting to be fed.', size: 0.56, body: { head: 1.34, muzzle: 0.7, eyes: 1.12, trunk: 0.82, bulk: 0.98, neck: 0.78, flippers: 0.92, whiskers: 0.7, fluff: 1, folds: 0 }, pattern: 'white', colors: { coat: '#f4efdf', back: '#f7f3e6', belly: '#e6dcc2', flipper: '#d9cfb8', pad: '#efe7d3', dark: '#a89a80', nose: '#1f1f24' } },
    leopard: { label: 'Leopard seal', about: 'Long, lean and wide in the jaw: the only one the penguins are afraid of.', size: 1.85, body: { trunk: 1.24, bulk: 0.82, neck: 1.3, head: 1.22, muzzle: 2.05, eyes: 0.72, whiskers: 0.5, flippers: 1.25, folds: 0 }, pattern: 'counter', colors: { coat: '#7e8891', back: '#4c555e', belly: '#dcdcd2', spot: '#525b64', ring: '#2f363d', flipper: '#4c555e', pad: '#cfd0c8', dark: '#262c32' } },
    elephant: { label: 'Elephant seal', about: 'Three tons of bull with a trumpet for a nose, written all over by the others.', size: 2.9, body: { bulk: 1.22, head: 0.95, muzzle: 1.1, eyes: 0.72, nose: 1.1, folds: 1, whiskers: 0.6, flippers: 0.9, neck: 1.05 }, pattern: 'scars', colors: { coat: '#8d7560', back: '#6e5a4a', belly: '#b49a7c', mark: '#c58d78', ring: '#dcbfa2', flipper: '#5d4c40', pad: '#a48a70', dark: '#40332b', nose: '#33292a' } },
    sealion: { label: 'Sea lion', about: 'Walks on its hands, barks like a dog and would do anything for a herring.', size: 1.35, options: { build: 'sealion' }, gaits: { walk: { stride: 1.1, time: 1.35 }, gallop: { stride: 1.75, time: 0.85 } }, body: { muzzle: 1.3, eyes: 0.95 }, pattern: 'plain', colors: { coat: '#7a5238', back: '#5f3d2a', belly: '#99704d', flipper: '#3a2a24', pad: '#8c6446', dark: '#2f201a', nose: '#241c1b' } },
    furseal: { label: 'Fur seal', about: 'A pointed face, long ears and a grizzled cape over the shoulders.', size: 1.05, options: { build: 'sealion' }, gaits: { walk: { stride: 1.1, time: 1.35 }, gallop: { stride: 1.75, time: 0.85 } }, body: { muzzle: 1.05, head: 0.98, whiskers: 1.5, fluff: 0.95, bulk: 0.98, flippers: 1.15, trunk: 0.94 }, pattern: 'mane', colors: { coat: '#6d5f56', back: '#4c423d', belly: '#b9a183', ring: '#cbbfae', flipper: '#2f2927', pad: '#a08a72', dark: '#372e2b' } },
    walrus: { label: 'Walrus', about: 'A heap of folded leather with two teeth and a moustache, and nothing on earth to do.', size: 1.9, options: { build: 'walrus' }, gaits: { walk: { stride: 1.05, time: 1.7 }, gallop: { stride: 1.6, time: 1.05 } }, body: { tusks: 1, folds: 1.1, muzzle: 0.8, whiskers: 1 }, pattern: 'hide', colors: { coat: '#a9745a', back: '#8d5e4a', belly: '#c79680', dark: '#5f3b30', flipper: '#6f4839', pad: '#d3aa8c', nose: '#4a2f2b', eyes: '#3a2218' } },
  },
  channels: { eyeWhite: { kind: 'eye', color: '#5a4438' }, whisker: { kind: 'plastic', color: '#efe8d6', ink: false }, tusk: { kind: 'plastic', color: 'tusk' }, nose: { kind: 'rubber', color: 'nose' }, nostril: { kind: 'eye', color: '#120f12' }, tongue: { kind: 'skin', color: 'tongue' }, claw: { kind: 'leather', color: '#2c2a2b' } },
  jawOpen: 8,
  lidShut: 84,
  fur: { len: 0.032, gap: 0.0095, much: 0.2, dark: 0.22, light: 0.16 },
  manner: { neck: 0, head: 0 },
  skeleton,
  flesh,
  paint,
  parts,
  fine: (_x, y, z, k) => (z > k.j('Neck3')[2] && y > k.j('Head')[1] - 0.12 ? 2.2 : 1),
  gaits: {
    walk: { time: 1.75, stride: 1.35, down: 0.56, lift: [0.24, 0.12], flex: [0, 0], curl: 0, tip: 12, bob: undefined, sway: 0, roll: 0, bend: 0, nod: undefined, ahead: [0.06, 0] },
    gallop: { time: 0.98, stride: 2.05, down: 0.42, lift: [0.3, 0.2], flex: [0, 0], curl: 0, tip: 16, carry: 0, bob: undefined, pitch: undefined, arch: undefined, sway: 0, roll: 0, bend: 0, nod: undefined, ahead: [-0.05, 0] },
    stalk: { time: 2.6, stride: 1.1, down: 0.66, lift: [0.16, 0.08], flex: [0, 0], curl: 0, tip: 8, carry: 0, bob: undefined, sway: 0, roll: 0, bend: 0, nod: undefined },
  },
  wear: WEAR,
  clips: Object.fromEntries(Object.entries(CLIPS).map(([n, c]) => [n, c && c.fn ? { ...c, fn: (p, t, u, a) => (c.fn!(p, t, u, a), settle(p, a, 0.012, (walks(a) ? 0.045 : 0.065) * a.body.flippers)) } : c])),
});
