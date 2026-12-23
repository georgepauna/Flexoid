import { Matrix4, Vector3 } from 'three';
import { DEG, lerp, TAU } from '../core/math';
import { sweep } from '../core/builder';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { arc, circle, cut, EDGE, FLAT, onPalm, PALM, reg, rod } from './base';
import { bound, PISTOL } from './arms';
import { CHAINSAW } from './craft';
import { cordTube } from './cords';
import { filed } from '../parts/worlds';

// What few people ever need and nothing else will do for: the corkscrew, the rug beater, the tally of a debt cut into a
// stick, the box that is pushed down when everybody is behind the wall.

const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);
const round = (r: number) => xf([0, 0, 0], [0, 0, 0], [r, r, r]);
/** A thing that hangs from the fist by what is over its top: built standing on its foot, `drop` under the fist. */
const under = (drop: number) => xf([0, 0, drop], [-90 * DEG, 0, 0]);
/** A line of points in a frame. */
const inM = (M: Matrix4, pts: [number, number, number][]) => pts.map((p) => v3(...p).applyMatrix4(M));

reg({
  id: 'corkscrew',
  label: 'Corkscrew',
  about: 'A turned wooden handle across the fist and a steel worm out between the fingers (+Z), 8 cm to its point. Somebody forgot it, and there are eleven people on the beach. `Give`, `Take`; `Stab`, in a kitchen.',
  kind: 'tool',
  ...filed('sail-modern'),
  channels: { main: { label: 'Handle', color: '#7a4a2a', kind: 'plastic' }, metal: { label: 'Worm', color: '#b9bfc4', kind: 'metal' } },
  grip: 'handle',
  thick: 0.026,
  build({ m, sk, worn }) {
    lathe(m('main'), [[0, -0.046], [0.0085, -0.045], [0.0135, -0.034], [0.0115, -0.014], [0.0128, 0], [0.0115, 0.014], [0.0135, 0.034], [0.0085, 0.045], [0, 0.046]], FLAT, sk, { cols: 12 });
    cyl(m('metal'), xf([0, 0, 0.021], [90 * DEG, 0, 0]), 0.0042, 0.0042, 0.022, sk, 8);
    const N = 34, end = worn >= 3 ? 0.066 : 0.092; sweep(m('metal'), [v3(0, 0, 0.03), ...Array.from({ length: N }, (_, i) => { const f = i / (N - 1), a = f * TAU * 4.5, r = 0.0052 * Math.min(1, f * 6) * (1 - 0.5 * Math.max(0, f - 0.8) * 5); return v3(r * Math.cos(a), r * Math.sin(a), 0.034 + f * (end - 0.034)); })], (f) => 0.0019 * (1 - 0.6 * f), sk, { cols: 5, caps: true });
  },
});

reg({
  id: 'nutcracker',
  label: 'Nutcracker',
  about: 'Two jointed arms of plated iron, ridged where the nut goes, both in one fist with a walnut between them past the thumb. `Give`, `Take`; `Repair` when there is none and a nut has to be turned.',
  kind: 'tool',
  ...filed('renaissance-modern'),
  channels: { main: { label: 'Arms', color: '#b9bfc4', kind: 'metal' }, nut: { label: 'Walnut', color: '#b48a56', kind: 'felt' } },
  grip: 'handle',
  thick: [0.02, 0.036],
  moves: { arm: { about: 'the far arm, squeezed home', at: [0, 0.128, 0.002], turn: [7, 0, 0] } },
  build({ m, part, sk, worn }) {
    const one = (sink: ReturnType<typeof m>, s: number) => { sweep(sink, [v3(0, -0.07, s * 0.021), v3(0, -0.02, s * 0.016), v3(0, 0.03, s * 0.0125), v3(0, 0.07, s * 0.018), v3(0, 0.096, s * 0.017), v3(0, 0.126, s * 0.006)], (f): [number, number] => [0.0052 + 0.0012 * Math.sin(Math.PI * f), 0.0036], sk, { cols: 8, caps: true, up: v3(1, 0, 0) }); for (let i = 0; i < 4; i++) box(sink, xf([0, 0.07 + i * 0.008, s * 0.0145]), [0.011, 0.0025, 0.003], sk); ball(sink, xf([0, -0.072, s * 0.021]).multiply(round(0.0062)), sk, { rows: 5, cols: 8 }); };
    one(m('main'), -1); one(part('arm')('main'), 1);
    cyl(m('main'), xf([0, 0.128, 0], [0, 0, 90 * DEG]), 0.0058, 0.0058, 0.017, sk, 10);
    if (worn < 3) { ball(m('nut'), xf([0, 0.083, 0], [0.3, 0, 0], [0.0145, 0.0165, 0.0135]), sk, { rows: 8, cols: 12, warp: (q) => q.multiplyScalar(1 + 0.05 * Math.sin(q.y * 9) * Math.cos(q.x * 7)) }); }
  },
});

reg({
  id: 'rugbeater',
  label: 'Rug beater',
  about: 'A bent cane beater: 38 cm of bound handle and stem, and then a knot of loops as broad as a tray, 72 cm in all. Every child in the street knows the sound of it. `Slash`, `Attack`, at a rug over a rail.',
  kind: 'tool',
  ...filed('steam-modern'),
  channels: { main: { label: 'Cane', color: '#c79a55', kind: 'straw' }, wrap: { label: 'Binding', color: '#8a5f2c', kind: 'straw' } },
  grip: 'handle',
  thick: 0.026,
  build({ m, sk, hand, worn }) {
    const r = 0.0125 * hand; bound(m('wrap'), m('wrap'), sk, r, -0.11, 0.08, 6); rod(m('main'), sk, r * 0.86, 0.06, 0.26);
    // three canes laid side by side as one line: out in a wide loop, over itself, and home
    const line = (k: number): Vector3[] => Array.from({ length: 49 }, (_, i) => { const a = (i / 48) * TAU, R = 0.118 + k * 0.0075, w = 1 - 0.32 * Math.cos(2 * a); return v3(R * w * Math.sin(a), 0.41 - 0.15 * Math.cos(a) - 0.012 * k * Math.cos(a), 0.004 * Math.sin(3 * a)); });
    for (const k of worn >= 3 ? [0, 1] : [-1, 0, 1]) sweep(m('main'), line(k), 0.0036, sk, { cols: 5 });
    for (const s of [1, -1]) for (const k of [0, 1]) sweep(m('main'), [v3(s * (0.006 + 0.006 * k), 0.25, s * 0.002), v3(s * (0.055 + 0.007 * k), 0.33, s * 0.006), v3(s * (0.034 + 0.007 * k), 0.42, 0), v3(-s * (0.034 + 0.007 * k), 0.47, -s * 0.006), v3(-s * (0.022 + 0.005 * k), 0.535, 0), v3(0, 0.556, 0)], 0.0034, sk, { cols: 5 });
    for (const y of [0.245, 0.262, 0.56]) rod(m('wrap'), sk, y > 0.5 ? 0.011 : 0.0145, y - 0.006, y + 0.006);
  },
});

reg({
  id: 'soap',
  label: 'Bar of soap',
  about: 'A bar of soap 9 cm long on the open palm, a word pressed into it that has nearly been washed away, some suds. `Give`, `Take`; `Wash`.',
  kind: 'tool',
  ...filed('medieval-modern mideast mediterranean | ancient scifi'),
  channels: { main: { label: 'Soap', color: '#e6d9b4', kind: 'plastic' }, mark: { label: 'Stamp', color: '#c9b98c', kind: 'plastic' }, foam: { label: 'Suds', color: '#f7fbfd', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = onPalm(), k = worn >= 2 ? 0.74 : 1;
    ball(m('main'), lie.clone().multiply(xf([0, 0, 0.0145 * k], [0, 0, 0], [0.046 * k, 0.029 * k, 0.0145 * k])), sk, { rows: 9, cols: 20, warp: (q) => { q.x = Math.sign(q.x) * Math.abs(q.x) ** 0.6; q.y = Math.sign(q.y) * Math.abs(q.y) ** 0.65; q.z = Math.sign(q.z) * Math.abs(q.z) ** 0.7; } });
    if (worn < 2) for (let i = 0; i < 5; i++) box(m('mark'), lie.clone().multiply(xf([-0.02 + i * 0.01, 0, 0.029], [0, 0, (i % 2 ? 1 : -1) * 0.3])), [0.0022, 0.013 - 0.003 * (i % 3), 0.0012], sk);
    for (const [x, y, r] of [[0.03, 0.02, 0.0065], [0.037, 0.012, 0.0045], [-0.03, -0.02, 0.0055], [-0.02, -0.024, 0.004], [0.024, 0.026, 0.0035]]) ball(m('foam'), lie.clone().multiply(xf([x * k, y * k, 0.02 * k])).multiply(round(r)), sk, { rows: 5, cols: 8 });
  },
});

reg({
  id: 'chamberpot',
  label: 'Chamber pot',
  about: 'A glazed pot with a roll of a rim, one handle and a lid, carried hanging from the fist by the handle, a little away from oneself. `CarryHung`, `SetDownPail`, `PourOut`.',
  kind: 'vessel',
  ...filed('ancient medieval-steam'),
  channels: { main: { label: 'Glaze', color: '#eceadf', kind: 'plastic' }, trim: { label: 'Painted band', color: '#3f5f94', kind: 'plastic' }, lid: { label: 'Lid', color: '#8a6238', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.02,
  hangs: true,
  build({ m, sk, worn }) {
    // (it stands 19 cm under the fist, its handle at its side: hung so, the pot is beside the leg)
    const D = under(0.2), C = xf([0, 0, 0.0]), at = D.clone().multiply(C);
    lathe(m('main'), [[0, 0], [0.066, 0], [0.07, 0.008], [0.092, 0.05], [0.095, 0.085], [0.084, 0.118], [0.088, 0.13], [0.1, 0.136], [0.101, 0.142], [0.09, 0.144], [0.08, 0.135], [0.078, 0.118], [0.089, 0.085], [0, 0.02]], at, sk, { cols: 26 });
    for (const y of [0.066, 0.078]) lathe(m('trim'), [[0.0946, y - 0.0025], [0.0962, y - 0.001], [0.0962, y + 0.001], [0.0946, y + 0.0025]], at, sk, { cols: 26 });
    if (worn < 3) { lathe(m('lid'), [[0.093, 0.145], [0.094, 0.151], [0.03, 0.156], [0.012, 0.157], [0.0085, 0.163], [0.013, 0.17], [0.008, 0.175], [0, 0.176]], at, sk, { cols: 22 }); }
    // a bail over the top, ears at the rim
    sweep(m('main'), inM(at, arc(0, 0.13, 0.092, 4, 176, 16).map(([x, y]) => [x, 0.132 + (y - 0.13) * 0.76, 0])), 0.0062, sk, { cols: 8 });
    for (const s of [1, -1]) ball(m('main'), at.clone().multiply(xf([s * 0.094, 0.132, 0])).multiply(round(0.0115)), sk, { rows: 6, cols: 8 });
  },
  spots: () => ({ foot: [0, 0, 0.2] as [number, number, number], up: [0, 0, -1] as [number, number, number] }),
});

/** Where the keys of the typewriter are over the table it stands on (up, ahead of its front edge). */
export const TYPEWRITER = { keys: [0.075, 0.09] as [number, number] };
reg({
  id: 'typewriter',
  label: 'Typewriter',
  about: 'A black office typewriter with four rows of round keys, a basket of type bars, a roller with half a letter in it and a lever to push it back with (`carriage` slides it): stood on a table with its keys to whoever types (-Z). `Type`.',
  kind: 'stand',
  ...filed('steam-modern | wasteland'),
  channels: { main: { label: 'Enamel', color: '#1f2023', kind: 'metal' }, key: { label: 'Keys', color: '#e9e4d2', kind: 'plastic' }, metal: { label: 'Rims & levers', color: '#b9bfc4', kind: 'metal' }, roller: { label: 'Roller', color: '#2f3033', kind: 'rubber' }, paper: { label: 'Paper', color: '#f3eedd', kind: 'felt' }, lines: { label: 'Typing', color: '#35302a', kind: 'felt' } },
  grip: 'item',
  tall: 0.24,
  moves: { carriage: { about: 'the roller with the paper in it, run along to the end of the line', at: [0, 0.165, 0.25], slide: [0.14, 0, 0] } },
  build({ m, part, sk, worn }) {
    // the case: high behind, falling away to the keys; feet under it
    for (const s of [1, -1]) cut(m('main'), sk, [[0.02, 0.012], [0.3, 0.012], [0.305, 0.13], [0.2, 0.135], [0.17, 0.09], [0.03, 0.035]], 0.012, { m: xf([s * 0.155, 0, 0]).multiply(EDGE) });
    box(m('main'), xf([0, 0.02, 0.16]), [0.31, 0.018, 0.28], sk); box(m('main'), xf([0, 0.075, 0.298]), [0.31, 0.11, 0.012], sk); box(m('main'), xf([0, 0.13, 0.25], [6 * DEG, 0, 0]), [0.31, 0.012, 0.09], sk);
    for (const s of [1, -1]) for (const z of [0.05, 0.28]) cyl(m('roller'), xf([s * 0.14, 0.006, z]), 0.014, 0.016, 0.012, sk, 10);
    // keys on stalks, four rows climbing away; the bar in front of them
    for (let r = 0; r < 4; r++) for (let i = 0; i < 10; i++) { if (worn >= 3 && (r * 10 + i) % 13 === 5) continue; const x = (4.5 - i) * 0.0272 - (r % 2 ? 0.007 : 0), y = 0.05 + r * 0.0125, z = 0.048 + r * 0.0265; lathe(m('metal'), [[0, y], [0.0098, y], [0.0104, y + 0.003], [0.0088, y + 0.0038]], xf([x, 0, z]), sk, { cols: 9 }); lathe(m('key'), [[0.0088, y + 0.0032], [0, y + 0.0036]], xf([x, 0, z]), sk, { cols: 9 }); sweep(m('metal'), [v3(x, y, z), v3(x, y - 0.012, z + 0.012)], 0.0018, sk, { cols: 4 }); }
    cyl(m('main'), xf([0, 0.04, 0.024], [0, 0, 90 * DEG]), 0.0065, 0.0065, 0.17, sk, 8);
    // the basket: type bars fanned in a half ring
    for (let i = 0; i < 19; i++) { const a = lerp(16, 164, i / 18) * DEG, c = Math.cos(a), s = Math.sin(a); sweep(m('metal'), [v3(0.028 * c, 0.108, 0.19 - 0.018 * s), v3(0.082 * c, 0.1 - 0.004 * s, 0.19 - 0.052 * s)], 0.0019, sk, { cols: 4, caps: true }); }
    sweep(m('main'), arc(0, 0, 0.088, 10, 170, 16).map(([x, y]) => v3(x, 0.098, 0.192 - y * 0.62)), 0.005, sk, { cols: 6, caps: true });
    // spools of ribbon, and the carriage
    for (const s of [1, -1]) lathe(m('metal'), [[0, 0.135], [0.023, 0.135], [0.0235, 0.139], [0.006, 0.142], [0, 0.146]], xf([s * 0.098, 0, 0.228]), sk, { cols: 16 });
    const K = part('carriage'), Y = 0.165, Z = 0.262; cyl(K('roller'), xf([0, Y, Z], [0, 0, 90 * DEG]), 0.0185, 0.0185, 0.27, sk, 16); for (const s of [1, -1]) { cyl(K('main'), xf([s * 0.15, Y, Z], [0, 0, 90 * DEG]), 0.02, 0.02, 0.018, sk, 14); cyl(K('metal'), xf([s * 0.142, Y, Z], [0, 0, 90 * DEG]), 0.022, 0.022, 0.004, sk, 14); } box(K('main'), xf([0, Y - 0.018, Z + 0.012]), [0.27, 0.01, 0.034], sk);
    sweep(K('metal'), [v3(0.15, Y + 0.006, Z - 0.01), v3(0.168, Y + 0.03, Z - 0.05), v3(0.166, Y + 0.034, Z - 0.075)], (f): [number, number] => [0.0036, 0.0052 - 0.002 * f], sk, { cols: 6, caps: true });
    const W = 0.096;
    const P = xf([0, Y + 0.012, Z + 0.012], [16 * DEG, 0, 0]); box(K('paper'), P.clone().multiply(xf([0, 0.065, 0])), [W * 2, 0.13, 0.0012], sk); for (let i = 0; i < 7; i++) box(K('lines'), P.clone().multiply(xf([i === 6 ? 0.022 : i % 3 === 2 ? 0.01 : 0, 0.112 - i * 0.014, -0.0012])), [W * 1.66 - (i === 6 ? 0.07 : i % 3 === 2 ? 0.02 : 0), 0.0028, 0.0008], sk);
  },
  spots: () => ({ foot: [0, 0, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number], keys: [0, TYPEWRITER.keys[0], TYPEWRITER.keys[1]] as [number, number, number] }),
});

reg({
  id: 'telegraphkey',
  label: 'Telegraph key',
  about: 'A brass key on a board with a spring, two binding posts and a knob that is pressed down (`key`), its wires run off behind: on a table, the knob to whoever sends (-Z). `Hack`, `PressButton`.',
  kind: 'device',
  ...filed('steam machine | wasteland'),
  channels: { main: { label: 'Board', color: '#6b4024', kind: 'plastic' }, metal: { label: 'Brass', color: '#c9a03c', kind: 'metal' }, knob: { label: 'Knob', color: '#1e1c1b', kind: 'plastic' }, wire: { label: 'Wires', color: '#2f5a3a', kind: 'rubber' } },
  grip: 'item',
  moves: { key: { about: 'the lever, pressed until it touches', at: [0, 0.034, 0.085], turn: [-4, 0, 0] } },
  build({ m, part, sk, worn }) {
    box(m('main'), xf([0, 0.008, 0.075]), [0.085, 0.016, 0.16], sk); box(m('main'), xf([0, 0.018, 0.075]), [0.074, 0.005, 0.148], sk); box(m('metal'), xf([0, 0.022, 0.08]), [0.032, 0.004, 0.11], sk);
    for (const s of [1, -1]) { sweep(m('metal'), [v3(s * 0.0165, 0.022, 0.085), v3(s * 0.0165, 0.042, 0.085)], 0.0045, sk, { cols: 7, caps: true }); lathe(m('metal'), [[0, 0.02], [0.007, 0.02], [0.007, 0.03], [0.004, 0.033], [0.0085, 0.037], [0.0085, 0.043], [0, 0.045]], xf([s * 0.028, 0, 0.136]), sk, { cols: 10 }); if (worn < 3 || s > 0) sweep(m('wire'), [v3(s * 0.028, 0.034, 0.138), v3(s * 0.024, 0.03, 0.17), v3(s * 0.016, 0.004, 0.2), v3(s * 0.006, 0.004, 0.26)], 0.0024, sk, { cols: 5, caps: true }); }
    const K = part('key'); sweep(K('metal'), [v3(0, 0.035, 0.012), v3(0, 0.037, 0.05), v3(0, 0.038, 0.085), v3(0, 0.036, 0.13)], (f): [number, number] => [0.0055 + 0.002 * Math.sin(Math.PI * f), 0.0032], sk, { cols: 7, caps: true, up: v3(1, 0, 0) }); cyl(K('metal'), xf([0, 0.038, 0.085], [0, 0, 90 * DEG]), 0.0042, 0.0042, 0.034, sk, 8);
    lathe(K('knob'), [[0.004, 0.036], [0.008, 0.042], [0.0165, 0.047], [0.0175, 0.051], [0.015, 0.055], [0, 0.0565]], xf([0, 0, 0.012]), sk, { cols: 16 });
    sweep(m('metal'), Array.from({ length: 21 }, (_, i) => v3(0.004 * Math.cos(i * 1.2), 0.024 + i * 0.0006, 0.055 + 0.004 * Math.sin(i * 1.2))), 0.0009, sk, { cols: 4 }); cyl(m('metal'), xf([0, 0.028, 0.018]), 0.0036, 0.0036, 0.008, sk, 8);
  },
  spots: () => ({ foot: [0, 0, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number] }),
});

/** How long the stick of a signal flag is past the fist, and its cloth. */
export const SIGNALFLAG = { stick: 0.5, cloth: 0.4 };
reg({
  id: 'signalflag',
  label: 'Signal flag',
  about: 'A hand flag 40 cm square, halved corner to corner in two colours, on a short stick: one for each hand, held out straight in the eight places that make the letters. `Signal`; `WaveFlag`.',
  kind: 'token',
  ...filed('sail-modern scifi | wasteland'),
  channels: { main: { label: 'Stick', color: '#8a6238', kind: 'plastic' }, cloth: { label: 'Red half', color: '#c8321f', kind: 'cloth' }, second: { label: 'Yellow half', color: '#f0c43a', kind: 'cloth' } },
  grip: 'handle',
  thick: 0.024,
  build({ m, sk, hand, worn }) {
    const S = SIGNALFLAG.cloth, y1 = SIGNALFLAG.stick, y0 = y1 - S, n = 16; rod(m('main'), sk, 0.0115 * hand, -0.09, y1 + 0.012); ball(m('main'), xf([0, y1 + 0.016, 0]).multiply(round(0.0145)), sk, { rows: 6, cols: 9 });
    // two triangles of cloth out to +Z with a soft wave; the seam runs from the top at the stick down to the free corner
    const wave = (f: number, y: number) => 0.012 * f * Math.sin(f * 7 + y * 9), half = (sink: ReturnType<typeof m>, up: boolean) => { const cols = worn >= 3 && !up ? n - 4 : n; sweep(sink, Array.from({ length: cols + 1 }, (_, i) => { const f = (i / n) * 0.985 + 0.005, seam = y1 - f * S, mid = up ? (seam + y1) / 2 : (seam + y0) / 2; return v3(wave(f, mid), mid, 0.008 + f * S); }), (u): [number, number] => { const f = ((u * cols) / n) * 0.985 + 0.005; return [0.0014, Math.max(0.001, (up ? f * S : S - f * S) / 2)]; }, sk, { cols: 6, up: v3(1, 0, 0) }); };
    half(m('cloth'), true); half(m('second'), false);
  },
});

reg({
  id: 'tallystick',
  label: 'Tally stick',
  about: 'A squared stick of hazel 22 cm long with the sum cut across it in notches, broad ones for the pounds and fine ones for the pence, and split down its length so that each side of the bargain has the same: neither can add to it. `Give`, `Take`, `CountFingers`.',
  kind: 'writing',
  ...filed('prehistoric ancient medieval renaissance europe | sail steam'),
  channels: { main: { label: 'Wood', color: '#c9a56e', kind: 'plastic' }, cut: { label: 'Notches', color: '#6b4a2a', kind: 'felt' }, cord: { label: 'Cord', color: '#8a6a45', kind: 'straw' } },
  grip: 'handle',
  thick: 0.018,
  build({ m, sk, worn }) {
    const end = worn >= 3 ? 0.11 : 0.15; cut(m('main'), sk, [[-0.0085, -0.07], [0.0085, -0.07], [0.0085, end - 0.012], [0.004, end], [-0.0085, end - 0.004]], 0.013, {});
    let y = 0.045; for (const w of [0.007, 0.007, 0.007, 0.0042, 0.0042, 0.0042, 0.0042, 0.0022, 0.0022, 0.0022]) { if (y > end - 0.012) break; box(m('cut'), xf([0, y, 0.0062]), [0.0178, w, 0.0016], sk); y += w + 0.0044; }
    for (let i = 0; i < 4; i++) box(m('cut'), xf([0, -0.056 + i * 0.0055, 0.0064], [0, 0, i % 2 ? 0.6 : -0.6]), [0.012, 0.0013, 0.0012], sk);
    sweep(m('cord'), [v3(0, -0.066, 0.007), v3(0.012, -0.085, 0.004), v3(0.006, -0.12, 0), v3(-0.008, -0.1, -0.004), v3(0, -0.068, -0.006)], 0.0019, sk, { cols: 5 });
  },
});

reg({
  id: 'bambooslips',
  label: 'Book of bamboo slips',
  about: 'A book from before there was paper: eighteen narrow slips of bamboo with a column of writing each, tied side by side with two cords, the end of it still rolled: open on the left hand as the `book` is, the writing to +Z. `Read`; `Give`.',
  kind: 'writing',
  ...filed('ancient eastasia | medieval'),
  channels: { main: { label: 'Bamboo', color: '#cdae6e', kind: 'straw' }, cord: { label: 'Cords', color: '#8a3a2a', kind: 'straw' }, ink: { label: 'Writing', color: '#1d1815', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    const y = 0.05, W = 0.0112, H = 0.24, N = 18; let x = -0.1, z = 0.003 - PALM * hand, a = 0;
    for (let i = 0; i < N; i++) {
      // flat for twelve, then round into the roll at its left end
      const M = xf([x + (W / 2) * Math.cos(a), y, z + (W / 2) * Math.sin(a)], [0, -a, 0]);
      if (!(worn >= 3 && i === 4)) { box(m('main'), M, [W - 0.0012, H * (1 - 0.01 * (i % 3)), 0.0026], sk); if (i < 12) { let v = H / 2 - 0.022; for (let k = 0; v > -H / 2 + 0.03 && !(i === 11 && k > 5); k++) { const h = 0.0052 + 0.002 * ((i * 3 + k) % 3); box(m('ink'), M.clone().multiply(xf([0, v, 0.0016], [0, 0, k % 2 ? 0.3 : -0.2])), [0.0052, 0.0012, 0.0008], sk); box(m('ink'), M.clone().multiply(xf([(k % 3 - 1) * 0.0014, v - 0.002, 0.0016])), [0.0012, h, 0.0008], sk); v -= h + 0.0068; } } }
      for (const v of [0.075, -0.075]) box(m('cord'), M.clone().multiply(xf([0, v, 0])), [W + 0.0006, 0.0022, 0.0044], sk);
      x += W * Math.cos(a); z += W * Math.sin(a); if (i > 10) a += 52 * DEG;
    }
  },
});

reg({
  id: 'quipu',
  label: 'Knotted cords',
  about: 'An account kept in knots: a thick cord over the fist with twenty-odd dyed ones hung from it, each with its knots at the heights that are its ones, tens and hundreds, and a few that hang from those. It hangs to 62 cm (+Z, straight down in the hand). `Give`, `Take`, `CarryHung`.',
  kind: 'writing',
  ...filed('medieval americas | ancient'),
  channels: { main: { label: 'Main cord', color: '#d9c79c', kind: 'straw' }, red: { label: 'Red cords', color: '#a83a2a', kind: 'straw', ink: false }, blue: { label: 'Blue cords', color: '#3a5a7c', kind: 'straw', ink: false }, dun: { label: 'Dun cords', color: '#a8824f', kind: 'straw', ink: false }, pale: { label: 'Pale cords', color: '#e4d6b0', kind: 'straw', ink: false } },
  grip: 'handle',
  thick: 0.02,
  hangs: true,
  build({ m, sk, worn }) {
    // the main cord goes over the hand and down either side of it
    const line = (f: number) => { const a = (f - 0.5) * 2; return v3(0, a * 0.062, 0.0075 + 0.15 * a * a * Math.abs(a) ** 0.3 - 0.0); }, P = Array.from({ length: 25 }, (_, i) => line(i / 24)); sweep(m('main'), P, (f) => 0.0052 + 0.0006 * Math.sin(f * 90), sk, { cols: 7, caps: true });
    const tint = ['red', 'dun', 'pale', 'blue', 'dun', 'red', 'blue'];
    for (let i = 0; i < 22; i++) {
      if (worn >= 2 && i % 7 === 3) continue; const f = lerp(0.02, 0.98, i / 21), from = line(f), len = 0.38 + 0.1 * Math.sin(i * 2.3), end = 0.18 + len * (worn >= 3 && i % 3 === 0 ? 0.5 : 1), side = (i % 2 ? 1 : -1) * 0.007, ch = tint[(i * 5) % 7], X = (u: number) => v3(side * (0.6 + u * 2.2) + 0.004 * Math.sin(u * 6 + i), from.y * (1 + 0.35 * u), lerp(from.z, end, u));
      sweep(m(ch), Array.from({ length: 9 }, (_, k) => X(k / 8)), 0.0025, sk, { cols: 5, caps: true });
      for (const [u, n] of [[0.22, 1 + (i % 3)], [0.5, (i * 2) % 4], [0.8, 1 + ((i * 3) % 4)]]) for (let k = 0; k < n; k++) { const p = X(Math.min(0.97, u + k * 0.022)); ball(m(ch), xf(p.toArray(), [0, 0, 0], [0.0054, 0.0054, 0.0044]), sk, { rows: 4, cols: 6 }); }
      if (i % 6 === 1) { const p = X(0.35); sweep(m('pale'), [p, p.clone().add(v3(side * 1.4, 0.006, 0.05)), p.clone().add(v3(side * 1.6, 0.008, 0.15))], 0.0016, sk, { cols: 4, caps: true }); }
    }
  },
});

reg({
  id: 'beesmoker',
  label: 'Bee smoker',
  about: 'A tin can with a spout like a duck\'s bill, a guard of wire round it and a small bellows behind (`bellows` is pressed), the hand round the bellows and the spout ahead (+Z), smoking a little: the bees think of fire, and of packing. `HoldTorch`.',
  kind: 'tool',
  ...filed('steam-modern | wasteland'),
  channels: { main: { label: 'Can', color: '#b9bfc4', kind: 'metal' }, wood: { label: 'Boards', color: '#a5804f', kind: 'plastic' }, leather: { label: 'Bellows', color: '#7a4a2a', kind: 'leather' }, smoke: { label: 'Smoke', color: '#dfe3e4', kind: 'glass', opacity: 0.35 } },
  grip: 'handle',
  thick: [0.05, 0.034],
  wide: true,
  moves: { bellows: { about: 'the board in the palm, pressed in', at: [0, -0.06, -0.018], turn: [9, 0, 0] } },
  build({ m, part, sk, worn }) {
    const K = part('bellows'), C = xf([0, -0.055, 0.075]);
    box(m('wood'), xf([0, 0.0, 0.018]), [0.078, 0.13, 0.006], sk); box(K('wood'), xf([0, 0.004, -0.02], [-7 * DEG, 0, 0]), [0.078, 0.13, 0.006], sk);
    for (let i = 0; i < 4; i++) { const f = (i + 0.5) / 4; box(m('leather'), xf([0, 0.002, lerp(0.014, -0.016, f)], [-7 * DEG * f, 0, 0]), [0.07 + (i % 2 ? 0.006 : 0), 0.122 + (i % 2 ? 0.005 : 0), 0.0072], sk); }
    lathe(m('main'), [[0, -0.02], [0.046, -0.02], [0.048, -0.017], [0.048, 0.13], [0.05, 0.133], [0.05, 0.142], [0.045, 0.145]], C, sk, { cols: 20 });
    sweep(m('main'), [v3(0, 0.086, 0.075), v3(0, 0.125, 0.079), v3(0, 0.16, 0.098), v3(0, 0.178, 0.13), v3(0, 0.182, 0.148)], (f) => lerp(0.0465, 0.0105, f ** 0.75), sk, { cols: 16 });
    for (const y of worn >= 2 ? [-0.03, 0.05] : [-0.03, 0.01, 0.05]) sweep(m('main'), circle(0, 0.075, 0.057, 24).map(([x, z]) => v3(x, y, z)), 0.0018, sk, { cols: 4, closed: true });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; sweep(m('main'), [v3(0.057 * Math.cos(a), -0.045, 0.075 + 0.057 * Math.sin(a)), v3(0.057 * Math.cos(a), 0.065, 0.075 + 0.057 * Math.sin(a))], 0.0018, sk, { cols: 4 }); }
    sweep(m('main'), [v3(0, 0.06, 0.025), v3(0, 0.075, 0.0), v3(0, 0.07, -0.02)], 0.0024, sk, { cols: 5, caps: true });
    if (worn < 3) for (const [f, r] of [[0.2, 0.012], [0.5, 0.019], [0.85, 0.028]]) ball(m('smoke'), xf([0.008 * Math.sin(f * 9), 0.19 + 0.09 * f, 0.155 + 0.05 * f], [0, 0, 0], [r, r * 0.85, r]), sk, { rows: 6, cols: 9 });
  },
});

reg({
  id: 'fruitpicker',
  label: 'Fruit picker',
  about: 'A long pole with a wire basket and a crown of bent fingers at the end of it, 2.1 m over the fist, two apples in it already: for the ones at the top, which are the best. `BearStandard`, `Pole`.',
  kind: 'tool',
  ...filed('medieval-modern | wasteland'),
  channels: { main: { label: 'Pole', color: '#b99258', kind: 'plastic' }, wire: { label: 'Wire', color: '#8d9499', kind: 'metal' }, fruit: { label: 'Apples', color: '#b8362c', kind: 'plastic' }, pad: { label: 'Pad', color: '#d8cfb8', kind: 'fur' } },
  grip: 'handle',
  thick: 0.03,
  build({ m, sk, hand, worn }) {
    const Y = 2.1, r = 0.0145 * hand; sweep(m('main'), [v3(0, -0.75, 0), v3(0, 0.6, 0.002), v3(0, Y - 0.04, 0)], (f) => r * (1.06 - 0.16 * f), sk, { cols: 8, caps: true }); for (const y of [Y - 0.09, Y - 0.05]) rod(m('wire'), sk, r * 1.1, y - 0.008, y + 0.008);
    const N = 14, R = (h: number) => 0.045 + 0.04 * Math.sin(Math.min(1, h / 0.12) * Math.PI * 0.5), P = (a: number, h: number) => v3(R(h) * Math.cos(a), Y - 0.02 + h, 0.02 + R(h) * Math.sin(a));
    ball(m('pad'), xf([0, Y - 0.012, 0.02], [0, 0, 0], [0.045, 0.012, 0.045]), sk, { rows: 5, cols: 12 });
    for (let i = 0; i < N; i++) { if (worn >= 3 && i === 5) continue; const a = (i / N) * TAU; sweep(m('wire'), [P(a, 0), P(a, 0.05), P(a, 0.12), P(a, 0.17), P(a, 0.2).multiplyScalar(1).add(v3(-0.018 * Math.cos(a), 0.008, -0.018 * Math.sin(a)))], 0.0022, sk, { cols: 5, caps: true }); }
    for (const h of [0.012, 0.075, 0.135]) sweep(m('wire'), Array.from({ length: 24 }, (_, i) => P((i / 24) * TAU, h)), 0.0022, sk, { cols: 4, closed: true });
    for (const [x, h, z, s] of [[0.024, 0.045, 0.03, 0], [-0.026, 0.05, 0.008, 1]]) if (!(worn >= 2 && s)) ball(m('fruit'), xf([x, Y - 0.02 + h, z]).multiply(round(0.034)), sk, { rows: 9, cols: 12, warp: (q) => { const k = 1 - 0.14 * Math.max(0, q.y) ** 6; q.x *= k; q.z *= k; q.y -= 0.12 * Math.max(0, 1 - Math.hypot(q.x, q.z) * 3) * Math.sign(q.y); } });
  },
});

/** The leaf blower's mouth from the fist, and the place on its tube for the other hand. */
export const LEAFBLOWER = { mouth: [0, -0.2, 0.98] as [number, number, number] };
reg({
  id: 'leafblower',
  label: 'Leaf blower',
  about: 'A fan in a plastic snail with an engine on it, held by the grip behind it, its tube running out ahead to 98 cm (+Z) and down: it moves the leaves to where the neighbour will move them back. `BlowLeaves`.',
  kind: 'tool',
  ...filed('modern scifi | wasteland'),
  channels: { main: { label: 'Housing', color: '#d06a28', kind: 'plastic' }, dark: { label: 'Tube & handle', color: '#26282c', kind: 'plastic' }, metal: { label: 'Grille & cap', color: '#9aa1a7', kind: 'metal' } },
  grip: 'handle',
  thick: [0.03, 0.036],
  build({ m, sk, hand, worn }) {
    const r = 0.0145 * hand;
    // the handle: along the fist, bent down at both ends into the housing
    sweep(m('dark'), [v3(0, -0.075, 0.09), v3(0, -0.07, 0.02), v3(0, -0.045, 0), v3(0, 0.04, 0), v3(0, 0.07, 0.022), v3(0, 0.075, 0.09)], r, sk, { cols: 9, caps: true });
    // the snail: a drum with its axis across, below the fingers
    const D = xf([0, -0.01, 0.155], [0, 0, 90 * DEG]); lathe(m('main'), [[0, -0.06], [0.05, -0.06], [0.09, -0.05], [0.1, -0.03], [0.1, 0.03], [0.09, 0.05], [0.05, 0.06], [0, 0.06]], D, sk, { cols: 24 });
    for (const R of [0.022, 0.038, 0.054]) lathe(m('metal'), [[R - 0.004, -0.061], [R - 0.003, -0.066], [R + 0.003, -0.066], [R + 0.004, -0.061]], D, sk, { cols: 20 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; box(m('metal'), D.clone().multiply(xf([0.034 * Math.cos(a), -0.064, 0.034 * Math.sin(a)], [0, -a, 0])), [0.06, 0.004, 0.005], sk); }
    box(m('main'), xf([-0.075, 0.03, 0.15]), [0.05, 0.09, 0.09], sk); box(m('dark'), xf([-0.09, -0.045, 0.15]), [0.06, 0.06, 0.1], sk); cyl(m('metal'), xf([-0.09, -0.078, 0.15]), 0.016, 0.016, 0.014, sk, 12); box(m('dark'), xf([-0.075, 0.08, 0.15]), [0.03, 0.02, 0.05], sk);
    const [mx, my, mz] = LEAFBLOWER.mouth, end = worn >= 3 ? 0.72 : 1, tube = [v3(0, -0.07, 0.2), v3(0, -0.085, 0.3), v3(mx, lerp(-0.1, my, 0.45), 0.6), v3(mx, lerp(-0.1, my, end), lerp(0.32, mz, end))]; sweep(m('dark'), tube, (f): [number, number] => [lerp(0.044, 0.034, f), lerp(0.044, f > 0.8 ? 0.026 : 0.034, f)], sk, { cols: 14 });
    for (const f of [0.34, 0.68]) { const p = tube[1].clone().lerp(tube[3], f); sweep(m('main'), [p, p.clone().add(tube[3].clone().sub(tube[1]).normalize().multiplyScalar(0.02))], lerp(0.045, 0.038, f), sk, { cols: 14 }); }
    sweep(m('dark'), [v3(0.0, -0.06, 0.026), v3(0, -0.04, 0.022), v3(0, -0.026, 0.024)], 0.005, sk, { cols: 6, caps: true });
  },
});

reg({
  id: 'hedgetrimmer',
  label: 'Hedge trimmer',
  about: 'Two rows of teeth 56 cm long that run past one another, an engine behind them, a grip in this fist and a hoop for the other where the `chainsaw` has them. What it leaves of the peacock is a matter for the family. `Chainsaw`.',
  kind: 'tool',
  ...filed('modern wasteland scifi'),
  channels: { main: { label: 'Body', color: '#3f7a4a', kind: 'plastic' }, dark: { label: 'Handles & guard', color: '#24272b', kind: 'rubber' }, blade: { label: 'Teeth', color: '#b9c0c4', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.014 * hand, { up: U, ahead: A } = CHAINSAW;
    sweep(m('dark'), [v3(0, -0.055, 0.09), v3(0, -0.06, 0.02), v3(0, -0.035, 0), v3(0, 0.035, 0), v3(0, 0.06, 0.02), v3(0, 0.058, 0.1)], r, sk, { cols: 9, caps: true });
    ball(m('main'), xf([0, 0.006, 0.185], [0, 0, 0], [0.056, 0.07, 0.115]), sk, { rows: 12, cols: 16, warp: (q) => { q.x = Math.sign(q.x) * Math.abs(q.x) ** 0.7; q.y = Math.sign(q.y) * Math.abs(q.y) ** 0.7; q.z = Math.sign(q.z) * Math.abs(q.z) ** 0.75; } });
    for (let i = 0; i < 5; i++) box(m('dark'), xf([0.052, 0.012, 0.13 + i * 0.024], [0, 0, 0]), [0.006, 0.05, 0.009], sk);
    // the hoop for the other hand, the shield before it
    sweep(m('dark'), [v3(-0.06, -0.02, A - 0.02), v3(-0.075, 0.07, A), v3(-0.045, U - 0.01, A), v3(0, U, A), v3(0.045, U - 0.01, A), v3(0.075, 0.07, A), v3(0.06, -0.02, A - 0.02)], r * 0.95, sk, { cols: 8 });
    cut(m('dark'), sk, [[-0.09, -0.04], [0.09, -0.04], [0.095, 0.06], [0.05, 0.115], [-0.05, 0.115], [-0.095, 0.06]], 0.005, { m: xf([0, 0, A + 0.035]) });
    // the bar: a rib and teeth to both sides of it, two rows a little past each other
    const Z0 = A + 0.03, L = 0.56, y = -0.015; box(m('blade'), xf([0, y, Z0 + L / 2]), [0.026, 0.006, L], sk); box(m('dark'), xf([0, y + 0.006, Z0 + L * 0.45]), [0.012, 0.008, L * 0.9], sk);
    for (let row = 0; row < 2; row++) for (let i = 0; i < 17; i++) for (const s of [1, -1]) { if (worn >= 2 && (i * 7 + row + (s > 0 ? 3 : 0)) % 11 === 4) continue; const z = Z0 + 0.03 + i * 0.032 + row * 0.012; cut(m('blade'), sk, [[0, -0.007], [0.036, -0.003], [0.036, 0.003], [0, 0.007]], 0.003, { m: xf([s * 0.01, y - 0.002 + row * 0.0036, z], [0, 0, s < 0 ? Math.PI : 0]).multiply(xf([0, 0, 0], [90 * DEG, 0, 0])) }); }
    ball(m('blade'), xf([0, y, Z0 + L], [0, 0, 0], [0.014, 0.004, 0.016]), sk, { rows: 4, cols: 9 });
  },
});

/** The ard, as the plough is measured: how high its one handle stands, how far ahead its point is. */
export const ARD = { tall: 0.92, apart: 0.54, share: 0.72 };
reg({
  id: 'ard',
  label: 'Ard',
  about: 'The plough before there were ploughs: a crooked trunk with a fire-hardened point that scratches a furrow, a cross-handle for both hands and a long beam to the yoke. It stands as the `plough` does, the ground under its handles at the origin, the beasts ahead (+Z). `Plough`.',
  kind: 'stand',
  ...filed('prehistoric ancient medieval | africa southasia mideast'),
  channels: { main: { label: 'Wood', color: '#8f6b40', kind: 'plastic' }, point: { label: 'Burnt point', color: '#2c2219', kind: 'plastic' }, cord: { label: 'Lashings', color: '#c9b48a', kind: 'straw' }, earth: { label: 'Earth', color: '#5a4230', kind: 'felt' } },
  grip: 'item',
  tall: ARD.tall,
  build({ m, sk, tall, hand, worn }) {
    const k = tall / ARD.tall, H = tall, Z = ARD.share * k, A = (ARD.apart / 2) * k;
    // the sole and its tail: one crooked branch from the point back and up between the hands
    sweep(m('main'), [v3(0, 0.03 * k, Z - 0.06 * k), v3(0.006, 0.09 * k, Z - 0.24 * k), v3(-0.008, 0.3 * k, Z - 0.42 * k), v3(0.01, 0.6 * k, Z - 0.6 * k), v3(0, H - 0.03 * k, 0.03 * k)], (f) => k * (0.042 - 0.014 * f + 0.003 * Math.sin(f * 17)), sk, { cols: 9, caps: true });
    sweep(m('point'), [v3(0, 0.055 * k, Z - 0.13 * k), v3(0, 0.0, Z + 0.02 * k), v3(0, -0.06 * k, Z + 0.09 * k)], (f): [number, number] => [k * (0.046 - 0.036 * f), k * (0.034 - 0.026 * f)], sk, { cols: 8, caps: true });
    // the cross-handle, straight between the fists
    sweep(m('main'), [v3(-A - 0.07 * k, H - 0.012 * k, 0.0), v3(-A, H, 0), v3(0, H - 0.004, 0.006 * k), v3(A, H, 0), v3(A + 0.07 * k, H + 0.01 * k, 0.0)], (f) => 0.0165 * hand * (1 + 0.05 * Math.sin(f * 23)), sk, { cols: 8, caps: true });
    // the beam to the yoke, let into the sole and wedged
    sweep(m('main'), [v3(0, 0.12 * k, Z - 0.3 * k), v3(0.01, 0.3 * k, Z + 0.1 * k), v3(-0.006, 0.5 * k, Z + 0.7 * k), v3(0, worn >= 3 ? 0.56 * k : 0.62 * k, Z + (worn >= 3 ? 0.95 : 1.35) * k)], (f) => k * (0.036 - 0.01 * f), sk, { cols: 8, caps: true });
    for (const [y, z, r] of [[0.175, -0.31, 0.05], [0.19, -0.33, 0.05], [H / k - 0.035, 0.022, 0.034], [H / k - 0.05, 0.03, 0.034]]) sweep(m('cord'), circle(0, 0, r * k, 14).map(([x, q]) => v3(x, y * k + q * 0.6, (z > -0.2 && z < 0.1 && y > 0.5 ? z * k : Z + z * k) + q * 0.7)), 0.0052 * k, sk, { cols: 5, closed: true });
    for (const s of [1, -1]) ball(m('earth'), xf([s * 0.13 * k, 0.0, Z - 0.2 * k], [0, 0, 0], [0.1 * k, 0.045 * k, 0.32 * k]), sk, { rows: 6, cols: 10, warp: (q) => q.multiplyScalar(1 + 0.08 * Math.sin(q.x * 9 + q.z * 13)) });
  },
  spots: () => ({ foot: [0, 0, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number] }),
});

/** The blowpipe of a glass maker: its mouthpiece out past the thumb, the middle of the bubble the other way, and the place of the other hand. */
export const GLASSPIPE = { mouth: 0.2, bubble: -1.12, other: -0.2 };
reg({
  id: 'glasspipe',
  label: 'Glassblower\'s pipe',
  about: 'An iron tube 1.3 m long with a wooden sleeve, its mouthpiece 20 cm out past the thumb and at the far end a bubble of glass that still glows; blown into, it grows (`bubble`). `Blow`.',
  kind: 'tool',
  ...filed('ancient medieval-modern | fantasy'),
  channels: { main: { label: 'Tube', color: '#5b6167', kind: 'metal' }, wood: { label: 'Sleeve', color: '#8a6238', kind: 'plastic' }, glass: { label: 'Hot glass', color: '#ff8a34', kind: 'glow' } },
  grip: 'handle',
  thick: 0.027,
  moves: { bubble: { about: 'the glass, blown to twice its size', at: [0, GLASSPIPE.bubble + 0.1, 0], shift: (ch: string, p: Vector3, out: Vector3) => { out.set(0, 0, 0); if (ch !== 'glass') return; const top = GLASSPIPE.bubble + 0.085, d = Math.max(0, top - p.y); out.set(p.x * 0.75, -d * 0.55, p.z * 0.75); } } },
  build({ m, sk, hand }) {
    const B = GLASSPIPE.bubble, M = GLASSPIPE.mouth; rod(m('main'), sk, 0.0095, B + 0.06, M - 0.02, { segs: 9 }); lathe(m('main'), [[0.0095, M - 0.03], [0.0125, M - 0.018], [0.0085, M - 0.004], [0.0095, M], [0.005, M], [0.004, M - 0.01]], FLAT, sk, { cols: 10 });
    rod(m('wood'), sk, 0.0132 * hand, -0.44, 0.07, { segs: 9 }); for (const y of [-0.43, 0.06]) rod(m('main'), sk, 0.0142 * hand, y - 0.005, y + 0.005, { segs: 9 });
    lathe(m('glass'), [[0.0098, B + 0.1], [0.016, B + 0.082], [0.03, B + 0.06], [0.043, B + 0.028], [0.047, B - 0.004], [0.041, B - 0.034], [0.026, B - 0.054], [0, B - 0.061]], FLAT, sk, { cols: 20 });
  },
  spots: () => ({ other: [0, GLASSPIPE.other, 0] as [number, number, number] }),
});

reg({
  id: 'chalkline',
  label: 'Chalk line',
  about: 'A reel in a teardrop case full of blue chalk, with a crank and a string with a hook on its end: drawn tight between two nails and plucked, it leaves the only straight line on the building site. `Give`, `Take`.',
  kind: 'tool',
  ...filed('ancient medieval-modern'),
  channels: { main: { label: 'Case', color: '#c8a02c', kind: 'metal' }, dark: { label: 'Crank & slide', color: '#3a3d42', kind: 'metal' }, line: { label: 'String', color: '#3f66b8', kind: 'straw' } },
  grip: 'handle',
  thick: [0.03, 0.05],
  cords: { line: { about: 'the string, out of the nose of the case to its hook', at: [0, 0.085, 0], out: [0, 1, 0], length: 0.32, thick: 0.0016, tip: 0.02, tipThick: 0.004, weight: 0.6 } },
  build({ m, part, sk, worn }) {
    cut(m('main'), sk, [...arc(0, -0.02, 0.041, 160, 380, 14), [0.012, 0.07], [0.007, 0.085], [-0.007, 0.085], [-0.012, 0.07]], 0.024, { m: EDGE }); cut(m('dark'), sk, circle(0, -0.02, 0.032, 18), 0.028, { m: EDGE });
    sweep(m('dark'), [v3(-0.016, -0.02, 0), v3(-0.021, -0.02, 0), v3(-0.021, 0.004, 0.016)], 0.0032, sk, { cols: 6, caps: true }); cyl(m('dark'), xf([-0.027, 0.004, 0.016], [0, 0, 90 * DEG]), 0.006, 0.006, 0.014, sk, 9); rod(m('dark'), sk, 0.0088, 0.074, 0.09);
    if (worn >= 2) box(m('line'), xf([0.0143, -0.02, 0.01]), [0.001, 0.03, 0.02], sk);
    const L = part('line'); cordTube(L('line'), sk, 0.0016, 0, 0.32); sweep(L('dark'), [v3(0, 0, 0.318), v3(0, 0, 0.334), v3(0, 0.007, 0.34), v3(0, 0.011, 0.332)], 0.0016, sk, { cols: 5, caps: true });
  },
});

reg({
  id: 'nailgun',
  label: 'Nail gun',
  about: 'A framing nailer: a fat barrel over the fist with a sprung foot at its nose, a slanting strip of nails, an air hose off its heel. It is no pistol, says the page in the front of the book, in red. `Drill`, `AimPistol`, `FirePistol`.',
  kind: 'tool',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Body', color: '#d9a32e', kind: 'plastic' }, dark: { label: 'Grip & foot', color: '#26282c', kind: 'rubber' }, metal: { label: 'Nose & nails', color: '#b3b9be', kind: 'metal' } },
  grip: 'handle',
  thick: [0.03, 0.04],
  build({ m, sk, hand, worn }) {
    const [, Y, Z] = PISTOL.muzzle; box(m('dark'), xf([0, -0.012, -0.004], [-12 * DEG, 0, 0]), [0.03 * hand, 0.112, 0.04], sk); box(m('main'), xf([0, 0.045, -0.014]), [0.036, 0.03, 0.075], sk);
    const V = xf([0, Y + 0.012, 0.08], [0, 0, 0]); lathe(m('main'), [[0, 0.085], [0.036, 0.083], [0.043, 0.072], [0.043, -0.03], [0.034, -0.045], [0.022, -0.052], [0, -0.052]], V, sk, { cols: 20 }); lathe(m('dark'), [[0.0436, 0.052], [0.0455, 0.056], [0.0455, 0.07], [0.0436, 0.074]], V, sk, { cols: 20 });
    // (its nose points down past the fist's front: a nail goes where +Z does once the clip has it level, so the barrel lies along Z as well)
    lathe(m('main'), [[0, -0.02], [0.03, -0.018], [0.034, -0.008], [0.034, 0.05], [0.024, 0.062], [0.015, 0.066]], xf([0, Y, 0.06], [90 * DEG, 0, 0]), sk, { cols: 18 }); rod(m('metal'), sk, 0.001, 0, 0.001); cyl(m('metal'), xf([0, Y, Z - 0.02], [90 * DEG, 0, 0]), 0.0085, 0.0105, 0.05, sk, 10); cyl(m('dark'), xf([0, Y, Z + 0.002], [90 * DEG, 0, 0]), 0.0125, 0.0125, 0.012, sk, 12);
    // the magazine: from the nose back under the grip, nails in a row in it
    const a = v3(0, Y - 0.022, Z - 0.03), b = v3(0, -0.085, -0.03), dir = b.clone().sub(a), n = worn >= 3 ? 5 : 13; sweep(m('metal'), [a, b], (): [number, number] => [0.0085, 0.0165], sk, { cols: 6, caps: true, up: v3(1, 0, 0) }); for (let i = 0; i < n; i++) { const p = a.clone().addScaledVector(dir, 0.12 + i * 0.062); sweep(m('main'), [p.clone().add(v3(0, 0.0, 0.0)), p.clone().add(v3(0, -0.02, 0.022))], 0.0024, sk, { cols: 4, caps: true }); }
    box(m('dark'), xf([0, -0.075, -0.024], [-12 * DEG, 0, 0]), [0.028, 0.022, 0.05], sk);
    sweep(m('metal'), [v3(0, -0.068, -0.052), v3(0, -0.076, -0.07)], 0.0075, sk, { cols: 8, caps: true }); if (worn < 3) sweep(m('dark'), [v3(0, -0.076, -0.068), v3(0.0, -0.1, -0.12), v3(0.01, -0.2, -0.15), v3(0.02, -0.3, -0.12)], 0.0062, sk, { cols: 7, caps: true });
    sweep(m('dark'), [v3(0, 0.03, 0.028), v3(0, 0.006, 0.034), v3(0, -0.01, 0.026)], 0.0042, sk, { cols: 6, caps: true });
  },
});

reg({
  id: 'carjack',
  label: 'Jack',
  about: 'A bottle jack to lift a car or the corner of a house with: a squat cylinder with a ram that comes up out of it (`ram`) and a long lever in a socket at its foot (`lever`). It stands on the ground, the lever to whoever works it (-Z).',
  kind: 'stand',
  ...filed('steam-modern wasteland scifi'),
  channels: { main: { label: 'Body', color: '#b5382e', kind: 'metal' }, metal: { label: 'Ram & lever', color: '#aab2b8', kind: 'metal' }, dark: { label: 'Foot & grip', color: '#2a2d31', kind: 'metal' } },
  grip: 'item',
  tall: 0.26,
  moves: { ram: { about: 'the ram, raised', at: [0, 0.2, 0.42], slide: [0, 0.12, 0] }, lever: { about: 'the lever, pushed down', at: [0, 0.06, 0.34], turn: [-24, 0, 0] } },
  build({ m, part, sk, worn }) {
    const C = xf([0, 0, 0.42]); box(m('dark'), xf([0, 0.009, 0.41]), [0.13, 0.018, 0.17], sk); lathe(m('main'), [[0.05, 0.018], [0.052, 0.025], [0.052, 0.16], [0.046, 0.172], [0.03, 0.176], [0.029, 0.19], [0, 0.19]], C, sk, { cols: 20 }); lathe(m('dark'), [[0.0525, 0.06], [0.0535, 0.063], [0.0535, 0.09], [0.0525, 0.093]], C, sk, { cols: 20 });
    const R = part('ram'); lathe(R('metal'), [[0, 0.15], [0.0215, 0.15], [0.0215, 0.205], [0.028, 0.21], [0.03, 0.224], [0.024, 0.228], [0, 0.224]], C, sk, { cols: 16 });
    cyl(m('main'), xf([0, 0.055, 0.345]), 0.016, 0.018, 0.075, sk, 12); const V = part('lever'); sweep(V('dark'), [v3(0, 0.06, 0.352), v3(0, 0.082, 0.31)], 0.0125, sk, { cols: 9, caps: true }); sweep(V('metal'), [v3(0, 0.08, 0.315), v3(0, worn >= 2 ? 0.3 : 0.32, worn >= 2 ? -0.1 : -0.14)], 0.0085, sk, { cols: 8, caps: true }); sweep(V('dark'), [v3(0, 0.27, -0.045), v3(0, 0.322, -0.145)], 0.0115, sk, { cols: 8, caps: true });
  },
  spots: () => ({ foot: [0, 0, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number] }),
});

/** The detonator box: how high the bar of its plunger stands drawn, how far down it goes, and how far apart the fists are on it. */
export const DETONATOR = { bar: 0.62, down: 0.27, apart: 0.24, ahead: 0.34 };
reg({
  id: 'detonator',
  label: 'Detonator box',
  about: 'A wooden box with a toothed rod standing out of it and a bar across its top for both hands (`plunger` goes down 27 cm), two brass posts on its lid and two wires that run off a very long way. It stands on the ground, whoever pushes it behind it at -Z. `Plunge`.',
  kind: 'stand',
  ...filed('steam-modern frontier | wasteland'),
  channels: { main: { label: 'Box', color: '#9a3a2a', kind: 'plastic' }, band: { label: 'Corners & bar', color: '#4a4f56', kind: 'metal' }, rack: { label: 'Rod', color: '#b9bfc4', kind: 'metal' }, brass: { label: 'Posts', color: '#c9a03c', kind: 'metal' }, wire: { label: 'Wires', color: '#1f1f22', kind: 'rubber' } },
  grip: 'item',
  tall: DETONATOR.bar,
  moves: { plunger: { about: 'the bar and its rod, driven down into the box', at: [0, DETONATOR.bar, DETONATOR.ahead], slide: [0, -DETONATOR.down, 0] } },
  build({ m, part, sk, hand, worn }) {
    const { bar: Y, apart: A, ahead: Z } = DETONATOR, H = 0.31, W = 0.2, D = 0.17; box(m('main'), xf([0, H / 2, Z]), [W, H, D], sk); box(m('main'), xf([0, H + 0.007, Z]), [W + 0.018, 0.014, D + 0.018], sk);
    for (const s of [1, -1]) for (const q of [1, -1]) for (const y of worn >= 3 && s > 0 ? [H - 0.02] : [0.02, H - 0.02]) { box(m('band'), xf([s * (W / 2 + 0.001), y, Z + q * (D / 2 - 0.016)]), [0.004, 0.036, 0.034], sk); box(m('band'), xf([s * (W / 2 - 0.016), y, Z + q * (D / 2 + 0.001)]), [0.034, 0.036, 0.004], sk); }
    box(m('band'), xf([0, 0.215, Z - D / 2 - 0.001]), [W, 0.02, 0.003], sk); cut(m('band'), sk, [[0, 0.045], [-0.04, -0.02], [0.04, -0.02]], 0.002, { m: xf([0, 0.12, Z - D / 2 - 0.001]) });
    const K = part('plunger'); box(K('rack'), xf([0, Y - 0.17, Z]), [0.02, 0.35, 0.009], sk); for (let i = 0; i < 13; i++) box(K('rack'), xf([0.0115, Y - 0.05 - i * 0.021, Z]), [0.006, 0.009, 0.009], sk); sweep(K('band'), [v3(-A / 2 - 0.065, Y, Z), v3(A / 2 + 0.065, Y, Z)], 0.0142 * hand, sk, { cols: 10, caps: true }); cyl(K('band'), xf([0, Y - 0.014, Z]), 0.0165, 0.013, 0.034, sk, 10);
    lathe(m('band'), [[0.032, H + 0.014], [0.03, H + 0.022], [0.0155, H + 0.026], [0.0155, H + 0.014]], xf([0, 0, Z]), sk, { cols: 14 });
    for (const s of [1, -1]) { lathe(m('brass'), [[0.007, H + 0.013], [0.007, H + 0.026], [0.0042, H + 0.029], [0.0095, H + 0.033], [0.0095, H + 0.04], [0, H + 0.042]], xf([s * 0.066, 0, Z + 0.05]), sk, { cols: 10 }); sweep(m('wire'), [v3(s * 0.066, H + 0.03, Z + 0.052), v3(s * 0.07, H + 0.02, Z + 0.11), v3(s * 0.06, 0.1, Z + 0.15), v3(s * 0.045, 0.006, Z + 0.22), v3(s * 0.03, 0.005, Z + 0.45), v3(0.05 + s * 0.012, 0.005, Z + 0.8)], 0.0036, sk, { cols: 5, caps: true }); }
  },
  spots: () => ({ foot: [0, 0, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number] }),
});

reg({
  id: 'crabpot',
  label: 'Crab pot',
  about: 'A pot of tarred net over bent hazel on a slatted floor, 48 cm long, a funnel in its side that is easier to find from outside, and somebody in there who has just found that out: carried by the rope over its top, hanging. `CarryHung`, `Haul`.',
  kind: 'load',
  ...filed('medieval-modern europe | wasteland southseas'),
  channels: { main: { label: 'Hoops & slats', color: '#8f6b40', kind: 'plastic' }, net: { label: 'Net', color: '#3f5a4a', kind: 'straw' }, rope: { label: 'Rope', color: '#c9b48a', kind: 'straw' }, crab: { label: 'Crab', color: '#c4522c', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.02,
  hangs: true,
  build({ m, sk, worn }) {
    const D = under(0.5), L = 0.24, W = 0.17, H = 0.27, at = (x: number, y: number, z: number) => v3(x, y, z).applyMatrix4(D);
    for (const x of [-W + 0.03, -W * 0.33, W * 0.33, W - 0.03]) box(m('main'), D.clone().multiply(xf([x, 0.008, 0])), [0.036, 0.014, L * 2], sk); for (const z of [-L + 0.02, 0, L - 0.02]) box(m('main'), D.clone().multiply(xf([0, 0.02, z])), [W * 2, 0.012, 0.03], sk);
    const hoop = (z: number, k = 1) => arc(0, 0, 1, 0, 180, 18).map(([x, y]) => at(x * W * k, 0.02 + y * (H - 0.02) * k, z)); for (const z of [-L + 0.01, 0, L - 0.01]) sweep(m('main'), hoop(z), 0.0072, sk, { cols: 7, caps: true });
    sweep(m('main'), [at(0, H, -L), at(0, H, L)], 0.0058, sk, { cols: 6, caps: true });
    // the net: strings on the slant over the hoops, both ways; the ends too
    for (let i = 0; i < 14; i++) for (const s of [1, -1]) { if (worn >= 2 && (i + (s > 0 ? 4 : 0)) % 9 === 3) continue; const z0 = lerp(-L - 0.18, L, i / 13); sweep(m('net'), Array.from({ length: 13 }, (_, j) => { const a = (j / 12) * Math.PI, z = Math.min(L - 0.01, Math.max(-L + 0.01, s * (z0 + (0.24 * j) / 12))); return at(Math.cos(a) * W * 1.01, 0.02 + Math.sin(a) * (H - 0.02) * 1.01, z); }), 0.0018, sk, { cols: 4 }); }
    for (const e of [1, -1]) for (let i = 0; i < 7; i++) for (const s of [1, -1]) { const x0 = lerp(-W * 1.3, W * 0.9, i / 6), pts = Array.from({ length: 7 }, (_, j) => [s * (x0 + 0.1 * (j / 6)), 0.02 + (j / 6) * (H - 0.03)] as const).filter(([x, y]) => (x / W) ** 2 + ((y - 0.02) / (H - 0.02)) ** 2 < 1.02); if (pts.length > 1) sweep(m('net'), pts.map(([x, y]) => at(x, y, e * (L - 0.01))), 0.0018, sk, { cols: 4 }); }
    // the way in: a ring in its side and the funnel behind it
    const C = v3(W * 0.86, 0.13, 0.08); for (const [k, r] of [[0, 0.055], [0.05, 0.045], [0.1, 0.036]]) sweep(m(k ? 'net' : 'main'), circle(0, 0, r, 16).map(([q, y]) => at(C.x - k, C.y + y, C.z + q)), k ? 0.0022 : 0.0055, sk, { cols: 5, closed: true }); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; sweep(m('net'), [at(C.x, C.y + 0.055 * Math.sin(a), C.z + 0.055 * Math.cos(a)), at(C.x - 0.1, C.y + 0.036 * Math.sin(a), C.z + 0.036 * Math.cos(a))], 0.0018, sk, { cols: 4 }); }
    if (worn < 3) { const K = D.clone().multiply(xf([-0.03, 0.055, -0.09], [0, 0.5, 0])); ball(m('crab'), K.clone().multiply(xf([0, 0, 0], [0, 0, 0], [0.055, 0.022, 0.038])), sk, { rows: 8, cols: 12 }); for (const s of [1, -1]) { for (let i = 0; i < 3; i++) sweep(m('crab'), inM(K, [[s * 0.044, 0, -0.018 + i * 0.016], [s * 0.078, 0.016, -0.026 + i * 0.022], [s * 0.095, -0.022, -0.032 + i * 0.028]]), 0.0045, sk, { cols: 5, caps: true }); sweep(m('crab'), inM(K, [[s * 0.036, 0.002, 0.03], [s * 0.066, 0.012, 0.046], [s * 0.05, 0.02, 0.072]]), 0.0062, sk, { cols: 6, caps: true }); ball(m('crab'), K.clone().multiply(xf([s * 0.043, 0.022, 0.082], [0, s * 0.5, 0], [0.012, 0.009, 0.019])), sk, { rows: 6, cols: 8 }); } }
    // the rope: from both ends of the ridge up to the fist
    sweep(m('rope'), [at(0, H, -L + 0.03), at(0, H + 0.12, -0.1), at(0, 0.494, -0.028), at(0, 0.5, 0), at(0, 0.494, 0.028), at(0, H + 0.12, 0.1), at(0, H, L - 0.03)], 0.0068, sk, { cols: 7, caps: true });
  },
  spots: () => ({ foot: [0, 0, 0.5] as [number, number, number], up: [0, 0, -1] as [number, number, number] }),
});

reg({
  id: 'duckcall',
  label: 'Duck call',
  about: 'A turned wooden tube with a reed in it and a brass ring round its waist, on a cord: blown into from the end that is 6 cm out past the thumb, it says what a duck says about good food. `BlowWhistle`; `PlayPipe`.',
  kind: 'tool',
  ...filed('steam-modern americas frontier | wasteland'),
  channels: { main: { label: 'Barrel', color: '#6b3a20', kind: 'plastic' }, trim: { label: 'Ring', color: '#c9a03c', kind: 'metal' }, dark: { label: 'Mouth', color: '#1a1512', kind: 'plastic' }, cord: { label: 'Cord', color: '#4a5a3a', kind: 'straw' } },
  grip: 'handle',
  thick: 0.026,
  build({ m, sk, worn }) {
    lathe(m('main'), [[0.009, -0.066], [0.0145, -0.064], [0.016, -0.05], [0.0118, -0.018], [0.0118, 0.0], [0.0142, 0.018], [0.0132, 0.044], [0.0125, 0.056], [0.0105, 0.061], [0.006, 0.0605]], FLAT, sk, { cols: 14 }); lathe(m('dark'), [[0.0062, 0.06], [0, 0.056]], FLAT, sk, { cols: 10 }); lathe(m('dark'), [[0, -0.055], [0.0092, -0.0655]], FLAT, sk, { cols: 10 });
    lathe(m('trim'), [[0.012, 0.001], [0.0142, 0.003], [0.0142, 0.013], [0.0128, 0.015]], FLAT, sk, { cols: 14 }); for (const y of [-0.004, -0.01]) rod(m('dark'), sk, 0.0123, y - 0.0007, y + 0.0007, { segs: 14 });
    sweep(m('cord'), worn >= 3 ? [v3(0.011, -0.012, 0), v3(0.022, -0.05, 0.0), v3(0.016, -0.1, 0.004)] : [v3(0.011, -0.012, 0), v3(0.026, -0.05, 0), v3(0.03, -0.16, 0.004), v3(0.002, -0.24, 0.006), v3(-0.026, -0.16, 0.004), v3(-0.022, -0.05, 0), v3(-0.011, -0.012, 0)], 0.0022, sk, { cols: 5, caps: true });
  },
});

reg({
  id: 'boathook',
  label: 'Boat hook',
  about: 'A pole 2.4 m long with a brass point and a hook beside it, the hook 1.3 m out past the thumb: to fend off with, to fetch a mooring, or a hat. `SpearGuard`, `SpearThrust`, `Pole`.',
  kind: 'tool',
  ...filed('ancient medieval-modern | wasteland'),
  channels: { main: { label: 'Pole', color: '#c09a62', kind: 'plastic' }, metal: { label: 'Hook', color: '#b8923f', kind: 'metal' }, band: { label: 'Painted bands', color: '#e9e4d4', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.03,
  build({ m, sk, hand, worn }) {
    const r = 0.0148 * hand, Y = 1.22; sweep(m('main'), [v3(0, -1.08, 0), v3(0, 0, 0.001), v3(0, Y, 0)], (f) => r * (1.05 - 0.1 * f), sk, { cols: 9, caps: true }); for (const y of [0.86, 1.0]) rod(m('band'), sk, r * 1.02, y - 0.035, y + 0.035, { segs: 9 });
    lathe(m('metal'), [[r * 1.02, Y - 0.1], [r * 1.18, Y - 0.095], [r * 1.12, Y], [0.011, Y + 0.03], [0.009, Y + 0.07], [0.0125, Y + 0.105], [0.012, Y + 0.125], [0, Y + 0.138]], FLAT, sk, { cols: 12 });
    sweep(m('metal'), [v3(0, Y + 0.02, 0.006), v3(0, Y + 0.05, 0.03), v3(0, Y + 0.046, 0.058), v3(0, Y + 0.018, 0.076), v3(0, worn >= 3 ? Y : Y - 0.026, 0.074)], (f) => 0.0092 - 0.0034 * f, sk, { cols: 8, caps: true });
  },
});

reg({
  id: 'anchor',
  label: 'Small anchor',
  about: 'A boat\'s anchor of 14 kilos: an iron shank with a stock across it and two flukes, its ring in the fist and a fathom of chain wound about it, 58 cm down to its crown (it hangs, +Z to the ground). `CarryHung`, `SetDownPail`, `Drag`.',
  kind: 'load',
  ...filed('ancient medieval-modern | wasteland'),
  channels: { main: { label: 'Iron', color: '#3f464c', kind: 'metal' }, chain: { label: 'Chain', color: '#6f757b', kind: 'metal' }, rust: { label: 'Rust', color: '#8a4a2a', kind: 'felt' } },
  grip: 'handle',
  thick: 0.022,
  hangs: true,
  build({ m, sk, worn }) {
    const Z = 0.56; sweep(m('main'), circle(0, 0.026, 0.026, 18).map(([y, z]) => v3(0, y, z)), 0.0078, sk, { cols: 7, closed: true });
    sweep(m('main'), [v3(0, 0, 0.048), v3(0, 0, 0.1), v3(0, 0, Z)], (f): [number, number] => [0.0115 + 0.006 * f, 0.0135 + 0.007 * f], sk, { cols: 8, caps: true });
    sweep(m('main'), [v3(-0.19, 0, 0.115), v3(0.19, 0, 0.115)], (f) => 0.0085 + 0.004 * Math.sin(Math.PI * f), sk, { cols: 8, caps: true }); for (const s of [1, -1]) ball(m('main'), xf([s * 0.195, 0, 0.115]).multiply(round(0.0155)), sk, { rows: 6, cols: 9 });
    const armP = arc(0, 0, 0.2, 205, 335, 14).map(([y, z]) => v3(0, y, Z - 0.185 - z)); sweep(m('main'), armP, (f): [number, number] => { const k = 0.6 + 0.4 * Math.sin(Math.PI * f); return [0.017 * k, 0.019 * k]; }, sk, { cols: 8, caps: true });
    for (const s of [1, -1]) cut(m('main'), sk, [[0, 0.06], [0.044, -0.026], [0, -0.038], [-0.044, -0.026]], 0.009, { m: new Matrix4().makeBasis(v3(1, 0, 0), v3(0, s * 0.42, -0.9).normalize(), v3(0, -s * 0.9, -0.42).normalize().multiplyScalar(1)).setPosition(0, s * 0.165, Z - 0.095) });
    // the chain about the shank
    const N = 30; for (let i = 0; i < N; i++) { const a = i * 0.72, z = 0.17 + i * 0.009, r = 0.03, p = v3(r * Math.cos(a), r * Math.sin(a), z), d = v3(-Math.sin(a), Math.cos(a), 0.3).normalize(), n = v3(Math.cos(a), Math.sin(a), 0), u = i % 2 ? n : new Vector3().crossVectors(d, n).normalize(); sweep(m('chain'), circle(0, 0, 1, 9).map(([x, y]) => p.clone().addScaledVector(d, x * 0.0155).addScaledVector(u, y * 0.0098)), 0.0034, sk, { cols: 4, closed: true }); }
    if (worn >= 1) for (const [x, y, z] of [[0.012, 0.004, 0.3], [-0.01, 0.01, 0.42], [0.1, 0.008, 0.12]]) ball(m('rust'), xf([x, y, z], [0, 0, 0], [0.012, 0.012, 0.018]), sk, { rows: 4, cols: 7 });
  },
  spots: () => ({ foot: [0, 0, 0.575] as [number, number, number], up: [0, 0, -1] as [number, number, number] }),
});

/** The scooter: how high its bar is over the ground, how far apart the grips are, how high its board is. */
export const SCOOTER = { bar: 0.98, apart: 0.4, board: 0.085 };
reg({
  id: 'scooter',
  label: 'Push scooter',
  about: 'Two small wheels, a board to stand on and a bar to hold by: this fist on its right grip with the knuckles forward (+Z), the other 40 cm to the left (+Y), the ground 98 cm under them (+X), as the `bicycle` is held.',
  kind: 'load',
  ...filed('machine-modern scifi | wasteland'),
  channels: { main: { label: 'Board & post', color: '#c9d0d5', kind: 'metal' }, paint: { label: 'Fork & deck', color: '#2f7f86', kind: 'plastic' }, wheel: { label: 'Wheels', color: '#e8803a', kind: 'rubber' }, dark: { label: 'Grips & tape', color: '#1f2226', kind: 'rubber' } },
  grip: 'handle',
  thick: 0.03,
  build({ m, sk, hand, worn }) {
    // drawn in the rider's world, [to the left, up, forward] from the ground under the bar's middle: the grip's [y, -x, z]
    const { bar: B, apart: A, board: H } = SCOOTER, W = (x: number, y: number, z: number) => v3(B - y, x + A / 2, z), M = new Matrix4().makeBasis(v3(0, 1, 0), v3(-1, 0, 0), v3(0, 0, 1)).setPosition(B, A / 2, 0), back = -0.52, front = 0.16, R = 0.056;
    sweep(m('main'), [W(-A / 2 - 0.05, B, 0), W(A / 2 + 0.05, B, 0)], 0.0115, sk, { cols: 9, caps: true }); for (const s of [1, -1]) sweep(m('dark'), [W(s * (A / 2 - 0.06), B, 0), W(s * (A / 2 + 0.056), B, 0)], 0.0148 * hand, sk, { cols: 9, caps: true });
    sweep(m('main'), [W(0, B + 0.012, 0), W(0, 0.3, 0.09), W(0, 0.17, 0.115)], 0.0155, sk, { cols: 10, caps: true }); sweep(m('paint'), [W(0, 0.33, 0.082), W(0, 0.15, 0.12)], 0.021, sk, { cols: 10, caps: true });
    for (const s of [1, -1]) sweep(m('paint'), [W(s * 0.018, 0.16, 0.118), W(s * 0.022, 0.1, 0.14), W(s * 0.022, R, front + 0.0)], 0.0072, sk, { cols: 7, caps: true });
    sweep(m('main'), [W(0, 0.185, 0.108), W(0, 0.12, 0.05), W(0, H - 0.012, 0.0)], (): [number, number] => [0.017, 0.014], sk, { cols: 8, caps: true });
    box(m('main'), M.clone().multiply(xf([0, H - 0.012, (back + 0.02) / 2 + 0.01])), [0.108, 0.02, 0.46], sk); box(m(worn >= 3 ? 'main' : 'dark'), M.clone().multiply(xf([0, H, (back + 0.02) / 2 + 0.01])), [0.096, 0.003, 0.4], sk);
    for (const z of [front, back]) { const D = M.clone().multiply(xf([0, R, z], [0, 0, 90 * DEG])); lathe(m('wheel'), [[0.032, -0.012], [R - 0.004, -0.013], [R, -0.007], [R, 0.007], [R - 0.004, 0.013], [0.032, 0.012]], D, sk, { cols: 22 }); lathe(m('main'), [[0, -0.013], [0.012, -0.013], [0.014, -0.006], [0.033, -0.006], [0.033, 0.006], [0.014, 0.006], [0.012, 0.013], [0, 0.013]], D, sk, { cols: 18 }); }
    for (const s of [1, -1]) box(m('main'), M.clone().multiply(xf([s * 0.024, R + 0.01, back + 0.03])), [0.006, 0.024, 0.09], sk); sweep(m('paint'), arc(0, 0, R + 0.01, 60, 165, 10).map(([z, y]) => W(0, R + y, back + z)), (): [number, number] => [0.017, 0.003], sk, { cols: 6, caps: true, up: v3(0, 1, 0) });
  },
});

reg({
  id: 'signallamp',
  label: 'Signal lamp',
  about: 'A ship\'s lamp with a big lens and slats before it that a trigger opens and shuts (`shutter`): a pistol grip under it, its beam ahead (+Z). Two ships can talk with it for hours without anybody hearing. `AimPistol`, `HoldTorch`.',
  kind: 'light',
  ...filed('steam-modern | scifi wasteland'),
  channels: { main: { label: 'Drum', color: '#4a545c', kind: 'metal' }, dark: { label: 'Grip & slats', color: '#24282c', kind: 'metal' }, brass: { label: 'Rings', color: '#b8923f', kind: 'metal' }, glow: { label: 'Light', color: '#fff0c0', kind: 'glow' } },
  grip: 'handle',
  thick: [0.029, 0.036],
  moves: { shutter: { about: 'the slats, turned open', at: [0, 0.115, 0.119], shift: (ch: string, p: Vector3, out: Vector3) => { out.set(0, 0, 0); if (ch !== 'dark' || p.z < 0.1 || p.y < 0.02) return; const i = Math.round((p.y - 0.115) / 0.024), y = 0.115 + i * 0.024, d = p.y - y; out.set(0, -d * 0.86, Math.abs(d) * 0.4 * Math.sign(d)); } } },
  build({ m, sk, hand, worn }) {
    box(m('dark'), xf([0, -0.018, -0.004], [-12 * DEG, 0, 0]), [0.029 * hand, 0.1, 0.036], sk); const C = xf([0, 0.115, 0], [90 * DEG, 0, 0]);
    lathe(m('main'), [[0, -0.085], [0.035, -0.082], [0.07, -0.062], [0.082, -0.03], [0.082, 0.09], [0.088, 0.094], [0.088, 0.112], [0.078, 0.112], [0.078, 0.06]], C, sk, { cols: 26 }); for (const y of [-0.028, 0.07]) lathe(m('brass'), [[0.0825, y - 0.004], [0.0855, y - 0.002], [0.0855, y + 0.002], [0.0825, y + 0.004]], C, sk, { cols: 26 });
    lathe(m(worn >= 3 ? 'main' : 'glow'), [[0.078, 0.088], [0.05, 0.098], [0, 0.102]], C, sk, { cols: 22 });
    // slats across the face, ajar
    for (let i = -3; i <= 3; i++) { const y = i * 0.024, w = Math.sqrt(0.077 ** 2 - y * y) * 2; box(m('dark'), xf([0, 0.115 + y, 0.113]), [w, 0.0165, 0.004], sk); }
    for (const s of [1, -1]) box(m('main'), xf([s * 0.081, 0.115, 0.113]), [0.008, 0.1, 0.012], sk);
    sweep(m('dark'), [v3(0, 0.03, 0.03), v3(0, 0.008, 0.036), v3(0, -0.012, 0.027)], 0.0048, sk, { cols: 6, caps: true }); box(m('main'), xf([0, 0.034, -0.002]), [0.034, 0.014, 0.06], sk); for (let i = 0; i < 3; i++) box(m('dark'), C.clone().multiply(xf([0, -0.02 + i * 0.022, -0.082])), [0.05, 0.007, 0.006], sk);
    sweep(m('main'), [v3(0, 0.198, 0.03), v3(0, 0.222, 0.028), v3(0, 0.222, -0.04), v3(0, 0.194, -0.044)], 0.006, sk, { cols: 7, caps: true });
  },
});

reg({
  id: 'shopsign',
  label: 'Hanging shop sign',
  about: 'A carved board with a boot painted on it, 52 by 40 cm, on two rings from an iron bar: carried by the bar before it is hung over the door (`CarryHung`, to +Z), or put on its arm in the street, where it says what is sold to those who cannot read. `Give`, `Take`.',
  kind: 'token',
  ...filed('ancient medieval-steam europe | fantasy'),
  channels: { main: { label: 'Board', color: '#2f5a4a', kind: 'plastic' }, frame: { label: 'Frame & boot', color: '#c9a03c', kind: 'plastic' }, iron: { label: 'Bar & rings', color: '#2f3337', kind: 'metal' } },
  grip: 'handle',
  thick: 0.024,
  hangs: true,
  build({ m, sk, worn }) {
    // (the fist round the bar, which lies along it; the board below, flat to either side)
    const Q = new Matrix4().makeBasis(v3(0, 1, 0), v3(0, 0, -1), v3(-1, 0, 0)), W = 0.26, H = 0.2, C = -0.31;
    sweep(m('iron'), inM(Q, [[-0.31, 0, 0], [0.31, 0, 0]]), 0.0098, sk, { cols: 8, caps: true }); for (const s of [1, -1]) { sweep(m('iron'), inM(Q, [[s * 0.31, 0, 0], [s * 0.34, 0.02, 0], [s * 0.325, 0.045, 0], [s * 0.3, 0.036, 0]]), 0.007, sk, { cols: 6, caps: true }); if (!(worn >= 3 && s > 0)) for (const [y, r] of [[-0.028, 0.026], [-0.074, 0.026]]) sweep(m('iron'), inM(Q, circle(0, y, r, 14).map(([a, b]) => (y < -0.05 ? [s * 0.19, b, a] : [s * 0.19 + a, b, 0]) as [number, number, number])), 0.0045, sk, { cols: 5, closed: true }); }
    const T = worn >= 3 ? Q.clone().multiply(xf([-0.19, -0.1, 0], [0, 0, -14 * DEG])).multiply(xf([0.19, 0.1, 0])) : Q, on = (x: number, y: number, z = 0) => T.clone().multiply(xf([x, C + y, z]));
    const edge = (w: number, h: number): [number, number][] => [[-w, -h * 0.8], [-w * 0.55, -h], [0, -h * 0.9], [w * 0.55, -h], [w, -h * 0.8], [w, h * 0.72], [w * 0.7, h], [-w * 0.7, h], [-w, h * 0.72]]; cut(m('frame'), sk, edge(W, H), 0.022, { m: on(0, 0) }); cut(m('main'), sk, edge(W - 0.024, H - 0.024), 0.028, { m: on(0, 0) });
    const boot: [number, number][] = [[-0.055, 0.115], [0.03, 0.115], [0.026, 0.0], [0.05, -0.03], [0.115, -0.052], [0.128, -0.082], [0.12, -0.098], [0.0, -0.1], [-0.012, -0.088], [-0.02, -0.112], [-0.066, -0.112], [-0.062, -0.03], [-0.052, 0.02]]; cut(m('frame'), sk, boot, 0.034, { m: on(-0.02, 0) }); for (const y of [0.09, -0.076]) box(m('main'), on(-0.02 + (y < 0 ? 0.035 : -0.012), y), [y < 0 ? 0.15 : 0.076, 0.006, 0.037], sk);
  },
});

reg({
  id: 'stoppaddle',
  label: 'Stop paddle',
  about: 'A round red board on a short handle with a white bar across it, 28 cm across and 45 cm out past the thumb, held up into the road by somebody in a yellow coat while forty children cross. `Halt` with the other hand; `HoldTorch`, `WaveFlag`.',
  kind: 'token',
  ...filed('machine-modern scifi | wasteland'),
  channels: { main: { label: 'Red', color: '#c8241f', kind: 'plastic' }, white: { label: 'White', color: '#f4f1e8', kind: 'plastic' }, handle: { label: 'Handle', color: '#2a2d31', kind: 'rubber' } },
  grip: 'handle',
  thick: 0.028,
  build({ m, sk, hand, worn }) {
    rod(m('handle'), sk, 0.0138 * hand, -0.09, 0.09, { segs: 9 }); rod(m('white'), sk, 0.0105, 0.08, 0.24, { segs: 9 }); const Y = 0.37, R = 0.14; const bent = worn >= 3 ? 0.12 : 0;
    const F = xf([0, Y, 0], [bent, 0, 0]); cut(m('white'), sk, circle(0, 0, R, 32), 0.008, { m: F }); cut(m('main'), sk, circle(0, 0, R - 0.011, 32), 0.0096, { m: F }); box(m('white'), F, [0.18, 0.042, 0.011], sk); if (worn >= 2) box(m('white'), F.clone().multiply(xf([0.06, -0.07, 0.0049], [0, 0, 0.6])), [0.05, 0.003, 0.001], sk);
  },
});

reg({
  id: 'litterpicker',
  label: 'Litter picker',
  about: 'A light tube 86 cm long with a trigger in the grip and two rubber claws at the far end (`claw` shuts them), the claws ahead of the fist and down (+Z). A crisp packet has just been arrested. `PickLitter`.',
  kind: 'tool',
  ...filed('modern scifi | wasteland'),
  channels: { main: { label: 'Tube', color: '#aab2b8', kind: 'metal' }, dark: { label: 'Grip & claws', color: '#2a7a5a', kind: 'rubber' }, litter: { label: 'Packet', color: '#d8a02c', kind: 'plastic' } },
  grip: 'handle',
  thick: [0.028, 0.034],
  moves: { claw: { about: 'the second claw, shut on the first', at: [-0.014, 0.05, 0.79], turn: [0, 12, 0] } },
  build({ m, part, sk, hand, worn }) {
    rod(m('dark'), sk, 0.0142 * hand, -0.062, 0.058, { segs: 9, flat: 1.15 }); sweep(m('dark'), [v3(0, 0.05, -0.006), v3(0, 0.062, 0.02), v3(0, 0.052, 0.07)], 0.0135, sk, { cols: 9, caps: true }); sweep(m('dark'), [v3(0, -0.058, 0.004), v3(0, -0.05, 0.036), v3(0, 0.02, 0.044), v3(0, 0.048, 0.05)], 0.0052, sk, { cols: 7, caps: true });
    sweep(m('main'), [v3(0, 0.052, 0.06), v3(0, 0.05, 0.79)], 0.0088, sk, { cols: 9, caps: true }); box(m('dark'), xf([0, 0.05, 0.79]), [0.044, 0.018, 0.03], sk);
    const K = part('claw'), claw = (sink: ReturnType<typeof m>, s: number) => { sweep(sink, [v3(s * 0.014, 0.05, 0.795), v3(s * 0.036, 0.05, 0.83), v3(s * 0.034, 0.05, 0.87), v3(s * 0.012, 0.05, 0.9)], (): [number, number] => [0.0045, 0.0095], sk, { cols: 7, caps: true, up: v3(0, 1, 0) }); box(sink, xf([s * 0.012, 0.05, 0.9], [0, s * 0.6, 0]), [0.006, 0.024, 0.018], sk); }; claw(m('dark'), 1); claw(K('dark'), -1);
    if (worn < 3) box(m('litter'), xf([0, 0.045, 0.915], [0.2, 0.3, 0.5]), [0.005, 0.07, 0.05], sk);
  },
});

reg({
  id: 'hairdryer',
  label: 'Hair dryer',
  about: 'A hair dryer: the grip in the fist, a drum over it with a grille behind and a flat nozzle ahead (+Z), a flex with a plug. Two mothers have been shot with it this week. `AimPistol`; `Comb` with the other hand.',
  kind: 'device',
  ...filed('machine-modern | scifi'),
  channels: { main: { label: 'Case', color: '#d8607c', kind: 'plastic' }, dark: { label: 'Nozzle & grille', color: '#24262a', kind: 'plastic' }, trim: { label: 'Switch & ring', color: '#e6e3da', kind: 'metal' } },
  grip: 'handle',
  thick: [0.032, 0.038],
  build({ m, sk, hand, worn }) {
    ball(m('main'), xf([0, -0.018, 0], [-8 * DEG, 0, 0], [0.0165 * hand, 0.075, 0.0195]), sk, { rows: 10, cols: 12, warp: (q) => { q.y = Math.sign(q.y) * Math.abs(q.y) ** 0.6; } }); const C = xf([0, 0.082, 0.02], [90 * DEG, 0, 0]);
    lathe(m('main'), [[0.036, -0.075], [0.042, -0.068], [0.044, -0.03], [0.038, 0.03], [0.028, 0.075], [0.028, 0.09]], C, sk, { cols: 22 }); lathe(m('dark'), [[0.036, -0.0745], [0.024, -0.079], [0, -0.08]], C, sk, { cols: 18 }); for (const r of [0.01, 0.019, 0.028]) lathe(m('trim'), [[r - 0.0016, -0.079 + r * 0.05], [r, -0.0815 + r * 0.05], [r + 0.0016, -0.079 + r * 0.05]], C, sk, { cols: 16 });
    lathe(m('trim'), [[0.0288, 0.083], [0.0308, 0.085], [0.0308, 0.092], [0.0288, 0.094]], C, sk, { cols: 20 }); if (worn < 3) sweep(m('dark'), [v3(0, 0.082, 0.11), v3(0, 0.082, 0.135), v3(0, 0.082, 0.165)], (f): [number, number] => [lerp(0.027, 0.04, f), lerp(0.027, 0.009, f)], sk, { cols: 14, up: v3(0, 1, 0), caps: true });
    for (const y of [0.012, 0.03]) box(m('trim'), xf([0, y, 0.0205], [-8 * DEG, 0, 0]), [0.013, 0.011, 0.005], sk); sweep(m('dark'), [v3(0, -0.092, -0.01), v3(0, -0.13, -0.018), v3(0.02, -0.24, -0.01), v3(-0.006, -0.36, 0.02), v3(0.012, -0.44, 0.01)], 0.0036, sk, { cols: 6, caps: true }); box(m('dark'), xf([0.013, -0.455, 0.01]), [0.02, 0.03, 0.018], sk); for (const s of [1, -1]) rod(m('trim'), sk, 0.0022, -0.485, -0.468, { x: 0.013 + s * 0.006, z: 0.01, segs: 6 });
  },
});

reg({
  id: 'shoebrush',
  label: 'Shoe brush',
  about: 'A curved wooden back with a thick pad of horsehair, 17 cm long, the back in the palm and the bristles out before the knuckles (+Z). `Give`, `Take`; there is always one more boot.',
  kind: 'tool',
  ...filed('steam-modern'),
  channels: { main: { label: 'Back', color: '#9a6236', kind: 'plastic' }, hair: { label: 'Bristles', color: '#2a211c', kind: 'fur' }, polish: { label: 'Polish', color: '#121013', kind: 'felt' } },
  grip: 'handle',
  thick: [0.046, 0.03],
  wide: true,
  build({ m, sk, worn }) {
    ball(m('main'), xf([0, 0.0, 0.0], [0, 0, 0], [0.0245, 0.086, 0.0125]), sk, { rows: 14, cols: 14, warp: (q) => { q.y = Math.sign(q.y) * Math.abs(q.y) ** 0.75; q.x = Math.sign(q.x) * Math.abs(q.x) ** 0.7 * (1 - 0.14 * (1 - q.y * q.y)); q.z = Math.sign(q.z) * Math.abs(q.z) ** 0.7 - 0.35 * (1 - q.y * q.y) + 0.3; } });
    const cols = 6, rows = 17; for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const y = lerp(-0.074, 0.074, i / (rows - 1)), x = lerp(-0.0185, 0.0185, j / (cols - 1)) * (1 - 0.16 * (i / (rows - 1) - 0.5) ** 2), h = 0.027 * (worn >= 2 ? 0.7 : 1) + 0.002 * Math.sin(i * 5 + j * 3); if ((i === 0 || i === rows - 1) && (j === 0 || j === cols - 1)) continue; sweep(m('hair'), [v3(x, y, 0.008), v3(x * 1.1 + 0.001 * Math.sin(i * 3 + j), y * 1.02, 0.01 + h)], 0.0047, sk, { cols: 5, caps: true }); }
    box(m('polish'), xf([0.002, 0.03, 0.0372]), [0.026, 0.05, 0.002], sk);
  },
});

reg({
  id: 'balloon',
  label: 'Balloon',
  about: 'A balloon as big as a head on a string a metre long that is wound once about the fist: it stands up over whoever has it, and is let go of once. `HoldTorch`, `Give`, `Wave` with the other hand.',
  kind: 'toy',
  ...filed('machine-modern | scifi steam'),
  channels: { main: { label: 'Balloon', color: '#c8322f', kind: 'rubber' }, light: { label: 'Glint', color: '#f6c0b8', kind: 'plastic' }, string: { label: 'String', color: '#e9e4d4', kind: 'straw', ink: false } },
  grip: 'handle',
  thick: 0.016,
  build({ m, sk, worn }) {
    // (it is drawn as it stands in still air: the string has a lazy bend, the balloon at the top of it)
    const top = 0.92, k = worn >= 2 ? 0.72 : 1, line = Array.from({ length: 21 }, (_, i) => { const f = i / 20; return v3(0.03 * Math.sin(f * 5.2) * f, lerp(-0.02, top, f), 0.022 * Math.sin(f * 3.8) * f); }), e = line[20]; sweep(m('string'), line, 0.0016, sk, { cols: 4, caps: true });
    sweep(m('string'), Array.from({ length: 24 }, (_, i) => v3(0.0085 * Math.cos(i * 0.6), -0.016 + i * 0.0014, 0.0085 * Math.sin(i * 0.6))), 0.0016, sk, { cols: 4, caps: true }); sweep(m('string'), [v3(0.0085, -0.016, 0), v3(0.02, -0.06, 0.004), v3(0.012, -0.12, 0)], 0.0016, sk, { cols: 4, caps: true });
    lathe(m('main'), [[0, 0.004], [0.0085, 0], [0.005, 0.01], [0.012 * k, 0.026], [0.06 * k, 0.082 * k], [0.104 * k, 0.15 * k], [0.122 * k, 0.215 * k], [0.114 * k, 0.272 * k], [0.082 * k, 0.314 * k], [0.04 * k, 0.334 * k], [0, 0.34 * k]], xf([e.x, e.y - 0.004, e.z], [0.04, 0, -0.05]), sk, { cols: 26 });
    ball(m('light'), xf([e.x + 0.052 * k, e.y + 0.255 * k, e.z + 0.092 * k], [-0.4, 0.5, -0.5], [0.013 * k, 0.027 * k, 0.004]), sk, { rows: 5, cols: 9 });
  },
});
