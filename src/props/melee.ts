import { Vector3 } from 'three';
import { DEG, lerp, TAU } from '../core/math';
import { Sink, sweep } from '../core/builder';
import { Skin } from '../core/bones';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { along, arc, cut, EDGE, FLAT, reg, rod } from './base';
import { bound } from './arms';
import { netOf } from './cords';
import { collar, haft } from './field';
import { filed } from '../parts/worlds';

// The rest of the arms for the hand: long ones for a wall of men and for a horseman, the blades and clubs of other
// peoples, what a brawl is fought with, and the edges of the far future.

const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);
const DOWN = new Vector3(1, 0, 0);

/** A shaft held a third of the way up as the `spear`'s is, with leather where the two fists go. */
function pole(m: (c: string) => Sink, sk: Skin, hand: number, r: number, low: number, top: number): void {
  rod(m('handle'), sk, r * hand, low, top, { segs: 8, r1: r * hand * 0.92 });
  bound(m('grip'), m('trim'), sk, r * hand + 0.0012, -0.08, 0.56, 2);
  cyl(m('trim'), xf([0, low - 0.03, 0]), 0.004, r * hand + 0.002, 0.07, sk, 8);
}

reg({
  id: 'pike',
  label: 'Pike',
  about: 'A pike 3.7 m long for a wall of them: an ash shaft held a fifth of the way up as the `spear` is, two iron strips down from a small sharp head 3 m out past the thumb. `SpearGuard`, `SpearThrust`; upright in `BearStandard`.',
  kind: 'weapon',
  ...filed('ancient medieval renaissance mediterranean europe'),
  channels: { handle: { label: 'Shaft', color: '#a07c4c', kind: 'plastic' }, blade: { label: 'Head', color: '#aab2b8', kind: 'metal' }, trim: { label: 'Iron', color: '#565d64', kind: 'metal' }, grip: { label: 'Binding', color: '#5a3a26', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    pole(m, sk, hand, 0.0135, -0.64, 2.8);
    for (const s of [-1, 1]) box(m('trim'), xf([s * 0.0122 * hand, 2.5, 0]), [0.003, 0.6, 0.011], sk);
    cyl(m('trim'), xf([0, 2.82, 0]), 0.008, 0.0155, 0.1, sk, 8);
    const tip = worn >= 2 ? 3.0 : 3.03;
    cut(m('blade'), sk, [[0, tip], [0.013, 2.95], [0.016, 2.9], [0.007, 2.86], [-0.007, 2.86], [-0.016, 2.9], [-0.013, 2.95]], 0.009, { m: EDGE });
  },
});

reg({
  id: 'glaive',
  label: 'Glaive',
  about: 'A blade on a pole, 2.35 m in all: a broad knife with one edge (+Z), a hook on its back for a rider\'s collar and a straight point above, held a third of the way up as the `halberd` is. `SpearGuard`, `SpearThrust`, `StaffStrike`, `Stab`.',
  kind: 'weapon',
  ...filed('medieval renaissance europe eastasia wasteland'),
  channels: { handle: { label: 'Shaft', color: '#6d4a2a', kind: 'plastic' }, blade: { label: 'Blade', color: '#b0b8bd', kind: 'metal' }, trim: { label: 'Iron', color: '#565d64', kind: 'metal' }, grip: { label: 'Binding', color: '#7a2f2a', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    pole(m, sk, hand, 0.0138, -0.62, 1.2);
    for (const s of [-1, 1]) box(m('trim'), xf([s * 0.0126 * hand, 1.04, 0]), [0.003, 0.3, 0.012], sk);
    collar(m('trim'), sk, 0.0185 * hand, 1.2, 0.04);
    const nick = worn >= 2 ? 0.008 : 0;
    cut(m('blade'), sk, [[-0.014, 1.2], [0.02, 1.2], [0.044, 1.27], [0.056, 1.42], [0.053 - nick, 1.5], [0.05, 1.54], [0.03, 1.65], [0.004, 1.735], [-0.012, 1.62], [-0.022, 1.47], [-0.074, 1.455], [-0.03, 1.42], [-0.022, 1.3]], 0.0068, { m: EDGE });
    cut(m('trim'), sk, [[-0.006, 1.24], [0.0, 1.24], [0.006, 1.42], [0.004, 1.6], [-0.002, 1.44]], 0.0082, { m: EDGE });
  },
});

/** The lance: its butt behind the fist, the plate over the hand, its point. */
export const LANCE = { butt: -0.5, plate: 0.09, tip: 2.6 };
reg({
  id: 'lance',
  label: 'Lance',
  about: 'A horseman\'s lance 3.1 m long: thick where the hand is, a round iron plate before the fist, the butt back under the arm (-Y) and the shaft tapering to its point 2.6 m out past the thumb, painted in a spiral. `Couch`; upright in `BearStandard`.',
  kind: 'weapon',
  ...filed('medieval renaissance europe | fantasy'),
  channels: { main: { label: 'Shaft', color: '#e2dccb', kind: 'plastic' }, paint: { label: 'Spiral', color: '#a8322f', kind: 'plastic' }, metal: { label: 'Iron', color: '#8f979c', kind: 'metal' }, grip: { label: 'Grip', color: '#4a2f22', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const { butt: B, plate: P, tip: T } = LANCE, end = worn >= 3 ? 1.9 : T;
    rod(m('grip'), sk, 0.0165 * hand, -0.075, 0.07);
    lathe(m('main'), [[0, B], [0.024, B], [0.032, B + 0.05], [0.034, -0.2], [0.026, -0.11], [0.0165 * hand, -0.072]], FLAT, sk, { cols: 12 });
    lathe(m('metal'), [[0.0165, P - 0.02], [0.05, P - 0.028], [0.1, P - 0.012], [0.105, P - 0.006], [0.1, P - 0.004], [0.05, P - 0.02], [0.036, P + 0.03], [0.034, P + 0.03]], FLAT, sk, { cols: 20 });
    // the shaft, and the stripe wound up it
    const r = (y: number) => lerp(0.036, 0.0125, Math.min(1, (y - P) / (2.45 - P)));
    lathe(m('main'), [[r(P), P - 0.01], [r(1.2), 1.2], [r(Math.min(end, 2.45)), Math.min(end, 2.45)], [0, Math.min(end, 2.45) + 0.002]], FLAT, sk, { cols: 12 });
    sweep(m('paint'), Array.from({ length: 61 }, (_, i) => { const y = lerp(P + 0.04, Math.min(end, 2.4) - 0.02, i / 60), a = (i / 60) * TAU * 7; return v3((r(y) + 0.0002) * Math.cos(a), y, (r(y) + 0.0002) * Math.sin(a)); }), (f): [number, number] => [lerp(0.022, 0.009, f), 0.0016], sk, { cols: 4, up: new Vector3(0, 1, 0) });
    if (worn < 3) { lathe(m('metal'), [[0.0125, 2.42], [0.0165, 2.43], [0.0165, 2.48], [0.011, 2.5], [0.012, 2.53], [0, T]], FLAT, sk, { cols: 8 }); }
    else for (let i = 0; i < 5; i++) cut(m('main'), sk, [[-0.006, 0], [0.006, 0], [0.002 * (i % 3), 0.09 + 0.03 * (i % 3)]], 0.006, { m: xf([0.011 * Math.cos(i * 1.26), end - 0.01, 0.011 * Math.sin(i * 1.26)], [0, i, 0.12 * (i - 2)]) });
  },
});

reg({
  id: 'falchion',
  label: 'Falchion',
  about: 'A broad single-edged sword that widens to its end, for chopping: a short guard, 62 cm of blade out past the thumb, its edge to +Z and its back clipped at the point. `Slash`, `Attack`, beside a `shield`.',
  kind: 'weapon',
  ...filed('medieval renaissance europe wasteland'),
  channels: { blade: { label: 'Blade', color: '#b3bbc0', kind: 'metal' }, back: { label: 'Back', color: '#7d868c', kind: 'metal' }, hilt: { label: 'Hilt', color: '#6d5a34', kind: 'metal' }, grip: { label: 'Grip', color: '#5a2a22', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0135 * hand, nick = worn >= 2 ? 0.006 : 0;
    bound(m('grip'), m('hilt'), sk, r, -0.08, 0.066);
    lathe(m('hilt'), [[0, -0.024], [0.02, -0.02], [0.026, 0], [0.02, 0.02], [0, 0.024]], xf([0, -0.1, 0], [0, 0, 90 * DEG], [0.6, 0.55, 1]), sk, { cols: 10 });
    sweep(m('hilt'), [v3(0, 0.062, -0.075), v3(0, 0.076, -0.04), v3(0, 0.078, 0), v3(0, 0.076, 0.04), v3(0, 0.09, 0.075)], (f) => 0.0085 - 0.002 * Math.abs(2 * f - 1), sk, { cols: 6, caps: true });
    cut(m('blade'), sk, [[-0.02, 0.084], [0.018, 0.084], [0.02, 0.3], [0.034, 0.47], [0.046 - nick, 0.55], [0.046, 0.6], [0.034, 0.66], [0.008, 0.712], [-0.012, 0.64], [-0.02, 0.58]], 0.006, { m: EDGE });
    cut(m('back'), sk, [[-0.021, 0.084], [-0.012, 0.084], [-0.0115, 0.56], [-0.021, 0.58]], 0.0088, { m: EDGE });
  },
});

/** The military flail: the end of its haft, and the chain to the ball. */
export const WARFLAIL = { top: 0.42, chain: 0.27, ball: 0.045 };
reg({
  id: 'warflail',
  label: 'Military flail',
  about: 'A spiked iron ball on 27 cm of chain at the end of a bound haft 42 cm out past the thumb. The chain is a cord (`chain`) and the ball swings on it. `Attack`, beside a `shield`.',
  kind: 'weapon',
  ...filed('medieval renaissance europe | fantasy'),
  channels: { handle: { label: 'Haft', color: '#6d4a2a', kind: 'plastic' }, grip: { label: 'Grip', color: '#3a2620', kind: 'leather' }, trim: { label: 'Bands & chain', color: '#7d868c', kind: 'metal' }, head: { label: 'Ball', color: '#4b5157', kind: 'metal' } },
  grip: 'handle',
  build({ m, part, sk, hand, worn }) {
    const { top: T, chain: L, ball: R } = WARFLAIL, r = 0.0142 * hand;
    rod(m('handle'), sk, r, 0.06, T - 0.02, { r1: r * 1.12 });
    bound(m('grip'), m('trim'), sk, r, -0.09, 0.065, 3);
    ball(m('trim'), xf([0, -0.1, 0], [0, 0, 0], [0.018, 0.013, 0.018]), sk, { rows: 4, cols: 8 });
    for (const y of [0.2, 0.34]) collar(m('trim'), sk, r * 1.2, y, 0.02);
    lathe(m('trim'), [[r * 1.1, T - 0.05], [r * 1.3, T - 0.045], [r * 1.24, T - 0.012], [0.006, T], [0, T]], FLAT, sk, { cols: 10 });
    const c = part('chain');
    links(c('trim'), sk, 0, L);
    ball(c('head'), xf([0, 0, L + R]), sk, { rows: 8, cols: 12, warp: (q) => void q.multiplyScalar(R) });
    // the spikes: twelve, as the corners of a solid stand (some broken off an old one)
    const g = (1 + Math.sqrt(5)) / 2, pts = [[0, 1, g], [0, -1, g], [0, 1, -g], [0, -1, -g], [1, g, 0], [-1, g, 0], [1, -g, 0], [-1, -g, 0], [g, 0, 1], [-g, 0, 1], [g, 0, -1], [-g, 0, -1]];
    for (const [i, [x, y, z]] of pts.entries()) { if (worn >= 2 && i % 5 === 1) continue; const d = v3(x, y, z).normalize(); if (d.z < -0.8) continue; cyl(c('head'), along(d.clone().multiplyScalar(R + 0.012).add(v3(0, 0, L + R)), d), 0.0008, 0.0092, 0.034, sk, 6); }
  },
  cords: { chain: { about: 'the chain, with the ball on its end', at: [0, WARFLAIL.top, 0], out: [0, 1, 0], length: WARFLAIL.chain, thick: 0.012, points: 9, weight: 3, stiff: 0.01, drag: 0.15, tip: 2 * WARFLAIL.ball, tipThick: WARFLAIL.ball } },
});

/** Links of a chain along +Z of a cord's frame, from `from` to `to`, each turned a quarter from the last. */
function links(sink: Sink, sk: Skin, from: number, to: number, size = 0.0085, wire = 0.0026): void {
  const step = size * 2.5, n = Math.round((to - from) / step);
  for (let i = 0; i < n; i++) {
    const z = from + ((i + 0.5) / n) * (to - from), a = i % 2 ? Math.PI / 2 : 0;
    sweep(sink, Array.from({ length: 10 }, (_, k) => { const b = (k / 10) * TAU, x = size * 0.72 * Math.cos(b); return v3(x * Math.cos(a), x * Math.sin(a), z + size * 1.5 * Math.sin(b)); }), wire, sk, { cols: 5, closed: true });
  }
}

reg({
  id: 'morningstar',
  label: 'Morning star',
  about: 'A club with a round iron head set all over with spikes, 48 cm out past the thumb, and one long spike on top. `Attack`, beside a `shield`.',
  kind: 'weapon',
  ...filed('medieval renaissance europe | fantasy wasteland'),
  channels: { handle: { label: 'Haft', color: '#7b5a36', kind: 'plastic' }, grip: { label: 'Grip', color: '#3a2620', kind: 'leather' }, trim: { label: 'Iron bands', color: '#7d868c', kind: 'metal' }, head: { label: 'Head', color: '#4b5157', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0138 * hand, Y = 0.48, R = 0.042;
    rod(m('handle'), sk, r, 0.06, Y - 0.02, { r1: r * 1.22 });
    bound(m('grip'), m('trim'), sk, r, -0.09, 0.065, 3);
    ball(m('trim'), xf([0, -0.1, 0], [0, 0, 0], [0.018, 0.012, 0.018]), sk, { rows: 4, cols: 8 });
    for (const y of [0.24, Y - 0.05]) collar(m('trim'), sk, r * 1.36, y, 0.02);
    ball(m('head'), xf([0, Y, 0], [0, 0, 0], R), sk, { rows: 8, cols: 12 });
    for (const [row, e] of [-35, 5, 45].entries()) for (let i = 0; i < 6; i++) {
      if (worn >= 2 && (row * 6 + i) % 7 === 3) continue;
      const a = ((i + row / 2) / 6) * TAU, d = v3(Math.cos(e * DEG) * Math.cos(a), Math.sin(e * DEG), Math.cos(e * DEG) * Math.sin(a));
      cyl(m('head'), along(d.clone().multiplyScalar(R + 0.011).add(v3(0, Y, 0)), d), 0.0008, 0.0085, 0.032, sk, 5);
    }
    cyl(m('head'), xf([0, Y + R + 0.03, 0]), 0.0008, 0.0095, 0.078, sk, 6);
  },
});

netOf({
  id: 'fightnet',
  label: 'Fighter\'s net',
  about: 'The net of a fighter of the arena, gathered up and hung from the fist by its middle: a wide mesh of thick cord with leads round its rim, its foot 56 cm from the fist to +Z. Thrown (`cordOf(fightnet).fly(at)`, which `CastNet` does) it spreads and lies over whoever it falls on, the line still in the hand. With the `trident`; `CarryHung`, `CastNet`.',
  kind: 'weapon',
  ...filed('ancient mediterranean | fantasy wasteland'),
  channels: { main: { label: 'Cords', color: '#7a5a3a', kind: 'straw' }, shade: { label: 'Folds', color: '#3a2c20', kind: 'cloth' }, trim: { label: 'Weights', color: '#4b5157', kind: 'metal' } },
}, { mesh: 6, cord: 1.5, lead: 1.35 });

reg({
  id: 'buckler',
  label: 'Buckler',
  about: 'A small round shield of iron 32 cm across with a deep boss over the fist: held by the bar behind the boss, its face before the knuckles (+Z). `ShieldGuard`, `ShieldBlock`, with a blade in the other hand.',
  kind: 'weapon',
  ...filed('medieval renaissance europe mideast'),
  channels: { main: { label: 'Iron', color: '#8a9298', kind: 'metal' }, trim: { label: 'Rim & rivets', color: '#b5964c', kind: 'metal' }, grip: { label: 'Grip', color: '#4a2f22', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const R = 0.16, Z = 0.03 * hand, at = xf([0, 0, Z], [90 * DEG, 0, 0]), dent = worn >= 2 ? (q: Vector3, a: number) => void (Math.hypot(q.x, q.z) > 0.08 && (q.y -= 0.014 * Math.max(0, Math.cos(a - 0.9)) ** 4)) : undefined;
    // the plate, dished back to its rim, and the boss standing out over the hand
    lathe(m('main'), [[0.062, 0.0], [0.11, 0.01], [R, 0.0], [R, 0.004], [0.11, 0.0145], [0.064, 0.006], [0.058, 0.024], [0.04, 0.046], [0.016, 0.056], [0, 0.057]], at, sk, { cols: 22, warp: dent });
    lathe(m('main'), [[0, 0.054], [0.036, 0.044], [0.056, 0.02], [0.062, 0.0]], at, sk, { cols: 16 });
    lathe(m('trim'), [[R - 0.006, -0.003], [R + 0.004, -0.003], [R + 0.004, 0.0065], [R - 0.006, 0.007], [R - 0.006, -0.003]], at, sk, { cols: 22, warp: dent });
    for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; ball(m('trim'), xf([0.105 * Math.cos(a), 0.105 * Math.sin(a), Z + 0.0145], [0, 0, 0], [0.0065, 0.0065, 0.005]), sk, { rows: 3, cols: 7 }); }
    lathe(m('trim'), [[0, 0.054], [0.012, 0.056], [0.009, 0.066], [0, 0.078]], at, sk, { cols: 8 });
    // the bar the fist has, from edge to edge of the hollow
    rod(m('grip'), sk, 0.0135 * hand, -0.055, 0.055);
    for (const s of [-1, 1]) sweep(m('main'), [v3(0, s * 0.05, 0), v3(0, s * 0.066, 0.006), v3(0, s * 0.084, Z + 0.004)], (): [number, number] => [0.011, 0.004], sk, { cols: 4, caps: true, up: DOWN });
  },
});

reg({
  id: 'knuckledusters',
  label: 'Knuckledusters',
  about: 'Four iron rings in a row on a bar that lies in the palm: the fingers go through the rings, and their studs stand before the knuckles (+Z). For the right fist or the left. `Punch`, `Uppercut`, `Guard`.',
  kind: 'weapon',
  ...filed('steam-modern wasteland'),
  channels: { main: { label: 'Metal', color: '#b08a45', kind: 'metal' } },
  grip: 'handle',
  thick: 0.0172,
  build({ m, sk, hand }) {
    const k = hand;
    // the bar across the palm, bellied where it bears on it
    sweep(m('main'), [v3(0, -0.042 * k, -0.004), v3(0, -0.02 * k, -0.001), v3(0, 0.012 * k, -0.001), v3(0, 0.04 * k, -0.004)], (): [number, number] => [0.0068 * k, 0.0088 * k], sk, { cols: 7, caps: true });
    // a ring round each finger where it leaves the hand, and what it strikes with: seen before the fist
    const Y = [-0.0315, -0.0105, 0.0105, 0.0315].map((y) => y * k), Z = 0.041 * k;
    sweep(m('main'), [v3(0, -0.047 * k, Z - 0.012 * k), v3(0, -0.04 * k, Z), v3(0, -0.02 * k, Z + 0.004 * k), v3(0, 0.02 * k, Z + 0.004 * k), v3(0, 0.04 * k, Z), v3(0, 0.047 * k, Z - 0.012 * k)], (): [number, number] => [0.0072 * k, 0.0052 * k], sk, { cols: 6, caps: true });
    for (const y of Y) ball(m('main'), xf([0, y, Z + 0.0085 * k], [0, 0, 0], [0.0075 * k, 0.0085 * k, 0.0065 * k]), sk, { rows: 5, cols: 8 });
    for (const s of [-1, 1]) sweep(m('main'), [v3(0, s * 0.043 * k, -0.002), v3(0.001, s * 0.051 * k, 0.012 * k), v3(0, s * 0.049 * k, Z - 0.008 * k)], 0.0048 * k, sk, { cols: 6, caps: true });
  },
});

const CHAIN = 0.72;
reg({
  id: 'chain',
  label: 'Length of chain',
  about: 'Seventy centimetres of heavy chain with a turn of it round the fist: it hangs and swings from the hand (the cord `links`). For a gate, a dog or a fight. `Attack`; `Crack` swings it low.',
  kind: 'weapon',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Links', color: '#6d757b', kind: 'metal' }, end: { label: 'End ring', color: '#8f979c', kind: 'metal' } },
  grip: 'handle',
  thick: 0.026,
  build({ m, part, sk, hand }) {
    // the turn in the fist: links that lie along it, and one across the back of the fingers
    for (let i = 0; i < 6; i++) { const y = -0.055 + i * 0.022, a = i % 2 ? Math.PI / 2 : 0.2; sweep(m('main'), Array.from({ length: 10 }, (_, k) => { const b = (k / 10) * TAU, x = 0.0105 * Math.cos(b); return v3(x * Math.cos(a), y + 0.0185 * Math.sin(b), x * Math.sin(a)); }), 0.0042 * hand, sk, { cols: 5, closed: true }); }
    const c = part('links');
    links(c('main'), sk, 0, CHAIN, 0.0122, 0.0038);
    sweep(c('end'), Array.from({ length: 14 }, (_, k) => { const b = (k / 14) * TAU; return v3(0.022 * Math.cos(b), 0, CHAIN + 0.02 + 0.022 * Math.sin(b)); }), 0.0046, sk, { cols: 6, closed: true });
  },
  cords: { links: { about: 'the chain below the fist', at: [0, -0.062, 0], out: [0, -1, 0], length: CHAIN, thick: 0.014, points: 20, weight: 2.2, stiff: 0.01, drag: 0.15, tip: 0.045, tipThick: 0.02 } },
});

reg({
  id: 'brokenbottle',
  label: 'Broken bottle',
  about: 'A bottle held by its neck with the bottom knocked off it: a ring of glass teeth 17 cm out past the thumb. `Stab`, `Attack`.',
  kind: 'weapon',
  ...filed('steam-modern wasteland'),
  channels: { main: { label: 'Glass', color: '#3f6b45', kind: 'glass' }, label: { label: 'Label', color: '#d9cba4', kind: 'cloth' }, edge: { label: 'Broken edge', color: '#a9d0b0', kind: 'glass' } },
  grip: 'handle',
  thick: 0.029,
  build({ m, sk, hand }) {
    const r = 0.0145 * hand, tooth = (a: number) => 0.022 * Math.abs(Math.sin(a * 3.5 + 0.4)) + 0.018 * Math.max(0, Math.sin(a * 1.5));
    lathe(m('main'), [[r * 0.7, -0.075], [r * 1.12, -0.075], [r * 1.12, -0.06], [r, -0.056], [r, 0.035], [0.024, 0.058], [0.036, 0.078], [0.0365, 0.12]], FLAT, sk, { cols: 20 });
    lathe(m('label'), [[0.037, 0.082], [0.0374, 0.084], [0.0374, 0.108], [0.037, 0.11]], FLAT, sk, { cols: 20, arc: [0.5, 4.2] });
    // the teeth: the wall runs on to an edge that goes up and down
    lathe(m('main'), [[0.0365, 0.119], [0.0365, 0.128], [0.0345, 0.119]], FLAT, sk, { cols: 28, warp: (q, a, i) => void (i === 1 && (q.y += tooth(a))) });
    lathe(m('edge'), [[0.0366, 0.124], [0.0355, 0.1315], [0.0345, 0.124]], FLAT, sk, { cols: 28, warp: (q, a, i) => void (q.y += tooth(a) - (i === 1 ? 0 : 0.0015)) });
  },
});

reg({
  id: 'boneclub',
  label: 'Bone club',
  about: 'The thigh bone of something big: the narrow end in the fist and the two knuckles of the joint 42 cm out past the thumb. `Attack`, `Smash`.',
  kind: 'weapon',
  ...filed('prehistoric wasteland | fantasy'),
  channels: { main: { label: 'Bone', color: '#d9ccb0', kind: 'plastic' }, dark: { label: 'Old breaks', color: '#8a765a', kind: 'plastic' }, wrap: { label: 'Hide wrap', color: '#6b442c', kind: 'leather' } },
  grip: 'handle',
  thick: 0.034,
  build({ m, sk, hand, worn }) {
    const r = 0.0155 * hand;
    sweep(m('main'), [v3(0, -0.1, -0.004), v3(0, -0.02, 0), v3(0, 0.14, 0.004), v3(0, 0.28, 0.002), v3(0, 0.38, -0.004), v3(0, 0.42, -0.006)], (f) => (f < 0.4 ? lerp(r, 0.0175, f / 0.4) : lerp(0.0175, 0.034, ((f - 0.4) / 0.6) ** 2)), sk, { cols: 9, caps: true });
    // the joint: two knuckles and the pit between them; the small knobs at the other end
    for (const s of [-1, 1]) ball(m('main'), xf([s * 0.024, 0.425, -0.012], [0, 0, 0], [0.027, 0.034, 0.036]), sk, { rows: 7, cols: 10 });
    ball(m('main'), xf([0, 0.392, 0.026], [0, 0, 0], [0.024, 0.032, 0.016]), sk, { rows: 6, cols: 8 });
    ball(m('dark'), xf([0, 0.452, -0.008], [0, 0, 0], [0.012, 0.008, 0.022]), sk, { rows: 4, cols: 7 });
    for (const s of [-1, 1]) ball(m('main'), xf([s * 0.012, -0.106, -0.004], [0, 0, 0], [0.016, 0.018, 0.019]), sk, { rows: 6, cols: 8 });
    for (let i = 0; i < 6; i++) box(m('wrap'), xf([0, -0.052 + i * 0.019, 0], [0.1, 0, i % 2 ? 0.16 : -0.1]), [r * 2.12, 0.013, r * 2.12], sk);
    if (worn >= 2) for (const [y, a] of [[0.2, 0.4], [0.31, 2.2]]) box(m('dark'), xf([0.018 * Math.cos(a), y, 0.018 * Math.sin(a)], [0.5, -a, 0]), [0.003, 0.036, 0.004], sk);
  },
});

reg({
  id: 'obsidianclub',
  label: 'Obsidian-edged club',
  about: 'A flat club of hard wood with blades of black volcanic glass set along both its edges (+Z and -Z): 58 cm out past the thumb, a carved band and a wrist loop at its foot. `Attack`, `Slash`, `Smash`.',
  kind: 'weapon',
  ...filed('ancient americas | medieval renaissance americas'),
  channels: { main: { label: 'Wood', color: '#8a5a32', kind: 'plastic' }, blade: { label: 'Obsidian', color: '#15171b', kind: 'glass' }, paint: { label: 'Painted bands', color: '#c2452e', kind: 'plastic' }, wrap: { label: 'Cord', color: '#d3c39a', kind: 'straw' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.014 * hand;
    rod(m('main'), sk, r, -0.1, 0.09, { flat: 1.15 });
    for (let i = 0; i < 7; i++) rod(m('wrap'), sk, r * 1.08, -0.07 + i * 0.019, -0.058 + i * 0.019, { flat: 1.15 });
    ball(m('main'), xf([0, -0.108, 0], [0, 0, 0], [r * 1.2, r * 0.9, r * 1.4]), sk, { rows: 4, cols: 8 });
    cut(m('main'), sk, [[-0.014, 0.075], [0.014, 0.075], [0.034, 0.12], [0.04, 0.35], [0.042, 0.56], [0.036, 0.585], [-0.036, 0.585], [-0.042, 0.56], [-0.04, 0.35], [-0.034, 0.12]], 0.018, { m: EDGE });
    for (const [y, h] of [[0.135, 0.018], [0.17, 0.008], [0.545, 0.018]]) box(m('paint'), xf([0, y, 0]), [0.0194, h, 0.074], sk);
    for (let i = 0; i < 4; i++) box(m('paint'), xf([0, 0.28 + i * 0.05, 0], [45 * DEG, 0, 0]), [0.0192, 0.024, 0.024], sk);
    // the blades: square flakes let into a groove down each edge
    for (const s of [-1, 1]) for (let i = 0; i < 7; i++) {
      if (worn >= 2 && (i + (s > 0 ? 0 : 3)) % 5 === 2) continue;
      const y = 0.195 + i * 0.052;
      cut(m('blade'), sk, [[s * 0.034, y - 0.023], [s * 0.056, y - 0.021], [s * 0.061, y - 0.004], [s * 0.058, y + 0.02], [s * 0.034, y + 0.023]], 0.005, { m: EDGE });
    }
    sweep(m('wrap'), [v3(0, -0.1, 0), v3(0.012, -0.14, 0.02), v3(0, -0.18, 0.03), v3(-0.014, -0.14, 0.012), v3(0, -0.1, 0)], 0.0028, sk, { cols: 5 });
  },
});

reg({
  id: 'khopesh',
  label: 'Khopesh',
  about: 'The sickle sword of the river kingdoms, cast in one piece of bronze: a straight shank and then a deep curve, its edge on the outside of it (+Z), 52 cm out past the thumb. `Slash`, `Attack`, beside a `shield`.',
  kind: 'weapon',
  ...filed('ancient nile mideast'),
  channels: { blade: { label: 'Bronze', color: '#b98a4a', kind: 'metal' }, edge: { label: 'Edge', color: '#e0bd80', kind: 'metal' }, grip: { label: 'Grip', color: '#2f2a28', kind: 'plastic' }, trim: { label: 'Gold', color: '#dcb04a', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.013 * hand;
    rod(m('grip'), sk, r, -0.08, 0.066, { flat: 1.25 });
    for (const y of [-0.05, -0.008, 0.034]) rod(m('trim'), sk, r * 1.07, y - 0.004, y + 0.004, { flat: 1.25 });
    ball(m('blade'), xf([0, -0.088, 0], [0, 0, 0], [0.014, 0.012, 0.022]), sk, { rows: 4, cols: 8 });
    // the spine of it: up, back, and round forward; the blade is broad on the outside of the bend
    const mid = [[0, 0.06], [0, 0.17], [-0.012, 0.21], [-0.004, 0.27], [0.03, 0.34], [0.052, 0.41], [0.05, 0.48], [0.026, 0.535]], wide = [0.011, 0.011, 0.012, 0.018, 0.022, 0.022, 0.019, worn >= 3 ? 0.014 : 0.009];
    const edge: [number, number][] = [], back: [number, number][] = [], lip: [number, number][] = [];
    mid.forEach(([z, y], i) => {
      const a = mid[Math.max(0, i - 1)], b = mid[Math.min(mid.length - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]), nz = (b[1] - a[1]) / d, ny = -(b[0] - a[0]) / d;
      edge.push([z + nz * wide[i], y + ny * wide[i]]); back.push([z - nz * wide[i], y - ny * wide[i]]); lip.push([z + nz * (wide[i] + 0.006), y + ny * (wide[i] + 0.006)]);
    });
    cut(m('blade'), sk, [...edge, ...back.reverse()], 0.0072, { m: EDGE });
    cut(m('edge'), sk, [...lip.slice(3), ...edge.slice(3).reverse()], 0.003, { m: EDGE });
  },
});

reg({
  id: 'tomahawk',
  label: 'Tomahawk',
  about: 'A light axe for the hand or the air: a straight haft bound with hide and two feathers on a thong, a small iron head 34 cm out past the thumb, its edge to +Z and a spike behind. `Throw`, `Attack`.',
  kind: 'weapon',
  ...filed('renaissance-steam americas frontier | modern'),
  channels: { handle: { label: 'Haft', color: '#93693c', kind: 'plastic' }, head: { label: 'Head', color: '#50565c', kind: 'metal' }, edge: { label: 'Edge', color: '#b4bcc1', kind: 'metal' }, wrap: { label: 'Hide', color: '#a87a4c', kind: 'leather' }, feather: { label: 'Feathers', color: '#e8e2d2', kind: 'felt' }, bead: { label: 'Beads', color: '#2f7fb0', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0128 * hand, Y = 0.34;
    haft(m('handle'), sk, r, -0.1, Y + 0.04, { swell: 1.1 });
    for (let i = 0; i < 6; i++) box(m('wrap'), xf([0, 0.075 + i * 0.013, 0], [0, 0, 0.1]), [r * 1.9, 0.01, r * 2.5], sk);
    cut(m('head'), sk, [[-0.018, Y - 0.018], [-0.018, Y + 0.018], [0.018, Y + 0.018], [0.05, Y + 0.026], [0.05, Y - 0.032], [0.018, Y - 0.018]], 0.026, { m: EDGE });
    cut(m('edge'), sk, [[0.048, Y + 0.027], [0.083, Y + 0.036], [0.09, Y + 0.002], [0.088, Y - 0.03], [0.08, Y - 0.05], [0.048, Y - 0.033]], 0.007, { m: EDGE });
    sweep(m('head'), [v3(0, Y, -0.015), v3(0, Y + 0.002, -0.045), v3(0, Y - 0.006, -0.085)], (f) => 0.0095 * (1 - 0.9 * f), sk, { cols: 5, caps: true });
    // the thong and what hangs on it
    for (const [i, z] of [[0, 0.012], [1, -0.01]] as const) {
      if (worn >= 3 && i) continue;
      const a = v3(0.006, 0.07, z), b = v3(0.022 + 0.01 * i, 0.03, z * 1.8), c = v3(0.026 + 0.014 * i, -0.02, z * 2.2);
      sweep(m('wrap'), [a, b], 0.0018, sk, { cols: 4 });
      ball(m('bead'), xf(b.toArray(), [0, 0, 0], 0.0052), sk, { rows: 4, cols: 6 });
      cut(m('feather'), sk, [[0, 0.01], [0.009, -0.012], [0.011, -0.05], [0, -0.09], [-0.01, -0.05], [-0.008, -0.012]], 0.0016, { m: xf(c.toArray(), [0, 0.6 + i, 0.18]) });
    }
  },
});

reg({
  id: 'chainblade',
  label: 'Chain blade',
  about: 'A sword that is a saw: an engine block with a guard over the fist, and 62 cm of bar with a toothed chain running round it, its teeth to +Z and -Z. `Slash`, `Attack`, `GreatSlash`.',
  kind: 'weapon',
  ...filed('scifi wasteland | horror'),
  channels: { main: { label: 'Housing', color: '#8a2a22', kind: 'metal' }, bar: { label: 'Bar', color: '#5b636a', kind: 'metal' }, teeth: { label: 'Chain', color: '#c2c9cd', kind: 'metal' }, grip: { label: 'Grip', color: '#1d1f22', kind: 'rubber' }, glow: { label: 'Lamp', color: '#ff9a3a', kind: 'glow' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0145 * hand;
    rod(m('grip'), sk, r, -0.1, 0.07, { flat: 1.2 });
    for (let i = 0; i < 5; i++) rod(m('grip'), sk, r * 1.09, -0.075 + i * 0.03, -0.065 + i * 0.03, { flat: 1.2 });
    // the housing over the thumb, the guard down before the fingers, a pipe out of its back
    cut(m('main'), sk, [[-0.06, 0.07], [0.055, 0.07], [0.06, 0.1], [0.05, 0.185], [-0.05, 0.185], [-0.066, 0.13]], 0.046, { m: EDGE });
    sweep(m('main'), [v3(0, 0.085, 0.05), v3(0, 0.05, 0.068), v3(0, -0.06, 0.064), v3(0, -0.098, 0.036), v3(0, -0.102, 0)], (): [number, number] => [0.0125, 0.0045], sk, { cols: 4, caps: true, up: DOWN });
    for (let i = 0; i < 3; i++) box(m('bar'), xf([0.0236, 0.105 + i * 0.02, -0.01]), [0.002, 0.008, 0.06], sk);
    for (const dz of [0, 0.018]) sweep(m('bar'), [v3(-0.012, 0.12 + dz, -0.055), v3(-0.012, 0.125 + dz, -0.084), v3(-0.012, 0.155 + dz, -0.094)], 0.0068, sk, { cols: 7, caps: true });
    ball(m(worn >= 3 ? 'bar' : 'glow'), xf([-0.0235, 0.15, 0.024], [0, 0, 0], [0.004, 0.008, 0.008]), sk, { rows: 4, cols: 8 });
    // the bar and the chain round it
    const W = 0.026, T = 0.72, B = 0.18, loop = [...Array.from({ length: 13 }, (_, i) => [W, lerp(B, T, i / 12)]), ...arc(0, T, W, 15, 165, 6), ...Array.from({ length: 13 }, (_, i) => [-W, lerp(T, B, i / 12)])] as [number, number][];
    cut(m('bar'), sk, [[-W + 0.003, B], [W - 0.003, B], ...arc(0, T, W - 0.003, 0, 180, 8)], 0.009, { m: EDGE });
    for (const y of [0.3, 0.42, 0.54]) box(m('main'), xf([0, y, 0]), [0.0105, 0.05, 0.014], sk);
    for (let i = 0; i + 1 < loop.length; i++) for (const f of [0.25, 0.75]) {
      if (worn >= 2 && i % 9 === 4) continue;
      const [z0, y0] = loop[i], [z1, y1] = loop[i + 1], z = lerp(z0, z1, f), y = lerp(y0, y1, f), a = Math.atan2(y1 - y0, z1 - z0);
      cut(m('teeth'), sk, [[-0.009, -0.004], [0.009, -0.004], [0.006, 0.004], [0.003, -0.012 + 0.02 * 1.05], [-0.004, 0.003]].map(([p, q]): [number, number] => [z + p * Math.cos(a) + q * Math.sin(a), y + p * Math.sin(a) - q * Math.cos(a)]), 0.0062, { m: EDGE });
    }
  },
});

reg({
  id: 'vibroknife',
  label: 'Vibro knife',
  about: 'A fighting knife with a cell in its hilt and an edge that hums: a ribbed grip, a stub of a guard and a clipped blade 23 cm out past the thumb with a lit line along its edge (+Z). `Stab`, `Slash`, `Attack`.',
  kind: 'weapon',
  ...filed('scifi'),
  channels: { blade: { label: 'Blade', color: '#6f7a84', kind: 'metal' }, glow: { label: 'Edge', color: '#5ad7ff', kind: 'glow' }, grip: { label: 'Grip', color: '#1f2329', kind: 'rubber' }, trim: { label: 'Cell & guard', color: '#aab2b8', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.013 * hand;
    rod(m('grip'), sk, r, -0.07, 0.056, { flat: 1.3 });
    for (let i = 0; i < 5; i++) rod(m('grip'), sk, r * 1.1, -0.056 + i * 0.022, -0.047 + i * 0.022, { flat: 1.3 });
    rod(m('trim'), sk, r * 1.02, -0.088, -0.068, { flat: 1.3 });
    box(m('glow'), xf([0, -0.0895, 0]), [0.008, 0.002, 0.016], sk);
    box(m('trim'), xf([0, 0.063, 0.004]), [0.024, 0.016, 0.056], sk);
    cut(m('blade'), sk, [[-0.014, 0.07], [0.014, 0.07], [0.0145, 0.21], [0.006, 0.262], [-0.004, 0.24], [-0.014, 0.215]], 0.0062, { m: EDGE });
    cut(m('trim'), sk, [[-0.009, 0.08], [-0.002, 0.08], [-0.002, 0.18], [-0.009, 0.195]], 0.0076, { m: EDGE });
    if (worn < 3) cut(m('glow'), sk, [[0.0135, 0.076], [0.0172, 0.076], [0.0176, 0.211], [0.0075, 0.27], [0.0055, 0.262], [0.0142, 0.209]], 0.0024, { m: EDGE });
  },
});
