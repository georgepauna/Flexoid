import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { addGrid, sweep } from '../../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../../core/math';
import { ball } from '../../core/prims';
import '../clips/quadruped';
import { Gait, stride } from '../gait';
import { curve, Kit, v3 } from '../kit';
import { cells, edge, noise, RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import { belt, blade, bow, clawed, clip, clipsOf, cuffs, dressed, ease, Edge, flop, frame, fringe, lathed, limb, line, loop, onSkin, painted, place, reach, rear, remember, rep, ReptileSkel, rug, skinAt, sprawler, Station, Toe, toeLine, trunk, whereabouts, wind, yields } from '../reptiles';
import { band } from '../serpents';
import type { V3 } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

const D = Math.PI / 180, ID = 'lizard';
/** How far the mouth is open as it is modelled. */
const OPEN = 5;
const headOf = (t: Traits): number => 1.18 * t.body.head * (1 + 0.15 * t.toon);
/** Behind the eyes the head has one length, before them the snout's. */
const zOf = (t: Traits) => (v: number): number => (v < 0.09 ? v : 0.09 + (v - 0.09) * t.body.snout * 0.82);
const turret = (t: Traits): boolean => t.options.eyes === 'turret';
/** Where a turret looks out. */
const GAZE: V3 = [0.93, 0.12, 0.42];
const EYE = (t: Traits): V3 => (turret(t) ? [0.05, 0.024 * t.body.skull, 0.088] : [0.052 * lerp(1, t.body.jaw, 0.6), 0.027 * t.body.skull + 0.004, 0.084]);
const eyeR = (t: Traits): number => 0.0205 * t.body.eyes;
/** Where along its tail it breaks off. */
const SHED = 0.4, brk = (s: ReptileSkel): number => Math.round(s.roles.tail.length * SHED) + 1;
/** The rays of a frill: how far round from the back each of the left ones stands. */
const RAYS = [40, 80, 120, 160], FRILL = ['FrillA', 'FrillB', 'FrillC', 'FrillD'], LEANT = 52;

/** The tail behind the hips, `to` a place behind its root (0 to 1): how it lies and how thick it is. */
function tailLine(t: Traits, Y: number, z0: number): Station[] {
  const { tail: T, tailthick: K } = t.body, kind = t.options.tail, st = (y: number, z: number, w: number, up: number, dn: number, bone?: string): Station => ({ y, z, w, up, dn, bone });
  if (kind === 'curled') {
    // back a little, then under and in, winding tighter
    const R0 = Math.min(0.098 * T, (Y - 0.045) / 2), straight = 0.13, long = 0.62 * T, n = 15, out: Station[] = [];
    let y = Y - 0.004, z = z0, a = 0.05, was = 0;
    for (let i = 0; i <= n; i++) {
      const s = (i / n) * (straight + long);
      for (let q = was; q < s - 1e-6; q += 0.004) { const c = q < straight ? 1.2 : 1 / (R0 * (1 - 0.76 * (q - straight) / long)); a += c * 0.004; y -= Math.sin(a) * 0.004; z -= Math.cos(a) * 0.004; }
      was = s;
      const f = i / n, w = 0.056 * K * Math.pow(1 - f, 0.85) + 0.008;
      out.push(st(y, z, w * 0.86, w, w, i ? undefined : 'Tail1'));
    }
    return out;
  }
  const long = (kind === 'stump' ? 0.52 : kind === 'paddle' ? 0.86 : 1.28) * T, n = 11;
  return Array.from({ length: n + 1 }, (_, i) => {
    const f = i / n, fat = kind === 'stump' ? (0.98 - 0.16 * Math.exp(-(((f - 0.06) / 0.07) ** 2)) + 0.42 * Math.pow(Math.sin(Math.PI * Math.min(1, f * 1.18)), 1.4)) * (1 - Math.pow(f, 2.2)) : Math.pow(1 - f, kind === 'paddle' ? 0.75 : 1.12), w = 0.064 * K * fat + 0.0068, tall = kind === 'paddle' ? 1 + 0.8 * Math.sin(Math.PI * Math.min(1, f * 1.15)) : 1, slim = kind === 'paddle' ? lerp(1, 0.42, smoothstep(0, 0.4, f)) : 1;
    const low = w * tall + 0.003;
    return st(lerp(Math.max(Y - 0.004, low), low, smoothstep(0, kind === 'stump' ? 0.7 : 0.42, f)), z0 - f * long, w * slim, w * tall, w * tall * 0.95, i ? undefined : 'Tail1');
  });
}
function skeleton(t: Traits): ReptileSkel {
  const { trunk: L, girth: G, depth: P, legs, neck } = t.body, H = headOf(t), dn = 0.1 * G * P, hipY = 0.034 + 0.118 * legs, Y = Math.max(hipY + 0.01, dn + 0.032), zs = 0.2 * L, zh = -0.21 * L, up = t.options.feet === 'pincer', nk = lerp(1, H, 0.8);
  const hz = zs + 0.115 * neck + 0.012, hy = Y + 0.03 + 0.045 * neck, st = (y: number, z: number, w: number, u: number, d: number, bone?: string): Station => ({ y, z, w, up: u, dn: d, bone });
  const s = sprawler({
    line: [
      st(hy, hz, 0.058 * nk, 0.052 * nk, 0.054 * nk, 'Head'),
      st(lerp(hy, Y, 0.28), lerp(hz, zs, 0.36), 0.062 * lerp(nk, G, 0.35), 0.06 * lerp(nk, P * G, 0.3), 0.062 * lerp(nk, P * G, 0.3), 'Neck2'),
      st(lerp(hy, Y, 0.66), lerp(hz, zs, 0.76), 0.075 * lerp(nk, G, 0.7), 0.072 * lerp(nk, P * G, 0.65), 0.076 * lerp(nk, P * G, 0.65), 'Neck1'),
      st(Y + 0.003, zs - 0.045, 0.097 * G, 0.086 * G * P, 0.09 * G * P, 'Chest'),
      st(Y, zs * 0.28, 0.114 * G, 0.094 * G * P, 0.098 * G * P, 'Fore'),
      st(Y, -0.035 * L, 0.121 * G, 0.097 * G * P, 0.1 * G * P, 'Body'),
      st(Y, -0.13 * L, 0.11 * G, 0.091 * G * P, 0.092 * G * P, 'Loin'),
      st(Y, zh, 0.086 * lerp(1, G, 0.6), 0.077 * lerp(1, G * P, 0.6), 0.074 * lerp(1, G * P, 0.6), 'Hips'),
      ...tailLine(t, Y, zh - 0.068),
    ],
    tail: 10, jaw: [0, hy - 0.012 * H, hz - 0.004 * H], eye: (([x, y, z]) => [x * H, hy + y * H, hz + z * H] as V3)(EYE(t)),
    ...(() => {
      const a = 0.5 * G + 0.5, l = 0.36 + 0.64 * legs, o = up ? 0.56 : 1, sh = hipY - 0.004;
      return {
        arm: { root: [0.078 * a, sh, zs], mid: [0.078 * a + 0.086 * l * o, sh - (up ? 0.045 * l : 0.002), zs - 0.045 * l], end: [0.078 * a + 0.1 * l * o, 0.016 + 0.028 * l, zs + 0.006], ball: [0.078 * a + 0.107 * l * o, 0.0125, zs + 0.006 + 0.034 * l] } as const,
        leg: { root: [0.066 * a, hipY, zh], mid: [0.066 * a + 0.108 * l * o, hipY + (up ? -0.03 * l : 0.012), zh + 0.056 * l], end: [0.066 * a + 0.122 * l * o, 0.016 + 0.034 * l, zh - 0.034 * l], ball: [0.066 * a + 0.133 * l * o, 0.0125, zh + 0.034 * l] } as const,
      };
    })() as unknown as { arm: { root: V3; mid: V3; end: V3; ball: V3 }; leg: { root: V3; mid: V3; end: V3; ball: V3 } },
  });
  // the tongue, a throat that hangs or swells, the rays of a frill
  const h = (x: number, y: number, z: number): V3 => [x * H, hy + y * H, hz + z * H], z = zOf(t), c = Math.cos(OPEN * D), n = Math.sin(OPEN * D), jw = (y: number, zz: number): V3 => { const dy = (y + 0.012) * H, dz = (zz + 0.004) * H; return [0, hy - 0.012 * H + dy * c - dz * n, hz - 0.004 * H + dz * c + dy * n]; };
  s.bone('Tongue', 'Jaw', jw(-0.021, 0.035)).bone('TongueMid', 'Tongue', jw(-0.021, lerp(0.035, z(0.135), 0.5))).bone('TongueTip', 'TongueMid', jw(-0.021, z(0.135)));
  // a piece of tail to leave behind, small as a crumb in the middle of the real one until it is wanted
  if (t.options.tail === 'long' || t.options.tail === 'stump') { const e = s.tailAt + (s.long - s.tailAt) * SHED, m = s.place(lerp(e, s.long, 0.55)).p, q = s.place(lerp(e, s.long, 0.75)).p; s.bone('Shed', s.roles.tail[brk(s) - 1], [0, m.y, m.z]).bone('ShedTip', 'Shed', [0, q.y, q.z]); }
  s.bone('Throat', 'Head', h(0, -0.045, -0.005));
  FRILL.forEach((b, i) => s.pair(b, 'Head', [Math.sin(RAYS[i] * D) * 0.055 * H, hy + Math.cos(RAYS[i] * D) * 0.05 * H, hz - 0.012 * H]));
  s.notes = { chin: 0.056 * H, eye: 0.02 * H, jaw: z(0.196) * H, lip: 0.02 * H, H, afloat: 6, heavy: t.options.tail === 'long' ? 0.8 : 0.5, curled: t.options.tail === 'curled' ? 1 : 0 };
  s.winds = up ? { walk: { girdle: 7, tail: 5 }, run: { girdle: 11, tail: 6 } } : { walk: { girdle: 15, tail: t.options.tail === 'long' ? 34 : 24, turns: 0.85 }, run: { girdle: 21, tail: t.options.tail === 'long' ? 48 : 34, turns: 0.95 } };
  return remember(ID, t, s);
}
const TOES = (t: Traits): Record<'arm' | 'leg', Toe[]> => {
  const f = t.body.feet, of = (l: number[][], r: number): Toe[] => l.map(([way, long]) => ({ way, long: long * f, r: r * f }));
  switch (t.options.feet) {
    case 'pads': return { arm: of([[-62, 0.036], [-28, 0.043], [4, 0.046], [36, 0.043], [70, 0.036]], 0.009), leg: of([[-50, 0.038], [-20, 0.047], [10, 0.052], [38, 0.05], [74, 0.038]], 0.0094) };
    case 'round': return { arm: of([[-38, 0.03], [-6, 0.041], [22, 0.041], [54, 0.031]], 0.0082), leg: of([[-42, 0.03], [-14, 0.041], [10, 0.047], [36, 0.043], [66, 0.031]], 0.0086) };
    case 'pincer': return { arm: of([[-34, 0.05], [52, 0.046]], 0.0165), leg: of([[-30, 0.046], [56, 0.052]], 0.0172) };
    default: return { arm: of([[-42, 0.034], [-14, 0.048], [10, 0.054], [34, 0.05], [70, 0.034]], 0.0092), leg: of([[-28, 0.036], [-6, 0.056], [11, 0.073], [29, 0.084], [74, 0.042]], 0.0098) };
  }
};
interface Prof { z: number; y: number; w: number; up: number; dn: number }
/** The lines of the head from its joint: how wide it is, how high and how deep over and under its middle at every place of its length. */
function skull(t: Traits): { top: Prof[]; low: Prof[]; tip: number } {
  const z = zOf(t), J = t.body.jaw, U = t.body.skull, v = (zz: number, y: number, w: number, up: number, dn: number): Prof => ({ z: z(zz), y, w: w * lerp(1, J, smoothstep(-0.04, 0.03, zz)), up: up * U, dn });
  return {
    top: [v(-0.04, 0, 0.057, 0.048, 0.046), v(0.015, 0.003, 0.068, 0.052, 0.043), v(0.06, 0.004, 0.066, 0.05, 0.04), v(0.1, 0, 0.056, 0.042, 0.036), v(0.14, -0.004, 0.044, 0.032, 0.031), v(0.175, -0.007, 0.033, 0.023, 0.026), v(0.196, -0.01, 0.022, 0.015, 0.018)],
    low: [v(-0.03, -0.028, 0.055, 0.022, 0.028), v(0.03, -0.035, 0.0645, 0.025, 0.026), v(0.09, -0.036, 0.0535, 0.023, 0.021), v(0.14, -0.035, 0.0405, 0.02, 0.017), v(0.176, -0.033, 0.028, 0.016, 0.0125), v(0.188, -0.032, 0.02, 0.013, 0.01)],
    tip: z(0.2),
  };
}
/** The head's outline at a place of its length. */
function wide(q: Prof[], z: number): Prof {
  let i = 0;
  while (i < q.length - 2 && z > q[i + 1].z) i++;
  const a = q[i], b = q[i + 1], u = clamp((z - a.z) / (b.z - a.z), 0, 1), g = (n: 'y' | 'w' | 'up' | 'dn') => lerp(a[n], b[n], u);
  return { z, y: g('y'), w: g('w'), up: g('up'), dn: g('dn') };
}
/** A place of the lower jaw as it is modelled: opened about its hinge. */
const opened = (H: number, k: Kit) => { const h = k.j('Head'), j = k.j('Jaw'), c = Math.cos(OPEN * D), s = Math.sin(OPEN * D); return (x: number, y: number, z: number): V3 => { const dy = h[1] + y * H - j[1], dz = h[2] + z * H - j[2]; return [h[0] + x * H, j[1] + dy * c - dz * s, j[2] + dz * c + dy * s]; }; };
const CORNER: [number, number] = [-0.019, 0.026];
const lipAt = (t: Traits, z: number): number => lerp(CORNER[0], -0.026, clamp((z - CORNER[1]) / (skull(t).tip - CORNER[1]), 0, 1));

function flesh(k: Kit): void {
  const f = k.flesh, t = k.traits, H = headOf(t), h = k.local('Head', H), jw = opened(H, k), p = skull(t), z = zOf(t), feet = TOES(t), E = EYE(t), J = t.body.jaw, U = t.body.skull, up = t.options.feet === 'pincer', { spines: Q, throat: W } = t.body;
  f.cell = 0.0098;
  f.finer('z', k.j('Head')[2] + 0.02, k.j('Head')[2] + p.tip * H + 0.03, 1.3);
  f.finer('y', -0.01, 0.032, 1.6);
  trunk(k, { e: t.options.feet === 'round' ? 2 : 2.15 });
  f.tube({ part: 'head', bones: ['Head'], k: 0.01, e: 2.3, keys: p.top.map((q) => ({ p: h(0, q.y, q.z), r: [q.w * H, q.up * H, q.dn * H] })) });
  f.tube({ part: 'jaw', bones: ['Jaw'], k: 0.008, e: 2.3, keys: p.low.map((q) => ({ p: jw(0, q.y, q.z), r: [q.w * H, q.up * H, q.dn * H] })) });
  f.both(() => {
    // the brow over the eye, the jaw's muscle, the jowl under it, the nostril
    if (turret(t)) f.ball({ part: 'brow', bone: 'Head', at: h(E[0] - 0.014, E[1], E[2] - 0.004), r: [0.034 * H, 0.034 * H, 0.036 * H], k: 0.012 });
    else {
      f.tube({ part: 'brow', bones: ['Head'], k: 0.01, keys: [{ p: h(0.034 * J, 0.036 * U, 0.02), r: 0.014 * H }, { p: h(E[0] - 0.013, E[1] + 0.017 * lerp(1, t.body.eyes, 0.7), E[2] - 0.004), r: [0.018 * H, 0.0125 * H] }, { p: h(0.03 * J, 0.026 * U, z(0.128)), r: 0.0095 * H }] });
      f.ball({ part: 'brow', bone: 'Head', at: h(E[0] - 0.011, E[1], E[2]), r: [0.022 * H, 0.0245 * H * t.body.eyes, 0.0265 * H * t.body.eyes], k: 0.01 });
    }
    f.ball({ part: 'cheek', bone: 'Head', at: h(0.05 * J, -0.006, 0.006), r: [0.026 * H * J, 0.034 * H, 0.04 * H], k: 0.022 });
    f.ball({ part: 'cheek', bone: 'Jaw', at: jw(0.046 * J, -0.04, 0.018), r: [0.024 * H * J, 0.021 * H, 0.036 * H], k: 0.016 });
    f.dig({ cut: 'nostril', at: h(wide(p.top, z(0.172)).w * 0.8, 0.004 * U, z(0.174)), r: [0.0058 * H, 0.0048 * H, 0.0068 * H], k: 0.003 });
  });
  const crown = t.options.crown;
  // a helmet that rises to a point behind, with a ridge from each brow to it
  if (crown === 'casque') {
    // (in two storeys: a form much flatter than it is high says of its inside that it is deeper than it is, and the mesh leaves blocks out there)
    const fins: [number, number, number][] = [[0.108, 0.03, 0.012], [0.06, 0.044, 0.034], [0.01, 0.046, 0.054 + 0.022 * Q], [-0.036, 0.036, 0.062 + 0.044 * Q], [-0.066, 0.02, 0.056 + 0.044 * Q], [-0.082, 0.007, 0.03 + 0.03 * Q]], top = 0.052;
    f.tube({ part: 'crown', bones: ['Head'], k: 0.016, e: 2, side: [1, 0, 0], keys: fins.map(([z0, w, up]) => ({ p: h(0, 0.03 * U, z0), r: [w * H, Math.min(up, top) * H, 0.05 * H] })) });
    f.tube({ part: 'crown', bones: ['Head'], k: 0.02, e: 2, side: [1, 0, 0], keys: fins.slice(2).map(([z0, w, up]) => { const y = Math.max(0.012, up - top); return { p: h(0, 0.03 * U + y, z0), r: [w * Math.sqrt(Math.max(0.2, 1 - (y / up) ** 2)) * H, Math.min(top, up) * H, 0.05 * H] }; }) });
    f.both(() => f.tube({ part: 'crown', bones: ['Head'], k: 0.009, keys: [{ p: h(0.038, 0.04 * U, 0.1), r: 0.0075 * H }, { p: h(0.047, 0.05 * U, 0.05), r: 0.0088 * H }, { p: h(0.036, 0.066 * U + 0.012 * Q, -0.004), r: 0.0082 * H }, { p: h(0.013, 0.082 * U + 0.036 * Q, -0.052), r: 0.006 * H }] }));
  }
  // a lobe that stands up from the back of the head like a sail
  if (crown === 'lobe') for (const [y, keys] of [[0.044, [[0.056, 0.01, 0.018], [0.02, 0.0135, 0.034], [-0.03, 0.0135, 0.04], [-0.066, 0.011, 0.038], [-0.088, 0.006, 0.026]]], [0.05 + 0.036 * Q, [[0.02, 0.008, 0.016], [-0.012, 0.012, 0.032], [-0.05, 0.0115, 0.038], [-0.08, 0.008, 0.034], [-0.096, 0.005, 0.022]]], [0.05 + 0.07 * Q, [[-0.016, 0.0075, 0.012], [-0.04, 0.0105, 0.026], [-0.066, 0.0095, 0.03], [-0.088, 0.0055, 0.022]]]] as [number, number[][]][])
    f.tube({ part: 'crown', bones: ['Head'], k: 0.018, e: 2, side: [1, 0, 0], keys: keys.map(([z0, w, up]) => ({ p: h(0, y * U, z0), r: [w * H, up * H, 0.02 * H] })) });
  if (t.options.throat === 'beard') f.ball({ part: 'beard', bone: 'Throat', at: h(0, -0.05, 0.012), r: [0.058 * H * lerp(1, W, 0.5), 0.034 * H * W, 0.058 * H], k: 0.02 });
  if (turret(t)) f.ball({ part: 'neck', bone: 'Throat', at: h(0, -0.045, 0.02), r: [0.03 * H, 0.03 * H * W, 0.06 * H], k: 0.022 });
  // thorny ones carry a second head on the nape: a knob with two horns, held out to whoever would bite
  if (t.options.skin === 'thorny') { const q = rep(k).place(rep(k).neckEnd * 0.62), w = rep(k).wide(rep(k).neckEnd * 0.62); f.ball({ part: 'neck', bone: 'Neck1', at: [0, q.p.y + w[1] + 0.012, q.p.z], r: [0.034, 0.03, 0.032], k: 0.018 }); }
  const co = h(0, CORNER[0], CORNER[1]), tip = h(0, -0.026, p.tip + 0.02), half = Math.tan((OPEN / 2) * D) * (tip[2] - co[2]);
  f.mouth({ corner: co, tip: [0, tip[1] - half, tip[2]], open: OPEN, gap: 0.0065, sag: 0.006 * H, k: 0.003 });
  for (const m of (f as unknown as { wedges: { cut: string }[] }).wedges) m.cut = 'gape';
  f.both(() => {
    const a = k.j('LeftUpperArm'), b = k.j('LeftThigh'), l = Math.sqrt(t.body.legs);
    f.ball({ part: 'trunk', at: [a[0] * 0.94, a[1] + 0.006, a[2] - 0.004], r: [0.03 * l, 0.036 * l, 0.048 * l], k: 0.028 });
    f.ball({ part: 'trunk', at: [b[0] * 0.94, b[1], b[2] - 0.012], r: [0.034 * l, 0.04 * l, 0.056 * l], k: 0.03 });
  });
  const l = Math.sqrt(t.body.legs) * (up ? 0.86 : 1), sz = (r: number[][]) => r.map(([a, b]) => [a * l, b * l] as [number, number]), soft = t.options.feet === 'round' ? 1.12 : 1;
  limb(k, 'arm', { r: sz([[0.029, 0.029], [0.0205, 0.0205], [0.0225 * soft, 0.021 * soft], [0.0135 * soft, 0.0145 * soft]]), palm: [(up ? 0.017 : 0.0185) * t.body.feet, 0.0105], toes: feet.arm, pad: t.options.feet === 'pads' ? 1.95 : undefined });
  limb(k, 'leg', { r: sz([[0.0385, 0.036], [0.0265, 0.0265], [0.0275 * soft, 0.0255 * soft], [0.0155 * soft, 0.0165 * soft]]), palm: [(up ? 0.018 : 0.0205) * t.body.feet, 0.011], toes: feet.leg, pad: t.options.feet === 'pads' ? 1.95 : undefined, web: t.options.tail === 'paddle' ? 0.6 : undefined });
}

const fr = (v: number): number => v - Math.floor(v), tri = (v: number): number => 1 - 2 * Math.abs(fr(v) * 2 - 1);
const tail = (s: ReptileSkel, v: number): number => smoothstep(s.tailAt - 0.05, s.tailAt + 0.06, v);
/** What is on it, by where a scale has its middle (so that a border runs along the scales): `v` behind the head, `r` round from the back. */
function pattern(p: Spot, c: Record<string, RGB>, t: Traits, s: ReptileSkel, v: number, r: number, id: number): void {
  const T = tail(s, v), low = 1 - smoothstep(62, 104, r) * (1 - T), n = noise(v, r * 0.003, 2, 0.05, t.seed);
  switch (t.pattern) {
    case 'banded': {
      const bar = tri(v / lerp(0.118, 0.098, T) + 0.2 * (n - 0.5) - 0.0016 * r * (1 - T)) - lerp(0.32, 0.06, T);
      p.mix(c.dark, 0.78 * edge(bar, 0, 0.12) * low * (id > 0.12 ? 1 : 0.3));
      break;
    }
    case 'spotted': {
      const q = cells(v, r * 0.0021, 1, 0.043, t.seed, 0.7), d = q.d;
      p.mix(c.dark, 0.55 * edge(0.44 - d, 0, 0.06) * low).mix(c.second, edge(0.3 - d, 0, 0.05) * low);
      break;
    }
    case 'dotted': {
      const q = cells(v, r * 0.0021, 1, 0.04, t.seed, 0.8);
      p.mix(c.dark, 0.9 * edge(0.16 + 0.2 * q.id - q.d, 0, 0.05));
      break;
    }
    case 'striped': p.mix(c.second, 0.9 * edge(8 - Math.abs(r - 50), 0, 3)).mix(c.dark, 0.7 * edge(10 - Math.abs(r - 66), 0, 3)); break;
    case 'leaf': {
      // broken bars, and a pale stripe along each side with blots on it, as light through leaves
      const bar = tri(v / 0.088 + 0.35 * (n - 0.5) + 0.0012 * r) - 0.18;
      p.mix(c.dark, 0.62 * edge(bar, 0, 0.14)).mix(c.second, 0.95 * edge(11 + 7 * n - Math.abs(r - 66 - 8 * wob(v)), 0, 3) * (1 - T)).mix(c.second, 0.7 * edge(noise(v, r * 0.003, 6, 0.03, t.seed + 2), 0.68, 0.03) * (1 - T));
      break;
    }
    case 'blotched': {
      const m = noise(v, r * 0.0022, 5, 0.075, t.seed + 3), b = tri(v / 0.17) * 0.12;
      p.mix(c.second, 0.97 * edge(m + b, 0.55, 0.018) * low);
      break;
    }
    case 'saddled': {
      // broad dark saddles with a pale line down the middle of the back
      const bar = tri(v / 0.13 + 0.16 * (n - 0.5)) - 0.05 + 0.35 * smoothstep(80, 20, r) * 0.5;
      p.mix(c.second, 0.92 * edge(bar, 0.05, 0.05) * low).mix(c.dark, 0.6 * edge(0.09 - Math.abs(bar - 0.05), 0, 0.04) * low).mix(c.light, 0.7 * edge(5 - r, 0, 2) * (1 - T));
      break;
    }
    default: if (id > 0.82) p.mix(c.dark, 0.2 * low);
  }
}
const wob = (v: number): number => Math.sin(v * 41);
/** A scale's own look: a pen line round it and no two of one tone. */
const scale = (p: Spot, c: Record<string, RGB>, gap: number, id: number, line = 0.5, w = 0.12): Spot => p.tone(0.92 + 0.15 * id).mix(c.ink, line * (1 - edge(gap, w, w * 0.7))).mix([1, 0.99, 0.9], 0.09 * edge(gap, 0.42, 0.2));
/** Moist skin: a mottling, and small wet lights on what looks up. */
const moist = (p: Spot, c: Record<string, RGB>): void => { p.tone(0.94 + 0.14 * noise(p.x, p.y, p.z, 0.03, 4)); const q = cells(p.x, p.y, p.z, 0.02, 9, 0.7); p.mix([1, 1, 1], 0.5 * edge(0.13 * q.id + 0.02 - q.d, 0, 0.03) * smoothstep(0.35, 0.8, p.ny)); void c; };
function skinOf(p: Spot, c: Record<string, RGB>, t: Traits, a: number, b: number, side: number, line = 1): { id: number; gap: number; dx: number; dy: number; size: number } {
  const kind = t.options.skin;
  // (moist skin has no scales for a pattern to run along)
  if (kind === 'smooth') return { id: 0.5, gap: 1, dx: 0, dy: 0, size: 1 };
  const size = kind === 'beaded' ? 0.0205 : kind === 'thorny' ? 0.03 : kind === 'glossy' ? 0.034 : 0.0195, q = cells(a, b, side, size, 5, kind === 'beaded' ? 0.35 : kind === 'glossy' ? 0.25 : 0.5);
  void p; void c; void line;
  return { id: q.id, gap: q.d2 - q.d, dx: q.x * size, dy: q.y * size, size };
}
function finish(p: Spot, c: Record<string, RGB>, t: Traits, e: { id: number; gap: number }, line = 0.5): void {
  if (t.options.skin === 'smooth') return moist(p, c);
  if (t.options.skin === 'thorny') { scale(p, c, e.gap, e.id, line * 0.9, 0.1); p.mix(c.light, 0.35 * edge(e.gap, 0.62, 0.1)); return; }
  scale(p, c, e.gap, e.id, t.options.skin === 'glossy' ? line * 0.7 : line, t.options.skin === 'beaded' ? 0.2 : 0.12);
}
function paint(p: Spot, c0: Record<string, RGB>, t: Traits): void {
  const s = painted(ID, t, skeleton), hj = s.j('Head'), H = headOf(t), x = Math.abs(p.x), c = c0;
  if (p.on === 'spine') { const w = whereabouts(p, s), out = clamp((w.far / Math.max(0.01, s.wide(w.s)[1]) - 1) * 1.6, 0, 1); p.set(c.crest).mix(c.dark, 0.35 * (1 - out)).mix(c.light, 0.5 * edge(out, 0.75, 0.2)); return; }
  if (p.on === 'sail') { const w = whereabouts(p, s), ray = tri(w.s / 0.032); p.set(c.crest).mix(c.dark, 0.55 * edge(ray, 0.62, 0.16)).mix(c.second, 0.35 * edge(noise(w.s, w.far, 1, 0.03, 3), 0.6, 0.06)); return; }
  if (p.on === 'dewlap') { const q = cells(p.y, p.z, 1, 0.017, 7, 0.5); p.set(c.crest).mix(c.second, 0.6 * edge(noise(p.y, p.z, 2, 0.05, 5), 0.52, 0.08)); scale(p, c, q.d2 - q.d, q.id, 0.4, 0.12); return; }
  if (p.on === 'frill') return frillPaint(p, c, t, s);
  if (p.on === 'frillBack') { const e = cells(p.x, p.y, p.z, 0.02, 5, 0.5); p.set(c.coat).mix(c.shade, 0.4).mix(c.crest, 0.35 * smoothstep(0.12, 0.3, hj[2] - p.z)).mix(c.dark, 0.35 * edge(tri(Math.hypot(p.x, p.y - hj[1]) / 0.07), 0.5, 0.2)); scale(p, c, e.d2 - e.d, e.id, 0.3); return; }
  const W = whereabouts(p, s), r = Math.abs(W.round);
  if (p.on === 'turret') {
    // rings round the hole, and bars that run out from it
    const e = s.j('LeftEye'), v = [x - e[0], p.y - e[1], p.z - e[2]], l = Math.hypot(v[0], v[1], v[2]), out = Math.acos(clamp((v[0] * GAZE[0] + v[1] * GAZE[1] + v[2] * GAZE[2]) / (l * Math.hypot(...GAZE)), -1, 1)) / D;
    p.set(c.coat).mix(c.light, 0.75 * edge(46 - out, 0, 8)).mix(c.dark, 0.55 * edge(tri(Math.atan2(p.y - e[1], p.z - e[2]) / (Math.PI / 4)), 0.4, 0.2) * smoothstep(40, 60, out)).tone(1 - 0.16 * edge(tri(out / 17), 0.6, 0.2));
    return;
  }
  if (/^(arm|leg|toe|web|pad)/.test(p.part) && p.on === '') {
    const e = skinOf(p, c, t, p.x, p.y, p.z), under = p.part === 'leg' || p.part === 'arm' ? smoothstep(-0.1, -0.5, p.nx * Math.sign(p.x)) * smoothstep(0.35, -0.2, p.ny) : 0;
    p.set(c.coat).mix(c.shade, 0.45 * edge(p.ny + 0.3 * (e.id - 0.5), 0.35, 0.2)).mix(c.belly, 0.8 * edge(under + smoothstep(-0.2, -0.75, p.ny), 0.5, 0.2));
    if (t.pattern === 'banded') p.mix(c.dark, 0.68 * edge(tri(p.y / 0.06 + p.z * 4 + 0.7 * noise(p.x, p.y, p.z, 0.05, 4)), 0.4, 0.14) * (1 - under));
    else if (t.pattern !== 'striped') pattern(p, c, t, s, 0.6 + p.z + p.y, 40, e.id);
    if (p.part === 'pad') p.mix(c.light, 0.5);
    finish(p, c, t, e, 0.42);
    return;
  }
  const front = p.z - hj[2];
  if (p.on === 'lid' || front > -0.004 || /^(jaw|brow|nose|crown|beard|cheek)/.test(p.part)) return face(p, c, t, x / H, (p.y - hj[1]) / H, front / H, W.s, r);
  const w = s.wide(W.s), T = tail(s, W.s), belly = 118 - 14 * T;
  const arc = r * D * (w[0] + w[1]) * 0.5, e = skinOf(p, c, t, W.s, arc, W.round > 0 ? 0.4 : 0.9), v = W.s + e.dx, rr = r + e.dy / ((w[0] + w[1]) * 0.5 * D);
  p.set(c.coat).mix(c.shade, 0.6 * smoothstep(70, 30, rr)).mix(c.light, 0.6 * edge(rr, 84, 10)).mix(c.belly, edge(rr, belly, 4));
  pattern(p, c, t, s, v, rr, e.id);
  if (t.options.skin === 'smooth') { p.tone(1 - 0.22 * edge(tri(W.s / 0.046), 0.78, 0.12) * smoothstep(40, 62, r) * smoothstep(125, 100, r) * (1 - T)); if (t.pattern === 'dotted') { const q = cells(W.s, arc, 7, 0.032, 11, 0.8); p.mix(c.dark, 0.85 * edge(0.2 + 0.16 * q.id - q.d, 0, 0.05) * edge(rr, belly, 6)); } }
  if (rr > belly && t.options.skin !== 'smooth') {
    // the belly's tiles, row behind row
    const a = W.s / 0.024, b = W.a / 0.024 + 0.5 * (Math.floor(a) % 2), g = Math.min(Math.min(fr(a), 1 - fr(a)), Math.min(fr(b), 1 - fr(b))) * 2;
    scale(p, c, g, hash(Math.floor(a) * 5 + Math.floor(b) * 31), 0.26, 0.14);
    return;
  }
  if (t.options.skin === 'beaded') {
    // here and there a yellow bead, and the loose skin of the neck lies in folds
    const n = noise(W.s, arc, 3, 0.09, t.seed + 1), fold = tri(W.s / 0.036 + 0.35 * Math.sin(r * D * 2.2) + 0.3 * n);
    if (e.id + 0.5 * n > 1.02) p.mix(c.second, 0.75);
    p.mix(c.ink, 0.6 * edge(fold, 0.86, 0.08) * smoothstep(s.neckEnd * 1.5, s.neckEnd * 0.9, W.s) * smoothstep(30, 60, r));
    p.mix(c.dark, 0.35 * edge(noise(W.s, arc, 8, 0.13, t.seed + 6), 0.55, 0.05));
  }
  if (t.options.tail === 'paddle') p.mix(c.second, 0.75 * edge(13 - Math.abs(r - 88), 0, 4) * T * smoothstep(s.long, s.long - 0.12, W.s));
  finish(p, c, t, e, 0.52);
}
/** The head, by places of it in its own size: how far out, how high, how far ahead of its joint. */
function face(p: Spot, c: Record<string, RGB>, t: Traits, x: number, y: number, z: number, s: number, r: number): void {
  const S = t.body.snout, zz = z < 0.09 ? z : 0.09 + (z - 0.09) / S, lip = lipAt(t, z), low = p.part === 'jaw' || p.part === 'beard' || y < lip, E = EYE(t), smooth = t.options.skin === 'smooth';
  if (p.cut === 'gape') {
    const deep = wide(p.ny > 0 ? skull(t).low : skull(t).top, z).w - x;
    p.set(c.mouth).mix(c.throat, smoothstep(0.075, 0.03, zz)).tone(1 - 0.3 * (1 - edge(Math.abs(deep - 0.012), 0.002, 0.0015)));
    if (deep > 0.014) p.tone(1 - 0.14 * edge(tri(zz / 0.022), 0.6, 0.2));
    return;
  }
  const q = cells(p.x, p.y, p.z, smooth ? 0.03 : 0.0165, 8, 0.55), gap = q.d2 - q.d, id = q.id, top = smoothstep(0.1, 0.6, p.ny);
  p.set(c.coat).mix(c.shade, 0.5 * top);
  if (low) p.set(c.light).mix(c.belly, edge(-p.ny, 0.2 + 0.3 * (id - 0.5), 0.12));
  else if (!smooth) p.mix(c.light, 0.5 * edge(0.012 - (y - lip), 0, 0.006));
  if (p.part === 'beard') p.set(c.belly).mix(c.dark, 0.75);
  if (p.part === 'crown') p.mix(c.crest, 0.45 * edge(noise(p.x, p.y, p.z, 0.04, 5), 0.45, 0.1));
  // through the eye: a dark stripe, or bars that run out from it
  const dx = Math.hypot(y - E[1], z - E[2]), out = x > 0.02 ? 1 : 0;
  if (t.pattern === 'striped' || t.pattern === 'saddled') p.mix(c.dark, 0.8 * edge(0.0095 - Math.abs(y - E[1] * 0.9 + 0.16 * (E[2] - z) * (z < E[2] ? 1 : 0)), 0, 0.003) * out * (low ? 0 : 1));
  if (t.pattern === 'leaf' || t.pattern === 'banded') p.mix(c.dark, 0.5 * edge(tri(Math.atan2(y - E[1], z - E[2]) / (Math.PI / 3)), 0.5, 0.14) * out * (dx < 0.085 ? 1 : 0) * (low ? 0.6 : 1));
  if (t.pattern === 'spotted' || t.pattern === 'blotched' || t.pattern === 'dotted') pattern(p, c, t, painted(ID, t, skeleton), low ? 3 + s : -z * headOf(t), r * (low ? 1 : 0.55), id);
  if (p.on === 'lid') { p.set(c.coat).mix(c.light, 0.3).tone(1 - 0.22 * edge(tri(p.z / 0.009), 0.5, 0.3)); return; }
  if (smooth) return moist(p, c);
  scale(p, c, gap, id, low ? 0.3 : 0.42, 0.11);
  if (t.options.skin === 'thorny') p.mix(c.light, 0.3 * edge(gap, 0.6, 0.1));
  // a row of big scales along each lip
  const l = Math.abs(y - lip);
  if (l < 0.0125 && zz > 0.02 && x > 0.004) p.tone(1 - 0.32 * edge(tri(zz / 0.0165 + (low ? 0.5 : 0)), 0.72, 0.14) - 0.3 * (1 - edge(Math.abs(l - 0.0118), 0.0013, 0.0012)));
  // the drum of the ear; and under it, on one with a dewlap, the great pale plate
  const ear = Math.hypot((y + 0.002) * 1.0, z - 0.004);
  if (out && !turret(t) && t.options.crown !== 'casque') p.mix(c.dark, 0.75 * edge(0.0125 - ear, 0, 0.002)).mix(c.shade, 0.5 * edge(0.0085 - ear, 0, 0.002));
  if (out && t.options.throat === 'dewlap') { const d = Math.hypot(y + 0.037, z - 0.018); p.mix(c.ink, 0.8 * edge(0.0205 - d, 0, 0.0016)).mix(c.belly, edge(0.018 - d, 0, 0.0014)); if (d < 0.018) p.tone(1 - 0.12 * smoothstep(0.004, 0.017, d)); }
}
function frillPaint(p: Spot, c: Record<string, RGB>, t: Traits, s: ReptileSkel): void {
  const h = s.j('Head'), H = headOf(t), a = Math.atan2(p.x, p.y - h[1]) / D, d = Math.hypot(p.x, p.y - h[1]) / (H * 0.24 * t.body.throat * Math.cos(LEANT * D) + 0.055 * H), rib = Math.min(...RAYS.map((r) => Math.abs(Math.abs(a) - r)));
  const q = cells(p.x, p.y, p.z, 0.024, 6, 0.6);
  p.set(c.crest).mix(c.second, 0.75 * edge(d + 0.12 * (noise(p.x, p.y, p.z, 0.04, 3) - 0.5), 0.52, 0.1)).mix(c.dark, 0.7 * edge(d, 0.9, 0.05)).mix(c.dark, 0.5 * edge(2.4 - rib, 0, 1.2) * smoothstep(0.2, 0.5, d)).mix(c.light, 0.55 * edge(0.2 + 0.1 * q.id - q.d, 0, 0.05) * smoothstep(0.35, 0.6, d));
}

// ---- eyes, claws, spines and all the rest --------------------------------------------------------------------------------------------------------
const mixed = (a: Skin, b: Skin, v: number): Skin => { const o = a.slice(); for (let i = 0; i < o.length; i++) o[i] = lerp(a[i], b[i], v); return o; };
/** A thin sheet with both its sides: `n` along and `m` up it, `at(u, v)` a place, `thick` of it, `skin` by the same. */
function web(k: Kit, on: string | [string, string], n: number, m: number, at: (u: number, v: number) => Vector3, thick: number, skin: (u: number, v: number) => Skin): void {
  const g = Array.from({ length: m + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => at(i / n, j / m))), sk = Array.from({ length: m + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => skin(i / n, j / m))), N = new Vector3(), a = new Vector3(), b = new Vector3();
  for (const side of [1, -1]) k.coat(typeof on === 'string' ? on : on[side > 0 ? 0 : 1], (sink) => {
      const P = new Float32Array((m + 1) * (n + 1) * 3), G = new Float32Array(P.length);
      for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { a.copy(g[j][Math.min(n, i + 1)]).sub(g[j][Math.max(0, i - 1)]); b.copy(g[Math.min(m, j + 1)][i]).sub(g[Math.max(0, j - 1)][i]); N.crossVectors(a, b).normalize().multiplyScalar(side); const o = (j * (n + 1) + i) * 3, q = g[j][i], w = thick * (j === m ? 0.12 : 0.5); P.set([q.x + N.x * w, q.y + N.y * w, q.z + N.z * w], o); G.set([N.x, N.y, N.z], o); }
      addGrid(sink, m + 1, n + 1, P, (j, i) => sk[j][i], { hint: G });
  });
}
function parts(k: Kit): void {
  const t = k.traits, s = rep(k), H = headOf(t), h = k.local('Head', H), jw = opened(H, k), P = skull(t), z = zOf(t), feet = TOES(t), E = EYE(t), { spines: Q, throat: W } = t.body, R = eyeR(t) * H, D3 = (x: number, y: number, zz: number) => new Vector3(x, y, zz);
  if (turret(t)) {
    // the eye looks out of a hole in a cone of skin that turns with it
    const RR = 0.0315 * H * t.body.eyes, dir = GAZE;
    k.eye({ at: h(...E), r: RR * 0.72, dir, iris: 0.72, pupil: 0.52, shape: 'round', lid: -24, rim: 0.12, glint: 0.3 });
    k.sides((g, side) => k.coat('turret', (sink) => {
      const c = v3(h(E[0] * g, E[1], E[2])), d = D3(dir[0] * g, dir[1], dir[2]).normalize(), x = D3(0, 1, 0).cross(d).normalize(), y = new Vector3().crossVectors(d, x), rows = 14, cols = k.n(32), N = new Float32Array((rows + 1) * cols * 3), G = new Float32Array(N.length), sk = k.on(side + 'Eye'), v = new Vector3();
      for (let i = 0; i <= rows; i++) for (let j = 0; j < cols; j++) { const a = lerp(23, 118, Math.max(0, (i - 1) / (rows - 1))) * D, q = (j / cols) * TAU, l = i === 0 ? 0.86 : 1 + 0.17 * Math.exp(-(((a / D - 34) / 17) ** 2)); v.copy(d).multiplyScalar(Math.cos(a) * l).addScaledVector(x, Math.sin(a) * Math.cos(q) * (i === 0 ? 0.92 : 1)).addScaledVector(y, Math.sin(a) * Math.sin(q) * (i === 0 ? 0.92 : 1)); const o = (i * cols + j) * 3; N.set([c.x + v.x * RR, c.y + v.y * RR, c.z + v.z * RR], o); G.set([v.x, v.y, v.z], o); }
      addGrid(sink, rows + 1, cols, N, () => sk, { closed: true, hint: G });
    }));
  } else if (t.options.eyes === 'bare') k.eye({ at: h(...E), r: R, dir: [1, 0.22, 0.5], iris: 1, pupil: 0.42, shape: 'slit', lid: -34, rim: 0.16, glint: 0.28 });
  else k.eye({ at: h(...E), r: R, dir: [1, 0.12, 0.42], iris: 0.82, pupil: 0.5, shape: 'round', lid: lerp(22, 6, clamp((t.body.eyes - 1) / 0.4, 0, 1)), slant: t.options.skin === 'smooth' ? 0 : 7, rim: 0.2 });
  // places
  { const q = P.top[P.top.length - 1], n = k.flesh.hit(h(0, q.y, q.z - 0.02), [0, -0.1, 1]) ?? v3(h(0, q.y, q.z)); k.anchor('nose', { bone: 'Head', at: n, up: [0, 0.3, 1] }); k.anchor('mouth', { bone: 'Jaw', at: jw(0, -0.026, z(0.14)), r: wide(P.low, z(0.14)).w * H }); const cr = t.options.crown, b = h(0, 0, cr === 'casque' ? 0.084 : cr === 'lobe' ? 0.07 : 0.022), top = k.flesh.hit(b, [0, 1, 0]) ?? v3(b); k.anchor('hat', { bone: 'Head', at: top, up: [0, 1, cr === 'casque' ? 0.3 : cr === 'lobe' ? 0.25 : -0.1], r: (cr === 'none' ? 0.064 : cr === 'casque' ? 0.046 : 0.052) * H * lerp(1, t.body.jaw, 0.7) }); }
  // the tongue, as it lies in the mouth: flat, forked, or a club on a spring
  {
    const kind = t.options.tongue, l0 = 0.035, l1 = z(0.135), pt = (f: number, x = 0, up = 0) => v3(jw(x, -0.021 + up, lerp(l0, l1, f))), sk = (p: Vector3) => { const v = (p.z - pt(0).z) / (pt(1).z - pt(0).z); return v < 0.75 ? mixed(k.on('Tongue'), k.on('TongueMid'), smoothstep(0.3, 0.7, v)) : mixed(k.on('TongueMid'), k.on('TongueTip'), smoothstep(0.82, 1, v)); };
    if (kind === 'club') { sweep(k.sink('tongue'), Array.from({ length: 13 }, (_, i) => pt(i / 12)), (f) => 0.0088 * H * lerp(1.1, 0.8, f), sk, { cols: 8, caps: true }); k.bead('tongue', pt(1, 0, 0.0), [0.0135 * H, 0.0125 * H, 0.0155 * H], k.on('TongueTip'), { rows: 8, cols: 12, warp: (p) => { if (p.z > 0.5) p.z = 0.5 + (0.5 - p.z) * 0.6; } }); }
    else if (kind === 'forked') { sweep(k.sink('tongue'), Array.from({ length: 11 }, (_, i) => pt(i / 10)), (f) => [0.0045 * H, 0.0105 * H * lerp(1, 0.62, f)], sk, { cols: 8, caps: true, up: D3(0, 1, 0) }); for (const x of [1, -1]) k.spike('tongue', [pt(0.97, x * 0.003), pt(1.16, x * 0.0105, 0.001), pt(1.36, x * 0.021, 0.004)], 0.0052 * H, k.on('TongueTip'), { cols: 6, steps: 5 }); }
    else sweep(k.sink('tongue'), Array.from({ length: 13 }, (_, i) => pt(i / 12 * 1.12)), (f) => [0.0058 * H * lerp(1, 0.7, f), 0.027 * H * t.body.jaw * Math.sqrt(Math.max(0.02, 1 - Math.pow(f, 4))) * lerp(0.8, 1, f)], sk, { cols: 10, caps: true, up: D3(0, 1, 0) });
  }
  if (t.options.feet === 'claws') { clawed(k, 'arm', feet.arm, 0.015 * t.body.feet, 0.005 * t.body.feet); clawed(k, 'leg', feet.leg, 0.017 * t.body.feet, 0.0054 * t.body.feet); }
  if (t.options.feet === 'pincer') for (const [w, bone] of [['arm', 'Paw'], ['leg', 'Toe']] as const) feet[w].forEach((q, i) => { const n = (i === 0) === (w === 'arm') ? 3 : 2, a = v3(k.j('Left' + bone)), [, e] = toeLine([a.x, a.y, a.z], q), d = v3(e).sub(a).setY(0).normalize(), x = D3(d.z, 0, -d.x); for (let j = 0; j < n; j++) { const c = v3(e).addScaledVector(x, (j - (n - 1) / 2) * q.r * 0.85).addScaledVector(d, q.r * 0.35 - Math.abs(j - (n - 1) / 2) * q.r * 0.25); k.claws(bone, [[c.x, q.r * 0.8, c.z]], 0.0145 * t.body.feet, 0.0048 * t.body.feet, { ahead: [d.x, 0.05, d.z], drop: 0.5 }); } });
  comb(k);
  if (t.options.throat === 'dewlap') {
    // a fold of skin from the chin to the chest, with teeth along its front
    const hz = k.j('Head')[2], raw: Vector3[] = [];
    for (const v of [0.15, 0.125, 0.1, 0.075, 0.05]) raw.push(v3(jw(0, -0.036 - wide(P.low, z(v)).dn + 0.005, z(v))));
    for (const f of [0.12, 0.35, 0.6, 0.86]) { const q = s.place(s.neckEnd * f), w = q.u.clone().negate(); raw.push((k.flesh.hit(q.p, w, 0.4, true) ?? q.p.clone().addScaledVector(w, 0.05)).addScaledVector(w, -0.007)); }
    // (smoothed, so that it hangs from one sweep and not from a jaw and a neck)
    for (let n = 0; n < 2; n++) for (let i = 1; i < raw.length - 1; i++) raw[i].multiplyScalar(0.5).addScaledVector(raw[i - 1], 0.25).addScaledVector(raw[i + 1], 0.25);
    const way = curve(raw), tp = (u: number): Vector3 => (way(clamp(u, 0, 1)) as Vector3).clone(), deep = (u: number) => 0.1 * W * H * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(clamp(u, 0, 1), 0.72))), 0.75), at = (u: number, v: number) => { const q = tp(u), d = deep(u); return q.add(D3(0, -d * v, d * v * 0.25 * (1 - u) - 0.012 * v)); };
    const jaw = k.on('Jaw'), throat = k.on('Throat'), root = (p: Vector3): Skin => { const j = smoothstep(0.015, 0.05, (p.z - hz) / H); return j >= 1 ? jaw : mixed(k.trunkAt(p), jaw, j); };
    web(k, 'dewlap', 40, 10, at, 0.0065, (u, v) => mixed(root(tp(u)), throat, Math.pow(v, 0.8) * smoothstep(0, 0.1, u) * (1 - 0.75 * smoothstep(0.6, 1, u))));
    if (Q > 0.2) for (let i = 0; i < 9; i++) { const u = 0.045 + i * 0.05, q = at(u, 1), n = at(u + 0.03, 1).sub(at(u - 0.03, 1)).normalize(), d = D3(0, n.z, -n.y); if (d.y > 0) d.negate(); const l = Q * (0.7 + 0.5 * Math.sin(Math.PI * (i + 1) / 10)); k.coat('spine', (sink) => sweep(sink, [q.clone().addScaledVector(d, -0.006), q.clone().addScaledVector(d, 0.014 * l).add(D3(0, 0, 0.003)), q.clone().addScaledVector(d, 0.028 * l).add(D3(0, -0.003, 0))], (f) => [0.0042 * (1 - f * 0.9), 0.0075 * (1 - f * 0.9)], mixed(root(tp(u)), throat, smoothstep(0, 0.12, u)), { cols: 6, caps: true })); }
  }
  if (t.options.throat === 'frill') frill(k);
  if (k.skel.has('Shed')) {
    const e = s.tailAt + (s.long - s.tailAt) * SHED, n = 44, at = (f: number) => s.place(lerp(e, s.long, f)), a = k.on('Shed'), b = k.on('ShedTip');
    k.coat('shed', (sink) => sweep(sink, Array.from({ length: n + 1 }, (_, i) => at(i / n).p.clone()), (f) => { const w = s.wide(lerp(e, s.long, f)); return [(w[1] + w[2]) * 0.46, w[0] * 0.92]; }, (p) => mixed(a, b, smoothstep(0.62, 0.92, clamp((at(0).p.z - p.z) / (at(0).p.z - at(1).p.z), 0, 1))), { cols: 18, caps: true, up: D3(0, 1, 0) }));
  }
  yields(k, 'spine', 'sail');
}
/** A frill on four ribs a side, leant back as it is modelled: it folds along the neck and opens to a wheel. */
function frill(k: Kit): void {
  const t = k.traits, H = headOf(t), h = k.j('Head'), len = 0.24 * t.body.throat * H, c = Math.cos(LEANT * D), n = Math.sin(LEANT * D), n0 = 26, all = [...RAYS, ...[...RAYS].reverse().map((r) => 360 - r)], head = k.on('Head'), bone = (i: number) => k.on((i < 4 ? 'Left' : 'Right') + FRILL[i < 4 ? i : 7 - i]);
  const at = (u: number, v: number): Vector3 => {
    const a = lerp(n0, 360 - n0, u), i = clamp(all.findIndex((r) => r >= a), 0, 8), lo = all[Math.max(0, (i || 8) - 1)] ?? n0, hi = all[i] ?? 360 - n0, m = i > 0 && a <= all[7] && a >= all[0] ? (a - lo) / (hi - lo) : 0, scallop = 1 - 0.17 * Math.sin(Math.PI * m) - (a < all[0] ? 0.5 * (1 - (a - n0) / (all[0] - n0)) : a > all[7] ? 0.5 * ((a - all[7]) / (360 - n0 - all[7])) : 0), l = len * v * scallop * (1 + 0.12 * Math.cos((a - 180) * D));
    return new Vector3(Math.sin(a * D) * (0.054 * H + l * c), h[1] + Math.cos(a * D) * (0.049 * H + l * c), h[2] - 0.012 * H - l * n - 0.004 * v * Math.cos(m * TAU));
  };
  web(k, ['frill', 'frillBack'], 72, 8, at, 0.005, (u, v) => { const a = lerp(n0, 360 - n0, u); let i = all.findIndex((r) => r >= a); if (i < 0) i = 8; const A = bone(clamp(i - 1, 0, 7)), B = bone(clamp(i, 0, 7)), m = i > 0 && i < 8 ? (a - all[i - 1]) / (all[i] - all[i - 1]) : 0; return mixed(head, mixed(A, B, smoothstep(0, 1, m)), smoothstep(0, 0.22, v)); });
  // the ribs stand out in it
  all.forEach((a, i) => k.coat('frillBack', (sink) => sweep(sink, Array.from({ length: 9 }, (_, j) => at((a - n0) / (360 - 2 * n0), j / 8)), (f) => 0.0052 * (1.1 - f * 0.7), bone(i), { cols: 6, caps: true })));
}
/** Whatever stands up out of its back: a comb of long spines, a sail, rows of thorns. */
function comb(k: Kit): void {
  const t = k.traits, s = rep(k), H = headOf(t), h = k.local('Head', H), { spines: Q } = t.body, G = t.body.girth;
  if (t.options.crest === 'comb') {
    // longest on the nape, then shorter and shorter far down the tail
    const a = 0.004, b = s.tailAt + (s.long - s.tailAt) * 0.45, n = Math.round((b - a) / 0.0205);
    k.coat('spine', (sink) => { for (let i = 0; i < n; i++) { const f = i / (n - 1), v = lerp(a, b, f), high = 0.088 * Q * (0.42 + 0.58 * Math.exp(-(((f - 0.13) / 0.16) ** 2))) * (1 - 0.72 * f) * (0.88 + 0.24 * hash(i * 3.3)), q = skinAt(k, v, 0); blade(k, sink, q, 0.024, 0.0062, high, { lean: 1.1, sunk: 0.006 }); } });
  }
  if (t.options.crest === 'sail') {
    const newt = t.options.tail === 'paddle', piece = (a: number, b: number, high: (f: number) => number) => {
      const n = Math.max(12, Math.round((b - a) / 0.011)), base = Array.from({ length: n + 1 }, (_, i) => skinAt(k, lerp(a, b, i / n), 0)), sk = base.map((q) => k.trunkAt(q.p)), p = (u: number) => { const f = u * n, i = Math.min(n - 1, Math.floor(f)); return base[i].p.clone().lerp(base[i + 1].p, f - i).addScaledVector(base[i].n, -0.006); };
      web(k, 'sail', n, 5, (u, v) => { const i = Math.round(u * n), w = high(u) * (newt ? 0.72 + 0.28 * Math.abs(Math.sin((lerp(a, b, u) / 0.05) * Math.PI)) : 0.9 + 0.1 * Math.cos((lerp(a, b, u) / 0.032) * TAU)); return p(u).addScaledVector(base[i].n, v * w * Q).addScaledVector(base[i].d, -v * w * 0.25 * Q); }, 0.0055, (u) => sk[Math.round(u * n)]);
    };
    if (newt) { piece(0.01, s.tailAt - 0.02, (f) => 0.076 * Math.pow(Math.sin(Math.PI * Math.min(1, f * 0.92 + 0.06)), 0.7)); piece(s.tailAt, s.long - 0.01, (f) => 0.036 * Math.pow(Math.sin(Math.PI * Math.min(1, f * 0.95 + 0.05)), 0.6)); }
    else { piece(s.neckEnd * 0.55, s.tailAt - 0.02, (f) => 0.082 * Math.pow(Math.sin(Math.PI * Math.min(1, f * 0.94 + 0.03)), 0.75)); piece(s.tailAt + 0.02, s.tailAt + (s.long - s.tailAt) * 0.55, (f) => 0.066 * Math.pow(Math.sin(Math.PI * Math.min(1, f * 0.95 + 0.03)), 0.7)); }
  }
  if (t.options.crest === 'saw') {
    const n = Math.round((s.tailAt + 0.1) / 0.0155);
    k.coat('spine', (sink) => { for (let i = 0; i < n; i++) blade(k, sink, skinAt(k, lerp(-0.002, s.tailAt + 0.1, i / n), 0), 0.014, 0.004, 0.0165 * Q * (1 - 0.5 * (i / n)), { lean: 0.6, sunk: 0.004 }); });
  }
  const thorn = (sink: Parameters<typeof blade>[1], q: { p: Vector3; n: Vector3; d: Vector3 }, len: number, r: number, back = 0.35, skin?: Skin) => { const w = q.n.clone().addScaledVector(q.d, -back).normalize(), a = q.p.clone().addScaledVector(q.n, -r * 0.6); sweep(sink, [a, a.clone().addScaledVector(w, len * 0.35 + r * 0.6), a.clone().addScaledVector(w, len * 0.75 + r * 0.6).addScaledVector(q.d, -len * 0.06), a.clone().addScaledVector(w, len + r * 0.6).addScaledVector(q.d, -len * 0.14)], (f) => r * [1.25, 0.72, 0.36, 0.06][Math.min(3, Math.round(f * 3))], skin ?? k.skinAt(q.p), { cols: 6, caps: true }); };
  if (t.options.crest === 'fringe') k.coat('spine', (sink) => {
    // a bearded one: thorns along each side in two rows, in a ring round the back of the head, and under the chin
    for (const g of [1, -1]) {
      const a = s.neckEnd * 0.7, b = s.tailAt + 0.05, n = Math.round((b - a) / 0.017);
      for (let i = 0; i < n; i++) { const v = lerp(a, b, i / n); thorn(sink, skinAt(k, v, g * (86 + 5 * (i % 2))), 0.027 * Q * (1 - 0.45 * (i / n)), 0.0052, 0.6); if (i % 2) thorn(sink, skinAt(k, v, g * 68), 0.0135 * Q, 0.0042, 0.6); if (i % 3 === 0) thorn(sink, skinAt(k, v, g * 30), 0.009 * Q, 0.004, 0.5); }
      for (let i = 0; i < 6; i++) { const e = lerp(18, 118, i / 5), dir = new Vector3(Math.sin(e * D) * g, Math.cos(e * D), -0.25), c = v3(h(0, 0, -0.012)), p = k.flesh.hit(c, dir) ?? c; thorn(sink, { p, n: dir.clone().normalize(), d: new Vector3(0, 0, 1) }, 0.029 * Q * H, 0.0058 * H, 0.55, k.on('Head')); }
      if (t.options.throat === 'beard') for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) { const e = 98 + i * 14 + row * 9, zz = 0.012 + row * 0.022, c = v3(h(0, -0.03, zz)), dir = new Vector3(Math.sin(e * D) * g, Math.cos(e * D), -0.1), p = k.flesh.hit(c, dir) ?? c; thorn(sink, { p, n: dir.normalize(), d: new Vector3(0, 0, 1) }, 0.026 * t.body.throat * H * (1 - 0.15 * row), 0.0052 * H, 0.7, k.on('Throat')); }
    }
  });
  if (t.options.crest === 'thorns') k.coat('spine', (sink) => {
    const b = s.long - 0.03;
    for (const [r, len, step, off] of [[22, 0.03, 0.05, 0], [50, 0.042, 0.052, 0.5], [82, 0.036, 0.05, 0.1], [104, 0.018, 0.046, 0.6]]) for (let v = s.neckEnd * 0.9 + off * step; v < b; v += step) for (const g of [1, -1]) { const f = smoothstep(s.tailAt - 0.05, s.tailAt + 0.1, v), w = s.wide(v), e = clamp((w[0] + w[1]) / 0.18, 0.3, 1.1); if (r === 104 && f > 0.4) continue; thorn(sink, skinAt(k, v, g * r), len * Q * lerp(1, 0.75, f) * lerp(0.6, 1, e), 0.0125 * lerp(0.65, 1, e), 0.25); }
    // the horns over its eyes, the thorns behind, those on the knob, and on the legs
    k.sides((g, side) => {
      const E = EYE(t), hd = k.on('Head');
      sweep(sink, [h((E[0] - 0.012) * g, E[1] + 0.012, E[2] - 0.004), h((E[0] - 0.002) * g, E[1] + 0.036, E[2] - 0.002), h((E[0] + 0.012) * g, E[1] + 0.062 * Q, E[2] + 0.006)].map(v3), (f) => 0.0135 * H * (1 - f * 0.93), hd, { cols: 7, caps: true });
      for (const [x, y, zz, l] of [[0.055, 0.02, 0.02, 0.026], [0.064, -0.012, 0.006, 0.03], [0.034, 0.044, 0.016, 0.02], [0.03, 0.02, 0.135, 0.012]]) { const c = v3(h(0, 0, zz)), dir = v3(h(x * g, y, zz)).sub(c).normalize(), p = k.flesh.hit(c, dir) ?? c; thorn(sink, { p, n: dir, d: new Vector3(0, 0, 1) }, l * Q * H, 0.0085 * H, 0.4, hd); }
      const q = s.place(s.neckEnd * 0.62), w = s.wide(s.neckEnd * 0.62), kn = new Vector3(0.012 * g, q.p.y + w[1] + 0.028, q.p.z), up = new Vector3(0.55 * g, 0.85, -0.1).normalize();
      thorn(sink, { p: kn, n: up, d: new Vector3(0, 0, 1) }, 0.042 * Q, 0.0125, 0.2, k.on('Neck1'));
      for (const [a, b2, fs] of [['UpperArm', 'Forearm', [0.35, 0.8]], ['Forearm', 'Hand', [0.35]], ['Thigh', 'Shin', [0.35, 0.8]], ['Shin', 'Foot', [0.35]]] as [string, string, number[]][]) for (const f of fs) { const c = v3(k.j(side + a)).lerp(v3(k.j(side + b2)), f), dir = new Vector3(0.35 * g, 1, 0.1).normalize(), p = k.flesh.hit(c, dir) ?? c; thorn(sink, { p, n: dir, d: new Vector3(0, 0, 1) }, 0.026 * Q, 0.0085, 0.2, k.on(side + a)); }
    });
  });
}

const GAITS_OWN: Record<string, Partial<Gait>> = {
  walk: { time: 1.35, stride: 2.2, down: 0.66, beats: { HL: 0, FR: 0.06, HR: 0.5, FL: 0.56 }, lift: [0.34, 0.3], flex: [20, 10], curl: 26, tip: 6, carry: 0.03, bob: { much: 0.03, times: 2, at: 0.15 }, sway: 0.05, roll: 2, bend: 0, nod: { much: 1, times: 2, at: 0.1 } },
  trot: { time: 0.85, stride: 2.7, down: 0.54, beats: { HL: 0, FR: 0.03, HR: 0.5, FL: 0.53 }, lift: [0.4, 0.34], flex: [24, 12], curl: 32, tip: 7, carry: 0.16, bob: { much: 0.05, times: 2, at: 0.3 }, sway: 0.03, roll: 2, bend: 0, nod: { much: 1.5, times: 2, at: 0.1 } },
  gallop: { time: 0.56, stride: 3.6, down: 0.42, beats: { HL: 0, FR: 0.02, HR: 0.5, FL: 0.52 }, lift: [0.46, 0.4], flex: [30, 14], curl: 38, tip: 7, carry: 0.1, bob: { much: 0.07, times: 2, at: 0.4 }, pitch: { much: 0, at: 0 }, arch: { much: 0, at: 0 }, sway: 0.04, roll: 3, bend: 0, nod: { much: 1.5, times: 2, at: 0.1 } },
  canter: { time: 0.6, stride: 3.4, down: 0.32, beats: { HL: 0, HR: 0.06, FL: 0.46, FR: 0.53 }, lift: [0.6, 0.5], ahead: [0.05, 0.15], flex: [30, 14], curl: 40, tip: 8, carry: 0.2, bob: { much: 0.18, times: 1, at: 0.36 }, pitch: { much: 7, at: 0.16 }, arch: { much: 20, at: 0.92 }, roll: 1, bend: 0, nod: { much: 3, times: 1, at: 0.6 } },
  slink: { time: 0.9, stride: 2.3, down: 0.56, beats: { HL: 0, FR: 0.06, HR: 0.5, FL: 0.56 }, lift: [0.24, 0.2], flex: [18, 10], curl: 20, tip: 6, carry: -0.14, bob: { much: 0.01, times: 2, at: 0.15 }, sway: 0.05, roll: 2, bend: 0, nod: { much: 0, times: 2, at: 0 } },
  stalk: { time: 2.4, stride: 1.5, down: 0.75, beats: { HL: 0, FR: 0.12, HR: 0.5, FL: 0.62 }, lift: [0.24, 0.2], flex: [14, 8], curl: 16, tip: 5, carry: -0.16, bob: { much: 0, times: 2, at: 0 }, sway: 0.05, roll: 2, bend: 0, nod: { much: 0, times: 2, at: 0 } },
};
/** The same gaits for a breed with other legs: `time` as many times as long, `stride` as many times as far; a small animal takes many steps, and on the shortest legs they would be a blur. */
const paced = (q: Record<string, [time: number, stride: number]>): Record<string, Partial<Gait>> => Object.fromEntries(Object.entries(q).map(([n, [t, d]]) => [n, { time: GAITS_OWN[n].time! * t, stride: GAITS_OWN[n].stride! * d }]));
// ---- what only a lizard moves: tongue, throat, frill, eyes that go each its own way -----------------------------------------------------------------
interface Say {
  /** The tongue out by so many times its own length, and turned at its root: to its left, up; `curl` bends it up along its length, `big` makes all of it bigger. */
  tongue: number; left: number; lift: number; curl: number; big: number;
  /** The throat: 1 as it hangs, more when it is shown. */
  throat: number;
  /** The frill, 0 laid back to 1 open. */
  frill: number;
  /** Each eye by itself, [to the front, up], degrees; `null`: they wander. */
  eyes: { L: [number, number]; R: [number, number] } | null;
  /** The tail left behind, 0 to 1; how much of the new one has grown; how it wriggles, degrees. */
  shed: number; grown: number; wriggle: number;
  /** Nothing to lie on: water, or a wall. */
  wet: boolean;
}
const SAID = new WeakMap<APose, Say>();
const say = (p: APose): Say => { let s = SAID.get(p); if (!s) SAID.set(p, (s = { tongue: 0, left: 0, lift: 0, curl: 0, big: 1, throat: 1, frill: 0, eyes: null, shed: 0, grown: 1, wriggle: 0, wet: false })); return s; };
/** From one place to the next in a jerk, and there it stays: `n` looks in a round. */
const dart = (u: number, n: number, seed: number, quick = 0.12): number => { const q = (u - Math.floor(u)) * n, i = Math.floor(q), at = (j: number) => hash(((j + n) % n) * 7.31 + seed) * 2 - 1; return lerp(at(i - 1), at(i), smoothstep(0, quick * n * 0.5, q - i)); };
const _t = new Vector3(), _q = new Quaternion(), ID0 = new Quaternion();
/** A tail that is curled up keeps its curl, whatever a straight one would do, and is held up where the belly lies on the ground. */
const before = (p: APose): void => { say(p).wet = p.through; if (!(p.skel as ReptileSkel).notes.curled) return; for (const b of p.skel.roles.tail) { const q = p.turns.get(b); if (q) q.copy(ID0.identity().slerp(q, 0.3)); } if (p.lie > 0 && !p.through) for (const b of p.skel.roles.tail.slice(0, 3)) p.turn(b, 27 * p.lie * (Math.abs(p.roll) > 90 ? -1 : 1)); };
function after(p: APose, _t0: number, u: number, a: ClipContext): void {
  const s = p.skel as ReptileSkel, w = say(p), H = s.notes.H;
  // the tongue
  { const o = 1 + w.tongue; p.scales.set('Tongue', [w.big > 1 ? 1 : 1, w.big, w.big * o]); p.scales.set('TongueTip', [1, 1, 1 / o]); p.turn('Tongue', -w.lift, w.left, 0).turn('TongueMid', -w.curl * 0.55, 0, 0).turn('TongueTip', -w.curl * 0.45, 0, 0); }
  // the frill
  if (a.options.throat === 'frill') RAYS.forEach((r, i) => { const deg = lerp([-29, -27, -23, -14][i], 47, w.frill) * D; for (const g of [1, -1]) p.turns.set((g > 0 ? 'Left' : 'Right') + FRILL[i], new Quaternion().setFromAxisAngle(_t.set(Math.cos(r * D), -Math.sin(r * D) * g, 0), deg)); });
  // the throat: no lower than the ground
  if (a.options.throat === 'dewlap' || a.options.throat === 'beard' || w.throat !== 1) {
    let y = w.throat;
    if (a.options.throat === 'dewlap' && !w.wet) { const at = reach(p, a.L, ['Loin', 'Hips', 'Fore', 'Chest', ...s.roles.neck, 'Head']).get('Head')!, low = p.lie > 0 ? lerp(0, at.p.y - 0.1 * H, p.lie) : 0, room = at.p.y - 0.062 * H - 0.012 - low; y = clamp(y, 0.05, Math.max(0.1, room / (0.115 * a.body.throat * H))); }
    p.scales.set('Throat', a.options.throat === 'dewlap' ? [1, y, lerp(1, y, 0.3)] : [lerp(1, y, 0.6), y, lerp(1, y, 0.4)]);
  }
  // the eyes
  if (a.options.eyes === 'turret') for (const [g, side] of [[1, 'Left'], [-1, 'Right']] as const) {
    const e = w.eyes?.[g > 0 ? 'L' : 'R'] ?? [6 + 34 * dart(u + (g > 0 ? 0 : 0.37), 5, g > 0 ? 3 : 11), 26 * dart(u + (g > 0 ? 0.1 : 0.52), 5, g > 0 ? 5 : 17)];
    p.turns.set(side + 'Eye', _q.identity().clone()); p.turns.delete(side + 'Lid');
    // (to the front is to the right for the left eye)
    p.turn(side + 'Eye', -e[1] * 0.45, -e[0] * g, e[1] * g);
    p.turn(side + 'Lid', -e[1] * 0.45, -e[0] * g, e[1] * g);
  }
  if (a.options.eyes === 'bare') p.shut = 0;
  // the tail it can do without
  if (s.has('Shed')) {
    const k = w.shed;
    p.scales.set('Shed', k > 0 ? [k * 0.92, k * 0.92, k * 0.8] : [1e-4, 1e-4, 1e-4]);
    if (k > 0) p.turn('Shed', 0, w.wriggle, 0).turn('ShedTip', 0, (w.wriggle > 60 ? 80 - w.wriggle : -w.wriggle) * 1.5, 0);
    if (w.grown < 1) { const t = s.roles.tail, i = brk(s), g = Math.max(0.02, w.grown); if (t[i]) p.scales.set(t[i], [g, g, g]); }
  }
}
const dress = (all: Record<string, AnimalClip | null>): Record<string, AnimalClip | null> => dressed(all, after, before);

const CLIPS: Record<string, AnimalClip | null> = {
  Call: clip('Hiss', 'voice', 2.2, false, (p, t, _u, a) => {
    ease(p, a);
    const k = hold(t, 0.1, 0.5, 1.6, 2.1), g = hold(t, 0.45, 0.6, 1.5, 1.75);
    p.y += 0.16 * k;
    p.up += 4 * k;
    p.spine({ arch: 6 * k });
    p.neck({ up: 10 * k }).head({ up: 6 * k, tilt: 4 * k });
    p.jaw(24 * g + 1.2 * g * Math.sin(t * 70));
    p.breathe(t * 0.9, 1 + 1.4 * k);
    say(p).throat = 1 + 0.35 * k;
    say(p).frill = 0.55 * k;
    say(p).tongue = 0.1 * g;
    p.tail({ wave: 5 * k, at: t * 0.8, turns: 0.6 });
  }, { marks: { call: 0.55 } }),
  Eat: clip('Snap something up and chew', 'eat', 3.4, true, (p, t, _u, a) => {
    ease(p, a);
    const down = 1 - ramp(t, 0.95, 1.4) + ramp(t, 2.8, 3.35), chew = hold(t, 1.2, 1.35, 2.5, 2.7), up = hold(t, 1, 1.5, 2.6, 3.1);
    if (down > 0) p.muzzle = { k: Math.min(1, down), y: 0.03, pitch: -(a.manner.graze ?? 26) };
    p.neck({ up: 9 * up }).head({ up: 9 * up, tilt: 9 * hold(t, 0.2, 0.4, 0.8, 1) + 5 * chew * wave(t * 1.4) });
    p.jaw(20 * hold(t, 0.35, 0.52, 0.6, 0.72) + 9 * chew * (0.5 + 0.5 * wave(t * 3.2)));
    say(p).tongue = 0.55 * hold(t, 0.42, 0.54, 0.58, 0.68);
    p.blink(0.8 * hold(t, 2.4, 2.5, 2.7, 2.9));
    p.tail({ wave: 3, at: t / 3.4 * 2, turns: 0.6 });
  }, { marks: { bite: 0.64, swallow: 2.5 } }),
  TongueFlick: clip('Taste the air', 'tricks', 3, true, (p, t, u, a) => {
    ease(p, a);
    const f = (at: number) => hold(t, at, at + 0.08, at + 0.34, at + 0.44), k = f(0.5) + f(1.05) + f(2.1);
    p.neck({ up: 5, left: 12 * wave(u) }).head({ left: 9 * wave(u - 0.03), up: -2 + 3 * k });
    p.jaw(11 * k);
    Object.assign(say(p), { tongue: 0.95 * k, lift: k * (-7 + 9 * wave(t * 5.5)), left: 6 * k * wave(t * 2.3) });
    p.breathe(u * 2);
    bow(p, 6 * wave(u + 0.1), 16 * wave(u - 0.1));
    p.blink(blinks(t, 1.7, 2.8));
  }),
  PushUps: clip('Push-ups', 'tricks', 2.8, true, (p, t, u, a) => {
    ease(p, a);
    const q = hold(t, 0, 0.25, 2.3, 2.8), k = q * (0.5 - 0.5 * Math.cos(TAU * t * 1.4286)) ;
    p.up += -4 * q + 15 * k;
    p.y += -0.14 * q + 0.24 * k;
    p.shift('F', { out: 0.14 * (1 - k) * q });
    p.neck({ up: 5 * k }).level(0.7);
    p.head({ tilt: 4 * wave(u) });
    say(p).throat = 1 + 0.25 * k;
    p.tail({ up: -3 * k, wave: 3, at: u * 2 });
    p.blink(0.35 * q);
  }),
  Headbob: clip('Nod to a rival', 'tricks', 3, true, (p, t, u, a) => {
    ease(p, a);
    const k = hold(t, 0.1, 0.5, 2.3, 2.8), b = hold(t, 0.5, 0.7, 2, 2.3) * wave((t - 0.5) * 2.4) * (1 - 0.35 * smoothstep(1.2, 2.2, t));
    p.y += 0.14 * k + 0.05 * b;
    p.up += 5 * k + 3 * b;
    p.spine({ arch: 7 * k });
    p.neck({ up: 7 * k + 11 * b }).head({ up: -3 * k + 9 * b });
    Object.assign(say(p), { throat: 1 + 0.4 * k, frill: 0.35 * k });
    p.breathe(u * 2);
    bow(p, 10 * k, 30 * k);
    p.blink(0.25 * k);
  }),
  Bask: clip('Bask', 'tricks', 8, true, (p, t, u, a) => {
    ease(p, a);
    flop(p, a, 1, 0);
    p.neck({ up: 12 }).head({ up: 9, left: 7 * wave(u) });
    p.breathe(u * 2, 1.5);
    bow(p, 12, 44 + 5 * wave(u));
    p.shift('HR', { ahead: -0.5, out: 0.1 }).shift('FL', { out: 0.12 });
    // one hand off the hot stone, and then the other
    for (const [id, at] of [['FL', 1.4], ['FR', 4.6]] as const) { const k = hold(t, at, at + 0.4, at + 1.6, at + 2); p.shift(id, { up: 0.42 * k, out: 0.12 * k }); p.leg(id, { flat: 1 - 0.8 * k, curl: -16 * k }); }
    p.blink(0.35 + 0.65 * hold(t, 2.6, 3.2, 4.2, 4.5) + 0.3 * wave(u * 3) * 0.3);
  }),
  Dig: clip('Dig', 'tricks', 1.2, true, (p, t, u, a) => {
    ease(p, a);
    p.up += -8;
    p.y += 0.02;
    p.neck({ up: -4 + 2 * wave(u * 2), left: 8 * wave(u) }).head({ up: -9, left: 6 * wave(u + 0.1) });
    p.turn('Chest', 0, 7 * wave(u), 5 * wave(u)).turn('Fore', 0, 5 * wave(u));
    for (const [id, o] of [['FL', 0], ['FR', 0.5]] as const) { const q = fr(u + o), pull = smoothstep(0, 0.55, q) * (1 - smoothstep(0.62, 1, q)), up = q > 0.55 ? Math.sin(Math.PI * (q - 0.55) / 0.45) : 0; p.shift(id, { ahead: 0.42 - 0.85 * pull, up: 0.34 * up, out: -0.16 + 0.1 * pull }); p.leg(id, { curl: 40 * up, tip: 12 * pull }); }
    p.shift('H', { ahead: 0.06, out: 0.06 });
    p.tail({ up: 3, wave: 8, at: u, turns: 0.6 });
    p.blink(0.45);
    void t;
  }),
  ClimbWall: clip('Climb a wall', 'move', 1.3, true, (p, _t, u, a) => {
    ease(p, a);
    climb(p, u, a);
  }),
  DropTail: clip('Leave its tail behind', 'tricks', 5.2, false, (p, t, _u, a) => {
    ease(p, a);
    const w = hold(t, 0.1, 0.4, 0.75, 0.95), off = t > 0.82 && t < 4.1 ? 1 : 0, look = hold(t, 1, 1.35, 3.2, 3.7), s = say(p);
    p.z += -0.1 * w;
    p.x += 0.012 * w * wave(t * 13);
    p.turn('Hips', 0, 6 * w * wave(t * 6.5));
    p.tail({ sweep: 22 * w * wave(t * 6.5) });
    bow(p, 26 * look, 0);
    p.neck({ left: 34 * look, up: 9 * look }).head({ left: 26 * look, up: -3 * look, tilt: 9 * hold(t, 1.8, 2, 2.7, 3) });
    p.jaw(9 * hold(t, 1, 1.15, 1.4, 1.7));
    s.shed = off * (1 - smoothstep(3.6, 4.1, t));
    // (it lies across its way, or nobody would see that it is off)
    s.wriggle = 34 * wave(t * 3.1) * Math.exp(-0.7 * Math.max(0, t - 0.82)) + 80 * smoothstep(0.82, 1.15, t);
    s.grown = t < 0.82 ? 1 : keys(t, [[0.82, 0.02], [3.85, 0.02], [4.55, 1.12], [4.8, 0.96], [5.1, 1]]);
    p.tail({ wave: 9 * hold(t, 4.2, 4.6, 4.8, 5.2), at: t * 2, turns: 0.6 });
    p.blink(hold(t, 2, 2.05, 2.15, 2.25));
  }, { marks: { drop: 0.82, grow: 3.7 } }),
};
/** Flat on something upright: the legs go with the body and the feet reach along it, diagonal ones together. */
function climb(p: APose, u: number, a: ClipContext): void {
  const s = p.skel as ReptileSkel, w = s.winds.walk, long = s.notes.curled ? 0.42 : (s.long - s.tailAt);
  p.through = true;
  p.up += 86;
  p.y += (long + 0.36) / a.L + 0.04 * wave(u * 2);
  wind(p, u, { ...w, girdle: w.girdle * 0.9, tail: (w.tail ?? 20) * 0.8 });
  p.neck({ up: 6 }).head({ up: 8 });
  for (const [id, o] of [['HL', 0], ['FR', 0.04], ['HR', 0.5], ['FL', 0.54]] as const) {
    const l = s.legs.find((q) => q.id === id)!, b = s.at[s.index[l.toe]], q = fr(u + o), step = q < 0.62 ? 0.5 - q / 0.62 : smoothstep(0.62, 1, q) - 0.5, off = q < 0.62 ? 0 : Math.sin(Math.PI * (q - 0.62) / 0.38);
    place(p, a, id, [Math.abs(b.x) * (1 + 0.1 * off), b.y + 0.24 * a.L * off, b.z + 0.62 * a.L * step], 1, { flat: 0 });
  }
}
/** Up and away on its hind legs, the arms hanging, the tail held out behind to weigh against it. */
const twoLegs = (label: string, more: (p: APose, u: number, a: ClipContext) => void): AnimalClip => clip(label, 'move', 'gallop', true, (p, _t, u, a) => {
  ease(p, a, 1);
  stride(p, a.gaits.gallop, u, { much: 0.94 });
  const s = wave(u), w = (p.skel as ReptileSkel).winds.run;
  rear(p, a, 44);
  p.y += 0.12;
  wind(p, u, { girdle: 10, mid: 4, tail: (w.tail ?? 40) * 0.6, turns: 0.6, head: 0 });
  p.tail({ up: 34, curl: 12 });
  p.neck({ up: -10 }).level(0.92);
  p.shift('H', { out: 0.12 });
  for (const [id, g] of [['FL', 1], ['FR', -1]] as const) p.leg(id, { free: 1, joints: [-34 + 16 * s * g, 26 - 12 * s * g, 20, -20], splay: 10 });
  p.jaw(11);
  more(p, u, a);
});
const BASILISK = dress({
  RunOnTwo: { ...twoLegs('Run over the water', (p, u) => { p.y += 0.05 * Math.abs(wave(u)); p.leg('H', { curl: 20 }); }), kind: 'move' },
});
const CHAMELEON = dress({
  // two steps forward and one back, like a leaf the wind has got hold of
  Walk: clip('Walk like a leaf', 'move', 'walk', true, (p, _t, u, a) => {
    ease(p, a);
    const v = u - 0.032 * Math.sin(TAU * u * 6);
    stride(p, a.gaits.walk, v);
    p.z += 0.055 * Math.sin(TAU * u * 6);
    p.up += 1.6 * Math.sin(TAU * u * 6 + 1);
    wind(p, v, (p.skel as ReptileSkel).winds.walk);
    p.level(0.8);
  }),
  TongueShot: clip('Shoot out its tongue', 'tricks', 3.6, false, (p, t, _u, a) => {
    ease(p, a);
    const aim = hold(t, 0.1, 0.9, 1.5, 2.1), out = keys(t, [[1.28, 0], [1.4, 1], [1.47, 0.97], [1.85, 0]]), chew = hold(t, 1.95, 2.1, 3, 3.3), s = say(p);
    p.z += -0.22 * aim + 0.3 * hold(t, 1.2, 1.32, 1.45, 1.9);
    p.up += -3 * aim;
    p.neck({ up: 5 * aim - 3 * out }).head({ up: 2 * aim + 5 * chew * wave(t * 0.8) });
    p.jaw(13 * hold(t, 0.8, 1.2, 1.24, 1.3) + 25 * hold(t, 1.2, 1.32, 1.8, 1.96) + 9 * chew * (0.5 + 0.5 * wave(t * 2.6)));
    s.tongue = 0.35 * hold(t, 0.9, 1.22, 1.26, 1.36) + 8.4 * out;
    s.lift = 13 * out;
    const k = hold(t, 0.3, 0.6, 1.9, 2.3), roam = (g: number): [number, number] => [lerp(6 + 30 * dart(t / 3.6 + g, 5, 3), 44, k), lerp(20 * dart(t / 3.6 + g, 5, 5), -4, k)];
    s.eyes = { L: roam(0), R: roam(0.4) };
    p.blink(0.7 * hold(t, 1.3, 1.36, 1.45, 1.6) + 0.5 * chew);
  }, { marks: { shoot: 1.3, hit: 1.4 } }),
  LookTwoWays: clip('Look two ways at once', 'tricks', 6, true, (p, t, u, a) => {
    ease(p, a);
    const L: [number, number] = [keys(t, [[0, 0], [0.4, 42], [1.4, 42], [1.6, -30], [2.9, -30], [3.1, 10], [4.4, 38], [5.4, 38], [5.8, 0]]), keys(t, [[0, 0], [0.4, 22], [1.4, 22], [1.6, 5], [2.9, 5], [3.1, -24], [4.4, 0], [5.8, 0]])], R: [number, number] = [keys(t, [[0, 0], [0.7, -34], [1.9, -34], [2.1, 40], [3.4, 40], [3.6, -10], [4.4, 38], [5.4, 38], [5.8, 0]]), keys(t, [[0, 0], [0.7, 26], [1.9, 26], [2.1, -16], [3.4, -16], [3.6, 24], [4.4, 0], [5.8, 0]])];
    say(p).eyes = { L, R };
    p.breathe(u * 2);
    p.head({ tilt: 7 * hold(t, 4.3, 4.6, 5.2, 5.6) });
    p.roll += 1.5 * wave(u);
  }),
  Sway: clip('Be a leaf', 'tricks', 3, true, (p, t, u, a) => {
    ease(p, a);
    const s = wave(u) + 0.3 * wave(u * 3 + 0.2);
    p.x += 0.16 * s;
    p.roll -= 9 * s;
    p.z += 0.05 * wave(u * 2);
    p.neck({ tilt: 5 * s }).head({ tilt: 5 * s });
    p.leg('FR', { up: 0.5 + 0.05 * s, ahead: 0.42 + 0.08 * wave(u * 2), flat: 0.3, curl: 20 });
    p.y += 0.06;
    p.blink(0.3);
    void t;
  }),
  ShowColours: clip('Show its colours', 'tricks', 4, true, (p, t, u, a) => {
    ease(p, a);
    const k = hold(t, 0.2, 0.9, 3.1, 3.8);
    p.y += 0.2 * k;
    p.roll += 10 * k;
    const n = 1 - 0.08 * k, d = 1 + 0.1 * k;
    p.scales.set('Body', [n, d, 1]).set('Loin', [1 / n, 1 / d, 1]).set('Fore', [n, d, 1]).set('Chest', [1 / n, 1 / d, 1]);
    bow(p, 22 * k, 0);
    p.neck({ left: 10 * k, up: 6 * k }).head({ left: 8 * k, up: 4 * k + 3 * k * wave(u * 6) });
    say(p).throat = 1 + 0.9 * k;
    p.jaw(10 * k);
    p.breathe(u * 3);
  }),
  Canter: null, Jump: null,
});
const GECKO = dress({
  Call: clip('Say its own name', 'voice', 1.9, false, (p, t, _u, a) => {
    ease(p, a);
    const b = (at: number) => hold(t, at, at + 0.06, at + 0.14, at + 0.24), n = b(0.25) + b(0.62) * 1.2 + b(1.1) + b(1.45) * 0.8, k = hold(t, 0.05, 0.25, 1.5, 1.85);
    p.neck({ up: 12 * k + 3 * n }).head({ up: 9 * k + 5 * n });
    p.y += 0.12 * k;
    p.jaw(18 * n);
    say(p).throat = 1 + 0.5 * n;
    p.tail({ wave: 7 * k, at: t * 1.2 });
  }, { marks: { call: 0.3 } }),
  LickEye: clip('Lick its eye clean', 'tricks', 2.4, false, (p, t, _u, a) => {
    ease(p, a);
    const k = hold(t, 0.3, 0.62, 1.5, 1.85), s = say(p), sw = hold(t, 0.5, 0.7, 1.4, 1.6) * wave(t * 1.9);
    p.neck({ up: 6 * k }).head({ tilt: -9 * k, up: 5 * k, left: 6 * k });
    p.jaw(17 * k);
    Object.assign(s, { big: 1 + 1.25 * k, left: 46 * k, lift: 4 * k, curl: (128 + 16 * sw) * k });
  }, { marks: { lick: 0.8 } }),
});
const FRILLED = dress({
  OpenFrill: clip('Open its frill', 'tricks', 3, false, (p, t, u, a) => {
    ease(p, a);
    const k = keys(t, [[0.3, 0], [0.52, 1.1], [0.7, 0.97], [0.85, 1], [2.3, 1], [2.85, 0]]), s = say(p);
    p.up += 13 * k;
    p.y += 0.12 * k;
    p.z += 0.1 * k;
    p.neck({ up: 6 * k, left: 7 * k * wave(t * 0.7) }).head({ up: 3 * k });
    p.jaw(44 * k);
    s.frill = k + 0.025 * wave(t * 6) * k;
    s.tongue = 0.12 * k;
    p.breathe(u * 2, 1.4);
    p.tail({ wave: 10 * k, at: t * 0.9, turns: 0.6 });
  }, { marks: { open: 0.5 } }),
  Threaten: clip('Threaten with its frill', 'fight', 2.8, true, (p, t, u, a) => {
    ease(p, a);
    p.up += 12;
    p.y += 0.14;
    p.neck({ up: 6, left: 6 * wave(u) }).head({ up: 3, left: 4 * wave(u + 0.05), tilt: 5 * wave(u + 0.2) });
    p.jaw(42 + 3 * wave(t * 5));
    say(p).frill = 1 + 0.03 * wave(t * 5);
    bow(p, 8 * wave(u + 0.2), 36 * wave(u));
    p.breathe(u * 3, 1.6);
  }),
  RunOnTwo: twoLegs('Run away on two legs', (p, u) => { say(p).frill = 0.12 + 0.04 * wave(u * 2); }),
});
const BEARDED = dress({
  ArmWave: clip('Wave with one hand', 'tricks', 3.2, true, (p, t, u, a) => {
    ease(p, a);
    const k = hold(t, 0.15, 0.6, 2.5, 3), g = TAU * t * 1.05;
    p.x -= 0.1 * k;
    p.roll -= 3 * k;
    p.y += 0.06 * k;
    p.shift('FL', { up: k * (0.95 + 0.32 * Math.sin(g)), ahead: k * (0.5 + 0.28 * Math.cos(g)), out: 0.1 * k });
    p.leg('FL', { flat: 1 - 0.9 * k, curl: -10 * k + 24 * k * Math.sin(g + 1) });
    p.neck({ left: 10 * k, up: 5 * k }).head({ left: 8 * k, tilt: 8 * k });
    p.breathe(u * 2);
    p.blink(blinks(t, 1.2, 2.8));
    p.tail({ wave: 3, at: u });
  }),
  PuffBeard: clip('Puff out its beard', 'feel', 3.2, true, (p, t, u, a) => {
    ease(p, a);
    const k = hold(t, 0.2, 0.7, 2.4, 3);
    p.y += 0.12 * k;
    p.up += 7 * k;
    p.neck({ up: 7 * k }).head({ up: 9 * k + 5 * k * wave(t * 1.6) });
    p.jaw(26 * hold(t, 0.5, 0.8, 2, 2.5));
    say(p).throat = 1 + 0.5 * k;
    p.breathe(u * 2, 1.6);
    p.tail({ up: 6 * k, curl: 16 * k });
  }),
});
const KOMODO = dress({
  TailLash: clip('Lash out with its tail', 'fight', 1.4, false, (p, t, _u, a) => {
    ease(p, a);
    const w = hold(t, 0, 0.38, 0.42, 0.6), s = hold(t, 0.42, 0.62, 0.74, 1.3), tail = p.skel.roles.tail, bend = keys(t, [[0, 0], [0.4, 1], [0.66, -1.15], [0.8, -0.95], [1.3, 0]]), late = keys(t, [[0.06, 0], [0.48, 1], [0.74, -1.2], [0.9, -0.9], [1.35, 0]]);
    p.y += 0.1 * (w + s);
    bow(p, 24 * w - 28 * s, 0);
    tail.forEach((b, i) => p.turn(b, 0, -(i / tail.length < 0.4 ? bend : late) * 11));
    p.neck({ left: 16 * w - 16 * s }).head({ left: 10 * w - 12 * s });
    p.jaw(15 * s);
  }, { marks: { hit: 0.64 } }),
  // it goes with its head from side to side and its tongue out and in
  Prowl: clip('Follow its tongue', 'move', 'walk', true, (p, _t, u, a) => {
    ease(p, a, 0.4);
    stride(p, a.gaits.walk, u);
    wind(p, u, (p.skel as ReptileSkel).winds.walk);
    p.neck({ up: -9 }).head({ up: 3 });
    p.level(0.5);
    const k = hold(fr(u * 2), 0.1, 0.2, 0.5, 0.62);
    p.jaw(10 * k);
    Object.assign(say(p), { tongue: 1.05 * k, lift: k * (9 * wave(u * 12) - 7) });
  }),
});
const SKINK = dress({
  ShowTongue: clip('Put out its tongue', 'tricks', 2.8, true, (p, t, u, a) => {
    ease(p, a);
    const k = keys(t, [[0.3, 0], [0.55, 1.08], [0.8, 1], [1.9, 1], [2.3, 0]]);
    p.up += 6 * k;
    p.y += 0.08 * k;
    p.neck({ up: 8 * k }).head({ up: 5 * k, tilt: 7 * wave(u) * k });
    p.jaw(40 * k);
    Object.assign(say(p), { tongue: 1.05 * k, lift: 7 * k, curl: -26 * k + 12 * k * wave(t * 2.2) });
    p.breathe(u * 2, 1.8);
    p.blink(0.2 * k);
  }),
  Canter: null,
});
const DEVIL = dress({
  // it rocks to and fro before every step
  Walk: clip('Walk with a stutter', 'move', 'walk', true, (p, _t, u, a) => {
    ease(p, a);
    const v = u - 0.03 * Math.sin(TAU * u * 4);
    stride(p, a.gaits.walk, v);
    p.z += 0.05 * Math.sin(TAU * u * 4);
    wind(p, v, (p.skel as ReptileSkel).winds.walk);
    p.tail({ up: 12, curl: 16 });
    p.level(0.6);
  }),
  FalseHead: clip('Offer its false head', 'tricks', 3.4, true, (p, t, u, a) => {
    ease(p, a);
    const k = hold(t, 0.2, 0.7, 2.6, 3.2);
    p.y -= 0.12 * k;
    p.up -= 5 * k;
    p.neck({ up: -30 * k }).head({ up: -34 * k, left: 4 * wave(u * 2) * k });
    p.spine({ arch: 12 * k });
    p.shift('F', { out: 0.14 * k });
    p.blink(k);
    p.breathe(u * 3, 1.2);
    p.tail({ up: 8 * k, curl: 24 * k });
  }),
  Canter: null, Jump: null,
});
const NEWT = dress({
  // tail bent up and over, chin up: look what colour I am underneath
  ShowBelly: clip('Show its belly', 'feel', 3.6, true, (p, t, u, a) => {
    ease(p, a);
    const k = hold(t, 0.2, 0.9, 2.8, 3.4);
    p.y += 0.06 * k;
    p.spine({ arch: -26 * k });
    p.neck({ up: 30 * k }).head({ up: 26 * k });
    p.tail({ up: 26 * k, curl: 95 * k, sweep: 14 * k * wave(u) });
    p.shift('*', { out: 0.1 * k });
    p.blink(0.9 * k);
    p.breathe(u * 3);
  }),
  FanTail: clip('Fan with its tail', 'tricks', 2, true, (p, t, u, a) => {
    ease(p, a);
    bow(p, 14, 70);
    p.tail({ sweep: 46, wave: 5 + 2 * wave(u), at: t * 4, turns: 0.9 });
    p.neck({ left: 9 }).head({ left: 9, tilt: 6 * wave(u) });
    p.y += 0.07;
    p.breathe(u);
  }),
  Canter: null, Jump: null,
});

// ---- its own things --------------------------------------------------------------------------------------------------------------------------------
const headed = (k: Kit) => { const t = k.traits, H = headOf(t); return { t, H, h: k.local('Head', H), jw: opened(H, k), z: zOf(t), s: k.on('Head'), P: skull(t) }; };
/** How much further back than on the others the neck begins that a helmet leaves free. */
/** For what is worn at the nape: it goes as the skin there does, half with the head on a neck as short as this, but with no jaw or throat. (With `neckAt` a ring tips over with the neck alone when the chin is laid down, and stands off.) */
const napeOf = (k: Kit, skin: Skin): Skin => { const s = skin.slice(), h = k.skel.index.Head; for (let b = 0; b < k.skel.names.length; b++) if (b !== h && s[b] && k.skel.isUnder(k.skel.names[b], 'Head')) (s[h] += s[b]), (s[b] = 0); return s; };
const napeAt = (k: Kit, p: Vector3): Skin => napeOf(k, k.trunkAt(p));
const nape = (k: Kit): number => (k.traits.options.crown === 'casque' ? 1.45 : 1);
/** A place of a thing that stands in a frame. */
const inside = (m: Matrix4) => (x: number, y: number, z: number): Vector3 => new Vector3(x, y, z).applyMatrix4(m);
/** A box with round edges, `size` across, by its middle. */
const slab = (k: Kit, channel: string, m: Matrix4, size: V3, skin: Skin, round: number): void => ball(k.sink(channel), m, skin, { rows: k.n(12), cols: k.n(20), warp: (p) => { const [x, y, z] = size.map((v) => Math.max(0, v / 2 - round)), c = (v: number, w: number) => clamp(v * w * 4 , -w, w) + v * round; p.set(c(p.x, x), c(p.y, y), c(p.z, z)); } });
const WEAR: WearDef[] = [
  {
    id: 'lizard-lamp', label: "Miner's helmet", slot: 'head', about: 'For the gap behind the wall, where it lives. The lamp frightens the moths, which was not the idea.', for: [ID, 'crocodile'],
    channels: { shell: { kind: 'plastic', color: '#e0a52b' }, rim: { kind: 'rubber', color: '#3a342e' }, strap: { kind: 'leather', color: '#5b3d28' }, metal: { kind: 'metal', color: '#c4c0b4' }, lamp: { kind: 'glow', color: '#fff2b0' } },
    build(k) {
      const r = k.need('hat').r * 0.98, m = k.stand('hat', { up: -r * 0.16, scale: r }), s = k.on('Head'), at = inside(m), dir = (x: number, y: number, z: number) => new Vector3(x, y, z).transformDirection(m);
      // a dome with three ribs along it, and a brim that is longer before and behind
      lathed(k, 'shell', [[0.98, 0.0], [1.22, -0.05], [1.36, -0.05], [1.38, 0.0], [1.3, 0.05], [1.08, 0.12], [1.03, 0.3], [0.96, 0.55], [0.78, 0.82], [0.5, 1.0], [0.22, 1.07], [0.001, 1.09]], m, s, 34, (p) => { const q = Math.hypot(p.x, p.z), o = Math.max(0, q - 1.06); p.z += o * 0.55 * Math.sign(p.z) * (p.z / (q || 1)) ** 2; p.y -= o * 0.35 * (p.z / (q || 1)) ** 2; p.z *= 1.08; });
      for (const x of [0, -0.34, 0.34]) { const n = 13, w = Math.sqrt(1 - x * x); k.cord('shell', Array.from({ length: n }, (_, i) => { const a = lerp(-1.18, 1.18, i / (n - 1)); return at(x * (1 - 0.1 * Math.abs(a)), 0.14 + 0.94 * Math.cos(a) * w * (x ? 0.99 : 1.005), Math.sin(a) * 1.13 * w); }), [r * 0.05, r * 0.07], s, { cols: 6, up: dir(1, 0, 0) }); }
      loop(k, 'rim', m.clone().multiply(new Matrix4().makeTranslation(0, 0.13, 0)), 1.075, 0.045 * r, s, 28, 1.08);
      // the lamp on its bracket, and the flex that runs back to the battery
      const L = m.clone().multiply(new Matrix4().makeTranslation(0, 0.5, 1.02)).multiply(new Matrix4().makeRotationX(74 * D)), l = inside(L);
      slab(k, 'metal', m.clone().multiply(new Matrix4().makeTranslation(0, 0.42, 1.04)).multiply(new Matrix4().makeRotationX(-16 * D)), [0.52, 0.5, 0.09], s, 0.03);
      lathed(k, 'metal', [[0.001, -0.06], [0.2, -0.06], [0.24, 0.04], [0.33, 0.2], [0.42, 0.28], [0.44, 0.36], [0.4, 0.4], [0.35, 0.36]], L, s, 22);
      lathed(k, 'lamp', [[0.36, 0.34], [0.3, 0.4], [0.17, 0.45], [0.001, 0.465]], L, s, 20);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; k.bead('rim', l(Math.cos(a) * 0.42, 0.33, Math.sin(a) * 0.42), 0.045 * r, s, { rows: 5, cols: 7 }); }
      slab(k, 'rim', m.clone().multiply(new Matrix4().makeTranslation(0.0, 0.42, -1.13)).multiply(new Matrix4().makeRotationX(12 * D)), [0.46, 0.44, 0.2], s, 0.05);
      k.cord('rim', [at(0.12, 0.72, 0.94), at(0.3, 0.94, 0.55), at(0.42, 0.98, 0), at(0.34, 0.86, -0.6), at(0.16, 0.62, -1.06)], 0.034 * r, s, { cols: 6 });
      // under the jaw goes nothing: it has to open. The strap goes round behind it.
      const { h } = headed(k), J = k.traits.body.jaw, pts: V3[] = [[0.07 * J, 0.03, 0.0], [0.082 * J, -0.012, -0.012], [0.07 * J, -0.05, -0.026], [0.035, -0.072, -0.03], [0, -0.078, -0.032]], one = (g: number) => pts.map(([x, y, z]) => { const p = v3(h(x * g, y, z)), q = k.flesh.onto(p); return q.p.addScaledVector(q.n, 0.004 * r / 0.07); });
      const a = one(1), b = one(-1).slice(0, -1).reverse(), ear = (g: number) => at(1.05 * g, 0.03, -0.1);
      k.cord('strap', [ear(1), ...a, ...b, ear(-1)], [0.03 * r, 0.075 * r], s, { cols: 7 });
      for (const g of [1, -1]) k.bead('metal', at(1.1 * g, 0.09, -0.1), 0.075 * r, s, { rows: 5, cols: 8 });
    },
  },
  {
    id: 'lizard-monocle', label: 'Monocle', slot: 'face', about: 'It sits as well on a turret as on an eye that keeps still. The other eye disapproves.', for: [ID],
    channels: { gold: { kind: 'metal', color: '#e2b042' }, glass: { kind: 'glass', color: '#dff2f4', opacity: 0.14 }, cord: { kind: 'cloth', color: '#2f2a33' } },
    build(k) {
      const { t, H, h } = headed(k), E = EYE(t), on = turret(t), R0 = on ? 0.0315 * H * t.body.eyes : eyeR(t) * H, d = v3(on ? GAZE : [1, 0.12, t.options.eyes === 'bare' ? 0.5 : 0.42]).normalize(), s = k.on(on ? 'LeftEye' : 'Head'), R = on ? R0 * 0.66 : R0 * 1.12, c = v3(h(...E)).addScaledVector(d, on ? R0 * 1.06 : R0 * 0.95), m = frame(c, d, [0, 1, 0]), at = inside(m);
      loop(k, 'gold', m, R, [R * 0.15, R * 0.12], s, 26);
      loop(k, 'gold', m.clone().multiply(new Matrix4().makeTranslation(0, R * 0.12, 0)), R * 0.93, R * 0.05, s, 24);
      lathed(k, 'glass', [[R * 0.95, 0], [R * 0.7, R * 0.12], [R * 0.36, R * 0.19], [0.001, R * 0.21]], m, s, 22);
      // the gallery that holds it under the brow, and the eye for the ribbon
      for (const a of [62, 118]) k.bead('gold', at(Math.cos(a * D) * R, R * 0.1, Math.sin(a * D) * R), [R * 0.16, R * 0.1, R * 0.13], s, { rows: 5, cols: 8 });
      const low = at(-0.5 * R, 0, -1.02 * R);
      loop(k, 'gold', frame(low, [0, 0.2, 1], [0, 1, 0]), R * 0.16, R * 0.045, s, 10);
      const S = rep(k), end = onSkin(k, S.neckEnd * 0.72, 104, 0.004), mid = k.flesh.onto(h(0.075 * t.body.jaw, -0.055, -0.012)), hd = k.on('Head'), z0 = low.z, z1 = end.p.z;
      k.cord('cord', [low, low.clone().lerp(mid.p, 0.4).add(new Vector3(0.018 * H, -0.024 * H, 0)), mid.p.clone().addScaledVector(mid.n, 0.012 * H), mid.p.clone().lerp(end.p, 0.5).add(new Vector3(0.014 * H, -0.02 * H, 0)), end.p], 0.0042 * H, (p) => { const v = smoothstep(z0, z1, 0) >= 0 ? clamp((z0 - p.z) / (z0 - z1 || 1), 0, 1) : 0; return v < 0.35 ? mixed(s, hd, smoothstep(0, 0.35, v)) : mixed(hd, end.skin, smoothstep(0.45, 1, v)); }, { cols: 6 });
      k.bead('gold', end.p.clone().addScaledVector(end.n, 0.004 * H), [0.013 * H, 0.013 * H, 0.013 * H], end.skin, { rows: 6, cols: 10 });
    },
  },
  {
    id: 'lizard-scarf', label: 'Desert scarf', slot: 'neck', about: 'Against the sand, the sun, and being recognised.', for: [ID, 'crocodile'],
    channels: { cloth: { kind: 'check', color: '#c9573a' }, edge: { kind: 'cloth', color: '#f0e2c0' }, tassel: { kind: 'hair', color: '#f0e2c0' } },
    build(k) {
      const S = rep(k), N = S.neckEnd * nape(k), W = S.thick(S.neckEnd * 0.75), T = W * 0.05;
      // wound twice, each turn lying over the last
      const roll = (s0: number, lift: number, fat: number, ph: number) => {
        const n = k.n(40), q = Array.from({ length: n }, (_, i) => { const a = (i / n) * 360 - 180, s1 = s0 + W * 0.09 * Math.sin((a + ph) * D), e = onSkin(k, s1, a, W * lift + W * 0.02 * Math.sin(a * D * 5 + ph)); return { ...e, skin: napeOf(k, e.skin) }; });
        k.press(q.map((e) => e.p), W * fat * 1.25);
        sweep(k.sink('cloth'), q.map((e) => e.p), (f) => { const w = 1 + 0.12 * Math.sin(f * TAU * 6 + ph); return [W * fat * w, W * fat * 0.62 * w]; }, (_p, f) => q[Math.round(f * n) % n].skin, { closed: true, cols: 9, up: undefined });
        return q;
      };
      roll(N * 0.92, 0.1, 0.24, 0);
      roll(N * 0.6, 0.12, 0.23, 140);
      // the corner in front under the throat, in three folds
      const bib = (u: number, v: number): Edge => { const a = 180 + lerp(-62, 62, u) * (1 - 0.72 * v), s1 = N * 0.8 + v * W * 0.95, e = onSkin(k, s1, a > 180 ? a - 360 : a, W * (0.13 - 0.06 * v) + W * 0.035 * Math.cos((u - 0.5) * TAU * 2.5) * (1 - v * 0.5)); return e; };
      clothOf(k, 'cloth', 16, 8, bib, T * 0.7);
      { const e = [...Array.from({ length: 9 }, (_, i) => bib(0, i / 8)), ...Array.from({ length: 9 }, (_, i) => bib(1, 1 - i / 8))]; belt(k, 'edge', e.map((q) => ({ ...q, p: q.p.clone().addScaledVector(q.n, T * 0.6) })), W * 0.07, T * 0.5); const tip = bib(0.5, 1); for (const a of [-0.35, 0, 0.35]) k.lock(tip.p, new Vector3(a, -0.5, -0.6), { len: W * 0.26, wide: W * 0.045, thick: 0.8, droop: 0.2, belly: 0.7, skin: tip.skin, sink: 'tassel' }); }
      // one end thrown over the shoulder
      const x0 = 34, tail2 = (u: number, v: number): Edge => { const a = x0 + (u - 0.5) * 40 * (1 + 0.25 * v) + 26 * v, s1 = N * 0.72 + v * W * 1.75; return onSkin(k, s1, a, W * (0.16 - 0.1 * smoothstep(0, 0.35, v)) + W * 0.02 * (1 + Math.cos(u * TAU * 2)) + W * 0.02); };
      const g = clothOf(k, 'cloth', 8, 14, tail2, T * 0.8), hem = (v: number) => Array.from({ length: 9 }, (_, i) => { const q = tail2(i / 8, v); return { ...q, p: q.p.clone().addScaledVector(q.n, T * 0.85) }; });
      k.press(g.map((q) => q.p), W * 0.2);
      for (const v of [0.82, 0.93]) belt(k, 'edge', hem(v), W * 0.06, T * 0.25);
      fringe(k, 'tassel', Array.from({ length: 8 }, (_, i) => tail2((i + 0.5) / 8, 1)), (q) => q.d.clone().multiplyScalar(-1).addScaledVector(q.n, 0.05).add(new Vector3(0, -0.25, 0)), W * 0.24, W * 0.035);
    },
  },
  {
    id: 'lizard-cape', label: 'Little cape', slot: 'back', about: 'Nobody has asked what its powers are. It would so like to be asked.', for: [ID, 'crocodile'],
    channels: { cloth: { kind: 'cloth', color: '#b3263a' }, lining: { kind: 'cloth', color: '#f0b93a' }, hem: { kind: 'braid', color: '#f0b93a' }, clasp: { kind: 'metal', color: '#e2b445' }, stone: { kind: 'glow', color: '#4fb6d8' } },
    build(k) {
      const S = rep(k), N = S.neckEnd * nape(k), a = N * 0.6, b = lerp(S.sOf.Loin, S.sOf.Hips, 0.7), W = S.thick(S.sOf.Fore), T = W * 0.035;
      // it falls in folds, deeper towards its lower edge, and stands off behind
      const to = (f: number) => lerp(60, 97, smoothstep(0, 0.5, f)) - 10 * smoothstep(0.8, 1, f), g = rug(k, 'cloth', a, b, to, { off: W * 0.035, thick: T, hem: 'hem', hemR: T * 0.95, cols: 40, fold: (f, e) => W * (0.028 + 0.06 * f) * (0.5 + 0.5 * Math.cos(e * Math.PI * 4.5)) * smoothstep(0.12, 0.6, f) + W * 0.16 * smoothstep(0.72, 1, f) ** 2 });
      // the collar stands up behind the head
      const C = k.n(26), col = (u: number, v: number): Edge => { const e = u * 2 - 1, q = onSkin(k, a + W * 0.06 * (1 - v), e * 74, W * 0.04), foot = onSkin(k, a + W * 0.06, e * 74).skin, w = W * (0.3 - 0.09 * e * e) * v; return { ...q, p: q.p.addScaledVector(q.n, w * 0.9).addScaledVector(q.d, w * 0.25), n: q.d.clone().multiplyScalar(-1).addScaledVector(q.n, 0.3).normalize(), skin: napeOf(k, foot) }; };
      k.press(clothOf(k, 'cloth', C, 5, col, T * 0.8, 'lining').map((q) => q.p), W * 0.22);
      sweep(k.sink('hem'), Array.from({ length: C + 1 }, (_, i) => col(i / C, 1).p), T * 0.8, (_p, f) => col(f, 1).skin, { cols: 6, caps: true });
      // a cord across the throat, and what holds it
      const r = 84, l = line(k, [[a, r], [a + W * 0.05, 130], [a + W * 0.08, 179.5]], W * 0.04, 10), m = line(k, [[a, -r], [a + W * 0.05, -130], [a + W * 0.08, -179.5]], W * 0.04, 10);
      for (const q of [l, m]) k.cord('hem', q.map((e) => e.p), W * 0.028, (p) => napeAt(k, p), { cols: 7 });
      for (const q of [l[0], m[0]]) { k.bead('clasp', q.p.clone().addScaledVector(q.n, W * 0.02), [W * 0.1, W * 0.1, W * 0.1], napeAt(k, q.p), { rows: 7, cols: 12 }); k.bead('stone', q.p.clone().addScaledVector(q.n, W * 0.1), W * 0.05, napeAt(k, q.p), { rows: 6, cols: 9 }); }
      // a star on the back, sewn on
      const on = (f: number, deg: number): Edge => { const R = g.length - 1, Q = g[0].length - 1, i = clamp(f, 0, 1) * R, j = (clamp(deg / to(f), -1, 1) * 0.5 + 0.5) * Q, i0 = Math.min(R - 1, Math.floor(i)), j0 = Math.min(Q - 1, Math.floor(j)), q = g[i0][j0], p = q.p.clone().lerp(g[i0][j0 + 1].p, j - j0).lerp(g[i0 + 1][j0].p.clone().lerp(g[i0 + 1][j0 + 1].p, j - j0), i - i0); return { ...q, p: p.addScaledVector(q.n, T * 0.35) }; };
      const f0 = 0.52, deg = (x: number) => (x / (S.thick(lerp(a, b, f0)) * 0.8)) / D, star = (q: number, d: number): Edge => { const c = (q / TAU) * 10, i = Math.floor(c), at = (j: number) => { const w = (j % 2 ? 0.25 : 0.6) * W * d, e = (j / 10) * TAU; return [Math.sin(e) * w, Math.cos(e) * w]; }, [x0, z0] = at(i), [x1, z1] = at(i + 1); return on(f0 - lerp(z0, z1, c - i) / (b - a), deg(lerp(x0, x1, c - i))); };
      { const n = 40, m2 = 5, P = new Float32Array((m2 + 1) * (n + 1) * 3), G = new Float32Array(P.length), sk: Skin[] = []; for (let i = 0; i <= m2; i++) for (let j = 0; j <= n; j++) { const e = star((j / n) * TAU, Math.max(0.01, 1 - i / m2)), o = (i * (n + 1) + j) * 3; P.set([e.p.x, e.p.y, e.p.z], o); G.set([e.n.x, e.n.y, e.n.z], o); sk.push(e.skin); } addGrid(k.sink('lining'), m2 + 1, n + 1, P, (i, j) => sk[i * (n + 1) + j], { hint: G }); }
    },
  },
  {
    id: 'lizard-pack', label: "Explorer's pack", slot: 'back', about: 'A bedroll, a mug, a map of the garden with one corner still white.', for: [ID],
    channels: { canvas: { kind: 'cloth', color: '#8c8a4e' }, leather: { kind: 'leather', color: '#6b4326' }, metal: { kind: 'metal', color: '#cdb46a' }, roll: { kind: 'stripe', color: '#b5562f' }, tin: { kind: 'metal', color: '#d9dcd6' }, map: { kind: 'cloth', color: '#f0e3c2' }, rope: { kind: 'braid', color: '#d9c190' } },
    build(k) {
      const S = rep(k), mid = lerp(S.sOf.Fore, S.sOf.Body, k.traits.options.throat === 'frill' ? 1.25 : 0.45), W = S.thick(mid), u = W * 0.44, top = onSkin(k, mid, 0, W * 0.04), m = frame(top.p, top.n, top.d, u), at = inside(m), sk = k.on('Fore'), T = W * 0.04;
      const pad = rug(k, 'leather', mid - W * 0.62, mid + W * 0.62, 34, { off: W * 0.012, thick: W * 0.03, hemR: W * 0.02 });
      void pad;
      // the pack: a soft box, its lid over it, a pocket on each side
      slab(k, 'canvas', m.clone().multiply(new Matrix4().makeTranslation(0, 0.72, 0)), [1.66, 1.4, 2.5], sk, 0.36);
      slab(k, 'canvas', m.clone().multiply(new Matrix4().makeTranslation(0, 1.36, 0)), [1.84, 0.5, 2.7], sk, 0.24);
      for (const g of [1, -1]) {
        slab(k, 'canvas', m.clone().multiply(new Matrix4().makeTranslation(0.94 * g, 0.56, -0.02)), [0.5, 0.86, 1.36], sk, 0.2);
        slab(k, 'leather', m.clone().multiply(new Matrix4().makeTranslation(1.03 * g, 0.92, -0.02)), [0.44, 0.24, 1.42], sk, 0.1);
        k.cord('leather', [at(1.27 * g, 0.94, 0), at(1.27 * g, 0.7, 0), at(1.21 * g, 0.44, 0)], [0.03 * u, 0.11 * u], sk, { cols: 6 });
        buckle(k, 'metal', { p: at(1.29 * g, 0.68, 0), n: new Vector3(g, 0, 0) }, 0.24 * u, new Vector3(0, 1, 0), sk);
      }
      // straps over the lid, with buckles behind
      for (const x of [-0.46, 0.46]) { k.cord('leather', [at(x, 0.7, -1.31), at(x, 1.3, -1.39), at(x, 1.64, -1.2), at(x, 1.67, 0), at(x, 1.64, 1.2), at(x, 1.3, 1.39), at(x, 0.7, 1.31)], [0.045 * u, 0.12 * u], sk, { cols: 7 }); buckle(k, 'metal', { p: at(x, 1.02, -1.4), n: new Vector3(0, 0, -1) }, 0.28 * u, new Vector3(0, 1, 0), sk); }
      // the bedroll across the top, tied twice, its end a spiral
      { const c = at(0, 2.02, 0.15); sweep(k.sink('roll'), [-1.3, -1.24, -0.6, 0, 0.6, 1.24, 1.3].map((x) => at(x, 2.02, 0.15)), (f) => u * (f < 0.02 || f > 0.98 ? 0.34 : 0.42), sk, { cols: 16, caps: true }); void c; for (const g of [1, -1]) { const n = 26, sp = Array.from({ length: n }, (_, i) => { const a = (i / (n - 1)) * TAU * 2.1, r = 0.36 * (1 - i / n) + 0.02; return at(1.31 * g, 2.02 + Math.sin(a) * r, 0.15 + Math.cos(a) * r); }); k.cord('map', sp, 0.028 * u, sk, { cols: 5 }); } for (const x of [-0.72, 0.72]) loop(k, 'leather', frame(at(x, 2.02, 0.15), [1, 0, 0], [0, 1, 0]), 0.44 * u, [0.045 * u, 0.1 * u], sk, 20); }
      // a map in the one side, a coil of rope and a mug on the other
      sweep(k.sink('map'), [0, 0.4, 1, 1.5].map((q) => at(0.98, 0.7 + q * 1.0, 0.86 + q * 0.12)), 0.13 * u, sk, { cols: 10, caps: true });
      { const c = at(-1.24, 0.62, 0.95); for (let i = 0; i < 4; i++) loop(k, 'rope', frame(c.clone().add(new Vector3((-0.02 - 0.05 * (i % 2)) * u, 0, 0)), [1, 0, 0.06 * (i - 1.5)], [0, 1, 0]), (0.44 - 0.055 * i) * u, 0.05 * u, sk, 22, 1.15); }
      { const M4 = frame(at(-1.3, 0.62, -1.06), [-0.2, -0.95, -0.1], [0, 0, 1], u * 0.9), q = inside(M4); lathed(k, 'tin', [[0.001, -0.3], [0.26, -0.3], [0.29, -0.26], [0.3, 0.26], [0.33, 0.3], [0.29, 0.31], [0.26, 0.24], [0.25, -0.24], [0.001, -0.25]], M4, sk, 20); k.cord('tin', [q(0.29, 0.18, 0), q(0.5, 0.14, 0), q(0.52, -0.12, 0), q(0.29, -0.18, 0)], 0.04 * u, sk, { cols: 6 }); k.cord('leather', [at(-1.02, 1.05, -1.02), q(0.5, 0.02, 0)], 0.03 * u, sk, { cols: 5 }); }
      // two girths, and a breast strap that goes round before the shoulders
      for (const d of [-0.42, 0.5]) { const b = band(k, 'leather', mid + d * W, { wide: W * 0.13, thick: T, off: W * 0.02 }), q = b[Math.round(b.length * 0.3)]; buckle(k, 'metal', q, W * 0.17, new Vector3(0, 1, 0), k.trunkAt(q.p)); }
      { const l = line(k, [[mid - W * 0.42, 62], [S.neckEnd + 0.012, 92], [S.neckEnd * 0.9, 140], [S.neckEnd * 0.88, 180]], W * 0.012, 12), r = line(k, [[mid - W * 0.42, -62], [S.neckEnd + 0.012, -92], [S.neckEnd * 0.9, -140], [S.neckEnd * 0.88, -180]], W * 0.012, 12); belt(k, 'leather', l, W * 0.1, T * 0.8); belt(k, 'leather', r, W * 0.1, T * 0.8); k.bead('metal', l[l.length - 1].p, [W * 0.08, W * 0.04, W * 0.08], l[l.length - 1].skin, { rows: 5, cols: 10 }); }
    },
  },
  {
    id: 'lizard-leaf', label: 'Leaf umbrella', slot: 'back', about: 'Picked fresh every morning. In the evening it is supper.', for: [ID],
    channels: { leaf: { kind: 'cloth', color: '#6fae3c' }, vein: { kind: 'cloth', color: '#c5dd7a' }, stalk: { kind: 'cloth', color: '#4f7a2e' }, strap: { kind: 'leather', color: '#6e4a2c' }, metal: { kind: 'metal', color: '#d3ab4c' }, drop: { kind: 'glass', color: '#c5ecf5', opacity: 0.7 } },
    build(k) {
      const S = rep(k), v = lerp(S.sOf.Chest, S.sOf.Fore, 0.6), W = S.thick(v), T = W * 0.04, sk = k.on('Chest'), b = band(k, 'strap', v, { wide: W * 0.15, thick: T, off: W * 0.015 }), q0 = b[Math.round(b.length * 0.27)];
      buckle(k, 'metal', q0, W * 0.2, new Vector3(0, 1, 0), k.trunkAt(q0.p));
      const foot = onSkin(k, v, 0, W * 0.03), hd = k.j('Head'), H = headOf(k.traits), tall = Math.max(W * 1.35, hd[1] + 0.2 * H - foot.p.y + (k.traits.options.crown === 'none' ? (k.traits.options.crest === 'thorns' ? 0.1 * H : 0) : 0.09 * H)), c = new Vector3(0, foot.p.y + tall, lerp(foot.p.z, hd[2], 0.45));
      // a socket on the strap, and the stalk that bends forward over its head
      lathed(k, 'strap', [[0.001, -0.05], [0.17, -0.05], [0.15, 0.06], [0.1, 0.24], [0.085, 0.24], [0.08, 0.1]].map(([x, y]) => [x * W, y * W] as [number, number]), frame(foot.p, foot.n, foot.d), sk, 16);
      const way = curve([foot.p, foot.p.clone().add(new Vector3(0, tall * 0.4, -W * 0.1)), foot.p.clone().add(new Vector3(0, tall * 0.8, W * 0.02)), c]);
      sweep(k.sink('stalk'), Array.from({ length: 19 }, (_, i) => way(i / 18)), (f) => W * lerp(0.055, 0.036, f), sk, { cols: 9, caps: true });
      // the leaf: heart shaped, its rim bent down, in waves
      const R = Math.max(W * 1.15, 0.2 * H), blade2 = (a: number, f: number, up = 0): Vector3 => { const notch = 1 - 0.42 * Math.exp(-(((Math.abs(a) - Math.PI) / 0.36) ** 2)), tip = 1 + 0.34 * Math.exp(-((a / 0.34) ** 2)), r = f * notch * tip * R * (1 + 0.03 * Math.cos(a * 9)); return new Vector3(Math.sin(a) * r * 0.96, up + R * (0.05 - 0.3 * f * f + 0.035 * f * Math.cos(a * 9) - 0.12 * f * Math.max(0, Math.cos(a)) ** 3) + R * 0.05 * (1 - Math.exp(-((a * 3) ** 2))) * f, Math.cos(a) * r + R * 0.12).add(c); };
      const n = k.n(54), rows = 9;
      for (const g of [1, -1]) { const P = new Float32Array((rows + 1) * (n + 1) * 3), G = new Float32Array(P.length); for (let i = 0; i <= rows; i++) for (let j = 0; j <= n; j++) { const a = -Math.PI + (j / n) * TAU, p = blade2(a, Math.max(0.002, i / rows), g > 0 ? T * 0.55 : 0), o = (i * (n + 1) + j) * 3; P.set([p.x, p.y, p.z], o); G.set([0, g, 0], o); } addGrid(k.sink('leaf'), rows + 1, n + 1, P, () => sk, { hint: G }); }
      k.cord('stalk', Array.from({ length: 40 }, (_, i) => blade2(-Math.PI + (i / 39) * TAU, 1, T * 0.28)), T * 0.42, sk, { cols: 5 });
      for (const a of [0, 38, 74, 112, 148, -38, -74, -112, -148]) k.cord('vein', Array.from({ length: 7 }, (_, i) => blade2(a * D * (1 - 0.1 * (i / 6)), 0.04 + (a ? 0.86 : 0.93) * (i / 6), T * 0.6)), (f) => { const w = W * (a ? 0.036 : 0.055) * (1 - 0.7 * f); return [w * 0.5, w]; }, sk, { cols: 6, up: new Vector3(0, 1, 0) });
      // it has rained
      for (const [a, f, r] of [[24, 0.55, 0.05], [-50, 0.72, 0.065], [95, 0.6, 0.045], [-120, 0.45, 0.055], [60, 0.85, 0.04]]) k.bead('drop', blade2(a * D, f, T * 0.7), [r * W, r * W * 0.7, r * W], sk, { rows: 6, cols: 10 });
      { const p = blade2(0, 1); k.bead('drop', p.add(new Vector3(0, -W * 0.055, 0)), W * 0.05, sk, { rows: 7, cols: 9, warp: (q) => { if (q.y > 0) { q.x *= 1 - 0.75 * q.y; q.z *= 1 - 0.75 * q.y; q.y *= 1.7; } } }); }
    },
  },
  {
    id: 'lizard-stripes', label: 'War paint', slot: 'body', about: 'Three days against the big one from the woodpile. Then it rained, and that was that.', for: [ID, 'crocodile'],
    channels: { white: { kind: 'cloth', color: '#f4efe2' }, red: { kind: 'cloth', color: '#c9402e' }, blue: { kind: 'cloth', color: '#2f6f9f' } },
    build(k) {
      const S = rep(k), a = S.sOf.Fore, b = S.sOf.Loin, W = S.thick(S.sOf.Body), T = W * 0.012, on = (channel: string, at: [number, number][], wide: number, n = 16) => { const l = line(k, at, W * 0.008, n); k.press(l.map((q) => q.p), W * 0.09); belt(k, channel, l, W * wide, T); };
      // angles over the back that point to the head, and strokes between them on the flanks
      for (let i = 0; i < 4; i++) { const s = lerp(a - W * 0.1, b, i / 3); on(i % 2 ? 'white' : 'red', [[s + W * 0.42, 86], [s + W * 0.2, 44], [s, 0], [s + W * 0.2, -44], [s + W * 0.42, -86]], i % 2 ? 0.085 : 0.13, 26); }
      for (const g of [1, -1]) for (let i = 0; i < 3; i++) { const s = lerp(a, b, 0.22 + 0.3 * i); on('blue', [[s, 96 * g], [s - W * 0.12, 114 * g]], 0.12, 6); }
      // a hand, or what it has for one, on its left side
      { const s = lerp(a, b, 0.42), c = onSkin(k, s, 70, W * 0.03); k.bead('white', c.p, [W * 0.035, W * 0.12, W * 0.12], c.skin, { rows: 6, cols: 10 }); for (let i = 0; i < 4; i++) { const e = -52 + i * 34; on('white', [[s - Math.cos(e * D) * W * 0.12, 70 - Math.sin(e * D) * 13], [s - Math.cos(e * D) * W * 0.27, 70 - Math.sin(e * D) * 28]], 0.055, 5); } }
      // rings round the arms, three of them, and one round the root of the tail
      const l = k.b('legs') ** 0.5;
      for (const [f, ch] of [[0.35, 'white'], [0.6, 'red']] as const) cuffs(k, ch, ['arm', 'leg'], 1, f, { wide: 0.0095 * l, thick: 0.0022, off: 0.0012 });
      for (let i = 0; i < 3; i++) band(k, i % 2 ? 'white' : 'red', S.tailAt + W * (0.3 + 0.24 * i), { wide: W * 0.1, thick: T, off: W * 0.008 });
    },
  },
  {
    id: 'lizard-rings', label: 'Tail rings and a bow', slot: 'tail', about: 'Whoever has a tail to spare may as well have it look like something.', for: [ID],
    channels: { gold: { kind: 'metal', color: '#e6b647' }, stone: { kind: 'glow', color: '#3fb8a0' }, ribbon: { kind: 'cloth', color: '#d6486a' } },
    build(k) {
      const S = rep(k), n = S.long - S.tailAt, coil = k.traits.options.tail === 'curled';
      // (a coil would have a ring measured from outside go round its next turn as well)
      const hoop = (channel: string, s: number, wide: number, thick: number) => { if (!coil) return void band(k, channel, s, { wide, thick, off: 0.0015 }); const m = k.n(26), e = Array.from({ length: m }, (_, i) => { const q = S.on(s, (i / m) * 360, 0.003); return { p: q.p, n: q.n, d: S.place(s).d, skin: k.trunkAt(q.p) }; }); k.press(e.map((q) => q.p), wide); belt(k, channel, e, wide, thick, true); };
      const on = (f: number, wide: number) => { const s = S.tailAt + n * f, w = S.thick(s); hoop('gold', s, Math.max(0.012, w * wide), Math.max(0.0035, w * 0.08)); return { s, w }; };
      const { s, w } = on(0.2, 0.34);
      for (let i = 0; i < 6; i++) { const q = coil ? { ...S.on(s, i * 60, 0.003 + w * 0.08), skin: k.trunkAt(S.on(s, i * 60, 0.003).p) } : onSkin(k, s, i * 60, Math.max(0.0045, w * 0.095)); k.bead('stone', q.p, Math.max(0.004, w * 0.09), q.skin, { rows: 6, cols: 9 }); }
      on(coil ? 0.27 : 0.29, 0.12);
      on(coil ? 0.31 : 0.34, 0.12);
      // the bow
      const b0 = S.tailAt + n * (coil ? 0.07 : 0.52), q = onSkin(k, b0, 0, 0.004), B = Math.max(0.07, S.thick(b0) * 1.0), m = frame(q.p, q.n, q.d, B), at = inside(m), sk = q.skin;
      hoop('ribbon', b0, B * 0.32, B * 0.05);
      for (const g of [1, -1]) {
        const lobe = curve([[0, 0.18, 0], [0.42 * g, 0.62, 0.06], [0.95 * g, 0.72, 0.02], [1.08 * g, 0.36, -0.02], [0.62 * g, 0.12, -0.02], [0, 0.12, 0]].map(([x, y, z]) => new Vector3(x, y, z)));
        sweep(k.sink('ribbon'), Array.from({ length: 19 }, (_, i) => lobe(i / 18).applyMatrix4(m)), (f) => [B * 0.035, B * lerp(0.13, 0.3, Math.sin(Math.PI * f))], sk, { cols: 6, up: undefined });
        const end = curve([[0, 0.14, 0], [0.34 * g, 0.16, -0.3], [0.62 * g, 0.02, -0.72], [0.7 * g, 0.08, -1.1]].map(([x, y, z]) => new Vector3(x, y, z)));
        sweep(k.sink('ribbon'), Array.from({ length: 11 }, (_, i) => end(i / 10).applyMatrix4(m)), (f) => [B * 0.03, B * lerp(0.1, 0.2, f)], sk, { cols: 6, caps: true, up: q.n });
      }
      k.bead('ribbon', at(0, 0.2, 0), [B * 0.17, B * 0.17, B * 0.2], sk, { rows: 7, cols: 10 });
    },
  },
];
/** A piece of cloth between places it is told: `n` across and `m` along, with an inside. Gives the outside. */
function clothOf(k: Kit, channel: string, n: number, m: number, at: (u: number, v: number) => Edge, thick: number, inside2 = channel): Edge[] {
  const g = Array.from({ length: m + 1 }, (_, i) => Array.from({ length: n + 1 }, (_, j) => at(j / n, i / m)));
  for (const side of [1, -1]) {
    const P = new Float32Array((m + 1) * (n + 1) * 3), G = new Float32Array(P.length);
    g.forEach((row, i) => row.forEach((q, j) => { const o = (i * (n + 1) + j) * 3, l = side > 0 ? thick : 0; P.set([q.p.x + q.n.x * l, q.p.y + q.n.y * l, q.p.z + q.n.z * l], o); G.set([q.n.x * side, q.n.y * side, q.n.z * side], o); }));
    addGrid(k.sink(side > 0 ? channel : inside2), m + 1, n + 1, P, (i, j) => g[i][j].skin, { hint: G });
  }
  const rim = [...g[0], ...g.slice(1).map((r) => r[n]), ...[...g[m]].reverse().slice(1), ...g.slice(1, m).reverse().map((r) => r[0])];
  sweep(k.sink(channel), rim.map((q) => q.p.clone().addScaledVector(q.n, thick * 0.5)), thick * 0.55, (_p, f) => rim[Math.round(f * rim.length) % rim.length].skin, { closed: true, cols: 5 });
  return g.flat();
}

registerSpecies({
  id: ID, label: 'Lizard', about: 'Old eyes, quick feet and a tail to spare.', group: 'jungle', plan: 'quadruped', scale: 0.72,
  sliders: {
    head: { label: 'Head', min: 0.75, max: 1.45 }, snout: { label: 'Snout', min: 0.65, max: 1.5 }, jaw: { label: 'Width of head', min: 0.7, max: 1.5 }, skull: { label: 'Height of head', min: 0.7, max: 1.3 }, eyes: { label: 'Eyes', min: 0.7, max: 1.6 }, neck: { label: 'Neck', min: 0.6, max: 1.8 }, trunk: { label: 'Body', min: 0.75, max: 1.4 }, girth: { label: 'Girth', min: 0.65, max: 1.4 }, depth: { label: 'Depth of body', min: 0.6, max: 1.5 }, legs: { label: 'Legs', min: 0.5, max: 1.6 }, feet: { label: 'Feet', min: 0.7, max: 1.5 }, tail: { label: 'Tail', min: 0.6, max: 1.4 }, tailthick: { label: 'Tail thickness', min: 0.7, max: 1.6 }, spines: { label: 'Spines and crests', min: 0.3, max: 1.8 }, throat: { label: 'Dewlap, beard, frill', min: 0.4, max: 1.6 },
  },
  options: {
    crest: { label: 'Back', values: ['none', 'comb', 'saw', 'sail', 'fringe', 'thorns'] }, crown: { label: 'Crown', values: ['none', 'casque', 'lobe'] }, throat: { label: 'Throat', values: ['none', 'dewlap', 'beard', 'frill'] }, tail: { label: 'Tail', values: ['long', 'curled', 'stump', 'paddle'] }, feet: { label: 'Feet', values: ['claws', 'pads', 'pincer', 'round'] }, eyes: { label: 'Eyes', values: ['lidded', 'bare', 'turret'] }, skin: { label: 'Skin', values: ['scaly', 'beaded', 'glossy', 'thorny', 'smooth'] }, tongue: { label: 'Tongue', values: ['flat', 'forked', 'club'] },
  },
  patterns: ['banded', 'plain', 'spotted', 'dotted', 'striped', 'leaf', 'blotched', 'saddled'],
  colors: { coat: '#7fae4a', shade: '#55833a', light: '#c2d77c', dark: '#35502f', ink: '#28401f', belly: '#e4e8b0', second: '#e08a3c', crest: '#b9c96a', mouth: '#eba39a', throat: '#a84f58', tongue: '#e07f7a', eyes: '#d98a2b' },
  channels: { tongue: { kind: 'skin', color: 'tongue' }, claw: { kind: 'leather', color: '#3b352c' } },
  breeds: {
    iguana: { label: 'Green iguana', about: 'Up a tree over the river, with a dewlap to look important.', options: { crest: 'comb', throat: 'dewlap' }, body: { neck: 1.2, skull: 1.08, jaw: 1.05, girth: 1.05 } },
    chameleon: { label: 'Chameleon', about: 'Two eyes that mind their own business and a tongue longer than itself.', clips: CHAMELEON, gaits: paced({ trot: [1.7, 0.85], slink: [1.8, 0.85], gallop: [1.7, 0.62] }), size: 0.42, body: { head: 1.2, snout: 0.82, skull: 1.05, neck: 0.62, girth: 0.72, depth: 1.5, trunk: 0.95, legs: 1.45, feet: 1.05, tail: 1.05, eyes: 1.05, spines: 0.92, throat: 0.9 }, options: { crest: 'saw', crown: 'casque', tail: 'curled', feet: 'pincer', eyes: 'turret', tongue: 'club' }, pattern: 'leaf', colors: { coat: '#5fb04a', shade: '#3d8a48', light: '#a8d862', dark: '#24584a', ink: '#1f4a35', belly: '#d9e89a', second: '#f2d45a', crest: '#e9dc7a', eyes: '#b5672a', tongue: '#e88a86', mouth: '#f0b8a0' } },
    gecko: { label: 'Gecko', about: 'Walks over the ceiling, licks its own eyes and says its own name.', clips: GECKO, gaits: paced({ gallop: [1.35, 0.9], canter: [1.4, 0.85] }), size: 0.3, body: { head: 1.28, snout: 0.88, jaw: 1.18, skull: 0.82, eyes: 1.5, neck: 0.72, depth: 0.78, girth: 0.98, legs: 0.95, feet: 1.25, tail: 1.15, tailthick: 1.05, spines: 0.4 }, options: { tail: 'stump', feet: 'pads', eyes: 'bare' }, pattern: 'spotted', colors: { coat: '#7fa6b4', shade: '#5b8398', light: '#b9d2d2', dark: '#3b5a70', ink: '#33505f', belly: '#f0e6cc', second: '#e8743a', crest: '#b8cdd0', eyes: '#e2b13c', tongue: '#e88f94' } },
    frilled: { label: 'Frilled lizard', about: 'Small, until it opens its umbrella and its mouth at once.', clips: FRILLED, size: 0.62, body: { head: 1.05, snout: 1.05, neck: 0.95, girth: 0.86, legs: 1.18, tail: 1.12, tailthick: 0.9, throat: 1.1, feet: 1.08 }, options: { throat: 'frill' }, colors: { coat: '#a88a5c', shade: '#836844', light: '#d3b98a', dark: '#584330', ink: '#4a3828', belly: '#efe2c0', second: '#e2602f', crest: '#e9b04a', mouth: '#f3c25a', throat: '#c4683a', tongue: '#e59a7c', eyes: '#c4781f' } },
    bearded: { label: 'Bearded dragon', about: 'Waves with one hand, and puffs out a black beard if nobody waves back.', clips: BEARDED, gaits: paced({ gallop: [1.15, 0.95], canter: [1.2, 0.9] }), size: 0.42, body: { head: 1.18, snout: 0.8, jaw: 1.22, skull: 0.88, neck: 0.6, girth: 1.26, depth: 0.68, trunk: 0.92, legs: 0.92, tail: 0.78, tailthick: 1.05 }, options: { crest: 'fringe', throat: 'beard' }, pattern: 'saddled', colors: { coat: '#d9a85e', shade: '#b9803f', light: '#f0d79a', dark: '#7a4f2c', ink: '#6b4526', belly: '#f4e6c2', second: '#c4703a', crest: '#f2dfb0', eyes: '#b5702a' } },
    komodo: { label: 'Komodo monitor', about: 'Three metres of it, and it has already smelled you.', clips: KOMODO, size: 1.9, body: { head: 0.94, snout: 1.28, jaw: 0.96, neck: 1.6, girth: 1.12, depth: 1.05, trunk: 1.08, legs: 1.15, feet: 1.12, tail: 0.98, tailthick: 1.38, eyes: 0.8 }, options: { skin: 'beaded', tongue: 'forked' }, pattern: 'plain', colors: { coat: '#938268', shade: '#5f5546', light: '#c2ad83', dark: '#463d33', ink: '#3a322a', belly: '#d8c49a', second: '#d9b45f', mouth: '#e7a8a0', tongue: '#e9c35c', eyes: '#8a5a22' } },
    skink: { label: 'Blue-tongued skink', about: 'A sausage on four short legs. It puts out its tongue at everybody.', clips: SKINK, gaits: paced({ walk: [1.1, 1], trot: [1.2, 0.95], slink: [1.25, 0.95], gallop: [1.6, 0.75] }), size: 0.4, body: { head: 1.2, snout: 0.82, jaw: 1.1, skull: 0.92, neck: 0.72, girth: 1.12, depth: 0.88, trunk: 1.32, legs: 0.6, feet: 0.95, tail: 1.02, tailthick: 1.22, eyes: 0.85 }, options: { tail: 'stump', skin: 'glossy' }, colors: { coat: '#d0a56a', shade: '#a97a48', light: '#ecd4a0', dark: '#6b452c', ink: '#5d3d28', belly: '#f4e7c8', second: '#c98544', tongue: '#3f6fd0', mouth: '#e48c98', eyes: '#c05a2a' } },
    devil: { label: 'Thorny devil', about: 'All thorns outside, and inside it eats nothing but ants.', clips: DEVIL, gaits: paced({ walk: [1.2, 0.95], trot: [1.15, 0.95], slink: [1.2, 0.95], gallop: [1.4, 0.85] }), size: 0.3, body: { head: 0.8, snout: 0.85, jaw: 1.02, neck: 0.72, girth: 1.32, depth: 0.86, trunk: 0.86, legs: 0.86, feet: 0.95, tail: 0.95, tailthick: 0.95, spines: 1.35 }, options: { crest: 'thorns', skin: 'thorny', tail: 'stump' }, pattern: 'blotched', colors: { coat: '#c4683a', shade: '#9b4a2b', light: '#eccb84', dark: '#5c2f20', ink: '#57301f', belly: '#f3dfae', second: '#efc873', crest: '#efd9a2', eyes: '#3a2418' } },
    newt: { label: 'Crested newt', about: 'A dragon, as far as the pond is concerned.', clips: NEWT, gaits: paced({ walk: [1.2, 1], trot: [1.4, 0.95], slink: [1.45, 0.95], gallop: [1.7, 0.75] }), size: 0.2, body: { head: 1.02, snout: 0.8, jaw: 1.06, skull: 0.86, neck: 0.7, girth: 0.86, depth: 0.95, trunk: 1.15, legs: 0.84, feet: 1.05, tail: 1.02, tailthick: 1.05, eyes: 1, spines: 1.3 }, options: { crest: 'sail', tail: 'paddle', feet: 'round', skin: 'smooth' }, pattern: 'dotted', colors: { coat: '#6f7440', shade: '#454f38', light: '#a09c5c', dark: '#1f2622', ink: '#232a24', belly: '#f0862a', second: '#c9dcd6', crest: '#7f8a52', eyes: '#e0b23a', tongue: '#e8a08c' } },
    firesalamander: { label: 'Fire salamander', about: 'Out only when it rains, shining like patent leather.', clips: NEWT, gaits: paced({ walk: [1.15, 1], trot: [1.25, 0.95], slink: [1.3, 0.95], gallop: [1.5, 0.8] }), size: 0.26, body: { head: 1.16, snout: 0.74, jaw: 1.14, skull: 0.88, eyes: 1.3, neck: 0.62, girth: 1.02, depth: 0.88, trunk: 1.1, legs: 0.86, feet: 1.05, tail: 1.2, tailthick: 0.96 }, options: { tail: 'stump', feet: 'round', skin: 'smooth' }, pattern: 'blotched', colors: { coat: '#2b2a30', shade: '#1f1e25', light: '#3c3a44', dark: '#141318', ink: '#141318', belly: '#3a3842', second: '#f6c42c', crest: '#f6c42c', eyes: '#5a4632', tongue: '#e8a08c' } },
    basilisk: { label: 'Basilisk', about: 'Runs over water on two legs and looks as surprised about it as anybody.', clips: BASILISK, size: 0.55, body: { head: 0.98, snout: 1, neck: 0.9, girth: 0.8, depth: 1.1, legs: 1.28, feet: 1.32, tail: 1.18, tailthick: 0.85, spines: 1.15 }, options: { crest: 'sail', crown: 'lobe' }, pattern: 'striped', colors: { coat: '#4fae6a', shade: '#2f8a5c', light: '#a2dc8c', dark: '#1f5a4a', ink: '#1c4c3c', belly: '#dff0b8', second: '#bfe86a', crest: '#4fb8a0', eyes: '#e8b23a' } },
  },
  jawOpen: OPEN, lidShut: 86,
  manner: { graze: 26, tail: 0, bow: 0.34 },
  gaits: GAITS_OWN, clips: clipsOf(CLIPS, after, before),
  fine: (_x, _y, z, k) => (z > k.j('Head')[2] + 0.005 ? 2 : 1),
  skeleton, flesh, paint, parts, fur: null, wear: WEAR,
});
