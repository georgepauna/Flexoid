import { Matrix4, Vector3 } from 'three';
import { DEG, TAU } from '../core/math';
import { ball, lathe, xf } from '../core/prims';
import { reg } from './base';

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
});

reg({
  id: 'football',
  label: 'Football',
  about: 'A ball for kicking, 22 cm across, white with dark patches, lying on the open hand as the `ball` does but too big to close the fingers on. `Throw`, `Give`.',
  kind: 'toy',
  ages: ['modern', 'scifi', 'wasteland'],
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
