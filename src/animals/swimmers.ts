import { Matrix4, Quaternion, Vector3 } from 'three';
import { Skin } from '../core/bones';
import { addGrid, Sink, sweep } from '../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../core/math';
import { box, cyl, lathe } from '../core/prims';
import type { TubeKey } from './flesh';
import { curve, Kit, v3 } from './kit';
import { noise, Spot } from './paint';
import type { APose } from './pose';
import { Skel, V3, YZ } from './skel';
import type { WearDef } from './types';
import { buckle } from './wear';

/**
 * What everything has in common that lives in the water and has no legs: fish, sharks, whales, rays, eels, squid.
 *
 *   const hull = new Hull([{ z: 0.45, w: 0.03, up: 0.03 }, { z: 0.1, w: 0.1, up: 0.17, down: 0.15 }, { z: -0.36, w: 0.015, up: 0.03 }]);
 *   const fins = [keel(hull, 'Dorsal', 'Body', 0.15, -0.2, [[0.05, 0.12], [0.3, 0.06]]), tailFin(hull, { edge: [[0.2, 0.17], [0.12, 0], [0.2, -0.16]] }), arm(…)];
 *   skeleton: (t) => swimmer({ hull, head: 0.2, chest: [0.09], back: [-0.08], tail: [-0.17, -0.25, -0.32], jaw: [-0.02, 0.36], eye: [0.05, 0.03, 0.33], fins, style: { much: 0.1 } })
 *   flesh: (k) => { k.flesh.tube({ part: 'trunk', bones: along(k), keys: hull.keys() }); …; fleshFin(k, 'Dorsal') }   // thick fins, of one skin with the body
 *   parts: (k) => { drawFins(k); places(k, hull); k.eye(…) }                                                          // thin ones with rays
 *   paint: (p, c) => { if (finOf(p)) return finPaint(p, c.fin, c.dark); … scales(p, 0.04) … }
 *
 * **Where it is.** Its root bone `Body` is at the origin, always (with no legs a pose's lengths are the units it is
 * modelled in: `Solver.L` is 1), and it is about 1 long. There is no ground. Bones from the nose: `Head` (`Jaw`, `Eye`,
 * `Lid`), `Chest` …, `Body`, `Loin`, `Hips` …, `Tail1` …; then its fins. The joints are given by where they are along the
 * body (z); how high they lie is read from the hull. Bones of your own (an arm, a lure, a wing) are added to what comes back.
 *
 * **The hull** is the outline of the body at stations along it, and everything that sits on the body asks it for its
 * place (`top`, `low`, `on(z, round)`), before there is any flesh. So a breed is another hull, and its fins come along.
 *
 * **Fins** are named: `Fin.lines` run from its root to its edge, each from the leading corner to the trailing one, and
 * its rays run across them. `chains` lie side by side over it, of `joints` bones each: `Dorsal`, `Dorsal2` outward, and
 * with more chains `TailFinA`, `TailFinA2`, `TailFinB` … (so no name ends in a number) `keel`, `tailFin` and `arm` make the usual ones, `blade` one of flesh; a manta's wing,
 * a squid's hem or a seahorse's back fin is a `Fin` with lines of its own. What a clip does with them goes by their
 * `role`: 'tail' is swung by the wave, 'arm' sculls and steers, 'back' and 'belly' ripple, are spread and are folded.
 *
 * **The stroke.** `undulate(p, at)` lays a wave on the whole spine that travels from the head to the tail and grows on its way.
 * `SwimStyle` is how this one does it: `axis` 'side' (fish, sharks, eels) or 'up' (whales, dolphins, a ray's body), `much`
 * how far the tail swings, `from` where along the body it begins to (0.1 an eel, 0.3 a trout, 0.6 a tuna or a shark in armour of
 * its own), `head` how much the head swings with it. How many waves lie on the body comes from the gait: the water
 * slips past by a third, so `gaits: { swim: { stride: 0.7 } }` (body units a beat) is the speed and the length of the
 * wave in one, and they cannot disagree. An eel has a short stride (0.4), a whale a long one (1).
 * For anything that ripples and is not the spine (a tentacle, a ray's wing, an octopus' arm) there is `ripple(p, bones, …)`.
 *
 * **Things worn** are hung on the `places` (there is no neck: `neck` lies behind the head, `girth` behind the arms); `flank`, `patch`, `rig`
 * and `ribbon` lay them on a flank, and never on a flesh fin; `swimwear` are the things made for all of them.
 *
 * **Clips** are in `clips/swimmer.ts`: import it in your species. Make your own with `clip(label, kind, length, loop, fn)` from
 * there: it puts `adrift` before them, which says that there is no ground (without it the solver holds the tail up over y = 0).
 */

// ---- the outline -------------------------------------------------------------------------------------------------------------------------------
export interface Station {
  z: number;
  /** The middle of the body there (0), its half width, and how far it goes up and down from the middle. */
  y?: number;
  w: number;
  up: number;
  down?: number;
}
/** Between the middle two of four stations, `u` of the way, never past either of them (the outer two may be the same as those: an end). */
function between(z0: number, v0: number, z1: number, v1: number, z2: number, v2: number, z3: number, v3: number, u: number): number {
  const d = (v2 - v1) / (z1 - z2), a = z0 === z1 ? d : (v1 - v0) / (z0 - z1), b = z2 === z3 ? d : (v3 - v2) / (z2 - z3), h = z1 - z2, m1 = a * d <= 0 ? 0 : (2 * a * d) / (a + d), m2 = b * d <= 0 ? 0 : (2 * b * d) / (b + d), u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * v1 + (u3 - 2 * u2 + u) * h * m1 + (-2 * u3 + 3 * u2) * v2 + (u3 - u2) * h * m2;
}
export class Hull {
  st: Required<Station>[];
  constructor(st: Station[]) {
    this.st = st.map((s) => ({ y: 0, down: s.up, ...s })).sort((a, b) => b.z - a.z);
  }
  /** Where the nose and the end of the tail's stem are. */
  get nose(): number {
    return this.st[0].z;
  }
  get end(): number {
    return this.st[this.st.length - 1].z;
  }
  /** How far the flesh goes on in front of the first station: a tube's end is round. */
  get snout(): number {
    const s = this.st[0];
    return this.nose + Math.min(s.w, s.up, s.down);
  }
  /** The outline at a place along it: no station is overshot. */
  at(z: number): Required<Station> {
    const s = this.st, n = s.length;
    if (z >= s[0].z) return { ...s[0], z };
    if (z <= s[n - 1].z) return { ...s[n - 1], z };
    let i = 0;
    while (z < s[i + 1].z) i++;
    // (the paint asks this for every point of the skin: no closures in here)
    const a = s[Math.max(0, i - 1)], b = s[i], c = s[i + 1], d = s[Math.min(n - 1, i + 2)], u = (b.z - z) / (b.z - c.z);
    return { z, y: between(a.z, a.y, b.z, b.y, c.z, c.y, d.z, d.y, u), w: between(a.z, a.w, b.z, b.w, c.z, c.w, d.z, d.w, u), up: between(a.z, a.up, b.z, b.up, c.z, c.up, d.z, d.up, u), down: between(a.z, a.down, b.z, b.down, c.z, c.down, d.z, d.down, u) };
  }
  /** A place on the skin: `round` degrees round the body (0 its left side, 90 the back, -90 the belly), `out` from it (under 0: in it). */
  on(z: number, round: number, out = 0): V3 {
    const s = this.at(z), a = (round * Math.PI) / 180, v = Math.sin(a) >= 0 ? s.up : s.down, c = Math.cos(a), d = Math.sin(a), nx = c / s.w, ny = d / v, l = Math.hypot(nx, ny) || 1;
    return [s.w * c + (nx / l) * out, s.y + v * d + (ny / l) * out, z];
  }
  top(z: number, out = 0): V3 {
    return this.on(z, 90, out);
  }
  low(z: number, out = 0): V3 {
    return this.on(z, -90, out);
  }
  /** The keys of a tube of flesh with this outline, from the nose to the tail (or between two places). */
  keys(n = 13, from = this.nose, to = this.end): TubeKey[] {
    // (closer together at the ends, where it bends most)
    return Array.from({ length: n }, (_, i) => { const f = i / (n - 1), s = this.at(lerp(from, to, lerp(f, 0.5 - 0.5 * Math.cos(Math.PI * f), 0.6))); return { p: [0, s.y, s.z], r: [Math.max(0.004, s.w), Math.max(0.004, s.up), Math.max(0.004, s.down)] }; });
  }
}

// ---- fins --------------------------------------------------------------------------------------------------------------------------------------
export type FinRole = 'tail' | 'back' | 'belly' | 'arm' | 'other';
export interface Fin {
  name: string;
  role: FinRole;
  /** The bone it is rooted in; with several chains, one for each if you like. */
  on: string | string[];
  /** Left and right: the lines are the left one's. */
  pair?: boolean;
  /** From its root outward to its edge, two or more; each from the leading corner to the trailing one. One point alone: it runs out to a tip. */
  lines: V3[][];
  /** How many rays (10), how many chains of bones side by side (1), and how many bones in each (2). */
  rays?: number;
  chains?: number;
  joints?: number;
  /** How thick a ray is at its root: half of it (0.006). */
  thick?: number;
  /** How far the skin is cut back between two rays, as a share of the fin (0.05); the first `spines` rays are hard and stand out much further. */
  scallop?: number;
  spines?: number;
  /** How ragged its edge is, 0 to 1. */
  torn?: number;
  /** Folds in its edge, as a veil has: how deep (units), and how many. */
  ruffle?: number;
  folds?: number;
}
export const finBone = (f: Fin, chain: number, joint: number): string => f.name + ((f.chains ?? 1) > 1 ? 'ABCDEFGH'[chain] : '') + (joint ? joint + 1 : '');
/** A place of a fin: `f` 0 to 1 from its leading ray to its last, `v` 0 to 1 from its root to its edge. */
export function finSurface(fin: Fin): (f: number) => (v: number) => Vector3 {
  const L = fin.lines.map((l) => curve(l.map(v3)));
  return (f) => curve(L.map((l) => l(f)));
}

/** A fin on the middle line, over the back (or, `low`, under the belly), its root from `z0` back to `z1` along the hull; `edge` are the points of its outer line, [how far behind z0, how far out]. */
export function keel(h: Hull, name: string, on: string | string[], z0: number, z1: number, edge: YZ[], o: Partial<Fin> & { low?: boolean; mid?: YZ[]; sink?: number } = {}): Fin {
  const { low, mid, sink = 0.014, ...rest } = o, g = low ? -1 : 1, base = (z: number, out: number): V3 => (low ? h.low(z, out) : h.top(z, out)), a = base(z0, 0)[1], b = base(z1, 0)[1];
  const at = ([back, out]: YZ): V3 => [0, lerp(a, b, clamp(back / (z0 - z1), 0, 1)) + g * out, z0 - back];
  return { name, on, role: low ? 'belly' : 'back', lines: [[0, 0.33, 0.67, 1].map((f) => base(lerp(z0, z1, f), -sink)), ...(mid ? [mid.map(at)] : []), edge.map(at)], ...rest };
}
/** The tail's fin: `edge` from its upper tip to its lower one, [how far behind the stem, how high]. `double` lays it out as a fantail's two halves, spread so many degrees. */
export function tailFin(h: Hull, o: Partial<Fin> & { edge: YZ[]; mid?: YZ[]; root?: number; double?: number; on: string }): Fin {
  const { edge, mid, double, root = 1, ...rest } = o, e = h.at(h.end), z = h.end + 0.03;
  const at = ([back, up]: YZ): V3 => {
    // (each half hangs outward from the upper edge, where they meet)
    const s = double ? Math.sin((double * Math.PI) / 180) * clamp(0.35 + (edge[0][1] - up) / Math.max(0.05, edge[0][1] - edge[edge.length - 1][1]), 0, 1.35) : 0;
    return [back * s, e.y + up, h.end - back * Math.sqrt(1 - Math.min(0.8, s * s))];
  };
  return { name: 'TailFin', role: 'tail', pair: !!double, chains: 2, joints: 3, rays: 15, lines: [[[double ? 0.004 : 0, e.y + e.up * root, z], [double ? 0.004 : 0, e.y - e.down * root, z]], ...(mid ? [mid.map(at)] : []), edge.map(at)], ...rest };
}
/** A paired fin on the flank: its root from `z0`, `r0` degrees round the body, back to `z1`, `r1`; `edge` in units from the middle of its root: [out, up, ahead]. */
export function arm(h: Hull, name: string, on: string, root: { z0: number; r0: number; z1: number; r1: number; sink?: number }, edge: V3[], o: Partial<Fin> & { mid?: V3[] } = {}): Fin {
  const { mid, ...rest } = o, a = h.on(root.z0, root.r0, -(root.sink ?? 0.01)), b = h.on(root.z1, root.r1, -(root.sink ?? 0.01)), m: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], at = (p: V3): V3 => [m[0] + p[0], m[1] + p[1], m[2] + p[2]];
  return { name, role: 'arm', on, pair: true, rays: 9, lines: [[a, b], ...(mid ? [mid.map(at)] : []), edge.map(at)], ...rest };
}

/**
 * A fin by its middle, for one of flesh: the line it goes along from its root to its tip, how wide it is at each point of it
 * (from its leading edge to its trailing one), and which way that is (`ahead`, towards the leading edge). A shark's tail is two of them, a whale's a pair.
 */
export function blade(name: string, on: string, role: FinRole, path: V3[], chord: number[], o: Partial<Fin> & { ahead?: V3 } = {}): Fin {
  const { ahead = [0, 0, 1], ...rest } = o, d = new Vector3(...ahead).normalize(), put = (p: V3, w: number): V3 => [p[0] + d.x * w, p[1] + d.y * w, p[2] + d.z * w];
  return { name, role, on, lines: path.map((p, i) => [put(p, chord[i] / 2), put(p, -chord[i] / 2)]), ...rest };
}

// ---- the skeleton ------------------------------------------------------------------------------------------------------------------------------
/** How it swims: see above. Lengths are shares of the body. */
export interface SwimStyle {
  axis: 'side' | 'up';
  much: number;
  head: number;
  from: number;
  /** How far the water slips past: the body gets so much of the way its wave goes. */
  slip: number;
  /** How much its paired fins work (1 a goldfish, 0.15 a shark, which holds them stiff) and how often a second. */
  arms: number;
  armRate: number;
  /** How soft its fins are: 1; a veil 2, a tuna's blades 0.2. */
  soft: number;
  /** How far it leans into a turn, degrees; how far its mouth hangs open when it does nothing with it. */
  bank: number;
  gape: number;
}
const STYLE: SwimStyle = { axis: 'side', much: 0.1, head: 0.18, from: 0.28, slip: 0.7, arms: 1, armRate: 1, soft: 1, bank: 6, gape: 0 };
/** An animal's bones, with what the clips have to know of a swimmer. */
export class SwimSkel extends Skel {
  afloat = true;
  style: SwimStyle = { ...STYLE };
  fins: Fin[] = [];
  /** The nose, and the end of the tail's stem. */
  nose = new Vector3(0, 0, 0.5);
  end = new Vector3(0, 0, -0.4);
  /** By fin (its left one): the line its root lies along, the way it stands out, and the way it is moved by a `flap` over 0. */
  frames: Record<string, { hinge: Vector3; out: Vector3; normal: Vector3; lead: Vector3 }> = {};
  /** The bones of a fin, chain by chain from the root out, without their sides. */
  bones(f: Fin): string[][] {
    return Array.from({ length: f.chains ?? 1 }, (_, c) => Array.from({ length: f.joints ?? 2 }, (_, j) => finBone(f, c, j)));
  }
}
export interface SwimJoints {
  hull: Hull;
  /** Where along the body (z) each joint is: the one the head turns about, those between it and the root (nearest to the root first), those behind the root, and the tail's; the last of these bones ends where the hull does. */
  head: number;
  chest: number[];
  back: number[];
  tail: number[];
  /** The jaw's hinge, [y, z]; the left eye. */
  jaw?: YZ;
  eye?: V3;
  fins?: Fin[];
  style?: Partial<SwimStyle>;
}
const CHEST = ['Chest', 'Chest2', 'Chest3', 'Chest4'], BACK = ['Loin', 'Hips', 'Hips2', 'Hips3', 'Hips4'];
export function swimmer(q: SwimJoints): SwimSkel {
  const s = new SwimSkel(), h = q.hull, mid = (z: number): V3 => { const e = h.at(z); return [0, e.y + (e.up - e.down) * 0.4, z]; };
  s.bone('Body', null, [0, 0, 0]);
  const chain = (names: string[], z: number[], from: string) => { let up = from; z.forEach((v, i) => (s.bone(names[i], up, mid(v)), (up = names[i]))); return up; };
  const tail = q.tail.map((_, i) => `Tail${i + 1}`), neck = chain(CHEST, q.chest, 'Body');
  s.bone('Head', neck, mid(q.head));
  if (q.jaw) s.bone('Jaw', 'Head', [0, ...q.jaw]);
  if (q.eye) s.pair('Eye', 'Head', q.eye).pair('Lid', 'Head', q.eye);
  chain(tail, q.tail, chain(BACK, q.back, 'Body'));
  s.roles = { front: CHEST.slice(0, q.chest.length), back: BACK.slice(0, q.back.length), neck: [], head: 'Head', jaw: q.jaw ? 'Jaw' : undefined, tail, ears: [], eye: q.eye ? 'Eye' : undefined, lid: q.eye ? 'Lid' : undefined, wing: [] };
  s.nose.set(0, h.st[0].y, h.nose);
  s.end.set(0, h.at(h.end).y, h.end);
  Object.assign(s.style, q.style);
  for (const f of q.fins ?? []) addFin(s, f);
  return s;
}
/** The bones of one more fin. */
export function addFin(s: SwimSkel, fin: Fin): void {
  const at = finSurface(fin), C = fin.chains ?? 1, J = fin.joints ?? 2;
  for (let c = 0; c < C; c++) {
    const ray = at((c + 0.5) / C);
    for (let j = 0; j < J; j++) {
      const p = ray(j ? (j / J) * 0.95 : 0.02).toArray() as V3, up = j ? finBone(fin, c, j - 1) : Array.isArray(fin.on) ? fin.on[Math.min(c, fin.on.length - 1)] : fin.on;
      if (fin.pair) s.pair(finBone(fin, c, j), up, p);
      else s.bone(finBone(fin, c, j), up, p);
    }
  }
  const lead = at(0), last = at(1), hinge = last(0).sub(lead(0)).normalize(), out = at(0.5)(1).sub(at(0.5)(0)).normalize(), normal = new Vector3().crossVectors(hinge, out);
  if (normal.lengthSq() < 1e-6) normal.set(1, 0, 0);
  normal.normalize();
  // (over 0 a fin goes out from the body or up; one on the middle line goes to the left)
  if (normal.dot(new Vector3(1, fin.pair ? 0.35 : 0, 0)) < 0) normal.negate(), hinge.negate();
  s.fins.push(fin);
  s.frames[fin.name] = { hinge, out, normal, lead: lead(0.5).sub(last(0.5)).normalize() };
}
/** The bones the trunk lies along, for a tube of flesh from the nose to the tail. */
export const along = (k: Kit): string[] => { const r = k.skel.roles; return [r.head, ...[...r.front].reverse(), k.skel.names[0], ...r.back, ...r.tail]; };

// ---- fins as they are drawn -------------------------------------------------------------------------------------------------------------------
const finNamed = (k: Kit, name: string): Fin => { const f = (k.skel as SwimSkel).fins.find((x) => x.name === name); if (!f) throw new Error(`no fin ${name}`); return f; };
/** The bones that move a place of a fin: at its root those of the body under it (`body`). */
function finSkin(k: Kit, fin: Fin, side: 1 | -1, body: Skin, f: number, v: number): Skin {
  const C = fin.chains ?? 1, J = fin.joints ?? 2, s = body.slice(), name = (c: number, j: number) => k.skel.index[(fin.pair ? (side > 0 ? 'Left' : 'Right') : '') + finBone(fin, c, j)], x = clamp(f * C - 0.5, 0, C - 1), c0 = Math.min(C - 1, Math.floor(x)), t = smoothstep(0.1, 0.9, x - c0);
  const out = smoothstep(0, 0.3 / J, v);
  for (let i = 0; i < s.length; i++) s[i] *= 1 - out;
  for (const [c, w] of [[c0, 1 - t], [Math.min(C - 1, c0 + 1), t]] as const) {
    let left = w * out;
    for (let j = 0; j < J; j++) {
      const go = j < J - 1 ? smoothstep((j + 1) / J - 0.45 / J, (j + 1) / J + 0.45 / J, v) : 0;
      s[name(c, j)] += left * (1 - go);
      left *= go;
    }
  }
  return s;
}
/**
 * A thin fin with rays, drawn in the coat's own colours (the paint is asked about every point of it: `finOf`), or on a
 * `channel` of its own. `web` lets its skin run out into a second channel from so far out (0 to 1), its rays standing on
 * over it: for one that light comes through give that channel `{ kind: 'glass', opacity: 0.6 }`.
 */
export function drawFin(k: Kit, name: string, o: { channel?: string; web?: { channel: string; from: number }; rows?: number } = {}): void {
  const fin = finNamed(k, name), R = fin.rays ?? 10, per = k.detail > 0.55 ? 4 : 2, cols = (R - 1) * per + 1, rows = k.n(o.rows ?? 9), at = finSurface(fin), thick = fin.thick ?? 0.006, cut = fin.scallop ?? 0.05, torn = fin.torn ?? 0, spines = fin.spines ?? 0;
  const P: Vector3[][] = Array.from({ length: rows + 1 }, () => []), spot: { f: number; v: number; m: number }[] = [], roots: Vector3[] = [];
  for (let c = 0; c < cols; c++) {
    const i = Math.floor(c / per), g = c / per - i, m = 1 - Math.abs(2 * g - 1), f = c / (cols - 1), ray = at(f), n = i + 17 * fin.name.length;
    const back = m * (i < spines ? 0.3 : cut + torn * 0.35 * Math.pow(hash(n * 1.7), 2.5)) + torn * 0.1 * hash(Math.round(c / per) * 3.1 + fin.name.length);
    roots.push(ray(0));
    for (let r = 0; r <= rows; r++) {
      const v = Math.pow(r / rows, 0.9) * (1 - back);
      P[r].push(ray(v));
      spot[r * cols + c] = { f, v, m };
    }
  }
  // the way it faces at every point, and the folds of a veil along it
  const N = P.map((row, r) => row.map((_, c) => {
    const a = P[r][Math.max(0, c - 1)], b = P[r][Math.min(cols - 1, c + 1)], d = P[Math.max(0, r - 1)][c], e = P[Math.min(rows, r + 1)][c];
    return b.clone().sub(a).cross(e.clone().sub(d));
  }));
  const face = N.flat().reduce((a, n) => a.add(n), new Vector3()).normalize();
  for (const row of N) for (const n of row) { if (n.lengthSq() < 1e-16) n.copy(face); n.normalize(); if (n.dot(face) < 0) n.negate(); }
  if (fin.ruffle) for (let r = 0; r <= rows; r++) for (let c = 0; c < cols; c++) { const { f, v } = spot[r * cols + c]; P[r][c].addScaledVector(N[r][c], fin.ruffle * v * v * Math.sin(TAU * ((fin.folds ?? 2.5) * f + 0.3 * v))); }
  const half = (r: number, c: number): number => {
    if (r === rows || c === 0 || c === cols - 1) return 0.0004;
    const { v, m, f } = spot[r * cols + c], hard = f * (R - 1) < spines ? 1.35 : 1;
    return thick * hard * (1 - 0.78 * v) * (0.3 + 0.7 * Math.pow(1 - m, 1.5)) + 0.0005;
  };
  const sides: (1 | -1)[] = fin.pair ? [1, -1] : [1];
  for (const s of sides) {
    const skins: Skin[] = [], body = roots.map((p) => k.trunkAt(p.clone().multiply(new Vector3(s, 1, 1)))), web = o.web ? Math.round(o.web.from * rows) : rows + 1;
    for (let r = 0; r <= rows; r++) for (let c = 0; c < cols; c++) { const q = spot[r * cols + c]; skins.push(finSkin(k, fin, s, body[c], q.f, q.v)); }
    const layer = (sink: Sink, sg: number, r0: number, r1: number, thin = 1, only?: (j: number) => boolean) => {
      const nr = r1 - r0 + 1, A = new Float32Array(nr * cols * 3), H = new Float32Array(A.length);
      for (let r = r0; r <= r1; r++) for (let c = 0; c < cols; c++) { const p = P[r][c], n = N[r][c], h = half(r, c) * sg * thin, i = ((r - r0) * cols + c) * 3; A.set([(p.x + n.x * h) * s, p.y + n.y * h, p.z + n.z * h], i); H.set([n.x * sg * s, n.y * sg, n.z * sg], i); }
      addGrid(sink, nr, cols, A, (i, c) => skins[(i + r0) * cols + c], { hint: H, cut: only && ((_i, j) => !only(j)) });
    };
    if (o.channel) { layer(k.sink(o.channel), 1, 0, rows); layer(k.sink(o.channel), -1, 0, rows); continue; }
    const sink = k.sink('coat'), coat = (sg: number, r0: number, r1: number, only?: (j: number) => boolean) => {
      const from = sink.count;
      layer(sink, sg, r0, r1, 1, only);
      for (let i = from; i < sink.count; i++) { const q = spot[i - from + r0 * cols]; k.tags.push({ sink: 'coat', from: i, to: i + 1, on: `fin|${name}|${q.f.toFixed(3)}|${q.v.toFixed(3)}|${q.m.toFixed(2)}`, at: null, tip: 1 }); }
    };
    const end = Math.min(rows, web);
    for (const sg of [1, -1]) coat(sg, 0, end);
    if (web < rows) {
      // (over the clear part only the rays are drawn, as thin strips)
      for (const sg of [1, -1]) coat(sg, web, rows, (j) => j % per === 0 || j % per === per - 1);
      layer(k.sink(o.web!.channel), 1, web, rows, 0.2);
    }
  }
}
/** All of them that `fleshFin` has not drawn, or those with these names. */
export function drawFins(k: Kit, names: string[] = (k.skel as SwimSkel).fins.map((f) => f.name), o: Parameters<typeof drawFin>[2] = {}): void {
  for (const n of names) drawFin(k, n, o);
}
/**
 * A fin of flesh, of one skin with the body (a shark's, a whale's): a blade as thick as `thick` (half of it, at its root and
 * at its tip), that runs out into the body over `k`. The paint knows it by its name (`p.part` is 'Dorsal', `p.s` 0 at the root and 1 at its tip).
 */
export function fleshFin(k: Kit, name: string, o: { thick?: [number, number]; k?: number; n?: number } = {}): void {
  const fin = finNamed(k, name), at = finSurface(fin), a = at(0), b = at(1), n = o.n ?? 6, [t0, t1] = o.thick ?? [0.02, 0.008], C = fin.chains ?? 1, fr = (k.skel as SwimSkel).frames[name];
  if (C > 1) throw new Error(`${name}: a fin of flesh has one chain of bones (draw a tail in two fins)`);
  const pts = Array.from({ length: n }, (_, i) => { const v = i / (n - 1), p = a(v), q = b(v); return { m: p.clone().lerp(q, 0.5), d: q.sub(p), v }; });
  const draw = () => k.flesh.limb(name, o.k ?? 0.03, () => k.flesh.tube({
    part: name, bones: [Array.isArray(fin.on) ? fin.on[0] : fin.on, ...(k.skel as SwimSkel).bones(fin)[0].map((x) => (fin.pair ? 'Left' + x : x))], side: fr.normal.toArray() as V3, k: 0.01, e: 2, cap: 0.7,
    keys: pts.map(({ m, d, v }, i) => {
      // (a tube is cut square to the way it goes, and a fin along the body: what leans back is so much narrower)
      const way = pts[Math.min(n - 1, i + 1)].m.clone().sub(pts[Math.max(0, i - 1)].m).normalize(), l = d.length(), wide = Math.sqrt(Math.max(0.05, 1 - (l > 1e-6 ? d.dot(way) / l : 0) ** 2)) * l * 0.5;
      return { p: m.toArray() as V3, r: [lerp(t0, t1, Math.pow(v, 0.8)), Math.max(t1 * 1.1, wide)] as [number, number] };
    }),
  }));
  if (fin.pair) k.flesh.both(draw);
  else draw();
}

// ---- the paint ---------------------------------------------------------------------------------------------------------------------------------
export interface FinSpot {
  name: string;
  /** From the leading ray to the last, from the root to the edge, and from a ray (0) to the middle between two (1). */
  f: number;
  v: number;
  between: number;
}
/** Which place of a thin fin the paint is asked about, or null if it is none. */
export function finOf(p: Spot): FinSpot | null {
  if (!p.on.startsWith('fin|')) return null;
  const [, name, f, v, m] = p.on.split('|');
  return { name, f: +f, v: +v, between: +m };
}
/** A fin's own look: rays darker (or lighter) than the skin between them. */
export function rayed(p: Spot, q: FinSpot, ray: [number, number, number], much = 0.45): Spot {
  return p.mix(ray, much * (1 - smoothstep(0.1, 0.75, q.between)) * (0.45 + 0.55 * q.v));
}
/**
 * Scales in rows, each lying over the one behind it: `line` is 1 on the dark edge of one, `shade` 1 where it comes out from under
 * the one before it, `lit` 1 on its middle, `id` a number of its own (0 to 1). `size` is from one to the next, reference units.
 */
export function scales(p: Spot, size: number, thick = 0.13): { line: number; shade: number; lit: number; id: number } {
  // (across the body the way is measured up its side and in over its back, so that rows stay as wide there; they meet along the side)
  const w = -p.z / size, ax = Math.abs(p.x), v = (p.y + (p.ny >= 0 ? -ax : ax) * 0.75) / (size * 0.92);
  let i = Math.floor(w) - 1;
  for (let n = 0; n < 4; n++, i++) {
    const q = v + (i & 1 ? 0.5 : 0), j = Math.floor(q), c = q - j - 0.5, edge = i + 0.95 * Math.sqrt(Math.max(0, 1 - 3.4 * c * c));
    if (edge < w) continue;
    const before = i - 1 + 0.95 * Math.sqrt(Math.max(0, 1 - 3.4 * (0.5 - Math.abs(c)) ** 2)), d = edge - w;
    return { line: 1 - smoothstep(thick * 0.6, thick * 1.3, d), shade: 1 - smoothstep(0, 0.5, w - before), lit: smoothstep(0.55, 0.15, Math.hypot(c * 1.5, d - 0.45)), id: hash(i * 7.3 + j * 13.1) };
  }
  return { line: 0, shade: 0, lit: 0, id: 0 };
}
/** The line along its side that a fish feels the water with: 1 on it. `at` says how high it lies at a place along the body. */
export function lateral(p: Spot, at: (z: number) => number, wide = 0.005, dots = 0.018): number {
  const d = Math.abs(p.y - at(p.z)), f = Math.abs(((p.z / dots) % 1 + 1) % 1 - 0.5) * 2;
  return (1 - smoothstep(wide * 0.6, wide * 1.2, d)) * smoothstep(0.1, 0.35, f);
}
export interface Mouth { corner: V3; tip: V3; open: number; gap?: number; sag?: number }
/**
 * Whether a place is inside the mouth that `Flesh.mouth` has cut with the same numbers, 0 to 1: call it at the end of the paint
 * (`if (p.cut === 'mouth') …`) with `p.cut = null`, or what is cut is coloured triangle by triangle and the lips are jagged.
 */
export function inMouth(p: Spot, m: Mouth, wide = 0.0022): number {
  const dy = m.tip[1] - m.corner[1], dz = m.tip[2] - m.corner[2], l = Math.hypot(dy, dz), qy = p.y - m.corner[1], qz = p.z - m.corner[2], f = (qy * dy + qz * dz) / l, n = (-qy * dz + qz * dy) / l, gap = (m.gap ?? 0.006) / 2, t = Math.tan((m.open * Math.PI) / 360), u = clamp(f / (l * 1.6), 0, 1);
  const d = f < 0 ? Math.hypot(f, n) - gap : (Math.abs(n - (m.sag ?? 0) * 4 * u * (1 - u)) - gap - f * t) / Math.sqrt(1 + t * t);
  return 1 - smoothstep(wide * 0.6, wide * 1.4, d);
}
/** Light that falls through the water on a back: a net of bright lines, 0 to 1. */
export function caustic(p: Spot, size = 0.12, seed = 0): number {
  const a = Math.abs(noise(p.x, p.y * 0.5, p.z, size, seed) - 0.5), b = Math.abs(noise(p.x, p.y * 0.5, p.z, size * 0.7, seed + 9) - 0.5);
  return (1 - smoothstep(0.02, 0.07, Math.min(a, b))) * smoothstep(0.3, 0.8, p.ny);
}

// ---- where things are worn --------------------------------------------------------------------------------------------------------------------
/** The places of a body without a neck: `collar` and `girth` are where along it (z) those two go round, `saddle` where one sits. Call it in `parts`. */
export function places(k: Kit, h: Hull, o: { hat: number; collar: number; girth: number; saddle: number; tail: number }): void {
  const ring = (name: string, bone: string, z: number) => { const s = h.at(z), a = h.at(z + 0.02), b = h.at(z - 0.02), mid = (e: Required<Station>) => e.y + (e.up - e.down) / 2, d = new Vector3(0, mid(a) - mid(b), 0.04).normalize(); k.anchor(name, { bone, at: [0, mid(s), z], up: [0, d.z, -d.y], ahead: d, r: (s.w + (s.up + s.down) / 2) / 2 }); };
  const seat = (name: string, bone: string, z: number, lean: number, r: number) => { const p = h.top(z), hit = k.flesh.hit([0, h.at(z).y, z], [0, 1, 0], 2, true) ?? v3(p), n = k.flesh.normal(hit.x, hit.y, hit.z, new Vector3(), undefined, true).setX(0).lerp(new Vector3(0, 1, 0), lean).normalize(); k.anchor(name, { bone, at: hit, up: n, ahead: [0, 0, 1], r }); };
  const near = (z: number) => { let best = 'Body', d = Infinity; for (const b of along(k)) { const e = Math.abs(k.j(b)[2] - z); if (e < d) (d = e), (best = b); } return best; };
  seat('hat', k.skel.roles.head, o.hat, 0.45, h.at(o.hat).w);
  ring('neck', k.skel.roles.head, o.collar);
  ring('girth', near(o.girth), o.girth);
  seat('saddle', near(o.saddle), o.saddle, 0.3, h.at(o.saddle).w);
  ring('tail', near(o.tail), o.tail);
  const n = k.flesh.hit([0, h.at(h.nose - 0.05).y, h.nose - 0.05], [0, 0, 1]);
  if (n) k.anchor('nose', { bone: k.skel.roles.head, at: n, up: [0, 0.3, 1], ahead: [0, 0, 1], r: h.at(h.nose - 0.03).w });
}

// ---- what they wear ----------------------------------------------------------------------------------------------------------------------------
/** A place on the trunk's skin (its flesh fins are not asked), the way it faces and the bones that move it. */
export interface Place { p: Vector3; n: Vector3; skin: Skin }
/** `round` degrees round the body at `z` (0 its left side, 90 its back, 180 its right side), `out` from the skin. */
export function flank(k: Kit, z: number, round: number, out = 0): Place {
  const J = along(k).map((b) => k.j(b)), i = clamp(J.findIndex((j) => j[2] < z), 1, J.length - 1) || J.length - 1, a = J[i - 1], b = J[i], y = lerp(a[1], b[1], clamp((a[2] - z) / (a[2] - b[2] || 1), 0, 1)), q = (round * Math.PI) / 180, d = new Vector3(Math.cos(q), Math.sin(q), 0);
  return lay(k, k.flesh.hit([0, y, z], d, 2, true) ?? new Vector3(0, y, z), out);
}
/** The nearest place of the skin to a point. */
export function lay(k: Kit, q: Vector3, out = 0): Place {
  const { p, n } = k.flesh.onto(q, true), skin = k.trunkAt(p);
  return { p: p.addScaledVector(n, out), n, skin };
}
/** A matrix that stands a thing (+Y up, +Z ahead) on a place. */
export function stud(at: { p: Vector3; n: Vector3 }, ahead: V3 | Vector3 = [0, 0, 1], o: { up?: number; ahead?: number; left?: number } = {}): Matrix4 {
  const y = at.n.clone().normalize(), z = v3(ahead).addScaledVector(y, -v3(ahead).dot(y)).normalize(), x = new Vector3().crossVectors(y, z);
  return new Matrix4().makeBasis(x, y, z).setPosition(at.p.clone().addScaledVector(y, o.up ?? 0).addScaledVector(z, o.ahead ?? 0).addScaledVector(x, o.left ?? 0));
}
/** A round (or, `square`, a rounded square) piece that follows the skin: a patch, a number's plate, a saddle's flap. `r` is [across, along] the body; `hem` draws its edge in a channel of its own. Returns how a point of it lies, from [-1, -1] to [1, 1], `up` over it. */
export function patch(k: Kit, channel: string, at: Place, r: [number, number], o: { off?: number; thick: number; hem?: string; square?: boolean }): (x: number, z: number, up?: number) => Place {
  const m = stud(at), rows = 6, cols = k.n(32), off = o.off ?? 0.002, n = o.square ? 5 : 2;
  const put = (x: number, z: number, up = 0): Place => lay(k, new Vector3(x * r[0], 0, z * r[1]).applyMatrix4(m), off + o.thick + up);
  const P = new Float32Array((rows + 2) * cols * 3), H = new Float32Array(P.length), skins: Skin[] = [], edge: Vector3[] = [], es: Skin[] = [];
  for (let i = 0; i <= rows + 1; i++) for (let c = 0; c < cols; c++) {
    const a = (c / cols) * TAU, ca = Math.cos(a), sa = Math.sin(a), g = 1 / Math.pow(Math.abs(ca) ** n + Math.abs(sa) ** n, 1 / n), f = Math.max(0.001, Math.min(1, i / rows)) * g, q = put(ca * f, sa * f, i > rows ? -o.thick - off * 0.5 : 0), j = (i * cols + c) * 3;
    P.set([q.p.x, q.p.y, q.p.z], j);
    H.set([q.n.x, q.n.y, q.n.z], j);
    skins.push(q.skin);
    if (i === rows) edge.push(q.p.clone().addScaledVector(q.n, -o.thick * 0.4)), es.push(q.skin);
  }
  addGrid(k.sink(channel), rows + 2, cols, P, (i, c) => skins[i * cols + c], { closed: true, hint: H });
  if (o.hem) sweep(k.sink(o.hem), edge, o.thick * 1.15, (_p, f) => es[Math.round(f * cols) % cols], { closed: true, cols: 6 });
  return put;
}
/**
 * What a harness, a pack or a saddle is held by: a strap behind the head (at the place `neck`), one round the body at `girth`, and one along each side at `round` degrees, over the arms, with buckles.
 * `wide` is a share of the neck's `r` (0.24). Returns the points of the straps on top, [the front one's, the back one's].
 */
export function rig(k: Kit, strap: string, metal: string, o: { wide?: number; round?: number; back?: number } = {}): { wide: number; thick: number; front: Vector3; back: Vector3 } {
  const a = k.need('neck'), g = k.need('girth'), w = a.r * (o.wide ?? 0.24), t = a.r * 0.055, z1 = o.back ?? g.at.z, c1 = flank(k, z1, 90).p.add(flank(k, z1, -90).p).multiplyScalar(0.5);
  const A = k.strap(strap, a.at, a.ahead, { wide: w, thick: t, skin: k.trunkAt }), B = k.strap(strap, c1, [0, 0, 1], { wide: w, thick: t, skin: k.trunkAt });
  for (const side of [1, -1]) {
    const at = side > 0 ? o.round ?? 34 : 180 - (o.round ?? 34), n = 9, pts = Array.from({ length: n }, (_, i) => flank(k, lerp(a.at.z, z1, i / (n - 1)), at, t * 0.75));
    sweep(k.sink(strap), pts.map((q) => q.p), () => [t * 0.7, w * 0.42], (_p, f) => pts[Math.round(f * (n - 1))].skin, { cols: 8, up: pts[4].n, caps: true });
    // where the straps meet: a ring on a pad
    for (const e of [pts[0], pts[n - 1]]) { const m = stud(e, [0, 0, 1], { up: t * 0.5 }), R = w * 0.62, ring = Array.from({ length: 16 }, (_, i) => new Vector3(Math.cos((i / 16) * TAU) * R, 0, Math.sin((i / 16) * TAU) * R).applyMatrix4(m)); sweep(k.sink(metal), ring, t * 0.62, e.skin, { closed: true, cols: 6, up: e.n }); }
    // a buckle in the middle
    const b = pts[4], x = pts[5].p.clone().sub(pts[3].p).normalize(), y = new Vector3().crossVectors(b.n, x), q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => b.p.clone().addScaledVector(b.n, t).addScaledVector(x, u * w * 0.42).addScaledVector(y, v * w * 0.62));
    q.forEach((p, i) => sweep(k.sink(metal), [p, p.clone().lerp(q[(i + 1) % 4], 0.5), q[(i + 1) % 4]], t * 0.42, b.skin, { cols: 6, caps: true }));
    sweep(k.sink(metal), [q[0].clone().lerp(q[3], 0.5), q[1].clone().lerp(q[2], 0.5)], t * 0.34, b.skin, { cols: 6, caps: true });
  }
  return { wide: w, thick: t, front: A[0].p.clone(), back: B[0].p.clone() };
}
/** A ribbon tied into a bow at a place, its loops out along `across`: `r` from the knot to the end of a loop. Its two ends hang the way `hang` says. */
export function ribbon(k: Kit, channel: string, at: Place, across: Vector3, r: number, hang = new Vector3(0, -1, 0)): void {
  const s = k.sink(channel), c = at.p.clone().addScaledVector(at.n, r * 0.1), x = across.clone().addScaledVector(at.n, -across.dot(at.n)).normalize(), y = new Vector3().crossVectors(at.n, x);
  for (const g of [1, -1]) {
    // a loop: out over the top, round, and back under
    const loop = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 2, f = Math.sin(a / 2) ** 0.8; return c.clone().addScaledVector(x, g * r * f).addScaledVector(at.n, r * 0.24 * Math.sin(a) * (0.5 + 0.5 * f) + r * (0.05 + 0.3 * f * f)).addScaledVector(y, r * 0.1 * f); });
    sweep(s, loop, (f) => [r * 0.028, r * (0.1 + 0.27 * Math.sin(Math.PI * f) ** 1.4)], at.skin, { cols: 8, up: at.n, caps: true });
    // an end, cut slanting
    const d = hang.clone().addScaledVector(x, g * 0.75).normalize(), tail = [0, 0.35, 0.7, 1].map((v) => c.clone().addScaledVector(d, r * 1.05 * v).addScaledVector(at.n, r * (0.16 * Math.sin(v * 4) - 0.02 + 0.05 * v)));
    sweep(s, tail, (f) => [r * 0.025, r * (0.1 + 0.09 * f)], at.skin, { cols: 6, up: at.n, caps: true });
  }
  const knot = [-1, -0.5, 0, 0.5, 1].map((v) => c.clone().addScaledVector(y, v * r * 0.15).addScaledVector(at.n, r * 0.13 * (1 - 0.55 * v * v)));
  sweep(s, knot, (f) => [r * 0.07, r * (0.13 + 0.03 * Math.cos(f * TAU))], at.skin, { cols: 8, up: at.n, caps: true });
}

/** A point of a thing that stands on a matrix. */
export const at3 = (m: Matrix4, x: number, y: number, z: number): Vector3 => new Vector3(x, y, z).applyMatrix4(m);
/** A closed ring of cord on a matrix: a hem, a rivet's washer, the rim of a glass. */
export const hoop = (k: Kit, ch: string, m: Matrix4, r: number, y: number, thick: number, skin: ReturnType<Kit['on']>, squash = 1): void => k.cord(ch, Array.from({ length: 17 }, (_, i) => at3(m, Math.cos((i / 16) * TAU) * r * squash, y, Math.sin((i / 16) * TAU) * r)), thick, skin, { cols: 6 });
const SHARED: WearDef[] = [
  {
    id: 'fish-lamp', label: 'Lamp helmet', about: 'A diver\'s helmet with a rib over the top, a strap under the chin and a lamp that can be seen a long way down.', slot: 'head', for: [],
    channels: { shell: { kind: 'plastic', color: '#e0a02c' }, strap: { kind: 'rubber', color: '#2e3034' }, metal: { kind: 'metal', color: '#aab2b5' }, glow: { kind: 'glow', color: '#fff2b0' } },
    build(k) {
      const a = k.need('hat'), r = a.r, s = k.on(a.bone), m = k.stand('hat', { up: -r * 0.52, ahead: -r * 0.05 }), y = (f: number) => r * 1.16 * Math.sqrt(1 - f * f), P = [1, 0.97, 0.88, 0.72, 0.5, 0.26, 0].map((f) => [f * r * 1.14, y(f)] as [number, number]);
      lathe(k.sink('shell'), P, m, s, { cols: k.n(26), warp: (p) => { p.z *= 1.18; } });
      lathe(k.sink('strap'), [[r * 1.05, r * 0.16], [r * 1.16, r * 0.0], [r * 1.24, r * -0.03], [r * 1.25, r * 0.06], [r * 1.13, r * 0.2]], m, s, { cols: k.n(26), warp: (p) => { p.z *= 1.18; } });
      for (const x of [-0.42, 0, 0.42]) k.cord('shell', [-0.92, -0.5, 0, 0.5, 0.9].map((z) => at3(m, x * r * (1 - 0.35 * z * z), y(Math.min(0.96, Math.hypot(x * (1 - 0.35 * z * z), z) / 1.14)) + r * 0.03, z * r * 1.3)), r * 0.075, s, { cols: 6 });
      // the lamp: a can on a bracket, its glass ahead
      const l = m.clone().multiply(new Matrix4().makeTranslation(0, r * 0.95, r * 1.12)).multiply(new Matrix4().makeRotationX(Math.PI / 2 - 0.12));
      cyl(k.sink('metal'), l, r * 0.36, r * 0.3, r * 0.5, s, 18);
      hoop(k, 'strap', l, r * 0.36, r * 0.24, r * 0.06, s);
      hoop(k, 'metal', l, r * 0.33, -r * 0.08, r * 0.035, s);
      lathe(k.sink('glow'), [[r * 0.32, r * 0.25], [r * 0.26, r * 0.33], [r * 0.12, r * 0.37], [0, r * 0.38]], l, s, { cols: 16 });
      box(k.sink('strap'), m.clone().multiply(new Matrix4().makeTranslation(0, r * 0.82, r * 0.9)), [r * 0.26, r * 0.34, r * 0.3], s);
      // under the chin, or as far down as it goes: a band on the head, with its buckle at the left
      const z = a.at.z - r * 0.05, w = flank(k, z, 0).p, from = (Math.asin(Math.min(0.97, (1.1 * r) / w.x)) * 180) / Math.PI - 14, out = k.strap('strap', [0, w.y, z], [0, 0.12, 1], { wide: r * 0.2, thick: r * 0.05, arc: [from, 360 - from], skin: k.trunkAt }), b = out[Math.round(out.length * 0.2)];
      // (where the mouth stands open there is no band all round, and no buckle on it)
      if (b) buckle(k, 'metal', b, r * 0.24, new Vector3(0, 1, 0).addScaledVector(b.n, -b.n.y), k.trunkAt(b.p));
    },
  },
  {
    id: 'fish-patch', label: 'Eye patch', about: 'Leather over the left eye. Nobody has ever asked twice.', slot: 'face', for: [],
    channels: { leather: { kind: 'leather', color: '#2d2726' }, strap: { kind: 'leather', color: '#5a3a2a' }, thread: { kind: 'cloth', color: '#d8c49a' } },
    build(k) {
      const e = k.rims[0], c = new Vector3(...e.at), r = Math.max(e.r * 1.2, 0.03), s = k.on('Head'), stalk = c.x > 0.15, n = stalk ? new Vector3(1, 0.1, 0.2).normalize() : new Vector3(1, 0.12, 0.3).normalize(), m = stud({ p: c, n }, [0, 1, 0.1]);
      // a dome over the eye, its rim on the skin
      lathe(k.sink('leather'), [[0, 1.12], [0.42, 1.08], [0.8, 0.86], [1.06, 0.5], [1.18, 0.14], [1.12, 0.02]].map(([x, y]) => [x * r, y * r] as [number, number]).reverse(), m, s, { cols: k.n(24), warp: (p) => { p.z *= p.z < 0 ? 1.16 : 0.98; } });
      hoop(k, 'leather', m, r * 1.14, r * 0.12, r * 0.1, s);
      for (let i = 0; i < 12; i++) { const q = (i / 12) * TAU, w = (f: number, y: number) => at3(m, Math.cos(q) * r * f, r * y, Math.sin(q) * r * f * (Math.sin(q) < 0 ? 1.16 : 0.98)); k.cord('thread', [w(1.02, 0.6), w(0.93, 0.76), w(0.83, 0.88)], r * 0.035, s, { cols: 5 }); }
      if (stalk) {
        // (an eye at the end of a hammer: the band goes round the hammer behind it)
        const o = k.strap('strap', [c.x - r * 1.5, c.y - 0.002, c.z - r * 0.4], [1, 0, 0], { wide: r * 0.5, thick: r * 0.13, limbs: true, skin: () => s }), t = [0.1, 0.4].map((f) => o[Math.round(o.length * f)].p);
        for (const p of t) k.cord('strap', [p, p.clone().lerp(at3(m, 0, r * 0.4, 0), 0.5).add(new Vector3(0, (p.y > c.y ? 1 : -1) * r * 0.3, 0)), at3(m, 0, r * 0.3, (p.y > c.y ? 1 : -1) * r * 1.05)], [r * 0.09, r * 0.2], s, { up: new Vector3(0, 1, 0) });
      } else k.strap('strap', [0, c.y - 0.01, c.z - 1.3 * e.r], new Vector3((-1.3 * e.r) / Math.max(0.02, c.x), 0, 1), { wide: r * 0.42, thick: r * 0.11, skin: () => s });
    },
  },
  {
    id: 'fish-number', label: 'Racing number', about: 'A number on each side, laced to a band. It has not lost yet.', slot: 'body', for: [],
    channels: { band: { kind: 'stripe', color: '#c23a2e' }, plate: { kind: 'cloth', color: '#f5f1e4' }, hem: { kind: 'cloth', color: '#1f2a44' }, ink: { kind: 'cloth', color: '#1f2a44' }, metal: { kind: 'metal', color: '#b9bcc0' } },
    build(k) {
      const g = k.need('girth'), shark = (k.skel as SwimSkel).fins.some((f) => f.name === 'TailUp'), z = shark ? g.at.z - g.r * 0.1 : g.at.z, side = flank(k, z, shark ? 22 : 12), t = g.r * 0.05, R = Math.min(g.r * 0.62, k.flesh.hit([0, side.p.y, z], [0, 1, 0], 2, true)!.y - side.p.y + g.r * 0.1), c = flank(k, z, 90).p.add(flank(k, z, -90).p).multiplyScalar(0.5);
      const out = k.strap('band', c, [0, 0, 1], { wide: R * 0.62, thick: t * 0.8, skin: k.trunkAt }), b = out[Math.round(out.length * 0.42)];
      buckle(k, 'metal', b, R * 0.5, new Vector3(0, 1, 0).addScaledVector(b.n, -b.n.y), k.trunkAt(b.p));
      for (const s of [1, -1]) {
        const at = flank(k, z, s > 0 ? (shark ? 22 : 12) : 180 - (shark ? 22 : 12)), on = patch(k, 'plate', at, [R, R * 0.92], { off: t * 1.7, thick: t * 0.7, hem: 'hem' });
        digit(k, at, on, s, R, t);
        for (const [u, v] of [[0.78, 0], [-0.78, 0], [0, 0.8], [0, -0.8]]) { const q = on(u, v, t * 0.2); k.bead('metal', q.p, R * 0.055, q.skin, { rows: 5, cols: 8 }); }
      }
    },
  },
  {
    id: 'fish-bow', label: 'Ribbon', about: 'A big silk bow at the root of the tail.', slot: 'tail', for: [],
    channels: { silk: { kind: 'cloth', color: '#d6486b' }, bell: { kind: 'metal', color: '#dcb64e' } },
    build(k) {
      const a = k.need('tail'), w = a.r * 0.62, out = k.strap('silk', a.at, a.ahead, { wide: w, thick: a.r * 0.12, round: true, skin: k.trunkAt }), top = out[0], skin = k.trunkAt(top.p), r = Math.max(a.r * 2.4, 0.09);
      ribbon(k, 'silk', { p: top.p.clone(), n: top.n, skin }, new Vector3(1, 0, 0), r, new Vector3(0, -0.2, -1));
      const low = out[Math.round(out.length / 2)];
      k.bead('bell', low.p.clone().addScaledVector(low.n, r * 0.1), r * 0.14, skin);
      k.bead('bell', low.p.clone().addScaledVector(low.n, r * 0.2), [r * 0.16, r * 0.03, r * 0.16], skin, { rows: 5 });
    },
  },
];
/** The things made for all of this kind, for the species `id`: `wear: [...WEAR, ...swimwear('dolphin', 'fish-lamp', 'fish-number')]`; with no names given, all of them. They want the `places` and an eye. */
export function swimwear(id: string, ...names: string[]): WearDef[] {
  const w = SHARED.filter((d) => !names.length || names.includes(d.id));
  for (const d of w) if (!d.for!.includes(id)) d.for!.push(id);
  return w;
}
/** The number itself, in strokes on a plate. */
function digit(k: Kit, at: { n: Vector3 }, on: ReturnType<typeof patch>, s: number, R: number, t: number): void {
  // (the plate's own x runs down the flank on the left side, and up it on the right one)
  const pt = (u: number, v: number) => on(-v * s, -u * s, t * 0.3), stroke = (pts: [number, number][]) => { const q: ReturnType<typeof pt>[] = []; for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < 4; j++) q.push(pt(lerp(pts[i][0], pts[i + 1][0], j / 4), lerp(pts[i][1], pts[i + 1][1], j / 4))); q.push(pt(...pts[pts.length - 1])); k.cord('ink', q.map((e) => e.p), [t * 0.4, R * 0.095], q[2].skin, { cols: 6, up: at.n }); };
  stroke([[-0.34, 0.46], [0.36, 0.46]]);
  stroke([[0.34, 0.44], [0.08, -0.02], [-0.06, -0.52]]);
  stroke([[-0.14, 0.0], [0.28, 0.0]]);
}

// ---- movement ---------------------------------------------------------------------------------------------------------------------------------
const _q = new Quaternion(), AXES = { x: new Vector3(1, 0, 0), y: new Vector3(0, 1, 0) };
/** A bone turned about any axis, degrees, on top of what it does. */
export function about(p: APose, bone: string, axis: Vector3, deg: number): void {
  if (!deg || !p.skel.has(bone)) return;
  let q = p.turns.get(bone);
  if (!q) p.turns.set(bone, (q = new Quaternion()));
  q.multiply(_q.setFromAxisAngle(axis, (deg * Math.PI) / 180));
}
export const styleOf = (p: APose): SwimStyle => (p.skel as SwimSkel).style ?? STYLE;
/**
 * The stroke: a wave that runs from the head to the tail and grows on its way, `at` in rounds. `stride` is how far a beat
 * takes it (body units: `a.gaits.swim.stride`), which says how long the wave is; `much` times as wide as its style has it.
 */
export function undulate(p: APose, at: number, o: { stride?: number; much?: number; from?: number; head?: number } = {}): void {
  const s = p.skel as SwimSkel, w = styleOf(p), J = (n: string) => s.at[s.index[n]], r = s.roles, root = s.names[0];
  const ahead = [root, ...r.front, ...r.neck, r.head], behind = [root, ...r.back, ...r.tail];
  // how far along the body every joint is, from the nose
  const run = (names: string[], end: Vector3) => { const out = [0]; for (let i = 1; i <= names.length; i++) out.push(out[i - 1] + J(names[i - 1]).distanceTo(i < names.length ? J(names[i]) : end)); return out; };
  const A = run(ahead, s.nose), B = run(behind, s.end), F = A[A.length - 1], len = F + B[B.length - 1], waves = (len * w.slip) / (o.stride ?? 0.7), much = w.much * (o.much ?? 1) * len, from = o.from ?? w.from, head = o.head ?? w.head;
  const swing = (d: number): number => {
    const x = d / len, wide = x < from ? head * (1 + 0.6 * ((from - x) / Math.max(0.05, from))) : head + (1 - head) * Math.pow(Math.min(1.15, (x - from) / (1 - from)), 1.5);
    return much * wide * Math.sin(TAU * (at - x * waves));
  };
  const angle = (a: number, b: number): number => (Math.atan2(swing(a) - swing(b), b - a) * 180) / Math.PI;
  const side = w.axis === 'side', put = (bone: string, deg: number) => about(p, bone, side ? AXES.y : AXES.x, side ? deg : -deg), at0 = angle(F - 0.05 * len, F + 0.05 * len);
  if (side) (p.x += swing(F)), (p.left += at0);
  else (p.y += swing(F)), (p.up += at0);
  let was = at0;
  for (let i = 1; i < ahead.length; i++) { const a = angle(F - A[i + 1], F - A[i]); put(ahead[i], a - was); was = a; }
  was = at0;
  for (let i = 1; i < behind.length; i++) { const a = angle(F + B[i], F + B[i + 1]); put(behind[i], a - was); was = a; }
  // the fin at its end is not stiff: it goes on as the wave does, and hangs back
  for (const f of s.fins) if (f.role === 'tail') {
    const J2 = f.joints ?? 2, long = 0.24 * len;
    for (const chain of s.bones(f)) { let q = was; for (let j = 0; j < J2; j++) { const a = angle(len + (j / J2) * long, len + ((j + 1) / J2) * long) * (j ? 1 : 0.8 + 0.2 * w.soft); for (const n of f.pair ? ['Left' + chain[j], 'Right' + chain[j]] : [chain[j]]) put(n, (a - q) * Math.min(1.1, 0.5 + 0.5 * w.soft)); q = a; } }
  }
}
export interface FinMove {
  /** The whole fin about its root, out from the body or up (over 0; one on the middle line: to its left); swept back along the body; its leading edge turned the way it flaps. Degrees. */
  flap?: number;
  sweep?: number;
  twist?: number;
  /** Bent the same way further out: all its bones after the first together. */
  curl?: number;
  /** A wave of so many degrees that runs back over it (`turns` of it lie on the fin) and outward; `at` in rounds. */
  wave?: number;
  at?: number;
  turns?: number;
}
/** One fin moved, by its name; a fin that is not there is no error. `side` for one of a pair. */
export function moveFin(p: APose, name: string, o: FinMove, side?: 'L' | 'R'): void {
  const s = p.skel as SwimSkel, f = s.fins?.find((x) => x.name === name);
  if (!f) return;
  const fr = s.frames[name], chains = s.bones(f), J = f.joints ?? 2, C = chains.length, back = new Vector3().crossVectors(fr.normal, fr.out).z > 0.02 ? -1 : 1, nose = new Vector3().crossVectors(fr.out, fr.lead).dot(fr.normal) < 0 ? -1 : 1;
  for (const [n, g] of f.pair ? ([['Left', 1], ['Right', -1]] as const) : ([['', 1]] as const)) {
    if (side && (side === 'L' ? 'Right' : 'Left') === n) continue;
    // (the other side is the mirror image: an axis with its x kept and the rest turned round)
    const ax = (v: Vector3) => (g > 0 ? v : new Vector3(v.x, -v.y, -v.z)), hinge = ax(fr.hinge), normal = ax(fr.normal), out = ax(fr.out);
    chains.forEach((bones, c) => bones.forEach((b, j) => {
      const w = (o.wave ?? 0) * Math.sin(TAU * ((o.at ?? 0) - ((o.turns ?? 0.7) * c) / C - (0.22 * j * 2) / J)) * (j ? 1 : 0.6), bend = (j ? (o.curl ?? 0) / Math.max(1, J - 1) : o.flap ?? 0) + w;
      if (!j) about(p, n + b, normal, (o.sweep ?? 0) * back), about(p, n + b, out, (o.twist ?? 0) * nose);
      about(p, n + b, hinge, bend);
    }));
  }
}
/** All the fins of a role. */
export function moveFins(p: APose, role: FinRole, o: FinMove, side?: 'L' | 'R'): void {
  for (const f of (p.skel as SwimSkel).fins ?? []) if (f.role === role) moveFin(p, f.name, o, side);
}
/**
 * A wave down any chain of bones, from its root outward: a tentacle, a ray's wing, an eel's ribbon. `much` degrees a bone, growing by
 * `grow` times to its end; `turns` of a round lie on it; `bend` is a steady curve on top (degrees over all of it).
 */
export function ripple(p: APose, bones: string[], axis: Vector3, o: { much?: number; at?: number; turns?: number; grow?: number; bend?: number }): void {
  const n = bones.length;
  bones.forEach((b, i) => about(p, b, axis, (o.bend ?? 0) / n + (o.much ?? 0) * lerp(1, o.grow ?? 1.6, i / Math.max(1, n - 1)) * Math.sin(TAU * ((o.at ?? 0) - ((o.turns ?? 0.7) * i) / n))));
}
