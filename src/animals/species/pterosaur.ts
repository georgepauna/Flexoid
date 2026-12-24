import { carried, lie, wag } from '../clips/quadruped';
import { claws, toes } from '../dinosaurs';
import type { Toe } from '../dinosaurs';
import { stride } from '../gait';
import type { Kit } from '../kit';
import { At, bill, blade, buckle, clamp, clip, curve, D, fish, give, L, lerp, Lip, lipAt, Matrix4, mirrored, pegs, Quaternion, round, show, smoothstep, spin, stand, stitch, sweep, TAU, V, V3, v3, Vector3, wire, X, Y, YZ, Z, addGrid } from '../oldreptiles';
import type { Skin } from '../oldreptiles';
import { cells, cloud, edge, noise } from '../paint';
import type { RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, waterline, wave } from '../pose';
import { Skel } from '../skel';
import { registerSpecies } from '../types';
import type { AnimalClip, ClipContext, Traits, WearDef } from '../types';

/**
 * A flying reptile. It stands on four legs, on its hands, with the long finger that carries its wing folded up along
 * the arm: so it is of the plan of the four-legged, and every walk and rest of theirs is its own.
 *
 * **The wing** is drawn spread and kept folded. Its bones lie in one plane, which stands beside the body as it is
 * modelled and is turned out level in the air; `phi` and `open` say which way each of them goes in that plane, folded
 * and spread (degrees: 0 down the leg, which is out along the wing, 90 back). From the arm and the finger hang ribs
 * (`RibE`, `RibW`, `RibM`, `Rib1`…), bones that only the skin of the wing knows: each holds the trailing edge where it
 * is. A place of the skin is worked out on the wing as it is in the air, with the bones that hold it there, and then
 * carried back to where those bones have it when it stands. `wings` opens them in a clip.
 */
const ID = 'pterosaur';

// ---- its shape ---------------------------------------------------------------------------------------------------------------------------------------
const BILLS: Record<string, { rows: Lip[]; ridge: number; keel?: number; wide: number }> = {
  spear: { ridge: 1.35, wide: 1, rows: [L(0.045, -0.02, 0.036, 0.044, 0.03), L(0.1, -0.023, 0.028, 0.037, 0.028), L(0.2, -0.028, 0.0185, 0.026, 0.022), L(0.32, -0.03, 0.0115, 0.016, 0.015), L(0.43, -0.027, 0.004, 0.005, 0.0055)] },
  fangs: { ridge: 1.7, wide: 1, rows: [L(0.04, -0.018, 0.035, 0.038, 0.027), L(0.1, -0.021, 0.026, 0.03, 0.022), L(0.18, -0.024, 0.018, 0.021, 0.0165), L(0.25, -0.023, 0.0105, 0.0125, 0.0115), L(0.292, -0.019, 0.003, 0.004, 0.005)] },
  comb: { ridge: 1.7, wide: 0.92, rows: [L(0.04, -0.018, 0.031, 0.036, 0.024), L(0.12, -0.026, 0.0195, 0.025, 0.018), L(0.22, -0.022, 0.0125, 0.016, 0.014), L(0.33, 0.002, 0.0095, 0.0105, 0.0105), L(0.42, 0.042, 0.0045, 0.005, 0.0055)] },
  blunt: { ridge: 2.2, wide: 1.32, rows: [L(0.012, -0.022, 0.062, 0.036, 0.03), L(0.06, -0.023, 0.059, 0.033, 0.027), L(0.1, -0.021, 0.046, 0.026, 0.021), L(0.13, -0.017, 0.026, 0.0155, 0.013), L(0.145, -0.014, 0.006, 0.005, 0.005)] },
  stork: { ridge: 1.3, wide: 1.12, rows: [L(0.045, -0.022, 0.043, 0.058, 0.042), L(0.13, -0.028, 0.035, 0.053, 0.04), L(0.26, -0.035, 0.0235, 0.039, 0.031), L(0.41, -0.039, 0.0135, 0.021, 0.019), L(0.54, -0.036, 0.004, 0.005, 0.006)] },
  hook: { ridge: 1.3, wide: 1, rows: [L(0.04, -0.018, 0.037, 0.058, 0.034), L(0.1, -0.026, 0.0295, 0.055, 0.037), L(0.17, -0.036, 0.0195, 0.038, 0.031), L(0.23, -0.046, 0.0105, 0.021, 0.0175), L(0.272, -0.053, 0.003, 0.005, 0.005)] },
  // a keel over its tip and one under it, to part the water with
  keel: { ridge: 1.5, keel: 1.6, wide: 1, rows: [L(0.045, -0.018, 0.036, 0.042, 0.03), L(0.13, -0.023, 0.026, 0.033, 0.025), L(0.23, -0.027, 0.02, 0.025, 0.022), L(0.34, -0.028, 0.0165, 0.02, 0.0185), L(0.405, -0.027, 0.011, 0.014, 0.0135), L(0.43, -0.026, 0.004, 0.006, 0.006)] },
};
type Bones = Record<string, number>;
interface Geo {
  tau: number; hs: number; H: At; rows: Lip[]; bill: string; w: number; tr: (a: number, u: number) => YZ;
  /** Which way every bone of the wing goes in its plane, folded and spread; how much a rib grows on the way; how long it is, spread. */
  phi: Bones; open: Bones; grow: number; ribs: Bones; tips: [Vector3, number][];
  /** The legs as they stand, for `trail`: which way thigh, shin and foot go. */
  legs: [number, number, number]; toes: Toe[]; fingers: Toe[]; span: number;
  /** Over 0 where the neck's angle round it (`Spot.round`) goes up its back, under 0 where it goes up its front, as on all that stands steep. */
  nape: number; bare: [number, number]; crest: { foot: V3[]; edge: V3[] } | null; vane: number;
}
const GEO = new WeakMap<Skel, Geo>();
const kept2 = new Map<string, Geo>();
const keyOf = (t: Traits): string => JSON.stringify([t.body, t.options, t.toon]);
let last: [Traits, Geo] | null = null;
/** For the paint, which has only the traits to go by. */
const geoOf = (t: Traits): Geo => { if (last?.[0] !== t) last = [t, kept2.get(keyOf(t))!]; return last[1]; };
/** A way in the plane of the wing. */
const way = (phi: number): Vector3 => V(0, -Math.cos(phi * D), -Math.sin(phi * D));
const phiOf = (a: YZ, b: YZ): number => Math.atan2(-(b[1] - a[1]), -(b[0] - a[0])) / D;
const FINGER = ['Wing1', 'Wing2', 'Wing3', 'Wing4'];
/** On what each bone of the wing hangs, as far as turning in its plane goes. */
const ON: Record<string, string> = { Forearm: 'UpperArm', Hand: 'Forearm', Wing1: 'Hand', Wing2: 'Wing1', Wing3: 'Wing2', Wing4: 'Wing3', RibE: 'UpperArm', RibW: 'Forearm', RibM: 'Hand', Rib1: 'Wing1', Rib2: 'Wing2', Rib3: 'Wing3' };

function skeleton(t: Traits): Skel {
  const b = t.body, A = b.arms, w = b.bulk, hs = b.head * (1 + 0.12 * t.toon), d = 0.225 * b.trunk, G = lerp(1, w, 0.8);
  const sy = 0.03 + 0.47 * A, sin = clamp((sy - (0.03 + 0.375 * b.legs)) / d, -0.1, 0.8), cos = Math.sqrt(1 - sin * sin), tau = Math.asin(sin) / D, hy = sy - d * sin, my = (sy + hy) / 2;
  const tr = (a: number, u: number): YZ => [my + a * sin + u * cos, a * cos - u * sin], s = new Skel(), mid = (p: YZ): V3 => [0, ...p], h2 = d / 2;
  s.bone('Body', null, mid(tr(0, 0.02))).bone('Loin', 'Body', mid(tr(-0.055 * b.trunk, 0.02))).bone('Hips', 'Loin', mid(tr(-0.1 * b.trunk, 0.018))).bone('Chest', 'Body', mid(tr(0.062 * b.trunk, 0.02)));
  // the neck: out of the chest, up, and over towards the head
  const n = 5, long = 0.068 * b.neck, neck: YZ[] = [tr(h2 + 0.03, 0.032)];
  for (let i = 0; i < n; i++) { const f = i / (n - 1), a = lerp(lerp(24, 60, b.rise), lerp(34, 78, b.rise), Math.sin(Math.PI * Math.min(1, f * 0.8 + 0.1))) - 22 * smoothstep(0.55, 1, f); neck.push([neck[i][0] + Math.sin(a * D) * long, neck[i][1] + Math.cos(a * D) * long]); }
  const head = neck.pop()!, names = neck.map((_, i) => `Neck${i + 1}`);
  names.forEach((m, i) => s.bone(m, i ? names[i - 1] : 'Chest', mid(neck[i])));
  const nod = 7, H: At = (x, y, z) => { const S = Math.sin(nod * D), C = Math.cos(nod * D); return [x * hs, head[0] + (y * C - z * S) * hs, head[1] + (y * S + z * C) * hs]; };
  const B = BILLS[t.options.bill] ?? BILLS.spear, z0 = B.rows[0].z, rows = B.rows.map((r) => ({ z: z0 + (r.z - z0) * b.beak, y: r.y * lerp(1, b.depth, 0.6) - 0.0, w: r.w * lerp(1, b.depth, 0.25), up: r.up * b.depth, dn: r.dn * b.depth }));
  const eye = H(0.0365 * B.wide, 0.024, 0.026);
  s.bone('Head', names[n - 1], mid(head)).bone('Jaw', 'Head', H(0, -0.026, -0.002)).pair('Eye', 'Head', eye).pair('Lid', 'Head', eye);
  s.bone('Catch', 'Jaw', H(0, lipAt(rows, lerp(z0, rows[rows.length - 1].z, 0.5)).y - 0.004, lerp(z0, rows[rows.length - 1].z, 0.5)));
  // the tail: a stump, or a long rod with a vane at its end
  const vane = t.options.tail === 'vane', tn = vane ? 7 : 2, tl = (vane ? 0.62 : 0.085) * b.tail, tail: string[] = [];
  for (let i = 0; i < tn; i++) { const f = i / tn, q = tr(-h2 - 0.035 - tl * f * (vane ? 0.985 : 1), 0.012 - (vane ? 0.05 * Math.sin(Math.PI * 0.5 * f) * tl : 0.2 * f * tl)); s.bone(`Tail${i + 1}`, i ? tail[i - 1] : 'Hips', mid(q)); tail.push(`Tail${i + 1}`); }

  // the arm: down from the shoulder to the hand it walks on
  const l = (sy - 0.03) / 0.475, ph: Bones = { UpperArm: 47, Forearm: -27, Hand: -7 }, len: Bones = { UpperArm: 0.147 * l, Forearm: 0.186 * l, Hand: 0.211 * l }, go = (p: YZ, m: string): YZ => { const q = way(ph[m]).multiplyScalar(len[m]); return [p[0] + q.y, p[1] + q.z]; };
  const sh = tr(h2, 0), el = go(sh, 'UpperArm'), wr = go(el, 'Forearm'), kn = go(wr, 'Hand'), sx = 0.058 + 0.022 * G, x = { sh: sx, el: sx + 0.05, wr: sx + 0.052, kn: sx + 0.05 };
  kn[0] = 0.03;
  s.pair('Fin', 'Chest', [x.sh, ...sh]).pair('UpperArm', 'Fin', [x.sh, ...sh]).pair('Elbow', 'UpperArm', [x.el, ...el]).pair('Forearm', 'Elbow', [x.el, ...el]).pair('Wrist', 'Forearm', [x.wr, ...wr]).pair('Hand', 'Wrist', [x.wr, ...wr]).pair('Paw', 'Hand', [x.kn, ...kn]);
  // the finger folded up behind the arm, past the elbow, and back over the hips from there
  const F = 0.84 * b.wing, fl = [0.36, 0.29, 0.21, 0.14].map((v) => v * F), root: YZ = [kn[0] + 0.022, kn[1] - 0.026], fx = x.kn + 0.016, at: YZ[] = [root], p1 = phiOf(root, [el[0], el[1] - 0.052]);
  let p = p1;
  FINGER.forEach((m, i) => { if (i) p = at[i][0] > el[0] - 0.03 ? p - (at[i][0] > el[0] + 0.02 ? [0, 13, 11, 10][i] : 9) : p1; ph[m] = p; len[m] = fl[i]; at.push(go(at[i], m)); });
  FINGER.forEach((m, i) => s.pair(m, i ? FINGER[i - 1] : 'Hand', [fx, ...at[i]]));
  // the ribs: how long, and which way they go, folded and in the air
  const c = 1.2 * b.chord * lerp(1, l, 0.4), ribs: Bones = { RibE: 0.275 * c, RibW: 0.335 * c, RibM: 0.36 * c, Rib1: 0.31 * c * lerp(1, b.wing, 0.5), Rib2: 0.22 * c * lerp(1, b.wing, 0.5), Rib3: 0.12 * c * lerp(1, b.wing, 0.5) }, grow = 1 / 0.5;
  // (folded, a rib lies between the finger and the arm: past the finger the skin would be inside out)
  Object.assign(ph, { RibE: 92, RibW: Math.min(ph.Wing1 - 14, 148), RibM: ph.Wing1 + 4, Rib1: Math.max(ph.Wing1, ph.Wing2) + 3, Rib2: Math.max(ph.Wing2, ph.Wing3) + 3, Rib3: Math.max(ph.Wing3, ph.Wing4) + 3 });
  const open: Bones = { UpperArm: 20, Forearm: -20, Hand: -7, Wing1: 6, Wing2: 15, Wing3: 25, Wing4: 36, RibE: 92, RibW: 97, RibM: 100, Rib1: 106, Rib2: 113, Rib3: 122 };
  for (const [m, on, q] of [['RibE', 'Elbow', el], ['RibW', 'Wrist', wr], ['RibM', 'Hand', root], ['Rib1', 'Wing1', at[1]], ['Rib2', 'Wing2', at[2]], ['Rib3', 'Wing3', at[3]]] as [string, string, YZ][]) s.pair(m, on === 'Elbow' ? 'UpperArm' : on === 'Wrist' ? 'Forearm' : on, [m === 'RibE' ? x.el : m === 'RibW' ? x.wr : fx, ...q]);

  // the hind legs, flat on their long feet
  const hip = tr(-h2, 0), hx = 0.034 + 0.02 * G, ank = 0.05 + 0.012 * hs, hl = hip[0] - ank, kz = hip[1] + 0.51 * hl * Math.tan(25 * D), knee: YZ = [ank + 0.49 * hl, kz], hock: YZ = [ank, kz - 0.49 * hl * Math.tan(33 * D)], ball: YZ = [0.022, hock[1] + 0.084];
  s.pair('Thigh', 'Hips', [hx, ...hip]).pair('Shin', 'Thigh', [hx + 0.022, ...knee]).pair('Foot', 'Shin', [hx + 0.02, ...hock]).pair('Toe', 'Foot', [hx + 0.026, ...ball]);
  for (const [side, g, e] of [['Left', 1, 'L'], ['Right', -1, 'R']] as const) {
    s.legs.push({ id: 'F' + e, side: g, kind: 'fore', bones: ['UpperArm', 'Forearm', 'Hand'].map((m) => side + m), toe: side + 'Paw', blade: side + 'Fin', fold: [1, 0.3], axis: [-1, 0, 0] });
    s.legs.push({ id: 'H' + e, side: g, kind: 'hind', bones: ['Thigh', 'Shin', 'Foot'].map((m) => side + m), toe: side + 'Toe', fold: [1, 0.7], axis: [1, 0, 0] });
  }
  s.roles = { front: ['Chest'], back: ['Loin', 'Hips'], neck: names, head: 'Head', jaw: 'Jaw', tail, ears: [], eye: 'Eye', lid: 'Lid', wing: [] };
  const f = lerp(0.8, 1, G) * lerp(1, A, 0.3), T = (name: string, a: number, long2: number, r: number): Toe => ({ name, way: a, long: long2 * f, r: r * f });
  const cr = b.crest, C = t.options.crest, crest: Geo['crest'] = C === 'long' ? { foot: [[0, 0.02, 0.13], [0, 0.036, 0.05], [0, 0.02, -0.03]], edge: [[0, 0.03, 0.15], [0, 0.075 + 0.02 * cr, 0.04], [0, 0.09 + 0.1 * cr, -0.05 - 0.13 * cr], [0, 0.06 + 0.17 * cr, -0.05 - 0.36 * cr], [0, 0.05 + 0.12 * cr, -0.05 - 0.27 * cr], [0, 0.03 + 0.03 * cr, -0.05 - 0.08 * cr], [0, 0.0, -0.045]] }
    : C === 'sail' ? { foot: [[0, 0.01, 0.19], [0, 0.03, 0.08], [0, 0.034, 0.02], [0, 0.0, -0.045]], edge: [[0, 0.02, 0.2], [0, 0.04 + 0.13 * cr, 0.175], [0, 0.05 + 0.33 * cr, 0.135], [0, 0.05 + 0.41 * cr, 0.07], [0, 0.04 + 0.37 * cr, -0.05 - 0.05 * cr], [0, 0.03 + 0.23 * cr, -0.05 - 0.14 * cr], [0, 0.02 + 0.1 * cr, -0.05 - 0.15 * cr], [0, 0.0 + 0.03 * cr, -0.05 - 0.16 * cr], [0, -0.012, -0.045]] }
    : C === 'knob' ? { foot: [[0, 0.025, 0.03 + 0.09 * b.beak], [0, 0.036, 0.05], [0, 0.02, -0.03]], edge: [[0, 0.03, 0.03 + 0.1 * b.beak], [0, 0.045 + 0.04 * cr, 0.03 + 0.055 * b.beak], [0, 0.045 + 0.062 * cr, 0.02], [0, 0.03 + 0.045 * cr, -0.05], [0, 0.01, -0.05]] } : null;
  const g: Geo = { tau, hs, H, rows, bill: t.options.bill, w: G, tr, phi: ph, open, grow, ribs, tips: [], legs: [phiOf(hip, knee), phiOf(knee, hock), phiOf(hock, ball)], toes: [T('A', -13, 0.052, 0.0088), T('B', 1, 0.057, 0.0092), T('C', 14, 0.054, 0.009), T('D', 27, 0.046, 0.0084)], fingers: [T('A', 22, 0.05, 0.0105), T('B', 62, 0.053, 0.0105), T('C', 108, 0.047, 0.01)], span: 0, nape: 1, bare: [el[0] + 0.02, knee[0] + 0.008], crest, vane: vane ? 0.15 * b.vane : 0 };
  GEO.set(s, g);
  const M = spreadOf(s);
  g.span = M.at('Wing4', way(ph.Wing4).multiplyScalar(len.Wing4)).x;
  kept2.set(keyOf(t), g);
  if (kept2.size > 60) kept2.delete(kept2.keys().next().value!);
  last = null;
  return s;
}

// ---- the wing, opened and shut -------------------------------------------------------------------------------------------------------------------------
export interface Wing {
  /** How far the arm is stretched out, 0 as it stands to 1, and the finger (as the arm, if nothing is said). */
  open?: number;
  finger?: number;
  /** The whole wing up (over 0) or down about the body's length, degrees; ahead (over 0) or back; its front edge up. */
  lift?: number;
  sweep?: number;
  pitch?: number;
  /** Bent up (over 0) or down against what is before it: at the elbow, the wrist, the root of the finger and along it. */
  bend?: [number, number, number, number];
  /** The trailing edge up (over 0) or down. */
  billow?: number;
  /** Folded or stretched further in its own plane than `open` has it, degrees: upper arm, forearm, hand (over 0 back). */
  more?: [number, number, number];
  /** The three small fingers curled. */
  paw?: number;
  /** So much of all this over what the leg does otherwise. */
  k?: number;
}
const qa = (axis: Vector3, deg: number): Quaternion => new Quaternion().setFromAxisAngle(axis, deg * D);
/** The turns of the left wing's bones for a pose of it. */
function turnsOf(g: Geo, o: Wing): Map<string, Quaternion> {
  const a = o.open ?? 1, f = o.finger ?? a, m = o.more ?? [0, 0, 0], bend = o.bend ?? [0, 0, 0, 0], out = new Map<string, Quaternion>(), by: Bones = {}, ribs = Math.min(a, f);
  for (const n in g.open) by[n] = (g.open[n] - g.phi[n]) * (/Wing/.test(n) ? f : /Rib[123]/.test(n) ? f : /Rib/.test(n) ? ribs : a) + (n === 'UpperArm' ? m[0] : n === 'Forearm' ? m[1] : n === 'Hand' ? m[2] : 0);
  // (what is bent goes along with what is before it: turned about the line ahead of the wing, and that about the line out along it)
  const ahead = (on: string) => way(-90 - by[on]), along = (on: string) => way(-by[on]), wing = V(0, Math.sin(g.tau * D), Math.cos(g.tau * D)), up = V(0, Math.cos(g.tau * D), -Math.sin(g.tau * D));
  out.set('Fin', qa(wing, o.lift ?? 0).multiply(qa(up, o.sweep ?? 0)).multiply(qa(X, -g.tau * a - (o.pitch ?? 0))).multiply(qa(Z, 90 * a)).multiply(qa(X, by.UpperArm)));
  const b: Bones = { Forearm: bend[0], Hand: bend[1], Wing1: bend[2], Wing2: bend[3], Wing3: bend[3] * 1.1, Wing4: bend[3] * 1.2 };
  for (const n in ON) {
    const on = ON[n], q = qa(X, by[n] - by[on]);
    if (b[n]) q.premultiply(qa(ahead(on), b[n]));
    if (/Rib/.test(n) && o.billow) q.premultiply(qa(along(on), o.billow * (n === 'RibE' ? 0.6 : 1)));
    out.set(n === 'Forearm' ? 'Elbow' : n === 'Hand' ? 'Wrist' : n, q);
  }
  return out;
}
/** Both wings, or one `side`: said once a frame. The arms are taken off the ground and spread. */
export function wings(p: APose, o: Wing, side?: 'L' | 'R'): void {
  const g = GEO.get(p.skel)!, k = o.k ?? 1;
  if (k <= 0) return;
  // (the solver knows nothing of the bones between the arm's own: it would lift an arm out of the ground that is nowhere near it)
  p.through = true;
  const q = turnsOf(g, o), ribs = Math.min(o.open ?? 1, o.finger ?? o.open ?? 1), s = lerp(1, g.grow, smoothstep(0, 1, ribs) * k);
  for (const [S, e] of [['Left', 'L'], ['Right', 'R']] as const) {
    if (side && side !== e) continue;
    q.forEach((v, n) => give(p, S + n, e === 'L' ? v : mirrored(v), k));
    if (s > 1.001) for (const n in g.ribs) p.scales.set(S + n, [s, s, s]);
    p.leg('F' + e, { free: k, joints: [0, 0, 0, o.paw ?? -26], splay: 0 });
  }
}
/** The legs stretched out behind, as in the air; `drop` degrees down from there. */
function trail(p: APose, k: number, drop = 0, o: { splay?: number; draw?: number } = {}): void {
  const g = GEO.get(p.skel)!, j = trailing(g, drop, o.draw ?? 0);
  p.leg('H', { free: k, joints: [...j], splay: (o.splay ?? 20) * k });
}
const trailing = (g: Geo, drop: number, draw = 0): number[] => { const goal = [90 - g.tau - 12 - drop - 60 * draw, 90 - g.tau + 8 - drop * 0.7 + 40 * draw, 90 - g.tau - drop * 0.5], d = goal.map((v, i) => v - g.legs[i]); return [-d[0], -(d[1] - d[0]), -(d[2] - d[1]), 26]; };
/** The left wing spread, the legs trailing: where its bones then have a place of it. */
function spreadOf(s: Skel): { m: Record<string, Matrix4>; at: (bone: string, from: Vector3) => Vector3 } {
  const g = GEO.get(s)!, q = turnsOf(g, { open: 1 }), m: Record<string, Matrix4> = {}, one = V(1, 1, 1), j = trailing(g, 0), legs: Record<string, Quaternion> = { LeftThigh: qa(Z, 20).multiply(qa(X, -j[0])), LeftShin: qa(X, -j[1]), LeftFoot: qa(X, -j[2]) };
  s.names.forEach((n, i) => {
    const up = s.parent[i], own = n.startsWith('Left') ? q.get(n.slice(4)) ?? legs[n] : undefined, z = g.ribs[n.slice(4)] && n.startsWith('Left') ? g.grow : 1, at = s.at[i].clone();
    if (up >= 0) at.sub(s.at[up]);
    m[n] = new Matrix4().compose(at, own ?? new Quaternion(), z === 1 ? one : V(z, z, z));
    if (up >= 0) m[n].premultiply(m[s.names[up]]);
  });
  // (from places as they are modelled to where they are spread)
  s.names.forEach((n, i) => m[n].multiply(new Matrix4().makeTranslation(-s.at[i].x, -s.at[i].y, -s.at[i].z)));
  return { m, at: (bone, from) => s.at[s.index['Left' + bone]].clone().add(from).applyMatrix4(m['Left' + bone]) };
}

/** The skin of both wings, by panels from rib to rib. */
function web(k: Kit): void {
  const s = k.skel, g = GEO.get(s)!, { m, at } = spreadOf(s), J = (n: string) => at(n, V(0, 0, 0)), rib = (n: string) => at(n, way(g.phi[n]).multiplyScalar(g.ribs[n] / g.grow)).sub(J(n)), up = V(0, Math.cos(g.tau * D), -Math.sin(g.tau * D)), ahead = V(0, Math.sin(g.tau * D), Math.cos(g.tau * D));
  const tip = at('Wing4', way(g.phi.Wing4).multiplyScalar(0.14 * 0.84 * k.b('wing'))), nv = k.n(13);
  /** A place of the wing in the air, with what moves it, back to where it is kept. */
  const back = (P: Vector3, n: Vector3, w: Record<string, number>): [Vector3, Vector3, Skin, Matrix4] => {
    // (four bones at the most have a say, as in the mesh)
    const top = Object.entries(w).filter((e) => e[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4), sum = top.reduce((a, e) => a + e[1], 0), M = new Matrix4().multiplyScalar(0), own: Record<string, number> = {};
    for (const [b, v] of top) { own[b] = v / sum; const e = m[b].elements; for (let i = 0; i < 16; i++) M.elements[i] += (e[i] * v) / sum; }
    const I = M.clone().invert();
    return [P.clone().applyMatrix4(I), n.clone().transformDirection(I), s.skin(own), M];
  };
  // (`rest`: the place is given as it is kept, where the lines that hold it lie close together, and is where that comes to in the air)
  const put = (rows: number, cols: number, place: (i: number, j: number) => { p: Vector3; w: Record<string, number>; v: number; to?: Vector3 }, rest = false) => {
    const all: { p: Vector3; w: Record<string, number>; v: number }[] = [];
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) { const q = place(i, j); if (rest) { q.p.applyMatrix4(back(q.p, up, q.w)[3]); if (q.to) q.p.lerp(q.to, lerp(0.5, 1, smoothstep(0.5, 1, j / cols))); } all.push(q); }
    const out = (at: Vector3[]) => at.map((_, c) => { const i = Math.floor(c / (cols + 1)), j = c % (cols + 1), a = at[i * (cols + 1) + Math.min(cols, j + 1)].clone().sub(at[i * (cols + 1) + Math.max(0, j - 1)]), b = at[Math.min(rows, i + 1) * (cols + 1) + j].clone().sub(at[Math.max(0, i - 1) * (cols + 1) + j]); return a.cross(b); });
    const N = out(all.map((q) => q.p)), way2 = N.map((q) => { if (q.lengthSq() < 1e-14) q.copy(up); const g = q.dot(up) < 0 ? -1 : 1; q.normalize().multiplyScalar(g); return g; }), kept = all.map((q, i) => back(q.p, N[i], q.w)), still = out(kept.map((q) => q[0]));
    k.sides((e) => {
      for (const face of [1, -1]) {
        const sink = k.sink('web'), from = sink.count, P = new Float32Array(all.length * 3), H = new Float32Array(P.length), S: Skin[] = [], R: Vector3[] = [];
        sink.relief = 0.25;
        sink.ownShade = true;
        all.forEach((q, i) => {
          const [r, , skin] = back(q.p.clone().addScaledVector(N[i], face * 0.0016), N[i], q.w), n = kept[i][1].clone();
          // (the way out of it, between the one that is right in the air and the one that is right folded: the bones shear what they share)
          if (rest && still[i].lengthSq() > 1e-14) n.addScaledVector(still[i].normalize(), way2[i] * 0.7).normalize();
          n.multiplyScalar(face);
          P.set([q.p.x * e, q.p.y, q.p.z], i * 3);
          H.set([N[i].x * e * face, N[i].y * face, N[i].z * face], i * 3);
          R.push(V(r.x * e, r.y, r.z), V(n.x * e, n.y, n.z));
          S.push(e > 0 ? skin : other(s, skin));
        });
        addGrid(sink, rows + 1, cols + 1, P, (i, j) => S[i * (cols + 1) + j], { hint: H, flip: false });
        // (made as it is in the air, which is the way it is seen, and only then put where it is kept)
        all.forEach((_, i) => { R[i * 2].toArray(sink.pos, (from + i) * 3); R[i * 2 + 1].toArray(sink.nor, (from + i) * 3); });
        all.forEach((q, i) => k.tags.push({ sink: 'web', from: from + i, to: from + i + 1, on: `web~${q.p.x.toFixed(4)}~${q.p.clone().sub(J('Fin')).dot(ahead).toFixed(4)}~${q.v.toFixed(3)}~${face}`, at: null, tip: 1 }));
      }
    });
  };
  const camber = (v: number, c: number) => 0.055 * c * Math.sin(Math.PI * Math.pow(v, 0.7)), soft = (v: number) => smoothstep(0, 0.55, v), cut = k.b('scallop'), half = (f: number) => 0.5 * (1 - smoothstep(0, 0.35, f));
  const panels: [string, string, string][] = [['UpperArm', 'RibE', 'RibW'], ['Forearm', 'RibE', 'RibW'], ['Hand', 'RibW', 'RibM'], ['Wing1', 'RibM', 'Rib1'], ['Wing2', 'Rib1', 'Rib2'], ['Wing3', 'Rib2', 'Rib3'], ['Wing4', 'Rib3', '']];
  for (const [i0, [bone, a, b]] of panels.entries()) {
    if (bone === 'UpperArm') continue;
    // (where two panels meet they are moved by the same bones, half and half, or they come apart as the finger bends)
    const was = 'Left' + panels[i0 - 1][0], next = 'Left' + (panels[i0 + 1]?.[0] ?? bone);
    const A = J(bone === 'Forearm' ? 'Forearm' : bone), ra = rib(a), B = b ? J(b) : tip, rb = b ? rib(b) : V(0, 0, 0), wide = A.distanceTo(B), nc = Math.max(5, k.n(Math.round(wide / 0.026)));
    put(nv, nc, (i, j) => {
      const f = j / nc, v = i / nv, e = v * (1 - (bone === 'Wing4' ? 0 : 0.09 * cut * Math.pow(4 * f * (1 - f), 0.8)) * v), r = ra.clone().lerp(rb, f), h = soft(v), w: Record<string, number> = { ['Left' + bone]: (1 - h) * (1 - half(f) - half(1 - f)), [was]: (1 - h) * half(f) };
      w[next] = (w[next] ?? 0) + (1 - h) * half(1 - f);
      w['Left' + a] = (w['Left' + a] ?? 0) + h * (1 - f);
      w['Left' + (b || bone)] = (w['Left' + (b || bone)] ?? 0) + h * f;
      return { p: A.clone().lerp(B, f).addScaledVector(r, e).addScaledVector(up, camber(v, r.length())), w, v };
    });
  }
  // the inner panel: from the upper arm back to the thigh, along the side of the body
  const j0 = (n: string) => v3(s.j('Left' + n)), S0 = j0('UpperArm'), E0 = j0('Forearm'), W0 = j0('Hand'), T0 = j0('Thigh'), K0 = j0('Shin'), R0 = way(g.phi.RibE).multiplyScalar(g.ribs.RibE / g.grow);
  const line = curve([S0, ...[0.3, -0.1, -0.7].map((a) => { const [y, z] = g.tr(a * 0.1125 * k.b('trunk'), 0.0), p = k.flesh.hit([0, y, z], [1, 0, 0], 0.5, true) ?? V(0.06, y, z); return p.multiply(V(0.93, 1, 1)); }), T0.clone().lerp(K0, 0.3).add(V(0.008, 0, 0)), T0.clone().lerp(K0, 0.72).add(V(0.008, 0, 0))]), knee = T0.clone().lerp(K0, 0.72).applyMatrix4(m.LeftThigh), e1 = J('Forearm'), re = rib('RibE'), nc = k.n(10);
  put(nv, nc, (i, j) => {
    const f = j / nc, v = i / nv, a = line(v), e = v * (1 - 0.1 * cut * Math.pow(4 * f * (1 - f), 0.8) * v), h = soft(v), w: Record<string, number> = {}, t = smoothstep(0.62, 0.95, v), sk = k.trunkAt(a);
    s.names.forEach((n, i2) => { if (sk[i2] > 0.01) w[n] = sk[i2] * (1 - f) * (1 - t); });
    w.LeftThigh = (1 - f) * t;
    w.LeftUpperArm = f * (1 - h) * (1 - half(1 - f));
    w.LeftForearm = f * (1 - h) * half(1 - f);
    w.LeftRibE = f * h;
    const L1 = line(e), to = (v < 0.62 ? L1.clone() : L1.clone().lerp(knee, smoothstep(0.62, 1, v))).lerp(e1.clone().addScaledVector(re, e), f).addScaledVector(up, camber(v, lerp(0.18, re.length(), f)) * Math.sin(Math.PI * f * 0.5));
    return { p: L1.lerp(E0.clone().addScaledVector(R0, e), f), w, v, to };
  }, true);
  // before the arm: from the root of the neck to the wrist
  const n0 = (() => { const [y, z] = g.tr(0.1125 * k.b('trunk') + 0.045, 0.012), p = k.flesh.hit([0, y, z], [1, 0, 0], 0.5) ?? V(0.05, y, z); return p.multiply(V(0.9, 1, 1)); })(), l1 = S0.distanceTo(E0), l2 = E0.distanceTo(W0), split = l1 / (l1 + l2), arm = (f: number) => (f < split ? S0.clone().lerp(E0, f / split) : E0.clone().lerp(W0, (f - split) / (1 - split))), front = curve([n0, S0.clone().lerp(W0, 0.3).lerp(E0, 0.12).add(V(0.012, 0, 0.012)), S0.clone().lerp(W0, 0.7).lerp(E0, 0.12).add(V(0.008, 0, 0.004)), W0.clone().add(V(0, 0, 0.006))]), na = k.n(18);
  put(5, na, (i, j) => {
    const f = j / na, v = i / 5, t = smoothstep(split - 0.16, split + 0.16, f), c = v * (1 - smoothstep(0.0, 0.3, f)), w: Record<string, number> = { LeftUpperArm: (1 - c) * (1 - t), LeftForearm: (1 - c) * t, Chest: c };
    return { p: arm(f).lerp(front(f), v), w, v: -v };
  }, true);
  // the finger itself, bone after bone with a knuckle between
  k.sides((e, side) => {
    const fr = 0.0145 * lerp(0.8, 1, k.b('wing')) * lerp(1, g.w, 0.4), ends = [...FINGER.map((n) => v3(s.j('Left' + n)))];
    ends.push(ends[3].clone().addScaledVector(way(g.phi.Wing4), 0.14 * 0.84 * k.b('wing')));
    FINGER.forEach((n, i) => {
      const a = ends[i], b = ends[i + 1], sk = k.on(side + n), r0 = fr * [1, 0.76, 0.56, 0.4][i], r1 = fr * [0.76, 0.56, 0.4, 0.14][i], M2 = (p: Vector3) => p.multiply(V(e, 1, 1));
      k.coat('finger', (sink) => sweep(sink, Array.from({ length: 11 }, (_, j) => M2(a.clone().lerp(b, j / 10))), (f) => lerp(r0, r1, f) * (1 + 0.42 * Math.exp(-((f / 0.09) ** 2)) + (i < 3 ? 0.3 * Math.exp(-(((1 - f) / 0.07) ** 2)) : 0) - 0.12 * Math.sin(Math.PI * f)), sk, { cols: k.n(9), caps: true }));
    });
  });
}
const other = (s: Skel, a: Skin): Skin => { const o = new Float32Array(a.length) as Skin; s.names.forEach((n, i) => { if (a[i]) o[s.index[n.startsWith('Left') ? 'Right' + n.slice(4) : n]] = a[i]; }); return o; };

// ---- its flesh ---------------------------------------------------------------------------------------------------------------------------------------------
function flesh(k: Kit): void {
  const f = k.flesh, g = GEO.get(k.skel)!, { hs, H, w: G, tr } = g, T = k.b('trunk'), at = (a: number, u: number): V3 => [0, ...tr(a * T, u)], B = BILLS[g.bill].wide, blunt = g.bill === 'blunt', zb = clamp((k.b('beak') - 0.45) / 0.55, 0, 1);
  f.cell = 0.0102;
  f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.04, keys: [
    { p: at(-0.158, 0.004), r: [0.03 * G, 0.032 * G, 0.032 * G] },
    { p: at(-0.112, 0.004), r: [0.056 * G, 0.052 * G, 0.054 * G] },
    { p: at(-0.045, 0.002), r: [0.07 * G, 0.062 * G, 0.072 * G] },
    { p: at(0.03, 0), r: [0.085 * G, 0.072 * G, 0.092 * G] },
    { p: at(0.098, 0.002), r: [0.082 * G, 0.066 * G, 0.09 * G] },
    { p: at(0.142, 0.014), r: [0.056 * G, 0.052 * G, 0.06 * G] },
  ] });
  const nk = k.skel.roles.neck.map((n) => k.j(n)), nr = (v: number) => lerp(0.05 * G, 0.03 * lerp(1, hs, 0.8) * B, Math.pow(v, 0.7)) * k.b('nape');
  f.tube({ part: 'neck', bones: ['Chest', ...k.skel.roles.neck, 'Head'], k: 0.03, keys: [
    { p: at(0.12, 0.018), r: [0.054 * G, 0.054 * G, 0.058 * G] },
    ...nk.map((p, i) => { const r = nr((i + 0.3) / nk.length); return { p, r: [r * 0.88, r, r * 1.08] as V3 }; }),
    { p: H(0, -0.004, -0.012), r: [0.031 * hs * B, 0.033 * hs, 0.034 * hs] },
  ] });
  { const i = f.forms.findIndex((q) => q.part === 'neck'), a = nk[2], b = nk[3], l = Math.hypot(b[1] - a[1], b[2] - a[2]); g.nape = f.place(i, 0, a[1] + (0.02 * (b[2] - a[2])) / l, a[2] - (0.02 * (b[1] - a[1])) / l).round < 0 ? -1 : 1; }
  // the head: a case for the eyes, drawn out into the bill
  f.tube({ part: 'head', bones: ['Head'], k: 0.014 * hs, keys: [
    { p: H(0, -0.002, -0.044), r: [0.024 * hs * B, 0.026 * hs, 0.024 * hs] },
    { p: H(0, 0.006, -0.012), r: [0.0385 * hs * B, 0.04 * hs, 0.034 * hs] },
    { p: H(0, 0.006, 0.028), r: [0.04 * hs * B, 0.038 * hs, blunt ? 0.026 * hs : 0.03 * hs] },
    { p: H(0, 0.0, 0.03 + 0.045 * zb), r: [0.03 * hs * B, 0.031 * hs * k.b('depth'), 0.018 * hs] },
    { p: H(0, -0.004, 0.03 + 0.09 * zb), r: [0.017 * hs * B, lerp(0.013, 0.02, zb) * hs * k.b('depth'), 0.01 * hs] },
  ] });
  const er = 0.0185 * hs * k.b('eyes'), e = k.j('LeftEye'), lp = g.rows[0];
  f.tube({ part: 'jaw', bones: ['Jaw'], k: 0.01 * hs, keys: [{ p: H(0, lp.y - 0.012, -0.012), r: [0.027 * hs * B, 0.012 * hs, 0.018 * hs] }, { p: H(0, lp.y - 0.014, 0.03), r: [lp.w * 0.84 * hs, 0.008 * hs, lp.dn * (blunt ? 0.5 : 0.72) * hs] }, { p: H(0, lp.y - 0.014, 0.03 + 0.055 * zb), r: [lp.w * 0.55 * hs, 0.006 * hs, lp.dn * (blunt ? 0.25 : 0.5) * hs] }] });
  f.both(() => {
    // the brow over the eye, the cheek under it, the hollow it sits in
    f.tube({ part: 'brow', bones: ['Head'], k: 0.008 * hs, keys: [{ p: [e[0] * 0.8, e[1] + er * 0.82, e[2] - er * 1.25], r: 0.0075 * hs }, { p: [e[0] * 0.98, e[1] + er * 1.1, e[2] + er * 0.1], r: 0.0095 * hs }, { p: [e[0] * 0.78, e[1] + er * 0.72, e[2] + er * 1.5], r: 0.007 * hs }] });
    f.ball({ part: 'cheek', bone: 'Head', at: H(0.028 * B, -0.014, 0.004), r: [0.017 * hs, 0.022 * hs, 0.03 * hs], k: 0.012 * hs });
    f.dig({ cut: 'socket', at: [e[0] + er * 0.25, e[1], e[2]], r: er * 1.02, k: 0.005 * hs });
  });

  // the arms: a thick upper arm, all the muscle of the flight at its root
  const J = (n: string) => k.j('Left' + n), mix = (a: V3, b: V3, v: number, x = 0, y = 0, z = 0): V3 => [lerp(a[0], b[0], v) + x, lerp(a[1], b[1], v) + y, lerp(a[2], b[2], v) + z], q = G * lerp(1, k.b('arms'), 0.35), s2 = lerp(0.82, 1, G) * lerp(1, k.b('arms'), 0.35);
  f.both(() => {
    const sh = J('UpperArm'), el = J('Forearm'), wr = J('Hand'), kn = J('Paw');
    f.limb('fore', 0.034, () => {
      f.tube({ part: 'arm', bones: ['Chest', 'LeftUpperArm', 'LeftForearm', 'LeftHand'], k: 0.014, keys: [
        { p: [sh[0] * 0.72, sh[1] + 0.008, sh[2] + 0.004], r: [0.036 * q, 0.044 * q] },
        { p: mix(sh, el, 0.3, 0, 0, 0.006), r: [0.034 * q, 0.043 * q] },
        { p: mix(sh, el, 0.72), r: [0.026 * q, 0.031 * q] },
        { p: el, r: [0.0235 * s2, 0.026 * s2] },
        { p: mix(el, wr, 0.26, 0, 0, -0.002), r: [0.0235 * s2, 0.0275 * s2] },
        { p: mix(el, wr, 0.68), r: [0.017 * s2, 0.0195 * s2] },
        { p: wr, r: [0.0215 * s2, 0.021 * s2] },
        { p: mix(wr, kn, 0.3), r: [0.0158 * s2, 0.0165 * s2] },
        { p: mix(wr, kn, 0.72, 0, 0, -0.002), r: [0.0158 * s2, 0.0168 * s2] },
        { p: [kn[0] + 0.003, kn[1] + 0.009, kn[2] - 0.008], r: [0.0205 * s2, 0.019 * s2, 0.021 * s2] },
      ] });
      // the point of the elbow, and the small bone at the wrist that holds the front of the wing
      f.ball({ part: 'arm', bone: 'LeftForearm', at: [el[0], el[1] + 0.004, el[2] - 0.013 * s2], r: 0.0165 * s2, k: 0.012 });
      f.ball({ part: 'arm', bone: 'LeftHand', at: [wr[0], wr[1] - 0.004, wr[2] + 0.013 * s2], r: [0.012 * s2, 0.016 * s2, 0.012 * s2], k: 0.01 });
      toes(k, f, [kn[0], 0.017, kn[2]], 'LeftPaw', g.fingers);
    });
    const [hp, ke, ho, ba] = ['Thigh', 'Shin', 'Foot', 'Toe'].map(J), h = G * lerp(1, k.b('legs'), 0.3), i2 = lerp(0.82, 1, G) * lerp(1, k.b('legs'), 0.3);
    f.limb('hind', 0.03, () => {
      f.tube({ part: 'leg', bones: ['Hips', 'LeftThigh', 'LeftShin', 'LeftFoot', 'LeftToe'], k: 0.013, side: [1, 0, 0], keys: [
        { p: [hp[0] * 0.8, hp[1] + 0.006, hp[2]], r: [0.032 * h, 0.044 * h] },
        { p: mix(hp, ke, 0.4, 0, 0, -0.006), r: [0.031 * h, 0.041 * h] },
        { p: mix(hp, ke, 0.8, 0, 0, -0.004), r: [0.0235 * h, 0.028 * h] },
        { p: ke, r: [0.021 * i2, 0.0235 * i2] },
        { p: mix(ke, ho, 0.3, 0, 0, -0.006), r: [0.0195 * i2, 0.0255 * i2] },
        { p: mix(ke, ho, 0.72), r: [0.0135 * i2, 0.0155 * i2] },
        { p: ho, r: [0.0155 * i2, 0.018 * i2] },
        { p: mix(ho, ba, 0.5, 0, -0.002, 0), r: [0.0165 * i2, 0.0145 * i2] },
        { p: [ba[0], ba[1] - 0.002, ba[2]], r: [0.022 * i2, 0.014 * i2] },
      ] });
      f.ball({ part: 'leg', bone: 'LeftFoot', at: [ho[0], ho[1] - 0.012, ho[2] - 0.012 * i2], r: [0.013 * i2, 0.014 * i2, 0.014 * i2], k: 0.012 });
      toes(k, f, [ba[0], 0.015, ba[2]], 'LeftToe', g.toes);
    });
  });
  // the tail
  const tail = k.skel.roles.tail, tn = tail.length, e1 = k.j(tail[tn - 1]), e0 = k.j(tail[tn - 2]), far: V3 = [0, 2 * e1[1] - e0[1], 2 * e1[2] - e0[2]];
  f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.022, keys: [{ p: at(-0.12, 0.006), r: [0.036 * G, 0.034 * G] }, ...tail.map((n, i) => ({ p: k.j(n), r: tn > 3 ? lerp(0.024, 0.0095, Math.pow(i / tn, 0.55)) * G : lerp(0.024, 0.014, i / tn) * G })), { p: far, r: tn > 3 ? 0.0088 : 0.008 * G }] });
}

// ---- what is not skin --------------------------------------------------------------------------------------------------------------------------------------------
function parts(k: Kit): void {
  const g = GEO.get(k.skel)!, { hs, H, rows } = g, e = k.j('LeftEye'), B = BILLS[g.bill], er = 0.0185 * hs * k.b('eyes'), zt = rows[rows.length - 1].z, z0 = rows[0].z;
  k.eye({ at: e, r: er, dir: g.bill === 'blunt' ? [0.8, 0.12, 0.6] : [1, 0.06, 0.42], iris: 0.86, pupil: 0.5, shape: 'round', lid: 12 + 10 * (k.b('grim') - 1), slant: 10 * (k.b('grim') - 0.6), rim: 0.24 });
  bill(k, H, rows, { ridge: B.ridge, keel: B.keel, from: Math.max(0.004, z0 - 0.02) });
  // the nostril, long, before the eye
  if (g.bill !== 'blunt') k.sides((s) => { const z = lerp(z0, zt, 0.17), q = lipAt(rows, z); k.bead('nostril', H(q.w * 0.79 * s, q.y + q.up * 0.5, z), [0.0032 * hs, 0.0048 * hs, 0.017 * hs * lerp(1, k.b('beak'), 0.5)], k.on('Head'), { rows: 5, cols: 8, turn: [6, -9 * s, 0] }); });
  else k.sides((s) => k.bead('nostril', H(0.014 * s, -0.001, 0.128), [0.0045 * hs, 0.0035 * hs, 0.0045 * hs], k.on('Head'), { rows: 5, cols: 8 }));
  const T = k.b('teeth');
  if (g.bill === 'fangs' || g.bill === 'keel') {
    const long = g.bill === 'fangs' ? 0.042 : 0.026, n = g.bill === 'fangs' ? 5 : 6, a = z0 + (g.bill === 'fangs' ? 0.045 : 0.09);
    pegs(k, H, rows, 'Head', a, zt - 0.014, n, (f) => long * T * lerp(0.5, 1, Math.pow(f, 0.8)), { out: 0.42, lean: 0.7, thick: 0.17 });
    pegs(k, H, rows, 'Jaw', a + 0.02, zt - 0.03, n - 1, (f) => long * T * lerp(0.5, 1, Math.pow(f, 0.8)), { out: 0.5, lean: 0.75, thick: 0.17 });
    // a keel over the end of its bill and one under it
    if (g.bill === 'keel') for (const [bone, s] of [['Head', 1], ['Jaw', -1]] as const) { const at = (f: number, u: number) => { const z = lerp(0.24, zt - 0.002, f), q = lipAt(rows, z); return v3(H(0, s > 0 ? q.y + q.up * 0.7 + u : q.y - q.dn * 0.7 - u, z)); }, h = 0.062 * k.b('depth') * k.b('crest') * (s > 0 ? 1 : 0.86), fs = Array.from({ length: 9 }, (_, i) => i / 8); blade(k, 'crest', fs.map((f) => at(f, 0)), fs.map((f) => at(f, h * Math.pow(Math.sin(Math.PI * Math.pow(f, 1.25)), 0.75))), (f, v) => 0.0088 * hs * (1 - 0.75 * v * v) * Math.pow(Math.sin(Math.PI * clamp(f, 0.05, 0.95)), 0.4), k.on(bone), { n: 26, rows: 8 }); }
  }
  // bristles by the hundred on the lower half: two combs that stand up past the upper one, a light and a dark tooth in turn
  if (g.bill === 'comb') k.sides((s) => {
    const n = 2 * Math.round(38 * Math.sqrt(k.detail)), R = 5, a = z0 + 0.05, sk = k.on('Jaw');
    for (const face of [1, -1]) k.coat('comb', (sink) => {
      const P = new Float32Array((R + 1) * (n + 1) * 3), Q = new Float32Array(P.length);
      for (let i = 0; i <= R; i++) for (let j = 0; j <= n; j++) { const f = j / n, v = i / R, z = lerp(a, zt - 0.008, f), q = lipAt(rows, z), l = 0.05 * T * Math.pow(Math.sin(Math.PI * lerp(0.1, 0.93, f)), 0.6) * (j % 2 ? 1 : 0.8), c = (i * (n + 1) + j) * 3; P.set(H((q.w * 0.9 + l * 0.42 * Math.sin(v * 1.9) + face * 0.0012) * s, q.y - 0.004 + l * v, z + l * 0.25 * v), c); Q.set([s * face, 0, 0], c); }
      const from = sink.count;
      addGrid(sink, R + 1, n + 1, P, () => sk, { hint: Q });
      void from;
    });
  });
  if (g.bill === 'blunt') { pegs(k, H, rows, 'Head', 0.05, 0.13, 6, () => 0.0085 * T, { out: 0.1, lean: 0.1, thick: 0.3 }); pegs(k, H, rows, 'Jaw', 0.055, 0.125, 6, () => 0.0075 * T, { out: 0.1, lean: 0.1, thick: 0.3 }); }
  k.cord('tongue', [H(0, rows[0].y - 0.006, z0 - 0.01), H(0, lipAt(rows, lerp(z0, zt, 0.25)).y - 0.004, lerp(z0, zt, 0.25)), H(0, lipAt(rows, lerp(z0, zt, 0.42)).y - 0.003, lerp(z0, zt, 0.42))], (f) => [0.0035 * hs, lipAt(rows, lerp(z0, zt, 0.42 * f)).w * 0.5 * hs * (1 - 0.6 * f * f)], k.on('Jaw'));
  if (g.crest) { const c = (p: V3[]) => p.map((q) => v3(H(...q))), sail = k.opt('crest') === 'sail'; blade(k, 'crest', c(g.crest.foot), c(g.crest.edge), (f, v) => hs * (sail ? 0.0095 : 0.013) * Math.pow(Math.max(0, 1 - Math.pow(v, 2.5)), 0.7) * Math.pow(Math.sin(Math.PI * clamp(0.02 + 0.96 * f, 0, 1)), 0.45) * (1 + (sail ? 0.8 * Math.exp(-((f / 0.2) ** 2)) : 0)), k.on('Head'), { n: 44, rows: 14 }); }
  claws(k, 'Paw', [k.j('LeftPaw')[0], 0.017, k.j('LeftPaw')[2]], g.fingers, 0.021, 'claw', 0.4);
  claws(k, 'Toe', [k.j('LeftToe')[0], 0.015, k.j('LeftToe')[2]], g.toes, 0.0155, 'claw', 0.4);
  web(k);
  // the vane at the end of a long tail: it steers with it
  if (g.vane) {
    const t = k.skel.roles.tail, n = t.length, a = v3(k.j(t[n - 2])), b = v3(k.j(t[n - 1])), d = b.clone().sub(a).normalize(), end = b.clone().addScaledVector(d, b.distanceTo(a)), up = V(0, d.z, -d.y).multiplyScalar(-1), l = g.vane, c = a.clone().lerp(b, 0.75), P = (x: number, y: number) => c.clone().addScaledVector(d, x * l).addScaledVector(up, y * l), sk = k.chain([t[n - 2], t[n - 1]]);
    void end;
    for (const s of [1, -1]) blade(k, 'vane', [P(-0.42, 0), P(0.3, 0), P(1.0, 0)], [P(-0.42, 0.0), P(-0.02, 0.2 * s), P(0.32, 0.42 * s), P(0.68, 0.3 * s), P(1.02, 0)], (f, v) => 0.0062 * (1 - v * v) * Math.pow(Math.sin(Math.PI * clamp(f, 0.04, 0.96)), 0.4), sk, { n: 22, rows: 8 });
  }
  // its fuzz: longer down the back of the neck and at the breast
  const F = k.b('fuzz');
  if (F > 0.05) {
    const nape = k.skel.roles.neck.map((n) => k.j(n));
    k.shag((q) => (q.part === 'neck' && q.round * g.nape > 25 && q.s > 0.12 ? 0.9 : 0), { gap: 0.021, len: 0.044 * F, wide: 0.0078, thick: 0.4, rise: 0.4, droop: 0.05, seed: 3, way: (p, n) => { void n; const i = nape.reduce((m, q, j) => (Math.hypot(q[1] - p.y, q[2] - p.z) < Math.hypot(nape[m][1] - p.y, nape[m][2] - p.z) ? j : m), 0), a = nape[Math.max(0, i - 1)], b = nape[Math.min(nape.length - 1, i + 1)]; return V(p.x * 1.5, a[1] - b[1], a[2] - b[2]); } });
    k.shag((q) => ((q.part === 'neck' && q.round * g.nape < -20 && q.s < 0.55) || (q.part === 'trunk' && q.s > 0.72 && q.round < 25) ? 0.85 : 0), { gap: 0.026, len: 0.04 * F, wide: 0.0092, thick: 0.4, rise: 0.3, droop: 0.15, seed: 8, way: () => V(0, -1, -0.35) });
    if (F > 1.25) k.shag((q) => (q.part === 'head' && q.z < e[2] - er * 1.3 ? 0.9 : q.part === 'cheek' ? 0.7 : 0), { gap: 0.019, len: 0.03 * F, wide: 0.0078, thick: 0.4, rise: 0.5, seed: 5, way: (p) => V(p.x * 6, (p.y - e[1]) * 4, -0.4) });
  }
  fish(k, 'Catch', 0.17 * lerp(1, hs, 0.6), { turn: [0, 90, 0] });
  // where things are worn
  const [cy, cz] = g.tr(0.0, 0.0), sad = k.flesh.hit([0, cy, cz], V(0, Math.cos(g.tau * D), -Math.sin(g.tau * D)), 0.5, true);
  if (sad) k.anchor('saddle', { bone: 'Body', at: sad, up: [0, Math.cos(g.tau * D), -Math.sin(g.tau * D)], ahead: [0, Math.sin(g.tau * D), Math.cos(g.tau * D)], r: 0.08 * g.w });
  const lp = lipAt(rows, lerp(z0, zt, 0.32));
  k.anchor('nose', { bone: 'Head', at: H(0, lipAt(rows, zt - 0.004).y, zt), up: [0, 0.3, 1], ahead: [0, 0, 1], r: 0.02 * hs });
  k.anchor('mouth', { bone: 'Jaw', at: H(0, lp.y, lp.z), r: lp.w * hs });
}

// ---- its coat -------------------------------------------------------------------------------------------------------------------------------------------------------
const WEB = new Map<string, number[]>();
const spot = (on: string): number[] => { let q = WEB.get(on); if (!q) { if (WEB.size > 60000) WEB.clear(); WEB.set(on, (q = on.split('~').slice(1).map(Number))); } return q; };
const tri = (v: number): number => 1 - Math.abs((v - Math.floor(v)) * 2 - 1);
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const g = geoOf(t), { hs } = g, sd = t.seed, pat = t.pattern, h0 = g.H(0, 0, 0), dy = (p.y - h0[1]) / hs, dz = (p.z - h0[2]) / hs, S = Math.sin(7 * D), C = Math.cos(7 * D), hy = dy * C + dz * S, hz = dz * C - dy * S, zt = g.rows[g.rows.length - 1].z, z0 = g.rows[0].z;
  if (p.on.startsWith('web~')) {
    const [x, a, v, face] = spot(p.on), f = clamp(x / g.span, 0, 1), n = cloud(x, a, 0, 0.13, sd);
    // lighter where the light comes through, darker by the arm; fibres that fan out to the edge
    p.set(c.wing).mix(c.web, 0.8 * smoothstep(0.32, 0.62, n) * smoothstep(0, 0.3, Math.abs(v)));
    if (face < 0) p.mix(c.web, 0.45).tone(1.08);
    const lane = a * 0.35 + x + 0.06 * noise(x, a, 0, 0.1, sd), l = tri(lane / 0.034);
    if (v > 0.08) p.mix(c.wingInk, 0.26 * smoothstep(0.72, 0.95, l) * smoothstep(0.08, 0.35, v));
    if (pat === 'banded') p.mix(c.wingMark, 0.88 * edge(tri(v * 1.5 + 0.36 + 0.1 * noise(x, a, 1, 0.12, sd)), 0.62, 0.1) * smoothstep(0.2, 0.3, v));
    else if (pat === 'spotted') { const q = cells(x + 5, a + 5, 0.5, 0.085, sd, 0.6); p.mix(c.wingMark, 0.9 * (1 - edge(q.d, 0.26 + 0.12 * q.id, 0.08)) * smoothstep(0.12, 0.22, Math.abs(v))); }
    else if (pat === 'eyed') { const cx = 0.6 * g.span, r = Math.hypot((x - cx) / 0.15, (a + 0.05) / 0.115); if (face > 0) p.mix(c.wingMark, 1 - edge(r, 1, 0.1)).mix(c.web, 1 - edge(r, 0.7, 0.1)).mix(c.wingInk, 1 - edge(r, 0.42, 0.1)); }
    else if (pat === 'tipped') p.mix(c.wingMark, edge(f + 0.1 * (noise(x, a, 2, 0.05, sd) - 0.5), 0.62, 0.05));
    p.mix(c.wingInk, 0.5 * (1 - smoothstep(0.0, 0.12, v)) * (v >= 0 ? 1 : 0)).mix(c.wingInk, 0.55 * smoothstep(0.93, 1, v));
    return;
  }
  if (p.on === 'finger') { p.set(c.finger).tone(0.95 + 0.1 * noise(p.x, p.y, p.z, 0.03, sd)); return; }
  if (p.on === 'bill' || p.on === 'billLow') {
    const f = (hz - z0) / (zt - z0), n = noise(p.x * 2, p.y * 2, p.z, 0.05, sd);
    p.set(c.beak).mix(c.beakTip, smoothstep(0.42, 0.95, f + 0.12 * (n - 0.5)));
    p.mix(c.coat, 0.85 * (1 - edge(f + 0.05 * (n - 0.5), p.on === 'bill' ? 0.05 : 0.02, 0.06)));
    if (p.on === 'billLow') p.mix(c.pouch, 0.7 * (1 - smoothstep(0.1, 0.5, f)));
    if (p.on === 'bill') p.mix(c.ink, 0.3 * edge(tri(f * 5 + 0.2 + 0.5 * n), 0.86, 0.08) * (1 - f));
    return;
  }
  if (p.on === 'comb') { p.set(c.bristle).mix(c.beakTip, 0.75 * edge(tri(((hz - 0.25 * Math.max(0, hy + 0.02)) / (zt - z0 - 0.058)) * 38), 0.6, 0.5)); return; }
  if (p.on === 'palate') { p.set(c.mouth).mix(c.beakTip, 0.6 * smoothstep(0.6, 1, (hz - z0) / (zt - z0))); return; }
  if (p.on.startsWith('crest')) {
    const n = noise(p.x, p.y, p.z, 0.05, sd), r = Math.hypot(hy, hz - 0.05);
    p.set(c.crest);
    if (t.options.crest === 'sail') { const a = Math.atan2(hy + 0.02, 0.2 - hz) / D; p.mix(c.crestMark, edge(tri(a / 26 + 0.3 * (n - 0.5)), 0.56, 0.08) * edge(r, 0.09, 0.04)); }
    else p.mix(c.crestMark, edge(tri(r / 0.11 + 0.25 * (n - 0.5) + 0.35), 0.6, 0.08) * edge(r, 0.1, 0.03));
    if (p.on === 'crestRim') p.mix(c.ink, 0.25);
    return;
  }
  if (p.on.startsWith('vane')) { p.set(c.crest); const d = tri(p.z / 0.045 + 0.2); p.mix(c.crestMark, edge(d, 0.55, 0.1)); if (p.on === 'vaneRim') p.mix(c.crestMark, 0.7); return; }
  const head = p.part === 'head' || p.part === 'brow' || p.part === 'cheek' || p.part === 'jaw' || p.on === 'lid', n = cloud(p.x, p.y, p.z, 0.08, sd);
  const rd = p.part === 'neck' ? p.round * g.nape : p.round, back = head ? smoothstep(0.012, 0.035, hy + 0.012 * (n - 0.5)) : smoothstep(18, 62, rd + 40 * (n - 0.5)), belly = head ? (p.part === 'jaw' ? 1 : smoothstep(-0.006, -0.024, hy)) : smoothstep(-8, -40, rd + 34 * (n - 0.5));
  p.set(c.coat);
  if (p.part === 'arm' || p.part === 'toe' || p.part === 'leg') {
    // bare below the elbow and the knee, wrinkled like a glove
    const el = p.part === 'toe' ? 1 : p.y < g.bare[p.part === 'arm' ? 0 : 1] + 0.03 * (n - 0.5) ? 1 : 0;
    p.mix(c.back, 0.4 * smoothstep(0.1, 0.8, p.nz * -0.5 + 0.5));
    if (el > 0.5) { p.set(c.finger).mix(c.skinLight, 0.35 * smoothstep(0.4, 0.7, n)); const q = cells(p.x, p.y, p.z, 0.0165, 5, 0.8); p.mix(c.ink, 0.3 * (1 - edge(q.d2 - q.d, 0.1, 0.09))); p.on = 'skin'; }
    return;
  }
  p.mix(c.back, back).mix(c.belly, belly);
  if (pat === 'banded') { const u = p.part === 'neck' ? p.along / 0.075 : p.part === 'trunk' ? p.along / 0.085 + 0.4 : -1; if (u >= 0 && !head) p.mix(c.mark, edge(tri(u + 0.5 * (n - 0.5)), 0.6, 0.1) * smoothstep(-30, 10, rd)); }
  if (pat === 'spotted' && !head) { const q = cells(p.x, p.y, p.z, 0.05, sd, 0.7); p.mix(c.mark, (1 - edge(q.d, 0.24 + 0.12 * q.id, 0.08)) * smoothstep(-20, 10, rd)); }
  if (pat === 'tipped' && !head) p.mix(c.mark, p.part === 'neck' ? edge(p.s, 0.45 + 0.1 * (n - 0.5), 0.05) : 0);
  if (head) {
    // a mask from the bill through the eye
    const ey = 0.024, d = Math.abs(hy - ey + 0.15 * (hz - 0.026) * (hz > 0.026 ? 1 : -0.6)) - (0.019 + 0.05 * Math.max(0, 0.02 - hz));
    p.mix(c.mask, 1 - edge(d + 0.004 * (n - 0.5), 0, 0.006));
    if (p.on === 'lid') { p.set(c.mask).tone(1.12 - 0.25 * edge(tri(p.y / (0.0085 * hs)), 0.62, 0.3)); return; }
    if (p.part === 'jaw') p.mix(c.pouch, 0.7);
  }
}

// ---- how it goes about things --------------------------------------------------------------------------------------------------------------------------------------------
const M = (a: ClipContext) => ({ neck: 0, head: 0, tail: 0, ...a.manner });
/** In the air, `k` of the way from standing: the trunk level, the legs out behind, the neck drawn back a little and the head ahead. How high is the caller's; the clips keep it `HIGH` leg lengths over where it stands. */
const HIGH = 0.5;
function flight(p: APose, a: ClipContext, k: number, o: { up?: number; bank?: number; legs?: number; drop?: number; neck?: number; head?: number; left?: number; tilt?: number } = {}): void {
  const g = GEO.get(p.skel)!;
  if (k > 0.01) p.through = true;
  p.y += HIGH * k;
  p.up += (-g.tau + 3 + (o.up ?? 0)) * k;
  p.roll += (o.bank ?? 0) * k;
  trail(p, (o.legs ?? 1) * k, o.drop ?? 0);
  p.neck({ up: (g.tau * 0.45 - 50 + (o.neck ?? 0)) * k, left: (o.left ?? 0) * 0.6 * k }).level(0.92 * k);
  p.head({ up: (o.head ?? 0) * k, left: (o.left ?? 0) * 0.4 * k, tilt: (o.tilt ?? 0) * k });
  p.tail({ up: (g.tau * 0.1 - 2) * k });
  void a;
}
/** One beat of the wings, `u` 0 to 1: down slow and wide, up quicker with the hand drawn in, the tips always late. */
function beat(u: number, much = 1, mid = 4): Wing {
  const v = u - Math.floor(u), d = 0.56, dn = v < d, f = dn ? v / d : (v - d) / (1 - d), e = 0.5 - 0.5 * Math.cos(Math.PI * f), h = dn ? 1 - e : e, s = Math.sin(Math.PI * f);
  return { open: dn ? 1 : 1 - 0.17 * s * much, finger: dn ? 1 : 1 - 0.14 * s * much, lift: mid + much * lerp(-31, 40, h), sweep: much * (dn ? lerp(-3, 10, e) : lerp(10, -3, e)), pitch: much * (dn ? -7 * s : 9 * s), bend: dn ? [4 * s * much, 6 * s * much, 9 * s * much, 6 * s * much] : [-12 * s * much, -14 * s * much, -12 * s * much, -8 * s * much], billow: dn ? 12 * s * much : -9 * s * much };
}
/** Down on its belly with the wings folded away beside it, `k` of the way: the elbows up behind, the hands flat ahead, the fingers along its sides. */
function tuck(p: APose, k: number, o: { open?: number; lift?: number } = {}): void {
  const g = GEO.get(p.skel)!, at = (n: string) => p.skel.at[p.skel.index['Left' + n]], l1 = at('Forearm').distanceTo(at('UpperArm')), l2 = at('Hand').distanceTo(at('Forearm')), l3 = at('Paw').distanceTo(at('Hand')), a = 0.1, f = o.open ?? 0.14, up = g.tau - 9, high = 0.095 * lerp(1, g.w, 0.8), el = Math.acos(clamp((0.24 * high) / l1, 0, 0.5)) / D, now = (n: string) => g.phi[n] + (g.open[n] - g.phi[n]) * a;
  lie(p, k);
  p.up -= up * k;
  holdUp(p, 13 * k);
  // (how far down the hand has to go from a shoulder that is as high as the breast is deep)
  const drop = 0.76 * high - 0.03, fore = Math.acos(clamp((drop * 0.75) / l2, 0.05, 0.9)) / D, hand = Math.acos(clamp((drop * 0.25) / l3, 0.02, 0.9)) / D, over = 41;
  wings(p, { k: smoothstep(0.45, 1, k), open: a, finger: f, lift: o.lift ?? 3, pitch: over + up - 0.1 * g.tau, more: [over + el - now('UpperArm'), over - fore - now('Forearm'), over - hand - now('Hand')], paw: 2 - hand });
}
/** The head brought to a place by the neck: `turn` to a side, the bill down along it. */
const nibble = (t: number, at: number, rate = 5): number => 5 + 5 * wave((t - at) * rate);
/** Up on its hind legs, `k` of the way, its arms free: the trunk stands over the feet. */
function rear(p: APose, k: number, up = 26): void {
  holdUp(p, up * k);
  const g = GEO.get(p.skel)!, h = p.skel.at[p.skel.index.LeftThigh], f = p.skel.at[p.skel.index.LeftToe], r = p.skel.at[0], L0 = p.skel.legs.reduce((s, l) => s + p.skel.at[p.skel.index[l.bones[0]]].y - p.skel.at[p.skel.index[l.toe]].y, 0) / p.skel.legs.length, a = up * D, dy = r.y - h.y, dz = r.z - h.z;
  void g;
  // (the hips stay over the middle of the feet, and the root goes where the trunk then has it)
  p.up += up * k;
  p.z += (((f.z - 0.02 + (dz * Math.cos(a) - dy * Math.sin(a))) - r.z) / L0) * k;
  p.y += (((h.y - 0.02 + (dy * Math.cos(a) + dz * Math.sin(a))) - r.y) / L0) * k;
}
/** Asleep: the neck laid down in a bend, the bill along the ground beside a hand. */
function doze(p: APose, k: number): void {
  p.neck({ up: -(p.skel.roles.neck.length ? 62 : 0) * k, left: 34 * k }).head({ up: 40 * k, left: 14 * k, tilt: 6 * k });
}
/** Lying dead on its breast in its open wings, `k` of the way; `w` of it in the wings. */
function sprawl(p: APose, k: number, w = 1): void {
  const g = GEO.get(p.skel)!, d = clamp(k, 0, 1);
  lie(p, d);
  p.sink = 0.03 * d;
  p.up -= (g.tau - 1) * k;
  holdUp(p, 4 * d);
  trail(p, smoothstep(0, 0.42, d), 4, { splay: 38 });
  p.y += 0.11 * Math.sin(Math.PI * smoothstep(0, 0.8, d));
  for (const [e, o] of [['L', 0], ['R', 1]] as const) wings(p, { k: w, open: lerp(0.5, 0.62 + 0.16 * o, d), finger: lerp(0.35, 0.42 + 0.3 * o, d), lift: lerp(34, 90 * (0.38 - 0.16 * o) - 14, k), sweep: lerp(0, -8 - 12 * o, d), pitch: lerp(12, g.tau * (0.38 - 0.16 * o) + 3, d), bend: [lerp(4, 6, d), lerp(4, 3, d), 2, 1], paw: -20 }, e);
  p.neck({ up: -58 * k, left: -16 * k }).head({ up: 34 * k, tilt: 62 * smoothstep(0.5, 1, d), left: -8 * k });
  p.jaw(11 * d);
}
/** A long tail kept off the ground, where the hips come down over it or the trunk stands up by `deg`. */
function holdUp(p: APose, deg: number): void {
  const g = GEO.get(p.skel)!;
  if (g.vane) p.tail({ up: deg });
}
const FLAP = 0.95;
const own: Record<string, AnimalClip | null> = {
  Idle: clip('Stand', 'stand', 6, true, (p, t, u, a) => {
    carried(p, a);
    p.breathe(u * 2);
    p.x += 0.02 * wave(u);
    p.roll -= 1.2 * wave(u);
    p.neck({ up: 2.5 * wave(u + 0.2), left: 5 * wave(u + 0.05) }).head({ left: 10 * hold(t, 1.0, 1.2, 2.2, 2.5) - 12 * hold(t, 3.4, 3.6, 4.6, 5.0), tilt: 6 * hold(t, 1.05, 1.3, 2.1, 2.5) - 5 * hold(t, 3.5, 3.7, 4.6, 5) });
    // it claps its bill, and settles a wing
    p.jaw(7 * hold(t, 2.6, 2.68, 2.7, 2.78) + 6 * hold(t, 2.84, 2.9, 2.92, 3.0));
    for (const S of ['Left', 'Right']) spin(p, S + 'Wing1', V(0, 0, 1), (S === 'Left' ? -1 : 1) * (1.5 * wave(u * 2) + 5 * hold(t, 4.9, 5.0, 5.05, 5.4)));
    wag(p, t, 4, 0.5);
    p.blink(blinks(t, 0.9, 3.4, 5.2));
  }),
  Call: clip('Shriek and clatter', 'voice', 2.4, false, (p, t, _u, a) => {
    carried(p, a);
    // the head thrown back, a shriek, then the two halves of the bill clapped together on the way down
    const k = hold(t, 0.1, 0.4, 1.05, 1.4), c = hold(t, 1.15, 1.3, 1.95, 2.2);
    p.neck({ up: 24 * k - 6 * c, left: 6 * wave(t * 1.2) * k }).head({ up: 26 * k - 8 * c, tilt: 8 * c * wave(t * 1.3) });
    p.up += 4 * k;
    p.jaw(30 * hold(t, 0.26, 0.42, 0.95, 1.12) + 2 * k * wave(t * 11) + 13 * c * Math.max(0, wave(t * 6)));
    p.spine({ arch: -6 * k });
    p.tail({ up: 8 * k });
    p.blink(0.7 * k);
  }, { into: 'Idle', marks: { call: 0.3, clatter: 1.25 } }),
  Run: clip('Run in leaps', 'move', 'bound', true, (p, _t, u, a) => {
    carried(p, a, 1);
    p.neck({ up: -14 }).head({ up: 6 });
    stride(p, a.gaits.bound, u);
    p.level(0.7);
    p.tail({ dip: 6, at: u, turns: 0.4 });
    p.jaw(5);
  }),

  // ---- lying down: what the four-legged do, with the wings put away
  LieDown: clip('Lie down', 'rest', 1.8, false, (p, t, _u, a) => {
    carried(p, a);
    const f = hold(t, 0, 0.6, 0.7, 1.5);
    tuck(p, ramp(t, 0.2, 1.6));
    p.neck({ up: -12 * f }).level(0.5);
  }, { into: 'Lie' }),
  Lie: clip('Lie', 'rest', 6, true, (p, t, u, a) => {
    carried(p, a);
    tuck(p, 1);
    p.breathe(u * 2, 1.2);
    p.neck({ left: 12 * wave(u), up: 3 * wave(u + 0.3) }).head({ left: 10 * wave(u), tilt: 5 * wave(u + 0.2) }).level(0.6);
    p.jaw(6 * hold(t, 3.2, 3.28, 3.3, 3.4) + 6 * hold(t, 3.45, 3.52, 3.54, 3.65));
    p.blink(blinks(t, 0.7, 2.9, 4.8));
  }, { into: 'Sleep' }),
  FallAsleep: clip('Fall asleep', 'rest', 2.6, false, (p, t, _u, a) => {
    carried(p, a);
    tuck(p, 1);
    doze(p, keys(t, [[0, 0], [0.7, 0.35], [1.1, 0.2], [2.2, 1]]));
    p.blink(keys(t, [[0, 0], [0.6, 0.7], [1, 0.3], [1.8, 1]]));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep', 'rest', 5, true, (p, _t, u, a) => {
    carried(p, a);
    tuck(p, 1);
    doze(p, 1);
    p.breathe(u, 2.2);
    p.blink(1);
  }),
  GetUp: clip('Get up', 'rest', 1.5, false, (p, t, _u, a) => {
    carried(p, a);
    tuck(p, 1 - ramp(t, 0.1, 1.25));
    p.up += 6 * hold(t, 0.2, 0.6, 0.7, 1.3);
    p.level(0.5);
  }, { into: 'Idle' }),
  Die: clip('Fall and lie dead', 'fight', 2.4, false, (p, t, _u, a) => {
    carried(p, a);
    // up on its hind legs once more, the wings half open, and down on its face in the middle of them
    const r = hold(t, 0, 0.45, 0.65, 1.15), f = keys(t, [[0.7, 0], [1.3, 1.02], [1.45, 0.985], [1.6, 1]]);
    rear(p, r * (1 - f), 24);
    p.roll += 9 * r * wave(t * 1.1);
    sprawl(p, clamp(f, 0, 1.02), hold(t, 0.05, 0.4, 3, 4));
    p.neck({ up: 22 * r * (1 - f), left: 12 * r }).head({ up: 20 * r });
    p.jaw(24 * hold(t, 0.1, 0.4, 0.8, 1.3));
    p.blink(ramp(t, 1.2, 1.7));
  }, { into: 'Dead', marks: { fall: 1.3 } }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => {
    carried(p, a);
    sprawl(p, 1);
    p.blink(1);
  }),
  Swim: clip('Swim', 'water', 1.1, true, (p, _t, u, a) => {
    carried(p, a);
    // it sits on the water as a duck does, the wings folded over its back, and paddles with its hind feet
    const g = GEO.get(p.skel)!;
    p.through = true;
    p.up += 10 - g.tau + 1.5 * wave(u * 2);
    p.y += 0.02 * wave(u * 2) - 0.1;
    p.roll += 3 * wave(u);
    wings(p, { open: 0.1, finger: 0.2, lift: 10 + 3 * wave(u + 0.2), pitch: 28 + g.tau, more: [92, -6, -30], paw: 20 });
    for (const [e, s] of [['HL', u], ['HR', u + 0.5]] as const) p.leg(e, { flat: 0, up: 0.3 + 0.12 * wave(s + 0.25), ahead: -0.16 + 0.24 * wave(s), flex: 40 + 26 * wave(s + 0.1), curl: 34 + 20 * wave(s) });
    p.neck({ up: 6 + 3 * wave(u * 2 + 0.2) }).level(0.85);
    p.draft = waterline(p.skel, a.L, 1.3);
  }, { speed: 0.9 }),

  // ---- in the air
  TakeOff: clip('Vault into the air', 'air', 2.1, false, (p, t, _u, a) => {
    carried(p, a);
    // it does not run and it does not jump as a bird does: the hind legs throw it forward over its hands, and the arms, which are the strong ones, throw it up
    const crouch = hold(t, 0.05, 0.42, 0.5, 0.66), over = hold(t, 0.46, 0.64, 0.68, 0.86), k = ramp(t, 0.72, 1.25), off = ramp(t, 0.76, 0.86), rise = ramp(t, 0.6, 1.0);
    p.y += -0.24 * crouch + 0.2 * over * (1 - k) + 0.34 * hold(t, 0.72, 1.05, 1.2, 2.1);
    p.z += -0.1 * crouch + 0.2 * rise * (1 - k);
    p.up += -5 * crouch - 6 * over + 22 * hold(t, 0.76, 1.0, 1.1, 1.8);
    p.leg('H', { tip: 46 * hold(t, 0.48, 0.6, 0.62, 0.7), flat: 1 - ramp(t, 0.58, 0.66), up: 0.36 * ramp(t, 0.6, 0.78), ahead: -0.3 * ramp(t, 0.58, 0.78) });
    p.neck({ up: 8 * crouch + 6 * over }).head({ up: 6 * over });
    flight(p, a, k, { drop: 24 * (1 - ramp(t, 1.0, 1.6)) });
    if (k < 0.02) p.through = t > 0.55;
    if (t > 0.74) {
      // out to the sides and up as the hands leave, then two beats: the last ends as Fly begins
      const w = ramp(t, 0.76, 1.12), T0 = 1.12, T = (2.1 - T0) / 1, f = t < T0 ? { open: w, finger: Math.pow(w, 1.5), lift: lerp(-44, 44, w), pitch: 6 * (1 - w) } : beat((t - T0) / T, lerp(1.2, 1, ramp(t, 1.5, 2.1)));
      wings(p, { ...f, k: off });
    }
    p.jaw(8 * hold(t, 0.6, 0.75, 0.85, 1.1));
    p.blink(blinks(t, 0.5, 1.7));
  }, { into: 'Fly', marks: { hind: 0.62, leave: 0.8 } }),
  Fly: clip('Fly', 'air', FLAP, true, (p, _t, u, a) => {
    carried(p, a);
    p.y += 0.12 * Math.sin(TAU * (u - 0.3));
    flight(p, a, 1, { up: 2 * Math.sin(TAU * (u - 0.1)), neck: 3 * wave(u + 0.2) });
    wings(p, beat(u));
  }, { speed: 9 }),
  Soar: clip('Soar in a circle', 'air', 7, true, (p, t, u, a) => {
    carried(p, a);
    const l = keys(t, [[0, 0], [1, 0], [1.5, 22], [2.8, 18], [3.4, -26], [4.8, -20], [5.6, 0], [7, 0]]);
    flight(p, a, 1, { bank: -15 - 3 * wave(u), up: 1 + 1.4 * wave(u * 2), left: 8 + l, tilt: -10, neck: 3 * wave(u + 0.2) });
    wings(p, { open: 0.96, finger: 0.98, lift: 5 + 2.4 * wave(u * 2), bend: [1, 2, 5 + 2 * wave(u * 3), 5 + 2 * wave(u * 3 + 0.1)], billow: 5 + 2 * wave(u * 4), sweep: 3 }, 'L');
    wings(p, { open: 1, lift: 7 + 2.4 * wave(u * 2 + 0.15), bend: [1, 2, 6 + 2 * wave(u * 3 + 0.3), 6 + 2 * wave(u * 3 + 0.4)], billow: 6 + 2 * wave(u * 4 + 0.3), sweep: 3 }, 'R');
    p.tail({ left: -8 + 3 * wave(u * 2) });
    p.blink(blinks(t, 1.5, 3.4, 5.6));
  }, { speed: 7 }),
  Glide: clip('Glide', 'air', 5, true, (p, t, u, a) => {
    carried(p, a);
    const s = wave(u);
    flight(p, a, 1, { bank: 4 * s, up: -4 + 1.2 * wave(u * 2), left: 9 * hold(t, 1.2, 1.5, 2.3, 2.7), tilt: -3 * s });
    for (const [e, g] of [['L', 1], ['R', -1]] as const) wings(p, { open: 1, lift: 3 + 3 * s * g + 1.2 * wave(u * 3), bend: [0, 1, 4 + 1.5 * wave(u * 4 + 0.1 * g), 4 + 1.5 * wave(u * 4 + 0.2 * g)], billow: 4 + 2 * wave(u * 5 + 0.15 * g), sweep: -5 }, e);
    p.blink(blinks(t, 1.4, 3.6));
  }, { speed: 10 }),
  Land: clip('Land', 'air', 2.2, false, (p, t, _u, a) => {
    carried(p, a);
    // it stands up against its own wings, comes down on its hind feet, and then goes down on its hands and puts the wings away
    const k = 1 - ramp(t, 0.25, 0.95), brake = hold(t, 0.1, 0.55, 0.85, 1.15), hit = hold(t, 0.95, 1.1, 1.16, 1.5), arms = 1 - ramp(t, 1.25, 1.62), stands = hold(t, 0.7, 1.0, 1.12, 1.55);
    p.y += 0.12 * hold(t, 0.1, 0.5, 0.5, 0.95) - 0.1 * hit;
    rear(p, stands, 30);
    p.up += 16 * brake * (1 - stands);
    flight(p, a, k, { drop: 30 * brake });
    p.through = t < 1.0 || arms > 0.001;
    p.leg('H', { free: Math.min(p.legs.HL.free, 1 - ramp(t, 0.6, 0.95)) });
    if (arms > 0.001) {
      const f = t < 0.95 ? beat(t / 0.475, lerp(1, 1.15, brake), 8) : { open: 1, lift: keys(t, [[0.95, 46], [1.15, 20], [1.4, -14], [1.62, -40]]) }, s = 1 - ramp(t, 1.05, 1.5);
      wings(p, { ...f, open: (f.open ?? 1) * lerp(0.0, 1, 1 - ramp(t, 1.15, 1.6)), finger: (f.finger ?? 1) * s, k: arms, sweep: 10 * brake });
    }
    p.neck({ up: 6 * brake - 8 * hit }).head({ up: 4 * brake });
    p.tail({ up: -14 * brake });
    p.blink(blinks(t, 1.12));
  }, { into: 'Idle', marks: { touch: 1.0, hands: 1.5 } }),
  SkimFish: clip('Skim the water for a fish', 'air', 5, false, (p, t, _u, a) => {
    carried(p, a);
    // low over it with the lower half of the bill in the water; a snatch, the fish thrown round and swallowed head first
    const down = hold(t, 0.4, 1.1, 1.85, 2.15), snap = hold(t, 1.8, 1.9, 1.95, 2.35), up = hold(t, 2.3, 2.7, 3.6, 4.2), has = hold(t, 1.88, 1.92, 3.62, 3.72), toss = clamp((t - 3.0) / 0.5, 0, 1), gulp = hold(t, 3.6, 3.75, 3.8, 4.2);
    flight(p, a, 1, { up: 3 * up - 2 * down + 2 * wave(t / FLAP - 0.1) * (1 - down), neck: -38 * down + 20 * up, head: -24 * down + 34 * up - 14 * snap });
    p.y -= 0.24 * down + 0.0 * snap;
    const m = 1 - 0.72 * down, f = beat(t / (5 / 5), m, lerp(4, 17, down));
    wings(p, { ...f, open: lerp(f.open!, 1, down) });
    p.jaw(24 * hold(t, 0.8, 1.05, 1.82, 1.9) + 7 * has * (1 - gulp) + 20 * hold(t, 2.95, 3.08, 3.45, 3.62) + 6 * gulp * wave(t * 5));
    show(p, 'Catch', has);
    if (has > 0) { spin(p, 'Catch', Y, 84 * smoothstep(0.2, 0.8, toss) + 0); spin(p, 'Catch', X, 0); if (toss > 0 && toss < 1) p.turn('Catch', -30 * Math.sin(Math.PI * toss)); p.turn('Catch', 0, 0, 10 * wave(t * 7) * (1 - toss)); }
    p.neck({ up: 8 * gulp });
    p.blink(Math.max(blinks(t, 0.6), 0.9 * hold(t, 1.78, 1.88, 2.0, 2.2), 0.6 * gulp));
  }, { into: 'Fly', marks: { water: 1.0, snap: 1.88, swallow: 3.65 } }),

  // ---- on the ground
  FoldWings: clip('Stretch both wings and fold them away', 'tricks', 5.2, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.3, 0.95, 4.0, 4.7), o = hold(t, 0.55, 1.4, 2.7, 3.3), l = hold(t, 0.5, 1.4, 2.75, 3.6), sh = hold(t, 1.7, 1.9, 2.4, 2.65), r = hold(t, 0.55, 1.4, 2.95, 4.0), ex = hold(t, 0.2, 0.32, 0.36, 0.6);
    p.y -= 0.1 * ex;
    rear(p, k, 20);
    // open wide and up, a shake to the tips, then the left is put away, and the right after it
    for (const [e, w, g] of [['L', l, 1], ['R', r, -1]] as const) wings(p, { k: hold(t, 0.32, 0.6, 3.9, 4.55), open: w, finger: Math.pow(w, 1.6), lift: lerp(-16, 26, w) + 7 * sh * wave(t * 5), bend: [4 * o, 6 * o, 7 * o + 5 * sh * wave(t * 5 - 0.1), 6 * o + 6 * sh * wave(t * 5 - 0.2)], billow: 7 * sh * wave(t * 5 - 0.3), pitch: 8 * o, sweep: 3 * g * 0 }, e);
    p.neck({ up: 12 * o, left: 16 * hold(t, 2.8, 3.1, 3.4, 3.7) - 20 * hold(t, 3.5, 3.8, 4.1, 4.5) }).head({ up: 16 * hold(t, 0.8, 1.3, 1.9, 2.4), left: 14 * hold(t, 2.8, 3.1, 3.4, 3.7) - 16 * hold(t, 3.5, 3.8, 4.1, 4.5) }).level(0.4 * k);
    p.jaw(22 * hold(t, 0.9, 1.3, 1.6, 2.0));
    p.tail({ left: 12 * sh * wave(t * 5) });
    p.blink(Math.max(0.85 * hold(t, 0.9, 1.3, 1.7, 2), blinks(t, 3.5, 4.6)));
  }, { into: 'Idle' }),
  Threaten: clip('Stand up and spread its wings at somebody', 'fight', 3, true, (p, t, u, a) => {
    carried(p, a);
    rear(p, 1, 24 + 2 * wave(u));
    p.x += 0.03 * wave(u);
    // the crest held up to be seen, the wings half open behind it
    p.neck({ up: -10 + 4 * wave(u * 2), left: 8 * wave(u) }).head({ up: -4 + 5 * wave(u * 2 + 0.2), left: 12 * wave(u + 0.1), tilt: 7 * wave(u + 0.3) }).level(0.7);
    p.jaw(17 + 4 * wave(t * 9) + 10 * hold(t, 1.2, 1.35, 1.7, 1.95));
    for (const [e, g] of [['L', 1], ['R', -1]] as const) wings(p, { open: 0.72, finger: 0.5 + 0.06 * wave(u * 2 + 0.05 * g), lift: 24 + 6 * wave(u * 2 + 0.06 * g), pitch: 14, bend: [6, 6, 6, 3], billow: 5 * wave(u * 6 + 0.2 * g), more: [0, 0, 0] }, e);
    p.tail({ up: 10, wave: 5, at: u });
    p.breathe(u * 3, 1.2);
    p.blink(0.1);
  }),
  Attack: clip('Stab with the bill', 'fight', 1.5, false, (p, t, _u, a) => {
    carried(p, a);
    const back = hold(t, 0.0, 0.36, 0.42, 0.56), go = hold(t, 0.42, 0.58, 0.66, 1.05);
    p.z += -0.1 * back + 0.24 * go;
    p.y += 0.02 * back - 0.13 * go;
    p.up += 9 * back - 8 * go;
    p.neck({ up: 26 * back - 48 * go }).head({ up: -34 * back + 34 * go });
    p.jaw(24 * hold(t, 0.4, 0.52, 0.58, 0.64) + 12 * hold(t, 0.9, 1.0, 1.05, 1.15));
    p.leg('FR', { up: 0.16 * hold(t, 0.42, 0.5, 0.5, 0.6), ahead: 0.26 * ramp(t, 0.42, 0.6) * (1 - ramp(t, 0.95, 1.3)), flex: 30 * hold(t, 0.42, 0.5, 0.5, 0.6) });
    p.tail({ up: 12 * go });
    p.blink(0.7 * hold(t, 0.54, 0.6, 0.66, 0.85));
  }, { into: 'Idle', marks: { hit: 0.62 } }),
  Preen: clip('Preen a wing', 'tricks', 6, true, (p, t, u, a) => {
    carried(p, a);
    // round to its left side: the wing held a little open, the bill run down it from the shoulder outward, a shake
    const k = hold(t, 0.3, 1.1, 4.6, 5.3), run = keys(t, [[1.1, 0], [2.0, 1], [2.3, 0.2], [3.2, 1], [3.5, 0.3], [4.4, 1], [5, 1]]), sh = hold(t, 4.9, 5.1, 5.4, 5.8);
    p.neck({ left: (92 + 8 * run) * k, up: (-6 - 12 * run) * k }).head({ left: (46 + 6 * run) * k, up: (-20 - 14 * run) * k + 3 * k * wave(t * 5), tilt: 12 * k });
    p.neck({ tilt: 7 * sh * wave(t * 6) }).head({ tilt: 8 * sh * wave(t * 6 - 0.1) });
    p.jaw(k * Math.max(0, nibble(t, 0)));
    p.spine({ left: 9 * k });
    p.x -= 0.05 * k;
    p.roll += 2.5 * k;
    spin(p, 'LeftWing1', V(0, 0, 1), -14 * k);
    spin(p, 'LeftWing1', X, 16 * k);
    p.breathe(u * 3, 0.7);
    p.blink(Math.max(0.55 * k, blinks(t, 0.4, 5.6)));
  }),
  Perch: clip('Sit wrapped in its wings', 'rest', 7, true, (p, t, u, a) => {
    carried(p, a);
    // back on its heels, the arms crossed before it and the wings round it like a cloak
    rear(p, 1, 30);
    p.y -= 0.16;
    holdUp(p, 16);
    p.leg('H', { splay: 10 });
    const s = wave(u * 2), r = hold(t, 3.8, 4.1, 4.5, 5.0);
    for (const [e, g] of [['L', 1], ['R', -1]] as const) wings(p, { open: 0.2, finger: 0.2, lift: -14 - 1.5 * s + 6 * r * wave(t * 4), sweep: 12, more: [-34, 0, 14 + 2 * g], paw: 30 }, e);
    p.neck({ up: -12 + 2 * s, left: 16 * hold(t, 1, 1.4, 2.4, 2.9) }).head({ left: 16 * hold(t, 0.95, 1.3, 2.4, 2.8), up: -12, tilt: 6 * r * wave(t * 4) }).level(0.7);
    p.breathe(u * 2, 1.2);
    p.blink(Math.max(0.35, blinks(t, 1.1, 2.6, 4.2, 6)));
  }),
};

// ---- what it wears ------------------------------------------------------------------------------------------------------------------------------------------------------------
/** A place in the frame of its head, in the head's own measures. */
const inHead = (g: Geo): ((p: Vector3) => V3) => { const h = g.H(0, 0, 0), S = Math.sin(7 * D), C = Math.cos(7 * D); return (p) => { const y = (p.y - h[1]) / g.hs, z = (p.z - h[2]) / g.hs; return [p.x / g.hs, y * C + z * S, z * C - y * S]; }; };
const WEAR: WearDef[] = [
  {
    id: 'pterosaur-aviator', label: 'Aviator cap', slot: 'head', about: 'Leather with a fleece edge and a slit for the crest. The pilot and the machine are one and the same.',
    channels: { leather: { kind: 'leather', color: '#7a4726' }, fleece: { kind: 'knit', color: '#ecd9b0' }, seam: { kind: 'cloth', color: '#e9c98a' }, metal: { kind: 'metal', color: '#c9a04c' } },
    build(k) {
      const g = GEO.get(k.skel)!, { H, hs } = g, q = inHead(g), sk = k.on('Head'), B = BILLS[g.bill].wide, er = 0.0185 * k.b('eyes'), front = (y: number) => 0.024 - er * 1.45 + 0.04 * smoothstep(0.024 + er * 0.7, 0.024 + er * 1.5, y);
      k.shell('leather', 0.0042 * hs, (p, part) => { if (part === 'jaw') return -1; const [, y, z] = q(p); return hs * Math.min((part === 'brow' ? 0.02 - er * 1.4 : front(y)) - z, z + 0.058 - 0.25 * Math.max(0, y), y + 0.03 + 0.2 * Math.max(0, z)); }, { even: 2, hem: 'fleece', edge: 0.0068 * hs });
      // the flaps over its ears, stitched round, and the strap under the chin with its buckle
      const under = V(...H(0, 0, -0.02)), low = k.flesh.hit(under, V(0, -1, 0.1), 0.3) ?? V(...H(0, -0.05, -0.02));
      k.sides((s) => {
        const at = (y: number, z: number, o = 0.007) => { const c = H(0, y, z), p = k.flesh.hit(c, [s, 0, 0], 0.4) ?? V(...H(0.03 * B * s, y, z)); return p.add(V(o * hs * s, 0, 0)); };
        const ring2 = Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * TAU; return at(-0.006 + 0.0165 * Math.cos(a), -0.03 + 0.013 * Math.sin(a), 0.0058); });
        k.bead('leather', at(-0.006, -0.03, 0.001), [0.006 * hs, 0.021 * hs, 0.017 * hs], sk, { rows: 8, cols: 16 });
        stitch(k, 'seam', ring2, 0.0011 * hs, 0.0075 * hs, sk);
        k.bead('metal', at(-0.006, -0.03, 0.0072), [0.0022 * hs, 0.0042 * hs, 0.0042 * hs], sk, { rows: 5, cols: 10 });
        const a = at(-0.028, -0.02, 0.004), b = at(-0.045, -0.018, 0.004);
        k.cord('leather', [a, V(b.x, lerp(a.y, low.y, 0.6), b.z), V(low.x + 0.012 * hs * s, low.y - 0.003 * hs, low.z), V(low.x - 0.001 * s, low.y - 0.005 * hs, low.z)], [0.006 * hs, 0.0018 * hs], sk, { up: X });
      });
      buckle(k, 'metal', V(low.x + 0.006 * hs, low.y - 0.0065 * hs, low.z), V(0.2, -1, 0), X, 0.0062 * hs, sk);
    },
  },
  {
    id: 'pterosaur-goggles', label: 'Flying goggles', slot: 'face', about: 'Two amber glasses in brass, one for each side of the head: nobody ever looked so far in two directions at once.',
    channels: { strap: { kind: 'leather', color: '#4a2f24' }, brass: { kind: 'metal', color: '#cf9f45' }, rubber: { kind: 'rubber', color: '#2c2624' }, glass: { kind: 'glass', color: '#e0901f', opacity: 0.13 } },
    build(k) {
      const g = GEO.get(k.skel)!, { H, hs } = g, e = k.j('LeftEye'), er = 0.0185 * hs * k.b('eyes'), sk = k.on('Head'), blunt = g.bill === 'blunt', d = V(...((blunt ? [0.8, 0.12, 0.6] : [1, 0.08, 0.34]) as V3)).normalize();
      k.sides((s) => {
        const n = V(d.x * s, d.y, d.z), m = stand(V(e[0] * s, e[1], e[2]), n, Y, er);
        round(k, 'rubber', m, [[1.36, -0.55], [1.62, -0.3], [1.6, 0.2], [1.5, 0.62], [1.32, 0.66], [1.3, 0.2]], sk, { cols: 26 });
        round(k, 'brass', m, [[1.3, 0.58], [1.56, 0.6], [1.62, 0.72], [1.62, 0.9], [1.5, 1.04], [1.36, 1.06], [1.27, 0.98], [1.27, 0.7]], sk, { cols: 28 });
        round(k, 'glass', m, [[1.34, 0.9], [1.28, 1.06], [1.05, 1.22], [0.7, 1.34], [0.35, 1.4], [0.02, 1.41]], sk, { cols: 24 });
        // a wing nut on each side of the rim
        for (const a of [70, -110]) { const p = V(Math.sin(a * D) * 1.64, 0.82, Math.cos(a * D) * 1.64).applyMatrix4(m); k.bead('brass', p, er * 0.2, sk, { rows: 5, cols: 8 }); }
      });
      // the bridge over the root of the bill, the strap round the back of the head
      const over = (x: number, o: number) => { const c = V(...H(0, 0.0, blunt ? 0.034 : 0.05)), p = k.flesh.hit(c, V(x, 1, 0), 0.4) ?? c.clone().add(V(0, 0.03 * hs, 0)); return p.addScaledVector(V(x, 1, 0).normalize(), o * hs); }, rim = V(0, 0.8, 1.6).applyMatrix4(stand(V(...e), d, Y, er));
      k.cord('strap', [rim, over(0.7, 0.006), over(0, 0.005), over(-0.7, 0.006), V(-rim.x, rim.y, rim.z)], [0.0062 * hs, 0.0022 * hs], sk, { up: Z });
      const back = k.strap('strap', H(0, 0.018, -0.016), V(0, 1, -0.12), { wide: 0.0135 * hs, thick: 0.0034 * hs, off: 0.0062 * hs, arc: [100, 260], of: k.only('Head'), skin: () => sk }), mid = back[Math.floor(back.length * 0.3)];
      buckle(k, 'brass', mid.p, mid.n, back[Math.floor(back.length * 0.3) + 1].p.clone().sub(mid.p), 0.0068 * hs, sk);
      // (from where the strap ends to the rim of the glass)
      k.sides((s) => { const a = back[s > 0 ? 0 : back.length - 1].p, b = V(0, 0.55, -1.5).applyMatrix4(stand(V(e[0] * s, e[1], e[2]), V(d.x * s, d.y, d.z), V(0, 0, 1), er)); k.cord('strap', [a, a.clone().lerp(b, 0.5).add(V(0.002 * hs * s, 0, 0)), b], [0.0066 * hs, 0.002 * hs], sk, { up: X }); });
    },
  },
  {
    id: 'pterosaur-streamer', label: 'Flying scarf', slot: 'neck', about: 'Knitted long, so that one can see from the ground which way it is going.',
    channels: { wool: { kind: 'knit', color: '#c23b32' }, stripe: { kind: 'knit', color: '#f1e3bf' } },
    build(k) {
      const c = k.collar(), r = c.r, sk = k.on(c.bone), w = clamp(r * 1.0, 0.018, 0.05), z = c.ahead, g = GEO.get(k.skel)!;
      for (const [o, t, h] of [[0.36, 0, 0.3], [-0.42, 0.22, 0.36]]) k.strap('wool', c.at.clone().addScaledVector(z, o * w), z.clone().add(V(t * 0.6, 0, 0)).normalize(), { wide: w * 0.95, thick: w * h, round: true, lie: true });
      const ring0 = k.ring(c.at, z, 24, w * 0.3), nape = ring0[0].n.z * (g.nape > 0 ? 1 : 1) < 0.4 ? ring0[2] : ring0[12], n = nape.n.clone(), x = new Vector3().crossVectors(z, n).normalize(), l = Math.max(0.2, 5.2 * r);
      // the knot at the nape, and two ends that stream out behind it
      k.bead('wool', nape.p.clone().addScaledVector(n, w * 0.15), [w * 0.62, w * 0.5, w * 0.62], sk, { rows: 8, cols: 14 });
      [[0.32, 1, 0], [-0.42, 0.8, 1.6]].forEach(([out, long, ph]) => {
        const at = (f: number, u: number) => nape.p.clone().addScaledVector(z, -l * long * f).addScaledVector(n, w * (0.25 + 1.5 * f + 0.55 * Math.sin(f * 8.5 + ph) * smoothstep(0, 0.3, f)) + u * w * 0.1 * Math.sin(f * 11 + ph)).addScaledVector(x, w * out * (0.25 + 1.6 * f) + u * w * lerp(0.42, 0.72, smoothstep(0, 0.25, f)));
        const cut = [0, 0.52, 0.62, 0.72, 0.82, 1], cols = 5;
        for (let i = 0; i < 5; i++) { const nr = i ? 3 : 14; k.cloth(i % 2 ? 'stripe' : 'wool', Array.from({ length: nr + 1 }, (_, a) => Array.from({ length: cols + 1 }, (_, b) => at(lerp(cut[i], cut[i + 1], a / nr), (b / cols) * 2 - 1))), { off: 0.006, thick: w * 0.16, even: 0, skin: () => sk }); }
        for (let i = 0; i < 6; i++) { const u = (i / 5) * 2 - 1; k.cord('stripe', [at(0.99, u * 0.92), at(1.06, u * 0.98), at(1.12, u * 1.06)], w * 0.075, sk, { cols: 5 }); }
      });
    },
  },
  {
    id: 'pterosaur-basket', label: 'Passenger basket', slot: 'back', about: 'Room for one, or for two who like each other. Hold on to your hat on the first step: there is only the one.',
    channels: { wicker: { kind: 'straw', color: '#d3a35a' }, dark: { kind: 'straw', color: '#8a5a2c' }, strap: { kind: 'leather', color: '#5b3526' }, metal: { kind: 'metal', color: '#c9a04c' }, pad: { kind: 'cloth', color: '#3f6f86' }, cushion: { kind: 'cloth', color: '#c8483a' }, sack: { kind: 'cloth', color: '#d9c49a' }, rope: { kind: 'cloth', color: '#efe0bd' } },
    build(k) {
      const g = GEO.get(k.skel)!, a = k.need('saddle'), sk = k.on('Body'), S = 0.085 * lerp(1, g.w, 0.7) * lerp(1, k.b('trunk'), 0.5), T = k.b('trunk'), axis = V(0, Math.sin(g.tau * D), Math.cos(g.tau * D)), c = (q: number): V3 => [0, ...g.tr(q * T, 0)];
      // it leans a little ahead of the back: level enough on foot, level enough in the air
      const lean = 0.3 * g.tau * D, up = a.up.clone().applyAxisAngle(X, lean), m = stand(a.at.clone().addScaledVector(a.up, S * 0.2), up, axis, S);
      k.cover('pad', [c(-0.085), c(-0.03), c(0.03), c(0.085)], { reach: 0.092 * g.w, hang: false, off: 0.004, thick: 0.007, hem: 'strap' });
      for (const q of [-0.052, 0.05]) { const st = k.strap('strap', c(q), axis, { wide: 0.02, thick: 0.0045, off: 0.0125 }), b = st[Math.round(st.length * 0.19)]; buckle(k, 'metal', b.p, b.n, st[Math.round(st.length * 0.19) + 1].p.clone().sub(b.p), 0.0105, k.trunkAt(b.p)); }
      // two bolsters it stands on, the floor, and the weave: stakes, and between them withies in and out
      for (const s of [1, -1]) wire(k, 'strap', m, [[0.44 * s, -0.12, -0.8], [0.48 * s, -0.1, 0], [0.44 * s, -0.12, 0.8]], 0.13 * S, sk, { cols: 9 });
      const N = 28, H = 0.98, side = (q: number, h: number, o = 0): V3 => { const e = 2.7, cq = Math.cos(q), sq = Math.sin(q), r = Math.pow(Math.pow(Math.abs(cq), e) + Math.pow(Math.abs(sq), e), -1 / e), wd = 0.94 + 0.16 * h - 0.05 * Math.sin(Math.PI * h) + o; return [cq * r * 0.76 * wd, h * H * (1 + 0.1 * Math.pow(Math.abs(sq * r), 4)), sq * r * 0.98 * wd]; };
      round(k, 'dark', m, [[0.02, 0.0], [0.6, 0.0], [0.99, 0.02], [0.99, 0.09], [0.6, 0.1], [0.02, 0.1]], sk, { cols: 36, warp: (p) => { const r = Math.hypot(p.x, p.z) || 1, q = side(Math.atan2(p.z, p.x), 0); p.set(q[0] * r, p.y, q[2] * r); } });
      const skin2 = (inside: number) => { const R = 5, C = 48, P = new Float32Array((R + 1) * C * 3), Q = new Float32Array(P.length); for (let i = 0; i <= R; i++) for (let j = 0; j < C; j++) { const q = (j / C) * TAU, p = V(...side(q, i / R, inside ? -0.05 : 0)).applyMatrix4(m), n = V(Math.cos(q), 0, Math.sin(q)).transformDirection(m).multiplyScalar(inside ? -1 : 1), w = (i * C + j) * 3; P.set([p.x, p.y, p.z], w); Q.set([n.x, n.y, n.z], w); } addGrid(k.sink('dark'), R + 1, C, P, () => sk, { closed: true, hint: Q }); };
      skin2(0);
      skin2(1);
      const rows = 7;
      for (let i = 0; i < rows; i++) wire(k, i === 3 ? 'dark' : 'wicker', m, Array.from({ length: N * 2 }, (_, j) => side((j / (N * 2)) * TAU, (i + 0.65) / (rows + 0.3), 0.018 + 0.028 * Math.cos(j * Math.PI * 0.5 + i * Math.PI))), 0.062 * S, sk, { closed: true, n: N * 3, cols: 5 });
      for (const h of [1, 1.05]) wire(k, 'wicker', m, Array.from({ length: 40 }, (_, j) => { const q = (j / 40) * TAU, p = side(q, 1, 0.0 + 0.045 * Math.cos(j * 2.2 + h * 30)); p[1] += 0.045 * Math.sin(j * 2.2 + h * 30); return p; }), 0.075 * S, sk, { closed: true, n: 120, cols: 6 });
      // a cushion to sit on
      k.bead('cushion', V(0, 0.3, -0.1).applyMatrix4(m), [0.58 * S, 0.22 * S, 0.68 * S], sk, { rows: 10, cols: 20, turn: [0, 0, 0] });
      k.bead('metal', V(0, 0.52, -0.1).applyMatrix4(m), 0.055 * S, sk, { rows: 5, cols: 8 });
      // sacks of sand over the side, each on its rope
      k.sides((s) => { for (const [z, l] of [[0.5, 0.52], [-0.42, 0.62]]) { const q0 = side(Math.atan2(z / 0.98, 0.76), 1, 0.05), x = Math.abs(q0[0]) * s, P = (dx: number, y: number): V3 => [x + dx * s, y, z]; wire(k, 'rope', m, [P(-0.12, 0.98), P(0.0, 1.1), P(0.07, 0.95), P(0.1, l + 0.18)], 0.026 * S, sk, { cols: 6 }); round(k, 'sack', m.clone().multiply(new Matrix4().makeTranslation(...P(0.12, l - 0.2))), [[0.01, -0.13], [0.1, -0.12], [0.155, -0.04], [0.15, 0.1], [0.1, 0.24], [0.045, 0.3], [0.05, 0.34], [0.085, 0.4], [0.02, 0.4]], sk, { cols: 14 }); wire(k, 'rope', m, Array.from({ length: 10 }, (_, i): V3 => { const w = (i / 10) * TAU, p = P(0.12, l + 0.11); return [p[0] + 0.052 * Math.cos(w), p[1], p[2] + 0.052 * Math.sin(w)]; }), 0.018 * S, sk, { closed: true, n: 14, cols: 5 }); } });
    },
  },
  {
    id: 'pterosaur-lamps', label: 'Navigation lights', slot: 'feet', about: 'Red to port, green to starboard. After dark it has right of way over nearly everything.',
    channels: { strap: { kind: 'leather', color: '#3b3733' }, case: { kind: 'metal', color: '#c7ccd0' }, port: { kind: 'glow', color: '#ff3a2e' }, starboard: { kind: 'glow', color: '#33e36a' } },
    build(k) {
      const g = GEO.get(k.skel)!, a = v3(k.j('LeftHand')), b = v3(k.j('LeftPaw')), d = b.clone().sub(a).normalize(), at = a.clone().lerp(b, 0.36), u = 0.0215 * lerp(0.82, 1, g.w) * lerp(1, k.b('arms'), 0.35), out = V(0.62, 0, 1).addScaledVector(d, -d.z).normalize();
      k.sides((s, side) => {
        const M = (p: Vector3) => p.clone().multiply(V(s, 1, 1)), sk = k.on(side + 'Hand'), of = k.only('LeftHand'), c = M(at), n = M(out), p = k.flesh.hit(c, n, 0.2) ?? c.clone().addScaledVector(n, u * 0.8);
        void of;
        for (const q of [-0.62, 0.62]) k.strap('strap', c.clone().addScaledVector(d, q * u), M(d), { wide: u * 0.42, thick: u * 0.14, of: k.only(side + 'Hand'), skin: () => sk, cols: 20 });
        const m = stand(p.addScaledVector(n, u * 0.02), n, V(0, 1, 0), u);
        round(k, 'case', m, [[0.02, -0.3], [0.86, -0.3], [0.96, -0.1], [0.96, 0.3], [0.8, 0.46], [0.86, 0.6], [0.74, 0.62], [0.66, 0.4]], sk, { cols: 22 });
        round(k, s > 0 ? 'port' : 'starboard', m, [[0.72, 0.45], [0.72, 0.7], [0.62, 0.98], [0.4, 1.16], [0.02, 1.22]], sk, { cols: 18 });
        // a cage over the glass
        for (const w of [0, 90]) { const C = Math.cos(w * D), S = Math.sin(w * D); wire(k, 'case', m, [[0.82 * C, 0.55, 0.82 * S], [0.76 * C, 0.95, 0.76 * S], [0.42 * C, 1.26, 0.42 * S], [-0.42 * C, 1.26, -0.42 * S], [-0.76 * C, 0.95, -0.76 * S], [-0.82 * C, 0.55, -0.82 * S]], 0.055 * u, sk, { cols: 5 }); }
      });
    },
  },
  {
    id: 'pterosaur-windsock', label: 'Windsock', slot: 'tail', about: 'Orange and white, on a hoop. If it hangs down there is no wind, if it stands out there is, if it is gone there was.',
    channels: { cloth: { kind: 'cloth', color: '#ee6a26' }, white: { kind: 'cloth', color: '#f6efe0' }, hoop: { kind: 'metal', color: '#b9bfc4' }, strap: { kind: 'leather', color: '#4a3a30' }, rope: { kind: 'cloth', color: '#e9dfc6' } },
    build(k) {
      const g = GEO.get(k.skel)!, t = k.skel.roles.tail, a = v3(k.j(t[t.length - 2])), b = v3(k.j(t[t.length - 1])), d = b.clone().sub(a).normalize(), end = b.clone().addScaledVector(d, b.distanceTo(a)), sk = k.on(t[t.length - 1]), u = 0.036 * lerp(0.9, 1.1, g.w - 0.5), far = g.vane ? 0.75 * g.vane : 0;
      const w = k.tail(g.vane ? 0.55 : 0.62), q = k.strap('strap', w.p, w.d, { wide: u * 0.45, thick: u * 0.13, of: w.of, tube: w.tube, skin: () => sk, cols: 18 });
      const m = stand(end.clone().addScaledVector(d, u * 0.75 + far), d, Y, u), sag = (p: Vector3) => { const f = Math.max(0, p.y) / 6; p.z -= 1.5 * f * f; p.x += 0.34 * Math.sin(f * 6.5) * f; };
      const R = (y: number) => lerp(1.02, 0.5, Math.pow(y / 6, 0.8)) * (1 + 0.06 * Math.sin(y * 2.4)), L = [0, 1.2, 2.4, 3.6, 4.8, 6];
      for (let i = 0; i < 5; i++) { const n = 5, rows: [number, number][] = []; for (let j = 0; j <= n; j++) { const y = lerp(L[i], L[i + 1], j / n); rows.push([R(y), y]); } for (let j = n; j >= 0; j--) { const y = lerp(L[i], L[i + 1], j / n); rows.push([R(y) - 0.06, y]); } round(k, i % 2 ? 'white' : 'cloth', m, rows, sk, { cols: 24, warp: sag }); }
      wire(k, 'hoop', m, Array.from({ length: 16 }, (_, i): V3 => [1.04 * Math.cos((i / 16) * TAU), 0, 1.04 * Math.sin((i / 16) * TAU)]), 0.065 * u, sk, { closed: true, n: 36, cols: 7 });
      for (let i = 0; i < 4; i++) { const f = ((i + 0.5) / 4) * TAU, h = V(1.04 * Math.cos(f), 0, 1.04 * Math.sin(f)).applyMatrix4(m), o = q[Math.round(((i + 0.5) / 4) * q.length) % q.length].p, near = q.reduce((e, r) => (r.p.distanceTo(h) < e.distanceTo(h) ? r.p : e), o); k.cord('rope', [near, near.clone().lerp(h, 0.5), h], u * 0.04, sk, { cols: 5 }); }
    },
  },
];

// ---- the species ----------------------------------------------------------------------------------------------------------------------------------------------------------------
registerSpecies({
  id: ID, label: 'Flying reptile', about: 'Skin and one long finger, and it flies. On the ground it walks on its folded wings, and takes off by vaulting over them.', group: 'old', plan: 'quadruped', scale: 1.9,
  sliders: {
    bulk: { label: 'Build', min: 0.75, max: 1.4 }, trunk: { label: 'Body length', min: 0.85, max: 1.25 }, neck: { label: 'Neck length', min: 0.5, max: 2.4 }, rise: { label: 'Neck held up', min: 0, max: 1.3, def: 0.8 }, nape: { label: 'Neck thickness', min: 0.8, max: 1.5 },
    arms: { label: 'Arms', min: 0.7, max: 1.6 }, legs: { label: 'Hind legs', min: 0.7, max: 1.6 }, wing: { label: 'Wing finger', min: 0.55, max: 1.35 }, chord: { label: 'Wing depth', min: 0.65, max: 1.35 }, scallop: { label: 'Edge of the wing', min: 0, max: 2 },
    head: { label: 'Head', min: 0.7, max: 1.6 }, beak: { label: 'Bill length', min: 0.6, max: 1.5 }, depth: { label: 'Bill depth', min: 0.75, max: 1.4 }, teeth: { label: 'Teeth', min: 0.4, max: 1.6 }, crest: { label: 'Crest', min: 0.4, max: 1.4 }, eyes: { label: 'Eyes', min: 0.7, max: 1.7 }, grim: { label: 'Grim', min: 0.4, max: 1.8 },
    tail: { label: 'Tail', min: 0.6, max: 1.3 }, vane: { label: 'Tail vane', min: 0.5, max: 1.5 }, fuzz: { label: 'Fuzz', min: 0, max: 2 },
  },
  options: { bill: { label: 'Bill', values: Object.keys(BILLS) }, crest: { label: 'Crest', values: ['none', 'long', 'sail', 'knob'] }, tail: { label: 'Tail', values: ['stub', 'vane'] } },
  patterns: ['plain', 'banded', 'spotted', 'eyed', 'tipped'],
  colors: { coat: '#b98a55', back: '#7a4f34', belly: '#f0dfb8', mark: '#5d3626', mask: '#4a2c26', finger: '#8a5c46', skinLight: '#b88465', beak: '#e6b04e', beakTip: '#8d3f2a', pouch: '#e08a5a', crest: '#d8492e', crestMark: '#f3c65a', wing: '#a65f45', web: '#d58f5e', wingMark: '#6a3329', wingInk: '#5a2d27', light: '#f3cf9a', ink: '#2c1a18', eyes: '#f0c23a', mouth: '#b8404a', bristle: '#f3e4c4', claws: '#3a2a26' },
  breeds: {
    longcrest: { label: 'Long-crest', about: 'A blade of a head: as much crest behind as bill before. It steers with the one and fishes with the other.', options: { bill: 'spear', crest: 'long' } },
    vanetail: { label: 'Vane-tail', about: 'Teeth like a rake and a rudder on a stick. It has been gone since before the salt was dry on you.', size: 0.42, manner: { tempo: 0.78 }, gaits: { bound: { time: 0.64, lift: [0.2, 0.19], flex: [40, 26] } }, body: { bulk: 0.92, arms: 0.74, legs: 0.82, neck: 0.62, rise: 0.35, head: 1.12, wing: 1.12, chord: 0.86, tail: 1.1, eyes: 1.2, fuzz: 0.9, grim: 1.2 }, options: { bill: 'fangs', crest: 'none', tail: 'vane' }, pattern: 'banded', colors: { coat: '#4f7f86', back: '#28505c', belly: '#e9e3cb', mark: '#1f3d49', mask: '#1d3542', finger: '#3d5c62', skinLight: '#6c9294', beak: '#f0a23c', beakTip: '#7c2f2a', pouch: '#e07b4a', crest: '#ef7b2e', crestMark: '#273c4a', wing: '#4b7079', web: '#8bb0a8', wingMark: '#27454f', wingInk: '#20363f', light: '#d5e6d2', eyes: '#f4d04a' } },
    tower: { label: 'Sky tower', about: 'As tall as a giraffe and as light as a piano stool. It walks through a herd and picks out the one it likes.', size: 1.8, body: { bulk: 1.02, arms: 1.5, legs: 1.52, neck: 2.1, rise: 1.12, nape: 1.05, head: 1.42, beak: 1.12, depth: 1.05, crest: 0.9, wing: 0.92, chord: 0.72, eyes: 0.78, fuzz: 0.8, grim: 1.5 }, options: { bill: 'stork', crest: 'knob' }, pattern: 'tipped', colors: { coat: '#d9cdb6', back: '#8f8a80', belly: '#f6efde', mark: '#c4553a', mask: '#c4553a', finger: '#77706a', skinLight: '#a09890', beak: '#e8c65a', beakTip: '#5b4a3a', pouch: '#e2703f', crest: '#e0502f', crestMark: '#8c2a22', wing: '#8d857c', web: '#c3b7a2', wingMark: '#4c4a4c', wingInk: '#4a4442', light: '#efe6d2', eyes: '#f7a531' } },
    sailcrest: { label: 'Sail-crest', about: 'It put up a sail and waited for the ladies. On windy days it is somewhere else.', size: 0.85, body: { bulk: 0.98, arms: 1.0, legs: 1.0, neck: 0.95, rise: 0.75, head: 1.08, crest: 1.05, wing: 0.95, chord: 1.05, eyes: 1.08, grim: 0.7 }, options: { bill: 'hook', crest: 'sail' }, pattern: 'eyed', colors: { coat: '#6d5a94', back: '#40356a', belly: '#efe0d8', mark: '#2f2850', mask: '#2c2752', finger: '#584a74', skinLight: '#8d7cab', beak: '#f2b84b', beakTip: '#3b2f55', pouch: '#ef7f6a', crest: '#f08a3c', crestMark: '#2fa3a0', wing: '#5d4b86', web: '#a886b4', wingMark: '#2fa3a0', wingInk: '#352b5a', light: '#e2c8d8', eyes: '#ffcf4a' } },
    combtooth: { label: 'Comb-tooth', about: 'Three hundred bristles, all below. It walks about in warm water with its mouth open and calls that work.', size: 0.62, body: { bulk: 0.92, arms: 1.02, legs: 1.06, neck: 1.35, rise: 0.9, nape: 0.92, head: 1.0, beak: 1.1, wing: 0.9, chord: 0.95, eyes: 0.95, fuzz: 0.85, grim: 0.5 }, options: { bill: 'comb', crest: 'none' }, pattern: 'tipped', colors: { coat: '#f0a39a', back: '#e07a78', belly: '#fde3d6', mark: '#d8565c', mask: '#b5404c', finger: '#a85a62', skinLight: '#d28a8a', beak: '#efd3b0', beakTip: '#33262b', pouch: '#e8837a', wing: '#e58b84', web: '#f9c3b2', wingMark: '#3a2a30', wingInk: '#8a3f48', light: '#ffe2d2', eyes: '#f6e05a' } },
    fuzzface: { label: 'Fuzz-face', about: 'All mouth, eyes and fluff. It comes out at dusk, eats what buzzes, and is back in bed before the owls are up.', size: 0.24, manner: { tempo: 0.66 }, gaits: { bound: { time: 0.64, lift: [0.2, 0.19], flex: [40, 26] } }, body: { bulk: 1.12, trunk: 0.92, arms: 0.74, legs: 0.82, neck: 0.5, rise: 0.55, nape: 1.3, head: 1.5, eyes: 1.65, wing: 1.0, chord: 1.12, tail: 0.8, fuzz: 1.9, grim: 0.4 }, options: { bill: 'blunt', crest: 'none' }, pattern: 'spotted', colors: { coat: '#a47a52', back: '#6d4c34', belly: '#ecd3a4', mark: '#50341f', mask: '#5a3b28', finger: '#6b4a38', skinLight: '#94705a', beak: '#7c5a44', beakTip: '#4a3226', pouch: '#e9b98a', wing: '#7f5b45', web: '#bd9270', wingMark: '#4b3227', wingInk: '#46302a', light: '#e6c79a', eyes: '#ff9d2e' } },
    keelbill: { label: 'Keel-bill', about: 'A keel above and a keel below: it ploughs the sea at full speed and does not even slow down for lunch.', size: 1.25, body: { bulk: 0.98, arms: 0.95, legs: 0.82, neck: 0.95, rise: 0.6, head: 1.2, beak: 1.05, wing: 1.28, chord: 0.8, eyes: 0.95, fuzz: 0.7, grim: 1.6 }, options: { bill: 'keel', crest: 'none' }, pattern: 'tipped', colors: { crest: '#f2c14a', crestMark: '#23262c', coat: '#e8e9e4', back: '#39424c', belly: '#ffffff', mark: '#2b323b', mask: '#22282f', finger: '#4d5560', skinLight: '#7c8790', beak: '#e4572e', beakTip: '#23262c', pouch: '#f0a04a', wing: '#5c6873', web: '#a9b4b8', wingMark: '#22282f', wingInk: '#2b323b', light: '#f4f6f2', eyes: '#f3d23c' } },
    hatchling: { label: 'Hatchling', about: 'An hour old and it can already fly. Landing is on Thursday.', size: 0.24, manner: { tempo: 0.68 }, gaits: { bound: { time: 0.64, lift: [0.2, 0.19], flex: [40, 26] } }, body: { bulk: 1.08, trunk: 0.9, arms: 0.8, legs: 0.86, neck: 0.62, rise: 0.8, nape: 1.15, head: 1.5, beak: 0.62, depth: 1.12, crest: 0.55, eyes: 1.6, wing: 0.72, chord: 1.0, scallop: 0.6, fuzz: 1.6, grim: 0.4 }, options: { bill: 'spear', crest: 'knob' }, pattern: 'spotted', colors: { coat: '#d9b27a', back: '#a8794c', belly: '#fbeccb', mark: '#8a5c38', mask: '#a06a45', finger: '#a97a5c', skinLight: '#cfa284', beak: '#f3c878', beakTip: '#c2744a', pouch: '#f0a77a', crest: '#ef8a5a', crestMark: '#f7d38a', wing: '#c48a68', web: '#e8b98e', wingMark: '#94593f', wingInk: '#8a5a45', light: '#ffe6c2', eyes: '#5a3a1c' } },
  },
  skeleton, jawOpen: 0, lidShut: 80, flesh, paint, parts,
  fur: { len: 0.032, gap: 0.0105, much: 0.36, dark: 0.32, light: 0.2 },
  channels: { claw: { kind: 'leather', color: 'claws' }, tooth: { kind: 'plastic', color: '#fbf3dc', ink: false }, nostril: { kind: 'rubber', color: '#2c1a18' }, fish: { kind: 'metal', color: '#9fc3cf' }, fishFin: { kind: 'skin', color: '#5f8ea3' }, fishEye: { kind: 'eye', color: '#141414' } },
  fine: (_x, y, z, k) => { const h = k.j('Head'); return Math.hypot(y - h[1], z - h[2]) < 0.09 * k.b('head') ? 1.6 : 1; },
  manner: { neck: 0, head: 0, tail: 0, tailRun: 6, wag: 4, wagRate: 0.5, graze: 58, tempo: 0.95 },
  gaits: { bound: { lift: [0.26, 0.24], flex: [52, 30] }, canter: { lift: [0.24, 0.22], flex: [56, 30] } },
  clips: own,
  bare: [],
  wear: WEAR,
});
