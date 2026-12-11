import { DEG } from '../core/math';
import { cyl, xf } from '../core/prims';
import { reg } from './base';

// What is written, counted, paid and sent with.

reg({
  id: 'coin',
  label: 'Coin',
  about: 'One coin, between thumb and forefinger, its faces to the two fingers. `Give`, `Take`, and out of a pocket or a purse.',
  kind: 'token',
  channels: { main: { label: 'Coin', color: '#c9a03c', kind: 'metal' }, trim: { label: 'Stamp', color: '#8f6f24', kind: 'metal' } },
  grip: 'item',
  pinch: true,
  build({ m, sk, worn }) {
    const flat = xf([0, 0, 0], [0, 0, 90 * DEG]);
    cyl(m('main'), flat, 0.0125, 0.0125, 0.0026, sk, worn >= 3 ? 9 : 14);
    // a raised rim and a stamped boss on each face
    cyl(m('trim'), flat, 0.0075, 0.0075, 0.0036, sk, 8);
  },
});
