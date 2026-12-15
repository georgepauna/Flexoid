import { Matrix4, Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG, TAU } from '../core/math';
import { ball, box, cyl, sheet, xf } from '../core/prims';
import { reg } from './base';
import { hung, PAIL, pail, sackLines } from './house';
import { filed } from '../parts/worlds';

// What is carried and is no bag: loads for the arms, the belly and the shoulder, in the frames the sacks have, so that
// the clips drawn with a sack carry these too (`CarryArms`, `Carry`, `CarryShoulder`, `CarryHung`).

/** A loop of cord to lift a load by: up from `half` either side of its top at `top` to the fist at the origin. */
const loop = (half: number, top: number, n = 8) => Array.from({ length: n + 1 }, (_, i) => new Vector3(half * Math.cos((i / n) * Math.PI), top * (1 - Math.sin((i / n) * Math.PI)), 0));

const PARCEL = { w: 0.36, h: 0.32, d: 0.24, top: 0.045 };

reg({
  id: 'parcel',
  label: 'Parcel',
  about: 'A parcel in brown paper tied with string, 36 cm wide, 32 high and 24 deep, a label on its face. Its grip point is the loop of its string, the parcel below it along -Y: it hangs from a fist by the loop, stands on its foot, and is carried in both arms against the belly as the tied sack is, borne on the chest (`CarryArms`).',
  kind: 'load',
  channels: { main: { label: 'Paper', color: '#b08a5a', kind: 'felt' }, trim: { label: 'String', color: '#e6dcc0', kind: 'straw' }, paint: { label: 'Label & stamps', color: '#efe8d6', kind: 'felt' } },
  grip: 'handle',
  thick: 0.01,
  build({ m, sk, worn }) {
    const { w: W, h: H, d: D, top: T } = PARCEL, cy = -T - H / 2;
    box(m('main'), xf([0, cy, 0]), [W, H, D], sk);
    // the folds of the paper at each end, and a corner stove in on one that is torn
    for (const s of [-1, 1]) box(m('main'), xf([s * (W / 2 + 0.002), cy, 0], [45 * DEG, 0, 0]), [0.004, H * 0.5, H * 0.5], sk);
    if (worn >= 3) box(m('trim'), xf([W / 2 - 0.03, -T - 0.02, D / 2 - 0.03], [0.4, 0.5, 0.3]), [0.07, 0.05, 0.07], sk);
    // the string: once round the long way, twice round the short way, knotted on top under the loop
    box(m('trim'), xf([0, cy, 0]), [W + 0.008, H + 0.008, 0.008], sk);
    for (const x of [-0.09, 0.09]) box(m('trim'), xf([x, cy, 0]), [0.008, H + 0.008, D + 0.008], sk);
    sweep(m('trim'), loop(0.09, T), 0.0045, sk, { cols: 5 });
    box(m('trim'), xf([0, -T + 0.005, 0], [0, 0.6, 0]), [0.022, 0.012, 0.016], sk);
    // a label with its lines of address, and two stamps in the corner (a worn one has lost them)
    box(m('paint'), xf([-0.035, cy + 0.01, D / 2 + 0.001], [0, 0, -0.06]), [0.15, 0.09, 0.002], sk);
    for (const [i, len] of [0.1, 0.085, 0.06].entries()) box(m('main'), xf([-0.045 + len / 2 - 0.045, cy + 0.03 - i * 0.022, D / 2 + 0.0022], [0, 0, -0.06]), [len, 0.006, 0.001], sk);
    if (worn < 2) for (const i of [0, 1]) box(m('paint'), xf([W / 2 - 0.045 - i * 0.04, -T - 0.045, D / 2 + 0.001]), [0.032, 0.04, 0.002], sk);
  },
  spots: () => ({ foot: [0, -PARCEL.top - PARCEL.h, 0], up: [0, 1, 0], middle: [0, -PARCEL.top - PARCEL.h / 2, 0] }),
});

const BLANKET = { w: 0.44, h: 0.27, d: 0.21, top: 0.05, folds: 3 };

reg({
  id: 'blanket',
  label: 'Blanket',
  about: 'A thick wool blanket folded and held by two carrying straps with a handle between them: 44 cm wide, 27 high and 21 thick, three fat folds with round backs, stripes woven across both ends and a fringe at the open edge (a worn one has a corner hanging out of the straps, a torn one a patch). In the frame the parcel has: it hangs from a fist by the handle, stands on its foot, and is carried in both arms against the belly (`CarryArms`).',
  kind: 'load',
  channels: { main: { label: 'Wool', color: '#b9a98a', kind: 'felt' }, band: { label: 'Stripes', color: '#8a3a2e', kind: 'felt' }, trim: { label: 'Straps', color: '#5a3d26', kind: 'leather' } },
  grip: 'handle',
  thick: 0.014,
  build({ m, sk, worn }) {
    const { w: W, h: H, d: D, top: T, folds: N } = BLANKET, cy = -T - H / 2, t = D / N, r = t / 2 - 0.004;
    // each fold a slab with a round back at its top and its foot, where the cloth turns, the folds a little out of line
    for (let i = 0; i < N; i++) {
      const z = -D / 2 + t * (i + 0.5), dx = (i - 1) * 0.012, h = H - 2 * r - (i % 2) * 0.014, y0 = -T - H + r;
      box(m('main'), xf([dx, y0 + h / 2, z]), [W, h, 2 * r], sk);
      for (const y of [y0, y0 + h]) cyl(m('main'), xf([dx, y, z], [0, 0, 90 * DEG]), r, r, W, sk, 10);
      // the stripes near both ends, a broad one and a narrow, round every fold
      for (const s of [-1, 1]) for (const [k, sw] of [0.034, 0.014].entries()) {
        const x = dx + s * (W / 2 - 0.045 - k * 0.042);
        box(m('band'), xf([x, y0 + h / 2, z]), [sw, h, 2 * r + 0.003], sk);
        for (const y of [y0, y0 + h]) cyl(m('band'), xf([x, y, z], [0, 0, 90 * DEG]), r + 0.0015, r + 0.0015, sw, sk, 10);
      }
    }
    // the fringe of the open edge, along the top of the front fold
    for (let i = 0; i < 14; i++) box(m('main'), xf([-W / 2 + 0.025 + (i / 13) * (W - 0.05) + 0.012, -T - 0.014 - 0.02, D / 2 + 0.004], [0, 0, ((i * 7) % 5 - 2) * 0.08]), [0.007, 0.04, 0.005], sk);
    // a corner that has slipped out of the straps and hangs
    if (worn >= 2) box(m('main'), xf([0, -T - H + 0.07, D / 2 + 0.008], [0.1, 0, 0.25]), [0.12, 0.13, 0.012], sk);
    if (worn >= 3) box(m('band'), xf([0.02, cy - 0.03, D / 2 - 0.002], [0, 0, 0.2]), [0.09, 0.07, 0.006], sk);
    // two straps round it with a buckle each, and the handle from one to the other
    for (const x of [-0.1, 0.1]) {
      box(m('trim'), xf([x, cy, 0]), [0.03, H + 0.008, D + 0.012], sk);
      box(m('trim'), xf([x, cy + 0.05, D / 2 + 0.009]), [0.044, 0.034, 0.007], sk);
    }
    sweep(m('trim'), [new Vector3(0.1, -T + 0.004, 0), ...loop(0.065, T, 8), new Vector3(-0.1, -T + 0.004, 0)], 0.008, sk, { cols: 6 });
  },
  spots: () => ({ foot: [0, -BLANKET.top - BLANKET.h, 0], up: [0, 1, 0], middle: [0, -BLANKET.top - BLANKET.h / 2, 0] }),
});

const FAGGOT = { h: 0.52, top: 0.05 };

reg({
  id: 'firewood',
  label: 'Firewood',
  about: 'An armful of split logs bound with two cords, half a metre long and 30 cm across, stood on end. Its grip point is the loop of its upper cord, the logs below it along -Y: it hangs from a fist by the loop, stands on its foot, and is carried in both arms against the belly as the tied sack is, borne on the chest (`CarryArms`).',
  kind: 'load',
  channels: { main: { label: 'Bark', color: '#6b4a30', kind: 'felt' }, cut: { label: 'Split wood', color: '#d9b98a', kind: 'plastic' }, trim: { label: 'Cord', color: '#8a7a55', kind: 'straw' } },
  grip: 'handle',
  thick: 0.01,
  build({ m, sk, worn }) {
    const { h: H, top: T } = FAGGOT;
    // one log in the middle and six round it, each a little longer or shorter and turned its own way; a worn bundle is two short
    const logs: [number, number, number, number][] = [[0, 0, 0.052, 0]];
    for (let i = 0; i < 6; i++) logs.push([0.1 * Math.cos((i / 6) * TAU + 0.3), 0.1 * Math.sin((i / 6) * TAU + 0.3), 0.038 + 0.005 * ((i * 7) % 3), ((i * 5) % 4) * 0.028]);
    for (const [i, [x, z, r, short]] of logs.entries()) {
      if (worn >= 2 && (i === 2 || (worn >= 3 && i === 5))) continue;
      const len = H - short - (i % 2) * 0.014, at = xf([x, -T - H + len / 2, z], [(i % 2 ? 0.035 : -0.03) * (i ? 1 : 0), -Math.atan2(z, x) + (i % 3 - 1) * 0.5, (i % 3 - 1) * 0.035]);
      cyl(m('main'), at, r, r * 1.04, len, sk, 6);
      // the split faces: a pale end at the top and the foot, and a pale flat down the side that was the heart of the tree
      for (const s of [-1, 1]) cyl(m('cut'), at.clone().multiply(xf([0, s * (len / 2 + 0.001), 0])), r * 0.9, r * 0.9, 0.004, sk, 6);
      if (i) box(m('cut'), at.clone().multiply(xf([r * 0.8, 0, 0])), [0.016, len - 0.012, r * 1.3], sk);
    }
    for (const y of [-T - 0.1, -T - H + 0.11]) sweep(m('trim'), Array.from({ length: 12 }, (_, i) => new Vector3(0.15 * Math.cos((i / 12) * TAU), y, 0.15 * Math.sin((i / 12) * TAU))), 0.0055, sk, { cols: 5, closed: true });
    // the loop to lift it by, from the upper cord at either side
    sweep(m('trim'), [new Vector3(0.15, -T - 0.1, 0), new Vector3(0.1, -T - 0.03, 0), ...loop(0.045, T, 6), new Vector3(-0.1, -T - 0.03, 0), new Vector3(-0.15, -T - 0.1, 0)], 0.0045, sk, { cols: 5 });
  },
  spots: () => ({ foot: [0, -FAGGOT.top - FAGGOT.h, 0], up: [0, 1, 0], middle: [0, -FAGGOT.top - FAGGOT.h / 2, 0] }),
});

/** The crate of `Carry`, for a body of size 1: between the two palms, as high, and as deep from the belly out. */
export const CRATE = { w: 0.262, h: 0.24, d: 0.36 };

reg({
  id: 'crate',
  label: 'Crate',
  about: 'A nailed crate of rough boards with a batten up each corner, carried against the belly with a palm flat on each end: 26 cm between the palms, 24 high and 36 deep for a body of the usual size, and made to the measure of the body that carries it (`body`). Its grip point is the middle of its top, the crate below it along -Y. Borne on the chest in `Carry` (ask for it with `prefer`).',
  kind: 'load',
  channels: { main: { label: 'Boards', color: '#a8824f', kind: 'plastic' }, trim: { label: 'Battens', color: '#7d5d38', kind: 'plastic' }, paint: { label: 'Stencil', color: '#3a3128', kind: 'felt' }, metal: { label: 'Nails', color: '#5a5d61', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, body: k, worn }) {
    const W = CRATE.w * k, H = CRATE.h * k, D = CRATE.d * k, T = 0.012 * k, n = 3, gap = 0.006 * k, bh = (H - (n - 1) * gap) / n;
    // three boards a face with a gap between them (a torn one has lost one from its front), a solid floor and lid
    for (let i = 0; i < n; i++) {
      const y = -H + bh / 2 + i * (bh + gap);
      for (const s of [-1, 1]) {
        box(m('main'), xf([s * (W / 2 - T / 2), y, 0]), [T, bh, D], sk);
        if (worn < 3 || s < 0 || i !== 1) box(m('main'), xf([0, y, s * (D / 2 - T / 2)]), [W - 2 * T, bh, T], sk);
      }
    }
    box(m('main'), xf([0, -H + T / 2, 0]), [W - 2 * T, T, D - 2 * T], sk);
    for (const z of [-1, 0, 1]) box(m('main'), xf([0, -T / 2, z * (D / 3)]), [W, T, D / 3 - gap], sk);
    // a batten up each corner of the front and the back, one across the lid at each end, and the nails that hold them
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      box(m('trim'), xf([sx * (W / 2 - 0.02 * k), -H / 2, sz * (D / 2 + T / 2)]), [0.04 * k, H, T], sk);
      for (let i = 0; i < n; i++) cyl(m('metal'), xf([sx * (W / 2 - 0.02 * k), -H + bh / 2 + i * (bh + gap), sz * (D / 2 + T)], [90 * DEG, 0, 0]), 0.0045 * k, 0.0045 * k, 0.004, sk, 6);
    }
    for (const sz of [-1, 1]) box(m('trim'), xf([0, T / 2, sz * (D / 2 - 0.03 * k)]), [W, T, 0.045 * k], sk);
    // what is stencilled on its front: a bar, and an arrow for the way up (worn off an old one)
    if (worn < 2) box(m('paint'), xf([0, -H + bh * 1.5 + gap, D / 2 + 0.001]), [W * 0.34, bh * 0.3, 0.002], sk);
    box(m('paint'), xf([0, -H + bh * 2.5 + 2 * gap, D / 2 + 0.001]), [0.012 * k, bh * 0.6, 0.002], sk);
    for (const s of [-1, 1]) box(m('paint'), xf([s * 0.012 * k, -H + bh * 2.5 + 2 * gap + bh * 0.2, D / 2 + 0.001], [0, 0, s * 0.7]), [0.01 * k, bh * 0.3, 0.002], sk);
  },
  spots: ({ body: k }) => ({ foot: [0, -CRATE.h * k, 0], up: [0, 1, 0], middle: [0, (-CRATE.h * k) / 2, 0] }),
});

reg({
  id: 'timber',
  label: 'Timber',
  about: 'A length of squared timber, 1.9 m of it, carried on a shoulder: the fist round it in front of the collarbone, where the slung `sack` has its neck, and the timber back over the top of the shoulder along +Y, a little more of it behind than before. Where it lies goes with the size of the body it is made for (`body`). `CarryShoulder`.',
  kind: 'load',
  channels: { main: { label: 'Timber', color: '#c9a56c', kind: 'plastic' }, cut: { label: 'End grain', color: '#e3cfa2', kind: 'plastic' }, paint: { label: 'Marks', color: '#b8402e', kind: 'felt' } },
  grip: 'handle',
  build({ m, sk, hand, body: k, worn }) {
    const { D, G, crest } = sackLines(k), W = 0.05 * hand, T = 0.036 * hand, LEN = 1.9, BACK = 1.02;
    // from the fist back over the top of the shoulder, lying on it; its broad face level
    const y = D(crest[0], crest[1] + T / 2 + 0.004, crest[2]).normalize(), x = y.clone().cross(new Vector3(0, 1, 0).transformDirection(G)).normalize(), z = x.clone().cross(y);
    const at = new Matrix4().makeBasis(x, y, z), put = (p: [number, number, number]) => at.clone().multiply(xf(p));
    const mid = BACK - LEN / 2;
    box(m('main'), put([0, mid, 0]), [W, LEN, T], sk);
    for (const s of [-1, 1]) box(m('cut'), put([0, mid + s * (LEN / 2 + 0.0005), 0]), [W * 0.92, 0.003, T * 0.9], sk);
    // the yard's mark near each end, a split up from the back end of one that is worn, and a notch out of a torn one
    for (const s of [-1, 1]) box(m('paint'), put([0, mid + s * (LEN / 2 - 0.09), 0]), [W + 0.002, 0.03, T + 0.002], sk);
    if (worn >= 2) box(m('cut'), put([W * 0.12, BACK - 0.11, 0], ), [0.004, 0.22, T + 0.002], sk);
    if (worn >= 3) box(m('cut'), put([W / 2 - 0.006, mid + 0.3, 0]), [0.014, 0.07, T + 0.003], sk);
  },
});

reg({
  id: 'ladder',
  label: 'Ladder',
  about: 'A wooden ladder of nine rungs, 2.6 m long, carried on a shoulder: one rail lies on the shoulder with the fist round it in front of the collarbone, as the `timber` does, and the other is out beyond the shoulder at the same height; rather more of it behind than before. Where it lies goes with the size of the body it is made for (`body`). `CarryShoulder`.',
  kind: 'load',
  channels: { main: { label: 'Rails', color: '#c2a06a', kind: 'plastic' }, rung: { label: 'Rungs', color: '#a8824e', kind: 'plastic' }, paint: { label: 'Marks', color: '#b8402e', kind: 'felt' } },
  grip: 'handle',
  build({ m, sk, hand, body: k, worn }) {
    const { D, G, crest } = sackLines(k), W = 0.026 * hand, T = 0.05 * hand, LEN = 2.6, BACK = 1.4, OUT = 0.36;
    // the frame the timber has: along the rail from the fist back over the shoulder, and level across to the other rail
    const y = D(crest[0], crest[1] + T / 2 + 0.004, crest[2]).normalize(), x = y.clone().cross(new Vector3(0, 1, 0).transformDirection(G)).normalize(), z = x.clone().cross(y);
    const at = new Matrix4().makeBasis(x, y, z), put = (p: [number, number, number], r?: [number, number, number]) => at.clone().multiply(xf(p, r));
    const mid = BACK - LEN / 2;
    for (const o of [0, -OUT]) {
      box(m('main'), put([o, mid, 0]), [W, LEN, T], sk);
      box(m('paint'), put([o, mid - LEN / 2 + 0.05, 0]), [W + 0.002, 0.1, T + 0.002], sk);
    }
    // nine rungs, 28 cm apart; a worn ladder has one mended with a batten, a torn one has lost one
    for (let i = 0; i < 9; i++) {
      const at = mid + (i - 4) * 0.28;
      if (worn >= 3 && i === 6) continue;
      if (worn >= 2 && i === 2) box(m('rung'), put([-OUT / 2, at, 0.006]), [OUT, 0.03, 0.012], sk);
      else cyl(m('rung'), put([-OUT / 2, at, 0], [0, 0, 90 * DEG]), 0.013, 0.013, OUT + W, sk, 6);
    }
  },
});

reg({
  id: 'bindle',
  label: 'Bundle on a stick',
  about: 'All somebody owns, tied up in a cloth and carried on a stick over the shoulder: the fist round the stick in front of the collarbone, the stick back over the top of the shoulder along +Y and the bundle hanging from its end behind (a patch on the cloth when worn, the stick cracked when old). Where it lies goes with the size of the body it is made for (`body`). `CarryShoulder`.',
  kind: 'load',
  ...filed('ancient medieval-modern wasteland'),
  channels: { handle: { label: 'Stick', color: '#8a6b47', kind: 'plastic' }, main: { label: 'Cloth', color: '#b2452f', kind: 'cloth' }, spot: { label: 'Spots & patch', color: '#ece4d0', kind: 'cloth' } },
  grip: 'handle',
  build({ m, sk, hand, body: k, worn }) {
    const { D, G, crest } = sackLines(k), R = 0.011 * hand, LEN = 1.05, BACK = 0.74;
    const y = D(crest[0], crest[1] + R + 0.004, crest[2]).normalize(), x = y.clone().cross(new Vector3(0, 1, 0).transformDirection(G)).normalize(), z = x.clone().cross(y);
    const at = new Matrix4().makeBasis(x, y, z), put = (p: [number, number, number], s?: [number, number, number]) => at.clone().multiply(xf(p, [0, 0, 0], s));
    cyl(m('handle'), put([0, BACK - LEN / 2, 0]), R, R * 0.85, LEN, sk, 7);
    if (worn >= 3) box(m('handle'), put([0, BACK - 0.5, R]), [0.004, 0.12, 0.004], sk);
    // the bundle: a full round of cloth under the end of the stick, its four corners knotted over it
    const B: [number, number, number] = [0, BACK - 0.09, -0.13];
    ball(m('main'), put(B, [0.13, 0.125, 0.115]), sk, { rows: 8, cols: 12, warp: (q) => void (q.z > 0.3 && ((q.x *= 1 - 0.5 * (q.z - 0.3)), (q.y *= 1 - 0.5 * (q.z - 0.3)))) });
    ball(m('main'), put([0, BACK - 0.09, 0.012], [0.03, 0.035, 0.028]), sk, { rows: 5, cols: 8 });
    for (const [dx, dy] of [[1, 0.6], [-1, 0.6], [0.7, -1], [-0.7, -1]]) sweep(m('main'), [[0, 0, 0.02], [0.03 * dx, 0.03 * dy, 0.05], [0.06 * dx, 0.06 * dy, 0.03]].map(([px, py, pz]) => new Vector3(px, BACK - 0.09 + py, pz).applyMatrix4(at)), (f) => 0.012 * (1 - 0.6 * f), sk, { cols: 5, caps: true });
    for (const [a, h] of [[0.4, -0.02], [1.9, 0.03], [3.2, -0.04], [4.6, 0.02], [5.6, -0.05]]) ball(m('spot'), put([B[0] + 0.118 * Math.cos(a), B[1] + 0.112 * Math.sin(a), B[2] + h], [0.02, 0.02, 0.02]), sk, { rows: 4, cols: 6 });
    if (worn >= 2) box(m('spot'), put([0.1, B[1] - 0.05, B[2] - 0.03], [1, 1, 1]), [0.05, 0.05, 0.06], sk);
  },
});

reg({
  id: 'carrypole',
  label: 'Carrying pole',
  about: 'A bowed pole over one shoulder with a pail of water roped under each end, its top on the shoulder and as much of it before as behind: the fist round it in front of the collarbone, as the `timber` has it, and the pails hanging plumb at knee height, one ahead and one behind. The water is a mesh of its own (`carrypole_water`): hide it for empty pails. Where it lies goes with the size of the body it is made for (`body`). `CarryShoulder`.',
  kind: 'load',
  ...filed('prehistoric ancient medieval-machine wasteland'),
  channels: { handle: { label: 'Pole', color: '#a8824e', kind: 'plastic' }, main: { label: 'Staves', color: '#9a6f3f', kind: 'plastic' }, trim: { label: 'Hoops', color: '#4a4f55', kind: 'metal' }, rope: { label: 'Ropes', color: '#cdb98a', kind: 'straw' }, water: { label: 'Water', color: '#6f9fb8', kind: 'glass', opacity: 0.75 } },
  grip: 'handle',
  build({ m, sk, hand, body: k, worn }) {
    const { D, G, crest } = sackLines(k), R = 0.016 * hand, LEN = 1.36, S = 0.8, E = 0.03, TILT = -12 * DEG;
    // a bow with its top on the shoulder: the front of it comes down through the fist, the back goes down behind as far
    const c = D(crest[0], crest[1] + R + 0.004, crest[2]), far = c.length(), y = c.clone().normalize(), lean = new Vector3(0, 1, 0).transformDirection(G), x = y.clone().cross(lean).normalize();
    // (plumb as the one who carries it stands: the fist of `CarryShoulder` is tipped back from the frame the sack is drawn in)
    const up = lean.clone().applyAxisAngle(x, TILT), back = y.clone().addScaledVector(up, -y.dot(up)).normalize(), fall = (y.dot(up) * far) / (Math.hypot(far, E) - E), run = Math.sqrt(1 - fall * fall);
    const line = Array.from({ length: 17 }, (_, i) => { const s = (i / 8 - 1) * (LEN / 2); return c.clone().addScaledVector(back, s * run).addScaledVector(up, -fall * (Math.hypot(s, E) - E)); });
    sweep(m('handle'), line, (f) => R * (1 - 0.3 * Math.abs(2 * f - 1)), sk, { cols: 8, caps: true });
    if (worn >= 3) sweep(m('rope'), [line[11], line[12]], R + 0.004, sk, { cols: 8 });
    // a pail plumb under each end: a notch and a turn of rope on the pole, three cords down to the rim
    const side = up.clone().cross(x).normalize(), H = PAIL.h * S, RIM = PAIL.r1 * S, DROP = 0.42;
    for (const e of [0, 16]) {
      const top = line[e === 0 ? 1 : 15].clone(), foot = top.clone().addScaledVector(up, -(DROP + H));
      box(m('rope'), new Matrix4().makeBasis(x, up, side).setPosition(top), [2 * R + 0.004, 2 * R + 0.004, 0.018], sk);
      pail(m, sk, new Matrix4().makeBasis(x, up, side).setPosition(foot), e ? worn : 0, S);
      const knot = top.clone().addScaledVector(up, -0.16);
      sweep(m('rope'), [top, knot], 0.006, sk, { cols: 5 });
      ball(m('rope'), xf(knot.toArray(), [0, 0, 0], [0.012, 0.012, 0.012]), sk, { rows: 4, cols: 6 });
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + 0.5, rim = foot.clone().addScaledVector(up, H - 0.012).addScaledVector(x, RIM * Math.cos(a)).addScaledVector(side, RIM * Math.sin(a));
        sweep(m('rope'), [knot, rim], 0.004, sk, { cols: 4 });
      }
    }
  },
});

const COIL = { r: 0.165, drop: 0.35 };

/** The wheelbarrow: how far apart its handles are, and how high the fists have them when its wheel is on the ground and its legs are off it. */
export const BARROW = { apart: 0.56, grip: 0.62, slope: 19.7 * DEG };

reg({
  id: 'wheelbarrow',
  label: 'Wheelbarrow',
  about: 'A wheelbarrow, lifted by its handles and wheeled: this fist on the right handle with the thumb forward, the other handle 56 cm to the left (the grip\'s +X); the shafts run on from the fists (+Y) down to one wheel 1.27 m ahead, with a tub of earth on them and two legs under it that clear the ground while it is carried. With the fists 0.62 m up and the shafts sloping 19.7° down, the wheel is on the ground. `Barrow` (preferred).',
  kind: 'load',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Tub', color: '#4f7a4a', kind: 'metal' }, frame: { label: 'Shafts & legs', color: '#9a7646', kind: 'plastic' }, wheel: { label: 'Tyre', color: '#2a2a2c', kind: 'rubber' }, metal: { label: 'Rim & fittings', color: '#8d9399', kind: 'metal' }, load: { label: 'Load', color: '#5a4332', kind: 'felt' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    // drawn along the shafts: [to the left, square up from the shafts, along them] is the grip's [x, -z, y]
    const F = (x: number, n: number, s: number) => new Vector3(x, s, -n), A = BARROW.apart, cx = A / 2, AX = 1.275;
    for (const x of [0, A]) {
      const k = x ? -1 : 1;
      sweep(m('frame'), [F(x, 0, -0.1), F(x, 0, 0.32), F(cx - k * 0.075, 0, AX + 0.02)], 0.017, sk, { cols: 6, caps: true });
      sweep(m('wheel'), [F(x, 0, -0.105), F(x, 0, 0.06)], 0.02, sk, { cols: 6, caps: true });
      // a leg under the tub, straight down as the barrow is carried, braced back to the shaft
      const sx = x + k * 0.07;
      sweep(m('frame'), [F(sx, -0.01, 0.52), F(sx, -0.32, 0.63)], 0.014, sk, { cols: 5, caps: true });
      sweep(m('frame'), [F(sx, -0.24, 0.6), F(sx + k * 0.02, -0.01, 0.82)], 0.01, sk, { cols: 5, caps: true });
    }
    sweep(m('frame'), [F(0.07, -0.31, 0.63), F(A - 0.07, -0.31, 0.63)], 0.011, sk, { cols: 5, caps: true });
    // the wheel: a tyre on a rim, an axle through the ends of the shafts
    const across = (s: number) => xf([cx, s, 0], [0, 0, 90 * DEG]);
    cyl(m('wheel'), across(AX), 0.19, 0.19, 0.055, sk, 18);
    cyl(m('metal'), across(AX), 0.125, 0.125, 0.062, sk, 14);
    cyl(m('metal'), across(AX), 0.022, 0.022, 0.2, sk, 8);
    // the tub: a floor on the shafts, sides that lean out, a front that leans forward (dented in when it is old)
    box(m('main'), xf([cx, 0.76, -0.035]), [0.4, 0.56, 0.02], sk);
    for (const k of [1, -1]) box(m('main'), xf([cx + k * 0.245, 0.76, -0.14], [0, k * 20 * DEG, 0]), [0.018, 0.6, 0.24], sk);
    box(m('main'), xf([cx, 1.1, -0.15], [-28 * DEG, 0, 0]), [0.5, 0.018, 0.27], sk);
    box(m('main'), xf([cx, 0.47, -0.13], [12 * DEG, 0, 0]), [0.5, 0.018, 0.2], sk);
    for (const k of [1, -1]) cyl(m('metal'), xf([cx + k * 0.292, 0.76, -0.255]), 0.011, 0.011, 0.62, sk, 6);
    if (worn < 3) ball(m('load'), xf([cx, 0.78, -0.2], [0, 0, 0], [0.21, 0.27, worn >= 2 ? 0.07 : 0.11]), sk, { rows: 6, cols: 10 });
  },
  spots: () => ({ second: [BARROW.apart, 0, 0] }),
});

/** The bicycle, in metres from the ground under the rider's hips: the middle of its bar, how far apart the fists are on it, the bracket the cranks go round and how long they are. */
export const BIKE = { bar: [0, 1.02, 0.5] as [number, number, number], apart: 0.42, bracket: [0, 0.27, 0.1] as [number, number, number], crank: 0.17 };

reg({
  id: 'bicycle',
  label: 'Bicycle',
  about: 'A bicycle, sat on and ridden: this fist on the right grip of its bar with the knuckles forward (+Z) and the other grip 42 cm to the left (+Y); the ground is 1.02 m under the bar (+X). A diamond frame, two spoked wheels 68 cm across, a saddle 0.95 m up, a chainwheel at the bracket; its cranks are not drawn, the feet go round where they would be. `Cycle` (preferred).',
  kind: 'load',
  ...filed('modern wasteland'),
  channels: { main: { label: 'Frame', color: '#b8322c', kind: 'metal' }, wheel: { label: 'Tyres', color: '#26262a', kind: 'rubber' }, metal: { label: 'Rims, spokes & bar', color: '#aeb4ba', kind: 'metal' }, trim: { label: 'Saddle & grips', color: '#3a2a22', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    // drawn in the rider's world, [to the left, up, forward] from the ground under the hips: the grip's [y, -x, z] from the right fist
    const [, BY, BZ] = BIKE.bar, HX = BIKE.apart / 2, R = 0.34;
    const W = (x: number, y: number, z: number) => new Vector3(BY - y, x + HX, z - BZ);
    const across = (x: number, y: number, z: number) => xf([BY - y, x + HX, z - BZ]);
    const tube = (ch: string, a: Vector3, b: Vector3, r = 0.016) => sweep(m(ch), [a, b], r, sk, { cols: 6, caps: true });
    const REAR = [0.34, -0.36], FRONT = [0.34, 0.76], [, PY, PZ] = BIKE.bracket;
    for (const [y, z] of [REAR, FRONT]) {
      const rim = (r: number) => Array.from({ length: 21 }, (_, i) => W(0, y + r * Math.sin((i / 20) * TAU), z + r * Math.cos((i / 20) * TAU)));
      sweep(m('wheel'), rim(R - 0.017), 0.017, sk, { cols: 6 });
      sweep(m('metal'), rim(R - 0.04), 0.008, sk, { cols: 5 });
      for (let i = 0; i < (worn >= 3 ? 7 : 10); i++) {
        const a = (i / 10) * TAU + 0.2;
        tube('metal', W(i % 2 ? 0.02 : -0.02, y, z), W(0, y + (R - 0.04) * Math.sin(a), z + (R - 0.04) * Math.cos(a)), 0.003);
      }
      cyl(m('metal'), across(0, y, z), 0.018, 0.018, 0.1, sk, 8);
    }
    // the frame: seat tube, top tube, down tube, head tube; stays to the back wheel and a fork to the front one
    const seat = W(0, 0.88, -0.07), head = W(0, 0.93, 0.44), neck = W(0, 0.76, 0.5), bb = W(0, PY, PZ);
    tube('main', bb, seat, 0.017); tube('main', W(0, 0.84, -0.06), W(0, 0.9, 0.45)); tube('main', neck, bb, 0.019); tube('main', head, neck, 0.021);
    for (const k of [1, -1]) {
      tube('main', bb, W(k * 0.05, REAR[0], REAR[1]), 0.011);
      tube('main', W(0, 0.84, -0.06), W(k * 0.05, REAR[0], REAR[1]), 0.009);
      sweep(m('main'), [neck, W(k * 0.05, 0.62, 0.56), W(k * 0.05, FRONT[0], FRONT[1])], 0.011, sk, { cols: 6, caps: true });
    }
    cyl(m('main'), across(0, PY, PZ), 0.026, 0.026, 0.075, sk, 8);
    cyl(m('metal'), across(-0.048, PY, PZ), 0.095, 0.095, 0.006, sk, 16);
    // the post and the saddle, the stem and the bar with a grip at each end
    tube('metal', seat, W(0, 0.93, -0.08), 0.012);
    ball(m('trim'), xf([BY - 0.935, HX, -0.03 - BZ], [0, 0, 0], [0.022, 0.07, 0.14]), sk, { rows: 5, cols: 8 });
    sweep(m('metal'), [head, W(0, 0.99, 0.43), W(0, BY, BZ)], 0.012, sk, { cols: 6, caps: true });
    cyl(m('metal'), across(0, BY, BZ), 0.011, 0.011, BIKE.apart - 0.1, sk, 8);
    for (const k of [1, -1]) cyl(m('trim'), across(k * HX, BY, BZ), 0.016, 0.016, 0.12, sk, 8);
  },
  spots: () => ({ second: [0, BIKE.apart, 0] }),
});

reg({
  id: 'ropecoil',
  label: 'Coil of rope',
  about: 'A coil of hemp rope, 36 cm across, hung from the fist by its top with a few turns whipped round it there and an end hanging: it hangs to +Z, its foot 35 cm from the fist, the coil in the plane of the fist and the arm. `CarryHung`.',
  kind: 'load',
  channels: { main: { label: 'Rope', color: '#c2a878', kind: 'straw' }, trim: { label: 'Whipping', color: '#8a6f45', kind: 'straw' } },
  grip: 'handle',
  thick: 0.035,
  hangs: true,
  build({ m, sk, hand, worn }) {
    const { r: R, drop: DROP } = COIL, at = hung(DROP), cy = DROP - R - 0.008;
    // six turns, each a little off the last: side by side through the fist, spread where they hang
    for (let i = 0; i < (worn >= 3 ? 4 : 6); i++) {
      const dx = ((i % 3) - 1) * 0.013 * hand, dr = (Math.floor(i / 3) - 0.5) * 0.026;
      const pts = Array.from({ length: 20 }, (_, j) => {
        const a = (j / 20) * TAU, low = 0.5 - 0.5 * Math.cos(a - Math.PI / 2);
        return new Vector3(dx * (1 + 1.2 * low) + 0.006 * Math.sin(3 * a + i), cy + (R + dr * low) * Math.sin(a) - 0.012 * low * (i % 2), (R + dr * low) * Math.cos(a)).applyMatrix4(at);
      });
      sweep(m('main'), pts, 0.011, sk, { cols: 5, closed: true });
    }
    // the whipping either side of the fist, and the end that hangs from it (frayed out on a worn one)
    for (const s of [-1, 1]) cyl(m('trim'), xf([0, s * 0.062, 0.012]), 0.022 * hand, 0.022 * hand, 0.03, sk, 8);
    sweep(m('main'), [new Vector3(0, DROP - 0.012, 0.075), new Vector3(0.022, DROP - 0.09, 0.085), new Vector3(0.026, DROP - 0.2, 0.08)].map((p) => p.applyMatrix4(at)), 0.0085, sk, { cols: 5, caps: true });
    if (worn >= 2) for (const s of [-1, 0, 1]) sweep(m('trim'), [new Vector3(0.026, DROP - 0.2, 0.08), new Vector3(0.026 + s * 0.012, DROP - 0.235, 0.08 + s * 0.008)].map((p) => p.applyMatrix4(at)), 0.003, sk, { cols: 4 });
    else cyl(m('trim'), xf([0.026, DROP - 0.2, 0.08]).premultiply(at), 0.0105, 0.0105, 0.022, sk, 6);
  },
  spots: () => ({ foot: [0, 0, COIL.drop], up: [0, 0, -1] }),
});

reg({
  id: 'cablecoil',
  label: 'Coil of cable',
  about: 'A coil of sheathed cable, 33 cm across, held by its top where two ties bind it, a plug on each of its ends: it hangs to +Z, its foot 35 cm from the fist. `CarryHung`.',
  kind: 'load',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Cable', color: '#26282c', kind: 'rubber' }, trim: { label: 'Ties & plugs', color: '#d9a52a', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.035,
  hangs: true,
  build({ m, sk, hand, worn }) {
    const { r: R, drop: DROP } = COIL, at = hung(DROP), cy = DROP - R - 0.008;
    for (let i = 0; i < (worn >= 3 ? 5 : 8); i++) {
      const dx = ((i % 4) - 1.5) * 0.0085 * hand, dr = (Math.floor(i / 4) - 0.5) * 0.02;
      const pts = Array.from({ length: 20 }, (_, j) => {
        const a = (j / 20) * TAU, low = 0.5 - 0.5 * Math.cos(a - Math.PI / 2);
        return new Vector3(dx * (1 + 0.8 * low) + 0.004 * Math.sin(3 * a + i), cy + (R + dr * low) * Math.sin(a) - 0.008 * low * (i % 2), (R + dr * low) * Math.cos(a)).applyMatrix4(at);
      });
      sweep(m('main'), pts, 0.007, sk, { cols: 5, closed: true });
    }
    for (const s of [-1, 1]) cyl(m('trim'), xf([0, s * 0.058, 0.01]), 0.021 * hand, 0.021 * hand, 0.014, sk, 8);
    // the two ends, each with its plug (one plug cut off a coil that is worn)
    for (const s of worn >= 2 ? [1] : [-1, 1]) {
      const end = [new Vector3(s * 0.012, DROP - 0.02, 0.07), new Vector3(s * 0.03, DROP - 0.1, 0.085), new Vector3(s * 0.034, DROP - 0.17, 0.08)].map((p) => p.applyMatrix4(at));
      sweep(m('main'), end, 0.007, sk, { cols: 5, caps: true });
      cyl(m('trim'), xf([s * 0.034, DROP - 0.19, 0.08]).premultiply(at), 0.011, 0.0125, 0.045, sk, 6);
    }
  },
  spots: () => ({ foot: [0, 0, COIL.drop], up: [0, 0, -1] }),
});

const NET = { drop: 0.56, r: 0.094 };

reg({
  id: 'castnet',
  label: 'Casting net',
  about: 'A round casting net gathered up and hung from the fist by its middle, the hand line in a few turns at the top: the folds swell towards the foot, where the lead weights of its rim hang together. It hangs to +Z, its foot 56 cm from the fist. A worn one has a rent in it, an old one has lost weights. `CarryHung`.',
  kind: 'load',
  ...filed('prehistoric ancient medieval-modern wasteland'),
  channels: { main: { label: 'Cords', color: '#b9a67c', kind: 'straw' }, shade: { label: 'Folds', color: '#6f6248', kind: 'cloth' }, trim: { label: 'Weights', color: '#6a6e72', kind: 'metal' } },
  grip: 'handle',
  thick: 0.03,
  hangs: true,
  build({ m, sk, hand, worn }) {
    const { drop: DROP, r: R } = NET, at = hung(DROP), LOBES = 5;
    // gathered: thin under the fist, widest a quarter of the way up from the foot, drawn in a little by the weights
    const rad = (v: number, a: number) => (0.015 * hand + (R - 0.015) * Math.pow(Math.sin(Math.PI * Math.pow(1 - v, 0.62) * 0.86), 1.3)) * (1 + 0.13 * Math.cos(LOBES * a + 2.2 * v) * (1 - v));
    const P = (v: number, a: number, out = 0) => new Vector3((rad(v, a) + out) * Math.cos(a), v * (DROP - 0.03), (rad(v, a) + out) * Math.sin(a)).applyMatrix4(at);
    const hint = new Vector3();
    sheet(m('shade'), 18, 30, (u, v, o) => { o.copy(P(v, u * TAU, v < 0.01 ? -rad(0, u * TAU) * 0.7 : 0)); hint.set(Math.cos(u * TAU), 0, Math.sin(u * TAU)).transformDirection(at); }, () => sk, () => hint, true);
    // the mesh: cords wound down both ways over the folds, a few gone where it is rent
    const N = 9;
    for (let i = 0; i < N; i++)
      for (const s of [1, -1]) {
        if (worn >= 2 && s > 0 && (i === 3 || i === 4)) continue;
        sweep(m('main'), Array.from({ length: 15 }, (_, j) => P(1 - (j / 14) * 0.97, (i / N) * TAU + s * (j / 14) * 2.4, 0.003)), 0.0038, sk, { cols: 5, caps: true });
      }
    // the rim rope and its weights, bunched at the foot
    sweep(m('main'), Array.from({ length: 20 }, (_, j) => P(0.035 + 0.02 * Math.sin(j * 1.9), (j / 20) * TAU, 0.004)), 0.005, sk, { cols: 5, closed: true });
    for (let i = 0; i < 10; i++) {
      if (worn >= 3 && i % 3 === 1) continue;
      const a = (i / 10) * TAU + 0.2;
      ball(m('trim'), new Matrix4().makeScale(0.011, 0.015, 0.011).setPosition(P(0.012 + 0.012 * (i % 2), a, 0.006)), sk, { rows: 5, cols: 7 });
    }
    // the hand line: three turns under the fist and an end
    for (let i = 0; i < 3; i++) sweep(m('main'), Array.from({ length: 12 }, (_, j) => new Vector3(0.024 * hand * Math.cos((j / 12) * TAU), DROP - 0.045 - 0.011 * i, 0.024 * hand * Math.sin((j / 12) * TAU)).applyMatrix4(at)), 0.005, sk, { cols: 5, closed: true });
    sweep(m('main'), [new Vector3(0.022, DROP - 0.07, 0.01), new Vector3(0.05, DROP - 0.13, 0.02), new Vector3(0.058, DROP - 0.21, 0.012)].map((p) => p.applyMatrix4(at)), 0.005, sk, { cols: 5, caps: true });
  },
  spots: () => ({ foot: [0, 0, NET.drop], up: [0, 0, -1] }),
});

reg({
  id: 'brick',
  label: 'Brick',
  about: 'A fired clay brick, 21 cm long, lying along the open hand with a smear of old mortar on its upper face (broken short when it is worn). `Give`, `Take`, `Throw`.',
  kind: 'load',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Clay', color: '#a5523a', kind: 'plastic' }, trim: { label: 'Mortar', color: '#b9b3a6', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, worn }) {
    // long way along the fingers, flat on the palm
    const lie = new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)).setPosition(0.02, 0, 0.03);
    const L = worn >= 2 ? 0.17 : 0.21;
    box(m('main'), lie.clone().multiply(xf([0, (L - 0.21) / 2, 0])), [0.1, L, 0.065], sk);
    box(m('trim'), lie.clone().multiply(xf([0.01, -0.02, 0.033], [0, 0, 0.2])), [0.06, 0.1, 0.003], sk);
    box(m('trim'), lie.clone().multiply(xf([-0.0505, -0.01, 0])), [0.003, 0.12, 0.04], sk);
  },
});

reg({
  id: 'kindling',
  label: 'Faggot of sticks',
  about: 'A faggot of brushwood to light a fire with: thirty thin sticks half a metre long stood on end, bound with two green withies, a few twigs standing out of the top (fewer sticks on a worn one). In the frame the firewood has: it hangs from a fist by its loop, stands on its foot, and is carried in both arms against the belly (`CarryArms`).',
  kind: 'load',
  channels: { main: { label: 'Sticks', color: '#7a5a3a', kind: 'felt' }, cut: { label: 'Cut ends', color: '#d9b98a', kind: 'plastic' }, trim: { label: 'Withies', color: '#5c6b3a', kind: 'straw' } },
  grip: 'handle',
  thick: 0.01,
  build({ m, sk, worn }) {
    const { h: H, top: T } = FAGGOT;
    // one stick in the middle and three rings round it, each its own length, thickness and lean
    let i = 0;
    for (const [ring, count] of [[0, 1], [0.042, 6], [0.084, 10], [0.124, 13]]) for (let k = 0; k < count; k++, i++) {
      if (worn >= 2 && i % (worn >= 3 ? 4 : 7) === 3) continue;
      const a = (k / count) * TAU + ring * 21, r = 0.0125 + 0.004 * ((i * 7) % 3), len = H - ((i * 5) % 4) * 0.03;
      const at = xf([ring * Math.cos(a), -T - H + len / 2, ring * Math.sin(a)], [((i % 3) - 1) * 0.035, a, (((i * 3) % 5) - 2) * 0.018]);
      cyl(m('main'), at, r * 0.75, r, len, sk, 5);
      for (const s of [-1, 1]) cyl(m('cut'), at.clone().multiply(xf([0, s * (len / 2 + 0.001), 0])), r * (s > 0 ? 0.66 : 0.88), r * (s > 0 ? 0.66 : 0.88), 0.003, sk, 5);
      // a twig forks off every fifth stick near its top
      if (i % 5 === 1) sweep(m('main'), [new Vector3(r * 0.5, len / 2 - 0.12, 0).applyMatrix4(at), new Vector3(0.035, len / 2 - 0.03, 0.01).applyMatrix4(at), new Vector3(0.05, len / 2 + 0.05, 0.02).applyMatrix4(at)], 0.0042, sk, { cols: 4, caps: true });
    }
    for (const y of [-T - 0.11, -T - H + 0.12]) sweep(m('trim'), Array.from({ length: 12 }, (_, j) => new Vector3(0.146 * Math.cos((j / 12) * TAU), y, 0.146 * Math.sin((j / 12) * TAU))), 0.006, sk, { cols: 5, closed: true });
    sweep(m('trim'), [new Vector3(0.146, -T - 0.11, 0), new Vector3(0.1, -T - 0.03, 0), ...loop(0.045, T, 6), new Vector3(-0.1, -T - 0.03, 0), new Vector3(-0.146, -T - 0.11, 0)], 0.0045, sk, { cols: 5 });
  },
  spots: () => ({ foot: [0, -FAGGOT.top - FAGGOT.h, 0], up: [0, 1, 0], middle: [0, -FAGGOT.top - FAGGOT.h / 2, 0] }),
});
