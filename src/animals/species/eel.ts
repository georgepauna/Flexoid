import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { addGrid } from '../../core/builder';
import { box, lathe } from '../../core/prims';
import { breathe, clip, float, fold, rounds, scull, SWIMMER } from '../clips/swimmer';
import { curve, Kit } from '../kit';
import { cells, cloud, edge, noise, patches, RGB, spots, Spot, stripes } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import type { V3 } from '../skel';
import { along, arm, at3, blade, drawFin, Fin, finOf, finSurface, flank, hoop, Hull, lateral, lay, moveFin, patch, places, rayed, Station, stud, SwimJoints, SwimSkel, swimmer, SwimStyle, swimwear, undulate } from '../swimmers';
import { AnimalClip, ClipContext, ClipKind, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

/**
 * The long ones of the water. A `Build` is an outline with a head on it; what is behind `neck` is made longer by `long`,
 * what is ahead of it bigger by `head`. The fin on the back and the one under it are one hem that ends at the tip of the tail.
 */
interface Build {
  st: Station[];
  /** The joint of the head. */
  neck: number;
  eye: { z: number; round: number; r: number; lid: number; slant?: number; iris?: number; pupil?: number; dir?: V3 };
  /** How far the mouth is cut back from the nose, the height of its corner and of its tip, how it hangs, and how thick the lips are. Null: a sucker. */
  mouth: { back: number; corner: number; tip: number; sag?: number; lip: number; chin?: number } | null;
  /** Where the hem begins on the back and under the belly, how high it is there; none: null. */
  back: { from: number; to?: number; high: number; end?: number } | null;
  low: { from: number; to?: number; high: number; end?: number } | null;
  gill: { z: number; round: number };
  girth: number;
  style: Partial<SwimStyle>;
}
const S = (z: number, w: number, up: number, down = up, y = 0): Station => ({ z, w, up, down, y });
const BUILDS: Record<string, Build> = {
  // a neck like a bull's behind a small face
  moray: {
    st: [S(0.55, 0.02, 0.018, 0.018, 0.004), S(0.52, 0.036, 0.036, 0.034, 0.002), S(0.455, 0.052, 0.06, 0.056), S(0.385, 0.066, 0.094, 0.076), S(0.29, 0.067, 0.122, 0.09), S(0.15, 0.062, 0.112, 0.092), S(-0.07, 0.056, 0.088, 0.086), S(-0.32, 0.044, 0.066, 0.066), S(-0.56, 0.03, 0.046, 0.045), S(-0.74, 0.016, 0.027, 0.027), S(-0.84, 0.006, 0.01, 0.01)],
    neck: 0.31, eye: { z: 0.478, round: 40, r: 0.0205, lid: 16, slant: 8 }, mouth: { back: 0.165, corner: -0.018, tip: -0.002, sag: 0.006, lip: 0.0095 },
    back: { from: 0.27, high: 0.052 }, low: { from: -0.12, high: 0.036 }, gill: { z: 0.245, round: -4 }, girth: 0.1, style: {},
  },
  // thin as a strap, all fin, with a jaw like tweezers
  ribbon: {
    st: [S(0.62, 0.0085, 0.009, 0.009, 0.004), S(0.585, 0.016, 0.017, 0.016, 0.002), S(0.53, 0.026, 0.032, 0.03), S(0.46, 0.029, 0.043, 0.038), S(0.36, 0.027, 0.041, 0.039), S(0.1, 0.026, 0.041, 0.04), S(-0.3, 0.024, 0.038, 0.037), S(-0.65, 0.018, 0.03, 0.029), S(-0.86, 0.01, 0.017, 0.016), S(-0.95, 0.005, 0.008, 0.008)],
    neck: 0.44, eye: { z: 0.548, round: 32, r: 0.0165, lid: 6, iris: 0.62 }, mouth: { back: 0.115, corner: -0.006, tip: 0.004, sag: 0.003, lip: 0.0058 },
    back: { from: 0.43, high: 0.066, end: 0.04 }, low: { from: 0.1, high: 0.03 }, gill: { z: 0.4, round: -10 }, girth: 0.24, style: {},
  },
  // blunt and broad, with nothing on its back and one long fin under it
  electric: {
    st: [S(0.5, 0.05, 0.026, 0.03, 0.002), S(0.465, 0.078, 0.048, 0.05), S(0.39, 0.092, 0.066, 0.07), S(0.28, 0.092, 0.085, 0.09), S(0.12, 0.086, 0.094, 0.098), S(-0.1, 0.072, 0.086, 0.09), S(-0.34, 0.052, 0.07, 0.074), S(-0.58, 0.032, 0.05, 0.052), S(-0.76, 0.016, 0.031, 0.032), S(-0.86, 0.007, 0.013, 0.013)],
    neck: 0.26, eye: { z: 0.432, round: 46, r: 0.0145, lid: 8, iris: 0.5 }, mouth: { back: 0.1, corner: -0.004, tip: 0.008, sag: -0.006, lip: 0.0125, chin: 0.01 },
    back: null, low: { from: 0.12, high: 0.072, end: 0.04 }, gill: { z: 0.255, round: -8 }, girth: 0.08, style: { much: 0.05, from: 0.35, arms: 0.8 },
  },
  // a pencil with eyes
  garden: {
    st: [S(0.59, 0.017, 0.013, 0.015, -0.004), S(0.565, 0.029, 0.026, 0.026, -0.002), S(0.515, 0.036, 0.038, 0.036), S(0.44, 0.031, 0.034, 0.033), S(0.32, 0.027, 0.029, 0.029), S(0, 0.026, 0.028, 0.028), S(-0.4, 0.024, 0.026, 0.026), S(-0.7, 0.017, 0.02, 0.02), S(-0.86, 0.009, 0.012, 0.012), S(-0.92, 0.005, 0.007, 0.007)],
    neck: 0.45, eye: { z: 0.538, round: 28, r: 0.0255, lid: 8, iris: 0.62 }, mouth: { back: 0.045, corner: -0.012, tip: 0.002, sag: 0, lip: 0.0072, chin: 0.006 },
    back: { from: 0.4, high: 0.016 }, low: { from: -0.1, high: 0.013 }, gill: { z: 0.415, round: -4 }, girth: 0.24, style: {},
  },
  // a mouth that has grown a tail
  gulper: {
    st: [S(0.6, 0.03, 0.022, 0.024, 0.03), S(0.56, 0.054, 0.038, 0.062, 0.028), S(0.47, 0.086, 0.05, 0.12, 0.022), S(0.35, 0.106, 0.062, 0.165, 0.014), S(0.22, 0.09, 0.066, 0.14, 0.008), S(0.1, 0.055, 0.06, 0.074, 0.002), S(-0.04, 0.036, 0.046, 0.046), S(-0.3, 0.023, 0.03, 0.03), S(-0.6, 0.0135, 0.018, 0.018), S(-0.9, 0.008, 0.0105, 0.0105), S(-1.08, 0.0055, 0.007, 0.007)],
    neck: 0.13, eye: { z: 0.555, round: 62, r: 0.0125, lid: 4, iris: 0.5 }, mouth: { back: 0.385, corner: -0.016, tip: 0.018, sag: -0.01, lip: 0.0105 },
    back: { from: 0.02, to: -0.78, high: 0.03 }, low: { from: -0.08, to: -0.72, high: 0.022 }, gill: { z: 0.09, round: -22 }, girth: 0.0, style: { gape: 13 },
  },
  // no jaw at all: a round mouth to hold on with
  lamprey: {
    st: [S(0.535, 0.064, 0.064, 0.06, -0.006), S(0.5, 0.068, 0.07, 0.066, -0.004), S(0.43, 0.05, 0.057, 0.053), S(0.35, 0.047, 0.057, 0.052), S(0.2, 0.052, 0.062, 0.06), S(-0.05, 0.051, 0.062, 0.061), S(-0.32, 0.041, 0.054, 0.053), S(-0.56, 0.026, 0.042, 0.041), S(-0.74, 0.013, 0.028, 0.027), S(-0.84, 0.006, 0.012, 0.012)],
    neck: 0.28, eye: { z: 0.405, round: 26, r: 0.02, lid: 6, iris: 0.66 }, mouth: null,
    back: { from: -0.3, high: 0.062, end: 0.05 }, low: { from: -0.52, high: 0.034, end: 0.046 }, gill: { z: 0.33, round: 2 }, girth: 0.06, style: { much: 0.1 },
  },
  // a silver strap with a red plume, taller than it is wide by four
  oar: {
    st: [S(0.62, 0.01, 0.014, 0.02, -0.012), S(0.595, 0.018, 0.04, 0.034, -0.006), S(0.55, 0.026, 0.076, 0.054), S(0.47, 0.03, 0.088, 0.072), S(0.32, 0.03, 0.09, 0.082), S(0.05, 0.028, 0.086, 0.082), S(-0.3, 0.024, 0.07, 0.068), S(-0.62, 0.017, 0.048, 0.046), S(-0.84, 0.01, 0.026, 0.025), S(-0.98, 0.005, 0.01, 0.01)],
    neck: 0.46, eye: { z: 0.55, round: 12, r: 0.03, lid: 4, iris: 0.7 }, mouth: { back: 0.045, corner: -0.034, tip: -0.008, lip: 0.0075 },
    back: { from: 0.5, high: 0.056, end: 0.03 }, low: null, gill: { z: 0.462, round: -10 }, girth: 0.26, style: { much: 0.05, from: 0.3, head: 0.2 },
  },
  // clear as water, and nearly all eyes
  elver: {
    st: [S(0.47, 0.013, 0.013, 0.014), S(0.445, 0.024, 0.029, 0.027), S(0.385, 0.041, 0.056, 0.05), S(0.29, 0.046, 0.056, 0.052), S(0.17, 0.036, 0.054, 0.05), S(-0.02, 0.032, 0.054, 0.052), S(-0.22, 0.025, 0.044, 0.043), S(-0.4, 0.016, 0.03, 0.03), S(-0.52, 0.008, 0.015, 0.015), S(-0.58, 0.005, 0.007, 0.007)],
    neck: 0.27, eye: { z: 0.392, round: 22, r: 0.0345, lid: 2, iris: 0.78, pupil: 0.72 }, mouth: { back: 0.06, corner: -0.014, tip: -0.006, sag: 0.002, lip: 0.0085 },
    back: { from: 0.08, high: 0.05, end: 0.05 }, low: { from: -0.04, high: 0.04, end: 0.05 }, gill: { z: 0.255, round: -8 }, girth: 0.1, style: { much: 0.12 },
  },
};

interface Shape { b: Build; h: Hull; eye: V3; er: number; mouth: { corner: V3; tip: V3; open: number; sag: number } | null; gill: V3; nostril: V3; fins: Fin[]; joints: SwimJoints; Z(z: number): number; H: number; run: number[] }
const MADE = new WeakMap<Traits, Shape>(), OPEN = 9;
const SPINE = ['Head', 'Chest4', 'Chest3', 'Chest2', 'Chest', 'Body', 'Loin', 'Hips', 'Hips2', 'Hips3', 'Hips4', 'Tail1', 'Tail2', 'Tail3', 'Tail4', 'Tail5', 'Tail6', 'Tail7', 'Tail8', 'Tail9', 'Tail10'];
function shapeOf(t: Traits): Shape {
  // (kept for every animal: the paint asks for it at every point)
  const had = MADE.get(t);
  if (had) return had;
  const b = BUILDS[t.options.build] ?? BUILDS.moray, { long, thick } = t.body, H = t.body.head * (1 + 0.1 * t.toon), n = b.neck;
  const Z = (z: number) => (z > n ? n * long + (z - n) * H : z * long), fat = (z: number) => lerp(thick, H * lerp(1, thick, 0.3), smoothstep(n - 0.1, n + 0.12, z));
  const h = new Hull(b.st.map((s) => { const f = fat(s.z); return { z: Z(s.z), y: (s.y ?? 0) * H, w: s.w * f, up: s.up * f * lerp(1, t.body.nape, Math.exp(-(((s.z - n + 0.02) / 0.13) ** 2))), down: (s.down ?? s.up) * f }; }));
  const er = b.eye.r * t.body.eyes * H * (1 + 0.1 * t.toon), eye = h.on(Z(b.eye.z), b.eye.round, -er * 0.4), M = b.mouth, y0 = h.at(h.nose).y;
  const mouth = M && { tip: [0, y0 + (M.tip - (b.st[0].y ?? 0)) * H, h.snout - 0.004] as V3, corner: [0, y0 + (M.corner - (b.st[0].y ?? 0)) * H, h.nose - M.back * H * t.body.mouth] as V3, open: OPEN, sag: (M.sag ?? 0) * H };
  const last = h.end, neck = Z(n), chest = [1, 2, 3, 4].map((i) => (neck * i) / 5), back = [1, 2, 3, 4, 5].map((i) => (last * 0.42 * i) / 6), tail = Array.from({ length: 10 }, (_, i) => lerp(last * 0.42, last * 0.97, i / 10));
  const s: Shape = { b, h, eye, er, mouth, gill: h.on(Z(b.gill.z), b.gill.round), nostril: h.on(lerp(h.nose, eye[2], 0.35), 40), fins: [], joints: null!, Z, H, run: [neck, ...[...chest].reverse(), 0, ...back, ...tail] };
  s.fins = finsOf(t, s);
  s.joints = { hull: h, head: neck, chest, back, tail, jaw: mouth ? [mouth.corner[1], mouth.corner[2] - 0.01] : [y0, h.nose - 0.035], eye, fins: s.fins, style: { much: 0.115, from: 0.1, head: 0.26, arms: 0.6, soft: 1.2, bank: 8, ...b.style } };
  MADE.set(t, s);
  return s;
}
/** A hem along the back (or, `low`, the belly), `high(f)` units out; one that ends with the body goes round to the tip of its tail, where the two of them meet. */
function hem(s: Shape, name: string, from: number, to: number | undefined, high: (f: number) => number, o: Partial<Fin> & { low?: boolean; lean?: number } = {}): Fin {
  const { low, lean = 0.5, ...rest } = o, { h } = s, z0 = s.Z(from), z1 = to === undefined ? h.end : s.Z(to), n = 18, g = low ? -1 : 1, C = rest.chains ?? 8, root: V3[] = [], rim: V3[] = [];
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1), z = lerp(z0, z1, f), turn = to === undefined ? smoothstep(0.84, 1, f) : 0, a = lerp(Math.atan(lean), Math.PI / 2, turn), u = high(f), p = low ? h.low(z, -0.01) : h.top(z, -0.01);
    if (to === undefined && i === n - 1) p[1] = h.at(h.end).y;
    root.push(p);
    rim.push([0, p[1] + g * (Math.cos(a) * u + 0.01 * (1 - turn)), p[2] - Math.sin(a) * u]);
  }
  // (each chain of its bones on the bone of the back that is under it)
  const on = Array.from({ length: C }, (_, c) => { const z = lerp(z0, z1, (c + 0.5) / C); let k = 0; while (k < s.run.length - 1 && s.run[k + 1] > z) k++; return SPINE[k]; });
  return { name, on, role: 'other', chains: C, joints: 1, rays: Math.max(6, Math.round((z0 - z1) / 0.034)), scallop: 0.1, thick: 0.0042, lines: [root, rim], ...rest };
}
function finsOf(t: Traits, s: Shape): Fin[] {
  const { b, h, H, Z } = s, F = t.body.fins, out: Fin[] = [], build = t.options.build, rise = (e: { high: number; end?: number }) => (f: number) => F * lerp(e.high, e.end ?? e.high * 0.8, smoothstep(0.5, 1, f)) * (0.15 + 0.85 * smoothstep(0, 0.12, f)) * (e.end === undefined ? 1 : 1 - 0.2 * smoothstep(0.75, 0.9, f));
  const fade = (g: (f: number) => number, to?: number) => (f: number) => g(f) * (to === undefined ? 1 : 1 - 0.9 * smoothstep(0.7, 1, f));
  if (b.back) out.push(hem(s, 'Dorsal', b.back.from, b.back.to, fade(rise(b.back), b.back.to), { lean: build === 'oar' ? 0.25 : 0.5, chains: b.back.from < 0 ? 6 : 8 }));
  if (build === 'lamprey') out.push(hem(s, 'Fore', -0.02, -0.25, (f) => F * 0.056 * Math.sin(Math.PI * Math.pow(f, 0.8)) ** 0.8, { chains: 2 }));
  if (b.low) out.push(hem(s, 'Anal', b.low.from, b.low.to, fade(rise(b.low), b.low.to), { low: true, chains: 6 }));
  if (build === 'electric') out.push(arm(h, 'Pectoral', 'Chest4', { z0: Z(0.235), r0: -4, z1: Z(0.205), r1: -30 }, [[0.04 * F, 0.02 * F, -0.055 * F], [0.058 * F, -0.008 * F, -0.075 * F], [0.05 * F, -0.04 * F, -0.066 * F], [0.028 * F, -0.052 * F, -0.035 * F]], { rays: 8, joints: 2 }));
  if (build === 'elver') out.push(arm(h, 'Pectoral', 'Chest4', { z0: Z(0.235), r0: -6, z1: Z(0.22), r1: -34 }, [[0.03 * F, 0.012 * F, -0.035 * F], [0.042 * F, -0.008 * F, -0.045 * F], [0.028 * F, -0.034 * F, -0.034 * F]], { rays: 6, joints: 1 }));
  if (build === 'oar') {
    // a plume on the forehead, and two oars nobody has ever seen it row with
    const a = h.top(Z(0.578)), c = h.top(Z(0.5));
    out.push({ name: 'Crest', role: 'other', on: 'Head', joints: 3, chains: 3, rays: 6, scallop: 0.13, thick: 0.0075, lines: [[[0, a[1] - 0.012, a[2]], [0, c[1] - 0.012, c[2]]], [[0, a[1] + 0.14 * F, a[2] - 0.01], [0, c[1] + 0.11 * F, c[2] - 0.06]], [[0, a[1] + 0.26 * F, a[2] - 0.13], [0, c[1] + 0.2 * F, c[2] - 0.17]]] });
    out.push(blade('Oar', 'Chest4', 'other', ([[0.014, -0.004, 0], [0.05, -0.09, -0.01], [0.075, -0.19, -0.09], [0.085, -0.26, -0.2], [0.09, -0.3, -0.31], [0.092, -0.32, -0.4]] as V3[]).map(([x, y, z]) => { const p = h.low(Z(0.41)); return [x * F, p[1] + y * F, p[2] + z * F]; }), [0.026, 0.016, 0.014, 0.018, 0.085, 0.02].map((w) => w * F), { pair: true, joints: 4, rays: 5, thick: 0.006, ahead: [0, 0.55, 0.84] }));
  }
  if (t.options.nose === 'leaves') {
    const p = h.on(h.nose - 0.012, 58, -0.002), L = 0.085 * H * t.body.nose;
    out.push(blade('Leaf', 'Head', 'other', ([[0, 0, 0], [0.12, 0.42, 0.3], [0.38, 0.82, 0.62], [0.72, 1.12, 0.62]] as V3[]).map(([x, y, z]) => [p[0] + x * L, p[1] + y * L, p[2] + z * L]), [0.012, 0.022, 0.075, 0.03].map((w) => w * H * t.body.nose), { pair: true, joints: 2, rays: 7, thick: 0.004, ahead: [0.5, -0.35, 0.8], scallop: 0.12 }));
  }
  return out;
}
/**
 * A hem's bones hold only the outer half of it, and what is under it the rest: an eel bends so tightly that eight stiff
 * pieces side by side would leave its back. (At the tip of the tail, where the two hems meet, neither has a say.)
 */
function hug(k: Kit, name: string): void {
  const fin = (k.skel as SwimSkel).fins.find((f) => f.name === name)!, at = finSurface(fin), s = k.sink('coat'), roots = new Map<string, Float32Array>(), body = (f: string) => { let r = roots.get(f); if (!r) roots.set(f, (r = Float32Array.from(k.trunkAt(at(+f)(0))))); return r; };
  for (const g of k.tags) {
    if (!g.on.startsWith(`fin|${name}|`)) continue;
    const [, , f] = g.on.split('|'), b = body(f), own = 0.6 * (1 - smoothstep(0.86, 1, +f)), o = g.from * 4, w = new Map<number, number>();
    for (let i = 0; i < 4; i++) w.set(s.si[o + i], (w.get(s.si[o + i]) ?? 0) + s.sw[o + i] * own);
    b.forEach((v, i) => v > 0.001 && w.set(i, (w.get(i) ?? 0) + v * (1 - own)));
    const top = [...w].sort((x, y) => y[1] - x[1]).slice(0, 4), sum = top.reduce((a, x) => a + x[1], 0);
    for (let i = 0; i < 4; i++) (s.si[o + i] = top[i]?.[0] ?? 0), (s.sw[o + i] = (top[i]?.[1] ?? 0) / sum);
  }
}
/** Teeth as thin as pins, leaning back, along a line and its mirror image. */
function needles(k: Kit, line: V3[], n: number, long: (f: number) => number, g: number, bone: string): void {
  const c = curve(line.map((q) => new Vector3(...q))), skin = k.on(bone);
  k.sides((s) => { for (let i = 0; i < n; i++) { const f = i / (n - 1), q = c(f), l = long(f), x = q.x * s; k.spike('tooth', [[x, q.y - g * l * 0.35, q.z], [x, q.y + g * l * 0.45, q.z + l * 0.08], [x * 0.97, q.y + g * l, q.z - l * 0.16]], l * 0.23, skin, { steps: 3, cols: 6 }); } });
}
/** The line of a lip on the left side, from the corner of the mouth to the nose: `g` 1 the upper one, -1 the lower, `off` from the cut. */
function lipLine(s: Shape, g: number, off: number, n = 6, out = 0): V3[] {
  const { h, mouth } = s, { corner: c, tip } = mouth!, l = tip[2] - c[2], open = Math.tan((OPEN * Math.PI) / 360);
  return Array.from({ length: n }, (_, i) => {
    const f = Math.sin((i / (n - 1)) * Math.PI * 0.5), z = lerp(c[2] - 0.004, h.nose, f), u = clamp((z - c[2]) / (l * 1.6), 0, 1), y = lerp(c[1], tip[1], clamp((z - c[2]) / l, 0, 1)) + mouth!.sag * 4 * u * (1 - u) + g * (off + Math.max(0, z - c[2]) * open), e = h.at(z), v = y > e.y ? e.up : e.down;
    return [e.w * Math.sqrt(Math.max(0.04, 1 - ((y - e.y) / v) ** 2)) + out, y, z];
  });
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------
const AHEAD = ['Chest', 'Chest2', 'Chest3', 'Chest4', 'Head'], BEHIND = SPINE.slice(6), Z1 = new Vector3(0, 0, 1);
interface Run { ahead: number[]; behind: number[]; at: number[][]; len: number; front: number }
const RUNS = new WeakMap<object, Run>();
/** How far along the body, from the nose (0) to the tip of the tail (1), the middle of every bone is; and how long each of them is (`at`). */
function runOf(p: APose): Run {
  const s = p.skel as SwimSkel, had = RUNS.get(s);
  if (had) return had;
  const z = (n: string) => s.at[s.index[n]].z, len = s.nose.z - s.end.z, f = (v: number) => (s.nose.z - v) / len, next = (names: string[], end: number) => names.map((_, i) => (i + 1 < names.length ? z(names[i + 1]) : end)), mid = (names: string[], end: number) => next(names, end).map((e, i) => f((z(names[i]) + e) / 2));
  const long = (names: string[], end: number) => [Math.abs(z(names[0])), ...next(names, end).map((e, i) => Math.abs(e - z(names[i])))], r = { ahead: mid(AHEAD, s.nose.z), behind: mid(BEHIND, s.end.z), at: [long(AHEAD, s.nose.z), long(BEHIND, s.end.z)], len, front: s.nose.z / len };
  RUNS.set(s, r);
  return r;
}
/** Laid along a curve: which way it points at a place along it (0 the nose, 1 the tip of its tail), degrees to its left and up. Lies on top of the stroke. */
function wind(p: APose, way: (x: number) => [number, number]): void {
  const r = runOf(p), [l0, u0] = way(r.front);
  p.left += l0;
  p.up += u0;
  for (const [bones, at] of [[AHEAD, r.ahead], [BEHIND, r.behind]] as const) { let l = l0, u = u0; bones.forEach((b, i) => { const [a, c] = way(at[i]); p.turn(b, u - c, a - l); l = a; u = c; }); }
}
/** At rest: an S on its side, its front a little up; `k` how much of it. */
const ease = (p: APose, k: number, at = 0): void => { if (k) wind(p, (x) => [k * 42 * Math.sin(TAU * (0.95 * x + 0.1 + at)) * (0.3 + 0.7 * smoothstep(0.02, 0.45, x)), k * (6 + 27 * Math.sin(TAU * (1.15 * x + 0.96 + at)) * smoothstep(1.25, 0.2, x))]); };

/** A way through the water that a body can go along: by its length, with a frame that turns as little as it can (its own back stays up where the way begins and ends). */
interface Way { long: number; at(s: number): Vector3; frame(s: number): Quaternion }
function wayOf(pts: V3[], n = 260, back?: (p: Vector3, f: number) => Vector3): Way {
  const c = curve(pts.map((q) => new Vector3(...q))), P = Array.from({ length: n + 1 }, (_, i) => c(i / n)), run = [0];
  for (let i = 1; i <= n; i++) run.push(run[i - 1] + P[i].distanceTo(P[i - 1]));
  const T = P.map((_, i) => P[Math.min(n, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize()), F: Quaternion[] = [new Quaternion().setFromUnitVectors(Z1, T[0])];
  for (let i = 1; i <= n; i++) F.push(new Quaternion().setFromUnitVectors(T[i - 1], T[i]).multiply(F[i - 1]));
  // (what it has rolled by at the end is taken out again on the way)
  const flat = new Quaternion().setFromUnitVectors(Z1, T[n]), off = flat.clone().invert().multiply(F[n]), roll = 2 * Math.atan2(off.z, off.w), spun = roll > Math.PI ? roll - TAU : roll < -Math.PI ? roll + TAU : roll;
  if (back) F.forEach((q, i) => { const z = T[i], y = back(P[i], i / n), x = y.cross(z).normalize(); q.setFromRotationMatrix(new Matrix4().makeBasis(x, z.clone().cross(x), z)); });
  else F.forEach((q, i) => q.multiply(new Quaternion().setFromAxisAngle(Z1, (-spun * run[i]) / run[n])));
  const spot = (s: number): [number, number] => { let i = 0, j = n; while (j - i > 1) { const m = (i + j) >> 1; if (run[m] <= s) i = m; else j = m; } return [i, (s - run[i]) / (run[j] - run[i])]; };
  // (it goes on straight at both ends)
  return { long: run[n], at: (s) => { if (s <= 0) return P[0].clone().addScaledVector(T[0], s); if (s >= run[n]) return P[n].clone().addScaledVector(T[n], s - run[n]); const [i, f] = spot(s); return P[i].clone().lerp(P[i + 1], f); }, frame: (s) => { if (s <= 0) return F[0].clone(); if (s >= run[n]) return F[n].clone(); const [i, f] = spot(s); return F[i].clone().slerp(F[i + 1], f); } };
}
/** Every joint of it on a way, its nose at `nose` along it; `still` keeps the middle of the animal where that is when it lies straight, whatever way it goes. */
function follow(p: APose, w: Way, nose: number, still = 1): void {
  const r = runOf(p), s0 = nose - r.front * r.len, root = w.at(s0), q0 = w.frame(s0), mid = root.clone(), rest = new Vector3();
  let n = 1;
  p.turns.set('Body', q0.clone().multiply(p.turns.get('Body') ?? new Quaternion()));
  for (const [bones, long, g] of [[AHEAD, r.at[0], 1], [BEHIND, r.at[1], -1]] as const) {
    let s = s0, at = root, up = q0, z = 0;
    // (the first bone hangs on the root's, which reaches as far as its joint)
    const step = (l: number): Vector3 => { let a = s + g * l; for (let i = 0; i < 4; i++) { const d = w.at(a).distanceTo(at); a += g * (l - d); } s = a; return w.at(a); };
    at = root.clone().add(new Vector3(0, 0, g * long[0]).applyQuaternion(q0));
    s = s0 + g * long[0];
    z = g * long[0];
    bones.forEach((b, i) => {
      mid.add(at); rest.z += z; n++;
      const was = s, to = step(long[i + 1]), d = to.clone().sub(at).multiplyScalar(g).normalize(), q = w.frame((was + s) / 2), f = new Vector3(0, 0, 1).applyQuaternion(q);
      q.premultiply(new Quaternion().setFromUnitVectors(f, d));
      p.turns.set(b, up.clone().invert().multiply(q).multiply(p.turns.get(b) ?? new Quaternion()));
      up = q;
      at = at.clone().addScaledVector(d, g * long[i + 1]);
      z += g * long[i + 1];
    });
  }
  mid.multiplyScalar(1 / n);
  rest.multiplyScalar(1 / n);
  p.x += root.x - (mid.x - rest.x) * still;
  p.y += root.y - (mid.y - rest.y) * still;
  p.z += root.z - (mid.z - rest.z) * still;
}
/** Something it has swallowed on its way down: the body `much` thicker round a place along it (0 the nose). */
function bulge(p: APose, at: number, much: number, wide = 0.07): void {
  const r = runOf(p), size = (x: number) => 1 + much * Math.exp(-(((x - at) / wide) ** 2)), root = size(r.front), put = (b: string, v: number) => { p.scales.set(b, [v, v, v]); p.turn(b, 0.05); };
  put('Body', root);
  for (const [bones, xs] of [[AHEAD, r.ahead], [BEHIND, r.behind]] as const) { let was = root; bones.forEach((b, i) => { const v = size(xs[i]); put(b, v / was); was = v; }); }
}
/** Something hidden in it brought out: `k` 0 to 1 of the size it is drawn for. */
const HIDE = 60, out = (p: APose, bone: string, k: number): void => { if (p.skel.has(bone) && k > 0) { const s = lerp(1, HIDE, k); p.scales.set(bone, [s, s, s]); p.turn(bone, 0.3); } };

/** How much the hem of a build ripples, degrees: what holds its body stiff swims with nothing else. */
const RIPPLE: Record<string, number> = { moray: 13, ribbon: 26, electric: 34, garden: 7, gulper: 11, lamprey: 11, oar: 32, elver: 16 };
interface Trim { rest?: number; dance?: number; rip?: number; rate?: number; lean?: number; at?: number }
/** What comes on top of every clip: the S it lies in, its hem, its plumes, and a sucker for a jaw. */
function trim(p: APose, t: number, u: number, a: ClipContext, loop: boolean, o: Trim): void {
  const b = a.options.build, w = (RIPPLE[b] ?? 12) * (o.rip ?? 1), at = o.at ?? (loop ? u * rounds(a, o.rate ?? 0.9) : t * (o.rate ?? 0.9)), lean = o.lean ?? 0;
  ease(p, (o.rest ?? 0) * (b === 'oar' || b === 'electric' ? 0.7 : 1));
  // (some up and down in the wave as well, or from the side nobody sees that it swims)
  if (o.dance) wind(p, (x) => [0, o.dance! * Math.sin(TAU * (1.35 * x - at)) * smoothstep(-0.05, 0.35, x)]);
  moveFin(p, 'Dorsal', { wave: w, at, turns: 2.4 });
  moveFin(p, 'Fore', { wave: w, at, turns: 0.6 });
  moveFin(p, 'Anal', { wave: w * (b === 'electric' ? 1 : 0.8), at: at + 0.3, turns: b === 'electric' ? 2.7 : 1.7 });
  moveFin(p, 'Crest', { sweep: 30 * lean + 5 * wave(at), curl: 16 * lean + 9 * wave(at - 0.2), flap: 5 * wave(at + 0.4) });
  moveFin(p, 'Oar', { sweep: 34 * lean + 5 * wave(at * 1), curl: 12 * wave(at - 0.25), flap: 5 * wave(at + 0.2) });
  moveFin(p, 'Leaf', { flap: 7 * wave(at * 2) - 8 * lean, curl: 14 * wave(at * 2 - 0.2), sweep: 24 * lean });
  if (b === 'lamprey') { const v = 0.84 + 0.0105 * clamp(p.gape, 0, 50); p.scales.set('Jaw', [v, v, 1]); p.gape = OPEN; p.turn('Jaw', 0.2); }
}
const mine = (c: AnimalClip, o: Trim = {}): AnimalClip => ({ ...c, fn: (p, t, u, a) => { c.fn(p, t, u, a); trim(p, t, u, a, c.loop, o); } });
const own = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], o: Trim = {}, more: Partial<AnimalClip> = {}): AnimalClip => mine(clip(label, kind, length, loop, fn, more), o);

/** Lying in wait: the body in folds behind, the head held out of them. `k` how far drawn together. */
const lurk = (p: APose, k: number, sway = 0): void => wind(p, (x) => [k * (72 * Math.sin(TAU * (1.5 * x - 0.3)) * smoothstep(0.16, 0.42, x) + sway * (1 - smoothstep(0, 0.35, x))), k * (30 * Math.exp(-(((x - 0.24) / 0.12) ** 2)) - 6 * smoothstep(0.35, 0.7, x) + 2)]);
/** An overhand knot, about one length of an eel, with `LEAD` of straight way before and behind it. It is laid in a plane that leans, and the back looks out of that plane: an eel bends to its sides. */
const LEAD = 0.86, KNOT = (() => {
  const A = 0.07, D = 0.08, tip = 0.95, pts: V3[] = [], deep = (t: number) => keys(t, [[-2.1, -D * 0.6], [-1.93, -D], [-1.66, D], [-0.55, -D], [0.55, D], [1.66, -D], [1.93, D], [2.1, D * 0.6]]), N: V3 = [Math.sin(tip), Math.cos(tip), 0], M: V3 = [-Math.cos(tip), Math.sin(tip), 0];
  const put = (n: number, m: number, z: number) => pts.push([N[0] * n + M[0] * m, N[1] * n + M[1] * m, z]);
  for (const z of [-1, -0.8, -0.6, -0.42]) put(-D * 0.4 * smoothstep(-0.7, -0.4, z), 0.045, z);
  for (let i = 0; i <= 22; i++) { const t = lerp(-2, 2, i / 22); put(deep(t), A * (0.86 * (t ** 4 - 4 * t * t) + 1.4), A * (t ** 3 - 3 * t)); }
  for (const z of [0.42, 0.6, 0.8, 1]) put(D * 0.4 * smoothstep(0.7, 0.4, z), 0.045, z);
  return wayOf(pts, 460, (_q, f) => new Vector3(0, 1, 0).lerp(new Vector3(...N), smoothstep(0.08, 0.3, f) * (1 - smoothstep(0.7, 0.92, f))));
})();
/** Once round a corkscrew: how far it goes ahead in a turn, and how wide it is. */
const SCREW = { step: 0.78, r: 0.13 };
const SPIRAL = wayOf(Array.from({ length: 73 }, (_, i) => { const a = (i / 12) * TAU; return [SCREW.r * Math.cos(a), SCREW.r * Math.sin(a), (i / 12) * SCREW.step]; }), 900, (q) => new Vector3(q.x, q.y, 0));

const CLIPS: Record<string, AnimalClip> = {
  ...Object.fromEntries(Object.entries(SWIMMER).map(([n, c]) => [n, mine(c, ({ Idle: { rest: 0.85 }, LookAround: { rest: 0.7 }, Glide: { rest: 0.45, rip: 0.8 }, Eat: { rest: 0.6 }, Happy: { rest: 0.5, rip: 1.4, rate: 1.6, dance: 24 }, Scared: { rest: 1.1, rate: 2, rip: 0.6 }, Swim: { rip: 1.1, rate: 1 }, SwimFast: { lean: 1, rip: 0.6, rate: 2, dance: 6 }, Dart: { lean: 0.6 }, Attack: { lean: 0.4 }, Leap: { lean: 0.6, rip: 0.4 }, Dive: { lean: 0.5 }, Rise: { lean: 0.4 }, Dead: { rest: 0.6, rip: 0.4, rate: 0.3 }, Beached: { rip: 0.4 } } as Record<string, Trim>)[n])])),
  Stand: own('As it lies in the water', 'stand', 1, true, (p) => ease(p, 1), { rip: 0 }),
  Alert: own('Raise its head', 'stand', 4, true, (p, t, u, a) => {
    // the front third goes up like a snake's
    const l = 24 * hold(t, 1.2, 1.4, 2.4, 2.8);
    float(p, u, 0.4);
    wind(p, (x) => [34 * Math.sin(TAU * (0.95 * x + 0.05)) * smoothstep(0.2, 0.6, x) + l * (1 - smoothstep(0, 0.4, x)), 44 * Math.exp(-(((x - 0.27) / 0.13) ** 2)) + 4]);
    p.head({ tilt: 7 * hold(t, 1.3, 1.5, 2.4, 2.7) });
    undulate(p, u * 2, { much: 0.22, from: 0.5, head: 0.02, stride: a.gaits.swim.stride });
    breathe(p, u * 5);
    p.blink(blinks(t, 0.9, 3.2));
  }),
  Swim: own('Swim', 'move', 'swim', true, (p, _t, u, a) => {
    undulate(p, u, { stride: a.gaits.swim.stride });
    fold(p, 0.35);
    scull(p, u, 0.35);
    p.head({ left: 3 * wave(u + 0.2) });
    p.roll += 3 * wave(u + 0.1);
    breathe(p, u, 0.8);
  }, { rip: 1.1, rate: 1, dance: 8 }),
  // the wave run the other way: no fish with a tail fin can do this
  SwimBack: own('Swim backward', 'move', 'swim', true, (p, _t, u, a) => {
    undulate(p, -u, { stride: a.gaits.swim.stride * 1.1, much: 0.85, from: 0.05, head: 0.5 });
    p.up += 7;
    p.head({ up: -4 });
    fold(p, -0.4);
    breathe(p, u);
  }, { rate: -1 }, { speed: -0.3 }),
  Threaten: own('Gape and sway', 'fight', 2.6, true, (p, t, u, a) => {
    float(p, u, 0.5);
    lurk(p, 0.9, 13 * wave(u));
    p.head({ up: 10, tilt: 6 * wave(u + 0.2) }).jaw(38 + 5 * wave(t * 5) * hold(u, 0.1, 0.3, 0.7, 0.9));
    undulate(p, u * 2, { much: 0.3, from: 0.45, head: 0.03, stride: a.gaits.swim.stride });
    fold(p, -1);
    p.look(-9 * wave(u));
    p.blink(0.22);
  }, { rip: 1.4, rate: 1.6 }),
  Sleep: own('Sleep curled up', 'rest', 7, true, (p, _t, u) => {
    // round itself, its chin on its tail
    float(p, u, 0.8);
    p.y -= 0.03;
    wind(p, (x) => [270 * (x - 0.12) + 14 * Math.sin(TAU * x) + 2 * wave(u + x), -13 * (1 - x) + 9 * smoothstep(0.1, 0.5, x)]);
    p.roll += 4 + 2 * wave(u);
    fold(p, 0.4);
    breathe(p, u * 3, 0.7);
    p.blink(1);
  }, { rip: 0.35, rate: 0.3 }),
  // it has no voice, so it says it with air: three notes, each one a bubble
  Call: own('Glug', 'voice', 2.2, false, (p, t, u, a) => {
    const at = [0.4, 0.78, 1.25], glug = at.map((q) => hold(t, q - 0.1, q, q + 0.05, q + 0.24)), k = Math.max(...glug), up = hold(t, 0, 0.34, 1.5, 2.1);
    ease(p, 0.85);
    wind(p, (x) => [0, up * (30 * Math.exp(-(((x - 0.2) / 0.12) ** 2)))]);
    p.head({ up: 12 * up + 6 * k, tilt: 7 * (glug[0] - glug[1] + glug[2]) }).jaw(34 * k + 4 * up);
    at.forEach((q, i) => { const f = clamp((t - q) / (0.62 + 0.1 * i), 0, 1); if (f > 0 && f < 1) out(p, ['BubbleA', 'BubbleB', 'BubbleC'][i], (0.12 + 0.88 * Math.pow(f, 0.8)) * (f > 0.96 ? 0 : 1)); });
    undulate(p, t * 0.9, { much: 0.3 * up, from: 0.4, stride: a.gaits.swim.stride });
    scull(p, u * 2, 0.6);
    p.blink(0.5 * k);
  }, {}, { marks: { call: 0.4 } }),

  LurkGape: own('Lurk with its mouth open', 'tricks', 5.2, true, (p, t, u, a) => {
    // it breathes through its mouth, that is all; it only looks as if it had plans
    const b = 0.5 - 0.5 * Math.cos(TAU * u * 4), l = keys(t, [[0, 0], [1.1, 0], [1.5, 16], [2.7, 13], [3.2, -12], [4.4, -9], [5.2, 0]]);
    float(p, u, 0.35);
    lurk(p, 1, l);
    p.head({ left: l * 0.35, up: 3 + 5 * b, tilt: 5 * wave(u) }).jaw(9 + 19 * b);
    undulate(p, u * 2, { much: 0.13, from: 0.45, head: 0.02, stride: a.gaits.swim.stride });
    p.scales.set('Chest4', [1 + 0.05 * b, 1 + 0.035 * b, 1]);
    p.scales.set('Chest3', [1 / (1 + 0.05 * b), 1 / (1 + 0.035 * b), 1]);
    p.look(l * 0.5, 2);
    p.blink(blinks(t, 0.8, 3.0));
  }, { rate: 0.8 }),
  BackAway: own('Draw back into its hole', 'tricks', 2.2, false, (p, t, _u, a) => {
    // tail first and in folds, with its eyes on you and its mouth open all the way
    const k = keys(t, [[0.1, 0], [0.3, -0.08], [1.4, 1.05], [1.8, 1]]), go = hold(t, 0.2, 0.5, 1.1, 1.7);
    ease(p, 0.85 * (1 - ramp(t, 0.2, 1.3)));
    lurk(p, k);
    p.z += 0.09 * hold(t, 0.1, 0.32, 0.36, 0.7) - 0.16 * k;
    p.head({ up: 3 * k - 8 * go, tilt: 9 * hold(t, 0.3, 0.6, 0.9, 1.4) }).jaw(9 * k + 26 * go);
    undulate(p, -t * 2.2, { much: 0.7 * go, from: 0.25, head: 0.08, stride: a.gaits.swimfast.stride });
    p.blink(blinks(t, 0.16));
  }, {}, { into: 'LurkGape' }),
  Strike: own('Strike from its folds', 'fight', 1.5, false, (p, t, _u, a) => {
    const cock = hold(t, 0, 0.42, 0.5, 0.62), go = hold(t, 0.5, 0.62, 0.72, 1.4), shake = hold(t, 0.72, 0.8, 0.98, 1.2);
    lurk(p, 1.2 * cock);
    ease(p, 0.5 * ramp(t, 0.9, 1.5));
    p.z += -0.1 * cock + 0.44 * go;
    p.y += 0.05 * go;
    p.head({ up: 14 * hold(t, 0.4, 0.58, 0.64, 0.72), left: 22 * shake * wave(t * 5), tilt: 14 * shake * wave(t * 5 + 0.2) });
    p.jaw(12 * cock + 58 * hold(t, 0.46, 0.6, 0.65, 0.7) + 7 * shake);
    undulate(p, t * 3, { much: 0.8 * hold(t, 0.6, 0.75, 0.9, 1.4), from: 0.3, head: 0.1, stride: a.gaits.swimfast.stride });
    p.blink(0.6 * hold(t, 0.6, 0.66, 0.85, 1));
  }, { lean: 0.5 }, { marks: { bite: 0.69 } }),
  KnotSelf: own('Tie itself in a knot', 'tricks', 6.4, false, (p, t, u, a) => {
    // in at one end of a knot and out at the other: that is all there is to it, if one has no arms and no bones to speak of
    const r = runOf(p), tied = KNOT.long - LEAD + 0.1, nose = keys(t, [[0.1, LEAD - 0.1], [2.7, tied - 0.05], [3.0, tied], [4.1, tied + 0.03], [4.4, tied + 0.1], [6.2, KNOT.long - LEAD + r.len + 0.15]]), stuck = hold(t, 2.8, 3.1, 4.0, 4.3);
    follow(p, KNOT, nose);
    p.head({ up: 10 * stuck, left: 26 * stuck * wave((t - 2.8) * 0.8), tilt: 10 * stuck * wave((t - 2.8) * 0.8 + 0.2) }).look(16 * stuck * wave((t - 2.8) * 0.8));
    p.jaw(3 + 7 * stuck);
    undulate(p, u * 6, { much: 0.16 * (1 - stuck) * Math.sin(Math.PI * u), stride: a.gaits.swim.stride });
    p.blink(blinks(t, 3.15, 3.4, 4.05));
  }, { rip: 0.8 }),
  Corkscrew: own('Swim in a corkscrew', 'tricks', 2.4, true, (p, _t, u) => {
    // two turns of the screw in a round of the clip; it goes ahead, the screw stays
    const one = SPIRAL.long / 6, s = 3 * one + 2 * one * u, z = 2 * SCREW.step * u;
    follow(p, SPIRAL, s, 0);
    p.z -= 3 * SCREW.step + z - (runOf(p).front * runOf(p).len * SCREW.step) / one;
    p.jaw(6);
    fold(p, 0.8);
  }, { lean: 0.7, rip: 0.7, rate: 1.7 }, { speed: 0.62 }),
  Gulp: own('Swallow something big', 'eat', 3.6, false, (p, t, u, a) => {
    // and then it has to get past everything there is of it
    const snap = hold(t, 0.35, 0.6, 0.72, 0.86), chew = hold(t, 0.95, 1.1, 1.25, 1.4), at = keys(t, [[0.8, 0.02], [1.3, 0.13], [3.2, 0.82]]), much = 0.62 * hold(t, 0.72, 0.95, 2.3, 3.25);
    ease(p, 0.8 * (1 - hold(t, 0.2, 0.55, 0.9, 1.4)));
    p.up += 10 * hold(t, 0.1, 0.5, 0.8, 1.5);
    p.z += 0.16 * hold(t, 0.4, 0.66, 0.8, 1.6);
    p.jaw(60 * snap + 10 * chew);
    p.head({ up: 20 * snap + 11 * hold(t, 0.9, 1.15, 1.4, 1.8), tilt: 8 * chew * wave(t * 4) });
    wind(p, (x) => [0, much * 13 * Math.sin(TAU * 1.6 * (x - at))]);
    if (much > 0.01) bulge(p, at, much);
    undulate(p, u * 4, { much: 0.25, from: 0.4, head: 0.05, stride: a.gaits.swim.stride });
    p.blink(Math.max(0.8 * hold(t, 0.9, 1.05, 1.4, 1.6), blinks(t, 2.9)));
  }, {}, { marks: { bite: 0.8 } }),
};
// ---- what only some of them do -----------------------------------------------------------------------------------------------------------------
/**
 * Standing in the sand: the root of the bones is where the sand is and points up, what lies behind it is in the hole (made too small to see), and the
 * front bends over like the crook of a stick. `way(f)` bends it further, from the sand (0) to the nose (1); `low` 1 lets it down until only its eyes look out.
 */
function planted(p: APose, o: { low?: number; crook?: number; way?: (f: number) => [number, number] } = {}): void {
  const front = runOf(p).front, low = Math.min(1, o.low ?? 0), s = 1 - 0.97 * low, hid = (b: string, v: number) => { p.scales.set(b, [v, v, v]); p.turn(b, 0.05); };
  wind(p, (x) => { const f = clamp(1 - x / front, 0, 1), [l, u] = o.way?.(f) ?? [0, 0], g = smoothstep(0, 0.25, f); return [l * g, 90 + g * (u + 9 * Math.sin(TAU * f) * (1 - low)) - (o.crook ?? 86) * smoothstep(0.52, 0.94, f)]; });
  hid('Loin', 0.03);
  hid('Chest', s);
  p.scales.set('Head', [1 / s, 1 / s, 1 / s]);
  out(p, 'Sand', 1);
}
/** A garden eel at home: all it does it does from its hole. */
const GARDEN: Record<string, AnimalClip> = {
  Stand: own('As it stands in the sand', 'stand', 1, true, (p) => planted(p), { rip: 0 }),
  Idle: own('Stand in the sand', 'stand', 6, true, (p, _t, u) => {
    // it leans with the water, the head last
    planted(p, { way: (f) => [16 * wave(u - 0.18 * f) * f + 9 * wave(2 * u) * f * f, 11 * wave(u + 0.25 - 0.2 * f) * f] });
    p.head({ left: 9 * wave(u + 0.3), tilt: 5 * wave(u) }).look(10 * wave(u + 0.4));
    breathe(p, u * 5);
    p.blink(blinks(u * 6, 1.6, 4.4));
  }, { rate: 0.5 }),
  LookAround: own('Look round from its hole', 'stand', 6, true, (p, t, u) => {
    const l = keys(t, [[0, 0], [0.5, 0], [1.1, 74], [2.2, 66], [3.1, -70], [4.6, -78], [5.4, 0], [6, 0]]);
    planted(p, { way: (f) => [l * smoothstep(0.1, 0.9, f), 7 * wave(u * 2 - 0.2 * f)] });
    p.head({ up: 9 * hold(t, 1.2, 1.4, 1.9, 2.2) - 7 * hold(t, 3.4, 3.6, 4.2, 4.6) }).look(l * 0.2);
    breathe(p, u * 5);
    p.blink(blinks(t, 0.8, 2.6, 5));
  }),
  Alert: own('Stretch out of the sand', 'stand', 4, true, (p, t, u) => {
    planted(p, { crook: 78, way: (f) => [12 * hold(t, 1.4, 1.55, 2.6, 2.8) * f, 6 + 2 * wave(u - 0.2 * f)] });
    p.head({ up: 5 }).look(14 * hold(t, 1.2, 1.3, 2.6, 2.75));
    p.jaw(4);
    p.blink(blinks(t, 3.2));
  }),
  Eat: own('Pick crumbs out of the current', 'eat', 4, true, (p, t, u) => {
    const peck = [0.5, 1.2, 2.5, 3.1].map((q) => hold(t, q, q + 0.16, q + 0.22, q + 0.5)), l = 26 * (peck[0] - peck[1]) + 40 * (peck[2] - 0.6 * peck[3]), k = Math.max(...peck);
    planted(p, { way: (f) => [(l + 8 * wave(u)) * f, (peck[1] * 16 - peck[0] * 20 - peck[3] * 14) * smoothstep(0.2, 0.9, f)] });
    p.head({ up: 10 * k }).jaw(30 * [0.5, 1.2, 2.5, 3.1].reduce((m, q) => Math.max(m, hold(t, q + 0.02, q + 0.13, q + 0.17, q + 0.24)), 0) + 5 * Math.max(0, wave(t * 3)) * (1 - k));
    p.look(l * 0.4);
    p.blink(blinks(t, 2.1));
  }, {}, { marks: { bite: 0.68 } }),
  StandInSand: own('Dance with the current', 'tricks', 3.6, true, (p, _t, u) => {
    // a whole garden of them does this at once
    planted(p, { crook: 70, way: (f) => [38 * wave(u - 0.42 * f) * smoothstep(0, 0.5, f), 26 * wave(2 * u - 0.5 * f) * smoothstep(0, 0.6, f)] });
    p.head({ tilt: 14 * wave(u + 0.1), up: 6 * wave(2 * u) });
    p.jaw(5 + 4 * wave(u * 2));
    p.blink(0.35 + 0.2 * wave(u));
  }, { rate: 1 }),
  DuckIn: own('Duck into its hole', 'tricks', 0.9, false, (p, t) => {
    const k = keys(t, [[0.12, 0], [0.42, 1.05], [0.6, 0.98], [0.75, 1]]);
    planted(p, { low: clamp(k, 0, 1.04), crook: 86 - 34 * k, way: (f) => [10 * wave(t * 3) * f * (1 - k), 8 * hold(t, 0, 0.1, 0.14, 0.3)] });
    p.blink(0.9 * hold(t, 0.1, 0.25, 0.42, 0.7)).jaw(6 * hold(t, 0, 0.1, 0.2, 0.35));
  }, { rate: 2 }, { into: 'Peek' }),
  Peek: own('Peek out of its hole', 'tricks', 4, true, (p, t) => {
    const l = keys(t, [[0, 0], [0.9, 0], [1.2, 34], [1.9, 34], [2.3, -36], [3.1, -36], [3.6, 0], [4, 0]]);
    planted(p, { low: 1 - 0.05 * hold(t, 0.8, 1.3, 3, 3.6), crook: 52, way: (f) => [l * f, 0] });
    p.look(l * 0.4);
    p.blink(blinks(t, 0.6, 2.1, 3.3));
  }),
  ComeOut: own('Come out of its hole', 'tricks', 2.2, false, (p, t, u) => {
    const k = keys(t, [[0.1, 1], [0.6, 0.72], [0.9, 0.78], [1.7, -0.02], [2.1, 0]]);
    planted(p, { low: clamp(k, 0, 1), crook: 52 + 34 * (1 - k), way: (f) => [22 * wave(u * 1.5) * f * Math.sin(Math.PI * u), 0] });
    p.look(18 * wave(u * 2) * Math.sin(Math.PI * u));
    p.blink(blinks(t, 0.7, 1.5));
  }, {}, { into: 'Idle' }),
};
GARDEN.Scared = { ...GARDEN.Peek, label: 'Shiver in its hole', kind: 'feel', length: 2, fn: (p, t, u, a) => { planted(p, { low: 1.02, crook: 50, way: (f) => [5 * wave(u * 2) * f, 1.5 * wave(u * 18) * f] }); p.blink(0.35 + 0.65 * hold(t, 0.9, 1, 1.1, 1.3)); trim(p, t, u, a, true, { rate: 2 }); } };
GARDEN.Sleep = { ...GARDEN.Idle, label: 'Sleep in the sand', kind: 'rest', length: 7, fn: (p, t, u, a) => { planted(p, { crook: 142, way: (f) => [6 * wave(u - 0.2 * f) * f, 2 * wave(u) * f] }); p.blink(1); p.jaw(2); trim(p, t, u, a, true, { rate: 0.3, rip: 0.4 }); } };

const SHOCK: Record<string, AnimalClip> = {
  Shock: own('Give a shock', 'fight', 2.6, false, (p, t, u, a) => {
    // it bends round what it wants, so that its two ends (which are its two poles) are on either side of it; and then
    const bend = keys(t, [[0.1, 0], [0.75, 1.04], [0.95, 1], [1.75, 1], [2.5, 0]]), on = hold(t, 0.92, 0.95, 1.7, 1.78), j = on * wave(t * 13);
    ease(p, 0.6 * (1 - bend));
    wind(p, (x) => [bend * (250 * (x - 0.5) * smoothstep(0, 0.2, x) + 2.5 * j * (x > 0.5 ? 1 : -1)), 5 * bend]);
    p.x += 0.003 * on * wave(t * 17);
    p.up += 1.4 * j;
    p.head({ up: 8 * on, left: -20 * bend }).jaw(20 * on + 6 * on * wave(t * 9));
    fold(p, -1.2 * bend);
    // no two flashes in one place
    ['BoltA', 'BoltB', 'BoltC', 'BoltD'].forEach((b, i) => { const n = Math.floor((t - 0.92) * 15), lit = on > 0.5 && ((n * 7 + i * 5) % 4) < 2; if (lit) { out(p, b, 0.7 + 0.3 * ((n * 3 + i) % 3) * 0.5); p.turn(b, 0, 0, (((n * 5 + i * 3) % 3) - 1) * 24); } });
    scull(p, u * 3, 0.5);
    p.blink(0.55 * on);
  }, { rate: 2.4 }, { marks: { shock: 0.93 } }),
};
const HOLD: Record<string, AnimalClip> = {
  HoldOn: own('Hold on to a stone', 'tricks', 4, true, (p, _t, u, a) => {
    // the mouth does it all; the rest of it hangs in the stream
    out(p, 'Stone', 1);
    p.jaw(46 + 3 * wave(u * 6));
    p.z -= 0.05;
    wind(p, (x) => [15 * smoothstep(0.1, 0.5, x) * wave(u), 12 * smoothstep(0.05, 0.4, x) + 7 * x * wave(u + 0.3)]);
    undulate(p, u * 5, { much: 0.7, from: 0.3, head: 0.0, stride: a.gaits.swim.stride });
    p.scales.set('Chest4', [1 + 0.045 * wave(u * 6), 1 + 0.03 * wave(u * 6), 1]);
    p.scales.set('Chest3', [1 / (1 + 0.045 * wave(u * 6)), 1 / (1 + 0.03 * wave(u * 6)), 1]);
    p.blink(blinks(u * 4, 1.2, 3.1));
  }, { rate: 1.2 }),
};
const HANG: Record<string, AnimalClip> = {
  HangUpright: own('Hang upright in the deep', 'tricks', 6, true, (p, _t, u) => {
    // nothing moves but the red fin: so it was filmed, and nobody knows why
    p.up += 76 + 3 * wave(u);
    p.y += 0.03 * wave(u);
    wind(p, (x) => [6 * Math.sin(TAU * (x - u)), 10 * (0.5 - x) + 4 * wave(u + 0.3 - x * 0.5)]);
    p.head({ up: -34, left: 7 * wave(u) });
    moveFin(p, 'Oar', { sweep: -34, flap: 26 + 6 * wave(u * 2) });
    breathe(p, u * 5);
    p.blink(blinks(u * 6, 2.4, 5));
  }, { rip: 1.15, rate: 1.7 }),
};
const POUCH: Record<string, AnimalClip> = {
  Gulp: own('Swallow a piece of the sea', 'eat', 3.4, false, (p, t, u, a) => {
    // the mouth opens like an umbrella; what was in front of it is in it; then the water has to go
    const wide = hold(t, 0.3, 0.75, 0.95, 1.2), full = keys(t, [[0.7, 0], [1.2, 1], [1.7, 0.94], [2.9, 0.04], [3.2, 0]]), go = hold(t, 0.35, 0.9, 1.1, 2.6);
    ease(p, 0.75 * (1 - go));
    p.z += 0.2 * go;
    p.up += 9 * wide;
    p.head({ up: 34 * wide, left: 5 * full * wave(t * 2) });
    p.jaw(66 * wide + 3 * full);
    const w = 1 + 0.42 * Math.max(full, 0.6 * wide), h = 1 + 0.85 * full;
    p.scales.set('Jaw', [w, h, 1 + 0.05 * full]);
    undulate(p, u * 6, { much: 0.7 * hold(t, 0, 0.3, 0.8, 1.4), from: 0.35, head: 0.04, stride: a.gaits.swim.stride });
    p.blink(0.8 * hold(t, 1.15, 1.3, 2.3, 2.7));
  }, {}, { marks: { bite: 1.1 } }),
  Lure: own('Wave the light on its tail', 'tricks', 5, true, (p, t, u) => {
    // the end of the tail comes round in front of its own mouth, which is open
    wind(p, (x) => [-20 + 330 * smoothstep(0.2, 0.95, x) + 6 * wave(u - x), 7 + 26 * smoothstep(0.35, 0.8, x) * (1 - smoothstep(0.8, 1, x)) + 5 * wave(u * 2 - x)]);
    p.tail({ wave: 9, at: t * 1.2, turns: 1 });
    p.left += 40;
    p.head({ up: 9 }).jaw(20 + 4 * wave(u * 3)).look(10 * wave(u * 2), 4);
    p.blink(blinks(t, 2.2));
  }, { rate: 1 }),
};
const SILK: Record<string, AnimalClip> = {
  Streamer: own('Flow like a ribbon', 'tricks', 2.4, true, (p, _t, u) => {
    float(p, u, 0.6);
    wind(p, (x) => [50 * Math.sin(TAU * (1.5 * x - u)) * smoothstep(-0.1, 0.4, x), 32 * Math.sin(TAU * (1.5 * x - u) + 1.7) * smoothstep(-0.1, 0.5, x)]);
    p.jaw(12 + 5 * wave(u * 2));
  }, { rate: 2, rip: 1.1 }),
};
const DRIFT: Record<string, AnimalClip> = {
  Drift: own('Drift with the ocean', 'tricks', 6, true, (p, _t, u) => {
    // three years like this, and it has only to lie flat
    float(p, u, 2.4);
    p.roll += 34 * wave(u) + 8 * wave(u * 2);
    p.left += 16 * wave(u + 0.2);
    wind(p, (x) => [26 * Math.sin(TAU * (0.7 * x - u)), 14 * wave(u - 0.4 * x)]);
    fold(p, -0.6);
    p.blink(0.3 + 0.3 * wave(u));
  }, { rate: 0.6 }),
};

// ---- what they wear ----------------------------------------------------------------------------------------------------------------------------
/** Letters for a scarf, in strokes: u along the body to the tail, v up, both -1 to 1. */
const LETTERS: Record<string, [number, number][][]> = { E: [[[0.7, 0.9], [-0.7, 0.9], [-0.7, -0.9], [0.7, -0.9]], [[-0.7, 0], [0.5, 0]]], L: [[[-0.6, 0.9], [-0.6, -0.9], [0.7, -0.9]]] };
const WEAR: WearDef[] = [
  {
    id: 'eel-cap', label: 'Doorman\'s cap', about: 'Wine-red, with gold braid and a polished peak. It has been standing in the same door for eleven years.', slot: 'head',
    channels: { felt: { kind: 'felt', color: '#8c2338' }, band: { kind: 'cloth', color: '#2a2230' }, peak: { kind: 'plastic', color: '#1b1a20' }, gold: { kind: 'metal', color: '#e2b444' } },
    build(k) {
      const a = k.need('hat'), r = Math.max(a.r, 0.036) * 0.98, s = k.on(a.bone), m = k.stand('hat', { up: -r * 0.3, ahead: r * 0.1 }), cols = k.n(30), front = (q: Vector3) => clamp(q.z / r, -1, 1);
      // the band, the plate of the top that stands up in front, and the piping round it
      lathe(k.sink('band'), [[0.92, -0.06], [1.02, -0.04], [1.03, 0.4], [1.0, 0.44]].map(([x, y]) => [x * r, y * r] as [number, number]), m, s, { cols });
      lathe(k.sink('felt'), [[1.0, 0.38], [1.1, 0.5], [1.38, 0.82], [1.42, 0.94], [1.34, 1.04], [0.9, 1.08], [0.4, 1.02], [0, 0.98]].map(([x, y]) => [x * r, y * r] as [number, number]), m, s, { cols, warp: (p) => { const f = front(p), up = smoothstep(0.42 * r, 0.95 * r, p.y); p.y += up * r * (0.24 * f + 0.05); p.z += up * r * 0.1 * f; } });
      const rim = Array.from({ length: 33 }, (_, i) => { const q = (i / 32) * TAU, x = Math.cos(q) * 1.43 * r, z = Math.sin(q) * 1.43 * r, f = clamp(z / r, -1, 1); return at3(m, x, 0.92 * r + r * (0.24 * f + 0.05), z + r * 0.1 * f); });
      k.cord('gold', rim, r * 0.045, s, { cols: 6 });
      for (const y of [0.05, 0.35]) hoop(k, 'gold', m, r * 1.04, y * r, r * 0.03, s);
      // laurel on the band: a row of leaves to each side of the badge
      for (const g of [1, -1]) for (let i = 0; i < 6; i++) { const q = 0.36 + i * 0.27, c = at3(m, g * Math.sin(q) * r * 1.05, r * 0.2, Math.cos(q) * r * 1.05), d = new Vector3(g * Math.cos(q), i % 2 ? 0.55 : -0.55, -Math.sin(q)).transformDirection(m); k.lock(c, d, { len: r * 0.27, wide: r * 0.07, thick: 0.35, skin: s, sink: 'gold', points: 5, flat: new Vector3(g * Math.sin(q), 0, Math.cos(q)).transformDirection(m) }); }
      // the peak, down over the eyes
      const n = 14, P = (i: number, j: number, low: number): Vector3 => { const q = (-1 + (2 * i) / n) * 0.96, f = j / 5, out = 1.02 + 0.62 * f * Math.cos(q * 0.82) ** 0.6; return at3(m, Math.sin(q) * out * r, r * (0.04 - 0.3 * f * f - 0.05 * f - 0.1 * (1 - Math.cos(q)) * f) - low, Math.cos(q) * out * r); };
      for (const low of [0, r * 0.05]) { const A = new Float32Array((n + 1) * 18), H = new Float32Array(A.length), up = new Vector3(0, low ? -1 : 1, 0.3).transformDirection(m); for (let j = 0; j < 6; j++) for (let i = 0; i <= n; i++) { const p = P(i, j, low), o = (j * (n + 1) + i) * 3; A.set([p.x, p.y, p.z], o); H.set([up.x, up.y, up.z], o); } addGrid(k.sink('peak'), 6, n + 1, A, () => s, { hint: H }); }
      k.cord('peak', Array.from({ length: n + 1 }, (_, i) => P(i, 5, r * 0.025)), r * 0.05, s, { cols: 6, caps: true });
      k.cord('gold', Array.from({ length: n + 1 }, (_, i) => P(i, 0.4, -r * 0.05)), r * 0.05, s, { cols: 6, caps: true });
      for (const g of [0, n]) k.bead('gold', P(g, 0.2, -r * 0.05), r * 0.1, s, { rows: 6, cols: 10 });
      // the badge: a key on a shield
      const b = m.clone().multiply(new Matrix4().makeTranslation(0, r * 0.72, r * 1.3)).multiply(new Matrix4().makeRotationX(1.0));
      lathe(k.sink('gold'), [[0, -0.05], [0.26, -0.03], [0.27, 0.05], [0.2, 0.09], [0, 0.1]].map(([x, y]) => [x * r, y * r] as [number, number]), b, s, { cols: 16 });
      hoop(k, 'band', b, r * 0.075, r * 0.1, r * 0.028, s);
      k.cord('band', [at3(b, 0, r * 0.1, r * 0.06), at3(b, 0, r * 0.1, r * 0.12), at3(b, 0, r * 0.1, r * 0.19)], r * 0.026, s, { cols: 5 });
    },
  },
  {
    id: 'eel-braces', label: 'Braces', about: 'It keeps its mouth open all day anyway, so its teeth may as well be straight. Three more years.', slot: 'face',
    channels: { steel: { kind: 'metal', color: '#c9d2d8' }, elastic: { kind: 'rubber', color: '#ff6fa3' }, strap: { kind: 'cloth', color: '#3f8fc4' }, pad: { kind: 'cloth', color: '#f3efe4' } },
    build(k) {
      const s = shapeOf(k.traits), { h, H } = s, head = k.on('Head'), jaw = k.on('Jaw');
      const row = (line: { p: Vector3; n: Vector3 }[], skin: typeof head, along: (i: number) => Vector3, closed = false) => {
        k.cord('steel', line.map((q) => q.p.clone().addScaledVector(q.n, 0.0036 * H)), 0.0016 * H, skin, { cols: 5, closed, caps: !closed });
        line.forEach((q, i) => { const y = q.n.clone().normalize(), x = along(i).addScaledVector(y, -along(i).dot(y)).normalize(), z = new Vector3().crossVectors(x, y), m = new Matrix4().makeBasis(x, y, z).setPosition(q.p.clone().addScaledVector(y, 0.0018 * H)); box(k.sink('steel'), m, [0.0085 * H, 0.0042 * H, 0.0078 * H], skin); if (i % 2) k.cord('elastic', Array.from({ length: 9 }, (_, j) => { const a = (j / 8) * TAU; return at3(m, Math.cos(a) * 0.0036 * H, 0.0034 * H, Math.sin(a) * 0.0036 * H); }), 0.0013 * H, skin, { cols: 5 }); });
      };
      if (s.mouth) for (const g of [1, -1]) {
        const T = s.b.mouth!.lip * H, l = lipLine(s, g, T * 0.75, 12, T).slice(3), skin = g > 0 ? head : jaw, side = l.map((q) => k.flesh.onto(new Vector3(...q))), all = [...side, ...side.slice(0, -1).reverse().map((q) => ({ p: q.p.clone().setX(-q.p.x), n: q.n.clone().setX(-q.n.x) }))];
        row(all, skin, (i) => all[Math.min(all.length - 1, i + 1)].p.clone().sub(all[Math.max(0, i - 1)].p));
      } else { const e = h.at(h.nose), n = 14, ring = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return { p: new Vector3(Math.cos(a) * e.w * 1.06, e.y + Math.sin(a) * e.up * 1.06, h.nose - 0.012 * H), n: new Vector3(Math.cos(a), Math.sin(a), 0) }; }); row(ring, jaw, (i) => ring[(i + 1) % n].p.clone().sub(ring[(i + n - 1) % n].p), true); }
      // what holds it at night: a bow of wire out in front, hooked to a strap round the head
      const z = lerp(s.eye[2], s.Z(s.b.neck), 0.42), c = h.at(z), t = 0.004 * H, ring = k.strap('strap', [0, c.y, z], [0, 0.22, 1], { wide: 0.026 * H, thick: t, skin: () => head }), wide = Math.max(h.at(h.nose - 0.04).w, h.at(z).w), ends = ring.filter((q) => q.p.x > 0).sort((a, b) => Math.abs(a.p.y - c.y) - Math.abs(b.p.y - c.y)).slice(0, 1);
      for (const q of ends) for (const g of [1, -1]) { const p = q.p.clone().setX(q.p.x * g), n = q.n.clone().setX(q.n.x * g); buckle(k, 'steel', { p: p.clone().addScaledVector(n, t), n }, 0.026 * H, new Vector3(0, 0, 1).addScaledVector(n, -n.z), head); }
      const e = ends[0], front = h.snout + 0.026 * H, y = s.mouth ? s.mouth.tip[1] + 0.012 * H : c.y, x0 = Math.max(e.p.x + 0.006, wide + 0.006);
      k.cord('steel', [[x0, e.p.y, e.p.z], [x0 * 0.98, lerp(e.p.y, y, 0.6), lerp(e.p.z, front, 0.5)], [x0 * 0.62, y, front - 0.02 * H], [0, y, front], [-x0 * 0.62, y, front - 0.02 * H], [-x0 * 0.98, lerp(e.p.y, y, 0.6), lerp(e.p.z, front, 0.5)], [-x0, e.p.y, e.p.z]] as V3[], 0.0024 * H, head, { cols: 7, caps: true });
      k.bead('pad', [0, y, front + 0.001], [0.011 * H, 0.0075 * H, 0.0065 * H], head);
      for (const g of [1, -1]) k.cord('steel', [[g * 0.007 * H, y, front - 0.001], [g * 0.006 * H, y + 0.002, lerp(front, h.snout, 0.5)], [g * 0.005 * H, y, h.snout - 0.012]] as V3[], 0.0018 * H, head, { cols: 5 });
    },
  },
  {
    id: 'eel-scarf', label: 'Endless scarf', about: 'Knitted for somebody with no shoulders and all the time in the world. It says what it says for as long as the wool lasted.', slot: 'neck',
    channels: { wool: { kind: 'knit', color: '#c8432f' }, pale: { kind: 'knit', color: '#f2e3c4' }, night: { kind: 'knit', color: '#2f5a7d' } },
    build(k) {
      const a = k.need('neck'), s = shapeOf(k.traits), w = Math.max(a.r * 0.5, 0.024), t = a.r * 0.11, skin = k.trunkAt;
      // three times round, no turn lying quite on the last
      for (const [d, tip, ch, x] of [[0.42, 0.16, 'night', 0], [-0.42, -0.14, 'wool', 0.4], [0, 0.04, 'wool', 1.1]] as const) k.strap(ch, a.at.clone().addScaledVector(a.ahead, d * w * 2), a.ahead.clone().add(new Vector3(0.07 - tip * 0.4, tip, 0)), { wide: w * 1.15, thick: t * 1.2, off: t * x, round: true, skin });
      // the long end, along the left side to where the wool gave out; a tile for every letter
      const H2 = Math.min(a.r * 0.62, 0.05), z0 = a.at.z - w * 0.4, z1 = Math.max(s.Z(-0.56), s.h.end * 0.72), text = 'EEEEEL', n = text.length, step = (z0 - z1) / n, lie = (z: number) => 16 + 7 * Math.sin((z - z0) * 14);
      const put = (z: number, v: number, up: number) => { const g = Math.min(H2, s.h.at(z).up * 0.72), q = flank(k, z, lie(z)), y = new Vector3(0, 1, 0).addScaledVector(q.n, -q.n.y).normalize(); return lay(k, q.p.addScaledVector(y, v * g), up); };
      for (let i = 0; i < n; i++) {
        const a0 = z0 - i * step, a1 = a0 - step, tile = i % 2 ? 'night' : 'wool', cols = 7, grid = Array.from({ length: 8 }, (_, r) => Array.from({ length: cols }, (_, c) => put(lerp(a0, a1, r / 7), 1 - (2 * c) / (cols - 1), t * 0.4).p));
        k.cloth(tile, grid, { off: t * 0.4, thick: t * 0.7, even: 1, skin });
        for (const l of LETTERS[text[i]]) { const pts: Vector3[] = []; let up = new Vector3(1, 0, 0); for (let j = 0; j + 1 < l.length; j++) for (let e = 0; e < 5; e++) { const f = e / 4, q = put(lerp(a0, a1, 0.5 + 0.3 * lerp(l[j][0], l[j + 1][0], f)), 0.62 * lerp(l[j][1], l[j + 1][1], f), t * 1.4); if (!e && j) continue; pts.push(q.p); up = q.n; } for (let j = 0; j + 1 < pts.length; j++) k.cord('pale', [pts[j], pts[j].clone().lerp(pts[j + 1], 0.5), pts[j + 1]], [t * 0.35, H2 * 0.115], skin, { up, cols: 6, caps: true }); }
        // a stripe where two tiles are sewn together
        k.cord('pale', [-1, -0.5, 0, 0.5, 1].map((v) => put(a1, v, t * 1.1).p), [t * 0.3, 0.0045], skin, { up: put(a1, 0, 0).n, cols: 6, caps: true });
      }
      for (let i = 0; i < 7; i++) { const v = -0.9 + 0.3 * i, q = [0, 0.5, 1].map((f) => put(z1 - 0.045 * f, v * (1 + 0.12 * f), t * (0.9 - 0.4 * f)).p); k.cord(i % 2 ? 'night' : 'wool', q, (f) => 0.0042 * (1 + 0.35 * f), skin, { cols: 6, caps: true }); }
      // the short end, thrown over the other shoulder
      const e = [0, 0.33, 0.66, 1].map((f) => flank(k, a.at.z - w * 0.6 - 0.13 * f, 150 + 22 * f, t * 1.0));
      k.cord('wool', e.map((q) => q.p), [t * 0.6, w * 0.62], skin, { up: e[1].n, cols: 8, caps: true });
      for (let i = 0; i < 5; i++) { const v = (i - 2) * 0.24 * w, q = e[3], d = q.p.clone().sub(e[2].p).normalize(), x = new Vector3().crossVectors(q.n, d); k.cord('pale', [q.p.clone().addScaledVector(x, v), q.p.clone().addScaledVector(x, v * 1.15).addScaledVector(d, 0.018), lay(k, q.p.clone().addScaledVector(x, v * 1.3).addScaledVector(d, 0.036), t * 0.5).p], 0.0045, skin, { cols: 6, caps: true }); }
    },
  },
  {
    id: 'eel-sleeve', label: 'A sleeve', about: 'It asked for a pullover. Whoever knitted it began with an arm, saw that it fitted, and stopped.', slot: 'body',
    channels: { wool: { kind: 'knit', color: '#e9b23c' }, ring: { kind: 'knit', color: '#3f7f78' }, cuff: { kind: 'knit', color: '#f3e8d0' }, patch: { kind: 'leather', color: '#8a5230' }, thread: { kind: 'cloth', color: '#f3e8d0' }, button: { kind: 'plastic', color: '#a8432f' } },
    build(k) {
      const g = k.need('girth'), s = shapeOf(k.traits), z0 = Math.min(g.at.z + 0.07, k.need('neck').at.z - 0.03), z1 = z0 - 0.4 * k.b('long'), t = g.r * 0.075, n = 6, skin = k.trunkAt, gap = (z0 - z1) / (n * 2 + 1);
      const tube = (p: Vector3, part: string) => (part === 'trunk' ? Math.min(z0 - p.z, p.z - z1) : -1), band = (p: Vector3, part: string) => { const v = (z0 - p.z) / gap, i = Math.floor(v); return part === 'trunk' && i % 2 === 1 && v > 0 && v < n * 2 + 1 ? Math.min(v - i, i + 1 - v) * gap : -Math.max(0.0005, Math.min(Math.abs(v - Math.floor(v)), 1)) * gap; };
      k.shell('wool', t, tube, { even: 3, also: { channel: 'ring', where: band } });
      // cuffs, ribbed; at the end where the hand would be it has been turned up
      for (const [z, w] of [[z0, 0.028], [z1, 0.044]] as const) {
        const c = flank(k, z, 90).p.add(flank(k, z, -90).p).multiplyScalar(0.5), out = k.strap('cuff', c, [0, 0, 1], { wide: w, thick: t * 1.3, off: t * 0.6, skin }), m = Math.round(out.length * 0.9);
        for (let i = 0; i < m; i++) { const q = out[Math.floor((i / m) * out.length)], p = q.p.clone().addScaledVector(q.n, t * 0.35); k.cord('cuff', [-0.44, 0, 0.44].map((f) => p.clone().add(new Vector3(0, 0, f * w))), t * 0.42, skin(q.p), { cols: 5, caps: true }); }
      }
      // the elbow
      const at = flank(k, lerp(z0, z1, 0.47), 6), R = Math.min(g.r * 0.62, s.h.at(lerp(z0, z1, 0.47)).up * 0.6), on = patch(k, 'patch', at, [R, R * 1.25], { off: t * 1.5, thick: t * 0.6 });
      for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, f = (v: number, u: number) => on(Math.cos(a) * v, Math.sin(a) * v, u).p; k.cord('thread', [f(0.86, 0.0005), f(0.95, 0.002), f(1.06, 0)], 0.0019, at.skin, { cols: 5 }); }
      for (let i = 0; i < 3; i++) { const q = flank(k, z1 + 0.016 + i * 0.022, -28, t * 2.4), m = stud(q); lathe(k.sink('button'), [[0.0072, -0.002], [0.0085, 0.001], [0.0072, 0.0034], [0.004, 0.0024], [0, 0.002]], m, q.skin, { cols: 12 }); for (const x of [-1, 1]) k.bead('thread', at3(m, x * 0.0022, 0.0028, 0), 0.0012, q.skin, { rows: 3, cols: 5 }); }
    },
  },
  {
    id: 'eel-bunting', label: 'Bunting', about: 'Flags from one end to the other. It is always somebody\'s birthday, and nobody else is long enough.', slot: 'back',
    channels: { strap: { kind: 'leather', color: '#6b4630' }, pole: { kind: 'metal', color: '#d3a848' }, string: { kind: 'braid', color: '#f0e6cf' }, red: { kind: 'cloth', color: '#d9452f' }, blue: { kind: 'cloth', color: '#3c7fc0' }, yellow: { kind: 'cloth', color: '#f2c032' }, green: { kind: 'cloth', color: '#4f9a58' } },
    build(k) {
      const s = shapeOf(k.traits), z0 = Math.min(k.need('neck').at.z - 0.06, s.Z(0.2)), z1 = Math.max(s.h.end + 0.16, s.Z(-0.62)), n = 3, tall = 0.15, skin = k.trunkAt, flags = ['red', 'blue', 'yellow', 'green'], tops: Vector3[] = [], mid: { p: Vector3; n: Vector3; r: number }[] = [];
      for (let i = 0; i < n; i++) {
        const z = lerp(z0, z1, i / (n - 1)), q = flank(k, z, 90), r = s.h.at(z), c = new Vector3(0, r.y + (r.up - r.down) / 2, z), t = Math.max(0.0035, r.w * 0.07), out = k.strap('strap', c, [0, 0, 1], { wide: Math.max(0.016, r.w * 0.34), thick: t, skin }), b = out[Math.round(out.length * 0.2)], m = new Matrix4().setPosition(q.p.x, q.p.y, z);
        buckle(k, 'pole', b, Math.max(0.018, r.w * 0.36), new Vector3(0, 1, 0).addScaledVector(b.n, -b.n.y), skin(b.p));
        // a foot, a pole with a knob, and rings for the string (it stands beside the fin, not in it)
        lathe(k.sink('pole'), [[0.016, 0], [0.018, 0.006], [0.009, 0.014], [0.0066, 0.02], [0.006, tall], [0.0088, tall + 0.002], [0.0088, tall + 0.007], [0.004, tall + 0.01]], m.clone().multiply(new Matrix4().makeTranslation(0.004, t * 0.5, 0)), q.skin, { cols: 10 });
        k.bead('pole', at3(m, 0.004, tall + 0.021, 0), 0.014, q.skin);
        tops.push(at3(m, 0.004, tall - 0.006, 0));
        mid.push({ p: tops[i], n: q.n, r: r.w });
      }
      for (let i = 0; i + 1 < n; i++) {
        const a = tops[i], b = tops[i + 1], N = 6, on = (f: number) => a.clone().lerp(b, f).add(new Vector3(0, -0.03 * 4 * f * (1 - f), 0)), under = (p: Vector3) => skin(new Vector3(0, s.h.at(p.z).y, p.z));
        k.cord('string', Array.from({ length: 13 }, (_, j) => on(j / 12)), 0.0026, under, { cols: 6 });
        for (let j = 0; j < N; j++) { const f = (j + 0.5) / N, p = on(f), d = on(f + 0.02).sub(on(f - 0.02)).normalize(), l = 0.078, w = ((a.z - b.z) / N) * 0.46, sway = 0.006 * Math.sin((i * N + j) * 2.1); k.cord(flags[(i * N + j) % 4], [p, p.clone().add(new Vector3(sway, -l * 0.5, 0)), p.clone().add(new Vector3(-sway * 0.6, -l, 0))], (v) => [0.0016, w * (1 - v) + 0.0008], under(p), { up: new Vector3().crossVectors(d, new Vector3(0, -1, 0)).normalize(), cols: 6, caps: true }); k.cord('string', [p.clone().addScaledVector(d, -w), p, p.clone().addScaledVector(d, w)], 0.0036, under(p), { cols: 6, caps: true }); }
      }
      // and a little cord left over behind
      const e = tops[n - 1], us = skin(new Vector3(0, s.h.at(e.z).y, e.z));
      k.cord('string', [e, e.clone().add(new Vector3(0.012, -0.03, -0.018)), e.clone().add(new Vector3(0.004, -0.062, -0.012))], 0.0024, us, { cols: 6, caps: true });
    },
  },
  {
    id: 'eel-bulb', label: 'Light bulb', about: 'Screwed into a brass socket on the tail, with a switch it cannot reach. On some of them it even works.', slot: 'tail',
    channels: { brass: { kind: 'metal', color: '#cf9f3f' }, strap: { kind: 'rubber', color: '#2f2b30' }, glass: { kind: 'glass', color: '#ffe9a8', opacity: 0.42 }, wire: { kind: 'glow', color: '#ffd24a' }, flex: { kind: 'braid', color: '#b8433a' }, china: { kind: 'plastic', color: '#f0eadc' } },
    build(k) {
      const a = k.need('tail'), s = shapeOf(k.traits), skin = k.trunkAt, z = a.at.z, e = s.h.at(z), r = clamp(a.r * 0.85, 0.024, 0.044), t = r * 0.16, c = new Vector3(0, e.y + (e.up - e.down) / 2, z), out = k.strap('strap', c, [0, 0, 1], { wide: r * 1.3, thick: t, skin }), b = out[Math.round(out.length * 0.3)];
      buckle(k, 'brass', b, r * 1.5, new Vector3(0, 1, 0).addScaledVector(b.n, -b.n.y), skin(b.p));
      const q = flank(k, z, 90), under = q.skin, high = 0.05, m = new Matrix4().setPosition(0, q.p.y, z).multiply(new Matrix4().makeRotationX(-0.2)), L = (p: [number, number][]) => p.map(([x, y]) => [x * r, y * r] as [number, number]), f = high / r;
      // a china foot, the socket with its thread, the glass, and in it the wire that glows
      lathe(k.sink('china'), L([[1.25, 0], [1.3, 0.2], [0.95, 0.5], [0.72, f - 0.1], [0.9, f + 0.05], [0.9, f + 0.3], [0.6, f + 0.36]]), m, under, { cols: 18 });
      lathe(k.sink('brass'), L([[0.62, f + 0.2], [0.74, f + 0.3], [0.68, f + 0.42], [0.78, f + 0.54], [0.7, f + 0.66], [0.8, f + 0.78], [0.7, f + 0.92], [0.5, f + 0.98]]), m, under, { cols: 18 });
      lathe(k.sink('glass'), L([[0.6, f + 0.9], [0.72, f + 1.15], [1.15, f + 1.7], [1.5, f + 2.35], [1.5, f + 2.9], [1.2, f + 3.45], [0.65, f + 3.78], [0, f + 3.88]]), m, under, { cols: 22 });
      const g = (x: number, y: number, w = 0) => at3(m, x * r, (f + y) * r, w * r);
      for (const x of [-1, 1]) k.cord('brass', [g(x * 0.25, 0.9), g(x * 0.32, 1.5), g(x * 0.62, 2.35)], r * 0.05, under, { cols: 5, caps: true });
      k.cord('wire', Array.from({ length: 13 }, (_, i) => g(-0.62 + (1.24 * i) / 12, 2.35 + (i % 2 ? 0.36 : 0) + 0.25 * Math.sin((i / 12) * Math.PI))), r * 0.085, under, { cols: 6, caps: true });
      k.bead('wire', g(0, 2.5), r * 0.34, under, { rows: 6, cols: 10 });
      // the switch on a round plate, and its flex wound round the tail to a plug that is in nothing
      const w = flank(k, z + r * 2.7, 28, t * 0.6), sm = stud(w);
      lathe(k.sink('china'), L([[0.72, -0.1], [0.74, 0.16], [0.5, 0.3], [0, 0.32]]), sm, w.skin, { cols: 16 });
      k.cord('brass', [at3(sm, 0, r * 0.26, 0), at3(sm, 0, r * 0.46, r * 0.1), at3(sm, 0, r * 0.66, r * 0.26)], (v) => r * (0.1 + 0.05 * v), w.skin, { cols: 6, caps: true });
      const run = Array.from({ length: 30 }, (_, i) => { const v = i / 29; return flank(k, z + r * lerp(2.9, 7.4, v), 28 + 360 * 1.6 * v, r * 0.13); });
      k.cord('flex', [flank(k, z + r * 0.8, 60, r * 0.2).p, flank(k, z + r * 1.8, 40, r * 0.25).p, ...run.map((v) => v.p)], r * 0.13, skin, { cols: 6 });
      const p = run[29], d = p.p.clone().sub(run[27].p).normalize(), pm = new Matrix4().makeBasis(p.n.clone().cross(d).normalize(), d, p.n.clone().negate()).setPosition(p.p.clone().addScaledVector(p.n, r * 0.2));
      lathe(k.sink('china'), L([[0.16, -0.3], [0.34, -0.1], [0.48, 0.25], [0.5, 0.7], [0, 0.72]]), pm, p.skin, { cols: 14 });
      for (const x of [-1, 1]) k.cord('brass', [at3(pm, x * r * 0.22, r * 0.68, 0), at3(pm, x * r * 0.22, r * 0.95, 0), at3(pm, x * r * 0.22, r * 1.25, 0)], r * 0.075, p.skin, { cols: 6, caps: true });
    },
  },
];

registerSpecies({
  id: 'eel',
  label: 'Eel',
  about: 'The long ones of the water: morays, ribbons, electric ones and a few who only look like it.',
  group: 'water',
  plan: 'swimmer',
  scale: 0.7,
  sliders: {
    long: { label: 'Length', min: 0.7, max: 1.35 },
    thick: { label: 'Thickness', min: 0.65, max: 1.5 },
    head: { label: 'Head', min: 0.75, max: 1.4 },
    nape: { label: 'Nape', min: 0.7, max: 1.4 },
    eyes: { label: 'Eyes', min: 0.6, max: 1.7 },
    mouth: { label: 'Mouth', min: 0.7, max: 1.35 },
    fins: { label: 'Fins', min: 0.4, max: 1.8 },
    nose: { label: 'Nostrils', min: 0.5, max: 1.8 },
  },
  options: {
    build: { label: 'Build', values: Object.keys(BUILDS) },
    nose: { label: 'Nostrils', values: ['tubes', 'horns', 'leaves', 'none'] },
    teeth: { label: 'Teeth', values: ['needles', 'fangs', 'none'] },
  },
  patterns: ['leopard', 'moss', 'maze', 'snowflake', 'zebra', 'ribbon', 'throat', 'banded', 'velvet', 'marbled', 'waves', 'glass'],
  colors: { coat: '#efe2bd', dark: '#3a2a22', light: '#fbf4dc', fin: '#e6d4a4', mark: '#7a5a34', eyes: '#e3c65a', mouth: '#c9787a', lip: '#e9d6a6', glow: '#ff7aa8' },
  breeds: {
    spotted: { label: 'Spotted moray', about: 'Lives in a hole, with its mouth open. It is not angry, it is breathing.', size: 1.2 },
    green: { label: 'Green moray', about: 'As thick as a leg and as old as the wreck it lives in.', size: 2.1, body: { thick: 1.26, nape: 1.18, head: 1.06, eyes: 0.8, long: 0.94, fins: 1.25 }, pattern: 'moss', colors: { coat: '#6f8f2e', dark: '#2f4a1c', light: '#b9c65a', fin: '#5f7f2a', mark: '#8fa83c', eyes: '#d8a63a', mouth: '#a8606a', lip: '#7e9a38' } },
    dragon: { label: 'Dragon moray', about: 'Horns that are nostrils, and jaws too crooked to shut.', size: 0.9, body: { thick: 0.86, nape: 0.86, head: 1.12, mouth: 1.12, long: 0.95 }, options: { nose: 'horns', teeth: 'fangs' }, pattern: 'maze', colors: { coat: '#c4562a', dark: '#3c1d17', light: '#fdf3df', fin: '#a8431f', mark: '#f2a03c', eyes: '#f4e6c0', mouth: '#e8a08c', lip: '#e07a34' } },
    ribbon: { label: 'Ribbon eel', about: 'Blue silk with a yellow hem, and two leaves on its nose to smell with.', size: 1.3, body: { head: 1.3, eyes: 1.05 }, clips: SILK, options: { build: 'ribbon', nose: 'leaves' }, pattern: 'ribbon', colors: { coat: '#1f5fd0', dark: '#0f2a78', light: '#7fb8f5', fin: '#f7d21e', mark: '#f7d21e', eyes: '#f6e27a', mouth: '#f0b04a', lip: '#f7d21e' } },
    electric: { label: 'Electric eel', about: 'Six hundred volts and very bad eyes.', size: 2.2, clips: SHOCK, options: { build: 'electric', nose: 'tubes', teeth: 'none' }, pattern: 'throat', colors: { coat: '#5d5640', dark: '#2e2a26', light: '#e8893a', fin: '#6b5f4a', mark: '#d9592a', eyes: '#8fb4d8', mouth: '#c65a3a', lip: '#8a7450', glow: '#bff4ff' } },
    garden: { label: 'Garden eel', about: 'Stands in the sand like an umbrella and leaves home for nobody.', size: 0.5, clips: { ...GARDEN, Gulp: null, KnotSelf: null }, options: { build: 'garden', nose: 'none', teeth: 'none' }, pattern: 'banded', colors: { coat: '#fbf3e2', dark: '#c9641e', light: '#ffffff', fin: '#fbe9cc', mark: '#f08a2c', eyes: '#f3d37a', mouth: '#d9836a', lip: '#f6d2a2' } },
    gulper: { label: 'Gulper', about: 'A mouth from the deep sea that has kept a little tail, with a light on its end.', size: 1, clips: { ...POUCH, KnotSelf: null }, options: { build: 'gulper', nose: 'none', teeth: 'needles' }, pattern: 'velvet', colors: { coat: '#40344c', dark: '#211a2c', light: '#6d5876', fin: '#3b3144', mark: '#8d7a99', eyes: '#cfe9e4', mouth: '#7c3a55', lip: '#544560', glow: '#ff6fa8' } },
    lamprey: { label: 'Lamprey', about: 'Older than jaws. It holds on.', size: 0.8, clips: HOLD, options: { build: 'lamprey', nose: 'none', teeth: 'fangs' }, pattern: 'marbled', colors: { coat: '#8f7d4e', dark: '#40351f', light: '#e6d9ac', fin: '#a8935c', mark: '#6a5a34', eyes: '#d9c06a', mouth: '#d0705c', lip: '#c8a878' } },
    oarfish: { label: 'Oarfish', about: 'The sea serpent of every old map: eight metres of silver with a red plume.', size: 7, clips: { ...HANG, KnotSelf: null, LurkGape: null, BackAway: null }, options: { build: 'oar', nose: 'none', teeth: 'none' }, pattern: 'waves', colors: { coat: '#c3d3dc', dark: '#2c4a68', light: '#f2f7f6', fin: '#e2402c', mark: '#5f8fb4', eyes: '#f2f4ea', mouth: '#b8505a', lip: '#8fb0c4' } },
    elver: { label: 'Elver', about: 'A baby made of glass, on its way from the middle of the ocean.', size: 0.16, clips: DRIFT, options: { build: 'elver', nose: 'none', teeth: 'none' }, pattern: 'glass', colors: { coat: '#cfe6ea', dark: '#4a6f86', light: '#f4fcfb', fin: '#dff2f2', mark: '#e0584a', eyes: '#3c5a78', mouth: '#e58e86', lip: '#e6f3f2' } },
  },
  clips: CLIPS,
  wear: [...WEAR, ...swimwear('eel', 'fish-number')],
  jawOpen: OPEN,
  fur: null,
  bare: ['feet'],
  fine: (_x, _y, z, k) => (z > (k.skel as SwimSkel).at[k.skel.index.Head].z ? 1.7 : 1),

  skeleton(t) {
    const s = shapeOf(t), sk = swimmer(s.joints);
    const m: V3 = s.mouth ? [0, s.mouth.tip[1], s.mouth.tip[2] - 0.02] : [0, 0, s.h.nose];
    for (const n of 'ABC') sk.bone('Bubble' + n, 'Head', m);
    if (t.options.build === 'garden') sk.bone('Sand', 'Body', [0, 0, 0]);
    if (t.options.build === 'lamprey') sk.bone('Stone', 'Head', m);
    if (t.options.build === 'electric') ['Chest4', 'Chest', 'Hips2', 'Tail4'].forEach((b, i) => sk.bone('Bolt' + 'ABCD'[i], b, sk.at[sk.index[b]].toArray() as V3));
    return sk;
  },

  flesh(k) {
    const s = shapeOf(k.traits), { h, b, mouth: m, H, Z } = s, f = k.flesh, build = k.traits.options.build;
    f.cell = 0.0092;
    f.tube({ part: 'trunk', bones: along(k), k: 0.03, keys: h.keys(22) });
    if (m) {
      const T = b.mouth!.lip * H;
      for (const g of [1, -1]) {
        const l = lipLine(s, g, T * 0.55, 6, -T * 0.35), bow = [...l, [0, l[5][1], h.snout - T * 0.55 + (g < 0 ? (b.mouth!.chin ?? 0) * H : 0)] as V3, ...l.slice().reverse().map(([x, y, z]) => [-x, y, z] as V3)];
        f.tube({ part: 'lip', bones: [g > 0 ? 'Head' : 'Jaw'], k: 0.008, keys: bow.map((p, i) => ({ p, r: T * (0.72 + 0.28 * Math.min(1, Math.min(i, bow.length - 1 - i) / 3)) })) });
      }
      f.mouth({ corner: m.corner, tip: m.tip, open: m.open, gap: 0.007, sag: m.sag });
    } else {
      // the sucker: a rim that flares (on the bone others have for a jaw), and a funnel in it
      const e = h.at(h.nose), g = h.at(h.nose - 0.03);
      f.tube({ part: 'trunk', bones: ['Jaw'], k: 0.016, cap: 0.5, keys: [{ p: [0, g.y, h.nose - 0.03], r: [g.w * 0.97, g.up * 0.97] }, { p: [0, e.y, h.nose + 0.005], r: [e.w * 1.01, e.up * 1.01] }, { p: [0, e.y, h.nose + 0.02], r: [e.w * 1.0, e.up * 1.0] }] });
      f.dig({ cut: 'mouth', at: [0, h.at(h.nose).y + 0.001, h.snout + 0.012], r: [h.at(h.nose).w * 0.86, h.at(h.nose).up * 0.86, 0.085 * H], k: 0.01 });
      f.both(() => f.crease([90, 60, 30, 0, -30, -60, -90].map((r) => h.on(Z(0.468), r)), 0.014, 0.008));
    }
    f.both(() => {
      const [ex, ey, ez] = s.eye, r = s.er;
      f.ball({ part: 'trunk', at: [ex * 0.92, ey, ez], r: [r * 0.95, r * 1.3, r * 1.4], k: 0.016 });
      f.dig({ cut: 'socket', at: [ex + r * 0.25, ey, ez + r * 0.04], r: r * 1.03, k: 0.005 });
      if (build === 'moray') {
        // the muscles that shut the jaw, the brow, the folds behind the corner of the mouth and round the gill
        f.ball({ part: 'trunk', at: h.on(Z(0.365), 24, -0.034 * H), r: [0.032 * H, 0.05 * H, 0.062 * H], k: 0.03 });
        f.crease([h.on(Z(0.44), 12), h.on(Z(0.4), 38), h.on(Z(0.35), 58)], 0.013, 0.005, 'trunk');
        for (const [z, a, c] of [[0.345, -18, -74], [0.322, -24, -82], [0.298, -32, -84]]) f.crease([h.on(Z(z), a), h.on(Z(z - 0.014), (a + c) / 2), h.on(Z(z), c)], 0.008, 0.0045, 'trunk');
      }
      if (build === 'lamprey') for (let i = 0; i < 7; i++) f.dig({ cut: 'gill', at: h.on(Z(0.366 - 0.0255 * i), 4 - i * 0.6, 0.001), r: [0.009, 0.0068, 0.0068], k: 0.004 });
      else if (build === 'moray' || build === 'garden') { f.ball({ part: 'trunk', at: [s.gill[0] - 0.008, s.gill[1], s.gill[2]], r: 0.016 * H, k: 0.012 }); f.dig({ cut: 'gill', at: s.gill, r: [0.016 * H, 0.0105 * H, 0.0095 * H], k: 0.004 }); }
      else f.crease([h.on(Z(b.gill.z + 0.018), b.gill.round + 34), h.on(Z(b.gill.z), b.gill.round), h.on(Z(b.gill.z + 0.02), b.gill.round - 34)], 0.01, 0.009, 'trunk');
    });
    if (build === 'gulper') f.both(() => { for (const a of [-20, -38, -56, -74]) f.crease([0.5, 0.42, 0.34, 0.26, 0.18].map((z) => h.on(Z(z), a - (0.5 - z) * 20)), 0.013, 0.006, 'trunk'); });
    if (build === 'electric') f.both(() => f.crease([0.36, 0.2, 0, -0.2, -0.4, -0.6].map((z) => h.on(Z(z), 8)), 0.014, 0.004, 'trunk'));
    f.finer('z', Math.min(s.mouth?.corner[2] ?? 9, s.eye[2] - 0.03, s.gill[2]) - 0.03, h.nose + 0.05, 1.55);
  },

  paint(p, c, t) {
    const s = shapeOf(t), { h, b, Z } = s, pat = t.pattern, q = finOf(p), mid = h.at(clamp(p.z, h.end, h.nose)), hi = (p.y - mid.y) / (p.y > mid.y ? mid.up : mid.down);
    if (q) return finPaint(p, q, c, t);
    const under = (at: number, soft = 0.1) => 1 - edge(hi, at, soft), over = (at: number, soft = 0.1) => edge(hi, at, soft), wild = (noise(p.x, p.y, p.z, 0.07, t.seed) - 0.5) * 0.3, face = smoothstep(Z(b.neck), Z(b.neck) + 0.12, p.z);
    p.set(c.coat);
    coat(p, c, t, { hi, under, over, wild, face, s });
    // the muscles under a skin without scales: chevrons all along it, and wet light on the back
    if (p.part !== 'lip' && pat !== 'velvet') { const v = p.z / 0.036 + 1.15 * Math.abs(Math.abs(hi) - 0.4), d = Math.abs(v - Math.floor(v) - 0.5); p.tone(1 - (pat === 'glass' ? 0.12 : 0.075) * (1 - edge(d, 0.07, 0.07)) * (1 - face)); }
    const wet = (1 - edge(Math.abs(hi - 0.62 - 0.06 * Math.sin(p.z * 23)), 0.07, 0.05)) * edge(noise(0, 0, p.z, 0.05, t.seed + 9), 0.42, 0.12);
    p.mix([1, 1, 0.97], 0.2 * wet * (p.part === 'lip' ? 0 : 1));
    if (b.gill && t.options.build !== 'lamprey') p.tone(1 - 0.35 * lateral(p, (z) => { const e = h.at(z); return e.y + e.up * 0.08; }, 0.003, 0.03) * (1 - face));
    if (p.part === 'lip') p.set(c.lip).tone(1 - 0.12 * edge(noise(p.x, p.y, p.z, 0.02, 3), 0.6, 0.1));
    if (p.cut === 'mouth') p.set(c.mouth).tone(1 - 0.45 * smoothstep(0.02, 0.12, h.snout - p.z));
    else if (p.cut === 'nostril' || p.cut === 'gill') p.set(c.dark).tone(0.6);
    else if (p.cut === 'socket') p.set(c.dark);
  },

  parts(k) {
    const s = shapeOf(k.traits), { h, b, H, Z } = s, o = k.traits.options, head = k.on('Head');
    k.eye({ at: s.eye, r: s.er, dir: b.eye.dir ?? [1, 0.12, 0.42], iris: b.eye.iris ?? 0.66, pupil: b.eye.pupil ?? 0.5, lid: b.eye.lid, slant: b.eye.slant ?? 0, rim: 0.16 });
    for (const f of s.fins) { drawFin(k, f.name, f.name === 'Oar' ? { channel: 'plume' } : {}); if ((f.chains ?? 1) > 4) hug(k, f.name); }
    if (o.nose === 'tubes' || o.nose === 'horns') k.sides((g) => {
      const N = k.b('nose') * H, a = h.on(h.nose - 0.004, 42, -0.003), tube = (p: V3, d: V3, l: number, r: number) => { const at = (f: number): V3 => [g * (p[0] + d[0] * l * f), p[1] + d[1] * l * f, p[2] + d[2] * l * f]; k.cord('nostril', [at(0), at(0.5), at(1)], (f) => r * (1.05 - 0.25 * Math.sin(Math.PI * f) + 0.2 * f), head, { cols: 8, caps: true }); k.bead('hole', at(1.01), [r * 0.66, r * 0.66, r * 0.3], head, { rows: 4, cols: 8, turn: [-20, g * 30, 0] }); };
      tube(a, [0.5, 0.45, 0.74], 0.026 * N, 0.0062 * N);
      if (o.nose === 'horns') { const e = h.on(s.eye[2] + 0.012, 62, -0.004); k.spike('horn', [[g * e[0], e[1], e[2]], [g * (e[0] + 0.012 * N), e[1] + 0.045 * N, e[2] + 0.01 * N], [g * (e[0] + 0.022 * N), e[1] + 0.088 * N, e[2] - 0.004 * N], [g * (e[0] + 0.02 * N), e[1] + 0.12 * N, e[2] - 0.028 * N]], 0.0115 * N, head, { tip: 0.45, steps: 8, cols: 8 }); }
    });
    if (s.mouth && o.teeth !== 'none') {
      const big = o.teeth === 'fangs' ? 1.75 : 1, up = lipLine(s, 1, 0.001, 6, -0.007).slice(1), low = lipLine(s, -1, 0.001, 6, -0.007).slice(1), n = o.build === 'gulper' ? 13 : o.teeth === 'fangs' ? 9 : 11, z = (f: number) => (o.build === 'gulper' ? 0.019 : 0.0165 * big * (0.6 + 0.6 * f) * (Math.round(f * n) % 2 ? 1 : 0.72)) * H;
      needles(k, up, n, z, -1, 'Head');
      needles(k, low, n - 1, z, 1, 'Jaw');
    }
    if (!s.mouth) {
      // rings of horn in the funnel, and a rasp for a tongue
      const y = h.at(h.nose).y + 0.001, disc = k.on('Jaw');
      for (const [r, z, n, l] of [[0.047, 0.018, 16, 0.013], [0.034, -0.002, 11, 0.015], [0.021, -0.02, 7, 0.017]]) for (let i = 0; i < n; i++) { const a = ((i + (n % 2) * 0.5) / n) * TAU, x = Math.cos(a) * r * H, v = Math.sin(a) * r * H, w = h.nose + z * H; k.spike('fang', [[x * 1.12, y + v * 1.12, w - 0.006], [x, y + v, w + l * 0.5], [x * 0.8, y + v * 0.8, w + l]], 0.0046 * H, disc, { steps: 3, cols: 6 }); }
      for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, e = h.at(h.nose), q = (f: number, z: number): V3 => [Math.cos(a) * e.w * f, e.y + Math.sin(a) * e.up * f, h.nose + z * H]; k.spike('fringe', [q(0.93, 0.008), q(0.99, 0.026), q(1.1, 0.044)], 0.0068 * H, disc, { steps: 3, cols: 6, tip: 0.5 }); }
      k.bead('tongue', [0, y - 0.004, h.nose - 0.028 * H], [0.012, 0.01, 0.012], disc);
    }
    if (o.build === 'gulper') { const e = h.end; k.bead('glow', [0, h.at(e).y, e - 0.014], [0.0125, 0.0145, 0.024], k.on('Tail10')); for (const f of [0.03, 0.052, 0.07]) k.bead('glow', [0, h.at(e + f).y + h.at(e + f).up * 0.9, e + f], 0.0055, k.trunkAt); }
    const bub = (n: string, list: [number, number, number, number][]) => { const at = k.local('Bubble' + n, 1 / HIDE); for (const [x, y, z, r] of list) k.bead('bubble', at(x, y, z), r / HIDE, k.on('Bubble' + n), { rows: 7, cols: 12 }), k.bead('glint', at(x + r * 0.35, y + r * 0.55, z + r * 0.75), (r * 0.17) / HIDE, k.on('Bubble' + n), { rows: 4, cols: 6 }); };
    bub('A', [[0.01, 0.2, 0.1, 0.036], [0.04, 0.13, 0.08, 0.017]]);
    bub('B', [[-0.03, 0.23, 0.07, 0.028], [0.02, 0.16, 0.1, 0.02], [-0.02, 0.11, 0.06, 0.011]]);
    bub('C', [[0.02, 0.26, 0.09, 0.046], [-0.035, 0.17, 0.07, 0.019]]);
    if (o.build === 'garden') heap(k);
    if (o.build === 'electric') for (const n of 'ABCD') bolt(k, 'Bolt' + n);
    if (o.build === 'lamprey') stone(k);
    places(k, h, { hat: lerp(s.eye[2], Z(b.neck), 0.45), collar: Z(b.gill.z) - 0.03, girth: Z(b.girth), saddle: Z(b.girth) + 0.02, tail: lerp(h.end, 0, 0.3) });
    // (looked for from between open jaws, a nose is not found)
    if (!k.anchors.nose) k.anchor('nose', { bone: 'Head', at: [0, h.at(h.nose).y + h.at(h.nose).up * 0.6, h.snout - 0.006], up: [0, 0.3, 1], ahead: [0, 0, 1], r: h.at(h.nose - 0.03).w });
    if (!k.anchors.mouth && s.mouth) k.anchor('mouth', { bone: 'Jaw', at: [0, s.mouth.tip[1] - 0.02, s.mouth.tip[2] - 0.03] });
  },
  channels: { nostril: { kind: 'skin', color: 'lip' }, hole: { kind: 'skin', color: 'dark', ink: false }, horn: { kind: 'skin', color: 'mark' }, fang: { kind: 'plastic', color: '#e8a33a' }, glow: { kind: 'glow', color: 'glow' }, fringe: { kind: 'skin', color: 'lip' }, bubble: { kind: 'glass', color: '#e6f7ff', opacity: 0.35 }, sand: { kind: 'felt', color: '#e6cf9c' }, grit: { kind: 'plastic', color: '#b98f5c' }, shell: { kind: 'plastic', color: '#f3a58c' }, bolt: { kind: 'glow', color: 'glow', ink: false }, plume: { kind: 'skin', color: 'fin', ink: false }, stone: { kind: 'felt', color: '#8b8f92' }, barnacle: { kind: 'plastic', color: '#e2d8c4' }, weed: { kind: 'skin', color: '#4f8a4a', ink: false } },
  gaits: { swim: { time: 1.15, stride: 0.56 }, swimfast: { time: 0.56, stride: 0.66 } },
});

// ---- what they have with them, drawn so small that it does not show until a clip brings it out (`out`) ----------------------------------------
/** A heap of sand with a hole in it; up is where the garden eel's nose points. */
function heap(k: Kit): void {
  const s = k.on('Sand'), m = new Matrix4().makeScale(1 / HIDE, 1 / HIDE, 1 / HIDE).multiply(new Matrix4().makeRotationX(Math.PI / 2));
  lathe(k.sink('sand'), [[0, -0.045], [0.12, -0.04], [0.19, -0.018], [0.2, 0.0], [0.165, 0.018], [0.115, 0.046], [0.072, 0.08], [0.05, 0.088], [0.037, 0.078], [0.03, 0.03], [0, 0.02]], m, s, { cols: k.n(40), warp: (p, q) => { const f = 1 + 0.06 * Math.sin(q * 3 + 1) + 0.045 * Math.sin(q * 5); p.x *= f; p.z *= f; if (p.y > 0) p.y *= 1 + 0.14 * Math.sin(q * 4 + 2); p.y += 0.004 * Math.sin(Math.hypot(p.x, p.z) * 150) * smoothstep(0.05, 0.1, Math.hypot(p.x, p.z)); } });
  for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.075 + 0.105 * ((i * 0.618) % 1), y = lerp(0.082, 0.012, smoothstep(0.07, 0.18, r)); k.bead('grit', new Vector3(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(m), (0.004 + 0.005 * ((i * 0.37) % 1)) / HIDE, s, { rows: 4, cols: 6 }); }
  // a shell somebody has left
  const c = new Vector3(0.135, 0.02, 0.05);
  for (let i = 0; i < 7; i++) { const a = -1.05 + (i / 6) * 2.1, d = new Vector3(-0.42 * Math.cos(a), Math.cos(a), Math.sin(a) * 0.9); k.cord('shell', [c.clone(), c.clone().addScaledVector(d, 0.026).add(new Vector3(0.008, 0.002, 0)), c.clone().addScaledVector(d, 0.046)].map((q) => q.applyMatrix4(m)), (f) => (0.0035 + 0.0058 * f) / HIDE, s, { cols: 6 }); }
  k.bead('shell', c.clone().add(new Vector3(0.003, -0.002, 0)).applyMatrix4(m), [0.007 / HIDE, 0.006 / HIDE, 0.015 / HIDE], s, { rows: 5, cols: 8 });
}
/** Flashes: three jagged ones out from the body, round the bone they stand on. */
function bolt(k: Kit, bone: string): void {
  const at = k.local(bone, 1 / HIDE), s = k.on(bone);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.6, u: V3 = [Math.cos(a), Math.sin(a), 0], z0 = 0.02 * (i - 1), pts = [[0.1, 0, 0], [0.145, 0.03, 0.03], [0.15, -0.022, 0.005], [0.205, 0.016, 0.045], [0.21, -0.02, 0.02], [0.275, 0.01, 0.055]].map(([r, w, z]) => at(u[0] * r - u[1] * w, u[1] * r + u[0] * w, z0 + z * (i % 2 ? -1 : 1)));
    for (let j = 0; j + 1 < pts.length; j++) k.cord('bolt', [pts[j], pts[j].map((v, n) => (v + pts[j + 1][n]) / 2) as V3, pts[j + 1]], (0.0135 - 0.002 * j) / HIDE, s, { cols: 5 });
  }
}
/** A stone with weed on it, for a mouth to hold on to. */
function stone(k: Kit): void {
  const at = k.local('Stone', 1 / HIDE), s = k.on('Stone');
  k.bead('stone', at(0.01, -0.03, 0.215), [0.17 / HIDE, 0.15 / HIDE, 0.16 / HIDE], s, { rows: 14, cols: 22, warp: (p) => { const f = 1 + 0.16 * Math.sin(p.x * 3 + 1) * Math.cos(p.y * 2.6) + 0.1 * Math.sin(p.z * 5 + p.x * 3 + p.y * 2); p.multiplyScalar(f); p.y = p.y < -0.62 ? -0.62 + (p.y + 0.62) * 0.3 : p.y; if (p.z < -0.86) p.z = -0.86; } });
  for (let i = 0; i < 7; i++) { const a = i * 2.1, q = at(0.01 + 0.16 * Math.cos(a), -0.02 + 0.05 * Math.sin(i * 2), 0.215 + 0.14 * Math.sin(a) * 0.9); if (a % TAU > 3.6 && a % TAU < 5.8) continue; k.bead('barnacle', q, [0.022 / HIDE, 0.022 / HIDE, 0.022 / HIDE], s, { rows: 5, cols: 9 }); }
  for (let i = 0; i < 7; i++) { const a = -0.5 + i * 0.55, r = 0.1 + 0.03 * Math.sin(i * 3), x = Math.cos(a) * r, z = 0.22 + Math.sin(a) * r * 0.8, l = 0.09 + 0.05 * ((i * 0.618) % 1); k.cord('weed', [at(x * 0.9, 0.06, z), at(x * 1.02, 0.1 + l * 0.4, z - 0.02), at(x * 0.95, 0.1 + l * 0.8, z - 0.06), at(x * 1.05, 0.1 + l, z - 0.11)], (f) => [0.0028 / HIDE, (0.009 * (1 - 0.7 * f)) / HIDE], s, { cols: 6 }); }
}

interface Where { hi: number; wild: number; face: number; s: Shape; under(at: number, soft?: number): number; over(at: number, soft?: number): number }
/** The patterns. */
function coat(p: Spot, c: Record<string, RGB>, t: Traits, w: Where): void {
  const { under, over, wild, face, hi, s } = w, seed = t.seed, Z = s.Z;
  switch (t.pattern) {
    case 'leopard': {
      // dark plates with pale lines between them, small on the face
      const plate = (size: number, line: number, big: number) => { const e = cells(p.x, p.y, p.z, size, seed, 0.75); return edge(e.d2 - e.d, line, 0.06) * (1 - edge(e.d, big, 0.06)); }, m = edge(face, 0.45, 0.2);
      p.mix(c.light, 0.6 * under(-0.4 + wild, 0.2)).mix(c.dark, (m < 1 ? plate(0.054, lerp(0.13, 0.22, under(0, 0.8)), 0.52) * (1 - m) : 0) * (0.95 - 0.2 * under(-0.7, 0.2))).mix(c.dark, m > 0 ? 0.9 * plate(0.027, 0.24, 0.42) * m : 0);
      break;
    }
    case 'moss':
      p.mix(c.dark, 0.55 * over(0.45 + wild, 0.4)).mix(c.light, 0.55 * under(-0.35 + wild, 0.4)).mix(c.dark, 0.4 * patches(p, 0.05, 0.36, seed)).mix(c.mark, 0.6 * patches(p, 0.035, 0.3, seed + 4)).mix(c.dark, 0.5 * spots(p, 0.022, 0.2, seed + 2));
      break;
    case 'maze': {
      const e = cells(p.x, p.y, p.z, 0.046, seed, 0.7), r = (0.27 + 0.1 * e.id) * (1 - 0.35 * face);
      p.mix(c.dark, 0.55 * over(0.35 + wild, 0.3)).mix(c.dark, 0.9 * (1 - edge(e.d, r + 0.13, 0.05))).mix(c.light, 1 - edge(e.d, r, 0.05));
      p.mix(c.mark, 0.65 * under(-0.62 + wild, 0.15));
      if (face > 0.2) p.mix(c.dark, 0.85 * stripes(p, p.z + 0.3 * Math.abs(p.y), 0.05, 0.3, 0.25, seed) * edge(face, 0.55, 0.2));
      break;
    }
    case 'snowflake': {
      const b = patches(p, 0.06, 0.44, seed + 1), e = spots(p, 0.045, 0.2, seed + 6);
      p.set(c.light).mix(c.coat, 0.5 * over(0.1 + wild, 0.4)).mix(c.dark, 0.92 * b).mix(c.mark, e * edge(b, 0.6, 0.2)).mix(c.dark, 0.7 * spots(p, 0.02, 0.2, seed) * (1 - b));
      break;
    }
    case 'zebra': {
      const v = stripes(p, p.z + 0.03 * face * hi, 0.056, 0.3, 0.35, seed, 0.07);
      p.set(c.dark).mix(c.light, v * (0.55 + 0.45 * edge(noise(p.x, p.y, p.z, 0.05, seed), 0.3, 0.1)));
      break;
    }
    case 'ribbon':
      p.mix(c.dark, 0.55 * under(-0.2 + wild, 0.5)).mix(c.light, 0.45 * (1 - edge(Math.abs(hi - 0.35), 0.12, 0.12)));
      p.mix(c.mark, edge(p.z + 0.05 * hi + wild * 0.05, Z(0.545), 0.014) * edge(hi, -0.9, 0.1)).mix(c.dark, 0.9 * (1 - edge(Math.abs(p.z + 0.05 * hi + wild * 0.05 - Z(0.545)), 0.004, 0.004)));
      break;
    case 'throat': {
      // red under the chin, in tongues that run up its side
      const line = -0.18 + wild * 0.8 + 0.12 * Math.sin(p.z * 60) * 0.5 - 1.1 * smoothstep(0.3, -0.25, p.z / t.body.long);
      p.mix(c.dark, 0.45 * patches(p, 0.06, 0.42, seed)).mix(c.dark, 0.35 * over(0.45 + wild, 0.3)).mix(c.mark, under(line, 0.14)).mix(c.light, 0.8 * under(line - 0.22, 0.2));
      // the pits it feels a current with
      p.mix(c.light, 0.75 * dots(p, hi, 0.032, [0.55, 0.12]) * (1 - under(line + 0.1, 0.1)));
      break;
    }
    case 'banded': {
      const v = p.z + 0.012 * wild, g = 0.082, f = Math.abs(v / g - Math.floor(v / g) - 0.5) * 2, e = 0.44 + 0.08 * Math.sin(Math.floor(v / g) * 5);
      p.mix(c.mark, 1 - edge(f, e, 0.05)).mix(c.dark, 0.9 * (1 - edge(Math.abs(f - e), 0.05, 0.04))).mix(c.light, 0.5 * under(-0.6, 0.2));
      break;
    }
    case 'velvet':
      p.mix(c.dark, 0.6 * over(0.3 + wild, 0.6)).mix(c.light, 0.4 * under(-0.45 + wild, 0.5) * smoothstep(0.05, 0.3, p.z)).mix(c.mark, 0.55 * edge(Math.sin(p.round * 0.28 + p.z * 7 + wild * 2), 0.86, 0.12) * smoothstep(0.08, 0.2, p.z) * under(-0.05, 0.2));
      p.mix(c.mark, 0.9 * dots(p, hi, 0.05, [0.42]));
      break;
    case 'marbled':
      p.mix(c.light, 0.9 * under(-0.32 + wild, 0.16)).mix(c.dark, 0.8 * edge(cloud(p.x, p.y * 1.4, p.z, 0.075, seed), 0.52, 0.05) * over(-0.22 + wild, 0.1)).mix(c.mark, 0.6 * edge(cloud(p.x, p.y, p.z, 0.04, seed + 6), 0.6, 0.04) * over(-0.1, 0.2)).mix(c.dark, 0.4 * over(0.65, 0.2));
      break;
    case 'waves': {
      // brushmarks, slanting, no two of a length
      const row = p.z / 0.042 + hi * 0.55, i = Math.floor(row), f = Math.abs(row - i - 0.5 + 0.12 * Math.sin(hi * 5 + i)), from = Math.sin(i * 12.9) * 0.35;
      p.mix(c.light, 0.75 * under(-0.2 + wild, 0.6)).mix(c.mark, 0.5 * over(0.5 + wild, 0.4));
      p.mix(c.dark, 0.85 * (1 - edge(f, 0.13, 0.06)) * edge(hi, from - 0.45, 0.12) * (1 - edge(hi, from + 0.25, 0.12)) * (1 - face)).mix(c.dark, 0.7 * spots(p, 0.034, 0.17, seed) * (1 - face));
      p.mix(c.mark, 0.85 * edge(p.z - 0.05 * hi, Z(0.55), 0.03) * over(-0.1, 0.4));
      break;
    }
    case 'glass': {
      // what is inside it: the spine, the gut, the heart
      const z = p.z / t.body.long, body = 1 - face;
      p.mix(c.light, 0.7 * (1 - edge(Math.abs(hi), 0.6, 0.5))).mix(c.dark, 0.32 * edge(Math.abs(hi), 0.8, 0.25));
      const b = p.z / 0.02, bone = Math.abs(b - Math.floor(b) - 0.5);
      p.mix(c.dark, 0.6 * (1 - edge(Math.abs(hi - 0.1), 0.085 * (0.55 + 0.9 * edge(bone, 0.25, 0.1)), 0.04)) * body);
      p.mix(c.mark, 0.5 * (1 - edge(Math.abs(hi + 0.42 + 0.05 * Math.sin(p.z * 70)), 0.1, 0.06)) * body * edge(z, -0.08, 0.04));
      p.mix(c.mark, 0.95 * (1 - edge(Math.hypot((p.z - Z(0.21)) * 1, (hi + 0.38) * 0.05), 0.02, 0.008)));
      break;
    }
  }
}
/** Rows of dots along the body, one every `gap`, at these heights (-1 to 1). */
const dots = (p: Spot, hi: number, gap: number, at: number[]): number => at.reduce((m, y, i) => { const v = p.z / gap + i * 0.5, f = Math.abs(v - Math.floor(v) - 0.5) * gap; return Math.max(m, 1 - edge(Math.hypot(f, (hi - y) * 0.07), 0.0062, 0.003)); }, 0);

function finPaint(p: Spot, q: NonNullable<ReturnType<typeof finOf>>, c: Record<string, RGB>, t: Traits): void {
  const pat = t.pattern, rim = (w: number) => edge(q.v, 1 - w, 0.06);
  p.set(c.coat).mix(c.fin, edge(q.v, 0.2, 0.3));
  if (pat === 'leopard') { p.mix(c.dark, 0.9 * spots(p, 0.034, 0.34, t.seed)); rayed(p, q, c.mark, 0.35); p.mix(c.light, 0.85 * rim(0.12)); }
  else if (pat === 'moss') { rayed(p, q, c.dark, 0.5); p.mix(c.dark, 0.5 * patches(p, 0.05, 0.4, t.seed)).mix(c.light, 0.6 * rim(0.12)); }
  else if (pat === 'maze') { p.mix(c.dark, 0.8 * stripes(p, p.z, 0.04, 0.5, 0.3, t.seed)).mix(c.light, 0.95 * rim(0.2)); }
  else if (pat === 'snowflake') p.set(c.light).mix(c.dark, 0.9 * patches(p, 0.05, 0.4, t.seed)), rayed(p, q, c.mark, 0.3);
  else if (pat === 'zebra') p.set(c.dark).mix(c.light, stripes(p, p.z, 0.062, 0.3, 0.35, t.seed, 0.07));
  else if (pat === 'ribbon') { p.set(c.coat).mix(c.fin, edge(q.v, 0.12, 0.08)); if (q.name === 'Leaf') p.set(c.mark); rayed(p, q, [0.86, 0.5, 0.06], 0.4); p.mix(c.light, 0.8 * rim(0.1)); }
  else if (pat === 'throat') { p.mix(c.dark, 0.5 * patches(p, 0.05, 0.5, t.seed)); rayed(p, q, c.dark, 0.6); p.mix(c.mark, 0.35 * rim(0.2)); }
  else if (pat === 'banded') { const g = 0.082, v = p.z / g, f = Math.abs(v - Math.floor(v) - 0.5) * 2; p.set(c.fin).mix(c.mark, 1 - edge(f, 0.44, 0.06)); rayed(p, q, c.dark, 0.25); }
  else if (pat === 'velvet') { rayed(p, q, c.mark, 0.6); }
  else if (pat === 'marbled') { rayed(p, q, c.dark, 0.5); p.mix(c.dark, 0.5 * patches(p, 0.05, 0.4, t.seed)).mix(c.light, 0.4 * rim(0.15)); }
  else if (pat === 'waves') { p.set(c.fin); rayed(p, q, [0.55, 0.08, 0.08], 0.55); p.mix([1, 0.62, 0.42], 0.6 * rim(0.14)); if (q.name === 'Oar') p.mix(c.dark, 0.0); }
  else if (pat === 'glass') { p.set(c.fin); rayed(p, q, c.dark, 0.35); }
}
