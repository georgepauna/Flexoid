import { smoothstep } from '../../core/math';
import { carried, down, QUADRUPED, wag } from '../clips/quadruped';
import { stride } from '../gait';
import { cells, cloud, edge, patches, RGB, Spot, spots, strokes } from '../paint';
import { APose, blinks, hold, keys, ramp, ring, wave } from '../pose';
import { quadruped, QuadJoints, shaped, Skel, V3 } from '../skel';
import { able, coil, curl, disc, drawn, lashes, notes, openings, PenLine, pressed, recall, rope, strewn, swineBones, swineLegs, trotters, uncurl, undressed, Ways } from '../swine';
import { AnimalClip, ClipContext, registerSpecies, Traits } from '../types';

/** A farm pig's bones as it stands: a barrel on short legs, and a head that sits right on its shoulders. */
const JOINTS: QuadJoints = {
  body: [0.385, 0], loin: [0.395, -0.1], hips: [0.395, -0.22], chest: [0.385, 0.11],
  neck: [[0.4, 0.21], [0.415, 0.265]], head: [0.43, 0.31], jaw: [0.39, 0.36],
  tail: [[0.468, -0.388]],
  fore: { x: 0.1, foot: 0.092, blade: [0.47, 0.15], shoulder: [0.33, 0.215], elbow: [0.235, 0.165], wrist: [0.115, 0.18], ball: [0.035, 0.188] },
  hind: { x: 0.1, foot: 0.09, hip: [0.37, -0.23], knee: [0.255, -0.16], hock: [0.135, -0.275], ball: [0.035, -0.248] },
  eye: [0, 0, 0],
};
const EYE: V3 = [0.059, 0.043, 0.088];
const headOf = (t: Traits): number => 1.24 * t.body.head * (1 + 0.2 * t.toon);
/** Where the face of the snout is, from the head's joint: a short one is turned up. */
const faceOf = (t: Traits): V3 => [0, -0.034 + 0.014 * t.body.muzzle + 0.02 * Math.max(0, 0.8 - t.body.muzzle), 0.108 + 0.095 * t.body.muzzle];
/** The left ear from its root to its tip, from the head's joint: up, with its tip over, or hung down over the eye. */
function earOf(t: Traits): V3[] {
  const b = t.body.ears, e = (x: number, y: number, z: number): V3 => [0.05 + x * b, 0.07 + y * b, 0.036 + z * b];
  if (t.options.ears === 'tipped') return [[0.045, 0.064, 0.036], e(0.022, 0.042, -0.002), e(0.042, 0.072, 0.022), e(0.064, 0.05, 0.062)];
  if (t.options.ears === 'flopped') return [[0.046, 0.066, 0.038], e(0.026, 0.024, 0.024), e(0.042, -0.012, 0.058), e(0.036, -0.068, 0.078)];
  return [[0.045, 0.064, 0.036], e(0.022, 0.045, -0.002), e(0.04, 0.1, 0.02)];
}
function bones(t: Traits): Skel {
  const b = t.body, hs = headOf(t), [hy, hz] = JOINTS.head, on = ([x, y, z]: V3): V3 => [x, hy + y, hz + z], ear = earOf(t);
  const q = shaped({ ...JOINTS, eye: on(EYE), ear: [on(ear[0]), on(ear[1]), on(ear[ear.length - 1])] }, { legs: b.legs, trunk: b.trunk, head: hs, wide: 0.55 + 0.45 * b.bulk }), [, y, z] = faceOf(t), root: V3 = [0, ...q.tail[0]];
  const tail = t.options.tail === 'straight' ? Array.from({ length: 6 }, (_, i): V3 => [0, root[1] - 0.004 * i * i * b.tail, root[2] - 0.026 * i * b.tail]) : coil(root, 7, 1.5, 0.033 * b.tail, 0.062 * b.tail);
  return swineBones(quadruped({ ...q, tail: [q.tail[0]] }), tail, [0, q.head[0] + (y + 0.002) * hs, q.head[1] + (z - 0.045) * hs]);
}

const WAYS: Ways = {
  rim: (a) => 0.046 * 1.24 * a.body.head * a.body.snout,
  sit: (a) => 27 + 34 * (a.body.legs - 0.92) - 4 * (a.body.belly - 0.8),
  belly: ({ body: b }) => 0.035 + 0.15 * Math.pow(b.bulk, 0.6) + 0.048 * b.belly + 0.012 * b.fleece,
  // a pig's tail says how it is: the curl goes out of it when it is afraid or asleep
  droop: (p, a, k) => (a.options.tail === 'curly' ? uncurl(p, k) : void p.tail({ up: -18 * k })),
};

registerSpecies({
  id: 'pig',
  label: 'Pig',
  about: 'A barrel on short legs with a disc for a nose, a curl for a tail and a mind of its own.',
  group: 'farm',
  plan: 'quadruped',
  scale: 1.25,
  sliders: {
    legs: { label: 'Legs', min: 0.6, max: 1.5 },
    trunk: { label: 'Length', min: 0.8, max: 1.3 },
    bulk: { label: 'Bulk', min: 0.7, max: 1.4 },
    belly: { label: 'Belly', min: 0, max: 2, def: 0.6 },
    head: { label: 'Head', min: 0.75, max: 1.5 },
    muzzle: { label: 'Snout length', min: 0.4, max: 1.6 },
    snout: { label: 'Snout disc', min: 0.75, max: 1.35 },
    jowls: { label: 'Jowls', min: 0.3, max: 1.9 },
    ears: { label: 'Ears', min: 0.6, max: 1.7 },
    tail: { label: 'Tail', min: 0.5, max: 1.6 },
    folds: { label: 'Wrinkles', min: 0, max: 2, def: 0.7 },
    hair: { label: 'Bristles', min: 0, max: 1.5, def: 0 },
    fleece: { label: 'Fleece', min: 0, max: 1.5, def: 0 },
    mud: { label: 'Mud', min: 0, max: 1, def: 0 },
  },
  options: { ears: { label: 'Ears', values: ['up', 'tipped', 'flopped'] }, tail: { label: 'Tail', values: ['curly', 'straight'] }, tassels: { label: 'Tassels', values: ['none', 'tassels'] } },
  patterns: ['plain', 'spotted', 'saddle', 'patches', 'swallow', 'points'],
  colors: { coat: '#eeae9e', light: '#f8d3c4', dark: '#37302f', flush: '#dc7b72', disc: '#e28a82', nostril: '#6e2f31', eyes: '#5d3a22', earIn: '#dd847c', mouth: '#7c2f33', hoof: '#6d5348', bristle: '#f6e2cd', mud: '#6b4a34' },
  breeds: {
    farm: { label: 'Farm pig', about: 'Pink, round and curious.', body: { legs: 0.92, bulk: 1.05, belly: 0.8, mud: 0.2 } },
    spotted: { label: 'Orchard spotted pig', about: 'White with a few black spots, and ears it has to look out from under.', size: 1.06, body: { trunk: 1.08, bulk: 1.08, belly: 1, ears: 1.35, jowls: 1.2, head: 1.02, hair: 0.35 }, options: { ears: 'flopped' }, pattern: 'spotted', colors: { coat: '#efd2c2', light: '#f9e5d8', dark: '#2e2a2c', flush: '#e39c90', disc: '#e79c92', earIn: '#dd9a90' } },
    saddleback: { label: 'Saddleback', about: 'Black, with a white band over its shoulders.', size: 1.05, body: { trunk: 1.14, belly: 0.7, ears: 1.25, muzzle: 1.25, legs: 1.05, hair: 0.45 }, options: { ears: 'flopped' }, pattern: 'saddle', colors: { coat: '#3a3336', light: '#f0c7b8', dark: '#3a3336', flush: '#5a4648', disc: '#6b5355', nostril: '#1e1718', earIn: '#7a5a5a', mouth: '#4a2529', hoof: '#33291f', bristle: '#8b7c74' } },
    red: { label: 'Red hog', about: 'Rust red and heavy in the ham, with the tips of its ears over.', size: 1.08, body: { bulk: 1.16, legs: 1.14, belly: 0.3, muzzle: 1.1, head: 0.95, hair: 0.5, folds: 1 }, options: { ears: 'tipped' }, colors: { coat: '#a75636', light: '#c77d55', flush: '#8a3e2c', disc: '#9c5a4a', nostril: '#3d1a17', earIn: '#b5684f', hoof: '#3a2a22', bristle: '#d59562', eyes: '#4a2b17' } },
    potbelly: { label: 'Potbellied pig', about: 'Small and black, wrinkled in the face, its belly all but on the ground.', size: 0.52, body: { legs: 0.74, trunk: 0.92, bulk: 1.1, belly: 2, head: 1.18, muzzle: 0.45, jowls: 1.7, ears: 0.72, tail: 0.9, folds: 2, hair: 0.6 }, options: { tail: 'straight' }, colors: { coat: '#625a61', light: '#7d727a', flush: '#4b4249', disc: '#77656b', nostril: '#201a1e', earIn: '#86686c', mouth: '#3f2429', hoof: '#2f2828', bristle: '#a39a98', eyes: '#6b4526' } },
    mangalica: { label: 'Mangalica', about: 'A pig in a sheep’s coat: blond curls from its ears to its hocks.', size: 0.95, body: { bulk: 1.12, belly: 0.9, legs: 0.98, muzzle: 1.12, ears: 1.05, fleece: 1.1, hair: 0 }, options: { ears: 'tipped' }, pattern: 'swallow', colors: { coat: '#c79a62', light: '#eed9b0', flush: '#9c6a4d', disc: '#5a4544', nostril: '#1f1718', earIn: '#9d6a58', hoof: '#33291f', bristle: '#f1dfba', eyes: '#573517' } },
    ginger: { label: 'Tasselled ginger', about: 'Short, round and hairy, with a turned-up face and two tassels at its throat.', size: 0.62, body: { legs: 0.7, trunk: 0.86, bulk: 1.28, belly: 1.1, head: 1.1, muzzle: 0.4, jowls: 1.6, ears: 0.95, hair: 1.3, folds: 0.9 }, options: { ears: 'tipped', tassels: 'tassels' }, pattern: 'patches', colors: { coat: '#cf8240', light: '#e9b878', dark: '#33271f', flush: '#b3663a', disc: '#a8695a', nostril: '#3b1f1c', earIn: '#c08063', hoof: '#352820', bristle: '#edbd7c' } },
    piglet: { label: 'Piglet', about: 'All ears, legs and noise.', size: 0.3, body: { legs: 1.2, trunk: 0.84, bulk: 0.78, belly: 0.35, head: 1.42, muzzle: 0.62, snout: 1.08, jowls: 0.7, ears: 0.92, tail: 1.25, folds: 0.2, hair: 0 }, options: { ears: 'tipped' }, colors: { coat: '#f3b9aa', light: '#fbdacd', flush: '#e78e86', disc: '#ea938c', hoof: '#a2776a' }, manner: { neck: 6, tempo: 1.15, wag: 16 } },
    prize: { label: 'Prize hog', about: 'The largest at the fair, and it knows.', size: 1.42, body: { bulk: 1.4, belly: 1.5, legs: 0.86, trunk: 1.06, head: 0.98, jowls: 1.9, ears: 1.15, folds: 1.5, snout: 1.12 }, options: { ears: 'flopped' }, pattern: 'points', colors: { coat: '#edb5a4', dark: '#8b5b52' }, manner: { tempo: 0.8 } },
  },
  jawOpen: 8,
  fur: { len: 0.03, gap: 0.021, much: 0.1, dark: 0.16, light: 0.3 },
  channels: { lash: { kind: 'hair', color: '#4b2f29' }, hoof: { kind: 'leather', color: 'hoof' } },
  manner: { neck: 0, head: 0, tail: 0, tailRun: 4, wag: 10, wagRate: 1.5, graze: 38 },

  gaits: {
    walk: { stride: 1.35, sway: 0.045, roll: 3.2, bend: 7, lift: [0.17, 0.14], flex: [44, 12] },
    trot: { stride: 1.7, time: 0.64, lift: [0.19, 0.16], flex: [42, 16], carry: -0.04, sway: 0.02, roll: 2.4 },
    canter: { stride: 2.2, time: 0.52, lift: [0.22, 0.19], flex: [44, 22], carry: -0.08, bob: { much: 0.07, times: 1, at: 0.95 } },
    gallop: { stride: 3.1, time: 0.36, lift: [0.3, 0.26], flex: [42, 28], carry: -0.09, arch: { much: 20, at: 0.93 }, bob: { much: 0.1, times: 1, at: 0.88 } },
    bound: { stride: 2.3, time: 0.46, lift: [0.28, 0.25], flex: [40, 24], carry: -0.15, bob: { much: 0.11, times: 1, at: 0.36 }, pitch: { much: 8, at: 0.16 }, arch: { much: 22, at: 0.9 } },
    stalk: { stride: 1.05, carry: -0.16 },
  },
  clips: able(WAYS, own()),

  skeleton: bones,

  flesh(k) {
    const f = k.flesh, w = k.b('bulk'), dp = Math.pow(w, 0.6), sag = k.b('belly'), hs = headOf(k.traits), jw = k.b('jowls'), fold = k.b('folds'), wool = k.b('fleece'), [, fy, fz] = faceOf(k.traits), short = Math.max(0, 1 - k.b('muzzle'));
    f.cell = 0.0132;
    const [, by, bz] = k.j('Body'), [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest'), n1 = k.j('Neck1'), n2 = k.j('Neck2'), h = k.local('Head', hs), fat = 0.012 * wool;
    f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.05, keys: [
      { p: [0, hy - 0.025, hz - 0.15], r: [0.085 * w + fat, 0.088 * dp, 0.1 * dp] },
      { p: [0, hy - 0.03, hz - 0.07], r: [0.14 * w + fat, 0.145 * dp + fat, 0.13 * dp] },
      { p: [0, by - 0.03, bz - 0.1], r: [0.158 * w + fat, 0.176 * dp + fat, 0.145 * dp + 0.03 * sag] },
      { p: [0, by - 0.035, bz + 0.03], r: [0.175 * w + 0.01 * sag + fat, 0.172 * dp + fat, 0.15 * dp + 0.048 * sag] },
      { p: [0, cy - 0.025, cz + 0.06], r: [0.162 * w + fat, 0.152 * dp + fat, 0.155 * dp + 0.015 * sag] },
      { p: [0, cy - 0.01, cz + 0.15], r: [0.125 * w, 0.125 * dp, 0.13 * dp] },
    ] });
    f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Head'], k: 0.045, keys: [
      { p: [0, n1[1] - 0.01, n1[2] - 0.05], r: [0.13 * w + fat, 0.14 * dp + fat, 0.135 * dp] },
      { p: [0, n2[1] - 0.012, n2[2]], r: [0.105 * w + 0.012 * hs + fat, 0.12 + fat, 0.138 * dp + 0.018 * jw] },
      { p: h(0, 0.004, 0.03), r: [0.082 * hs, 0.084 * hs, 0.096 * hs] },
    ] });
    // the head: a high forehead, a dished face, jowls that hang, the snout ahead of them
    f.ball({ part: 'head', bone: 'Head', at: h(0, 0.034, 0.046), r: [0.08 * hs, 0.07 * hs, 0.07 * hs], k: 0.03 * hs });
    f.tube({ part: 'muzzle', bones: ['Head'], k: 0.028 * hs, keys: [
      { p: h(0, -0.002, 0.078), r: [0.062 * hs, 0.05 * hs, 0.058 * hs] },
      { p: h(0, fy * 0.55 - 0.004, 0.066 + 0.5 * (fz - 0.066)), r: [0.049 * hs, 0.037 * hs, 0.047 * hs] },
      { p: h(0, fy, fz - 0.03), r: [0.044 * hs, 0.037 * hs, 0.038 * hs] },
    ] });
    const face0: { at: V3; r: [number, number]; tilt: number; wide: number } = { at: h(0, fy, fz), r: [0.054 * hs * k.b('snout'), 0.046 * hs * k.b('snout')], tilt: 10 + 14 * short, wide: 1 };
    disc(f, face0.at, face0.r, face0.tilt, { long: 0.03 * hs });
    f.tube({ part: 'chin', bones: ['Jaw'], k: 0.022 * hs, keys: [{ p: h(0, -0.052, 0.07), r: [0.05 * hs, 0.03 * hs] }, { p: h(0, fy - 0.062, fz - 0.044), r: [0.031 * hs, 0.02 * hs] }] });
    f.both(() => {
      f.ball({ part: 'head', bone: 'Head', at: h(0.046 + 0.012 * jw, -0.034 - 0.016 * jw, 0.046), r: [(0.03 + 0.016 * jw) * hs, (0.042 + 0.014 * jw) * hs, (0.05 + 0.006 * jw) * hs], k: 0.03 * hs });
      f.ball({ part: 'head', bone: 'Head', at: h(0.037, 0.068, 0.068), r: [0.032 * hs, 0.017 * hs, 0.028 * hs], k: 0.02 * hs, turn: [0, 0, -14] });
      f.ball({ part: 'head', bone: 'Head', at: h(0.052, 0.016, 0.092), r: [0.022 * hs, 0.014 * hs, 0.02 * hs], k: 0.018 * hs });
      f.dig({ cut: 'socket', at: h(EYE[0] - 0.001, EYE[1], EYE[2] + 0.002), r: 0.0155 * hs, k: 0.012 * hs });
    });
    const mouth = { corner: h(0, -0.036, 0.074), tip: h(0, fy - 0.045, fz - 0.02), open: 8, gap: 0.0052 * hs, sag: 0.013 * hs };
    f.mouth(mouth);

    swineLegs(k, { w, thin: (0.7 + 0.3 * w) * (0.85 + 0.15 / Math.max(0.6, k.b('legs'))), fur: 1 + 0.16 * wool });
    f.ball({ part: 'trunk', bone: 'Hips', at: k.j('Tail1'), r: 0.024, k: 0.02 });

    // what fat and skin do where they meet: the edge of the shoulder and of the ham, folds behind the jowl, wrinkles over the snout and the brow
    const [sh, el] = [k.j('LeftUpperArm'), k.j('LeftForearm')], [hp, kn] = [k.j('LeftThigh'), k.j('LeftShin')], out = 0.3 * w, soft = Math.max(0, 1 - 0.8 * wool), lean = Math.min(1, Math.max(0.35, 1.6 * w - 0.7)), pen: PenLine[] = [], ink = (wide: number, dark = 0.45) => ({ to: pen, wide, dark: dark * soft }), face = (wide: number, dark = 0.45) => ({ to: pen, wide: wide * hs, dark });
    f.both(() => {
      if (soft > 0) {
        pressed(f, [[out, sh[1] + 0.17, sh[2] - 0.075], [out, sh[1] + 0.08, sh[2] - 0.118], [out, sh[1] - 0.02, sh[2] - 0.112], [out, el[1] + 0.005, el[2] - 0.05]], 0.015, 0.0095 * soft * lean, ink(0.006));
        pressed(f, [[out, hp[1] + 0.12, hp[2] + 0.03], [out, hp[1] + 0.05, hp[2] + 0.1], [out, hp[1] - 0.04, hp[2] + 0.128], [out, kn[1] + 0.03, kn[2] + 0.055], [out, kn[1] - 0.015, kn[2] + 0.012]], 0.016, 0.0105 * soft * lean, ink(0.0065));
        pressed(f, [[out, hp[1] - 0.02, hp[2] - 0.15], [out, hp[1] - 0.07, hp[2] - 0.09], [out, hp[1] - 0.1, hp[2] - 0.03]], 0.012, 0.004 * soft);
        for (const [i, d] of [0.8, 0.55].entries()) pressed(f, [[out, n2[1] + 0.085 * hs - 0.02 * i, n2[2] - 0.016 - 0.045 * i], [out, n2[1] + 0.01, n2[2] - 0.026 - 0.04 * i], [out, n2[1] - 0.07, n2[2] - 0.01 - 0.034 * i], [out * 0.4, n2[1] - 0.14, n2[2] + 0.02 - 0.03 * i]], 0.012, 0.0095 * d * soft * lean * Math.min(1.4, 0.2 + fold), ink(0.0045, 0.45 * d * Math.min(1.5, 0.2 + fold)));
      }
      // round the jowl, and from the corner of the mouth
      pressed(f, [h(0.12, 0.02, 0.012), h(0.13, -0.035, 0.0), h(0.1, -0.09, 0.02)], 0.01 * hs, 0.005 * hs, face(0.004, 0.35));
      if (fold > 0) {
        for (const [i, v] of [0.36, 0.6, 0.8].entries()) { const z = 0.085 + (fz - 0.105) * v, y = 0.07; pressed(f, [h(0, y, z + 0.004), h(0.026, y - 0.004, z), h(0.05, 0.0, z - 0.008)], 0.006 * hs, (0.0024 + 0.0008 * i) * Math.min(1.3, fold) * hs, face(0.0032, 0.4 * Math.min(1.2, fold))); }
        pressed(f, [h(0.1, 0.022, 0.082), h(0.09, 0.005, 0.1), h(0.05, 0.004, 0.13)], 0.0065 * hs, 0.004 * Math.min(1.3, fold) * hs, face(0.003, 0.35 * Math.min(1.3, fold)));
      }
      if (fold > 0.9) {
        const d = (fold - 0.9) / 1.1;
        for (const [i, y] of [0.058, 0.078, 0.096].entries()) pressed(f, [h(0, y - 0.006, 0.16), h(0.02, y + 0.004, 0.16 - 0.012 * i), h(0.046, y + 0.004, 0.13)], 0.0062 * hs, 0.0062 * d * hs, face(0.0042, 0.5 * d));
        pressed(f, [h(0.11, -0.005, 0.085), h(0.11, -0.03, 0.1), h(0.09, -0.05, 0.1)], 0.007 * hs, 0.006 * d * hs, face(0.004, 0.45 * d));
        pressed(f, [h(0.13, 0.008, 0.06), h(0.13, -0.02, 0.07), h(0.12, -0.06, 0.07)], 0.007 * hs, 0.006 * d * hs, face(0.004, 0.45 * d));
      }
    });
    pressed(f, [[0, hy + 0.02, hz - 0.35], [0, hy - 0.05, hz - 0.35], [0, hy - 0.13, hz - 0.3], [0, hy - 0.2, hz - 0.2]], 0.014, 0.012 * soft, ink(0.005));
    if (wool > 0) {
      const hd = h(0, 0, 0.02), low = 0.32 * kn[1] + 0.05;
      f.relief((x, y, z) => { const m = (1 - edge(z, hd[2] + 0.01, 0.06)) * edge(y, low, 0.08); if (m <= 0) return 0; const c = cells(x, y, z, 0.05, 5, 0.75); return m * wool * 0.013 * (1 - 1.5 * c.d * c.d + 0.22 * Math.sin(c.d * 13)); }, 0.017 * wool);
    }
    f.finer('y', 0, 0.075, 1.5);
    f.finer('y', h(0, fy - 0.075, 0)[1], h(0, -0.028, 0)[1], 1.7);
    f.finer('z', h(0, 0, 0.06)[2], h(0, 0, fz - 0.05)[2], 1.6);
    f.finer('z', h(0, 0, fz - 0.05)[2], h(0, 0, fz + 0.02)[2], 2.8);
    notes(k.traits, { head: h(0, 0, 0), hs, sh, hip: hp, knee: k.j('LeftHand')[1], hock: k.j('LeftFoot')[1], body: k.j('Body'), eye: h(...EYE), pen, mouth, disc: face0 });
  },

  paint(p, c, t) {
    const n = recall(t), leg = p.part === 'foreleg' || p.part === 'hindleg', face = p.part === 'muzzle' || p.part === 'chin' || p.part === 'snout', head = face || p.part === 'head', wool = t.body.fleece, ear = p.on === 'ear' || p.on === 'earIn', pat = t.pattern;
    p.set(c.coat);
    if (!leg && !ear && pat !== 'saddle') p.mix(c.light, 0.75 * p.under(-34, 26));
    // the blood shows where the skin is thin: round the snout, at the joints, along the belly, at the tip of the tail
    const blot = cloud(p.x, p.y, p.z, 0.07, t.seed + 3);
    if (pat !== 'saddle') {
      if (p.part === 'muzzle' || p.part === 'chin') p.mix(c.flush, 0.5 * edge(p.s + 0.5 * (blot - 0.5), 0.55, 0.3));
      if (leg) p.mix(c.flush, 0.42 * edge(blot + 0.35 * (1 - Math.min(1, Math.abs(p.y - (p.part === 'foreleg' ? n.knee : n.hock)) / 0.06)), 0.72, 0.14));
      if (p.part === 'head') p.mix(c.flush, 0.32 * edge(blot, 0.62, 0.12) + 0.4 * (1 - edge(Math.hypot(Math.abs(p.x) - n.eye[0] - 0.02, p.y - n.eye[1] + 0.03 * n.hs, p.z - n.eye[2]) / n.hs, 0.034, 0.03)));
      if (p.on === 'tail') p.mix(c.flush, 0.35);
    }
    pattern(p, c, t, n, leg, head);
    if (p.part === 'snout' || (p.cut === 'disc')) p.set(c.disc).mix(c.flush, 0.35 * edge(blot, 0.55, 0.1));
    if (p.on === 'ear') p.mix(c.flush, pat === 'saddle' ? 0 : 0.22);
    if (p.on === 'earIn') p.set(c.earIn).mix(c.flush, 0.5 * strokes(p, 0.05, 0.012, 0.5, 4));
    if (p.on === 'bristle') p.set(c.bristle);
    if (wool > 0 && !ear && !p.on) fleece(p, wool, n);
    if (!p.on) drawn(p, n.pen);
    if (t.body.mud > 0 && p.on !== 'bristle') mud(p, c, t, n);
    openings(p, n);
  },

  under: { body: { fleece: 0, hair: 0 } },
  parts(k) {
    const t = k.traits, hs = headOf(t), h = k.local('Head', hs), big = k.b('ears'), ear = earOf(t).map((q) => h(...q)), kind = k.opt('ears'), hair = k.b('hair'), wool = k.b('fleece'), [, fy, fz] = faceOf(t);
    const sleepy = 14 + 9 * Math.max(0, k.b('jowls') - 1), eye = 0.0186 * hs;
    k.eye({ at: h(EYE[0] - 0.0015, EYE[1] - 0.001, EYE[2]), r: eye, dir: [0.68, 0.06, 1], iris: 0.74, pupil: 0.58, lid: sleepy, slant: -7 });
    lashes(k, h(EYE[0] - 0.0015, EYE[1] - 0.001, EYE[2]), eye, [0.68, 0.06, 1], sleepy, 'lash');
    if (kind === 'up') k.ear({ line: ear, face: [0.42, 0, 1], wide: 0.042 * big * hs, cup: 0.6 });
    else if (kind === 'tipped') k.ear({ line: ear, face: [0.5, 0.1, 0.8], wide: 0.043 * big * hs, cup: 0.4, rows: 11 });
    else k.ear({ line: ear, face: [-0.35, -0.7, -0.35], wide: (v) => 0.047 * big * hs * Math.pow(Math.sin(Math.PI * (0.2 + 0.76 * Math.pow(v, 0.9))), 0.62), cup: 0.42, rows: 12 });
    k.teeth([h(0.022, fy - 0.034, fz - 0.05), h(0.036, -0.042, 0.1)], 4, 0.006 * hs, [0, -1, 0], 'Head');
    k.teeth([h(0.018, fy - 0.058, fz - 0.052), h(0.032, -0.06, 0.1)], 4, 0.0065 * hs, [0, 1, 0], 'Jaw');
    k.cord('tongue', [h(0, -0.058, 0.07), h(0, -0.056, 0.095), h(0, fy - 0.05, fz - 0.052)], [0.006 * hs, 0.02 * hs], k.on('Jaw'));
    trotters(k, 0.03 * (0.7 + 0.3 * k.b('bulk')));
    const tail = rope(k, 0.0135 * (0.7 + 0.3 * k.b('bulk')) * (0.8 + 0.2 * k.b('tail')));
    if (k.opt('tail') === 'straight' || wool > 0.4) { const e = tail(0.97), u = tail(0.8), d = e.p.clone().sub(u.p); for (let i = 0; i < 6; i++) k.lock(e.p, [d.x + 0.012 * Math.sin(i * 2.4), d.y - 0.01, d.z + 0.012 * Math.cos(i * 2.4)], { len: 0.05, wide: 0.008, droop: 0.2, skin: e.skin }); }
    if (k.opt('tassels') === 'tassels') k.sides((s) => {
      // skin, not hair: a stalk with a blunt end that swings with the jowl
      const a = k.flesh.onto(h(0.05 * s, -0.115, 0.05)).p, on = k.skinAt(a), end: V3 = [a.x + 0.012 * s * hs, a.y - 0.058 * hs, a.z + 0.006];
      k.coat('tassel', (sink) => void sink);
      k.lock([a.x, a.y + 0.012, a.z], [end[0] - a.x, end[1] - a.y - 0.012, end[2] - a.z], { len: 0.075 * hs, wide: 0.012 * hs, thick: 0.95, belly: 0.75, points: 7, skin: on, on: 'tassel' });
      for (let i = 0; i < 4; i++) k.lock([end[0], end[1] + 0.006, end[2]], [0.3 * Math.sin(i * 1.7), -1, 0.3 * Math.cos(i * 1.7)], { len: 0.022 * hs, wide: 0.004 * hs, skin: on, on: 'bristle' });
    });
    if (hair > 0.05) {
      // sparse and stiff: along the spine and over the neck, then down the flanks where there is much of it
      const o = { len: 0.03 + 0.03 * hair, wide: 0.0055 + 0.002 * hair, gap: 0.03 - 0.006 * hair, rise: 0.24, on: 'bristle', points: 4 };
      k.shag((q) => (q.part === 'trunk' || q.part === 'neck' ? (q.round > 72 ? 0.6 * Math.min(1, 0.05 + hair) : 0) : 0), { ...o, way: (_p, n) => [n.x * 0.2, -0.1, -1] });
      if (hair > 0.5) k.shag((q) => ((q.part === 'trunk' || q.part === 'neck') && q.round < 74 && q.round > -40 ? 0.42 * (hair - 0.2) : (q.part === 'hindleg' || q.part === 'foreleg') && q.s < 0.45 ? 0.3 * (hair - 0.3) : q.part === 'head' && q.y < h(0, 0.0, 0)[1] && q.z < h(0, 0, 0.07)[2] ? 0.7 : 0), { len: 0.045 * hair, wide: 0.008, gap: 0.03, rise: 0.2, droop: 0.15, way: (_p, n) => [n.x * 0.3, -0.8, -0.6] });
    }
    if (wool > 0) {
      const top = h(0, 0.06, 0), brow = h(0, 0, 0.045)[2];
      strewn(k, (q) => (q.part === 'trunk' || q.part === 'neck' ? 1 : (q.part === 'hindleg' && q.s < 0.66) || (q.part === 'foreleg' && q.s < 0.6) ? 1 : q.part === 'head' && (q.z < brow - 0.02 || (q.y > top[1] && q.z < brow + 0.02)) ? 1 : 0), 0.05 - 0.004 * wool, (p, n, id) => curl(k, p, n, 0.019 + 0.008 * wool, 0.006 + 0.004 * wool, id));
    }
    const d = h(0, fy, fz);
    k.anchor('nose', { bone: 'Snout', at: d, up: [0, 0.2, 1], ahead: [0, 0, 1], r: 0.05 * hs * k.b('snout') });
    k.anchor('mouth', { bone: 'Jaw', at: h(0, fy - 0.05, fz - 0.035), r: 0.03 * hs });
    k.anchor('tail', { bone: 'Tail1', at: tail(0.06).p, ahead: [0, 0.3, -1], up: [0, 1, 0.3], r: 0.016 });
    k.usual();
    k.anchor('rider', { ...k.need('saddle') });
    undressed(k);
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] && y > k.j('Head')[1] - 0.14 ? 2 : 1),
});

type Notes = ReturnType<typeof recall>;
function pattern(p: Spot, c: Record<string, RGB>, t: Traits, n: Notes, leg: boolean, head: boolean): void {
  if (p.on === 'bristle') return;
  if (t.pattern === 'spotted') {
    // a few, and big; one eye in one of them more often than not
    p.mix(c.dark, spots(p, 0.21, 0.27, t.seed, 0.03)).mix(c.dark, 0.9 * spots(p, 0.12, 0.17, t.seed + 9, 0.04) * (leg || head ? 0 : 1));
  } else if (t.pattern === 'patches') p.mix(c.dark, patches(p, 0.24, 0.3, t.seed + 2));
  else if (t.pattern === 'saddle') {
    const w = 0.06 * (cloud(p.x, p.y, p.z, 0.08, t.seed) - 0.5), z = p.z + w, mid = n.sh[2] - 0.035, band = edge(z, mid - 0.085, 0.012) * (1 - edge(z, mid + 0.075, 0.012));
    if (!head && !p.on && p.part !== 'hindleg') p.mix(c.light, p.part === 'foreleg' ? Math.max(band, edge(n.sh[1] - 0.02 + w, p.y, 0.02)) : band);
    if (leg && p.part === 'hindleg') p.mix(c.light, 1 - edge(p.y + w, n.hock * 0.75, 0.012));
  } else if (t.pattern === 'swallow') {
    // dark over, pale from the chin along the belly and down the legs, as if dipped
    const w = 34 * (cloud(p.x, p.y, p.z, 0.09, t.seed) - 0.5);
    if (leg) p.mix(c.light, edge(p.s + w / 200, 0.42, 0.1)); else if (!p.on) p.mix(c.light, p.under(-6 + w, 14));
  } else if (t.pattern === 'points') {
    p.mix(c.dark, 0.5 * edge(cloud(p.x, p.y, p.z, 0.045, t.seed + 1) + 0.12 * p.ny, 0.7, 0.04) * (head ? 0.4 : 1));
  }
}
/** Curls drawn with a pen: a small spiral in every tuft. */
function fleece(p: Spot, wool: number, n: Notes): void {
  const m = (1 - edge(p.z, n.head[2] + 0.02, 0.05)) * edge(p.y, n.hock * 0.85, 0.05);
  if (m <= 0) return;
  const c = cells(p.x, p.y, p.z, 0.05, 5, 0.75), side = Math.abs(p.nx) > 0.6, a = Math.atan2(c.y, side ? c.z : c.x), d = c.d, w = 0.5 + 0.5 * Math.cos(a + d * 17 + c.id * 6);
  p.tone(1 - 0.42 * m * Math.min(1, wool) * (1 - edge(w, 0.13, 0.12)) * edge(d, 0.08, 0.06)).mix([1, 0.97, 0.88], 0.3 * m * edge(w, 0.86, 0.1) * (1 - edge(d, 0.45, 0.2)));
}
/** Mud up from the feet and splashed higher, dry and pale at its edge. */
function mud(p: Spot, c: Record<string, RGB>, t: Traits, n: Notes): void {
  const v = cloud(p.x, p.y, p.z, 0.1, t.seed + 20), line = 0.06 + t.body.mud * (n.body[1] * 0.95) * (0.55 + 0.9 * (v - 0.5) * 2 * 0.5), at = line - p.y, fly = spots(p, 0.055, 0.2, t.seed + 31, 0.08) * (1 - edge(p.y, line + 0.16 * t.body.mud + 0.02, 0.1)) * edge(cloud(p.x, p.y, p.z, 0.16, t.seed + 5), 0.56 - 0.2 * t.body.mud, 0.03), snout = p.part === 'snout' || p.cut === 'disc' ? edge(v, 0.7 - 0.25 * t.body.mud, 0.03) : 0, k = Math.max(edge(at, 0, 0.01), fly, snout);
  if (k <= 0) return;
  const dry: RGB = [c.mud[0] * 0.55 + 0.34, c.mud[1] * 0.55 + 0.3, c.mud[2] * 0.55 + 0.24], rim = 1 - edge(at, 0.012, 0.012);
  p.mix(c.mud, 0.92 * k).mix(dry, k * Math.max(0.75 * rim * (1 - fly), 0.55 * edge(cloud(p.x, p.y, p.z, 0.035, 8), 0.6, 0.05)));
}

function own(): Record<string, AnimalClip> {
  const M = (a: ClipContext) => ({ neck: 0, wag: 10, wagRate: 1.5, ...a.manner });
  return {
    Call: { label: 'Oink', kind: 'voice', length: 1.5, loop: false, marks: { call: 0.18, again: 0.62 }, fn(p, t, _u, a) {
      carried(p, a);
      // "oi" with the head thrown up, "nk" with it dropped, and one more under its breath
      const oi = hold(t, 0.06, 0.2, 0.28, 0.42), nk = hold(t, 0.36, 0.44, 0.48, 0.66), more = hold(t, 0.74, 0.84, 0.9, 1.15), g = wave(t * 15) * (nk + 0.7 * more);
      p.neck({ up: 12 * oi - 9 * nk - 5 * more }).head({ up: 11 * oi - 7 * nk - 4 * more + 0.8 * g, tilt: 6 * oi });
      p.up += 2.5 * oi - 2 * nk;
      p.y += 0.02 * oi - 0.03 * nk - 0.015 * more;
      p.spine({ arch: -4 * oi + 5 * nk + 3 * more });
      p.jaw(20 * oi + 5 * nk + 7 * more);
      p.turn('Snout', -13 * oi + 8 * nk + 6 * more + g, 0, 0);
      p.ears({ back: -7 * oi + 13 * nk + 8 * more });
      wag(p, t, M(a).wag * 1.2, 2 / 1.5);
      p.blink(0.5 * nk);
    } },
    Scared: { label: 'Cower', kind: 'feel', length: 2.4, loop: true, fn(p, t, u, a) {
      carried(p, a);
      p.y -= 0.17;
      p.z -= 0.07;
      p.up -= 2;
      p.spine({ arch: 13 });
      p.hips(12);
      p.neck({ up: -12 - M(a).neck }).head({ up: 9 + 1.2 * wave(t * 12.5), left: 10 * wave(u) });
      p.x += 0.005 * wave(t * 12.5);
      p.turn('Snout', 2.5 * wave(t * 12.5), 0, 0);
      p.ears({ back: 36, out: 12 });
      WAYS.droop(p, a, 1);
      p.tail({ up: -30 });
      p.breathe(u * 4);
      p.blink(0.12 + 0.5 * hold(t, 1.2, 1.3, 1.4, 1.6));
    } },
    TailTwirl: { label: 'Twirl its tail', kind: 'tricks', length: 2.4, loop: true, fn(p, t, u, a) {
      carried(p, a);
      // it looks round at it: the curl runs out and springs back, and the hips go along
      const s = wave(t * 2.5), out = hold(t, 0.3, 0.6, 0.8, 1.0) + hold(t, 1.4, 1.7, 1.9, 2.1);
      uncurl(p, 0.7 * out, [0.25 * s, 0.35, -1], 0.25);
      p.tail({ left: 24 * s, wave: 11 * s, at: t * 2.5, up: 10 * out });
      p.hips(0, 7 * s, 5 * s);
      p.spine({ left: -16 });
      p.neck({ left: -28 + 3 * wave(u), up: 5 }).head({ left: -30 + 4 * wave(u), up: 4, tilt: -6 + 4 * wave(u * 2) });
      p.turn('Snout', 5 * wave(t * 5), 0, 0);
      p.jaw(6 + 2 * wave(u * 2));
      p.look(-9);
      p.ears({ back: 6 + 6 * wave(u * 2) });
      p.leg('HL', { up: 0.035 * Math.max(0, s) }).leg('HR', { up: 0.035 * Math.max(0, -s) });
      p.breathe(u * 2);
      p.blink(Math.max(0.12, blinks(t, 0.2, 1.35)));
    } },
    Flop: { label: 'Flop down on its side', kind: 'tricks', length: 2.2, loop: false, into: 'Sleep', marks: { thump: 1.02 }, fn(p, t, _u, a) {
      carried(p, a);
      // the knees give, it hangs there a moment, and goes over all at once; what is loose follows late
      const b = hold(t, 0.05, 0.45, 0.62, 1), k = keys(t, [[0.5, 0], [0.75, 0.22], [1.06, 1.03], [1.18, 0.95], [1.32, 1]]);
      p.y -= 0.26 * b;
      p.up -= 9 * b;
      down(p, Math.max(0, k));
      p.leg('FL', { free: smoothstep(0, 0.35, k) });
      p.roll -= 6 * k;
      p.spine({ twist: 7 * hold(t, 0.6, 0.85, 0.9, 1.15), arch: 5 * ring(t - 1.02, 3, 0.7) });
      p.neck({ up: 9 * hold(t, 0.4, 0.7, 0.85, 1.05) - (M(a).neck + 14) * ramp(t, 0.9, 1.4) }).head({ up: -10 * ramp(t, 0.9, 1.4) + 5 * ring(t - 1.12, 2.6, 0.7), tilt: 6 * ring(t - 1.06, 2.2, 0.7) });
      p.jaw(3 + 13 * hold(t, 1.35, 1.55, 1.7, 2.05));
      p.turn('Snout', -8 * hold(t, 1.35, 1.55, 1.7, 2.05), 0, 0);
      WAYS.droop(p, a, 0.5 * ramp(t, 1.2, 2));
      p.ears({ back: 10 * ramp(t, 1, 1.4) + 14 * ring(t - 1.05, 2.8, 0.6), out: 10 * hold(t, 0.8, 1, 1.05, 1.4) });
      p.blink(keys(t, [[0.1, 0], [0.5, 0.5], [1, 0.9], [1.2, 0.55], [1.7, 1]]));
    } },
    Attack: { ...QUADRUPED.Attack, fn(p, t, u, a) {
      QUADRUPED.Attack.fn(p, t, u, a);
      // (short legs: it goes in low)
      p.y -= 0.09 * hold(t, 0, 0.25, 0.65, 0.95);
    } },
    Frolic: { label: 'Kick up its heels', kind: 'tricks', length: 'bound', strides: 2, loop: true, fn(p, t, u, a) {
      carried(p, a, 0.6);
      // two bounds, one thrown to each side
      const v = t, s = Math.sin(Math.PI * 2 * v);
      stride(p, a.gaits.bound, u);
      p.level(0.5);
      p.roll += 4 * s;
      p.spine({ left: 13 * s, twist: 7 * s });
      p.hips(0, 9 * s, 8 * s);
      p.neck({ up: 7, left: 12 * Math.sin(Math.PI * 2 * v - 0.6) }).head({ tilt: 11 * s, up: 6 });
      p.ears({ back: 16 + 20 * wave(u + 0.3), out: 10 * wave(u + 0.5) });
      p.tail({ up: 14 + 12 * wave(u + 0.2), left: 14 * s });
      p.jaw(13 + 4 * wave(u));
      p.blink(0.2);
    } },
  };
}
