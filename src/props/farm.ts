import { Vector3 } from 'three';
import { DEG, lerp, TAU } from '../core/math';
import { Sink, sweep } from '../core/builder';
import { Skin } from '../core/bones';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { along, arc, circle, cut, EDGE, onPalm, reg, ring, rod } from './base';
import { cordTube } from './cords';
import { collar, haft } from './field';
import { bail, hung } from './house';
import { filed } from '../parts/worlds';

// The rest of a farm and of a hunt: what earth is broken with, what beasts are fed from and driven with, what butter is
// made in, what is set for game and what is brought home of it.

const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);

reg({
  id: 'twomansaw',
  label: 'Two-man saw',
  about: 'A cross-cut saw for two, 1.3 m of blade with an upright handle at each end: one handle in the fist, the blade out along the knuckles (+Z), its teeth down (-Y) on a belly that curves. The far handle is another\'s. `Saw`.',
  kind: 'tool',
  ...filed('ancient-machine wasteland'),
  channels: { handle: { label: 'Handles', color: '#8a6238', kind: 'plastic' }, blade: { label: 'Blade', color: '#9aa3a8', kind: 'metal' }, trim: { label: 'Bolts', color: '#4c5258', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const L = 1.3, r = 0.0135 * hand;
    for (const z of [0, L]) {
      rod(m('handle'), sk, r, -0.1, 0.13, { z, r1: r * 0.9 });
      for (const y of [-0.1, 0.13]) ball(m('handle'), xf([0, y, z], [0, 0, 0], [r * 1.1, r * 0.7, r * 1.1]), sk, { rows: 4, cols: 8 });
    }
    // the blade: a straight back, a belly with teeth in fours and a gap between them (some broken out of an old one)
    const n = 44, belly = (f: number) => -0.055 - 0.055 * Math.sin(Math.PI * f), teeth: [number, number][] = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n, z = lerp(0.03, L - 0.03, f);
      teeth.push([z, belly(f) + (i % 2 ? -0.013 : i % 8 === 0 ? 0.012 : 0) * (worn >= 2 && i % 11 === 3 ? 0 : 1)]);
    }
    cut(m('blade'), sk, [...teeth, [L - 0.03, -0.008], [L * 0.5, -0.02], [0.03, -0.008]], 0.0022, { m: EDGE });
    for (const z of [0.022, L - 0.022]) for (const y of [-0.045, -0.018]) cyl(m('trim'), xf([0, y, z], [0, 0, 90 * DEG]), 0.006, 0.006, 0.03 * hand, sk, 6);
  },
});

reg({
  id: 'billhook',
  label: 'Billhook',
  about: 'A hedger\'s bill: a wooden handle and a broad blade that ends in a beak, 31 cm out past the thumb, its edge and the point of the beak to +Z. `Slash`, `Attack`; `Prune` cuts back a hedge with it.',
  kind: 'tool',
  ...filed('ancient medieval-machine wasteland'),
  channels: { handle: { label: 'Handle', color: '#7a5230', kind: 'plastic' }, blade: { label: 'Blade', color: '#5c646b', kind: 'metal' }, edge: { label: 'Edge', color: '#b4bcc1', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    haft(m('handle'), sk, 0.0145 * hand, -0.085, 0.06, { swell: 1.18 });
    collar(m('edge'), sk, 0.0155 * hand, 0.062, 0.016);
    const tip = worn >= 3 ? 0.285 : 0.3;
    cut(m('blade'), sk, [[-0.012, 0.066], [0.012, 0.066], [0.032, 0.1], [0.036, 0.19], [0.042, 0.235], [0.062, 0.268], [0.052, tip], [0.018, 0.312], [-0.016, 0.292], [-0.024, 0.22], [-0.022, 0.12]], 0.006, { m: EDGE });
    cut(m('edge'), sk, [[0.032, 0.1], [0.036, 0.19], [0.042, 0.235], [0.062, 0.268], [0.082, 0.272], [0.056, 0.232], [0.048, 0.19], [0.043, 0.108]], 0.0026, { m: EDGE });
  },
});

/** The winnowing basket: from the rim in the right fist to its middle, half as wide the other way, how deep. */
export const WINNOW = { r: 0.27, deep: 0.09 };
reg({
  id: 'winnowbasket',
  label: 'Winnowing basket',
  about: 'A broad shallow basket of split cane, 54 cm across, held level by its rim in both fists: the right one has it here, +Y ahead along the rim and +Z up, the middle of it 27 cm to -X and the other hand as far again. The grain in it is a part of its own (part `grain`) that goes up in the air as it is tossed. `Winnow`.',
  kind: 'tool',
  ...filed('prehistoric ancient medieval-steam africa southasia eastasia'),
  channels: { main: { label: 'Cane', color: '#c9a869', kind: 'straw' }, rim: { label: 'Rim', color: '#8c6a3a', kind: 'straw' }, grain: { label: 'Grain', color: '#e0c078', kind: 'straw' } },
  grip: 'handle',
  thick: 0.026,
  build({ m, part, sk, worn }) {
    const { r: R, deep: D } = WINNOW, at = xf([-R, 0, 0], [90 * DEG, 0, 0]);
    const weave = (q: Vector3, a: number, i: number) => void ((q.y += (Math.round((a / TAU) * 36) + i) % 2 ? 0.0022 : -0.0022));
    lathe(m('main'), [[0.02, -D], [0.12, -D + 0.006], [0.2, -D + 0.026], [R - 0.012, -0.012], [R - 0.016, 0], [0.19, -D + 0.036], [0.11, -D + 0.014], [0.02, -D + 0.008]], at, sk, { cols: 36, warp: weave });
    lathe(m('main'), [[0, -D], [0.021, -D], [0.021, -D + 0.008], [0, -D + 0.008]], at, sk, { cols: 8 });
    sweep(m('rim'), ring(0, R, 28).map((p) => p.applyMatrix4(at)), 0.0115, sk, { closed: true, cols: 6 });
    // (the rim's binding, gone in places from an old one)
    for (let i = 0; i < 28; i++) if (worn < 2 || i % 5) { const a = (i / 28) * TAU; ball(m('rim'), xf([-R + R * Math.cos(a), R * Math.sin(a), 0], [0, 0, a], [0.015, 0.006, 0.015]), sk, { rows: 3, cols: 6 }); }
    // the grain: a drift of it, and loose corns over that, which is what is seen in the air
    const g = part('grain')('grain');
    ball(g, xf([-R - 0.02, 0.01, -D + 0.026], [0, 0, 0], [0.135, 0.13, 0.022]), sk, { rows: 6, cols: 14 });
    for (let i = 0; i < 26; i++) { const a = i * 2.4, q = 0.13 * Math.sqrt((i + 0.5) / 26); ball(g, xf([-R - 0.02 + q * Math.cos(a), 0.01 + q * Math.sin(a), -D + 0.046 - 0.1 * q + 0.004 * (i % 3)], [i, i, 0], [0.0055, 0.0055, 0.009]), sk, { rows: 3, cols: 5 }); }
  },
  moves: { grain: { about: 'the grain: in the basket, or tossed 17 cm over it', at: [-WINNOW.r, 0, 0], slide: [0.012, -0.015, 0.17] } },
});

reg({
  id: 'diggingstick',
  label: 'Digging stick',
  about: 'A digging stick a metre long, held by the short bar across its top as a `spade` is: the bar in the fist (along Y), the stick out along the knuckles (+Z) to a point hardened in fire, a peg on it for the foot. `Dig`.',
  kind: 'tool',
  ...filed('prehistoric ancient americas africa southseas'),
  channels: { main: { label: 'Wood', color: '#8a6440', kind: 'plastic' }, tip: { label: 'Charred point', color: '#33291f', kind: 'plastic' }, wrap: { label: 'Lashing', color: '#b89a68', kind: 'straw' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0145 * hand, end = worn >= 2 ? 0.96 : 1;
    rod(m('main'), sk, r, -0.075, 0.075, { segs: 7 });
    sweep(m('main'), [v3(0, 0, -0.012), v3(0.004, 0.003, 0.3), v3(-0.004, -0.003, 0.6), v3(0, 0, 0.84)], (f) => r * (1.08 + 0.2 * f), sk, { cols: 8, caps: true });
    sweep(m('tip'), [v3(0, 0, 0.835), v3(0, 0, 0.92), v3(0, 0, end)], (f): [number, number] => [r * 1.3 * (1 - 0.5 * f), r * 1.3 * (1 - 0.92 * f)], sk, { cols: 8, caps: true, up: new Vector3(1, 0, 0) });
    // the peg the foot bears on, lashed to it
    sweep(m('main'), [v3(0, -0.03, 0.74), v3(0, 0.02, 0.735), v3(0, 0.1, 0.71)], r * 0.78, sk, { cols: 7, caps: true });
    for (let i = 0; i < 5; i++) lathe(m('wrap'), [[r * 1.24, -0.005], [r * 1.42, 0], [r * 1.24, 0.005]], xf([0, 0, 0.695 + i * 0.0105], [90 * DEG, 0, 0]), sk, { cols: 8 });
    for (const y of [-0.012, 0.012]) for (let i = 0; i < 2; i++) box(m('wrap'), xf([0, y * 0.5, 0.0], [0, 0, (i ? 1 : -1) * 35 * DEG]), [r * 2.3, 0.009, r * 2.3], sk);
  },
});

reg({
  id: 'dibber',
  label: 'Dibber',
  about: 'A planting stick: a short thick peg with an iron point and a crook of a handle, held with its point down out of the bottom of the fist (-Y), 21 cm of it. `Plant` makes the hole and firms the earth with it.',
  kind: 'tool',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Wood', color: '#9a7448', kind: 'plastic' }, tip: { label: 'Iron point', color: '#6a7177', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const r = 0.0135 * hand;
    // the handle, bent over at the top like a bird's head
    sweep(m('main'), [v3(0, 0.066, 0.034), v3(0, 0.066, 0.012), v3(0, 0.052, 0), v3(0, 0, 0), v3(0, -0.06, 0)], (f) => r * (0.95 + 0.25 * f), sk, { cols: 8, caps: true });
    lathe(m('main'), [[0, -0.15], [r * 1.2, -0.15], [r * 1.36, -0.08], [r * 1.2, -0.055], [0, -0.05]], xf(), sk, { cols: 10 });
    lathe(m('tip'), [[0, -0.21], [0.004, -0.205], [r * 1.2, -0.15], [r * 1.28, -0.142], [r * 1.1, -0.138]], xf(), sk, { cols: 10 });
  },
});

reg({
  id: 'handfork',
  label: 'Hand fork',
  about: 'A small garden fork: a wooden handle in the fist, a cranked neck and three flat tines 25 cm out past the thumb, hollow to the grip\'s +Z as the `trowel` is (a tine bent on an old one). `Plant` loosens the earth with it.',
  kind: 'tool',
  ...filed('renaissance-modern'),
  channels: { handle: { label: 'Handle', color: '#7f5a34', kind: 'plastic' }, blade: { label: 'Tines', color: '#8f979c', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.013 * hand;
    rod(m('handle'), sk, r, -0.07, 0.05, { r1: r * 0.85 });
    ball(m('handle'), xf([0, -0.07, 0], [0, 0, 0], [r * 1.15, r * 0.8, r * 1.15]), sk, { rows: 4, cols: 8 });
    collar(m('blade'), sk, r * 1.02, 0.046, 0.016);
    sweep(m('blade'), [v3(0, 0.05, 0), v3(0, 0.08, 0), v3(0, 0.105, -0.016), v3(0, 0.13, -0.018)], 0.005, sk, { cols: 5, caps: true });
    for (const s of [-1, 0, 1]) {
      const bent = worn >= 2 && s === 1 ? 0.016 : 0;
      sweep(m('blade'), [v3(0, 0.126, -0.018), v3(s * 0.026, 0.14, -0.018), v3(s * 0.029, 0.165, -0.015), v3(s * 0.029, 0.215, -0.004 + bent * 0.4), v3(s * 0.027, 0.25, 0.012 + bent)], (f): [number, number] => [0.0062 * (1 - 0.72 * f * f), 0.0028], sk, { cols: 5, caps: true, up: new Vector3(1, 0, 0) });
    }
  },
});

reg({
  id: 'splittingmaul',
  label: 'Splitting maul',
  about: 'A long-hafted maul for splitting logs, held near the end of its haft: a head as heavy as a hammer\'s and as sharp as a blunt axe\'s, 63 cm out past the thumb, its edge to +Z and its hammer face the other way, for a `wedge`. `Chop`, `Smash`.',
  kind: 'tool',
  ...filed('medieval-modern wasteland'),
  channels: { handle: { label: 'Haft', color: '#a07444', kind: 'plastic' }, head: { label: 'Head', color: '#454b52', kind: 'metal' }, edge: { label: 'Edge', color: '#a9b1b7', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    haft(m('handle'), sk, 0.0155 * hand, -0.11, 0.69);
    // a wedge of a head: broad at the haft, straight to the edge; the poll square behind it
    const mid = xf([0, 0.63, 0]);
    sweep(m('head'), [v3(0, 0, -0.075), v3(0, 0, -0.03), v3(0, 0, 0.02), v3(0, 0, 0.1)].map((q) => q.applyMatrix4(mid)), (f): [number, number] => [lerp(0.032, 0.009, f < 0.5 ? 0 : (f - 0.5) * 2), 0.036 + 0.006 * f], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
    cut(m('edge'), sk, [[0.09, 0.586], [0.09, 0.674], [0.126, 0.672], [0.13, 0.63], [0.126, 0.588]], 0.009, { m: EDGE });
    collar(m('edge'), sk, 0.017 * hand, 0.7, 0.008);
  },
});

reg({
  id: 'wedge',
  label: 'Iron wedge',
  about: 'An iron wedge for splitting wood or stone, stood on its edge and held round its middle: its burred head 8 cm over the fist and its edge 13.5 cm under it, across the grip\'s X. `Chisel` drives it.',
  kind: 'tool',
  ...filed('ancient-machine wasteland'),
  channels: { main: { label: 'Iron', color: '#5a6168', kind: 'metal' }, edge: { label: 'Bright metal', color: '#a4acb2', kind: 'metal' } },
  grip: 'handle',
  thick: [0.026, 0.018],
  build({ m, sk, hand }) {
    sweep(m('main'), [v3(0, 0.07, 0), v3(0, 0, 0), v3(0, -0.12, 0)], (f): [number, number] => [0.026 * hand, 0.019 * hand * (1 - 0.86 * f)], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
    box(m('edge'), xf([0, -0.127, 0]), [0.052 * hand, 0.016, 0.0035], sk);
    // the head it is struck on, spread over its own sides
    lathe(m('edge'), [[0, 0.079], [0.024, 0.078], [0.032, 0.07], [0.03, 0.062], [0.022, 0.06]], xf([0, 0, 0], [0, 0, 0], [hand, 1, 0.76 * hand]), sk, { cols: 10, warp: (q, a) => void ((q.x *= 1 + 0.07 * Math.sin(a * 5)), (q.z *= 1 + 0.09 * Math.sin(a * 4 + 1))) });
  },
});

reg({
  id: 'milkingstool',
  label: 'Milking stool',
  about: 'A low stool of a round board on three splayed legs, a hand hole through the board, as high as `tall` says (32 cm where it says nothing). Its foot at the origin, the middle under whoever sits. `Milk`.',
  kind: 'stand',
  ...filed('ancient medieval-machine wasteland'),
  channels: { main: { label: 'Wood', color: '#8f6a3f', kind: 'plastic' } },
  grip: 'item',
  tall: 0.32,
  build({ m, sk, tall, worn }) {
    const H = tall, T = 0.034;
    lathe(m('main'), [[0.02, H - T], [0.148, H - T], [0.156, H - T * 0.6], [0.154, H - 0.006], [0.145, H], [0.02, H - 0.004]], xf(), sk, { cols: 18, warp: (q, a) => void (worn >= 3 && Math.abs(a - 1.1) < 0.24 && Math.hypot(q.x, q.z) > 0.1 && ((q.x *= 0.88), (q.z *= 0.88))) });
    lathe(m('main'), [[0.02, H - 0.004], [0.02, H - T]], xf(), sk, { cols: 8 });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
      sweep(m('main'), [v3(c * 0.09, H - T + 0.004, s * 0.09), v3(c * 0.155, 0, s * 0.155)], (f) => 0.0185 - 0.004 * f, sk, { cols: 8, caps: true });
    }
  },
});

/** The butter churn: how high its lid is, where the hand is on the dash with it down, and how far that comes up. */
export const CHURN = { lid: 0.62, hold: 0.86, way: 0.24, r: 0.14 };
reg({
  id: 'churn',
  label: 'Butter churn',
  about: 'A tall churn of staves that narrows upward, 62 cm to its lid, and the dash that goes up and down through it: a stick with the hands on it, its top 1.0 m up when it is down (part `dash`, 24 cm of way). It stands on the floor with its foot at the origin. `Churn`.',
  kind: 'stand',
  ...filed('medieval-machine europe norse africa | wasteland'),
  channels: { main: { label: 'Staves', color: '#a98553', kind: 'plastic' }, trim: { label: 'Hoops', color: '#5b6066', kind: 'metal' }, dash: { label: 'Dash', color: '#7d5a34', kind: 'plastic' }, cream: { label: 'Cream', color: '#f0e6cc', kind: 'felt' } },
  grip: 'item',
  tall: CHURN.lid,
  build({ m, part, sk, hand, worn }) {
    const { lid: H, r: R } = CHURN, top = 0.098;
    const stave = (q: Vector3, a: number) => void (Math.round((a / TAU) * 28) % 2 && Math.hypot(q.x, q.z) > top - 0.01 && ((q.x *= 0.976), (q.z *= 0.976)));
    lathe(m('main'), [[0, 0.012], [R - 0.004, 0], [R, 0.03], [top + 0.004, H - 0.03], [top, H - 0.004], [top - 0.014, H - 0.004]], xf(), sk, { cols: 28, warp: stave });
    for (const [y, w] of [[0.06, 0.02], [0.24, 0.016], [0.42, 0.016], [H - 0.06, 0.018]]) if (worn < 3 || y !== 0.24) lathe(m('trim'), [[lerp(R, top, y / H), y - w / 2], [lerp(R, top, y / H) + 0.006, y - w / 2], [lerp(R, top, y / H) + 0.005, y + w / 2], [lerp(R, top, y / H) - 0.002, y + w / 2]], xf(), sk, { cols: 28 });
    // the lid: a dished board with a collar the stick goes through, cream that has come up round it
    lathe(m('main'), [[0.019, H + 0.022], [0.034, H + 0.022], [0.038, H + 0.006], [top - 0.006, H + 0.002], [top - 0.004, H - 0.014]], xf(), sk, { cols: 20 });
    lathe(m('cream'), [[0.018, H + 0.027], [0.03, H + 0.024], [0.036, H + 0.01], [0.05, H + 0.0045]], xf(), sk, { cols: 14, warp: (q, a) => void (q.y > H + 0.012 || (q.multiplyScalar(1), (q.x *= 1 + 0.18 * Math.sin(a * 3)), (q.z *= 1 + 0.2 * Math.sin(a * 2 + 1)))) });
    const d = part('dash')('dash'), r = 0.0125 * hand;
    rod(d, sk, r, H - 0.26, 1.0, { r1: r * 0.92 });
    ball(d, xf([0, 1.0, 0], [0, 0, 0], [r * 1.35, r * 1.1, r * 1.35]), sk, { rows: 5, cols: 8 });
  },
  moves: { dash: { about: 'the dash: down in the cream, or drawn up 24 cm', at: [0, CHURN.lid, 0], slide: [0, CHURN.way, 0] } },
});

reg({
  id: 'goad',
  label: 'Goad',
  about: 'A drover\'s goad: a long light stick of 1.75 m with a small iron point, held a third of the way up, the point 1.15 m out past the thumb. `Stab`, `SpearThrust`; in the crook of a hand it is a stick to walk with.',
  kind: 'tool',
  ...filed('ancient medieval-steam southasia africa'),
  channels: { handle: { label: 'Stick', color: '#9b7a4c', kind: 'plastic' }, tip: { label: 'Iron', color: '#6a7177', kind: 'metal' }, wrap: { label: 'Binding', color: '#6b3f2a', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const r = 0.0105 * hand;
    sweep(m('handle'), [v3(0, -0.6, 0.006), v3(0.004, -0.2, 0), v3(0, 0, 0), v3(-0.005, 0.5, 0.002), v3(0, 1.08, 0)], (f) => r * (1.12 - 0.35 * f), sk, { cols: 7, caps: true });
    rod(m('wrap'), sk, r * 1.16, -0.07, 0.07);
    cyl(m('tip'), xf([0, 1.085, 0]), r * 0.62, r * 0.92, 0.05, sk, 7);
    cyl(m('tip'), xf([0, 1.13, 0]), 0.0008, 0.0035, 0.045, sk, 6);
  },
});

reg({
  id: 'feedbucket',
  label: 'Feed bucket',
  about: 'A squat rubber bucket of grain and chopped straw for a horse or a cow, hung from the fist by its wire bail: its foot 37 cm from the fist to +Z, 32 cm across. The feed is a mesh of its own (`feedbucket_feed`). `CarryHung`.',
  kind: 'vessel',
  ...filed('steam-modern wasteland frontier'),
  channels: { main: { label: 'Rubber', color: '#3a4a3f', kind: 'rubber' }, trim: { label: 'Wire', color: '#8d969c', kind: 'metal' }, feed: { label: 'Feed', color: '#cda45f', kind: 'straw' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand, worn }) {
    const H = 0.21, F = 0.37, at = hung(F), top = 0.16;
    lathe(m('main'), [[0, 0.006], [0.122, 0], [0.128, 0.012], [top - 0.004, H - 0.024], [top + 0.006, H - 0.02], [top + 0.006, H], [top - 0.006, H], [0.12, 0.03]], at, sk, { cols: 20, warp: (q, a, i) => void (worn >= 2 && i > 2 && i < 7 && (q.y -= 0.02 * Math.max(0, Math.cos(a - 1)) ** 3)) });
    for (const s of [-1, 1]) ball(m('main'), xf([s * (top + 0.008), H - 0.012, 0], [0, 0, 0], 0.018).premultiply(at), sk, { rows: 4, cols: 6 });
    sweep(m('trim'), bail(top + 0.012, F - H + 0.012).map((q) => q.add(v3(0, H - 0.012, 0)).applyMatrix4(at)), 0.0036, sk, { cols: 5, caps: true });
    rod(m('main'), sk, 0.0125 * hand, -0.055, 0.055);
    // the feed, heaped, with straws lying in it
    lathe(m('feed'), [[0, H - 0.02], [0.08, H - 0.034], [top - 0.014, H - 0.052]], at, sk, { cols: 14, warp: (q, a) => void (q.y += 0.008 * Math.sin(a * 4)) });
    for (let i = 0; i < 14; i++) { const a = i * 2.4, q = 0.11 * Math.sqrt((i + 1) / 15); box(m('feed'), xf([q * Math.cos(a), H - 0.022 - q * 0.14, q * Math.sin(a)], [0.2 * Math.sin(i), a * 3, 0.24]).premultiply(at), [0.052, 0.003, 0.004], sk); }
  },
  spots: () => ({ foot: [0, 0, 0.37], up: [0, 0, -1] }),
});

reg({
  id: 'eggbasket',
  label: 'Egg basket',
  about: 'A round basket of wire with a dozen eggs in it on straw, hung from the fist by its wire handle: its foot 33 cm from the fist to +Z, 25 cm across. The eggs are a mesh of their own (`eggbasket_eggs`). `CarryHung`, or in the crook of an elbow, `CarryCrook`.',
  kind: 'vessel',
  ...filed('steam-modern europe frontier | wasteland'),
  channels: { main: { label: 'Wire', color: '#8b9398', kind: 'metal' }, eggs: { label: 'Eggs', color: '#d9b48c', kind: 'plastic' }, straw: { label: 'Straw', color: '#d8bd74', kind: 'straw' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand, worn }) {
    const F = 0.33, at = hung(F), H = 0.15, R = 0.125, belly = (f: number): [number, number] => [0.055 + (R - 0.055) * Math.sin(Math.min(1, f * 1.5) * Math.PI / 2) - 0.012 * Math.max(0, f - 0.7) * 3, f * H];
    for (const f of [0, 0.3, 0.62, 1]) { const [r, y] = belly(f); sweep(m('main'), ring(y, r, 20).map((q) => q.applyMatrix4(at)), f === 1 ? 0.0044 : 0.003, sk, { closed: true, cols: 5 }); }
    for (let i = 0; i < 14; i++) if (worn < 3 || i !== 4) { const a = (i / 14) * TAU; sweep(m('main'), [0, 0.18, 0.4, 0.7, 1].map((f) => { const [r, y] = belly(f); return v3(r * Math.cos(a), y, r * Math.sin(a)).applyMatrix4(at); }), 0.0024, sk, { cols: 4, caps: true }); }
    sweep(m('main'), bail(belly(1)[0], F - H).map((q) => q.add(v3(0, H, 0)).applyMatrix4(at)), 0.0042, sk, { cols: 5, caps: true });
    rod(m('main'), sk, 0.0085 * hand, -0.05, 0.05, { segs: 7 });
    lathe(m('straw'), [[0, 0.006], [0.056, 0.006], [0.1, 0.05], [0.09, 0.066], [0, 0.058]], at, sk, { cols: 12, warp: (q, a) => void (q.y += 0.006 * Math.sin(a * 5)) });
    // a dozen, in two layers
    for (let i = 0; i < 12; i++) { const low = i < 8, a = (i / (low ? 8 : 4)) * TAU + (low ? 0 : 0.5), r = low ? 0.074 : 0.034; ball(m('eggs'), xf([r * Math.cos(a), low ? 0.078 : 0.104, r * Math.sin(a)], [0.9 * Math.sin(i * 3), i, 1.1]).premultiply(at), sk, { rows: 6, cols: 8, warp: (q) => void (q.x *= 0.0205, q.z *= 0.0205, q.y *= q.y > 0 ? 0.03 : 0.024) }); }
  },
  spots: ({ body }) => ({ foot: [0, 0, 0.33], up: [0, 0, -1], crook: [0, 0, 0.012 + 0.036 * body] }),
});

/** The garden hose: where its water leaves, and how much hose is behind the fist. */
export const GARDENHOSE = { rose: [0, 0.035, 0.24] as [number, number, number], long: 1.9 };
reg({
  id: 'gardenhose',
  label: 'Garden hose',
  about: 'A garden hose with a watering lance on it: the grip upright in the fist with a trigger before the fingers, the lance ahead of the knuckles (+Z) to a rose 24 cm out, and 1.9 m of hose from under the fist that hangs to the ground and lies there (the cord `hose`). `Water`.',
  kind: 'tool',
  ...filed('modern wasteland'),
  channels: { main: { label: 'Hose', color: '#3f7d46', kind: 'rubber' }, body: { label: 'Lance', color: '#d18a2a', kind: 'plastic' }, trim: { label: 'Fittings', color: '#2a2d31', kind: 'plastic' } },
  grip: 'handle',
  build({ m, part, sk, hand, worn }) {
    const r = 0.014 * hand, L = GARDENHOSE.long;
    rod(m('body'), sk, r, -0.075, 0.045, { flat: 1.2 });
    for (let i = 0; i < 4; i++) rod(m('trim'), sk, r + 0.0012, -0.05 + i * 0.022, -0.042 + i * 0.022, { flat: 1.2 });
    cyl(m('trim'), xf([0, -0.088, 0]), 0.0155, 0.017, 0.03, sk, 8);
    // the lance, bent over the fist and out to the rose
    sweep(m('body'), [v3(0, 0.03, 0), v3(0, 0.052, 0.008), v3(0, 0.056, 0.05), v3(0, 0.048, 0.14), v3(0, 0.038, 0.2)], (f) => 0.0145 - 0.004 * f, sk, { cols: 8, caps: true });
    lathe(m('trim'), [[0.01, 0], [0.026, 0.028], [0.028, 0.036], [0.024, 0.04], [0, 0.041]], along(v3(0, 0.038, 0.2), v3(0, -0.1, 1)), sk, { cols: 12 });
    // the trigger
    sweep(m('trim'), [v3(0, 0.038, 0.04), v3(0, 0.01, 0.036), v3(0, -0.026, 0.044)], (): [number, number] => [0.006, 0.0032], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
    const hose = part('hose');
    cordTube(hose('main'), sk, 0.0098, 0, L, { cols: 7, step: 0.05 });
    if (worn >= 2) { const g = hose('trim').grids.length / 3; cordTube(hose('trim'), sk, 0.0112, L * 0.4, L * 0.4 + 0.07, { cols: 7, step: 0.035 }); void g; }
  },
  cords: { hose: { about: 'the hose, from under the fist to the ground and along it', at: [0, -0.102, 0], out: [0, -1, 0], length: GARDENHOSE.long, thick: 0.0196, points: 18, weight: 1, stiff: 0.09, drag: 0.6 } },
  spots: () => ({ rose: GARDENHOSE.rose }),
});

/** The plough: how high its two handles are, how far apart, how far ahead of them the share goes into the earth. */
export const PLOUGH = { tall: 0.92, apart: 0.54, share: 0.78, long: 2.05 };
reg({
  id: 'plough',
  label: 'Plough',
  about: 'A plough for one beast or two: a pair of long wooden handles, an iron share and a turned mouldboard behind a coulter, and a beam ahead to a hook the traces go to. It stands in its furrow with the ground under the two handle ends at the origin, whoever ploughs behind it at -Z, the beasts ahead; 92 cm to the hands, or as `tall` says. `Plough`.',
  kind: 'stand',
  ...filed('medieval-machine europe frontier | wasteland'),
  channels: { main: { label: 'Wood', color: '#8a6238', kind: 'plastic' }, metal: { label: 'Iron', color: '#4b5157', kind: 'metal' }, share: { label: 'Share & mouldboard', color: '#a3abb0', kind: 'metal' }, earth: { label: 'Earth', color: '#5a4230', kind: 'felt' } },
  grip: 'item',
  tall: PLOUGH.tall,
  build({ m, sk, tall, hand, worn }) {
    const k = tall / PLOUGH.tall, H = tall, A = (PLOUGH.apart / 2) * k, Z = PLOUGH.share * k, L = PLOUGH.long * k, r = 0.0185 * k;
    // the handles: out of the foot of the plough, back and up, and level where the hands are
    for (const s of [-1, 1]) {
      sweep(m('main'), [v3(s * 0.05 * k, 0.1 * k, Z + 0.06 * k), v3(s * 0.11 * k, 0.34 * k, Z - 0.17 * k), v3(s * 0.2 * k, 0.66 * k, Z - 0.42 * k), v3(s * A * 0.97, H - 0.03 * k, 0.12 * k), v3(s * A, H, 0), v3(s * A, H - 0.002, -0.09 * k)], (f): [number, number] => [lerp(r * 1.35, 0.0155 * hand, f), lerp(r * 1.1, 0.0155 * hand, f)], sk, { cols: 8, caps: true });
    }
    // a brace between them, and a pair of irons down to the foot
    cyl(m('main'), xf([0, 0.52 * k, Z - 0.31 * k], [0, 0, 90 * DEG]), 0.012 * k, 0.012 * k, 0.32 * k, sk, 7);
    // the beam: up out of the foot and ahead, a hook at its end
    sweep(m('main'), [v3(0, 0.17 * k, Z - 0.1 * k), v3(0, 0.36 * k, Z + 0.06 * k), v3(0, 0.47 * k, Z + 0.32 * k), v3(0, 0.49 * k, Z + 0.7 * k), v3(0, 0.47 * k, L)], (f): [number, number] => [0.032 * k, (0.046 - 0.012 * f) * k], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
    cyl(m('metal'), xf([0, 0.47 * k, L - 0.02 * k], [90 * DEG, 0, 0]), 0.044 * k, 0.044 * k, 0.05 * k, sk, 8);
    sweep(m('metal'), [[0, 0], [0.05, 0], [0.085, 0.012], [0.1, 0.05], [0.07, 0.075], [0.04, 0.06]].map(([z, y]) => v3(0, (0.47 + y - 0.02) * k, L + z * k)), 0.0085 * k, sk, { cols: 6, caps: true });
    // the foot (the landside), the share ahead of it, and the mouldboard that turns the slice over to the right
    box(m('metal'), xf([0.018 * k, 0.05 * k, Z - 0.1 * k]), [0.03 * k, 0.1 * k, 0.5 * k], sk);
    cut(m('share'), sk, [[0, 0.36], [0.05, 0.12], [-0.17, 0.02], [-0.03, 0]].map(([x, z]): [number, number] => [x * k, z * k]), 0.014 * k, { m: xf([0, 0.035 * k, Z], [90 * DEG, 0, 0]) });
    const rows = 7, wing = (u: number): Vector3[] => { const t = (100 - 152 * u) * DEG, x = lerp(0.0, -0.17, u ** 1.2), z = lerp(0.28, -0.24, u), h = 0.12 + 0.04 * u, c = v3(x * k, (0.13 + 0.05 * u) * k, Z + z * k), d = v3(-Math.cos(t), Math.sin(t), 0.12 * (1 - u)).multiplyScalar(h * k * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, 0.25 + u)))); return [c.clone().sub(d.clone().multiplyScalar(0.9)), c.clone().add(d)]; };
    sweep(m('share'), Array.from({ length: rows + 1 }, (_, i) => { const [a, b] = wing(i / rows); return a.lerp(b, 0.5); }), (f): [number, number] => { const [a, b] = wing(f); return [a.distanceTo(b) / 2, 0.006 * k]; }, sk, { cols: 4, caps: true, up: v3(0.35, 1, 0) });
    // the coulter: a knife down out of the beam ahead of the share
    cut(m('metal'), sk, [[-0.02, 0.5], [0.02, 0.5], [0.028, 0.12], [0.02, 0.03], [-0.012, 0.08]].map(([z, y]): [number, number] => [(z + 0.4) * k + Z, y * k]), 0.012 * k, { m: EDGE });
    // the earth it goes through, thrown up against the board
    if (worn >= 1) for (let i = 0; i < 9; i++) ball(m('earth'), xf([(-0.12 - 0.03 * Math.sin(i * 2)) * k, (0.03 + 0.03 * (i % 3)) * k, Z + (0.12 - i * 0.05) * k], [i, i, i], [0.03 * k, 0.02 * k, 0.026 * k]), sk, { rows: 3, cols: 5 });
  },
});

// ---------------------------------------------------------------- the hunt, the trap line and the water

reg({
  id: 'creel',
  label: 'Creel',
  about: 'An angler\'s creel: a wicker basket with one flat side, a lid with a hole to drop a fish through and a strap, hung from the fist by the strap: its foot 40 cm from the fist to +Z, 30 cm long. `CarryHung`.',
  kind: 'vessel',
  ...filed('renaissance-modern'),
  channels: { main: { label: 'Wicker', color: '#b58d53', kind: 'straw' }, strap: { label: 'Strap', color: '#6b442a', kind: 'leather' }, metal: { label: 'Buckle', color: '#b59a4e', kind: 'metal' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand, worn }) {
    const F = 0.4, at = hung(F), H = 0.19, W = 0.15;
    // round ahead, flat behind, bellied
    const shape = (q: Vector3, a: number, i: number) => { q.z = q.z * 0.72; if (q.z < -0.03) q.z = -0.03 - (q.z + 0.03) * -0.12; q.y += (Math.round((a / TAU) * 32) + i) % 2 ? 0.0016 : -0.0016; };
    lathe(m('main'), [[0, 0.003], [W * 0.84, 0], [W * 0.95, 0.03], [W, 0.08], [W * 0.95, 0.14], [W * 0.86, H - 0.012]], at, sk, { cols: 32, warp: shape });
    lathe(m('main'), [[W * 0.9, H - 0.012], [W * 0.92, H], [W * 0.84, H + 0.008], [0.036, H + 0.014], [0.03, H + 0.006]], at, sk, { cols: 32, warp: shape });
    for (const y of [0.012, H - 0.014]) lathe(m('strap'), [[W * (y < 0.1 ? 0.9 : 0.9), y - 0.006], [W * (y < 0.1 ? 0.935 : 0.915), y], [W * 0.88, y + 0.006]], at, sk, { cols: 32, warp: (q) => { q.z *= 0.73; if (q.z < -0.032) q.z = -0.032; } });
    box(m('strap'), xf([0, H * 0.62, W * 0.715]).premultiply(at), [0.022, 0.14, 0.005], sk);
    box(m('metal'), xf([0, H * 0.5, W * 0.722]).premultiply(at), [0.03, 0.02, 0.004], sk);
    // the strap from side to side through the fist
    const s = [[-W * 0.9, H - 0.05], [-W * 0.94, H - 0.01], [-0.09, 0.3], [-0.03, F - 0.006], [0, F], [0.03, F - 0.006], [0.09, 0.3], [W * 0.94, H - 0.01], [W * 0.9, H - 0.05]].map(([x, y]) => v3(x, y, 0).applyMatrix4(at));
    sweep(m('strap'), s, (): [number, number] => [0.013 * hand, 0.003], sk, { cols: 4, caps: true, up: new Vector3(0, 1, 0) });
    if (worn >= 2) box(m('main'), xf([0.06, 0.1, W * 0.7], [0, 0, 0.5]).premultiply(at), [0.05, 0.003, 0.02], sk);
  },
  spots: () => ({ foot: [0, 0, 0.4], up: [0, 0, -1] }),
});

/** A fish hung by the jaw from `top` (the hung frame: up is up), `len` long, turned `yaw` about the vertical and swung out `lean`. */
function hangingFish(m: (c: string) => Sink, sk: Skin, at: ReturnType<typeof xf>, top: [number, number, number], len: number, yaw: number, lean: number): void {
  const k = len / 0.34, o = xf(top, [0, yaw, lean], [k, k, k]).premultiply(at), flat = xf([0, 0, 0], [0, 0, 0], [0.42, 1, 1]).premultiply(o);
  const body: [number, number][] = [[0, -0.335], [0.009, -0.32], [0.018, -0.27], [0.034, -0.19], [0.038, -0.12], [0.032, -0.055], [0.018, -0.012], [0, 0.002]];
  lathe(m('main'), body, flat, sk, { cols: 8, arc: [0, 180 * DEG] });
  lathe(m('belly'), body, flat, sk, { cols: 8, arc: [180 * DEG, 360 * DEG] });
  cut(m('fin'), sk, [[0, -0.31], [0.045, -0.4], [0.012, -0.382], [0, -0.39], [-0.012, -0.382], [-0.045, -0.4]], 0.004, { m: EDGE.clone().premultiply(o) });
  cut(m('fin'), sk, [[0.03, -0.09], [0.06, -0.12], [0.056, -0.17], [0.033, -0.19]], 0.003, { m: EDGE.clone().premultiply(o) });
  for (const s of [-1, 1]) ball(m('eye'), xf([s * 0.0105, -0.034, 0.007], [0, 0, 0], [0.003, 0.006, 0.006]).premultiply(o), sk, { rows: 3, cols: 6 });
}

reg({
  id: 'fishstring',
  label: 'String of fish',
  about: 'Three fresh fish on a loop of cord through their gills, hung from the fist by a stick across the top of it: the longest tail 62 cm from the fist to +Z. `CarryHung`; `RaiseLantern` holds the catch up.',
  kind: 'food',
  channels: { main: { label: 'Backs', color: '#5f7a86', kind: 'plastic' }, belly: { label: 'Bellies', color: '#cfd6d4', kind: 'metal' }, fin: { label: 'Fins', color: '#3f5560', kind: 'plastic' }, eye: { label: 'Eyes', color: '#17181a', kind: 'glass' }, cord: { label: 'Cord', color: '#b89a68', kind: 'straw' }, stick: { label: 'Stick', color: '#7d5a36', kind: 'plastic' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand }) {
    const F = 0.62, at = hung(F);
    rod(m('stick'), sk, 0.0095 * hand, -0.07, 0.075, { segs: 7 });
    sweep(m('cord'), [[-0.012, F], [-0.02, 0.5], [-0.028, 0.36], [0, 0.325], [0.028, 0.36], [0.02, 0.5], [0.012, F]].map(([x, y]) => v3(x, y, 0).applyMatrix4(at)), 0.0028, sk, { cols: 5, caps: true });
    hangingFish(m, sk, at, [0, 0.345, 0.01], 0.3, 0.2, 0);
    hangingFish(m, sk, at, [0.022, 0.365, -0.018], 0.25, 1.1, 0.13);
    hangingFish(m, sk, at, [-0.022, 0.37, 0.0], 0.27, -0.8, -0.13);
  },
  spots: () => ({ foot: [0, 0, 0.62], up: [0, 0, -1] }),
});

reg({
  id: 'snare',
  label: 'Snare',
  about: 'A wire snare on its peg, on the open hand: a running loop 13 cm across, a twist of wire and a notched peg with its cord wound on it. Handed over with `Give` and `Take`.',
  kind: 'tool',
  ...filed('prehistoric ancient medieval-modern wasteland'),
  channels: { wire: { label: 'Wire', color: '#a9813f', kind: 'metal' }, main: { label: 'Peg', color: '#8d6b42', kind: 'plastic' }, cord: { label: 'Cord', color: '#b89a68', kind: 'straw' } },
  grip: 'item',
  build({ m, sk }) {
    const o = onPalm(), p = (x: number, y: number, z: number) => v3(x, y, z).applyMatrix4(o);
    sweep(m('wire'), Array.from({ length: 18 }, (_, i) => { const a = (i / 18) * TAU; return p(0.012 + 0.066 * Math.cos(a), 0.035 + 0.058 * Math.sin(a), 0.004 + 0.006 * Math.sin(a * 2 + 1)); }), 0.0016, sk, { closed: true, cols: 4 });
    sweep(m('wire'), [p(0.012, -0.022, 0.006), p(0.004, -0.04, 0.008), p(-0.012, -0.052, 0.01)], 0.0026, sk, { cols: 5, caps: true });
    sweep(m('main'), [p(-0.06, -0.066, 0.01), p(0.0, -0.045, 0.012), p(0.066, -0.022, 0.012)], (f) => (f < 0.15 ? 0.007 : 0.009) * (1 - 0.5 * Math.max(0, f - 0.7) * 3), sk, { cols: 6, caps: true });
    for (let i = 0; i < 6; i++) { const f = 0.24 + i * 0.05, c = p(-0.06 + 0.126 * f, -0.066 + 0.044 * f, 0.011); lathe(m('cord'), [[0.0085, -0.0032], [0.0118, 0], [0.0085, 0.0032]], along(v3(c.x, c.y, c.z), p(0.066, -0.022, 0.012).sub(p(-0.06, -0.066, 0.01)).normalize()), sk, { cols: 8 }); }
  },
});

/** The jaw trap: how wide each jaw is and how far from the hinge its edge. */
export const JAWTRAP = { half: 0.13, reach: 0.135, y: 0.03 };
reg({
  id: 'jawtrap',
  label: 'Jaw trap',
  about: 'A steel trap with two toothed jaws, a spring at each end, a plate in the middle and a chain to a stake: it stands on the ground, the jaws hinged along X. They stand shut (parts `near` and `far`, each laid down flat at the end of its way: near to -Z, far to +Z). `SetTrap`.',
  kind: 'stand',
  ...filed('renaissance-machine frontier | wasteland'),
  channels: { main: { label: 'Iron', color: '#4a4540', kind: 'metal' }, teeth: { label: 'Teeth', color: '#8a8f93', kind: 'metal' }, rust: { label: 'Plate', color: '#7a4a2e', kind: 'metal' } },
  grip: 'item',
  tall: 0.17,
  build({ m, part, sk, worn }) {
    const { half: W, reach: R, y: Y } = JAWTRAP;
    // the base: a cross of bars, a ring under the plate, a leaf spring to each side
    box(m('main'), xf([0, 0.008, 0]), [0.56, 0.01, 0.026], sk); box(m('main'), xf([0, 0.008, 0]), [0.022, 0.009, 0.3], sk);
    for (const s of [-1, 1]) {
      sweep(m('main'), [v3(s * 0.27, 0.014, 0), v3(s * 0.31, 0.03, 0), v3(s * 0.27, 0.046, 0), v3(s * (W + 0.012), 0.05, 0)], (): [number, number] => [0.016, 0.0036], sk, { cols: 4, caps: true, up: new Vector3(0, 0, 1) });
      box(m('main'), xf([s * (W + 0.006), Y, 0]), [0.012, 0.04, 0.03], sk);
    }
    lathe(m('rust'), [[0, 0.03], [0.036, 0.03], [0.04, 0.026], [0.036, 0.022], [0, 0.022]], xf(), sk, { cols: 12 });
    cyl(m('main'), xf([0, 0.016, 0]), 0.006, 0.006, 0.014, sk, 6);
    // the chain and the stake
    for (let i = 0; i < 9; i++) { const a = i * 0.5, c = v3(0.33 + i * 0.022, 0.008, 0.02 + 0.03 * Math.sin(a)); lathe(m('main'), [[0.008, -0.0028], [0.0112, 0], [0.008, 0.0028], [0.0054, 0], [0.008, -0.0028]], xf([c.x, c.y, c.z], [i % 2 ? 90 * DEG : 0, 0.5 * Math.cos(a), 0], [1.5, 1, 1]), sk, { cols: 8 }); }
    sweep(m('main'), [v3(0.54, 0.13, 0.03), v3(0.54, 0.0, 0.03)], (f) => 0.01 * (1 - 0.3 * f), sk, { cols: 6, caps: true });
    ball(m('main'), xf([0.54, 0.13, 0.03], [0, 0, 0], [0.016, 0.008, 0.016]), sk, { rows: 4, cols: 8 });
    // the jaws, shut: each half a hoop, the teeth of the one between the other's
    for (const [name, s] of [['near', -1], ['far', 1]] as const) {
      const j = part(name), z = s * 0.006, hoop = Array.from({ length: 13 }, (_, i) => { const a = Math.PI * (i / 12); return v3(W * Math.cos(a), Y + R * Math.max(0, Math.sin(a)) ** 0.72, z); });
      sweep(j('main'), hoop, (): [number, number] => [0.0055, 0.0085], sk, { cols: 4, caps: true, up: new Vector3(0, 0, 1) });
      for (let i = 0; i < 9; i++) {
        if (worn >= 3 && i % 4 === 1) continue;
        const a = Math.PI * (0.14 + (0.72 * (i + (s > 0 ? 0.5 : 0))) / 9), c = v3(W * Math.cos(a), Y + R * Math.sin(a) ** 0.72, z);
        cyl(j('teeth'), along(v3(c.x, c.y, c.z - s * 0.012), v3(0, 0, -s)), 0.0006, 0.0055, 0.026, sk, 5);
      }
    }
  },
  moves: {
    near: { about: 'the jaw on the near side: up and shut, or pressed down flat', at: [0, JAWTRAP.y, 0], turn: [-84, 0, 0] },
    far: { about: 'the jaw on the far side', at: [0, JAWTRAP.y, 0], turn: [84, 0, 0] },
  },
});

reg({
  id: 'gamebird',
  label: 'Game bird',
  about: 'A brace of game: one shot bird hung from the fist by its feet, its wings fallen open and its head down, a ring round its neck and a long tail up past the fist: the bill 50 cm from the fist to +Z. `CarryHung`, `RaiseLantern`.',
  kind: 'food',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Breast', color: '#a5552e', kind: 'felt' }, wing: { label: 'Wings & tail', color: '#8d7350', kind: 'felt' }, head: { label: 'Head', color: '#234a3c', kind: 'felt' }, ring: { label: 'Neck ring', color: '#e6e2d6', kind: 'felt' }, leg: { label: 'Legs & bill', color: '#8f8a72', kind: 'plastic' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand, worn }) {
    const F = 0.5, at = hung(F);
    // the feet in the fist, the shanks down to the thighs
    for (const s of [-1, 1]) {
      sweep(m('leg'), [v3(s * 0.008, F + 0.03, 0.004), v3(s * 0.007, F - 0.03, 0), v3(s * 0.022, F - 0.1, 0)].map((q) => q.applyMatrix4(at)), 0.0052 * hand, sk, { cols: 6, caps: true });
      for (const t of [-1, 0, 1]) sweep(m('leg'), [v3(s * 0.008, F + 0.028, 0.004), v3(s * (0.014 + 0.004 * t), F + 0.045, 0.004 + t * 0.016), v3(s * 0.02, F + 0.052 - 0.006 * Math.abs(t), t * 0.034)].map((q) => q.applyMatrix4(at)), 0.0032, sk, { cols: 5, caps: true });
      ball(m('main'), xf([s * 0.03, F - 0.13, 0.004], [0, 0, s * 0.3], [0.024, 0.045, 0.028]).premultiply(at), sk, { rows: 6, cols: 8 });
    }
    // the body hangs breast ahead, the neck and head under it
    lathe(m('main'), [[0, 0.13], [0.022, 0.14], [0.044, 0.19], [0.062, 0.25], [0.066, 0.3], [0.05, 0.36], [0.02, 0.395], [0, 0.4]], at, sk, { cols: 14, warp: (q) => void (q.z *= q.z > 0 ? 1.1 : 0.82) });
    lathe(m('ring'), [[0.018, 0.142], [0.025, 0.135], [0.02, 0.126], [0.014, 0.124]], at, sk, { cols: 12 });
    sweep(m('head'), [v3(0, 0.134, 0), v3(0, 0.09, 0.004), v3(0.004, 0.06, 0.01)].map((q) => q.applyMatrix4(at)), (f) => 0.018 - 0.004 * f, sk, { cols: 8, caps: true });
    ball(m('head'), xf([0.004, 0.05, 0.014], [0.5, 0, 0], [0.0175, 0.024, 0.02]).premultiply(at), sk, { rows: 6, cols: 8 });
    cyl(m('leg'), along(v3(0.004, 0.028, 0.03), v3(0, -0.8, 0.5)).premultiply(at), 0.0014, 0.0068, 0.03, sk, 6);
    for (const s of [-1, 1]) {
      // a wing fallen open: three rows of feathers, broad at the wrist
      const o = xf([s * 0.045, 0.31, -0.012], [0.12, s * -0.3, s * (worn >= 2 ? 0.42 : 0.56)]).premultiply(at);
      for (let i = 0; i < 7; i++) cut(m('wing'), sk, [[-0.011, 0], [0.011, 0], [0.012, -0.12 - 0.012 * i], [0, -0.142 - 0.012 * i], [-0.012, -0.12 - 0.012 * i]], 0.0032, { m: xf([s * i * 0.013, 0.012 * i, 0.001 * i], [0, 0, s * (0.05 + 0.075 * i)]).premultiply(o) });
      ball(m('wing'), xf([s * 0.036, 0.018, 0.002], [0, 0, s * 0.72], [0.026, 0.07, 0.0125]).premultiply(o), sk, { rows: 6, cols: 8 });
    }
    // the tail, barred, up behind the fist
    for (let i = -2; i <= 2; i++) cut(m('wing'), sk, [[-0.008, 0], [0.008, 0], [0.007, 0.19 - 0.02 * Math.abs(i)], [0, 0.215 - 0.02 * Math.abs(i)], [-0.007, 0.19 - 0.02 * Math.abs(i)]], 0.003, { m: xf([i * 0.006, 0.38, -0.028 - 0.002 * Math.abs(i)], [-0.34, 0, -i * 0.07]).premultiply(at) });
  },
  spots: () => ({ foot: [0, 0, 0.5], up: [0, 0, -1] }),
});

reg({
  id: 'rabbit',
  label: 'Rabbit',
  about: 'A wild rabbit brought home from the snares, hung from the fist by its hind legs: its ears 56 cm from the fist to +Z, a white scut and a pale belly. `CarryHung`, `RaiseLantern`.',
  kind: 'food',
  channels: { main: { label: 'Coat', color: '#8c7355', kind: 'fur' }, belly: { label: 'Belly & scut', color: '#e4dccb', kind: 'fur' }, eye: { label: 'Eye', color: '#1c1715', kind: 'glass' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand }) {
    const F = 0.56, at = hung(F), q3 = (x: number, y: number, z: number) => v3(x, y, z).applyMatrix4(at);
    // the hind legs: the long feet up through the fist, the haunches under it
    for (const s of [-1, 1]) {
      sweep(m('main'), [q3(s * 0.009, F + 0.055, 0.006), q3(s * 0.008, F, 0), q3(s * 0.014, F - 0.06, -0.006), q3(s * 0.03, F - 0.12, 0.004)], (f) => (0.0095 + 0.011 * f * f) * hand, sk, { cols: 7, caps: true });
      ball(m('main'), xf([s * 0.03, F - 0.15, 0.002], [0, 0, s * 0.2], [0.03, 0.05, 0.036]).premultiply(at), sk, { rows: 6, cols: 8 });
    }
    sweep(m('main'), [q3(0, F - 0.13, -0.004), q3(0, F - 0.2, -0.008), q3(0, F - 0.29, -0.004), q3(0, F - 0.35, 0.004), q3(0, F - 0.39, 0.012)], (f): [number, number] => { const w = [0.044, 0.05, 0.046, 0.034, 0.02][Math.min(4, Math.round(f * 4))]; return [w, w * 0.9]; }, sk, { cols: 12, caps: true });
    ball(m('belly'), xf([0, F - 0.24, 0.02], [0.05, 0, 0], [0.034, 0.095, 0.03]).premultiply(at), sk, { rows: 7, cols: 10 });
    ball(m('belly'), xf([0, F - 0.125, -0.044], [0, 0, 0], [0.018, 0.022, 0.018]).premultiply(at), sk, { rows: 5, cols: 8 });
    // the forelegs hang past the head, the ears past the nose
    for (const s of [-1, 1]) {
      sweep(m('main'), [q3(s * 0.022, F - 0.34, 0.018), q3(s * 0.024, F - 0.4, 0.034), q3(s * 0.018, F - 0.455, 0.034)], (f) => 0.0125 - 0.004 * f, sk, { cols: 7, caps: true });
      ball(m('eye'), xf([s * 0.0225, F - 0.425, 0.014], [0, 0, 0], 0.0048).premultiply(at), sk, { rows: 4, cols: 6 });
      sweep(m('main'), [q3(s * 0.01, F - 0.415, -0.012), q3(s * 0.018, F - 0.47, -0.022), q3(s * 0.02, F - 0.53, -0.02), q3(s * 0.017, F - 0.56, -0.012)], (f): [number, number] => [0.0125 * Math.sin(Math.PI * (0.25 + 0.7 * f)), 0.0045], sk, { cols: 6, caps: true, up: new Vector3(1, 0, 0) });
    }
    ball(m('main'), xf([0, F - 0.425, 0.016], [0.55, 0, 0], [0.0245, 0.037, 0.029]).premultiply(at), sk, { rows: 7, cols: 10 });
    ball(m('belly'), xf([0, F - 0.452, 0.032], [0, 0, 0], [0.012, 0.012, 0.013]).premultiply(at), sk, { rows: 5, cols: 7 });
      },
  spots: () => ({ foot: [0, 0, 0.56], up: [0, 0, -1] }),
});

const BOLA = 0.66;
reg({
  id: 'bola',
  label: 'Bola',
  about: 'Three stones in rawhide on three plaited cords that are knotted together in the fist, to be whirled overhead and thrown at a beast\'s legs: 66 cm of cord. They swing from the fist, and spread as they fly (the cord `strings`); let go (`cordOf(bola).loose()`, which `Sling` does at its `launch`) the whole of it is gone from the hand. `Sling`.',
  kind: 'weapon',
  ...filed('prehistoric ancient americas frontier'),
  channels: { main: { label: 'Cords', color: '#9a7346', kind: 'leather' }, stone: { label: 'Stones', color: '#7a5a40', kind: 'leather' }, wrap: { label: 'Binding', color: '#b5432f', kind: 'cloth' } },
  grip: 'handle',
  thick: 0.02,
  build({ part, sk, hand }) {
    const s = part('strings'), n = 15;
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU + 0.5, c = Math.cos(a), d = Math.sin(a), pts = Array.from({ length: n + 1 }, (_, i) => { const f = i / n; return v3(c * (0.004 + 0.034 * f ** 3), d * (0.004 + 0.034 * f ** 3), f * (BOLA - 0.03 + 0.03 * k)); }), grid = s('main').grids.length / 3;
      sweep(s('main'), pts, 0.0042, sk, { cols: 5, caps: true });
      for (let i = 0; i < n + 3; i++) s('main').frame.push(grid, 0, i);
      ball(s('stone'), xf([c * 0.038, d * 0.038, BOLA - 0.01 + 0.03 * k], [0, 0, 0], 0.03), sk, { rows: 7, cols: 10 });
      ball(s('main'), xf([c * 0.038, d * 0.038, BOLA - 0.04 + 0.03 * k], [0, 0, 0], [0.009, 0.009, 0.008]), sk, { rows: 4, cols: 6 });
    }
    // the knot in the fist goes with them
    sweep(s('wrap'), [v3(0, 0, -0.09), v3(0, 0, -0.03), v3(0, 0, 0.01)], 0.0085 * hand, sk, { cols: 7, caps: true });
    ball(s('wrap'), xf([0, 0, 0.012], [0, 0, 0], [0.013, 0.013, 0.011]), sk, { rows: 4, cols: 7 });
  },
  cords: {
    strings: {
      about: 'its three cords and the stones on them', at: [0, 0.044, 0], out: [0, 1, 0], length: BOLA, thick: 0.012, points: 14, weight: 2.4, stiff: 0.02, drag: 0.3, tip: 0.06, tipThick: 0.03,
      // thrown it is away whole: what was in the fist is drawn together to nothing
      opens: { thrown: true, rate: 60, to: (_p, o) => void o.set(0, 0, 0) },
    },
  },
});

reg({
  id: 'boomerang',
  label: 'Boomerang',
  about: 'A throwing stick: a flat bent blade of hard wood 46 cm from tip to tip, held by one end with the bend out past the thumb and the other arm to +Z, bands painted across it. `Throw`; at close quarters `Attack`.',
  kind: 'weapon',
  ...filed('prehistoric ancient southseas nile'),
  channels: { main: { label: 'Wood', color: '#8a4f2c', kind: 'plastic' }, paint: { label: 'Bands', color: '#e3d3ae', kind: 'plastic' }, dark: { label: 'Dark bands', color: '#2c211b', kind: 'plastic' } },
  grip: 'handle',
  thick: [0.008, 0.018],
  build({ m, sk, hand, worn }) {
    const line = [v3(0, -0.07, -0.006), v3(0, 0.02, 0), v3(0, 0.12, 0.004), v3(0, 0.2, 0.024), v3(0, 0.245, 0.075), v3(0, 0.262, 0.15), v3(0, 0.268, worn >= 3 ? 0.225 : 0.25)];
    sweep(m('main'), line, (f): [number, number] => [0.0068 * hand, (0.0175 + 0.006 * Math.sin(Math.PI * f)) * (f > 0.98 || f < 0.02 ? 0.55 : 1) * hand], sk, { cols: 8, caps: true, up: new Vector3(1, 0, 0) });
    const band = (y: number, z: number, a: number, w: number, c: string) => box(m(c), xf([0, y, z], [a, 0, 0]), [0.0144 * hand, w, 0.0475 * hand], sk);
    band(0.09, 0.003, 0, 0.012, 'paint'); band(0.108, 0.004, 0.02, 0.006, 'dark'); band(0.124, 0.006, 0.05, 0.01, 'paint');
    band(0.263, 0.165, 88 * DEG, 0.012, 'paint'); band(0.264, 0.181, 88 * DEG, 0.006, 'dark'); band(0.265, 0.197, 88 * DEG, 0.01, 'paint');
  },
});

/** The spear thrower: from the fist back to its hook, and the dart that lies on it. */
export const ATLATL = { hook: -0.46, over: 0.026, dart: 1.65 };
reg({
  id: 'atlatl',
  label: 'Spear thrower and dart',
  about: 'A board that makes an arm longer, and the light dart it throws: the board back from the fist (-Y) to a hook 46 cm behind, the dart lying along it to +Z with its butt in the hook and its point 1.2 m out past the thumb (part `dart`, which turns on the hook as the board is swung up, and is gone when it is thrown). `Atlatl`.',
  kind: 'weapon',
  ...filed('prehistoric americas southseas'),
  channels: { main: { label: 'Board', color: '#7a5230', kind: 'plastic' }, wrap: { label: 'Binding', color: '#b89a68', kind: 'straw' }, shaft: { label: 'Dart', color: '#c2a06a', kind: 'plastic' }, feather: { label: 'Feathers', color: '#d8d2c2', kind: 'felt' }, point: { label: 'Point', color: '#3f4448', kind: 'plastic' }, bone: { label: 'Hook & weight', color: '#e0d6bd', kind: 'plastic' } },
  grip: 'handle',
  build({ m, part, sk, hand, worn }) {
    const H = ATLATL.hook, O = ATLATL.over;
    sweep(m('main'), [v3(0, 0.075, 0.002), v3(0, 0, 0), v3(0, -0.2, 0.002), v3(0, H - 0.02, 0.004)], (f): [number, number] => [(0.0125 + 0.006 * Math.sin(Math.PI * f)) * hand, (0.0095 - 0.003 * f) * hand], sk, { cols: 8, caps: true, up: new Vector3(1, 0, 0) });
    for (let i = 0; i < 6; i++) box(m('wrap'), xf([0, -0.062 + i * 0.012, 0], [0, 0, 0.12]), [0.031 * hand, 0.006, 0.0215 * hand], sk);
    // the hook the dart's butt sits in, and a weight under the board
    sweep(m('bone'), [v3(0, H - 0.03, 0.006), v3(0, H - 0.022, O - 0.004), v3(0, H - 0.006, O)], (f) => 0.0065 - 0.004 * f, sk, { cols: 6, caps: true });
    ball(m('bone'), xf([0, H + 0.14, -0.012], [0, 0, 0], [0.014, 0.034, 0.012]), sk, { rows: 5, cols: 8 });
    const d = part('dart'), y0 = H - 0.004, y1 = y0 + ATLATL.dart;
    cyl(d('shaft'), xf([0, (y0 + y1) / 2, O]), 0.0055, 0.0062, y1 - y0, sk, 7);
    for (let k = 0; k < 3; k++) if (worn < 3 || k) cut(d('feather'), sk, [[0.005, 0.03], [0.024, 0.045], [0.022, 0.14], [0.005, 0.165]], 0.0014, { m: xf([0, y0, O], [0, (k / 3) * TAU, 0]) });
    for (const y of [0.028, 0.168]) cyl(d('wrap'), xf([0, y0 + y, O]), 0.0072, 0.0072, 0.012, sk, 7);
    cyl(d('wrap'), xf([0, y1 - 0.01, O]), 0.007, 0.0082, 0.03, sk, 7);
    cut(d('point'), sk, [[0, 0.075], [0.013, 0.028], [0.0105, 0.006], [0.004, 0], [-0.004, 0], [-0.0105, 0.006], [-0.013, 0.028]], 0.006, { m: xf([0, y1, O]) });
  },
  moves: { dart: { about: 'the dart: along the board, or level still with the board swung up behind it', at: [0, ATLATL.hook, ATLATL.over], turn: [80, 0, 0] } },
});

reg({
  id: 'falcon',
  label: 'Falcon on the fist',
  about: 'A hunting falcon on a gloved fist: it stands on the thumb and the forefinger with its breast to +Z, 36 cm from its feet to its crown, leather jesses from its legs down into the fist and a bell on one. Its head turns (part `head`) and its wings open (parts `left` and `right`). The glove is worn: `hawkglove`. `Falcon`.',
  kind: 'toy',
  ...filed('medieval-steam steppe mideast | modern'),
  channels: { main: { label: 'Back & wings', color: '#4d5560', kind: 'felt' }, breast: { label: 'Breast', color: '#e2d8c4', kind: 'felt' }, bar: { label: 'Bars', color: '#5b4a3c', kind: 'felt' }, bill: { label: 'Bill & claws', color: '#2b2c2f', kind: 'plastic' }, skin: { label: 'Legs', color: '#dcb23a', kind: 'plastic' }, jess: { label: 'Jesses', color: '#7a4327', kind: 'leather' }, bell: { label: 'Bell', color: '#d0a640', kind: 'metal' } },
  grip: 'handle',
  thick: 0.011,
  build({ m, part, sk, hand }) {
    const Y = 0.052 * hand, up = (x: number, y: number, z: number) => v3(x, Y + y, z);
    // jesses into the fist
    rod(m('jess'), sk, 0.0055, -0.075, 0.05, { segs: 6 });
    sweep(m('jess'), [v3(0, -0.07, 0), v3(0.004, -0.13, 0.004), v3(-0.004, -0.2, -0.002)], (): [number, number] => [0.006, 0.002], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
    for (const s of [-1, 1]) {
      // the feet: three toes ahead, one behind; the shanks up into feathered thighs
      for (const [x, z] of [[-0.012, 0.03], [0, 0.036], [0.012, 0.03], [0, -0.022]]) sweep(m('skin'), [up(s * 0.021, 0.014, 0), up(s * 0.021 + x * 0.7, 0.011, z * 0.6), up(s * 0.021 + x, 0.001, z)], (f) => 0.0052 - 0.0016 * f, sk, { cols: 5, caps: true });
      for (const [x, z] of [[-0.012, 0.03], [0, 0.036], [0.012, 0.03], [0, -0.022]]) cyl(m('bill'), along(v3(s * 0.021 + x * 1.08, Y - 0.004, z * 1.12), v3(0, -0.8, z > 0 ? 0.6 : -0.6)), 0.0005, 0.0028, 0.012, sk, 5);
      sweep(m('skin'), [up(s * 0.021, 0.01, 0), up(s * 0.022, 0.045, -0.002)], 0.0056, sk, { cols: 6, caps: true });
      lathe(m('jess'), [[0.0062, -0.005], [0.0082, 0], [0.0062, 0.005]], xf([s * 0.0215, Y + 0.024, -0.001]), sk, { cols: 8 });
      sweep(m('jess'), [up(s * 0.0215, 0.022, 0.008), up(s * 0.016, 0.006, 0.02), v3(s * 0.006, Y - 0.02, 0.016), v3(0, Y - 0.046, 0.002)], (): [number, number] => [0.004, 0.0014], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
      ball(m('breast'), xf([s * 0.025, Y + 0.074, 0.002], [0.1, 0, s * -0.1], [0.021, 0.042, 0.027]), sk, { rows: 6, cols: 8 });
    }
    ball(m('bell'), xf([0.03, Y + 0.036, 0.004], [0, 0, 0], 0.008), sk, { rows: 5, cols: 7 });
    // the body, upright, a pale barred breast and a slate back; the tail down behind the fist
    const body: [number, number][] = [[0, 0.055], [0.022, 0.07], [0.042, 0.12], [0.053, 0.18], [0.052, 0.225], [0.036, 0.268], [0.022, 0.285]], lean = xf([0, Y, -0.004], [-7 * DEG, 0, 0]);
    lathe(m('breast'), body, lean, sk, { cols: 12, arc: [-10 * DEG, 190 * DEG], warp: (q) => void (q.z *= 1.02) });
    lathe(m('main'), body, lean, sk, { cols: 12, arc: [190 * DEG, 350 * DEG], warp: (q) => void (q.z *= 0.86) });
    for (let i = 0; i < 16; i++) { const row = Math.floor(i / 4), a = (90 + (i % 4 - 1.5) * 32 + (row % 2) * 14) * DEG, y = 0.11 + row * 0.034, r = [0.0405, 0.0505, 0.0535, 0.05][row]; ball(m('bar'), xf([r * Math.cos(a), y, r * Math.sin(a) * 1.02], [0, -a + Math.PI / 2, 0], [0.0085, 0.0035, 0.0018]).premultiply(lean), sk, { rows: 3, cols: 5 }); }
    for (let i = -2; i <= 2; i++) cut(m('main'), sk, [[-0.01, 0], [0.01, 0], [0.011, -0.15], [0, -0.165], [-0.011, -0.15]], 0.003, { m: xf([i * 0.007, Y + 0.085, -0.034 - 0.002 * Math.abs(i)], [18 * DEG, 0, i * 0.05]) });
    // the wings, folded along the back, their points crossed over the tail
    for (const [name, s] of [['left', 1], ['right', -1]] as const) {
      const w = part(name)('main');
      ball(w, xf([s * 0.043, Y + 0.215, -0.012], [0.12, s * 0.25, s * -0.1], [0.016, 0.052, 0.032]), sk, { rows: 7, cols: 9 });
      for (let i = 0; i < 6; i++) cut(w, sk, [[-0.011, 0.01], [0.011, 0.01], [0.0115, -0.13 - 0.018 * i], [0, -0.152 - 0.018 * i], [-0.0115, -0.13 - 0.018 * i]], 0.0026, { m: xf([s * (0.049 - 0.005 * i), Y + 0.215 - 0.004 * i, -0.012 - 0.0075 * i], [(5 + 2.2 * i) * DEG, s * (68 - 9 * i) * DEG, 0]) });
    }
    // the head: a dark hood of feathers, a moustache under the eye, a hooked bill
    const h = part('head'), c = [0, Y + 0.302, 0.018] as [number, number, number];
    ball(h('main'), xf(c, [0.2, 0, 0], [0.0275, 0.029, 0.031]), sk, { rows: 8, cols: 12 });
    ball(h('breast'), xf([0, c[1] - 0.012, c[2] + 0.008], [0, 0, 0], [0.0235, 0.021, 0.026]), sk, { rows: 6, cols: 10 });
    sweep(h('skin'), [v3(0, c[1] + 0.001, c[2] + 0.024), v3(0, c[1] + 0.001, c[2] + 0.034)], 0.0066, sk, { cols: 7, caps: true });
    sweep(h('bill'), [v3(0, c[1] + 0.001, c[2] + 0.033), v3(0, c[1] - 0.002, c[2] + 0.043), v3(0, c[1] - 0.012, c[2] + 0.047)], (f) => 0.0064 * (1 - 0.82 * f), sk, { cols: 7, caps: true });
    for (const s of [-1, 1]) {
      ball(h('skin'), xf([s * 0.022, c[1] + 0.005, c[2] + 0.0135], [0, 0, 0], [0.0048, 0.0072, 0.0072]), sk, { rows: 4, cols: 8 });
      ball(h('bill'), xf([s * 0.0238, c[1] + 0.005, c[2] + 0.0145], [0, 0, 0], [0.0042, 0.0054, 0.0054]), sk, { rows: 4, cols: 8 });
      ball(h('main'), xf([s * 0.0215, c[1] - 0.011, c[2] + 0.012], [0, 0, s * 0.2], [0.004, 0.012, 0.005]), sk, { rows: 4, cols: 6 });
    }
  },
  moves: {
    head: { about: 'its head: looking ahead over the fist, or round over its left shoulder', at: [0, 0.052 + 0.285, 0.006], turn: [0, 62, 0] },
    left: { about: 'its left wing, folded or thrown open', at: [0.036, 0.052 + 0.245, -0.004], turn: [12, -58, 96] },
    right: { about: 'its right wing', at: [-0.036, 0.052 + 0.245, -0.004], turn: [12, 58, -96] },
  },
});
