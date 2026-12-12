import { ball, cyl, lathe, xf } from '../core/prims';
import { reg, rod } from './base';
import { collar } from './field';

// Lights carried in the fist, the flame above it (`HoldTorch`). A flame is a mesh of its own (`<id>_glow`): hide it for a light that is out.

/** A flame standing on +Y from `y`: a fat drop drawn up to a point, `h` high. */
const flame = (h: number, r: number, y: number) => xf([0, y + h * 0.42, 0], [0, 0, 0], [r, h * 0.5, r]);
const lick = (q: { x: number; y: number; z: number }) => void (q.y > 0 && ((q.x *= 1 - 0.75 * q.y), (q.z *= 1 - 0.75 * q.y), (q.x += 0.25 * q.y * q.y)));

reg({
  id: 'torch',
  label: 'Torch',
  about: 'A burning torch: a wooden stave with a head of pitch-soaked rag bound in wire, the flame 30 to 50 cm out past the thumb. `HoldTorch` (preferred); a club at need.',
  kind: 'light',
  ages: ['prehistoric', 'ancient', 'historic', 'wasteland'],
  channels: { handle: { label: 'Stave', color: '#6e4a2a', kind: 'plastic' }, wrap: { label: 'Rag', color: '#2c2622', kind: 'cloth' }, trim: { label: 'Binding', color: '#7d7468', kind: 'metal' }, glow: { label: 'Flame', color: '#ffb03a', kind: 'glow' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0135 * hand;
    rod(m('handle'), sk, r, -0.12, 0.29, { r1: r * 1.12 });
    lathe(m('wrap'), [[r, 0.25], [0.027, 0.262], [0.034, 0.31], [0.031, 0.36], [0.016, 0.385], [0, 0.388]], xf([0, 0, 0]), sk, { cols: 7 });
    for (const y of [0.272, 0.3, 0.335]) collar(m('trim'), sk, 0.0335, y, 0.006);
    if (worn < 2) collar(m('trim'), sk, r + 0.002, -0.1, 0.012);
    ball(m('glow'), flame(0.2, 0.042, 0.33), sk, { rows: 6, cols: 7, warp: lick });
  },
});

reg({
  id: 'candle',
  label: 'Candlestick',
  about: 'A candle in a brass stick: the stem in the fist, a drip pan over it and the flame 22 cm out past the thumb, a round foot under the hand to stand it on. `HoldTorch`.',
  kind: 'light',
  ages: ['historic', 'modern', 'wasteland'],
  channels: { main: { label: 'Stick', color: '#b79a54', kind: 'metal' }, wax: { label: 'Candle', color: '#ece4cf', kind: 'plastic' }, glow: { label: 'Flame', color: '#ffc24a', kind: 'glow' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0105 * hand, top = worn >= 2 ? 0.13 : 0.175; // a candle that has burnt down
    lathe(m('main'), [[0, -0.075], [0.045, -0.075], [0.047, -0.068], [0.02, -0.058], [r, -0.05], [r, 0.04], [r * 1.5, 0.05], [0.036, 0.056], [0.04, 0.066], [0.034, 0.066], [0.014, 0.06], [0, 0.06]], xf([0, 0, 0]), sk, { cols: 10 });
    for (const y of [-0.02, 0.012]) ball(m('main'), xf([0, y, 0], [0, 0, 0], [r * 1.45, 0.007, r * 1.45]), sk, { rows: 4, cols: 8 });
    lathe(m('wax'), [[0.0115, 0.06], [0.0115, top], [0.008, top + 0.002], [0, top - 0.002]], xf([0, 0, 0]), sk, { cols: 8 });
    if (worn >= 1) ball(m('wax'), xf([0.011, top - 0.03, 0.003], [0, 0, 0], [0.004, 0.02, 0.004]), sk, { rows: 4, cols: 5 });
    cyl(m('main'), xf([0, top + 0.004, 0]), 0.0008, 0.0012, 0.012, sk, 4);
    ball(m('glow'), flame(0.042, 0.0085, top + 0.006), sk, { rows: 5, cols: 6, warp: (q) => void (q.y > 0 && ((q.x *= 1 - 0.7 * q.y), (q.z *= 1 - 0.7 * q.y))) });
  },
});

reg({
  id: 'flare',
  label: 'Hand flare',
  about: 'A signal flare: a card tube with a cap at its foot, burning red and hard from its top, the flame 12 to 26 cm out past the thumb (a spent one smokes at a charred end). `HoldTorch`.',
  kind: 'light',
  ages: ['modern', 'scifi', 'wasteland'],
  channels: { main: { label: 'Tube', color: '#b8402e', kind: 'plastic' }, trim: { label: 'Cap & band', color: '#e6dcc0', kind: 'plastic' }, glow: { label: 'Flame', color: '#ff5a4a', kind: 'glow' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0125 * hand, top = worn >= 2 ? 0.085 : 0.115;
    rod(m('main'), sk, r, -0.085, top);
    rod(m('trim'), sk, r * 1.12, -0.095, -0.075);
    collar(m('trim'), sk, r + 0.0012, 0.06, 0.012);
    // it burns down as it goes: a shorter tube and a smaller flame, and at the last only an ember
    const h = worn >= 3 ? 0.03 : worn >= 2 ? 0.1 : 0.15;
    ball(m('glow'), flame(h, worn >= 3 ? 0.011 : 0.022, top - 0.004), sk, { rows: 6, cols: 7, warp: lick });
  },
});
