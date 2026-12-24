import { Matrix4, Vector3 } from 'three';
import { Skin } from '../core/bones';
import { clamp, hash, lerp, smoothstep, TAU } from '../core/math';
import { sweep, SweepOpts } from '../core/builder';
import { clip, float, fold, leap, plunge, scull, SWIMMER } from './clips/swimmer';
import type { TubeKey } from './flesh';
import { curve, Kit, v3 } from './kit';
import { edge, noise, RGB, Spot } from './paint';
import { APose, blinks, hold, keys, wave } from './pose';
import type { V3, YZ } from './skel';
import { about, addFin, along, blade, Fin, finSurface, flank, Hull, inMouth, lay, Mouth, moveFins, places, Station, styleOf, SwimJoints, SwimSkel, swimmer, SwimStyle, undulate } from './swimmers';
import type { AnimalClip, ClipContext, Traits } from './types';

/**
 * What dolphins and whales have in common: they breathe air through a hole on the top of the head, beat the tail up and
 * down, and swim with their mouth shut. A species gives its `CetBuild`s (an outline with a head on it) and gets back a
 * `CetShape`, which its skeleton, flesh, paint and parts all ask for their places.
 *
 * Bones of their own: `Melon` (the forehead, which swells as they click), `Spout` (their breath: a plume modelled so
 * small that it is hidden in the head, and blown up to size by `spout`), and `Throat` for those whose throat unfolds.
 */
export interface CetBuild {
  st: Station[];
  head: number;
  chest: number[];
  back: number[];
  tail: number[];
  /** `out`: how much further out than the hull (the box of a head is fuller than an oval). */
  eye: { z: number; round: number; r: number; lid: number; slant: number; out?: number };
  /** Its corner and its front, [y, z], and how far the line between them is bowed down (under 0: up, a bridge). */
  mouth: { corner: YZ; tip: YZ; sag: number };
  /** What stands out ahead of the hull, over and under the lips: [z, y, half width, half height]. */
  beak?: [number, number, number, number][];
  jaw?: [number, number, number, number][];
  /** The forehead: [y, z, half width, half height, half length]. */
  melon?: [number, number, number, number, number];
  /** Where along it (z) the blowhole is, the flippers' roots with how low they sit (degrees round), and the middle of the fin's root. */
  blow: number;
  arm: [number, number];
  fin: number;
  /** A head like a box, as far back as this (z). */
  box?: number;
  /** How far the throat's pleats go back, and how high up the sides (degrees). */
  pleats?: { to: number; high: number; gap: number };
  style?: Partial<SwimStyle>;
}
export const S = (z: number, w: number, up: number, down = up, y = 0): Station => ({ z, w, up, down, y });

/** Fins by the line of their middle and how wide they are there: flippers [out, up, ahead], the one on the back [behind, up], flukes [out, up, behind]. */
export const FLIPPERS: Record<string, [V3[], number[]]> = {
  sickle: [[[0, 0, 0], [0.07, -0.036, -0.02], [0.14, -0.078, -0.068], [0.19, -0.1, -0.13]], [0.07, 0.075, 0.048, 0.01]],
  paddle: [[[0, 0, 0], [0.075, -0.05, -0.006], [0.15, -0.1, -0.03], [0.205, -0.13, -0.066]], [0.07, 0.108, 0.108, 0.045]],
  curl: [[[0, 0, 0], [0.06, -0.04, -0.008], [0.115, -0.06, -0.028], [0.15, -0.046, -0.055]], [0.055, 0.082, 0.074, 0.032]],
  broad: [[[0, 0, 0], [0.075, -0.045, -0.028], [0.145, -0.08, -0.08], [0.195, -0.095, -0.135]], [0.085, 0.115, 0.085, 0.034]],
  wing: [[[0, 0, 0], [0.1, -0.05, 0.004], [0.2, -0.105, -0.012], [0.29, -0.15, -0.05], [0.345, -0.172, -0.1]], [0.066, 0.084, 0.074, 0.054, 0.016]],
  blade: [[[0, 0, 0], [0.06, -0.036, -0.02], [0.12, -0.066, -0.062], [0.16, -0.08, -0.106]], [0.046, 0.054, 0.036, 0.01]],
  fan: [[[0, 0, 0], [0.07, -0.045, -0.012], [0.135, -0.085, -0.04], [0.175, -0.105, -0.08]], [0.065, 0.112, 0.118, 0.05]],
  stub: [[[0, 0, 0], [0.05, -0.04, -0.016], [0.095, -0.072, -0.045]], [0.055, 0.082, 0.038]],
};
export const DORSALS: Record<string, [YZ[], number[], [number, number]]> = {
  sickle: [[[0, -0.03], [0.024, 0.045], [0.062, 0.095], [0.106, 0.13]], [0.16, 0.112, 0.064, 0.014], [0.02, 0.009]],
  tall: [[[0, -0.03], [0.016, 0.09], [0.04, 0.19], [0.082, 0.285]], [0.16, 0.128, 0.086, 0.016], [0.022, 0.009]],
  triangle: [[[0, -0.03], [0.014, 0.03], [0.04, 0.075]], [0.17, 0.115, 0.014], [0.018, 0.009]],
  hook: [[[0, -0.03], [0.02, 0.024], [0.046, 0.05], [0.074, 0.066]], [0.11, 0.074, 0.042, 0.013], [0.016, 0.009]],
  hump: [[[0, -0.03], [0.025, 0.012], [0.062, 0.034]], [0.17, 0.1, 0.016], [0.024, 0.011]],
  ridge: [[[0, -0.03], [0.012, 0.009]], [0.3, 0.17], [0.02, 0.012]],
};
export const FLUKES: Record<string, [V3[], number[]]> = {
  sickle: [[[0.006, 0, -0.028], [0.06, 0, 0.02], [0.125, 0, 0.066], [0.18, 0, 0.122]], [0.05, 0.104, 0.07, 0.012]],
  wide: [[[0.006, 0, -0.03], [0.075, 0.002, 0.018], [0.155, 0.006, 0.054], [0.232, 0.01, 0.108]], [0.056, 0.128, 0.094, 0.014]],
  heart: [[[0.006, 0, -0.026], [0.055, 0, 0.026], [0.105, 0, 0.056], [0.145, 0, 0.066]], [0.05, 0.128, 0.13, 0.06]],
  wedge: [[[0.006, 0, -0.03], [0.08, 0, 0.032], [0.165, 0, 0.07], [0.235, 0, 0.104]], [0.056, 0.145, 0.106, 0.028]],
};

export interface CetShape {
  b: CetBuild;
  h: Hull;
  /** From the build's own numbers to where a place lies as the sliders have it. */
  Z: (z: number) => number;
  P: (y: number, z: number, x?: number) => V3;
  size: number;
  eye: V3;
  er: number;
  mouth: Mouth;
  blow: V3;
  tip: V3;
  beak: TubeKey[];
  jaw: TubeKey[];
  fins: Fin[];
  joints: SwimJoints;
}
export const CET_FINS = ['Flipper', 'Dorsal', 'Fluke'];
const MADE = new WeakMap<Traits, CetShape>();
/** The sliders it goes by: long, bulk, head, beak, flippers, fin, flukes, eyes. `OPEN` is how wide the mouth is modelled. */
export function cetShape(t: Traits, builds: Record<string, CetBuild>, open: number): CetShape {
  const had = MADE.get(t);
  if (had) return had;
  const b = builds[t.options.build] ?? Object.values(builds)[0], B = (n: string) => t.body[n] ?? 1, long = B('long'), bulk = B('bulk'), size = B('head') * (1 + 0.08 * t.toon), z0 = b.beak?.[0][0] ?? 9, big = (z: number) => lerp(1, size, smoothstep(b.head - 0.1, b.head + 0.06, z));
  // (the head grows about its joint; the beak grows on out of the head)
  const Z = (z: number): number => { const q = z > z0 ? z0 + (z - z0) * B('beak') : z; return (q > b.head ? b.head + (q - b.head) * size : q) * long; }, P = (y: number, z: number, x = 0): V3 => [x * bulk * big(z), y * bulk * big(z), Z(z)];
  const h = new Hull(b.st.map((s) => { const g = bulk * big(s.z); return { z: Z(s.z), y: (s.y ?? 0) * g, w: s.w * g, up: s.up * g, down: (s.down ?? s.up) * g }; }));
  const er = b.eye.r * B('eyes') * (1 + 0.15 * t.toon) * Math.sqrt(size), eye = h.on(Z(b.eye.z), b.eye.round, (b.eye.out ?? 0) - er * 0.5), m = b.mouth, mouth: Mouth = { corner: P(...m.corner), tip: P(...m.tip), open, gap: 0.0075, sag: m.sag * size };
  const tube = (q?: [number, number, number, number][]): TubeKey[] => (q ?? []).map(([z, y, w, up]) => ({ p: P(y, z), r: [w * bulk * size, up * bulk * size] as [number, number] }));
  const s: CetShape = { b, h, Z, P, size, eye, er, mouth, blow: h.top(Z(b.blow)), tip: [0, 0, 0], beak: tube(b.beak), jaw: tube(b.jaw), fins: [], joints: null! };
  const last = s.beak[s.beak.length - 1];
  s.tip = last ? [0, last.p[1], last.p[2] + (last.r as number[])[1]] : [0, h.at(h.nose).y, h.snout];
  // its fins, each by the line of its middle
  const o = t.options, [fp, fc] = FLIPPERS[o.flippers] ?? FLIPPERS.sickle, A = B('flippers'), root = h.on(Z(b.arm[0]), b.arm[1], -0.03), [kp, kc] = FLUKES[o.flukes] ?? FLUKES.sickle, K = B('flukes'), e = h.at(h.end);
  s.fins.push(blade('Flipper', 'Chest', 'arm', fp.map(([x, y, z]) => [root[0] + x * A, root[1] + y * A, root[2] + z * A] as V3), fc.map((c) => c * lerp(1, A, 0.6)), { pair: true, joints: o.flippers === 'wing' ? 4 : 3 }));
  if (o.fin !== 'none') {
    const [dp, dc] = DORSALS[o.fin] ?? DORSALS.sickle, F = B('fin'), z = Z(b.fin);
    s.fins.push(blade('Dorsal', z < h.at(Z(b.back[0])).z ? 'Loin' : 'Body', 'back', dp.map(([q, y], i) => [0, h.top(z - (i ? q * F : 0))[1] + (i ? y * F : -0.03), z - q * F] as V3), dc.map((c) => c * lerp(1, F, 0.5)), { joints: dp.length > 3 ? 2 : 1 }));
  }
  s.fins.push(blade('Fluke', `Tail${b.tail.length}`, 'tail', kp.map(([x, y, q]) => [x * K, e.y + y * K, h.end - q * K] as V3), kc.map((c, i) => c * (i ? K : 1)), { pair: true, joints: 2 }));
  s.joints = { hull: h, head: Z(b.head), chest: b.chest.map(Z), back: b.back.map(Z), tail: b.tail.map(Z), jaw: [mouth.corner[1] + 0.004, mouth.corner[2] - 0.006], eye, style: { axis: 'up', much: 0.085, from: 0.42, head: 0.1, arms: 0.4, armRate: 0.45, soft: 0.35, bank: 24, gape: -1.3, ...b.style } };
  MADE.set(t, s);
  return s;
}
export function cetSkeleton(s: CetShape): SwimSkel {
  const sk = swimmer(s.joints), { b } = s;
  for (const f of s.fins) addFin(sk, f);
  if (b.melon) sk.bone('Melon', 'Head', s.P(b.melon[0], b.melon[1] - b.melon[4] * 0.8));
  sk.bone('Spout', 'Head', [0, s.blow[1] - 0.022, s.blow[2]]);
  if (b.pleats) sk.bone('Throat', 'Head', [0, s.mouth.corner[1] * 0.4, lerp(s.mouth.corner[2], s.Z(b.pleats.to), 0.2)]);
  return sk;
}

/** Where the lips are at a place along the mouth, on the skin of the hull: `g` 1 the upper one, -1 the lower; `inside` of the way in. */
export function lip(s: CetShape, z: number, g: number, inside = 0): V3 {
  const { corner: c, tip: p, sag = 0, open } = s.mouth, l = Math.hypot(p[1] - c[1], p[2] - c[2]) * 1.6, u = clamp((z - c[2]) / l, 0, 1), y = lerp(c[1], p[1], (z - c[2]) / (p[2] - c[2])) - sag * 4 * u * (1 - u) + g * (0.0035 + Math.max(0, z - c[2]) * Math.tan((open * Math.PI) / 360));
  // (ahead of the hull the beak goes on)
  const e = s.h.at(z), v = clamp((y - e.y) / (y > e.y ? e.up : e.down), -0.96, 0.96), hull = z < s.h.snout && s.b.box === undefined ? e.w * Math.sqrt(1 - v * v) : 0, K = s.b.box === undefined ? s.beak : s.jaw;
  let w = 0;
  for (let i = 0; i + 1 < K.length; i++) if (z >= K[i].p[2] && z <= K[i + 1].p[2]) w = lerp((K[i].r as number[])[0], (K[i + 1].r as number[])[0], (z - K[i].p[2]) / (K[i + 1].p[2] - K[i].p[2]));
  return [Math.max(hull, w) * (1 - inside), y, z];
}

/** As `fleshFin`, with a fuller edge: an oval's runs out thinner than the mesh can follow, and a long fin gets steps in it. */
export function finFlesh(k: Kit, fin: Fin, o: { thick: [number, number]; k: number; n: number }): void {
  const at = finSurface(fin), a = at(0), b = at(1), fr = (k.skel as SwimSkel).frames[fin.name], [t0, t1] = o.thick, n = o.n, pts = Array.from({ length: n }, (_, i) => { const v = i / (n - 1), p = a(v), q = b(v); return { m: p.clone().lerp(q, 0.5), d: q.sub(p), v }; });
  const draw = () => k.flesh.limb(fin.name, o.k, () => k.flesh.tube({
    part: fin.name, bones: [fin.on as string, ...(k.skel as SwimSkel).bones(fin)[0].map((x) => (fin.pair ? 'Left' + x : x))], side: fr.normal.toArray() as V3, k: 0.01, e: 2.7, cap: 0.7,
    keys: pts.map(({ m, d, v }, i) => { const way = pts[Math.min(n - 1, i + 1)].m.clone().sub(pts[Math.max(0, i - 1)].m).normalize(), l = d.length(), wide = Math.sqrt(Math.max(0.05, 1 - (l > 1e-6 ? d.dot(way) / l : 0) ** 2)) * l * 0.5; return { p: m.toArray() as V3, r: [lerp(t0, t1, Math.pow(v, 0.8)), Math.max(t1 * 1.1, wide)] as [number, number] }; }),
  }));
  if (fin.pair) k.flesh.both(draw);
  else draw();
}
/** The body: trunk, forehead, beak and jaw in one skin, the mouth cut, the eyes' sockets, the blowhole, the fins. */
export function cetFlesh(k: Kit, s: CetShape): void {
  const { h, b, mouth: m } = s, f = k.flesh, g = s.size * k.b('bulk');
  f.cell = 0.0112;
  const bones = along(k);
  if (b.box === undefined) f.tube({ part: 'trunk', bones, k: 0.03, keys: h.keys(15) });
  else {
    // a head like a box, its front all but flat, on a round body
    const z = s.Z(b.box);
    f.tube({ part: 'trunk', bones, k: 0.05, keys: h.keys(13, z + 0.09) });
    f.tube({ part: 'trunk', bones: ['Head'], k: 0.05, e: 3, cap: 0.42, keys: h.keys(8, h.nose, z - 0.02) });
  }
  if (b.melon) { const [y, z, rx, ry, rz] = b.melon; f.ball({ part: 'melon', bone: 'Melon', at: s.P(y, z), r: [rx * g * k.b('melon'), ry * g * k.b('melon'), rz * s.size * k.b('melon')], k: 0.028 }); }
  if (s.beak.length) f.tube({ part: 'beak', bones: ['Head'], k: 0.014, keys: s.beak });
  if (s.jaw.length) f.tube({ part: 'jaw', bones: ['Jaw'], k: 0.016, keys: s.jaw });
  // (round lips: where the skin meets the mouth at a sharp angle the mesh makes teeth of its own)
  f.mouth({ corner: m.corner, tip: m.tip, open: m.open, gap: m.gap, sag: m.sag, k: s.beak.length ? 0.0085 : 0.011 });
  { const y = [m.corner[1], m.tip[1], (m.corner[1] + m.tip[1]) / 2 - (m.sag ?? 0)]; f.finer('y', Math.min(...y) - 0.02, Math.max(...y) + 0.02, s.beak.length ? 1.4 : 1.6); }
  const [ex, ey, ez] = s.eye, r = s.er;
  f.both(() => {
    // the brow, the pouch under the eye, and the socket
    f.tube({ part: 'trunk', bones: ['Head'], k: 0.016, keys: [{ p: [ex * 0.97, ey + r * 0.5, ez + r * 1.9], r: r * 0.26 }, { p: [ex + r * 0.12, ey + r * 1.15, ez + r * 0.1], r: r * 0.44 }, { p: [ex * 0.99, ey + r * 0.5, ez - r * 2], r: r * 0.26 }] });
    f.crease([[ex + r * 0.1, ey - r * 0.7, ez + r * 1.5], [ex + r * 0.4, ey - r * 1.5, ez], [ex, ey - r * 0.8, ez - r * 1.7]], r * 0.35, r * 0.16);
    f.dig({ cut: 'socket', at: [ex + r * 0.3, ey, ez], r: r, k: 0.005 });
  });
  // the blowhole: a bent slit on a low swelling
  const [, by, bz] = s.blow, q = 0.02 * s.size;
  f.ball({ part: 'trunk', bone: 'Head', at: [0, by - q * 0.55, bz - q * 0.2], r: [q * 1.7, q * 0.85, q * 2], k: 0.02 });
  f.dig({ cut: 'blow', keys: [-1, 0, 1].map((x) => ({ p: [x * q * 0.75, by + q * 0.34 - Math.abs(x) * q * 0.12, bz - q * 0.35 * Math.abs(x)] as V3, r: q * (x ? 0.18 : 0.34) })), k: 0.004 });
  const D = DORSALS[k.opt('fin')]?.[2] ?? [0.02, 0.009];
  for (const n of s.fins) finFlesh(k, n, { thick: n.name === 'Dorsal' ? D : n.name === 'Fluke' ? [0.017, 0.0088] : [0.024, 0.0095], k: n.name === 'Fluke' ? 0.03 : 0.036, n: n.name === 'Dorsal' ? 6 : 7 });
  f.finer('z', m.corner[2] - 0.03, s.tip[2] + 0.01, 1.45);
  if (s.beak.length) f.finer('z', s.beak[0].p[2] + 0.035, s.tip[2] + 0.01, 1.9);
  // (past the body there are only fins, thin ones: finer cells cost little there, and their edges come out clean)
  const wide = Math.max(...h.st.map((q) => q.w)) + 0.012, top = Math.max(...h.st.map((q) => q.y + q.up)) + 0.012, low = Math.min(...h.st.map((q) => q.y - q.down)) - 0.012;
  f.finer('y', top, top + 0.6, 1.6);
  f.finer('y', low - 0.6, low, 1.4);
  f.finer('x', wide, wide + 0.6, 1.5);
  f.finer('x', -wide - 0.6, -wide, 1.5);
  f.finer('z', h.end - 0.4, h.end - 0.012, 1.5);
}

/** The peg teeth of one that hunts: `n` on each side of each jaw, `long` high, from the front back to `to` of the way. */
export function pegs(k: Kit, s: CetShape, n: number, long: number, o: { upper?: boolean; from?: number; to?: number; thick?: number; lean?: number } = {}): void {
  const { corner: c, tip: p } = s.mouth, up = o.upper === false ? [-1] : [1, -1], len = Math.min(p[2], s.tip[2]) - c[2];
  for (const g of up) k.sides((sd) => {
    for (let i = 0; i < n; i++) {
      const f = lerp(o.from ?? 0.94, o.to ?? 0.18, (i + (g > 0 ? 0 : 0.5)) / n), q = lip(s, c[2] + len * f, g, 0.42), l = long * (1 - 0.35 * Math.abs(2 * f - 1.1)), y = q[1] + g * 0.004;
      k.spike('tooth', [[q[0] * sd, y, q[2]], [q[0] * sd, y - g * l * 0.6, q[2] - l * 0.06], [q[0] * 0.97 * sd, y - g * l, q[2] - l * (o.lean ?? 0.2)]], l * (o.thick ?? 0.3), k.on(g > 0 ? 'Head' : 'Jaw'), { steps: 3, tip: 0.3, cols: 6 });
    }
  });
}

/** Eyes, tongue, breath, and the places where things are worn. */
export function cetParts(k: Kit, s: CetShape, o: { iris?: number; pupil?: number; collar: number; girth: number; saddle: number; hat: number; plume?: number; tilt?: number; twin?: boolean }): void {
  const { b, h, mouth: m } = s, L = k.b('long');
  k.eye({ at: s.eye, r: s.er, dir: [1, 0.06, 0.36], iris: o.iris ?? 0.8, pupil: o.pupil ?? 0.62, lid: b.eye.lid, slant: b.eye.slant, rim: 0.3 });
  const zc = m.corner[2], zt = Math.min(m.tip[2], s.tip[2]), at = (f: number) => lip(s, lerp(zc, zt, f), -1);
  k.cord('tongue', [0.02, 0.3, 0.6].map((f) => { const q = at(f); return [0, q[1] - 0.007, q[2]] as V3; }), [0.0055, Math.max(0.006, at(0.55)[0] * 0.55)], k.on('Jaw'));
  // its breath, forty times smaller than it is blown
  const [x, y, z] = k.j('Spout'), q = (o.plume ?? 1) / 40, sk = k.on('Spout'), c = new Vector3(x, y, z), jets: [number, number, number, number][] = o.twin ? [[-0.34, -0.1, 0.94, 0.12], [0.34, -0.1, 0.94, 0.12], [-0.16, 0.02, 1.02, 0.13], [0.16, 0.02, 1.02, 0.13], [-0.52, -0.2, 0.66, 0.09], [0.52, -0.2, 0.66, 0.09], [0, -0.24, 0.74, 0.11]] : [[0, 0, 1, 0.13], [-0.22, -0.06, 0.82, 0.1], [0.22, -0.06, 0.82, 0.1], [0.04, 0.2, 0.7, 0.09], [-0.05, -0.28, 0.72, 0.1], [0.36, -0.16, 0.5, 0.07], [-0.36, -0.16, 0.5, 0.07]];
  const lean = (o.tilt ?? 0) * q;
  for (const [dx, dz, up, r] of jets) {
    // up out of the hole, over at the top, and its end falls in a drop
    const pts = Array.from({ length: 12 }, (_, i) => { const f = i / 11, a = f * 1.14; return c.clone().add(new Vector3(dx * a * a * q * 0.8, (a * (2 - a) * up - 0.05) * q, dz * a * a * q * 0.8 + lean * a)); });
    sweep(k.sink('spray'), pts, (f) => r * q * (0.26 + 0.92 * smoothstep(0, 0.75, f) - 0.5 * smoothstep(0.86, 1, f)), sk, { cols: 7, caps: true });
    const e = pts[11];
    for (let i = 0; i < 3; i++) { const a = i * 2.3 + dx * 9, d = r * q * (0.34 - 0.07 * i); k.bead('spray', e.clone().add(new Vector3((dx * 0.35 + 0.09 * Math.cos(a)) * q, (0.12 - 0.13 * i) * q, (dz * 0.35 + 0.09 * Math.sin(a)) * q)), [d * 0.8, d * 1.2, d * 0.8], sk, { rows: 5, cols: 7 }); }
  }
  places(k, h, { hat: s.Z(o.hat), collar: s.Z(o.collar), girth: o.girth * L, saddle: o.saddle * L, tail: lerp(h.end, s.Z(b.tail[0]), 0.28) });
  k.anchors.hat.r = Math.min(k.anchors.hat.r * 0.66, 0.085);
  k.anchor('nose', { bone: 'Head', at: s.tip, up: [0, 0.3, 1], ahead: [0, 0, 1], r: s.beak.length ? (s.beak[s.beak.length - 1].r as number[])[0] : h.at(h.nose - 0.02).w });
}

// ---- paint ------------------------------------------------------------------------------------------------------------------------------------
export interface CetSpot {
  /** On the trunk: how high it is there, -1 under the belly, 1 on the back; and how far along it (build units: nose about 0.45). */
  hi: number;
  z: number;
  trunk: boolean;
  /** A little unevenness for an edge. */
  wild: number;
  fin: string;
}
/** Where a place of the skin is, in the build's own measures. */
export function cetSpot(p: Spot, s: CetShape, t: Traits): CetSpot {
  const fin = CET_FINS.includes(p.part) ? p.part : '', L = t.body.long ?? 1, e = s.h.at(clamp(p.z, s.h.end, s.h.nose));
  return { fin, trunk: !fin, z: p.z / L, hi: clamp((p.y - e.y) / (p.y > e.y ? e.up : e.down), -1.3, 1.3), wild: (noise(p.x, p.y, p.z, 0.08, t.seed) - 0.5) * 0.3 + (noise(p.x, p.y, p.z, 0.028, t.seed + 3) - 0.5) * 0.12 };
}
/** Where a flipper comes out of the side: 1 round its root, so that its colour ends in a line of its own and not from triangle to triangle. */
export function shoulder(p: Spot, s: CetShape, wide = 0.051): number {
  return p.part === 'Flipper' ? 1 : p.nx * p.x > 0 || p.x ? 1 - edge(p.from(s.fins[0].lines[0], true), wide + (noise(p.x, p.y, p.z, 0.02, 7) - 0.5) * 0.006, 0.004) : 0;
}
/** Wet skin: light that lies along its back in a few broken strokes, and in a dash and a drop on its forehead. */
export function wet(p: Spot, q: CetSpot, s: CetShape, light: RGB, much = 0.5): void {
  if (!q.trunk) return;
  if (s.b.melon) { const [y, z, rx, ry, rz] = s.b.melon, B = s.size, at = (a: number, b: number): V3 => { const o = s.P(y, z, rx); return [o[0] * Math.cos(a) * Math.cos(b), o[1] + ry * B * Math.sin(b), o[2] + rz * B * Math.sin(a) * Math.cos(b)]; }, l = [0.35, 0.55, 0.78].map((a) => at(a, 0.78)); p.mix(light, 1.3 * much * (1 - edge(p.from(l, false), 0.0105, 0.005))).mix(light, 1.3 * much * p.near(at(1.08, 0.76), 0.0095, 0.3)); }
  if (q.z > s.b.head + 0.05) return;
  const n = noise(p.x, p.y, p.z * 0.35, 0.05, 41), at = 0.62 + 0.1 * Math.sin(q.z * 11 + 1);
  p.mix(light, much * (1 - edge(Math.abs(q.hi - at), 0.05 * smoothstep(0.42, 0.7, n) + 0.002, 0.02)) * edge(n, 0.42, 0.06));
  p.mix(light, much * 0.7 * (1 - edge(Math.abs(q.hi - at + 0.15), 0.022 * smoothstep(0.5, 0.75, n), 0.02)) * edge(n, 0.5, 0.06));
}
/** The pen: long thin strokes that run with the body, 0 to 1. */
export function lines(p: Spot, q: CetSpot, much = 0.2, seed = 0, gap = 0.1): number {
  const n = noise(p.x, p.y, p.z, 0.13, seed), v = q.hi / gap + n * 1.6, i = Math.floor(v), u = q.z / 0.13 + hash(i * 3.7 + seed) * 9, j = Math.floor(u), f = u - j;
  if (hash(i * 5.1 + j * 11.3 + seed) > much) return 0;
  const w = 0.13 * Math.pow(Math.sin(Math.PI * f), 0.7);
  return 1 - smoothstep(w * 0.6, w, Math.abs(v - i - 0.5));
}
/** Lips, the mouth's inside, the blowhole and the sockets: last of all. */
export function cetFace(p: Spot, s: CetShape, c: Record<string, RGB>, lipline = 0.6, deep = 0.011): void {
  p.cut = null;
  const q = 0.02 * s.size, slit = Math.abs(p.z - s.blow[2] + 0.35 * Math.abs(p.x)) / (q * 0.24) + smoothstep(q * 0.6, q * 0.95, Math.abs(p.x));
  if (p.ny > 0 && p.y > s.blow[1] - q * 2) p.mix([c.dark[0] * 0.35, c.dark[1] * 0.35, c.dark[2] * 0.35], 1 - edge(slit, 1, 0.3));
  const [ex, ey, ez] = s.eye, e = Math.max(p.near([ex, ey, ez], s.er * 1.2, 0.1), p.near([-ex, ey, ez], s.er * 1.2, 0.1));
  p.tone(1 - lipline * inMouth(p, s.mouth, 0.0055));
  const inner = inMouth(p, s.mouth, 0.0015);
  // (just behind the lips it is dark, so that a mouth that is shut is a line)
  if (inner > 0) p.mix(c.mouth, inner).tone(1 - 0.8 * inner * (1 - edge(lip(s, p.z, 0)[0] - Math.abs(p.x), deep, deep * 0.9)));
  p.tone(1 - 0.72 * e);
}

// ---- for what they wear ----------------------------------------------------------------------------------------------------------------------------
/** A matrix moved and turned in its own terms: degrees about X, then Y, then Z. */
export const shift = (m: Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): Matrix4 => { const o = m.clone().multiply(new Matrix4().makeTranslation(x, y, z)), d = Math.PI / 180; if (ry) o.multiply(new Matrix4().makeRotationY(ry * d)); if (rx) o.multiply(new Matrix4().makeRotationX(rx * d)); if (rz) o.multiply(new Matrix4().makeRotationZ(rz * d)); return o; };
/** A cord that gets thinner or wider on its way (0 to 1), or flat: `r` is how thick there, or [thick, wide]. */
export function strand(k: Kit, ch: string, pts: (V3 | Vector3)[], r: (f: number) => number | [number, number], skin: Skin | ((p: Vector3) => Skin), o: SweepOpts = {}): void {
  const c = curve(pts.map(v3)), n = Math.max(6, pts.length * 4);
  sweep(k.sink(ch), Array.from({ length: n + 1 }, (_, i) => c(i / n)), r, skin, { cols: 8, caps: true, ...o });
}
/** A laid rope: three strands wound round each other along points that know which way is out. `r` is half of it. */
export function rope(k: Kit, ch: string, pts: { p: Vector3; n: Vector3 }[], r: number, skin: Skin | ((p: Vector3) => Skin), closed = false): void {
  const c = closed ? [...pts, pts[0]] : pts, N = c.length - 1, run = [0];
  for (let i = 1; i <= N; i++) run.push(run[i - 1] + c[i].p.distanceTo(c[i - 1].p));
  const L = run[N], turns = Math.max(1, Math.round(L / (r * 7.5))), n = Math.min(260, Math.max(8, Math.round(turns * (k.detail > 0.55 ? 6 : 4)))), t = new Vector3();
  const at = (f: number) => { let i = 0; while (i < N - 1 && run[i + 1] < f * L) i++; const u = clamp((f * L - run[i]) / (run[i + 1] - run[i] || 1), 0, 1), a = c[i], b = c[i + 1]; t.copy(b.p).sub(a.p).normalize(); const nn = a.n.clone().lerp(b.n, u).addScaledVector(t, 0); nn.addScaledVector(t, -nn.dot(t)).normalize(); return { p: a.p.clone().lerp(b.p, u), n: nn, b: new Vector3().crossVectors(t, nn) }; };
  for (let s = 0; s < 3; s++) sweep(k.sink(ch), Array.from({ length: closed ? n : n + 1 }, (_, i) => { const f = i / n, q = at(f), a = TAU * (s / 3 + turns * f); return q.p.addScaledVector(q.n, Math.cos(a) * r * 0.5).addScaledVector(q.b, Math.sin(a) * r * 0.5); }), r * 0.6, skin, { closed, cols: 5, caps: !closed });
}
/** A chain: links that stand crosswise to one another, along points that know which way is out. */
export function chain(k: Kit, ch: string, pts: { p: Vector3; n: Vector3 }[], r: number, skin: Skin | ((p: Vector3) => Skin), closed = false): void {
  const c = closed ? [...pts, pts[0]] : pts, run = [0];
  for (let i = 1; i < c.length; i++) run.push(run[i - 1] + c[i].p.distanceTo(c[i - 1].p));
  const L = run[run.length - 1], n = Math.max(2, 2 * Math.round(L / (r * 2.5) / 2));
  for (let j = 0; j < n; j++) {
    const d = ((j + 0.5) / n) * L;
    let i = 0;
    while (i < c.length - 2 && run[i + 1] < d) i++;
    const u = (d - run[i]) / (run[i + 1] - run[i] || 1), t = c[i + 1].p.clone().sub(c[i].p).normalize(), o = c[i].p.clone().lerp(c[i + 1].p, u), nn = c[i].n.clone().lerp(c[i + 1].n, u);
    nn.addScaledVector(t, -nn.dot(t)).normalize();
    const w = j % 2 ? nn : new Vector3().crossVectors(t, nn), sk = typeof skin === 'function' ? skin(o) : skin;
    k.cord(ch, Array.from({ length: 13 }, (_, q) => { const a = (q / 12) * TAU; return o.clone().addScaledVector(t, Math.cos(a) * r * 1.75).addScaledVector(w, Math.sin(a) * r); }), r * 0.36, sk, { cols: 5 });
  }
}

// ---- movement ---------------------------------------------------------------------------------------------------------------------------------
/** The breath blown out, from `at` on: up at once, wide as it hangs, and gone `last` seconds later. `size` times as high as it is modelled. */
export function spout(p: APose, t: number, at: number, last = 1.1, size = 1): void {
  if (!p.skel.has('Spout')) return;
  const f = (t - at) / last, up = smoothstep(0, 0.22, f) * (1 - smoothstep(0.5, 1, f)), wide = (0.45 + 0.75 * smoothstep(0, 0.7, f)) * smoothstep(0, 0.06, f) * (1 - smoothstep(0.86, 1, f));
  if (f > 0 && f < 1) p.scales.set('Spout', [1 + 40 * size * wide, 1 + 40 * size * up, 1 + 40 * size * wide]);
}
/** The forehead swells, `k` of the way. */
export const melon = (p: APose, k: number): void => { if (k && p.skel.has('Melon')) p.scales.set('Melon', [1 + 0.1 * k, 1 + 0.14 * k, 1 + 0.1 * k]); };
/** One eye shut and the other not: half of it sleeps. */
export function wink(p: APose, side: 'Left' | 'Right', k: number, deg = 78): void {
  const [x, y, z] = p.skel.lidAxis, g = side === 'Left' ? 1 : -1;
  about(p, side + 'Lid', new Vector3(x, y * g, z * g), k * deg);
}
/** All of it bent in the plane it swims in: over 0 it hangs as a hammock does, nose and flukes up; under 0 it is arched over. */
export function arc(p: APose, deg: number): void {
  const r = p.skel.roles;
  p.spine({ arch: -deg * 0.42 }).head({ up: deg * 0.16 });
  p.tail({ curl: deg * 0.42 });
  void r;
}
const plan = (n: string, more: (p: APose, t: number, u: number, a: ClipContext) => void = () => {}): AnimalClip => { const c = SWIMMER[n]; return { ...c, fn: (p, t, u, a) => { c.fn(p, t, u, a); p.gape = styleOf(p).gape; more(p, t, u, a); } }; };
/** The plan's clips for what breathes air: the lips stay together, and what a fish does with its gills is not there. */
export const cetClips = (): Record<string, AnimalClip | null> => ({
  ...Object.fromEntries(['Idle', 'LookAround', 'Alert', 'Swim', 'SwimFast', 'Glide', 'SwimBack', 'TurnLeft', 'TurnRight', 'Circle', 'Dive', 'Rise', 'Dart'].map((n) => [n, plan(n)])),
});
export { APose, blinks, clip, flank, float, fold, hold, keys, lay, leap, moveFins, plunge, scull, TAU, undulate, wave };
