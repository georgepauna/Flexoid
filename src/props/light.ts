import { Vector3 } from 'three';
import { sweep } from '../core/builder';
import { ball, cyl, lathe, xf } from '../core/prims';
import { reg, rod } from './base';
import { hung } from './house';
import { collar } from './field';
import { filed } from '../parts/worlds';

// Lights carried in the fist, the flame above it (`HoldTorch`). A flame is a mesh of its own (`<id>_glow`): hide it for a light that is out.

/** A flame standing on +Y from `y`: a fat drop drawn up to a point, `h` high. */
const flame = (h: number, r: number, y: number) => xf([0, y + h * 0.42, 0], [0, 0, 0], [r, h * 0.5, r]);
const lick = (q: { x: number; y: number; z: number }) => void (q.y > 0 && ((q.x *= 1 - 0.75 * q.y), (q.z *= 1 - 0.75 * q.y), (q.x += 0.25 * q.y * q.y)));

reg({
  id: 'torch',
  label: 'Torch',
  about: 'A burning torch: a wooden stave with a head of pitch-soaked rag bound in wire, the flame 30 to 50 cm out past the thumb. `HoldTorch` (preferred); a club at need.',
  kind: 'light',
  ...filed('prehistoric ancient medieval-steam wasteland'),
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
  id: 'beacon',
  label: 'Beacon',
  about: 'A hand beacon: a ribbed grip under a collar and a lamp in a wire cage, 9 to 15 cm out past the thumb, that can be held up or stood on its foot. The lamp is a mesh of its own (`beacon_glow`): hide it for a beacon that is off. `HoldTorch`.',
  kind: 'light',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Grip', color: '#d9862b', kind: 'plastic' }, trim: { label: 'Collar & cage', color: '#3a3d42', kind: 'metal' }, glow: { label: 'Lamp', color: '#ff7a2a', kind: 'glow' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0135 * hand;
    rod(m('main'), sk, r, -0.075, 0.07);
    for (const y of [-0.045, -0.02, 0.005, 0.03]) collar(m('main'), sk, r + 0.0012, y, 0.008);
    lathe(m('trim'), [[0, -0.088], [0.03, -0.088], [0.03, -0.078], [r, -0.072]], xf([0, 0, 0]), sk, { cols: 10 });
    lathe(m('trim'), [[r, 0.062], [0.027, 0.074], [0.03, 0.09], [0.026, 0.094], [0, 0.094]], xf([0, 0, 0]), sk, { cols: 10 });
    ball(m('glow'), xf([0, 0.12, 0], [0, 0, 0], [0.023, 0.03, 0.023]), sk, { rows: 6, cols: 8 });
    // the cage: four wires over the lamp (one gone from a beacon that has been dropped too often) and a ring round them
    for (let i = 0; i < (worn >= 3 ? 3 : 4); i++) {
      const a = (i / 4) * Math.PI * 2 + 0.4, x = Math.cos(a), z = Math.sin(a);
      sweep(m('trim'), [new Vector3(0.027 * x, 0.09, 0.027 * z), new Vector3(0.029 * x, 0.125, 0.029 * z), new Vector3(0.02 * x, 0.15, 0.02 * z), new Vector3(0, 0.157, 0)], 0.003, sk, { cols: 4 });
    }
    collar(m('trim'), sk, 0.0285, 0.122, 0.004);
  },
});

reg({
  id: 'candle',
  label: 'Candlestick',
  about: 'A candle in a brass stick: the stem in the fist, a drip pan over it and the flame 22 cm out past the thumb, a round foot under the hand to stand it on. `HoldTorch`.',
  kind: 'light',
  ...filed('medieval-modern wasteland'),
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
  ...filed('modern scifi wasteland'),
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

reg({
  id: 'hurricane',
  label: 'Hurricane lantern',
  about: 'A big hurricane lantern in brass: a wide tank with its filler cap, a bellied glass behind a crossed wire guard, an air tube down either side and a chimney in steps, hung from the fist by a tall wire bail: it hangs to +Z, 50 cm from the fist to its foot. The light in the glass is a mesh of its own (`hurricane_glow`): hide it for a lantern that is out. `RaiseLantern` (preferred), `CarryHung`.',
  kind: 'light',
  ...filed('steam-modern wasteland'),
  channels: { main: { label: 'Tank & frame', color: '#8a6a3a', kind: 'metal' }, trim: { label: 'Bail & guard', color: '#5f4a2c', kind: 'metal' }, glass: { label: 'Glass', color: '#ffb83a', kind: 'glass', opacity: 0.5 }, glow: { label: 'Light', color: '#ffc23a', kind: 'glow' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, hand, worn }) {
    const BIG = 1.2, TOP = 0.315, RISE = 0.105, DROP = TOP + RISE, big = xf([0, 0, 0], [0, 0, 0], BIG), at = big.clone().multiply(hung(DROP)), P = (side: number, y: number, front = 0) => new Vector3(front, y, side).applyMatrix4(at);
    const dent = worn >= 2 ? { warp: (q: Vector3) => void (q.y < 0.05 && q.x > 0.05 && (q.x *= 0.9)) } : {};
    // the tank: a foot ring, a seam round its widest, a shoulder up to the burner; the filler cap in front
    lathe(m('main'), [[0, 0], [0.074, 0], [0.078, 0.006], [0.074, 0.012], [0.082, 0.02], [0.085, 0.03], [0.082, 0.038], [0.066, 0.052], [0.044, 0.058], [0.044, 0.072], [0.05, 0.076], [0.05, 0.084], [0.03, 0.088], [0, 0.088]], at, sk, { cols: 20, ...dent });
    lathe(m('trim'), [[0.0, 0.052], [0.014, 0.052], [0.015, 0.064], [0, 0.066]], at.clone().multiply(xf([0.055, 0, 0])), sk, { cols: 8 });
    // the glass and the light in it
    lathe(m('glass'), [[0.036, 0.085], [0.054, 0.115], [0.058, 0.142], [0.052, 0.17], [0.036, 0.205]], at, sk, worn >= 3 ? { cols: 14, arc: [1.2, Math.PI * 2] } : { cols: 14 });
    ball(m('glow'), at.clone().multiply(xf([0, 0.138, 0], [0, 0, 0], [0.037, 0.05, 0.037])), sk, { rows: 8, cols: 8, warp: lick });
    // the chimney in steps, with a rolled lip to each
    lathe(m('main'), [[0.036, 0.202], [0.052, 0.206], [0.053, 0.213], [0.04, 0.22], [0.038, 0.244], [0.05, 0.25], [0.05, 0.257], [0.034, 0.264], [0.03, 0.288], [0.036, 0.293], [0.03, 0.303], [0.012, TOP], [0, TOP]], at, sk, { cols: 18 });
    for (const s of [-1, 1]) {
      // an air tube down either side, from under the chimney out round the glass into the tank
      sweep(m('main'), [P(s * 0.036, 0.262), P(s * 0.07, 0.262), P(s * 0.088, 0.24), P(s * 0.09, 0.15), P(s * 0.088, 0.075), P(s * 0.074, 0.04)], 0.0094, sk, { cols: 7 });
      ball(m('trim'), at.clone().multiply(xf([0, 0.225, s * 0.094], [0, 0, 0], [0.01, 0.01, 0.007])), sk, { rows: 4, cols: 6 });
      // the guard: two wires crossed before the glass and two behind it
      if (worn < 3 || s > 0) for (const z of [-1, 1]) sweep(m('trim'), Array.from({ length: 7 }, (_, i) => {
        const f = i / 6, x = s * 0.05 * (1 - 2 * f), y = 0.092 + 0.108 * f, r = 0.047 + 0.016 * Math.sin(Math.PI * f);
        return P(x, y, z * Math.sqrt(Math.max(0, r * r - x * x * 0.8)));
      }), 0.0022, sk, { cols: 4 });
    }
    for (const y of [0.09, 0.2]) lathe(m('trim'), [[0.05, y - 0.003], [0.053, y], [0.05, y + 0.003]], at, sk, { cols: 16 });
    // the bail, from the studs on the tubes up to the fist
    sweep(m('trim'), Array.from({ length: 15 }, (_, i) => {
      const a = (i / 14) * Math.PI, c = Math.cos(a), h = Math.pow(Math.sin(a), 0.6);
      return new Vector3(0, 0.098 * Math.sign(c) * Math.pow(Math.abs(c), 0.7), (DROP - 0.225) * (1 - h)).multiplyScalar(BIG);
    }), 0.0036, sk, { cols: 5 });
    cyl(m('trim'), xf(), 0.0095 * hand, 0.0095 * hand, 0.075, sk, 8);
  },
  spots: () => ({ foot: [0, 0, 0.504], up: [0, 0, -1] }),
});

reg({
  id: 'ritetorch',
  label: 'Ceremonial torch',
  about: 'A torch for a temple, a procession or a coronation: a staff of dark wood 1.25 m long with bands of gilt, the fist a hand\'s breadth over its middle, and at its head an open bowl of gilt metal in six petals with a tall clear flame in it, 62 to 95 cm out past the thumb. The flame is a mesh of its own (`ritetorch_glow`). `HoldTorch`, `BearStandard`.',
  kind: 'light',
  ...filed('ancient medieval-sail fantasy'),
  channels: { handle: { label: 'Staff', color: '#3f2a20', kind: 'plastic' }, trim: { label: 'Gilt', color: '#d0a63e', kind: 'metal' }, coal: { label: 'In the bowl', color: '#2a2320', kind: 'felt' }, glow: { label: 'Flame', color: '#ffd069', kind: 'glow' } },
  grip: 'handle',
  thick: 0.029,
  build({ m, sk, hand, worn }) {
    const r = 0.0138 * hand, H = 0.5;
    rod(m('handle'), sk, r * 1.05, -0.72, H, { r1: r * 0.86 });
    lathe(m('trim'), [[0, -0.745], [0.02, -0.735], [0.021, -0.71], [r * 1.05, -0.695]], xf([0, 0, 0]), sk, { cols: 9 });
    for (const y of [-0.45, -0.085, 0.085, 0.3]) collar(m('trim'), sk, r + 0.0022, y, 0.014);
    // a knop, a neck, and the bowl opening out of it
    lathe(m('trim'), [[r, H - 0.06], [0.024, H - 0.035], [0.027, H - 0.02], [0.017, H], [0.015, H + 0.012], [0.03, H + 0.03], [0.05, H + 0.062], [0.058, H + 0.1], [0.052, H + 0.1], [0.044, H + 0.07], [0, H + 0.05]], xf([0, 0, 0]), sk, { cols: 12 });
    // six petals round the rim, turned out at the top; one is gone from a torn one
    for (let i = 0; i < 6; i++) {
      if (worn >= 3 && i === 2) continue;
      const a = (i / 6) * Math.PI * 2, at = (rr: number, y: number) => new Vector3(rr * Math.cos(a), H + y, rr * Math.sin(a));
      sweep(m('trim'), [at(0.045, 0.05), at(0.06, 0.09), at(0.064, 0.125), at(0.078, 0.155)], (f) => [0.021 * (1 - 0.85 * f * f), 0.003], sk, { cols: 4, caps: true, up: new Vector3(Math.cos(a), 0, Math.sin(a)) });
    }
    ball(m('coal'), xf([0, H + 0.072, 0], [0, 0, 0], [0.045, 0.016, 0.045]), sk, { rows: 4, cols: 9 });
    ball(m('glow'), flame(0.27, 0.05, H + 0.085), sk, { rows: 7, cols: 8, warp: lick });
  },
});
