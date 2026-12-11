import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { box, cyl, xf } from '../core/prims';
import { reg, rod } from './base';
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
