import { fights } from '../clips/fight';
import { Matrix4, Vector3 } from 'three';
import { addGrid, sweep } from '../../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../../core/math';
import { ball, lathe } from '../../core/prims';
import { carried, QUADRUPED } from '../clips/quadruped';
import { after, backbone, bloom, boss, chart, chin, clearAway, clip, D, drape, EGG_LOOKS, eggBones, eggShell, face, facingTo, hatching, headFrame, hide, hoop, horn, hornsOf, jawFrame, jingle, lash, legBars, legOf, Line, mix3, MOUTH, NOD, onHide, OPEN, P, plate, scale, seat, skullFlesh, skullParts, stud, swivel, thorn, tri, Y, Z } from '../dinosaurs';
import type { Head, Skull } from '../dinosaurs';
import { stride } from '../gait';
import type { Gait } from '../gait';
import type { Kit } from '../kit';
import { cells, edge, noise } from '../paint';
import type { RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import { quadruped, Skel, V3, YZ } from '../skel';
import { registerSpecies } from '../types';
import type { AnimalClip, ClipContext, Traits, WearDef } from '../types';
import { backBetween, buckle } from '../wear';

const ID = 'hornface', NECK = 3, TAIL = 8;
type Build = 'horned' | 'plated' | 'armoured';

// ---- its shape ----------------------------------------------------------------------------------------------------------------------------------
const SKULLS: Record<Build, Skull> = {
  // a deep wedge that ends in a parrot's beak
  horned: { top: [P(-0.014, 0.004, 0.052, 0.05, 0.046), P(0.035, 0.008, 0.06, 0.05, 0.048), P(0.08, -0.002, 0.051, 0.046, 0.04), P(0.125, -0.018, 0.037, 0.041, 0.03), P(0.158, -0.034, 0.025, 0.033, 0.022), P(0.18, -0.053, 0.0145, 0.023, 0.017)], low: [P(0.012, -0.062, 0.045, 0.022, 0.026), P(0.07, -0.062, 0.038, 0.02, 0.023), P(0.12, -0.066, 0.028, 0.015, 0.02), P(0.15, -0.07, 0.018, 0.011, 0.015), P(0.165, -0.071, 0.0105, 0.008, 0.009)], corner: 0.082, eye: [0.055, 0.016, 0.06], eyeR: 0.0145, look: [0.92, 0.04, 0.36], nostril: [0.029, -0.014, 0.137], nr: 0.0085, hinge: [-0.036, 0], brow: 0.6, cheek: 0.9 },
  // small, narrow and close to the ferns
  plated: { top: [P(-0.01, 0.004, 0.036, 0.034, 0.032), P(0.035, 0.008, 0.041, 0.034, 0.034), P(0.08, 0, 0.032, 0.028, 0.028), P(0.125, -0.01, 0.024, 0.021, 0.02), P(0.155, -0.018, 0.017, 0.013, 0.0125)], low: [P(0.012, -0.043, 0.032, 0.017, 0.018), P(0.07, -0.043, 0.027, 0.015, 0.016), P(0.115, -0.04, 0.021, 0.012, 0.0135), P(0.145, -0.039, 0.0135, 0.0085, 0.0095)], corner: 0.07, eye: [0.036, 0.013, 0.062], eyeR: 0.0145, look: [0.92, 0.08, 0.36], nostril: [0.016, -0.004, 0.128], nr: 0.0045, hinge: [-0.026, 0.002], brow: 0.4, cheek: 0.7 },
  // as broad as it is long, and flat
  armoured: { top: [P(-0.012, 0.004, 0.068, 0.04, 0.04), P(0.035, 0.008, 0.072, 0.042, 0.042), P(0.08, 0, 0.06, 0.038, 0.036), P(0.12, -0.01, 0.046, 0.031, 0.028), P(0.148, -0.02, 0.032, 0.02, 0.018)], low: [P(0.012, -0.049, 0.056, 0.019, 0.022), P(0.07, -0.049, 0.047, 0.017, 0.02), P(0.115, -0.047, 0.036, 0.014, 0.0155), P(0.138, -0.046, 0.024, 0.01, 0.011)], corner: 0.068, eye: [0.065, 0.013, 0.058], eyeR: 0.0135, look: [0.9, 0.1, 0.42], nostril: [0.028, -0.004, 0.132], nr: 0.007, hinge: [-0.03, 0], brow: 0.8, cheek: 0.6 },
};
interface Frame {
  hips: YZ; loin: YZ; body: YZ; chest: YZ; root: YZ; head: YZ; tail: YZ; long: number; drop: number; hs: number;
  hind: [number, number, number, number, number, number]; fore: [number, number, number, number, number]; fx: number; hx: number;
  /** The trunk at rump, hips, loin, middle, chest and shoulders: half its width, up and down from the bone. */
  trunk: V3[]; neck: V3; tailR: [number, number, number]; leg: number;
}
const FRAMES: Record<Build, Frame> = {
  horned: { hips: [0.43, -0.17], loin: [0.437, -0.085], body: [0.42, 0], chest: [0.385, 0.12], root: [0.378, 0.175], head: [0.388, 0.262], tail: [0.415, -0.245], long: 0.46, drop: 0.17, hs: 1.95, hind: [0.38, 0.235, 0.105, 0, 0.03, -0.026], fore: [0.325, 0.2, 0.09, -0.03, -0.006], fx: 0.1, hx: 0.086, trunk: [[0.098, 0.082, 0.1], [0.134, 0.1, 0.135], [0.158, 0.106, 0.166], [0.17, 0.108, 0.176], [0.152, 0.106, 0.15], [0.118, 0.1, 0.12]], neck: [0.112, 0.1, 0.104], tailR: [0.08, 0.011, 1.05], leg: 1 },
  plated: { hips: [0.5, -0.14], loin: [0.528, -0.055], body: [0.495, 0.035], chest: [0.405, 0.125], root: [0.355, 0.175], head: [0.285, 0.33], tail: [0.478, -0.215], long: 0.62, drop: 0.1, hs: 1.2, hind: [0.43, 0.265, 0.115, 0, 0.03, -0.024], fore: [0.3, 0.185, 0.085, -0.03, -0.006], fx: 0.082, hx: 0.074, trunk: [[0.088, 0.078, 0.1], [0.12, 0.088, 0.15], [0.136, 0.086, 0.19], [0.14, 0.086, 0.186], [0.122, 0.084, 0.142], [0.09, 0.078, 0.1]], neck: [0.082, 0.062, 0.048], tailR: [0.082, 0.014, 0.95], leg: 1 },
  armoured: { hips: [0.32, -0.16], loin: [0.332, -0.075], body: [0.326, 0.01], chest: [0.3, 0.115], root: [0.288, 0.17], head: [0.272, 0.25], tail: [0.302, -0.24], long: 0.56, drop: 0.05, hs: 1.42, hind: [0.262, 0.17, 0.08, 0, 0.026, -0.02], fore: [0.24, 0.155, 0.072, -0.026, -0.006], fx: 0.125, hx: 0.12, trunk: [[0.12, 0.066, 0.075], [0.175, 0.082, 0.104], [0.205, 0.088, 0.124], [0.214, 0.088, 0.13], [0.182, 0.084, 0.112], [0.132, 0.076, 0.09]], neck: [0.108, 0.082, 0.076], tailR: [0.088, 0.03, 0.8], leg: 0.94 },
};
interface Body extends Head { w: number; L: Line; eyes: number; kind: Build; fr: Frame; tail: (f: number) => number; leg: number; frill: number }
const bodies = new WeakMap<Skel, Body>();
const B = (p: { skel: Skel }): Body => bodies.get(p.skel)!;

function skeleton(t: Traits): Skel {
  const b = t.body, kind = t.options.build as Build, F = FRAMES[kind], w = b.bulk, hs = F.hs * b.head * (1 + 0.13 * t.toon), foot = 0.034, tr = b.trunk, l = b.legs, up = (y: number) => foot + (y - foot) * l, lift = up(F.body[0]) - F.body[0], Q = ([y, z]: YZ): YZ => [y + lift, z * tr];
  const root = Q(F.root), head0 = Q(F.head), long = lerp(1, b.neck, 1), head: YZ = [root[0] + (head0[0] - root[0]) * long, root[1] + (F.head[1] - F.root[1]) * long], neck: YZ[] = Array.from({ length: NECK }, (_, i) => { const f = i / NECK; return [lerp(root[0], head[0], f) + 0.012 * Math.sin(Math.PI * f), lerp(root[1], head[1], f)]; });
  const tz = Q(F.tail), tail: YZ[] = Array.from({ length: TAIL + 1 }, (_, i) => { const f = i / TAIL; return [tz[0] - F.drop * b.tail * l * Math.sin(Math.min(1, f * 1.15) * Math.PI * 0.5) + (kind === 'plated' ? 0.12 * f * f * b.tail : 0), tz[1] - F.long * b.tail * f]; });
  const k0 = SKULLS[kind], z = (v: number) => (v < 0.08 ? v : 0.08 + (v - 0.08) * b.snout), skull: Skull = { ...k0, top: k0.top.map((q) => ({ ...q, z: z(q.z) })), low: k0.low.map((q) => ({ ...q, z: z(q.z) })), corner: z(k0.corner), nostril: [k0.nostril[0], k0.nostril[1], z(k0.nostril[2])], eyeR: k0.eyeR * 1.1 * b.eyes, brow: k0.brow * (1 - 0.8 * smoothstep(1.05, 1.3, b.eyes)) };
  const H = headFrame([0, ...head], hs, NOD), J = jawFrame(H, skull.hinge, OPEN), yz = (p: V3): YZ => [p[1], p[2]], [hp, kn, ho, z0, zk, zh] = F.hind, [sh, el, wr, ze, zw] = F.fore, zs = (F.chest[1] + 0.012) * tr, zb = (F.hips[1] + 0.005) * tr, wide = 0.35 + 0.65 * w;
  const s = quadruped({
    body: Q(F.body), loin: Q(F.loin), hips: Q(F.hips), chest: Q(F.chest), neck, head, jaw: yz(H(0, ...skull.hinge)), tail,
    fore: { x: F.fx * wide, blade: [up(sh + 0.085), zs - 0.02], shoulder: [up(sh), zs], elbow: [up(el), zs + ze], wrist: [up(wr), zs + zw], ball: [foot, zs + 0.004] },
    hind: { x: F.hx * wide, hip: [up(hp), zb + z0], knee: [up(kn), zb + zk], hock: [up(ho), zb + zh], ball: [foot, zb - 0.002] },
    eye: H(...skull.eye),
  });
  s.bone('Tongue', 'Jaw', J(0, -0.045, 0.05)).bone('Tongue2', 'Tongue', J(0, -0.045, 0.085));
  const [r0, r1, pow] = F.tailR, G = lerp(0.35, 1, w);
  bodies.set(s, { hs, H, J, skull, w, eyes: b.eyes, leg: l, kind, fr: F, frill: t.options.frill === 'none' || kind !== 'horned' ? 0 : b.frill, L: new Line(s, (n) => (/Neck|Head|Tail/.test(n) ? 0 : 0.045 * w)), tail: (f) => (r0 * G - r1) * Math.pow(1 - f, pow) + r1 * lerp(0.7, 1, w) });
  if (t.options.egg === 'shell') eggBones(s, { r: 0.38, h: 0.46, rim: 4 });
  MOUTH.set(s, new Vector3(...H(0, -0.055, skull.top[skull.top.length - 1].z)));
  return s;
}

// ---- its flesh --------------------------------------------------------------------------------------------------------------------------------------
function flesh(k: Kit): void {
  const f = k.flesh, b = B(k), { w, H, fr: F, kind, hs } = b, G = lerp(0.3, 1, w), V = lerp(0.6, 1, w), j = ['Hips', 'Loin', 'Body', 'Chest'].map((n) => k.j(n)), lg = 1.1 * lerp(0.62, 1, w) * F.leg, T = F.trunk.map(([x, u, d]) => [x * G, u * V, d * V] as V3), [hi, lo, bo, ch] = j;
  f.cell = 0.0128;
  f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.05, e: kind === 'armoured' ? 2.3 : 2, keys: [
    { p: [0, hi[1] - 0.012, hi[2] - 0.07], r: T[0] }, { p: [0, hi[1] - 0.02, hi[2]], r: T[1] }, { p: [0, lo[1] - 0.034, lo[2]], r: T[2] }, { p: [0, bo[1] - 0.034, bo[2]], r: T[3] }, { p: [0, ch[1] - 0.026, ch[2] - 0.006], r: T[4] }, { p: [0, ch[1] - 0.012, ch[2] + 0.052], r: T[5] },
  ] });
  const names = k.skel.roles.neck, nk = names.map((n) => k.j(n)), N = nk.length, [n0, n1, n2] = F.neck;
  f.tube({ part: 'neck', bones: ['Chest', ...names, 'Head'], k: 0.045, keys: [
    { p: [0, ch[1] - 0.01, ch[2] + 0.03], r: [n0 * G, n0 * G * 0.95, n0 * G * 1.05] },
    ...nk.map((p, i) => { const r = lerp(n1 * G, n2 * lerp(G, hs / F.hs, 0.6), i / N); return { p: [0, p[1] - 0.004, p[2]] as V3, r: [r * 0.95, r, r * 1.05] as V3 }; }),
    { p: H(0, 0, 0.002), r: n2 * lerp(G, hs / F.hs, 0.6) * 0.96 },
  ] });
  const tail = k.skel.roles.tail, end = k.j(tail[TAIL - 1]), last = k.j(tail[TAIL - 2]), flat = kind === 'armoured' ? 1.18 : 0.92;
  f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.045, keys: [
    { p: [0, hi[1] - 0.022, hi[2] - 0.05], r: [T[0][0] * 0.96, T[0][1], T[0][2]] },
    ...tail.map((n, i) => { const r = b.tail((i + 0.2) / TAIL); return { p: k.j(n), r: [r * flat, r, r * 1.05] as V3 }; }),
    { p: [0, 2 * end[1] - last[1], 2 * end[2] - last[2]], r: Math.max(0.008, b.tail(1) * 0.8) },
  ] });
  if (k.opt('end') === 'club') {
    // bone grown over the last joints of the tail: a lobe on each side and a knob behind
    const c = 1.32 * Math.max(0.2, k.b('spikes')), e: V3 = [0, 2 * end[1] - last[1], 2 * end[2] - last[2]];
    f.both(() => f.ball({ part: 'club', bone: tail[TAIL - 1], at: [0.047 * c, e[1], e[2] + 0.012], r: [0.055 * c, 0.042 * c, 0.068 * c], k: 0.012 }));
    f.ball({ part: 'club', bone: tail[TAIL - 1], at: [0, e[1] - 0.002, e[2] - 0.045 * c], r: [0.046 * c, 0.036 * c, 0.042 * c], k: 0.012 });
  }
  skullFlesh(k, b, 0.003);

  const Lj = (n: string) => k.j('Left' + n), sp: V3 = [1, 0, 0];
  f.both(() => {
    const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map(Lj), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map(Lj);
    f.limb('fore', 0.042, () => {
      f.tube({ part: 'arm', bones: ['Chest', 'LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], k: 0.022, cap: 0.3, side: sp, keys: [
        { p: [sh[0] * 0.78, sh[1] + 0.07, sh[2] - 0.016], r: [0.044 * G, 0.066 * G] }, { p: [sh[0] * 1.02, sh[1] + 0.004, sh[2]], r: [0.056 * lg, 0.076 * lg] }, { p: [el[0] + 0.01, el[1], el[2]], r: [0.045 * lg, 0.056 * lg] }, { p: mix3(el, wr, 0.55, 0.004), r: [0.038 * lg, 0.042 * lg] }, { p: wr, r: [0.037 * lg, 0.039 * lg] }, { p: [ba[0], 0.046, ba[2] + 0.002], r: [0.043 * lg, 0.046 * lg] }, { p: [ba[0], 0.018, ba[2] + 0.007], r: [0.05 * lg, 0.054 * lg] },
      ] });
    });
    f.limb('hind', 0.048, () => {
      f.tube({ part: 'thigh', bones: ['Hips', 'LeftThigh', 'LeftShin', 'LeftFoot', 'LeftToe'], k: 0.022, cap: 0.3, side: sp, keys: [
        { p: [hp[0] * 0.76, hp[1] + 0.045, hp[2] - 0.004], r: [0.05 * G, 0.085 * G] }, { p: [hp[0] * 1.0, hp[1] - 0.02, hp[2] + 0.008], r: [0.066 * lg, 0.098 * lg] }, { p: [kn[0], kn[1], kn[2] - 0.004], r: [0.053 * lg, 0.066 * lg] }, { p: mix3(kn, ho, 0.55), r: [0.043 * lg, 0.05 * lg] }, { p: ho, r: [0.041 * lg, 0.045 * lg] }, { p: [bt[0], 0.048, bt[2] + 0.002], r: [0.046 * lg, 0.05 * lg] }, { p: [bt[0], 0.018, bt[2] + 0.009], r: [0.053 * lg, 0.06 * lg] },
      ] });
    });
    for (const [q, r, bk] of [[el, 0.052, 1], [kn, 0.062, 1], [wr, 0.039, 0], [ho, 0.045, 0]] as const) for (const o of bk ? [-0.016, 0.004] : [0.01, -0.008]) f.crease([[q[0] - r * lg * 0.5, q[1] + o, q[2] + r * lg * 0.95], [q[0] + r * lg * 0.62, q[1] + o + 0.004, q[2] + r * lg * 0.75], [q[0] + r * lg * 0.95, q[1] + o + 0.002, q[2] - r * lg * 0.1]], 0.0095, 0.0042);
    f.crease([[sh[0] * 0.8, sh[1] + 0.085, sh[2] - 0.066 * G], [sh[0] + 0.022, sh[1] + 0.01, sh[2] - 0.076 * lg], [el[0] + 0.035, el[1] + 0.03, el[2] - 0.046 * lg]], 0.0145, 0.0065);
    f.crease([[hp[0] * 0.8, hp[1] + 0.085, hp[2] + 0.06 * G], [hp[0] + 0.034, hp[1] - 0.005, hp[2] + 0.1 * lg], [kn[0] + 0.034, kn[1] + 0.03, kn[2] + 0.06 * lg]], 0.0145, 0.0065);
    // ribs, and the folds where the neck goes into the shoulders
    if (kind !== 'armoured') for (let i = 0; i < 4; i++) { const z = bo[2] + 0.07 - 0.043 * i; f.crease([[T[3][0] * 0.62, bo[1] + 0.02, z + 0.014], [T[3][0] * 0.99, bo[1] - 0.05, z], [T[3][0] * 0.8, bo[1] - 0.034 - T[3][2] * 0.66, z - 0.018]], 0.012, -0.0032); }
    f.crease([[n0 * G * 0.5, ch[1] + n0 * 0.75, ch[2] + 0.055], [n0 * G * 1.02, ch[1] - 0.01, ch[2] + 0.066], [n0 * G * 0.6, ch[1] - n0 * 0.95, ch[2] + 0.055]], 0.012, 0.0046);
    if (kind === 'horned') {
      // the bone the brow horns stand on, and the cheek drawn out to a point
      if (/three|brow/.test(k.opt('horns'))) f.ball({ part: 'brow', bone: 'Head', at: H(0.04, 0.05, 0.05), r: [0.02 * hs, 0.018 * hs, 0.024 * hs], k: 0.012 * hs });
      f.ball({ part: 'cheek', bone: 'Head', at: H(0.062, -0.046, 0.022), r: [0.02 * hs, 0.018 * hs, 0.026 * hs], k: 0.012 * hs });
      if (b.frill) f.tube({ part: 'neck', bones: ['Head'], k: 0.02 * hs, keys: [{ p: H(0, 0.02, 0.012), r: [0.05 * hs, 0.036 * hs] }, { p: H(0, 0.028, -0.022), r: [0.052 * hs, 0.03 * hs] }] });
    }
  });
  f.finer('y', -0.01, 0.045, 1.2);
  f.finer('z', H(0, 0, 0.03)[2], H(0, 0, 0.19)[2], kind === 'horned' ? 1.5 : 1.8);
  f.finer('y', H(0, -0.08, 0.02)[1], H(0, 0.05, 0.02)[1], 1.25);
}

// ---- the frill -----------------------------------------------------------------------------------------------------------------------------------------
/** How far round it goes, degrees from straight up, and how it is built up from the skull: up and back, its sides bent forward again like a collar. */
const ROUND = 118, FY = 0.012, FZ = 0.006, LEAN = 44;
const edgeOf = (deg: number, form: string, f: number): number => {
  const a = Math.abs(deg), low = smoothstep(70, ROUND, a);
  const r = form === 'heart' ? 0.128 + 0.03 * Math.exp(-(((a - 30) / 24) ** 2)) - 0.014 * Math.exp(-((a / 12) ** 2)) : form === 'square' ? 0.12 + 0.034 * Math.exp(-(((a - 38) / 20) ** 2)) : 0.132 + 0.016 * Math.cos(2 * a * D);
  return 1.16 * f * r * lerp(1, 0.62, low);
};
function frillPoint(b: Body, deg: number, r: number, big: number, off = 0): V3 {
  const a = deg * D, s = Math.sin(a), c = Math.cos(a), v = r / big, y = r * c * (c > 0 ? Math.cos(LEAN * D) * 1.12 : 0.9), z = -r * (Math.max(0, c) * Math.sin(LEAN * D) + 0.42 * s * s) + 0.16 * big * v * v * Math.abs(s);
  return b.H(r * s * 1.02, FY + y + off * Math.sin(LEAN * D), FZ + z + off * Math.cos(LEAN * D));
}
/** A place of the frill by its own measures, from where it is: degrees from straight up (its left over 0), and how far out, 1 at the edge. */
function frillAt(p: Spot, b: Body, form: string): { deg: number; f: number } {
  const o = b.H(0, FY, FZ), x = (p.x - o[0]) / b.hs / 1.02, y = (p.y - o[1]) / b.hs, u = y > 0 ? y / (Math.cos(LEAN * D) * 1.12) : y / 0.9, deg = Math.atan2(x, u) / D;
  return { deg, f: Math.hypot(x, u) / edgeOf(deg, form, b.frill) };
}
function frill(k: Kit): void {
  const b = B(k), form = k.opt('frill'), hs = b.hs, skin = k.on('Head'), nc = k.n(104), rows = k.n(26), spikes = k.b('spikes');
  if (!b.frill) return;
  const big = 0.17 * b.frill, hem = (deg: number) => edgeOf(deg, form, b.frill) * (1 + (form === 'spiked' ? 0 : 0.035) * (Math.abs(Math.sin(deg * 9 * D)) - 0.6));
  k.coat('frill', (s) => {
    for (const g of [1, -1]) {
      const nr = g > 0 ? rows : Math.ceil(rows / 3), pts = new Float32Array((nr + 1) * (nc + 1) * 3), hint = new Float32Array(pts.length);
      for (let i = 0; i <= nr; i++) for (let j = 0; j <= nc; j++) {
        // thin like a plate, thicker along the edge, and ridges that run out to it
        const v = Math.pow(i / nr, 0.85), deg = lerp(-ROUND, ROUND, j / nc), r = lerp(0.035, hem(deg), v), t = i === nr ? 0 : 0.0065 + 0.0055 * Math.exp(-(((v - 0.9) / 0.09) ** 2)) + 0.002 * Math.max(0, Math.cos(deg * 9 * D)) * v, q = frillPoint(b, deg, r, big, g * t), n = (i * (nc + 1) + j) * 3;
        pts.set(q, n);
        hint.set([0, 0.7 * g, 0.7 * g], n);
      }
      addGrid(s, nr + 1, nc + 1, pts, () => skin, { hint });
    }
  });
  // what is set along its edge
  const out = (deg: number, len: number, r: number, lean: number, wide_ = 0, curl = 0): void => {
    const e = hem(deg), a = v3(frillPoint(b, deg, e * 0.93, big)), d = v3(frillPoint(b, deg, e, big)).sub(v3(frillPoint(b, deg, e * 0.8, big))).normalize(), l = len * hs, side = Math.sign(deg) || 1;
    const m = a.clone().addScaledVector(d, l * 0.5).add(new Vector3(side * wide_ * l * 0.5, lean * l * 0.18, 0)), z = a.clone().addScaledVector(d, l).add(new Vector3(side * wide_ * l, lean * l, curl * l));
    if (len > 0.04) horn(k, [a, m, z], r * hs, skin, { cols: 8, steps: 7 }); else k.spike('horn', [a, m, z], r * hs, skin, { cols: 8, steps: 7 });
  };
  const n = form === 'spiked' ? 0 : 9;
  if (form !== 'spiked') for (let i = -n; i <= n; i++) { const deg = (i + 0.5) * 12.3; if (Math.abs(deg) < ROUND - 3) out(deg, 0.024, 0.0125, 0); }
  if (form === 'spiked' && spikes > 0.05) k.sides((s) => { for (const [deg, l, wd] of [[15, 0.15, 0.1], [41, 0.135, 0.22], [68, 0.1, 0.2], [93, 0.062, 0.1]] as const) out(deg * s, l * spikes, 0.0165 * lerp(0.7, 1, spikes), 0.1, wd); });
  if (form === 'heart' && spikes > 0.05) k.sides((s) => out(30 * s, 0.075 * spikes, 0.0165, -0.45, 0.1, 0.75));
  if (form === 'square' && spikes > 0.05) k.sides((s) => { out(37 * s, 0.13 * spikes, 0.0175, 0.05, 0.42); out(66 * s, 0.05 * spikes, 0.0125, 0, 0.2); });
}
const v3 = (p: V3): Vector3 => new Vector3(...p);

// ---- its coat ------------------------------------------------------------------------------------------------------------------------------------------
const seen = (t: Traits): Body => chart(ID, t, (u) => bodies.get(skeleton(u))!);
function paintFrill(p: Spot, c: Record<string, RGB>, t: Traits, b: Body): void {
  const form = t.options.frill, { deg, f } = frillAt(p, b, form), a = Math.abs(deg), q = cells(p.x, p.y, p.z, 0.02 * lerp(0.75, 1, b.frill), 8, 0.7), id = q.id, gap = q.d2 - q.d, front = p.nz * 0.75 + p.ny * 0.5 > 0;
  p.set(front ? c.frill : c.back);
  if (front) {
    const v = f + 0.03 * (id - 0.5);
    if (t.pattern === 'saddled' || t.pattern === 'spotted') {
      // a pair of eyes that are none
      const d = Math.hypot((a - 40) * 0.0125, v - 0.6) + 0.02 * (id - 0.5), e = Math.hypot((a - 88) * 0.012, v - 0.62);
      p.mix(c.rim, edge(0.36, d, 0.02)).mix(c.mark, edge(0.28, d, 0.02)).mix(c.eyespot, edge(0.13, d, 0.02));
      if (e < 0.24) p.mix(e < 0.15 ? c.mark : c.rim, 1);
    } else if (t.pattern === 'barred' || t.pattern === 'banded') {
      const w = tri(deg / (t.pattern === 'barred' ? 27 : 36) + 0.5) + 0.06 * (id - 0.5), m = w - lerp(0.72, 0.34, smoothstep(0.25, 1, v));
      if (v > 0.3 && m > -0.09) p.mix(m > 0 ? c.mark : c.rim, 1);
    } else if (t.pattern === 'toothed') {
      const m = v - 0.45 - 0.3 * tri(deg / 30 + 0.5);
      if (m > -0.05) p.mix(m > 0 ? c.mark : c.rim, 1);
    }
    p.mix(c.coat, edge(0.34 + 0.05 * (id - 0.5), v, 0.02));
  }
  const m = f > 0.875;
  if (m) p.set(c.rim);
  p.tone(0.94 + 0.11 * id).mix(c.ink, 0.42 * (1 - edge(gap, 0.1, 0.09)) * (m ? 0.4 : 1)).mix(c.ink, 0.75 * (1 - edge(Math.abs(f - 0.875), 0.007, 0.007)));
}
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const b = seen(t), part = p.part, leg = part === 'thigh' || part === 'arm';
  if (p.on === 'frill') return paintFrill(p, c, t, b);
  if (p.on === 'plate' || p.on === 'plateRim') {
    if (b.kind === 'armoured') { p.set(c.plate).tone(0.9 + 0.2 * noise(p.x, p.y, p.z, 0.045, 3)).mix(c.rim, 0.55 * edge(p.ny, 0.72, 0.2)); return; }
    // dark at the root, veins that spread from it, and a bright edge
    const o = b.L.on(p.x, p.y, p.z), v = o.over - 0.1 + 0.03 * noise(p.x, p.y, p.z, 0.05, 3), n = noise(p.y * 0.6, p.z * 1.8, p.x > 0 ? 3 : 9, 0.05, 11);
    if (p.on === 'plateRim') { p.set(c.rim).tone(0.96 + 0.08 * hash(Math.floor(p.z / 0.02))); return; }
    p.set(c.plate).mix(c.mark, edge(0.055, v, 0.03)).mix(c.mark, 0.62 * edge(0.035, Math.abs(n - 0.5), 0.02) * edge(0.2, v, 0.09));
    return;
  }
  if (p.on === 'spine') { p.set(c.frill).tone(0.95 + 0.12 * noise(p.x, p.y, p.z, 0.03, 3)); return; }
  if (part === 'club') { p.set(c.back).mix(c.plate, 0.55).tone(0.84 + 0.3 * noise(p.x, p.y, p.z, 0.05, 5)).mix(c.ink, 0.4 * edge(noise(p.x, p.y, p.z, 0.02, 8), 0.66, 0.06)); return; }
  if (p.on === 'lid' || part === 'head' || part === 'jaw' || part === 'brow' || part === 'cheek') return face(p, c, b, { band: t.options.mask !== 'none', beak: b.skull.top[b.skull.top.length - 1].z - (b.kind === 'horned' ? 0.045 * t.body.snout : 0.03), ear: 0.075, size: 0.0155 * lerp(1, b.hs, 0.7) });
  const top = 0.27 * b.leg + 0.05 * (hash(Math.floor(p.z / 0.024) + 7 * Math.floor(p.x / 0.03)) - 0.5);
  hide(p, c, b.L, t, { size: leg ? 0.026 : 0.031, back: 50, light: -14, belly: -42, tile: 0.045, ink: 0.9 }, undefined, leg && (p.y < top || p.side * p.nx < 0.2));
  if (leg) { legBars(p, c, t, 0.08, 0.085, 0.26 * b.leg); if (p.y < 0.047) p.mix(c.foot, edge(0.047 - p.y, 0.004 * (1 + scale.id), 0.004)); if (p.y < 0.005) p.mix(c.ink, 0.4); }
}

// ---- what is not skin ------------------------------------------------------------------------------------------------------------------------------
function parts(k: Kit): void {
  const b = B(k), { H, hs, kind } = b, lg = 1.1 * lerp(0.62, 1, b.w) * b.fr.leg, Lj = (n: string) => k.j('Left' + n), head = k.on('Head'), horns = k.opt('horns'), hn = k.b('horns'), spikes = k.b('spikes');
  skullParts(k, b, { round: true, lid: 12 });
  k.sides((s, side) => {
    const nail = (on: string, c: V3, r: [number, number], a: number, z: number) => { const d = new Vector3(Math.sin(a * D) * s, 0, Math.cos(a * D)); k.bead('claw', new Vector3(c[0] * s + d.x * r[0], 0.013 * z, c[2] + d.z * r[1]), [0.0135 * z, 0.0145 * z, 0.0105 * z], k.on(side + on), { turn: [0, a * s, 0], rows: 6, cols: 9 }); };
    for (const a of [-40, 0, 40]) nail('Toe', [Lj('Toe')[0], 0, Lj('Toe')[2] + 0.009], [0.05 * lg, 0.056 * lg], a, lg);
    for (const a of [-46, -8, 30, 66]) nail('Paw', [Lj('Paw')[0], 0, Lj('Paw')[2] + 0.007], [0.047 * lg, 0.05 * lg], a, lg * 0.84);
  });
  if (kind === 'horned') {
    frill(k);
    if (/three|brow/.test(horns) && hn > 0.05) k.sides((s) => horn(k, [H(0.041 * s, 0.05, 0.05), H((0.041 + 0.012 * hn) * s, 0.055 + 0.05 * hn, 0.058 + 0.022 * hn), H((0.041 + 0.024 * hn) * s, 0.055 + 0.088 * hn, 0.062 + 0.075 * hn), H((0.041 + 0.024 * hn) * s, 0.055 + 0.112 * hn, 0.064 + 0.148 * hn)], 0.0192 * hs * lerp(0.7, 1, Math.min(1, hn)), head, { cols: 11, steps: 10 }));
    const nose = horns === 'three' ? 0.5 : horns === 'nose' ? 1.2 : horns === 'bump' ? 0.22 : 0, z = b.skull.nostril[2] - 0.012;
    if (nose && hn > 0.05) { const n = nose * hn, y = -0.018 + 0.036; horn(k, [H(0, y, z), H(0, y + 0.05 * n, z + 0.02 * n), H(0, y + 0.098 * n, z + 0.026 * n), H(0, y + 0.138 * n, z + 0.02 * n)], 0.0175 * hs * lerp(0.55, 1, Math.min(1, n)), head, { cols: 10, steps: 9, flat: 0.8 }); }
    const cheek = lerp(0.45, 1, clamp(hn, 0, 1));
    k.sides((s) => horn(k, [H(0.07 * s, -0.048, 0.02), H((0.07 + 0.018 * cheek) * s, -0.048 - 0.014 * cheek, 0.016), H((0.07 + 0.028 * cheek) * s, -0.048 - 0.032 * cheek, 0.008)], 0.0125 * hs, head, { cols: 8, steps: 4 }));
  }
  const { c: line, way, f } = backbone(k), at = (v: number, round: number, side: number) => onHide(k, line(v), way(v), round, side, true);
  if (kind === 'plated' && k.b('plates') > 0.05) {
    // two rows, one a half step behind the other, from the neck to the spikes: the greatest over the hips
    const n = k.b('plates'), N = 19;
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1), v = lerp(f.Tail6 + 0.012, f.Head - 0.022, u), s = i % 2 ? 1 : -1, g = Math.exp(-(((v - f.Loin - 0.012) / (v < f.Loin ? 0.2 : 0.235)) ** 2)), h = n * lerp(0.03, 0.185, g), wd = Math.max(0.026, h * 0.86) * (0.9 + 0.2 * hash(i * 3.1)), d = way(v), q = at(v, 76, s);
      if (!q) continue;
      const up = new Vector3(0.24 * s, 0, 0).addScaledVector(new Vector3().crossVectors(d, new Vector3(1, 0, 0)).normalize(), 1).normalize(), pt = [[0.5, -0.12], [0.55, 0.26], [0.4, 0.62], [0.02, 1.0], [-0.3, 0.72], [-0.54, 0.3], [-0.46, -0.12]] as const;
      plate(k, 'plate', q.p.clone().addScaledVector(up, -0.004), up, d, pt.map(([a, e]) => [a * wd, e * h] as [number, number]), 0.0085 + 0.018 * h, k.skinAt(q.p));
    }
  }
  if (k.opt('end') === 'spikes' && spikes > 0.05) k.sides((s) => { for (const [v, l] of [[lerp(f.Tail7, f.Tail6, 0.45), 1], [lerp(f.Tail8, f.Tail7, 0.35), 0.92]] as const) { const q = at(v, 34, s); if (q) thorn(k, 'horn', q, 0.165 * l * spikes, 0.0175, 0.55, { cols: 9 }); } });
  if (k.opt('end') === 'bristles') for (let i = 0; i < 15; i++) { const v = lerp(f.Tail7, f.Tail1, i / 14), d = way(v), q = at(v, 90, 1), l = spikes * 0.1 * Math.sin(Math.PI * clamp(0.12 + 0.8 * (i / 14), 0, 1)) * (0.85 + 0.3 * hash(i)); if (q && l > 0.004) k.lock(q.p.clone().addScaledVector(q.n, -0.006), q.n.clone().addScaledVector(d, -0.9), { len: l, wide: 0.0135, thick: 0.5, flat: d, on: 'spine', points: 5, belly: 0.05, droop: 0.12 }); }
  if (kind === 'armoured') {
    // rows of bone across the back, keeled; half rings over the neck; spikes that stand out from the flank; horns at the corners of the skull
    const n = k.b('plates'), r0 = 0.0265 * lerp(0.75, 1, n);
    if (n > 0.05) {
      for (const [round, m, size, off] of [[73, 15, 1, 0], [47, 14, 0.96, 0.5], [22, 11, 0.8, 0]] as const) k.sides((s) => { for (let i = 0; i < m; i++) { const v = lerp(f.Tail6, f.Neck1 - 0.012, (i + 0.5 * off + 0.2) / m), q = at(v, round, s), z = size * (v < f.Tail1 ? lerp(0.45, 0.85, (v - f.Tail6) / (f.Tail1 - f.Tail6)) : 1) * (0.88 + 0.24 * hash(i * 1.7 + round)); if (q) boss(k, 'plate', q, r0 * z, 1.25, r0 * z * (0.5 + 0.45 * n), 0.8 * n); } });
      for (const [v, w] of [[f.Neck1 + 0.008, 1], [f.Neck3 + 0.004, 0.88]] as const) for (const [round, s] of [[90, 1], [52, 1], [52, -1], [18, 1], [18, -1]] as const) { const q = at(v, round, s); if (q) boss(k, 'plate', q, 0.034 * w, 0.72, 0.021 * n * w, 0.8 * n); }
    }
    if (spikes > 0.05) k.sides((s) => { for (let i = 0; i < 7; i++) { const u = i / 6, v = lerp(f.Tail2, f.Chest + 0.022, u), q = at(v, 2 + 4 * u, s); if (q) thorn(k, 'horn', { ...q, n: q.n.clone().lerp(new Vector3(s, 0.05, 0), 0.7).normalize() }, spikes * lerp(0.04, 0.1, Math.pow(u, 0.8)), 0.014 + 0.009 * u, 0.28, { cols: 8 }); } });
    if (hn > 0.05) k.sides((s) => { horn(k, [H(0.05 * s, 0.026, -0.004), H((0.056 + 0.016 * hn) * s, 0.03 + 0.012 * hn, -0.006 - 0.018 * hn), H((0.06 + 0.034 * hn) * s, 0.034 + 0.018 * hn, -0.01 - 0.044 * hn)], 0.017 * hs, head, { cols: 9, steps: 5 }); horn(k, [H(0.058 * s, -0.024, 0.006), H((0.066 + 0.018 * hn) * s, -0.03 - 0.008 * hn, 0.002), H((0.068 + 0.038 * hn) * s, -0.034 - 0.018 * hn, -0.008 - 0.012 * hn)], 0.0145 * hs, head, { cols: 9, steps: 5 }); });
  }
  eggShell(k);
  const by = k.j('Body'), t = onHide(k, new Vector3(0, by[1], by[2]), new Vector3(0, 0, 1), 90);
  // (the tip of the beak: what comes to the ground first)
  const e = b.skull.top[b.skull.top.length - 1];
  k.anchor('nose', { bone: 'Head', at: v3(H(0, e.y, e.z + 0.6 * e.w)), up: [0, 0.3, 1], ahead: [0, 0, 1] });
  if (kind === 'horned') {
    // (a collar goes behind the frill, where the neck comes out of the shoulders)
    const a = v3(k.j('Chest')), n = v3(k.j('Neck1')), p = a.lerp(n, 0.8), g = k.ring(p, new Vector3(0, 0.12, 1), 12);
    k.anchor('neck', { bone: 'Chest', at: p, ahead: [0, 0.12, 1], up: [0, 1, -0.12], r: g.reduce((m, q) => m + q.p.distanceTo(p), 0) / 12 });
  }
  if (t) k.anchor('rider', { bone: 'Body', at: t.p, r: 0.12 * b.w });
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------------
const horned = (p: APose): boolean => B(p).kind === 'horned';
/** The tail as each of them carries it: a balance, a flail held ready, or a pole with a weight at its end that hardly bends. */
const wagTail = (p: APose, much: number, at: number, turns = 0.35): void => { const k = B(p).kind, m = k === 'armoured' ? 0.55 : k === 'plated' ? 0.8 : 1; lash(p, (f) => much * m * wave(at - turns * f), (f) => 0.2 * much * m * wave(at * 2 - turns * f)); };
/** The head let down with the horns ahead, `k` of the way: what it does before it means it. */
function aim(p: APose, k: number, more = 0): void {
  p.y -= 0.05 * k;
  p.up -= 5 * k;
  if (horned(p)) p.neck({ up: (-20 - more) * k }).head({ up: (-26 - more) * k }); else p.neck({ up: -8 * k }).head({ up: -10 * k });
}
/** Down on its haunches, the forehand propped up. */
function haunch(p: APose, k: number): void {
  const F = B(p).kind, low = F === 'armoured';
  p.y -= (low ? 0.36 : 0.42) * k;
  p.z -= 0.05 * k;
  p.up += (low ? 14 : F === 'plated' ? 27 : 19) * k;
  p.leg('H', { ahead: 0.36 * k, out: 0.18 * k, splay: 24 * k, lay: 0.55 * k });
  p.leg('F', { ahead: -0.02 * k, out: 0.04 * k });
  p.head({ up: (low ? -8 : -14) * k });
  // (a pole with a hammer at its end is held off the ground, a tail lies on it)
  if (low) p.turn(p.skel.roles.tail[0], 15 * k); else lash(p, () => 0, () => 1.4 * k);
}
function rest(p: APose, k: number): void {
  const d = smoothstep(0, 1, k), F = B(p).kind;
  p.lie = d;
  p.sink = -(F === 'plated' ? 0.09 : 0.075) * d;
  const F0 = B(p).fr, L = legOf(p.skel), h0 = p.skel.j('Hips'), c0 = p.skel.j('Chest'), lift = F === 'plated' ? Math.atan2(h0[1] - c0[1], c0[2] - h0[2]) / D - 6 : 0;
  p.leg('H', { lay: d, ahead: 0.32 * d, out: 0.24 * d, splay: 32 * d, toe: 8 * d });
  p.leg('F', { lay: d, ahead: 0.4 * d, out: 0.14 * d, splay: 12 * d });
  // (the hips of a plate-back are far over its shoulders: lying, it is level)
  p.up += lift * d;
  if (lift) { p.neck({ up: 10 * d }); p.turn(p.skel.roles.tail[0], 0.7 * lift * d); }
  drape(p, d, p.skel.at[0].y + p.y * L - 0.034 - F0.trunk[3][2] * lerp(0.6, 1, B(p).w) + p.sink * L, (f) => B(p).tail(f) + (F === 'armoured' && f > 0.7 ? 0.05 : 0.022));
}
/** The chin on the ground, the head a little to its side. */
function sleepy(p: APose, k: number, a: ClipContext): void { p.muzzle = { k, y: 0.05, pitch: B(p).eyes > 1.3 ? 6 : horned(p) ? -14 : -6, bend: a.manner.bend }; p.neck({ left: 14 * k, up: (B(p).eyes > 1.3 ? 58 : 26) * k }).head({ left: 10 * k, tilt: 5 * k }); lash(p, (f) => (B(p).kind === 'armoured' ? 3 : 6) * f * k); }
/** The hind end thrown round and the tail after it: `w` wound up to its left, `h(f)` how far the blow has gone at a place of the tail. */
function swing(p: APose, w: number, h: (f: number) => number): void {
  const stiff = B(p).kind === 'armoured' ? 0.75 : 1, b = h(0);
  swivel(p, -9 * w + 20 * b, 'LeftHand');
  p.hips(0, -10 * w + 16 * b);
  p.spine({ left: 10 * w - 12 * b });
  lash(p, (f) => stiff * (12 * w * (0.6 + 0.5 * f) - 15 * h(f) * (0.7 + 0.5 * f)), (f) => 2.5 * b * (1 - f));
}
const OWN: Record<string, AnimalClip> = {
  Idle: clip('Stand', 'stand', 7, true, (p, t, u, a) => {
    carried(p, a);
    const s = wave(u);
    p.x += 0.04 * s;
    p.roll -= 1.6 * s;
    p.breathe(u * 2, 0.9);
    p.neck({ up: 2.5 * wave(u * 2 + 0.2), left: 7 * wave(u - 0.1) }).head({ left: 8 * wave(u - 0.16), tilt: 6 * wave(u + 0.1), up: 2 * wave(u * 2) });
    wagTail(p, 3.4, u);
    p.leg('HR', { ahead: 0.02, tip: 14 * hold(t, 1.2, 1.7, 3, 3.5), up: 0.02 * hold(t, 1.2, 1.7, 3, 3.5) });
    p.jaw(5 * hold(t, 4.4, 4.6, 5.6, 5.9) * (0.5 + 0.5 * wave(t * 1.6)));
    p.blink(blinks(t, 0.9, 3.4, 3.62, 5.8));
  }),
  Alert: clip('Head up', 'stand', 4, true, (p, t, u, a) => {
    carried(p, a);
    p.up += 3;
    p.neck({ up: 14, left: 8 * hold(t, 1.4, 1.6, 2.5, 2.8) }).head({ up: -2, left: 14 * hold(t, 1.4, 1.55, 2.5, 2.8), tilt: 6 * hold(t, 1.4, 1.6, 2.5, 2.8) });
    lash(p, (f) => 1.5 * wave(u - 0.3 * f), () => 1.8);
    p.breathe(u * 4, 0.7);
    p.leg('FL', { ahead: 0.06 });
    p.blink(blinks(t, 3.2));
  }),
  Walk: clip('Walk', 'move', 'walk', true, (p, _t, u, a) => {
    carried(p, a, 0.2);
    stride(p, a.gaits.walk, u);
    p.level(0.6);
    // the head is heavy: it goes over with the shoulders, and comes last
    p.head({ tilt: 4 * wave(u + 0.05), up: 1.5 * wave(u * 2 + 0.3) }).neck({ left: 3 * wave(u + 0.1) });
    wagTail(p, 4.5, u + 0.1, 0.45);
  }),
  Trot: clip('Trot', 'move', 'trot', true, (p, _t, u, a) => {
    carried(p, a, 0.6);
    p.neck({ up: 3 });
    stride(p, a.gaits.trot, u);
    p.level(0.7);
    p.head({ tilt: 2.5 * wave(u) });
    wagTail(p, 4.5, u + 0.1, 0.45);
    p.jaw(4);
  }),
  Run: clip('Run', 'move', 'gallop', true, (p, _t, u, a) => {
    carried(p, a, 1);
    p.neck({ up: -5 }).head({ up: 3 });
    stride(p, a.gaits.gallop, u);
    p.level(0.72);
    lash(p, (f) => 2 * wave(u - 0.4 * f), (f) => 1 + 2.6 * wave(u + 0.15 - 0.35 * f));
    p.jaw(9);
  }),

  SitDown: clip('Sit down', 'rest', 1.5, false, (p, t, _u, a) => (carried(p, a), haunch(p, keys(t, [[0, 0], [1.1, 1.04], [1.5, 1]]))), { into: 'Sit' }),
  Sit: clip('Sit', 'rest', 6, true, (p, t, u, a) => { carried(p, a); haunch(p, 1); p.breathe(u * 2); p.neck({ left: 9 * wave(u), up: 2 * wave(u * 2) }).head({ left: 9 * wave(u - 0.05), tilt: 7 * wave(u + 0.2) }); lash(p, (f) => 2.5 * wave(u - 0.3 * f) + 2 * f); p.jaw(5 * hold(t, 2.4, 2.6, 3.8, 4) * (0.5 + 0.5 * wave(t * 1.6))); p.blink(blinks(t, 0.8, 3.1, 5.1)); }),
  StandUp: clip('Stand up from sitting', 'rest', 1.3, false, (p, t, _u, a) => { const k = keys(t, [[0, 1], [1.0, -0.03], [1.3, 0]]); carried(p, a); haunch(p, k); p.neck({ up: -9 * hold(t, 0.05, 0.4, 0.5, 1) }); }, { into: 'Idle' }),
  LieDown: clip('Lie down', 'rest', 2.2, false, (p, t, _u, a) => { carried(p, a); rest(p, ramp(t, 0.2, 1.9)); p.up -= 8 * hold(t, 0.2, 0.8, 0.9, 1.8); p.neck({ up: 6 * hold(t, 0.2, 0.8, 0.9, 1.9) }); lash(p, (f) => 5 * f * ramp(t, 0.6, 2)); }, { into: 'Lie' }),
  Lie: clip('Lie', 'rest', 6, true, (p, t, u, a) => { carried(p, a); rest(p, 1); p.breathe(u * 2, 1.1); p.neck({ left: 10 * wave(u), up: 3 * wave(u + 0.3) }).head({ left: 9 * wave(u - 0.05), tilt: 5 * wave(u + 0.2) }); lash(p, (f) => 5 * f + 1.5 * wave(u - 0.3 * f)); p.jaw(5 * hold(t, 0.8, 1.1, 3.6, 4) * (0.5 + 0.5 * wave(t * 1.5))); p.blink(blinks(t, 0.7, 2.9, 4.8)); }),
  FallAsleep: clip('Fall asleep', 'rest', 2.8, false, (p, t, _u, a) => { carried(p, a); rest(p, 1); lash(p, (f) => 5 * f); sleepy(p, keys(t, [[0, 0], [0.7, 0.35], [1.1, 0.2], [2.4, 1]]), a); p.blink(keys(t, [[0, 0], [0.6, 0.7], [1, 0.3], [1.9, 1]])); }, { into: 'Sleep' }),
  Sleep: clip('Sleep', 'rest', 5, true, (p, _t, u, a) => { carried(p, a); rest(p, 1); lash(p, (f) => 5 * f); sleepy(p, 1, a); p.breathe(u, 2.1); p.jaw(2 + 2 * wave(u)); p.blink(1); }),
  GetUp: clip('Get up', 'rest', 1.8, false, (p, t, _u, a) => { const k = 1 - ramp(t, 0.15, 1.5); carried(p, a); rest(p, k); p.up += 8 * hold(t, 0.2, 0.7, 0.8, 1.5); lash(p, (f) => 5 * f * k); }, { into: 'Idle' }),

  Call: clip('Bellow', 'voice', 2.6, false, (p, t, _u, a) => {
    carried(p, a);
    // the breath, the bellow out of the chest with the head stretched forward, and two grunts after it
    const w = hold(t, 0.05, 0.45, 0.5, 0.75), k = hold(t, 0.5, 0.78, 1.5, 1.8), g = hold(t, 1.85, 1.95, 2.0, 2.12) + 0.7 * hold(t, 2.18, 2.27, 2.31, 2.45), jit = wave(t * 9) * hold(t, 0.7, 0.85, 1.45, 1.65);
    p.up += 3 * w + 3 * k;
    p.neck({ up: -10 * w + 15 * k + 4 * g }).head({ up: -12 * w + 13 * k + 5 * g + 0.9 * jit });
    p.y += -0.03 * w + 0.01 * k;
    p.spine({ arch: 5 * w - 4 * k });
    p.jaw(6 * w + 27 * k + 15 * g);
    p.turn('Tongue', -9 * k + 3 * jit);
    lash(p, (f) => 1.6 * jit * f, () => 2.2 * k + 1.2 * g);
    p.blink(0.55 * k);
    p.breathe(0.25 * (w + g), 1.4);
  }, { marks: { call: 0.65 } }),
  Happy: clip('Happy', 'feel', 1.8, true, (p, _t, u, a) => {
    carried(p, a);
    // from one forefoot onto the other, tossing its head
    const s = wave(u), l = Math.max(0, s), r = Math.max(0, -s);
    p.x -= 0.055 * s;
    p.y += 0.022 * Math.abs(s);
    p.roll += 2.4 * s;
    p.up += 2.5 * Math.abs(s);
    p.leg('FL', { up: 0.17 * l, flex: 44 * l, flat: 1 - 0.7 * l }).leg('FR', { up: 0.17 * r, flex: 44 * r, flat: 1 - 0.7 * r });
    p.neck({ up: 6 + 7 * wave(u * 2 + 0.1), left: -7 * s }).head({ up: 4 + 6 * wave(u * 2 - 0.02), tilt: 13 * wave(u - 0.1) });
    wagTail(p, 8, u * 2, 0.4);
    p.jaw(11 + 3 * wave(u * 4));
    p.blink(0.3);
  }),
  Scared: clip('Cower', 'feel', 2, true, (p, t, u, a) => {
    carried(p, a);
    const jit = wave(t * 12);
    // it makes itself flat: what is soft goes on the ground, what is hard stays on top
    p.y -= B(p).kind === 'armoured' ? 0.3 : 0.24;
    p.z -= 0.05;
    p.spine({ arch: 8 });
    p.leg('F', { out: 0.06 }).leg('H', { out: 0.06, ahead: 0.06 });
    p.neck({ up: -10, left: 5 * wave(u) }).head({ up: -13 + 0.8 * jit, left: 12 * wave(u + 0.05) });
    p.x += 0.005 * jit;
    lash(p, (f) => 5 + 3 * f + 0.5 * jit, () => -1.5);
    p.breathe(u * 4);
    p.look(10 * wave(u));
    p.blink(0.6 * hold(t, 1.2, 1.28, 1.36, 1.5));
  }),
  Threaten: clip('Threaten', 'fight', 2.4, true, (p, _t, u, a) => {
    carried(p, a);
    const s = wave(u);
    if (horned(p)) {
      // the frill put up like a wall, the horns from side to side, and a foot that scrapes
      const k = hold(u, 0.06, 0.16, 0.18, 0.3) + hold(u, 0.36, 0.46, 0.48, 0.6);
      aim(p, 0.7);
      p.neck({ left: 12 * s }).head({ left: 9 * wave(u - 0.04), tilt: 13 * wave(u - 0.06) });
      p.leg('FR', { ahead: 0.14 * (hold(u, 0.02, 0.12, 0.14, 0.3) + hold(u, 0.32, 0.42, 0.44, 0.6)) - 0.05, up: 0.11 * k, flex: 24 * k });
      p.jaw(9 + 3 * wave(u * 12));
      wagTail(p, 6, u * 2, 0.4);
    } else {
      // it turns what is dangerous toward whoever it is, and looks back past it
      swivel(p, 22, 'LeftHand');
      p.spine({ left: 12 });
      p.neck({ left: 26 }).head({ left: 20, up: 4 });
      lash(p, (f) => (B(p).kind === 'armoured' ? 6 : 9) * wave(u * 2 - 0.35 * f), () => 3);
      p.jaw(13 + 4 * wave(u * 10));
      p.roll += 1.5 * s;
    }
    p.breathe(u * 3, 1.2);
    p.blink(0.18);
  }),
  Attack: clip('Strike', 'fight', 1.5, false, (p, t, _u, a) => {
    carried(p, a);
    if (horned(p)) { hook(p, t); return; }
    const w = hold(t, 0, 0.5, 0.58, 0.86);
    swing(p, w, (f) => keys(t - 0.12 * f, [[0.55, 0], [0.8, 1], [1.0, 0.7], [1.42, 0]]));
    p.neck({ left: 34 * hold(t, 0.05, 0.4, 0.95, 1.4) }).head({ left: 22 * hold(t, 0.05, 0.4, 0.95, 1.4) });
    p.jaw(14 * hold(t, 0.55, 0.75, 0.95, 1.2));
  }, { marks: { hit: 0.84 } }),

  // ---- what only these do ----
  Charge: clip('Charge', 'fight', 'gallop', true, (p, _t, u, a) => {
    carried(p, a, 1);
    stride(p, { ...a.gaits.gallop, carry: (a.gaits.gallop.carry ?? 0) - 0.03 }, u);
    p.level(0.8);
    // (behind the horns there are some tons, and all of them lean on them)
    aim(p, 0.95 + 0.05 * wave(u));
    lash(p, (f) => 1.5 * wave(u - 0.4 * f), (f) => 2.6 + 2 * wave(u + 0.1 - 0.35 * f));
    p.jaw(6);
    p.blink(0.25);
  }, { speed: 1.1 }),
  PawGround: clip('Paw the ground', 'fight', 2.8, true, (p, t, u, a) => {
    carried(p, a);
    aim(p, 0.75 + 0.1 * wave(u * 2));
    const g = (t % 1.4) / 1.4, up = hold(g, 0.02, 0.2, 0.3, 0.42), id = t < 1.4 ? 'FR' : 'FL', s = t < 1.4 ? 1 : -1, w = hold(t % 1.4, 0, 0.18, 1.15, 1.4);
    p.x += 0.035 * s * w;
    p.roll -= 1.5 * s * w;
    // forward in the air, and back through the earth
    p.leg(id, { up: 0.15 * up, ahead: keys(g, [[0, 0], [0.3, 0.2], [0.44, 0.18], [0.72, -0.2], [0.8, -0.2], [1, 0]]), flex: 34 * up, curl: 20 * up, tip: 22 * hold(g, 0.45, 0.68, 0.76, 0.9) });
    p.head({ tilt: 7 * wave(u), up: 5 * hold(g, 0.4, 0.55, 0.6, 0.8) });
    p.breathe(u * 2, 1.6);
    wagTail(p, 6, u * 2, 0.4);
    p.jaw(5);
    p.blink(0.2);
  }),
  Gore: clip('Hook with the horns', 'fight', 2.4, false, (p, t, _u, a) => {
    carried(p, a);
    // two steps in, the horns under it, and up with all four legs
    const run = ramp(t, 0.45, 0.95) - ramp(t, 1.75, 2.35), z = 0.3 * run, L = ['FL', 'HR', 'FR', 'HL'];
    aim(p, hold(t, 0.05, 0.42, 0.95, 1.15), 5);
    p.z += z - 0.07 * hold(t, 0.05, 0.4, 0.45, 0.65);
    L.forEach((id, i) => { const on = 0.45 + 0.14 * i, off = 1.75 + 0.13 * i; p.shift(id, { ahead: 0.3 * (ramp(t, on, on + 0.18) - ramp(t, off, off + 0.18)), up: 0.1 * (hold(t, on, on + 0.08, on + 0.1, on + 0.18) + hold(t, off, off + 0.08, off + 0.1, off + 0.18)) }); });
    const u = keys(t, [[0.95, 0], [1.14, 1], [1.35, 0.85], [1.9, 0]]);
    p.up += 13 * u;
    p.y += 0.045 * u - 0.03 * hold(t, 0.7, 0.9, 0.95, 1.05);
    p.neck({ up: 22 * u, left: 13 * u }).head({ up: 24 * u, tilt: -20 * u, left: 6 * u });
    p.jaw(17 * hold(t, 0.9, 1.05, 1.3, 1.7));
    lash(p, (f) => 3 * u * f, () => -2.2 * u + 2 * run);
    p.blink(hold(t, 0.98, 1.05, 1.2, 1.35));
  }, { marks: { hit: 1.08 } }),
  LockHorns: clip('Lock horns', 'fight', 3, true, (p, t, u, a) => {
    carried(p, a);
    // it leans into somebody who leans as hard: forward a hand's breadth, back a hand's breadth, twisting
    const push = 0.07 * wave(u) + 0.02 * wave(u * 3 + 0.2), tw = wave(u * 2 + 0.15);
    aim(p, 1, 2);
    p.z += 0.14 + push;
    p.y -= 0.05;
    p.leg('H', { ahead: -0.16, tip: 16 }).leg('F', { ahead: -0.05, out: 0.08 });
    p.leg('HL', { ahead: -0.08 });
    p.neck({ left: 6 * wave(u + 0.1) }).head({ tilt: 13 * tw, left: 5 * wave(u + 0.05), up: 3 * wave(u * 3) });
    p.roll += 2.2 * tw;
    p.spine({ arch: 4 + 2 * wave(u) });
    lash(p, (f) => 5 * wave(u * 2 - 0.35 * f), () => 2.4);
    p.jaw(8 + 3 * wave(t * 6));
    p.breathe(u * 3, 1.4);
    p.blink(0.35 + 0.3 * wave(u * 2));
  }),
  TailSwing: clip('Swing its tail', 'fight', 2.6, false, (p, t, _u, a) => {
    carried(p, a);
    // to the one side, and back again with twice as much
    const w = hold(t, 0.05, 0.5, 0.6, 0.95) , w2 = 0.7 * hold(t, 1.02, 1.3, 1.34, 1.6);
    swing(p, w - w2, (f) => keys(t - 0.13 * f, [[0.6, 0], [0.88, 0.8], [1.2, 0.9], [1.36, 0.85], [1.68, -0.95], [1.9, -0.65], [2.4, 0]]));
    p.neck({ left: 30 * hold(t, 0.05, 0.4, 1.0, 1.4) - 34 * hold(t, 1.1, 1.45, 1.85, 2.45) }).head({ left: 20 * hold(t, 0.05, 0.4, 1.0, 1.4) - 24 * hold(t, 1.1, 1.45, 1.85, 2.45) });
    p.y -= 0.05 * hold(t, 0, 0.5, 1.9, 2.5);
    p.jaw(15 * hold(t, 1.4, 1.6, 1.8, 2.1));
  }, { marks: { hit: 0.95, back: 1.74 } }),
  ShowFrill: clip('Show its frill', 'tricks', 4.8, true, (p, t, u, a) => {
    carried(p, a);
    // the head let down so that the whole of the frill stands up over it, and turned to be seen from everywhere
    const k = hold(t, 0.2, 0.9, 3.9, 4.6), s = keys(t, [[0, 0], [1.2, 0], [1.7, 1], [2.1, 0.9], [2.8, -1], [3.2, -0.9], [3.8, 0], [4.8, 0]]);
    p.neck({ up: 4 * k, left: 16 * s }).head({ up: -40 * k, left: 12 * s, tilt: 15 * s });
    p.up += 5 * k;
    p.x += 0.03 * s;
    p.roll -= 1.6 * s;
    p.leg('FL', { up: 0.06 * hold(t, 0.9, 1.0, 1.05, 1.15) }).leg('FR', { up: 0.06 * hold(t, 2.2, 2.3, 2.35, 2.45) });
    lash(p, (f) => 5 * wave(u * 3 - 0.35 * f) * k, () => 2.4 * k);
    p.breathe(u * 3, 1.2);
    p.jaw(5 * k);
    p.blink(blinks(t, 0.4, 2.5, 4.3));
  }),
  FlushPlates: clip('Turn broadside', 'tricks', 4.8, true, (p, t, u, a) => {
    carried(p, a);
    // side on, as tall as it goes, and a shiver that runs along the back
    const k = hold(t, 0.1, 0.9, 3.9, 4.7), jit = wave(t * 9) * hold(t, 1.5, 1.8, 2.9, 3.2);
    swivel(p, 38 * k, 'LeftHand');
    p.y += 0.015 * k;
    p.spine({ arch: 6 * k });
    p.roll += (5 + 1.4 * jit) * k;
    p.neck({ left: -24 * k, up: 6 * k }).head({ left: -20 * k, up: 4 * k });
    lash(p, (f) => (7 * wave(u * 3 - 0.35 * f) - 3) * k, () => 3 * k);
    p.jaw(7 * k + 4 * hold(t, 1.8, 2, 2.6, 2.8));
    p.breathe(u * 3, 1.3);
    p.blink(blinks(t, 0.5, 3.4));
  }),
  Hunker: clip('Hunker down in its armour', 'tricks', 5, true, (p, t, u, a) => {
    carried(p, a);
    // legs, belly and chin on the ground: a stone with a hammer
    const s = hold(t, 2.4, 2.6, 2.8, 3.1);
    rest(p, 1);
    p.muzzle = { k: 0.85, y: 0.05, pitch: -4, bend: a.manner.bend };
    p.look(16 * wave(u));
    p.breathe(u * 3, 0.8);
    lash(p, (f) => 4 * wave(u * 2 - 0.3 * f) + 13 * s * f, () => 2.2);
    p.blink(Math.max(0.35, blinks(t, 0.8, 3.6)));
  }),
  ShieldYoung: clip('Stand before its young', 'tricks', 5, true, (p, t, u, a) => {
    carried(p, a);
    const s = wave(u), st = (o: number) => hold((u + o) % 1, 0.02, 0.1, 0.12, 0.2);
    // broad legs, the head low and never still; a step to the one side, a step to the other
    p.x += 0.11 * s;
    aim(p, horned(p) ? 0.6 : 0.4);
    p.leg('F', { out: 0.12 }).leg('H', { out: 0.08 });
    for (const [id, o] of [['FL', 0.8], ['HL', 0.72], ['FR', 0.3], ['HR', 0.22]] as const) p.leg(id, { up: 0.07 * st(o), flex: 14 * st(o) });
    p.neck({ left: 20 * wave(u + 0.06) }).head({ left: 15 * wave(u + 0.02), tilt: 9 * wave(u) });
    if (!horned(p)) lash(p, (f) => 9 * wave(u * 2 - 0.35 * f), () => 2.5); else wagTail(p, 6, u * 2);
    p.jaw(9 + 6 * hold(t, 2.2, 2.35, 2.9, 3.1));
    p.breathe(u * 3, 1.3);
    p.blink(blinks(t, 1.6, 4.1) + 0.1);
  }),
  Wallow: clip('Roll in the mud', 'tricks', 5, false, (p, t, _u, a) => {
    carried(p, a);
    // down, over on its side, scrubbing its back, and up again
    const d = hold(t, 0.1, 1.0, 4.0, 4.8), o = keys(t, [[0.9, 0], [1.6, 0.62], [2.0, 0.34], [2.5, 0.68], [2.9, 0.36], [3.3, 0.6], [4.0, 0]]), kick = o * wave(t * 1.6);
    rest(p, d);
    p.roll += 86 * o;
  p.sink -= 0.34 * o;
    p.leg('FL', { free: clamp(o * 2, 0, 1), joints: [18 + 22 * kick, 20, -24, -20] }).leg('HL', { free: clamp(o * 2, 0, 1), joints: [-8 - 20 * kick, -24, 26, -16] });
    p.spine({ left: 7 * wave(t * 0.9) * o });
    p.neck({ up: 12 * o, left: 14 * wave(t * 0.9) * o }).head({ tilt: 16 * wave(t * 0.9 + 0.1) * o, up: 8 * o });
    lash(p, (f) => 6 * wave(t * 1.1 - 0.35 * f) * o + 4 * f * d);
    p.jaw(15 * o);
    p.blink(0.75 * o);
  }),
  Browse: clip('Tear at a bush', 'eat', 4, true, (p, t, u, a) => {
    carried(p, a);
    // the beak shuts on a branch, the whole of it leans back until the branch gives, and it chews what it has
    const g = hold(t, 0.4, 0.6, 1.5, 1.62), pull = keys(t, [[0.6, 0], [1.45, 1], [1.58, 1.25], [1.8, 0.4], [2.3, 0], [4, 0]]), chew = hold(t, 1.8, 2, 3.6, 3.9);
    p.neck({ up: -8 + 10 * pull + 4 * chew }).head({ up: -4 + 8 * pull, tilt: 14 * pull * wave(t * 1.5) + 4 * chew * wave(t), left: 10 * wave(u) });
    p.z -= 0.07 * pull;
    p.y -= 0.04 * pull;
    p.leg('F', { ahead: 0.02 });
    p.jaw(Math.max(17 * hold(t, 0.1, 0.35, 0.4, 0.58) + 4 * g, chew * (6 + 6 * wave(t * 1.8))));
    wagTail(p, 4, u, 0.4);
    p.blink(Math.max(0.5 * hold(t, 1.3, 1.5, 1.6, 1.8), blinks(t, 2.6)));
  }),
};
/** The quick blow with the horns: down, and up to a side. */
function hook(p: APose, t: number): void {
  const w = hold(t, 0, 0.36, 0.42, 0.62), k = keys(t, [[0.42, 0], [0.66, 1], [0.86, 0.8], [1.35, 0]]);
  aim(p, w, 4);
  p.z += -0.07 * w + 0.15 * k;
  p.up += 9 * k;
  p.neck({ up: 16 * k, left: 16 * k }).head({ up: 20 * k, tilt: -22 * k, left: 10 * k });
  p.leg('FL', { ahead: 0.13 * k, up: 0.06 * hold(t, 0.4, 0.48, 0.5, 0.6) + 0.05 * hold(t, 1.05, 1.15, 1.2, 1.32) });
  p.jaw(17 * hold(t, 0.45, 0.6, 0.8, 1.1));
  lash(p, (f) => -4 * k * f, () => 1.5 * w - 1.5 * k);
  p.blink(hold(t, 0.5, 0.58, 0.72, 0.85));
}
const EGGS = hatching({
  curl: (p, k) => { p.y -= 0.3 * k; p.z -= 0.1 * k; p.leg('H', { lay: 0.6 * k, ahead: 0.24 * k, splay: 20 * k }).leg('F', { free: clamp(k * 3, 0, 1), joints: [30, 50, -50, -30] }); p.up += 66 * k; p.neck({ up: -62 * k, left: 10 * k }).head({ up: -64 * k, left: 10 * k }); },
  // on its hind legs, with its forefeet over the edge
  stand: (p, k) => { p.y += 0.5 * k; p.z -= 0.44 * k; p.up += 50 * k; if (k > 0.34) p.leg('F', { free: 1, joints: [-4, 46, -66, -30] }).leg('H', { free: 1, joints: [-30, -20, 20, -10] }); p.shift('F', { up: 0.95 * k, ahead: -0.05 * k }).shift('H', { up: 0.2 * k, ahead: -0.4 * k }); p.neck({ up: -22 * k }).head({ up: -24 * k }); },
  leap: (p, air) => { for (const l of p.skel.legs) { const g = p.legs[l.id], f = l.kind === 'fore' ? 1 : -1; g.up += 0.16 * air; g.ahead += 0.14 * f * air; g.flat = Math.min(g.flat, 1 - air); g.flex += 40 * air; g.curl += 40 * air; } },
  jaw: (p, open) => void p.jaw(open),
  after: () => {},
});
/** What a small one does when it has seen the big ones do it: it runs, trips over its own chin and sits up again. */
const TUMBLE: AnimalClip = clip('Charge head over heels', 'tricks', 3.2, false, (p, t, _u, a) => {
  carried(p, a, ramp(t, 0, 0.4));
  const v = clamp((t - 0.7) / 0.7, 0, 1), go = 1.5 * smoothstep(0.62, 1.6, t) - 1.5 * smoothstep(2.3, 3.2, t), air = hold(t, 0.6, 0.7, 1.4, 1.52), sit = hold(t, 1.42, 1.6, 2.0, 2.35), back = hold(t, 2.3, 2.45, 3.05, 3.2);
  aim(p, hold(t, 0.05, 0.4, 0.5, 0.68), 6);
  tuck(p, air, hold(t, 0.6, 0.7, 1.05, 1.3));
  // (round its own middle, over its frill)
  p.up -= 360 * smoothstep(0, 1, v);
  p.y += 1.05 * 4 * v * (1 - v) + 0.12 * air;
  p.z += go;
  haunch(p, sit);
  p.neck({ left: 14 * wave(t * 2.2) * sit }).head({ tilt: 24 * wave(t * 2.2) * sit });
  // and home again backwards, as if nothing had been
  for (const [id, o] of [['FL', 0], ['HR', 0], ['FR', 0.5], ['HL', 0.5]] as const) p.shift(id, { up: 0.1 * back * Math.max(0, wave(t * 3.2 + o)) });
  for (const l of p.skel.legs) p.shift(l.id, { ahead: go, up: 0.86 * 4 * v * (1 - v) + 0.1 * air });
  p.jaw(18 * hold(t, 0.6, 0.8, 1.4, 1.7));
  p.blink(Math.max(air, 0.8 * hold(t, 1.7, 1.75, 1.8, 1.9)));
}, { marks: { trip: 0.72, sit: 1.55 } });
/** Its legs go twice as fast as it does, but no faster than legs can. */
const ROMP: AnimalClip = { ...OWN.Charge, fn: (p, _t, u, a) => { carried(p, a, 1); stride(p, a.gaits.gallop, u); p.level(0.8); aim(p, 0.7); lash(p, (f) => 3 * wave(u - 0.4 * f), () => 3); p.jaw(10); } };
const tuck = (p: APose, k: number, head: number): void => { p.leg('F', { free: k, joints: [44, 50, -60, -40] }).leg('H', { free: k, joints: [30, -70, 60, -40] }); p.neck({ up: -26 * head }).head({ up: -30 * head }); lash(p, () => 0, () => -7 * k); };
const GAIT: Record<string, Partial<Gait>> = {
  walk: { time: 1.14, stride: 1.34, down: 0.67, carry: -0.015, lift: [0.13, 0.12], flex: [44, 12], curl: 28, tip: 22, bob: { much: 0.016, times: 2, at: 0.12 }, sway: 0.05, roll: 2.4, bend: 7, nod: { much: 2.5, times: 2, at: 0.05 } },
  trot: { time: 0.74, stride: 1.85, down: 0.5, lift: [0.18, 0.16], flex: [58, 18], curl: 38, tip: 30, carry: -0.03, bob: { much: 0.028, times: 2, at: 0.18 }, sway: 0.025, roll: 1.6, bend: 5, nod: { much: 1.5, times: 2, at: 0.1 } },
  gallop: { time: 0.56, stride: 2.7, down: 0.36, lift: [0.24, 0.24], flex: [70, 30], curl: 55, tip: 36, carry: -0.045, bob: { much: 0.045, times: 1, at: 0.3 }, pitch: { much: 4.5, at: 0.1 }, arch: { much: 3, at: 0.1 }, sway: 0.01, roll: 1, bend: 3, nod: { much: 3, times: 1, at: 0.2 } },
  stalk: { time: 2.1, stride: 1.05, down: 0.75, lift: [0.13, 0.11], flex: [40, 10], carry: -0.1, sway: 0.05, roll: 2, bend: 5 },
};
const tidy = (p: APose): void => { if (p.muzzle) p.gape *= 0.62; chin(p, B(p)); }, ALL = after({ ...QUADRUPED, ...fights(['Jab', 'Butt', 'Charge']), ...OWN }, tidy);
const HORNED_ONLY = { Charge: null, Gore: null, LockHorns: null, ShowFrill: null, PawGround: null }, HARD_ONLY = { FlushPlates: null, Hunker: null };

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
const GEAR: WearDef[] = [
  {
    id: 'hornface-saddle', label: 'Shield saddle', about: 'A saddle with a high back, two painted shields and a quiver of nothing in particular.', slot: 'back',
    channels: { pad: { kind: 'felt', color: '#7d3a32' }, trim: { kind: 'braid', color: '#e0b04e' }, leather: { kind: 'leather', color: '#94602f' }, dark: { kind: 'leather', color: '#4a2a1c' }, brass: { kind: 'metal', color: '#c9973f' }, iron: { kind: 'metal', color: '#6d7278' }, shield: { kind: 'leather', color: '#2f7f86' }, sign: { kind: 'cloth', color: '#f2dfae' }, red: { kind: 'cloth', color: '#c8452e' } },
    build(k) {
      const g = k.need('girth'), by = k.j('Body'), W = Math.abs(k.flesh.hit([0, by[1] - 0.02, by[2]], [1, 0, 0], 2, true)!.x), r = W * 0.7, z = lerp(by[2], g.at.z, 0.45), s = seat(k, z, r, { pad: 'pad', trim: 'trim', leather: 'leather', dark: 'dark', brass: 'brass', iron: 'iron' }, { long: 1.12, reach: 1.7, high: 1.1, girth: new Vector3(0, g.at.y, z + r * 0.12) }), { S, skin, t } = s;
      // the back of the seat: two posts and three slats between them, padded
      for (const q of [1, -1]) { k.cord('dark', [S(0.36 * q, 0.14, -0.96), S(0.4 * q, 0.55, -1.12), S(0.38 * q, 0.98, -1.3)], r * 0.05, skin, { cols: 8 }); k.bead('brass', S(0.38 * q, 1.03, -1.32), r * 0.078, skin, { rows: 6, cols: 10 }); }
      for (const [y, zz] of [[0.52, -1.1], [0.72, -1.18], [0.92, -1.27]] as const) k.cord('leather', [S(-0.38, y, zz), S(0, y + 0.03, zz - 0.1), S(0.38, y, zz)], [r * 0.03, r * 0.085], skin, { up: s.ahead, cols: 8 });
      // a shield on each flank behind the rider's leg, hung over the back by a strap
      const zs = s.z0 + r * 0.34, R = r * 0.5, y0 = s.top.y - r * 0.98;
      k.sides((q) => {
        const p = k.flesh.hit([0, y0, zs], [q, 0, 0], 2, true)!, n = k.flesh.normal(p.x, p.y, p.z, new Vector3(), undefined, true).setZ(0).lerp(new Vector3(q, 0, 0), 0.5).normalize(), c = p.clone().addScaledVector(n, t * 3.4 + R * 0.05), sk = k.trunkAt(p), M = facingTo(c, n, [R, R, R]).multiply(new Matrix4().makeRotationX(Math.PI / 2)), up = new Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize(), a = new Vector3().crossVectors(up, n);
        lathe(k.sink('shield'), [[0.001, -0.08], [0.6, -0.08], [1, -0.06], [1.02, 0.02], [0.97, 0.05], [0.7, 0.13], [0.3, 0.19], [0.001, 0.2]], M, sk, { cols: k.n(28) });
        hoop(k, 'dark', c.clone().addScaledVector(n, R * 0.01), n, R * 1.01, R * 0.065, sk, 26);
        const at = (d: number, f: number, h: number) => c.clone().addScaledVector(up, Math.cos(d) * f * R).addScaledVector(a, Math.sin(d) * f * R).addScaledVector(n, (0.2 - 0.15 * f * f + h) * R);
        // its sign: a sun of eight teeth
        for (let i = 0; i < 8; i++) { const d = (i / 8) * TAU; k.cord(i % 2 ? 'red' : 'sign', [at(d, 0.36, 0.01), at(d, 0.58, 0.012), at(d, 0.82, 0.01)], (f) => [R * 0.018, R * 0.13 * (1 - 0.86 * f)], sk, { up: n, cols: 6 }); stud(k, 'brass', { p: at(d + Math.PI / 8, 0.9, 0), n }, R * 0.05, R * 0.04, sk); }
        ball(k.sink('brass'), facingTo(c.clone().addScaledVector(n, R * 0.17), n, [R * 0.25, R * 0.25, R * 0.17]), sk, { rows: 7, cols: 16 }); hoop(k, 'dark', at(0, 0, -0.02), n, R * 0.27, R * 0.035, sk, 18);
        const top = k.flesh.hit([0, s.top.y - r * 0.5, zs], [0, 1, 0], 2, true)!, b0 = k.flesh.hit([0, lerp(top.y, c.y, 0.45), zs], [q, 0, 0], 2, true)!;
        k.cord('dark', [new Vector3(0, top.y + t * 2.6, zs), new Vector3(q * Math.abs(b0.x) * 0.72, lerp(top.y, b0.y, 0.34) + t * 2.6, zs), b0.clone().addScaledVector(n, t * 2.4), c.clone().addScaledVector(up, R * 0.72).addScaledVector(n, -R * 0.06)], [t * 0.5, r * 0.06], sk, { up: new Vector3(q * 0.7, 0.7, 0), cols: 6 });
      });
    },
  },
  {
    id: 'hornface-horncaps', label: 'Horn knobs', about: 'A painted ball on every point, by order of whoever sleeps next to it.', slot: 'face',
    channels: { ball: { kind: 'plastic', color: '#c8452e' }, band: { kind: 'plastic', color: '#f2dfae' }, brass: { kind: 'metal', color: '#c9973f' } },
    build(k) {
      const all = hornsOf(k), hs = B(k).hs, most = Math.max(...all.map((h) => h.len), 0.001);
      for (const h of all) {
        // (what stands out from an armoured flank is left to the saddle)
        if (h.len < 0.03 || h.len < most * 0.22 || (B(k).kind === 'armoured' && h.c(0).z < k.j('Neck1')[2])) continue;
        const { c, r, skin } = h, wide_ = (f: number) => r * lerp(1, h.tip, Math.pow(f, 1.25)), R = clamp(r * 1.12, 0.008 * hs, 0.026 * hs), p = c(0.95), d = c(1).sub(c(0.9)).normalize(), f0 = clamp(1 - (R * 2.6) / h.len, 0.45, 0.86), f1 = clamp(1 - (R * 0.5) / h.len, 0.7, 0.95);
        // a ferrule of brass, the ball on it and a light ring round the ball
        const line = [0, 0.33, 0.66, 1].map((v) => c(lerp(f0, f1, v)));
        sweep(k.sink('brass'), line, (v) => wide_(lerp(f0, f1, v)) * 1.12 + R * 0.05, skin, { cols: 12, caps: true }); hoop(k, 'brass', line[0], line[1].clone().sub(line[0]), wide_(f0) * 1.14 + R * 0.05, R * 0.11, skin, 14);
        ball(k.sink('ball'), facingTo(p, d, [R, R, R]), skin, { rows: 10, cols: 16 }); hoop(k, 'band', p, d, R * 0.985, [R * 0.2, R * 0.06], skin, 18);
        ball(k.sink('brass'), facingTo(p.clone().addScaledVector(d, R * 0.96), d, [R * 0.26, R * 0.26, R * 0.16]), skin, { rows: 5, cols: 10 });
      }
    },
  },
  {
    id: 'hornface-panniers', label: 'Market baskets', about: 'Two baskets of melons, ferns and oranges. It has been told they are not for it.', slot: 'body',
    channels: { pad: { kind: 'knit', color: '#3f7f7a' }, trim: { kind: 'braid', color: '#e6c06a' }, wicker: { kind: 'straw', color: '#c39350' }, rim: { kind: 'braid', color: '#8a5a2c' }, strap: { kind: 'leather', color: '#5a3320' }, brass: { kind: 'metal', color: '#c9973f' }, melon: { kind: 'stripe', color: '#5f9a44' }, orange: { kind: 'plastic', color: '#ee8a2c' }, leaf: { kind: 'cloth', color: '#4f8a3f' } },
    build(k) {
      const by = k.j('Body'), g = k.need('girth'), W = Math.abs(k.flesh.hit([0, by[1] - 0.02, by[2]], [1, 0, 0], 2, true)!.x), r = W * 0.82, t = r * 0.045, z = lerp(by[2], g.at.z, 0.2), topY = k.flesh.hit([0, by[1], z], [0, 1, 0], 2, true)!.y;
      const pad = k.cover('pad', backBetween(k, z - r * 0.82, z + r * 0.82), { reach: r * 1.3, over: true, off: t * 0.6, thick: t, rows: 14, cols: 28, hem: 'trim' }), C = pad[0].length - 1, low = Math.min(...pad.map((q) => Math.min(q[0].y, q[C].y)));
      clearAway(k, (p) => p.z > z - r * 0.86 && p.z < z + r * 0.86 && p.y > low);
      const s = k.strap('strap', [0, g.at.y, z], Z, { wide: r * 0.14, thick: t, off: (p) => (p.y > low ? t * 2 : t * 0.4), lie: true }), R = r * 0.42, H = r * 0.62;
      k.sides((q) => {
        const e = s[Math.round(s.length * (q > 0 ? 0.36 : 0.64))]; buckle(k, 'brass', { p: e.p, n: e.n }, r * 0.18, new Vector3().crossVectors(Z, e.n), k.trunkAt(e.p));
        const yc = topY - r * 0.52, x = Math.max(...[0, -0.5, -0.95].map((v) => Math.abs(k.flesh.hit([0, yc + v * H, z], [q, 0, 0], 2, true)?.x ?? 0))) + t * 2.4 + R * 0.8, m = new Vector3(q * x, yc, z), sk = k.trunkAt(new Vector3(q * (x - R * 0.9), yc, z)), M = new Matrix4().makeTranslation(m.x, m.y - H, m.z).scale(new Vector3(0.86, 1, 1.22));
        // a basket with a belly, woven in courses
        const prof: [number, number][] = [[0.001, 0], [R * 0.7, 0]]; for (let i = 0; i <= 14; i++) { const f = i / 14; prof.push([R * (0.74 + 0.27 * Math.sin(Math.PI * Math.pow(f, 0.8) * 0.72)) * (1 + 0.028 * (i % 2)), f * H]); }
        prof.push([R * 0.86, H], [R * 0.8, H * 0.86], [0.001, H * 0.84]); lathe(k.sink('wicker'), prof, M, sk, { cols: k.n(26) });
        const ring_ = (y: number, w: number, th: number, ch: string) => sweep(k.sink(ch), Array.from({ length: 26 }, (_, i) => new Vector3(Math.sin((i / 26) * TAU) * w, y, Math.cos((i / 26) * TAU) * w).applyMatrix4(M)), th, sk, { closed: true, cols: 6 });
        ring_(H, R * 0.93, R * 0.075, 'rim'); ring_(H * 0.5, R * 1.03, R * 0.04, 'rim'); ring_(R * 0.03, R * 0.74, R * 0.05, 'rim');
        // what is in it
        const at = (a: number, w: number, y: number) => new Vector3(Math.sin(a) * w * R, H * 0.9 + y * R, Math.cos(a) * w * R).applyMatrix4(M);
        k.bead('melon', at(0.4, 0.36, 0.24), [R * 0.4, R * 0.38, R * 0.5], sk, { rows: 9, cols: 14, turn: [20, 40 * q, 0] }); k.bead('melon', at(3.5, 0.42, 0.18), [R * 0.36, R * 0.35, R * 0.42], sk, { rows: 9, cols: 14, turn: [0, -30, 20] });
        for (const [a, w, y] of [[1.9, 0.55, 0.2], [2.5, 0.2, 0.45], [5.2, 0.55, 0.2], [4.6, 0.12, 0.5]] as const) { const p = at(a, w, y); k.bead('orange', p, R * 0.21, sk, { rows: 7, cols: 12 }); k.bead('leaf', p.clone().add(new Vector3(0, R * 0.2, 0)), [R * 0.05, R * 0.03, R * 0.05], sk, { rows: 4, cols: 6 }); }
        for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.3, p = at(a, 0.72, 0.02), d = p.clone().sub(at(a, 0, 0)).setY(0).normalize(); k.lock(p, d.clone().addScaledVector(Y, 0.9), { len: R * (0.62 + 0.3 * hash(i)), wide: R * 0.16, thick: 0.2, belly: 0.4, droop: 0.55, points: 6, skin: sk, sink: 'leaf', flat: new Vector3().crossVectors(d, Y) }); }
        // hung over the back by two straps
        for (const v of [-0.5, 0.5]) { const zz = z + v * R * 1.5, tp = k.flesh.hit([0, by[1], zz], [0, 1, 0], 2, true)!, hang = new Vector3(q * (x - R * 0.5), yc + R * 0.02, zz), sh = k.flesh.hit([0, lerp(tp.y, yc, 0.5), zz], [q, 0, 0], 2, true)!; k.cord('strap', [new Vector3(0, tp.y + t * 2.4, zz), new Vector3(q * Math.abs(sh.x) * 0.68, lerp(tp.y, sh.y, 0.3) + t * 2.6, zz), new Vector3(q * (Math.abs(sh.x) + t * 2.2), sh.y + t, zz), hang], [t * 0.5, r * 0.055], k.trunkAt, { up: new Vector3(q * 0.7, 0.7, 0), cols: 6 }); }
      });
    },
  },
  {
    id: 'hornface-frillbells', label: 'Festival bells', about: 'Red cord, brass bells and rosettes along the frill, or round the brow of those who have none. It nods on purpose.', slot: 'head',
    channels: { cord: { kind: 'braid', color: '#b8322f' }, bell: { kind: 'metal', color: '#d8a53c' }, dark: { kind: 'metal', color: '#4c3a26' }, petal: { kind: 'cloth', color: '#f2dfae' }, heart: { kind: 'cloth', color: '#2f7f94' } },
    build(k) {
      const b = B(k), hs = b.hs, skin = k.on('Head'), r = 0.0036 * hs;
      if (b.frill) {
        const form = k.opt('frill'), big = 0.17 * b.frill, at = (deg: number, f: number, off: number) => v3(frillPoint(b, deg, edgeOf(deg, form, b.frill) * f, big, off)), out = (deg: number, f: number) => new Vector3().crossVectors(at(deg + 2, f, 0).sub(at(deg - 2, f, 0)), at(deg, f + 0.04, 0).sub(at(deg, f - 0.04, 0))).normalize(), n = 9, step = 23.5;
        for (let i = 0; i < n; i++) {
          const d = (i - (n - 1) / 2) * step, p = at(d, 0.8, 0.016), o = out(d, 0.8); if (o.z < 0) o.negate();
          if (i < n - 1) k.cord('cord', Array.from({ length: 7 }, (_, j) => { const u = j / 6; return at(d + u * step, 0.8 - 0.1 * Math.sin(Math.PI * u), 0.0145); }), r, skin, { cols: 6 });
          bloom(k, p, o, 0.017 * hs * lerp(0.8, 1, b.frill), 'petal', 'heart', skin, 7);
          // (it hangs down the face of the frill, and clear of it)
          const c = p.clone().addScaledVector(o, 0.012 * hs).add(new Vector3(0, -0.012 * hs, 0)); k.cord('cord', [p, p.clone().lerp(c, 0.5).addScaledVector(o, 0.003 * hs), c], r * 0.7, skin, { cols: 5 });
          jingle(k, c, 0.0095 * hs * lerp(0.8, 1, b.frill), skin, 'bell', 'dark');
        }
        return;
      }
      const nrm = new Vector3(0, -0.2, 1).normalize(), s = k.strap('cord', b.H(0, 0, b.skull.eye[2] - b.skull.eyeR * 1.7), nrm, { wide: r * 5, thick: r * 1.3, limbs: true, lie: true, of: k.only('Head', 'Jaw'), arc: [-108, 108], skin: () => skin }), n = s.length - 1;
      for (let i = 0; i <= 8; i++) { const q = s[Math.round((i / 8) * n)]; if (i % 2 === 0) bloom(k, q.p, q.n, 0.0125 * hs, 'petal', 'heart', skin, 7); else { const c = q.p.clone().addScaledVector(q.n, r * 1.6); k.bead('dark', c, r * 1.1, skin, { rows: 5, cols: 7 }); jingle(k, c.clone().addScaledVector(q.n, 0.005 * hs), 0.0075 * hs, skin, 'bell', 'dark'); } }
    },
  },
];

registerSpecies({
  id: ID,
  label: 'Hornface',
  about: 'Dinosaurs on four legs that eat leaves and take no nonsense: horns and frills, plates and spikes, armour and a club.',
  group: 'old',
  plan: 'quadruped',
  scale: 6.4,
  sliders: {
    head: { label: 'Head', min: 0.7, max: 1.5 },
    eyes: { label: 'Eyes', min: 0.8, max: 1.6 },
    snout: { label: 'Snout', min: 0.7, max: 1.3 },
    frill: { label: 'Frill', min: 0.35, max: 1.55 },
    horns: { label: 'Horns', min: 0, max: 1.5 },
    spikes: { label: 'Spikes, or the club', min: 0, max: 1.5 },
    plates: { label: 'Plates', min: 0, max: 1.4 },
    neck: { label: 'Neck', min: 0.75, max: 1.5 },
    trunk: { label: 'Length', min: 0.8, max: 1.25 },
    bulk: { label: 'Bulk', min: 0.65, max: 1.3 },
    legs: { label: 'Legs', min: 0.7, max: 1.25 },
    tail: { label: 'Tail', min: 0.6, max: 1.35 },
  },
  options: {
    build: { label: 'Build', values: ['horned', 'plated', 'armoured'] },
    horns: { label: 'Horns', values: ['three', 'nose', 'brow', 'bump', 'none'] },
    frill: { label: 'Frill', values: ['round', 'heart', 'spiked', 'square', 'none'] },
    end: { label: 'End of the tail', values: ['plain', 'spikes', 'club', 'bristles'] },
    mask: { label: 'Mask', values: ['none', 'band'] },
    egg: { label: 'Egg to hatch from', values: ['none', 'shell'] },
  },
  patterns: ['saddled', 'banded', 'barred', 'toothed', 'spotted', 'plain'],
  colors: { coat: '#b9764a', back: '#7a4438', light: '#dcab74', belly: '#f3dfb4', mark: '#4c2f3a', rim: '#f0b45a', ink: '#2a1c22', foot: '#5c4640', frill: '#3f8f8c', eyespot: '#f6e7b8', plate: '#c98a4a', horn: '#efe0bd', beak: '#5a4a45', crest: '#3f8f8c', dome: '#c98a4a', egg: '#ecd9b8', speck: '#a9684a', eyes: '#d9a02e', mouth: '#b05f5c', throat: '#4a2028' },
  breeds: {
    threehorn: { label: 'Three-horned', about: 'Three horns, a frill like a barn door, and the last word in most conversations.' },
    onehorn: { label: 'One-horned', about: 'One horn on the nose, as long as an arm is, and two hooks that nod on its frill.', size: 0.82, body: { horns: 1.12, frill: 0.88, head: 0.98, spikes: 1.05, bulk: 0.98, tail: 1.05 }, options: { horns: 'nose', frill: 'heart', mask: 'band' }, pattern: 'banded', colors: { coat: '#6f8794', back: '#3d5468', light: '#a9bcb4', belly: '#ecead2', mark: '#263a4e', rim: '#e8c26a', foot: '#44505a', frill: '#d9713f', eyespot: '#f6e2b0', beak: '#3f444a', horn: '#e9dcc0', eyes: '#e0a83a' } },
    spikefrill: { label: 'Spiked frill', about: 'A crown of spears round its neck and a nose horn to go with it. Hugs are by appointment.', size: 0.8, body: { horns: 1.0, frill: 0.72, spikes: 1.2, head: 1.02, bulk: 0.95, trunk: 0.97 }, options: { horns: 'nose', frill: 'spiked' }, pattern: 'barred', colors: { coat: '#8c9a5a', back: '#55663c', light: '#c3c684', belly: '#f1ecc4', mark: '#33402c', rim: '#e9d27a', foot: '#4d5338', frill: '#b8433c', eyespot: '#f6e2b0', beak: '#4a4436', horn: '#f0e4c4', eyes: '#d8782a' } },
    twospike: { label: 'Two-spiked', about: 'No bigger than a sheep, with two spikes back off its frill and a row of bristles on its tail.', size: 0.34, body: { horns: 0.8, frill: 0.92, spikes: 1.1, head: 1.06, eyes: 1.22, bulk: 0.78, legs: 1.12, tail: 1.25, neck: 1.12, snout: 0.88 }, options: { horns: 'bump', frill: 'square', end: 'bristles', mask: 'band' }, clips: after({ Jump: QUADRUPED.Jump }, tidy), pattern: 'toothed', colors: { coat: '#e0b25a', back: '#6a5488', light: '#f0d48e', belly: '#fbf2d2', mark: '#574478', rim: '#f6dc9a', foot: '#6a5464', frill: '#c86a9a', eyespot: '#fbf2d2', beak: '#54465c', horn: '#f2e6cc', eyes: '#5aa6a0' } },
    plateback: { label: 'Plate-back', about: 'Plates along its back that blush when it is cross, four spikes on its tail, and a very small head to keep it all in.', size: 1.0, body: { horns: 0, frill: 0.35 }, options: { build: 'plated', horns: 'none', frill: 'none', end: 'spikes' }, manner: { bend: 24, graze: 22 }, clips: { ...HORNED_ONLY, FlushPlates: ALL.FlushPlates, Wallow: null }, pattern: 'spotted', colors: { coat: '#7f9a5c', back: '#4d6a4a', light: '#b6c480', belly: '#f0ebc4', mark: '#34503f', rim: '#f0c860', foot: '#4c5a40', plate: '#d9683c', eyespot: '#f6e2b0', beak: '#5a5440', horn: '#efe4c6', eyes: '#d9962e' } },
    clubtail: { label: 'Club-tail', about: 'A table on four legs, set with bone, that swings a hammer at whoever sits down.', size: 0.92, body: {}, options: { build: 'armoured', horns: 'brow', frill: 'none', end: 'club' }, clips: { ...HORNED_ONLY, Hunker: ALL.Hunker }, pattern: 'banded', colors: { coat: '#a08a72', back: '#6a5a58', light: '#c9b08c', belly: '#ecdcb8', mark: '#4a3c42', rim: '#dcb474', foot: '#4e443e', plate: '#d8c39a', eyespot: '#f6e2b0', beak: '#4c4440', horn: '#efe2c4', eyes: '#c9602e' } },
    hatchling: { label: 'Hatchling', about: 'A frill like a bonnet, three buttons where the horns will be, and a charge that ends in a somersault.', size: 0.12, body: { head: 1.28, eyes: 1.55, snout: 0.78, frill: 0.52, horns: 0.26, spikes: 0.4, bulk: 0.88, legs: 0.86, trunk: 0.84, tail: 0.72 }, manner: { graze: 12, tempo: 1.15 }, options: { egg: 'shell' }, clips: { ...after({ Jump: QUADRUPED.Jump, Tumble: TUMBLE, Charge: ROMP }, tidy), ...EGGS }, pattern: 'spotted', colors: { coat: '#e2a26c', back: '#c06f52', light: '#f2cc94', belly: '#fcf1d2', mark: '#9a4e48', rim: '#f8d890', foot: '#8a5c50', frill: '#7cbfae', eyespot: '#fcf1d2', beak: '#7a5c54', horn: '#f8edd2', egg: '#f0dcc0', speck: '#c07a5a', eyes: '#7a4a2a' } },
  },
  jawOpen: OPEN,
  wear: GEAR,
  channels: EGG_LOOKS,
  manner: { neck: 0, head: 0, tail: 0, tailRun: 8, wag: 6, wagRate: 0.35, graze: 27, bend: 40, low: true, tempo: 0.95 },
  skeleton,
  flesh,
  fur: null,
  paint,
  parts,
  gaits: GAIT,
  clips: { ...ALL, ...HARD_ONLY, Canter: null, Jump: null },
  fine: (_x, _y, z, k) => (z > k.j('Head')[2] - 0.02 ? 1.6 : 1),
});
