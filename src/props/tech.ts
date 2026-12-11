import { Matrix4, Vector3 } from 'three';
import { box, cyl, xf } from '../core/prims';
import { reg } from './base';

// Machines for the hand, of now and of later.

reg({
  id: 'phone',
  label: 'Phone',
  about: 'A slab of a phone, 14.5 cm long: it lies along the fingers of the hand, flat to the palm, its screen away from it. At the ear in `Phone`; out of a pocket with `PocketTake`.',
  kind: 'device',
  ages: ['modern', 'scifi', 'wasteland'],
  channels: { main: { label: 'Case', color: '#2b2e33', kind: 'plastic' }, screen: { label: 'Screen', color: '#5d7f96', kind: 'glass' }, trim: { label: 'Buttons & lens', color: '#8d9399', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, worn }) {
    // (as a sheet lies: thin along the grip's X, its length along the fingers)
    const lie = new Matrix4().makeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0)).setPosition(0.004, 0, 0.022);
    box(m('main'), lie, [0.07, 0.145, 0.009], sk);
    box(m('screen'), lie.clone().multiply(xf([0, 0.002, 0.0042])), [0.062, 0.128, 0.0012], sk);
    // a crack across a screen that was dropped
    if (worn >= 2) box(m('trim'), lie.clone().multiply(xf([0.004, 0.02, 0.0046], [0, 0, 0.9])), [0.05, 0.0012, 0.0012], sk);
    box(m('trim'), lie.clone().multiply(xf([0.0355, 0.03, 0])), [0.002, 0.022, 0.004], sk);
    cyl(m('trim'), lie.clone().multiply(xf([-0.02, 0.055, -0.0048], [Math.PI / 2, 0, 0])), 0.0065, 0.0065, 0.002, sk, 8);
  },
});
