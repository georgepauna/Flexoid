import { Vector3 } from 'three';
import { sweep } from '../../core/builder';
import { lathe } from '../../core/prims';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { alive, beatAt, bow, breathe, curlUp, drawIn, feel, fidget, gaze, jaws, lie, tail, tap } from '../clips/crawler';
import { aboard, crawl, crawler, CrawlerJoints, feelers, gloss, joints, legOf, legs, LEGS, legWide, lowest, onLegs, places, point, show, sleeve, thick, tips } from '../crawlers';
import { along, basis, bloom, both, clip, daisy, disc, frame, grooves, hoop, not, over, plant, plume, ribbon, spiral, tie, tuft, venation, Venation, WingForm, WingLayer, WingPlan, wingTint } from '../insects';
import { curve, Kit, v3 } from '../kit';
import { edge, noise } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import type { Skel, V3, YZ } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';

/** The measures that bones, flesh and wings have in common. */
function plan(t: Traits) {
  const b = (n: string) => t.body[n] ?? 1, stout = b('stout'), h = 0.062 * b('head') * (1 + 0.12 * t.toon), long = b('long'), moth = t.options.feelers === 'plume';
  return { b, stout, h, long, moth, w: b('wings'), chest: [0.058 * stout, 0.066 * stout, 0.082 * (0.6 + 0.4 * stout)] as V3, y: 0.2, hz: 0.075 * (0.6 + 0.4 * stout) + h * 0.72, eye: h * 0.62 * b('eyes') };
}
function bones(t: Traits): CrawlerJoints {
  if (t.options.form === 'caterpillar') return worm(t);
  const { b, h, long, hz, y, chest, eye, moth, w, stout } = plan(t), f = b('feelers'), H = (x: number, u: number, z: number): V3 => [x * h, y + 0.018 + u * h, hz + z * h], z0 = -chest[2] * 0.82, A = (v: number, u: number): YZ => [y + u * stout ** 0.5, z0 - v * 0.33 * long];
  const fl: V3[] = moth ? [[0.36, 0.72, 0.3], [0.95, 1.35, 0.95], [1.75, 1.7, 1.45], [2.5, 1.62, 1.75]] : [[0.26, 0.78, 0.34], [0.85, 1.9, 1.3], [1.6, 2.95, 2.4], [2.25, 3.5, 3.7]];
  return {
    body: [y, 0], head: [y + 0.012, hz - h * 0.55], abdomen: [A(0, 0.0), A(0.24, 0.004), A(0.5, -0.004), A(0.76, -0.022), A(1, -0.045)],
    eye: [h * 0.5 + eye * 0.14, y + 0.018 + h * 0.18, hz + h * 0.32],
    feelers: fl.map(([x, u, z], i) => (i ? H(lerp(fl[0][0], x, f), lerp(fl[0][1], u, f), lerp(fl[0][2], z, f)) : H(x, u, z))),
    legs: [
      { hip: [0.03 * stout, y - 0.045 * stout, 0.045], way: 50, knee: [0.075, 0.215], ankle: [0.135, 0.065], foot: 0.19, toe: 10 },
      { hip: [0.034 * stout, y - 0.05 * stout, 0.0], way: 2, knee: [0.08, 0.22], ankle: [0.15, 0.065], foot: 0.205 },
      { hip: [0.032 * stout, y - 0.045 * stout, -0.045], way: -46, knee: [0.085, 0.225], ankle: [0.165, 0.07], foot: 0.225, toe: -8 },
    ],
    wings: [0, 1].map((i) => { const p = shapes(t)[i], a = new Vector3(...p.along).normalize(), at = (u: number): V3 => { const q = new Vector3(...p.root).addScaledVector(a, u * w); return [q.x, q.y, q.z]; }; return [p.root, at(i ? 0.16 : 0.26), at(i ? 0.34 : 0.55)]; }),
    mouth: [y + 0.018 - h * 0.55, hz + h * 0.75],
  };
}

// ---- the caterpillar ---------------------------------------------------------------------------------------------------------------------------
/** Where its feet are along it: three pairs with claws, four of suckers and the pair it holds on by. */
const FEET = [0.31, 0.255, 0.2, -0.02, -0.11, -0.2, -0.29, -0.44], ROUND = 0.08;
/** The wave that carries it runs from its tail to its head: when a place of it comes down again. */
const down = (z: number): number => 0.72 * ((z + 0.44) / 0.75);
function worm(t: Traits): CrawlerJoints {
  const { b } = plan(t), l = b('long'), R = ROUND * b('stout'), y = R + 0.034, h = 0.078 * b('head') * (1 + 0.1 * t.toon), f = b('feelers'), hz = 0.36 * l;
  return {
    body: [y, 0.235 * l], head: [y + 0.012, hz - 0.02], abdomen: [0.145, 0.065, -0.015, -0.1, -0.19, -0.28, -0.37, -0.445, -0.52].map((z): YZ => [y, z * l]),
    eye: [h * 0.6, y + 0.02 + h * 0.2, hz + h * 0.72], jaws: [[h * 0.3, y + 0.012 - h * 0.6, hz + h * 0.72], [h * 0.05, y + 0.012 - h * 0.74, hz + h * 0.98]],
    feelers: [[h * 0.45, y + h * 0.75, hz + h * 0.35], [h * 0.45 + 0.055 * f, y + h * 0.75 + 0.1 * f, hz + h * 0.35 + 0.05 * f], [h * 0.45 + 0.11 * f, y + h * 0.75 + 0.16 * f, hz + h * 0.35 + 0.15 * f]],
    legs: FEET.map((z, i) => { const on = i < 3 ? 'Body' : i < 7 ? 'Abdomen' + i : 'Abdomen8', w = i < 3 ? 0.5 : 0.52; return { hip: [R * 0.1, y + R * 0.3, z * l] as V3, way: i < 3 ? 14 : i === 7 ? -16 : 0, knee: [R * 0.72, y - R * 0.1], ankle: [R * w + (i < 3 ? 0.022 : 0.014), 0.036], foot: R * w + (i < 3 ? 0.028 : 0.016), on }; }),
    mouth: [y + 0.012 - h * 0.66, hz + h * 0.85],
  };
}
/** Its back in humps as the wave goes along it, `u` in the stride; `much` of it. */
function hump(p: APose, a: ClipContext, u: number, much = 1, gait = 'walk'): void {
  const s = p.skel, l = a.body.long ?? 1, g = a.gaits[gait].down, names = ['Body', ...s.roles.back], z = [...names.map((n) => s.at[s.index[n]].z / l), -0.52], A = 0.05 * much, h = (q: number) => { const v = u - down(q), at = v - Math.floor(v), w = (at - g) / (1 - g); return w > 0 ? A * Math.pow(Math.sin(Math.PI * w), 1.4) : 0; }, th = z.slice(0, -1).map((q, i) => (Math.atan2(h(q) - h(z[i + 1]), (q - z[i + 1]) * l) * 180) / Math.PI);
  p.y += h(z[0]) / a.L;
  p.up += th[0] * 0.6;
  names.forEach((n, i) => { if (i) p.turn(n, -(th[i] - th[i - 1] * (i === 1 ? 0.6 : 1))); });
}

// ---- the wings ---------------------------------------------------------------------------------------------------------------------------------
const TILT = 24;
type Shape = Pick<WingPlan, 'front' | 'back' | 'end' | 'bays'>;
const SHAPES: Record<string, [Shape, Shape]> = {
  broad: [
    { front: [[0, 0.03], [0.2, 0.15], [0.42, 0.245], [0.6, 0.265]], back: [[0, -0.03], [0.2, -0.075], [0.4, -0.115]], end: [[0.4, -0.115], [0.5, 0.02], [0.565, 0.15], [0.6, 0.265]], bays: [7, 0.008] },
    { front: [[0, 0.03], [0.18, 0.04], [0.37, -0.02]], back: [[0, -0.03], [0.03, -0.2], [0.075, -0.35]], end: [[0.075, -0.35], [0.2, -0.395], [0.33, -0.31], [0.395, -0.17], [0.37, -0.02]], bays: [7, 0.014] },
  ],
  round: [
    { front: [[0, 0.03], [0.2, 0.17], [0.44, 0.26], [0.63, 0.2]], back: [[0, -0.03], [0.2, -0.08], [0.41, -0.14]], end: [[0.41, -0.14], [0.55, -0.05], [0.635, 0.08], [0.63, 0.2]], bays: [7, 0.006] },
    { front: [[0, 0.03], [0.2, 0.05], [0.42, -0.02]], back: [[0, -0.03], [0.02, -0.22], [0.06, -0.41]], end: [[0.06, -0.41], [0.2, -0.47], [0.37, -0.37], [0.46, -0.2], [0.42, -0.02]], bays: [7, 0.02] },
  ],
  tailed: [
    { front: [[0, 0.03], [0.2, 0.15], [0.42, 0.24], [0.6, 0.24]], back: [[0, -0.03], [0.2, -0.09], [0.4, -0.14]], end: [[0.4, -0.14], [0.51, 0.0], [0.58, 0.13], [0.6, 0.24]], bays: [7, 0.006] },
    { front: [[0, 0.03], [0.18, 0.03], [0.36, -0.05]], back: [[0, -0.03], [0.04, -0.18], [0.085, -0.34]], end: [[0.085, -0.34], [0.14, -0.41], [0.19, -0.43], [0.212, -0.52], [0.222, -0.6], [0.245, -0.635], [0.268, -0.6], [0.262, -0.52], [0.262, -0.415], [0.34, -0.34], [0.395, -0.2], [0.36, -0.05]], bays: [9, 0.01] },
  ],
  narrow: [
    { front: [[0, 0.03], [0.22, 0.13], [0.46, 0.2], [0.66, 0.17]], back: [[0, -0.03], [0.2, -0.05], [0.4, -0.08]], end: [[0.4, -0.08], [0.54, 0.0], [0.64, 0.085], [0.66, 0.17]] },
    { front: [[0, 0.03], [0.18, 0.03], [0.36, -0.04]], back: [[0, -0.03], [0.04, -0.12], [0.1, -0.24]], end: [[0.1, -0.24], [0.2, -0.27], [0.32, -0.2], [0.375, -0.12], [0.36, -0.04]] },
  ],
  hawk: [
    { front: [[0, 0.035], [0.22, 0.14], [0.48, 0.17], [0.72, 0.08]], back: [[0, -0.035], [0.14, -0.1], [0.27, -0.2]], end: [[0.27, -0.2], [0.42, -0.13], [0.6, -0.03], [0.72, 0.08]] },
    { front: [[0, 0.03], [0.16, 0.0], [0.33, -0.11]], back: [[0, -0.03], [0.03, -0.14], [0.07, -0.25]], end: [[0.07, -0.25], [0.17, -0.3], [0.28, -0.24], [0.34, -0.17], [0.33, -0.11]], bays: [6, 0.008] },
  ],
  delta: [
    { front: [[0, 0.04], [0.2, 0.14], [0.42, 0.17], [0.6, 0.1]], back: [[0, -0.04], [0.14, -0.13], [0.28, -0.23]], end: [[0.28, -0.23], [0.43, -0.18], [0.56, -0.06], [0.6, 0.1]], bays: [8, 0.007] },
    { front: [[0, 0.03], [0.17, 0.0], [0.34, -0.1]], back: [[0, -0.03], [0.02, -0.18], [0.06, -0.31]], end: [[0.06, -0.31], [0.19, -0.37], [0.32, -0.3], [0.37, -0.2], [0.34, -0.1]], bays: [6, 0.012] },
  ],
  streamer: [
    { front: [[0, 0.035], [0.2, 0.17], [0.42, 0.26], [0.6, 0.215]], back: [[0, -0.03], [0.2, -0.08], [0.38, -0.13]], end: [[0.38, -0.13], [0.47, 0.0], [0.52, 0.11], [0.6, 0.215]] },
    { front: [[0, 0.03], [0.18, 0.03], [0.34, -0.08]], back: [[0, -0.03], [0.03, -0.18], [0.06, -0.34]], end: [[0.06, -0.34], [0.085, -0.47], [0.11, -0.62], [0.15, -0.78], [0.215, -0.93], [0.275, -0.98], [0.275, -0.92], [0.235, -0.8], [0.205, -0.66], [0.205, -0.52], [0.255, -0.4], [0.33, -0.25], [0.34, -0.08]] },
  ],
};
/** The plans of the fore and the hind wing: the sheet the design is laid out on. */
function shapes(t: Traits): [WingPlan, WingPlan] {
  const { w, chest, y } = plan(t), S = SHAPES[t.options.wing] ?? SHAPES.broad, q = (p: YZ[]): YZ[] => p.map(([a, b]) => [a * w, b * w]), c = Math.cos((TILT * Math.PI) / 180), u = Math.sin((TILT * Math.PI) / 180);
  return S.map((s, i): WingPlan => ({ root: [chest[0] * 0.5, y + chest[1] * (i ? 0.7 : 0.82), i ? -chest[2] * 0.36 : chest[2] * 0.22], along: [c, u - (i ? 0.03 : 0), 0], ahead: [0, 0, 1], front: q(s.front), back: q(s.back), end: q(s.end), bays: s.bays && [s.bays[0], s.bays[1] * w], camber: 0.02 * w, folds: [i ? 7 : 7, 0.0035] })) as [WingPlan, WingPlan];
}
interface Design { ground: string; layers: WingLayer[]; veins: Venation; vein: number }
type Fn = WingLayer['f'];
/** A band across the wing at `at` (0 the root, 1 the edge), `half` wide in units, bent by `bend`. */
const across = (at: number, half: number, long: number, bend: (s: number) => number = () => 0): Fn => (q) => Math.abs(q.v - at - bend(q.s)) * long - half;
const FORE = [0.14, 0.28, 0.42, 0.56, 0.7, 0.84], HIND = [0.1, 0.24, 0.38, 0.52, 0.66, 0.82];
const DESIGNS: Record<string, (w: WingForm, z: number, hind: boolean) => Design> = {
  /** Fire with black glazing bars, and two rows of white dots on the border. */
  monarch(w, z, hind) {
    const V = hind ? venation(HIND, { lo: 0.34, hi: 0.7, to: 0.5 }) : venation(FORE, { lo: 0.4, hi: 0.78, to: 0.54 }), l: WingLayer[] = [];
    l.push({ on: 'edge', f: (q) => q.rim - 0.056 * z }, { on: 'edge', f: (q) => (hind ? q.aft : q.fore) - 0.016 * z });
    if (!hind) l.push({ on: 'edge', f: (q) => (0.7 + 0.12 * (1 - q.s) - q.v) * 0.6 * z + Math.max(0, 0.56 - q.s) * 0.9 * z });
    for (let k = 0; k < V.cells; k++) for (const [v, r] of [[0.905, 0.0085], [0.955, 0.0072]]) for (const d of [-0.24, 0.24]) { const m = V.mid(k, v); l.push({ on: 'spot', f: disc(w, m.s + d * m.w, v, r * z) }); }
    if (!hind) for (const [s, v, a, b] of [[0.66, 0.79, 0.026, 0.013], [0.8, 0.75, 0.03, 0.013], [0.91, 0.72, 0.024, 0.009], [0.74, 0.86, 0.013, 0.01], [0.88, 0.84, 0.015, 0.01]]) l.push({ on: 'mark', f: disc(w, s, v, [a * z, b * z], 28) });
    return { ground: 'wing', layers: [{ on: 'wing', tone: 1.18, face: -1, f: () => -1 }, ...l], veins: V, vein: 0.0052 };
  },
  /** Blue that is only light, in a black frame; shut, it is dead leaves with eyes on them. */
  morpho(w, z, hind) {
    const V = hind ? venation(HIND, { lo: 0.34, hi: 0.7, to: 0.42 }) : venation(FORE, { lo: 0.4, hi: 0.78, to: 0.5 }), l: WingLayer[] = [{ on: 'wing', tone: 0.78, f: (q) => (q.v - 0.26) * 0.5 * z }];
    l.push({ on: 'mark', f: across(hind ? 0.55 : 0.52, 0.075 * z, 0.55 * z, (s) => 0.03 * Math.cos(s * 9)) });
    // (rays of the deeper blue along the veins, so that it glitters)
    for (const r of V.lines.slice(3)) l.push({ on: 'wing', tone: 0.9, f: (() => { const d = w.from(r); return (q) => d(q) - 0.0085 * z * (1.3 - q.v); })() });
    l.push({ on: 'edge', f: (q) => q.rim - (hind ? 0.045 : 0.034 + 0.075 * Math.pow(q.s, 3)) * z }, { on: 'edge', f: (q) => q.fore - (hind ? 0.014 : 0.015) * z });
    for (let k = 0; k < V.cells; k++) { const m = V.mid(k, hind ? 0.935 : 0.95); l.push({ on: 'spot', f: disc(w, m.s, hind ? 0.935 : 0.95, (hind ? 0.0085 : 0.007) * z) }); }
    if (!hind) l.push({ on: 'spot', f: disc(w, 0.93, 0.66, [0.02 * z, 0.0095 * z], 20) }, { on: 'spot', f: disc(w, 0.9, 0.86, 0.0125 * z) }, { on: 'spot', f: disc(w, 0.74, 0.88, 0.0095 * z) });
    for (const g of l) g.face = 1;
    const eyes: [number, number, number][] = hind ? [[0.2, 0.72, 0.036], [0.47, 0.74, 0.045], [0.84, 0.66, 0.058]] : [[0.3, 0.76, 0.045], [0.56, 0.77, 0.034], [0.8, 0.77, 0.042]];
    l.push({ on: 'under', face: -1, f: () => -1 }, { on: 'under', tone: 0.68, face: -1, f: across(0.36, 0.045 * z, 0.55 * z, (s) => 0.05 * Math.sin(s * 11)) }, { on: 'pale', face: -1, f: across(0.46, 0.006 * z, 0.55 * z, (s) => 0.05 * Math.sin(s * 11)) }, { on: 'under', tone: 0.62, face: -1, f: (q) => q.rim - 0.04 * z }, { on: 'pale', face: -1, f: (q) => Math.abs(q.rim - 0.045 * z) - 0.005 * z });
    for (const [s, v, r] of eyes) l.push({ on: 'edge', face: -1, f: disc(w, s, v, (r + 0.009) * z) }, { on: 'ring', face: -1, f: disc(w, s, v, r * z) }, { on: 'edge', face: -1, f: disc(w, s, v, r * 0.62 * z) }, { on: 'spot', face: -1, f: disc(w, s + 0.012, v - 0.02, r * 0.2 * z) });
    return { ground: 'wing', layers: l, veins: V, vein: 0.0026 };
  },
  /** Butter with black leading, a blue border and a red eye by each tail. */
  swallowtail(w, z, hind) {
    const V = hind ? venation([0.09, 0.2, 0.33, 0.62, 0.76, 0.88], { lo: 0.32, hi: 0.72, to: 0.45 }) : venation(FORE, { lo: 0.4, hi: 0.78, to: 0.54 }), l: WingLayer[] = [];
    for (const r of V.lines) { const d = w.from(r); l.push({ on: 'edge', f: (q) => d(q) - (hind ? 0.0035 : 0.0062) * z }); }
    if (hind) {
      l.push({ on: 'edge', f: (q) => q.aft - (0.03 + 0.03 * q.v) * z }, { on: 'edge', f: (q) => q.v * 0.5 * z - 0.05 * z }, { on: 'edge', f: (q) => Math.min(q.rim - 0.082 * z, (0.985 - q.v) * z) });
      for (let k = 0; k < V.cells; k++) { const m = V.mid(k, 0.8), o = V.mid(k, 0.935); if (k !== 3) l.push({ on: 'blue', f: both(disc(w, m.s, 0.8, [0.028 * z, 0.024 * z]), (q) => 0.045 * z - q.rim) }, { on: 'wing', f: both(disc(w, o.s, 0.965, [0.026 * z, 0.0165 * z]), (q) => 0.006 * z - q.rim) }); }
      l.push({ on: 'edge', f: disc(w, 0.1, 0.83, 0.05 * z) }, { on: 'blue', f: disc(w, 0.12, 0.8, 0.037 * z) }, { on: 'ring', f: both(disc(w, 0.075, 0.86, 0.034 * z), (q) => 0.004 * z - q.rim) });
    } else {
      l.push({ on: 'edge', f: (q) => q.v * 0.6 * z - (0.13 + 0.06 * q.s) * z }, { on: 'edge', f: (q) => q.fore - 0.012 * z }, { on: 'edge', f: (q) => q.rim - 0.07 * z }, { on: 'wing', tone: 0.8, f: (q) => Math.abs(q.rim - 0.062 * z) - 0.0055 * z });
      l.push({ on: 'edge', f: disc(w, 0.7, 0.4, [0.02 * z, 0.05 * z], 30) }, { on: 'edge', f: disc(w, 0.72, 0.55, [0.017 * z, 0.05 * z], 30) }, { on: 'edge', f: disc(w, 0.9, 0.7, [0.018 * z, 0.045 * z], 30) });
      for (let k = 0; k < V.cells; k++) { const o = V.mid(k, 0.93); l.push({ on: 'wing', f: disc(w, o.s, 0.94, [0.0085 * z, 0.024 * z], 24) }); }
    }
    return { ground: 'wing', layers: l, veins: V, vein: 0.0042 };
  },
  peacock(w, z, hind) {
    const V = hind ? venation(HIND, { lo: 0.34, hi: 0.7, to: 0.46 }) : venation(FORE, { lo: 0.4, hi: 0.78, to: 0.5 }), l: WingLayer[] = [];
    l.push({ on: 'wing', tone: 0.8, f: (q) => (q.v - 0.24) * 0.5 * z });
    l.push({ on: 'edge', f: (q) => q.rim - 0.03 * z }, { on: 'edge', tone: 1.6, f: (q) => Math.abs(q.rim - 0.036 * z) - 0.005 * z });
    if (hind) {
      const [s, v] = [0.74, 0.7];
      l.push({ on: 'pale', f: disc(w, s, v, 0.1 * z) }, { on: 'edge', f: disc(w, s, v, 0.08 * z) }, { on: 'blue', f: both(disc(w, s, v, 0.056 * z), not(disc(w, s + 0.03, v - 0.08, 0.034 * z))) }, { on: 'pale', f: disc(w, s - 0.05, v + 0.06, [0.02 * z, 0.008 * z], 60) });
    } else {
      const [s, v] = [0.8, 0.81];
      // along its front edge: black, yellow, black, and the eye itself
      l.push({ on: 'mark', f: (q) => q.fore - 0.012 * z }, { on: 'edge', f: disc(w, 0.93, 0.32, [0.05 * z, 0.036 * z], 28) }, { on: 'mark', f: disc(w, 0.91, 0.455, [0.034 * z, 0.042 * z], 28) }, { on: 'edge', f: disc(w, 0.9, 0.58, [0.042 * z, 0.05 * z], 28) });
      l.push({ on: 'mark', f: disc(w, s, v, 0.092 * z) }, { on: 'edge', f: disc(w, s, v, 0.076 * z) }, { on: 'blue', f: both(disc(w, s, v, 0.068 * z), (q) => (v + 0.01 - q.v) * 0.6 * z) }, { on: 'wing', tone: 0.92, f: disc(w, s, v - 0.015, 0.05 * z) });
      for (const [a, b, r] of [[0.62, 0.93, 0.011], [0.52, 0.87, 0.0105], [0.4, 0.85, 0.01], [0.28, 0.86, 0.009]]) l.push({ on: 'pale', f: disc(w, a, b, r * z) });
    }
    for (const g of l) g.face = 1;
    l.unshift({ on: 'under', face: -1, f: () => -1 }, { on: 'under', tone: 0.72, face: -1, f: (q) => q.v - 0.52 - 0.05 * Math.sin(q.s * 17) }, { on: 'under', tone: 1.35, face: -1, f: (q) => Math.abs(q.v - 0.56 - 0.05 * Math.sin(q.s * 17)) - 0.014 }, { on: 'under', tone: 0.6, face: -1, f: (q) => Math.abs(q.v - 0.82 - 0.03 * Math.sin(q.s * 23)) - 0.02 });
    return { ground: 'wing', layers: l, veins: V, vein: 0.0028 };
  },
  /** White as paper: a dipped corner and two ink blots. */
  white(w, z, hind) {
    const V = hind ? venation(HIND, { lo: 0.34, hi: 0.7, to: 0.5 }) : venation(FORE, { lo: 0.4, hi: 0.78, to: 0.54 }), l: WingLayer[] = [{ on: 'pale', f: (q) => (q.v - 0.17) * 0.5 * z }];
    if (hind) l.push({ on: 'edge', face: 1, f: disc(w, 0.95, 0.66, [0.022 * z, 0.032 * z], 10) }, { on: 'under', face: -1, f: () => -1 });
    else l.push({ on: 'edge', f: (q) => 0.74 * z - (q.x * 0.9 + q.y * 1.35 + 0.02 * z * Math.sin(q.s * 40)) }, { on: 'edge', f: disc(w, 0.56, 0.7, [0.03 * z, 0.034 * z]) }, { on: 'edge', f: disc(w, 0.2, 0.7, [0.03 * z, 0.032 * z]) }, { on: 'under', face: -1, f: (q) => 0.72 * z - (q.x * 0.9 + q.y * 1.35) });
    for (const r of V.lines.slice(3)) { const d = w.from(r); l.push({ on: hind ? 'under' : 'pale', tone: hind ? 0.8 : 1, face: hind ? -1 : undefined, f: (q) => d(q) - 0.0075 * z * (hind ? 1 : 1.2 - q.v) }); }
    return { ground: 'wing', layers: l, veins: V, vein: 0.0028 };
  },
  /** Windows with a frame round them. */
  glasswing(w, z, hind) {
    const V = hind ? venation([0.12, 0.3, 0.48, 0.66, 0.84], { lo: 0.36, hi: 0.72, to: 0.46 }) : venation([0.16, 0.32, 0.48, 0.64, 0.82], { lo: 0.4, hi: 0.78, to: 0.5 }), l: WingLayer[] = [];
    l.push({ on: '', sink: 'pane', f: (q) => Math.max((hind ? 0.036 : 0.044) * z - q.rim, 0.02 * z - q.fore, 0.014 * z - q.aft, 0.012 * z - Math.hypot(q.x, q.y)) });
    if (!hind) l.push({ on: 'wing', tone: 0.8, f: across(0.68, 0.05 * z, 0.62 * z, (s) => 0.05 * (1 - s)) }, { on: 'spot', f: both(across(0.655, 0.024 * z, 0.62 * z, (s) => 0.05 * (1 - s)), (q) => (0.42 - q.s) * z) });
    l.push({ on: 'edge', f: (q) => q.rim - 0.011 * z }, { on: 'edge', f: (q) => q.fore - 0.007 * z });
    for (let k = 0; k < V.cells; k++) { const m = V.mid(k, 0.94); l.push({ on: 'spot', f: disc(w, m.s, 0.945, 0.0075 * z) }); }
    return { ground: 'wing', layers: l, veins: V, vein: 0.0036 };
  },
  /** Chocolate marbled with cream over orange petticoats with blue spots. */
  tiger(w, z, hind) {
    const V = hind ? venation(HIND, { lo: 0.34, hi: 0.7, to: 0.5 }) : venation(FORE, { lo: 0.4, hi: 0.78, to: 0.54 }), l: WingLayer[] = [];
    if (hind) for (const [s, v, r] of [[0.18, 0.55, 0.036], [0.3, 0.82, 0.042], [0.55, 0.5, 0.04], [0.58, 0.84, 0.045], [0.84, 0.78, 0.04], [0.87, 0.44, 0.03]]) l.push({ on: 'edge', f: disc(w, s, v, (r + 0.008) * z) }, { on: 'blue', f: disc(w, s, v, (r - 0.006) * z) });
    else {
      const lines: YZ[][] = [[[1, 0.17], [0.6, 0.24], [0, 0.2]], [[1, 0.42], [0.62, 0.5], [0.3, 0.4], [0, 0.46]], [[1, 0.7], [0.72, 0.66], [0.4, 0.78], [0, 0.72]], [[0.62, 0.5], [0.72, 0.66]], [[0.3, 0.4], [0.4, 0.78]], [[0.72, 0.66], [0.8, 0.86], [0.7, 1]], [[0.4, 0.78], [0.42, 0.9], [0.3, 1]], [[0.6, 0.24], [0.62, 0.5]]];
      for (const r of lines) { const d = w.from(r); l.push({ on: 'pale', f: (q) => d(q) - 0.0135 * z * (0.8 + 0.4 * Math.sin(q.x * 40 + q.y * 31)) }); }
    }
    l.push({ on: hind ? 'wing' : 'pale', tone: hind ? 0.8 : 1, f: (q) => q.rim - 0.011 * z });
    return { ground: hind ? 'wing' : 'mark', layers: l, veins: V, vein: 0.0024 };
  },
  /** Pale green, with a wine-red front edge and four half shut eyes. */
  luna(w, z, hind) {
    const V = hind ? venation([0.1, 0.26, 0.5, 0.74, 0.88], { lo: 0.34, hi: 0.72, to: 0.45 }) : venation(FORE, { lo: 0.4, hi: 0.78, to: 0.5 }), l: WingLayer[] = [{ on: 'wing', tone: 1.12, f: (q) => (q.v - 0.3) * 0.5 * z }, { on: 'pale', f: (q) => q.rim - 0.013 * z }, { on: 'wing', tone: 0.86, f: hind ? (q) => Math.abs(q.rim - 0.034 * z) - 0.004 * z : across(0.76, 0.0045 * z, 0.6 * z, (s) => 0.012 * Math.sin(s * 30)) }], [s, v] = hind ? [0.72, 0.5] : [0.74, 0.52];
    l.push({ on: 'edge', f: disc(w, s, v, [0.045 * z, 0.037 * z], 30) }, { on: 'mark', f: disc(w, s - 0.012, v + 0.012, [0.037 * z, 0.029 * z], 30) }, { on: 'spot', f: disc(w, s - 0.022, v + 0.02, [0.021 * z, 0.013 * z], 30) });
    if (!hind) { const d = w.from([[1, 0.4], [0.88, 0.47], [0.76, 0.51]]); l.push({ on: 'edge', f: (q) => d(q) - 0.006 * z }, { on: 'edge', f: (q) => q.fore - 0.019 * z }, { on: 'pale', f: (q) => Math.abs(q.fore - 0.0205 * z) - 0.003 * z }); }
    return { ground: 'wing', layers: l, veins: V, vein: 0.003 };
  },
  /** Bark and moonlight in waves, over a yellow hind wing with two bands. */
  deathshead(w, z, hind) {
    const V = hind ? venation(HIND, { lo: 0.34, hi: 0.7, to: 0.5 }) : venation(FORE, { lo: 0.4, hi: 0.78, to: 0.5 }), l: WingLayer[] = [], wavy = (n: number, m: number) => (s: number) => m * Math.sin(s * n) + m * 0.5 * Math.sin(s * n * 2.3 + 1);
    if (hind) l.push({ on: 'edge', f: across(0.6, 0.017 * z, 0.33 * z, wavy(9, 0.03)) }, { on: 'edge', f: across(0.84, 0.028 * z, 0.33 * z, wavy(12, 0.03)) });
    else {
      l.push({ on: 'mark', f: across(0.24, 0.035 * z, 0.66 * z, wavy(12, 0.035)) }, { on: 'pale', f: across(0.3, 0.006 * z, 0.66 * z, wavy(12, 0.035)) }, { on: 'edge', tone: 1.7, f: across(0.5, 0.045 * z, 0.66 * z, wavy(15, 0.03)) }, { on: 'pale', f: across(0.66, 0.008 * z, 0.66 * z, wavy(18, 0.03)) }, { on: 'mark', f: across(0.735, 0.03 * z, 0.66 * z, wavy(18, 0.03)) }, { on: 'edge', tone: 1.5, f: across(0.88, 0.02 * z, 0.66 * z, wavy(26, 0.02)) }, { on: 'pale', f: disc(w, 0.66, 0.47, 0.0115 * z) });
      for (const r of V.lines.slice(3)) { const d = w.from(r); l.push({ on: 'mark', f: both((q) => d(q) - 0.0035 * z, (q) => (0.72 - q.v) * z) }); }
    }
    const under: WingLayer[] = [{ on: 'wing', face: -1, f: () => -1 }, { on: 'edge', tone: 1.6, face: -1, f: across(0.62, 0.012 * z, 0.5 * z, wavy(10, 0.03)) }, { on: 'edge', tone: 1.6, face: -1, f: (q) => q.rim - 0.05 * z }];
    return { ground: hind ? 'wing' : 'edge', layers: [...l.map((g) => ({ ...g, face: 1 as const })), ...under], veins: V, vein: 0.0028 };
  },
};

const BIG = 30;
const crawlerMouth = (s: Skel): V3 => { const j = s.j('LeftJaw'); return [0, j[1], j[2]]; };
const tipOf = (k: Kit): V3 => onLegs(bones(k.traits), 1.3 * plan(k.traits).b('legs')).feelers![3];
function sweepTongue(k: Kit, pts: V3[], skin: (f: number) => Float32Array): void {
  sweep(k.sink('tongue'), pts.map((p) => new Vector3(...p)), (f) => 0.0068 * lerp(1.1, 0.6, f), (_p, f) => skin(f), { cols: k.n(7), caps: true, up: new Vector3(1, 0, 0) });
}
function paintWings(k: Kit): void {
  const t = k.traits, { w } = plan(t);
  shapes(t).forEach((p, i) => {
    const form = new WingForm(p), d = (DESIGNS[t.options.design] ?? DESIGNS.monarch)(form, w, i === 1);
    form.draw(k, { bone: i ? 'Hind' : 'Wing', tip: i ? 'HindTip' : 'WingTip', fold: 0.55, ground: d.ground, layers: d.layers, veins: d.veins.lines, vein: 'vein', r: [d.vein * 0.7, d.vein] });
  });
}
function wormFlesh(k: Kit): void {
  const f = k.flesh, t = k.traits, { b } = plan(t), l = b('long'), R = ROUND * b('stout'), y = k.j('Body')[1], h = 0.078 * b('head') * (1 + 0.1 * t.toon), hz = 0.36 * l;
  f.cell = 0.0105;
  const n = ['Body', ...k.skel.roles.back], z0 = 0.33 * l, z1 = -0.5 * l, N = 11;
  // a string of soft beads
  const keys = Array.from({ length: N * 2 + 1 }, (_, i) => { const v = i / (N * 2), z = lerp(z0, z1, v), end = Math.min(1, 0.72 + 2.6 * v, 0.55 + 3.2 * (1 - v)), r = R * end * (i % 2 ? 1.045 : 0.945); return { p: [0, y, z] as V3, r: [r, r * 1.02, r * 0.94] as V3 }; });
  f.tube({ part: 'worm', bones: n, k: 0.012, cap: 0.7, keys });
  grooves(k, 'worm', Array.from({ length: N - 1 }, (_, i) => ({ y, z: lerp(z0, z1, (i + 1) / N), w: R * 1.08, up: R * 1.1, down: R * 1.02 })), 0.009, 0.0075);
  f.ball({ part: 'head', bone: 'Head', at: [0, y + 0.02, hz + h * 0.35], r: [h, h * 0.98, h * 0.86], k: 0.012 });
  f.crease([[0, y + 0.02 + h * 1.0, hz + h * 0.3], [0, y + 0.02 + h * 0.62, hz + h * 1.02], [0, y + 0.01 + h * 0.1, hz + h * 1.24]], 0.007, 0.006, 'head');
  const [a, c] = [k.j('LeftJaw'), [0.006, y + 0.012 - h * 0.74, hz + h * 0.98] as V3];
  f.both(() => f.limb('jaw', 0.005, () => f.tube({ part: 'jaw', bones: ['LeftJaw'], k: 0.005, keys: [{ p: [a[0], a[1] + 0.004, a[2] - 0.008], r: 0.015 }, { p: c, r: thick(k, 0.007) }] })));
  legs(k, (i) => (i < 3 ? { ...LEGS.insect, r: 0.015 * b('stout'), coxa: 0 } : { r: 0.026 * b('stout'), femur: [[-0.2, 1], [1, 1]], tibia: [[0, 1], [1.02, 0.92]], foot: [[0, 0.9], [0.6, 1.02], [1, 1.0]], coxa: 0 }));
}
function wormParts(k: Kit): void {
  const t = k.traits, { b } = plan(t), h = 0.078 * b('head') * (1 + 0.1 * t.toon), l = b('long'), R = ROUND * b('stout'), y = k.j('Body')[1];
  k.anchor('eye', { bone: 'Head', at: k.j('LeftEye'), ahead: [0.55, 0.12, 0.85], r: h * 0.42 * b('eyes') });
  k.eye({ at: k.j('LeftEye'), r: (h * 0.42 * b('eyes')) / (1 + 0.12 * t.toon), dir: [0.55, 0.12, 0.85], iris: 0.72, pupil: 0.6, lid: 12, rim: 0.14, glint: 0.3 });
  feelers(k, 'feeler', [0.0085, 0.004], { pieces: 5, knob: 0.12 });
  // a second pair at its other end, to keep people guessing
  k.sides((s) => k.spike('feeler', [[0.03 * s, y + R * 0.8, -0.4 * l], [0.055 * s, y + R * 1.5, -0.43 * l], [0.075 * s, y + R * 2, -0.5 * l]], 0.0085, k.on('Abdomen7'), { tip: 0.4, cols: 7 }));
  const fur = b('fur');
  if (fur > 1.02) tuft(k, (p) => (p.part === 'worm' && p.n.y > -0.3 ? 1 : 0), { len: 0.05 * (fur - 0.6), wide: 0.008, gap: 0.03, rise: 0.8 });
  const m = k.j('Silk');
  k.cord('silk', [m, [m[0], m[1] + 0.02, m[2]], [m[0], m[1] + 0.04, m[2]]], 0.0035, k.on('Silk'), { cols: 5 });
  leaf(k);
  k.anchor('girth', { bone: 'Body', at: [0, y, 0.2 * l], r: R });
  k.anchor('saddle', { bone: 'Body', at: k.flesh.hit([0, y, 0.2 * l], [0, 1, 0])!, r: R });
  places(k, {});
}
/** The leaf it eats, on its edge before it: small until it is wanted. */
function leaf(k: Kit): void {
  const c = new Vector3(...k.j('Leaf')), hz = k.j('Head')[2], s = k.on('Leaf'), up = new Vector3(1, 0, 0), P = (y: number, z: number, x = 0) => new Vector3(x, y, z).sub(c).multiplyScalar(1 / BIG).add(c), line = [P(-0.01, hz + 0.34), P(0.1, hz + 0.27), P(0.23, hz + 0.2), P(0.34, hz + 0.22)];
  k.spike('stem', line, 0.1 / BIG, s, { flat: 0.09, tip: 0.05, cols: 10, steps: 12, up });
  k.cord('silk', [line[0], line[1], line[2], line[3]], [0.007 / BIG, 0.0105 / BIG], s, { cols: 5, up });
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------
/** The wings, all four: `up` degrees over level, `back` swept back; the hind ones may be said apart; `flex` bends their outer halves up. */
function spread(p: APose, up: number, o: { back?: number; hind?: number; hindBack?: number; flex?: number; side?: 1 | -1 } = {}): APose {
  const { back = 0, hind = up, hindBack = back * 0.45, flex = 0 } = o;
  for (const [n, g] of [['Left', 1], ['Right', -1]] as const) if (!o.side || o.side === g) p.turn(n + 'Wing', 0, back * g, (up - TILT) * g).turn(n + 'Hind', 0, hindBack * g, (hind - TILT) * g).turn(n + 'WingTip', 0, 0, flex * g).turn(n + 'HindTip', 0, 0, flex * 0.8 * g);
  return p;
}
/** Shut as this one shuts them (1): upright, back to back, or flat over its body like a roof; 0 spread as `open` says. */
function fold(p: APose, a: ClipContext, k: number, open = 30, flex = 0): APose {
  return a.options.rest === 'flat' ? spread(p, lerp(open, 9, k), { back: 50 * k, hind: lerp(open, 3, k), hindBack: 27 * k, flex }) : spread(p, lerp(open, 85, k), { back: 6 * k, hind: lerp(open, 87, k), hindBack: 0, flex });
}
/** How far shut they are in the plan's clips. */
const SHUT: Record<string, number | ((t: number, u: number) => number)> = {
  LookAround: (_t, u) => 0.62 + 0.08 * wave(u), Alert: 0.8, Walk: (_t, u) => 0.72 + 0.07 * wave(u * 2), Run: (_t, u) => 0.4 + 0.22 * wave(u * 2), WalkBack: 0.8, TurnLeft: 0.66, TurnRight: 0.66, SideLeft: 0.66, SideRight: 0.66, Sneak: 0.98,
  SitDown: (t) => lerp(0.6, 0.8, ramp(t, 0.1, 0.9)), Sit: (_t, u) => 0.8 + 0.05 * wave(u), StandUp: (t) => lerp(0.8, 0.6, ramp(t, 0.1, 0.8)), LieDown: (t) => lerp(0.6, 1, ramp(t, 0.3, 1.3)), Lie: (_t, u) => 1 - 0.05 * (1 + wave(u)), FallAsleep: 1, Sleep: 1, GetUp: (t) => lerp(1, 0.6, ramp(t, 0.3, 1.1)),
  EatStart: (t) => lerp(0.6, 0.85, ramp(t, 0.1, 0.7)), Eat: (_t, u) => 0.85 + 0.07 * wave(u), EatEnd: (t) => lerp(0.85, 0.6, ramp(t, 0.1, 0.7)), Drink: (_t, u) => 0.85 + 0.07 * wave(u), Groom: (_t, u) => 0.7 + 0.06 * wave(u),
  Scared: (t) => 1 - 0.02 * (1 + wave(t * 12.5)), Stretch: (t) => 0.6 - 0.95 * hold(t, 0.2, 0.9, 1.4, 2.4), ShakeOff: (t) => 0.6 + 0.3 * hold(t, 0.1, 0.25, 0.9, 1.1) * wave(t * 7),
  Happy: (_t, u) => 0.42 + 0.42 * wave(u * 2 + 0.1), Attack: (t) => 0.6 + 0.35 * hold(t, 0, 0.26, 0.29, 0.4) - 0.7 * hold(t, 0.3, 0.44, 0.6, 1), Hurt: (t) => 0.6 - 0.6 * keys(t, [[0, 0], [0.09, 1], [0.3, 0.6], [0.75, 0]]), Jump: (t) => 0.6 + 0.35 * hold(t, 0.1, 0.3, 0.34, 0.42) - 0.9 * hold(t, 0.38, 0.5, 0.56, 0.7) + 0.3 * hold(t, 0.62, 0.74, 0.78, 0.9) - 0.6 * hold(t, 0.84, 0.94, 1.0, 1.2),
};
function held(p: APose, t: number, u: number, a: ClipContext, name: string): void {
  if (!p.skel.has('LeftWing')) return;
  const k = SHUT[name] ?? 0.6;
  fold(p, a, typeof k === 'number' ? k : k(t, u));
}
/** One beat and all that goes with it: the body goes up as the wings go down. `b` rounds of the beat. */
function flap(p: APose, b: number, k = 1, from = 78, to = -20): void {
  const v = beatAt(b, 1), late = beatAt(b - 0.06, 1);
  spread(p, lerp(60, lerp(to, from, (v + 1) / 2), k), { back: -7 * v * k, hind: lerp(60, lerp(to + 4, from, (late + 1) / 2), k), hindBack: 3 * v * k, flex: 17 * k * wave(b) });
  p.y += 0.13 * k * wave(b - 0.12);
  p.up += 5 * k * wave(b - 0.2);
  tail(p, { up: -9 * k * wave(b - 0.3), curl: 5 * k * wave(b - 0.35) });
}
const HIGH = 2.3;
/** In the air its legs are let go and trail. */
function trail(p: APose, k: number, n = 0): void { for (const [s, d] of [['L', 0], ['R', 5]] as const) for (let i = 1; i <= 3; i++) point(p, s + i, k, { way: [56, -20, -62][i - 1], up: [-48, -62, -50][i - 1] + d + 4 * n, far: [0.5, 0.6, 0.76][i - 1] }); }
/** Its tongue rolled out, `k` of the way, and how it feels about at the end. */
function unroll(p: APose, k: number, probe = 0): void { for (let i = 1; i <= 6; i++) p.turn('Tongue' + i, (i > 1 ? -92 : -34) * k + (i > 3 ? 7 * probe : 0)); }
const CLIPS: Record<string, AnimalClip> = {
  Idle: clip('Stand', 'stand', 6, true, (p, t, u, a) => {
    fold(p, a, a.options.rest === 'flat' ? 0.6 + 0.16 * wave(u) + 0.1 * hold(t, 3.8, 3.9, 3.95, 4.2) : 0.42 + 0.3 * wave(u) - 0.16 * hold(t, 4.6, 4.7, 4.74, 5.0), 28, 3 * wave(u - 0.2));
    p.x += 0.05 * wave(u);
    breathe(p, u * 3);
    fidget(p, u, 3);
    gaze(p, { left: 14 * hold(t, 0.8, 0.95, 2.3, 2.45) - 12 * hold(t, 3.6, 3.72, 4.9, 5.1), up: 4 * wave(u + 0.2), tilt: 7 * hold(t, 3.8, 3.95, 4.8, 5) });
    tail(p, { left: 3 * wave(u + 0.1), curl: 4 * wave(u) });
    unroll(p, 0.09 * hold(t, 2.4, 2.6, 2.9, 3.2));
    tap(p, 'R2', hold(t, 1.5, 1.6, 1.62, 1.74)).shift('L3', { up: 0.3 * hold(t, 4.2, 4.3, 4.32, 4.44) });
    p.blink(blinks(t, 0.85, 3.65, 3.9, 5.5));
  }),
  Call: clip('Click its wings', 'voice', 1.6, false, (p, t, _u, a) => {
    // snapped together over its back, twice and once more
    const c = (s: number) => hold(t, s, s + 0.09, s + 0.11, s + 0.26), k = c(0.3) + c(0.62) + c(1.02), up = hold(t, 0, 0.2, 1.2, 1.55);
    if (a.options.rest === 'flat') spread(p, 10 + 24 * k, { back: 34 - 40 * k, hind: 6 + 20 * k, hindBack: 20 - 22 * k });
    else spread(p, lerp(47, 88, k) - 6 * up);
    p.up += 6 * up - 5 * k;
    p.y += 0.1 * up - 0.08 * k;
    feel(p, { up: 10 * up - 8 * k, out: 8 * up });
    tail(p, { up: -7 * up + 10 * k });
    gaze(p, { up: 5 * up });
    p.blink(0.7 * k);
  }, { marks: { call: 0.38 } }),
  Threaten: clip('Show its eyes', 'fight', 2.4, true, (p, t, u, a) => {
    // the wings thrown open and drawn forward, shut a little, and thrown open again
    const k = hold(t, 0, 0.12, 0.95, 1.2) + hold(t, 1.25, 1.37, 2.1, 2.4), v = 0.02 * wave(t * 10);
    fold(p, a, a.options.rest === 'flat' ? 0.5 * (1 - k) : 0.62 * (1 - k) + v, 20);
    p.both('Wing', 0, -13 * k, 0).both('Hind', 0, -8 * k, 0);
    p.up -= 9 + 5 * k;
    p.y += 0.12 + 0.12 * k;
    p.z += 0.06 * k;
    p.left += 5 * wave(u);
    tail(p, { up: 12 * k, curl: 14 });
    feel(p, { up: -6, out: 22 * k, wave: 3, at: u * 3 });
    gaze(p, { up: 12, left: 8 * wave(u) });
    p.blink(0.24);
    breathe(p, u * 3, 0.6);
  }),
  Die: clip('Fall on its side', 'fight', 2.2, false, (p, t, _u, a) => {
    const k = keys(t, [[0.3, 0], [0.8, 0.5], [1.15, 1.04], [1.26, 0.98], [1.36, 1]]), flutter = hold(t, 0.05, 0.2, 0.6, 1.0), last = hold(t, 1.4, 1.52, 1.56, 1.9);
    dead(p, a, Math.max(0, k), 0.6 - 0.4 * flutter * wave(t * 5) + 0.4 * ramp(t, 0.7, 1.2) - 0.35 * last);
    feel(p, { up: 12 * hold(t, 0, 0.15, 0.4, 0.8), out: 6 * k });
    p.blink(Math.max(0.9 * hold(t, 0.02, 0.12, 0.2, 0.32), ramp(t, 1.5, 1.95)));
  }, { into: 'Dead', marks: { fall: 1.12 }, tempo: false }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => { dead(p, a, 1, 1); feel(p, { out: 6 }); p.blink(1); }),

  OpenWings: clip('Open its wings', 'tricks', 3, false, (p, t, _u, a) => {
    const k = keys(t, [[0, 0.52], [0.35, 1], [0.6, 1], [1.05, -0.12], [1.25, 0.02], [1.4, 0], [2.2, 0.02], [2.8, 0.5], [3, 0.52]]);
    fold(p, a, a.options.rest === 'flat' ? k * 1.15 : k * 0.84, 8, 10 * hold(t, 0.6, 0.8, 0.85, 1.05));
    p.up += 7 * hold(t, 0.8, 1.2, 1.9, 2.6);
    feel(p, { up: 10 * hold(t, 0.8, 1.2, 1.9, 2.6), out: 8 * hold(t, 0.8, 1.2, 1.9, 2.6) });
    tail(p, { up: -5 * hold(t, 0.8, 1.2, 1.9, 2.6) });
    p.blink(blinks(t, 0.8, 2.3));
  }),
  TakeOff: clip('Take off', 'air', 1.8, false, (p, t, _u, a) => {
    const c = hold(t, 0.06, 0.34, 0.4, 0.55), k = ramp(t, 0.44, 1.78), n = ramp(t, 0.3, 0.44);
    // up against each other, and one great beat down
    if (n < 1) fold(p, a, (1 - n) * lerp(0.5, 1, ramp(t, 0.05, 0.34)), 78 * n + 28 * (1 - n));
    flapOver(p, (t - 0.42) * 3.6, n);
    p.y += -0.32 * c + HIGH * k;
    p.up += 18 * hold(t, 0.44, 0.6, 0.9, 1.4) + 12 * k - 5 * c;
    trail(p, ramp(t, 0.5, 0.8));
    feel(p, { up: 10 * c, out: 8 * k });
  }, { into: 'Fly', marks: { leave: 0.52 }, tempo: false }),
  Fly: clip('Fly', 'air', 2, true, (p, t, u) => {
    // never the same way for two beats together
    flap(p, t * 3 + 0.9);
    p.y += HIGH + 0.4 * wave(u);
    p.x += 0.36 * wave(u) - 0.14 * wave(u * 2);
    p.roll -= 9 * Math.cos(TAU * u) - 5 * Math.cos(TAU * u * 2) - 4;
    p.left += 6 * wave(u + 0.1) - 6 * wave(0.1);
    p.up += 12 + 5 * wave(u + 0.2) - 5 * wave(0.2);
    trail(p, 1, wave(t * 2));
    feel(p, { out: 8, wave: 5, at: t * 2 });
    gaze(p, { up: -6, left: 10 * wave(u) });
    p.blink(blinks(t, 0.6, 1.5));
  }, { speed: 7, tempo: false }),
  Hover: clip('Dance on the air', 'air', 4, true, (p, t, u) => {
    // round on the spot, up and down
    flap(p, t * 3 + 0.9, 1, 80, -14);
    p.y += HIGH + 0.36 * wave(u * 2);
    p.x += 0.3 * Math.cos(TAU * u) - 0.3;
    p.z += 0.3 * wave(u);
    p.left += 360 * u;
    p.roll -= 8;
    p.up += 22 + 5 * wave(u * 3);
    trail(p, 1, wave(t * 2));
    feel(p, { out: 8, up: 6, wave: 5, at: t * 2 });
    gaze(p, { up: -10, left: 12 * wave(u * 2) });
    p.blink(blinks(t, 0.9, 2.6));
  }, { tempo: false }),
  Land: clip('Land', 'air', 2.1, false, (p, t, _u, a) => {
    const k = 1 - ramp(t, 0, 1.3), hit = hold(t, 1.2, 1.32, 1.36, 1.7), n = 1 - ramp(t, 1.26, 1.4);
    if (n < 1) fold(p, a, (1 - n) * lerp(1, 0.5, ramp(t, 1.5, 2.1)) * 0.95, 78 * n + 28 * (1 - n));
    flapOver(p, t * 3 + 0.9, n);
    p.y += HIGH * k - 0.26 * hit;
    p.up += 12 * k + 16 * hold(t, 0.5, 0.95, 1.12, 1.35);
    trail(p, Math.min(k * 3, 1) * (1 - ramp(t, 0.85, 1.25)));
    feel(p, { up: 6 * k - 8 * hit, out: 8 * k });
    p.blink(blinks(t, 1.3));
  }, { into: 'Idle', marks: { touch: 1.26 }, tempo: false }),

  Flutter: clip('Flutter', 'tricks', 2.6, false, (p, t, _u, a) => {
    // three quick beats that lift it off its feet, a turn in the air, and down again looking the other way and back
    const n = hold(t, 0.12, 0.24, 1.7, 1.9), air = hold(t, 0.25, 0.75, 1.15, 1.7), turn = keys(t, [[0.3, 0], [0.9, 24], [1.5, -16], [2.1, 0]]);
    if (n < 1) fold(p, a, (1 - n) * 0.5, 78 * n + 28 * (1 - n));
    flapOver(p, (t - 0.12) * 4, n);
    p.y += 0.62 * air - 0.2 * hold(t, 0.02, 0.18, 0.22, 0.36) - 0.18 * hold(t, 1.62, 1.76, 1.8, 2.1);
    p.left += turn;
    p.roll -= turn * 0.25;
    p.up += 12 * air;
    trail(p, 0.75 * air);
    feel(p, { up: 10 * n, wave: 6 * n, at: t * 2 });
    gaze(p, { left: -turn * 0.6 });
    p.blink(blinks(t, 0.3, 1.9));
  }, { tempo: false }),
  Sip: clip('Sip at a flower', 'eat', 5, true, (p, t, u, a) => {
    const s = 0.5 + 0.5 * wave(u * 5);
    fold(p, a, (a.options.rest === 'flat' ? 0.45 : 0.5) + 0.36 * wave(u) + 0.05 * wave(u * 2), 24, 3 * wave(u - 0.2));
    bow(p, a, 0.75, 0.62, 15);
    p.y += 0.02 * s;
    plant(p, a, 'Flower', BIG);
    unroll(p, 0.88, wave(u * 5) * 0.8);
    p.turn('Tongue1', -58 + 5 * wave(u * 2));
    for (const [i, d] of [['L1', 0], ['R1', 7]] as const) point(p, i, 1, { way: 66 + d, up: -20 + 3 * wave(u * 2 + d), far: 0.8 });
    feel(p, { up: -6 + 6 * wave(u * 2), out: 10, wave: 4, at: u * 5 });
    tail(p, { up: 5 + 3 * wave(u * 5 + 0.2), curl: -6 });
    gaze(p, { left: 5 * wave(u) });
    breathe(p, u * 5, 0.8);
    p.blink(0.16 + 0.5 * hold(t, 2.2, 2.5, 2.9, 3.2));
  }),
  Bask: clip('Bask in the sun', 'rest', 7, true, (p, t, u, a) => {
    // laid open to the light, turned to it, with now and then a slow beat
    const shut = 0.5 * hold(t, 2.6, 3.3, 3.5, 4.4) + 0.12 * hold(t, 5.4, 5.7, 5.8, 6.2);
    fold(p, a, a.options.rest === 'flat' ? shut * 0.7 : shut, 12, 3 * wave(u));
    p.up += 9;
    p.roll += 5;
    lie(p, a, 0.55);
    tail(p, { up: -4 + 2 * wave(u) });
    breathe(p, u * 3, 1.2);
    feel(p, { up: -4, out: 12 });
    fidget(p, u, 2, 0.4);
    gaze(p, { up: 12, tilt: 5, left: 7 * wave(u) }, 0.1);
    p.blink(Math.max(0.55 + 0.3 * hold(t, 0.8, 1.4, 2.4, 2.8), hold(t, 4.6, 4.9, 5.3, 5.6)));
  }),
  Emerge: clip('Come out and spread its wings', 'tricks', 7, false, (p, t, _u, a) => {
    // crumpled and wet they hang; it pumps, they fill from the root out, dry, and open for the first time
    const g = keys(t, [[0.4, 0.34], [1.4, 0.46], [2.1, 0.6], [2.9, 0.75], [3.7, 0.93], [4.3, 1.03], [4.7, 1]]), damp = 1 - ramp(t, 2.4, 4.6), pump = hold(t, 0.3, 0.8, 3.7, 4.5) * wave(t * 1.45), first = keys(t, [[4.6, 0], [5.7, 1], [6.3, 0.72], [7, 0.5]]);
    spread(p, lerp(a.options.rest === 'flat' ? 48 : 84, 28, first) - 5 * damp * wave(t * 0.9), { back: lerp(a.options.rest === 'flat' ? 48 : 20, 0, Math.max(first, 0)) * (a.options.rest === 'flat' ? 1 - 0.3 * first : 1), flex: 34 * damp + 5 * pump, hindBack: 14 * damp });
    for (const n of ['Wing', 'Hind']) for (const s of ['Left', 'Right']) p.scales.set(s + n, [g, g, lerp(0.7, 1, (g - 0.34) / 0.66) * g]), p.turn(s + n, 0.2);
    p.up += 13 * hold(t, 0, 0.5, 4.6, 5.6);
    p.y += 0.12 * hold(t, 0, 0.5, 4.6, 5.6) + 0.05 * pump;
    tail(p, { up: -6 * damp + 7 * pump, curl: 8 * pump });
    p.scales.set('Abdomen', [1 + 0.1 * pump * damp + 0.12 * damp, 1 + 0.1 * pump * damp + 0.12 * damp, 1 - 0.04 * pump]);
    feel(p, { up: -26 * damp + 8 * first, out: -8 * damp, curl: -16 * damp });
    fidget(p, t / 7, 4, 0.6);
    unroll(p, 0.5 * hold(t, 1.2, 1.6, 1.8, 2.3));
    gaze(p, { left: 18 * hold(t, 2.2, 2.4, 3.2, 3.5) - 16 * hold(t, 4.7, 4.9, 5.9, 6.3), up: -6 + 12 * first });
    p.blink(Math.max(0.5 * damp, blinks(t, 2.1, 4.6, 6)));
  }, { into: 'Idle' }),
};
/** The beat laid over a fold that gives way to it, `k` of the way. */
function flapOver(p: APose, b: number, k: number): void {
  if (k <= 0) return;
  if (k >= 1) return flap(p, b);
  p.y += 0.13 * k * wave(b - 0.12);
  p.up += 5 * k * wave(b - 0.2);
}
/** Down on its side, wings shut, `k` of the way. */
function dead(p: APose, a: ClipContext, k: number, shut: number): void {
  // (one with flat wings lies on them, on its back)
  const flat = a.options.rest === 'flat';
  if (flat) spread(p, lerp(24, -4, clamp(shut, 0, 1)), { back: 26 * shut, hindBack: 8 * shut }); else spread(p, lerp(28, 86, clamp(shut, 0, 1)));
  p.roll -= (flat ? 176 : 78) * k;
  p.left += 10 * k;
  p.y -= (lowest(p, a.L) / a.L) * smoothstep(0.1, 1, k) - (flat ? 0.45 : 0.25) * Math.sin(Math.PI * clamp(k, 0, 1));
  curlUp(p, ramp(k, 0, 0.35), 0.25 * (1 - k));
  // (those it lies on stretched out on the ground, not kneeling into it)
  if (!flat) for (const [i, w, u] of [['L1', 118, -50], ['L2', 176, -60], ['L3', -118, -46]] as const) point(p, i, ramp(k, 0.1, 0.6), { way: w, up: u, far: 0.95 });
  tail(p, { curl: -10 * k });
}
// ---- how the caterpillar moves -----------------------------------------------------------------------------------------------------------------
/** Both feet of a pair together, and the pairs one after the other from its tail to its head. */
const CREEP = { time: 3.4, stride: 0.5, down: 0.66, beats: Object.fromEntries(FEET.flatMap((z, i) => [['L' + (i + 1), down(z)], ['R' + (i + 1), down(z) + 0.015]])), lift: 0.42, curl: 0, bob: { much: 0, times: 1, at: 0 }, roll: 0.6, bend: 0, flex: [0, 0] as [number, number], tip: 0, sway: 0, nod: { much: 0, times: 1, at: 0 }, carry: 0 };
function humps(p: APose, t: number, u: number, a: ClipContext, name: string): void {
  const g = { Walk: 'walk', Run: 'run', Sneak: 'stalk', WalkBack: 'walk', TurnLeft: 'walk', TurnRight: 'walk', SideLeft: 'walk', SideRight: 'walk' }[name];
  // (its feet are a part of its belly)
  for (let i = g ? 4 : 1; i <= 8; i++) for (const s of ['L', 'R']) aboard(p, s + i);
  if (g) p.head({ up: 9 }), hump(p, a, name === 'WalkBack' ? 1 - u : u, name === 'Walk' ? 1 : name === 'Run' ? 1.25 : 0.7, g);
  // what lets its front down leaves the rest of so long a thing on the ground
  const low = { EatStart: 24 * ramp(t, 0, 0.75), Eat: 24, EatEnd: 24 * (1 - ramp(t, 0.1, 0.8)), Drink: 28, Stretch: 13 * hold(t, 0.1, 0.8, 1.25, 1.8), Attack: 9 * hold(t, 0.28, 0.5, 0.56, 1), Scared: 4, Run: 3, Sneak: 3 }[name] ?? 0;
  if (low) p.turn('Abdomen', -low * 0.7).turn('Abdomen2', -low * 0.3);
  if (name === 'Happy') bend(p, { wave: 7, at: u * 2 });
  if (name === 'ShakeOff') bend(p, { wave: 6 * hold(t, 0.1, 0.3, 0.9, 1.2), at: t * 4 });
  if (name === 'Hurt') bend(p, { up: -40 * keys(t, [[0, 0], [0.09, 1], [0.26, 0.7], [0.6, -0.07], [0.75, 0]]) });
}
/** Its back bent in the plane of the ground and upright: `left` and `up` degrees over its whole length, with a wave that runs along it. */
function bend(p: APose, o: { left?: number; up?: number; wave?: number; at?: number; from?: number }): void {
  const b = p.skel.roles.back, n = b.length;
  b.forEach((x, i) => { if (i >= (o.from ?? 0)) p.turn(x, (o.up ?? 0) / n, -(o.left ?? 0) / n + (o.wave ?? 0) * wave((o.at ?? 0) - i / n)); });
}
const WORM: Record<string, AnimalClip | null> = {
  OpenWings: null, TakeOff: null, Fly: null, Hover: null, Land: null, Flutter: null, Sip: null, Bask: null, Emerge: null,
  Jump: null,
  SitDown: clip('Rear up to rest', 'rest', 1.1, false, (p, t) => perch(p, keys(t, [[0, 0], [0.8, 1.05], [1.1, 1]])), { into: 'Sit' }),
  Sit: clip('Sit', 'rest', 5, true, (p, t, u) => {
    breathe(p, u * 2);
    perch(p, 1);
    p.up += 2 * wave(u * 2);
    feel(p, { wave: 5, at: u * 2 });
    gaze(p, { left: 12 * wave(u), tilt: 6 * wave(u + 0.2) });
    p.blink(blinks(t, 0.8, 2.7, 4.2));
  }),
  StandUp: clip('Down from resting', 'rest', 0.9, false, (p, t) => perch(p, keys(t, [[0, 1], [0.7, -0.03], [0.9, 0]])), { into: 'Idle' }),
  Idle: clip('Stand', 'stand', 6, true, (p, t, u) => {
    p.up += 5 + 3 * wave(u);
    bend(p, { left: 8 * wave(u), wave: 1.6, at: u * 2 });
    breathe(p, u * 3);
    fidget(p, u, 3);
    gaze(p, { left: 22 * hold(t, 0.8, 1.1, 2.3, 2.6) - 24 * hold(t, 3.4, 3.7, 4.9, 5.2), up: 6 * wave(u + 0.2), tilt: 9 * hold(t, 3.7, 3.95, 4.8, 5) });
    for (const [i, d] of [['L1', 0], ['R1', 0.4], ['L2', 0.2], ['R2', 0.65]] as const) p.shift(i, { up: 0.12 * Math.max(0, wave(u * 3 + d)) });
    p.blink(blinks(t, 0.85, 3.45, 3.7, 5.5));
  }),
  Call: clip('Click its jaws', 'voice', 1.5, false, (p, t) => {
    const k = hold(t, 0, 0.25, 1.1, 1.45), c = [0.3, 0.5, 0.7, 1.0].reduce((m, s) => m + hold(t, s, s + 0.06, s + 0.08, s + 0.16), 0);
    p.up += 24 * k;
    jaws(p, 0.75 * k * (1 - c));
    gaze(p, { up: -10 * k + 8 * c });
    feel(p, { up: 12 * k, out: 10 * k });
    for (const i of ['L1', 'R1', 'L2', 'R2']) point(p, i, k, { way: 20, up: -10 + 20 * c, far: 0.8 });
    bend(p, { up: -4 * c });
    p.blink(0.5 * c);
  }, { marks: { call: 0.33 } }),
  Threaten: clip('Rear and puff itself up', 'fight', 2.4, true, (p, t, u) => {
    p.up += 38 + 4 * wave(u * 2);
    gaze(p, { up: -26, left: 14 * wave(u) });
    bend(p, { wave: 2, at: u * 2 });
    feel(p, { up: -10, out: 26, wave: 8, at: u * 4 });
    p.scales.set('Body', [1.06 + 0.02 * wave(u * 4), 1.06 + 0.02 * wave(u * 4), 1]);
    for (const [i, d] of [['L1', 0], ['R1', 0.5], ['L2', 0.3], ['R2', 0.8], ['L3', 0.6], ['R3', 0.1]] as const) point(p, i, 1, { way: 14, up: 10 + 22 * wave(u * 3 + d), far: 0.9 });
    jaws(p, 0.6 + 0.2 * wave(t * 5));
    p.blink(0.2);
  }),
  Scared: clip('Roll up', 'feel', 3, true, (p, t, u, a) => {
    // the head tucked into its own tail, on its side
    rollUp(p, a, 1);
    p.x += 0.02 * wave(t * 9) * (1 - hold(t, 0.8, 1.2, 2.2, 2.8));
    breathe(p, u * 5, 0.5);
    p.blink(1 - 0.75 * hold(t, 1.0, 1.15, 1.9, 2.05));
  }),
  Munch: clip('Eat a leaf', 'eat', 3, true, (p, t, u) => {
    // from the top of its arc to the bottom, a bite at a time, and up again
    show(p, 'Leaf', BIG);
    const v = u * 2 - Math.floor(u * 2), arc = lerp(1, -1, ramp(v, 0.05, 0.75)) + 2 * ramp(v, 0.78, 1), bite = wave(t * 5);
    p.up += 26 + 13 * arc;
    p.z += 0.5 + 0.1 * bite;
    gaze(p, { up: -8 - 6 * arc + 4 * bite, tilt: 10 }, 0.2);
    jaws(p, 0.5 + 0.45 * bite);
    feel(p, { up: 6 * arc, out: 8, wave: 4, at: u * 4 });
    bend(p, { wave: 1.5, at: u * 2 });
    for (const [i, d] of [['L1', 0], ['R1', 0.5], ['L2', 0.25], ['R2', 0.75], ['L3', 0.5], ['R3', 0]] as const) point(p, i, 1, { way: 58, up: 4 + 12 * wave(u * 4 + d), far: 0.94 });
    tail(p, { left: 3 * wave(u) });
    p.blink(Math.max(0.2, blinks(t, 1.2, 2.5)));
  }),
  RearUp: clip('Look for the next leaf', 'tricks', 3.6, false, (p, t) => {
    // up on its hind feet, reaching out into nothing on one side and on the other
    const k = keys(t, [[0, 0], [0.6, 1.06], [0.85, 1], [2.9, 1], [3.5, 0]]), side = keys(t, [[0.7, 0], [1.2, 32], [1.7, 26], [2.3, -32], [2.7, -26], [3.3, 0]]);
    p.up += 52 * k + 5 * k * wave(t * 1.3);
    p.left += side * 0.6;
    bend(p, { left: -side * 0.8, up: 5 * k });
    gaze(p, { up: -34 * k + 5 * k * wave(t * 1.3 + 0.2), left: side * 0.7 });
    feel(p, { up: -8 * k, out: 14 * k, wave: 7 * k, at: t * 1.5 });
    for (const [i, d] of [['L1', 0], ['R1', 0.5], ['L2', 0.3], ['R2', 0.8], ['L3', 0.6], ['R3', 0.1]] as const) point(p, i, k, { way: 22, up: 4 + 24 * wave(t * 1.6 + d), far: 0.9 });
    p.blink(blinks(t, 1, 1.9, 2.9));
  }),
  Dangle: clip('Hang on a thread', 'air', 4, true, (p, t, u) => {
    // let down on its own silk, turning, and climbing it hand over hand
    p.y += 9 + 0.7 * wave(u);
    p.up += 78 + 4 * wave(u * 2);
    p.roll += 0;
    p.left += 360 * u;
    p.x += 0.5 * wave(u);
    gaze(p, { up: -30 + 4 * wave(u * 3) });
    bend(p, { up: -26 + 8 * wave(u * 2), left: 16 * wave(u * 2 + 0.2), wave: 3, at: u * 2 });
    p.scales.set('Silk', [1, 34, 1]);
    for (const [i, d] of [['L1', 0], ['R1', 0.5], ['L2', 0.5], ['R2', 0], ['L3', 0], ['R3', 0.5]] as const) point(p, i, 1, { way: 64, up: 6 + 24 * wave(u * 6 + d), far: 0.9 });
    for (const i of [4, 5, 6, 7, 8]) for (const [s, d] of [['L', 0], ['R', 0.3]] as const) point(p, s + i, 1, { way: 0, up: -70 + 8 * wave(u * 2 + d + i * 0.1), far: 0.8 });
    jaws(p, 0.2);
    p.blink(blinks(t, 0.9, 2.8));
  }, { tempo: false }),
  RollOver: clip('Roll up and out again', 'tricks', 3.4, false, (p, t, _u, a) => {
    const k = keys(t, [[0.1, 0], [0.7, 1.03], [0.9, 1], [2.3, 1], [3.1, -0.03], [3.4, 0]]);
    rollUp(p, a, Math.max(0, k));
    p.blink(Math.max(ramp(t, 0.4, 0.7) * (1 - ramp(t, 1.5, 1.7)), blinks(t, 2.1)));
  }),
};
/** The front third held up, its short arms folded before it, `k` of the way. */
function perch(p: APose, k: number): void {
  p.up += 44 * k;
  bend(p, { up: 8 * k });
  gaze(p, { up: -34 * k });
  for (const [i, d] of [['L1', 0], ['R1', 4], ['L2', 8], ['R2', 5], ['L3', 2], ['R3', 7]] as const) point(p, i, k, { way: 40 + d, up: -14 - d, far: 0.72 });
}
/** On its side in a ring, `k` of the way. */
function rollUp(p: APose, a: ClipContext, k: number): void {
  p.skel.roles.back.forEach((b) => p.turn(b, -33 * k));
  p.head({ up: -42 * k });
  p.up -= 24 * k;
  p.roll -= 84 * ramp(k, 0.25, 1);
  feel(p, { up: -20 * k, curl: -30 * k });
  curlUp(p, ramp(k, 0, 0.6));
  p.y -= (lowest(p, a.L) / a.L) * smoothstep(0, 0.3, k);
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
const WEAR: WearDef[] = [
  {
    id: 'butterfly-sunhat',
    label: 'Straw hat with flowers',
    about: 'Wide in the brim, a ribbon round it, and real daisies. It has been known to try and drink from its own hat.',
    slot: 'head',
    channels: { straw: { kind: 'straw', color: '#dfbf78' }, weave: { kind: 'straw', color: '#c39a52' }, band: { kind: 'cloth', color: '#c8474f' }, petal: { kind: 'cloth', color: '#fbf6ea' }, petalB: { kind: 'cloth', color: '#7c9fe0' }, heart: { kind: 'felt', color: '#e8b233' }, leaf: { kind: 'felt', color: '#5f8f48' } },
    build(k) {
      const w = k.opt('form') === 'caterpillar', { P, d, m, s, r } = frame(k, 'hat', clamp(k.need('hat').r, 0.05, 0.085), { up: -0.12, ahead: w ? -0.2 : -0.35, tilt: w ? -8 : -14 }), wave2 = (a: number, R: number) => 0.09 * Math.max(0, R - 0.9) * Math.sin(a * 3 + 0.6) - 0.1 * Math.max(0, R - 0.95) ** 2;
      lathe(k.sink('straw'), ([[0.98, 0.06], [0.95, 0.3], [0.86, 0.62], [0.66, 0.8], [0.34, 0.85], [0.0005, 0.84]] as [number, number][]).map(([q, y]): [number, number] => [q * r, y * r]), m, s, { cols: 26 });
      // the brim, plaited in rounds, each on the one before
      for (let i = 0; i < 9; i++) { const R = 0.95 + i * 0.125; k.cord(i % 3 === 2 ? 'weave' : 'straw', hoop(30, (a) => P(Math.sin(a) * R, 0.07 + wave2(a, R), Math.cos(a) * R)), [r * 0.045, r * 0.078], s, { closed: true, caps: false, cols: 6, up: d(0, 1, 0) }); }
      for (const [y, R] of [[0.36, 0.95], [0.5, 0.92], [0.64, 0.86], [0.76, 0.73]]) k.cord('weave', hoop(22, (a) => P(Math.sin(a) * R, y, Math.cos(a) * R)), r * 0.018, s, { closed: true, caps: false, cols: 4 });
      k.cord('band', hoop(26, (a) => P(Math.sin(a) * 0.995, 0.2, Math.cos(a) * 0.995)), [r * 0.03, r * 0.115], s, { closed: true, caps: false, cols: 6, up: d(0, 0, 1) });
      tie(k, 'band', 'band', P(0, 0.2, -1.0), { x: d(1, 0, 0), out: d(0, 0.1, -1), w: r * 0.5, skin: s, tails: 1.5 });
      // three flowers and two leaves at its side
      for (const [a, y, q, c] of [[0.85, 0.22, 0.36, 'petal'], [0.35, 0.24, 0.27, 'petalB'], [1.32, 0.26, 0.29, 'petalB']] as const) daisy(k, c, 'heart', P(Math.sin(a) * 1.02, y, Math.cos(a) * 1.02), d(Math.sin(a), 0.42, Math.cos(a)), r * q * 1.25, s);
      for (const [a, b] of [[0.05, -0.32], [1.62, 1.95]]) k.spike('leaf', [P(Math.sin(a) * 1.0, 0.2, Math.cos(a) * 1.0), P(Math.sin((a + b) / 2) * 1.14, 0.3, Math.cos((a + b) / 2) * 1.14), P(Math.sin(b) * 1.1, 0.2, Math.cos(b) * 1.1)], r * 0.13, s, { flat: 0.3, tip: 0.1, cols: 6, steps: 5, up: d(Math.sin(a), 0, Math.cos(a)) });
    },
  },
  {
    id: 'butterfly-bowtie',
    label: 'Bow tie',
    about: 'Silk, tied by hand, with a collar stud. For the last dance of the summer.',
    slot: 'neck',
    for: ['butterfly', 'bee', 'ant', 'dragonfly'],
    channels: { silk: { kind: 'cloth', color: '#a8324a' }, knot: { kind: 'cloth', color: '#7d2036' }, collar: { kind: 'cloth', color: '#f4efe2' }, stud: { kind: 'metal', color: '#d9b04a' } },
    build(k) {
      const a = k.need('neck'), r = a.r, t = r * 0.07, ring = k.strap('collar', a.at, a.ahead, { wide: r * 0.36, thick: t, round: true, skin: k.trunkAt }), n = ring.length, low = ring[Math.round(n * 0.5)], s = k.on(a.bone), x = new Vector3(1, 0, 0), out = low.n.clone().lerp(new Vector3(0, 0, 1), 0.72).normalize(), at = low.p.clone().addScaledVector(a.ahead, r * 0.3).addScaledVector(low.n, r * (k.opt('form') === 'caterpillar' ? 0.1 : 0.42));
      tie(k, 'silk', 'knot', at, { x, out, w: r * (k.opt('form') === 'caterpillar' ? 1.05 : 1.4), skin: s, high: 0.4 });
      k.bead('stud', at.clone().addScaledVector(out, r * 0.27), r * 0.07, s, { rows: 6, cols: 8 });
      // two corners of a collar over the band
      for (const g of [1, -1]) { const q = ring[(Math.round(n * (0.5 - 0.07 * g)) + n) % n], e = q.p.clone().addScaledVector(q.n, t * 0.5); k.spike('collar', [e.clone().addScaledVector(a.ahead, -r * 0.05), e.clone().addScaledVector(x, 0.18 * r * g).addScaledVector(a.ahead, r * 0.22).addScaledVector(q.n, r * 0.06), e.clone().addScaledVector(x, 0.36 * r * g).addScaledVector(a.ahead, r * 0.4).addScaledVector(q.n, r * 0.04)], r * 0.17, s, { flat: 0.2, tip: 0.1, cols: 6, steps: 4, up: q.n }); }
    },
  },
  {
    id: 'butterfly-ribbons',
    label: 'Ribbons',
    about: 'A bow and three long ribbons that follow it about the garden.',
    slot: 'tail',
    for: ['butterfly', 'bee', 'dragonfly', 'ant'],
    channels: { ribbon: { kind: 'cloth', color: '#e0567a' }, second: { kind: 'cloth', color: '#f2c84f' }, third: { kind: 'cloth', color: '#5ab0c4' }, knot: { kind: 'cloth', color: '#b53a5c' } },
    build(k) {
      const back = k.skel.roles.back, n = back.length, e = k.need('rear'), bone = back[Math.max(0, n - (n > 5 ? 2 : 1))], j = v3(k.j(bone)), way = e.at.clone().sub(j).normalize(), c = j.clone().lerp(e.at, 0.35), ring = k.ring(c, way, 14), r = ring.reduce((a, q) => a + q.p.distanceTo(c), 0) / 14, s = k.on(bone), w = clamp(r, 0.018, 0.06);
      const band = k.strap('knot', c, way, { wide: w * 0.7, thick: w * 0.16, round: true, skin: () => s }), top = band[0], x = new Vector3(1, 0, 0), y = top.n;
      tie(k, 'ribbon', 'knot', top.p, { x, out: y, w: w * 2.1, skin: s, high: 0.42 });
      const long = clamp(w * 9, 0.2, 0.42), q = (u: number, v: number, z: number) => top.p.clone().addScaledVector(x, u * long).addScaledVector(y, v * long).addScaledVector(way, z * long);
      for (const [ch, g, a] of [['ribbon', 0.24, 0.05], ['second', -0.22, 0.02], ['third', 0.02, 0.1]] as const) ribbon(k, ch, [q(0, 0.02, 0.03), q(g * 0.5, 0.14 + a, 0.26), q(g * 0.9, 0.04 + a, 0.5), q(g * 0.8, 0.12 + a, 0.76), q(g * 1.3, a - 0.06, 1)], (f) => w * lerp(0.24, 0.5, f), y, s, { thick: w * 0.05 });
    },
  },
  {
    id: 'butterfly-monocle',
    label: 'Monocle',
    about: 'On a fine gold chain. It reads the small print on a petal.',
    slot: 'face',
    for: ['butterfly', 'bee', 'ant', 'dragonfly'],
    channels: { rim: { kind: 'metal', color: '#d8b052' }, glass: { kind: 'glass', color: '#dfeef6', opacity: 0.1 } },
    build(k) {
      const g = k.need('eye'), z = g.ahead, x = new Vector3(0, 1, 0).cross(z).normalize(), y = new Vector3().crossVectors(z, x), R = g.r * 0.92, s = k.on(g.bone), c = g.at.clone().addScaledVector(z, g.r * 0.93), P = (u: number, v: number, w = 0) => c.clone().addScaledVector(x, u * R).addScaledVector(y, v * R).addScaledVector(z, w * R);
      k.cord('rim', hoop(26, (a) => P(Math.sin(a), Math.cos(a))), R * 0.085, s, { closed: true, caps: false, cols: 7 });
      k.cord('rim', hoop(26, (a) => P(Math.sin(a) * 0.93, Math.cos(a) * 0.93, 0.05)), R * 0.03, s, { closed: true, caps: false, cols: 5 });
      lathe(k.sink('glass'), [[0.95 * R, 0], [0.7 * R, 0.14 * R], [0.35 * R, 0.2 * R], [0, 0.22 * R]], basis(x, z, x.clone().cross(z), c), s, { cols: 24 });
      // a gallery to hold it by, and the chain in links down to its collar
      for (const a of [0.5, 2.6]) k.cord('rim', [P(Math.sin(a) * 1.02, Math.cos(a) * 1.02, 0.02), P(Math.sin(a) * 1.0, Math.cos(a) * 1.0, -0.18), P(Math.sin(a) * 0.9, Math.cos(a) * 0.9, -0.24)], R * 0.05, s, { cols: 5 });
      const n = k.need('neck'), end = k.flesh.hit(n.at, [0.8, -0.35, 0.1], 1, true) ?? n.at, from = P(0.62, -0.86), hang = curve([from, from.clone().lerp(end, 0.4).add(new Vector3(R * 0.25, -R * 0.75, R * 0.1)), end.clone().add(new Vector3(R * 0.12, -R * 0.05, 0))]), N = 13;
      for (let i = 0; i < N; i++) { const a = hang(i / N), b = hang((i + 1) / N), d = b.clone().sub(a), u = new Vector3(0, 0, 1).cross(d).normalize(), v = i % 2 ? u : u.clone().cross(d).normalize(), m = a.clone().lerp(b, 0.5); k.cord('rim', hoop(8, (q) => m.clone().addScaledVector(d, Math.cos(q) * 0.62).addScaledVector(v, Math.sin(q) * d.length() * 0.3)), R * 0.022, s, { closed: true, caps: false, cols: 4 }); }
      k.bead('rim', hang(1), R * 0.09, s, { rows: 5, cols: 8 });
    },
  },
  {
    id: 'butterfly-socks',
    label: 'Striped socks',
    about: 'Three pairs, knitted by an aunt who did not ask how many feet. One spare for when a leg is cold.',
    slot: 'feet',
    for: ['butterfly', 'bee', 'ant', 'dragonfly'],
    channels: { wool: { kind: 'knit', color: '#d8573f' }, stripe: { kind: 'knit', color: '#f3e7c9' }, cuff: { kind: 'knit', color: '#3f6f8f' } },
    build(k) {
      const small = k.opt('form') === 'caterpillar', off = small ? 0.005 : 0.004 + 0.3 * legWide(k, 1, 1, 0.92).r;
      sleeve(k, 'wool', { piece: 1, from: small ? 0.72 : 0.5, to: 1, off, rim: 'cuff', other: 'stripe', n: small ? 2 : 5, legs: small ? [0, 1, 2] : undefined });
      sleeve(k, 'wool', { from: small ? 0.1 : 0, to: 1, off: off * 1.1, rim: small ? 'cuff' : 'wool', other: 'stripe', n: small ? 2 : 4, toe: true });
    },
  },
];

registerSpecies({
  id: 'butterfly',
  label: 'Butterfly',
  about: 'Great painted wings on next to nothing.',
  group: 'small',
  plan: 'crawler',
  scale: 0.13,
  sliders: {
    wings: { label: 'Wings', min: 0.7, max: 1.35 }, stout: { label: 'Stoutness', min: 0.8, max: 1.9 }, long: { label: 'Length of the hind body', min: 0.7, max: 1.4 }, head: { label: 'Head', min: 0.8, max: 1.5 }, eyes: { label: 'Eyes', min: 0.7, max: 1.35 }, feelers: { label: 'Feelers', min: 0.5, max: 1.5 }, legs: { label: 'Legs', min: 0.75, max: 1.5 }, fur: { label: 'Fur', min: 0, max: 1.8 },
  },
  options: {
    form: { label: 'It is', values: ['winged', 'caterpillar'] },
    design: { label: 'Design on the wings', values: ['monarch', 'morpho', 'swallowtail', 'peacock', 'white', 'glasswing', 'tiger', 'luna', 'deathshead'] },
    wing: { label: 'Shape of the wings', values: ['broad', 'round', 'tailed', 'narrow', 'delta', 'streamer', 'hawk'] },
    rest: { label: 'At rest its wings are', values: ['up', 'flat'] },
    feelers: { label: 'Feelers', values: ['club', 'plume'] },
  },
  patterns: ['plain', 'banded', 'mask'],
  shapedBy: ['pattern'],
  colors: { wing: '#e8741c', edge: '#1a1418', vein: '#1a1418', spot: '#fbf3e2', mark: '#f7b045', blue: '#5b7fd6', pale: '#efe3b4', ring: '#d9a23a', under: '#7a5a3a', body: '#231d22', light: '#f3ead8', fur: '#3a2e30', legs: '#2a2226', eyes: '#c98a2e', feeler: '#2a2226', tongue: '#3a2a26', pane: '#dfeef2' },
  breeds: {
    monarch: { label: 'Monarch', about: 'It flies across half a continent to a wood it has never seen, and hangs there with a million others.', options: { design: 'monarch' } },
    morpho: { label: 'Blue morpho', about: 'A piece of the sky that opens and shuts among the trees. The underside is dead leaves with eyes.', size: 1.25, body: { head: 0.95 }, options: { design: 'morpho', wing: 'round' }, colors: { wing: '#1f63d8', mark: '#49a4f2', edge: '#141222', vein: '#173f94', spot: '#f4f7fb', under: '#8a6442', pale: '#dcc79a', ring: '#e0ab3c', body: '#1f1d2c', fur: '#2a3350', eyes: '#d98a3a' } },
    swallowtail: { label: 'Swallowtail', about: 'The tails are for show and for whoever snaps at the wrong end.', size: 1.15, body: { feelers: 0.95 }, options: { design: 'swallowtail', wing: 'tailed' }, colors: { wing: '#f3dc6a', edge: '#1b1820', vein: '#1b1820', blue: '#5f8bd8', ring: '#d8452e', body: '#d9c25a', light: '#1f1b20', fur: '#33302e', legs: '#2a2626', eyes: '#5a8f8a', feeler: '#1f1b20' } },
    peacock: { label: 'Peacock', about: 'Shut it is a scorched leaf. It opens its wings with a hiss, and four eyes look at you.', body: { wings: 0.95, stout: 1.12, fur: 1.2 }, options: { design: 'peacock' }, colors: { wing: '#b8391f', edge: '#231a20', vein: '#7a2618', mark: '#f0c14a', pale: '#ecdfb4', blue: '#6d8cec', under: '#4a3428', body: '#4a2e26', light: '#a8704a', fur: '#8f4a2c', eyes: '#d9a23a', feeler: '#3a2622' } },
    white: { label: 'Cabbage white', about: 'Common as washing on a line and as cheerful. It has plans for your cabbages.', size: 0.8, body: { wings: 0.9, head: 1.12, eyes: 1.1, fur: 1.15 }, options: { design: 'white' }, colors: { wing: '#f6f2e4', edge: '#3a3840', vein: '#cfc8b4', pale: '#c9c8c2', under: '#e6dd96', body: '#4a4850', light: '#e9e6da', fur: '#c9c6bc', legs: '#6a6460', eyes: '#7fae5a', feeler: '#4a4648' } },
    glasswing: { label: 'Glasswing', about: 'Windows with a frame round them. Hold it over a page and read on.', size: 0.75, body: { wings: 0.95, long: 1.12, stout: 0.85, legs: 1.12, head: 1.05, feelers: 1.15, fur: 0.4 }, options: { design: 'glasswing', wing: 'narrow' }, colors: { wing: '#9a4a26', edge: '#2a1a18', vein: '#4a2a20', body: '#33282a', light: '#f0e6d4', fur: '#4a3a36', legs: '#5a4238', eyes: '#c9722e' } },
    tiger: { label: 'Tiger moth', about: 'Goes about at night in a fur coat with an orange petticoat, and shows it to nobody but bats.', size: 0.95, body: { stout: 1.6, long: 0.95, wings: 0.94, head: 1.08, legs: 0.95, fur: 1.5 }, options: { design: 'tiger', wing: 'delta', rest: 'flat', feelers: 'plume' }, pattern: 'banded', colors: { wing: '#e8622a', mark: '#4f2f22', edge: '#1f1a24', vein: '#3a2620', pale: '#f4ead2', blue: '#2f4f8f', body: '#d9572a', light: '#221c22', fur: '#6a3a26', legs: '#7a3a26', eyes: '#d9a23a', feeler: '#e9dcc4' } },
    luna: { label: 'Luna moth', about: 'It has no mouth and a week to live, and spends it being beautiful at the moon.', size: 1.35, body: { stout: 1.55, long: 0.85, head: 0.92, eyes: 1.05, legs: 0.9, fur: 1.7, feelers: 0.95 }, options: { design: 'luna', wing: 'streamer', feelers: 'plume' }, pattern: 'plain', colors: { wing: '#a9d9a0', edge: '#7a2f4a', vein: '#8cc08c', pale: '#f1e9a8', mark: '#e9c84f', spot: '#fdfbf0', body: '#f1ecdc', light: '#fffaf0', fur: '#f6f2e6', legs: '#8f3f56', eyes: '#5a8f5c', feeler: '#c99a4a' } },
    deathshead: { label: 'Death\'s-head', about: 'It has a skull on its back that it cannot see, and squeaks when it is cross. All it wants is honey.', size: 1.2, body: { stout: 1.85, long: 1.2, wings: 1.02, head: 1.05, legs: 1.0, fur: 1.05, feelers: 0.62 }, options: { design: 'deathshead', wing: 'hawk', rest: 'flat' }, pattern: 'mask', colors: { wing: '#e0a93a', edge: '#2a2226', vein: '#1f1a1e', mark: '#7a5a3a', pale: '#d9c49a', blue: '#5a7a9a', body: '#e0a93a', light: '#231d22', fur: '#2f282e', legs: '#4a3a34', eyes: '#c9502e', feeler: '#3a2f2c' } },
    caterpillar: { label: 'Caterpillar', about: 'All of it is stomach and feet. What it will be when it is grown up it does not know, and it would not believe you.', size: 0.8, options: { form: 'caterpillar' }, pattern: 'banded', colors: { wing: '#f2d34a', edge: '#1d1a20', spot: '#f6f2e4', fur: '#1d1a20', legs: '#1d1a20', pale: '#dfe8a4', ring: '#e8b23a', feeler: '#1d1a20', eyes: '#c98a2e', light: '#f6f2e4' }, gaits: { walk: CREEP, run: { ...CREEP, time: 2.1, stride: 0.62 }, stalk: { ...CREEP, time: 5.4, stride: 0.38 } }, clips: { ...over(humps), ...alive(over((p) => void aboard(p, 'W'), WORM)) } },
  },
  skeleton(t) {
    const w = t.options.form === 'caterpillar', s = crawler(onLegs(bones(t), w ? 1 : 1.3 * plan(t).b('legs')), { head: w ? 0.85 : 0.7, jaw: w ? [0, 30, 0] : [0, 0, 0], wings: w ? [] : [{ open: [0, 0, 0] }, { open: [0, 0, 0] }], rate: 3, air: 14, low: w ? 1 : 0.86, plumb: ['Silk'] }), { h } = plan(t), j = s.j('Head');
    if (w) { const m = crawlerMouth(s); return s.bone('Silk', 'Head', m).bone('Leaf', 'Tow', s.j('Body')); }
    spiral([0, j[1] - h * 0.42, j[2] + h * 1.16], h * 0.42, 1.6, 6).joints.forEach((p, i) => s.bone('Tongue' + (i + 1), i ? 'Tongue' + i : 'Head', p));
    return s.bone('Flower', 'Tow', s.j('Body'));
  },
  flesh(k) {
    const f = k.flesh, t = k.traits, { h, chest, stout } = plan(t), H = k.local('Head', h), B = k.local('Body');
    if (k.opt('form') === 'caterpillar') return void wormFlesh(k);
    f.cell = 0.0088;
    f.ball({ part: 'chest', bone: 'Body', at: B(0, 0, 0), r: chest, k: 0.02 });
    f.ball({ part: 'chest', bone: 'Body', at: B(0, chest[1] * 0.35, chest[2] * 0.42), r: [chest[0] * 0.82, chest[1] * 0.68, chest[2] * 0.55], k: 0.02 });
    // the hind body, soft and in rings
    const n = ['Abdomen', 'Abdomen2', 'Abdomen3', 'Abdomen4'], at = n.map((b) => k.j(b)), last: V3 = [0, at[3][1] * 2 - at[2][1] - 0.004, at[3][2] * 2 - at[2][2]], r = 0.046 * Math.sqrt(stout) * (0.5 + 0.5 * stout), shape = [0.7, 1, 1, 0.78, 0.4];
    f.tube({ part: 'abdomen', bones: n, k: 0.014, cap: 0.8, keys: [{ p: at[0], r: r * 0.66 }, { p: at[1], r: [r * 1.0, r * 0.98] }, { p: at[2], r: [r * 1.02, r] }, { p: at[3], r: [r * 0.78, r * 0.76] }, { p: last, r: thick(k, r * 0.34) }] });
    const line = [...at, last];
    grooves(k, 'abdomen', [0.7, 1.15, 1.6, 2.05, 2.5, 2.95, 3.4].map((v) => { const i = Math.min(3, Math.floor(v)), q = v - i, w = r * 1.12 * lerp(shape[i], shape[i + 1], q); return { y: lerp(line[i][1], line[i + 1][1], q), z: lerp(line[i][2], line[i + 1][2], q), w, up: w, down: w }; }), 0.006, 0.005);
    f.ball({ part: 'head', bone: 'Head', at: H(0, 0.1, 0.55), r: [h * 0.98, h * 0.92, h * 0.86], k: 0.014 });
    f.both(() => f.ball({ part: 'head', bone: 'Head', at: H(0.44, 0.17, 0.72), r: h * 0.56, k: 0.012 }));
    // the two brushes before its mouth, with the tongue between them
    f.both(() => f.tube({ part: 'palp', bones: ['Head'], k: 0.01, keys: [{ p: H(0.2, -0.45, 1.0), r: h * 0.2 }, { p: H(0.22, -0.2, 1.42), r: h * 0.2 }, { p: H(0.2, 0.2, 1.62), r: thick(k, h * 0.1) }] }));
    legs(k, () => ({ ...LEGS.insect, r: 0.0125 * Math.sqrt(stout), coxa: 1.3 }));
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] && y > 0.1 ? 1.5 : 1),
  fur: null,
  paint(p, c, t) {
    const w = wingTint(p.on);
    if (w) { p.set(c[w.name] ?? c.wing).tone(w.tone); return; }
    const l = legOf(p), n = noise(p.x, p.y, p.z, 0.03, t.seed), chest = plan(t).chest;
    if (t.options.form === 'caterpillar') {
      const v = (p.z / (t.body.long ?? 1) + 0.52) / 0.082, f = v - Math.floor(v), low = edge(p.under(-46, 24), 0.5, 0.2);
      if (l && !p.on) p.set(l.n < 4 ? c.legs : c.wing).mix(c.legs, l.n < 4 ? 0 : 1 - edge(p.y, 0.026, 0.006));
      else if (p.part === 'head') p.set(c.fur).mix(c.wing, t.pattern === 'banded' ? (1 - edge(Math.abs(Math.abs(p.x) - 0.018 - 0.32 * Math.max(0, p.y - 0.12)), 0.0085, 0.004)) * edge(p.ny, -0.2, 0.2) : 0);
      else if (t.pattern === 'banded') p.set(c.wing).mix(c.edge, (1 - edge(f, 0.2, 0.05)) + edge(f, 0.8, 0.05)).mix(c.spot, edge(f, 0.38, 0.05) * (1 - edge(f, 0.62, 0.05))).mix(c.edge, (1 - edge(Math.abs(f - 0.34), 0.05, 0.04))).mix(c.edge, (1 - edge(Math.abs(f - 0.66), 0.05, 0.04)));
      else {
        p.set(c.wing).mix(c.pale, 0.75 * low).mix(c.edge, 0.55 * (1 - edge(Math.min(f, 1 - f), 0.06, 0.05))).mix(c.spot, 1 - edge(Math.hypot((f - 0.5) * 0.082, (Math.abs(p.round) > 90 ? 180 - Math.abs(p.round) : p.round) * 0.0013 - 0.016), 0.0105, 0.004));
        // two eyes behind its head that do not see
        if (t.pattern === 'mask') { const d = Math.hypot(p.z / (t.body.long ?? 1) - 0.21, (p.y - 0.152) * 1.1, 0), s = edge(Math.abs(p.x), 0.02, 0.01); p.mix(c.edge, s * (1 - edge(d, 0.04, 0.004))).mix(c.ring, s * (1 - edge(d, 0.032, 0.004))).mix(c.edge, s * (1 - edge(d, 0.021, 0.004))).mix(c.spot, s * (1 - edge(Math.hypot(p.z / (t.body.long ?? 1) - 0.218, p.y - 0.16), 0.008, 0.003))); }
      }
    } else if (l && !p.on) p.set(c.legs).mix(c.light, 0.35 * joints(p, 0.05));
    else if (p.part === 'abdomen') {
      const v = (p.s * 7.3) % 1;
      p.set(c.body);
      if (t.pattern === 'plain') p.mix(c.light, 0.3 * (1 - edge(Math.abs(v - 0.06), 0.06, 0.04)) * edge(p.s, 0.1, 0.1));
      else p.mix(c.light, edge(v, 0.58, 0.05) * edge(p.s, 0.1, 0.02)).mix(c.blue, t.pattern === 'mask' ? 1 - edge(Math.abs(p.x), 0.012 * (1 - 0.4 * p.s), 0.004) : 0);
      p.mix(c.fur, 0.6 * p.under(-60, 20) * (t.pattern === 'banded' ? 0 : 0.6));
    } else if (p.part === 'palp') p.set(c.body).mix(c.light, 0.7 * edge(-p.ny, 0.1, 0.4));
    else p.set(p.part === 'chest' ? c.fur : c.body).mix(c.fur, p.part === 'head' && p.on !== 'lid' ? 0.75 * edge(p.ny, 0.35, 0.25) : 0);
    // a face on its back that it cannot see
    if (t.pattern === 'mask' && t.options.form !== 'caterpillar' && p.part === 'chest' && p.ny > 0.2) {
      const x = Math.abs(p.x) / chest[0], z = p.z / chest[2], r = Math.hypot(x / 0.44, (z - 0.12) / 0.36), jaw = Math.max(x / 0.24, Math.abs(z + 0.3) / 0.17);
      p.mix(c.pale, 1 - edge(Math.min(r, jaw), 1, 0.06)).mix(c.fur, 1 - edge(Math.hypot(x - 0.19, z - 0.06), 0.135, 0.03)).mix(c.fur, 1 - edge(Math.hypot(x * 1.6, z + 0.16), 0.07, 0.03)).mix(c.fur, (1 - edge(Math.abs(((x + 0.06) * 8.5) % 1 - 0.5), 0.12, 0.08)) * (1 - edge(Math.abs(z + 0.34), 0.1, 0.03)) * (x < 0.22 ? 0.8 : 0));
    }
    if (p.on === 'lid') p.set(c.fur).tone(1.3).mix(c.light, 0.1);
    p.on ||= 'skin';
    p.tone(0.94 + 0.12 * n);
    if (p.on === 'skin') p.mix([1, 1, 1], 0.5 * gloss(p, 12, undefined, 0.3) * (p.part === 'chest' ? 0 : t.options.form === 'caterpillar' ? 0.9 : 1));
  },
  channels: { feeler: { kind: 'plastic', color: 'feeler' }, vein: { kind: 'leather', color: 'vein', ink: false }, tongue: { kind: 'leather', color: 'tongue' }, pane: { kind: 'glass', color: 'pane', opacity: 0.3 }, thorn: { kind: 'plastic', color: 'legs' }, petal: { kind: 'cloth', color: '#f2ede4' }, heart: { kind: 'felt', color: '#e0a52e' }, stem: { kind: 'leather', color: '#6a8f45' }, silk: { kind: 'cloth', color: '#f4f1ea', ink: false } },
  parts(k) {
    const t = k.traits, { h, eye, b, chest, moth } = plan(t), J = k.j('LeftEye');
    if (k.opt('form') === 'caterpillar') return void wormParts(k);
    k.anchor('eye', { bone: 'Head', at: J, up: [0, 1, 0.01], ahead: [0.72, 0.14, 0.74], r: eye });
    k.eye({ at: J, r: eye / (1 + 0.12 * t.toon), dir: [0.72, 0.14, 0.74], iris: 0.74, pupil: 0.58, lid: 12, rim: 0.12, glint: 0.3 });
    if (moth) plume(k, 'feeler', [k.j('LeftFeeler1'), k.j('LeftFeeler2'), k.j('LeftFeeler3'), tipOf(k)], 0.0055, 0.05 * Math.sqrt(b('feelers')));
    else feelers(k, 'feeler', t.options.rest === 'flat' ? [0.007, 0.006] : [0.0052, 0.0038], { pieces: 9, knob: 0.12, club: t.options.rest === 'flat' ? [0.0075, 0.0075, 0.014] : [0.0095, 0.0095, 0.019] });
    paintWings(k);
    const c = spiral(k.j('Tongue1'), h * 0.42, 1.6, 6), g = along(k, c.joints.map((_, i) => 'Tongue' + (i + 1)));
    sweepTongue(k, c.pts, g);
    bloom(k, 'Flower', BIG, [0, 0.085, k.j('Head')[2] + h * 1.0 + 0.075], 0.13);
    const fur = b('fur'), skull = (p: { x: number; z: number; n: Vector3 }) => t.pattern === 'mask' && p.n.y > 0.35 && Math.hypot(p.x / (chest[0] * 0.5), (p.z - 0.01) / (chest[2] * 0.62)) < 1;
    if (fur > 0.02) tuft(k, (p) => (p.part === 'chest' && p.y > k.j('Body')[1] - chest[1] * 0.75 && !skull(p) ? 1 : p.part === 'abdomen' && p.s < 0.12 ? 0.8 : 0), { len: 0.045 * fur, wide: 0.0125, gap: 0.0175, rise: 0.5 });
    if (fur > 1) tuft(k, (p) => (p.part === 'head' && p.n.y > 0.2 && p.z < J[2] - eye * 0.2 ? 1 : 0), { len: 0.03 * fur, wide: 0.01, gap: 0.016, rise: 0.6 });
    tips(k, 0.013, 0.003, 'thorn');
    places(k, {});
  },
  gaits: crawl(6),
  clips: { ...over(held), ...alive(CLIPS) },
  wear: WEAR,
});

