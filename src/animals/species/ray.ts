import { Matrix4, Vector3 } from 'three';
import { addGrid, sweep } from '../../core/builder';
import { Skin } from '../../core/bones';
import { clamp, hash, lerp, smoothstep, TAU } from '../../core/math';
import { box, cyl, lathe, sheet } from '../../core/prims';
import { chain, finFlesh, S, shift } from '../cetaceans';
import { clip, float, leap, plunge, SWIMMER } from '../clips/swimmer';
import type { TubeKey } from '../flesh';
import { curve, Kit } from '../kit';
import { cells, cloud, edge, noise, RGB, spots, strokes } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import type { V3 } from '../skel';
import { about, addFin, along, at3, blade, Fin, finBone, hoop, Hull, moveFin, Place, places, Station, stud, SwimJoints, SwimSkel, swimmer, SwimStyle, swimwear, undulate } from '../swimmers';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

/**
 * A ray is a plate with a body in the middle of it. The plate is one flat tube of flesh from tip to tip, and under it lie
 * three chains of three bones on each side (`WingA` in front, `WingC` behind), so that a beat can travel out along it and
 * back over it: `wings` does both, and every one of the plan's clips has it laid over what the body does (`winged`).
 */
interface Beat {
  /** Degrees a joint; how much of a round lies on the wing from its front to its back, and from its root to its tip. */
  much: number;
  turns: number;
  lag: number;
  /** How much of it the root does (the rest is done further out). */
  root: number;
  /** How far the wings are held up, at the root and further out. */
  lift: number;
  curl: number;
}
interface Build {
  st: Station[];
  head: number;
  chest: number;
  back: number;
  /** Where the tail begins, how many bones it has. */
  tail: [number, number];
  /** Half the span; its front and back edge at six places from the middle to the tip (z), and half its thickness there. */
  span: number;
  lead: number[];
  trail: number[];
  thick: number[];
  /** How the plate is bent: y at the tip. */
  tip?: number;
  eye: { z: number; round: number; r: number; dir: V3; lid: number; out?: number };
  /** The mouth: under the head, or (`front`) between the horns: z, half its width. */
  mouth: { z: number; w: number; front?: boolean };
  horns?: boolean;
  saw?: [number, number];
  dorsals: [number, number][];
  tailFin?: boolean;
  sting?: number;
  gills: [number, number];
  beat: Partial<Beat>;
  style?: Partial<SwimStyle>;
}
const BEAT: Beat = { much: 13, turns: 0.85, lag: 0.09, root: 0.55, lift: 0, curl: 0 };
const BUILDS: Record<string, Build> = {
  // wide as a barn door, with paddles that feed it
  manta: {
    st: [S(0.305, 0.08, 0.034, 0.029), S(0.265, 0.103, 0.043, 0.034), S(0.17, 0.118, 0.06, 0.045), S(0.03, 0.112, 0.074, 0.054), S(-0.11, 0.076, 0.056, 0.042), S(-0.21, 0.034, 0.028, 0.024), S(-0.29, 0.0135, 0.013), S(-0.5, 0.01, 0.01), S(-0.78, 0.0072, 0.0072)],
    head: 0.17, chest: 0.085, back: -0.08, tail: [-0.2, 5], span: 0.66, lead: [0.235, 0.205, 0.11, 0.0, -0.105, -0.205], trail: [-0.235, -0.2, -0.105, -0.085, -0.14, -0.225], thick: [0.05, 0.037, 0.026, 0.0185, 0.0135, 0.0095], tip: -0.03,
    eye: { z: 0.232, round: 4, r: 0.0195, dir: [1, 0.05, 0.3], lid: 14 }, mouth: { z: 0.292, w: 0.082, front: true }, horns: true, dorsals: [[-0.185, 0.6]], gills: [0.15, 0.045], beat: { much: 19, turns: 0.16, lag: 0.13, root: 0.8 },
  },
  // the one that is trodden on
  kite: {
    st: [S(0.33, 0.02, 0.014, 0.013), S(0.285, 0.05, 0.028, 0.022), S(0.2, 0.086, 0.055, 0.034), S(0.1, 0.1, 0.078, 0.043), S(-0.04, 0.094, 0.07, 0.044), S(-0.17, 0.056, 0.043, 0.032), S(-0.26, 0.026, 0.024, 0.02), S(-0.36, 0.0155, 0.0155), S(-0.58, 0.0105, 0.0105), S(-0.86, 0.0072, 0.0072)],
    head: 0.14, chest: 0.065, back: -0.08, tail: [-0.22, 6], span: 0.44, lead: [0.29, 0.255, 0.18, 0.08, -0.025, -0.11], trail: [-0.265, -0.255, -0.24, -0.21, -0.17, -0.13], thick: [0.046, 0.037, 0.028, 0.02, 0.0145, 0.0095],
    eye: { z: 0.185, round: 46, r: 0.0225, dir: [0.85, 0.36, 0.5], lid: 16, out: 0.013 }, mouth: { z: 0.2, w: 0.036 }, dorsals: [], sting: 0.3, gills: [0.12, 0.02], beat: { root: 0.45 },
  },
  round: {
    st: [S(0.29, 0.03, 0.016, 0.014), S(0.24, 0.06, 0.034, 0.026), S(0.16, 0.088, 0.062, 0.036), S(0.06, 0.1, 0.078, 0.044), S(-0.07, 0.092, 0.068, 0.044), S(-0.2, 0.054, 0.042, 0.032), S(-0.29, 0.03, 0.028, 0.024), S(-0.42, 0.019, 0.019), S(-0.58, 0.0125, 0.014), S(-0.74, 0.0075, 0.0085)],
    head: 0.11, chest: 0.045, back: -0.09, tail: [-0.25, 5], span: 0.335, lead: [0.29, 0.282, 0.245, 0.18, 0.085, -0.035], trail: [-0.29, -0.285, -0.26, -0.215, -0.145, -0.055], thick: [0.046, 0.039, 0.031, 0.023, 0.016, 0.01],
    eye: { z: 0.145, round: 48, r: 0.026, dir: [0.82, 0.38, 0.5], lid: 12, out: 0.015 }, mouth: { z: 0.17, w: 0.032 }, dorsals: [], sting: 0.42, gills: [0.1, 0.01], beat: { much: 12, turns: 1.2, root: 0.3 },
  },
  // a bird's wings and a duck's bill
  eagle: {
    st: [S(0.44, 0.03, 0.01, 0.012, -0.016), S(0.4, 0.046, 0.018, 0.02, -0.014), S(0.33, 0.058, 0.044, 0.036, -0.004), S(0.24, 0.08, 0.066, 0.05), S(0.1, 0.104, 0.084, 0.06), S(-0.05, 0.088, 0.066, 0.05), S(-0.16, 0.045, 0.036, 0.03), S(-0.24, 0.0165, 0.016), S(-0.5, 0.0095, 0.0095), S(-0.98, 0.0068, 0.0068)],
    head: 0.215, chest: 0.11, back: -0.06, tail: [-0.18, 7], span: 0.62, lead: [0.235, 0.17, 0.08, -0.025, -0.135, -0.24], trail: [-0.2, -0.165, -0.11, -0.095, -0.16, -0.262], thick: [0.052, 0.04, 0.028, 0.0195, 0.0135, 0.0095], tip: 0.02,
    eye: { z: 0.312, round: 14, r: 0.0205, dir: [1, 0.1, 0.4], lid: 14 }, mouth: { z: 0.32, w: 0.034 }, dorsals: [[-0.175, 0.45]], sting: 0.12, gills: [0.19, 0.09], beat: { much: 20, turns: 0.12, lag: 0.14, root: 0.85 },
  },
  // a hot-water bottle with a grudge
  plate: {
    st: [S(0.235, 0.1, 0.026, 0.022), S(0.17, 0.13, 0.044, 0.034), S(0.03, 0.128, 0.062, 0.044), S(-0.11, 0.1, 0.058, 0.044), S(-0.22, 0.07, 0.052, 0.042), S(-0.34, 0.048, 0.043, 0.036), S(-0.45, 0.028, 0.03, 0.026), S(-0.49, 0.022, 0.022)],
    head: 0.1, chest: 0.035, back: -0.09, tail: [-0.2, 3], span: 0.305, lead: [0.262, 0.265, 0.25, 0.205, 0.125, 0.0], trail: [-0.215, -0.215, -0.205, -0.175, -0.115, -0.035], thick: [0.055, 0.05, 0.044, 0.036, 0.026, 0.015],
    eye: { z: 0.16, round: 62, r: 0.0145, dir: [0.75, 0.45, 0.55], lid: 24, out: 0.012 }, mouth: { z: 0.165, w: 0.034 }, dorsals: [[-0.27, 1.15], [-0.375, 0.95]], tailFin: true, gills: [0.09, 0.0], beat: { much: 6, turns: 0.8, root: 0.3 }, style: { axis: 'side', much: 0.09, from: 0.42, bank: 12 },
  },
  // half a shark, with a tool in front
  saw: {
    st: [S(0.21, 0.052, 0.024, 0.022), S(0.16, 0.078, 0.042, 0.034), S(0.06, 0.094, 0.066, 0.046), S(-0.08, 0.086, 0.076, 0.05), S(-0.23, 0.057, 0.06, 0.042), S(-0.38, 0.033, 0.042, 0.032), S(-0.52, 0.018, 0.026, 0.022), S(-0.56, 0.0155, 0.02, 0.018)],
    head: 0.1, chest: 0.03, back: -0.1, tail: [-0.21, 4], span: 0.27, lead: [0.2, 0.155, 0.08, 0.005, -0.05, -0.095], trail: [-0.13, -0.135, -0.135, -0.13, -0.125, -0.12], thick: [0.042, 0.034, 0.026, 0.019, 0.014, 0.0095],
    eye: { z: 0.135, round: 40, r: 0.0175, dir: [0.9, 0.3, 0.4], lid: 16, out: 0.009 }, mouth: { z: 0.13, w: 0.034 }, saw: [0.34, 0.03], dorsals: [[-0.13, 1.7], [-0.36, 1.5]], tailFin: true, gills: [0.06, -0.02], beat: { much: 4, turns: 0.6, root: 0.4 }, style: { axis: 'side', much: 0.1, from: 0.34, bank: 14 },
  },
  shovel: {
    st: [S(0.365, 0.024, 0.0115, 0.0115), S(0.31, 0.058, 0.019, 0.017), S(0.22, 0.094, 0.036, 0.03), S(0.08, 0.1, 0.063, 0.043), S(-0.07, 0.084, 0.066, 0.045), S(-0.23, 0.053, 0.054, 0.04), S(-0.39, 0.031, 0.04, 0.031), S(-0.53, 0.0175, 0.025, 0.021), S(-0.57, 0.015, 0.02, 0.018)],
    head: 0.13, chest: 0.05, back: -0.1, tail: [-0.21, 4], span: 0.245, lead: [0.235, 0.205, 0.14, 0.055, -0.02, -0.08], trail: [-0.13, -0.135, -0.135, -0.13, -0.12, -0.105], thick: [0.04, 0.033, 0.026, 0.02, 0.0145, 0.0095],
    eye: { z: 0.165, round: 46, r: 0.0185, dir: [0.87, 0.34, 0.45], lid: 14, out: 0.011 }, mouth: { z: 0.17, w: 0.032 }, dorsals: [[-0.2, 1.35], [-0.375, 1.25]], tailFin: true, gills: [0.09, 0.0], beat: { much: 5, turns: 0.7, root: 0.4 }, style: { axis: 'side', much: 0.1, from: 0.34, bank: 14 },
  },
  // all wing
  leaf: {
    st: [S(0.2, 0.022, 0.014, 0.012), S(0.165, 0.05, 0.028, 0.022), S(0.09, 0.08, 0.052, 0.034), S(-0.01, 0.084, 0.058, 0.037), S(-0.11, 0.05, 0.036, 0.027), S(-0.18, 0.021, 0.02, 0.017), S(-0.25, 0.012, 0.012), S(-0.42, 0.0078, 0.0078)],
    head: 0.075, chest: 0.03, back: -0.05, tail: [-0.15, 3], span: 0.66, lead: [0.198, 0.165, 0.105, 0.03, -0.055, -0.145], trail: [-0.165, -0.18, -0.185, -0.18, -0.175, -0.17], thick: [0.04, 0.031, 0.024, 0.0175, 0.013, 0.0095],
    eye: { z: 0.105, round: 46, r: 0.0195, dir: [0.85, 0.36, 0.48], lid: 14, out: 0.012 }, mouth: { z: 0.115, w: 0.03 }, dorsals: [], sting: 0.25, gills: [0.06, -0.01], beat: { much: 16, turns: 0.35, lag: 0.12, root: 0.6 },
  },
};
const between = (a: number[], v: number): number => { const q = clamp(v, 0, 1) * 5, i = Math.min(4, Math.floor(q)), u = q - i, m = (j: number) => (j <= 0 ? a[1] - a[0] : j >= 5 ? a[5] - a[4] : (a[j + 1] - a[j - 1]) / 2), u2 = u * u, u3 = u2 * u; return (2 * u3 - 3 * u2 + 1) * a[i] + (u3 - 2 * u2 + u) * (i ? m(i) : 0) + (-2 * u3 + 3 * u2) * a[i + 1] + (u3 - u2) * m(i + 1); };

interface Shape {
  b: Build;
  h: Hull;
  span: number;
  /** Where the plate's edges are, `v` 0 at its middle and 1 at its tip; how high its middle layer lies there. */
  lead: (v: number) => number;
  trail: (v: number) => number;
  thick: (v: number) => number;
  mid: (v: number) => number;
  /** How far out the first bones are. */
  root: number;
  eye: V3;
  er: number;
  /** (as near as the outline knows it; `flesh` finds where the skin really is) */
  mouth: V3;
  gills: V3[][];
  /** The line of the small mouth underneath, and of a nostril. */
  grin: V3[];
  nose: V3[];
  wide: number;
  fins: Fin[];
  wing: Fin;
  joints: SwimJoints;
  beat: Beat;
  snout: number;
}
const MADE = new WeakMap<Traits['body'], Shape>();
function shape(t: Traits): Shape {
  const had = MADE.get(t.body);
  if (had) return had;
  const b = BUILDS[t.options.build] ?? BUILDS.manta, B = (n: string) => t.body[n] ?? 1, bulk = B('bulk'), T = B('tail'), z0 = b.tail[0], Z = (z: number) => (z < z0 ? z0 + (z - z0) * T : z), W = b.span * B('span'), toon = 1 + 0.12 * t.toon;
  const h = new Hull(b.st.map((s) => ({ z: Z(s.z), y: (s.y ?? 0) * bulk, w: s.w * lerp(1, bulk, 0.5), up: s.up * bulk, down: (s.down ?? s.up) * bulk })));
  const er = b.eye.r * B('eyes') * toon, eye = h.on(b.eye.z, b.eye.round, (b.eye.out ?? 0.004) - er * 0.2), lead = (v: number) => between(b.lead, v), trail = (v: number) => between(b.trail, v), thick = (v: number) => between(b.thick, v) * lerp(1, bulk, 0.6), mid = (v: number) => (b.tip ?? 0) * v * v;
  const s: Shape = { b, h, span: W, lead, trail, thick, mid, root: h.at(0).w * 0.72, eye, er, mouth: [0, 0, b.mouth.z], gills: [], grin: [], nose: [], wide: b.mouth.w, fins: [], wing: null!, joints: null!, beat: { ...BEAT, ...b.beat }, snout: b.saw ? b.saw[0] * B('snout') : 0 };
  const m = h.at(b.mouth.z);
  s.mouth = b.mouth.front ? [0, m.y + 0.003, b.mouth.z] : [0, Math.min(m.y - m.down, -s.thick(0)) * 0.97, b.mouth.z];
  const line = (x: number): V3[] => { const v = x / W; return [0, 0.5, 1].map((f) => [x, mid(v), lerp(lead(v), trail(v), f)] as V3); };
  s.wing = { name: 'Wing', role: 'other', on: ['Chest', 'Body', 'Loin'], pair: true, chains: 3, joints: 3, lines: [0, 0.33, 0.66, 1].map((f) => line(lerp(s.root, W, f))) };
  s.fins.push(s.wing);
  if (b.horns) { const g = B('horns'), y = h.at(0.27).y; s.fins.push(blade('Horn', 'Head', 'other', [[0.086, y, 0.25], [0.104, y - 0.004, 0.25 + 0.062 * g], [0.094, y - 0.016, 0.25 + 0.125 * g], [0.068, y - 0.03, 0.25 + 0.165 * g]], [0.05, 0.062, 0.054, 0.026], { pair: true, joints: 3, ahead: [0, 1, 0] })); }
  // the pair behind the plate
  if (!b.horns && t.options.build !== 'leaf') { const z = trail(0) + 0.045, w = h.at(z).w, k = b.tailFin ? 1.3 : 1.45; s.fins.push(blade('Pelvic', 'Loin', 'belly', [[w * 0.5, h.at(z).y - 0.004, z], [w * 0.7 + 0.05 * k, h.at(z).y - 0.012, z - 0.03 * k], [w * 0.7 + 0.075 * k, h.at(z).y - 0.016, z - 0.062 * k]], [0.07 * k, 0.06 * k, 0.02], { pair: true, joints: 1 })); }
  b.dorsals.forEach(([z, g], i) => { const q = Z(z), y = h.top(q)[1], tall = 0.075 * g; s.fins.push(blade(i ? 'Dorsal2nd' : 'Dorsal', near(b, Z, q), 'back', [[0, y - 0.018, q], [0, y + tall * 0.45, q - 0.02 * g], [0, y + tall, q - 0.05 * g]], [0.075 * g, 0.052 * g, 0.016], { joints: 1 })); });
  if (b.tailFin) {
    const e = h.at(h.end), up = b.saw ? 1.25 : 1;
    s.fins.push(blade('TailUp', `Tail${b.tail[1]}`, 'tail', [[0, e.y, h.end + 0.02], [0, e.y + 0.06 * up, h.end - 0.03], [0, e.y + 0.125 * up, h.end - 0.085 * up]], [0.06, 0.066, 0.018], { joints: 2 }), blade('TailLow', `Tail${b.tail[1]}`, 'tail', [[0, e.y, h.end + 0.015], [0, e.y - 0.04, h.end - 0.022], [0, e.y - 0.08, h.end - 0.05]], [0.055, 0.056, 0.016], { joints: 2 }));
  }
  s.joints = { hull: h, head: b.head, chest: [b.chest], back: [b.back], tail: Array.from({ length: b.tail[1] }, (_, i) => lerp(z0, h.end, i / b.tail[1])), jaw: [s.mouth[1], b.mouth.z - (b.mouth.front ? 0.075 : 0.045)], eye, style: { axis: 'up', much: 0.022, from: 0.42, head: 0.06, arms: 0, soft: 0.35, bank: 27, gape: 0, ...b.style } };
  MADE.set(t.body, s);
  return s;
}
const near = (b: Build, Z: (z: number) => number, q: number): string => { const n = b.tail[1], end = Z(b.st[b.st.length - 1].z), i = Math.floor(((b.tail[0] - q) / (b.tail[0] - end)) * n); return i < 0 ? 'Loin' : `Tail${Math.min(n, i + 1)}`; };
/** Where a point of the plate lies: `f` 0 at its front edge and 1 behind, `v` 0 at the first bones and 1 at the tip. */
function onWing(s: Shape, x: number, z: number): { f: number; v: number } {
  const a = Math.abs(x) / s.span, l = s.lead(a), t = s.trail(a);
  return { f: clamp((l - z) / Math.max(1e-4, l - t), 0, 1), v: clamp((Math.abs(x) - s.root) / (s.span - s.root), 0, 1) };
}

// ---- movement ---------------------------------------------------------------------------------------------------------------------------------
const Z1 = new Vector3(0, 0, 1), X1 = new Vector3(1, 0, 0);
/** One beat of the wings, `at` in rounds: out along them and back over them. `much` times as wide as this one's, held up by `lift` (at the root) and `curl` (further out) degrees more; `twist` turns the front edge down. */
function wings(p: APose, at: number, o: { much?: number; lift?: number; curl?: number; twist?: number; turns?: number; lag?: number; feather?: number } = {}, side?: 'L' | 'R'): void {
  const sk = p.skel as SwimSkel, w = sk.fins.find((f) => f.name === 'Wing')!, b = (sk as SwimSkel & { beat: Beat }).beat, m = (o.much ?? 1) * b.much, turns = o.turns ?? b.turns, lag = o.lag ?? b.lag, lift = (o.lift ?? 0) + b.lift, curl = (o.curl ?? 0) + b.curl;
  for (const [n, g] of [['Left', 1], ['Right', -1]] as const) {
    if (side && (side === 'L') !== (g > 0)) continue;
    for (let c = 0; c < 3; c++) for (let j = 0; j < 3; j++) {
      const q = at - (turns * c) / 3 - lag * j * 1.6, deg = m * (j ? 1 : b.root) * wave(q) + (j ? curl / 2 : lift);
      about(p, n + finBone(w, c, j), Z1, g * deg);
      // (going down it cuts in with its front edge, going up with its back one)
      if (j) about(p, n + finBone(w, c, j), X1, (o.twist ?? 0) / 2 - (o.feather ?? 0.35) * m * wave(q + 0.25));
    }
  }
}
type Extra = (p: APose, t: number, u: number, a: ClipContext) => void;
const winged = (n: string, more: Extra): AnimalClip => { const c = SWIMMER[n]; return { ...c, fn: (p, t, u, a) => { c.fn(p, t, u, a); more(p, t, u, a); } }; };
/** The body goes up as the wings go down. */
const heave = (p: APose, at: number, much = 1): void => { const b = (p.skel as SwimSkel & { beat: Beat }).beat; p.y -= 0.0011 * b.much * b.root * much * wave(at - 0.06); };
/** The whip lifted over its back, `k` 0 to 1. */
const scorpion = (p: APose, k: number): void => { p.tail({ up: 38 * k, curl: 112 * k }); };
const CLIPS: Record<string, AnimalClip | null> = {
  Idle: winged('Idle', (p, _t, u) => { wings(p, u * 3, { much: 0.42 }); heave(p, u * 3, 0.42); p.tail({ sweep: 7 * wave(u + 0.2) }); }),
  LookAround: winged('LookAround', (p, _t, u) => { wings(p, u * 4, { much: 0.45 }); heave(p, u * 4, 0.45); }),
  Alert: winged('Alert', (p, _t, u) => { wings(p, u * 4, { much: 0.22, lift: 7, curl: 10 }); }),
  Swim: winged('Swim', (p, _t, u) => { wings(p, u); heave(p, u); }),
  SwimFast: winged('SwimFast', (p, _t, u) => { wings(p, u, { much: 1.4 }); heave(p, u, 1.4); }),
  Glide: winged('Glide', (p, _t, u) => { wings(p, u, { much: 0.16, lift: 5, curl: 9 + 4 * wave(u + 0.3) }); p.tail({ sweep: 6 * wave(u) }); }),
  SwimBack: winged('SwimBack', (p, _t, u) => { wings(p, -u, { much: 0.8, lift: 4, feather: -0.35 }); heave(p, -u, 0.8); }),
  TurnLeft: winged('TurnLeft', (p, _t, u) => { wings(p, u, { much: 0.35, curl: -9 }, 'L'); wings(p, u, { much: 1.1, lift: 4, curl: 8 }, 'R'); p.tail({ sweep: 16 }); }),
  TurnRight: winged('TurnRight', (p, _t, u) => { wings(p, u, { much: 0.35, curl: -9 }, 'R'); wings(p, u, { much: 1.1, lift: 4, curl: 8 }, 'L'); p.tail({ sweep: -16 }); }),
  Circle: winged('Circle', (p, _t, u) => { wings(p, u, { much: 0.45, curl: -7 }, 'L'); wings(p, u, { much: 1, lift: 3, curl: 7 }, 'R'); }),
  Dive: winged('Dive', (p, _t, u) => { wings(p, u, { much: 0.7, lift: 6 }); }),
  Rise: winged('Rise', (p, _t, u) => { wings(p, u, { much: 1.25 }); heave(p, u, 1.25); }),
  Dart: winged('Dart', (p, t) => { wings(p, t * 3 - 0.2, { much: 1.7 * hold(t, 0.1, 0.24, 0.6, 1.1), lift: 22 * hold(t, 0, 0.13, 0.16, 0.3) }); }),
  Leap: clip('Leap out of the water', 'move', 3.2, false, (p, t, _u, a) => {
    // straight up, two beats in the air as if it could stay there, and down flat with a bang
    const from = 1, l = leap(a, t, from, 0.75, 1.6), mid = (from + l.back) / 2, air = hold(t, from, from + 0.1, l.back - 0.05, l.back + 0.06), bang = hold(t, l.back - 0.02, l.back + 0.06, l.back + 0.12, l.back + 0.5);
    p.y += plunge(l, t, from, 0.3, 3.2);
    p.up += keys(t, [[0, 0], [0.4, -26], [from - 0.3, 20], [from, 66], [mid, 26], [l.back, -3], [l.back + 0.4, -14], [3.2, 0]]);
    p.roll += 7 * air * wave((t - from) * 0.9);
    wings(p, t * 1.9, { much: 1.5 * hold(t, 0.25, 0.5, from - 0.1, from + 0.05) + 1.7 * air + 0.8 * hold(t, l.back + 0.3, l.back + 0.6, 2.8, 3.2), lift: 24 * bang + 9 * air, curl: 26 * bang });
    p.tail({ curl: -24 * air + 20 * bang, sweep: 12 * air * wave(t * 1.3) });
    undulate(p, t * 1.9, { much: 0.7, stride: a.gaits.swimfast.stride });
    p.blink(bang);
  }, { marks: { out: 1 } }),
  Eat: winged('Eat', (p, t, u) => { wings(p, u * 5, { much: 0.5, curl: -9 * hold(t, 0.4, 0.7, 3.2, 3.7) }); }),
  Attack: clip('Slap with a wing', 'fight', 1.4, false, (p, t, _u, a) => {
    const w = hold(t, 0, 0.32, 0.36, 0.5), s = hold(t, 0.38, 0.5, 0.56, 1);
    p.roll += 28 * w - 34 * s;
    p.left += -12 * w + 16 * s;
    p.x += 0.1 * s;
    p.z += -0.04 * w + 0.12 * s;
    wings(p, 0, { much: 0, lift: 34 * w - 30 * s, curl: 44 * w - 52 * keys(t - 0.05, [[0.38, 0], [0.52, 1], [0.6, 0.9], [1, 0]]) }, 'L');
    wings(p, 0, { much: 0, lift: -10 * w + 12 * s, curl: 12 * s }, 'R');
    p.tail({ sweep: -22 * w + 30 * s });
    undulate(p, t * 2, { much: 0.8, stride: a.gaits.swim.stride });
    p.blink(0.5 * s);
  }, { marks: { hit: 0.52 } }),
  Threaten: clip('Raise its tail', 'fight', 3, true, (p, t, u, a) => {
    // nose down, back up, and the whip over its head: everybody knows what that means
    float(p, u, 0.6);
    p.up -= 13;
    scorpion(p, 0.92 + 0.05 * wave(u * 2));
    p.tail({ sweep: 16 * wave(u * 2 - 0.1) });
    wings(p, u * 4, { much: 0.4, lift: -8, curl: -12 });
    p.head({ up: 6 }).look(8 * wave(u), 4).blink(blinks(t, 2.1));
    void a;
  }),
  Sting: clip('Sting', 'fight', 1.7, false, (p, t, _u, a) => {
    // the tail comes over the back quicker than the eye, stands, and is drawn out again
    const w = hold(t, 0, 0.34, 0.4, 0.52), k = keys(t, [[0.4, 0], [0.54, 1.12], [0.62, 1], [0.9, 0.94], [1.6, 0]]), hit = hold(t, 0.5, 0.55, 0.6, 0.85);
    p.up += 9 * w - 24 * k;
    p.z += -0.05 * w + 0.07 * k;
    p.y += 0.03 * k;
    p.tail({ up: -14 * w + 44 * k, curl: -30 * w + 138 * k, sweep: 5 * wave(t * 9) * hit });
    wings(p, t * 1.4, { much: 0.5 * hold(t, 0.7, 1, 1.4, 1.7), lift: 15 * w - 14 * k, curl: 22 * w - 24 * k });
    undulate(p, t * 2, { much: 0.5, stride: a.gaits.swim.stride });
    p.blink(0.6 * hit);
  }, { marks: { sting: 0.55 } }),
  Hurt: winged('Hurt', (p, t) => { const k = keys(t, [[0, 0], [0.1, 1], [0.3, 0.6], [0.9, 0]]); wings(p, t * 3, { much: 0.7 * k, lift: 24 * k, curl: 40 * k }); p.tail({ curl: 40 * k }); }),
  Die: winged('Die', (p, t, _u) => { const k = ramp(t, 0.9, 2.4); wings(p, t * 2, { much: 1.1 * hold(t, 0.05, 0.2, 0.6, 1.4), lift: 9 * k, curl: 20 * k }); p.tail({ curl: 24 * k }); }),
  Dead: winged('Dead', (p, _t, u) => { wings(p, u, { much: 0.16, lift: 9, curl: 20 }); p.tail({ curl: 24 }); }),
  Sleep: clip('Sleep on the bottom', 'rest', 7, true, (p, _t, u) => {
    // flat as a rug; only the holes behind its eyes and the hem of it move
    wings(p, u * 2, { much: 0.1, lift: -5, curl: -7 });
    p.y += 0.004 * wave(u * 2);
    p.up += 1;
    p.tail({ sweep: 34, curl: -9 });
    p.jaw(2 + 2 * wave(u * 3)).blink(1);
  }),
  Call: clip('Clap its wings and click', 'voice', 2.6, false, (p, t, u, a) => {
    // three hard clicks nobody expected from it, each with a clap of both wings over its back
    const c = (at: number) => hold(t, at - 0.24, at - 0.02, at + 0.05, at + 0.36), k = c(0.6) + c(1.15) + c(1.75), up = Math.sin(Math.PI * u) ** 0.8;
    float(p, u, 0.5 * up);
    p.up += 13 * up;
    p.y += 0.03 * k;
    wings(p, 0, { much: 0, lift: 30 * k - 6 * up, curl: 58 * k - 8 * up });
    p.head({ up: 5 * k }).jaw(24 * k);
    p.tail({ curl: 16 * up - 14 * k, sweep: 8 * wave(t * 0.8) * up });
    undulate(p, t, { much: 0.5 * up, stride: a.gaits.swim.stride });
    p.blink(0.5 * k);
  }, { marks: { call: 0.58, call2: 1.13, call3: 1.73 } }),
  Happy: winged('Happy', (p, _t, u) => { wings(p, u * 5, { much: 0.9, lift: 6 }); p.tail({ sweep: 26 * wave(u * 3) }); }),
  Scared: winged('Scared', (p, _t, u) => { wings(p, u * 6, { much: 0.12, lift: 12 + 2 * wave(u), curl: 46 }); }),
  Beached: winged('Beached', (p, _t, u) => { const k = Math.max(0, wave(u * 3)); wings(p, u * 4, { much: 0.35, lift: 16 * k, curl: 24 * k }); }),

  Soar: clip('Soar', 'move', 6, true, (p, _t, u, a) => {
    // one great beat, and then a long bank on spread wings, first to one side and then to the other
    const beat = hold(u, 0, 0.06, 0.2, 0.28) + hold(u, 0.5, 0.56, 0.7, 0.78), q = u * 4, tilt = wave(u - 0.12);
    wings(p, q, { much: 1.25 * beat, lift: 7 - 5 * beat, curl: 17 * (1 - beat) }, 'L');
    wings(p, q, { much: 1.25 * beat, lift: 7 - 5 * beat, curl: 17 * (1 - beat) }, 'R');
    heave(p, q, 1.6 * beat);
    p.roll += 27 * tilt;
    p.left -= 13 * wave(u - 0.02);
    p.x -= 0.07 * wave(u + 0.13);
    p.up += 7 * wave(u * 2 + 0.05);
    p.y += 0.05 * wave(u * 2 - 0.2);
    p.tail({ sweep: 20 * wave(u - 0.22), curl: 7 });
    undulate(p, q, { much: 0.4, stride: a.gaits.swim.stride });
    p.look(8 * tilt);
  }, { speed: 0.9 }),
  BarrelRoll: clip('Barrel roll', 'tricks', 2.6, false, (p, t, _u, a) => {
    const k = keys(t, [[0.3, 0], [0.55, 0.04], [1.85, 0.97], [2.2, 1]]), r = hold(t, 0.3, 0.7, 1.7, 2.1);
    p.roll += 360 * k;
    p.up += 13 * hold(t, 0.1, 0.45, 0.7, 1.3) - 7 * hold(t, 1.3, 1.7, 1.9, 2.5);
    p.y += 0.09 * Math.sin(Math.PI * clamp((t - 0.35) / 1.7, 0, 1));
    // the wing that goes over reaches, the other is drawn in
    wings(p, t * 1.4, { much: 0.7, lift: -20 * hold(t, 0.1, 0.3, 0.35, 0.6) + 24 * r, curl: 18 * r }, 'L');
    wings(p, t * 1.4, { much: 0.7, lift: 20 * hold(t, 0.1, 0.3, 0.35, 0.6) - 18 * r, curl: -26 * r }, 'R');
    p.tail({ sweep: 30 * r, curl: 12 * r });
    undulate(p, t * 1.4, { much: 0.6, stride: a.gaits.swim.stride });
  }, { speed: 0.8 }),
  Somersault: clip('Loop through a cloud of plankton', 'eat', 4.6, true, (p, t, u, a) => {
    // round and round on its back with the mouth wide open and the paddles unrolled, as mantas do where the soup is thick
    const R = 0.42, q = TAU * u;
    p.up += 360 * u;
    p.z += R * Math.sin(q);
    p.y += R * (1 - Math.cos(q)) - R;
    p.spine({ arch: -13 }).head({ up: 7 });
    wings(p, u * 3, { much: 0.75, lift: 9, curl: 13 });
    p.jaw(21);
    moveFin(p, 'Horn', { flap: -9, curl: -7 + 7 * wave(u * 3) });
    p.tail({ curl: 26 });
    undulate(p, u * 3, { much: 0.5, stride: a.gaits.swim.stride });
    void t;
  }, { speed: 0 }),
  BuryInSand: clip('Bury itself in the sand', 'tricks', 8, false, (p, t, u, a) => {
    // down flat, a shiver through the hem that throws the sand up over it, and then only two eyes; until somebody comes too near
    const down = hold(t, 0.2, 1, 6.6, 7.1), dig = hold(t, 0.9, 1.15, 2.1, 2.5), out = hold(t, 6.35, 6.5, 6.8, 7.7), cover = hold(t, 1.2, 2.3, 6.4, 6.72), side = hold(t, 1.05, 1.5, 6.4, 6.75);
    p.y -= 0.09 * down;
    p.up += 6 * hold(t, 0.1, 0.5, 0.6, 1) + 17 * out;
    wings(p, t * 3.4, { much: 1.25 * dig, lift: 9 * dig - 5 * down * (1 - dig), curl: 8 * dig - 6 * down * (1 - dig), turns: 1.1 });
    wings(p, t * 2.4, { much: 1.1 * out + 0.3 * hold(t, 0, 0.2, 0.5, 0.9), lift: 10 * out });
    p.x += 0.006 * wave(t * 6.8) * dig;
    p.tail({ sweep: 11 * wave(t * 3.4) * dig, curl: -5 * down });
    if (p.skel.has('Sand')) p.scales.set('Sand', [1 + 39 * side, 1 + 39 * cover, 1 + 39 * side]);
    p.look(26 * hold(t, 3, 3.2, 3.9, 4.1) - 26 * hold(t, 4.4, 4.6, 5.3, 5.5), 6 * cover).blink(Math.max(blinks(t, 2.75, 4.25, 5.8), 0.5 * dig));
    p.jaw(2 * cover * (1 + wave(t * 0.7)));
    undulate(p, t, { much: 0.4 * out, stride: a.gaits.swim.stride });
    void u;
  }, { marks: { sand: 1.2, buried: 2.4, out: 6.45 } }),
  Shock: clip('Let it have two hundred volts', 'fight', 2.2, false, (p, t, _u, a) => {
    // it folds itself over what it has caught, and goes stiff
    const w = hold(t, 0, 0.4, 0.5, 0.7), k = hold(t, 0.55, 0.7, 1.5, 1.9), z = hold(t, 0.72, 0.78, 1.4, 1.5), j = wave(t * 17) * z;
    p.up += 13 * w - 20 * k + 1.5 * j;
    p.z += 0.09 * k;
    p.x += 0.005 * wave(t * 21) * z;
    wings(p, 0, { much: 0, lift: 13 * w - 24 * k + 3 * j, curl: 20 * w - 56 * k + 6 * j });
    p.tail({ curl: 32 * k + 7 * j }).spine({ arch: 20 * k });
    if (p.skel.has('Spark')) for (const [n, o] of [['Spark', 0], ['Spark2', 0.37]] as const) { const f = Math.max(0, wave(t * 7 + o)) * z; p.scales.set(n, [1 + 39 * f, 1 + 39 * f, 1 + 39 * f]); }
    p.blink(0.8 * k).jaw(9 * k);
    undulate(p, t, { much: 0.3, stride: a.gaits.swim.stride });
  }, { marks: { shock: 0.75 } }),
};

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
/** The skin of its upper side, plate and all, at a place seen from above, `up` over it. */
function above(k: Kit, x: number, z: number, up = 0): Place {
  const p = k.flesh.hit([x, 0.3, z], [0, -1, 0], 0.6) ?? new Vector3(x, 0, z), n = k.flesh.normal(p.x, p.y, p.z, new Vector3()), skin = k.skinAt(p);
  if (n.y < 0.2) n.set(n.x, 0.2, n.z).normalize();
  return { p: p.addScaledVector(n, up), n, skin };
}
/** Cloth that lies on the plate and moves with it: `at` from [0, 0] to [1, 1] gives a place seen from above. */
function lies(k: Kit, ch: string, rows: number, cols: number, up: number, at: (u: number, v: number) => [number, number], closed = false): Place[][] {
  const nc = closed ? cols : cols + 1, G = Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: nc }, (_, j) => above(k, ...at(j / cols, i / rows), up))), P = new Float32Array((rows + 1) * nc * 3), H = new Float32Array(P.length);
  G.forEach((r, i) => r.forEach((q, j) => { P.set(q.p.toArray(), (i * nc + j) * 3); H.set(q.n.toArray(), (i * nc + j) * 3); }));
  addGrid(k.sink(ch), rows + 1, nc, P, (i, j) => G[i][j].skin, { closed, hint: H });
  return G;
}
/** A band that goes round the plate from its front edge to its back one at `x`: the only way anything can be strapped to a ray. (`Kit.ring` cannot look along X.) Returns the points on top of it. */
function round(k: Kit, s: Shape, ch: string, x: number, wide: number, thick: number): Place[] {
  const v = Math.abs(x) / s.span, a = s.lead(v), b = s.trail(v), n = 22, at = (i: number) => lerp(a - 0.004, b + 0.004, 0.5 - 0.5 * Math.cos((Math.PI * i) / n)), top = Array.from({ length: n - 1 }, (_, i) => above(k, x, at(i + 1), thick * 0.55));
  const low = Array.from({ length: n - 1 }, (_, i): Place => { const z = at(n - 1 - i), p = k.flesh.hit([x, -0.3, z], [0, 1, 0], 0.6) ?? new Vector3(x, 0, z), m = k.flesh.normal(p.x, p.y, p.z, new Vector3()); return { p: p.addScaledVector(m, thick * 0.55), n: m, skin: k.skinAt(p) }; }), end = (z: number, g: number): Place => { const p = new Vector3(x, s.mid(v), z + g * thick * 0.8); return { p, n: new Vector3(0, 0, g), skin: k.skinAt(p) }; };
  const all = [end(a, 1), ...top, end(b, -1), ...low], N = all.length;
  sweep(k.sink(ch), all.map((q) => q.p), () => [wide / 2, thick / 2], (_p, f) => all[Math.round(f * N) % N].skin, { closed: true, cols: 8, up: new Vector3(1, 0, 0) });
  for (const g of [-1, 1]) sweep(k.sink('thread'), top.map((q) => q.p.clone().add(new Vector3(g * wide * 0.36, 0, 0)).addScaledVector(q.n, thick * 0.4)), thick * 0.13, (_p, f) => top[Math.round(f * (n - 2))].skin, { cols: 4 });
  return top;
}
const GOLD = { kind: 'metal', color: '#d2a64a' } as const;
const WEAR: WearDef[] = [
  {
    id: 'ray-rug', label: 'Flying carpet', about: 'Woven for a sultan who was promised it would fly. It does, but only here.', slot: 'body',
    channels: { field: { kind: 'knit', color: '#a8322f' }, border: { kind: 'knit', color: '#27406a' }, pale: { kind: 'knit', color: '#ecdcb0' }, hem: { kind: 'cloth', color: '#d9a441' }, fringe: { kind: 'hair', color: '#e8d6a6' } },
    build(k) {
      const s = shape(k.traits), { b, eye, er } = s, top = b.eye.round > 30, X = s.span * 0.36, d0 = b.dorsals[0], z1 = Math.min(s.lead(0.36) - 0.022, eye[2] - er * (top ? 4.4 : 2.6)), z0 = Math.max(s.trail(0.36) + 0.02, s.trail(0.1) + 0.02, d0 ? d0[0] + 0.05 * d0[1] : -9), zm = (z0 + z1) / 2, Z = (z1 - z0) / 2, t = 0.0065, R = Math.min(X * 0.5, Z);
      const G = lies(k, 'field', 10, 26, t, (u, v) => [lerp(-X, X, u), lerp(z0, z1, v)]);
      // the band inside the edge, with teeth on it, and what is woven in the middle
      const frame = (a: number, c: number, ch: string, up: number) => lies(k, ch, 1, 48, up, (u, v) => { const q = ((u * 4) % 4 + 4) % 4, i = Math.floor(q), f = 2 * (q - i) - 1, [x, z] = [[f, -1], [1, f], [-f, 1], [-1, -f]][i], g = lerp(a, c, v) * R; return [x * (X - g), zm + z * (Z - g)]; }, true);
      frame(0.1, 0.36, 'border', t + 0.0022);
      frame(0.43, 0.49, 'pale', t + 0.0022);
      const gem = (x: number, z: number, rx: number, rz: number, ch: string, up: number, steps = 0) => lies(k, ch, 2, 24, up, (u, v) => { const a = u * TAU, c = Math.cos(a), d = Math.sin(a), g = v / (Math.abs(c) + Math.abs(d)) * (steps ? 1 + 0.09 * Math.sign(Math.sin(a * 8)) : 1); return [x + c * g * rx, z + d * g * rz]; }, true);
      gem(0, zm, X * 0.5, Z * 0.5, 'pale', t + 0.003, 1);
      gem(0, zm, X * 0.37, Z * 0.36, 'border', t + 0.0055);
      gem(0, zm, X * 0.17, Z * 0.17, 'hem', t + 0.008);
      for (const x of [-1, 1]) { gem(x * X * 0.62, zm, X * 0.09, Z * 0.2, 'hem', t + 0.003); for (let i = 0; i < 7; i++) gem(x * (X - R * 0.23), lerp(z0 + R * 0.23, z1 - R * 0.23, i / 6), R * 0.09, R * 0.09, 'hem', t + 0.0048); }
      for (const z of [z0 + R * 0.23, z1 - R * 0.23]) for (let i = 1; i < 12; i++) gem(lerp(-X + R * 0.23, X - R * 0.23, i / 12), z, R * 0.09, R * 0.09, 'pale', t + 0.0048);
      // the hem all the way round, and the fringe of the two ends
      const e = [...G[0], ...G.slice(1, -1).map((r) => r[r.length - 1]), ...[...G[10]].reverse(), ...G.slice(1, -1).reverse().map((r) => r[0])];
      sweep(k.sink('hem'), e.map((q) => q.p.clone().addScaledVector(q.n, -t * 0.45)), t * 0.72, (_p, f) => e[Math.round(f * e.length) % e.length].skin, { closed: true, cols: 6 });
      const n = Math.max(9, Math.round((z1 - z0) / 0.0125)), L = Math.min(0.034, X * 0.2);
      for (const x of [-1, 1]) for (let i = 0; i <= n; i++) { const z = lerp(z0, z1, i / n), q = (f: number) => above(k, x * (X + L * f), z + 0.003 * Math.sin(i * 2.7) * f, t * (0.9 - 0.4 * f)); const a = q(0), c = q(0.5), g = q(1); k.bead('hem', a.p, t * 0.62, a.skin, { rows: 4, cols: 6 }); sweep(k.sink('fringe'), [a.p, c.p, g.p], (f) => 0.0032 + 0.0022 * f, (_p, f) => (f < 0.4 ? a : f < 0.8 ? c : g).skin, { cols: 5, caps: true }); }
    },
  },
  {
    id: 'ray-fez', label: 'Fez', about: 'Red felt, a black tassel, and a star with one point too many. It came with the carpet.', slot: 'head',
    channels: { felt: { kind: 'felt', color: '#b3262b' }, band: { kind: 'cloth', color: '#7d1a20' }, silk: { kind: 'hair', color: '#23232b' }, gold: GOLD },
    build(k) {
      const a = k.need('hat'), r = Math.max(a.r, 0.044) * 0.86, s = k.on(a.bone), m = shift(k.stand('hat', { up: -r * 0.3 }), 0, 0, 0, -7, 0, 8), S = (p: [number, number][]) => p.map(([x, y]) => [x * r, y * r] as [number, number]);
      lathe(k.sink('felt'), S([[1.03, -0.12], [1.04, 0.1], [0.97, 0.6], [0.87, 1.24], [0.83, 1.34], [0.74, 1.38], [0.3, 1.365], [0, 1.36]]), m, s, { cols: k.n(28), warp: (p, q) => { p.x *= 1 + 0.012 * Math.sin(q * 5); } });
      lathe(k.sink('band'), S([[1.05, -0.13], [1.1, -0.1], [1.1, 0.13], [1.04, 0.16]]), m, s, { cols: k.n(28) });
      for (let i = 0; i < 26; i++) { const q = (i / 26) * TAU, w = (y: number) => at3(m, Math.cos(q) * r * 1.105, r * y, Math.sin(q) * r * 1.105); k.cord('gold', [w(0.07), w(0.095), w(0.12)], r * 0.016, s, { cols: 4 }); }
      hoop(k, 'band', m, r * 0.8, r * 1.35, r * 0.035, s);
      // a button, the cord over the edge, and the tassel that swings on it
      k.bead('silk', at3(m, 0, r * 1.38, 0), [r * 0.13, r * 0.07, r * 0.13], s, { rows: 5, cols: 9 });
      const c = [[0, 1.41, 0], [0.4, 1.45, -0.18], [0.8, 1.42, -0.36], [0.98, 1.18, -0.45], [1.04, 0.82, -0.5]].map(([x, y, z]) => at3(m, x * r, y * r, z * r)), e = c[4], d = at3(m, 1.06 * r, 0, -0.52 * r).sub(e).normalize();
      k.cord('silk', c, r * 0.042, s, { cols: 6 });
      k.bead('silk', e, [r * 0.12, r * 0.13, r * 0.12], s, { rows: 6, cols: 8 });
      k.cord('gold', Array.from({ length: 9 }, (_, i) => { const q = (i / 8) * TAU; return e.clone().addScaledVector(d, r * 0.13).add(new Vector3(Math.cos(q) * r * 0.1, 0, Math.sin(q) * r * 0.1)); }), r * 0.025, s, { cols: 5 });
      for (let i = 0; i < 13; i++) { const q = i * 2.4, f = Math.sqrt(i / 13), o = new Vector3(Math.cos(q) * f, 0, Math.sin(q) * f); sweep(k.sink('silk'), [0.1, 0.4, 0.72].map((v) => e.clone().addScaledVector(d, r * v).addScaledVector(o, r * (0.08 + 0.13 * v))), (v) => r * (0.045 + 0.01 * v), s, { cols: 5, caps: true }); }
      // the star: seven points, on the front
      const st = shift(m, 0, r * 0.66, r * 0.985, 83.5), P = Array.from({ length: 14 }, (_, i) => { const q = (i / 14) * TAU + Math.PI / 2, w = r * (i % 2 ? 0.12 : 0.27); return new Vector3(Math.cos(q) * w, 0, -Math.sin(q) * w); });
      sheet(k.sink('gold'), 2, 14, (u, v, p) => { const q = P[Math.round(u * 14) % 14]; p.copy(q).multiplyScalar(v); p.y = r * (0.05 * (1 - v) + 0.012); p.applyMatrix4(st); }, () => s, new Vector3(0, 0, 1), true);
    },
  },
  {
    id: 'ray-glasses', label: 'Reading glasses', about: 'Swept up at the corners, with stones, on a string of pearls. For the small print on wrecks.', slot: 'face',
    channels: { frame: { kind: 'plastic', color: '#8c2f58' }, glass: { kind: 'glass', color: '#cfeaf0', opacity: 0.3 }, stone: { kind: 'glow', color: '#f3f7ff' }, pearl: { kind: 'plastic', color: '#f4ecdf' }, gold: GOLD },
    build(k) {
      const s = shape(k.traits), sk = k.on('Head'), er = Math.max(s.er, 0.017), R = er * 1.55, top = s.b.eye.round > 30, C: Vector3[][] = [];
      k.sides((sd) => {
        const d = new Vector3(s.b.eye.dir[0] * sd * (top ? 0.75 : 1), s.b.eye.dir[1] + (top ? 0.12 : 0.1), s.b.eye.dir[2] * (top ? 1.5 : 1)).normalize(), c = new Vector3(s.eye[0] * sd, s.eye[1], s.eye[2]).addScaledVector(d, s.er * 1.25), up = new Vector3(0, 1, 0).addScaledVector(d, -d.y).normalize(), x = new Vector3().crossVectors(up, d).multiplyScalar(sd);
        // (`x` outwards, or for eyes at the sides backwards: that is where the frame has its points)
        const rim = (f: number, lift = 0) => Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * TAU, u = Math.cos(a), v = Math.sin(a), wing = Math.max(0, u * 0.6 + v * 0.8) ** 5; return c.clone().addScaledVector(x, R * f * (u * 1.12 + 0.42 * wing)).addScaledVector(up, R * f * (v * (v < 0 ? 0.95 : 0.86) + 0.3 * wing)).addScaledVector(d, lift); }), o = rim(1);
        sweep(k.sink('frame'), o, (f) => { const a = f * TAU, w = Math.max(0, Math.cos(a) * 0.6 + Math.sin(a) * 0.8) ** 3; return [R * 0.1, R * (0.12 + 0.12 * Math.max(0, Math.sin(a)) + 0.08 * w)]; }, sk, { closed: true, cols: 8, up: d });
        const g = rim(0.97), P = new Float32Array(3 * 28 * 3), H = new Float32Array(P.length);
        [0.001, 0.6, 1].forEach((f, i) => g.forEach((q, j) => { const p = c.clone().lerp(q, f).addScaledVector(d, R * 0.12 * (1 - f * f)); P.set(p.toArray(), (i * 28 + j) * 3); H.set(d.toArray(), (i * 28 + j) * 3); }));
        addGrid(k.sink('glass'), 3, 28, P, () => sk, { closed: true, hint: H });
        for (const i of [2, 4, 6]) k.bead('stone', o[i].clone().addScaledVector(d, R * 0.12), R * (i === 4 ? 0.1 : 0.07), sk, { rows: 4, cols: 7 });
        C.push([o[14], o[1], o[4]]);
      });
      // the bridge over the forehead; the sidepieces back along the head; the pearls from one end to the other
      const mid = above(k, 0, (C[0][0].z + C[1][0].z) / 2, er * 0.2), hi = Math.max(mid.p.y, (C[0][0].y + C[1][0].y) / 2 + er * 0.1), q = (f: number) => { const p = C[0][0].clone().lerp(C[1][0], f), u = above(k, p.x, p.z, er * 0.22).p; p.y = Math.max(u.y, lerp(p.y, hi, Math.sin(Math.PI * f))); return p; };
      k.cord('frame', [C[0][0], ...[0.04, 0.09, 0.16, 0.33, 0.5, 0.67, 0.84, 0.91, 0.96].map(q), C[1][0]], er * 0.17, sk);
      const ends = C.map((o, i) => { const g = i ? -1 : 1, z = s.eye[2] - er * (top ? 4.2 : 3.6), x = Math.abs(s.eye[0]) * (top ? 1.15 : 1), e = above(k, g * x * (top ? 1 : 0.86), z, er * 0.16).p, m = above(k, g * (top ? x + er * 1.3 : x * 0.94), z + er * (top ? 2.4 : 1.3), er * 0.24).p; k.cord('frame', [o[top ? 1 : 2], m, e], [er * 0.09, er * 0.17], sk, { up: new Vector3(0, 1, 0) }); return e; });
      const n = 23, W = Math.abs(ends[0].x), back = Math.min(0.09, s.span * 0.2), at = (f: number) => above(k, Math.cos(f * Math.PI) * (W + er * 0.8 * Math.sin(f * Math.PI)), ends[0].z - back * Math.sin(f * Math.PI) ** 0.7, er * 0.2);
      for (let i = 0; i <= n; i++) { const p = at(i / n); k.bead(i % 6 === 3 ? 'gold' : 'pearl', p.p, er * (i % 6 === 3 ? 0.17 : 0.24), p.skin, { rows: 5, cols: 7 }); }
    },
  },
  {
    id: 'ray-lei', label: 'Garland', about: 'Hibiscus and leaves, laid about its shoulders by an island that likes it.', slot: 'neck',
    channels: { red: { kind: 'cloth', color: '#d94a56' }, pale: { kind: 'cloth', color: '#f7efe2' }, yellow: { kind: 'cloth', color: '#f0b13a' }, leaf: { kind: 'cloth', color: '#4f8a44' }, string: { kind: 'cloth', color: '#7a6a3f' } },
    build(k) {
      const s = shape(k.traits), { b, eye, er } = s, top = b.eye.round > 30, A = Math.max(s.span * 0.19, 0.078), z1 = eye[2] - er * (top ? 4.6 : 3.1), Bz = Math.min(0.105, (z1 - s.trail(0)) * 0.36), zc = z1 - Bz, L = TAU * Math.sqrt((A * A + Bz * Bz) / 2), r = clamp(L / 34, 0.012, 0.0175), n = Math.round(L / (r * 1.72)), at = (f: number, up = 0) => { const a = f * TAU; return above(k, Math.sin(a) * A, zc + Math.cos(a) * Bz * (Math.cos(a) < 0 ? 1.25 : 1), up); };
      const line = Array.from({ length: 40 }, (_, i) => at(i / 40, r * 0.25));
      sweep(k.sink('string'), line.map((q) => q.p), r * 0.16, (_p, f) => line[Math.round(f * 40) % 40].skin, { closed: true, cols: 5 });
      const petal = (m: Matrix4, ch: string, q: number, len: number, wide: number, sk: Skin, rise: number, bend = 0.5) => sweep(k.sink(ch), [0.12, 0.45, 0.8, 1].map((v) => at3(m, Math.cos(q) * len * v, len * (rise * v - bend * v * v * v), Math.sin(q) * len * v)), (v) => { const w = wide * (0.42 + 0.7 * Math.sin(Math.PI * Math.min(1, v * 0.82 + 0.06))) * (v > 0.96 ? 0.6 : 1); return [wide * 0.13, w]; }, sk, { cols: 7, caps: true, up: new Vector3(0, 1, 0).transformDirection(m) });
      for (let i = 0; i < n; i++) {
        const q = at(i / n, r * 0.3), t = at((i + 0.3) / n).p.sub(at((i - 0.3) / n).p).normalize(), out = new Vector3().crossVectors(q.n, t), big = i % 3 !== 1, m = shift(stud({ p: q.p, n: q.n.clone().addScaledVector(out, (hash(i) - 0.5) * 0.7).normalize() }, t), 0, 0, 0, 0, hash(i * 3.3) * 360), R = r * (big ? 1.22 : 0.92), ch = ['red', 'pale', 'yellow'][i % 3];
        for (let j = 0; j < 5; j++) petal(m, ch, (j / 5) * TAU, R, R * 0.44, q.skin, 0.55);
        if (big) { const g = shift(m, 0, 0, 0, 24); k.cord(ch === 'red' ? 'yellow' : 'red', [at3(g, 0, 0, 0), at3(g, 0, R * 0.45, 0), at3(g, 0, R * 0.8, 0)], R * 0.06, q.skin, { cols: 5 }); k.bead('yellow', at3(g, 0, R * 0.84, 0), R * 0.13, q.skin, { rows: 4, cols: 6 }); }
        else k.bead('red', at3(m, 0, R * 0.24, 0), R * 0.2, q.skin, { rows: 4, cols: 7 });
        const w = shift(stud(q, out.multiplyScalar(i % 2 ? 1 : -1)), 0, -r * 0.2, 0);
        petal(w, 'leaf', Math.PI / 2 + (hash(i * 7) - 0.5) * 0.9, r * 1.95, r * 0.42, q.skin, 0.12, 0.12);
      }
    },
  },
  {
    id: 'ray-chest', label: 'Treasure chest', about: 'Strapped on from front to back, because there is no other way round a ray. The lid never did shut.', slot: 'back',
    channels: { wood: { kind: 'leather', color: '#7a5231' }, iron: { kind: 'metal', color: '#4a5054' }, strap: { kind: 'leather', color: '#5b3a2a' }, thread: { kind: 'cloth', color: '#d8bf8c' }, gold: GOLD, pearl: { kind: 'plastic', color: '#f4ecdf' }, ruby: { kind: 'glow', color: '#ff5a6a' }, lining: { kind: 'cloth', color: '#7b2234' } },
    build(k) {
      const s = shape(k.traits), a = k.need('saddle'), sk = k.on(a.bone), R = clamp(s.span * 0.13, 0.036, 0.074), X = Math.max(s.span * 0.22, s.eye[0] + s.er * 1.6 + R * 0.2), t = R * 0.09, w = R * 0.42, m = k.stand('saddle', { up: -R * 0.14 }), B = [1.45, 0.86, 1.02], S = (x: number, y: number, z: number) => at3(m, x * R, y * R, z * R);
      const loops = [X, -X].map((x) => round(k, s, 'strap', x, w, t));
      // buckles in front of it, and two straps from loop to loop that hold the chest down
      for (const l of loops) { const q = l.reduce((u, e) => (Math.abs(e.p.z - a.at.z - R * 1.9) < Math.abs(u.p.z - a.at.z - R * 1.9) ? e : u)); buckle(k, 'gold', { p: q.p.clone().addScaledVector(q.n, t * 0.3), n: q.n }, w * 0.95, new Vector3(0, 0, 1), k.skinAt(q.p)); }
      for (const z of [-0.6, 0.6]) {
        const zz = a.at.z + z * R, side = (g: number) => [1, 0.82, 0.62].map((f) => above(k, g * lerp(B[0] * R * 0.5, X, f), zz, t * 0.6)), l = side(-1), r = side(1), over = [[-0.76, 0.1], [-0.77, 0.86], [0.77, 0.86], [0.76, 0.1]].map(([x, y]) => S(x, y, z)), pts = [...l.map((q) => q.p), over[0], over[1]], pr = [over[2], over[3], ...r.reverse().map((q) => q.p)];
        for (const [p, q] of [[pts, l], [pr, r]] as const) k.cord('strap', p, [t * 0.7, w * 0.3], (v: Vector3) => (Math.abs(v.x) < B[0] * R * 0.6 ? sk : k.skinAt(v)), { up: new Vector3(0, 1, 0.01) }), void q;
      }
      // the box: five boards, corners in iron, the lining
      for (let i = 0; i < 3; i++) for (const g of [1, -1]) box(k.sink('wood'), shift(m, 0, R * (0.14 + 0.285 * i), g * R * (B[2] / 2 - 0.04)), [R * (B[0] - 0.01 * i), R * 0.27, R * 0.08], sk), box(k.sink('wood'), shift(m, g * R * (B[0] / 2 - 0.05), R * (0.14 + 0.285 * i), 0), [R * 0.09, R * 0.27, R * (B[2] - 0.1)], sk);
      box(k.sink('lining'), shift(m, 0, R * 0.52, 0), [R * (B[0] - 0.16), R * 0.1, R * (B[2] - 0.14)], sk);
      for (const x of [-1, 1]) for (const z of [-1, 1]) { box(k.sink('iron'), shift(m, x * R * (B[0] / 2 - 0.09), R * 0.43, z * R * (B[2] / 2 + 0.005)), [R * 0.22, R * 0.9, R * 0.05], sk); box(k.sink('iron'), shift(m, x * R * (B[0] / 2 + 0.005), R * 0.43, z * R * (B[2] / 2 - 0.09)), [R * 0.05, R * 0.9, R * 0.22], sk); for (const y of [0.12, 0.44, 0.76]) k.bead('gold', S(x * (B[0] / 2 - 0.09), y, z * (B[2] / 2 + 0.035)), R * 0.045, sk, { rows: 4, cols: 6 }); }
      // the lid, half a barrel, open; its hinge at the back
      const L = shift(m, 0, R * 0.87, -R * B[2] / 2, -38), arch = (r: number, x0: number, x1: number, ch: string) => { for (const inn of [0, 1]) { const q = r - inn * R * 0.08; sheet(k.sink(ch), 1, 12, (u, v, p) => { const e = u * Math.PI; p.set(lerp(x0, x1, v) * R, Math.sin(e) * q * 0.82, R * B[2] / 2 - Math.cos(e) * q).applyMatrix4(L); }, () => sk, (p) => p.clone().sub(at3(L, 0, 0, R * B[2] / 2)).setX(0).multiplyScalar(inn ? -1 : 1)); } };
      arch((R * B[2]) / 2, -B[0] / 2, B[0] / 2, 'wood');
      for (const x of [-0.62, 0, 0.62]) { arch((R * (B[2] + 0.07)) / 2, x - 0.09, x + 0.09, 'iron'); for (const f of [0.18, 0.5, 0.82]) k.bead('gold', at3(L, x * R, Math.sin(f * Math.PI) * R * (B[2] + 0.1) * 0.41, R * B[2] / 2 - Math.cos(f * Math.PI) * R * (B[2] + 0.1) * 0.5), R * 0.045, sk, { rows: 4, cols: 6 }); }
      for (const g of [1, -1]) for (const o of [0, 1]) sheet(k.sink('wood'), 1, 12, (u, v, p) => { const e = u * Math.PI, q = ((R * B[2]) / 2) * (1 - 0.02 * o) * v; p.set(g * R * (B[0] / 2 - 0.06 * o), Math.sin(e) * q * 0.82, R * B[2] / 2 - Math.cos(e) * q).applyMatrix4(L); }, () => sk, new Vector3(o ? -g : g, 0, 0));
      // the edge of the lid, the lock plate, a hasp that hangs
      k.cord('iron', [[-B[0] / 2, 0, 0], [-B[0] / 2, 0, B[2]], [B[0] / 2, 0, B[2]], [B[0] / 2, 0, 0]].map(([x, y, z]) => at3(L, x * R, y * R, z * R)).flatMap((p, i, q) => (i ? [q[i - 1].clone().lerp(p, 0.03), q[i - 1].clone().lerp(p, 0.97)] : [])), R * 0.035, sk, { cols: 5 });
      box(k.sink('gold'), shift(m, 0, R * 0.62, R * (B[2] / 2 + 0.03)), [R * 0.32, R * 0.36, R * 0.05], sk);
      k.bead('iron', S(0, 0.66, B[2] / 2 + 0.06), [R * 0.05, R * 0.05, R * 0.02], sk, { rows: 4, cols: 7 });
      box(k.sink('iron'), shift(m, 0, R * 0.56, R * (B[2] / 2 + 0.06)), [R * 0.03, R * 0.1, R * 0.02], sk);
      // what is in it: a heap of coins, a goblet, stones, pearls that hang out over the front
      for (let i = 0; i < 46; i++) { const u = hash(i * 1.7) * 2 - 1, v = hash(i * 2.9 + 1) * 2 - 1, y = 0.62 + 0.36 * (1 - u * u) * (1 - 0.6 * v * v) * (0.75 + 0.25 * hash(i * 5)); cyl(k.sink('gold'), shift(m, u * R * 0.58, R * y, v * R * 0.36, 60 * (hash(i * 3.1) - 0.5), 0, 70 * (hash(i * 4.7) - 0.5)), R * 0.105, R * 0.105, R * 0.03, sk, 9); }
      const G = shift(m, R * 0.36, R * 0.86, R * 0.05, 18, 0, -24), P = (p: [number, number][]) => p.map(([x, y]) => [x * R, y * R] as [number, number]);
      lathe(k.sink('gold'), P([[0.15, 0], [0.13, 0.03], [0.035, 0.07], [0.035, 0.2], [0.13, 0.28], [0.18, 0.42], [0.19, 0.55], [0.165, 0.55], [0.14, 0.4], [0, 0.32]]), G, sk, { cols: 12 });
      k.bead('ruby', at3(G, 0, R * 0.42, R * 0.18), R * 0.05, sk, { rows: 4, cols: 6 });
      for (const [x, y, z, r] of [[-0.32, 0.98, 0.12, 0.1], [0.02, 1.03, 0.2, 0.075]]) k.bead('ruby', S(x, y, z), R * r, sk, { rows: 3, cols: 6 });
      const c = [[-0.4, 0.92, 0.1], [-0.36, 0.94, 0.42], [-0.34, 0.82, 0.6], [-0.28, 0.5, 0.63], [-0.16, 0.38, 0.65], [-0.04, 0.5, 0.65], [0.04, 0.8, 0.62], [0.1, 0.95, 0.4]].map(([x, y, z]) => S(x, y, z)), way = curve(c);
      for (let i = 0; i <= 22; i++) k.bead('pearl', way(i / 22), R * 0.052, sk, { rows: 5, cols: 7 });
    },
  },
  {
    id: 'ray-lantern', label: 'Stern lantern', about: 'Hung on its tail so that nobody runs into it from behind.', slot: 'tail',
    channels: { iron: { kind: 'metal', color: '#3f474b' }, brass: GOLD, glass: { kind: 'glass', color: '#ffe9b0', opacity: 0.35 }, flame: { kind: 'glow', color: '#ffc04a' }, strap: { kind: 'leather', color: '#5a3b28' } },
    build(k) {
      const s = shape(k.traits), a = k.need('tail'), R = clamp(s.span * 0.055, 0.017, 0.036), sk = k.on(a.bone), wrap = k.strap('strap', a.at, a.ahead, { wide: R * 1.0, thick: R * 0.16, skin: () => sk }), low = wrap.reduce((u, e) => (e.p.y < u.p.y ? e : u)).p, c = low.clone().add(new Vector3(0, -R * 0.35, 0));
      buckle(k, 'brass', wrap[Math.round(wrap.length * 0.27)], R * 0.7, new Vector3(0, 1, 0), sk);
      k.cord('brass', Array.from({ length: 13 }, (_, i) => { const q = (i / 12) * TAU; return low.clone().add(new Vector3(Math.sin(q) * R * 0.24, -R * 0.12 - Math.cos(q) * R * 0.24, 0)); }), R * 0.06, sk, { cols: 5 });
      chain(k, 'iron', [0, 1].map((i) => ({ p: c.clone().add(new Vector3(0, -R * 0.75 * i, 0)), n: new Vector3(0, 0, 1) })), R * 0.13, sk);
      const m = new Matrix4().setPosition(c.x, c.y - R * 3.6, c.z), P = (p: [number, number][]) => p.map(([x, y]) => [x * R, y * R] as [number, number]);
      hoop(k, 'brass', shift(m, 0, R * 2.72, 0, 90), R * 0.2, 0, R * 0.05, sk);
      lathe(k.sink('iron'), P([[0.95, 1.86], [1.02, 1.92], [0.8, 2.12], [0.36, 2.34], [0.3, 2.5], [0.12, 2.58], [0, 2.58]]), m, sk, { cols: 14 });
      lathe(k.sink('iron'), P([[0, -0.14], [0.7, -0.14], [0.86, -0.04], [0.92, 0.12], [0.84, 0.24], [0, 0.26]]), m, sk, { cols: 14 });
      lathe(k.sink('glass'), P([[0.68, 0.24], [0.82, 0.7], [0.82, 1.3], [0.68, 1.86]]), m, sk, { cols: 14 });
      for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU + 0.26, w = (y: number, r: number) => at3(m, Math.cos(q) * R * r, y * R, Math.sin(q) * R * r); k.cord('iron', [w(0.2, 0.82), w(0.7, 0.92), w(1.3, 0.92), w(1.88, 0.84)], R * 0.055, sk, { cols: 5 }); }
      hoop(k, 'brass', m, R * 0.95, R * 1.0, R * 0.05, sk);
      hoop(k, 'brass', m, R * 0.98, R * 1.88, R * 0.07, sk);
      lathe(k.sink('brass'), P([[0.36, 0.24], [0.34, 0.42], [0.16, 0.5], [0.1, 0.64], [0, 0.64]]), m, sk, { cols: 10 });
      lathe(k.sink('flame'), P([[0.05, 0.6], [0.2, 0.76], [0.22, 0.94], [0.12, 1.22], [0, 1.5]]), m, sk, { cols: 10, warp: (p) => { p.x += 0.12 * R * Math.sin((p.y / R) * 4); } });
    },
  },
];

registerSpecies({
  id: 'ray',
  label: 'Ray',
  about: 'It does not swim, it flies: mantas and stingrays, and their cousins with a saw or two hundred volts.',
  group: 'water',
  plan: 'swimmer',
  scale: 1.7,
  sliders: {
    span: { label: 'Wings', min: 0.75, max: 1.3 },
    bulk: { label: 'Bulk', min: 0.75, max: 1.35 },
    tail: { label: 'Tail', min: 0.5, max: 1.5 },
    eyes: { label: 'Eyes', min: 0.7, max: 1.7 },
    horns: { label: 'Paddles', min: 0.5, max: 1.6 },
    snout: { label: 'Saw', min: 0.6, max: 1.4 },
    thorns: { label: 'Thorns', min: 0, max: 1, def: 0 },
  },
  options: { build: { label: 'Build', values: Object.keys(BUILDS) } },
  patterns: ['shoulders', 'sandy', 'bluespots', 'rings', 'marbled', 'rows', 'plain'],
  colors: { coat: '#2f3a49', dark: '#191f29', light: '#eef0ea', mark: '#cfd6da', eyes: '#3b2c1e', mouth: '#a4545b', gum: '#d79a99', sting: '#e8dcc0', sand: '#d8c08e' },
  breeds: {
    manta: { label: 'Manta', about: 'A black cloak with a white collar, and the biggest brain of all fish.' },
    stingray: { label: 'Stingray', about: 'A kite the colour of the sand it lies in. It would rather not use the thing on its tail.', size: 0.55, options: { build: 'kite' }, body: { thorns: 0.5 }, pattern: 'sandy', colors: { coat: '#a98f68', dark: '#6b5640', light: '#f2ead6', mark: '#cdb88c', eyes: '#c99a3a' }, manner: { tempo: 1.05 } },
    bluespotted: { label: 'Blue-spotted ray', about: 'Small, round, golden, and dotted as if somebody had an ocean left over.', size: 0.34, options: { build: 'round' }, body: { eyes: 1.1 }, pattern: 'bluespots', colors: { coat: '#c79a4a', dark: '#7d5a2c', light: '#f7efdc', mark: '#2f93dd', eyes: '#e8b02c' }, manner: { tempo: 1.2 } },
    eagle: { label: 'Spotted eagle ray', about: 'A bird\'s wings, a duck\'s bill, a cheetah\'s coat and a tail twice as long as itself.', size: 0.95, options: { build: 'eagle' }, pattern: 'rings', colors: { coat: '#2b3444', dark: '#161c28', light: '#f4f3ec', mark: '#f2f2ea', eyes: '#2f2418' }, manner: { tempo: 1.08 } },
    electric: { label: 'Electric ray', about: 'Soft, slow, round as a plate. Do not pick it up.', size: 0.42, options: { build: 'plate' }, body: { eyes: 0.9 }, pattern: 'marbled', colors: { coat: '#9a6a48', dark: '#4f3223', light: '#f0dfc4', mark: '#d6ab74', eyes: '#1f1a16' }, manner: { tempo: 0.85 } },
    sawfish: { label: 'Sawfish', about: 'A ray that was going to be a shark, and then found a use for its nose.', size: 1.9, options: { build: 'saw' }, pattern: 'plain', colors: { coat: '#93866a', dark: '#5a5140', light: '#efe9d6', mark: '#b5a987', eyes: '#c8a23c' }, manner: { tempo: 0.9 } },
    guitarfish: { label: 'Guitarfish', about: 'A shovel in front, a shark behind, and white dots all along.', size: 0.8, options: { build: 'shovel' }, body: { thorns: 1 }, pattern: 'rows', colors: { coat: '#8a8467', dark: '#4e4a3a', light: '#f3eedd', mark: '#eeeadb', eyes: '#b9912f' } },
    butterfly: { label: 'Butterfly ray', about: 'Nothing but wings, and hardly any tail to steer them by.', size: 0.6, options: { build: 'leaf' }, pattern: 'sandy', colors: { coat: '#8d8f7a', dark: '#54584a', light: '#f3efe2', mark: '#c9c8ae', eyes: '#6d5a2c' }, manner: { tempo: 1.1 } },
  },
  clips: CLIPS,
  wear: [...WEAR, ...swimwear('ray', 'fish-bow')],
  gaits: { swim: { time: 1.7, stride: 0.95 }, swimfast: { time: 0.85, stride: 1.15 } },
  jawOpen: 0,
  fur: null,
  bare: ['feet'],
  channels: { sting: { kind: 'plastic', color: 'sting' }, sand: { kind: 'felt', color: 'sand' }, grit: { kind: 'felt', color: 'sand', ink: false }, spark: { kind: 'glow', color: '#bff3ff', ink: false } },
  fine: (_x, _y, z, k) => (z > shape(k.traits).b.head ? 1.7 : z < shape(k.traits).trail(0) - 0.05 ? 1.4 : 1),
  skeleton(t) {
    const s = shape(t), sk = swimmer(s.joints);
    for (const f of s.fins) addFin(sk, f);
    (sk as SwimSkel & { beat: Beat }).beat = s.beat;
    sk.bone('Sand', 'Body', [0, -0.004, (s.lead(0) + s.trail(0)) / 2]);
    if (t.options.build === 'plate') sk.bone('Spark', 'Body', [0.05, 0, 0.05]).bone('Spark2', 'Body', [-0.05, 0, 0.02]);
    return sk;
  },

  flesh(k) {
    const s = shape(k.traits), f = k.flesh, { b, h, eye, er, mouth: m } = s, n = 7;
    f.cell = 0.0138;
    f.tube({ part: 'trunk', bones: along(k), k: 0.03, keys: h.keys(14) });
    // the plate, from tip to tip
    const key = (i: number): TubeKey => {
      const v = Math.min(1, Math.abs(i) / n), P = (w: number) => new Vector3(w * s.span, s.mid(w), (s.lead(w) + s.trail(w)) / 2), way = P(Math.min(1, v + 0.04)).sub(P(Math.max(0, v - 0.04))).normalize(), c = s.lead(v) - s.trail(v), p = P(v);
      return { p: [p.x * Math.sign(i), p.y, p.z], r: [Math.max(s.thick(1), (c / 2) * Math.sqrt(Math.max(0.1, 1 - (v ? way.z : 0) ** 2))), s.thick(v)] };
    };
    // (in two halves that lie over each other in the middle, each in two lengths: what is far from a point costs it nothing)
    f.limb('Wing', 0.05, () => { for (const x of [1, -1]) for (const [a, e] of [[-1, 4], [3, n]]) f.tube({ part: 'Wing', bones: ['Body'], side: [0, 0, 1], k: 0.002, e: 2.5, cap: 0.8, keys: Array.from({ length: e - a + 1 }, (_, i) => key(x * (a + i))) }); });
    for (const q of s.fins) if (q !== s.wing) finFlesh(k, q, { thick: q.name === 'Horn' ? [0.017, 0.0105] : q.name.startsWith('Tail') ? [0.0135, 0.0088] : [0.014, 0.0088], k: q.name === 'Horn' ? 0.026 : 0.024, n: q.name === 'Horn' ? 7 : 5 });
    if (b.saw) { const [, w] = b.saw, z = h.nose, l = s.snout; f.tube({ part: 'saw', bones: ['Head'], k: 0.03, e: 2.6, keys: [[-0.04, 1.35, 0.017], [0.03, 1.02, 0.0125], [l * 0.5, 0.86, 0.0105], [l * 0.92, 0.7, 0.0098], [l, 0.5, 0.0092]].map(([d, q, t]) => ({ p: [0, h.at(z).y - 0.001, z + d] as V3, r: [w * q, t] as [number, number] })) }); }
    // where the belly's skin is, for all that is cut into it
    const low = (x: number, z: number): number => f.hit([x, -0.2, z], [0, 1, 0], 0.3)?.y ?? h.at(z).y - h.at(z).down;
    if (!b.mouth.front) m[1] = low(0, m[2]);
    s.gills = Array.from({ length: 5 }, (_, i) => { const z = lerp(b.gills[0], b.gills[1], i / 4), x = h.at(z).w * lerp(0.82, 0.52, i / 4); return [-0.5, 0, 0.5].map((q) => { const X = x + q * 0.026, zz = z + 0.007 * (1 - 4 * q * q) - 0.006 * q; return [X, low(X, zz), zz] as V3; }); });
    const nose: V3[] = [[s.wide * 0.6, 0, m[2] + 0.034], [s.wide * 0.92, 0, m[2] + 0.024]].map(([x, , z]) => [x, low(x, z), z] as V3), lipY = [-1, -0.5, 0, 0.5, 1].map((x) => low(x * s.wide, m[2] + 0.012 * x * x - 0.004));
    s.nose = nose;
    s.grin = lipY.map((y, i) => { const x = i / 2 - 1; return [x * s.wide, y + 0.001, m[2] + 0.012 * x * x - 0.004]; });
    // eyes on hills, with the hole they breathe through behind them
    f.both(() => {
      const [ex, ey, ez] = eye, top = b.eye.round > 30;
      f.ball({ part: 'trunk', bone: 'Head', at: [ex * 0.93, ey - er * 0.55, ez - er * 0.35], r: [er * 1.25, er * (top ? 1.35 : 1.15), er * 1.9], k: 0.03 });
      f.tube({ part: 'trunk', bones: ['Head'], k: 0.012, keys: [{ p: [ex * 0.9, ey + er * 0.35, ez + er * 1.5], r: er * 0.24 }, { p: [ex * 0.96, ey + er * 0.98, ez + er * 0.1], r: er * 0.42 }, { p: [ex * 0.9, ey + er * 0.35, ez - er * 1.7], r: er * 0.24 }] });
      f.dig({ cut: 'socket', at: [ex + er * 0.24, ey + (top ? er * 0.14 : 0), ez], r: er * 0.98, k: 0.005 });
      if (top) { const q0 = [ex * 0.94, 0, ez - er * 2.6], q = [q0[0], (f.hit([q0[0], 0.25, q0[2]], [0, -1, 0], 0.3) ?? { y: ey }).y, q0[2]]; f.dig({ cut: 'hole', keys: [{ p: [q[0] - er * 0.3, q[1] + 0.002, q[2] + er * 0.35], r: er * 0.36 }, { p: [q[0] + er * 0.3, q[1] - 0.003, q[2] - er * 0.4], r: er * 0.3 }], k: 0.005 }); }
    });
    // the mouth: a letter box in front, or a small grin underneath with two nostrils that everybody takes for its eyes
    if (b.mouth.front) {
      f.crease([-1, -0.5, 0, 0.5, 1].map((x) => [x * s.wide, m[1] + 0.022 - 0.004 * x * x, m[2] - 0.004 - 0.01 * x * x] as V3), 0.011, -0.005);
      f.dig({ cut: 'mouth', k: 0.006, side: [0, 0, 1], keys: [-1, -0.6, 0, 0.6, 1].map((x) => ({ p: [x * s.wide * 0.94, m[1] - 0.004 * x * x, m[2] - 0.006 - 0.008 * x * x] as V3, r: [0.052, Math.abs(x) === 1 ? 0.0062 : 0.0098] as [number, number] })) });
    } else {
      f.ball({ part: 'trunk', bone: 'Jaw', at: [0, m[1] + 0.004, m[2] - 0.022], r: [s.wide * 0.95, 0.011, 0.018], k: 0.016 });
      f.dig({ cut: 'mouth', k: 0.004, keys: [-1, -0.5, 0, 0.5, 1].map((x) => ({ p: [x * s.wide, lipY[Math.round(x * 2 + 2)] + 0.001, m[2] + 0.012 * x * x - 0.004] as V3, r: Math.abs(x) === 1 ? 0.0055 : 0.0085 })) });
      f.both(() => f.dig({ cut: 'nostril', k: 0.004, keys: [{ p: nose[0], r: 0.0078 }, { p: nose[1], r: 0.0062 }] }));
    }
    // five slits on each side of the belly, and the ribs of the shoulder girdle on top
    f.both(() => { for (let i = 0; i < 5; i++) { f.crease(s.gills[i], 0.0072, 0.0075, null); } });
    f.crease([lerp(b.head, eye[2], 0.4), 0.02, -0.12, b.tail[0]].map((z) => h.top(z)), 0.014, -0.0042, 'trunk');
    f.both(() => f.crease([0.32, 0.6, 1.05, 1.6].map((x, i) => { const X = x * h.at(0.08).w, v = X / s.span; return [X, s.mid(v) + Math.max(s.thick(v) * 0.8, h.at(0.08).up * Math.sqrt(Math.max(0, 1 - x * x))), 0.11 - 0.02 * i] as V3; }), 0.022, 0.0035));
    f.finer('y', -0.026 + Math.min(0, b.tip ?? 0), 0.026 + Math.max(0, b.tip ?? 0), 1.45);
    f.finer('z', b.head + 0.02, h.snout + (b.horns ? 0.2 : s.snout) + 0.01, 1.4);
    f.finer('z', h.end - 0.2, s.trail(0) - 0.05, 1.5);
    if (!b.mouth.front) f.finer('z', m[2] - 0.028, m[2] + 0.034, 1.9), f.finer('x', -s.wide - 0.012, s.wide + 0.012, 1.5);
    const was = f.weigh.bind(f), X = k.skel.index, B: number[][] = [[], []];
    for (const [i, n2] of ['Left', 'Right'].entries()) for (let c = 0; c < 3; c++) for (let j = 0; j < 3; j++) B[i].push(X[n2 + finBone(s.wing, c, j)]);
    const spare: Skin = new Float32Array(new Array(256).fill(0));
    f.weigh = (x, y, z, out, list, trunkOnly) => {
      const r = was(x, y, z, out, list, trunkOnly), part = r.form?.part;
      // the lower lip
      if (part === 'trunk' && z > s.joints.jaw![1] - 0.02) { const d = b.mouth.front ? (y < m[1] + 0.002 ? smoothstep(s.joints.jaw![1] - 0.02, s.joints.jaw![1] + 0.035, z) * smoothstep(s.wide * 1.25, s.wide * 0.85, Math.abs(x)) : 0) : y < 0 && z < m[2] + 0.004 ? (1 - smoothstep(0.5, 1, Math.hypot(x / (s.wide * 1.35), (z - m[2] + 0.012) / 0.034))) : 0; if (d > 0) { for (let i = 0; i < r.skin.length; i++) r.skin[i] *= 1 - d; r.skin[X.Jaw] += d; } }
      const a = Math.abs(x);
      if (trunkOnly || (part !== 'Wing' && (part !== 'trunk' || a < s.root))) return r;
      const { f: g, v } = onWing(s, x, z);
      let go = smoothstep(0, 0.17, v);
      if (part === 'Wing') { spare.fill(0); const t = was(x, y, z, spare, list, true); if (t.form) r.skin.set(spare.subarray(0, r.skin.length)); else (r.skin.fill(0), (go = 1)); }
      if (go <= 0) return r;
      for (let i = 0; i < r.skin.length; i++) r.skin[i] *= 1 - go;
      // (where the plate runs out to a point one chain has all of it, or the three would crumple it)
      const A = a / s.span, narrow = clamp((1.7 * (s.lead(A) - s.trail(A))) / (s.lead(0) - s.trail(0)) - 0.12, 0, 1), q = clamp((0.5 + (g - 0.5) * narrow) * 3 - 0.5, 0, 2), c0 = Math.min(1, Math.floor(q)), t = smoothstep(0, 1, q - c0), own = B[x > 0 ? 0 : 1], j1 = smoothstep(0.33 - 0.17, 0.33 + 0.17, v), j2 = smoothstep(0.66 - 0.17, 0.66 + 0.17, v);
      for (const [c, w] of [[c0, 1 - t], [c0 + 1, t]]) { r.skin[own[c * 3]] += go * w * (1 - j1); r.skin[own[c * 3 + 1]] += go * w * j1 * (1 - j2); r.skin[own[c * 3 + 2]] += go * w * j1 * j2; }
      return r;
    };
  },

  paint(p, c, t) {
    const s = shape(t), { b, h, eye, er, mouth: m } = s, pat = t.pattern, a = Math.abs(p.x), wing = p.part === 'Wing', { f, v } = onWing(s, p.x, p.z), fin = p.part !== 'trunk' && !wing && p.part !== 'saw' ? p.part : '', n = cloud(p.x, p.y, p.z, 0.08, t.seed), wild = (noise(p.x, p.y, p.z, 0.05, t.seed) - 0.5) * 0.3, tail = p.z < b.tail[0] - 0.02;
    // what is under the edge of the plate, or of the body where the plate ends
    const e = h.at(p.z), under = fin ? (1 - edge(p.ny, -0.3 + wild, 0.25)) * (fin === 'Horn' ? 1 - edge(p.s, 0.72, 0.1) : 1) : tail || p.part === 'saw' ? 1 - edge((p.y - e.y) / Math.max(0.006, e.down), -0.45 + wild, 0.15) : 1 - edge((p.y - (wing ? s.mid(a / s.span) : e.y)) / 0.008 + wild * 2, -0.1, 0.35), rim = wing || p.part === 'trunk' ? edge(Math.max(v, Math.abs(f - 0.5) * 2 * (v > 0 ? 1 : 0)), 0.93, 0.08) : 0;
    p.set(c.coat);
    const ink = (q: RGB, k: number) => p.mix(q, k);
    if (pat === 'shoulders') {
      p.mix(c.dark, 0.55 * edge(n, 0.52, 0.04)).mix(c.dark, 0.5 * rim);
      // two white wedges over the shoulders, their points towards the middle
      const x = a / s.span, front = lerp(0.2, 0.165, x * 2), back = 0.055 + 0.13 * smoothstep(0.02, 0.4, x) - 0.35 * Math.max(0, x - 0.36);
      ink(c.light, 0.95 * edge(p.z + wild * 0.05, Math.min(front - 0.002, back + 0.012), 0.014) * (1 - edge(p.z + wild * 0.04, front + 0.01 - 0.42 * Math.max(0, x - 0.12), 0.012)) * edge(x, 0.045 + wild * 0.05, 0.02) * (1 - edge(x, 0.47 + wild * 0.2, 0.05)) * (p.part === 'Horn' ? 0 : 1));
      if (p.z < s.trail(0) + 0.09 && !tail) ink(c.mark, 0.35 * edge(noise(p.x, p.y, p.z, 0.03, 4), 0.62, 0.05));
    } else if (pat === 'sandy') {
      // a net of darker veins, freckles, and paler blots
      const w = Math.abs(noise(p.x, p.y, p.z, 0.06, t.seed + 3) - 0.5);
      p.mix(c.mark, 0.65 * edge(n, 0.55, 0.05)).mix(c.dark, 0.42 * (1 - edge(w, 0.045, 0.035))).mix(c.dark, 0.7 * spots(p, 0.026, 0.2, t.seed)).mix(c.dark, 0.45 * rim);
      if (tail) p.mix(c.dark, 0.8 * edge(Math.sin((p.z / 0.055) * Math.PI), 0.1, 0.2));
    } else if (pat === 'bluespots') {
      p.mix(c.dark, 0.35 * edge(n, 0.56, 0.05));
      const q = cells(p.x, p.y * 0.4, p.z, 0.062, t.seed, 0.75), r = 0.2 + 0.13 * q.id;
      ink(c.dark, 0.8 * (1 - edge(q.d, r + 0.1, 0.05)));
      ink(c.mark, 1 - edge(q.d, r, 0.04));
      if (rim > 0) ink(c.mark, 0.85 * rim * edge(noise(p.x, 0, p.z, 0.03, 2), 0.35, 0.1));
      if (tail) p.set(c.coat).mix(c.mark, (1 - edge(Math.abs((p.y - e.y) / e.up), 0.45, 0.1)));
    } else if (pat === 'rings') {
      p.mix(c.dark, 0.6 * edge(n, 0.5, 0.05));
      // the further back the wider: dots, then rings
      const big = smoothstep(0.26, -0.12, p.z), q = cells(p.x, p.y * 0.4, p.z, lerp(0.034, 0.066, big), t.seed, 0.7), r = lerp(0.2, 0.33, big), on = p.z < eye[2] + 0.03 && !tail ? 1 : 0;
      ink(c.mark, on * (1 - edge(q.d, r, 0.05)));
      ink(c.coat, on * 0.95 * (1 - edge(q.d, r - 0.13, 0.05)) * (big > 0.45 && q.id > 0.3 ? 1 : 0));
      if (tail) p.mix(c.dark, 0.9);
    } else if (pat === 'marbled') {
      const w = Math.abs(cloud(p.x, p.y, p.z, 0.07, t.seed + 5) - 0.5);
      p.mix(c.mark, 0.8 * (1 - edge(w, 0.04, 0.02))).mix(c.dark, 0.75 * edge(n, 0.57, 0.03)).mix(c.dark, 0.5 * spots(p, 0.02, 0.2, t.seed)).mix(c.dark, 0.4 * rim);
    } else if (pat === 'rows') {
      p.mix(c.dark, 0.35 * edge(n, 0.55, 0.05));
      const side = Math.round((a - 0.012) / 0.034), q = ((p.z / 0.036 + side * 0.5) % 1 + 1) % 1 - 0.5, d = Math.hypot(q * 0.036, a - 0.012 - side * 0.034);
      ink(c.dark, 0.6 * (1 - edge(d, 0.0105, 0.003)));
      ink(c.mark, 1 - edge(d, 0.0075, 0.0022));
    } else p.mix(c.mark, 0.4 * edge(n, 0.56, 0.05)).mix(c.dark, 0.3 * edge(cloud(p.x, p.y, p.z, 0.05, 7), 0.6, 0.04)).mix(c.dark, 0.35 * rim);
    if (fin && fin !== 'Horn') p.mix(c.dark, 0.5 * edge(p.s, 0.66 + wild, 0.1));
    if (fin === 'Horn' && pat === 'shoulders') p.mix(c.dark, 0.6).mix(c.light, 0.9 * edge(-p.nx * Math.sign(p.x), 0.1 + wild, 0.2) * (1 - edge(p.s, 0.66 + wild, 0.1)));
    // underneath: pale, with a dark hem and blots by which each is known
    if (under > 0) {
      const q = new Spot2(c.light);
      q.mix(c.coat, 0.16 * edge(n, 0.55, 0.06));
      if (pat === 'shoulders') q.mix(c.dark, 0.85 * edge(v, 0.7 + wild * 0.5, 0.12)).mix(c.dark, 0.9 * spots(p, 0.05, 0.22, t.seed + 2) * (p.z < 0.06 ? 1 : 0) * (1 - edge(v, 0.4, 0.1)));
      else q.mix(c.coat, 0.75 * edge(Math.max(v, (f - 0.5) * 2 * (v > 0 ? 1 : 0)), 0.84 + wild * 0.4, 0.08));
      if (tail) q.mix(c.coat, 0.6);
      p.mix(q.c, under);
      if (!fin) for (let i = 0; i < 5; i++) p.tone(1 - 0.62 * (1 - edge(p.from(s.gills[i], true), 0.0042, 0.003)) * under);
    }
    // the middle line and the shoulders, in ink; thorns' feet; the pen
    if (!under && !fin && p.z < b.head) p.tone(1 - 0.22 * (1 - edge(a, 0.004 + 0.006 * noise(0, 0, p.z, 0.03, 5), 0.004)) * edge(noise(0, 0, p.z, 0.02, 8), 0.3, 0.1));
    if (wing && under < 0.5) { const r = v * 9 + f * 2.4, w = Math.abs(((r % 1) + 1) % 1 - 0.5); p.tone(1 - 0.11 * edge(v, 0.16, 0.1) * (1 - edge(w, 0.09, 0.07)) * edge(f, 0.12, 0.1) * edge(noise(p.x, 0, p.z, 0.07, 6), 0.4, 0.1)); }
    p.tone(1 - 0.16 * strokes(p, 0.09, 0.022, 0.2, 3) * (1 - under));
    if (!under && !tail) p.mix(c.light, 0.3 * (1 - edge(Math.abs(a - h.at(p.z).w * (0.52 + 0.06 * Math.sin(p.z * 20))), 0.0042 * smoothstep(0.45, 0.7, noise(0, 0, p.z, 0.05, 11)), 0.004)) * (p.z < b.head && p.z > b.tail[0] ? 1 : 0));
    // (by where they are, not by triangles: the edge of a mouth is a line)
    p.cut = null;
    if (b.mouth.front) {
      const x = p.x / s.wide, d = Math.abs(p.y - m[1] + 0.004 * x * x), tall = 0.0098 + 0.0006 - 0.0036 * smoothstep(0.6, 1, Math.abs(x)), on = p.part === 'Horn' ? 0 : (1 - edge(d, tall, 0.0012)) * (1 - edge(Math.abs(x), 0.985, 0.012)) * edge(p.z, m[2] - 0.075, 0.004);
      p.tone(1 - (p.part === 'Horn' ? 0 : 0.78) * (1 - edge(d, tall + 0.0034, 0.0012)) * (1 - edge(Math.abs(x), 1.03, 0.012)) * edge(p.z, m[2] - 0.02, 0.004)).mix(c.mouth, on).tone(1 - 0.75 * on * smoothstep(m[2] + 0.012, m[2] - 0.028, p.z));
    } else if (s.grin.length && p.ny < 0.6 && p.y < 0.01 && p.z > b.head - 0.02) {
      const d = p.from(s.grin, false), q = p.from(s.nose, true);
      p.mix(c.dark, 0.85 * (1 - edge(d, 0.0122, 0.0012))).mix(c.mouth, 1 - edge(d, 0.0089, 0.0008)).tone(1 - 0.55 * (1 - edge(d, 0.0085, 0.0006)) * edge(p.y, lerp(s.grin[2][1], s.grin[0][1], (p.x / s.wide) ** 2) + 0.004, 0.003));
      p.mix(c.dark, 1 - edge(q, 0.0098, 0.001)).tone(1 - 0.5 * (1 - edge(q, 0.0075, 0.001)));
    }
    p.tone(1 - 0.65 * Math.max(p.near(eye, er * 1.25, 0.12), p.near([-eye[0], eye[1], eye[2]], er * 1.25, 0.12)));
  },

  parts(k) {
    const s = shape(k.traits), { b, h, eye, er } = s;
    k.eye({ at: eye, r: er, dir: b.eye.dir, iris: 0.86, pupil: b.eye.round > 30 ? 0.62 : 0.6, shape: b.eye.round > 30 ? 'bar' : 'round', lid: b.eye.lid, slant: 4, rim: 0.28 });
    if (b.saw) {
      const z = h.nose, l = s.snout, n = 19, y = h.at(z).y - 0.001, w = (f: number) => b.saw![1] * lerp(1.02, 0.72, f);
      k.sides((sd) => { for (let i = 0; i < n; i++) { const f = 0.08 + (0.88 * i) / (n - 1), q = z + l * f, L = lerp(0.016, 0.024, Math.sin(f * 2.6)); k.spike('sting', [[sd * (w(f) - 0.006), y, q], [sd * (w(f) + L * 0.6), y, q + 0.002], [sd * (w(f) + L), y, q + 0.0035]], 0.0048, k.on('Head'), { steps: 3, cols: 6, tip: 0.25 }); } });
    }
    if (b.sting) stings(k, s);
    if (k.b('thorns') > 0) {
      // a row down the back, bigger over the shoulders
      const zs = Array.from({ length: Math.round(16 * k.b('thorns')) + 3 }, (_, i, A = Math.round(16 * k.b('thorns')) + 3) => lerp(0.07, h.end * 0.62, i / (A - 1)));
      zs.forEach((z, i) => { const q = h.top(z), L = 0.015 * (z > -0.15 ? 1 : 0.75) * (i % 2 ? 0.8 : 1); k.spike('sting', [[0, q[1] - 0.004, z + 0.004], [0, q[1] + L * 0.6, z], [0, q[1] + L, z - L * 0.7]], 0.0062, k.skinAt(new Vector3(...q)), { steps: 3, cols: 6, tip: 0.15 }); });
    }
    // (it has no neck: a collar goes round the root of its tail, where no fin is in the way)
    let collar = s.trail(0) - 0.03;
    for (let i = 0; i < 30 && s.fins.some((q) => q.role === 'back' && Math.abs(collar - (q.lines[0][0][2] + q.lines[0][q.lines[0].length - 1][2]) / 2) < Math.abs(q.lines[0][0][2] - q.lines[0][q.lines[0].length - 1][2]) / 2 + 0.014); i++) collar -= 0.008;
    places(k, h, { hat: b.eye.round > 30 ? eye[2] - er * 0.4 : eye[2] - 0.02, collar, girth: -0.06, saddle: 0.01, tail: Math.min(collar - 0.03, lerp(b.tail[0], h.end, 0.16)) });
    k.anchors.neck.bone = 'Tail1';
    k.anchors.neck.r = Math.max(0.036, k.anchors.neck.r);
    k.anchors.hat.r = Math.max(0.04, k.anchors.hat.r * 0.62);
    if (b.saw) k.anchor('nose', { bone: 'Head', at: [0, h.at(h.nose).y, h.nose + s.snout], up: [0, 0.3, 1], ahead: [0, 0, 1], r: 0.02 });
    sandy(k, s);
    if (k.skel.index.Spark !== undefined) for (const n of ['Spark', 'Spark2']) sparks(k, s, n);
  },
});

/** A colour that is mixed on the side. */
class Spot2 {
  c: RGB;
  constructor(c: RGB) { this.c = [...c] as RGB; }
  mix(o: RGB, k: number): this { for (let i = 0; i < 3; i++) this.c[i] += (o[i] - this.c[i]) * clamp(k, 0, 1); return this; }
}
/** One or two spears on the root of the whip, saw-edged. */
function stings(k: Kit, s: Shape): void {
  const z = lerp(s.b.tail[0], s.h.end, s.b.sting!), L = 0.12;
  for (const [o, l, x] of [[0, 1, 0.003], [0.03, 0.72, -0.003]]) {
    const q = s.h.top(z - o, 0.001), skin = k.skinAt(new Vector3(...q)), at = (f: number): Vector3 => new Vector3(x + x * f, q[1] + 0.002 + 0.02 * Math.sin(f * 1.5) * l, q[2] - f * L * l);
    k.spike('sting', [at(0), at(0.5), at(1)], 0.0066, skin, { steps: 6, cols: 7, tip: 0.05, flat: 0.6, up: new Vector3(0, 1, 0) });
    for (let i = 1; i < 8; i++) for (const g of [1, -1]) { const e = at(i / 9), w = 0.0056 * (1 - i / 11); k.spike('sting', [e.clone().add(new Vector3(g * w * 0.4, 0, -0.002)), e.clone().add(new Vector3(g * w * 1.7, 0, 0.004))], w * 0.55, skin, { steps: 2, cols: 5, tip: 0.1 }); }
  }
}
/** How high its back is at a place, by its outlines alone. */
function roof(s: Shape, x: number, z: number): number {
  const v = Math.abs(x) / s.span, l = s.lead(v), t = s.trail(v), g = Math.abs((2 * (l - z)) / Math.max(1e-4, l - t) - 1), e = s.h.at(z), u = Math.abs(x) / e.w;
  return Math.max(v < 1 && g < 1 ? s.mid(v) + s.thick(v) * Math.pow(1 - g ** 2.5, 0.4) : -0.02, u < 1 && z < s.h.nose && z > s.h.end ? e.y + e.up * Math.sqrt(1 - u * u) : -0.02);
}
/** The sand it lies under, forty times smaller than it is heaped up: over all of it but its eyes. */
function sandy(k: Kit, s: Shape): void {
  const o = k.j('Sand'), skin = k.on('Sand'), rows = 12, cols = 48, P = new Float32Array((rows + 1) * cols * 3), H = new Float32Array(P.length), zm = o[2], top = s.b.eye.round > 30;
  for (let i = 0; i <= rows; i++) for (let j = 0; j < cols; j++) {
    const a = (j / cols) * TAU, c = Math.cos(a), d = Math.sin(a), f = i / rows;
    // (out to a little beyond the edge of the plate)
    let R = 0.05;
    for (let r = 0.05; r < s.span * 1.05; r += 0.01) { const v = Math.abs(r * c) / s.span, z = zm + r * d; if (v <= 1 && z < s.lead(v) + 0.002 && z > s.trail(v) - 0.002) R = r; }
    R = (R + 0.055) * (1 + 0.05 * Math.sin(a * 5 + 1) + 0.035 * Math.sin(a * 11));
    const r = R * Math.pow(f, 0.75), x = r * c, z = zm + r * d, hill = Math.max(...[-0.03, 0, 0.03].flatMap((u) => [roof(s, x + u, z), roof(s, x, z + u)])), e = top ? smoothstep(3.4, 1.6, Math.hypot(Math.abs(x) - s.eye[0], z - s.eye[2]) / s.er) : 0, y = f >= 0.99 ? -0.055 : Math.min(e > 0 ? lerp(hill + 0.02, s.eye[1] - s.er * 0.3, e) : 9, hill + 0.02 + 0.016 * (noise(x, 0, z, 0.05, 3) - 0.4)), n = (i * cols + j) * 3;
    P.set([o[0] + (x - o[0]) / 40, o[1] + (y - o[1]) / 40, o[2] + (z - o[2]) / 40], n);
    H.set([c * f * 0.4, 1, d * f * 0.4], n);
  }
  addGrid(k.sink('sand'), rows + 1, cols, P, () => skin, { closed: true, hint: H });
  for (let i = 0; i < 26; i++) { const a = hash(i) * TAU, r = s.span * (0.75 + 0.5 * hash(i * 3.1)), q = 0.006 + 0.009 * hash(i * 7.7); k.bead('grit', [o[0] + (Math.cos(a) * r) / 40, o[1] + (0.05 * hash(i * 1.7) - 0.035) / 40, o[2] + (Math.sin(a) * r * 0.75) / 40], q / 40, skin, { rows: 4, cols: 6 }); }
}
/** Lightning, small enough to be hidden in its body. */
function sparks(k: Kit, s: Shape, bone: string): void {
  const o = new Vector3(...k.j(bone)), skin = k.on(bone), seed = bone.length;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + seed, pts = Array.from({ length: 7 }, (_, j) => { const r = s.span * (0.45 + 0.17 * j), w = a + (hash(i * 7 + j * 3 + seed) - 0.5) * 0.45; return o.clone().add(new Vector3(Math.cos(w) * r, 0.03 + (hash(i * 5 + j + seed) - 0.5) * 0.16, Math.sin(w) * r).multiplyScalar(1 / 40)); });
    sweep(k.sink('spark'), pts, (f) => (0.0075 * (1 - 0.8 * f)) / 40, skin, { cols: 4, caps: true });
  }
}
