import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { DEG } from '../core/math';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { cut, EDGE, reg, rod } from './base';
import { collar } from './field';
import { bound } from './arms';
import { hung } from './house';
import { filed } from '../parts/worlds';

// What the ancient world has in its hands: the arms of a legion and an arena, a jar in a rope sling, a lyre.

reg({
  id: 'gladius',
  label: 'Short sword',
  about: 'A short broad stabbing sword: 50 cm of blade out past the thumb with a long point, a wooden guard and a ball pommel, its edges to the grip\'s +Z and -Z. `Stab` (preferred), `Slash`, `Attack`.',
  kind: 'weapon',
  ...filed('ancient mediterranean'),
  channels: { blade: { label: 'Blade', color: '#c3cace', kind: 'metal' }, hilt: { label: 'Guard & pommel', color: '#7a5230', kind: 'plastic' }, grip: { label: 'Grip', color: '#e0d6bd', kind: 'plastic' }, trim: { label: 'Fittings', color: '#b8923f', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0135 * hand;
    // a bone grip cut in four ridges for the fingers, between a ball pommel and a guard like half a ball
    bound(m('grip'), m('grip'), sk, r, -0.075, 0.058, 4);
    ball(m('hilt'), xf([0, -0.096, 0], [0, 0, 0], [0.024, 0.022, 0.024]), sk, { rows: 5, cols: 8 });
    ball(m('trim'), xf([0, -0.119, 0], [0, 0, 0], [0.006, 0.005, 0.006]), sk, { rows: 3, cols: 6 });
    ball(m('hilt'), xf([0, 0.07, 0], [0, 0, 0], [0.022, 0.017, 0.042]), sk, { rows: 4, cols: 8 });
    box(m('trim'), xf([0, 0.084, 0]), [0.016, 0.004, 0.074], sk);
    const tip = worn >= 3 ? 0.55 : 0.59;
    cut(m('blade'), sk, [[-0.031, 0.086], [0.031, 0.086], [0.028, 0.24], [0.03, 0.4], [0.022, 0.47], [worn >= 3 ? 0.008 : 0, tip], [-0.022, 0.47], [-0.03, 0.4], [-0.028, 0.24]], 0.0078, { m: EDGE });
    rod(m('blade'), sk, 0.0046, 0.088, 0.5, { r1: 0.0012, segs: 6 });
  },
});

reg({
  id: 'javelin',
  label: 'Heavy javelin',
  about: 'A heavy javelin 2 m long: a wooden shaft held a third of the way up, a thick block where the wood ends and a long thin iron shank with a small barbed head, 1.4 m out past the thumb. `ThrowSpear`, `SpearThrust`, `Stab`.',
  kind: 'weapon',
  ...filed('ancient'),
  channels: { handle: { label: 'Shaft', color: '#8a6b47', kind: 'plastic' }, blade: { label: 'Shank & head', color: '#8d9499', kind: 'metal' }, trim: { label: 'Shoe & rivets', color: '#6f767c', kind: 'metal' }, grip: { label: 'Binding', color: '#4a2f22', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0125 * hand;
    rod(m('handle'), sk, r, -0.6, 0.6, { segs: 8 });
    bound(m('grip'), m('grip'), sk, r + 0.0012, -0.07, 0.5, 2);
    cyl(m('trim'), xf([0, -0.63, 0]), 0.004, r + 0.002, 0.07, sk, 8);
    // the block the shank is riveted into, wider than the shaft and flat-sided
    box(m('handle'), xf([0, 0.68, 0]), [0.034, 0.17, 0.034], sk);
    for (const y of [0.63, 0.72]) ball(m('trim'), xf([0, y, 0.018], [0, 0, 0], [0.006, 0.006, 0.004]), sk, { rows: 3, cols: 5 });
    // a soft iron shank: it has taken a bend on one that has been thrown and pulled out again
    const bend = worn >= 2 ? 0.03 : 0;
    const pts = [0.74, 0.95, 1.15, 1.33].map((y, i) => new Vector3(0, y, bend * (i / 3) * (i / 3)));
    sweep(m('blade'), pts, (f) => 0.0062 - 0.002 * f, sk, { cols: 6, caps: true });
    collar(m('blade'), sk, 0.012, 0.765, 0.02);
    cut(m('blade'), sk, [[0, 1.42], [0.014, 1.345], [0.008, 1.34], [0.004, 1.325], [-0.004, 1.325], [-0.008, 1.34], [-0.014, 1.345]], 0.008, { m: xf([0, 0, bend]).multiply(EDGE) });
  },
});

reg({
  id: 'trident',
  label: 'Trident',
  about: 'A three-pronged fishing spear 1.9 m long on an ash shaft, held a third of the way up, its barbed tines in one plane 1.3 m out past the thumb: a fisherman, a net fighter of the arena, a god of the sea. `SpearThrust` (preferred), `Stab`.',
  kind: 'weapon',
  ...filed('ancient medieval-steam'),
  channels: { handle: { label: 'Shaft', color: '#8a6b47', kind: 'plastic' }, blade: { label: 'Tines', color: '#a9b0b5', kind: 'metal' }, trim: { label: 'Socket & shoe', color: '#6f767c', kind: 'metal' }, grip: { label: 'Binding', color: '#4a2f22', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0125 * hand;
    rod(m('handle'), sk, r, -0.6, 1.0, { r1: r * 0.92, segs: 8 });
    bound(m('grip'), m('trim'), sk, r + 0.0012, -0.08, 0.56, 2);
    cyl(m('trim'), xf([0, -0.63, 0]), 0.004, r + 0.002, 0.07, sk, 8);
    cyl(m('trim'), xf([0, 1.02, 0]), r + 0.004, r + 0.001, 0.1, sk, 8);
    // the cross bar and three tines, each with a barb; the side ones bow out and come back in. One is bent on a battered one
    box(m('blade'), xf([0, 1.075, 0]), [0.014, 0.016, 0.15], sk);
    for (const s of [-1, 0, 1]) {
      const top = s ? 1.27 : 1.31, lean = worn >= 3 && s > 0 ? 0.03 : 0;
      const pts = [new Vector3(0, 1.075, s * 0.068), new Vector3(0, 1.17, s * 0.078 + lean * 0.5), new Vector3(0, top, s * 0.066 + lean)];
      sweep(m('blade'), pts, (f) => 0.0062 - 0.0028 * f, sk, { cols: 6, caps: true });
      cut(m('blade'), sk, [[0, top + 0.05], [0.014, top - 0.015], [0.005, top - 0.008], [-0.005, top - 0.008], [-0.014, top - 0.015]], 0.006, { m: xf([0, 0, s * 0.066 + lean]).multiply(EDGE) });
    }
  },
});

reg({
  id: 'scutum',
  label: 'Tall shield',
  about: 'A tall curved shield of glued planks faced with painted hide, 1.05 m high and 60 cm across, bound in bronze at top and bottom with an iron boss: held by the bar behind the boss, the board before the back of the hand (+Z). `ShieldGuard`, `ShieldBlock`.',
  kind: 'weapon',
  ...filed('ancient'),
  channels: { main: { label: 'Face', color: '#9c2f2a', kind: 'leather' }, paint: { label: 'Painted bands', color: '#d9b04a', kind: 'plastic' }, trim: { label: 'Binding', color: '#b8923f', kind: 'metal' }, metal: { label: 'Boss & bar', color: '#8d9499', kind: 'metal' }, handle: { label: 'Grip', color: '#4a2f22', kind: 'leather' } },
  grip: 'handle',
  thick: 0.027,
  build({ m, sk, hand, worn }) {
    const R = 0.46, HALF = 0.525, T = 0.012, A = 40 * DEG, Z = 0.085 * hand;
    // a slice of a cylinder that stands along the fist (+Y), its middle before the knuckles
    const at = xf([0, 0, Z + T - R]);
    const span: [number, number] = [90 * DEG - A, 90 * DEG + A];
    lathe(m('main'), [[R - T, -HALF], [R, -HALF], [R, HALF], [R - T, HALF]], at, sk, { cols: 14, arc: span });
    for (const s of [-1, 1]) {
      lathe(m('trim'), [[R - T - 0.003, s * HALF - 0.022], [R + 0.004, s * HALF - 0.022], [R + 0.004, s * HALF + 0.004], [R - T - 0.003, s * HALF + 0.004]], at, sk, { cols: 14, arc: span });
      // painted bands above and below the boss; the lower one is scraped away on a battered shield
      if (worn < 3 || s > 0) lathe(m('paint'), [[R + 0.0012, s * 0.3 - 0.035], [R + 0.0012, s * 0.3 + 0.035]], at, sk, { cols: 12, arc: [span[0] + 0.06, span[1] - 0.06] });
      const edge = new Vector3(R * Math.cos(90 * DEG + s * A), 0, R * Math.sin(90 * DEG + s * A)).applyMatrix4(at);
      box(m('trim'), xf([edge.x, 0, edge.z - T / 2], [0, -s * A, 0]), [0.012, 2 * HALF, T + 0.008], sk);
    }
    lathe(m('paint'), [[R + 0.0012, -0.2], [R + 0.0012, 0.2]], at, sk, { cols: 3, arc: [90 * DEG - 0.05, 90 * DEG + 0.05] });
    // the boss: a plate that follows the curve and a dome over the fist
    lathe(m('metal'), [[R + 0.003, -0.11], [R + 0.003, 0.11]], at, sk, { cols: 5, arc: [90 * DEG - 0.26, 90 * DEG + 0.26] });
    ball(m('metal'), xf([0, 0, Z + T], [0, 0, 0], [0.075, 0.075, 0.06]), sk, { rows: 5, cols: 10 });
    bound(m('handle'), m('metal'), sk, 0.0135 * hand, -0.06, 0.06, 2);
    for (const s of [-1, 1]) sweep(m('metal'), [new Vector3(0, s * 0.06, 0), new Vector3(0, s * 0.1, Z - 0.004), new Vector3(0, s * 0.2, Z - 0.002)], 0.008, sk, { cols: 5, caps: true });
  },
});

reg({
  id: 'amphora',
  label: 'Slung amphora',
  about: 'A two-handled clay jar with a narrow neck and a pointed foot, carried in a rope sling through its handles: it hangs to +Z, 66 cm from the fist to its foot, 27 cm across the belly. `CarryHung`.',
  kind: 'vessel',
  ...filed('ancient medieval'),
  channels: { main: { label: 'Clay', color: '#b5653a', kind: 'plastic' }, paint: { label: 'Painted band', color: '#3a2a22', kind: 'plastic' }, trim: { label: 'Rope', color: '#b59a6a', kind: 'straw' }, handle: { label: 'Stopper', color: '#6e5a3c', kind: 'plastic' } },
  grip: 'handle',
  thick: [0.022, 0.028],
  hangs: true,
  build({ m, sk, hand, worn }) {
    const H = 0.5, DROP = H + 0.16, at = hung(DROP);
    lathe(m('main'), [[0, 0], [0.03, 0], [0.034, 0.02], [0.07, 0.1], [0.118, 0.2], [0.135, 0.28], [0.12, 0.35], [0.07, 0.395], [0.042, 0.42], [0.04, 0.47], [0.056, 0.485], [0.056, 0.5], [0.034, 0.5], [0, 0.49]], at, sk, { cols: 16 });
    lathe(m('paint'), [[0.1265, 0.225], [0.1362, 0.275], [0.1335, 0.3]], at, sk, { cols: 16 });
    if (worn < 3) ball(m('handle'), at.clone().multiply(xf([0, 0.5, 0], [0, 0, 0], [0.032, 0.014, 0.032])), sk, { rows: 3, cols: 8 });
    // a handle from the shoulder to the neck on either side, and the sling: through both and up to the fist
    for (const s of [-1, 1]) {
      const pts = [[0.36, 0.105], [0.42, 0.125], [0.47, 0.1], [0.47, 0.045]].map(([y, z]) => new Vector3(0, y, s * z).applyMatrix4(at));
      sweep(m('main'), pts, 0.011, sk, { cols: 6, caps: true });
      const eye = new Vector3(0, 0.455, s * 0.118).applyMatrix4(at);
      sweep(m('trim'), [new Vector3(0, s * 0.012, 0.004), new Vector3(0, s * 0.07, DROP - H - 0.03), eye], 0.0042, sk, { cols: 5, caps: true });
      ball(m('trim'), xf([eye.x, eye.y, eye.z], [0, 0, 0], [0.008, 0.008, 0.008]), sk, { rows: 3, cols: 6 });
    }
    cyl(m('trim'), xf(), 0.011 * hand, 0.011 * hand, 0.09, sk, 8);
  },
  spots: () => ({ foot: [0, 0, 0.66], up: [0, 0, -1] }),
});

reg({
  id: 'lyre',
  label: 'Lyre',
  about: 'A lyre of seven strings: a round sound box with two curved arms and a cross bar, 64 cm high, held by the nearer arm with the left hand, its other arm towards the palm (-Z), the strings and the skin of the box to -X, where the right hand plucks them. `Strum`.',
  kind: 'tool',
  ...filed('ancient medieval'),
  channels: { main: { label: 'Sound box', color: '#8a5a30', kind: 'plastic' }, handle: { label: 'Arms & bar', color: '#c9a86a', kind: 'plastic' }, trim: { label: 'Strings & pegs', color: '#e6e1d2', kind: 'metal' }, paint: { label: 'Skin face', color: '#d9c9a0', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const W = 0.24, D = 0.1, r = 0.0115 * hand; // the far arm is W towards the palm; the fist is D up the near arm from where the lyre is in balance
    // the box: a bowl with a stretched skin over it, under the fist
    const box0 = xf([0, -0.2 - D, -W / 2], [0, 0, 90 * DEG]); // the skin and the strings to -X, away from the player
    lathe(m('main'), [[0, -0.055], [0.08, -0.046], [0.132, -0.016], [0.145, 0.012], [0, 0.012]], box0, sk, { cols: 14 });
    lathe(m('paint'), [[0, 0.016], [0.128, 0.016], [0.145, 0.012]], box0, sk, { cols: 14 });
    // two arms that bow out and come in again to the bar
    for (const z of [0, -W]) {
      const out = z ? -1 : 1;
      const pts = [-0.14, -0.05, 0.06, 0.18, 0.3].map((y, i) => new Vector3(0, y - D, z + out * 0.02 * Math.sin((i / 4) * Math.PI)));
      sweep(m('handle'), pts, (f) => (r + 0.002) * (1 - 0.25 * f), sk, { cols: 7, caps: true });
    }
    cyl(m('handle'), xf([0, 0.28 - D, -W / 2], [90 * DEG, 0, 0]), 0.0095, 0.0095, W + 0.08, sk, 8);
    // seven strings from the bar to a bridge on the skin; one has gone on a worn one
    box(m('handle'), xf([-0.022, -0.21 - D, -W / 2]), [0.008, 0.012, 0.12], sk);
    for (let i = 0; i < 7; i++) {
      if (worn >= 2 && i === 4) continue;
      const z = -W / 2 + (i - 3) * 0.024;
      sweep(m('trim'), [new Vector3(-0.008, 0.28 - D, z), new Vector3(-0.028, -0.21 - D, -W / 2 + (i - 3) * 0.016)], 0.0013, sk, { cols: 3 });
      ball(m('trim'), xf([0, 0.292 - D, z], [0, 0, 0], [0.0045, 0.007, 0.0045]), sk, { rows: 3, cols: 5 });
    }
  },
});
