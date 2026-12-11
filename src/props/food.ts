import { Vector3 } from 'three';
import { DEG } from '../core/math';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { reg } from './base';

// Food, and what it is eaten from.

reg({
  id: 'loaf',
  label: 'Loaf of bread',
  about: 'A small round loaf with a cross cut in its crust, 11 cm across: it lies on the open fingers, or is held at its edge and bitten. `Eat`, `Give`.',
  kind: 'food',
  channels: { main: { label: 'Crust', color: '#b07a3c', kind: 'plastic' }, cut: { label: 'Cuts & crumb', color: '#e6cf9a', kind: 'felt' } },
  grip: 'item',
  wide: true,
  build({ m, sk, worn }) {
    // (its flat underside to the palm: thin along the grip's X, as everything that lies on a hand)
    const at = xf([0.014, 0, 0.035], [0, 0, -90 * DEG], 0.7);
    const bitten = (q: Vector3) => void (worn >= 2 && q.z > 0.045 && q.x > 0 && (q.z = 0.045 + (q.z - 0.045) * 0.2));
    lathe(m('main'), [[0, -0.012], [0.062, -0.012], [0.08, 0.004], [0.076, 0.03], [0.05, 0.052], [0, 0.06]], at, sk, { cols: 14, warp: bitten });
    for (const a of [0, 90]) box(m('cut'), at.clone().multiply(xf([0, 0.054, 0], [0, a * DEG, 0])), [0.085, 0.012, 0.012], sk);
    if (worn >= 2) ball(m('cut'), at.clone().multiply(xf([0.03, 0.02, 0.046], [0, 0, 0], [0.04, 0.026, 0.008])), sk, { rows: 4, cols: 8 });
  },
});

reg({
  id: 'apple',
  label: 'Apple',
  about: 'An apple with its stalk and a leaf, held round in the fingers. `Eat`, `Throw`, `Catch`, `Give`.',
  kind: 'food',
  channels: { main: { label: 'Skin', color: '#b8402e', kind: 'plastic' }, trim: { label: 'Stalk', color: '#4a3524', kind: 'plastic' }, leaf: { label: 'Leaf & bite', color: '#7d9a45', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const at = xf([0.012, 0, 0.03], [0, 0, -90 * DEG]);
    lathe(m('main'), [[0, -0.03], [0.012, -0.034], [0.03, -0.026], [0.039, -0.004], [0.037, 0.016], [0.024, 0.031], [0.008, 0.031], [0, 0.024]], at, sk, { cols: 12 });
    cyl(m('trim'), at.clone().multiply(xf([0.002, 0.036, 0], [0, 0, -14 * DEG])), 0.0022, 0.0028, 0.022, sk, 5);
    ball(m('leaf'), at.clone().multiply(xf([0.016, 0.042, 0], [0, 0, -30 * DEG], [0.014, 0.003, 0.008])), sk, { rows: 3, cols: 6 });
    // a bite out of it, once it is not new
    if (worn >= 2) ball(m('leaf'), at.clone().multiply(xf([0, 0.004, 0.033], [0, 0, 0], [0.017, 0.016, 0.008])), sk, { rows: 4, cols: 8 });
  },
});

/** The bowl: how far its rim is over the palm it stands on, and how wide it is there. */
export const BOWL = { rim: 0.062, across: 0.15, foot: [0, -0.012, 0.02] as [number, number, number] };

reg({
  id: 'bowl',
  label: 'Bowl',
  about: 'A turned wooden bowl, 15 cm across, held level from under on the open hand, as `Eat` has it at the chest: its foot on the fingers, its mouth to the grip\'s +Y. What is in it is a mesh of its own (`bowl_food`): hide it for an empty bowl. `Eat`.',
  kind: 'vessel',
  channels: { main: { label: 'Bowl', color: '#9a6f3f', kind: 'plastic' }, trim: { label: 'Rim', color: '#6e4a2a', kind: 'plastic' }, food: { label: 'Food', color: '#c9a45a', kind: 'felt' } },
  grip: 'item',
  wide: true,
  build({ m, sk, worn }) {
    // (its foot just under the grip point, its middle a little out along the fingers)
    const at = xf(BOWL.foot), R = BOWL.across / 2, H = BOWL.rim;
    lathe(m('main'), [[0, 0], [0.034, 0], [0.036, 0.006], [0.058, 0.024], [R, H], [R - 0.007, H], [0.05, 0.03], [0.03, 0.014], [0, 0.012]], at, sk, { cols: 14 });
    lathe(m('trim'), [[R - 0.008, H - 0.001], [R - 0.008, H + 0.003], [R + 0.002, H + 0.003], [R + 0.002, H - 0.006]], at, sk, { cols: 14, ...(worn >= 3 ? { arc: [0.5, 6.0] as [number, number] } : {}) });
    lathe(m('food'), [[0, H - 0.012], [0.03, H - 0.014], [R - 0.016, H - 0.02]], at, sk, { cols: 10 });
  },
  spots: () => ({ foot: BOWL.foot, up: [0, 1, 0] }),
});
