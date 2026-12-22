import { Vector3 } from 'three';
import { clamp, DEG, hyp } from '../core/math';
import { sweep } from '../core/builder';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { cut, EDGE, reg, ring, rod } from './base';
import { filed } from '../parts/worlds';

// Food, and what it is eaten from.

reg({
  id: 'loaf',
  label: 'Loaf of bread',
  about: 'A small round loaf with a cross cut in its crust, 11 cm across: it lies on the open fingers, or is held at its edge and bitten. `Eat`, `Give`.',
  kind: 'food',
  channels: { main: { label: 'Crust', color: '#b07a3c', kind: 'plastic' }, cut: { label: 'Cuts & crumb', color: '#e6cf9a', kind: 'felt' } },
  grip: 'item',
  wide: true,
  build({ m, sk, worn }) {
    // (its flat underside to the palm: thin along the grip's X, as everything that lies on a hand)
    const at = xf([0.014, 0, 0.035], [0, 0, -90 * DEG], 0.7);
    const bitten = (q: Vector3) => void (worn >= 2 && q.z > 0.045 && q.x > 0 && (q.z = 0.045 + (q.z - 0.045) * 0.2));
    lathe(m('main'), [[0, -0.012], [0.062, -0.012], [0.08, 0.004], [0.076, 0.03], [0.05, 0.052], [0, 0.06]], at, sk, { cols: 14, warp: bitten });
    for (const a of [0, 90]) box(m('cut'), at.clone().multiply(xf([0, 0.054, 0], [0, a * DEG, 0])), [0.085, 0.012, 0.012], sk);
    if (worn >= 2) ball(m('cut'), at.clone().multiply(xf([0.03, 0.02, 0.046], [0, 0, 0], [0.04, 0.026, 0.008])), sk, { rows: 4, cols: 8 });
  },
});

reg({
  id: 'apple',
  label: 'Apple',
  about: 'An apple with its stalk and a leaf, held round in the fingers. `Eat`, `Throw`, `Catch`, `Give`, three of them in `Juggle`.',
  kind: 'food',
  channels: { main: { label: 'Skin', color: '#b8402e', kind: 'plastic' }, trim: { label: 'Stalk', color: '#4a3524', kind: 'plastic' }, leaf: { label: 'Leaf & bite', color: '#7d9a45', kind: 'felt' } },
  grip: 'item',
  spots: () => ({ middle: [0.012, 0, 0.03], side: [0.051, 0, 0.03] }),
  build({ m, sk, worn }) {
    const at = xf([0.012, 0, 0.03], [0, 0, -90 * DEG]);
    lathe(m('main'), [[0, -0.03], [0.012, -0.034], [0.03, -0.026], [0.039, -0.004], [0.037, 0.016], [0.024, 0.031], [0.008, 0.031], [0, 0.024]], at, sk, { cols: 12 });
    cyl(m('trim'), at.clone().multiply(xf([0.002, 0.036, 0], [0, 0, -14 * DEG])), 0.0022, 0.0028, 0.022, sk, 5);
    ball(m('leaf'), at.clone().multiply(xf([0.016, 0.042, 0], [0, 0, -30 * DEG], [0.014, 0.003, 0.008])), sk, { rows: 3, cols: 6 });
    // a bite out of it, once it is not new
    if (worn >= 2) ball(m('leaf'), at.clone().multiply(xf([0, 0.004, 0.033], [0, 0, 0], [0.017, 0.016, 0.008])), sk, { rows: 4, cols: 8 });
  },
});

/** The bowl: how far its rim is over the palm it stands on, and how wide it is there. */
/** The mortar: how far across, how high its rim and the floor of its hollow are above its foot; and how far the pestle's end is below the fist. */
export const MORTAR = { across: 0.11, rim: 0.08, floor: 0.03 };
export const PESTLE = 0.115;
export const BOWL = { rim: 0.062, across: 0.15, foot: [0, -0.012, 0.02] as [number, number, number] };

reg({
  id: 'bowl',
  label: 'Bowl',
  about: 'A turned wooden bowl, 15 cm across, held level from under on the open hand, as `Eat` has it at the chest: its foot on the fingers, its mouth to the grip\'s +Y. What is in it is a mesh of its own (`bowl_food`): hide it for an empty bowl. `Eat`.',
  kind: 'vessel',
  channels: { main: { label: 'Bowl', color: '#9a6f3f', kind: 'plastic' }, trim: { label: 'Rim', color: '#6e4a2a', kind: 'plastic' }, food: { label: 'Food', color: '#c9a45a', kind: 'felt' } },
  grip: 'item',
  wide: true,
  build({ m, sk, worn }) {
    // (its foot just under the grip point, its middle a little out along the fingers)
    const at = xf(BOWL.foot), R = BOWL.across / 2, H = BOWL.rim;
    lathe(m('main'), [[0, 0], [0.034, 0], [0.036, 0.006], [0.058, 0.024], [R, H], [R - 0.007, H], [0.05, 0.03], [0.03, 0.014], [0, 0.012]], at, sk, { cols: 14 });
    lathe(m('trim'), [[R - 0.008, H - 0.001], [R - 0.008, H + 0.003], [R + 0.002, H + 0.003], [R + 0.002, H - 0.006]], at, sk, { cols: 14, ...(worn >= 3 ? { arc: [0.5, 6.0] as [number, number] } : {}) });
    lathe(m('food'), [[0, H - 0.012], [0.03, H - 0.014], [R - 0.016, H - 0.02]], at, sk, { cols: 10 });
  },
  spots: () => ({ foot: BOWL.foot, up: [0, 1, 0] }),
});

reg({
  id: 'tankard',
  label: 'Tankard',
  about: 'A wooden tankard of staves with two hoops, held round, its mouth up: 13 cm tall. What is in it is a mesh of its own (`tankard_drink`). `Drink` (preferred).',
  kind: 'vessel',
  ...filed('medieval-steam wasteland'),
  channels: { main: { label: 'Staves', color: '#9a6f3f', kind: 'plastic' }, trim: { label: 'Hoops', color: '#4a4f55', kind: 'metal' }, drink: { label: 'Drink', color: '#e8dcc0', kind: 'felt' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const k = Math.min(1.1, Math.max(0.9, hand)), at = xf([0, 0, 0], [0, 0, 0], [k, 1, k]);
    // staves with a groove between each two, a little wider at the foot
    const stave = (q: Vector3, a: number) => void (Math.round((a / (2 * Math.PI)) * 20) % 2 && hyp(q.x, q.z) > 0.03 && ((q.x *= 0.955), (q.z *= 0.955)));
    lathe(m('main'), [[0, -0.05], [0.04, -0.05], [0.036, 0.078], [0.031, 0.078], [0.033, -0.04], [0, -0.04]], at, sk, { cols: 20, warp: stave });
    for (const y of [-0.03, 0.05]) sweep(m('trim'), ring(y, (0.0395 - 0.03 * (y + 0.05) + 0.001) * k, 12), 0.0036, sk, { closed: true, cols: 4 });
    // a head of froth, gone from one that has stood
    lathe(m('drink'), worn >= 2 ? [[0.0318, 0.05], [0, 0.05]] : [[0.0318, 0.066], [0.02, 0.076], [0, 0.079]], at, sk, { cols: 10 });
  },
  spots: () => ({ foot: [0, -0.05, 0], up: [0, 1, 0], mouth: [0, 0.079, 0] }),
});

reg({
  id: 'waterskin',
  label: 'Waterskin',
  about: 'A leather waterskin with a horn mouth and a stopper on a thong, held by its neck: its mouth 10 cm out past the thumb, its belly under the fist. `Swig` (preferred).',
  kind: 'vessel',
  ...filed('prehistoric ancient medieval-steam wasteland'),
  channels: { main: { label: 'Skin', color: '#7a5230', kind: 'leather' }, trim: { label: 'Seam & thong', color: '#3f2c20', kind: 'leather' }, mouth: { label: 'Mouth & stopper', color: '#d8cfae', kind: 'plastic' } },
  grip: 'handle',
  thick: [0.024, 0.036],
  build({ m, sk, hand, worn }) {
    const n = 0.0155 * Math.min(1.1, Math.max(0.9, hand)), flat = xf([0, 0, 0], [0, 0, 0], [0.62, 1, 1]);
    // the bag, slack when it is nearly empty: a pear under the fist, flatter across the palm
    const sag = worn >= 2 ? 0.86 : 1;
    lathe(m('main'), [[0, -0.235], [0.04, -0.228], [0.07 * sag, -0.19], [0.078 * sag, -0.14], [0.062, -0.09], [0.034, -0.055], [n * 1.25, -0.035], [n, 0], [n, 0.055]], flat, sk, { cols: 12 });
    // the seam round its edge, in the plane it is flat in
    sweep(m('trim'), [[-0.238, 0], [-0.2, 0.07 * sag], [-0.14, 0.081 * sag], [-0.09, 0.065], [-0.05, 0.036]].flatMap(([y, z]) => [new Vector3(0, y, z)]), 0.0035, sk, { cols: 4 });
    sweep(m('trim'), [[-0.238, 0], [-0.2, -0.07 * sag], [-0.14, -0.081 * sag], [-0.09, -0.065], [-0.05, -0.036]].map(([y, z]) => new Vector3(0, y, z)), 0.0035, sk, { cols: 4 });
    lathe(m('mouth'), [[n * 0.6, 0.05], [n + 0.002, 0.05], [n + 0.004, 0.058], [n + 0.001, 0.1], [n * 0.6, 0.1]], xf(), sk, { cols: 8 });
    // the stopper, out and hanging by its thong (lost with the worst of them)
    if (worn < 3) {
      sweep(m('trim'), [new Vector3(0, 0.056, -n - 0.003), new Vector3(0.004, 0.04, -n - 0.016), new Vector3(0.005, 0.02, -n - 0.018)], 0.0014, sk, { cols: 4 });
      lathe(m('mouth'), [[0, -0.012], [0.008, -0.012], [0.0105, 0.008], [0, 0.011]], xf([0.005, 0.008, -n - 0.018], [0.2, 0, 0.1]), sk, { cols: 6 });
    }
  },
});

reg({
  id: 'plate',
  label: 'Plate',
  about: 'A plate 21 cm across with a meal on it, held level from under on the open hand as the `bowl` is, its foot at the same place. The food is a mesh of its own (`plate_food`): hide it for a clean plate. `Eat` (preferred).',
  kind: 'vessel',
  channels: { main: { label: 'Plate', color: '#e2ddd0', kind: 'plastic' }, trim: { label: 'Rim line', color: '#2f4a6b', kind: 'plastic' }, food: { label: 'Food', color: '#b5703c', kind: 'felt' }, greens: { label: 'Greens', color: '#6e8f3c', kind: 'felt' } },
  grip: 'item',
  wide: true,
  build({ m, sk, worn }) {
    const at = xf(BOWL.foot), R = 0.105;
    lathe(m('main'), [[0, 0], [0.05, 0], [0.056, 0.004], [0.075, 0.008], [R, 0.018], [R, 0.022], [0.072, 0.013], [0.054, 0.009], [0, 0.009]], at, sk, { cols: 16, ...(worn >= 3 ? { arc: [0.45, 6.1] as [number, number] } : {}) });
    lathe(m('trim'), [[R - 0.014, 0.0185], [R - 0.008, 0.0205]], at, sk, { cols: 16, ...(worn >= 3 ? { arc: [0.45, 6.1] as [number, number] } : {}) });
    // a cut of something, and greens beside it
    ball(m('food'), at.clone().multiply(xf([-0.012, 0.018, 0.008], [0, 0.4, 0], [0.036, 0.012, 0.026])), sk, { rows: 4, cols: 8 });
    for (const [x, z] of [[0.03, -0.02], [0.038, 0.004], [0.022, 0.026]]) ball(m('greens'), at.clone().multiply(xf([x, 0.015, z], [0, x * 40, 0], [0.013, 0.007, 0.01])), sk, { rows: 3, cols: 6 });
  },
  spots: () => ({ foot: BOWL.foot, up: [0, 1, 0] }),
});

reg({
  id: 'goblet',
  label: 'Goblet',
  about: 'A metal goblet: a deep cup on a stem and a wide foot, held round its cup as the `cup` is, its mouth up at the same height. `Drink`, `OfferCup`.',
  kind: 'vessel',
  ...filed('ancient medieval-sail'),
  channels: { main: { label: 'Goblet', color: '#c9a44a', kind: 'metal' }, rim: { label: 'Bands', color: '#8f6f24', kind: 'metal' }, drink: { label: 'Drink', color: '#6b1f2a', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const k = clamp(hand, 0.88, 1.1), at = xf([0, 0, 0], [0, 0, 0], [k, 1, k]);
    lathe(m('main'), [[0, -0.12], [0.036, -0.12], [0.034, -0.112], [0.01, -0.1], [0.008, -0.06], [0.014, -0.052], [0.027, -0.04], [0.034, 0], [0.0365, 0.056], [0.034, 0.056], [0.031, -0.03], [0, -0.036]], at, sk, { cols: 12, warp: worn >= 3 ? (q, a) => void (q.x *= 1 - 0.12 * Math.max(0, Math.cos(a - 1)) * (q.y > 0 ? 1 : 0)) : undefined });
    sweep(m('rim'), ring(0.057, 0.0355 * k, 12), 0.0026, sk, { closed: true, cols: 5 });
    sweep(m('rim'), ring(-0.078, 0.011 * k, 8), 0.0045, sk, { closed: true, cols: 5 });
    lathe(m('drink'), [[0.0318, 0.034], [0, 0.034]], at, sk, { cols: 12 });
  },
  spots: () => ({ foot: [0, -0.12, 0], up: [0, 1, 0], mouth: [0, 0.057, 0] }),
});

reg({
  id: 'drinkinghorn',
  label: 'Drinking horn',
  about: 'A horn to drink from, held round below its mouth, the mouth up and the point curving away under the hand: a metal rim, a band and a cap on the tip. What is in it is a mesh of its own (`drinkinghorn_drink`). `Drink`.',
  kind: 'vessel',
  ...filed('prehistoric ancient medieval'),
  channels: { main: { label: 'Horn', color: '#cdbf9c', kind: 'plastic' }, trim: { label: 'Rim, band & tip', color: '#b8923f', kind: 'metal' }, drink: { label: 'Drink', color: '#c9973a', kind: 'felt' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const k = clamp(hand, 0.9, 1.1);
    // the horn: straight through the fist, then down and forward in a curve to its point
    const line = [[0, 0.079], [0, 0.02], [0, -0.04], [0.012, -0.1], [0.045, -0.155], [0.1, -0.195], [0.165, -0.21]].map(([z, y]) => new Vector3(0, y, z));
    sweep(m('main'), line, (f) => 0.036 * k * (1 - 0.86 * Math.pow(f, 1.3)), sk, { cols: 10 });
    sweep(m('trim'), ring(0.079, 0.0372 * k, 12), 0.0032, sk, { closed: true, cols: 4 });
    if (worn < 3) sweep(m('trim'), [new Vector3(0, -0.118, 0.02), new Vector3(0, -0.132, 0.03)], 0.0205 * k, sk, { cols: 10 });
    sweep(m('trim'), line.slice(5), (f) => 0.0105 * (1 - 0.7 * f), sk, { cols: 6, caps: true });
    if (worn < 2) lathe(m('drink'), [[0.0335 * k, 0.07], [0, 0.07]], xf([0, 0, 0]), sk, { cols: 10 });
  },
  spots: () => ({ foot: [0.0, -0.21, 0.08], up: [0, 1, 0], mouth: [0, 0.079, 0] }),
});

/** The jug of `PourJug`: its lip from the fist, out along the knuckles and up; and how far under the fist it stands. */
export const JUG = { ahead: 0.19, above: 0.085, foot: 0.12 };

reg({
  id: 'jug',
  label: 'Jug',
  about: 'An earthenware jug with a pinched lip, 20 cm tall, by the handle at its back: upright in the fist, its belly out along the knuckles (+Z), the lip 19 cm from the fist and 8.5 cm over it. What is in it is a mesh of its own (`jug_drink`). `PourJug`.',
  kind: 'vessel',
  channels: { main: { label: 'Glazed clay', color: '#a8623a', kind: 'plastic' }, trim: { label: 'Slip bands', color: '#e6d6b0', kind: 'plastic' }, drink: { label: 'What is in it', color: '#7fa6bf', kind: 'plastic' } },
  grip: 'handle',
  thick: [0.016, 0.023],
  build({ m, sk, hand, worn }) {
    const at = xf([0, -JUG.foot, 0.105]);
    // the lip pinched out to the front; a chip out of the rim of a torn one
    const lip = (q: Vector3, a: number) => {
      const up = clamp((q.y - 0.165) / 0.04, 0, 1);
      q.z += 0.032 * up * Math.pow(Math.max(0, Math.sin(a)), 8);
      if (worn >= 3 && q.y > 0.19 && Math.cos(a - 3.6) > 0.9) q.y -= 0.014;
    };
    lathe(m('main'), [[0, 0], [0.05, 0], [0.056, 0.012], [0.074, 0.05], [0.078, 0.085], [0.068, 0.125], [0.048, 0.158], [0.045, 0.178], [0.054, 0.205], [0.049, 0.205], [0.041, 0.178], [0.043, 0.16], [0, 0.15]], at, sk, { cols: 16, warp: lip });
    lathe(m('trim'), [[0.0769, 0.062], [0.0795, 0.085], [0.0745, 0.105]], at, sk, { cols: 16 });
    sweep(m('trim'), ring(0.203, 0.0525, 14).map((p) => (lip(p, Math.atan2(p.z, p.x)), p.applyMatrix4(at))), 0.0034, sk, { closed: true, cols: 4 });
    lathe(m('drink'), [[0.042, worn >= 2 ? 0.15 : 0.172], [0, worn >= 2 ? 0.15 : 0.172]], at, sk, { cols: 10 });
    // the handle: out of the neck, down through the fist, back into the belly
    sweep(m('main'), [[0.068, 0.058], [0.074, 0.02], [0.05, 0], [-0.04, 0], [-0.07, 0.012], [-0.078, 0.036]].map(([y, z]) => new Vector3(0, y, z)), (f) => [0.008, (0.0105 + 0.003 * Math.sin(f * Math.PI)) * hand], sk, { cols: 6, caps: true, up: new Vector3(1, 0, 0) });
  },
  // what it stands on, the way that is up, and its lip: where the water leaves it
  spots: () => ({ foot: [0, -JUG.foot, 0.105], up: [0, 1, 0], spout: [0, JUG.above, JUG.ahead] }),
});

reg({
  id: 'wineglass',
  label: 'Wine glass',
  about: 'A stemmed glass with wine in it, held round its bowl as the `cup` is, its mouth up at the same height, the stem and a round foot under the hand. What is in it is a mesh of its own (`wineglass_drink`). `Drink`, `OfferCup`.',
  kind: 'vessel',
  ...filed('sail-modern scifi'),
  channels: { main: { label: 'Glass', color: '#d6e6e6', kind: 'glass', opacity: 0.4 }, drink: { label: 'Wine', color: '#6b1f2a', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const k = clamp(hand, 0.88, 1.1), at = xf([0, 0, 0], [0, 0, 0], [k, 1, k]);
    // foot, stem, and a bowl that closes a little to its mouth (a chip out of the rim of a torn one)
    lathe(m('main'), [[0, -0.12], [0.034, -0.12], [0.03, -0.115], [0.005, -0.108], [0.0045, -0.05], [0.012, -0.04], [0.03, -0.02], [0.038, 0.01], [0.0345, 0.057], [0.033, 0.057], [0.036, 0.01], [0.028, -0.018], [0, -0.034]], at, sk, { cols: 12, warp: worn >= 3 ? (q, a) => void (q.y > 0.04 && Math.cos(a - 1) > 0.8 && (q.y -= 0.012)) : undefined });
    lathe(m('drink'), [[0, -0.03], [0.027, -0.016], [0.0345, 0.008], [0.035, worn >= 2 ? 0.012 : 0.024], [0, worn >= 2 ? 0.012 : 0.024]], at, sk, { cols: 12 });
  },
  spots: () => ({ foot: [0, -0.12, 0], up: [0, 1, 0], mouth: [0, 0.057, 0] }),
});

reg({
  id: 'tincan',
  label: 'Tin can',
  about: 'An opened tin held round as the `cup` is, its rim at the height of the cup\'s mouth: ribbed, a paper label round it, the lid cut and bent back (the label gone and a dent in it when old). Soup by a fire, water in a ruin. `Drink`.',
  kind: 'vessel',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Tin', color: '#aeb3b6', kind: 'metal' }, trim: { label: 'Label', color: '#b5462f' }, fill: { label: 'What is in it', color: '#7a4a26' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const k = clamp(hand, 0.88, 1.1), at = xf([0, 0, 0], [0, 0, 0], [k, 1, k]), R = 0.034;
    const dent = worn >= 2 ? (q: Vector3, a: number) => void (q.x *= 1 - 0.14 * Math.max(0, Math.cos(a - 0.6)) * (q.y > -0.03 && q.y < 0.03 ? 1 : 0.2)) : undefined;
    const prof: [number, number][] = [[0, -0.058], [R, -0.058], [R + 0.0012, -0.055], [R, -0.052]];
    for (const y of [-0.04, -0.03, 0.02, 0.03]) prof.push([R, y - 0.004], [R + 0.001, y], [R, y + 0.004]);
    prof.push([R, 0.042], [R + 0.0012, 0.045], [R, 0.048], [R - 0.002, 0.048], [R - 0.002, 0.036], [0, 0.036]);
    lathe(m('main'), prof, at, sk, { cols: 14, warp: dent });
    if (worn < 2) lathe(m('trim'), [[R + 0.0006, -0.024], [R + 0.0014, -0.023], [R + 0.0014, 0.013], [R + 0.0006, 0.014]], at, sk, { cols: 14 });
    lathe(m('fill'), [[R - 0.003, 0.0365], [0, 0.0375]], at, sk, { cols: 10 });
    // the lid, cut round and bent up on what is left of it
    cyl(m('main'), xf([0, 0.062, -(R - 0.004) * k], [-72 * DEG, 0, 0], [k, 1, 1]), R - 0.004, R - 0.004, 0.0012, sk, 12);
  },
});

reg({
  id: 'papercup',
  label: 'Paper cup',
  about: 'A paper cup of coffee with a lid and a card sleeve, held round as the `cup` is, the sip hole of its lid up at the height of the cup\'s mouth. `Drink`.',
  kind: 'vessel',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Cup', color: '#f1ede2' }, trim: { label: 'Sleeve', color: '#a8794a' }, lid: { label: 'Lid', color: '#2b2e33', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const k = clamp(hand, 0.88, 1.1), at = xf([0, 0, 0], [0, 0, 0], [k, 1, k]);
    // (a torn one has been squeezed in on one side)
    const crush = worn >= 3 ? (q: Vector3, a: number) => void (q.x *= 1 - 0.16 * Math.max(0, Math.cos(a - 0.6)) * (q.y > -0.02 ? 1 : 0.3)) : undefined;
    lathe(m('main'), [[0, -0.055], [0.027, -0.055], [0.0365, 0.046], [0, 0.046]], at, sk, { cols: 12, warp: crush });
    lathe(m('trim'), [[0.0308, -0.026], [0.0318, -0.026], [0.0358, 0.022], [0.0348, 0.022]], at, sk, { cols: 12, warp: crush });
    if (worn < 2) lathe(m('lid'), [[0.0385, 0.044], [0.0385, 0.05], [0.034, 0.054], [0.032, 0.058], [0, 0.056]], at, sk, { cols: 12 });
    else lathe(m('lid'), [[0.034, 0.04], [0, 0.04]], at, sk, { cols: 12 });
    if (worn < 2) box(m('main'), xf([0, 0.0575, 0.024 * k]), [0.012, 0.002, 0.006], sk);
  },
  spots: () => ({ foot: [0, -0.055, 0], up: [0, 1, 0], mouth: [0, 0.057, 0] }),
});

reg({
  id: 'hipflask',
  label: 'Hip flask',
  about: 'A flat metal flask curved to the hip, in the fist as the `bottle`\'s neck is: its screw cap off and hanging by a chain, its mouth 10 cm out past the thumb. `Swig`.',
  kind: 'vessel',
  ...filed('steam-modern wasteland'),
  channels: { main: { label: 'Flask', color: '#aab2b8', kind: 'metal' }, trim: { label: 'Band & cap', color: '#4a3020', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    // flat to the palm, as broad as the fist is high; a dent in one that has been dropped
    const flat = xf([0.006, 0, 0], [0, 0, 0], [0.3, 1, 1]), dent = worn >= 2 ? (q: Vector3, a: number) => void (q.y < -0.01 && q.y > -0.05 && Math.cos(a - 0.4) > 0.6 && ((q.x *= 0.86), (q.z *= 0.86))) : undefined;
    lathe(m('main'), [[0, -0.066], [0.036, -0.066], [0.043, -0.058], [0.044, 0.04], [0.036, 0.056], [0.014, 0.066], [0, 0.066]], flat, sk, { cols: 14, warp: dent });
    lathe(m('trim'), [[0.0445, -0.03], [0.0455, -0.03], [0.0455, 0.02], [0.0445, 0.02]], flat, sk, { cols: 14 });
    cyl(m('main'), xf([0.006, 0.082, 0]), 0.0085, 0.0085, 0.036, sk, 8);
    // the cap, hanging from its chain down the back
    sweep(m('main'), [new Vector3(0.006, 0.07, -0.012), new Vector3(0.008, 0.05, -0.04), new Vector3(0.008, 0.02, -0.05)], 0.0016, sk, { cols: 4 });
    cyl(m('trim'), xf([0.008, 0.01, -0.05]), 0.011, 0.011, 0.016, sk, 8);
  },
  spots: () => ({ foot: [0.006, -0.066, 0], up: [0, 1, 0], mouth: [0.006, 0.1, 0] }),
});

reg({
  id: 'ladle',
  label: 'Ladle',
  about: 'An iron ladle: a flat handle with a hook at its end in the fist, a deep round bowl where the `spoon` has its own, 23 cm from the fist, open toward the hand that holds it. `Stir`, `Eat`.',
  kind: 'tool',
  channels: { main: { label: 'Iron', color: '#4d5257', kind: 'metal' }, trim: { label: 'Rivet & hook', color: '#8f979c', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    rod(m('main'), sk, 0.008 * hand, -0.075, 0.2, { flat: 0.5 });
    sweep(m('trim'), [new Vector3(0, -0.075, 0), new Vector3(0, -0.092, 0.004), new Vector3(0, -0.094, 0.02), new Vector3(0, -0.08, 0.026)], 0.0038, sk, { cols: 5, caps: true });
    // the bowl: riveted to the end of the handle, standing off it to +Z (dented once it has seen work)
    lathe(m('main'), [[0, 0], [0.018, 0.003], [0.031, 0.014], [0.036, 0.034], [0.0335, 0.034], [0.029, 0.016], [0, 0.007]], xf([0, 0.248, 0.03], [Math.PI, 0, 0]), sk, { cols: 12, warp: worn >= 2 ? (q, a) => void (q.x *= 1 - 0.14 * Math.max(0, Math.cos(a - 2))) : undefined });
    cyl(m('trim'), xf([0, 0.205, 0.004], [90 * DEG, 0, 0]), 0.0045, 0.0045, 0.008, sk, 6);
  },
});

reg({
  id: 'drumstick',
  label: 'Meat on the bone',
  about: 'A roast leg of fowl by the knuckle of its bone: the meat out past the thumb, thickest 15 cm from the fist, where a mouth takes it (a bite out of it once it is not new, the bone bare at `torn`). `Eat` (preferred).',
  kind: 'food',
  channels: { main: { label: 'Roast skin', color: '#a8622e', kind: 'plastic' }, trim: { label: 'Bone', color: '#e9e0c6', kind: 'plastic' }, bite: { label: 'Meat', color: '#d9b48a', kind: 'felt' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    rod(m('trim'), sk, 0.0075 * hand, -0.05, worn >= 3 ? 0.2 : 0.09);
    for (const s of [-1, 1]) ball(m('trim'), xf([s * 0.007, -0.055, 0], [0, 0, 0], 0.0105), sk, { rows: 4, cols: 8 });
    if (worn >= 3) return void ball(m('main'), xf([0, 0.09, 0], [0, 0, 0], [0.016, 0.022, 0.014]), sk, { rows: 4, cols: 8 }), void ball(m('bite'), xf([0.004, 0.2, 0], [0, 0, 0], [0.011, 0.008, 0.011]), sk, { rows: 4, cols: 8 });
    sweep(m('main'), [0.07, 0.1, 0.15, 0.2, 0.235, 0.25].map((y) => new Vector3(0, y, 0.006 * Math.sin((y - 0.07) * 14))), (f) => 0.012 + 0.03 * Math.sin(Math.min(1, f * 1.35) * Math.PI * 0.62), sk, { cols: 9, caps: true });
    ball(m('bite'), xf(worn >= 2 ? [0.02, 0.2, 0.022] : [0, 0.253, 0.004], [0, 0, 0], worn >= 2 ? [0.02, 0.026, 0.016] : [0.012, 0.006, 0.012]), sk, { rows: 4, cols: 8 });
  },
});

reg({
  id: 'fork',
  label: 'Fork',
  about: 'A table fork of four tines, held as the `spoon` is: the handle in the fist, the tines 23 cm out past the thumb, where a mouth takes what is on them (one tine bent on a fork that is torn). `Eat`.',
  kind: 'food',
  channels: { main: { label: 'Metal', color: '#b9bec4', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    rod(m('main'), sk, 0.0065 * hand, -0.07, 0.2, { r1: 0.0042, flat: 0.6 });
    box(m('main'), xf([0, 0.208, 0.002]), [0.024, 0.02, 0.003], sk);
    for (let i = 0; i < 4; i++) box(m('main'), xf([(i - 1.5) * 0.0064, 0.236, 0.003], [worn >= 3 && i === 0 ? -0.5 : -0.12, 0, 0]), [0.003, 0.04, 0.0026], sk);
  },
});

reg({
  id: 'fryingpan',
  label: 'Frying pan',
  about: 'A black iron frying pan by its long handle: the pan out past the thumb, its middle 23 cm from the fist and open to the grip\'s -Z (up, in a fist held knuckles up), an egg in it while it is new. `Attack`.',
  kind: 'tool',
  channels: { main: { label: 'Iron', color: '#2b2d30', kind: 'metal' }, handle: { label: 'Handle', color: '#5a3d28', kind: 'plastic' }, white: { label: 'Egg white', color: '#f1efe6', kind: 'plastic' }, yolk: { label: 'Yolk', color: '#e8a52a', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    rod(m('handle'), sk, 0.012 * hand, -0.08, 0.05, { flat: 0.8 });
    rod(m('main'), sk, 0.007, 0.05, 0.125, { flat: 1.6 });
    const at = xf([0, 0.23, 0.012], [-90 * DEG, 0, 0]);
    // the dish: its floor, its sloped wall and the thickness of its rim (knocked out of round when it is done for)
    lathe(m('main'), [[0, 0], [0.092, 0], [0.112, 0.034], [0.107, 0.035], [0.089, 0.006], [0, 0.006]], at, sk, { cols: 16, warp: worn >= 3 ? (q, a) => void (q.x *= 1 - 0.1 * Math.max(0, Math.cos(a - 1))) : undefined });
    lathe(m(worn >= 2 ? 'main' : 'white'), [[0, 0.006], [0.046, 0.0065], [0.05, 0.008], [0.044, 0.0105], [0, 0.011]], at.clone().multiply(xf([0.012, 0, -0.008], [0, 0, 0], [1.15, 1, 0.9])), sk, { cols: 10, warp: (q, a) => void (q.x *= 1 + 0.16 * Math.sin(3 * a)) });
    ball(m(worn >= 2 ? 'main' : 'yolk'), at.clone().multiply(xf([0.02, 0.011, -0.004], [0, 0, 0], [0.017, 0.007, 0.017])), sk, { rows: 4, cols: 8 });
    if (worn >= 2) {
      // an empty pan, scraped: the egg is eaten, and the two channels keep a crumb each
      ball(m('white'), at.clone().multiply(xf([0.05, 0.007, 0.03], [0, 0, 0], [0.008, 0.002, 0.006])), sk, { rows: 2, cols: 5 });
      ball(m('yolk'), at.clone().multiply(xf([-0.03, 0.007, -0.04], [0, 0, 0], [0.005, 0.002, 0.005])), sk, { rows: 2, cols: 5 });
    }
  },
});

reg({
  id: 'rollingpin',
  label: 'Rolling pin',
  about: 'A wooden rolling pin by one of its handles: 26 cm of roller out past the thumb and the other handle beyond it, floured at the middle. `Attack`.',
  kind: 'tool',
  channels: { main: { label: 'Wood', color: '#c9a36b', kind: 'plastic' }, flour: { label: 'Flour', color: '#f1ece0', kind: 'felt' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.012 * hand;
    for (const y of [-0.01, 0.42]) {
      rod(m('main'), sk, r, y - 0.05, y + 0.05);
      ball(m('main'), xf([0, y + (y < 0.2 ? -0.05 : 0.05), 0], [0, 0, 0], [r * 1.15, 0.008, r * 1.15]), sk, { rows: 3, cols: 8 });
    }
    lathe(m('main'), [[0, 0.07], [0.028, 0.072], [0.031, 0.085], [0.031, 0.325], [0.028, 0.338], [0, 0.34]], xf([0, 0, 0]), sk, { cols: 12 });
    // the flour: a dusting round the middle, thinner as the pin is used
    lathe(m('flour'), [[0.0312, worn >= 2 ? 0.17 : 0.13], [0.0318, 0.2], [0.0312, worn >= 2 ? 0.23 : 0.28]], xf([0, 0, 0]), sk, { cols: 12, arc: [20 * DEG, (worn >= 3 ? 120 : 250) * DEG] });
  },
});

reg({
  id: 'sandwich',
  label: 'Filled roll',
  about: 'A long bread roll cut and filled, held in the fist by its end: leaves and a slice of cheese showing along its sides, the bitten end out past the thumb (a bite out of it once it is not new). `Eat`.',
  kind: 'food',
  ...filed('steam-modern scifi wasteland'),
  channels: { main: { label: 'Crust', color: '#c98f4a', kind: 'plastic' }, leaf: { label: 'Leaves', color: '#7d9a45', kind: 'felt' }, cheese: { label: 'Cheese', color: '#e8c25a', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    const top = worn >= 3 ? 0.07 : worn >= 2 ? 0.105 : 0.14;
    // two halves of the roll with the filling between them, standing out past the crust on both sides
    for (const s of [-1, 1]) lathe(m('main'), [[0, -0.06], [0.022, -0.052], [0.031, -0.02], [0.032, top - 0.05], [0.024, top - 0.012], [0, top]], xf([s * 0.008, 0, 0], [0, 0, 0], [0.55, 1, 1.05]), sk, { cols: 10, arc: s > 0 ? [-90 * DEG, 90 * DEG] : [90 * DEG, 270 * DEG] });
    box(m('cheese'), xf([0.002, (top - 0.06) / 2, 0]), [0.004, top + 0.035, 0.072], sk);
    for (let i = 0; i < 4; i++) {
      const y = -0.04 + ((top + 0.01) * i) / 3.4;
      if (y > top - 0.03) continue;
      ball(m('leaf'), xf([-0.003, y, i % 2 ? 0.03 : -0.03], [0.3 * Math.sin(i * 2.2), 0, 0], [0.0035, 0.024, 0.016]), sk, { rows: 3, cols: 6 });
    }
    ball(m('leaf'), xf([-0.003, top - 0.03, 0], [0, 0, 0], [0.0035, 0.02, 0.034]), sk, { rows: 3, cols: 6 });
  },
});

reg({
  id: 'fish',
  label: 'Fish',
  about: 'A fresh fish the length of a forearm, held by the tail: its head out past the thumb, its back to the grip\'s +Z, a silver belly and a dark eye (the belly slit once it has been cleaned). `Examine`.',
  kind: 'food',
  channels: { main: { label: 'Back', color: '#5f7a86', kind: 'plastic' }, belly: { label: 'Belly', color: '#cfd6d4', kind: 'metal' }, fin: { label: 'Fins', color: '#3f5560', kind: 'plastic' }, eye: { label: 'Eye', color: '#17181a', kind: 'glass' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    const body: [number, number][] = [[0, 0.03], [0.011, 0.045], [0.024, 0.1], [0.036, 0.18], [0.038, 0.23], [0.03, 0.29], [0.016, 0.325], [0, 0.335]];
    const flat = xf([0, 0, 0], [0, 0, 0], [0.42, 1, 1]);
    // the back half and the belly half meet along the side
    lathe(m('main'), body, flat, sk, { cols: 8, arc: [0, 180 * DEG] });
    lathe(m('belly'), body, flat, sk, { cols: 8, arc: [180 * DEG, 360 * DEG] });
    // the tail the fist is on, the fin on the back and the two under the throat
    cut(m('fin'), sk, [[0, 0.05], [0.045, -0.055], [0.012, -0.035], [0, -0.045], [-0.012, -0.035], [-0.045, -0.055]], 0.004, { m: EDGE });
    cut(m('fin'), sk, [[0.03, 0.15], [0.062, 0.17], [0.058, 0.215], [0.034, 0.235]], 0.003, { m: EDGE });
    cut(m('fin'), sk, [[-0.03, 0.2], [-0.055, 0.19], [-0.036, 0.235]], 0.003, { m: EDGE });
    for (const s of [-1, 1]) ball(m('eye'), xf([s * 0.0105, 0.295, 0.008], [0, 0, 0], [0.003, 0.006, 0.006]), sk, { rows: 3, cols: 6 });
    if (worn >= 2) box(m('fin'), xf([0, 0.17, -0.036]), [0.004, 0.11, 0.004], sk);
  },
});

reg({
  id: 'mortar',
  label: 'Mortar',
  about: 'A stone mortar, 11 cm across and 8 cm high, thick in the wall and standing on a foot, held level from under on the open hand as a bowl is. What is being ground lies in the bottom of it, a mesh of its own (`mortar_food`). With the `pestle`: `Grind`.',
  kind: 'vessel',
  channels: { main: { label: 'Stone', color: '#a3a39b', kind: 'plastic' }, trim: { label: 'Rim', color: '#85857e', kind: 'plastic' }, food: { label: 'What is ground', color: '#6a7a3a', kind: 'felt' } },
  grip: 'item',
  wide: true,
  build({ m, sk, worn }) {
    const at = xf(BOWL.foot), R = MORTAR.across / 2, H = MORTAR.rim;
    lathe(m('main'), [[0, 0], [0.036, 0], [0.04, 0.007], [0.035, 0.016], [0.048, 0.04], [R, H], [R - 0.013, H], [0.034, 0.045], [0.02, MORTAR.floor], [0, MORTAR.floor - 0.002]], at, sk, { cols: 14 });
    lathe(m('trim'), [[R - 0.014, H - 0.001], [R - 0.014, H + 0.003], [R + 0.002, H + 0.003], [R + 0.002, H - 0.008]], at, sk, { cols: 14, ...(worn >= 3 ? { arc: [0.5, 6.0] as [number, number] } : {}) });
    lathe(m('food'), [[0, MORTAR.floor + 0.004], [0.016, MORTAR.floor + 0.003], [0.026, MORTAR.floor + 0.008]], at, sk, { cols: 10 });
  },
  spots: () => ({ foot: BOWL.foot, up: [0, 1, 0] }),
});

reg({
  id: 'pestle',
  label: 'Pestle',
  about: 'A stone pestle 17 cm long: the fist round its thinner end, the heavy rounded end 11 cm down past the little finger (-Y), where it goes into the `mortar`. `Grind`.',
  kind: 'tool',
  channels: { main: { label: 'Stone', color: '#8f8f88', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const k = clamp(hand, 0.9, 1.1);
    lathe(m('main'), [[0, -PESTLE], [0.012, -PESTLE + 0.004], [0.018, -PESTLE + 0.018], [0.017, -0.075], [0.012 * k, -0.045], [0.0115 * k, 0.04], [0.0135, 0.05], [0.009, 0.058], [0, 0.06]], xf([0, 0, 0]), sk, { cols: 10 });
  },
});
