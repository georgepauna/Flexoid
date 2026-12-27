import '../clips/quadruped';
import { lerp } from '../../core/math';
import { canidClips, eyes, jag, legs, over, own, pawClaws } from '../canids';
import { ATTACKS, attack, fights } from '../clips/fight';
import { carried } from '../clips/quadruped';
import { edge, noise, stripes } from '../paint';
import { hold, keys, ramp, wave } from '../pose';
import { quadruped, QuadJoints, shaped, YZ } from '../skel';
import type { Kit } from '../kit';
import { registerSpecies, Traits } from '../types';

/**
 * A monster that hunts in a pack. A plate of bare bone lies over its skull from the nape to the lip, and it is the only pale thing
 * on it: from behind and above it says where the head points. Ears, quills and tail all run the other way.
 */

/** The bones of a grown one, 80 cm at the withers as they are modelled here: high in front, drawn in at the waist, the head hung forward. */
const HEAD: YZ = [0.72, 0.47];
const JOINTS: QuadJoints = {
  body: [0.67, 0], loin: [0.67, -0.135], hips: [0.655, -0.285], chest: [0.665, 0.13],
  neck: [[0.715, 0.275], [0.73, 0.345], [0.73, 0.41]], head: HEAD, jaw: [HEAD[0] - 0.004, HEAD[1] + 0.03],
  tail: [[0.675, -0.405], [0.65, -0.495], [0.615, -0.585], [0.575, -0.67], [0.54, -0.755], [0.515, -0.84], [0.505, -0.92]],
  fore: { x: 0.108, foot: 0.098, blade: [0.765, 0.195], shoulder: [0.535, 0.325], elbow: [0.42, 0.22], wrist: [0.165, 0.238], ball: [0.03, 0.276] },
  hind: { x: 0.098, foot: 0.105, hip: [0.59, -0.325], knee: [0.4, -0.195], hock: [0.225, -0.45], ball: [0.03, -0.39] },
  eye: [0.05, HEAD[0] + 0.046, HEAD[1] + 0.108], ear: [[0.054, HEAD[0] + 0.066, HEAD[1] + 0.002], [0.07, HEAD[0] + 0.094, HEAD[1] - 0.045], [0.086, HEAD[0] + 0.116, HEAD[1] - 0.115]],
};
const headOf = (t: Traits): number => 1.5 * t.body.head * (1 + 0.15 * t.toon);
const joints = (t: Traits): QuadJoints => { const b = t.body; return shaped(JOINTS, { legs: b.legs, trunk: b.trunk, neck: b.neck, tail: b.tail, head: headOf(t), wide: 0.72 + 0.28 * b.bulk }); };
const places = new WeakMap<Traits, { hs: number; j: QuadJoints }>();
const placed = (t: Traits): { hs: number; j: QuadJoints } => {
  let w = places.get(t);
  if (!w) places.set(t, (w = { hs: headOf(t), j: joints(t) }));
  return w;
};
/** Where the lips part, in the head's units: height and how far ahead. The corner lies under the eye's back edge, so that it gapes. */
const LIP: [YZ, YZ] = [[-0.012, 0.058], [-0.017, 0.262]];
const TAIL = { sit: 62, sitRound: 100, lie: -12, curl: 6 };

/** The quills of its neck: flat blades that lie back, the longest over the withers' front. */
function quills(k: Kit): void {
  const much = k.b('quills'), mane = k.opt('crest') === 'mane';
  if (much < 0.05) return;
  const n1 = k.j('Neck1'), n3 = k.j('Neck3'), bl = k.j('LeftBlade'), N = mane ? 7 : 6, rows = mane ? [0, 20, -20, 42, -42] : [0, 17, -17];
  for (const deg of rows) for (let i = 0; i < N; i++) {
    const f = (i + (deg ? 0.5 : 0)) / N, z = lerp(n3[2] + 0.02, bl[2] - 0.11, f), a = (deg * Math.PI) / 180, y = lerp(n3[1], n1[1], Math.min(1, f * 1.6)) - 0.02;
    const hit = k.flesh.hit([0, y, z], [Math.sin(a), Math.cos(a), 0], 0.5);
    if (!hit) continue;
    const len = 0.23 * much * (0.45 + 0.55 * Math.sin(Math.PI * Math.min(1, 0.18 + 0.8 * f))) * (deg ? (Math.abs(deg) > 25 ? 0.72 : 0.86) : 1), x = Math.sin(a), up = 0.78 - 0.3 * f;
    const p = (d: number, lift: number): [number, number, number] => [hit.x + x * d * 0.7, hit.y + d * lift, hit.z - d * 0.85];
    k.spike('quill', [[hit.x - x * 0.012, hit.y - 0.014, hit.z + 0.006], p(len * 0.5, up), p(len, up * 0.72)], 0.029 * (0.65 + 0.35 * much), k.skinAt(hit), { flat: 0.42, cols: 6, steps: 5, tip: 0.05 });
  }
}

registerSpecies({
  id: 'palejaw',
  label: 'Palejaw',
  about: 'A monster that hunts in a pack: a plate of bare bone for a face, jaws that open to behind the eyes, and quills laid back over high shoulders.',
  group: 'tales',
  plan: 'quadruped',
  scale: 1.22,
  sliders: {
    legs: { label: 'Legs', min: 0.7, max: 1.25 },
    trunk: { label: 'Length', min: 0.8, max: 1.2 },
    bulk: { label: 'Bulk', min: 0.7, max: 1.6 },
    neck: { label: 'Neck', min: 0.6, max: 1.4 },
    head: { label: 'Head', min: 0.75, max: 1.4 },
    ears: { label: 'Ears', min: 0.5, max: 2 },
    paws: { label: 'Paws', min: 0.7, max: 1.6 },
    tail: { label: 'Tail', min: 0.4, max: 1.2 },
    quills: { label: 'Quills', min: 0, max: 2 },
    fur: { label: 'Fur', min: 0, max: 1.6 },
  },
  options: {
    crest: { label: 'Crest', values: ['ridge', 'mane'] },
    horns: { label: 'Horns', values: ['none', 'swept'] },
    scar: { label: 'Scar', values: ['none', 'across'] },
  },
  // `cold`: no blood in it. Its gums, its tongue and the bare skin of its belly are bluish
  patterns: ['barred', 'plain', 'cold'],
  shapedBy: ['pattern'],
  colors: { coat: '#6a5a50', dark: '#2c2625', bone: '#ece0c4', bare: '#b0695c', cold: '#7f93ad', flag: '#9a452c', quill: '#39302d', horn: '#cdbd98', eyes: '#f2b52c', earIn: '#8d5a50', gum: '#c4565c' },
  breeds: {
    grown: { label: 'Grown', about: 'One of the pack: a metre at the shoulder, made to run a straight line fast and to leap.' },
    yearling: { label: 'Yearling', about: 'Half grown and hunting already: all leg, narrow in the chest, with paws and ears it has yet to grow into, and hardly a quill.', size: 0.74, body: { legs: 1.13, trunk: 0.9, bulk: 0.76, neck: 0.92, head: 1.06, ears: 1.65, paws: 1.36, tail: 0.8, quills: 0.36, fur: 0.75 }, colors: { coat: '#a08462', dark: '#54433a', bone: '#e9dcc0', flag: '#b8693c', quill: '#6a5344' } },
    lead: { label: 'Lead', about: 'The one the others follow: a head taller, heavy in the neck, with horns swept back from the brow, a mane of pale quills and an old scar.', size: 1.4, body: { legs: 0.95, bulk: 1.32, neck: 0.96, head: 1.1, ears: 0.78, paws: 1.12, quills: 1.55, fur: 1.1 }, options: { crest: 'mane', horns: 'swept', scar: 'across' }, clips: attack('Leap', { ...ATTACKS.Leap, speed: 10.4 }), colors: { coat: '#3f383a', dark: '#1d191b', flag: '#b04a28', quill: '#d9cba8' } },
    young: { label: 'Young', about: 'Round and woolly, all head and paws. It keeps behind the others and runs.', size: 0.52, body: { legs: 0.86, trunk: 0.82, bulk: 1.18, neck: 0.72, head: 1.32, ears: 1.3, paws: 1.38, tail: 0.6, quills: 0, fur: 1.45 }, manner: { bow: 0.7 }, gaits: { gallop: { stride: 4, tip: 30, flex: [50, 34], curl: 48 }, slink: { carry: -0.36, curl: 18 } }, clips: { DieRunning: over('DieRunning', (p, t) => { /* (its long toes, bent under it, go through the ground) */ for (const id of ['FL', 'FR']) p.legs[id].free *= 1 - 0.8 * hold(t, 0.2, 0.34, 0.5, 0.75); }) }, colors: { coat: '#b59a76', dark: '#6b5646', bone: '#f1e7d0', flag: '#c07a48' } },
  },
  jawOpen: 9,
  lidShut: 104,
  channels: { eyeWhite: { kind: 'eye', color: '#2a1d18' }, quill: { kind: 'leather', color: 'quill' }, tongue: { kind: 'skin', color: 'gum' }, chill: { kind: 'skin', color: 'cold' }, claw: { kind: 'leather', color: '#26201e' } },
  manner: { neck: -6, head: -4, tail: 8, tailRun: 14, wag: 4, wagRate: 0.3, graze: 62, bow: 0.92 },
  gaits: { gallop: { stride: 4.75 }, trot: { stride: 2.4 }, slink: { stride: 2.08, lift: [0.11, 0.12], flex: [100, 16], curl: 30, carry: -0.46 } },

  skeleton: (t) => quadruped(joints(t)),

  flesh(k) {
    const f = k.flesh, w = k.b('bulk'), fur = k.b('fur'), hs = headOf(k.traits), fat = 0.008 * fur;
    f.cell = 0.0135;
    const [, by, bz] = k.j('Body'), [, ly, lz] = k.j('Loin'), [, hy, hz] = k.j('Hips'), [, cy] = k.j('Chest'), [, sy, sz] = k.j('LeftUpperArm'), [, ey] = k.j('LeftForearm'), [, wy, wz] = k.j('LeftBlade');
    // a keel of a chest to below the elbows, and hardly a waist behind it
    const keel = Math.min(cy - 0.13, ey - 0.004) - fat, deep = (top: number, low: number): [number, number] => [(top + low) / 2, (top - low) / 2], [y1, r1] = deep(by + 0.088 * w + fat, lerp(keel, by - 0.1, 0.42)), [y2, r2] = deep(wy + 0.062 * w + fat, keel), [y3, r3] = deep(cy + 0.13, keel + 0.05);
    f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.05, keys: [
      { p: [0, hy - 0.035, hz - 0.135], r: [0.055 * w, 0.072] },
      { p: [0, hy - 0.02, hz - 0.03], r: [0.096 * w + fat, 0.098 + fat, 0.106] },
      { p: [0, ly + 0.002, lz], r: [0.071 * w + fat, 0.078 * w + fat, 0.072 * w + fat] },
      { p: [0, y1, bz + 0.02], r: [0.1 * w + fat, r1] },
      { p: [0, y2, wz - 0.06], r: [0.12 * w + fat, r2] },
      { p: [0, y3, sz - 0.03], r: [0.099 * w + fat, r3] },
      { p: [0, sy + 0.06, sz + 0.035], r: [0.055 * w, 0.075] },
    ] });
    const n = [1, 2, 3].map((i) => k.j(`Neck${i}`)), h = k.local('Head', hs);
    f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'], k: 0.05, keys: [
      { p: [0, n[0][1] - 0.045, n[0][2] - 0.09], r: [0.106 * w + fat, 0.13 * lerp(1, w, 0.45), 0.155 * lerp(1, w, 0.3)] },
      { p: [0, n[0][1] - 0.03, n[0][2] + 0.01], r: [0.1 * w + fat, 0.118 * lerp(1, w, 0.6), 0.138 * lerp(1, w, 0.4)] },
      { p: [0, n[1][1] - 0.02, n[1][2] + 0.01], r: [0.088 * w + fat, 0.096 * lerp(1, w, 0.6), 0.112 * lerp(1, w, 0.4)] },
      { p: [0, n[2][1] - 0.012, n[2][2] + 0.005], r: [0.07 * w + fat, 0.076 * lerp(1, w, 0.5), 0.088] },
      { p: h(0, 0.022, 0.012), r: [0.058 * hs, 0.05 * hs] },
    ] });
    // the skull is a wedge; the plate lies on it like a roof with eaves, over the eyes and down to the lip
    f.ball({ part: 'head', bone: 'Head', at: h(0, 0.036, 0.036), r: [0.068 * hs, 0.052 * hs, 0.08 * hs], k: 0.028 * hs });
    f.tube({ part: 'muzzle', bones: ['Head'], k: 0.02 * hs, e: 2.6, cap: 0.6, keys: [
      { p: h(0, 0.026, 0.065), r: [0.053 * hs, 0.042 * hs] },
      { p: h(0, 0.02, 0.13), r: [0.0415 * hs, 0.034 * hs] },
      { p: h(0, 0.012, 0.2), r: [0.034 * hs, 0.027 * hs] },
      { p: h(0, 0.008, 0.248), r: [0.0305 * hs, 0.024 * hs] },
    ] });
    f.tube({ part: 'mask', bones: ['Head'], k: 0.005 * hs, e: 3.2, cap: 0.55, keys: [
      { p: h(0, 0.076, -0.02), r: [0.03 * hs, 0.013 * hs] },
      { p: h(0, 0.083, 0.03), r: [0.066 * hs, 0.021 * hs] },
      { p: h(0, 0.08, 0.09), r: [0.066 * hs, 0.0225 * hs] },
      { p: h(0, 0.06, 0.145), r: [0.046 * hs, 0.021 * hs] },
      { p: h(0, 0.044, 0.205), r: [0.038 * hs, 0.0195 * hs] },
      { p: h(0, 0.028, 0.262), r: [0.033 * hs, 0.021 * hs] },
    ] });
    f.tube({ part: 'jaw', bones: ['Jaw'], k: 0.014 * hs, e: 2.6, cap: 0.75, keys: [
      { p: h(0, -0.014, 0.024), r: [0.053 * hs, 0.034 * hs] },
      { p: h(0, -0.034, 0.1), r: [0.042 * hs, 0.029 * hs] },
      { p: h(0, -0.038, 0.18), r: [0.033 * hs, 0.0235 * hs] },
      { p: h(0, -0.036, 0.238), r: [0.029 * hs, 0.0215 * hs] },
    ] });
    f.both(() => {
      // the muscle that shuts such a jaw
      f.ball({ part: 'head', bone: 'Head', at: h(0.05, 0.006, 0.026), r: [0.03 * hs, 0.05 * hs, 0.04 * hs], k: 0.022 * hs });
      f.dig({ cut: 'socket', at: h(0.053, 0.047, 0.112), r: 0.0165 * hs, k: 0.007 * hs });
      f.crease([h(0.055, 0.03, 0.085), h(0.046, 0.018, 0.14), h(0.036, 0.012, 0.215)], 0.007 * hs, 0.0035 * hs);
      // a split in the plate from the brow to the side of the nose
      f.crease([h(0.03, 0.105, 0.05), h(0.026, 0.094, 0.1), h(0.03, 0.074, 0.14)], 0.006 * hs, 0.004 * hs, 'mask');
      f.dig({ cut: 'nostril', at: h(0.017, 0.031, 0.283), r: [0.0055 * hs, 0.009 * hs, 0.012 * hs], k: 0.003 * hs });
    });
    f.crease([h(0, 0.108, 0.02), h(0, 0.103, 0.09), h(0, 0.083, 0.145), h(0, 0.066, 0.21)], 0.009 * hs, -0.0055 * hs, 'mask');
    f.mouth({ corner: h(0, ...LIP[0]), tip: h(0, ...LIP[1]), open: 9, gap: 0.005 * hs });

    legs(k, { u: 1.34 * (0.85 + 0.15 * w), paw: 1.22 * k.b('paws'), bulk: w, fat });
    // the ribs show where there is little fur over them
    if (fur < 1.2) f.both(() => { for (let i = 0; i < 4; i++) { const z = bz + 0.075 - 0.042 * i; f.crease([[0.07 * w, by + 0.045, z + 0.016], [0.115 * w, by - 0.02, z], [0.085 * w, by - 0.095, z - 0.006]], 0.011, 0.0042 * (1.3 - fur), 'trunk'); } });
    f.finer('y', 0, 0.075, 1.7);
    f.finer('y', h(0, -0.06, 0)[1], h(0, 0.115, 0)[1], 1.9);
    f.finer('z', h(0, 0, 0.04)[2], h(0, 0, 0.29)[2], 1.7);

    const tail = k.skel.roles.tail, end = k.j(tail[tail.length - 1]);
    f.limb('tail', 0.025, () => f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.02, keys: [
      { p: [0, hy + 0.005, hz - 0.085], r: 0.046 },
      ...tail.map((b, i) => ({ p: k.j(b), r: lerp(0.036, 0.0155, i / tail.length) + 0.2 * fat })),
      { p: [0, end[1] - 0.008, end[2] - 0.075 * k.b('tail')], r: 0.012 },
    ] }));
  },

  paint(p, c, t) {
    const { hs, j } = placed(t), [hy, hz] = j.head, cold = t.pattern === 'cold', bare = cold ? c.cold : c.bare, fore = p.part === 'foreleg', leg = fore || p.part === 'hindleg', paw = p.part === 'paw', tail = p.part === 'tail', trunk = p.part === 'trunk', neck = p.part === 'neck';
    const X = Math.abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs, face = p.part === 'head' || p.part === 'muzzle' || p.part === 'jaw', out = p.nx * p.side, j1 = face || p.part === 'mask' ? 0 : jag(p, 0.08, t.seed);
    if (p.part === 'mask') {
      // bone: worn pale along its ridge, stained at the seams and dark under its eaves
      p.set(c.bone).mix(c.coat, 0.3 * edge(noise(p.x, p.y, p.z, 0.05 * hs, 7), 0.62, 0.1)).mix(c.dark, 0.75 * edge(-p.ny, 0.25, 0.3)).mix(c.dark, 0.5 * (1 - edge(Z, -0.008, 0.016)));
      if (t.options.scar === 'across' && p.x > -0.03 * hs) p.mix(c.dark, 0.9 * (1 - edge(Math.abs(Z - 0.105 + 0.9 * (p.x / hs - 0.02)), 0.0042, 0.003)) * edge(p.x / hs, -0.028, 0.01));
    } else if (face) {
      p.set(c.dark).mix(c.coat, 0.55 * (1 - edge(Z, 0.05, 0.05))).mix(bare, 0.5 * (1 - edge(Math.hypot(X - 0.053, Y - 0.04, Z - 0.112), 0.026, 0.008)));
      // the gums show along the lip
      const lip = lerp(LIP[0][0], LIP[1][0], (Z - LIP[0][1]) / (LIP[1][1] - LIP[0][1]));
      p.mix(bare, 0.85 * (1 - edge(Math.abs(Y - lip), 0.008, 0.004)) * edge(Z, LIP[0][1] - 0.004, 0.01));
    } else {
      const back = lerp(j.hips[0] + 0.07, j.fore.blade[0] + 0.05, Math.min(1, Math.max(0, (p.z - j.hips[1]) / (j.fore.blade[1] - j.hips[1])))), high = (p.y - j.fore.elbow[0]) / (back - j.fore.elbow[0]), down = leg ? 1 - p.y / (fore ? j.fore.elbow[0] : j.hind.knee[0]) : 0;
      p.set(c.coat);
      if (trunk || neck || leg) p.mix(c.dark, 0.9 * edge(high + 0.24 * j1, neck ? 0.86 : 0.8, 0.05));
      // bars that lean forward as they come down: they too point to where it goes
      if (t.pattern !== 'plain' && (trunk || (leg && down < 0.1))) p.mix(c.dark, 0.85 * stripes(p, p.z - 0.55 * Math.abs(high - 0.85) * 0.3, 0.082, 0.36, 0.35, t.seed) * edge(high, 0.3, 0.12));
      if (tail) p.mix(c.dark, 0.9 * edge(p.round + 34 * j1, 25, 8)).mix(c.flag, edge(p.s + 0.06 * j1, 0.6, 0.03));
      if (leg) p.mix(c.dark, 0.88 * edge(down + 0.14 * j1, 0.3, 0.05));
      if (paw) p.set(c.dark);
      // the bare skin of the belly, the groin and the armpits
      p.mix(bare, trunk ? 0.9 * (1 - edge(high + 0.1 * j1, 0.13, 0.06)) * (1 - edge(p.z, j.fore.elbow[1] - 0.01, 0.05)) : leg ? 0.7 * edge(-out, 0.45, 0.3) * (1 - edge(down, 0.05, 0.1)) : 0);
    }
    if (p.cut === 'mouth' && (Z > LIP[1][1] || X > lerp(0.046, 0.026, (Z - LIP[0][1]) / 0.2))) (p.cut = null), p.set(bare);
    if (p.on === 'ear') p.set(c.dark).mix(c.coat, 0.35);
    if (p.on === 'earIn') p.set(cold ? c.cold : c.earIn);
    if (p.on === 'flag') p.set(c.flag);
  },

  under: { body: { quills: 0 } },
  parts(k) {
    const hs = headOf(k.traits), h = k.local('Head', hs), fur = k.b('fur'), big = k.b('ears'), cold = k.traits.pattern === 'cold';
    eyes(k, { at: h(0.05, 0.046, 0.108), r: 0.0165 * hs, dir: [0.62, 0.02, 1], iris: 0.95, pupil: 0.3, shape: 'slit', lid: 30, slant: -24 });
    const e = (x: number, y: number, z: number) => h(0.054 + x * big, 0.066 + y * big, 0.002 + z * big);
    k.ear({ line: [h(0.05, 0.056, 0.006), e(0.016, 0.028, -0.042), e(0.032, 0.05, -0.112)], face: [0.85, 0.1, 0.55], wide: (v) => 0.027 * big * hs * Math.pow(1 - v, 0.55) * (0.7 + 0.9 * v), cup: 0.6, thick: 0.011 * hs });
    // teeth like a trap's: long ones with room between them, in two rows that pass each other
    const up = [h(0.0275, -0.013, 0.25), h(0.031, -0.0125, 0.16), h(0.044, -0.009, 0.078)], low = [h(0.023, -0.0225, 0.24), h(0.0275, -0.0225, 0.155), h(0.039, -0.018, 0.08)];
    k.teeth(up, 8, (f) => hs * (f < 0.1 ? 0.02 : f < 0.24 ? 0.0075 : 0.0115 - 0.005 * f), [0, -1, 0], 'Head');
    k.teeth(low, 7, (f) => hs * (f < 0.1 ? 0.0165 : 0.0105 - 0.004 * f), [0, 1, 0], 'Jaw');
    k.teeth([h(0.004, -0.0135, 0.262), h(0.018, -0.0135, 0.257)], 2, 0.008 * hs, [0, -1, 0], 'Head');
    k.teeth([h(0.004, -0.0235, 0.252), h(0.016, -0.0235, 0.247)], 2, 0.007 * hs, [0, 1, 0], 'Jaw');
    k.cord(cold ? 'chill' : 'tongue', [h(0, -0.017, 0.045), h(0, -0.0205, 0.14), h(0, -0.0225, 0.222)], [0.0045 * hs, 0.02 * hs], k.on('Jaw'));
    pawClaws(k, 1.34 * 1.22 * k.b('paws'), 0.024);
    quills(k);
    if (k.opt('horns') === 'swept') k.sides((s) => k.spike('horn', [h(0.042 * s, 0.085, 0.055), h(0.068 * s, 0.132, 0.02), h(0.092 * s, 0.158, -0.055), h(0.088 * s, 0.196, -0.125)], 0.0175 * hs, k.on('Head'), { rings: 7, cols: 9 }));
    const o = { wide: 0.028, gap: 0.045, rise: 0.2, droop: 0.1, thick: 0.42, points: 4, vary: 0.4 }, L = (v: number) => v * (0.35 + 0.65 * fur);
    if (fur > 0.15) {
      k.shag((q) => (q.part === 'neck' && q.s > 0.1 && q.s < 0.8 && q.round < 20 ? 0.75 : 0), { ...o, len: L(0.07), way: () => [0, -1, -0.7] });
      k.shag((q) => ((q.part === 'hindleg' && q.s < 0.4 && q.n.z < -0.35) || (q.part === 'foreleg' && q.s > 0.2 && q.s < 0.48 && q.n.z < -0.5) ? 0.9 : 0), { ...o, len: L(0.065), wide: 0.023, way: () => [0, -1, -0.4] });
      if (fur > 1.2) k.shag((q) => (q.part === 'trunk' && q.round > -30 ? 0.8 : 0), { ...o, len: L(0.055), way: () => [0, -0.35, -1] });
    }
    // the flag at the end of its tail
    const tail = k.skel.roles.tail, T = k.b('tail');
    tail.slice(-4).forEach((b, i) => { const q = k.j(b); for (const [x, y] of [[0, 1], [0.9, 0.35], [-0.9, 0.35], [0.6, -0.7], [-0.6, -0.7]]) k.lock([q[0] + 0.008 * x, q[1] + 0.008 * y, q[2] - 0.02], [0.42 * x, 0.42 * y, -1], { len: (0.13 + 0.022 * i) * T, wide: 0.036 * (0.6 + 0.4 * T), thick: 0.4, points: 5, skin: k.on(b), on: 'flag', flat: [y, -x, 0] }); });
  },

  clips: {
    ...canidClips(TAIL),
    ...fights(['Bite', 'Lunge', 'Leap', 'Charge']),
    // its mouth is its weapon: it opens further than any other's
    ...attack('Bite', { ...ATTACKS.Bite, wind: (p, k, a) => (ATTACKS.Bite.wind(p, k, a), p.jaw(16 * k)), strike: (p, t, a) => (ATTACKS.Bite.strike(p, t, a), p.jaw(16 * (1 - ramp(t, 0, 0.1)) + 14 * hold(t, 0.02, 0.06, 0.09, 0.13))) }),
    PackHowl: own('Call the pack', 'voice', 3, false, (p, t, _u, a) => {
      carried(p, a);
      // a breath with the head drawn in, then up and back with the throat open, quills on end; two seconds of it, and down again
      const breath = hold(t, 0.05, 0.3, 0.36, 0.6), k = keys(t, [[0.3, 0], [0.66, 1.06], [0.85, 0.98], [2.4, 1.02], [2.9, 0.06], [3, 0]]), note = hold(t, 0.48, 0.64, 2.35, 2.6);
      p.neck({ up: -16 * breath + 44 * k }).head({ up: -10 * breath + 28 * k + 0.8 * wave(t * 7) * note, tilt: 3 * wave(t * 0.7) * note });
      p.y += -0.05 * breath + 0.02 * k;
      p.up += -3 * breath + 7 * k;
      p.z -= 0.06 * k;
      p.spine({ arch: 9 * breath - 10 * k });
      p.shift('F', { out: 0.05 * k });
      p.jaw(8 * breath + 34 * note + 3 * wave(t * 5) * note);
      p.ears({ back: 26 * k });
      p.tail({ up: 20 * k + 4 * wave(t * 3) * note });
      p.blink(0.6 * note);
    }, { marks: { howl: 0.56, end: 2.4 }, tempo: false }),
    // (its haunch is broad: it lies on it, not in the ground)
    Die: over('Die', (p, t, u) => { p.sink -= 0.022 * ramp(t, 0.3, 0.9) + 0.006 * Math.sin(Math.PI * u); p.leg('HR', { splay: -15 * ramp(t, 0.1, 0.8) }); }),
    Dead: over('Dead', (p) => { p.sink -= 0.022; p.leg('HR', { splay: -15 }); }),
    Sneak: over('Sneak', (p, _t, _u, a) => { p.neck({ up: -10 }).head({ up: 8 }); p.tail({ up: -8 - 0.3 * (a.manner.tail ?? 0) }); }),
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.02 && y > k.j('Head')[1] - 0.12 ? 2 : 1),
});
