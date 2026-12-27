import { Matrix4, PlaneGeometry, Quaternion, Vector3 } from 'three';
import { Skin } from '../core/bones';
import { addGeometry, Sink, sweep } from '../core/builder';
import { clamp, DEG, TAU, hyp } from '../core/math';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { SLUNG } from '../hold';
import { arc, circle, cut, DEFS, EDGE, FLAT, PALM, PropKind, reg, ring, rod } from './base';
import { filed } from '../parts/worlds';

// The things of a house and its yard: what is cooked, cleaned, written and carried with.

/** A key: held by its bow at the origin, the bit `len` out along +Y and turned to +X. */
function keyShape(sink: Sink, sk: Skin, len: number, m: Matrix4 = FLAT, z = 0): void {
  const w = 0.0028, bow = 0.011, a = Math.asin(w / bow) / DEG;
  const pts: [number, number][] = [
    ...arc(0, 0, bow, 90 + a, 450 - a, 10),
    [w, len - 0.014], [0.011, len - 0.014], [0.011, len - 0.009], [0.007, len - 0.009], [0.007, len - 0.005], [0.011, len - 0.005], [0.011, len], [-w, len],
  ];
  cut(sink, sk, pts, 0.0026, { z, m, holes: [circle(0, -0.001, 0.0055, 8)] });
}

reg({
  id: 'broom',
  label: 'Broom',
  about: 'A long-handled broom: `Sweep` holds it near the top of its stick, the bristles 1.17 m down from the fist.',
  channels: { handle: { label: 'Stick', color: '#b98b4e', kind: 'plastic' }, head: { label: 'Head', color: '#7a4f2c', kind: 'plastic' }, bristle: { label: 'Bristles', color: '#c9a45a', kind: 'straw' }, band: { label: 'Binding', color: '#4a3524', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.013 * hand;
    rod(m('handle'), sk, r, -1.055, 0.1);
    ball(m('handle'), xf([0, 0.1, 0], [0, 0, 0], [r, r * 0.8, r]), sk, { rows: 4, cols: 8 });
    box(m('head'), xf([0, -1.075, 0]), [0.3, 0.045, 0.055], sk);
    // bristles in bundles, splayed a little; a worn broom has lost the ends of some
    for (let i = 0; i < 6; i++) {
      const x = -0.125 + i * 0.05, short = worn >= 2 && i % 3 === 1 ? 0.03 : 0;
      cyl(m('bristle'), xf([x, -1.146 + short / 2, 0], [0, 0, (i - 2.5) * 0.03], [1, 1, 0.8]), 0.021, 0.028, 0.1 - short, sk, 6);
    }
    box(m('band'), xf([0, -1.108, 0]), [0.304, 0.012, 0.05], sk);
  },
});

reg({
  id: 'spoon',
  label: 'Wooden spoon',
  about: 'A long cooking spoon: `Stir` has its bowl 23 cm from the fist, down in the pot.',
  channels: { main: { label: 'Wood', color: '#b98b4e', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    rod(m('main'), sk, 0.0085 * hand, -0.07, 0.205, { r1: 0.0065, flat: 0.8 });
    ball(m('main'), xf([0, 0.232, 0.003], [0, 0, 0], [0.023, 0.031, 0.009]), sk, { rows: 6, cols: 10, warp: (q) => q.z > 0 && (q.z *= 0.35) });
  },
});

reg({
  id: 'knife',
  label: 'Kitchen knife',
  about: 'A cook\'s knife, its edge to +Z: `Slice` brings it down on the board.',
  channels: { handle: { label: 'Handle', color: '#2e2a26', kind: 'plastic' }, blade: { label: 'Blade', color: '#b9c0c6', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    rod(m('handle'), sk, 0.0105 * hand, -0.07, 0.05, { flat: 1.5, segs: 8 });
    for (const y of [-0.035, 0.015]) ball(m('blade'), xf([0, y, 0], [0, 0, 0], [0.0125 * hand, 0.004, 0.004]), sk, { rows: 3, cols: 6 });
    // the spine runs straight to the point, the edge curves up to it
    cut(m('blade'), sk, [[-0.008, 0.05], [0.032, 0.05], [0.032, 0.165], [0.027, 0.205], [0.014, 0.236], [-0.008, 0.25]], 0.003, { m: EDGE });
  },
});

reg({
  id: 'cloth',
  label: 'Cloth',
  about: 'A rag or a dishcloth, flat under the palm: `Wipe` takes it over the table.',
  channels: { main: { label: 'Cloth', color: '#d8cfb4' }, stripe: { label: 'Stripes', color: '#b2452f' } },
  grip: 'item',
  build({ m, sk, worn }) {
    // a soft square with a ripple in it, lying in the plane the palm presses on
    const lay = (ch: string, y: number, hy: number, t: number) =>
      ball(m(ch), xf([0.0125, y, 0.03], [0, 0, 0], [t, hy, 0.088]), sk, {
        rows: 6,
        cols: 12,
        warp(q) {
          q.y = Math.sign(q.y) * Math.pow(Math.abs(q.y), 0.55);
          q.z = Math.sign(q.z) * Math.pow(Math.abs(q.z), 0.55);
          q.x += 0.25 * Math.sin((q.y * hy + y) * 60) * Math.sin(q.z * 4);
          if (worn >= 2 && q.y > 0.6 && q.z > 0.6) (q.y -= 0.25), (q.z -= 0.2);
        },
      });
    lay('main', 0, 0.068, 0.009);
    for (const y of [-0.04, 0.04]) lay('stripe', y, 0.007, 0.0097);
  },
});

reg({
  id: 'pen',
  label: 'Pen',
  about: 'A pen or a pencil in the fingertips, point down: `Write` and `TakeNotes`.',
  channels: { main: { label: 'Barrel', color: '#27425e', kind: 'plastic' }, tip: { label: 'Point & clip', color: '#c9a94e', kind: 'metal' } },
  grip: 'item',
  pinch: true,
  build({ m, sk }) {
    rod(m('main'), sk, 0.0042, -0.024, 0.108, { segs: 6 });
    ball(m('main'), xf([0, 0.108, 0], [0, 0, 0], [0.0042, 0.003, 0.0042]), sk, { rows: 3, cols: 6 });
    rod(m('tip'), sk, 0.0008, -0.035, -0.024, { r1: 0.0042, segs: 6 });
    box(m('tip'), xf([0, 0.09, 0.0048]), [0.002, 0.034, 0.0016], sk);
  },
});

/** Lines of writing down a page: `n` of them from `top`, `gap` apart, on the face at `z`. */
function written(sink: Sink, sk: Skin, x: number, top: number, w: number, n: number, gap: number, z: number): void {
  for (let i = 0; i < n; i++) box(sink, xf([x - (i % 3 === 2 ? w * 0.15 : 0), top - i * gap, z]), [w * (i % 3 === 2 ? 0.7 : 1), 0.0035, 0.0006], sk);
}

reg({
  id: 'board',
  label: 'Clipboard',
  about: 'A clipboard, a pad or a slate lying on the open left hand: its back on the palm, its face to +Z and its top to +Y. `TakeNotes`.',
  channels: { main: { label: 'Board', color: '#7a5433', kind: 'plastic' }, paper: { label: 'Paper', color: '#ebe5d2' }, clip: { label: 'Clip', color: '#aeb6bd', kind: 'metal' }, lines: { label: 'Writing', color: '#3b3f4a', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, hand }) {
    // its back on the palm, the hand under its left half
    const z = -PALM * hand;
    box(m('main'), xf([0.05, 0.02, z + 0.003]), [0.22, 0.31, 0.006], sk);
    box(m('paper'), xf([0.05, 0.008, z + 0.0072]), [0.19, 0.262, 0.0024], sk);
    box(m('clip'), xf([0.05, 0.158, z + 0.0095]), [0.085, 0.024, 0.007], sk);
    cyl(m('clip'), xf([0.05, 0.168, z + 0.0135], [0, 0, 90 * DEG]), 0.0045, 0.0045, 0.06, sk, 6);
    written(m('lines'), sk, 0.045, 0.105, 0.15, 6, 0.036, z + 0.0086);
  },
});

reg({
  id: 'book',
  label: 'Book',
  about: 'A ledger or a logbook, open on the left hand: its spine on the palm, its pages to +Z and their tops to +Y. `Read`.',
  channels: { main: { label: 'Cover', color: '#6b2f2a', kind: 'leather' }, paper: { label: 'Pages', color: '#ebe5d2' }, lines: { label: 'Writing', color: '#3b3f4a', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, hand }) {
    // open: two halves leaning up from the spine, a block of pages on each; the hand is under the spine, a little below its middle
    const y = 0.03, z = -PALM * hand;
    for (const s of [-1, 1]) {
      const half = xf([s * 0.002, y, z], [0, s * -8 * DEG, 0]);
      box(m('main'), half.clone().multiply(xf([s * 0.071, 0, 0.0025])), [0.142, 0.212, 0.005], sk);
      box(m('paper'), half.clone().multiply(xf([s * 0.067, 0, 0.0105])), [0.132, 0.198, 0.011], sk);
      const page = half.clone().multiply(xf([s * 0.067, 0.07, 0.0164]));
      for (let i = 0; i < 6; i++) box(m('lines'), page.clone().multiply(xf([i === 5 ? -0.012 : 0, -i * 0.027, 0])), [i === 5 ? 0.08 : 0.104, 0.0035, 0.0006], sk);
    }
    box(m('main'), xf([0, y, z + 0.003]), [0.012, 0.212, 0.006], sk);
  },
});

reg({
  id: 'sheet',
  label: 'Sheet of paper',
  about: 'A loose sheet, a letter or a slip, lying along the fingers of the open hand with its writing away from the palm: handed over with `Give` and `Take`.',
  channels: { paper: { label: 'Paper', color: '#ebe5d2' }, lines: { label: 'Writing', color: '#3b3f4a', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, hand }) {
    // (as a phone out of a pocket lies: flat to the palm, its length along the fingers, over the tips of fingers that are a little curled)
    const lie = new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)).setPosition(0.003, 0, 0.03);
    box(m('paper'), lie, [0.15, 0.21, 0.0014], sk);
    // (written through: whichever hand it is passed to, the side that shows has its lines)
    for (let i = 0; i < 6; i++) box(m('lines'), lie.clone().multiply(xf([i === 5 ? -0.016 : 0, 0.075 - i * 0.028, 0])), [i === 5 ? 0.078 : 0.11, 0.0035, 0.002], sk);
  },
});

reg({
  id: 'key',
  label: 'Key',
  about: 'One key, held by its bow between thumb and forefinger, the bit out past the thumb.',
  channels: { main: { label: 'Metal', color: '#b08d57', kind: 'metal' } },
  grip: 'item',
  pinch: true,
  build({ m, sk }) {
    keyShape(m('main'), sk, 0.056);
  },
});

reg({
  id: 'keys',
  label: 'Ring of keys',
  about: 'A ring of keys held by the ring, the keys hanging from it.',
  channels: { main: { label: 'Keys', color: '#b08d57', kind: 'metal' }, ring: { label: 'Ring', color: '#8d949b', kind: 'metal' } },
  grip: 'item',
  pinch: true,
  build({ m, sk, worn }) {
    const R = 0.017;
    sweep(m('ring'), ring(0, R, 12).map((p) => new Vector3(p.x, p.z - R, 0)), 0.0013, sk, { closed: true, cols: 5 });
    // three keys of different lengths, fanned out under the ring (a ragged bunch has lost one)
    [[-24, 0.05, -0.003], [4, 0.058, 0], [27, 0.046, 0.003]].forEach(([a, len, z], i) => {
      if (worn >= 2 && i === 2) return;
      const at = new Matrix4().makeTranslation(0, -R, 0).multiply(new Matrix4().makeRotationZ((180 + a) * DEG)).multiply(new Matrix4().makeTranslation(0, R + 0.008, 0));
      keyShape(m('main'), sk, len, at, z);
    });
  },
});

reg({
  id: 'wrench',
  label: 'Wrench',
  about: 'A spanner, open jaw up and a ring at the other end: `Repair`, and a blow with `Attack`.',
  channels: { main: { label: 'Steel', color: '#9aa3ad', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const w = 0.0105 * hand, cy = 0.17, r = 0.027, jaw = 0.0095, a = Math.acos(jaw / r) / DEG;
    cut(m('main'), sk, [[-w, -0.062], [w, -0.062], [w * 0.9, cy - r * 0.8], [-w * 0.9, cy - r * 0.8]], 0.007);
    // the open jaw, set at a slant as a spanner's is
    const head = new Matrix4().makeTranslation(0, cy, 0).multiply(new Matrix4().makeRotationZ(-15 * DEG));
    cut(m('main'), sk, [...arc(0, 0, r, 180 - a, 360 + a, 12), [jaw, 0.004], [-jaw, 0.004]], 0.0105, { m: head });
    cut(m('main'), sk, circle(0, -0.078, 0.019, 12), 0.0105, { holes: [circle(0, -0.078, 0.0095, 8)] });
  },
});

reg({
  id: 'cup',
  label: 'Cup',
  about: 'A tin cup or a mug without an ear, held round, its mouth up: `Drink`.',
  channels: { main: { label: 'Cup', color: '#d9d4c4', kind: 'metal' }, rim: { label: 'Rim', color: '#2f4a6b', kind: 'metal' }, drink: { label: 'Drink', color: '#6b4a2b', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const k = clamp(hand, 0.88, 1.1);
    const at = xf([0, 0, 0], [0, 0, 0], [k, 1, k]);
    lathe(m('main'), [[0, -0.045], [0.029, -0.045], [0.033, -0.038], [0.0355, 0.056], [0.033, 0.056], [0.031, -0.034], [0, -0.036]], at, sk, { cols: 12, warp: worn >= 3 ? (q, a) => void (q.x *= 1 - 0.12 * Math.max(0, Math.cos(a - 1)) * (q.y > 0 ? 1 : 0.3)) : undefined });
    sweep(m('rim'), ring(0.057, 0.0345 * k, 12), 0.0026, sk, { closed: true, cols: 5 });
    lathe(m('drink'), [[0.0318, 0.034], [0, 0.034]], at, sk, { cols: 12 });
  },
  // what it stands on, the way that is up, and the middle of its mouth: where it is filled (`PourOut`, `OfferCup`)
  spots: () => ({ foot: [0, -0.045, 0], up: [0, 1, 0], mouth: [0, 0.057, 0] }),
});

reg({
  id: 'slate',
  label: 'Slate',
  about: 'A writing slate in a wooden frame, chalked with a tally: it lies on the open left hand as the clipboard does, for `TakeNotes` where there is no paper.',
  channels: { main: { label: 'Frame', color: '#8a6a45', kind: 'plastic' }, face: { label: 'Slate', color: '#3a4046', kind: 'plastic' }, lines: { label: 'Chalk', color: '#e6e2d4', kind: 'felt', ink: false } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    // where the clipboard is, and its face as far under the grip point as the board's paper: the pen of `TakeNotes` writes on either
    const z = -PALM * hand, f = z + 0.0084;
    box(m('face'), xf([0.05, 0.02, z + 0.0042]), [0.186, 0.256, 0.0084], sk);
    for (const s of [-1, 1]) {
      box(m('main'), xf([0.05 + s * 0.093, 0.02, z + 0.006]), [0.026, 0.282, 0.012], sk);
      box(m('main'), xf([0.05, 0.02 + s * 0.128, z + 0.006]), [0.16, 0.026, 0.012], sk);
    }
    // a tally in fives, a stroke across each four, and a line of writing under it (a worn slate has been wiped over half of it)
    const stroke = (x: number, y: number, len: number, turn = 0) => box(m('lines'), xf([x, y, f + 0.0003], [0, 0, turn]), [0.004, len, 0.0006], sk);
    for (let row = 0; row < 3; row++) {
      for (let g = 0; g < (row === 2 ? 1 : 2); g++) {
        if (worn >= 2 && row === 1 && g === 1) continue;
        const x = -0.012 + g * 0.068, y = 0.092 - row * 0.05;
        for (let i = 0; i < 4; i++) stroke(x + i * 0.011, y, 0.03);
        stroke(x + 0.0165, y, 0.052, -58 * DEG);
      }
    }
    written(m('lines'), sk, 0.05, -0.062, 0.13, 2, 0.022, f + 0.0003);
  },
});

reg({
  id: 'hammer',
  label: 'Hammer',
  about: 'A hammer, its face to +Z and a wedge behind it: `Hammer`, and a blow with `Attack`.',
  channels: { handle: { label: 'Handle', color: '#a57a45', kind: 'plastic' }, head: { label: 'Head', color: '#6f767d', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    rod(m('handle'), sk, 0.0125 * hand, -0.085, 0.222, { r1: 0.0105, flat: 1.3 });
    const y = 0.205;
    box(m('head'), xf([0, y, 0.004]), [0.032, 0.04, 0.05], sk);
    cyl(m('head'), xf([0, y, 0.042], [90 * DEG, 0, 0]), 0.0215, 0.019, 0.028, sk, 8);
    // the wedge of a cross peen, thinning to an edge that lies across the handle
    cut(m('head'), sk, [[-0.021, y - 0.02], [-0.021, y + 0.02], [-0.066, y + 0.006], [-0.066, y - 0.006]], 0.032, { m: EDGE });
  },
});

reg({
  id: 'mallet',
  label: 'Mallet',
  about: "A heavy hammer with a block of a head, banded at both ends, its faces to +Z and -Z: a smith's, a mason's, a cooper's. It reads at a distance where the small hammer does not. `Hammer` with `prefer`, and a blow with `Attack`.",
  channels: { handle: { label: 'Handle', color: '#a57a45', kind: 'plastic' }, head: { label: 'Head', color: '#5f666d', kind: 'metal' }, trim: { label: 'Bands & wedge', color: '#2e3136', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    rod(m('handle'), sk, 0.0135 * hand, -0.09, 0.27, { r1: 0.0125, flat: 1.25 });
    const y = 0.262;
    // a block longer than it is thick, its two faces a little proud and chamfered, a band behind each
    box(m('head'), xf([0, y, 0]), [0.062, 0.068, 0.118], sk);
    for (const s of [-1, 1]) {
      box(m('trim'), xf([0, y, s * 0.046]), [0.068, 0.074, 0.014], sk);
      box(m('head'), xf([0, y, s * 0.066]), [0.052, 0.058, 0.016], sk);
    }
    // the wedge that holds the head on, standing out of its top
    box(m('trim'), xf([0, y + 0.036, 0]), [0.012, 0.008, 0.03], sk);
  },
});

reg({
  id: 'spade',
  label: 'Spade',
  about: 'A spade of a metre, held by the crossbar at its top: the bar lies in the fist (along Y), the shaft goes out along the knuckles (+Z) to the blade, whose face, the side the earth lies on, is to -X. `Dig`.',
  channels: { handle: { label: 'Shaft', color: '#a57a45', kind: 'plastic' }, blade: { label: 'Blade', color: '#7d858c', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0135 * hand;
    // standing on its point as it is drawn here: up the shaft is -Z, the blade's width along Y
    const up = new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, -1), new Vector3(-1, 0, 0));
    rod(m('handle'), sk, r * 1.1, -0.07, 0.07);
    for (const y of [-0.07, 0.07]) ball(m('handle'), xf([0, y, 0], [0, 0, 0], [r * 1.25, r * 0.9, r * 1.25]), sk, { rows: 4, cols: 8 });
    cyl(m('handle'), up.clone().multiply(xf([0, -0.37, 0])), r * 1.15, r, 0.74, sk, 8);
    // the socket the shaft goes into, and a blade with a step at each shoulder for the foot
    cyl(m('blade'), up.clone().multiply(xf([0, -0.745, 0])), r * 1.3, r * 1.6, 0.1, sk, 8);
    const chip: [number, number][] = worn >= 2 ? [[0.03, -0.98], [0.012, -0.966]] : [];
    cut(m('blade'), sk, [[-0.095, -0.75], [0.095, -0.75], [0.1, -0.89], [0.062, -0.972], ...chip, [0, -1], [-0.062, -0.972], [-0.1, -0.89]], 0.006, { m: up, z: 0.004 });
    box(m('blade'), up.clone().multiply(xf([0, -0.85, 0.0085])), [0.016, 0.2, 0.005], sk);
  },
});

reg({
  id: 'prybar',
  label: 'Pry bar',
  about: 'An iron bar with a hooked claw at its far end, 72 cm out past the thumb and turned to -X (the back of a right hand laid on the bar), and a chisel end by the fist: `Lever` sets the claw under a thing and bears down on the bar; a blow with `Attack`.',
  channels: { main: { label: 'Iron', color: '#4f565e', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const r = 0.0105 * hand;
    rod(m('main'), sk, r, -0.085, 0.62, { segs: 6 });
    // the gooseneck: round the bend it flattens and widens to a claw
    const neck = [[0.62, 0], [0.655, 0.004], [0.688, 0.018], [0.712, 0.042], [0.722, 0.07], [0.724, 0.098]].map(([y, x]) => new Vector3(-x, y, 0));
    sweep(m('main'), neck, (f) => [r * (1 + 0.9 * f), r * (1 - 0.72 * f)], sk, { cols: 6, caps: true, up: new Vector3(0, 0, 1) });
    box(m('main'), xf([0.007, -0.118, 0], [0, 0, -12 * DEG]), [0.0075, 0.075, 0.027], sk);
  },
});

/** A thing made standing up (a lathe's axis, a height) in the frame a hung thing has: what was up is -Z, and it stands `drop` under the fist. */
export const hung = (drop: number) => xf([0, 0, drop], [-90 * DEG, 0, 0]);

reg({
  id: 'kettle',
  label: 'Kettle',
  about: 'A kettle hung from the fist by the handle over its top: it hangs to +Z (down the forearm of an arm that hangs), its spout to +Y, the tip of the spout 16.5 cm ahead of the fist and 11 cm under it. `Pour`.',
  channels: { main: { label: 'Kettle', color: '#3f464d', kind: 'metal' }, handle: { label: 'Handle & knob', color: '#7a4a2a', kind: 'plastic' }, trim: { label: 'Rim & spout tip', color: '#b9863f', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    const DROP = 0.235, at = hung(DROP);
    const dent = worn >= 3 ? (q: Vector3, a: number) => void (q.x *= 1 - 0.14 * Math.max(0, Math.cos(a - 2.2)) * (q.y < 0.09 ? 1 : 0)) : undefined;
    lathe(m('main'), [[0, 0], [0.068, 0], [0.088, 0.012], [0.095, 0.046], [0.087, 0.086], [0.062, 0.112], [0.045, 0.118]], at, sk, { cols: 14, warp: dent });
    lathe(m('main'), [[0.047, 0.118], [0.044, 0.127], [0.014, 0.138], [0, 0.138]], at, sk, { cols: 14 });
    lathe(m('trim'), [[0.044, 0.116], [0.049, 0.116], [0.049, 0.122], [0.044, 0.122]], at, sk, { cols: 14 });
    ball(m('handle'), xf([0, 0, DROP - 0.148], [0, 0, 0], [0.013, 0.013, 0.012]), sk, { rows: 5, cols: 8 });
    // the handle: up from a lug at the front and one at the back, flat along the top where the fist has it
    const bail = Array.from({ length: 13 }, (_, i) => {
      const a = (i / 12) * Math.PI, c = Math.cos(a), s = Math.sin(a);
      return new Vector3(0, 0.076 * Math.sign(c) * Math.pow(Math.abs(c), 0.7), DROP - 0.1 - 0.135 * Math.pow(s, 0.55));
    });
    sweep(m('handle'), bail, (f) => 0.0062 + 0.003 * Math.pow(Math.sin(f * Math.PI), 4), sk, { cols: 6 });
    for (const s of [-1, 1]) box(m('main'), xf([0, s * 0.074, DROP - 0.1]), [0.016, 0.012, 0.022], sk);
    // the spout, out of the body's front and up to the height of the lid
    const spout = [[0.082, 0.04], [0.112, 0.056], [0.136, 0.084], [0.153, 0.11], [0.165, 0.125]].map(([y, h]) => new Vector3(0, y, DROP - h));
    sweep(m('main'), spout.slice(0, 4), (f) => 0.02 - 0.009 * f, sk, { cols: 8 });
    sweep(m('trim'), spout.slice(3), 0.0105, sk, { cols: 8 });
  },
  // what it stands on, the way that is up, and the tip of its spout: where the water leaves it
  spots: () => ({ foot: [0, 0, 0.235], up: [0, 0, -1], spout: [0, 0.165, 0.11] }),
});

reg({
  id: 'shears',
  label: 'Pruning shears',
  about: 'One-hand pruning shears, both handles in the fist and the blades out past the thumb, a little open: what is cut goes between them 8 cm from the fist, across the plane they lie in (the grip\'s Z). `Prune`.',
  channels: { blade: { label: 'Blades', color: '#aab2b8', kind: 'metal' }, handle: { label: 'Handles', color: '#a83a2c', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const r = 0.0062 * hand;
    // one handle against the palm (-X), the other under the fingers, bowed; each goes on past the bolt as the blade of the other side
    const haft = (pts: [number, number][]) => sweep(m('handle'), pts.map(([x, y]) => new Vector3(x, y, 0)), (f) => r * (0.8 + 0.3 * Math.sin(f * Math.PI)), sk, { cols: 6, caps: true, up: new Vector3(0, 0, 1) });
    haft([[-0.005, 0.038], [-0.011, 0.015], [-0.0125, -0.03], [-0.012, -0.075]]);
    haft([[0.005, 0.038], [0.013, 0.012], [0.0155, -0.03], [0.012, -0.075]]);
    cyl(m('blade'), xf([0, 0.045, 0], [90 * DEG, 0, 0]), 0.0058, 0.0058, 0.011, sk, 8);
    cyl(m('blade'), xf([0.0005, 0.022, 0], [0, 0, 90 * DEG]), 0.0024, 0.0024, 0.018, sk, 6);
    // the cutting blade, broad with a curved back, and the hook it closes past
    cut(m('blade'), sk, [[-0.007, 0.038], [0.009, 0.04], [0.017, 0.058], [0.0175, 0.08], [0.011, 0.104], [0.006, 0.106], [0.006, 0.085], [0.003, 0.062], [-0.003, 0.052]], 0.0028, { z: 0.0015 });
    cut(m('blade'), sk, [[0.007, 0.038], [-0.009, 0.041], [-0.016, 0.058], [-0.017, 0.08], [-0.012, 0.1], [-0.007, 0.101], [-0.009, 0.082], [-0.006, 0.064], [0.002, 0.052]], 0.0028, { z: -0.0015 });
  },
});

/** A bail: a hoop from an ear at the front of a rim to one at the back, `half` apart, up over the top to the fist, which is `rise` over the rim. */
export const bail = (half: number, rise: number, n = 14) =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * Math.PI, c = Math.cos(a), s = Math.sin(a);
    return new Vector3(0, half * Math.sign(c) * Math.pow(Math.abs(c), 0.8), rise * (1 - Math.pow(s, 0.6)));
  });

/** The wooden pail the bucket is: how high, and its half width at the foot and at the rim. */
export const PAIL = { h: 0.26, r0: 0.105, r1: 0.135 };

/** A pail of twelve staves and two hoops with water in it (`main`, `trim`, `water`), standing at `at` with y up from its foot; `k` its size against the bucket's. */
export function pail(m: (channel: string) => Sink, sk: Skin, at: Matrix4, worn: number, k = 1): void {
  const H = PAIL.h * k, R0 = PAIL.r0 * k, R1 = PAIL.r1 * k;
  const r = (y: number) => R0 + ((R1 - R0) * y) / H;
  // a groove between each two staves, and one chipped at the rim when it is worn
  const stave = (q: Vector3, a: number) => {
    const i = Math.round((a / TAU) * 24), n = Math.floor(i / 2);
    if (i % 2 && hyp(q.x, q.z) > R0 - 0.02 * k) (q.x *= 0.965), (q.z *= 0.965);
    if (worn >= 2 && n === 4 && q.y > H - 0.01) q.y -= 0.02;
    if (worn >= 3 && n === 9 && q.y > H - 0.01) q.y -= 0.035;
  };
  lathe(m('main'), [[0, 0], [R0, 0], [R1, H], [R1 - 0.012, H], [R0 - 0.008, 0.02], [0, 0.02]], at, sk, { cols: 24, warp: stave });
  for (const [y, w] of [[0.045 * k, 0.02], [0.185 * k, 0.022]]) lathe(m('trim'), [[r(y) + 0.001, y], [r(y) + 0.005, y], [r(y + w) + 0.005, y + w], [r(y + w) + 0.001, y + w]], at, sk, { cols: 12 });
  lathe(m('water'), [[0, H - 0.05], [r(H - 0.05) - 0.011, H - 0.05]], at, sk, { cols: 12 });
}

reg({
  id: 'bucket',
  label: 'Bucket',
  about: 'A wooden pail with two iron hoops, hung from the fist by its bail: it hangs to +Z, 41 cm from the fist to its foot, 27 cm across at the rim. The water in it is a mesh of its own (`bucket_water`): hide it for an empty pail. `CarryHung`.',
  channels: { main: { label: 'Staves', color: '#9a6f3f', kind: 'plastic' }, trim: { label: 'Hoops & bail', color: '#4a4f55', kind: 'metal' }, handle: { label: 'Grip', color: '#6e4a2a', kind: 'plastic' }, water: { label: 'Water', color: '#6f9fb8', kind: 'glass', opacity: 0.75 } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand, worn }) {
    const { h: H, r1: R1 } = PAIL, RISE = 0.15, DROP = H + RISE, at = hung(DROP);
    pail(m, sk, at, worn);
    // the bail, from an ear at the front to one at the back, and the wooden grip the fist has at its top
    sweep(m('trim'), bail(R1 + 0.004, RISE), 0.0035, sk, { cols: 5 });
    for (const s of [-1, 1]) box(m('trim'), xf([0, s * (R1 + 0.003), RISE + 0.012]), [0.02, 0.008, 0.036], sk);
    cyl(m('handle'), xf(), 0.0125 * hand, 0.0125 * hand, 0.095, sk, 8);
  },
  // what it stands on and the way that is up
  spots: () => ({ foot: [0, 0, 0.41], up: [0, 0, -1] }),
});

reg({
  id: 'basket',
  label: 'Basket',
  about: 'A round wicker basket with a hoop handle over its top, hung from the fist: it hangs to +Z, 36 cm from the fist to its foot, 33 cm across. What is in it is a mesh of its own (`basket_fruit`): hide it for an empty basket. `CarryHung` (preferred) has it in the fist; `CarryCrook` has the hoop over the forearm, in the crook of the elbow.',
  channels: { main: { label: 'Wicker', color: '#b8904f', kind: 'straw' }, trim: { label: 'Rim & handle', color: '#8a6234', kind: 'straw' }, fruit: { label: 'Fruit', color: '#b8402e', kind: 'plastic' } },
  grip: 'handle',
  hangs: true,
  // (`crook`: where a forearm lies that has the hoop over it, under the hoop's top by the arm's own thickness)
  spots: ({ body }) => ({ foot: [0, 0, 0.36], up: [0, 0, -1], crook: [0, 0, 0.012 + 0.036 * body] }),
  build({ m, sk, hand, worn }) {
    const H = 0.17, R0 = 0.115, R1 = 0.165, RISE = 0.19, DROP = H + RISE, at = hung(DROP);
    // woven: a rib every two centimetres up the side, and the stakes it is woven round showing as facets
    const side: [number, number][] = [[0, 0], [R0, 0]];
    for (let i = 0; i <= 8; i++) {
      const y = 0.008 + (i / 8) * (H - 0.016);
      side.push([R0 + ((R1 - R0) * y) / H + (i % 2 ? 0.006 : 0), y]);
    }
    side.push([R1 - 0.012, H - 0.004], [R0 - 0.006, 0.014], [0, 0.014]);
    const frayed = worn >= 2 ? (q: Vector3, a: number) => void (q.y > H - 0.03 && Math.cos(a - 1.1) > 0.9 && (q.y -= worn >= 3 ? 0.03 : 0.014)) : undefined;
    lathe(m('main'), side, at, sk, { cols: 16, warp: frayed });
    sweep(m('trim'), ring(H, R1 - 0.002, 16).map((q) => q.applyMatrix4(at)), 0.0085, sk, { cols: 6, closed: true });
    // the hoop: two rods side by side, bound where the fist has them
    for (const x of [-0.006, 0.006]) sweep(m('trim'), bail(R1 - 0.004, RISE).map((q) => q.setX(x * (1 - 0.5 * Math.exp(-q.z * 30)))), 0.0055, sk, { cols: 5 });
    cyl(m('trim'), xf(), 0.0118 * hand, 0.0118 * hand, 0.085, sk, 8);
    // a heap of apples, the top ones over the rim
    const heap: [number, number, number, number][] = [[0, 0.095, 0, 0.05], [0.085, 0.1, 0.02, 0.046], [-0.07, 0.1, 0.055, 0.047], [-0.06, 0.098, -0.07, 0.048], [0.05, 0.1, -0.08, 0.045], [0.04, 0.102, 0.09, 0.044], [0.01, 0.15, 0.03, 0.045], [-0.02, 0.148, -0.045, 0.043]];
    for (const [x, y, z, rr] of heap) ball(m('fruit'), at.clone().multiply(xf([x, y, z], [0, 0, 0], [rr, rr * 0.92, rr])), sk, { rows: 5, cols: 8 });
  },
});

reg({
  id: 'lantern',
  label: 'Lantern',
  about: 'A square lantern, a candle behind four panes under a peaked roof, hung from the fist by a wire bail: it hangs to +Z, 37 cm from the fist to its foot. The flame is a mesh of its own (`lantern_glow`): hide it for a lantern that is out. `CarryHung` (preferred).',
  channels: { main: { label: 'Frame', color: '#4f4a42', kind: 'metal' }, glass: { label: 'Panes', color: '#f0dea0', kind: 'glass', opacity: 0.4 }, glow: { label: 'Flame', color: '#ffc24a', kind: 'glow' }, handle: { label: 'Grip', color: '#6e4a2a', kind: 'plastic' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand, worn }) {
    const R = 0.062, H = 0.17, TOP = H + 0.062, RISE = 0.135, DROP = TOP + RISE;
    // square to the hand: a pane to the front, one to each side
    const at = hung(DROP).multiply(xf([0, 0, 0], [0, 45 * DEG, 0]));
    lathe(m('main'), [[0, 0], [R * 1.14, 0], [R * 1.14, 0.012], [R * 0.92, 0.018], [0, 0.018]], at, sk, { cols: 4 });
    lathe(m('main'), [[R * 0.92, H - 0.006], [R * 1.18, H - 0.004], [R * 1.14, H + 0.006], [R * 0.44, H + 0.04], [R * 0.44, H + 0.052], [R * 0.58, H + 0.055], [0, TOP]], at, sk, { cols: 4, warp: worn >= 2 ? (q) => void (q.y += 0.2 * q.x) : undefined });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU, x = Math.cos(a) * R, z = Math.sin(a) * R;
      sweep(m('main'), [new Vector3(x, 0.012, z).applyMatrix4(at), new Vector3(x, H - 0.003, z).applyMatrix4(at)], 0.0048, sk, { cols: 4 });
    }
    // three panes left when it is torn: the one to the front is out
    lathe(m('glass'), [[R * 0.92, 0.016], [R * 0.92, H - 0.005]], at, sk, worn >= 3 ? { cols: 4, arc: [TAU / 4, TAU] } : { cols: 4 });
    lathe(m('main'), [[0.012, 0.018], [0.012, 0.05], [0, 0.05]], at, sk, { cols: 6 });
    ball(m('glow'), at.clone().multiply(xf([0, 0.082, 0], [0, 0, 0], [0.016, 0.032, 0.016])), sk, { rows: 6, cols: 8, warp: (q) => void (q.y > 0 && ((q.x *= 1 - 0.6 * q.y), (q.z *= 1 - 0.6 * q.y))) });
    // the bail, from a lug at each side of the roof up to a wooden grip
    sweep(m('main'), bail(R * 1.05, RISE + 0.05), 0.003, sk, { cols: 5 });
    for (const s of [-1, 1]) box(m('main'), xf([0, s * R * 1.05, RISE + 0.052]), [0.012, 0.006, 0.02], sk);
    cyl(m('handle'), xf(), 0.011 * hand, 0.011 * hand, 0.08, sk, 8);
  },
  spots: () => ({ foot: [0, 0, 0.367], up: [0, 0, -1] }),
});

/** The lines a sack is drawn on, as it lies on the one who carries it (x to the left, y up, z ahead, from the fist), and the turn into the grip. */
export function sackLines(k: number) {
  const G = xf([0, 0, 0], [Math.PI / 2 - SLUNG, 0, 0]);
  const D = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(G);
  // the shoulder joint from the fist, the top of the shoulder the neck lies on, and the back the sack lies against
  const J = [-0.1 * k, -0.01 * k, -0.2 * k], crest = [J[0] + 0.05 * k, J[1] + 0.052 * k, J[2]], back = J[2] - 0.102 * k - 0.012;
  // (as long from the fist to its foot for any body, so that it stands as high: what a bigger shoulder takes of it, its neck is longer by)
  return { G, D, J, crest, back, LONG: 0.478 + 0.042 * k };
}

reg({
  id: 'sack',
  label: 'Sack',
  about: 'A filled sack of grain slung over a shoulder, the fist on its gathered neck in front of the collarbone: the neck goes back over the shoulder along +Y and the sack hangs down the back, 36 cm wide and half a metre long. How far its neck reaches over the shoulder goes with the size of the body it is made for (`body`). `CarryShoulder`.',
  channels: { main: { label: 'Sackcloth', color: '#b59a6a', kind: 'felt' }, stripe: { label: 'Stripes', color: '#4f5f7c', kind: 'felt' }, trim: { label: 'Cord & seams', color: '#6e5a3c', kind: 'straw' } },
  grip: 'handle',
  build({ m, sk, hand, body: k, worn }) {
    // drawn as it lies on the one who carries it (x to the left, y up, z ahead, from the fist), then turned into the grip
    const { D, J, crest, back, LONG } = sackLines(k);
    // the sack from its bottom up: how far under the top of the shoulder, half its width, half its thickness
    const rows: [number, number, number][] = [[LONG, 0.125, 0.06], [LONG - 0.035, 0.165, 0.095], [LONG - 0.1, 0.178, 0.11], [LONG - 0.18, 0.172, 0.108], [LONG - 0.27, 0.155, 0.094], [LONG - 0.35, 0.125, 0.074], [LONG - 0.42, 0.09, 0.05], [LONG - 0.48, 0.06, 0.034]];
    // (it hangs from where the neck crosses the shoulder, its bottom swung in toward the spine)
    const mid = (d: number) => crest[0] + 0.075 * (d / LONG);
    const lie = (_d: number, rv: number) => back - rv;
    const path = rows.map(([d, , rv]) => D(mid(d), crest[1] - d, lie(d, rv)));
    const radii: [number, number][] = rows.map(([, ru, rv]) => [ru, rv]);
    // the neck: up behind the shoulder, over its top, down the front of the collarbone into the fist, and the mouth out of the fist's other side
    const neck: [number, number, number, number, number][] = [
      [crest[0] - 0.012 * k, crest[1] - 0.002, crest[2] - 0.075 * k, 0.05, 0.03],
      [crest[0] - 0.006 * k, crest[1] + 0.019, crest[2] - 0.046 * k, 0.047, 0.028],
      [crest[0], crest[1] + 0.027, crest[2] - 0.012 * k, 0.044, 0.027],
      [-0.03 * k, 0.03 * k + 0.022, -0.13 * k, 0.036, 0.024],
      [-0.006, 0.021, -0.058, 0.02, 0.019],
      [0, 0, 0, 0.0155 * hand, 0.0155 * hand],
      [0.002, -0.012, 0.038, 0.027, 0.021],
      [0.004, -0.028 - (worn >= 3 ? 0.012 : 0), 0.08, 0.046, 0.024],
    ];
    for (const [x, y, z, ru, rv] of neck) path.push(D(x, y, z)), radii.push([ru, rv]);
    const n = path.length - 1;
    sweep(m('main'), path, (f) => radii[Math.round(f * n)], sk, { cols: 12, caps: true, up: new Vector3(1, 0, 0) });
    // the two corners of the bottom seam, pulled out into ears
    const [d0, w0, t0] = rows[0];
    for (const s of worn >= 3 ? [1] : [-1, 1]) sweep(m('main'), [D(mid(d0) + s * (w0 - 0.01), crest[1] - d0 + 0.03, lie(d0, t0)), D(mid(d0) + s * (w0 + 0.03), crest[1] - d0 - 0.012, lie(d0, t0) - 0.006)], (f) => 0.026 - 0.016 * f, sk, { cols: 6, caps: true });
    // a point of its cloth, as `sweep` lays it: `x` to the side of the row's middle, on the side that shows
    const skin = (i: number, x: number, off = 0.002) => {
      const tan = path[i + 1].clone().sub(path[Math.max(i - 1, 0)]).normalize(), bin = tan.clone().cross(new Vector3(1, 0, 0)).normalize(), nrm = bin.clone().cross(tan);
      const [ru, rv] = radii[i], c = clamp(x / ru, -1, 1);
      return path[i].clone().addScaledVector(nrm, c * (ru + off)).addScaledVector(bin, Math.sqrt(1 - c * c) * (rv + off));
    };
    // three stripes down the side that shows, the seam round its edge, and a patch sewn on when it is worn
    for (const x of [-0.05, 0, 0.05]) sweep(m('stripe'), [1, 2, 3, 4, 5, 6].map((i) => skin(i, x * Math.min(1, radii[i][0] / 0.14))), () => [x ? 0.006 : 0.011, 0.0025], sk, { cols: 6, up: new Vector3(1, 0, 0) });
    for (const s of [-1, 1]) sweep(m('trim'), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => skin(i, s * 9, 0.001)), 0.004, sk, { cols: 5, caps: true });
    if (worn >= 2) for (const [i, x, w] of worn >= 3 ? [[3, 0.105, 0.075], [2, -0.1, 0.055]] : [[3, 0.105, 0.075]]) {
      const c = skin(i, x), nrm = skin(i, x + 0.01).sub(skin(i, x - 0.01)).cross(skin(i + 1, x).sub(skin(i - 1, x))).normalize();
      box(m('trim'), new Matrix4().compose(c, new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), nrm).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.3)), new Vector3(1, 1, 1)), [w, w * 0.85, 0.006], sk);
    }
    // the cord that ties the neck, behind the fist, and its two ends
    const tie = D(neck[3][0], neck[3][1], neck[3][2]), along = D(neck[2][0], neck[2][1], neck[2][2]).sub(tie).normalize(), side = new Vector3(1, 0, 0), over = along.clone().cross(side).normalize();
    sweep(m('trim'), Array.from({ length: 10 }, (_, i) => tie.clone().addScaledVector(side, Math.cos((i / 10) * TAU) * 0.023).addScaledVector(over, Math.sin((i / 10) * TAU) * 0.022)), 0.0045, sk, { cols: 5, closed: true });
    for (const s of [-1, 1]) sweep(m('trim'), [tie.clone().addScaledVector(side, 0.02 * s), tie.clone().addScaledVector(side, 0.03 * s).add(D(0, -0.03, 0.012)), tie.clone().addScaledVector(side, 0.034 * s).add(D(0, -0.07, 0.016))], 0.0035, sk, { cols: 5, caps: true });
  },
  spots({ body: k }) {
    const { D, G, crest, back, LONG } = sackLines(k), mid = (d: number) => crest[0] + 0.075 * (d / LONG);
    return {
      // what it stands on, the way that is up then, the top of the bend of its neck and the middle of its bulk
      foot: D(mid(LONG), crest[1] - LONG, back - 0.06).toArray(),
      up: new Vector3(0, 1, 0).transformDirection(G).toArray(),
      crest: D(crest[0] - 0.003 * k, crest[1] + 0.024, crest[2] - 0.03 * k).toArray(),
      middle: D(mid(0.27), crest[1] - 0.27, back - 0.094).toArray(),
    };
  },
});

/** A tied sack from its foot up: how high, half its width, half its thickness; and how high its cord is (its grip point). */
const TIED: [number, number, number][] = [[0, 0.128, 0.084], [0.035, 0.168, 0.118], [0.12, 0.183, 0.136], [0.24, 0.177, 0.132], [0.34, 0.156, 0.114], [0.42, 0.12, 0.086], [0.48, 0.074, 0.054], [0.52, 0.036, 0.03], [0.54, 0.027, 0.024], [0.565, 0.034, 0.027], [0.59, 0.052, 0.032], [0.612, 0.058, 0.026]];
const TIE = 0.54;
/** The tied sack for a clip that is done at one: how far its cord is over its foot, and where a fist has a shoulder of it from the cord (the other one at -x). */
export const GRAINSACK = { tie: TIE, shoulder: [0.075, 0.47 - TIE] as const };

reg({
  id: 'grainsack',
  label: 'Tied sack',
  about: 'A full sack of grain tied shut, as it stands: 37 cm wide and 61 cm to the tuft over its cord, the cloth, stripes and cord of the slung `sack`. Its grip point is the cord round its neck, the sack below it along -Y: it hangs from a fist by the neck, stands on its foot 54 cm under that, and is carried in both arms against the belly, borne on the chest (`CarryArms`).',
  channels: { main: { label: 'Sackcloth', color: '#b59a6a', kind: 'felt' }, stripe: { label: 'Stripes', color: '#4f5f7c', kind: 'felt' }, trim: { label: 'Cord & seams', color: '#6e5a3c', kind: 'straw' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    // (a worn one has slumped a little to one side, and its tuft hangs over)
    const slump = worn >= 2 ? 0.02 : 0.008, path = TIED.map(([y], i) => new Vector3(slump * Math.sin((y / 0.6) * 2.6), y - TIE, i > 8 && worn >= 2 ? 0.012 * (i - 8) : 0));
    const n = path.length - 1;
    sweep(m('main'), path, (f) => [TIED[Math.round(f * n)][1], TIED[Math.round(f * n)][2]], sk, { cols: 12, caps: true, up: new Vector3(1, 0, 0) });
    // the two corners of the bottom seam, pulled out into ears (down to the floor it stands on and no further)
    for (const s of worn >= 3 ? [1] : [-1, 1]) sweep(m('main'), [new Vector3(s * 0.118, 0.034 - TIE, 0), new Vector3(s * 0.162, 0.012 - TIE, 0.004)], (f) => 0.027 - 0.016 * f, sk, { cols: 6, caps: true });
    // a point of its cloth: `x` to the side of the row's middle, on its face (`face` 1: the one turned away from whoever carries it) or its back
    const skin = (i: number, x: number, face: number, off = 0.002) => {
      const [, ru, rv] = TIED[i], c = clamp(x / ru, -1, 1);
      return path[i].clone().add(new Vector3(c * (ru + off), 0, face * Math.sqrt(1 - c * c) * (rv + off)));
    };
    // three stripes down each face, the seam up each edge, and a patch sewn on when it is worn
    for (const face of [-1, 1]) for (const x of [-0.052, 0, 0.052]) sweep(m('stripe'), [1, 2, 3, 4, 5, 6].map((i) => skin(i, x * Math.min(1, TIED[i][1] / 0.15), face)), () => [x ? 0.006 : 0.011, 0.0025], sk, { cols: 6, up: new Vector3(1, 0, 0) });
    for (const s of [-1, 1]) sweep(m('trim'), [0, 1, 2, 3, 4, 5, 6, 7].map((i) => skin(i, s * 9, 1, 0.001)), 0.004, sk, { cols: 5, caps: true });
    if (worn >= 2) for (const [i, x, w] of worn >= 3 ? [[3, 0.1, 0.075], [2, -0.1, 0.055]] : [[3, 0.1, 0.075]]) box(m('trim'), new Matrix4().compose(skin(i, x, 1), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), x * 4).multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.3)), new Vector3(1, 1, 1)), [w, w * 0.85, 0.006], sk);
    // the cord round its neck, and its two ends hanging down the face
    sweep(m('trim'), Array.from({ length: 10 }, (_, i) => new Vector3(Math.cos((i / 10) * TAU) * 0.031, 0, Math.sin((i / 10) * TAU) * 0.028).add(path[8])), 0.0048, sk, { cols: 5, closed: true });
    for (const s of [-1, 1]) sweep(m('trim'), [new Vector3(0.012 * s, 0, 0.028), new Vector3(0.03 * s, -0.035, 0.05), new Vector3(0.036 * s, -0.08, 0.072)].map((v) => v.add(path[8])), 0.0036, sk, { cols: 5, caps: true });
  },
  spots() {
    // what it stands on and the way that is up, its neck above the cord, the two ears of its foot, the middle of its
    // bulk, and its two shoulders under the neck: a fistful of cloth each for two who have a hand on it
    return { foot: [0, -TIE, 0], up: [0, 1, 0], crest: [0, 0.04, 0], earL: [0.152, 0.016 - TIE, 0], earR: [-0.152, 0.016 - TIE, 0], middle: [0, 0.22 - TIE, 0], shoulderL: [GRAINSACK.shoulder[0], GRAINSACK.shoulder[1], 0], shoulderR: [-GRAINSACK.shoulder[0], GRAINSACK.shoulder[1], 0] };
  },
});

/** The datapad's size and where its middle is from the grip point: for the sleeve that keeps one (`scifi.ts`). */
export const DATAPAD = { w: 0.104, h: 0.142, deep: 0.0084, at: [0.052, 0.015] as const };

reg({
  id: 'datapad',
  label: 'Datapad',
  about: 'A hand slate with a lit screen in rubber bumpers, 10 by 14 cm: it lies on the open left hand as the clipboard does, its back on the palm, its screen to +Z and its top to +Y, the fingers under it and the thumb at its left edge. `TakeNotes` writes on it; `SlateTake` takes the one in the hip `datapad` sleeve. The screen is a mesh of its own (`datapad_glow`): hide it for one that is off.',
  channels: { main: { label: 'Case', color: '#17181b', kind: 'plastic' }, trim: { label: 'Bumpers', color: '#5c626b', kind: 'plastic' }, glow: { label: 'Screen', color: '#45d6ff', kind: 'glow' }, lines: { label: 'Readout', color: '#0d3444', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    // its screen as far under the grip point as the clipboard's paper, so the pen of `TakeNotes` writes on it
    const { w: W, h: H, deep: T } = DATAPAD, [cx, cy] = DATAPAD.at, z = -PALM * hand, f = z + T;
    box(m('main'), xf([cx, cy, z + T / 2]), [W, H, T], sk);
    // a bumper round each corner, and a ribbed rail down the edge the thumb lies on (a torn one has lost a corner)
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      if (worn >= 3 && sx > 0 && sy > 0) continue;
      box(m('trim'), xf([cx + sx * (W / 2 - 0.003), cy + sy * (H / 2 - 0.008), z + T / 2 + 0.001]), [0.012, 0.022, T + 0.003], sk);
      box(m('trim'), xf([cx + sx * (W / 2 - 0.01), cy + sy * (H / 2 - 0.002), z + T / 2 + 0.001]), [0.026, 0.01, T + 0.003], sk);
    }
    for (let i = 0; i < 5; i++) box(m('trim'), xf([cx - W / 2 + 0.0035, cy + (i - 2) * 0.014, z + T / 2 + 0.0008]), [0.009, 0.008, T + 0.0022], sk);
    // the screen, lit, with what is on it: a title bar, lines of readout, a small bar chart
    box(m('glow'), xf([cx + 0.004, cy + 0.003, f + 0.0003]), [W - 0.016, H - 0.026, 0.0006], sk);
    const on = (x: number, y: number, w: number, h: number) => box(m('lines'), xf([x + w / 2, y, f + 0.0008]), [w, h, 0.0005], sk);
    on(0.016, cy + 0.056, 0.05, 0.007);
    on(0.076, cy + 0.056, 0.016, 0.007);
    for (const [i, len] of [0.07, 0.052, 0.064, 0.034].entries()) on(0.016, cy + 0.04 - i * 0.011, len, 0.0035);
    for (const [i, up] of [0.012, 0.022, 0.016, 0.028, 0.019].entries()) on(0.02 + i * 0.015, cy - 0.046 + up / 2, 0.009, up);
    on(0.016, cy - 0.021, 0.078, 0.0016);
    if (worn >= 2) {
      // a cracked screen: a star from where it was dropped on a corner
      const o = [cx + 0.026, cy + 0.03];
      for (const [turn, len] of [[20, 0.05], [75, 0.034], [140, 0.07], [200, 0.09], [255, 0.06], [310, 0.03]].slice(0, worn >= 3 ? 6 : 4)) {
        const a = turn * DEG, l = Math.min(len, 0.5 * (len + 0.02));
        box(m('main'), xf([o[0] - (Math.sin(a) * l) / 2, o[1] + (Math.cos(a) * l) / 2, f + 0.0011], [0, 0, a]), [0.0011, l, 0.0004], sk);
      }
    }
  },
});

/** The cooking pot from its own middle: x out to its handle, y up from the plane of its rim, z across; in the grip's axes the hand on the handle has (the left, palm down: +Y to the pot, +X up). */
const POT = { rim: 0.13, deep: 0.15, handle: 0.18, at: new Matrix4().makeBasis(new Vector3(0, -1, 0), new Vector3(1, 0, 0), new Vector3(0, 0, 1)).setPosition(0.005, 0.18, 0) };

reg({
  id: 'pot',
  label: 'Cooking pot',
  about: 'A deep iron pot, 26 cm across and 15 cm high, with something in it: held level by the stub handle at its rim in the left hand, palm down, while the other stirs (`Stir`). The middle of its rim is 18 cm along +Y and its floor stands 15.5 cm under the fist (-X). It stands on a stove: put it in the scene before the hand takes it and it stays there when the hand lets go.',
  channels: { main: { label: 'Pot', color: '#34383d', kind: 'metal' }, handle: { label: 'Handle', color: '#6e4526', kind: 'leather' }, trim: { label: 'Rim & rivets', color: '#8d8f8a', kind: 'metal' }, fill: { label: 'What is in it', color: '#b5702c', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const M = POT.at, R = POT.rim, H = POT.deep, on = (at: Matrix4) => M.clone().multiply(at);
    const dent = worn >= 3 ? (q: Vector3, a: number) => void (q.x *= 1 - 0.1 * Math.max(0, Math.cos(a - 3.9)) * (q.y < -0.03 ? 1 : 0)) : undefined;
    // the wall from the middle of the floor up, over the rolled rim and down the inside
    lathe(m('main'), [[0, -H], [0.104, -H], [0.123, -H + 0.014], [0.135, -0.095], [0.135, -0.03], [R + 0.002, -0.004], [R - 0.002, 0.003], [R - 0.008, -0.002], [R - 0.008, -0.09], [0.112, -H + 0.02], [0, -H + 0.012]], M, sk, { cols: 14, warp: dent });
    // a hoop round the belly and one under the rim, as it was forged; three rivets where the handle's plate is on
    lathe(m('main'), [[0.1345, -0.101], [0.138, -0.094], [0.1345, -0.087]], M, sk, { cols: 14, warp: dent });
    lathe(m('trim'), [[R + 0.003, -0.022], [R + 0.0075, -0.02], [R + 0.0075, -0.008], [R + 0.003, -0.006]], M, sk, { cols: 14 });
    box(m('main'), on(xf([0.139, -0.02, 0])), [0.012, 0.04, 0.062], sk);
    for (const [y, z] of [[-0.008, -0.02], [-0.008, 0.02], [-0.032, 0]]) ball(m('trim'), on(xf([0.146, y, z], [0, 0, 0], [0.004, 0.0055, 0.0055])), sk, { rows: 3, cols: 5 });
    // the handle: an iron tang out of the plate, a turned wooden grip on it where the fist is, a knob at its end
    cyl(m('main'), on(xf([0.19, -0.005, 0], [0, 0, 90 * DEG])), 0.0062, 0.0062, 0.1, sk, 6);
    if (worn < 3) cyl(m('handle'), on(xf([POT.handle + 0.004, -0.005, 0], [0, 0, 90 * DEG], [1.18, 1, 1])), 0.0118 * hand, 0.0128 * hand, 0.088, sk, 10);
    cyl(m('trim'), on(xf([0.148, -0.005, 0], [0, 0, 90 * DEG])), 0.0105, 0.0105, 0.01, sk, 8);
    ball(m('trim'), on(xf([0.238, -0.005, 0], [0, 0, 0], [0.012, 0.0135, 0.0135])), sk, { rows: 4, cols: 6 });
    // an ear on the far side to lift it by, gone from one that has seen too much
    if (worn < 3) sweep(m('main'), [[-0.132, -0.03, -0.034], [-0.158, -0.016, -0.033], [-0.168, -0.012, 0], [-0.158, -0.016, 0.033], [-0.132, -0.03, 0.034]].map(([x, y, z]) => new Vector3(x, y, z).applyMatrix4(M)), 0.0068, sk, { cols: 6 });
    // what is in it, to four fifths, with three lumps showing
    lathe(m('fill'), [[R - 0.0085, -0.034], [0.07, -0.031], [0, -0.033]], M, sk, { cols: 14 });
    for (const [x, z, r] of [[0.05, 0.062, 0.017], [-0.068, 0.018, 0.021], [0.012, -0.076, 0.015]]) ball(m('fill'), on(xf([x, -0.034, z], [0, 0, 0], [r, r * 0.55, r])), sk, { rows: 3, cols: 6 });
  },
});

/** The hand telescope along the fist: its eyepiece ends this far out past the thumb (+Y), its big glass this far the other way. */
export const TELESCOPE = { eye: 0.16, far: 0.14 };
reg({
  id: 'telescope',
  label: 'Hand telescope',
  about: 'A stout brass spyglass of two draws, 30 cm drawn out, held round its leather-bound barrel: the eyepiece ends 16 cm out past the thumb (+Y), the big glass 14 cm the other way. `Spyglass` brings the eyepiece to the eye.',
  channels: { main: { label: 'Tubes', color: '#b98a35', kind: 'metal' }, wrap: { label: 'Binding', color: '#5a3622', kind: 'leather' }, trim: { label: 'Rings & eyepiece', color: '#3d3226', kind: 'metal' }, glass: { label: 'Glass', color: '#9fd0da', kind: 'glass' } },
  grip: 'handle',
  // (`Spyglass` has the hand round it and puts its eyepiece to the eye to the millimetre: the fist is the clip's)
  wide: true,
  build({ m, sk, worn }) {
    const E = TELESCOPE.eye, F = -TELESCOPE.far, I = new Matrix4();
    // a knock in the bell of one that has been dropped too often
    const dent = worn >= 3 ? (q: Vector3, a: number) => void (q.y < -0.1 && (q.x *= 1 - 0.16 * Math.max(0, Math.cos(a - 2.2)))) : undefined;
    // the tubes, from inside the bell round its lip and up the outside: the barrel, and two draws that step in to the eye
    lathe(m('main'), [[0.0262, F + 0.018], [0.028, F], [0.0325, F], [0.0325, F + 0.011], [0.029, F + 0.02], [0.0248, F + 0.045], [0.0248, 0.05], [0.0195, 0.052], [0.0195, 0.106], [0.0152, 0.108], [0.0152, E - 0.016]], I, sk, { cols: 10, warp: dent });
    // the binding the hand is on, with two welts to hold it by: gone from one that has seen too much
    if (worn < 3) lathe(m('wrap'), [[0.025, -0.07], [0.0266, -0.068], [0.0266, -0.036], [0.028, -0.033], [0.0266, -0.03], [0.0266, 0.012], [0.028, 0.015], [0.0266, 0.018], [0.0266, 0.038], [0.025, 0.04]], I, sk, { cols: 10 });
    // a ring at each end of the barrel and one where the first draw stops; the eyepiece, a cup with a hole in it
    for (const y of [-0.078, 0.046]) lathe(m('trim'), [[0.0252, y - 0.006], [0.0284, y - 0.005], [0.0284, y + 0.005], [0.0252, y + 0.006]], I, sk, { cols: 10 });
    lathe(m('trim'), [[0.0198, 0.098], [0.0216, 0.099], [0.0216, 0.106], [0.0198, 0.107]], I, sk, { cols: 10 });
    lathe(m('trim'), [[0.0154, E - 0.025], [0.0205, E - 0.02], [0.0205, E - 0.004], [0.0175, E], [0.0082, E], [0.007, E - 0.007]], I, sk, { cols: 10 });
    // the big glass, a little way inside the bell and bellied out, and the small one in the eyepiece
    lathe(m('glass'), [[0, F + 0.012], [0.014, F + 0.0138], [0.0264, F + 0.0185]], I, sk, { cols: 10 });
    lathe(m('glass'), [[0.0074, E - 0.0065], [0, E - 0.0056]], I, sk, { cols: 8 });
  },
});

/** The hand gauge from the fist: where the middle of its dial's face is, how big the dial is, and where its probe ends. */
export const GAUGE = { face: [0, 0.108, 0.02] as [number, number, number], r: 0.043, top: 0.205 };
reg({
  id: 'gauge',
  label: 'Hand gauge',
  about: 'A hand instrument: a round dial 9 cm across in a drum on a turned grip, a needle over nine marks, and a capped probe on top, 27 cm from pommel to probe. Held in the fist by the grip, the dial above the thumb and facing +Z. `ReadGauge` holds it up and reads it.',
  channels: { main: { label: 'Case', color: '#3b4a4f', kind: 'metal' }, handle: { label: 'Grip', color: '#7a4a2a', kind: 'plastic' }, trim: { label: 'Bezel & probe', color: '#c29a45', kind: 'metal' }, face: { label: 'Dial', color: '#ece4cf' }, lines: { label: 'Marks & needle', color: '#1d1a17', kind: 'felt' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const [, C, Z] = GAUGE.face, R = GAUGE.r, g = 0.0165 * hand;
    // a drum whose face is to +Z: the lathes below are turned about that line through the dial's middle
    const D = xf([0, C, 0], [90 * DEG, 0, 0]);
    // the grip, swelling to the palm, a pommel under it and a collar where it meets the case
    lathe(m('handle'), [[g * 0.8, -0.052], [g, -0.03], [g * 1.06, 0], [g * 0.94, 0.034], [g * 0.8, 0.05]], new Matrix4(), sk, { cols: 8 });
    lathe(m('trim'), [[0, -0.062], [g * 0.95, -0.06], [g * 1.1, -0.055], [g * 0.82, -0.05]], new Matrix4(), sk, { cols: 8 });
    lathe(m('trim'), [[g * 0.84, 0.048], [g * 1.12, 0.052], [g * 1.12, 0.06], [g * 0.84, 0.066]], new Matrix4(), sk, { cols: 8 });
    // the case: a closed back, a wall, and a lip that turns in over the dial
    lathe(m('main'), [[0, -0.016], [R * 0.86, -0.016], [R + 0.004, -0.011], [R + 0.004, Z - 0.006], [R + 0.001, Z - 0.006]], D, sk, { cols: 14 });
    lathe(m('trim'), [[R + 0.0045, Z - 0.007], [R + 0.007, Z - 0.004], [R + 0.006, Z + 0.004], [R - 0.001, Z + 0.006], [R - 0.004, Z + 0.001]], D, sk, { cols: 14 });
    lathe(m('face'), [[R - 0.003, Z], [0, Z]], D, sk, { cols: 14 });
    // nine marks round three quarters of the dial, every other one long, and the boss the needle turns on
    for (let i = 0; i < 9; i++) {
      const a = (225 - i * 33.75) * DEG, long = i % 2 === 0, r = R - (long ? 0.0125 : 0.0105);
      box(m('lines'), xf([r * Math.cos(a), C + r * Math.sin(a), Z + 0.0012], [0, 0, a - 90 * DEG]), [long ? 0.0036 : 0.0026, long ? 0.011 : 0.007, 0.0016], sk);
    }
    // the needle, well up the scale; on one that is done for it has dropped to the stop
    const n = (worn >= 3 ? 236 : 62) * DEG;
    box(m('lines'), xf([0.0115 * Math.cos(n), C + 0.0115 * Math.sin(n), Z + 0.0035], [0, 0, n - 90 * DEG]), [0.0034, 0.041, 0.0016], sk);
    lathe(m('lines'), [[0.0062, Z + 0.001], [0.0062, Z + 0.0052], [0, Z + 0.006]], D, sk, { cols: 8 });
    // the probe on top: a stem out of a boss on the case, and a slotted cap (knocked off one that is torn)
    const T = C + R + 0.004;
    lathe(m('trim'), [[0.0105, T - 0.004], [0.0105, T + 0.006], [0.0052, T + 0.009], [0.0052, T + (worn >= 3 ? 0.02 : 0.034)]], new Matrix4(), sk, { cols: 8 });
    if (worn < 3) {
      lathe(m('main'), [[0.0052, T + 0.034], [0.013, T + 0.036], [0.013, GAUGE.top - 0.004], [0.009, GAUGE.top], [0, GAUGE.top]], new Matrix4(), sk, { cols: 8 });
      for (const y of [T + 0.041, T + 0.047]) lathe(m('lines'), [[0.0134, y - 0.0013], [0.0138, y], [0.0134, y + 0.0013]], new Matrix4(), sk, { cols: 8 });
    }
  },
});

/** The bottle along the fist that has it by the neck: its mouth is this far out past the thumb (+Y), its foot this far the other way. */
export const BOTTLE = { mouth: 0.1, foot: 0.22 };
reg({
  id: 'bottle',
  label: 'Bottle',
  about: 'A stout dark bottle with a long neck, 32 cm, held by the neck: its mouth 10 cm out past the thumb (+Y), its belly under the fist, a paper label on its front (+Z) and its cork on a cord. `Swig` puts the mouth to the lips.',
  channels: { main: { label: 'Bottle', color: '#2c4a33', kind: 'glass' }, label: { label: 'Label', color: '#e3d6b4' }, lines: { label: 'Print', color: '#5a2b20', kind: 'felt' }, trim: { label: 'Cork & cord', color: '#b08a56', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const M = BOTTLE.mouth, F = -BOTTLE.foot, n = 0.0152 * clamp(hand, 0.9, 1.1), I = new Matrix4();
    // from the pushed-up foot round the belly, in over the shoulder, up the neck the fist is on, round the lip and down the bore
    lathe(m('main'), [[0, F + 0.014], [0.026, F + 0.006], [0.04, F], [0.0465, F + 0.008], [0.047, -0.1], [0.044, -0.083], [0.031, -0.062], [n * 1.3, -0.047], [n * 1.08, -0.02], [n, 0.03], [n, M - 0.016], [n + 0.004, M - 0.014], [n + 0.004, M - 0.004], [n + 0.002, M], [0.0098, M], [0.009, M - 0.03]], I, sk, { cols: 12 });
    // the label, round the front of the belly: what is left of it on one that has been about
    const half = (worn >= 3 ? 22 : worn >= 2 ? 48 : 62) * DEG, mid = (worn >= 3 ? 108 : 90) * DEG;
    lathe(m('label'), [[0.0468, -0.192], [0.0478, -0.19], [0.0478, -0.122], [0.0468, -0.12]], I, sk, { cols: 8, arc: [mid - half, mid + half] });
    // its print: a broad bar and two lines under it
    for (const [y, h, w] of [[-0.142, 0.012, 0.8], [-0.162, 0.004, 0.62], [-0.172, 0.004, 0.62]]) lathe(m('lines'), [[0.0482, y - h / 2], [0.0485, y], [0.0482, y + h / 2]], I, sk, { cols: 6, arc: [mid - half * w, mid + half * w] });
    // the cork, out and hanging by its cord from under the lip, behind (lost from one that is done for)
    if (worn < 3) {
      sweep(m('trim'), ring(M - 0.02, n + 0.0016, 10), 0.0016, sk, { closed: true, cols: 4 });
      sweep(m('trim'), [new Vector3(0, M - 0.02, -n - 0.002), new Vector3(0.003, M - 0.024, -n - 0.011), new Vector3(0.004, M - 0.03, -n - 0.014)], 0.0013, sk, { cols: 4 });
      lathe(m('trim'), [[0, -0.011], [0.0078, -0.011], [0.0092, 0.009], [0, 0.009]], xf([0.004, M - 0.04, -n - 0.014], [14 * DEG, 0, 8 * DEG]), sk, { cols: 8 });
    }
  },
});

/** The hand scanner from the fist: the middle of its screen is where the gauge has its dial (`GAUGE.face`), so what reads the one reads the other; how wide and high the screen is, and where its aerial ends. */
export const SCANNER = { face: GAUGE.face, w: 0.074, h: 0.05, top: 0.2 };
reg({
  id: 'scanner',
  label: 'Hand scanner',
  about: 'A hand scanner: a lit screen 7 by 5 cm in a boxy head with bumpers at its corners, on a ribbed grip, three keys under the screen, a sensor dome and a stub aerial on top, 26 cm from butt to aerial, and light enough to go into a pack of props whole. Held in the fist by the grip, the screen above the thumb and facing +Z, its middle where the gauge has its dial. `ReadGauge` with `prefer` holds it up and reads it. The screen is a mesh of its own (`scanner_glow`): hide it for one that is off.',
  channels: { main: { label: 'Case', color: '#2f373d', kind: 'plastic' }, handle: { label: 'Grip', color: '#141619', kind: 'plastic' }, trim: { label: 'Bumpers, keys & sensor', color: '#d9862b', kind: 'plastic' }, glow: { label: 'Screen', color: '#72f7b4', kind: 'glow' }, lines: { label: 'Readout', color: '#0d3a2b', kind: 'felt' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const [, C, Z] = SCANNER.face, { w: W, h: H, top } = SCANNER, g = 0.0165 * hand, I = new Matrix4();
    // what is drawn on a face of it lies there as a flat piece: a mark is two triangles, and the whole of it is within what a pack of props gives a thing
    const flat = (ch: string, x: number, y: number, z: number, w: number, h: number, turn = 0) => addGeometry(m(ch), new PlaneGeometry(w, h), xf([x, y, z], [0, 0, turn]), sk);
    // the grip: a rubber sleeve with three ribs for the fingers, closed under the fist, and a neck up into the head
    const ribs: [number, number][] = [[0, -0.058], [g * 1.04, -0.056]];
    for (let i = 0; i < 3; i++) ribs.push([g * 0.94, -0.044 + i * 0.031], [g * 1.1, -0.028 + i * 0.031]);
    lathe(m('handle'), [...ribs, [g * 0.88, 0.05]], I, sk, { cols: 8 });
    lathe(m('main'), [[g * 0.86, 0.049], [g * 1.05, 0.052], [g * 1.3, 0.064], [g * 1.3, 0.07]], xf([0, 0, 0], [0, 0, 0], [1.25, 1, 0.9]), sk, { cols: 8 });
    // the head: a box with a hump for the cells behind and a clip on that; the screen stands a little proud of its face, which is the frame round it
    const y0 = C - H / 2 - 0.017, y1 = C + H / 2 + 0.01, mid = (y0 + y1) / 2, wide = W + 0.02, f = Z - 0.0016;
    box(m('main'), xf([0, mid, (f - 0.012) / 2]), [wide, y1 - y0, f + 0.012], sk);
    box(m('main'), xf([0, mid - 0.004, -0.0165]), [wide - 0.03, y1 - y0 - 0.024, 0.011], sk);
    box(m('trim'), xf([0, mid + 0.002, -0.0235]), [0.014, 0.04, 0.004], sk);
    // a bumper on each corner (one that is done for has lost one) and three keys under the screen
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      if (worn >= 3 && sx < 0 && sy > 0) continue;
      box(m('trim'), xf([sx * (wide / 2 - 0.004), sy > 0 ? y1 - 0.008 : y0 + 0.008, (f - 0.012) / 2]), [0.012, 0.02, f + 0.0155], sk);
    }
    for (const x of [-0.022, 0, 0.022]) flat('trim', x, y0 + 0.007, f + 0.0006, 0.013, 0.006);
    // on top: the sensor under its dome, to the side the thing is held up to, and a stub aerial (snapped off a torn one)
    box(m('main'), xf([-0.014, y1 + 0.004, 0]), [0.046, 0.009, 0.022], sk);
    lathe(m('trim'), [[0.0125, 0], [0.0115, 0.006], [0, 0.013]], xf([-0.018, y1 + 0.008, 0]), sk, { cols: 8 });
    rod(m('main'), sk, 0.0042, y1, worn >= 3 ? y1 + 0.022 : top - 0.008, { x: 0.03, r1: 0.0022, segs: 6 });
    if (worn < 3) box(m('trim'), xf([0.03, top - 0.004, 0]), [0.008, 0.008, 0.008], sk);
    // the screen, lit, and what is on it: a title bar, a trace with one tall spike, a row of blocks under it
    box(m('glow'), xf([0, C, f + 0.0008]), [W, H, 0.0016], sk);
    const on = (x: number, y: number, w: number, h: number) => flat('lines', x + w / 2, y, Z + 0.0005, w, h);
    on(-0.032, C + 0.019, 0.026, 0.004);
    on(0.022, C + 0.019, 0.01, 0.004);
    const trace: [number, number][] = [[-0.032, 0], [-0.02, 0.002], [-0.014, -0.004], [-0.008, 0.013], [-0.002, -0.01], [0.004, 0.004], [0.013, 0], [0.019, 0.003], [0.032, 0.001]];
    for (let i = 1; i < trace.length; i++) {
      const [ax, ay] = trace[i - 1], [bx, by] = trace[i];
      flat('lines', (ax + bx) / 2, C + 0.001 + (ay + by) / 2, Z + 0.0005, hyp(bx - ax, by - ay) + 0.0012, 0.0019, Math.atan2(by - ay, bx - ax));
    }
    for (const [i, w] of [0.012, 0.007, 0.016, 0.009].entries()) on(-0.032 + i * 0.017, C - 0.019, w, 0.0045);
    if (worn >= 2) {
      // a cracked screen: a star from the corner it came down on
      const o = [0.02, C - 0.008];
      for (const [turn, len] of [[15, 0.022], [70, 0.03], [130, 0.05], [200, 0.016], [300, 0.014], [245, 0.02]].slice(0, worn >= 3 ? 6 : 4)) {
        const a = turn * DEG;
        flat('main', o[0] - (Math.sin(a) * len) / 2, o[1] + (Math.cos(a) * len) / 2, Z + 0.0008, 0.0011, len, a);
      }
    }
  },
});

reg({
  id: 'trivet',
  label: 'Trivet',
  about: 'An iron ring on three splayed legs that stands in an open fire with a pot on it, made to measure: as high as it is told (`tall`, 0.4 m) and for a pot as wide as it is told (`across`, 0.26 m). It is in no hand: its origin is the middle of the top of its ring, where the floor of the pot is, +Y up, one leg to +Z and two to the cook\'s side. `Stir` told a `fire` has its pot on one (`propsFor` gives it, to stand: `ClipProp.world`).',
  channels: { main: { label: 'Iron', color: '#2e3135', kind: 'metal' }, trim: { label: 'Rivets & feet', color: '#6f716e', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, tall: H, across, worn }) {
    const I = new Matrix4(), R = 0.4 * across, F = R + 0.012 + clamp(0.3 * H, 0.04, 0.2);
    // the ring, a flat bar on edge under the floor of the pot
    lathe(m('main'), [[R - 0.02, -0.011], [R + 0.012, -0.011], [R + 0.012, 0], [R - 0.02, 0], [R - 0.02, -0.011]], I, sk, { cols: 14 });
    // how far out a leg is at a height: straight from under the ring to its foot
    const out = (y: number) => R + 0.03 + (F - R - 0.03) * clamp((-0.02 - y) / (H - 0.03), 0, 1);
    for (let k = 0; k < 3; k++) {
      const a = k * TAU / 3, at = (r: number, y: number) => new Vector3(r * Math.sin(a), y, r * Math.cos(a));
      // a leg: forged out of the ring, down to a foot that is turned out flat; one of a trivet that has seen too much is bent in
      const knee = worn >= 3 && k === 1 ? -0.035 : 0;
      sweep(m('main'), [at(R + 0.002, -0.0055), at(R + 0.03, -0.02), at(out(-H / 2) + knee, -H / 2), at(F, -H + 0.012), at(F + 0.03, -H + 0.006)], (f) => 0.011 - 0.003 * f, sk, { cols: 4, caps: true });
      ball(m('trim'), xf([(R + 0.004) * Math.sin(a), 0.001, (R + 0.004) * Math.cos(a)], [0, 0, 0], [0.0065, 0.004, 0.0065]), sk, { rows: 3, cols: 6 });
      ball(m('trim'), xf([(F + 0.026) * Math.sin(a), -H + 0.005, (F + 0.026) * Math.cos(a)], [0, a, 0], [0.013, 0.005, 0.02]), sk, { rows: 3, cols: 6 });
    }
    // a hoop round the legs of a tall one, a third of the way down, so that they do not spread
    if (H > 0.3) lathe(m('main'), ((r, y) => [[r - 0.004, y - 0.006], [r + 0.004, y - 0.006], [r + 0.004, y + 0.006], [r - 0.004, y + 0.006], [r - 0.004, y - 0.006]])(out(-H * 0.38) + 0.006, -H * 0.38), I, sk, { cols: 12 });
  },
});

reg({
  id: 'waxtablet',
  label: 'Wax tablet',
  kind: 'writing',
  about: 'A writing tablet of two wooden leaves hinged with thongs, each hollowed and filled with dark wax that a stylus scratches and smooths again: it lies open on the left hand as the clipboard does, the hand under its left leaf, for `TakeNotes` in an age before paper; the `stylus` goes with it.',
  ...filed('ancient medieval'),
  channels: { main: { label: 'Wood', color: '#9a7446', kind: 'plastic' }, face: { label: 'Wax', color: '#2f2a26', kind: 'plastic' }, lines: { label: 'Writing', color: '#b9a98a', kind: 'felt' }, cord: { label: 'Thongs', color: '#6a4a30', kind: 'leather' } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    // where the clipboard is, the wax as far under the grip point as the board's paper: two leaves side by side, 2 mm between them
    const z = -PALM * hand, f = z + 0.0084, W = 0.112, H = 0.17;
    for (const s of [-1, 1]) {
      const x = 0.05 + s * (W / 2 + 0.001);
      box(m('main'), xf([x, 0.02, z + 0.0035]), [W, H, 0.007], sk);
      for (const k of [-1, 1]) {
        box(m('main'), xf([x + k * (W / 2 - 0.006), 0.02, z + 0.0055]), [0.012, H, 0.011], sk);
        box(m('main'), xf([x, 0.02 + k * (H / 2 - 0.006), z + 0.0055]), [W - 0.02, 0.012, 0.011], sk);
      }
      box(m('face'), xf([x, 0.02, z + 0.0076]), [W - 0.022, H - 0.022, 0.0016], sk);
      // lines scratched in the wax: the left leaf full, the right one half written (smoothed over when it is worn)
      const n = s < 0 ? 6 : worn >= 2 ? 1 : 3;
      written(m('lines'), sk, x, 0.02 + H / 2 - 0.03, W - 0.04, n, 0.02, f + 0.0003);
    }
    for (const y of [-0.035, 0.075]) cyl(m('cord'), xf([0.05, y, z + 0.008], [0, 0, 90 * DEG]), 0.0028, 0.0028, 0.022, sk, 5);
  },
});

reg({
  id: 'stylus',
  label: 'Stylus',
  kind: 'writing',
  about: 'A bronze stylus in the fingertips, point down: a point to scratch wax with and a flat end to smooth it out again. `TakeNotes` with the `waxtablet`, and `Write`.',
  ...filed('ancient medieval'),
  channels: { main: { label: 'Bronze', color: '#a8813e', kind: 'metal' } },
  grip: 'item',
  pinch: true,
  build({ m, sk }) {
    rod(m('main'), sk, 0.0026, -0.02, 0.092, { segs: 6 });
    rod(m('main'), sk, 0.0006, -0.035, -0.02, { r1: 0.0026, segs: 6 });
    for (const y of [0.03, 0.036]) rod(m('main'), sk, 0.0036, y, y + 0.003, { segs: 6 });
    box(m('main'), xf([0, 0.1, 0]), [0.011, 0.018, 0.0016], sk);
  },
});

const KIND: Record<string, PropKind> = { broom: 'tool', spoon: 'tool', knife: 'tool', cloth: 'tool', pen: 'writing', board: 'writing', book: 'writing', sheet: 'writing', key: 'token', keys: 'token', wrench: 'tool', cup: 'vessel', slate: 'writing', hammer: 'tool', mallet: 'tool', spade: 'tool', prybar: 'tool', kettle: 'vessel', shears: 'tool', bucket: 'vessel', basket: 'load', lantern: 'light', sack: 'load', grainsack: 'load', datapad: 'device', pot: 'vessel', telescope: 'device', gauge: 'device', bottle: 'vessel', scanner: 'device', trivet: 'stand' };
const AT: Record<string, string> = { pen: 'modern scifi wasteland', board: 'modern scifi wasteland', wrench: 'modern scifi wasteland', slate: 'medieval-machine', prybar: 'steam-modern scifi wasteland', datapad: 'scifi', telescope: 'sail-machine wasteland', gauge: 'modern scifi wasteland', scanner: 'scifi' };
for (const def of DEFS.values()) (def.kind ??= KIND[def.id]), AT[def.id] && reg(Object.assign(def, filed(AT[def.id])));

reg({
  id: 'cleaver',
  label: 'Cleaver',
  about: 'A butcher\'s cleaver: a broad square blade with a hole in its corner to hang it by, its edge to +Z as the `knife` has its own. `Slice`, `Attack`.',
  kind: 'tool',
  channels: { handle: { label: 'Handle', color: '#5a3d28', kind: 'plastic' }, blade: { label: 'Blade', color: '#b9c0c6', kind: 'metal' }, trim: { label: 'Rivets', color: '#8f6f24', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    rod(m('handle'), sk, 0.0115 * hand, -0.075, 0.05, { flat: 1.5, segs: 8 });
    for (const y of [-0.04, 0.015]) ball(m('trim'), xf([0, y, 0], [0, 0, 0], [0.0135 * hand, 0.004, 0.004]), sk, { rows: 3, cols: 6 });
    const nick: [number, number][] = worn >= 2 ? [[0.062, 0.16], [0.056, 0.15], [0.062, 0.14]] : [];
    cut(m('blade'), sk, [[-0.014, 0.05], [0.058, 0.055], [0.062, 0.1], ...nick.reverse(), [0.062, 0.22], [0.05, 0.235], [-0.014, 0.235]], 0.0042, { m: EDGE, holes: [circle(-0.001, 0.214, 0.006, 8)] });
  },
});

reg({
  id: 'mop',
  label: 'Mop',
  about: 'A string mop on a long stick, held as the `broom` is with its head of wet strands 1.17 m down from the fist. `Sweep`.',
  kind: 'tool',
  ...filed('steam-modern scifi wasteland'),
  channels: { handle: { label: 'Stick', color: '#b98b4e', kind: 'plastic' }, head: { label: 'Clamp', color: '#6f767c', kind: 'metal' }, bristle: { label: 'Strands', color: '#d9d4c4', kind: 'cloth' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.013 * hand;
    rod(m('handle'), sk, r, -1.03, 0.1);
    ball(m('handle'), xf([0, 0.1, 0], [0, 0, 0], [r, r * 0.8, r]), sk, { rows: 4, cols: 8 });
    box(m('head'), xf([0, -1.04, 0]), [0.12, 0.03, 0.035], sk);
    // strands hanging and splaying from the clamp; fewer and shorter on a mop that is worn out
    const n = worn >= 3 ? 5 : 9;
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * 0.11, len = 0.13 - (worn >= 2 && i % 2 ? 0.035 : 0), out = (i + 0.5) / n - 0.5;
      sweep(m('bristle'), [new Vector3(x, -1.05, 0), new Vector3(x + out * 0.05, -1.05 - len * 0.55, 0.012 * Math.sin(i * 2.1)), new Vector3(x + out * 0.13, -1.05 - len, 0.02 * Math.sin(i * 1.3))], 0.008, sk, { cols: 5, caps: true });
    }
  },
});

reg({
  id: 'oillamp',
  label: 'Oil lamp',
  about: 'A storm lamp: a round tank, a glass chimney in a frame of two tubes and a vented cap, hung from the fist by a wire bail: it hangs to +Z, 36.5 cm from the fist to its foot. The flame is a mesh of its own (`oillamp_glow`): hide it for a lamp that is out. `CarryHung`.',
  kind: 'light',
  ...filed('steam-modern wasteland'),
  channels: { main: { label: 'Tank & frame', color: '#3f5a6a', kind: 'metal' }, glass: { label: 'Chimney', color: '#f0e6c0', kind: 'glass', opacity: 0.4 }, glow: { label: 'Flame', color: '#ffc24a', kind: 'glow' }, handle: { label: 'Grip', color: '#6e4a2a', kind: 'plastic' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand, worn }) {
    const TOP = 0.235, RISE = 0.13, DROP = TOP + RISE, at = hung(DROP);
    lathe(m('main'), [[0, 0], [0.06, 0], [0.066, 0.02], [0.052, 0.05], [0.03, 0.058], [0.034, 0.07], [0.03, 0.076], [0, 0.076]], at, sk, { cols: 12, warp: worn >= 2 ? (q) => void (q.y < 0.05 && q.x > 0.03 && (q.x *= 0.86)) : undefined });
    lathe(m('glass'), [[0.03, 0.076], [0.048, 0.112], [0.045, 0.16], [0.028, 0.2]], at, sk, worn >= 3 ? { cols: 10, arc: [TAU / 5, TAU] } : { cols: 10 });
    lathe(m('main'), [[0.029, 0.198], [0.037, 0.203], [0.031, 0.222], [0.013, TOP - 0.002], [0, TOP]], at, sk, { cols: 10 });
    ball(m('glow'), at.clone().multiply(xf([0, 0.108, 0], [0, 0, 0], [0.012, 0.026, 0.012])), sk, { rows: 6, cols: 8, warp: (q) => void (q.y > 0 && ((q.x *= 1 - 0.6 * q.y), (q.z *= 1 - 0.6 * q.y))) });
    // the frame: a tube up each side from the tank to the cap, where the bail is hooked on
    for (const s of [-1, 1]) {
      sweep(m('main'), [new Vector3(0, s * 0.058, DROP - 0.03), new Vector3(0, s * 0.07, DROP - 0.11), new Vector3(0, s * 0.062, DROP - 0.17), new Vector3(0, s * 0.036, DROP - 0.212)], 0.0055, sk, { cols: 5 });
      box(m('main'), xf([0, s * 0.05, DROP - 0.205]), [0.01, 0.03, 0.012], sk);
    }
    sweep(m('main'), bail(0.062, DROP - 0.2), 0.003, sk, { cols: 5 });
    cyl(m('handle'), xf(), 0.011 * hand, 0.011 * hand, 0.08, sk, 8);
  },
  spots: () => ({ foot: [0, 0, 0.365], up: [0, 0, -1] }),
});

reg({
  id: 'milkpail',
  label: 'Milk pail',
  about: 'A tin pail with a rolled rim, wider at the top than at the foot, hung from the fist by its bail as the `bucket` is: it hangs to +Z, 41 cm from the fist to its foot. The milk in it is a mesh of its own (`milkpail_milk`): hide it for an empty pail. `CarryHung`, `SetDownPail`, `TakeUpPail`.',
  kind: 'vessel',
  ...filed('steam-modern wasteland'),
  channels: { main: { label: 'Tin', color: '#aab2b8', kind: 'metal' }, trim: { label: 'Rim, hoop & bail', color: '#7d858b', kind: 'metal' }, handle: { label: 'Grip', color: '#6e4a2a', kind: 'plastic' }, milk: { label: 'Milk', color: '#f2efe4', kind: 'plastic' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand, worn }) {
    const H = 0.26, R0 = 0.092, R1 = 0.122, RISE = 0.15, DROP = H + RISE, at = hung(DROP);
    const r = (y: number) => R0 + ((R1 - R0) * y) / H;
    lathe(m('main'), [[0, 0], [R0, 0], [R1, H], [R1 - 0.006, H], [R0 - 0.005, 0.012], [0, 0.012]], at, sk, { cols: 20, warp: worn >= 2 ? (q, a) => void (q.y > 0.06 && q.y < 0.18 && Math.abs(a - 1) < 0.5 && ((q.x *= 0.9), (q.z *= 0.9))) : undefined });
    for (const [y, w] of [[0.006, 0.012], [H - 0.012, 0.016]]) lathe(m('trim'), [[r(y) + 0.001, y], [r(y) + 0.006, y + w / 2], [r(y + w) + 0.001, y + w]], at, sk, { cols: 16 });
    lathe(m('milk'), [[0, H - 0.06], [r(H - 0.06) - 0.007, H - 0.06]], at, sk, { cols: 12 });
    sweep(m('trim'), bail(R1 + 0.004, RISE), 0.0032, sk, { cols: 5 });
    for (const s of [-1, 1]) box(m('trim'), xf([0, s * (R1 + 0.003), RISE + 0.012]), [0.018, 0.008, 0.032], sk);
    cyl(m('handle'), xf(), 0.0125 * hand, 0.0125 * hand, 0.095, sk, 8);
  },
  spots: () => ({ foot: [0, 0, 0.41], up: [0, 0, -1] }),
});

reg({
  id: 'poker',
  label: 'Fire poker',
  about: 'An iron fire poker: a ring to hold it by under the fist, 55 cm of square bar out past the thumb, a point and a hook at its end to turn a log with (the hook to +Z). `Attack`.',
  kind: 'tool',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Iron', color: '#3a3d41', kind: 'metal' }, trim: { label: 'Burnt end', color: '#6e4a3a', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    rod(m('main'), sk, 0.0075 * hand, -0.07, 0.5, { segs: 4 });
    sweep(m('main'), Array.from({ length: 9 }, (_, i) => new Vector3(0, -0.092 + 0.022 * Math.cos((i / 8) * TAU), 0.022 * Math.sin((i / 8) * TAU))), 0.005, sk, { cols: 5 });
    // the end that lives in the fire: the point, and the hook beside it (burnt off short when it is done for)
    rod(m('trim'), sk, 0.002, 0.5, worn >= 3 ? 0.53 : 0.57, { r1: 0.0075 * hand, segs: 4 });
    if (worn < 3) sweep(m('trim'), [new Vector3(0, 0.48, 0.004), new Vector3(0, 0.5, 0.03), new Vector3(0, 0.485, 0.05), new Vector3(0, 0.455, 0.052)], 0.0048, sk, { cols: 4, caps: true });
  },
});

reg({
  id: 'scissors',
  label: 'Scissors',
  about: 'A pair of scissors, the two loops of its handles in the fist and the blades out past the thumb, a little open: what is cut goes between them 8 cm from the fist, as with the `shears`. `Prune`.',
  kind: 'tool',
  channels: { blade: { label: 'Blades', color: '#b9c0c6', kind: 'metal' }, handle: { label: 'Handles', color: '#2b2e33', kind: 'plastic' } },
  grip: 'handle',
  thick: [0.03, 0.008],
  build({ m, sk, hand }) {
    const r = 0.0042 * hand;
    for (const s of [-1, 1]) {
      // a loop for the thumb and one for the fingers, each on the shank of the blade across from it
      sweep(m('handle'), Array.from({ length: 12 }, (_, i) => new Vector3(s * 0.016 + 0.013 * Math.cos((i / 12) * TAU), -0.035 + 0.02 * Math.sin((i / 12) * TAU), 0)), r, sk, { closed: true, cols: 5 });
      sweep(m('blade'), [new Vector3(s * 0.012, -0.016, 0), new Vector3(s * 0.006, 0.01, 0), new Vector3(0, 0.03, 0)], 0.0034, sk, { cols: 5, caps: true });
      cut(m('blade'), sk, [[-s * 0.002, 0.026], [s * 0.007, 0.034], [s * 0.011, 0.07], [s * 0.004, 0.135], [s * 0.001, 0.07]], 0.002, { z: s * 0.0011 });
    }
    cyl(m('handle'), xf([0, 0.03, 0], [90 * DEG, 0, 0]), 0.0042, 0.0042, 0.007, sk, 8);
  },
});

reg({
  id: 'teapot',
  label: 'Teapot',
  about: 'A round china teapot hung from the fist by the cane handle over its top, as the `kettle` is: it hangs to +Z, its spout to +Y, the tip of the spout 16.5 cm ahead of the fist and 11 cm under it, a band of colour round its shoulder (chipped at the spout when it is old). `Pour`, `PourOut`.',
  kind: 'vessel',
  channels: { main: { label: 'China', color: '#ece6d6', kind: 'plastic' }, handle: { label: 'Handle', color: '#b08a56', kind: 'plastic' }, trim: { label: 'Band & knob', color: '#2f5a8a', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    const DROP = 0.235, at = hung(DROP);
    lathe(m('main'), [[0, 0], [0.05, 0], [0.058, 0.006], [0.088, 0.04], [0.09, 0.066], [0.074, 0.098], [0.046, 0.112]], at, sk, { cols: 14 });
    lathe(m('main'), [[0.047, 0.112], [0.044, 0.119], [0.02, 0.128], [0, 0.129]], at, sk, { cols: 14 });
    lathe(m('trim'), [[0.0885, 0.078], [0.0905, 0.074], [0.0835, 0.09], [0.0815, 0.09]], at, sk, { cols: 14 });
    ball(m('trim'), xf([0, 0, DROP - 0.137], [0, 0, 0], [0.011, 0.011, 0.01]), sk, { rows: 5, cols: 8 });
    const bail = Array.from({ length: 13 }, (_, i) => {
      const a = (i / 12) * Math.PI, c = Math.cos(a), s = Math.sin(a);
      return new Vector3(0, 0.07 * Math.sign(c) * Math.pow(Math.abs(c), 0.7), DROP - 0.1 - 0.135 * Math.pow(s, 0.55));
    });
    sweep(m('handle'), bail, 0.0052, sk, { cols: 6 });
    for (const s of [-1, 1]) ball(m('main'), xf([0, s * 0.068, DROP - 0.102], [0, 0, 0], [0.008, 0.008, 0.01]), sk, { rows: 3, cols: 6 });
    // the spout: an S from low on the belly up to the height of the lid (its lip chipped back on an old one)
    const spout = [[0.076, 0.03], [0.108, 0.048], [0.132, 0.08], [0.151, 0.108], [worn >= 2 ? 0.158 : 0.165, worn >= 2 ? 0.118 : 0.125]].map(([y, h]) => new Vector3(0, y, DROP - h));
    sweep(m('main'), spout, (f) => 0.019 - 0.01 * f, sk, { cols: 8 });
  },
  spots: () => ({ foot: [0, 0, 0.235], up: [0, 0, -1], spout: [0, 0.165, 0.11] }),
});

reg({
  id: 'scrubbrush',
  label: 'Scrubbing brush',
  about: 'A scrubbing brush under the palm: a wooden back 16 cm long with rounded ends, stiff pale bristles below it (splayed and thin on an old one). `ScrubFloor` (preferred), `Wipe`.',
  kind: 'tool',
  channels: { main: { label: 'Wood', color: '#a5763f' }, trim: { label: 'Bristles', color: '#d9cfa0', kind: 'straw' } },
  grip: 'item',
  build({ m, sk, worn }) {
    // the back, rounded at its ends, under the palm; the bristles out of its other face in rows
    ball(m('main'), xf([0.011, 0, 0.03], [0, 0, 0], [0.008, 0.08, 0.03]), sk, { rows: 6, cols: 10, warp: (q) => void ((q.y = Math.sign(q.y) * Math.pow(Math.abs(q.y), 0.6)), (q.x = Math.sign(q.x) * Math.pow(Math.abs(q.x), 0.5))) });
    const splay = worn >= 2 ? 0.2 : 0.06;
    for (let i = -3; i <= 3; i++)
      for (const j of [-1, 0, 1]) {
        if (worn >= 3 && (i * 7 + j * 3 + 20) % 5 === 0) continue;
        box(m('trim'), xf([0.028, i * 0.02, 0.03 + j * 0.017], [i * splay * 0.3, 0, -j * splay]), [0.02, 0.017, 0.014], sk);
      }
  },
});

reg({
  id: 'towel',
  label: 'Towel',
  about: 'A towel folded in four, a band of colour near each end: under the palm it wipes (`Wipe`), on the open hand it is handed over (`Give`, `Take`).',
  kind: 'tool',
  channels: { main: { label: 'Towel', color: '#e9e4d6' }, stripe: { label: 'Bands', color: '#3f6f8f' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lay = (ch: string, y: number, hy: number, t: number, z = 0.06) =>
      ball(m(ch), xf([0.014, y, 0.03], [0, 0, 0], [t, hy, z]), sk, {
        rows: 6,
        cols: 12,
        warp(q) {
          q.y = Math.sign(q.y) * Math.pow(Math.abs(q.y), 0.4);
          q.z = Math.sign(q.z) * Math.pow(Math.abs(q.z), 0.4);
          q.x = Math.sign(q.x) * Math.pow(Math.abs(q.x), 0.6) + (worn >= 2 ? 0.2 * Math.sin(q.y * 5) * Math.sin(q.z * 4) : 0);
        },
      });
    lay('main', 0, 0.095, 0.013);
    for (const y of [-0.066, 0.066]) lay('stripe', y, 0.008, 0.0136, 0.0605);
    // the fold shows as a second edge along one side
    lay('main', 0, 0.093, 0.006, 0.064);
  },
});
