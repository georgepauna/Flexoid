import { fights } from '../clips/fight';
import type { Kit } from '../kit';
import { cloud, edge, noise } from '../paint';
import { APE_CLIPS, arm, digits, dressed, Face, foot, hand, leg, places, primateEar, PRIMATE_CLIPS, PRIMATE_GAITS, primateHead, primateSkeleton, primateTeeth, proportioned, remember } from '../primates';
import type { QuadJoints, Skel, V3 } from '../skel';
import { registerSpecies, Traits } from '../types';
import '../clips/quadruped';

/** A silverback's bones as it stands on its knuckles, 1 unit = 1.35 m: 1 m at the shoulders, and its hips much lower. */
const JOINTS: QuadJoints = {
  body: [0.515, 0], loin: [0.47, -0.1], hips: [0.42, -0.19], chest: [0.56, 0.105],
  neck: [[0.632, 0.2], [0.665, 0.25]], head: [0.688, 0.292], jaw: [0.692, 0.354],
  tail: [[0.43, -0.27], [0.41, -0.3]],
  fore: { x: 0.162, foot: 0.166, blade: [0.655, 0.105], shoulder: [0.54, 0.172], elbow: [0.3, 0.128], wrist: [0.118, 0.178], ball: [0.026, 0.228] },
  hind: { x: 0.082, foot: 0.112, hip: [0.362, -0.19], knee: [0.215, -0.085], hock: [0.038, -0.19], ball: [0.026, -0.085] },
  eye: [0.027, 0.79, 0.37], ear: [[0.08, 0.78, 0.29], [0.1, 0.79, 0.28]],
};
const headOf = (t: Traits): number => 1.38 * t.body.head * (1 + 0.16 * t.toon);
const GRIP = 0.112;
const skeleton = (t: Traits): Skel => {
  const b = t.body, hs = headOf(t), F = GRIP * b.hands, s = primateSkeleton(proportioned(JOINTS, { legs: b.legs, arms: b.arms, trunk: b.trunk, neck: b.neck, tail: 1, head: hs / 1.38, wide: 0.6 + 0.4 * b.bulk, shoulders: 0.45 + 0.55 * b.bulk }), { finger: F, toe: F * 0.82 }, hs, false), o = faceOf(t), h = s.at[s.index.Head];
  for (const n of ['Eye', 'Lid']) for (const [side, g] of [['Left', 1], ['Right', -1]] as const) s.at[s.index[side + n]].set(h.x + o.eye[0] * hs * g, h.y + o.eye[1] * hs, h.z + o.eye[2] * hs);
  return s;
};
function faceOf(t: Traits): Face {
  const b = t.body, e = b.eyes;
  return { hs: headOf(t), wide: 1, high: 0.96 * b.crown, mz: 1.15 * b.muzzle, mw: 1.24, mh: 1.42 * (0.7 + 0.3 * b.muzzle), brow: 2 * b.brow, cheek: b.cheeks, crest: 1.2 * b.crest, nose: t.options.nose as Face['nose'], back: t.options.nose === 'small' ? 0.85 : 0, eye: [0.0235 + 0.0035 * e, 0.066, 0.0975 + 0.001 * b.brow - 0.002 * e, 0.0075 + 0.005 * e], chin: 1.2 };
}
const at = places(skeleton, faceOf);

function flesh(k: Kit): void {
  const f = k.flesh, t = k.traits, W = k.b('bulk'), w = 0.5 + 0.5 * W, fat = 0.014 * k.b('fur'), belly = k.b('belly'), hh = k.b('hands'), hs = headOf(t), h = k.local('Head', hs);
  const [, by, bz] = k.j('Body'), [, hy, hz] = k.j('Hips'), [, ly, lz] = k.j('Loin'), [, cy, cz] = k.j('Chest'), n = [1, 2].map((i) => k.j(`Neck${i}`));
  f.cell = 0.0165;
  // a barrel that slopes from the shoulders to small hips, round at the belly
  f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.06, keys: [
    { p: [0, hy - 0.012, hz - 0.075], r: [0.078 * w, 0.066] },
    { p: [0, hy - 0.024, hz - 0.012], r: [0.118 * w + fat, 0.09 + fat, 0.1 * w] },
    { p: [0, ly - 0.05, lz], r: [0.13 * W + fat, 0.092 + fat, 0.104 * w + 0.022 * belly + fat] },
    { p: [0, by - 0.052, bz + 0.01], r: [0.158 * W + fat, 0.118 * w + fat, 0.12 * w + 0.022 * belly + fat] },
    { p: [0, cy - 0.044, cz + 0.032], r: [0.178 * W + fat, 0.142 * w + fat, 0.142 * w + fat] },
    { p: [0, cy - 0.01, cz + 0.104], r: [0.134 * W + fat, 0.108 * w + fat, 0.11 * w + fat] },
  ] });
  // the neck is all muscle: from the crest straight down to the shoulders
  f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Head'], k: 0.055, keys: [
    { p: [0, n[0][1] - 0.025, n[0][2] - 0.05], r: [0.125 * w + fat, 0.108 * w + fat] },
    { p: [0, n[1][1] - 0.006, n[1][2] - 0.012], r: [0.1 * w + fat, 0.09 * w + fat, 0.08 * w] },
    { p: h(0, 0.03, -0.004), r: [0.062 * hs, 0.052 * hs] },
  ] });
  const o = faceOf(t), crest = k.b('crest'), pads = k.b('pads');
  if (crest > 0.05) f.tube({ part: 'neck', bones: ['Chest', 'Neck2', 'Head'], k: 0.05, keys: [{ p: [0, cy + 0.052 * w, cz + 0.04], r: [0.085 * w, 0.045] }, { p: [0, n[1][1] + 0.05 * w, n[1][2] - 0.05], r: [0.064, 0.036 + 0.02 * crest] }, { p: h(0, 0.07 + 0.015 * crest, -0.035), r: [0.04 * hs, 0.032 * hs] }] });
  primateHead(k, o);
  if (pads > 0.05) f.both(() => {
    // (a plate from the temple to the jaw, its rim a little forward)
    f.tube({ part: 'pad', bones: ['Head'], k: 0.018 * hs, side: [1, 0, -0.35], keys: [{ p: h(0.044, 0.1, 0.056), r: [0.018 * hs, 0.013 * hs] }, { p: h(0.066 + 0.01 * pads, 0.066, 0.056), r: [(0.024 + 0.012 * pads) * hs, 0.014 * hs] }, { p: h(0.07 + 0.013 * pads, 0.018, 0.056), r: [(0.026 + 0.012 * pads) * hs, 0.015 * hs] }, { p: h(0.054 + 0.005 * pads, -0.022, 0.056), r: [0.022 * hs, 0.014 * hs] }] });
    f.tube({ part: 'pad', bones: ['Head'], k: 0.008 * hs, keys: [[0.058, 0.108], [0.09, 0.08], [0.102, 0.036], [0.088, -0.012], [0.056, -0.034]].map(([x, y]) => ({ p: h(0.05 + (x - 0.05) * (0.75 + 0.25 * pads), y, 0.064), r: 0.0085 * hs })) });
    f.ball({ part: 'neck', at: h(0, -0.05, 0.035), r: [0.05 * hs, 0.036 * hs * pads, 0.045 * hs], k: 0.03 * hs });
  });
  const F = GRIP * hh, r = 0.0162 * hh, m = 0.45 + 0.55 * W;
  f.both(() => {
    f.limb('fore', 0.055, () => {
      arm(k, [[0.07 * w, 0.09, 0.095], [0.084 * m + fat * 0.6, 0.092 * m, 0.094 * m], [0.068 * m + fat, 0.074 * m, 0.076 * m], [0.053 * m + fat, 0.054 * m, 0.062 * m], [0.061 * m + fat * 1.1, 0.06 * m, 0.065 * m], [0.039 * m + fat * 0.4, 0.034 * m, 0.036 * m]], [0.07, -0.05]);
      hand(k, { w: 0.0465 * hh, r, len: F, thumb: F * 0.3, wrist: 0.0385 * m });
    });
    f.limb('hind', 0.05, () => {
      leg(k, [[0.066 * w, 0.082, 0.085], [0.064 * m + fat * 0.8, 0.076 * m, 0.072 * m], [0.05 * m + fat * 0.7, 0.05 * m, 0.054 * m], [0.047 * m + fat * 0.8, 0.042 * m, 0.054 * m], [0.035 * m + fat * 0.4, 0.034 * m, 0.034 * m]]);
      foot(k, { w: 0.0415 * hh, r: r * 0.94, len: F * 0.82, ankle: 0.035 * m, heel: 0.033 * hh });
    });
  });
  // what is muscle: the breast in two plates, the edge of the shoulder, the haunch
  const S = k.j('LeftUpperArm'), E = k.j('LeftForearm'), H = k.j('LeftThigh'), K = k.j('LeftShin'), low = cy - 0.054 - 0.135 * w - fat;
  f.both(() => {
    f.crease([[0.012, low + 0.03, cz + 0.12], [0.05 * W, low + 0.004, cz + 0.055], [0.1 * W, low + 0.025, cz + 0.02], [0.13 * W, low + 0.07, cz + 0.02]], 0.014, 0.009);
    f.crease([[S[0] + 0.01, S[1] + 0.11, S[2] - 0.11], [S[0] + 0.05, S[1] + 0.01, S[2] - 0.1], [E[0] + 0.03, (S[1] + E[1]) / 2, E[2] - 0.045]], 0.017, 0.011);
    f.crease([[S[0] + 0.05, S[1] - 0.07, S[2] + 0.05], [S[0] + 0.07, S[1] - 0.1, S[2] - 0.0], [S[0] + 0.04, S[1] - 0.1, S[2] - 0.05]], 0.014, 0.007);
    f.crease([[H[0] + 0.03, H[1] + 0.07, H[2] + 0.075], [H[0] + 0.055, H[1] - 0.01, H[2] + 0.095], [K[0] + 0.035, K[1] + 0.045, K[2] + 0.03]], 0.016, 0.01);
  });
  f.crease([[0, low + 0.045, cz + 0.13], [0, low, cz + 0.05], [0, low - 0.01, cz - 0.02]], 0.012, 0.007);
  f.finer('y', 0, 0.07, 1.5);
  f.finer('y', h(0, -0.05, 0)[1], h(0, 0.1, 0)[1], 1.6);
  f.finer('y', h(0, -0.024, 0)[1], h(0, 0.012, 0)[1], 2.3);
  f.finer('z', h(0, 0, 0.06)[2], h(0, 0, 0.115 + 0.055 * k.b('muzzle'))[2], 1.7);
}
/** How far outside the bare face a place of the head is (under 0: on it), in head units. */
function faceEdge(t: Traits, u: number, v: number, w: number): number {
  const o = faceOf(t), [ex, ey] = o.eye, eyes = Math.hypot((u - ex) * 0.95, v - ey - 0.004) - 0.036, mouth = Math.hypot(u * 0.92, Math.max(0, Math.abs(v - 0.008) - 0.018)) - 0.048 * o.mw * 0.92, near = Math.max(0, 0.02 - Math.abs(eyes - mouth)) / 0.02;
  // (a plate of a cheek belongs to the face; under a long beard there is hair)
  const pads = t.body.pads > 0.05 ? Math.hypot(u * 0.92, v - 0.04) - 0.082 - 0.012 * t.body.pads : 1, chin = t.options.hair === 'long' ? 0.6 * (-0.024 - v) : -1;
  return Math.max(Math.min(eyes, mouth, pads) - 0.005 * near * near, (pads < 1 ? 0.034 : 0.05) - w - 0.1 * Math.max(0, 0.03 - v), chin);
}
/** The coat: clumps that lie flat, a fringe on the arms, and as long as the slider has it over all of it. */
function hair(k: Kit): void {
  const t = k.traits, fur = k.b('fur'), long = k.opt('hair') === 'long', hs = headOf(t), h = k.local('Head', hs), o = { wide: 0.0175, thick: 0.34, belly: 0.4, points: 4 }, L = 0.5 + 0.5 * fur;
  type P = { x: number; y: number; z: number };
  const inHead = (q: P): V3 => { const c = h(0, 0, 0); return [Math.abs(q.x - c[0]) / hs, (q.y - c[1]) / hs, (q.z - c[2]) / hs]; }, bare = (q: P): number => faceEdge(t, ...inHead(q)), down = (z: number) => (_p: unknown, n: { x: number }): V3 => [n.x * 0.2, -1, z];
  if (fur < 0.08) return;
  const lies = (q: { part: string; s: number }) => (q.part === 'trunk' && q.s > 0.04 ? 0.85 : q.part === 'neck' && q.s < 0.86 ? 0.85 : q.part === 'leg' && q.s < 0.62 ? 0.85 : q.part === 'arm' && q.s < 0.6 ? 0.85 : 0), over = (_p: unknown, n: { x: number; y: number }): V3 => [n.x * 0.2, -0.55 - 0.5 * Math.abs(n.x), -0.7 - 0.6 * Math.max(0, n.y)];
  k.shag((q) => (breast(k, q, k.b('breast')) > 0 || q.n.y > 0.55 ? 0 : q.n.y < -0.6 ? 0.3 : 1) * lies(q), { ...o, len: 0.08 * L, gap: 0.037, rise: 0.05 + 0.02 * fur, droop: 0.08, way: over });
  k.shag((q) => (q.n.y > 0.5 ? 1 : 0) * lies(q), { ...o, len: 0.08 * L, gap: 0.037, rise: 0.13, droop: 0.02, seed: 8, way: over });
  // (the long hair of the forearms hangs back from the wrist to the elbow, and that of the elbow over it)
  k.shag((q) => (q.part === 'arm' && q.s > 0.4 && q.s < 0.93 && q.n.z < 0.15 ? 0.95 : q.part === 'leg' && q.s > 0.35 && q.s < 0.92 && q.n.z < -0.2 ? 0.9 : 0), { ...o, len: 0.062 * fur, wide: 0.0175, gap: 0.028, rise: 0.24, seed: 2, way: down(-0.4) });
  k.shag((q) => (q.part === 'trunk' && q.n.y < -0.35 && breast(k, q, k.b('breast')) <= 0 ? 0.85 : 0), { ...o, len: 0.05 * fur, wide: 0.018, gap: 0.033, rise: 0.22, seed: 1, way: down(-0.3) });
  k.shag((q) => (/^(head|cheek|crest)$/.test(q.part) && bare(q) > 0.012 && inHead(q)[2] < 0.078 ? 0.85 : 0), { ...o, wide: 0.0105 * hs, len: 0.028 * hs * L, gap: 0.0165 * hs, rise: 0.12, seed: 3, way: (p, n) => [n.x * 0.5 + p.x, p.y > h(0, 0.06, 0)[1] ? 0.05 : -0.7, -1] });
  k.shag((q) => { const b = bare(q); return !/^(muzzle|jaw|lip|nose|brow|pad)$/.test(q.part) && b > 0.004 && b < 0.026 && inHead(q)[1] < 0.06 ? 0.95 : 0; }, { ...o, wide: 0.0105 * hs, len: 0.034 * hs * (0.4 + 0.6 * fur), gap: 0.0135 * hs, rise: 0.32, droop: 0.15, seed: 4, way: (p) => [p.x, p.y - h(0, 0.05, 0)[1], -0.05] });
  if (k.opt('hair') === 'parted') k.shag((q) => (/^(head|crest)$/.test(q.part) && inHead(q)[1] > 0.085 && inHead(q)[2] < 0.09 ? 0.95 : 0), { ...o, wide: 0.012 * hs, len: 0.052 * hs * L, gap: 0.014 * hs, rise: 0.2, droop: 0.5, seed: 9, way: (p) => [Math.sign(p.x || 1) * 1, -0.25, -0.3] });
  if (long) {
    // a cloak of hair: from the shoulders, the arms and the flanks nearly to the ground
    k.shag((q) => (((q.part === 'trunk' && q.n.y > -0.3) || (q.part === 'arm' && q.s < 0.86 && q.n.z < 0.45) || (q.part === 'neck' && q.n.y > -0.3) || (q.part === 'leg' && q.s < 0.6)) && breast(k, q, k.b('breast')) <= 0 ? 0.8 : 0), { ...o, wide: 0.0195, belly: 0.5, len: 0.15 * L, gap: 0.03, rise: 0.09, droop: 0.3, seed: 6, vary: 0.7, way: (_p, n) => [n.x * 0.45, -1, -0.4] });
    // and a beard
    k.shag((q) => { const [, v, w] = inHead(q); return q.part === 'jaw' && v < -0.024 && w > 0.05 ? 0.95 : 0; }, { ...o, wide: 0.011 * hs, len: 0.042 * hs * L, gap: 0.0115 * hs, rise: 0.3, droop: 0.5, seed: 7, way: (p) => [p.x * 2, -1, 0.15] });
  }
}
/** How far inside the bare breast a place of the trunk is (over 0: bare). */
function breast(k: { j(n: string): V3 }, q: { x: number; y: number; z: number; n?: { y: number }; ny?: number }, much: number): number {
  const [, cy, cz] = k.j('Chest'), ny = q.n?.y ?? q.ny ?? 0;
  return much < 0.05 ? -1 : 1 - Math.hypot(q.x, q.z - cz - 0.055) / (0.115 * much) - (q.y > cy ? 9 : 0) - Math.max(0, ny + 0.15) * 2;
}

registerSpecies({
  id: 'gorilla',
  label: 'Gorilla',
  about: 'The great apes: a mountain on its knuckles, and its kin.',
  group: 'jungle',
  plan: 'quadruped',
  scale: 1.35,
  sliders: {
    legs: { label: 'Legs', min: 0.7, max: 1.4 }, arms: { label: 'Arms', min: 0.75, max: 1.35 }, trunk: { label: 'Length', min: 0.75, max: 1.25 }, bulk: { label: 'Bulk', min: 0.5, max: 1.3 }, belly: { label: 'Belly', min: 0, max: 2.4 }, neck: { label: 'Neck', min: 0.7, max: 1.6 },
    head: { label: 'Head', min: 0.7, max: 1.5 }, crest: { label: 'Crest', min: 0, max: 1.6 }, crown: { label: 'Crown', min: 0.85, max: 1.3 }, muzzle: { label: 'Muzzle', min: 0.5, max: 1.6 }, brow: { label: 'Brow', min: 0, max: 1.4 }, cheeks: { label: 'Cheeks', min: 0.4, max: 1.8 }, pads: { label: 'Cheek pads', min: 0, max: 1.6, def: 0 }, eyes: { label: 'Eyes', min: 0.6, max: 2 }, ears: { label: 'Ears', min: 0.6, max: 2.6 }, hands: { label: 'Hands and feet', min: 0.75, max: 1.35 }, breast: { label: 'Bare breast', min: 0, max: 1.4 }, fur: { label: 'Fur', min: 0, max: 2 },
  },
  options: { hair: { label: 'Hair', values: ['short', 'long', 'parted'] }, nose: { label: 'Nose', values: ['broad', 'small'] } },
  patterns: ['silver', 'plain', 'grey', 'tuft', 'red'],
  colors: { coat: '#2f2c30', dark: '#1c1a1e', light: '#a9a7a8', face: '#3b3539', skin: '#332d31', lip: '#4b4045', eyes: '#8a5520', rim: '#141114', mouth: '#3a1a20', ear: '#3b3539', nostril: '#120f11' },
  breeds: {
    silverback: { label: 'Silverback', about: 'The old male of a troop: a crested skull and a saddle of silver.' },
    female: { label: 'Female', about: 'Two thirds of his weight and most of the sense.', size: 0.8, body: { bulk: 0.78, crest: 0.15, crown: 0.92, brow: 0.8, head: 0.95, arms: 0.95, belly: 1.6, muzzle: 0.95, breast: 0.85, fur: 0.9, neck: 0.95, ears: 1.1, eyes: 1.12 }, pattern: 'plain', colors: { coat: '#38312f', dark: '#211d1d', light: '#8a7568' } },
    mountain: { label: 'Mountain gorilla', about: 'Up where it is cold and wet, and dressed for it.', size: 0.98, body: { bulk: 1.12, crest: 1.35, fur: 2, brow: 1.1, arms: 0.95, belly: 1.4, breast: 0.75, ears: 0.8, muzzle: 0.92 }, pattern: 'silver', colors: { coat: '#23232a', dark: '#141419', light: '#b9bbc4', face: '#2b2a30', skin: '#26252a', lip: '#3c3a42', eyes: '#7a3f18', ear: '#2b2a30' } },
    young: { label: 'Young one', about: 'A round belly, a white tuft behind and no idea of danger.', size: 0.42, body: { head: 1.4, eyes: 1.7, crest: 0, crown: 1.06, brow: 0.35, muzzle: 0.72, ears: 1.5, bulk: 0.78, arms: 0.86, legs: 0.92, trunk: 0.85, belly: 2, neck: 0.75, hands: 1.1, fur: 1.15, breast: 0.6, cheeks: 1.15 }, pattern: 'tuft', colors: { coat: '#3a3336', dark: '#231f22', light: '#efe8df', face: '#4a4044', skin: '#40373a', eyes: '#6f3f18', ear: '#54484c', lip: '#5e4f54' } },
    chimpanzee: { label: 'Chimpanzee', about: 'Great ears, a long upper lip and a head full of plans.', size: 0.68, body: { breast: 0, bulk: 0.62, crest: 0, brow: 0.62, muzzle: 1.12, ears: 2.3, arms: 0.98, legs: 1.02, head: 0.98, crown: 1.0, eyes: 1.35, belly: 1.1, fur: 0.9, neck: 1.15, hands: 0.92, trunk: 0.9, cheeks: 0.8 }, options: { nose: 'small' }, pattern: 'plain', colors: { coat: '#2b2526', dark: '#1a1617', light: '#d8cdbf', face: '#c89a80', skin: '#4a3a38', lip: '#a87866', eyes: '#7a4516', ear: '#d3a68c' } },
    bonobo: { label: 'Bonobo', about: 'Slim, long-legged, its hair parted in the middle, and all for peace.', size: 0.64, body: { bulk: 0.5, crest: 0, brow: 0.36, muzzle: 0.96, ears: 1.4, arms: 1, legs: 1.24, head: 0.92, crown: 0.95, eyes: 1.3, belly: 0.7, fur: 1.05, neck: 1.25, hands: 0.95, trunk: 0.92, cheeks: 1.05, breast: 0 }, options: { nose: 'small', hair: 'parted' }, pattern: 'plain', colors: { coat: '#1f1c20', dark: '#121014', light: '#5a4a48', face: '#3a3032', skin: '#2c2527', lip: '#c07a78', eyes: '#8a4a1c', ear: '#4a3c3c' } },
    orangutan: { label: 'Orangutan', about: 'A cloak of red hair, cheek pads like a plate, and all the time there is.', size: 0.9, body: { breast: 0, bulk: 0.78, crest: 0.1, brow: 0.12, muzzle: 1.18, ears: 0.62, arms: 1.24, legs: 0.76, head: 1.05, crown: 1.16, eyes: 0.95, belly: 2, fur: 1.5, pads: 1, hands: 1.1, trunk: 0.94, cheeks: 1 }, options: { hair: 'long', nose: 'small' }, pattern: 'red', colors: { coat: '#a84f22', dark: '#6b2c14', light: '#d07f3c', face: '#6a5350', skin: '#5a4340', lip: '#8a6a62', eyes: '#5a3418', ear: '#6a5350' } },
    white: { label: 'White ape', about: 'Out of an old story: snow on the shoulders, and eyes like ice.', size: 1.3, body: { bulk: 1.25, crest: 1.1, brow: 1.3, arms: 1.06, fur: 1.7, belly: 0.9, legs: 0.95, muzzle: 1.05, eyes: 1.05, hands: 1.1, breast: 0.95 }, pattern: 'grey', colors: { coat: '#cfd2d9', dark: '#8791a3', light: '#ffffff', face: '#5f6a7c', skin: '#566072', lip: '#77839a', eyes: '#5cb7e6', ear: '#6d788c', rim: '#1c222c', nostril: '#1c222c' } },
  },
  jawOpen: 8,
  skeleton,
  flesh,
  paint(p, c, t) {
    const { h, hs, j } = at(t), pat = t.pattern, head = /^(head|brow|muzzle|jaw|lip|nose|cheek|crest|pad)$/.test(p.part), n = cloud(p.x, p.y, p.z, 0.08, t.seed) - 0.5;
    p.set(c.coat);
    if (p.on === 'finger' || p.part === 'palm' || p.part === 'sole') {
      p.set(c.skin);
      if (!p.on) p.mix(c.dark, 0.8 * edge(p.ny + n, 0.5, 0.2)), (p.on = 'skin');
      else if (p.ny > 0.2) p.tone(0.92 + 0.18 * noise(p.x, p.y, p.z, 0.014, 3));
      return;
    }
    if (p.on === 'ear' || p.on === 'earIn') return void p.set(c.ear).tone(p.on === 'ear' ? 0.86 : 1);
    if (!head) {
      const [, ly, lz] = j('Loin'), [, by] = j('Body');
      if (p.part === 'trunk' || p.part === 'neck') p.mix(c.dark, 0.4 * edge(-p.round + 60 * n, 20, 20));
      if (pat === 'silver' && (p.part === 'trunk' || p.part === 'leg')) {
        // the saddle: from behind the shoulders over the back and down on the thighs
        const z = p.z - lz, top = edge(p.y - ly + 0.35 * n + 0.6 * Math.min(0, z + 0.04), -0.035, 0.05);
        p.mix(c.light, 0.92 * top * (1 - edge(z + 0.12 * n, 0.115, 0.04)) * (p.part === 'leg' ? 1 - edge(p.s + 0.4 * n, 0.3, 0.1) : 1));
      }
      if (pat === 'tuft' && (p.part === 'trunk' || p.part === 'leg')) { const H = j('Hips'); p.mix(c.light, 1 - edge(Math.hypot(p.x, p.y - H[1] + 0.02, p.z - H[2] + 0.1) + 0.1 * n, 0.062, 0.012)); }
      if (pat === 'grey') p.mix(c.light, 0.5 * edge(p.round + 80 * n, 20, 30));
      if (pat === 'red') p.mix(c.light, 0.5 * edge(p.ny + 1.2 * n, 0.35, 0.3)).mix(c.dark, 0.5 * edge(0.5 - p.y / by + 0.8 * n, 0.2, 0.3));
      if (p.part === 'trunk' && p.on !== 'lock') { const b = breast({ j }, p, t.body.breast) + 0.5 * n; p.mix(c.face, edge(b, 0.02, 0.05)); if (b > 0.05) p.on = 'skin'; }
    } else {
      const o = h(0, 0, 0), u = Math.abs(p.x - o[0]) / hs, v = (p.y - o[1]) / hs, w = (p.z - o[2]) / hs, d = faceEdge(t, u, v, w) + 0.01 * n, bare = p.part === 'pad' ? edge(p.nz, -0.1, 0.1) : 1 - edge(d, 0, 0.0035);

      p.mix(c.face, bare);
      if (bare > 0.5 && !p.on) {
        p.on = 'skin';
        p.mix(c.lip, 0.4 * (1 - edge(Math.hypot(u, v - 0.0) + 0.01 * n, 0.036, 0.016)));
        p.mix(c.dark, 0.5 * (1 - edge(Math.hypot(u - 0.027, v - 0.062) + 0.004 * n, 0.02, 0.006)));
      }
      if (p.part === 'lip') p.mix(c.lip, 0.8);
      if (p.on === 'lid') p.set(c.face).tone(0.8);
    }
    if (p.on === 'lock') p.tone(0.88 + 0.24 * noise(p.x, p.y, p.z, 0.014, 5));
  },
  fur: { len: 0.055, gap: 0.0115, much: 0.36, dark: 0.36, light: 0.13 },
  parts(k) {
    const o = faceOf(k.traits), h = k.local('Head', o.hs), hh = k.b('hands'), F = GRIP * hh, r = 0.0162 * hh, [ex, ey, ez, er] = o.eye, e = k.b('ears');
    k.eye({ at: h(ex, ey, ez), r: er * o.hs, dir: [0.16, -0.02, 1], iris: 0.82, pupil: 0.5, lid: 20, slant: 4 * k.b('brow'), rim: 0.24 });
    primateTeeth(k, o, 1.1);
    primateEar(k, h(0.07 + 0.007 * e, 0.056, 0.0), [0.0145 * e * o.hs, 0.0175 * e * o.hs], 52);
    digits(k, { w: 0.0465 * hh, r, len: F, thumb: F * 0.36, bones: ['Hand', 'Paw', 'Fingers', 'Index'], big: ['Thumb', 'Thumb2'], bigR: 1.02 });
    digits(k, { w: 0.0415 * hh, r: r * 0.94, len: F * 0.8, thumb: F * 0.4, bones: ['Foot', 'Toe', 'Toes', null], big: ['BigToe', 'BigToe2'], bigR: 1.25 });
    hair(k);
    dressed(k, { h, face: o, ear: h(0.07 + 0.007 * e, 0.056, 0.0), F, r, w: 0.0465 * hh }, true);
    remember(k, { knuckles: true, finger: F, face: o });
  },
  clips: { ...PRIMATE_CLIPS, ...APE_CLIPS, ...fights(['Bite', 'Swipe', 'Stamp']), Swim: null, RunBadly: null },
  gaits: PRIMATE_GAITS,
  manner: { neck: 0, head: 0, wag: 0, graze: 40 },
  channels: { gum: { kind: 'skin', color: '#b3565c' }, claw: { kind: 'plastic', color: '#221c1f' } },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] && y > k.j('Head')[1] - 0.09 ? 2.4 : 1),
});
