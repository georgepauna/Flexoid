import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, sweep } from '../core/builder';
import { clamp, hash, lerp, TAU } from '../core/math';
import type { Flesh } from './flesh';
import { carried, HUNTING, QUADRUPED, sit } from './clips/quadruped';
import { ball, facing, lathe, sheet } from '../core/prims';
import { curve, EyeOptions, Kit, RingPoint, v3, turned } from './kit';
import { noise, Spot } from './paint';
import { APose, blinks, hold, ramp, wave } from './pose';
import type { V3 } from './skel';
import type { AnimalClip, ClipContext, ClipKind, WearDef } from './types';

/** What the wild dogs share: their legs and paws, the mouth, fur that lies in clumps, and the borders of a coat as fur draws them. */

export interface LegLook {
  /** How thick the legs are drawn (1: a forearm of 3 cm on a leg of a metre's animal), and the paws. */
  u: number;
  paw: number;
  /** The muscles of the shoulder and the haunch, and how much fur lies on them. */
  bulk: number;
  fat: number;
}
/** Four legs from the joints of `quadruped`: a flat shoulder and a round haunch on the trunk, dry shanks with a wrist, a heel and its tendon, and paws. */
export function legs(k: Kit, o: LegLook): void {
  const f = k.flesh, { u, bulk: w, fat } = o, thin = 0.7 + 0.3 * w;
  f.both(() => {
    const [bl, sh, el, wr, ba] = ['Blade', 'UpperArm', 'Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j));
    f.limb('fore', 0.04, () => {
      f.tube({ part: 'foreleg', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], side: [1, 0, 0], k: 0.018, keys: [
        { p: [bl[0] * 0.9, lerp(sh[1], bl[1], 0.75), lerp(sh[2], bl[2], 0.75)], r: [0.034 * w * u + fat, 0.075 * u] },
        { p: [sh[0] * 0.98, sh[1] + 0.02 * u, sh[2] - 0.035 * u], r: [0.046 * w * u + fat, 0.068 * u, 0.074 * u] },
        { p: [el[0], el[1] + 0.02 * u, el[2] + 0.012 * u], r: [0.038 * thin * u + fat * 0.8, 0.044 * u, 0.05 * u + fat] },
        { p: [el[0], lerp(el[1], wr[1], 0.36), lerp(el[2], wr[2], 0.36) + 0.006 * u], r: [0.0285 * thin * u + fat * 0.4, 0.031 * u] },
        { p: [wr[0], wr[1] + 0.045 * u, wr[2] + 0.003 * u], r: [0.0215 * thin * u, 0.0225 * u] },
        { p: [wr[0], wr[1], wr[2] + 0.003 * u], r: [0.0265 * thin * u, 0.027 * u] },
        { p: [lerp(wr[0], ba[0], 0.6), lerp(wr[1], ba[1] + 0.03 * u, 0.6), lerp(wr[2], ba[2] - 0.012 * u, 0.6)], r: [0.0235 * thin * u, 0.022 * u] },
        { p: [ba[0], ba[1] + 0.022 * u, ba[2] - 0.006 * u], r: [0.027 * thin * u * o.paw, 0.022 * u] },
      ] });
      // the point of the elbow, and the pad behind the wrist
      f.ball({ part: 'foreleg', bone: 'LeftForearm', at: [el[0] + 0.004 * u, el[1] + 0.022 * u, el[2] - 0.034 * u], r: [0.019 * u, 0.026 * u, 0.02 * u], k: 0.018 * u });
      f.ball({ part: 'foreleg', bone: 'LeftHand', at: [wr[0], wr[1] - 0.012 * u, wr[2] - 0.024 * u], r: [0.01 * u, 0.014 * u, 0.01 * u], k: 0.01 * u });
      paw(f, ba, 'LeftPaw', u * o.paw);
    });
    const [mx, my, mz] = [kn[0] + 0.004 * u, lerp(hp[1], kn[1], 0.5), lerp(hp[2], kn[2], 0.5)];
    f.limb('hind', 0.045, () => {
      f.tube({ part: 'hindleg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.018, keys: [
        { p: [hp[0] * 0.82, hp[1] + 0.015 * u, hp[2] + 0.005 * u], r: [0.052 * w * u + fat, 0.085 * u, 0.09 * u] },
        { p: [mx, my, mz - 0.012 * u], r: [0.053 * w * u + fat, 0.07 * u, 0.082 * u + fat] },
        { p: [kn[0] + 0.004 * u, kn[1] + 0.005 * u, kn[2] - 0.02 * u], r: [0.04 * thin * u + fat * 0.5, 0.042 * u, 0.052 * u + fat] },
        { p: [lerp(kn[0], ho[0], 0.45), lerp(kn[1], ho[1], 0.45), lerp(kn[2], ho[2], 0.45) + 0.004 * u], r: [0.0265 * thin * u, 0.03 * u, 0.034 * u] },
        { p: [lerp(kn[0], ho[0], 0.82), lerp(kn[1], ho[1], 0.82), lerp(kn[2], ho[2], 0.82) + 0.008 * u], r: [0.0185 * thin * u, 0.02 * u, 0.026 * u] },
        { p: [ho[0], ho[1] - 0.004 * u, ho[2] + 0.008 * u], r: [0.0215 * thin * u, 0.021 * u, 0.028 * u] },
        { p: [lerp(ho[0], bt[0], 0.5), lerp(ho[1], bt[1], 0.5), lerp(ho[2], bt[2], 0.5)], r: [0.0195 * thin * u, 0.0205 * u] },
        { p: [bt[0], bt[1] + 0.02 * u, bt[2] - 0.004 * u], r: [0.0255 * thin * u * o.paw, 0.022 * u] },
      ] });
      // the heel stands out behind, with the hollow before its tendon
      f.ball({ part: 'hindleg', bone: 'LeftFoot', at: [ho[0], ho[1] + 0.012 * u, ho[2] - 0.016 * u], r: [0.0145 * u, 0.02 * u, 0.016 * u], k: 0.014 * u });
      paw(f, bt, 'LeftToe', u * o.paw * 0.94);
    });
    // the muscles are drawn in: the blade's edge, the arm, the haunch before the flank, the thigh's two heads
    f.crease([[bl[0] + 0.02, bl[1] - 0.01, bl[2] - 0.055 * u], [sh[0] + 0.03, lerp(bl[1], sh[1], 0.55), sh[2] - 0.11 * u], [el[0] + 0.03, el[1] + 0.05 * u, el[2] - 0.045 * u]], 0.014 * u, 0.008 * u);
    f.crease([[sh[0] + 0.03, sh[1] + 0.1 * u, sh[2] + 0.01 * u], [sh[0] + 0.045, sh[1] + 0.01 * u, sh[2] - 0.01 * u], [el[0] + 0.03, el[1] + 0.045 * u, el[2] + 0.02 * u]], 0.011 * u, 0.0045 * u);
    f.crease([[hp[0] + 0.01, hp[1] + 0.08 * u, hp[2] + 0.075 * u], [hp[0] + 0.03, hp[1] - 0.05 * u, hp[2] + 0.105 * u], [kn[0] + 0.03, kn[1] + 0.05 * u, kn[2] + 0.035 * u]], 0.015 * u, 0.009 * u);
    f.crease([[hp[0] + 0.03, hp[1] - 0.01 * u, hp[2] - 0.03 * u], [mx + 0.04, my - 0.02 * u, mz - 0.045 * u], [kn[0] + 0.02, lerp(kn[1], ho[1], 0.3), lerp(kn[2], ho[2], 0.3)]], 0.011 * u, 0.005 * u);
  });
}

/** A paw: a pad and four long toes with their knuckles, the middle two ahead of the others. `u` 1 is 7 cm long. */
export function paw(f: Flesh, at: V3, bone: string, u: number): void {
  const [x, y, z] = at, low = y; // (what is under the joint is the pad: it stays on the ground however big the paw is)
  f.ball({ part: 'paw', bone, at: [x, low * 0.92, z], r: [0.033 * u, low * 0.9, 0.034 * u], k: 0.014 * u });
  for (const [dx, dz, s] of [[-0.027, 0.016, 0.9], [-0.0095, 0.031, 1], [0.0095, 0.031, 1], [0.027, 0.016, 0.9]]) {
    f.ball({ part: 'paw', bone, at: [x + dx * u, low * 0.62, z + dz * u], r: [0.0112 * u * s, Math.min(low * 0.62, 0.02 * u), 0.021 * u * s], k: 0.0035 * u });
    f.ball({ part: 'paw', bone, at: [x + dx * u, low * 1.02, z + (dz - 0.009) * u], r: [0.0096 * u * s, 0.0105 * u, 0.0125 * u], k: 0.006 * u });
  }
}
export function pawClaws(k: Kit, u: number, len = 0.02): void {
  for (const bone of ['Paw', 'Toe']) {
    const [x, y, z] = k.j('Left' + bone), s = bone === 'Toe' ? 0.94 * u : u;
    k.claws(bone, ([[-0.027, 0.034], [-0.0095, 0.05], [0.0095, 0.05], [0.027, 0.034]] as const).map(([dx, dz]) => [x + dx * s, y * 0.55, z + dz * s] as V3), len * s, 0.0052 * s, { drop: 0.6 });
  }
}

export interface MouthLook {
  /** In the head's own units (`k.local('Head', …)`): the end of the muzzle, its corner, how wide the lips are there and at the end. */
  hs: number;
  tip: number;
  corner: number;
  y: number;
  drop: number;
  wide: number;
  end: number;
  fang: number;
  bared?: boolean;
}
/** Teeth above and below with the fangs ahead, and a tongue on the jaw. */
export function mouth(k: Kit, o: MouthLook): void {
  const h = k.local('Head', o.hs), m = lerp(o.corner, o.tip, 0.5), at = (z: number) => o.y - o.drop * clamp((z - o.corner) / (o.tip - o.corner), 0, 1);
  const up = [h(o.end, at(o.tip) + 0.004, o.tip - 0.016), h(o.wide, at(m) + 0.004, m), h(o.wide * 1.1, at(o.corner) + 0.003, o.corner + 0.022)], low = up.map((p, i) => [p[0] * 0.88, p[1] - (0.012 - 0.003 * i) * o.hs, p[2] - 0.006 * o.hs] as V3);
  k.teeth(up, 7, (f) => o.hs * (f < 0.1 ? 0.0095 * o.fang : f < 0.3 ? 0.0035 : 0.005), [0, -1, 0], 'Head');
  k.teeth(low, 6, (f) => o.hs * (f < 0.1 ? 0.0095 * Math.min(1.3, o.fang) : 0.0048), [0, 1, 0], 'Jaw');
  // (small ones across the front)
  k.teeth([h(0.003, at(o.tip) + 0.003, o.tip - 0.013), h(o.end * 0.7, at(o.tip) + 0.003, o.tip - 0.018)], 3, 0.0034 * o.hs, [0, -1, 0], 'Head');
  k.teeth([h(0.003, at(o.tip) - 0.009, o.tip - 0.017), h(o.end * 0.6, at(o.tip) - 0.009, o.tip - 0.021)], 3, 0.0036 * o.hs, [0, 1, 0], 'Jaw');
  if (o.bared) for (const s of [1, -1]) k.spike('tooth', [h(s * o.end * 1.04, at(o.tip) + 0.008, o.tip - 0.014), h(s * o.end * 1.16, at(o.tip) - 0.01, o.tip - 0.012), h(s * o.end * 1.08, at(o.tip) - 0.029, o.tip - 0.019)], 0.0052 * o.hs, k.on('Head'), { steps: 5 });
  k.cord('tongue', [h(0, at(o.corner) - 0.006, o.corner - 0.01), h(0, at(m) - 0.0075, m), h(0, at(o.tip) - 0.0095, o.tip - 0.024)], [0.0042 * o.hs, o.wide * 0.72 * o.hs], k.on('Jaw'));
}

/** Both eyes. The light in them is drawn flat on the ball, so that a lid can go over it. */
export function eyes(k: Kit, o: EyeOptions): void {
  k.eye({ ...o, glint: 0 });
  const r = o.r * (1 + 0.12 * k.traits.toon), g = o.glint ?? 0.24;
  k.sides((s, side) => {
    const z = v3(o.dir).normalize().multiply(new Vector3(s, 1, 1)), x = new Vector3(0, 1, 0).cross(z).normalize(), y = new Vector3().crossVectors(z, x), a = 0.75 * (o.iris ?? 0.6), d = z.clone().multiplyScalar(Math.cos(a)).addScaledVector(x, -0.5 * Math.sin(a)).addScaledVector(y, 0.87 * Math.sin(a)).normalize();
    ball(k.sink('glint'), facing(new Vector3(o.at[0] * s, o.at[1], o.at[2]).addScaledVector(d, r * 1.02), d, [r * g, r * g, r * 0.035]), k.on(side + (o.bone ?? k.skel.roles.eye!)), { rows: 4, cols: 10 });
  });
}
/** The leather of a nose: wide above, with its two nostrils and the groove between them. */
export function nose(k: Kit, at: V3, r: number): void {
  k.bead('nose', at, [r, r * 0.8, r * 0.85], k.on('Head'), { rows: 12, cols: 18, warp: (p) => {
    p.x *= 1 + 0.28 * p.y;
    if (p.z > 0) p.z -= 0.5 * Math.exp(-(((Math.abs(p.x) - 0.56) / 0.2) ** 2) - ((p.y + 0.12) / 0.26) ** 2) + 0.16 * Math.exp(-((p.x / 0.1) ** 2)) * (p.y < 0.2 ? 1 : 0);
  } });
}

/** A border as fur has it: teeth `gap` long along the form that point the way the hair lies, -0.5 to 0.5, to be added to the place or the angle where one colour gives way to the next. */
export function jag(p: Spot, gap: number, seed = 0): number {
  const v = p.along / gap + 1.6 * noise(p.x, p.y, p.z, gap * 1.7, seed) + p.side * 0.37, i = Math.floor(v), f = v - i, big = 0.45 + 0.75 * hash(i * 7.3 + p.side * 3.1 + seed);
  return (f < 0.74 ? f / 0.74 : (1 - f) / 0.26) * big - 0.4;
}
/** The same for a border across the form (a stocking's top, a tail's tip): teeth side by side round it. */
export function fringe(p: Spot, n: number, seed = 0): number {
  const v = ((p.round * p.side + 180) / 360) * n + 0.8 * noise(p.x, p.y, p.z, 0.05, seed), i = Math.floor(v), f = v - i;
  return (1 - Math.abs(f * 2 - 1)) * (0.45 + 0.75 * hash(i * 5.7 + p.side + seed)) - 0.4;
}

/** `Kit.press` for a cloth of rows and columns: as near as its points lie to each other. With `nor`, the way out of it, the long locks too that stand far over it. */
export function under(k: Kit, grid: Vector3[][], nor?: Vector3[][]): void {
  const m = grid.length >> 1, c = grid[0].length >> 1;
  k.press(nor ? [0, 0.035, 0.07, 0.105].flatMap((h) => grid.flatMap((r, i) => r.map((p, j) => p.clone().addScaledVector(nor[i][j], h)))) : grid.flat(), Math.min(0.06, Math.max(0.018, grid[m][c].distanceTo(grid[m][c - 1]), grid[m][c].distanceTo(grid[m - 1][c]))));
}

// ---- what they wear ------------------------------------------------------------------------------------------------------------------------------
export interface Section {
  c: V3 | Vector3;
  /** The way through it, how far off the skin the cloth lies there, and which part of the way round it covers: degrees, 0 the top, by the left. */
  z: V3 | Vector3;
  off: number;
  arc?: [number, number];
}
/** Drawn without pressing any fur: for what lies on cloth that has pressed it already, or where there is none. It takes as long as all the rest otherwise. */
export function onTop(k: Kit, draw: () => void): void {
  const fur = k.fur;
  k.fur = null;
  try { draw(); } finally { k.fur = fur; }
}
/** `Kit.cover` over the shoulders and the haunches too, for a cloak: it hangs from them and goes where they go. */
export function cloak(k: Kit, channel: string, line: V3[], o: Parameters<Kit['cover']>[2]): Vector3[][] {
  const { ring, trunkAt } = k;
  k.ring = (c, z, n, off) => ring.call(k, c, z, n, off, true);
  k.trunkAt = k.skinAt;
  try { return k.cover(channel, line, o); } finally { delete (k as Partial<Kit>).ring; k.trunkAt = trunkAt; }
}
/** Cloth drawn round the body through sections of it: a hood, a sleeve, a cowl. Gives points of its outside [row][column] and which way is out there. */
export function drape(k: Kit, channel: string, secs: Section[], o: { thick: number; rows?: number; cols?: number; hem?: string; limbs?: boolean; skin?: (p: Vector3) => Skin; fold?: (f: number, a: number) => number }): { grid: Vector3[][]; nor: Vector3[][] } {
  const N = secs.length, rows = o.rows ?? (N - 1) * 3, cols = k.n(o.cols ?? 30), way = N > 1 ? curve(secs.map((s) => v3(s.c))) : () => v3(secs[0].c), grid: Vector3[][] = [], nor: Vector3[][] = [], skins: Skin[][] = [], skin = o.skin ?? k.skinAt, long = [0];
  for (let i = 1; i < N; i++) long.push(long[i - 1] + v3(secs[i].c).distanceTo(v3(secs[i - 1].c)));
  const all = long[N - 1] || 1, whole = secs.every((s) => !s.arc);
  for (let i = 0; i <= rows; i++) {
    const f = i / rows;
    let a = 0;
    while (a < N - 2 && f * all > long[a + 1]) a++;
    const t = (f * all - long[a]) / (long[a + 1] - long[a] || 1), A = secs[a], B = secs[Math.min(N - 1, a + 1)], ring = k.ring(way(f), v3(A.z).normalize().lerp(v3(B.z).normalize(), t), 48, 0, o.limbs), r0 = A.arc ?? [-180, 180], r1 = B.arc ?? [-180, 180], arc = [lerp(r0[0], r1[0], t), lerp(r0[1], r1[1], t)], off = lerp(A.off, B.off, t), row: Vector3[] = [], nr: Vector3[] = [];
    for (let j = 0; j <= cols; j++) {
      const d = lerp(arc[0], arc[1], j / cols), g = ((((d % 360) + 360) % 360) / 360) * 48, m = Math.floor(g) % 48, e = g - Math.floor(g), n = ring[m].n.clone().lerp(ring[(m + 1) % 48].n, e).normalize();
      row.push(ring[m].p.clone().lerp(ring[(m + 1) % 48].p, e).addScaledVector(n, off + (o.fold?.(f, d) ?? 0) + o.thick));
      nr.push(n);
    }
    grid.push(row);
    nor.push(nr);
    skins.push(row.map((p, j) => skin(p.clone().addScaledVector(nr[j], -off - o.thick))));
  }
  for (const [lift, sign] of [[0, 1], [-o.thick, -1]]) {
    const P = new Float32Array((rows + 1) * (cols + 1) * 3), H = new Float32Array(P.length);
    grid.forEach((r, i) => r.forEach((p, j) => { const q = p.clone().addScaledVector(nor[i][j], lift), n = nor[i][j], m = (i * (cols + 1) + j) * 3; P.set([q.x, q.y, q.z], m); H.set([n.x * sign, n.y * sign, n.z * sign], m); }));
    addGrid(k.sink(channel), rows + 1, cols + 1, P, (i, j) => skins[i][j], { hint: H });
  }
  const at = (i: number, j: number) => grid[i][j].clone().addScaledVector(nor[i][j], -o.thick * 0.5), w = o.thick * (o.hem ? 1 : 0.6), sink = k.sink(o.hem ?? channel), edge = (e: [number, number][], closed: boolean) => sweep(sink, e.map(([i, j]) => at(i, j)), w, (_p, f) => { const [i, j] = e[Math.min(e.length - 1, Math.round(f * (closed ? e.length : e.length - 1)) % e.length)]; return skins[i][j]; }, { closed, caps: !closed, cols: 6 });
  const over = (i: number): [number, number][] => Array.from({ length: cols + (whole ? 0 : 1) }, (_, j) => [i, j]);
  if (whole) edge(over(0), true), edge(over(rows), true);
  else edge([...over(0), ...Array.from({ length: rows - 1 }, (_, i) => [i + 1, cols] as [number, number]), ...over(rows).reverse(), ...Array.from({ length: rows - 1 }, (_, i) => [rows - 1 - i, 0] as [number, number])], true);
  under(k, grid, nor);
  return { grid, nor };
}
/** A piece laid on the body round a place: a plate, a patch, a flap. `shape` is its outline by the angle round it (0 to its own right, a quarter turn up), in units of `r`. Gives points of its outside by place on it, -1 to 1. */
export function laid(k: Kit, channel: string, at: V3 | Vector3, o: { r: [number, number]; thick: number; shape?: (a: number) => number; up?: V3 | Vector3; off?: number; bulge?: number; hem?: string; edge?: number; skin?: Skin | ((p: Vector3) => Skin); rows?: number; cols?: number; trunk?: boolean }): (u: number, v: number, lift?: number) => RingPoint {
  const c = k.flesh.onto(at, o.trunk), y = v3(o.up ?? [0, 1, 0]), rows = o.rows ?? 5, cols = k.n(o.cols ?? 24), off = (o.off ?? 0.003) + o.thick, skin = o.skin ?? k.skinAt, shape = o.shape ?? (() => 1);
  y.addScaledVector(c.n, -y.dot(c.n)).normalize();
  const x = new Vector3().crossVectors(y, c.n), place = (u: number, v: number, lift = 0): RingPoint => { const q = k.flesh.onto(c.p.clone().addScaledVector(x, u * o.r[0]).addScaledVector(y, v * o.r[1]), o.trunk), n = q.n.lerp(c.n, 0.5).normalize(); return { p: q.p.addScaledVector(n, off + lift + (o.bulge ?? 0) * Math.max(0, 1 - u * u - v * v)), n }; };
  sheet(k.sink(channel), rows, cols, (u, v, out) => { const a = u * TAU, f = shape(a) * Math.max(0.01, v); out.copy(place(Math.cos(a) * f, Math.sin(a) * f).p); }, (p) => (typeof skin === 'function' ? skin(p) : skin), c.n, true);
  k.press([0.25, 0.6, 1].flatMap((f) => Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * TAU; return place(Math.cos(a) * shape(a) * f, Math.sin(a) * shape(a) * f).p; })), Math.min(0.06, Math.max(...o.r) * 0.42));
  const w = o.edge ?? o.thick * 0.8;
  sweep(k.sink(o.hem ?? channel), Array.from({ length: cols }, (_, i) => { const a = (i / cols) * TAU, m = place(Math.cos(a) * shape(a), Math.sin(a) * shape(a)); return m.p.addScaledVector(m.n, -w * 0.5); }), w, skin, { closed: true, cols: 6 });
  return place;
}
/** Outlines for `laid`: with corners (`e` 2 round, 8 nearly a box), and a shield's, flat above and pointed below. */
export const boxed = (e = 5) => (a: number): number => Math.pow(Math.pow(Math.abs(Math.cos(a)), e) + Math.pow(Math.abs(Math.sin(a)), e), -1 / e);
export const shield = (a: number): number => (Math.sin(a) > 0 ? boxed(6)(a) * 0.96 : lerp(1, 0.86, Math.sin(-a * 2) ** 2));
/** A flat strap through points, its face to `n`. */
export function ribbon(k: Kit, channel: string, pts: (V3 | Vector3)[], wide: number | ((f: number) => number), thick: number, n: V3 | Vector3, skin: Skin | ((p: Vector3) => Skin) = k.skinAt): void {
  const c = curve(pts.map(v3)), m = Math.max(5, pts.length * 3);
  sweep(k.sink(channel), Array.from({ length: m + 1 }, (_, i) => c(i / m)), (f) => [thick, typeof wide === 'number' ? wide : wide(f)], skin, { cols: 8, caps: true, up: v3(n) });
}
/** A cord wound about a tail or a horn: a band where a plane through `c` cuts what is no thicker there than `most`. Not `strap`, which would go round a thigh that is near. */
export function wound(k: Kit, channel: string, c: Vector3, z: Vector3, most: number, wide: number, thick: number, skin: Skin): RingPoint[] {
  const n = k.n(20), ring = k.ring(c, z, n, 0, true).map((q) => { const d = q.p.clone().sub(c), l = d.length(); return l > most ? { p: c.clone().addScaledVector(d, most / l), n: d.multiplyScalar(1 / l) } : q; }), row = (s: number, up: number) => ring.map((q) => q.p.clone().addScaledVector(z, s * wide * 0.5).addScaledVector(q.n, up));
  sweep(k.sink(channel), row(0, thick * 0.4), () => [wide * 0.5, thick], skin, { closed: true, cols: 8, up: z });
  under(k, [row(-1, thick), row(0, thick), row(1, thick)]);
  return ring.map((q) => ({ p: q.p.clone().addScaledVector(q.n, thick * 1.3), n: q.n }));
}
/** A feather: its vane in two halves with a notch, and the quill. */
export function feather(k: Kit, vane: string, quill: string, root: Vector3, dir: Vector3, len: number, wide: number, flat: Vector3, skin: Skin, droop = 0.15): void {
  const d = dir.clone().normalize(), side = flat.clone().addScaledVector(d, -flat.dot(d)).normalize();
  for (const s of [1, -1]) k.lock(root.clone().addScaledVector(d, len * 0.16).addScaledVector(side, s * wide * 0.4), d, { len: len * (s > 0 ? 0.84 : 0.78), wide: wide * 0.62, thick: 0.16, belly: 0.62, droop, points: 6, flat: side, skin, sink: vane });
  k.cord(quill, [0, 0.35, 0.7, 0.94].map((f) => root.clone().addScaledVector(d, len * f).add(new Vector3(0, -droop * len * Math.max(0, f - 0.16) ** 2, 0))), wide * 0.11, skin, { cols: 5 });
}
/** A bell with its slit and its tongue, hanging from `at`. */
export function bell(k: Kit, channel: string, dark: string, at: Vector3, r: number, skin: Skin): void {
  const m = new Matrix4().makeTranslation(at.x, at.y - r * 1.15, at.z);
  k.bead(channel, new Vector3(0, 0, 0).applyMatrix4(m), r, skin, { rows: 9, cols: 14 });
  k.cord(channel, Array.from({ length: 9 }, (_, i) => new Vector3(Math.cos((i / 8) * TAU) * r * 1.03, 0, Math.sin((i / 8) * TAU) * r * 1.03).applyMatrix4(m)), r * 0.09, skin, { cols: 5 });
  k.cord(dark, [-1, -0.4, 0.4, 1].map((f) => new Vector3(0, -Math.cos(f) * r * 1.0, Math.sin(f) * r * 1.0).applyMatrix4(m)), r * 0.09, skin, { cols: 5 });
  k.cord(channel, Array.from({ length: 7 }, (_, i) => new Vector3(Math.cos((i / 6) * TAU) * r * 0.2, r * (1.1 + 0.2 * Math.sin((i / 6) * TAU)), 0).applyMatrix4(m)), r * 0.07, skin, { cols: 5 });
}
/** Down over the breast from a place on it, `off` out from the skin. */
export function hang(k: Kit, from: Vector3, dir: Vector3, len: number, off: number, n = 5): Vector3[] {
  const out = [from.clone()], d = dir.clone().normalize();
  for (let i = 1; i <= n; i++) { const p = out[i - 1].clone().addScaledVector(d, len / n), q = k.flesh.onto(p, true); if (p.clone().sub(q.p).dot(q.n) < off) p.copy(q.p).addScaledVector(q.n, off); out.push(p); }
  return out;
}
/** What the wolf and the fox share. */
const BOTH = ['wolf', 'fox'];
export const CANID_WEAR: WearDef[] = [
  {
    id: 'fox-lantern', label: 'Lantern', about: 'An iron lantern carried by its ring in the mouth, to light the way home.', slot: 'face', for: BOTH,
    channels: { iron: { kind: 'metal', color: '#4b4743' }, brass: { kind: 'metal', color: '#c79a45' }, glass: { kind: 'glass', color: '#ffd98a', opacity: 0.35 }, flame: { kind: 'glow', color: '#ffb638' } },
    build(k) {
      const a = k.need('mouth'), n = k.need('nose'), r = k.need('hat').r * 0.62, s = k.on('Head'), z = n.at.z - r * 0.55, line = k.flesh.hit([0, n.at.y - r * 0.1, z], [0, -1, 0], 0.4) ?? a.at, y = lerp(n.at.y, line.y, 0.5), wide = (k.flesh.hit([0, y, z], [1, 0, 0], 0.4) ?? new Vector3(r * 0.6)).x + r * 0.3;
      // the bail: over the tongue behind the fangs, and down on both sides to the cap
      const top = line.y - r * 0.55, m = new Matrix4().makeTranslation(0, top, z), at = (x: number, d: number, q = 0) => new Vector3(x, -d, q).applyMatrix4(m);
      k.cord('iron', [new Vector3(-wide, y, z), new Vector3(0, y - r * 0.05, z), new Vector3(wide, y, z)], r * 0.07, s, { cols: 6 });
      k.sides((x) => { k.bead('brass', new Vector3(x * wide, y, z), r * 0.13, s, { rows: 6, cols: 8 }); k.cord('iron', [new Vector3(x * wide, y, z), new Vector3(x * wide * 1.02, lerp(y, top, 0.55), z), at(x * r * 0.62, r * 0.3)], r * 0.06, s, { cols: 6 }); });
      lathe(k.sink('iron'), turned([[r * 0.02, 0], [r * 0.2, 0], [r * 0.24, -r * 0.14], [r * 0.4, -r * 0.2], [r * 0.82, -r * 0.44], [r * 0.86, -r * 0.54], [r * 0.6, -r * 0.55], [r * 0.02, -r * 0.55]].map(([x, h]) => [x, h] as [number, number])), m, s, { cols: 16 });
      lathe(k.sink('glass'), turned([[r * 0.56, -r * 0.55], [r * 0.64, -r * 0.8], [r * 0.64, -r * 1.55], [r * 0.56, -r * 1.75]]), m, s, { cols: 16 });
      lathe(k.sink('iron'), turned([[r * 0.02, -r * 1.72], [r * 0.74, -r * 1.72], [r * 0.8, -r * 1.8], [r * 0.8, -r * 1.96], [r * 0.66, -r * 2.06], [r * 0.02, -r * 2.06]]), m, s, { cols: 16 });
      for (let i = 0; i < 4; i++) { const q = (i + 0.5) * TAU / 4, x = Math.cos(q), v = Math.sin(q); k.cord('iron', [at(x * r * 0.7, r * 0.52, v * r * 0.7), at(x * r * 0.75, r * 1.14, v * r * 0.75), at(x * r * 0.7, r * 1.76, v * r * 0.7)], r * 0.055, s, { cols: 5 }); }
      for (const h of [0.86, 1.46]) sweep(k.sink('brass'), Array.from({ length: 16 }, (_, i) => at(Math.cos((i / 16) * TAU) * r * 0.7, r * h, Math.sin((i / 16) * TAU) * r * 0.7)), r * 0.035, s, { closed: true, cols: 5 });
      k.bead('brass', at(0, r * 1.62), [r * 0.26, r * 0.12, r * 0.26], s);
      k.spike('flame', [at(0, r * 1.52), at(r * 0.05, r * 1.25), at(-r * 0.03, r * 0.8)], r * 0.2, s, { cols: 8, tip: 0.04 });
    },
  },
  {
    id: 'fox-scarf', label: 'Long scarf', about: 'Wound twice round the neck and still long enough to trip over: somebody knitted it with love and without a pattern.', slot: 'neck', for: BOTH,
    channels: { knit: { kind: 'knit', color: '#c9882c' }, band: { kind: 'knit', color: '#7d2f2a' } },
    build(k) {
      const a = k.need('neck'), r = a.r, t = r * 0.15, off = 0.004, tip = (d: number) => a.ahead.clone().addScaledVector(a.up, d).normalize();
      k.strap('knit', a.at.clone().addScaledVector(a.ahead, -r * 0.3), tip(0.22), { wide: r * 0.62, thick: t, off, round: true, skin: k.skinAt });
      const s = k.strap('knit', a.at.clone().addScaledVector(a.ahead, r * 0.16), tip(-0.16), { wide: r * 0.56, thick: t * 1.15, off: off + t * 0.25, round: true, skin: k.skinAt }), n = s.length, q = s[Math.round(n * 0.4)];
      sweep(k.sink('band'), s.map((e) => e.p.clone().addScaledVector(e.n, -t * 0.02)), () => [r * 0.12, t * 0.24], (p) => k.skinAt(p), { closed: true, cols: 6, up: tip(-0.16) });
      // the knot, and two ends of it: one down the breast, one past the shoulder
      const ks = k.skinAt(q.p);
      k.bead('knit', q.p.clone().addScaledVector(q.n, t * 0.2), [r * 0.3, r * 0.34, r * 0.26], ks, { rows: 9, cols: 14 });
      const end = (dir: V3, len: number, w: number) => {
        const way = hang(k, q.p.clone().addScaledVector(q.n, t * 0.3), v3(dir), len, t * 0.9, 9), c = curve(way), out = (p: Vector3) => p.clone().sub(k.flesh.onto(p, true).p).normalize(), side = (f: number) => { const d = c(Math.min(1, f + 0.05)).sub(c(Math.max(0, f - 0.05))).normalize(); return new Vector3().crossVectors(d, out(c(f))).normalize(); };
        ribbon(k, 'knit', way, (f) => w * (0.55 + 0.45 * Math.min(1, f * 3)), t * 0.42, out(c(0.5)), k.trunkAt);
        for (const [f, g] of [[0.34, 0.46], [0.58, 0.7], [0.82, 0.94]]) ribbon(k, 'band', [0, 0.5, 1].map((e) => c(lerp(f, g, e))), w * 1.03, t * 0.5, out(c(lerp(f, g, 0.5))), k.trunkAt);
        const p = c(1), x = side(1), d = c(1).sub(c(0.94)).normalize(), sk = k.trunkAt(p);
        for (let i = -3; i <= 3; i++) k.lock(p.clone().addScaledVector(x, (i / 3) * w * 0.85), d.clone().addScaledVector(x, i * 0.05), { len: w * 0.95, wide: w * 0.14, thick: 0.8, skin: sk, sink: i % 2 ? 'band' : 'knit', points: 3 });
      };
      end([0, -1, 0.12], r * 2.1, r * 0.33);
      end([0.3, -1, -0.75], r * 1.7, r * 0.31);
    },
  },
  {
    id: 'wolf-wraps', label: 'Leg wraps', about: 'Leather guards laced over linen on the forelegs, a trim of fur at the top, and linen round the hind feet.', slot: 'feet', for: BOTH,
    channels: { leather: { kind: 'leather', color: '#6a4128' }, linen: { kind: 'cloth', color: '#cbbd9e' }, lace: { kind: 'leather', color: '#33241c' }, metal: { kind: 'metal', color: '#b99a58' }, trim: { kind: 'hair', color: '#e3d8c2' } },
    build(k) {
      k.sides((s, side) => {
        const el = v3(k.j(side + 'Forearm')), wr = v3(k.j(side + 'Hand')), ho = v3(k.j(side + 'Foot')), to = v3(k.j(side + 'Toe')), d = wr.clone().sub(el), z = d.clone().normalize(), L = d.length(), fore = k.on(side + 'Forearm'), hind = k.on(side + 'Foot'), t = L * 0.028, at = (f: number) => el.clone().lerp(wr, f).add(new Vector3(0, 0, 0.004)), sec = (f: number, off: number): Section => ({ c: at(f), z, off });
        const g = drape(k, 'leather', [sec(0.4, t * 0.5), sec(0.58, t * 0.35), sec(0.76, t * 0.3), sec(0.9, t * 0.4)], { thick: t, cols: 18, limbs: true, skin: () => fore, rows: 6 });
        onTop(k, () => { for (const f of [0.36, 0.93]) k.strap('linen', at(f), z, { wide: L * 0.1, thick: t * 0.8, off: t * 0.2, limbs: true, round: true, cols: 16, skin: () => fore }); });
        // laced down its outer side, with studs before and behind
        const n = g.grid[0].length - 1, col = (deg: number) => Math.round(((deg * s + 180) / 360) * n), c0 = col(100), c1 = col(66), p = (i: number, c: number) => g.grid[i][c].clone().addScaledVector(g.nor[i][c], t * 0.25);
        for (let i = 0; i < 6; i++) { k.cord('lace', [p(i, c0), p(i + 1, c1)], t * 0.3, fore, { cols: 5 }); k.cord('lace', [p(i, c1), p(i + 1, c0)], t * 0.3, fore, { cols: 5 }); }
        for (const i of [1, 3, 5]) for (const e of [16, 150]) k.bead('metal', p(i, col(e)), t * 0.62, fore, { rows: 5, cols: 8 });
        const top = k.ring(at(0.33), z, 16, t, true);
        top.forEach((q, i) => k.lock(q.p, q.n.clone().addScaledVector(z, i % 2 ? 0.7 : 1.3), { len: L * 0.17, wide: L * 0.06, thick: 0.5, skin: fore, sink: 'trim', points: 4 }));
        // the linen round the hind foot, wound on a slant
        const h = to.clone().sub(ho), hz = h.clone().normalize();
        onTop(k, () => { for (const [f, e] of [[0.24, 0.3], [0.4, -0.22], [0.56, 0.3], [0.7, -0.15]]) k.strap('linen', ho.clone().lerp(to, f), hz.clone().add(new Vector3(e * s, 0, e * 0.4)), { wide: L * 0.13, thick: t * 0.7, off: t * (e > 0 ? 0.1 : 0.55), limbs: true, round: true, cols: 14, skin: () => hind }); });
      });
    },
  },
];

// ---- what wild dogs do ---------------------------------------------------------------------------------------------------------------------------
type Do = AnimalClip['fn'];
const own = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: Do, more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** One of the plan's clips with something laid over it. */
export const over = (name: string, more: Do): AnimalClip => ({ ...QUADRUPED[name], fn: (p, t, u, a) => (QUADRUPED[name].fn(p, t, u, a), more(p, t, u, a)) });

/** How this one's tail goes when it sits and lies: degrees up at its root that bring it level, and how far it then comes round its left side. */
export interface TailWays {
  sit: number;
  sitRound: number;
  lie: number;
  /** And so many more along its length: for a tail that hangs. */
  curl: number;
  /** So many degrees more at the root, by the sliders: a brush as thick as an arctic fox's would lie in the ground. */
  more?: (body: Record<string, number>) => number;
}
/** The tail brought round to the left over the ground, `deg` in all. `up` is how far it is turned up from how it is modelled: a tail that hangs has to be wound about another axis than one that lies out behind. `early`: most of it near the root, and straight on from there. */
export function wind(p: APose, deg: number, up: number, early = 0): void {
  const t = p.skel.roles.tail, c = Math.cos((up * Math.PI) / 180), s = Math.sin((up * Math.PI) / 180);
  const w = t.map((_, i) => (i ? 1 : 0.4 + 0.6 * early) * Math.exp(-early * 0.55 * i)), all = w.reduce((x, y) => x + y, 0) || 1;
  t.forEach((b, i) => { const d = (deg * w[i]) / all; p.turn(b, 0, -d * c, d * s); });
}
/** Curled up on the ground, `k` of the way: the back bent to the left, the legs folded in, the nose laid under the tail. */
export function curl(p: APose, k: number, tail: TailWays): void {
  const d = clamp(k, 0, 1);
  p.lie = Math.max(p.lie, d);
  p.sink = 0.002 * d;
  p.roll += 7 * d;
  p.spine({ left: 112 * d, arch: 10 * d });
  p.neck({ left: 62 * d, up: -30 * d }).head({ left: 26 * d, up: -4 * d, tilt: 10 * d });
  p.leg('F', { free: d, joints: [-50, 134, 4, -84], splay: 4 }).leg('H', { free: d, joints: [44, -66, 88, -66], splay: 14 });
  p.tail({ up: tail.lie * d, curl: tail.curl * d });
  wind(p, 150 * d, (tail.lie + tail.curl * 0.5) * d);
  p.ears({ back: 12 * d, out: 6 * d });
}
/** The tail of one that sits: out level behind it, and round its left side. (Its hips lean back by 58 degrees.) */
export function tailSeat(p: APose, k: number, tail: TailWays, a: ClipContext): void {
  p.tail({ up: (tail.sit + (tail.more?.(a.body) ?? 0)) * k, curl: tail.curl * k });
  wind(p, tail.sitRound * k, (tail.sit + tail.curl * 0.5 - 66) * k, 0.4);
}
/** The clips of the plan that a tail like theirs needs told otherwise, and those every wild dog has. */
export function canidClips(tail: TailWays): Record<string, AnimalClip> {
  // (halfway down the tail is lifted over the ground)
  const seat = (p: APose, k: number, a: ClipContext) => { tailSeat(p, k, tail, a); p.tail({ up: 9 * Math.sin(Math.PI * k) }); }, laid = (p: APose, k: number, round = 34) => { p.tail({ up: tail.lie * k, curl: tail.curl * k }); wind(p, round * k, (tail.lie + tail.curl * 0.5) * k); };
  return {
    ...HUNTING,
    SitDown: over('SitDown', (p, t, _u, a) => seat(p, ramp(t, 0.1, 0.9), a)),
    Sit: over('Sit', (p, _t, _u, a) => seat(p, 1, a)),
    StandUp: over('StandUp', (p, t, _u, a) => seat(p, 1 - ramp(t, 0, 0.75), a)),
    LieDown: over('LieDown', (p, t) => laid(p, ramp(t, 0, 1.1))),
    Lie: over('Lie', (p) => laid(p, 1)),
    FallAsleep: over('FallAsleep', (p, t) => laid(p, 1, 34 + 46 * ramp(t, 0.3, 2.2))),
    Sleep: over('Sleep', (p) => laid(p, 1, 80)),
    GetUp: over('GetUp', (p, t) => laid(p, 1 - ramp(t, 0.35, 1.4))),

    CurlUp: own('Curl up', 'rest', 3.2, false, (p, t, _u, a) => {
      carried(p, a);
      // it treads the place first, nose down to it, and lets itself down behind
      const look = hold(t, 0.1, 0.7, 1.1, 1.9), step = (at: number) => hold(t, at, at + 0.14, at + 0.16, at + 0.32);
      p.neck({ up: -22 * look, left: 24 * look }).head({ up: -16 * look, left: 14 * look });
      p.spine({ left: 22 * look });
      for (const [id, at] of [['FL', 0.3], ['HR', 0.5], ['FR', 0.75], ['HL', 0.95]] as const) p.leg(id, { up: 0.16 * step(at), flex: 40 * step(at), flat: 1 - 0.7 * step(at) });
      p.y -= 0.16 * hold(t, 0.8, 1.6, 1.7, 2.6);
      curl(p, ramp(t, 1.2, 2.75), tail);
      p.neck({ up: 8 * hold(t, 2.2, 2.6, 2.7, 3.1) });
      p.blink(Math.max(blinks(t, 0.6), ramp(t, 2.7, 3.15)));
    }, { into: 'Curled' }),
    Curled: own('Asleep in its tail', 'rest', 5, true, (p, t, u, a) => {
      carried(p, a);
      curl(p, 1, tail);
      p.breathe(u, 2);
      p.blink(1);
      p.ears({ turn: 20 * hold(t, 2.9, 3, 3.1, 3.4), back: -8 * hold(t, 2.9, 3, 3.1, 3.4) }, 'R');
      wind(p, 5 * wave(u + 0.2), tail.lie + tail.curl * 0.5);
    }),
    Uncurl: own('Wake and get up', 'rest', 2.6, false, (p, t, _u, a) => {
      carried(p, a);
      const k = 1 - ramp(t, 0.75, 2.1), up = hold(t, 0.2, 0.6, 0.9, 1.5);
      curl(p, k, tail);
      p.neck({ up: 26 * up }).head({ up: 6 * up });
      p.up += 9 * hold(t, 0.9, 1.4, 1.5, 2.2);
      p.jaw(26 * hold(t, 0.35, 0.65, 0.8, 1.05));
      p.blink(1 - ramp(t, 0.1, 0.4) + hold(t, 0.4, 0.6, 0.8, 1));
      p.ears({ out: 10 * hold(t, 0.4, 0.6, 0.8, 1) });
    }, { into: 'Idle' }),

    Scratch: own('Scratch itself', 'tricks', 2.4, true, (p, t, u, a) => {
      carried(p, a);
      sit(p, 1, a);
      seat(p, 1, a);
      // the hind foot goes to the neck behind the ear, twelve strokes and a rest; the head comes down to meet it, and all of it shakes
      const s = hold(t, 0.12, 0.42, 1.8, 2.2), q = wave(t * 5) * hold(t, 0.35, 0.5, 1.7, 1.85), go = Math.sin(Math.PI * s);
      const h = p.legs.HL;
      p.leg('HL', { up: 1.2 * s + 0.09 * q, ahead: lerp(h.ahead, 0.98, s) - 0.07 * q, out: lerp(h.out, 0.24, s) + 0.2 * go, lay: 1 - ramp(s, 0, 0.35), flat: 1 - ramp(s, 0.02, 0.4), splay: lerp(h.splay, 46, s), curl: 24 * s });
      p.tail({ up: 7 * s });
      p.x -= 0.05 * s;
      p.roll += -7 * s + 0.8 * q;
      p.spine({ left: 20 * s, twist: 6 * s });
      p.neck({ left: 30 * s, up: -12 * s }).head({ left: 10 * s, tilt: 24 * s + 2.5 * q, up: 4 * s });
      p.ears({ out: 22 * s + 8 * q, back: 10 * s }, 'L').ears({ back: 14 * s }, 'R');
      p.jaw(9 * s);
      p.blink(0.75 * s);
      p.breathe(u * 2);
    }),
    Dig: own('Dig', 'tricks', 1.2, true, (p, t, u, a) => {
      carried(p, a);
      // both forepaws in turn, fast; the hips stay up and the earth goes out between the hind legs
      p.up -= 13;
      p.y -= 0.1;
      p.spine({ arch: 9 + 2 * wave(u * 6) });
      p.y += 0.012 * wave(u * 6);
      p.shift('H', { out: 0.12, ahead: 0.05 });
      for (const [id, off] of [['FL', 0], ['FR', 0.5]] as const) {
        const v = u * 3 + off, way = wave(v), lift = Math.max(0, wave(v - 0.25));
        p.leg(id, { ahead: 0.16 + 0.24 * way, up: 0.02 + 0.15 * lift, flex: 40 * lift, flat: 1 - 0.7 * lift, tip: 26 * Math.max(0, -way), out: -0.03 });
        p.roll += (id === 'FL' ? 1 : -1) * 1.6 * lift;
      }
      p.neck({ up: -M0(a).neck - 24, left: 5 * wave(u) }).head({ up: -14 + 2 * wave(u * 3) });
      p.ears({ back: -6 });
      p.tail({ up: 12, wave: 5, at: u * 2 });
      p.blink(0.3 + blinks(t, 0.8) * 0.7);
    }, { marks: { dig: 0.1 } }),
    PlayFight: own('Play fight', 'fight', 3, true, (p, t, _u, a) => {
      carried(p, a);
      // down on its elbows with its hips in the air, from side to side; then up on the hind legs with both paws going
      const bow = hold(t, 0, 0.35, 0.85, 1.2) , up = hold(t, 1.05, 1.5, 2.35, 2.8), v = (t - 1.45) * 1.7, L = Math.max(0, wave(v)), R = Math.max(0, wave(v + 0.5));
      p.up += -19 * bow + 37 * up;
      p.y += -0.16 * bow - 0.05 * up + 0.05 * hold(t, 0.95, 1.1, 1.15, 1.4);
      p.z += -0.13 * bow + 0.1 * up;
      p.hips(-6 * bow + 14 * up, 7 * wave(t * 2.2) * bow);
      p.x += 0.05 * wave(t * 1.18) * bow;
      p.shift('H', { out: 0.07 * up, ahead: 0.2 * up });
      p.shift('F', { ahead: 0.17 * bow, out: 0.05 * bow });
      p.leg('FL', { free: up, joints: [28 + 34 * L, 52 - 34 * L, -40 + 26 * L, -20], splay: 6 }).leg('FR', { free: up, joints: [28 + 34 * R, 52 - 34 * R, -40 + 26 * R, -20], splay: 6 });
      p.neck({ up: 12 * bow - 8 * up, left: 16 * wave(v * 0.5 + 0.1) * up + 9 * wave(t * 1.18) * bow }).head({ up: 12 * bow - 16 * up, tilt: 15 * wave(v * 0.5) * up + 9 * wave(t * 1.18 + 0.1) * bow });
      p.jaw(13 + 9 * Math.max(0, wave(t * 2)) * up + 2 * wave(t * 3));
      p.ears({ back: 8 + 20 * up });
      p.tail({ up: 14 * bow + (tail.sit - 12) * up, wave: 15 * bow, at: t * 2.4, turns: 0.35 });
      p.blink(blinks(t, 1.3, 2.6));
    }),
  };
}
const M0 = (a: { manner: { neck?: number; head?: number } }) => ({ neck: a.manner.neck ?? 0, head: a.manner.head ?? 0 });
export { own, M0 };
