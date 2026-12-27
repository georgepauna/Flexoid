import { lerp, smoothstep } from '../../core/math';
import type { Kit } from '../kit';
import { cloud, edge, noise, stripes } from '../paint';
import { arm, digits, dressed, Face, foot, hand, leg, MONKEY_CLIPS, places, primateEar, PRIMATE_CLIPS, PRIMATE_GAITS, primateHead, primateSkeleton, primateTeeth, proportioned, remember } from '../primates';
import type { QuadJoints, Skel, V3 } from '../skel';
import { registerSpecies, Traits } from '../types';
import '../clips/quadruped';

/** A capuchin's bones as it stands, 1 unit = 0.8 m: 30 cm at the shoulder, its tail as long as the rest of it. */
const JOINTS: QuadJoints = {
  body: [0.392, 0], loin: [0.402, -0.085], hips: [0.392, -0.162], chest: [0.398, 0.085],
  neck: [[0.42, 0.155], [0.452, 0.185]], head: [0.484, 0.205], jaw: [0.488, 0.247],
  tail: [[0.412, -0.212], [0.43, -0.268], [0.436, -0.328], [0.426, -0.388], [0.406, -0.446], [0.384, -0.502], [0.37, -0.56], [0.374, -0.62], [0.398, -0.674], [0.44, -0.712], [0.49, -0.722]],
  fore: { x: 0.062, foot: 0.066, blade: [0.43, 0.1], shoulder: [0.35, 0.142], elbow: [0.198, 0.1], wrist: [0.07, 0.118], ball: [0.017, 0.156] },
  hind: { x: 0.056, foot: 0.066, hip: [0.35, -0.168], knee: [0.208, -0.082], hock: [0.026, -0.18], ball: [0.017, -0.094] },
  eye: [0.027, 0.545, 0.3], ear: [[0.07, 0.542, 0.23], [0.09, 0.56, 0.22]],
};
const headOf = (t: Traits): number => 1.24 * t.body.head * (1 + 0.18 * t.toon);
const GRIP = 0.062;
const skeleton = (t: Traits): Skel => {
  const b = t.body, hs = headOf(t), tail = t.options.tail, F = GRIP * b.hands, s = primateSkeleton(proportioned(JOINTS, { legs: b.legs, arms: b.arms, trunk: b.trunk, neck: b.neck, tail: tail === 'stub' ? 0.16 : b.tail, head: hs, wide: 0.6 + 0.4 * b.bulk, shoulders: 0.6 + 0.4 * b.bulk }), { finger: F, toe: F * 1.05 }, hs, tail !== 'none');
  // (the eye's joint is where the eye is, whatever the face)
  const o = faceOf(t), h = s.at[s.index.Head];
  for (const n of ['Eye', 'Lid']) for (const [side, g] of [['Left', 1], ['Right', -1]] as const) s.at[s.index[side + n]].set(h.x + o.eye[0] * hs * g, h.y + o.eye[1] * hs, h.z + o.eye[2] * hs);
  return s;
};
function faceOf(t: Traits): Face {
  const b = t.body, e = b.eyes, nose = t.options.nose as Face['nose'];
  return { hs: headOf(t), wide: 0.94 + 0.06 * b.cheeks, high: b.crown, mz: b.muzzle, mw: nose === 'snout' ? 0.86 : 0.96, mh: 0.78 + 0.18 * Math.min(1.6, b.muzzle), brow: b.brow, cheek: b.cheeks, crest: 0, nose, eye: [0.0225 + 0.0045 * e, 0.061, 0.0985 - 0.003 * e, 0.0125 + 0.0045 * e], chin: 1 };
}
const at = places(skeleton, faceOf);

function flesh(k: Kit): void {
  const f = k.flesh, t = k.traits, w = 0.6 + 0.4 * k.b('bulk'), W = k.b('bulk'), fat = 0.009 * k.b('fur'), belly = k.b('belly'), [, by, bz] = k.j('Body'), [, hy, hz] = k.j('Hips'), [, ly, lz] = k.j('Loin'), [, cy, cz] = k.j('Chest'), hh = k.b('hands');
  f.cell = 0.0128;
  f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.04, keys: [
    { p: [0, hy - 0.006, hz - 0.056], r: [0.046 * w, 0.044] },
    { p: [0, hy - 0.014, hz - 0.012], r: [0.066 * w + fat * 0.6, 0.06 + fat * 0.5] },
    { p: [0, ly - 0.024, lz], r: [0.058 * W + fat, 0.05 + fat, 0.052 + 0.012 * belly + fat] },
    { p: [0, by - 0.026, bz + 0.005], r: [0.062 * W + fat, 0.054 + fat, 0.058 + 0.016 * belly + fat] },
    { p: [0, cy - 0.03, cz + 0.016], r: [0.068 * W + fat, 0.06 + fat, 0.07 * w + fat] },
    { p: [0, cy - 0.02, cz + 0.072], r: [0.055 * W + fat, 0.05 + fat, 0.052 + fat] },
  ] });
  const hs = headOf(t), h = k.local('Head', hs), n = [1, 2].map((i) => k.j(`Neck${i}`));
  f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Head'], k: 0.035, keys: [
    { p: [0, n[0][1] - 0.028, n[0][2] - 0.03], r: 0.05 * w + fat },
    { p: [0, n[1][1] - 0.008, n[1][2] + 0.002], r: 0.043 * w + fat },
    { p: h(0, 0.028, 0.016), r: 0.044 * hs },
  ] });
  primateHead(k, faceOf(t));
  const F = GRIP * hh, r = 0.0088 * hh, m = 0.55 + 0.45 * W;
  f.both(() => {
    f.limb('fore', 0.03, () => {
      arm(k, [[0.03 * w, 0.045, 0.045], [0.034 * m + fat * 0.4, 0.04, 0.042], [0.028 * m + fat * 0.6, 0.031 * m, 0.033 * m], [0.0225 * m + fat * 0.6, 0.0235 * m, 0.027 * m], [0.0255 * m + fat * 0.7, 0.026 * m, 0.027 * m], [0.0165 * m + fat * 0.3, 0.0155 * m, 0.0155 * m]]);
      hand(k, { w: 0.0225 * hh, r, len: F, thumb: F * 0.3, wrist: 0.0165 * m });
    });
    f.limb('hind', 0.034, () => {
      leg(k, [[0.04 * w, 0.058, 0.058], [0.036 * m + fat * 0.5, 0.05 * m, 0.046 * m], [0.027 * m + fat * 0.5, 0.0285 * m, 0.032 * m], [0.025 * m + fat * 0.6, 0.023 * m, 0.032 * m], [0.017 * m + fat * 0.3, 0.0165 * m, 0.0165 * m]]);
      foot(k, { w: 0.0215 * hh, r, len: F, ankle: 0.0165 * m, heel: 0.0165 * hh });
    });
  });
  // the muscles are drawn in: the edge of the shoulder and the haunch
  const S = k.j('LeftUpperArm'), H = k.j('LeftThigh'), K = k.j('LeftShin');
  f.both(() => {
    f.crease([[S[0] + 0.01, S[1] + 0.06, S[2] - 0.052], [S[0] + 0.03, S[1] - 0.005, S[2] - 0.05], [S[0] + 0.02, S[1] - 0.06, S[2] - 0.036]], 0.009, 0.0055);
    f.crease([[H[0] + 0.012, H[1] + 0.045, H[2] + 0.044], [H[0] + 0.03, H[1] - 0.01, H[2] + 0.06], [K[0] + 0.02, K[1] + 0.03, K[2] + 0.024]], 0.009, 0.0055);
  });
  const tails = k.skel.roles.tail;
  if (tails.length) {
    const kind = k.opt('tail'), T = Math.min(1.1, 0.7 + 0.3 * k.b('tail')), P = tails.map((x) => k.j(x)), a = P[P.length - 2], z = P[P.length - 1], end = [0, z[1] * 2 - a[1] + 0.004, z[2] * 2 - a[2] + 0.012] as [number, number, number], pts = kind === 'stub' ? [P[0], P[4], P[8]] : [...P, end];
    f.limb('tail', 0.022, () => f.tube({ part: 'tail', bones: ['Hips', ...tails], k: 0.02, keys: [{ p: [0, hy - 0.004, hz - 0.03], r: 0.028 }, ...pts.map((p, i) => { const u = i / (pts.length - 1), g = kind === 'gripping' ? 0.0145 : kind === 'tufted' ? 0.011 : 0.0125; return { p, r: (lerp(0.0235, g, smoothstep(0, 0.7, u)) + fat * 0.45) * T }; })] }));
  }
  f.finer('y', 0, 0.045, 1.5);
  f.finer('y', h(0, -0.045, 0)[1], h(0, 0.105, 0)[1], 1.7);
  f.finer('y', h(0, -0.022, 0)[1], h(0, 0.014, 0)[1], 2.5);
  f.finer('z', h(0, 0, 0.055)[2], h(0, 0, 0.115 + 0.05 * k.b('muzzle'))[2], 1.75);
  f.finer('x', 0, 0.05 * hs, 1.35);
}

/** How far outside the bare face a place of the head is (under 0: on it), in head units: the paint and the hair go by it. */
function faceEdge(t: Traits, u: number, v: number, w: number): number {
  const o = faceOf(t), e = o.eye, big = t.pattern === 'masked' || t.pattern === 'ringed' ? 0.8 : 1;
  const eyes = Math.hypot(u - e[0] * 1.02, (v - e[1] + 0.002) * 1.02) - 0.0305 * big, mouth = Math.hypot(u * 0.98, Math.max(0, Math.abs(v - 0.008) - 0.012)) - 0.046 * o.mw, near = Math.max(0, 0.02 - Math.abs(eyes - mouth)) / 0.02;
  return Math.max(Math.min(eyes, mouth) - 0.005 * near * near, 0.052 - w - 0.12 * Math.max(0, 0.03 - v), t.options.hair === 'beard' ? 0.6 * (-0.014 - v) : -1);
}
/** Hair where it is long. `hair` says of what kind it is; the slider how much there is of it. */
function hair(k: Kit): void {
  const t = k.traits, fur = k.b('fur'), kind = k.opt('hair'), hs = headOf(t), h = k.local('Head', hs), o = { wide: 0.0135, thick: 0.3, belly: 0.4, points: 4 }, face = /^(muzzle|jaw|lip|nose|brow)$/, L = 0.6 + 0.4 * fur;
  const back = (_p: unknown, n: { x: number; y: number; z: number }): V3 => [n.x * 0.2, -0.45 - 0.5 * Math.abs(n.x), -0.75 - 0.6 * Math.max(0, n.y)], down = (z: number) => (_p: unknown, n: { x: number }): V3 => [n.x * 0.2, -1, z];
  if (fur > 0.12) {
    // clumps that lie flat over the trunk and the thick of the limbs, and a fringe where the light falls through
    k.shag((q) => (q.part === 'trunk' && q.s > 0.05 ? 0.8 : q.part === 'neck' && q.s < 0.75 ? 0.8 : q.part === 'leg' && q.s < 0.5 ? 0.75 : q.part === 'arm' && q.s < 0.62 ? 0.75 : 0) * (q.n.y < -0.6 ? 0.3 : 1), { ...o, len: 0.046 * L, gap: 0.027, rise: 0.05 + 0.03 * fur, droop: 0.05, way: back });
    k.shag((q) => (q.part === 'arm' && q.s > 0.45 && q.s < 0.93 && q.n.z < -0.2 ? 0.9 : q.part === 'leg' && q.s > 0.35 && q.s < 0.9 && q.n.z < -0.35 ? 0.9 : 0), { ...o, len: 0.032 * fur, wide: 0.01, gap: 0.018, rise: 0.25, seed: 2, way: down(-0.35) });
    k.shag((q) => ((q.part === 'trunk' || q.part === 'neck') && q.n.y < -0.4 ? 0.85 : 0), { ...o, len: 0.034 * fur, wide: 0.011, gap: 0.021, rise: 0.22, seed: 1, way: down(-0.3) });
  }
  // the head: a short nap that ends round the bare face, longer at the cheeks
  type P = { x: number; y: number; z: number };
  const at = (q: P): V3 => { const c = h(0, 0, 0); return [Math.abs(q.x - c[0]) / hs, (q.y - c[1]) / hs, (q.z - c[2]) / hs]; }, bare = (q: P): number => faceEdge(t, ...at(q)), out = (q: P): V3 => [q.x, q.y - h(0, 0.045, 0)[1], 0], ruff = kind === 'mane' ? 0.66 : kind === 'ruff' || kind === 'beard' ? 0.4 : kind === 'cape' || kind === 'mantle' ? 0.5 : 0.28;
  if (fur > 0.05) {
    k.shag((q) => (/^(head|cheek|crest)$/.test(q.part) && bare(q) > 0.012 && at(q)[2] < 0.075 && (kind !== 'cap' || at(q)[1] < 0.1) ? 0.8 : 0), { ...o, wide: 0.0095 * hs, len: 0.021 * hs * L, gap: 0.0165 * hs, rise: 0.1, seed: 3, way: (p, n) => [n.x * 0.6 + p.x, p.y > h(0, 0.06, 0)[1] ? 0.1 : -0.6, -1] });
    // round the face, standing off it
    k.shag((q) => { const b = bare(q), y = at(q)[1]; return !face.test(q.part) && b > 0.004 && b < (kind === 'mane' ? 0.045 : 0.026) && y < (kind === 'mane' ? 0.2 : 0.06) ? 0.95 : 0; }, { ...o, wide: 0.0115 * hs * (kind === 'ruff' || kind === 'beard' ? 1.15 : kind === 'mane' ? 1.2 : 0.9), len: 0.105 * hs * ruff * (0.45 + 0.55 * fur), gap: 0.0135 * hs, rise: 0.36, droop: 0.12, seed: 4, way: (p) => { const d = out(p); return [d[0], d[1], -0.045]; } });
  }
  if (kind === 'cap') k.shag((q) => (/^(head|crest)$/.test(q.part) && at(q)[1] > 0.09 && at(q)[2] < 0.085 ? 0.95 : 0), { ...o, wide: 0.011 * hs, len: 0.036 * hs * L, gap: 0.0125 * hs, rise: 0.55, seed: 5, way: (p) => [p.x * 5, 0.5, -0.55] });
  if (kind === 'mane') k.shag((q) => (/^(neck|head|cheek)$/.test(q.part) && bare(q) > 0.03 ? 0.9 : 0), { ...o, wide: 0.0165 * hs, len: 0.062 * hs * L, gap: 0.02 * hs, rise: 0.24, droop: 0.3, seed: 6, way: (p) => { const d = out(p); return [d[0] * 0.7, d[1] * 0.7 - 0.06, -0.09]; } });
  if (kind === 'beard') k.shag((q) => { const [, v, w] = at(q); return (q.part === 'jaw' && v < -0.012 && w > 0.03) || ((q.part === 'neck' || q.part === 'jaw' || q.part === 'cheek') && v < 0.02 && q.n.y < 0.1 && w > -0.03) ? 0.95 : 0; }, { ...o, wide: 0.0135 * hs, len: 0.062 * hs * L, gap: 0.014 * hs, rise: 0.36, droop: 0.4, seed: 10, way: (p) => [p.x * 2.5, -1, 0.1] });
  // a cape over the shoulders; a mantle that hangs from the flanks
  const [, ly, lz] = k.j('Loin');
  if (kind === 'cape') k.shag((q) => (((q.part === 'trunk' && q.z > lz + 0.03) || q.part === 'neck' || (q.part === 'arm' && q.s < 0.4)) && q.n.y > -0.45 ? 0.9 : 0), { ...o, wide: 0.018, len: 0.1 * L, gap: 0.024, rise: 0.16, droop: 0.2, seed: 7, way: (_p, n) => [n.x * 0.5, -0.75, -0.6 - 0.4 * n.y] });
  if (kind === 'mantle') k.shag((q) => (q.part === 'trunk' && Math.abs(q.n.x) > 0.35 && q.y > ly - 0.05 && q.y < ly + 0.022 ? 1 : 0), { ...o, wide: 0.0155, len: 0.17 * L, gap: 0.015, rise: 0.3, droop: 0.42, seed: 8, vary: 0.3, way: (_p, n) => [n.x * 0.6, -0.55, -0.6] });
  // the tail: a tuft on its end, or bushy all along
  const tail = k.opt('tail'), T = k.skel.roles.tail;
  if (T.length) {
    const along = (p: P): V3 => { let b = 0, m = Infinity; T.forEach((n, i) => { const j = k.j(n), d = Math.hypot(p.y - j[1], p.z - j[2]); if (d < m) (m = d), (b = i); }); const a = k.j(T[Math.max(0, b - 1)]), c = k.j(T[Math.min(T.length - 1, b + 1)]); return [0, c[1] - a[1], c[2] - a[2]]; };
    if (tail === 'tufted') k.shag((q) => (q.part === 'tail' && q.s > 0.72 ? 1 : 0), { ...o, wide: 0.0135, len: 0.085 * L, gap: 0.0125, rise: 0.22, droop: 0.25, seed: 9, way: along });
    if (tail === 'bushy') k.shag((q) => (q.part === 'tail' && q.s > 0.08 ? 0.95 : 0), { ...o, wide: 0.0135, len: (t.pattern === 'ringed' ? 0.03 : 0.042) * L, gap: t.pattern === 'ringed' ? 0.014 : 0.0165, rise: 0.42, seed: 9, way: along });
    if (tail === 'stub') k.shag((q) => (q.part === 'tail' && q.s > 0.2 ? 0.95 : 0), { ...o, wide: 0.012, len: 0.032 * L, gap: 0.014, rise: 0.4, seed: 9, way: along });
  }
}

registerSpecies({
  id: 'monkey',
  label: 'Monkey',
  about: 'Four hands, a tail and an idea.',
  group: 'jungle',
  plan: 'quadruped',
  scale: 0.8,
  sliders: {
    legs: { label: 'Legs', min: 0.7, max: 1.5 }, arms: { label: 'Arms', min: 0.7, max: 1.6 }, trunk: { label: 'Length', min: 0.75, max: 1.3 }, bulk: { label: 'Bulk', min: 0.6, max: 1.7 }, belly: { label: 'Belly', min: 0, max: 2.5 }, neck: { label: 'Neck', min: 0.6, max: 1.8 }, tail: { label: 'Tail', min: 0.4, max: 1.6 },
    head: { label: 'Head', min: 0.7, max: 1.6 }, crown: { label: 'Crown', min: 0.8, max: 1.3 }, muzzle: { label: 'Muzzle', min: 0.4, max: 2.8 }, brow: { label: 'Brow', min: 0, max: 2.2 }, cheeks: { label: 'Cheeks', min: 0.4, max: 2 }, eyes: { label: 'Eyes', min: 0.6, max: 2 }, ears: { label: 'Ears', min: 0.5, max: 2 }, hands: { label: 'Hands and feet', min: 0.75, max: 1.5 }, fur: { label: 'Fur', min: 0, max: 2 },
  },
  options: {
    tail: { label: 'Tail', values: ['gripping', 'plain', 'tufted', 'bushy', 'stub', 'none'] },
    nose: { label: 'Nose', values: ['wide', 'small', 'snout'] },
    hair: { label: 'Hair', values: ['cap', 'short', 'ruff', 'beard', 'mane', 'cape', 'mantle'] },
    ears: { label: 'Ears', values: ['round', 'tufted', 'pointed'] },
  },
  patterns: ['capped', 'plain', 'pale', 'snowy', 'masked', 'bluenose', 'mantled', 'ringed'],
  shapedBy: ['pattern'],
  colors: { coat: '#7a5233', dark: '#38261d', light: '#ecd6a8', mark: '#4f7fc0', accent: '#c8433a', face: '#dfae90', skin: '#6d4b41', lip: '#b0705f', eyes: '#8a5520', rim: '#2a1a16', mouth: '#5b2529', ear: '#cf9a80', nostril: '#3a211d', rump: '#c98a80' },
  breeds: {
    capuchin: { label: 'Capuchin', about: 'The clever one: a dark cap over a cream face, and a tail that holds on.' },
    spider: { label: 'Spider monkey', about: 'All arms, legs and tail, with a small head and a round belly.', size: 1.15, body: { arms: 1.6, legs: 1.48, trunk: 0.86, bulk: 0.76, belly: 2, tail: 1.5, head: 0.86, muzzle: 1.15, brow: 0.7, cheeks: 0.75, ears: 0.8, hands: 1.18, fur: 0.55, neck: 1.1 }, options: { hair: 'short', nose: 'wide' }, pattern: 'pale', colors: { coat: '#3a2a26', dark: '#1f1817', light: '#a8794f', face: '#d59a84', skin: '#2e2422', eyes: '#6f8fa0', ear: '#6b4a42', lip: '#9a6558' } },
    macaque: { label: 'Snow macaque', about: 'A red face in a thick pale coat, made for hot springs and cold winters.', size: 1.3, body: { bulk: 1.28, fur: 1.8, arms: 1.02, legs: 0.94, neck: 0.85, head: 1.02, cheeks: 1.4, brow: 1.2, muzzle: 1.2, ears: 0.62, trunk: 0.95, eyes: 0.85, belly: 1.2 }, options: { hair: 'ruff', tail: 'stub', nose: 'small' }, pattern: 'snowy', colors: { coat: '#a08c74', dark: '#77644f', light: '#e0d3bb', face: '#d8574a', skin: '#8f5a4c', eyes: '#c98a2e', ear: '#c96a58', lip: '#b8433e', rump: '#d8574a' } },
    baboon: { label: 'Baboon', about: 'A long muzzle, a cape over the shoulders and a walk that owns the savanna.', size: 1.7, body: { muzzle: 2.8, brow: 1.7, arms: 1.3, legs: 1.2, bulk: 1.2, head: 0.98, cheeks: 1.05, ears: 0.72, eyes: 0.72, fur: 1.25, neck: 1.15, hands: 0.95, tail: 0.8, belly: 0.4 }, options: { nose: 'snout', tail: 'tufted', hair: 'cape' }, pattern: 'pale', colors: { coat: '#8a7646', dark: '#4d4128', light: '#c4ae78', face: '#4a3a3a', skin: '#3a2e2c', eyes: '#b9772a', ear: '#4a3a3a', lip: '#5b4040', rump: '#b8625c' } },
    mandrill: { label: 'Mandrill', about: 'The most painted face in the forest, over a golden beard.', size: 1.7, body: { muzzle: 2.2, brow: 2, arms: 1.16, legs: 1, bulk: 1.5, head: 1.18, cheeks: 1.3, ears: 0.7, eyes: 0.72, fur: 1.4, neck: 0.95, trunk: 0.95, belly: 1.1 }, options: { nose: 'snout', tail: 'stub', hair: 'ruff' }, pattern: 'bluenose', colors: { coat: '#5e5638', dark: '#3a3527', light: '#d9a843', face: '#3a3034', skin: '#4b3a3e', eyes: '#c07a28', ear: '#8c6f78', lip: '#7a3a3c', mark: '#5f97d6', accent: '#d8392f', rump: '#8a78c4' } },
    squirrel: { label: 'Squirrel monkey', about: 'A white mask, a black muzzle and yellow sleeves; never still.', size: 0.62, body: { head: 1.12, eyes: 1.5, muzzle: 0.62, brow: 0.15, cheeks: 0.75, ears: 1.02, bulk: 0.76, arms: 0.88, legs: 1.02, trunk: 0.95, fur: 0.45, tail: 1.2, hands: 1.02, crown: 1.06, belly: 0.4 }, options: { hair: 'short', tail: 'plain', nose: 'small' }, pattern: 'masked', colors: { coat: '#a08c44', dark: '#33302c', light: '#f5efdf', accent: '#e8a22e', face: '#f1ddcd', skin: '#8a5f45', eyes: '#7a4516', ear: '#ecc7b0', lip: '#3a2f30' } },
    tamarin: { label: 'Golden tamarin', about: 'No bigger than a squirrel, with the mane of a lion.', size: 0.55, body: { head: 1, eyes: 1.05, muzzle: 0.7, brow: 0.35, cheeks: 0.85, ears: 0.6, bulk: 0.82, arms: 1, legs: 0.98, fur: 1.5, tail: 1.2, hands: 1.05, neck: 0.9 }, options: { hair: 'mane', tail: 'bushy', nose: 'wide' }, pattern: 'plain', colors: { coat: '#e08a2c', dark: '#a8541c', light: '#f3b552', face: '#a08088', skin: '#a8644a', eyes: '#6f3f18', ear: '#a08088', lip: '#8a5a62' } },
    colobus: { label: 'Colobus', about: 'Black and white, with a mantle that flies when it leaps.', size: 1.2, body: { head: 0.95, muzzle: 0.95, brow: 0.9, cheeks: 1, ears: 0.6, bulk: 1.02, arms: 1, legs: 1.14, fur: 1.4, tail: 1.3, belly: 1.5, eyes: 0.85 }, options: { hair: 'mantle', tail: 'tufted', nose: 'wide' }, pattern: 'mantled', colors: { coat: '#2b2829', dark: '#1a1819', light: '#f6f1e4', face: '#5a5054', skin: '#2a2425', eyes: '#a5672e', ear: '#3f3739', lip: '#463c40' } },
    howler: { label: 'Howler', about: 'A beard, a great throat, and the loudest voice in the trees.', size: 1.2, body: { head: 1.08, muzzle: 1.35, brow: 1.1, cheeks: 1.25, ears: 0.6, bulk: 1.3, arms: 1.04, legs: 0.96, fur: 1.3, belly: 1.5, eyes: 0.8, tail: 1.05 }, options: { hair: 'beard', nose: 'wide' }, pattern: 'plain', colors: { coat: '#a24e24', dark: '#5c2718', light: '#d4823c', face: '#4a3230', skin: '#3a2826', eyes: '#c08a3a', ear: '#4a3230', lip: '#5c3a36' } },
    lemur: { label: 'Ring-tailed lemur', about: 'A cousin from an island: a pointed face, amber eyes and a tail in rings.', size: 0.9, body: { head: 0.96, muzzle: 2, brow: 0.1, cheeks: 0.72, eyes: 1.35, ears: 1.05, bulk: 0.92, arms: 0.98, legs: 1.2, fur: 1.05, tail: 1.35, hands: 1.02, neck: 1.05 }, options: { hair: 'short', tail: 'bushy', nose: 'snout', ears: 'tufted' }, pattern: 'ringed', colors: { coat: '#9a918b', dark: '#2a2526', light: '#f4f0e6', face: '#f4f0e6', skin: '#3a3233', eyes: '#e8961e', ear: '#d9cfc6', lip: '#2a2526' } },
    baby: { label: 'Baby', about: 'All head, ears and grabbing hands.', size: 0.5, body: { head: 1.42, eyes: 1.5, ears: 1.35, muzzle: 0.6, brow: 0, cheeks: 1.05, bulk: 0.86, arms: 0.94, legs: 0.78, trunk: 0.78, belly: 1.8, neck: 0.75, hands: 1.15, tail: 0.95, fur: 0.4, crown: 1.05 }, options: { hair: 'cap', nose: 'wide' }, pattern: 'pale', colors: { coat: '#8a5f3c', dark: '#5a3a28', light: '#ecd0a0', face: '#eec0a4', skin: '#d59a84', eyes: '#5f3718', ear: '#eebba0', lip: '#c98672' } },
  },
  jawOpen: 8,
  lidShut: 78,
  skeleton,
  flesh,
  paint(p, c, t) {
    const { h, hs, face, j } = at(t), pat = t.pattern, head = /^(head|brow|muzzle|jaw|lip|nose|cheek|crest)$/.test(p.part), n = cloud(p.x, p.y, p.z, 0.05, t.seed) - 0.5, ring = pat === 'ringed', mantled = pat === 'mantled';
    p.set(c.coat);
    if (p.on === 'finger' || p.part === 'palm' || p.part === 'sole') {
      // bare hands; the hair comes down over the back of them
      p.set(c.skin);
      if (!p.on) p.mix(c.dark, 0.75 * edge(p.ny + n, 0.5, 0.2)), (p.on = 'skin');
      else if (p.ny > 0.2) p.tone(0.92 + 0.16 * noise(p.x, p.y, p.z, 0.008, 3));
      return;
    }
    if (p.on === 'ear') return void p.set(ring ? c.light : c.ear).tone(0.86);
    if (p.on === 'earIn') return void p.set(c.ear);
    const limb = p.part === 'arm' || p.part === 'leg', tail = p.part === 'tail';
    if (!head) {
      // paler below, darker along the back, with a ragged edge
      if (p.part === 'trunk' || p.part === 'neck') p.mix(c.light, (mantled || pat === 'plain' ? 0.25 : 0.88) * edge(-p.round + 60 * n, pat === 'capped' ? 52 : 34, 12)).mix(c.dark, 0.35 * edge(p.round + 70 * n, 62, 16));
      if (limb) p.mix(c.light, (mantled ? 0 : 0.5) * edge(-p.nx * p.side + 0.8 * n, 0.55, 0.25) * (p.s < 0.6 ? 1 : 0));
    }
    if (pat === 'capped') {
      const S = j('LeftUpperArm');
      if (limb) p.mix(c.dark, 0.85 * edge(p.s + 0.4 * n, p.part === 'arm' ? 0.56 : 0.5, 0.08));
      if (tail) p.mix(c.dark, 0.75 * edge(p.s + 0.3 * n, 0.25, 0.2));
      // the cream of the face runs down over the breast and the shoulders
      if (!head) p.mix(c.light, 0.95 * (1 - edge(Math.hypot((Math.abs(p.x) - 0.04) * 0.9, p.y - S[1] - 0.03, p.z - S[2] - 0.05) + 0.05 * n, 0.082, 0.014)));
    }
    if (pat === 'pale' || pat === 'plain' || pat === 'snowy') { if (limb) p.mix(c.dark, 0.6 * edge(p.s + 0.4 * n, 0.62, 0.12)); if (tail) p.mix(c.dark, 0.5 * edge(p.s + 0.3 * n, 0.5, 0.3)); }
    if (pat === 'plain' && p.part === 'trunk') p.mix(c.light, 0.45 * edge(p.round + 60 * n, 40, 20));
    if (pat === 'masked') { if (limb) p.mix(c.accent, 0.95 * edge(p.s + 0.35 * n, 0.4, 0.08)); if (p.part === 'trunk') p.mix(c.accent, 0.4 * edge(p.round + 60 * n, 46, 20)); if (tail) p.mix(c.dark, edge(p.s + 0.05 * n, 0.84, 0.03)); }
    if (pat === 'bluenose') { if (limb) p.mix(c.dark, 0.5 * edge(p.s + 0.4 * n, 0.5, 0.2)); if (p.part === 'neck') p.mix(c.light, 0.9 * edge(-p.ny + 0.2 * n, 0.35, 0.15)); }
    if (mantled) {
      const [, ly] = j('Loin');
      if (p.part === 'trunk') p.mix(c.light, edge(Math.abs(p.nx), 0.34, 0.1) * edge(p.y, ly - 0.055, 0.01) * (1 - edge(p.y, ly + 0.026, 0.008)));
      if (tail) p.mix(c.light, edge(p.s + 0.1 * n, 0.42, 0.06));
    }
    if (ring) { if (tail) p.set(c.light).mix(c.dark, stripes(p, p.s, 0.142, 0.5, 0.02, 1, 0.06) + edge(p.s, 0.95, 0.01)); if (limb) p.mix(c.light, 0.55 * edge(p.s + 0.4 * n, 0.5, 0.2)); }
    // bare seats
    if (/^(plain|stub|none|tufted)$/.test(t.options.tail) && (p.part === 'trunk' || p.part === 'leg') && !mantled && pat !== 'masked') {
      const H = j('Hips'), d = Math.hypot((Math.abs(p.x) - 0.026) * 1.1, p.y - H[1] + 0.03, (p.z - H[2] + 0.075) * 0.55);
      if (p.nz < -0.1 && d < (pat === 'bluenose' ? 0.05 : 0.036)) { p.set(c.rump); if (pat === 'bluenose') p.mix(c.accent, 1 - edge(Math.abs(p.x) + 0.02 * n, 0.012, 0.008)); if (!p.on) p.on = 'skin'; }
    }
    if (head) {
      const o = h(0, 0, 0), u = Math.abs(p.x - o[0]) / hs, v = (p.y - o[1]) / hs, w = (p.z - o[2]) / hs, d = faceEdge(t, u, v, w) + 0.012 * n, bare = 1 - edge(d, 0, 0.0035), [ex, ey] = face.eye;
      if (pat === 'capped' || pat === 'pale') p.mix(c.light, (pat === 'pale' ? 0.7 : 1) * (1 - edge(d + 0.02 * n, 0.021, 0.006)) * edge(w, 0.012, 0.012));
      // the cap comes down to a point between the brows
      if (pat === 'capped') p.mix(c.dark, edge(v + 0.77 * Math.max(0, 0.02 - u) + 0.02 * n - 0.25 * Math.max(0, 0.03 - w), 0.104, 0.005));
      if (pat === 'pale') p.mix(c.dark, 0.6 * edge(v + 0.02 * n, 0.112, 0.012));
      if (mantled) p.mix(c.light, (1 - edge(d + 0.015 * n, 0.032, 0.006)) * edge(w, -0.005, 0.012));
      if (pat === 'snowy') p.mix(c.light, 0.7 * (1 - edge(d + 0.02 * n, 0.02, 0.01)));
      if (pat === 'masked' || ring) p.mix(c.light, 1 - edge(d + 0.01 * n, ring ? 0.02 : 0.012, 0.005)).mix(c.dark, 0.85 * edge(v + 0.01 * n, ring ? 0.13 : 0.106, 0.006));
      if (pat === 'bluenose') p.mix(c.light, (1 - edge(v + 0.1 * n - 0.4 * Math.min(0, w - 0.02), 0.012, 0.01)) * (1 - bare)).mix(c.dark, 0.5 * edge(v, 0.1, 0.02));
      p.mix(c.face, bare);
      if (pat === 'masked' && bare > 0.5) p.mix(c.dark, 1 - edge(Math.hypot(u * 0.9, v - 0.012) + 0.004 * n, 0.034, 0.004));
      if (ring) { const e = Math.hypot((u - ex) * 0.95, v - ey + 0.004 + 0.25 * (u - ex)); p.mix(c.dark, 1 - edge(e, 0.0265, 0.004)).mix(c.dark, edge(w, 0.123, 0.004) * edge(v, 0.0, 0.006)); }
      if (pat === 'bluenose') {
        // blue ridges either side of a red nose
        const top = edge(w, 0.098, 0.006) * edge(v, 0.004, 0.006), mid = 1 - edge(u + 0.002 * n, 0.0125, 0.003);
        p.mix(c.mark, top * (1 - mid) * (1 - edge(v - 0.35 * Math.max(0, 0.03 - u), 0.05, 0.004)) * (1 - 0.35 * stripes(p, u, 0.0085, 0.34, 0.1, 2, 0.2))).mix(c.accent, mid * edge(w, 0.098, 0.006) * edge(v, 0.0, 0.004) * (1 - edge(v, 0.074, 0.005)));
      }
      if (bare > 0.5 && !p.on) {
        p.on = 'skin';
        // a flush over the cheeks
        p.mix(c.lip, 0.35 * (1 - edge(Math.hypot(u - 0.034, v - 0.03) + 0.006 * n, 0.014, 0.01)));
      }
      if (p.part === 'lip') p.mix(pat === 'masked' ? c.dark : c.lip, 0.85);
      if (p.on === 'lid') p.set(ring ? c.dark : c.face).tone(0.86);
    }
    if (p.on === 'lock') p.tone(0.9 + 0.2 * noise(p.x, p.y, p.z, 0.01, 5));
  },
  fur: { len: 0.035, gap: 0.0085, much: 0.36, dark: 0.36, light: 0.16 },
  parts(k) {
    const o = faceOf(k.traits), h = k.local('Head', o.hs), hh = k.b('hands'), F = GRIP * hh, r = 0.0088 * hh, [ex, ey, ez, er] = o.eye, e = k.b('ears'), kind = k.opt('ears'), E = h(0.074 * o.wide + 0.008 * e, kind === 'round' ? 0.056 : 0.078, 0.006);
    k.eye({ at: h(ex, ey, ez), r: er * o.hs, dir: [0.2, 0.0, 1], iris: 0.74, pupil: 0.5, lid: 14 + 6 * Math.min(1.5, k.b('brow')), slant: -6 + 5 * k.b('brow'), rim: 0.2 });
    primateTeeth(k, o, 0.6 + 0.4 * o.mz);
    primateEar(k, E, [0.022 * e * o.hs, (kind === 'round' ? 0.027 : 0.03) * e * o.hs], 50, { point: kind === 'pointed' ? 1 : kind === 'tufted' ? 0.6 : 0 });
    if (kind === 'tufted') k.sides((s, side) => { for (let i = 0; i < 16; i++) { const a = -0.4 + (i / 15) * 3.2, x = Math.cos(a), y = Math.sin(a); k.lock([(E[0] + x * 0.014 * e) * s, E[1] + y * 0.02 * e, E[2]], [x * s, y, -0.2], { len: 0.026 * e * o.hs, wide: 0.0065 * o.hs, thick: 0.4, on: 'ear', points: 3, skin: k.on(side + 'Ear') }); } });
    digits(k, { w: 0.0225 * hh, r, len: F, thumb: F * 0.46, bones: ['Hand', 'Paw', 'Fingers', 'Index'], big: ['Thumb', 'Thumb2'], bigR: 1.08 });
    digits(k, { w: 0.0215 * hh, r, len: F * 1.02, thumb: F * 0.5, bones: ['Foot', 'Toe', 'Toes', null], big: ['BigToe', 'BigToe2'], bigR: 1.2 });
    hair(k);
    dressed(k, { h, face: o, ear: E, F, r, w: 0.0225 * hh });
    remember(k, { knuckles: false, finger: F, face: o });
  },
  clips: { ...PRIMATE_CLIPS, ...MONKEY_CLIPS },
  gaits: PRIMATE_GAITS,
  manner: { bow: 0.75, neck: 0, head: 0, tail: 24, tailRun: 30, curl: 20, wag: 3, wagRate: 0.4, graze: 45 },
  channels: { gum: { kind: 'skin', color: '#b3565c' }, claw: { kind: 'plastic', color: '#3a2c28' } },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] && y > k.j('Head')[1] - 0.07 ? 2.6 : 1),
});
