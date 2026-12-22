import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG } from '../core/math';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { cut, EDGE, PALM, reg, rod } from './base';
import { collar, haft } from './field';
import { bail, hung } from './house';
import { filed } from '../parts/worlds';

// The crafts and the building site: what is made, mended and broken up with.

reg({
  id: 'sledgehammer',
  label: 'Sledgehammer',
  about: 'A long-hafted sledgehammer, a plain steel head 80 cm out past the thumb with a face to the grip\'s +Z and -Z: for posts, wedges, walls. Swung with both hands. `Smash` (preferred).',
  kind: 'tool',
  channels: { handle: { label: 'Haft', color: '#a9783f', kind: 'plastic' }, head: { label: 'Head', color: '#3d4148', kind: 'metal' }, trim: { label: 'Faces', color: '#9aa1a6', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0155 * hand;
    haft(m('handle'), sk, r, -0.12, 0.86, { swell: 1.25 });
    box(m('head'), xf([0, 0.82, 0]), [0.062, 0.066, 0.15], sk);
    for (const s of [-1, 1]) box(m('trim'), xf([0, 0.82, s * 0.082], [0, 0, 0.785]), [0.05, 0.05, worn >= 2 ? 0.02 : 0.016], sk);
    collar(m('head'), sk, r + 0.003, 0.775, 0.016);
  },
});

reg({
  id: 'screwdriver',
  label: 'Screwdriver',
  about: 'A screwdriver with a fluted handle in the fist and 13 cm of blade out past the thumb. `Repair` (preferred).',
  kind: 'tool',
  ...filed('modern scifi wasteland'),
  channels: { handle: { label: 'Handle', color: '#b8402e', kind: 'plastic' }, main: { label: 'Blade', color: '#aab2b8', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const r = 0.0145 * hand;
    sweep(m('handle'), [-0.055, -0.04, 0.0, 0.035, 0.05].map((y) => new Vector3(0, y, 0)), (f) => r * (0.8 + 0.25 * Math.sin(f * Math.PI)), sk, { cols: 6, caps: true });
    collar(m('main'), sk, 0.008, 0.054, 0.01);
    rod(m('main'), sk, 0.0036, 0.05, 0.17, { segs: 6 });
    box(m('main'), xf([0, 0.176, 0]), [0.0018, 0.016, 0.0075], sk);
    cyl(m('handle'), xf([0, -0.058, 0]), r * 0.7, r * 0.5, 0.008, sk, 6);
  },
});

reg({
  id: 'saw',
  label: 'Hand saw',
  about: 'A carpenter\'s hand saw: a closed wooden handle in the fist and 52 cm of toothed blade out along the knuckles (+Z), its teeth down (-Y). `Saw` (preferred).',
  kind: 'tool',
  channels: { handle: { label: 'Handle', color: '#8a5a32', kind: 'plastic' }, blade: { label: 'Blade', color: '#b9c0c4', kind: 'metal' }, trim: { label: 'Rivets', color: '#b79a54', kind: 'metal' } },
  grip: 'handle',
  thick: [0.026, 0.038],
  build({ m, sk, hand, worn }) {
    const r = 0.013 * hand;
    // the handle: the bar the fist closes on, and a loop of wood round the fingers before it
    rod(m('handle'), sk, r, -0.055, 0.055, { flat: 1.25 });
    cut(m('handle'), sk, [[-0.02, -0.07], [0.075, -0.08], [0.1, -0.02], [0.095, 0.05], [0.06, 0.075], [-0.02, 0.07]], 0.022, { m: EDGE, holes: [[[0.018, -0.05], [0.052, -0.052], [0.058, 0.04], [0.018, 0.048]]] });
    // the blade, tapering to its toe, with teeth cut along the lower edge (some gone from one that is worn)
    const teeth: [number, number][] = [];
    for (let i = 0; i <= 22; i++) {
      const z = 0.6 - i * 0.0235, y = -0.035 - 0.03 * (i / 22);
      teeth.push([z, y], [z - 0.012, y + (worn >= 2 && i % 7 === 3 ? 0 : -0.009)]);
    }
    cut(m('blade'), sk, [[0.07, 0.055], [0.6, 0.0], ...teeth, [0.07, -0.068]], 0.0022, { m: EDGE });
    for (const [z, y] of [[0.082, 0.03], [0.086, -0.04]]) cyl(m('trim'), xf([0, y, z], [0, 0, Math.PI / 2]), 0.006, 0.006, 0.026, sk, 8);
  },
});

/** The chisel of `Chisel`: how far its struck end is over the middle of the fist, and its edge under it. */
export const CHISEL = { head: 0.078, edge: 0.135 };

reg({
  id: 'chisel',
  label: 'Chisel',
  about: 'A carpenter\'s chisel: a wooden handle in the fist with an iron hoop round its struck end, 8 cm over the fist, and a steel blade out of the bottom of the fist to a bevelled edge 13.5 cm under it. Held in the left hand on the work and struck with the mallet. `Chisel`.',
  kind: 'tool',
  channels: { handle: { label: 'Handle', color: '#b8863f', kind: 'plastic' }, main: { label: 'Blade', color: '#aab2b8', kind: 'metal' }, trim: { label: 'Hoop & ferrule', color: '#5a5d61', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0145 * hand;
    sweep(m('handle'), [-0.045, -0.03, 0.01, 0.05, CHISEL.head - 0.004].map((y) => new Vector3(0, y, 0)), (f) => r * (0.82 + 0.26 * Math.sin(f * Math.PI * 0.8)), sk, { cols: 7, caps: true });
    // a hoop round the end that is struck (mushroomed over on a worn one), a ferrule where the blade goes in
    collar(m('trim'), sk, r * 0.92, CHISEL.head - 0.012, 0.012);
    if (worn >= 2) cyl(m('handle'), xf([0, CHISEL.head - 0.001, 0]), r * 1.12, r * 0.95, 0.007, sk, 7);
    collar(m('trim'), sk, r * 0.8, -0.052, 0.014);
    // the blade: a flat bar, broader at the edge, bevelled on one face (a corner gone from a torn one)
    box(m('main'), xf([0, -0.09, 0]), [0.015, 0.07, 0.006], sk);
    cut(m('main'), sk, [[-0.0075, -0.1], [0.0075, -0.1], [0.0125, -0.12], [0.0125, -CHISEL.edge], [worn >= 3 ? -0.004 : -0.0125, -CHISEL.edge], [-0.0125, worn >= 3 ? -0.126 : -CHISEL.edge], [-0.0125, -0.12]], 0.0055);
    box(m('trim'), xf([0, -CHISEL.edge + 0.006, 0.0032], [0.5, 0, 0]), [0.024, 0.012, 0.0012], sk);
  },
  spots: () => ({ head: [0, CHISEL.head, 0], edge: [0, -CHISEL.edge, 0] }),
});

reg({
  id: 'pliers',
  label: 'Pliers',
  about: 'A pair of pliers: two sleeved handles in the fist, the joint at the thumb and blunt ribbed jaws 13 cm past it (the sleeve gone from one handle when they are worn). `Repair`.',
  kind: 'tool',
  ...filed('steam-modern scifi wasteland'),
  channels: { handle: { label: 'Sleeves', color: '#b8402e', kind: 'rubber' }, main: { label: 'Steel', color: '#8f979d', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0065 * hand;
    for (const s of [-1, 1]) {
      // each handle bows out from the joint and comes in again at its end
      const pts = [-0.085, -0.04, 0.01, 0.05].map((y, i) => new Vector3(0, y, s * [0.011, 0.014, 0.011, 0.003][i]));
      sweep(m('main'), pts, r * 0.75, sk, { cols: 5, caps: true });
      if (!(worn >= 2 && s > 0)) sweep(m('handle'), pts.slice(0, 3), r * 1.2, sk, { cols: 6, caps: true });
      box(m('main'), xf([0, 0.1, s * 0.006], [s * 0.05, 0, 0]), [0.012, 0.07, 0.0105], sk);
    }
    cyl(m('main'), xf([0, 0.062, 0], [0, 0, 90 * DEG]), 0.012, 0.012, 0.016, sk, 8);
  },
});

reg({
  id: 'brush',
  label: 'Paint brush',
  about: 'A small round brush in the fingertips as a pen is held, its hairs down and loaded with paint, a brass ferrule over them: `Write` paints with it as it writes.',
  kind: 'tool',
  channels: { main: { label: 'Handle', color: '#7a2f2a', kind: 'plastic' }, trim: { label: 'Ferrule', color: '#c9a44a', kind: 'metal' }, paint: { label: 'Paint', color: '#2f5a8a', kind: 'felt' } },
  grip: 'item',
  pinch: true,
  build({ m, sk, worn }) {
    rod(m('main'), sk, 0.0026, -0.012, 0.15, { r1: 0.0042, segs: 6 });
    rod(m('trim'), sk, 0.0044, -0.03, -0.012, { segs: 6 });
    // the hairs, drawn to a point (splayed on a brush that was left standing on them)
    rod(m('paint'), sk, worn >= 2 ? 0.004 : 0.0008, -0.052, -0.03, { r1: 0.0044, segs: 6 });
  },
});

reg({
  id: 'wallbrush',
  label: 'Wall brush',
  about: 'A flat brush a hand wide for walls, doors and fences: a wooden handle in the fist, a tin band, and a block of hairs out past the thumb, 19 cm in all and loaded with paint; its broad face to the grip\'s +Z. `Paint` (preferred).',
  kind: 'tool',
  channels: { main: { label: 'Handle', color: '#b88a4a', kind: 'plastic' }, trim: { label: 'Band', color: '#9aa1a6', kind: 'metal' }, paint: { label: 'Hairs & paint', color: '#d8d2c0', kind: 'felt' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    rod(m('main'), sk, 0.012 * hand, -0.055, 0.06, { r1: 0.014 * hand, segs: 8 });
    box(m('main'), xf([0, 0.07, 0]), [0.07, 0.03, 0.02], sk);
    box(m('trim'), xf([0, 0.098, 0]), [0.088, 0.03, 0.024], sk);
    // the hairs, in three locks so that they read as hairs (worn short and splayed on an old brush)
    const len = worn >= 2 ? 0.055 : 0.075;
    for (const i of [-1, 0, 1]) box(m('paint'), xf([i * 0.028, 0.112 + len / 2, 0], [0, 0, i * (worn >= 2 ? -0.1 : -0.02)]), [0.027, len + (i ? 0 : 0.006), 0.018], sk);
  },
});

reg({
  id: 'paintcan',
  label: 'Paint can',
  about: 'A tin of paint hung from the fist by its wire bail: it hangs to +Z, 27 cm from the fist to its foot, 17 cm across, a paper label round it and runs of paint down its side. The paint in it is a mesh of its own (`paintcan_paint`). `Paint` (preferred) has it in the left hand; `CarryHung`.',
  kind: 'vessel',
  ...filed('steam-modern wasteland'),
  channels: { main: { label: 'Tin', color: '#aab2b8', kind: 'metal' }, label: { label: 'Label', color: '#e6dcc0', kind: 'felt' }, paint: { label: 'Paint', color: '#d8d2c0', kind: 'plastic' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand, worn }) {
    const H = 0.17, R = 0.084, RISE = 0.1, DROP = H + RISE, at = hung(DROP);
    lathe(m('main'), [[0, 0], [R, 0], [R, H], [R - 0.008, H], [R - 0.01, 0.014], [0, 0.014]], at, sk, { cols: 18 });
    for (const y of [0.004, H - 0.01]) lathe(m('main'), [[R + 0.0005, y - 0.004], [R + 0.004, y], [R + 0.0005, y + 0.006]], at, sk, { cols: 18 });
    lathe(m('label'), [[R + 0.0012, 0.03], [R + 0.0012, H - 0.035]], at, sk, { cols: 18 });
    lathe(m('paint'), [[0, H - 0.03], [R - 0.009, H - 0.03]], at, sk, { cols: 14 });
    // what has run over the rim and down the side (more of it on a can that has seen some walls)
    for (const [a, l] of ([[0.6, 0.07], [2.4, 0.045], [4.1, 0.1], [5.2, 0.05]] as const).slice(0, worn >= 2 ? 4 : 2)) {
      sweep(m('paint'), [0, 0.5, 1].map((f) => new Vector3(Math.cos(a) * (R + 0.002), H + 0.002 - l * f, Math.sin(a) * (R + 0.002)).applyMatrix4(at)), (f) => 0.006 * (1 - 0.5 * f), sk, { cols: 5, caps: true });
    }
    sweep(m('main'), bail(R + 0.003, RISE), 0.0024, sk, { cols: 5 });
    cyl(m('main'), xf(), 0.008 * hand, 0.008 * hand, 0.07, sk, 6);
  },
  spots: () => ({ foot: [0, 0, 0.27], up: [0, 0, -1] }),
});

reg({
  id: 'tongs',
  label: 'Smith\'s tongs',
  about: 'A smith\'s tongs: two iron reins in the fist, the rivet 31 cm out past the thumb and flat jaws to 42 cm, shut on a bar of hot iron that lies on along them to 54 cm. The iron is a mesh of its own (`tongs_glow`): hide it for bare tongs, at a hearth or a fire. `Forge` (preferred) has them in the left hand.',
  kind: 'tool',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Iron', color: '#3d4148', kind: 'metal' }, glow: { label: 'Hot iron', color: '#ff8a3a', kind: 'glow' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const v = ([x, y, z]: number[]) => new Vector3(x, y, z), g = 0.009 * hand + 0.004;
    for (const s of [-1, 1]) {
      // each rein runs from its end through the fist, crosses the other at the rivet and ends in a flat jaw
      sweep(m('main'), [[0, -0.11, s * (g + 0.004)], [0, 0, s * g], [0, 0.2, s * g * 0.9], [0, 0.31, 0]].map(v), 0.0058, sk, { cols: 5, caps: true });
      box(m('main'), xf([0, 0.365, -s * 0.0135], [s * 0.03, 0, 0]), [0.026, 0.115, 0.007], sk);
    }
    cyl(m('main'), xf([0, 0.31, 0], [90 * DEG, 0, 0]), 0.011, 0.011, 0.026, sk, 8);
    if (worn < 3) box(m('glow'), xf([0, 0.455, 0]), [0.034, 0.17, 0.019], sk);
  },
  spots: () => ({ work: [0, 0.5, 0] }),
});

reg({
  id: 'minelamp',
  label: 'Miner\'s lamp',
  about: 'A miner\'s safety lamp: a brass tank, a short glass with the flame in it behind three pillars, a tall bonnet of steel gauze and a ring on top, hung from the fist: it hangs to +Z, 31 cm from the fist to its foot. The flame is a mesh of its own (`minelamp_glow`): hide it for a lamp that is out. `CarryHung`.',
  kind: 'light',
  ...filed('steam-modern wasteland'),
  channels: { main: { label: 'Brass', color: '#b79a54', kind: 'metal' }, trim: { label: 'Bonnet & ring', color: '#5a5d61', kind: 'metal' }, glass: { label: 'Glass', color: '#f0e6c0', kind: 'glass', opacity: 0.4 }, glow: { label: 'Flame', color: '#ffc24a', kind: 'glow' } },
  grip: 'handle',
  thick: [0.014, 0.02],
  hangs: true,
  build({ m, sk, hand, worn }) {
    const TOP = 0.23, RISE = 0.08, DROP = TOP + RISE, at = hung(DROP);
    lathe(m('main'), [[0, 0], [0.043, 0], [0.046, 0.008], [0.046, 0.05], [0.036, 0.058], [0, 0.058]], at, sk, { cols: 12 });
    for (const y of [0.014, 0.04]) lathe(m('main'), [[0.0465, y - 0.004], [0.0495, y], [0.0465, y + 0.004]], at, sk, { cols: 12 });
    lathe(m('glass'), [[0.03, 0.058], [0.03, 0.105]], at, sk, worn >= 3 ? { cols: 10, arc: [1.2, 6.283] } : { cols: 10 });
    lathe(m('glow'), [[0, 0.06], [0.009, 0.068], [0.007, 0.082], [0, 0.097]], at, sk, { cols: 6 });
    for (const a of [0.5, 2.6, 4.7]) sweep(m('main'), [0.056, 0.108].map((y) => new Vector3(Math.cos(a) * 0.037, y, Math.sin(a) * 0.037).applyMatrix4(at)), 0.0036, sk, { cols: 5 });
    lathe(m('main'), [[0.03, 0.103], [0.041, 0.106], [0.041, 0.116], [0.03, 0.119]], at, sk, { cols: 12 });
    // the bonnet of gauze, ribbed, under a cap (dented on a lamp that has been dropped)
    lathe(m('trim'), [[0.03, 0.118], [0.03, 0.2], [0.034, 0.203], [0.034, 0.212], [0.016, TOP - 0.004], [0, TOP]], at, sk, { cols: 12, warp: worn >= 2 ? (q) => void (q.y > 0.14 && q.y < 0.19 && q.x > 0.01 && (q.x *= 0.8)) : undefined });
    for (const y of [0.14, 0.16, 0.18]) lathe(m('trim'), [[0.0305, y - 0.003], [0.033, y], [0.0305, y + 0.003]], at, sk, { cols: 12 });
    sweep(m('trim'), bail(0.02, RISE), 0.003, sk, { cols: 5 });
    cyl(m('trim'), xf(), 0.008 * hand, 0.008 * hand, 0.06, sk, 6);
  },
  spots: () => ({ foot: [0, 0, 0.31], up: [0, 0, -1] }),
});

reg({
  id: 'needle',
  label: 'Needle and thread',
  about: 'A sewing needle pinched in the fingertips, its point down and 3.5 cm under them, with an arm\'s length of thread through its eye that trails away below (a frayed stub of it on a needle at `torn`). Drawn larger than life, as a needle has to be to be seen. `Sew` (preferred).',
  kind: 'tool',
  channels: { main: { label: 'Needle', color: '#c9d0d4', kind: 'metal' }, thread: { label: 'Thread', color: '#b2452f', kind: 'felt' } },
  grip: 'item',
  pinch: true,
  build({ m, sk, worn }) {
    rod(m('main'), sk, 0.0004, -0.035, 0.03, { r1: 0.0019, segs: 5 });
    const v = ([x, y, z]: number[]) => new Vector3(x, y, z), run = [[0, 0.03, 0], [0.006, 0.05, 0.004], [0.022, 0.05, 0.01], [0.034, 0.0, 0.012], [0.03, -0.09, 0.004], [0.05, -0.2, -0.01], [0.04, -0.3, 0]];
    sweep(m('thread'), run.slice(0, worn >= 3 ? 4 : 7).map(v), 0.0016, sk, { cols: 4, caps: true });
  },
});

/** The chainsaw: where its front handle is from the middle of the rear fist (up the grip, and out along the knuckles). */
export const CHAINSAW = { up: 0.15, ahead: 0.31 };
/** The power drill: how far over the middle of the fist its bit lies, and how far out along the knuckles its point is. */
export const DRILL = { up: 0.065, tip: 0.26 };

reg({
  id: 'chainsaw',
  label: 'Chainsaw',
  about: 'A chainsaw: the rear handle in the fist, the engine ahead of it under a hoop of a front handle for the other hand (15 cm up the grip, 31 cm out along the knuckles), and a guide bar with its chain out to 82 cm (+Z). The chain is gone from one at `torn`. `Chainsaw` (preferred).',
  kind: 'tool',
  ...filed('modern wasteland'),
  channels: { main: { label: 'Body', color: '#c9772a', kind: 'plastic' }, trim: { label: 'Covers & guard', color: '#2a2d33', kind: 'plastic' }, handle: { label: 'Handles', color: '#3a3d42', kind: 'rubber' }, bar: { label: 'Guide bar', color: '#b9c0c4', kind: 'metal' }, chain: { label: 'Chain', color: '#4a4e54', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.014 * hand, v = ([x, y, z]: number[]) => new Vector3(x, y, z);
    // the rear handle: the bar in the fist, closed to a loop by the engine's tail above and the guard below
    rod(m('handle'), sk, r, -0.06, 0.06, { segs: 8 });
    box(m('trim'), xf([0, 0.07, 0.06]), [0.032, 0.026, 0.15], sk);
    box(m('trim'), xf([0, -0.068, 0.07]), [0.03, 0.018, 0.17], sk);
    box(m('main'), xf([0, 0.0, 0.25]), [0.11, 0.17, 0.24], sk);
    box(m('trim'), xf([0, 0.098, 0.24]), [0.09, 0.03, 0.18], sk);
    cyl(m('trim'), xf([0.058, -0.005, 0.25], [0, 0, 90 * DEG]), 0.06, 0.06, 0.014, sk, 10);
    cyl(m('main'), xf([0.068, -0.005, 0.25], [0, 0, 90 * DEG]), 0.022, 0.022, 0.012, sk, 8);
    // the front handle, a hoop over the body, and the hand guard before it
    sweep(m('handle'), [[-0.085, -0.07, 0.3], [-0.092, 0.08, 0.3], [-0.05, CHAINSAW.up, CHAINSAW.ahead], [0.05, CHAINSAW.up, CHAINSAW.ahead], [0.092, 0.08, 0.3], [0.085, -0.07, 0.3]].map(v), 0.011, sk, { cols: 6, caps: true });
    box(m('trim'), xf([0, 0.15, 0.385], [-0.35, 0, 0]), [0.1, 0.085, 0.008], sk);
    // the bar, and the chain round it with a cutter every few links
    cut(m('bar'), sk, [[0.36, 0.034], [0.775, 0.03], [0.812, 0], [0.775, -0.03], [0.36, -0.034]], 0.006, { m: EDGE });
    if (worn < 3) {
      cut(m('chain'), sk, [[0.36, 0.042], [0.78, 0.038], [0.824, 0], [0.78, -0.038], [0.36, -0.042]], 0.0034, { m: EDGE });
      for (let i = 0; i < 9; i++) for (const s of [-1, 1]) box(m('chain'), xf([0, s * (0.0445 - 0.0005 * i), 0.385 + i * 0.048 + (s > 0 ? 0 : 0.024)]), [0.006, 0.009, 0.014], sk);
    }
  },
  spots: () => ({ second: [0, CHAINSAW.up, CHAINSAW.ahead], tip: [0, 0, 0.82] }),
});

reg({
  id: 'drill',
  label: 'Power drill',
  about: 'A cordless drill: a pistol grip in the fist over a block of a battery, the body out along the knuckles 6.5 cm over the fist, a chuck and a bit whose point is 26 cm out (+Z; the bit snapped short on one at `torn`). `Drill` (preferred); `Repair`.',
  kind: 'tool',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Body', color: '#2f6f8a', kind: 'plastic' }, handle: { label: 'Grip', color: '#2a2d33', kind: 'rubber' }, trim: { label: 'Battery & trigger', color: '#1f2226', kind: 'plastic' }, chuck: { label: 'Chuck & bit', color: '#aab2b8', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.016 * hand, Y = DRILL.up, Z = xf([0, 0, 0], [90 * DEG, 0, 0]);
    rod(m('handle'), sk, r, -0.062, Y - 0.02, { segs: 8, flat: 1.2 });
    box(m('trim'), xf([0, -0.085, 0.012]), [0.052, 0.042, 0.09], sk);
    box(m('trim'), xf([0, 0.018, 0.022]), [0.012, 0.028, 0.014], sk);
    // the body, a barrel along the knuckles with a collar for the clutch, then the chuck and the bit
    const along = (z: number) => xf([0, Y, z]).multiply(Z);
    cyl(m('main'), along(0.03), 0.031, 0.031, 0.15, sk, 10);
    cyl(m('main'), along(-0.05), 0.026, 0.031, 0.014, sk, 10);
    cyl(m('trim'), along(0.112), 0.033, 0.033, 0.02, sk, 10);
    cyl(m('chuck'), along(0.147), 0.022, 0.013, 0.05, sk, 8);
    const bit = worn >= 3 ? 0.03 : DRILL.tip - 0.172;
    cyl(m('chuck'), along(0.172 + bit / 2), 0.0042, 0.0042, bit, sk, 6);
  },
  spots: () => ({ tip: [0, DRILL.up, DRILL.tip] }),
});

/** The breaker: how far along the bar the other fist is, and how far under the bar the point of its steel. */
export const JACKHAMMER = { apart: 0.28, down: 0.95 };

reg({
  id: 'jackhammer',
  label: 'Jackhammer',
  about: 'A road breaker held by a bar across its top with the backs of the hands up: this fist on one end of the bar, the other 28 cm along it (+Y), the heavy body between them and down from the palms (the grip\'s +X) to a steel whose point is 95 cm under the bar, an air hose off its head (the steel blunted when worn, the hose gone at `torn`). `Jackhammer` (preferred).',
  kind: 'tool',
  ...filed('modern wasteland'),
  channels: { main: { label: 'Body', color: '#c9a02a', kind: 'metal' }, handle: { label: 'Grips', color: '#2a2d33', kind: 'rubber' }, trim: { label: 'Collars & head', color: '#4a4e54', kind: 'metal' }, steel: { label: 'Steel', color: '#8f979d', kind: 'metal' }, hose: { label: 'Hose', color: '#1f2226', kind: 'rubber' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.015 * hand, A = JACKHAMMER.apart, mid = A / 2, v = ([x, y, z]: number[]) => new Vector3(x, y, z);
    const down = (x: number) => xf([x, mid, 0], [0, 0, -90 * DEG]);
    rod(m('trim'), sk, 0.011, -0.07, A + 0.07, { segs: 6 });
    for (const y of [0, A]) rod(m('handle'), sk, r, y - 0.06, y + 0.06, { segs: 8 });
    box(m('trim'), xf([0.02, mid, 0]), [0.09, 0.1, 0.085], sk);
    cyl(m('main'), down(0.27), 0.048, 0.044, 0.42, sk, 10);
    for (const x of [0.1, 0.3, 0.46]) cyl(m('trim'), down(x), 0.052, 0.052, 0.03, sk, 10);
    cyl(m('trim'), down(0.53), 0.04, 0.026, 0.1, sk, 8);
    cyl(m('steel'), down(0.74), 0.017, 0.017, 0.34, sk, 6);
    cyl(m('steel'), down(worn >= 2 ? 0.925 : 0.93), 0.017, worn >= 2 ? 0.01 : 0.002, worn >= 2 ? 0.03 : 0.04, sk, 6);
    if (worn < 3) sweep(m('hose'), [[0.0, mid, -0.045], [-0.05, mid, -0.11], [0.02, mid + 0.03, -0.2], [0.2, mid + 0.06, -0.26], [0.45, mid + 0.08, -0.3]].map(v), 0.013, sk, { cols: 6, caps: true });
  },
  spots: () => ({ second: [0, JACKHAMMER.apart, 0], tip: [JACKHAMMER.down, JACKHAMMER.apart / 2, 0] }),
});

reg({
  id: 'plasmacutter',
  label: 'Plasma cutter',
  about: 'A hand cutter of a later age in the place of the gas torch: a block of a body over the grip with a power cell at its butt and cooling fins down its back, a head that turns to the grip\'s +Z and a short blade of light from it, 24 cm from the fist and 9 cm off its line. The blade is a mesh of its own (`plasmacutter_glow`; out on one at `torn`). `Weld`.',
  kind: 'tool',
  ...filed('scifi wasteland'),
  channels: { main: { label: 'Body', color: '#d9dcdf', kind: 'plastic' }, handle: { label: 'Grip', color: '#2a2d33', kind: 'rubber' }, trim: { label: 'Head, fins & cell', color: '#4a4e54', kind: 'metal' }, accent: { label: 'Stripe', color: '#e0802a', kind: 'plastic' }, glow: { label: 'Blade of light', color: '#9fe8ff', kind: 'glow' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0145 * hand, v = ([x, y, z]: number[]) => new Vector3(x, y, z);
    rod(m('handle'), sk, r, -0.055, 0.06, { segs: 8, flat: 1.15 });
    cyl(m('trim'), xf([0, -0.075, 0]), 0.021, 0.021, 0.04, sk, 8);
    box(m('main'), xf([0, 0.13, 0]), [0.04, 0.14, 0.05], sk);
    box(m('accent'), xf([0, 0.13, 0.0255]), [0.041, 0.03, 0.002], sk);
    for (const y of [0.085, 0.11, 0.135, 0.16, 0.185]) box(m('trim'), xf([0, y, -0.03]), [0.034, 0.008, 0.016], sk);
    // the head turns to the work, a ring round its nozzle
    sweep(m('trim'), [[0, 0.2, 0], [0, 0.228, 0.006], [0, 0.24, 0.028], [0, 0.24, 0.056]].map(v), (f) => 0.017 - 0.005 * f, sk, { cols: 6, caps: true });
    cyl(m('accent'), xf([0, 0.24, 0.05], [90 * DEG, 0, 0]), 0.016, 0.016, 0.008, sk, 8);
    if (worn < 3) sweep(m('glow'), [[0, 0.24, 0.056], [0, 0.24, 0.09], [0, 0.24, 0.14]].map(v), (f) => 0.008 * (1 - 0.7 * f), sk, { cols: 6, caps: true });
  },
});

reg({
  id: 'rule',
  label: 'Rule',
  about: 'A wooden rule 60 cm long with brass ends, marked off in fingers and hands: it lies flat on a table under the flat of the left hand, as the clipboard lies on it, its marked face up against the palm, its length across the palm (+X) and most of it out to the right. `Measure`.',
  kind: 'tool',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Wood', color: '#d2b06c', kind: 'plastic' }, metal: { label: 'Ends', color: '#b8923e', kind: 'metal' }, lines: { label: 'Marks', color: '#2f2a24', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    // under the palm of a hand laid on it: its marked face to the palm, 1.8 cm from the grip point, the table at +Z
    const z = -PALM * hand, LEN = 0.6, W = 0.034, T = 0.005, cx = -0.15, x0 = cx - LEN / 2;
    box(m('main'), xf([cx, 0, z + T / 2]), [LEN, W, T], sk);
    for (const s of [-1, 1]) box(m('metal'), xf([cx + s * (LEN / 2 - 0.006), 0, z + T / 2]), [0.013, W + 0.001, T + 0.001], sk);
    // a mark every 2 cm along the far edge, a long one every 10 (rubbed off the middle of an old rule)
    for (let i = 1; i < 30; i++) {
      if (worn >= 2 && i > 11 && i < 17) continue;
      const long = i % 5 === 0, len = long ? 0.016 : 0.008;
      box(m('lines'), xf([x0 + i * 0.02, W / 2 - len / 2, z - 0.0002]), [long ? 0.0022 : 0.0014, len, 0.0005], sk);
    }
  },
});

reg({
  id: 'masontrowel',
  label: "Mason's trowel",
  about: 'A bricklayer\'s trowel: a wooden handle in the fist, a cranked neck and a flat pointed blade 11 to 31 cm past the thumb, 3 cm to the grip\'s +Z of the handle (the knuckles\' side, so the blade is under the fist as it spreads), a little mortar on it. `Lay` (preferred).',
  kind: 'tool',
  ...filed('ancient medieval-modern wasteland'),
  channels: { handle: { label: 'Handle', color: '#7a5230', kind: 'plastic' }, blade: { label: 'Blade', color: '#9aa1a6', kind: 'metal' }, trim: { label: 'Mortar', color: '#b9b3a6', kind: 'felt' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0135 * hand;
    rod(m('handle'), sk, r, -0.07, 0.05, { r1: r * 0.82 });
    cyl(m('blade'), xf([0, 0.052, 0]), r * 0.9, r * 0.8, 0.012, sk, 8);
    sweep(m('blade'), [new Vector3(0, 0.05, 0), new Vector3(0, 0.08, 0), new Vector3(0, 0.1, 0.026), new Vector3(0, 0.125, 0.03)], 0.005, sk, { cols: 5, caps: true });
    // the blade: a long diamond, its heel round and its point worn blunt on an old one
    const tip = worn >= 2 ? 0.28 : 0.31;
    cut(m('blade'), sk, [[-0.03, 0.11], [0.03, 0.11], [0.056, 0.142], [0.012, tip - 0.01], [0, tip], [-0.012, tip - 0.01], [-0.056, 0.142]], 0.003, { z: 0.03 });
    box(m('trim'), xf([0.006, 0.2, 0.026], [0, 0, 0.2]), [0.04, 0.09, 0.006], sk);
  },
});

reg({
  id: 'weldtorch',
  label: 'Welding torch',
  about: 'A gas torch for welding and cutting: a ribbed grip in the fist under two valve wheels, two brass tubes out past the thumb to a head that turns to the grip\'s +Z, the flame 24 cm from the fist and 9 cm off its line; two hoses leave the butt. The flame is a mesh of its own (`weldtorch_glow`; out on a torch at `torn`). `Weld` (preferred).',
  kind: 'tool',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Grip & hoses', color: '#2a2d33', kind: 'plastic' }, trim: { label: 'Tubes & head', color: '#b79a54', kind: 'metal' }, valve: { label: 'Valve wheels', color: '#a83a2a', kind: 'plastic' }, glow: { label: 'Flame', color: '#7fd0ff', kind: 'glow' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.013 * hand, v = ([x, y, z]: number[]) => new Vector3(x, y, z);
    rod(m('main'), sk, r, -0.06, 0.06, { segs: 8 });
    for (const y of [-0.035, 0, 0.035]) rod(m('main'), sk, r + 0.002, y - 0.004, y + 0.004, { segs: 8 });
    box(m('trim'), xf([0, 0.072, 0]), [0.036, 0.022, 0.024], sk);
    for (const s of [-1, 1]) cyl(m('valve'), xf([s * 0.025, 0.072, 0], [0, 0, 90 * DEG]), 0.012, 0.012, 0.007, sk, 8);
    for (const x of [-0.009, 0.009]) rod(m('trim'), sk, 0.0065, 0.08, 0.2, { x, segs: 6 });
    // the head, where the tubes meet and turn to the nozzle
    sweep(m('trim'), [[0, 0.195, 0], [0, 0.225, 0.006], [0, 0.238, 0.028], [0, 0.24, 0.056]].map(v), (f) => 0.013 - 0.004 * f, sk, { cols: 6, caps: true });
    if (worn < 3) sweep(m('glow'), [[0, 0.24, 0.056], [0, 0.24, 0.08], [0, 0.24, 0.13]].map(v), (f) => 0.011 * (1 - 0.85 * f), sk, { cols: 6, caps: true });
    for (const x of [-0.006, 0.006]) sweep(m('main'), [[x, -0.058, 0], [x, -0.1, -0.006], [x * 2.5, -0.15, -0.032]].map(v), 0.0048, sk, { cols: 5, caps: true });
  },
});

reg({
  id: 'stonehammer',
  label: 'Mason\'s hammer',
  about: 'A mason\'s hammer for cutting stone: a short ash haft and a square block of iron as long as it is deep, its two faces to +Z and -Z, 26 cm up from the fist as the mallet\'s are. `Chisel`, with the `stonechisel`; a blow at need.',
  kind: 'tool',
  ...filed('ancient medieval-modern'),
  channels: { handle: { label: 'Haft', color: '#b08a58', kind: 'plastic' }, head: { label: 'Head', color: '#565c62', kind: 'metal' }, trim: { label: 'Faces & wedge', color: '#9aa0a6', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const y = 0.262, z = 0.055;
    rod(m('handle'), sk, 0.0138 * hand, -0.075, 0.285, { r1: 0.0125, flat: 1.3 });
    box(m('head'), xf([0, y, 0]), [0.056, 0.056, 2 * z - 0.016], sk);
    // the corners taken off towards each face, the faces worn bright (and mushroomed on an old one)
    for (const s of [-1, 1]) {
      lathe(m('head'), [[0.0396, 0], [0.034, 0.008], [0, 0.008]], xf([0, y, s * (z - 0.008)], [s * 90 * DEG, 0, 0]).multiply(xf([0, 0, 0], [0, 45 * DEG, 0])), sk, { cols: 4 });
      box(m('trim'), xf([0, y, s * (z + 0.0006)]), [0.044, 0.044, 0.002], sk);
      if (worn >= 2) box(m('trim'), xf([s * 0.012, y + 0.02, s * (z - 0.002)], [0, 0, 0.3]), [0.028, 0.012, 0.006], sk);
    }
    box(m('trim'), xf([0, 0.2895, 0], [0, 0.2, 0]), [0.004, 0.01, 0.022], sk);
  },
  spots: () => ({ face: [0, 0.262, 0.055] }),
});

reg({
  id: 'stonechisel',
  label: 'Mason\'s chisel',
  about: 'A chisel for stone: an eight-sided bar of steel through the fist with no handle to it, its struck end 8 cm over the fist and burred over by the hammer, drawn out below to a broad edge with teeth, 13.5 cm under it. Held as the carpenter\'s `chisel` is. `Chisel`, with the `stonehammer`.',
  kind: 'tool',
  ...filed('ancient medieval-modern'),
  channels: { main: { label: 'Bar', color: '#5d646b', kind: 'metal' }, trim: { label: 'Edge & struck end', color: '#b4bac0', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0125 * hand;
    lathe(m('main'), [[r, -0.09], [r * 1.02, -0.02], [r * 1.02, 0.05], [r * 0.96, CHISEL.head - 0.01]], xf([0, 0, 0], [0, 22.5 * DEG, 0]), sk, { cols: 8 });
    lathe(m('trim'), [[r * 0.96, CHISEL.head - 0.01], [r * (worn >= 2 ? 1.35 : 1.12), CHISEL.head - 0.004], [r * 0.8, CHISEL.head], [0, CHISEL.head]], xf([0, 0, 0]), sk, { cols: 9 });
    cut(m('main'), sk, [[-r, -0.088], [r, -0.088], [0.017, -0.108], [0.02, -0.122], [-0.02, -0.122], [-0.017, -0.108]], 0.011);
    // the teeth of the edge; one or two are gone from an old one
    for (let i = 0; i < 5; i++) if (!(worn >= 3 && i === 1)) cut(m('trim'), sk, [[-0.02 + i * 0.008, -0.1215], [-0.012 + i * 0.008, -0.1215], [-0.0135 + i * 0.008, -CHISEL.edge], [-0.0185 + i * 0.008, -CHISEL.edge]], 0.0055);
  },
  spots: () => ({ head: [0, CHISEL.head, 0], edge: [0, -CHISEL.edge, 0] }),
});

reg({
  id: 'nails',
  label: 'Nails',
  about: 'A handful of forged nails 7 cm long on the open palm, lying every way, their heads four-sided. `Give`, `Take`.',
  kind: 'tool',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Shanks', color: '#4d5359', kind: 'metal' }, trim: { label: 'Heads', color: '#80878e', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, worn }) {
    // each where it lies (across the palm, along it), the way it points and how high it is on the others
    const lie: [number, number, number, number][] = [[0.004, 0.006, 20, 0], [-0.008, -0.012, 58, 0], [0.018, -0.004, -28, 0.003], [0.002, 0.018, 96, 0.005], [-0.006, 0, 142, 0.007], [0.02, 0.012, 74, 0.009], [0.008, -0.016, -62, 0.0095], [0.006, 0.004, 8, 0.0135], [-0.002, 0.01, 121, 0.016]];
    for (const [i, [x, y, a, up]] of lie.entries()) {
      const at = xf([x, y, -PALM + 0.005 + up], [0, 0, a * DEG]).multiply(xf([0, 0, 0], [0, i % 2 ? 0.14 : -0.1, 0]));
      const bend = worn >= 3 && i % 3 === 0 ? 0.012 : 0;
      sweep(m('main'), [new Vector3(-0.034, bend, 0), new Vector3(-0.006, 0, 0), new Vector3(0.033, 0, 0)].map((p) => p.applyMatrix4(at)), (f) => 0.0008 + 0.0026 * f, sk, { cols: 4, caps: true });
      ball(m('trim'), at.clone().multiply(xf([0.035, 0, 0], [0, 0, 0], [0.003, 0.0072, 0.0072])), sk, { rows: 2, cols: 4 });
    }
  },
});

reg({
  id: 'gavel',
  label: 'Gavel',
  about: 'A small turned hammer of a hard wood, a barrel of a head with a bead round each end: an auctioneer\'s, a judge\'s. Its faces to +Z and -Z. `Auction`, `Hammer`.',
  kind: 'tool',
  ...filed('medieval-modern modern'),
  channels: { main: { label: 'Wood', color: '#6b3a22', kind: 'plastic' }, trim: { label: 'Bands', color: '#c29a4a', kind: 'metal' } },
  grip: 'handle',
  thick: 0.022,
  build({ m, sk, hand }) {
    lathe(m('main'), [[0.004, -0.085], [0.0125, -0.078], [0.0115, -0.05], [0.0095, 0.0], [0.0085, 0.08], [0.0075, 0.15]].map(([r, y]) => [r * hand, y] as [number, number]), xf([0, 0, 0]), sk, { cols: 8 });
    lathe(m('main'), [[0.004, -0.052], [0.026, -0.05], [0.03, -0.043], [0.027, -0.036], [0.031, -0.02], [0.032, 0], [0.031, 0.02], [0.027, 0.036], [0.03, 0.043], [0.026, 0.05], [0.004, 0.052]], xf([0, 0.165, 0], [90 * DEG, 0, 0]), sk, { cols: 12 });
    cyl(m('trim'), xf([0, 0.165, 0], [90 * DEG, 0, 0]), 0.0335, 0.0335, 0.012, sk, 12);
  },
});

reg({
  id: 'sheepshears',
  label: 'Sheep shears',
  about: 'Hand shears of one piece of spring steel: a bow behind the fist, the two shanks through it, and two broad three-cornered blades 16 cm long that close past each other as the hand is shut. `Shear`.',
  kind: 'tool',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Steel', color: '#6d747b', kind: 'metal' }, blade: { label: 'Blades', color: '#b4bcc2', kind: 'metal' }, grip: { label: 'Binding', color: '#7a5a3a', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const w = 0.0135 * hand, bow = Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * 250 * DEG - 35 * DEG; return new Vector3(0, -0.105 - 0.026 * Math.sin(a), 0.026 * Math.cos(a)); });
    sweep(m('main'), [new Vector3(0, 0.055, w), new Vector3(0, -0.06, w), ...bow, new Vector3(0, -0.06, -w), new Vector3(0, 0.055, -w)], () => [0.0075, 0.0036], sk, { cols: 6, caps: true, up: new Vector3(1, 0, 0) });
    for (const s of [1, -1]) {
      sweep(m('grip'), [-0.045, 0, 0.04].map((y) => new Vector3(0, y, s * w)), () => [0.0095, 0.0055], sk, { cols: 6, caps: true, up: new Vector3(1, 0, 0) });
      cut(m('blade'), sk, [[-0.004, 0.05], [0.006, 0.05], [0.03, 0.075], [0.022, 0.12], [0.004, 0.215], [-0.006, 0.21]].map(([z, y]) => [s * z, y] as [number, number]), 0.0034, { m: EDGE, z: s * 0.0018 });
    }
  },
});
