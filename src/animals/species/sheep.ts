import { Vector3 } from 'three';

import { carried } from '../clips/quadruped';
import { blinks, hold, wave } from '../pose';
import { bleat, CAPRINE, caprine, GOING, corkscrew, curl, dry, globe, gob, headFrame, hooves, horns, keep, legs, mouthful, onHead, overcoat, recall, ringlet, round, skull, strew, sweepBack, Wool } from '../caprines';
import type { Kit } from '../kit';
import { cloud, edge, noise, strokes } from '../paint';
import type { QuadJoints, V3 } from '../skel';
import { registerSpecies, Traits } from '../types';
import { lerp, smoothstep, TAU } from '../../core/math';

/** A ewe's bones under the wool: 62 cm at the withers. */
const JOINTS: QuadJoints = {
  body: [0.5, 0], loin: [0.51, -0.11], hips: [0.505, -0.215], chest: [0.485, 0.105],
  neck: [[0.55, 0.22], [0.625, 0.265], [0.69, 0.3]], head: [0.75, 0.325], jaw: [0.7, 0.36],
  tail: [[0.52, -0.32], [0.5, -0.385], [0.43, -0.415], [0.35, -0.42]],
  fore: { x: 0.078, foot: 0.07, blade: [0.57, 0.15], shoulder: [0.42, 0.23], elbow: [0.335, 0.145], wrist: [0.19, 0.161], ball: [0.045, 0.165] },
  hind: { x: 0.08, foot: 0.078, hip: [0.45, -0.23], knee: [0.335, -0.16], hock: [0.205, -0.295], ball: [0.045, -0.268] },
};
const SLOPE = 40, EYE: V3 = [0.0445, 0.054, 0.09], OPEN = 8;
const headOf = (t: Traits): number => 1.2 * t.body.head * (1 + 0.2 * t.toon);
/** How much wool there is on it: none on what has hair. */
const fleece = (t: Traits): number => (t.options.coat === 'hair' ? 0 : t.body.wool);
const woolOf = (t: Traits): number => 0.064 * fleece(t);

interface Known { wool: Wool; on: (x: number, y: number, z: number) => V3; neck: [Vector3, Vector3]; /** Where the nose is along the face, against a head of the usual length. */ nose: number }

registerSpecies({
  id: 'sheep',
  label: 'Sheep',
  about: 'A cloud of wool on thin legs, from a lamb to a bighorn.',
  group: 'farm',
  plan: 'quadruped',
  scale: 1,
  sliders: {
    wool: { label: 'Wool', min: 0, max: 1.8 },
    curls: { label: 'Size of its curls', min: 0.5, max: 1.6 },
    legs: { label: 'Legs', min: 0.6, max: 1.3 },
    trunk: { label: 'Length', min: 0.75, max: 1.3 },
    bulk: { label: 'Bulk', min: 0.7, max: 1.4 },
    neck: { label: 'Neck', min: 0.6, max: 1.4 },
    head: { label: 'Head', min: 0.75, max: 1.4 },
    nose: { label: 'Roman nose', min: 0, max: 2 },
    ears: { label: 'Ears', min: 0.5, max: 1.6 },
    horns: { label: 'Horns', min: 0.4, max: 1.5 },
    tail: { label: 'Tail', min: 0.3, max: 1.6 },
  },
  options: {
    coat: { label: 'Coat', values: ['curls', 'folds', 'locks', 'hair'] },
    horns: { label: 'Horns', values: ['none', 'curled', 'great', 'corkscrew', 'four'] },
    crown: { label: 'Crown', values: ['woolly', 'bare'] },
  },
  patterns: ['white', 'points', 'pied', 'badger', 'bighorn'],
  colors: { wool: '#efe7d6', shade: '#a08d78', face: '#f0dccb', dark: '#33292a', light: '#f6efe2', legs: '#ead3bf', eyes: '#d9a13c', nose: '#c98f88', earIn: '#e3aca2', mouth: '#6a3237', nostril: '#5b3634', horn: '#c8ae84', hoof: '#4a3f38' },
  breeds: {
    white: { label: 'White sheep', about: 'A white ewe with a pink nose, all curls.' },
    blackface: { label: 'Black-faced sheep', about: 'Big and broad, white wool and a bare black face on black legs.', size: 1.08, body: { wool: 1.05, nose: 1.7, ears: 1.25, bulk: 1.12, legs: 0.98 }, options: { crown: 'bare' }, pattern: 'points', colors: { wool: '#f1e9d8', face: '#2f2829', legs: '#2f2829', dark: '#1d1819', nose: '#4a3d3e', earIn: '#6b4b4a', hoof: '#26211f', shade: '#a4937f' } },
    merino: { label: 'Merino', about: 'Fine wool in deep folds round the neck, down to the eyes, and curled horns.', size: 1.02, body: { wool: 1.1, curls: 0.62, nose: 1.1, bulk: 1.08, horns: 0.95, ears: 0.9 }, options: { coat: 'folds', horns: 'curled' }, colors: { wool: '#e6d6b8', shade: '#9a8260', face: '#eedcc4', legs: '#e6d6b8', horn: '#d2b88a' } },
    ram: { label: 'Great-horned ram', about: 'The master of the flock behind horns that wind once round.', size: 1.18, body: { wool: 0.85, bulk: 1.25, neck: 1.05, nose: 1.5, horns: 1.12, ears: 0.9, legs: 0.98 }, options: { horns: 'great', crown: 'bare' }, pattern: 'badger', colors: { wool: '#d9c9ac', shade: '#8d7657', face: '#e9d8bd', legs: '#5a4638', dark: '#4a382f', nose: '#5a4641', horn: '#b3946a', earIn: '#b98f80' }, manner: { neck: 4 } },
    racka: { label: 'Corkscrew sheep', about: 'A steppe sheep with long hanging ringlets and horns like two screws.', size: 0.98, body: { wool: 0.75, legs: 1.06, bulk: 0.95, neck: 1.1, nose: 0.8, horns: 1.1, tail: 1.2 }, options: { coat: 'locks', horns: 'corkscrew', crown: 'woolly' }, pattern: 'points', colors: { wool: '#cdb084', shade: '#7f6340', face: '#7d5638', legs: '#7d5638', dark: '#4b3222', nose: '#4b3630', earIn: '#b38468', horn: '#a08a68' }, manner: { neck: 6 } },
    fourhorn: { label: 'Four-horned sheep', about: 'Pied, with one pair of horns up and one pair down.', size: 0.94, body: { wool: 0.8, legs: 1.04, bulk: 0.93, nose: 0.7 }, options: { horns: 'four', crown: 'bare' }, pattern: 'pied', colors: { wool: '#f0e8d8', dark: '#3a2f2c', shade: '#94826e', face: '#f0e4d2', legs: '#f0e4d2', horn: '#6e5c4a', nose: '#6a5450' } },
    bighorn: { label: 'Bighorn', about: 'A mountain ram: smooth brown hair, a white rump and horns as heavy as the rest of its bones.', size: 1.35, body: { bulk: 1.36, legs: 0.96, neck: 0.86, nose: 1.1, horns: 1.2, ears: 0.7, tail: 0.45, head: 1.02 }, options: { coat: 'hair', horns: 'great', crown: 'bare' }, pattern: 'bighorn', colors: { wool: '#94714f', face: '#94714f', legs: '#5d4534', dark: '#4b372a', light: '#efe5d2', shade: '#5f4632', horn: '#a58761', nose: '#5b4a44', earIn: '#cbb49a', hoof: '#2d2623' }, manner: { neck: -4, head: 2, tail: -4 } },
    lamb: { label: 'Lamb', about: 'All legs, ears and tail, in tight little curls.', size: 0.52, body: { wool: 0.42, curls: 0.62, legs: 1.28, trunk: 0.8, bulk: 0.86, neck: 0.85, head: 1.36, nose: 0.15, ears: 1.2, tail: 1.5 }, colors: { wool: '#f7f1e6', face: '#f7e6d8', legs: '#f1dccb', eyes: '#8a5a2c', nose: '#d99a95', shade: '#b5a590' }, manner: { neck: 6, tail: 6, wag: 16, wagRate: 2, tempo: 1.25 } },
    shorn: { label: 'Shorn sheep', about: 'Fresh from the shears, half as big as it was and a little cold.', body: { wool: 0, neck: 1.05, bulk: 0.95, ears: 1.1 }, options: { crown: 'bare' }, colors: { wool: '#f3e2d0', shade: '#b69a86' } },
  },
  jawOpen: OPEN,
  gaits: GOING,
  manner: { neck: 0, head: 0, tail: 0, tailRun: 10, wag: 5, wagRate: 0.5, graze: 46 },
  channels: { horn: { kind: 'leather', color: 'horn' }, hoof: { kind: 'leather', color: 'hoof' } },
  clips: {
    ...CAPRINE,
    Call: { label: 'Bleat', kind: 'voice', length: 1.9, loop: false, marks: { call: 0.32 }, fn: (p, t, _u, a) => (carried(p, a), bleat(p, t, a, { long: 1.05, rate: 7, wide: 19, up: 15 })) },
    // held on its rump between somebody's knees it gives up at once, whatever is done to it
    Shear: { label: 'Sit to be shorn', kind: 'tricks', length: 4, loop: true, fn: (p, t, u, a) => {
      carried(p, a);
      const stroke = hold(t % 1, 0.1, 0.55, 0.6, 0.95), sway = wave(u);
      p.up += 74;
      p.lie = 1;
      p.sink = 0.045;
      p.hips(-16);
      p.roll += 7 * sway;
      p.spine({ arch: 26 + 3 * stroke, left: 6 * sway });
      p.leg('HL', { free: 1, joints: [66, -8, 12, -10], splay: 24 + 2 * stroke }).leg('HR', { free: 1, joints: [58, 4, 4, 0], splay: 20 - 2 * stroke });
      p.leg('FL', { free: 1, joints: [-6 + 4 * stroke, 30, -58, -24], splay: 10 }).leg('FR', { free: 1, joints: [4, 22 + 5 * stroke, -70, -30], splay: 6 });
      p.neck({ up: -34, left: 22 + 5 * sway, tilt: 6 }).head({ up: -10 - 3 * stroke, left: 8, tilt: 16 + 3 * sway });
      p.ears({ out: 16, back: 6 }).ears({ turn: 14 * hold(t, 1.8, 1.9, 2.2, 2.5) }, 'L');
      p.jaw(3 + 3 * Math.max(0, wave(t * 1.5)) * hold(t, 0.4, 0.6, 1.8, 2.2));
      p.blink(Math.max(0.4, blinks(t, 1.1, 2.9, 3.2)));
      p.look(10 * sway, 6);
      p.breathe(u * 2, 1.2);
    } },
  },
  fur: null,

  skeleton(t) {
    const b = t.body, e = b.ears, fat = woolOf(t), J = { ...JOINTS, tail: JOINTS.tail.map(([y, z], i) => [y + (i ? 0 : fat * 0.4), z - fat * (i ? 1.3 : 0.9)] as [number, number]) };
    return caprine(J, { legs: b.legs, trunk: b.trunk, neck: b.neck, tail: b.tail, head: headOf(t), wide: 0.75 + 0.25 * b.bulk, slope: SLOPE, jaw: [0, 0.002, 0.062], eye: EYE, ear: [[0.047, 0.045, 0.026], [0.047 + 0.05 * e, 0.045 + 0.006 * e, 0.026 - 0.004 * e], [0.047 + 0.105 * e, 0.045 - 0.012 * e, 0.026 + 0.004 * e]] });
  },

  flesh(k) {
    const f = k.flesh, t = k.traits, w = k.b('bulk'), hs = headOf(t), h = headFrame(k.j('Head'), hs, SLOPE), on = onHead(k.j('Head'), hs, SLOPE), wl = fleece(t), coat = k.opt('coat'), fat = woolOf(t), hair = coat === 'hair', bare = 1 - smoothstep(0.1, 0.5, wl), grown = wl > 0.15 && !hair;
    f.cell = 0.012;
    const [, by, bz] = k.j('Body'), [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest'), [, sy, sz] = k.j('LeftUpperArm'), [, ey] = k.j('LeftForearm');
    const O = (a: number, b: number, c: number, v = 1): [number, number, number] => [a * w + fat * v, b + fat * v * 0.9, c + fat * v];
    const trunk: { p: V3; r: [number, number, number] }[] = [
      { p: [0, hy - 0.055, hz - 0.085], r: O(0.055, 0.06, 0.06, 1.05) },
      { p: [0, hy - 0.045, hz - 0.01], r: O(0.1, 0.09, 0.105) },
      { p: [0, by - 0.042, bz - 0.085], r: O(0.112, 0.09, 0.112 + 0.012 * w, 1.1) },
      { p: [0, by - 0.045, bz + 0.03], r: O(0.12, 0.096, 0.12 + 0.005 * w, 1.1) },
      { p: [0, cy - 0.035, cz + 0.05], r: O(0.105, 0.1, 0.122) },
      { p: [0, sy + 0.04, sz - 0.02], r: O(0.075, 0.095, 0.1, 0.9) },
    ];
    f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.05, keys: trunk, straight: grown });
    const n = [1, 2, 3].map((i) => k.j(`Neck${i}`)), thick = hair ? 1.3 * w : 1, neck: { p: V3; r: [number, number, number] }[] = [
      { p: [0, n[0][1] - 0.055, n[0][2] - 0.055], r: O(0.065, 0.08, 0.09, 0.9) },
      { p: [0, n[1][1] - 0.02, n[1][2] - 0.012], r: O(0.052 * thick, 0.066 * thick, 0.075 * thick, 0.8) },
      { p: [0, n[2][1], n[2][2]], r: O(0.045 * thick, 0.054 * thick, 0.056 * thick, 0.62) },
      { p: h(0, 0.006, 0.008), r: [0.043 * hs + fat * 0.3, 0.045 * hs + fat * 0.3, 0.05 * hs + fat * 0.3] },
    ];
    f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'], k: 0.045, keys: neck, straight: grown });
    const reach = skull(k, h, hs, { long: hair ? 0.9 : 0.96 - 0.24 * Math.max(0, 1 - k.b('nose')), roman: k.b('nose'), slope: SLOPE, open: OPEN, wide: 1 });
    // (without wool the shoulder blades and what lies between them show, and the neck goes over into them)
    if (hair || bare > 0) f.ball({ part: 'trunk', bone: 'Chest', at: [0, n[0][1] - 0.028, n[0][2] - 0.075], r: [0.045 * w, 0.052, 0.12], k: 0.07, turn: [-20, 0, 0] });
    legs(k, { w, thin: 0.78 + 0.22 * w, wool: fat * 0.9 });
    dry(k, w, bare);
    const tail = k.skel.roles.tail, end = k.j(tail[tail.length - 1]);
    f.limb('tail', 0.03, () => f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.02, straight: grown, keys: [
      { p: [0, hy + fat * 0.3, hz - 0.075], r: 0.03 + fat * 0.3 },
      ...tail.map((b, i) => ({ p: k.j(b), r: 0.022 + fat * 0.28 - 0.002 * i })),
      { p: [0, end[1] - 0.075 * k.b('tail'), end[2] - 0.004], r: 0.013 + fat * 0.22 },
    ] }));

    // the crown of wool between the ears
    const crown = k.opt('crown') === 'woolly' && wl > 0.15, cap: { c: V3; r: V3 } = { c: h(0, 0.06, 0.034), r: [0.044 * hs, (0.024 + 0.014 * wl) * hs, 0.044 * hs] };
    if (crown) f.ball({ part: 'crown', bone: 'Head', at: cap.c, r: cap.r, k: 0.02 * hs, turn: [SLOPE, 0, 0] });

    // the wool itself: curls that stand out of the skin like cushions
    const G = k.b('curls') * (0.064 + 0.014 * wl), A = coat === 'locks' ? 0.45 : 1, P = (y: number, z: number, x: number, r: number): { p: V3; r: V3 } => ({ p: [x, y, z], r: [r, r, r] });
    const seeds = !grown ? [] : [
      ...round(trunk, G * 0.5), ...round(neck, G * 0.42, false), ...(crown ? globe(cap.c, cap.r, G * 0.3) : []),
      ...[1, -1].flatMap((s) => { const [a, b, c, d] = ['UpperArm', 'Forearm', 'Thigh', 'Shin'].map((j) => k.j('Left' + j)); return [...round([P(a[1], a[2], a[0] * s, 0.055 + fat * 0.5), P(b[1] - 0.03, b[2], b[0] * s, 0.045 + fat * 0.5)], G * 0.5), ...round([P(c[1], c[2] - 0.02, c[0] * s, 0.07 + fat * 0.5), P(d[1] - 0.03, d[2] - 0.03, d[0] * s, 0.045 + fat * 0.5)], G * 0.5)]; }),
      ...round([...tail.map((b) => P(k.j(b)[1], k.j(b)[2], 0, 0.03)), P(end[1] - 0.07 * k.b('tail'), end[2], 0, 0.02)], G * 0.4),
    ];
    const kneeY = k.j('LeftShin')[1], hockY = k.j('LeftFoot')[1], a = new Vector3(0, n[0][1] - 0.06, n[0][2] - 0.02), b = new Vector3(...h(0, -0.02, 0)), way = b.clone().sub(a), long = way.length();
    way.normalize();
    // (a merino's skin is too big for it: it hangs in aprons round the neck and over the breast, and in a few over the rump)
    const folds = coat === 'folds' ? (x: number, y: number, z: number, flat: boolean): number => {
      const s = (y - a.y) * way.y + (z - a.z) * way.z, off = -(y - a.y) * way.z + (z - a.z) * way.y, front = smoothstep(-0.06, 0.06, off), u = s < -0.1 ? 0 : (s + 0.55 * Math.abs(x) * front) / 0.052 + 0.6 * noise(x, y, z, 0.09, 5);
      const m = smoothstep(-0.1, -0.03, s) * (1 - smoothstep(long - 0.03, long + 0.02, s));
      if (m > 0) { const q = on(x, y, z), face = smoothstep(-0.01, 0.03, q[2]) * smoothstep(-0.095, -0.06, q[1]); if (face >= 1) return 0; return (1 - face) * (0.01 + 0.024 * front) * m * (flat ? 0.9 : Math.pow(0.5 + 0.5 * Math.cos(u * TAU), 0.75)) * Math.min(1, wl); }
      // (over the rump they hang round the tail)
      const r = z < hz + 0.02 ? smoothstep(kneeY - 0.02, kneeY + 0.08, y) * smoothstep(hz + 0.02, hz - 0.05, z) : 0;
      return r > 0 ? 0.014 * r * (flat ? 0.9 : Math.pow(0.5 + 0.5 * Math.cos((Math.hypot(x * 1.2, y - hy - 0.02) / 0.062 + 0.5 * noise(x, y, z, 0.09, 8)) * TAU), 0.9)) * Math.min(1, wl) : 0;
    } : () => 0;
    const wool = new Wool(f, seeds, (p) => {
      const [x, y, z] = on(p.x, p.y, p.z);
      // (none on the face, nor on the dry part of the legs)
      const front = y > 0.045 ? (crown ? 0.078 - 0.5 * Math.abs(x) : 0.012) : y > -0.02 ? 0.022 : -0.004;
      if (z > front && y > -0.16 && p.y > n[1][1] - 0.04) return null;
      if (Math.abs(x) > 0.036 && y > 0.024 && y < 0.07 && z > 0.0 && z < 0.05 && p.y > n[2][1]) return null;
      if (p.y < (p.z > bz ? ey - 0.03 : lerp(kneeY, hockY, 0.3)) && Math.abs(p.x) > 0.03 && p.z > hz - 0.12) return null;
      const small = z > -0.03 && p.y > n[2][1] ? 0.52 : p.y > n[2][1] - 0.02 ? 0.75 : p.y < by - 0.14 ? 0.8 : 1;
      return { gap: G * small, high: Math.min(0.46 * G, 0.014 + 0.03 * wl) * A * (0.35 + 0.65 * small) };
    }, folds);
    if (grown) f.relief(wool.height, wool.most + 0.008 + (coat === 'folds' ? 0.03 : 0));
    keep<Known>(t, { wool, on, neck: [a, b], nose: reach(0.232) - 0.232 });
  },

  paint(p, c, t) {
    const m = recall<Known>(t), pat = t.pattern, wl = fleece(t), hair = t.options.coat === 'hair', leg = p.part === 'foreleg' || p.part === 'hindleg' || p.part === 'hoofskin', face = p.part === 'head' || p.part === 'muzzle', q = m?.on(p.x, p.y, p.z), curl = m && p.on !== 'lid' && p.on !== 'ear' && p.on !== 'earIn' ? m.wool.on(p) : null;
    if (q && m && gob(p, c, Math.abs(q[0]), q[1], q[2] - m.nose, SLOPE)) return;
    // the colour of the wool where a curl has its middle, so that each is of one
    const at = curl ? curl.q.c : null, wx = at?.x ?? p.x, wy = at?.y ?? p.y, wz = at?.z ?? p.z, pied = pat === 'pied' ? edge(cloud(wx, wy, wz, 0.21, t.seed), 0.545, at ? 0.001 : 0.02) : 0;
    if (curl || (!face && !leg)) {
      p.set(c.wool).mix(c.dark, pied);
      if (pat === 'badger') p.mix(c.dark, 0.8 * edge(-wy, -0.36, at ? 0.001 : 0.03));
    }
    if (curl && p.on === '') {
      // each curl is drawn: a spiral from its middle out, and a line where it lies on the next
      const { id } = curl.q, hand = id > 0.5 ? 1 : -1, small = curl.q.r < 0.05, u = (curl.a * hand) / TAU + id * 5 + curl.r * (small ? 1.5 : 1.9), off = Math.abs(u - Math.round(u)), wide = (small ? 0.15 : 0.13) * (1 - 0.5 * curl.r), ink = pied > 0.5 ? c.light : c.shade;
      if (curl.r < 0.78) p.mix(ink, (pied > 0.5 ? 0.4 : 0.85) * (1 - edge(off, wide, 0.07)) * edge(curl.r, 0.1, 0.06) * (0.4 + 0.6 * edge(noise(p.x, p.y, p.z, 0.05, 3), 0.42, 0.2)));
      p.mix(c.shade, 0.5 * (1 - edge(curl.gap, 0.07, 0.06)));
      return;
    }
    if (leg && !curl) p.set(c.legs);
    if (face) p.set(c.face);
    if (hair) {
      // a mountain sheep: brown, a white rump with a sharp edge, white down the back of the legs and on the nose
      p.set(c.wool);
      if (pat === 'bighorn') {
        if (p.part === 'trunk') p.mix(c.dark, 0.5 * edge(p.round, 60, 30)).mix(c.dark, 0.55 * p.under(-18, 20)).mix(c.light, p.under(-62, 10) * (1 - edge(p.s, 0.6, 0.05)));
        if (leg) p.mix(c.legs, edge(p.s, 0.3, 0.2)).mix(c.light, edge(-p.nz, 0.62, 0.16) * edge(p.s, 0.16, 0.1));
        if (p.part === 'trunk' || p.part === 'hindleg' || p.part === 'tail') { const e = p.z + 0.45 * Math.max(0, Math.abs(p.y - (m ? m.neck[0].y - 0.04 : 0.45)) - 0.03) + 0.02 * (noise(p.x, p.y, p.z, 0.04, 2) - 0.5); if (p.part !== 'tail') p.mix(c.light, 1 - edge(e, -0.255 * t.body.trunk, 0.02)); else p.mix(c.dark, 0.8); }
        if (q && face) p.mix(c.light, edge(q[2], 0.185, 0.02) * (1 - edge(q[1], 0.03, 0.02) * (1 - edge(q[2], 0.21, 0.02))));
      }
    } else if (!curl && !face && !leg && wl <= 0.15) {
      // the tracks of the shears, side by side down the body
      const lane = (p.round + 9 * noise(p.x, p.y, p.z, 0.12, 4)) / 15, v = Math.abs(lane - Math.round(lane));
      p.mix(c.shade, 0.55 * (1 - edge(v, 0.055, 0.06)) * edge(noise(p.x, p.y, p.z, 0.07, 9), 0.36, 0.12)).tone(Math.round(lane) % 2 ? 0.965 : 1.015);
    }
    if (p.on === 'ear' || p.on === 'lid') p.set(c.face);
    if (p.on === 'earIn') p.set(c.earIn);
    if (pat === 'pied' && (face || leg)) p.mix(c.dark, face && q ? edge(cloud(p.x, p.y, p.z, 0.12, t.seed), 0.5, 0.02) * edge(q[2], 0.05, 0.02) * (1 - edge(q[2], 0.17, 0.01)) * edge(Math.abs(q[0]), 0.018, 0.006) : pied);
    if (q && face) {
      const [x, y, zz] = q, ax = Math.abs(x), z = zz - m!.nose * smoothstep(0.09, 0.2, zz);
      if (pat === 'badger') p.mix(c.dark, edge(ax + 0.12 * (z - 0.09), 0.0205, 0.006) * edge(y, 0.004, 0.01) * edge(z, 0.05, 0.03) * (1 - edge(z, 0.2, 0.02))).mix(c.dark, 0.9 * (1 - edge(y, -0.012, 0.012)));
      // the bare skin of the nose, the line from it to the mouth, and the corner of the lips
      const nose = edge(z + 0.45 * Math.max(0, y) - 0.9 * Math.max(0, ax - 0.012), 0.232, 0.008) * edge(y, -0.012, 0.006);
      p.mix(c.nose, 0.75 * nose);
      if (z > 0.22) p.mix(c.dark, 0.8 * (1 - edge(ax, 0.0028, 0.002)) * (1 - edge(y, 0.012, 0.006)) * nose);
      const lip = -0.009 + 0.55 * Math.max(0, 0.162 - z);
      p.mix(c.dark, 0.8 * (1 - edge(Math.abs(y - lip), 0.0022, 0.0016)) * edge(z, 0.132, 0.008) * (1 - edge(z, 0.166, 0.004)));
    }
    if (p.on === '' || p.on === 'ear') p.tone(1 - (hair ? 0.34 : 0.26) * strokes(p, hair ? 0.05 : 0.035, 0.011, hair ? 0.34 : 0.28, 1));
  },

  under: { body: { wool: 0 }, options: { crown: 'bare' } },
  parts(k) {
    const t = k.traits, hs = headOf(t), h = headFrame(k.j('Head'), hs, SLOPE), e = k.b('ears'), wl = fleece(t), m = recall<Known>(t);
    k.eye({ at: h(...EYE), r: 0.0195 * hs, dir: [0.86, 0.02, 0.5], iris: 0.78, pupil: 0.62, shape: 'bar', lid: 14, slant: -8 });
    k.ear({ line: [h(0.04, 0.045, 0.026), h(0.047 + 0.05 * e, 0.045 + 0.006 * e, 0.026 - 0.004 * e), h(0.047 + 0.105 * e, 0.045 - 0.012 * e, 0.026 + 0.004 * e)], face: [0.15, -0.25, 1], wide: (v) => 0.026 * hs * Math.sqrt(e) * Math.pow(Math.sin(Math.PI * Math.pow(0.12 + 0.88 * v, 0.85)), 0.7) + 0.0004, cup: 0.6 });
    mouthful(k, h, hs, (v) => v + (m?.nose ?? 0) * smoothstep(0.09, 0.2, v));
    hooves(k, 0.78 + 0.22 * k.b('bulk'));
    horning(k, h, hs);
    if (k.opt('coat') === 'locks' && wl > 0.15) {
      const belly = k.j('LeftForearm')[1] - 0.02;
      strew(k, 0.042, (q) => (m?.wool.on(q as never) && q.n.y < 0.93 && q.y > belly ? 0.95 : 0), (p, n, id) => ringlet(k, p.clone().addScaledVector(n, -0.004), n.clone().multiplyScalar(0.55).add(new Vector3(0, -0.75, -0.12)), { len: (0.1 + 0.07 * id) * (0.5 + 0.5 * wl) * (p.y > k.j('Neck3')[1] ? 0.45 : 1), r: 0.0125, wind: 0.008, turns: 2.2 + id, droop: 0.5, phase: id * 6, tip: 0.8 }));
    }
    const [t1, t2] = k.skel.roles.tail.slice(-2).map((b) => new Vector3(...k.j(b)));
    k.anchor('tail', { bone: k.skel.roles.tail[k.skel.roles.tail.length - 2], at: t1.clone().lerp(t2, 0.45), ahead: t2.clone().sub(t1), up: [0, 0.01, -1] });
    // (what is worn lies on the wool)
    if (m) m.wool.press();
    if (k.opt('coat') === 'locks' && wl > 0.15) overcoat(k, 0.016 + 0.01 * wl);
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] && y > k.j('Head')[1] - 0.2 ? 1.8 : 1),
});

function horning(k: Kit, h: (x: number, y: number, z: number) => V3, hs: number): void {
  const kind = k.opt('horns'), s = k.b('horns') * hs;
  if (kind === 'curled') horns(k, { line: curl(h(0.026, 0.056, 0.03), { big: 0.066 * s, end: 0.4, turns: 1.1, out: 0.08 * s, lean: 24 }), r: [0.021 * s, 0.027 * s], tip: 0.2, hold: 1.4, rings: 18, deep: 0.24, keel: 0.25, front: [0, 1, 0.3] });
  if (kind === 'great') horns(k, { line: curl(h(0.027, 0.054, 0.03), { big: 0.092 * s, end: 0.5, turns: 1.12, out: 0.12 * s, lean: 24 }), r: [0.031 * s, 0.039 * s], tip: 0.2, hold: 1.6, rings: 22, deep: 0.22, keel: 0.25, front: [0, 1, 0.3] });
  if (kind === 'corkscrew') horns(k, { line: corkscrew(h(0.024, 0.055, 0.03), [0.72, 1, -0.3], { len: 0.27 * s, wind: 0.014 * s, turns: 3 }), r: [0.02 * s, 0.024 * s], tip: 0.16, hold: 1.1, keel: 0.6, screw: 3, rings: 0, steps: 54, front: [1, 0, 0.4] });
  if (kind === 'four') {
    horns(k, { line: curl(h(0.036, 0.05, 0.02), { big: 0.064 * s, end: 0.6, turns: 0.85, out: 0.075 * s, lean: 30 }), r: [0.016 * s, 0.021 * s], tip: 0.2, hold: 1.4, rings: 10, deep: 0.2, front: [0, 1, 0.3] });
    horns(k, { line: sweepBack(h(0.018, 0.06, 0.045), { len: 0.24 * s, up: 78, bend: 38, out: 0.055 * s }), r: [0.018 * s, 0.022 * s], tip: 0.14, hold: 1.3, rings: 14, deep: 0.2, front: [0, 0, 1] });
  }
}
