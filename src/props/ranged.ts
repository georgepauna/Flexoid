import { Matrix4, Vector3 } from 'three';
import { Skin } from '../core/bones';
import { Sink, sweep } from '../core/builder';
import { DEG, TAU } from '../core/math';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { bound, PISTOL, RIFLE } from './arms';
import { cut, EDGE, reg, rod } from './base';
import { filed } from '../parts/worlds';

// What is shot with, age by age, in the two frames the clips have: the pistol's and the rifle's.

/** The guard round a trigger, and the trigger in it: under a long gun's action, just ahead of the fist. */
export function guard(sink: Parameters<typeof box>[0], sk: Parameters<typeof box>[3]): void {
  sweep(sink, [new Vector3(0, 0.034, 0.04), new Vector3(0, 0.004, 0.05), new Vector3(0, 0, 0.08), new Vector3(0, 0.014, 0.108), new Vector3(0, 0.034, 0.112)], () => [0.007, 0.003], sk, { cols: 4, up: new Vector3(1, 0, 0) });
  box(sink, xf([0, 0.022, 0.072], [-20 * DEG, 0, 0]), [0.006, 0.022, 0.006], sk);
}

reg({
  id: 'shotgun',
  label: 'Shotgun',
  about: 'A pump-action shotgun: the wrist of its wooden stock in the fist, a fat barrel over a magazine tube, its muzzle where the `rifle` has its own, the ribbed slide where the other hand is. `AimRifle`, `FireRifle`, `Rack`.',
  kind: 'weapon',
  ...filed('modern wasteland'),
  channels: { main: { label: 'Barrel & action', color: '#2f3237', kind: 'metal' }, wood: { label: 'Stock & slide', color: '#6b452a', kind: 'plastic' }, trim: { label: 'Tube & bead', color: '#4a4f56', kind: 'metal' } },
  grip: 'handle',
  thick: [0.03, 0.043],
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
  ...filed('steam-modern wasteland'),
  channels: { main: { label: 'Barrel & bolt', color: '#35383d', kind: 'metal' }, wood: { label: 'Stock', color: '#7a5230', kind: 'plastic' }, trim: { label: 'Bands & sling', color: '#8a7a55', kind: 'leather' } },
  grip: 'handle',
  thick: [0.03, 0.043],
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
  id: 'sniperrifle',
  label: 'Sniper rifle',
  about: 'A heavy bolt-action rifle for the long shot: a straight stock with a raised cheek piece and a pistol grip in the fist, a box magazine before the trigger, a thick barrel with a slotted brake at the muzzle, a long telescopic sight on two rings over the action, and a bipod folded forward under the fore-end (a worn one has lost a leg of it, a torn one its sight\'s front cap). The muzzle where the `rifle` has its own. `AimProne`, `FireProne` and the other long-gun clips.',
  kind: 'weapon',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Barrel & action', color: '#2e3136', kind: 'metal' }, stock: { label: 'Stock', color: '#59664f', kind: 'plastic' }, trim: { label: 'Sight & bipod', color: '#1c1e22', kind: 'metal' }, lens: { label: 'Lens', color: '#7fb6d9', kind: 'plastic' } },
  grip: 'handle',
  thick: [0.03, 0.043],
  build({ m, sk, hand, worn }) {
    box(m('stock'), xf([0, -0.014, -0.004], [-18 * DEG, 0, 0]), [0.03 * hand, 0.1, 0.042], sk);
    // the stock: straight back from the grip to a butt pad, a cheek piece raised on it, and the fore-end under the barrel
    cut(m('stock'), sk, [[-0.05, 0.03], [-0.05, 0.078], [-0.36, 0.078], [-0.36, -0.05], [-0.31, -0.054], [-0.14, 0.004]], 0.038, { m: EDGE });
    box(m('stock'), xf([0, 0.09, -0.2]), [0.032, 0.022, 0.15], sk);
    box(m('trim'), xf([0, 0.014, -0.366]), [0.04, 0.134, 0.014], sk);
    cut(m('stock'), sk, [[-0.07, 0.03], [-0.07, 0.066], [0.46, 0.062], [0.48, 0.048], [0.46, 0.03], [0.12, 0.022]], 0.044, { m: EDGE });
    guard(m('main'), sk);
    box(m('main'), xf([0, -0.014, 0.15], [8 * DEG, 0, 0]), [0.026, 0.07, 0.05], sk);
    // the action and its bolt, the heavy barrel and the brake with its slots
    cyl(m('main'), xf([0, 0.078, 0.03], [90 * DEG, 0, 0]), 0.0155, 0.0155, 0.22, sk, 8);
    sweep(m('main'), [new Vector3(0, 0.08, -0.03), new Vector3(-0.032, 0.072, -0.032), new Vector3(-0.048, 0.04, -0.036)], 0.0055, sk, { cols: 5 });
    cyl(m('main'), xf([-0.049, 0.034, -0.037]), 0.01, 0.01, 0.016, sk, 7);
    cyl(m('main'), xf([0, RIFLE.muzzle[1] + 0.006, 0.42], [90 * DEG, 0, 0]), 0.0105, 0.013, 0.58, sk, 8);
    cyl(m('main'), xf([0, RIFLE.muzzle[1] + 0.006, RIFLE.muzzle[2] - 0.035], [90 * DEG, 0, 0]), 0.0165, 0.0165, 0.07, sk, 8);
    for (const z of [-0.05, -0.03, -0.01]) box(m('trim'), xf([0, RIFLE.muzzle[1] + 0.006, RIFLE.muzzle[2] + z]), [0.035, 0.008, 0.008], sk);
    // the sight: a tube swelling to a bell at each end, two rings, a turret on top and one at the side
    const sy = 0.128;
    lathe(m('trim'), [[0, -0.15], [0.016, -0.15], [0.016, -0.1], [0.0125, -0.085], [0.0125, 0.06], [0.021, 0.085], [0.021, 0.17], [0, 0.17]], xf([0, sy, 0.04], [90 * DEG, 0, 0]), sk, { cols: 10 });
    lathe(m('lens'), [[0, 0], [0.0185, 0], [0.0185, 0.002], [0, 0.002]], xf([0, sy, 0.04 + (worn >= 3 ? 0.162 : 0.1705)], [90 * DEG, 0, 0]), sk, { cols: 10 });
    lathe(m('lens'), [[0, 0], [0.0135, 0], [0.0135, -0.002], [0, -0.002]], xf([0, sy, 0.04 - 0.1505], [90 * DEG, 0, 0]), sk, { cols: 10 });
    for (const z of [-0.04, 0.07]) box(m('main'), xf([0, sy - 0.022, z]), [0.03, 0.05, 0.016], sk);
    cyl(m('trim'), xf([0, sy + 0.02, 0.016]), 0.0095, 0.0095, 0.018, sk, 8);
    cyl(m('trim'), xf([-0.02, sy, 0.016], [0, 0, 90 * DEG]), 0.0095, 0.0095, 0.018, sk, 8);
    // the bipod: a block under the fore-end and two legs folded forward along the barrel, a foot on each
    box(m('trim'), xf([0, 0.024, 0.46]), [0.04, 0.02, 0.03], sk);
    for (const s of [-1, 1]) {
      if (worn >= 2 && s > 0) continue;
      cyl(m('trim'), xf([s * 0.016, 0.018, 0.57], [90 * DEG, 0, 0]), 0.005, 0.005, 0.2, sk, 6);
      box(m('trim'), xf([s * 0.016, 0.016, 0.675]), [0.012, 0.012, 0.018], sk);
    }
  },
  spots: () => ({ muzzle: RIFLE.muzzle, fore: RIFLE.fore }),
});

/** A crossbow: how wide its bow is, where the string is on the nut and where between the ends of the bow when it is let go, and the far end of the stirrup it is stood on. */
export const CROSSBOW = { wide: 0.62, nut: 0.21, slack: 0.56, foot: 0.785 };

reg({
  id: 'crossbow',
  label: 'Crossbow',
  about: 'A crossbow spanned and loaded: a wooden tiller held as a long gun is, a steel bow 62 cm wide across its end, the string back on the nut with a bolt before it, a stirrup at the nose. Its bolt leaves where the `rifle` has its muzzle. `AimRifle`, `FireRifle`.',
  kind: 'weapon',
  ...filed('medieval renaissance'),
  channels: { main: { label: 'Tiller', color: '#6b452a', kind: 'plastic' }, metal: { label: 'Bow & fittings', color: '#6f767c', kind: 'metal' }, cord: { label: 'String & binding', color: '#d8cba6', kind: 'straw' }, bolt: { label: 'Bolt', color: '#8a6a3c', kind: 'plastic' } },
  grip: 'handle',
  thick: [0.03, 0.045],
  wide: true,
  build({ m, part, sk, hand, worn }) {
    const Y = RIFLE.muzzle[1], BOW = CROSSBOW.wide;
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
    sweep(m('metal'), [new Vector3(-0.022, Y - 0.01, 0.652), new Vector3(-0.052, Y - 0.01, 0.69), new Vector3(-0.055, Y - 0.01, 0.75), new Vector3(0, Y - 0.01, CROSSBOW.foot), new Vector3(0.055, Y - 0.01, 0.75), new Vector3(0.052, Y - 0.01, 0.69), new Vector3(0.022, Y - 0.01, 0.652)], 0.004, sk, { cols: 5 });
    if (span) {
      const b = part('bolt');
      cyl(b('bolt'), xf([0, Y + 0.008, 0.45], [90 * DEG, 0, 0]), 0.0045, 0.0045, 0.46, sk, 6);
      cyl(b('metal'), xf([0, Y + 0.008, 0.7], [90 * DEG, 0, 0]), 0.001, 0.007, 0.04, sk, 4);
      for (const a of [0, 90]) box(b('cord'), xf([0, Y + 0.008, 0.25], [0, 0, a * DEG]), [0.02, 0.0015, 0.05], sk);
    }
  },
  moves: {
    bolt: { about: 'the bolt in its groove', at: [0, RIFLE.muzzle[1] + 0.008, 0.45], hand: { at: [0, RIFLE.muzzle[1] + 0.012, 0.34], up: [0, 0, 1], fwd: [0, -1, 0] } },
    slack: {
      about: 'the string let go: 0 back on the nut, 1 straight across between the ends of the bow, which has gone forward',
      at: [0, RIFLE.muzzle[1], 0.21],
      shift(channel, p, out) {
        const Y = RIFLE.muzzle[1], f = Math.min(Math.abs(p.x) / (CROSSBOW.wide / 2), 1.05);
        if (channel === 'metal' && p.y > Y - 0.03) out.z = 0.07 * f * f;
        if (channel === 'cord' && p.y > Y - 0.004 && p.z < 0.6) out.z = 0.07 + (1 - Math.min(f, 1)) * 0.28;
      },
    },
  },
  spots: () => ({ muzzle: RIFLE.muzzle, fore: RIFLE.fore, nose: [0, RIFLE.muzzle[1] - 0.01, CROSSBOW.foot] }),
});

reg({
  id: 'blaster',
  label: 'Blaster pistol',
  about: 'A beam pistol: a blocky body over the grip, a power cell under a short barrel ringed with cooling fins, a lens at the muzzle (where the `pistol` has its own) and a charge light on each side. `AimPistol`, `FirePistol`.',
  kind: 'weapon',
  ...filed('scifi'),
  channels: { main: { label: 'Body', color: '#c9ced3', kind: 'metal' }, frame: { label: 'Grip & fins', color: '#2e3238', kind: 'metal' }, trim: { label: 'Panels', color: '#d9742b', kind: 'plastic' }, glow: { label: 'Lens & lights', color: '#63e6ff', kind: 'glass' } },
  grip: 'handle',
  thick: [0.026, 0.04],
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
  ...filed('scifi'),
  channels: { main: { label: 'Body', color: '#c9ced3', kind: 'metal' }, frame: { label: 'Grip, stock & shroud', color: '#2e3238', kind: 'metal' }, trim: { label: 'Panels', color: '#d9742b', kind: 'plastic' }, glow: { label: 'Cell & lens', color: '#63e6ff', kind: 'glass' } },
  grip: 'handle',
  thick: [0.027, 0.04],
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

reg({
  id: 'flintlock',
  label: 'Flintlock pistol',
  about: 'A single-shot pistol of the age of sail: a curved wooden stock with a brass cap on its butt, the lock with its cock and pan on the right, a round barrel to where the `pistol` has its muzzle, a ramrod under it. `AimPistol`, `FirePistol`.',
  kind: 'weapon',
  ...filed('sail steam'),
  channels: { wood: { label: 'Stock', color: '#6b452a', kind: 'plastic' }, main: { label: 'Barrel & lock', color: '#4a4f56', kind: 'metal' }, trim: { label: 'Brass', color: '#b8923f', kind: 'metal' } },
  grip: 'handle',
  thick: [0.026, 0.046],
  build({ m, sk, hand, worn }) {
    const [, Y, Z] = PISTOL.muzzle;
    sweep(m('wood'), [new Vector3(0, -0.082, -0.03), new Vector3(0, -0.04, -0.016), new Vector3(0, 0.01, -0.002), new Vector3(0, 0.042, 0.03), new Vector3(0, 0.048, 0.11)], (f) => [0.013 * hand * (1.15 - 0.3 * f), 0.019 - 0.004 * f], sk, { cols: 7, caps: true, up: new Vector3(1, 0, 0) });
    ball(m('trim'), xf([0, -0.088, -0.032], [0, 0, 0], [0.017, 0.012, 0.021]), sk, { rows: 4, cols: 8 });
    cyl(m('main'), xf([0, Y, (Z + 0.0) / 2 + 0.01], [90 * DEG, 0, 0]), 0.0075, 0.0095, Z - 0.02, sk, 8);
    cyl(m('trim'), xf([0, Y - 0.017, 0.105], [90 * DEG, 0, 0]), 0.003, 0.003, 0.1, sk, 5);
    sweep(m('trim'), [new Vector3(0, 0.03, 0.02), new Vector3(0, 0.004, 0.03), new Vector3(0, 0, 0.055), new Vector3(0, 0.014, 0.075), new Vector3(0, 0.034, 0.078)], () => [0.006, 0.0026], sk, { cols: 4, up: new Vector3(1, 0, 0) });
    // the lock, on the wearer's right: a plate, the cock with its flint (down on a worn one: it has been fired), the pan and its steel
    box(m('main'), xf([-0.0125, 0.05, 0.03]), [0.004, 0.022, 0.07], sk);
    box(m('main'), xf([-0.016, 0.07, worn >= 2 ? 0.022 : 0.006], [worn >= 2 ? 0.5 : -0.3, 0, 0]), [0.006, 0.034, 0.01], sk);
    box(m('main'), xf([-0.016, 0.066, 0.05], [0.25, 0, 0]), [0.006, 0.024, 0.008], sk);
  },
  spots: () => ({ muzzle: PISTOL.muzzle }),
});

/** A musket stood on its butt: where that ends, where the middle of its ramrod is and how long it is, where a fist has that, and the line and the mouth of its barrel. */
export const MUSKET = { butt: -0.349, rod: [0, RIFLE.muzzle[1] - 0.03, 0.5] as [number, number, number], long: 0.66, hold: 0.775, bore: RIFLE.muzzle[1] + 0.004, mouth: 0.92 };

reg({
  id: 'musket',
  label: 'Musket',
  about: 'A long smooth-bore musket: a wooden stock from the butt to the muzzle held by three brass bands, a flint lock on the right, a ramrod under the barrel, held as the `rifle` is with its muzzle a little further out. `AimRifle`, `FireRifle`.',
  kind: 'weapon',
  ...filed('renaissance-steam'),
  channels: { wood: { label: 'Stock', color: '#6b452a', kind: 'plastic' }, main: { label: 'Barrel & lock', color: '#4a4f56', kind: 'metal' }, trim: { label: 'Brass', color: '#b8923f', kind: 'metal' } },
  grip: 'handle',
  thick: [0.03, 0.043],
  build({ m, part, sk, hand, worn }) {
    const Y = RIFLE.muzzle[1], END = 0.92;
    box(m('wood'), xf([0, -0.012, -0.004], [-22 * DEG, 0, 0]), [0.03 * hand, 0.096, 0.04], sk);
    cut(m('wood'), sk, [[-0.06, 0.03], [-0.06, 0.08], [-0.2, 0.066], [-0.34, 0.05], [-0.34, -0.07], [-0.3, -0.074], [-0.16, -0.006]], 0.038, { m: EDGE });
    box(m('trim'), xf([0, -0.01, -0.345]), [0.04, 0.124, 0.008], sk);
    cut(m('wood'), sk, [[-0.07, 0.032], [-0.07, Y - 0.004], [END - 0.1, Y - 0.006], [END - 0.1, Y - 0.03], [0.14, 0.022], [0.1, 0.03]], 0.036, { m: EDGE });
    guard(m('trim'), sk);
    cyl(m('main'), xf([0, Y + 0.004, 0.42], [90 * DEG, 0, 0]), 0.0085, 0.0115, END - 0.02 + 0.1, sk, 8);
    cyl(part('ramrod')('trim'), xf([0, MUSKET.rod[1], MUSKET.rod[2]], [90 * DEG, 0, 0]), 0.0034, 0.0034, MUSKET.long, sk, 5);
    cyl(part('ramrod')('trim'), xf([0, MUSKET.rod[1], MUSKET.rod[2] + MUSKET.long / 2 - 0.006], [90 * DEG, 0, 0]), 0.0062, 0.0042, 0.012, sk, 6);
    for (const z of worn >= 3 ? [0.3, 0.55] : [0.3, 0.55, 0.78]) box(m('trim'), xf([0, Y - 0.012, z]), [0.04, 0.046, 0.016], sk);
    box(m('main'), xf([-0.02, 0.06, 0.03]), [0.004, 0.026, 0.11], sk);
    box(m('main'), xf([-0.024, 0.086, -0.004], [-0.3, 0, 0]), [0.006, 0.04, 0.012], sk);
    box(m('main'), xf([-0.024, 0.08, 0.06], [0.25, 0, 0]), [0.006, 0.028, 0.01], sk);
  },
  moves: { ramrod: { about: 'the ramrod: in its pipes under the barrel, or drawn all the way out ahead of them', at: MUSKET.rod, slide: [0, 0, 0.68], hand: { at: [0, MUSKET.rod[1], MUSKET.hold], up: [0, 0, 1], fwd: [0, 1, 0] } } },
  spots: () => ({ muzzle: [0, RIFLE.muzzle[1] + 0.004, 0.94] as [number, number, number], fore: RIFLE.fore, butt: [0, -0.01, MUSKET.butt] as [number, number, number] }),
});

reg({
  id: 'smg',
  label: 'Submachine gun',
  about: 'A short automatic gun: a tube of a body with a straight magazine down before the trigger, a perforated jacket round a stub of barrel, a folding wire stock, held as the `rifle` is but ending 50 cm ahead of the fist. `AimRifle`, `FireRifle`, `Reload`.',
  kind: 'weapon',
  ...filed('modern wasteland'),
  channels: { main: { label: 'Body & barrel', color: '#2f3237', kind: 'metal' }, grip: { label: 'Grips', color: '#4a3524', kind: 'plastic' }, trim: { label: 'Magazine & stock', color: '#4a4f56', kind: 'metal' } },
  grip: 'handle',
  thick: [0.027, 0.04],
  build({ m, sk, hand, worn }) {
    const Y = RIFLE.muzzle[1];
    box(m('grip'), xf([0, -0.014, -0.004], [-16 * DEG, 0, 0]), [0.027 * hand, 0.1, 0.038], sk);
    guard(m('trim'), sk);
    cyl(m('main'), xf([0, Y, 0.1], [90 * DEG, 0, 0]), 0.021, 0.021, 0.36, sk, 10);
    box(m('main'), xf([0, 0.04, 0.09]), [0.03, 0.03, 0.2], sk);
    box(m('main'), xf([-0.022, Y, 0.06]), [0.006, 0.012, 0.07], sk);
    // the jacket with its holes, the muzzle; the magazine; the fore grip where the other hand is
    cyl(m('trim'), xf([0, Y, 0.37], [90 * DEG, 0, 0]), 0.0175, 0.0175, 0.19, sk, 10);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) box(m('main'), xf([s * 0.0165, Y, 0.31 + i * 0.04]), [0.004, 0.012, 0.018], sk);
    cyl(m('main'), xf([0, Y, 0.48], [90 * DEG, 0, 0]), 0.009, 0.009, 0.05, sk, 8);
    box(m('trim'), xf([0, -0.05, 0.2]), [0.022, 0.2, 0.036], sk);
    box(m('grip'), xf([0, 0.03, RIFLE.fore[2]]), [0.034, 0.03, 0.12], sk);
    box(m('trim'), xf([0, Y + 0.028, 0.46]), [0.004, 0.014, 0.008], sk);
    box(m('trim'), xf([0, Y + 0.028, -0.05]), [0.016, 0.012, 0.01], sk);
    // the wire stock, out to the shoulder (folded away under the body of a torn one)
    if (worn < 3) {
      for (const s of [-1, 1]) cyl(m('trim'), xf([s * 0.014, Y - 0.01, -0.2], [90 * DEG, 0, 0]), 0.004, 0.004, 0.26, sk, 5);
      box(m('trim'), xf([0, Y - 0.03, -0.335]), [0.036, 0.09, 0.008], sk);
    }
  },
  spots: () => ({ muzzle: [0, RIFLE.muzzle[1], 0.505] as [number, number, number], fore: RIFLE.fore }),
});

/** The bow of `Shoot`: half its length, how far its string is from the grip when braced, how far the arrow is over the middle of the fist, and how far the string comes back at full draw. */
export const BOW = { half: 0.72, brace: 0.16, nock: 0.046, reach: 0.6 };
/** Where the tip of a limb goes at full draw: toward the other tip, and back. */
const BENT = [0.085, 0.14];

/** An arrow from its nock along `at`'s +Y: a shaft, three feathers, a head. */
export function arrow(shaft: Sink, fletch: Sink, point: Sink, sk: Skin, at: Matrix4, len = 0.78, worn = 0): void {
  cyl(shaft, at.clone().multiply(xf([0, len / 2, 0])), 0.0055, 0.0055, len, sk, 5);
  cyl(shaft, at.clone().multiply(xf([0, 0.004, 0])), 0.007, 0.007, 0.012, sk, 5);
  for (let i = 0; i < (worn >= 3 ? 2 : 3); i++) box(fletch, at.clone().multiply(xf([0, 0.075, 0], [0, (i / 3) * TAU + 0.5, 0])).multiply(xf([0.011, 0, 0], [0, 0, -0.12])), [0.016, 0.085, 0.0016], sk);
  lathe(point, [[0.006, 0], [0.013, 0.012], [0.009, 0.03], [0, 0.062]], at.clone().multiply(xf([0, len - 0.012, 0])), sk, { cols: 4 });
}

// one stave for both bows: `H` is half its length, `long` the plain round stave of a longbow
const bowOf = (id: 'bow' | 'longbow' | 'horsebow', label: string, about: string, at: string, H: number, long: boolean, curl = 0) =>
  reg({
    id,
    label,
    about,
    kind: 'weapon',
    ...filed(at),
    channels: { main: { label: 'Limbs', color: '#8a5a32', kind: 'plastic' }, grip: { label: 'Grip', color: '#4a3020', kind: 'leather' }, trim: { label: 'Tips', color: '#d8cba6', kind: 'plastic' }, cord: { label: 'String', color: '#e6dcc0', kind: 'straw' }, arrow: { label: 'Arrow shaft', color: '#c9a56c', kind: 'plastic' }, fletch: { label: 'Feathers', color: '#b8402e', kind: 'felt' }, point: { label: 'Arrowhead', color: '#8f979c', kind: 'metal' } },
    grip: 'handle',
    build({ m, sk, hand, worn }) {
      const { brace: B, nock: N } = BOW, n = curl ? 32 : 20;
      // (`curl`: the ears of a horseman's bow turn away from the string past four fifths of the limb)
      const bend = (y: number) => { const u = Math.abs(y) / H, e = Math.max(0, (u - 0.72) / 0.28); return curl ? B * 1.06 * Math.pow(Math.min(u, 0.78) / 0.78, 1.35) - curl * e * e : B * Math.pow(u, 1.7); };
      // the stave: thick and round in the fist, broad and flat down each limb, thin at the tips (a torn one is bound where it split)
      sweep(m('main'), Array.from({ length: n + 1 }, (_, i) => ((y) => new Vector3(0, y, bend(y)))(-H + (2 * H * i) / n)), (f) => ((u) => (long ? [0.0128 - 0.0062 * u, 0.0135 * hand - 0.0068 * u] : [0.0125 + 0.006 * Math.sin(Math.min(1, u * 2.2) * Math.PI) - 0.0055 * u, 0.0125 * hand - 0.0075 * Math.min(1, u * 1.6)]))(Math.abs(2 * f - 1)), sk, { cols: 8, caps: true, up: new Vector3(1, 0, 0) });
      rod(m('grip'), sk, 0.0152 * hand, -0.058, 0.058);
      for (const s of [-1, 1]) cyl(m('trim'), xf([0, s * (H - 0.012), bend(H - 0.012)], [s * 0.36, 0, 0]), 0.0085, 0.0085, 0.034, sk, 6);
      if (worn >= 3) cyl(m('grip'), xf([0, 0.36, bend(0.36)], [0.2, 0, 0]), 0.0175, 0.0175, 0.05, sk, 6);
      // the string from tip to tip through the nocking point, and the thread served round it there
      const ends = (s: number) => (curl ? [new Vector3(0, s * (H - 0.014), bend(H - 0.014) + 0.01), new Vector3(0, s * H * 0.86, bend(H * 0.86) + 0.012), new Vector3(0, s * H * 0.78, B + 0.012)] : [new Vector3(0, s * (H - 0.016), B)]);
      sweep(m('cord'), [...ends(-1), new Vector3(0, N, B), ...ends(1).reverse()], 0.0028, sk, { cols: 4 });
      cyl(m('cord'), xf([0, N, B]), 0.0042, 0.0042, 0.07, sk, 5);
      // the arrow on it, beside the stave over the fist, its head 62 cm out before the bow until it is drawn
      arrow(m('arrow'), m('fletch'), m('point'), sk, xf([-0.0185, N, B], [-90 * DEG, 0, 0]), 0.78, worn);
    },
    draws: {
      reach: BOW.reach,
      nock: [0, BOW.nock, BOW.brace],
      with: ['arrow', 'fletch', 'point'],
      shift(channel, p, out) {
        const { nock: N, reach: R } = BOW, s = Math.sign(p.y);
        if (channel === 'arrow' || channel === 'fletch' || channel === 'point') return void out.set(0, 0, R);
        // a limb bends from the grip out, as the square of how far out; the string is straight from each tip to the nock
        const u = channel === 'cord' && Math.abs(p.y) < H - 0.03 ? 1 : Math.pow(Math.min(1, Math.max(0, (Math.abs(p.y) - 0.1) / (H - 0.1))), 2);
        const w = channel === 'cord' && Math.abs(p.y) < H - 0.03 ? 1 - Math.abs(p.y - N) / (p.y > N ? H - N : H + N) : 0;
        out.set(0, -s * BENT[0] * u * (1 - w), BENT[1] * u * (1 - w) + R * w);
      },
    },
    spots: () => ({ nock: [0, BOW.nock, BOW.brace] }),
  });

bowOf('bow', 'Bow', 'A hunting bow of 1.44 m, braced: a leather grip in the fist, the limbs up and down the fist\'s own line, the string 16 cm from the grip to +Z, toward the one who draws it. The string is drawn (`PropDef.draws`): while an arrow is on it (`ClipProp.strung`, `Flexoid.propAt`) the nock goes where the other hand is, up to 60 cm back, the limbs bend, and the arrow lies on the fist; with no arrow on it the string is straight and there is no arrow. `Shoot`.', 'prehistoric ancient medieval renaissance wasteland', BOW.half, false);
bowOf('horsebow', 'Horseman\'s bow', 'A short bow of horn and sinew for the saddle, 1.2 m from tip to tip, its ends turned forward away from the string (which lies along them until it is drawn), braced and drawn as the `bow` is and by the same hands: the grip in the fist, the string 16 cm to +Z, the arrow its own. `Shoot`.', 'ancient medieval renaissance steppe mideast eastasia', 0.6, false, 0.085);
bowOf('longbow', 'Longbow', 'A war bow as tall as its archer, 1.84 m of plain round stave with horn at the tips, braced and drawn as the `bow` is and by the same hands: the grip in the fist, the string 16 cm to +Z, the arrow its own. `Shoot`.', 'ancient medieval renaissance wasteland', 0.92, true);

reg({
  id: 'arrow',
  label: 'Arrow',
  about: 'An arrow of 78 cm by itself, the fist round its shaft a hand from the feathers, its head out past the thumb: what is taken from a quiver or handed over. The arrow that is shot is the `bow`\'s own.',
  kind: 'weapon',
  ...filed('prehistoric ancient medieval renaissance wasteland'),
  channels: { main: { label: 'Shaft', color: '#c9a56c', kind: 'plastic' }, fletch: { label: 'Feathers', color: '#b8402e', kind: 'felt' }, point: { label: 'Head', color: '#8f979c', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    arrow(m('main'), m('fletch'), m('point'), sk, xf([0, -0.2, 0]), 0.78, worn);
  },
});

reg({
  id: 'raygun',
  label: 'Ray pistol',
  about: 'A ray pistol of the rocket age: a round body like a bulb over the grip, a fin along its back, a long thin barrel through three rings to a lit emitter where the `pistol` has its muzzle. `AimPistol`, `FirePistol`.',
  kind: 'weapon',
  ...filed('scifi'),
  channels: { main: { label: 'Body', color: '#b8402e', kind: 'metal' }, frame: { label: 'Grip & barrel', color: '#c9ced3', kind: 'metal' }, trim: { label: 'Rings & fin', color: '#d9b04a', kind: 'metal' }, glow: { label: 'Emitter', color: '#9dff7a', kind: 'glow' } },
  grip: 'handle',
  thick: [0.025, 0.038],
  build({ m, sk, hand, worn }) {
    const [, Y, Z] = PISTOL.muzzle;
    box(m('frame'), xf([0, -0.014, -0.006], [-16 * DEG, 0, 0]), [0.025 * hand, 0.104, 0.036], sk);
    sweep(m('frame'), [new Vector3(0, 0.03, 0.028), new Vector3(0, 0.004, 0.038), new Vector3(0, 0.012, 0.08), new Vector3(0, 0.034, 0.084)], () => [0.006, 0.003], sk, { cols: 4, up: new Vector3(1, 0, 0) });
    // the bulb, the fin on its back, the barrel and its rings, the emitter (dark on a torn one)
    ball(m('main'), xf([0, Y, 0.012], [0, 0, 0], [0.03, 0.034, 0.058]), sk, { rows: 6, cols: 10 });
    cut(m('trim'), sk, [[-0.05, Y + 0.02], [-0.064, Y + 0.062], [-0.02, Y + 0.046], [0.02, Y + 0.03]], 0.005, { m: EDGE });
    cyl(m('frame'), xf([0, Y, 0.105], [90 * DEG, 0, 0]), 0.0065, 0.009, 0.1, sk, 7);
    for (let i = 0; i < 3; i++) cyl(m('trim'), xf([0, Y, 0.078 + i * 0.026], [90 * DEG, 0, 0]), 0.017 - i * 0.003, 0.017 - i * 0.003, 0.005, sk, 8);
    ball(m(worn >= 3 ? 'frame' : 'glow'), xf([0, Y, Z - 0.006], [0, 0, 0], 0.0105), sk, { rows: 4, cols: 8 });
    if (worn >= 3) box(m('glow'), xf([0.0305, Y, 0.012]), [0.002, 0.008, 0.014], sk);
  },
  spots: () => ({ muzzle: PISTOL.muzzle }),
});

reg({
  id: 'plasmarifle',
  label: 'Plasma rifle',
  about: 'A heavy energy rifle held as a long gun is: a slab of a body with a lit cell in its side, a barrel of two rails with a coil between them, a shoulder brace, its bolt of plasma leaving where the `rifle` has its muzzle. `AimRifle`, `FireRifle`.',
  kind: 'weapon',
  ...filed('scifi'),
  channels: { main: { label: 'Body', color: '#4a5560', kind: 'metal' }, frame: { label: 'Grip & brace', color: '#1e2126', kind: 'plastic' }, trim: { label: 'Rails & coil', color: '#aab2b8', kind: 'metal' }, glow: { label: 'Cell & muzzle', color: '#ff8a3a', kind: 'glow' } },
  grip: 'handle',
  thick: [0.03, 0.043],
  build({ m, sk, hand, worn }) {
    const [, Y, Z] = RIFLE.muzzle;
    box(m('frame'), xf([0, -0.012, -0.004], [-18 * DEG, 0, 0]), [0.03 * hand, 0.1, 0.04], sk);
    guard(m('frame'), sk);
    // the brace: a bar back to a padded plate
    box(m('frame'), xf([0, 0.05, -0.2]), [0.022, 0.022, 0.26], sk);
    box(m('frame'), xf([0, 0.022, -0.335]), [0.04, 0.12, 0.022], sk);
    // the body, stepped down toward the muzzle, with the cell in its side (gone dark and cracked on a torn one)
    cut(m('main'), sk, [[-0.09, 0.034], [-0.09, 0.1], [0.06, 0.112], [0.2, 0.1], [0.3, 0.092], [0.3, 0.04], [0.14, 0.026]], 0.05, { m: EDGE });
    for (const s of [-1, 1]) if (worn < 3 || s > 0) box(m('glow'), xf([s * 0.0255, 0.07, 0.03]), [0.002, 0.03, 0.11], sk);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) box(m('frame'), xf([s * 0.026, 0.07, -0.012 + i * 0.028]), [0.003, 0.034, 0.005], sk);
    box(m('frame'), xf([0, 0.04, RIFLE.fore[2]]), [0.044, 0.03, 0.13], sk);
    // two rails to the muzzle, the coil wound between them, the mouth lit
    for (const dy of [-0.016, 0.016]) box(m('trim'), xf([0, Y + dy, 0.5]), [0.018, 0.008, 0.42], sk);
    for (let i = 0; i < 7; i++) cyl(m('trim'), xf([0, Y, 0.36 + i * 0.045], [90 * DEG, 0, 0]), 0.0115, 0.0115, 0.014, sk, 7);
    cyl(m('glow'), xf([0, Y, 0.5], [90 * DEG, 0, 0]), 0.006, 0.006, 0.4, sk, 6);
    box(m('main'), xf([0, Y, Z - 0.022]), [0.03, 0.048, 0.03], sk);
    cyl(m('glow'), xf([0, Y, Z - 0.004], [90 * DEG, 0, 0]), 0.009, 0.009, 0.006, sk, 7);
  },
  spots: () => ({ muzzle: RIFLE.muzzle, fore: RIFLE.fore }),
});

reg({
  id: 'harpoon',
  label: 'Harpoon',
  about: 'A hand harpoon 1.9 m long: a wooden shaft held a third of the way up, an iron shank in a socket with a head of one long barb, and a line made fast under the head, laid back down the shaft in three turns to a coil at the butt (gone from a torn one). `ThrowSpear`, `SpearThrust`, `Stab`.',
  kind: 'weapon',
  ...filed('prehistoric ancient medieval-machine wasteland'),
  channels: { handle: { label: 'Shaft', color: '#8a6b47', kind: 'plastic' }, blade: { label: 'Shank & barb', color: '#8d9499', kind: 'metal' }, trim: { label: 'Line', color: '#d8cba6', kind: 'straw' }, grip: { label: 'Binding', color: '#4a2f22', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0125 * hand;
    rod(m('handle'), sk, r, -0.6, 0.78, { segs: 8 });
    bound(m('grip'), m('grip'), sk, r + 0.0012, -0.07, 0.07, 2);
    cyl(m('blade'), xf([0, 0.8, 0]), r + 0.003, 0.008, 0.1, sk, 8);
    sweep(m('blade'), [new Vector3(0, 0.84, 0), new Vector3(0, 1.21, 0)], 0.0062, sk, { cols: 6, caps: true });
    // the head: a point, and one long barb swept back on the side of the grip's -Z
    cut(m('blade'), sk, [[0, 1.36], [0.024, 1.235], [0.008, 1.2], [-0.008, 1.2], [-0.062, 1.08], [-0.026, 1.24]], 0.009, { m: EDGE });
    // the line: round the shank under the head, down the shaft in three turns, a coil of it hung at the butt
    const R = r + 0.0045, n = 36;
    sweep(m('trim'), Array.from({ length: n + 1 }, (_, i) => ((f) => new Vector3(R * Math.cos(f * 3 * TAU), 1.17 - 1.67 * f, R * Math.sin(f * 3 * TAU)))(i / n)), 0.0034, sk, { cols: 4 });
    cyl(m('trim'), xf([0, 1.17, 0]), 0.0105, 0.0105, 0.018, sk, 7);
    if (worn < 3) for (const [i, rr] of [0.062, 0.055, 0.066].entries()) sweep(m('trim'), Array.from({ length: 14 }, (_, k) => new Vector3(rr * Math.sin((k / 14) * TAU), -0.5 - rr * 0.9 + rr * Math.cos((k / 14) * TAU), R + 0.004 + i * 0.007)), 0.0034, sk, { cols: 4, closed: true });
  },
});

reg({
  id: 'stungun',
  label: 'Stun gun',
  about: 'A stun gun in the pistol\'s frame: a blocky body over the grip with a rail along its top, a cartridge of two darts at its front where the `pistol` has its muzzle, two bare prongs under it and a charge light at the back (dark on a torn one). `AimPistol`, `FirePistol`.',
  kind: 'weapon',
  ...filed('modern scifi'),
  channels: { main: { label: 'Body', color: '#e0b33a', kind: 'plastic' }, frame: { label: 'Grip & cartridge', color: '#25282c', kind: 'plastic' }, trim: { label: 'Darts & prongs', color: '#c9ced3', kind: 'metal' }, glow: { label: 'Charge light', color: '#7ad1ff', kind: 'glow' } },
  grip: 'handle',
  thick: [0.027, 0.038],
  build({ m, sk, hand, worn }) {
    const [, Y, Z] = PISTOL.muzzle;
    box(m('frame'), xf([0, -0.014, -0.006], [-16 * DEG, 0, 0]), [0.027 * hand, 0.104, 0.04], sk);
    sweep(m('frame'), [new Vector3(0, 0.03, 0.028), new Vector3(0, 0.004, 0.038), new Vector3(0, 0.012, 0.08), new Vector3(0, 0.034, 0.084)], () => [0.006, 0.003], sk, { cols: 4, up: new Vector3(1, 0, 0) });
    // the body, the rail on it, a dark panel each side; the cartridge is a block of its own at the front
    box(m('main'), xf([0, Y - 0.004, 0.045]), [0.034, 0.05, 0.16], sk);
    box(m('frame'), xf([0, Y + 0.024, 0.05]), [0.018, 0.008, 0.14], sk);
    for (const s of [-1, 1]) box(m('frame'), xf([s * 0.0172, Y - 0.006, 0.03]), [0.002, 0.026, 0.06], sk);
    box(m('frame'), xf([0, Y - 0.004, Z - 0.022]), [0.038, 0.044, 0.04], sk);
    for (const s of [-1, 1]) {
      cyl(m('trim'), xf([s * 0.009, Y + 0.004, Z - 0.004], [90 * DEG, 0, 0]), 0.0042, 0.0042, 0.008, sk, 6);
      cyl(m('trim'), xf([s * 0.014, Y - 0.02, Z + 0.002], [90 * DEG, 0, 0]), 0.0022, 0.0022, 0.014, sk, 5);
    }
    ball(m(worn >= 3 ? 'frame' : 'glow'), xf([0, Y + 0.008, -0.036], [0, 0, 0], [0.007, 0.007, 0.004]), sk, { rows: 3, cols: 6 });
  },
  spots: () => ({ muzzle: PISTOL.muzzle }),
});

/** The blowpipe: how far its mouth end is out past the thumb, and how far the other hand holds it down the pipe from the fist. */
export const BLOWPIPE = { mouth: 0.09, fore: 0.3 };

reg({
  id: 'blowpipe',
  label: 'Blowpipe',
  about: 'A hunter\'s blowpipe: a straight tube of cane 1.4 m long, bound with cord in three places, a mouthpiece 9 cm out past the thumb and the pipe running on the other way through the fist, a tuft of down tied near its far end (the end split and shorter on a torn one). `BlowDart`.',
  kind: 'weapon',
  ...filed('prehistoric ancient wasteland | medieval-machine americas southseas'),
  channels: { main: { label: 'Cane', color: '#a8834a', kind: 'plastic' }, trim: { label: 'Mouthpiece & bindings', color: '#3a2a1c', kind: 'cloth' }, tuft: { label: 'Down', color: '#e6dcc0', kind: 'fur' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0115 * hand, far = worn >= 3 ? -1.14 : -1.31;
    rod(m('main'), sk, r, far, BLOWPIPE.mouth - 0.012, { r1: r * 1.08 });
    lathe(m('trim'), [[r * 0.6, BLOWPIPE.mouth], [r * 1.5, BLOWPIPE.mouth - 0.004], [r * 1.25, BLOWPIPE.mouth - 0.028], [r, BLOWPIPE.mouth - 0.03]], xf([0, 0, 0]), sk, { cols: 8 });
    for (const y of [-0.12, -0.62, -1.08]) rod(m('trim'), sk, r * 1.2, y - 0.02, y + 0.02);
    if (worn < 2) ball(m('tuft'), xf([0, -1.11, r + 0.012], [0, 0, 0], [0.012, 0.03, 0.014]), sk, { rows: 4, cols: 6 });
  },
});
