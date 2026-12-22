import { Matrix4, Vector3 } from 'three';
import { DEG, TAU } from '../core/math';
import { sweep } from '../core/builder';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { reg, rod } from './base';
import { filed } from '../parts/worlds';

// Music, games and sport.

reg({
  id: 'ball',
  label: 'Ball',
  about: 'A stitched leather ball of 9 cm, held round in the fingers. `Throw`, `Catch`, `Give`.',
  kind: 'toy',
  channels: { main: { label: 'Leather', color: '#b5673a', kind: 'leather' }, trim: { label: 'Seams', color: '#e8dcc0', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const R = 0.045, at = [0.02, 0, 0.032] as [number, number, number];
    ball(m('main'), xf(at, [0, 0, 0], R), sk, { rows: 8, cols: 12 });
    // two seams round it, square to each other; one has come away on a ball that is done for
    for (const [i, turn] of ([[0, 0, 0], [90 * DEG, 0, 0], [0, 0, 90 * DEG]] as [number, number, number][]).entries())
      lathe(m('trim'), [[R + 0.0006, -0.0035], [R + 0.0022, 0], [R + 0.0006, 0.0035]], xf(at, turn), sk, { cols: 14, ...(worn >= 3 && i === 2 ? { arc: [0, 0.7 * TAU] as [number, number] } : {}) });
  },
  spots: () => ({ middle: [0.02, 0, 0.032], side: [0.065, 0, 0.032] }),
});

reg({
  id: 'football',
  label: 'Football',
  about: 'A ball for kicking, 22 cm across, white with dark patches, lying on the open hand as the `ball` does but too big to close the fingers on. `Throw`, `Give`.',
  kind: 'toy',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Ball', color: '#f1efe8', kind: 'leather' }, trim: { label: 'Patches', color: '#23262e', kind: 'leather' } },
  grip: 'item',
  wide: true,
  build({ m, sk, worn }) {
    // (its skin is on the palm: its middle is its own radius out from there; a flat on a ball that has lost its air)
    const R = 0.11, at = xf([0.02, 0, R - 0.012]);
    ball(m('main'), at.clone().multiply(xf([0, 0, 0], [0, 0, 0], R)), sk, { rows: 10, cols: 14, warp: worn >= 3 ? (q) => void (q.z < -0.7 && (q.z = -0.7)) : undefined });
    // twelve patches, at the corners of an icosahedron
    const g = 1.618, dirs: [number, number, number][] = [];
    for (const a of [-1, 1]) for (const b of [-g, g]) dirs.push([0, a, b], [a, b, 0], [b, 0, a]);
    for (const [x, y, z] of dirs) {
      const n = new Vector3(x, y, z).normalize();
      if (worn >= 3 && n.z < -0.6) continue;
      const turn = new Matrix4().lookAt(new Vector3(), n, new Vector3(0.3, 1, 0.2));
      ball(m('trim'), at.clone().multiply(new Matrix4().makeTranslation(n.x * R * 0.985, n.y * R * 0.985, n.z * R * 0.985)).multiply(turn).multiply(xf([0, 0, 0], [0, 0, 0], [0.034, 0.034, 0.006])), sk, { rows: 3, cols: 5 });
    }
  },
});

reg({
  id: 'flowers',
  label: 'Bunch of flowers',
  about: 'A bunch of flowers tied with a ribbon, its stems across the open hand and the heads out past the fingers as the top of the `apple` is. `Give`, `Take`.',
  kind: 'token',
  channels: { main: { label: 'Flowers', color: '#d9534a', kind: 'felt' }, paint: { label: 'Second flowers', color: '#f1d04a', kind: 'felt' }, leaf: { label: 'Stems & leaves', color: '#5f8a3f', kind: 'felt' }, trim: { label: 'Ribbon', color: '#e9e6df', kind: 'cloth' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const at = xf([-0.02, 0, 0.028], [0, 0, -90 * DEG]), put = (p: [number, number, number], r: [number, number, number] = [0, 0, 0], s: [number, number, number] | number = 1) => at.clone().multiply(xf(p, r, s));
    // seven stems from one tie, fanning to their heads; fewer, and hanging, when the bunch is old
    const n = worn >= 3 ? 4 : 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, out = i === 0 ? 0 : 0.045, x = out * Math.cos(a), z = out * Math.sin(a) * 0.7, top = 0.17 - (i % 3) * 0.012, droop = worn >= 2 ? 0.03 : 0;
      sweep(m('leaf'), [new Vector3(x * 0.15, -0.09, z * 0.15), new Vector3(x * 0.3, 0.02, z * 0.3), new Vector3(x, top - droop, z)].map((p) => p.applyMatrix4(at)), 0.0028, sk, { cols: 4 });
      const head = put([x, top - droop, z], [z * 6, 0, -x * 6]);
      ball(m(i % 2 ? 'paint' : 'main'), head.clone().multiply(xf([0, 0.006, 0], [0, 0, 0], [0.022, 0.011, 0.022])), sk, { rows: 4, cols: 8 });
      ball(m(i % 2 ? 'main' : 'paint'), head.clone().multiply(xf([0, 0.014, 0], [0, 0, 0], [0.009, 0.007, 0.009])), sk, { rows: 3, cols: 6 });
    }
    for (const s of [-1, 1]) ball(m('leaf'), put([s * 0.026, 0.07, 0.004], [0, 0, -s * 0.5], [0.012, 0.04, 0.004]), sk, { rows: 4, cols: 6 });
    cyl(m('trim'), put([0, 0.0, 0]), 0.0115, 0.0095, 0.02, sk, 8);
    for (const s of [-1, 1]) ball(m('trim'), put([s * 0.016, 0.0, 0.011], [0, 0, s * 0.5], [0.013, 0.007, 0.003]), sk, { rows: 3, cols: 6 });
  },
});

reg({
  id: 'giftbox',
  label: 'Gift box',
  about: 'A present: a box 14 cm square and 9 high in coloured paper, a ribbon crossed over it and tied in a bow on the lid, standing on the open hand. `Give`, `Take`.',
  kind: 'token',
  ...filed('steam-modern scifi'),
  channels: { main: { label: 'Paper', color: '#3f7fa8', kind: 'plastic' }, trim: { label: 'Ribbon', color: '#e3c65a', kind: 'cloth' } },
  grip: 'item',
  wide: true,
  build({ m, sk, worn }) {
    // (it stands on the palm: the palm's normal is the grip's +Z, the box's top is toward it)
    const S = 0.14, H = 0.09, at = xf([0.01, 0, H / 2 + 0.004]);
    box(m('main'), at, [S, S, H], sk);
    box(m('main'), at.clone().multiply(xf([0, 0, H / 2 - 0.012])), [S + 0.006, S + 0.006, 0.026], sk);
    box(m('trim'), at, [0.02, S + 0.008, H + 0.003], sk);
    box(m('trim'), at, [S + 0.008, 0.02, H + 0.003], sk);
    // the bow: two loops and two tails (pulled undone once it has been handled a lot)
    if (worn < 2) for (const s of [-1, 1]) ball(m('trim'), at.clone().multiply(xf([s * 0.024, 0, H / 2 + 0.012], [0, s * 0.5, 0], [0.024, 0.011, 0.012])), sk, { rows: 4, cols: 8 });
    for (const s of [-1, 1]) box(m('trim'), at.clone().multiply(xf([s * 0.03, s * 0.03, H / 2 + 0.003], [0, 0, 45 * DEG])), [0.05, 0.014, 0.003], sk);
    ball(m('trim'), at.clone().multiply(xf([0, 0, H / 2 + 0.01], [0, 0, 0], [0.01, 0.01, 0.009])), sk, { rows: 3, cols: 6 });
  },
});

reg({
  id: 'dumbbell',
  label: 'Dumbbell',
  about: 'A dumbbell: a short knurled bar in the fist with a six-sided weight at each end, 27 cm over all, along the thumb (+Y). One in each hand: `Curl`.',
  kind: 'tool',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Weights', color: '#2b2d31', kind: 'rubber' }, metal: { label: 'Bar', color: '#b4b9be', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    cyl(m('metal'), xf([0, 0, 0]), 0.0135, 0.0135, 0.15, sk, 8);
    for (const s of [-1, 1]) {
      cyl(m('metal'), xf([0, s * 0.071, 0]), 0.019, 0.019, 0.008, sk, 8);
      // (a chipped corner on an old one: the head a little out of true)
      cyl(m('main'), xf([0, s * 0.105, 0], [0, s > 0 && worn >= 2 ? 0.2 : 0, 0]), 0.046, 0.046, 0.06, sk, 6);
      cyl(m('main'), xf([0, s * 0.138, 0]), 0.036, 0.036, 0.006, sk, 6);
    }
  },
});

reg({
  id: 'basketball',
  label: 'Basketball',
  about: 'A ball for the hoop, 24 cm across, pebbled orange with black seams, lying on the open hand as the `football` does (gone soft and flat on one side at `torn`). `Throw`, `Give`.',
  kind: 'toy',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Ball', color: '#c8642a', kind: 'rubber' }, trim: { label: 'Seams', color: '#1d1a18', kind: 'rubber' } },
  grip: 'item',
  wide: true,
  build({ m, sk, worn }) {
    const R = 0.12, at = xf([0.02, 0, R - 0.012]), flat = worn >= 3;
    ball(m('main'), at.clone().multiply(xf([0, 0, 0], [0, 0, 0], R)), sk, { rows: 10, cols: 14, warp: flat ? (q) => void (q.z < -0.7 && (q.z = -0.7)) : undefined });
    // the seams: two rings square to each other, and one bowed in towards the middle on each side
    const ring = (f: (a: number) => [number, number, number]) => {
      const pts: Vector3[] = [];
      for (let i = 0; i < 20; i++) {
        const [x, y, z] = f((i / 20) * Math.PI * 2);
        pts.push(new Vector3(x * R * 1.004, y * R * 1.004, Math.max(z, flat ? -0.7 : -1) * R * 1.004).applyMatrix4(at));
      }
      sweep(m('trim'), pts, 0.0028, sk, { cols: 4, closed: true });
    };
    ring((a) => [Math.cos(a), Math.sin(a), 0]);
    ring((a) => [0, Math.cos(a), Math.sin(a)]);
    for (const s of [-1, 1]) ring((a) => [s * 0.56, 0.83 * Math.cos(a), 0.83 * Math.sin(a)]);
  },
  spots: () => ({ middle: [0.02, 0, 0.108], side: [0.14, 0, 0.108] }),
});

reg({
  id: 'skipole',
  label: 'Ski pole',
  about: 'A ski pole of 1.2 m by its grip, the point down at -Y: a strap over the fist, a round basket a hand above the point. One in each hand. `Ski`.',
  kind: 'tool',
  ...filed('modern scifi'),
  channels: { main: { label: 'Shaft', color: '#c9ced3', kind: 'metal' }, grip: { label: 'Grip & basket', color: '#1b1d22', kind: 'rubber' }, strap: { label: 'Strap', color: '#c2352e' } },
  grip: 'handle',
  thick: 0.03,
  build({ m, sk, hand }) {
    rod(m('grip'), sk, 0.0145 * hand, -0.07, 0.055, { r1: 0.0165 * hand });
    ball(m('grip'), xf([0, 0.058, 0], [0, 0, 0], [0.019 * hand, 0.012, 0.019 * hand]), sk, { rows: 5, cols: 8 });
    rod(m('main'), sk, 0.0052, -1.1, -0.06, { r1: 0.0078 });
    rod(m('main'), sk, 0.0024, -1.14, -1.09, { r1: 0.005, segs: 6 });
    lathe(m('grip'), [[0.006, -0.012], [0.012, -0.012], [0.046, -0.004], [0.049, 0.002], [0.044, 0.004], [0.012, 0.006], [0.006, 0.006]], xf([0, -1.03, 0]), sk, { cols: 12 });
    sweep(m('strap'), [new Vector3(0, 0.05, -0.012), new Vector3(0, 0.03, -0.05 * hand), new Vector3(0, -0.03, -0.058 * hand), new Vector3(0, -0.07, -0.04 * hand)], () => [0.008, 0.0018], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
  },
});
