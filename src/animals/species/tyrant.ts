import { FIGHTING, fights } from '../clips/fight';
import { Matrix4, Vector3 } from 'three';
import { skinMix } from '../../core/bones';
import type { Skin } from '../../core/bones';
import { addGrid, sweep } from '../../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { ball } from '../../core/prims';
import { down, QUADRUPED } from '../clips/quadruped';
import { stride } from '../gait';
import type { Gait } from '../gait';
import type { Head, Skull } from '../dinosaurs';
import { backbone, chart, chin, claws, clearAway, clip, D, drape, EGG_LOOKS, eggBones, eggShell, face, facingTo, hatching, FIELDS, fin, headFrame, hide, hoop, jawFrame, legBars, legOf, Line, mix3, MOUTH, muzzleRing, NOD, onHide, OPEN, P, plate, plume, point, rise, roll, row, scale, seat, seek, shingles, skullFlesh, skullParts, stud, swivel, thorn, tilt, Toe, toes, tri, wide, X, Y, Z } from '../dinosaurs';
import { curve, Kit, v3 } from '../kit';
import { edge, noise } from '../paint';
import type { RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, ring, waterline, wave } from '../pose';
import { quadruped, QuadJoints, Skel, V3, YZ } from '../skel';
import { registerSpecies } from '../types';
import type { AnimalClip, ClipContext, ClipFn, Traits, WearDef } from '../types';
import { backBetween, buckle } from '../wear';

const ID = 'tyrant';

// ---- its shape ----------------------------------------------------------------------------------------------------------------------------------
const SKULLS: Record<string, Skull> = {
  // a box to break bones with
  heavy: { top: [P(-0.012, 0.004, 0.056, 0.05, 0.05), P(0.045, 0.01, 0.079, 0.056, 0.052), P(0.105, 0.008, 0.066, 0.05, 0.045), P(0.165, 0.004, 0.051, 0.044, 0.04), P(0.225, -0.002, 0.045, 0.038, 0.034), P(0.272, -0.01, 0.036, 0.028, 0.025)], low: [P(0.012, -0.07, 0.061, 0.03, 0.036), P(0.09, -0.074, 0.058, 0.032, 0.033), P(0.17, -0.067, 0.046, 0.028, 0.028), P(0.232, -0.061, 0.038, 0.024, 0.025), P(0.262, -0.056, 0.029, 0.018, 0.02)], corner: 0.05, eye: [0.0595, 0.034, 0.098], eyeR: 0.0165, look: [0.86, 0.1, 0.62], nostril: [0.027, 0.012, 0.272], nr: 0.0085, hinge: [-0.04, 0.0], teeth: [0.078, 0.272, 11, 0.034], brow: 1, cheek: 1 },
  // long, low and quick
  slim: { top: [P(-0.008, 0.006, 0.042, 0.04, 0.036), P(0.04, 0.012, 0.052, 0.042, 0.038), P(0.09, 0.006, 0.041, 0.035, 0.032), P(0.15, 0.0, 0.029, 0.026, 0.024), P(0.205, -0.004, 0.024, 0.021, 0.019), P(0.245, -0.008, 0.018, 0.016, 0.014)], low: [P(0.012, -0.05, 0.041, 0.022, 0.023), P(0.08, -0.048, 0.035, 0.02, 0.02), P(0.15, -0.04, 0.025, 0.016, 0.016), P(0.205, -0.036, 0.021, 0.014, 0.014), P(0.236, -0.034, 0.015, 0.011, 0.011)], corner: 0.055, eye: [0.041, 0.024, 0.082], eyeR: 0.0175, look: [0.84, 0.06, 0.62], nostril: [0.0155, 0.003, 0.24], nr: 0.0055, hinge: [-0.028, 0.004], teeth: [0.085, 0.236, 12, 0.017], brow: 0.7, cheek: 0.6 },
  // short and high, a bulldog's
  short: { top: [P(-0.012, 0.004, 0.056, 0.052, 0.05), P(0.04, 0.014, 0.072, 0.062, 0.056), P(0.095, 0.014, 0.062, 0.058, 0.052), P(0.145, 0.008, 0.05, 0.052, 0.046), P(0.19, -0.004, 0.041, 0.042, 0.034), P(0.215, -0.014, 0.032, 0.03, 0.024)], low: [P(0.012, -0.068, 0.054, 0.026, 0.028), P(0.08, -0.07, 0.048, 0.026, 0.024), P(0.15, -0.062, 0.038, 0.022, 0.02), P(0.198, -0.052, 0.029, 0.017, 0.016)], corner: 0.045, eye: [0.056, 0.036, 0.082], eyeR: 0.0165, look: [0.86, 0.06, 0.62], nostril: [0.027, 0.012, 0.212], nr: 0.0075, hinge: [-0.042, 0.0], teeth: [0.07, 0.205, 10, 0.024], brow: 0.5, cheek: 0.8 },
  // a crocodile's, for fish
  long: { top: [P(-0.012, 0.004, 0.048, 0.045, 0.042), P(0.045, 0.01, 0.058, 0.045, 0.042), P(0.105, 0.0, 0.043, 0.034, 0.034), P(0.18, -0.01, 0.0285, 0.024, 0.025), P(0.26, -0.018, 0.0225, 0.019, 0.02), P(0.315, -0.022, 0.026, 0.02, 0.0215), P(0.36, -0.027, 0.022, 0.016, 0.0165)], low: [P(0.012, -0.058, 0.047, 0.024, 0.026), P(0.1, -0.058, 0.038, 0.023, 0.023), P(0.18, -0.054, 0.025, 0.0165, 0.018), P(0.26, -0.053, 0.0205, 0.014, 0.0155), P(0.315, -0.057, 0.024, 0.014, 0.017), P(0.35, -0.056, 0.0195, 0.012, 0.0135)], corner: 0.05, eye: [0.046, 0.03, 0.09], eyeR: 0.015, look: [0.86, 0.14, 0.58], nostril: [0.021, 0.004, 0.232], nr: 0.0055, hinge: [-0.034, 0.0], teeth: [0.09, 0.352, 17, 0.0215], brow: 0.6, cheek: 0.7 },
  // a small toothless one with a beak
  beaked: { top: [P(-0.006, 0.006, 0.037, 0.037, 0.034), P(0.035, 0.014, 0.046, 0.041, 0.038), P(0.075, 0.008, 0.038, 0.034, 0.032), P(0.12, 0.0, 0.0245, 0.022, 0.021), P(0.165, -0.008, 0.019, 0.015, 0.0125), P(0.19, -0.0135, 0.0125, 0.009, 0.007)], low: [P(0.012, -0.042, 0.034, 0.018, 0.017), P(0.07, -0.038, 0.027, 0.015, 0.014), P(0.12, -0.03, 0.019, 0.011, 0.011), P(0.165, -0.0275, 0.015, 0.008, 0.0085), P(0.183, -0.026, 0.0105, 0.0065, 0.007)], corner: 0.062, eye: [0.0355, 0.022, 0.066], eyeR: 0.0215, look: [0.94, 0.05, 0.42], nostril: [0.0145, 0.005, 0.142], nr: 0.005, hinge: [-0.022, 0.004], brow: 0.35, cheek: 0.3 },
  // a skull as thick as a fist is wide
  domed: { top: [P(-0.012, 0.01, 0.055, 0.05, 0.045), P(0.04, 0.02, 0.064, 0.056, 0.05), P(0.085, 0.01, 0.053, 0.046, 0.044), P(0.13, -0.006, 0.037, 0.03, 0.03), P(0.17, -0.016, 0.028, 0.022, 0.021), P(0.192, -0.022, 0.0205, 0.015, 0.014)], low: [P(0.012, -0.052, 0.045, 0.021, 0.021), P(0.07, -0.05, 0.038, 0.019, 0.018), P(0.13, -0.045, 0.027, 0.014, 0.015), P(0.17, -0.043, 0.021, 0.011, 0.012), P(0.184, -0.042, 0.0155, 0.009, 0.0095)], corner: 0.07, eye: [0.051, 0.014, 0.078], eyeR: 0.018, look: [0.88, 0.02, 0.55], nostril: [0.021, -0.006, 0.166], nr: 0.0055, hinge: [-0.028, 0.0], teeth: [0.16, 0.18, 2, 0.01], brow: 0.45, cheek: 0.7 },
  // a duck's bill on a horse's face
  billed: { top: [P(-0.012, 0.004, 0.046, 0.045, 0.043), P(0.045, 0.01, 0.058, 0.048, 0.048), P(0.105, 0.0, 0.045, 0.043, 0.042), P(0.17, -0.014, 0.036, 0.031, 0.028), P(0.228, -0.028, 0.046, 0.022, 0.0175), P(0.27, -0.038, 0.049, 0.0145, 0.0125), P(0.292, -0.045, 0.04, 0.009, 0.0085)], low: [P(0.012, -0.062, 0.045, 0.022, 0.026), P(0.09, -0.063, 0.036, 0.02, 0.022), P(0.17, -0.058, 0.028, 0.0145, 0.0165), P(0.225, -0.058, 0.037, 0.011, 0.0125), P(0.265, -0.0605, 0.039, 0.009, 0.0095)], corner: 0.105, eye: [0.048, 0.026, 0.082], eyeR: 0.0185, look: [0.92, 0.05, 0.44], nostril: [0.02, -0.004, 0.222], nr: 0.007, hinge: [-0.036, 0.0], brow: 0.4, cheek: 1.1 },
};
interface Body extends Head { four: boolean; ball: V3; toes: Toe[]; fingers: Toe[]; w: number; slim: number; L: Line; z: (v: number) => number; toe: number; fin: (s: number) => number; eyes: number; sickle: boolean; kind: string; perch: number }
const bodies = new WeakMap<Skel, Body>();
export const bodyOf = (s: Skel): Body => bodies.get(s)!;
const headOf = (t: Traits): number => 1.22 * t.body.head * (1 + 0.15 * t.toon);

function skeleton(t: Traits): Skel {
  const b = t.body, four = t.options.stance === 'four', w = b.bulk, l = b.legs, hipY = 0.034 + 0.436 * l, up = hipY - 0.47, tr = b.trunk, hs = headOf(t);
  const Q = (y: number, z: number): YZ => [y + up, z * tr];
  // the neck in a bow: how steeply it leaves the chest, how steeply it comes to the head
  const n = 5, long = 0.056 * b.neck, neck: YZ[] = [Q(0.542, 0.205)];
  for (let i = 0; i < n; i++) { const f = i / (n - 1), a = lerp(18, 58, Math.pow(f, 0.7)) * (0.45 + 0.55 * b.rise) + (b.rise > 1 ? 26 * (b.rise - 1) * (1 - f) : 0), [y, z] = neck[i]; neck.push([y + Math.sin(a * D) * long, z + Math.cos(a * D) * long]); }
  const head = neck.pop()!, tailN = 9, tail: YZ[] = Array.from({ length: tailN + 1 }, (_, i) => { const f = i / tailN; return [hipY + 0.045 - 0.012 * Math.sin(Math.PI * Math.min(1, f * 1.3)) + 0.03 * f * f, -0.185 * tr - 0.79 * b.tail * f]; });
  const k0 = SKULLS[t.options.skull], z = (v: number) => (v < 0.1 ? v : 0.1 + (v - 0.1) * b.snout), skull: Skull = { ...k0, top: k0.top.map((q) => ({ ...q, z: z(q.z), up: q.up * (q.z > 0.1 ? lerp(1, b.depth, 0.8) : lerp(1, b.depth, 0.5)), dn: q.dn * lerp(1, b.depth, 0.4) })), low: k0.low.map((q) => ({ ...q, z: z(q.z), dn: q.dn * lerp(1, b.depth, 0.7) })), eye: k0.eye, eyeR: k0.eyeR * 1.12 * b.eyes, brow: k0.brow * (1 - 0.75 * smoothstep(1.05, 1.3, b.eyes)), teeth: k0.teeth && [z(k0.teeth[0]), z(k0.teeth[1]), k0.teeth[2], k0.teeth[3]], nostril: [k0.nostril[0], k0.nostril[1] * lerp(1, b.depth, 0.5), z(k0.nostril[2])] };
  const H = headFrame([0, ...head], hs, NOD), J = jawFrame(H, skull.hinge, OPEN), yz = (p: V3): YZ => [p[1], p[2]];
  const leg = (y: number, zz: number): YZ => [0.034 + (y - 0.034) * l, -0.085 * tr + (zz + 0.085)], ax = 0.052 + 0.024 * w, sh = Q(0.45, 0.2), A = b.arms, arm = (y: number, zz: number): YZ => [sh[0] + y * A, sh[1] + zz * A], hx = 0.04 + 0.044 * w, tall = sh[0];
  const j: QuadJoints = {
    body: Q(0.515, 0.045), loin: Q(0.512, -0.025), hips: Q(0.505, -0.1), chest: Q(0.515, 0.14), neck, head, jaw: yz(H(0, ...skull.hinge)), tail,
    // (forelegs that carry it are as long as it takes)
    fore: four ? { x: ax * 1.08, foot: ax, blade: Q(0.53, 0.15), shoulder: sh, elbow: [0.034 + 0.62 * (tall - 0.034), sh[1] - 0.045], wrist: [0.034 + 0.23 * (tall - 0.034), sh[1] - 0.012], ball: [0.034, sh[1] + 0.008] } : { x: ax, blade: Q(0.53, 0.165), shoulder: sh, elbow: arm(-0.066, -0.04), wrist: arm(-0.094, 0.022), ball: arm(-0.104, 0.045) },
    hind: { x: hx, foot: hx * 0.94, hip: leg(0.47, -0.085), knee: leg(0.345, 0.03), hock: leg(0.152, -0.108), ball: leg(0.034, -0.012) },
    eye: H(...skull.eye),
  };
  const s = quadruped(j);
  if (!four) s.legs = s.legs.filter((q) => q.kind === 'hind');
  for (const q of s.legs) if (q.kind === 'hind') q.fold = [1, 0.8];
  s.bone('Tongue', 'Jaw', J(0, -0.045, 0.06)).bone('Tongue2', 'Tongue', J(0, -0.045, z(0.13)));
  // three toes ahead, one small one behind; on the hatchet-foot the inner one is held up off the ground
  const f = lerp(0.78, 1, w) * (0.7 + 0.3 * l), sickle = t.options.claw === 'sickle', ball = s.j('LeftToe') as V3, list: Toe[] = [{ name: 'ToeMid', way: 2, long: 0.118 * f, r: 0.0215 * f }, { name: 'ToeOut', way: 33, long: 0.094 * f, r: 0.0195 * f }, { name: 'ToeIn', way: -30, long: (sickle ? 0.05 : 0.094) * f, r: (sickle ? 0.0165 : 0.0195) * f }];
  // (the inner one turns in only as far as it keeps clear of the other foot: on a narrow one the two would melt into one skin)
  list[2].way = Math.max(-30, -Math.asin(Math.max(0.1, Math.min(1, (ball[0] - list[2].r * 1.1 - 0.012) / list[2].long))) / D);
  for (const q of list) { const a = q.way * D; s.pair(q.name, 'Toe', [ball[0] + Math.sin(a) * q.long * 0.5, 0.026, ball[2] + Math.cos(a) * q.long * 0.5]); }
  const fr = 0.0092 * Math.sqrt(A) * lerp(0.75, 1, w), fingers: Toe[] = t.options.hand === 'two' ? [{ name: 'A', way: -14, long: 0.042 * A, r: fr * 1.1 }, { name: 'B', way: 16, long: 0.036 * A, r: fr }] : [{ name: 'A', way: -34, long: 0.03 * A, r: fr * 1.1 }, { name: 'B', way: -4, long: 0.042 * A, r: fr }, { name: 'C', way: 18, long: 0.034 * A, r: fr * 0.9 }];
  bodies.set(s, { hs, H, J, skull, four, ball, toes: list, fingers, w, slim: lerp(0.62, 1, w), L: new Line(s, (n) => (/Neck|Head/.test(n) ? 0.004 : /Tail/.test(n) ? 0 : 0.03 * w)), z, toe: list[0].long, fin: () => 0, eyes: b.eyes, sickle, kind: t.options.skull, perch: Math.max(0, 0.42 * l - 0.36 * lerp(1, w, 0.92)) });
  const B = bodies.get(s)!, from = B.L.at.Tail3, to = B.L.at.Neck1;
  // how high the sail is over a place on the middle line
  B.fin = (v) => (b.sail > 0.05 && v > from && v < to ? 0.24 * b.sail * Math.pow(Math.sin(Math.PI * Math.pow((v - from) / (to - from), 0.86)), 0.62) : 0);
  if (t.options.egg === 'shell') eggBones(s, { r: 0.3 * tr + 0.04, h: 0.39, rim: 10 });
  MOUTH.set(s, new Vector3(...H(0, -0.03, skull.top[skull.top.length - 1].z)));
  return s;
}

// ---- its flesh --------------------------------------------------------------------------------------------------------------------------------------
function flesh(k: Kit): void {
  const f = k.flesh, b = bodyOf(k.skel), { w, hs, H, skull: q, slim: g, four } = b, [, by, bz] = k.j('Body'), [, ly, lz] = k.j('Loin'), [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest'), belly = k.opt('skull') === 'billed' || k.opt('skull') === 'domed' ? 1.16 : 1, G = lerp(1, w, 0.92);
  f.cell = 0.0118;
  f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.05, keys: [
    { p: [0, hy - 0.015, hz - 0.095], r: [0.076 * G, 0.076 * G, 0.092 * G] },
    { p: [0, hy - 0.02, hz - 0.015], r: [0.1 * G, 0.096 * G, 0.118 * G] },
    { p: [0, ly - 0.03, lz], r: [0.112 * G * belly, 0.094 * G, 0.13 * G * belly] },
    { p: [0, by - 0.036, bz + 0.012], r: [0.124 * G * belly, 0.102 * G, 0.146 * G * belly] },
    { p: [0, cy - 0.034, cz - 0.01], r: [0.118 * G, 0.104 * G, 0.146 * G] },
    { p: [0, cy - 0.018, cz + 0.066], r: [0.09 * G, 0.094 * G, 0.114 * G] },
  ] });
  // the neck: thick muscle that hangs the head from the shoulders
  const nk = k.skel.roles.neck.map((n) => k.j(n)), N = nk.length, r0 = 0.093 * G, r1 = lerp(0.056 * hs * (0.55 + 0.45 * q.top[1].w / 0.079), 0.056 * G, 0.35);
  f.tube({ part: 'neck', bones: ['Chest', ...k.skel.roles.neck, 'Head'], k: 0.045, keys: [
    { p: [0, cy - 0.01, cz + 0.045], r: [0.096 * G, 0.096 * G, 0.112 * G] },
    ...nk.map((p, i) => { const v = i / N, r = lerp(r0, r1, Math.pow(v, 0.72)); return { p: [0, p[1] - 0.004, p[2]] as V3, r: [r * 0.86, r * 1.02, r * 1.06] as [number, number, number] }; }),
    { p: H(0, 0.0, 0.004), r: [r1 * 0.9, r1 * 0.98, r1] },
  ] });
  // the tail: as thick as the hips at its root, and long enough to weigh as much as all that is ahead of them
  const tail = k.skel.roles.tail, tn = tail.length, end = k.j(tail[tn - 1]), last = k.j(tail[tn - 2]), tr = (v: number): [number, number, number] => { const e = 0.08 * G * Math.pow(1 - v, 1.12) + 0.0115 * lerp(0.7, 1, w); return [e * 0.88, e * 1.04, e * 1.08]; };
  f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.045, keys: [
    { p: [0, hy - 0.012, hz - 0.055], r: [0.086 * G, 0.088 * G, 0.105 * G] },
    ...tail.map((n, i) => ({ p: k.j(n), r: tr((i + 0.35) / tn) })),
    { p: [0, 2 * end[1] - last[1], 2 * end[2] - last[2]], r: 0.0075 },
  ] });

  skullFlesh(k, b, k.opt('skull') === 'heavy' ? 0.006 : 0.002);
  crests(k);

  // ribs, the edge of the haunch, the folds of the neck
  f.both(() => {
    for (let i = 0; i < 4; i++) { const z = bz + 0.075 - 0.038 * i; f.crease([[0.085 * G, by + 0.02, z + 0.016], [0.113 * G * belly, by - 0.05, z], [0.095 * G * belly, by - 0.13, z - 0.02]], 0.0105, -0.0028); }
    f.crease([[0.05 * G, by + 0.062, cz + 0.02], [0.09 * G, by + 0.01, cz + 0.045], [0.088 * G, by - 0.07, cz + 0.035]], 0.013, 0.005);
    const e = nk[1], u = nk[3] ?? nk[N - 1];
    f.crease([[r0 * 0.75, e[1] - r0 * 0.4, e[2] + r0 * 0.7], [r1 * 0.9, lerp(e[1], u[1], 0.6) - r1 * 0.55, lerp(e[2], u[2], 0.6) + r1 * 0.6], H(0.03, -0.055, -0.004)], 0.011, 0.0045);
  });

  // the legs: a drumstick of a thigh, a dry shank, and three toes
  const t2 = lerp(0.7, 1, w), Lj = (n: string) => k.j('Left' + n);
  f.both(() => {
    const [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map(Lj);
    f.limb('hind', 0.05, () => {
      f.tube({ part: 'thigh', bones: ['Hips', 'LeftThigh', 'LeftShin'], k: 0.02, side: [1, 0, 0], keys: [
        { p: [hp[0] * 0.72, hp[1] + 0.035, hp[2] - 0.008], r: [0.054 * g, 0.094 * g] },
        { p: mix3(hp, kn, 0.28, 0, -0.012), r: [0.066 * g, 0.112 * g] },
        { p: mix3(hp, kn, 0.68, 0, -0.012), r: [0.06 * g, 0.086 * g] },
        { p: [kn[0], kn[1] + 0.004, kn[2] - 0.006], r: [0.043 * t2, 0.056 * t2, 0.052 * t2] },
      ] });
      f.tube({ part: 'shin', bones: ['LeftThigh', 'LeftShin', 'LeftFoot'], k: 0.018, side: [1, 0, 0], keys: [
        { p: [kn[0], kn[1] - 0.002, kn[2] - 0.008], r: [0.042 * t2, 0.052 * t2] },
        { p: mix3(kn, ho, 0.3, 0, -0.012), r: [0.042 * t2, 0.056 * t2] },
        { p: mix3(kn, ho, 0.68, 0, -0.003), r: [0.031 * t2, 0.038 * t2] },
        { p: ho, r: [0.0285 * t2, 0.034 * t2] },
      ] });
      f.tube({ part: 'foot', bones: ['LeftShin', 'LeftFoot', 'LeftToe'], k: 0.014, side: [1, 0, 0], keys: [
        { p: [ho[0], ho[1] + 0.003, ho[2] - 0.003], r: [0.0285 * t2, 0.035 * t2] },
        { p: mix3(ho, bt, 0.45), r: [0.027 * t2, 0.0295 * t2] },
        { p: [bt[0], bt[1] + 0.012, bt[2] - 0.004], r: [0.029 * t2, 0.026 * t2] },
        { p: [bt[0], 0.024 * t2, bt[2] + 0.012], r: [0.032 * t2, 0.023 * t2] },
      ] });
      // the heel's knob and its tendon, the hind toe
      f.ball({ part: 'foot', bone: 'LeftFoot', at: [ho[0], ho[1] + 0.004, ho[2] - 0.018 * t2], r: [0.014 * t2, 0.022 * t2, 0.015 * t2], k: 0.014, turn: [20, 0, 0] });
      const up = k.opt('claw') === 'sickle';
      toes(k, f, bt, 'LeftToe', up ? b.toes.slice(0, 2) : b.toes);
      if (up) { const v = sickle(b); f.tube({ part: 'toe', bones: ['LeftToe', 'LeftToeIn'], k: 0.008, keys: v.map((p, i) => ({ p, r: b.toes[2].r * [1.1, 1, 1.12][i] })) }); }
      f.tube({ part: 'toe', bones: ['LeftToe'], k: 0.006, keys: [{ p: [bt[0] - 0.012, 0.045, bt[2] - 0.024], r: 0.0105 * t2 }, { p: [bt[0] - 0.024, 0.024, bt[2] - 0.045], r: 0.0095 * t2 }] });
    });
    f.crease([[hp[0] * 1.2, hp[1] + 0.06, hp[2] + 0.072 * g], [hp[0] + 0.035 * g, hp[1] - 0.03, hp[2] + 0.092 * g], [kn[0] + 0.03, kn[1] + 0.03, kn[2] + 0.03]], 0.014, 0.0062);
    f.crease([[hp[0] * 1.1, hp[1] + 0.04, hp[2] - 0.09 * g], [hp[0] + 0.03, hp[1] - 0.06, hp[2] - 0.075 * g], [kn[0] + 0.02, kn[1] + 0.02, kn[2] - 0.06]], 0.014, 0.005);
    f.crease([[kn[0] + 0.03, kn[1] - 0.02, kn[2] - 0.035], [ho[0] + 0.02, lerp(kn[1], ho[1], 0.55), lerp(kn[2], ho[2], 0.55) - 0.018], [ho[0] + 0.02, ho[1] + 0.03, ho[2] - 0.012]], 0.009, 0.004);
    arm(k, b);
  });
  f.finer('y', -0.01, 0.05, 1.3);
  f.finer('z', H(0, 0, 0.05)[2], H(0, 0, b.skull.top[b.skull.top.length - 1].z + 0.02)[2], four ? 1.25 : 1.45);
}
/** The toe with the sickle: up off the ground and back over itself. */
const sickle = (b: Body): V3[] => { const [x, , z] = b.ball, r = b.toes[2].r / 0.0165; return [[x - 0.012 * r, 0.03 * r, z + 0.008 * r], [x - 0.026 * r, 0.047 * r, z + 0.03 * r], [x - 0.031 * r, 0.071 * r, z + 0.041 * r]]; };
function arm(k: Kit, b: Body): void {
  const f = k.flesh, A = k.b('arms'), [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map((n) => k.j('Left' + n)), t = Math.pow(A, 0.45) * lerp(0.72, 1, b.w);
  f.limb('fore', b.four ? 0.04 : 0.026, () => {
    if (b.four) {
      f.tube({ part: 'arm', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], k: 0.016, side: [1, 0, 0], keys: [
        { p: [sh[0] * 0.8, sh[1] + 0.04, sh[2] - 0.02], r: [0.032, 0.056] }, { p: [sh[0], sh[1] - 0.01, sh[2] - 0.01], r: [0.035, 0.05] }, { p: el, r: [0.027, 0.034] }, { p: mix3(el, wr, 0.5), r: [0.0225, 0.027] }, { p: wr, r: [0.019, 0.023] }, { p: [ba[0], ba[1] + 0.012, ba[2]], r: [0.022, 0.023] }, { p: [ba[0], 0.022, ba[2] + 0.004], r: [0.025, 0.026] },
      ] });
      for (const a of [-24, 4, 32]) f.ball({ part: 'toe', bone: 'LeftPaw', at: [ba[0] + Math.sin(a * D) * 0.022, 0.016, ba[2] + 0.004 + Math.cos(a * D) * 0.024], r: [0.013, 0.0145, 0.02], turn: [0, a, 0], k: 0.007 });
      return;
    }
    f.tube({ part: 'arm', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], k: 0.012, side: [1, 0, 0], keys: [
      { p: [sh[0] * 0.8, sh[1] + 0.02, sh[2] - 0.008], r: [0.024 * t, 0.037 * t] }, { p: mix3(sh, el, 0.35), r: [0.0215 * t, 0.028 * t] }, { p: el, r: [0.0165 * t, 0.02 * t] }, { p: mix3(el, wr, 0.4), r: [0.0165 * t, 0.018 * t] }, { p: wr, r: [0.012 * t, 0.013 * t] }, { p: ba, r: [0.0125 * t, 0.0135 * t] },
    ] });
    for (const g of b.fingers) { const [p, m, q] = finger(ba, wr, g); f.tube({ part: 'finger', bones: ['LeftPaw'], k: 0.006, keys: [{ p, r: g.r * 1.05 }, { p: m, r: g.r }, { p: q, r: g.r * 0.8 }] }); }
  });
}
/** A finger goes on from the hand and curls down and in. */
function finger(ba: V3, wr: V3, g: Toe): [V3, V3, V3] {
  const d = new Vector3(0, ba[1] - wr[1], ba[2] - wr[2]).normalize(), dn = new Vector3(0, -d.z, d.y), a = g.way * D, at = (u: number, v: number): V3 => [ba[0] + Math.sin(a) * u * 0.8 - v * 0.12, ba[1] + d.y * u * Math.cos(a) + dn.y * v, ba[2] + d.z * u * Math.cos(a) + dn.z * v];
  return [at(g.long * 0.05, 0), at(g.long * 0.62, g.long * 0.12), at(g.long, g.long * 0.42)];
}

const FIN = 0.048;
/** What a skull carries, as far as it is skin and bone: the dome, the hollow crest, the two fans, bosses for the horns to stand on. */
function crests(k: Kit): void {
  const f = k.flesh, { H, hs, skull: q } = bodyOf(k.skel), c = k.b('crest'), kind = k.opt('crest');
  if (kind === 'dome') {
    f.ball({ part: 'dome', bone: 'Head', at: H(0, 0.044 + 0.012 * c, 0.036), r: [0.057 * hs, (0.042 + 0.03 * c) * hs, 0.07 * hs], turn: [10, 0, 0], k: 0.016 * hs });
    f.tube({ part: 'shelf', bones: ['Head'], k: 0.01 * hs, side: [0, 1, 0], keys: [H(-0.056, 0.034, 0.05), H(-0.052, 0.034, -0.004), H(0, 0.036, -0.038), H(0.052, 0.034, -0.004), H(0.056, 0.034, 0.05)].map((p) => ({ p, r: [0.0115 * hs, 0.0125 * hs] })) });
  }
  // a tube from the nostrils over the brow and out behind, to blow through
  if (kind === 'tube') f.tube({ part: 'crest', bones: ['Head'], k: 0.014 * hs, keys: [{ p: H(0, 0.012, 0.165), r: [0.014 * hs, 0.012 * hs] }, { p: H(0, 0.052, 0.09), r: [0.0185 * hs, 0.017 * hs] }, { p: H(0, 0.085 + 0.012 * c, 0.02), r: [0.019 * hs, 0.022 * hs] }, { p: H(0, 0.105 + 0.045 * c, -0.05 * c - 0.02), r: [0.0175 * hs, 0.0235 * hs] }, { p: H(0, 0.108 + 0.075 * c, -0.13 * c - 0.02), r: [0.0155 * hs, 0.022 * hs] }, { p: H(0, 0.1 + 0.09 * c, -0.21 * c - 0.02), r: [0.011 * hs, 0.0145 * hs] }] });
  if (kind === 'horned') f.both(() => f.ball({ part: 'brow', bone: 'Head', at: H(0.043, 0.07, 0.064), r: [0.022 * hs, 0.024 * hs, 0.026 * hs], k: 0.014 * hs }));
  if (kind === 'bumps') for (let i = 0; i < 6; i++) { const z = lerp(0.13, 0.255, i / 5), o = wide(q.top, z); f.ball({ part: 'brow', bone: 'Head', at: H(0, o.y + o.up * 0.96, z), r: [0.013 * hs, (0.0085 + 0.004 * (i % 2)) * hs * c, 0.0115 * hs], k: 0.006 * hs }); }
}

/** Horns, plates and spines: what stands on the skin. */
function horns(k: Kit, b: Body): void {
  const { H, hs, skull: q } = b, c = k.b('crest'), kind = k.opt('crest'), head = k.on('Head');
  if (kind === 'horned') k.sides((s) => k.spike('horn', [H(0.041 * s, 0.076, 0.064), H(0.056 * s, 0.076 + 0.036 * c, 0.068), H(0.076 * s, 0.078 + 0.066 * c, 0.09), H(0.084 * s, 0.078 + 0.078 * c, 0.09 + 0.032 * c)], 0.0195 * hs, head, { rings: 4, deep: 0.12, cols: 10 }));
  if (kind === 'two') k.sides((s) => plate(k, 'crest', v3(H(0.02 * s, wide(q.top, 0.08).y + wide(q.top, 0.08).up * 0.82, 0.085)), v3(H(0.32 * s, 1, 0)).sub(v3(H(0, 0, 0))).normalize(), v3(H(0.05 * s, -0.12, 1)).sub(v3(H(0, 0, 0))).normalize(), ([[0.1, -0.004], [0.086, 0.024], [0.045, 0.052], [-0.015, 0.07], [-0.075, 0.066], [-0.115, 0.04], [-0.112, 0.0]] as [number, number][]).map(([z, y]) => [z * hs, y * hs * (0.3 + 0.7 * c)]), 0.0085 * hs, head));
  if (kind === 'dome') {
    // a crown of knobs round the back of the dome, and warts on the nose
    k.sides((s) => { for (const [x, y, z, r] of [[0.03, 0.05, -0.036, 0.0125], [0.052, 0.046, -0.012, 0.013], [0.061, 0.042, 0.02, 0.0115]] as const) { const a = v3(H(x * s, y, z)), d = v3(H(x * s * 1.1, y - 0.008, z - 0.03)).sub(v3(H(0, 0.03, 0.03))).normalize(); k.spike('horn', [a, a.clone().addScaledVector(d, r * 1.5 * hs), a.clone().addScaledVector(d, r * 2.6 * hs)], r * hs, head, { steps: 4, cols: 8, tip: 0.25 }); } });
    for (let i = 0; i < 4; i++) { const z = 0.115 + 0.018 * i, o = wide(q.top, z); k.spike('horn', [H(0, o.y + o.up * 0.85, z), H(0, o.y + o.up + 0.008, z), H(0, o.y + o.up + 0.0165, z - 0.003)], 0.0075 * hs, head, { steps: 3, cols: 7, tip: 0.3 }); }
  }
  // a row of flat spines from the nape to the middle of the tail
  const n = k.b('spines');
  if (n > 0.08 && k.b('sail') < 0.1) {
    const { c: line, way, f } = backbone(k), a = f.Tail7, e = f.Head - 0.02, count = 26;
    for (let i = 0; i <= count; i++) {
      const v = lerp(a, e, i / count), z = line(v), d = way(v), q2 = onHide(k, z, d, 90, 1, true);
      if (!q2) continue;
      const big = n * lerp(0.013, 0.027, Math.sin(Math.PI * clamp(i / count, 0.04, 0.96))) * (i % 2 ? 0.82 : 1.1);
      k.lock(q2.p.clone().addScaledVector(q2.n, -0.004), q2.n.clone().addScaledVector(d, -0.75), { len: big * 1.5, wide: big * 0.62, thick: 0.42, flat: d, on: 'spine', points: 3, belly: 0.05, droop: 0 });
    }
    // and a second row of bosses down each side of the back
    if (n > 0.9) k.sides((s) => { for (let i = 0; i < 9; i++) { const v = lerp(f.Tail2, f.Neck2, (i + 0.5) / 9), o = onHide(k, line(v), way(v), 48 + 6 * (i % 2), s, true); if (o) thorn(k, 'horn', o, 0.017 * n, 0.0085, 0.5, { cols: 6, tip: 0.2 }); } });
  }
  if (k.b('sail') > 0.05) fin(k, 'sail', ['Tail3', 'Tail2', 'Tail1', 'Hips', 'Loin', 'Body', 'Chest', 'Neck1'], (p) => b.fin(b.L.behind(p.z)), { thick: 0.0085, gap: FIN, from: b.L.at.Tail3, on: (p) => b.L.behind(p.z) });
}
/** Down on the body; and from `much` two thirds on, long feathers on the arms and at the end of the tail, and a crest. */
function feathers(k: Kit, b: Body, much: number): void {
  const { H, hs } = b, w = lerp(0.7, 1, b.w), full = smoothstep(0.5, 0.8, much);
  k.shag((p) => (p.part === 'neck' ? (p.round > -10 || p.s < 0.75 ? 0.95 : 0.4) : p.part === 'trunk' ? (p.n.y > -0.35 ? 0.9 : 0.25) : p.part === 'tail' ? (p.s < 0.8 ? 0.8 : 0) : p.part === 'thigh' ? (p.s < 0.75 && Math.abs(p.n.x) > 0.35 ? 0.85 : 0) : p.part === 'arm' && p.s < 0.4 ? 0.7 : 0), { len: 0.045 * lerp(0.8, 1.15, much), wide: 0.0135, thick: 0.3, gap: 0.031, rise: 0.2, belly: 0.55, points: 3, seed: 3, vary: 0.35 });
  if (full <= 0) return;
  const [el, wr, ba] = ['Forearm', 'Hand', 'Paw'].map((n) => v3(k.j('Left' + n))), A = Math.pow(k.b('arms'), 0.6);
  k.sides((s, side) => {
    const m = (p: Vector3) => new Vector3(p.x * s, p.y, p.z), e = m(el), h = m(wr), f = m(ba), tip = f.clone().add(f.clone().sub(h).multiplyScalar(0.7)), c = curve([e, h, f, tip]), skin = k.chain([side + 'Forearm', side + 'Hand', side + 'Paw']);
    for (const [on, n, l, wd, lift] of [['quill', 11, 0.15, 0.0155, 0], ['covert', 8, 0.074, 0.014, 0.005]] as const)
      row(k, on, (v) => c(v * 0.96).add(new Vector3((0.007 + lift) * s, 0.002, -0.004)), n, { way: (v) => new Vector3(lerp(0.34, 0.12, v) * s, lerp(-0.62, -0.34, v), lerp(-0.7, -1, v) * lerp(1, 0.9, v)), len: (v) => l * full * A * lerp(0.62, 1.08, Math.sin(Math.PI * clamp(0.12 + 0.76 * v, 0, 1))) * lerp(0.8, 1.1, much), wide: wd * lerp(0.8, 1, A), flat: () => h.clone().sub(e).normalize(), skin: (p) => skin(p), droop: 0.08, thick: 0.14 });
  });
  const tail = k.skel.roles.tail, n0 = v3(k.j(tail[tail.length - 4])), n1 = v3(k.j(tail[tail.length - 1])), end = n1.clone().multiplyScalar(2).sub(v3(k.j(tail[tail.length - 2]))), tc = curve([n0, n1, end]), ts = k.chain(tail.slice(-5));
  k.sides((s) => {
    for (const [on, n, l, wd, up] of [['quill', 12, 0.2, 0.0225, 0], ['covert', 9, 0.095, 0.019, 0.007]] as const)
      row(k, on, (v) => tc(v * (on === 'quill' ? 1 : 0.86)).add(new Vector3(0.004 * s, 0.003 + up, 0)), n, { way: (v) => new Vector3(lerp(0.95, 0.16, Math.pow(v, 0.8)) * s, 0.03, -1), len: (v) => l * full * w * lerp(0.62, 1.12, v), wide: (v) => wd * lerp(0.8, 1.05, v) * w, flat: (v) => new Vector3(1, 0, lerp(0.95, 0.16, v) * s), skin: (p) => ts(p), droop: 0.06, thick: 0.12 });
  });
  // a crest that it raises, or would if it could
  for (let i = 0; i < 9; i++) { const v = i / 8, z = lerp(0.068, -0.045, v), x = ((i % 3) - 1) * 0.012, o = k.flesh.hit(H(x, 0, z), [0, 1, 0]); if (o) k.lock(o.addScaledVector(new Vector3(0, -1, 0), 0.003), [x * 9, lerp(0.85, 0.5, v), -1], { len: 0.062 * hs * lerp(0.75, 1.25, Math.sin(Math.PI * (0.2 + 0.7 * v))) * full, wide: 0.0125 * hs, thick: 0.3, flat: [0, 1, 0.6], skin: k.on('Head'), on: 'quill2', belly: 0.6, points: 4, droop: -0.12 }); }
}

// ---- its coat ------------------------------------------------------------------------------------------------------------------------------------------
const seen = (t: Traits): Body => chart(ID, t, (u) => bodyOf(skeleton(u)));
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const b = seen(t), feathers = t.body.feathers > 0.3, part = p.part;
  if (p.on === 'sail') return sail(p, c, t, b);
  if (p.on === 'quill') { const v = tri(p.z / 0.036 + 0.5 * p.y / 0.036); p.set(c.quill).mix(c.vane, v > 0.62 ? 0.9 : 0).tone(0.94 + 0.12 * noise(p.x, p.y, p.z, 0.02, 3)); return; }
  if (p.on === 'quill2') return void p.set(c.crest);
  if (p.on === 'covert') return void p.set(c.vane).mix(c.quill, 0.25);
  if (p.on === 'spine') { p.set(c.mark).mix(c.crest, 0.75 * (FIELDS[t.pattern] === FIELDS.plain ? 0 : 1)); return; }
  if (p.on === 'crest' || p.on === 'crestRim') { const h = b.H(0, 0.046, 0.075), v = Math.hypot(p.y - h[1], p.z - h[2]) / b.hs; p.set(c.crest).mix(c.mark, edge(v, 0.058, 0.004)).mix(c.rim, edge(v, 0.053, 0.004) * (1 - edge(v, 0.058, 0.004))).mix(c.mark, 0.55 * edge(tri(Math.atan2(p.y - h[1], p.z - h[2]) * 2.2), 0.78, 0.08)); return; }
  const head = p.on === 'lid' || part === 'head' || part === 'jaw' || part === 'brow' || part === 'cheek' || part === 'crest' || part === 'dome' || part === 'shelf', leg = part === 'thigh' || part === 'shin' || part === 'foot' || part === 'toe' || part === 'arm' || part === 'finger';
  if (head) return face(p, c, b, { band: t.options.mask !== 'none', beak: b.kind === 'billed' ? 0.17 * t.body.snout : b.kind === 'beaked' ? 0.088 : 0 });
  hide(p, c, b.L, t, { size: leg ? 0.02 : 0.0235, ink: feathers ? 0.4 : 1, back: part === 'neck' ? 50 : 56 }, undefined, leg);
  if (part === 'thigh') { const g = smoothstep(0.55, 0.05, p.s); if (g > 0 && t.pattern !== 'plain') { const f = (FIELDS[t.pattern] ?? FIELDS.plain)(scale.s, scale.round + 26, p.side, t.seed); if (f > -0.16 && p.side * p.nx > 0.1) p.mix(f > 0 ? c.mark : c.rim, edge(g, 0.3, 0.1)); } }
  if (part === 'shin' || part === 'thigh') legBars(p, c, t, 0.075, 0.12, b.ball[1] + 0.3 * t.body.legs);
  if (part === 'foot' || part === 'toe') { p.set(c.foot).tone(0.93 + 0.1 * scale.id); if (p.nz > -0.2 && p.ny > -0.4) shingles(p, c, part === 'toe' ? p.along : p.y, 0.0145); if (p.y < 0.008) p.mix(c.ink, 0.4); }
  if (part === 'finger') p.mix(c.foot, 0.8);
}
/** The sail: skin between tall spines, light at its edge, with an eye spot or bars as the pattern goes. */
function sail(p: Spot, c: Record<string, RGB>, t: Traits, b: Body): void {
  const over = b.L.on(p.x, p.y, p.z).over, s = b.L.behind(p.z + 0.12 * Math.max(0, over - 0.08)), h = b.fin(s) || 1, v = clamp((over - 0.08 * b.w) / h, 0, 1), rib = tri((s - b.L.at.Tail3) / FIN + 0.5), w = v + 0.1 * (noise(s, v * 0.2, 0, 0.06, t.seed) - 0.5);
  p.set(c.back).mix(c.sail, edge(w, 0.2, 0.05)).mix(c.crest, edge(w, 0.52, 0.04) * (1 - edge(w, 0.82, 0.04)) * (rib < 0.72 ? 1 : 0.35)).mix(c.mark, edge(w, 0.88, 0.03));
  p.mix(c.ink, 0.3 * edge(rib, 0.8, 0.1)).tone(0.9 + 0.16 * noise(p.x, p.y, p.z, 0.05, 4));
}

// ---- what is not skin ------------------------------------------------------------------------------------------------------------------------------
function parts(k: Kit): void {
  const b = bodyOf(k.skel), [, gy, gz] = k.j('Chest');
  // (a girth goes round behind the arms)
  k.anchor('girth', { bone: 'Body', at: [0, gy - 0.03, gz - (b.four ? 0.03 : 0.005)], r: 0.12 * b.w });
  skullParts(k, b, { round: k.opt('pupil') === 'round', teeth: k.b('teeth') });
  // claws
  const up = k.opt('claw') === 'sickle', big = k.b('claws'), f = b.toes[0].r / 0.0215;
  claws(k, 'Toe', b.ball, up ? b.toes.slice(0, 2) : b.toes, 0.036 * f * big);
  if (up) { const v = sickle(b), e = v[2], l = 0.062 * f * big; k.sides((s, side) => k.spike('claw', [[e[0] * s, e[1] - 0.002, e[2]], [(e[0] - 0.002) * s, e[1] + l * 0.28, e[2] + l * 0.42], [(e[0] - 0.002) * s, e[1] - l * 0.02, e[2] + l * 0.95], [(e[0] - 0.002) * s, e[1] - l * 0.42, e[2] + l * 1.08]], 0.0105 * f, k.on(side + 'ToeIn'), { steps: 8, cols: 7, flat: 0.6, tip: 0.05 })); }
  k.sides((s, side) => {
    const [ba, wr] = [k.j('LeftPaw'), k.j('LeftHand')], skin = k.on(side + 'Paw');
    if (b.four) { for (const a of [-24, 4, 32]) k.bead('claw', [(ba[0] + Math.sin(a * D) * 0.032) * s, 0.012, ba[2] + 0.004 + Math.cos(a * D) * 0.041], [0.0095, 0.0095, 0.0115], skin, { turn: [0, a * s, 0], rows: 6, cols: 9 }); return; }
    b.fingers.forEach((g, i) => { const [, n, e] = finger(ba, wr, g), a = new Vector3(e[0] * s, e[1], e[2]), d = a.clone().sub(new Vector3(n[0] * s, n[1], n[2])).normalize(), l = g.r * (i === 0 && k.opt('hand') === 'hook' ? 6.6 : 3.4) * big, dn = new Vector3(0, -1, -0.35).addScaledVector(d, 0.35).normalize(); k.spike('claw', [a.clone().addScaledVector(d, -g.r * 0.3), a.clone().addScaledVector(d, l * 0.5), a.clone().addScaledVector(d, l * 0.72).addScaledVector(dn, l * 0.42)], g.r * 0.78 * (i === 0 && k.opt('hand') === 'hook' ? 1.5 : 1), skin, { steps: 6, cols: 7 }); });
    const [bx, , bz] = b.ball, t2 = lerp(0.7, 1, b.w); k.spike('claw', [[(bx - 0.023) * s, 0.024, bz - 0.044], [(bx - 0.029) * s, 0.021, bz - 0.058], [(bx - 0.033) * s, 0.01, bz - 0.066]], 0.007 * t2, k.on(side + 'Toe'), { steps: 4, cols: 6 });
  });
  horns(k, b);
  eggShell(k);
  if (k.b('feathers') > 0.3) feathers(k, b, k.b('feathers'));
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------------
type Kind = 'roar' | 'bark' | 'boom' | 'honk' | 'peep';
const B = (p: APose): Body => bodies.get(p.skel)!;
const legged = (p: APose): boolean => B(p).four;
/** 0 for a heavy one, 1 for one that goes about as a bird does, in darts and stops. */
const quick = (p: APose): number => smoothstep(1, 0.62, B(p).w);
/** The arms, degrees: `swing` forward from the shoulder, `out` to the side, `elbow` and `hand` folded up. One that stands on them has none to spare, unless they are off the ground anyhow (`free`). */
function arms(p: APose, o: { swing?: number; out?: number; elbow?: number; hand?: number; turn?: number }, side?: 'Left' | 'Right', free = false): void {
  if (legged(p) && !free) return;
  for (const [s, g] of [['Left', 1], ['Right', -1]] as const) if (!side || s === side) p.turn(s + 'UpperArm', -(o.swing ?? 0), (o.turn ?? 0) * g, (o.out ?? 0) * g).turn(s + 'Forearm', -(o.elbow ?? 0)).turn(s + 'Hand', -(o.hand ?? 0));
}
/** The forelegs of one that walks on four, off the ground and folded to its chest, `k` of the way. */
const tuck = (p: APose, k: number, swing = 0): void => { if (legged(p) && k > 0) p.leg('F', { free: k, joints: [18 + swing, 62, -34, -26] }); };
/** The toes: they stay on the ground as the heel comes up, and close as the foot is lifted. The one with the sickle is held up. */
function feet(p: APose): void {
  const b = B(p);
  for (const l of p.skel.legs) if (l.kind === 'hind') {
    const g = p.legs[l.id];
    // (a foot that is hardly off the ground does not hang yet)
    if (g.free < 0.5 && g.up < 0.17) g.flat = Math.max(g.flat, 1 - clamp(g.up / 0.17, 0, 1));
    const air = Math.max(1 - g.flat, g.free), x = air * (0.4 * g.curl + 14) - g.tip * g.flat * (1 - g.lay) * (1 - g.free), s = l.side > 0 ? 'Left' : 'Right';
    for (const n of b.toes) if (!(n.name === 'ToeIn' && b.sickle)) p.turn(s + n.name, x);
  }
  roll(p, b.toe * 0.5, 'hind');
}
/** How it carries itself, `run` of the way from standing to going flat out: head, spine and tail in one line. */
function carry(p: APose, a: ClipContext, run = 0): void {
  p.neck({ up: (a.manner.neck ?? 0) - 14 * run }).head({ up: 9 * run }).tail({ up: (a.manner.tail ?? 0) + 3 * run });
}
/** Its weight over one leg (its left over 0): the hips go over, the tail stays behind, the feet where they are. */
function over(p: APose, side: number): void {
  p.x += 0.13 * side;
  p.roll -= 3 * side;
  p.neck({ tilt: -2 * side });
  p.tail({ sweep: -10 * side });
}
/** A way of going on two legs: the weight from one foot over the other, the tail against the hips, and the head still over it all. */
function pace(p: APose, u: number, g: Gait, o: { much?: number; back?: boolean; turn?: number; still?: number } = {}): void {
  const much = o.much ?? 1, s = Math.sin(TAU * (u + 0.02)) * much, c = Math.cos(TAU * u) * much, roll0 = p.roll, x0 = p.x;
  stride(p, g, u, o);
  // the hips are taken round by the leg that comes forward, and what is ahead of them goes the other way
  const bend = (g.bend ?? 0) * c;
  p.neck({ left: -0.75 * bend - 26 * (p.x - x0) * (o.still ?? 1), tilt: (p.roll - roll0) * 0.8 });
  p.tail({ sweep: 1.5 * bend, wave: 0.9 * (g.bend ?? 0) * much, at: u + 0.15, turns: 0.45 });
  p.level(0.9);
  // it leans into every step a little before the foot is down
  p.neck({ up: -2.2 * Math.cos(TAU * 2 * (u - 0.08)) * much }).head({ up: 1.6 * Math.cos(TAU * 2 * (u - 0.05)) * much });
  arms(p, { swing: 5 * s, elbow: 4 * Math.cos(TAU * 2 * u) * much }, 'Left');
  arms(p, { swing: -5 * s, elbow: 4 * Math.cos(TAU * 2 * u) * much }, 'Right');
}
/** How much lower a body that lies is than its pose has it: its belly is on the ground, or its heels under it. */
const belly = (p: APose): number => p.skel.at[0].y + p.y * legOf(p.skel) - 0.187 * lerp(0.2, 1, B(p).w), under = (p: APose): number => belly(p) + (0.02 - B(p).perch) * clamp(p.lie, 0, 1) * legOf(p.skel);
/** Its tail let down, and the chin of one that sits on its heels lower than its belly is (the solver lays down whatever is lowest). */
function settled(p: APose): void {
  const b = B(p);
  drape(p, clamp(p.lie, 0, 1), under(p), (f) => 0.07 * b.slim * (1 - f) + 0.034);
  if (b.perch > 0) p.sink += Math.max(0, belly(p) - point(p, 'Head', MOUTH.get(p.skel)!).y + 0.045 * b.hs - 0.042) / legOf(p.skel);
}
/** Down on its haunches, `k` of the way, with the shank laid on the ground and the trunk `up` degrees. */
function squat(p: APose, k: number, up: number): void {
  const d = clamp(k, 0, 1);
  tilt(p, up * k);
  p.lie = d;
  // (long shanks under a slight body: it sits on its heels and not on the ground, or its knees would stand over its back)
  p.sink = (0.02 - B(p).perch) * d;
  p.leg('H', { lay: d, ahead: 0.2 * k, out: 0.08 * k, splay: 22 * k, toe: 8 * k });
  if (legged(p)) p.leg('F', up > 12 ? { ahead: -0.16 * k } : { lay: d, ahead: 0.4 * k, out: 0.05 * k });
  arms(p, { swing: 8 * k, elbow: 12 * k });
}
/** The mouth brought down to `y` leg lengths over the ground, `k` of the way: knees, hips and neck each do some of it, and the tail goes up behind. */
function stoop(p: APose, k: number, y: number, left = 0, pitch = 0): void {
  if (k <= 0) return;
  seek(p, k, y + (B(p).kind === 'long' ? 0.12 : B(p).eyes > 1.2 ? 0.04 : 0), (v) => { p.y -= 0.2 * v; p.z -= 0.05 * v; tilt(p, -36 * v); p.neck({ up: -62 * v, left }); p.head({ up: (2 + pitch) * v, left: left * 0.3 }); });
  p.tail({ up: -12 * k });
  arms(p, { swing: 16 * k, elbow: 10 * k });
}
const voice = (p: APose): Kind => { const b = B(p), o = b.kind; return b.eyes > 1.2 ? 'peep' : o === 'billed' ? 'honk' : o === 'beaked' || o === 'domed' ? 'boom' : o === 'slim' ? 'bark' : 'roar'; };
/** What two legs do one way and four another: `name` is the plan's own clip, for one that stands on four. */
const or = (name: string, fn: ClipFn): ClipFn => (p, t, u, a) => (legged(p) ? ((p.y -= 0.05), QUADRUPED[name].fn(p, t, u, a)) : fn(p, t, u, a));
const toothless = (p: APose): boolean => !B(p).skull.teeth || B(p).kind === 'domed';

const OWN: Record<string, AnimalClip> = {
  Idle: clip('Stand', 'stand', 6, true, or('Idle', (p, t, u, a) => {
    const q = quick(p), s = wave(u), dart = keys(t, [[0, 0], [1.1, 0], [1.22, 1], [2.3, 1], [2.42, -0.6], [3.9, -0.6], [4.02, 0.3], [5.2, 0.3], [5.34, 0], [6, 0]]);
    carry(p, a);
    over(p, 0.85 * s);
    p.breathe(u * 2, 1.1);
    p.neck({ left: lerp(8 * wave(u + 0.1), 15 * dart, q), up: 2 * wave(u + 0.2) }).head({ left: lerp(7 * wave(u + 0.05), 12 * dart, q), tilt: 9 * q * dart + 2 * wave(u * 2) });
    p.tail({ sweep: 16 * wave(u - 0.12), wave: 3, at: u * 2, curl: 5 * wave(u + 0.4) });
    // the hands open and close; the one with the sickle taps it
    arms(p, { elbow: 9 * hold(t, 2.1, 2.3, 2.5, 2.8) + 3 * wave(u * 2), hand: -14 * hold(t, 2.2, 2.35, 2.5, 2.75) });
    if (B(p).sickle) p.turn('LeftToeIn', 24 * (hold(t, 3, 3.08, 3.1, 3.2) + hold(t, 3.3, 3.38, 3.4, 3.5)));
    p.jaw(3 * hold(t, 4.2, 4.5, 5, 5.5));
    p.blink(blinks(t, 0.9, 2.36, 3.1, 5.2));
  })),
  LookAround: clip('Look about', 'stand', 7, true, or('LookAround', (p, t, u, a) => {
    carry(p, a);
    const l = keys(t, [[0, 0], [0.6, 0], [1.4, 46], [2.8, 40], [3.7, -32], [5, -48], [6, 0], [7, 0]]), up = keys(t, [[0, 0], [1.3, 9], [3.2, -3], [4.8, 11], [7, 0]]);
    over(p, -l / 60);
    swivel(p, l * 0.2);
    p.neck({ left: l * 0.55, up: up * 0.8 }).head({ left: l * 0.4, up: up * 0.4, tilt: l * 0.14 });
    p.tail({ sweep: l * 0.55, wave: 3, at: u * 2 });
    p.look(l * 0.25 * hold(t, 0.7, 1, 1.5, 2));
    p.breathe(u * 3, 0.8);
    p.blink(blinks(t, 1.05, 3.2, 5.6));
  })),
  Alert: clip('Prick up', 'stand', 4, true, or('Alert', (p, t, u, a) => {
    carry(p, a);
    tilt(p, 9);
    p.y += 0.03;
    const d = keys(t, [[0, 0], [1.3, 0], [1.42, 1], [2.5, 1], [2.62, 0], [4, 0]]);
    p.neck({ up: 10, left: 12 * d }).head({ up: -14, left: 16 * d, tilt: 12 * d * quick(p) });
    p.tail({ up: 4, sweep: 8 * d, wave: 1.5, at: u * 2 });
    arms(p, { swing: 10, elbow: 14 });
    p.breathe(u * 4, 0.6);
    p.blink(blinks(t, 1.36, 3.2));
  })),

  Walk: clip('Walk', 'move', 'walk', true, or('Walk', (p, _t, u, a) => (carry(p, a, 0.15), pace(p, u, a.gaits.walk)))),
  Trot: clip('Jog', 'move', 'trot', true, or('Trot', (p, _t, u, a) => (carry(p, a, 0.5), pace(p, u, a.gaits.trot), arms(p, { elbow: 12 })))),
  Run: clip('Run', 'move', 'gallop', true, (p, _t, u, a) => {
    carry(p, a, 1);
    pace(p, u, a.gaits.gallop);
    p.jaw(7 + 4 * wave(u * 2));
    arms(p, { swing: -6, elbow: 26, hand: -10 });
    if (legged(p)) { tilt(p, 9); p.neck({ up: 8 }).head({ up: -14 }); tuck(p, 1, 8 * wave(u)); }
    p.tail({ dip: 2.5, at: u * 2, turns: 0.5 });
  }),
  WalkBack: clip('Walk backward', 'move', 'walk', true, or('WalkBack', (p, _t, u, a) => {
    carry(p, a);
    p.neck({ up: 6 }).head({ up: -4 });
    pace(p, 1 - u, a.gaits.walk, { much: 0.55 });
  }), { speed: -0.55 }),
  TurnLeft: clip('Turn on the spot, left', 'move', 'walk', true, or('TurnLeft', (p, _t, u, a) => round(p, u, a, 1))),
  TurnRight: clip('Turn on the spot, right', 'move', 'walk', true, or('TurnRight', (p, _t, u, a) => round(p, u, a, -1))),
  Sneak: clip('Stalk', 'move', 'stalk', true, or('Sneak', (p, _t, u, a) => {
    // flat out and low, the head as still as if it hung on a line
    carry(p, a, 0.8);
    tilt(p, -7);
    p.neck({ up: -16 }).head({ up: 12 });
    pace(p, u, a.gaits.stalk);
    p.tail({ up: 6, wave: 3, at: u * 2, turns: 0.7 });
    arms(p, { swing: 18, elbow: 18, hand: -14, out: 8 });
    p.look(6 * wave(u));
  })),
  Jump: clip('Jump', 'move', 1.15, false, (p, t, _u, a) => {
    const run = ramp(t, 0.2, 0.45) * (1 - ramp(t, 0.85, 1.1)), crouch = hold(t, 0, 0.26, 0.3, 0.42), air = hold(t, 0.36, 0.46, 0.74, 0.84), land = hold(t, 0.78, 0.9, 0.96, 1.15), v = clamp((t - 0.4) / 0.42, 0, 1), up = Math.min(0.55, rise(a, 0.42)) * 4 * v * (1 - v);
    carry(p, a, run);
    p.y += -0.27 * crouch + up - 0.22 * land;
    tilt(p, -12 * crouch + 10 * hold(t, 0.34, 0.48, 0.56, 0.74) - 12 * land);
    p.leg('H', { flat: 1 - air, up: up + 0.12 * hold(t, 0.44, 0.6, 0.66, 0.84), ahead: keys(t, [[0, 0], [0.26, 0.02], [0.44, -0.26], [0.64, 0.12], [0.84, 0.16], [1.15, 0]]), tip: 40 * hold(t, 0.3, 0.41, 0.41, 0.5), curl: 60 * air });
    p.level(0.85);
    p.neck({ up: 7 * land });
    p.tail({ up: 3 * crouch - 6 * hold(t, 0.4, 0.55, 0.6, 0.8) + 3 * land, curl: 10 * hold(t, 0.45, 0.6, 0.8, 1.05) });
    arms(p, { swing: 26 * air - 12 * crouch, out: 22 * air, elbow: 14 * crouch });
    tuck(p, hold(t, 0.28, 0.42, 0.7, 0.86));
  }, { marks: { leap: 0.4, land: 0.82 } }),
  Swim: clip('Swim', 'water', 0.9, true, (p, _t, u, a) => {
    p.through = true;
    p.draft = waterline(p.skel, a.L, 2.2); // the back is hardly lower than the neck's root: higher in the water, or the hips are awash
    carry(p, a, 0.3);
    p.up += 6;
    p.y += 0.02 * wave(u * 2);
    p.neck({ up: 14 }).level(0.95);
    for (const [id, o] of [['HL', 0], ['HR', 0.5]] as const) p.leg(id, { flat: 0, up: 0.26 + 0.14 * wave(u + o + 0.25), ahead: -0.16 + 0.32 * wave(u + o), curl: 30 + 26 * wave(u + o) });
    // it is the tail that pushes
    p.tail({ wave: 13, at: u, turns: 0.9, up: -3 });
    p.spine({ left: 5 * wave(u + 0.2) });
    p.neck({ left: -5 * wave(u + 0.2) });
    arms(p, { swing: -16 + 5 * wave(u), elbow: -8 });
    if (legged(p)) for (const [id, o] of [['FL', 0.5], ['FR', 0]] as const) p.leg(id, { flat: 0, up: 0.24 + 0.1 * wave(u + o + 0.25), ahead: 0.12 + 0.24 * wave(u + o), flex: 40, curl: 30 });
  }, { speed: 1 }),

  SitDown: clip('Sit down on its haunches', 'rest', 1.1, false, (p, t, _u, a) => (carry(p, a), squat(p, keys(t, [[0, 0], [0.8, 1.02], [1.1, 1]]), 22), p.level(0.7 * ramp(t, 0, 0.8))), { into: 'Sit' }),
  Sit: clip('Sit on its haunches', 'rest', 5, true, (p, t, u, a) => {
    carry(p, a);
    squat(p, 1, 22);
    p.level(0.7);
    p.breathe(u * 2);
    p.neck({ left: 11 * wave(u) }).head({ left: 9 * wave(u), tilt: 5 * wave(u + 0.3) });
    p.tail({ sweep: 22 + 8 * wave(u - 0.1), wave: 3, at: u });
    arms(p, { hand: -12 * hold(t, 2.6, 2.8, 3, 3.3) });
    p.blink(blinks(t, 0.8, 2.6, 4.1));
  }),
  StandUp: clip('Stand up from sitting', 'rest', 0.9, false, (p, t, _u, a) => { const k = keys(t, [[0, 1], [0.7, -0.02], [0.9, 0]]); carry(p, a); squat(p, k, 22); p.level(0.7 * clamp(k, 0, 1)); tilt(p, -9 * hold(t, 0.05, 0.3, 0.4, 0.75)); p.tail({ sweep: 22 * clamp(k, 0, 1) }); }, { into: 'Idle' }),
  LieDown: clip('Lie down', 'rest', 1.8, false, (p, t, _u, a) => {
    carry(p, a);
    squat(p, keys(t, [[0, 0], [1.3, 1.02], [1.8, 1]]), 3);
    tilt(p, 13 * hold(t, 0.3, 0.9, 1, 1.6));
    p.level(0.7);
    p.tail({ sweep: 30 * ramp(t, 0.5, 1.7) });
  }, { into: 'Lie' }),
  Lie: clip('Lie', 'rest', 6, true, (p, t, u, a) => {
    carry(p, a);
    squat(p, 1, 3);
    p.level(0.7);
    p.breathe(u * 2, 1.2);
    p.neck({ left: 12 * wave(u), up: 3 * wave(u + 0.3) }).head({ left: 9 * wave(u), tilt: 4 * wave(u + 0.2) });
    p.tail({ sweep: 30 + 6 * wave(u - 0.2), wave: 3, at: u });
    p.blink(blinks(t, 0.7, 2.9, 4.8));
  }),
  FallAsleep: clip('Fall asleep', 'rest', 2.6, false, (p, t, _u, a) => { const k = keys(t, [[0, 0], [0.7, 0.35], [1.1, 0.2], [2.2, 1]]); carry(p, a); squat(p, 1, 3); p.level(0.7 * (1 - k)); asleep(p, k); p.blink(keys(t, [[0, 0], [0.6, 0.7], [1, 0.3], [1.8, 1]])); }, { into: 'Sleep' }),
  Sleep: clip('Sleep', 'rest', 5, true, (p, t, u, a) => { carry(p, a); squat(p, 1, 3); asleep(p, 1); p.breathe(u, 2); p.jaw(2 + 1.5 * wave(u)); arms(p, { hand: 12 * hold(t, 3, 3.05, 3.1, 3.25) }, 'Left'); p.blink(1); }),
  GetUp: clip('Get up', 'rest', 1.5, false, (p, t, _u, a) => { const k = 1 - ramp(t, 0.15, 1.2); carry(p, a); squat(p, k, 3); tilt(p, 10 * hold(t, 0.05, 0.4, 0.45, 0.9) - 8 * hold(t, 0.6, 0.9, 1, 1.4)); p.level(0.7); p.tail({ sweep: 30 * k }); }, { into: 'Idle' }),

  EatStart: clip('Head down to eat', 'eat', 0.9, false, or('EatStart', (p, t, _u, a) => (carry(p, a), stoop(p, ramp(t, 0, 0.9), 0.08), p.jaw(16 * hold(t, 0.4, 0.8, 0.85, 1.2)))), { into: 'Eat' }),
  Eat: clip('Eat off the ground', 'eat', 4, true, or('Eat', (p, t, u, a) => {
    carry(p, a);
    p.breathe(u * 2, 0.5);
    if (toothless(p)) {
      // it picks: down, up, a look, down
      const k = 0.62 + 0.38 * Math.max(hold(t, 0, 0.12, 0.2, 0.4), hold(t, 0.7, 0.86, 0.94, 1.14), hold(t, 2.4, 2.56, 2.64, 2.84), hold(t, 3.86, 4, 4.1, 4.2));
      stoop(p, t < 0.1 || t > 3.9 ? 1 : k, 0.06, 10 * wave(u));
      p.jaw(9 * Math.abs(wave(t * 2.5)));
      p.head({ tilt: 14 * hold(t, 1.3, 1.45, 2, 2.2), left: 10 * hold(t, 1.3, 1.45, 2, 2.2) });
    } else {
      // it tears: pulls, shakes the piece off, throws it back and swallows
      const pull = hold(t, 0.9, 1.35, 1.6, 1.8), up = hold(t, 1.5, 2.1, 3, 3.8), shake = hold(t, 1.0, 1.2, 1.6, 1.85) * wave(t * 4);
      stoop(p, 1 - 0.55 * up - 0.1 * pull, 0.08, 6 * wave(u * 2) * (1 - up));
      p.neck({ left: 9 * shake }).head({ tilt: 16 * shake, up: 26 * hold(t, 2, 2.3, 2.7, 3.3) + 10 * pull });
      p.tail({ sweep: -14 * shake });
      p.jaw(Math.max(20 * hold(t, 0.2, 0.42, 0.5, 0.62), 22 * hold(t, 2.05, 2.2, 2.25, 2.4), 16 * hold(t, 2.5, 2.62, 2.66, 2.8), 18 * hold(t, 3.4, 3.7, 3.8, 4.0)) + 3);
      over(p, 0.5 * pull);
    }
    p.blink(blinks(t, 0.6, 2.5));
  })),
  EatEnd: clip('Head up again', 'eat', 0.9, false, or('EatEnd', (p, t, _u, a) => (carry(p, a), stoop(p, 1 - ramp(t, 0, 0.9), 0.08), p.jaw(3 * (1 - t / 0.9) + 9 * Math.abs(wave(t * 2.2)) * (1 - ramp(t, 0.6, 0.9))))), { into: 'Idle' }),
  Drink: clip('Drink', 'eat', 3, true, or('Drink', (p, t, u, a) => {
    // a mouthful, and the head up to let it run down
    carry(p, a);
    const up = hold(t, 1.3, 1.75, 2.2, 2.75);
    stoop(p, 1 - 0.5 * up, 0.03);
    p.head({ up: 38 * up });
    p.jaw(8 + 4 * wave(t * 4) * (1 - up) - 3 * up);
    p.breathe(u * 2, 0.6);
    p.tail({ sweep: 9 * wave(u) });
    p.blink(blinks(t, 0.4, 1.9));
  })),
  Sniff: clip('Sniff the ground', 'eat', 3, true, or('Sniff', (p, t, u, a) => {
    carry(p, a);
    stoop(p, 1, 0.12 + 0.03 * wave(t), 20 * wave(u));
    p.head({ up: 3 * wave(t * 4), tilt: 6 * wave(u + 0.1) });
    p.breathe(t * 2, 0.5);
    p.tail({ sweep: 12 * wave(u + 0.5) });
    p.blink(blinks(t, 1.8));
  })),

  Call: clip('Call', 'voice', 2.6, false, (p, t, _u, a) => {
    carry(p, a);
    ({ roar, bark, boom, honk, peep })[voice(p)](p, t, a);
  }, { marks: { call: 0.75 } }),
  Yawn: clip('Yawn', 'voice', 2.6, false, or('Yawn', (p, t, _u, a) => {
    carry(p, a);
    const k = hold(t, 0.3, 1.1, 1.6, 2.2);
    tilt(p, 5 * k);
    p.neck({ up: 10 * k }).head({ up: 12 * k, tilt: 9 * k });
    p.jaw(48 * hold(t, 0.4, 1.1, 1.6, 1.95));
    p.turn('Tongue', -12 * k).turn('Tongue2', -16 * k);
    arms(p, { swing: 24 * k, elbow: -26 * k, out: 10 * k, hand: -20 * k });
    p.tail({ curl: 14 * k });
    p.blink(hold(t, 0.6, 1, 1.7, 2.3));
  })),

  Happy: clip('Hop from foot to foot', 'feel', 1.6, true, or('Happy', (p, _t, u, a) => {
    carry(p, a);
    const s = wave(u), l = Math.max(0, -s), r = Math.max(0, s);
    over(p, 1.15 * s);
    p.y += 0.05 * Math.abs(s) - 0.03;
    p.leg('HL', { up: 0.2 * Math.pow(l, 1.3), flat: 1 - 0.8 * l, curl: 50 * l }).leg('HR', { up: 0.2 * Math.pow(r, 1.3), flat: 1 - 0.8 * r, curl: 50 * r });
    p.neck({ up: 8 + 5 * wave(u * 2 + 0.1), left: 8 * s }).head({ tilt: 11 * wave(u + 0.08), up: -3 });
    p.tail({ up: 9, sweep: -26 * wave(u - 0.1), wave: 6, at: u });
    arms(p, { swing: 16, elbow: 22 + 18 * wave(u * 2), out: 10 });
    p.jaw(11 + 3 * wave(u * 4));
    p.blink(0.22);
  })),
  Scared: clip('Cower', 'feel', 2.4, true, or('Scared', (p, t, u, _a) => {
    const jit = wave(t * 12.5);
    p.y -= 0.34;
    p.z -= 0.1;
    tilt(p, -4);
    p.leg('H', { splay: 8 });
    p.neck({ up: -30, left: 6 * wave(u) }).head({ up: 22 + 1.2 * jit, left: 9 * wave(u + 0.05) });
    p.x += 0.004 * jit;
    p.tail({ up: -16, curl: -26, sweep: 40, wave: 1.2, at: t * 5 });
    arms(p, { swing: 24, elbow: 34 + 2 * jit, hand: 14 });
    p.breathe(u * 4);
    p.jaw(5);
    p.blink(0.1 + 0.5 * hold(t, 1.2, 1.3, 1.4, 1.6));
  })),
  ShakeOff: clip('Shake itself', 'feel', 1.5, false, or('ShakeOff', (p, t, _u, a) => {
    carry(p, a);
    const f = (d: number) => hold(t, 0.12 + d, 0.3 + d, 0.8 + d, 1.05 + d) * wave(t * 6 - d * 2.2), k = hold(t, 0, 0.2, 1.1, 1.4);
    p.y -= 0.08 * k;
    p.leg('H', { out: 0.06 * k });
    p.head({ tilt: 26 * f(0) }).neck({ up: -10 * k, tilt: 20 * f(0.05) });
    p.turn('Chest', 0, 0, 7 * f(0.13)).turn('Loin', 0, 0, 5 * f(0.22)).hips(0, 0, 6 * f(0.28));
    p.tail({ left: 9 * f(0.34), wave: 13 * hold(t, 0.4, 0.6, 1.1, 1.4), at: t * 5, turns: 0.9 });
    arms(p, { out: 14 * Math.abs(f(0.1)), elbow: 12 * f(0.15) });
    p.blink(hold(t, 0.1, 0.2, 0.9, 1.05));
  })),
  Stretch: clip('Stretch', 'feel', 2.8, false, or('Stretch', (p, t, _u, a) => {
    carry(p, a);
    // the arms out before and the neck along the ground, and then one leg and the tail out behind
    const f = hold(t, 0.1, 0.8, 1.2, 1.7), g = hold(t, 1.5, 2, 2.2, 2.7);
    p.y -= 0.16 * f;
    p.z -= 0.08 * f;
    tilt(p, -20 * f - 6 * g);
    p.neck({ up: -14 * f + 6 * g }).level(0.6 * Math.max(f, g));
    p.tail({ up: 10 * f - 4 * g, curl: 12 * f });
    arms(p, { swing: 40 * f, elbow: -22 * f, out: 12 * f, hand: -16 * f });
    p.jaw(26 * hold(t, 0.5, 0.8, 1, 1.4));
    over(p, 1.25 * hold(t, 1.4, 1.8, 2.3, 2.8));
    p.shift('HR', { ahead: -0.52 * g, up: 0.14 * g, tip: 34 * g });
    p.blink(hold(t, 0.4, 0.8, 1.2, 1.6));
  })),

  Threaten: clip('Threaten', 'fight', 2.4, true, or('Threaten', (p, t, u, a) => {
    carry(p, a, 0.4);
    const jit = wave(t * 10);
    p.y -= 0.12;
    tilt(p, -5);
    over(p, 0.7 * wave(u));
    p.neck({ up: -12, left: 12 * wave(u + 0.1) }).head({ up: 13 + jit, left: 8 * wave(u + 0.05), tilt: 7 * wave(u) });
    p.jaw(26 + 3 * jit);
    p.turn('Tongue', -5);
    p.tail({ up: 9, sweep: -20 * wave(u), wave: 7, at: u * 2 });
    arms(p, { swing: 22, out: 20 + 4 * wave(u * 2), elbow: 10, hand: -18 });
    p.breathe(u * 3);
    p.blink(0.15);
  })),
  Attack: clip('Lunge and bite', 'fight', 0.95, false, (p, t, _u, a) => {
    carry(p, a);
    const w = hold(t, 0, 0.24, 0.27, 0.4), s = hold(t, 0.28, 0.42, 0.5, 0.92);
    p.z += -0.16 * w + 0.3 * s;
    p.y += -0.13 * w - 0.12 * s;
    tilt(p, 9 * w - 15 * s);
    p.neck({ up: 17 * w - 20 * s }).head({ up: -10 * w + 24 * s, tilt: 13 * s });
    p.jaw(52 * hold(t, 0.18, 0.36, 0.41, 0.46) + 5 * hold(t, 0.44, 0.5, 0.7, 0.9));
    p.leg('HL', { ahead: 0.44 * s, up: 0.12 * hold(t, 0.27, 0.35, 0.35, 0.43) + 0.07 * hold(t, 0.56, 0.7, 0.74, 0.9), curl: 20 * hold(t, 0.27, 0.35, 0.35, 0.43) });
    p.leg('HR', { tip: 30 * s });
    if (legged(p)) p.leg('F', { ahead: 0.3 * s, up: 0.1 * hold(t, 0.28, 0.36, 0.36, 0.46) + 0.06 * hold(t, 0.56, 0.7, 0.74, 0.9) });
    p.tail({ up: 10 * s - 7 * w, sweep: 12 * s });
    arms(p, { swing: 26 * s - 12 * w, elbow: 12 * w, out: 14 * s, hand: -14 * s });
  }, { marks: { bite: 0.43 } }),
  Hurt: clip('Hit', 'fight', 0.75, false, or('Hurt', (p, t, _u, a) => {
    carry(p, a);
    const k = keys(t, [[0, 0], [0.09, 1], [0.24, 0.7], [0.6, -0.06], [0.75, 0]]);
    p.x -= 0.1 * k;
    p.y -= 0.12 * k;
    p.roll += 7 * k;
    tilt(p, 6 * k);
    p.spine({ left: 14 * k });
    p.neck({ up: 14 * k, left: 15 * k }).head({ tilt: 14 * k, up: 8 * k });
    p.jaw(30 * hold(t, 0, 0.08, 0.22, 0.42));
    p.tail({ sweep: 30 * k, up: -8 * k });
    arms(p, { out: 18 * k, elbow: 20 * k });
    p.blink(hold(t, 0, 0.06, 0.25, 0.4));
  })),
  Die: clip('Fall and lie dead', 'fight', 1.9, false, (p, t, _u, a) => {
    carry(p, a);
    const b = hold(t, 0, 0.4, 0.55, 0.95), k = keys(t, [[0.35, 0], [1.05, 1.02], [1.25, 0.99], [1.4, 1]]);
    p.y -= 0.36 * b;
    tilt(p, 9 * hold(t, 0, 0.3, 0.35, 0.8));
    fallen(p, Math.max(0, k), ramp(t, 0.8, 1.5));
    p.neck({ up: 14 * hold(t, 0, 0.25, 0.35, 0.8) }).head({ tilt: 5 * ring(t - 1.1, 2, 0.5) });
    p.jaw(14 * ramp(t, 0.1, 0.4));
    p.blink(ramp(t, 1.1, 1.5));
  }, { into: 'Dead', marks: { fall: 1.02 } }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => (carry(p, a), fallen(p, 1, 1), p.jaw(14), p.blink(1), undefined)),

  // ---- what only this one does ----
  RoarAtSky: clip('Roar at the sky', 'tricks', 4.2, false, (p, t, _u, a) => {
    carry(p, a);
    const wind = hold(t, 0.1, 0.8, 1, 1.5), k = hold(t, 0.9, 1.6, 3.1, 3.9), jit = wave(t * 9) * hold(t, 1.5, 1.8, 2.9, 3.2);
    p.y += -0.14 * wind + 0.02 * k;
    tilt(p, -12 * wind + 30 * k + 0.7 * jit);
    p.neck({ up: -16 * wind + 16 * k, left: 7 * wave(t * 0.5) * k }).head({ up: 10 * wind + 14 * k + 0.8 * jit });
    p.jaw(54 * hold(t, 1.2, 1.6, 2.9, 3.3) + 2 * jit);
    p.turn('Tongue', -8 * k + 4 * jit).turn('Tongue2', -8 * k);
    p.tail({ up: -4 * k, curl: 20 * k, wave: 4 * k, at: t, sweep: 10 * k * wave(t * 0.5) });
    arms(p, { swing: 20 * k - 10 * wind, out: 34 * k, elbow: -12 * k + 14 * wind, hand: -24 * k });
    tuck(p, ramp(t, 0.7, 1.2) * (1 - ramp(t, 3.3, 3.8)), 10 * k);
    p.leg('H', { ahead: -0.02 * k });
    p.blink(0.45 * k);
  }, { marks: { call: 1.3 } }),
  Stomp: clip('Stamp its foot', 'tricks', 2.2, false, (p, t, _u, a) => {
    carry(p, a);
    const k = hold(t, 0, 0.4, 1.35, 2), up = keys(t, [[0.25, 0], [0.75, 0.46], [0.92, 0.5], [1.06, 0]]), r = ring(t - 1.06, 3.2, 0.6);
    over(p, 1.45 * k);
    p.y += 0.02 * k * (t < 1.06 ? 1 : 0) - 0.09 * hold(t, 1.02, 1.12, 1.2, 1.6) + 0.02 * r;
    p.leg('HR', { up: up + 0.07 * hold(t, 1.5, 1.7, 1.75, 1.95), ahead: keys(t, [[0.25, 0], [0.85, 0.3], [1.06, 0.2], [1.5, 0.2], [1.95, 0]]), flat: 1 - 0.75 * hold(t, 0.3, 0.5, 0.85, 1.0), curl: 40 * hold(t, 0.3, 0.6, 0.8, 1), tip: -10 * hold(t, 0.5, 0.8, 0.9, 1.04) });
    tilt(p, 6 * hold(t, 0.3, 0.8, 0.95, 1.1) - 9 * hold(t, 1.0, 1.1, 1.2, 1.7));
    p.neck({ up: 11 * hold(t, 0.3, 0.8, 0.95, 1.12) - 12 * hold(t, 1.02, 1.14, 1.25, 1.8) }).head({ up: 12 * hold(t, 1.02, 1.14, 1.25, 1.8) + 3 * r });
    p.jaw(30 * hold(t, 1.0, 1.1, 1.3, 1.6));
    p.tail({ curl: 14 * hold(t, 0.4, 0.8, 0.9, 1.1) - 6 * r, dip: 3 * hold(t, 1.05, 1.1, 1.3, 1.8), at: t * 3 });
    arms(p, { elbow: 20 * hold(t, 0.3, 0.8, 0.95, 1.1), out: 10 * hold(t, 1, 1.1, 1.3, 1.7) });
  }, { marks: { stomp: 1.06 } }),
  BiteAndShake: clip('Bite, shake and toss', 'fight', 3, false, (p, t, _u, a) => {
    carry(p, a);
    const d = hold(t, 0.1, 0.5, 1.6, 2.0), s = hold(t, 0.55, 0.75, 1.35, 1.6), sh = s * wave(t * 3.6), toss = hold(t, 1.65, 1.95, 2.1, 2.6);
    stoop(p, d * (1 - 0.35 * s), 0.1);
    over(p, 0.5 * sh);
    p.neck({ left: 26 * sh, up: 16 * toss }).head({ tilt: 24 * s * wave(t * 3.6 - 0.12), left: 12 * sh, up: 30 * toss });
    p.spine({ left: 6 * sh });
    p.tail({ sweep: -34 * s * wave(t * 3.6 - 0.2), up: 5 * s });
    tilt(p, 10 * toss);
    p.jaw(Math.max(42 * hold(t, 0.15, 0.38, 0.42, 0.52), 10 * s, 40 * hold(t, 1.85, 2, 2.08, 2.22), 20 * hold(t, 2.3, 2.42, 2.46, 2.6)));
    arms(p, { swing: 18 * d, out: 12 * s, hand: -18 * s });
  }, { marks: { bite: 0.5, gulp: 2.2 } }),
  SniffAir: clip('Sniff the air', 'tricks', 4, false, (p, t, _u, a) => {
    carry(p, a);
    const k = hold(t, 0, 0.6, 3.2, 3.9), l = keys(t, [[0.4, 0], [1, 24], [1.9, 18], [2.6, -26], [3.2, -20], [3.9, 0]]), sn = hold(t, 0.6, 0.8, 2.9, 3.1) * wave(t * 3.5);
    tilt(p, 9 * k);
    p.neck({ up: 8 * k + 1.5 * sn, left: l * 0.6 }).head({ up: 10 * k + 4 * sn, left: l * 0.5, tilt: -l * 0.2 });
    over(p, -l / 40);
    p.tail({ sweep: l * 0.6, curl: 6 * k });
    p.breathe(t * 3.5, 0.6 * k);
    p.jaw(5 * k + 2 * sn);
    arms(p, { elbow: 12 * k, hand: 8 * sn });
    p.blink(hold(t, 1.1, 1.25, 1.6, 1.75));
  }),
  Ambush: clip('Lie in wait and leap out', 'fight', 3.6, false, (p, t, _u, a) => {
    const low = hold(t, 0, 0.7, 2.0, 2.24), wig = hold(t, 1.2, 1.4, 1.85, 2.05) * wave(t * 2.6), v = clamp((t - 2.2) / 0.44, 0, 1), up = Math.min(0.5, rise(a, 0.44)) * 4 * v * (1 - v), air = hold(t, 2.16, 2.26, 2.56, 2.66), land = hold(t, 2.6, 2.74, 2.84, 3.4), z = keys(t, [[2.05, 0], [2.64, 1], [2.9, 1], [3.6, 1]]), back = ramp(t, 3.0, 3.55);
    carry(p, a, 0.7 * low);
    const g = 0.62 * z * (1 - back);
    p.z += g - 0.12 * low;
    p.y += -0.36 * low + up - 0.24 * land;
    tilt(p, -8 * low + 12 * hold(t, 2.16, 2.3, 2.4, 2.6) - 12 * land);
    p.hips(0, 7 * wig, 0);
    p.x += 0.04 * wig;
    p.neck({ up: -18 * low - 10 * land }).head({ up: 20 * low + 16 * land });
    // it springs with both feet and comes down on them, one a little ahead; and steps back to where it was
    const st = (o: number) => ({ flat: 1 - air, up: up + 0.16 * hold(t, 2.26, 2.42, 2.5, 2.66) + 0.09 * hold(t, 3.0 + o, 3.14 + o, 3.18 + o, 3.32 + o), curl: 60 * air, tip: 36 * hold(t, 2.08, 2.2, 2.2, 2.28), ahead: keys(t, [[2.14, 0], [2.24, -0.1], [2.64, 0.72 - o * 0.5], [3.0 + o, 0.72 - o * 0.5], [3.32 + o, 0]]) });
    p.leg('HL', st(0)).leg('HR', st(0.2));
    p.tail({ up: 4 * low, sweep: -16 * wig, wave: 8 * hold(t, 0.6, 0.9, 1.9, 2.1), at: t * 1.2, turns: 0.9 });
    arms(p, { swing: 30 * low + 44 * air + 20 * land, elbow: 20 * low, out: 26 * air + 18 * land, hand: -24 * (air + land) });
    if (legged(p)) tuck(p, 0.999 * hold(t, 2.1, 2.24, 2.5, 2.7)), p.leg('F', { ahead: 0.6 * z * (1 - back) });
    p.jaw(40 * hold(t, 2.2, 2.4, 2.62, 2.74));
    p.look(8 * wave(t * 0.6) * low);
  }, { marks: { leap: 2.2, land: 2.64 } }),
  SickleKick: clip('Leap and kick', 'fight', 1.5, false, (p, t, _u, a) => {
    const crouch = hold(t, 0, 0.3, 0.34, 0.48), v = clamp((t - 0.42) / 0.5, 0, 1), up = Math.min(0.75, rise(a, 0.5)) * 4 * v * (1 - v), air = hold(t, 0.38, 0.5, 0.86, 0.94), kick = hold(t, 0.44, 0.6, 0.7, 0.86), land = hold(t, 0.88, 1, 1.06, 1.45);
    carry(p, a);
    p.y += -0.3 * crouch + up - 0.24 * land;
    tilt(p, -8 * crouch + 34 * hold(t, 0.4, 0.58, 0.7, 0.94) - 9 * land);
    p.neck({ up: 8 * kick - 6 * crouch }).level(0.85);
    p.leg('H', { flat: 1 - air, up: up + 0.3 * kick, ahead: 0.52 * kick - 0.06 * crouch, tip: 34 * hold(t, 0.34, 0.42, 0.42, 0.5), curl: 40 * hold(t, 0.42, 0.5, 0.52, 0.6) - 30 * kick });
    p.leg('HR', { up: up + 0.18 * kick, ahead: 0.36 * kick - 0.06 * crouch });
    if (B(p).sickle) p.both('ToeIn', 74 * hold(t, 0.52, 0.62, 0.7, 0.84) - 10 * crouch);
    p.tail({ up: -4 * air + 10 * land, curl: 16 * air, wave: 6 * air, at: t * 2 });
    arms(p, { swing: 30 * air - 10 * crouch, out: 62 * air, elbow: -20 * air, turn: 20 * air });
    tuck(p, hold(t, 0.32, 0.46, 0.84, 0.98));
    p.jaw(34 * hold(t, 0.4, 0.55, 0.8, 1));
  }, { marks: { leap: 0.42, kick: 0.62, land: 0.92 } }),
  FlapArms: clip('Dance and flap', 'tricks', 2.4, true, (p, _t, u, a) => {
    carry(p, a);
    // two hops to a side with the arms going, the tail spread and the head bobbing against it
    const s = Math.sin(TAU * u), f = wave(u * 4), l = Math.max(0, -s), r = Math.max(0, s);
    over(p, 1.1 * s);
    p.y += -0.08 + 0.05 * wave(u * 4 + 0.1);
    tilt(p, 12 + 3 * f);
    p.leg('HL', { up: 0.2 * Math.pow(l, 1.4), flat: 1 - 0.8 * l, curl: 50 * l }).leg('HR', { up: 0.2 * Math.pow(r, 1.4), flat: 1 - 0.8 * r, curl: 50 * r });
    p.neck({ up: 6 + 8 * wave(u * 4 + 0.3), left: 10 * s }).level(0.8);
    p.head({ tilt: 14 * wave(u + 0.06) });
    p.tail({ up: 16, curl: 14 + 5 * f, sweep: -16 * s });
    arms(p, { swing: 20, out: 46 + 30 * f, elbow: -14, turn: 26 });
    if (legged(p)) tuck(p, 1, 12 * f), tilt(p, 12);
    p.jaw(8 + 6 * f);
  }),
  Butt: clip('Butt with its head', 'fight', 1.7, false, (p, t, _u, a) => {
    carry(p, a);
    const w = hold(t, 0, 0.5, 0.62, 0.8), s = hold(t, 0.64, 0.82, 0.92, 1.5), r = ring(t - 0.84, 4, 0.5);
    p.z += -0.2 * w + 0.36 * s;
    p.y += -0.14 * w - 0.1 * s;
    tilt(p, 8 * w - 13 * s);
    // the forehead first, the neck and the back one line behind it
    p.neck({ up: 12 * w - 26 * s }).head({ up: -26 * w - 40 * s + 4 * r });
    p.leg('HL', { ahead: 0.42 * s, up: 0.12 * hold(t, 0.62, 0.71, 0.71, 0.81) + 0.07 * hold(t, 1, 1.2, 1.25, 1.45) }).leg('HR', { ahead: -0.12 * w, tip: 30 * s, up: 0.07 * hold(t, 0.1, 0.25, 0.27, 0.42) });
    if (legged(p)) p.leg('F', { ahead: 0.3 * s });
    p.tail({ up: 9 * s, sweep: 6 * r, curl: 9 * w });
    arms(p, { swing: -14 * s, elbow: 26 * Math.max(w, s) });
    p.blink(hold(t, 0.72, 0.8, 0.95, 1.1));
  }, { marks: { hit: 0.84 } }),
  Fish: clip('Fish', 'eat', 4.2, false, (p, t, _u, a) => {
    carry(p, a);
    // it stands over the water without a breath; and has it
    const k = hold(t, 0, 0.9, 2.5, 3.0), stab = hold(t, 1.72, 1.86, 2.0, 2.25), up = hold(t, 2.3, 2.75, 3.3, 4.1);
    p.through = true;
    stoop(p, k * (0.62 + 0.38 * stab), 0.085, 5 * hold(t, 1.0, 1.3, 1.6, 1.75), 8);
    p.neck({ up: 8 * up }).head({ up: 30 * up, tilt: 10 * up });
    p.jaw(Math.max(30 * hold(t, 1.68, 1.8, 1.84, 1.94), 5 * k, 24 * hold(t, 2.75, 2.87, 2.92, 3.04), 18 * hold(t, 3.2, 3.32, 3.36, 3.5)));
    p.neck({ left: 9 * hold(t, 2.3, 2.45, 2.7, 2.9) * wave(t * 5) });
    p.tail({ sweep: 8 * wave(t * 0.4) * k, up: 6 * stab });
    arms(p, { swing: 20 * k, elbow: 10 * k, out: 8 * k, hand: -20 * stab });
    p.blink(blinks(t, 0.7, 3.5));
  }, { marks: { stab: 1.86 } }),
  Nestle: clip('Curl up in the nest', 'rest', 5, true, (p, t, u, a) => {
    carry(p, a);
    squat(p, 1, 2);
    // the head laid back along its own side, and the tail round to meet it
    p.spine({ left: 26 });
    p.neck({ up: -26, left: 78 }).head({ up: 8 + 3 * wave(u), left: 34, tilt: 10 });
    p.tail({ sweep: 128, wave: 1.5, at: u });
    p.breathe(u, 1.8);
    arms(p, { elbow: 20, swing: 6 });
    p.blink(1 - 0.55 * hold(t, 2.4, 2.6, 3.6, 4.4));
  }),
};
function round(p: APose, u: number, a: ClipContext, way: 1 | -1): void {
  carry(p, a);
  pace(p, u, a.gaits.walk, { much: 0.5, turn: way });
  p.spine({ left: 12 * way });
  p.neck({ left: 20 * way }).head({ left: 12 * way });
  p.tail({ sweep: -26 * way });
}
function asleep(p: APose, k: number): void {
  // (the chin on the ground, or as near to it as the neck comes)
  const b = B(p);
  seek(p, k, (0.02 + 0.045 * b.hs + under(p)) / legOf(p.skel), (v) => { p.neck({ up: -(92 + 170 * b.perch) * v, left: 34 * v }); p.head({ up: (62 + 130 * b.perch) * v, left: 12 * v, tilt: 7 * v }); });
  p.tail({ sweep: 30 + 60 * k });
}
/** On its side, `k` of the way over; the neck and the tail let go after it by `limp`. */
function fallen(p: APose, k: number, limp: number): void {
  down(p, k);
  p.neck({ up: -10 * limp, left: 16 * limp }).head({ up: -12 * limp, left: 8 * limp });
  p.tail({ sweep: 12 * limp, up: -4 * limp });
  arms(p, { swing: 14 * k, elbow: 12 * k, out: -6 * k });
}
// ---- its voices ----
/** The breath drawn with the head back, and let go from the hips with the head low and ahead. */
function roar(p: APose, t: number, _a: ClipContext): void {
  const w = hold(t, 0.05, 0.55, 0.65, 0.95), s = hold(t, 0.68, 0.95, 1.8, 2.45), jit = wave(t * 10) * hold(t, 0.85, 1, 1.7, 2);
  p.z += -0.08 * w + 0.14 * s;
  p.y += 0.02 * w - 0.13 * s;
  tilt(p, 13 * w - 11 * s + 0.5 * jit);
  p.neck({ up: 16 * w - 15 * s, left: 8 * s * wave((t - 0.9) * 0.9) }).head({ up: -10 * w + 25 * s + 0.8 * jit, left: 6 * s * wave((t - 0.95) * 0.9), tilt: 4 * jit * 0.4 });
  p.jaw(8 * w + 54 * hold(t, 0.72, 0.95, 1.7, 2.1) + 1.6 * jit);
  p.turn('Tongue', 7 * jit * 0.6 - 5 * s).turn('Tongue2', -9 * s);
  p.tail({ up: 9 * s - 6 * w, curl: 8 * s, wave: 4 * s, at: t * 1.4 });
  arms(p, { swing: 22 * s - 10 * w, out: 22 * s, elbow: 16 * w - 6 * s, hand: -22 * s + 4 * jit });
  p.blink(0.35 * s);
}
/** Three sharp barks, each from the hips. */
function bark(p: APose, t: number): void {
  const k = hold(t, 0.1, 0.5, 2, 2.5), y = Math.max(hold(t, 0.62, 0.74, 0.84, 1.04), hold(t, 1.08, 1.2, 1.3, 1.5), hold(t, 1.54, 1.66, 1.86, 2.1));
  tilt(p, 10 * k - 5 * y);
  p.y -= 0.05 * y;
  p.neck({ up: 8 * k - 9 * y, left: 10 * wave(t * 0.4) * k }).head({ up: 16 * y - 7 * k });
  p.jaw(40 * y + 4 * k);
  p.tail({ up: 7 * k, curl: 14 * y });
  arms(p, { swing: 10 * k, elbow: 20 * k - 16 * y, out: 18 * y });
}
/** The neck bowed, the chin down, and a drum in the throat. */
function boom(p: APose, t: number): void {
  const k = hold(t, 0.1, 0.55, 2, 2.5), y = Math.max(hold(t, 0.62, 0.8, 1, 1.25), hold(t, 1.35, 1.52, 1.75, 2.05));
  tilt(p, 8 * k + 4 * y);
  p.neck({ up: 6 * k }).head({ up: -26 * k - 8 * y });
  // (its throat swells with it)
  const n = p.skel.roles.neck, s = 1 + 0.2 * y;
  p.scales.set(n[1], [s, s, 1]);
  p.scales.set(n[2], [1 / s, 1 / s, 1]);
  p.jaw(3 + 4 * y);
  p.tail({ up: 9 * y, sweep: 8 * wave(t * 0.7) * k });
  arms(p, { elbow: 16 * k, out: 12 * y });
  p.blink(0.6 * k);
}
/** One long note through the pipe on its head. */
function honk(p: APose, t: number): void {
  const w = hold(t, 0.05, 0.55, 0.65, 0.9), k = hold(t, 0.62, 0.95, 1.9, 2.5), jit = wave(t * 8) * k;
  p.neck({ up: -9 * w + 20 * k }).head({ up: -8 * w + 6 * k + 0.7 * jit });
  p.up += -2 * w + 5 * k;
  p.jaw(10 * w + 21 * k);
  p.scales.set(p.skel.roles.neck[2], [1 + 0.05 * k, 1, 1]);
  p.tail({ up: 7 * k, wave: 3 * k, at: t });
  p.blink(0.7 * k);
}
/** A small one that wants something: up on its toes at every peep. */
function peep(p: APose, t: number): void {
  const k = hold(t, 0.05, 0.4, 2.1, 2.5), y = Math.max(hold(t, 0.6, 0.7, 0.86, 1), hold(t, 1.02, 1.12, 1.28, 1.42), hold(t, 1.44, 1.54, 1.9, 2.1));
  tilt(p, 12 * k + 4 * y);
  p.y += 0.06 * y;
  p.leg('H', { tip: 20 * y });
  p.neck({ up: 8 * k + 5 * y, left: 9 * wave(t * 0.9) * k }).head({ up: 8 * y });
  p.jaw(34 * y + 3 * k);
  p.tail({ up: 7 * k, sweep: 20 * wave(t * 1.4) * k });
  arms(p, { out: 40 * y + 8 * k, elbow: 10 * k, swing: 12 * k });
}
/** Those that end or begin with its belly on the ground: the tail lies there too. */
const LYING = new Set(['LieDown', 'Lie', 'FallAsleep', 'Sleep', 'GetUp']);
const CLIPS: Record<string, AnimalClip | null> = { ...Object.fromEntries(Object.entries({ ...FIGHTING, ...(fights(['Bite', 'Lunge', 'Charge']) as Record<string, AnimalClip>), ...OWN }).map(([n, c]) => [n, { ...c, fn: (p: APose, t: number, u: number, a: ClipContext) => { c.fn(p, t, u, a); if (LYING.has(n)) settled(p); feet(p); chin(p, B(p)); } } as AnimalClip])), Canter: null };
const EGGS = hatching({
  curl: (p, k) => { p.y -= 0.6 * k; p.z -= 0.16 * k; p.leg('H', { lay: 0.8 * k, ahead: 0.16 * k, splay: 12 * k }); tilt(p, 34 * k); p.neck({ up: -112 * k, left: 16 * k }).head({ up: -30 * k, left: 18 * k }); arms(p, { elbow: 20 * k }); },
  leap: (p, air, crouch) => { p.leg('H', { up: 0 }); for (const id of ['HL', 'HR']) { const g = p.legs[id]; g.up += 0.12 * air; g.flat = Math.min(g.flat, 1 - air); g.curl += 40 * air; } arms(p, { out: 46 * air, swing: 20 * air, elbow: 16 * crouch }); },
  jaw: (p, open) => void p.jaw(open),
  after: feet,
});
/** On two legs at any speed: one foot and the other, never both together. */
const GAIT: Record<string, Partial<Gait>> = {
  walk: { time: 1.12, stride: 1.62, down: 0.62, beats: { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75 }, lift: [0.15, 0.24], flex: [55, 22], curl: 62, tip: 36, out: -0.045, bob: { much: 0.028, times: 2, at: 0.3 }, sway: 0.075, roll: 3.2, bend: 7, nod: { much: 1.5, times: 2, at: 0.05 } },
  trot: { time: 0.72, stride: 2.2, down: 0.46, beats: { HL: 0, FR: 0.01, HR: 0.5, FL: 0.51 }, lift: [0.26, 0.28], flex: [75, 26], curl: 70, tip: 40, out: -0.05, carry: -0.03, bob: { much: 0.035, times: 2, at: 0.44 }, sway: 0.04, roll: 2.4, bend: 6, nod: { much: 1.5, times: 2, at: 0.4 } },
  gallop: { time: 0.52, stride: 3.3, down: 0.32, beats: { HL: 0, HR: 0.5, FL: 0, FR: 0.5 }, lift: [0.3, 0.4], ahead: [0, 0.02], flex: [70, 34], curl: 80, tip: 44, out: -0.07, carry: -0.07, bob: { much: 0.045, times: 2, at: 0.42 }, sway: 0.025, roll: 2, bend: 7, pitch: { much: 0, at: 0 }, arch: { much: 0, at: 0 }, nod: { much: 1, times: 2, at: 0.3 } },
  stalk: { time: 2.2, stride: 1.3, down: 0.72, beats: { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75 }, lift: [0.17, 0.26], flex: [50, 20], curl: 60, tip: 22, out: -0.045, carry: -0.24, bob: { much: 0.012, times: 2, at: 0.3 }, sway: 0.09, roll: 3, bend: 8, nod: { much: 0, times: 2, at: 0 } },
};

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
/** Skin for what goes round both jaws: `low` 0 goes with the head, 1 with the jaw. */
const jaws = (k: Kit) => { const a = k.on('Head'), b = k.on('Jaw'); return (low: number): Skin => skinMix(new Float32Array(a.length), a, b, low); };
/** Where a seat has room: just behind the shoulders, or, where a sail stands there, before it at the root of the neck. */
function seatAt(k: Kit): { z: number; r: number; girth?: Vector3; long: number } {
  const b = bodyOf(k.skel), g = k.need('girth'), high = (z: number) => b.fin(b.L.behind(z));
  if (high(g.at.z) < 0.02) return { z: g.at.z - g.r * 0.28, r: g.r * 0.84, long: 1 };
  let z = k.j('Neck3')[2]; while (high(z) < 0.02) z -= 0.004;
  const r = g.r * 0.6, m = z + r * 0.95, c = v3(k.j('Neck1')).lerp(v3(k.j('Chest')), 0.4);
  return { z: m, r, long: 0.82, girth: new Vector3(0, c.y - 0.01, m - r * 0.1) };
}
/** How far over the plain outline of the skull a place on top of it is: a dome, a crest. */
const raised = (b: Head, z: number, p: Vector3): number => { const o = wide(b.skull.top, z); return (p.y - b.H(0, o.y + o.up, z)[1]) / b.hs; };
const GEAR: WearDef[] = [
  {
    id: 'tyrant-saddle', label: 'Tyrant saddle', about: 'A high-backed saddle with a grip for both hands. The grip is worn. So is the rider.', slot: 'back',
    channels: { pad: { kind: 'felt', color: '#2f6b6b' }, trim: { kind: 'braid', color: '#e0b04e' }, leather: { kind: 'leather', color: '#8a4f2c' }, dark: { kind: 'leather', color: '#4a2a1c' }, brass: { kind: 'metal', color: '#c9973f' }, iron: { kind: 'metal', color: '#6d7278' }, bone: { kind: 'plastic', color: '#efe4c8' }, roll: { kind: 'stripe', color: '#b8452f' } },
    build(k) {
      const a = seatAt(k), s = seat(k, a.z, a.r, { pad: 'pad', trim: 'trim', leather: 'leather', dark: 'dark', brass: 'brass', iron: 'iron' }, { long: a.long, girth: a.girth, high: 1.25 }), { S, r, t, skin } = s;
      // two teeth for a pommel, and a blanket rolled up behind it
      for (const q of [1, -1]) k.spike('bone', [S(0.2 * q, 0.2, 0.84), S(0.33 * q, 0.42, 1.0), S(0.36 * q, 0.62, 1.22)], r * 0.066, skin, { cols: 8, steps: 5 });
      if (!a.girth) {
        const z = s.z0 + r * 0.12, c = k.flesh.hit([0, s.top.y - r * 0.6, z], [0, 1, 0], 2, true)!, R = r * 0.17, y = c.y + t * 2 + R, W = r * 0.72, rs = k.trunkAt(c), x = (f: number) => new Vector3(f * W, y - f * f * R * 0.8, z);
        k.spike('roll', [x(-1), x(-0.5), x(0), x(0.5), x(1)], R, rs, { tip: 1, steps: 10, cols: 14 });
        for (const e of [-1, 1]) { for (const [q, col] of [[0.98, 'dark'], [0.66, 'roll'], [0.34, 'dark']] as const) k.bead(col, x(e).add(new Vector3(e * r * 0.02 * (1 - q), 0, 0)), [r * (0.012 + 0.03 * (1 - q)), R * q, R * q], rs, { rows: 5, cols: 14 }); hoop(k, 'dark', x(e * 0.52), X, R * 1.07, [r * 0.045, r * 0.014], rs, 16); buckle(k, 'brass', { p: x(e * 0.52).add(new Vector3(0, R * 0.76, -R * 0.8)), n: new Vector3(0, 0.7, -0.7) }, r * 0.13, X, rs); }
      }
      // a strap before the chest keeps it from going back
      const f = s.z1 - r * 0.35, h = r * 1.5, c = new Vector3(0, s.top.y - h * 0.75, f + h * 0.42), n = new Vector3(0, 0.62, 1).normalize(), b = k.strap('dark', c, n, { wide: r * 0.15, thick: t * 0.8, off: (p) => (p.y > s.low ? t * 2 : t * 0.4), lie: true }), m = b[b.length >> 1], d = r * 0.13;
      ball(k.sink('brass'), facingTo(m.p, m.n, [d, d, d * 0.35]), k.trunkAt(m.p), { rows: 6, cols: 16 });
      ball(k.sink('bone'), facingTo(m.p.clone().addScaledVector(m.n, d * 0.2), m.n, [d * 0.55, d * 0.55, d * 0.35]), k.trunkAt(m.p), { rows: 6, cols: 12 });
    },
  },
  {
    id: 'tyrant-muzzle', label: 'Muzzle', about: 'Strong leather, brass rivets, and a small sign: it is only being polite.', slot: 'face',
    channels: { strap: { kind: 'leather', color: '#7a3f28' }, edge: { kind: 'leather', color: '#3c2117' }, brass: { kind: 'metal', color: '#c9973f' } },
    build(k) {
      const b = bodyOf(k.skel), hs = b.hs, on = jaws(k), q = b.skull, zt = q.top[q.top.length - 1].z, z1 = lerp(q.eye[2], zt, 0.7), z0 = lerp(q.eye[2], zt, 0.3), big = wide(q.top, z0).w / 0.05, W = 0.0125 * hs * Math.sqrt(big), t = 0.0028 * hs, N = 32, rings = [muzzleRing(b, z0, t, N), muzzleRing(b, z1, t, N)];
      const band = (r: ReturnType<typeof muzzleRing>, w: number) => {
        sweep(k.sink('strap'), r.map((e) => e.p), () => [w, t], (_p, f) => on(r[Math.round(f * N) % N].low), { closed: true, cols: 8, up: Z });
        for (const e of [-1, 1]) sweep(k.sink('edge'), r.map((v) => v.p.clone().addScaledVector(v.n, t * 0.5).add(new Vector3(0, 0, e * w * 0.93))), t * 0.7, (_p, f) => on(r[Math.round(f * N) % N].low), { closed: true, cols: 5 });
      };
      band(rings[0], W); band(rings[1], W * 0.9);
      const rivet = (p: Vector3, n: Vector3, low: number, r = W * 0.34) => stud(k, 'brass', { p, n }, r, r * 0.6, on(low));
      // four bars between them: over the snout, under the chin, and one down each side, where the lips meet
      for (const [i, w] of [[0, 1], [N / 2, 1], [Math.round(N * 0.21), 0.72], [N - Math.round(N * 0.21), 0.72], [Math.round(N * 0.36), 0.72], [N - Math.round(N * 0.36), 0.72]] as const) {
        const l = [0, 0.25, 0.5, 0.75, 1].map((f) => muzzleRing(b, lerp(z0, z1, f), t * (1 + 2 * (f === 0 || f === 1 ? 1 : 0.4)), N)[i]);
        k.cord('strap', l.map((e) => e.p), [t, W * 0.8 * w], on(l[2].low), { up: l[2].n, cols: 6 });
        for (const e of [l[0], l[4]]) rivet(e.p.clone().addScaledVector(e.n, t), e.n, e.low);
      }
      // up between the eyes to the crown, and round behind the jaw to a buckle
      const top: Vector3[] = []; let clear = true; for (let i = 0; i <= 9; i++) { const z = lerp(z0, 0.012, i / 9), p = k.flesh.hit(b.H(0, 0, z), [0, 1, 0]); if (!p) continue; if (raised(b, z, p) > 0.022) clear = false; top.push(p.addScaledVector(k.flesh.normal(p.x, p.y, p.z, new Vector3()), t)); }
      // (not over a dome or a crest)
      if (clear) k.cord('strap', top, [t, W * 0.8], on(0), { up: Y, cols: 6 });
      const c = v3(b.H(0, -0.012, 0.004)), lash_ = new Vector3(0, 0.26, 1).normalize(), s = k.strap('strap', c, lash_, { wide: W * 1.7, thick: t * 1.6, lie: true, limbs: true, of: k.only('Head', 'Jaw'), off: t * 0.3, skin: (p) => on(smoothstep(b.H(0, -0.03, 0)[1], b.H(0, -0.075, 0)[1], p.y) * 0.8) }), n = s.length;
      const e = s[Math.round(n * 0.27)]; buckle(k, 'brass', { p: e.p, n: e.n }, W * 1.75, new Vector3().crossVectors(lash_, e.n), on(0.2));
      for (const f of [0, 0.14, 0.86]) { const v = s[Math.round(n * f) % n]; rivet(v.p, v.n, 0, W * 0.4); }
      k.sides((d) => { const i = d > 0 ? Math.round(N * 0.21) : N - Math.round(N * 0.21), a = rings[0][i], z = s[Math.round(n * (d > 0 ? 0.33 : 0.67))], m = a.p.clone().lerp(z.p, 0.5), l = k.flesh.hit([0, m.y, m.z], [d, 0, 0]); if (l) m.x = l.x + d * t; k.cord('strap', [a.p, a.p.clone().lerp(m, 0.5).add(new Vector3(d * t * 2, 0, 0)), m, m.clone().lerp(z.p, 0.5).add(new Vector3(d * t * 2, 0, 0)), z.p], [t, W * 0.72], on(0.35), { up: new Vector3(d, 0, 0), cols: 6 }); });
    },
  },
  {
    id: 'tyrant-goggles', label: 'Goggles', about: 'Brass, leather and amber glass. At its speed a fly in the eye is no joke.', slot: 'face',
    channels: { brass: { kind: 'metal', color: '#b98a3e' }, leather: { kind: 'leather', color: '#6b3a24' }, band: { kind: 'braid', color: '#3a2a26' }, glass: { kind: 'glass', color: '#ffb84a', opacity: 0.38 } },
    build(k) {
      const b = bodyOf(k.skel), hs = b.hs, q = b.skull, skin = k.on('Head'), R = q.eyeR * 1.28 * hs, look = v3(q.look).normalize(), eye = b.H(...q.eye);
      k.sides((s) => {
        const d = new Vector3(look.x * s, look.y, look.z), c = new Vector3(eye[0] * s, eye[1], eye[2]), at = (f: number) => c.clone().addScaledVector(d, f * q.eyeR * hs), side = new Vector3().crossVectors(Y, d).normalize(), up = new Vector3().crossVectors(d, side), rim = (f: number, r: number) => Array.from({ length: 22 }, (_, i) => at(f).addScaledVector(side, Math.cos((i / 22) * TAU) * r).addScaledVector(up, Math.sin((i / 22) * TAU) * r));
        // a cup of leather to the skin, two rings and the glass between them
        const cup = [rim(-0.55, R * 1.3), rim(0.1, R * 1.2), rim(0.72, R * 1.06)], P2 = new Float32Array(3 * 22 * 3), N2 = new Float32Array(P2.length);
        cup.forEach((r, i) => r.forEach((p, j) => { const o = (i * 22 + j) * 3; p.toArray(P2, o); p.clone().sub(at(0)).toArray(N2, o); }));
        addGrid(k.sink('leather'), 3, 22, P2, () => skin, { closed: true, hint: N2 });
        hoop(k, 'brass', at(0.76), d, R * 1.06, [R * 0.13, R * 0.12], skin, 22); hoop(k, 'brass', at(0.98), d, R * 0.96, R * 0.07, skin, 22);
        for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.3; k.bead('brass', at(0.9).addScaledVector(side, Math.cos(a) * R * 1.12).addScaledVector(up, Math.sin(a) * R * 1.12), R * 0.085, skin, { rows: 5, cols: 7 }); }
        ball(k.sink('glass'), facingTo(at(0.86), d, [R * 0.98, R * 0.98, R * 0.42]), skin, { rows: 7, cols: 20 });
      });
      // over the snout from one to the other, and round the back of the head
      let zb = q.eye[2] + q.eyeR * 0.9; for (let i = 0; i < 14; i++) { const p = k.flesh.hit(b.H(0, 0, zb), [0, 1, 0]); if (p && raised(b, zb, p) < 0.014) break; zb += 0.005; }
      const xb = q.eye[0] * 0.72, line = [-1, -0.5, 0, 0.5, 1].map((x) => { const o = b.H(x * xb, 0, zb), p = k.flesh.hit(o, [0, 1, 0]) ?? v3(o); return p.addScaledVector(Y, 0.002 * hs); });
      k.cord('leather', [new Vector3(-eye[0] * 1.02, eye[1] + R * 0.2, eye[2] + R * 0.95), ...line, new Vector3(eye[0] * 1.02, eye[1] + R * 0.2, eye[2] + R * 0.95)], [0.0032 * hs, R * 0.3], skin, { up: Y, cols: 6 });
      const back = v3(b.H(0, q.top[0].y + q.top[0].up * 0.55, -0.02)), e = v3(eye).setX(0), way = back.clone().sub(e).normalize(), s = k.strap('band', e.clone().lerp(back, 0.45), new Vector3(0, way.z, -way.y), { wide: R * 0.62, thick: 0.003 * hs, off: 0.001, lie: true, limbs: true, arc: [-112, 112], skin: () => skin }), m = s[Math.round(s.length * 0.24)];
      buckle(k, 'brass', { p: m.p, n: m.n }, R * 0.62, new Vector3().crossVectors(new Vector3(0, way.z, -way.y), m.n), skin);
    },
  },
  {
    id: 'tyrant-satchel', label: 'Satchel', about: 'For letters, maps and half a sandwich. The feather is somebody else\'s.', slot: 'body',
    channels: { strap: { kind: 'leather', color: '#5a3320' }, bag: { kind: 'leather', color: '#a5672f' }, flap: { kind: 'leather', color: '#8a4f28' }, stitch: { kind: 'braid', color: '#e6c98a' }, brass: { kind: 'metal', color: '#c9973f' }, paper: { kind: 'cloth', color: '#efe3c2' }, feather: { kind: 'cloth', color: '#c8452e' }, tip: { kind: 'cloth', color: '#f0b04a' } },
    build(k) {
      const g = k.need('girth'), r = g.r, t = r * 0.055, n = new Vector3(-0.34, 0.1, 1).normalize(), z = g.at.z - r * 0.35, c = new Vector3(0, g.at.y, z);
      clearAway(k, (p) => Math.abs(p.clone().sub(c).dot(n)) < r * 0.16);
      const s = k.strap('strap', c, n, { wide: r * 0.17, thick: t, off: t * 0.3, lie: true }), N = s.length;
      for (const e of [-1, 1]) sweep(k.sink('stitch'), s.map((q) => q.p.clone().addScaledVector(n, e * r * 0.062)), r * 0.009, (_p, f) => k.trunkAt(s[Math.round(f * N) % N].p), { closed: true, cols: 4 });
      const b0 = s[Math.round(N * 0.1)]; buckle(k, 'brass', { p: b0.p, n: b0.n }, r * 0.22, new Vector3().crossVectors(n, b0.n), k.trunkAt(b0.p));
      // the bag on its left flank, lying against the ribs
      const h = s[Math.round(N * 0.245)], up = new Vector3(0, 1, 0).addScaledVector(h.n, -h.n.y).normalize(), a = new Vector3().crossVectors(up, h.n).normalize(), skin = k.trunkAt(h.p), W = r * 0.52, H = r * 0.42, T = r * 0.17, M = new Matrix4().makeBasis(a, up, h.n.clone()).setPosition(h.p.clone().addScaledVector(h.n, T * 0.95 + t)), P2 = (x: number, y: number, q: number) => new Vector3(x * W, y * H, q * T).applyMatrix4(M), soft = (f: number) => (v: Vector3) => { const m = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)) || 1; v.multiplyScalar(lerp(1, 1 / m, f)); };
      if (a.z < 0) a.negate();
      ball(k.sink('bag'), M.clone().multiply(new Matrix4().makeScale(W, H, T)), skin, { rows: 14, cols: 24, warp: (v) => { soft(0.68)(v); v.x *= 1 - 0.1 * v.y; } });
      ball(k.sink('flap'), M.clone().multiply(new Matrix4().makeTranslation(0, H * 0.42, T * 0.16)).multiply(new Matrix4().makeScale(W * 1.02, H * 0.64, T * 1.04)), skin, { rows: 14, cols: 24, warp: (v) => { soft(0.68)(v); v.x *= 1 - 0.07 * v.y; if (v.y < 0) v.y *= 1.25 - 0.5 * v.x * v.x; } });
      const edge_ = [-1, -0.72, -0.36, 0, 0.36, 0.72, 1].map((x) => P2(x * 0.9, 0.42 - 0.64 * (1.0 - 0.34 * x * x) + 0.02, 1.02)); k.cord('stitch', edge_, r * 0.012, skin, { cols: 5 });
      k.cord('strap', [P2(0, 0.7, 1.1), P2(0, 0.2, 1.22), P2(0, -0.34, 1.14)], [t * 0.4, W * 0.12], skin, { up: h.n, cols: 6 });
      buckle(k, 'brass', { p: P2(0, -0.05, 1.27), n: h.n }, W * 0.3, up, skin);
      for (const x of [-1, 1]) for (const y of [-0.74, 0.5]) k.bead('brass', P2(x * 0.72, y, y > 0 ? 1.2 : 0.86), r * 0.026, skin, { rows: 5, cols: 8 });
      // a rolled map and a feather look out of it
      const m0 = P2(0.42, 0.55, 0), m1 = P2(0.62, 1.75, 0.1); k.spike('paper', [m0, m0.clone().lerp(m1, 0.5), m1], r * 0.075, skin, { tip: 1, steps: 3, cols: 12 });
      hoop(k, 'feather', m0.clone().lerp(m1, 0.72), m1.clone().sub(m0), r * 0.08, r * 0.014, skin, 12); k.bead('strap', m1.clone().addScaledVector(m1.clone().sub(m0).normalize(), r * 0.001), [r * 0.045, r * 0.008, r * 0.045], skin, { rows: 4, cols: 10 });
      plume(k, 'feather', 'tip', P2(-0.42, 0.6, 0), up.clone().addScaledVector(a, -0.45).normalize(), a, r * 0.62, r * 0.085, skin);
    },
  },
  {
    id: 'tyrant-armour', label: 'Spiked plates', about: 'Five plates of black iron over the back, each with a row of spikes. As if it needed them.', slot: 'body',
    channels: { iron: { kind: 'metal', color: '#5b6068' }, rim: { kind: 'metal', color: '#b98a3e' }, spike: { kind: 'metal', color: '#d5d8d6' }, strap: { kind: 'leather', color: '#4a2a1c' } },
    build(k) {
      const g = k.need('girth'), b = bodyOf(k.skel), r = g.r, t = r * 0.05, tr = k.j('Neck1')[2] - k.j('Hips')[2], z0 = k.j('Hips')[2] - tr * 0.08, z1 = k.j('Neck1')[2] + tr * 0.04, n = 5, long = (z1 - z0) / n, line = (z: number) => v3(backBetween(k, z, z + 0.001, 2)[0]);
      const grids: Vector3[][][] = [], M = 9;
      // from behind forward, each with its hind edge over the front of the one behind it
      for (let i = 0; i < n; i++) {
        const a = z0 + i * long, f = (i + 0.5) / n, to = lerp(74, 58, Math.abs(f - 0.45) * 2);
        grids.push(k.cloth('iron', Array.from({ length: 7 }, (_, u) => { const v = u / 6, z = lerp(a - long * 0.3, a + long * 0.98, v); return Array.from({ length: M * 2 + 1 }, (_, j) => { const w = j / M - 1, back = z - long * 0.2 * (1 - w * w) * (1 - v), q = onHide(k, line(back), Z, 90 - Math.abs(w) * to, Math.sign(w) || 1) ?? { p: line(back), n: Y }; return q.p.clone().addScaledVector(q.n, t * lerp(2.6, 0.7, Math.pow(v, 0.7))); }); }), { off: t * 0.6, thick: t * 0.8, even: 1, hem: 'rim', skin: k.trunkAt }));
      }
      clearAway(k, (p) => p.z > z0 - long * 0.35 && p.z < z1 && grids.some((q) => p.y > Math.min(q[3][0].y, q[3][M * 2].y) && p.z > q[0][M].z && p.z < q[6][M].z));
      const sail = (z: number) => b.fin(b.L.behind(z)) > 0.02;
      grids.forEach((q, i) => { for (const w of [-0.82, -0.42, 0, 0.42, 0.82]) {
        const j = Math.round((w + 1) * M), p = q[2][j], e = new Vector3().crossVectors(q[3][j].clone().sub(q[1][j]), q[2][Math.min(M * 2, j + 1)].clone().sub(q[2][Math.max(0, j - 1)])).normalize(), skin = k.trunkAt(p), l = r * lerp(0.42, 0.2, Math.abs(w)) * (0.8 + 0.35 * Math.sin(Math.PI * ((i + 0.6) / n)));
        if (e.y < 0) e.negate();
        if (w === 0 && sail(p.z)) continue;
        stud(k, 'rim', { p, n: e }, r * 0.088, r * 0.04, skin);
        const a = p.clone().addScaledVector(e, -t); k.spike('spike', [a, a.clone().addScaledVector(e, l * 0.55), a.clone().addScaledVector(e, l * 0.96).addScaledVector(Z, -l * 0.3)], r * 0.066, skin, { cols: 8, steps: 5 });
      } });
      // it is buckled on behind the arms and before the haunches
      for (const c of [g.at, new Vector3(0, line(z0 + long * 1.6).y, z0 + long * 1.6)]) {
        const s = k.strap('strap', c, Z, { wide: r * 0.16, thick: t * 0.8, off: t * 0.2, lie: true, arc: [66, 294] });
        for (const f of [0.14, 0.86]) { const e = s[Math.round((s.length - 1) * f)]; buckle(k, 'rim', e, r * 0.2, new Vector3().crossVectors(Z, e.n), k.trunkAt(e.p)); }
      }
    },
  },
];

registerSpecies({
  id: ID,
  label: 'Tyrant and other hunters',
  about: 'Dinosaurs on two legs: the biggest mouth that ever walked, and its quicker, feathered, crested and toothless kin.',
  group: 'old',
  plan: 'quadruped',
  scale: 7,
  sliders: {
    head: { label: 'Head', min: 0.4, max: 1.6 },
    eyes: { label: 'Eyes', min: 0.8, max: 1.5 },
    snout: { label: 'Snout', min: 0.6, max: 1.4 },
    depth: { label: 'Depth of the snout', min: 0.7, max: 1.35 },
    neck: { label: 'Neck', min: 0.7, max: 2.4 },
    rise: { label: 'How upright the neck is', min: 0.4, max: 1.8 },
    trunk: { label: 'Length', min: 0.75, max: 1.3 },
    bulk: { label: 'Bulk', min: 0.45, max: 1.3 },
    legs: { label: 'Legs', min: 0.7, max: 1.35 },
    arms: { label: 'Arms', min: 0.5, max: 2 },
    tail: { label: 'Tail', min: 0.6, max: 1.35 },
    teeth: { label: 'Teeth', min: 0, max: 1.6 },
    claws: { label: 'Claws', min: 0.5, max: 1.7 },
    crest: { label: 'Crest', min: 0, max: 1.6 },
    spines: { label: 'Spines', min: 0, max: 1.8 },
    sail: { label: 'Sail', min: 0, max: 1.4, def: 0 },
    feathers: { label: 'Feathers', min: 0, max: 1.5, def: 0 },
  },
  options: {
    skull: { label: 'Skull', values: ['heavy', 'slim', 'short', 'long', 'beaked', 'domed', 'billed'] },
    crest: { label: 'Crest', values: ['bumps', 'none', 'horned', 'two', 'tube', 'dome'] },
    stance: { label: 'Stands on', values: ['two', 'four'] },
    hand: { label: 'Hands', values: ['two', 'three', 'hook'] },
    claw: { label: 'Foot claw', values: ['plain', 'sickle'] },
    mask: { label: 'Mask', values: ['band', 'none'] },
    pupil: { label: 'Pupil', values: ['slit', 'round'] },
    egg: { label: 'Egg to hatch from', values: ['none', 'shell'] },
  },
  patterns: ['banded', 'barred', 'saddled', 'toothed', 'spotted', 'plain'],
  colors: { coat: '#a8693c', back: '#7a3f2a', light: '#d9a866', belly: '#ecd3a0', mark: '#3f2a28', rim: '#d98a4a', ink: '#2a1a18', foot: '#6b4a3a', crest: '#c8452e', quill: '#3f5a78', vane: '#d9c08a', dome: '#d9a866', beak: '#4a3a30', sail: '#c25a34', egg: '#efe2c4', speck: '#9a7a5a', horn: '#b9a684', eyes: '#f0b428', mouth: '#a8433f', throat: '#4a1a20' },
  breeds: {
    tyrant: { label: 'Tyrant', about: 'A head as long as a man is tall, teeth like bananas, and two arms it would rather not talk about.', clips: { SickleKick: null } },
    raptor: { label: 'Raptor', about: 'Feathered to the wrists, quick as a cat, with a sickle on each foot that never touches the ground.', size: 0.2, body: { head: 0.86, neck: 1.35, rise: 1.25, bulk: 0.6, legs: 1.02, arms: 1.55, tail: 1.05, trunk: 0.86, feathers: 1, spines: 0, claws: 1.1 }, options: { skull: 'slim', crest: 'none', hand: 'three', claw: 'sickle' }, pattern: 'barred', colors: { coat: '#5f8792', back: '#2f4f63', light: '#d8b987', belly: '#f2e4bd', mark: '#1c2a38', rim: '#a9c4b4', foot: '#c98f3a', crest: '#d2472c', quill: '#24425a', vane: '#d8e0d0', eyes: '#f4c431' }, clips: { Butt: null } },
    horned: { label: 'Horned hunter', about: 'A bulldog\'s face under two bull\'s horns, and studs down its back.', size: 0.72, body: { head: 0.92, bulk: 0.86, legs: 1.08, arms: 0.62, neck: 1.1, tail: 1.08, spines: 1.2 }, options: { skull: 'short', crest: 'horned', hand: 'three' }, pattern: 'saddled', colors: { coat: '#9c3f34', back: '#5c2230', light: '#d98452', belly: '#eec795', mark: '#2a1822', rim: '#e8a552', foot: '#4a2f34', crest: '#e8a552', horn: '#e6d3a4', eyes: '#f7d23c' }, clips: { SickleKick: null, Fish: null } },
    sailback: { label: 'Sail-back', about: 'It stands in the river to its knees and waits for fish as long as you are.', size: 1.12, body: { head: 0.98, bulk: 0.92, legs: 0.78, arms: 1.35, neck: 1.35, trunk: 1.16, tail: 1.1, sail: 1 }, options: { skull: 'long', crest: 'none', hand: 'hook' }, pattern: 'banded', colors: { coat: '#5e8272', back: '#355650', light: '#a9bb8c', belly: '#e8e0b2', mark: '#203438', rim: '#a8c792', foot: '#3c4e4a', crest: '#f0b23c', sail: '#cf5a34', eyes: '#e8b52a' }, clips: { SickleKick: null, Butt: null } },
    crested: { label: 'Crested runner', about: 'Two thin crests like the halves of a plate, and very proud of them.', size: 0.55, body: { head: 0.8, bulk: 0.7, legs: 1.06, arms: 1.15, neck: 1.35, rise: 1.15, tail: 1.12 }, options: { skull: 'slim', crest: 'two', hand: 'three' }, pattern: 'toothed', colors: { coat: '#d9ab3f', back: '#3f7049', light: '#ecd07a', belly: '#f6e9bd', mark: '#27452f', rim: '#8fb04e', foot: '#54604a', crest: '#d63f33', eyes: '#e4572a' }, clips: { Butt: null } },
    runner: { label: 'Ostrich-like runner', about: 'Big eyes, no teeth, and nobody behind it for long.', size: 0.45, body: { head: 0.74, bulk: 0.62, legs: 1.3, arms: 1.45, neck: 1.95, rise: 1.6, tail: 0.92, trunk: 0.88, feathers: 0.7, claws: 0.7, spines: 0 }, options: { skull: 'beaked', crest: 'none', hand: 'three', pupil: 'round', mask: 'none' }, pattern: 'plain', colors: { coat: '#b79a7d', back: '#6a5247', light: '#e0c7a6', belly: '#f3e6cf', mark: '#3a2d2a', rim: '#d8a79a', foot: '#a08a78', crest: '#c96a5a', quill: '#2e2a2e', vane: '#f3eee0', beak: '#54443c', eyes: '#b5672a' }, clips: { Butt: null, BiteAndShake: null } },
    butter: { label: 'Thick-skulled butter', about: 'A crash helmet of solid bone with a crown of knobs, and one way of settling an argument.', size: 0.42, body: { head: 0.98, bulk: 0.78, legs: 0.94, arms: 0.95, neck: 1.1, rise: 1.2, tail: 0.98, trunk: 0.94 }, options: { skull: 'domed', crest: 'dome', hand: 'three', pupil: 'round', mask: 'none' }, pattern: 'spotted', colors: { coat: '#7f9a4c', back: '#4d6a3a', light: '#c9c878', belly: '#efe8b8', mark: '#5a3a2a', rim: '#c79a4a', foot: '#5a5a3a', crest: '#c79a4a', dome: '#4f86a8', eyes: '#d8472c' }, clips: { SickleKick: null, Fish: null, BiteAndShake: null, Ambush: null } },
    duckbill: { label: 'Duckbill', about: 'A duck\'s bill, a horse\'s patience and a trombone on its head. Walks on four legs and runs on two.', size: 0.95, body: { head: 0.98, bulk: 1.0, legs: 0.96, neck: 1.35, rise: 1.0, tail: 1.02, trunk: 1.12 }, options: { skull: 'billed', crest: 'tube', stance: 'four', pupil: 'round', mask: 'none' }, pattern: 'banded', colors: { coat: '#c07a48', back: '#6d4a56', light: '#e8b777', belly: '#f5deae', mark: '#4a3350', rim: '#e6955a', foot: '#6e5550', crest: '#3f8f98', beak: '#e2b45a', eyes: '#8a4a22' }, clips: { SickleKick: null, Fish: null, BiteAndShake: null, Ambush: null } },
    hatchling: { label: 'Hatchling', about: 'All head, all eyes and all appetite, with down on its back and shell behind its ears.', size: 0.12, body: { head: 1.32, snout: 0.66, depth: 0.94, bulk: 0.9, legs: 0.86, arms: 1.1, neck: 0.95, rise: 1.25, tail: 0.72, trunk: 0.8, teeth: 0.4, claws: 0.7, feathers: 0.45, spines: 0, eyes: 1.42 }, options: { crest: 'none', pupil: 'round', mask: 'none', egg: 'shell' }, clips: EGGS, pattern: 'saddled', colors: { coat: '#dc9a4c', back: '#a3583a', light: '#f0c98a', belly: '#faeccb', mark: '#7a3a2c', rim: '#f0b468', foot: '#a8704a', eyes: '#f2a81e' } },
  },
  jawOpen: OPEN,
  manner: { neck: 0, head: 0, tail: 0, tailRun: 0, wag: 5, wagRate: 0.35 },
  skeleton,
  flesh,
  fur: null,
  paint,
  parts,
  gaits: GAIT,
  clips: CLIPS,
  wear: GEAR,
  channels: EGG_LOOKS,
  fine: (_x, _y, z, k) => (z > k.j('Head')[2] - 0.02 ? 1.8 : 1),
});
