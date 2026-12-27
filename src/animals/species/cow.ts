import { fights } from '../clips/fight';
import '../clips/quadruped';
import { Matrix4, Vector3 } from 'three';
import { sweep } from '../../core/builder';
import { hash, lerp } from '../../core/math';
import { box, lathe } from '../../core/prims';
import { curve, Kit, turned } from '../kit';
import { cloud, edge, noise, patches, spots } from '../paint';
import { quadruped, QuadJoints, shaped, V3 } from '../skel';
import { carried, QUADRUPED, wag } from '../clips/quadruped';
import { stride } from '../gait';
import { APose, blinks, hold, keys, ramp, ring, wave } from '../pose';
import { AnimalClip, ClipContext, ClipKind, registerSpecies, Traits, WearDef } from '../types';
import { backLine, buckle } from '../wear';

/** The head is drawn along its own line: `up` off the brow, `along` to the muzzle, which points this much down as it stands. */
const PITCH = (40 * Math.PI) / 180, CP = Math.cos(PITCH), SP = Math.sin(PITCH), TILT: V3 = [40, 0, 0];
type Local = (x: number, up: number, along: number) => V3;
const frame = ([jx, jy, jz]: V3, s: number): Local => (x, up, along) => [jx + x * s, jy + (up * CP - along * SP) * s, jz + (up * SP + along * CP) * s];

/** The left eye and the end of the muzzle in the head's measures; `muzzle` stretches what lies ahead of the eyes. */
const EYE: V3 = [0.079, 0.045, 0.112], TIP = 0.318;
const alongAt = (v: number, muzzle: number): number => (v < 0.12 ? v : 0.12 + (v - 0.12) * muzzle);

/** A dairy cow's bones as she stands, in units of 1.55 m: 0.92 at the withers. The kin are these with other proportions. */
const HEAD: [number, number] = [0.9, 0.645];
function joints(t: Traits): QuadJoints {
  const b = t.body, ridge = t.options.hump === 'ridge' ? b.hump : 0, h = frame([0, ...HEAD], 1), low = 0.18 * ridge;
  const at = (y: number, z: number, k: number): [number, number] => [y - low * k, z + 0.02 * ridge * k], hd = at(HEAD[0], HEAD[1], 1), H = (p: V3): V3 => [p[0], p[1] - low, p[2] + 0.02 * ridge], ear = earLine(t).map(([x, u, a]) => H(h(x, u, a)));
  return {
    body: [0.76, 0], loin: [0.785, -0.16], hips: [0.79, -0.33], chest: [0.745, 0.16],
    neck: [at(0.765, 0.32, 0.1), at(0.804, 0.435, 0.4), at(0.857, 0.54, 0.75)], head: hd, jaw: [H(h(0, -0.012, 0.075))[1], H(h(0, -0.012, 0.075))[2]],
    tail: [[0.875, -0.475], [0.8, -0.545], [0.68, -0.562], [0.55, -0.565], [0.42, -0.562], [0.3, -0.556], [0.19, -0.55]],
    fore: { x: 0.128, foot: 0.12, blade: [0.84, 0.23], shoulder: [0.6, 0.36], elbow: [0.475, 0.25], wrist: [0.275, 0.272], ball: [0.085, 0.262] },
    hind: { x: 0.135, foot: 0.135, hip: [0.7, -0.36], knee: [0.505, -0.25], hock: [0.305, -0.465], ball: [0.085, -0.43] },
    eye: H(h(...EYE)), ear,
  };
}
/** The ear in the head's own measures: out to the side under the horns, or hanging. */
function earLine(t: Traits): V3[] {
  const e = t.body.ears;
  return t.options.ears === 'hanging' ? [[0.082, 0.052, 0.028], [0.082 + 0.045 * e, 0.045, 0.045], [0.082 + 0.075 * e, 0.045 - 0.06 * e, 0.075 + 0.04 * e], [0.082 + 0.07 * e, 0.045 - 0.12 * e, 0.09 + 0.09 * e]] : [[0.08, 0.058, 0.02], [0.08 + 0.07 * e, 0.064, 0.012], [0.08 + 0.17 * e, 0.05, 0.022]];
}
/** How big its head is drawn: more than life. */
const headOf = (t: Traits): number => 1.17 * t.body.head * (1 + 0.18 * t.toon);
const headAt = (k: Kit): Local => frame(k.j('Head'), headOf(k.traits));

registerSpecies({
  id: 'cow',
  label: 'Cow',
  about: 'Cattle and their kin, from a dairy cow to a bison.',
  group: 'farm',
  plan: 'quadruped',
  scale: 1.55,
  sliders: {
    legs: { label: 'Legs', min: 0.6, max: 1.3 },
    trunk: { label: 'Length', min: 0.75, max: 1.25 },
    bulk: { label: 'Bulk', min: 0.7, max: 1.5 },
    neck: { label: 'Neck', min: 0.7, max: 1.3 },
    head: { label: 'Head', min: 0.75, max: 1.4 },
    muzzle: { label: 'Muzzle', min: 0.6, max: 1.25 },
    horns: { label: 'Horns', min: 0.4, max: 1.6 },
    ears: { label: 'Ears', min: 0.6, max: 1.6 },
    hump: { label: 'Hump', min: 0, max: 1.5, def: 0 },
    dewlap: { label: 'Dewlap', min: 0, max: 2 },
    udder: { label: 'Udder', min: 0, max: 1.4, def: 0 },
    tail: { label: 'Tail', min: 0.5, max: 1.3 },
    fur: { label: 'Fur', min: 0, max: 1.6, def: 0 },
  },
  options: {
    horns: { label: 'Horns', values: ['short', 'none', 'long', 'swept', 'wide', 'lyre'] },
    ears: { label: 'Ears', values: ['level', 'hanging'] },
    hump: { label: 'Hump', values: ['lump', 'ridge'] },
    coat: { label: 'Long hair', values: ['all over', 'skirt', 'front', 'mop'] },
  },
  patterns: ['patches', 'plain', 'mealy', 'shaded', 'whiteface', 'belted', 'speckled'],
  colors: { coat: '#f3eee2', dark: '#2b2826', light: '#f3eee2', eyes: '#3b2415', nose: '#e0a59c', earIn: '#d9a99b', horn: '#dccfae', hornTip: '#5a4c40', hoof: '#4d4138', udder: '#e8b0a4', mouth: '#4c2327', tongue: '#cf7d7c' },
  breeds: {
    dairy: { label: 'Dairy cow', about: 'Black and white, all hips and ribs, with a big udder.', body: { udder: 1 } },
    alpine: { label: 'Alpine cow', about: 'Brown, with a pale ring round a dark muzzle: a mountain cow, sturdy and round.', size: 0.94, body: { legs: 0.92, bulk: 1.12, head: 1.05, ears: 1.2, udder: 0.75, horns: 0.95 }, pattern: 'mealy', colors: { coat: '#94694a', dark: '#4f382a', light: '#ecdcc0', nose: '#33292a', earIn: '#ead7ba', hornTip: '#2f2825' } },
    bull: { label: 'Bull', about: 'A neck like a wall, small eyes, and no patience.', size: 1.1, body: { bulk: 1.5, hump: 0.7, dewlap: 1.4, neck: 0.92, head: 1.08, muzzle: 0.82, ears: 0.8, horns: 1.2, legs: 0.9, fur: 0.45 }, options: { hump: 'ridge', coat: 'mop' }, pattern: 'shaded', colors: { coat: '#54321f', dark: '#241a18', light: '#84583f', nose: '#2f2624', horn: '#d8c9a2', hornTip: '#2d2623' }, manner: { neck: -4, head: 2 } },
    beef: { label: 'Beef cow', about: 'Low, square and red with a white face, and no horns.', size: 0.96, body: { bulk: 1.35, legs: 0.82, neck: 0.85, trunk: 1.04, dewlap: 1.15, udder: 0.45, fur: 0.4, muzzle: 0.86 }, options: { horns: 'none', coat: 'mop' }, pattern: 'whiteface', colors: { coat: '#833c26', dark: '#4f2216', light: '#f2e8d8', nose: '#dc9f92' } },
    highland: { label: 'Highland', about: 'A long red coat, a fringe over its eyes and horns as wide as a gate.', size: 0.88, body: { fur: 1.25, legs: 0.86, bulk: 1.15, head: 1.05, muzzle: 0.85, ears: 1.05, dewlap: 0.6 }, options: { horns: 'long' }, pattern: 'plain', colors: { coat: '#955733', dark: '#64351f', light: '#c08b59', nose: '#d29a88', horn: '#e4d8b8', hornTip: '#6a5442', earIn: '#c98a5a' } },
    longhorn: { label: 'Longhorn', about: 'Rangy and flecked, with horns that need a street of their own.', size: 1.02, body: { legs: 1.06, bulk: 0.88, trunk: 1.05, dewlap: 1.1 }, options: { horns: 'wide' }, pattern: 'speckled', colors: { coat: '#efe6d4', dark: '#9c4c28', light: '#efe6d4', nose: '#c98d7c', horn: '#eae0c6', hornTip: '#4b3d33' } },
    zebu: { label: 'Zebu', about: 'Silver grey, a lump on its shoulders, a deep dewlap and hanging ears.', size: 0.98, body: { bulk: 0.92, legs: 1.08, hump: 1, dewlap: 1.9, ears: 1.25, head: 0.98, muzzle: 1.08 }, options: { ears: 'hanging', horns: 'lyre' }, pattern: 'shaded', colors: { coat: '#dcd7cc', dark: '#7d766d', light: '#f3efe6', nose: '#35302f', earIn: '#d8b3a4', horn: '#8b8073', hornTip: '#332d2b', hoof: '#2f2a28' } },
    buffalo: { label: 'Water buffalo', about: 'Slate-skinned, broad and low, its horns swept back along its neck.', size: 1.02, body: { bulk: 1.25, legs: 0.8, hump: 0.25, dewlap: 0.35, neck: 1.05, ears: 1.05, head: 1.04, muzzle: 1.08, horns: 1.05 }, options: { horns: 'swept', hump: 'ridge' }, pattern: 'plain', colors: { coat: '#605f64', dark: '#323136', light: '#98938f', nose: '#232226', earIn: '#8d8686', horn: '#5a5552', hornTip: '#2b2829', hoof: '#26242a', eyes: '#2c1c14' }, manner: { neck: -10, head: 10 } },
    bison: { label: 'Bison', about: 'A mountain of shoulders with a beard, on slim hindquarters.', size: 1.18, body: { bulk: 1.2, hump: 1.25, dewlap: 0.3, legs: 0.86, head: 1.18, muzzle: 0.8, ears: 0.7, horns: 0.85, neck: 0.8, tail: 0.65, fur: 1 }, options: { hump: 'ridge', coat: 'front' }, pattern: 'shaded', colors: { coat: '#7a5338', dark: '#33241c', light: '#ab8056', nose: '#231d1c', earIn: '#5a4030', horn: '#3d3632', hornTip: '#1f1b1a', hoof: '#211d1c' }, manner: { neck: -6 } },
    yak: { label: 'Yak', about: 'A skirt of hair to the ground, a horse\'s tail and mountain lungs.', size: 0.98, body: { bulk: 1.2, hump: 0.75, legs: 0.82, dewlap: 0.3, fur: 1.2, head: 1.04, muzzle: 0.82, ears: 0.8, neck: 0.9 }, options: { hump: 'ridge', horns: 'long', coat: 'skirt' }, pattern: 'shaded', colors: { coat: '#3a302c', dark: '#1e1917', light: '#b9ab98', nose: '#b9aaa0', earIn: '#54453d', horn: '#cfc6b0', hornTip: '#3a332f', hoof: '#1f1b1a' } },
    calf: { label: 'Calf', about: 'All legs, ears and eyes, a few weeks old.', size: 0.56, body: { legs: 1.18, trunk: 0.8, bulk: 0.82, neck: 0.85, head: 1.36, muzzle: 0.7, ears: 1.3, dewlap: 0.15, tail: 0.8 }, options: { horns: 'none' }, pattern: 'mealy', colors: { coat: '#bd8757', dark: '#7f5233', light: '#f1e0c2', nose: '#4a3632', earIn: '#ecc9ae' }, manner: { tempo: 1.35 } },
  },
  jawOpen: 8,
  manner: { neck: -6, head: 3, tail: 0, tailRun: 88, wag: 8, wagRate: 0.35, graze: 38, tempo: 0.9 },
  gaits: {
    walk: { time: 1.28, stride: 1.36, lift: [0.13, 0.1], nod: { much: 5, times: 2, at: 0.05 }, roll: 3, sway: 0.035 },
    trot: { time: 0.74, stride: 1.9, down: 0.46, lift: [0.19, 0.15], bob: { much: 0.035, times: 2, at: 0.46 }, roll: 2.4 },
    canter: { time: 0.6, stride: 2.5, arch: { much: 5, at: 0 }, pitch: { much: 8, at: 0.05 }, lift: [0.26, 0.2] },
    // a stiff back: it rocks where a dog's bends
    gallop: { time: 0.46, stride: 3.5, down: 0.24, arch: { much: 9, at: 0.93 }, pitch: { much: 10, at: 0.14 }, lift: [0.34, 0.27] },
  },
  clips: CLIPS(),
  wear: THINGS(),

  skeleton(t) {
    const b = t.body, s = quadruped(shaped(joints(t), { legs: b.legs, trunk: b.trunk, neck: b.neck, tail: b.tail, head: headOf(t), wide: 0.7 + 0.3 * b.bulk }));
    const n1 = s.j('Neck1'), el = s.j('LeftForearm'), hp = s.j('Hips');
    s.bone('Dewlap', 'Neck1', [0, (n1[1] + el[1]) / 2 + 0.05, n1[2] + 0.06]);
    s.bone('Udder', 'Hips', [0, hp[1] - 0.33, hp[2] + 0.07]);
    const h = frame(s.j('Head'), headOf(t));
    s.bone('Tongue', 'Jaw', h(0, -0.036, alongAt(0.18, b.muzzle))).bone('Tongue2', 'Tongue', h(0, -0.037, alongAt(0.25, b.muzzle)));
    return s;
  },

  flesh(k) {
    const f = k.flesh, w = k.b('bulk'), hs = headOf(k.traits), mz = k.b('muzzle'), h = headAt(k), ridge = k.opt('hump') === 'ridge' ? k.b('hump') : 0, lump = k.opt('hump') === 'lump' ? k.b('hump') : 0;
    // (how much of its bones shows: a heavy beast has them under meat)
    const lean = Math.max(0, Math.min(1, 1.85 - w)), fat = Math.max(0, w - 1), fur = k.b('fur'), wide = 0.52 + 0.48 * w, stern = wide * (1 - 0.13 * ridge);
    // (what lies under long hair can be coarser)
    f.cell = 0.0148 + (k.opt('coat') === 'mop' ? 0 : 0.0022 * Math.min(1, fur));
    const [, by, bz] = k.j('Body'), [, ly, lz] = k.j('Loin'), [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest'), [, sy, sz] = k.j('LeftUpperArm'), deep = 0.7 + 0.3 * w;
    // the trunk: a box. One straight line from the withers to the tail, a barrel under it, a square stern
    f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.05, e: 2.7, cap: 0.55, keys: [
      { p: [0, hy - 0.06, hz - 0.18], r: [0.085 * stern, 0.12, 0.1] },
      { p: [0, hy - 0.08, hz - 0.08], r: [0.155 * stern, 0.183, 0.16] },
      { p: [0, ly - 0.08, lz - 0.08], r: [0.19 * stern, 0.196, 0.22 * deep] },
      { p: [0, by - 0.07, bz - 0.07], r: [0.23 * wide, 0.2, 0.285 * deep] },
      { p: [0, by - 0.07, bz + 0.07], r: [0.222 * wide, 0.205, 0.29 * deep] },
      { p: [0, cy - 0.05, cz + 0.05], r: [0.18 * wide, 0.205, 0.275 * deep] },
      { p: [0, cy - 0.055, cz + 0.17], r: [0.12 * wide, 0.165, 0.22 * deep] },
    ] });
    // the brisket between the forelegs
    f.ball({ part: 'trunk', bone: 'Chest', at: [0, sy - 0.06, sz + 0.01], r: [0.095 * wide, 0.1 * deep, 0.09], k: 0.07 });
    const n = [1, 2, 3].map((i) => k.j(`Neck${i}`));
    if (ridge) {
      // the shoulders of a bull and a bison: a mountain over the forelegs that runs out along the back
      f.tube({ part: 'hump', bones: ['Loin', 'Body', 'Chest', 'Neck1', 'Neck2'], k: 0.07, keys: [
        { p: [0, ly + 0.02, lz - 0.02], r: [0.07 * wide, 0.085, 0.1] },
        { p: [0, by + 0.05, bz + 0.0], r: [0.1 * wide, 0.095 + 0.055 * ridge, 0.12] },
        { p: [0, cy + 0.05, cz - 0.02], r: [0.125 * wide, 0.12 + 0.125 * ridge, 0.18] },
        { p: [0, cy + 0.035, cz + 0.12], r: [0.115 * wide, 0.12 + 0.105 * ridge, 0.18] },
        { p: [0, n[1][1] + 0.01, n[1][2] - 0.05], r: [0.085 * wide, 0.08 + 0.045 * ridge, 0.13] },
      ] });
    }
    // (a zebu's lump stands on the shoulders and leans back)
    if (lump) f.tube({ part: 'hump', bones: ['Chest'], k: 0.05, side: [1, 0, 0], keys: [
      { p: [0, cy + 0.12, cz + 0.09], r: [0.07 + 0.015 * lump, 0.1, 0.1] },
      { p: [0, cy + 0.16 + 0.05 * lump, cz + 0.055], r: [0.05 + 0.018 * lump, 0.06 + 0.025 * lump, 0.065 + 0.03 * lump] },
      { p: [0, cy + 0.17 + 0.1 * lump, cz + 0.02 - 0.015 * lump], r: [0.03 + 0.014 * lump, 0.034 + 0.015 * lump, 0.04 + 0.02 * lump] },
    ] });

    // the neck: deep and flat, hung low between the shoulders
    const thick = 1 + 0.75 * fat + 0.35 * ridge;
    f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'], k: 0.055, keys: [
      { p: [0, n[0][1] - 0.045, n[0][2] - 0.08], r: [0.108 * wide, 0.15 * thick, 0.21] },
      { p: [0, n[1][1] - 0.045, n[1][2] - 0.03], r: [0.082 * wide * thick, 0.12 * thick, 0.152] },
      { p: [0, n[2][1] - 0.035, n[2][2] - 0.005], r: [0.07 * wide * thick, 0.096 * thick, 0.112] },
      { p: h(0, 0.0, 0.015), r: [0.06 * hs, 0.072 * hs, 0.066 * hs] },
    ] });
    // the dewlap: a fold of skin from the throat to the brisket
    const dl = k.b('dewlap');
    if (dl > 0.05) f.tube({ part: 'dewlap', bones: ['Dewlap'], k: 0.03, keys: [
      { p: h(0, -0.085, 0.04), r: [0.022, 0.024] },
      { p: [0, n[2][1] - 0.125 - 0.022 * dl, n[2][2] + 0.0 + 0.01 * dl], r: [0.024, 0.035 + 0.012 * dl] },
      { p: [0, n[1][1] - 0.185 - 0.034 * dl, n[1][2] + 0.01 + 0.018 * dl], r: [0.026, 0.05 + 0.018 * dl] },
      { p: [0, sy - 0.03 - 0.055 * dl, sz + 0.07 + 0.022 * dl], r: [0.028, 0.052 + 0.018 * dl] },
      { p: [0, sy - 0.14 - 0.03 * dl, sz + 0.005], r: [0.03, 0.04 + 0.01 * dl] },
      { p: [0, sy - 0.16, sz - 0.06], r: [0.03, 0.03] },
    ] });

    // the head: a long wedge, flat and broad at the brow, square at the muzzle
    const m = (v: number) => alongAt(v, mz), tip = m(TIP), mw = 1.1 - 0.1 * mz;
    f.tube({ part: 'head', bones: ['Head'], k: 0.03 * hs, e: 2.8, cap: 0.6, keys: [
      { p: h(0, 0.02, 0.0), r: [0.076 * hs, 0.062 * hs, 0.066 * hs] },
      { p: h(0, 0.014, 0.085), r: [0.082 * hs, 0.06 * hs, 0.083 * hs] },
      { p: h(0, 0.008, m(0.18)), r: [0.064 * hs, 0.052 * hs, 0.076 * hs] },
      { p: h(0, 0.0, m(0.25)), r: [0.058 * hs * mw, 0.048 * hs, 0.057 * hs] },
    ] });
    f.ball({ part: 'muzzle', bone: 'Head', at: h(0, 0.0, tip - 0.04), r: [0.077 * hs * mw, 0.056 * hs, 0.05 * hs], turn: TILT, k: 0.03 * hs });
    f.ball({ part: 'muzzle', bone: 'Head', at: h(0, -0.052, tip - 0.058), r: [0.056 * hs * mw, 0.027 * hs, 0.044 * hs], turn: TILT, k: 0.018 * hs });
    // (the poll, a bolster between the horns)
    f.ball({ part: 'head', bone: 'Head', at: h(0, 0.077, 0.0), r: [0.06 * hs, 0.028 * hs, 0.036 * hs], turn: TILT, k: 0.03 * hs });
    f.both(() => {
      f.ball({ part: 'head', bone: 'Head', at: h(0.045, -0.03, 0.08), r: [0.037 * hs, 0.068 * hs, 0.07 * hs], turn: TILT, k: 0.03 * hs });
      f.ball({ part: 'head', bone: 'Head', at: h(0.068, 0.064, 0.105), r: [0.03 * hs, 0.019 * hs, 0.036 * hs], turn: TILT, k: 0.022 * hs });
      f.dig({ cut: 'socket', at: h(EYE[0] + 0.004, EYE[1], EYE[2] + 0.002), r: 0.021 * hs, k: 0.012 * hs });
      f.ball({ part: 'muzzle', bone: 'Head', at: h(0.046 * mw, 0.036, tip - 0.026), r: [0.022 * hs, 0.014 * hs, 0.022 * hs], turn: TILT, k: 0.016 * hs });
      // the bone under the eye and the edge of the cheek
      f.crease([h(0.088, 0.012, 0.13), h(0.068, 0.008, m(0.19)), h(0.06, 0.006, m(0.23))], 0.011 * hs, -0.0045 * hs);
      f.crease([h(0.085, -0.03, 0.035), h(0.082, -0.066, 0.09), h(0.07, -0.05, 0.145), h(0.066, -0.012, 0.16)], 0.011 * hs, 0.005 * hs);
      f.crease([h(0.07, 0.066, 0.075), h(0.05, 0.052, 0.06), h(0.075, 0.03, 0.055)], 0.012 * hs, 0.005 * hs);
    });
    f.mouth({ corner: h(0, -0.028, m(0.2)), tip: h(0, -0.032, tip + 0.01), open: 8, gap: 0.0058 * hs, sag: 0.006 * hs });

    f.both(() => {
      const [sh, el, wr, ba] = ['UpperArm', 'Forearm', 'Hand', 'Paw'].map((j) => k.j('Left' + j)), [hp, kn, ho, bt] = ['Thigh', 'Shin', 'Foot', 'Toe'].map((j) => k.j('Left' + j)), dry = 0.8 + 0.2 * w;
      f.limb('fore', 0.05, () => {
        f.tube({ part: 'foreleg', bones: ['LeftBlade', 'LeftUpperArm', 'LeftForearm', 'LeftHand', 'LeftPaw'], side: [1, 0, 0], k: 0.02, keys: [
          { p: [sh[0] * 0.92, sh[1] + 0.17, sh[2] - 0.1], r: [0.045 * w, 0.085] },
          { p: [sh[0] * 1.02, sh[1] + 0.01, sh[2] - 0.045], r: [0.062 * w, 0.1] },
          { p: [el[0], el[1] + 0.01, el[2] + 0.02], r: [0.052 * dry, 0.075] },
          { p: [el[0], (el[1] + wr[1]) / 2, (el[2] + wr[2]) / 2 + 0.01], r: [0.04 * dry, 0.047] },
          { p: [wr[0], wr[1], wr[2] + 0.003], r: [0.0405 * dry, 0.042] },
          { p: [ba[0], (wr[1] + ba[1]) / 2 - 0.005, (wr[2] + ba[2]) / 2 - 0.004], r: [0.0205 * dry, 0.0255] },
          { p: [ba[0], ba[1], ba[2]], r: [0.032 * dry, 0.034] },
          { p: [ba[0], 0.05, ba[2] + 0.018], r: [0.03 * dry, 0.031] },
          { p: [ba[0], 0.026, ba[2] + 0.028], r: [0.027 * dry, 0.026] },
        ] });
        f.ball({ part: 'foreleg', bone: 'LeftForearm', at: [el[0], el[1] + 0.02, el[2] - 0.055], r: [0.03 * dry, 0.04, 0.03], k: 0.03 });
        if (fat > 0.1) f.ball({ part: 'foreleg', bone: 'LeftUpperArm', at: [sh[0] * (1.05 + 0.35 * fat), sh[1] + 0.07, sh[2] - 0.05], r: [0.05 + 0.06 * fat, 0.13, 0.095], k: 0.05 });
      });
      f.limb('hind', 0.055, () => {
        f.tube({ part: 'hindleg', bones: ['LeftThigh', 'LeftShin', 'LeftFoot', 'LeftToe'], side: [1, 0, 0], k: 0.02, keys: [
          { p: [hp[0] * 0.72, hp[1] + 0.05, hp[2] + 0.0], r: [0.07 * w, 0.12] },
          { p: [hp[0] * 0.95, hp[1] - 0.08, hp[2] - 0.012], r: [0.066 * w, 0.125] },
          { p: [kn[0], kn[1] - 0.005, kn[2] - 0.075], r: [0.054 * dry, 0.088] },
          { p: [ho[0], (kn[1] + ho[1]) / 2 - 0.02, (kn[2] + ho[2]) / 2 - 0.02], r: [0.036 * dry, 0.052] },
          { p: [ho[0], ho[1], ho[2] + 0.006], r: [0.032 * dry, 0.04] },
          { p: [bt[0], (ho[1] + bt[1]) / 2 - 0.01, (ho[2] + bt[2]) / 2], r: [0.025 * dry, 0.031] },
          { p: [bt[0], bt[1], bt[2]], r: [0.032 * dry, 0.034] },
          { p: [bt[0], 0.05, bt[2] + 0.018], r: [0.03 * dry, 0.031] },
          { p: [bt[0], 0.026, bt[2] + 0.028], r: [0.027 * dry, 0.026] },
        ] });
        // the heel stands out behind the hock
        f.ball({ part: 'hindleg', bone: 'LeftFoot', at: [ho[0], ho[1] + 0.022, ho[2] - 0.032], r: [0.017, 0.034, 0.019], k: 0.018 });
      });
      // what shows of the bones: the hooks of the hips, the pins beside the tail, the hollow of the flank, the ribs
      f.ball({ part: 'trunk', at: [0.142 * wide, hy + 0.07, hz + 0.045], r: [0.036, 0.03, 0.05], k: 0.04 });
      f.ball({ part: 'trunk', at: [0.058 * wide, hy + 0.03, hz - 0.17], r: [0.032, 0.04, 0.04], k: 0.05 });
      if (lean > 0) {
        f.crease([[0.17 * wide, ly + 0.06, lz - 0.03], [0.2 * wide, ly - 0.01, lz - 0.01], [0.2 * wide, ly - 0.07, lz + 0.01]], 0.05, 0.022 * lean);
        for (let i = 0; i < 5; i++) { const z = bz + 0.12 - i * 0.058; f.crease([[0.19 * wide, by + 0.05, z + 0.015], [0.225 * wide, by - 0.07, z - 0.005], [0.225 * wide, by - 0.19, z - 0.03]], 0.015, -0.005 * lean); }
      }
      f.crease([[sh[0] + 0.02, sh[1] + 0.25, sh[2] - 0.16], [sh[0] + 0.05, sh[1] + 0.08, sh[2] - 0.165], [el[0] + 0.05, el[1] + 0.03, el[2] - 0.075]], 0.018, 0.01);
      f.crease([[hp[0] + 0.02, hp[1] + 0.1, hp[2] + 0.13], [hp[0] + 0.05, hp[1] - 0.05, hp[2] + 0.14], [kn[0] + 0.04, kn[1] + 0.02, kn[2] + 0.04]], 0.018, 0.009);
      f.crease([[sh[0] + 0.02, sh[1] + 0.2, sh[2] - 0.03], [sh[0] + 0.05, sh[1] + 0.07, sh[2] + 0.02], [sh[0] + 0.04, sh[1], sh[2] + 0.06]], 0.016, -0.007);
    });
    // the wool of a bison's forehand: curls, not hairs
    if (k.opt('coat') === 'front' && fur > 0.3) { const z0 = bz + 0.05, y0 = wrist(k); f.relief((x, y, z) => { const v = edge(z, z0, 0.08) * edge(y, y0, 0.06) * (1 - edge(z, k.j('Head')[2] + 0.02, 0.06)); return v > 0 ? 0.034 * fur * v * (noise(x + 0.02 * Math.sin(y * 30), y * 0.75, z, 0.052, 5) - 0.42) : 0; }, 0.02); }
    if (k.opt('horns') === 'swept') f.both(() => { for (let i = 0; i < 3; i++) f.crease([[0.04, n[2][1] + 0.05 - 0.02 * i, n[2][2] - 0.02 - 0.05 * i], [0.09, n[2][1] - 0.03 - 0.02 * i, n[2][2] - 0.0 - 0.05 * i], [0.06, n[2][1] - 0.11 - 0.02 * i, n[2][2] + 0.03 - 0.045 * i]], 0.011, 0.007); });
    const ud = k.b('udder'), [, uy, uz] = k.j('Udder');
    if (ud > 0.05) f.limb('udder', 0.035, () => {
      f.ball({ part: 'udder', bone: 'Udder', at: [0, uy + 0.0, uz + 0.03], r: [0.088 * ud, 0.09 * ud, 0.13 * ud], k: 0.03 });
      f.both(() => {
        for (const [x, z] of [[0.046, 0.1], [0.042, -0.03]]) {
          f.ball({ part: 'udder', bone: 'Udder', at: [x * ud, uy - 0.03 * ud, uz + z * ud], r: [0.052 * ud, 0.066 * ud, 0.06 * ud], k: 0.018 });
          f.tube({ part: 'teat', bones: ['Udder'], k: 0.012, keys: [{ p: [x * 1.15 * ud, uy - 0.08 * ud, uz + z * ud], r: 0.0155 }, { p: [x * 1.28 * ud, uy - 0.135 * ud, uz + (z + 0.006) * ud], r: 0.0125 }] });
        }
      });
    });
    const tail = k.skel.roles.tail, end = k.j(tail[tail.length - 1]);
    f.limb('tail', 0.022, () => f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.02, keys: [
      { p: [0, hy + 0.075, hz - 0.1], r: 0.03 },
      ...tail.map((b, i) => ({ p: k.j(b), r: 0.027 - 0.0026 * i })),
      { p: [0, end[1] - 0.09 * k.b('tail'), end[2] + 0.004], r: 0.0125 },
    ] }));
    f.finer('z', h(0, 0, 0.03)[2], h(0, 0, 0.45)[2], 1.75);
    f.finer('y', 0, 0.05, 1.25);
  },

  fur: { len: 0.05, gap: 0.0085, much: 0.13, dark: 0.3, light: 0.14 },
  paint(p, c, t) {
    const pat = t.pattern, seed = t.seed, leg = p.part === 'foreleg' || p.part === 'hindleg', head = p.part === 'head' || p.part === 'muzzle', tail = p.part === 'tail', ax = Math.abs(p.x), body = !leg && !head && !tail;
    const hs = headOf(t), H = HEADS.get(t.body) ?? [0, 0.9, 0.6], qy = p.y - H[1], qz = p.z - H[2], along = (qz * CP - qy * SP) / hs, up = (qy * CP + qz * SP) / hs, tip = alongAt(TIP, t.body.muzzle), wild = noise(p.x, p.y, p.z, 0.09, seed + 40) - 0.5;
    // (a white face or a belt on a coat that is white itself: then the dark is the coat)
    const base = (pat === 'whiteface' || pat === 'belted') && Math.hypot(...c.coat.map((v, i) => v - c.light[i])) < 0.35 ? c.dark : c.coat;
    p.set(base);
    const belly = leg || head ? 0 : p.under(-42, 24), low = leg ? 1 - edge(p.y, H[1] * 0.4 + 0.06 * wild, 0.05) : 0;
    if (pat === 'patches') {
      // big islands on the trunk, white legs, a dark head with a blaze
      const isle = patches(p, 0.42, 0.56, seed + 2, 0.012);
      if (body) p.mix(c.dark, isle * (1 - belly * edge(p.under(-50, 30), 0.5, 0.2)));
      if (leg) p.mix(c.dark, isle * edge(p.y, 0.56 * H[1] + 0.05 * wild, 0.015));
      if (tail) p.mix(c.dark, isle * (1 - edge(p.s, 0.25, 0.03)));
      if (head) p.mix(c.dark, edge(ax / hs + 0.03 * wild, 0.02 + 0.03 * edge(along, 0.2, 0.16) - 0.012 * edge(up, 0.05, 0.05), 0.006) * (1 - edge(along + 0.05 * wild, tip - 0.1, 0.01)));
    } else if (pat === 'mealy') {
      p.mix(c.dark, 0.5 * edge(p.part === 'neck' || p.part === 'dewlap' || p.part === 'hump' ? 1 : 0, 0.5, 0.1) * edge(p.round + 60 * wild, -20, 30)).mix(c.light, 0.6 * belly);
      if (leg) p.mix(c.dark, 0.6 * low).mix(c.light, 0.45 * edge(-p.side * p.nx, 0.35, 0.3));
      if (p.part === 'trunk') p.mix(c.light, 0.4 * edge(p.round + 20 * wild, 80, 8));
      if (head) p.mix(c.dark, 0.45 * edge(along, 0.03, 0.06) * edge(up, 0.0, 0.1)).mix(c.light, edge(along + 0.03 * wild, tip - 0.085, 0.008)).mix(c.light, 0.7 * (1 - edge(Math.hypot(ax / hs - EYE[0], up - EYE[1], along - EYE[2]), 0.034, 0.02)));
      if (tail) p.mix(c.dark, edge(p.s, 0.7, 0.2));
    } else if (pat === 'shaded') {
      // the forehand darker, the back and the belly lighter
      const fore = edge(p.z + 0.12 * wild, 0.12, 0.16);
      if (body || leg) p.mix(c.dark, 0.78 * fore * (0.6 + 0.4 * edge(p.z + 0.1 * wild, 0.3, 0.2)));
      if (p.part === 'trunk') p.mix(c.light, 0.35 * edge(p.round + 20 * wild, 66, 24) * (1 - fore)).mix(c.dark, 0.35 * belly);
      if (leg) p.mix(c.dark, 0.8 * low);
      if (head) p.mix(c.dark, 0.8).mix(c.light, 0.6 * edge(along + 0.03 * wild, tip - 0.07, 0.012));
      if (tail) p.mix(c.dark, edge(p.s, 0.5, 0.3));
    } else if (pat === 'whiteface') {
      p.mix(c.dark, 0.35 * edge(p.round, 60, 40) * (body ? 1 : 0)).mix(c.light, edge(p.under(-46, 20) + 0.3 * wild, 0.5, 0.06) * (body && p.part !== 'neck' ? 1 : 0));
      if (p.part === 'dewlap') p.mix(c.light, 1 - edge(ax + 0.03 * wild, 0.062, 0.006));
      if (p.part === 'neck') p.mix(c.light, Math.max(edge(p.round + 40 * wild, 74, 3), edge(-p.round, 10, 5) * (1 - edge(ax + 0.03 * wild, 0.062, 0.006))));
      if (leg) p.mix(c.light, 1 - edge(p.y + 0.06 * wild, 0.24 * H[1], 0.012));
      if (head) p.mix(c.light, 1).mix(base, 1 - edge(Math.hypot((ax / hs - EYE[0]) * 0.8, up - EYE[1] - 0.004, along - EYE[2]) + 0.02 * wild, 0.036, 0.006));
      if (tail) p.mix(c.light, edge(p.s, 0.6, 0.05));
    } else if (pat === 'belted') {
      const z0 = H[2] * 0.42;
      if (p.part === 'trunk' || p.part === 'hump') p.mix(c.light, edge(p.z + 0.1 * wild, -0.3 * z0 - 0.11, 0.012) * (1 - edge(p.z + 0.1 * wild, z0 - 0.11, 0.012)));
    } else if (pat === 'speckled') {
      // red sides that break up into flecks, a pale back and belly
      const side = 1 - edge(Math.abs(p.round - 5) + 70 * wild, 52, 4), fleck = spots(p, 0.05, 0.3, seed + 3);
      if (body) p.mix(c.dark, Math.max(side * edge(cloud(p.x, p.y, p.z, 0.2, seed), 0.4, 0.02), 0.95 * fleck));
      if (leg) p.mix(c.dark, Math.max(fleck, patches(p, 0.2, 0.5, seed + 1, 0.02) * edge(p.y, 0.55 * H[1], 0.02)));
      if (head) p.mix(c.dark, edge(ax / hs + 0.05 * wild, 0.034, 0.006) * (1 - edge(along + 0.04 * wild, tip - 0.075, 0.01)));
      if (tail) p.mix(c.dark, 1 - edge(p.s + 0.2 * wild, 0.35, 0.02));
    } else {
      p.mix(c.dark, 0.35 * edge(p.round + 30 * wild, 60, 40) * (body ? 1 : 0)).mix(c.light, 0.45 * belly);
      if (leg) p.mix(c.dark, 0.4 * low);
      if (head) p.mix(c.light, 0.5 * edge(along + 0.03 * wild, tip - 0.075, 0.02));
      if (tail) p.mix(c.dark, 0.4 * edge(p.s, 0.5, 0.4));
    }
    // bare skin: the udder, the pads of the nose, the lips
    if (p.part === 'udder') p.mix(c.udder, 0.75 + 0.25 * p.under(30, 60));
    if (p.part === 'teat') p.set(c.udder).tone(0.93);
    if (head && !p.on) p.mix(c.nose, 0.85 * edge(along, tip - 0.034, 0.008) * edge(-up, 0.018, 0.01));
    if (leg && p.y < 0.05) p.mix(c.hoof, 1 - edge(p.y, 0.042, 0.006));
    if (p.on === 'ear') p.set(pat === 'patches' || pat === 'speckled' ? c.dark : pat === 'shaded' ? c.dark : c.coat).mix(c.dark, 0.2);
    if (p.on === 'earIn') p.set(c.earIn).mix(c.dark, 0.1);
    // (long hair is of many strands, no two the same)
    if (p.on === 'lock') { const v = hash(Math.floor(p.x * 997) + 31 * Math.floor(p.y * 997) + 57 * Math.floor(p.z * 997)); const far = pat === 'shaded' ? 0.45 : 1; if (pat !== 'patches') p.mix(c.dark, 0.35 * far * edge(v, 0.6, 0.3)).mix(c.light, 0.3 * far * edge(1 - v, 0.65, 0.3)); }
    if (p.on === 'tuft' && (pat === 'patches' || pat === 'whiteface' || pat === 'speckled')) p.set(c.light);
  },

  parts(k) {
    const hs = headOf(k.traits), h = headAt(k), e = k.b('ears'), mz = k.b('muzzle'), tip = alongAt(TIP, mz), mw = 1.1 - 0.1 * mz, head = k.on('Head'), hoofed = 0.85 + 0.15 * k.b('bulk');
    HEADS.set(k.traits.body, k.j('Head'));
    k.eye({ at: h(...EYE), r: 0.0245 * hs, dir: [0.9, 0.12, 0.62], iris: 0.92, pupil: 0.62, shape: 'bar', lid: 24, slant: -7, rim: 0.3 });
    // lashes, long and turned up
    k.sides((s, side) => {
      const c = h(...EYE), z = new Vector3(0.9 * s, 0.12, 0.62).normalize(), x = new Vector3(0, 1, 0).cross(z).normalize(), y = new Vector3().crossVectors(z, x), R = 0.0245 * hs * (1 + 0.12 * k.traits.toon) * 1.08;
      for (let i = 0; i < 6; i++) { const w = ((i - 2.5) * 21 * Math.PI) / 180, e = (40 * Math.PI) / 180, d = x.clone().multiplyScalar(Math.sin(w)).addScaledVector(z, Math.cos(w) * Math.cos(e)).addScaledVector(y, Math.cos(w) * Math.sin(e)); k.lock(new Vector3(...c).setX(c[0] * s).addScaledVector(d, R * 0.97), d.clone().addScaledVector(y, 0.25), { len: 0.017 * hs, wide: 0.0034 * hs, droop: -0.35, points: 3, skin: k.on(side + 'Lid'), sink: 'lash' }); }
    });
    k.ear({ line: earLine(k.traits).map((q) => h(...q)), face: k.opt('ears') === 'hanging' ? [0.1, -0.1, 1] : [0.05, -0.35, 1], wide: (v) => 0.046 * (0.4 + 0.6 * e) * hs * Math.pow(Math.sin(Math.PI * Math.min(1, 0.14 + 0.84 * v)), 0.7), cup: 0.55 });
    // the wet pad of the nose with its two nostrils
    k.bead('nose', h(0, 0.006, tip - 0.026), [0.061 * hs * mw, 0.039 * hs, 0.044 * hs], head, { rows: 12, cols: 20, turn: TILT, warp: (p) => { p.x *= 1 + 0.16 * p.y; p.y -= 0.12 * p.x * p.x; if (p.z > 0.3) p.z -= 0.1 * Math.exp(-((p.x / 0.13) ** 2)); } });
    k.sides((s) => { const a = h(0.034 * mw, 0.02, tip + 0.0065); k.bead('nostril', [a[0] * s, a[1], a[2]], [0.0155 * hs, 0.0095 * hs, 0.0065 * hs], head, { turn: [32, 30 * s, 26 * s], warp: (p) => { p.y += 0.35 * p.x * p.x * (p.x * s > 0 ? 1.4 : 0.4); } }); });
    // a long tongue that reaches into its nostrils
    const lick = k.chain(['Tongue', 'Tongue2']);
    k.cord('tongue', [h(0, -0.036, alongAt(0.175, mz)), h(0, -0.036, alongAt(0.21, mz)), h(0, -0.037, alongAt(0.25, mz)), h(0, -0.04, tip - 0.036)], [0.0065 * hs, 0.024 * hs], lick);
    k.bead('tongue', h(0, -0.04, tip - 0.036), [0.024 * hs, 0.0066 * hs, 0.022 * hs], k.on('Tongue2'), { turn: TILT });
    k.anchor('nose', { bone: 'Head', at: h(0, 0.0, tip + 0.018), up: [0, -SP, CP], ahead: [0, CP, SP], r: 0.05 * hs });
    k.anchor('mouth', { bone: 'Jaw', at: h(0, -0.036, tip - 0.01), ahead: [0, -SP, CP], up: [0, CP, SP], r: 0.05 * hs });
    k.anchor('udder', { bone: k.b('udder') > 0.05 ? 'Udder' : 'Hips', at: [0, k.j('Udder')[1] - 0.1 * k.b('udder'), k.j('Udder')[2] + 0.04], up: [0, -1, 0], ahead: [0, 0, 1], r: 0.09 });
    // a girth goes behind the hump, not over it
    const hump = k.b('hump') * (k.opt('hump') === 'lump' ? 1 : 0.4), el = k.j('LeftForearm'), bd = k.j('Body'), at: [number, number, number] = [0, bd[1] - 0.04, el[2] - 0.07 - 0.075 * Math.min(1, hump)], wide = k.flesh.hit(at, [1, 0, 0], 2, true);
    if (hump > 0.2 && wide) k.anchor('girth', { bone: 'Body', at, r: wide.x });
    const horn = hornLine(k);
    if (horn) k.sides((s, side) => { const p = horn.at(1), q = horn.at(0.9); k.anchor(side === 'Left' ? 'hornL' : 'hornR', { bone: 'Head', at: [p.x * s, p.y, p.z], up: [(p.x - q.x) * s, p.y - q.y, p.z - q.z], ahead: [0, 0.1, 1], r: horn.r(0.9) }); });
    for (const [bone, j] of [['Paw', 'LeftPaw'], ['Toe', 'LeftToe']]) {
      const [x, y, z] = k.j(j);
      k.hoof(bone, [x, 0, z + 0.036], [0.041 * hoofed, 0.05 * hoofed], 0.052, true);
      // the dew claws behind the fetlock
      k.sides((s, side) => { for (const d of [-0.016, 0.016]) k.bead('hoof', [(x + d) * s, y - 0.008, z - 0.034], [0.0085, 0.013, 0.0085], k.on(side + bone), { rows: 5, cols: 7, turn: [20, 0, 0] }); });
    }
    horns(k);
    hair(k);
  },
  channels: { nostril: { kind: 'rubber', color: '#1d1514' }, lash: { kind: 'leather', color: '#1c1512' }, hornTip: { kind: 'leather', color: 'hornTip' }, horn: { kind: 'leather', color: 'horn' }, hoof: { kind: 'leather', color: 'hoof' }, nose: { kind: 'rubber', color: 'nose' }, tongue: { kind: 'skin', color: 'tongue' } },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] && y > k.j('Head')[1] - 0.4 ? 1.8 : 1),
});

const wrist = (k: Kit): number => k.j('LeftHand')[1] + 0.05;
/** Where the head is, for the paint, which is asked about places and not told of joints. */
const HEADS = new WeakMap<Traits['body'], V3>();

/** The line of the left horn from the poll, along the world's axes and in the head's own size. */
const HORNS: Record<string, { at: V3[]; r: number; rings: number; flat?: number }> = {
  short: { r: 0.024, rings: 3, at: [[0.03, 0, 0], [0.075, 0.018, 0.004], [0.118, 0.045, 0.028], [0.128, 0.09, 0.055]] },
  long: { r: 0.0255, rings: 5, at: [[0.03, 0, 0], [0.12, -0.004, 0.012], [0.215, 0.01, 0.05], [0.285, 0.085, 0.075], [0.305, 0.19, 0.05]] },
  wide: { r: 0.0275, rings: 6, at: [[0.03, 0, 0], [0.16, 0.012, -0.012], [0.32, -0.018, 0.02], [0.46, 0.02, 0.055], [0.575, 0.12, 0.03]] },
  swept: { r: 0.041, rings: 11, flat: 0.6, at: [[0.03, -0.004, 0], [0.11, 0.0, -0.045], [0.185, 0.012, -0.15], [0.2, 0.05, -0.265], [0.14, 0.105, -0.35]] },
  lyre: { r: 0.0235, rings: 5, at: [[0.028, 0, -0.004], [0.08, 0.055, -0.025], [0.122, 0.13, -0.055], [0.122, 0.205, -0.055], [0.09, 0.27, -0.03]] },
};
/** The horn in the measures of this head: a smooth way along it, and how thick it is there. */
function hornLine(k: Kit): { at: (f: number) => Vector3; r: (f: number) => number; flat: number } | null {
  const H = HORNS[k.opt('horns')];
  if (!H) return null;
  const hs = headOf(k.traits), g = k.b('horns'), root = headAt(k)(0, 0.08, 0.004), at = curve(H.at.map(([x, y, z]) => new Vector3((0.03 + (x - 0.03) * g) * hs, root[1] + y * g * hs, root[2] + z * g * hs)));
  return { at, flat: H.flat ?? 1, r: (f) => H.r * hs * (0.55 + 0.45 * g) * (f < 0.12 ? 1.12 - f : 1) * Math.max(0.09, 1 - 0.86 * Math.pow(f, H.flat ? 1.9 : 1.35)) * (1 + 0.07 * Math.cos(f * H.rings * 2 * Math.PI / 0.6) * Math.max(0, 1 - f / 0.6)) };
}
function horns(k: Kit): void {
  const l = hornLine(k), hs = headOf(k.traits), head = k.on('Head');
  if (!l) {
    // (a knob of hair where they would be)
    return;
  }
  k.sides((s) => {
    const part = (channel: string, a: number, b: number, n: number) => { const pts = Array.from({ length: n + 1 }, (_, i) => { const p = l.at(a + ((b - a) * i) / n); return p.setX(p.x * s); }); sweep(k.sink(channel), pts, (f) => { const r = l.r(a + (b - a) * f); return [r * l.flat, r]; }, head, { cols: k.n(10), caps: true, up: new Vector3(0, 1, 0) }); };
    part('horn', 0, 0.74, 26);
    part('hornTip', 0.735, 1, 8);
  });
  void hs;
}
/** The tuft of the tail, the forelock, and the long coats. */
function hair(k: Kit): void {
  const hs = headOf(k.traits), h = headAt(k), fur = k.b('fur'), kind = k.opt('coat'), tail = k.skel.roles.tail, long = k.b('tail'), last = k.j(tail[tail.length - 1]), before = k.j(tail[tail.length - 2]), bushy = kind === 'skirt' ? fur : 0;
  const tuft = (at: V3, bone: string, n: number, len: number, wide: number, out: number) => { for (let i = 0; i < n; i++) { const a = i * 2.4, r = 0.35 + 0.65 * hash(i * 7.3 + n); k.lock([at[0] + Math.cos(a) * 0.006, at[1] - 0.05 * long * hash(i * 3.1), at[2] + Math.sin(a) * 0.006], [Math.cos(a) * out * r, -1, Math.sin(a) * out * r], { len: len * (0.75 + 0.5 * hash(i * 1.7)), wide, thick: 0.6, belly: 0.45, points: 4, skin: k.on(bone), on: 'tuft' }); } };
  tuft(last, tail[tail.length - 1], 13, 0.13 * (0.6 + 0.4 * long), 0.019, 0.24);
  if (bushy) tail.slice(1).forEach((b, i) => tuft(k.j(b), b, 9, (0.2 + 0.02 * i) * long, 0.026, 0.3));
  else tuft([before[0], (before[1] + last[1]) / 2, before[2]], tail[tail.length - 1], 7, 0.12 * (0.6 + 0.4 * long), 0.013, 0.16);
  // a forelock on the poll
  const mop = kind === 'all over' ? fur : kind === 'front' ? 0.75 * fur : kind === 'mop' ? 0.7 * fur : 0.3 * fur, n = Math.round(10 + 16 * mop);
  for (let i = 0; i < n; i++) { const x = ((i % 7) / 6 - 0.5) * (0.09 + 0.03 * mop) + 0.012 * (hash(i) - 0.5), a = h(x, 0.098 - 0.012 * Math.floor(i / 7) * (1 - 0.3 * mop), -0.004 + 0.026 * Math.floor(i / 7)); k.lock(a, [x * (3.2 - 1.2 * mop), -SP + 0.75 - 0.42 * mop, CP], { len: (0.055 + 0.105 * mop) * hs * (0.75 + 0.5 * hash(i * 2.9)), wide: (0.013 + 0.007 * mop) * hs, droop: 0.42 - 0.06 * mop, curl: 0.3 * (hash(i * 5.1) - 0.5), points: 5, skin: k.on('Head') }); }
  if (fur < 0.3 || kind === 'mop') return;
  const [, by] = k.j('Body'), sh = k.j('LeftUpperArm'), el = k.j('LeftForearm'), wr = k.j('LeftHand'), hd = k.j('Head'), chin = h(0, -0.08, 0.1), trunk = (part: string) => part === 'trunk' || part === 'hump';
  if (kind === 'all over') {
    // curtains of it: down the flanks, longer under the belly, on the neck, the thighs and the forearms
    const o = { wide: 0.0235, thick: 0.42, gap: 0.056, rise: 0.12, droop: 0.25, points: 4, belly: 0.4 };
    k.shag((q) => (trunk(q.part) ? (q.round > 72 ? 0.35 : q.round > -30 ? 0.95 : 0.5) : q.part === 'neck' || q.part === 'dewlap' ? 0.95 : 0), { ...o, len: 0.115 * fur, way: (_p, n) => [n.x * 0.35, -1, -0.28] });
    k.shag((q) => (trunk(q.part) && q.round < -14 && q.round > -62 ? 1 : 0), { ...o, len: 0.15 * fur, gap: 0.043, seed: 3, way: (_p, n) => [n.x * 0.1, -1, -0.15], rise: 0.05, droop: 0.4 });
    k.shag((q) => ((q.part === 'foreleg' && q.y > wr[1] + 0.02) || (q.part === 'hindleg' && q.s < 0.62) ? 0.9 : 0), { ...o, len: 0.085 * fur, gap: 0.046, wide: 0.019, way: () => [0, -1, -0.12] });
    k.shag((q) => (q.part === 'head' && q.z < h(0, 0, 0.12)[2] && q.y < h(0, 0.03, 0.05)[1] ? 0.9 : 0), { ...o, len: 0.05 * fur, gap: 0.03, wide: 0.013, way: () => [0, -1, -0.5] });
  } else if (kind === 'skirt') {
    // a fringe from the shoulder to the thigh that all but sweeps the ground, over a smooth back
    const o = { wide: 0.024, thick: 0.5, rise: 0.06, droop: 0.3, points: 5, belly: 0.5 }, hem = (y: number) => Math.max(0.06, y - 0.1);
    for (const [from, to, seed] of [[-62, -32, 1], [-32, -8, 2], [-8, 14, 3]] as const) k.shag((q) => (trunk(q.part) && q.round > from && q.round <= to ? 0.95 : 0), { ...o, gap: 0.042, seed, len: (0.62 + 0.12 * seed) * hem(by - 0.2) * Math.min(1.15, 0.45 + 0.5 * fur), way: (_p, n) => [n.x * 0.12, -1, -0.1] });
    k.shag((q) => (q.part === 'foreleg' && q.y > el[1] - 0.03 && q.y < sh[1] + 0.06 ? 0.95 : q.part === 'hindleg' && q.s < 0.45 && q.s > 0.1 ? 0.9 : 0), { ...o, gap: 0.042, len: 0.2 * fur, way: () => [0, -1, -0.1] });
    for (const under of [false, true]) k.shag((q) => ((q.part === 'dewlap' || (q.part === 'neck' && q.round < 0)) && q.n.y < -0.7 === under ? 0.95 : 0), { ...o, gap: 0.042, len: 0.17 * fur, rise: under ? 0.92 : 0.06, way: () => [0, -1, -0.1] });
    k.shag((q) => (q.part === 'hump' && q.round > 35 ? 0.8 : q.part === 'neck' && q.round > 25 ? 0.8 : 0), { ...o, gap: 0.042, len: 0.075 * fur, wide: 0.018, rise: 0.2, way: (_p, n) => [n.x * 0.6, -0.5, -0.7] });
  } else {
    // a woolly cape over the shoulders (`curls` in the flesh), its rim, a beard, breeches on the forelegs; the hindquarters bare
    const o = { wide: 0.019, thick: 0.6, gap: 0.041, rise: 0.2, droop: 0.2, points: 4, belly: 0.4 }, rim = k.j('Body')[2] + 0.03;
    k.shag((q) => (trunk(q.part) && q.z > rim - 0.02 && q.z < rim + 0.05 + 0.02 * Math.sin(q.y * 40) && q.round > -60 ? 0.95 : 0), { ...o, len: 0.09 * fur, way: (_p, n) => [n.x * 0.3, -0.8, -1] });
    k.shag((q) => (((trunk(q.part) && q.z > rim) || q.part === 'neck' || q.part === 'dewlap') && q.round < -12 && q.n.y > -0.75 ? 0.95 : 0), { ...o, len: 0.12 * fur, seed: 2, way: () => [0, -1, -0.15] });
    k.shag((q) => (((trunk(q.part) && q.z > rim) || q.part === 'neck' || q.part === 'dewlap') && q.n.y <= -0.75 ? 0.95 : 0), { ...o, len: 0.12 * fur, seed: 2, rise: 0.9 });
    k.shag((q) => (q.part === 'foreleg' && q.y > wr[1] + 0.03 ? 0.95 : 0), { ...o, gap: 0.038, len: 0.115 * fur, rise: 0.16, way: () => [0, -1, -0.15] });
    k.shag((q) => (q.part === 'head' && q.y < h(0, 0.02, 0.05)[1] && q.z < h(0, 0, 0.15)[2] ? 0.95 : 0), { ...o, gap: 0.03, len: 0.075 * fur, wide: 0.018, way: () => [0, -1, -0.2] });
    for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.034 * Math.sqrt(i / 26) * hs; k.lock([Math.cos(a) * r, chin[1] + 0.02, chin[2] + 0.03 + Math.sin(a) * r * 1.5], [Math.cos(a) * 0.15, -1, -0.1 + 0.1 * Math.sin(a)], { len: 0.2 * fur * hs * (0.7 + 0.5 * hash(i)), wide: 0.018 * hs, thick: 0.7, belly: 0.4, points: 5, curl: 0.15 * (hash(i * 3) - 0.5), skin: k.on('Jaw') }); }
  }
  void hd;
}

// ---- how cattle move ---------------------------------------------------------------------------------------------------------------------------
/** The soft things under it swing after the body: the dewlap and the udder, `u` in rounds. */
function swing(p: APose, u: number, much: number): void {
  p.turn('Dewlap', 3 * much * wave(u * 2 + 0.1), 0, 7 * much * wave(u - 0.12)).turn('Udder', 5 * much * wave(u * 2 + 0.35), 0, 9 * much * wave(u + 0.4));
}
/** Chewing as they do it: the jaw goes down, over to one side and grinds back across. `at` in rounds. */
function chew(p: APose, at: number, much = 1): void {
  p.jaw(much * (3.5 + 3.5 * wave(at)));
  p.turn('Jaw', 0, 9 * much * wave(at + 0.22), 3 * much * wave(at + 0.22));
  p.head({ tilt: 1.2 * much * wave(at + 0.2) });
}
/** The tail thrown over the back to a side, -1 to 1. */
function lash(p: APose, side: number): void {
  const k = Math.abs(side);
  p.tail({ up: 30 * k, left: 34 * side, sweep: 86 * side, curl: 34 * k });
}
const rad = (d: number): number => (d * Math.PI) / 180, deg = (r: number): number => (r * 180) / Math.PI;
/**
 * Down on its knees and down altogether: `kl` and `kr` the left and the right foreknee on the ground, `h` the
 * hindquarters down with everything on the ground. Worked out from the bones, so that the knees meet the ground on every breed.
 */
function couch(p: APose, a: ClipContext, kl: number, kr: number, h: number): void {
  const s = p.skel, j = (n: string) => s.at[s.index[n]], root = j('Body'), hip = j('LeftThigh'), deep = 0.7 + 0.3 * a.body.bulk;
  const rest = 0.05 + 0.285 * deep, all = root.y - rest, k = (kl + kr) / 2;
  const sh = j('LeftUpperArm'), el = j('LeftForearm'), wr = j('LeftHand'), ba = j('LeftPaw'), len = (x: typeof sh, y: typeof sh) => Math.hypot(x.y - y.y, x.z - y.z), up = len(sh, el), fo = len(el, wr), wrist = 0.042;
  // (on both knees the forearms stand upright, or lie ahead if it is too low for that)
  const kneel = Math.max(0, Math.min(all, el.y - fo * 0.96 - wrist)), front = kneel * k + (all - kneel) * h, back = all * h, pitch = deg(Math.atan2(back - front, sh.z - hip.z));
  p.up += pitch;
  p.y -= (back + ((front - back) * (root.z - hip.z)) / (sh.z - hip.z)) / a.L;
  p.roll += 5 * h;
  // what hangs gives way to the ground, and a head that is carried low (a bison's) comes up out of it
  if (h > 0) p.scales.set('Dewlap', [1 + 0.12 * h, 1 - 0.42 * h, 1]).set('Udder', [1 + 0.1 * h, 1 - 0.3 * h, 1]), p.turn('Dewlap', 26 * h, 0, 0);
  const hd = j('Head'), n1 = j('Neck1'), nose = hd.y + frame([0, 0, 0], j('LeftEye').x / EYE[0])(0, -0.03, alongAt(TIP, a.body.muzzle))[1] - front, lift = deg(Math.atan2(Math.max(0, 0.34 - nose), hd.z - n1.z)) + 5 * h * a.body.dewlap;
  p.neck({ up: lift }).head({ up: -0.4 * lift });
  const c = Math.cos(rad(pitch)), n = Math.sin(rad(pitch)), y0 = root.y - (back + ((front - back) * (root.z - hip.z)) / (sh.z - hip.z)), S = { y: y0 + (sh.y - root.y) * c + (sh.z - root.z) * n, z: root.z + (sh.z - root.z) * c - (sh.y - root.y) * n };
  const way = (y: number, z: number) => deg(Math.atan2(z, -y)), r0 = way(el.y - sh.y, el.z - sh.z), r1 = way(wr.y - el.y, wr.z - el.z), r2 = way(ba.y - wr.y, ba.z - wr.z);
  ([['FL', kl], ['FR', kr]] as const).forEach(([id, ki], i) => {
    if (ki <= 0) return;
    // two bones from the shoulder to the knee on the ground, the elbow behind
    const W = { y: wrist, z: el.z + 0.05 + 0.02 * i + (sh.z - el.z + 0.075 + 0.03 * i) * h }, dy = W.y - S.y, dz = W.z - S.z, d = Math.min(up + fo - 0.002, Math.max(Math.abs(up - fo) + 0.002, Math.hypot(dy, dz))), t = way(dy, dz), b = deg(Math.acos(Math.max(-1, Math.min(1, (up * up + d * d - fo * fo) / (2 * up * d))))), g = deg(Math.acos(Math.max(-1, Math.min(1, (fo * fo + d * d - up * up) / (2 * fo * d)))));
    const wu = t - b, wf = t + g, wc = -99, j0 = wu - r0 - pitch, j1 = wf - r1 - j0 - pitch, j2 = wc - r2 - j0 - j1 - pitch;
    p.leg(id, { free: ki, joints: [j0, j1, j2, -12], flat: 1 - ki });
  });
  if (h > 0) {
    // the hind legs folded out to its left, the near one ahead of the other
    p.leg('HL', { lay: h, ahead: 0.42 * h, out: 0.24 * h, up: -0.05 * h, splay: 26 * h, toe: 16 * h });
    p.leg('HR', { lay: h, ahead: 0.5 * h, out: -0.02 * h, up: -0.05 * h, splay: 8 * h, toe: -6 * h });
  }
}
/** Lying as cattle do, its feet under it. */
const lying = (p: APose, a: ClipContext): void => { couch(p, a, 1, 1, 1); p.tail({ up: -6, sweep: 40 }); };
/** Asleep: the neck laid round and the muzzle on its own flank. */
function curled(p: APose, k: number, a: ClipContext): void {
  p.neck({ up: (-44 - (a.manner.neck ?? 0)) * k, left: 124 * k, tilt: -14 * k }).head({ up: 14 * k, left: 38 * k, tilt: 6 * k });
  p.ears({ back: 8 * k, out: 10 * k }, 'L').ears({ back: 14 * k, out: -30 * k }, 'R');
}
/**
 * The muzzle on the ground, `over` leg lengths above it. (`APose.muzzle` bends a neck in all its joints alike and tries
 * its utmost first, where a long one has curled in under the chest and come up again: here the bend is found from
 * straight on, most of it at the root of the neck, and what a short neck lacks the forehand comes down.)
 */
function browse(p: APose, a: ClipContext, k: number, over = 0.035): void {
  p.up -= 5 * k;
  p.y -= 0.03 * k;
  p.z += 0.02 * k;
  const j = (n: string) => p.skel.at[p.skel.index[n]], chain = ['Body', 'Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'].map(j), m = a.manner, hs = j('LeftEye').x / EYE[0], tip = frame([0, 0, 0], hs)(0, -0.012, alongAt(TIP, a.body.muzzle) + 0.012), graze = m.graze ?? 38, up0 = -(m.neck ?? 0) / 3, share = [0.56, 0.25, 0.19], chest = 7;
  const low = (bend: number): number => {
    let y = chain[0].y + p.y * a.L, turn = -p.up;
    for (let i = 1; i < chain.length; i++) {
      const dy = chain[i].y - chain[i - 1].y, dz = chain[i].z - chain[i - 1].z;
      y += dy * Math.cos(rad(turn)) - dz * Math.sin(rad(turn));
      turn += i === 1 ? chest : i < 5 ? up0 + bend * share[i - 2] : 0;
    }
    return y + tip[1] * Math.cos(rad(graze)) - tip[2] * Math.sin(rad(graze));
  };
  const goal = over * a.L + 0.008, most = 104;
  let x = 0, y = most;
  for (let i = 0; i < 14; i++) { const c = (x + y) / 2; if (low(c) > goal) x = c; else y = c; }
  const bend = (x + y) / 2, more = Math.max(0, low(bend) - goal);
  p.y -= (more * 0.9 * k) / a.L;
  p.turn('Chest', chest * k);
  share.forEach((w, i) => p.turn(`Neck${i + 1}`, bend * w * k));
  p.turn('Head', (graze + p.up - chest - 3 * up0 - bend + (m.head ?? 0)) * k);
  p.shift('FL', { ahead: 0.17 * k, out: (0.03 + 0.3 * more) * k }).shift('FR', { ahead: -0.1 * k, out: (0.03 + 0.3 * more) * k });
}
/** The horns held out ahead, `k` of the way: the neck low and the brow upright. */
function lower(p: APose, a: ClipContext, k: number): void {
  const m = a.manner.neck ?? 0;
  p.neck({ up: (-34 - m) * k }).head({ up: (-26 - (a.manner.head ?? 0)) * k });
}

// ---- what cattle wear --------------------------------------------------------------------------------------------------------------------------
type Skinned = ReturnType<Kit['on']>;
/** Two ways across a direction. */
function across(n: Vector3): [Vector3, Vector3] {
  const x = new Vector3(0, 1, 0).cross(n);
  if (x.lengthSq() < 0.01) x.set(1, 0, 0);
  x.normalize();
  return [x, new Vector3().crossVectors(n, x).normalize()];
}
/** An open flower on a place, looking out along `n`. */
function flower(k: Kit, petal: string, heart: string, p: Vector3, n: Vector3, r: number, skin: Skinned, petals = 7): void {
  const [x, y] = across(n);
  for (let i = 0; i < petals; i++) { const a = (i / petals) * Math.PI * 2 + r * 90, d = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); k.lock(p.clone().addScaledVector(d, r * 0.12), d.clone().addScaledVector(n, 0.38), { len: r * 0.95, wide: r * 0.36, thick: 0.3, belly: 0.62, points: 4, flat: new Vector3().crossVectors(n, d), skin, sink: petal }); }
  k.bead(heart, p.clone().addScaledVector(n, r * 0.18), [r * 0.3, r * 0.3, r * 0.3], skin, { rows: 5, cols: 8 });
}
/** A tassel: a knot and a skirt of threads. */
function tassel(k: Kit, channel: string, knot: string, p: Vector3, len: number, skin: Skinned): void {
  k.bead(knot, p, [len * 0.17, len * 0.15, len * 0.17], skin, { rows: 5, cols: 8 });
  lathe(k.sink(channel), turned([[0.001, 0], [0.13, -0.05], [0.17, -0.35], [0.2, -0.86], [0.16, -0.9], [0.001, -0.86]].map(([r, y]) => [r * len, y * len] as [number, number])), new Matrix4().setPosition(p), skin, { cols: 9, warp: (q, a, i) => { if (i < 4) q.x *= 1 + 0.12 * Math.sin(a * 5), q.z *= 1 + 0.12 * Math.sin(a * 5); } });
}
/** A bell hanging from a place: `r` half its width. Flat from front to back, as a herd's bell is beaten out of a sheet. */
function bell(k: Kit, metal: string, clapper: string, p: Vector3, r: number, skin: Skinned, flat = 0.72): void {
  const m = new Matrix4().makeScale(1, 1, flat).setPosition(p.clone().add(new Vector3(0, -r * 0.35, 0)));
  k.cord(metal, [p.clone().add(new Vector3(-r * 0.3, -r * 0.4, 0)), p.clone().add(new Vector3(-r * 0.2, r * 0.02, 0)), p.clone().add(new Vector3(r * 0.2, r * 0.02, 0)), p.clone().add(new Vector3(r * 0.3, -r * 0.4, 0))], r * 0.09, skin, { cols: 6 });
  lathe(k.sink(metal), turned(([[0.001, 0.02], [0.45, 0], [0.62, -0.1], [0.7, -0.4], [0.8, -1.05], [0.98, -1.42], [1.0, -1.55], [0.9, -1.55], [0.72, -1.1], [0.6, -0.4], [0.001, -0.2]] as [number, number][]).map(([a, y]) => [a * r, y * r] as [number, number])), m, skin, { cols: 18 });
  // (two raised rings, as they are turned in the mould)
  for (const y of [-0.62, -1.16]) lathe(k.sink(metal), turned([[0.72, 0.07], [0.8, 0.04], [0.8, -0.04], [0.72, -0.07]].map(([a, b]) => [(a + (y < -1 ? 0.1 : 0.0)) * r, (y + b) * r] as [number, number])), m, skin, { cols: 18 });
  k.cord(clapper, [p.clone().add(new Vector3(0, -r * 0.6, 0)), p.clone().add(new Vector3(0, -r * 1.75, 0))], r * 0.07, skin, { cols: 6 });
  k.bead(clapper, p.clone().add(new Vector3(0, -r * 1.86, 0)), r * 0.2, skin, { rows: 6, cols: 8 });
}
/** Places round the trunk at the height `y` (units under the back's line) from one side of the chest or the stern to the other, `a` degrees from ahead (0) to behind (180), lying on the skin. */
function round(k: Kit, centre: Vector3, angles: number[], off: number, s: 1 | -1 = 1): { p: Vector3; n: Vector3 }[] {
  return angles.flatMap((a) => { const d = new Vector3(Math.sin(rad(a)) * s, 0, Math.cos(rad(a))), p = k.flesh.hit(centre, d, 1.6); if (!p) return []; const n = k.flesh.normal(p.x, p.y, p.z, new Vector3()); return [{ p: p.addScaledVector(n, off), n }]; });
}
/** A flat strap of its own through places on the skin. */
function belt(k: Kit, channel: string, pts: { p: Vector3; n: Vector3 }[], wide: number, thick: number, up = new Vector3(0, 1, 0)): void {
  if (pts.length < 2) return;
  const c = curve(pts.map((q) => q.p)), n = pts.length * 4, line = Array.from({ length: n + 1 }, (_, i) => c(i / n));
  sweep(k.sink(channel), line, () => [wide / 2, thick], k.skinAt, { cols: 8, caps: true, up });
}

function THINGS(): WearDef[] {
  const leather = (color: string) => ({ kind: 'leather' as const, color }), metal = (color: string) => ({ kind: 'metal' as const, color }), cloth = (color: string) => ({ kind: 'cloth' as const, color });
  return [
    {
      id: 'cow-bell', label: 'Big bell', about: 'A beaten bell on a broad strap with studs and a coloured edge.', slot: 'neck',
      channels: { strap: leather('#5a3524'), trim: cloth('#b8342c'), metal: metal('#c39a4a'), stud: metal('#e0c883'), clapper: metal('#5d564c') },
      build(k) {
        const a = k.need('neck'), w = a.r * 0.66, t = a.r * 0.08, out = k.strap('strap', a.at, a.ahead, { wide: w, thick: t, cols: 34, skin: k.skinAt }), n = out.length;
        for (const s of [-1, 1]) k.strap('trim', a.at.clone().addScaledVector(a.ahead, s * w * 0.46), a.ahead, { wide: w * 0.18, thick: t * 1.7, cols: 34, round: true, skin: k.skinAt });
        for (let i = 0; i < n; i += 2) { const q = out[i]; for (const s of i % 4 ? [0] : [-0.24, 0.24]) k.bead('stud', q.p.clone().addScaledVector(a.ahead, s * w), w * (i % 4 ? 0.095 : 0.06), k.skinAt(q.p), { rows: 4, cols: 7 }); }
        const side = out[Math.round(n * 0.14)], low = out[Math.round(n / 2)];
        buckle(k, 'metal', { p: side.p.clone().addScaledVector(side.n, t * 0.5), n: side.n }, w * 1.05, new Vector3().crossVectors(a.ahead, side.n));
        bell(k, 'metal', 'clapper', low.p.clone().addScaledVector(low.n, a.r * 0.06), a.r * 0.7, k.skinAt(low.p));
      },
    },
    {
      id: 'cow-garland', label: 'Flower garland', about: 'Meadow flowers and leaves on a plaited cord.', slot: 'neck',
      channels: { cord: { kind: 'braid', color: '#5f7a3a' }, leaf: cloth('#6b8f3f'), petal: cloth('#f3efe2'), petal2: cloth('#d8453a'), petal3: cloth('#5a7fc4'), heart: { kind: 'knit', color: '#eab832' } },
      build(k) {
        // (it hangs lower in front than a collar does)
        const a = k.need('neck'), z = a.ahead.clone().add(new Vector3(0, -0.12, -0.1)).normalize(), fine = k.ring(a.at.clone().addScaledVector(a.ahead, -a.r * 0.25), z, 64, a.r * 0.1, true), r = a.r * 0.35, along = curve([...fine.map((q) => q.p), fine[0].p]);
        // (evenly along it: by angle alone the narrow front of a dewlap gets none)
        const ring = Array.from({ length: 24 }, (_, i) => { const p = along(i / 24), m = fine.reduce((b, q) => (q.p.distanceToSquared(p) < b.p.distanceToSquared(p) ? q : b)); return { p, n: m.n }; });
        k.cord('cord', [...ring.map((q) => q.p), ring[0].p], a.r * 0.085, k.skinAt, { cols: 7 });
        ring.forEach((q, i) => {
          const s = k.skinAt(q.p), n = q.n.clone().addScaledVector(z, i % 2 ? 0.35 : -0.25).normalize(), p = q.p.clone().addScaledVector(q.n, a.r * 0.06).addScaledVector(z, (i % 2 ? 1 : -1) * a.r * 0.09);
          flower(k, ['petal', 'petal2', 'petal', 'petal3'][i % 4], 'heart', p, n, r * (0.85 + 0.3 * hash(i)), s, 7);
          for (const d of [-1, 1]) k.lock(p, z.clone().multiplyScalar(d).addScaledVector(q.n, 0.35).addScaledVector(new Vector3().crossVectors(z, q.n), 0.5 * (hash(i + d) - 0.5)), { len: r * 1.35, wide: r * 0.3, thick: 0.25, belly: 0.4, points: 4, flat: new Vector3().crossVectors(q.n, z), skin: s, sink: 'leaf' });
        });
      },
    },
    {
      id: 'cow-yoke', label: 'Yoke', about: 'A carved beam over the neck, held by two bows, with an iron ring for the pole.', slot: 'neck',
      channels: { wood: { kind: 'straw', color: '#a9773f' }, bow: { kind: 'straw', color: '#7d5429' }, iron: metal('#5f6168'), pad: leather('#6b4127') },
      build(k) {
        const c = new Vector3(...k.j('Neck1')).lerp(new Vector3(...k.j('Neck2')), 0.75), d = new Vector3(...k.j('Neck2')).sub(new Vector3(...k.j('Neck1'))).normalize(), up = new Vector3(0, d.z, -d.y), top = k.flesh.hit(c, up, 1)!, side = k.flesh.hit(c, [1, 0, 0], 1)!, r = Math.max(side.x, 0.07), skin = k.chain(['Neck1', 'Neck2'])(c), at = (x: number, y: number, z = 0) => new Vector3(x, 0, 0).add(top).addScaledVector(up, y).addScaledVector(d, z);
        // a pad on the neck, and the beam: thick over it, curved up to its ends, each with a knob
        k.strap('pad', c, d, { wide: r * 0.72, thick: r * 0.12, arc: [-72, 72], skin: () => skin });
        const beam = Array.from({ length: 25 }, (_, i) => { const f = i / 12 - 1; return at(f * r * 2.7, r * (0.34 + 0.42 * Math.pow(Math.abs(f), 2.2) - 0.12 * Math.exp(-((f / 0.3) ** 2)))); });
        sweep(k.sink('wood'), beam, (f) => { const v = Math.abs(f * 2 - 1); return [r * (0.38 - 0.13 * v + 0.09 * Math.exp(-(((v - 0.97) / 0.05) ** 2)) + 0.06 * Math.exp(-(((v - 0.42) / 0.12) ** 2))), r * (0.33 - 0.1 * v)]; }, skin, { cols: 12, caps: true, up });
        // the bow: bent wood, up through the beam on both sides and round under the throat and the dewlap, clear of both
        const deep = Math.max(...k.ring(c, d, 32, 0, true).map((q) => -q.p.clone().sub(top).dot(up))) + r * 0.2, wide = r * 1.24, half = deep * 0.5, high = r * 0.98;
        const u = Array.from({ length: 23 }, (_, i) => { const q = (i / 22) * Math.PI; return at(wide * Math.sign(Math.cos(q)) * Math.pow(Math.abs(Math.cos(q)), 0.75), -half - (deep - half) * Math.pow(Math.sin(q), 0.9)); });
        k.cord('bow', [at(wide, high), at(wide, high * 0.4), at(wide, -half * 0.5), ...u, at(-wide, -half * 0.5), at(-wide, high * 0.4), at(-wide, high)], r * 0.09, skin, { cols: 8 });
        for (const x of [-wide, wide]) k.cord('iron', [at(x, high * 0.88, -r * 0.24), at(x, high * 0.88, r * 0.24)], r * 0.05, skin, { cols: 6 });
        // the staple in the middle, and the ring in it
        const m = at(0, r * 0.54);
        for (const s of [-0.28, 0.28]) k.cord('iron', Array.from({ length: 9 }, (_, i) => { const q = (i / 8) * Math.PI * 2; return at(s * r, r * 0.22).addScaledVector(up, Math.cos(q) * r * 0.36).addScaledVector(d, Math.sin(q) * r * 0.34); }), r * 0.055, skin, { cols: 6 });
        sweep(k.sink('iron'), Array.from({ length: 18 }, (_, i) => { const q = (i / 18) * Math.PI * 2; return m.clone().addScaledVector(d, r * 0.42 + Math.cos(q) * r * 0.3).addScaledVector(new Vector3(1, 0, 0), Math.sin(q) * r * 0.3).addScaledVector(up, -r * 0.14 * (1 + Math.cos(q))); }), r * 0.06, skin, { closed: true, cols: 7 });
      },
    },
    {
      id: 'cow-crown', label: 'Festival headdress', about: 'A painted board on the brow under a fan of flowers, with ribbons, for the day the herd comes home.', slot: 'head',
      channels: { board: { kind: 'plastic', color: '#2f6f7a' }, edge: metal('#d6b04c'), strap: leather('#6a3b26'), leaf: cloth('#4f7a3c'), petal: cloth('#d43f38'), petal2: cloth('#f2e9d2'), heart: { kind: 'knit', color: '#edb92f' }, ribbon: cloth('#c4302b'), ribbon2: cloth('#f0e6cf'), mirror: { kind: 'plastic', color: '#e8f1f2' } },
      build(k) {
        const h = headAt(k), hs = headOf(k.traits), s = k.on('Head'), v = (x: number, u: number, a: number) => new Vector3(...h(x, u, a)), upN = new Vector3(0, CP, SP), along = new Vector3(0, -SP, CP), brow = k.flesh.hit(h(0, 0, 0.09), upN, 0.6)!, b = (x: number, a: number, u = 0) => brow.clone().add(new Vector3(x * hs, 0, 0)).addScaledVector(along, a * hs).addScaledVector(upN, u * hs);
        // the straps of it: round the brow behind the eyes and down to the cheeks
        k.strap('strap', h(0, 0, 0.055), along, { wide: 0.019 * hs, thick: 0.005 * hs, limbs: true, arc: [-118, 118], skin: () => s });
        // the board: a shield with a gilt edge, a round mirror and a painted flower
        const shield = (ch: string, g: number, u: number, t: number) => k.bead(ch, b(0, 0.0, u), [0.052 * hs * g, t * hs, 0.064 * hs * g], s, { rows: 10, cols: 22, turn: TILT, warp: (p) => { const q = Math.abs(p.y); p.y = Math.sign(p.y) * Math.pow(q, 0.35); const w = p.z < 0 ? 1.08 : 1 - 0.35 * p.z; p.x *= w; } });
        shield('edge', 1.12, 0.006, 0.0065);
        shield('board', 1, 0.0095, 0.0068);
        k.bead('edge', b(0, 0.012, 0.0155), [0.021 * hs, 0.004 * hs, 0.021 * hs], s, { turn: TILT, rows: 6, cols: 14 });
        k.bead('mirror', b(0, 0.012, 0.0175), [0.016 * hs, 0.004 * hs, 0.016 * hs], s, { turn: TILT, rows: 6, cols: 14 });
        for (let i = 0; i < 8; i++) { const q = (i / 8) * Math.PI * 2; k.bead(i % 2 ? 'petal2' : 'petal', b(Math.sin(q) * 0.031, 0.01 + Math.cos(q) * 0.034, 0.016), [0.0068 * hs, 0.003 * hs, 0.0068 * hs], s, { turn: TILT, rows: 4, cols: 8 }); }
        // the fan over the poll
        const c = v(0, 0.088, 0.018), n = 9;
        for (let row = 0; row < 2; row++) for (let i = 0; i < n - row; i++) {
          const f = (i + row * 0.5) / (n - 1) - 0.5, q = f * 2.75, len = (row ? 0.082 : 0.132) * hs * (1 - 0.2 * f * f), d = new Vector3(Math.sin(q), Math.cos(q), row ? 0.3 : 0.05).normalize(), p = c.clone().addScaledVector(d, len);
          k.cord('leaf', [c, c.clone().lerp(p, 0.5), p], 0.0042 * hs, s, { cols: 5 });
          for (const m of [-1, 1]) k.lock(c.clone().lerp(p, 0.45), d.clone().add(new Vector3(m * 0.55 * Math.cos(q), -m * 0.55 * Math.sin(q), 0.1)), { len: 0.055 * hs, wide: 0.0125 * hs, thick: 0.25, belly: 0.4, points: 4, flat: new Vector3().crossVectors(new Vector3(0, 0, 1), d), skin: s, sink: 'leaf' });
          flower(k, (i + row) % 2 ? 'petal2' : 'petal', 'heart', p, new Vector3(d.x * 0.3, 0.12, 1).normalize(), 0.0275 * hs, s, 7);
        }
        // ribbons from both sides of it, over the cheeks
        k.sides((g) => { for (let i = 0; i < 3; i++) { const a = v(0, 0.052 - 0.014 * i, 0.055).setX((0.083 + 0.004 * i) * hs * g), l = (0.115 + 0.03 * i) * hs; k.cord(i % 2 ? 'ribbon2' : 'ribbon', [a, a.clone().add(new Vector3(0.02 * hs * g, -l * 0.3, l * 0.1)), a.clone().add(new Vector3(0.01 * hs * g, -l * 0.62, l * (0.18 + 0.1 * i))), a.clone().add(new Vector3(0.02 * hs * g, -l * 0.95, l * (0.34 + 0.12 * i)))], [0.0018 * hs, 0.0105 * hs], s, { cols: 6, up: new Vector3(1, 0, 0) }); } flower(k, 'petal', 'heart', v(0, 0.045, 0.055).setX(0.092 * hs * g), new Vector3(g, 0.1, 0.3).normalize(), 0.026 * hs, s, 7); });
      },
    },
    {
      id: 'cow-horncaps', label: 'Horn caps', about: 'Brass balls on the tips of the horns, with tassels; a ribbon rosette for one without horns.', slot: 'head',
      channels: { metal: metal('#d3a944'), tassel: { kind: 'knit', color: '#c2332d' }, ribbon: cloth('#c2332d'), heart: { kind: 'knit', color: '#edb92f' } },
      build(k) {
        const l = hornLine(k), s = k.on('Head'), hs = headOf(k.traits);
        if (!l) { const n = new Vector3(0, CP, SP), p = k.flesh.hit(headAt(k)(0, 0.02, 0.07), n, 0.6)!; p.addScaledVector(n, 0.021 * hs); flower(k, 'ribbon', 'heart', p, n, 0.052 * hs, s, 9); flower(k, 'ribbon', 'heart', p.clone().addScaledVector(n, 0.004 * hs), n, 0.034 * hs, s, 7); for (const x of [-1, 1]) k.cord('ribbon', [p, p.clone().add(new Vector3(x * 0.04, -0.01, 0.045).multiplyScalar(hs)), p.clone().add(new Vector3(x * 0.055, -0.055, 0.075).multiplyScalar(hs))], [0.0022 * hs, 0.0125 * hs], s, { cols: 6, up: n }); return; }
        k.sides((g) => {
          const at = (f: number) => { const p = l.at(f); return p.setX(p.x * g); }, tip = at(0.985), d = at(1).sub(at(0.9)).normalize();
          sweep(k.sink('metal'), [0.76, 0.79, 0.86, 0.94, 0.99].map(at), (f) => { const r = l.r(0.76 + 0.23 * f) + 0.0028 * hs + (f < 0.06 ? 0.003 * hs : 0); return [r * lerp(l.flat, 1, f), r]; }, s, { cols: 12, caps: true });
          k.bead('metal', tip.clone().addScaledVector(d, 0.006 * hs), 0.0155 * hs, s, { rows: 8, cols: 12 });
          const h = at(0.77), r = l.r(0.77), p = h.clone().add(new Vector3(0, -r * 1.25, 0));
          tassel(k, 'tassel', 'metal', p, 0.058 * hs, s);
        });
      },
    },
    {
      id: 'cow-nosering', label: 'Nose ring', about: 'A steel ring through the nose, to lead a bull by.', slot: 'face',
      channels: { metal: metal('#cfd2d6') },
      build(k) {
        const hs = headOf(k.traits), tip = alongAt(TIP, k.b('muzzle')), h = headAt(k), s = k.on('Head'), c = new Vector3(...h(0, 0.004, tip + 0.012)), R = 0.031 * hs;
        // (it hangs, whatever way the nose points)
        sweep(k.sink('metal'), Array.from({ length: 22 }, (_, i) => { const q = (i / 22) * Math.PI * 2; return c.clone().add(new Vector3(Math.sin(q) * R * 0.92, -R * 0.86 + Math.cos(q) * R, 0.005 * hs * (1 - Math.cos(q)))); }), 0.0042 * hs, s, { closed: true, cols: 8 });
        for (const x of [-1, 1]) k.bead('metal', c.clone().add(new Vector3(x * R * 0.9, -R * 0.86, 0.005 * hs)), 0.0062 * hs, s, { rows: 5, cols: 7 });
      },
    },
    {
      id: 'cow-eartags', label: 'Ear tags', about: 'A yellow tag in each ear, for the herd book.', slot: 'face',
      channels: { tag: { kind: 'plastic', color: '#e9b92c' }, mark: { kind: 'rubber', color: '#3a2f22' } },
      build(k) {
        const h = headAt(k), hs = headOf(k.traits), line = earLine(k.traits), hangs = k.opt('ears') === 'hanging', f = hangs ? 0.5 : 0.42;
        k.sides((s, side) => {
          const p = curve(line.map((q) => new Vector3(...h(...q))))(f), z = new Vector3(hangs ? 0.55 : 0, 0, 1).normalize(), w = 0.021 * hs;
          p.x *= s; z.x *= s;
          const skin = k.on(side + 'Ear'), c = p.clone().addScaledVector(z, 0.016 * hs).add(new Vector3(0, -w * 1.1, 0)), m = new Matrix4().makeRotationY(Math.atan2(z.x, z.z));
          k.bead('mark', p.clone().addScaledVector(z, 0.0165 * hs), [w * 0.24, w * 0.24, w * 0.3], skin, { rows: 5, cols: 8 });
          k.bead('tag', c, [w, w * 1.25, w * 0.13], skin, { rows: 10, cols: 16, turn: [0, deg(Math.atan2(z.x, z.z)), 0], warp: (q) => { const e = Math.max(Math.abs(q.x), Math.abs(q.y), 1e-3), l = Math.hypot(q.x, q.y); const g = l > 0.01 ? lerp(1, l / e, 0.62) : 1; q.x *= g; q.y *= g; if (q.y > 0.2) q.x *= 1 - 0.45 * (q.y - 0.2); q.z = Math.sign(q.z) * Math.pow(Math.abs(q.z), 0.3); } });
          // (its number, as strokes)
          for (const [x, y, a, b2] of [[-0.42, -0.25, 0.09, 0.62], [0, -0.25, 0.09, 0.62], [0.36, -0.02, 0.4, 0.1], [0.36, -0.48, 0.4, 0.1], [0.5, -0.25, 0.09, 0.5]]) box(k.sink('mark'), m.clone().setPosition(c.clone().add(new Vector3(x * w, y * w, 0).applyMatrix4(m)).addScaledVector(z, w * 0.135)), [a * w, b2 * w, w * 0.05], skin);
        });
      },
    },
    {
      id: 'cow-panniers', label: 'Pack baskets', about: 'Two wicker baskets of hay on a wooden pack saddle, girthed over a pad.', slot: 'back',
      channels: { pad: { kind: 'check', color: '#8a3b32' }, hem: cloth('#e3d3ae'), basket: { kind: 'straw', color: '#c19a58' }, rim: { kind: 'braid', color: '#8f6a35' }, wood: { kind: 'straw', color: '#7b5430' }, strap: leather('#5b3a26'), metal: metal('#b9b3a4'), hay: { kind: 'straw', color: '#d9bf62' } },
      build(k) {
        const g = k.need('girth'), sad = k.need('saddle'), t = g.r * 0.045, body = k.on('Body'), z0 = sad.at.z - g.r * 0.1, line = backLine(k, 0.36, 0.9);
        k.cover('pad', line, { reach: g.r * 2.1, off: t * 0.5, thick: t, hem: 'hem', rows: 12 });
        const strap = k.strap('strap', [0, sad.at.y - g.r, z0 + g.r * 0.35], [0, 0, 1], { wide: g.r * 0.2, thick: t * 0.9, off: t * 1.9 });
        buckle(k, 'metal', strap[Math.round(strap.length * 0.36)], g.r * 0.24, new Vector3(0, 1, 0), k.trunkAt(strap[Math.round(strap.length * 0.36)].p));
        // two crosses of wood over the back, a rail on either side
        const top = (z: number) => k.flesh.hit([0, sad.at.y - g.r * 0.8, z], [0, 1, 0], 2, true) ?? sad.at;
        for (const dz of [-0.52, 0.52]) for (const s of [1, -1]) { const q = top(z0 + dz * g.r), side = k.flesh.hit([0, q.y - g.r * 0.55, q.z], [s, 0, 0], 2, true)!; const lo = side.clone().add(new Vector3(s * t * 3.2, 0, 0)), hi = q.clone().add(new Vector3(-s * g.r * 0.26, g.r * 0.36, 0)); k.cord('wood', [lo, lo.clone().lerp(hi, 0.45).add(new Vector3(s * g.r * 0.1, g.r * 0.1, 0)), hi], [g.r * 0.05, g.r * 0.075], body, { cols: 8 }); }
        for (const s of [1, -1]) {
          const q = top(z0), side = k.flesh.hit([0, q.y - g.r * 0.7, z0], [s, 0, 0], 2, true)!, x = side.x + s * (g.r * 0.56), y = q.y - g.r * 0.2, R = g.r * 0.53;
          k.cord('wood', [new Vector3(side.x + s * t * 4, q.y - g.r * 0.42, z0 - g.r * 0.72), new Vector3(side.x + s * t * 4, q.y - g.r * 0.42, z0 + g.r * 0.72)], g.r * 0.05, body, { cols: 8 });
          const m = new Matrix4().makeScale(1, 1, 1.42).setPosition(new Vector3(x, y, z0)), rows: [number, number][] = [[0.001, -1.95], [0.66, -1.95], [0.74, -1.85]];
          for (let i = 0; i <= 8; i++) rows.push([0.76 + 0.24 * (i / 8) + (i % 2 ? 0.035 : -0.01), -1.75 + 1.75 * (i / 8)]);
          lathe(k.sink('basket'), [...rows, [0.92, 0.02], [0.86, -0.35], [0.001, -0.4]].map(([a, b]) => [a * R, b * R] as [number, number]), m, body, { cols: 22, warp: (p, a, i) => { if (i > 2 && i < 12) { const w = 1 + 0.028 * Math.cos(a * 11 + (i % 2) * Math.PI); p.x *= w; p.z *= w; } } });
          for (const yy of [0.02, -0.95]) sweep(k.sink('rim'), Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * Math.PI * 2, e = yy > 0 ? 1.0 : 0.88; return new Vector3(x + Math.cos(a) * R * e, y + yy * R, z0 + Math.sin(a) * R * 1.42 * e); }), R * (yy > 0 ? 0.085 : 0.045), body, { closed: true, cols: 7 });
          k.bead('hay', [x, y - R * 0.05, z0], [R * 0.86, R * 0.42, R * 1.24], body, { rows: 7, cols: 14, warp: (p) => { p.y *= 1 + 0.25 * Math.sin(p.x * 7 + p.z * 5); } });
          for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(hash(i)) * 0.85; k.lock([x + Math.cos(a) * r * R, y + R * 0.12, z0 + Math.sin(a) * r * R * 1.35], [Math.cos(a) * 0.9, 0.75, Math.sin(a) * 0.9], { len: R * (0.5 + 0.4 * hash(i * 3)), wide: R * 0.055, thick: 0.5, droop: 0.45, points: 3, skin: body, sink: 'hay' }); }
          for (const dz of [-0.42, 0.42]) k.cord('strap', [new Vector3(x - s * R * 0.2, y - R * 1.93, z0 + dz * R), new Vector3(x + s * R * 0.82, y - R * 1.75, z0 + dz * R), new Vector3(x + s * R * 0.92, y - R * 0.9, z0 + dz * R), new Vector3(x + s * R * 1.03, y + R * 0.06, z0 + dz * R), new Vector3(x, y + R * 0.4, z0 + dz * R), new Vector3(side.x + s * t * 4, q.y - g.r * 0.38, z0 + dz * R)], [R * 0.03, R * 0.09], body, { cols: 6, up: new Vector3(s, 0.3, 0) });
        }
      },
    },
    {
      id: 'cow-festcloth', label: 'Festival cloth', about: 'A red cloth with a border, little mirrors and tassels all along its hem.', slot: 'body',
      channels: { cloth: cloth('#a8262c'), band: cloth('#e2a93a'), hem: { kind: 'braid', color: '#e2a93a' }, mirror: { kind: 'plastic', color: '#e8f1f2' }, tassel: { kind: 'knit', color: '#2f6a78' }, metal: metal('#d3a944') },
      build(k) {
        const g = k.need('girth'), t = g.r * 0.045, out = k.cover('cloth', backLine(k, 0.02, 0.92, 8), { reach: g.r * 2.45, off: t * 0.5, thick: t, hem: 'hem', rows: 20, cols: 28 }), rows = out.length, cols = out[0].length, mid = (cols - 1) / 2, nor = (i: number, j: number) => { const a = out[Math.min(rows - 1, i + 1)][j].clone().sub(out[Math.max(0, i - 1)][j]), b = out[i][Math.min(cols - 1, j + 1)].clone().sub(out[i][Math.max(0, j - 1)]), n = a.cross(b).normalize(); return n.dot(new Vector3(out[i][j].x, 0.12, 0)) < 0 ? n.negate() : n; }, skin = (p: Vector3) => k.trunkAt(p);
        // the border a hand's breadth in from the edge, and one along the back
        const run = (pts: [number, number][]) => sweep(k.sink('band'), pts.map(([i, j]) => out[i][j].clone().addScaledVector(nor(i, j), t * 0.4)), () => [t * 0.55, g.r * 0.05], skin, { cols: 6, up: new Vector3(0, 1, 0) });
        for (const j of [3, cols - 4]) run(Array.from({ length: rows - 4 }, (_, i) => [i + 2, j] as [number, number]));
        for (const j of [5, 9, cols - 10, cols - 6]) for (let i = 4; i < rows - 2; i += 4) { const p = out[i][j], n = nor(i, j), [x, y] = across(n), q = p.clone().addScaledVector(n, t * 0.25), s = skin(p); sweep(k.sink('band'), Array.from({ length: 10 }, (_, m) => { const a = (m / 10) * Math.PI * 2; return q.clone().addScaledVector(x, Math.cos(a) * g.r * 0.1).addScaledVector(y, Math.sin(a) * g.r * 0.1); }), g.r * 0.03, s, { closed: true, cols: 5 }); k.lock(q.clone().addScaledVector(n, -g.r * 0.01), n, { len: g.r * 0.05, wide: g.r * 0.1, thick: 1, belly: 0.7, points: 3, skin: s, sink: 'mirror' }); }
        for (const j of [0, cols - 1]) for (let i = 0; i < rows; i += 2) tassel(k, 'tassel', 'metal', out[i][j].clone().add(new Vector3(0, -g.r * 0.03, 0)), g.r * 0.24, skin(out[i][j]));
        const c = new Vector3(0, g.at.y, out[rows - 3][mid].z), s = k.strap('band', c, [0, 0, 1], { wide: g.r * 0.17, thick: t, off: t * 1.9 });
        buckle(k, 'metal', s[Math.round(s.length * 0.4)], g.r * 0.2, new Vector3(0, 1, 0), k.trunkAt(s[Math.round(s.length * 0.4)].p));
      },
    },
    {
      id: 'cow-harness', label: 'Cart harness', about: 'A padded breast band, a saddle pad, traces to a swingletree and a breeching round the stern.', slot: 'body',
      channels: { strap: leather('#4a2d20'), pad: leather('#8b4a2c'), metal: metal('#c9a552'), wood: { kind: 'straw', color: '#a9773f' }, iron: metal('#5f6168') },
      build(k) {
        const g = k.need('girth'), t = g.r * 0.05, w = g.r * 0.16, [, sy, sz] = k.j('LeftUpperArm'), [, hy, hz] = k.j('LeftThigh'), y1 = sy - 0.005, c1 = new Vector3(0, y1, g.at.z), c2 = new Vector3(0, hy - 0.03, hz + 0.12);
        // the pad over the back and its girth, with a ring for the reins on either side
        k.strap('pad', g.at, [0, 0, 1], { wide: g.r * 0.36, thick: t * 1.7, arc: [-58, 58], off: t * 0.2 });
        const s = k.strap('strap', g.at, [0, 0, 1], { wide: w, thick: t * 0.8, off: t * 1.5 }), n = s.length, b = s[Math.round(n * 0.34)];
        buckle(k, 'metal', b, w * 1.35, new Vector3(0, 1, 0), k.trunkAt(b.p));
        for (const f of [0.07, 0.93]) { const q = s[Math.round(n * f)], z = new Vector3(0, 0, 1), sk = k.trunkAt(q.p); sweep(k.sink('metal'), Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return q.p.clone().addScaledVector(q.n, w * 0.42 * (1 + Math.cos(a))).addScaledVector(z, Math.sin(a) * w * 0.42); }), w * 0.09, sk, { closed: true, cols: 6 }); }
        // round the breast from one side of the girth to the other: a pad with a strap over it
        const front = [...round(k, c1, [88, 70, 54, 40, 26], t * 1.1), ...round(k, c1, [0], t * 1.1), ...round(k, c1, [26, 40, 54, 70, 88], t * 1.1, -1)];
        belt(k, 'pad', front, w * 1.7, t * 1.0);
        belt(k, 'strap', front.map((q) => ({ p: q.p.clone().addScaledVector(q.n, t * 0.75), n: q.n })), w * 0.8, t * 0.7);
        for (const f of [2, front.length - 3]) buckle(k, 'metal', { p: front[f].p.clone().addScaledVector(front[f].n, t * 1.5), n: front[f].n }, w * 1.0, new Vector3().crossVectors(new Vector3(0, 1, 0), front[f].n));
        // over the neck in front of the withers, to hold it up
        const e0 = front[2].p, n1 = k.j('Neck1'), lean = new Vector3(0, -(n1[2] - 0.03 - e0.z), n1[1] + 0.12 - e0.y).normalize();
        k.strap('strap', [0, e0.y, e0.z], lean, { wide: w * 0.7, thick: t * 0.8, off: t * 0.4, arc: [-90, 90], limbs: true });
        // the breeching, from the girth along the flank and round the stern, carried by a strap over the croup
        const stern = (g1: 1 | -1) => round(k, c2, [62, 84, 104, 122, 138, 152], t * 1.1, g1), L = stern(1), R = stern(-1), back = round(k, c2.clone().setZ(hz), [180], t * 1.4);
        belt(k, 'strap', [...L, ...back, ...R.reverse()], w * 0.9, t * 0.75);
        for (const g1 of [1, -1] as const) {
          const a = s[Math.round(n * (g1 > 0 ? 0.3 : 0.7))], e = round(k, c2, [62], t * 1.1, g1)[0], mid = [0.33, 0.67].map((f) => { const q = a.p.clone().lerp(e.p, f), h = k.flesh.hit([0, q.y, q.z], [g1, 0, 0], 2, true)!; return { p: h.add(new Vector3(g1 * t, 0, 0)), n: new Vector3(g1, 0, 0) }; });
          belt(k, 'strap', [a, ...mid, e], w * 0.6, t * 0.65);
          const q = round(k, c2, [100], t * 1.6, g1)[0];
          k.bead('metal', q.p, [w * 0.3, w * 0.5, w * 0.5], k.skinAt(q.p), { rows: 6, cols: 10 });
          if (g1 > 0) k.strap('strap', [0, q.p.y, q.p.z], [0, 0, 1], { wide: w * 0.6, thick: t * 0.7, off: t * 0.4, arc: [-90, 90], limbs: true });
        }
      },
    },
    {
      id: 'cow-anklets', label: 'Jingle anklets', about: 'A red band with little bells above each hoof.', slot: 'feet',
      channels: { band: cloth('#b3302c'), metal: metal('#d9b04a') },
      build(k) {
        for (const [bone, up] of [['Paw', 'Hand'], ['Toe', 'Foot']]) for (const side of ['Left', 'Right']) {
          const a = new Vector3(...k.j(side + bone)), b = new Vector3(...k.j(side + up)), c = a.clone().lerp(b, 0.34), z = b.clone().sub(a).normalize(), skin = k.on(side + up), r = 0.027, out = k.strap('band', c, z, { wide: r * 1.35, thick: r * 0.2, limbs: true, cols: 18, round: true, skin: () => skin });
          out.forEach((q, i) => { if (i % 2) return; const p = q.p.clone().addScaledVector(z, -r * 0.62).addScaledVector(q.n, r * 0.12); k.bead('metal', p, r * 0.27, skin, { rows: 5, cols: 8 }); });
        }
      },
    },
    {
      id: 'cow-tailbow', label: 'Tail bow', about: 'A ribbon tied round the tail above its tuft.', slot: 'tail',
      channels: { ribbon: { kind: 'stripe', color: '#cf3b45' }, knot: cloth('#a92a35') },
      build(k) {
        const tail = k.skel.roles.tail, n = tail.length, bone = tail[Math.max(0, n - 3)], p = new Vector3(...k.j(bone)).lerp(new Vector3(...k.j(tail[n - 2])), 0.5), skin = k.on(bone), r = 0.024, back = p.clone().add(new Vector3(0, 0, -r * 0.95));
        k.cord('knot', Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return p.clone().add(new Vector3(Math.sin(a) * r * 1.02, 0, Math.cos(a) * r * 1.02)); }), [r * 0.42, r * 0.3], skin, { cols: 6 });
        k.bead('knot', back, [r * 0.6, r * 0.62, r * 0.45], skin, { rows: 7, cols: 10 });
        for (const s of [1, -1]) {
          // a loop and an end on either side
          k.cord('ribbon', [back, back.clone().add(new Vector3(s * r * 1.7, r * 1.35, -r * 0.35)), back.clone().add(new Vector3(s * r * 3.2, r * 0.85, -r * 0.3)), back.clone().add(new Vector3(s * r * 2.6, -r * 0.45, -r * 0.25)), back], [r * 0.12, r * 0.72], skin, { cols: 8, up: new Vector3(0, 0, 1).cross(new Vector3(1, 0, 0)) });
          k.cord('ribbon', [back, back.clone().add(new Vector3(s * r * 0.8, -r * 1.6, -r * 0.35)), back.clone().add(new Vector3(s * r * 1.6, -r * 3.6, -r * 0.2))], [r * 0.12, r * 0.62], skin, { cols: 8, up: new Vector3(0, 0, 1) });
        }
      },
    },
  ];
}

function CLIPS(): Record<string, AnimalClip | null> {
  const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
  const also = (name: string, more: AnimalClip['fn']): AnimalClip => { const q = QUADRUPED[name]; return { ...q, fn: (p, t, u, a) => (q.fn(p, t, u, a), more(p, t, u, a)) }; };
  // (a raised tail hangs over at its end, like the handle of a pump)
  const pump = (p: APose, k: number): void => { p.tail({ curl: -62 * k }); };
  return {
    ...fights(['Jab', 'Butt', 'Charge']),
    // cattle do not sit and do not creep
    Sit: null, SitDown: null, StandUp: null, Sneak: null,
    Walk: also('Walk', (p, _t, u) => swing(p, u, 0.8)),
    WalkBack: also('WalkBack', (p, _t, u) => swing(p, u, 0.5)),
    Trot: also('Trot', (p, _t, u) => (swing(p, u, 1.2), pump(p, 0.6))),
    Canter: also('Canter', (p, _t, u) => (swing(p, u, 1.4), pump(p, 0.8))),
    Run: also('Run', (p, _t, u) => (swing(p, u, 1.7), pump(p, 1))),
    Jump: clip('Jump', 'move', 1.3, false, (p, t, _u, a) => {
      carried(p, a, ramp(t, 0.2, 0.45));
      // heavy: it rocks back, heaves the forehand up and throws the rest after it
      const g = hold(t, 0, 0.3, 0.34, 0.5), v = Math.max(0, Math.min(1, (t - 0.46) / 0.42)), rise = 4 * v * (1 - v), land = hold(t, 0.84, 0.98, 1.04, 1.3);
      p.y += -0.17 * g + 0.4 * rise - 0.15 * land;
      p.z -= 0.05 * g;
      p.up += keys(t, [[0, 0], [0.24, 4], [0.36, 6], [0.52, 19], [0.7, 0], [0.88, -14], [1.04, -3], [1.3, 0]]);
      p.spine({ arch: 9 * g - 6 * rise + 9 * land });
      const fore = hold(t, 0.3, 0.42, 0.76, 0.9), hind = hold(t, 0.46, 0.58, 0.82, 0.94);
      p.leg('F', { flat: 1 - fore, up: 0.4 * rise + 0.34 * hold(t, 0.27, 0.5, 0.62, 0.88), ahead: keys(t, [[0.3, 0], [0.52, 0.12], [0.8, 0.24], [0.94, 0.05], [1.3, 0]]), flex: 88 * hold(t, 0.34, 0.52, 0.62, 0.84), curl: 50 * fore });
      p.leg('H', { flat: 1 - hind, up: 0.4 * rise + 0.12 * hold(t, 0.6, 0.76, 0.8, 0.94), ahead: keys(t, [[0, 0], [0.3, 0.1], [0.54, -0.3], [0.76, -0.06], [0.94, 0.14], [1.3, 0]]), tip: 34 * hold(t, 0.34, 0.46, 0.47, 0.56), curl: 44 * hind });
      p.level(0.7);
      p.tail({ up: 30 * hold(t, 0.4, 0.62, 0.72, 1.1), curl: -40 * hold(t, 0.4, 0.62, 0.72, 1.1) });
      p.ears({ back: 24 * hold(t, 0.38, 0.54, 0.86, 1.2) });
      swing(p, t * 1.6, 1.8 * hold(t, 0.3, 0.5, 1, 1.3));
    }, { marks: { leap: 0.46, land: 0.88 } }),
    LieDown: clip('Lie down, knees first', 'rest', 3.6, false, (p, t, _u, a) => {
      carried(p, a);
      // it looks at the place, goes down on one knee and the other, and then lets the hindquarters fall
      const kl = ramp(t, 0.55, 1.15), kr = ramp(t, 0.95, 1.6), h = keys(t, [[1.7, 0], [2.7, 1.0], [2.9, 0.975], [3.2, 1]]), s = hold(t, 0, 0.7, 1.4, 2.4);
      couch(p, a, kl, kr, h);
      p.neck({ up: -26 * s + 5 * hold(t, 2.2, 2.6, 2.8, 3.5) }).head({ up: 12 * s });
      p.z += 0.05 * hold(t, 1.5, 1.9, 2.2, 2.9);
      p.roll += -2.5 * hold(t, 0.4, 0.8, 1, 1.4) + 5 * hold(t, 1.7, 2.3, 2.5, 3.1);
      p.shift('HL', { ahead: 0.12 * hold(t, 1.2, 1.6, 1.8, 2.4) });
      p.tail({ up: 10 * hold(t, 1.7, 2.1, 2.3, 2.9) - 6 * h, sweep: 40 * h });
      swing(p, t * 0.8, 0.6 * hold(t, 0.6, 1.2, 2.8, 3.4));
      p.ears({ back: 8 * s });
      p.blink(blinks(t, 1.2, 2.75));
    }, { into: 'Lie', marks: { knees: 1.4, down: 2.7 } }),
    Lie: clip('Lie, its feet under it', 'rest', 6, true, (p, t, u, a) => {
      carried(p, a);
      lying(p, a);
      p.breathe(u * 2, 1.2);
      p.neck({ left: 12 * wave(u), up: 3 * wave(u + 0.3) }).head({ left: 8 * wave(u), tilt: 3 * wave(u + 0.2) });
      p.tail({ wave: 4, at: u });
      p.ears({ turn: 20 * hold(t, 1.4, 1.55, 1.7, 1.9) + 20 * hold(t, 1.9, 2.05, 2.2, 2.5) }, 'R').ears({ back: 16 * hold(t, 4, 4.1, 4.2, 4.4) }, 'L');
      p.blink(blinks(t, 0.7, 2.9, 4.8));
    }),
    FallAsleep: clip('Lay its head on its flank', 'rest', 3, false, (p, t, _u, a) => {
      carried(p, a);
      lying(p, a);
      const nod = hold(t, 0.1, 0.6, 0.8, 1.1);
      p.neck({ up: -12 * nod }).head({ up: -8 * nod });
      curled(p, ramp(t, 1, 2.8), a);
      p.blink(keys(t, [[0, 0], [0.6, 0.8], [0.95, 0.3], [2, 0.5], [2.8, 1]]));
    }, { into: 'Sleep' }),
    Sleep: clip('Sleep', 'rest', 5, true, (p, t, u, a) => {
      carried(p, a);
      lying(p, a);
      curled(p, 1, a);
      p.breathe(u, 2);
      p.blink(1);
      p.ears({ back: 14 * hold(t, 3, 3.05, 3.1, 3.25) + 14 * hold(t, 3.3, 3.35, 3.4, 3.6) }, 'R');
    }),
    GetUp: clip('Get up, hindquarters first', 'rest', 3, false, (p, t, _u, a) => {
      carried(p, a);
      // it throws its head ahead, the hindquarters go up while it still kneels, and then one foreleg after the other
      const h = 1 - keys(t, [[0.35, 0], [1.25, 1.02], [1.5, 1]]), kr = 1 - ramp(t, 1.5, 2.1), kl = 1 - ramp(t, 1.95, 2.55), g = hold(t, 0.1, 0.45, 0.8, 1.5);
      couch(p, a, kl, kr, Math.max(0, h));
      p.z += -0.07 * hold(t, 0, 0.3, 0.4, 0.7) + 0.1 * hold(t, 0.45, 0.9, 1.3, 2.2);
      p.neck({ up: 14 * hold(t, 0, 0.3, 0.4, 0.8) - 22 * g + 10 * hold(t, 1.6, 2.1, 2.3, 2.9) }).head({ up: 16 * g });
      p.leg('FL', { up: 0.05 * hold(t, 2, 2.25, 2.3, 2.5) });
      p.tail({ up: 14 * hold(t, 0.5, 1, 1.4, 2) - 6 * Math.max(0, h), sweep: 40 * Math.max(0, h) });
      swing(p, t * 0.9, hold(t, 0.5, 1, 2.3, 2.9));
      p.ears({ back: 14 * g });
    }, { into: 'Idle', marks: { hind: 1.25, up: 2.55 } }),

    EatStart: clip('Head down to graze', 'eat', 1.4, false, (p, t, _u, a) => (carried(p, a), browse(p, a, keys(t, [[0, 0], [1.05, 1.02], [1.4, 1]])), swing(p, t, 0.8 * hold(t, 0.2, 0.6, 0.9, 1.4))), { into: 'Eat' }),
    EatEnd: clip('Head up again', 'eat', 1.4, false, (p, t, _u, a) => (carried(p, a), browse(p, a, 1 - ramp(t, 0, 1.15)), chew(p, t * 1.5, hold(t, 0, 0.2, 1, 1.35)), swing(p, t, 0.8 * hold(t, 0.2, 0.6, 0.9, 1.4))), { into: 'Idle' }),
    Drink: clip('Drink', 'eat', 4, true, (p, t, u, a) => {
      carried(p, a);
      // the lips stay in the water and it draws it up; the throat goes
      browse(p, a, 1, 0.01);
      p.jaw(4 + 2 * wave(t * 1.5));
      p.neck({ up: 1.2 * wave(t * 1.5) });
      p.turn('Dewlap', 5 * Math.max(0, wave(t * 1.5 + 0.2)), 0, 0);
      p.breathe(u * 2, 0.6);
      p.ears({ back: 7 * Math.abs(wave(t * 0.75)) }).ears({ turn: 18 * hold(t, 2.2, 2.35, 2.5, 2.8) }, 'R');
      lash(p, 0.4 * hold(t, 1, 1.4, 1.5, 2));
      p.blink(blinks(t, 1.4, 3.1));
    }),
    Sniff: clip('Sniff the ground', 'eat', 3, true, (p, t, u, a) => {
      carried(p, a);
      browse(p, a, 1, 0.09 + 0.03 * wave(t));
      p.neck({ left: 15 * wave(u) }).head({ left: 8 * wave(u + 0.06), up: 4 + 2 * wave(t * 3) });
      p.breathe(t * 2, 0.45);
      p.ears({ back: -8 });
      wag(p, t, 8, 1 / 3);
      p.blink(blinks(t, 1.8));
    }),
    Eat: clip('Graze', 'eat', 6, true, (p, t, u, a) => {
      carried(p, a);
      // the tongue takes a tuft in, the head jerks and tears it off; five of them in an arc, and then it chews
      const bite = hold(t, 0, 0.3, 4.1, 4.5), at = (t * 5) / 4, tear = bite * Math.pow(Math.max(0, wave(at)), 3);
      browse(p, a, 1, 0.035 + 0.05 * tear + 0.09 * hold(t, 4.3, 4.7, 5.4, 5.95));
      p.neck({ left: 15 * wave(u) }).head({ left: 9 * wave(u + 0.04) + 5 * tear, up: 5 * tear, tilt: 4 * wave(u * 2) });
      p.jaw(bite * (6 + 5 * wave(at + 0.6)));
      chew(p, t * 1.5, 1 - bite);
      p.scales.set('Tongue', [1, 1 + 0.5 * bite * Math.max(0, wave(at + 0.65)), 1 + 0.5 * bite * Math.max(0, wave(at + 0.65))]);
      p.breathe(u * 2, 0.5);
      p.ears({ turn: 16 * hold(t, 1, 1.15, 1.3, 1.6) }, 'L').ears({ back: 12 * hold(t, 3, 3.1, 3.2, 3.5) }, 'R');
      lash(p, 0.55 * hold(t, 2.2, 2.6, 2.7, 3.2) - 0.45 * hold(t, 3, 3.35, 3.4, 3.9));
      swing(p, t, 0.15);
      p.blink(blinks(t, 0.6, 2.5, 4.9));
    }),
    Call: clip('Moo', 'voice', 2.6, false, (p, t, _u, a) => {
      carried(p, a);
      // it fills itself, stretches its neck out, and the sound goes on till it has none left
      const k = hold(t, 0.35, 0.75, 1.75, 2.4), b = hold(t, 0, 0.3, 0.4, 0.8);
      p.neck({ up: 7 * b - 10 * k }).head({ up: 34 * k - 5 * b });
      p.z += 0.035 * k;
      p.up -= 1.5 * k;
      p.spine({ arch: -4 * b + 7 * hold(t, 0.6, 1.6, 1.8, 2.5) });
      p.jaw(27 * hold(t, 0.55, 0.85, 1.55, 2.05) + 1.2 * k * wave(t * 8));
      p.turn('Tongue', -6 * k);
      p.ears({ back: 16 * k, out: 8 * k });
      p.tail({ up: 12 * k });
      p.turn('Dewlap', 0, 0, 3 * k * wave(t * 4));
      p.blink(0.55 * k);
    }, { marks: { call: 0.6 } }),
    Happy: clip('Frisk about', 'feel', 1.7, true, (p, t, u, a) => {
      carried(p, a, 0.7);
      // out on the grass in spring: down in front, the heels thrown up to one side, and back
      const g = hold(t, 0.05, 0.3, 0.34, 0.5), v = Math.max(0, Math.min(1, (t - 0.42) / 0.52)), up = 4 * v * (1 - v), land = hold(t, 0.9, 1.04, 1.1, 1.4);
      p.y += -0.13 * g + 0.2 * up - 0.1 * land;
      p.up += 8 * g - 21 * hold(t, 0.36, 0.7, 0.74, 1.05) + 3 * land;
      p.hips(-7 * up, 0, 9 * up);
      p.spine({ arch: 7 * g - 5 * up, left: 9 * up });
      p.leg('F', { up: 0.14 * up, flex: 26 * up, flat: 1 - 0.7 * up });
      const kick = hold(t, 0.5, 0.72, 0.76, 0.98);
      p.leg('HL', { up: 0.2 * up + 0.46 * kick, ahead: -0.62 * kick, out: 0.2 * kick, flat: 1 - Math.min(1, 2 * up), curl: 30 * kick }).leg('HR', { up: 0.2 * up + 0.4 * kick, ahead: -0.5 * kick, out: -0.12 * kick, flat: 1 - Math.min(1, 2 * up), curl: 40 * kick });
      p.neck({ up: 8 * g - 10 * up + 5 * wave(u), left: 8 * wave(u + 0.1) }).head({ up: 14 * up, tilt: 10 * wave(u + 0.2) });
      p.jaw(9);
      p.tail({ up: 30 * up, curl: 30 * up - 50, wave: 12, at: u * 2 });
      p.ears({ back: 14 * up, out: 14 * land });
      swing(p, u, 2);
    }, { marks: { kick: 0.74 } }),
    Threaten: clip('Show its horns', 'fight', 3, true, (p, t, u, a) => {
      carried(p, a);
      // side on, as big as it can be, the brow down and shaken
      lower(p, a, 0.85);
      p.spine({ left: 9, arch: 6 });
      p.neck({ left: 6 + 3 * wave(u) }).head({ tilt: 12 * hold(t, 1, 1.2, 1.3, 1.5) - 12 * hold(t, 1.35, 1.55, 1.6, 1.9), left: 4 * wave(u + 0.1), up: 2 * wave(u * 2) });
      p.leg('FL', { ahead: 0.12 }).leg('HR', { ahead: 0.12 });
      p.breathe(u * 3, 1.4);
      p.ears({ back: 26 });
      p.tail({ up: 12, wave: 6, at: u * 2 });
      p.jaw(3 * hold(t, 2, 2.1, 2.4, 2.6));
      p.blink(blinks(t, 0.5));
    }),
    Attack: clip('Butt', 'fight', 1.2, false, (p, t, _u, a) => {
      carried(p, a);
      const w = hold(t, 0, 0.34, 0.38, 0.52), s = keys(t, [[0.36, 0], [0.54, 1], [0.62, 0.9], [0.8, 0.75], [1.2, 0]]), toss = hold(t, 0.54, 0.7, 0.76, 1.15);
      p.z += -0.16 * w + 0.3 * s;
      p.y += -0.08 * w - 0.05 * s;
      p.up += 3 * w - 5 * s + 6 * toss;
      p.spine({ arch: 9 * w - 6 * s });
      lower(p, a, Math.max(ramp(t, 0.05, 0.34) * (1 - ramp(t, 0.8, 1.2)), 0));
      p.neck({ up: -8 * s + 40 * toss }).head({ up: 24 * toss, tilt: 14 * toss });
      p.leg('FL', { ahead: 0.32 * s, up: 0.12 * hold(t, 0.36, 0.44, 0.45, 0.54), flex: 30 * hold(t, 0.36, 0.44, 0.44, 0.54) });
      p.leg('FR', { ahead: 0.16 * s, up: 0.09 * hold(t, 0.4, 0.49, 0.49, 0.58) });
      p.leg('H', { tip: 22 * s });
      p.ears({ back: 34 * Math.max(w, s) });
      p.tail({ up: 26 * s + 10 * toss, curl: -20 * s });
      swing(p, t * 2, 1.5 * s);
    }, { marks: { hit: 0.54 } }),

    ChewCud: clip('Chew the cud', 'eat', 8, true, (p, t, u, a) => {
      carried(p, a);
      cud(p, t);
      p.x += 0.02;
      p.roll -= 1;
      p.leg('HR', { ahead: 0.09, tip: 5 });
      p.breathe(u * 3, 0.9);
      p.neck({ left: 4 * wave(u) });
      wag(p, t, 7, 0.25);
      lash(p, 0.7 * hold(t, 4.2, 4.6, 4.7, 5.3));
      p.ears({ turn: 18 * hold(t, 2, 2.12, 2.2, 2.45) }, 'L').ears({ back: 14 * hold(t, 5, 5.1, 5.2, 5.5) }, 'R');
    }),
    Ruminate: clip('Lie and chew the cud', 'rest', 8, true, (p, t, u, a) => {
      carried(p, a);
      lying(p, a);
      cud(p, t);
      p.breathe(u * 3, 1.1);
      p.neck({ left: 6 * wave(u), up: 3 });
      p.tail({ wave: 5, at: u * 2 });
      p.ears({ turn: 18 * hold(t, 3, 3.12, 3.2, 3.45) }, 'R').ears({ back: 14 * hold(t, 4.6, 4.7, 4.8, 5.1) }, 'L');
    }),
    SwishFlies: clip('Swish at flies', 'tricks', 6, true, (p, t, u, a) => {
      carried(p, a);
      // over one flank and the other, a shiver of the skin, a stamp, and the head thrown round at the one that bites
      lash(p, hold(t, 0.2, 0.5, 0.58, 1) - hold(t, 0.9, 1.25, 1.33, 1.8) + 0.9 * hold(t, 1.7, 2.05, 2.1, 2.6) - 0.8 * hold(t, 4.4, 4.75, 4.85, 5.4));
      const fly = hold(t, 2.7, 3.1, 3.5, 4.1), shiver = hold(t, 2.3, 2.4, 2.6, 2.8);
      p.neck({ left: 58 * fly, up: -8 * fly }).head({ left: 26 * fly, up: 10 * fly, tilt: 10 * fly });
      p.spine({ left: 9 * fly });
      p.turn('Loin', 0, 0, 1.6 * shiver * wave(t * 9)).turn('Chest', 0, 0, 1.4 * shiver * wave(t * 9 + 0.4));
      const st = hold(t, 4.5, 4.75, 4.8, 4.92);
      p.leg('FR', { up: 0.2 * st, flex: 50 * st, curl: 30 * st, flat: 1 - 0.8 * st });
      p.x += 0.03 * hold(t, 4.3, 4.6, 5, 5.6);
      p.ears({ back: 30 * Math.max(0, wave(t * 1.5)) * hold(t, 0.1, 0.4, 2, 2.5), out: 16 * fly }).ears({ turn: 26 * hold(t, 5, 5.1, 5.2, 5.5) }, 'L');
      p.breathe(u * 3, 0.7);
      swing(p, t, 0.5 * (fly + st));
      p.blink(Math.max(blinks(t, 0.7, 1.5, 4.8), 0.5 * fly));
    }, { marks: { stamp: 4.92 } }),
    LickNose: clip('Lick its nose', 'tricks', 2.8, true, (p, t, u, a) => {
      carried(p, a);
      const l = hold(t, 0.4, 0.75, 1.0, 1.4) + hold(t, 1.5, 1.8, 2.0, 2.4), o = hold(t, 0.3, 0.6, 2.1, 2.5);
      p.neck({ up: 4 * o, left: 4 * wave(u) }).head({ up: 10 * o, tilt: 6 * hold(t, 0.4, 0.8, 1.1, 1.5) - 6 * hold(t, 1.5, 1.8, 2, 2.4) });
      p.jaw(9 * o + 4 * l);
      const far = 1 + 1.5 * Math.min(1, l);
      p.scales.set('Tongue', [1, far, far]);
      p.turn('Tongue', -9 * l).turn('Tongue2', -112 * Math.min(1, l), 26 * (hold(t, 0.4, 0.75, 1, 1.4) - hold(t, 1.5, 1.8, 2, 2.4)));
      p.breathe(u, 0.8);
      p.ears({ back: 8 * o });
      wag(p, t, 7, 1 / 2.8);
      p.blink(0.35 * o);
    }),
    Milked: clip('Stand to be milked', 'tricks', 8, true, (p, t, u, a) => {
      carried(p, a);
      // it lets it happen: one hind leg back out of the way, chewing, a look over its shoulder at who that is
      const back = hold(t, 4.4, 5.1, 6.1, 7);
      cud(p, t, 1 - back);
      p.leg('HR', { ahead: -0.24, out: 0.05, tip: 4 }).leg('HL', { ahead: 0.05 });
      p.x += 0.02 + 0.015 * wave(u);
      p.roll -= 1.4;
      p.neck({ left: -62 * back + 3 * wave(u), up: -6 * back - 3 }).head({ left: -30 * back, up: 5 * back, tilt: -8 * back });
      p.spine({ left: -7 * back });
      // (the milk is drawn, two pulls a second, now one side and now the other)
      p.turn('Udder', 3 * wave(t * 2), 0, 5 * wave(t));
      p.breathe(u * 3, 0.8);
      p.tail({ left: -5 + 3 * wave(u * 2), wave: 3, at: u * 2 });
      p.ears({ back: 14, turn: -10 * back }, 'R').ears({ turn: 16 * hold(t, 2, 2.1, 2.2, 2.5) }, 'L');
      p.blink(blinks(t, 5.6));
    }),
    Suckle: clip('Drink from its mother', 'eat', 2.4, true, (p, t, u, a) => {
      carried(p, a);
      const bump = hold(t, 1.5, 1.62, 1.66, 1.95);
      p.y -= 0.05;
      p.up += -3 + 3 * bump;
      p.z += 0.05 + 0.08 * bump;
      p.leg('F', { ahead: 0.1 }).leg('H', { ahead: -0.05 });
      p.neck({ up: -16 + 14 * bump, tilt: 8 }).head({ up: 50 + 8 * bump, tilt: 14 });
      p.jaw(6 + 3 * wave(t * 2.5));
      p.scales.set('Tongue', [1, 1.15, 1.15]);
      p.ears({ back: 18, out: 10 });
      p.tail({ up: 26, curl: -16, wave: 22, left: 16 * wave(t * 2.5), at: t * 2.5, turns: 0.5 });
      p.breathe(u * 2, 0.7);
      p.blink(0.45);
    }),
    PawGround: clip('Paw the ground', 'fight', 2.4, true, (p, t, u, a) => {
      carried(p, a);
      lower(p, a, 0.9);
      // twice with the same foot: up, out ahead, down, and raked back through the turf
      const at = (t * 2) / 2.4 % 1, lift = hold(at, 0, 0.18, 0.3, 0.44), ahead = keys(at, [[0, 0], [0.12, -0.05], [0.4, 0.34], [0.48, 0.3], [0.82, -0.36], [1, 0]]), rake = hold(at, 0.46, 0.56, 0.7, 0.86), leave = hold(at, 0.8, 0.88, 0.94, 1);
      p.leg('FL', { ahead, up: 0.2 * lift + 0.06 * leave, flex: 64 * lift + 40 * leave, tip: 30 * rake, curl: 46 * lift, flat: 1 - 0.8 * Math.max(lift, leave) });
      p.x -= 0.05;
      p.z -= 0.04 + 0.05 * rake;
      p.roll += 1.8;
      p.neck({ left: 5 * wave(u), up: -5 * rake }).head({ up: 5 * lift - 4 * rake, tilt: 6 * wave(u + 0.1) });
      p.leg('FR', { ahead: 0.05 }).leg('HL', { ahead: -0.08 });
      p.ears({ back: 24 });
      p.tail({ up: 20, curl: -10, wave: 14, left: 14 * wave(u * 2), at: u * 2 });
      p.breathe(u * 4, 1.5);
      swing(p, at, 0.8);
      p.jaw(4 * rake);
    }, { marks: { rake: 0.6 } }),
    Charge: clip('Charge', 'fight', 'gallop', true, (p, _t, u, a) => {
      carried(p, a, 1);
      lower(p, a, 1.05);
      stride(p, a.gaits.gallop, u);
      p.level(0.45);
      p.up -= 2;
      p.ears({ back: 38 });
      p.tail({ dip: 9, at: u, turns: 0.45 });
      pump(p, 1);
      swing(p, u, 1.7);
    }),
    Toss: clip('Toss its horns', 'fight', 1.5, false, (p, t, _u, a) => {
      carried(p, a);
      const d = hold(t, 0.05, 0.4, 0.46, 0.62), h1 = keys(t, [[0.44, 0], [0.62, 1], [0.8, 0.4], [1.0, -0.1], [1.2, 0]]), h2 = keys(t, [[0.7, 0], [0.9, 0.7], [1.1, 0.1], [1.4, 0]]);
      lower(p, a, 0.95 * d);
      p.y -= 0.07 * d;
      p.up += -5 * d + 6 * h1;
      p.neck({ up: 24 * h1 - 6 * h2, left: -9 * d + 24 * h1 - 26 * h2 }).head({ up: 22 * h1, tilt: -12 * d + 32 * h1 - 26 * h2, left: 10 * h1 });
      p.spine({ twist: 6 * h1, left: 5 * h1 });
      p.leg('FL', { ahead: 0.1 * ramp(t, 0.1, 0.35) * (1 - ramp(t, 1.1, 1.4)), out: 0.05 * d });
      p.leg('F', { tip: 10 * h1 });
      p.ears({ back: 24 * d + 20 * h1 });
      p.tail({ up: 18 * h1, left: -20 * h1 });
      swing(p, t * 1.6, 1.4 * hold(t, 0.4, 0.6, 1.1, 1.5));
    }, { marks: { toss: 0.6 } }),
    Spar: clip('Push head to head', 'fight', 3, true, (p, t, u, a) => {
      carried(p, a);
      lower(p, a, 1.1);
      const s = 0.5 + 0.5 * wave(u), jolt = hold(t, 1.1, 1.2, 1.25, 1.6);
      p.z += 0.12 + 0.09 * s + 0.05 * jolt;
      p.y -= 0.1 + 0.02 * s;
      p.up -= 2;
      p.leg('FL', { ahead: 0.2, out: 0.05 }).leg('FR', { ahead: -0.02, out: 0.06 }).leg('HL', { ahead: -0.16, tip: 14 + 10 * s }).leg('HR', { ahead: -0.3, tip: 22 + 8 * jolt });
      p.spine({ arch: 6 + 4 * s, left: 5 * wave(u + 0.2) });
      p.neck({ left: 9 * wave(u + 0.3), up: 3 * jolt }).head({ tilt: 15 * wave(u + 0.2), up: 5 * jolt + 0.8 * wave(t * 9) });
      p.ears({ back: 34 });
      p.tail({ up: 22, wave: 10, at: u * 2, curl: -20 });
      p.breathe(u * 4, 1.4);
      p.blink(0.3);
    }),
    Kick: clip('Kick out sideways', 'fight', 1.2, false, (p, t, _u, a) => {
      carried(p, a);
      // a cow's kick goes ahead and round to the side before it goes back
      const w = hold(t, 0, 0.2, 0.24, 0.4), up = hold(t, 0.16, 0.34, 0.62, 0.86), ahead = keys(t, [[0.12, 0], [0.32, 0.34], [0.44, 0.1], [0.56, -0.62], [0.68, -0.4], [0.9, 0]]), out = keys(t, [[0.16, 0], [0.34, 0.24], [0.48, 0.42], [0.6, 0.24], [0.88, 0]]);
      p.x -= 0.09 * hold(t, 0, 0.24, 0.7, 1.1);
      p.roll += 6 * hold(t, 0.05, 0.3, 0.6, 1);
      p.y -= 0.03 * w;
      p.hips(-3 * up, 0, 7 * up);
      p.leg('HL', { up: 0.32 * up, ahead, out, flat: 1 - up, curl: 20 * up, flex: 20 * hold(t, 0.14, 0.3, 0.34, 0.5) });
      p.neck({ left: 26 * hold(t, 0.1, 0.4, 0.7, 1.1), up: 6 * up }).head({ left: 12 * hold(t, 0.1, 0.4, 0.7, 1.1), up: 6 * up });
      p.spine({ left: 7 * up });
      p.ears({ back: 34 * hold(t, 0, 0.2, 0.7, 1.1) });
      p.tail({ up: 16 * up, left: -30 * up });
      swing(p, t * 1.8, 1.6 * up);
      void ring;
    }, { marks: { kick: 0.54 } }),
  };
}
/** Eight seconds of the cud: nine chews, a swallow that runs down the throat, a pause, and the next one comes up. */
function cud(p: APose, t: number, much = 1): void {
  const k = hold(t, 0.35, 0.7, 6.3, 6.6), gulp = hold(t, 6.5, 6.75, 6.85, 7.1), up = hold(t, 7.3, 7.6, 7.7, 8);
  chew(p, t * 1.5, k * much);
  p.neck({ up: (-3 * gulp + 4 * up) * much }).head({ up: (5 * gulp - 3 * up) * much });
  p.turn('Dewlap', 5 * gulp * much, 0, 0);
  p.blink(Math.max(0.32 * much, blinks(t, 1.6, 4, 6.8)));
}
