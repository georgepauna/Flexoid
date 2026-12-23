import { Vector3 } from 'three';
import { DEG, lerp, TAU } from '../core/math';
import { sweep } from '../core/builder';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { along, arc, circle, cut, EDGE, FLAT, reg, rod } from './base';
import { BOWL } from './food';
import { filed } from '../parts/worlds';

// Medicine and learning: what a healer, a chemist and a teacher have in hand beside the glass of study.ts, and what they
// stand at.

const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);
const round = (r: number) => xf([0, 0, 0], [0, 0, 0], [r, r, r]);

/** A strip laid round something round about Y, `w` long with its middle to +Z: a label, or a line of print on one. */
const wrapped = (sink: Parameters<typeof lathe>[0], sk: Parameters<typeof lathe>[3], r: number, y: number, h: number, w: number) => lathe(sink, [[r - 0.0008, y], [r, y], [r, y + h], [r - 0.0008, y + h]], FLAT, sk, { cols: Math.max(2, Math.ceil(w / 0.006)), arc: [Math.PI / 2 - w / r / 2, Math.PI / 2 + w / r / 2] });

reg({
  id: 'pillbottle',
  label: 'Pill bottle',
  about: 'An amber tube of pills 8 cm high with a white cap and a label, round in the fist, its cap out past the thumb. `Examine` reads the label; `Give`, `Take`.',
  kind: 'vessel',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Tube', color: '#d5812c', kind: 'glass', opacity: 0.62 }, cap: { label: 'Cap', color: '#eef0ee', kind: 'plastic' }, label: { label: 'Label', color: '#f3f1e8', kind: 'felt' }, pills: { label: 'Pills', color: '#e9e6da', kind: 'plastic' }, print: { label: 'Print', color: '#3b414a', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.035,
  build({ m, sk, worn }) {
    lathe(m('main'), [[0, -0.034], [0.0165, -0.034], [0.0175, -0.031], [0.0175, 0.034], [0.0155, 0.037], [0, 0.037]], FLAT, sk, { cols: 14 });
    if (worn < 3) { lathe(m('cap'), [[0.0155, 0.034], [0.0195, 0.0345], [0.0195, 0.05], [0.0178, 0.0525], [0, 0.0525]], FLAT, sk, { cols: 16 }); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; box(m('cap'), xf([0.0196 * Math.cos(a), 0.042, 0.0196 * Math.sin(a)], [0, -a, 0]), [0.0014, 0.014, 0.003], sk); } }
    lathe(m('label'), [[0.0176, -0.024], [0.0183, -0.024], [0.0183, 0.024], [0.0176, 0.024]], FLAT, sk, { cols: 28, arc: [0.35, TAU - 0.45] });
    for (const [i, w] of [0.02, 0.016, 0.019, 0.012].entries()) wrapped(m('print'), sk, 0.0187, 0.0168 - i * 0.0085, 0.0022, w);
    for (let i = 0; i < 7; i++) ball(m('pills'), xf([0.008 * Math.cos(i * 2.1), -0.029 + (i % 3) * 0.006, 0.008 * Math.sin(i * 2.1)]).multiply(round(0.0045)), sk, { rows: 4, cols: 6 });
  },
});

reg({
  id: 'thermometer',
  label: 'Thermometer',
  about: 'A glass thermometer 17 cm long with its scale and a red thread in it: held by the plain end, the bulb out past the thumb and the scale to +Z. `Examine` reads it; `Give`, `Take`.',
  kind: 'tool',
  ...filed('steam-modern'),
  channels: { main: { label: 'Glass', color: '#e6eef0', kind: 'glass', opacity: 0.5 }, scale: { label: 'Scale', color: '#f5f3ea', kind: 'plastic' }, trim: { label: 'Marks', color: '#2b3a48', kind: 'plastic' }, red: { label: 'Thread', color: '#c4221c', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.013,
  build({ m, sk, worn }) {
    rod(m('main'), sk, 0.0062, -0.05, 0.115); lathe(m('main'), [[0, -0.056], [0.0045, -0.054], [0.0062, -0.05]], FLAT, sk, { cols: 8 });
    box(m('scale'), xf([0, 0.055, 0.0024]), [0.0074, 0.112, 0.0076], sk);
    ball(m('red'), xf([0, 0.121, 0], [0, 0, 0], [0.0052, 0.009, 0.0052]), sk, { rows: 6, cols: 8 }); if (worn < 3) box(m('red'), xf([0, 0.082, 0.0062]), [0.0015, 0.072, 0.0012], sk);
    for (let i = 0; i < 11; i++) box(m('trim'), xf([-0.0017 + (i % 5 ? 0.0006 : 0), 0.01 + i * 0.0088, 0.00628]), [i % 5 ? 0.0022 : 0.0036, 0.0009, 0.0006], sk);
  },
});

/** The stretcher: how far apart its poles are, how long they are from fist to fist, and how far under the poles whoever lies on it is. */
export const STRETCHER = { apart: 0.58, long: 2.32, lies: 0.035 };
reg({
  id: 'stretcher',
  label: 'Stretcher',
  about: 'A canvas litter between two poles for two bearers, 2.5 m long: the bearer behind has its right pole in this fist, the pole going on ahead past the thumb (+Y), the other pole 58 cm to the left (+X), the ground to +Z. Where the one ahead takes it (`front`, `frontLeft`) and where somebody lies on it (`lies`) are spots of it. `BearStretcher`.',
  kind: 'load',
  ...filed('sail-modern wasteland'),
  channels: { main: { label: 'Poles', color: '#8a6a42', kind: 'plastic' }, cloth: { label: 'Canvas', color: '#b8ae8c', kind: 'cloth' }, metal: { label: 'Struts & feet', color: '#7c8388', kind: 'metal' }, grip: { label: 'Handles', color: '#4a3626', kind: 'leather' }, paint: { label: 'Pillow', color: '#e6e2d4', kind: 'cloth' } },
  grip: 'handle',
  thick: 0.033,
  build({ m, sk, hand, worn }) {
    const { apart: A, long: L } = STRETCHER, r = Math.min(0.0165, 0.016 * hand + 0.0005);
    for (const x of [0, A]) {
      sweep(m('main'), [v3(x, -0.1, 0), v3(x, L * 0.5, 0.006), v3(x, L + 0.1, 0)], r, sk, { cols: 8, caps: true }); for (const y of [0, L]) rod(m('grip'), sk, r * 1.06, y - 0.075, y + 0.075, { x, segs: 8 });
      for (const y of [0.3, L - 0.3]) { sweep(m('metal'), [v3(x, y - 0.07, 0.012), v3(x, y - 0.055, 0.1), v3(x, y + 0.055, 0.1), v3(x, y + 0.07, 0.012)], 0.0058, sk, { cols: 5 }); rod(m('metal'), sk, r * 1.2, y - 0.085, y - 0.06, { x }); rod(m('metal'), sk, r * 1.2, y + 0.06, y + 0.085, { x }); }
    }
    for (const y of [0.3, L - 0.3]) sweep(m('metal'), [v3(0.012, y, 0.018), v3(A / 2, y, 0.03), v3(A - 0.012, y, 0.018)], 0.0062, sk, { cols: 5 });
    // the canvas in strips along the poles' way, sagging between them, a hem round each pole
    const bed = (y0: number, y1: number) => sweep(m('cloth'), Array.from({ length: 9 }, (_, i) => { const f = i / 8, s = Math.sin(Math.PI * f); return v3(lerp(-0.004, A + 0.004, f), (y0 + y1) / 2, lerp(-r * 0.6, 0.045, s ** 0.7)); }), (): [number, number] => [0.0022, (y1 - y0) / 2], sk, { cols: 6, up: v3(0, 0, 1), caps: true });
    const n = 8, from = 0.25, to = L - 0.25; for (let i = 0; i < n; i++) if (worn < 3 || i !== 5) bed(lerp(from, to, i / n), lerp(from, to, (i + 1) / n) - (worn >= 2 && i === 2 ? 0.03 : 0));
    for (const x of [0, A]) rod(m('cloth'), sk, r * 1.2, from, to, { x, segs: 8 });
    // the pillow at the head, which goes last: towards the bearer behind
    ball(m('paint'), xf([A / 2, from + 0.14, 0.002], [0, 0, 0], [0.17, 0.1, 0.036]), sk, { rows: 8, cols: 14 });
  },
  spots: () => ({ other: [STRETCHER.apart, 0, 0] as [number, number, number], front: [0, STRETCHER.long, 0] as [number, number, number], frontLeft: [STRETCHER.apart, STRETCHER.long, 0] as [number, number, number], lies: [STRETCHER.apart / 2, STRETCHER.long / 2, STRETCHER.lies] as [number, number, number], foot: [0, STRETCHER.long / 2, 0.106] as [number, number, number], up: [0, 0, -1] as [number, number, number] }),
});

reg({
  id: 'poulticebowl',
  label: 'Poultice bowl',
  about: 'A healer\'s glazed bowl, 14 cm across, with a green paste of crushed leaves in it and a folded linen over its edge, held level on the open hand as the `mortar` is; the paste is a mesh of its own (`poulticebowl_food`). `Grind` with the `pestle`; `Give`, `Take`.',
  kind: 'vessel',
  ...filed('ancient medieval-steam | fantasy'),
  channels: { main: { label: 'Bowl', color: '#c8b48c', kind: 'plastic' }, trim: { label: 'Glaze', color: '#4f7a72', kind: 'plastic' }, food: { label: 'Paste', color: '#5f7a34', kind: 'felt' }, cloth: { label: 'Linen', color: '#ece4cf', kind: 'cloth' } },
  grip: 'item',
  wide: true,
  build({ m, sk, worn }) {
    const at = xf(BOWL.foot);
    lathe(m('main'), [[0, 0], [0.034, 0], [0.036, 0.008], [0.056, 0.026], [0.066, 0.052], [0.068, 0.062], [0.061, 0.062], [0.052, 0.03], [0.03, 0.016], [0, 0.013]], at, sk, { cols: 18 });
    lathe(m('trim'), [[0.0612, 0.0605], [0.0612, 0.0645], [0.0695, 0.0645], [0.0682, 0.05], [0.0655, 0.046]], at, sk, { cols: 18, ...(worn >= 3 ? { arc: [0.6, 6.0] as [number, number] } : {}) });
    lathe(m('food'), [[0, 0.041], [0.02, 0.037], [0.04, 0.036], [0.0565, 0.043]], at, sk, { cols: 14, warp: (q, a) => { q.y += 0.003 * Math.sin(a * 3) * Math.hypot(q.x, q.z) * 20; } });
    for (let i = 0; i < 5; i++) { const a = i * 1.7 + 0.4; cut(m('food'), sk, [[-0.004, -0.012], [0.004, -0.01], [0.0055, 0], [0, 0.013], [-0.0055, 0]], 0.0012, { m: at.clone().multiply(xf([0.03 * Math.cos(a), 0.0435, 0.03 * Math.sin(a)], [80 * DEG, a, 0.4])) }); }
    // the linen, laid over the edge that is away from the thumb
    const edge = [[0.03, 0.05], [0.05, 0.062], [0.066, 0.0685], [0.078, 0.058], [0.082, 0.03], [0.079, 0.004]].map(([r, y]) => v3(0, y, r).applyMatrix4(at));
    sweep(m('cloth'), edge, (f): [number, number] => [0.0036, 0.026 - 0.003 * f], sk, { cols: 6, caps: true, up: v3(0, 0.6, 0.8) });
  },
  spots: () => ({ foot: BOWL.foot, up: [0, 1, 0] as [number, number, number] }),
});

reg({
  id: 'beaker',
  label: 'Beaker',
  about: 'A glass beaker 12 cm high with a lip and a scale, held round its lower half, its rim 8 cm out past the thumb; what is in it a mesh of its own (`beaker_glow`). `Examine` (what is in it against the light); `Give`, `Take`.',
  kind: 'vessel',
  ...filed('steam-modern scifi'),
  channels: { main: { label: 'Glass', color: '#dfeaec', kind: 'glass', opacity: 0.36 }, glow: { label: 'Liquid', color: '#3f8fd0', kind: 'glow' }, trim: { label: 'Scale', color: '#f4f6f4', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.064,
  build({ m, sk, worn }) {
    const lip = (q: Vector3, a: number, i: number) => { if (i >= 3 && i <= 5) { const k = Math.max(0, Math.cos(a - Math.PI / 2)) ** 10; q.z += 0.009 * k; q.y -= 0.002 * k; } };
    lathe(m('main'), [[0, -0.042], [0.029, -0.042], [0.032, -0.038], [0.032, 0.075], [0.0355, 0.0795], [0.033, 0.0795], [0.03, 0.074], [0.03, -0.038], [0, -0.0395]], FLAT, sk, { cols: 20, warp: lip, ...(worn >= 3 ? { arc: [0.5, 6.1] as [number, number] } : {}) });
    lathe(m('glow'), [[0, -0.0385], [0.0292, -0.0375], [0.0292, 0.034], [0, 0.0345]], FLAT, sk, { cols: 18 });
    for (let i = 0; i < 7; i++) { const w = i % 2 ? 0.008 : 0.014; for (const s of [-1, 1]) box(m('trim'), xf([s * (0.012 + w / 4), -0.02 + i * 0.0125, Math.sqrt(0.0324 ** 2 - (0.012 + w / 4) ** 2)], [0, s * 0.4, 0]), [w / 2, 0.0012, 0.0008], sk); }
  },
});

reg({
  id: 'pipette',
  label: 'Pipette',
  about: 'A laboratory pipette, held as a dagger point down: the plunger under the thumb, the finger hook over the fist, the grip in it and its tip 19 cm down past the little finger (-Y), a drop at the end of it that is a mesh of its own (`pipette_glow`). `Drip` lets a drop fall into what the other hand has.',
  kind: 'tool',
  ...filed('modern scifi'),
  channels: { main: { label: 'Body', color: '#e9ecee', kind: 'plastic' }, trim: { label: 'Plunger & band', color: '#2f6fb0', kind: 'plastic' }, tip: { label: 'Tip', color: '#dfe9ec', kind: 'glass', opacity: 0.55 }, glow: { label: 'Drop', color: '#3f8fd0', kind: 'glow' } },
  grip: 'handle',
  thick: 0.029,
  moves: { plunger: { about: 'the plunger, pressed home', at: [0, 0.075, 0], slide: [0, -0.014, 0] } },
  build({ m, part, sk, worn }) {
    lathe(m('main'), [[0, 0.062], [0.0105, 0.061], [0.0125, 0.054], [0.0145, 0.04], [0.0135, 0], [0.0145, -0.035], [0.0115, -0.05], [0.0075, -0.062], [0.006, -0.115], [0.0042, -0.12]], FLAT, sk, { cols: 12 });
    sweep(m('main'), [v3(0, 0.052, 0.008), v3(0, 0.0555, 0.024), v3(0, 0.049, 0.036)], (f): [number, number] => [0.0036, 0.0085 - 0.002 * f], sk, { cols: 6, caps: true, up: v3(0, 1, 0) });
    box(m('trim'), xf([0, 0.028, 0.0142]), [0.0135, 0.016, 0.002], sk); rod(m('trim'), sk, 0.0128, -0.052, -0.047);
    const p = part('plunger')('trim'); rod(p, sk, 0.0036, 0.058, 0.08); lathe(p, [[0.0036, 0.078], [0.0085, 0.079], [0.0085, 0.084], [0.007, 0.086], [0, 0.086]], FLAT, sk, { cols: 10 });
    lathe(m('tip'), [[0.0055, -0.108], [0.0046, -0.135], [0.0017, worn >= 3 ? -0.165 : -0.189], [0, worn >= 3 ? -0.165 : -0.189]], FLAT, sk, { cols: 8 }); if (worn < 3) ball(m('glow'), xf([0, -0.1925, 0], [0, 0, 0], [0.0026, 0.0034, 0.0026]), sk, { rows: 5, cols: 7 });
  },
  spots: () => ({ tip: [0, -0.19, 0] as [number, number, number] }),
});

/** The microscope on its table: where the eye is put, and where the wheel that brings it into focus is, over its foot. */
export const MICROSCOPE = { eye: [0, 0.372, -0.142] as [number, number, number], wheel: [-0.052, 0.128, 0.042] as [number, number, number], tilt: 32 };
reg({
  id: 'microscope',
  label: 'Microscope',
  about: 'A microscope that stands on a table, 38 cm high: a horseshoe foot, an arm, a stage with a glass slide on it and a mirror under it, a tube leaning to whoever looks (-Z) with its eyepiece 37 cm over the table, a wheel at each side. Its origin is the middle of its foot. `Peer`.',
  kind: 'stand',
  ...filed('sail-modern scifi'),
  channels: { main: { label: 'Stand', color: '#23282d', kind: 'metal' }, brass: { label: 'Tube & wheels', color: '#c9a03c', kind: 'metal' }, glass: { label: 'Slide & mirror', color: '#cfe0e4', kind: 'glass' }, trim: { label: 'Specimen', color: '#b0453a', kind: 'felt' } },
  grip: 'item',
  tall: 0.38,
  moves: { wheel: { about: 'the wheels at its sides, turned to bring it into focus', at: [0, 0.128, 0.042], turn: [120, 0, 0] } },
  build({ m, part, sk, worn }) {
    const { eye, wheel } = MICROSCOPE, a = MICROSCOPE.tilt * DEG, axis = v3(0, Math.cos(a), -Math.sin(a)), top = v3(...eye);
    // the foot: a horseshoe open to the one who looks; the pillar and the bent arm at its back
    sweep(m('main'), [v3(-0.068, 0.012, -0.085), v3(-0.072, 0.012, 0), v3(-0.045, 0.012, 0.062), v3(0, 0.012, 0.078), v3(0.045, 0.012, 0.062), v3(0.072, 0.012, 0), v3(0.068, 0.012, -0.085)], (): [number, number] => [0.012, 0.021], sk, { cols: 6, caps: true, up: v3(0, 1, 0) });
    sweep(m('main'), [v3(0, 0.015, 0.06), v3(0, 0.07, 0.058), v3(0, 0.13, 0.058), v3(0, 0.185, 0.068), v3(0, 0.235, 0.058), v3(0, 0.268, 0.022), v3(0, 0.282, -0.03)], (f): [number, number] => [0.0165 - 0.003 * f, 0.0135], sk, { cols: 8, caps: true, up: v3(1, 0, 0) });
    // the stage across the front of it, a slide under two clips, the mirror on its fork
    box(m('main'), xf([0, 0.122, 0.0], [0, 0, 0]), [0.112, 0.01, 0.1], sk); box(m('glass'), xf([0, 0.1285, -0.008]), [0.076, 0.0026, 0.026], sk); box(m('trim'), xf([0, 0.1302, -0.008]), [0.013, 0.0012, 0.013], sk);
    for (const s of [-1, 1]) sweep(m('brass'), [v3(s * 0.034, 0.128, 0.034), v3(s * 0.03, 0.1345, 0.012), v3(s * 0.024, 0.1312, -0.008)], (): [number, number] => [0.0009, 0.0042], sk, { cols: 4, caps: true, up: v3(0, 1, 0) });
    lathe(m('brass'), [[0.0255, 0], [0.0275, 0.004], [0.0255, 0.007], [0, 0.007]], along(v3(0, 0.058, -0.006), v3(0, 1, -0.6)), sk, { cols: 16 }); lathe(m('glass'), [[0.0245, 0.0085], [0, 0.0062]], along(v3(0, 0.058, -0.006), v3(0, 1, -0.6)), sk, { cols: 16 }); sweep(m('brass'), [v3(0, 0.056, 0), v3(0, 0.064, 0.05)], 0.0045, sk, { cols: 5 });
    // the tube down its slant from the eyepiece to the nose with its three lenses over the slide
    const low = top.clone().addScaledVector(axis, -0.212), T = along(low, axis);
    lathe(m('brass'), [[0, 0], [0.0215, 0.002], [0.0215, 0.014], [0.0165, 0.02], [0.0165, 0.142], [0.0145, 0.146], [0.0145, 0.188], [0.0172, 0.191], [0.0172, 0.206], [0.0145, 0.212], [0.0068, 0.212], [0, 0.206]], T, sk, { cols: 16 });
    lathe(m('main'), [[0.0168, 0.05], [0.0188, 0.052], [0.0188, 0.086], [0.0168, 0.088]], T, sk, { cols: 16 });
    const nose = low.clone().addScaledVector(axis, -0.004), foot = v3(0, 0.137, -0.008);
    for (const [d, L] of [[foot.clone().sub(nose), nose.distanceTo(foot)], [v3(0.75, -0.55, 0.35), 0.038], [v3(-0.75, -0.55, 0.35), 0.032]] as const) if (worn < 3 || d.x > -0.1) lathe(m('brass'), [[0.0098, -0.008], [0.0098, 0.006], [0.008, 0.01], [0.008, L * 0.72], [0.004, L], [0, L]], along(nose, d.clone().normalize()), sk, { cols: 12 });
    const w = part('wheel')('brass'); for (const s of [-1, 1]) { cyl(w, xf([s * 0.028, wheel[1], wheel[2]], [0, 0, 90 * DEG]), 0.0055, 0.0055, 0.03, sk, 8); lathe(w, [[0, 0.041], [0.019, 0.041], [0.021, 0.043], [0.021, 0.056], [0.019, 0.058], [0, 0.058]], along(v3(0, wheel[1], wheel[2]), v3(s, 0, 0)), sk, { cols: 16 }); for (let i = 0; i < 12; i++) { const q = (i / 12) * TAU; box(w, xf([s * 0.0495, wheel[1] + 0.0212 * Math.cos(q), wheel[2] + 0.0212 * Math.sin(q)], [q, 0, 0]), [0.012, 0.0024, 0.003], sk); } }
  },
  spots: () => ({ foot: [0, 0, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number], eye: MICROSCOPE.eye, wheel: MICROSCOPE.wheel }),
});

reg({
  id: 'specimenjar',
  label: 'Specimen jar',
  about: 'A glass jar with a sealed lid and a label, a pale curled creature hung in the spirits inside: held round its foot, 17 cm high, the creature 6 cm over the thumb. `Examine`; `Give`, `Take`.',
  kind: 'vessel',
  ...filed('sail-modern scifi | horror'),
  channels: { main: { label: 'Glass', color: '#d9e6da', kind: 'glass', opacity: 0.3 }, spirits: { label: 'Spirits', color: '#c9cf8a', kind: 'glass', opacity: 0.4 }, thing: { label: 'Creature', color: '#d8c4a4', kind: 'leather' }, cap: { label: 'Lid', color: '#2a2521', kind: 'plastic' }, label: { label: 'Label', color: '#e9dfc4', kind: 'felt' } },
  grip: 'handle',
  thick: 0.066,
  build({ m, sk, worn }) {
    lathe(m('main'), [[0, -0.045], [0.031, -0.045], [0.0335, -0.041], [0.0335, 0.092], [0.029, 0.101], [0.029, 0.106], [0.027, 0.106], [0.0315, 0.09], [0.0315, -0.04], [0, -0.042]], FLAT, sk, { cols: 20 });
    lathe(m('spirits'), [[0, -0.041], [0.0308, -0.0395], [0.0308, 0.084], [0, 0.0845]], FLAT, sk, { cols: 18 });
    lathe(m('cap'), [[0.0265, 0.1], [0.032, 0.103], [0.0335, 0.107], [0.0335, 0.116], [0.03, 0.12], [0.008, 0.122], [0.0085, 0.128], [0, 0.13]], FLAT, sk, { cols: 20 }); if (worn < 2) rod(m('label'), sk, 0.0312, 0.0985, 0.1045);
    wrapped(m('label'), sk, 0.0336, -0.027, 0.03, 0.042); for (const [y, w] of [[-0.004, 0.026], [-0.011, 0.03], [-0.018, 0.02]]) wrapped(m('cap'), sk, 0.0342, y, 0.0017, w);
    // it hangs curled: a back in a spiral, a head, small limbs
    const spine = arc(0, 0.052, 0.0165, 110, 430, 12).map(([z, y], i) => v3(0.002 * Math.sin(i), y - i * 0.0016, z * (1 - i * 0.045))); sweep(m('thing'), spine, (f) => 0.0088 * Math.sin(Math.PI * Math.min(1, 0.28 + f * 0.72)) ** 0.7 + 0.0008, sk, { cols: 8, caps: true });
    ball(m('thing'), xf([0, spine[0].y - 0.004, spine[0].z + 0.0075], [0.5, 0, 0], [0.0088, 0.0098, 0.0112]), sk, { rows: 7, cols: 10 }); for (const s of [-1, 1]) { ball(m('cap'), xf([s * 0.0064, spine[0].y - 0.0035, spine[0].z + 0.0132]).multiply(round(0.0019)), sk, { rows: 4, cols: 6 }); for (const i of [3, 7]) sweep(m('thing'), [spine[i], spine[i].clone().add(v3(s * 0.011, -0.002, 0.003)), spine[i].clone().add(v3(s * 0.012, -0.013, 0.006))], (f) => 0.0026 - 0.001 * f, sk, { cols: 5, caps: true }); }
  },
});

reg({
  id: 'tweezers',
  label: 'Tweezers',
  about: 'A pair of steel tweezers 11 cm long, pinched, their points down 5 cm under the fingertips (-Y), a splinter between them. `Sew`: into the cloth or the wound, and what was in it drawn out; `Give`, `Take`.',
  kind: 'tool',
  ...filed('ancient medieval-modern scifi'),
  channels: { main: { label: 'Steel', color: '#c3cad0', kind: 'metal' }, trim: { label: 'Splinter', color: '#6e4a2a', kind: 'plastic' } },
  grip: 'item',
  pinch: true,
  build({ m, sk, worn }) {
    for (const s of [-1, 1]) sweep(m('main'), [v3(0, 0.062, 0), v3(s * 0.0024, 0.045, 0), v3(s * 0.0052, 0.01, 0), v3(s * 0.0044, -0.022, 0.0004), v3(s * (worn >= 3 ? 0.0036 : 0.0011), -0.051, 0.001)], (f): [number, number] => [0.0009, 0.0046 - 0.0036 * f * f], sk, { cols: 4, caps: true, up: v3(1, 0, 0) });
    box(m('main'), xf([0, 0.06, 0]), [0.0036, 0.008, 0.0092], sk); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) box(m('main'), xf([s * 0.0062, 0.004 + i * 0.004, 0]), [0.0008, 0.0014, 0.0078], sk);
    sweep(m('trim'), [v3(0.0002, -0.046, 0.001), v3(0, -0.062, 0.0015)], (f) => 0.0012 - 0.0008 * f, sk, { cols: 4, caps: true });
  },
});

reg({
  id: 'samplebag',
  label: 'Sample bag',
  about: 'A clear bag with a sealed top and a label, a leaf and some earth in it: its top edge in the fist, the bag hanging to +Z, 21 cm to its foot. `RaiseLantern` holds it up to look at; `CarryHung`, `Give`, `Take`.',
  kind: 'vessel',
  ...filed('modern scifi'),
  channels: { main: { label: 'Bag', color: '#e3eaec', kind: 'glass', opacity: 0.36 }, seal: { label: 'Seal', color: '#c4302a', kind: 'plastic' }, label: { label: 'Label', color: '#f2f2ec', kind: 'felt' }, earth: { label: 'Earth', color: '#6b4a30', kind: 'felt' }, leaf: { label: 'Leaf', color: '#5d8a3a', kind: 'felt' } },
  grip: 'handle',
  thick: 0.016,
  hangs: true,
  build({ m, sk, worn }) {
    const puff = [[-0.02, 0.0036], [0.03, 0.0044], [0.07, 0.009], [0.12, 0.0145], [0.17, 0.016], [0.2, 0.0105], [0.212, 0.002]];
    sweep(m('main'), puff.map(([z]) => v3(0, 0, z)), (f) => { const i = f * (puff.length - 1), k = Math.min(puff.length - 2, Math.floor(i)); return [lerp(puff[k][1], puff[k + 1][1], i - k), 0.0715 - 0.006 * Math.max(0, f - 0.8) * 5] as [number, number]; }, sk, { cols: 14, caps: true, up: v3(1, 0, 0) });
    for (const x of [-1, 1]) box(m('seal'), xf([x * 0.0058, 0, 0.034]), [0.0022, 0.138, 0.0068], sk);
    box(m('label'), xf([-0.0125, 0, 0.098], [0, 0.06, 0]), [0.0012, 0.078, 0.046], sk); for (const [z, w] of [[0.084, 0.05], [0.096, 0.06], [0.108, 0.036]]) box(m('seal'), xf([-0.0134, 0.004, z], [0, 0.06, 0]), [0.0008, w, 0.0024], sk);
    ball(m('earth'), xf([0, 0.004, 0.19], [0, 0, 0], [0.0125, 0.052, 0.0155]), sk, { rows: 6, cols: 12 }); if (worn < 3) { cut(m('leaf'), sk, [[-0.03, 0], [-0.014, 0.013], [0.01, 0.0135], [0.033, 0], [0.01, -0.0135], [-0.014, -0.013]], 0.0016, { m: xf([0.0065, -0.008, 0.15], [0.5, 90 * DEG, 0]) }); }
  },
});

reg({
  id: 'astrolabe',
  label: 'Astrolabe',
  about: 'A brass astrolabe 16 cm across hung from the finger by its ring: a plate cut into a star map over a disc of circles, and a rule turning on it: it hangs to +Z, its middle 14 cm under the fist, its face to -X. `RaiseLantern` holds it up at the eye; `CarryHung`.',
  kind: 'tool',
  ...filed('medieval-sail mideast mediterranean | fantasy'),
  channels: { main: { label: 'Disc', color: '#b98f3a', kind: 'metal' }, map: { label: 'Star map', color: '#dcb85a', kind: 'metal' }, trim: { label: 'Rule & rings', color: '#8a6526', kind: 'metal' } },
  grip: 'handle',
  thick: 0.012,
  hangs: true,
  moves: { rule: { about: 'the rule across its face, turned to the star', at: [0, 0, 0.14], turn: [70, 0, 0] } },
  build({ m, part, sk, worn }) {
    const Z = 0.14, R = 0.08, F = xf([0, 0, Z], [0, 0, 90 * DEG]); // the disc's own +Y turned to -X
    sweep(m('trim'), circle(0, 0, 0.017, 14).map(([a, b]) => v3(0, a, 0.0112 + b)), 0.0026, sk, { closed: true, cols: 5 }); sweep(m('trim'), circle(0, 0, 0.0085, 10).map(([a, b]) => v3(a, 0, 0.0335 + b)), 0.0021, sk, { closed: true, cols: 5 });
    cut(m('main'), sk, [[-0.02, 0.062], [0.02, 0.062], [0.012, 0.05], [0.005, 0.04], [-0.005, 0.04], [-0.012, 0.05]].map(([y, z]) => [z, y] as [number, number]), 0.006, { m: EDGE });
    lathe(m('main'), [[0, -0.003], [R, -0.003], [R + 0.001, 0], [R, 0.0046], [R - 0.0105, 0.0046], [R - 0.0112, 0.001], [0, 0.001]], F, sk, { cols: 36 });
    for (let i = 0; i < 36; i++) { const a = (i / 36) * TAU; box(m('trim'), F.clone().multiply(xf([(R - 0.0053) * Math.cos(a), 0.0048, (R - 0.0053) * Math.sin(a)], [0, -a, 0])), [i % 3 ? 0.0045 : 0.0085, 0.0008, 0.001], sk); }
    const onF = (x: number, y: number, z: number) => v3(x, y, z).applyMatrix4(F), ringOn = (cx: number, r: number, w = 0.0018) => sweep(m('map'), circle(0, 0, r, 28).map(([a, b]) => onF(cx + a, 0.0024, b)), (): [number, number] => [0.001, w], sk, { closed: true, cols: 4, up: v3(-1, 0, 0) });
    for (const [c, r] of [[0, 0.066], [0, 0.034], [0.019, 0.046], [0, 0.012]]) ringOn(c, r);
    for (const a of [0, 90, 180, 270]) sweep(m('map'), [onF(0.012 * Math.cos(a * DEG), 0.0024, 0.012 * Math.sin(a * DEG)), onF(0.066 * Math.cos(a * DEG), 0.0024, 0.066 * Math.sin(a * DEG))], (): [number, number] => [0.001, 0.0016], sk, { cols: 4, up: v3(-1, 0, 0) });
    for (const [a, r] of [[25, 0.05], [65, 0.044], [118, 0.053], [150, 0.026], [205, 0.05], [245, 0.045], [300, 0.054], [335, 0.027]]) cut(m('map'), sk, [[-0.0035, 0], [0, 0.0135], [0.0035, 0]], 0.0014, { m: F.clone().multiply(xf([r * Math.cos(a * DEG), 0.0024, r * Math.sin(a * DEG)], [90 * DEG, 0, a * DEG])) });
    const ru = part('rule'); box(ru('trim'), F.clone().multiply(xf([0, 0.0062, 0], [0, 0.6, 0])), [worn >= 3 ? 0.09 : 0.152, 0.0018, 0.0085], sk); lathe(ru('map'), [[0.0062, 0.005], [0.0062, 0.0098], [0.003, 0.0125], [0, 0.0125]], F, sk, { cols: 10 });
    for (const s of worn >= 3 ? [1] : [-1, 1]) box(ru('trim'), F.clone().multiply(xf([0, 0, 0], [0, 0.6, 0])).multiply(xf([s * 0.05, 0.0115, 0])), [0.002, 0.0095, 0.0085], sk);
  },
});

reg({
  id: 'measuringrod',
  label: 'Measuring rod',
  about: 'A surveyor\'s rod 2 m long, painted in red and white hands with a figure mark at every half, its foot shod with iron: held upright like a staff, the foot 1 m under the fist. `BearStandard`, `StaffStrike`.',
  kind: 'tool',
  ...filed('ancient medieval-modern nile'),
  channels: { main: { label: 'White', color: '#ece8dc', kind: 'plastic' }, paint: { label: 'Red', color: '#b8342c', kind: 'plastic' }, trim: { label: 'Marks', color: '#26221e', kind: 'plastic' }, metal: { label: 'Shoe', color: '#6f7478', kind: 'metal' } },
  grip: 'handle',
  thick: 0.034,
  build({ m, sk, worn }) {
    const from = -1, top = worn >= 3 ? 0.8 : 1;
    for (let i = 0; i < 20; i++) { const y0 = from + i * 0.1; if (y0 >= top - 0.01) continue; rod(m(i % 2 ? 'paint' : 'main'), sk, 0.0168, y0, y0 + 0.1, { segs: 8 }); box(m('trim'), xf([0, y0 + 0.05, 0.0164]), [0.011, 0.0032, 0.0016], sk); }
    for (const y of [-0.5, 0, 0.5]) for (const s of [-1, 1]) box(m('trim'), xf([0, y + s * 0.006, 0.0164], [0, 0, s * 0.7]), [0.014, 0.0032, 0.002], sk);
    lathe(m('metal'), [[0, from - 0.012], [0.01, from - 0.01], [0.019, from], [0.019, from + 0.04], [0.0168, from + 0.043]], FLAT, sk, { cols: 10 }); lathe(m('metal'), [[0.0168, top - 0.016], [0.0188, top - 0.014], [0.0188, top + 0.002], [0, top + 0.005]], FLAT, sk, { cols: 10 });
  },
  spots: () => ({ foot: [0, -1.012, 0] as [number, number, number] }),
});

reg({
  id: 'callipers',
  label: 'Callipers',
  about: 'A pair of brass and steel callipers, 24 cm long: the hinge and its grip in the fist, two bowed legs out past the thumb to points that stand 5 cm apart (+X and -X), an arc with a screw across them. `Examine` holds them up to a thing; `Give`, `Take`.',
  kind: 'tool',
  ...filed('ancient medieval-modern'),
  channels: { main: { label: 'Legs', color: '#aeb5bb', kind: 'metal' }, brass: { label: 'Hinge & arc', color: '#c9a03c', kind: 'metal' } },
  grip: 'handle',
  thick: 0.018,
  build({ m, sk, worn }) {
    lathe(m('brass'), [[0, -0.05], [0.007, -0.049], [0.0085, -0.042], [0.0062, -0.034], [0.0085, -0.02], [0.0082, 0.02], [0.0062, 0.026]], FLAT, sk, { cols: 10 });
    for (const z of [-1, 1]) cyl(m('brass'), xf([0, 0.036, z * 0.004], [90 * DEG, 0, 0]), 0.0145, 0.0145, 0.004, sk, 16); cyl(m('brass'), xf([0, 0.036, 0], [90 * DEG, 0, 0]), 0.005, 0.005, 0.018, sk, 8);
    for (const s of [-1, 1]) sweep(m('main'), [v3(s * 0.003, 0.036, 0), v3(s * 0.03, 0.07, 0), v3(s * 0.05, 0.115, 0), v3(s * 0.045, 0.16, 0), v3(s * (worn >= 3 && s > 0 ? 0.036 : 0.026), 0.19, 0)], (f): [number, number] => [0.0062 - 0.004 * f, 0.0032 - 0.001 * f], sk, { cols: 5, caps: true, up: v3(0, 0, 1) });
    sweep(m('brass'), arc(0, 0.036, 0.075, 48, 132, 10).map(([x, y]) => v3(x, y, 0.0045)), (): [number, number] => [0.0042, 0.0014], sk, { cols: 4, caps: true, up: v3(0, 0, 1) }); if (worn < 2) cyl(m('brass'), xf([0.043, 0.098, 0.008], [90 * DEG, 0, 0]), 0.0055, 0.0055, 0.008, sk, 9);
  },
});

/** The blackboard: the middle of it over its foot, how wide and high it is, and where the three words are that are written on it (left to right as they are read, from the one who writes). */
export const BLACKBOARD = { mid: 1.45, wide: 1.3, high: 0.86, line: 1.5, words: [[-0.36, 0.25], [-0.04, 0.25], [0.25, 0.2]] as const };
reg({
  id: 'blackboard',
  label: 'Blackboard',
  about: 'A slate board in a wooden frame on two legs with cross feet, 1.3 m wide, its middle 1.45 m up and its face to whoever writes (-Z), a ledge with a rag on it: some sums and a drawing in the upper corner stay on it, and three words that are written while one looks (`word1`, `word2`, `word3`, each a part of it that is not there before). `ChalkUp`.',
  kind: 'stand',
  ...filed('sail-modern'),
  channels: { main: { label: 'Slate', color: '#2c3a36', kind: 'plastic' }, frame: { label: 'Frame', color: '#8a6238', kind: 'plastic' }, chalk: { label: 'Chalk', color: '#eceae0', kind: 'felt', ink: false }, rag: { label: 'Rag', color: '#b8a888', kind: 'cloth' } },
  grip: 'item',
  tall: 1.92,
  moves: Object.fromEntries(BLACKBOARD.words.map(([x], i) => [`word${i + 1}`, { about: `word ${i + 1} of the line that is written, there once it has been`, at: [-x, BLACKBOARD.line, -0.02] as [number, number, number], loose: true as const }])),
  build({ m, part, sk, worn }) {
    const { mid: Y, wide: W, high: H, line, words } = BLACKBOARD, F = -0.0135, hw = W / 2, hh = H / 2;
    box(m('main'), xf([0, Y, 0]), [W, H, 0.024], sk);
    for (const s of [-1, 1]) { box(m('frame'), xf([0, Y + s * (hh + 0.02), 0]), [W + 0.1, 0.042, 0.04], sk); box(m('frame'), xf([s * (hw + 0.022), Y, 0]), [0.046, H, 0.04], sk); box(m('frame'), xf([s * (hw + 0.022), (Y - hh) / 2, 0.0]), [0.046, Y - hh, 0.036], sk); box(m('frame'), xf([s * (hw + 0.022), 0.025, 0]), [0.05, 0.05, 0.56], sk); for (const z of [-1, 1]) sweep(m('frame'), [v3(s * (hw + 0.022), 0.05, z * 0.22), v3(s * (hw + 0.022), 0.34, z * 0.012)], 0.013, sk, { cols: 5 }); }
    box(m('frame'), xf([0, 0.3, 0]), [W, 0.04, 0.026], sk); box(m('frame'), xf([0, Y - hh - 0.03, -0.045]), [W * 0.9, 0.014, 0.07], sk); box(m('frame'), xf([0, Y - hh - 0.02, -0.079]), [W * 0.9, 0.022, 0.008], sk);
    ball(m('rag'), xf([-0.36, Y - hh - 0.008, -0.048], [0, 0.3, 0], [0.07, 0.018, 0.026]), sk, { rows: 6, cols: 10 }); for (const x of [0.2, 0.27]) cyl(m('chalk'), xf([x, Y - hh - 0.0185, -0.05], [0, 0.3 + x, 90 * DEG]), 0.0048, 0.0048, x > 0.25 ? 0.03 : 0.055, sk, 6);
    // chalk marks: strokes in the plane of the board, x to the right of the one who reads it
    const on = (x: number, y: number) => v3(-x, y, F), stroke = (s: ReturnType<typeof m>, pts: [number, number][], w = 0.0034) => sweep(s, pts.map(([x, y]) => on(x, y)), (): [number, number] => [0.0008, w], sk, { cols: 4, up: v3(0, 0, -1), caps: true });
    const c = m('chalk');
    // what was there before: a triangle with its height, a circle, two lines of sums, a line ruled under them
    stroke(c, [[0.28, 1.63], [0.55, 1.63], [0.4, 1.82], [0.28, 1.63]]); stroke(c, [[0.4, 1.82], [0.4, 1.63]], 0.0022); stroke(c, circle(0, 0, 0.055, 16).map(([a, b]) => [0.14 + a, 1.72 + b] as [number, number]).concat([[0.195, 1.72]]));
    for (const [row, n] of [[1.8, 7], [1.72, 6]]) for (let i = 0; i < n; i++) { const x = -0.55 + i * 0.072; if (i % 3 === 2) { stroke(c, [[x - 0.012, row], [x + 0.012, row]]); if (i % 2) stroke(c, [[x, row - 0.012], [x, row + 0.012]]); else stroke(c, [[x - 0.012, row - 0.011], [x + 0.012, row - 0.011]]); } else if (i % 2) stroke(c, [[x - 0.012, row + 0.02], [x + 0.012, row + 0.02], [x, row - 0.022]]); else stroke(c, arc(x, row, 0.018, 60, 380, 9)); }
    if (worn < 2) stroke(c, [[-0.58, 1.655], [-0.08, 1.665]], 0.0026);
    // the words: joined hands that rise and fall, each its own
    words.forEach(([x, w], i) => { const s = part(`word${i + 1}`)('chalk'), n = 22; stroke(s, Array.from({ length: n + 1 }, (_, k) => { const f = k / n, tallAt = [3, 13, 8][i], up = Math.abs(k - tallAt) < 1.5 ? 0.034 : 0; return [x - w / 2 + f * w + 0.006 * Math.sin(k * 1.9 + i), line + 0.0155 * Math.sin(k * (1.55 + i * 0.12)) + up] as [number, number]; }), 0.003); if (i === 2) stroke(s, [[x + w / 2 + 0.012, line - 0.014], [x + w / 2 + 0.018, line - 0.014]], 0.004); });
  },
  spots: () => ({ foot: [0, 0, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number] }),
});

reg({
  id: 'pointer',
  label: 'Pointer',
  about: 'A teacher\'s stick: a tapered cane with a turned grip in the fist and a rubber tip 78 cm out past the thumb. `Point`, `Conduct`; `Lecture`.',
  kind: 'tool',
  ...filed('medieval-modern'),
  channels: { main: { label: 'Cane', color: '#b98a50', kind: 'plastic' }, grip: { label: 'Grip', color: '#5a3b24', kind: 'plastic' }, trim: { label: 'Tip & band', color: '#d8d2c2', kind: 'rubber' } },
  grip: 'handle',
  thick: 0.019,
  build({ m, sk, worn }) {
    lathe(m('grip'), [[0, -0.075], [0.0085, -0.073], [0.0105, -0.062], [0.0085, -0.05], [0.0098, 0], [0.0085, 0.048], [0.0068, 0.055]], FLAT, sk, { cols: 9 }); rod(m('trim'), sk, 0.0078, 0.05, 0.057);
    const end = worn >= 3 ? 0.6 : 0.765; sweep(m('main'), [v3(0, 0.05, 0), v3(0, 0.4, 0.002), v3(0, end, 0)], (f) => 0.0062 - 0.003 * f, sk, { cols: 7, caps: true }); if (worn < 3) lathe(m('trim'), [[0.0036, 0.755], [0.0048, 0.758], [0.0046, 0.778], [0, 0.782]], FLAT, sk, { cols: 8 });
  },
});

reg({
  id: 'biocanister',
  label: 'Bio-sample canister',
  about: 'A white steel canister 34 cm high for what must be kept cold, a window in it on three lit tubes, a dial, and a stripe of warning round its foot: hung from the fist by the bar over its lid, to +Z. The light is a mesh of its own (`biocanister_glow`). `CarryHung`.',
  kind: 'load',
  ...filed('modern scifi | horror'),
  channels: { main: { label: 'Shell', color: '#dfe3e4', kind: 'metal' }, dark: { label: 'Lid & rubber', color: '#2b3034', kind: 'rubber' }, warn: { label: 'Warning', color: '#e0a52a', kind: 'plastic' }, glow: { label: 'Samples', color: '#5fe08a', kind: 'glow' }, metal: { label: 'Clamps & bar', color: '#9aa3aa', kind: 'metal' } },
  grip: 'handle',
  thick: 0.024,
  hangs: true,
  build({ m, sk, hand, worn }) {
    const at = xf([0, 0, 0.34], [-90 * DEG, 0, 0]), put = (p: [number, number, number], r: [number, number, number] = [0, 0, 0]) => at.clone().multiply(xf(p, r)), R = 0.082; // standing: its foot at 0, up
    lathe(m('main'), [[0, 0.002], [R - 0.004, 0.002], [R, 0.01], [R, 0.225], [R - 0.004, 0.232], [0, 0.232]], at, sk, { cols: 26 });
    lathe(m('dark'), [[R - 0.006, 0], [R + 0.005, 0.002], [R + 0.005, 0.018], [R, 0.02]], at, sk, { cols: 26 }); lathe(m('dark'), [[R - 0.004, 0.228], [R + 0.006, 0.231], [R + 0.006, 0.252], [R - 0.012, 0.262], [0, 0.265]], at, sk, { cols: 26 });
    for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; box(m(i % 2 ? 'warn' : 'dark'), put([(R + 0.0008) * Math.cos(a), 0.042, (R + 0.0008) * Math.sin(a)], [0, -a, 0.0]), [0.002, 0.024, 0.0326], sk); }
    // the window, to the side: a dark frame, three tubes lit in it
    box(m('dark'), put([-R + 0.004, 0.142, 0]), [0.018, 0.112, 0.084], sk); for (const z of [-0.024, 0, 0.024]) { cyl(m('glow'), put([-R - 0.0045, 0.138, z]), 0.0068, 0.0068, 0.076 - (worn >= 2 && z > 0 ? 0.04 : 0), sk, 9); cyl(m('metal'), put([-R - 0.0045, 0.184, z]), 0.0076, 0.0076, 0.012, sk, 9); }
    cyl(m('metal'), put([R + 0.002, 0.17, 0], [0, 0, 90 * DEG]), 0.021, 0.021, 0.009, sk, 16); cyl(m('main'), put([R + 0.0068, 0.17, 0], [0, 0, 90 * DEG]), 0.0175, 0.0175, 0.002, sk, 16); box(m('warn'), put([R + 0.0085, 0.174, 0.003], [0.7, 0, 0]), [0.0014, 0.014, 0.0026], sk);
    for (const s of [-1, 1]) { box(m('metal'), put([0, 0.226, s * (R + 0.007)]), [0.028, 0.052, 0.009], sk); sweep(m('metal'), [v3(0, 0.335, s * 0.05), v3(0, 0.33, s * 0.058), v3(0, 0.256, s * 0.062)].map((q) => q.applyMatrix4(at)), 0.0062, sk, { cols: 6 }); }
    cyl(m('dark'), xf([0, 0, 0]), 0.0118 * hand, 0.0118 * hand, 0.1, sk, 9);
  },
});
