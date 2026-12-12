import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { box, cyl, xf } from '../core/prims';
import { cut, EDGE, reg, rod } from './base';
import { collar, haft } from './field';

// The crafts and the building site: what is made, mended and broken up with.

reg({
  id: 'sledgehammer',
  label: 'Sledgehammer',
  about: 'A long-hafted sledgehammer, a plain steel head 80 cm out past the thumb with a face to the grip\'s +Z and -Z: for posts, wedges, walls. Swung with both hands. `Smash` (preferred).',
  kind: 'tool',
  channels: { handle: { label: 'Haft', color: '#a9783f', kind: 'plastic' }, head: { label: 'Head', color: '#3d4148', kind: 'metal' }, trim: { label: 'Faces', color: '#9aa1a6', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0155 * hand;
    haft(m('handle'), sk, r, -0.12, 0.86, { swell: 1.25 });
    box(m('head'), xf([0, 0.82, 0]), [0.062, 0.066, 0.15], sk);
    for (const s of [-1, 1]) box(m('trim'), xf([0, 0.82, s * 0.082], [0, 0, 0.785]), [0.05, 0.05, worn >= 2 ? 0.02 : 0.016], sk);
    collar(m('head'), sk, r + 0.003, 0.775, 0.016);
  },
});

reg({
  id: 'screwdriver',
  label: 'Screwdriver',
  about: 'A screwdriver with a fluted handle in the fist and 13 cm of blade out past the thumb. `Repair` (preferred).',
  kind: 'tool',
  ages: ['modern', 'scifi', 'wasteland'],
  channels: { handle: { label: 'Handle', color: '#b8402e', kind: 'plastic' }, main: { label: 'Blade', color: '#aab2b8', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const r = 0.0145 * hand;
    sweep(m('handle'), [-0.055, -0.04, 0.0, 0.035, 0.05].map((y) => new Vector3(0, y, 0)), (f) => r * (0.8 + 0.25 * Math.sin(f * Math.PI)), sk, { cols: 6, caps: true });
    collar(m('main'), sk, 0.008, 0.054, 0.01);
    rod(m('main'), sk, 0.0036, 0.05, 0.17, { segs: 6 });
    box(m('main'), xf([0, 0.176, 0]), [0.0018, 0.016, 0.0075], sk);
    cyl(m('handle'), xf([0, -0.058, 0]), r * 0.7, r * 0.5, 0.008, sk, 6);
  },
});

reg({
  id: 'saw',
  label: 'Hand saw',
  about: 'A carpenter\'s hand saw: a closed wooden handle in the fist and 52 cm of toothed blade out along the knuckles (+Z), its teeth down (-Y). `Saw` (preferred).',
  kind: 'tool',
  channels: { handle: { label: 'Handle', color: '#8a5a32', kind: 'plastic' }, blade: { label: 'Blade', color: '#b9c0c4', kind: 'metal' }, trim: { label: 'Rivets', color: '#b79a54', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.013 * hand;
    // the handle: the bar the fist closes on, and a loop of wood round the fingers before it
    rod(m('handle'), sk, r, -0.055, 0.055, { flat: 1.25 });
    cut(m('handle'), sk, [[-0.02, -0.07], [0.075, -0.08], [0.1, -0.02], [0.095, 0.05], [0.06, 0.075], [-0.02, 0.07]], 0.022, { m: EDGE, holes: [[[0.018, -0.05], [0.052, -0.052], [0.058, 0.04], [0.018, 0.048]]] });
    // the blade, tapering to its toe, with teeth cut along the lower edge (some gone from one that is worn)
    const teeth: [number, number][] = [];
    for (let i = 0; i <= 22; i++) {
      const z = 0.6 - i * 0.0235, y = -0.035 - 0.03 * (i / 22);
      teeth.push([z, y], [z - 0.012, y + (worn >= 2 && i % 7 === 3 ? 0 : -0.009)]);
    }
    cut(m('blade'), sk, [[0.07, 0.055], [0.6, 0.0], ...teeth, [0.07, -0.068]], 0.0022, { m: EDGE });
    for (const [z, y] of [[0.082, 0.03], [0.086, -0.04]]) cyl(m('trim'), xf([0, y, z], [0, 0, Math.PI / 2]), 0.006, 0.006, 0.026, sk, 8);
  },
});
