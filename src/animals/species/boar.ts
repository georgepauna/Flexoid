import { fights } from '../clips/fight';
import { Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { addGrid, sweep } from '../../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { box, xf } from '../../core/prims';
import { carried, wag } from '../clips/quadruped';
import { GAITS, stride } from '../gait';
import { curve, type Kit } from '../kit';
import { cloud, edge, noise, strokes } from '../paint';
import { blinks, hold, keys, ramp, wave } from '../pose';
import { quadruped, QuadJoints, shaped, Skel, V3 } from '../skel';
import { able, belt, breastband, disc, drawn, lashes, hoop, notes, onCloth, openings, PenLine, pressed, recall, rope, swineBones, swineLegs, trotters, tuck, Tusk, undressed, Ways } from '../swine';
import { AnimalClip, ClipContext, registerSpecies, Traits } from '../types';
import { backLine, buckle } from '../wear';

const D = Math.PI / 180;

/** A wild boar's bones as it stands: all of it in the shoulders, the hips lower, the head a wedge a third as long as the rest. */
const JOINTS: QuadJoints = {
  body: [0.47, 0], loin: [0.468, -0.095], hips: [0.45, -0.195], chest: [0.475, 0.1],
  neck: [[0.495, 0.195], [0.495, 0.25]], head: [0.488, 0.3], jaw: [0.44, 0.345],
  tail: [[0.505, -0.325]],
  fore: { x: 0.088, foot: 0.07, blade: [0.57, 0.12], shoulder: [0.415, 0.19], elbow: [0.305, 0.13], wrist: [0.15, 0.16], ball: [0.035, 0.168] },
  hind: { x: 0.085, foot: 0.074, hip: [0.42, -0.21], knee: [0.305, -0.135], hock: [0.175, -0.262], ball: [0.035, -0.232] },
  eye: [0, 0, 0],
};
const headOf = (t: Traits): number => 1.2 * t.body.head * (1 + 0.2 * t.toon);
/** The eye, from the head's joint: a warthog has it high and far back. */
const eyeOf = (t: Traits): V3 => [0.047 + 0.012 * (t.body.face - 1), 0.04 + 0.018 * t.body.warts, 0.086 - 0.016 * t.body.warts];
const faceOf = (t: Traits): V3 => [0, -0.056, 0.105 + 0.17 * t.body.muzzle];
function earOf(t: Traits): V3[] {
  const b = t.body.ears, x0 = 0.04 + 0.01 * (t.body.face - 1), e = (x: number, y: number, z: number): V3 => [x0 + x * b, 0.066 + y * b, 0.02 + z * b];
  return t.options.ears === 'tasselled' ? [[x0, 0.062, 0.02], e(0.04, 0.02, -0.022), e(0.08, 0.016, -0.05)] : [[x0, 0.062, 0.02], e(0.022, 0.038, -0.01), e(0.04, 0.078, -0.012)];
}
function bones(t: Traits): Skel {
  const b = t.body, hs = headOf(t), [hy, hz] = JOINTS.head, on = ([x, y, z]: V3): V3 => [x, hy + y, hz + z], ear = earOf(t);
  const q = shaped({ ...JOINTS, eye: on(eyeOf(t)), ear: ear.map(on) }, { legs: b.legs, trunk: b.trunk, head: hs, wide: 0.6 + 0.4 * b.bulk }), [, y, z] = faceOf(t), [ty, tz] = q.tail[0], l = 0.036 * b.tail;
  const tail = Array.from({ length: 7 }, (_, i): V3 => [0, ty - l * i * (0.72 + 0.045 * i), tz - 0.012 - l * (0.62 * i - 0.052 * i * i)]);
  return swineBones(quadruped({ ...q, tail: [q.tail[0]] }), tail, [0, q.head[0] + (y + 0.004) * hs, q.head[1] + (z - 0.045) * hs]);
}

const WAYS: Ways = {
  rim: (a) => 0.038 * 1.2 * a.body.head,
  sit: (a) => 41 + 26 * (a.body.legs - 1),
  droop: (p, _a, k) => void p.tail({ up: -14 * k }),
  belly: ({ body: b }) => 0.015 + 0.158 * Math.pow(b.bulk, 0.6) + 0.008 * b.fur,
};

registerSpecies({
  id: 'boar',
  label: 'Boar',
  about: 'A wedge of bristles and temper: tusks ahead, a crest along its back, and very little behind.',
  group: 'forest',
  plan: 'quadruped',
  scale: 1.32,
  sliders: {
    legs: { label: 'Legs', min: 0.7, max: 1.35 },
    trunk: { label: 'Length', min: 0.8, max: 1.25 },
    bulk: { label: 'Bulk', min: 0.7, max: 1.4 },
    hump: { label: 'Shoulders', min: 0.3, max: 1.7 },
    head: { label: 'Head', min: 0.8, max: 1.4 },
    face: { label: 'Width of the face', min: 0.8, max: 1.6 },
    muzzle: { label: 'Snout', min: 0.5, max: 1.3 },
    tusks: { label: 'Lower tusks', min: 0, max: 2 },
    uppers: { label: 'Upper tusks', min: 0, max: 2.4, def: 0.4 },
    warts: { label: 'Warts', min: 0, max: 1.4, def: 0 },
    ears: { label: 'Ears', min: 0.6, max: 1.6 },
    tail: { label: 'Tail', min: 0.5, max: 1.6 },
    crest: { label: 'Crest', min: 0, max: 1.8 },
    fur: { label: 'Fur', min: 0, max: 1.5 },
  },
  options: { ears: { label: 'Ears', values: ['round', 'tasselled'] }, mane: { label: 'Crest', values: ['bristling', 'flowing'] } },
  patterns: ['grizzled', 'striped', 'plain', 'masked'],
  shapedBy: ['pattern'],
  colors: { coat: '#5b4a3d', dark: '#2b2423', light: '#a08a6e', crest: '#241d1c', skin: '#6a4f49', disc: '#5a4341', nostril: '#191112', eyes: '#8a4a1e', earIn: '#7a5a50', mouth: '#6d2a2d', tusk: '#efe3c4', hoof: '#2e2723', bristle: '#c9b48f' },
  breeds: {
    wild: { label: 'Wild boar', about: 'The one in the woods: dark, bristling, and between you and the way out.', body: { tusks: 1.15 } },
    sow: { label: 'Sow', about: 'Longer, browner and rounder, with hardly a tusk, and far worse if there are young.', size: 0.88, body: { hump: 0.45, bulk: 1.02, trunk: 1.08, legs: 0.92, head: 0.94, muzzle: 1.12, tusks: 0.2, uppers: 0, crest: 0.45, fur: 0.75, ears: 1.12 }, colors: { coat: '#80634a', dark: '#4a382d', light: '#bd9f78', crest: '#4a372b' }, manner: { neck: -8 } },
    young: { label: 'Striped youngster', about: 'Cream stripes down its sides, always in a row of brothers and sisters.', size: 0.34, body: { hump: 0.3, bulk: 0.88, trunk: 0.86, legs: 0.96, head: 1.36, muzzle: 0.62, tusks: 0, uppers: 0, crest: 0, fur: 0.35, ears: 1.05, tail: 0.75 }, pattern: 'striped', colors: { coat: '#a5703f', dark: '#5f3d25', light: '#f0d9a8', disc: '#7a5550', eyes: '#5a3018', hoof: '#4a3c32' }, manner: { neck: 4, tempo: 1.2, wag: 18 } },
    war: { label: 'War boar', about: 'As tall as a horse at the shoulder and bred to go through a gate.', size: 1.75, body: { hump: 1.7, bulk: 1.32, legs: 1.02, trunk: 1.02, head: 1.12, face: 1.2, muzzle: 0.92, tusks: 2, uppers: 1, crest: 1.7, fur: 1.4, ears: 0.8, tail: 1.1 }, colors: { coat: '#4a3b38', dark: '#1f1a1c', light: '#8d7a6c', crest: '#5e1f1c', eyes: '#d0671e', skin: '#5a3f3c' }, manner: { neck: -10, tempo: 0.8 } },
    warthog: { label: 'Warthog', about: 'Warts, a mane and tusks like handlebars; it kneels to eat and runs with its tail for a flag.', size: 0.84, body: { hump: 0.55, bulk: 0.84, trunk: 0.94, legs: 1.02, head: 1.26, face: 1.42, muzzle: 0.98, tusks: 0.75, uppers: 2.1, warts: 1.15, ears: 0.92, tail: 1.45, crest: 1.25, fur: 0.12 }, options: { mane: 'flowing' }, pattern: 'plain', colors: { coat: '#8c7668', dark: '#5a4940', light: '#b39c89', crest: '#8a4e2b', disc: '#6b554c', earIn: '#9d7c6e', eyes: '#7d4a22', bristle: '#efe2c8' }, manner: { neck: 4, head: -4, tailRun: 172, graze: 58 } },
    giant: { label: 'Giant forest hog', about: 'Black, shaggy and as broad in the face as in the shoulders.', size: 1.3, body: { hump: 0.8, bulk: 1.34, trunk: 1.08, legs: 0.9, head: 1.14, face: 1.6, muzzle: 0.82, tusks: 0.7, uppers: 1.1, warts: 0.45, ears: 0.9, crest: 0.75, fur: 1.5, tail: 1.15 }, pattern: 'plain', colors: { coat: '#3f3836', dark: '#211d1e', light: '#6e625a', crest: '#262021', disc: '#6b5a54', earIn: '#5b4a46', eyes: '#7a5230', bristle: '#8f8274' }, manner: { tempo: 0.85 } },
    river: { label: 'River hog', about: 'Fox red with a white line down its back, a mask, and tassels on its ears.', size: 0.78, body: { hump: 0.45, bulk: 1.08, trunk: 0.94, legs: 0.86, head: 1.1, face: 1.1, muzzle: 0.9, tusks: 0.55, uppers: 0.25, warts: 0.2, ears: 1.3, crest: 0.6, fur: 0.9, tail: 1.3 }, options: { ears: 'tasselled' }, pattern: 'masked', colors: { coat: '#c4622a', dark: '#2a2222', light: '#f6ead2', crest: '#f6ead2', disc: '#5a4340', earIn: '#6b4a40', eyes: '#6e3c1a', bristle: '#f6ead2' }, manner: { tailRun: 40 } },
  },
  jawOpen: 8,
  fur: { len: 0.05, gap: 0.0125, much: 0.42, dark: 0.42, light: 0.24 },
  channels: { tusk: { kind: 'plastic', color: 'tusk' }, lash: { kind: 'hair', color: '#33231c' }, hoof: { kind: 'leather', color: 'hoof' } },
  manner: { neck: -4, head: 0, tail: 0, tailRun: 60, wag: 12, wagRate: 0.9, graze: 46 },

  gaits: {
    walk: { stride: 1.4, bend: 5, flex: [48, 12] },
    trot: { stride: 1.95, time: 0.64, lift: [0.21, 0.18], flex: [50, 20], carry: -0.055 },
    canter: { stride: 2.6, time: 0.54, lift: [0.25, 0.2], flex: [50, 24], carry: -0.075 },
    gallop: { stride: 3.8, time: 0.38, lift: [0.34, 0.28], flex: [52, 34], arch: { much: 20, at: 0.93 } },
    charge: { ...GAITS.gallop, stride: 3.7, time: 0.33, lift: [0.3, 0.26], flex: [48, 32], carry: -0.1, arch: { much: 17, at: 0.93 }, pitch: { much: 9, at: 0.14 }, nod: { much: 5, times: 1, at: 0.66 } },
    flag: { ...GAITS.trot, stride: 2.05, time: 0.54, lift: [0.26, 0.22], flex: [52, 22], carry: -0.07, bob: { much: 0.055, times: 2, at: 0.46 }, nod: { much: 2, times: 2, at: 0.4 } },
  },
  clips: { ...able(WAYS, own()), ...fights(['Jab', 'Butt', 'Charge'], 'tusk') },

  skeleton: bones,

  flesh(k) {
    const f = k.flesh, t = k.traits, w = k.b('bulk'), dp = Math.pow(w, 0.6), hump = k.b('hump'), hs = headOf(t), wide = k.b('face'), wart = k.b('warts'), fur = k.b('fur'), [, fy, fz] = faceOf(t), [ex, ey, ez] = eyeOf(t), fat = 0.008 * fur;
    f.cell = 0.013;
    const [, by, bz] = k.j('Body'), [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest'), n1 = k.j('Neck1'), n2 = k.j('Neck2'), h = k.local('Head', hs), up = 0.045 * hump;
    f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.05, keys: [
      { p: [0, hy - 0.02, hz - 0.115], r: [0.062 * w, 0.075 * dp, 0.08 * dp] },
      { p: [0, hy - 0.02, hz - 0.045], r: [0.1 * w + fat, 0.112 * dp + fat, 0.105 * dp] },
      { p: [0, by - 0.012, bz - 0.09], r: [0.112 * w + fat, 0.122 * dp + 0.2 * up + fat, 0.125 * dp + fat] },
      { p: [0, by - 0.015, bz + 0.015], r: [0.138 * w + fat, 0.148 * dp + 0.65 * up + fat, 0.158 * dp + fat] },
      { p: [0, cy - 0.01, cz + 0.02], r: [0.146 * w + fat, 0.15 * dp + up + fat, 0.172 * dp + fat] },
      { p: [0, cy - 0.01, cz + 0.105], r: [0.118 * w + fat, 0.145 * dp + 0.55 * up + fat, 0.155 * dp + fat] },
    ] });
    f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Head'], k: 0.045, keys: [
      { p: [0, n1[1] - 0.005, n1[2] - 0.03], r: [0.118 * w + fat, 0.135 * dp + 0.35 * up + fat, 0.15 * dp + fat] },
      { p: [0, n2[1] - 0.005, n2[2]], r: [0.095 * w + 0.01 * hs + fat, 0.112 * dp + 0.1 * up + fat, 0.125 * dp + fat] },
      { p: h(0, 0.004, 0.02), r: [0.07 * hs * (0.6 + 0.4 * wide), 0.074 * hs, 0.082 * hs] },
    ] });
    // the head: one long wedge from the nape to the disc, flat on top, the jaw deep behind
    f.ball({ part: 'head', bone: 'Head', at: h(0, 0.022, 0.04), r: [0.066 * hs * (0.6 + 0.4 * wide), 0.06 * hs, 0.078 * hs], k: 0.03 * hs });
    const at = (v: number): number => 0.085 + (fz - 0.12) * v, broad = 0.5 + 0.5 * wide;
    f.tube({ part: 'muzzle', bones: ['Head'], k: 0.028 * hs, e: 2.3, keys: [
      { p: h(0, 0.006, at(0)), r: [0.056 * hs * broad, 0.044 * hs, 0.052 * hs] },
      { p: h(0, fy * 0.42, at(0.45)), r: [0.045 * hs * broad, 0.037 * hs, 0.042 * hs] },
      { p: h(0, fy * 0.86, at(1)), r: [0.038 * hs * (0.25 + 0.75 * wide), 0.032 * hs, 0.031 * hs] },
    ] });
    const face: { at: V3; r: [number, number]; tilt: number; wide: number } = { at: h(0, fy, fz), r: [0.044 * hs * (0.35 + 0.65 * wide), 0.038 * hs], tilt: 4, wide: 0.92 };
    disc(f, face.at, face.r, face.tilt, { long: 0.03 * hs });
    f.tube({ part: 'chin', bones: ['Jaw'], k: 0.022 * hs, keys: [{ p: h(0, -0.062, 0.065), r: [0.045 * hs * broad, 0.034 * hs] }, { p: h(0, -0.082, at(0.45)), r: [0.035 * hs * broad, 0.026 * hs] }, { p: h(0, fy - 0.055, at(0.96)), r: [0.027 * hs * (0.3 + 0.7 * wide), 0.0175 * hs] }] });
    f.both(() => {
      f.ball({ part: 'head', bone: 'Head', at: h(0.036 * wide, -0.026, 0.036), r: [0.036 * hs, 0.056 * hs, 0.055 * hs], k: 0.03 * hs });
      f.ball({ part: 'head', bone: 'Head', at: h(ex - 0.012, ey + 0.021, ez - 0.012), r: [0.026 * hs, 0.014 * hs, 0.034 * hs], k: 0.018 * hs, turn: [16, 0, -18] });
      f.dig({ cut: 'socket', at: h(ex, ey, ez + 0.002), r: 0.0135 * hs, k: 0.012 * hs });
      // the lip pushed up over the root of the tusk
      const root = tuskAt(t);
      if (k.b('tusks') > 0.1 || k.b('uppers') > 0.6) f.ball({ part: 'muzzle', bone: 'Head', at: h(root[0] - 0.006, root[1] + 0.021, root[2] - 0.004), r: [0.0165 * hs, 0.0145 * hs, 0.024 * hs], k: 0.016 * hs });
      if (wart > 0) {
        // two great ones that stand out under the eyes, two small ones over the snout
        const g = 0.6 + 0.4 * wart;
        f.tube({ part: 'wart', bones: ['Head'], k: 0.016 * hs, keys: [{ p: h(ex + 0.002, ey - 0.032, ez + 0.01), r: 0.02 * hs * g }, { p: h(ex + 0.026 * wart, ey - 0.034, ez + 0.008), r: 0.0145 * hs * g }, { p: h(ex + 0.05 * wart, ey - 0.02, ez + 0.0), r: 0.0085 * hs * g }] });
        f.tube({ part: 'wart', bones: ['Head'], k: 0.012 * hs, keys: [{ p: h(0.028 * wide, fy * 0.42 + 0.02, at(0.4)), r: 0.0135 * hs * g }, { p: h(0.028 * wide + 0.016 * wart, fy * 0.42 + 0.034, at(0.4)), r: 0.0075 * hs * g }] });
        f.ball({ part: 'wart', bone: 'Head', at: h(0.05 * wide, -0.052, 0.082), r: [0.014 * hs * g, 0.011 * hs * g, 0.016 * hs * g], k: 0.01 * hs });
      }
    });
    const mouth = { corner: h(0, -0.05, 0.088), tip: h(0, fy - 0.034, fz - 0.02), open: 8, gap: 0.0052 * hs, sag: 0.008 * hs };
    f.mouth(mouth);

    swineLegs(k, { w: 0.35 + 0.65 * w, thin: 0.66 + 0.24 * w, fur: 1 + 0.06 * fur, shoulder: 1.04, ham: 0.8, dry: 0.86 });
    f.ball({ part: 'trunk', bone: 'Hips', at: k.j('Tail1'), r: 0.024, k: 0.02 });

    const sh = k.j('LeftUpperArm'), el = k.j('LeftForearm'), hp = k.j('LeftThigh'), kn = k.j('LeftShin'), out = 0.3, pen: PenLine[] = [], ink = (wide: number, dark = 0.5) => ({ to: pen, wide, dark });
    f.both(() => {
      pressed(f, [[out, sh[1] + 0.2, sh[2] - 0.04], [out, sh[1] + 0.12, sh[2] - 0.105], [out, sh[1], sh[2] - 0.115], [out, el[1] + 0.005, el[2] - 0.045]], 0.016, 0.011, ink(0.006));
      pressed(f, [[out, sh[1] + 0.05, sh[2] + 0.03], [out, sh[1] - 0.03, sh[2] + 0.035], [out, el[1] + 0.03, el[2] + 0.03]], 0.012, 0.006, ink(0.004, 0.3));
      pressed(f, [[out, hp[1] + 0.09, hp[2] + 0.02], [out, hp[1] + 0.03, hp[2] + 0.08], [out, hp[1] - 0.05, hp[2] + 0.1], [out, kn[1] + 0.005, kn[2] + 0.03]], 0.015, 0.0095, ink(0.006));
      // the plate of gristle a boar has over its ribs, and the neck behind the jowl
      pressed(f, [[out, by + 0.03, bz - 0.02], [out, by - 0.06, bz + 0.0], [out, by - 0.12, bz + 0.03]], 0.012, 0.006 * Math.min(1, hump), ink(0.004, 0.3));
      pressed(f, [h(0.2, 0.03, -0.012), h(0.2, -0.03, -0.018), h(0.2, -0.085, 0.004)], 0.01 * hs, 0.006 * hs, ink(0.004, 0.4));
      for (const [i, v] of [0.3, 0.55, 0.76].entries()) { const z = at(v), y = 0.05 + fy * v; pressed(f, [h(0, y, z + 0.004), h(0.022, y - 0.004, z), h(0.04 * wide, y - 0.045, z - 0.008)], 0.0055 * hs, (0.0026 + 0.0006 * i) * hs, ink(0.0032 * hs, 0.4)); }
      pressed(f, [h(ex + 0.05, ey - 0.012, ez - 0.012), h(ex + 0.04, ey - 0.024, ez + 0.008), h(ex, ey - 0.02, ez + 0.05)], 0.006 * hs, 0.004 * hs, ink(0.003 * hs, 0.4));
    });
    pressed(f, [h(0, 0.12, 0.05), h(0, 0.12, 0.09), h(0, 0.1, 0.14)], 0.008 * hs, 0.004 * hs);
    f.finer('y', 0, 0.075, 1.5);
    f.finer('z', h(0, 0, 0.06)[2], h(0, 0, fz - 0.045)[2], 1.5);
    f.finer('z', h(0, 0, fz - 0.045)[2], h(0, 0, fz + 0.02)[2], 2.8);
    notes(t, { head: h(0, 0, 0), hs, sh, hip: hp, knee: k.j('LeftHand')[1], hock: k.j('LeftFoot')[1], body: k.j('Body'), eye: h(ex, ey, ez), pen, mouth, disc: face });
  },

  paint(p, c, t) {
    const n = recall(t), leg = p.part === 'foreleg' || p.part === 'hindleg', foot = p.part === 'foot', face = p.part === 'muzzle' || p.part === 'chin' || p.part === 'snout', head = face || p.part === 'head' || p.part === 'wart', pat = t.pattern;
    if (p.on === 'crest') return void p.set(c.crest).mix(c.light, 0.35 * edge(noise(p.x, p.y, p.z, 0.02, 4), 0.62, 0.1));
    if (p.on === 'bristle') return void p.set(c.bristle);
    p.set(c.coat);
    const blot = cloud(p.x, p.y, p.z, 0.09, t.seed);
    if (pat === 'grizzled') {
      // darker along the back and down the legs, frosted at the cheeks and the shoulder
      if (!head && !leg && !foot) p.mix(c.dark, 0.7 * edge(p.round + 40 * (blot - 0.5), 48, 26)).mix(c.dark, 0.45 * p.under(-30, 30));
      if (leg) p.mix(c.dark, edge(p.s + 0.2 * (blot - 0.5), 0.42, 0.14));
      if (foot || p.on === 'tail') p.mix(c.dark, 0.9);
      if (p.part === 'head' || p.part === 'chin') p.mix(c.light, 0.55 * edge(blot, 0.5, 0.1) * edge(-p.ny, -0.35, 0.3));
      if (p.part === 'muzzle') p.mix(c.dark, 0.7 * edge(p.s + 0.3 * (blot - 0.5), 0.35, 0.3));
      if (!leg && !foot && !p.on) p.mix(c.light, 0.5 * strokes(p, 0.045, 0.015, 0.32, 21));
    }
    if (pat === 'striped') {
      // along the body, by the angle round its own middle line, so that they run on over the shoulder and the ham; broken into dashes
      const a = (Math.atan2(p.y - n.body[1] + 0.01 + 0.1 * Math.max(0, n.hip[2] + 0.1 - p.z), Math.abs(p.x)) * 180) / Math.PI + 13 * (noise(p.x, p.y, p.z, 0.12, t.seed) - 0.5);
      if (!head && !p.on) {
        p.mix(c.light, 0.6 * p.under(-46, 24) * (leg ? 0 : 1));
        const u = (a - 78) / 27, v = Math.abs(u - Math.round(u)) * 27, on = a > -28 && a < 92 ? 1 : 0, gap = edge(noise(p.x * 2, p.y * 0.6, p.z, 0.075, t.seed + Math.round(u) * 7), 0.24, 0.05);
        p.mix(c.dark, 0.75 * on * (1 - edge(Math.abs(v - 9.5), 3.6, 1.2)) * gap).mix(c.light, on * (1 - edge(v, 5.4, 1.4)) * gap * (leg && p.s > 0.4 ? 0 : 1));
      }
      if (leg) p.mix(c.light, 0.35 * edge(p.s, 0.5, 0.2));
      if (p.part === 'head') p.mix(c.light, 0.5 * p.under(-20, 30));
      if (p.part === 'muzzle') p.mix(c.dark, 0.5 * edge(p.s, 0.5, 0.4));
    }
    if (pat === 'plain') {
      if (!leg && !foot) p.mix(c.dark, 0.5 * edge(p.round + 50 * (blot - 0.5), 55, 30)).mix(c.light, 0.45 * p.under(-28, 30));
      if (leg || foot) p.mix(c.dark, 0.6 * (1 - edge(p.y + 0.06 * (blot - 0.5), n.knee * 0.75, 0.03)));
      if (p.part === 'wart') p.mix(c.dark, 0.55 * edge(p.s, 0.35, 0.3));
      if (head) p.mix(c.dark, 0.35 * edge(blot, 0.55, 0.08));
    }
    if (pat === 'masked') {
      if (p.part === 'trunk' || p.part === 'neck') p.mix(c.light, edge(p.round + 14 * (blot - 0.5), 84, 5)).mix(c.dark, 0.35 * p.under(-40, 24));
      if (leg) p.mix(c.dark, edge(p.s + 0.2 * (blot - 0.5), 0.5, 0.06));
      if (foot || p.on === 'tail') p.mix(c.dark, 0.85);
      if (head) {
        const w = 0.02 * (blot - 0.5), d = Math.hypot(Math.abs(p.x) - n.eye[0], p.y - n.eye[1], p.z - n.eye[2]) / n.hs;
        // black down the face, a white line over the eye and one along the cheek, a white ring round it
        p.mix(c.dark, edge(p.z + w, n.eye[2] - 0.045 * n.hs, 0.012));
        p.mix(c.light, 1 - edge(p.from([[n.eye[0] * 0.75, n.eye[1] + 0.036 * n.hs, n.eye[2] - 0.05 * n.hs], [n.eye[0], n.eye[1] + 0.03 * n.hs, n.eye[2]], [n.eye[0], n.eye[1] + 0.006 * n.hs, n.eye[2] + 0.05 * n.hs]], true), 0.0085 * n.hs, 0.004));
        p.mix(c.light, 1 - edge(p.from([[n.eye[0] + 0.03 * n.hs, n.eye[1] - 0.02 * n.hs, n.eye[2] - 0.045 * n.hs], [n.eye[0] + 0.01 * n.hs, n.eye[1] - 0.038 * n.hs, n.eye[2] + 0.01 * n.hs], [n.eye[0], n.eye[1] - 0.055 * n.hs, n.eye[2] + 0.07 * n.hs]], true), 0.01 * n.hs, 0.004));
        p.mix(c.light, 0.9 * (1 - edge(d, 0.024, 0.004)));
        if (p.on === 'lid') p.set(c.light);
      }
    }
    if (p.on === 'ear') p.mix(c.dark, pat === 'masked' ? 0.85 : 0.6);
    if (p.on === 'earIn') p.set(c.earIn).mix(c.dark, 0.5 * strokes(p, 0.04, 0.01, 0.6, 4));
    if (p.part === 'snout' || p.cut === 'disc') p.set(c.disc);
    if (!p.on) drawn(p, n.pen);
    openings(p, n);
  },

  parts(k) {
    const t = k.traits, hs = headOf(t), h = k.local('Head', hs), big = k.b('ears'), fur = k.b('fur'), crest = k.b('crest'), young = t.pattern === 'striped' ? 1 : 0, eyeR = (0.0168 + 0.0035 * young) * hs, lid = young ? 8 : 24, [ex, ey, ez] = eyeOf(t), [, fy, fz] = faceOf(t);
    k.eye({ at: h(ex - 0.0015, ey, ez), r: eyeR, dir: [0.75, 0.1, 1], iris: 0.76, pupil: 0.55, lid, slant: young ? -4 : 11 });
    lashes(k, h(ex - 0.0015, ey, ez), eyeR, [0.75, 0.1, 1], lid, 'lash', 0.4);
    k.ear({ line: earOf(t).map((q) => h(...q)), face: k.opt('ears') === 'tasselled' ? [0.3, -0.2, 1] : [0.55, 0, 1], wide: (v) => 0.036 * big * hs * Math.pow(Math.sin(Math.PI * (0.2 + 0.74 * v)), 0.7), cup: 0.65, thick: 0.012 });
    // tusks: the lower ones out over the lip and up, honed on the short upper ones
    const [tx, ty, tz] = tuskAt(t), lo = k.b('tusks'), hi = k.b('uppers');
    k.sides((s) => {
      const g = (x: number, y: number, z: number): V3 => h((tx + x) * s, ty + y, tz + z);
      const low: Tusk = { bone: 'Jaw', r: (0.0072 + 0.0018 * lo) * hs, line: [g(-0.012, -0.012, 0), g(0.008, 0.004, 0.006), g(0.008 + 0.014 * lo, 0.004 + 0.022 * lo, 0.004), g(0.008 + 0.012 * lo, 0.004 + 0.046 * lo, -0.012 * lo)] };
      const high: Tusk = { bone: 'Head', r: (0.0074 + 0.0034 * hi) * hs, line: [g(-0.012, 0.012, -0.022), g(0.012, 0.012, -0.022), g(0.014 + 0.032 * hi, 0.016 + 0.004 * hi, -0.018), g(0.014 + 0.04 * hi, 0.018 + 0.034 * hi, -0.018), g(0.014 + 0.018 * hi, 0.018 + 0.064 * hi, -0.028)] };
      if (lo > 0.05) k.spike('tusk', low.line, low.r, k.on('Jaw'), { tip: 0.06, cols: 9, steps: 9, flat: 0.8 });
      if (hi > 0.05) k.spike('tusk', high.line, high.r, k.on('Head'), { tip: 0.08, cols: 10, steps: 12 });
      if (s > 0) recall(t).tusks = [...(lo > 0.4 ? [low] : []), ...(hi > 0.6 ? [high] : [])];
    });
    if (k.opt('ears') === 'tasselled') k.sides((s, side) => {
      const e = earOf(t).map((q) => h(q[0] * s, q[1], q[2])), a = e[2], b = e[1];
      for (let i = 0; i < 9; i++) k.lock([a[0] + (b[0] - a[0]) * 0.02 * i, a[1] + (b[1] - a[1]) * 0.02 * i, a[2]], [a[0] - b[0] + 0.02 * s * Math.sin(i * 2.1), a[1] - b[1] + 0.012 * Math.cos(i * 2.1), a[2] - b[2] + 0.02 * Math.cos(i * 1.3)], { len: 0.075 * hs, wide: 0.005 * hs, droop: 0.45, skin: k.on(side + 'Ear2'), on: 'bristle' });
    });
    if (k.b('warts') > 0.8) k.sides((s) => {
      // white whiskers along the jaw
      for (let i = 0; i < 9; i++) { const q = k.flesh.onto(h((0.07 - 0.003 * i) * s, -0.07 - 0.002 * i, 0.03 + 0.012 * i)); k.lock(q.p, [q.n.x + 0.3 * s, -0.5, -0.7], { len: 0.055 * hs, wide: 0.0055 * hs, droop: 0.25, skin: k.skinAt(q.p), on: 'bristle' }); }
    });
    k.teeth([h(0.016, fy - 0.026, fz - 0.05), h(0.034, -0.062, 0.12)], 5, 0.006 * hs, [0, -1, 0], 'Head');
    k.teeth([h(0.013, fy - 0.05, fz - 0.052), h(0.03, -0.074, 0.12)], 5, 0.0065 * hs, [0, 1, 0], 'Jaw');
    k.cord('tongue', [h(0, -0.066, 0.08), h(0, -0.07, 0.14), h(0, fy - 0.041, fz - 0.055)], [0.005 * hs, 0.016 * hs], k.on('Jaw'));
    trotters(k, 0.0265 * (0.66 + 0.24 * k.b('bulk')) / 0.9);
    const tail = rope(k, 0.0105, 0.6), end = tail(0.96), was = tail(0.78), d = end.p.clone().sub(was.p).normalize();
    for (let i = 0; i < 12; i++) { const a = i * 2.4; k.lock(tail(0.8 + 0.016 * i).p, [d.x + 0.35 * Math.sin(a), d.y - 0.1, d.z + 0.35 * Math.cos(a)], { len: 0.06 * (0.6 + 0.4 * k.b('tail')), wide: 0.0085, droop: 0.1, skin: end.skin, on: 'crest' }); }
    if (crest > 0.05) mane(k, crest);
    if (fur > 0.1) {
      const o = { len: 0.052 * fur, wide: 0.012, gap: 0.031, rise: 0.2, droop: 0.1 };
      k.shag((q) => ((q.part === 'neck' && q.round < 60) || (q.part === 'trunk' && q.s > 0.72 && q.round < 50) ? 0.85 : q.part === 'trunk' && q.round < -25 ? 0.6 : 0), { ...o, way: (_p, n) => [n.x * 0.3, -0.8, -0.75] });
      k.shag((q) => (q.part === 'head' && q.n.x * q.n.x > 0.3 && q.y < h(0, 0.02, 0)[1] && q.z < h(0, 0, 0.075)[2] ? 0.9 : 0), { ...o, len: 0.05 * fur, wide: 0.0105, gap: 0.021, way: () => [0, -0.8, -1] });
      k.shag((q) => (q.part === 'hindleg' && q.s < 0.45 && q.n.z < -0.4 ? 0.85 : q.part === 'foreleg' && q.s > 0.25 && q.s < 0.62 && q.n.z < -0.5 ? 0.85 : 0), { ...o, len: 0.042 * fur, way: () => [0, -1, -0.3] });
    }
    k.anchor('nose', { bone: 'Snout', at: h(0, fy, fz), up: [0, 0.1, 1], ahead: [0, 0, 1], r: 0.04 * hs });
    k.anchor('mouth', { bone: 'Jaw', at: h(0, fy - 0.045, fz - 0.05), r: 0.028 * hs });
    k.anchor('tail', { bone: 'Tail1', at: tail(0.1).p, ahead: [0, -0.7, -0.7], up: [0, 0.7, -0.7], r: 0.014 });
    k.usual();
    k.anchor('rider', { ...k.need('saddle') });
    undressed(k);
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] && y > k.j('Head')[1] - 0.15 ? 2 : 1),

  wear: [
    {
      id: 'boar-saddle', label: 'War saddle', about: 'A high saddle on a red cloth, iron at both ends of it, for one who means to stay on.', slot: 'back',
      channels: { seat: { kind: 'leather', color: '#7a4a2c' }, dark: { kind: 'leather', color: '#3f2a20' }, cloth: { kind: 'cloth', color: '#8c2f2a' }, hem: { kind: 'braid', color: '#d2a64a' }, iron: { kind: 'metal', color: '#8b9096' }, brass: { kind: 'metal', color: '#caa04e' } },
      build(k) {
        const g = k.need('girth'), sad = k.need('saddle'), r = g.r, t = r * 0.05, on = k.on(sad.bone), z0 = sad.at.z - r * 0.62, z1 = g.at.z + r * 0.12, line = backLine(k, 0, 1, 12), y = (z: number): number => line.reduce((a, p) => (Math.abs(p[2] - z) < Math.abs(a[2] - z) ? p : a))[1];
        const pad = k.cover('cloth', [z0, (z0 + z1) / 2, z1].map((z): V3 => [0, y(z), z]), { reach: (f) => r * (1.5 + 0.12 * Math.cos(f * TAU)), off: t * 0.4, thick: t * 0.8, hem: 'hem', rows: 14, cols: 28 });
        tuck(k, pad.flat(), r * 0.13);
        // the seat, from behind the cantle to before the pommel: how far it stands off the cloth along it, less and less to its sides
        const H = r * 0.52, prof: [number, number][] = [[0.09, 0.02], [0.1, 0.5], [0.12, 0.95], [0.16, 1], [0.21, 0.72], [0.3, 0.36], [0.42, 0.22], [0.56, 0.2], [0.68, 0.28], [0.76, 0.52], [0.81, 0.86], [0.85, 0.88], [0.88, 0.5], [0.9, 0.02]], cols = 17, wide = 0.2;
        const at = (u: number, h: number, a: number): Vector3 => { const w = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(a), 2.6)), 0.6), p = onCloth(pad, u, 0.5 + a * wide, t * 0.6 + h * H * w * 0.35); return p.add(new Vector3(0, h * H * w * 0.65, 0)); };
        const P = new Float32Array(prof.length * cols * 3), N = new Float32Array(P.length);
        prof.forEach(([u, h], i) => { for (let j = 0; j < cols; j++) { const a = (j / (cols - 1)) * 2 - 1, p = at(u, h, a), m = (i * cols + j) * 3; P.set([p.x, p.y, p.z], m); N.set([a * 0.6, 1, i < 2 ? -2 : i > prof.length - 3 ? 2 : 0], m); } });
        addGrid(k.sink('seat'), prof.length, cols, P, () => on, { hint: N });
        const across = Array.from({ length: 13 }, (_, i) => (i / 12) * 2 - 1);
        // rolls of leather over both ends, nailed down, and iron under them
        for (const [u, h, w] of [[0.14, 1.0, 0.085], [0.83, 0.9, 0.075]] as const) {
          k.cord('dark', across.map((a) => at(u, h, a * 0.96)), [r * w, r * w * 0.8], on, { up: new Vector3(0, 1, 0) });
          for (const a of [-0.8, -0.55, -0.3, 0, 0.3, 0.55, 0.8]) k.bead('brass', at(u, h, a).add(new Vector3(a * r * 0.05, r * w * 0.62, (u < 0.5 ? -1 : 1) * r * 0.045)), r * 0.032, on, { rows: 5, cols: 8 });
        }
        for (const [u, e] of [[0.1, -1], [0.885, 1]] as const) k.cord('iron', across.map((a) => at(u, 0.42, a * 0.93).add(new Vector3(0, 0, e * r * 0.03))), [r * 0.035, r * 0.14], on, { up: new Vector3(0, 0, 1) });
        k.sides((s, side) => {
          const v = (f: number): number => 0.5 + s * f, flap = (u: number, f: number, lift: number): Vector3 => onCloth(pad, u, v(f), lift);
          // the flap under the rider's leg: a tongue of stiff leather with a stitched edge
          const R = 7, C = 9, Q = new Float32Array(R * C * 3), M = new Float32Array(R * C * 3), edgeAt = (a: number): number => 0.17 + 0.25 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(a), 3)));
          for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) { const a = (j / (C - 1)) * 2 - 1, p = flap(0.52 + a * 0.21, lerp(0.15, edgeAt(a), i / (R - 1)), t * (0.9 + 0.5 * Math.sin((Math.PI * i) / (R - 1)))), m = (i * C + j) * 3; Q.set([p.x, p.y, p.z], m); M.set([s, 0.3, 0], m); }
          addGrid(k.sink('seat'), R, C, Q, () => on, { hint: M });
          k.cord('dark', Array.from({ length: 15 }, (_, i) => { const a = Math.cos(Math.PI * (1 - i / 14)); return flap(0.52 + a * 0.21, edgeAt(a), t * 0.9); }), r * 0.028, on);
          // the stirrup on its leather, an iron arch with a tread
          const top = flap(0.55, 0.2, t * 1.8), low = flap(0.55, 0.42, t * 2), foot = new Vector3(low.x + s * r * 0.05, low.y - r * 0.42, low.z), w = r * 0.17, X = (z: number, up: number): Vector3 => foot.clone().add(new Vector3(0, up, z));
          k.cord('dark', [top, top.clone().lerp(low, 0.5).add(new Vector3(s * r * 0.02, 0, 0)), low, X(0, r * 0.3)], [r * 0.022, r * 0.055], on, { up: new Vector3(s, 0, 0) });
          buckle(k, 'brass', { p: top.clone().lerp(low, 0.55).add(new Vector3(s * r * 0.03, 0, 0)), n: new Vector3(s, 0.1, 0) }, r * 0.12, new Vector3(0, 1, 0), on);
          k.cord('iron', [X(w, 0), X(w * 1.02, r * 0.12), X(w * 0.6, r * 0.27), X(0, r * 0.33), X(-w * 0.6, r * 0.27), X(-w * 1.02, r * 0.12), X(-w, 0)], r * 0.028, on, { cols: 7 });
          box(k.sink('iron'), xf([foot.x, foot.y, foot.z], [0, 0, 0]), [r * 0.2, r * 0.045, w * 2.2], on);
          k.anchor(`stirrup${side}`, { bone: sad.bone, at: foot, r: w });
        });
        // two girths, and a strap round the breast with a boss on it
        for (const z of [g.at.z - r * 0.02, z0 + r * 0.3]) { const q = belt(k, 'dark', [0, g.at.y, z], [0, 0, 1], { wide: r * 0.17, thick: t * 0.8, arc: [80, 280], off: t * 0.2 }), b = q[Math.round(q.length * 0.12)]; buckle(k, 'brass', b, r * 0.2, new Vector3(0, 1, 0), k.trunkAt(b.p)); }
        const breast = breastband(k, 'dark', r * 0.15, t), m = breast[Math.round(breast.length / 2) - (breast.length % 2 ? 0 : 1)];
        k.bead('brass', m.p, [r * 0.15, r * 0.15, r * 0.06], k.skinAt(m.p), { rows: 6, cols: 16 });
        for (const i of [0.12, 0.24, 0.36, 0.64, 0.76, 0.88]) { const q = breast[Math.round(i * (breast.length - 1))]; k.bead('brass', q.p, r * 0.04, k.skinAt(q.p), { rows: 5, cols: 8 }); }
        const seat = at(0.46, 0.3, 0);
        k.anchor('rider', { bone: sad.bone, at: seat, r });
      },
    },
    {
      id: 'boar-spikes', label: 'Spiked collar', about: 'Wide leather between two iron rims, with spikes, and what is left of a chain.', slot: 'neck',
      channels: { strap: { kind: 'leather', color: '#4a2d22' }, rim: { kind: 'metal', color: '#6f757c' }, spike: { kind: 'metal', color: '#c3c8cc' } },
      build(k) {
        const a = k.need('neck'), r = a.r, t = r * 0.09, wide = r * 0.4, off = t * 0.3, q = belt(k, 'strap', a.at, a.ahead, { wide, thick: t, off, skin: k.skinAt, cols: 32 }), n = q.length;
        for (const e of [-1, 1]) k.cord('rim', Array.from({ length: n + 1 }, (_, i) => q[i % n].p.clone().addScaledVector(a.ahead, e * wide * 0.5).addScaledVector(q[i % n].n, -t * 0.35)), r * 0.042, k.skinAt, { cols: 7 });
        for (let i = 0; i < n; i++) {
          const e = q[i], under = Math.abs((i / n) * 360 - 180) < 30, on = k.skinAt(e.p);
          if (i % 2) for (const v of [-1, 1]) k.bead('rim', e.p.clone().addScaledVector(a.ahead, v * wide * 0.27), r * 0.035, on, { rows: 5, cols: 7 });
          else if (!under) {
            const len = r * (0.36 + 0.12 * Math.cos((i / n) * TAU));
            k.bead('rim', e.p, [r * 0.1, r * 0.1, r * 0.1], on, { rows: 6, cols: 10 });
            k.spike('spike', [e.p, e.p.clone().addScaledVector(e.n, len * 0.5), e.p.clone().addScaledVector(e.n, len)], r * 0.078, on, { tip: 0.04, cols: 8, steps: 4 });
          }
        }
        // a ring under the throat, and three links that go nowhere
        const low = q[Math.round(n / 2)], on = k.skinAt(low.p), link = (y: number, axis: Vector3, R: number) => hoop(k, 'rim', low.p.clone().add(new Vector3(0, -y, 0)), axis, R, r * 0.03, on);
        link(r * 0.09, new Vector3(0, 0, 1), r * 0.12);
        link(r * 0.24, new Vector3(1, 0, 0.2), r * 0.085);
        link(r * 0.36, new Vector3(0.2, 0, 1), r * 0.08);
        link(r * 0.48, new Vector3(1, 0, -0.3), r * 0.08);
      },
    },
    {
      id: 'boar-tuskrings', label: 'Tusk rings', about: 'Gold bands and caps on its tusks; one without tusks has a ring through its ear.', slot: 'face',
      channels: { gold: { kind: 'metal', color: '#e0b04a' }, stone: { kind: 'glass', color: '#b8322f' } },
      build(k) {
        const tusks = recall(k.traits).tusks ?? [];
        for (const q of tusks) k.sides((s) => {
          const c = curve(q.line.map(([x, y, z]) => new Vector3(x * s, y, z))), on = k.on(q.bone), rad = (f: number) => q.r * lerp(1, 0.07, Math.pow(f, 1.25)), way = (f: number) => c(Math.min(1, f + 0.03)).sub(c(f - 0.03)).normalize();
          for (const [f, w] of [[0.44, 1], [0.6, 0.8]] as const) {
            // a band with a bead at each edge
            sweep(k.sink('gold'), [-1.3, -0.6, 0, 0.6, 1.3].map((d) => c(f).addScaledVector(way(f), d * q.r * 0.3 * w)), rad(f - 0.03) + q.r * 0.13, on, { cols: 12, caps: true });
            for (const d of [-1.3, 1.3]) hoop(k, 'gold', c(f).addScaledVector(way(f), d * q.r * 0.3 * w), way(f), rad(f) + q.r * 0.12, q.r * 0.13, on);
          }
          k.spike('gold', [0.84, 0.92, 1, 1.03].map((f) => (f > 1 ? c(1).addScaledVector(way(0.97), q.r * 0.25) : c(f))), rad(0.84) + q.r * 0.16, on, { tip: 0.22, cols: 10, steps: 6 });
          const o = new Vector3(s, 0, 0.35).addScaledVector(way(0.44), -new Vector3(s, 0, 0.35).dot(way(0.44))).normalize();
          k.bead('stone', c(0.44).addScaledVector(o, rad(0.44) + q.r * 0.15), q.r * 0.34, on, { rows: 6, cols: 9 });
        });
        if (!tusks.length) {
          const hs = headOf(k.traits), h = k.local('Head', hs), e = earOf(k.traits), at = new Vector3(...h(...e[1])).lerp(new Vector3(...h(...e[2])), 0.35).add(new Vector3(0.016 * hs * k.b('ears'), -0.004 * hs, 0.002));
          hoop(k, 'gold', at.clone().add(new Vector3(0.004 * hs, -0.012 * hs, 0)), new Vector3(0.25, 0, 1).normalize(), 0.0135 * hs, 0.0026 * hs, k.on('LeftEar'));
          k.bead('stone', at.clone().add(new Vector3(0.004 * hs, -0.0265 * hs, 0)), 0.0052 * hs, k.on('LeftEar'), { rows: 6, cols: 8 });
        }
      },
    },
    {
      id: 'boar-chamfron', label: 'Face plate', about: 'A steel plate from its brow to its nose, with a ridge, a spike and room for the eyes.', slot: 'head',
      channels: { steel: { kind: 'metal', color: '#949aa1' }, trim: { kind: 'metal', color: '#c79c48' }, strap: { kind: 'leather', color: '#4a2d22' } },
      build(k) {
        const t = k.traits, hs = headOf(t), h = k.local('Head', hs), on = k.on('Head'), [ex, ey, ez] = eyeOf(t), [, fy, fz] = faceOf(t), T = 0.0055 * hs, z0 = 0.036, z1 = fz - 0.062, R = 26, C = 21;
        const mid = (z: number): number => 0.012 + fy * 0.8 * clamp((z - ez) / (fz - ez), 0, 1), ear = (Math.atan2(earOf(t)[0][0] - 0.012, 0.05) * 180) / Math.PI;
        // how far round it comes at each place along it: up to the ears, clear of the eyes, over the cheeks, in to the nose
        const reach = (z: number): number => { const v = (z - z0) / (z1 - z0), eye = (Math.atan2(ex, ey - mid(z)) * 180) / Math.PI - 27, cheek = lerp(84, 58, smoothstep(0.4, 1, v)); return lerp(lerp(Math.min(ear, 40), cheek, smoothstep(ez - 0.016, ez + 0.05, z)), Math.min(eye, 60), Math.exp(-(((z - ez) / 0.024) ** 2))) * (1 - 0.3 * Math.pow(v, 8)); };
        const place = (z: number, a: number, lift: number): { p: Vector3; n: Vector3 } => { const c = h(0, mid(z), z), d = new Vector3(Math.sin(a * D), Math.cos(a * D), 0), p = k.flesh.hit(c, d, 0.4) ?? new Vector3(...c), n = k.flesh.normal(p.x, p.y, p.z, new Vector3()).lerp(d, 0.35).normalize(); return { p: p.addScaledVector(n, lift), n }; };
        const P = new Float32Array(R * C * 3), N = new Float32Array(P.length), rim: { p: Vector3; n: Vector3 }[][] = [];
        for (let i = 0; i < R; i++) { const z = lerp(z0, z1, i / (R - 1)), w = reach(z), row: { p: Vector3; n: Vector3 }[] = []; for (let j = 0; j < C; j++) { const a = ((j / (C - 1)) * 2 - 1) * w, q = place(z, a, T * (1 + 1.5 * Math.max(0, 1 - Math.abs(a) / 9))), m = (i * C + j) * 3; P.set([q.p.x, q.p.y, q.p.z], m); N.set([q.n.x, q.n.y, q.n.z], m); row.push(q); } rim.push(row); }
        addGrid(k.sink('steel'), R, C, P, () => on, { hint: N });
        const edge = [...rim[0], ...rim.slice(1).map((q) => q[C - 1]), ...rim[R - 1].slice(0, C - 1).reverse(), ...rim.slice(1, R - 1).map((q) => q[0]).reverse()];
        sweep(k.sink('trim'), edge.map((q) => q.p.clone().addScaledVector(q.n, -T * 0.4)), T * 0.85, on, { closed: true, cols: 7 });
        for (let i = 2; i < R - 1; i += 3) for (const j of [2, C - 3]) k.bead('trim', rim[i][j].p, T * 0.75, on, { rows: 5, cols: 8 });
        // a spike on a boss in the middle of the brow
        const b = rim[Math.round(R * 0.3)][(C - 1) / 2], up = b.n.clone().add(new Vector3(0, 0, 0.55)).normalize();
        k.bead('trim', b.p, 0.015 * hs, on, { rows: 7, cols: 14 });
        k.spike('steel', [b.p, b.p.clone().addScaledVector(up, 0.035 * hs), b.p.clone().addScaledVector(up, 0.068 * hs)], 0.0095 * hs, on, { tip: 0.05, cols: 9, steps: 5 });
        // held by one strap behind the jaw and one behind the ears
        const jaw = belt(k, 'strap', h(0, -0.015, 0.05), [0, -0.12, 1], { wide: 0.016 * hs, thick: T * 0.8, arc: [Math.min(ear, 40) + 6, 354 - Math.min(ear, 40)], skin: () => on }), at = jaw[Math.round(jaw.length * 0.22)];
        buckle(k, 'trim', at, 0.02 * hs, new Vector3(0, 1, 0), on);
      },
    },
    {
      id: 'boar-barding', label: 'Plates', about: 'Steel lames over its neck and its rump, left open along the spine for the bristles.', slot: 'body',
      channels: { steel: { kind: 'metal', color: '#8a9097' }, trim: { kind: 'metal', color: '#c79c48' }, strap: { kind: 'leather', color: '#5a2f26' } },
      build(k) {
        const g = k.need('girth'), nk = k.need('neck'), r = g.r, t = r * 0.045, hump = k.b('hump');
        // one lame: a band of steel on each side from beside the crest down, its front edge standing out over the one before
        const lame = (c: Vector3, z: Vector3, wide: number, from: number, to: number, skin: (p: Vector3) => Skin): Vector3[][] => {
          const n = 72, off = [0.3, 2.1, 1.7, 0.9].map((v) => v + 0.1 * k.b('fur')), along = [-0.5, -0.5, 0, 0.5], rings = along.map((a, i) => k.ring(c.clone().addScaledVector(z, a * wide), z, n, t * off[i])), out: Vector3[][] = [];
          for (const s of [1, -1]) {
            const i0 = Math.round((from / 360) * n), cols = Math.round((to / 360) * n) - i0 + 1, P = new Float32Array(4 * cols * 3), N = new Float32Array(P.length), skins: Skin[] = [];
            rings.forEach((q, i) => { for (let j = 0; j < cols; j++) { const e = q[(n + s * (i0 + j)) % n], m = (i * cols + j) * 3; P.set([e.p.x, e.p.y, e.p.z], m); N.set([e.n.x, e.n.y, e.n.z], m); skins.push(skin(e.p)); } });
            addGrid(k.sink('steel'), 4, cols, P, (i, j) => skins[i * cols + j], { hint: N });
            tuck(k, rings.flatMap((q) => Array.from({ length: cols }, (_, j) => q[(n + s * (i0 + j)) % n].p)), 0.024);
            const line = (i: number) => Array.from({ length: cols }, (_, j) => rings[i][(n + s * (i0 + j)) % n].p.clone());
            sweep(k.sink('trim'), line(1), t * 0.42, skin, { cols: 6, caps: true });
            for (const j of [0, cols - 1]) k.cord('trim', [1, 2, 3].map((i) => line(i)[j]), t * 0.42, skin, { cols: 6 });
            for (const j of [1, Math.round(cols / 2), cols - 2]) { const e = rings[2][(n + s * (i0 + j)) % n]; k.bead('trim', e.p, t * 0.7, skin(e.p), { rows: 5, cols: 8 }); }
            out.push(line(2));
          }
          return out;
        };
        const gap = 15 + 3 * hump, n1 = new Vector3(...k.j('Neck1')), ch = new Vector3(...k.j('Chest')), back: Vector3[][] = [[], []], path = [nk.at.clone().addScaledVector(nk.ahead, nk.r * 0.12), n1, n1.clone().lerp(ch, 0.55)], c = curve(path), wide = path[0].distanceTo(path[2]) / 3 * 1.32;
        for (let i = 0; i < 4; i++) { const f = i / 3, z = c(Math.max(0, f - 0.05)).sub(c(Math.min(1, f + 0.05))).normalize(); lame(c(f), z.negate(), -wide, gap, [104, 100, 82, 66][i], k.trunkAt).forEach((l, s) => back[s].push(l[1])); }
        const hip = k.j('Hips'), loin = k.j('Loin'), z0 = lerp(loin[2], hip[2], 0.3), z1 = hip[2] - 0.085;
        for (let i = 0; i < 4; i++) { const f = i / 3, y = lerp(loin[1], hip[1] - 0.01, f); lame(new Vector3(0, y, lerp(z0, z1, f)), new Vector3(0, 0.25 * f, 1).normalize(), -((z0 - z1) / 3) * 1.35, 9, [66, 72, 74, 66][i], k.trunkAt).forEach((l, s) => back[s].push(l[1])); }
        // a strap down each side of the spine that all of them are riveted to
        for (const l of back) k.cord('strap', l, [t * 0.35, r * 0.075], k.trunkAt, { up: new Vector3(0, 1, 0) });
      },
    },
  ],
});

/** Where the left tusk comes out of the lip, from the head's joint. */
function tuskAt(t: Traits): V3 {
  const [, fy, fz] = faceOf(t), v = 0.72;
  return [0.034 * (0.45 + 0.55 * t.body.face), -0.05 + (fy + 0.016) * v, 0.088 + (fz - 0.108) * v];
}
/** The crest: stiff bristles that stand along the middle of the back from the brow to the loin, or a long mane that falls to both sides. */
function mane(k: Kit, much: number): void {
  const flowing = k.opt('mane') === 'flowing', a = k.j('Head')[2] + 0.03, b = k.j('Hips')[2] + (flowing ? 0.14 : 0.02), N = flowing ? 30 : 38;
  for (let i = 0; i <= N; i++) {
    const f = i / N, z = a + (b - a) * f, tall = much * (flowing ? 0.07 + 0.065 * Math.sin(Math.PI * Math.min(1, 0.12 + f * 1.25)) : 0.03 + 0.05 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.16 + f * 0.86)), 0.8));
    for (const j of flowing ? [-1.5, -0.5, 0.5, 1.5] : [-1, 0, 1]) {
      const h1 = noise(i * 1.7, j * 3.1, 2, 1, 5), x = j * (flowing ? 0.011 : 0.0125) + 0.006 * (h1 - 0.5), y0 = 0.45, p = k.flesh.hit([x, Math.max(y0, k.j('Body')[1]), z], [0, 1, 0], 1, true);
      if (!p) continue;
      const lean = flowing ? 0.75 : 0.55 + 0.35 * f;
      k.lock(p.addScaledVector(new Vector3(0, -1, 0), 0.006), [x * (flowing ? 45 : 18) + 0.3 * (h1 - 0.5), 1, -lean], { len: tall * (0.75 + 0.5 * h1), wide: flowing ? 0.0105 : 0.0095, thick: 0.5, droop: flowing ? 0.95 : 0.12, belly: flowing ? 0.5 : 0.35, flat: flowing ? [0, 0, 1] : [1, 0, 0], on: 'crest', points: flowing ? 6 : 4 });
    }
  }
}

function own(): Record<string, AnimalClip> {
  const M = (a: ClipContext) => ({ neck: 0, head: 0, tail: 0, wag: 8, ...a.manner });
  return {
    Call: { label: 'Grunt', kind: 'voice', length: 1.7, loop: false, marks: { call: 0.2 }, fn(p, t, _u, a) {
      carried(p, a);
      // from the belly: three thumps of the ribs, the head low, and a snort to end it
      const g = [0.14, 0.5, 0.82].reduce((v, s, i) => v + hold(t, s, s + 0.07, s + 0.12, s + 0.3) * (1 - 0.15 * i), 0), snort = hold(t, 1.15, 1.25, 1.28, 1.5), low = hold(t, 0, 0.2, 1.0, 1.5);
      p.neck({ up: -9 * low + 12 * snort + 3 * g }).head({ up: 6 * low + 8 * snort + 4 * g + 0.8 * wave(t * 14) * g });
      p.spine({ arch: 5 * g - 5 * snort });
      p.y += 0.018 * g - 0.03 * low;
      p.up += -2 * low + 3 * snort;
      p.jaw(5 * low + 11 * g + 6 * snort);
      p.turn('Snout', -7 * g - 13 * snort, 0, 0);
      p.ears({ back: 10 * low - 8 * snort });
      p.tail({ up: 12 * g + 20 * snort });
      p.blink(0.3 * low);
    } },
    Run: { label: 'Run', kind: 'move', length: 'gallop', loop: true, fn(p, _t, u, a) {
      carried(p, a, 1);
      p.neck({ up: -10 }).head({ up: 6 });
      stride(p, a.gaits.gallop, u);
      p.level(0.7);
      // (a tail that stands up stands: the wind only bends it)
      p.tail((a.manner.tailRun ?? 0) > 120 ? { dip: 2, at: u, turns: 0.4, curl: -8 } : { dip: 6, at: u, turns: 0.45 });
      p.ears({ back: 26 + 10 * wave(u + 0.3) });
      p.jaw(8 + 2 * wave(u));
    } },
    Charge: { label: 'Charge', kind: 'fight', length: 'charge', loop: true, fn(p, _t, u, a) {
      carried(p, a, 0.8);
      stride(p, a.gaits.charge, u);
      // the head down with the tusks ahead, everything behind it pushing
      p.up -= 3;
      p.neck({ up: -M(a).neck - 24 }).head({ up: 3 - M(a).head, tilt: 3 * wave(u) });
      p.level(0.35);
      p.jaw(10 + 3 * wave(u * 2));
      p.turn('Snout', -8, 0, 0);
      p.ears({ back: 34 + 6 * wave(u + 0.3) });
      p.tail({ dip: 7, at: u, up: 12 });
      p.blink(0.2);
    } },
    Gore: { label: 'Hook with its tusks', kind: 'fight', length: 1.5, loop: false, marks: { hit: 0.44, again: 0.86 }, fn(p, t, _u, a) {
      carried(p, a);
      // low and to one side, and up through it with the hind legs behind it; then the other way
      const w = hold(t, 0, 0.28, 0.32, 0.43), h1 = keys(t, [[0.32, 0], [0.45, 1], [0.6, 0.35], [0.7, 0]]), w2 = hold(t, 0.55, 0.72, 0.74, 0.85), h2 = keys(t, [[0.74, 0], [0.87, 1], [1.05, 0.45], [1.4, 0]]), on = hold(t, 0.3, 0.45, 0.95, 1.45);
      p.z += -0.12 * w + 0.24 * on;
      p.y += -0.13 * w - 0.08 * w2 - 0.03 * on;
      p.up += -8 * w - 5 * w2 + 9 * h1 + 7 * h2;
      p.spine({ left: 13 * w - 15 * h1 - 11 * w2 + 14 * h2, arch: 9 * w - 8 * h1 + 5 * w2 - 6 * h2, twist: -9 * h1 + 9 * h2 });
      p.neck({ up: -18 * w - 14 * w2 + 11 * h1 + 9 * h2, left: 18 * w - 24 * h1 - 18 * w2 + 23 * h2 }).head({ up: -10 * w - 8 * w2 + 16 * h1 + 14 * h2, left: -10 * h1 + 10 * h2, tilt: 13 * w - 30 * h1 - 13 * w2 + 28 * h2 });
      p.jaw(14 * Math.max(h1, h2));
      p.shift('FR', { ahead: 0.24 * on, up: 0.1 * hold(t, 0.3, 0.38, 0.38, 0.46) }).shift('FL', { ahead: 0.3 * hold(t, 0.66, 0.84, 0.95, 1.45), up: 0.1 * hold(t, 0.66, 0.75, 0.75, 0.84) });
      p.leg('H', { tip: 24 * on });
      p.ears({ back: 34 * Math.max(w, on) });
      p.tail({ up: 26 * on, left: 14 * h1 - 14 * h2 });
      p.blink(0.35 * on);
    } },
    Attack: { label: 'Rip upward', kind: 'fight', length: 0.95, loop: false, marks: { bite: 0.42 }, fn(p, t, _u, a) {
      carried(p, a);
      const w = hold(t, 0, 0.23, 0.27, 0.4), s = keys(t, [[0.27, 0], [0.43, 1], [0.6, 0.45], [0.95, 0]]), on = hold(t, 0.27, 0.42, 0.5, 0.9);
      p.z += -0.12 * w + 0.25 * on;
      p.y += -0.13 * w - 0.03 * s;
      p.up += -7 * w + 8 * s;
      p.spine({ arch: 11 * w - 10 * s, left: 7 * w - 9 * s });
      p.neck({ up: -18 * w + 11 * s, left: 12 * w - 15 * s }).head({ up: -10 * w + 17 * s, left: -8 * s, tilt: 11 * w - 30 * s });
      p.jaw(15 * on);
      p.leg('FL', { ahead: 0.28 * on, up: 0.12 * hold(t, 0.27, 0.35, 0.35, 0.43), flex: 30 * hold(t, 0.27, 0.35, 0.35, 0.43) });
      p.leg('FR', { ahead: 0.18 * on, up: 0.09 * hold(t, 0.31, 0.39, 0.39, 0.46) });
      p.leg('H', { tip: 25 * on });
      p.ears({ back: 34 * Math.max(w, on) });
      p.tail({ up: 22 * on });
    } },
    Scrape: { label: 'Paw the ground', kind: 'fight', length: 2, loop: true, fn(p, t, u, a) {
      carried(p, a);
      // one forefoot rakes the earth back twice; the head swings low over it, and it snorts
      const f = (u * 2) % 1, up = hold(f, 0.02, 0.22, 0.3, 0.46), ahead = keys(f, [[0, -0.2], [0.3, 0.24], [0.45, 0.26], [0.85, -0.22], [1, -0.2]]), rake = hold(f, 0.45, 0.55, 0.75, 0.9);
      p.leg('FL', { ahead, up: 0.17 * up, flex: 60 * up, flat: 1 - up, curl: 45 * up, tip: 24 * rake });
      p.x -= 0.05;
      p.up -= 5;
      p.y -= 0.06 + 0.02 * rake;
      p.z += 0.03 * rake;
      p.spine({ arch: 8, twist: 5 * rake });
      p.neck({ up: -M(a).neck - 18 - 5 * rake, left: 9 * wave(u) }).head({ up: -4 + 7 * wave(u * 2 + 0.1), left: 5 * wave(u), tilt: 9 * wave(u + 0.1) });
      p.jaw(6 + 5 * Math.max(0, wave(u * 2)));
      p.turn('Snout', -9 * Math.max(0, wave(u * 2 + 0.1)), 0, 0);
      p.ears({ back: 24 });
      p.tail({ up: 22, left: 16 * wave(u * 2) });
      p.breathe(u * 4, 1.2);
      p.blink(0.15);
    } },
    Whet: { label: 'Whet its tusks', kind: 'feel', length: 2.4, loop: true, fn(p, t, u, a) {
      carried(p, a);
      // the lower tusks run on the upper ones: the jaw goes fast and a little sideways, foam and all
      const run = hold(t, 0.2, 0.4, 1.2, 1.4) + hold(t, 1.6, 1.75, 2.1, 2.3), c = wave(t * 10);
      p.up += 2;
      p.neck({ up: 7 }).head({ up: 2 + 0.9 * c * run, left: 7 * wave(u), tilt: 5 * wave(u) });
      p.jaw(5 * run + 4 * c * run);
      p.turn('Jaw', 0, 3.4 * wave(t * 5) * run, 0);
      p.turn('Snout', -4 * run + 2 * c * run, 0, 0);
      p.spine({ arch: 5 });
      p.ears({ back: 13 + 5 * run });
      p.tail({ up: 18 + 8 * run, left: 12 * wave(u * 3) });
      p.leg('FR', { ahead: 0.06 });
      p.breathe(u * 3);
      p.blink(blinks(t, 1.45));
    } },
    Kneel: { label: 'Kneel to eat', kind: 'eat', length: 4, loop: true, fn(p, t, u, a) {
      carried(p, a);
      kneeling(p, a, 1);
      const c = wave(t * 2.5);
      p.jaw(7 + 7 * c);
      p.neck({ left: 14 * wave(u) }).head({ left: 6 * wave(u * 2), tilt: 5 * wave(u) });
      p.turn('Snout', 6 * wave(u * 4), 3 * c, 0);
      // now and then a knee is moved up
      p.shift('FL', { ahead: 0.05 * hold(t, 1, 1.3, 2.4, 2.8), up: 0.05 * hold(t, 1, 1.15, 1.15, 1.3) });
      p.ears({ turn: 16 * hold(t, 2, 2.2, 2.7, 3) }, 'R').ears({ back: 6 * hold(t, 0.6, 0.7, 0.8, 1) }, 'L');
      wag(p, t, 9, 1.25);
      p.breathe(u * 2, 0.4);
      p.blink(blinks(t, 0.8, 3));
    } },
    KneelDown: { label: 'Go down on its knees', kind: 'eat', length: 1.1, loop: false, into: 'Kneel', fn: (p, t, _u, a) => { carried(p, a); kneeling(p, a, ramp(t, 0.05, 1)); p.shift('FL', { up: 0.09 * hold(t, 0.05, 0.3, 0.35, 0.6) }).shift('FR', { up: 0.09 * hold(t, 0.35, 0.6, 0.65, 0.95) }); } },
    KneelUp: { label: 'Get up off its knees', kind: 'eat', length: 1, loop: false, into: 'Idle', fn: (p, t, _u, a) => { carried(p, a); kneeling(p, a, 1 - ramp(t, 0.05, 0.9)); p.shift('FR', { up: 0.09 * hold(t, 0.05, 0.3, 0.35, 0.55) }).shift('FL', { up: 0.09 * hold(t, 0.3, 0.55, 0.6, 0.85) }); } },
    FlagTrot: { label: 'Trot off with its tail up', kind: 'tricks', length: 'flag', loop: true, fn(p, _t, u, a) {
      carried(p, a);
      stride(p, a.gaits.flag, u);
      p.neck({ up: 9 }).level(0.7);
      p.head({ up: 5 });
      // straight up like a flag, its tuft whipping behind
      p.tail({ up: 168 - M(a).tail, curl: 12 + 6 * wave(u * 2), wave: 5, at: u * 2, turns: 0.4 });
      p.ears({ back: 5 + 7 * wave(u * 2 + 0.2) });
      p.jaw(4);
    } },
  };
}
/** On its wrists with the rump high, as a warthog grazes, `k` of the way. */
function kneeling(p: import('../pose').APose, a: ClipContext, k: number): void {
  const cannon = (p.skel.j('LeftHand')[1] - p.skel.j('LeftPaw')[1]) / a.L;
  p.up -= 19 * k;
  p.y -= (cannon + 0.02) * k;
  p.z -= 0.05 * k;
  p.leg('F', { lay: k, toe: 180 * k, flat: 1 - k, curl: 30 * k, ahead: (0.06 - cannon) * k });
  p.shift('FL', { ahead: 0.08 * k });
  // (up first: the solver only brings a muzzle down)
  const b = a.body, long = Math.max(0, (b.head * (0.4 + 0.6 * b.muzzle)) / b.legs - 1);
  p.neck({ up: (52 + 90 * long) * k });
  p.muzzle = { k, y: 0.02 + (WAYS.rim(a) * 0.95) / a.L, pitch: -52 + 60 * long };
}
