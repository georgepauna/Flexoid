import { Matrix4, Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG } from '../core/math';
import { box, cyl, xf } from '../core/prims';
import { cut, PALM, reg } from './base';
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
