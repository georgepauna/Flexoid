import { Matrix4, Vector3 } from 'three';
import { DEG, lerp, TAU } from '../core/math';
import { sweep } from '../core/builder';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { along, arc, circle, cut, EDGE, FLAT, onPalm, PALM, reg, ring, rod } from './base';
import { RIFLE } from './arms';
import { guard } from './ranged';
import { collar, haft } from './field';
import { hung, sackLines } from './house';
import { filed } from '../parts/worlds';

// The rest of the workshop, the mine and the road: what wood, leather, clay and iron are worked with, what rock is broken
// with and what is looked for in it, and what a traveller and a boatman have in hand.

const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);
const slip = (x: number, y: number, z: number) => onPalm().multiply(xf([x, y, z]));

reg({
  id: 'plumbline',
  label: 'Plumb line',
  about: 'A brass bob on a chalked line, hung from the fist by the reel the line is wound on: the point of the bob 62 cm from the fist to +Z. It hangs still and says what is upright. `RaiseLantern`, `CarryHung`.',
  kind: 'tool',
  ...filed('ancient medieval-modern'),
  channels: { main: { label: 'Brass', color: '#b8934a', kind: 'metal' }, line: { label: 'Line', color: '#e8e2d0', kind: 'straw' }, reel: { label: 'Reel', color: '#7a4a2b', kind: 'plastic' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand }) {
    const F = 0.62, at = hung(F);
    rod(m('reel'), sk, 0.0105 * hand, -0.062, 0.062);
    for (const y of [-0.064, 0.064]) cyl(m('reel'), xf([0, y, 0]), 0.021 * hand, 0.021 * hand, 0.008, sk, 12);
    for (let i = 0; i < 4; i++) rod(m('line'), sk, 0.0128 * hand, 0.03 + i * 0.007, 0.035 + i * 0.007);
    cyl(m('line'), xf([0, (F + 0.11) / 2, -0.03]).premultiply(at), 0.0016, 0.0016, F - 0.13, sk, 5);
    lathe(m('main'), [[0, 0], [0.004, 0.012], [0.017, 0.055], [0.0205, 0.075], [0.019, 0.09], [0.011, 0.098], [0.009, 0.104], [0.0125, 0.109], [0.008, 0.117], [0, 0.119]], xf([0, 0, -0.03]).premultiply(at), sk, { cols: 12 });
  },
  spots: () => ({ foot: [0, 0, 0.62], up: [0, 0, -1] }),
});

reg({
  id: 'spiritlevel',
  label: 'Spirit level',
  about: 'A level 60 cm long, held by one end: a yellow bar with a vial of green spirit in its middle and one across its near end, where it is looked at 10 cm out past the thumb, all of them seen from +Z. `Examine`.',
  kind: 'tool',
  ...filed('steam-scifi'),
  channels: { main: { label: 'Body', color: '#d9a520', kind: 'metal' }, trim: { label: 'Ends', color: '#26292d', kind: 'plastic' }, vial: { label: 'Vials', color: '#9fd04a', kind: 'glass' }, lines: { label: 'Lines', color: '#1c1e21', kind: 'plastic' } },
  grip: 'handle',
  thick: [0.021, 0.05],
  build({ m, sk, worn }) {
    const Y0 = -0.09, L = 0.6, W = 0.05, T = 0.021;
    box(m('main'), xf([0, Y0 + L / 2, 0]), [T, L, W], sk);
    for (const y of [Y0, Y0 + L]) box(m('trim'), xf([0, y, 0]), [T + 0.003, 0.012, W + 0.003], sk);
    // the vials, each in a window through the bar: a bubble between two lines (one leaked dry in an old one)
    for (const [y, across] of [[0.1, 1], [Y0 + L / 2, 0], [Y0 + L - 0.07, 1]] as const) {
      box(m('trim'), xf([0, y, 0]), [T + 0.002, across ? 0.03 : 0.056, across ? W * 0.86 : 0.026], sk);
      if (worn >= 3 && y > 0.3) continue;
      cyl(m('vial'), xf([0, y, 0], [across ? 90 * DEG : 0, 0, 0]), 0.0128, 0.0128, across ? W * 0.76 : 0.046, sk, 8);
      for (const s of [-1, 1]) cyl(m('lines'), xf([0, y + (across ? 0 : s * 0.007), across ? s * 0.007 : 0], [across ? 90 * DEG : 0, 0, 0]), 0.0131, 0.0131, 0.0014, sk, 8);
    }
  },
});

reg({
  id: 'tapemeasure',
  label: 'Measuring tape',
  about: 'A steel tape run out of its case, flat on a table under the flat of the left hand as the `rule` is: the tape 50 cm out to the right (-X) with a hook at its end, its marked face up to the palm, the case on the table outside the hand. `Measure`.',
  kind: 'tool',
  ...filed('machine-scifi wasteland'),
  channels: { main: { label: 'Tape', color: '#e3b92f', kind: 'metal' }, body: { label: 'Case', color: '#2b2f34', kind: 'plastic' }, trim: { label: 'Clip & hook', color: '#aab2b8', kind: 'metal' }, lines: { label: 'Marks', color: '#1d1f22', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    const z = -PALM * hand, X = 0.085, LEN = 0.56, W = 0.022;
    box(m('main'), xf([X - LEN / 2, 0, z + 0.002]), [LEN, W, 0.0022], sk);
    box(m('trim'), xf([X - LEN + 0.004, 0, z + 0.003]), [0.012, W + 0.002, 0.0044], sk);
    for (let i = 1; i < 26; i++) { const long = i % 5 === 0, len = long ? 0.018 : 0.009; if (worn < 2 || i % 7 !== 3) box(m('lines'), xf([X - LEN + 0.004 + i * 0.02, W / 2 - len / 2 - 0.001, z + 0.0007]), [long ? 0.002 : 0.0013, len, 0.0005], sk); }
    // the case stands on the table past the little finger: its foot where the tape lies
    const c = xf([X + 0.034, 0, z + 0.0035], [90 * DEG, 0, 0]);
    cut(m('body'), sk, [[-0.036, 0], [0.034, 0], [0.036, 0.03], [0.03, 0.054], [0.01, 0.066], [-0.016, 0.062], [-0.034, 0.04]].map(([x, y]): [number, number] => [x, y]), 0.034, { m: c.clone().multiply(xf([0, 0, 0], [0, 0, 0])) });
    for (const s of [-1, 1]) lathe(m('main'), [[0, 0.0008], [0.021, 0.0008], [0.022, 0], [0, 0]], c.clone().multiply(xf([0, 0.034, s * 0.0172], [s * 90 * DEG, 0, 0])), sk, { cols: 14 });
    box(m('trim'), c.clone().multiply(xf([-0.033, 0.012, 0])), [0.006, 0.014, 0.022], sk);
  },
});

/** The brace: under the pad in the left fist, how far out its crank is and where, and the point of the bit. */
export const BRACE = { out: 0.095, from: -0.12, to: -0.21, tip: -0.42 };
reg({
  id: 'brace',
  label: 'Brace and bit',
  about: 'A carpenter\'s brace: a round pad in the fist that leans on it, and under that the crank (part `crank`, which goes round) with its handle 9.5 cm out to +Z and 16 cm down, a chuck and an auger bit whose point is 42 cm under the pad (-Y). `Bore`.',
  kind: 'tool',
  ...filed('renaissance-machine wasteland'),
  channels: { main: { label: 'Wood', color: '#6b3f22', kind: 'plastic' }, metal: { label: 'Steel', color: '#8d959b', kind: 'metal' }, bit: { label: 'Bit', color: '#5b6269', kind: 'metal' } },
  grip: 'handle',
  wide: true,
  build({ m, part, sk, hand, worn }) {
    const { out: O, from: A, to: B, tip: T } = BRACE;
    lathe(m('main'), [[0, 0.03], [0.02, 0.028], [0.032, 0.018], [0.034, 0.006], [0.028, -0.006], [0.014, -0.014], [0, -0.016]], FLAT, sk, { cols: 14 });
    cyl(m('metal'), xf([0, -0.03, 0]), 0.0105, 0.0125, 0.03, sk, 10);
    const c = part('crank');
    sweep(c('metal'), [v3(0, -0.04, 0), v3(0, -0.07, 0.004), v3(0, -0.095, 0.05), v3(0, -0.108, O - 0.012), v3(0, A, O), v3(0, B, O), v3(0, B - 0.012, O - 0.012), v3(0, B - 0.025, 0.05), v3(0, B - 0.05, 0.004), v3(0, B - 0.08, 0)], 0.0072, sk, { cols: 7, caps: true });
    lathe(c('main'), [[0.008, A - 0.002], [0.0135 * hand, A - 0.01], [0.0155 * hand, (A + B) / 2], [0.0135 * hand, B + 0.01], [0.008, B + 0.002]], xf([0, 0, O]), sk, { cols: 10 });
    lathe(c('metal'), [[0.009, B - 0.07], [0.0165, B - 0.078], [0.0165, B - 0.1], [0.012, B - 0.116], [0.006, B - 0.12]], FLAT, sk, { cols: 10 });
    // the auger: a twist round a core, a point under it
    const y0 = B - 0.118, y1 = worn >= 3 ? T + 0.03 : T;
    cyl(c('bit'), xf([0, (y0 + y1) / 2, 0]), 0.0034, 0.0034, y0 - y1, sk, 6);
    sweep(c('bit'), Array.from({ length: 19 }, (_, i) => { const f = i / 18, a = f * TAU * 3; return v3(0.0052 * Math.cos(a), lerp(y0 - 0.012, y1 + 0.008, f), 0.0052 * Math.sin(a)); }), 0.0034, sk, { cols: 5, caps: true });
  },
  moves: { crank: { about: 'the crank and the bit with it: once round', at: [0, -0.04, 0], turn: [0, 360, 0] } },
});

/** The bench plane: its sole under the fist, and its front knob. */
export const PLANE = { sole: 0.074, knob: [0, -0.006, 0.158] as [number, number, number] };
reg({
  id: 'handplane',
  label: 'Bench plane',
  about: 'A smoothing plane held by the handle at its back: the handle upright in the fist, the plane ahead of it (+Z) 25 cm long with a round knob for the other hand 16 cm on, its sole 7.4 cm under the fist, a shaving curling out of its mouth (`handplane_shaving`). `Plane`.',
  kind: 'tool',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Wood', color: '#8a5a30', kind: 'plastic' }, body: { label: 'Body', color: '#2f3a40', kind: 'metal' }, metal: { label: 'Iron', color: '#aab2b8', kind: 'metal' }, shaving: { label: 'Shaving', color: '#e4c48c', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const S = -PLANE.sole, z0 = -0.065, z1 = 0.205, W = 0.064;
    // the body: a sole, two cheeks that rise by the iron
    box(m('metal'), xf([0, S + 0.004, (z0 + z1) / 2]), [W, 0.008, z1 - z0], sk);
    for (const s of [-1, 1]) cut(m('body'), sk, [[z0 + 0.03, S + 0.006], [z1 - 0.01, S + 0.006], [z1 - 0.02, S + 0.016], [0.13, S + 0.022], [0.092, S + 0.048], [0.05, S + 0.05], [0.02, S + 0.026], [z0 + 0.04, S + 0.014]], 0.004, { m: xf([s * (W / 2 - 0.002), 0, 0]).multiply(EDGE) });
    // the handle in the fist, raked forward and horned at the top
    sweep(m('main'), [v3(0, S + 0.006, -0.016), v3(0, -0.04, -0.008), v3(0, 0, 0), v3(0, 0.036, 0.004), v3(0, 0.056, -0.006), v3(0, 0.062, -0.024)], (f): [number, number] => [0.0115 * hand, (0.0165 + 0.004 * Math.cos(f * 9)) * hand * (f > 0.9 ? 0.7 : 1)], sk, { cols: 8, caps: true, up: new Vector3(1, 0, 0) });
    lathe(m('main'), [[0.012, S + 0.006], [0.011, -0.03], [0.018, -0.016], [0.0205, -0.004], [0.016, 0.008], [0, 0.013]], xf([0, 0, PLANE.knob[2]]), sk, { cols: 12 });
    // the iron at its slant, the lever over it, the screw behind
    box(m('metal'), xf([0, S + 0.05, 0.052], [-42 * DEG, 0, 0]), [0.046, 0.11, 0.004], sk);
    box(m('body'), xf([0, S + 0.054, 0.059], [-42 * DEG, 0, 0]), [0.036, 0.07, 0.008], sk);
    ball(m('metal'), xf([0, S + 0.066, 0.058]), sk, { rows: 4, cols: 8, warp: (q) => void q.multiplyScalar(0.01) });
    if (worn < 3) sweep(m('shaving'), Array.from({ length: 15 }, (_, i) => { const f = i / 14, a = f * TAU * 1.5, r = 0.022 - 0.008 * f; return v3(0.004 + 0.012 * f, S + 0.05 + 0.02 * f + r * Math.sin(a), 0.106 - r * Math.cos(a) + 0.02 * f); }), (): [number, number] => [0.017, 0.0009], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
  },
});

reg({
  id: 'adze',
  label: 'Adze',
  about: 'A carpenter\'s adze, held near the end of its curved haft as the `axe` is: its blade across the haft, 60 cm out past the thumb and turned to +Z, its edge along X. It hollows and squares timber. `Chop`.',
  kind: 'tool',
  ...filed('prehistoric ancient medieval-steam southseas norse'),
  channels: { handle: { label: 'Haft', color: '#a07a4a', kind: 'plastic' }, head: { label: 'Head', color: '#4a5057', kind: 'metal' }, edge: { label: 'Edge', color: '#aeb6bb', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    haft(m('handle'), sk, 0.0145 * hand, -0.11, 0.64, { bow: 0.018 });
    box(m('head'), xf([0, 0.615, 0]), [0.038, 0.052, 0.05], sk);
    box(m('head'), xf([0, 0.62, -0.036]), [0.028, 0.03, 0.03], sk);
    const line = [v3(0, 0.618, 0.02), v3(0, 0.61, 0.06), v3(0, 0.585, 0.105), v3(0, 0.55, 0.138)];
    sweep(m('head'), line, (f): [number, number] => [0.018 + 0.024 * f, 0.011 - 0.007 * f], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
    sweep(m('edge'), [line[3], v3(0, 0.532, 0.151), v3(0, worn >= 2 ? 0.526 : 0.52, 0.157)], (f): [number, number] => [0.042 + 0.003 * f, 0.004 * (1 - 0.8 * f)], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
  },
});

reg({
  id: 'broadaxe',
  label: 'Broad axe',
  about: 'A hewing axe with a blade as broad as two hands, flat on one side, for squaring a log: held near the end of its haft, the head 52 cm out past the thumb, its edge to +Z and 24 cm long. `Chop`, `Smash`.',
  kind: 'tool',
  ...filed('medieval-steam norse europe'),
  channels: { handle: { label: 'Haft', color: '#94703f', kind: 'plastic' }, head: { label: 'Head', color: '#474d54', kind: 'metal' }, edge: { label: 'Edge', color: '#b4bcc1', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    haft(m('handle'), sk, 0.015 * hand, -0.11, 0.585);
    cut(m('head'), sk, [[-0.032, 0.495], [-0.032, 0.56], [0.03, 0.558], [0.07, 0.585], [0.128, 0.636], [0.142, 0.6], [0.142, 0.45], [0.128, 0.405], [0.07, 0.466], [0.03, 0.497]], 0.02, { m: EDGE });
    const nick = worn >= 2 ? 0.007 : 0;
    cut(m('edge'), sk, [[0.126, 0.638], [0.158, 0.65], [0.168, 0.6], [0.171 - nick, 0.545], [0.17, 0.53], [0.166, 0.44], [0.156, 0.39], [0.126, 0.403]], 0.006, { m: EDGE });
    box(m('edge'), xf([0, 0.587, 0]), [0.005, 0.006, 0.03], sk);
  },
});

reg({
  id: 'pulleyblock',
  label: 'Pulley block',
  about: 'A wooden pulley block with an iron hook and a rope through it, hung from the fist by the hook: its foot 34 cm from the fist to +Z, the rope\'s two ends below it. `CarryHung`.',
  kind: 'tool',
  ...filed('ancient medieval-machine sail wasteland'),
  channels: { main: { label: 'Shell', color: '#8b6236', kind: 'plastic' }, metal: { label: 'Iron', color: '#4b5157', kind: 'metal' }, rope: { label: 'Rope', color: '#b99a66', kind: 'straw' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand }) {
    const F = 0.34, at = hung(F);
    // the hook lies in the fist along Y; its shank goes down to the swivel
    sweep(m('metal'), [v3(0, -0.055, 0.03), v3(0, -0.05, 0.008), v3(0, -0.02, 0), v3(0, 0.02, 0), v3(0, 0.05, 0.01), v3(0, 0.052, 0.04), v3(0, 0.03, 0.07), v3(0, 0, 0.1)], (f) => (0.007 + 0.003 * Math.sin(Math.PI * f)) * hand, sk, { cols: 7, caps: true });
    cyl(m('metal'), xf([0, F - 0.115, 0]).premultiply(at), 0.0155, 0.0155, 0.026, sk, 10);
    // the shell: two cheeks and the sheave between them, an iron strap round it
    for (const s of [-1, 1]) lathe(m('main'), [[0, 0.014], [0.03, 0.013], [0.05, 0.004], [0.052, -0.006], [0, -0.006]], xf([0, 0.125, s * 0.019], [s * 90 * DEG, 0, 0], [0.84, 1, 1.34]).premultiply(at), sk, { cols: 16 });
    lathe(m('metal'), [[0, 0.012], [0.04, 0.012], [0.033, 0], [0.04, -0.012], [0, -0.012]], xf([0, 0.125, 0], [90 * DEG, 0, 0]).premultiply(at), sk, { cols: 16 });
    for (const s of [-1, 1]) box(m('metal'), xf([0, 0.14, s * 0.0345]).premultiply(at), [0.02, 0.13, 0.005], sk);
    cyl(m('metal'), xf([0, 0.125, 0], [90 * DEG, 0, 0]).premultiply(at), 0.009, 0.009, 0.082, sk, 8);
    const over = [[-0.038, -0.03], [-0.039, 0.05], [-0.0395, 0.12], [-0.03, 0.152], [0, 0.1655], [0.03, 0.152], [0.0395, 0.12], [0.042, 0.05], [0.05, 0.0]].map(([x, y]) => v3(x, y, 0).applyMatrix4(at));
    sweep(m('rope'), over, 0.0085, sk, { cols: 6, caps: true });
  },
  spots: () => ({ foot: [0, 0, 0.34], up: [0, 0, -1] }),
});

reg({
  id: 'paintroller',
  label: 'Paint roller',
  about: 'A paint roller: a ribbed handle in the fist, a bent wire frame and a woolly roller 23 cm wide across the far end of it, 19 cm out past the thumb, its side to +Z on the wall. `Paint`, `Give`.',
  kind: 'tool',
  ...filed('machine-modern scifi'),
  channels: { main: { label: 'Handle', color: '#c2352e', kind: 'plastic' }, metal: { label: 'Frame', color: '#a4acb2', kind: 'metal' }, paint: { label: 'Roller', color: '#d6c08a', kind: 'fur' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0125 * hand, Y = 0.165, W = 0.115;
    rod(m('main'), sk, r, -0.07, 0.05, { r1: r * 0.8 });
    for (let i = 0; i < 4; i++) rod(m('main'), sk, r * 1.1, -0.052 + i * 0.024, -0.042 + i * 0.024);
    sweep(m('metal'), [v3(0, 0.045, 0), v3(0, 0.09, 0), v3(0.02, 0.105, 0), v3(W + 0.012, 0.112, 0), v3(W + 0.02, 0.125, 0), v3(W + 0.018, Y, 0), v3(W - 0.01, Y, 0)], 0.0036, sk, { cols: 6, caps: true });
    lathe(m('paint'), [[0, -W], [0.021, -W], [0.0245, -W + 0.006], [worn >= 2 ? 0.0225 : 0.0245, 0], [0.0245, W - 0.006], [0.021, W], [0, W]], xf([0, Y, 0], [0, 0, 90 * DEG]), sk, { cols: 14 });
    for (const s of [-1, 1]) cyl(m('metal'), xf([s * (W + 0.0015), Y, 0], [0, 0, 90 * DEG]), 0.0125, 0.0125, 0.004, sk, 10);
  },
});

/** The file: how far its end is past the thumb, where the other hand has it. */
export const FILE = 0.3;
reg({
  id: 'handfile',
  label: 'File',
  about: 'A flat steel file with a wooden handle in the fist, its cut faces to +Z and -Z, its end 30 cm out past the thumb, where the other hand leads it. `File`.',
  kind: 'tool',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Handle', color: '#b07b3e', kind: 'plastic' }, blade: { label: 'File', color: '#5c646b', kind: 'metal' }, trim: { label: 'Ferrule & cut', color: '#a8b0b6', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0135 * hand;
    lathe(m('main'), [[0, -0.075], [r * 0.8, -0.072], [r * 1.12, -0.05], [r, 0], [r * 0.86, 0.03], [r * 0.9, 0.05], [0, 0.052]], FLAT, sk, { cols: 10 });
    rod(m('trim'), sk, r * 0.94, 0.036, 0.054);
    cut(m('blade'), sk, [[-0.004, 0.052], [0.004, 0.052], [0.0125, 0.082], [0.0125, 0.27], [0.0085, FILE], [-0.0085, FILE], [-0.0125, 0.27], [-0.0125, 0.082]], 0.0056);
    // the cut: rows of slanting teeth on both faces, worn bright in the middle of an old one
    for (let i = 0; i < 24; i++) if (worn < 2 || i < 8 || i > 15) for (const s of [-1, 1]) box(m('trim'), xf([0, 0.09 + i * 0.0078, s * 0.0029], [0, 0, 0.5]), [0.021, 0.0014, 0.0008], sk);
  },
});

reg({
  id: 'awl',
  label: 'Awl',
  about: 'A saddler\'s awl: a pear of a handle in the fist and a steel point 11 cm out past the thumb. It makes the holes a needle goes through. `Repair`, `Stab`.',
  kind: 'tool',
  ...filed('prehistoric ancient medieval-modern wasteland'),
  channels: { main: { label: 'Handle', color: '#8d5a2f', kind: 'plastic' }, metal: { label: 'Steel', color: '#a6aeb4', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    lathe(m('main'), [[0, -0.052], [0.013, -0.048], [0.0185, -0.03], [0.0165, 0.002], [0.0105, 0.032], [0.0085, 0.042], [0, 0.044]].map(([r, y]) => [r * hand, y]), FLAT, sk, { cols: 10 });
    rod(m('metal'), sk, 0.0092, 0.036, 0.05);
    sweep(m('metal'), [v3(0, 0.046, 0), v3(0, 0.085, 0.001), v3(0, 0.112, 0.004)], (f) => 0.0036 * (1 - 0.88 * f), sk, { cols: 6, caps: true });
  },
});

reg({
  id: 'leatherknife',
  label: 'Leather knife',
  about: 'A saddler\'s round knife: a short handle in the fist and a half moon of a blade 13 cm across at the end of it, its edge all round the far side, 14 cm out past the thumb. `Slice` rocks it through a hide.',
  kind: 'tool',
  ...filed('ancient nile | medieval-modern'),
  channels: { main: { label: 'Handle', color: '#5a3a22', kind: 'plastic' }, blade: { label: 'Blade', color: '#8f979c', kind: 'metal' }, edge: { label: 'Edge', color: '#c5ccd0', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    lathe(m('main'), [[0, -0.062], [0.012, -0.058], [0.0145, -0.03], [0.012, 0.01], [0.0115, 0.044], [0, 0.046]].map(([r, y]) => [r * hand, y]), FLAT, sk, { cols: 10 });
    rod(m('blade'), sk, 0.0108, 0.036, 0.056);
    const C = 0.082, moon = (r: number) => arc(0, C, r, -12, 192, 16);
    cut(m('blade'), sk, [...moon(0.052), [-0.02, C - 0.02], [-0.006, 0.05], [0.006, 0.05], [0.02, C - 0.02]], 0.0032, { m: EDGE });
    cut(m('edge'), sk, [...moon(0.062), ...moon(0.051).reverse()], 0.0014, { m: EDGE });
  },
});

/** The loom: where the web is woven, the rod the threads are lifted by and how far it comes out, half as wide as its web. */
export const LOOM = { fell: 1.03, rod: 1.2, way: 0.1, half: 0.42, z: 0 };
reg({
  id: 'loom',
  label: 'Upright loom',
  about: 'A standing loom: two posts and a beam 1.75 m up with the threads of the warp hung straight down from it in one sheet at Z = 0, the finished cloth on the beam below, woven up to 1.03 m; and the rod that lifts every other thread, on two pegs (part `rod`: 10 cm out to -Z). Whoever weaves stands before it at -Z. `Weave`, with the `shuttle`.',
  kind: 'stand',
  ...filed('ancient medieval-steam norse africa americas'),
  channels: { main: { label: 'Frame', color: '#7d5a36', kind: 'plastic' }, warp: { label: 'Warp', color: '#e6dcc4', kind: 'straw' }, cloth: { label: 'Cloth', color: '#8f3b34', kind: 'cloth' }, band: { label: 'Pattern', color: '#dcb45a', kind: 'cloth' }, stone: { label: 'Pegs', color: '#5a4028', kind: 'plastic' } },
  grip: 'item',
  tall: 1.8,
  build({ m, part, sk, worn }) {
    const { fell: F, rod: R, half: H } = LOOM, X = H + 0.1, low = 0.6;
    for (const s of [-1, 1]) {
      box(m('main'), xf([s * X, 0.9, 0.03]), [0.06, 1.8, 0.06], sk);
      box(m('main'), xf([s * X, 0.03, 0.03]), [0.07, 0.06, 0.52], sk);
      sweep(m('main'), [v3(s * X, 0.05, 0.25), v3(s * X, 0.62, 0.05)], (): [number, number] => [0.018, 0.024], sk, { cols: 4, caps: true });
      // the pegs the rod lies on
      sweep(m('stone'), [v3(s * X, R - 0.03, 0.01), v3(s * X, R - 0.028, -0.15), v3(s * X, R - 0.012, -0.168)], 0.009, sk, { cols: 6, caps: true });
    }
    cyl(m('main'), xf([0, 1.75, 0.022], [0, 0, 90 * DEG]), 0.026, 0.026, 2 * X + 0.1, sk, 10);
    cyl(m('main'), xf([0, low, 0.034], [0, 0, 90 * DEG]), 0.032, 0.032, 2 * X + 0.08, sk, 10);
    // the warp: every other thread before and behind the shed (a few broken and knotted in an old one)
    const n = 40;
    for (let i = 0; i < n; i++) { if (worn >= 3 && i % 13 === 6) continue; const x = lerp(-H, H, i / (n - 1)); box(m('warp'), xf([x, (F + 1.75) / 2, i % 2 ? 0.0035 : -0.0035]), [0.0036, 1.75 - F, 0.0036], sk); }
    // the web: bands of pattern across it, down on to its beam and round it
    box(m('cloth'), xf([0, (F + low) / 2 + 0.01, 0]), [2 * H + 0.008, F - low - 0.02, 0.009], sk);
    cyl(m('cloth'), xf([0, low, 0.034], [0, 0, 90 * DEG]), 0.043, 0.043, 2 * H + 0.008, sk, 14);
    for (const y of [0.7, 0.735, 0.86, 0.895]) box(m('band'), xf([0, y, -0.0005]), [2 * H + 0.009, 0.014, 0.0095], sk);
    for (let i = 0; i < 12; i++) box(m('band'), xf([lerp(-H + 0.035, H - 0.035, i / 11), 0.798, -0.001], [0, 0, 45 * DEG]), [0.034, 0.034, 0.0092], sk);
    // the rod, and the loops from it to its threads
    const r = part('rod');
    cyl(r('main'), xf([0, R, -0.03], [0, 0, 90 * DEG]), 0.0125, 0.0125, 2 * X + 0.12, sk, 8);
    for (let i = 0; i < n; i += 2) { const x = lerp(-H, H, i / (n - 1)); cyl(r('warp'), xf([x, R, -0.03], [0, 0, 90 * DEG]), 0.0145, 0.0145, 0.004, sk, 6); box(r('warp'), xf([x, R - 0.004, -0.01]), [0.0022, 0.0022, 0.03], sk); }
  },
  moves: { rod: { about: 'the rod: on the threads, or drawn 10 cm out on its pegs so that a way opens between them', at: [0, LOOM.rod, -0.03], slide: [0, 0, -LOOM.way] } },
});

reg({
  id: 'shuttle',
  label: 'Weaver\'s shuttle',
  about: 'A boat of polished wood with a bobbin of yarn in it, held by its middle: 26 cm from point to point along Y, the bobbin seen from +Z. `Weave` passes it through the `loom`.',
  kind: 'tool',
  ...filed('ancient medieval-machine norse africa americas'),
  channels: { main: { label: 'Wood', color: '#a5713c', kind: 'plastic' }, yarn: { label: 'Yarn', color: '#8f3b34', kind: 'straw' }, metal: { label: 'Tips', color: '#8d959b', kind: 'metal' } },
  grip: 'handle',
  thick: [0.0285, 0.033],
  build({ m, sk, hand }) {
    const Y = 0.03, L = 0.13;
    sweep(m('main'), [-1, -0.8, -0.45, 0, 0.45, 0.8, 1].map((f) => v3(0, Y + f * L, 0)), (f) => { const k = Math.sqrt(Math.max(0, 1 - (2 * f - 1) ** 2)); return [(0.002 + 0.0125 * k) * hand, (0.002 + 0.0145 * k) * hand]; }, sk, { cols: 8, caps: true, up: new Vector3(1, 0, 0) });
    lathe(m('yarn'), [[0, -0.05], [0.006, -0.05], [0.0105, -0.03], [0.011, 0.01], [0.007, 0.042], [0, 0.044]], xf([0, Y, 0.008 * hand]), sk, { cols: 8 });
    for (const s of [-1, 1]) sweep(m('metal'), [v3(0, Y + s * L * 0.95, 0), v3(0, Y + s * (L + 0.006), 0)], (f) => 0.0058 * (1 - 0.7 * f), sk, { cols: 6, caps: true });
  },
});

reg({
  id: 'distaff',
  label: 'Distaff',
  about: 'A distaff: a stick 88 cm long with a cone of combed wool dressed on its top half and a ribbon wound round it, its foot at the origin and its wool up +Y. It is stuck through the belt at the left side and held there by the elbow, the hands free: `Spin` has it so, with the `spindle`.',
  kind: 'tool',
  ...filed('ancient medieval-steam norse mediterranean europe'),
  channels: { main: { label: 'Stick', color: '#7f5a34', kind: 'plastic' }, wool: { label: 'Wool', color: '#e9e2d2', kind: 'fur' }, ribbon: { label: 'Ribbon', color: '#a8322f', kind: 'cloth' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const r = 0.0095 * hand, wool: [number, number][] = [[0.012, 0.44], [0.034, 0.47], [0.05, 0.54], [0.046, 0.64], [0.034, 0.75], [0.018, 0.825], [0.008, 0.84]];
    rod(m('main'), sk, r, -0.02, 0.87, { r1: r * 0.8 });
    ball(m('main'), xf([0, 0.875, 0], [0, 0, 0], [0.013, 0.016, 0.013]), sk, { rows: 5, cols: 8 });
    lathe(m('wool'), wool, FLAT, sk, { cols: 14, warp: (q, a, i) => { const k = 1 + 0.07 * Math.sin(a * 3 + i * 1.7); q.x *= k; q.z *= k; } });
    const rad = (y: number) => { for (let i = 1; i < wool.length; i++) if (y <= wool[i][1]) return lerp(wool[i - 1][0], wool[i][0], (y - wool[i - 1][1]) / (wool[i][1] - wool[i - 1][1])); return 0.01; };
    for (const s of [-1, 1]) sweep(m('ribbon'), Array.from({ length: 22 }, (_, i) => { const f = i / 21, y = lerp(0.48, 0.8, f), a = s * f * TAU * 1.5, q = rad(y) * 1.05 + 0.002; return v3(q * Math.cos(a), y, q * Math.sin(a)); }), (): [number, number] => [0.0055, 0.0018], sk, { cols: 4, caps: true, up: new Vector3(0, 1, 0) });
  },
});

/** The potter's wheel: how high the clay stands on it, how far the wall of the pot is drawn up, how wide the pot is. */
export const POTTERSWHEEL = { top: 0.63, rise: 0.07, r: 0.07, h: 0.105 };
reg({
  id: 'potterswheel',
  label: 'Potter\'s wheel',
  about: 'A kick wheel in a low frame with a pot of wet clay on it, the head of it 63 cm up: the head, the shaft and the heavy wheel for the foot go round together (part `wheel`: once), and the wall of the pot is drawn up out of it (part `wall`, 7 cm). A bowl of water and a sponge at the right. The potter sits at -Z, a knee either side. `ThrowPot`.',
  kind: 'stand',
  ...filed('ancient medieval-modern'),
  channels: { main: { label: 'Frame', color: '#7c5b38', kind: 'plastic' }, wheel: { label: 'Wheel', color: '#5e4a36', kind: 'plastic' }, clay: { label: 'Clay', color: '#a8633f', kind: 'leather' }, water: { label: 'Water', color: '#a7b7b4', kind: 'glass' }, metal: { label: 'Iron', color: '#4b5157', kind: 'metal' } },
  grip: 'item',
  tall: 0.74,
  build({ m, part, sk, worn }) {
    const { top: T, r: R, h: H } = POTTERSWHEEL, F = 0.5;
    // the frame: four legs, open on the potter's side, a tray round the head
    for (const s of [-1, 1]) {
      box(m('main'), xf([s * 0.195, F / 2, 0.2]), [0.045, F, 0.045], sk);
      box(m('main'), xf([s * 0.195, F / 2, -0.06]), [0.045, F, 0.045], sk);
      box(m('main'), xf([s * 0.195, 0.06, 0.07]), [0.035, 0.04, 0.26], sk);
      box(m('main'), xf([s * 0.195, F - 0.02, 0.07]), [0.05, 0.04, 0.32], sk);
    }
    for (const [y, z] of [[F - 0.02, 0.2], [0.06, 0.2]]) box(m('main'), xf([0, y, z]), [0.39, 0.04, 0.045], sk);
    box(m('main'), xf([0, F + 0.01, 0.07]), [0.45, 0.022, 0.36], sk);
    // the shaft's collar, the head and what is on it; the kick wheel under all
    cyl(m('metal'), xf([0, F + 0.026, 0]), 0.034, 0.04, 0.016, sk, 12);
    const w = part('wheel');
    cyl(w('metal'), xf([0, (T + 0.05) / 2, 0]), 0.0135, 0.0135, T - 0.05, sk, 8);
    cyl(w('wheel'), xf([0, T - 0.012, 0]), 0.128, 0.128, 0.024, sk, 28);
    cyl(w('wheel'), xf([0, 0.1, 0]), 0.17, 0.17, 0.06, sk, 24);
    for (let i = 0; i < 6; i++) box(w('metal'), xf([0.135 * Math.cos(i * TAU / 6), 0.129, 0.135 * Math.sin(i * TAU / 6)], [0, -i * TAU / 6, 0]), [0.05, 0.006, 0.02], sk);
    for (const r of [0.09, 0.113]) lathe(w('clay'), [[r - 0.003, T], [r, T + 0.002], [r + 0.003, T]], FLAT, sk, { cols: 28 });
    // the pot: its foot and belly go round, a hair off true so that it is seen to
    const off = (q: Vector3, a: number) => { q.x *= 1 + 0.018 * Math.cos(a); q.z *= 1 + 0.018 * Math.cos(a); };
    lathe(w('clay'), [[0, T], [R * 0.82, T], [R * 0.86, T + 0.012], [R * 1.05, T + 0.045], [R, T + 0.082], [R * 0.86, T + H], [R * 0.8, T + H + 0.002], [R * 0.78, T + H - 0.004], [R * 0.9, T + 0.06], [0, T + 0.02]], FLAT, sk, { cols: 24, warp: off });
    // the wall inside it that is drawn up to a neck and a lip
    lathe(part('wall')('clay'), [[R * 0.72, T + 0.03], [R * 0.8, T + H - 0.028], [R * 0.74, T + H - 0.012], [R * 0.76, T + H], [R * 0.82, T + H + 0.007], [R * 0.76, T + H + 0.009], [R * 0.66, T + H - 0.004], [R * 0.64, T + H - 0.02], [R * 0.64, T + 0.03]], FLAT, sk, { cols: 24 });
    lathe(m('clay'), [[0.05, F + 0.021], [0.074, F + 0.06], [0.078, F + 0.074], [0.072, F + 0.074], [0.066, F + 0.06], [0, F + 0.03]], xf([-0.165, 0, 0.17]), sk, { cols: 16 });
    lathe(m('water'), [[0.069, F + 0.066], [0, F + 0.066]], xf([-0.165, 0, 0.17]), sk, { cols: 14 });
    if (worn >= 1) for (let i = 0; i < 7; i++) ball(m('clay'), xf([0.09 + 0.11 * Math.sin(i * 2), F + 0.022, 0.13 + 0.09 * Math.cos(i * 3)], [0, i, 0], [0.02, 0.005, 0.014]), sk, { rows: 3, cols: 6 });
  },
  moves: {
    wheel: { about: 'the head, the shaft and the kick wheel: once round', at: [0, 0, 0], turn: [0, 360, 0] },
    wall: { about: 'the wall of the pot, drawn up 7 cm between the fingers', at: [0, POTTERSWHEEL.top, 0], slide: [0, POTTERSWHEEL.rise, 0] },
  },
});

reg({
  id: 'solderingiron',
  label: 'Soldering iron',
  about: 'A soldering iron: a cork-ribbed handle in the fist, a guard and a hot copper bit 19 cm out past the thumb, a length of its cord out of the bottom. `Repair`, `Weld`.',
  kind: 'tool',
  ...filed('machine-scifi wasteland'),
  channels: { main: { label: 'Handle', color: '#2f5f8a', kind: 'plastic' }, metal: { label: 'Steel', color: '#a8b0b6', kind: 'metal' }, tip: { label: 'Bit', color: '#c4733a', kind: 'metal' }, cord: { label: 'Cord', color: '#1f2226', kind: 'rubber' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const r = 0.0125 * hand;
    rod(m('main'), sk, r, -0.065, 0.06, { r1: r * 0.86 });
    for (let i = 0; i < 4; i++) rod(m('main'), sk, r * 1.13, -0.045 + i * 0.024, -0.036 + i * 0.024);
    cyl(m('metal'), xf([0, 0.064, 0]), 0.019, 0.019, 0.004, sk, 12);
    rod(m('metal'), sk, 0.0075, 0.064, 0.15);
    for (let i = 0; i < 3; i++) rod(m('metal'), sk, 0.0088, 0.08 + i * 0.012, 0.085 + i * 0.012);
    sweep(m('tip'), [v3(0, 0.15, 0), v3(0, 0.178, 0), v3(0, 0.194, 0.0)], (f): [number, number] => [0.0048 * (1 - 0.4 * f), 0.0048 * (1 - 0.85 * f)], sk, { cols: 6, caps: true, up: new Vector3(1, 0, 0) });
    sweep(m('cord'), [v3(0, -0.062, 0), v3(0, -0.095, 0), v3(0.004, -0.14, -0.014), v3(0.004, -0.2, -0.05)], 0.0036, sk, { cols: 6, caps: true });
  },
});

reg({
  id: 'anglegrinder',
  label: 'Angle grinder',
  about: 'A grinder held round its body: the motor in the fist, the head out past the thumb with a thin cutting disc that stands along the grip, its rim 24 cm out and 9 cm to +Z, half in a guard, and a side handle to -X. `Weld` cuts with it.',
  kind: 'tool',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Body', color: '#1f6b57', kind: 'plastic' }, trim: { label: 'Grip', color: '#23262a', kind: 'rubber' }, metal: { label: 'Head & guard', color: '#9ba3a9', kind: 'metal' }, disc: { label: 'Disc', color: '#3a3d42', kind: 'felt' } },
  grip: 'handle',
  thick: 0.048,
  build({ m, sk, hand, worn }) {
    const r = 0.0235 * hand;
    rod(m('main'), sk, r, -0.1, 0.075, { r1: r * 1.06, segs: 12 });
    for (const y of [-0.09, -0.06, 0.05]) rod(m('trim'), sk, r * 1.05, y, y + 0.014, { segs: 12 });
    box(m('trim'), xf([0, 0.02, -r * 0.98]), [0.02, 0.05, 0.008], sk);
    sweep(m('trim'), [v3(0, -0.098, 0), v3(0, -0.14, 0), v3(0.01, -0.19, -0.02)], 0.0048, sk, { cols: 6, caps: true });
    // the head turns the drive across: the disc stands in the plane of Y and Z on the thumb's side
    sweep(m('metal'), [v3(0, 0.07, 0), v3(0, 0.105, 0.002), v3(0, 0.145, 0.014)], (f) => 0.026 - 0.005 * f, sk, { cols: 10, caps: true });
    const C: [number, number, number] = [0.032, 0.16, 0.03], Rd = worn >= 2 ? 0.054 : 0.062;
    cyl(m('metal'), xf([0.018, C[1], C[2] - 0.004], [0, 0, 90 * DEG]), 0.017, 0.02, 0.03, sk, 10);
    cyl(m('disc'), xf(C, [0, 0, 90 * DEG]), Rd, Rd, 0.0026, sk, 26);
    cyl(m('metal'), xf([C[0] + 0.004, C[1], C[2]], [0, 0, 90 * DEG]), 0.013, 0.013, 0.006, sk, 8);
    cut(m('metal'), sk, [...arc(C[2], C[1], 0.068, 150, 330, 12), ...arc(C[2], C[1], 0.02, 150, 330, 6).reverse()], 0.0022, { m: xf([C[0] - 0.006, 0, 0]).multiply(EDGE) });
    lathe(m('metal'), [[0.0665, -0.007], [0.069, -0.007], [0.069, 0.009], [0.0665, 0.009], [0.0665, -0.007]], xf(C, [0, 0, 90 * DEG]).multiply(xf([0, 0, 0], [0, 0, 0])), sk, { cols: 14, arc: [60 * DEG, 240 * DEG] });
    sweep(m('trim'), [v3(-0.022, 0.125, 0.008), v3(-0.06, 0.13, 0.008), v3(-0.13, 0.135, 0.008)], (f) => (f < 0.3 ? 0.008 : 0.0155), sk, { cols: 9, caps: true });
  },
});

reg({
  id: 'boltcutters',
  label: 'Bolt cutters',
  about: 'Bolt cutters 80 cm long with their handles closed, both in the fist at the near end, the other hand on them a forearm on: short heavy jaws 60 to 70 cm out past the thumb. They open a lock or a fence. `Lever`; a blow with `Attack`.',
  kind: 'tool',
  ...filed('machine-scifi wasteland'),
  channels: { main: { label: 'Handles', color: '#c2352e', kind: 'metal' }, grip: { label: 'Grips', color: '#1d1f22', kind: 'rubber' }, metal: { label: 'Jaws', color: '#6d757b', kind: 'metal' } },
  grip: 'handle',
  thick: [0.0225, 0.04],
  build({ m, sk, hand }) {
    for (const s of [-1, 1]) {
      const z = s * 0.0105 * hand;
      rod(m('grip'), sk, 0.0112 * hand, -0.09, 0.09, { z });
      sweep(m('main'), [v3(0, 0.08, z), v3(0, 0.3, z * 1.25), v3(0, 0.5, z * 1.9), v3(0, 0.545, z * 1.5)], 0.0095, sk, { cols: 8, caps: true });
      // the links, the bolts of the joint, the jaw
      cut(m('metal'), sk, [[s * 0.004, 0.53], [s * 0.034, 0.545], [s * 0.036, 0.6], [s * 0.026, 0.645], [s * 0.016, 0.7], [s * 0.003, 0.705], [s * 0.001, 0.63]], 0.013, { m: EDGE });
      for (const y of [0.558, 0.612]) cyl(m('main'), xf([0, y, s * 0.022], [0, 0, 90 * DEG]), 0.0082, 0.0082, 0.022, sk, 8);
    }
    for (const x of [-1, 1]) box(m('metal'), xf([x * 0.0085, 0.585, 0]), [0.004, 0.078, 0.05], sk);
  },
});

// ---------------------------------------------------------------- the mine

reg({
  id: 'drillsteel',
  label: 'Hand drill',
  about: 'A miner\'s drill for the left hand: a bar of eight-sided steel, its burred head 8 cm over the fist and its star-shaped bit 13.5 cm under it, struck and turned, struck and turned. `Chisel`, with the `drillhammer`.',
  kind: 'tool',
  ...filed('renaissance-machine frontier | wasteland'),
  channels: { main: { label: 'Steel', color: '#5a6168', kind: 'metal' }, edge: { label: 'Bright steel', color: '#a7afb5', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0118 * hand;
    cyl(m('main'), xf([0, -0.024, 0]), r, r, 0.19, sk, 8);
    lathe(m('edge'), [[0, 0.078], [0.012, 0.0775], [0.0165, 0.072], [0.015, 0.066], [r * 0.98, 0.064]], FLAT, sk, { cols: 9, warp: (q, a) => { const k = 1 + 0.08 * Math.sin(a * 4) * (worn + 1) * 0.5; q.x *= k; q.z *= k; } });
    cyl(m('main'), xf([0, -0.124, 0]), r, 0.0155, 0.014, sk, 8);
    for (const a of [0, 90]) box(m('edge'), xf([0, -0.1325, 0], [0, a * DEG, 0]), [0.034, 0.007, 0.006], sk);
  },
  spots: () => ({ head: [0, 0.078, 0], edge: [0, -0.135, 0] }),
});

reg({
  id: 'drillhammer',
  label: 'Drill hammer',
  about: 'The miner\'s hammer for one hand: a short ash haft and a head of two round faces to +Z and -Z, 26 cm up from the fist as the mallet\'s are. `Chisel`, with the `drillsteel`; `Hammer`.',
  kind: 'tool',
  ...filed('renaissance-machine frontier | modern wasteland'),
  channels: { handle: { label: 'Haft', color: '#b08a55', kind: 'plastic' }, head: { label: 'Head', color: '#3f454c', kind: 'metal' }, trim: { label: 'Faces', color: '#a3abb1', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const y = 0.262;
    rod(m('handle'), sk, 0.0138 * hand, -0.075, 0.29, { r1: 0.0125, flat: 1.3 });
    lathe(m('head'), [[0, -0.058], [0.021, -0.058], [0.0265, -0.05], [0.0265, -0.03], [0.022, -0.02], [0.022, 0.02], [0.0265, 0.03], [0.0265, 0.05], [0.021, 0.058], [0, 0.058]], xf([0, y, 0], [90 * DEG, 0, 0]), sk, { cols: 8 });
    for (const s of [-1, 1]) cyl(m('trim'), xf([0, y, s * 0.0584], [90 * DEG, 0, 0]), 0.02, 0.02, 0.0018, sk, 8);
    box(m('trim'), xf([0, 0.2905, 0], [0, 0.2, 0]), [0.004, 0.008, 0.02], sk);
  },
  spots: () => ({ face: [0, 0.262, 0.058] }),
});

/** The gold pan: from the rim in the right fist to its middle, how deep. */
export const GOLDPAN = { r: 0.19, deep: 0.07 };
reg({
  id: 'goldpan',
  label: 'Gold pan',
  about: 'A prospector\'s pan of black iron, 38 cm across, held level by its rim in both fists: the right one has it here, +Y ahead along the rim and +Z up, the middle of it 19 cm to -X. Water (`goldpan_water`), gravel, and a few bright grains in the crook of it. `Pan`.',
  kind: 'tool',
  ...filed('renaissance-machine frontier | modern wasteland'),
  channels: { main: { label: 'Iron', color: '#3d4043', kind: 'metal' }, gravel: { label: 'Gravel', color: '#7d6b55', kind: 'felt' }, water: { label: 'Water', color: '#8fa9a4', kind: 'glass' }, gold: { label: 'Gold', color: '#f0c13a', kind: 'metal' } },
  grip: 'handle',
  thick: 0.011,
  build({ m, sk, worn }) {
    const { r: R, deep: D } = GOLDPAN, at = xf([-R, 0, 0], [90 * DEG, 0, 0]);
    lathe(m('main'), [[0, -D], [0.115, -D], [R - 0.008, -0.004], [R + 0.004, 0.0], [R + 0.004, 0.005], [R - 0.012, 0.003], [0.111, -D + 0.004], [0, -D + 0.004]], at, sk, { cols: 26, warp: (q, a, i) => void (worn >= 2 && i > 1 && i < 6 && (q.y += 0.01 * Math.max(0, Math.cos(a - 2)) ** 8)) });
    // three ridges down one side, which hold the gold back
    for (const f of [0.3, 0.5, 0.7]) { const r = lerp(0.111, R - 0.012, f), y = lerp(-D + 0.004, 0.003, f); sweep(m('main'), arc(0, 0, r, 45, 135, 10).map(([x, z]) => v3(x, y, z).applyMatrix4(at)), 0.004, sk, { cols: 4, caps: true }); }
    lathe(m('water'), [[lerp(0.111, R - 0.012, 0.5), lerp(-D + 0.004, 0.003, 0.5)], [0, -D + 0.038]], at, sk, { cols: 22 });
    ball(m('gravel'), xf([-R - 0.02, -0.03, -D + 0.014], [0, 0, 0.5], [0.09, 0.065, 0.02]), sk, { rows: 5, cols: 12 });
    for (let i = 0; i < 18; i++) { const a = i * 2.4, q = 0.085 * Math.sqrt((i + 0.5) / 18); ball(m('gravel'), xf([-R - 0.02 + q * Math.cos(a), -0.03 + q * 0.8 * Math.sin(a), -D + 0.034 - q * 0.18], [i, i, 0], [0.009, 0.007, 0.006]), sk, { rows: 3, cols: 5 }); }
    for (let i = 0; i < 7; i++) ball(m('gold'), xf([-R + 0.05 * Math.cos(i * 1.3 + 1), 0.078 + 0.018 * Math.sin(i * 2.1), -D + 0.0405], [i, 0, i], [0.0042, 0.0034, 0.0026]), sk, { rows: 3, cols: 5 });
  },
});

reg({
  id: 'dynamite',
  label: 'Stick of dynamite',
  about: 'A paper-wrapped stick of explosive in the fist with a short fuse alight at its top (`dynamite_glow`: hide it for one that is not lit): 20 cm long. `Throw`; put down with `Give`, handed on with `Take`.',
  kind: 'weapon',
  ...filed('steam-machine frontier | wasteland'),
  channels: { main: { label: 'Paper', color: '#b5322a', kind: 'cloth' }, band: { label: 'Label', color: '#e2d3ac', kind: 'cloth' }, fuse: { label: 'Fuse', color: '#4a4038', kind: 'straw' }, glow: { label: 'Spark', color: '#ffc04a', kind: 'glow' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0155 * hand;
    lathe(m('main'), [[0, -0.095], [r * 0.7, -0.094], [r, -0.088], [r, 0.098], [r * 0.7, 0.104], [0, 0.105]], FLAT, sk, { cols: 10 });
    rod(m('band'), sk, r + 0.0006, 0.05, 0.078, { segs: 10 });
    for (const y of [-0.08, 0.09]) rod(m('fuse'), sk, r + 0.0008, y - 0.0015, y + 0.0015, { segs: 10 });
    const end = worn >= 2 ? v3(0.012, 0.135, 0.01) : v3(0.024, 0.165, 0.02), line = [v3(0, 0.1, 0), v3(0, 0.12, 0), v3(0.004, 0.14, 0.004), end];
    sweep(m('fuse'), line, 0.0026, sk, { cols: 5, caps: true });
    ball(m('glow'), xf(end.toArray(), [0, 0, 0], 0.0062), sk, { rows: 4, cols: 6 });
    for (let i = 0; i < 7; i++) { const a = i * 2.4, d = v3(Math.cos(a), 0.7 + 0.4 * Math.sin(i * 3), Math.sin(a)).normalize(); sweep(m('glow'), [end.clone().addScaledVector(d, 0.005), end.clone().addScaledVector(d, 0.018 + 0.006 * (i % 3))], (f) => 0.0014 * (1 - 0.8 * f), sk, { cols: 4, caps: true }); }
  },
});

reg({
  id: 'geohammer',
  label: 'Geologist\'s hammer',
  about: 'A hammer all of one piece of steel with a rubber grip: a square face to +Z and a pick to -Z, 26 cm up from the fist. It breaks rock and looks inside. `Hammer`, `Chisel`; a blow with `Attack`.',
  kind: 'tool',
  ...filed('steam-scifi wasteland'),
  channels: { main: { label: 'Steel', color: '#9aa2a8', kind: 'metal' }, grip: { label: 'Grip', color: '#2a5a8c', kind: 'rubber' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const y = 0.255;
    rod(m('grip'), sk, 0.0135 * hand, -0.08, 0.065, { flat: 1.25 });
    for (let i = 0; i < 5; i++) rod(m('grip'), sk, 0.0146 * hand, -0.066 + i * 0.026, -0.056 + i * 0.026, { flat: 1.25 });
    sweep(m('main'), [v3(0, 0.06, 0), v3(0, 0.16, 0), v3(0, y, 0)], (): [number, number] => [0.0068, 0.0105], sk, { cols: 6, caps: true, up: new Vector3(1, 0, 0) });
    box(m('main'), xf([0, y, 0.004]), [0.023, 0.03, 0.04], sk);
    box(m('main'), xf([0, y, 0.04]), [0.019, 0.02, 0.034], sk);
    box(m('main'), xf([0, y, 0.058]), [0.026, 0.026, 0.014], sk);
    sweep(m('main'), [v3(0, y, -0.012), v3(0, y - 0.002, -0.06), v3(0, y - 0.016, -0.112)], (f): [number, number] => [0.0115 * (1 - 0.86 * f), 0.013 * (1 - 0.8 * f)], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
  },
});

reg({
  id: 'sampletube',
  label: 'Sample tube',
  about: 'A core of rock in a clear tube with a steel cap at each end and a label, held by its lower part: its middle 10 cm out past the thumb, 27 cm long. `Examine` holds it to the light; `Give`, `Take`.',
  kind: 'vessel',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Tube', color: '#cfe0e4', kind: 'glass' }, trim: { label: 'Caps', color: '#8d959b', kind: 'metal' }, core: { label: 'Core', color: '#9a7a5c', kind: 'plastic' }, seam: { label: 'Seams', color: '#4d6a78', kind: 'plastic' }, label: { label: 'Label', color: '#e8e3d2', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.0285,
  build({ m, sk, hand, worn }) {
    const r = 0.0165 * hand, y0 = -0.075, y1 = 0.195;
    for (const [a, b] of [[y0, y0 + 0.02], [y1 - 0.02, y1]]) { rod(m('trim'), sk, r * 1.1, a, b, { segs: 12 }); for (let i = 0; i < 3; i++) rod(m('trim'), sk, r * 1.16, a + 0.003 + i * 0.006, a + 0.0055 + i * 0.006, { segs: 12 }); }
    // the core, broken in three places and banded with seams; the tube over its upper half is what the eye goes through
    const beds: [number, number, 'core' | 'seam'][] = [[y0 + 0.02, 0.03, 'core'], [0.03, 0.042, 'seam'], [0.042, 0.086, 'core'], [0.088, 0.096, 'seam'], [0.096, 0.13, 'core'], [0.132, 0.152, 'seam'], [0.152, y1 - 0.02, 'core']];
    for (const [a, b, c] of beds) if (worn < 3 || b < 0.16) rod(m(c), sk, r * (c === 'seam' ? 0.9 : 0.88), a, b, { segs: 10 });
    for (const y of [0.028, 0.109]) lathe(m('main'), [[r, y], [r * 1.02, y + 0.002], [r, y + 0.004]], FLAT, sk, { cols: 12 });
    for (const a of [0.6, 2.2, 3.9, 5.4]) box(m('main'), xf([r * 0.98 * Math.cos(a), 0.06, r * 0.98 * Math.sin(a)], [0, -a, 0]), [0.0016, 0.22, 0.003], sk);
    box(m('label'), xf([0, 0.064, r * 0.97]), [0.018, 0.04, 0.003], sk);
    for (let i = 0; i < 3; i++) box(m('seam'), xf([0, 0.052 + i * 0.01, r * 0.97 + 0.0017]), [0.012, 0.0028, 0.0006], sk);
  },
});

reg({
  id: 'mininglaser',
  label: 'Mining laser',
  about: 'A heavy cutting laser for rock, held as a long gun is: a body in warning stripes with a cooling jacket of rings before it, a big lens where the `rifle` has its muzzle, a brace for the shoulder and a cable from its heel. `AimRifle`, `FireRifle`, `AimKneel`.',
  kind: 'tool',
  ...filed('scifi wasteland'),
  channels: { main: { label: 'Body', color: '#d39a22', kind: 'metal' }, frame: { label: 'Frame', color: '#2c3036', kind: 'plastic' }, trim: { label: 'Jacket', color: '#8f989e', kind: 'metal' }, glow: { label: 'Lens', color: '#ff5a36', kind: 'glow' }, warn: { label: 'Stripes', color: '#1b1d20', kind: 'plastic' } },
  grip: 'handle',
  thick: [0.03, 0.043],
  build({ m, sk, hand, worn }) {
    const [, Y, Z] = RIFLE.muzzle;
    box(m('frame'), xf([0, -0.012, -0.004], [-18 * DEG, 0, 0]), [0.03 * hand, 0.1, 0.04], sk);
    guard(m('frame'), sk);
    // the brace and its plate, the cable out of the heel
    box(m('frame'), xf([0, 0.052, -0.2]), [0.03, 0.03, 0.26], sk);
    box(m('frame'), xf([0, 0.02, -0.335]), [0.045, 0.13, 0.024], sk);
    sweep(m('frame'), [v3(0, 0.055, -0.09), v3(0.03, 0.02, -0.16), v3(0.036, -0.06, -0.2), v3(0.03, -0.2, -0.19)], 0.011, sk, { cols: 7, caps: true });
    // the body, a block with sloped ends, stripes across its nose
    cut(m('main'), sk, [[-0.1, 0.036], [-0.1, 0.104], [-0.06, 0.13], [0.2, 0.13], [0.25, 0.108], [0.25, 0.04], [0.2, 0.022], [0.12, 0.034]], 0.084, { m: EDGE });
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) if (worn < 3 || i !== 2) box(m('warn'), xf([s * 0.0425, 0.078, 0.13 + i * 0.03], [35 * DEG, 0, 0]), [0.0016, 0.075, 0.0125], sk);
    box(m('glow'), xf([0, 0.1312, 0.05]), [0.03, 0.003, 0.09], sk);
    box(m('frame'), xf([0, 0.034, RIFLE.fore[2]]), [0.052, 0.034, 0.14], sk);
    // the jacket: rings round the tube, three rails that hold the lens
    cyl(m('frame'), xf([0, Y, 0.46], [90 * DEG, 0, 0]), 0.026, 0.026, 0.44, sk, 12);
    for (let i = 0; i < 9; i++) cyl(m('trim'), xf([0, Y, 0.29 + i * 0.038], [90 * DEG, 0, 0]), 0.038, 0.038, 0.012, sk, 14);
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + Math.PI / 2; box(m('main'), xf([0.041 * Math.cos(a), Y + 0.041 * Math.sin(a), 0.47], [0, 0, a]), [0.008, 0.014, 0.42], sk); }
    lathe(m('trim'), [[0.032, 0.655], [0.05, 0.68], [0.052, Z - 0.004], [0.046, Z], [0.041, Z - 0.012]], xf([0, Y, 0], [90 * DEG, 0, 0]), sk, { cols: 14 });
    ball(m('glow'), xf([0, Y, Z - 0.016], [0, 0, 0], [0.041, 0.041, 0.012]), sk, { rows: 6, cols: 12 });
  },
  spots: () => ({ muzzle: RIFLE.muzzle, fore: RIFLE.fore }),
});

// ---------------------------------------------------------------- the road and the water

reg({
  id: 'saddlebag',
  label: 'Saddlebags',
  about: 'A pair of leather saddlebags joined by a broad yoke, taken off the horse and hung over the fist by the yoke: a bag to each side of it, their feet 47 cm from the fist to +Z. `CarryHung`.',
  kind: 'load',
  ...filed('ancient medieval-steam frontier steppe mideast | wasteland'),
  channels: { main: { label: 'Leather', color: '#7c4b2a', kind: 'leather' }, trim: { label: 'Straps', color: '#4a2c1a', kind: 'leather' }, metal: { label: 'Buckles', color: '#b59a4e', kind: 'metal' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand, worn }) {
    const F = 0.47, at = hung(F), H = 0.25, W = 0.27, T = 0.075;
    // the yoke over the fist
    sweep(m('main'), [[-0.052, 0.2], [-0.05, F - 0.09], [-0.03, F - 0.015], [0, F + 0.006], [0.03, F - 0.015], [0.05, F - 0.09], [0.052, 0.2]].map(([x, y]) => v3(x, y, 0).applyMatrix4(at)), (f): [number, number] => [(0.05 + 0.05 * (2 * f - 1) ** 2) * (Math.abs(2 * f - 1) < 0.4 ? hand : 1), 0.0045], sk, { cols: 4, caps: true, up: new Vector3(0, 1, 0) });
    for (const s of [-1, 1]) {
      const o = xf([s * 0.058, 0, 0], [0, 0, s * 0.03]).premultiply(at);
      // a bag: full at its foot, rounded at its corners, a flap over the outer face held by two straps
      cut(m('main'), sk, [[-W / 2, 0.03], [-W / 2 + 0.03, 0], [W / 2 - 0.03, 0], [W / 2, 0.03], [W / 2 - 0.006, H - 0.02], [W / 2 - 0.024, H], [-W / 2 + 0.024, H], [-W / 2 + 0.006, H - 0.02]], T, { m: xf([s * T / 2, 0, 0], [0, 90 * DEG, 0]).premultiply(o) });
      cut(m('main'), sk, [[-W / 2 - 0.004, H + 0.004], [W / 2 + 0.004, H + 0.004], [W / 2 + 0.002, H * 0.5], [0, H * 0.36], [-W / 2 - 0.002, H * 0.5]], 0.006, { m: xf([s * (T + 0.003), 0, 0], [0, 90 * DEG, 0]).premultiply(o) });
      box(m('main'), xf([s * T / 2, H + 0.002, 0]).premultiply(o), [T + 0.008, 0.007, W], sk);
      for (const z of [-0.07, 0.07]) {
        if (worn >= 2 && s > 0 && z > 0) continue;
        box(m('trim'), xf([s * (T + 0.0075), H * 0.5, z]).premultiply(o), [0.004, H * 0.74, 0.02], sk);
        box(m('metal'), xf([s * (T + 0.0105), H * 0.36, z]).premultiply(o), [0.004, 0.022, 0.028], sk);
      }
      ball(m('main'), xf([s * T * 0.98, 0.06, 0], [0, 0, 0], [0.018, 0.05, W * 0.4]).premultiply(o), sk, { rows: 5, cols: 10 });
    }
  },
  spots: () => ({ foot: [0, 0, 0.47], up: [0, 0, -1] }),
});

reg({
  id: 'ridingcrop',
  label: 'Riding crop',
  about: 'A short stiff whip for a rider: a leather grip in the fist, a loop for the wrist and 52 cm of plaited shaft past the thumb to a flat keeper. `Slash`; under the arm of an officer it is only for show.',
  kind: 'tool',
  ...filed('renaissance-modern'),
  channels: { main: { label: 'Shaft', color: '#2a211c', kind: 'leather' }, grip: { label: 'Grip', color: '#5a3420', kind: 'leather' }, metal: { label: 'Collar', color: '#c2c8cc', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const r = 0.0098 * hand;
    rod(m('grip'), sk, r, -0.08, 0.062);
    for (let i = 0; i < 6; i++) box(m('grip'), xf([0, -0.065 + i * 0.022, 0], [0, i * 0.7, 0.35]), [r * 2.12, 0.004, r * 2.12], sk);
    for (const y of [-0.084, 0.066]) rod(m('metal'), sk, r * 1.12, y - 0.005, y + 0.005);
    sweep(m('grip'), [v3(0, -0.085, 0), v3(0.012, -0.12, 0.018), v3(0.004, -0.16, 0.03), v3(-0.012, -0.13, 0.012), v3(-0.002, -0.088, 0)], (): [number, number] => [0.0042, 0.0016], sk, { cols: 4, caps: true });
    sweep(m('main'), [v3(0, 0.066, 0), v3(0, 0.25, 0.002), v3(0, 0.42, 0.008), v3(0, 0.52, 0.014)], (f) => 0.0062 - 0.0028 * f, sk, { cols: 6, caps: true });
    sweep(m('main'), [v3(0, 0.515, 0.014), v3(0, 0.545, 0.017), v3(0, 0.585, 0.02)], (f): [number, number] => [0.008 + 0.006 * f, 0.0024], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
  },
});

/** The punt pole: how far it goes below the fist to its shoe, and above it. */
export const PUNTPOLE = { foot: -2.2, top: 2.1 };
reg({
  id: 'puntpole',
  label: 'Punt pole',
  about: 'A pole of 4.3 m to push a flat boat along with, held at its middle: 2.2 m of it below the fist (-Y) to an iron shoe with two prongs, the wet end darker. `Pole`.',
  kind: 'tool',
  ...filed('ancient medieval-modern eastasia'),
  channels: { main: { label: 'Pole', color: '#b99258', kind: 'plastic' }, wet: { label: 'Wet end', color: '#7a5c38', kind: 'plastic' }, metal: { label: 'Shoe', color: '#4b5157', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const r = 0.0155 * hand, { foot: F, top: T } = PUNTPOLE, Q = -1.25;
    sweep(m('main'), [v3(0, Q, 0.004), v3(0, -0.4, 0), v3(0, 0.5, -0.003), v3(0, T, 0.003)], (f) => r * (1.12 - 0.3 * f), sk, { cols: 8, caps: true });
    sweep(m('wet'), [v3(0, F + 0.06, 0), v3(0, Q - 0.4, 0.002), v3(0, Q, 0.004)], (f) => r * (1.18 - 0.05 * f), sk, { cols: 8, caps: true });
    cyl(m('metal'), xf([0, F + 0.07, 0]), r * 1.3, r * 1.36, 0.14, sk, 8);
    for (const s of [-1, 1]) sweep(m('metal'), [v3(s * 0.008, F + 0.01, 0), v3(s * 0.034, F - 0.03, 0), v3(s * 0.038, F - 0.09, 0)], (f) => 0.009 * (1 - 0.5 * f), sk, { cols: 5, caps: true });
  },
});

/** The tiller: how high its end is where the hand has it, how far ahead of the rudder, how far it goes over either way (degrees). */
export const TILLER = { tall: 0.86, long: 1.05, over: 24 };
reg({
  id: 'tiller',
  label: 'Tiller',
  about: 'The head of a boat\'s rudder with its tiller, on a piece of the stern: the bar comes ahead (+Z) 1.05 m from the rudder post to a turned end 86 cm over the boards, where the hand is (part `bar`: 24 degrees over to the left, and with a negative amount to the right). The post stands at the origin. `Steer`.',
  kind: 'stand',
  ...filed('medieval-modern norse sail'),
  channels: { main: { label: 'Tiller', color: '#a5713c', kind: 'plastic' }, wood: { label: 'Stern & rudder', color: '#6b4a2c', kind: 'plastic' }, metal: { label: 'Iron', color: '#4b5157', kind: 'metal' }, rope: { label: 'Grip', color: '#c9b385', kind: 'straw' } },
  grip: 'item',
  tall: TILLER.tall,
  build({ m, part, sk, tall, hand }) {
    const H = tall, k = tall / TILLER.tall, L = TILLER.long * k, P = H - 0.12 * k;
    // the top of the stern: a curved plank wall the post stands behind
    for (let i = 0; i < 3; i++) sweep(m('wood'), Array.from({ length: 9 }, (_, j) => { const x = (j / 8 - 0.5) * 0.9; return v3(x, 0.08 + i * 0.17, 0.1 + 0.55 * x * x); }), (): [number, number] => [0.078, 0.014], sk, { cols: 4, caps: true, up: new Vector3(0, 1, 0) });
    sweep(m('wood'), Array.from({ length: 9 }, (_, j) => { const x = (j / 8 - 0.5) * 0.98; return v3(x, 0.545, 0.1 + 0.55 * x * x); }), (): [number, number] => [0.034, 0.02], sk, { cols: 4, caps: true, up: v3(0, 0, 1) });
    for (const y of [0.18, 0.44]) box(m('metal'), xf([0, y, 0.05]), [0.09, 0.03, 0.09], sk);
    const b = part('bar');
    // the rudder's head turns with the bar
    box(b('wood'), xf([0, (P + 0.04) / 2, 0]), [0.06, P + 0.04, 0.075], sk);
    cut(b('wood'), sk, [[-0.05, 0], [-0.3, 0], [-0.34, 0.2], [-0.2, 0.5], [-0.05, 0.56]], 0.036, { m: EDGE });
    box(b('metal'), xf([0, P, 0.012]), [0.075, 0.05, 0.11], sk);
    sweep(b('main'), [v3(0, P, -0.04), v3(0, P + 0.01, 0.2 * k), v3(0, P + 0.06 * k, 0.55 * k), v3(0, H - 0.012, 0.85 * k), v3(0, H, L - 0.09), v3(0, H, L + 0.04)], (f): [number, number] => [lerp(0.024, 0.0135 * hand, f), lerp(0.03, 0.0135 * hand, f)], sk, { cols: 8, caps: true, up: new Vector3(1, 0, 0) });
    ball(b('main'), xf([0, H, L + 0.05], [0, 0, 0], [0.021 * hand, 0.021 * hand, 0.024]), sk, { rows: 6, cols: 10 });
    for (let i = 0; i < 9; i++) lathe(b('rope'), [[0.0135 * hand, -0.0055], [0.0172 * hand, 0], [0.0135 * hand, 0.0055]], xf([0, H, L - 0.075 + i * 0.0115], [90 * DEG, 0, 0]), sk, { cols: 8 });
  },
  moves: { bar: { about: 'the tiller and the rudder with it: amidships, 24 degrees over to the left at 1 and as far to the right at -1', at: [0, 0, 0], turn: [0, TILLER.over, 0] } },
});

reg({
  id: 'sextant',
  label: 'Sextant',
  about: 'A brass sextant held by the handle at its back: a frame of a sixth of a circle with its arm and scale, two mirrors and dark glasses, and a small telescope along Y whose eyepiece is 16 cm out past the thumb as the spyglass\'s is. `Spyglass` takes the sun with it.',
  kind: 'device',
  ...filed('sail-machine'),
  channels: { main: { label: 'Brass', color: '#b8934a', kind: 'metal' }, grip: { label: 'Handle', color: '#4a2c1c', kind: 'plastic' }, glass: { label: 'Glasses', color: '#5a7a4a', kind: 'glass' }, mirror: { label: 'Mirrors', color: '#c8d4da', kind: 'metal' }, dark: { label: 'Scale', color: '#24282c', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    rod(m('grip'), sk, 0.0125 * hand, -0.06, 0.055, { flat: 1.2 });
    // the frame, beside the fist on the thumb's outer side: its plane is that of Y and Z, the arc away down (+Z)
    const X = -0.045, at = xf([X, 0, 0]).multiply(EDGE), apex: [number, number] = [-0.055, -0.02], R = 0.185, a0 = 60, a1 = 120;
    for (const y of [-0.05, 0.045]) cyl(m('main'), xf([X / 2, y, 0], [0, 0, 90 * DEG]), 0.006, 0.006, -X, sk, 7);
    const p = (r: number, a: number): [number, number] => [apex[0] + r * Math.sin(a * DEG), apex[1] + r * Math.cos(a * DEG)];
    const limb = (r0: number, r1: number) => [...Array.from({ length: 13 }, (_, i) => p(r1, lerp(a0, a1, i / 12))), ...Array.from({ length: 13 }, (_, i) => p(r0, lerp(a1, a0, i / 12)))];
    cut(m('main'), sk, limb(R - 0.02, R), 0.007, { m: at });
    cut(m('dark'), sk, limb(R - 0.009, R - 0.003), 0.008, { m: at });
    const bar = (a: [number, number], b: [number, number], w: number, x = X) => sweep(m('main'), [v3(x, a[1], a[0]), v3(x, b[1], b[0])], (): [number, number] => [w, 0.0032], sk, { cols: 4, caps: true, up: new Vector3(0, a[0] === b[0] ? 0 : 1, a[0] === b[0] ? 1 : 0).cross(new Vector3(1, 0, 0)).normalize() });
    bar(apex, p(R - 0.01, a0 + 2), 0.006); bar(apex, p(R - 0.01, a1 - 2), 0.006); bar(p(R * 0.55, a0 + 3), p(R * 0.55, a1 - 3), 0.0045);
    // the arm that is moved along the scale, a mirror on its pivot, the other on the frame
    bar(apex, p(R + 0.012, 97), 0.008, X - 0.0085);
    box(m('main'), xf([X - 0.01, p(R, 97)[1], p(R, 97)[0]], [7 * DEG, 0, 0]), [0.012, 0.03, 0.022], sk);
    box(m('mirror'), xf([X - 0.022, apex[1], apex[0]], [40 * DEG, 0, 0]), [0.028, 0.03, 0.005], sk);
    box(m('mirror'), xf([X - 0.022, -0.075, 0.01], [-20 * DEG, 0, 0]), [0.028, 0.024, 0.005], sk);
    for (let i = 0; i < 3; i++) if (worn < 2 || i) cyl(m('glass'), xf([X - 0.022, -0.052 + i * 0.012, -0.022 + i * 0.004], [20 * DEG, 0, 0]), 0.012, 0.012, 0.002, sk, 10);
    // the telescope, from its eyepiece to the half-silvered mirror
    const t = xf([X - 0.022, 0, 0.012]);
    lathe(m('main'), [[0.007, 0.16], [0.0125, 0.159], [0.0125, 0.138], [0.009, 0.134], [0.009, 0.06], [0.0135, 0.052], [0.0135, 0.02], [0.011, 0.018]], t, sk, { cols: 12 });
    lathe(m('mirror'), [[0.0115, 0.022], [0, 0.021]], t, sk, { cols: 10 });
    box(m('main'), xf([X - 0.009, 0.075, 0.012]), [0.022, 0.012, 0.01], sk);
  },
});

reg({
  id: 'hourglass',
  label: 'Hourglass',
  about: 'An hourglass between two turned plates on three pillars, standing on the open hand: 16 cm tall, the sand (`hourglass_sand`) half run through. `Give`, `Take`, `HoldItem`.',
  kind: 'device',
  ...filed('medieval-steam europe mideast sail | fantasy'),
  channels: { main: { label: 'Frame', color: '#6b4426', kind: 'plastic' }, glass: { label: 'Glass', color: '#d5e4e6', kind: 'glass' }, sand: { label: 'Sand', color: '#dcb878', kind: 'felt' }, trim: { label: 'Collar', color: '#b8934a', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const at = onPalm().multiply(xf([0, 0.002, -0.02], [90 * DEG, 0, 0])), H = 0.16, M = H / 2;
    for (const y of [0, H - 0.014]) lathe(m('main'), [[0, y], [0.04, y], [0.044, y + 0.004], [0.044, y + 0.01], [0.04, y + 0.014], [0, y + 0.014]], at, sk, { cols: 18 });
    for (let i = 0; i < 3; i++) { const a = i * TAU / 3 + 0.5, o = xf([0.036 * Math.cos(a), 0, 0.036 * Math.sin(a)]).premultiply(at); lathe(m('main'), [[0.004, 0.012], [0.0036, 0.03], [0.0055, 0.045], [0.0034, 0.06], [0.0052, M], [0.0034, H - 0.06], [0.0055, H - 0.045], [0.0036, H - 0.03], [0.004, H - 0.012]], o, sk, { cols: 7 }); }
    // the two bulbs: the glass is drawn as its shoulders and its waist, the sand as what is in it
    const bulb: [number, number][] = [[0.02, 0.014], [0.027, 0.024], [0.028, 0.038], [0.02, 0.058], [0.0055, M - 0.006], [0.0042, M], [0.0055, M + 0.006], [0.02, H - 0.058], [0.028, H - 0.038], [0.027, H - 0.024], [0.02, H - 0.014]];
    const run = worn >= 2 ? 0.8 : 0.5;
    lathe(m('sand'), [[0, 0.0145], [0.019, 0.0145], [0.0262, 0.024], [0.027, 0.03], [0.012, 0.034 + 0.014 * run], [0, 0.04 + 0.018 * run]], at, sk, { cols: 12 });
    lathe(m('sand'), [[0, M + 0.004], [0.0045, M + 0.006], [0.0185, H - 0.058], [0.021, H - 0.055], [0, H - 0.06]], at, sk, { cols: 12 });
    cyl(m('sand'), xf([0, M - 0.018, 0]).premultiply(at), 0.0011, 0.0011, 0.04, sk, 4);
    lathe(m('glass'), bulb, at, sk, { cols: 14, arc: [20 * DEG, 100 * DEG] }); lathe(m('glass'), bulb, at, sk, { cols: 14, arc: [200 * DEG, 280 * DEG] });
    lathe(m('trim'), [[0.0048, M - 0.005], [0.0085, M - 0.004], [0.0085, M + 0.004], [0.0048, M + 0.005]], at, sk, { cols: 10 });
  },
});

reg({
  id: 'tentpole',
  label: 'Tent poles',
  about: 'Three ash poles 1.8 m long strapped together with brass spigots at their ends, carried on a shoulder as the `timber` is: the fist round them in front of the collarbone. `CarryShoulder`.',
  kind: 'load',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Poles', color: '#b89058', kind: 'plastic' }, metal: { label: 'Spigots', color: '#b59a4e', kind: 'metal' }, strap: { label: 'Straps', color: '#5a3a24', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, body: k, worn }) {
    const { D, G, crest } = sackLines(k), r = 0.0135 * hand, LEN = 1.8, BACK = 0.98;
    const y = D(crest[0], crest[1] + r * 1.9 + 0.004, crest[2]).normalize(), x = y.clone().cross(new Vector3(0, 1, 0).transformDirection(G)).normalize(), z = x.clone().cross(y);
    const at = new Matrix4().makeBasis(x, y, z), mid = BACK - LEN / 2;
    for (const [i, [px, pz]] of ([[-r, -r * 0.58], [r, -r * 0.58], [0, r * 1.15]] as const).entries()) {
      const s = i === 2 && worn >= 2 ? 0.12 : 0.02 * i;
      cyl(m('main'), at.clone().multiply(xf([px, mid + s, pz])), r * 0.98, r * 0.98, LEN, sk, 9);
      cyl(m('metal'), at.clone().multiply(xf([px, mid + s + LEN / 2 + 0.03, pz])), 0.005, 0.005, 0.07, sk, 6);
      for (const e of [-1, 1]) cyl(m('metal'), at.clone().multiply(xf([px, mid + s + e * (LEN / 2 - 0.025), pz])), r * 1.07, r * 1.07, 0.045, sk, 9);
    }
    for (const q of [-0.42, 0.42]) lathe(m('strap'), [[r * 2.02, -0.012], [r * 2.24, -0.012], [r * 2.24, 0.012], [r * 2.02, 0.012]], at.clone().multiply(xf([0, mid + q, 0])), sk, { cols: 9 });
  },
});

reg({
  id: 'tentpeg',
  label: 'Tent peg',
  about: 'A wooden tent peg with a notch for its rope, held upright round its middle to be driven: its struck head 8 cm over the fist and its point 13.5 cm under it, the notch to +Z. `Chisel` with a `mallet` drives it.',
  kind: 'tool',
  ...filed('prehistoric ancient medieval-modern wasteland'),
  channels: { main: { label: 'Wood', color: '#a37d4b', kind: 'plastic' }, cut: { label: 'Fresh wood', color: '#d8b983', kind: 'plastic' }, rope: { label: 'Rope', color: '#cbb78c', kind: 'straw' } },
  grip: 'handle',
  thick: [0.026, 0.0325],
  build({ m, sk, hand }) {
    const w = 0.0165 * hand, t = 0.026 * hand;
    cut(m('main'), sk, [[-w, 0.074], [w, 0.074], [w, 0.066], [w * 0.4, 0.052], [w, 0.04], [w * 0.95, -0.07], [0.002, -0.135], [-0.002, -0.135], [-w * 0.95, -0.07]], t, { m: EDGE });
    box(m('cut'), xf([0, 0.076, 0]), [t * 0.94, 0.004, 2 * w * 0.94], sk);
    cut(m('cut'), sk, [[w * 0.42, 0.053], [w * 0.98, 0.065], [w * 1.005, 0.066], [w * 0.46, 0.052], [w * 1.005, 0.0395], [w * 0.98, 0.0405]], t * 1.01, { m: EDGE });
    // the turn of guy rope left on it, in the notch
    for (const y of [0.0555, 0.0495]) sweep(m('rope'), ring(y, 1, 12).map((p) => v3(p.x * (t / 2 + 0.003), y + 0.0015 * p.z, p.z * (w * 0.78) - w * 0.2)), 0.0034, sk, { cols: 5, closed: true });
  },
  spots: () => ({ head: [0, 0.078, 0], edge: [0, -0.135, 0] }),
});

reg({
  id: 'iceaxe',
  label: 'Ice axe',
  about: 'A climber\'s ice axe, held near the spike at its foot: a steel shaft and a head 56 cm out past the thumb with a toothed pick drooping to +Z and an adze to -Z, a loop of webbing for the wrist. `Mine` cuts ice with it; `Attack`.',
  kind: 'tool',
  ...filed('steam-scifi wasteland'),
  channels: { main: { label: 'Head', color: '#9aa2a8', kind: 'metal' }, shaft: { label: 'Shaft', color: '#2f6fa8', kind: 'metal' }, grip: { label: 'Grip', color: '#24272b', kind: 'rubber' }, strap: { label: 'Webbing', color: '#d3542e', kind: 'cloth' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0115 * hand, Y = 0.56;
    rod(m('shaft'), sk, r, -0.09, Y, { flat: 1.35 });
    rod(m('grip'), sk, r * 1.12, -0.06, 0.16, { flat: 1.35 });
    cyl(m('main'), xf([0, -0.115, 0]), r * 0.95, 0.0008, 0.06, sk, 6);
    box(m('main'), xf([0, Y, 0]), [0.026, 0.045, 0.04], sk);
    // the pick, toothed under its end, and the adze across
    const teeth: [number, number][] = worn >= 3 ? [[0.12, Y - 0.028]] : [[0.17, Y - 0.05], [0.158, Y - 0.036], [0.15, Y - 0.042], [0.138, Y - 0.029], [0.13, Y - 0.034], [0.118, Y - 0.023]];
    cut(m('main'), sk, [[0.01, Y + 0.02], [0.08, Y + 0.012], [0.15, Y - 0.014], [0.2, Y - 0.056], ...teeth, [0.06, Y - 0.012], [0.01, Y - 0.018]], 0.0072, { m: EDGE });
    sweep(m('main'), [v3(0, Y + 0.004, -0.016), v3(0, Y + 0.004, -0.05), v3(0, Y - 0.01, -0.098)], (f): [number, number] => [0.012 + 0.018 * f, 0.0042 - 0.002 * f], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
    sweep(m('strap'), [v3(0, Y - 0.03, 0.016), v3(0.03, 0.42, 0.034), v3(0.035, 0.28, 0.04), v3(0.02, 0.17, 0.034), v3(-0.006, 0.17, 0.034), v3(-0.012, 0.3, 0.032), v3(0, Y - 0.03, 0.016)], (): [number, number] => [0.0075, 0.0014], sk, { up: v3(0, 0, 1), cols: 4 });
  },
});

reg({
  id: 'passport',
  label: 'Passport',
  about: 'A small stiff-covered booklet with a gilt device on its front and a slip looking out of its pages, on the open hand: 9 by 12.5 cm. `ShowPapers`, `Give`, `Take`.',
  kind: 'writing',
  ...filed('machine-scifi wasteland'),
  channels: { main: { label: 'Cover', color: '#5a2030', kind: 'leather' }, pages: { label: 'Pages', color: '#ece5d2', kind: 'plastic' }, trim: { label: 'Gilding', color: '#d3ac4c', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const W = 0.09, L = 0.125, cy = 0.012;
    box(m('pages'), slip(0.001, cy, 0.0036), [W - 0.004, L - 0.004, 0.0044], sk);
    for (const z of [0.0008, 0.0066]) box(m('main'), slip(0, cy, z), [W, L, 0.0014], sk);
    box(m('main'), slip(-W / 2, cy, 0.0037), [0.0022, L, 0.0072], sk);
    if (worn < 3) box(m('pages'), slip(0.012, cy + 0.012, 0.0036), [W * 0.55, L, 0.0008], sk);
    // the device: a ring with a star of eight rays, a line of letters over it and two under
    const z = 0.0077, o = slip(0, cy + 0.004, z);
    sweep(m('trim'), circle(0, 0, 0.0195, 20).map(([x, y]) => v3(x, y, 0).applyMatrix4(o)), 0.0011, sk, { closed: true, cols: 4 });
    for (let i = 0; i < 4; i++) box(m('trim'), o.clone().multiply(xf([0, 0, 0], [0, 0, i * 45 * DEG])), [i % 2 ? 0.018 : 0.03, 0.0028, 0.0007], sk);
    for (const [y, w, h] of [[0.043, 0.052, 0.005], [-0.034, 0.044, 0.0038], [-0.043, 0.026, 0.0026]]) box(m('trim'), slip(0, cy + y, z), [w, h, 0.0007], sk);
  },
});
