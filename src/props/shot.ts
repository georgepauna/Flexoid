import { Vector3 } from 'three';
import { DEG, TAU } from '../core/math';
import { sweep } from '../core/builder';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { arc, cut, EDGE, FLAT, reg, rod } from './base';
import { PISTOL, RIFLE } from './arms';
import { haft } from './field';
import { guard } from './ranged';
import { filed } from '../parts/worlds';

// The rest of what is thrown and shot: an axe for the air, a bottle of fire, a gun with a mouth like a trumpet, a tube
// for the shoulder, fire out of a hose, a flare for the sky, and a rifle that has no powder in it.

const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);

reg({
  id: 'throwaxe',
  label: 'Throwing axe',
  about: 'A short axe made to be thrown: a haft that swells to its foot and a head that rises to its point, 32 cm out past the thumb, its curved edge to +Z. `Throw`, `Attack`.',
  kind: 'weapon',
  ...filed('ancient medieval norse europe | wasteland'),
  channels: { handle: { label: 'Haft', color: '#8a5f36', kind: 'plastic' }, head: { label: 'Head', color: '#4b5157', kind: 'metal' }, edge: { label: 'Edge', color: '#b4bcc1', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    haft(m('handle'), sk, 0.0132 * hand, -0.09, 0.345, { swell: 1.3 });
    // the head goes up from the eye to a high point, and its edge back down: it bites whichever way it lands
    cut(m('head'), sk, [[-0.022, 0.29], [-0.024, 0.335], [0.02, 0.34], [0.06, 0.372], [0.092, 0.415], [0.096, 0.34], [0.08, 0.302], [0.05, 0.3], [0.02, 0.292]], 0.021, { m: EDGE });
    cut(m('edge'), sk, [[0.089, 0.417], [0.104, 0.426], [0.117, 0.38], [worn >= 2 ? 0.108 : 0.114, 0.335], [0.093, 0.29], [0.078, 0.301], [0.095, 0.34]], 0.0065, { m: EDGE });
  },
});

reg({
  id: 'firebottle',
  label: 'Fire bottle',
  about: 'A bottle of petrol with a burning rag stuffed in its neck, held round its body: the neck and the flame past the thumb (`firebottle_glow`: hide it for one that is not lit yet), 24 cm of glass. `Throw`; `Give`, `Take`.',
  kind: 'weapon',
  ...filed('machine modern wasteland'),
  channels: { main: { label: 'Glass', color: '#5a4a24', kind: 'glass' }, fuel: { label: 'Petrol', color: '#b98a3a', kind: 'glass' }, rag: { label: 'Rag', color: '#cfc6b2', kind: 'cloth' }, glow: { label: 'Flame', color: '#ff9a2e', kind: 'glow' } },
  grip: 'handle',
  thick: 0.062,
  build({ m, sk, hand, worn }) {
    const r = 0.031 * hand;
    lathe(m('main'), [[0, -0.098], [r * 0.84, -0.1], [r, -0.09], [r, 0.03], [r * 0.82, 0.062], [0.0145, 0.088], [0.0125, 0.125], [0.016, 0.127], [0.016, 0.136], [0.011, 0.137]], FLAT, sk, { cols: 16 });
    lathe(m('fuel'), [[r + 0.0004, -0.088], [r + 0.0004, -0.01]], FLAT, sk, { cols: 16 });
    // the rag: a wad out of the neck, an end that hangs, and what burns on it
    ball(m('rag'), xf([0, 0.144, 0], [0, 0, 0], [0.0145, 0.014, 0.0145]), sk, { rows: 5, cols: 8 });
    sweep(m('rag'), [v3(0.004, 0.145, 0.004), v3(0.018, 0.15, 0.012), v3(0.027, 0.125, 0.018), v3(0.028, 0.09, 0.02)], (f): [number, number] => [0.0105 + 0.004 * f, 0.0022], sk, { cols: 4, caps: true });
    if (worn < 3) for (const [x, y, z, h, w] of [[0, 0.15, 0, 0.09, 0.017], [0.02, 0.146, 0.01, 0.055, 0.011], [-0.01, 0.15, -0.006, 0.05, 0.01]]) lathe(m('glow'), [[0.002, y], [w, y + h * 0.24], [w * 0.7, y + h * 0.55], [0, y + h]], xf([x, 0, z]), sk, { cols: 7, warp: (q) => void (q.x += 0.12 * (q.y - y) ** 2 * 8) });
  },
});

reg({
  id: 'blunderbuss',
  label: 'Blunderbuss',
  about: 'A short flintlock gun with a brass barrel that opens like a trumpet, held as a long gun is: the wide mouth where the `rifle` has its muzzle. `AimRifle`, `FireRifle`, `AimKneel`.',
  kind: 'weapon',
  ...filed('renaissance-steam sail'),
  channels: { wood: { label: 'Stock', color: '#6b3f22', kind: 'plastic' }, main: { label: 'Barrel', color: '#c09a4a', kind: 'metal' }, trim: { label: 'Lock & iron', color: '#6a7177', kind: 'metal' } },
  grip: 'handle',
  thick: [0.03, 0.043],
  build({ m, sk, hand, worn }) {
    const Y = RIFLE.muzzle[1], END = RIFLE.muzzle[2];
    box(m('wood'), xf([0, -0.012, -0.004], [-22 * DEG, 0, 0]), [0.03 * hand, 0.096, 0.04], sk);
    cut(m('wood'), sk, [[-0.06, 0.03], [-0.06, 0.08], [-0.2, 0.068], [-0.34, 0.052], [-0.34, -0.075], [-0.3, -0.078], [-0.16, -0.008]], 0.04, { m: EDGE });
    box(m('main'), xf([0, -0.01, -0.345]), [0.042, 0.13, 0.008], sk);
    cut(m('wood'), sk, [[-0.07, 0.032], [-0.07, Y - 0.002], [0.5, Y - 0.006], [0.52, Y - 0.026], [0.14, 0.018], [0.1, 0.03]], 0.04, { m: EDGE });
    guard(m('main'), sk);
    // the barrel, eight-sided at the breech, then round and out to the bell; dark down inside it
    cyl(m('main'), xf([0, Y + 0.004, 0.06], [90 * DEG, 0, 0]), 0.0185, 0.02, 0.24, sk, 8);
    lathe(m('main'), [[0.0165, 0.17], [0.015, 0.4], [0.017, 0.56], [0.026, 0.66], [worn >= 2 ? 0.045 : 0.049, END], [0.045, END + 0.002], [0.022, 0.66], [0.01, 0.6], [0, 0.6]], xf([0, Y + 0.004, 0], [90 * DEG, 0, 0]), sk, { cols: 16 });
    for (const z of [0.2, 0.46]) box(m('main'), xf([0, Y - 0.006, z]), [0.044, 0.044, 0.014], sk);
    // the lock on the wearer's right: plate, cock, pan and steel
    box(m('trim'), xf([-0.0215, 0.06, 0.03]), [0.004, 0.028, 0.11], sk);
    box(m('trim'), xf([-0.026, 0.088, -0.002], [-0.3, 0, 0]), [0.006, 0.042, 0.012], sk);
    box(m('trim'), xf([-0.026, 0.082, 0.06], [0.25, 0, 0]), [0.006, 0.03, 0.01], sk);
  },
  spots: () => ({ muzzle: [0, RIFLE.muzzle[1] + 0.004, RIFLE.muzzle[2]] as [number, number, number], fore: RIFLE.fore }),
});

/** The rocket launcher on the shoulder: the tube's line over the fist, how far it goes ahead and behind, where the shoulder is under it, and the other hand's grip. */
export const LAUNCHER = { up: 0.115, ahead: 0.42, behind: -0.62, rest: [0, 0.058, -0.24] as [number, number, number], fore: [0, 0, 0.17] as [number, number, number] };
reg({
  id: 'rocketlauncher',
  label: 'Rocket launcher',
  about: 'A tube a metre long for the shoulder: a trigger grip in the right fist under it and a second grip for the other hand 17 cm ahead, the tube 11.5 cm over the fist, a pad for the shoulder behind, a sight on its left side, the nose of the rocket out of its front (part `rocket`, which `ShoulderFire` sends off) and a flared vent behind. `ShoulderFire`.',
  kind: 'weapon',
  ...filed('machine modern scifi wasteland'),
  channels: { main: { label: 'Tube', color: '#5a6246', kind: 'metal' }, frame: { label: 'Grips & sight', color: '#23262a', kind: 'plastic' }, trim: { label: 'Bands', color: '#8b8f86', kind: 'metal' }, rocket: { label: 'Rocket', color: '#7a7f52', kind: 'metal' }, warn: { label: 'Marks', color: '#e0b53a', kind: 'plastic' }, glass: { label: 'Glass', color: '#7fa6b5', kind: 'glass' } },
  grip: 'handle',
  thick: [0.029, 0.03],
  build({ m, part, sk, hand, worn }) {
    const { up: Y, ahead: A, behind: B, fore: F, rest: Q } = LAUNCHER, at = xf([0, Y, 0], [90 * DEG, 0, 0]);
    for (const [z, k] of [[0, 1], [F[2], 0.95]]) { cut(m('frame'), sk, [[-0.018, -0.062], [0.012, -0.066], [0.018, 0.06], [-0.014, 0.06]].map(([a, b]): [number, number] => [a * hand * k + z - (b < 0 ? 0.006 : 0), b]), 0.029 * hand * k, { m: EDGE }); }
    box(m('frame'), xf([0, 0.066, 0.075]), [0.03, 0.02, 0.26], sk);
    guard(m('frame'), sk);
    // the tube: open at both ends, a flare at the back, bands and marks on it
    lathe(m('main'), [[0.036, A], [0.0425, A], [0.0425, B + 0.12], [0.06, B], [0.055, B], [0.036, B + 0.12], [0.036, A]], at, sk, { cols: 20 });
    for (const z of [A - 0.02, 0.24, -0.08, -0.36, B + 0.13]) lathe(m('trim'), [[0.0425, z - 0.012], [0.047, z - 0.01], [0.047, z + 0.01], [0.0425, z + 0.012]], at, sk, { cols: 20 });
    for (const z of [0.3, 0.33]) if (worn < 2 || z > 0.31) lathe(m('warn'), [[0.0428, z], [0.0434, z + 0.001], [0.0434, z + 0.013], [0.0428, z + 0.014]], at, sk, { cols: 20 });
    // the pad over the shoulder, the sight on the left where the eye is
    sweep(m('frame'), arc(0, 0, 0.055, 215, 325, 8).map(([x, y]) => v3(x, Y + y, Q[2])), (): [number, number] => [0.055, 0.011], sk, { cols: 4, caps: true, up: v3(0, 0, 1) });
    box(m('frame'), xf([0.056, Y + 0.012, 0.03]), [0.03, 0.02, 0.05], sk);
    box(m('frame'), xf([0.078, Y + 0.036, 0.02]), [0.034, 0.05, 0.13], sk);
    for (const [z, s] of [[0.0855, 1], [-0.0455, 0.8]]) cyl(m('glass'), xf([0.078, Y + 0.038, z], [90 * DEG, 0, 0]), 0.0135 * s, 0.0135 * s, 0.002, sk, 12);
    // the rocket's nose, bellied, a ring and a fuse on it
    lathe(part('rocket')('rocket'), [[0.03, A - 0.05], [0.035, A - 0.02], [0.052, A + 0.05], [0.053, A + 0.09], [0.036, A + 0.18], [0.014, A + 0.235], [0.012, A + 0.262], [0, A + 0.268]], at, sk, { cols: 18 });
    lathe(part('rocket')('warn'), [[0.0535, A + 0.066], [0.0545, A + 0.068], [0.0545, A + 0.082], [0.0535, A + 0.084]], at, sk, { cols: 18 });
  },
  moves: { rocket: { about: 'the rocket in the tube: gone once it is fired', at: [0, LAUNCHER.up, LAUNCHER.ahead], slide: [0, 0, 0], loose: true } },
  spots: () => ({ muzzle: [0, LAUNCHER.up, LAUNCHER.ahead] as [number, number, number], fore: LAUNCHER.fore, butt: LAUNCHER.rest, tail: [0, LAUNCHER.up, LAUNCHER.behind] as [number, number, number] }),
});

reg({
  id: 'flamethrower',
  label: 'Flamethrower',
  about: 'The lance of a flamethrower, held as the branch of a fire hose is: a fist round its handle and the other hand on it 27 cm ahead, a pilot light under its mouth 62 cm out past the thumb (`flamethrower_glow`), a valve wheel, and an end of armoured hose behind the fist for a tank on the back. `Hose`.',
  kind: 'weapon',
  ...filed('machine scifi wasteland'),
  channels: { main: { label: 'Lance', color: '#4c5148', kind: 'metal' }, grip: { label: 'Grips', color: '#1f2226', kind: 'rubber' }, brass: { label: 'Fittings', color: '#b08d45', kind: 'metal' }, hose: { label: 'Hose', color: '#6b6f72', kind: 'metal' }, glow: { label: 'Pilot light', color: '#5ab4ff', kind: 'glow' } },
  grip: 'handle',
  thick: 0.037,
  build({ m, sk, hand, worn }) {
    rod(m('grip'), sk, 0.0185 * hand, -0.08, 0.075, { segs: 10 });
    for (let i = 0; i < 5; i++) rod(m('grip'), sk, 0.0198 * hand, -0.062 + i * 0.026, -0.052 + i * 0.026, { segs: 10 });
    rod(m('main'), sk, 0.017, 0.07, 0.52, { segs: 10 });
    lathe(m('brass'), [[0.017, 0.085], [0.026, 0.09], [0.03, 0.11], [0.03, 0.15], [0.026, 0.17], [0.017, 0.175]], FLAT, sk, { cols: 12 });
    // the valve wheel at its side, a trigger under the front hand's place
    cyl(m('brass'), xf([-0.04, 0.13, 0], [0, 0, 90 * DEG]), 0.0055, 0.0055, 0.03, sk, 6);
    sweep(m('brass'), Array.from({ length: 12 }, (_, i) => v3(-0.055, 0.13 + 0.024 * Math.cos((i / 12) * TAU), 0.024 * Math.sin((i / 12) * TAU))), 0.004, sk, { closed: true, cols: 5 });
    for (const a of [0, 90]) box(m('brass'), xf([-0.055, 0.13, 0], [a * DEG, 0, 0]), [0.004, 0.046, 0.005], sk);
    rod(m('grip'), sk, 0.0225, 0.225, 0.335, { segs: 10 });
    // the mouth: a pierced jacket and a second thin pipe for the pilot light under it
    lathe(m('main'), [[0.017, 0.46], [0.027, 0.475], [0.027, 0.6], [0.022, 0.605], [0.022, 0.5], [0, 0.5]], FLAT, sk, { cols: 12 });
    for (let i = 0; i < 6; i++) for (const y of [0.505, 0.545]) box(m('grip'), xf([0.0272 * Math.cos(i * TAU / 6), y + (i % 2) * 0.02, 0.0272 * Math.sin(i * TAU / 6)], [0, -i * TAU / 6, 0]), [0.0014, 0.02, 0.009], sk);
    sweep(m('brass'), [v3(0, 0.17, 0.026), v3(0, 0.3, 0.031), v3(0, 0.57, 0.036), v3(0, 0.6, 0.034)], 0.0045, sk, { cols: 6, caps: true });
    if (worn < 3) lathe(m('glow'), [[0.003, 0.6], [0.0075, 0.612], [0.004, 0.628], [0, 0.645]], xf([0, 0, 0.034]), sk, { cols: 7 });
    sweep(m('hose'), [v3(0, -0.078, 0), v3(0, -0.14, 0), v3(0.004, -0.23, -0.04), v3(0.008, -0.3, -0.12), v3(0.01, -0.34, -0.2)], 0.0145, sk, { cols: 8, caps: true });
    for (let i = 0; i < 7; i++) rod(m('hose'), sk, 0.0165, -0.09 - i * 0.012, -0.084 - i * 0.012);
  },
  spots: () => ({ muzzle: [0, 0.605, 0] as [number, number, number] }),
});

reg({
  id: 'flaregun',
  label: 'Flare gun',
  about: 'A signal pistol with one wide barrel that breaks open, bright so that it is found in a wreck: the grip in the fist and the muzzle where the `pistol` has its own. `AimPistol`, `FirePistol`.',
  kind: 'weapon',
  ...filed('machine-scifi wasteland'),
  channels: { main: { label: 'Body', color: '#d8542a', kind: 'plastic' }, frame: { label: 'Grip', color: '#2a2d31', kind: 'plastic' }, trim: { label: 'Barrel & pins', color: '#c2a35a', kind: 'metal' } },
  grip: 'handle',
  thick: [0.027, 0.038],
  build({ m, sk, hand, worn }) {
    const [, Y, Z] = PISTOL.muzzle;
    box(m('frame'), xf([0, -0.014, -0.006], [-16 * DEG, 0, 0]), [0.027 * hand, 0.104, 0.038], sk);
    guard(m('main'), sk);
    cut(m('main'), sk, [[-0.045, 0.03], [-0.045, 0.074], [-0.02, 0.09], [0.04, 0.09], [0.05, 0.034]], 0.032, { m: EDGE });
    lathe(m('main'), [[0.0235, 0.03], [0.0235, 0.12], [0.026, 0.125], [0.026, Z], [0.0185, Z], [0.0175, 0.09], [0, 0.09]], xf([0, Y, 0], [90 * DEG, 0, 0]), sk, { cols: 14 });
    lathe(m('trim'), [[0.0262, Z - 0.012], [0.0275, Z - 0.01], [0.0275, Z - 0.002], [0.0262, Z]], xf([0, Y, 0], [90 * DEG, 0, 0]), sk, { cols: 14 });
    cyl(m('trim'), xf([0, 0.044, 0.044], [0, 0, 90 * DEG]), 0.0055, 0.0055, 0.036, sk, 8);
    box(m('frame'), xf([0, 0.093, -0.036], [30 * DEG, 0, 0]), [0.01, 0.022, 0.01], sk);
    box(m('frame'), xf([0, 0.0955, 0.12]), [0.004, 0.007, 0.012], sk);
    if (worn < 2) box(m('trim'), xf([0.0165, 0.06, 0.002]), [0.0012, 0.016, 0.044], sk);
    sweep(m('trim'), [v3(0, -0.064, -0.02), v3(0, -0.08, -0.028), v3(0, -0.074, -0.04), v3(0, -0.058, -0.034)], 0.0022, sk, { cols: 5, caps: true });
  },
  spots: () => ({ muzzle: PISTOL.muzzle }),
});

reg({
  id: 'railgun',
  label: 'Rail gun',
  about: 'A long gun that throws a dart between two charged rails: an open frame with lit coils clamped along it, a bank of capacitors under the breech and a shoulder plate, held as a long gun is, its muzzle where the `rifle`\'s is. `AimRifle`, `FireRifle`, `AimKneel`, `AimProne`.',
  kind: 'weapon',
  ...filed('scifi'),
  channels: { main: { label: 'Rails', color: '#aab2b8', kind: 'metal' }, frame: { label: 'Frame', color: '#2a3038', kind: 'plastic' }, coil: { label: 'Clamps', color: '#5b6b7a', kind: 'metal' }, glow: { label: 'Charge', color: '#7a9cff', kind: 'glow' } },
  grip: 'handle',
  thick: [0.03, 0.043],
  build({ m, sk, hand, worn }) {
    const [, Y, Z] = RIFLE.muzzle;
    box(m('frame'), xf([0, -0.012, -0.004], [-18 * DEG, 0, 0]), [0.03 * hand, 0.1, 0.04], sk);
    guard(m('frame'), sk);
    cut(m('frame'), sk, [[-0.34, -0.05], [-0.34, 0.09], [-0.31, 0.098], [-0.1, 0.1], [-0.1, 0.05], [-0.26, 0.034], [-0.31, -0.05]], 0.034, { m: EDGE });
    cut(m('frame'), sk, [[-0.11, 0.032], [-0.11, 0.112], [0.16, 0.118], [0.24, 0.1], [0.24, 0.036], [0.14, 0.03]], 0.05, { m: EDGE });
    // the bank under the breech: five cells, lit while there is a charge in them
    for (let i = 0; i < 5; i++) { cyl(m('coil'), xf([0, 0.1285, -0.06 + i * 0.042], [0, 0, 90 * DEG]), 0.0165, 0.0165, 0.046, sk, 10); if (worn < 3 || i % 2) for (const s of [-1, 1]) cyl(m('glow'), xf([s * 0.0235, 0.1285, -0.06 + i * 0.042], [0, 0, 90 * DEG]), 0.0105, 0.0105, 0.0016, sk, 10); }
    box(m('frame'), xf([0, 0.036, RIFLE.fore[2]]), [0.044, 0.03, 0.14], sk);
    // the rails, a gap of light between them, five clamps that hold them apart
    for (const s of [-1, 1]) cut(m('main'), sk, [[0.2, -0.007], [Z - 0.02, -0.007], [Z, -0.003], [Z, 0.004], [0.24, 0.0085], [0.2, 0.0085]].map(([z, y]): [number, number] => [z, Y + s * (0.0185 + y * s)]), 0.024, { m: EDGE });
    if (worn < 3) box(m('glow'), xf([0, Y, 0.47]), [0.006, 0.01, 0.5], sk);
    for (let i = 0; i < 5; i++) { const z = 0.3 + i * 0.088; cut(m('coil'), sk, [[-0.032, -0.022], [-0.022, -0.036], [0.022, -0.036], [0.032, -0.022], [0.032, 0.022], [0.022, 0.036], [-0.022, 0.036], [-0.032, 0.022]], 0.02, { m: xf([0, Y, z]) }); for (const s of [-1, 1]) box(m('glow'), xf([s * 0.0325, Y, z]), [0.0015, 0.018, 0.006], sk); }
  },
  spots: () => ({ muzzle: RIFLE.muzzle, fore: RIFLE.fore }),
});
