import { Matrix4, Vector3 } from 'three';
import { DEG, lerp, TAU } from '../core/math';
import { sweep } from '../core/builder';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { along, arc, circle, cut, EDGE, FLAT, onPalm, PALM, reg, rod } from './base';
import { bound } from './arms';
import { cordTube } from './cords';
import { filed } from '../parts/worlds';

// Trade, service and machines: what a waiter, a cleaner and a crowd have in hand, and the small machines of the present
// and of the ages after it.

const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);
const round = (r: number) => xf([0, 0, 0], [0, 0, 0], [r, r, r]);
/** A thing that hangs from the fist by what is over its top: built standing on its foot, `drop` under the fist. */
const under = (drop: number) => xf([0, 0, drop], [-90 * DEG, 0, 0]);

reg({
  id: 'menu',
  label: 'Menu',
  about: 'The bill of fare of an inn or a restaurant: a tall folded card in a cover, open on the left hand as the `book` is, its spine on the palm, the dishes and their prices to +Z. `Read`; `Give`.',
  kind: 'writing',
  ...filed('steam-modern scifi'),
  channels: { main: { label: 'Cover', color: '#5a1f28', kind: 'leather' }, paper: { label: 'Card', color: '#f1ead6', kind: 'felt' }, lines: { label: 'Dishes', color: '#3a2f2a', kind: 'felt' }, trim: { label: 'Border & tassel', color: '#c9a040', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    const y = 0.05, z = -PALM * hand, H = 0.3, W = 0.138;
    for (const s of [-1, 1]) {
      const half = xf([s * 0.0014, y, z], [0, s * -14 * DEG, worn >= 3 ? s * 0.02 : 0]), on = (p: [number, number, number]) => half.clone().multiply(xf(p));
      box(m('main'), on([s * W / 2, 0, 0.0014]), [W, H, 0.0028], sk); box(m('paper'), on([s * (W / 2 - 0.001), 0, 0.0034]), [W - 0.012, H - 0.016, 0.0014], sk);
      for (const [w, h, x, dy] of [[W - 0.026, 0.0016, 0, H / 2 - 0.018], [W - 0.026, 0.0016, 0, -H / 2 + 0.018], [0.0016, H - 0.036, -W / 2 + 0.013, 0], [0.0016, H - 0.036, W / 2 - 0.013, 0]]) box(m('trim'), on([s * W / 2 + x, dy, 0.0043]), [w, h, 0.0006], sk);
      box(m('lines'), on([s * W / 2, H / 2 - 0.036, 0.0044]), [0.052, 0.0072, 0.0006], sk);
      for (let i = 0; i < 8; i++) { const dy = H / 2 - 0.062 - i * 0.026; box(m('lines'), on([s * W / 2 - 0.016 - (i % 3) * 0.003, dy, 0.0044]), [0.062 - (i % 3) * 0.006, 0.0034, 0.0006], sk); box(m('lines'), on([s * W / 2 + 0.041, dy, 0.0044]), [0.013, 0.0034, 0.0006], sk); }
    }
    sweep(m('trim'), [v3(0, y + H / 2 + 0.003, z + 0.006), v3(0, y, z + 0.0075), v3(0, y - H / 2 - 0.004, z + 0.006), v3(0.003, y - H / 2 - 0.045, z + 0.002)], 0.0013, sk, { cols: 4 }); lathe(m('trim'), [[0, 0], [0.004, -0.004], [0.0036, -0.01], [0.0058, -0.034], [0, -0.034]], xf([0.003, y - H / 2 - 0.044, z + 0.002]), sk, { cols: 7 });
  },
});

reg({
  id: 'cashbox',
  label: 'Cash box',
  about: 'A shopkeeper\'s steel box with a slot in its lid, a lock and a folding handle on top, 26 cm long and heavy with coin: hung from the fist by the handle to +Z, 14 cm to its foot, or stood on a counter. `CarryHung`; `Give`, `Take`.',
  kind: 'vessel',
  ...filed('steam-modern wasteland'),
  channels: { main: { label: 'Box', color: '#35513f', kind: 'metal' }, trim: { label: 'Edges', color: '#22352a', kind: 'metal' }, metal: { label: 'Lock & handle', color: '#c5a84e', kind: 'metal' } },
  grip: 'handle',
  thick: 0.0124,
  hangs: true,
  build({ m, sk, worn }) {
    const at = under(0.142), put = (p: [number, number, number], r: [number, number, number] = [0, 0, 0]) => at.clone().multiply(xf(p, r)), W = 0.18, L = 0.26, H = 0.105; // standing: across X, long Z
    box(m('main'), put([0, 0.036, 0]), [W, 0.068, L], sk); box(m('main'), put([0, 0.088, 0]), [W + 0.004, 0.032, L + 0.004], sk); box(m('trim'), put([0, 0.0715, 0]), [W + 0.007, 0.0044, L + 0.007], sk); box(m('trim'), put([0, 0.003, 0]), [W + 0.004, 0.006, L + 0.004], sk);
    box(m('trim'), put([0, H, 0]), [W - 0.03, 0.0022, L - 0.03], sk); box(m('metal'), put([0.052, H + 0.0014, 0]), [0.006, 0.002, 0.05], sk); box(m('trim'), put([0.052, H + 0.0022, 0]), [0.0028, 0.002, 0.042], sk);
    // the lock on its long side, a keyhole in it; the hasp of an old one hangs open
    lathe(m('metal'), [[0.0125, 0], [0.0115, 0.0036], [0, 0.0036]], along(v3(W / 2, 0.048, 0).applyMatrix4(at), v3(1, 0, 0)), sk, { cols: 14 }); box(m('trim'), put([W / 2 + 0.0038, 0.047, 0]), [0.001, 0.009, 0.0026], sk); box(m('metal'), put([W / 2 + 0.004, worn >= 2 ? 0.092 : 0.08, 0], [0, 0, worn >= 2 ? 0.7 : 0]), [0.0026, 0.026, 0.016], sk);
    for (const s of [-1, 1]) { box(m('metal'), put([0, H + 0.004, s * 0.046]), [0.02, 0.007, 0.012], sk); for (const x of [-1, 1]) for (const y of [0.012, 0.098]) ball(m('metal'), put([x * (W / 2 + 0.002), y, s * (L / 2 - 0.012)]).multiply(round(0.0036)), sk, { rows: 4, cols: 6 }); }
    sweep(m('metal'), [v3(0, H + 0.005, -0.046), v3(0, H + 0.03, -0.048), v3(0, H + 0.037, -0.038), v3(0, H + 0.037, 0.038), v3(0, H + 0.03, 0.048), v3(0, H + 0.005, 0.046)].map((q) => q.applyMatrix4(at)), 0.0055, sk, { cols: 7 });
  },
  spots: () => ({ foot: [0, 0, 0.142] as [number, number, number], up: [0, 0, -1] as [number, number, number] }),
});

reg({
  id: 'squeegee',
  label: 'Window squeegee',
  about: 'A window cleaner\'s blade: a brass handle in the fist and a rubber edge 32 cm wide on a bar 17 cm out past the thumb, its broad face to +Z as the `wallbrush` has its own. `Paint` draws it down the glass.',
  kind: 'tool',
  ...filed('machine modern scifi'),
  channels: { main: { label: 'Bar & handle', color: '#c2a14a', kind: 'metal' }, rubber: { label: 'Blade', color: '#22252a', kind: 'rubber' }, trim: { label: 'Clips & grip', color: '#7f878d', kind: 'rubber' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0125 * hand;
    lathe(m('trim'), [[0, -0.068], [r * 0.9, -0.066], [r * 1.12, -0.05], [r, -0.02], [r * 1.1, 0.02], [r, 0.056]], FLAT, sk, { cols: 9 }); for (let i = 0; i < 5; i++) rod(m('trim'), sk, r * 1.14, -0.046 + i * 0.02, -0.042 + i * 0.02);
    sweep(m('main'), [v3(0, 0.05, 0), v3(0, 0.1, 0.002), v3(0, 0.145, 0)], (f): [number, number] => [lerp(0.011, 0.026, f * f), 0.0068], sk, { cols: 8, caps: true, up: v3(0, 0, 1) });
    box(m('main'), xf([0, 0.153, 0]), [0.32, 0.017, 0.0125], sk); for (const s of [-1, 1]) box(m('trim'), xf([s * 0.158, 0.156, 0]), [0.008, 0.021, 0.015], sk);
    box(m('rubber'), xf([worn >= 3 ? 0.03 : 0, 0.1715, 0.001], [0.12, 0, 0]), [worn >= 3 ? 0.255 : 0.322, 0.024, 0.0042], sk);
  },
});

/** The vacuum cleaner: how far under the fist its head runs on the floor, which is as far as the broom's bristles are. */
export const VACUUM = 1.17;
reg({
  id: 'vacuum',
  label: 'Vacuum cleaner',
  about: 'An upright vacuum cleaner: a tube with a trigger in the fist as the stick of the `broom` is, a cloth bag swelling along it, a motor and a wide head on rollers on the floor 1.17 m down (-Y), its cord wound on two hooks. `Sweep` pushes it before the feet.',
  kind: 'tool',
  ...filed('machine modern scifi'),
  channels: { main: { label: 'Motor & head', color: '#b04a35', kind: 'plastic' }, bag: { label: 'Bag', color: '#4f5c66', kind: 'cloth' }, metal: { label: 'Tube', color: '#c0c6ca', kind: 'metal' }, dark: { label: 'Cord & rubber', color: '#23262a', kind: 'rubber' }, trim: { label: 'Lamp', color: '#f2e3a8', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const F = -VACUUM, r = 0.013 * hand;
    rod(m('dark'), sk, r, -0.07, 0.085, { segs: 9 }); ball(m('dark'), xf([0, 0.088, 0]).multiply(round(r * 1.1)), sk, { rows: 5, cols: 9 }); rod(m('metal'), sk, 0.0112, F + 0.24, -0.06, { segs: 8 });
    // the bag hangs along the front of the tube, tied at its top, full towards its foot
    sweep(m('bag'), [v3(0, -0.2, 0.012), v3(0, -0.27, 0.035), v3(0, -0.45, 0.05), v3(0, -0.66, 0.062), v3(0, F + 0.36, 0.058), v3(0, F + 0.27, 0.036)], (f) => { const k = Math.min(1, Math.sin(Math.PI * Math.min(0.94, f * 0.86 + 0.09)) * (0.6 + 0.55 * f)); return [lerp(0.018, 0.092, k), lerp(0.014, 0.062, k)] as [number, number]; }, sk, { cols: 14, caps: true, up: v3(0, 0, 1) });
    for (const y of [-0.215, -0.24]) rod(m('dark'), sk, 0.0235, y - 0.005, y + 0.005, { z: 0.02 }); if (worn >= 2) box(m('trim'), xf([0.03, -0.62, 0.121], [0.1, 0.3, 0.4]), [0.06, 0.05, 0.004], sk);
    // the motor on its fork, the head low and broad ahead of it, a strip of rubber round it, a lamp in its brow, wheels behind
    lathe(m('main'), [[0, 0.3], [0.03, 0.296], [0.052, 0.275], [0.074, 0.235], [0.08, 0.18], [0.078, 0.13], [0, 0.11]], xf([0, F, 0.012]), sk, { cols: 16 }); for (let i = 0; i < 6; i++) box(m('dark'), xf([0.0785 * Math.sin((i - 2.5) * 0.28), F + 0.185, 0.012 + 0.0785 * Math.cos((i - 2.5) * 0.28)], [0, (i - 2.5) * 0.28, 0]), [0.009, 0.046, 0.004], sk);
    cut(m('main'), sk, [[-0.085, 0.022], [0.17, 0.022], [0.178, 0.045], [0.15, 0.078], [0.06, 0.13], [-0.04, 0.138], [-0.085, 0.1]], 0.29, { m: xf([0, F, 0]).multiply(EDGE) }); box(m('dark'), xf([0, F + 0.017, 0.046]), [0.302, 0.018, 0.272], sk); box(m('trim'), xf([0, F + 0.088, 0.146], [-0.75, 0, 0]), [0.09, 0.026, 0.008], sk);
    for (const s of [-1, 1]) { cyl(m('dark'), xf([s * 0.142, F + 0.04, -0.075], [0, 0, 90 * DEG]), 0.04, 0.04, 0.022, sk, 14); box(m('metal'), xf([s * 0.084, F + 0.15, 0.012]), [0.008, 0.1, 0.02], sk); }
    // the cord on its two hooks at the back
    for (const [y, u] of [[-0.3, 1], [-0.62, -1]]) sweep(m('metal'), [v3(0, y, -0.008), v3(0, y, -0.034), v3(0, y + u * 0.016, -0.036)], 0.0045, sk, { cols: 5, caps: true });
    for (let i = 0; i < 4; i++) { const w = 0.026 + i * 0.004, d = -0.014 - i * 0.0055; sweep(m('dark'), [v3(0, -0.29, d), v3(w, -0.32, d), v3(w + 0.004, -0.46, d), v3(w, -0.6, d), v3(0, -0.63, d), v3(-w, -0.6, d), v3(-w - 0.004, -0.46, d), v3(-w, -0.32, d)], 0.0034, sk, { closed: true, cols: 4 }); }
  },
  spots: () => ({ foot: [0, -VACUUM, 0.05] as [number, number, number] }),
});

const NEWS = { w: 0.34, h: 0.2, d: 0.26, top: 0.045 };
reg({
  id: 'newsbundle',
  label: 'Newspaper bundle',
  about: 'A bundle of folded newspapers tied crosswise with string, 34 cm wide, 20 high and 26 deep: its grip point is the loop of its string and the papers are below it along -Y; carried in both arms against the belly as the `parcel` is. `CarryArms`.',
  kind: 'load',
  ...filed('steam-modern'),
  channels: { main: { label: 'Paper', color: '#d9d2bf', kind: 'felt' }, lines: { label: 'Print', color: '#3a3a3c', kind: 'felt' }, trim: { label: 'String', color: '#8f6f3e', kind: 'straw' } },
  grip: 'handle',
  thick: 0.02,
  build({ m, sk, worn }) {
    const { w: W, h: H, d: D, top: T } = NEWS, cy = -T - H / 2, n = 11;
    // each paper a little off the last; the folded edges are to the front
    for (let i = 0; i < n; i++) { const y = -T - H + (i + 0.5) * (H / n), dx = 0.0035 * Math.sin(i * 2.4), dz = 0.0035 * Math.cos(i * 1.7); box(m('main'), xf([dx, y, dz], [0, 0.012 * Math.sin(i * 3.1) * (1 + worn), 0]), [W - 0.004, H / n - 0.0022, D - 0.004], sk); cyl(m('main'), xf([dx, y, dz + D / 2 - 0.004], [0, 0, 90 * DEG]), (H / n - 0.0022) / 2, (H / n - 0.0022) / 2, W - 0.004, sk, 6); }
    // the front page on top: the name of the paper, a headline, a picture, columns
    const Y = -T + 0.0004; box(m('lines'), xf([0, Y, -0.088]), [0.2, 0.001, 0.02], sk); box(m('lines'), xf([0, Y, -0.066]), [0.29, 0.001, 0.0022], sk); for (const [z, w] of [[-0.052, 0.27], [-0.037, 0.21]]) box(m('lines'), xf([0, Y, z]), [w, 0.001, 0.009], sk); box(m('lines'), xf([0.062, Y, 0.022]), [0.128, 0.001, 0.082], sk); box(m('main'), xf([0.062, Y + 0.0006, 0.03]), [0.06, 0.001, 0.05], sk);
    for (const x of [-0.115, -0.045]) for (let i = 0; i < 11; i++) box(m('lines'), xf([x, Y, -0.018 + i * 0.0122]), [0.058, 0.001, 0.0034], sk); for (const x of [0.03, 0.098]) for (let i = 0; i < 3; i++) box(m('lines'), xf([x, Y, 0.076 + i * 0.0122]), [0.058, 0.001, 0.0034], sk);
    box(m('trim'), xf([0, cy, 0]), [W + 0.006, H + 0.006, 0.0062], sk); box(m('trim'), xf([0, cy, 0]), [0.0062, H + 0.006, D + 0.008], sk);
    sweep(m('trim'), Array.from({ length: 9 }, (_, i) => { const a = Math.PI * (i / 8); return v3(0.044 * Math.cos(a), -T + 0.004 + (T + 0.001) * Math.sin(a) ** 0.6, 0); }), 0.0042, sk, { cols: 5 }); for (const s of [-1, 1]) sweep(m('trim'), [v3(0, -T + 0.006, 0), v3(s * 0.02, -T + 0.012, 0.02), v3(s * 0.034, -T + 0.004, 0.036)], 0.003, sk, { cols: 4, caps: true });
  },
  spots: () => ({ foot: [0, -NEWS.top - NEWS.h, 0], up: [0, 1, 0], middle: [0, -NEWS.top - NEWS.h / 2, 0] }),
});

/** The placard: how far up its stick the lower and the upper fist have it, from the lower one. */
export const PLACARD = { other: 0.3, mid: 0.92 };
reg({
  id: 'placard',
  label: 'Placard',
  about: 'A board on a stick to be carried in a crowd: the lower fist 20 cm over the end of the stick, the other 30 cm above it, the board 64 by 46 cm with its middle 92 cm up, painted with a raised fist and two lines of letters that say nothing, its face to +Z. `Protest`; `BearStandard`.',
  kind: 'token',
  ...filed('steam-modern scifi wasteland'),
  channels: { main: { label: 'Stick', color: '#a5804f', kind: 'plastic' }, board: { label: 'Board', color: '#eee8d8', kind: 'felt' }, paint: { label: 'Paint', color: '#b0261f', kind: 'felt' }, dark: { label: 'Letters', color: '#24201e', kind: 'felt' } },
  grip: 'handle',
  thick: 0.027,
  build({ m, sk, worn }) {
    const Y = PLACARD.mid, W = 0.64, H = 0.46, F = 0.0225;
    box(m('main'), xf([0, (Y + 0.2 - 0.2) / 2, 0]), [0.026, Y + 0.4, 0.019], sk);
    const c = 0.05, outline: [number, number][] = [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, worn >= 3 ? H / 2 - 0.1 : H / 2], ...(worn >= 3 ? [[W / 2 - 0.12, H / 2] as [number, number]] : []), [-W / 2 + (worn >= 2 ? c : 0), H / 2], ...(worn >= 2 ? [[-W / 2, H / 2 - c] as [number, number]] : [])];
    cut(m('board'), sk, outline, 0.009, { m: xf([0, Y, 0.015]) });
    for (const y of [-0.15, 0.13]) for (const x of [-0.006, 0.006]) ball(m('dark'), xf([x, Y + y, F - 0.0015]).multiply(round(0.0045)), sk, { rows: 4, cols: 6 });
    // a fist, painted broad; letters that are only strokes
    const P = xf([-0.18, Y + 0.0, F - 0.002]), put = (x: number, y: number, w: number, h: number, a = 0) => box(m('paint'), P.clone().multiply(xf([x, y, 0], [0, 0, a])), [w, h, 0.002], sk);
    put(0, -0.115, 0.088, 0.11); put(0.004, 0.005, 0.15, 0.1); for (let i = 0; i < 4; i++) put(-0.052 + i * 0.0385, 0.088 - (i === 0 || i === 3 ? 0.006 : 0), 0.033, 0.074); put(0.062, -0.012, 0.1, 0.036, 0.35);
    for (const [row, y, h] of [[0, 0.1, 0.09], [1, -0.055, 0.075]] as const) for (let i = 0; i < 4 - row; i++) { const x = 0.045 + i * 0.068, s = m('dark'), q = (dx: number, dy: number, w: number, hh: number, a = 0) => box(s, xf([x + dx, Y + y + dy, F - 0.002], [0, 0, a]), [w, hh, 0.002], sk); q(-0.018, 0, 0.0125, h); if ((i + row) % 3 !== 2) q(0.017, 0, 0.0125, h); if ((i + row) % 2) q(0, h / 2 - 0.006, 0.046, 0.0125); else q(0, 0, 0.044, 0.0125, 0.25 * row); if ((i * 2 + row) % 3 === 0) q(0, -h / 2 + 0.006, 0.046, 0.0125); }
    box(m('paint'), xf([0.12, Y - 0.15, F - 0.002], [0, 0, 0.03]), [0.27, 0.014, 0.002], sk);
  },
  spots: () => ({ other: [0, PLACARD.other, 0] as [number, number, number] }),
});

const lie = () => new Matrix4().makeBasis(v3(0, 1, 0), v3(0, 0, 1), v3(1, 0, 0)).setPosition(0.0075, 0, 0.022); // along the fingers, its keys away from the palm

reg({
  id: 'remote',
  label: 'Remote control',
  about: 'A slim remote control 17 cm long with rows of rubber keys: it lies along the fingers of the hand as the `phone` does, its keys away from the palm. `Text` presses them; `HoldItem`, `Give`, `Take`.',
  kind: 'device',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Case', color: '#25282c', kind: 'plastic' }, trim: { label: 'Keys', color: '#aab0b5', kind: 'rubber' }, warn: { label: 'Power key', color: '#c4302a', kind: 'rubber' }, dark: { label: 'Window', color: '#5a1016', kind: 'glass' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const L = lie(), on = (x: number, y: number, z: number) => L.clone().multiply(xf([x, y, z]));
    cut(m('main'), sk, [[-0.02, -0.078], [-0.016, -0.084], [0.016, -0.084], [0.02, -0.078], [0.023, 0.078], [0.018, 0.085], [-0.018, 0.085], [-0.023, 0.078]], 0.0145, { m: L }); box(m('dark'), on(0, 0.0852, 0), [0.022, 0.003, 0.008], sk); cyl(m('warn'), on(-0.012, 0.069, 0.0078).multiply(xf([0, 0, 0], [90 * DEG, 0, 0])), 0.0042, 0.0042, 0.003, sk, 10);
    lathe(m('trim'), [[0.0145, 0.0068], [0.0142, 0.0092], [0.0072, 0.0092], [0.0068, 0.0068]], L.clone().multiply(xf([0, 0.034, 0], [90 * DEG, 0, 0])), sk, { cols: 16 }); cyl(m('trim'), on(0, 0.034, 0.0078).multiply(xf([0, 0, 0], [90 * DEG, 0, 0])), 0.0046, 0.0046, 0.0028, sk, 10);
    for (let r = 0; r < 5; r++) for (let c = -1; c <= 1; c++) if (worn < 3 || (r + c) % 4 !== 2) box(m('trim'), on(c * 0.0125, 0.006 - r * 0.0118, 0.0078), [0.0088, 0.0066, 0.0028], sk);
  },
});

/** The controllers: how far apart the two hands have them. */
export const CONTROLLER = { apart: 0.114 };
reg({
  id: 'gamepad',
  label: 'Game controller',
  about: 'A controller for both hands: one of its two horns in the right hand, lying along the palm with the thumb over it, the other horn 11 cm to the left (+X); two thumb sticks, a cross and four round keys on its face, which is up (+Y), its front edge ahead (+Z). `Game`.',
  kind: 'device',
  ...filed('modern scifi'),
  channels: { main: { label: 'Case', color: '#dfe3e6', kind: 'plastic' }, dark: { label: 'Sticks & cross', color: '#24272c', kind: 'rubber' }, paint: { label: 'Keys', color: '#2f7fd0', kind: 'plastic' }, glow: { label: 'Lamp', color: '#6fd0ff', kind: 'glow' } },
  grip: 'handle',
  thick: [0.034, 0.05],
  wide: true,
  moves: { stick: { about: 'the right thumb stick, pushed ahead', at: [0.034, 0.013, 0.018], turn: [16, 0, 0] } },
  build({ m, part, sk, worn }) {
    const A = CONTROLLER.apart, C = A / 2, up = v3(0, 1, 0), g = (x: number, ahead: number, high: number) => v3(x, high, ahead), face = (x: number, ahead: number, high: number) => xf([x, high, ahead]);
    // the body across, the two horns back out of it towards whoever plays
    sweep(m('main'), [g(-0.004, 0.042, 0), g(0.026, 0.05, 0.001), g(C, 0.046, 0.001), g(A - 0.026, 0.05, 0.001), g(A + 0.004, 0.042, 0)], (f): [number, number] => [0.0145 + 0.003 * Math.sin(Math.PI * f), lerp(0.019, 0.027, Math.sin(Math.PI * f) ** 0.5)], sk, { cols: 10, caps: true, up });
    for (const s of [0, 1]) {
      const x = s * A, o = s ? 1 : -1;
      sweep(m('main'), [g(x - o * 0.012, 0.046, 0.001), g(x + o * 0.002, 0.02, -0.001), g(x + o * 0.002, -0.015, -0.004), g(x + o * 0.004, -0.044, -0.008)], (f): [number, number] => [0.0162 - 0.002 * f, lerp(0.021, 0.0145, f)], sk, { cols: 10, caps: true, up });
      box(m('dark'), face(x - o * 0.008, 0.066, 0.004).multiply(xf([0, 0, 0], [-0.3, o * 0.12, 0])), [0.03, 0.0125, 0.009], sk);
    }
    box(m('main'), face(C, 0.028, -0.001), [A - 0.02, 0.026, 0.03], sk);
    const stick = (sink: ReturnType<typeof m>, x: number) => { cyl(sink, face(x, 0.018, 0.0165), 0.0042, 0.0042, 0.012, sk, 8); lathe(sink, [[0.0082, 0], [0.0086, 0.0024], [0.0066, 0.0042], [0, 0.0032]], face(x, 0.018, 0.021), sk, { cols: 12 }); };
    stick(part('stick')('dark'), 0.034);
    if (worn < 3) stick(m('dark'), A - 0.034);
    for (const x of [0.034, A - 0.034]) lathe(m('dark'), [[0.0125, 0], [0.011, 0.0022], [0, 0.0012]], face(x, 0.018, 0.0118), sk, { cols: 14 });
    for (const [dx, dz] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) cyl(m('paint'), face(0.006 + dx * 0.0082, 0.046 + dz * 0.0082, 0.0178), 0.0038, 0.0038, 0.0042, sk, 9);
    for (const [w, d] of [[0.021, 0.0068], [0.0068, 0.021]]) box(m('dark'), face(A - 0.006, 0.046, 0.0178), [w, 0.0044, d], sk);
    box(m('glow'), face(C, 0.058, 0.0186).multiply(xf([0, 0, 0], [0.2, 0, 0])), [0.024, 0.002, 0.0036], sk);
    for (const s of [-1, 1]) box(m('dark'), face(C + s * 0.0125, 0.044, 0.0186), [0.0066, 0.0022, 0.0034], sk);
  },
  spots: () => ({ other: [CONTROLLER.apart, 0, 0] as [number, number, number] }),
});

reg({
  id: 'dronecontroller',
  label: 'Drone controller',
  about: 'A controller for something that flies: a broad case held by its two ends in both hands as the `gamepad` is, a stick under each thumb (its face up, +Y), two aerials out ahead (+Z) and a small lit screen under a hood between them (`dronecontroller_glow`). `Game`.',
  kind: 'device',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Case', color: '#3b4148', kind: 'plastic' }, dark: { label: 'Sticks & aerials', color: '#191b1e', kind: 'rubber' }, trim: { label: 'Switches', color: '#d9862b', kind: 'plastic' }, glow: { label: 'Screen', color: '#8fd6e8', kind: 'glow' } },
  grip: 'handle',
  thick: [0.034, 0.05],
  wide: true,
  moves: { stick: { about: 'the right thumb stick, pushed ahead', at: [0.02, 0.014, 0.03], turn: [18, 0, 0] } },
  build({ m, part, sk, worn }) {
    const A = CONTROLLER.apart, C = A / 2, up = v3(0, 1, 0), g = (x: number, ahead: number, high: number) => v3(x, high, ahead), face = (x: number, ahead: number, high: number) => xf([x, high, ahead]);
    box(m('main'), face(C, 0.03, 0), [A + 0.002, 0.026, 0.09], sk);
    for (const s of [0, 1]) { const x = s * A, o = s ? 1 : -1; sweep(m('main'), [g(x, 0.07, 0), g(x + o * 0.003, 0.02, -0.001), g(x + o * 0.002, -0.038, -0.004)], (): [number, number] => [0.0148, 0.0158], sk, { cols: 9, caps: true, up }); }
    const stick = (sink: ReturnType<typeof m>, x: number) => { cyl(sink, face(x, 0.03, 0.022), 0.003, 0.003, 0.02, sk, 7); lathe(sink, [[0.0052, 0], [0.0056, 0.005], [0.003, 0.0066], [0, 0.0066]], face(x, 0.03, 0.03), sk, { cols: 9 }); };
    stick(part('stick')('dark'), 0.02);
    stick(m('dark'), A - 0.02);
    for (const x of [0.02, A - 0.02]) lathe(m('dark'), [[0.0145, 0], [0.012, 0.0024], [0, 0.0006]], face(x, 0.03, 0.0128), sk, { cols: 14 });
    for (const x of [0.012, A - 0.012]) {
      cyl(m('dark'), face(x, 0.08, 0.002).multiply(xf([0, 0, 0], [90 * DEG, 0, 0])), 0.0062, 0.0062, 0.016, sk, 8);
      if (worn < 2 || x < C) sweep(m('dark'), [g(x, 0.085, 0.002), g(x + (x < C ? -0.006 : 0.006), 0.17, 0.012)], (f): [number, number] => [0.0038, 0.0058 - 0.0015 * f], sk, { cols: 5, caps: true, up });
    }
    // the screen on its arm over the front edge, leant to the eyes, with a hood round it
    const S = xf([C, 0.034, 0.096], [-35 * DEG, 0, 0]), s = (p: [number, number, number]) => S.clone().multiply(xf(p));
    box(m('dark'), xf([C, 0.016, 0.076], [-35 * DEG, 0, 0]), [0.03, 0.01, 0.04], sk);
    box(m('main'), s([0, 0, 0]), [0.096, 0.009, 0.062], sk);
    box(m('glow'), s([0, 0.0048, 0]), [0.084, 0.0012, 0.05], sk);
    box(m('dark'), s([0, 0.01, 0.032]), [0.1, 0.028, 0.003], sk);
    for (const q of [-1, 1]) box(m('dark'), s([q * 0.049, 0.009, 0]), [0.003, 0.022, 0.064], sk);
    if (worn >= 3) box(m('dark'), s([0.012, 0.0058, 0.004]).multiply(xf([0, 0, 0], [0, 0.7, 0])), [0.055, 0.0006, 0.0016], sk);
    for (let i = 0; i < 4; i++) cyl(m('trim'), face(C - 0.021 + i * 0.014, 0, 0.0145), 0.0034, 0.0034, 0.004, sk, 8);
  },
  spots: () => ({ other: [CONTROLLER.apart, 0, 0] as [number, number, number] }),
});

reg({
  id: 'fuelrod',
  label: 'Fuel rod',
  about: 'A rod of a reactor in its shielded holder, hung from the fist by the bar over its head: 62 cm to its foot (+Z), a cage of four steel ribs with the rod alight in it (`fuelrod_glow`: hide it for one that is spent) and a striped collar. `CarryHung`, well away from the leg.',
  kind: 'load',
  ...filed('scifi wasteland modern'),
  channels: { main: { label: 'Cage', color: '#77818a', kind: 'metal' }, dark: { label: 'Bar & feet', color: '#25292d', kind: 'rubber' }, warn: { label: 'Warning', color: '#e0b02a', kind: 'plastic' }, glow: { label: 'Rod', color: '#7dffb0', kind: 'glow' } },
  grip: 'handle',
  thick: 0.025,
  hangs: true,
  build({ m, sk, hand, worn }) {
    const at = under(0.62), disc = (y: number, r: number, h: number, ch: string) => cyl(m(ch), at.clone().multiply(xf([0, y, 0])), r, r, h, sk, 14), up = (x: number, y: number, z: number) => v3(x, y, z).applyMatrix4(at);
    cyl(m('dark'), xf([0, 0, 0]), 0.0123 * hand, 0.0123 * hand, 0.12, sk, 9); for (const s of [-1, 1]) sweep(m('main'), [up(0, 0.62, s * 0.058), up(0, 0.61, s * 0.066), up(0, 0.565, s * 0.05), up(0, 0.53, s * 0.036)], 0.0062, sk, { cols: 6 });
    disc(0.515, 0.048, 0.03, 'main'); disc(0.492, 0.042, 0.02, 'dark'); disc(0.04, 0.046, 0.03, 'main'); disc(0.012, 0.05, 0.024, 'dark');
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; box(m(i % 2 ? 'warn' : 'dark'), at.clone().multiply(xf([0.0482 * Math.cos(a), 0.515, 0.0482 * Math.sin(a)], [0, -a, 0.0])), [0.0022, 0.026, 0.0258], sk); }
    cyl(m('glow'), at.clone().multiply(xf([0, 0.268, 0])), 0.017, 0.017, 0.43, sk, 12); for (const y of [0.16, 0.268, 0.376]) disc(y, 0.0195, 0.01, 'main');
    for (let i = 0; i < 4; i++) { const a = (i + 0.5) * 90 * DEG, bent = worn >= 3 && i === 1 ? 0.012 : 0; sweep(m('main'), [up(0.036 * Math.cos(a), 0.05, 0.036 * Math.sin(a)), up((0.041 + bent) * Math.cos(a), 0.27, (0.041 + bent) * Math.sin(a)), up(0.036 * Math.cos(a), 0.49, 0.036 * Math.sin(a))], 0.0058, sk, { cols: 6 }); }
    for (const y of [0.16, 0.376]) sweep(m('main'), circle(0, 0, 0.041, 18).map(([x, z]) => up(x, y, z)), 0.0032, sk, { closed: true, cols: 5 });
  },
  spots: () => ({ foot: [0, 0, 0.62] as [number, number, number], up: [0, 0, -1] as [number, number, number] }),
});

reg({
  id: 'sampledrill',
  label: 'Sample drill',
  about: 'A prospector\'s core drill: a pistol grip in the fist, the motor and a clear tube for the core along the knuckles 6.5 cm over it, a toothed hollow bit whose rim is 26 cm out (+Z), where the `drill` has its point; a dial at its back. `Drill` into a rock face.',
  kind: 'tool',
  ...filed('scifi modern wasteland'),
  channels: { main: { label: 'Body', color: '#d9a02b', kind: 'metal' }, dark: { label: 'Grip', color: '#26292d', kind: 'rubber' }, metal: { label: 'Bit', color: '#a9b1b7', kind: 'metal' }, glass: { label: 'Core tube', color: '#cfdfe2', kind: 'glass', opacity: 0.4 }, rock: { label: 'Core', color: '#8c5f46', kind: 'felt' }, glow: { label: 'Dial', color: '#6fe0ff', kind: 'glow' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const Y = 0.065, r = 0.016 * hand, Z = (z: number) => xf([0, Y, z], [90 * DEG, 0, 0]);
    rod(m('dark'), sk, r, -0.062, Y - 0.02, { segs: 8, flat: 1.2 }); box(m('main'), xf([0, -0.078, 0.004]), [0.044, 0.03, 0.062], sk); box(m('metal'), xf([0, 0.016, 0.0225]), [0.011, 0.028, 0.012], sk);
    cyl(m('main'), Z(-0.035), 0.034, 0.034, 0.09, sk, 14); cyl(m('dark'), Z(0.016), 0.0365, 0.0365, 0.014, sk, 14); cyl(m('dark'), Z(-0.084), 0.029, 0.033, 0.01, sk, 14); lathe(m('glow'), [[0.018, 0], [0, 0.0012]], along(v3(0, Y, -0.0888), v3(0, 0, -1)), sk, { cols: 14 }); box(m('dark'), xf([0.004, Y + 0.003, -0.0902], [0, 0, 0.8]), [0.015, 0.0022, 0.0012], sk);
    cyl(m('glass'), Z(0.07), 0.025, 0.025, 0.094, sk, 14); cyl(m('rock'), Z(worn >= 2 ? 0.05 : 0.066), 0.0175, 0.0175, worn >= 2 ? 0.045 : 0.082, sk, 9); for (let i = 0; i < 3; i++) { const a = i * 120 * DEG + 90 * DEG; cyl(m('main'), xf([0.028 * Math.cos(a), Y + 0.028 * Math.sin(a), 0.07], [90 * DEG, 0, 0]), 0.0042, 0.0042, 0.1, sk, 6); } cyl(m('main'), Z(0.124), 0.034, 0.031, 0.018, sk, 14);
    const end = worn >= 3 ? 0.225 : 0.248; lathe(m('metal'), [[0.0235, 0.13], [0.0235, 0.15], [0.0195, 0.156], [0.0195, end], [0.0158, end], [0.0158, 0.2]], xf([0, Y, 0], [90 * DEG, 0, 0]), sk, { cols: 16 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; cut(m('metal'), sk, [[-0.0052, -0.004], [0.0052, -0.004], [0.0052, 0.012], [-0.002, 0.004]], 0.0038, { m: xf([0.0177 * Math.cos(a), Y + 0.0177 * Math.sin(a), end], [0, 0, a + 90 * DEG]).multiply(xf([0, 0, 0], [90 * DEG, 0, 0])) }); }
    sweep(m('metal'), Array.from({ length: 25 }, (_, i) => { const a = i * 0.75, z = 0.16 + (i / 24) * (end - 0.17); return v3(0.0205 * Math.cos(a), Y + 0.0205 * Math.sin(a), z); }), 0.0022, sk, { cols: 4 });
  },
  spots: () => ({ tip: [0, 0.065, 0.26] as [number, number, number] }),
});

reg({
  id: 'magclamp',
  label: 'Magnetic clamp',
  about: 'A magnet to hang one\'s weight or a load on a hull: a handle across the back in the fist, a round steel shoe 19 cm across with its face away from it (+Z, 9 cm on), three coils round it, a lever that lets go and a ring for a tether. The lamp is a mesh of its own (`magclamp_glow`: hide it for a dead one). `PlantCharge` puts it on a wall.',
  kind: 'device',
  ...filed('scifi modern'),
  channels: { main: { label: 'Shoe', color: '#59636c', kind: 'metal' }, dark: { label: 'Handle', color: '#212428', kind: 'rubber' }, coil: { label: 'Coils', color: '#b86a35', kind: 'metal' }, warn: { label: 'Band', color: '#e0a02a', kind: 'plastic' }, glow: { label: 'Lamp', color: '#58d6ff', kind: 'glow' } },
  grip: 'handle',
  thick: 0.03,
  moves: { lever: { about: 'the lever beside the handle, thrown to hold', at: [0.045, 0.055, 0.052], turn: [0, 0, -65] } },
  build({ m, part, sk, hand, worn }) {
    const P = xf([0, 0, 0], [90 * DEG, 0, 0]); // the shoe's axis along Z
    rod(m('dark'), sk, 0.0145 * hand, -0.052, 0.052, { segs: 9 }); for (const s of [-1, 1]) sweep(m('main'), [v3(0, s * 0.05, 0), v3(0, s * 0.064, 0.006), v3(0, s * 0.066, 0.056)], (): [number, number] => [0.0105, 0.0125], sk, { cols: 6, caps: true });
    lathe(m('main'), [[0, 0.05], [0.07, 0.05], [0.08, 0.056], [0.094, 0.072], [0.095, 0.088], [0.088, 0.09], [0.08, 0.086], [0, 0.086]], P, sk, { cols: 26 }); lathe(m('warn'), [[0.0945, 0.0745], [0.0962, 0.0765], [0.0962, 0.0835], [0.0945, 0.0855]], P, sk, { cols: 26, ...(worn >= 3 ? { arc: [0.4, 5] as [number, number] } : {}) });
    for (let i = 0; i < 3; i++) { const a = i * 120 * DEG + 30 * DEG, o = v3(0.056 * Math.cos(a), 0.056 * Math.sin(a), 0.044); if (i === 0) o.x -= 0.004; cyl(m('coil'), xf(o.toArray(), [90 * DEG, 0, 0]), 0.0155, 0.0155, 0.022, sk, 12); cyl(m('main'), xf([o.x, o.y, o.z - 0.012], [90 * DEG, 0, 0]), 0.0085, 0.0085, 0.006, sk, 10); }
    const L = part('lever'); cyl(L('main'), xf([0.045, 0.055, 0.044], [90 * DEG, 0, 0]), 0.007, 0.007, 0.018, sk, 9); sweep(L('dark'), [v3(0.045, 0.055, 0.036), v3(0.02, 0.071, 0.032), v3(0.002, 0.084, 0.03)], (f): [number, number] => [0.0032, 0.0068 - 0.001 * f], sk, { cols: 5, caps: true });
    lathe(m('glow'), [[0.0068, 0], [0.005, 0.0042], [0, 0.0055]], along(v3(-0.034, 0.03, 0.05), v3(0, 0, -1)), sk, { cols: 10 }); sweep(m('main'), circle(0, 0, 0.0165, 14).map(([a, b]) => v3(a, -0.084 - 0.0 + b, 0.052)), 0.0036, sk, { closed: true, cols: 5 });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; box(m('dark'), xf([0.05 * Math.cos(a), 0.05 * Math.sin(a), 0.0872], [0, 0, a]), [0.05, 0.014, 0.0036], sk); }
  },
});

const TETHER = { long: 1.3 };
reg({
  id: 'tetherreel',
  label: 'Tether reel',
  about: 'A drum of safety line for outside a hull or on a cliff: hung from the fist by the bar over it, 26 cm to its foot (+Z), a crank at one side and 1.3 m of line off it to a snap hook that swings free (`cordOf(reel).tie(...)` makes it fast). `CarryHung`.',
  kind: 'tool',
  ...filed('scifi modern'),
  channels: { main: { label: 'Drum', color: '#d9862b', kind: 'plastic' }, dark: { label: 'Frame', color: '#2b2f34', kind: 'metal' }, line: { label: 'Line', color: '#dfe5e8', kind: 'cloth' }, metal: { label: 'Hook & crank', color: '#aeb6bc', kind: 'metal' } },
  grip: 'handle',
  thick: 0.025,
  hangs: true,
  moves: { crank: { about: 'the drum with its crank, wound', at: [0, 0, 0.165], turn: [0, 180, 0] } },
  build({ m, part, sk, hand, worn }) {
    const Z = 0.165, R = 0.082; // the drum's axle along the fist
    rod(m('dark'), sk, 0.0123 * hand, -0.056, 0.056, { segs: 9 }); for (const s of [-1, 1]) { sweep(m('dark'), [v3(0, s * 0.054, 0), v3(0, s * 0.066, 0.012), v3(0, s * 0.066, Z), v3(0, s * 0.066, 0.262)], (): [number, number] => [0.0048, 0.0115], sk, { cols: 5, caps: true, up: v3(0, 1, 0) }); sweep(m('dark'), [v3(-0.062, s * 0.066, 0.258), v3(0, s * 0.066, 0.252), v3(0.062, s * 0.066, 0.258)], 0.0058, sk, { cols: 6, caps: true }); }
    const d = part('crank'), A = xf([0, 0, Z]); for (const s of [-1, 1]) { lathe(d('main'), [[0, s * 0.053], [R - 0.014, s * 0.053], [R, s * 0.05], [R, s * 0.046], [0, s * 0.045]], A, sk, { cols: 22 }); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; lathe(d('dark'), [[0.0105, 0], [0, 0.0008]], along(v3(0.05 * Math.cos(a), s * 0.0535, Z + 0.05 * Math.sin(a)), v3(0, s, 0)), sk, { cols: 10 }); } }
    cyl(d('dark'), A, 0.026, 0.026, 0.09, sk, 12); for (let i = 0; i < 9; i++) lathe(d('line'), [[worn >= 2 ? 0.044 : 0.058, -0.0048], [worn >= 2 ? 0.05 : 0.064, 0], [worn >= 2 ? 0.044 : 0.058, 0.0048]], xf([0, -0.04 + i * 0.01, Z]), sk, { cols: 18 });
    cyl(d('metal'), xf([0, -0.074, Z]), 0.0062, 0.0062, 0.026, sk, 8); sweep(d('metal'), [v3(0, -0.085, Z), v3(0, -0.087, Z + 0.052)], 0.0052, sk, { cols: 5, caps: true }); cyl(d('dark'), xf([0, -0.106, Z + 0.05]), 0.0085, 0.0085, 0.034, sk, 9);
    const t = part('tether'), L = TETHER.long; cordTube(t('line'), sk, 0.0036, 0, L); cyl(t('dark'), xf([0, 0, L - 0.02], [90 * DEG, 0, 0]), 0.0058, 0.0058, 0.036, sk, 8); sweep(t('metal'), circle(0, 0, 1, 18).map(([a, b]) => v3(0.0155 * a, 0, L + 0.036 + 0.034 * b)), 0.0038, sk, { closed: true, cols: 6 }); cyl(t('metal'), xf([0.0155, 0, L + 0.036], [90 * DEG, 0, 0]), 0.0056, 0.0056, 0.022, sk, 8);
  },
  cords: { tether: { about: 'the line off the drum, a snap hook at its end', at: [0.058, 0.02, 0.21], out: [0.3, 0, 1], length: TETHER.long, thick: 0.0036, points: 18, stiff: 0.06, drag: 0.6, weight: 0.5, tip: 0.07, tipThick: 0.012 } },
  spots: () => ({ foot: [0, 0, 0.264] as [number, number, number], up: [0, 0, -1] as [number, number, number] }),
});

reg({
  id: 'foamgun',
  label: 'Repair foam gun',
  about: 'A gun that shuts a leak: a pistol grip in the fist, a canister of foam lying over it, a hose loop and a flared nozzle 26 cm out (+Z) and 6.5 cm over the fist, where the `drill` has its point, a crust of old foam round it. `Drill` holds it to the crack; `AimPistol`. The foam is the game\'s.',
  kind: 'tool',
  ...filed('scifi modern'),
  channels: { main: { label: 'Body', color: '#dfe4e6', kind: 'plastic' }, dark: { label: 'Grip & hose', color: '#26292e', kind: 'rubber' }, tank: { label: 'Canister', color: '#c8482f', kind: 'metal' }, foam: { label: 'Foam', color: '#efe3b8', kind: 'felt' }, glow: { label: 'Gauge', color: '#8dff9a', kind: 'glow' } },
  grip: 'handle',
  moves: { trigger: { about: 'the trigger, drawn', at: [0, 0.03, 0.024], turn: [18, 0, 0] } },
  build({ m, part, sk, hand, worn }) {
    const Y = 0.065, r = 0.016 * hand, Z = xf([0, Y, 0], [90 * DEG, 0, 0]);
    sweep(m('dark'), [v3(0, -0.07, -0.012), v3(0, 0, 0), v3(0, Y - 0.018, 0.004)], (): [number, number] => [r * 0.94, r * 1.16], sk, { cols: 8, caps: true, up: v3(0, 0, 1) }); const t = part('trigger')('dark'); sweep(t, [v3(0, 0.036, 0.022), v3(0, 0.014, 0.029), v3(0, -0.006, 0.026)], (): [number, number] => [0.0036, 0.0055], sk, { cols: 5, caps: true, up: v3(0, 0, 1) });
    box(m('main'), xf([0, Y - 0.004, 0.036]), [0.04, 0.044, 0.15], sk); lathe(m('main'), [[0.02, 0.1], [0.0165, 0.13], [0.0125, 0.16], [0.0125, 0.216], [0.021, 0.25], [0.0185, 0.25], [0.0105, 0.218], [0, 0.216]], Z, sk, { cols: 14 }); lathe(m('dark'), [[0.0145, 0.15], [0.0175, 0.154], [0.0175, 0.172], [0.0145, 0.176]], Z, sk, { cols: 12 });
    // the canister over the back of it, its valve, the hose round to the nozzle
    const T = xf([0, Y + 0.052, 0], [90 * DEG, 0, 0]); lathe(m('tank'), [[0, -0.128], [0.02, -0.122], [0.031, -0.104], [0.032, 0.03], [0.026, 0.048], [0.012, 0.056], [0, 0.056]], T, sk, { cols: 18 }); lathe(m('main'), [[0.0325, -0.05], [0.0335, -0.048], [0.0335, -0.022], [0.0325, -0.02]], T, sk, { cols: 18 }); cyl(m('dark'), xf([0, Y + 0.052, 0.066], [90 * DEG, 0, 0]), 0.0085, 0.0085, 0.022, sk, 9); sweep(m('dark'), [v3(0, Y + 0.052, 0.074), v3(0.004, Y + 0.056, 0.104), v3(0.008, Y + 0.036, 0.132), v3(0.006, Y + 0.016, 0.15)], 0.0052, sk, { cols: 6 });
    for (const z of [-0.07, 0.012]) box(m('dark'), xf([0, Y + 0.026, z]), [0.046, 0.03, 0.012], sk); lathe(m('glow'), [[0.0095, 0], [0, 0.0012]], along(v3(0, Y + 0.0, -0.0392), v3(0, 0.1, -1)), sk, { cols: 12 });
    for (let i = 0; i < (worn >= 2 ? 8 : 4); i++) { const a = i * 2.3; ball(m('foam'), xf([0.0185 * Math.cos(a), Y + 0.0185 * Math.sin(a), 0.243 + 0.004 * Math.sin(i)]).multiply(round(0.0062 + 0.0022 * (i % 3))), sk, { rows: 5, cols: 7 }); }
  },
  spots: () => ({ tip: [0, 0.065, 0.26] as [number, number, number], muzzle: [0, 0.065, 0.255] as [number, number, number] }),
});

reg({
  id: 'creditchit',
  label: 'Credit chit',
  about: 'Money of the ages after ours: a clear wafer with cut corners in a metal rim, a sum alight in it (`creditchit_glow`), between thumb and forefinger by one end as the `keycard` is. `Swipe`, `Give`, `Take`, `ShowPapers`.',
  kind: 'token',
  ...filed('scifi'),
  channels: { main: { label: 'Wafer', color: '#3c4f66', kind: 'glass' }, trim: { label: 'Rim', color: '#d0a548', kind: 'metal' }, glow: { label: 'Sum', color: '#7fe6ff', kind: 'glow' } },
  grip: 'item',
  pinch: true,
  build({ m, sk, worn }) {
    const at = xf([0, 0.018, 0.012], [0, 90 * DEG, 0]), hw = 0.034, hh = 0.02, c = 0.0085; // in the plane of Y and Z; its length along Z
    const o: [number, number][] = [[-hw + c, -hh], [hw - c, -hh], [hw, -hh + c], [hw, hh - (worn >= 3 ? 0.018 : c)], [hw - (worn >= 3 ? 0.018 : c), hh], [-hw + c, hh], [-hw, hh - c], [-hw, -hh + c]];
    cut(m('main'), sk, o, 0.0022, { m: at }); sweep(m('trim'), o.map(([x, y]) => v3(x, y, 0).applyMatrix4(at)), 0.00165, sk, { closed: true, cols: 5 });
    for (const s of [-1, 1]) { const on = (x: number, y: number) => at.clone().multiply(xf([x, y, s * 0.0013])); for (let i = 0; i < 4; i++) box(m('glow'), on(-0.0065 + i * 0.0092, 0.004), [i % 2 ? 0.0056 : 0.0022, 0.0105, 0.0005], sk); box(m('glow'), on(0.004, -0.009), [0.036, 0.0016, 0.0005], sk); lathe(m('trim'), [[0.0058, 0], [0.0036, 0.0006], [0, 0.0006]], along(v3(-0.0215, 0, s * 0.0011).applyMatrix4(at), v3(s, 0, 0)), sk, { cols: 6 }); }
  },
});

reg({
  id: 'stim',
  label: 'Stim',
  about: 'A single dose for a soldier: a stubby pen in the fist, a cap under the thumb, a window with the dose alight in it (`stim_glow`, gone once it has been used) and a broad nose 12 cm out past the thumb, where the `syringe` has its point. `Inject`; `Give`, `Take`.',
  kind: 'tool',
  ...filed('scifi wasteland modern'),
  channels: { main: { label: 'Pen', color: '#3b4650', kind: 'plastic' }, warn: { label: 'Cap & ring', color: '#d8432f', kind: 'plastic' }, metal: { label: 'Nose', color: '#b9c1c7', kind: 'metal' }, glow: { label: 'Dose', color: '#ff9b3d', kind: 'glow' } },
  grip: 'handle',
  thick: 0.029,
  build({ m, sk, worn }) {
    lathe(m('main'), [[0, -0.052], [0.0125, -0.05], [0.0145, -0.044], [0.0145, 0.036], [0.0135, 0.04]], FLAT, sk, { cols: 12 }); lathe(m('warn'), [[0.0146, -0.0525], [0.0156, -0.05], [0.0156, -0.038], [0.0146, -0.036]], FLAT, sk, { cols: 12 }); for (let i = 0; i < 4; i++) rod(m('main'), sk, 0.0154, -0.024 + i * 0.013, -0.018 + i * 0.013, { segs: 12 });
    if (worn < 2) rod(m('glow'), sk, 0.0112, 0.04, 0.074, { segs: 12 }); for (let i = 0; i < 4; i++) { const a = (i + 0.5) * 90 * DEG; box(m('metal'), xf([0.0118 * Math.cos(a), 0.057, 0.0118 * Math.sin(a)], [0, -a, 0]), [0.0036, 0.036, 0.0052], sk); }
    lathe(m('warn'), [[0.0112, 0.073], [0.0152, 0.075], [0.0152, 0.083], [0.0112, 0.085]], FLAT, sk, { cols: 12 }); lathe(m('metal'), [[0.0112, 0.084], [0.0098, 0.1], [0.0125, 0.106], [0.0125, 0.117], [0.0105, 0.12], [0, 0.1195]], FLAT, sk, { cols: 12 });
  },
});

reg({
  id: 'artefact',
  label: 'Alien artefact',
  about: 'A thing nobody made: an eight-cornered body of dark stone 11 cm high with bright channels cut into it, a light in them (`artefact_glow`) and a loose ring that has no business to stay where it is, on the open hand (the ring is a part of it: it turns). `HoldItem`, `Scry`; `Give`, `Take`.',
  kind: 'token',
  ...filed('scifi | horror'),
  channels: { main: { label: 'Stone', color: '#2d3340', kind: 'plastic' }, trim: { label: 'Ring', color: '#8c7ab8', kind: 'metal' }, glow: { label: 'Channels', color: '#b07bff', kind: 'glow' } },
  grip: 'item',
  wide: true,
  moves: { ring: { about: 'the ring round it, half a turn about the way the palm faces', at: [0.062, 0, 0.03], turn: [180, 0, 0] } },
  build({ m, part, sk, worn }) {
    const M = onPalm(), C = 0.059, R = 0.041, H = 0.056, o = M.clone().multiply(xf([0, 0, C])).multiply(xf([0, 0, 0], [90 * DEG, 0, 0])); // up out of the palm
    const q = (k: number, y: number, r = R) => v3(r * Math.cos(k * 90 * DEG + 45 * DEG), y, r * Math.sin(k * 90 * DEG + 45 * DEG)).applyMatrix4(o);
    lathe(m('main'), [[0, -H], [0.012, -H * 0.86], [R * 0.93, -0.008], [R, 0], [R * 0.93, 0.008], [0.012, H * 0.86], [0, worn >= 3 ? H * 0.88 : H]], o, sk, { cols: 4 });
    // the channels: along its edges and across its faces
    for (let k = 0; k < 4; k++) { for (const s of [-1, 1]) { sweep(m('glow'), [q(k, s * 0.0075, R * 0.945), q(k, s * H * 0.85, 0.0126)], 0.0014, sk, { cols: 4 }); const a = q(k + 0.5, s * 0.012, R * 0.585), b = q(k + 0.5, s * H * 0.55, R * 0.3); sweep(m('glow'), [a, a.clone().lerp(b, 0.5), b], 0.0011, sk, { cols: 4 }); } sweep(m('glow'), [q(k, 0, R * 1.003), q(k + 1, 0, R * 1.003)], 0.0012, sk, { cols: 4 }); }
    const g = part('ring'); sweep(g('trim'), circle(0, 0, 1, 30).map(([a, b]) => v3(0.0535 * a, 0.012 * b, 0.0535 * b).applyMatrix4(o)), (): [number, number] => [0.0021, 0.0046], sk, { closed: true, cols: 5 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; ball(g('glow'), xf(v3(0.0535 * Math.cos(a), 0.012 * Math.sin(a), 0.0535 * Math.sin(a)).applyMatrix4(o).toArray()).multiply(round(0.0034)), sk, { rows: 5, cols: 7 }); }
  },
});

reg({
  id: 'containmentjar',
  label: 'Containment jar',
  about: 'A jar for what must not get out: thick glass between two steel caps with three bolts and a lock, something alight and restless in it (`containmentjar_glow`: hide it for an empty one), hung from the fist by the bar over its lid, 33 cm to its foot (+Z). `CarryHung`.',
  kind: 'vessel',
  ...filed('scifi wasteland | horror'),
  channels: { main: { label: 'Caps', color: '#5b656e', kind: 'metal' }, dark: { label: 'Bar & lock', color: '#22262a', kind: 'rubber' }, glass: { label: 'Glass', color: '#cfe4e6', kind: 'glass', opacity: 0.34 }, warn: { label: 'Warning', color: '#e0a52a', kind: 'plastic' }, glow: { label: 'What is in it', color: '#9dff5a', kind: 'glow' } },
  grip: 'handle',
  thick: 0.025,
  hangs: true,
  build({ m, sk, hand, worn }) {
    const at = under(0.33), up = (x: number, y: number, z: number) => v3(x, y, z).applyMatrix4(at), put = (p: [number, number, number], r: [number, number, number] = [0, 0, 0]) => at.clone().multiply(xf(p, r)), R = 0.066;
    cyl(m('dark'), xf([0, 0, 0]), 0.0122 * hand, 0.0122 * hand, 0.1, sk, 9); for (const s of [-1, 1]) sweep(m('main'), [up(0, 0.33, s * 0.05), up(0, 0.324, s * 0.058), up(0, 0.262, s * 0.052)], 0.0062, sk, { cols: 6 });
    lathe(m('main'), [[0, 0], [R + 0.012, 0], [R + 0.014, 0.004], [R + 0.014, 0.034], [R + 0.004, 0.042], [0, 0.042]], at, sk, { cols: 24 }); lathe(m('main'), [[0, 0.212], [R + 0.004, 0.212], [R + 0.014, 0.22], [R + 0.014, 0.244], [R, 0.258], [0.03, 0.266], [0, 0.266]], at, sk, { cols: 24 });
    lathe(m('glass'), [[R, 0.04], [R, 0.214]], at, sk, { cols: 24 }); for (let i = 0; i < 3; i++) { const a = i * 120 * DEG + 30 * DEG; cyl(m('main'), put([(R + 0.0075) * Math.cos(a), 0.127, (R + 0.0075) * Math.sin(a)]), 0.0046, 0.0046, 0.18, sk, 7); }
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; box(m(i % 2 ? 'warn' : 'dark'), put([(R + 0.0146) * Math.cos(a), 0.019, (R + 0.0146) * Math.sin(a)], [0, -a, 0]), [0.0018, 0.018, 0.0345], sk); } box(m('dark'), put([-R - 0.0165, 0.232, 0]), [0.012, 0.03, 0.036], sk); if (worn < 2) box(m('glow'), put([-R - 0.0232, 0.236, 0]), [0.0016, 0.006, 0.018], sk);
    // a knot of light with feelers that try the glass
    ball(m('glow'), at.clone().multiply(xf([0.004, 0.122, 0], [0, 0, 0], [0.021, 0.026, 0.021])), sk, { rows: 8, cols: 12 });
    for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.2, h = 0.122 + 0.055 * Math.sin(i * 2.2), e = R - 0.006; sweep(m('glow'), [up(0.01 * Math.cos(a), 0.122, 0.01 * Math.sin(a)), up(0.03 * Math.cos(a + 0.35), (h + 0.122) / 2 + 0.012, 0.03 * Math.sin(a + 0.35)), up(e * 0.86 * Math.cos(a + 0.1), h, e * 0.86 * Math.sin(a + 0.1)), up(e * Math.cos(a - 0.25), h + 0.016, e * Math.sin(a - 0.25))], (f) => 0.0062 - 0.0042 * f, sk, { cols: 6, caps: true }); }
  },
  spots: () => ({ foot: [0, 0, 0.33] as [number, number, number], up: [0, 0, -1] as [number, number, number] }),
});

/** The flag that is planted: how far under the upper fist its point is, and where the other fist is. */
export const PLANTFLAG = { point: 1.2, other: -0.26 };
reg({
  id: 'plantflag',
  label: 'Planting flag',
  about: 'A flag to claim a new shore or a new world with: a light metal pole 2.1 m long with an iron point 1.2 m under the fist (-Y), a cloth 78 by 46 cm held out by a rod along its top (+Z), so that it stands where there is no wind. `PlantFlag` drives it into the ground; `BearStandard`, `HoldTorch`.',
  kind: 'token',
  ...filed('sail-modern scifi | fantasy'),
  channels: { main: { label: 'Pole', color: '#cfd5d9', kind: 'metal' }, cloth: { label: 'Cloth', color: '#2f5f9a', kind: 'cloth' }, band: { label: 'Band', color: '#e9e4d4', kind: 'cloth' }, trim: { label: 'Knob & point', color: '#c9a03c', kind: 'metal' } },
  grip: 'handle',
  thick: 0.025,
  build({ m, sk, worn }) {
    const P = -PLANTFLAG.point, top = 0.88, W = 0.78, H = 0.46;
    rod(m('main'), sk, 0.0122, P + 0.12, top, { segs: 9 }); lathe(m('trim'), [[0, P], [0.0125, P + 0.1], [0.0165, P + 0.12], [0.0122, P + 0.135]], FLAT, sk, { cols: 8 }); ball(m('trim'), xf([0, top + 0.012, 0]).multiply(round(0.021)), sk, { rows: 8, cols: 12 }); cyl(m('main'), xf([0, top - 0.028, W / 2 + 0.01], [90 * DEG, 0, 0]), 0.0048, 0.0048, W + 0.02, sk, 7); ball(m('trim'), xf([0, top - 0.028, W + 0.022]).multiply(round(0.0085)), sk, { rows: 5, cols: 8 });
    // the cloth hangs from the rod in upright folds, wider to the free end; three strips, the middle one of the second colour
    const cols = 24, strip = (sink: ReturnType<typeof m>, y0: number, y1: number, z1 = W) => sweep(sink, Array.from({ length: cols + 1 }, (_, i) => { const f = i / cols, z = 0.016 + f * (z1 - 0.016); return v3((0.004 + 0.016 * f) * Math.sin(f * 15 + 0.4), (y0 + y1) / 2, z); }), (): [number, number] => [0.0016, (y0 - y1) / 2], sk, { cols: 4, up: v3(1, 0, 0), caps: true });
    const a = top - 0.03; strip(m('cloth'), a, a - H * 0.36); strip(m('band'), a - H * 0.36, a - H * 0.64, worn >= 3 ? W * 0.86 : W); strip(m('cloth'), a - H * 0.64, a - H, worn >= 2 ? W * (worn >= 3 ? 0.62 : 0.93) : W);
    for (const y of [a - 0.03, a - H + 0.03]) rod(m('trim'), sk, 0.0152, y - 0.008, y + 0.008);
  },
  spots: () => ({ foot: [0, -PLANTFLAG.point + 0.24, 0] as [number, number, number], other: [0, PLANTFLAG.other, 0] as [number, number, number] }),
});

reg({
  id: 'probe',
  label: 'Survey probe',
  about: 'An instrument that is left behind: a grip over three folded feet, a drum with lit slots (`probe_glow`), a dish and a whip aerial, 38 cm in all, held as the `beacon` is and stood on the ground by its grip. `SetBeacon`, `HoldTorch`; `Give`.',
  kind: 'device',
  ...filed('scifi modern'),
  channels: { main: { label: 'Drum', color: '#d6dade', kind: 'metal' }, dark: { label: 'Grip & feet', color: '#30353a', kind: 'rubber' }, trim: { label: 'Dish & aerial', color: '#c9a03c', kind: 'metal' }, glow: { label: 'Lights', color: '#58e0c8', kind: 'glow' } },
  grip: 'handle',
  thick: 0.029,
  build({ m, sk, hand, worn }) {
    rod(m('dark'), sk, 0.0138 * hand, -0.062, 0.06, { segs: 9 }); for (const y of [-0.036, -0.012, 0.012, 0.036]) rod(m('dark'), sk, 0.0138 * hand + 0.0014, y - 0.003, y + 0.003, { segs: 9 });
    lathe(m('main'), [[0, -0.06], [0.014, -0.06], [0.021, -0.066], [0.021, -0.074], [0, -0.076]], FLAT, sk, { cols: 12 }); for (let i = 0; i < (worn >= 3 ? 2 : 3); i++) { const a = i * 120 * DEG + 90 * DEG, c = Math.cos(a), s = Math.sin(a); sweep(m('dark'), [v3(0.016 * c, -0.068, 0.016 * s), v3(0.04 * c, -0.071, 0.04 * s), v3(0.056 * c, -0.086, 0.056 * s)], (f): [number, number] => [0.0042, 0.0072 - 0.002 * f], sk, { cols: 5, caps: true }); ball(m('dark'), xf([0.057 * c, -0.084, 0.057 * s], [0, 0, 0], [0.009, 0.005, 0.009]), sk, { rows: 5, cols: 8 }); }
    lathe(m('main'), [[0.0135, 0.056], [0.03, 0.066], [0.035, 0.074], [0.035, 0.128], [0.03, 0.138], [0, 0.142]], FLAT, sk, { cols: 18 }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; box(m(worn >= 2 && i % 3 === 0 ? 'dark' : 'glow'), xf([0.0352 * Math.cos(a), 0.1, 0.0352 * Math.sin(a)], [0, -a, 0]), [0.0022, 0.034, 0.0085], sk); }
    const d = v3(0.35, 0.6, 0.72).normalize(); sweep(m('main'), [v3(0, 0.138, 0), v3(0.004, 0.158, 0.008)], 0.0058, sk, { cols: 7 }); lathe(m('trim'), [[0.003, 0.002], [0.022, 0.008], [0.038, 0.022], [0.0395, 0.0215], [0.023, 0.005], [0, -0.003]], along(v3(0.0055, 0.164, 0.012), d), sk, { cols: 18 }); sweep(m('trim'), [v3(0.0055, 0.164, 0.012), v3(0.0055, 0.164, 0.012).addScaledVector(d, 0.032)], 0.0018, sk, { cols: 5 }); ball(m('glow'), xf(v3(0.0055, 0.164, 0.012).addScaledVector(d, 0.034).toArray()).multiply(round(0.0042)), sk, { rows: 5, cols: 7 });
    sweep(m('trim'), [v3(-0.016, 0.137, -0.012), v3(-0.017, 0.22, -0.013), v3(worn >= 3 ? 0.02 : -0.019, 0.3, -0.014)], (f) => 0.0022 - 0.001 * f, sk, { cols: 5, caps: true });
  },
  spots: () => ({ foot: [0, -0.088, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number] }),
});

/** The panel, in the space of whoever stands at it (metres; left, up, ahead): its sloping face from the near edge to the far one, the slider's row and its two ends (shares of the slope), the keys, the button, and the first switch on the upright with how far the next is. */
export const PANEL = { near: [0.93, 0.36], far: [1.06, 0.66], slider: [-0.21, 0.24, 0.68], keys: [0.14, 0.3], button: [0.3, 0.72], switches: [-0.25, 1.17, 0.655, 0.085] } as const;

reg({
  id: 'controlpanel',
  label: 'Control panel',
  about: 'The panel of a ship or a plant, to stand at: a sloping desk 93 cm up at its near edge with keys, a slider (`slider`), lamps and one big button on it, an upright behind that with a screen and a row of switches (`switch1`, `switch2`), its face to whoever works it (-Z). `Console`.',
  kind: 'stand',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Housing', color: '#59636c', kind: 'metal' }, dark: { label: 'Face & keys', color: '#22272c', kind: 'plastic' }, trim: { label: 'Edges & knobs', color: '#c3c9cc', kind: 'metal' }, warn: { label: 'Button', color: '#c8342a', kind: 'plastic' }, glow: { label: 'Screen & lamps', color: '#6fe0ff', kind: 'glow' } },
  grip: 'item',
  tall: 1.46,
  moves: {
    slider: { about: 'the knob of the slider, pushed up its slot', at: [PANEL.slider[0], lerp(PANEL.near[0], PANEL.far[0], PANEL.slider[1]), lerp(PANEL.near[1], PANEL.far[1], PANEL.slider[1])], slide: [0, (PANEL.far[0] - PANEL.near[0]) * (PANEL.slider[2] - PANEL.slider[1]), (PANEL.far[1] - PANEL.near[1]) * (PANEL.slider[2] - PANEL.slider[1])] },
    switch1: { about: 'the first switch of the row, pressed down', at: [PANEL.switches[0], PANEL.switches[1], PANEL.switches[2] + 0.024], turn: [-38, 0, 0] },
    switch2: { about: 'the second switch of the row, pressed down', at: [PANEL.switches[0] + PANEL.switches[3], PANEL.switches[1], PANEL.switches[2] + 0.024], turn: [-38, 0, 0] },
  },
  build({ m, part, sk, worn }) {
    const { near: N, far: F, slider: S, keys: Q, button: B, switches: W } = PANEL, slope = Math.atan2(F[0] - N[0], F[1] - N[1]), nrm = v3(0, Math.cos(slope), -Math.sin(slope));
    // on the slope: x to the left, how far up it, how far off it; and a box laid there
    const on = (x: number, f: number, off = 0) => v3(x, lerp(N[0], F[0], f), lerp(N[1], F[1], f)).addScaledVector(nrm, off), lay = (x: number, f: number, off = 0) => xf(on(x, f, off).toArray(), [-slope, 0, 0]), HW = 0.5, mid = (N[1] + F[1]) / 2, run = Math.hypot(F[0] - N[0], F[1] - N[1]);
    box(m('main'), lay(0, 0.5, -0.022), [HW * 2, 0.04, run + 0.02], sk); box(m('dark'), lay(0, 0.5, 0), [HW * 2 - 0.05, 0.004, run - 0.02], sk);
    box(m('main'), xf([0, 0.45, mid + 0.06]), [HW * 1.6, 0.86, 0.22], sk); box(m('dark'), xf([0, 0.04, mid + 0.06]), [HW * 1.7, 0.08, 0.26], sk);
    for (const s of [-1, 1]) { cut(m('main'), sk, [[-0.13, 0], [0.24, 0], [0.24, 0.5], [0.17, 0.5], [-0.17, 0.02]], 0.022, { m: xf([s * (HW - 0.011), F[0] - 0.14 - 0.02, mid]).multiply(EDGE) }); }
    sweep(m('trim'), [v3(-HW, N[0] - 0.012, N[1] - 0.014), v3(HW, N[0] - 0.012, N[1] - 0.014)], 0.013, sk, { cols: 8, caps: true });
    // the upright, leaning back a little: the screen in the middle and left of it, a row of switches to the right
    const lean = 8 * DEG, U = F[0] - 0.01, up = (x: number, y: number, off = 0) => v3(x, U + y * Math.cos(lean) + off * Math.sin(lean), F[1] + 0.012 + y * Math.sin(lean) - off * Math.cos(lean)), put = (x: number, y: number, off = 0) => xf(up(x, y, off).toArray(), [lean, 0, 0]);
    box(m('main'), put(0, 0.2, -0.032), [HW * 2, 0.4, 0.06], sk); box(m('dark'), put(0.13, 0.215, 0.002), [0.64, 0.31, 0.012], sk); box(m('glow'), put(0.13, 0.215, 0.0085), [0.58, 0.25, 0.002], sk);
    // what the screen shows: a frame of bars, a curve and a cross
    for (let i = 0; i < 6; i++) box(m('dark'), put(0.36 - i * 0.03, 0.135 + 0.012 * ((i * 5) % 7) / 2, 0.0098), [0.018, 0.03 + 0.012 * ((i * 5) % 7), 0.001], sk);
    sweep(m('dark'), Array.from({ length: 15 }, (_, i) => up(0.12 - i * 0.017, 0.22 + 0.045 * Math.sin(i * 0.75) * Math.cos(i * 0.21), 0.0102)), 0.0022, sk, { cols: 4, caps: true }); box(m('dark'), put(0, 0.29, 0.0098), [0.24, 0.004, 0.001], sk); box(m('dark'), put(0.32, 0.31, 0.0098), [0.12, 0.012, 0.001], sk);
    // switches: a plate each, a lever, a lamp over it (the last two are only there to be looked at)
    for (let i = 0; i < 4; i++) { const X = i < 2 ? W[0] + i * W[3] : W[0] - (i - 1) * W[3]; if (Math.abs(X) > HW - 0.04) continue; box(m('dark'), xf([X, W[1], W[2] + 0.026], [lean, 0, 0]), [0.04, 0.062, 0.008], sk); ball(m(worn >= 2 && i === 2 ? 'dark' : 'glow'), xf([X, W[1] + 0.052, W[2] + 0.026]).multiply(round(0.0075)), sk, { rows: 4, cols: 8 }); const s = i < 2 ? part(`switch${i + 1}`) : m; sweep(s('trim'), [v3(X, W[1], W[2] + 0.026), v3(X, W[1] + 0.012, W[2] + 0.008), v3(X, W[1] + 0.016, W[2] - 0.004)], (f) => 0.004 + 0.0022 * f, sk, { cols: 6, caps: true }); }
    // the slot with its marks and the knob in it
    box(m('trim'), lay(S[0], (S[1] + S[2]) / 2, 0.002), [0.07, 0.003, run * (S[2] - S[1]) + 0.05], sk); box(m('dark'), lay(S[0], (S[1] + S[2]) / 2, 0.0036), [0.009, 0.002, run * (S[2] - S[1]) + 0.03], sk); for (let i = 0; i <= 5; i++) box(m('dark'), lay(S[0] + 0.022, lerp(S[1], S[2], i / 5), 0.0036), [0.014, 0.001, 0.0025], sk);
    { const k = part('slider'); box(k('dark'), lay(S[0], S[1], 0.013), [0.034, 0.02, 0.026], sk); box(k('trim'), lay(S[0], S[1], 0.0235), [0.036, 0.003, 0.006], sk); }
    // three rows of keys and what is lit among them, the button under its ring, a row of lamps along the top
    for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) box(m((r * 6 + i) % 7 === 3 ? 'glow' : 'trim'), lay(Q[0] + (i - 2.5) * 0.029, Q[1] + r * 0.085 - 0.04, 0.006), [0.023, 0.009, 0.02], sk);
    { const P = lay(B[0], B[1]); lathe(m('trim'), [[0.033, 0], [0.033, 0.008], [0.027, 0.011], [0.026, 0.004]], P, sk, { cols: 18 }); lathe(m('warn'), [[0.024, 0.002], [0.024, 0.014], [0.017, 0.02], [0, 0.0215]], P, sk, { cols: 16 }); }
    for (let i = 0; i < 6; i++) { if (worn >= 2 && i % 4 === 1) continue; ball(m('glow'), lay(-0.36 + i * 0.06, 0.9, 0.003).multiply(round(0.0075)), sk, { rows: 4, cols: 8 }); }
    for (const [x, f] of [[-0.36, 0.3], [-0.36, 0.55], [-0.08, 0.45]]) { const P = lay(x, f); lathe(m('trim'), [[0.017, 0], [0.0165, 0.012], [0.013, 0.016], [0, 0.0165]], P, sk, { cols: 12 }); box(m('dark'), P.clone().multiply(xf([0, 0.0165, 0.007])), [0.003, 0.002, 0.012], sk); }
  },
  spots: () => ({ foot: [0, 0, 0] as [number, number, number], up: [0, 1, 0] as [number, number, number] }),
});
