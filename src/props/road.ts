import { Matrix4, Vector3 } from 'three';
import { Skin } from '../core/bones';
import { Sink, sweep } from '../core/builder';
import { DEG, TAU } from '../core/math';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { reg, rod } from './base';
import { hung } from './house';
import { filed } from '../parts/worlds';

// What is carried on the road and to work: loads with a handle on top, which hang from the fist as a pail does
// (`CarryHung`). Each is built standing, its foot at 0 and its length along the fist (the builder's z), and turned by `hung`.

/** A handle over the top of a load: a grip in the fist at the origin, a post down to the top at each end of it. `top` is the load's top in its standing frame, `drop` the fist's height there. */
export function grip(handle: Sink, post: Sink, sk: Skin, at: Matrix4, top: number, drop: number, hand: number, half = 0.055): void {
  cyl(handle, xf([0, 0, 0]), 0.0125 * hand, 0.0125 * hand, 2 * half - 0.012, sk, 8);
  for (const s of [-1, 1]) sweep(post, [new Vector3(0, drop, s * (half - 0.004)), new Vector3(0, drop - 0.004, s * half), new Vector3(0, top, s * (half + 0.006))].map((p) => p.applyMatrix4(at)), 0.0055, sk, { cols: 5 });
}

reg({
  id: 'suitcase',
  label: 'Suitcase',
  about: 'A leather suitcase with two straps and capped corners, 52 cm long, hung from the fist by the handle on its top: it hangs to +Z, 41 cm from the fist to its foot, its length along the fist. `CarryHung` (preferred).',
  kind: 'load',
  ...filed('steam-modern wasteland'),
  channels: { main: { label: 'Case', color: '#7a5230', kind: 'leather' }, trim: { label: 'Straps & corners', color: '#4a3020', kind: 'leather' }, metal: { label: 'Buckles & locks', color: '#b79a54', kind: 'metal' }, handle: { label: 'Grip', color: '#3f2c20', kind: 'leather' } },
  grip: 'handle',
  thick: 0.025,
  hangs: true,
  build({ m, sk, hand, worn }) {
    const W = 0.15, H = 0.36, L = 0.52, DROP = H + 0.05, at = hung(DROP), put = (p: [number, number, number], r: [number, number, number] = [0, 0, 0]) => at.clone().multiply(xf(p, r));
    box(m('main'), put([0, H / 2, 0]), [W, H, L], sk);
    // the lid's seam, a third of the way across; a strap round it either side of the handle; a cap on every corner
    box(m('trim'), put([W * 0.18, H / 2, 0]), [0.006, H + 0.004, L + 0.004], sk);
    for (const s of [-1, 1]) {
      box(m('trim'), put([0, H / 2, s * 0.15]), [W + 0.008, H + 0.008, 0.032], sk);
      box(m('metal'), put([W / 2 + 0.005, H * 0.62, s * 0.15]), [0.006, 0.03, 0.04], sk);
      if (worn < 3 || s > 0) box(m('metal'), put([W * 0.18, H + 0.004, s * 0.09]), [0.03, 0.008, 0.022], sk);
    }
    for (const x of [-1, 1]) for (const y of [0, 1]) for (const z of [-1, 1]) ball(m('trim'), put([x * (W / 2 - 0.012), y * H + (y ? -0.012 : 0.012), z * (L / 2 - 0.012)]).multiply(xf([0, 0, 0], [0, 0, 0], [0.024, 0.024, 0.03])), sk, { rows: 4, cols: 6 });
    grip(m('handle'), m('metal'), sk, at, H, DROP, hand, 0.06);
  },
  spots: () => ({ foot: [0, 0, 0.41], up: [0, 0, -1] }),
});

reg({
  id: 'briefcase',
  label: 'Briefcase',
  about: 'A flat briefcase with a flap and two clasps, 42 cm long, hung from the fist by its handle: it hangs to +Z, 34 cm from the fist to its foot. `CarryHung` (preferred).',
  kind: 'load',
  ...filed('modern scifi'),
  channels: { main: { label: 'Case', color: '#3a2a22', kind: 'leather' }, trim: { label: 'Flap & edging', color: '#241a15', kind: 'leather' }, metal: { label: 'Clasps', color: '#c2b280', kind: 'metal' }, handle: { label: 'Grip', color: '#241a15', kind: 'leather' } },
  grip: 'handle',
  thick: 0.025,
  hangs: true,
  build({ m, sk, hand, worn }) {
    const W = 0.085, H = 0.3, L = 0.42, DROP = H + 0.04, at = hung(DROP), put = (p: [number, number, number]) => at.clone().multiply(xf(p));
    box(m('main'), put([0, H / 2, 0]), [W, H, L], sk);
    // the flap over the top and a third of the way down the front, with a clasp near each end; edging round the foot
    box(m('trim'), put([0.006, H * 0.84, 0]), [W + 0.004, H * 0.34, L + 0.006], sk);
    box(m('trim'), put([0, 0.012, 0]), [W + 0.006, 0.024, L + 0.006], sk);
    for (const s of [-1, 1]) if (worn < 3 || s < 0) box(m('metal'), put([W / 2 + 0.008, H * 0.66, s * 0.13]), [0.008, 0.04, 0.03], sk);
    grip(m('handle'), m('metal'), sk, at, H, DROP, hand);
  },
  spots: () => ({ foot: [0, 0, 0.34], up: [0, 0, -1] }),
});

reg({
  id: 'shoppingbag',
  label: 'Shopping bag',
  about: 'A paper bag with two cord handles, a loaf and some greens showing at its top: it hangs to +Z, 43 cm from the fist to its foot. What is in it is a mesh of its own (`shoppingbag_goods`). `CarryHung` (preferred).',
  kind: 'load',
  ...filed('modern'),
  channels: { main: { label: 'Bag', color: '#c9a97a', kind: 'felt' }, trim: { label: 'Handles & fold', color: '#8a6a44', kind: 'felt' }, goods: { label: 'Shopping', color: '#7d9a45', kind: 'felt' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand, worn }) {
    const W = 0.13, H = 0.31, L = 0.27, DROP = H + 0.12, at = hung(DROP), put = (p: [number, number, number], r: [number, number, number] = [0, 0, 0], s: [number, number, number] | number = 1) => at.clone().multiply(xf(p, r, s));
    // the bag, a little wider at its mouth, with the creases of its folded sides
    for (const [y, k] of [[H * 0.25, 0.94], [H * 0.75, 1]] as const) box(m('main'), put([0, y, 0]), [W * k, H / 2, L * k], sk);
    box(m('trim'), put([0, H - 0.012, 0]), [W + 0.004, 0.024, L + 0.004], sk);
    for (const s of [-1, 1]) box(m('trim'), put([0, H * 0.5, s * (L / 2 + 0.001)]), [0.004, H * 0.9, 0.002], sk);
    // a cord from each broad side up to the fist (one has torn out of a bag that is done for)
    for (const s of [-1, 1]) {
      if (worn >= 3 && s > 0) continue;
      sweep(m('trim'), [[H - 0.02, -0.07], [H + 0.05, -0.05], [DROP, -0.012], [DROP, 0.012], [H + 0.05, 0.05], [H - 0.02, 0.07]].map(([y, z]) => new Vector3(s * (W / 2 - 0.004) * Math.min(1, (DROP - y) / 0.1), y, z).applyMatrix4(at)), 0.003, sk, { cols: 4 });
    }
    // what shows at the top: a loaf on end and a bunch of greens
    lathe(m('goods'), [[0, 0], [0.03, 0.01], [0.036, 0.09], [0.022, 0.13], [0, 0.136]], put([0.01, H - 0.07, -0.05], [0, 0, 8 * DEG]), sk, { cols: 8 });
    for (let i = 0; i < 4; i++) ball(m('goods'), put([-0.01 + 0.014 * (i % 2), H + 0.02 + 0.012 * i, 0.05 + 0.02 * (i % 3)], [0.3 * i, 0, 0.4 - 0.25 * i], [0.022, 0.05, 0.01]), sk, { rows: 4, cols: 6 });
    cyl(m('trim'), xf(), 0.008 * hand, 0.008 * hand, 0.05, sk, 6);
  },
  spots: () => ({ foot: [0, 0, 0.43], up: [0, 0, -1] }),
});

reg({
  id: 'tote',
  label: 'Tote bag',
  about: 'A canvas tote with two webbing handles and a darker base, something printed on its side, slack and half full: it hangs to +Z, 50 cm from the fist to its foot. `CarryHung`.',
  kind: 'load',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Canvas', color: '#e6dfc8', kind: 'felt' }, trim: { label: 'Handles & base', color: '#2f4a6a', kind: 'felt' }, mark: { label: 'Print', color: '#c2352e', kind: 'felt' } },
  grip: 'handle',
  thick: [0.014, 0.026],
  hangs: true,
  build({ m, sk, hand, worn }) {
    const W = 0.11, H = 0.34, L = 0.36, DROP = H + 0.16, at = hung(DROP), put = (p: [number, number, number], r: [number, number, number] = [0, 0, 0], s: [number, number, number] | number = 1) => at.clone().multiply(xf(p, r, s));
    // soft sides, squarer than a ball: full at the bottom where the load lies, pinched flat toward the mouth
    const sq = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
    const bag = (ch: string, y0: number, y1: number, grow: number) => ball(m(ch), put([0, H / 2, 0], [0, 0, 0], [W / 2 + grow, H / 2, L / 2 + grow]), sk, { rows: 10, cols: 16, warp: (q) => {
      q.set(sq(q.x, 0.5), sq(q.y, 0.35), sq(q.z, 0.4));
      const k = (q.y + 1) / 2;
      q.x *= 1 - 0.62 * k * k;
      q.z *= 0.9 + 0.1 * k;
      q.y = -1 + 2 * (y0 + (y1 - y0) * k);
    } });
    bag('main', 0, 1, 0);
    bag('trim', 0, 0.22, 0.002);
    // the print on both broad sides: a block and two lines (worn down to a scrap on a torn one)
    const on = (s: number, k: number, z: number, h: number, l: number) => box(m('mark'), put([s * ((W / 2) * (1 - 0.62 * k * k) + 0.0006), H * k, z], [0, 0, s * 0.2 * k]), [0.003, h, l], sk);
    for (const s of [-1, 1]) {
      if (worn < 3) on(s, 0.58, 0, 0.09, 0.12);
      for (const k of worn >= 3 ? [0.4] : [0.4, 0.34]) on(s, k, 0, 0.012, k > 0.37 ? 0.16 : 0.1);
    }
    // a handle from each broad side up to the fist, sewn down a hand below the mouth
    for (const s of [-1, 1]) {
      if (worn >= 3 && s < 0) continue;
      const x = (y: number) => s * (W * 0.2) * Math.min(1, (DROP - y) / 0.14) + (y < H ? s * 0.012 : 0);
      sweep(m('trim'), [[H - 0.1, -0.075], [H - 0.01, -0.075], [H + 0.08, -0.05], [DROP, -0.012], [DROP, 0.012], [H + 0.08, 0.05], [H - 0.01, 0.075], [H - 0.1, 0.075]].map(([y, z]) => new Vector3(x(y), y, z).applyMatrix4(at)), (): [number, number] => [0.011, 0.0022], sk, { cols: 4, caps: true, up: new Vector3(0, 0, 1) });
    }
    cyl(m('trim'), xf(), 0.008 * hand, 0.008 * hand, 0.05, sk, 6);
  },
  spots: () => ({ foot: [0, 0, 0.5], up: [0, 0, -1] }),
});

reg({
  id: 'toolbox',
  label: 'Toolbox',
  about: 'A steel toolbox with a ridged lid and two latches, 44 cm long, hung from the fist by the bar over its lid: it hangs to +Z, 25 cm from the fist to its foot. `CarryHung` (preferred).',
  kind: 'load',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Box', color: '#a83a2c', kind: 'metal' }, trim: { label: 'Latches & edges', color: '#9aa0a4', kind: 'metal' }, handle: { label: 'Grip', color: '#2b2e33', kind: 'rubber' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand, worn }) {
    const W = 0.2, H = 0.2, L = 0.44, DROP = H + 0.05, at = hung(DROP), put = (p: [number, number, number], r: [number, number, number] = [0, 0, 0]) => at.clone().multiply(xf(p, r));
    box(m('main'), put([0, 0.07, 0]), [W, 0.14, L], sk);
    // the lid: two leaves that meet in a ridge under the handle
    for (const s of [-1, 1]) box(m('main'), put([s * W * 0.24, 0.165, 0], [0, 0, -s * 22 * DEG]), [W * 0.56, 0.012, L], sk);
    for (const s of [-1, 1]) box(m('main'), put([0, 0.165, s * (L / 2 - 0.004)]), [W * 0.9, 0.06, 0.008], sk);
    box(m('trim'), put([0, 0.14, 0]), [W + 0.006, 0.01, L + 0.006], sk);
    for (const s of [-1, 1]) if (worn < 3 || s > 0) box(m('trim'), put([W / 2 + 0.004, 0.125, s * 0.12], [0, 0, worn >= 2 && s < 0 ? 0.5 : 0]), [0.008, 0.05, 0.035], sk);
    grip(m('handle'), m('trim'), sk, at, H - 0.004, DROP, hand, 0.075);
  },
  spots: () => ({ foot: [0, 0, 0.25], up: [0, 0, -1] }),
});

reg({
  id: 'jerrycan',
  label: 'Fuel can',
  about: 'A pressed steel fuel can of 20 litres with a cross stamped in each side and a capped spout, hung from the fist by the bar on its top: it hangs to +Z, 49 cm from the fist to its foot. `CarryHung` (preferred).',
  kind: 'vessel',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Can', color: '#5a6642', kind: 'metal' }, trim: { label: 'Seam & cap', color: '#3d4630', kind: 'metal' }, handle: { label: 'Grip', color: '#3d4630', kind: 'metal' } },
  grip: 'handle',
  thick: 0.022,
  hangs: true,
  build({ m, sk, hand, worn }) {
    const W = 0.16, H = 0.42, L = 0.34, DROP = H + 0.07, at = hung(DROP), put = (p: [number, number, number], r: [number, number, number] = [0, 0, 0]) => at.clone().multiply(xf(p, r));
    box(m('main'), put([0, H / 2, 0]), [W, H, L], sk);
    box(m('trim'), put([0, H / 2, 0]), [0.008, H + 0.008, L + 0.008], sk);
    // a cross pressed into each side, proud of it; a dent in one of a can that has been dropped
    for (const s of [-1, 1]) for (const a of [-1, 1]) box(m('main'), put([s * (W / 2 + (worn >= 2 && s > 0 ? -0.004 : 0.002)), H * 0.46, 0], [a * 50 * DEG * s, 0, 0]), [0.008, 0.03, L * 0.95], sk);
    // the shoulder that slopes to the spout at the front, and the spout with its cap and lever
    box(m('main'), put([0, H + 0.02, -0.04]), [W * 0.8, 0.04, L * 0.6], sk);
    cyl(m('trim'), put([0, H + 0.035, L / 2 - 0.06], [-30 * DEG, 0, 0]), 0.028, 0.03, 0.06, sk, 8);
    box(m('trim'), put([0, H + 0.07, L / 2 - 0.07], [-30 * DEG, 0, 0]), [0.012, 0.008, 0.07], sk);
    cyl(m('handle'), xf(), 0.011 * hand, 0.011 * hand, 0.12, sk, 8);
    for (const s of [-1, 1]) box(m('handle'), put([0, H + 0.035 + 0.02, s * 0.064 - 0.0]), [0.014, DROP - H - 0.02, 0.012], sk);
  },
  spots: () => ({ foot: [0, 0, 0.49], up: [0, 0, -1] }),
});

/** The extinguisher, standing: how far the fist on its lever is over its foot, and where the other hand has the horn (to the left of the one who carries it, up from the foot, ahead). */
export const EXTINGUISHER = { drop: 0.5, horn: [0.085, 0.33, 0.14] as [number, number, number] };

reg({
  id: 'extinguisher',
  label: 'Fire extinguisher',
  about: 'A fire extinguisher: a steel bottle under a valve with a gauge, hung from the fist by the lever over its top (it hangs to +Z, 50 cm from the fist to its foot), a hose from the valve round to a horn that points out past the thumb, where the other hand takes it. `Spray`; `CarryHung`.',
  kind: 'tool',
  ...filed('modern scifi'),
  channels: { main: { label: 'Bottle', color: '#b3262a', kind: 'metal' }, band: { label: 'Band', color: '#e6dcc4', kind: 'plastic' }, trim: { label: 'Valve & lever', color: '#8d9499', kind: 'metal' }, hose: { label: 'Hose & horn', color: '#1c1d20', kind: 'rubber' }, handle: { label: 'Grip', color: '#1c1d20', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.022,
  hangs: true,
  build({ m, sk, hand, worn }) {
    const DROP = EXTINGUISHER.drop, R = 0.066, at = hung(DROP), put = (p: [number, number, number], r: [number, number, number] = [0, 0, 0]) => at.clone().multiply(xf(p, r));
    const v = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(at), [hx, hy, hz] = EXTINGUISHER.horn;
    const dent = (q: Vector3) => void (worn >= 2 && q.x > 0.03 && q.y > 0.1 && q.y < 0.19 && (q.x -= 0.01));
    lathe(m('main'), [[0, 0.004], [R - 0.008, 0.004], [R, 0.014], [R, 0.33], [R - 0.014, 0.372], [0.024, 0.396], [0.024, 0.41], [0, 0.41]], at, sk, { cols: 14, warp: dent });
    lathe(m('trim'), [[R - 0.004, 0], [R + 0.003, 0], [R + 0.003, 0.018], [R - 0.004, 0.022]], at, sk, { cols: 14 });
    lathe(m('band'), [[R - 0.002, 0.19], [R + 0.0025, 0.192], [R + 0.0025, 0.288], [R - 0.002, 0.29]], at, sk, { cols: 14 });
    // the valve with its gauge, the fixed handle under the fingers and the lever in the fist
    box(m('trim'), put([0, 0.43, 0]), [0.036, 0.044, 0.04], sk);
    cyl(m('trim'), put([-0.026, 0.43, 0], [0, 0, 90 * DEG]), 0.016, 0.016, 0.014, sk, 8);
    box(m('trim'), put([0, 0.457, -0.035]), [0.018, 0.008, 0.11], sk);
    box(m('trim'), put([0, (0.45 + DROP) / 2, 0.062], [-14 * DEG, 0, 0]), [0.014, DROP - 0.44, 0.01], sk);
    cyl(m('handle'), xf(), 0.011 * hand, 0.011 * hand, 0.13, sk, 8);
    // the hose, out of the valve's side and round to the horn; a horn that has been through a fire or two is chipped short
    sweep(m('hose'), [v(0.016, 0.43, 0), v(0.07, 0.435, 0.005), v(0.1, 0.4, 0.03), v(hx + 0.005, hy + 0.015, hz - 0.06), v(hx, hy, hz - 0.03)], 0.0095, sk, { cols: 6 });
    sweep(m('handle'), [v(hx, hy, hz - 0.045), v(hx, hy, hz + 0.045)], 0.0135 * hand, sk, { cols: 8, caps: true });
    const len = worn >= 3 ? 0.07 : 0.12;
    sweep(m('hose'), [v(hx, hy, hz + 0.04), v(hx, hy, hz + 0.07), v(hx, hy, hz + 0.05 + len)], (f) => 0.016 + 0.03 * f, sk, { cols: 10 });
  },
  spots: () => ({ foot: [0, 0, EXTINGUISHER.drop], up: [0, 0, -1] }),
});

reg({
  id: 'umbrella',
  label: 'Umbrella',
  about: 'An open umbrella: a crook handle in the fist, the shaft 80 cm out past the thumb to an eight-panelled canopy a metre across, on ribs and stretchers. `Umbrella` (preferred).',
  kind: 'tool',
  ...filed('sail-modern'),
  channels: { main: { label: 'Canopy', color: '#2b3038', kind: 'cloth' }, handle: { label: 'Handle', color: '#6e4a2a', kind: 'plastic' }, metal: { label: 'Shaft & ribs', color: '#9aa1a6', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0125 * hand, TOP = 0.8, R = 0.5, rim = TOP - 0.16;
    // the handle, and the crook under the fist turned towards the knuckles
    rod(m('handle'), sk, r, -0.1, 0.055);
    sweep(m('handle'), [[0, -0.095, 0], [0, -0.128, 0.008], [0, -0.15, 0.036], [0, -0.136, 0.066], [0, -0.108, 0.072]].map(([x, y, z]) => new Vector3(x, y, z)), r * 0.94, sk, { cols: 6, caps: true });
    rod(m('metal'), sk, 0.0055, 0.05, TOP + 0.045, { segs: 6 });
    cyl(m('metal'), xf([0, 0.07, 0]), r * 0.95, r * 0.95, 0.03, sk, 8);
    // the canopy: eight flat panels, a thin shell so that it is seen from under as well; one panel is gone from a torn one
    const dome: [number, number][] = [[0, TOP + 0.004], [0.13, TOP - 0.012], [0.27, TOP - 0.05], [0.4, TOP - 0.105], [R, rim]];
    const arc: [number, number] | undefined = worn >= 3 ? [TAU / 8, TAU] : undefined;
    lathe(m('main'), [...dome, ...dome.slice(0, -1).reverse().map(([x, y]): [number, number] => [Math.max(0, x - 0.004), y - 0.007])], xf([0, 0, 0]), sk, arc ? { cols: 8, arc } : { cols: 8 });
    cyl(m('metal'), xf([0, TOP + 0.012, 0]), 0.012, 0.02, 0.02, sk, 8);
    // a rib under every seam with a tip at the rim, and a stretcher up to it from the runner on the shaft
    cyl(m('metal'), xf([0, 0.5, 0]), 0.011, 0.011, 0.03, sk, 8);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU, c = Math.cos(a), z = Math.sin(a), on = (q: number, y: number) => new Vector3(c * q, y, z * q);
      sweep(m('metal'), dome.map(([x, y]) => on(x, y - 0.009)), 0.0028, sk, { cols: 4 });
      sweep(m('metal'), [on(0.012, 0.5), on(0.27, TOP - 0.06)], 0.0024, sk, { cols: 4 });
      ball(m('metal'), xf([c * (R + 0.006), rim - 0.006, z * (R + 0.006)], [0, 0, 0], [0.006, 0.006, 0.006]), sk, { rows: 3, cols: 5 });
    }
  },
});

reg({
  id: 'handbag',
  label: 'Handbag',
  about: 'A lady\'s leather handbag with a flap, a clasp and two short handles, 28 cm long, hung from the fist: it hangs to +Z, 31 cm from the fist to its foot. `CarryHung` (preferred).',
  kind: 'load',
  ...filed('modern scifi'),
  channels: { main: { label: 'Leather', color: '#7a2f3a', kind: 'leather' }, trim: { label: 'Flap & handles', color: '#5a212a', kind: 'leather' }, metal: { label: 'Clasp & rings', color: '#c9a03c', kind: 'metal' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand, worn }) {
    const W = 0.085, H = 0.17, L = 0.28, DROP = 0.31, at = hung(DROP), put = (p: [number, number, number], r: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]) => at.clone().multiply(xf(p, r, s));
    // a soft body, wider at the foot than at the mouth, the flap over its top and half down one face
    ball(m('main'), put([0, H * 0.5, 0], [0, 0, 0], [W * 0.62, H * 0.62, L * 0.56]), sk, { rows: 8, cols: 12, warp: (q) => void ((q.y = Math.max(-0.8, Math.min(0.8, q.y))), q.y > 0 && ((q.x *= 0.78), (q.z *= 0.9))) });
    box(m('trim'), put([0, H * 0.985, 0]), [W * 0.66, 0.012, L * 0.86], sk);
    if (worn < 3) box(m('trim'), put([W * 0.36, H * 0.76, 0], [0, 0, 0.16]), [0.008, H * 0.46, L * 0.8], sk);
    box(m('metal'), put([W * 0.44, H * 0.56, 0]), [0.008, 0.026, 0.034], sk);
    // two handles in an arch from ring to ring, meeting in the fist
    cyl(m('trim'), xf([0, 0, 0]), 0.011 * hand, 0.011 * hand, 0.09, sk, 8);
    for (const s of [-1, 1]) {
      for (const e of [-1, 1]) sweep(m('trim'), [new Vector3(s * 0.006, DROP, e * 0.04), new Vector3(s * 0.012, DROP - 0.01, e * 0.06), new Vector3(s * 0.028, H + 0.03, e * 0.08), new Vector3(s * 0.03, H - 0.012, e * 0.082)].map((p) => p.applyMatrix4(at)), 0.0052, sk, { cols: 5 });
      for (const e of [-1, 1]) ball(m('metal'), put([s * 0.031, H - 0.014, e * 0.082], [0, 0, 0], [0.006, 0.009, 0.009]), sk, { rows: 3, cols: 6 });
    }
  },
  spots: () => ({ foot: [0, 0, 0.31], up: [0, 0, -1] }),
});

reg({
  id: 'oxybottle',
  label: 'Air bottle',
  about: 'A spare bottle of breathing air: a steel cylinder 46 cm long with a valve, a gauge and a carrying handle along its side, hung from the fist: it hangs to +Z, lying along the fist, 21 cm from the fist to its underside. `CarryHung` (preferred).',
  kind: 'load',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Cylinder', color: '#d9a441', kind: 'metal' }, paint: { label: 'Shoulder band', color: '#e9e6df', kind: 'metal' }, metal: { label: 'Valve & handle', color: '#8d9499', kind: 'metal' }, handle: { label: 'Grip', color: '#2e3236', kind: 'plastic' }, glow: { label: 'Gauge', color: '#7be07a', kind: 'glow' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand, worn }) {
    const R = 0.07, DROP = 0.07 + 2 * R, at = hung(DROP), lie = at.clone().multiply(xf([0, R, 0], [90 * DEG, 0, 0]));
    // the cylinder lies along the fist (its length on the grip's Y): a round foot one end, a shoulder and a neck the other
    lathe(m('main'), [[0, -0.2], [R * 0.7, -0.19], [R, -0.16], [R, 0.13], [R * 0.86, 0.17], [0.03, 0.2], [0.024, 0.215], [0, 0.215]], lie, sk, { cols: 14 });
    lathe(m('paint'), [[R + 0.001, 0.09], [R + 0.001, 0.13], [R * 0.86 + 0.001, 0.17], [R * 0.86, 0.168], [R, 0.128], [R, 0.09]], lie, sk, { cols: 14 });
    cyl(m('metal'), lie.clone().multiply(xf([0, 0.235, 0])), 0.018, 0.02, 0.045, sk, 8);
    cyl(m('metal'), lie.clone().multiply(xf([0.03, 0.24, 0], [0, 0, 90 * DEG])), 0.008, 0.008, 0.04, sk, 6);
    if (worn < 3) cyl(m('glow'), lie.clone().multiply(xf([0, 0.24, 0.03], [90 * DEG, 0, 0])), 0.016, 0.016, 0.012, sk, 10);
    for (const y of [-0.12, 0.06]) lathe(m('metal'), [[R + 0.004, y - 0.01], [R + 0.004, y + 0.01], [R, y + 0.01], [R, y - 0.01]], lie, sk, { cols: 14 });
    grip(m('handle'), m('metal'), sk, at, 2 * R, DROP, hand, 0.06);
  },
  spots: () => ({ foot: [0, 0, 0.21], up: [0, 0, -1] }),
});
