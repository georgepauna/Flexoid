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
