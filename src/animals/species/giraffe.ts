import { Matrix4, Vector3 } from 'three';
import { hash, lerp, smoothstep } from '../../core/math';
import type { Kit } from '../kit';
import { addGrid, sweep } from '../../core/builder';
import { box, lathe } from '../../core/prims';
import { along, bedded, bodyOf, carry, chew, couch, follow, HeadFrame, hornAt, keep, lap, legs, longClips, LOOKS, longneck, measure, Net, rear, recall, stoop, strewn, tongue, Ways } from '../longnecks';
import { blinks, hold, keys, ramp, wave } from '../pose';
import { carried, lean, wag } from '../clips/quadruped';
import { cloud, edge, noise, RGB, Spot, stripes } from '../paint';
import type { QuadJoints, V3 } from '../skel';
import { AnimalClip, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

/** A giraffe's bones as it stands, in units of 2.75 m: 1.06 at the withers, and the head as high again as the back is long and more. */
const JOINTS: QuadJoints = {
  body: [0.845, -0.04], loin: [0.82, -0.155], hips: [0.795, -0.26], chest: [0.87, 0.1],
  neck: [[0.905, 0.195], [1.0, 0.283], [1.11, 0.345], [1.225, 0.388], [1.34, 0.42], [1.452, 0.448], [1.558, 0.478]], head: [1.645, 0.51], jaw: [1.62, 0.54],
  tail: [[0.828, -0.37], [0.772, -0.41], [0.68, -0.428], [0.585, -0.433], [0.49, -0.433], [0.4, -0.429]],
  fore: { x: 0.082, foot: 0.068, blade: [0.95, 0.15], shoulder: [0.745, 0.23], elbow: [0.65, 0.15], wrist: [0.365, 0.16], ball: [0.08, 0.152] },
  hind: { x: 0.078, foot: 0.068, hip: [0.765, -0.275], knee: [0.62, -0.19], hock: [0.36, -0.342], ball: [0.08, -0.322] },
};
const SLOPE = 34, OPEN = 8, EYE: V3 = [0.0455, 0.034, 0.088];
const headOf = (t: Traits): number => 1.34 * t.body.head * (1 + 0.16 * t.toon);
/** What lies ahead of the eyes goes with the length of the muzzle. */
const far = (z: number, m: number): number => (z < 0.1 ? z : 0.1 + (z - 0.1) * m);
/** The ear out to the side under the horns, in the head's own measures. */
const earLine = (t: Traits): V3[] => { const e = t.body.ears; return [[0.042, 0.04, 0.012], [0.042 + 0.055 * e, 0.052, -0.004], [0.042 + 0.128 * e, 0.052, -0.004]]; };

/** Its forelegs spread, its neck like a pump handle. */
const WAYS: Ways = { graze: { pitch: -34, bow: 15, curve: 16, apart: 0.14 }, nod: [7, 6, 16, 24], side: 5, aside: 1 };

/** For the best lookout there is. */
const NEST: WearDef = {
  id: 'giraffe-crowsnest', label: 'Crow\'s nest', about: 'A lookout\'s barrel on top of its head, with a flag and a spyglass.', slot: 'head',
  channels: { plank: LOOKS.wood('#a9713f'), plank2: LOOKS.wood('#8f5c32'), hoop: LOOKS.metal('#5e626b'), rope: LOOKS.braid('#d8bf86'), strap: LOOKS.leather('#5a3524'), flag: LOOKS.cloth('#b92f35'), mark: LOOKS.cloth('#f3e7c9'), brass: LOOKS.metal('#d2a544'), glass: { kind: 'plastic', color: '#bfe3ea' } },
  build(k) {
    const { h, hs, slope } = bodyOf(k.skel), s = k.on('Head'), broad = k.opt('horns') === 'broad', r0 = (broad ? 0.034 : 0.05) * hs, r1 = (broad ? 0.043 : 0.064) * hs, H = (broad ? 0.062 : 0.056) * hs, top = k.flesh.hit(h(0, 0.01, 0.0), [0, 1, 0], 0.5)!, c = top.clone().add(new Vector3(0, 0.002 * hs, 0.004 * hs)), on = (a: number, r: number, y: number) => c.clone().add(new Vector3(Math.sin(a) * r, y, Math.cos(a) * r)), N = 16, ring = (r: number, y: number, n = 28) => Array.from({ length: n }, (_, i) => on((i / n) * 6.2832, r, y));
    // a floor, staves set round it one by one, no two of a height, and two hoops
    lathe(k.sink('plank2'), [[0.001, -0.006 * hs], [r0 * 1.02, -0.006 * hs], [r0 * 1.02, 0.003 * hs], [0.001, 0.003 * hs]], new Matrix4().setPosition(c), s, { cols: 22 });
    for (let i = 0; i < N; i++) {
      const a = (i / N) * 6.2832, y = new Vector3(Math.sin(a) * (r1 - r0), H, Math.cos(a) * (r1 - r0)).normalize(), x = new Vector3(Math.cos(a), 0, -Math.sin(a)), z = new Vector3().crossVectors(x, y), tall = H * (1 + 0.07 * (hash(i * 2.3) - 0.5));
      box(k.sink(i % 3 ? 'plank' : 'plank2'), new Matrix4().makeBasis(x, y, z).setPosition(on(a, (r0 + r1) / 2, tall / 2)), [((r0 + r1) / 2) * (6.2832 / N) * 0.93, tall, 0.0052 * hs], s);
    }
    for (const [f, w] of [[0.2, 0.0055], [0.76, 0.0055]]) { const r = lerp(r0, r1, f) + 0.0038 * hs; sweep(k.sink('hoop'), ring(r, H * f), () => [w * hs, 0.0016 * hs], s, { closed: true, cols: 8 }); for (let i = 0; i < 4; i++) k.bead('hoop', on(i * 1.5708 + 0.4, r + 0.0014 * hs, H * f), 0.0028 * hs, s, { rows: 4, cols: 6 }); }
    // rope round the rim, with a coil hung over it
    for (const y of [0, 0.0062]) sweep(k.sink('rope'), ring(r1 + 0.001 * hs, H + y * hs), 0.0036 * hs, s, { closed: true, cols: 6 });
    for (let i = 0; i < 3; i++) sweep(k.sink('rope'), Array.from({ length: 16 }, (_, j) => { const a = (j / 16) * 6.2832; return on(1.5 + 0.13 * i + Math.cos(a) * 0.3, r1 * (1 - 0.1 * (1 - Math.sin(a))) + (0.0075 + 0.002 * i) * hs, H * (0.62 + 0.42 * Math.sin(a)) ); }), 0.0029 * hs, s, { closed: true, cols: 5 });
    // the flag at the stern, blowing back
    const foot = on(3.5, r1 * 0.98, H * 0.3), tip = foot.clone().add(new Vector3(0, 0.15 * hs, -0.012 * hs)), fly = (u: number, w: number) => tip.clone().add(new Vector3(Math.sin(u * 5.5) * 0.009 * hs * (0.3 + u), (-0.018 + w * 0.0185 * (1 - 0.9 * u) - 0.008 * u) * hs, -0.003 * hs - u * 0.095 * hs));
    k.cord('plank2', [foot, foot.clone().lerp(tip, 0.5), tip], 0.0032 * hs, s, { cols: 7 });
    k.bead('brass', tip, 0.0062 * hs, s, { rows: 6, cols: 9 });
    for (const g of [1, -1]) { const R = 5, C = 13, P = new Float32Array(R * C * 3), Q = new Float32Array(P.length); for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) { const p = fly(j / (C - 1), (i / (R - 1)) * 2 - 1); P.set([p.x + g * 0.0008 * hs, p.y, p.z], (i * C + j) * 3); Q.set([g, 0, 0], (i * C + j) * 3); } addGrid(k.sink('flag'), R, C, P, () => s, { hint: Q }); const p = fly(0.24, 0); k.bead('mark', [p.x + g * 0.0012 * hs, p.y, p.z], [0.0012 * hs, 0.0085 * hs, 0.0085 * hs], s, { rows: 5, cols: 10 }); }
    // the spyglass on its fork
    const q = on(0.35, r1, H + 0.012 * hs), d = new Vector3(0.22, 0.1, 1).normalize(), up = new Vector3(0, 1, 0).addScaledVector(d, -d.y).normalize(), m = new Matrix4().makeBasis(new Vector3().crossVectors(d, up), d, new Vector3().crossVectors(new Vector3().crossVectors(d, up), d)).setPosition(q.clone().add(new Vector3(0, 0.01 * hs, 0)));
    k.cord('hoop', [q.clone().add(new Vector3(0, -0.02 * hs, 0)), q.clone().add(new Vector3(0, 0.008 * hs, 0))], 0.0028 * hs, s, { cols: 6 });
    lathe(k.sink('brass'), ([[0.001, -0.04], [0.0068, -0.04], [0.0072, -0.036], [0.0055, -0.034], [0.0055, -0.012], [0.0078, -0.011], [0.0078, 0.012], [0.01, 0.013], [0.01, 0.036], [0.0118, 0.037], [0.0118, 0.044], [0.0095, 0.044]] as [number, number][]).map(([a, b]) => [a * hs, b * hs] as [number, number]), m, s, { cols: 14 });
    lathe(k.sink('glass'), [[0.0098 * hs, 0.042 * hs], [0.001, 0.0435 * hs]], m, s, { cols: 14 });
    // and what holds it all on: a strap under the chin and two stays
    const n = [0, -Math.sin((slope * Math.PI) / 180), Math.cos((slope * Math.PI) / 180)] as V3, strap = k.strap('strap', h(0, -0.005, 0.066), n, { wide: 0.011 * hs, thick: 0.004 * hs, off: 0.002, limbs: true, arc: [48, 312], cols: 30, skin: () => s });
    buckle(k, 'brass', strap[Math.round(strap.length * 0.2)], 0.013 * hs, new Vector3(0, 1, -0.4), s);
    for (const e of [strap[0], strap[strap.length - 1]]) k.cord('strap', [e.p, e.p.clone().lerp(on(Math.sign(e.p.x) * 1.1, r0, 0), 0.6).add(new Vector3(Math.sign(e.p.x) * 0.004, 0.002, 0)), on(Math.sign(e.p.x) * 1.1, r0 + 0.002 * hs, 0.004 * hs)], [0.002 * hs, 0.0052 * hs], s, { cols: 6, up: new Vector3(1, 0, 0) });
  },
};

registerSpecies({
  id: 'giraffe',
  label: 'Giraffe',
  about: 'The tallest of them, its short-necked cousin from the forest and one with antlers of bone from long ago.',
  group: 'savanna',
  plan: 'quadruped',
  scale: 2.75,
  sliders: {
    neck: { label: 'Neck', min: 0.35, max: 1.25 },
    legs: { label: 'Legs', min: 0.6, max: 1.2 },
    knees: { label: 'Knees', min: 0.3, max: 2 },
    trunk: { label: 'Length', min: 0.8, max: 1.35 },
    bulk: { label: 'Bulk', min: 0.7, max: 1.5 },
    head: { label: 'Head', min: 0.75, max: 1.5 },
    muzzle: { label: 'Muzzle', min: 0.7, max: 1.35 },
    horns: { label: 'Horns', min: 0.3, max: 1.6 },
    ears: { label: 'Ears', min: 0.6, max: 1.6 },
    mane: { label: 'Mane', min: 0, max: 1.8 },
    tail: { label: 'Tail', min: 0.6, max: 1.3 },
    patches: { label: 'Size of the patches', min: 0.55, max: 1.6 },
  },
  options: { horns: { label: 'Horns', values: ['tufted', 'bald', 'broad', 'none'] } },
  patterns: ['net', 'jagged', 'star', 'pale', 'okapi', 'plain'],
  colors: { coat: '#a9602c', dark: '#6f3718', net: '#f4e6c4', light: '#f2e4c4', muzzle: '#cfa878', eyes: '#4a2a18', nose: '#5d4238', earIn: '#e8c9a6', mane: '#7d4522', tuft: '#2a1c16', horn: '#8a5a34', hoof: '#4c4038', mouth: '#55303a', tongue: '#5a4258' },
  breeds: {
    reticulated: { label: 'Reticulated', about: 'Red-brown fields with clean pale lines between them, like a dry lake bed.' },
    masai: { label: 'Masai', about: 'A dark bull with patches torn like vine leaves, bare knobs for horns and a third one on his brow.', size: 1.06, body: { neck: 1.06, bulk: 1.12, horns: 1.1, head: 1.03, mane: 0.85, patches: 0.95 }, options: { horns: 'bald' }, pattern: 'jagged', colors: { coat: '#7d4526', dark: '#472514', net: '#e3c48e', light: '#ecd6a8', muzzle: '#b98d62', mane: '#5b3018', horn: '#6f4529' } },
    savanna: { label: 'Savanna', about: 'Stars and splinters of tan on cream, and white stockings she never dirties.', body: { legs: 1.07, bulk: 0.93, muzzle: 1.06 }, pattern: 'star', colors: { coat: '#c07a3a', dark: '#8a4f22', net: '#f3e2b8', light: '#fbf2dc', muzzle: '#d9b385', mane: '#a0632f' } },
    desert: { label: 'Desert', about: 'Bleached by the sun: broad pale fields with washed-out edges.', size: 0.97, body: { bulk: 0.9, ears: 1.12, patches: 1.25, knees: 1.25 }, pattern: 'pale', colors: { coat: '#d2a066', dark: '#ae7a44', net: '#f1dfba', light: '#f7ecd2', muzzle: '#dcbb8d', mane: '#b98550' } },
    calf: { label: 'Calf', about: 'Two metres tall on its first day, most of it knees, with its horn tufts still floppy.', size: 0.5, body: { neck: 0.74, legs: 1.12, knees: 1.5, trunk: 0.86, bulk: 0.86, head: 1.42, muzzle: 0.76, ears: 1.22, horns: 0.62, mane: 1.3, tail: 0.8, patches: 0.92 }, pattern: 'net', colors: { coat: '#c4793c', dark: '#96552a', net: '#f8ecd0', muzzle: '#e3c096', mane: '#8e5226' }, manner: { tempo: 1.35 } },
    white: { label: 'White', about: 'As pale as milk from its horns to its hooves: one in many thousands.', pattern: 'pale', body: { neck: 1.02 }, colors: { coat: '#e9dcc4', dark: '#dccbab', net: '#fbf7ec', light: '#fdfaf2', muzzle: '#ecdcc6', nose: '#b58d82', mane: '#e6d3b2', tuft: '#cdb591', horn: '#e6d8bf', hoof: '#a5937c', earIn: '#f3d9cb', eyes: '#3a2a22' } },
    okapi: { label: 'Okapi', about: 'Its shy cousin from the rain forest: velvet brown, with a zebra\'s legs and a tongue that washes its own ears.', size: 0.62, body: { neck: 0.5, legs: 0.9, knees: 0.6, trunk: 1.18, bulk: 1.12, head: 1.24, muzzle: 0.98, ears: 1.22, horns: 0.42, mane: 0.25, tail: 0.75 }, options: { horns: 'bald' }, pattern: 'okapi', colors: { coat: '#4c2a24', dark: '#291619', net: '#f3e9d8', light: '#d9c8b4', muzzle: '#4a3530', nose: '#2f2422', mane: '#331a16', tuft: '#241614', horn: '#6d5040', earIn: '#8d6a5c', hoof: '#2f2624', tongue: '#4d4a66' }, manner: { neck: -6, head: 4 } },
    ancient: { label: 'Ancient', about: 'From before the ice: an ox of a giraffe with a short neck and horns like two hands.', size: 0.86, body: { neck: 0.52, legs: 0.8, knees: 0.8, trunk: 1.16, bulk: 1.48, head: 1.42, muzzle: 0.86, ears: 0.95, horns: 1.1, mane: 1.5, tail: 0.8 }, options: { horns: 'broad' }, pattern: 'plain', colors: { coat: '#9a6b42', dark: '#5d3b26', net: '#e6cda0', light: '#ecdab4', muzzle: '#cdb088', mane: '#553321', tuft: '#33221a', horn: '#a88a63', hoof: '#3c322c' }, manner: { neck: -4, tempo: 0.8 } },
  },
  jawOpen: OPEN,
  manner: { neck: 0, head: 0, tail: 0, tailRun: 60, curl: 0, wag: 7, wagRate: 0.35, graze: 50, tempo: 0.85 },

  skeleton(t) {
    const b = t.body;
    return longneck(JOINTS, { legs: b.legs, trunk: b.trunk, neck: b.neck, tail: b.tail, head: headOf(t), wide: 0.75 + 0.25 * b.bulk, slope: SLOPE, jaw: [0, -0.012, 0.062], eye: EYE, ear: earLine(t), lips: [0, -0.03, far(0.258, b.muzzle)], tongue: [[0, -0.0225, far(0.13, b.muzzle)], [0, -0.0255, far(0.165, b.muzzle)], [0, -0.0275, far(0.195, b.muzzle)], [0, -0.0285, far(0.225, b.muzzle)]] });
  },

  flesh(k) {
    const f = k.flesh, w = k.b('bulk'), { h, hs } = bodyOf(k.skel), z = (v: number) => far(v, k.b('muzzle')), [, by, bz] = k.j('Body'), [, ly, lz] = k.j('Loin'), [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest'), [, sy, sz] = k.j('LeftUpperArm');
    f.cell = 0.0145;
    // the trunk: deep and narrow before, sloping away behind
    f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.05, e: 2.2, cap: 0.7, keys: [
      { p: [0, hy + 0.0, hz - 0.09], r: [0.062 * w, 0.07, 0.07] },
      { p: [0, hy - 0.012, hz - 0.02], r: [0.1 * w, 0.1, 0.104] },
      { p: [0, ly - 0.02, lz], r: [0.118 * w, 0.11, 0.12 * w] },
      { p: [0, by - 0.022, bz + 0.02], r: [0.131 * w, 0.134, 0.152 * w] },
      { p: [0, cy - 0.028, cz], r: [0.126 * w, 0.17, 0.175 * w] },
      { p: [0, cy - 0.03, cz + 0.09], r: [0.1 * w, 0.17, 0.162 * w] },
      { p: [0, cy - 0.04, cz + 0.155], r: [0.066 * w, 0.115, 0.122 * w] },
    ] });
    // the withers, the highest of the back, and the keel of the breast
    f.ball({ part: 'trunk', bone: 'Chest', at: [0, cy + 0.118, cz + 0.015], r: [0.044, 0.062, 0.115], k: 0.07, turn: [-14, 0, 0] });
    f.ball({ part: 'trunk', bone: 'Chest', at: [0, sy - 0.035, sz + 0.03], r: [0.056 * w, 0.075, 0.05], k: 0.05 });

    // the neck: seven bones of it, as every beast has, only longer
    const n = k.skel.roles.neck.map((b) => k.j(b)), thick = 0.7 + 0.3 * w, [ry, rz] = [n[1][1] - n[0][1], n[1][2] - n[0][2]], girth = [0.128, 0.1, 0.081, 0.069, 0.0615, 0.0575, 0.0555], flat = [0.86, 0.8, 0.74, 0.72, 0.72, 0.73, 0.75];
    f.tube({ part: 'neck', bones: ['Chest', ...k.skel.roles.neck, 'Head'], k: 0.05, keys: [
      { p: [0, n[0][1] - 0.65 * ry, n[0][2] - 0.65 * rz - 0.015], r: [0.108 * w, 0.15] },
      ...n.map((p, i) => ({ p: [0, p[1], p[2] - 0.012 * (1 - i / 6)] as V3, r: [girth[i] * flat[i] * thick, girth[i] * thick] as [number, number] })),
      { p: h(0, 0.006, 0.0), r: [0.0365 * hs, 0.041 * hs] },
    ] });

    // the head: a narrow wedge, domed at the brow, with lips that hang over
    f.ball({ part: 'head', bone: 'Head', at: h(0, 0.016, 0.03), r: [0.044 * hs, 0.05 * hs, 0.056 * hs], turn: [SLOPE, 0, 0], k: 0.03 * hs });
    f.tube({ part: 'head', bones: ['Head'], k: 0.028 * hs, e: 2.3, cap: 0.8, keys: [
      { p: h(0, 0.018, 0.06), r: [0.0425 * hs, 0.038 * hs, 0.044 * hs] },
      { p: h(0, 0.01, z(0.12)), r: [0.0315 * hs, 0.0285 * hs, 0.037 * hs] },
      { p: h(0, -0.001, z(0.175)), r: [0.0255 * hs, 0.0225 * hs, 0.029 * hs] },
      { p: h(0, -0.007, z(0.222)), r: [0.029 * hs, 0.0235 * hs, 0.026 * hs] },
    ] });
    f.ball({ part: 'muzzle', bone: 'Head', at: h(0, -0.0145, z(0.243)), r: [0.031 * hs, 0.0215 * hs, 0.0245 * hs], turn: [SLOPE + 14, 0, 0], k: 0.02 * hs });
    f.ball({ part: 'muzzle', bone: 'Jaw', at: h(0, -0.0395, z(0.218)), r: [0.0235 * hs, 0.0135 * hs, 0.033 * hs], turn: [SLOPE, 0, 0], k: 0.014 * hs });
    f.tube({ part: 'muzzle', bones: ['Jaw'], k: 0.012 * hs, keys: [{ p: h(0, -0.028, 0.105), r: [0.021 * hs, 0.014 * hs] }, { p: h(0, -0.033, z(0.155)), r: [0.0195 * hs, 0.0125 * hs] }, { p: h(0, -0.038, z(0.2)), r: [0.0185 * hs, 0.0115 * hs] }] });
    f.both(() => {
      f.ball({ part: 'head', bone: 'Head', at: h(0.022, -0.012, 0.07), r: [0.019 * hs, 0.036 * hs, 0.046 * hs], turn: [SLOPE, 0, 0], k: 0.022 * hs });
      // the eye stands out of the side of the head: it sees behind itself
      f.ball({ part: 'head', bone: 'Head', at: h(0.036, 0.034, 0.083), r: [0.0185 * hs, 0.0195 * hs, 0.028 * hs], turn: [SLOPE, 0, 0], k: 0.014 * hs });
      f.ball({ part: 'muzzle', bone: 'Head', at: h(0.0165, 0.004, z(0.234)), r: [0.0115 * hs, 0.0105 * hs, 0.018 * hs], turn: [SLOPE, 0, 0], k: 0.01 * hs });
      f.dig({ cut: 'nostril', at: h(0.0195, 0.0085, z(0.2415)), r: [0.0036 * hs, 0.0085 * hs, 0.012 * hs], turn: [SLOPE + 20, 0, 42], k: 0.004 * hs });
      f.crease([h(0.046, 0.012, 0.1), h(0.036, 0.0, z(0.135)), h(0.027, -0.008, z(0.18))], 0.008 * hs, 0.0035 * hs);
      f.crease([h(0.047, 0.03, 0.115), h(0.034, 0.018, z(0.15)), h(0.024, 0.01, z(0.2))], 0.007 * hs, -0.003 * hs);
      f.crease([h(0.042, -0.01, 0.02), h(0.04, -0.04, 0.05), h(0.036, -0.045, 0.09)], 0.009 * hs, 0.005 * hs);
    });
    f.mouth({ corner: h(0, -0.0215, z(0.158)), tip: h(0, -0.029, z(0.275)), open: OPEN, gap: 0.0056 * hs, sag: 0.002 * hs });
    horns(k);

    legs(k, { arm: 0.8 + 0.2 * w, thigh: 0.8 + 0.2 * w, thin: 0.85 + 0.15 * w, knee: k.b('knees') * 1.5, foot: 1.25 });
    f.both(() => {
      // the shoulder blade under the skin, the point of the hip, the ribs, and the groove along the neck
      f.ball({ part: 'trunk', at: [0.066 * w, cy + 0.05, cz + 0.05], r: [0.044, 0.12, 0.06], turn: [-16, 0, 18], k: 0.07 });
      f.ball({ part: 'trunk', at: [0.082 * w, hy + 0.07, hz + 0.045], r: [0.026, 0.024, 0.04], k: 0.045 });
      for (let i = 0; i < 4; i++) { const v = bz + 0.06 - i * 0.045; f.crease([[0.11 * w, by + 0.03, v + 0.02], [0.14 * w, by - 0.06, v], [0.13 * w, by - 0.14, v - 0.02]], 0.012, -0.0035); }
      const side = (i: number, s: number, d: number): V3 => [girth[i] * flat[i] * thick * s, n[i][1] - 0.3 * girth[i] * d, n[i][2] + 0.9 * girth[i] * d];
      f.crease([side(6, 0.95, 0.2), side(5, 0.95, 0.35), side(3, 0.95, 0.45), side(1, 0.95, 0.5), side(0, 0.95, 0.6)], 0.011, 0.006);
      f.crease([side(5, 1, -0.3), side(3, 1, -0.35), side(1, 1, -0.3), side(0, 1, -0.2)], 0.012, -0.0035);
    });
    const tail = k.skel.roles.tail, end = k.j(tail[tail.length - 1]);
    f.limb('tail', 0.022, () => f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.02, keys: [
      { p: [0, hy + 0.045, hz - 0.075], r: 0.026 },
      ...tail.map((b, i) => ({ p: k.j(b), r: 0.0215 - 0.0021 * i })),
      { p: [0, end[1] - 0.07 * k.b('tail'), end[2] + 0.002], r: 0.0105 },
    ] }));
    f.finer('y', h(0, -0.05, z(0.28))[1], h(0, 0.16, -0.03)[1], 1.8);
  },

  fur: { len: 0.045, gap: 0.0095, much: 0.12, dark: 0.22, light: 0.12 },
  paint(p, c, t) {
    const b = recall<Coat>(t);
    if (b) coat(p, c, t, b);
  },

  parts(k) {
    bedded(k);
    const { h, hs } = bodyOf(k.skel), z = (v: number) => far(v, k.b('muzzle')), t = k.traits, e = k.b('ears');
    measure(k);
    const g = k.b('patches'), nk = [k.j('Neck1')[1], k.j('Head')[1]];
    keep<Coat>(t, { h: [...k.j('Head')], hs, knee: k.j('LeftHand')[1], hock: k.j('LeftFoot')[1], elbow: k.j('LeftForearm')[1], hip: k.j('Hips'), nets: new Map(), places: strewn(k, (_x, y, _z, part) => (part === 'trunk' ? 0.108 * g : part === 'neck' ? lerp(0.1, 0.05, Math.min(1, Math.max(0, (y - nk[0]) / (nk[1] - nk[0])))) * g : part === 'head' ? 0.034 * g : part === 'foreleg' || part === 'hindleg' ? lerp(0.034, 0.088, Math.min(1, Math.max(0, (y - 0.28) / 0.4))) * g : 0)) });
    k.eye({ at: h(...EYE), r: 0.0205 * hs, dir: [0.93, 0.08, 0.38], iris: 0.9, pupil: 0.6, shape: 'bar', lid: 24, slant: -8, rim: 0.2 });
    lashes(k, h(...EYE), 0.0205 * hs, [0.93, 0.08, 0.38], hs, 0.02);
    k.ear({ line: earLine(t).map((q) => h(...q)), face: [0.15, -0.2, 1], wide: (v) => 0.0315 * (0.45 + 0.55 * e) * hs * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + 0.87 * Math.pow(v, 0.9))), 0.8), cup: 0.62 });
    const tl = [0.125, 0.145, 0.165, 0.18, 0.195, 0.21, 0.225, 0.24, 0.25].map((v) => h(0, -0.0225 - 0.075 * (v - 0.125), z(v)));
    tongue(k, tl, [0.0029 * hs, 0.0085 * hs]);
    for (const [bone, j] of [['Paw', 'LeftPaw'], ['Toe', 'LeftToe']] as const) { const [x, , v] = k.j(j); k.hoof(bone, [x, 0, v + 0.026], [0.04, 0.05], 0.062, true); }
    hair(k, h, hs);
    // (a hat sits on its brow, before the horns; a girth where the belly is level)
    if (k.opt('horns') !== 'none') { const at = k.flesh.hit(h(0, 0.02, 0.058), [0, 0.86, 0.5], 0.4); if (at) k.anchor('hat', { bone: 'Head', at, up: [0, 0.94, 0.34], ahead: [0, -0.34, 0.94], r: 0.046 * hs }); }
    const el = k.j('LeftForearm'), mid: V3 = [0, k.j('Body')[1] - 0.03, el[2] - 0.105], wide = k.flesh.hit(mid, [1, 0, 0], 1, true);
    k.anchor('girth', { bone: 'Body', at: mid, r: 1.1 * (wide?.x ?? 0.12) });
    k.anchor('nose', { bone: 'Head', at: h(0, -0.012, z(0.262)), up: [0, -Math.sin(SLOPE * Math.PI / 180), Math.cos(SLOPE * Math.PI / 180)], ahead: [0, 1, 0.5], r: 0.03 * hs });
    k.anchor('mouth', { bone: 'Jaw', at: h(0, -0.03, z(0.25)), r: 0.03 * hs });
  },
  channels: { lash: { kind: 'leather', color: '#1a1310' } },
  gaits: {
    // the two legs of a side together: on legs as long as these they would trip over each other any other way
    walk: { time: 1.3, stride: 1.4, down: 0.63, beats: { HL: 0, FL: 0.1, HR: 0.5, FR: 0.6 }, lift: [0.14, 0.12], flex: [48, 14], bob: { much: 0.016, times: 2, at: 0.2 }, sway: 0.035, roll: 2.4, bend: 2.5, nod: { much: 0, times: 2, at: 0 } },
    trot: { time: 0.95, stride: 2, down: 0.5, beats: { HL: 0, FL: 0.06, HR: 0.5, FR: 0.56 }, lift: [0.18, 0.15], flex: [55, 18], curl: 50, carry: -0.01, bob: { much: 0.03, times: 2, at: 0.42 }, sway: 0.05, roll: 3.6, bend: 2, nod: { much: 0, times: 2, at: 0 } },
    canter: { time: 0.78, stride: 2.6, down: 0.38, lift: [0.24, 0.18], flex: [70, 24], carry: -0.025, bob: { much: 0.06, times: 1, at: 0.95 }, pitch: { much: 7, at: 0.06 }, arch: { much: 5, at: 0 }, nod: { much: 0, times: 1, at: 0 } },
    gallop: { time: 0.64, stride: 3.5, down: 0.27, beats: { HL: 0, HR: 0.07, FR: 0.44, FL: 0.55 }, lift: [0.34, 0.26], flex: [70, 30], carry: -0.045, bob: { much: 0.075, times: 1, at: 0.9 }, pitch: { much: 9, at: 0.12 }, arch: { much: 11, at: 0.93 }, nod: { much: 0, times: 1, at: 0 } },
  },
  clips: clips(),
  wear: [NEST],
  fine: (_x, y, _z, k) => (y > k.j('Head')[1] - 0.24 * k.b('head') ? 2 : 1),
});

/** The horns: two knobs of bone under the skin, thicker and bare on a bull; or broad ones, like hands. */
function horns(k: Kit): void {
  const f = k.flesh, { h, hs } = bodyOf(k.skel), g = k.b('horns'), kind = k.opt('horns');
  if (kind === 'none') return;
  const bald = kind === 'bald', r = (bald ? 0.0155 : 0.0125) * hs, tip = (v: number): V3 => hornAt(k, v);
  if (kind !== 'broad') f.both(() => f.tube({ part: 'horn', bones: ['Head'], k: 0.012 * hs, keys: [{ p: tip(0), r: r * 1.25 }, { p: tip(0.5), r }, { p: tip(0.88), r: r * 0.98 }, { p: tip(1), r: r * (bald ? 1.3 : 1.12) }] }));
  if (kind === 'broad') f.both(() => {
    // the palm of it stands across the head, with a thumb before and three fingers along its edge
    f.tube({ part: 'horn', bones: ['Head'], side: [0, 0.25, 1], k: 0.014 * hs, keys: [{ p: h(0.024, 0.045, 0.0), r: [0.021 * hs, 0.024 * hs] }, { p: h(0.05, 0.075 + 0.02 * g, -0.018), r: [0.015 * hs, 0.022 * hs] }, { p: h(0.085, 0.09 + 0.06 * g, -0.03), r: [0.011 * hs, 0.037 * hs * g] }, { p: h(0.115 * (0.7 + 0.3 * g), 0.1 + 0.11 * g, -0.03), r: [0.0095 * hs, 0.041 * hs * g] }, { p: h(0.125 * (0.7 + 0.3 * g), 0.1 + 0.155 * g, -0.022), r: [0.0085 * hs, 0.022 * hs * g] }] });
    for (const [a, b, c, d] of [[0.095, 0.12, 0.165, 0.135], [0.12, 0.17, 0.185, 0.205], [0.1, 0.19, 0.115, 0.265]]) f.tube({ part: 'horn', bones: ['Head'], k: 0.01 * hs, keys: [{ p: h(a * (0.7 + 0.3 * g), 0.1 + (b - 0.1) * g, -0.028), r: 0.011 * hs }, { p: h(c * (0.7 + 0.3 * g), 0.1 + (d - 0.1) * g, -0.012), r: 0.0075 * hs }] });
    f.tube({ part: 'horn', bones: ['Head'], k: 0.012 * hs, keys: [{ p: h(0.029, 0.052, 0.07), r: 0.0125 * hs }, { p: h(0.034, 0.08, 0.075), r: 0.0085 * hs }, { p: h(0.036, 0.096, 0.082), r: 0.0055 * hs }] });
  });
  if (bald) f.ball({ part: 'horn', bone: 'Head', at: h(0, 0.052, 0.088), r: [0.021 * hs, 0.026 * hs * g, 0.03 * hs], turn: [SLOPE - 10, 0, 0], k: 0.018 * hs });
}

/** Lashes on the upper lids, long and turned up. */
function lashes(k: Kit, at: V3, r: number, dir: V3, hs: number, len: number): void {
  k.sides((s, side) => {
    const z = new Vector3(dir[0] * s, dir[1], dir[2]).normalize(), x = new Vector3(0, 1, 0).cross(z).normalize(), y = new Vector3().crossVectors(z, x), R = r * (1 + 0.12 * k.traits.toon) * 1.08;
    for (let i = 0; i < 6; i++) { const w = ((i - 2.5) * 23 * Math.PI) / 180, e = (40 * Math.PI) / 180, d = x.clone().multiplyScalar(Math.sin(w)).addScaledVector(z, Math.cos(w) * Math.cos(e)).addScaledVector(y, Math.cos(w) * Math.sin(e)); k.lock(new Vector3(at[0] * s, at[1], at[2]).addScaledVector(d, R * 0.96), d.clone().addScaledVector(y, 0.2), { len: len * hs, wide: 0.0025 * hs, droop: -0.4, points: 3, skin: k.on(side + 'Lid'), sink: 'lash' }); }
  });
}

/** The short standing mane, the tufts on the horns, and the tassel of the tail. */
function hair(k: Kit, h: HeadFrame, hs: number): void {
  const m = k.b('mane'), neck = k.skel.roles.neck, tail = k.skel.roles.tail, last = k.j(tail[tail.length - 1]), long = k.b('tail');
  if (m > 0.05) {
    const line = [k.j('Chest'), ...neck.map((b) => k.j(b)), h(0, 0.02, 0.01)], skin = k.chain(['Chest', ...neck, 'Head']), total = line.length - 1, N = Math.round(26 * (0.5 + 0.5 * k.b('neck'))) + 14;
    for (let i = 0; i < N; i++) {
      const f = 1.0 + (total - 1.0) * (i / (N - 1)), a = Math.min(total - 1, Math.floor(f)), t = f - a, p = new Vector3(0, lerp(line[a][1], line[a + 1][1], t), lerp(line[a][2], line[a + 1][2], t)), d = new Vector3(0, line[a + 1][1] - line[a][1], line[a + 1][2] - line[a][2]).normalize(), back = new Vector3(0, d.z, -d.y), q = k.flesh.hit(p, back, 0.6);
      if (!q) continue;
      const tall = 0.046 * m * (0.12 + 0.88 * Math.pow(Math.min(1, i / (0.4 * N)), 0.7) * (1 - 0.2 * (i / N))) * (0.85 + 0.3 * hash(i * 3.1));
      for (const x of [-0.006, 0.006]) k.lock(q.clone().add(new Vector3(x, 0, 0)).addScaledVector(back, -0.012), back.clone().addScaledVector(d, 0.3 + 0.12 * hash(i)).setX(x * 6), { len: tall + 0.014, wide: 0.0165, thick: 0.42, belly: 0.55, points: 3, flat: d, skin: skin(q) });
    }
  }
  if (k.opt('horns') === 'tufted') k.sides((s) => { const g = k.b('horns'), c = h(0.0275, 0.134 * (0.39 + 0.61 * g), 0.0); for (let i = 0; i < 12; i++) { const a = i * 2.4, r = 0.35 + 0.65 * hash(i * 5.1); k.lock([(c[0] + Math.cos(a) * 0.005) * s, c[1] - 0.004, c[2] + Math.sin(a) * 0.005], [Math.cos(a) * 0.55 * r, 1, Math.sin(a) * 0.55 * r - 0.1], { len: 0.026 * hs * (0.7 + 0.5 * hash(i)), wide: 0.0062 * hs, thick: 0.6, belly: 0.5, points: 3, skin: k.on('Head') }); } });
  for (let i = 0; i < 20; i++) { const a = i * 2.4, r = 0.35 + 0.65 * hash(i * 7.3); k.lock([last[0] + Math.cos(a) * 0.006, last[1] - 0.055 * long * hash(i * 3.1), last[2] + Math.sin(a) * 0.006], [Math.cos(a) * 0.2 * r, -1, Math.sin(a) * 0.2 * r], { len: 0.15 * (0.5 + 0.5 * long) * (0.7 + 0.5 * hash(i * 1.7)), wide: 0.0145, thick: 0.6, belly: 0.5, points: 4, skin: k.on(tail[tail.length - 1]) }); }
}

/** What the paint keeps of a giraffe: where its joints are, and the places its patches can grow round. */
interface Coat { h: V3; hs: number; knee: number; hock: number; elbow: number; hip: V3; places: { p: V3; gap: number }[]; nets: Map<string, Net> }
function coat(p: Spot, c: Record<string, RGB>, t: Traits, b: Coat): void {
  const pat = t.pattern, leg = p.part === 'foreleg' || p.part === 'hindleg', head = p.part === 'head' || p.part === 'muzzle' || p.part === 'horn', seed = t.seed, wild = noise(p.x, p.y, p.z, 0.05, seed + 40) - 0.5;
  // the head by its own line
  const s = Math.sin(SLOPE * Math.PI / 180), q = Math.cos(SLOPE * Math.PI / 180), qy = (p.y - b.h[1]) / b.hs, qz = (p.z - b.h[2]) / b.hs, up = qy * q + qz * s, along = qz * q - qy * s, m = t.body.muzzle, ax = Math.abs(p.x) / b.hs;
  // (all of its hair is `lock`, so that it lies flat under whatever it wears)
  if (p.on === 'lock') return void p.set(p.part === 'tail' || p.part === 'horn' ? c.tuft : c.mane);
  const low = p.part === 'trunk' ? p.under(-58, 16) * edge(-p.ny, 0.4, 0.3) : 0, shin = p.part === 'foreleg' ? b.knee : p.part === 'hindleg' ? b.hock : -1, inner = leg ? edge(-p.side * p.nx, 0.45, 0.2) : 0;
  if (pat === 'okapi') okapi(p, c, b, { head, leg, along, up, ax, shin, wild, m });
  else if (pat === 'plain') {
    p.set(c.coat).mix(c.dark, 0.55 * edge(p.ny + 0.6 * wild, 0.62, 0.2) * (head || leg ? 0 : 1)).mix(c.light, 0.85 * edge(low + 0.5 * wild, 0.5, 0.2));
    if (p.part === 'neck' || p.part === 'trunk') p.mix(c.dark, 0.28 * edge(cloud(p.x, p.y, p.z, 0.1, seed), 0.6, 0.06));
    if (leg) p.mix(c.dark, 0.75 * (1 - edge(p.y + 0.05 * wild, shin * 1.05, 0.04))).mix(c.light, 0.7 * inner * edge(p.y, shin, 0.05));
    if (p.part === 'tail') p.mix(c.dark, edge(p.s, 0.4, 0.3));
  } else {
    p.set(c.net);
    const key = String(seed), torn = pat === 'jagged' || pat === 'star', pale = pat === 'pale';
    let net = b.nets.get(key);
    if (!net) b.nets.set(key, (net = new Net(b.places, seed, 3)));
    // (leaves and stars: the lines between the patches run astray, and bite into them)
    const g0 = p.part === 'trunk' ? 0.1 : 0.05, bend = (d: number, n: number) => (torn ? g0 * 0.34 * (noise(p.x, p.y, p.z, g0 * 0.42, seed + n) - 0.5) + g0 * 0.16 * (noise(p.x, p.y, p.z, g0 * 0.17, seed + n + 5) - 0.5) : 0) + d, spot = net.on(bend(p.x, 1), bend(p.y, 2), bend(p.z, 3));
    if (spot) {
      const g = spot.gap, arms = 5 + Math.floor(spot.id * 3), turn = Math.atan2(spot.y, Math.abs(p.nx) > 0.6 ? spot.z : spot.x) * arms + spot.id * 20;
      let line = 0.0046 + 0.0014 * noise(p.x, p.y, p.z, 0.03, seed);
      if (pat === 'jagged') line = g * (0.075 + 0.08 * (0.5 + 0.5 * Math.sin(turn)) * edge(spot.d, g * 0.16, g * 0.2));
      if (pat === 'star') line = g * (0.07 + 0.17 * (0.5 + 0.5 * Math.sin(turn)) * edge(spot.d, g * 0.1, g * 0.3));
      if (pale) line = g * (0.085 + 0.05 * wild);
      const v = edge(spot.edge, line, pale ? 0.006 : 0.0022), stocking = pat === 'star' || pale ? edge(p.y + 0.06 * wild, shin * (pat === 'star' ? 0.94 : 0.6), 0.02) : 1;
      // darker in the middle, as if the paint had run together there
      p.mix(c.coat, v * (leg ? stocking * (1 - 0.8 * inner * edge(p.y, shin, 0.04)) : 1) * (1 - 0.9 * edge(low + 0.6 * wild, 0.55, 0.12))).mix(c.dark, 0.5 * v * (leg ? stocking : 1) * (1 - low) * edge(spot.edge + 0.012 * wild, g * (torn ? 0.2 : 0.17), g * (torn ? 0.12 : 0.26)));
      if (leg) p.mix(c.light, 1 - stocking);
    }
    p.mix(c.light, 0.8 * edge(low + 0.5 * wild, 0.6, 0.15));
    if (p.part === 'tail') p.mix(c.net, edge(p.s, 0.3, 0.15)).mix(c.coat, 0.5);
    if (head) {
      // small spots on the cheeks that run out towards the lips
      const face = edge(along + 0.05 * wild, far(0.085, m), 0.05) * edge(up, -0.03, 0.02), brow = edge(up, 0.03, 0.02) * edge(along, 0.0, 0.03);
      p.mix(c.muzzle, Math.max(face, 0.75 * brow, 0.55 * edge(along, far(0.05, m), 0.05)));
    }
  }
  if (head && pat !== 'okapi') p.mix(c.light, 0.5 * edge(-up, 0.03, 0.03) * (1 - edge(along, far(0.2, m), 0.02)));
  if (p.part === 'horn') p.set(c.horn).mix(c.tuft, t.options.horns === 'broad' ? 0 : edge(up, 0.052 + (t.options.horns === 'tufted' ? 0.066 : 0.058) * t.body.horns, 0.006) * (t.options.horns === 'tufted' ? 1 : 0.65)).mix(c.light, t.options.horns === 'broad' ? 0.45 * edge(noise(p.x, p.y, p.z, 0.02, seed), 0.55, 0.1) : 0);
  if (head && p.part !== 'horn') p.mix(c.nose, 0.55 * edge(along + 0.01 * wild, far(0.232, m), 0.012));
  if (p.on === 'ear') p.set(pat === 'okapi' ? c.coat : c.muzzle).mix(pat === 'okapi' ? c.dark : c.coat, 0.4);
  if (p.on === 'earIn') p.set(c.earIn);
  if (leg && p.y < 0.05) p.mix(c.hoof, 1 - edge(p.y, 0.045, 0.006));
}
/** The forest cousin: velvet, pale cheeks, barred haunches, and white stockings with a garter. */
function okapi(p: Spot, c: Record<string, RGB>, b: Coat, o: { head: boolean; leg: boolean; along: number; up: number; ax: number; shin: number; wild: number; m: number }): void {
  const { wild } = o;
  p.set(c.coat).mix(c.dark, 0.6 * edge(p.ny + wild, 0.45, 0.3));
  if (o.leg) {
    const hind = p.part === 'hindleg', top = hind ? b.hip[1] + 0.06 : b.elbow + 0.03, y = p.y + 0.03 * wild + (hind ? 0.12 : 0.05) * (p.z - (hind ? b.hip[2] : 0)), bar = stripes(p, y, hind ? 0.034 : 0.028, 0.46 * edge(top - p.y, 0, 0.05), 0.32, 3);
    if (p.y > o.shin + 0.035) p.mix(c.net, bar * (hind ? edge(-p.z, -b.hip[2] - 0.13, 0.02) : 1));
    else p.set(c.net).mix(c.dark, Math.max(edge(p.y, o.shin - 0.045, 0.008) * edge(p.y, o.shin + 0.02, -0.008), 1 - edge(p.y, 0.105, 0.008), edge(p.y, o.shin - 0.05, 0.02) * edge(-p.nz, 0.7, 0.2)));
  } else if (p.part === 'trunk') p.mix(c.net, edge(-p.z, -b.hip[2] + 0.03, 0.02) * stripes(p, p.y + 0.12 * p.z, 0.034, 0.46 * edge(b.hip[1] + 0.05 - p.y, 0, 0.05), 0.32, 3));
  if (o.head || (p.part === 'neck' && p.y > b.h[1] - (0.085 + 0.05 * wild) * b.hs)) {
    const cheek = edge(o.along + 0.04 * wild, -0.01, 0.01) * edge(0.045 - o.up - 0.12 * Math.max(0, o.along - 0.09), 0.012, 0.008) * (1 - edge(o.along + 0.04 * wild, far(0.17, o.m), 0.012));
    if (o.head) p.set(c.coat);
    p.mix(c.muzzle, edge(o.along, far(0.12, o.m), 0.04)).mix(c.light, cheek * edge(o.ax, 0.012, 0.006));
  }
}

/** Its own ways, and how it does what they all do. */
function clips(): Record<string, AnimalClip | null> {
  /** Asleep: the neck bent back in an arch and the head laid on its own haunch. */
  const curled = (p: Parameters<AnimalClip['fn']>[0], k: number) => {
    // (a short neck does not get that far: its head lies beside the flank and not in it)
    const q = smoothstep(0.42, 0.85, bodyOf(p.skel).long.reduce((x, y) => x + y, 0)), at = (f: number, a: [number, number][], b: [number, number][]) => lerp(keys(f, b), keys(f, a), q);
    along(p, k, (f) => [at(f, [[0, 62], [0.18, 68], [0.34, 48], [0.52, 6], [0.72, -42], [1, -58]], [[0, 38], [0.3, 24], [0.6, -12], [1, -34]]), at(f, [[0, 34], [0.2, 84], [0.4, 128], [0.6, 152], [1, 164]], [[0, 52], [0.3, 88], [0.6, 112], [1, 128]])], [lerp(12, 4, q), lerp(140, 168, q), 6 * q]);
  };
  return {
    ...longClips(WAYS),
    // (it swings its head and kicks: with legs like these nobody lunges)
    LungeReady: null, LungeHold: null, LungeStrike: null,
    Sit: null, SitDown: null, StandUp: null, Sneak: null,
    FallAsleep: { label: 'Fall asleep', kind: 'rest', length: 3.6, loop: false, into: 'Sleep', fn: (p, t, _u, a) => {
      carried(p, a);
      couch(p, a, 1, 1, 1, 1);
      carry(p, a, 1, { up: -14 * hold(t, 0.3, 0.9, 1, 1.4), head: -10 * hold(t, 0.3, 0.9, 1, 1.4) });
      curled(p, ramp(t, 1.2, 3.2));
      p.tail({ sweep: 20 });
      p.blink(keys(t, [[0, 0], [0.7, 0.8], [1.15, 0.3], [2.2, 0.6], [3, 1]]));
    } },
    Sleep: { label: 'Sleep', kind: 'rest', length: 5, loop: true, fn: (p, t, u, a) => {
      carried(p, a);
      couch(p, a, 1, 1, 1, 1);
      p.breathe(u, 1.8);
      curled(p, 1);
      p.tail({ sweep: 20 });
      p.ears({ back: 16 * hold(t, 3, 3.08, 3.16, 3.35) }, 'L').ears({ out: 10 });
      p.blink(1);
    } },
    Jump: { label: 'Hop', kind: 'move', length: 1.5, loop: false, marks: { leap: 0.5, land: 0.95 }, fn: (p, t, _u, a) => {
      carried(p, a, ramp(t, 0.2, 0.6));
      // much too tall to leap: it rocks back, throws its neck up and is off the ground for as long as it takes to notice
      const crouch = hold(t, 0, 0.36, 0.4, 0.54), v = Math.min(1, Math.max(0, (t - 0.5) / 0.45)), rise = 4 * v * (1 - v), land = hold(t, 0.92, 1.05, 1.1, 1.5), air = hold(t, 0.46, 0.58, 0.84, 0.94);
      p.y += -0.14 * crouch + 0.24 * rise - 0.12 * land;
      p.up += keys(t, [[0, 0], [0.36, -3], [0.55, 13], [0.78, 0], [0.95, -9], [1.15, -3], [1.5, 0]]);
      p.leg('F', { flat: 1 - air, up: 0.24 * rise + 0.12 * hold(t, 0.42, 0.58, 0.7, 0.9), ahead: keys(t, [[0.4, 0], [0.62, 0.1], [0.92, 0.14], [1.1, 0.04], [1.5, 0]]), flex: 70 * hold(t, 0.44, 0.6, 0.68, 0.86), curl: 40 * air });
      p.leg('H', { flat: 1 - air, up: 0.24 * rise + 0.05 * hold(t, 0.62, 0.76, 0.8, 0.94), ahead: keys(t, [[0, 0], [0.56, -0.2], [0.8, -0.05], [0.96, 0.08], [1.5, 0]]), tip: 34 * hold(t, 0.4, 0.5, 0.5, 0.58), curl: 34 * air });
      p.skel.roles.neck.forEach((b, i, n) => { const q = t - 0.018 * i; p.turn(b, (-26 * hold(q, 0.3, 0.55, 0.62, 0.95) + 24 * hold(q, 0.75, 1.02, 1.05, 1.42) + 12 * hold(q, 0, 0.3, 0.34, 0.5)) / n.length); });
      p.level(0.8);
      p.tail({ up: 46 * hold(t, 0.4, 0.65, 0.85, 1.3) });
      p.ears({ back: 26 * hold(t, 0.4, 0.6, 1, 1.3) });
    } },

    Call: { label: 'Moan and snort', kind: 'voice', length: 2.4, loop: false, marks: { call: 0.4, snort: 1.62 }, fn: (p, t, _u, a) => {
      carried(p, a);
      const k = hold(t, 0.1, 0.6, 1.2, 1.6), sn = hold(t, 1.5, 1.62, 1.7, 2.2);
      p.neck({ up: 9 * k - 8 * sn }).head({ up: 24 * k - 14 * sn, tilt: 4 * k });
      p.jaw(15 * hold(t, 0.35, 0.55, 1.1, 1.35) + 1.6 * k * wave(t * 8) + 4 * sn);
      p.skel.roles.neck.forEach((b, i) => p.turn(b, 0.7 * k * Math.sin(6.28 * (t * 6 - i * 0.2))));
      p.spine({ arch: -4 * hold(t, 0.05, 0.35, 0.4, 0.7) + 5 * hold(t, 0.4, 1, 1.1, 1.5) - 3 * sn });
      p.ears({ back: 22 * k + 18 * sn });
      p.tail({ left: 24 * hold(t, 1.6, 1.8, 1.9, 2.3) });
      p.blink(Math.max(0.45 * k, blinks(t, 1.64)));
    } },
    Hum: { label: 'Hum in the dark', kind: 'voice', length: 6, loop: true, fn: (p, t, u, a) => {
      carried(p, a);
      const k = hold(t, 0.6, 1.2, 3.8, 5);
      p.neck({ up: -4 - 3 * k, left: 10 * wave(u) }).head({ up: -5 * k, tilt: 7 * k * wave(u + 0.1), left: 6 * wave(u - 0.1) });
      p.skel.roles.neck.forEach((b, i) => p.turn(b, 0.35 * k * Math.sin(6.28 * (t * 7 - i * 0.25))));
      p.jaw(1.5 * k);
      p.breathe(u * 2, 1.3);
      p.ears({ out: 14, back: 6 + 4 * wave(u * 2) });
      wag(p, t, 5, 2 / 6);
      p.blink(Math.max(0.5 + 0.2 * k, blinks(t, 1.4, 4.4)));
    } },

    Threaten: { label: 'Stare down its nose', kind: 'fight', length: 3, loop: true, fn: (p, t, u, a) => {
      carried(p, a);
      const st = hold(t, 1.1, 1.35, 1.4, 1.52);
      p.up += 3;
      p.neck({ up: 13, left: 7 * wave(u) }).head({ up: 7 + 2 * wave(u * 2), left: 8 * wave(u - 0.06) });
      p.shift('F', { out: 0.05 });
      p.leg('FL', { up: 0.17 * st, flex: 40 * st, curl: 30 * st });
      p.x -= 0.03 * hold(t, 0.8, 1.2, 1.45, 1.9);
      p.y -= 0.02 * hold(t, 1.5, 1.54, 1.56, 1.8);
      p.ears({ back: 26, out: -6 });
      p.jaw(3 + 3 * hold(t, 2, 2.1, 2.3, 2.5));
      p.tail({ up: 26, left: 20 * wave(u * 2) });
      p.blink(0.35);
      p.breathe(u * 3, 1.2);
    } },
    Attack: { label: 'Swing its head like a hammer', kind: 'fight', length: 1.8, loop: false, marks: { hit: 0.92 }, fn: (p, t, _u, a) => {
      carried(p, a);
      const k = hold(t, 0, 0.4, 1.2, 1.8), at = (q: number) => keys(q, [[0, 0], [0.5, -1], [0.66, -1], [0.95, 1], [1.12, 0.9], [1.7, 0]]), s = at(t);
      p.shift('F', { out: 0.11 * k });
      p.y -= 0.03 * k;
      p.roll += -7 * s;
      p.x += 0.06 * s;
      p.spine({ left: 9 * s });
      blow(p, k, (f) => at(t - 0.07 * f), s);
      p.ears({ back: 34 * k });
      p.tail({ up: 20 * k, left: -34 * s });
      p.jaw(5 * hold(t, 0.85, 0.94, 1.05, 1.3));
      p.blink(hold(t, 0.84, 0.9, 1, 1.15));
    } },
    NeckFight: { label: 'Fight with its neck', kind: 'fight', length: 4.4, loop: true, marks: { hit: 1.1, back: 3.3 }, fn: (p, _t, u, a) => {
      carried(p, a);
      const at = (q: number) => { const s = wave(q); return Math.sign(s) * Math.pow(Math.abs(s), 0.72); }, s = wave(u);
      p.shift('F', { out: 0.13 }).shift('H', { out: 0.05 });
      p.y -= 0.045;
      p.roll += -6 * s;
      p.x += 0.075 * wave(u + 0.03);
      p.spine({ left: 9 * s });
      blow(p, 1, (f) => at(u - 0.035 * f), s);
      p.ears({ back: 24 });
      p.tail({ up: 14, left: -26 * wave(u - 0.1) });
      p.blink(0.3 + 0.6 * Math.pow(Math.abs(s), 6));
      p.breathe(u * 4);
    } },
    KickFore: { label: 'Kick out ahead', kind: 'fight', length: 1.6, loop: false, marks: { hit: 0.7 }, fn: (p, t, _u, a) => {
      carried(p, a);
      const w = hold(t, 0.05, 0.42, 0.5, 0.66), k = hold(t, 0.52, 0.7, 0.76, 1.02), on = hold(t, 0.1, 0.42, 0.9, 1.3);
      rear(p, a, 4 * w + 11 * k);
      p.z -= 0.07 * on;
      p.x -= 0.045 * on;
      p.leg('FL', { flat: 1 - hold(t, 0.1, 0.25, 0.9, 1.02), up: keys(t, [[0.08, 0], [0.45, 0.34], [0.7, 0.44], [0.85, 0.2], [1.04, 0], [1.6, 0]]), ahead: keys(t, [[0, 0], [0.45, 0.12], [0.7, 0.72], [0.86, 0.5], [1.04, 0.3], [1.2, 0.3], [1.55, 0]]) - 0.0, flex: 85 * w, curl: 50 * w - 20 * k });
      p.leg('FR', { ahead: -0.05 * on });
      carry(p, a, 1, { up: 8 * w - 14 * k, head: -10 * k });
      p.ears({ back: 34 * on });
      p.tail({ up: 24 * on });
      p.blink(blinks(t, 0.7));
    } },

    Browse: { label: 'Pick leaves with its tongue', kind: 'eat', length: 6, loop: true, marks: { bite: 1.5, tear: 2.1 }, fn: (p, t, u, a) => {
      carried(p, a);
      // up it goes, the tongue comes out and takes the twig round, and the head strips it sideways
      const up = hold(t, 0.1, 0.9, 2, 2.9), out = hold(t, 0.7, 1.15, 1.55, 2), pull = hold(t, 1.6, 2, 2.05, 2.7);
      lean(p, 0.5 * wave(u));
      p.up += 2.5 * up;
      p.neck({ up: 11 * up - 5 * pull, left: 8 * wave(u - 0.1) + 9 * pull }).head({ up: 30 * up + 6 * pull, tilt: 18 * pull, left: 5 * wave(u) });
      p.jaw(9 * out);
      lap(p, out, 24 + 170 * hold(t, 1.05, 1.4, 1.6, 2), 40 * hold(t, 1.05, 1.4, 1.6, 2), 2.5);
      chew(p, t * 1.5, hold(t, 2.5, 2.9, 5.4, 5.9), 11);
      p.ears({ back: 10 * up, turn: 16 * hold(t, 3.6, 3.8, 4.5, 4.7) }, 'L').ears({ back: 10 * up + 16 * hold(t, 4.6, 4.7, 4.8, 5) }, 'R');
      wag(p, t, 7, 2 / 6);
      p.blink(Math.max(0.5 * hold(t, 1, 1.3, 1.8, 2.2), blinks(t, 0.4, 3.2, 5.1)));
    } },
    ChewCud: { label: 'Chew the cud', kind: 'eat', length: 6, loop: true, fn: (p, t, u, a) => {
      carried(p, a);
      const s = wave(u);
      lean(p, s);
      p.leg('HL', { tip: 24 * hold(t, 1, 1.6, 4, 4.6) });
      // a ball of it comes up the neck, is chewed forty times, and goes down again
      const ball = (from: number, way: 1 | -1) => p.skel.roles.neck.forEach((b, i, n) => { const f = way > 0 ? i / n.length : 1 - i / n.length; p.turn(b, 3 * hold(t, from + 0.7 * f, from + 0.7 * f + 0.12, from + 0.7 * f + 0.14, from + 0.7 * f + 0.3)); });
      ball(4.7, -1);
      ball(0.1, 1);
      p.neck({ up: 2, left: 5 * s }).head({ up: 4, left: 5 * wave(u - 0.1) });
      chew(p, t * 1.5, hold(t, 1, 1.3, 4.4, 4.7), 13);
      p.breathe(u * 2, 0.7);
      p.ears({ out: 8, back: 6 + 14 * hold(t, 2.4, 2.5, 2.6, 2.85) }, 'L').ears({ out: 8, back: 6 }, 'R');
      wag(p, t, 7, 2 / 6);
      p.blink(Math.max(0.3, blinks(t, 0.8, 3, 5.2)));
    } },
    SplayDrink: { label: 'Go down for a drink', kind: 'eat', length: 8, loop: false, into: 'Idle', marks: { sip: 3.6, up: 6.3 }, fn: (p, t, _u, a) => {
      carried(p, a);
      // a look round first, for down there it sees nobody coming; then up again all at once
      const back = ramp(t, 6.1, 6.8), k = ramp(t, 1.7, 3.3) * (1 - back), l = ramp(t, 0.9, 1.6) * (1 - ramp(t, 6.35, 6.8)), r = ramp(t, 1.5, 2.2) * (1 - ramp(t, 6.6, 7.1)), sip = hold(t, 3.4, 3.6, 5.8, 6), look = keys(t, [[0, 0], [0.4, 34], [0.7, 30], [1.2, -30], [1.6, -24], [2.1, 0]]);
      stoop(p, a, WAYS, k, 0.012 + 0.004 * wave(t * 2) * sip, { l, r });
      p.neck({ left: look * 0.7, up: 10 * hold(t, 6.4, 6.8, 6.9, 7.6) }).head({ left: look * 0.5 });
      p.jaw(sip * (5 + 4 * wave(t * 2)) + 4 * hold(t, 6.7, 6.8, 7, 7.3));
      lap(p, sip * (0.3 + 0.3 * wave(t * 2 + 0.2)) + 0.7 * hold(t, 6.9, 7.1, 7.3, 7.6), 80 * hold(t, 6.9, 7.1, 7.3, 7.6), 0, 0.6);
      p.skel.roles.neck.forEach((b, i, n) => p.turn(b, 1.2 * sip * Math.sin(6.28 * (t * 2 - i / n.length)), 0, 0));
      p.ears({ back: -8 + 18 * k + 16 * back * (1 - ramp(t, 7, 7.6)) });
      p.ears({ turn: 26 * hold(t, 4.4, 4.5, 5, 5.2) }, 'R');
      p.tail({ left: 24 * wave(t * 0.75) * hold(t, 2, 2.4, 6, 6.4) });
      p.blink(blinks(t, 0.55, 1.5, 4.2, 6.6));
    } },
    LickEar: { label: 'Clean its ear with its tongue', kind: 'tricks', length: 3.4, loop: false, fn: (p, t, _u, a) => {
      carried(p, a);
      const k = hold(t, 0.2, 0.7, 2.5, 3), w = wave(t * 1.8);
      p.neck({ left: 12 * k, up: -4 * k }).head({ up: 10 * k, tilt: 20 * k + 4 * k * w });
      p.jaw(13 * hold(t, 0.4, 0.7, 2.4, 2.8));
      lap(p, hold(t, 0.55, 1, 2.3, 2.7), 86 + 12 * w, 172 + 10 * w, 2.9);
      p.ears({ back: -10 * k + 12 * k * w, out: 16 * k }, 'L').ears({ back: 12 * k }, 'R');
      p.blink(Math.max(0.55 * k, blinks(t, 1.2, 2)));
    } },
    PeekOver: { label: 'Peek over a wall', kind: 'tricks', length: 8, loop: true, marks: { up: 1.6 }, fn: (p, t, u, a) => {
      carried(p, a);
      const { rest } = bodyOf(p.skel), up = keys(t, [[0, 0], [0.7, 0], [1.6, 0.62], [2.9, 0.62], [3.1, 0.58], [3.5, 1], [5.6, 1], [5.9, 0], [8, 0]]), look = keys(t, [[1.4, 0], [1.9, 40], [2.4, 30], [2.9, -30], [3.3, -10], [3.9, 26], [4.6, -44], [5.3, -6], [5.8, 0]]), duck = 1 - up;
      p.y -= 0.1 * duck;
      p.leg('F', { ahead: 0.06 * duck });
      // folded down behind it, only the horns to be seen; then the eyes; then all of the neck
      along(p, 1, (f, i) => [rest[i] + 4 * up - duck * 66 * (1 - 0.7 * f), look * (0.2 + 0.6 * f)], [4 - 10 * duck, look * 1.15, 7 * hold(t, 4.3, 4.6, 4.9, 5.3)]);
      p.ears({ back: 40 * duck - 12 * up });
      p.ears({ turn: 30 * hold(t, 2, 2.15, 2.6, 2.8) }, 'L').ears({ turn: 30 * hold(t, 4.5, 4.65, 5, 5.2) }, 'R');
      p.tail({ left: 16 * wave(u * 4), up: 8 * duck });
      p.breathe(u * 4, 0.6);
      p.blink(blinks(t, 0.4, 1.75, 3.6, 4.2, 6.6));
    } },
    Sway: { label: 'Sway to the music', kind: 'tricks', length: 4, loop: true, fn: (p, t, u, a) => {
      carried(p, a);
      const n = p.skel.roles.neck, s = wave(u * 2);
      lean(p, 1.1 * s);
      p.hips(0, 7 * wave(u * 2 + 0.1), -3 * s);
      p.spine({ left: 7 * wave(u * 2 - 0.1) });
      // the bend runs up the neck, and the head is always a little late
      n.forEach((b, i) => p.turn(b, (4 * wave(u * 4 - 0.1 * i)) / 2, 15 * wave(u * 2 - 0.11 * i), 8 * wave(u * 2 - 0.11 * i)));
      p.head({ tilt: 15 * wave(u * 2 - 0.75), left: -14 * wave(u * 2 - 0.6), up: 4 * wave(u * 4) });
      p.leg('FR', { up: 0.07 * Math.max(0, wave(u * 4)), flex: 20 * Math.max(0, wave(u * 4)) });
      p.leg('HL', { tip: 18 * Math.max(0, wave(u * 4 + 0.5)) });
      p.ears({ out: 14 * wave(u * 2 - 0.4), back: 8 });
      p.tail({ left: 34 * wave(u * 2 - 0.2), wave: 10, at: u * 2 });
      p.jaw(3);
      p.blink(Math.max(0.55 * hold(t, 0.4, 1, 2.6, 3.4), blinks(t, 3.6)));
    } },
  };
}
/** The neck swung in a wide bow from side to side: `at` where it is (-1 its right, 1 its left) by how far up the neck, low as it goes by in front. */
function blow(p: Parameters<AnimalClip['fn']>[0], k: number, at: (f: number) => number, s: number): void {
  const { rest } = bodyOf(p.skel);
  along(p, k, (f, i) => { const v = at(f), low = 1 - v * v; return [lerp(rest[i], 44, 0.6) - 34 * low + 14 * f * (1 - low), 88 * v * (0.45 + 0.55 * f)]; }, [-16 + 10 * Math.abs(s), 104 * at(1.1), -26 * at(1)]);
}
