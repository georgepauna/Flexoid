import { Matrix4, Vector3 } from 'three';
import { sweep } from '../core/builder';
import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { cut, EDGE, FLAT, onPalm, PALM, reg, ring, rod } from './base';
import { collar } from './field';
import { bound } from './arms';
import { BOTTLE, hung } from './house';
import { grip } from './road';
import { hanging } from './wind';
import { filed } from '../parts/worlds';

// What an adventure asks for that a house and a farm do not: a mage's things, a healer's, a purse, a stone to throw.

reg({
  id: 'wand',
  label: 'Wand',
  about: 'A wand of turned wood 34 cm long with a bound grip and a small stone set at its tip, 27 cm out past the thumb. `WandCast`.',
  kind: 'tool',
  ...filed('medieval-machine fantasy'),
  channels: { main: { label: 'Wood', color: '#5a3a24', kind: 'plastic' }, grip: { label: 'Binding', color: '#2e2018', kind: 'leather' }, trim: { label: 'Rings', color: '#c9a44a', kind: 'metal' }, glow: { label: 'Stone', color: '#7fd6ff', kind: 'glass' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0085 * hand;
    // (a crooked one once it is worn: it has been sat on)
    const bend = worn >= 2 ? 0.012 : 0.003;
    const pts = [-0.07, 0.0, 0.07, 0.14, 0.2, 0.258].map((y, i) => new Vector3(0, y, bend * Math.sin((i / 5) * Math.PI)));
    sweep(m('main'), pts, (f) => r * (1.15 - 0.6 * f), sk, { cols: 7, caps: true });
    bound(m('grip'), m('trim'), sk, r * 1.25, -0.06, 0.045, 2);
    ball(m('main'), xf([0, -0.076, 0], [0, 0, 0], [r * 1.5, r * 1.4, r * 1.5]), sk, { rows: 4, cols: 7 });
    if (worn < 3) ball(m('glow'), xf([0, 0.27, 0], [0, 0, 0], [0.0085, 0.012, 0.0085]), sk, { rows: 4, cols: 6 });
    collar(m('trim'), sk, r * 0.62, 0.252, 0.008);
  },
});

reg({
  id: 'wizardstaff',
  label: 'Wizard\'s staff',
  about: 'A gnarled staff 1.75 m long, held a little over half-way up, its head a claw of root round a crystal 85 cm above the fist. `HoldTorch` holds it up as a light; `SpearThrust` fights with it.',
  kind: 'tool',
  ...filed('medieval renaissance fantasy'),
  channels: { main: { label: 'Wood', color: '#6b4a2c', kind: 'plastic' }, grip: { label: 'Binding', color: '#3a2a1e', kind: 'leather' }, trim: { label: 'Shoe', color: '#6f767c', kind: 'metal' }, glow: { label: 'Crystal', color: '#7fd6ff', kind: 'glass' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.014 * hand;
    const pts = [-0.9, -0.6, -0.3, 0, 0.3, 0.55, 0.76].map((y, i) => new Vector3(0.008 * Math.sin(i * 1.9), y, 0.01 * Math.sin(i * 1.3 + 1)).multiplyScalar(i === 3 ? 0 : 1).setY(y));
    sweep(m('main'), pts, (f) => r * (0.95 + 0.25 * f), sk, { cols: 8, caps: true });
    bound(m('grip'), m('grip'), sk, r + 0.0015, -0.09, 0.09, 3);
    cyl(m('trim'), xf([0, -0.905, 0]), r * 0.7, r, 0.05, sk, 8);
    // three roots that close round the crystal; one has snapped off a staff that has been through it
    for (let i = 0; i < (worn >= 3 ? 2 : 3); i++) {
      const a = (i / 3) * TAU + 0.4, cx = Math.cos(a), cz = Math.sin(a);
      sweep(m('main'), [new Vector3(0, 0.74, 0), new Vector3(0.035 * cx, 0.79, 0.035 * cz), new Vector3(0.042 * cx, 0.85, 0.042 * cz), new Vector3(0.02 * cx, 0.905, 0.02 * cz)], (f) => 0.0085 - 0.004 * f, sk, { cols: 5, caps: true });
    }
    lathe(m('glow'), [[0, 0.8], [0.02, 0.83], [0.026, 0.86], [0.014, 0.9], [0, 0.915]], FLAT, sk, { cols: 6 });
  },
});

reg({
  id: 'spellbook',
  label: 'Spell book',
  about: 'A thick old book bound in dark leather with metal corners and a clasp, open on the left hand as the `book` is: its spine on the palm, its pages to +Z, a drawn circle on one and close writing on the other. `Read` (preferred).',
  kind: 'writing',
  ...filed('medieval renaissance fantasy'),
  channels: { main: { label: 'Cover', color: '#3a2440', kind: 'leather' }, paper: { label: 'Pages', color: '#e6dcc0' }, lines: { label: 'Writing & signs', color: '#5a2b20', kind: 'felt' }, trim: { label: 'Corners & clasp', color: '#b8923f', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, hand, worn }) {
    const y = 0.03, z = -PALM * hand;
    for (const s of [-1, 1]) {
      const half = xf([s * 0.002, y, z], [0, s * -8 * DEG, 0]);
      box(m('main'), half.clone().multiply(xf([s * 0.08, 0, 0.003])), [0.16, 0.235, 0.006], sk);
      box(m('paper'), half.clone().multiply(xf([s * 0.075, 0, 0.016])), [0.148, 0.218, 0.02], sk);
      for (const v of [-1, 1]) if (worn < 3 || v > 0) box(m('trim'), half.clone().multiply(xf([s * 0.148, v * 0.105, 0.003])), [0.028, 0.028, 0.008], sk);
      const page = half.clone().multiply(xf([s * 0.075, 0, 0.0264]));
      if (s < 0) {
        // the sign: two rings and a star of three strokes
        for (const r of [0.045, 0.03]) lathe(m('lines'), [[r - 0.0022, 0], [r + 0.0022, 0]], page.clone().multiply(xf([0, 0.025, 0], [90 * DEG, 0, 0])), sk, { cols: 14 });
        for (let i = 0; i < 3; i++) box(m('lines'), page.clone().multiply(xf([0, 0.025, 0], [0, 0, i * 60 * DEG])), [0.056, 0.003, 0.0006], sk);
        for (let i = 0; i < 2; i++) box(m('lines'), page.clone().multiply(xf([0, -0.055 - i * 0.022, 0])), [0.1, 0.0035, 0.0006], sk);
      } else for (let i = 0; i < 8; i++) box(m('lines'), page.clone().multiply(xf([i === 7 ? -0.02 : 0, 0.085 - i * 0.024, 0])), [i === 7 ? 0.07 : 0.112, 0.0035, 0.0006], sk);
    }
    box(m('main'), xf([0, y, z + 0.004]), [0.016, 0.235, 0.008], sk);
    box(m('trim'), xf([0.166, y, z + 0.016], [0, -8 * DEG, 0]), [0.012, 0.03, 0.02], sk);
  },
});

reg({
  id: 'potion',
  label: 'Potion flask',
  about: 'A round-bellied glass flask with a short neck and a cork, held by the neck as the `bottle` is: its mouth 10 cm out past the thumb, what is in it a mesh of its own (`potion_glow`). `Swig` (preferred).',
  kind: 'vessel',
  ...filed('medieval renaissance fantasy'),
  channels: { main: { label: 'Glass', color: '#bfd6d0', kind: 'glass', opacity: 0.45 }, glow: { label: 'Potion', color: '#c0392b', kind: 'glass' }, trim: { label: 'Cork & cord', color: '#b08a56', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const M = BOTTLE.mouth, n = 0.0152 * clamp(hand, 0.9, 1.1), I = new Matrix4();
    lathe(m('main'), [[0, -0.16], [0.03, -0.158], [0.055, -0.135], [0.062, -0.105], [0.052, -0.07], [0.03, -0.048], [n * 1.1, -0.03], [n, 0.03], [n, M - 0.014], [n + 0.005, M - 0.012], [n + 0.005, M], [n - 0.003, M]], I, sk, { cols: 14 });
    // (half drunk once it is worn, a dreg at torn)
    const top = worn >= 3 ? -0.14 : worn >= 2 ? -0.11 : -0.075;
    lathe(m('glow'), [[0, -0.155], [0.028, -0.153], [0.051, -0.133], [0.058, -0.105], [0.058 - 0.012 * clamp((top + 0.105) / 0.035, 0, 1), top], [0, top]], I, sk, { cols: 12 });
    sweep(m('trim'), Array.from({ length: 10 }, (_, i) => new Vector3((n + 0.002) * Math.cos((i / 10) * TAU), M - 0.03, (n + 0.002) * Math.sin((i / 10) * TAU))), 0.0018, sk, { closed: true, cols: 4 });
    if (worn < 2) cyl(m('trim'), xf([0, M + 0.006, 0]), n - 0.002, n + 0.001, 0.022, sk, 8);
  },
});

reg({
  id: 'stone',
  label: 'Stone',
  about: 'A rough stone that fills the hand, 8 cm across, held round in the fingers as the `ball` is. `Throw` (preferred), `Give`.',
  kind: 'weapon',
  channels: { main: { label: 'Stone', color: '#7d7f7c', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk }) {
    // a ball knocked out of round: every few degrees a flat
    ball(m('main'), xf([0.02, 0, 0.032], [0.4, 0.3, 0.2], [0.043, 0.034, 0.038]), sk, { rows: 5, cols: 7, warp: (q) => void q.multiplyScalar(1 / Math.max(0.82, Math.abs(q.x) * 1.05, Math.abs(q.y) * 1.12, Math.abs(q.z) * 1.02)) });
  },
});

reg({
  id: 'grenade',
  label: 'Grenade',
  about: 'A grooved iron hand grenade with a lever down its side and a ring through its pin, held round in the fingers as the `ball` is. `Throw` (preferred).',
  kind: 'weapon',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Body', color: '#4a5340', kind: 'metal' }, trim: { label: 'Fuse & lever', color: '#8d9499', kind: 'metal' }, ring: { label: 'Pin ring', color: '#c9c2a8', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const at = xf([0.02, 0, 0.034], [0, 0, 0]);
    lathe(m('main'), [[0, -0.045], [0.02, -0.042], [0.032, -0.024], [0.034, 0], [0.03, 0.026], [0.016, 0.042], [0, 0.044]], at, sk, { cols: 10, warp: (q, a) => void (Math.round((a / TAU) * 20) % 2 && ((q.x *= 0.93), (q.z *= 0.93))) });
    for (const y of [-0.02, 0.006]) lathe(m('trim'), [[0.0305, y - 0.002], [0.0305, y + 0.002]], at, sk, { cols: 10 });
    cyl(m('trim'), at.clone().multiply(xf([0, 0.052, 0])), 0.011, 0.011, 0.02, sk, 8);
    sweep(m('trim'), [new Vector3(0.01, 0.06, 0), new Vector3(0.03, 0.05, 0), new Vector3(0.039, 0.01, 0), new Vector3(0.037, -0.02, 0)].map((p) => p.applyMatrix4(at)), () => [0.0018, 0.007], sk, { cols: 4, caps: true, up: new Vector3(0, 0, 1) });
    // (the pin is out of one that is torn: not long now)
    if (worn < 3) lathe(m('ring'), [[0.011, -0.0015], [0.014, 0], [0.011, 0.0015]], at.clone().multiply(xf([-0.022, 0.056, 0], [90 * DEG, 0, 0])), sk, { cols: 10 });
  },
});

reg({
  id: 'throwflask',
  label: 'Throwing flask',
  about: 'A flask for throwing: a ball of thin glass 7 cm across under a short waxed neck, a cord round it, held round in the fingers as the `ball` is; what is in it is a mesh of its own (`throwflask_glow`). `Throw` (preferred).',
  kind: 'weapon',
  ...filed('medieval renaissance fantasy'),
  channels: { main: { label: 'Glass', color: '#c4d8d0', kind: 'glass', opacity: 0.45 }, glow: { label: 'What is in it', color: '#7fae3a', kind: 'glass' }, trim: { label: 'Wax & cord', color: '#8a3b2a', kind: 'leather' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const at = xf([0.02, 0, 0.034]), R = 0.035;
    const round = (r: number, to: number, n: number): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const a = lerp(-90, to, i / n) * DEG; return [r * Math.cos(a), r * Math.sin(a)]; });
    lathe(m('main'), [...round(R, 66, 7), [0.013, 0.037], [0.0125, 0.05], [0.017, 0.053], [0.016, 0.057], [0.009, 0.057]], at, sk, { cols: 12 });
    // (less in it the older it is)
    const top = worn >= 3 ? -30 : worn >= 2 ? 0 : 34;
    lathe(m('glow'), [...round(R - 0.003, top, 6), [0, (R - 0.003) * Math.sin(top * DEG)]], at, sk, { cols: 10 });
    // the cork under its cap of wax that has run down, and the cord round the neck
    lathe(m('trim'), [[0.0186, 0.046], [0.0192, 0.056], [0.0165, 0.065], [0.008, 0.069], [0, 0.07]], at, sk, { cols: 10, warp: (q, a) => void (q.y < 0.05 && (q.y -= 0.005 * (0.5 + 0.5 * Math.sin(a * 3 + 1)))) });
    if (worn < 3) for (const y of [0.0375, 0.041]) lathe(m('trim'), [[0.0135, y - 0.002], [0.0156, y], [0.0135, y + 0.002]], at, sk, { cols: 9 });
  },
});

reg({
  id: 'revolver',
  label: 'Revolver',
  about: 'A six-shot revolver with a wooden grip: the grip in the fist, the cylinder over the trigger and the barrel out ahead of the knuckles (+Z), its muzzle where the `pistol` has its own. `AimPistol`, `FirePistol` (preferred).',
  kind: 'weapon',
  ...filed('steam-modern wasteland'),
  channels: { main: { label: 'Barrel & cylinder', color: '#3a3d42', kind: 'metal' }, frame: { label: 'Frame', color: '#50545a', kind: 'metal' }, grip: { label: 'Grip', color: '#6b452a', kind: 'plastic' } },
  grip: 'handle',
  thick: [0.026, 0.044],
  build({ m, sk, hand }) {
    const k = hand;
    // a grip that curves back and swells at the butt, the frame over it
    sweep(m('grip'), [new Vector3(0, 0.03, 0.004), new Vector3(0, -0.01, -0.006), new Vector3(0, -0.05, -0.018), new Vector3(0, -0.075, -0.022)], (f) => [0.0125 * k * (1 + 0.25 * f), 0.018 * (1 + 0.2 * f)], sk, { cols: 7, caps: true, up: new Vector3(1, 0, 0) });
    box(m('frame'), xf([0, 0.05, 0.03]), [0.02, 0.044, 0.09], sk);
    sweep(m('frame'), [new Vector3(0, 0.03, 0.03), new Vector3(0, 0.006, 0.038), new Vector3(0, 0, 0.06), new Vector3(0, 0.012, 0.078), new Vector3(0, 0.03, 0.08)], () => [0.006, 0.0028], sk, { cols: 4, up: new Vector3(1, 0, 0) });
    box(m('main'), xf([0, 0.02, 0.05], [-20 * DEG, 0, 0]), [0.006, 0.02, 0.006], sk);
    // the cylinder, fluted; the barrel with a rib and a blade sight; the hammer spur
    cyl(m('main'), xf([0, 0.056, 0.045], [90 * DEG, 0, 0]), 0.0205, 0.0205, 0.046, sk, 12);
    for (let i = 0; i < 6; i++) box(m('frame'), xf([0.019 * Math.cos((i / 6) * TAU), 0.056 + 0.019 * Math.sin((i / 6) * TAU), 0.05]), [0.006, 0.006, 0.03], sk);
    cyl(m('main'), xf([0, 0.062, 0.118], [90 * DEG, 0, 0]), 0.0085, 0.0085, 0.1, sk, 8);
    box(m('frame'), xf([0, 0.074, 0.112]), [0.005, 0.006, 0.09], sk);
    box(m('frame'), xf([0, 0.081, 0.158]), [0.003, 0.008, 0.008], sk);
    box(m('frame'), xf([0, 0.048, 0.118]), [0.006, 0.008, 0.07], sk);
    box(m('frame'), xf([0, 0.078, -0.022], [35 * DEG, 0, 0]), [0.007, 0.02, 0.008], sk);
  },
});

reg({
  id: 'kiteshield',
  label: 'Kite shield',
  about: 'A long shield of planks faced with painted hide, round at the top and drawn down to a point, 1 m high: held by the bar behind its upper half, the board before the back of the hand (+Z), a cross painted on it. `ShieldGuard`, `ShieldBlock`.',
  kind: 'weapon',
  ...filed('medieval europe norse'),
  channels: { main: { label: 'Field', color: '#2f4a7a', kind: 'leather' }, paint: { label: 'Charge', color: '#e6e1d2', kind: 'plastic' }, trim: { label: 'Rim', color: '#8d9499', kind: 'metal' }, metal: { label: 'Boss & bar', color: '#8d9499', kind: 'metal' }, handle: { label: 'Grip', color: '#4a2f22', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const Z = 0.08 * hand, T = 0.012;
    // the outline, in the board's own plane: x across, y up; the fist is behind the upper third
    const out: [number, number][] = [];
    for (let i = 0; i <= 10; i++) out.push([0.27 * Math.cos((i / 10) * Math.PI), 0.12 + 0.2 * Math.sin((i / 10) * Math.PI)]);
    out.push([-0.25, -0.05], [-0.17, -0.36], [0, -0.68], [0.17, -0.36], [0.25, -0.05]);
    const face = xf([0, 0, Z + T / 2]);
    cut(m('main'), sk, out, T, { m: face });
    const rim = out.map(([x, y]) => new Vector3(x, y, Z + T / 2));
    sweep(m('trim'), rim, 0.008, sk, { closed: true, cols: 5 });
    // the charge: a cross, its lower arm long; scraped half away on a shield that is torn
    box(m('paint'), xf([0, -0.12, Z + T + 0.001]), [0.07, worn >= 3 ? 0.4 : 0.74, 0.002], sk);
    box(m('paint'), xf([0, 0.1, Z + T + 0.001]), [0.44, 0.07, 0.002], sk);
    ball(m('metal'), xf([0, 0.1, Z + T], [0, 0, 0], [0.05, 0.05, 0.03]), sk, { rows: 4, cols: 8 });
    bound(m('handle'), m('metal'), sk, 0.0135 * hand, -0.06, 0.06, 2);
    for (const s of [-1, 1]) sweep(m('metal'), [new Vector3(0, s * 0.06, 0), new Vector3(0, s * 0.1, Z - 0.004), new Vector3(0, s * 0.2, Z - 0.002)], 0.008, sk, { cols: 5, caps: true });
  },
});

reg({
  id: 'firstaid',
  label: 'First aid kit',
  about: 'A hard case with a cross on both faces and two catches, 30 cm long, hung from the fist by the handle on its top: it hangs to +Z, 27 cm from the fist to its foot. `CarryHung` (preferred).',
  kind: 'load',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Case', color: '#c9cfd2', kind: 'plastic' }, paint: { label: 'Cross', color: '#c0392b', kind: 'plastic' }, metal: { label: 'Catches', color: '#8d9499', kind: 'metal' }, handle: { label: 'Grip', color: '#2e3236', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.025,
  hangs: true,
  build({ m, sk, hand, worn }) {
    const W = 0.1, H = 0.22, L = 0.3, DROP = H + 0.05, at = hung(DROP), put = (p: [number, number, number]) => at.clone().multiply(xf(p));
    box(m('main'), put([0, H / 2, 0]), [W, H, L], sk);
    box(m('metal'), put([0, H * 0.72, 0]), [W + 0.004, 0.005, L + 0.004], sk);
    for (const s of [-1, 1]) {
      if (worn < 3 || s > 0) {
        box(m('paint'), put([s * (W / 2 + 0.001), H * 0.4, 0]), [0.002, 0.11, 0.036], sk);
        box(m('paint'), put([s * (W / 2 + 0.001), H * 0.4, 0]), [0.002, 0.036, 0.11], sk);
      }
      box(m('metal'), put([W / 2 + 0.004, H * 0.72, s * 0.09]), [0.006, 0.03, 0.024], sk);
    }
    grip(m('handle'), m('metal'), sk, at, H, DROP, hand, 0.05);
  },
  spots: () => ({ foot: [0, 0, 0.27], up: [0, 0, -1] }),
});

/** The healer's case: how thick, high and long it is, its boards, and how far its foot is from the fist. */
const CASE = { W: 0.12, H: 0.2, L: 0.28, t: 0.01, drop: 0.25 };
reg({
  id: 'healercase',
  label: "Healer's case",
  about: "A healer's case of leather over boards, 28 cm long, a sprig on its face, hung from the fist by the handle on its top: it hangs to +Z, 25 cm from the fist to its foot. Its face falls open to the ground (part `face`) on rolls of bandage, four small bottles and tongs. `CarryHung` (preferred).",
  kind: 'load',
  ...filed('medieval renaissance steam fantasy'),
  channels: { main: { label: 'Leather', color: '#7a4e2f', kind: 'leather' }, trim: { label: 'Edges & straps', color: '#4b2f20', kind: 'leather' }, metal: { label: 'Clasps', color: '#b9924a', kind: 'metal' }, paint: { label: 'Sprig', color: '#dfe3c8', kind: 'plastic' }, inside: { label: 'Lining', color: '#b7a27c', kind: 'cloth' }, linen: { label: 'Bandages', color: '#efe6d0', kind: 'cloth' }, bottle: { label: 'Bottles', color: '#4f7f78', kind: 'glass' }, cork: { label: 'Corks', color: '#b08a56', kind: 'plastic' }, handle: { label: 'Grip', color: '#4b2f20', kind: 'leather' } },
  grip: 'handle',
  thick: 0.025,
  hangs: true,
  build({ m, part, sk, hand, worn }) {
    const { W, H, L, t, drop } = CASE, at = hung(drop), put = (p: [number, number, number], r: [number, number, number] = [0, 0, 0], s: [number, number, number] = [1, 1, 1]) => at.clone().multiply(xf(p, r, s)), deep = W / 2 - t;
    // the boards: back, foot, top and both ends, lined, with a shelf across
    box(m('main'), put([t / 2 - W / 2, H / 2, 0]), [t, H, L], sk);
    box(m('main'), put([0, t / 2, 0]), [W, t, L], sk);
    box(m('main'), put([0, H - 0.02, 0]), [W, 0.04, L], sk);
    for (const s of [-1, 1]) box(m('main'), put([0, H / 2, s * (L / 2 - t / 2)]), [W, H, t], sk);
    box(m('inside'), put([0.001 - deep, H / 2 - 0.012, 0]), [0.002, H - 0.05, L - 2 * t], sk);
    box(m('inside'), put([-0.004, 0.094, 0]), [W - 2 * t, 0.006, L - 2 * t], sk);
    // its edges, and two straps over the top and down the back
    for (const s of [-1, 1]) {
      for (const y of [0.004, H - 0.004]) box(m('trim'), put([0, y, s * (L / 2 - 0.004)]), [W + 0.005, 0.013, 0.013], sk);
      box(m('trim'), put([-W / 2 - 0.0015, H / 2, s * 0.08]), [0.004, H + 0.004, 0.024], sk);
      box(m('trim'), put([0, H + 0.001, s * 0.08]), [W + 0.007, 0.004, 0.024], sk);
      box(m('trim'), put([W / 2 + 0.0015, H - 0.02, s * 0.08]), [0.004, 0.042, 0.024], sk);
      box(m('metal'), put([W / 2 + 0.005, H - 0.036, s * 0.08]), [0.006, 0.016, 0.03], sk);
    }
    // on the shelf rolls of bandage, under it the bottles; an old case has given some away
    const roll = (y: number, z: number, r: number, l: number) => (cyl(m('linen'), put([0.004, y, z], [90 * DEG, 0, 0]), r, r, l, sk, 10), cyl(m('inside'), put([0.004, y, z], [90 * DEG, 0, 0]), r * 0.4, r * 0.4, l + 0.002, sk, 6));
    roll(0.116, -0.086, 0.019, 0.06), roll(0.117, 0.078, 0.02, 0.066);
    if (worn < 2) roll(0.114, -0.006, 0.017, 0.056);
    for (const [i, z, h, r] of [[0, -0.093, 0.05, 0.019], [1, -0.031, 0.042, 0.022], [2, 0.031, 0.054, 0.018], [3, 0.093, 0.045, 0.021]]) {
      if (worn >= 3 && i % 2) continue;
      lathe(m('bottle'), [[0, 0], [r, 0.001], [r, h - 0.012], [0.009, h], [0.0085, h + 0.01], [0.011, h + 0.012], [0, h + 0.012]], put([0.008, t, z]), sk, { cols: 8 });
      cyl(m('cork'), put([0.008, t + h + 0.016, z]), 0.008, 0.007, 0.01, sk, 6);
    }
    // the face: a board on two hinges at its foot, the sprig outside, inside the tongs in their loops and one roll more
    const f = part('face'), face = H - 0.044, mid = 0.004 + face / 2, x = W / 2 + 0.004;
    box(f('main'), put([x - 0.005, mid, 0]), [0.011, face, L - 0.004], sk);
    for (const s of [-1, 1]) {
      box(f('trim'), put([x + 0.0015, mid, s * 0.08]), [0.004, face - 0.006, 0.024], sk);
      box(f('trim'), put([x + 0.001, face - 0.004, s * (L / 2 - 0.01)]), [0.005, 0.02, 0.02], sk);
      box(f('metal'), put([x + 0.002, 0.012, s * 0.045]), [0.005, 0.02, 0.016], sk);
    }
    sweep(f('paint'), [[0.03, 0], [0.07, 0.004], [0.105, -0.002], [0.13, 0]].map(([y, z]) => new Vector3(x + 0.002, y, z).applyMatrix4(at)), 0.0026, sk, { cols: 4, caps: true });
    for (const y of [0.062, 0.09, 0.117]) for (const s of [-1, 1]) if (worn < 3 || y !== 0.09) ball(f('paint'), put([x + 0.0015, y + 0.008, s * 0.017], [s * -35 * DEG, 0, 0], [0.002, 0.0062, 0.017]), sk, { rows: 4, cols: 8 });
    ball(f('paint'), put([x + 0.0015, 0.138, 0], [0, 0, 0], [0.002, 0.014, 0.006]), sk, { rows: 4, cols: 8 });
    box(f('inside'), put([x - 0.0112, mid, 0]), [0.002, face - 0.016, L - 0.03], sk);
    for (const z of [-0.09, -0.03]) box(f('trim'), put([x - 0.015, 0.09, z]), [0.008, 0.02, 0.005], sk);
    for (const s of [-1, 1]) sweep(f('metal'), [[-0.112, 0], [-0.06, 0.007], [-0.01, 0.003], [0.018, 0.0008]].map(([z, y]) => new Vector3(x - 0.0145, 0.09 + s * y, z).applyMatrix4(at)), 0.0018, sk, { cols: 4, caps: true });
    if (worn < 3) cyl(f('linen'), put([x - 0.021, 0.066, 0.078], [90 * DEG, 0, 0]), 0.0105, 0.0105, 0.05, sk, 8);
    grip(m('handle'), m('metal'), sk, at, H, drop, hand, 0.05);
  },
  moves: { face: { about: 'the face of the case: shut, or fallen open to the ground', at: [CASE.W / 2 + 0.004, 0, CASE.drop - 0.004], turn: [0, -90, 0] } },
  spots: () => ({ foot: [0, 0, CASE.drop], up: [0, 0, -1] }),
});

reg({
  id: 'purse',
  label: 'Coin purse',
  about: 'A small leather purse drawn shut with a cord, heavy with coin: it lies on the open fingers, its neck up. `Give`, `Take` (preferred).',
  kind: 'token',
  ...filed('prehistoric ancient medieval-steam wasteland'),
  channels: { main: { label: 'Leather', color: '#6b452a', kind: 'leather' }, trim: { label: 'Cord', color: '#c9a86a', kind: 'straw' } },
  grip: 'item',
  wide: true,
  build({ m, sk, worn }) {
    // (as the apple: what is handed over has its top along the grip's +X, which the giving hand holds upward)
    const at = xf([-0.012, 0, 0.034], [0, 0, -90 * DEG]);
    lathe(m('main'), [[0, -0.008], [0.03, -0.006], [0.043, 0.012], [0.04, 0.034], [0.02, 0.052], [0.012, 0.058], [0.022, 0.074], [0.016, 0.076], [0, 0.064]], at, sk, { cols: 10, warp: (q, a) => void (q.y > 0.05 && ((q.x *= 1 + 0.25 * Math.sin(a * 5)), (q.z *= 1 + 0.25 * Math.sin(a * 5)))) });
    lathe(m('trim'), [[0.013, 0.054], [0.016, 0.057], [0.013, 0.06]], at, sk, { cols: 8 });
    if (worn < 3) for (const s of [-1, 1]) sweep(m('trim'), [new Vector3(0.014, 0.057, 0), new Vector3(0.03, 0.05, s * 0.012), new Vector3(0.036, 0.03, s * 0.016)].map((p) => p.applyMatrix4(at)), 0.0016, sk, { cols: 4, caps: true });
  },
});

/** The banner, along its pole from the fist: its foot, how much of that is in the ground where it stands, the bar the cloth hangs from, and how far that comes down. */
export const BANNER = { foot: 0.7, in: 0.2, bar: 1.36, drop: 0.768 };
reg({
  id: 'banner',
  label: 'Banner',
  about: 'A standard on a pole 2.2 m long with a spear point: a cloth of two colours hangs from a cross bar, its lower edge cut in three tails. The fist has the pole 70 cm above its foot, and holds it up before the shoulder; the cloth moves in the wind (`blow`). `HoldTorch` (preferred), `BannerShoulder`; `BannerSet` stands it in the ground and `BannerTake` has it out again.',
  kind: 'tool',
  ...filed('ancient medieval-steam wasteland'),
  channels: { handle: { label: 'Pole', color: '#6e4a2a', kind: 'plastic' }, main: { label: 'Field', color: '#a3262a', kind: 'cloth' }, paint: { label: 'Stripe', color: '#e3c65a', kind: 'cloth' }, trim: { label: 'Point & fittings', color: '#b8923f', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.013 * hand, TOP = 1.42, W = 0.44, H = worn >= 3 ? 0.42 : 0.62;
    cyl(m('handle'), xf([0, (TOP - 0.7) / 2, 0]), r * 0.9, r, TOP + 0.7, sk, 8);
    cut(m('trim'), sk, [[0, TOP + 0.13], [0.022, TOP + 0.05], [0.008, TOP], [-0.008, TOP], [-0.022, TOP + 0.05]], 0.005, { m: xf([0, 0, 0]) });
    collar(m('trim'), sk, r + 0.003, TOP - 0.01, 0.02);
    cyl(m('handle'), xf([0, TOP - 0.06, 0], [0, 0, 90 * DEG]), 0.008, 0.008, W + 0.06, sk, 6);
    for (const s of [-1, 1]) ball(m('trim'), xf([s * (W / 2 + 0.035), TOP - 0.06, 0], [0, 0, 0], 0.012), sk, { rows: 4, cols: 6 });
    // the cloth: hung before the pole in soft folds, a stripe down its middle, three tails (two on a torn one); in strips that go down
    // in steps, for the wind to have it (`wind.ts`)
    const fold = (x: number) => 0.027 + 0.012 * Math.sin(x * 22);
    const strip = (sink: Parameters<typeof box>[0], x0: number, x1: number, y0: number, y1: number, rows: number) => {
      const mx = (x0 + x1) / 2, a = Math.atan2(fold(x1) - fold(x0), x1 - x0);
      sweep(sink, Array.from({ length: rows + 1 }, (_, i) => new Vector3(mx, lerp(y1, y0, i / rows), (fold(x0) + fold(x1)) / 2)), (): [number, number] => [0.0015, (x1 - x0) / 2 / Math.cos(a) + 0.0008], sk, { cols: 4, up: new Vector3(-Math.sin(a), 0, Math.cos(a)), caps: true });
    };
    const y1 = BANNER.bar - 0.008, y0 = y1 - H, at = [-W / 2, -0.14, -0.06, 0.06, 0.14, W / 2];
    for (let i = 0; i < 5; i++) strip(m(i === 2 ? 'paint' : 'main'), at[i], at[i + 1], y0, y1, 6);
    const w = W / 6 - 0.012;
    if (worn < 3) strip(m('paint'), -w, w, y0 - 0.14, y0, 2);
    for (const x of [-W / 3, W / 3]) strip(m('main'), x - w, x, y0 - 0.14, y0, 2), strip(m('main'), x, x + w, y0 - 0.14, y0, 2);
  },
  moves: hanging(['main', 'paint'], BANNER.bar, BANNER.drop),
  spots: () => ({ foot: [0, BANNER.in - BANNER.foot, 0], up: [0, 1, 0] }),
});

/** The binoculars: how far past the grip the eyepieces end, how far in from the barrel that is held the eyepiece of that side is, and where the middle of that eyepiece is (what `Binoculars` puts to the eye). */
export const BINOCULARS = { eye: 0.066, inset: 0.022, face: [0.022, 0.066, 0] as [number, number, number] };

reg({
  id: 'binoculars',
  label: 'Binoculars',
  about: 'Field glasses of the old stepped kind: two wide barrels 11 cm apart with the big glasses at their far ends, the eyepieces set in towards each other, a bridge with a focus wheel between. The right fist is round the right barrel, the eyepieces 7 cm out past the thumb (+Y), the other barrel at +X and the bridge on the side of -Z, which is up when they are level. `Binoculars` brings them to the eyes in both hands.',
  kind: 'tool',
  ...filed('steam-modern scifi wasteland'),
  channels: { main: { label: 'Body', color: '#2b2e33', kind: 'metal' }, wrap: { label: 'Grips', color: '#3a2a1e', kind: 'leather' }, trim: { label: 'Rings & wheel', color: '#8d9399', kind: 'metal' }, glass: { label: 'Glass', color: '#9fd0da', kind: 'glass' } },
  grip: 'handle',
  wide: true,
  build({ m, sk, worn }) {
    const E = BINOCULARS.eye, IN = BINOCULARS.inset, W = 0.11;
    for (const s of [0, 1]) {
      const x = s * W, ex = s ? W - IN : IN;
      // the barrel that is held, the step in to the eyepiece, and the eyepiece with its cup
      lathe(m('main'), [[0.024, -0.092], [0.029, -0.09], [0.029, -0.078], [0.027, -0.074], [0.027, -0.004], [0.024, 0.002], [0, 0.004]], xf([x, 0, 0]), sk, { cols: 12 });
      box(m('main'), xf([(x + ex) / 2, 0.004, 0]), [IN + 0.03, 0.016, 0.036], sk);
      lathe(m('main'), [[0.019, 0.008], [0.017, 0.012], [0.015, E - 0.02], [0.0185, E - 0.016], [0.0185, E], [0.012, E]], xf([ex, 0, 0]), sk, { cols: 10 });
      lathe(m('trim'), [[0.0292, -0.08], [0.0308, -0.079], [0.0308, -0.073], [0.0275, -0.072]], xf([x, 0, 0]), sk, { cols: 12 });
      if (worn < 3) lathe(m('wrap'), [[0.0272, -0.066], [0.0286, -0.064], [0.0286, -0.012], [0.0272, -0.01]], xf([x, 0, 0]), sk, { cols: 12 });
      // (one big glass is gone from a pair that has been through too much)
      if (!(worn >= 3 && s)) cyl(m('glass'), xf([x, -0.088, 0]), 0.0245, 0.0245, 0.002, sk, 12);
      cyl(m('glass'), xf([ex, E - 0.003, 0]), 0.012, 0.012, 0.002, sk, 10);
    }
    // the bridge between the two, the hinge pin through it and the wheel that focuses them
    // (on the side that is up when they are at the eyes, the other barrel to the left: +Z)
    box(m('main'), xf([W / 2, -0.03, 0.004]), [W - 0.05, 0.02, 0.012], sk);
    cyl(m('trim'), xf([W / 2, -0.02, 0.006]), 0.006, 0.006, 0.07, sk, 8);
    cyl(m('trim'), xf([W / 2, 0.022, 0.006]), 0.011, 0.011, 0.014, sk, 10);
  },
});

reg({
  id: 'compass',
  label: 'Compass',
  about: 'A brass pocket compass 6 cm across with its lid stood open, a needle over a marked card under the glass: it lies flat on the open palm, its face up. `ReadCompass` turns the body until the needle sits.',
  kind: 'tool',
  ...filed('renaissance-modern wasteland'),
  channels: { main: { label: 'Case', color: '#b98a35', kind: 'metal' }, face: { label: 'Card', color: '#ece4cf' }, lines: { label: 'Marks', color: '#1d1a17' }, needle: { label: 'Needle', color: '#b8322a', kind: 'metal' }, glass: { label: 'Glass', color: '#cfe0e0', kind: 'glass', opacity: 0.3 } },
  grip: 'item',
  build({ m, sk, worn }) {
    // (a drum whose face is to +Z, out of the palm: the lathes are turned about that line)
    const D = xf([0.012, 0, -0.006], [90 * DEG, 0, 0]), R = 0.03, put = (p: [number, number, number], r: [number, number, number] = [0, 0, 0]) => D.clone().multiply(xf(p, r));
    lathe(m('main'), [[0, 0], [R - 0.002, 0], [R, 0.002], [R, 0.014], [R - 0.003, 0.0155], [R - 0.003, 0.006], [0, 0.006]], D, sk, { cols: 14 });
    cyl(m('face'), put([0, 0.0066, 0]), R - 0.0035, R - 0.0035, 0.001, sk, 14);
    for (let i = 0; i < 8; i++) box(m('lines'), put([0, 0.0074, 0], [0, (i * TAU) / 8, 0]).multiply(xf([R - 0.008, 0, 0])), [i % 2 ? 0.004 : 0.007, 0.0006, 0.0014], sk);
    // the needle: off north in one that has been knocked about
    box(m('needle'), put([0, 0.0092, 0], [0, worn >= 2 ? 0.9 : 0.35, 0]), [0.004, 0.0008, 0.04], sk);
    cyl(m('main'), put([0, 0.0094, 0]), 0.003, 0.003, 0.002, sk, 6);
    if (worn < 3) cyl(m('glass'), put([0, 0.0135, 0]), R - 0.0035, R - 0.0035, 0.0008, sk, 14);
    // the lid, stood open on its hinge at the side away from the wrist, and the ring it hangs by
    cyl(m('main'), put([R + 0.0035, 0.014 + R, 0], [0, 0, 90 * DEG]), R, R, 0.003, sk, 14);
    cyl(m('main'), put([R + 0.001, 0.014, 0], [90 * DEG, 0, 0]), 0.003, 0.003, 0.03, sk, 6);
    sweep(m('main'), Array.from({ length: 10 }, (_, i) => new Vector3(-R - 0.008 + 0.008 * Math.cos((i / 10) * TAU), 0.008, 0.008 * Math.sin((i / 10) * TAU)).applyMatrix4(D)), 0.0014, sk, { closed: true, cols: 4 });
  },
});

reg({
  id: 'sunsymbol',
  label: 'Holy symbol',
  about: 'A rayed disc of brass on a short handle, a stone at its middle, its face to +Z and 13 cm out past the thumb: held up before a congregation, a grave or something that should not be there. `HoldTorch`.',
  kind: 'token',
  ...filed('ancient medieval renaissance'),
  channels: { main: { label: 'Brass', color: '#c9a44a', kind: 'metal' }, handle: { label: 'Handle', color: '#4a2f22', kind: 'leather' }, glow: { label: 'Stone', color: '#ffe9a0', kind: 'glass' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const g = 0.012 * hand, C = 0.135, R = 0.034, D = xf([0, C, 0], [90 * DEG, 0, 0]);
    lathe(m('handle'), [[0, -0.075], [g * 0.9, -0.07], [g, -0.03], [g * 0.9, 0.03], [g * 0.6, 0.05]], new Matrix4(), sk, { cols: 8 });
    lathe(m('main'), [[g * 0.6, 0.048], [g * 0.9, 0.052], [0.005, 0.062], [0.005, C - R]], new Matrix4(), sk, { cols: 8 });
    lathe(m('main'), [[0, -0.005], [R * 0.8, -0.005], [R, 0], [R * 0.8, 0.005], [0.012, 0.007]], D, sk, { cols: 16 });
    // the rays, long and short by turns (one broken off a symbol that has seen use)
    for (let i = 0; i < 12; i++) {
      if (worn >= 2 && i === 2) continue;
      const a = (i / 12) * TAU, len = i % 2 ? 0.02 : 0.034;
      box(m('main'), xf([Math.cos(a) * (R + len / 2), C + Math.sin(a) * (R + len / 2), 0], [0, 0, a - 90 * DEG]), [0.008, len, 0.004], sk);
    }
    ball(m('glow'), xf([0, C, 0.006], [0, 0, 0], [0.012, 0.012, 0.006]), sk, { rows: 4, cols: 8 });
  },
});

reg({
  id: 'skull',
  label: 'Skull',
  about: 'A human skull without its jaw, held up from below on the fist: its face to +Z and 10 cm out past the thumb, the sockets dark (a crack across the crown and teeth missing on an old one). `Examine`.',
  kind: 'token',
  channels: { main: { label: 'Bone', color: '#e3dcc4', kind: 'plastic' }, dark: { label: 'Sockets', color: '#1c1814', kind: 'felt' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    const C = 0.105;
    // the brain case, the cheeks and the upper jaw under them
    ball(m('main'), xf([0, C + 0.012, -0.012], [0, 0, 0], [0.066, 0.064, 0.082]), sk, { rows: 8, cols: 12 });
    ball(m('main'), xf([0, C - 0.03, 0.036], [0, 0, 0], [0.05, 0.04, 0.038]), sk, { rows: 6, cols: 10 });
    box(m('main'), xf([0, C - 0.066, 0.05]), [0.05, 0.026, 0.034], sk);
    for (const s of [-1, 1]) {
      ball(m('dark'), xf([s * 0.024, C - 0.012, 0.062], [0, 0, 0], [0.016, 0.015, 0.01]), sk, { rows: 4, cols: 8 });
      ball(m('main'), xf([s * 0.047, C - 0.034, 0.03], [0, 0, 0], [0.01, 0.012, 0.03]), sk, { rows: 3, cols: 6 });
    }
    ball(m('dark'), xf([0, C - 0.04, 0.073], [0, 0, 0], [0.007, 0.012, 0.005]), sk, { rows: 3, cols: 6 });
    // the teeth: a row of them, with gaps on an old one
    for (let i = 0; i < 7; i++) if (!(worn >= 2 && (i === 1 || i === 4))) box(m('main'), xf([(i - 3) * 0.0068, C - 0.083, 0.063]), [0.0056, 0.01, 0.006], sk);
    box(m('dark'), xf([0, C - 0.0765, 0.0672]), [0.046, 0.0016, 0.0012], sk);
    if (worn >= 2) box(m('dark'), xf([0.014, C + 0.07, 0.02], [0.5, 0.4, 0.3]), [0.0016, 0.012, 0.06], sk);
  },
});

reg({
  id: 'chalice',
  label: 'Chalice',
  about: 'A wide cup of gilt metal on a knopped stem and a broad foot, four stones round the knop, held round its cup as the `goblet` is, its mouth up at the same height: an altar, a high table, a prize. `Drink`.',
  kind: 'vessel',
  ...filed('ancient medieval-sail'),
  channels: { main: { label: 'Chalice', color: '#d4b04a', kind: 'metal' }, rim: { label: 'Bands', color: '#8f6f24', kind: 'metal' }, glow: { label: 'Stones', color: '#b8203a', kind: 'glass' }, drink: { label: 'Drink', color: '#5a1626', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const k = clamp(hand, 0.88, 1.1), at = xf([0, 0, 0], [0, 0, 0], [k, 1, k]);
    lathe(m('main'), [[0, -0.135], [0.042, -0.135], [0.04, -0.127], [0.01, -0.112], [0.007, -0.094], [0.017, -0.082], [0.007, -0.07], [0.008, -0.05], [0.024, -0.038], [0.035, 0], [0.042, 0.052], [0.0395, 0.052], [0.032, -0.026], [0, -0.032]], at, sk, { cols: 14, warp: worn >= 3 ? (q, a) => void (q.x *= 1 - 0.1 * Math.max(0, Math.cos(a - 1))) : undefined });
    sweep(m('rim'), ring(0.053, 0.041 * k, 14), 0.0026, sk, { closed: true, cols: 5 });
    sweep(m('rim'), ring(-0.128, 0.041 * k, 14), 0.003, sk, { closed: true, cols: 5 });
    // the stones round the knop (one gone from a chalice that has been pawned and bought back)
    for (let i = 0; i < 4; i++) if (!(worn >= 2 && i === 1)) ball(m('glow'), xf([Math.cos(i * 90 * DEG + 0.6) * 0.016 * k, -0.082, Math.sin(i * 90 * DEG + 0.6) * 0.016 * k], [0, 0, 0], 0.0055), sk, { rows: 4, cols: 6 });
    lathe(m('drink'), [[0.0375, 0.03], [0, 0.03]], at, sk, { cols: 14 });
  },
  spots: () => ({ foot: [0, -0.135, 0], up: [0, 1, 0], mouth: [0, 0.053, 0] }),
});

reg({
  id: 'sceptre',
  label: 'Sceptre',
  about: 'A rod of office 60 cm long: a turned shaft with three bands, a pommel under the fist, and a great stone at its head in four claws under a bud of metal, 44 cm out past the thumb. `HoldTorch`.',
  kind: 'token',
  ...filed('ancient medieval-sail'),
  channels: { main: { label: 'Shaft & claws', color: '#d4b04a', kind: 'metal' }, grip: { label: 'Grip', color: '#5a1626', kind: 'cloth' }, glow: { label: 'Stone', color: '#3a6fd8', kind: 'glass' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const g = 0.011 * hand, H = 0.44;
    lathe(m('main'), [[0, -0.115], [0.016, -0.105], [0.016, -0.09], [g * 0.8, -0.078]], new Matrix4(), sk, { cols: 8 });
    lathe(m('grip'), [[g * 0.8, -0.078], [g, -0.03], [g * 0.9, 0.05]], new Matrix4(), sk, { cols: 8 });
    lathe(m('main'), [[g * 0.9, 0.05], [0.014, 0.058], [0.008, 0.068], [0.0075, H - 0.05], [0.014, H - 0.04], [0.019, H - 0.02]], new Matrix4(), sk, { cols: 8 });
    for (const y of [0.16, 0.26]) collar(m('main'), sk, 0.0105, y, 0.012);
    ball(m('glow'), xf([0, H, 0], [0, 0, 0], [0.024, 0.027, 0.024]), sk, { rows: 6, cols: 8 });
    // four claws up round the stone (three on one that has been dropped), and the bud over it
    for (let i = 0; i < 4; i++) {
      if (worn >= 2 && i === 3) continue;
      const a = i * 90 * DEG + 0.4;
      box(m('main'), xf([Math.cos(a) * 0.0235, H - 0.002, Math.sin(a) * 0.0235], [0, -a, 0.12]), [0.004, 0.04, 0.007], sk);
    }
    if (worn < 3) lathe(m('main'), [[0.009, H + 0.024], [0.012, H + 0.034], [0.006, H + 0.048], [0, H + 0.056]], new Matrix4(), sk, { cols: 8 });
  },
});

reg({
  id: 'flag',
  label: 'Flag',
  about: 'A flag on a staff 1.7 m long with a ball at its top: a cloth 56 cm by 36 flying to one side in soft folds, a band of a second colour along its middle. The fist has the staff 55 cm above its foot and holds it up before the shoulder. `HoldTorch`.',
  kind: 'tool',
  channels: { handle: { label: 'Staff', color: '#6e4a2a', kind: 'plastic' }, main: { label: 'Field', color: '#2f5fa8', kind: 'cloth' }, paint: { label: 'Band', color: '#f0ead6', kind: 'cloth' }, trim: { label: 'Ball', color: '#b8923f', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.012 * hand, TOP = 1.15, W = worn >= 3 ? 0.4 : 0.56, H = 0.36;
    cyl(m('handle'), xf([0, (TOP - 0.55) / 2, 0]), r * 0.9, r, TOP + 0.55, sk, 8);
    ball(m('trim'), xf([0, TOP + 0.016, 0], [0, 0, 0], 0.02), sk, { rows: 5, cols: 8 });
    // the cloth: in folds that deepen away from the staff, the far edge hanging a little
    const fold = (x: number) => 0.05 * x * Math.sin(x * 15);
    const droop = (x: number) => -0.16 * x * x;
    const strip = (sink: Parameters<typeof box>[0], y0: number, y1: number, lift = 0) => {
      const n = 10;
      for (let i = 0; i < n; i++) {
        const a = r + (W * i) / n, b = r + (W * (i + 1)) / n, mx = (a + b) / 2;
        // a torn flag has lost a bite out of its fly
        if (worn >= 3 && i === n - 1 && y0 < TOP - 0.2) continue;
        box(sink, xf([mx, (y0 + y1) / 2 + droop(mx), fold(mx) + lift], [0, Math.atan2(fold(a) - fold(b), b - a), Math.atan2(droop(b) - droop(a), b - a)]), [b - a + 0.003, y1 - y0, 0.003], sk);
      }
    };
    const y1 = TOP - 0.01, y0 = y1 - H;
    strip(m('main'), y0, y1);
    for (const side of [-1, 1]) strip(m('paint'), y0 + H * 0.38, y1 - H * 0.38, side * 0.0022);
  },
});

reg({
  id: 'orb',
  label: 'Crystal ball',
  about: 'A ball of clear crystal 9 cm across in a low brass ring with three feet, on the open hand: a fortune teller\'s table, a wizard\'s shelf, the thing the thieves came for. `Give`, `Take`.',
  kind: 'token',
  ...filed('ancient medieval-machine'),
  channels: { main: { label: 'Crystal', color: '#a9d6ea', kind: 'glass' }, trim: { label: 'Ring & feet', color: '#b8923f', kind: 'metal' }, glow: { label: 'What is in it', color: '#f2f6ff', kind: 'glow' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = onPalm(), R = 0.045, H = R + 0.003;
    ball(m('main'), lie.clone().multiply(xf([0, 0, H], [0, 0, 0], R)), sk, { rows: 8, cols: 12 });
    // the ring it sits in, flat on the palm, and its three feet
    sweep(m('trim'), ring(0, 0.031, 12).map((p) => new Vector3(p.x, p.z, 0.013).applyMatrix4(lie)), 0.004, sk, { closed: true, cols: 5 });
    for (let i = 0; i < 3; i++) ball(m('trim'), lie.clone().multiply(xf([Math.cos(i * 120 * DEG) * 0.031, Math.sin(i * 120 * DEG) * 0.031, 0.005], [0, 0, 0], 0.006)), sk, { rows: 4, cols: 6 });
    // what swims in it: a wisp near the top (a crack instead across one that was dropped)
    if (worn < 3) for (const [dx, dy, s] of [[0.012, 0.01, 0.011], [-0.008, 0.016, 0.007], [0.002, -0.014, 0.006]] as const) ball(m('glow'), lie.clone().multiply(xf([dx, dy, H + R * 0.93], [0, 0, 0], [s, s * 0.6, 0.003])), sk, { rows: 3, cols: 6 });
    else box(m('trim'), lie.clone().multiply(xf([0, 0, H + R * 0.86], [0, 0, 0.6])), [0.05, 0.0014, 0.006], sk);
  },
});

reg({
  id: 'handcuffs',
  label: 'Handcuffs',
  about: 'A pair of steel handcuffs lying on the open hand: two rings, each with its lock, joined by three links of chain. `Cuff` (preferred), `Give`, `Take`.',
  kind: 'tool',
  ...filed('modern scifi'),
  channels: { main: { label: 'Steel', color: '#aab0b6', kind: 'metal' }, trim: { label: 'Locks', color: '#5d6166', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = onPalm(), R = 0.031, Z = 0.005;
    for (const s of [-1, 1]) {
      const cy = s * 0.047;
      // one ring stands open on a pair that has been forced
      const pts = ring(0, R, 14).map((p) => new Vector3(p.x, cy + p.z, Z).applyMatrix4(lie));
      sweep(m('main'), worn >= 3 && s > 0 ? pts.slice(0, 11) : pts, 0.0032, sk, { closed: !(worn >= 3 && s > 0), cols: 5 });
      box(m('trim'), lie.clone().multiply(xf([0, cy - s * R, Z])), [0.024, 0.014, 0.009], sk);
    }
    for (let i = -1; i <= 1; i++) sweep(m('main'), ring(0, 0.0058, 6).map((p) => (i === 0 ? new Vector3(0, p.x * 1.4, Z + p.z) : new Vector3(p.z, i * 0.0085 + p.x * 1.4, Z)).applyMatrix4(lie)), 0.0013, sk, { closed: true, cols: 4 });
  },
});

reg({
  id: 'dice',
  label: 'Dice',
  about: 'Two bone dice of 17 mm on the open hand, their pips drilled and blacked. `Throw`, `Give`, `Take`.',
  kind: 'token',
  channels: { main: { label: 'Dice', color: '#e8dfc8', kind: 'plastic' }, trim: { label: 'Pips', color: '#1d1b1a', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = onPalm(), S = 0.017;
    const die = (x: number, y: number, turn: number, top: [number, number][]) => {
      const at = lie.clone().multiply(xf([x, y, S / 2], [0, 0, turn]));
      box(m('main'), at, [S, S, S], sk);
      for (const [u, v] of top) cyl(m('trim'), at.clone().multiply(xf([u * S * 0.27, v * S * 0.27, S / 2], [90 * DEG, 0, 0])), 0.0016, 0.0016, 0.0008, sk, 6);
      // the faces that show from the side: a two and a one
      for (const d of [-1, 1]) cyl(m('trim'), at.clone().multiply(xf([d * S * 0.25, -S / 2, d * S * 0.22], [0, 0, 0])), 0.0016, 0.0016, 0.0008, sk, 6);
      cyl(m('trim'), at.clone().multiply(xf([S / 2, 0, 0], [0, 0, 90 * DEG])), 0.0016, 0.0016, 0.0008, sk, 6);
    };
    die(-0.012, 0.004, 0.3, [[-1, -1], [0, 0], [1, 1], [-1, 1], [1, -1]]);
    // (an old pair has lost one of the two)
    if (worn < 3) die(0.014, -0.008, -0.5, [[-1, -1], [0, 0], [1, 1]]);
  },
});

reg({
  id: 'pocketwatch',
  label: 'Pocket watch',
  about: 'A watch in a round gilt case on the open hand, its white dial up with two black hands, the winding crown and its ring towards the fingers and a few links of chain trailing to the wrist (the glass gone and one hand left when old). `Give`, `Take`.',
  kind: 'device',
  ...filed('sail-modern wasteland'),
  channels: { main: { label: 'Case & chain', color: '#c9a44a', kind: 'metal' }, trim: { label: 'Dial', color: '#f1ece0', kind: 'plastic' }, hands: { label: 'Hands', color: '#1d1b1a', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = onPalm(), R = 0.024, up = (x: number, y: number, z: number, turn = 0) => lie.clone().multiply(xf([x, y, z], [90 * DEG, 0, 0])).multiply(xf([0, 0, 0], [0, turn, 0]));
    lathe(m('main'), [[0, 0], [R - 0.003, 0], [R, 0.003], [R, 0.008], [R - 0.002, 0.0105], [R - 0.004, 0.0105], [R - 0.004, 0.009], [0, 0.009]], up(0, 0, 0), sk, { cols: 16 });
    cyl(m('trim'), up(0, 0, 0.0092), R - 0.0045, R - 0.0045, 0.0008, sk, 14);
    // the hands at ten past ten, the crown and the ring the chain is on
    box(m('hands'), up(0, 0, 0.0102, 60 * DEG).multiply(xf([0, 0, 0.006])), [0.0016, 0.0006, 0.012], sk);
    if (worn < 3) box(m('hands'), up(0, 0, 0.0102, -60 * DEG).multiply(xf([0, 0, 0.0085])), [0.0014, 0.0006, 0.017], sk);
    cyl(m('main'), lie.clone().multiply(xf([0, R + 0.004, 0.0055])), 0.0035, 0.0035, 0.008, sk, 8);
    sweep(m('main'), ring(0, 0.0065, 10).map((q) => new Vector3(q.x, q.z + R + 0.014, 0.0055).applyMatrix4(lie)), 0.0011, sk, { closed: true, cols: 4 });
    const chain = [[0.004, R + 0.02, 0.004], [0.02, R + 0.012, 0.002], [0.03, R - 0.012, 0.0016], [0.032, -0.012, 0.0016], [0.026, -0.036, 0.0016], [0.012, -0.056, 0.0016]].map(([x, y, z]) => new Vector3(x, y, z).applyMatrix4(lie));
    sweep(m('main'), chain, 0.0014, sk, { cols: 4, caps: true });
  },
});

reg({
  id: 'cards',
  label: 'Deck of cards',
  about: 'A deck of playing cards squared up on the open hand, the top card turned a little and face up with one red pip (a thin and dog-eared deck when old). `Give`, `Take`.',
  kind: 'toy',
  channels: { main: { label: 'Cards', color: '#efe9d8', kind: 'plastic' }, back: { label: 'Backs', color: '#2f4a7a', kind: 'plastic' }, trim: { label: 'Pip', color: '#b02a2a', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = onPalm(), W = 0.058, H = 0.088, T = worn >= 2 ? 0.009 : 0.016;
    box(m('main'), lie.clone().multiply(xf([0, 0, T / 2])), [W, H, T], sk);
    box(m('back'), lie.clone().multiply(xf([0, 0, 0.0004])), [W + 0.0008, H + 0.0008, 0.0008], sk);
    const top = lie.clone().multiply(xf([0.004, 0.003, T + 0.0006], [0, 0, 0.22]));
    box(m('main'), top, [W, H, 0.0008], sk);
    // a diamond in the middle and a small one in two corners
    const pip = (x: number, y: number, s: number) => box(m('trim'), top.clone().multiply(xf([x, y, 0.0006], [0, 0, 45 * DEG])), [s, s, 0.0004], sk);
    pip(0, 0, 0.013);
    pip(-W / 2 + 0.009, H / 2 - 0.011, 0.005);
    pip(W / 2 - 0.009, -H / 2 + 0.011, 0.005);
  },
});

reg({
  id: 'badge',
  label: 'Badge and papers',
  about: 'A leather wallet open on the hand: a metal shield with a boss in its upper half, a card with a few lines on it in the lower (the card gone when old). Shown at a door, a gate, a cordon. `Give`, `Take`.',
  kind: 'token',
  ...filed('steam-modern scifi wasteland'),
  channels: { main: { label: 'Wallet', color: '#2a2320', kind: 'leather' }, metal: { label: 'Shield', color: '#c9a44a', kind: 'metal' }, trim: { label: 'Card', color: '#e9e4d6', kind: 'plastic' }, ink: { label: 'Print', color: '#2f3a52', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = onPalm(), W = 0.074, H = 0.118;
    box(m('main'), lie.clone().multiply(xf([0, 0, 0.003])), [W, H, 0.006], sk);
    // the fold across its middle
    box(m('main'), lie.clone().multiply(xf([0, 0, 0.0066])), [W, 0.004, 0.0016], sk);
    const sh: [number, number][] = [[-0.021, 0.022], [-0.008, 0.019], [0, 0.026], [0.008, 0.019], [0.021, 0.022], [0.021, 0.002], [0.013, -0.016], [0, -0.025], [-0.013, -0.016], [-0.021, 0.002]];
    cut(m('metal'), sk, sh, 0.003, { m: lie.clone().multiply(xf([0, 0.03, 0.0075])) });
    cyl(m('metal'), lie.clone().multiply(xf([0, 0.031, 0.0095], [90 * DEG, 0, 0])), 0.008, 0.008, 0.002, sk, 10);
    if (worn < 3) {
      box(m('trim'), lie.clone().multiply(xf([0, -0.03, 0.0064])), [W - 0.014, 0.04, 0.0008], sk);
      box(m('ink'), lie.clone().multiply(xf([-0.018, -0.03, 0.007])), [0.018, 0.024, 0.0004], sk);
      for (const y of [-0.022, -0.03, -0.038]) box(m('ink'), lie.clone().multiply(xf([0.012, y, 0.007])), [0.026, 0.0022, 0.0004], sk);
    }
  },
});

reg({
  id: 'tray',
  label: 'Tray',
  about: 'A round serving tray 34 cm across, flat on the open hand with the palm under its middle: a rim, a bottle and two glasses standing on it (one glass when old, none when worn out). `CarryTray`.',
  kind: 'load',
  channels: { main: { label: 'Tray', color: '#b9bcc0', kind: 'metal' }, glass: { label: 'Bottle & glasses', color: '#5a8a6a', kind: 'glass' }, trim: { label: 'Label & stopper', color: '#e6dcc0' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = onPalm(), R = 0.17, up = (x: number, y: number, z: number) => lie.clone().multiply(xf([x, y, z], [90 * DEG, 0, 0]));
    lathe(m('main'), [[0, 0], [R - 0.012, 0], [R, 0.006], [R + 0.004, 0.014], [R + 0.001, 0.015], [R - 0.004, 0.008], [R - 0.014, 0.004], [0, 0.004]], up(0, 0, 0), sk, { cols: 20 });
    // a bottle off the middle, and the glasses beside it
    lathe(m('glass'), [[0, 0], [0.03, 0], [0.032, 0.01], [0.032, 0.11], [0.022, 0.14], [0.011, 0.16], [0.011, 0.2], [0, 0.2]], up(-0.05, 0.03, 0.004), sk, { cols: 10 });
    lathe(m('trim'), [[0.0328, 0.04], [0.0335, 0.041], [0.0335, 0.09], [0.0328, 0.091]], up(-0.05, 0.03, 0.004), sk, { cols: 10 });
    cyl(m('trim'), up(-0.05, 0.03, 0.208), 0.009, 0.008, 0.016, sk, 8);
    const glass = (x: number, y: number) => lathe(m('glass'), [[0, 0], [0.022, 0], [0.023, 0.003], [0.004, 0.01], [0.004, 0.05], [0.026, 0.075], [0.03, 0.11], [0.028, 0.11], [0.024, 0.078], [0, 0.056]], up(x, y, 0.004), sk, { cols: 10 });
    if (worn < 3) glass(0.06, 0.05);
    if (worn < 2) glass(0.045, -0.06);
  },
});

reg({
  id: 'horn',
  label: 'Signal horn',
  about: 'A horn to blow: the fist round it below the mouthpiece, which is 9 cm out past the thumb, the horn running on through the hand and curving up to a wide mouth bound with a metal ring (the ring gone and the mouth chipped when old). `BlowHorn`.',
  kind: 'tool',
  ...filed('prehistoric ancient medieval-steam wasteland'),
  channels: { main: { label: 'Horn', color: '#cdbf9c', kind: 'plastic' }, trim: { label: 'Mouthpiece & rings', color: '#b8923f', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const k = clamp(hand, 0.9, 1.1);
    const line = [[0, 0.075], [0, 0.02], [0, -0.05], [-0.018, -0.13], [-0.065, -0.2], [-0.14, -0.25], [-0.2, -0.265]].map(([z, y]) => new Vector3(0, y, z));
    sweep(m('main'), line, (f) => (0.008 + 0.04 * Math.pow(f, 1.7)) * (f < 0.4 ? k : 1), sk, { cols: 10 });
    sweep(m('trim'), [new Vector3(0, 0.092, 0), new Vector3(0, 0.072, 0)], (f) => 0.0075 + 0.003 * (1 - f), sk, { cols: 8, caps: true });
    if (worn < 2) sweep(m('trim'), [line[6].clone().add(new Vector3(0, 0.001, 0.006)), line[6].clone().add(new Vector3(0, -0.001, -0.004))], 0.05, sk, { cols: 12 });
    if (worn < 3) sweep(m('trim'), [new Vector3(0, -0.118, -0.012), new Vector3(0, -0.132, -0.02)], 0.0225, sk, { cols: 10 });
  },
});

reg({
  id: 'pipe',
  label: 'Pipe',
  about: 'A wooden pipe to play, 34 cm long: the right fist low on it, the mouthpiece 20 cm out past the thumb, six finger holes down its front and a band at each end (cracked at the foot when old). `PlayPipe`.',
  kind: 'toy',
  channels: { main: { label: 'Wood', color: '#8a5a32' }, trim: { label: 'Bands & holes', color: '#2a1c12' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    lathe(m('main'), [[0, -0.14], [0.012, -0.14], [0.0105, -0.12], [0.009, 0.16], [0.0075, 0.185], [0.0055, 0.2], [0, 0.2]], FLAT, sk, { cols: 8 });
    for (const y of worn >= 3 ? [0.158] : [-0.128, 0.158]) cyl(m('trim'), xf([0, y, 0]), 0.0118, 0.0118, 0.01, sk, 8);
    for (let i = 0; i < 6; i++) cyl(m('trim'), xf([0, -0.09 + i * 0.036 + (i > 2 ? 0.012 : 0), 0.0092], [90 * DEG, 0, 0]), 0.003, 0.003, 0.0016, sk, 6);
  },
});

/** The hand drum: how far above the fist the middle of its skin is, and its radius. */
export const HANDDRUM = { mid: 0.2, r: 0.14 };

reg({
  id: 'handdrum',
  label: 'Hand drum',
  about: 'A shallow drum on a short handle for the left fist: a hoop 28 cm across and 6 cm deep standing above the fist (+Y), a skin laced over it and painted with a ring, its face to the grip\'s -X, which is towards the palm of a left hand, where the right hand beats it (the skin split when old). `Drum`.',
  kind: 'toy',
  ...filed('prehistoric ancient medieval-steam wasteland'),
  channels: { main: { label: 'Hoop & handle', color: '#7a4e2c', kind: 'plastic' }, skin: { label: 'Skin', color: '#e2d3ad', kind: 'leather' }, trim: { label: 'Lacing & paint', color: '#9a3324', kind: 'leather' } },
  grip: 'handle',
  wide: true,
  build({ m, sk, hand, worn }) {
    const R = HANDDRUM.r, at = xf([0, HANDDRUM.mid, 0], [0, 0, 90 * DEG]), k = clamp(hand, 0.9, 1.1);
    lathe(m('main'), [[R - 0.008, 0.028], [R - 0.008, -0.03], [R, -0.03], [R, 0.012]], at, sk, { cols: 18 });
    // the skin over the hoop and a little down its side; a split one has lost a piece at the edge
    const arc = worn >= 3 ? { arc: [0.7, 6.0] as [number, number] } : {};
    lathe(m('skin'), [[R + 0.002, 0.01], [R + 0.002, 0.027], [R - 0.004, 0.031], [0, 0.031]], at, sk, { cols: 18, ...arc });
    lathe(m('skin'), [[0, 0.028], [R - 0.008, 0.028]], at, sk, { cols: 18, ...arc });
    lathe(m('trim'), [[R + 0.003, 0.004], [R + 0.0065, 0.006], [R + 0.0065, 0.014], [R + 0.003, 0.016]], at, sk, { cols: 18 });
    if (worn < 2) lathe(m('trim'), [[0.066, 0.0322], [0.05, 0.0322]], at, sk, { cols: 14 });
    for (let i = 0; i < 9; i++) {
      // the lacing: thongs from the edge of the skin back over the hoop
      const a = (i / 9) * TAU + 0.2, c = Math.cos(a), s = Math.sin(a);
      sweep(m('trim'), [new Vector3(-0.012, HANDDRUM.mid + (R + 0.004) * c, (R + 0.004) * s), new Vector3(0.03, HANDDRUM.mid + (R + 0.003) * Math.cos(a + 0.18), (R + 0.003) * Math.sin(a + 0.18))], 0.0022, sk, { cols: 4 });
    }
    sweep(m('main'), [new Vector3(0, -0.055, 0), new Vector3(0, HANDDRUM.mid - R + 0.006, 0)], (f) => 0.0125 * (f < 0.55 ? k : 1), sk, { cols: 8, caps: true });
  },
});

/** The hand scales: how far under the fist the beam and the pans hang, and how far out along the beam each pan is. */
export const SCALES = { beam: -0.07, pan: -0.27, arm: 0.11 };

reg({
  id: 'scales',
  label: 'Hand scales',
  about: 'A merchant\'s balance to hold up: a stirrup in the fist, a beam 22 cm long under it and a shallow pan hung by three chains from each end, the pans 27 cm below the fist at the grip\'s +X and -X (a chain broken and its pan tipped when old). `Weigh`.',
  kind: 'tool',
  ...filed('ancient medieval-steam wasteland'),
  channels: { main: { label: 'Beam & pans', color: '#b8923f', kind: 'metal' }, trim: { label: 'Chains', color: '#6e5a2e', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    const B = SCALES.beam, A = SCALES.arm, P = SCALES.pan;
    sweep(m('main'), [new Vector3(0, 0.035, 0), new Vector3(0, B, 0)], 0.0045, sk, { cols: 6, caps: true });
    sweep(m('main'), [new Vector3(-A, B, 0), new Vector3(0, B, 0), new Vector3(A, B, 0)], (f) => 0.003 + 0.0035 * Math.sin(Math.PI * f), sk, { cols: 6, caps: true });
    for (const s of [-1, 1]) {
      const x = s * A, tipped = worn >= 3 && s > 0;
      lathe(m('main'), [[0, -0.012], [0.03, -0.01], [0.052, 0.001], [0.049, 0.003], [0.03, -0.006], [0, -0.008]], xf([x, P, 0], [0, 0, tipped ? 0.5 : 0]), sk, { cols: 12 });
      for (let i = 0; i < 3; i++) {
        if (tipped && i === 0) continue;
        const a = (i * TAU) / 3 + 0.5;
        sweep(m('trim'), [new Vector3(x, B - 0.003, 0), new Vector3(x + 0.048 * Math.cos(a), P + 0.002, 0.048 * Math.sin(a))], 0.0017, sk, { cols: 3 });
      }
    }
  },
});

reg({
  id: 'fan',
  label: 'Folding fan',
  about: 'A folding fan held open: eleven thin sticks from a rivet at the top of the fist, and a paper leaf with a painted band spread over them in a wide arc 23 cm high, flat in the plane of the grip\'s +Y and +Z with its face to +X (a stick gone and the leaf torn away at one side when old). `FanSelf`.',
  kind: 'tool',
  ...filed('ancient medieval-modern'),
  channels: { main: { label: 'Sticks', color: '#3a2a1e', kind: 'plastic' }, leaf: { label: 'Leaf', color: '#e9dfc6', kind: 'cloth' }, trim: { label: 'Painted band', color: '#b33a32', kind: 'cloth' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    const R0 = 0.1, R1 = 0.23, SPAN = 72 * DEG, N = 11, PY = 0.03;
    const at = (r: number, a: number, w = 0): [number, number] => [r * Math.sin(a) + w * Math.cos(a), PY + r * Math.cos(a) - w * Math.sin(a)];
    const sector = (r0: number, r1: number, a0: number, a1: number): [number, number][] => {
      const pts: [number, number][] = [];
      for (let i = 0; i <= 12; i++) pts.push(at(r1, a0 + ((a1 - a0) * i) / 12));
      for (let i = 12; i >= 0; i--) pts.push(at(r0, a0 + ((a1 - a0) * i) / 12));
      return pts;
    };
    const end = worn >= 3 ? SPAN * 0.5 : SPAN;
    cut(m('leaf'), sk, sector(R0, R1, -SPAN, end), 0.0016, { m: EDGE });
    if (worn < 2) cut(m('trim'), sk, sector(R1 - 0.055, R1 - 0.03, -SPAN, end), 0.0024, { m: EDGE });
    for (let i = 0; i < N; i++) {
      if (worn >= 3 && i === N - 3) continue;
      const a = -SPAN + (2 * SPAN * i) / (N - 1), guard = i === 0 || i === N - 1, r = guard ? R1 : R0 + 0.035, w = guard ? 0.0048 : 0.003;
      cut(m('main'), sk, [at(-0.03, a, -w), at(-0.03, a, w), at(r, a, w), at(r, a, -w)], 0.002, { m: EDGE, z: -0.0018 });
    }
    // the ends of the sticks in the fist, and the rivet they turn on
    rod(m('main'), sk, 0.0085, -0.06, PY - 0.02, { flat: 0.6 });
    ball(m('trim'), xf([0, PY, 0], [0, 0, 0], [0.0045, 0.005, 0.005]), sk, { rows: 4, cols: 6 });
  },
});

/** A fiddle from the fist on its neck: how far towards the chin the strings are bowed and how far off the neck's line they are there, how far the end under the jaw is, and how far off its stick the hair of the bow is. */
export const FIDDLE = { bowed: 0.25, string: 0.032, chin: 0.42, hair: 0.016 };

reg({
  id: 'fiddle',
  label: 'Fiddle',
  about: 'A fiddle of four strings, 55 cm from scroll to tail: the left fist round its neck, the scroll and pegs out past the thumb (+Y), the waisted body down past the little finger with its end 42 cm away under the jaw, the belly and the strings to the knuckles (+Z) (a string gone when old). `Fiddle`, with the `fiddlebow`.',
  kind: 'tool',
  ...filed('renaissance-modern'),
  channels: { main: { label: 'Body & neck', color: '#7a4526', kind: 'plastic' }, top: { label: 'Belly & bridge', color: '#b9783c', kind: 'plastic' }, trim: { label: 'Fingerboard & pegs', color: '#241a16', kind: 'plastic' }, string: { label: 'Strings', color: '#d9d4c4', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const half: [number, number][] = [[0.015, -0.09], [0.055, -0.1], [0.075, -0.14], [0.072, -0.19], [0.05, -0.225], [0.048, -0.265], [0.075, -0.295], [0.095, -0.34], [0.088, -0.39], [0.05, -0.42]];
    const outline = (k: number): [number, number][] => [...half, ...half.map(([x, y]) => [-x, y] as [number, number]).reverse()].map(([x, y]) => [x * k, -0.255 + (y + 0.255) * (0.5 + k / 2)]);
    cut(m('main'), sk, outline(1), 0.036, { z: -0.009 });
    cut(m('top'), sk, outline(0.9), 0.004, { z: 0.0105 });
    // the neck in the fist, the peg box and the scroll past it
    rod(m('main'), sk, 0.0115 * hand, -0.1, 0.06, { flat: 0.85, z: -0.002 });
    box(m('main'), xf([0, 0.085, -0.004]), [0.02, 0.055, 0.022], sk);
    cyl(m('main'), xf([0, 0.122, -0.008], [0, 0, 90 * DEG]), 0.014, 0.014, 0.022, sk, 10);
    for (const [x, y] of [[0.022, 0.07], [-0.022, 0.083], [0.022, 0.096], [-0.022, 0.109]]) cyl(m('trim'), xf([x, y, -0.004], [0, 0, 90 * DEG]), 0.0035, 0.005, 0.03, sk, 6);
    box(m('trim'), xf([0, -0.09, 0.0125], [-0.02, 0, 0]), [0.024, 0.3, 0.006], sk);
    box(m('trim'), xf([0, -0.375, 0.017], [0.06, 0, 0]), [0.024, 0.085, 0.006], sk);
    box(m('top'), xf([0, -0.3, 0.022]), [0.042, 0.004, 0.024], sk);
    for (let i = 0; i < 4; i++) {
      if (worn >= 3 && i === 2) continue;
      const x = (i - 1.5) * 0.0085;
      sweep(m('string'), [new Vector3(x * 0.6, 0.058, 0.017), new Vector3(x, -0.3, 0.035), new Vector3(x * 0.8, -0.34, 0.022)], 0.001, sk, { cols: 3 });
    }
  },
});

/** A lute or a guitar from the fist on its neck: how far down the strings the other hand plays them, how far off the neck's line they are there, and how far the middle of the body is. */
export const LUTE = { played: 0.42, string: 0.018, middle: 0.38 };

/** Strings from the nut at `y0` to the bridge at `y1` (`w0` and `w1` across), `z` off the face at the bridge, and on over it to the tail piece; `gone` is left out. */
function strings(sink: Parameters<typeof rod>[0], sk: Parameters<typeof rod>[1], n: number, y0: number, y1: number, w0: number, w1: number, z0: number, z: number, gone = -1): void {
  for (let i = 0; i < n; i++) {
    if (i === gone) continue;
    const f = i / (n - 1) - 0.5;
    sweep(sink, [new Vector3(f * w0, y0, z0), new Vector3(f * w1, y1, z), new Vector3(f * w1, y1 - 0.012, z - 0.008)], 0.0011, sk, { cols: 3 });
  }
}

reg({
  id: 'lute',
  label: 'Lute',
  about: 'A lute played: the left fist round its neck, the pegbox cranked back past the thumb (+Y), the ribbed bowl down past the little finger with its end 60 cm away, the soundboard with its rose and the six strings to the knuckles (+Z) (a string gone when old). Held across the belly, the other hand on the strings 42 cm down from the fist. `PlayLute`.',
  kind: 'tool',
  ...filed('medieval-sail'),
  channels: { main: { label: 'Bowl', color: '#7a4a26', kind: 'plastic' }, top: { label: 'Soundboard', color: '#e0c48a', kind: 'plastic' }, trim: { label: 'Neck, pegs & bridge', color: '#2e2219', kind: 'plastic' }, string: { label: 'Strings', color: '#efe9d6', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const Y0 = -0.4, HW = 0.15, HL = 0.2, DEEP = 0.13;
    const taper = (q: Vector3) => { const up = smoothstep(0.05, 1, q.y); q.x *= 1 - 0.68 * up; if (q.y > 0) q.y *= 1.3; return up; };
    // a half pear: narrow to the neck, flat where the soundboard goes, and its staves ridged
    const pear = (q: Vector3) => {
      const up = taper(q);
      if (q.z > 0) q.z *= 0.03;
      else q.z *= (1 - 0.5 * up) * (1 - 0.035 * Math.cos(Math.atan2(q.z, q.x) * 14));
    };
    ball(m('main'), xf([0, Y0, 0.004], [0, 0, 0], [HW, HL, DEEP]), sk, { rows: 12, cols: 28, warp: pear });
    ball(m('top'), xf([0, Y0, 0.0065], [0, 0, 0], [HW - 0.004, HL - 0.004, 0.003]), sk, { rows: 8, cols: 20, warp: (q) => void taper(q) });
    // the rose, the bridge, and the neck in the fist with its pegbox cranked back
    ball(m('trim'), xf([0, -0.35, 0.0085], [0, 0, 0], [0.036, 0.036, 0.0025]), sk, { rows: 3, cols: 12 });
    ball(m('top'), xf([0, -0.35, 0.0095], [0, 0, 0], [0.014, 0.014, 0.002]), sk, { rows: 3, cols: 8 });
    box(m('trim'), xf([0, -0.52, 0.014]), [0.085, 0.012, 0.01], sk);
    rod(m('trim'), sk, 0.0135 * hand, -0.165, 0.1, { flat: 0.75, z: -0.002 });
    box(m('top'), xf([0, 0.1, 0.006]), [0.03, 0.005, 0.007], sk);
    sweep(m('trim'), [new Vector3(0, 0.098, -0.004), new Vector3(0, 0.13, -0.03), new Vector3(0, 0.2, -0.1)], (f): [number, number] => [0.017 - 0.004 * f, 0.011], sk, { cols: 6, caps: true, up: new Vector3(1, 0, 0) });
    for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, f = 0.2 + 0.13 * i; cyl(m('trim'), xf([s * 0.024, 0.125 + 0.075 * f, -0.025 - 0.075 * f], [0, 0, 90 * DEG]), 0.0035, 0.0055, 0.034, sk, 6); }
    strings(m('string'), sk, 6, 0.1, -0.52, 0.022, 0.06, 0.0105, 0.021, worn >= 3 ? 4 : -1);
  },
});

reg({
  id: 'guitar',
  label: 'Guitar',
  about: 'An acoustic guitar played: the left fist round its neck, the head and its six pegs past the thumb (+Y), the waisted body down past the little finger with its end 62 cm away, the top with its sound hole and the strings to the knuckles (+Z) (a string gone and the top scratched when old). Held across the belly as the `lute` is, the other hand on the strings 42 cm down from the fist. `PlayLute`.',
  kind: 'tool',
  ...filed('modern wasteland'),
  channels: { main: { label: 'Sides & neck', color: '#6a3b22', kind: 'plastic' }, top: { label: 'Top', color: '#d9a55c', kind: 'plastic' }, trim: { label: 'Fingerboard, bridge & guard', color: '#221a17', kind: 'plastic' }, metal: { label: 'Pegs & frets', color: '#c9ccd0', kind: 'metal' }, string: { label: 'Strings', color: '#e9e4d2', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    // the outline of half the body from the neck down: the upper bout, the waist, the lower bout
    const half: [number, number][] = [[0.03, -0.14], [0.1, -0.15], [0.135, -0.19], [0.14, -0.24], [0.122, -0.29], [0.118, -0.33], [0.145, -0.39], [0.182, -0.46], [0.186, -0.53], [0.16, -0.59], [0.095, -0.62]];
    const outline = (k: number): [number, number][] => [...half, [0, -0.622] as [number, number], ...half.map(([x, y]) => [-x, y] as [number, number]).reverse()].map(([x, y]) => [x * k, -0.38 + (y + 0.38) * k]);
    cut(m('main'), sk, outline(1), 0.095, { z: -0.045 });
    cut(m('top'), sk, outline(0.975), 0.004, { z: 0.004 });
    // the sound hole in its ring, the guard under it, the bridge
    ball(m('trim'), xf([0, -0.3, 0.0065], [0, 0, 0], [0.052, 0.052, 0.0012]), sk, { rows: 3, cols: 14 });
    ball(m('main'), xf([0, -0.3, 0.007], [0, 0, 0], [0.043, 0.043, 0.0014]), sk, { rows: 3, cols: 14 });
    if (worn < 3) cut(m('trim'), sk, [[-0.05, -0.31], [-0.1, -0.34], [-0.115, -0.4], [-0.07, -0.43], [-0.045, -0.37]], 0.002, { z: 0.0075 });
    box(m('trim'), xf([0, -0.5, 0.0095]), [0.15, 0.026, 0.008], sk);
    box(m('top'), xf([0, -0.497, 0.0155]), [0.075, 0.004, 0.005], sk);
    if (worn >= 2) for (const [x, y, r] of [[0.09, -0.52, 0.5], [0.11, -0.44, -0.3], [-0.06, -0.56, 0.9]]) box(m('main'), xf([x, y, 0.0062], [0, 0, r]), [0.05, 0.003, 0.001], sk);
    // the neck in the fist, the fingerboard with its frets on to the sound hole, and the head
    rod(m('main'), sk, 0.0145 * hand, -0.16, 0.13, { flat: 0.8, z: -0.004 });
    box(m('main'), xf([0, -0.15, -0.03]), [0.04, 0.04, 0.06], sk);
    box(m('trim'), xf([0, -0.06, 0.0085]), [0.046, 0.39, 0.006], sk);
    for (let i = 0; i < 12; i++) box(m('metal'), xf([0, 0.125 - 0.38 * (1 - Math.pow(0.5, (i + 1) / 12)) * 2, 0.012]), [0.046, 0.0022, 0.002], sk);
    box(m('top'), xf([0, 0.133, 0.011]), [0.046, 0.005, 0.008], sk);
    cut(m('main'), sk, [[-0.024, 0.13], [0.024, 0.13], [0.034, 0.16], [0.032, 0.27], [0.012, 0.285], [-0.012, 0.285], [-0.032, 0.27], [-0.034, 0.16]], 0.016, { z: -0.008, m: new Matrix4().makeRotationX(-0.16).setPosition(0, 0.002, 0.02) });
    for (let i = 0; i < 6; i++) { const s = i < 3 ? 1 : -1, y = 0.175 + 0.038 * (i % 3); cyl(m('metal'), xf([s * 0.042, y, -0.012 - 0.16 * (y - 0.13)], [0, 0, 90 * DEG]), 0.006, 0.004, 0.022, sk, 6); }
    strings(m('string'), sk, 6, 0.133, -0.497, 0.036, 0.056, 0.016, 0.019, worn >= 3 ? 1 : -1);
  },
});

reg({
  id: 'fiddlebow',
  label: 'Fiddle bow',
  about: 'The bow of a fiddle: a thin stick 66 cm long with the fist on its frog, the stick 60 cm out past the thumb (+Y) to a small head, and a ribbon of hair 1.6 cm off it to the palm side (+X), which is what lies on the strings. `Fiddle`.',
  kind: 'tool',
  ...filed('renaissance-modern'),
  channels: { main: { label: 'Stick', color: '#5a2f1c', kind: 'plastic' }, trim: { label: 'Frog & head', color: '#1e1814', kind: 'plastic' }, hair: { label: 'Hair', color: '#e6dfc8', kind: 'cloth' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    const H = FIDDLE.hair;
    // (the stick bows towards its hair in the middle)
    sweep(m('main'), Array.from({ length: 7 }, (_, i) => new Vector3(0.006 * Math.sin((i / 6) * Math.PI), -0.06 + 0.66 * (i / 6), 0)), (f) => 0.0048 - 0.0014 * f, sk, { cols: 6, caps: true });
    box(m('trim'), xf([H / 2, -0.005, 0]), [H + 0.004, 0.05, 0.013], sk);
    box(m('trim'), xf([H / 2, 0.598, 0]), [H + 0.004, 0.02, 0.01], sk);
    box(m('hair'), xf([H, 0.297, 0]), [0.0022, worn >= 3 ? 0.58 : 0.59, worn >= 3 ? 0.006 : 0.01], sk);
  },
});

/** The tobacco pipe: how far past the thumb the end of its mouthpiece is. */
export const WHISTLE = 0.052;

reg({
  id: 'whistle',
  label: 'Whistle',
  about: 'A pea whistle of plated brass on a cord: its barrel in the fist, the window on top, the flat mouthpiece 5 cm out past the thumb, the cord in a loop under the hand (a short frayed end on a torn one). `BlowWhistle`.',
  kind: 'tool',
  ...filed('steam-modern wasteland'),
  channels: { main: { label: 'Whistle', color: '#c9ced3', kind: 'metal' }, dark: { label: 'Window', color: '#17130f', kind: 'plastic' }, trim: { label: 'Cord', color: '#b8402e', kind: 'straw' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    // the barrel lies across the fist under the forefinger, the mouthpiece runs from it out past the thumb
    cyl(m('main'), xf([0, 0.006, 0.006], [0, 0, 90 * DEG]), 0.0125, 0.0125, 0.02, sk, 10);
    box(m('main'), xf([0, 0.031, 0.012]), [0.017, WHISTLE - 0.006, 0.0085], sk);
    box(m('dark'), xf([0, 0.021, 0.0166]), [0.011, 0.007, 0.002], sk);
    box(m('dark'), xf([0, WHISTLE + 0.0086, 0.012]), [0.012, 0.0012, 0.004], sk);
    // a ring under the barrel and the cord through it
    cyl(m('main'), xf([0, -0.009, 0.004], [90 * DEG, 0, 0]), 0.005, 0.005, 0.003, sk, 6);
    const n = worn >= 3 ? 4 : 14;
    sweep(m('trim'), Array.from({ length: n }, (_, i) => ((a) => new Vector3(0.05 * Math.sin(a), -0.012 - 0.085 * (1 - Math.cos(a)), 0.004 + 0.01 * Math.sin(a * 2)))((i / 14) * TAU)), 0.0022, sk, { cols: 4, closed: worn < 3 });
  },
});

export const TOBACCOPIPE = 0.125;

reg({
  id: 'tobaccopipe',
  label: 'Tobacco pipe',
  about: 'A briar pipe to smoke, 22 cm long: the fist on its stem, the bowl under the little finger and open to the knuckles (+Z) with an ember in it, the stem out past the thumb to a dark mouthpiece 12.5 cm away (cold, and its rim chipped, when old). `Smoke`.',
  kind: 'token',
  ...filed('sail-modern'),
  channels: { main: { label: 'Bowl & stem', color: '#6a3a22', kind: 'plastic' }, trim: { label: 'Mouthpiece', color: '#17130f', kind: 'plastic' }, glow: { label: 'Ember', color: '#ff8a3a', kind: 'glass' } },
  grip: 'handle',
  build({ m, sk, worn }) {
    const up = xf([0, -0.07, 0], [90 * DEG, 0, 0], [1.3, 1.3, 1.3]), rim = worn >= 3 ? 0.019 : 0.024;
    lathe(m('main'), [[0, -0.022], [0.014, -0.02], [0.019, -0.005], [0.019, rim - 0.004], [0.016, rim], [0.013, rim - 0.002], [0.012, 0.008], [0, 0.006]], up, sk, { cols: 12 });
    if (worn < 3) lathe(m('glow'), [[0, 0.0145], [0.0125, 0.0125]], up, sk, { cols: 10 });
    sweep(m('main'), [new Vector3(0, -0.055, -0.016), new Vector3(0, 0, -0.004), new Vector3(0, 0.09, 0)], (f) => 0.0062 - 0.002 * f, sk, { cols: 6 });
    rod(m('trim'), sk, 0.0042, 0.086, TOBACCOPIPE, { flat: 0.7, segs: 6 });
  },
});

reg({
  id: 'baton',
  label: 'Conductor\'s baton',
  about: 'A conductor\'s baton: a thin white stick with a cork grip in the fist, its tip 32 cm out past the thumb (bent when old). `Conduct`.',
  kind: 'tool',
  ...filed('steam-modern'),
  channels: { main: { label: 'Stick', color: '#efeadc', kind: 'plastic' }, grip: { label: 'Cork grip', color: '#b98b5a', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const bend = worn >= 3 ? 0.02 : 0;
    sweep(m('main'), [0.02, 0.12, 0.22, 0.32].map((y, i) => new Vector3(0, y, bend * (i / 3) ** 2)), (f) => 0.0048 - 0.0022 * f, sk, { cols: 6, caps: true });
    lathe(m('grip'), [[0, -0.045], [0.011 * hand, -0.036], [0.0125 * hand, -0.01], [0.009 * hand, 0.02], [0.0045, 0.034], [0, 0.036]], FLAT, sk, { cols: 8 });
  },
});

reg({
  id: 'prayerbeads',
  label: 'Prayer beads',
  about: 'A string of prayer beads over the fingers of the fist: a loop of wooden beads that hangs to +Z, 23 cm from the fist to a larger bead and a tassel under it (a few beads gone from a worn string, the tassel from a torn one). `TellBeads`.',
  kind: 'tool',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Beads', color: '#6e4a2a', kind: 'plastic' }, trim: { label: 'Great bead', color: '#b08d4a', kind: 'metal' }, cord: { label: 'Cord & tassel', color: '#8a2f2a', kind: 'cloth' } },
  grip: 'handle',
  hangs: true,
  build({ m, sk, worn }) {
    // a loop in the plane of the fist's own axis, hanging from the fingers
    const N = 26, at = (i: number) => new Vector3(0, 0.05 * Math.sin((i / N) * TAU), 0.115 - 0.115 * Math.cos((i / N) * TAU));
    sweep(m('cord'), Array.from({ length: N }, (_, i) => at(i)), 0.0016, sk, { cols: 4, closed: true });
    for (let i = 2; i < N - 1; i++) {
      if (i === N / 2 || (worn >= 2 && (i === 6 || i === 7 || i === 19))) continue;
      ball(m('main'), xf([0, at(i).y, at(i).z], [0, 0, 0], 0.0068), sk, { rows: 4, cols: 6 });
    }
    ball(m('trim'), xf([0, 0, 0.236], [0, 0, 0], [0.0105, 0.0105, 0.012]), sk, { rows: 5, cols: 8 });
    if (worn < 3) lathe(m('cord'), [[0.0035, 0], [0.007, 0.012], [0.011, 0.06], [0, 0.062]], xf([0, 0, 0.246], [90 * DEG, 0, 0]), sk, { cols: 7 });
  },
});

// ---- small finds: what is in the chest, the nest, the grave and the machine ----

reg({
  id: 'gem',
  label: 'Gem',
  about: 'A cut jewel the size of a small egg, held round in the fingers as the `apple` is: a flat table, a crown of facets, a girdle and a point (a corner chipped off an old one). `Give`, `Take`.',
  kind: 'token',
  channels: { main: { label: 'Stone', color: '#c23a4a', kind: 'glass', opacity: 0.86 }, glow: { label: 'Fire in it', color: '#ff9aa8', kind: 'glow' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const at = xf([0.016, 0, 0.034], [0, 0, -90 * DEG], [1.5, 1.5, 1.5]);
    lathe(m('main'), [[0, -0.028], [0.024, 0.003], [0.024, 0.007], [0.015, 0.018], [0, 0.018]], at, sk, { cols: 6, warp: (q) => void (worn >= 3 && q.x > 0.012 && q.y > 0 && (q.x = 0.012)) });
    // the light caught in the middle of it
    ball(m('glow'), at.clone().multiply(xf([0, 0.002, 0], [0, 0, 0], [0.006, 0.006, 0.006])), sk, { rows: 3, cols: 5 });
  },
});

reg({
  id: 'egg',
  label: 'Egg',
  about: 'A big speckled egg, 7 cm, held round in the fingers with its blunt end to the palm: from a nest, a coop or something that will want it back (cracked across when old). `Give`, `Take`, `Throw`.',
  kind: 'food',
  channels: { main: { label: 'Shell', color: '#e6dcc4', kind: 'plastic' }, trim: { label: 'Speckles & crack', color: '#7a5a3c', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const at = xf([0.012, 0, 0.03], [0, 0, -90 * DEG]);
    const egg: [number, number][] = [[0, -0.031], [0.014, -0.027], [0.024, -0.014], [0.026, 0], [0.022, 0.016], [0.013, 0.03], [0, 0.036]];
    lathe(m('main'), egg, at, sk, { cols: 10 });
    for (const [a, y, r] of [[0.4, 0.012, 0.0042], [1.9, -0.006, 0.005], [3.1, 0.018, 0.0036], [4.2, -0.014, 0.0044], [5.3, 0.004, 0.0038], [2.6, -0.02, 0.003]]) {
      const R = 0.0262 * Math.sqrt(Math.max(0.1, 1 - Math.pow((y - 0.002) / 0.034, 2))) - 0.0012;
      ball(m('trim'), at.clone().multiply(xf([R * Math.cos(a), y, R * Math.sin(a)], [0, 0, 0], [r, r, r])), sk, { rows: 3, cols: 5 });
    }
    if (worn >= 3) sweep(m('trim'), [[0.2, 0.02], [0.6, 0.008], [0.9, 0.014], [1.3, 0.002], [1.7, 0.01]].map(([a, y]) => new Vector3(0.0262 * Math.cos(a), y, 0.0262 * Math.sin(a)).applyMatrix4(at)), 0.0012, sk, { cols: 3 });
  },
});

reg({
  id: 'bone',
  label: 'Bone',
  about: 'A long bone 24 cm from knob to knob, lying across the open hand: for a dog, a shaman, a stew, or the one who digs where he should not (one knob broken off an old one). `Give`, `Take`, `Throw`.',
  kind: 'token',
  channels: { main: { label: 'Bone', color: '#e3dac2', kind: 'plastic' }, trim: { label: 'Joint lines & marrow', color: '#8a6a52', kind: 'plastic' } },
  grip: 'item',
  wide: true,
  build({ m, sk, worn }) {
    const at = xf([0.006, 0, 0.026]);
    lathe(m('main'), [[0, -0.1], [0.011, -0.1], [0.008, -0.06], [0.0075, 0], [0.008, 0.06], [0.011, 0.1], [0, 0.1]], at, sk, { cols: 8 });
    for (const s of worn >= 3 ? [-1] : [-1, 1]) for (const d of [-1, 1]) ball(m('main'), at.clone().multiply(xf([d * 0.008, s * 0.108, 0], [0, 0, 0], [0.012, 0.014, 0.012])), sk, { rows: 5, cols: 8 });
    // a dark line where each end was joined on, and the marrow where one has broken off
    for (const s of [-1, 1]) lathe(m('trim'), [[0.0088, s * 0.074 - 0.003], [0.0112, s * 0.074], [0.0088, s * 0.074 + 0.003]], at, sk, { cols: 8 });
    if (worn >= 3) cyl(m('trim'), at.clone().multiply(xf([0, 0.1005, 0])), 0.007, 0.007, 0.002, sk, 8);
  },
});

reg({
  id: 'powercell',
  label: 'Power cell',
  about: 'A power cell as long as a hand and as thick as a wrist, lying across the open palm: a ribbed casing between two metal caps, a contact stud on one and a strip of light down its side that says what is left in it (dark on a spent one). `Give`, `Take`.',
  kind: 'device',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Casing', color: '#2f3a44', kind: 'plastic' }, trim: { label: 'Caps & stud', color: '#b9bdc4', kind: 'metal' }, glow: { label: 'Charge', color: '#7dffb0', kind: 'glow' }, warn: { label: 'Band', color: '#e0a020', kind: 'plastic' } },
  grip: 'item',
  wide: true,
  build({ m, sk, worn }) {
    const at = xf([0.004, 0, 0.034]), R = 0.024, H = 0.058;
    lathe(m('main'), [[0, -H], [R, -H], [R, H], [0, H]], at, sk, { cols: 12 });
    for (const y of [-0.026, 0, 0.026]) lathe(m('main'), [[R, y - 0.006], [R + 0.0022, y - 0.004], [R + 0.0022, y + 0.004], [R, y + 0.006]], at, sk, { cols: 12 });
    for (const s of [-1, 1]) lathe(m('trim'), [[0, s * (H + 0.006)], [R - 0.004, s * (H + 0.006)], [R + 0.0015, s * (H + 0.001)], [R + 0.0015, s * (H - 0.008)], [R, s * (H - 0.01)]].map(([r, y]) => [r, y] as [number, number]), at, sk, { cols: 12, flip: s > 0 });
    cyl(m('trim'), at.clone().multiply(xf([0, H + 0.011, 0])), 0.008, 0.008, 0.01, sk, 8);
    lathe(m('warn'), [[R + 0.0005, -0.044], [R + 0.0012, -0.042], [R + 0.0012, -0.036], [R + 0.0005, -0.034]], at, sk, { cols: 12 });
    // the strip faces up off the palm (+Z); three of its four bars are lit on one that has been used
    const lit = worn >= 3 ? 0 : worn >= 2 ? 3 : 4;
    for (let i = 0; i < lit; i++) box(m('glow'), at.clone().multiply(xf([0, -0.02 + i * 0.016, R + 0.0015])), [0.011, 0.011, 0.003], sk);
  },
});

reg({
  id: 'tinderbox',
  label: 'Tinderbox',
  about: 'A round tin 7 cm across on the open hand, its lid on, a ring to lift it by and a dent or two: char cloth, a flint and a steel inside, and a fire wherever its owner stops (the lid gone from an old one, and the tinder showing). `Give`, `Take`.',
  kind: 'tool',
  ...filed('ancient medieval-steam wasteland'),
  channels: { main: { label: 'Tin', color: '#8a8f94', kind: 'metal' }, trim: { label: 'Lid ring & rim', color: '#b08d45', kind: 'metal' }, tinder: { label: 'Tinder', color: '#2a2420', kind: 'felt' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = onPalm().multiply(xf([0, 0, 0], [90 * DEG, 0, 0])), R = 0.035;
    lathe(m('main'), [[0, 0], [R - 0.002, 0], [R, 0.002], [R, 0.022], [R - 0.0025, 0.022], [R - 0.0025, 0.004], [0, 0.004]], lie, sk, { cols: 16 });
    lathe(m('trim'), [[R - 0.003, 0.02], [R + 0.0012, 0.02], [R + 0.0012, 0.024], [R - 0.003, 0.024]], lie, sk, { cols: 16 });
    // a corner of char cloth caught under the lid; all of it, where the lid has gone
    if (worn >= 3) return void cyl(m('tinder'), lie.clone().multiply(xf([0, 0.014, 0])), R - 0.003, R - 0.003, 0.012, sk, 12);
    ball(m('tinder'), lie.clone().multiply(xf([R + 0.002, 0.019, 0.006], [0, 0, 0], [0.006, 0.0035, 0.009])), sk, { rows: 3, cols: 6 });
    lathe(m('main'), [[R + 0.0018, 0.019], [R + 0.0018, 0.03], [R - 0.004, 0.033], [0, 0.034]], lie, sk, { cols: 16 });
    sweep(m('trim'), Array.from({ length: 9 }, (_, i) => new Vector3(0.011 * Math.cos((i / 8) * Math.PI), 0.034 + 0.01 * Math.sin((i / 8) * Math.PI), 0).applyMatrix4(lie)), 0.0017, sk, { cols: 4, caps: true });
  },
});
