import { Matrix4, Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG, TAU } from '../core/math';
import { ball, box, cyl, facing, lathe, xf } from '../core/prims';
import { arc, cut, onPalm, PALM, reg, ring, rod } from './base';
import { filed } from '../parts/worlds';

const cutFlat = (sink: Parameters<typeof cut>[0], sk: Parameters<typeof cut>[1], pts: [number, number][]) => cut(sink, sk, pts, 0.0012);

// What is written, counted, paid and sent with.

reg({
  id: 'coin',
  label: 'Coin',
  about: 'One coin, between thumb and forefinger, its faces to the two fingers. `Give`, `Take`, and out of a pocket or a purse.',
  kind: 'token',
  channels: { main: { label: 'Coin', color: '#c9a03c', kind: 'metal' }, trim: { label: 'Stamp', color: '#8f6f24', kind: 'metal' } },
  grip: 'item',
  pinch: true,
  build({ m, sk, worn }) {
    const flat = xf([0, 0, 0], [0, 0, 90 * DEG]);
    cyl(m('main'), flat, 0.0125, 0.0125, 0.0026, sk, worn >= 3 ? 9 : 14);
    // a raised rim and a stamped boss on each face
    cyl(m('trim'), flat, 0.0075, 0.0075, 0.0036, sk, 8);
  },
});

reg({
  id: 'letter',
  label: 'Letter',
  about: 'A letter folded in three and shut with a wax seal, lying along the fingers of the open hand as the `sheet` does: handed over with `Give` and `Take`.',
  kind: 'writing',
  ...filed('ancient medieval-modern wasteland'),
  channels: { paper: { label: 'Paper', color: '#e9e0c6' }, lines: { label: 'Address', color: '#3b3f4a', kind: 'felt' }, seal: { label: 'Seal', color: '#a3262a', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)).setPosition(0.003, 0, 0.03);
    box(m('paper'), lie, [0.1, 0.165, 0.004], sk);
    // the flap that folds over, its edge a line across the back; the seal on it (broken off a letter that has been read)
    box(m('paper'), lie.clone().multiply(xf([0, 0.02, 0.0025])), [0.1, 0.085, 0.0015], sk);
    if (worn < 2) cyl(m('seal'), lie.clone().multiply(xf([0, -0.022, 0.004], [90 * DEG, 0, 0])), 0.013, 0.015, 0.004, sk, 9);
    for (let i = 0; i < 3; i++) box(m('lines'), lie.clone().multiply(xf([0, -0.01 - i * 0.02, -0.0022])), [0.07 - i * 0.012, 0.0035, 0.0008], sk);
  },
});

reg({
  id: 'scroll',
  label: 'Scroll',
  about: 'A scroll unrolled between its two rods, open on the left hand as the `book` is: the written face to +Z, one roll at the top (+Y) and one at the bottom, a knob at each end of a rod. `Read` (preferred).',
  kind: 'writing',
  ...filed('ancient medieval renaissance'),
  channels: { paper: { label: 'Parchment', color: '#e3d5a8' }, lines: { label: 'Writing', color: '#4a2f22', kind: 'felt' }, main: { label: 'Rods', color: '#6b452a', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    const y = 0.03, z = -PALM * hand + 0.012, W = 0.2, H = 0.2;
    box(m('paper'), xf([0, y, z]), [W, H, 0.0016], sk);
    for (const s of [-1, 1]) {
      const at = xf([0, y + s * (H / 2 + 0.012), z + 0.004], [0, 0, 90 * DEG]);
      cyl(m('paper'), at, 0.016, 0.016, W, sk, 8);
      cyl(m('main'), at, 0.006, 0.006, W + 0.05, sk, 6);
      for (const e of [-1, 1]) cyl(m('main'), at.clone().multiply(xf([0, e * (W / 2 + 0.03), 0])), 0.011, 0.011, 0.012, sk, 7);
    }
    // a heading, then lines; the foot of a torn one is gone blank
    box(m('lines'), xf([0, y + 0.075, z + 0.001]), [0.09, 0.006, 0.0008], sk);
    for (let i = 0; i < (worn >= 3 ? 4 : 7); i++) box(m('lines'), xf([i % 3 === 2 ? -0.02 : 0, y + 0.05 - i * 0.021, z + 0.001]), [i % 3 === 2 ? 0.12 : 0.16, 0.0035, 0.0008], sk);
  },
});

reg({
  id: 'map',
  label: 'Map',
  about: 'A map folded once and opened out, 36 cm wide, held as the `book` is with its drawn face to +Z: a coast, a road dotted across it to a cross, a compass star in the corner. `Read` (preferred).',
  kind: 'writing',
  ...filed('renaissance-modern wasteland'),
  channels: { paper: { label: 'Paper', color: '#e3d5a8' }, lines: { label: 'Drawing', color: '#4a3a2a', kind: 'felt' }, paint: { label: 'Sea & mark', color: '#a3262a', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    const y = 0.03, z = -PALM * hand;
    for (const s of [-1, 1]) {
      // two leaves that lean up from the fold, as an open book's do
      const half = xf([0, y, z], [0, s * -10 * DEG, 0]), on = (p: [number, number]) => new Vector3(p[0], p[1], 0.0016).applyMatrix4(half);
      box(m('paper'), half.clone().multiply(xf([s * 0.09, 0, 0])), [0.18, 0.25, 0.0016], sk);
      if (s < 0) {
        // the coast, and hills behind it
        sweep(m('lines'), ([[-0.17, 0.1], [-0.12, 0.06], [-0.13, 0.01], [-0.08, -0.03], [-0.1, -0.08], [-0.05, -0.115]] as [number, number][]).map(on), () => [0.0006, 0.002], sk, { cols: 4, up: new Vector3(0, 0, 1) });
        for (const [hx, hy] of [[-0.05, 0.07], [-0.03, 0.04], [-0.065, 0.035]]) sweep(m('lines'), ([[hx - 0.014, hy], [hx, hy + 0.016], [hx + 0.014, hy]] as [number, number][]).map(on), () => [0.0006, 0.0016], sk, { cols: 4, up: new Vector3(0, 0, 1) });
      } else {
        // the compass star, and the cross where the road ends (rubbed out on a torn map: somebody did not want it found)
        for (const a of [0, 45, 90, 135]) box(m('lines'), half.clone().multiply(xf([0.14, 0.085, 0.0016], [0, 0, a * DEG])), [a % 90 ? 0.03 : 0.05, 0.003, 0.0008], sk);
        if (worn < 3) for (const a of [45, -45]) box(m('paint'), half.clone().multiply(xf([0.1, -0.05, 0.0016], [0, 0, a * DEG])), [0.032, 0.006, 0.0008], sk);
      }
      // the road: dashes from the coast across the fold
      for (let i = 0; i < 5; i++) box(m('paint'), half.clone().multiply(xf([s * (0.016 + i * 0.016) + (s > 0 ? 0 : -0.0), -0.02 - s * (0.006 + i * 0.006), 0.0016], [0, 0, -20 * DEG])), [0.009, 0.003, 0.0008], sk);
    }
  },
});

reg({
  id: 'quill',
  label: 'Quill',
  about: 'A goose-feather pen cut to a nib, in the fingertips with its point down as the `pen` is, the feather standing 20 cm above the hand. `Write`, `TakeNotes`.',
  kind: 'writing',
  ...filed('ancient medieval-steam'),
  channels: { main: { label: 'Feather', color: '#e9e4d6', kind: 'cloth' }, tip: { label: 'Shaft & nib', color: '#c9b98a', kind: 'plastic' }, ink: { label: 'Ink', color: '#1c1a22', kind: 'felt' } },
  grip: 'item',
  pinch: true,
  build({ m, sk, worn }) {
    cyl(m('tip'), xf([0, 0.07, 0]), 0.0012, 0.0028, 0.21, sk, 5);
    cyl(m('tip'), xf([0, -0.03, 0]), 0.0028, 0.0006, 0.012, sk, 5);
    cyl(m('ink'), xf([0, -0.0335, 0]), 0.001, 0.0004, 0.005, sk, 4);
    // the vane: fuller on one side of the shaft, a notch or two out of it once it has been used a while
    const bite: [number, number][] = worn >= 2 ? [[0.02, 0.12], [0.008, 0.112], [0.021, 0.104]] : [];
    cutFlat(m('main'), sk, [[0, 0.03], [0.014, 0.05], [0.022, 0.09], ...bite.reverse(), [0.024, 0.14], [0.012, 0.19], [0, 0.2], [-0.008, 0.17], [-0.011, 0.1], [-0.006, 0.05]]);
  },
});

reg({
  id: 'banknotes',
  label: 'Banknotes',
  about: 'A wad of banknotes folded once and held by a band, lying along the fingers of the open hand as the `letter` does: a wage, a bribe, a ransom. `Give`, `Take`.',
  kind: 'token',
  ...filed('steam-modern wasteland'),
  channels: { paper: { label: 'Notes', color: '#b9c9a6' }, lines: { label: 'Print', color: '#4f6a4a', kind: 'felt' }, band: { label: 'Band', color: '#b8402e' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)).setPosition(0.006, 0, 0.03);
    // a thinner wad when it is worn, and its top notes fanned out of true
    const n = worn >= 3 ? 2 : worn >= 2 ? 3 : 5;
    for (let i = 0; i < n; i++) box(m('paper'), lie.clone().multiply(xf([0.002 * Math.sin(i * 2.1), 0.003 * Math.cos(i * 1.7), (i - (n - 1) / 2) * 0.0026], [0, 0, 0.03 * Math.sin(i * 3.3)])), [0.072, 0.15, 0.0022], sk);
    const top = ((n - 1) / 2) * 0.0026 + 0.0013;
    box(m('lines'), lie.clone().multiply(xf([0, 0, top])), [0.058, 0.13, 0.0006], sk);
    box(m('paper'), lie.clone().multiply(xf([0, 0.03, top + 0.0003])), [0.03, 0.04, 0.0006], sk);
    box(m('band'), lie.clone().multiply(xf([0, -0.02, 0])), [0.076, 0.022, n * 0.0026 + 0.003], sk);
  },
});

reg({
  id: 'newspaper',
  label: 'Newspaper',
  about: 'A newspaper held open as the `book` is, its fold on the left palm: two broad pages to +Z with their tops to +Y, a headline over columns on one and a picture on the other (the top of the right page torn away at `torn`). `Read`.',
  kind: 'writing',
  ...filed('steam-modern wasteland'),
  channels: { paper: { label: 'Paper', color: '#e4dfcf' }, lines: { label: 'Print', color: '#3b3f4a', kind: 'felt' }, picture: { label: 'Picture', color: '#8d8f8c', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    const y = 0.07, z = -PALM * hand, W = 0.2, H = 0.31;
    for (const s of [-1, 1]) {
      const cutOff = worn >= 3 && s > 0 ? 0.1 : 0, h = H - cutOff;
      const half = xf([s * 0.002, y - cutOff / 2, z], [0, s * -10 * DEG, 0]);
      box(m('paper'), half.clone().multiply(xf([s * W / 2, 0, 0.002])), [W, h, 0.004], sk);
      // the outside, as who stands before the reader sees it: a title across the top and blocks of print
      box(m('lines'), half.clone().multiply(xf([s * W / 2, h / 2 - 0.03, -0.0004])), [W - 0.04, 0.022, 0.0006], sk);
      if (s < 0) box(m('picture'), half.clone().multiply(xf([s * W / 2 + 0.03, h / 2 - 0.105, -0.0004])), [0.1, 0.075, 0.0006], sk);
      for (let col = 0; col < 3; col++) for (let i = s < 0 && col > 0 ? 3 : 0; i < 7; i++) box(m('lines'), half.clone().multiply(xf([s * W / 2 + (col - 1) * 0.058, h / 2 - 0.075 - i * 0.03, -0.0004])), [0.048, 0.01, 0.0006], sk);
      const page = (x: number, yy: number) => half.clone().multiply(xf([s * W / 2 + x, yy + cutOff / 2, 0.0046]));
      // the head of the page: a headline on the left, a picture on the right; three columns under each
      if (s < 0) for (const [yy, w, t] of [[0.132, 0.16, 0.014], [0.108, 0.12, 0.009]]) box(m('lines'), page((w - 0.16) / 2, yy), [w, t, 0.0006], sk);
      else if (!cutOff) box(m('picture'), page(0.02, 0.105), [0.12, 0.075, 0.0006], sk);
      else continue;
      for (let col = 0; col < 3; col++) for (let i = 0; i < 6; i++) box(m('lines'), page((col - 1) * 0.058, 0.07 - (s > 0 ? 0.02 : 0) - i * 0.034), [0.048, 0.012, 0.0006], sk);
    }
    if (worn >= 3) for (let col = 0; col < 3; col++) for (let i = 0; i < 4; i++) box(m('lines'), xf([0.002, y - 0.05, z], [0, -10 * DEG, 0]).multiply(xf([W / 2 + (col - 1) * 0.058, 0.03 - i * 0.034, 0.0046])), [0.048, 0.012, 0.0006], sk);
  },
});

// What is sealed, counted, drawn and called out with.

/** The stamp: how far its face is under the fist that has the handle. */
export const STAMP = 0.085;

reg({
  id: 'stamp',
  label: 'Seal & stamp',
  about: 'A turned handle on a round brass die with a device cut in its face, 4.4 cm across, held by the handle with the die under the fist: 8.5 cm down from the grip, to -Y. It presses wax or prints ink. `Stamp`.',
  kind: 'writing',
  ...filed('ancient medieval-modern'),
  channels: { handle: { label: 'Handle', color: '#6a3b22', kind: 'plastic' }, main: { label: 'Die', color: '#b98f3e', kind: 'metal' }, ink: { label: 'Face', color: '#8c2a26', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const r = 0.013 * hand, F = -STAMP;
    lathe(m('handle'), [[0, 0.062], [0.012, 0.06], [0.019, 0.05], [0.018, 0.04], [r, 0.026], [r * 0.95, -0.02], [r * 0.8, -0.044], [0.0165, -0.054], [0, -0.056]], xf(), sk, { cols: 10 });
    lathe(m('main'), [[0, -0.052], [0.018, -0.053], [0.022, -0.06], [0.022, F + 0.006], [0, F + 0.006]], xf(), sk, { cols: 14 });
    cyl(m('ink'), xf([0, F + 0.003, 0]), 0.0215, 0.0215, 0.006, sk, 14);
    // which way up it prints: a stud on the side to the knuckles
    ball(m('main'), xf([0, F + 0.018, 0.0225], [0, 0, 0], [0.003, 0.0045, 0.002]), sk, { rows: 3, cols: 5 });
  },
  spots: () => ({ foot: [0, -STAMP, 0], up: [0, 1, 0] }),
});

reg({
  id: 'inkwell',
  label: 'Inkwell',
  about: 'A square glass inkwell with a brass collar and its lid thrown back, a quill standing in it, on the open hand or on a desk: 5.5 cm wide. The ink is a mesh of its own (`inkwell_drink`). `Give`, `Take`.',
  kind: 'writing',
  ...filed('medieval-machine'),
  channels: { main: { label: 'Glass', color: '#8fb2b8', kind: 'glass' }, trim: { label: 'Collar & lid', color: '#b08d3f', kind: 'metal' }, drink: { label: 'Ink', color: '#1f2433', kind: 'plastic' }, quill: { label: 'Quill', color: '#eee8da', kind: 'cloth' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = onPalm(), put = (x: number, y: number, z: number, r: [number, number, number] = [0, 0, 0]) => lie.clone().multiply(xf([x, y, z], r));
    cut(m('main'), sk, [[-0.027, -0.02], [-0.02, -0.027], [0.02, -0.027], [0.027, -0.02], [0.027, 0.02], [0.02, 0.027], [-0.02, 0.027], [-0.027, 0.02]], 0.03, { m: put(0, 0, 0.015) });
    cut(m('main'), sk, [[-0.019, -0.019], [0.019, -0.019], [0.019, 0.019], [-0.019, 0.019]], 0.008, { m: put(0, 0, 0.034) });
    lathe(m('trim'), [[0.01, 0.036], [0.0165, 0.036], [0.0175, 0.046], [0.0105, 0.047]], put(0, 0, 0, [90 * DEG, 0, 0]), sk, { cols: 12 });
    cyl(m('drink'), put(0, 0, 0.041, [90 * DEG, 0, 0]), 0.0112, 0.0112, 0.004, sk, 10);
    if (worn < 3) cyl(m('trim'), put(0, -0.021, 0.058, [0, 0, 0]), 0.0165, 0.0165, 0.004, sk, 12);
    // the quill, leaning over the far lip
    const q = put(0.003, 0.002, 0.036, [-0.42, 0.2, 0]);
    sweep(m('quill'), [new Vector3(0, 0, 0), new Vector3(0, 0, 0.09), new Vector3(0, 0.012, 0.19)].map((p) => p.applyMatrix4(q)), (f) => 0.0024 - 0.0012 * f, sk, { cols: 5 });
    sweep(m('quill'), [new Vector3(0, 0, 0.055), new Vector3(0, 0.003, 0.1), new Vector3(0, 0.009, 0.155), new Vector3(0, 0.014, 0.2)].map((p) => p.applyMatrix4(q)), (f): [number, number] => [0.0145 * Math.sin(Math.min(1, 0.14 + f * 0.86) * Math.PI) ** 0.5, 0.0013], sk, { cols: 6, up: new Vector3(1, 0, 0) });
  },
});

reg({
  id: 'ledger',
  label: 'Ledger',
  about: 'A merchant\'s ledger open on the hand as the `book` is: columns of figures between red rules, a ribbon down its middle, brass at its corners. 34 cm wide open. `Read`, `TakeNotes`.',
  kind: 'writing',
  ...filed('medieval-machine'),
  channels: { main: { label: 'Boards', color: '#5b3527', kind: 'leather' }, paper: { label: 'Paper', color: '#ebe2c8', kind: 'cloth' }, lines: { label: 'Figures', color: '#3c342e', kind: 'felt' }, rule: { label: 'Rules & ribbon', color: '#a8362e', kind: 'cloth' }, trim: { label: 'Corners', color: '#b0893b', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    const y = 0.03, z = -PALM * hand, W = 0.172, H = 0.26;
    for (const s of [-1, 1]) {
      const half = xf([s * 0.004, y, z], [0, s * -8 * DEG, 0]), put = (x: number, yy: number, up: number, r = 0) => half.clone().multiply(xf([s * x, yy, up], [0, 0, r]));
      box(m('main'), put(W / 2, 0, 0.003), [W, H, 0.006], sk);
      box(m('paper'), put(W / 2 - 0.005, 0, 0.0145), [W - 0.012, H - 0.014, 0.017], sk);
      const top = 0.0232;
      box(m('rule'), put(W / 2 - 0.005, 0.1, top), [W - 0.026, 0.0024, 0.0008], sk);
      for (const x of [0.05, 0.112, 0.14]) box(m('rule'), put(x, -0.008, top), [0.0022, 0.21, 0.0008], sk);
      for (let i = 0; i < (s > 0 && worn < 2 ? 5 : 9); i++) {
        const yy = 0.084 - i * 0.022;
        box(m('lines'), put(0.027, yy, top), [0.026, 0.0042, 0.0007], sk);
        box(m('lines'), put(0.08 - (i % 3) * 0.004, yy, top), [0.044 - (i % 3) * 0.008, 0.0042, 0.0007], sk);
        for (const x of [0.126, 0.152]) if ((i + x * 1000) % 3 > 0.5) box(m('lines'), put(x, yy, top), [0.014, 0.0042, 0.0007], sk);
      }
      if (worn < 3) for (const yy of [-1, 1]) box(m('trim'), put(W - 0.012, yy * (H / 2 - 0.012), 0.0032), [0.03, 0.03, 0.0084], sk);
    }
    box(m('main'), xf([0, y, z + 0.003]), [0.018, H, 0.008], sk);
    sweep(m('rule'), [new Vector3(0.002, y + H / 2 - 0.02, z + 0.025), new Vector3(0.004, y, z + 0.0215), new Vector3(0.002, y - H / 2, z + 0.024), new Vector3(0.012, y - H / 2 - 0.035, z + 0.01)], () => [0.0045, 0.0009], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
  },
});

reg({
  id: 'abacus',
  label: 'Abacus',
  about: 'A counting frame of nine rods, two beads above its bar and five below on each, set at some sum: on the open hand, its face to +Z and its top to +Y, 26 cm by 15. `Read`: the other hand moves a bead where it would turn a page.',
  kind: 'writing',
  ...filed('eastasia ancient medieval-machine | mideast medieval-steam'),
  channels: { main: { label: 'Frame', color: '#6b3a22', kind: 'plastic' }, trim: { label: 'Beads', color: '#c08a4a', kind: 'plastic' }, metal: { label: 'Rods & corners', color: '#b59a55', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, hand }) {
    const cx = 0.03, cy = 0.03, z = -PALM * hand + 0.013, W = 0.26, H = 0.15, bar = 0.028;
    for (const s of [-1, 1]) {
      box(m('main'), xf([cx, cy + s * (H / 2 - 0.006), z]), [W, 0.012, 0.022], sk);
      box(m('main'), xf([cx + s * (W / 2 - 0.006), cy, z]), [0.012, H, 0.022], sk);
      for (const t of [-1, 1]) box(m('metal'), xf([cx + s * (W / 2 - 0.007), cy + t * (H / 2 - 0.007), z]), [0.018, 0.018, 0.025], sk);
    }
    box(m('main'), xf([cx, cy + bar, z]), [W - 0.02, 0.008, 0.016], sk);
    const n = 9, sum = [2, 0, 4, 1, 3, 5, 2, 0, 3];
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * 0.0262;
      cyl(m('metal'), xf([x, cy, z]), 0.0018, 0.0018, H - 0.02, sk, 5);
      const bead = (y: number) => lathe(m('trim'), [[0.002, -0.005], [0.0085, -0.0024], [0.0098, 0], [0.0085, 0.0024], [0.002, 0.005]], xf([x, y, z]), sk, { cols: 8 });
      for (let k = 0; k < 2; k++) bead(cy + bar + 0.0095 + k * 0.0104 + (k === 0 && i % 3 === 0 ? 0 : 0.0075));
      for (let k = 0; k < 5; k++) bead(k < sum[i] ? cy + bar - 0.0096 - k * 0.0104 : cy - H / 2 + 0.0175 + (4 - k) * 0.0104);
    }
  },
});

/** The megaphone's mouthpiece, where the lips are: as far out past the thumb as the head of a microphone. */
export const MEGAPHONE = { mouth: [0, 0.088, 0] as [number, number, number], along: [0, -0.62, 0.785] as [number, number, number] };

reg({
  id: 'megaphone',
  label: 'Megaphone',
  about: 'A megaphone by the grip under it: its mouthpiece where the head of a `microphone` is, 9 cm past the thumb, its horn 34 cm forward from there and 21 cm across at its mouth. `Announce`.',
  kind: 'device',
  ...filed('machine-modern scifi wasteland'),
  channels: { main: { label: 'Horn', color: '#e6e4dc', kind: 'plastic' }, trim: { label: 'Body & rim', color: '#c03a2e', kind: 'plastic' }, handle: { label: 'Grip', color: '#2b2e33', kind: 'rubber' } },
  grip: 'handle',
  thick: 0.017,
  build({ m, sk, hand, worn }) {
    const along = new Vector3(...MEGAPHONE.along).normalize(), at = facing(new Vector3(...MEGAPHONE.mouth), along).multiply(xf([0, 0, 0], [90 * DEG, 0, 0])); // (+Y along the horn from the lips)
    lathe(m('trim'), [[0, 0], [0.026, 0], [0.029, 0.01], [0.022, 0.022], [0.034, 0.034], [0.04, 0.05], [0.04, 0.12], [0.03, 0.128], [0, 0.128]], at, sk, { cols: 14 });
    const dent = worn >= 2 ? (q: Vector3, a: number) => void (Math.cos(a - 1) > 0.7 && q.y > 0.2 && ((q.x *= 0.93), (q.z *= 0.93))) : undefined;
    lathe(m('main'), [[0.03, 0.124], [0.034, 0.17], [0.046, 0.23], [0.072, 0.3], [0.104, 0.34], [0.1, 0.341], [0.066, 0.3], [0.04, 0.23], [0.026, 0.17], [0, 0.166]], at, sk, { cols: 20, warp: dent });
    sweep(m('trim'), ring(0.341, 0.1025, 20).map((p) => p.applyMatrix4(at)), 0.0042, sk, { closed: true, cols: 5 });
    // the grip, from the fist up to the body, and its trigger
    const under = new Vector3(0, 0.08, 0).applyMatrix4(at);
    rod(m('handle'), sk, 0.0155 * hand, -0.055, 0.03, { flat: 1.25 });
    sweep(m('handle'), [new Vector3(0, 0.02, 0.002), under.clone().multiplyScalar(0.75), under], 0.0165, sk, { cols: 8 });
    box(m('trim'), xf([0, 0.018, 0.022], [0.2, 0, 0]), [0.012, 0.028, 0.01], sk);
  },
});

/** A slip of card on the open hand: what a `ticket` and a `bankcard` are. */
const slip = (x: number, y: number, z: number) => onPalm().multiply(xf([x, y, z]));

reg({
  id: 'ticket',
  label: 'Ticket',
  about: 'A printed ticket with a stub to tear off along a row of holes, on the open hand: 5.5 by 12 cm (torn off at the stub once it has been used). `ShowPapers`, `Give`, `Take`.',
  kind: 'writing',
  ...filed('steam-modern scifi wasteland'),
  channels: { main: { label: 'Card', color: '#e2c98c', kind: 'cloth' }, trim: { label: 'Border', color: '#a5402f', kind: 'cloth' }, lines: { label: 'Print', color: '#3a2f28', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const W = 0.056, L = 0.122, stub = 0.034, y0 = -L / 2 + 0.014, cutAt = y0 + L - stub;
    box(m('main'), slip(0, (y0 + cutAt) / 2, 0.002), [W, cutAt - y0 - 0.001, 0.0026], sk);
    if (worn < 2) box(m('main'), slip(0, cutAt + stub / 2, 0.002), [W, stub - 0.001, 0.0026], sk);
    for (const x of [-1, 1]) box(m('trim'), slip(x * (W / 2 - 0.005), (y0 + cutAt) / 2, 0.0036), [0.0024, cutAt - y0 - 0.012, 0.0008], sk);
    for (const y of [y0 + 0.005, cutAt - 0.006]) box(m('trim'), slip(0, y, 0.0036), [W - 0.008, 0.0024, 0.0008], sk);
    for (const [y, w, h] of [[0.02, 0.036, 0.009], [0.004, 0.03, 0.0035], [-0.005, 0.034, 0.0035], [-0.014, 0.024, 0.0035]]) box(m('lines'), slip(0, y, 0.0036), [w, h, 0.0008], sk);
    ball(m('trim'), slip(0, -0.03, 0.0036).multiply(xf([0, 0, 0], [0, 0, 0], [0.009, 0.009, 0.0008])), sk, { rows: 3, cols: 8 });
    if (worn < 2) {
      for (let i = 0; i < 6; i++) box(m('lines'), slip(-0.0225 + i * 0.009, cutAt, 0.0034), [0.0036, 0.0026, 0.001], sk);
      box(m('lines'), slip(0, cutAt + stub * 0.55, 0.0036), [0.03, 0.008, 0.0008], sk);
    }
  },
});

reg({
  id: 'bankcard',
  label: 'Bank card',
  about: 'A plastic card with a chip, a row of raised figures and three bars in its corner, pinched by one end as the `keycard` is: 8.6 by 5.4 cm. `Swipe`, `ShowPapers`, `Give`, `Take`.',
  kind: 'token',
  ...filed('modern scifi'),
  channels: { main: { label: 'Card', color: '#2f5d7c', kind: 'plastic' }, trim: { label: 'Chip & figures', color: '#d9c27a', kind: 'metal' }, paint: { label: 'Bars', color: '#7fb3c9', kind: 'plastic' } },
  grip: 'item',
  pinch: true,
  build({ m, sk, worn }) {
    // (in the plane the two fingers pinch it in, its long way out past them)
    const at = xf([0, 0.026, 0.004], [0, -90 * DEG, 0]), put = (x: number, y: number, z: number) => at.clone().multiply(xf([x, y, z]));
    cut(m('main'), sk, [[-0.027, -0.04], [-0.024, -0.043], [0.024, -0.043], [0.027, -0.04], [0.027, 0.04], [0.024, 0.043], [-0.024, 0.043], [-0.027, 0.04]], 0.0022, { m: at });
    for (const s of [-1, 1]) {
      box(m('trim'), put(0.004, 0.02, s * 0.0013), [0.011, 0.012, 0.0008], sk);
      for (let i = 0; i < 4; i++) box(m('trim'), put(-0.006, 0.026 - i * 0.0165, s * 0.0013), [0.0044, 0.012, 0.0009], sk);
      if (worn < 3) for (const y of [-0.036, -0.029, -0.022]) box(m('paint'), put(0.0155, y, s * 0.0012), [0.011, 0.004, 0.0008], sk);
    }
  },
});

reg({
  id: 'chalk',
  label: 'Stick of chalk',
  about: 'A stick of white chalk in the fingertips, worn slanting at the end that writes (a stub once it is not new). `Write`, `TakeNotes` on the `slate`.',
  kind: 'writing',
  ...filed('ancient medieval-modern'),
  channels: { main: { label: 'Chalk', color: '#f2f1ea', kind: 'felt' } },
  grip: 'item',
  pinch: true,
  build({ m, sk, worn }) {
    const top = worn >= 2 ? 0.022 : 0.05;
    lathe(m('main'), [[0, -0.034], [0.0044, -0.032], [0.0056, -0.024], [0.0056, top - 0.002], [0.0046, top], [0, top]], xf(), sk, { cols: 9, warp: (q) => void (q.y < -0.03 && (q.y += 0.5 * q.x)) });
  },
});

reg({
  id: 'paintbrush',
  label: 'Artist\'s brush',
  about: 'A long hog-hair brush in the fingertips, a dab of colour on its point: the hairs 9 cm out past them, the handle back over the hand. `PaintPicture`, with the `palette` in the other hand.',
  kind: 'tool',
  ...filed('renaissance-modern'),
  channels: { main: { label: 'Handle', color: '#a8463a', kind: 'plastic' }, trim: { label: 'Ferrule', color: '#c4c8cc', kind: 'metal' }, hair: { label: 'Hairs', color: '#b99a6a', kind: 'straw' }, paint: { label: 'Colour', color: '#2f6fa0', kind: 'plastic' } },
  grip: 'item',
  pinch: true,
  build({ m, sk }) {
    lathe(m('main'), [[0, 0.19], [0.0024, 0.186], [0.003, 0.12], [0.0052, 0.02], [0.0044, -0.03], [0.0036, -0.046]], xf(), sk, { cols: 7 });
    lathe(m('trim'), [[0.0038, -0.044], [0.0046, -0.046], [0.0052, -0.066], [0.0048, -0.068]], xf(), sk, { cols: 7 });
    lathe(m('hair'), [[0.005, -0.066], [0.0062, -0.074], [0.0052, -0.084]], xf([0, 0, 0], [0, 0, 0], [1.15, 1, 0.7]), sk, { cols: 7 });
    lathe(m('paint'), [[0.0056, -0.08], [0.0054, -0.086], [0.0022, -0.096], [0, -0.098]], xf([0, 0, 0], [0, 0, 0], [1.15, 1, 0.7]), sk, { cols: 7 });
  },
});

/** The palette: where its paints are to be had, in its own frame: the middle of the ring of them. */
export const PALETTE = { wells: [0.02, 0.12, 0.0] as [number, number, number] };

reg({
  id: 'palette',
  label: 'Palette',
  about: 'A painter\'s palette on the left forearm, the thumb through its hole and two spare brushes in the fingers: a kidney of varnished wood 34 cm long, eight dabs of colour round its edge and a smear in its middle. Its face to +Z, its long end to +Y. `PaintPicture`.',
  kind: 'tool',
  ...filed('renaissance-modern'),
  channels: { main: { label: 'Wood', color: '#b98a4e', kind: 'plastic' }, red: { label: 'Red', color: '#b5382c', kind: 'plastic' }, blue: { label: 'Blue', color: '#2f5fa0', kind: 'plastic' }, yellow: { label: 'Yellow', color: '#dcae34', kind: 'plastic' }, white: { label: 'White', color: '#f0eee6', kind: 'plastic' }, green: { label: 'Green', color: '#4f7a3c', kind: 'plastic' }, brush: { label: 'Spare brushes', color: '#3b3f45', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    const z = -PALM * hand + 0.024, face = z + 0.0036;
    // an egg with a bite out of its near side, and the hole for the thumb
    const plan = Array.from({ length: 26 }, (_, i): [number, number] => {
      const a = (i / 26) * TAU, r = 1 - 0.3 * Math.exp(-(((a - 3.75) / 0.42) ** 2));
      return [0.03 + 0.118 * Math.cos(a) * r, 0.055 + 0.17 * Math.sin(a) * r];
    });
    cut(m('main'), sk, plan, 0.007, { z, holes: [arc(0.004, 0.004, 0.017, 0, 330, 11)] });
    const dabs: [string, number, number, number][] = [['white', 40, 0.024, 1], ['yellow', 66, 0.018, 1], ['yellow', 90, 0.014, 0.7], ['red', 113, 0.018, 1], ['red', 138, 0.015, 0.8], ['blue', 163, 0.018, 1], ['green', 16, 0.016, 1], ['blue', -10, 0.014, 0.8]];
    for (const [ch, deg, r, k] of worn >= 3 ? dabs.slice(0, 5) : dabs) {
      const a = deg * DEG;
      ball(m(ch), xf([0.03 + 0.094 * Math.cos(a), 0.055 + 0.143 * Math.sin(a), face], [0, 0, a], [r * 0.72, r, 0.0062 * k]), sk, { rows: 4, cols: 9, warp: (q) => void (q.x *= 1 + 0.2 * Math.sin(q.y * 4)) });
    }
    for (const [ch, x, y, a] of [['blue', 0.036, 0.09, 0.5], ['white', 0.05, 0.074, 0.9], ['green', 0.03, 0.066, -0.3]] as const) ball(m(ch), xf([x, y, face], [0, 0, a], [0.012, 0.03, 0.0016]), sk, { rows: 3, cols: 8 });
    // two brushes held against its underside
    for (const [x, a] of [[-0.01, 0.5], [0.012, 0.32]]) {
      const at = xf([x, 0.0, z - 0.012], [0, 0, a]);
      rod(m('brush'), sk, 0.003, -0.01, 0.01, { segs: 5 });
      sweep(m('brush'), [new Vector3(0, -0.13, 0), new Vector3(0, 0.11, 0)].map((p) => p.applyMatrix4(at)), 0.003, sk, { cols: 5, caps: true });
      sweep(m('white'), [new Vector3(0, -0.13, 0), new Vector3(0, -0.156, 0)].map((p) => p.applyMatrix4(at)), (f) => 0.0055 - 0.003 * f, sk, { cols: 5, caps: true });
    }
  },
});

/** The easel's canvas: where its middle is above the floor and how far it leans back, how big it is. */
export const EASEL = { mid: 1.24, lean: 8, wide: 0.62, high: 0.5 };

reg({
  id: 'easel',
  label: 'Easel & canvas',
  about: 'A painter\'s easel on three legs with a canvas on its ledge, half a landscape on it: the canvas 62 by 50 cm, its middle 1.24 m up, leaning back 8 degrees. It stands before whoever paints, the picture to -Z. `PaintPicture`.',
  kind: 'stand',
  ...filed('renaissance-modern'),
  channels: { main: { label: 'Easel', color: '#96703f', kind: 'plastic' }, canvas: { label: 'Canvas', color: '#efe8d6', kind: 'cloth' }, sky: { label: 'Sky', color: '#9cbfd2', kind: 'cloth' }, land: { label: 'Land', color: '#7d9152', kind: 'cloth' }, far: { label: 'Hills', color: '#5f7590', kind: 'cloth' } },
  grip: 'item',
  tall: 1.75,
  build({ m, sk, worn }) {
    const { mid: Y, lean, wide: W, high: H } = EASEL, at = xf([0, Y, 0], [lean * DEG, 0, 0]), put = (x: number, y: number, z: number, r: [number, number, number] = [0, 0, 0]) => at.clone().multiply(xf([x, y, z], r));
    const leg = (a: [number, number, number], b: [number, number, number], w = 0.016) => sweep(m('main'), [new Vector3(...a), new Vector3(...b)], () => [w, 0.009], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
    const top = new Vector3(0, 0.5, 0.045).applyMatrix4(at);
    for (const s of [-1, 1]) leg([s * 0.34, 0.0, -0.16], [s * 0.035, top.y, top.z]);
    leg([0, 0.0, 0.52], [0, top.y - 0.03, top.z + 0.02]);
    leg([-0.29, 0.38, -0.105], [0.29, 0.38, -0.105], 0.014);
    leg([0, Y - 0.42, -0.02], [0, top.y - 0.02, top.z + 0.002], 0.02);
    // the ledge, and the clamp over the top of the canvas
    box(m('main'), put(0, -H / 2 - 0.014, 0.0), [W + 0.04, 0.026, 0.066], sk);
    box(m('main'), put(0, H / 2 + 0.016, 0.006), [0.07, 0.034, 0.05], sk);
    box(m('canvas'), put(0, 0, 0.004), [W, H, 0.022], sk);
    // the picture: the sky across the top, hills, the land as far as it has been painted
    const face = -0.0078, on = (pts: [number, number][], ch: string, up: number) => cut(m(ch), sk, pts.map(([x, y]) => [-x * W, y * H] as [number, number]), 0.0016, { m: put(0, 0, face - up, [0, 180 * DEG, 0]) });
    on([[-0.47, 0.46], [0.47, 0.46], [0.47, 0.08], [0.2, 0.02], [-0.1, 0.05], [-0.47, 0.0]], 'sky', 0.0002);
    on([[-0.47, 0.02], [-0.47, 0.14], [-0.3, 0.22], [-0.16, 0.12], [0.02, 0.26], [0.2, 0.1], [0.36, 0.16], [0.47, 0.1], [0.47, 0], [0.1, -0.04]], 'far', 0.0012);
    if (worn < 3) on([[-0.47, 0.04], [-0.2, 0.08], [0.1, -0.02], [0.3, 0.03], [0.34, -0.1], [0.12, -0.2], [0.02, -0.34], [-0.2, -0.3], [-0.3, -0.42], [-0.47, -0.4]], 'land', 0.0022);
  },
});

reg({
  id: 'claytablet',
  label: 'Clay tablet',
  about: 'A pillow of baked clay pressed all over with rows of wedges, on the open hand as the `book` is: 9 by 13 cm, a corner broken from an old one. `Read`, and `TakeNotes` with the `stylus`.',
  kind: 'writing',
  ...filed('mideast mediterranean ancient'),
  channels: { main: { label: 'Clay', color: '#b98a5e', kind: 'plastic' }, lines: { label: 'Wedges', color: '#7f5636', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    const cx = 0.035, y = 0.022, z = -PALM * hand + 0.0045, W = 0.092, H = 0.132;
    ball(m('main'), xf([cx, y, z], [0, 0, 0], [W / 2, H / 2, 0.0085]), sk, { rows: 10, cols: 20, warp(q) {
      for (const k of ['x', 'y', 'z'] as const) q[k] = Math.sign(q[k]) * Math.pow(Math.abs(q[k]), 0.4);
      q.z *= 1 - 0.18 * (q.x * q.x + q.y * q.y) * 0.5;
      if (worn >= 2 && q.x + q.y > 1.25) (q.x -= 0.34), (q.y -= 0.24);
    } });
    for (let r = 0; r < 8; r++) for (let i = 0; i < 9; i++) {
      const k = (r * 7 + i * 5) % 11;
      if (k === 0 || (worn >= 2 && r < 2 && i > 5)) continue;
      const x = cx - 0.034 + i * 0.0085, yy = y + 0.05 - r * 0.0142, tall = k % 3 !== 1;
      cut(m('lines'), sk, tall ? [[-0.0024, 0.0044], [0.0024, 0.0044], [0.0005, -0.0048], [-0.0005, -0.0048]] : [[-0.0038, 0.0022], [-0.0038, -0.0022], [0.0036, -0.0005], [0.0036, 0.0005]], 0.0016, { m: xf([x, yy, z + 0.008 - 0.0012 * (((x - cx) / 0.046) ** 2 + ((yy - y) / 0.066) ** 2)]) });
    }
  },
});

reg({
  id: 'papyrus',
  label: 'Papyrus roll',
  about: 'A roll of papyrus opened between its two ends, columns of small signs and a painted figure on it, no rods to it: on the open hand as the `scroll` is, but unrolled from side to side, 30 cm of it. `Read`.',
  kind: 'writing',
  ...filed('nile mediterranean ancient'),
  channels: { paper: { label: 'Papyrus', color: '#d9bf83', kind: 'straw' }, lines: { label: 'Signs', color: '#3a2a20', kind: 'felt' }, paint: { label: 'Painting', color: '#a8452c', kind: 'felt' }, blue: { label: 'Blue', color: '#3a7a8c', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    const y = 0.03, z = -PALM * hand + 0.012, W = 0.24, H = 0.2;
    box(m('paper'), xf([0, y, z]), [W, H, 0.0018], sk);
    for (const s of [-1, 1]) {
      const at = xf([s * (W / 2 + 0.012), y, z + 0.005]);
      cyl(m('paper'), at, s > 0 ? 0.019 : 0.0135, s > 0 ? 0.019 : 0.0135, H, sk, 12);
      for (const e of [-1, 1]) for (const r of s > 0 ? [0.006, 0.012] : [0.006]) sweep(m('lines'), ring(e * (H / 2 + 0.0004), r, 9).map((p) => p.applyMatrix4(at)), 0.0008, sk, { closed: true, cols: 3 });
    }
    // columns of signs, read from the top down, with a rule between each two; a figure with a disc over it
    for (let c = 0; c < 6; c++) {
      const x = W / 2 - 0.022 - c * 0.024;
      box(m('lines'), xf([x - 0.012, y + 0.002, z + 0.0014]), [0.0016, H - 0.036, 0.0008], sk);
      for (let i = 0; i < (worn >= 3 && c > 3 ? 4 : 9); i++) {
        const k = (c * 5 + i * 3) % 4, yy = y + H / 2 - 0.026 - i * 0.0185, at = xf([x, yy, z + 0.0014]);
        if (k === 0) box(m('lines'), at, [0.012, 0.0036, 0.0008], sk);
        else if (k === 1) ball(m('lines'), at.clone().multiply(xf([0, 0, 0], [0, 0, 0], [0.0046, 0.0046, 0.0008])), sk, { rows: 3, cols: 7 });
        else if (k === 2) cut(m('lines'), sk, [[-0.0055, -0.0045], [0.0055, -0.0045], [0, 0.0055]], 0.001, { m: at });
        else for (const d of [-0.003, 0.003]) box(m('lines'), at.clone().multiply(xf([d, 0, 0])), [0.0026, 0.0095, 0.0008], sk);
      }
    }
    const fx = -W / 2 + 0.036, fig = (ch: string, pts: [number, number][]) => cut(m(ch), sk, pts, 0.001, { m: xf([fx, y, z + 0.0014]) });
    fig('paint', [[-0.008, 0.028], [0.008, 0.028], [0.006, 0.008], [-0.006, 0.008]]);
    fig('blue', [[-0.007, 0.007], [0.007, 0.007], [0.014, -0.03], [-0.011, -0.03]]);
    fig('lines', [[-0.006, 0.03], [0.006, 0.03], [0.008, 0.044], [0.002, 0.052], [-0.007, 0.048]]);
    fig('paint', [[-0.009, -0.032], [-0.003, -0.032], [-0.003, -0.066], [-0.012, -0.066], [-0.012, -0.062], [-0.009, -0.06]]);
    fig('paint', [[0.004, -0.032], [0.01, -0.032], [0.012, -0.06], [0.004, -0.062], [0.004, -0.066], [0.016, -0.066]]);
    ball(m('paint'), xf([fx, y + 0.066, z + 0.0014], [0, 0, 0], [0.0085, 0.0085, 0.0009]), sk, { rows: 3, cols: 9 });
  },
});
