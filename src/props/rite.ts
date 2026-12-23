import { Matrix4, Vector3 } from 'three';
import { DEG, lerp, TAU } from '../core/math';
import { sweep } from '../core/builder';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { along, arc, cut, EDGE, FLAT, onPalm, reg, ring, rod } from './base';
import { bound } from './arms';
import { hung } from './house';
import { HANDDRUM } from './quest';
import { filed } from '../parts/worlds';

// What rites are done with: smoke and offerings, what the future is read from, what is carried before kings and gods, and
// what is shaken, beaten and blown for them.

const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);

/** The censer: from the fist to the foot of it, along its chains. */
export const CENSER = 0.62;
reg({
  id: 'censer',
  label: 'Censer',
  about: 'A pierced brass bowl of glowing incense under a tall pierced lid, hung on three chains from a ring in the fist: its foot 62 cm from the fist to +Z, along the chains. What glows in it is a mesh of its own (`censer_glow`). It is a part (`swing`, 40 degrees ahead at 1 and as far back at -1) that goes to and fro in the fist, which `SwingCenser` does.',
  kind: 'tool',
  ...filed('ancient medieval-machine europe mideast | fantasy'),
  channels: { main: { label: 'Brass', color: '#c09a4a', kind: 'metal' }, trim: { label: 'Chains', color: '#8f7436', kind: 'metal' }, dark: { label: 'Piercings', color: '#2a1c12', kind: 'metal' }, glow: { label: 'Embers', color: '#ff7a2a', kind: 'glow' } },
  grip: 'handle',
  hangs: true,
  build({ m, part, sk, hand, worn }) {
    const at = hung(CENSER), H = CENSER, q = (x: number, y: number, z: number) => v3(x, y, z).applyMatrix4(at);
    rod(m('main'), sk, 0.0085 * hand, -0.045, 0.045);
    // the ring it hangs by, the small cap the chains meet at
    const s = part('swing');
    sweep(s('main'), arc(0, 0, 0.034, 200, 340, 8).map(([x, y]) => q(0, H + y + 0.01, x * 1.3)), 0.0048, sk, { cols: 6, caps: true });
    lathe(s('main'), [[0, H - 0.03], [0.008, H - 0.034], [0.03, H - 0.05], [0.031, H - 0.055], [0, H - 0.055]], at, sk, { cols: 12 });
    // the bowl on its foot, and the lid: a dome, a drum with windows, a point
    lathe(s('main'), [[0, 0.004], [0.034, 0], [0.036, 0.008], [0.016, 0.018], [0.018, 0.026], [0.046, 0.04], [0.06, 0.07], [0.06, 0.088], [0.064, 0.09], [0.064, 0.096], [0.057, 0.098]], at, sk, { cols: 18 });
    lathe(s('main'), [[0.06, 0.099], [0.056, 0.12], [0.044, 0.142], [0.034, 0.15], [0.034, 0.178], [0.038, 0.18], [0.038, 0.186], [0.03, 0.19], [0.012, 0.222], [0.007, 0.226], [0.009, 0.234], [0, 0.244]], at, sk, { cols: 18 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.26; box(s(i % 2 ? 'glow' : 'dark'), xf([0.0535 * Math.cos(a), 0.121, 0.0535 * Math.sin(a)], [0, -a, 0.55]).premultiply(at), [0.003, 0.018, 0.011], sk); box(s(i % 2 ? 'dark' : 'glow'), xf([0.0342 * Math.cos(a), 0.164, 0.0342 * Math.sin(a)], [0, -a, 0]).premultiply(at), [0.002, 0.018, 0.009], sk); }
    // three chains from the rim to the cap, one from the lid
    const chain = (a: Vector3, b: Vector3) => { const n = 16; for (let i = 0; i < n; i++) if (worn < 3 || i !== 6) { const c = a.clone().lerp(b, (i + 0.5) / n); lathe(s('trim'), [[0.0034, -0.0016], [0.0056, 0], [0.0034, 0.0016], [0.0018, 0], [0.0034, -0.0016]], along(c, b.clone().sub(a)).multiply(xf([0, 0, 0], [90 * DEG, i % 2 ? 90 * DEG : 0, 0], [1, 1, 1.7])), sk, { cols: 7 }); } };
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; chain(q(0.06 * Math.cos(a), 0.092, 0.06 * Math.sin(a)), q(0.028 * Math.cos(a), H - 0.054, 0.028 * Math.sin(a))); }
    chain(q(0, 0.24, 0), q(0, H - 0.055, 0));
  },
  moves: { swing: { about: 'the bowl on its chains, ahead and back', at: [0, 0, 0], turn: [0, -40, 0] } },
  spots: () => ({ foot: [0, 0, CENSER], up: [0, 0, -1] }),
});

reg({
  id: 'offeringbowl',
  label: 'Bowl of offerings',
  about: 'A footed bowl of beaten metal on the open hand, heaped with fruit, flowers and coins (`offeringbowl_gift`: hide it for an empty bowl): 16 cm across. `Give`, `Take`, `HoldItem`.',
  kind: 'vessel',
  ...filed('ancient medieval-modern'),
  channels: { main: { label: 'Bowl', color: '#b08a45', kind: 'metal' }, gift: { label: 'Fruit', color: '#c4502e', kind: 'plastic' }, bloom: { label: 'Flowers', color: '#f0b13a', kind: 'cloth' }, coin: { label: 'Coins', color: '#d9c06a', kind: 'metal' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const at = onPalm().multiply(xf([0, 0.012, 0], [90 * DEG, 0, 0])), R = 0.08;
    lathe(m('main'), [[0, 0.004], [0.036, 0], [0.034, 0.008], [0.02, 0.016], [0.028, 0.024], [0.062, 0.04], [R, 0.062], [R + 0.004, 0.064], [R, 0.067], [0.06, 0.048], [0, 0.034]], at, sk, { cols: 22, warp: (q, a, i) => void (i > 4 && i < 9 && (q.y += 0.0024 * Math.cos(a * 11))) });
    for (let i = 0; i < 7; i++) { const a = i * 0.9, r = i ? 0.044 : 0, y = i ? 0.066 : 0.084; ball(m('gift'), xf([r * Math.cos(a), y, r * Math.sin(a)], [i, 0, 0.4]).premultiply(at), sk, { rows: 6, cols: 8, warp: (q) => void q.multiplyScalar(0.0215 + 0.003 * (i % 2)) }); }
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.5, c = v3(0.054 * Math.cos(a), 0.078 + 0.006 * (i % 2), 0.054 * Math.sin(a)); for (let k = 0; k < 5; k++) ball(m('bloom'), xf([c.x + 0.0085 * Math.cos(k * TAU / 5), c.y, c.z + 0.0085 * Math.sin(k * TAU / 5)], [0, 0, 0], [0.0068, 0.0034, 0.0068]).premultiply(at), sk, { rows: 3, cols: 6 }); ball(m('coin'), xf([c.x, c.y + 0.002, c.z], [0, 0, 0], [0.0045, 0.0036, 0.0045]).premultiply(at), sk, { rows: 3, cols: 6 }); }
    if (worn < 3) for (let i = 0; i < 4; i++) cyl(m('coin'), xf([0.066 * Math.cos(i * 1.6 + 0.2), 0.0675, 0.066 * Math.sin(i * 1.6 + 0.2)], [0.25 * Math.sin(i), 0, 0.3 * Math.cos(i)]).premultiply(at), 0.0115, 0.0115, 0.0022, sk, 12);
  },
});

reg({
  id: 'incense',
  label: 'Incense sticks',
  about: 'Three thin sticks of incense held together by their red ends in the fist, their tips glowing 27 cm out past the thumb (`incense_glow`). `Bless`, `Pray`; `Give`.',
  kind: 'tool',
  ...filed('ancient medieval-modern eastasia southasia nile mideast'),
  channels: { main: { label: 'Incense', color: '#6e4a34', kind: 'plastic' }, stick: { label: 'Sticks', color: '#b5382e', kind: 'plastic' }, glow: { label: 'Tips', color: '#ff7a2a', kind: 'glow' }, ash: { label: 'Ash', color: '#b9b3a8', kind: 'felt' } },
  grip: 'handle',
  thick: 0.012,
  build({ m, sk, worn }) {
    for (const [i, [x, z]] of ([[-0.0028, 0.0016], [0.0028, 0.0016], [0, -0.0032]] as const).entries()) {
      const L = (worn >= 2 ? 0.17 : 0.27) - i * 0.018, d = v3(x * 9, L, z * 9), a = v3(x, -0.06, z), p = (f: number) => a.clone().lerp(d, f);
      sweep(m('stick'), [p(0), p(0.42)], 0.0021, sk, { cols: 5, caps: true });
      sweep(m('main'), [p(0.4), p(0.94)], 0.0032, sk, { cols: 5, caps: true });
      sweep(m('ash'), [p(0.935), p(0.98)], 0.0031, sk, { cols: 5, caps: true });
      ball(m('glow'), xf(p(0.985).toArray(), [0, 0, 0], 0.0036), sk, { rows: 4, cols: 6 });
    }
  },
});

reg({
  id: 'ritualknife',
  label: 'Ritual knife',
  about: 'A knife that is not for bread: a waved double-edged blade 25 cm out past the thumb with signs cut down it, a crescent of a guard, a stone in the pommel. `Bless`, `Stab`, `Slash`.',
  kind: 'weapon',
  ...filed('ancient medieval-machine | fantasy horror'),
  channels: { blade: { label: 'Blade', color: '#9aa3aa', kind: 'metal' }, glow: { label: 'Signs & stone', color: '#b0342e', kind: 'glow' }, hilt: { label: 'Hilt', color: '#c2a050', kind: 'metal' }, grip: { label: 'Grip', color: '#241a22', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0118 * hand, wave = (y: number) => 0.0075 * Math.sin((y - 0.07) * 58), n = 22, L = 0.29, side = (s: number) => Array.from({ length: n + 1 }, (_, i): [number, number] => { const f = i / n, y = lerp(0.075, L, f); return [wave(y) * (1 - 0.6 * f) + s * 0.0165 * (1 - f ** 2.2), y]; });
    bound(m('grip'), m('hilt'), sk, r, -0.06, 0.056, 4);
    sweep(m('hilt'), arc(0, 0.118, 0.056, 212, 328, 9).map(([z, y]) => v3(0, y, z)), (f): [number, number] => [0.0075, 0.0062 - 0.003 * Math.abs(2 * f - 1)], sk, { cols: 6, caps: true });
    cut(m('blade'), sk, [...side(1), ...side(-1).reverse().slice(1)], 0.0052, { m: EDGE });
    if (worn < 3) for (let i = 0; i < 6; i++) { const y = 0.1 + i * 0.024, z = wave(y) * 0.8; for (const [w, h, dy, a] of [[0.0072, 0.0018, 0, 0.7], [0.0018, 0.011, 0, 0], [0.0056, 0.0018, 0.005, -0.6]].slice(i % 2)) box(m('glow'), xf([0, y + dy, z], [a, 0, 0]), [0.0062, h, w], sk); }
    lathe(m('hilt'), [[0, -0.094], [0.012, -0.09], [0.016, -0.078], [0.012, -0.066], [0, -0.062]], FLAT, sk, { cols: 10 });
    for (const s of [-1, 1]) ball(m('glow'), xf([s * 0.0125, -0.078, 0], [0, 0, 0], [0.0065, 0.0075, 0.0075]), sk, { rows: 4, cols: 8 });
  },
});

/** Ten flat stones with a sign on each: where each lies on the cloth (x, z, turn). */
const CAST: [number, number, number][] = [[-0.12, 0.05, 0.3], [-0.05, 0.1, 1.2], [0.03, 0.06, 2.4], [0.11, 0.09, 0.8], [0.14, -0.02, 2.0], [0.05, -0.03, 0.1], [-0.03, 0.0, 1.7], [-0.1, -0.05, 2.8], [0.0, -0.1, 0.9], [0.09, -0.11, 1.5]];
/** The sign on a stone, as strokes [x, y, long, turn] in a square of 1. */
const SIGNS: [number, number, number, number][][] = [
  [[0, 0, 0.9, 90], [0.16, 0.18, 0.45, 35], [0.16, -0.08, 0.45, 35]], [[-0.18, 0, 0.9, 90], [0.18, 0, 0.9, 90], [0, 0, 0.5, -38]], [[0, 0, 0.9, 90], [0, 0.28, 0.5, 40], [0, 0.28, 0.5, -40]], [[-0.12, 0.16, 0.5, 45], [-0.12, -0.16, 0.5, -45], [0.16, 0, 0.8, 90]], [[0, 0, 0.8, 52], [0, 0, 0.8, -52]],
];
function stone(m: (c: string) => Parameters<typeof ball>[0], sk: Parameters<typeof ball>[2], at: Matrix4, i: number): void {
  ball(m('stone'), at.clone().multiply(xf([0, 0.0052, 0], [0, 0, 0], [0.0145 + 0.0015 * (i % 3), 0.0052, 0.0185 - 0.0012 * (i % 2)])), sk, { rows: 5, cols: 9 });
  for (const [x, y, l, a] of SIGNS[i % SIGNS.length]) box(m('sign'), at.clone().multiply(xf([x * 0.018, 0.0101, -y * 0.018], [0, a * DEG, 0])), [l * 0.018, 0.0012, 0.0024], sk);
}
reg({
  id: 'runestones',
  label: 'Rune stones',
  about: 'A handful of flat river stones with a sign cut in each, on the open hand: what is cast on the `runecloth` to be read. `CastLots`; `Give`, `Take`.',
  kind: 'token',
  ...filed('ancient medieval norse europe | fantasy'),
  channels: { stone: { label: 'Stones', color: '#8d8a80', kind: 'plastic' }, sign: { label: 'Signs', color: '#7a1f1a', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk }) {
    const o = onPalm().multiply(xf([0, 0, 0], [90 * DEG, 0, 0]));
    for (const [i, [x, y, z, t, l]] of ([[-0.022, 0, 0.016, 0.3, 0.1], [0.012, 0, 0.024, 1.4, -0.12], [0.026, 0.001, -0.008, 2.3, 0.05], [-0.012, 0.001, -0.02, 0.9, 0.14], [0.004, 0.0095, 0.002, 1.9, -0.16], [-0.006, 0.0165, -0.006, 0.4, 0.2]] as const).entries()) stone(m, sk, o.clone().multiply(xf([x, y, -z], [l, t, l * 0.7])), i);
  },
});
reg({
  id: 'runecloth',
  label: 'Casting cloth',
  about: 'A square of cloth 44 cm across with a ring worked on it, laid on the ground or a table before whoever casts the `runestones`; the stones as they have fallen are a part of its own (part `cast`, not shown until they are thrown). `CastLots`.',
  kind: 'stand',
  ...filed('ancient medieval norse europe | fantasy'),
  channels: { main: { label: 'Cloth', color: '#4a2434', kind: 'cloth' }, band: { label: 'Embroidery', color: '#d3b15a', kind: 'cloth' }, stone: { label: 'Stones', color: '#8d8a80', kind: 'plastic' }, sign: { label: 'Signs', color: '#7a1f1a', kind: 'plastic' } },
  grip: 'item',
  build({ m, part, sk, worn }) {
    const S = 0.22;
    cut(m('main'), sk, [[-S, -S + 0.01], [-S * 0.4, -S], [S * 0.5, -S + 0.006], [S, -S], [S - 0.006, 0.02], [S, S], [0.02, S - 0.008], [-S, S], [-S + 0.008, 0]], 0.0036, { m: xf([0, 0.002, 0], [90 * DEG, 0, 0]) });
    for (const r of [0.165, 0.185]) sweep(m('band'), ring(0.0042, r, 30), (): [number, number] => [0.0022, 0.0008], sk, { cols: 4, closed: true });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; box(m('band'), xf([0.175 * Math.cos(a), 0.0044, 0.175 * Math.sin(a)], [0, 45 * DEG - a, 0]), [0.009, 0.0012, 0.009], sk); }
    if (worn < 2) for (let i = 0; i < 24; i++) for (const s of [-1, 1]) box(m('band'), xf([lerp(-S + 0.01, S - 0.01, i / 23), 0.002, s * (S + 0.006)]), [0.002, 0.002, 0.016], sk);
    const c = part('cast');
    CAST.forEach(([x, z, t], i) => stone((n) => c(n), sk, xf([x, 0.004, z], [0, t, 0]), i));
  },
  moves: { cast: { about: 'the stones, where they have fallen', at: [0, 0, 0], slide: [0, 0, 0], loose: true } },
});

reg({
  id: 'fatecards',
  label: 'Fortune cards',
  about: 'Three long picture cards fanned on the open hand, a sun, a tower and a moon on them, the backs of the rest of the deck under them. `Deal`, `Give`, `Take`.',
  kind: 'toy',
  ...filed('renaissance-modern | fantasy'),
  channels: { main: { label: 'Cards', color: '#ece2c8', kind: 'plastic' }, back: { label: 'Backs', color: '#27305c', kind: 'plastic' }, gold: { label: 'Gold', color: '#d3a83c', kind: 'metal' }, ink: { label: 'Pictures', color: '#7a2f3a', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const lie = onPalm(), W = 0.062, H = 0.112;
    box(m('back'), lie.clone().multiply(xf([0, 0.008, 0.005])), [W, H, worn >= 2 ? 0.006 : 0.01], sk);
    for (let k = 0; k < 3; k++) {
      const o = lie.clone().multiply(xf([(k - 1) * 0.026, 0.02 - 0.006 * Math.abs(k - 1), 0.0112 + k * 0.0011], [0, 0, (1 - k) * 0.24])), z = 0.0006;
      box(m('main'), o, [W, H, 0.0009], sk);
      for (const s of [-1, 1]) { box(m('gold'), o.clone().multiply(xf([s * (W / 2 - 0.004), 0, z])), [0.0013, H - 0.008, 0.0004], sk); box(m('gold'), o.clone().multiply(xf([0, s * (H / 2 - 0.004), z])), [W - 0.008, 0.0013, 0.0004], sk); }
      box(m('ink'), o.clone().multiply(xf([0, -H / 2 + 0.011, z])), [W * 0.5, 0.0036, 0.0004], sk);
      const p = (x: number, y: number, r?: number) => o.clone().multiply(xf([x, y, z], [90 * DEG, 0, 0])).multiply(xf([0, 0, 0], [0, r ?? 0, 0]));
      if (k === 0) { cyl(m('gold'), p(0, 0.012), 0.0105, 0.0105, 0.0008, sk, 14); for (let i = 0; i < 8; i++) box(m('gold'), o.clone().multiply(xf([0.017 * Math.cos(i * TAU / 8), 0.012 + 0.017 * Math.sin(i * TAU / 8), z], [0, 0, i * TAU / 8])), [0.008, 0.0022, 0.0006], sk); for (const s of [-1, 1]) box(m('ink'), o.clone().multiply(xf([s * 0.01, -0.024, z])), [0.006, 0.024, 0.0006], sk); }
      if (k === 1) { cut(m('ink'), sk, [[-0.011, -0.036], [0.011, -0.036], [0.0085, 0.018], [0.0125, 0.02], [0.0125, 0.03], [0.006, 0.03], [0.006, 0.025], [-0.006, 0.025], [-0.006, 0.03], [-0.0125, 0.03], [-0.0125, 0.02], [-0.0085, 0.018]], 0.0007, { m: o.clone().multiply(xf([0, 0, z])) }); cut(m('gold'), sk, [[0.022, 0.044], [0.012, 0.03], [0.017, 0.029], [0.009, 0.014], [0.021, 0.031], [0.0165, 0.032]], 0.0008, { m: o.clone().multiply(xf([0, 0, z + 0.0003])) }); }
      if (k === 2) { cut(m('gold'), sk, [...arc(0, 0.014, 0.0145, 60, 300, 12), ...arc(0.006, 0.014, 0.0125, 285, 75, 10)], 0.0007, { m: o.clone().multiply(xf([0, 0, z])) }); for (const [x, y] of [[-0.016, -0.02], [0.014, -0.012], [0.004, -0.034]]) box(m('ink'), o.clone().multiply(xf([x, y, z], [0, 0, 45 * DEG])), [0.0058, 0.0058, 0.0006], sk); }
    }
  },
});

reg({
  id: 'stateorb',
  label: 'Orb of state',
  about: 'A golden globe 9 cm across with a jewelled band round it and another over its top, and a rayed star standing on that, on the open hand: carried before a throne beside the `sceptre`. `Give`, `Take`, `HoldItem`.',
  kind: 'token',
  ...filed('medieval-steam europe | fantasy'),
  channels: { main: { label: 'Gold', color: '#d6ae48', kind: 'metal' }, gem: { label: 'Stones', color: '#a8263a', kind: 'glass' }, pearl: { label: 'Pearls', color: '#f0ece0', kind: 'plastic' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const R = 0.046, at = onPalm().multiply(xf([0, 0.008, R], [90 * DEG, 0, 0]));
    ball(m('main'), at.clone().multiply(xf([0, 0, 0], [0, 0, 0], R)), sk, { rows: 10, cols: 16 });
    lathe(m('main'), [[R - 0.001, -0.006], [R + 0.0022, -0.006], [R + 0.0022, 0.006], [R - 0.001, 0.006]], at, sk, { cols: 20 });
    sweep(m('main'), arc(0, 0, R + 0.0008, 6, 174, 14).map(([x, y]) => v3(x, y, 0).applyMatrix4(at)), (): [number, number] => [0.0055, 0.0018], sk, { cols: 4, up: v3(0, 0, 1).transformDirection(at) });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU + 0.2; ball(m(i % 2 ? 'pearl' : 'gem'), xf([(R + 0.0028) * Math.cos(a), 0, (R + 0.0028) * Math.sin(a)], [0, 0, 0], i % 2 ? 0.003 : 0.0042).premultiply(at), sk, { rows: 4, cols: 6 }); }
    for (const a of [30, 60, 120, 150]) ball(m('pearl'), xf([(R + 0.003) * Math.cos(a * DEG), (R + 0.003) * Math.sin(a * DEG), 0], [0, 0, 0], 0.003).premultiply(at), sk, { rows: 4, cols: 6 });
    // what stands on it: a stem, a star of eight points and a stone in its middle
    lathe(m('main'), [[0.009, R], [0.005, R + 0.006], [0.0032, R + 0.012], [0, R + 0.012]], at, sk, { cols: 8 });
    const S = R + 0.028, star = Array.from({ length: 16 }, (_, i): [number, number] => { const a = (i / 16) * TAU + Math.PI / 2, r = i % 2 ? 0.0068 : i % 4 ? 0.0125 : 0.019; return [r * Math.cos(a), S + r * Math.sin(a)]; });
    if (worn < 3) { cut(m('main'), sk, star, 0.0044, { m: at }); for (const s of [-1, 1]) ball(m('gem'), xf([0, S, s * 0.0024], [0, 0, 0], [0.0048, 0.0048, 0.0028]).premultiply(at), sk, { rows: 4, cols: 8 }); }
  },
});

reg({
  id: 'crookofoffice',
  label: 'Crook of office',
  about: 'A short shepherd\'s crook banded in blue and gold, 48 cm of it, held by its foot: its hook 40 cm out past the thumb and turned to +Z. A king of the river kingdoms has it in one hand and the `flailofoffice` in the other. `HoldRegalia`; `Bless`.',
  kind: 'token',
  ...filed('ancient nile | fantasy'),
  channels: { main: { label: 'Gold', color: '#d9ae44', kind: 'metal' }, band: { label: 'Blue bands', color: '#24407c', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand }) {
    const r = 0.0112 * hand, line = [v3(0, -0.09, 0), v3(0, 0.06, 0), v3(0, 0.2, 0), v3(0, 0.3, -0.004), v3(0, 0.36, 0.004), v3(0, 0.395, 0.03), v3(0, 0.39, 0.065), v3(0, 0.355, 0.082), v3(0, 0.33, 0.092), v3(0, 0.325, 0.112)];
    sweep(m('main'), line, (f) => r * (1.02 - 0.18 * f), sk, { cols: 9, caps: true });
    for (let i = 0; i < 11; i++) { const y = -0.082 + i * 0.034; if (y > -0.055 && y < 0.05) continue; rod(m('band'), sk, r * 1.07, y - 0.009, y + 0.009, { segs: 9, z: y > 0.26 ? -0.003 : 0 }); }
    for (const [p, q] of [[5, 6], [7, 8]]) sweep(m('band'), [line[p].clone().lerp(line[q], 0.2), line[p].clone().lerp(line[q], 0.75)], r * 0.95, sk, { cols: 9 });
  },
});
reg({
  id: 'flailofoffice',
  label: 'Flail of office',
  about: 'A short staff with three beaded strands on it, banded in blue and gold: the staff 40 cm, the strands falling from its head 30 cm out past the thumb back over the shoulder (to -Z). With the `crookofoffice`: `HoldRegalia`.',
  kind: 'token',
  ...filed('ancient nile | fantasy'),
  channels: { main: { label: 'Gold', color: '#d9ae44', kind: 'metal' }, band: { label: 'Blue bands', color: '#24407c', kind: 'plastic' }, bead: { label: 'Red beads', color: '#a8322f', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0108 * hand;
    rod(m('main'), sk, r, -0.09, 0.31, { segs: 9, r1: r * 0.92 });
    for (let i = 0; i < 11; i++) { const y = -0.082 + i * 0.034; if (y > -0.055 && y < 0.05) continue; rod(m('band'), sk, r * 1.07, y - 0.009, y + 0.009, { segs: 9 }); }
    lathe(m('main'), [[r, 0.3], [r * 1.5, 0.308], [r * 1.5, 0.322], [0, 0.33]], FLAT, sk, { cols: 10 });
    // three strands from under the head: long beads by turns, a drop at the end of each
    for (const [i, x] of [-0.018, 0, 0.018].entries()) {
      if (worn >= 3 && i === 2) continue;
      const p = (f: number) => v3(x * (0.5 + f), 0.312 - 0.02 * f - 0.2 * f * f, -0.012 - 0.1 * Math.sin(f * 1.25));
      for (let k = 0; k < 7; k++) { const a = p(k / 7 + 0.01), b = p((k + 1) / 7 - 0.012); sweep(m(['main', 'band', 'bead'][k % 3]), [a, a.clone().lerp(b, 0.5), b], (f) => 0.0036 + 0.0022 * Math.sin(Math.PI * f), sk, { cols: 6, caps: true }); }
      const e = p(1); lathe(m('main'), [[0, 0.004], [0.003, 0], [0.0068, -0.018], [0.0045, -0.026], [0, -0.029]], xf(e.toArray()), sk, { cols: 7 });
    }
  },
});

reg({
  id: 'heraldtrumpet',
  label: 'Herald\'s trumpet',
  about: 'A straight silver trumpet 1.15 m long with a fringed banner hung under it: the fist round it just under the mouthpiece, which is 9 cm out past the thumb, the tube running on through the hand (-Y) to its bell. `BlowHorn`.',
  kind: 'tool',
  ...filed('ancient medieval-steam europe mideast | fantasy'),
  channels: { main: { label: 'Silver', color: '#c9ced3', kind: 'metal' }, trim: { label: 'Gilding', color: '#d3a83c', kind: 'metal' }, cloth: { label: 'Banner', color: '#8a1f2c', kind: 'cloth' }, band: { label: 'Device', color: '#e2c063', kind: 'cloth' } },
  grip: 'handle',
  thick: 0.0168,
  build({ m, sk, hand, worn }) {
    const E = -1.06;
    lathe(m('main'), [[0.0065, 0.096], [0.0125, 0.096], [0.013, 0.09], [0.006, 0.076], [0.0066, 0.05]], FLAT, sk, { cols: 10 });
    rod(m('main'), sk, 0.0088 * hand, -0.07, 0.055, { segs: 10 });
    lathe(m('main'), [[0.0076, -0.06], [0.0082, -0.7], [0.0115, -0.86], [0.021, -0.96], [0.04, -1.03], [worn >= 2 ? 0.054 : 0.058, E], [0.054, E], [0.018, -0.95], [0, -0.9]], FLAT, sk, { cols: 16 });
    for (const y of [-0.09, -0.36, -0.66]) { rod(m('trim'), sk, 0.0125, y - 0.012, y + 0.012, { segs: 10 }); ball(m('trim'), xf([0, y, 0], [0, 0, 0], [0.0165, 0.009, 0.0165]), sk, { rows: 5, cols: 10 }); }
    lathe(m('trim'), [[0.055, E + 0.004], [0.061, E], [0.055, E - 0.003]], FLAT, sk, { cols: 16 });
    // the banner under it (+Z is down when it is blown level): two ties, a cloth with a device and a fringe
    const y0 = -0.62, y1 = -0.17, D = worn >= 3 ? 0.24 : 0.32;
    for (const y of [y0 + 0.02, y1 - 0.02]) sweep(m('trim'), [v3(0, y, 0.006), v3(0, y, 0.026)], 0.0022, sk, { cols: 5 });
    const n = 8; for (let i = 0; i < n; i++) { const a = lerp(y0, y1, i / n), b = lerp(y0, y1, (i + 1) / n), w = 0.006 * Math.sin(i * 1.6); box(m('cloth'), xf([w, (a + b) / 2, 0.024 + D / 2], [0, 0, 0.02 * Math.cos(i * 1.6)]), [0.0028, b - a + 0.002, D], sk); box(m('band'), xf([w, (a + b) / 2, 0.024 + D + 0.008]), [0.0032, (b - a) * 0.82, 0.016], sk); }
    const o = xf([0, (y0 + y1) / 2, 0.024 + D * 0.5]);
    for (const s of [-1, 1]) { const st = Array.from({ length: 16 }, (_, i): [number, number] => { const a = (i / 16) * TAU, r = i % 2 ? 0.034 : i % 4 ? 0.056 : 0.082; return [r * Math.cos(a), r * Math.sin(a)]; }); cut(m('band'), sk, st, 0.0012, { m: o.clone().multiply(xf([s * 0.0085, 0, 0])).multiply(EDGE) }); }
    box(m('trim'), xf([0, (y0 + y1) / 2, 0.022]), [0.0068, y1 - y0 + 0.02, 0.0068], sk);
  },
});

reg({
  id: 'laurelwreath',
  label: 'Laurel wreath',
  about: 'A wreath of green leaves on a bent twig, open at the front, with a ribbon at the back, laid on the open hand: 21 cm across. What is set on the head of whoever has won. `Give`, `Take`.',
  kind: 'token',
  ...filed('ancient mediterranean | renaissance-modern'),
  channels: { main: { label: 'Leaves', color: '#4f7a3a', kind: 'cloth' }, dark: { label: 'Under leaves', color: '#35582c', kind: 'cloth' }, twig: { label: 'Twig', color: '#6b4a2c', kind: 'plastic' }, berry: { label: 'Berries', color: '#c2a03a', kind: 'metal' }, ribbon: { label: 'Ribbon', color: '#8a1f2c', kind: 'cloth' } },
  grip: 'item',
  build({ m, sk, worn }) {
    const o = onPalm().multiply(xf([0, 0.045, 0.012])), R = 0.09, p = (a: number, r = R, z = 0) => v3(r * Math.sin(a), -r * Math.cos(a) * 1.08, z).applyMatrix4(o);
    for (const s of [-1, 1]) {
      sweep(m('twig'), Array.from({ length: 12 }, (_, i) => p(s * (0.06 + i * 0.262))), (f) => 0.0036 - 0.002 * f, sk, { cols: 5, caps: true });
      const n = 13;
      for (let i = 0; i < n; i++) for (const e of [-1, 1]) {
        if (worn >= 3 && (i * 2 + (e > 0 ? 1 : 0)) % 5 === 2) continue;
        // a pair of leaves at each knot, folded along their middle, lying up over the twig towards its tip
        const a = s * (0.2 + (i / n) * 2.72), c = p(a, R + e * 0.004, 0.003), t = p(a + s * 0.05, R + e * 0.004, 0.003).sub(c).normalize(), out = p(a, R + 0.1).sub(p(a, R)).normalize(), nrm = v3(0, 0, 1).transformDirection(o), d = t.clone().multiplyScalar(0.8).addScaledVector(out, e * 0.62).addScaledVector(nrm, 0.22 + 0.1 * (i % 2)).normalize(), L = 0.04 - 0.008 * (i / n);
        sweep(m(i % 3 === 1 ? 'dark' : 'main'), [c, c.clone().addScaledVector(d, L * 0.3), c.clone().addScaledVector(d, L * 0.65), c.clone().addScaledVector(d, L)], (f): [number, number] => [0.0092 * Math.sin(Math.PI * (0.12 + 0.86 * f)) + 0.0005, 0.0009], sk, { cols: 4, caps: true, up: d.clone().cross(nrm).normalize() });
        if (e > 0 && i % 4 === 2) ball(m('berry'), xf(c.clone().addScaledVector(nrm, 0.007).toArray(), [0, 0, 0], 0.0042), sk, { rows: 4, cols: 6 });
      }
    }
    for (const s of [-1, 1]) { ball(m('ribbon'), o.clone().multiply(xf([s * 0.013, -R * 1.1, 0.006], [0, 0, s * 0.4], [0.014, 0.007, 0.006])), sk, { rows: 5, cols: 8 }); box(m('ribbon'), o.clone().multiply(xf([s * 0.012, -R * 1.1 - 0.026, 0.003], [0, 0, s * 0.3])), [0.011, 0.05, 0.0016], sk); }
  },
});

reg({
  id: 'spiritdrum',
  label: 'Spirit drum',
  about: 'A shallow frame drum held from behind by a cross of thongs with a short handle: a painted skin 36 cm across with a sun, beasts and people on it, iron rings and feathers on its rim, its face to the grip\'s -X as the `handdrum`\'s is. `Drum`.',
  kind: 'toy',
  ...filed('prehistoric ancient medieval-steam norse steppe americas africa | fantasy'),
  channels: { main: { label: 'Hoop', color: '#7a5532', kind: 'plastic' }, skin: { label: 'Skin', color: '#d9c49a', kind: 'leather' }, paint: { label: 'Painting', color: '#8a2f22', kind: 'leather' }, metal: { label: 'Rings', color: '#7d868c', kind: 'metal' }, feather: { label: 'Feathers', color: '#e8e2d2', kind: 'felt' } },
  grip: 'handle',
  wide: true,
  build({ m, sk, hand, worn }) {
    const R = 0.18, Y = HANDDRUM.mid, at = xf([0, Y, 0], [0, 0, 90 * DEG]), k = Math.max(0.9, Math.min(1.1, hand));
    lathe(m('main'), [[R - 0.008, 0.028], [R - 0.008, -0.034], [R, -0.034], [R, 0.012]], at, sk, { cols: 26 });
    lathe(m('skin'), [[R + 0.002, 0.006], [R + 0.002, 0.027], [R - 0.004, 0.031], [0, 0.031]], at, sk, { cols: 26 });
    lathe(m('skin'), [[0, 0.028], [R - 0.008, 0.028]], at, sk, { cols: 26 });
    // the painting: a ring, a sun with rays, small figures round it
    const P = 0.0322, f = (y: number, z: number, a = 0) => at.clone().multiply(xf([y, P, z], [0, -a, 0]));
    lathe(m('paint'), [[0.156, P], [0.149, P]], at, sk, { cols: 26 }); lathe(m('paint'), [[0.034, P], [0, P + 0.0002]], at, sk, { cols: 14 });
    for (let i = 0; i < 12; i++) box(m('paint'), f(0.05 * Math.cos(i * TAU / 12), 0.05 * Math.sin(i * TAU / 12), i * TAU / 12), [0.018, 0.0008, 0.0042], sk);
    if (worn < 3) for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.26, c = [0.106 * Math.cos(a), 0.106 * Math.sin(a)] as const, q = (x: number, z: number, l: number, w: number, t = 0) => box(m('paint'), at.clone().multiply(xf([c[0], P, c[1]], [0, -a, 0])).multiply(xf([x, 0, z], [0, t, 0])), [l, 0.0008, w], sk);
      if (i % 2) { q(0, 0, 0.0055, 0.036); for (const z of [-0.014, -0.006, 0.008, 0.015]) q(-0.0105, z, 0.017, 0.003); q(0.011, 0.018, 0.02, 0.003, 0.5); q(0.013, 0.012, 0.018, 0.0028, -0.3); }
      else { q(0.002, 0, 0.022, 0.0042); q(0.019, 0, 0.009, 0.009); q(0.006, 0, 0.0034, 0.028); for (const s of [-1, 1]) q(-0.0165, s * 0.006, 0.019, 0.0034, s * 0.45); }
    }
    // the handle: up through the fist, and the cross of thongs behind the skin
    sweep(m('main'), [v3(0.012, -0.055, 0), v3(0.012, Y - R + 0.004, 0)], (g) => 0.0125 * (g < 0.55 ? k : 1), sk, { cols: 8, caps: true });
    for (const a of [45, 135]) sweep(m('skin'), [-1, 0, 1].map((s) => v3(0.018 - 0.006 * Math.abs(s), Y + s * (R - 0.008) * Math.cos(a * DEG), s * (R - 0.008) * Math.sin(a * DEG))), 0.0036, sk, { cols: 5 });
    for (let i = 0; i < 4; i++) { const a = (62 + i * 28) * DEG * (i % 2 ? 1 : -1); sweep(m('metal'), Array.from({ length: 12 }, (_, j) => v3(0.016 + 0.008 * Math.cos(j * TAU / 12), Y + (R + 0.012) * Math.cos(a) + 0.011 * Math.sin(j * TAU / 12) * Math.cos(a), (R + 0.012) * Math.sin(a) + 0.011 * Math.sin(j * TAU / 12) * Math.sin(a))), 0.002, sk, { cols: 5, closed: true }); }
    for (const [i, z] of [-0.15, 0.15].entries()) if (worn < 2 || i) for (const d of [0, 1]) cut(m('feather'), sk, [[0, 0.004], [0.0105, -0.02], [0.012, -0.07], [0, -0.115], [-0.011, -0.07], [-0.009, -0.02]], 0.0016, { m: xf([0.01 + 0.006 * d, Y - 0.12, z * (1 + 0.06 * d)], [0, 90 * DEG, 0.12 * (d ? 1 : -1)]) });
  },
});

reg({
  id: 'rattle',
  label: 'Gourd rattle',
  about: 'A dried gourd full of seeds on a stick bound with cord, painted in rings, three feathers under it: its middle 17 cm out past the thumb, 12 cm across. `Shake`.',
  kind: 'toy',
  ...filed('prehistoric ancient medieval-steam americas africa southseas | fantasy'),
  channels: { main: { label: 'Gourd', color: '#c08a4a', kind: 'plastic' }, paint: { label: 'Paint', color: '#7a2a1f', kind: 'plastic' }, stick: { label: 'Stick', color: '#6b4a2c', kind: 'plastic' }, wrap: { label: 'Cord', color: '#d3c39a', kind: 'straw' }, feather: { label: 'Feathers', color: '#e8e2d2', kind: 'felt' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.012 * hand, C = 0.17;
    rod(m('stick'), sk, r, -0.085, 0.1, { r1: r * 0.9 });
    for (let i = 0; i < 8; i++) rod(m('wrap'), sk, r * 1.08, -0.055 + i * 0.014, -0.045 + i * 0.014);
    const g: [number, number][] = [[0.011, 0.095], [0.02, 0.106], [0.046, 0.13], [0.06, C], [0.054, 0.2], [0.03, 0.226], [0.01, 0.234], [0, 0.246]];
    lathe(m('main'), g, FLAT, sk, { cols: 16 });
    for (const [y, q] of [[0.14, 0.0525], [0.2, 0.0548]]) lathe(m('paint'), [[q - 0.001, y - 0.004], [q + 0.0012, y], [q - 0.001, y + 0.004]], FLAT, sk, { cols: 16 });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; box(m('paint'), xf([0.0602 * Math.cos(a), C + 0.001, 0.0602 * Math.sin(a)], [45 * DEG, -a, 0]), [0.003, 0.014, 0.014], sk); }
    rod(m('stick'), sk, r * 0.6, 0.232, 0.262);
    for (let i = 0; i < (worn >= 2 ? 1 : 3); i++) cut(m('feather'), sk, [[0, 0.006], [0.0085, -0.014], [0.0095, -0.052], [0, -0.084], [-0.009, -0.052], [-0.0075, -0.014]], 0.0015, { m: xf([0.016 * Math.cos(i * 1.1 + 0.2), 0.088, 0.016 * Math.sin(i * 1.1 + 0.2)], [0.24 * Math.sin(i), i * 0.9, 0.34]) });
  },
});

reg({
  id: 'featherfan',
  label: 'Feather fan',
  about: 'A fan of long plumes set in a carved half moon on a handle, flat in the plane of the grip as the `fan` is: 36 cm out past the thumb and as wide. `FanSelf`; borne behind a throne on a longer pole, `BearStandard`.',
  kind: 'tool',
  ...filed('ancient medieval-steam nile southasia africa americas southseas | fantasy'),
  channels: { main: { label: 'Plumes', color: '#efe8d8', kind: 'felt' }, tip: { label: 'Tips', color: '#c2542e', kind: 'felt' }, handle: { label: 'Handle', color: '#c9a040', kind: 'metal' }, gem: { label: 'Inlay', color: '#1f5a7c', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.011 * hand, C = 0.12, N = 11;
    rod(m('handle'), sk, r, -0.095, 0.085, { segs: 9 });
    ball(m('handle'), xf([0, -0.1, 0], [0, 0, 0], [r * 1.4, r * 1.3, r * 1.4]), sk, { rows: 5, cols: 8 });
    cut(m('handle'), sk, [[-0.012, 0.07], [0.012, 0.07], [0.02, C - 0.02], ...arc(0, C, 0.052, -8, 188, 12), [-0.02, C - 0.02]], 0.014, { m: EDGE });
    for (const a of [30, 60, 90, 120, 150]) for (const s of [-1, 1]) ball(m('gem'), xf([s * 0.0072, C + 0.034 * Math.sin(a * DEG), 0.034 * Math.cos(a * DEG)], [0, 0, 0], [0.002, 0.006, 0.006]), sk, { rows: 3, cols: 7 });
    for (let i = 0; i < N; i++) {
      if (worn >= 3 && i % 4 === 2) continue;
      const a = lerp(-78, 78, i / (N - 1)) * DEG, L = 0.235 - 0.03 * Math.abs(i / (N - 1) - 0.5) * 2, o = xf([0.0018 * (i % 2 ? 1 : -1), C, 0], [a, 0, 0]);
      cut(m('main'), sk, [[-0.004, 0.04], [0.004, 0.04], [0.019, 0.085], [0.026, L - 0.05], [0.022, L - 0.018], [-0.022, L - 0.018], [-0.026, L - 0.05], [-0.019, 0.085]], 0.0022, { m: o.clone().multiply(EDGE) });
      cut(m('tip'), sk, [[-0.0235, L - 0.032], [0.0235, L - 0.032], [0.02, L - 0.008], [0.009, L + 0.004], [-0.009, L + 0.004], [-0.02, L - 0.008]], 0.0028, { m: o.clone().multiply(EDGE) });
      box(m('handle'), o.clone().multiply(xf([0, L * 0.52, 0])), [0.0032, L * 0.8, 0.0024], sk);
    }
  },
});

reg({
  id: 'totemstaff',
  label: 'Totem staff',
  about: 'A staff as tall as its bearer, held a third of the way up as the `staff` is: carved at its top into a bird over a bear over a grinning face, painted, with a crest of feathers and two rattling hoof bells. `BearStandard`, `StaffStrike`, `SpearGuard`.',
  kind: 'token',
  ...filed('prehistoric ancient medieval-steam americas africa southseas | fantasy'),
  channels: { main: { label: 'Wood', color: '#7a5532', kind: 'plastic' }, red: { label: 'Red', color: '#a8382a', kind: 'plastic' }, dark: { label: 'Black', color: '#1f1c1a', kind: 'plastic' }, pale: { label: 'White', color: '#e6dcc4', kind: 'plastic' }, feather: { label: 'Feathers', color: '#d3c9b2', kind: 'felt' }, wrap: { label: 'Hide', color: '#8a5f3a', kind: 'leather' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0142 * hand, B = 0.82;
    rod(m('main'), sk, r, -0.64, B, { segs: 9, r1: r * 1.18 });
    for (let i = 0; i < 6; i++) rod(m('wrap'), sk, r * 1.1, -0.06 + i * 0.02, -0.047 + i * 0.02, { segs: 9 });
    for (let i = 0; i < 6; i++) rod(m('wrap'), sk, r * 1.12, 0.4 + i * 0.02, 0.413 + i * 0.02, { segs: 9 });
    // three heads one over the other, each a block carved to a face that looks to +Z
    const block = (y: number, h: number, w: number, c: string) => lathe(m(c), [[w * 0.8, y], [w, y + 0.008], [w * 1.04, y + h * 0.5], [w, y + h - 0.008], [w * 0.8, y + h]], xf([0, 0, 0], [0, 45 * DEG, 0]), sk, { cols: 8 });
    block(B, 0.1, 0.034, 'main'); block(B + 0.1, 0.11, 0.036, 'red'); block(B + 0.21, 0.1, 0.031, 'main');
    const eyes = (y: number, x: number, z: number, s: number) => { for (const q of [-1, 1]) { ball(m('pale'), xf([q * x, y, z], [0, 0, 0], [s, s * 0.8, s * 0.5]), sk, { rows: 4, cols: 8 }); ball(m('dark'), xf([q * x, y, z + s * 0.36], [0, 0, 0], [s * 0.5, s * 0.5, s * 0.3]), sk, { rows: 4, cols: 6 }); } };
    // the face at the foot: a wide mouth full of teeth; the bear: a snout and ears; the bird: a beak and wings
    eyes(B + 0.07, 0.0145, 0.03, 0.0095); box(m('dark'), xf([0, B + 0.026, 0.031]), [0.042, 0.02, 0.008], sk);
    for (let i = 0; i < 5; i++) box(m('pale'), xf([-0.016 + i * 0.008, B + 0.026 + (i % 2 ? 0.004 : -0.004), 0.034]), [0.006, 0.009, 0.006], sk);
    cut(m('red'), sk, [[-0.006, 0.0], [0.006, 0], [0.0035, 0.02], [-0.0035, 0.02]], 0.012, { m: xf([0, B + 0.044, 0.034]) });
    eyes(B + 0.176, 0.015, 0.031, 0.0085); ball(m('main'), xf([0, B + 0.145, 0.036], [0, 0, 0], [0.018, 0.016, 0.022]), sk, { rows: 6, cols: 8 }); ball(m('dark'), xf([0, B + 0.152, 0.056], [0, 0, 0], [0.008, 0.006, 0.005]), sk, { rows: 4, cols: 6 });
    for (const s of [-1, 1]) { ball(m('red'), xf([s * 0.03, B + 0.206, 0.006], [0, 0, 0], [0.011, 0.013, 0.007]), sk, { rows: 5, cols: 7 }); cut(m('main'), sk, [[0, 0.03], [0.05, 0.05], [0.085, 0.03], [0.078, -0.01], [0.05, -0.03], [0, -0.024]].map(([x, y]): [number, number] => [s * x, y]), 0.01, { m: xf([s * 0.024, B + 0.245, -0.006]) }); for (let i = 0; i < 3; i++) box(m(i % 2 ? 'dark' : 'pale'), xf([s * (0.052 + i * 0.018), B + 0.25, -0.0006], [0, 0, s * 0.2]), [0.0075, 0.05, 0.003], sk); }
    eyes(B + 0.282, 0.0125, 0.027, 0.0085); cut(m('pale'), sk, [[0.02, 0.012], [0.05, 0.004], [0.075, -0.018], [0.05, -0.014], [0.02, -0.012]], 0.014, { m: xf([0, B + 0.262, 0]).multiply(EDGE) });
    for (let i = -2; i <= 2; i++) if (worn < 2 || i % 2) cut(m('feather'), sk, [[-0.004, 0], [0.004, 0], [0.012, 0.05], [0.01, 0.12], [0, 0.15], [-0.01, 0.12], [-0.012, 0.05]], 0.002, { m: xf([i * 0.008, B + 0.305, -0.006], [-0.18, 0, -i * 0.2]) });
    for (const s of [-1, 1]) { sweep(m('wrap'), [v3(s * r, B - 0.02, 0), v3(s * 0.036, B - 0.03, 0.004), v3(s * 0.04, B - 0.1, 0.004)], 0.0022, sk, { cols: 4 }); lathe(m('dark'), [[0, 0.004], [0.006, 0], [0.013, -0.03], [0.009, -0.032], [0, -0.012]], xf([s * 0.04, B - 0.1, 0.004]), sk, { cols: 7 }); }
  },
});
