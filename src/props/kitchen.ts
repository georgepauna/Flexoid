import { Vector3 } from 'three';
import { clamp, DEG, hyp, TAU } from '../core/math';
import { sweep } from '../core/builder';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { cut, onPalm, reg, ring, rod } from './base';
import { BOWL } from './food';
import { hung } from './house';
import { filed } from '../parts/worlds';

// The kitchen and the table, further on: what is cooked with, carried to work or on a march, and set before a guest.

reg({
  id: 'cheese',
  label: 'Wedge of cheese',
  about: 'A wedge cut from a round cheese, 11 cm from its point to its rind, holes in the cut face, lying on the open hand (nibbled at the point once it is not new). `Give`, `Take`.',
  kind: 'food',
  channels: { main: { label: 'Cheese', color: '#e6b84a', kind: 'plastic' }, trim: { label: 'Rind', color: '#b3662c', kind: 'plastic' }, hole: { label: 'Holes', color: '#c28f2e', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = onPalm(), L = 0.11, W = 0.036, H = 0.042, tip = worn >= 2 ? 0.026 : 0;
    // the point to the wrist, the rind over the fingers
    const plan: [number, number][] = [[-W, L - 0.052], [0, L - 0.045], [W, L - 0.052], ...(tip ? ([[0.012, -0.05 + tip], [0, -0.05 + tip + 0.007], [-0.012, -0.05 + tip]] as [number, number][]) : ([[0, -0.05]] as [number, number][]))];
    cut(m('main'), sk, plan, H, { m: lie.clone().multiply(xf([0, 0, H / 2])) });
    const back = [[-W - 0.001, L - 0.053], [0, L - 0.045], [W + 0.001, L - 0.053]].map(([x, y]) => new Vector3(x, y, H / 2).applyMatrix4(lie));
    sweep(m('trim'), back, () => [H / 2 + 0.001, 0.004], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
    for (const [x, y, r] of [[0.01, 0.02, 0.008], [-0.012, 0.034, 0.006], [0, -0.002, 0.005]]) cyl(m('hole'), lie.clone().multiply(xf([x, y, H + 0.0004], [90 * DEG, 0, 0])), r, r, 0.0012, sk, 8);
    const side = Math.atan2(W, L);
    for (const s of [-1, 1]) for (const [k, z, r] of [[0.62, 0.028, 0.007], [0.8, 0.014, 0.006], [0.42, 0.013, 0.005]]) cyl(m('hole'), lie.clone().multiply(xf([s * W * k, -0.05 + L * 0.965 * k, z], [0, 0, -s * side])).multiply(xf([s * 0.0004, 0, 0], [0, 0, 90 * DEG])), r, r, 0.0016, sk, 8);
  },
});

reg({
  id: 'chopsticks',
  label: 'Chopsticks',
  about: 'Two lacquered chopsticks held together near their thick ends, their points 17 cm out past the thumb and a grain apart, a morsel between them (a mesh of its own, `chopsticks_food`). `Eat`, with the `ricebowl` in the other hand.',
  kind: 'food',
  ...filed('eastasia ancient medieval-modern scifi'),
  channels: { main: { label: 'Lacquer', color: '#7c2320', kind: 'plastic' }, trim: { label: 'Ends', color: '#d2a24a', kind: 'metal' }, food: { label: 'Morsel', color: '#e9e2cc', kind: 'felt' } },
  grip: 'handle',
  build({ m, sk }) {
    for (const s of [-1, 1]) {
      const at = xf([s * 0.0065, 0, 0], [0, 0, s * 1.5 * DEG]);
      cyl(m('main'), at.clone().multiply(xf([0, 0.05, 0])), 0.0026, 0.0044, 0.24, sk, 5);
      cyl(m('trim'), at.clone().multiply(xf([0, -0.063, 0])), 0.0046, 0.0044, 0.018, sk, 5);
    }
    ball(m('food'), xf([0, 0.168, 0], [0, 0, 0], [0.012, 0.009, 0.01]), sk, { rows: 4, cols: 6 });
  },
});

/** The teacup: how far its foot is under the middle of the hand that has it by the ear, and how far its middle is ahead of it. */
export const TEACUP = { foot: 0.026, rim: 0.03, ahead: 0.052, r: 0.043 };

reg({
  id: 'teacup',
  label: 'Teacup',
  about: 'A thin china cup held by its ear, with a ring of flowers and a gilt lip: the cup is ahead of the fist, to its +Z, 8.6 cm across and as high as the fist. The tea is a mesh of its own (`teacup_drink`). With the `saucer`: `SipTea`.',
  kind: 'vessel',
  ...filed('eastasia medieval | sail-modern'),
  channels: { main: { label: 'China', color: '#f2efe6', kind: 'plastic' }, trim: { label: 'Gilt', color: '#c79a3e', kind: 'metal' }, paint: { label: 'Flowers', color: '#3f63a8', kind: 'plastic' }, drink: { label: 'Tea', color: '#8a4a1e', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.02,
  build({ m, sk, worn }) {
    const { foot: F, rim: H, ahead: Z, r: R } = TEACUP, at = xf([0, 0, Z]);
    lathe(m('main'), [[0, -F], [0.018, -F], [0.02, -F + 0.004], [0.017, -F + 0.007], [0.032, -0.008], [0.04, 0.014], [R, H], [R - 0.003, H], [0.036, 0.012], [0.026, -0.009], [0, -0.014]], at, sk, { cols: 16 });
    sweep(m('trim'), ring(H, R - 0.0015, 16).map((p) => p.applyMatrix4(at)), 0.0018, sk, { closed: true, cols: 4 });
    sweep(m('trim'), ring(-F + 0.0075, 0.0175, 12).map((p) => p.applyMatrix4(at)), 0.0014, sk, { closed: true, cols: 4 });
    for (let i = 0; i < (worn >= 3 ? 5 : 9); i++) {
      const a = (i / 9) * TAU + 0.3;
      ball(m('paint'), at.clone().multiply(xf([Math.cos(a) * 0.0395, 0.013 + (i % 2) * 0.005, Math.sin(a) * 0.0395], [0, -a, 0], [0.0018, 0.0052, 0.0052])), sk, { rows: 3, cols: 5 });
    }
    lathe(m('drink'), [[0.0385, 0.016], [0, 0.016]], at, sk, { cols: 14 });
    // the ear, two fingers through it: back from the cup into the hand
    sweep(m('main'), [[0.014, Z - 0.037], [0.021, Z - 0.054], [0.012, Z - 0.068], [-0.004, Z - 0.06], [-0.013, Z - 0.04], [-0.014, Z - 0.02]].map(([y, z]) => new Vector3(0, y, z)), 0.0036, sk, { cols: 5 });
  },
  spots: () => ({ foot: [0, -TEACUP.foot, TEACUP.ahead], up: [0, 1, 0], mouth: [0, TEACUP.rim, TEACUP.ahead] }),
});

reg({
  id: 'saucer',
  label: 'Saucer',
  about: 'The saucer of the `teacup`, with its ring for the foot of the cup and a small spoon on its edge: held level from under on the open fingers as a `bowl` is, 14 cm across. `SipTea`.',
  kind: 'vessel',
  ...filed('eastasia medieval | sail-modern'),
  channels: { main: { label: 'China', color: '#f2efe6', kind: 'plastic' }, trim: { label: 'Gilt', color: '#c79a3e', kind: 'metal' }, spoon: { label: 'Spoon', color: '#c3c8cc', kind: 'metal' } },
  grip: 'item',
  wide: true,
  build({ m, sk, worn }) {
    const at = xf(BOWL.foot), R = 0.07;
    const chip = worn >= 3 ? (q: Vector3, a: number) => void (hyp(q.x, q.z) > R - 0.008 && Math.cos(a - 2) > 0.96 && ((q.x *= 0.88), (q.z *= 0.88))) : undefined;
    lathe(m('main'), [[0, 0], [0.026, 0], [0.028, 0.004], [R, 0.014], [R - 0.002, 0.017], [0.028, 0.0085], [0.022, 0.0065], [0, 0.0065]], at, sk, { cols: 18, warp: chip });
    sweep(m('trim'), ring(0.0165, R - 0.002, 18).map((p) => p.applyMatrix4(at)), 0.0017, sk, { closed: true, cols: 4 });
    const s = at.clone().multiply(xf([0.046, 0.0165, 0.004], [0, 0.35, 0]));
    if (worn < 3) {
      sweep(m('spoon'), [[0, 0.0005, -0.05], [0, 0.003, -0.01], [0, 0, 0.03]].map(([x, y, z]) => new Vector3(x, y, z).applyMatrix4(s)), 0.0019, sk, { cols: 4, caps: true });
      ball(m('spoon'), s.clone().multiply(xf([0, 0, 0.042], [0, 0, 0], [0.008, 0.0024, 0.0125])), sk, { rows: 3, cols: 7 });
    }
  },
  // (`cup`: where the foot of a cup stands on it)
  spots: () => ({ foot: BOWL.foot, up: [0, 1, 0], cup: [BOWL.foot[0], BOWL.foot[1] + 0.0065, BOWL.foot[2]] }),
});

reg({
  id: 'messtin',
  label: 'Mess tin',
  about: 'A soldier\'s mess tin with its wire handle folded round under the rim, half full of stew, level on the open fingers as a `bowl` is: 17 cm long, 5 cm deep. The stew is a mesh of its own (`messtin_food`). `Eat`.',
  kind: 'vessel',
  ...filed('steam-modern scifi wasteland'),
  channels: { main: { label: 'Tin', color: '#8f958f', kind: 'metal' }, trim: { label: 'Wire', color: '#5c625e', kind: 'metal' }, food: { label: 'Stew', color: '#8a4f28', kind: 'felt' }, bits: { label: 'Bits', color: '#d08a3a', kind: 'felt' } },
  grip: 'item',
  wide: true,
  build({ m, sk, worn }) {
    // a round tin drawn out long, its corners full: x along the fingers' own way across
    const at = xf(BOWL.foot), H = 0.05, square = (q: Vector3, a: number) => {
      const c = Math.cos(a), s = Math.sin(a), k = 1 / Math.pow(Math.pow(Math.abs(c), 5) + Math.pow(Math.abs(s), 5), 0.2);
      (q.x *= k * 1.36), (q.z *= k);
      if (worn >= 2 && q.x > 0.05 && q.y > 0.03) q.x *= 0.95;
    };
    lathe(m('main'), [[0, 0], [0.05, 0], [0.055, 0.005], [0.058, H - 0.004], [0.062, H], [0.0545, H], [0.052, 0.008], [0, 0.006]], at, sk, { cols: 28, warp: square });
    lathe(m('food'), [[0.054, H - 0.018], [0.03, H - 0.015], [0, H - 0.014]], at, sk, { cols: 28, warp: square });
    for (const [x, z, a] of [[0.03, 0.014, 0.4], [-0.034, -0.012, 1.2], [-0.008, 0.024, 2], [0.014, -0.024, 0.1], [-0.05, 0.02, 0.8]]) box(m('bits'), at.clone().multiply(xf([x, H - 0.014, z], [0.2, a, 0.15])), [0.015, 0.009, 0.012], sk);
    const wire = [[-0.05, 0.063], [0.05, 0.063], [0.08, 0.052], [0.0865, 0.02], [0.0865, -0.02], [0.08, -0.052], [0.05, -0.063], [-0.05, -0.063]].map(([x, z]) => new Vector3(x, H - 0.012, z).applyMatrix4(at));
    sweep(m('trim'), wire, 0.0028, sk, { cols: 5, caps: true });
    for (const z of [-1, 1]) box(m('trim'), at.clone().multiply(xf([-0.05, H - 0.012, z * 0.061])), [0.016, 0.014, 0.008], sk);
  },
  spots: () => ({ foot: BOWL.foot, up: [0, 1, 0] }),
});

reg({
  id: 'rationpack',
  label: 'Ration pack',
  about: 'A day\'s ration in a sealed pouch with a notch to tear it by, a label and a stock number on it, lying on the open hand: 12 by 17 cm (torn open and half flat once it is not new). `Give`, `Take`.',
  kind: 'food',
  ...filed('machine-modern scifi wasteland'),
  channels: { main: { label: 'Pouch', color: '#7d7a56', kind: 'plastic' }, trim: { label: 'Seams', color: '#5e5c40', kind: 'plastic' }, label: { label: 'Label', color: '#e4dfc8', kind: 'cloth' }, ink: { label: 'Print', color: '#2d2f2a', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = onPalm(), W = 0.12, H = 0.165, T = worn >= 2 ? 0.012 : 0.02;
    ball(m('main'), lie.clone().multiply(xf([0, 0.012, T], [0, 0, 0], [W / 2 - 0.004, H / 2 - 0.012, T])), sk, { rows: 8, cols: 14, warp: (q) => void ((q.y = Math.sign(q.y) * Math.pow(Math.abs(q.y), 0.5)), (q.x = Math.sign(q.x) * Math.pow(Math.abs(q.x), 0.45))) });
    for (const s of [-1, 1]) {
      if (s > 0 && worn >= 2) continue;
      box(m('trim'), lie.clone().multiply(xf([0, 0.012 + s * (H / 2 - 0.008), T])), [W, 0.022, 0.005], sk);
      for (const y of [-0.006, 0, 0.006]) box(m('main'), lie.clone().multiply(xf([0, 0.012 + s * (H / 2 - 0.008) + y, T])), [W - 0.004, 0.0024, 0.0068], sk);
    }
    box(m('label'), lie.clone().multiply(xf([0, 0.014, 2 * T - 0.0008])), [0.078, 0.07, 0.003], sk);
    box(m('ink'), lie.clone().multiply(xf([0, 0.036, 2 * T + 0.0009])), [0.062, 0.011, 0.0008], sk);
    for (const [y, w] of [[0.02, 0.05], [0.012, 0.056], [0.004, 0.04]]) box(m('ink'), lie.clone().multiply(xf([-(0.062 - w) / 2, y, 2 * T + 0.0009])), [w, 0.0028, 0.0008], sk);
    for (let i = 0; i < 7; i++) box(m('ink'), lie.clone().multiply(xf([-0.024 + i * 0.0075, -0.011, 2 * T + 0.0009])), [i % 3 ? 0.0022 : 0.0044, 0.012, 0.0008], sk);
  },
});

reg({
  id: 'lunchbox',
  label: 'Lunch box',
  about: 'A tin lunch box with a domed lid for its flask, two clasps and a handle, hung from the fist by it: its foot 24 cm from the fist to +Z, 26 cm long. `CarryHung`.',
  kind: 'load',
  ...filed('steam-modern wasteland'),
  channels: { main: { label: 'Box', color: '#33485a', kind: 'metal' }, trim: { label: 'Clasps & edges', color: '#b8bdc2', kind: 'metal' }, handle: { label: 'Handle', color: '#2a2522', kind: 'plastic' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand, worn }) {
    const W = 0.11, L = 0.26, H = 0.12, R = W / 2, DROP = 0.24, at = hung(DROP), put = (x: number, y: number, z: number) => at.clone().multiply(xf([x, y, z]));
    box(m('main'), put(0, H / 2, 0), [W, H, L], sk);
    // the lid, a half barrel along it
    const dome = Array.from({ length: 9 }, (_, i): [number, number] => [R * Math.cos((i / 8) * Math.PI), H + 0.004 + R * 0.92 * Math.sin((i / 8) * Math.PI)]);
    cut(m('main'), sk, dome, L, { m: at });
    for (const z of [-L / 2, L / 2]) sweep(m('trim'), dome.map(([x, y]) => new Vector3(x, y, z).applyMatrix4(at)), 0.0036, sk, { cols: 4 });
    box(m('trim'), put(0, H + 0.002, 0), [W + 0.005, 0.007, L + 0.005], sk);
    box(m('trim'), put(0, 0.004, 0), [W + 0.004, 0.008, L + 0.004], sk);
    for (const z of [-0.07, 0.07]) if (worn < 3 || z > 0) box(m('trim'), put(W / 2 + 0.003, H - 0.002, z), [0.009, 0.036, 0.024], sk);
    if (worn >= 2) box(m('trim'), put(W / 2 + 0.001, 0.05, -0.02), [0.002, 0.03, 0.05], sk); // bare metal, where the paint has gone
    const top = H + 0.004 + R * 0.92;
    sweep(m('trim'), [[-0.055, DROP - top + 0.004], [-0.056, 0.016], [-0.044, 0.002]].map(([y, z]) => new Vector3(0, y, z)), 0.0034, sk, { cols: 4 });
    sweep(m('trim'), [[0.055, DROP - top + 0.004], [0.056, 0.016], [0.044, 0.002]].map(([y, z]) => new Vector3(0, y, z)), 0.0034, sk, { cols: 4 });
    cyl(m('handle'), xf(), 0.0105 * hand, 0.0105 * hand, 0.094, sk, 8);
  },
  spots: () => ({ foot: [0, 0, 0.24], up: [0, 0, -1] }),
});

reg({
  id: 'ricebowl',
  label: 'Bowl of rice',
  about: 'A small glazed bowl on a foot ring, heaped with rice: held up on the open fingers as the `bowl` is, 12 cm across. The rice is a mesh of its own (`ricebowl_food`). `Eat`, with the `chopsticks`.',
  kind: 'vessel',
  ...filed('eastasia southasia southseas ancient medieval-modern'),
  channels: { main: { label: 'Glaze', color: '#8fb0a6', kind: 'plastic' }, trim: { label: 'Lip & foot', color: '#4a5a6a', kind: 'plastic' }, food: { label: 'Rice', color: '#f1eee4', kind: 'felt' } },
  grip: 'item',
  wide: true,
  build({ m, sk, worn }) {
    const at = xf(BOWL.foot), R = 0.06, H = 0.06, left = worn >= 2 ? 0.024 : 0;
    lathe(m('main'), [[0.026, 0.007], [0.044, 0.02], [0.055, 0.04], [R, H], [R - 0.004, H], [0.05, 0.04], [0.036, 0.018], [0, 0.012]], at, sk, { cols: 16 });
    lathe(m('trim'), [[0, 0], [0.025, 0], [0.026, 0.008], [0, 0.009]], at, sk, { cols: 12 });
    sweep(m('trim'), ring(H, R - 0.002, 16).map((p) => p.applyMatrix4(at)), 0.0021, sk, { closed: true, cols: 4 });
    // heaped, and not smooth
    lathe(m('food'), [[0.055, H - 0.008 - left], [0.046, H + 0.006 - left], [0.03, H + 0.019 - left], [0.012, H + 0.025 - left], [0, H + 0.026 - left]], at, sk, { cols: 18, warp: (q, a, i) => void (i > 0 && i < 4 && ((q.y += 0.0028 * Math.sin(a * 5 + i * 2)), (q.x *= 1 + 0.03 * Math.sin(a * 7 + i)))) });
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4, r = 0.012 + (i % 5) * 0.007;
      ball(m('food'), at.clone().multiply(xf([Math.cos(a) * r, H + 0.0265 - left - r * r * 11, Math.sin(a) * r], [0.3, i * 1.7, 0], [0.0052, 0.0024, 0.0026])), sk, { rows: 3, cols: 5 });
    }
  },
  spots: () => ({ foot: BOWL.foot, up: [0, 1, 0] }),
});

reg({
  id: 'skewer',
  label: 'Skewer of meat',
  about: 'A wooden skewer with five pieces of roast meat and peppers on it, its point 25 cm out past the thumb (two pieces gone once it is not new). `Eat`: the fist closed round its end.',
  kind: 'food',
  channels: { main: { label: 'Stick', color: '#c69a5c', kind: 'plastic' }, food: { label: 'Meat', color: '#7a3d1e', kind: 'plastic' }, trim: { label: 'Peppers', color: '#b8402a', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.008,
  build({ m, sk, worn }) {
    rod(m('main'), sk, 0.0034, -0.065, 0.225, { segs: 5 });
    rod(m('main'), sk, 0.0034, 0.225, 0.252, { segs: 5, r1: 0.0008 });
    const bits: [string, number, number][] = [['food', 0.082, 0.016], ['trim', 0.103, 0.014], ['food', 0.126, 0.017], ['trim', 0.15, 0.013], ['food', 0.173, 0.0165], ['food', 0.202, 0.015]];
    for (const [i, [ch, y, r]] of (worn >= 2 ? bits.slice(0, 4) : bits).entries())
      ball(m(ch), xf([0.002 * (i % 2 ? 1 : -1), y, 0], [0, i * 1.1, 0.12 * (i % 3 - 1)], [r, ch === 'trim' ? 0.0085 : 0.0125, r * 0.92]), sk, { rows: 5, cols: 7, warp: (q) => void ((q.x = Math.sign(q.x) * Math.pow(Math.abs(q.x), 0.7)), (q.z = Math.sign(q.z) * Math.pow(Math.abs(q.z), 0.7)), (q.y = Math.sign(q.y) * Math.pow(Math.abs(q.y), 0.6))) });
  },
});

reg({
  id: 'whisk',
  label: 'Whisk',
  about: 'A balloon whisk of eight wires on a turned handle, its round end 24 cm out past the thumb. `Stir`.',
  kind: 'food',
  ...filed('renaissance-modern'),
  channels: { main: { label: 'Wires', color: '#b9bfc4', kind: 'metal' }, handle: { label: 'Handle', color: '#8a5a34', kind: 'plastic' }, trim: { label: 'Collar', color: '#8f959b', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0115 * hand;
    lathe(m('handle'), [[0, -0.075], [r * 0.9, -0.072], [r * 1.1, -0.058], [r * 0.9, -0.03], [r, 0.02], [r * 0.85, 0.056]], xf(), sk, { cols: 8 });
    lathe(m('trim'), [[r * 0.85, 0.054], [r * 1.0, 0.056], [r * 0.8, 0.086], [0, 0.087]], xf(), sk, { cols: 8 });
    const loop: [number, number][] = [[0.006, 0.08], [0.012, 0.11], [0.024, 0.15], [0.031, 0.19], [0.026, 0.222], [0.013, 0.237], [0, 0.24]];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI, bent = worn >= 3 && i === 1 ? 0.72 : 1, on = ([x, y]: [number, number], s: number) => new Vector3(Math.cos(a) * x * s * bent, y, Math.sin(a) * x * s * bent);
      sweep(m('main'), [...loop.map((p) => on(p, 1)), ...loop.slice(0, -1).reverse().map((p) => on(p, -1))], 0.0017, sk, { cols: 4 });
    }
  },
});

/** The saddle quern, standing on the ground: how high the slab's face is at the kneeler's end and at the far one, how long and wide it is; how long the rubbing stone is, and how far it goes. */
export const QUERN = { near: 0.17, far: 0.1, long: 0.46, wide: 0.24, stone: 0.19, way: 0.2 };

reg({
  id: 'quern',
  label: 'Quern',
  about: 'A saddle quern: a slab of rough stone hollowed along its middle, 46 cm long, its near end propped up on a cobble, meal heaped at its far end and grain at its near one; the rubbing stone is a part of its own (part `rubber`) and goes along it under both hands. It stands on the ground before whoever kneels at it, its far end to +Z: `GrindQuern`.',
  kind: 'stand',
  ...filed('prehistoric ancient | africa americas medieval-steam'),
  channels: { main: { label: 'Slab', color: '#8d8a80', kind: 'plastic' }, trim: { label: 'Rubbing stone & prop', color: '#6d6a63', kind: 'plastic' }, food: { label: 'Meal & grain', color: '#dcc58e', kind: 'felt' } },
  grip: 'item',
  tall: QUERN.near + 0.05,
  build({ m, part, sk, worn }) {
    const { near: N, far: F, long: L, wide: W } = QUERN, lean = Math.atan2(N - F, L), at = xf([0, (N + F) / 2, 0], [lean, 0, 0]);
    // the slab, hollowed along where the stone goes, thick below
    const T = 0.07;
    ball(m('main'), at.clone().multiply(xf([0, -T / 2, 0], [0, 0, 0], [W / 2, T / 2, L / 2])), sk, {
      rows: 10, cols: 22,
      warp(q) {
        for (const k of ['x', 'y', 'z'] as const) q[k] = Math.sign(q[k]) * Math.pow(Math.abs(q[k]), k === 'y' ? 0.35 : 0.55);
        if (q.y > 0) q.y -= (worn >= 2 ? 0.5 : 0.32) * Math.max(0, 1 - q.x * q.x * 1.6) * Math.max(0, 1 - 0.7 * q.z * q.z);
        q.x += 0.03 * Math.sin(q.z * 6 + 1);
      },
    });
    // the cobble under its near end, and one that keeps it from sliding
    ball(m('trim'), xf([0.01, (N - T) / 2 - 0.004, -L / 2 + 0.07], [0, 0.4, 0], [0.085, (N - T) / 2 + 0.006, 0.06]), sk, { rows: 6, cols: 10 });
    ball(m('trim'), xf([-0.02, 0.018, L / 2 - 0.05], [0, 1, 0], [0.05, 0.022, 0.035]), sk, { rows: 5, cols: 8 });
    ball(m('food'), at.clone().multiply(xf([0.006, -0.006, L / 2 - 0.045], [0, 0, 0], [0.07, 0.022, 0.042])), sk, { rows: 6, cols: 10 });
    ball(m('food'), xf([0, 0.004, L / 2 + 0.05], [0, 0, 0], [0.12, 0.02, 0.06]), sk, { rows: 5, cols: 12 });
    ball(m('food'), at.clone().multiply(xf([-0.01, -0.006, -L / 2 + 0.06], [0, 0, 0], [0.045, 0.014, 0.03])), sk, { rows: 5, cols: 9 });
    // the stone: a loaf of it across the slab, flat under
    ball(part('rubber')('trim'), at.clone().multiply(xf([0, 0.012, -QUERN.way / 2], [0, 0, 90 * DEG], [0.026, QUERN.stone / 2 + 0.045, 0.045])), sk, { rows: 9, cols: 10, warp: (q) => void (q.x < -0.6 && (q.x = -0.6)) });
  },
  moves: { rubber: { about: 'the rubbing stone: near the kneeler, or pushed 20 cm away along the slab', at: [0, (QUERN.near + QUERN.far) / 2, 0], slide: [0, -QUERN.way * Math.sin(Math.atan2(QUERN.near - QUERN.far, QUERN.long)), QUERN.way * Math.cos(Math.atan2(QUERN.near - QUERN.far, QUERN.long))] } },
});

reg({
  id: 'gourd',
  label: 'Gourd flask',
  about: 'A dried gourd with two bellies, a cord round its waist and a stopper on it, held by the neck as the `bottle` is: its mouth 10 cm out past the thumb. `Swig`.',
  kind: 'vessel',
  ...filed('eastasia africa americas southseas prehistoric ancient medieval-steam'),
  channels: { main: { label: 'Gourd', color: '#b9853f', kind: 'plastic' }, trim: { label: 'Cord', color: '#8a2f28', kind: 'cloth' }, mouth: { label: 'Mouth & stopper', color: '#5a3a20', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.026,
  build({ m, sk, hand, worn }) {
    const n = 0.0135 * clamp(hand, 0.9, 1.1);
    lathe(m('main'), [[0, -0.225], [0.03, -0.222], [0.057, -0.2], [0.064, -0.172], [0.056, -0.142], [0.034, -0.118], [0.026, -0.108], [0.03, -0.096], [0.039, -0.078], [0.036, -0.056], [0.022, -0.036], [n, -0.016], [n, 0.05]], xf(), sk, { cols: 14 });
    lathe(m('mouth'), [[n, 0.05], [n + 0.003, 0.052], [n + 0.003, 0.098], [n * 0.6, 0.1]], xf(), sk, { cols: 8 });
    for (const y of [-0.111, -0.104]) sweep(m('trim'), ring(y, 0.0275, 10), 0.003, sk, { closed: true, cols: 4 });
    const hang = [[0.028, -0.107], [0.046, -0.118], [0.056, -0.15], [0.058, -0.196]].map(([z, y]) => new Vector3(0.004, y, -z));
    sweep(m('trim'), hang, 0.0024, sk, { cols: 4 });
    if (worn < 3) {
      cyl(m('mouth'), xf([0.004, -0.205, -0.058]), 0.009, 0.007, 0.024, sk, 7);
      ball(m('mouth'), xf([0.004, -0.19, -0.058], [0, 0, 0], [0.011, 0.007, 0.011]), sk, { rows: 4, cols: 7 });
    }
  },
  spots: () => ({ foot: [0, -0.225, 0], up: [0, 1, 0], mouth: [0, 0.1, 0] }),
});

reg({
  id: 'thermos',
  label: 'Thermos',
  about: 'A steel flask that keeps what is in it hot, held round its middle with its cup off: 28 cm tall, the mouth of it 10 cm out past the thumb. `Swig`.',
  kind: 'vessel',
  ...filed('machine-modern scifi wasteland'),
  channels: { main: { label: 'Flask', color: '#3a5a4a', kind: 'metal' }, trim: { label: 'Bands & lip', color: '#c0c5ca', kind: 'metal' } },
  grip: 'handle',
  thick: 0.068,
  build({ m, sk, hand, worn }) {
    const low = xf([0, -0.04, 0]), r = 0.034 * clamp(hand, 0.9, 1.06), dent = worn >= 2 ? (q: Vector3, a: number) => void (q.y < -0.05 && q.y > -0.11 && Math.cos(a - 1.4) > 0.5 && ((q.x *= 0.9), (q.z *= 0.9))) : undefined;
    lathe(m('main'), [[0, -0.14], [r, -0.14], [r + 0.0012, -0.12], [r, -0.05], [r, 0.086], [r * 0.78, 0.106]], low, sk, { cols: 14, warp: dent });
    for (const y of [-0.132, 0.082]) lathe(m('trim'), [[r, y - 0.006], [r + 0.0022, y - 0.004], [r + 0.0022, y + 0.004], [r, y + 0.006]], low, sk, { cols: 14 });
    lathe(m('trim'), [[r * 0.8, 0.104], [r * 0.74, 0.112], [r * 0.7, 0.138], [r * 0.76, 0.14], [r * 0.58, 0.14], [r * 0.56, 0.12], [0, 0.118]], low, sk, { cols: 12, warp: (q) => void (q.y > 0.13 && q.z > 0.012 && ((q.z += 0.006), (q.y += 0.003))) });
  },
  spots: () => ({ foot: [0, -0.18, 0], up: [0, 1, 0], mouth: [0, 0.1, 0] }),
});

reg({
  id: 'servingdish',
  label: 'Serving dish',
  about: 'A long platter with a roast fowl on a bed of greens, two lemons by it, borne level on the open hand as the `tray` is: 40 cm long, its long way along the grip\'s Z. The fowl is a mesh of its own (`servingdish_food`). `CarryTray`.',
  kind: 'load',
  ...filed('ancient medieval-modern'),
  channels: { main: { label: 'Dish', color: '#d8d4c6', kind: 'metal' }, food: { label: 'Roast', color: '#a8622a', kind: 'plastic' }, leaf: { label: 'Greens', color: '#5f7f3a', kind: 'felt' }, trim: { label: 'Fruit & frills', color: '#ecd04a', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = onPalm().multiply(xf([0, 0, 0], [90 * DEG, 0, 0])), long = xf([0, 0, 0], [0, 0, 0], [0.66, 1, 1]), at = lie.clone().multiply(long);
    lathe(m('main'), [[0, 0], [0.13, 0], [0.142, 0.006], [0.2, 0.02], [0.202, 0.024], [0.14, 0.011], [0, 0.008]], at, sk, { cols: 24 });
    if (worn >= 3) return void ball(m('food'), lie.clone().multiply(xf([0.02, 0.02, 0.03], [0.3, 0.4, 0], [0.012, 0.012, 0.05])), sk, { rows: 5, cols: 7 }); // the bones of it
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU, r = 0.118 + 0.012 * (i % 2);
      ball(m('leaf'), at.clone().multiply(xf([Math.cos(a) * r, 0.017, Math.sin(a) * r], [0, -a, 0.35], [0.034, 0.006, 0.026])), sk, { rows: 4, cols: 7, warp: (q) => void (q.y += 0.5 * Math.sin(q.z * 6)) });
    }
    // the fowl on its back: the breast, two legs drawn up with a frill at each end, two wings against its sides
    const f = lie.clone().multiply(xf([0, 0.055, 0]));
    ball(m('food'), f.clone().multiply(xf([0, 0, -0.01], [0, 0, 0], [0.058, 0.05, 0.085])), sk, { rows: 8, cols: 12, warp: (q) => void (q.y > 0.3 && (q.x *= 1 - 0.3 * (q.y - 0.3))) });
    for (const s of [-1, 1]) {
      ball(m('food'), f.clone().multiply(xf([s * 0.048, 0.008, 0.045], [-0.5, -s * 0.2, 0], [0.024, 0.026, 0.045])), sk, { rows: 6, cols: 8 });
      sweep(m('food'), [[s * 0.044, 0.026, 0.07], [s * 0.034, 0.05, 0.104]].map(([x, y, z]) => new Vector3(x, y, z).applyMatrix4(f)), 0.0075, sk, { cols: 6, caps: true });
      ball(m('trim'), f.clone().multiply(xf([s * 0.033, 0.054, 0.109], [0, 0, 0], [0.012, 0.012, 0.01])), sk, { rows: 4, cols: 7 });
      ball(m('food'), f.clone().multiply(xf([s * 0.058, 0.0, -0.03], [0.2, 0, s * 0.2], [0.012, 0.02, 0.04])), sk, { rows: 5, cols: 7 });
      ball(m('trim'), lie.clone().multiply(xf([s * 0.07, 0.03, -0.115], [0, s * 0.8, 0], [0.018, 0.018, 0.023])), sk, { rows: 5, cols: 8 });
    }
  },
});
