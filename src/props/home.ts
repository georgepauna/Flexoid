import { Vector3 } from 'three';
import { DEG, TAU } from '../core/math';
import { sweep } from '../core/builder';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { arc, cut, onPalm, reg, ring, rod } from './base';
import { filed } from '../parts/worlds';

// The rest of a house: wash day, the dressing table, wool work, the nursery, what is lit and what is rung.

const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** The wash tub on its stool: how high its rim is, how far across; the board in it leans from the near side, its top this high and this far to the front (its -Z). */
export const WASHTUB = { rim: 0.74, across: 0.62, stool: 0.4, water: 0.68, board: { top: 0.98, foot: 0.5, near: 0.24, far: 0.02 } };

reg({
  id: 'washtub',
  label: 'Wash tub',
  about: 'A round tub of staves on a three-legged stool, its rim 74 cm up and 62 cm across, full of suds (`washtub_water`, `washtub_suds`), a shirt over its far side. It stands before whoever washes, who is at its -Z; the `washboard` stands in it. `WashClothes`.',
  kind: 'stand',
  ...filed('ancient medieval-machine wasteland'),
  channels: { main: { label: 'Staves', color: '#a98a5c', kind: 'plastic' }, trim: { label: 'Hoops', color: '#5b6066', kind: 'metal' }, leg: { label: 'Stool', color: '#7b5a38', kind: 'plastic' }, water: { label: 'Water', color: '#a9c4cc', kind: 'glass' }, suds: { label: 'Suds', color: '#f3f6f7', kind: 'felt' }, cloth: { label: 'Shirt', color: '#d8cdb4', kind: 'cloth' } },
  grip: 'item',
  tall: WASHTUB.rim,
  build({ m, sk, worn }) {
    const { rim: H, across: A, stool: S, water: W } = WASHTUB, R = A / 2, R0 = R - 0.05;
    const stave = (q: Vector3, a: number) => void (Math.round((a / TAU) * 32) % 2 && Math.hypot(q.x, q.z) > R0 - 0.01 && ((q.x *= 0.982), (q.z *= 0.982)));
    lathe(m('main'), [[0, S + 0.02], [R0, S + 0.02], [R, H], [R - 0.022, H], [R0 - 0.02, S + 0.05], [0, S + 0.05]], xf(), sk, { cols: 32, warp: stave });
    for (const y of [S + 0.07, H - 0.07]) sweep(m('trim'), ring(y, R0 + ((R - R0) * (y - S - 0.02)) / (H - S - 0.02) + 0.003, 24), (): [number, number] => [0.004, 0.015], sk, { closed: true, cols: 4 });
    lathe(m('water'), [[R - 0.032, W], [0, W]], xf(), sk, { cols: 24 });
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4 + 0.5, r = 0.06 + 0.185 * Math.sqrt((i % 8) / 8);
      ball(m('suds'), xf([Math.cos(a) * r, W + 0.004, Math.sin(a) * r], [0, 0, 0], [0.034 + (i % 3) * 0.013, 0.017 + (i % 4) * 0.006, 0.034 + (i % 3) * 0.013]), sk, { rows: 4, cols: 8 });
    }
    // the stool under it
    cyl(m('leg'), xf([0, S, 0]), 0.2, 0.2, 0.04, sk, 14);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + Math.PI / 2;
      sweep(m('leg'), [v3(Math.cos(a) * 0.13, S - 0.01, Math.sin(a) * 0.13), v3(Math.cos(a) * 0.23, 0.0, Math.sin(a) * 0.23)], 0.021, sk, { cols: 7, caps: true });
    }
    // what waits its turn, over the far edge
    const over = [[W + 0.005, R - 0.11], [H - 0.012, R - 0.045], [H + 0.012, R - 0.008], [H - 0.02, R + 0.022], [H - 0.13, R + 0.018], [H - (worn >= 2 ? 0.2 : 0.24), R + 0.004]].map(([y, z]) => v3(0.08, y, z));
    sweep(m('cloth'), over, (f): [number, number] => [0.09 + 0.02 * Math.sin(f * 9), 0.0075], sk, { cols: 8, caps: true, up: new Vector3(1, 0, 0) });
  },
});

reg({
  id: 'washboard',
  label: 'Washboard',
  about: 'A ribbed zinc board in a wooden frame with two feet and a rail across its top, 56 cm tall and 32 wide: it stands on its feet, its ribs to -Z and leaning back from whoever scrubs on it. In the `washtub`: `WashClothes`.',
  kind: 'stand',
  ...filed('sail-machine wasteland'),
  channels: { main: { label: 'Frame', color: '#a4793f', kind: 'plastic' }, metal: { label: 'Ribs', color: '#b3bcc2', kind: 'metal' } },
  grip: 'item',
  tall: 0.56,
  build({ m, sk, worn }) {
    const H = 0.56, W = 0.32;
    for (const s of [-1, 1]) box(m('main'), xf([s * (W / 2 - 0.018), H / 2, 0]), [0.036, H, 0.03], sk);
    box(m('main'), xf([0, H - 0.05, 0]), [W - 0.06, 0.1, 0.024], sk);
    box(m('main'), xf([0, 0.115, 0]), [W - 0.06, 0.03, 0.024], sk);
    box(m('metal'), xf([0, 0.29, 0.003]), [W - 0.066, 0.33, 0.006], sk);
    const n = 13;
    for (let i = 0; i < n; i++) if (worn < 3 || i % 5 !== 3) cyl(m('metal'), xf([0, 0.145 + (i / (n - 1)) * 0.3, -0.004], [0, 0, 90 * DEG]), 0.0088, 0.0088, W - 0.07, sk, 6);
  },
});

reg({
  id: 'featherduster',
  label: 'Feather duster',
  about: 'A bunch of soft feathers on a turned handle, their ends 36 cm out past the thumb (thin on an old one). `Dust`.',
  kind: 'tool',
  ...filed('renaissance-modern'),
  channels: { handle: { label: 'Handle', color: '#6e4427', kind: 'plastic' }, main: { label: 'Feathers', color: '#8a7462', kind: 'felt' }, trim: { label: 'Under-feathers', color: '#cdbfae', kind: 'felt' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0105 * hand;
    lathe(m('handle'), [[0, -0.1], [r * 1.1, -0.095], [r * 0.8, -0.08], [r, -0.05], [r, 0.045], [r * 0.8, 0.07], [r * 1.25, 0.085], [r * 1.25, 0.1], [0, 0.105]], xf(), sk, { cols: 8 });
    // a bundle of them: a ring of long ones, a ring of short ones outside it, each a broad blade with a round end, laid over the next
    for (const [ch, n, out, top, w] of worn >= 3 ? ([['trim', 5, 0.03, 0.33, 0.017], ['main', 7, 0.05, 0.27, 0.018]] as const) : ([['trim', 8, 0.034, 0.36, 0.024], ['main', 11, 0.06, 0.3, 0.027]] as const))
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + (ch === 'trim' ? 0.2 : 0), c = Math.cos(a), s = Math.sin(a), up = top - 0.018 * ((i * 5) % 3);
        const line = [[0.008, 0.09], [out * 0.62, 0.14], [out, 0.2], [out * 1.06, 0.26], [out * 0.86, up]].map(([r, y]) => v3(c * r, y, s * r));
        sweep(m(ch), line, (f): [number, number] => [0.005 + w * Math.sqrt(Math.max(0, Math.sin(Math.PI * Math.min(1, 0.06 + 0.94 * f ** 0.8)))), 0.008], sk, { cols: 6, caps: true, up: new Vector3(-s, 0, c) });
      }
  },
});

reg({
  id: 'matchbox',
  label: 'Box of matches',
  about: 'A small box of matches on the open hand, pushed half open on a row of red heads, one match lying across it: 5 by 8 cm. `Give`, `Take`.',
  kind: 'tool',
  ...filed('steam-modern wasteland'),
  channels: { main: { label: 'Sleeve', color: '#b5432f', kind: 'cloth' }, trim: { label: 'Tray & label', color: '#e6dcc0', kind: 'cloth' }, wood: { label: 'Matches', color: '#d9bd85', kind: 'plastic' }, head: { label: 'Heads', color: '#7a2320', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = onPalm(), W = 0.05, L = 0.076, T = 0.018, out = 0.03, put = (x: number, y: number, z: number, a = 0) => lie.clone().multiply(xf([x, y, z], [0, 0, a]));
    // the sleeve, and the tray out of it to the fingertips
    box(m('main'), put(0, 0, T / 2), [W, L, T], sk);
    box(m('trim'), put(0, 0.004, T + 0.0004), [W - 0.012, L - 0.026, 0.001], sk);
    ball(m('main'), put(0, 0.004, T + 0.001).multiply(xf([0, 0, 0], [0, 0, 0], [0.012, 0.016, 0.0008])), sk, { rows: 3, cols: 8 });
    box(m('trim'), put(0, L / 2 + out / 2, 0.003), [W - 0.004, out, 0.004], sk);
    for (const s of [-1, 1]) box(m('trim'), put(s * (W / 2 - 0.003), L / 2 + out / 2, T / 2 - 0.001), [0.002, out, T - 0.004], sk);
    box(m('trim'), put(0, L / 2 + out, T / 2 - 0.001), [W - 0.004, 0.002, T - 0.004], sk);
    const n = worn >= 2 ? 3 : 7;
    for (let i = 0; i < n; i++) {
      const x = -0.018 + i * 0.006;
      box(m('wood'), put(x, L / 2 + 0.011, 0.01), [0.0032, 0.024, 0.0032], sk);
      ball(m('head'), put(x, L / 2 + 0.0235, 0.01).multiply(xf([0, 0, 0], [0, 0, 0], [0.0032, 0.0042, 0.0032])), sk, { rows: 3, cols: 5 });
    }
    box(m('wood'), put(-0.002, -0.004, T + 0.003, 0.9), [0.0034, 0.052, 0.0034], sk);
    ball(m('head'), put(-0.002, -0.004, T + 0.003, 0.9).multiply(xf([0, 0.027, 0], [0, 0, 0], [0.0038, 0.005, 0.0038])), sk, { rows: 3, cols: 5 });
  },
});

reg({
  id: 'chamberstick',
  label: 'Chamber stick',
  about: 'A candle in a broad low dish with a ring to carry it by, for the way up to bed: the fist has the ring, the dish is ahead of it to +Z, the flame 19 cm above the fist (a stub once it is not new). `HoldTorch`, `Bless`.',
  kind: 'light',
  ...filed('medieval-machine wasteland'),
  channels: { main: { label: 'Dish & ring', color: '#a9824a', kind: 'metal' }, wax: { label: 'Candle', color: '#ece4cf', kind: 'plastic' }, glow: { label: 'Flame', color: '#ffc24a', kind: 'glow' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    const Z = 0.105, F = -0.024, at = xf([0, 0, Z]), top = worn >= 2 ? 0.075 : 0.15;
    lathe(m('main'), [[0, F], [0.05, F], [0.072, F + 0.012], [0.075, F + 0.02], [0.071, F + 0.02], [0.05, F + 0.006], [0.018, F + 0.006], [0.014, F + 0.014], [0.0145, F + 0.044], [0.02, F + 0.047], [0.0125, F + 0.048], [0, F + 0.044]], at, sk, { cols: 18 });
    // the ring at its side, in the fist, and the tongue the thumb lies on
    sweep(m('main'), arc(0, 0, 0.021, -160, 160, 10).map(([a, b]) => v3(0, b, -a + 0.004)), 0.0042, sk, { cols: 6 });
    sweep(m('main'), [v3(0, 0.007, 0.024), v3(0, -0.004, 0.034)], 0.0046, sk, { cols: 6 });
    lathe(m('wax'), [[0.0115, F + 0.044], [0.0115, top], [0.008, top + 0.002], [0, top - 0.002]], at, sk, { cols: 8 });
    ball(m('wax'), at.clone().multiply(xf([0.011, top - 0.022, 0.003], [0, 0, 0], [0.0038, 0.016, 0.0038])), sk, { rows: 4, cols: 5 });
    cyl(m('main'), at.clone().multiply(xf([0, top + 0.004, 0])), 0.0008, 0.0012, 0.012, sk, 4);
    ball(m('glow'), at.clone().multiply(xf([0, top + 0.024, 0], [0, 0, 0], [0.0085, 0.021, 0.0085])), sk, { rows: 5, cols: 6, warp: (q) => void (q.y > 0 && ((q.x *= 1 - 0.7 * q.y), (q.z *= 1 - 0.7 * q.y))) });
  },
});

reg({
  id: 'pillow',
  label: 'Pillow',
  about: 'A feather pillow in a striped tick with a frill along its ends, 56 by 40 cm, borne upright against the chest: its middle 24 cm under the grip point. `CarryArms`.',
  kind: 'load',
  ...filed('ancient medieval-modern'),
  channels: { main: { label: 'Pillow', color: '#e7e2d4', kind: 'cloth' }, trim: { label: 'Stripes & frill', color: '#7f93a8', kind: 'cloth' } },
  grip: 'handle',
  thick: 0.014,
  build({ m, sk, worn }) {
    const W = 0.56, H = 0.4, T = worn >= 2 ? 0.055 : 0.078, at = xf([0, -0.045 - H / 2, 0]);
    const plump = (q: Vector3) => {
      const x = Math.sign(q.x) * Math.pow(Math.abs(q.x), 0.42), y = Math.sign(q.y) * Math.pow(Math.abs(q.y), 0.42);
      (q.x = x * (1 - 0.07 * (1 - y * y))), (q.y = y * (1 - 0.09 * (1 - x * x))), (q.z *= 1 + 0.1 * Math.sin(x * 5) * Math.cos(y * 4));
    };
    ball(m('main'), at.clone().multiply(xf([0, 0, 0], [0, 0, 0], [W / 2, H / 2, T])), sk, { rows: 14, cols: 24, warp: plump });
    // the stripes of the tick: the same shape a hair bigger, a slice of it each
    for (const x of [-0.5, 0, 0.5]) for (const s of [-1, 1]) {
      const line = Array.from({ length: 11 }, (_, i) => {
        const y = -0.88 + (i / 10) * 1.76, k = Math.max(0, 1 - Math.pow(Math.abs(x), 1 / 0.42) ** 2 - Math.pow(Math.abs(y), 1 / 0.42) ** 2);
        return v3(x * (W / 2) * (1 - 0.07 * (1 - y * y)), y * (H / 2) * (1 - 0.09 * (1 - x * x)), s * T * Math.sqrt(k) * (1 + 0.1 * Math.sin(x * 5) * Math.cos(y * 4))).applyMatrix4(at);
      });
      sweep(m('trim'), line, () => [0.008, 0.002], sk, { cols: 4, up: new Vector3(1, 0, 0) });
    }
    for (const s of [-1, 1]) {
      const edge = Array.from({ length: 17 }, (_, i) => {
        const y = (i / 8 - 1) * 0.94;
        return v3(s * ((W / 2) * (1 - 0.07 * (1 - y * y)) + 0.004), (y * H) / 2, 0.007 * (i % 2 ? 1 : -1)).applyMatrix4(at);
      });
      sweep(m('trim'), edge, () => [0.0035, 0.015], sk, { cols: 4, caps: true, up: new Vector3(0, 0, 1) });
    }
  },
  spots: () => ({ foot: [0, -0.445, 0], up: [0, 1, 0], middle: [0, -0.245, 0] }),
});

/** The clothes iron: how far its sole is under the fist that has its handle. */
export const IRON = { sole: 0.105, long: 0.19 };

reg({
  id: 'clothesiron',
  label: 'Clothes iron',
  about: 'A flat iron with a wooden handle over it, its sole 10.5 cm from the fist to +Z and its point to +Y: turn +Z down to press with it. `Iron`, over cloth laid on a table; it hangs from the fist in `CarryHung`.',
  kind: 'tool',
  ...filed('renaissance-modern wasteland'),
  channels: { main: { label: 'Iron', color: '#4a4e54', kind: 'metal' }, trim: { label: 'Sole', color: '#b9c0c6', kind: 'metal' }, handle: { label: 'Handle', color: '#7a4a2a', kind: 'plastic' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand }) {
    const { sole: S, long: L } = IRON, at = xf([0, 0.012, S], [-90 * DEG, 0, 0]);
    // the plan of it: square at the heel, its sides bowed to a point (x across, z back in the frame that stands on the sole)
    const plan = (k: number): [number, number][] => [[-0.046, -L / 2], [-0.05, -L / 2 + 0.03], [-0.047, 0.01], [-0.032, 0.055], [-0.012, 0.086], [0, L / 2], [0.012, 0.086], [0.032, 0.055], [0.047, 0.01], [0.05, -L / 2 + 0.03], [0.046, -L / 2]].map(([x, y]) => [x * k, y * k]);
    const lay = (ch: string, k: number, y: number, h: number) => cut(m(ch), sk, plan(k), h, { m: at.clone().multiply(xf([0, y, 0], [-90 * DEG, 0, 0])) });
    lay('trim', 1, 0.004, 0.008);
    lay('main', 0.94, 0.02, 0.026);
    lay('main', 0.8, 0.037, 0.01);
    for (const y of [-0.052, 0.048]) sweep(m('main'), [v3(0, y * 0.9 + 0.012, S - 0.036), v3(0, y + 0.012, 0.034), v3(0, y + (y > 0 ? 0.006 : -0.004), 0.004)], (): [number, number] => [0.008, 0.005], sk, { cols: 6, up: new Vector3(1, 0, 0) });
    lathe(m('handle'), [[0, -0.066], [0.009, -0.064], [0.0125 * hand, -0.05], [0.0135 * hand, 0], [0.0125 * hand, 0.05], [0.009, 0.064], [0, 0.066]], xf(), sk, { cols: 8 });
  },
  spots: () => ({ foot: [0, 0.012, IRON.sole], up: [0, 0, -1] }),
});

/** The drop spindle: how far its whorl and its foot are under the hand that has the wool. */
export const SPINDLE = { whorl: 0.5, foot: 0.68 };

reg({
  id: 'spindle',
  label: 'Drop spindle',
  about: 'A drop spindle on its thread: a cloud of combed wool in the fist, the thread 40 cm down from it, and the stick with the yarn wound on it and a round whorl near its foot. It hangs to +Z, its foot 68 cm from the fist. `Spin` (the other hand twirls it by the foot).',
  kind: 'tool',
  ...filed('ancient medieval-steam | prehistoric norse'),
  channels: { main: { label: 'Stick', color: '#a9783f', kind: 'plastic' }, trim: { label: 'Whorl', color: '#8a5a3a', kind: 'plastic' }, wool: { label: 'Wool & yarn', color: '#e4dcc8', kind: 'felt' } },
  grip: 'handle',
  thick: 0.012,
  hangs: true,
  build({ m, sk, worn }) {
    const { whorl: W, foot: F } = SPINDLE, at = xf([0, 0, F], [-90 * DEG, 0, 0]);
    // the wool: a tuft each side of the fist, drawn to a thread under it
    ball(m('wool'), xf([0.004, 0.062, -0.004], [0.3, 0, 0], [0.026, 0.044, 0.03]), sk, { rows: 6, cols: 9, warp: (q) => void (q.x += 0.12 * Math.sin(q.y * 7) + 0.1 * Math.cos(q.z * 6)) });
    ball(m('wool'), xf([0, -0.052, 0.004], [-0.3, 0, 0], [0.019, 0.028, 0.02]), sk, { rows: 6, cols: 8, warp: (q) => void (q.x += 0.12 * Math.sin(q.y * 6)) });
    cyl(m('wool'), xf(), 0.011, 0.011, 0.09, sk, 7);
    sweep(m('wool'), [v3(0, 0, 0.004), v3(0, 0, 0.04), v3(0, 0, 0.1), v3(0, 0, 0.42)], (f) => Math.max(0.0013, 0.009 * (1 - 5 * f)), sk, { cols: 5 });
    // the spindle, y up from its foot
    lathe(m('main'), [[0, 0], [0.0035, 0.004], [0.0052, 0.1], [0.0052, 0.18], [0.003, 0.262], [0, 0.264]], at, sk, { cols: 6 });
    lathe(m('trim'), [[0.005, F - W - 0.013], [0.024, F - W - 0.012], [0.032, F - W - 0.003], [0.032, F - W + 0.003], [0.02, F - W + 0.011], [0.005, F - W + 0.012]], at, sk, { cols: 14 });
    lathe(m('wool'), worn >= 2 ? [[0.005, F - W + 0.014], [0.011, F - W + 0.02], [0.005, F - W + 0.05]] : [[0.005, F - W + 0.012], [0.024, F - W + 0.018], [0.02, F - W + 0.034], [0.005, F - W + 0.072]], at, sk, { cols: 10 });
  },
});

/** The needles of `Knit`: how far their points are out past the fist. */
export const NEEDLE = 0.15;

reg({
  id: 'knitting',
  label: 'Knitting',
  about: 'A wooden knitting needle with a hand of knitting on it, ribbed and striped: the needle in the left fist, its point 15 cm out past the thumb, the piece hanging to +Z from the stitches on it, 24 cm of it, and the yarn off its end. The other needle is the `knitneedle`: `Knit`.',
  kind: 'tool',
  ...filed('medieval-modern'),
  channels: { main: { label: 'Needle', color: '#b98a4e', kind: 'plastic' }, wool: { label: 'Wool', color: '#9a3b3b', kind: 'felt' }, trim: { label: 'Stripes', color: '#e2d6bc', kind: 'felt' } },
  grip: 'handle',
  thick: 0.01,
  build({ m, sk, worn }) {
    rod(m('main'), sk, 0.0036, -0.11, NEEDLE - 0.02, { segs: 6 });
    rod(m('main'), sk, 0.0036, NEEDLE - 0.02, NEEDLE, { segs: 6, r1: 0.0006 });
    ball(m('main'), xf([0, -0.112, 0], [0, 0, 0], 0.0075), sk, { rows: 4, cols: 7 });
    // the stitches on the needle, and the piece below them in ribs, a stripe of the second colour in it
    const y0 = 0.046, y1 = 0.128, rows = worn >= 2 ? 5 : 8, H = 0.24;
    for (let i = 0; i < 9; i++) sweep(m('wool'), ring(0, 0.0058, 7).map((p) => v3(p.x, y0 + 0.004 + (i / 8) * (y1 - y0 - 0.008), p.z)), 0.0026, sk, { closed: true, cols: 4 });
    for (let r = 0; r < rows; r++) {
      const z0 = 0.004 + (r / 8) * H, h = H / 8, wide = 0.052 * (r / 8);
      const n = 10, stripe = r === 3 || r === 5;
      for (let i = 0; i < n; i++) {
        const y = y0 - wide + ((i + 0.5) / n) * (y1 - y0 + wide * 1.2);
        ball(m(stripe ? 'trim' : 'wool'), xf([0.004 * Math.sin(r * 0.9 + i * 0.6), y, z0 + h / 2], [0, 0, 0], [0.0052, ((y1 - y0 + wide * 1.2) / n) * 0.62, h * 0.62]), sk, { rows: 4, cols: 6 });
      }
    }
    // the yarn, from the last stitch away to its ball
    sweep(m('wool'), [v3(0, y1, 0.004), v3(0.01, y1 + 0.02, 0.05), v3(0.012, y1 + 0.014, 0.16), v3(0.01, y1 - 0.01, 0.3)], 0.0021, sk, { cols: 4 });
    ball(m('wool'), xf([0.01, y1 - 0.012, 0.335], [0, 0, 0], 0.036), sk, { rows: 6, cols: 9 });
    for (const a of [0.2, 1.2, 2.2]) sweep(m('trim'), ring(0, 0.0362, 10).map((p) => p.applyMatrix4(xf([0.01, y1 - 0.012, 0.335], [a, a * 1.3, 0]))), 0.0016, sk, { closed: true, cols: 3 });
  },
});

reg({
  id: 'knitneedle',
  label: 'Knitting needle',
  about: 'The second needle of the `knitting`, in the right fist: its point 15 cm out past the thumb. `Knit`.',
  kind: 'tool',
  ...filed('medieval-modern'),
  channels: { main: { label: 'Needle', color: '#b98a4e', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.01,
  build({ m, sk }) {
    rod(m('main'), sk, 0.0036, -0.11, NEEDLE - 0.02, { segs: 6 });
    rod(m('main'), sk, 0.0036, NEEDLE - 0.02, NEEDLE, { segs: 6, r1: 0.0006 });
    ball(m('main'), xf([0, -0.112, 0], [0, 0, 0], 0.0075), sk, { rows: 4, cols: 7 });
  },
});

/** The comb, and the brush: how far past the thumb the middle of the teeth is, and how far to the palm's side their points are. */
export const COMB = { at: 0.105, teeth: 0.03 };

reg({
  id: 'comb',
  label: 'Comb',
  about: 'A comb of horn 19 cm long, held by its end: its teeth from the thumb outwards, their points to +Z (gaps in an old one). `Comb`.',
  kind: 'tool',
  channels: { main: { label: 'Comb', color: '#8a6238', kind: 'plastic' }, trim: { label: 'Band', color: '#d9c48a', kind: 'metal' } },
  grip: 'handle',
  thick: 0.01,
  build({ m, sk, worn }) {
    box(m('main'), xf([0, 0.055, -0.004]), [0.0065, 0.21, 0.02], sk);
    ball(m('main'), xf([0, -0.05, -0.004], [0, 0, 0], [0.0033, 0.012, 0.01]), sk, { rows: 5, cols: 8 });
    box(m('trim'), xf([0, 0.042, -0.004]), [0.008, 0.005, 0.022], sk);
    const n = 17;
    for (let i = 0; i < n; i++) {
      if (worn >= 3 && (i % 6 === 2 || i === 9)) continue;
      const y = 0.054 + (i / (n - 1)) * 0.102, end = i === 0 || i === n - 1;
      box(m('main'), xf([0, y, 0.006 + COMB.teeth / 2 - 0.004]), [end ? 0.0062 : 0.0042, end ? 0.006 : 0.0036, COMB.teeth], sk);
    }
  },
});

reg({
  id: 'hairbrush',
  label: 'Hair brush',
  about: 'A hair brush with an oval back and a turned handle, its bristles to +Z, 10 cm out past the thumb. `Comb`.',
  kind: 'tool',
  ...filed('ancient medieval-modern'),
  channels: { main: { label: 'Back & handle', color: '#6a3f2a', kind: 'plastic' }, trim: { label: 'Bristles', color: '#e0d2ae', kind: 'straw' }, metal: { label: 'Inlay', color: '#c7a24c', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const g = 0.0105 * hand, C = COMB.at + 0.004;
    lathe(m('main'), [[0, -0.075], [g * 0.9, -0.07], [g, -0.045], [g * 0.85, 0.005], [g * 0.6, 0.042], [g * 0.9, 0.056]], xf([0, 0, 0], [0, 0, 0], [1, 1, 0.8]), sk, { cols: 8 });
    ball(m('main'), xf([0, C, -0.002], [0, 0, 0], [0.031, 0.056, 0.0085]), sk, { rows: 7, cols: 14, warp: (q) => void ((q.z = Math.sign(q.z) * Math.pow(Math.abs(q.z), 0.6))) });
    sweep(m('metal'), ring(0, 1, 16).map((p) => v3(p.x * 0.021, C + p.z * 0.042, -0.0098)), 0.0018, sk, { closed: true, cols: 4 });
    const splay = worn >= 2 ? 0.45 : 0.16;
    for (let j = -4; j <= 4; j++) for (let i = -2; i <= 2; i++) {
      const x = i * 0.0098 + (j % 2 ? 0.0049 : 0), y = j * 0.0108;
      if ((x / 0.026) ** 2 + (y / 0.05) ** 2 > 1 || (worn >= 3 && (i + j * 3 + 12) % 4 === 0)) continue;
      box(m('trim'), xf([x, C + y, 0.013], [-y * splay * 12, x * splay * 14, 0]), [0.0042, 0.0042, 0.018], sk);
    }
  },
});

/** The razor: how far past the thumb the middle of its blade is, and how far to +Z its edge. */
export const RAZOR = { at: 0.085, edge: 0.02 };

reg({
  id: 'razor',
  label: 'Razor',
  about: 'A cut-throat razor opened out, its tang in the fist and its scales folded back over the knuckles: the blade 5 to 12 cm out past the thumb, its edge to +Z. `Shave`, with the `handmirror`.',
  kind: 'tool',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Blade', color: '#c9d0d6', kind: 'metal' }, handle: { label: 'Scales', color: '#e4dcc4', kind: 'plastic' }, trim: { label: 'Pins', color: '#b58f3f', kind: 'metal' } },
  grip: 'handle',
  thick: 0.012,
  build({ m, sk, worn }) {
    cut(m('main'), sk, [[-0.007, 0.045], [-0.007, 0.128], [0.002, 0.131], [0.018, 0.124], ...(worn >= 3 ? ([[0.02, 0.1], [0.014, 0.096], [0.02, 0.091]] as [number, number][]) : []), [RAZOR.edge, 0.054], [0.008, 0.044]], 0.0042, { m: xf([0, 0, 0], [0, -90 * DEG, 0]) });
    rod(m('main'), sk, 0.005, -0.052, 0.05, { flat: 1.2, segs: 6 });
    // the scales, turned right back: down past the little finger
    for (const s of [-1, 1]) sweep(m('handle'), [v3(s * 0.0055, 0.04, -0.004), v3(s * 0.0058, -0.02, -0.016), v3(s * 0.0056, -0.09, -0.016), v3(s * 0.0052, -0.122, -0.004)], (): [number, number] => [0.0018, 0.0075], sk, { cols: 6, caps: true, up: new Vector3(1, 0, 0) });
    for (const [y, z] of [[0.034, -0.005], [-0.116, -0.007]]) cyl(m('trim'), xf([0, y, z], [0, 0, 90 * DEG]), 0.0036, 0.0036, 0.016, sk, 7);
  },
});

/** The hand bell: how far its mouth is out past the thumb. */
export const HANDBELL = 0.175;

reg({
  id: 'handbell',
  label: 'Hand bell',
  about: 'A brass bell on a turned handle, held by the handle: its mouth 17.5 cm out past the thumb and 11 cm across, the clapper a part of its own (part `clapper`) that swings in it. A town crier\'s, a school\'s, a butler\'s. `RingBell`.',
  kind: 'tool',
  ...filed('medieval-modern wasteland'),
  channels: { main: { label: 'Bell', color: '#c79b41', kind: 'metal' }, handle: { label: 'Handle', color: '#4c2f1f', kind: 'plastic' }, trim: { label: 'Clapper', color: '#4a4f55', kind: 'metal' } },
  grip: 'handle',
  build({ m, part, sk, hand }) {
    const r = 0.0115 * hand, H = HANDBELL;
    lathe(m('handle'), [[0, -0.082], [r * 1.1, -0.078], [r * 1.25, -0.066], [r * 0.85, -0.05], [r * 1.1, -0.01], [r, 0.03], [r * 0.75, 0.05], [r * 1.2, 0.056], [r * 1.2, 0.064], [0, 0.066]], xf(), sk, { cols: 9 });
    lathe(m('main'), [[0, 0.064], [0.012, 0.064], [0.024, 0.07], [0.032, 0.086], [0.035, 0.112], [0.041, 0.142], [0.054, H - 0.006], [0.055, H], [0.051, H], [0.037, 0.142], [0.031, 0.112], [0.027, 0.088], [0, 0.074]], xf(), sk, { cols: 18 });
    for (const y of [0.1, H - 0.016]) sweep(m('main'), ring(y, y < 0.12 ? 0.0345 : 0.0492, 18), 0.0018, sk, { closed: true, cols: 4 });
    const c = part('clapper')('trim');
    rod(c, sk, 0.0032, 0.078, 0.16, { segs: 5 });
    ball(c, xf([0, 0.164, 0], [0, 0, 0], [0.012, 0.013, 0.012]), sk, { rows: 5, cols: 8 });
  },
  moves: { clapper: { about: 'the clapper: against the near lip of the bell, or swung over to the far one', at: [0, 0.078, 0], turn: [46, 0, 0] } },
});

reg({
  id: 'parasol',
  label: 'Parasol',
  about: 'A sunshade of thin stuff with a scalloped, fringed edge on a slim shaft, a knob to its handle: 80 cm across, its top 78 cm over the fist (a panel gone from a torn one). `Umbrella`.',
  kind: 'tool',
  ...filed('eastasia southasia ancient medieval | sail-machine'),
  channels: { main: { label: 'Canopy', color: '#e7cfc4', kind: 'cloth' }, trim: { label: 'Edge & bands', color: '#b5646a', kind: 'cloth' }, handle: { label: 'Shaft & knob', color: '#a87b4a', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0095 * hand, TOP = 0.76, R = 0.42;
    lathe(m('handle'), [[0, -0.108], [0.012, -0.104], [0.015, -0.092], [0.009, -0.078], [r, -0.06], [r, 0.06], [0.0052, 0.09], [0.0052, TOP + 0.03], [0.002, TOP + 0.06], [0, TOP + 0.06]], xf(), sk, { cols: 8 });
    const dome: [number, number][] = [[0, TOP + 0.004], [0.12, TOP - 0.02], [0.24, TOP - 0.066], [0.34, TOP - 0.124], [R, TOP - 0.19]], n = 12;
    const scallop = (q: Vector3, a: number) => {
      const o = Math.hypot(q.x, q.z);
      if (o > 0.3) q.y += (o > 0.4 ? 0.022 : 0.006) * Math.abs(Math.sin((a * n) / 2)) - 0.004;
    };
    const o = worn >= 3 ? { arc: [TAU / n, TAU] as [number, number] } : {};
    lathe(m('main'), [...dome, ...dome.slice(0, -1).reverse().map(([x, y]): [number, number] => [Math.max(0, x - 0.004), y - 0.006])], xf(), sk, { cols: 48, warp: scallop, ...o });
    lathe(m('trim'), [[0.27, TOP - 0.077], [0.272, TOP - 0.077 + 0.0035], [0.306, TOP - 0.1 + 0.0035], [0.308, TOP - 0.103]], xf(), sk, { cols: 48, warp: scallop, ...o });
    // the fringe under its edge
    for (let i = worn >= 3 ? 3 : 0; i < 36; i++) {
      const a = (i / 36) * TAU, y = TOP - 0.19 + 0.022 * Math.abs(Math.sin((a * n) / 2)) - 0.004;
      box(m('trim'), xf([Math.cos(a) * R, y - 0.013, Math.sin(a) * R], [0, -a, 0]), [0.003, 0.03, 0.022], sk);
    }
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU, c = Math.cos(a), z = Math.sin(a);
      sweep(m('handle'), [v3(c * 0.008, 0.48, z * 0.008), v3(c * 0.23, TOP - 0.07, z * 0.23)], 0.0023, sk, { cols: 4 });
    }
    cyl(m('handle'), xf([0, 0.48, 0]), 0.01, 0.01, 0.026, sk, 8);
  },
});

/** The swaddled child: how long it is, and how thick through the middle. */
export const BABY = { long: 0.5, thick: 0.15 };

reg({
  id: 'baby',
  label: 'Baby in swaddling',
  about: 'A sleeping baby wrapped to the chin in a blanket, a band wound round it and a cap on its head: 50 cm long, the crown to +Y and the face to +Z, its middle at the origin. It is borne on the chest in both arms (`Cradle`), its head in the crook of the left one.',
  kind: 'load',
  channels: { main: { label: 'Blanket', color: '#e4d9c0', kind: 'cloth' }, trim: { label: 'Band & cap', color: '#a9bccb', kind: 'cloth' }, skin: { label: 'Face', color: '#e2b08c', kind: 'plastic' }, ink: { label: 'Eyes & mouth', color: '#6a3a2e', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const head = 0.168;
    // the bundle: broad at the shoulders, in at the feet, its end folded up
    lathe(m('main'), [[0, -0.25], [0.034, -0.246], [0.052, -0.225], [0.06, -0.15], [0.074, -0.03], [0.084, 0.05], [0.076, 0.1], [0.052, 0.118], [0, 0.12]], xf([0, 0, 0], [0, 0, 0], [1.12, 1, 0.9]), sk, { cols: 16 });
    ball(m('main'), xf([0, -0.17, 0.036], [0.15, 0, 0], [0.052, 0.062, 0.026]), sk, { rows: 6, cols: 10 });
    // the band crossed over it, three turns
    for (const [y, r, k] of [[-0.12, 0.068, 0.05], [-0.035, 0.0765, -0.05], [0.045, 0.0865, 0.05]] as const) lathe(m('trim'), [[r - 0.006, -0.013], [r + 0.0014, -0.011], [r + 0.0014, 0.011], [r - 0.006, 0.013]], xf([0, y, 0], [0, 0, 0], [1.12, 1, 0.92]), sk, { cols: 18, warp: (q) => void (q.y += (k * q.z) / r) });
    // the head, its cap, the fold of the blanket round it
    ball(m('skin'), xf([0, head, 0.006], [0, 0, 0], [0.056, 0.064, 0.06]), sk, { rows: 9, cols: 12 });
    ball(m('trim'), xf([0, head + 0.006, -0.002], [-0.25, 0, 0], [0.0605, 0.069, 0.0645]), sk, { rows: 9, cols: 14, warp: (q) => void (q.z > 0.45 && q.y < 0.72 && ((q.x *= 0.8), (q.z *= 0.5), (q.y *= 0.8))) });
    sweep(m('main'), arc(0, 0, 0.062, 200, 340, 8).map(([a, b]) => v3(a, head + b * 0.9 + 0.004, 0.02 + 0.02 * Math.abs(b / 0.062))), 0.0125, sk, { cols: 6, caps: true });
    if (worn < 3) ball(m('trim'), xf([0, head + 0.07, -0.02], [0, 0, 0], 0.0105), sk, { rows: 4, cols: 7 });
    for (const s of [-1, 1]) {
      sweep(m('ink'), [v3(s * 0.012, head + 0.004, 0.0635), v3(s * 0.021, head - 0.0005, 0.063), v3(s * 0.031, head + 0.004, 0.0585)], 0.0018, sk, { cols: 4 });
      ball(m('skin'), xf([s * 0.03, head - 0.02, 0.046], [0, 0, 0], [0.017, 0.016, 0.014]), sk, { rows: 4, cols: 7 });
    }
    ball(m('skin'), xf([0, head - 0.012, 0.0665], [0, 0, 0], [0.0075, 0.0065, 0.0062]), sk, { rows: 4, cols: 6 });
    box(m('ink'), xf([0, head - 0.03, 0.0605]), [0.013, 0.0028, 0.004], sk);
  },
  spots: () => ({ foot: [0, -0.25, 0], up: [0, 1, 0], middle: [0, 0, 0] }),
});

reg({
  id: 'doll',
  label: 'Rag doll',
  about: 'A rag doll in an apron, wool for its hair and two buttons for its eyes, lying along the open hand with its legs over the fingertips: 26 cm long (an eye lost once it is not new). `Give`, `Take`.',
  kind: 'toy',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Dress', color: '#a8443c', kind: 'cloth' }, skin: { label: 'Linen', color: '#e6cfa8', kind: 'cloth' }, hair: { label: 'Wool', color: '#7a4a24', kind: 'felt' }, trim: { label: 'Apron', color: '#efe9d8', kind: 'cloth' }, ink: { label: 'Buttons & mouth', color: '#2c2a2a', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk, worn }) {
    // y from its feet to its head: its head by the wrist, z up off the hand
    const lie = onPalm().multiply(xf([0, 0.03, 0.016], [0, 0, 180 * DEG])), put = (x: number, y: number, z: number, a = 0) => lie.clone().multiply(xf([x, y, z], [0, 0, a]));
    lathe(m('main'), [[0, 0.055], [0.022, 0.05], [0.026, 0.02], [0.03, -0.01], [0.052, -0.055], [0.05, -0.058], [0, -0.05]], lie.clone().multiply(xf([0, 0, 0], [0, 0, 0], [1, 1, 0.5])), sk, { cols: 12 });
    box(m('trim'), put(0, -0.012, 0.0135).multiply(xf([0, 0, 0.004], [-0.16, 0, 0])), [0.044, 0.066, 0.003], sk);
    ball(m('skin'), put(0, 0.083, 0).multiply(xf([0, 0, 0], [0, 0, 0], [0.028, 0.03, 0.02])), sk, { rows: 7, cols: 10 });
    for (const s of [-1, 1]) {
      sweep(m('main'), [v3(s * 0.02, 0.046, 0), v3(s * 0.046, 0.024, 0.004)].map((p) => p.applyMatrix4(lie)), 0.0095, sk, { cols: 6, caps: true });
      sweep(m('skin'), [v3(s * 0.044, 0.026, 0.004), v3(s * 0.066, 0.002, 0.004)].map((p) => p.applyMatrix4(lie)), 0.0068, sk, { cols: 6, caps: true });
      sweep(m('skin'), [v3(s * 0.016, -0.05, 0), v3(s * 0.02, -0.1, -0.004), v3(s * 0.021, -0.122, -0.016)].map((p) => p.applyMatrix4(lie)), 0.0085, sk, { cols: 6, caps: true });
      ball(m('ink'), put(s * 0.021, -0.128, -0.014).multiply(xf([0, 0, 0], [0, 0, 0], [0.0105, 0.012, 0.012])), sk, { rows: 4, cols: 7 });
      sweep(m('hair'), [v3(s * 0.022, 0.1, 0.004), v3(s * 0.034, 0.078, 0.004), v3(s * 0.034, 0.045, 0.006)].map((p) => p.applyMatrix4(lie)), 0.0075, sk, { cols: 6, caps: true });
      if (worn < 2 || s < 0) cyl(m('ink'), put(s * 0.0095, 0.086, 0.0186).multiply(xf([0, 0, 0], [90 * DEG, 0, 0])), 0.0038, 0.0038, 0.003, sk, 7);
    }
    ball(m('hair'), put(0, 0.096, -0.002).multiply(xf([0, 0, 0], [0, 0, 0], [0.031, 0.024, 0.0215])), sk, { rows: 6, cols: 10, warp: (q) => void (q.y < 0 && q.z > 0 && (q.z *= 0.4)) });
    sweep(m('ink'), [v3(-0.008, 0.073, 0.0178), v3(0, 0.0695, 0.0182), v3(0.008, 0.073, 0.0178)].map((p) => p.applyMatrix4(lie)), 0.0015, sk, { cols: 4 });
  },
});

reg({
  id: 'toyhorse',
  label: 'Toy horse',
  about: 'A painted wooden horse on a board with four wheels and a string to pull it by, standing on the open hand, its head to the fingertips: 13 cm long (a wheel gone once it is worn out). `Give`, `Take`.',
  kind: 'toy',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Horse', color: '#b9783a', kind: 'plastic' }, trim: { label: 'Mane, tail & hooves', color: '#3b2a20', kind: 'plastic' }, paint: { label: 'Saddle & wheels', color: '#a83232', kind: 'plastic' }, wood: { label: 'Board', color: '#7f9a5a', kind: 'plastic' }, cord: { label: 'String', color: '#d8cba8', kind: 'cloth' } },
  grip: 'item',
  build({ m, sk, worn }) {
    // y along the board to its front, z up
    const lie = onPalm(), put = (x: number, y: number, z: number, r: [number, number, number] = [0, 0, 0]) => lie.clone().multiply(xf([x, y, z], r));
    box(m('wood'), put(0, 0.005, 0.017), [0.05, 0.13, 0.008], sk);
    for (const x of [-1, 1]) for (const y of [-0.04, 0.05]) if (worn < 3 || x < 0 || y < 0) cyl(m('paint'), put(x * 0.03, y, 0.012, [0, 0, 90 * DEG]), 0.012, 0.012, 0.008, sk, 10);
    ball(m('main'), put(0, 0.002, 0.072).multiply(xf([0, 0, 0], [0, 0, 0], [0.017, 0.042, 0.019])), sk, { rows: 7, cols: 10 });
    for (const x of [-1, 1]) for (const y of [-0.03, 0.034]) {
      sweep(m('main'), [v3(x * 0.01, y, 0.066), v3(x * 0.012, y + (y > 0 ? 0.004 : -0.004), 0.03)].map((p) => p.applyMatrix4(lie)), (f) => 0.0078 - 0.0026 * f, sk, { cols: 6, caps: true });
      ball(m('trim'), put(x * 0.012, y + (y > 0 ? 0.004 : -0.004), 0.025).multiply(xf([0, 0, 0], [0, 0, 0], [0.0062, 0.0068, 0.0052])), sk, { rows: 4, cols: 6 });
    }
    sweep(m('main'), [v3(0, 0.028, 0.078), v3(0, 0.048, 0.1), v3(0, 0.056, 0.118)].map((p) => p.applyMatrix4(lie)), (f) => 0.0135 - 0.004 * f, sk, { cols: 7, caps: true });
    ball(m('main'), put(0, 0.066, 0.119, [-0.5, 0, 0]).multiply(xf([0, 0, 0], [0, 0, 0], [0.0088, 0.02, 0.0105])), sk, { rows: 6, cols: 8 });
    for (const x of [-1, 1]) {
      ball(m('main'), put(x * 0.006, 0.052, 0.133).multiply(xf([0, 0, 0], [0, 0, 0], [0.0032, 0.0036, 0.008])), sk, { rows: 4, cols: 5 });
      ball(m('trim'), put(x * 0.0085, 0.064, 0.122).multiply(xf([0, 0, 0], [0, 0, 0], [0.0022, 0.0028, 0.0028])), sk, { rows: 3, cols: 5 });
    }
    sweep(m('trim'), [v3(0, 0.049, 0.131), v3(0, 0.036, 0.112), v3(0, 0.018, 0.092)].map((p) => p.applyMatrix4(lie)), () => [0.0036, 0.0075], sk, { cols: 5, caps: true, up: new Vector3(0, 1, 0) });
    sweep(m('trim'), [v3(0, -0.038, 0.08), v3(0, -0.053, 0.068), v3(0, -0.055, 0.044)].map((p) => p.applyMatrix4(lie)), 0.0052, sk, { cols: 5, caps: true });
    ball(m('paint'), put(0, -0.002, 0.078).multiply(xf([0, 0, 0], [0, 0, 0], [0.0182, 0.018, 0.016])), sk, { rows: 6, cols: 10, warp: (q) => void (q.z < -0.2 && (q.z = -0.2)) });
    sweep(m('cord'), [v3(0, 0.07, 0.018), v3(0.012, 0.088, 0.012), v3(0.026, 0.096, -0.012), v3(0.03, 0.094, -0.05)].map((p) => p.applyMatrix4(lie)), 0.0019, sk, { cols: 4 });
    ball(m('paint'), put(0.03, 0.094, -0.054).multiply(xf([0, 0, 0], [0, 0, 0], 0.0065)), sk, { rows: 4, cols: 6 });
  },
});
