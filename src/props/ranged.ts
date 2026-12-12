import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG } from '../core/math';
import { box, cyl, xf } from '../core/prims';
import { PISTOL, RIFLE } from './arms';
import { cut, EDGE, reg } from './base';

// What is shot with, age by age, in the two frames the clips have: the pistol's and the rifle's.

/** The guard round a trigger, and the trigger in it: under a long gun's action, just ahead of the fist. */
function guard(sink: Parameters<typeof box>[0], sk: Parameters<typeof box>[3]): void {
  sweep(sink, [new Vector3(0, 0.034, 0.04), new Vector3(0, 0.004, 0.05), new Vector3(0, 0, 0.08), new Vector3(0, 0.014, 0.108), new Vector3(0, 0.034, 0.112)], () => [0.007, 0.003], sk, { cols: 4, up: new Vector3(1, 0, 0) });
  box(sink, xf([0, 0.022, 0.072], [-20 * DEG, 0, 0]), [0.006, 0.022, 0.006], sk);
}

reg({
  id: 'shotgun',
  label: 'Shotgun',
  about: 'A pump-action shotgun: the wrist of its wooden stock in the fist, a fat barrel over a magazine tube, its muzzle where the `rifle` has its own, the ribbed slide where the other hand is. `AimRifle`, `FireRifle`.',
  kind: 'weapon',
  ages: ['modern', 'wasteland'],
  channels: { main: { label: 'Barrel & action', color: '#2f3237', kind: 'metal' }, wood: { label: 'Stock & slide', color: '#6b452a', kind: 'plastic' }, trim: { label: 'Tube & bead', color: '#4a4f56', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    // the stock in one piece: its wrist through the fist, the butt back and down; sawn short on a torn one
    box(m('wood'), xf([0, -0.012, -0.004], [-22 * DEG, 0, 0]), [0.03 * hand, 0.096, 0.04], sk);
    if (worn < 3) cut(m('wood'), sk, [[-0.06, 0.03], [-0.06, 0.082], [-0.2, 0.07], [-0.34, 0.058], [-0.34, -0.06], [-0.3, -0.064], [-0.16, -0.004]], 0.036, { m: EDGE });
    if (worn < 3) box(m('main'), xf([0, 0, -0.345]), [0.04, 0.124, 0.012], sk);
    box(m('main'), xf([0, 0.064, 0.07]), [0.04, 0.062, 0.27], sk);
    box(m('trim'), xf([-0.021, 0.064, 0.09]), [0.003, 0.03, 0.08], sk);
    guard(m('trim'), sk);
    cyl(m('main'), xf([0, RIFLE.muzzle[1], 0.47], [90 * DEG, 0, 0]), 0.0125, 0.0135, 0.54, sk, 8);
    cyl(m('trim'), xf([0, 0.042, 0.42], [90 * DEG, 0, 0]), 0.0115, 0.0115, 0.44, sk, 8);
    box(m('trim'), xf([0, 0.056, 0.63]), [0.012, 0.03, 0.014], sk);
    box(m('trim'), xf([0, 0.088, 0.725]), [0.005, 0.008, 0.008], sk);
    // the slide the other hand works, ribbed
    cyl(m('wood'), xf([0, 0.042, RIFLE.fore[2]], [90 * DEG, 0, 0]), 0.022, 0.022, 0.17, sk, 8);
    for (let i = 0; i < 5; i++) cyl(m('main'), xf([0, 0.042, RIFLE.fore[2] - 0.064 + i * 0.032], [90 * DEG, 0, 0]), 0.0228, 0.0228, 0.006, sk, 8);
  },
  spots: () => ({ muzzle: RIFLE.muzzle, fore: RIFLE.fore }),
});

reg({
  id: 'huntingrifle',
  label: 'Hunting rifle',
  about: 'A bolt-action rifle in a long wooden stock: its wrist in the fist, the bolt handle out to the right over the trigger, a long thin barrel with a blade sight, the muzzle where the `rifle` has its own. `AimRifle`, `FireRifle`.',
  kind: 'weapon',
  ages: ['historic', 'modern', 'wasteland'],
  channels: { main: { label: 'Barrel & bolt', color: '#35383d', kind: 'metal' }, wood: { label: 'Stock', color: '#7a5230', kind: 'plastic' }, trim: { label: 'Bands & sling', color: '#8a7a55', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    box(m('wood'), xf([0, -0.012, -0.004], [-22 * DEG, 0, 0]), [0.03 * hand, 0.096, 0.04], sk);
    // one piece of wood from the butt plate to two thirds up the barrel
    cut(m('wood'), sk, [[-0.06, 0.03], [-0.06, 0.08], [-0.2, 0.068], [-0.34, 0.056], [-0.34, -0.06], [-0.3, -0.064], [-0.16, -0.004]], 0.036, { m: EDGE });
    box(m('main'), xf([0, 0, -0.345]), [0.04, 0.122, 0.01], sk);
    cut(m('wood'), sk, [[-0.07, 0.032], [-0.07, 0.066], [0.5, 0.062], [0.52, 0.05], [0.5, 0.034], [0.14, 0.022], [0.1, 0.03]], 0.038, { m: EDGE });
    guard(m('main'), sk);
    // the action with its bolt: a knob on a bent arm, to the wearer's right
    cyl(m('main'), xf([0, 0.076, 0.03], [90 * DEG, 0, 0]), 0.0135, 0.0135, 0.2, sk, 8);
    sweep(m('main'), [new Vector3(0, 0.078, -0.02), new Vector3(-0.03, 0.07, -0.022), new Vector3(-0.045, 0.04, -0.026)], 0.005, sk, { cols: 5 });
    cyl(m('main'), xf([-0.046, 0.034, -0.027]), 0.009, 0.009, 0.014, sk, 7);
    cyl(m('main'), xf([0, RIFLE.muzzle[1] + 0.006, 0.44], [90 * DEG, 0, 0]), 0.007, 0.0095, 0.62, sk, 8);
    box(m('main'), xf([0, 0.088, 0.73]), [0.004, 0.012, 0.012], sk);
    box(m('main'), xf([0, 0.09, 0.14]), [0.014, 0.01, 0.012], sk);
    for (const z of [0.26, 0.48]) box(m('trim'), xf([0, 0.056, z]), [0.041, 0.044, 0.014], sk);
    // (a sling from the fore band to the butt, taken off one that is worn)
    if (worn < 2) sweep(m('trim'), [new Vector3(0, 0.03, 0.46), new Vector3(0, -0.03, 0.2), new Vector3(0, -0.07, -0.06), new Vector3(0, -0.062, -0.27)], () => [0.002, 0.012], sk, { cols: 4, up: new Vector3(1, 0, 0) });
  },
  spots: () => ({ muzzle: RIFLE.muzzle, fore: RIFLE.fore }),
});

reg({
  id: 'crossbow',
  label: 'Crossbow',
  about: 'A crossbow spanned and loaded: a wooden tiller held as a long gun is, a steel bow 62 cm wide across its end, the string back on the nut with a bolt before it, a stirrup at the nose. Its bolt leaves where the `rifle` has its muzzle. `AimRifle`, `FireRifle`.',
  kind: 'weapon',
  ages: ['historic'],
  channels: { main: { label: 'Tiller', color: '#6b452a', kind: 'plastic' }, metal: { label: 'Bow & fittings', color: '#6f767c', kind: 'metal' }, cord: { label: 'String & binding', color: '#d8cba6', kind: 'straw' }, bolt: { label: 'Bolt', color: '#8a6a3c', kind: 'plastic' } },
  grip: 'handle',
  wide: true,
  build({ m, sk, hand, worn }) {
    const Y = RIFLE.muzzle[1], BOW = 0.62;
    box(m('main'), xf([0, -0.008, -0.004], [-20 * DEG, 0, 0]), [0.03 * hand, 0.09, 0.04], sk);
    cut(m('main'), sk, [[-0.06, 0.028], [-0.06, Y], [0.66, Y], [0.66, 0.04], [0.3, 0.022], [0.12, 0.03]], 0.04, { m: EDGE });
    cut(m('main'), sk, [[-0.06, 0.028], [-0.06, 0.07], [-0.33, 0.06], [-0.33, -0.03], [-0.29, -0.034], [-0.16, 0.0]], 0.036, { m: EDGE });
    // the long trigger bar under the tiller, the nut the string sits on
    sweep(m('metal'), [new Vector3(0, 0.03, 0.1), new Vector3(0, 0.008, 0.07), new Vector3(0, -0.004, -0.02)], () => [0.006, 0.003], sk, { cols: 4, up: new Vector3(1, 0, 0) });
    cyl(m('metal'), xf([0, Y + 0.002, 0.2], [0, 0, 90 * DEG]), 0.014, 0.014, 0.03, sk, 8);
    // the bow, bent back by the string; bound to the tiller with cord. A torn one has shot its bolt and broken its string
    const span = worn >= 3 ? 0 : 1, tipZ = 0.56 - 0.07 * span;
    const limb = (s: number) => [0, 0.33, 0.66, 1].map((f) => new Vector3(s * f * BOW / 2, Y - 0.004, 0.64 - (0.64 - tipZ) * f * f));
    for (const s of [-1, 1]) sweep(m('metal'), limb(s), (f) => [0.006 - 0.002 * f, 0.016 - 0.006 * f], sk, { cols: 4, caps: true, up: new Vector3(0, 1, 0) });
    box(m('cord'), xf([0, Y - 0.006, 0.636]), [0.046, 0.05, 0.03], sk);
    if (span) for (const s of [-1, 1]) sweep(m('cord'), [new Vector3(s * BOW / 2, Y + 0.002, tipZ), new Vector3(0, Y + 0.008, 0.21)], 0.002, sk, { cols: 4 });
    sweep(m('metal'), [new Vector3(-0.03, Y - 0.01, 0.66), new Vector3(-0.034, Y - 0.01, 0.72), new Vector3(0, Y - 0.01, 0.745), new Vector3(0.034, Y - 0.01, 0.72), new Vector3(0.03, Y - 0.01, 0.66)], 0.004, sk, { cols: 5 });
    if (span) {
      cyl(m('bolt'), xf([0, Y + 0.008, 0.45], [90 * DEG, 0, 0]), 0.0045, 0.0045, 0.46, sk, 6);
      cyl(m('metal'), xf([0, Y + 0.008, 0.7], [90 * DEG, 0, 0]), 0.001, 0.007, 0.04, sk, 4);
      for (const a of [0, 90]) box(m('cord'), xf([0, Y + 0.008, 0.25], [0, 0, a * DEG]), [0.02, 0.0015, 0.05], sk);
    }
  },
  spots: () => ({ muzzle: RIFLE.muzzle, fore: RIFLE.fore }),
});

reg({
  id: 'blaster',
  label: 'Blaster pistol',
  about: 'A beam pistol: a blocky body over the grip, a power cell under a short barrel ringed with cooling fins, a lens at the muzzle (where the `pistol` has its own) and a charge light on each side. `AimPistol`, `FirePistol`.',
  kind: 'weapon',
  ages: ['scifi'],
  channels: { main: { label: 'Body', color: '#c9ced3', kind: 'metal' }, frame: { label: 'Grip & fins', color: '#2e3238', kind: 'metal' }, trim: { label: 'Panels', color: '#d9742b', kind: 'plastic' }, glow: { label: 'Lens & lights', color: '#63e6ff', kind: 'glass' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const [, Y, Z] = PISTOL.muzzle;
    box(m('frame'), xf([0, -0.012, -0.004], [-14 * DEG, 0, 0]), [0.026 * hand, 0.108, 0.038], sk);
    box(m('frame'), xf([0, -0.07, -0.018], [-14 * DEG, 0, 0]), [0.03 * hand, 0.01, 0.046], sk);
    sweep(m('frame'), [new Vector3(0, 0.03, 0.03), new Vector3(0, 0.004, 0.04), new Vector3(0, 0.012, 0.085), new Vector3(0, 0.034, 0.088)], () => [0.006, 0.003], sk, { cols: 4, up: new Vector3(1, 0, 0) });
    // the body: a slab with a stepped back and a sight rail; a panel and a light each side
    cut(m('main'), sk, [[-0.05, 0.036], [-0.05, 0.07], [-0.03, 0.09], [0.07, 0.09], [0.09, 0.08], [0.09, 0.036]], 0.034, { m: EDGE });
    box(m('frame'), xf([0, 0.094, 0.02]), [0.012, 0.008, 0.08], sk);
    for (const s of [-1, 1]) {
      box(m('trim'), xf([s * 0.0175, 0.064, 0.0]), [0.002, 0.026, 0.06], sk);
      if (worn < 3 || s > 0) box(m('glow'), xf([s * 0.0178, 0.064, 0.058]), [0.002, 0.012, 0.022], sk);
    }
    box(m('frame'), xf([0, 0.03, 0.115]), [0.022, 0.026, 0.05], sk);
    // the barrel and its fins, the lens
    cyl(m('main'), xf([0, Y, 0.12], [90 * DEG, 0, 0]), 0.011, 0.013, 0.07, sk, 8);
    for (let i = 0; i < 3; i++) cyl(m('frame'), xf([0, Y, 0.1 + i * 0.017], [90 * DEG, 0, 0]), 0.018, 0.018, 0.006, sk, 8);
    cyl(m('frame'), xf([0, Y, Z - 0.008], [90 * DEG, 0, 0]), 0.015, 0.012, 0.016, sk, 8);
    cyl(m('glow'), xf([0, Y, Z], [90 * DEG, 0, 0]), 0.009, 0.009, 0.004, sk, 8);
  },
  spots: () => ({ muzzle: PISTOL.muzzle }),
});

reg({
  id: 'blastrifle',
  label: 'Blaster rifle',
  about: 'A beam rifle: a long slab-sided body with a power cell before the trigger, a shrouded barrel with a lens at its end (where the `rifle` has its muzzle), an open frame stock and a sight block on top. `AimRifle`, `FireRifle`, `Reload`.',
  kind: 'weapon',
  ages: ['scifi'],
  channels: { main: { label: 'Body', color: '#c9ced3', kind: 'metal' }, frame: { label: 'Grip, stock & shroud', color: '#2e3238', kind: 'metal' }, trim: { label: 'Panels', color: '#d9742b', kind: 'plastic' }, glow: { label: 'Cell & lens', color: '#63e6ff', kind: 'glass' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const [, Y, Z] = RIFLE.muzzle;
    box(m('frame'), xf([0, -0.014, -0.004], [-16 * DEG, 0, 0]), [0.027 * hand, 0.1, 0.038], sk);
    guard(m('frame'), sk);
    cut(m('main'), sk, [[-0.09, 0.034], [-0.09, 0.085], [-0.05, 0.1], [0.3, 0.1], [0.34, 0.086], [0.34, 0.04], [0.14, 0.034]], 0.04, { m: EDGE });
    for (const s of [-1, 1]) box(m('trim'), xf([s * 0.0205, 0.072, 0.08]), [0.002, 0.022, 0.2], sk);
    // the cell: it glows less as it is used up
    box(m('frame'), xf([0, 0.01, 0.2]), [0.034, 0.06, 0.07], sk);
    for (let i = 0; i < (worn >= 3 ? 1 : worn >= 2 ? 2 : 3); i++) box(m('glow'), xf([0, -0.008 + i * 0.016, 0.2]), [0.036, 0.008, 0.05], sk);
    // the fore-end the other hand has, the barrel in its shroud, the lens
    box(m('frame'), xf([0, 0.056, RIFLE.fore[2] + 0.06]), [0.044, 0.05, 0.2], sk);
    cyl(m('main'), xf([0, Y, 0.6], [90 * DEG, 0, 0]), 0.012, 0.014, 0.24, sk, 8);
    for (let i = 0; i < 4; i++) cyl(m('frame'), xf([0, Y, 0.55 + i * 0.04], [90 * DEG, 0, 0]), 0.019, 0.019, 0.012, sk, 8);
    cyl(m('frame'), xf([0, Y, Z - 0.012], [90 * DEG, 0, 0]), 0.018, 0.015, 0.024, sk, 8);
    cyl(m('glow'), xf([0, Y, Z], [90 * DEG, 0, 0]), 0.011, 0.011, 0.004, sk, 8);
    // a sight block, and a stock that is a frame of two bars and a butt pad
    box(m('frame'), xf([0, 0.112, 0.06]), [0.022, 0.024, 0.09], sk);
    box(m('glow'), xf([0, 0.114, 0.106]), [0.014, 0.014, 0.002], sk);
    for (const [y0, y1] of [[0.088, 0.08], [0.04, -0.02]]) sweep(m('frame'), [new Vector3(0, y0, -0.09), new Vector3(0, y1, -0.33)], () => [0.008, 0.012], sk, { cols: 4, up: new Vector3(1, 0, 0) });
    box(m('frame'), xf([0, 0.03, -0.338]), [0.034, 0.13, 0.016], sk);
  },
  spots: () => ({ muzzle: RIFLE.muzzle, fore: RIFLE.fore }),
});
