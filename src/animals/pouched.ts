import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../core/bones';
import { addGrid, sweep } from '../core/builder';
import { ball } from '../core/prims';
import { hash, lerp, smoothstep } from '../core/math';
import type { Flesh, TubeKey } from './flesh';
import { curve, EyeOptions, Kit, v3 } from './kit';
import { type APose, hold, wave } from './pose';
import type { Skel, V3 } from './skel';
import type { AnimalClip, ClipContext } from './types';
import { carried } from './clips/quadruped';
import { Band, Build, clip, head, Now, reach } from './prowlers';

/** What the possum and its pouched kin, the platypus, and the meerkat with the mongooses share: bodies and legs of several kinds round the heads of `prowlers.ts`, faces, a skin to glide on, little ones that ride along, a tail to lean on. */
export const DEG = Math.PI / 180, UP = new Vector3(0, 1, 0);
const S = (r: V3, k: number): V3 => [r[0] * k, r[1] * k, r[2] * k], mid = (a: V3, b: V3, v: number): V3 => [lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v)], plus = (a: V3, x: number, y: number, z: number): V3 => [a[0] + x, a[1] + y, a[2] + z];

// ---- the body --------------------------------------------------------------------------------------------------------------------------------------
export interface Frame {
  bands: Band[];
  /** Neck widths at its root, its middle and behind the skull [side, up, down]. */
  neck: [V3, V3, V3];
  /** Thickness of the legs (1: a forearm of 2.6 cm half width) and of the muscles on them. */
  leg: number;
  muscle: number;
  /** The haunch against the rest of the leg: a hopper's is a wheel. */
  haunch?: number;
}
export interface FrameLook extends Frame {
  fat: number;
  paw: number;
  hands?: boolean;
  /** The tail's half width along it. */
  tail: (f: number) => number | [number, number];
  cell?: number;
  /** Draws its own head. */
  headless?: boolean;
}
/** Trunk, neck, head, legs and tail, hung on the joints: as `body` of `prowlers.ts` does it, with other legs. */
export function frame(k: Kit, m: Build, o: FrameLook): void {
  const f = k.flesh, w = k.b('bulk'), { h, hs } = m, fat = o.fat;
  f.cell = o.cell ?? 0.0112;
  f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.04, keys: o.bands.map(([j, dz, up, low, wide]): TubeKey => { const [, y, z] = k.j(j), a = y + up + fat, b = Math.max(0.04, y - low * (0.6 + 0.4 * w) - fat * 0.7); return { p: [0, (a + b) / 2, z + dz], r: [wide * w + fat, (a - b) / 2] }; }) });
  const N = k.skel.roles.neck, n0 = k.j(N[0]), n1 = k.j(N[N.length - 1]), wide = (r: V3, more = 1): V3 => [r[0] * (0.5 + 0.5 * w) + fat * more, r[1] + fat * more * 0.7, r[2] * (0.6 + 0.4 * w) + fat * more], [, cy, cz] = k.j('Chest');
  f.tube({ part: 'neck', bones: ['Chest', ...N, 'Head'], k: 0.04, keys: [
    { p: [0, lerp(cy, n0[1], 0.6) - 0.02, lerp(cz, n0[2], 0.6)], r: wide(o.neck[0]) },
    { p: [0, lerp(n0[1], n1[1], 0.5) - 0.008, lerp(n0[2], n1[2], 0.5)], r: wide(o.neck[1], 1.2) },
    { p: h(0, m.F.at[0] * 0.45, 0), r: S(o.neck[2], hs) },
  ] });
  if (!o.headless) head(k, m);
  legs(k, o);
  f.finer('y', 0, 0.05, 1.5);
  f.finer('y', h(0, -0.05, 0)[1], h(0, 0.1, 0)[1], 1.5);
  f.finer('z', h(0, 0, m.F.base - 0.035)[2], h(0, 0, m.z(1) + 0.02)[2], 1.7);
  const tail = k.skel.roles.tail, last = m.q.tail[m.q.tail.length - 1], [, hy, hz] = k.j('Hips'), T = m.q.tail.length - 1;
  f.limb('tail', 0.022, () => f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.016, keys: [{ p: [0, lerp(hy, m.q.tail[0][0], 0.7), lerp(hz, m.q.tail[0][1], 0.72)], r: o.tail(0) }, ...tail.map((b, i) => ({ p: k.j(b), r: o.tail(i / T) })), { p: [0, last[0], last[1]], r: o.tail(1) }] }));
}
/** Where five toes stand before the ball of a foot, and where four do. */
const FIVE: [number, number][] = [[-0.0285, 0.013], [-0.0155, 0.026], [0, 0.031], [0.0155, 0.026], [0.0285, 0.013]], FOUR: [number, number][] = [[-0.0215, 0.017], [-0.0075, 0.0285], [0.0075, 0.0285], [0.0215, 0.017]];
/** A heel higher than this is in the air, and what is under it stands on its toes (between a runner's on short legs and a climber's on long ones). */
const TOES = 0.058;
/** Legs that stand on a whole sole, on long hopping feet, or on their toes with the heel in the air: whichever the joints say. */
export function legs(k: Kit, o: { leg: number; muscle: number; paw: number; fat: number; hands?: boolean; haunch?: number }): void {
  const f = k.flesh, { leg: u, muscle: w, fat, paw: pw } = o, H = o.haunch ?? 1;
  f.both(() => {
    const [bl, sh, el, wr, ba] = ['Blade', 'UpperArm', 'Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j)), toes = ho[1] > TOES;
    f.limb('fore', 0.035, () => {
      f.tube({ part: 'foreleg', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], side: [1, 0, 0], k: 0.016, keys: [
        { p: [bl[0] * 0.82, lerp(sh[1], bl[1], 0.6), lerp(sh[2], bl[2], 0.6)], r: [0.032 * w * u + fat, 0.062 * u] },
        { p: [sh[0] * 0.96, sh[1] + 0.008, sh[2] - 0.022 * u], r: [0.043 * w * u + fat, 0.058 * u + fat * 0.5] },
        { p: plus(el, 0, 0.012 * u, 0.008 * u), r: [0.036 * u + fat * 0.7, 0.042 * u, 0.046 * u + fat * 0.6] },
        { p: plus(mid(el, wr, 0.45), 0, 0, 0.004), r: [0.0275 * u + fat * 0.4, 0.03 * u, 0.0315 * u + fat * 0.4] },
        { p: plus(wr, 0, 0.006, 0), r: [0.0205 * u * (0.7 + 0.3 * pw), 0.021 * u] },
        { p: [ba[0], Math.max(ba[1] + 0.012 * u, 0.026 * u), ba[2] - 0.016 * u], r: [0.0245 * u * pw, 0.0195 * u] },
      ] });
      foot(f, ba, 'LeftPaw', u * pw, !!o.hands, toes);
    });
    f.limb('hind', 0.04, () => {
      f.tube({ part: 'hindleg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot'], side: [1, 0, 0], k: 0.016, keys: [
        { p: [hp[0] * 0.8, hp[1] + 0.01, hp[2] + 0.002], r: [0.046 * w * u + fat, 0.078 * u * H, 0.08 * u * H] },
        { p: plus(mid(hp, kn, 0.6), 0.002, 0, -0.022 * u), r: [0.052 * w * u * (0.5 + 0.5 * H) + fat, 0.066 * u * H, 0.074 * u * H + fat * 0.6] },
        { p: plus(mid(kn, ho, 0.28), 0.003, 0, 0.004), r: [0.038 * u + fat * 0.6, 0.043 * u, 0.047 * u + fat * 0.6] },
        { p: mid(kn, ho, 0.72), r: [0.025 * u + fat * 0.2, 0.029 * u, 0.03 * u] },
        { p: plus(ho, 0, 0.004, 0.006), r: [0.0205 * u, 0.0225 * u, 0.025 * u] },
      ] });
      if (toes) f.tube({ part: 'paw', bones: ['LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.014, keys: [
        { p: plus(ho, 0, 0.002, 0.002), r: [0.0185 * u, 0.0215 * u, 0.0245 * u] },
        { p: mid(ho, bt, 0.5), r: [0.0165 * u, 0.0185 * u] },
        { p: [bt[0], Math.max(bt[1], 0.026 * u), bt[2] - 0.008 * u], r: [0.022 * u * pw, 0.0185 * u] },
      ] });
      // the sole, from the heel to the ball
      else f.tube({ part: 'paw', bones: ['LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.012, keys: [
        { p: [ho[0], Math.min(ho[1], 0.024 * u), ho[2] + 0.002], r: [0.0185 * u * pw, 0.0215 * u] },
        { p: [lerp(ho[0], bt[0], 0.55), 0.022 * u, lerp(ho[2], bt[2], 0.55)], r: [0.021 * u * pw, 0.0215 * u] },
        { p: [bt[0], 0.02 * u, bt[2] - 0.004], r: [0.0265 * u * pw, 0.0195 * u] },
      ] });
      foot(f, bt, 'LeftToe', u * pw * 0.96, false, toes);
    });
    f.crease([plus(bl, 0.02, -0.01, -0.05 * u), [sh[0] + 0.03, lerp(bl[1], sh[1], 0.55), sh[2] - 0.095 * u], plus(el, 0.03, 0.03 * u, -0.045 * u)], 0.013 * u, 0.0075 * u);
    f.crease([plus(hp, 0.01, 0.075 * u * H, 0.066 * u * H), plus(hp, 0.03, -0.03 * u, 0.1 * u * H), plus(kn, 0.03, 0.03 * u, 0.034 * u)], 0.014 * u, 0.0085 * u);
    if (toes) f.crease([plus(ho, 0.012, 0.085, 0.004), plus(ho, 0.015, 0.03, -0.004), plus(ho, 0.012, 0.0, 0.006)], 0.007, 0.0045);
  });
}
function foot(f: Flesh, [x, y, z]: V3, bone: string, u: number, hand: boolean, dog: boolean): void {
  const top = Math.max(0.0185 * Math.sqrt(u), y * 0.9);
  if (hand) return f.ball({ part: 'paw', bone, at: [x, top * 0.92, z + 0.001], r: [0.027 * u, top * 0.9, 0.028 * u], k: 0.012 });
  f.ball({ part: 'paw', bone, at: [x, top * 0.92, z - 0.002], r: [(dog ? 0.027 : 0.031) * u, top * (dog ? 1.05 : 0.9), 0.03 * u], k: 0.012 });
  for (const [dx, dz] of dog ? FOUR : FIVE) f.ball({ part: 'paw', bone, at: [x + dx * u, top * 0.66, z + dz * u], r: [(dog ? 0.0105 : 0.0088) * u, Math.min(top * 0.64, 0.0155 * u), 0.0175 * u], k: 0.0035 });
}
/** Claws on every toe `legs` has drawn. */
export function talons(k: Kit, u: number, len: number, o: { fore?: number; hind?: number; thick?: number; hands?: boolean } = {}): void {
  const dog = k.j('LeftFoot')[1] > TOES;
  for (const bone of ['Paw', 'Toe']) {
    if (bone === 'Paw' && o.hands) continue;
    const [x, y, z] = k.j('Left' + bone), s = bone === 'Toe' ? 0.96 * u : u, l = len * (bone === 'Paw' ? o.fore ?? 1 : o.hind ?? 1), top = Math.max(0.0185 * Math.sqrt(u), y * 0.9);
    if (l > 0) k.claws(bone, (dog ? FOUR : FIVE).map(([dx, dz]) => [x + dx * s, top * 0.62, z + (dz + 0.0125) * s] as V3), l, (o.thick ?? 0.0042) * Math.sqrt(s), { drop: 0.5 });
  }
}

// ---- faces -----------------------------------------------------------------------------------------------------------------------------------------
export interface Visage {
  iris?: number;
  pupil?: number;
  shape?: EyeOptions['shape'];
  glint?: number;
  rim?: number;
  /** Canines: how long (1), and the teeth behind them; how many on each side. */
  fang?: number;
  teeth?: number;
  many?: number;
  whiskers?: number;
  ears?: { cup?: number; thick?: number };
}
/** What is not skin on a head that `head` of `prowlers.ts` has drawn: eyes, ears, nose, teeth, tongue, whiskers. */
export function visage(k: Kit, m: Build, o: Visage = {}): void {
  const { F, hs, h, z } = m, L = F.lips, M = F.muzzle, tip = M[M.length - 1], hd = k.on('Head'), [ny, nr, out] = F.nose, q = nr * hs;
  k.eye({ at: k.j('LeftEye'), r: F.eyeR * hs * k.b('eyes'), dir: F.dir, iris: o.iris ?? 0.98, pupil: o.pupil ?? 0.62, shape: o.shape, lid: F.lid ?? 14, slant: F.slant ?? 0, glint: o.glint ?? 0.3, rim: o.rim });
  shells(k, m, o.ears);
  // (a long snout ends elsewhere than the kit looks for it, and it is the end that has to come down to the food)
  k.anchor('nose', { bone: 'Head', at: h(0, tip[1] - 0.35 * tip[4], z(1) + 0.004), up: [0, 0.3, 1], ahead: [0, 0, 1], r: tip[2] * hs });
  k.anchor('mouth', { bone: 'Jaw', at: h(0, L[2] - 0.004, z(0.78)), r: tip[2] * hs });
  k.bead('nose', h(0, ny, z(1) + out), [q, q * 0.78, q * 0.8], hd, { rows: 10, cols: 16, warp: (p) => { p.x *= 1 + 0.24 * p.y; if (p.z > 0) p.z -= 0.45 * Math.exp(-(((Math.abs(p.x) - 0.54) / 0.2) ** 2) - ((p.y + 0.08) / 0.28) ** 2) + 0.15 * Math.exp(-((p.x / 0.1) ** 2)) * (p.y < 0.1 ? 1 : 0); } });
  const y = (f: number) => lerp(L[1], L[2], (f - L[0]) / (1 - L[0])), fang = o.fang ?? 1, small = o.teeth ?? 1, n = o.many ?? 5, gap = (f: number) => 0.0787 * m.long * Math.max(0, f - L[0]);
  k.teeth([h(tip[2] * 0.72, y(0.9) + 0.002 + gap(0.9) * 0.6, z(0.86)), h(lerp(M[0][2], tip[2], 0.6) * 0.82, y(0.35) + 0.002, z(0.3))], n, (f) => hs * (f < 0.1 ? 0.0085 * fang : 0.0038 * small), [0, -1, 0], 'Head');
  k.teeth([h(tip[2] * 0.6, y(0.84) - 0.003 - gap(0.84) * 0.6, z(0.8)), h(lerp(M[0][2], tip[2], 0.6) * 0.72, y(0.35) - 0.002, z(0.3))], n, (f) => hs * (f < 0.1 ? 0.0075 * fang : 0.0036 * small), [0, 1, 0], 'Jaw');
  k.cord('tongue', [h(0, y(L[0]) - 0.004, z(L[0] + 0.04)), h(0, y(0.45) - 0.005 - gap(0.45) * 0.4, z(0.45)), h(0, y(0.85) - 0.006 - gap(0.85) * 0.5, z(0.8))], [0.0035 * hs, tip[2] * 0.75 * hs], k.chain(['Jaw', 'Tongue']));
  const w = o.whiskers ?? 1;
  if (w > 0) k.sides((s) => { for (const [i, [u, up, l]] of ([[0.78, 0.22, 0.95], [0.72, 0.02, 1.1], [0.66, -0.2, 1]] as V3[]).entries()) { const a = h(s * lerp(M[0][2], tip[2], u) * 0.95, y(u) + 0.0105 - 0.003 * i, z(u)), q = (f: number, d: number): V3 => [a[0] + s * 0.085 * l * w * hs * f, a[1] + 0.085 * l * w * hs * (up * f - d), a[2] - 0.085 * l * w * hs * (0.3 * f * f)]; sweep(k.sink('whisker'), [q(0, 0), q(0.4, 0.02), q(0.75, 0.09), q(1, 0.2)].map(v3), (f) => 0.0016 * hs * (1 - 0.8 * f), hd, { cols: 4, caps: true }); } });
}
/** Its ears by the numbers of its face: round shells, or long and pointed ones by `tip` (over 1 with the widest place further up). */
export function shells(k: Kit, m: Build, o: { cup?: number; thick?: number } = {}): void {
  const { hs, h } = m, e = m.F.ear, big = k.b('ears'), W = e.wide * big * hs, at = (f: number, d = 0): V3 => h(e.at[0] + e.way[0] * e.len * big * f, e.at[1] + e.way[1] * e.len * big * f, e.at[2] + e.way[2] * e.len * big * f + d), sharp = Math.min(1, e.tip ?? 0);
  k.ear({ line: [at(-0.28), at(0.45, -0.004), at(1, -0.001)], face: e.face, wide: (v) => W * lerp(Math.pow(Math.sin(Math.PI * (0.2 + 0.77 * v)), 0.55), Math.pow(1 - v, 0.8) * (0.8 + 1.0 * v) + 0.03, sharp), cup: o.cup ?? 0.62, thick: (o.thick ?? 0.009) * hs, rows: e.len > 0.07 ? 16 : 10 });
}
/** Longer hair where `where` says (a bib, a ruff, trousers): `on` is what the paint calls it. */
export function longer(k: Kit, on: string, where: Parameters<Kit['shag']>[0], len: number, o: { gap?: number; wide?: number; rise?: number; seed?: number; way?: Parameters<Kit['shag']>[1]['way'] } = {}): void {
  k.shag(where, { len, wide: o.wide ?? 0.015, gap: o.gap ?? 0.028, thick: 0.34, belly: 0.4, points: 4, vary: 0.5, rise: o.rise ?? 0.3, droop: 0.12, seed: o.seed ?? 5, on, way: o.way ?? ((_p, n) => [n.x * 0.35, -1, 0.1]) });
}

// ---- a skin to glide on ----------------------------------------------------------------------------------------------------------------------------
/** The bones of it, three along each flank; `w` how broad the body is there. */
export function sailBones(s: Skel, w: number): void {
  const [, cy, cz] = s.j('Chest'), [, by] = s.j('Body'), [, ly, lz] = s.j('Loin'), [, , hz] = s.j('Hips');
  s.pair('SailA', 'Chest', [w * 0.92, cy - 0.04, cz - 0.01]).pair('SailB', 'Body', [w, by - 0.046, lerp(cz, hz, 0.5)]).pair('SailC', 'Loin', [w * 0.98, ly - 0.05, lerp(lz, hz, 0.6)]);
}
/** The skin itself, from the wrist to the ankle: a frill along the flank as it stands, thrown wide by its bones in the air. 'sail' and 'under' to the paint. */
export function sail(k: Kit): void {
  if (!k.skel.has('LeftSailA')) return;
  const R = 29, C = 8, ease = (x: number) => x * x * (3 - 2 * x);
  k.sides((s, side) => {
    const at = (n: string, d: V3 = [0, 0, 0]) => { const [x, y, z] = k.j(side + n); return new Vector3(x + d[0] * s, y + d[1], z + d[2]); }, bones = ['Hand', 'SailA', 'SailB', 'SailC', 'Foot'];
    // (a line that is at its points when the bones are at full weight, and not by its length)
    const through = (pts: Vector3[]) => { const c = curve(pts), run = pts.reduce((a, p, i) => (i ? [...a, a[i - 1] + p.distanceTo(pts[i - 1])] : [0]), [0]); return (q: number) => { const n = Math.min(pts.length - 2, Math.floor(q)); return c(lerp(run[n], run[n + 1], q - n) / run[pts.length - 1]); }; };
    const root = through([at('UpperArm', [0.01, -0.01, -0.014]), at('SailA', [-0.008, 0.012, 0]), at('SailB', [-0.008, 0.014, 0]), at('SailC', [-0.006, 0.012, 0]), at('Thigh', [0.026, 0, -0.036])]), rim = through([at('Hand', [0.01, 0.008, -0.008]), at('SailA', [0.008, -0.028, -0.004]), at('SailB', [0.01, -0.028, 0]), at('SailC', [0.01, -0.028, 0]), at('Foot', [0.01, 0.012, 0.004])]);
    for (const face of [1, -1]) {
      const P = new Float32Array(R * C * 3), H = new Float32Array(P.length), skins: Skin[] = [];
      for (let i = 0; i < R; i++) {
        const q = (i / (R - 1)) * 4, a = root(q), b = rim(q), n = Math.min(3, Math.floor(q)), m = lerp(q - n, ease(q - n), 0.6), own = k.skinAt(a), out = k.skel.skin({ [side + bones[n]]: 1 - m, [side + bones[n + 1]]: m });
        for (let j = 0; j < C; j++) {
          const v = j / (C - 1), e = a.clone().lerp(b, v), limb = Math.max(0, 1 - Math.min(q, 4 - q)), w = lerp(Math.min(1, v * 2.2), v, limb);
          P.set([e.x + s * (0.006 * Math.sin(Math.PI * v) + face * 0.002 * (v < 1 ? 1 : 0.2)), e.y, e.z], (i * C + j) * 3);
          H.set([s * face, 0, 0], (i * C + j) * 3);
          skins.push(own.map((x, l) => lerp(x, out[l], w)) as Skin);
        }
      }
      k.coat(face > 0 ? 'sail' : 'under', (sink) => addGrid(sink, R, C, P, (i, j) => skins[i * C + j], { hint: H }));
    }
  });
}
/** That skin thrown open, `k` of the way (nothing on one that has none). */
export function spread(p: APose, k: number, flap = 0): void {
  if (k > 0.01) for (const [side, s] of [['Left', 1], ['Right', -1]] as const) for (const [b, much] of [['SailA', 4.2], ['SailB', 4.8], ['SailC', 4]] as const) if (p.skel.has(side + b)) { p.turn(side + b, 0, 0, s * (74 * k + flap)); p.scales.set(side + b, [1, 1 + much * k, 1]); }
}

// ---- little ones that ride along -------------------------------------------------------------------------------------------------------------------
/** One that rides: the bone it holds on to, where its middle is, which way it looks (degrees to the left), how big it is (1: a head of 3 cm half width). */
export interface Rider { on: string; at: V3; left: number; up: number; size: number }
export const riderBones = (s: Skel, all: Rider[]): void => all.forEach((r, i) => { const h = riderFrame(r); s.bone(`Young${i + 1}`, r.on, r.at).bone(`YoungHead${i + 1}`, `Young${i + 1}`, h(0, 0.016, 0.042).toArray() as V3); });
const riderFrame = (r: Rider) => { const q = new Quaternion().setFromAxisAngle(UP, r.left * DEG).multiply(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -r.up * DEG)); return (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z).multiplyScalar(r.size).applyQuaternion(q).add(v3(r.at)); };
/** Drawn: a ball of fluff that holds on with all it has, a head on it with a pointed face, ears, eyes. To the paint they are 'young' and 'youngFace'; ears, noses and eyes go by channels of their own. */
export function riders(k: Kit, all: Rider[]): void {
  all.forEach((r, i) => {
    const at = riderFrame(r), z = r.size, b = k.on(`Young${i + 1}`), hd = k.on(`YoungHead${i + 1}`), o = at(0, 0, 0), form = (c: Vector3, rad: V3, skin: Skin, on: string, warp?: (p: Vector3) => void) => { const X = at(1, 0, 0).sub(o), Y = at(0, 1, 0).sub(o), Z = at(0, 0, 1).sub(o); k.coat(on, (sink) => ball(sink, new Matrix4().makeBasis(X.multiplyScalar(rad[0]), Y.multiplyScalar(rad[1]), Z.multiplyScalar(rad[2])).setPosition(c), skin, { rows: 9, cols: k.n(13), warp })); };
    form(at(0, 0, -0.012), [0.031, 0.027, 0.046], b, 'young');
    form(at(0, 0.02, 0.05), [0.0235, 0.0215, 0.024], hd, 'youngFace');
    form(at(0, 0.0135, 0.07), [0.0125, 0.0105, 0.024], hd, 'youngFace', (p) => { const n = 1 - 0.55 * smoothstep(-0.2, 1, p.z); p.x *= n; p.y *= n; });
    // its fur, and four hands in the fur it rides on
    for (let j = 0; j < 26; j++) { const a = hash(j * 3.1 + i) * 6.28, f = lerp(-1, 0.5, hash(j * 1.7 + i * 5)), c = Math.sqrt(1 - f * f * 0.8), u = Math.cos(a), p = at(Math.sin(a) * 0.029 * c, Math.abs(u) * 0.025 * c + 0.002, -0.012 + f * 0.042), d = at(Math.sin(a) * 0.5, 0.35 * Math.abs(u), -1).sub(o); k.lock(p, d, { len: 0.03 * z, wide: 0.0082 * z, thick: 0.36, droop: 0.15, points: 4, skin: b, on: 'young' }); }
    for (const s of [1, -1]) {
      for (const [f, l] of [[0.02, 0.034], [-0.034, 0.032]]) k.cord('youngEar', [at(s * 0.02, 0.0, f), at(s * 0.036, -0.012, f + 0.008), at(s * l * 1.15, -0.026, f + 0.014)], 0.0062 * z, b, { cols: 6 });
      k.bead('youngEar', at(s * 0.0185, 0.0405, 0.042), [0.0105 * z, 0.0115 * z, 0.0035 * z], hd, { rows: 7, cols: 12, turn: [0, r.left + 24 * s, -s * 24] });
      k.bead('youngEye', at(s * 0.0125, 0.0235, 0.0685), 0.0042 * z, hd, { rows: 6, cols: 8 });
      k.bead('youngGlint', at(s * 0.0125 + 0.0012, 0.0252, 0.072), 0.0011 * z, hd, { rows: 4, cols: 6 });
    }
    k.bead('youngNose', at(0, 0.0138, 0.0935), 0.0042 * z, hd, { rows: 6, cols: 8 });
    // a tail that has got hold of the nearest thing
    k.cord('youngEar', [at(0, -0.002, -0.055), at(0.012, 0.004, -0.08), at(0.034, -0.012, -0.088), at(0.042, -0.028, -0.07)], 0.0042 * z, b, { cols: 6 });
  });
}

// ---- up on two legs --------------------------------------------------------------------------------------------------------------------------------
/** The trunk brought to stand on straightened hind legs, `up` degrees from as it stands on four, its weight over its soles; `crouch` 0 to 1 how far the knees are bent, `tip` how far it is up on its toes (degrees). The head is left to look where it looks. */
export function erect(p: APose, a: ClipContext, k: number, up: number, crouch = 0.1, ahead = 0, tip = 0): void {
  const s = p.skel, hip = s.j('LeftThigh'), kn = s.j('LeftShin'), ho = s.j('LeftFoot'), bt = s.j('LeftToe'), long = Math.hypot(hip[1] - kn[1], hip[2] - kn[2]) + Math.hypot(kn[1] - ho[1], kn[2] - ho[2]), high = Math.sin(tip * DEG);
  p.up += up * k;
  const now = new Now(p, a).at('LeftThigh'), y = lerp(hip[1], ho[1] * 0.6 + Math.hypot(ho[1] - bt[1], ho[2] - bt[2]) * high + (0.965 - 0.4 * crouch) * long, k), z = lerp(hip[2], lerp(ho[2], bt[2], 0.42 + 0.45 * high) + ahead * a.L, k);
  p.y += (y - now.y) / a.L;
  p.z += (z - now.z) / a.L;
  p.shift('H', { tip: tip * k });
  p.leg('H', { lay: k * (1 - Math.min(1, tip / 24)) });
}
/** A bone turned to the left about the upright, whichever way it points: for a neck on a trunk that stands. `up` is how far its nose end is tipped up by all there is before it. */
export const yaw = (p: APose, bone: string, up: number, left: number): APose => p.turn(bone, up).turn(bone, 0, left).turn(bone, -up);
/** The tail put down behind as a third leg: its end on the ground so far (leg lengths) behind the heels, in one bend, `k` of the way. */
export function prop(p: APose, a: ClipContext, k: number, behind = 0.9, left = 0): void {
  const s = p.skel, t = s.roles.tail, n = t.length;
  if (!n || k <= 0) return;
  const now = new Now(p, a), root = now.at(t[0]), rest = s.j(t[0]), end = t.map((b) => s.j(b))[n - 1], was = Math.atan2(end[1] - rest[1], rest[2] - end[2]) / DEG, to = Math.atan2(0.02 - root.y, behind * a.L) / DEG;
  // (turned by what is between the way it goes and the way it is to go, the trunk's own turn taken off it)
  let up = p.up;
  for (const b of s.roles.back) { const q = p.turns.get(b); if (q) up -= (2 * Math.atan2(q.x, q.w)) / DEG; }
  p.tail({ up: k * (to - was + up), left: left * k });
}
/** A hand on its own body: the place on the standing animal it is laid on, `off` out from there. */
export function onBody(p: APose, a: ClipContext, id: string, bone: string, at: V3, k = 1, o: { curl?: number; splay?: number } = {}): void {
  const now = new Now(p, a);
  reach(p, a, id, now.at(bone, at), k, { curl: (o.curl ?? 60) * k, splay: (o.splay ?? 0) * k });
}

// ---- voices ----------------------------------------------------------------------------------------------------------------------------------------
/** A voice: when it sounds [at, how long], how wide it opens, and how it holds itself for it: the nose up (under 0: thrust forward and low), the body jerked by every one, a tremble. */
export interface Voice { label: string; beats: [number, number][]; gape: number; up: number; jerk?: number; shake?: number; ears?: number; end: number }
export const call = (v: Voice): AnimalClip => clip(v.label, 'voice', v.end + 0.45, false, (p, t, _u, a) => {
  carried(p, a);
  const k = hold(t, 0.05, 0.28, v.end, v.end + 0.42), b = v.beats.reduce((m, [at, len]) => Math.max(m, hold(t, at, at + Math.min(0.07, len * 0.4), at + len * 0.7, at + len)), 0), low = Math.max(0, -v.up);
  p.up += (v.up * 0.18 + (v.jerk ?? 0) * 0.35 * b) * k;
  p.y -= 0.004 * low * k;
  p.neck({ up: (v.up * 0.55 + (v.jerk ?? 0) * b) * k }).head({ up: (v.up * 0.5 + 6 * b) * k + (v.shake ?? 0) * wave(t * 11) * b, left: (v.shake ?? 0) * 0.6 * wave(t * 8.3) * b });
  p.spine({ arch: (4 - (v.jerk ?? 0) * 1.4 * b) * k });
  p.jaw(v.gape * b + 0.35 * v.gape * wave(t * 13) * 0.2 * b);
  p.turn('Tongue', -0.2 * v.gape * b);
  p.ears({ back: (v.ears ?? 10) * k + 6 * b });
  p.tail({ up: 5 * k + 4 * b });
  p.blink(0.45 * b * k);
}, { marks: { call: v.beats[0][0] } });
export const beats = (n: number, first: number, gap: number, len: number): [number, number][] => Array.from({ length: n }, (_, i) => [first + i * gap, len]);
