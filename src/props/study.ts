import { Matrix4, Vector3 } from 'three';
import { sweep } from '../core/builder';
import { clamp, DEG, TAU } from '../core/math';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { cut, EDGE, reg, rod } from './base';
import { BOTTLE } from './house';
import { filed } from '../parts/worlds';

// Medicine and study: what a healer, a surgeon, an alchemist and somebody on the trail of something have in the hand.

const GLASS = { label: 'Glass', color: '#cfe0e0', kind: 'glass', opacity: 0.4 } as const;
/** A ring of `n` points about the Y axis at a height: a cord round a neck. */
const ringY = (r: number, y: number, n = 10) => Array.from({ length: n }, (_, i) => new Vector3(r * Math.cos((i / n) * TAU), y, r * Math.sin((i / n) * TAU)));

/** The magnifying glass: the middle of its lens, which `Examine` turns to the eye, and how wide the lens is. */
export const MAGNIFIER = { face: [0, 0.098, 0] as [number, number, number], r: 0.04 };
/** The syringe: how far past the grip the point of its needle is. */
export const SYRINGE = { tip: 0.118 };

reg({
  id: 'magnifier',
  label: 'Magnifying glass',
  about: 'A round lens 8 cm across in a brass ring on a turned handle, the lens above the thumb and facing +Z. `Examine` holds it up before the eye and looks through it.',
  kind: 'tool',
  ...filed('sail-modern'),
  channels: { handle: { label: 'Handle', color: '#4a3524', kind: 'plastic' }, trim: { label: 'Ring', color: '#c29a45', kind: 'metal' }, main: { ...GLASS, label: 'Lens' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const g = 0.0125 * hand, [, C] = MAGNIFIER.face, R = MAGNIFIER.r;
    lathe(m('handle'), [[0, -0.07], [g * 0.8, -0.066], [g, -0.04], [g * 0.9, 0], [g * 0.7, 0.04], [g * 0.5, 0.048]], new Matrix4(), sk, { cols: 8 });
    lathe(m('trim'), [[g * 0.5, 0.044], [g * 0.75, 0.047], [g * 0.75, 0.054], [0.004, 0.058]], new Matrix4(), sk, { cols: 8 });
    sweep(m('trim'), Array.from({ length: 18 }, (_, i) => new Vector3((R + 0.002) * Math.cos((i / 18) * TAU), C + (R + 0.002) * Math.sin((i / 18) * TAU), 0)), 0.0036, sk, { closed: true, cols: 5 });
    // (the lens is turned about the line through its middle, to +Z)
    lathe(m('main'), [[0, -0.004], [R * 0.7, -0.003], [R, 0], [R * 0.7, 0.003], [0, 0.004]], xf([0, C, 0], [90 * DEG, 0, 0]), sk, { cols: 14 });
    // a crack across a lens that was dropped
    if (worn >= 2) box(m('trim'), xf([0.006, C + 0.004, 0.0042], [0, 0, 0.7]), [R * 1.5, 0.0012, 0.0008], sk);
  },
});

reg({
  id: 'testtube',
  label: 'Test tube',
  about: 'A glass tube 15 cm long with a round foot, in the fist by its middle, what is in it a mesh of its own (`testtube_glow`). `Examine` holds it up to the light.',
  kind: 'vessel',
  ...filed('modern scifi wasteland'),
  channels: { main: GLASS, glow: { label: 'What is in it', color: '#6fd06a', kind: 'glass' }, trim: { label: 'Stopper', color: '#b08a56', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    const r = 0.0088, I = new Matrix4();
    lathe(m('main'), [[0, -0.075], [r * 0.7, -0.072], [r, -0.064], [r, 0.07], [r + 0.0022, 0.072], [r + 0.0022, 0.075], [r - 0.001, 0.075]], I, sk, { cols: 10 });
    const top = worn >= 3 ? -0.05 : worn >= 2 ? -0.02 : 0.02;
    lathe(m('glow'), [[0, -0.072], [r * 0.6, -0.07], [r - 0.0014, -0.063], [r - 0.0014, top], [0, top]], I, sk, { cols: 8 });
    if (worn < 2) cyl(m('trim'), xf([0, 0.078, 0]), r + 0.001, r - 0.0016, 0.014, sk, 8);
  },
});

reg({
  id: 'labflask',
  label: 'Flask',
  about: 'A cone of glass with a flat foot and a straight neck, held by the neck as the `bottle` is, its mouth 10 cm out past the thumb; what is in it a mesh of its own (`labflask_glow`). `Examine` (swirled against the light), `Swig`.',
  kind: 'vessel',
  ...filed('renaissance-modern scifi wasteland'),
  channels: { main: GLASS, glow: { label: 'What is in it', color: '#4f8fd6', kind: 'glass' }, lines: { label: 'Marks', color: '#e9edf0' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const M = BOTTLE.mouth, n = 0.0148 * clamp(hand, 0.9, 1.1), I = new Matrix4(), F = -0.15, W = 0.056;
    lathe(m('main'), [[0, F], [W - 0.006, F], [W, F + 0.008], [n, -0.045], [n, M - 0.008], [n + 0.004, M - 0.004], [n + 0.004, M], [n - 0.002, M]], I, sk, { cols: 14 });
    // (the cone narrows to the neck, so what is in it is as wide as the glass at its own level)
    const at = (y: number) => W - 0.003 - ((W - n) * (y - F - 0.008)) / (-0.045 - F - 0.008);
    const top = worn >= 3 ? F + 0.016 : worn >= 2 ? F + 0.035 : F + 0.058;
    lathe(m('glow'), [[0, F + 0.003], [W - 0.008, F + 0.003], [W - 0.003, F + 0.009], [at(top), top], [0, top]], I, sk, { cols: 12 });
    // the marks up one side, a long one every third
    for (let i = 0; i < 6; i++) {
      const y = F + 0.02 + i * 0.012;
      box(m('lines'), xf([0, y, at(y) + 0.0036], [-0.5, 0, 0]), [i % 3 ? 0.008 : 0.014, 0.0012, 0.0008], sk);
    }
  },
});

reg({
  id: 'medbottle',
  label: 'Medicine bottle',
  about: 'A small brown bottle with a paper label and a stopper, round in the fist, its mouth 10 cm out past the thumb as the `bottle` has it. `Swig`, `Examine`.',
  kind: 'vessel',
  ...filed('steam-modern wasteland'),
  channels: { main: { label: 'Glass', color: '#6a4424', kind: 'glass', opacity: 0.8 }, paint: { label: 'Label', color: '#e6dcc0' }, lines: { label: 'Writing', color: '#3a2a1c' }, trim: { label: 'Stopper', color: '#b08a56', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const M = BOTTLE.mouth, r = 0.02 * clamp(hand, 0.9, 1.1), n = 0.0095, I = new Matrix4();
    lathe(m('main'), [[0, -0.062], [r - 0.003, -0.062], [r, -0.057], [r, 0.04], [r * 0.8, 0.056], [n, 0.066], [n, M - 0.008], [n + 0.003, M - 0.006], [n + 0.003, M], [n - 0.002, M]], I, sk, { cols: 12 });
    // the label is on the half that faces out of the fist, and comes off with wear
    if (worn < 3) {
      lathe(m('paint'), [[r + 0.0006, -0.04], [r + 0.0006, 0.024]], xf([0, 0, 0], [0, -50 * DEG, 0]), sk, { cols: 8, arc: worn >= 2 ? [0, 1.4] : [0, 2.4] });
      for (let i = 0; i < 3; i++) box(m('lines'), xf([0, 0.012 - i * 0.014, r + 0.001]), [0.018 - i * 0.004, 0.003, 0.0008], sk);
    }
    if (worn < 2) cyl(m('trim'), xf([0, M + 0.005, 0]), n, n - 0.002, 0.016, sk, 8);
    sweep(m('trim'), ringY(n + 0.0012, M - 0.014), 0.0014, sk, { closed: true, cols: 4 });
  },
});

reg({
  id: 'syringe',
  label: 'Syringe',
  about: 'A glass barrel with a dose in it, a steel needle out past the thumb (its point 12 cm from the grip) and the plunger under the heel of the hand. `Inject` puts it into the other arm.',
  kind: 'tool',
  ...filed('modern scifi wasteland'),
  channels: { main: GLASS, glow: { label: 'Dose', color: '#e0c04a', kind: 'glass' }, trim: { label: 'Needle & plunger', color: '#b9c0c6', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    const r = 0.0082, I = new Matrix4();
    lathe(m('main'), [[r, -0.03], [r, 0.058], [0.003, 0.064]], I, sk, { cols: 10 });
    // the flange the fingers pull against, the rod, and the plate the thumb is on
    box(m('trim'), xf([0, -0.031, 0]), [0.034, 0.003, 0.016], sk);
    const back = worn >= 2 ? -0.045 : -0.07;
    rod(m('trim'), sk, 0.003, back, -0.03, { segs: 6 });
    cyl(m('trim'), xf([0, back - 0.002, 0]), 0.0095, 0.0095, 0.004, sk, 8);
    // (pushed home once it has been used: the dose is gone with the wear)
    const stop = worn >= 2 ? -0.004 : 0.02;
    cyl(m('trim'), xf([0, stop - 0.034, 0]), r - 0.0012, r - 0.0012, 0.006, sk, 8);
    if (worn < 3) lathe(m('glow'), [[0, stop - 0.03], [r - 0.0014, stop - 0.03], [r - 0.0014, 0.056], [0, 0.06]], I, sk, { cols: 8 });
    rod(m('trim'), sk, 0.0034, 0.062, 0.074, { segs: 6 });
    rod(m('trim'), sk, 0.0011, 0.074, SYRINGE.tip, { r1: 0.0004, segs: 5 });
  },
});

reg({
  id: 'scalpel',
  label: 'Scalpel',
  about: 'A flat steel handle and a small blade with a curved belly, its edge to +Z, 17 cm from end to point. `Slice`.',
  kind: 'tool',
  ...filed('steam-modern scifi'),
  channels: { handle: { label: 'Handle', color: '#8d9399', kind: 'metal' }, blade: { label: 'Blade', color: '#d0d6da', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk }) {
    rod(m('handle'), sk, 0.0048, -0.07, 0.055, { flat: 0.45, segs: 6 });
    // the grooves the fingers are on
    for (let i = 0; i < 4; i++) box(m('blade'), xf([0, 0.018 + i * 0.008, 0]), [0.0052, 0.002, 0.0098], sk);
    cut(m('blade'), sk, [[-0.004, 0.055], [0.004, 0.055], [0.008, 0.066], [0.0075, 0.084], [0.002, 0.096], [-0.004, 0.1]], 0.0012, { m: EDGE });
  },
});

reg({
  id: 'bandage',
  label: 'Bandage roll',
  about: 'A roll of linen bandage 5 cm wide with a hand of it loose and a pin through it, round in the fingers as the `apple` is. `Give`, `Take`.',
  kind: 'token',
  channels: { main: { label: 'Linen', color: '#e9e3d2', kind: 'cloth' }, trim: { label: 'Core & turns', color: '#b9a98a', kind: 'cloth' }, paint: { label: 'Pin', color: '#b9c0c6', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, worn }) {
    // (the roll lies across the palm, its ends to the thumb and the little finger)
    const at = xf([0.012, 0, 0.03]), R = 0.024, W = 0.05;
    cyl(m('main'), at, R, R, W, sk, 14);
    cyl(m('trim'), at, 0.007, 0.007, W + 0.002, sk, 8);
    // the turns of it, seen on the ends
    for (const y of [-1, 1]) for (const r of [0.012, 0.018]) sweep(m('trim'), ringY(r, (y * (W + 0.0006)) / 2).map((p) => p.applyMatrix4(at)), 0.0007, sk, { closed: true, cols: 3 });
    // the loose end: off the top of the roll and down over the fingers
    const tail = [[R, 0], [R + 0.002, 0.02], [R - 0.004, 0.04], [R - 0.016, 0.052 + (worn >= 2 ? 0.02 : 0)]].map(([z, x]) => new Vector3(x, 0, z).applyMatrix4(at));
    sweep(m('main'), tail, () => [W / 2 - 0.001, 0.0012], sk, { cols: 6 });
    // the pin that holds the roll shut, until it is in use
    box(m('paint'), at.clone().multiply(xf(worn >= 2 ? [-0.014, 0.016, R - 0.002] : [-0.012, 0, R + 0.0006], [0, 0.3, 0])), [0.003, 0.03, 0.0016], sk);
  },
});

reg({
  id: 'herbs',
  label: 'Bunch of herbs',
  about: 'Sprigs of a healing herb tied with a cord, the stems across the open hand and the leaves out past the fingers as the `flowers` lie. Dry and fewer as it wears. `Give`, `Take`.',
  kind: 'token',
  ...filed('prehistoric ancient medieval-steam wasteland'),
  channels: { leaf: { label: 'Leaves', color: '#6f8f4a', kind: 'felt' }, main: { label: 'Flower heads', color: '#b79ad0', kind: 'felt' }, trim: { label: 'Stems & cord', color: '#8a7447', kind: 'cloth' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const at = xf([-0.02, 0, 0.028], [0, 0, -90 * DEG]), put = (p: [number, number, number], r: [number, number, number] = [0, 0, 0], s: [number, number, number] | number = 1) => at.clone().multiply(xf(p, r, s));
    const n = worn >= 3 ? 3 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + 0.4, x = 0.03 * Math.cos(a), z = 0.02 * Math.sin(a), top = 0.2 - (i % 3) * 0.022;
      sweep(m('trim'), [new Vector3(x * 0.15, -0.08, z * 0.15), new Vector3(x * 0.3, 0.02, z * 0.3), new Vector3(x, top, z)].map((p) => p.applyMatrix4(at)), 0.0022, sk, { cols: 4 });
      // pairs of leaves up each sprig, and a spike of small flowers at its top
      for (let j = 0; j < (worn >= 2 ? 2 : 4); j++) {
        const f = 0.35 + j * 0.15, y = -0.08 + (top + 0.08) * f, sx = x * (0.3 + 0.7 * Math.max(0, f - 0.36) * 1.5), sz = z * (0.3 + 0.7 * Math.max(0, f - 0.36) * 1.5);
        for (const s of [-1, 1]) ball(m('leaf'), put([sx + s * 0.011, y + 0.006, sz], [0, a + j, -s * 0.9], [0.005, 0.016, 0.0022]), sk, { rows: 3, cols: 5 });
      }
      if (i % 2 === 0) ball(m('main'), put([x, top + 0.008, z], [0, 0, 0], [0.006, 0.016, 0.006]), sk, { rows: 4, cols: 6 });
    }
    cyl(m('trim'), put([0, 0, 0]), 0.0105, 0.009, 0.012, sk, 8);
  },
});

reg({
  id: 'handmirror',
  label: 'Hand mirror',
  about: 'An oval looking glass in a metal frame on a turned handle, the glass above the thumb and facing +Z (cracked once it has been dropped). `Examine` holds it up before the face.',
  kind: 'tool',
  ...filed('ancient medieval-modern'),
  channels: { handle: { label: 'Handle', color: '#6a3a4a', kind: 'plastic' }, trim: { label: 'Frame', color: '#c9a44a', kind: 'metal' }, main: { label: 'Glass', color: '#cfe0e6', kind: 'glass' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const g = 0.012 * hand, C = 0.115, RX = 0.045, RY = 0.058;
    lathe(m('handle'), [[0, -0.075], [g * 0.85, -0.07], [g, -0.04], [g * 0.85, 0.01], [g * 0.6, 0.045]], new Matrix4(), sk, { cols: 8 });
    lathe(m('trim'), [[g * 0.6, 0.043], [g * 0.85, 0.047], [0.005, 0.058]], new Matrix4(), sk, { cols: 8 });
    sweep(m('trim'), Array.from({ length: 20 }, (_, i) => new Vector3((RX + 0.002) * Math.cos((i / 20) * TAU), C + (RY + 0.002) * Math.sin((i / 20) * TAU), 0)), 0.0042, sk, { closed: true, cols: 5 });
    // the glass, and its back
    lathe(m('main'), [[0, 0.0016], [RX, 0.0016], [RX, 0.003], [0, 0.0036]], xf([0, C, 0], [90 * DEG, 0, 0], [1, 1, RY / RX]), sk, { cols: 16 });
    lathe(m('trim'), [[0, -0.003], [RX, -0.002], [RX, 0.0016], [0, 0.0016]], xf([0, C, 0], [90 * DEG, 0, 0], [1, 1, RY / RX]), sk, { cols: 16 });
    if (worn >= 2) for (const [x, y, a, l] of [[0.006, 0.01, 0.7, 0.07], [-0.012, -0.012, -0.5, 0.045]]) box(m('trim'), xf([x, C + y, 0.004], [0, 0, a]), [l, 0.0012, 0.0008], sk);
  },
});
