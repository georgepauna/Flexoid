import { Vector3 } from 'three';
import { Skin } from '../core/bones';
import { Sink, sweep } from '../core/builder';
import { DEG } from '../core/math';
import { ball, box, cyl, xf } from '../core/prims';
import { cut, EDGE, reg, rod } from './base';
import { collar, haft } from './field';

// Arms: what blows are struck and shots are fired with. Each is a generic archetype of its kind.

/** A grip bound in leather along +Y from `y0` to `y1`, with `n` turns of wire or cord standing proud. */
export function bound(grip: Sink, wire: Sink, sk: Skin, r: number, y0: number, y1: number, n = 4): void {
  rod(grip, sk, r, y0, y1);
  for (let i = 0; i < n; i++) cyl(wire, xf([0, y0 + ((y1 - y0) * (i + 0.5)) / n, 0]), r + 0.0018, r + 0.0018, 0.005, sk, 8);
}

reg({
  id: 'sword',
  label: 'Sword',
  about: 'A straight one-handed sword with a cross guard: the hilt in the fist, 73 cm of blade out past the thumb, its edges to the grip\'s +Z and -Z. `Attack`, `Slash`, `Stab`.',
  kind: 'weapon',
  ages: ['historic', 'wasteland'],
  channels: { blade: { label: 'Blade', color: '#c3cace', kind: 'metal' }, fuller: { label: 'Fuller', color: '#7d868c', kind: 'metal' }, hilt: { label: 'Guard & pommel', color: '#a8873f', kind: 'metal' }, grip: { label: 'Grip', color: '#4a2f22', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0135 * hand, nick = worn >= 2 ? 0.005 : 0;
    bound(m('grip'), m('hilt'), sk, r, -0.085, 0.068);
    ball(m('hilt'), xf([0, -0.103, 0], [0, 0, 0], [0.019, 0.021, 0.025]), sk, { rows: 5, cols: 8 });
    // the cross: a bar along the edges' way, thicker at the middle and knobbed at its ends
    box(m('hilt'), xf([0, 0.079, 0]), [0.024, 0.02, 0.07], sk);
    for (const s of [-1, 1]) {
      box(m('hilt'), xf([0, 0.079, s * 0.062]), [0.017, 0.015, 0.06], sk);
      ball(m('hilt'), xf([0, 0.079, s * 0.094], [0, 0, 0], [0.012, 0.012, 0.012]), sk, { rows: 4, cols: 6 });
    }
    // the blade, tapering to its point, a notch in one edge when it has seen work; and the fuller down its middle
    cut(m('blade'), sk, [[-0.026, 0.089], [0.026, 0.089], [0.024, 0.4], [0.024 - nick, 0.43], [0.023, 0.46], [0.019, 0.72], [0, 0.815], [-0.019, 0.72]], 0.0075, { m: EDGE });
    cut(m('fuller'), sk, [[-0.0065, 0.089], [0.0065, 0.089], [0.0045, 0.56], [0, 0.6], [-0.0045, 0.56]], 0.0095, { m: EDGE });
  },
});

reg({
  id: 'club',
  label: 'Club',
  about: 'A wooden club, thick at its head and bound with two iron bands: 52 cm out past the thumb. What is to hand when there is no sword. `Attack`.',
  kind: 'weapon',
  channels: { main: { label: 'Wood', color: '#8a6238', kind: 'plastic' }, trim: { label: 'Bands & studs', color: '#4c5157', kind: 'metal' }, grip: { label: 'Binding', color: '#3f2c20', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.014 * hand, R = (y: number) => r + 0.03 * Math.max(0, (y - 0.06) / 0.46) ** 1.4;
    const ys = [-0.1, -0.02, 0.08, 0.2, 0.32, 0.42, 0.5, 0.525];
    // (a little crooked, as a branch is)
    sweep(m('main'), ys.map((y) => new Vector3(0.006 * Math.sin(y * 9), y, 0.01 * Math.sin(y * 6))), (f) => R(ys[0] + f * (ys[ys.length - 1] - ys[0])) * (f > 0.96 ? 0.8 : 1), sk, { cols: 8, caps: true });
    bound(m('grip'), m('grip'), sk, r + 0.0012, -0.085, 0.06, 5);
    ball(m('main'), xf([0, -0.105, 0], [0, 0, 0], [r * 1.35, r, r * 1.35]), sk, { rows: 4, cols: 8 });
    for (const y of [0.33, 0.46]) {
      collar(m('trim'), sk, R(y) + 0.003, y, 0.022);
      if (worn < 3 || y < 0.4) for (let k = 0; k < 4; k++) ball(m('trim'), xf([(R(y) + 0.004) * Math.cos(k * 90 * DEG + y * 9), y, (R(y) + 0.004) * Math.sin(k * 90 * DEG + y * 9) * 1.1], [0, 0, 0], 0.0075), sk, { rows: 3, cols: 5 });
    }
  },
});

reg({
  id: 'maul',
  label: 'Maul',
  about: 'A two-handed war maul: a long haft with an iron-bound block of a head 82 cm out past the thumb, its faces to the grip\'s +Z and -Z. The other hand is further up the haft. `Smash`.',
  kind: 'weapon',
  ages: ['historic', 'wasteland'],
  channels: { handle: { label: 'Haft', color: '#8a6238', kind: 'plastic' }, head: { label: 'Head', color: '#565b61', kind: 'metal' }, trim: { label: 'Bands & faces', color: '#9aa1a6', kind: 'metal' }, grip: { label: 'Binding', color: '#3f2c20', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0165 * hand;
    haft(m('handle'), sk, r, -0.13, 0.9, { swell: 1.2 });
    bound(m('grip'), m('grip'), sk, r * 1.04, -0.09, 0.09, 6);
    bound(m('grip'), m('grip'), sk, r * 1.04, 0.36, 0.5, 5);
    // the head: a block with chamfered ends, a band either side of the eye, a bright face at each end
    box(m('head'), xf([0, 0.82, 0]), [0.11, 0.13, 0.2], sk);
    for (const s of [-1, 1]) {
      box(m('trim'), xf([0, 0.82, s * 0.055]), [0.118, 0.138, 0.022], sk);
      box(m('trim'), xf([0, 0.82, s * 0.11], [0, 0, worn >= 2 && s > 0 ? 4 * DEG : 0]), [0.095, 0.115, 0.03], sk);
    }
    collar(m('trim'), sk, r + 0.004, 0.745, 0.02);
    ball(m('trim'), xf([0, 0.895, 0], [0, 0, 0], [0.02, 0.014, 0.022]), sk, { rows: 4, cols: 8 });
  },
});

/** The pistol: where its muzzle is from the fist, for a flash or a shot that leaves it. */
export const PISTOL = { muzzle: [0, 0.062, 0.162] as [number, number, number] };

reg({
  id: 'pistol',
  label: 'Pistol',
  about: 'A self-loading pistol: the grip in the fist, the slide over it with its muzzle 16 cm ahead of the knuckles (+Z), sights on top. The other hand closes over the fist. `AimPistol`, `FirePistol`.',
  kind: 'weapon',
  ages: ['modern', 'wasteland', 'scifi'],
  channels: { main: { label: 'Slide', color: '#2f3237', kind: 'metal' }, frame: { label: 'Frame', color: '#3d4148', kind: 'metal' }, grip: { label: 'Grip plates', color: '#5a3d28', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const k = hand;
    // the grip, raked back a little, with a plate either side; the frame along under the slide, a guard round the trigger
    box(m('frame'), xf([0, -0.012, -0.004], [-12 * DEG, 0, 0]), [0.024 * k, 0.108, 0.036], sk);
    for (const s of [-1, 1]) box(m('grip'), xf([s * 0.0125 * k, -0.016, -0.005], [-12 * DEG, 0, 0]), [0.004, 0.08, 0.029], sk);
    box(m('frame'), xf([0, 0.04, 0.062]), [0.024, 0.018, 0.165], sk);
    sweep(m('frame'), [new Vector3(0, 0.03, 0.03), new Vector3(0, 0.006, 0.038), new Vector3(0, 0, 0.06), new Vector3(0, 0.012, 0.08), new Vector3(0, 0.032, 0.084)], () => [0.006, 0.0028], sk, { cols: 4, up: new Vector3(1, 0, 0) });
    box(m('main'), xf([0, 0.02, 0.05], [-20 * DEG, 0, 0]), [0.006, 0.02, 0.006], sk);
    // the slide, with its grooves at the back, an ejection port and the sights
    box(m('main'), xf([0, 0.064, 0.058]), [0.027, 0.03, 0.2], sk);
    for (let i = 0; i < 4; i++) box(m('frame'), xf([0, 0.064, -0.03 + i * 0.009]), [0.029, 0.022, 0.0035], sk);
    box(m('frame'), xf([-0.0125, 0.07, 0.07]), [0.004, 0.012, 0.036], sk);
    box(m('frame'), xf([0, 0.082, -0.03]), [0.016, 0.007, 0.01], sk);
    box(m('frame'), xf([0, 0.082, 0.146]), [0.005, 0.007, 0.008], sk);
    cyl(m('frame'), xf([0, 0.066, 0.158], [90 * DEG, 0, 0]), 0.0078, 0.0078, 0.012, sk, 8);
    // the hammer, and the foot of the magazine under the grip
    box(m('main'), xf([0, 0.062, -0.046], [25 * DEG, 0, 0]), [0.008, 0.016, 0.009], sk);
    box(m('main'), xf([0, -0.07, -0.016], [-12 * DEG, 0, 0]), [0.026 * k, 0.008, 0.04], sk);
  },
  spots: () => ({ muzzle: PISTOL.muzzle }),
});

/** The rifle: its muzzle from the fist, and where the other hand has its fore-end. */
export const RIFLE = { muzzle: [0, 0.07, 0.74] as [number, number, number], fore: [0, 0.045, 0.36] as [number, number, number] };

reg({
  id: 'rifle',
  label: 'Rifle',
  about: 'A self-loading rifle with a box magazine and a wooden stock: the pistol grip in the fist, the stock back to the shoulder (-Z), the muzzle 74 cm ahead of the knuckles; the other hand under the fore-end. `AimRifle`, `FireRifle`, `Reload`.',
  kind: 'weapon',
  ages: ['modern', 'wasteland'],
  channels: { main: { label: 'Action & barrel', color: '#2f3237', kind: 'metal' }, wood: { label: 'Stock & fore-end', color: '#7a5230', kind: 'plastic' }, trim: { label: 'Magazine & sights', color: '#4a4f56', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    // the grip in the fist, raked; the receiver over it, the barrel out of it with a gas tube above and a sight at the muzzle
    box(m('wood'), xf([0, -0.014, -0.004], [-16 * DEG, 0, 0]), [0.027 * hand, 0.1, 0.038], sk);
    box(m('main'), xf([0, 0.062, 0.1]), [0.038, 0.058, 0.36], sk);
    box(m('trim'), xf([0, 0.096, 0.02]), [0.03, 0.012, 0.15], sk);
    cyl(m('main'), xf([0, 0.07, 0.51], [90 * DEG, 0, 0]), 0.0095, 0.0105, 0.46, sk, 8);
    cyl(m('main'), xf([0, 0.093, 0.41], [90 * DEG, 0, 0]), 0.006, 0.006, 0.24, sk, 6);
    cyl(m('trim'), xf([0, 0.07, 0.725], [90 * DEG, 0, 0]), 0.0135, 0.0135, 0.045, sk, 8);
    box(m('trim'), xf([0, 0.096, 0.665]), [0.008, 0.034, 0.012], sk);
    box(m('trim'), xf([0, 0.103, -0.035]), [0.02, 0.016, 0.014], sk);
    // the fore-end the other hand has, with its vents
    box(m('wood'), xf([0, 0.058, 0.39]), [0.044, 0.05, 0.2], sk);
    for (let i = 0; i < 3; i++) box(m('main'), xf([0, 0.07, 0.335 + i * 0.05]), [0.047, 0.01, 0.028], sk);
    // the magazine, curved forward, ahead of the trigger guard
    sweep(m('trim'), [new Vector3(0, 0.035, 0.2), new Vector3(0, -0.03, 0.208), new Vector3(0, -0.09, 0.232), new Vector3(0, -0.125, 0.255)], () => [0.012, 0.03], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
    sweep(m('trim'), [new Vector3(0, 0.034, 0.04), new Vector3(0, 0.004, 0.05), new Vector3(0, 0, 0.08), new Vector3(0, 0.014, 0.108), new Vector3(0, 0.034, 0.112)], () => [0.007, 0.003], sk, { cols: 4, up: new Vector3(1, 0, 0) });
    // the stock, down a little from the line of the barrel to the shoulder, with a butt plate; a worn one is taped
    cut(m('wood'), sk, [[-0.08, 0.035], [-0.08, 0.088], [-0.2, 0.082], [-0.335, 0.074], [-0.335, -0.035], [-0.3, -0.04], [-0.17, 0.012]], 0.034, { m: EDGE });
    box(m('main'), xf([0, 0.02, -0.34]), [0.038, 0.118, 0.012], sk);
    if (worn >= 2) box(m('trim'), xf([0, 0.045, -0.2]), [0.037, 0.082, 0.04], sk);
  },
  spots: () => ({ muzzle: RIFLE.muzzle, fore: RIFLE.fore }),
});
