import { Matrix4, Vector3 } from 'three';
import { sweep } from '../../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { box, lathe, sheet, xf } from '../../core/prims';
import { aim, clip, curl, fold, gaze, hull, limb, type LimbJoints, none, oar, put, settle, unit, web } from '../flippers';
import { type Gait, stride } from '../gait';
import { curve, type Kit, v3 } from '../kit';
import { cells, cloud, edge, noise, type RGB, type Spot } from '../paint';
import '../clips/quadruped';
import { APose, blinks, hold, keys, ramp, ring, submerged, wave } from '../pose';
import { Skel, type V3, type YZ } from '../skel';
import { type AnimalClip, type ClipContext, registerSpecies, type Traits, type WearDef } from '../types';
import { cloth_, felt, hatOn, knit, leather, metal, rubber, straw } from './duck';

const DEG = Math.PI / 180;

// ---- how it is put together ------------------------------------------------------------------------------------------------------------------------
/** The upper shell: half as long and half as wide, how high over its rim and where highest; how square its outline is (2 an oval) and its long section; wider ahead (over 0) or behind; how far the rim is raised over the neck. */
interface Shell { L: number; W: number; dome: number; apex: number; n: number; m: number; taper: number; lift: number }
const SHELLS: Record<string, Shell> = {
  dome: { L: 0.315, W: 0.24, dome: 0.225, apex: -0.03, n: 2.5, m: 2.6, taper: -0.07, lift: 0.058 },
  box: { L: 0.3, W: 0.235, dome: 0.205, apex: -0.02, n: 2.5, m: 2.6, taper: -0.05, lift: 0.052 },
  saddle: { L: 0.325, W: 0.235, dome: 0.215, apex: -0.05, n: 2.5, m: 2.3, taper: -0.03, lift: 0.075 },
  flat: { L: 0.325, W: 0.25, dome: 0.135, apex: -0.02, n: 2.4, m: 2.6, taper: -0.1, lift: 0.042 },
  keeled: { L: 0.31, W: 0.25, dome: 0.12, apex: -0.02, n: 2.6, m: 2.8, taper: -0.12, lift: 0.05 },
  heart: { L: 0.345, W: 0.27, dome: 0.12, apex: 0.07, n: 2.15, m: 2.2, taper: 0.17, lift: 0.016 },
  leather: { L: 0.38, W: 0.235, dome: 0.13, apex: 0.09, n: 2, m: 2, taper: 0.24, lift: 0.012 },
  soft: { L: 0.33, W: 0.285, dome: 0.06, apex: 0, n: 2.15, m: 3, taper: 0.02, lift: 0.032 },
};
/** What it goes on: how high its belly and the rim of its shell are, its neck from inside the shell to the head, its limbs, its tail. */
interface Feet { belly: number; rim: number; neck: YZ[]; head: YZ; fore: LimbJoints; hind: LimbJoints; tail: YZ }
const FEET: Record<string, Feet> = {
  pillar: {
    belly: 0.082, rim: 0.166, neck: [[0.122, 0.1], [0.116, 0.205], [0.119, 0.345], [0.17, 0.416]], head: [0.25, 0.448],
    fore: { root: [0.115, 0.122, 0.2], elbow: [0.19, 0.1, 0.235], wrist: [0.21, 0.042, 0.262], palm: [0.21, 0.038, 0.27], tips: [0.211, 0.026, 0.294], end: [0.212, 0.02, 0.318] },
    hind: { root: [0.112, 0.12, -0.19], elbow: [0.18, 0.098, -0.17], wrist: [0.188, 0.042, -0.212], palm: [0.188, 0.038, -0.204], tips: [0.189, 0.026, -0.18], end: [0.19, 0.02, -0.156] },
    tail: [0.12, -0.25],
  },
  webbed: {
    belly: 0.04, rim: 0.108, neck: [[0.078, 0.1], [0.076, 0.21], [0.084, 0.328], [0.124, 0.394]], head: [0.186, 0.428],
    fore: { root: [0.12, 0.074, 0.205], elbow: [0.212, 0.066, 0.232], wrist: [0.243, 0.024, 0.288], palm: [0.247, 0.021, 0.298], tips: [0.266, 0.015, 0.33], end: [0.284, 0.011, 0.366] },
    hind: { root: [0.115, 0.072, -0.2], elbow: [0.204, 0.066, -0.19], wrist: [0.24, 0.024, -0.25], palm: [0.246, 0.021, -0.256], tips: [0.274, 0.014, -0.286], end: [0.304, 0.01, -0.326] },
    tail: [0.08, -0.26],
  },
  flipper: {
    belly: 0.002, rim: 0.072, neck: [[0.045, 0.14], [0.05, 0.24], [0.068, 0.325], [0.094, 0.382]], head: [0.118, 0.425],
    fore: { root: [0.15, 0.044, 0.235], elbow: [0.262, 0.042, 0.29], wrist: [0.34, 0.024, 0.262], palm: [0.354, 0.021, 0.252], tips: [0.46, 0.015, 0.15], end: [0.55, 0.011, 0.01] },
    hind: { root: [0.1, 0.04, -0.25], elbow: [0.148, 0.036, -0.29], wrist: [0.168, 0.022, -0.33], palm: [0.174, 0.02, -0.34], tips: [0.206, 0.013, -0.386], end: [0.236, 0.01, -0.43] },
    tail: [0.05, -0.29],
  },
};
interface Form extends Feet { S: Shell; /** How thick the neck is drawn. */ nw: number; hs: number; m: number; skull: number; h: (x: number, y: number, z: number) => V3; tails: YZ[]; plates: Plate[]; Wa: number; La: number }
const FORMS = new WeakMap<Traits, Form>();
/** The build with its sliders: everything asks here where things are, the paint too. */
function formOf(t: Traits): Form {
  let f = FORMS.get(t);
  if (f) return f;
  const b = t.body, B = FEET[t.options.feet] ?? FEET.pillar, S0 = SHELLS[t.options.shell] ?? SHELLS.dome, swims = t.options.feet === 'flipper', S = { ...S0, W: S0.W * b.shell, dome: S0.dome * b.dome }, up = swims ? 0 : (b.legs - 1) * B.fore.root[1] * 0.9, dx = (S0.W * (b.shell - 1)) * 0.8 + (S0.W - SHELLS.dome.W) * 0.35, dz = S0.L - SHELLS.dome.L, FT = b.feet;
  const move = (l: LimbJoints, g: 1 | -1): LimbJoints => {
    const J = (p: V3, r: number): V3 => [p[0] + dx, p[1] + up * r, p[2] + g * dz * 0.8], P = l.palm, out = (p: V3): V3 => J([P[0] + (p[0] - P[0]) * FT, P[1] + (p[1] - P[1]), P[2] + (p[2] - P[2]) * FT], 0);
    return { root: J(l.root, 1), elbow: J(l.elbow, 0.62), wrist: J(l.wrist, 0), palm: J(P, 0), tips: out(l.tips), end: out(l.end) };
  };
  // (the neck grows from where it leaves the shell)
  const nk = b.neck, from = B.neck[1], N = (p: YZ): YZ => [from[0] + up + (p[0] - from[0]) * lerp(1, nk, p[1] > from[1] ? 1 : 0) + S.lift * 0.5 * smoothstep(0.24, 0.42, p[1]), from[1] + (p[1] - from[1]) * lerp(1, nk, p[1] > from[1] ? 0.72 : 0) + dz * 0.8], hs = 1.18 * b.head * (1 + 0.2 * t.toon), nw = (0.6 + (0.4 * hs) / 1.18) * (swims ? 1.12 : 1) * b.thick, neck = B.neck.map(N).map(([y, z], i): YZ => [Math.max(y, B.belly + up + [0.02, 0.05, 0.046, 0.044][i] * nw + 0.004), z]), head = N(B.head);
  const T0: YZ = [B.tail[0] + up, B.tail[1] - dz * 0.8], long = 0.115 * b.tail, droop = Math.min(0.75, (T0[0] - 0.02) / Math.max(0.05, long)), tails: YZ[] = [0, 0.38, 0.7, 1].map((v) => [T0[0] - droop * long * (1 - (1 - v) ** 1.8), T0[1] - long * v * (0.55 + 0.45 * v)]);
  f = { ...B, S, nw, belly: B.belly + up, rim: B.rim + up, fore: move(B.fore, 1), hind: move(B.hind, -1), neck, head, hs, m: 0.103 + 0.042 * b.snout, skull: b.skull, h: (x, y, z) => [x * hs, head[0] + y * hs, head[1] + z * hs], tails, plates: [], Wa: S.W * lerp(1, 1.42, steep(S)), La: S.L * lerp(1, 1.3, steep(S)) };
  f.plates = laidOut(f);
  FORMS.set(t, f);
  return f;
}

// ---- the shell --------------------------------------------------------------------------------------------------------------------------------------
/** How much of the shell is flank: 0 for a plate, 1 for half a ball. */
const steep = (S: Shell): number => smoothstep(0.05, 0.24, S.dome);
/** Half as wide as the shell is at Z (-1 its end behind, 1 before), of its widest. */
const outline = (S: Shell, Z: number): number => Math.pow(Math.max(0, 1 - Math.pow(Math.abs(Z), S.n)), 1 / S.n) * (1 + S.taper * Z);
const rimAt = (f: Form, z: number): number => f.rim + f.S.lift * smoothstep(0.35, 0.98, z / f.S.L) ** 1.3;
const domeAt = (S: Shell, z: number): number => S.dome * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(z > S.apex ? (z - S.apex) / (S.L - S.apex) : (S.apex - z) / (S.L + S.apex)), S.m)));
/** One horny plate of the back, laid out flat: its middle, and the plates it borders on (which way, half as far as their middles are apart). */
interface Plate { c: [number, number]; spine: boolean; near: { x: number; y: number; d: number }[]; id: number }
/** Where the ring of the rim's plates begins (0 the top of the shell, 1 its edge). */
const MARGIN = 0.86, EDGE = 12;
function laidOut(f: Form): Plate[] {
  const at: [number, number, boolean][] = [];
  for (const v of [0.68, 0.35, 0, -0.35, -0.68]) at.push([0, v, true]);
  for (const g of [1, -1]) for (const [u, v] of [[0.47, 0.52], [0.585, 0.175], [0.585, -0.19], [0.46, -0.54]]) at.push([g * u, v, false]);
  const pts = at.map(([u, v, s]) => [u * f.Wa, v * f.La, s] as [number, number, boolean]);
  return pts.map(([x, y, spine], i) => ({ c: [x, y], spine, id: i, near: pts.flatMap(([a, b], j) => { const d = Math.hypot(a - x, b - y); return j === i || d > 0.62 * f.La + 0.1 ? [] : [{ x: (a - x) / d, y: (b - y) / d, d: d / 2 }]; }) }));
}
/** A place of the shell: which plate it is on (`kind` 1 of the back, 2 of the rim), 0 in its middle to 1 at its seam (`g`), how far that is (`e`), which way from the middle (`a`); and how far out it is, 1 at the edge. */
interface Horn { kind: 0 | 1 | 2; id: number; spine: boolean; g: number; e: number; a: number; out: number; X: number; Y: number; dx: number; dy: number }
const _horn: Horn = { kind: 0, id: 0, spine: false, g: 0, e: 1, a: 0, out: 0, X: 0, Y: 0, dx: 0, dy: 0 };
function horn(f: Form, x: number, y: number, z: number): Horn {
  const S = f.S, o = _horn, Z = z / S.L, X = x / (S.W * (1 + S.taper * clamp(Z, -1, 1))), r = Math.pow(Math.pow(Math.abs(X), S.n) + Math.pow(Math.abs(Z), S.n), 1 / S.n), hgt = Math.max(0, (y - rimAt(f, z)) / S.dome), th = Math.atan2(r, hgt), way = Math.atan2(X, Z), k = steep(S), rho = Math.min(1, lerp(Math.min(1, r), th / (Math.PI / 2), k));
  o.out = r;
  o.X = Math.sin(way) * rho * f.Wa; o.Y = Math.cos(way) * rho * f.La;
  if (rho > MARGIN) {
    // the rim: the same width of plate all the way round
    const a = way / Math.PI + 0.5 / EDGE, i = Math.floor(a * EDGE), u = a * EDGE - i - 0.5, w = (Math.PI / EDGE) * (Math.abs(Math.sin(way)) * S.L + Math.abs(Math.cos(way)) * S.W), deep = Math.max(0, r - 1) * S.W * 1.1 + (rho - MARGIN) * 0.5 * (S.W + S.L) * lerp(1, 1.35, k), tall = (1 - MARGIN) * 0.5 * (S.W + S.L) * lerp(1, 1.35, k) + 0.025, q = clamp(deep / tall, 0, 1);
    o.kind = 2;
    o.id = 20 + ((i + EDGE * 2) % (EDGE * 2));
    o.spine = false;
    // (they grow from their outer corner behind)
    const gu = Math.abs(u) * 2, gv = q < 0.62 ? (0.62 - q) / 0.62 : (q - 0.62) / 0.6;
    o.g = Math.max(gu, gv);
    o.e = Math.min((0.5 - Math.abs(u)) * w, deep);
    o.a = Math.atan2(u, q - 0.62);
    o.dx = u; o.dy = q;
    return o;
  }
  const px = o.X, py = o.Y;
  let best = 1e9, pl = f.plates[0];
  for (const q of f.plates) { const d = (px - q.c[0]) ** 2 + (py - q.c[1]) ** 2; if (d < best) (best = d), (pl = q); }
  const dx = px - pl.c[0], dy = py - pl.c[1];
  let g = 0, e = 1;
  for (const q of pl.near) { const v = dx * q.x + dy * q.y; if (v / q.d > g) g = v / q.d; if (q.d - v < e) e = q.d - v; }
  const own = Math.hypot(pl.c[0] / f.Wa, pl.c[1] / f.La), m = (rho - own) / (MARGIN - own), es = (MARGIN - rho) * 0.5 * (f.Wa + f.La);
  if (own > 0.1) g = Math.max(g, m);
  o.kind = 1;
  o.id = pl.id;
  o.spine = pl.spine;
  o.g = Math.min(1, g);
  o.e = Math.min(e, es);
  o.a = Math.atan2(dx, dy);
  o.dx = dx; o.dy = dy;
  return o;
}
const scuted = (t: Traits): boolean => t.options.shell !== 'leather' && t.options.shell !== 'soft';
/** Keels along the back: how near a place is to one, 0 to 1. Seven on a leatherback, that run together at its end; three on a snapper. */
function keels(f: Form, t: Traits, H: Horn, z: number): number {
  const u = H.X / f.Wa, Z = z / f.S.L, one = (at: number, w: number) => Math.max(0, 1 - Math.abs(Math.abs(u) - at) / w);
  if (t.options.shell === 'leather') { const q = u / (0.29 * (1 - 0.1 * Z)), i = Math.round(q); return Math.abs(i) > 3 ? 0 : Math.max(0, 1 - Math.abs(q - i) / 0.2); }
  return Math.max(one(0, 0.085), t.options.shell === 'keeled' ? one(0.44 * (1 - 0.35 * Z * Z), 0.09) : 0);
}
/** How far the shell stands out over its bare dome. */
function height(f: Form, t: Traits, x: number, y: number, z: number): number {
  const S = f.S, b = t.body;
  if (y < f.rim - 0.03) return 0;
  const r = Math.hypot(x / S.W, z / S.L);
  if (r > 1.32) return 0;
  // (what is over the rim before the shell is the neck, and not the shell)
  // (and nothing on its under side: the edge is clean)
  const H = horn(f, x, y, z), rim = rimAt(f, z), in_ = (1 - smoothstep(1.12, 1.2, H.out)) * smoothstep(rim - 0.012, rim + 0.004, y);
  if (in_ <= 0) return 0;
  let h = 0;
  if (t.options.shell === 'leather') h = 0.013 * keels(f, t, H, z) ** 1.3 * (0.8 + 0.2 * Math.sin((z / 0.02) * TAU * 0.5)) * (H.kind === 1 ? 1 : 0.4);
  else if (t.options.shell === 'soft') h = 0.0035 * smoothstep(0.62, 0.7, H.out) * (1 - smoothstep(0.95, 1.05, H.out)) * Math.sin(Math.atan2(x, z) * 40) * 0.5 + 0.004 * Math.max(0, 1 - Math.abs(x) / 0.03) * (H.kind === 1 ? 1 : 0);
  else {
    const seam = Math.exp(-((H.e / 0.007) ** 2));
    h = 0.004 * (1 - H.g * H.g) - (H.kind === 2 ? 0.0034 : 0.0062) * seam;
    if (H.kind === 1) {
      h += 0.034 * b.pyramid * Math.pow(1 - H.g, 1.25);
      if (b.spikes > 0) { const saw = clamp(1 - Math.abs(H.dy / (0.17 * f.La) + 0.42) * 1.15, 0, 1); h += 0.03 * b.spikes * keels(f, t, H, z) * (0.25 + 0.75 * saw) * (1 - 0.6 * seam); }
    } else h += (0.006 * b.pyramid + 0.005 * b.flare) * (1 - H.g) + (b.spikes > 0 ? 0.034 * b.spikes * smoothstep(0.05, -0.75, z / S.L) * smoothstep(0.9, 1.04, H.out) * Math.max(0, 1 - Math.abs(H.dx + 0.12) * 2.2) : 0);
  }
  return h * in_;
}

function skeleton(t: Traits): Skel {
  const f = formOf(t), s = new Skel(), { S, h, neck } = f, mid = f.rim + 0.01;
  // (the trunk does not bend: its bones are there to hang neck, limbs and tail on, and the shell goes with the root alone)
  s.bone('Body', null, [0, mid, 0]).bone('Loin', 'Body', [0, mid, -0.4 * S.L]).bone('Hips', 'Loin', [0, mid - 0.005, -0.62 * S.L]).bone('Chest', 'Body', [0, mid - 0.01, 0.25 * S.L]);
  neck.forEach((p, i) => s.bone(`Neck${i + 1}`, i ? `Neck${i}` : 'Chest', [0, ...p]));
  s.bone('Head', 'Neck4', h(0, 0, 0)).bone('Jaw', 'Head', h(0, -0.012, 0.03)).bone('Tongue', 'Jaw', h(0, -0.022, 0.055));
  s.pair('Eye', 'Head', h(...EYE(t))).pair('Lid', 'Head', h(...EYE(t)));
  if (t.options.shell === 'box') s.bone('Door1', 'Body', [0, f.belly + 0.016, 0.02]).bone('Door2', 'Body', [0, f.belly + 0.016, 0.02]);
  f.tails.slice(0, 3).forEach((p, i) => s.bone(`Tail${i + 1}`, i ? `Tail${i}` : 'Hips', [0, ...p]));
  limb(s, 'F', 'Chest', { ...f.fore, crook: true });
  limb(s, 'H', 'Hips', { ...f.hind, crook: true });
  // (what the solver lays on the ground: the shell, and the neck and the head if they hang lower)
  hull(s, [
    ...[-0.92, -0.7, -0.35, 0, 0.35, 0.7, 0.92].map((Z) => ({ bone: 'Body', at: [0, f.rim, Z * S.L] as V3, r: [S.W * outline(S, Z) * 1.04, domeAt(S, Z * S.L), Math.abs(Z) > 0.8 ? 0.02 : f.rim - f.belly] as V3 })),
    // (and what it rolls over: the corners of the belly plate and the edge)
    ...[1, -1].flatMap((g) => [...[-0.5, -0.3, 0.2, 0.4].map((Z) => ({ bone: 'Body', at: [g * S.W * (Math.abs(Z) > 0.35 ? 0.58 : 0.79), f.belly + 0.014, Z * S.L] as V3, r: [0.013, 0.013, 0.014] as V3 })), ...[-0.7, -0.35, 0, 0.35, 0.7].map((Z) => ({ bone: 'Body', at: [g * S.W * outline(S, Z) * (1 + 0.085 * t.body.flare), rimAt(f, Z * S.L), Z * S.L * 1.03] as V3, r: [0.008, 0.012, 0.0125] as V3 }))]),
    ...[1, 2, 3].map((i) => ({ bone: `Neck${i + 1}`, and: `Neck${i}`, at: [0, ...neck[i]] as V3, r: [0.05 * f.nw, 0.036 * f.nw, 0.046 * f.nw] as V3 })),
    ...[0.0, 0.05, f.m - 0.02, f.m + 0.005].map((z, i) => ({ bone: 'Head', at: h(0, 0, z), r: [[0.05, 0.05, 0.025, 0.01][i] * f.hs * f.skull, [0.05, 0.062, 0.035, 0.02][i] * f.hs, [0.042, 0.047, 0.036, 0.03][i] * f.hs] as V3 })),
  ]);
  BUILT.set(s, f);
  s.roles = { front: ['Chest'], back: ['Loin', 'Hips'], neck: ['Neck1', 'Neck2', 'Neck3', 'Neck4'], head: 'Head', jaw: 'Jaw', tail: ['Tail1', 'Tail2', 'Tail3'], ears: [], eye: 'Eye', lid: 'Lid', wing: [] };
  return s;
}
const EYE = (t: Traits): V3 => [0.0465 * (0.35 + 0.65 * t.body.skull), 0.0255, 0.068 + 0.006 * (t.body.snout - 1)];

// ---- flesh ----------------------------------------------------------------------------------------------------------------------------------------
function flesh(k: Kit): void {
  const f = k.flesh, t = k.traits, F = formOf(t), { S, h, hs, m, skull: q, neck, fore, hind, tails } = F, b = t.body, feet = t.options.feet, shell = t.options.shell;
  f.cell = 0.0125;
  const Zs = [-0.985, -0.94, -0.84, -0.66, -0.42, -0.15, 0.12, 0.4, 0.64, 0.82, 0.93, 0.985], thin = shell === 'soft' ? 0.62 : 1, brim = 1.0 + 0.085 * b.flare;
  // (three eggs in one: their slope is even everywhere, which a tube's is not where it shuts. All of it goes with the root alone, so nothing runs out widely into what moves)
  for (const g of [1, 0, -1]) { const y = F.rim + (g + 1) * 0.25 * S.lift, low = 0.03; f.tube({ part: 'shell', bones: ['Body'], k: 0.008, cap: (S.L * 0.79) / low, keys: [-1, 1].map((e) => ({ p: [0, y + 0.01 * e * (S.lift / S.L), 0.2 * S.L * g + 0.01 * e] as V3, r: [S.W * (1 + S.taper * 0.42 * g) * (g ? 0.985 : 1.005), S.dome * (1 + (0.55 * S.apex * g) / S.L) * (g ? 0.965 : 1), low] as [number, number, number] })) }); }
  f.tube({ part: 'rim', bones: ['Body'], k: 0.01, e: 4, cap: 0.9, keys: Zs.map((Z) => ({ p: [0, rimAt(F, Z * S.L) + 0.016 * b.flare * smoothstep(-0.3, -0.95, Z), Z * S.L * brim] as V3, r: [S.W * outline(S, Z) * brim + 0.004, 0.0165 * thin, 0.0145 * thin] as [number, number, number] })) });
  // what is between the shells: it fills their middle and stands back behind their edges, so there is a hole for whatever is drawn in
  const mid = (F.belly + F.rim) / 2 + 0.006, tall = (F.rim - F.belly) / 2 + 0.012, back = -0.7, ahead = 0.64;
  f.tube({ part: 'inside', bones: ['Body'], k: 0.01, e: 3, cap: 0.5, keys: ([[back, 0.5], [-0.5, 0.72], [-0.3, 0.95], [0, 0.965], [0.24, 0.93], [0.44, 0.7], [ahead, 0.5]] as const).map(([Z, w]) => ({ p: [0, mid + (rimAt(F, Z * S.L) - F.rim) * 0.6, Z * S.L] as V3, r: [S.W * outline(S, Z) * w, tall, tall] as [number, number, number] })) });
  const low = F.belly + 0.015, sole = feet === 'flipper' ? 0.95 : 1;
  f.tube({ part: 'plastron', bones: shell === 'box' ? ['Door2', 'Body', 'Door1'] : ['Body'], k: 0.008, e: 5, cap: 0.8, keys: (shell === 'box' ? [[-0.95, 0.42], [-0.86, 0.66], [-0.5, 0.8], [-0.34, 0.86], [0.22, 0.86], [0.42, 0.8], [0.76, 0.66], [0.88, 0.42]] : [[-0.86, 0.3], [-0.78, 0.46], [-0.52, 0.58], [-0.34, 0.84], [0.22, 0.84], [0.42, 0.6], [0.66, 0.5], [0.76, 0.34]]).map(([Z, w]) => ({ p: [0, low + 0.012 * smoothstep(0.5, 0.85, Z), Z * S.L] as V3, r: [S.W * w * sole, 0.0145, 0.0145] as [number, number, number] })) });
  if (scuted(t) || shell === 'leather') f.relief((x, y, z) => height(F, t, x, y, z), 0.05);
  // the neck comes out of the hole, wrinkled, and wider at its root where the skin is rolled back
  // (it is of the trunk and no limb: a collar is measured on that)
  {
    const w = F.nw, N = neck;
    f.tube({ part: 'neck', bones: ['Neck1', 'Neck2', 'Neck3', 'Neck4', 'Head'], k: 0.006, keys: [
      { p: [0, N[1][0], N[1][1] - 0.02], r: [0.058 * w, 0.042 * w, 0.05 * w] },
      { p: [0, N[2][0], N[2][1]], r: [0.049 * w, 0.034 * w, 0.046 * w] },
      { p: [0, N[3][0], N[3][1]], r: [0.044 * w, 0.044 * w] },
      { p: h(0, 0.006, 0.0), r: [0.046 * hs * lerp(1, q, 0.6), 0.043 * hs] },
    ] });
    f.tube({ part: 'head', bones: ['Head'], k: 0.026 * hs, keys: [
      { p: h(0, 0.01, 0.0), r: [0.05 * hs * q, 0.044 * hs, 0.042 * hs] },
      { p: h(0, 0.017, 0.035), r: [0.058 * hs * q, 0.05 * hs, 0.044 * hs] },
      { p: h(0, 0.016, 0.07), r: [0.05 * hs * (0.25 + 0.75 * q), 0.044 * hs, 0.038 * hs] },
      { p: h(0, 0.01, m - 0.026), r: [0.033 * hs * (0.4 + 0.6 * q), 0.034 * hs, 0.026 * hs] },
      { p: h(0, 0.007, m - 0.007), r: [0.021 * hs, 0.023 * hs, 0.017 * hs] },
    ] });
    f.tube({ part: 'jaw', bones: ['Jaw'], k: 0.014 * hs, keys: [
      { p: h(0, -0.02, 0.022), r: [0.048 * hs * q, 0.023 * hs] },
      { p: h(0, -0.025, 0.06), r: [0.041 * hs * q, 0.019 * hs] },
      { p: h(0, -0.024, m - 0.03), r: [0.027 * hs * (0.4 + 0.6 * q), 0.014 * hs] },
      { p: h(0, -0.021, m - 0.015), r: [0.016 * hs, 0.011 * hs] },
    ] });
    if (shell === 'soft') f.tube({ part: 'head', bones: ['Head'], k: 0.012 * hs, keys: [{ p: h(0, 0.014, m - 0.02), r: 0.017 * hs }, { p: h(0, 0.02, m + 0.012), r: 0.0105 * hs }, { p: h(0, 0.026, m + 0.04), r: [0.0125 * hs, 0.0105 * hs] }] });
    f.both(() => {
      const [ex, ey, ez] = EYE(t);
      f.ball({ part: 'head', bone: 'Head', at: h(0.036 * q, 0.0, 0.02), r: [0.026 * hs, 0.028 * hs, 0.034 * hs], k: 0.02 * hs });
      f.ball({ part: 'head', bone: 'Head', at: h(ex * 0.88, ey + 0.0205, ez + 0.001), r: [0.017 * hs, 0.0095 * hs, 0.026 * hs], k: 0.012 * hs, turn: [6, 14, -16] });
      f.dig({ cut: 'socket', at: h(ex + 0.004, ey, ez + 0.002), r: 0.0185 * hs * b.eyes, k: 0.008 * hs });
    });
    f.mouth(mouthOf(t));
    // wrinkles round the neck, closer where it bends, and the fold of skin it is drawn into the shell with
    const line = [...N.slice(1), F.head], at = (v: number): [number, number, number, number] => { const i = Math.min(line.length - 2, Math.floor(v)), u = v - i, dy = line[i + 1][0] - line[i][0], dz = line[i + 1][1] - line[i][1], l = Math.hypot(dy, dz); return [lerp(line[i][0], line[i + 1][0], u), lerp(line[i][1], line[i + 1][1], u), dy / l, dz / l]; };
    const n = Math.round(5 + 3 * b.neck);
    for (let i = 0; i < n; i++) {
      const v = lerp(0.35, 2.75, (i + 0.5) / n), [y, z, dy, dz] = at(v), r = lerp(0.056, 0.046, v / 3) * w, side = i % 2 ? 1 : 0.86;
      f.crease([-1, -0.72, -0.4, 0, 0.4, 0.72, 1].map((e) => { const c = e * 2.5 * side, x = Math.sin(c) * r, u = Math.cos(c) * r, lean = 0.012 * Math.cos(c * 2 + i); return [x, y + u * dz + lean * dy, z - u * dy + lean * dz] as V3; }), 0.0065, 0.0042 * (0.1 + 0.9 * b.folds), 'neck');
    }
  }
  f.finer('z', F.head[1] - 0.01, F.head[1] + (m + 0.06) * hs, 1.45);
  f.both(() => {
    const { root: r, elbow: e, wrist: w, palm: p, tips: q1, end: z } = fore, FT = b.feet;
    f.limb('fore', 0.008, () => {
      if (feet === 'flipper') {
        f.tube({ part: 'arm', bones: ['LeftFin', 'LeftForearm', 'LeftHand'], k: 0.006, side: [0, 0, 1], keys: [{ p: r, r: [0.058, 0.03] }, { p: e, r: [0.052, 0.027] }, { p: [w[0], w[1] + 0.004, w[2]], r: [0.044 * FT, 0.02] }] });
        const at = (v: number): V3 => (v < 0.45 ? mix3(p, q1, v / 0.45) : mix3(q1, z, (v - 0.45) / 0.55));
        oar(f, { part: 'flipper', bones: ['LeftHand', 'LeftPalm', 'LeftTips'], lead: [0.75, 0, 0.66], thick: 0.0115, edge: 0.0155, at: [{ p: [w[0], w[1] - 0.001, w[2]], w: 0.043 * FT }, { p: at(0.2), w: 0.058 * FT }, { p: at(0.55), w: 0.05 * FT }, { p: at(0.85), w: 0.032 * FT }, { p: at(0.99), w: 0.016 * FT }] });
      } else if (feet === 'webbed') {
        f.tube({ part: 'arm', bones: ['LeftFin', 'LeftForearm', 'LeftHand'], k: 0.006, keys: [{ p: r, r: [0.04, 0.032] }, { p: e, r: [0.036, 0.031] }, { p: [w[0], w[1] + 0.004, w[2]], r: [0.026, 0.021] }] });
        paddle(f, 'LeftHand', 'LeftPalm', 'LeftTips', w, p, z, [[-44, 0.72], [-22, 0.92], [0, 1], [22, 0.96], [44, 0.78]], FT);
      } else {
        f.tube({ part: 'arm', bones: ['LeftFin', 'LeftForearm'], k: 0.006, side: [0, 0, 1], keys: [{ p: r, r: [0.05, 0.044] }, { p: [e[0], e[1] + 0.002, e[2]], r: [0.047, 0.042] }, { p: [w[0], w[1] + 0.012, w[2]], r: [0.042 * (0.5 + 0.5 * FT), 0.036 * (0.5 + 0.5 * FT)] }] });
        stump(f, 'LeftPalm', p, 0.042 * FT);
      }
    });
    const { root: a, elbow: c, wrist: s, palm: u, end: g } = hind;
    f.limb('hind', 0.008, () => {
      if (feet === 'pillar') {
        f.tube({ part: 'leg', bones: ['LeftStern', 'LeftShin'], k: 0.006, side: [0, 0, 1], keys: [{ p: a, r: [0.054, 0.05] }, { p: [c[0], c[1], c[2] - 0.006], r: [0.052, 0.046] }, { p: [s[0], s[1] + 0.012, s[2] + 0.004], r: [0.046 * (0.5 + 0.5 * FT), 0.041 * (0.5 + 0.5 * FT)] }] });
        stump(f, 'LeftSole', [u[0], u[1], u[2] - 0.004], 0.047 * FT);
      } else {
        const fl = feet === 'flipper';
        f.tube({ part: 'leg', bones: ['LeftStern', 'LeftShin', 'LeftFoot'], k: 0.006, keys: [{ p: a, r: fl ? 0.029 : [0.04, 0.032] }, { p: c, r: fl ? 0.027 : [0.039, 0.032] }, { p: [s[0], s[1] + 0.003, s[2]], r: fl ? [0.028, 0.02] : [0.027, 0.021] }] });
        paddle(f, 'LeftFoot', 'LeftSole', 'LeftToes', s, u, g, fl ? [[-30, 0.86], [-10, 1], [12, 1], [34, 0.8]] : [[-46, 0.78], [-23, 0.95], [0, 1], [23, 0.98], [46, 0.82]], FT);
      }
    });
  });
  const T = 0.4 + 0.6 * Math.min(1.7, b.tail);
  f.limb('tail', 0.01, () => f.tube({ part: 'tail', bones: ['Tail1', 'Tail2', 'Tail3'], k: 0.006, keys: [{ p: [0, tails[0][0], tails[0][1] + 0.03], r: 0.028 * T }, { p: [0, ...tails[0]], r: 0.024 * T }, { p: [0, ...tails[1]], r: 0.0165 * T }, { p: [0, ...tails[2]], r: 0.0115 * T }, { p: [0, ...tails[3]], r: 0.0045 + 0.001 * T }] }));
}
const mix3 = (a: V3, b: V3, v: number): V3 => [lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v)];
type Body = Kit['flesh'];
/** The round foot of an elephant, a size smaller. */
function stump(f: Body, bone: string, p: V3, r: number): void {
  f.tube({ part: 'foot', bones: [bone], k: 0.02, side: [1, 0, 0], cap: 0.22, keys: [{ p: [p[0], 0.05, p[2] - 0.003], r: [r * 0.92, r * 0.94] }, { p: [p[0], 0.008, p[2]], r: [r, r * 1.04] }] });
}
/** Toes with skin between them: [how far each is turned out of the middle, how long it is]. */
const fanned = (p: V3, z: V3, toes: [number, number][]): V3[] => { const dx = z[0] - p[0], dz = z[2] - p[2], L = Math.hypot(dx, dz), a = Math.atan2(dx, dz); return toes.map(([d, l]) => { const c = a + d * DEG; return [p[0] + Math.sin(c) * L * l, z[1], p[2] + Math.cos(c) * L * l]; }); };
const paddle = (f: Body, a: string, b: string, c: string, w: V3, p: V3, z: V3, toes: [number, number][], size: number): void => web(f, { part: 'foot', bones: [a, b, c], root: w, ends: fanned(p, z, toes), r: 0.0125 * (0.6 + 0.4 * size), thick: 0.0105, notch: 0.2 });
function mouthOf(t: Traits) {
  const { h, hs, m } = formOf(t);
  return { corner: h(0, -0.012, 0.043), tip: h(0, -0.0145, m + 0.012), open: 7, gap: 0.0045 * hs, sag: 0.0035 * hs };
}

/** How much of a place is lip, 0 to 1: a dark line on both sides of the slit. */
function lips(p: Spot, t: Traits): number {
  const { hs } = formOf(t), m = mouthOf(t), dy = m.tip[1] - m.corner[1], dz = m.tip[2] - m.corner[2], l = Math.hypot(dy, dz), y = p.y - m.corner[1], z = p.z - m.corner[2], f = (y * dy + z * dz) / l, u = clamp(f / (l * 1.6), 0, 1), n = Math.abs((y * dz - z * dy) / l - m.sag * 4 * u * (1 - u)), d = f < 0 ? Math.hypot(f * 0.6, n) - m.gap / 2 : n - m.gap / 2 - f * Math.tan((m.open * DEG) / 2);
  return 1 - smoothstep(0.0025 * hs, 0.0045 * hs, d);
}

// ---- how it is painted ------------------------------------------------------------------------------------------------------------------------------
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const F = formOf(t), { h, hs, m, S } = F, pat = t.pattern, n = cloud(p.x, p.y, p.z, 0.06, t.seed) - 0.5, top = p.part === 'shell' || p.part === 'rim' || (p.part === 'inside' && p.y > F.rim - 0.012);
  if (p.part === 'inside') {
    // the bridge from the one shell to the other, and before and behind it the dark of the hole
    const Z = Math.abs(p.z / S.L);
    p.set(c.belly).mix(c.seam, 0.7 * (1 - edge(Math.min(Math.abs(p.y - (F.rim + F.belly) / 2), Math.abs(p.z)), 0.003, 0.003))).mix(c.skin, edge(Z, 0.36, 0.05)).tone(lerp(1, 0.5, edge(Z, 0.42, 0.14)));
    return;
  }
  if (p.part === 'plastron') {
    // six pairs of plates, a seam down the middle; a dark cloud on each
    const Z = p.z / S.L, at = [-0.62, -0.36, -0.05, 0.27, 0.52], i = at.filter((v) => Z > v).length, a = i ? at[i - 1] : -0.9, b = i < 5 ? at[i] : 0.86, e = Math.min(Math.abs(p.x), ...at.map((v) => Math.abs(Z - v - 0.1 * Math.abs(p.x) / S.W) * S.L));
    p.set(c.belly).mix(c.mark, 0.85 * (1 - edge(Math.hypot((Math.abs(p.x) / S.W - 0.36) / 0.24, ((Z - (a + b) / 2) / (b - a)) * 2.2) + 1.2 * n, 0.72, 0.18)));
    if (scuted(t)) { const g = 1 - clamp(e / 0.05, 0, 1), v = g * 4 + 0.5 * n; p.mix(c.seam, 0.22 * (1 - edge(Math.abs(v - Math.floor(v) - 0.5), 0.12, 0.1))); }
    p.mix(c.seam, 0.8 * (1 - edge(e, 0.0028, 0.003)));
    if (p.y > F.belly + 0.02) p.tone(0.9);
    return;
  }
  if (top) return shellPaint(p, c, t, F, n);
  const head = p.part === 'head' || p.part === 'jaw', foot = p.part === 'foot' || p.part === 'flipper', limb_ = foot || p.part === 'arm' || p.part === 'leg', skin = t.options.skin;
  const low = p.part === 'jaw' ? 1 : head ? edge(-(p.y - h(0, -0.012, 0)[1]), 0, 0.012) : p.part === 'neck' || p.part === 'tail' ? 1 - edge(p.ny + 0.6 * n, -0.25, 0.3) : limb_ ? 1 - edge(p.ny + 0.4 * n, -0.45, 0.3) : 0;
  p.set(c.skin).mix(c.throat, 0.9 * low);
  // scales: big ones like roof tiles on the forearms, small ones everywhere else, plates on the head
  if (skin !== 'smooth') {
    const big = p.part === 'arm' || p.part === 'flipper' || p.part === 'leg', s = head ? 0.03 * hs : big ? 0.03 : 0.0175, q = cells(p.x * 0.9, p.y, p.z, s, t.seed + 1, 0.62), line = 1 - edge(q.d2 - q.d, 0.1, 0.1), id = q.id, show = head ? (p.part === 'jaw' || p.y < h(0, 0.012, 0)[1] ? 0.45 : 1) : 1;
    p.mix(c.scale, show * (0.16 + 0.3 * (id > 0.55 ? 1 : 0)) * (1 - 0.6 * low));
    p.mix(c.seam, show * 0.5 * line * (1 - 0.35 * low));
    if (skin === 'mosaic') p.mix(c.scale, 0.75 * (1 - low)).mix(c.stripe, Math.max(0.25, show) * (1 - edge(q.d2 - q.d, 0.17, 0.07)));
  } else p.mix(c.scale, 0.5 * edge(cloud(p.x, p.y, p.z, 0.035, t.seed + 6), 0.56, 0.06) * (1 - low));
  if (skin === 'striped' && (head || p.part === 'neck' || limb_ || p.part === 'tail')) {
    // yellow lines that run from the nose over the cheeks and all down the neck, and along the legs
    const v = head ? (p.y - h(0, 0, 0)[1]) / (0.0165 * hs) + 0.25 * Math.sin((p.z - F.head[1]) / (0.03 * hs)) : p.part === 'neck' ? p.round / 27 : (p.round + 180) / 40, f = Math.abs(v - Math.floor(v) - 0.5) * 2;
    p.set(c.skin).mix(c.throat, 0.5 * low).mix(c.stripe, 1 - edge(f + 0.5 * n, 0.4, 0.14));
    if (head && p.part === 'head') { const [ex, ey, ez] = h(...EYE(t)), a = Math.hypot((Math.abs(p.x) - ex) * 0.4, (p.y - ey - 0.1 * (p.z - ez)) * 1.25, 0), back = clamp((ez - p.z) / (0.06 * hs), -1, 1); if (back > -0.1 && p.y > ey - 0.03 * hs) p.mix(c.flash, (1 - edge(a, 0.013 * hs * (0.7 + 0.5 * back), 0.004)) * edge(Math.abs(p.x), 0.03 * hs * F.skull, 0.01)); }
  }
  // the folds of the neck, each a dark line that is broken off here and there
  if (p.part === 'neck' && t.body.folds > 0.3) { const v = Math.hypot(p.y - F.neck[1][0], p.z - F.neck[1][1]) / 0.0205 + 0.5 * Math.sin((p.round * DEG) * 2) + 0.9 * n, f = Math.abs(v - Math.floor(v) - 0.5), w = 0.11 * Math.min(1.6, t.body.folds) * smoothstep(0.35, 0.6, cloud(p.x, p.y, p.z, 0.04, t.seed + 9) + 0.12 * t.body.folds); p.mix(c.seam, 0.6 * (1 - edge(f, w, 0.05)) * (w > 0.01 ? 1 : 0)); }
  if (skin === 'spotted' && !head) { const q = cells(p.x, p.y, p.z, 0.045, t.seed + 3, 0.8); p.mix(c.flash, (1 - edge(q.d, 0.24 + 0.14 * q.id, 0.08)) * (1 - 0.7 * low)); }
  if (skin === 'spotted' && head) { const q = cells(p.x, p.y, p.z, 0.028 * hs, t.seed + 3, 0.8); p.mix(c.flash, (1 - edge(q.d, 0.3, 0.08)) * (p.part === 'jaw' ? 0.6 : 0.9)); }
  if (skin === 'speckled') { const q = cells(p.x, p.y, p.z, 0.02, t.seed + 5, 0.9); p.mix(c.stripe, (1 - edge(q.d, 0.13 + 0.16 * q.id, 0.06)) * 0.9); }
  if (p.part === 'flipper') {
    // the leading edge is a row of plates; the rest pale at its edges
    p.mix(c.throat, 0.35 * edge(noise(p.x, p.y, p.z, 0.05, 3), 0.55, 0.2));
  }
  if (head) {
    // the horn of the jaws: a clean edge from the corner of the mouth up to the nose
    const z = (p.z - F.head[1]) / hs, y = (p.y - F.head[0]) / hs, d = z - (m - 0.044 + 0.5 * Math.max(0, y - 0.006) + (y < -0.012 ? 0.004 : 0));
    p.mix(c.beak, edge(d + 0.02 * n, 0, 0.006) * (y < 0.03 ? 1 : 0)).mix(c.seam, 0.5 * (1 - edge(Math.abs(d + 0.02 * n), 0.0016, 0.002)) * (y < 0.03 ? 1 : 0));
    if (z > 0.03) p.mix(c.mouth, 0.9 * lips(p, t));
  }
  if (p.cut === 'socket') p.tone(0.5);
  if (p.on === 'lid') p.set(c.skin).mix(c.scale, 0.45);
}
/** The back: horn that has grown a ring a year round the first small plate, and what is drawn on it. */
function shellPaint(p: Spot, c: Record<string, RGB>, t: Traits, F: Form, n: number): void {
  const pat = t.pattern, { S } = F, H = horn(F, p.x, p.y, p.z), under = p.y < rimAt(F, p.z) - 0.004 && p.ny < -0.1, rim = H.kind === 2, a = H.a + H.id * 1.7, id = noise(H.id * 3.1, 0.5, 0.5, 1, t.seed + 2);
  p.set(rim ? c.rim : c.shell);
  if (under) { p.set(c.belly).tone(0.8); if (scuted(t)) p.mix(c.seam, 0.7 * (1 - edge(H.e, 0.003, 0.003))); return; }
  if (!scuted(t)) {
    if (pat === 'leather') {
      const q = cells(p.x, p.y, p.z, 0.026, t.seed + 5, 0.9), k = keels(F, t, H, p.z);
      p.mix(c.seam, 0.35 * edge(noise(p.x, p.y, p.z, 0.05, 2), 0.5, 0.3)).mix(c.streak, (1 - edge(q.d, 0.1 + 0.16 * q.id, 0.06)) * 0.9).mix(c.areola, 0.5 * edge(k, 0.62, 0.2) * (rim ? 0 : 1));
    } else {
      const q = cells(p.x + 0.3 * n * 0.05, p.y, p.z, 0.06, t.seed + 4, 0.85), r = 0.2 + 0.12 * q.id;
      p.mix(c.streak, (1 - edge(Math.abs(q.d - r), 0.05, 0.04)) * (H.out < 0.93 ? 0.9 : 0)).mix(c.streak, 0.35 * (1 - edge(q.d, r, 0.04)) * (H.out < 0.93 ? 1 : 0));
      p.mix(c.rim, edge(H.out, 0.95, 0.012)).mix(c.seam, 0.8 * (1 - edge(Math.abs(H.out - 0.95), 0.012, 0.008)));
      p.mix(c.seam, 0.25 * edge(cloud(p.x, p.y, p.z, 0.05, 8), 0.58, 0.08));
    }
    return;
  }
  const g = clamp(H.g + 0.09 * n, 0, 1), first = 0.27;
  if (pat === 'rings' || pat === 'plain' || pat === 'mud') {
    if (pat === 'rings') p.mix(c.seam, 0.72 * edge(g + 0.06 * Math.sin(a * 3), 0.74, 0.12)).mix(c.areola, 0.85 * (1 - edge(g, first, 0.05)) * (rim ? 0.7 : 1));
    if (pat === 'mud') p.mix(c.streak, 0.85 * edge(cloud(p.x, p.y, p.z, 0.07, t.seed + 3) + 0.18 * (g - 0.5), 0.55, 0.05)).mix(c.seam, 0.4 * edge(cloud(p.x, p.y, p.z, 0.04, t.seed + 8), 0.6, 0.05));
    if (pat === 'plain') p.mix(c.areola, 0.35 * (1 - edge(g, 0.4, 0.3)));
  }
  // rays: from the first plate out to the seams, wider as they go; wild ones wander and fork
  const rays = (k: number, fill: number, wild: number, seed: number): number => { const w = noise(Math.cos(a) * 2, Math.sin(a) * 2, H.id, 0.9, seed) - 0.5, v = ((a + wild * (w + 1.1 * n)) / TAU) * k, f = Math.abs(v - Math.floor(v) - 0.5) * 2; return 1 - edge(f, fill, 0.1); };
  if (pat === 'star') {
    const k = rim ? 6 : 9;
    p.mix(c.streak, rays(k, 0.3 + 0.1 * id, 0.35, 3) * edge(g, first - 0.05, 0.04)).mix(c.areola, 1 - edge(g, first, 0.04));
  }
  if (pat === 'marbled') p.mix(c.streak, 0.95 * rays(rim ? 4 : 7, 0.42 - 0.16 * g, 1.7, 5) * edge(g, 0.12, 0.08) * edge(noise(p.x, p.y, p.z, 0.022, t.seed + 5), 0.33, 0.08)).mix(c.areola, 0.9 * (1 - edge(g, 0.17, 0.06)));
  if (pat === 'sun') p.mix(c.streak, 0.85 * rays(rim ? 5 : 11, 0.34 + 0.22 * g, 1.1, 7) * edge(g, 0.1, 0.1)).mix(c.areola, 0.6 * (1 - edge(g, 0.3, 0.25)));
  if (pat === 'map') {
    // fine lines like the shores on a map, and a red bar with a ring on every plate of the rim
    const v = noise(p.x, p.y, p.z, 0.075, t.seed + 1) * 5 + g * 1.6, f = Math.abs(v - Math.floor(v) - 0.5) * 2;
    if (!rim) p.mix(c.streak, 0.8 * (1 - edge(f, 0.13, 0.09)) * edge(H.e, 0.009, 0.006)).mix(c.areola, 0.75 * (1 - edge(Math.abs(H.e - 0.0065), 0.002, 0.003)));
    else { const q = Math.abs(H.dx) * 2; p.mix(c.flash, 1 - edge(Math.abs(q - 0.5), 0.13, 0.06)).mix(c.areola, 0.9 * (1 - edge(q, 0.13, 0.06))); }
  }
  // the rings of growth
  if (scuted(t) && g > first - 0.02) { const k = 5, v = ((g - first) / (1 - first)) * k + 0.25 * n, f = v - Math.floor(v); p.mix(c.seam, (pat === 'map' || pat === 'mud' ? 0.16 : 0.32) * (1 - edge(Math.min(f, 1 - f), 0.1, 0.12))); }
  p.mix(c.seam, 0.92 * (1 - edge(H.e, 0.003, 0.0026)));
  if (rim && H.out > 1.03) p.tone(0.94);
  if (S.dome > 0.05) p.tone(1 + 0.05 * (p.ny - 0.5));
}

// ---- eyes, claws ------------------------------------------------------------------------------------------------------------------------------------
function parts(k: Kit): void {
  const t = k.traits, F = formOf(t), { h, hs, m, fore, hind, S } = F, b = t.body, feet = t.options.feet, soft = t.options.shell === 'soft', FT = b.feet;
  k.eye({ at: h(...EYE(t)), r: 0.0195 * hs * b.eyes, dir: [0.86, 0.16, 0.62], iris: 0.86, pupil: 0.6, lid: 16, slant: t.options.shell === 'keeled' ? -10 : 8, glint: 0.28, rim: 0.2 });
  k.sides((g, side) => {
    const n = soft ? h(g * 0.0052, 0.027, m + 0.051) : h(g * 0.0085, 0.0145, m + 0.0095);
    k.bead('nostril', n, [0.0034 * hs, 0.0036 * hs, 0.0026 * hs], k.on('Head'), { rows: 5, cols: 8 });
    const nail = (bone: string, p: Vector3, d: Vector3, l: number, r: number, drop = 0.35) => k.spike('claw', [p.clone().addScaledVector(d, -l * 0.4), p.clone().addScaledVector(d, l * 0.45).add(new Vector3(0, l * 0.06, 0)), p.clone().addScaledVector(d, l).add(new Vector3(0, -l * drop, 0))], r, k.on(side + bone), { steps: 4, cols: 7, tip: 0.18 });
    if (feet === 'pillar') {
      for (const [bone, q, r, n_] of [['Palm', fore.palm, 0.042 * FT, 5], ['Sole', hind.palm, 0.047 * FT, 4]] as const) for (let i = 0; i < n_; i++) { const a = (i / (n_ - 1) - 0.5) * 2.1 + 0.12 * 1, d = new Vector3(Math.sin(a) * g, 0, Math.cos(a)), p = new Vector3(q[0] * g, 0.0115, q[2]).addScaledVector(d, r * 0.96); nail(bone, p, d, 0.024 * FT, 0.0095 * FT, 0.2); }
    } else if (feet === 'webbed') {
      for (const [bone, p, e, toes, long] of [['Tips', fore.palm, fore.end, [[-44, 0.72], [-22, 0.92], [0, 1], [22, 0.96], [44, 0.78]], 0.03], ['Toes', hind.palm, hind.end, [[-46, 0.78], [-23, 0.95], [0, 1], [23, 0.98]], 0.024]] as [string, V3, V3, [number, number][], number][])
        for (const q of fanned(p, e, toes)) { const a = new Vector3(q[0] * g, q[1] + 0.002, q[2]), d = new Vector3(q[0] - p[0], 0, q[2] - p[2]).normalize(); d.x *= g; nail(bone, a, d, long * (0.6 + 0.4 * FT), 0.0062, 0.3); }
    } else if (t.options.shell !== 'leather') {
      const p = mix3(fore.palm, fore.tips, 0.5), d = new Vector3(0.75 * g, 0, 0.66);
      nail('Palm', new Vector3(p[0] * g, p[1], p[2]).addScaledVector(d, 0.056 * FT), d, 0.022, 0.0075);
    }
  });
  // the horn of the upper jaw is hooked over the lower
  if (b.beak > 0.05) { const B = b.beak; k.spike('beak', [h(0, 0.003, m - 0.001), h(0, -0.006 - 0.003 * B, m + 0.0075 + 0.002 * B), h(0, -0.0135 - 0.0145 * B, m + 0.0045 + 0.001 * B)], (0.0105 + 0.0015 * B) * hs, k.on('Head'), { tip: 0.2, cols: 10, steps: 7 }); }
  k.cord('tongue', [h(0, -0.023, 0.045), h(0, -0.022, m - 0.06), h(0, -0.021, m - 0.036)], [0.0055 * hs, 0.017 * hs], k.chain(['Jaw', 'Tongue']));
  // a saw of plates down a snapper's tail
  if (b.spikes > 0.05) for (let i = 0; i < 9; i++) { const v = (i + 0.5) / 9 * 2.8, j = Math.min(2, Math.floor(v)), q = k.flesh.hit([0, lerp(F.tails[j][0], F.tails[j + 1][0], v - j), lerp(F.tails[j][1], F.tails[j + 1][1], v - j)], [0, 1, 0]); if (!q || q.z > -S.L * 0.98) continue; const r = 0.016 * b.spikes * (1 - 0.6 * i / 9); k.spike('spine', [q.clone().add(new Vector3(0, -0.004, 0.004)), q.clone().add(new Vector3(0, r * 0.8, -0.004)), q.clone().add(new Vector3(0, r * 1.5, -r * 1.1))], r * 0.62, k.chain(['Tail1', 'Tail2', 'Tail3']), { steps: 4, cols: 7, flat: 0.55 }); }
  const top = k.flesh.hit(h(0, 0.02, 0.03), [0, 1, 0]);
  if (top) k.anchor('hat', { bone: 'Head', at: top, up: [0, 1, 0], r: 0.058 * hs * lerp(1, F.skull, 0.7) });
  k.anchor('mouth', { bone: 'Head', at: h(0, -0.014, m - 0.004), r: 0.02 * hs });
  k.anchor('nose', { bone: 'Head', at: h(0, 0.012, m + 0.014), up: [0, 0.35, 1], ahead: [0, 0, 1], r: 0.02 * hs });
  // (a collar goes round the neck where that comes up out of the shell, not where it lies in the hole)
  const [n2, n3] = [F.neck[2], F.neck[3]], d = new Vector3(0, n3[0] - n2[0], n3[1] - n2[1]).normalize(), q = k.ring([0, lerp(n2[0], n3[0], 0.62), lerp(n2[1], n3[1], 0.62)], d, 12), c = q.reduce((a, e) => a.add(e.p), new Vector3()).multiplyScalar(1 / 12);
  k.anchor('neck', { bone: 'Neck3', at: c, up: [0, d.z, -d.y], ahead: d, r: q.reduce((a, e) => a + e.p.distanceTo(c), 0) / 12 });
  k.anchor('saddle', { bone: 'Body', at: k.flesh.hit([0, F.rim, S.apex], [0, 1, 0], 2, true) ?? [0, F.rim + S.dome, S.apex], r: S.W });
}

// ---- how it moves -----------------------------------------------------------------------------------------------------------------------------------
type A = ClipContext;
const BUILT = new WeakMap<Skel, Form>();
const formOn = (p: APose): Form => BUILT.get(p.skel)!;
const swims = (a: A): boolean => a.options.feet === 'flipper', webs = (a: A): boolean => a.options.feet === 'webbed';
/** What can be drawn in, and how far: a sea turtle and a leatherback only duck, and a snapper has more head than house. */
const deep = (a: A): number => (swims(a) ? 0.3 : clamp(2.15 - 0.92 * a.body.head * a.body.skull, 0.35, 1));
const SIDES = [['L', 1], ['R', -1]] as const;
/** The joint of the head brought to a place of its own (the animal's units, in the shell's space), each piece of the neck bent as little as does it. `bow` folds it up into the dome first, for what is drawn in. The head stays level. */
function crane(p: APose, y: number, z: number, bow = 0): void {
  const s = p.skel, J = ['Neck1', 'Neck2', 'Neck3', 'Neck4', 'Head'].map((n) => s.at[s.index[n]]), d = J.slice(1).map((q, i) => [q.y - J[i].y, q.z - J[i].z]), a = [1.15 * bow, 0.55 * bow, -0.8 * bow, -0.35 * bow], w = [0.3, 0.9, 1, 1], all = d.reduce((v, [i, k]) => v + Math.hypot(i, k), 0);
  let gy = y - J[0].y, gz = z - J[0].z;
  const far = Math.hypot(gy, gz) / (0.975 * all);
  if (far > 1) (gy /= far), (gz /= far);
  for (let it = 0; it < 26; it++) {
    const D = d.map(([dy, dz], i) => { const c = Math.cos(a[i]), n = Math.sin(a[i]); return [dy * c + dz * n, dz * c - dy * n]; });
    let ey = gy, ez = gz, yy = 1e-5, yz = 0, zz = 1e-5;
    D.forEach(([dy, dz], i) => { ey -= dy; ez -= dz; yy += w[i] * dz * dz; yz -= w[i] * dz * dy; zz += w[i] * dy * dy; });
    if (ey * ey + ez * ez < 1e-8) break;
    const det = yy * zz - yz * yz + 1e-12, u = (ey * zz - ez * yz) / det, v = (ez * yy - ey * yz) / det;
    D.forEach(([dy, dz], i) => (a[i] += clamp(w[i] * (dz * u - dy * v), -0.3, 0.3)));
  }
  let was = 0;
  a.forEach((v, i) => { p.turn(`Neck${i + 1}`, -(v - was) / DEG); was = v; });
  p.turn('Head', was / DEG);
}
/** The head on its way into the shell: 0 as it stands, 1 all the way in, under 0 out further than it stands. */
function drawn(p: APose, a: A, k: number, o: { up?: number; out?: number } = {}): void {
  const f = formOn(p), [y0, z0] = f.head, y2 = (f.rim + f.belly) / 2 + 0.014, z2 = f.S.L * (a.options.shell === 'box' ? 0.62 : 0.9) - f.m * f.hs, y1 = lerp(y2, y0, 0.25), z1 = f.S.L + 0.07, v = clamp(k * (k > 0 ? deep(a) : 1), -1, 1), out = Math.max(0, -v), u = Math.max(0, v), n = Math.hypot(y0 - f.neck[1][0], z0 - f.neck[1][1]);
  const q = (A0: number, B: number, C: number) => (1 - u) * (1 - u) * A0 + 2 * u * (1 - u) * B + u * u * C;
  crane(p, q(y0, y1, y2) + ((o.up ?? 0) * (1 - u) + out * 0.3) * n, q(z0, z1, z2) + ((o.out ?? 0) * (1 - u) + out * 0.35) * n, u * (1 + 0.5 * Math.max(0, a.body.neck - 1)));
}
/** The limbs folded into the shell, `k` of the way: the forearms like two doors before the head, the soles of the hind feet shut the other end. */
function shut(p: APose, a: A, k: number, ids = 'FLFRHLHR'): void {
  if (k <= 0) return;
  for (const [c] of SIDES) {
    if (ids.includes('F' + c)) {
      if (swims(a)) aim(p, 'F', c, { arm: [0.72, -0.12, -0.55], blade: [0.12, -0.12, -1], face: [0.65, 1, 0] }, k);
      else fold(p, 'F', c, a.options.shell === 'box' ? { upper: [-0.55, 0.12, 0.35], lower: [0.5, -0.1, -0.85], blade: [0, -0.2, 1], face: [0, 1, 0.2] } : webs(a) ? { upper: [0.15, 0, 1], lower: [-0.55, -0.12, -0.8], blade: [-0.75, -0.05, 0.6], face: [0, 1, 0.3] } : { upper: [0.18, -0.05, 0.98], lower: [-0.97, -0.22, 0.02], blade: [0.1, -0.25, 1], face: [1, 0.3, 0] }, k);
    }
    if (ids.includes('H' + c)) {
      if (swims(a)) aim(p, 'H', c, { arm: [0.35, -0.08, -1], blade: [-0.1, -0.05, -1], face: [0.2, 1, 0] }, k);
      else fold(p, 'H', c, a.options.shell === 'box' ? { upper: [-0.5, 0.1, 0.6], lower: [0.3, -0.1, 0.8], blade: [0, -0.2, 1], face: [0, 1, 0.2] } : webs(a) ? { upper: [0.12, 0.02, 1], lower: [0.1, -0.05, -1], blade: [-0.35, 0.05, -0.95], face: [0.1, 1, 0] } : { upper: [0.2, 0.02, 1], lower: [0.02, -0.03, -1], blade: [0, 1, -0.12], face: [0, 0.1, 1] }, k);
    }
  }
  p.tail({ left: 55 * k, sweep: 40 * k });
}
/** All of it drawn in: the plates drop on the ground, and on a box turtle the doors shut. */
function inside(p: APose, a: A, k: number, legs = k): void {
  down(p, a, legs);
  drawn(p, a, k);
  shut(p, a, legs);
  if (p.skel.has('Door1')) {
    // (what is behind a shut door may be smaller than it is)
    const d = smoothstep(0.72, 1, Math.min(k, legs)), s = 1 - 0.5 * d;
    p.turn('Door1', -19 * d).turn('Door2', 17 * d);
    for (const b of ['Chest', 'Hips']) p.scales.set(b, [s, s, s]);
  }
}
/** On its belly plate, `k` of the way. */
function down(p: APose, a: A, k: number): void { p.lie = Math.max(p.lie, swims(a) ? 1 : k); }
/** Standing as it does: a sea turtle lies on its plate. Breath moves the head a little out and in. */
function stands(p: APose, a: A, at = 0, much = 1): void {
  if (swims(a)) p.lie = 1;
  p.neck({ up: 1.6 * much * wave(at) });
  p.both('Fin', 0, 1.2 * much * wave(at));
}
const STEPS = { HL: 0, FR: 0.07, HR: 0.5, FL: 0.57 }, ROWS = { FL: 0, FR: 0, HL: 0.06, HR: 0.06 };
const gait = (a: A, name: string): Gait => { const g = a.gaits[name]; return swims(a) && g.beats.FR === STEPS.FR ? { ...g, beats: ROWS, lift: [2.2, 0.5] } : g; };
const together = (g: Gait): boolean => Math.abs((g.beats.FL ?? 0) - (g.beats.FR ?? 0)) < 0.2;
/** The shell over the walking legs: it sways, turns a little with every step and drops on to each foot; the head stays where it was. */
function trudge(p: APose, a: A, u: number, much: number): void {
  const U = unit(a), s = wave(u + 0.04), c = Math.cos(TAU * u), l = a.body.legs;
  p.roll -= 4.4 * much * s;
  p.x += 0.011 * much * s * U;
  p.y += (0.004 * much * wave(u * 2 + 0.1) - 0.004) * U * l;
  p.z += 0.007 * much * wave(u * 2 - 0.12) * U;
  p.turn('Body', 1.2 * much * wave(u * 2 + 0.2), 5 * much * c);
  p.neck({ left: -5 * much * wave(u + 0.3) });
  p.tail({ left: 12 * much * wave(u + 0.1) });
}
/** A sea turtle ashore: both arms reach out, dig in, and a hundredweight goes one step up the beach and flops down again. Little ones go hand after hand. */
function crawl(p: APose, a: A, u: number, much: number, g: Gait): void {
  p.lie = 1;
  if (together(g)) {
    const heave = hold(u, 0.06, 0.24, 0.34, 0.5) * much;
    p.up += 7 * heave;
    p.z += 0.02 * wave(u - 0.05) * much * unit(a);
    p.neck({ up: 9 * heave - 3 * hold(u, 0.45, 0.55, 0.7, 0.95) });
  } else {
    const s = wave(u + 0.02);
    p.up += 2.5 * much;
    p.roll -= 6 * much * s;
    p.turn('Body', 0, 11 * much * Math.cos(TAU * u));
    p.neck({ left: -9 * much * Math.cos(TAU * u), up: 8 });
  }
}
function goes(p: APose, a: A, name: string, u: number, much = 1, o: Parameters<typeof stride>[3] = {}): void {
  const g = gait(a, name);
  if (swims(a)) crawl(p, a, u, much, g); else trudge(p, a, u, much);
  stride(p, g, u, o);
}
/** In the water, which is y = 0: the middle of the shell so far over the surface (its own units) and nose up. */
function afloat(p: APose, a: A, y: number, up = 0): void {
  p.through = true;
  p.up += up;
  p.y += (y - p.skel.at[0].y) * unit(a);
}
/** One beat of the wings at `v`: up edge on, down and back with the flat of it, and the end of the blade a little late. */
function wing(p: APose, v: number, much = 1, side: 'L' | 'R' | '' = '', back = 0): void {
  const k = 0.5 - 0.5 * Math.cos(TAU * v), lag = wave(v), y = lerp(0.62, -0.72, lerp(0.5, k, much)), z = lerp(0.42, -0.42, lerp(0.5, k, much)) - 0.14 * lag - back;
  aim(p, 'F', side, { arm: [1, y, z], blade: [1, y + 0.42 * lag * much, z - 0.45], face: [0.45 * (k - 0.5), 1, -0.4 + 0.95 * lag * much] }, 1);
  curl(p, 'F', side, -18 * lag * much);
}
/** Hind feet that steer behind it. */
const rudder = (p: APose, left = 0, open = 0.35, up = 0): void => { for (const [c, g] of SIDES) aim(p, 'H', c, { arm: [open + 0.3 * left * g, up, -1], blade: [open * 0.8 + 0.5 * left * g, up - 0.06, -1], face: [0, 1, 0] }, 1); };
/** A leg that paddles at `v`: back with the foot spread and square to the way, forward again folded and edge on. */
function dabble(p: APose, id: 'FL' | 'FR' | 'HL' | 'HR', v: number, much = 1): void {
  const F = id[0] === 'F', c = Math.cos(TAU * v), s = wave(v), back = smoothstep(-0.3, 0.6, s), w = id[0] as 'F' | 'H';
  aim(p, w, id[1] as 'L' | 'R', { arm: F ? [1, -0.42 - 0.12 * back, 0.75 * c * much + 0.12] : [0.95, -0.4 - 0.1 * back, 0.85 * c * much - 0.55], blade: [0.7, -0.35 - 0.55 * back, (F ? 0.75 : -0.35) * (1 - back) - 0.35 * back], face: [0.1, lerp(1, 0.15, back), lerp(0.2, 1, back)], elbow: (F ? -26 : 22) * (1 - back) * much }, 1);
}
/** Swimming as its feet allow. */
function stroke(p: APose, a: A, u: number, much = 1): void {
  if (swims(a)) { wing(p, u, much); rudder(p, 0.16 * wave(u), 0.35, 0.08 * wave(u - 0.3)); p.y += 0.018 * much * wave(u - 0.2) * unit(a); p.up += 3 * much * wave(u + 0.1); return; }
  for (const [id, at] of [['FL', 0], ['HR', 0.06], ['FR', 0.5], ['HL', 0.56]] as const) dabble(p, id, u + at, much * (id[0] === 'F' ? 0.75 : 1));
  p.roll += 3.5 * much * wave(u + 0.1);
  p.turn('Body', 0, 5 * much * wave(u + 0.3));
  p.tail({ left: 14 * wave(u + 0.2) });
}
/** On its back, `roll` degrees round. The dome is what it lies on. */
function turned(p: APose, roll: number): void { p.lie = 1; p.roll += roll; }
/** What a turtle on its back does with its legs, `at` rounds, `much`. */
function flail(p: APose, a: A, at: number, much: number, k = 1): void {
  const legs = [['F', 'L', 0], ['F', 'R', 0.47], ['H', 'L', 0.58], ['H', 'R', 0.13]] as const;
  for (const [w, c, o] of legs) { const s = wave(at + o), e = Math.cos(TAU * (at + o)); aim(p, w, c, { arm: [1, 0.05 - 0.45 * e * much, (w === 'F' ? 0.35 : -0.4) + 0.7 * s * much], blade: [1, -0.1 - 0.7 * wave(at + o - 0.12) * much, (w === 'F' ? 0.5 : -0.5) + 0.5 * s * much], face: [0, 1, 0.2], elbow: swims(a) ? 0 : 16 * e * much }, k); }
  p.tail({ left: 26 * wave(at * 1.5) * much });
}
/** How far ahead the head is at a height `y` if the neck is `part` of the way stretched. */
const taut = (f: Form, y: number, part: number): number => { const [y0, z0] = f.neck[0], all = [...f.neck.slice(1), f.head].reduce((v, q, i) => v + Math.hypot(q[0] - f.neck[i][0], q[1] - f.neck[i][1]), 0); return z0 + Math.sqrt(Math.max(0, (part * all) ** 2 - (y - y0) ** 2)); };
/** The beak down at what grows there, `k` of the way, `ahead` in its own units, over the ground by `over`. */
function nibble(p: APose, a: A, k: number, ahead = 0, over = 0.012, pitch = 38): void {
  const f = formOn(p), low = swims(a) ? f.belly : 0, long = f.m * f.hs, y = low + over + Math.sin(pitch * DEG) * long + (swims(a) ? 0.032 : 0.022) * f.hs;
  // (a long neck goes out further, or it would hang through the ground)
  const z = Math.max(f.head[1] - 0.05 * f.hs, f.S.L + 0.075 * f.hs, taut(f, y, 0.9)) + ahead;
  crane(p, lerp(f.head[0], y, k), lerp(f.head[1], z, k), (swims(a) ? 0.1 : 0.55 + 0.35 * Math.max(0, a.body.neck - 1)) * k);
  p.head({ up: -pitch * k });
}
/** How it looks, in the space of the world: say it last. */
const looks = (p: APose, o: { up?: number; left?: number; tilt?: number }, k = 1): void => gaze(p, o, k);

const CLIPS: Record<string, AnimalClip | null> = {
  // (one with a house on its back does not spring at anybody, and nothing turns it over in half a second)
  ...none('Trot', 'Canter', 'Jump', 'SitDown', 'Sit', 'StandUp', 'LungeReady', 'LungeHold', 'LungeStrike', 'SpringBack', 'Dazed', 'Stagger', 'KnockedDown', 'Held', 'DieRunning'),
  Idle: clip('Stand about', 'stand', 7, true, (p, t, u, a) => {
    stands(p, a, u * 2);
    const l = keys(t, [[0, 0], [1.4, 16], [2.9, 13], [4.1, -18], [5.6, -14], [7, 0]]), sink = 0.12 * hold(t, 2.9, 3.4, 3.8, 4.3);
    drawn(p, a, sink + 0.03 * wave(u * 2));
    p.neck({ left: l });
    p.x += 0.006 * wave(u) * unit(a);
    p.roll += 0.8 * wave(u);
    // (a foot is set anew, a tail tucked away: it takes its time over both)
    if (!swims(a)) put(p, a, 'FR', { up: 0.022 * hold(t, 4.6, 4.9, 5.1, 5.4), ahead: 0.014 * hold(t, 4.7, 5.2, 6.1, 6.8) });
    else aim(p, 'F', 'R', { arm: [1, 0.06, 0.1] }, 0.35 * hold(t, 4.4, 4.9, 5.2, 5.9));
    p.tail({ left: 9 * wave(u) + 14 * hold(t, 1.8, 2, 2.2, 2.6) });
    looks(p, { left: l * 1.6, up: 2 + 2 * wave(u * 2 + 0.1), tilt: l * 0.2 });
    p.blink(blinks(t, 0.9, 3.3, 3.75, 6.2));
  }),
  LookAround: clip('Look about', 'stand', 8, true, (p, t, u, a) => {
    stands(p, a, u * 3);
    const l = keys(t, [[0, 0], [0.7, 0], [1.7, 58], [3.3, 52], [4.6, -44], [6, -62], [7.3, 0], [8, 0]]), k = hold(t, 0.4, 1.4, 6.4, 7.6);
    drawn(p, a, -0.65 * k);
    p.neck({ left: l * 0.95 });
    looks(p, { left: l * 1.5, up: 6 * k + 3 * wave(u * 3), tilt: -l * 0.14 });
    p.look(l * 0.14 * hold(t, 0.6, 0.9, 1.6, 2));
    p.blink(blinks(t, 1.1, 3.9, 4.4, 6.9));
  }),
  Alert: clip('Stop and listen', 'stand', 4, true, (p, t, u, a) => {
    stands(p, a, u * 2, 0.4);
    drawn(p, a, -0.85 + 0.03 * wave(u * 2));
    if (!swims(a)) p.up += 3, p.y += 0.008 * unit(a);
    looks(p, { up: 9, left: keys(t, [[0, 0], [1, 0], [1.25, 14], [2.4, 14], [2.65, -8], [3.6, -8], [4, 0]]), tilt: 5 * hold(t, 1.1, 1.3, 2.4, 2.6) });
    p.blink(blinks(t, 2.5));
  }),

  Walk: clip('Walk', 'move', 'walk', true, (p, _t, u, a) => {
    const g = gait(a, 'walk');
    goes(p, a, 'walk', u);
    crane(p, ...ahead(p, 0.02 + 0.03 * wave(u * 2 + 0.25), 0.1 + 0.05 * wave(u * 2 - 0.05)));
    looks(p, { up: 2 * wave(u * 2 + 0.3), left: swims(a) && together(g) ? 0 : 3 * wave(u) }, 0.92);
  }),
  Run: clip('Hurry', 'move', 'gallop', true, (p, _t, u, a) => {
    goes(p, a, 'gallop', u, 1.35);
    if (!swims(a)) p.y += (0.012 + 0.008 * wave(u * 2 + 0.05)) * unit(a), p.up += 3 + 2 * wave(u * 2);
    crane(p, ...ahead(p, 0.1 + 0.04 * wave(u * 2 + 0.2), 0.3));
    looks(p, { up: 6 + 4 * wave(u * 2 + 0.25), left: 4 * wave(u) }, 0.9);
    p.jaw(5 + 3 * wave(u * 2));
    p.tail({ up: 14 });
  }),
  WalkBack: clip('Back off', 'move', 'walk', true, (p, _t, u, a) => {
    goes(p, a, 'walk', 1 - u, 0.8, { much: 0.55 });
    drawn(p, a, 0.28 + 0.04 * wave(u * 2));
    looks(p, { up: 4, left: 5 * wave(u) }, 0.9);
  }, { speed: -0.55 }),
  TurnLeft: clip('Turn on the spot, left', 'move', 'walk', true, (p, _t, u, a) => pivot(p, a, u, 1)),
  TurnRight: clip('Turn on the spot, right', 'move', 'walk', true, (p, _t, u, a) => pivot(p, a, u, -1)),
  Sneak: clip('Creep', 'move', 'stalk', true, (p, _t, u, a) => {
    goes(p, a, 'stalk', u, 0.6);
    if (!swims(a)) p.y -= 0.02 * a.body.legs * unit(a);
    crane(p, ...ahead(p, (swims(a) ? -0.12 : -0.42) + 0.02 * wave(u * 2), 0.22 + 0.06 * wave(u * 2)), 0.6 * Math.max(0, a.body.neck - 1));
    looks(p, { up: 3, left: 6 * wave(u + 0.2) });
  }),

  LieDown: clip('Settle down', 'rest', 2, false, (p, t, _u, a) => { stands(p, a, 0, 0); rests(p, a, keys(t, [[0.1, 0], [1, 1], [1.15, 0.92], [1.35, 1]]), ramp(t, 0.8, 1.9)); }, { into: 'Lie' }),
  Lie: clip('Lie', 'rest', 7, true, (p, t, u, a) => {
    stands(p, a, u * 2);
    rests(p, a, 1, 1, 0.03 * wave(u * 2));
    const l = keys(t, [[0, 0], [1.6, 0], [2.6, 24], [4.4, 20], [5.6, 0], [7, 0]]);
    p.neck({ left: l * 0.8 });
    looks(p, { left: l * 1.4, up: 2 });
    p.tail({ left: 10 * hold(t, 5, 5.3, 5.6, 6.2) });
    p.blink(Math.max(0.25, blinks(t, 1.2, 3.4, 5.9)));
  }),
  FallAsleep: clip('Fall asleep', 'rest', 3.4, false, (p, t, _u, a) => {
    stands(p, a, 0, 0);
    rests(p, a, 1, 1);
    const nod = keys(t, [[0, 0], [1, 0.55], [1.25, 0.2], [2.4, 1], [2.6, 0.95], [3, 1]]);
    dozes(p, a, nod);
    p.blink(keys(t, [[0, 0.25], [0.9, 0.9], [1.2, 0.35], [2.1, 1]]));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep', 'rest', 5, true, (p, _t, u, a) => {
    stands(p, a, 0, 0);
    rests(p, a, 1, 1);
    dozes(p, a, 1, 0.012 * wave(u));
    p.both('Fin', 0, 1.6 * wave(u));
    p.blink(1);
  }),
  GetUp: clip('Get up', 'rest', 2, false, (p, t, _u, a) => {
    stands(p, a, 0, 0);
    const k = 1 - keys(t, [[0.4, 0], [1.1, 0.55], [1.7, 1.04], [2, 1]]);
    rests(p, a, k, 1 - ramp(t, 0, 0.7));
    // (the hind end first, then the front)
    if (!swims(a)) p.up += -7 * hold(t, 0.4, 0.9, 1, 1.6);
    p.neck({ up: 8 * hold(t, 0.2, 0.7, 1, 1.7) });
    p.blink(blinks(t, 0.5));
  }, { into: 'Idle' }),

  EatStart: clip('Head down to eat', 'eat', 1.1, false, (p, t, _u, a) => { stands(p, a, 0, 0); nibble(p, a, ramp(t, 0, 1.05)); p.up -= 3 * ramp(t, 0.2, 1) * (swims(a) ? 0 : 1); p.jaw(10 * ramp(t, 0.8, 1.1)); }, { into: 'Eat' }),
  Eat: clip('Graze', 'eat', 4.2, true, (p, t, u, a) => {
    stands(p, a, u * 2, 0.4);
    if (!swims(a)) p.up -= 3;
    // two bites with a tug at the end of each, then it chews with its head up and thinks
    const bite = (at: number) => hold(t, at, at + 0.12, at + 0.14, at + 0.45), tug = hold(t, 0.3, 0.42, 0.5, 0.75) + hold(t, 1.4, 1.52, 1.6, 1.85), up = hold(t, 2, 2.5, 3.5, 4.1), chew = up * (0.5 + 0.5 * wave(t * 2.4));
    nibble(p, a, 1 - 0.55 * up, -0.035 * tug + 0.015 * bite(0.15) + 0.015 * bite(1.25), 0.012 + 0.012 * tug, 38 + 12 * tug);
    p.neck({ left: 9 * wave(u) + 5 * tug });
    p.head({ tilt: 8 * tug });
    p.jaw(12 * (1 - hold(t, 0.22, 0.32, 0.8, 1.2) - hold(t, 1.32, 1.42, 3.7, 4.15)) * (1 - up) + 9 * chew);
    if (!swims(a)) put(p, a, 'FL', { ahead: 0.02, out: 0.004 });
    p.blink(blinks(t, 2.4, 3.3));
  }),
  EatEnd: clip('Head up again', 'eat', 1.1, false, (p, t, _u, a) => { stands(p, a, 0, 0); const k = 1 - ramp(t, 0.1, 1.1); nibble(p, a, k); p.up -= 3 * k * (swims(a) ? 0 : 1); p.jaw(7 * Math.max(0, wave(t * 2.4)) * (1 - ramp(t, 0.8, 1.05))); }, { into: 'Idle' }),
  Drink: clip('Drink', 'eat', 3.6, true, (p, t, u, a) => {
    // (the whole beak under, and the throat pumps)
    const s = wave(t * 1.6667);
    stands(p, a, 0, 0);
    if (!swims(a)) p.up -= 4;
    nibble(p, a, 1, 0.012, 0.018 + 0.003 * wave(u), 26);
    p.neck({ up: 2.2 * s });
    p.jaw(3 + 3 * s);
    p.blink(0.35 + 0.3 * wave(u));
  }),
  Sniff: clip('Nose about', 'eat', 3.6, true, (p, t, u, a) => {
    stands(p, a, u * 2, 0.3);
    nibble(p, a, 1, 0.03 + 0.02 * wave(u * 2), 0.02 + 0.008 * wave(t * 3.3333), 24);
    p.neck({ left: 21 * wave(u) });
    p.head({ left: 10 * wave(u + 0.06), tilt: 6 * wave(u + 0.1) });
    p.jaw(2 + 2 * wave(t * 1.6667));
    p.blink(blinks(t, 1.9));
  }),
  Call: clip('Call', 'voice', 2.2, false, (p, t, _u, a) => {
    stands(p, a, 0, 0);
    if (a.body.spikes > 0.5) {
      // a snapper only hisses, all its breath in one
      const k = hold(t, 0.15, 0.6, 1.6, 2.1);
      drawn(p, a, 0.35 * k - 0.05 * hold(t, 0.6, 0.7, 1.5, 1.7));
      if (!swims(a)) p.up += 6 * k, p.y += 0.012 * k * unit(a);
      p.neck({ left: 1.2 * wave(t * 9) * hold(t, 0.5, 0.7, 1.5, 1.7) });
      looks(p, { up: 16 * k }, k);
      p.jaw(34 * hold(t, 0.3, 0.6, 1.5, 1.9));
      return;
    }
    // the others: the neck far out, and three hoarse calls that shake the shell
    const k = hold(t, 0, 0.42, 1.75, 2.2), cry = hold(t, 0.4, 0.5, 0.62, 0.8) + hold(t, 0.86, 0.96, 1.06, 1.22) + 1.15 * hold(t, 1.28, 1.4, 1.6, 1.85);
    drawn(p, a, -0.75 * k - 0.16 * cry);
    p.z += 0.012 * cry * unit(a);
    p.neck({ up: 5 * cry });
    looks(p, { up: 22 * k + 8 * cry }, k);
    p.jaw(25 * cry);
    p.blink(0.75 * hold(t, 0.4, 0.6, 1.6, 1.9));
    p.tail({ up: 10 * cry });
  }, { marks: { call: 0.45 } }),
  Yawn: clip('Yawn', 'voice', 3.2, false, (p, t, _u, a) => {
    stands(p, a, 0, 0);
    const k = hold(t, 0.2, 1.2, 1.9, 2.8), w = hold(t, 0.5, 1.3, 1.8, 2.4);
    drawn(p, a, -0.45 * k + 0.12 * hold(t, 0, 0.3, 0.4, 0.9));
    looks(p, { up: 24 * k, tilt: 7 * hold(t, 1.2, 1.7, 2, 2.6) }, k);
    p.jaw(36 * w + 6 * hold(t, 2.5, 2.6, 2.65, 2.8));
    p.blink(Math.max(w, blinks(t, 2.75)));
  }),
  Happy: clip('Dance with joy', 'feel', 2, true, (p, t, u, a) => {
    const s = wave(u), c = Math.cos(TAU * u);
    stands(p, a, 0, 0);
    p.roll += 6 * s;
    if (swims(a)) for (const [side, g] of SIDES) aim(p, 'F', side, { arm: [1, 0.35 + 0.35 * wave(u * 2 + (g > 0 ? 0 : 0.1)), 0.1], blade: [1, 0.8 + 0.5 * wave(u * 2 - 0.12), -0.2], face: [-0.4, 1, 0] }, 0.85);
    else {
      p.y += (0.006 + 0.01 * Math.abs(s)) * unit(a);
      for (const [id, g] of [['FL', 1], ['HL', 1], ['FR', -1], ['HR', -1]] as const) put(p, a, id, { up: 0.034 * Math.max(0, g * wave(u + (id[0] === 'H' ? -0.03 : 0.03))) ** 1.5 });
      p.turn('Body', 0, 4 * c);
    }
    drawn(p, a, -0.4 - 0.12 * wave(u * 2));
    p.neck({ left: -13 * s });
    looks(p, { up: 14 + 5 * wave(u * 2 + 0.1), left: -10 * s, tilt: -10 * s });
    p.tail({ up: 12, left: 24 * wave(u * 2) });
    p.jaw(5 + 3 * wave(u * 2));
    p.blink(0.3 + 0.6 * hold(t, 0.6, 0.75, 1.2, 1.4));
  }),
  Scared: clip('Duck', 'feel', 3, true, (p, t, u, a) => {
    // in to the eyes, and a look out now and then to see whether it is over
    const peep = hold(t, 1.2, 1.7, 2.1, 2.3), k = 0.82 - 0.24 * peep;
    stands(p, a, 0, 0);
    p.y += 0.0012 * wave(t * 12) * (1 - peep) * unit(a);
    inside(p, a, k, swims(a) ? 0.75 : 0.55);
    p.neck({ left: 9 * peep * wave(t * 1.2) });
    p.head({ up: -6 + 10 * peep, left: 12 * hold(t, 1.6, 1.7, 1.85, 1.95) - 9 * hold(t, 1.9, 2, 2.1, 2.25) });
    p.look(0, 8 * peep);
    p.blink(Math.max(blinks(t, 0.4, 2.35), 0.3 * (1 - peep)));
    void u;
  }),
  ShakeOff: clip('Shake itself', 'feel', 1.8, false, (p, t, _u, a) => {
    const k = hold(t, 0.15, 0.45, 1.05, 1.6), s = wave(t * 4.2);
    stands(p, a, 0, 0);
    if (!swims(a)) p.y += 0.014 * k * unit(a);
    p.roll += 7 * k * s;
    p.turn('Body', 0, 3.5 * k * wave(t * 4.2 + 0.2));
    drawn(p, a, -0.2 * k);
    p.neck({ left: 7 * k * wave(t * 4.2 - 0.16), tilt: 6 * k * wave(t * 4.2 - 0.2) });
    p.head({ tilt: 12 * k * wave(t * 4.2 - 0.28) });
    p.tail({ wave: 26 * k, at: t * 4.2 });
    p.blink(0.8 * k);
  }),
  Stretch: clip('Stretch', 'feel', 4, false, (p, t, _u, a) => {
    stands(p, a, 0, 0);
    const k = hold(t, 0.2, 1.2, 2.7, 3.7), one = hold(t, 0.8, 1.5, 1.9, 2.5), two = hold(t, 1.9, 2.5, 2.9, 3.5);
    drawn(p, a, -k);
    p.tail({ up: 16 * k });
    if (swims(a)) aim(p, 'F', '', { arm: [1, 0.12, 0.35], blade: [1, 0.1, -0.05] }, 0.8 * k), aim(p, 'H', '', { arm: [0.25, 0.1, -1], blade: [0.2, 0.05, -1] }, k);
    else {
      p.up += 3 * k;
      for (const [side, o] of [['L', one], ['R', two]] as const) aim(p, 'H', side, { arm: [0.45, 0.02, -1], blade: [0.3, -0.35, -1], face: [0, 1, -0.3], elbow: -12 * o }, o);
      p.roll += 4 * two - 4 * one;
    }
    looks(p, { up: 12 * k, tilt: 8 * (one - two) }, k);
    p.blink(0.6 * k);
  }),
  Threaten: clip('Threaten', 'fight', 3, true, (p, t, u, a) => {
    // up on its toes, the neck cocked, the mouth wide, and a feint in the middle
    const f = hold(t, 1.5, 1.62, 1.68, 2.1), s = wave(u * 2);
    stands(p, a, 0, 0);
    if (!swims(a)) p.up += 7 - 3 * f, p.y += (0.016 + 0.002 * wave(t * 5)) * unit(a), p.z += 0.03 * f * unit(a);
    else p.up += 3 + 2 * f;
    drawn(p, a, 0.42 - 0.72 * f + 0.03 * s);
    p.neck({ left: 6 * wave(u) });
    looks(p, { up: 13 - 8 * f, left: 3 * wave(u) });
    p.jaw(27 + 3 * wave(t * 5) - 16 * hold(t, 1.62, 1.68, 1.72, 1.9));
    p.tail({ up: 8, left: 15 * wave(u * 2) });
  }),
  Attack: clip('Snap', 'fight', 1.3, false, (p, t, _u, a) => snaps(p, t, a), { marks: { bite: 0.5 } }),
  Hurt: clip('Hit', 'fight', 1.1, false, (p, t, _u, a) => {
    const k = hold(t, 0, 0.1, 0.4, 1.05), n = hold(t, 0, 0.07, 0.1, 0.4);
    stands(p, a, 0, 0);
    p.roll -= 9 * n;
    p.x -= 0.022 * n * unit(a);
    p.z -= 0.02 * k * unit(a);
    inside(p, a, 0.6 * k, 0.3 * k);
    p.head({ tilt: 14 * n });
    p.blink(hold(t, 0.02, 0.1, 0.45, 0.65));
    p.jaw(12 * n);
  }),
  Die: clip('Fall and lie dead', 'fight', 2.8, false, (p, t, _u, a) => { stands(p, a, 0, 0); const up = hold(t, 0, 0.45, 0.5, 1); drawn(p, a, -0.6 * up); p.neck({ left: 10 * up }); p.head({ up: 18 * up }); gone(p, a, keys(t, [[0.5, 0], [1.2, 1], [1.35, 0.9], [1.6, 1]]), keys(t, [[0.8, 0], [1.75, 1], [1.95, 0.9], [2.2, 1]])); p.jaw(14 * up + 8 * ramp(t, 1, 1.8)); p.blink(ramp(t, 1.4, 2.2)); }, { into: 'Dead', marks: { fall: 1.2 } }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => { stands(p, a, 0, 0); gone(p, a, 1, 1); p.jaw(8); p.blink(1); }),

  // ---- the house it carries
  Retreat: clip('Into its shell', 'tricks', 1.3, false, (p, t, _u, a) => {
    stands(p, a, 0, 0);
    const k = keys(t, [[0.06, 0], [0.3, 0.9], [0.8, 1]]), l = keys(t, [[0.14, 0], [0.5, 0.92], [0.95, 1]]);
    inside(p, a, k, l);
    p.jaw(12 * hold(t, 0.08, 0.16, 0.3, 0.5));
    p.blink(hold(t, 0.05, 0.14, 0.7, 1));
    if (swims(a)) p.head({ up: -8 * k });
  }, { into: 'Hidden', marks: { shut: 0.5 } }),
  Hidden: clip('In its shell', 'tricks', 6, true, (p, t, u, a) => {
    stands(p, a, 0, 0);
    inside(p, a, 1 - 0.05 * hold(t, 2.2, 2.8, 4.2, 4.6) + 0.012 * wave(u * 3), 1);
    p.head({ up: swims(a) ? -8 : 2 * wave(u * 3), left: 7 * hold(t, 2.8, 2.95, 3.4, 3.5) - 7 * hold(t, 3.45, 3.6, 4.1, 4.3) });
    p.look(12 * hold(t, 2.7, 2.8, 3.4, 3.45) - 12 * hold(t, 3.45, 3.55, 4.1, 4.2));
    p.blink(blinks(t, 0.9, 2.5, 4.7, 5));
  }),
  PeekOut: clip('Look whether they have gone', 'tricks', 4, false, (p, t, _u, a) => {
    stands(p, a, 0, 0);
    const k = keys(t, [[0.1, 1], [0.9, 0.55], [1.9, 0.5], [2.05, 0.62], [2.5, 0.3], [3.6, 0]]), l = 1 - keys(t, [[2.2, 0], [3.1, 0.7], [3.9, 1]]), look = keys(t, [[0.8, 0], [1.05, 26], [1.45, 24], [1.65, -28], [2.05, -24], [2.6, 0]]);
    inside(p, a, k, l);
    p.neck({ left: look * 0.5 });
    p.head({ left: look * 0.8, tilt: 7 * hold(t, 1.6, 1.8, 2, 2.3) });
    p.blink(blinks(t, 0.7, 1.55, 2.2, 3.4));
  }, { into: 'Idle' }),
  Upset: clip('On its back', 'tricks', 2.6, true, (p, _t, u, a) => {
    const r = 10 * wave(u);
    turned(p, 180 + r);
    p.x -= (r * DEG * 0.8 * formOn(p).S.dome + 0.004) * unit(a);
    p.left += 3 * wave(u + 0.1);
    flail(p, a, u * 2, 1);
    onBack(p, a, 0.55 + 0.2 * wave(u * 2), 20 * wave(u + 0.12));
    p.jaw(5 + 5 * Math.max(0, wave(u * 2)));
    p.blink(hold(u, 0.4, 0.42, 0.43, 0.47));
  }),
  FlipOver: clip('Tip over', 'tricks', 2.7, false, (p, t, _u, a) => {
    stands(p, a, 0, 0);
    const r = keys(t, [[0, 0], [0.55, 14], [0.8, 8], [1.3, 62], [1.62, 150], [1.9, 197], [2.2, 171], [2.45, 183], [2.7, 180]]), k = ramp(t, 0.6, 1);
    p.lie = Math.max(p.lie, ramp(t, 0.35, 0.8));
    p.roll += r;
    p.x -= 0.12 * Math.sin(Math.PI * clamp(r / 180, 0, 1)) * unit(a);
    flail(p, a, t * 0.77 + 0.92, 1, k);
    if (t > 1.1) onBack(p, a, 0.55 * ramp(t, 1.2, 1.8), 0); else drawn(p, a, -0.3 * hold(t, 0.4, 0.7, 1.1, 1.12));
    p.jaw(16 * hold(t, 0.8, 1, 1.5, 2) + 5 * ramp(t, 2, 2.6));
  }, { into: 'Upset', marks: { fall: 1.6 } }),
  RightItself: clip('Right itself', 'tricks', 4.6, false, (p, t, _u, a) => {
    // it rocks, higher each time, sets its head against the ground, and the third time it goes over
    const r = keys(t, [[0, 180], [0.45, 194], [0.95, 163], [1.45, 206], [2.05, 142], [2.3, 134], [2.7, 82], [2.95, 20], [3.15, -7], [3.35, 4], [3.55, 0]]), push = hold(t, 1.6, 2, 2.35, 2.75), k = 1 - ramp(t, 2.8, 3.3);
    p.lie = swims(a) ? 1 : 1 - ramp(t, 3.6, 4.4);
    p.roll += r;
    p.x -= ((r - 180) * DEG * formOn(p).S.dome * 0.6 * (1 - ramp(t, 2.1, 2.5)) - 0.1 * Math.sin(Math.PI * clamp(r / 180, 0, 1)) * ramp(t, 2.1, 2.5)) * unit(a);
    flail(p, a, t * 0.77, 1 - 0.5 * push, k);
    onBack(p, a, (0.55 + 0.45 * push) * (1 - ramp(t, 2.4, 2.9)), -16 * push);
    p.jaw(9 * hold(t, 1.6, 1.9, 2.4, 3));
    p.head({ tilt: 9 * hold(t, 3.1, 3.2, 3.4, 3.7) });
    p.blink(Math.max(0.7 * push, blinks(t, 3.2, 3.9)));
  }, { into: 'Idle' }),
  ShellSpin: clip('Spin on its shell', 'tricks', 3.6, false, (p, t, _u, a) => {
    const k = hold(t, 0.3, 0.8, 2.5, 3.3);
    turned(p, 180 + 7 * wave(t / 3.6 * 2) * (1 - k));
    p.left += 1080 * smoothstep(0.35, 3.3, t);
    flail(p, a, (t / 3.6) * 3, 1 - 0.95 * k, 1);
    shut(p, a, 0.7 * k);
    if (k < 0.5) onBack(p, a, 0.55 * (1 - k * 2), 0); else drawn(p, a, 0.8 * (k - 0.5) * 2);
    p.blink(blinks(t, 0.4, 3.2));
  }, { into: 'Upset', tempo: false }),
  StretchNeck: clip('Look over the hedge', 'tricks', 5, false, (p, t, _u, a) => {
    stands(p, a, t / 2.5, 0.4);
    const k = keys(t, [[0.1, 0], [1.2, 0.94], [1.5, 1], [3.6, 1], [4.7, 0]]), l = keys(t, [[1.4, 0], [2, 34], [2.5, 30], [3.1, -34], [3.6, -26], [4.4, 0]]), f = formOn(p), n = Math.hypot(f.head[0] - f.neck[1][0], f.head[1] - f.neck[1][1]);
    if (!swims(a)) p.up += 9 * k, p.y += 0.012 * k * unit(a);
    crane(p, f.head[0] + 0.62 * n * k, f.head[1] - 0.34 * n * k);
    p.neck({ left: l * 0.3 });
    looks(p, { up: 4 * k, left: l, tilt: -0.12 * l }, Math.max(k, 0.2));
    p.blink(blinks(t, 1.3, 2.8, 4));
  }),
  Bask: clip('Lie in the sun', 'rest', 7, true, (p, t, u, a) => {
    stands(p, a, 0, 0);
    p.lie = 1;
    // every leg out as far as it goes, soles up, the chin held to the sun
    crane(p, ...ahead(p, 0.12 + 0.02 * wave(u * 2), 0.3));
    const s = 0.05 * wave(u * 2);
    for (const [c, g] of SIDES) {
      const spread = 0.12 * hold(t, g > 0 ? 2 : 4.4, g > 0 ? 2.4 : 4.8, g > 0 ? 3 : 5.2, g > 0 ? 3.5 : 5.8);
      if (swims(a)) aim(p, 'F', c, { arm: [1, 0.02 + spread, 0.25], blade: [1, 0.1 + spread, -0.1], face: [0, 1, 0] }, 0.9), aim(p, 'H', c, { arm: [0.5, 0.05, -1], blade: [0.6, 0.1 + spread, -1] }, 1);
      else aim(p, 'F', c, { arm: [1, -0.05 + s, 0.5], blade: [0.8, 0.1 + 3 * spread, 0.6], face: [-0.5, 1, 0] }, 1), aim(p, 'H', c, { arm: [0.42, 0.02 + s, -1], blade: [0.32, 0.12 + 2 * spread, -1], face: webs(a) ? [0, 1, 0] : [0, 0.2, 1] }, 1);
    }
    p.neck({ left: 9 * wave(u) });
    looks(p, { up: 20 + 3 * wave(u * 2 + 0.1), left: 12 * wave(u), tilt: 5 * wave(u + 0.1) });
    p.tail({ left: 12 * wave(u + 0.3) });
    p.blink(Math.max(0.55, hold(t, 0.5, 1.2, 3.8, 4.4)));
  }),
  Dig: clip('Dig a nest', 'tricks', 3.6, true, (p, t, u, a) => {
    // hind foot after hind foot: down, a scoop, and the sand is flung out to the side
    stands(p, a, 0, 0);
    p.lie = 1;
    p.up += 5;
    const s = wave(u);
    p.roll -= 4 * s;
    p.turn('Body', 0, 3 * s);
    if (!swims(a)) aim(p, 'F', '', { arm: [0.95, -0.25, 0.55], blade: [0.4, -0.2, 1], face: [0, 1, 0.2] }, 0.9);
    for (const [c, o] of [['L', 0], ['R', 0.5]] as const) {
      const v = (((u + o) % 1) + 1) % 1, out = keys(v, [[0, 0], [0.12, 0.1], [0.34, 1], [0.46, 0.7], [0.62, 0], [1, 0]]), reach = hold(v, 0, 0.08, 0.14, 0.3), up = keys(v, [[0, -0.25], [0.1, -0.5], [0.3, 0.55], [0.46, 0.2], [0.66, -0.25], [1, -0.25]]);
      aim(p, 'H', c, { arm: [0.35 + 1 * out, -0.1 + 0.35 * out, -1 + 0.5 * out], blade: [0.2 + 1.2 * out, up, -1 + 0.6 * out], face: [-0.2 - 0.7 * out, 1, 0.5 * reach] }, 1);
    }
    drawn(p, a, -0.15 + 0.05 * wave(u * 2));
    p.neck({ left: 8 * s });
    p.head({ up: -6, left: 7 * s });
    p.tail({ up: 25 });
    p.blink(Math.max(0.3, blinks(t, 1.4, 3)));
  }),
  Wave: clip('Wave', 'tricks', 2.8, false, (p, t, _u, a) => {
    const k = hold(t, 0.1, 0.65, 2, 2.6), s = wave(t * 1.9);
    stands(p, a, 0, 0);
    if (!swims(a)) p.x -= 0.03 * k * unit(a), p.up += 5 * k;
    p.roll += (swims(a) ? 5 : 6) * k;
    aim(p, 'F', 'L', { arm: [1, 0.35 + 0.1 * s, 0.75], blade: [0.7 + 0.5 * s, 1.25, 0.6], face: [0.1, -0.5, 1] }, k);
    drawn(p, a, -0.35 * k);
    p.neck({ left: 13 * k });
    looks(p, { up: 10 * k, left: 20 * k, tilt: 9 * k + 3 * s * k }, 0.9);
    p.jaw(8 * k);
    p.blink(blinks(t, 0.4, 1.9));
  }),
  SlowDance: clip('Dance slowly', 'tricks', 8, true, (p, t, u, a) => {
    // a step to the left, a step to the right, one foot held up in between; the neck draws a slow eight
    const s = wave(u), f = formOn(p), n = Math.hypot(f.head[0] - f.neck[1][0], f.head[1] - f.neck[1][1]), lift = (at: number) => Math.max(0, wave(u - at)) ** 1.4;
    stands(p, a, 0, 0);
    p.left += 9 * s;
    p.roll -= 5 * s;
    if (swims(a)) for (const [c, g] of SIDES) aim(p, 'F', c, { arm: [1, 0.1 + 0.6 * lift(g > 0 ? 0 : 0.5), 0.3 * g * s], blade: [1, 0.2 + 1.2 * lift(g > 0 ? 0.02 : 0.52), 0.2 * g * s], face: [-0.4, 1, 0] }, 0.9);
    else {
      p.x -= 0.028 * s * unit(a);
      p.y += (0.012 + 0.006 * wave(u * 2)) * unit(a);
      aim(p, 'F', 'L', { arm: [1, 0.12, 0.7], blade: [0.8, 0.7, 0.9], face: [0, 0.6, -0.8] }, lift(0));
      aim(p, 'F', 'R', { arm: [1, 0.12, 0.7], blade: [0.8, 0.7, 0.9], face: [0, 0.6, -0.8] }, lift(0.5));
      put(p, a, 'HL', { up: 0.02 * lift(0.62) });
      put(p, a, 'HR', { up: 0.02 * lift(0.12) });
    }
    crane(p, f.head[0] + (0.28 + 0.16 * wave(u * 2)) * n, f.head[1] - 0.06 * n);
    p.neck({ left: 30 * wave(u + 0.08) });
    looks(p, { up: 13 + 7 * wave(u * 2 + 0.1), left: 26 * wave(u + 0.12), tilt: -13 * wave(u + 0.05) });
    p.tail({ left: 25 * wave(u + 0.2) });
    p.blink(Math.max(0.45 + 0.45 * wave(u * 2 - 0.1), blinks(t, 4)));
  }),
  Ram: clip('Ram with the shell', 'fight', 2, false, (p, t, _u, a) => {
    const back = hold(t, 0.05, 0.5, 0.55, 0.78), hit = hold(t, 0.62, 0.84, 0.88, 1.5), r = ring(t - 0.86, 5, 0.5) * (t > 0.86 ? 1 : 0);
    stands(p, a, 0, 0);
    p.z += (-0.045 * back + 0.075 * hit - 0.012 * r) * unit(a);
    if (!swims(a)) p.y += (0.006 * back - 0.012 * hit) * unit(a), p.up += 4 * back - 7 * hit;
    else p.up += 3 * back;
    drawn(p, a, (formOn(p).S.dome < 0.1 ? 0.27 : 0.62) * hold(t, 0.1, 0.45, 1.3, 1.9), { up: 0.1 * hit });
    p.head({ up: -7 * hit });
    p.jaw(18 * hold(t, 1.25, 1.4, 1.55, 1.8));
    p.roll += 3 * r;
    p.blink(hold(t, 0.72, 0.82, 0.95, 1.1));
  }, { marks: { hit: 0.86 } }),

  // ---- in the water, which is y = 0
  Swim: clip('Swim', 'water', 2.2, true, (p, _t, u, a) => {
    const f = formOn(p);
    afloat(p, a, -0.5 * f.S.dome + 0.006 * wave(u * 2), swims(a) ? 3 : 8);
    stroke(p, a, u, 0.85);
    crane(p, ...ahead(p, 0.28, 0.08));
    looks(p, { up: 7 + 2 * wave(u * 2), left: swims(a) ? 0 : 5 * wave(u + 0.2) }, 0.9);
    p.blink(hold(u, 0.7, 0.72, 0.74, 0.79));
  }, { speed: 4 }),
  SwimUnder: clip('Swim under water', 'water', 2, true, (p, _t, u, a) => {
    p.draft = submerged(p.skel, a.L);
    afloat(p, a, p.skel.at[0].y + 0.05, 0);
    stroke(p, a, u, 1.15);
    if (swims(a)) p.roll += 0;
    crane(p, ...ahead(p, -0.3, 0.42));
    looks(p, { up: 3 * wave(u + 0.2), left: swims(a) ? 0 : 4 * wave(u + 0.3) }, 0.85);
  }, { speed: 7 }),
  Glide: clip('Bank and glide', 'water', 6, true, (p, _t, u, a) => {
    // a long curve to one side and one to the other, the wings held out like a hawk's
    p.draft = submerged(p.skel, a.L);
    const s = wave(u);
    afloat(p, a, p.skel.at[0].y + 0.05 + 0.05 * wave(u * 2 + 0.1), 6 * Math.cos(TAU * u * 2));
    p.roll += 34 * s;
    p.left += -16 * Math.cos(TAU * u);
    if (swims(a)) { for (const [c, g] of SIDES) aim(p, 'F', c, { arm: [1, 0.1 - 0.12 * g * s + 0.05 * wave(u * 3), 0.05], blade: [1, 0.25 - 0.3 * g * s, -0.5], face: [-0.1, 1, 0.12] }, 1); rudder(p, 0.6 * s, 0.4, 0.08); }
    else for (const [w, z] of [['F', 0.25], ['H', -0.8]] as const) aim(p, w, '', { arm: [1, -0.1 + 0.06 * wave(u * 3), z], blade: [1, 0, z - 0.2], face: [0, 1, 0] }, 1);
    crane(p, ...ahead(p, -0.2, 0.36));
    p.neck({ left: 20 * s });
    looks(p, { left: 16 * wave(u - 0.05), tilt: 12 * s, up: 4 * Math.cos(TAU * u * 2) }, 0.75);
    p.blink(hold(u, 0.3, 0.315, 0.325, 0.35));
  }, { speed: 5 }),
  Float: clip('Hang in the water', 'water', 6, true, (p, t, u, a) => {
    const f = formOn(p), bob = 0.008 * wave(u * 2), up = swims(a) ? 14 : 30;
    afloat(p, a, -0.62 * f.S.dome - (swims(a) ? 0.03 : 0.1) + bob, up + 2 * wave(u * 2 + 0.2));
    p.roll += 2.5 * wave(u);
    if (swims(a)) { for (const [c, g] of SIDES) aim(p, 'F', c, { arm: [1, -0.42 + 0.16 * wave(u * 2 + 0.05 * g), 0.2], blade: [1, -0.6 + 0.3 * wave(u * 2 - 0.12), -0.35], face: [0, 1, 0.3 * wave(u * 2)] }, 1); rudder(p, 0.3 * wave(u), 0.6, -0.5); }
    else for (const [id, o] of [['FL', 0], ['HR', 0.1], ['FR', 0.5], ['HL', 0.6]] as const) dabble(p, id, u * 2 + o, 0.5);
    const l = keys(t, [[0, 0], [1.2, 24], [2.6, 20], [3.8, -22], [5, -18], [6, 0]]);
    crane(p, ...ahead(p, 0.24, 0.16));
    p.neck({ left: l * 0.6 });
    looks(p, { up: 9 + 3 * wave(u * 2 + 0.15), left: l });
    p.blink(blinks(t, 0.7, 3.1, 4.6));
  }),
  Dive: clip('Dive', 'water', 2.8, false, (p, t, _u, a) => {
    // a breath with the nose up, then the head goes down and the shell tips after it
    const f = formOn(p), k = ramp(t, 0.5, 1.4), up0 = swims(a) ? 14 : 30, y0 = -0.62 * f.S.dome - (swims(a) ? 0.03 : 0.1);
    afloat(p, a, keys(t, [[0, y0], [0.4, y0 + 0.03], [1, y0 - 0.08], [2.8, -1.25]]), keys(t, [[0, up0], [0.4, up0 + 6], [1.3, -44], [2.1, -50], [2.8, -38]]));
    p.z += 0.2 * k * unit(a);
    stroke(p, a, t * 0.9, 0.4 + 0.75 * k);
    crane(p, ...ahead(p, lerp(0.24, -0.3, ramp(t, 0.35, 0.9)), lerp(0.16, 0.4, k)));
    looks(p, { up: lerp(14, -46, ramp(t, 0.4, 1.1)) }, 0.8);
    p.jaw(12 * hold(t, 0.05, 0.2, 0.3, 0.45));
    p.blink(blinks(t, 0.9));
  }, { into: 'SwimUnder', marks: { under: 1.1 } }),
  Surface: clip('Come up for air', 'water', 3, false, (p, t, _u, a) => {
    const f = formOn(p), up = swims(a) ? 14 : 30, y0 = -0.62 * f.S.dome - (swims(a) ? 0.03 : 0.1), k = ramp(t, 1.2, 1.8), puff = hold(t, 1.66, 1.76, 2, 2.3);
    afloat(p, a, keys(t, [[0, -1.2], [1.4, y0 - 0.1], [1.72, y0 + 0.045], [2.15, y0 - 0.02], [2.55, y0 + 0.006], [3, y0]]), keys(t, [[0, 46], [1.1, 44], [1.8, up + 6], [2.3, up - 2], [3, up]]));
    stroke(p, a, t * 0.9, 1 - 0.6 * k);
    crane(p, ...ahead(p, lerp(-0.1, 0.24, k) + 0.1 * puff, lerp(0.3, 0.16, k)));
    looks(p, { up: lerp(40, 9, k) + 12 * puff }, 0.9);
    p.jaw(22 * puff);
    p.blink(Math.max(hold(t, 1.5, 1.6, 1.75, 1.95), blinks(t, 2.5)));
  }, { into: 'Float', marks: { up: 1.6 } }),
  SplashDive: clip('Off the log', 'water', 2.6, false, (p, t, _u, a) => {
    // y = 0 is the edge it sits on: a look over it, a shove with the hind legs, and it is gone before the plop
    const go = ramp(t, 0.5, 0.68), fall = Math.max(0, t - 0.72);
    stands(p, a, 0, 0);
    p.through = t > 0.7;
    if (!swims(a)) p.lie = hold(t, 0, 0.3, 0.55, 0.7); else p.lie = 1 - ramp(t, 0.55, 0.7);
    p.up += keys(t, [[0, 0], [0.35, -4], [0.72, -10], [1.15, -52], [1.9, -40], [2.6, -12]]);
    p.z += keys(t, [[0.4, 0], [0.72, 0.16], [1.1, 0.42], [1.9, 0.78], [2.6, 1]]) * unit(a);
    p.y += (t < 1.05 ? -Math.min(0.42, 1.9 * fall * fall) : keys(t, [[1.05, -0.207], [1.3, -0.52], [1.9, -0.78], [2.6, -0.85]])) * unit(a) * (swims(a) ? 0.6 : 1);
    for (const w of ['F', 'H'] as const) aim(p, w, '', w === 'F' ? { arm: [1, 0.12, 0.35], blade: [1, 0.3, 0.1], face: [0, 1, 0] } : { arm: [0.45, 0.05, -1], blade: [0.35, 0, -1], face: [0, 1, 0] }, go * (1 - ramp(t, 1.35, 1.7)));
    if (t > 1.35) stroke(p, a, (t - 1.35) * 0.8, 0.9 * ramp(t, 1.35, 1.8));
    crane(p, ...ahead(p, lerp(0, -0.3, go), lerp(0.2, 0.42, go) * ramp(t, 0, 0.4)));
    looks(p, { up: keys(t, [[0, 0], [0.35, -26], [0.7, -10], [1.1, -40], [2.6, -8]]) }, 0.8);
    p.blink(hold(t, 0.8, 0.92, 1.2, 1.4));
  }, { into: 'SwimUnder', marks: { splash: 0.95 } }),
  HaulOut: clip('Climb out', 'water', 4.4, false, (p, t, _u, a) => {
    // the arms over the edge first, and then the house
    const y = keys(t, [[0, -0.3], [0.7, -0.24], [1.5, -0.14], [1.7, -0.155], [2.5, -0.02], [2.8, 0]]), up = keys(t, [[0, 36], [0.8, 34], [1.6, 24], [2.5, 5], [2.9, 0]]), on = ramp(t, 2.5, 2.9), kick = 1 - ramp(t, 1.9, 2.5);
    p.through = t < 2.85;
    if (swims(a)) p.lie = on; else p.lie = hold(t, 2.5, 2.9, 3.3, 4.2);
    p.up += up;
    p.y += y * unit(a);
    p.z += keys(t, [[0, -0.4], [0.8, -0.36], [1.5, -0.2], [2.6, 0], [4, 0]]) * unit(a);
    p.roll += 5 * wave(t * 0.9) * kick;
    for (const [c, o] of SIDES) {
      const on2 = ramp(t, o > 0 ? 0.2 : 0.55, o > 0 ? 0.7 : 1.05);
      if (on2 < 1) aim(p, 'F', c, { arm: [1, -0.1, 0.4], blade: [1, 0, 0.3], face: [0, 1, 0] }, 1 - on2);
      if (kick > 0) { if (swims(a)) aim(p, 'H', c, { arm: [0.5, 0.2 * wave(t * 1.4 + 0.25 * o), -1], blade: [0.5, 0.3 * wave(t * 1.4 + 0.25 * o - 0.1), -1] }, kick); else aim(p, 'H', c, { arm: [0.8, -0.4 + 0.2 * wave(t * 1.4 + 0.25 * o), -0.8], blade: [0.6, -0.5, -0.8 + 0.4 * wave(t * 1.4 + 0.25 * o)], face: [0, 1, 0.3] }, kick); }
    }
    crane(p, ...ahead(p, lerp(0.3, 0, on), 0.16 * (1 - on)));
    looks(p, { up: 10 * (1 - on), left: 8 * wave(t * 0.45) * (1 - ramp(t, 3.6, 4.4)) }, 0.9);
    p.jaw(8 * hold(t, 1.2, 1.5, 2.2, 2.6));
    p.blink(blinks(t, 0.4, 2.9, 3.6));
  }, { into: 'Idle' }),
};
/** A place for the head: so far up and out from where it is carried, in lengths of the neck. */
function ahead(p: APose, up: number, out: number): [number, number] {
  const f = formOn(p), n = Math.hypot(f.head[0] - f.neck[1][0], f.head[1] - f.neck[1][1]);
  return [f.head[0] + up * n, f.head[1] + out * n];
}
function pivot(p: APose, a: A, u: number, g: 1 | -1): void {
  goes(p, a, 'walk', u, 0.8, { much: 0.7, turn: g });
  p.neck({ left: 20 * g });
  looks(p, { left: 26 * g, up: 2 * wave(u * 2) }, 0.9);
}
/** Down on its plate with the feet beside it, `k` of the way; `legs` of the way for those. */
function rests(p: APose, a: A, k: number, legs: number, more = 0): void {
  down(p, a, k);
  const long = Math.max(0, a.body.neck - 1);
  crane(p, ...ahead(p, (swims(a) ? -0.2 : -0.3 + 0.12 * long) * k + more, (0.05 + 0.4 * long) * k), (0.22 + 0.3 * long) * k);
  if (swims(a)) aim(p, 'F', '', { arm: [0.9, -0.12, -0.35], blade: [0.35, -0.1, -1], face: [0, 1, 0] }, 0.8 * legs);
  else {
    aim(p, 'F', '', { arm: [1, -0.3, 0.45], blade: [0.35, -0.2, 1], face: [0, 1, 0.2] }, 0.92 * legs);
    aim(p, 'H', '', { arm: [1, -0.28, -0.25], blade: [0.7, -0.1, webs(a) ? -0.8 : 0.5], face: [0, 1, 0] }, 0.92 * legs);
  }
}
/** The chin sinks on to the ground and the neck half into the shell. */
function dozes(p: APose, a: A, k: number, more = 0): void {
  const f = formOn(p), n = Math.hypot(f.head[0] - f.neck[1][0], f.head[1] - f.neck[1][1]), long = Math.max(0, a.body.neck - 1), y0 = f.head[0] - (swims(a) ? 0.2 : 0.3 - 0.12 * long) * n;
  for (const b of ['Neck1', 'Neck2', 'Neck3', 'Neck4', 'Head']) p.turns.delete(b);
  crane(p, lerp(y0, f.belly + 0.052 * f.hs + more, k), lerp(f.head[1] + (0.05 + 0.4 * long) * n, Math.max(f.S.L + 0.03 + 0.25 * n * (swims(a) ? 1.4 : 0.6), a.body.neck > 1.2 ? taut(f, f.belly + 0.052 * f.hs, 0.95) : 0), k), swims(a) ? 0.22 : lerp(0.22 + 0.3 * long, 0.72, k));
  p.neck({ left: 9 * k });
  p.head({ left: 6 * k, tilt: 5 * k, up: -5 * k });
}
/** Every leg where it fell, the head on its side. */
function gone(p: APose, a: A, k: number, legs: number): void {
  const f = formOn(p), n = Math.hypot(f.head[0] - f.neck[1][0], f.head[1] - f.neck[1][1]);
  if (!swims(a)) p.lie = k;
  crane(p, lerp(f.head[0], f.belly + 0.05 * f.hs, legs), lerp(f.head[1], Math.max(f.head[1] + 0.06 * n, a.body.neck > 1.2 ? taut(f, f.belly + 0.05 * f.hs, 0.93) : 0), legs), 0.7 * legs);
  p.neck({ left: 16 * legs });
  p.head({ tilt: 24 * legs, left: 9 * legs, up: -4 * legs });
  aim(p, 'F', 'L', { arm: [1, -0.25, 0.35], blade: [1, -0.1, 0.3], face: [0, 1, 0] }, 0.96 * legs);
  aim(p, 'F', 'R', { arm: [1, -0.25, swims(a) ? -0.3 : 0.75], blade: [0.5, -0.1, swims(a) ? -0.9 : 1], face: [0, 1, 0] }, 0.96 * legs);
  aim(p, 'H', 'L', { arm: [0.8, -0.2, -0.8], blade: [0.4, -0.1, -1], face: [0, 1, 0] }, 0.96 * legs);
  aim(p, 'H', 'R', { arm: [1, -0.25, -0.4], blade: [1, -0.1, -0.6], face: [0, 1, 0] }, 0.96 * legs);
}
/** On its back the head hangs out and back, and looks at the world the wrong way up; `k` 1 sets its crown on the ground to push. */
function onBack(p: APose, a: A, k: number, left: number): void {
  const f = formOn(p), [y, z] = ahead(p, 0.75 * k, 0.12 * k);
  crane(p, Math.min(y, lerp(f.head[0], f.rim + f.S.dome - 0.062 * f.hs, Math.min(1, 2 * k))), z);
  p.neck({ left });
  p.head({ up: 26 * k, left: left * 0.6 });
}
/** The neck is cocked back into the shell, and then the beak is where you were. */
function snaps(p: APose, t: number, a: A): void {
  stands(p, a, 0, 0);
  const k = keys(t, [[0, 0], [0.34, 0.52], [0.4, 0.5], [0.5, -1], [0.62, -0.96], [1.25, 0]]), out = hold(t, 0.4, 0.5, 0.62, 1.1);
  drawn(p, a, k, { up: -0.35 * out });
  p.z += (0.035 * out - 0.014 * hold(t, 0.05, 0.34, 0.4, 0.48)) * unit(a);
  if (!swims(a)) p.up += 3 * hold(t, 0.05, 0.34, 0.4, 0.5) - 3 * out;
  looks(p, { up: 6 * hold(t, 0.05, 0.3, 0.4, 0.5) - 5 * out, tilt: 9 * hold(t, 0.55, 0.62, 0.7, 1) }, 0.9);
  p.jaw(32 * hold(t, 0.12, 0.36, 0.46, 0.5) + 5 * hold(t, 0.62, 0.7, 0.75, 0.9));
  p.blink(hold(t, 0.47, 0.5, 0.56, 0.68));
}

// ---- what it wears ----------------------------------------------------------------------------------------------------------------------------------
const Z1 = new Vector3(0, 0, 1), UP = new Vector3(0, 1, 0);
/** What stands on the shell: the way up to it at a place beside its top, how low it is under the corners of a thing, and the size things are made in (1 on a tortoise). */
function bed(k: Kit, big = 1) {
  const F = formOf(k.traits), a = k.need('saddle'), s = k.on('Body'), z0 = a.at.z, u = big * Math.sqrt((F.S.W / SHELLS.dome.W) * (F.S.L / SHELLS.dome.L));
  const at = (x: number, z: number, up = 0): Vector3 => { const y = rimAt(F, z0 + z), p = k.flesh.hit([x, y, z0 + z], [0, 1, 0], 2, true) ?? new Vector3(x, y, z0 + z); p.y += up; return p; };
  const low = (w: number, d: number): number => Math.min(...[[1, 1], [1, -1], [1, 0], [0, 1], [0, -1]].map(([x, z]) => at(x * w, z * d).y));
  return { F, s, z0, u, at, low, top: a.at.y, M: (x: number, y: number, z: number, r: V3 = [0, 0, 0]) => xf([x, y, z0 + z], r) };
}
/** A flat board of any outline, `thick` behind its face. */
function board(k: Kit, channel: string, pts: Vector3[], thick: number, skin: ReturnType<Kit['on']>): void {
  const s = k.sink(channel), n = new Vector3(), m = pts.length;
  pts.forEach((p, i) => n.add(new Vector3().crossVectors(p, pts[(i + 1) % m])));
  n.normalize();
  const x = pts[1].clone().sub(pts[0]).normalize(), y = new Vector3().crossVectors(n, x), face = (q: Vector3[], d: Vector3) => { const b = s.count; for (const p of q) s.vertex(p, d, p.dot(x) * 5, p.dot(y) * 5 + p.dot(n) * 5, skin); for (let i = 1; i + 1 < q.length; i++) s.idx.push(b, b + i, b + i + 1); };
  const far = pts.map((p) => p.clone().addScaledVector(n, -thick));
  face(pts, n);
  face([...far].reverse(), n.clone().negate());
  for (let i = 0; i < m; i++) { const j = (i + 1) % m; face([pts[i], far[i], far[j], pts[j]], new Vector3().crossVectors(pts[j].clone().sub(pts[i]), n).normalize()); }
}
/** A strap down the shell from `from` on a thing that stands on it to the edge at `z`, and a hook under that. */
function lash(k: Kit, strap: string, hook: string, from: Vector3, z: number, wide: number, thick: number): void {
  const F = formOf(k.traits), s = k.on('Body'), g = Math.sign(from.x) || 1, a0 = Math.atan2(Math.abs(from.x), from.y - F.rim), pts = [from.clone()], n = 9;
  for (let i = 1; i <= n; i++) { const f = i / n, a = lerp(a0, Math.PI / 2, f), zz = lerp(from.z, z, f), p = k.flesh.hit([0, rimAt(F, zz), zz], [Math.sin(a) * g, Math.cos(a), 0], 2, true); if (p) pts.push(p.addScaledVector(k.flesh.normal(p.x, p.y, p.z, new Vector3(), undefined, true), thick * 1.1)); }
  sweep(k.sink(strap), smooth(pts, 26), () => [wide / 2, thick], s, { cols: 8, caps: true, up: Z1 });
  // (the hook: a ring the strap is sewn round, and a claw that holds the rim from below)
  const e = pts[pts.length - 1], o = new Vector3(g, 0, 0), w = wide * 0.62;
  k.cord(hook, [[-1, 0.5], [1, 0.5], [1, -0.4], [-1, -0.4], [-1, 0.5]].map(([x, y]) => e.clone().add(new Vector3(0, y * w, x * w)).addScaledVector(o, thick * 0.6)), thick * 0.7, s, { cols: 6 });
  for (const x of [-0.6, 0.6]) k.cord(hook, [[0.6, -0.35], [0.7, -1.1], [0.1, -2.0], [-1.6, -2.1], [-2.3, -1.6]].map(([d, y]) => e.clone().add(new Vector3(0, y * w * 0.8, x * w)).addScaledVector(o, d * w * 0.6)), thick * 0.8, s, { cols: 6 });
}
const smooth = (p: Vector3[], n: number): Vector3[] => { const c = curve(p); return Array.from({ length: n + 1 }, (_, i) => c(i / n)); };
const loop = (n: number, f: (a: number) => Vector3): Vector3[] => Array.from({ length: n }, (_, i) => f((i / n) * TAU));
/** A flower on its stalk: five petals and an eye. */
function flower(k: Kit, petal: string, root: Vector3, way: Vector3, len: number, r: number, s: ReturnType<Kit['on']>, seed: number): void {
  const d = way.clone().normalize(), c = root.clone().addScaledVector(d, len), x = new Vector3(Math.cos(seed), 0, Math.sin(seed)), a = x.clone().addScaledVector(d, -x.dot(d)).normalize(), b = new Vector3().crossVectors(d, a);
  k.cord('leaf', [root, root.clone().lerp(c, 0.5).addScaledVector(a, len * 0.08), c], r * 0.13, s, { cols: 5 });
  k.lock(root.clone().addScaledVector(d, len * 0.15), a.clone().add(d), { len: len * 0.62, wide: r * 0.32, thick: 0.3, belly: 0.55, droop: 0.25, points: 4, skin: s, sink: 'leaf' });
  for (let i = 0; i < 5; i++) { const q = (i / 5) * TAU, e = a.clone().multiplyScalar(Math.cos(q)).addScaledVector(b, Math.sin(q)); k.lock(c, e.clone().addScaledVector(d, 0.35), { len: r, wide: r * 0.42, thick: 0.35, belly: 0.66, points: 4, skin: s, sink: petal, flat: d.clone().cross(e) }); }
  k.bead('eye', c.clone().addScaledVector(d, r * 0.12), r * 0.26, s, { rows: 5, cols: 8 });
}
/** Something round, warped a little like a stone or a cushion of moss. */
const lump = (k: Kit, ch: string, at: Vector3, r: V3, s: ReturnType<Kit['on']>, seed: number, fine = 1): void => k.bead(ch, at, r, s, { rows: Math.round(6 * fine), cols: Math.round(10 * fine), turn: [0, seed * 77, 0], warp: (p) => { p.multiplyScalar(1 + 0.12 * Math.sin(p.x * 3 + seed * 5) * Math.cos(p.z * 3.4 + seed)); } });

const WEAR: WearDef[] = [
  {
    id: 'turtle-straw', label: 'Straw hat', slot: 'head', about: 'Plaited rye straw with a poppy in the ribbon. The bite in the brim was taken by its owner.',
    channels: { straw: straw('#dcb662'), plait: straw('#bd9345'), ribbon: cloth_('#a5322c'), petal: cloth_('#d8452f'), eye: felt('#2a211c'), leaf: felt('#5f8a42') },
    build(k) {
      const { r, m, s, P } = hatOn(k, 1.06, { up: -0.27, ahead: -0.1, tilt: -15, roll: 4 });
      const brim = (p: Vector3, q: number) => { const e = Math.hypot(p.x, p.z); if (e < 1.06) return; const f = (e - 1.06) / 0.8, bite = Math.max(0, ...[-0.17, 0, 0.17].map((d) => 1 - ((q - 2.35 - d) / 0.12) ** 2)), l = 1 - 0.13 * Math.sqrt(bite) * smoothstep(0.55, 1, f); p.x *= l; p.z *= l; p.y += -0.12 * f * f + 0.075 * f * Math.sin(q * 3 + 0.8) + 0.05 * f * Math.sin(q * 5); };
      lathe(k.sink('straw'), [[1.84, -0.03], [1.86, 0.0], [1.82, 0.03], [1.5, 0.05], [1.2, 0.07], [1.04, 0.1], [1.01, 0.32], [0.96, 0.6], [0.8, 0.8], [0.45, 0.9], [0.001, 0.92]], m, s, { cols: k.n(56), warp: brim });
      lathe(k.sink('plait'), [[1.84, -0.03], [1.5, -0.005], [1.2, 0.0], [1.02, 0.0], [0.95, 0.3]], m, s, { cols: k.n(56), warp: brim, flip: true });
      // the plait goes round and round, from the crown to the edge
      for (const [e, y] of [[1.82, 0.0], [1.66, 0.045], [1.5, 0.058], [1.34, 0.068], [1.18, 0.08], [0.985, 0.52], [0.91, 0.68], [0.72, 0.84], [0.45, 0.905]]) sweep(k.sink('plait'), loop(k.n(60), (q) => { const p = new Vector3(Math.cos(q) * e, y, Math.sin(q) * e); brim(p, q); return P(p.x, p.y, p.z); }), (f) => r * (e > 1.8 ? 0.045 : 0.02 + 0.007 * Math.sin(f * TAU * 30)), s, { closed: true, cols: 5 });
      lathe(k.sink('ribbon'), [[1.03, 0.09], [1.07, 0.12], [1.045, 0.38], [1.0, 0.41]], m, s, { cols: k.n(36) });
      const K = P(0.98, 0.25, 0.42), o = K.clone().sub(P(0, 0.25, 0)).normalize();
      for (const [d, l] of [[-0.5, 0.75], [0.35, 0.6]]) k.lock(K, new Vector3(0.35, -0.12 + d * 0.3, d - 0.4), { len: r * l, wide: r * 0.13, thick: 0.25, droop: 0.2, belly: 0.75, skin: s, sink: 'ribbon' });
      flower(k, 'petal', K, o.clone().add(new Vector3(0, 0.55, 0.15)), r * 0.24, r * 0.36, s, 1);
      for (const d of [-0.3, 0.05]) { const w = o.clone().multiplyScalar(0.35).add(new Vector3(0, 1, d - 0.45)).normalize(), e = K.clone().addScaledVector(w, r * 0.55); k.cord('plait', [K, e], r * 0.022, s, { cols: 5 }); for (let i = 0; i < 7; i++) k.lock(e.clone().addScaledVector(w, r * 0.055 * (i - 1)), w.clone().addScaledVector(new Vector3(Math.sin(i * 2.4), 0, Math.cos(i * 2.4)), 0.5), { len: r * 0.17, wide: r * 0.05, thick: 0.7, points: 3, skin: s, sink: 'straw' }); }
    },
  },
  {
    id: 'turtle-goggles', label: 'Racing goggles', slot: 'face', about: 'For the wind. There has been no wind yet, but one must be ready.',
    channels: { frame: metal('#c9ccd2'), cup: leather('#5b3522'), lens: { kind: 'glass', color: '#f2b13c', opacity: 0.4 }, strap: rubber('#2b2a2f'), stripe: rubber('#d8452e') },
    build(k) {
      const t = k.traits, { h, hs, m: M } = formOf(t), s = k.on('Head'), r = 0.0195 * hs * Math.max(1.02, t.body.eyes) * 1.34, z = new Vector3(0.86, 0.16, 0.62).normalize(), x = new Vector3().crossVectors(UP, z).normalize(), y = new Vector3().crossVectors(z, x), e = v3(k.j('LeftEye'));
      const on = (g: number, a: number, R: number, d: number): Vector3 => { const p = e.clone().addScaledVector(x, Math.cos(a) * R * r * 1.08).addScaledVector(y, Math.sin(a) * R * r).addScaledVector(z, d * r); p.x *= g; return p; };
      k.sides((g) => {
        // a leather cup that is sewn to the head's shape, a ring screwed on it, and the pane in that
        const rows = [[1.32, -0.35], [1.36, 0.1], [1.24, 0.5], [1.06, 0.62]], cols = k.n(26);
        sheet(k.sink('cup'), rows.length - 1, cols, (u, v, out) => { const i = Math.round(v * (rows.length - 1)); out.copy(on(g, u * TAU, rows[i][0], rows[i][1])); }, () => s, (p) => p.clone().sub(on(g, 0, 0, 0)), true);
        sweep(k.sink('frame'), loop(cols, (a) => on(g, a, 1.12, 0.62)), r * 0.13, s, { closed: true, cols: 7 });
        for (let i = 0; i < 6; i++) k.bead('frame', on(g, (i / 6) * TAU + 0.3, 1.2, 0.68), r * 0.09, s, { rows: 4, cols: 6 });
        sheet(k.sink('lens'), 4, cols, (u, v, out) => { out.copy(on(g, u * TAU, 1.08 * Math.max(0.01, v), 0.66 + 0.22 * (1 - v * v))); }, () => s, z.clone().setX(z.x * g), true);
      });
      // over the nose from the one to the other, and round the back of the head
      const top = k.flesh.hit(h(0, 0.01, M * 0.68), [0, 1, 0.1]) ?? v3(h(0, 0.05, M * 0.68)), a = on(1, 0.35, 1.3, 0.2), mid = top.clone().add(new Vector3(0, r * 0.16, 0));
      k.cord('cup', [a, a.clone().lerp(mid, 0.6).add(new Vector3(0, r * 0.12, 0)), mid, a.clone().lerp(mid, 0.6).add(new Vector3(0, r * 0.12, 0)).multiply(new Vector3(-1, 1, 1)), a.clone().multiply(new Vector3(-1, 1, 1))], [r * 0.13, r * 0.26], s, { cols: 7, up: UP });
      const c = v3(h(0, 0.018, 0.018)), back = Array.from({ length: 17 }, (_, i) => { const w = (i / 16 - 0.5) * 2, d = new Vector3(Math.sin(w * 1.62), 0.62 * Math.cos(w * 1.62), -0.78 * Math.cos(w * 1.62)).normalize(), p = k.flesh.hit(c, d, 1) ?? c; return p.clone().addScaledVector(d, r * 0.1); });
      const L = on(1, Math.PI, 1.26, 0.15), pts = [L.clone().multiply(new Vector3(-1, 1, 1)), ...back.filter((p) => p.z < L.z - r * 0.3), L];
      const nor = (p: Vector3) => p.clone().sub(c).normalize(), line = smooth(pts, 44), side = line.map((p, i) => new Vector3().crossVectors(line[Math.min(44, i + 1)].clone().sub(line[Math.max(0, i - 1)]), nor(p)).normalize());
      for (const [ch, w, up] of [['strap', 0.4, 0], ['stripe', 0.13, 0.05]] as const) sheet(k.sink(ch), 44, 8, (u, v, out) => { const i = Math.round(v * 44), q = u * TAU; out.copy(line[i]).addScaledVector(side[i], Math.cos(q) * r * w).addScaledVector(nor(line[i]), Math.sin(q) * r * 0.1 + r * up); }, () => s, (p) => { let b = 0, best = 1e9; line.forEach((e, i) => { const d = e.distanceToSquared(p); if (d < best) (best = d), (b = i); }); return p.clone().sub(line[b]).addScaledVector(nor(line[b]), r * 0.001); }, true);
      k.sides((g) => { const b = on(g, Math.PI, 1.5, 0.12); k.cord('frame', [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]].map(([u, v]) => b.clone().add(new Vector3(0, v * r * 0.5, u * r * 0.2))), r * 0.07, s, { cols: 5 }); });
    },
  },
  {
    id: 'turtle-spectacles', label: 'Reading spectacles', slot: 'face', about: 'Half an inch of glass in gold wire, far down on the nose. The newspaper is from last year, but so is the news.',
    channels: { gold: metal('#d3a43c'), glass: { kind: 'glass', color: '#cfe6ea', opacity: 0.22 }, bead: { kind: 'plastic', color: '#8a3b45' } },
    build(k) {
      const { h, hs, m, skull: q } = formOf(k.traits), s = k.on('Head'), r = 0.0215 * hs, zz = Math.max(0.092, m - 0.034), top = k.flesh.hit(h(0, 0.0, zz), [0, 1, 0]) ?? v3(h(0, 0.04, zz)), Zs = new Vector3(0.24, 0.2, 1).normalize(), x = new Vector3().crossVectors(UP, Zs).normalize(), y = new Vector3().crossVectors(Zs, x);
      const c = new Vector3(r * 1.2, top.y - r * 0.12, top.z + r * 0.75), on = (g: number, a: number, R: number, d = 0) => { const p = c.clone().addScaledVector(x, Math.cos(a) * R * r).addScaledVector(y, Math.sin(a) * R * r * 0.92).addScaledVector(Zs, d * r); p.x *= g; return p; };
      k.sides((g) => {
        sweep(k.sink('gold'), loop(k.n(26), (a) => on(g, a, 1)), r * 0.095, s, { closed: true, cols: 7 });
        sheet(k.sink('glass'), 3, k.n(26), (u, v, out) => { out.copy(on(g, u * TAU, 0.97 * Math.max(0.01, v), 0.12 * (1 - v * v))); }, () => s, Zs.clone().setX(Zs.x * g), true);
        // the side goes back over the eye and hooks behind the brow
        const a = on(g, 0.5, 1.02), brow = k.flesh.hit(h(0, 0.047, 0.06), [g, 0.12, 0]) ?? v3(h(0.05 * g, 0.05, 0.06)), end = k.flesh.hit(h(0, 0.034, -0.004), [g, 0, 0]) ?? v3(h(0.05 * g * q, 0.034, 0)), o = new Vector3(g * r * 0.2, 0, 0);
        k.bead('gold', a, r * 0.14, s, { rows: 5, cols: 7 });
        k.cord('gold', [a, a.clone().lerp(brow, 0.5).add(new Vector3(g * r * 0.35, r * 0.1, 0)), brow.clone().add(o), end.clone().add(o), end.clone().add(new Vector3(g * r * 0.12, -r * 0.7, -r * 0.35))], r * 0.075, s, { cols: 6 });
        k.bead('bead', end.clone().add(new Vector3(g * r * 0.14, -r * 0.75, -r * 0.35)), r * 0.16, s, { rows: 5, cols: 7 });
      });
      const a = on(1, Math.PI * 0.86, 1), b = new Vector3(0, top.y + r * 0.2, top.z + r * 0.62);
      k.cord('gold', [a, a.clone().lerp(b, 0.5).add(new Vector3(0, r * 0.14, 0)), b, a.clone().lerp(b, 0.5).add(new Vector3(0, r * 0.14, 0)).multiply(new Vector3(-1, 1, 1)), a.clone().multiply(new Vector3(-1, 1, 1))], r * 0.1, s, { cols: 6 });
    },
  },
  {
    id: 'turtle-bowtie', label: 'Bow tie', slot: 'neck', about: 'A starched collar and a spotted bow. When he draws in his head he looks like a parcel for somebody.',
    channels: { collar: cloth_('#f6f1e6'), silk: cloth_('#2f5d8c'), dot: cloth_('#f0d9a0') },
    build(k) {
      const a = k.collar(), r = a.r, t = r * 0.07, ring = k.strap('collar', a.at, a.ahead, { wide: r * 0.5, thick: t, lie: true, skin: k.neckAt }), n = ring.length, low = ring[Math.round(n / 2)], s = k.neckAt(low.p), z = low.n.clone().addScaledVector(a.ahead, 0.45).normalize(), x = new Vector3(1, 0, 0), y = new Vector3().crossVectors(z, x).normalize(), c = low.p.clone().addScaledVector(z, r * 0.22);
      k.strap('silk', a.at.clone().addScaledVector(a.ahead, -r * 0.04), a.ahead, { wide: r * 0.2, thick: t * 0.8, off: t * 1.5, skin: k.neckAt });
      const B = 1.3, P = (u: number, v: number, w = 0) => c.clone().addScaledVector(x, u * r * B).addScaledVector(y, v * r * B).addScaledVector(z, w * r * B);
      k.sides((g) => {
        // the points of the collar, and the bow: pinched in the middle and full towards its ends
        board(k, 'collar', (g > 0 ? [[0.12, 0.2], [0.18, -0.34], [0.72, 0.16]] : [[-0.12, 0.2], [-0.72, 0.16], [-0.18, -0.34]]).map(([u, v]) => P(u, v, -0.02)), t * 0.8, s);
        for (const f of [1, -1]) sheet(k.sink('silk'), 10, 10, (u, v, out) => { const e = u * 2 - 1, w = lerp(0.12, 0.42, smoothstep(0, 0.85, v)) * (1 - 0.08 * v); out.copy(P(g * v * (1.02 - 0.12 * (1 - e * e)), e * w, 0.12 + f * 0.14 * Math.sin(Math.PI * Math.min(1, v * 1.02)) ** 0.7 * (1 - e ** 4) + 0.035 * Math.cos(e * 7) * (1 - v) * f)); }, () => s, z.clone().multiplyScalar(f));
        for (const [u, v] of [[0.36, 0.1], [0.42, -0.14], [0.62, 0.2], [0.66, -0.06], [0.64, -0.29], [0.86, 0.08], [0.86, -0.2]]) k.bead('dot', P(g * u, v, 0.125 + 0.14 * Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.7 * (1 - (v / 0.42) ** 4)), [r * 0.075, r * 0.075, r * 0.026], s, { rows: 4, cols: 8, turn: [35, 0, 0] });
      });
      k.bead('silk', P(0, 0, 0.16), [r * 0.2, r * 0.25, r * 0.17], s, { rows: 7, cols: 10 });
    },
  },
  {
    id: 'turtle-racer', label: 'Racing number', slot: 'body', about: 'Number seven, a chequered hem and two stripes that are good for at least a tenth of a mile an hour.',
    channels: { cloth: cloth_('#d23b2c'), stripe: cloth_('#f5f0e2'), plate: cloth_('#f5f0e2'), ink: cloth_('#22222a'), check: { kind: 'check', color: '#26262c' }, strap: leather('#3a3a42'), hook: metal('#c9ccd2') },
    build(k) {
      const { F, s, z0, u } = bed(k), S = F.S, d = 0.5 * S.L, mid = z0 * 0.5, on = (p: Vector3, part: string) => part === 'shell' || part === 'rim', side = (p: Vector3) => p.y - rimAt(F, p.z) - 0.2 * S.dome;
      const lines = k.shell('cloth', 0.005 * u, (p, part) => (on(p, part) ? Math.min(d - Math.abs(p.z - mid), side(p)) : -1), { even: 2 });
      for (const l of lines) k.hem('check', l, [0.0042 * u, 0.011 * u]);
      for (const g of [1, -1]) k.shell('stripe', 0.0075 * u, (p, part) => (on(p, part) ? Math.min(d - 0.004 - Math.abs(p.z - mid), 0.012 * u - Math.abs(g * p.x - 0.03 * u)) : -1), { even: 2 });
      for (const g of [1, -1]) {
        const a = 57 * DEG, p = k.flesh.hit([0, F.rim, mid], [Math.sin(a) * g, Math.cos(a) * (S.dome / 0.2), 0], 2, true) ?? new Vector3(g * S.W * 0.8, F.rim, mid), R = Math.min(0.076 * u, d * 0.72);
        // (a plate of tin: it stays round over whatever the cloth lies on)
        const n = new Vector3(Math.sin(a) * g, Math.cos(a) * 1.15, 0).normalize(), x = UP.clone().cross(n).normalize(), y = new Vector3().crossVectors(n, x), ring_ = loop(16, (q) => p.clone().addScaledVector(x, Math.cos(q) * R).addScaledVector(y, Math.sin(q) * R)).map((q) => k.flesh.onto(q, true).p.sub(p).dot(n)), off = Math.max(0, ...ring_) + 0.0105 * u, deep_ = off - Math.min(...ring_) - 0.004 * u, P = (i: number, j: number, h = 0) => p.clone().addScaledVector(x, i * R).addScaledVector(y, j * R).addScaledVector(n, off + h);
        board(k, 'plate', loop(k.n(36), (q) => P(Math.cos(q), Math.sin(q))), deep_, s);
        sweep(k.sink('ink'), loop(k.n(36), (q) => P(Math.cos(q), Math.sin(q))), 0.0045 * u, s, { closed: true, cols: 7 });
        const line = (q: [number, number][], up: Vector3) => k.cord('ink', q.map(([i, j]) => P(i, j, 0.0004 * u)), [0.12 * R, 0.0022 * u], s, { cols: 6, up });
        line([[-0.44, 0.5], [0, 0.5], [0.44, 0.5]], y);
        line([[0.4, 0.52], [0.14, 0.12], [-0.03, -0.25], [-0.1, -0.6]], x);
        line([[-0.24, -0.04], [0.05, -0.04], [0.32, -0.04]], y);
        for (const e of [0.62, -0.62]) { const zz = mid + e * d, y = rimAt(F, zz) + 0.24 * S.dome, q = k.flesh.hit([0, y, zz], [g, 0, 0], 2, true); if (q) lash(k, 'strap', 'hook', q.add(new Vector3(g * 0.006, 0, 0)), zz, 0.016 * u, 0.003 * u); }
      }
    },
  },
  {
    id: 'turtle-cosy', label: 'Knitted cosy', slot: 'body', about: 'Crocheted round and round from what was left in the basket. It goes over teapots as well.',
    channels: { middle: knit('#e7b33f'), rose: knit('#c94f4a'), cream: knit('#f1e6cc'), sea: knit('#3f7f8a'), pompon: { ...knit('#e7b33f'), ink: false } },
    build(k) {
      const { F, s, u, top, z0 } = bed(k), S = F.S, far = (p: Vector3) => { const H = horn(F, p.x, Math.max(p.y, rimAt(F, p.z)), p.z); return Math.hypot(H.X / F.Wa, H.Y / F.La); }, size = (F.Wa + F.La) / 2;
      const rib = (p: Vector3) => 0.0075 * u + 0.0014 * Math.sin(Math.atan2(p.x / S.W, p.z / S.L) * 40), rings: [string, number, number][] = [['middle', -1, 0.2], ['rose', 0.2, 0.38], ['cream', 0.38, 0.54], ['sea', 0.54, 0.7], ['rose', 0.7, 0.86], ['cream', 0.86, 1.2]];
      let edge_: ReturnType<Kit['shell']> = [];
      rings.forEach(([ch, a, b], i) => {
        const last = i === rings.length - 1;
        const lines = k.shell(ch, rib, (p, part) => { if (part !== 'shell' && part !== 'rim') return -1; const q = far(p); return Math.min((q - a) * size, last ? p.y - rimAt(F, p.z) + 0.002 : (b - q) * size); }, { even: 1 });
        // (each round is held to the last with a row of stitches)
        if (last) edge_ = lines.filter((l) => l.reduce((m, q) => m + q.p.y - rimAt(F, q.p.z), 0) / l.length < 0.02);
        else for (const l of lines) if (l.length > 8 && far(l[0].p) > (a + b) / 2) k.hem(rings[i + 1][0], l, 0.0042 * u);
      });
      // a border of shells along the edge
      for (const l of edge_) {
        k.hem('sea', l, 0.0065 * u);
        let run = 0, turn = 0;
        for (let i = 1; i < l.length; i++) { run += l[i].p.distanceTo(l[i - 1].p); if (run > 0.034 * u) { run = 0; const o = l[i].p.clone().setY(0).normalize(); k.bead(turn++ % 2 ? 'sea' : 'middle', l[i].p.clone().addScaledVector(o, 0.005 * u).add(new Vector3(0, -0.006 * u, 0)), [0.0165 * u, 0.015 * u, 0.0165 * u], l[i].skin, { rows: 5, cols: 8 }); } }
      }
      const c = new Vector3(0, top + 0.03 * u, z0), R = 0.042 * u;
      k.bead('middle', c, R * 0.92, s, { rows: 8, cols: 12 });
      for (let i = 0; i < 44; i++) { const y = 1 - (i + 0.5) / 25, q = i * 2.39996, e = Math.sqrt(Math.max(0, 1 - y * y)); if (y < -0.75) break; const d = new Vector3(Math.cos(q) * e, y, Math.sin(q) * e); k.lock(c.clone().addScaledVector(d, R * 0.6), d, { len: R * 0.62, wide: R * 0.24, thick: 0.9, belly: 0.55, points: 4, skin: s, sink: 'pompon' }); }
    },
  },
  {
    id: 'turtle-garden', label: 'Garden', slot: 'back', about: 'An apple tree, a pond, three cabbages and a bed of flowers. Watered whenever it rains, moved into the sun by itself.',
    channels: { grass: felt('#6f9c4b'), stone: { kind: 'plastic', color: '#a9a398' }, soil: felt('#5a3d2a'), wood: leather('#7a5534'), leaf: { ...felt('#4b7f3d'), ink: false }, crown: felt('#5d9446'), fruit: { kind: 'plastic', color: '#d23f33' }, petal: { ...cloth_('#f2e9f0'), ink: false }, bloom: { ...cloth_('#e2744f'), ink: false }, eye: { ...felt('#e9b63a'), ink: false }, water: { kind: 'glass', color: '#4f9fb4', opacity: 0.85 }, cabbage: { ...felt('#a9c777'), ink: false } },
    build(k) {
      const { s, u, at } = bed(k, 1.36), W = 0.125 * u, D = 0.165 * u, rise = (x: number, z: number) => { const e = Math.hypot(x / W, z / D); return 0.022 * u * Math.sqrt(Math.max(0, 1 - e ** 4)) + 0.0025 * u * Math.sin(x * 60 / u + 1) * Math.sin(z * 47 / u) * (e < 0.9 ? 1 : 0); }, P = (x: number, z: number, up = 0) => at(x * u, z * u, rise(x * u, z * u) + up * u), rows = 9, cols = k.n(40);
      sheet(k.sink('grass'), rows, cols, (a, v, out) => { const e = Math.max(0.012, Math.sin((v * Math.PI) / 2)), x = Math.cos(a * TAU) * e * W, z = Math.sin(a * TAU) * e * D; out.copy(at(x, z, v > 0.99 ? -0.006 * u : rise(x, z))); }, () => s, UP, true);
      // a dry wall round it
      const n = 26;
      for (let i = 0; i < n; i++) { const a = (i / n) * TAU, j = 0.5 + 0.5 * Math.sin(i * 7.3), p = at(Math.cos(a) * W * 1.03, Math.sin(a) * D * 1.03, (0.004 + 0.004 * j) * u); lump(k, 'stone', p, [(0.0165 + 0.004 * j) * u, (0.0125 + 0.005 * j) * u, 0.0145 * u], s, i, 1); }
      // the tree: a crooked trunk, a crown of leaves in lumps, apples
      const root = P(-0.035, -0.055, -0.004), T = (x: number, y: number, z: number) => root.clone().add(new Vector3(x * u, y * u, z * u));
      k.cord('wood', [T(0, 0, 0), T(0.006, 0.035, 0.002), T(-0.003, 0.07, 0.004), T(0.004, 0.115, 0)], (f) => (0.0125 - 0.0065 * f) * u, s, { cols: 9 });
      k.cord('wood', [T(-0.002, 0.06, 0.003), T(0.02, 0.085, 0.01), T(0.036, 0.1, 0.014)], (f) => (0.006 - 0.0025 * f) * u, s, { cols: 7 });
      for (const [x, z] of [[0.018, 0.008], [-0.017, 0.006], [0.002, -0.019]]) k.cord('wood', [T(x * 0.3, 0.014, z * 0.3), T(x, 0.002, z), T(x * 1.5, -0.006, z * 1.5)], (f) => (0.0055 - 0.003 * f) * u, s, { cols: 6 });
      const crown: [number, number, number, number][] = [[0, 0.142, 0, 0.046], [0.036, 0.118, 0.014, 0.034], [-0.036, 0.122, 0.006, 0.034], [0.004, 0.122, 0.036, 0.032], [0.002, 0.12, -0.035, 0.034], [0.012, 0.175, 0.006, 0.03]];
      crown.forEach(([x, y, z, r], i) => {
        const c = T(x, y, z);
        lump(k, 'crown', c, [r * u, r * 0.86 * u, r * u], s, i, 1.3);
        for (let j = 0; j < 13; j++) { const v = 0.95 - (j / 13) * 1.35, q = j * 2.4 + i, e = Math.sqrt(Math.max(0, 1 - v * v)), d = new Vector3(Math.cos(q) * e, v, Math.sin(q) * e); k.lock(c.clone().addScaledVector(d, r * 0.9 * u), new Vector3(-d.z, -0.55, d.x).addScaledVector(d, 0.42), { len: r * 0.62 * u, wide: r * 0.27 * u, thick: 0.3, belly: 0.55, points: 4, droop: 0.15, skin: s, sink: 'leaf' }); }
      });
      for (const [x, y, z] of [[0.056, 0.105, 0.035], [-0.05, 0.108, 0.034], [0.02, 0.112, 0.066], [-0.066, 0.122, -0.012], [0.046, 0.14, 0.03], [-0.016, 0.15, 0.043], [0.03, 0.11, -0.058]]) { const p = T(x, y, z); k.bead('fruit', p, 0.0085 * u, s, { rows: 6, cols: 9 }); k.cord('wood', [p.clone().add(new Vector3(0, 0.007 * u, 0)), p.clone().add(new Vector3(-x * 0.1 * u, 0.016 * u, 0))], 0.0013 * u, s, { cols: 4 }); }
      // the pond, with a lily on it
      const c = P(0.052, 0.045, 0.003), pond = loop(k.n(20), (a) => P(0.052 + Math.cos(a) * 0.034 * (1 + 0.1 * Math.sin(2 * a)), 0.045 + Math.sin(a) * 0.044, 0)), ys = pond.map((p) => p.y), level = Math.max(...ys) + 0.001 * u, foot = Math.min(...ys) - 0.004 * u;
      board(k, 'water', pond.map((p) => p.clone().setY(level)).reverse(), level - foot, s);
      // (it is level and the hill is not: the stones are higher on the side where it falls away)
      pond.forEach((p, i) => { const m = Math.max(1, Math.round((level - p.y) / (0.0105 * u)) + 1); for (let j = 0; j < m; j++) if ((i + j) % 2 === 0) lump(k, 'stone', p.clone().setY(level + (0.002 - 0.0105 * j) * u), [0.0125 * u, 0.0068 * u, 0.0085 * u], s, i + j * 3, 0.8); });
      c.y = level + 0.0008 * u;
      k.bead('leaf', c.clone().add(new Vector3(-0.008 * u, 0, 0.008 * u)), [0.0115 * u, 0.0014 * u, 0.0115 * u], s, { rows: 4, cols: 12 });
      flower(k, 'petal', c.clone().add(new Vector3(0.008 * u, -0.001 * u, -0.006 * u)), UP, 0.004 * u, 0.011 * u, s, 2);
      // the bed: three ridges with cabbages, and flowers behind them
      for (const z of [0.045, 0.078, 0.108]) { const x0 = z > 0.1 ? 0.045 : 0.064; k.cord('soil', [P(-x0, z, 0), P(-x0 * 0.6, z, 0.003), P(-0.012, z, 0)], [0.006 * u, 0.0125 * u], s, { cols: 8, up: UP }); }
      for (const [x, z, r] of [[-0.052, 0.045, 0.014], [-0.026, 0.046, 0.0125], [-0.044, 0.078, 0.0145], [-0.018, 0.078, 0.012], [-0.03, 0.108, 0.0125]]) { const p = P(x, z, 0.008 + r * 0.45); k.bead('cabbage', p, r * 0.72 * u, s, { rows: 6, cols: 9 }); for (let i = 0; i < 8; i++) { const q = i * 2.4, d = new Vector3(Math.cos(q), 0.5 + 0.06 * i, Math.sin(q)); k.lock(p.clone().addScaledVector(d, r * 0.3 * u).add(new Vector3(0, -r * 0.35 * u, 0)), d, { len: r * 1.25 * u, wide: r * 0.6 * u, thick: 0.22, belly: 0.7, droop: -0.25, points: 4, skin: s, sink: i % 3 ? 'cabbage' : 'leaf' }); } }
      for (const [x, z, i] of [[0.062, -0.03, 0], [0.08, -0.05, 1], [0.05, -0.068, 2], [0.072, -0.085, 3], [0.044, -0.1, 4], [0.09, -0.012, 5], [0.012, 0.128, 6], [0.04, 0.12, 7]]) flower(k, i % 2 ? 'petal' : 'bloom', P(x, z, -0.002), new Vector3(0.25 * Math.sin(i * 2), 1, 0.25 * Math.cos(i * 3)), (0.026 + 0.006 * (i % 3)) * u, 0.0185 * u, s, i);
      for (let i = 0; i < 26; i++) { const a = i * 2.4, e = 0.35 + 0.55 * ((i * 0.618) % 1), x = Math.cos(a) * e * 0.12, z = Math.sin(a) * e * 0.155; if ((x > 0.01 && Math.hypot((x - 0.052) / 0.045, (z - 0.045) / 0.055) < 1) || (x < 0 && z > 0.02)) continue; const p = P(x, z, -0.002); for (const g of [-0.4, 0.1, 0.5]) k.lock(p, new Vector3(Math.sin(a) * g, 1, Math.cos(a) * g), { len: (0.017 + 0.006 * (i % 3)) * u, wide: 0.0032 * u, thick: 0.6, points: 3, droop: 0.2, skin: s, sink: 'leaf' }); }
    },
  },
  {
    id: 'turtle-house', label: 'Cottage', slot: 'back', about: 'Timber and plaster, a round door and a ladder down the front. He has a house already; this one is let.',
    channels: { plaster: cloth_('#f0e3c6'), timber: leather('#5e3d28'), shingle: felt('#b4523a'), ridge: felt('#8a3b2b'), stone: { kind: 'plastic', color: '#a39c90' }, brick: { kind: 'plastic', color: '#a85a44' }, door: leather('#3f7a6b'), window: { kind: 'glow', color: '#ffd978' }, brass: metal('#d3a43c'), rope: straw('#cdb077'), bloom: cloth_('#e2744f'), leaf: felt('#5f8a42'), strap: leather('#6d4a30') },
    build(k) {
      const { F, s, z0, u, at, low, top } = bed(k, 1.36), w = 0.064 * u, d = 0.08 * u, H = 0.074 * u, y0 = top + 0.006 * u, dn = low(w * 1.12, d * 1.1) - 0.012 * u, B = (ch: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, r: V3 = [0, 0, 0]) => box(k.sink(ch), xf([x, y, z0 + z], r), [sx, sy, sz], s), p3 = (x: number, y: number, z: number) => new Vector3(x, y, z0 + z);
      // a footing of field stones down to the shell, whatever its slope
      B('stone', 0, (y0 + dn) / 2, 0, w * 2.16, y0 - dn, d * 2.12);
      for (let i = 0; i < 24; i++) { const f = i / 24, e = f * 4, c = Math.floor(e), v = (e - c) * 2 - 1, x = [v, 1, -v, -1][c] * w * 1.14, z = [1, -v, -1, v][c] * d * 1.12, g = at(x, z); lump(k, 'stone', g.setY(Math.max(g.y, y0 - 0.034 * u) + 0.002 * u), [0.0145 * u, 0.0115 * u, 0.0145 * u], s, i, 0.9); }
      B('plaster', 0, y0 + H / 2, 0, w * 2, H, d * 2);
      // the gables, then the timber: posts, rails and braces that stand out a little
      const R = 0.066 * u, over = 0.02 * u;
      for (const g of [1, -1]) { board(k, 'plaster', [p3(-w * g, y0 + H, d * g), p3(w * g, y0 + H, d * g), p3(0, y0 + H + R, d * g)], 0.004 * u, s); }
      const T = 0.0095 * u, o = 0.0024 * u;
      for (const x of [1, -1]) for (const z of [1, -1]) B('timber', x * (w - T / 2 + o), y0 + H / 2, z * (d - T / 2 + o), T, H, T);
      for (const y of [T * 0.4, H - T * 0.4]) { for (const x of [1, -1]) B('timber', x * (w - T / 2 + o), y0 + y, 0, T, T * 0.9, d * 2); for (const z of [1, -1]) B('timber', 0, y0 + y, z * (d - T / 2 + o), w * 2, T * 0.9, T); }
      for (const z of [1, -1]) { B('timber', 0, y0 + H + R * 0.42, z * (d - T / 2 + o), T * 0.8, R * 0.8, T); for (const x of [1, -1]) k.cord('timber', [p3(x * w * 0.92, y0 + H, z * (d + o * 0.4)), p3(0, y0 + H + R * 0.94, z * (d + o * 0.4))], [T * 0.4, T * 0.45], s, { cols: 5 }); }
      for (const x of [1, -1]) for (const z of [1, -1]) k.cord('timber', [p3(x * (w + o * 0.3), y0 + T * 0.6, z * d * 0.88), p3(x * (w + o * 0.3), y0 + H * 0.62, z * d * 0.5)], [T * 0.34, T * 0.4], s, { cols: 5 });
      // the roof: courses of shingles, each lying on the one below
      const slope = Math.atan2(R, w), L = (w + over) / Math.cos(slope), rows = 5, nz = 7, ridge = y0 + H + R + 0.004 * u;
      k.sides((g) => {
        const dir = new Vector3(g * Math.cos(slope), -Math.sin(slope), 0), n = new Vector3(g * Math.sin(slope), Math.cos(slope), 0), Q = (v: number, z: number, up: number) => p3(0, ridge, z).addScaledVector(dir, v * L).addScaledVector(n, up);
        for (let i = 0; i < rows; i++) for (let j = 0; j < nz + (i % 2); j++) {
          const zw = (2 * (d + over)) / nz, a = Math.max(-(d + over), -(d + over) + (j - (i % 2) * 0.5) * zw), b = Math.min(d + over, -(d + over) + (j + 1 - (i % 2) * 0.5) * zw), gap = zw * 0.045, v1 = (i + 1) / rows + 0.02 * Math.sin(j * 5 + i * 3), v0 = Math.max(0, i / rows - 0.06), t = 0.0062 * u, c = zw * 0.2;
          const pts = [Q(v0, a + gap, t * 0.35), Q(v1 - c / L, a + gap, t * 1.45), Q(v1, a + gap + c, t * 1.6), Q(v1, b - gap - c, t * 1.6), Q(v1 - c / L, b - gap, t * 1.45), Q(v0, b - gap, t * 0.35)];
          board(k, (i * 3 + j) % 7 === 2 ? 'ridge' : 'shingle', g > 0 ? pts : pts.reverse(), t, s);
        }
        for (const z of [1, -1]) k.cord('timber', [Q(0.02, z * (d + over * 0.96), -0.004 * u), Q(1, z * (d + over * 0.96), -0.004 * u)], [T * 0.3, T * 0.6], s, { cols: 5, up: n });
      });
      for (let i = 0; i < 7; i++) { const z = lerp(-1, 1, (i + 0.5) / 7) * (d + over); lathe(k.sink('ridge'), [[0.0001, -0.5], [0.86, -0.5], [1, -0.4], [1.08, 0.46], [0.9, 0.5], [0.0001, 0.5]], new Matrix4().makeTranslation(0, ridge + 0.001 * u, z0 + z).multiply(new Matrix4().makeRotationX(Math.PI / 2)).scale(new Vector3(0.0125 * u, (2.12 * (d + over)) / 7, 0.0115 * u)), s, { cols: 10 }); }
      // the chimney, with a pot
      const cx = -w * 0.5, cz = -d * 0.45, cy = ridge + 0.022 * u;
      B('brick', cx, cy - 0.034 * u, cz, 0.026 * u, 0.068 * u, 0.026 * u); B('stone', cx, cy + 0.001 * u, cz, 0.033 * u, 0.007 * u, 0.033 * u);
      for (let i = 0; i < 3; i++) B('stone', cx, cy - (0.01 + i * 0.011) * u, cz, 0.0268 * u, 0.0014 * u, 0.0268 * u);
      lathe(k.sink('brick'), [[0.55, 0], [0.72, 0.1], [0.62, 0.9], [0.8, 1], [0.62, 1.04], [0.5, 0.8]], new Matrix4().makeTranslation(cx, cy + 0.004 * u, z0 + cz).scale(new Vector3(0.0135 * u, 0.018 * u, 0.0135 * u)), s, { cols: 12 });
      // the door in front, round above, with a step; a window beside it, one in the gable and two on each side
      const front = d + o, arch = (x: number, y: number, r: number, h: number, z: number, n = 10) => [p3(x - r, y, z), p3(x + r, y, z), ...Array.from({ length: n + 1 }, (_, i) => p3(x + Math.cos((i / n) * Math.PI) * r, y + h - r + Math.sin((i / n) * Math.PI) * r, z))], dr = 0.0175 * u, dh = 0.054 * u, dx = -w * 0.32;
      board(k, 'door', arch(dx, y0 + 0.003 * u, dr, dh, front + 0.002 * u), 0.004 * u, s);
      k.cord('timber', arch(dx, y0 + 0.003 * u, dr * 1.12, dh * 1.03, front + 0.0026 * u).slice(1).concat([p3(dx - dr * 1.12, y0 + 0.003 * u, front + 0.0026 * u)]), 0.0032 * u, s, { cols: 6 });
      for (const x of [-0.36, 0, 0.36]) k.cord('timber', [p3(dx + x * dr, y0 + 0.005 * u, front + 0.0022 * u), p3(dx + x * dr, y0 + dh * (0.93 - 0.3 * x * x), front + 0.0022 * u)], 0.0007 * u, s, { cols: 4 });
      k.bead('brass', p3(dx + dr * 0.62, y0 + dh * 0.46, front + 0.0045 * u), 0.003 * u, s, { rows: 5, cols: 8 });
      B('stone', dx, y0 + 0.0005 * u, d * 1.1, dr * 2.7, 0.006 * u, 0.016 * u);
      const pane = (M: Matrix4, r: number, h: number) => {
        const q = (x: number, y: number, z: number) => new Vector3(x * u, y * u, z * u).applyMatrix4(M);
        board(k, 'window', [q(-r, -h, 0.0012), q(r, -h, 0.0012), q(r, h, 0.0012), q(-r, h, 0.0012)], 0.002 * u, s);
        k.cord('timber', [q(-r, -h, 0.002), q(r, -h, 0.002), q(r, h, 0.002), q(-r, h, 0.002), q(-r, -h, 0.002)], 0.0021 * u, s, { cols: 5 });
        k.cord('timber', [q(0, -h, 0.0022), q(0, h, 0.0022)], 0.0012 * u, s, { cols: 4 }); k.cord('timber', [q(-r, 0, 0.0022), q(r, 0, 0.0022)], 0.0012 * u, s, { cols: 4 });
      };
      pane(xf([w * 0.45, y0 + H * 0.56, z0 + front]), 0.012, 0.0135);
      pane(xf([0, y0 + H + R * 0.36, z0 + front + 0.001 * u]), 0.0085, 0.0085);
      k.sides((g) => { for (const z of [0.5, -0.5]) pane(xf([g * (w + o * 0.6), y0 + H * 0.56, z0 + z * d], [0, 90 * g, 0]), 0.012, 0.0135); });
      // a box of flowers under the front window
      B('timber', w * 0.45, y0 + H * 0.33, d + 0.007 * u, 0.034 * u, 0.0085 * u, 0.011 * u);
      for (let i = 0; i < 5; i++) { const p = p3(w * 0.45 + (i - 2) * 0.0068 * u, y0 + H * 0.33 + (0.0085 + 0.003 * (i % 2)) * u, d + (0.007 + 0.003 * (i % 2)) * u); k.bead('leaf', p.clone().add(new Vector3(0, -0.003 * u, 0)), 0.0052 * u, s, { rows: 4, cols: 6 }); k.bead('bloom', p.clone().add(new Vector3(0, 0.002 * u, 0.002 * u)), 0.0038 * u, s, { rows: 4, cols: 6 }); }
      // the ladder: two ropes over the front of the shell with rungs between them
      const ends = [d * 1.16, F.S.L * 0.985 - z0], rail = (x: number) => Array.from({ length: 13 }, (_, i) => { const z = lerp(ends[0], ends[1], i / 12); return i ? at(x, z, 0.006 * u) : p3(x, y0 + 0.004 * u, z); }), a = smooth(rail(dx - dr * 0.95), 48), b = smooth(rail(dx + dr * 0.95), 48);
      for (const r of [a, b]) sweep(k.sink('rope'), r, 0.0028 * u, s, { cols: 6, caps: true });
      let run = 0; for (let i = 1; i <= 48; i++) { run += a[i].distanceTo(a[i - 1]); if (run > 0.021 * u) { run = 0; const x = b[i].clone().sub(a[i]).multiplyScalar(0.14); k.cord('timber', [a[i].clone().sub(x), a[i].clone().lerp(b[i], 0.5), b[i].clone().add(x)], 0.0036 * u, s, { cols: 6 }); } }
      for (const g of [1, -1]) for (const z of [0.72, -0.72]) lash(k, 'strap', 'brass', p3(g * w * 1.1, y0 - 0.004 * u, z * d), z0 + z * d * 1.5, 0.016 * u, 0.003 * u);
    },
  },
  {
    id: 'turtle-lantern', label: 'Mossy stone lantern', slot: 'back', about: 'It stood in the garden, and so did he, for so long that nobody can say any more who was put on whom. Lit at dusk.',
    channels: { stone: { kind: 'plastic', color: '#9c9a90' }, dark: { kind: 'plastic', color: '#77766e' }, light: { kind: 'glow', color: '#ffc861' }, moss: felt('#6d8f43'), fern: felt('#54803f'), cap: { kind: 'plastic', color: '#c9583f' }, stalk: { kind: 'plastic', color: '#efe3c8' } },
    build(k) {
      const { s, z0, u, at, low, top } = bed(k, 1.3), r = 0.062 * u, dn = low(r * 1.3, r * 1.3) - 0.01 * u, hex = (p: Vector3, q: number, sharp = 1) => { const a = ((q % (TAU / 6)) + TAU / 6) % (TAU / 6), f = lerp(1, Math.cos(Math.PI / 6) / Math.cos(a - Math.PI / 6), sharp); p.x *= f; p.z *= f; }, M = (y: number) => new Matrix4().makeTranslation(0, y, z0).scale(new Vector3(u, u, u)), cols = 36;
      const y0 = top + 0.004 * u, turn_ = (ch: string, y: number, prof: [number, number][], up = 0) => lathe(k.sink(ch), prof, M(y), s, { cols, warp: (p, q) => { const e = Math.hypot(p.x, p.z); hex(p, q); if (up) { const c = Math.abs(((q / (TAU / 6)) % 1 + 1) % 1 - 0.5) * 2; p.y += up * c ** 6 * smoothstep(0.045, 0.085, e); } } });
      // two steps down to the shell, the post with a ring round it, the table, the box for the light, the roof
      turn_('stone', y0, [[0.088, (dn - y0) / u], [0.088, 0.0], [0.082, 0.006], [0.001, 0.006]]);
      turn_('stone', y0, [[0.066, 0.0], [0.066, 0.016], [0.058, 0.023], [0.036, 0.026], [0.001, 0.026]]);
      lathe(k.sink('stone'), [[0.034, 0.024], [0.029, 0.034], [0.024, 0.046], [0.025, 0.052], [0.03, 0.055], [0.03, 0.062], [0.025, 0.065], [0.024, 0.078], [0.03, 0.088]], M(y0), s, { cols: 20 });
      turn_('stone', y0, [[0.001, 0.086], [0.03, 0.086], [0.05, 0.096], [0.058, 0.098], [0.058, 0.108], [0.052, 0.112], [0.001, 0.112]]);
      const b0 = 0.112, bh = 0.042;
      turn_('light', y0, [[0.0335, b0], [0.0335, b0 + bh]]);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU, b = a + TAU / 6, C = (q: number, R: number, y: number) => new Vector3(Math.cos(q) * R * u, y0 + y * u, z0 + Math.sin(q) * R * u);
        k.cord('stone', [C(a, 0.04, b0 - 0.002), C(a, 0.04, b0 + bh + 0.002)], 0.0062 * u, s, { cols: 6 });
        // (three lights are open, the others are filled with a stone that has a moon cut in it)
        for (const y of [0.004, bh - 0.004]) k.cord('stone', [C(a, 0.0385, b0 + y), C(b, 0.0385, b0 + y)], 0.0042 * u, s, { cols: 5 });
        if (i % 2) { const p = C(a, 0.0365, b0), q = C(b, 0.0365, b0), n = new Vector3(Math.cos((a + b) / 2), 0, Math.sin((a + b) / 2)); board(k, 'dark', [q, p, p.clone().add(new Vector3(0, bh * u, 0)), q.clone().add(new Vector3(0, bh * u, 0))], 0.002 * u, s); const c = p.clone().lerp(q, 0.5).add(new Vector3(0, bh * 0.5 * u, 0)), x = q.clone().sub(p).normalize(), R = 0.0105 * u; board(k, 'light', loop(18, (w) => c.clone().addScaledVector(x, -Math.cos(w) * R).add(new Vector3(0, Math.sin(w) * R, 0)).addScaledVector(n, 0.0012 * u)), 0.001 * u, s); }
      }
      turn_('stone', y0, [[0.03, 0.153], [0.07, 0.15], [0.092, 0.152], [0.096, 0.158], [0.09, 0.164], [0.062, 0.176], [0.036, 0.194], [0.02, 0.206], [0.001, 0.208]], 0.014);
      lathe(k.sink('stone'), [[0.016, 0.2], [0.019, 0.208], [0.012, 0.213], [0.017, 0.222], [0.019, 0.231], [0.013, 0.242], [0.004, 0.25], [0.001, 0.252]], M(y0), s, { cols: 16 });
      // moss where the rain stays, hanging over the edge of the roof on the side away from the sun
      const N = (q: number, R: number, y: number) => new Vector3(Math.cos(q) * R * u, y0 + y * u, z0 + Math.sin(q) * R * u);
      for (let i = 0; i < 15; i++) { const q = 0.6 + i * 0.27, e = 0.5 + 0.5 * Math.sin(i * 5.1), R = 0.078 - 0.03 * e, y = 0.163 + 0.018 * e; lump(k, 'moss', N(q, R, y + 0.001), [(0.0135 + 0.004 * e) * u, 0.0058 * u, 0.0135 * u], s, i, 0.8); if (i % 2) for (let j = 0; j < 3; j++) k.lock(N(q + j * 0.06, 0.083, 0.161), new Vector3(Math.cos(q) * 0.5, -1, Math.sin(q) * 0.5), { len: (0.017 + 0.009 * ((i * 0.37 + j * 0.3) % 1)) * u, wide: 0.0034 * u, thick: 0.7, points: 3, skin: s, sink: 'moss' }); }
      for (let i = 0; i < 22; i++) { const q = i * 2.4, e = (i * 0.618) % 1, R = lerp(0.07, 0.112, e) * u, p = at(Math.cos(q) * R, Math.sin(q) * R, 0.001 * u); lump(k, 'moss', p, [(0.015 + 0.006 * e) * u, 0.0085 * u, 0.016 * u], s, i, 0.9); }
      for (let i = 0; i < 7; i++) { const q = 0.9 + i * 0.9, p = at(Math.cos(q) * 0.094 * u, Math.sin(q) * 0.094 * u, 0.004 * u); for (let j = 0; j < 5; j++) { const w = q + (j - 2) * 0.55; k.lock(p, new Vector3(Math.cos(w) * 0.8, 1, Math.sin(w) * 0.8), { len: (0.036 - 0.004 * Math.abs(j - 2)) * u, wide: 0.0055 * u, thick: 0.25, belly: 0.45, droop: 0.45, points: 5, skin: s, sink: 'fern' }); } }
      for (const [q, R, h] of [[0.35, 0.1, 0.022], [0.62, 0.108, 0.015], [3.6, 0.1, 0.018]]) { const p = at(Math.cos(q) * R * u, Math.sin(q) * R * u), c = p.clone().add(new Vector3(0, h * u, 0)); k.cord('stalk', [p, c], 0.0036 * u, s, { cols: 7 }); lathe(k.sink('cap'), [[0.001, 0.1], [0.5, 0.02], [1, -0.12], [1.02, 0.02], [0.8, 0.45], [0.4, 0.7], [0.001, 0.76]], new Matrix4().makeTranslation(c.x, c.y, c.z).scale(new Vector3(h * 0.62 * u, h * 0.62 * u, h * 0.62 * u)), s, { cols: 14 }); for (let j = 0; j < 5; j++) k.bead('stalk', c.clone().add(new Vector3(Math.cos(j * 1.3) * h * 0.4 * u, h * 0.37 * u, Math.sin(j * 1.3) * h * 0.4 * u)), h * 0.075 * u, s, { rows: 4, cols: 6 }); }
    },
  },
  {
    id: 'turtle-parcels', label: 'Delivery', slot: 'back', about: 'Two boxes on a cushion, strapped down over the edge of the shell. It will be there on the day it is there.',
    channels: { box: felt('#c59660'), tape: cloth_('#e6cf9b'), label: cloth_('#f8f4ea'), ink: cloth_('#33302e'), small: felt('#a9c1c9'), twine: straw('#d8bd85'), cushion: cloth_('#4a6a5c'), strap: cloth_('#d9662f'), hook: metal('#c9ccd2') },
    build(k) {
      const { s, z0, u, low, top } = bed(k, 1.25), w = 0.082 * u, d = 0.098 * u, h = 0.092 * u, y0 = top + 0.012 * u, dn = low(w * 0.95, d * 0.95) - 0.008 * u, p3 = (x: number, y: number, z: number) => new Vector3(x, y, z0 + z);
      const round_ = (e: number) => (p: Vector3, q: number) => { const f = Math.pow(Math.pow(Math.abs(Math.cos(q)), e) + Math.pow(Math.abs(Math.sin(q)), e), -1 / e); p.x *= f; p.z *= f; };
      lathe(k.sink('cushion'), [[0.94, dn - y0], [0.98, (dn - y0) * 0.5], [1.03, -0.008 * u], [1.0, 0.002 * u], [0.9, 0.004 * u]], new Matrix4().makeTranslation(0, y0, z0).scale(new Vector3(w, 1, d)), s, { cols: 40, warp: round_(6) });
      sweep(k.sink('twine'), loop(40, (q) => { const p = new Vector3(Math.cos(q), 0, Math.sin(q)); round_(6)(p, q); return p3(p.x * w * 1.03, y0 - 0.006 * u, p.z * d * 1.03); }), 0.0028 * u, s, { closed: true, cols: 5 });
      const pack = (ch: string, M: Matrix4, W: number, H_: number, D: number) => { const q = (x: number, y: number, z: number) => new Vector3(x * W, y * H_, z * D).applyMatrix4(M), c = 0.035; box(k.sink(ch), M.clone().multiply(new Matrix4().makeTranslation(0, H_ / 2, 0)), [W * 2, H_, D * 2], s); return { q, c }; };
      const A = pack('box', xf([0, y0, z0]), w, h, d), t = 0.0016 * u;
      // the flaps meet under a strip of tape, that hangs down a little at both ends
      const tape = (q: typeof A.q, W: number) => { board(k, 'tape', [q(-W, 1, 1), q(W, 1, 1), q(W, 1, -1), q(-W, 1, -1)].map((p) => p.add(new Vector3(0, t, 0))), t, s); for (const g of [1, -1]) board(k, 'tape', (g > 0 ? [q(-W, 0.72, 1), q(W, 0.72, 1), q(W, 1.012, 1), q(-W, 1.012, 1)] : [q(W, 0.72, -1), q(-W, 0.72, -1), q(-W, 1.012, -1), q(W, 1.012, -1)]).map((p) => p.add(new Vector3(0, 0, g * t))), t, s); };
      tape(A.q, 0.2);
      for (const g of [1, -1]) k.cord('ink', [A.q(0.2 * g, 1.004, 1), A.q(0.2 * g, 1.004, -1)], 0.0006 * u, s, { cols: 4 });
      // on its side an address, and which way is up
      k.sides((g) => {
        const S = (z: number, y: number, o = 1) => A.q(g, y, -g * z).add(new Vector3(g * t * o, 0, 0));
        board(k, 'label', [S(-0.86, 0.34), S(-0.3, 0.34), S(-0.3, 0.82), S(-0.86, 0.82)], t, s);
        for (const [y, a, b] of [[0.7, -0.8, -0.4], [0.6, -0.8, -0.46], [0.5, -0.8, -0.38]]) k.cord('ink', [S(a, y, 1.2), S((a + b) / 2, y + 0.012, 1.2), S(b, y, 1.2)], 0.0014 * u, s, { cols: 4 });
        for (const z of [0.5, 0.74]) { k.cord('ink', [S(z, 0.3, 0.4), S(z, 0.62, 0.4)], 0.0021 * u, s, { cols: 5 }); board(k, 'ink', [S(z - 0.095, 0.6, 1), S(z + 0.095, 0.6, 1), S(z, 0.78, 1)], t, s); }
        k.cord('ink', [S(0.38, 0.24, 0.4), S(0.86, 0.24, 0.4)], 0.0018 * u, s, { cols: 5 });
      });
      // a smaller one on top, not quite straight, tied with string
      const Bm = xf([0.006 * u, y0 + h + 0.0045 * u, z0 - 0.012 * u], [0, 17, 0]), b = [0.05 * u, 0.052 * u, 0.058 * u], C = pack('small', Bm, b[0], b[1], b[2]), e = 0.0024 * u, str = (pts: [number, number, number][]) => { for (let i = 0; i < pts.length; i++) k.cord('twine', [C.q(...pts[i]), C.q(...pts[(i + 1) % pts.length])], e, s, { cols: 6 }); };
      str([[0, 0.01, 1.03], [0, 1.02, 1.03], [0, 1.02, -1.03], [0, 0.01, -1.03]]);
      str([[1.03, 0.01, 0], [1.03, 1.02, 0], [-1.03, 1.02, 0], [-1.03, 0.01, 0]]);
      const kn = C.q(0, 1.05, 0);
      k.bead('twine', kn, 0.0062 * u, s, { rows: 5, cols: 8 });
      for (const g of [1, -1]) { k.cord('twine', [[0, 0, 0], [0.018, 0.013, 0.006], [0.031, 0.009, 0.0], [0.02, 0.002, -0.007], [0, 0, 0]].map(([x, y, z]) => kn.clone().add(new Vector3(g * x * u, y * u, z * u * g + 0.003 * u * g))), e, s, { cols: 5 }); k.cord('twine', [kn.clone(), kn.clone().add(new Vector3(g * 0.008 * u, 0.001 * u, 0.017 * u)), kn.clone().add(new Vector3(g * 0.014 * u, -0.003 * u, 0.029 * u))], e, s, { cols: 5 }); }
      // two straps over the lower box, each with its ratchet, and hooks under the rim
      for (const z of [0.62, -0.62]) {
        const W = w + 0.0025 * u, T = 0.0026 * u, zz = z * d, sw = 0.017 * u;
        for (const g of [1, -1]) {
          board(k, 'strap', (g > 0 ? [[-1, 0], [-1, 1], [1, 1], [1, 0]] : [[-1, 1], [-1, 0], [1, 0], [1, 1]]).map(([a, y]) => p3(g * (W + T * 0.5), y0 + (y ? h + T : -0.004 * u), zz + (a * sw) / 2)).reverse(), T, s);
          lash(k, 'strap', 'hook', p3(g * W, y0 - 0.003 * u, zz), z0 + zz * 1.45, sw, T * 0.75);
        }
        board(k, 'strap', [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([x, a]) => p3(x * (W + T * 0.5), y0 + h + T, zz + (a * sw) / 2)), T, s);
        box(k.sink('hook'), xf([W + T, y0 + h * 0.86, z0 + zz], [0, 0, 0]), [0.007 * u, 0.02 * u, sw * 1.35], s);
        k.cord('hook', [-1, 1].map((a) => p3(W + T + 0.005 * u, y0 + h * 0.94, zz + a * sw * 0.75)), 0.0036 * u, s, { cols: 7 });
      }
    },
  },
  {
    id: 'turtle-warmers', label: 'Leg warmers', slot: 'feet', about: 'Four of them, striped, knitted to one pattern on four different evenings.',
    channels: { wool: knit('#d9663f'), stripe: knit('#f3e7cd'), hem: knit('#a8432b') },
    build(k) {
      const t = k.traits, F = formOf(t), feet = t.options.feet, pillar = feet === 'pillar';
      for (const g of [1, -1]) for (const [l, parts] of [[F.fore, ['arm', 'foot', 'flipper']], [F.hind, ['leg', 'foot', 'flipper']]] as [LimbJoints, string[]][]) {
        const a = v3(l.elbow), b = v3(l.wrist), fore = l === F.fore, d = b.clone().sub(a), len = d.length();
        if (pillar) a.set(b.x, l.elbow[1] + 0.004, b.z), b.y = 0.032, d.copy(b).sub(a);
        a.x *= g; b.x *= g; d.x *= g;
        const L = pillar ? d.length() : len, u = (p: Vector3) => p.clone().sub(a).dot(d) / d.lengthSq(), from = pillar ? 0.12 : 0.28, to = pillar ? 1 : fore ? 1.02 : 0.94, c = lerp(from, to, 0.4), e = lerp(from, to, 0.68), mine = (p: Vector3, part: string) => parts.includes(part) && p.x * g > 0 && p.z > 0 === fore && p.distanceTo(a.clone().lerp(b, clamp(u(p), 0, 1))) < 0.085 * (pillar ? t.body.feet * 0.5 + 0.5 : 1);
        const band = (ch: string, x: number, y: number, off: number) => k.shell(ch, off, (p, part) => (mine(p, part) ? Math.min(u(p) - x, y - u(p)) * L : -1), { even: 1 });
        const ends = [...band('wool', from, c, 0.0062), ...band('stripe', c, e, 0.0062), ...band('wool', e, to, 0.0062)];
        for (const q of ends) { const at = q.reduce((m, i) => m + u(i.p), 0) / q.length; if (Math.abs(at - from) < 0.12 || Math.abs(at - to) < 0.12) k.hem('hem', q, [0.0065, 0.0085]); else k.hem('wool', q, 0.0022); }
      }
    },
  },
  {
    id: 'turtle-slow', label: 'Slow vehicle', slot: 'tail', about: 'A reflecting triangle on two chains and a red lamp. The other traffic has asked for it.',
    channels: { edge: { kind: 'plastic', color: '#d3352b' }, field: { kind: 'plastic', color: '#f28a2e' }, steel: metal('#c9ccd2'), lamp: { kind: 'glow', color: '#ff4a35' }, dark: rubber('#2b2a2f') },
    build(k) {
      const { F, s, u } = bed(k), S = F.S, hang = k.flesh.hit([0, F.rim + 0.5 * S.dome, -0.3 * S.L], [0, 0.12, -1], 2, true) ?? new Vector3(0, F.rim + 0.5 * S.dome, -0.8 * S.L), rim = k.flesh.hit([0, F.rim, -0.3 * S.L], [0, 0, -1], 2, true) ?? new Vector3(0, F.rim, -S.L), R = 0.085 * u;
      // (it stands on the rim behind and leans on the shell)
      const y = new Vector3(0, 1, clamp((hang.z - rim.z) / Math.max(0.01, hang.y - rim.y + 0.06 * u), 0, 0.7)).normalize(), z = new Vector3(0, y.z, -y.y), x = new Vector3().crossVectors(y, z), o = rim.clone().addScaledVector(z, 0.013 * u).addScaledVector(y, 0.012 * u), P = (a: number, b: number, c = 0) => o.clone().addScaledVector(x, a * R).addScaledVector(y, b * R).addScaledVector(z, c * u);
      const tri = (r: number, c: number, cut: number) => { const V = [[-1, 0], [1, 0], [0, 1.732]].map(([a, b]) => [a * r, 0.577 + (b - 0.577) * r]); return V.flatMap(([a, b], i) => { const p = V[(i + 2) % 3], n = V[(i + 1) % 3]; return [[lerp(a, p[0], cut), lerp(b, p[1], cut)], [lerp(a, n[0], cut), lerp(b, n[1], cut)]]; }).map(([a, b]) => P(a, b, c)); };
      board(k, 'edge', tri(1, 0.003, 0.13), 0.006 * u, s);
      board(k, 'field', tri(0.6, 0.0045, 0.03), 0.004 * u, s);
      sweep(k.sink('steel'), tri(1.02, 0, 0.13), 0.0032 * u, s, { closed: true, cols: 6 });
      for (const [a, b] of [[-0.78, 0.13], [0.78, 0.13], [0, 1.5]]) k.bead('steel', P(a, b, 0.0035), [0.0045 * u, 0.0045 * u, 0.003 * u], s, { rows: 4, cols: 8 });
      // two chains from its corners up to hooks behind a plate
      k.sides((g) => {
        const a = P(g * 0.16, 1.62, 0), e = k.flesh.hit([0, F.rim, 0], [g * 0.34, (S.dome / S.L) * 1.25, -0.72], 2, true); if (!e) return;
        const n = k.flesh.normal(e.x, e.y, e.z, new Vector3(), undefined, true), c = curve([a, a.clone().lerp(e, 0.5).addScaledVector(n, 0.012 * u), e.clone().addScaledVector(n, 0.005 * u)]), len = a.distanceTo(e), m = Math.max(3, Math.round(len / (0.011 * u)));
        for (let i = 0; i < m; i++) { const f = (i + 0.5) / m, p = c(f), d = c(Math.min(1, f + 0.05)).sub(c(Math.max(0, f - 0.05))).normalize(), h = new Vector3(i % 2, 0.3, 1 - (i % 2)).cross(d).normalize(), l = (len / m) * 0.72; sweep(k.sink('steel'), loop(8, (q) => p.clone().addScaledVector(d, Math.cos(q) * l).addScaledVector(h, Math.sin(q) * l * 0.55)), 0.0016 * u, s, { closed: true, cols: 4 }); }
        k.bead('steel', e.clone().addScaledVector(n, 0.003 * u), 0.007 * u, s, { rows: 5, cols: 8 });
      });
      // the lamp under it, in a cage
      const L = P(0, -0.02, 0.012);
      k.bead('dark', L.clone().addScaledVector(z, -0.004 * u), [0.0165 * u, 0.0165 * u, 0.008 * u], s, { rows: 6, cols: 12 });
      k.bead('lamp', L, [0.0125 * u, 0.0125 * u, 0.012 * u], s, { rows: 7, cols: 12 });
      for (const q of [0, Math.PI / 2]) k.cord('dark', [-1, -0.6, 0, 0.6, 1].map((f) => L.clone().addScaledVector(x.clone().multiplyScalar(Math.cos(q)).addScaledVector(y, Math.sin(q)), Math.sin(f * 1.5) * 0.0155 * u).addScaledVector(z, Math.cos(f * 1.5) * 0.0145 * u)), 0.0017 * u, s, { cols: 5 });
    },
  },
];

/** (All in the length of the leg, which is short: a sea turtle's is as good as none, and its step is many of them.) */
const own = { flex: [0, 0] as [number, number], curl: 0, bob: undefined, sway: 0, roll: 0, bend: 0, nod: undefined };
const GAITS: Record<string, Partial<Gait>> = {
  walk: { ...own, time: 8.5, stride: 1.9, down: 0.7, beats: STEPS, lift: [0.24, 0.18], tip: 14, ahead: [-0.42, 0.02] },
  gallop: { ...own, time: 3.7, stride: 2.4, down: 0.55, beats: STEPS, lift: [0.34, 0.28], tip: 22, carry: 0, pitch: undefined, arch: undefined, ahead: [-0.42, 0.02] },
  stalk: { ...own, time: 13, stride: 1.4, down: 0.78, beats: STEPS, lift: [0.17, 0.13], tip: 8, carry: 0, ahead: [-0.3, 0] },
};
/** On webbed feet, which are held out wide and close to the ground. */
const PADDLED: Record<string, Partial<Gait>> = { walk: { stride: 2.7, ahead: [-0.55, 0.1] }, gallop: { stride: 3.4, ahead: [-0.55, 0.1] }, stalk: { stride: 2, ahead: [-0.4, 0] } };
/** Up the beach on both arms at once; and the little ones, hand after hand. */
const ASHORE: Record<string, Partial<Gait>> = { walk: { time: 13, stride: 9, down: 0.5, out: -0.6 }, gallop: { time: 7.5, stride: 11, down: 0.44, out: -0.6 }, stalk: { time: 19, stride: 6, down: 0.56, out: -0.6 } };
const ONE = { FL: 0, HR: 0.04, FR: 0.5, HL: 0.54 }, SCURRY: Record<string, Partial<Gait>> = { walk: { time: 9, stride: 8, down: 0.55, beats: ONE, lift: [2, 0.6], out: -0.6 }, gallop: { time: 5, stride: 11, down: 0.48, beats: ONE, lift: [2.6, 0.8], out: -0.6 }, stalk: { time: 16, stride: 5, beats: ONE, lift: [1.6, 0.5], out: -0.6 } };
const MADE: Record<string, AnimalClip | null> = Object.fromEntries(Object.entries(CLIPS).map(([n, c]) => [n, c && c.fn ? { ...c, fn: (p, t, u, a) => (c.fn!(p, t, u, a), settle(p, a, swims(a) ? 0.011 : webs(a) ? 0.013 * a.body.feet : 0.02, swims(a) ? 0.045 * a.body.feet : webs(a) ? 0.02 : 0.005)) } : c]));
/** The same strokes, and further with each. */
const brisk = (k: number): Record<string, AnimalClip> => Object.fromEntries(['Swim', 'SwimUnder', 'Glide'].map((n) => [n, { ...MADE[n]!, speed: (MADE[n]!.speed as number) * k }]));

registerSpecies({
  id: 'turtle',
  label: 'Turtle',
  about: 'Carries its house, is in no hurry, and has seen all of this before.',
  group: 'water',
  plan: 'quadruped',
  scale: 0.32,
  sliders: {
    dome: { label: 'Height of the shell', min: 0.6, max: 1.5 },
    shell: { label: 'Breadth of the shell', min: 0.82, max: 1.25 },
    pyramid: { label: 'Knobbed plates', min: 0, max: 1.4, def: 0.15 },
    flare: { label: 'Flared rim', min: 0, max: 1.6, def: 0.5 },
    spikes: { label: 'Keels and spikes', min: 0, max: 1.4, def: 0 },
    neck: { label: 'Neck', min: 0.7, max: 2 },
    thick: { label: 'Thickness of the neck', min: 0.6, max: 1.5 },
    folds: { label: 'Wrinkles', min: 0, max: 2 },
    head: { label: 'Head', min: 0.75, max: 1.6 },
    skull: { label: 'Breadth of the head', min: 0.78, max: 1.5 },
    snout: { label: 'Snout', min: 0.4, max: 2 },
    beak: { label: 'Beak', min: 0, max: 1.8, def: 0.6 },
    eyes: { label: 'Eyes', min: 0.7, max: 1.5 },
    legs: { label: 'Legs', min: 0.8, max: 1.5 },
    feet: { label: 'Feet and flippers', min: 0.75, max: 1.45 },
    tail: { label: 'Tail', min: 0.4, max: 3 },
  },
  options: {
    shell: { label: 'Shell', values: ['dome', 'box', 'saddle', 'flat', 'keeled', 'heart', 'leather', 'soft'] },
    feet: { label: 'Limbs', values: ['pillar', 'webbed', 'flipper'] },
    skin: { label: 'Skin', values: ['scaly', 'mosaic', 'striped', 'spotted', 'speckled', 'smooth'] },
  },
  patterns: ['rings', 'star', 'marbled', 'map', 'sun', 'mud', 'plain', 'leather', 'dots'],
  colors: { shell: '#b98a45', areola: '#e2bd6c', streak: '#e8c65c', flash: '#d2543a', seam: '#3b2a1c', rim: '#a87a3e', belly: '#e3cd92', mark: '#6b5232', skin: '#9a8455', scale: '#6e5c3a', throat: '#cdb988', stripe: '#e6d056', beak: '#4d3d2a', claw: '#5f5039', mouth: '#6b3431', eyes: '#4a2c18' },
  breeds: {
    tortoise: { label: 'Garden tortoise', about: 'Eighty years old, fond of dandelions and faster than you think.', pattern: 'rings', body: { snout: 0.7, beak: 0.7, skull: 1.05 } },
    giant: { label: 'Giant tortoise', about: 'A saddle-backed old lady with a neck like a periscope. She has met everybody.', size: 4.2, options: { shell: 'saddle' }, pattern: 'plain', body: { neck: 1.75, legs: 1.32, head: 0.84, dome: 1.02, pyramid: 0.42, folds: 1.7, snout: 0.75, eyes: 0.9, thick: 0.95, flare: 0.9 }, colors: { shell: '#5b5148', areola: '#80725f', rim: '#51483f', seam: '#2a2420', belly: '#8d7f66', mark: '#5d5344', skin: '#7d7160', scale: '#5d5448', throat: '#9d8f78', beak: '#3f372e', claw: '#3e362d', eyes: '#2a1d14' } },
    star: { label: 'Star tortoise', about: 'Every plate a pyramid with a sun on it.', size: 0.85, options: { shell: 'dome' }, pattern: 'star', body: { pyramid: 1.1, dome: 1.08, shell: 0.95, flare: 0.3, head: 0.98, snout: 0.75 }, colors: { shell: '#2c211b', areola: '#e9bf4e', streak: '#e9bf4e', rim: '#2c211b', seam: '#160f0c', belly: '#e0b95a', mark: '#33261d', skin: '#c9a457', scale: '#7b6035', throat: '#e0c886', beak: '#a58a55', claw: '#6e5c40', eyes: '#201510' } },
    box: { label: 'Box turtle', about: 'Shuts both its doors behind it and waits until you have gone.', size: 0.62, options: { shell: 'box', skin: 'spotted' }, pattern: 'marbled', body: { dome: 1.05, flare: 0.75, pyramid: 0.05, beak: 1, snout: 0.7, eyes: 1.08, legs: 0.92 }, colors: { shell: '#4a2f1f', areola: '#e59a35', streak: '#ee9d2f', flash: '#ec7a2a', rim: '#4a2f1f', seam: '#1f130d', belly: '#a97b45', mark: '#3c281b', skin: '#5b402c', scale: '#3d2a1e', throat: '#cf8a3f', beak: '#c79a5a', claw: '#3b2a1d', eyes: '#c03a22' } },
    terrapin: { label: 'Painted terrapin', about: 'Yellow stripes, red trimmings, and always first into the pond.', size: 0.72, gaits: PADDLED, clips: brisk(2.2), options: { shell: 'flat', feet: 'webbed', skin: 'striped' }, pattern: 'map', body: { snout: 1.1, beak: 0.25, flare: 0.7, neck: 1.1, pyramid: 0, head: 0.98, skull: 0.92 }, colors: { shell: '#3a4a34', areola: '#7f8a4e', streak: '#8d9a55', flash: '#d8482f', rim: '#2f3d2c', seam: '#1b2219', belly: '#ecc659', mark: '#4a5a35', skin: '#2f3d2f', scale: '#26302a', throat: '#a9a855', stripe: '#ecd25a', beak: '#c8b271', claw: '#2b2b24', eyes: '#b7c65a' } },
    snapper: { label: 'Snapping turtle', about: 'All neck and hook. The log you were about to step on.', size: 1.5, gaits: PADDLED, clips: brisk(2.2), options: { shell: 'keeled', feet: 'webbed' }, pattern: 'mud', body: { head: 1.42, skull: 1.28, snout: 1.35, beak: 1.5, spikes: 1, neck: 1.35, thick: 1.28, tail: 2.8, feet: 1.25, legs: 1.15, eyes: 0.8, folds: 1.8, flare: 0.4, pyramid: 0.2 }, colors: { shell: '#5a4a35', areola: '#7a6645', streak: '#5f6b38', rim: '#4d402e', seam: '#241d15', belly: '#b9a375', mark: '#8c7a54', skin: '#766648', scale: '#51462f', throat: '#a8976e', beak: '#3c3224', claw: '#2b251c', eyes: '#c79a3a' } },
    softshell: { label: 'Softshell', about: 'A pancake with a snorkel. Lies under the sand and breathes from a long way off.', size: 1.15, gaits: PADDLED, clips: brisk(2.2), options: { shell: 'soft', feet: 'webbed', skin: 'smooth' }, pattern: 'dots', body: { neck: 1.5, head: 0.92, skull: 0.84, snout: 1.3, beak: 0, feet: 1.4, thick: 0.95, tail: 0.6, flare: 0, folds: 0.7, legs: 0.9 }, colors: { shell: '#8b8a5b', streak: '#3f4229', rim: '#d5c272', seam: '#2f301f', belly: '#efe6cc', mark: '#d8ceb0', skin: '#7f8056', scale: '#565a3c', throat: '#d9d2a8', beak: '#b9ae80', claw: '#cfc49b', eyes: '#d3b53c' } },
    sea: { label: 'Sea turtle', about: 'Flies under water, weeps on land, and finds the same beach after thirty years.', size: 3.4, options: { shell: 'heart', feet: 'flipper', skin: 'mosaic' }, gaits: ASHORE, clips: brisk(6), pattern: 'sun', body: { beak: 0.9, snout: 0.8, flare: 0.35, pyramid: 0, neck: 0.95, head: 1.04, folds: 0.8, tail: 0.8, thick: 1.1 }, colors: { shell: '#5b4a30', areola: '#7d6538', streak: '#a5803f', rim: '#54462f', seam: '#2f271c', belly: '#efe0b0', mark: '#e4d199', skin: '#6f6a4a', scale: '#4c4a35', throat: '#e9deb4', stripe: '#dccf9f', beak: '#4a4334', claw: '#4a4334', eyes: '#1e1712' } },
    leatherback: { label: 'Leatherback', about: 'The biggest of them all, in a coat with seven seams. Lives on jellyfish and does not mind.', size: 5.6, options: { shell: 'leather', feet: 'flipper', skin: 'speckled' }, gaits: ASHORE, clips: brisk(6), pattern: 'leather', body: { feet: 1.3, head: 1.05, skull: 1.12, beak: 1.1, neck: 0.85, thick: 1.3, flare: 0, folds: 0.4, eyes: 0.95, tail: 0.7 }, colors: { shell: '#2e3640', areola: '#5a6570', streak: '#c9d0cf', rim: '#2e3640', seam: '#171b21', belly: '#c9bfc0', mark: '#6b6f78', skin: '#333b45', scale: '#252b33', throat: '#8b8f97', stripe: '#c9d0cf', beak: '#22262c', claw: '#22262c', mouth: '#5d3239', eyes: '#17120f' } },
    hatchling: { label: 'Hatchling', about: 'Ten minutes old, forty steps from the sea, and rowing with all four.', size: 0.42, options: { shell: 'heart', feet: 'flipper', skin: 'mosaic' }, gaits: SCURRY, clips: brisk(10), manner: { tempo: 0.85 }, pattern: 'plain', body: { head: 1.55, eyes: 1.3, snout: 0.6, beak: 0.3, neck: 0.8, feet: 1.05, dome: 1.25, pyramid: 0.35, flare: 0.5, folds: 0.3, spikes: 0.12 }, colors: { shell: '#4c5a66', areola: '#71828e', rim: '#8fa0a8', seam: '#232b33', belly: '#e9e4d2', mark: '#c9c6b8', skin: '#46525d', scale: '#2f3942', throat: '#d9d6c6', stripe: '#97a5ac', beak: '#2b3239', claw: '#2b3239', eyes: '#14110f' } },
  },
  channels: { eyeWhite: { kind: 'eye', color: '#d8c79a' }, nostril: { kind: 'eye', color: '#15100d' }, claw: { kind: 'leather', color: 'claw' }, beak: { kind: 'leather', color: 'beak' }, tongue: { kind: 'skin', color: '#c4716d' }, spine: { kind: 'leather', color: 'scale' } },
  jawOpen: 7,
  lidShut: 80,
  fur: null,
  // (nothing it does is quick but its bite and its fright)
  manner: { tempo: 0.62, bow: 0.4 },
  gaits: GAITS,
  clips: MADE,
  wear: WEAR,
  skeleton,
  flesh,
  paint,
  parts,
  fine: (_x, _y, z, k) => (z > k.j('Head')[2] - 0.02 ? 1.9 : 1),
});
