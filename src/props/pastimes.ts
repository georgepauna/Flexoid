import { Matrix4, Vector3 } from 'three';
import { Skin } from '../core/bones';
import { Sink, sweep } from '../core/builder';
import { DEG, lerp, smoothstep, TAU } from '../core/math';
import { ball, box, cyl, lathe, sheet, xf } from '../core/prims';
import { along, arc, circle, cut, EDGE, FLAT, onPalm, reg, rod } from './base';
import { PISTOL, RIFLE } from './arms';
import { guard } from './ranged';
import { filed } from '../parts/worlds';

// The rest of the armoury, and what the days off are for: a shield one lives behind, a cane with a secret, guns for a
// whale and for a rhinoceros that has to be moved; a kite, a hoop, the pipes.

const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);
const round = (r: number) => xf([0, 0, 0], [0, 0, 0], [r, r, r]);
/** A thing that hangs from the fist by what is over its top: built standing on its foot, `drop` under the fist. */
const under = (drop: number) => xf([0, 0, drop], [-90 * DEG, 0, 0]);
/** Along the barrel of a gun: a lathe's own axis laid along +Z at height `y`. */
const bore = (y: number, z = 0) => xf([0, y, z], [90 * DEG, 0, 0]);
/** A line of points in a frame. */
const inM = (M: Matrix4, pts: [number, number, number][]) => pts.map((p) => v3(...p).applyMatrix4(M));

// ------------------------------------------------------------------------------------------------ arms

/** The hinge of a pavise's stay: to the left and up from the grip. */
const STAY = [0.1, 0.15];

reg({
  id: 'pavise',
  label: 'Pavise',
  about: 'A shield to stand behind while a crossbow is wound: painted boards 1.12 m high and 56 cm across with a ridge down the middle, a grip behind it for the fist and a stay that swings out (part `stay`) to stand it on the ground with. `PlantShield`, `AimBehind`, `TakeUpShield`; `ShieldGuard`, `ShieldBlock`.',
  kind: 'weapon',
  ...filed('medieval renaissance europe'),
  channels: { main: { label: 'Face', color: '#2f5a8a', kind: 'leather' }, second: { label: 'Ridge & border', color: '#d9c08a', kind: 'plastic' }, wood: { label: 'Boards behind', color: '#9a7646', kind: 'plastic' }, strap: { label: 'Straps', color: '#4a2f22', kind: 'leather' }, metal: { label: 'Rivets', color: '#8d9499', kind: 'metal' } },
  grip: 'handle',
  thick: 0.027,
  build({ m, part, sk, hand, worn }) {
    const Y1 = 0.5, Y0 = -0.62, W = 0.28, Z = 0.075 * hand, at = (x: number, y: number, o: number) => v3(x, y, Z + 0.055 * Math.exp(-((x / 0.055) ** 2)) - 0.42 * x * x + o), top = (x: number) => Y1 - 0.12 * Math.max(0, Math.abs(x) / W - 0.45) ** 2;
    // the board, before and behind; the ridge with a keel at the top; a border
    const face = (sink: ReturnType<typeof m>, x0: number, x1: number, y0: number, y1: (x: number) => number, o: number, back = false) => sheet(sink, 14, Math.max(4, Math.round((x1 - x0) * 60)), (u, v, q) => { const x = lerp(back ? x1 : x0, back ? x0 : x1, u); q.copy(at(x, lerp(y0, y1(x), v), o)); }, () => sk, v3(0, 0, back ? -1 : 1));
    face(m('main'), -W, W, Y0, top, 0.006); face(m('wood'), -W, W, Y0, top, -0.006, true); face(m('second'), -0.034, 0.034, Y0 + 0.01, (x) => top(x) - 0.01, 0.0085);
    const rim = [...Array.from({ length: 13 }, (_, i) => { const x = lerp(-W, W, i / 12); return at(x, top(x), 0); }), at(W, 0.1, 0), at(W, -0.3, 0), ...Array.from({ length: 13 }, (_, i) => { const x = lerp(W, -W, i / 12); return at(x, Y0, 0); }), at(-W, -0.3, 0), at(-W, 0.1, 0)]; sweep(m('second'), rim, (): [number, number] => [0.0095, 0.0115], sk, { cols: 6, closed: true });
    // a painted charge that is nobody's: three bands slanting, both ways from the ridge
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) if (!(worn >= 2 && i === 1 && s > 0)) sheet(m('second'), 6, 6, (u, v, q) => { const x = s * lerp(0.045, W - 0.03, s > 0 ? u : 1 - u), y = 0.2 - i * 0.2 + (Math.abs(x) - 0.05) * 0.55; q.copy(at(x, y + lerp(-0.035, 0.035, v), 0.0078)); }, () => sk, v3(0, 0, 1));
    // the grip and what holds it; the stay, folded up behind
    rod(m('strap'), sk, 0.0135 * hand, -0.075, 0.075); for (const s of [1, -1]) sweep(m('strap'), [v3(0, s * 0.07, 0), v3(0, s * 0.095, Z * 0.5), v3(0, s * 0.11, Z + 0.03)], (): [number, number] => [0.017, 0.004], sk, { cols: 6, up: v3(0, 0, 1) });
    sweep(part('stay')('wood'), [at(STAY[0], STAY[1], -0.016), at(STAY[0], -0.6, -0.016)], (): [number, number] => [0.014, 0.009], sk, { cols: 6, caps: true }); ball(m('metal'), xf(at(STAY[0], STAY[1], -0.014).toArray(), [0, 0, 0], [0.02, 0.013, 0.016]), sk, { rows: 4, cols: 9 }); for (const y of [0.32, -0.16]) for (const s of [1, -1]) ball(m('metal'), xf(at(s * 0.16, y, 0.008).toArray(), [0, 0, 0], [0.011, 0.011, 0.006]), sk, { rows: 4, cols: 9 });
  },
  moves: { stay: { about: 'the stay behind it, swung out to the ground', at: [STAY[0], STAY[1], 0.059], turn: [22, 0, 0] } },
  spots: () => ({ foot: [0, -0.63, 0.05], up: [0, 1, 0] }),
});

reg({
  id: 'kukri',
  label: 'Bent knife',
  about: 'A broad knife from the hills that bends forward and is heavy past the bend, 31 cm of blade, a notch by the grip: as good for a branch as for the other thing. `Slash`, `Attack`, `Stab`; `Chop`.',
  kind: 'weapon',
  ...filed('medieval-modern southasia | wasteland fantasy'),
  channels: { blade: { label: 'Blade', color: '#b3babf', kind: 'metal' }, edge: { label: 'Edge', color: '#dfe5e8', kind: 'metal' }, grip: { label: 'Grip', color: '#3a2418', kind: 'plastic' }, trim: { label: 'Collar & cap', color: '#b8923f', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const g = 0.0135 * hand; sweep(m('grip'), [v3(0, -0.068, 0.006), v3(0, -0.03, 0), v3(0, 0.03, 0), v3(0, 0.06, 0.002)], (f): [number, number] => [g * (0.92 + 0.12 * Math.sin(f * 9)), g * (1.12 + 0.16 * Math.sin(f * 9))], sk, { cols: 9, caps: true, up: v3(1, 0, 0) }); for (const y of [-0.012, 0.012]) rod(m('trim'), sk, g * 1.13, y - 0.002, y + 0.002); lathe(m('trim'), [[0, -0.078], [g * 1.25, -0.074], [g * 1.3, -0.066], [g * 1.05, -0.06]], xf([0, 0, 0.004]), sk, { cols: 10 }); box(m('trim'), xf([0, 0.064, 0.002]), [0.02, 0.01, 0.032], sk);
    const tip = worn >= 3 ? 0.33 : 0.372, back: [number, number][] = [[-0.012, 0.066], [-0.014, 0.12], [-0.006, 0.175], [0.014, 0.24], [0.034, 0.31], [0.052, tip]], front: [number, number][] = [[0.066, 0.32], [0.066, 0.27], [0.054, 0.215], [0.034, 0.165], [0.02, 0.115], [0.018, 0.092], [0.01, 0.087], [0.017, 0.082], [0.016, 0.066]];
    cut(m('blade'), sk, [...back, ...front], 0.0062, { m: EDGE }); cut(m('edge'), sk, [[0.052, tip], [0.068, 0.32], [0.0685, 0.27], [0.057, 0.212], [0.037, 0.162], [0.031, 0.166], [0.049, 0.218], [0.0585, 0.272], [0.058, 0.316]], 0.0036, { m: EDGE });
  },
});

reg({
  id: 'swordcane',
  label: 'Sword cane',
  about: 'A black walking stick with a silver knob, and in it a thin blade 48 cm long, drawn: the knob and the upper stick are the hilt, the blade is out past the thumb. The rest of the stick stays in the other hand, or on the pavement. `Stab`, `Parry`, `Slash`.',
  kind: 'weapon',
  ...filed('sail-machine europe'),
  channels: { main: { label: 'Stick', color: '#1f1a18', kind: 'plastic' }, trim: { label: 'Knob & collar', color: '#c9ccd0', kind: 'metal' }, blade: { label: 'Blade', color: '#b9c0c4', kind: 'metal' } },
  grip: 'handle',
  thick: 0.025,
  build({ m, sk, worn }) {
    lathe(m('main'), [[0.0112, -0.1], [0.012, 0], [0.0118, 0.12]], FLAT, sk, { cols: 12 }); lathe(m('trim'), [[0, -0.145], [0.013, -0.141], [0.0195, -0.128], [0.0195, -0.118], [0.0125, -0.106], [0.0135, -0.1], [0.0125, -0.094]], FLAT, sk, { cols: 14 }); lathe(m('trim'), [[0.0122, 0.108], [0.0138, 0.111], [0.0138, 0.121], [0.0122, 0.124], [0, 0.124]], FLAT, sk, { cols: 14 });
    const end = worn >= 3 ? 0.5 : 0.6; sweep(m('blade'), [v3(0, 0.12, 0), v3(0, end - 0.06, 0), v3(0, end, 0)], (f): [number, number] => { const k = f < 0.9 ? 1 - 0.3 * f : (1 - f) * 7.3; return [0.0034 * k, 0.0068 * k]; }, sk, { cols: 4, caps: true, up: v3(1, 0, 0) }); if (worn >= 2) rod(m('main'), sk, 0.0072, 0.2, 0.203, { segs: 6 });
  },
});

reg({
  id: 'handdart',
  label: 'Throwing dart',
  about: 'A heavy dart 34 cm long with a lead weight and three feathers, thrown from the hand: five of them hung behind a shield once; the light ones went to the taverns. `ThrowSpear`, `Throw`, `Stab`.',
  kind: 'weapon',
  ...filed('ancient medieval | modern'),
  channels: { main: { label: 'Shaft', color: '#a5804f', kind: 'plastic' }, metal: { label: 'Head', color: '#8d9499', kind: 'metal' }, lead: { label: 'Weight', color: '#5b6167', kind: 'metal' }, feather: { label: 'Feathers', color: '#b5382e', kind: 'felt' } },
  grip: 'handle',
  thick: 0.018,
  build({ m, sk, worn }) {
    rod(m('main'), sk, 0.0068, -0.16, 0.05); lathe(m('lead'), [[0.0068, 0.03], [0.0125, 0.046], [0.0135, 0.062], [0.009, 0.082], [0.006, 0.088]], FLAT, sk, { cols: 12 }); rod(m('metal'), sk, 0.0045, 0.085, 0.14); lathe(m('metal'), [[0.0045, 0.14], [0.0105, 0.146], [0.0045, 0.172], [0, 0.185]], FLAT, sk, { cols: 4 });
    for (let i = 0; i < 3; i++) if (!(worn >= 2 && i === 2)) cut(m('feather'), sk, [[0.005, -0.155], [0.024, -0.168], [0.027, -0.12], [0.02, -0.092], [0.005, -0.078]], 0.0016, { m: xf([0, 0, 0], [0, (i / 3) * TAU, 0]) }); lathe(m('main'), [[0.0068, -0.158], [0.0085, -0.162], [0.0085, -0.17], [0, -0.172]], FLAT, sk, { cols: 8 });
  },
});

reg({
  id: 'throwstar',
  label: 'Throwing star',
  about: 'A flat star of blackened steel with four ground points and a hole in the middle, 10 cm across, held by one point between thumb and finger. Most of them end in the door. `Throw`.',
  kind: 'weapon',
  ...filed('medieval renaissance eastasia | modern scifi'),
  channels: { main: { label: 'Steel', color: '#3a3f45', kind: 'metal' }, edge: { label: 'Ground edges', color: '#b9c0c4', kind: 'metal' } },
  grip: 'item',
  pinch: true,
  build({ m, sk, worn }) {
    const R = 0.05, C = 0.046, P = (k: number, r: number) => { const a = (k / 8) * TAU + TAU / 4; return [r * Math.cos(a), C + r * Math.sin(a)] as [number, number]; }, n = worn >= 3 ? 3 : 4, star = Array.from({ length: 8 }, (_, k) => P(k, k % 2 ? 0.0185 : k / 2 >= n ? 0.028 : R));
    const M = xf([0, 0, 0], [0, 90 * DEG, 0]); cut(m('main'), sk, star, 0.0032, { m: M }); for (let k = 0; k < 8; k += 2) { if (k / 2 >= n) continue; const tip = P(k, R + 0.0004), a = P(k - 1 + 8, 0.0185), b = P(k + 1, 0.0185), c = P(k, 0.032); for (const s of [a, b]) cut(m('edge'), sk, [tip, [lerp(tip[0], s[0], 0.92), lerp(tip[1], s[1], 0.92)], [lerp(c[0], s[0], 0.45), lerp(c[1], s[1], 0.45)]], 0.0038, { m: M }); }
    cyl(m('edge'), M.clone().multiply(xf([0, C, 0], [90 * DEG, 0, 0])), 0.0072, 0.0072, 0.0037, sk, 14); cyl(m('main'), M.clone().multiply(xf([0, C, 0], [90 * DEG, 0, 0])), 0.0052, 0.0052, 0.0042, sk, 12);
  },
});

/** A long gun of the first kinds: a straight stock with a round barrel in it, the grip in the fist, its muzzle `end` ahead. */
function handgonne(stock: Sink, barrel: Sink, sk: Skin, hand: number, end: number, r: number): void {
  const Y = RIFLE.muzzle[1]; box(stock, xf([0, -0.01, -0.004], [-24 * DEG, 0, 0]), [0.03 * hand, 0.096, 0.04], sk);
  cut(stock, sk, [[-0.06, 0.028], [-0.06, Y + 0.004], [-0.2, 0.062], [-0.33, 0.034], [-0.35, -0.052], [-0.31, -0.07], [-0.16, -0.004]], 0.04, { m: EDGE }); cut(stock, sk, [[-0.07, 0.03], [-0.07, Y - 0.002], [end - 0.08, Y - 0.004], [end - 0.08, Y - 0.03], [0.14, 0.018], [0.1, 0.028]], 0.038, { m: EDGE });
  lathe(barrel, [[0, -0.05], [r * 1.3, -0.048], [r * 1.34, 0.06], [r * 1.02, 0.12], [r, end - 0.03], [r * 1.24, end - 0.022], [r * 1.26, end], [r * 0.6, end], [r * 0.55, end - 0.05], [0, end - 0.05]], bore(Y), sk, { cols: 14 });
}

reg({
  id: 'matchlock',
  label: 'Matchlock',
  about: 'The gun before there was a flint in it: a long heavy barrel in a plain stock and a crooked arm that holds a smouldering cord (`cock` brings it down into the pan). Held as the `rifle` is; it does not like rain, or powder, or its owner. `AimRifle`, `FireRifle`.',
  kind: 'weapon',
  ...filed('renaissance sail | medieval eastasia southasia'),
  channels: { wood: { label: 'Stock', color: '#7a5230', kind: 'plastic' }, main: { label: 'Barrel & lock', color: '#4a4f56', kind: 'metal' }, trim: { label: 'Bands', color: '#b8923f', kind: 'metal' }, cord: { label: 'Match cord', color: '#c9b48a', kind: 'straw' }, glow: { label: 'Ember', color: '#ff7a2a', kind: 'glow' } },
  grip: 'handle',
  thick: [0.03, 0.043],
  moves: { cock: { about: 'the crooked arm, down into the pan', at: [-0.024, 0.058, 0.06], turn: [-38, 0, 0] } },
  build({ m, part, sk, hand, worn }) {
    const Y = RIFLE.muzzle[1], END = 0.96; handgonne(m('wood'), m('main'), sk, hand, END, 0.0115); for (const z of [0.3, 0.56, 0.84]) box(m('trim'), xf([0, Y - 0.013, z]), [0.043, 0.042, 0.016], sk);
    box(m('main'), xf([-0.0205, 0.052, 0.03]), [0.004, 0.026, 0.15], sk); box(m('main'), xf([-0.026, Y + 0.004, 0.0]), [0.014, 0.008, 0.026], sk); box(m('main'), xf([-0.026, Y + 0.014, -0.012]), [0.012, 0.014, 0.003], sk); sweep(m('main'), [v3(0, 0.02, 0.05), v3(0, -0.03, 0.038), v3(0, -0.045, 0.01)], 0.0034, sk, { cols: 6, caps: true });
    const K = part('cock'); sweep(K('main'), [v3(-0.026, 0.058, 0.06), v3(-0.027, 0.09, 0.078), v3(-0.027, 0.118, 0.066), v3(-0.027, 0.124, 0.046)], (f) => 0.0046 - 0.0014 * f, sk, { cols: 7, caps: true }); if (worn < 3) { sweep(K('cord'), [v3(-0.027, 0.113, 0.028), v3(-0.027, 0.124, 0.044), v3(-0.029, 0.13, 0.066), v3(-0.04, 0.11, 0.1)], 0.0035, sk, { cols: 6, caps: true }); ball(K('glow'), xf([-0.027, 0.111, 0.025]).multiply(round(0.0044)), sk, { rows: 5, cols: 7 }); }
    sweep(m('cord'), Array.from({ length: 30 }, (_, i) => { const a = i * 0.72; return v3(0.024 * Math.cos(a), Y - 0.02 + 0.026 * Math.sin(a), -0.13 - i * 0.0022); }), 0.0034, sk, { cols: 5, caps: true }); box(m('trim'), xf([0, 0.0, -0.345], [0.12, 0, 0]), [0.042, 0.11, 0.008], sk);
  },
  spots: () => ({ muzzle: [0, RIFLE.muzzle[1], 0.96] as [number, number, number] }),
});

reg({
  id: 'handcannon',
  label: 'Hand cannon',
  about: 'A short bronze barrel as thick as an arm on the end of a pole, a hook under it to hang it over a wall by: the tail under the arm, and somebody else to touch it off. The first gun there was, and nobody was sure about it. `AimRifle`, `FireRifle`.',
  kind: 'weapon',
  ...filed('medieval renaissance'),
  channels: { main: { label: 'Bronze', color: '#9a7a3f', kind: 'metal' }, wood: { label: 'Pole', color: '#7a5230', kind: 'plastic' }, metal: { label: 'Bands & hook', color: '#3f464c', kind: 'metal' }, dark: { label: 'Bore', color: '#17130f', kind: 'felt' } },
  grip: 'handle',
  thick: 0.032,
  build({ m, sk, hand, worn }) {
    const Y = RIFLE.muzzle[1]; box(m('wood'), xf([0, 0.0, 0.0], [-14 * DEG, 0, 0]), [0.03 * hand, 0.11, 0.034], sk); sweep(m('wood'), [v3(0, 0.03, -0.44), v3(0, 0.052, -0.2), v3(0, Y, 0.02), v3(0, Y, 0.34)], (f) => 0.0195 + 0.003 * f, sk, { cols: 10, caps: true });
    lathe(m('main'), [[0.024, 0.28], [0.036, 0.285], [0.04, 0.3], [0.036, 0.312], [0.036, 0.42], [0.04, 0.428], [0.04, 0.444], [0.033, 0.452], [0.031, 0.62], [0.04, 0.632], [0.043, 0.65], [0.04, 0.664], [0.019, 0.664], [0.0185, 0.56]], bore(Y), sk, { cols: 20 }); lathe(m('dark'), [[0.0186, 0.57], [0, 0.565]], bore(Y), sk, { cols: 14 });
    for (const z of [0.16, 0.24]) lathe(m('metal'), [[0.0225, z - 0.012], [0.0265, z - 0.01], [0.0265, z + 0.01], [0.0225, z + 0.012]], bore(Y), sk, { cols: 14 }); if (worn < 3) cut(m('metal'), sk, [[0.35, Y - 0.03], [0.4, Y - 0.03], [0.39, Y - 0.1], [0.37, Y - 0.112], [0.358, Y - 0.1]], 0.014, { m: EDGE }); cyl(m('dark'), xf([0, Y + 0.0362, 0.35]), 0.005, 0.005, 0.0012, sk, 9);
  },
  spots: () => ({ muzzle: [0, RIFLE.muzzle[1], 0.664] as [number, number, number] }),
});

reg({
  id: 'pepperspray',
  label: 'Pepper spray',
  about: 'A small can with a flip-up guard over a red button, its nozzle ahead (+Z) over the forefinger: it lives in a coat pocket and is found there by surprise. `AimPistol`.',
  kind: 'weapon',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Can', color: '#1f2226', kind: 'metal' }, band: { label: 'Label', color: '#d8b02c', kind: 'plastic' }, button: { label: 'Button & flap', color: '#c8241f', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.036,
  build({ m, sk, worn }) {
    lathe(m('main'), [[0, -0.062], [0.0155, -0.062], [0.018, -0.058], [0.018, 0.042], [0.0145, 0.05], [0.0125, 0.052]], FLAT, sk, { cols: 18 }); if (worn < 3) lathe(m('band'), [[0.0181, -0.044], [0.0185, -0.043], [0.0185, 0.022], [0.0181, 0.023]], FLAT, sk, { cols: 18 });
    lathe(m('main'), [[0.0125, 0.05], [0.0155, 0.052], [0.0155, 0.068], [0.013, 0.071], [0, 0.071]], FLAT, sk, { cols: 16 }); box(m('button'), xf([0, 0.074, 0.001]), [0.012, 0.008, 0.016], sk); cyl(m('band'), xf([0, 0.062, 0.017], [90 * DEG, 0, 0]), 0.0028, 0.0036, 0.006, sk, 8); if (worn < 2) box(m('button'), xf([0, 0.081, -0.012], [-0.9, 0, 0]), [0.015, 0.0022, 0.022], sk); for (let i = 0; i < 3; i++) box(m('main'), xf([0, -0.026 + i * 0.012, 0.0186]), [0.012 - i * 0.002, 0.003, 0.001], sk);
  },
});

/** A long gun of today or later, the grip in the fist and a skeleton of a stock to the shoulder: what the four below have in common. */
function modernGrip(frame: Sink, grip: Sink, sk: Skin, hand: number): void {
  const Y = RIFLE.muzzle[1]; box(grip, xf([0, -0.012, -0.004], [-16 * DEG, 0, 0]), [0.028 * hand, 0.106, 0.038], sk); guard(frame, sk); box(frame, xf([0, Y - 0.008, 0.05]), [0.036, 0.052, 0.24], sk);
  sweep(frame, [v3(0, Y - 0.004, -0.06), v3(0, Y - 0.012, -0.3)], (): [number, number] => [0.012, 0.012], sk, { cols: 7, caps: true }); cut(grip, sk, [[-0.27, Y + 0.012], [-0.335, Y + 0.004], [-0.335, -0.066], [-0.315, -0.066], [-0.27, Y - 0.034]], 0.032, { m: EDGE });
}

reg({
  id: 'tranqgun',
  label: 'Tranquilliser gun',
  about: 'A light air rifle with a gas cylinder under its barrel, a sight on top and a dart with a pink tuft half out of the breech: what moves a bear out of a kindergarten. Held as the `rifle` is. `AimRifle`, `FireRifle`, `Reload`.',
  kind: 'weapon',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Action', color: '#3a4046', kind: 'metal' }, wood: { label: 'Stock & grip', color: '#4f6a52', kind: 'plastic' }, gas: { label: 'Cylinder', color: '#c9ced3', kind: 'metal' }, dart: { label: 'Tuft', color: '#e0508a', kind: 'fur' }, glass: { label: 'Sight', color: '#7fb0c0', kind: 'glass' } },
  grip: 'handle',
  thick: [0.028, 0.04],
  build({ m, sk, hand, worn }) {
    const [, Y, Z] = RIFLE.muzzle; modernGrip(m('main'), m('wood'), sk, hand); lathe(m('main'), [[0, 0.12], [0.0125, 0.12], [0.0125, Z], [0.0085, Z], [0.0082, Z - 0.04], [0, Z - 0.04]], bore(Y), sk, { cols: 12 }); lathe(m('gas'), [[0, 0.17], [0.012, 0.172], [0.0155, 0.182], [0.0155, 0.42], [0.01, 0.44], [0, 0.444]], bore(Y - 0.032), sk, { cols: 14 }); box(m('wood'), xf([0, Y - 0.05, 0.31]), [0.034, 0.022, 0.2], sk);
    for (const z of [0.2, 0.43]) box(m('main'), xf([0, Y - 0.016, z]), [0.034, 0.05, 0.012], sk); lathe(m('main'), [[0.0145, -0.05], [0.017, -0.048], [0.017, 0.0], [0.0125, 0.02], [0.0125, 0.09], [0.018, 0.11], [0.018, 0.14], [0.0155, 0.14]], bore(Y + 0.046), sk, { cols: 14 }); lathe(m('glass'), [[0.0156, 0.134], [0, 0.136]], bore(Y + 0.046), sk, { cols: 12 }); lathe(m('glass'), [[0, -0.046], [0.0146, -0.044]], bore(Y + 0.046), sk, { cols: 12 }); for (const z of [0.02, 0.07]) box(m('main'), xf([0, Y + 0.026, z]), [0.012, 0.02, 0.012], sk);
    if (worn < 2) { ball(m('dart'), xf([-0.024, Y + 0.004, 0.07], [0, 0, 0.2], [0.012, 0.009, 0.013]), sk, { rows: 5, cols: 9 }); }
  },
  spots: () => ({ muzzle: RIFLE.muzzle }),
});

reg({
  id: 'harpoongun',
  label: 'Harpoon gun',
  about: 'An underwater gun: a pistol grip at the back of a long tube with two bands of rubber, a barbed spear out of its front to 1.05 m and a line on a reel under it. The hand on the grip, the other on the tube. `AimRifle`, `FireRifle`.',
  kind: 'weapon',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Tube', color: '#2f3a44', kind: 'metal' }, grip: { label: 'Grip & muzzle', color: '#17191c', kind: 'rubber' }, spear: { label: 'Spear', color: '#c9ced3', kind: 'metal' }, band: { label: 'Rubbers', color: '#c8a02c', kind: 'rubber' }, line: { label: 'Line & reel', color: '#e06a2a', kind: 'straw' } },
  grip: 'handle',
  thick: [0.028, 0.04],
  build({ m, sk, hand, worn }) {
    const Y = RIFLE.muzzle[1], END = 0.74; box(m('grip'), xf([0, -0.012, -0.004], [-14 * DEG, 0, 0]), [0.028 * hand, 0.108, 0.038], sk); guard(m('grip'), sk); box(m('grip'), xf([0, Y - 0.014, 0.02]), [0.032, 0.05, 0.14], sk); sweep(m('grip'), [v3(0, Y - 0.01, -0.05), v3(0, Y - 0.02, -0.14)], (f) => 0.016 - 0.003 * f, sk, { cols: 9, caps: true });
    lathe(m('main'), [[0, 0.08], [0.0135, 0.08], [0.0135, END - 0.05], [0, END - 0.05]], bore(Y), sk, { cols: 14 }); box(m('grip'), xf([0, Y + 0.002, END - 0.03]), [0.05, 0.036, 0.06], sk); const long = worn >= 3 ? 0.86 : 1.05; sweep(m('spear'), [v3(0, Y + 0.0205, 0.06), v3(0, Y + 0.0205, long)], 0.0036, sk, { cols: 7, caps: true });
    if (worn < 3) { lathe(m('spear'), [[0.0036, long], [0.0062, long + 0.006], [0, long + 0.04]], bore(Y + 0.0205), sk, { cols: 6 }); for (const s of [1, -1]) sweep(m('spear'), [v3(0, Y + 0.0205, long - 0.002), v3(s * 0.018, Y + 0.0205, long - 0.05)], (f): [number, number] => [0.0018, 0.0036 * (1 - 0.5 * f)], sk, { cols: 5, caps: true, up: v3(0, 1, 0) }); }
    for (const s of [1, -1]) sweep(m('band'), [v3(s * 0.022, Y + 0.004, END - 0.03), v3(s * 0.019, Y + 0.012, END - 0.2), v3(s * 0.007, Y + 0.023, 0.3), v3(0, Y + 0.026, 0.285)], 0.0062, sk, { cols: 8, caps: true });
    // the reel under the tube, and the line up to the spear
    lathe(m('line'), [[0.012, -0.017], [0.03, -0.015], [0.03, 0.015], [0.012, 0.017]], xf([0, Y - 0.055, 0.2], [0, 0, 90 * DEG]), sk, { cols: 18 }); for (const s of [1, -1]) cyl(m('main'), xf([s * 0.019, Y - 0.055, 0.2], [0, 0, 90 * DEG]), 0.037, 0.037, 0.003, sk, 18); box(m('main'), xf([0, Y - 0.028, 0.2]), [0.01, 0.03, 0.02], sk); sweep(m('line'), [v3(0.004, Y - 0.026, 0.21), v3(0.018, Y - 0.03, 0.4), v3(0.03, Y - 0.018, 0.66), v3(0.022, Y + 0.02, 0.78), v3(0.003, Y + 0.022, 0.86)], 0.0018, sk, { cols: 5, caps: true });
  },
  spots: () => ({ muzzle: [0, RIFLE.muzzle[1] + 0.02, 1.05] as [number, number, number] }),
});

reg({
  id: 'netgun',
  label: 'Net gun',
  about: 'A square mouth as broad as a hand on a short gun, and in it a folded net with four weights that wait at its corners. It takes a dog, a drone or a goose, and nobody is the worse for it. `AimRifle`, `FireRifle`.',
  kind: 'weapon',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Body', color: '#c8a02c', kind: 'plastic' }, dark: { label: 'Grip & stock', color: '#24272b', kind: 'rubber' }, net: { label: 'Net', color: '#dfe3e0', kind: 'straw' }, metal: { label: 'Weights & cylinder', color: '#8d9499', kind: 'metal' } },
  grip: 'handle',
  thick: [0.028, 0.04],
  build({ m, sk, hand, worn }) {
    const Y = RIFLE.muzzle[1], Z1 = 0.62; modernGrip(m('main'), m('dark'), sk, hand); lathe(m('metal'), [[0, 0.16], [0.016, 0.162], [0.021, 0.175], [0.021, 0.36], [0, 0.365]], bore(Y - 0.01), sk, { cols: 16 }); for (const z of [0.19, 0.33]) box(m('main'), xf([0, Y - 0.008, z]), [0.054, 0.054, 0.016], sk); box(m('dark'), xf([0, Y - 0.046, 0.3]), [0.036, 0.022, 0.16], sk);
    // the horn: four walls that open out
    const w0 = 0.032, w1 = 0.088, z0 = 0.37; for (let k = 0; k < 4; k++) { const Q = xf([0, Y - 0.006, 0], [0, 0, (k / 4) * TAU]); sheet(m('main'), 2, 6, (u, v, q) => { const w = lerp(w0, w1, v), x = lerp(-w, w, u); q.set(x, w + 0.002, lerp(z0, Z1, v)).applyMatrix4(Q); }, () => sk, v3(0, 1, 0).transformDirection(Q)); sheet(m('dark'), 2, 6, (u, v, q) => { const w = lerp(w0, w1, v) - 0.004, x = lerp(w, -w, u); q.set(x, w + 0.002, lerp(z0, Z1, v)).applyMatrix4(Q); }, () => sk, v3(0, -1, 0).transformDirection(Q)); sweep(m('dark'), inM(Q, [[-w1, w1, Z1], [w1, w1, Z1]]), 0.0042, sk, { cols: 6, caps: true }); if (worn < 2 || k !== 1) lathe(m('metal'), [[0, 0], [0.0125, 0.002], [0.0125, 0.03], [0.006, 0.036], [0, 0.037]], Q.clone().multiply(xf([w1 - 0.02, w1 - 0.02, Z1 - 0.026], [90 * DEG, 0, 0])), sk, { cols: 10 }); }
    if (worn < 3) for (let i = 0; i < 7; i++) for (const s of [0, 1]) { const x = -0.06 + i * 0.02, r = (f: number) => 0.012 * Math.sin(f * 9 + i * 2), P = Array.from({ length: 8 }, (_, k) => { const f = k / 7, a = lerp(-0.062, 0.062, f), z = Z1 - 0.07 + r(f); return s ? v3(a, Y - 0.006 + x, z) : v3(x, Y - 0.006 + a, z + 0.004); }); sweep(m('net'), P, 0.0026, sk, { cols: 5, caps: true }); }
  },
  spots: () => ({ muzzle: [0, RIFLE.muzzle[1], 0.62] as [number, number, number] }),
});

reg({
  id: 'needlegun',
  label: 'Needle gun',
  about: 'A thin pistol from later on with a glass magazine of a hundred steel needles over its barrel, which hardly makes a sound. The grip is where the `pistol` has it. `AimPistol`, `FirePistol`.',
  kind: 'weapon',
  ...filed('scifi'),
  channels: { main: { label: 'Body', color: '#d9dde0', kind: 'plastic' }, grip: { label: 'Grip', color: '#2a2f36', kind: 'rubber' }, metal: { label: 'Barrel & needles', color: '#8d9aa3', kind: 'metal' }, glass: { label: 'Magazine', color: '#bfe6ee', kind: 'glass', opacity: 0.35 }, glow: { label: 'Charge', color: '#4fe0c0', kind: 'glow' } },
  grip: 'handle',
  thick: [0.026, 0.038],
  build({ m, sk, hand, worn }) {
    const [, Y, Z] = PISTOL.muzzle; box(m('grip'), xf([0, -0.014, -0.004], [-16 * DEG, 0, 0]), [0.026 * hand, 0.108, 0.034], sk); guard(m('main'), sk); cut(m('main'), sk, [[-0.052, 0.034], [-0.062, 0.062], [-0.03, 0.076], [0.09, 0.07], [0.12, 0.052], [0.05, 0.032]], 0.026, { m: EDGE });
    lathe(m('metal'), [[0, 0.06], [0.0062, 0.06], [0.0062, Z - 0.02], [0.0088, Z - 0.018], [0.0088, Z], [0.003, Z], [0.0028, Z - 0.02], [0, Z - 0.02]], bore(Y - 0.004), sk, { cols: 12 }); for (const z of [0.128, 0.138]) lathe(m('glow'), [[0.0064, z - 0.0016], [0.0076, z], [0.0064, z + 0.0016]], bore(Y - 0.004), sk, { cols: 12 });
    lathe(m('glass'), [[0, -0.03], [0.0125, -0.028], [0.0135, -0.02], [0.0135, 0.07], [0, 0.074]], bore(Y + 0.024), sk, { cols: 16 }); const n = worn >= 3 ? 3 : 9; for (let i = 0; i < n; i++) { const a = i * 2.4, r = 0.0028 * Math.sqrt(i) + 0.001; sweep(m('metal'), [v3(r * Math.cos(a), Y + 0.024 + r * Math.sin(a), -0.022), v3(r * Math.cos(a), Y + 0.024 + r * Math.sin(a), 0.062)], 0.0011, sk, { cols: 4, caps: true }); } for (const z of [-0.026, 0.066]) box(m('main'), xf([0, Y + 0.018, z]), [0.022, 0.026, 0.01], sk); box(m('glow'), xf([-0.0135, 0.054, 0.02]), [0.0014, 0.006, 0.03], sk);
  },
  spots: () => ({ muzzle: PISTOL.muzzle }),
});

// ------------------------------------------------------------------------------------------------ what is holy

reg({
  id: 'diviningrod',
  label: 'Divining rod',
  about: 'A forked hazel twig held by its two arms, the point ahead (+Z): the right arm is in this fist, the left one 26 cm to the left (+X). Over water it dips (`point`), and has never been wrong, since one digs until it is right. `Dowse`.',
  kind: 'tool',
  ...filed('medieval-machine europe | wasteland fantasy'),
  channels: { main: { label: 'Bark', color: '#7a5a38', kind: 'plastic' }, cut: { label: 'Cut ends', color: '#d8c090', kind: 'plastic' }, leaf: { label: 'Leaf', color: '#6f8a3f', kind: 'felt' } },
  grip: 'handle',
  thick: 0.018,
  moves: { point: { about: 'the fork, dipped to the ground', at: [0.13, 0, 0.02], turn: [38, 0, 0] } },
  build({ m, part, sk, worn }) {
    const A = 0.26, K = part('point'), C = A / 2; for (const s of [0, 1]) { const x = s ? A : 0, d = s ? -1 : 1; sweep(m('main'), [v3(x, -0.06, 0.002), v3(x, 0, 0), v3(x, 0.045, 0.006), v3(x + d * 0.004, 0.058, 0.022)], 0.0072, sk, { cols: 8, caps: true }); sweep(K('main'), [v3(x + d * 0.003, 0.056, 0.02), v3(x + d * 0.02, 0.062, 0.09), v3(x + d * 0.085, 0.052, 0.24), v3(C, 0.05, 0.34)], (f) => 0.0074 + 0.0008 * f, sk, { cols: 8, caps: true }); ball(m('cut'), xf([x, -0.061, 0.002], [0, 0, 0], [0.0074, 0.0018, 0.0074]), sk, { rows: 3, cols: 8 }); }
    const end = worn >= 3 ? 0.44 : 0.54; sweep(K('main'), [v3(C, 0.05, 0.325), v3(C + 0.003, 0.052, 0.42), v3(C - 0.002, 0.05, end)], (f) => 0.0098 - 0.0024 * f, sk, { cols: 8, caps: true }); ball(K('cut'), xf([C - 0.002, 0.05, end], [90 * DEG, 0, 0], [0.0076, 0.0018, 0.0076]), sk, { rows: 3, cols: 8 }); ball(K('main'), xf([C + 0.009, 0.056, 0.45]).multiply(round(0.0062)), sk, { rows: 4, cols: 7 });
    if (worn < 2) cut(K('leaf'), sk, [[0, 0], [0.012, 0.014], [0.011, 0.032], [0, 0.048], [-0.011, 0.032], [-0.012, 0.014]], 0.0012, { m: xf([C + 0.01, 0.058, 0.45], [0.5, 0, -0.9]) });
  },
});

reg({
  id: 'crowncushion',
  label: 'Crown on a cushion',
  about: 'A velvet cushion with a tassel at each corner, 32 cm square, and a crown on it, borne on the open hand with the palm under its middle, before somebody who has practised kneeling. `CarryTray`, `Give`.',
  kind: 'token',
  ...filed('ancient medieval-steam | fantasy scifi'),
  channels: { main: { label: 'Velvet', color: '#7a1f3a', kind: 'felt' }, gold: { label: 'Crown & cord', color: '#d9a93a', kind: 'metal' }, gem: { label: 'Stones', color: '#2f7fd0', kind: 'glass' }, fur: { label: 'Cap', color: '#b8302a', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, worn }) {
    // (up out of the palm is +Y from here on)
    const C = onPalm().multiply(xf([0, 0, 0.041], [90 * DEG, 0, 0])), W = 0.16; ball(m('main'), C.clone().multiply(xf([0, 0, 0], [0, 0, 0], [W, 0.045, W])), sk, { rows: 14, cols: 32, warp: (q) => { const p = 0.34; q.x = Math.sign(q.x) * Math.abs(q.x) ** p; q.z = Math.sign(q.z) * Math.abs(q.z) ** p; const e = Math.max(Math.abs(q.x), Math.abs(q.z)); q.y *= 1 - 0.55 * e ** 6; const c = Math.min(Math.abs(q.x), Math.abs(q.z)); q.x *= 0.92 + 0.1 * c * c; q.z *= 0.92 + 0.1 * c * c; if (q.y > 0) q.y *= 1 - 0.35 * Math.exp(-(q.x * q.x + q.z * q.z) * 4); } });
    const r = W * 0.985; sweep(m('gold'), Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * TAU, c = Math.cos(a), s = Math.sin(a), k = 1 / Math.max(Math.abs(c), Math.abs(s)) ** 0.82; return v3(r * c * k * 0.965, 0, r * s * k * 0.965).applyMatrix4(C); }).slice(0, 40), 0.0042, sk, { cols: 6, closed: true });
    for (const sx of [1, -1]) for (const sz of [1, -1]) if (!(worn >= 2 && sx > 0 && sz > 0)) { const T = C.clone().multiply(xf([sx * r, -0.004, sz * r])); ball(m('gold'), T.clone().multiply(round(0.0095)), sk, { rows: 6, cols: 9 }); lathe(m('gold'), [[0, -0.054], [0.0105, -0.054], [0.008, -0.012], [0.004, -0.004]], T, sk, { cols: 9 }); }
    // the crown: a band with points, a cap in it
    const K = C.clone().multiply(xf([0, 0.028, 0])), R = 0.082, n = 8; lathe(m('gold'), [[R, 0], [R + 0.004, 0.003], [R + 0.002, 0.03], [R + 0.005, 0.034], [R - 0.003, 0.034], [R - 0.003, 0.0]], K, sk, { cols: 36 }); ball(m('fur'), K.clone().multiply(xf([0, 0.012, 0], [0, 0, 0], [R - 0.006, 0.06, R - 0.006])), sk, { rows: 9, cols: 22 });
    for (let i = 0; i < n; i++) { if (worn >= 3 && i === 2) continue; const a = (i / n) * TAU, M = K.clone().multiply(xf([0, 0, 0], [0, a, 0])).multiply(xf([0, 0.03, R + 0.001], [0.06, 0, 0])), h = i % 2 ? 0.032 : 0.052; cut(m('gold'), sk, [[-0.017, 0], [0.017, 0], [0.007, h * 0.55], [0.0, h], [-0.007, h * 0.55]], 0.003, { m: M }); ball(m('gold'), M.clone().multiply(xf([0, h + 0.004, 0])).multiply(round(0.0058)), sk, { rows: 5, cols: 8 }); ball(m('gem'), K.clone().multiply(xf([0, 0, 0], [0, a, 0])).multiply(xf([0, 0.016, R + 0.005], [0, 0, 0], [0.007, 0.0085, 0.004])), sk, { rows: 5, cols: 8 }); }
  },
});

reg({
  id: 'prayerwheel',
  label: 'Prayer wheel',
  about: 'A copper drum on a turned handle with a small weight on a chain that keeps it going round (`drum` turns): the words are rolled up inside it, and every turn says them once. The drum stands past the thumb. `Shake`, `Bless`; held and turned while walking.',
  kind: 'token',
  ...filed('medieval-modern eastasia southasia steppe'),
  channels: { main: { label: 'Drum', color: '#b5713a', kind: 'metal' }, trim: { label: 'Bands & letters', color: '#d9b45a', kind: 'metal' }, wood: { label: 'Handle', color: '#4a2f22', kind: 'plastic' }, bead: { label: 'Coral', color: '#c8402f', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.026,
  moves: { drum: { about: 'the drum with its weight, once round', at: [0, 0.15, 0], turn: [0, 360, 0] } },
  build({ m, part, sk, worn }) {
    lathe(m('wood'), [[0, -0.12], [0.012, -0.118], [0.014, -0.1], [0.0105, -0.08], [0.0128, -0.05], [0.0128, 0.045], [0.0095, 0.07], [0.012, 0.085], [0.006, 0.09]], FLAT, sk, { cols: 12 }); rod(m('trim'), sk, 0.0035, 0.08, 0.235); const D = part('drum'), R = 0.036;
    lathe(D('main'), [[0, 0.098], [R - 0.003, 0.098], [R, 0.101], [R, 0.18], [R - 0.003, 0.183], [0, 0.183]], FLAT, sk, { cols: 24 }); for (const y of [0.106, 0.175]) lathe(D('trim'), [[R, y - 0.004], [R + 0.0025, y - 0.002], [R + 0.0025, y + 0.002], [R, y + 0.004]], FLAT, sk, { cols: 24 }); lathe(D('trim'), [[R - 0.004, 0.183], [0.026, 0.192], [0.012, 0.204], [0.007, 0.215], [0, 0.217]], FLAT, sk, { cols: 18 }); ball(m('bead'), xf([0, 0.238, 0]).multiply(round(0.0085)), sk, { rows: 6, cols: 9 });
    for (let i = 0; i < 6; i++) { const M = xf([0, 0, 0], [0, (i / 6) * TAU, 0]).multiply(xf([0, 0.141, R + 0.0006])); for (const [x, y, w, h] of [[0, 0.012, 0.02, 0.0034], [-0.0065, 0, 0.0034, 0.022], [0.0045, 0.001, 0.0034, 0.02], [0.001, -0.012, 0.014, 0.0034], [0.0, 0.0195, 0.006, 0.003]]) box(D('trim'), M.clone().multiply(xf([x, y, 0])), [w, h, 0.0018], sk); }
    if (worn < 3) { sweep(D('trim'), [v3(R, 0.14, 0), v3(R + 0.03, 0.136, 0.003), v3(R + 0.064, 0.126, 0.008)], 0.0017, sk, { cols: 5 }); ball(D('bead'), xf([R + 0.071, 0.123, 0.009]).multiply(round(0.0098)), sk, { rows: 6, cols: 9 }); }
  },
});

reg({
  id: 'ramshorn',
  label: 'Ram\'s horn',
  about: 'A ram\'s horn, straightened by steam in its narrow half and left curved in the rest, 46 cm long with nothing on it: blown on a few days in the year and before a wall. Its narrow end is out past the thumb. `BlowHorn`.',
  kind: 'tool',
  ...filed('ancient medieval-modern mideast | prehistoric fantasy wasteland'),
  channels: { main: { label: 'Horn', color: '#a58a5f', kind: 'plastic' }, dark: { label: 'Bands of the horn', color: '#5a4630', kind: 'plastic' }, tip: { label: 'Mouth end', color: '#e2d3ab', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const P = [v3(0, 0.092, 0), v3(0, 0.03, 0.001), v3(0, -0.05, 0), v3(0.004, -0.13, -0.012), v3(0.018, -0.2, -0.045), v3(0.036, -0.238, -0.105), v3(0.05, -0.226, -0.17), v3(0.054, -0.19, -0.212)], k = Math.min(1.12, Math.max(0.9, hand)), R = (f: number): [number, number] => { const r = lerp(0.0085, 0.0385, f ** 1.35) * (f < 0.45 ? k : 1); return [r * 0.8, r * 1.12]; };
    sweep(m('main'), P, R, sk, { cols: 12, caps: true }); lathe(m('tip'), [[0.005, 0.094], [0.0088, 0.0925], [0.009, 0.08], [0.0082, 0.078]], FLAT, sk, { cols: 10 });
    // rings of growth on the curved half
    for (let i = 0; i < (worn >= 3 ? 7 : 11); i++) { const f = 0.42 + i * 0.05, u = f * (P.length - 1), a = Math.floor(u), p = P[a].clone().lerp(P[Math.min(P.length - 1, a + 1)], u - a), d = P[Math.min(P.length - 1, a + 1)].clone().sub(P[a]).normalize().multiplyScalar(0.0034), r = R(f); sweep(m('dark'), [p.clone().sub(d), p.clone().add(d)], (): [number, number] => [r[0] * 1.05, r[1] * 1.05], sk, { cols: 12 }); }
    const e = P[7], b = P[6]; lathe(m('dark'), [[0.026, 0.002], [0, -0.01]], along(e, e.clone().sub(b).normalize()), sk, { cols: 14 });
  },
});

// ------------------------------------------------------------------------------------------------ music and play

/** The bagpipes from the fist that has the lower half of the chanter: the mouthpiece, the middle of the bag, and the other hand's place on the chanter (for a body of the usual size). */
export const BAGPIPES = { mouth: [0.035, 0.4, -0.145] as [number, number, number], bag: [0.2, 0.19, -0.13] as [number, number, number], other: 0.085 };
reg({
  id: 'bagpipes',
  label: 'Bagpipes',
  about: 'A bag in a woollen cover under the left arm, a chanter down from it in both hands (this fist low on it, the other 8.5 cm above), a pipe up to the mouth and three drones over the left shoulder with a cord between them; made to the measure of whoever plays (`body`). `PlayBagpipes`.',
  kind: 'toy',
  ...filed('medieval-modern europe'),
  channels: { main: { label: 'Bag', color: '#2f5a4a', kind: 'cloth' }, pipe: { label: 'Pipes', color: '#1f1714', kind: 'plastic' }, trim: { label: 'Rings', color: '#ece4cf', kind: 'plastic' }, cord: { label: 'Cord & fringe', color: '#b5382e', kind: 'straw' } },
  grip: 'handle',
  thick: 0.022,
  moves: { bag: { about: 'the bag, pressed by the elbow', at: BAGPIPES.bag, shift: (ch: string, p: Vector3, out: Vector3) => { out.set(0, 0, 0); if (ch !== 'main') return; const d = p.x - BAGPIPES.bag[0]; if (d > 0) out.x = -0.32 * d; } } },
  build({ m, sk, body: k, worn }) {
    const at = (p: readonly number[]) => v3(p[0] * k, p[1] * k, p[2] * k), B = at(BAGPIPES.bag), M = at(BAGPIPES.mouth), pipe = (pts: Vector3[], r: (f: number) => number) => sweep(m('pipe'), pts, (f) => r(f) * k, sk, { cols: 10, caps: true }), ring = (a: Vector3, b: Vector3, f: number, r: number) => { const p = a.clone().lerp(b, f), d = b.clone().sub(a).normalize(); lathe(m('trim'), [[r * 0.7 * k, -0.007], [r * k, -0.005], [r * k, 0.005], [r * 0.7 * k, 0.007]], along(p, d), sk, { cols: 12 }); };
    // the bag: a pear on its side, fat behind, its neck forward to the chanter
    ball(m('main'), xf(B.toArray(), [0.22, -0.32, 0.12], [0.085 * k, 0.098 * k, 0.165 * k]), sk, { rows: 16, cols: 22, warp: (q) => { const f = 1 - 0.46 * smoothstep(0, 1, q.z); q.x *= f; q.y *= f; q.multiplyScalar(1 + 0.018 * Math.sin(q.z * 9 + q.x * 5)); } });
    const stock = v3(0.01 * k, 0.155 * k, 0.006 * k); sweep(m('main'), [B.clone().add(v3(-0.05, 0.01, 0.1).multiplyScalar(k)), v3(0.05 * k, 0.21 * k, -0.02 * k), stock.clone().add(v3(0.004, 0.02, -0.004))], (f) => k * lerp(0.056, 0.02, f), sk, { cols: 12, caps: true });
    // the chanter, with its holes and its foot
    const top = stock.clone(), foot = v3(0, -0.2 * k, 0.006 * k); pipe([top, v3(0, 0.05 * k, 0), foot], (f) => 0.0086 + 0.0022 * f); ring(top, foot, 0.02, 0.0155); ring(top, foot, 0.985, 0.019); for (let i = 0; i < 7; i++) lathe(m('trim'), [[0.0026, 0], [0, 0.0004]], along(v3(0, (0.1 - i * 0.026) * k, 0.0102 * k), v3(0, 0, 1)), sk, { cols: 7 });
    // the pipe to the mouth
    const s0 = B.clone().add(v3(-0.045, 0.07, 0.05).multiplyScalar(k)); pipe([s0, s0.clone().lerp(M, 0.5).add(v3(0, 0.004, 0.004)), M], (f) => 0.0105 - 0.004 * f); ring(s0, M, 0.22, 0.0155); lathe(m('trim'), [[0.0068 * k, -0.03], [0.0062 * k, -0.002], [0.0072 * k, 0], [0.003, 0]], along(M, M.clone().sub(s0).normalize()), sk, { cols: 10 });
    // the drones, back over the shoulder: one long, two short
    const base = B.clone().add(v3(0.012, 0.075, -0.04).multiplyScalar(k)); [0, 1, 2].forEach((i) => { if (worn >= 3 && i === 2) return; const L = i ? 0.42 : 0.7, a = base.clone().add(v3(0.0 + i * 0.012, 0, -i * 0.032).multiplyScalar(k)), d = v3(0.1 + 0.14 * i, 0.94, -0.36 - 0.05 * i).normalize(), b = a.clone().addScaledVector(d, L * k); pipe([a, a.clone().lerp(b, 0.36)], () => 0.0135); pipe([a.clone().lerp(b, 0.34), b], () => 0.0095); for (const f of i ? [0.1, 0.36, 0.7] : [0.06, 0.3, 0.56, 0.62]) ring(a, b, f, 0.0185); lathe(m('pipe'), [[0.0095 * k, -0.05], [0.0165 * k, -0.03], [0.019 * k, -0.01], [0.016 * k, 0], [0.006, 0]], along(b, d), sk, { cols: 12 }); lathe(m('trim'), [[0.0172 * k, -0.004], [0.0195 * k, 0], [0.017 * k, 0.005], [0.007, 0.0052]], along(b, d), sk, { cols: 12 }); });
    // a cord slung from drone to drone, tassels
    const c = (i: number, f: number) => { const L = i ? 0.42 : 0.7; return base.clone().add(v3(i * 0.012, 0, -i * 0.032).multiplyScalar(k)).addScaledVector(v3(0.1 + 0.14 * i, 0.94, -0.36 - 0.05 * i).normalize(), L * f * k); }, c0 = c(0, 0.45), c1 = c(1, 0.62), c2 = c(2, 0.62), sag = (a: Vector3, b: Vector3) => a.clone().lerp(b, 0.5).add(v3(0, -0.06, 0.006)); if (worn < 3) { sweep(m('cord'), [c0, sag(c0, c1), c1, sag(c1, c2), c2], 0.0036, sk, { cols: 6, caps: true }); for (const p of [c0, c2]) { sweep(m('cord'), [p, p.clone().add(v3(0.004, -0.06, 0.012))], 0.003, sk, { cols: 5 }); lathe(m('cord'), [[0, -0.05], [0.012, -0.05], [0.0095, -0.01], [0.004, 0]], xf([p.x + 0.004, p.y - 0.058, p.z + 0.012]), sk, { cols: 9 }); } }
  },
  spots: ({ body: k }) => ({ mouth: BAGPIPES.mouth.map((x) => x * k) as [number, number, number], other: [0, BAGPIPES.other * k, 0] as [number, number, number] }),
});

/** The accordion shut: how far the two hands are apart, and how much further when it is drawn out. */
export const ACCORDION = { apart: 0.3, drawn: 0.24 };
reg({
  id: 'accordion',
  label: 'Accordion',
  about: 'A squeeze-box before the chest: this hand at the keys of its right end, the other through the strap of its left end 30 cm to the left (+X), a bellows of twelve folds between them that opens 24 cm further (`bellows`). `PlayAccordion`.',
  kind: 'toy',
  ...filed('steam-modern europe | frontier wasteland'),
  channels: { main: { label: 'Case', color: '#a8242c', kind: 'plastic' }, trim: { label: 'Metal', color: '#d9b45a', kind: 'metal' }, bellows: { label: 'Bellows', color: '#23211f', kind: 'leather' }, second: { label: 'Corners of the folds', color: '#d8cfb8', kind: 'plastic' }, key: { label: 'Keys', color: '#f2eee0', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.03,
  wide: true,
  moves: { bellows: { about: 'the left end, drawn out with the folds after it', at: [ACCORDION.apart, 0, 0.02], shift: (_ch: string, p: Vector3, out: Vector3) => { out.set(ACCORDION.drawn * Math.min(1, Math.max(0, (p.x - 0.085) / (ACCORDION.apart - 0.1 - 0.085))), 0, 0); } } },
  build({ m, sk, worn }) {
    // (its front is ahead, +Z; the hands are behind the ends: the case is before the fist)
    const A = ACCORDION.apart, H = 0.15, D = 0.075, Z = 0.075, X0 = 0.03, X1 = 0.085, E0 = A - 0.1, E1 = A - 0.045; const corner = (sink: ReturnType<typeof m>, x0: number, x1: number, h: number, d: number) => ball(sink, xf([(x0 + x1) / 2, 0, Z], [0, 0, 0], [(x1 - x0) / 2, h, d]), sk, { rows: 10, cols: 24, warp: (q) => { q.x = Math.sign(q.x) * Math.abs(q.x) ** 0.22; q.y = Math.sign(q.y) * Math.abs(q.y) ** 0.3; q.z = Math.sign(q.z) * Math.abs(q.z) ** 0.3; } });
    corner(m('main'), X0, X1, H, D); corner(m('main'), E0, E1, H, D); for (const x of [X0 + 0.02, E1 - 0.02]) for (const y of [-0.07, 0, 0.07]) { box(m('trim'), xf([x, y, Z + D + 0.0008]), [0.026, 0.042, 0.002], sk); for (let i = 0; i < 3; i++) box(m('bellows'), xf([x, y + (i - 1) * 0.012, Z + D + 0.0022]), [0.02, 0.004, 0.001], sk); }
    // the folds
    const N = 12; for (let i = 0; i < N; i++) { const x = lerp(X1, E0, (i + 0.5) / N), w = (E0 - X1) / N, big = i % 2 === 0; box(m('bellows'), xf([x, 0, Z]), [w * 1.02, (H - (big ? 0.008 : 0.02)) * 2, (D - (big ? 0.006 : 0.018)) * 2], sk); if (big && !(worn >= 2 && i === 4)) for (const sy of [1, -1]) for (const sz of [1, -1]) box(m('second'), xf([x, sy * (H - 0.012), Z + sz * (D - 0.009)]), [w * 0.7, 0.014, 0.012], sk); }
    // keys on the right end, beside the fist; buttons on the left; straps
    for (let i = 0; i < 14; i++) if (!(worn >= 3 && i === 5)) { box(m('key'), xf([X0 - 0.016, lerp(H - 0.014, -H + 0.014, i / 13), Z + 0.03]), [0.034, 0.0185, 0.052], sk); if (![2, 6, 9, 13].includes(i)) box(m('bellows'), xf([X0 - 0.021, lerp(H - 0.014, -H + 0.014, (i + 0.5) / 13), Z + 0.016]), [0.036, 0.0095, 0.032], sk); } rod(m('main'), sk, 0.012, -0.07, 0.07, { segs: 8 }); for (const y of [-0.066, 0.066]) sweep(m('main'), [v3(0, y, 0), v3(X0 + 0.004, y, 0.02)], 0.0095, sk, { cols: 7, caps: true });
    for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) ball(m('key'), xf([E1 + 0.001, lerp(0.09, -0.09, i / 8) + r * 0.006, Z + 0.036 - r * 0.02]).multiply(round(0.0062)), sk, { rows: 4, cols: 7 }); sweep(m('bellows'), [v3(E1 - 0.002, 0.12, Z - 0.05), v3(A + 0.022, 0.06, Z - 0.06), v3(A + 0.026, 0, Z - 0.062), v3(A + 0.022, -0.06, Z - 0.06), v3(E1 - 0.002, -0.12, Z - 0.05)], (): [number, number] => [0.017, 0.003], sk, { cols: 6, up: v3(0, 0, 1), caps: true });
  },
  spots: () => ({ other: [ACCORDION.apart, 0, 0] as [number, number, number] }),
});

reg({
  id: 'hoop',
  label: 'Hoop',
  about: 'A wooden hoop 76 cm across, held by its top in the fist, the rest of it hanging (+Z): bowled down a street with a stick, or round the middle in another century. `CarryHung`, `Throw`.',
  kind: 'toy',
  ...filed('ancient medieval-modern'),
  channels: { main: { label: 'Hoop', color: '#c08a4a', kind: 'plastic' }, trim: { label: 'Bands', color: '#b5382e', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.026,
  hangs: true,
  build({ m, sk, worn }) {
    const R = 0.38, C = circle(0, R, R, 64).map(([y, z]) => v3(0, y, z)), n = worn >= 3 ? 60 : 64; sweep(m('main'), C.slice(0, n), (): [number, number] => [0.0125, 0.0085], sk, { cols: 8, closed: n === 64, caps: n < 64, up: v3(1, 0, 0) });
    for (let i = 0; i < 8; i++) { const k = i * 8 + 4, P = [C[(k + 63) % 64], C[k], C[(k + 1) % 64]]; if (k < n) sweep(m('trim'), P, (): [number, number] => [0.0135, 0.0095], sk, { cols: 8, up: v3(1, 0, 0) }); }
  },
});

/** The skipping rope: how far the two fists are apart, and how far the rope reaches from the line between them. */
export const SKIPROPE = { apart: 0.84, reach: 1.03 };
reg({
  id: 'skippingrope',
  label: 'Skipping rope',
  about: 'Two turned handles and a rope between them that goes round and round (`rope` is one turn of it): this handle in the right fist with its rope\'s end out past the thumb, the other 84 cm to the left (-Y), and the rope from both under the feet and over the head of whoever skips, as tall as they are (`body`). `SkipRope`.',
  kind: 'toy',
  ...filed('sail-modern'),
  channels: { main: { label: 'Handles', color: '#b5382e', kind: 'plastic' }, trim: { label: 'Rings', color: '#ece4cf', kind: 'plastic' }, rope: { label: 'Rope', color: '#dccaa0', kind: 'straw' } },
  grip: 'handle',
  thick: 0.027,
  moves: { rope: { about: 'the rope, once round: from under the feet up behind, over the head and down before', at: [0, 0, 0], turn: [0, -360, 0] } },
  build({ m, part, sk, body: k, worn }) {
    // the line of the fists is Y, the knuckles ahead: the rope hangs along -X from it, which is down then
    const A = SKIPROPE.apart * k, D = SKIPROPE.reach * k, K = part('rope');
    for (const s of [0, 1]) { const M = s ? xf([0, -A, 0], [Math.PI, 0, 0]) : new Matrix4(); lathe(m('main'), [[0, -0.075], [0.0115, -0.074], [0.0145, -0.062], [0.0118, -0.04], [0.0135, 0], [0.0125, 0.04], [0.0095, 0.062], [0.0098, 0.07], [0, 0.071]], M, sk, { cols: 12 }); for (const y of [-0.052, 0.054]) lathe(m('trim'), [[0.011, y - 0.004], [0.0145, y - 0.002], [0.0145, y + 0.002], [0.011, y + 0.004]], M, sk, { cols: 12 }); }
    // out from the handles, round in a wide bow, and flat along the ground
    const n = 48, H = A / 2 + 0.07, P = Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI, c = Math.cos(a), w = Math.sin(a), out = 0.075 * k * Math.sin(Math.PI * Math.min(1, w * 1.15)); return v3(-D * w ** 0.62, -A / 2 + Math.sign(c) * (H * Math.abs(c) ** 0.7 + out * Math.min(1, Math.abs(c) * 3)), 0); }); sweep(K('rope'), P, worn >= 2 ? 0.0042 : 0.0048, sk, { cols: 6, caps: true });
  },
});

reg({
  id: 'kite',
  label: 'Kite',
  about: 'A paper kite of two colours 80 cm high with a tail of bows, up in the wind on its line: a reel in the fist, the kite 2.25 m over it and 1.85 m ahead. For one that is really flown the line is the game\'s: this is one just let up. `FlyKite`.',
  kind: 'toy',
  ...filed('ancient medieval eastasia | sail-modern'),
  channels: { main: { label: 'Paper', color: '#d8402f', kind: 'cloth' }, second: { label: 'Second colour', color: '#f0c43a', kind: 'cloth' }, wood: { label: 'Sticks & reel', color: '#a5804f', kind: 'plastic' }, line: { label: 'Line', color: '#f2efe4', kind: 'straw', ink: false } },
  grip: 'handle',
  thick: 0.026,
  moves: { kite: { about: 'the kite on its line, slipping to one side and dipping', at: [0, 0.03, 0.012], turn: [5, 0, 9] } },
  build({ m, part, sk, worn }) {
    rod(m('wood'), sk, 0.0115, -0.085, 0.085); for (const y of [-0.052, 0.052]) box(m('wood'), xf([0, y, 0]), [0.034, 0.006, 0.034], sk); for (let i = 0; i < 5; i++) rod(m('line'), sk, 0.0135 + 0.001 * Math.sin(i), -0.045 + i * 0.019, -0.031 + i * 0.019, { segs: 10 });
    const K = part('kite'), O = v3(0, 2.25, 1.85), n = O.clone().multiplyScalar(-1).normalize(), up = v3(0, 0.62, -0.78).normalize(), x = new Vector3().crossVectors(up, n).normalize(), y = new Vector3().crossVectors(n, x), M = new Matrix4().makeBasis(x, y, n).setPosition(O), P = (a: number, b: number, c = 0) => v3(a, b, c).applyMatrix4(M);
    sweep(K('line'), [v3(0, 0.03, 0.012), v3(0, 0.62, 0.62), v3(0, 1.4, 1.24), P(0, -0.02, 0.13)], 0.0014, sk, { cols: 4 }); for (const b of [0.2, -0.3]) sweep(K('line'), [P(0, -0.02, 0.13), P(0, b, 0.006)], 0.0012, sk, { cols: 4 });
    const q: [number, number][] = [[0, 0.36], [0.3, 0.1], [0, -0.44], [-0.3, 0.1]]; for (let i = 0; i < 4; i++) { if (worn >= 3 && i === 1) continue; const a = q[i], b = q[(i + 1) % 4]; cut(K(i % 2 ? 'second' : 'main'), sk, [[0, 0.1], a, b], 0.003, { m: M }); }
    sweep(K('wood'), [P(0, 0.37, -0.006), P(0, -0.45, -0.006)], 0.0048, sk, { cols: 6, caps: true }); sweep(K('wood'), [P(-0.31, 0.1, -0.006), P(0, 0.1, -0.026), P(0.31, 0.1, -0.006)], 0.0044, sk, { cols: 6, caps: true });
    // (the tail hangs from the kite and drifts a little down the wind)
    const tail = Array.from({ length: 22 }, (_, i) => { const f = i / 21; return P(0.09 * Math.sin(f * 9) * f, -0.44, -0.008).add(v3(0, -0.72 * f, 0.26 * f - 0.1 * f * f)); }); sweep(K('line'), tail, 0.0026, sk, { cols: 5, caps: true }); for (let i = 3; i < (worn >= 2 ? 12 : 21); i += 3) for (const s of [1, -1]) { const p = tail[i]; cut(K(i % 2 ? 'second' : 'main'), sk, [[0, 0], [s * 0.045, 0.022], [s * 0.045, -0.022]], 0.003, { m: new Matrix4().makeBasis(x, y, n).setPosition(p) }); }
  },
});

reg({
  id: 'discus',
  label: 'Discus',
  about: 'A disc of wood with a bronze rim and a bronze heart, 22 cm across, flat against the palm with the last joints of the fingers over its edge. `Throw`; `Give`.',
  kind: 'toy',
  ...filed('ancient | modern scifi'),
  channels: { main: { label: 'Wood', color: '#8a5a34', kind: 'plastic' }, metal: { label: 'Rim & heart', color: '#b08a45', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = onPalm(), D = lie.clone().multiply(xf([0.0, 0.028, 0.0], [90 * DEG, 0, 0])), R = 0.11, T = 0.017; lathe(m('main'), [[0.028, 0.004], [0.03, 0.002], [R - 0.012, T * 0.42], [R - 0.012, T * 1.58], [0.03, T * 2 - 0.002], [0.028, T * 2 - 0.004]], D, sk, { cols: 32 }); lathe(m('metal'), [[R - 0.014, T * 0.4], [R - 0.003, T * 0.6], [R, T], [R - 0.003, T * 1.4], [R - 0.014, T * 1.6]], D, sk, { cols: 32 });
    lathe(m('metal'), [[0, 0], [0.027, 0.001], [0.0295, 0.004], [0.0295, T * 2 - 0.004], [0.027, T * 2 - 0.001], [0, T * 2]], D, sk, { cols: 20 }); if (worn >= 2) box(m('metal'), D.clone().multiply(xf([0.06, T * 1.78, 0.02], [0, 0.6, 0])), [0.05, 0.0014, 0.002], sk);
  },
});

reg({
  id: 'surfboard',
  label: 'Surfboard',
  about: 'A board of 1.9 m under the arm: the fingers are round its lower edge and it stands up from them on edge between the arm and the ribs (it hangs in the hand, +Z to the ground), its nose ahead (+Y), three fins behind. `CarryHung`; stood in the sand by the towel.',
  kind: 'load',
  ...filed('modern southseas | medieval scifi'),
  channels: { main: { label: 'Board', color: '#f2efe4', kind: 'plastic' }, stripe: { label: 'Stripe', color: '#e06a3a', kind: 'plastic' }, dark: { label: 'Fins & pad', color: '#2a3a44', kind: 'rubber' } },
  grip: 'handle',
  thick: 0.036,
  hangs: true,
  build({ m, sk, body: k, worn }) {
    // (its breadth goes up from the hand, -Z; its deck is to the arm, its underside to the body, +X)
    const L = 1.9, W = 0.235 * k, T = 0.026, X = 0.012, half = (f: number) => W * Math.max(0.03, Math.sin(Math.PI * Math.min(1, 0.05 + f * 0.93) ** 0.86)) ** 0.6, deep = (f: number) => T * Math.max(0.1, Math.sin(Math.PI * Math.min(1, 0.05 + f * 0.93))) ** 0.45;
    const n = 26, at = (f: number, o = 0) => v3(X + o + 0.05 * Math.max(0, f - 0.62) ** 2, lerp(-L * 0.44, L * 0.56, f), 0.016 - W), P = Array.from({ length: n + 1 }, (_, i) => at(i / n));
    sweep(m('main'), P, (f): [number, number] => [half(f), deep(f)], sk, { cols: 16, caps: true, up: v3(1, 0, 0) }); sweep(m('stripe'), P.slice(1, n), (f): [number, number] => [0.024, deep(0.04 + f * 0.92) + 0.0012], sk, { cols: 8, caps: true, up: v3(1, 0, 0) });
    if (worn < 3) for (const s of [-1, 0, 1]) cut(m('dark'), sk, [[0, 0], [0.1, 0], [0.028, 0.085], [-0.028, 0.105]], 0.007, { m: new Matrix4().makeBasis(v3(0, 1, 0), v3(1, 0, 0), v3(0, 0, -1)).setPosition(X + T * 0.62, -L * 0.44 + (s ? 0.24 : 0.12), 0.016 - W + s * 0.13 * k) }); const pad = at(0.2, -T * 0.94); box(m('dark'), xf(pad.toArray()), [0.005, 0.26, 0.24 * k], sk);
  },
});

reg({
  id: 'stopwatch',
  label: 'Stopwatch',
  about: 'A round steel stopwatch in the palm with its face up, a crown and a button over its top under the thumb, a hand that runs (`hand` is a minute) and a cord round the wrist. `CheckWatch`, `PressButton`.',
  kind: 'device',
  ...filed('steam-modern'),
  channels: { main: { label: 'Case', color: '#c2c7cb', kind: 'metal' }, face: { label: 'Dial', color: '#f6f3e8' }, lines: { label: 'Marks', color: '#1d1a17' }, hand: { label: 'Hand', color: '#c8241f', kind: 'metal' }, cord: { label: 'Cord', color: '#24262a', kind: 'straw' } },
  grip: 'item',
  moves: { hand: { about: 'the hand, once round', at: [0.0, 0.028, 0.012], turn: [0, 0, -360] } },
  build({ m, part, sk, worn }) {
    const C = v3(0.0, 0.028, 0), D = xf(C.toArray(), [90 * DEG, 0, 0]), R = 0.0265, put = (a: number, r: number, z: number) => xf([C.x + r * Math.sin(a), C.y + r * Math.cos(a), z], [0, 0, -a]); lathe(m('main'), [[0, -0.006], [R - 0.003, -0.006], [R, -0.002], [R, 0.009], [R - 0.0025, 0.0125], [R - 0.0035, 0.009], [0, 0.009]], D, sk, { cols: 28 }); lathe(m('face'), [[R - 0.0036, 0.0098], [0, 0.0098]], D, sk, { cols: 26 });
    for (let i = 0; i < 12; i++) box(m('lines'), put((i / 12) * TAU, R - 0.0075, 0.0102), [i % 3 ? 0.0009 : 0.0018, i % 3 ? 0.0035 : 0.0055, 0.0006], sk); lathe(m('lines'), [[0.0062, 0.0101], [0.0068, 0.0104], [0.0062, 0.0106]], xf([C.x, C.y + 0.0105, 0], [90 * DEG, 0, 0]), sk, { cols: 14 });
    const K = part('hand'); box(K('hand'), xf([C.x, C.y + 0.007, 0.0112]), [0.0011, 0.022, 0.0007], sk); cyl(K('hand'), xf([C.x, C.y, 0.0112], [90 * DEG, 0, 0]), 0.0018, 0.0018, 0.0012, sk, 9);
    rod(m('main'), sk, 0.0038, C.y + R - 0.001, C.y + R + 0.008); rod(m('main'), sk, 0.0062, C.y + R + 0.007, C.y + R + 0.014); if (worn < 3) { const p = put(0.72, R + 0.004, 0.002); box(m('main'), p, [0.006, 0.01, 0.005], sk); } sweep(m('main'), arc(C.x, C.y + R + 0.015, 0.008, -20, 200, 12).map(([x, y]) => v3(x, y, 0.001)), 0.0015, sk, { cols: 5 });
    sweep(m('cord'), [v3(0, C.y + R + 0.022, 0.001), v3(0.03, C.y + R + 0.012, 0.01), v3(0.045, C.y - 0.01, 0.006), v3(0.036, C.y - 0.06, -0.012), v3(0.02, C.y - 0.09, -0.03)], 0.0016, sk, { cols: 5, caps: true });
  },
});

reg({
  id: 'puppet',
  label: 'String puppet',
  about: 'A small gentleman in a red coat on nine strings: a cross of wood in the fist, and he 52 cm under it (he hangs, +Z), with joints at the shoulders, hips and knees; one leg and one arm are drawn up when the cross is tipped (`step`). `Shake`, `Give`; `Bow` for the one who works him.',
  kind: 'toy',
  ...filed('medieval-modern | fantasy horror'),
  channels: { main: { label: 'Coat', color: '#b5302a', kind: 'cloth' }, second: { label: 'Breeches', color: '#2f3f5a', kind: 'cloth' }, wood: { label: 'Wood', color: '#e0b88a', kind: 'plastic' }, dark: { label: 'Hat, shoes & eyes', color: '#1f1a1c', kind: 'felt' }, cord: { label: 'Strings', color: '#ece6d6', kind: 'straw', ink: false } },
  grip: 'handle',
  thick: 0.024,
  hangs: true,
  moves: { step: { about: 'his left leg and right arm, lifted', at: [0.02, 0, 0.36], turn: [46, 0, 0] } },
  build({ m, part, sk, worn }) {
    // he is built standing, 64 cm under the fist to his soles, his face to where the thumb points off (+Y)
    const D = under(0.64).multiply(xf([0, 0, 0], [0, Math.PI, 0])), S = part('step'), at = (x: number, y: number, z: number) => v3(x, y, z).applyMatrix4(D), B = (sink: ReturnType<typeof m>, p: [number, number, number], r: [number, number, number]) => ball(sink, D.clone().multiply(xf(p, [0, 0, 0], r)), sk, { rows: 8, cols: 12 }), L = (sink: ReturnType<typeof m>, a: [number, number, number], b: [number, number, number], r0: number, r1 = r0) => sweep(sink, [at(...a), at(...b)], (f) => lerp(r0, r1, f), sk, { cols: 8, caps: true });
    B(m('wood'), [0, 0.31, 0.004], [0.026, 0.031, 0.027]); B(m('wood'), [0, 0.308, 0.032], [0.005, 0.005, 0.009]); for (const s of [1, -1]) B(m('dark'), [s * 0.0105, 0.316, 0.0275], [0.0038, 0.0045, 0.003]); L(m('wood'), [0, 0.286, 0], [0, 0.262, 0], 0.0095); lathe(m('dark'), [[0.035, 0.328], [0.036, 0.331], [0.021, 0.334], [0.0195, 0.368], [0, 0.37]], D, sk, { cols: 16 });
    lathe(m('main'), [[0, 0.268], [0.021, 0.266], [0.034, 0.254], [0.031, 0.21], [0.034, 0.18], [0.044, 0.14], [0.03, 0.142], [0, 0.17]], D.clone().multiply(xf([0, 0, 0], [0, 0, 0], [1, 1, 0.72])), sk, { cols: 16 }); for (let i = 0; i < 3; i++) B(m('wood'), [0, 0.245 - i * 0.018, 0.0245], [0.003, 0.003, 0.002]);
    // limbs of two pieces with a gap at the joint, those that lift are in `step`
    for (const s of [1, -1]) { const leg = s > 0 ? S : m, arm = s < 0 ? S : m, a = (c: string) => (leg === m ? m(c) : S(c)), b = (c: string) => (arm === m ? m(c) : S(c)); L(a('second'), [s * 0.0175, 0.158, 0], [s * 0.019, 0.096, 0.002], 0.0125, 0.0105); L(a('wood'), [s * 0.019, 0.088, 0.002], [s * 0.02, 0.022, 0], 0.0075, 0.0065); B(a('dark'), [s * 0.02, 0.012, 0.009], [0.0105, 0.0095, 0.0195]); L(b('main'), [s * 0.036, 0.252, 0], [s * 0.054, 0.206, 0.002], 0.0105, 0.0092); if (!(worn >= 3 && s > 0)) { L(b('main'), [s * 0.055, 0.2, 0.003], [s * 0.056, 0.16, 0.012], 0.0088, 0.0092); B(b('wood'), [s * 0.056, 0.15, 0.015], [0.0085, 0.0105, 0.0085]); } }
    // the cross: one bar in the fist (it lies along it), one across it; and the strings
    rod(m('wood'), sk, 0.0115, -0.1, 0.12, { segs: 8 }); sweep(m('wood'), [v3(-0.1, 0.085, 0.004), v3(0.1, 0.085, 0.004)], 0.0082, sk, { cols: 7, caps: true }); const string = (a: Vector3, b: Vector3) => sweep(m('cord'), [a, a.clone().lerp(b, 0.5), b], 0.0009, sk, { cols: 4 });
    for (const s of [1, -1]) { string(v3(s * 0.096, 0.085, 0.01), at(-s * 0.019, 0.094, 0.012)); string(v3(s * 0.05, 0.085, 0.01), at(-s * 0.056, 0.158, 0.02)); string(v3(s * 0.006, 0.03, 0.012), at(-s * 0.024, 0.326, 0)); } string(v3(0, -0.092, 0.01), at(0, 0.18, -0.026));
  },
});

reg({
  id: 'stickmask',
  label: 'Mask on a stick',
  about: 'A half mask with gold round the eyes and a fan of feathers, on a rod held at its lower end: the mask stands 24 cm over the fist to one side, so that it comes before the face and goes away again when one is asked to dance. `Bless`, `HoldTorch`; `FanSelf`, half before the face.',
  kind: 'token',
  ...filed('renaissance-steam europe | modern fantasy horror'),
  channels: { main: { label: 'Mask', color: '#2f3a6a', kind: 'felt' }, trim: { label: 'Gold', color: '#d9b45a', kind: 'metal' }, feather: { label: 'Feathers', color: '#2f7f86', kind: 'felt' }, wood: { label: 'Rod', color: '#1f1a18', kind: 'plastic' }, gem: { label: 'Stone', color: '#d0304a', kind: 'glass' } },
  grip: 'handle',
  thick: 0.02,
  build({ m, sk, worn }) {
    rod(m('wood'), sk, 0.0062, -0.1, 0.235, { segs: 9 }); for (const y of [-0.1, 0.06]) lathe(m('trim'), [[0, y - 0.006], [0.0085, y - 0.004], [0.0085, y + 0.004], [0, y + 0.006]], FLAT, sk, { cols: 10 });
    // the mask: a curved band with two eyes left out of it, built of strips over, under and between them
    const C = v3(0.066, 0.25, 0.006), W = 0.078, at = (x: number, y: number, o: number) => v3(C.x + x, C.y + y, C.z + o - 2.6 * x * x), top = (x: number) => 0.036 + 0.02 * smoothstep(0.02, 0.07, Math.abs(x)) - 0.012 * Math.exp(-((x / 0.014) ** 2)), low = (x: number) => -0.036 + 0.03 * smoothstep(0.045, 0.078, Math.abs(x)) + 0.02 * Math.exp(-((x / 0.013) ** 2)), eye = (x: number) => { const d = (Math.abs(x) - 0.034) / 0.0205; return d * d < 1 ? 0.0115 * Math.sqrt(1 - d * d) : 0; };
    for (const back of [false, true]) for (const half of [1, -1]) sheet(m('main'), 5, 40, (u, v, q) => { const x = lerp(-W, W, back ? 1 - u : u), e = eye(x), a = half > 0 ? e : low(x), b = half > 0 ? top(x) : -e; q.copy(at(x, lerp(a, b, v), back ? -0.0016 : 0.0016)); }, () => sk, v3(0, 0, back ? -1 : 1));
    for (const s of [1, -1]) sweep(m('trim'), circle(0, 0, 1, 22).map(([a, b]) => at(s * 0.034 + a * 0.021, b * 0.012, 0.002)), 0.0019, sk, { cols: 5, closed: true }); sweep(m('trim'), Array.from({ length: 25 }, (_, i) => { const x = lerp(-W, W, i / 24); return at(x, top(x), 0.001); }), 0.0019, sk, { cols: 5, caps: true }); sweep(m('trim'), Array.from({ length: 25 }, (_, i) => { const x = lerp(-W, W, i / 24); return at(x, low(x), 0.001); }), 0.0019, sk, { cols: 5, caps: true });
    for (let i = 0; i < 7; i++) { if (worn >= 2 && (i === 1 || (worn >= 3 && i === 4))) continue; const a = (i - 3) * 0.24, M = xf([C.x + 0.01 * (i - 3), C.y + 0.032, C.z - 0.0035 - 0.001 * Math.abs(i - 3)], [-0.08, 0, -a]), h = 0.125 - 0.012 * Math.abs(i - 3); cut(m('feather'), sk, [[-0.003, 0], [0.003, 0], [0.013, h * 0.45], [0.0135, h * 0.75], [0, h], [-0.0135, h * 0.75], [-0.013, h * 0.45]], 0.0018, { m: M }); ball(m('trim'), M.clone().multiply(xf([0, h * 0.76, 0.0012], [0, 0, 0], [0.0068, 0.0095, 0.0014])), sk, { rows: 4, cols: 9 }); }
    ball(m('gem'), xf(at(0, 0.03, 0.004).toArray(), [0, 0, 0], [0.0068, 0.0092, 0.005]), sk, { rows: 5, cols: 9 });
  },
});

// ------------------------------------------------------------------------------------------------ medicine and learning

reg({
  id: 'leechjar',
  label: 'Leech jar',
  about: 'A white pharmacy jar with holes in its lid and a word round it in gold, and somebody dark who has found the way up to the rim: held round its foot. `Give`, `Take`, `Examine`.',
  kind: 'vessel',
  ...filed('medieval-steam europe | horror'),
  channels: { main: { label: 'Glaze', color: '#efece0', kind: 'plastic' }, trim: { label: 'Gold & letters', color: '#c99a3a', kind: 'metal' }, dark: { label: 'Holes', color: '#1d1a17', kind: 'felt' }, leech: { label: 'Leech', color: '#3a3024', kind: 'leather' } },
  grip: 'handle',
  thick: 0.058,
  build({ m, sk, worn }) {
    lathe(m('main'), [[0, -0.05], [0.034, -0.05], [0.036, -0.045], [0.029, -0.036], [0.029, 0.03], [0.042, 0.055], [0.05, 0.085], [0.05, 0.12], [0.044, 0.136], [0.046, 0.142], [0.041, 0.143]], FLAT, sk, { cols: 26 }); if (worn < 3) { lathe(m('main'), [[0.047, 0.142], [0.047, 0.148], [0.036, 0.158], [0.012, 0.166], [0.0085, 0.171], [0.012, 0.179], [0.008, 0.185], [0, 0.186]], FLAT, sk, { cols: 26 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; lathe(m('dark'), [[0.0034, 0], [0, 0.0006]], along(v3(0.029 * Math.cos(a), 0.1605, 0.029 * Math.sin(a)), v3(0.42 * Math.cos(a), 0.9, 0.42 * Math.sin(a)).normalize()), sk, { cols: 8 }); } }
    for (const y of [-0.042, 0.066, 0.13]) lathe(m('trim'), [[y > 0.1 ? 0.0462 : y > 0 ? 0.0462 : 0.0342, y - 0.002], [y > 0.1 ? 0.0488 : y > 0 ? 0.0486 : 0.036, y], [y > 0.1 ? 0.0452 : y > 0 ? 0.0482 : 0.033, y + 0.002]], FLAT, sk, { cols: 26 }); for (let i = 0; i < 7; i++) { const a = 90 * DEG + (3 - i) * 0.19; box(m('trim'), xf([0.0502 * Math.cos(a), 0.1, 0.0502 * Math.sin(a)], [0, 90 * DEG - a, 0]), [i % 3 ? 0.0034 : 0.0062, 0.016, 0.0014], sk); }
    sweep(m('leech'), [v3(0.022, 0.092, 0.047), v3(0.032, 0.115, 0.0405), v3(0.03, 0.134, 0.0365), v3(0.026, 0.148, 0.041), v3(0.018, 0.155, 0.05)], (f) => 0.0058 * Math.sin(Math.PI * (0.16 + 0.76 * f)) ** 0.7, sk, { cols: 8, caps: true });
  },
});

reg({
  id: 'bonesaw',
  label: 'Bone saw',
  about: 'A surgeon\'s saw: a turned ebony handle in the fist like that of a pistol, a deep steel frame and a fine blade 24 cm long out ahead (+Z), its teeth down. It was clean when they started. `Saw`.',
  kind: 'tool',
  ...filed('sail steam machine | horror wasteland'),
  channels: { main: { label: 'Handle', color: '#241c1a', kind: 'plastic' }, metal: { label: 'Frame', color: '#aab2b8', kind: 'metal' }, blade: { label: 'Blade', color: '#d3d9dc', kind: 'metal' }, blood: { label: 'Stains', color: '#7a1a18', kind: 'felt' } },
  grip: 'handle',
  thick: [0.027, 0.034],
  build({ m, sk, hand, worn }) {
    sweep(m('main'), [v3(0, -0.07, 0.024), v3(0, -0.05, 0.004), v3(0, -0.01, -0.002), v3(0, 0.035, 0.002), v3(0, 0.062, 0.03)], (f): [number, number] => [0.0132 * hand * (1.1 - 0.15 * f), 0.017 * (1.08 - 0.12 * f)], sk, { cols: 10, caps: true, up: v3(1, 0, 0) }); lathe(m('metal'), [[0.0135, -0.012], [0.0165, -0.006], [0.0165, 0.006], [0.012, 0.012]], along(v3(0, 0.058, 0.036), v3(0, 0.3, 1).normalize()), sk, { cols: 12 });
    const z0 = 0.05, z1 = 0.31, y0 = -0.012, y1 = 0.092; sweep(m('metal'), [v3(0, y0 - 0.004, z0), v3(0, 0.05, z0 - 0.002), v3(0, y1, z0 + 0.016), v3(0, y1 + 0.008, (z0 + z1) / 2), v3(0, y1 - 0.004, z1 - 0.012), v3(0, 0.05, z1), v3(0, y0 - 0.004, z1)], (): [number, number] => [0.0042, 0.0062], sk, { cols: 7, caps: true, up: v3(1, 0, 0) });
    box(m('blade'), xf([0, y0 + 0.004, (z0 + z1) / 2]), [0.0014, 0.016, z1 - z0], sk); for (let i = 0; i < 34; i++) if (!(worn >= 2 && i % 11 === 5)) cut(m('blade'), sk, [[z0 + 0.008 + i * 0.0072, y0 - 0.003], [z0 + 0.0152 + i * 0.0072, y0 - 0.003], [z0 + 0.0135 + i * 0.0072, y0 - 0.0085]], 0.0014, { m: EDGE }); for (const z of [z0, z1]) cyl(m('metal'), xf([0, y0 + 0.004, z], [0, 0, 90 * DEG]), 0.0078, 0.0078, 0.013, sk, 10);
    if (worn >= 1) for (const [z, l] of [[0.12, 0.05], [0.2, 0.03]]) box(m('blood'), xf([0, y0 + 0.001, z]), [0.002, 0.011, l], sk);
  },
});

reg({
  id: 'armillary',
  label: 'Armillary sphere',
  about: 'The heavens in brass rings about a small earth, on a turned foot in the fist: a broad band with marks for the horizon, a meridian, two circles that turn (`heavens`), and an arrow through all of it, 24 cm across. `Examine`; `Give`, `Take`.',
  kind: 'token',
  ...filed('ancient medieval-steam | mideast eastasia fantasy'),
  channels: { main: { label: 'Rings', color: '#c99a3a', kind: 'metal' }, dark: { label: 'Marks & foot', color: '#4a2f1a', kind: 'plastic' }, earth: { label: 'Earth', color: '#3f6f9a', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.032,
  moves: { heavens: { about: 'the inner rings, once about the axis', at: [0, 0.225, 0], turn: [0, 360, 0] } },
  build({ m, part, sk, worn }) {
    lathe(m('dark'), [[0, -0.075], [0.044, -0.075], [0.046, -0.068], [0.02, -0.056], [0.0145, -0.04], [0.0165, 0], [0.0135, 0.04], [0.018, 0.07], [0.0105, 0.09], [0, 0.092]], FLAT, sk, { cols: 20 }); const C = xf([0, 0.225, 0]), R = 0.12, ringOf = (sink: ReturnType<typeof m>, M: Matrix4, r: number, w: number, t = 0.0022) => lathe(sink, [[r - t, -w], [r + t, -w], [r + t, w], [r - t, w], [r - t, -w]], M, sk, { cols: 44 });
    // the horizon, borne by four arms; the meridian; the axis at a slant
    ringOf(m('main'), C, R + 0.006, 0.009); for (let i = 0; i < 24; i++) box(m('dark'), C.clone().multiply(xf([0, 0, 0], [0, (i / 24) * TAU, 0])).multiply(xf([0, 0, R + 0.0086])), [0.002, i % 2 ? 0.008 : 0.013, 0.0012], sk); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.785; if (worn >= 3 && i === 1) continue; sweep(m('main'), [v3(0.008 * Math.cos(a), 0.088, 0.008 * Math.sin(a)), v3(0.075 * Math.cos(a), 0.118, 0.075 * Math.sin(a)), v3((R + 0.006) * Math.cos(a), 0.217, (R + 0.006) * Math.sin(a))], 0.0032, sk, { cols: 6, caps: true }); }
    const tilt = C.clone().multiply(xf([0, 0, 0], [0, 0, 24 * DEG])); ringOf(m('main'), tilt.clone().multiply(xf([0, 0, 0], [90 * DEG, 0, 0])), R, 0.0042); sweep(m('main'), inM(tilt, [[0, -R - 0.03, 0], [0, R + 0.032, 0]]), 0.0024, sk, { cols: 6, caps: true }); lathe(m('main'), [[0.0095, 0], [0, 0.026]], tilt.clone().multiply(xf([0, R + 0.03, 0])), sk, { cols: 6 });
    const H = part('heavens'), T = tilt; ringOf(H('main'), T, R - 0.007, 0.0045); ringOf(H('main'), T.clone().multiply(xf([0, 0, 0], [23.5 * DEG, 0, 0])), R - 0.0135, 0.0095); ringOf(H('main'), T.clone().multiply(xf([0, 0, 0], [90 * DEG, 0, 60 * DEG])), R - 0.0195, 0.0028); for (const s of [1, -1]) ringOf(H('main'), T.clone().multiply(xf([0, s * 0.07, 0])), 0.0795, 0.0026);
    ball(m('earth'), tilt.clone().multiply(round(0.0235)), sk, { rows: 10, cols: 14 });
  },
});

reg({
  id: 'globe',
  label: 'Globe',
  about: 'A globe 28 cm across in a brass half ring on a turned foot, its lands from no map there is, a dragon where nobody has been; it turns on its axis (`ball`). It stands on a desk, its front to whoever sits there (-Z). `Point` for a finger.',
  kind: 'stand',
  ...filed('renaissance-modern | fantasy'),
  channels: { main: { label: 'Seas', color: '#5a8ea8', kind: 'plastic' }, land: { label: 'Lands', color: '#c9ab6a', kind: 'felt' }, lines: { label: 'Lines', color: '#3a4a50', kind: 'felt' }, brass: { label: 'Ring', color: '#c99a3a', kind: 'metal' }, wood: { label: 'Foot', color: '#5a3622', kind: 'plastic' } },
  grip: 'item',
  tall: 0.42,
  moves: { ball: { about: 'the globe, once about its axis', at: [0, 0.25, 0.2], turn: [0, 360, 0] } },
  build({ m, part, sk, worn }) {
    const O = xf([0, 0, 0.2]), Y = 0.25, R = 0.14; lathe(m('wood'), [[0, 0], [0.09, 0], [0.094, 0.008], [0.088, 0.018], [0.04, 0.028], [0.018, 0.045], [0.021, 0.062], [0.012, 0.078], [0, 0.08]], O, sk, { cols: 26 }); const C = O.clone().multiply(xf([0, Y, 0], [0, 0, 23 * DEG]));
    sweep(m('brass'), arc(0, 0, R + 0.014, -98, 98, 36).map(([a, b]) => v3(-a, b, 0).applyMatrix4(C)), (): [number, number] => [0.0068, 0.0026], sk, { cols: 6, caps: true, up: v3(0, 0, 1) }); sweep(m('brass'), [v3(0, 0.074, 0.2), v3(-0.02, 0.086, 0.2), v3(-0.052, 0.094, 0.2)], 0.0068, sk, { cols: 8, caps: true }); for (const s of [1, -1]) sweep(m('brass'), inM(C, [[0, s * (R - 0.002), 0], [0, s * (R + 0.02), 0]]), 0.0042, sk, { cols: 7, caps: true });
    const B = part('ball'); ball(B('main'), C.clone().multiply(round(R)), sk, { rows: 22, cols: 34 });
    // lands: patches that lie on the ball, each of an outline of its own; lines round it
    const on = (la: number, lo: number, r: number) => v3(r * Math.cos(la) * Math.sin(lo), r * Math.sin(la), r * Math.cos(la) * Math.cos(lo)).applyMatrix4(C), land = (la0: number, lo0: number, a: number, b: number, s: number) => { const n = 26, m0 = 5; sheet(B('land'), m0, n, (u, v, q) => { const t = u * TAU, k = v * (1 + 0.22 * Math.sin(t * 3 + s) + 0.13 * Math.sin(t * 5 + s * 2)); q.copy(on(la0 + a * k * Math.sin(t), lo0 + (b * k * Math.cos(t)) / Math.max(0.3, Math.cos(la0)), R + 0.0016)); }, () => sk, on(la0, lo0, 1).sub(v3(0, 0, 0).applyMatrix4(C))); };
    for (const [la, lo, a, b, s] of [[0.35, 3.4, 0.42, 0.55, 1], [-0.45, 3.1, 0.34, 0.3, 3], [0.6, 1.5, 0.3, 0.6, 5], [-0.2, 1.4, 0.4, 0.34, 2], [0.1, 5.0, 0.5, 0.36, 7], [-0.7, 5.4, 0.2, 0.4, 4], [0.95, 4.6, 0.18, 0.4, 6], [-0.1, 0.2, 0.16, 0.2, 8]]) land(la, lo, a, b, s);
    for (const la of [-0.41, 0, 0.41]) sweep(B('lines'), Array.from({ length: 48 }, (_, i) => on(la, (i / 48) * TAU, R + 0.0006)), 0.0011, sk, { cols: 4, closed: true }); for (let k = 0; k < 6; k++) sweep(B('lines'), Array.from({ length: 48 }, (_, i) => { const t = (i / 48) * TAU, q = v3(Math.cos(t), Math.sin(t), 0).applyAxisAngle(v3(0, 1, 0), (k / 6) * Math.PI).multiplyScalar(R + 0.0006); return q.applyMatrix4(C); }), 0.0008, sk, { cols: 4, closed: true });
    if (worn >= 2) ball(m('lines'), xf([0.05, Y + 0.1, 0.075], [0, 0, 0], [0.02, 0.012, 0.004]), sk, { rows: 4, cols: 8 });
  },
  spots: () => ({ foot: [0, 0, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number] }),
});
