import { Vector3 } from 'three';
import { DEG, lerp, TAU } from '../core/math';
import { sweep } from '../core/builder';
import { ball, box, cyl, lathe, xf } from '../core/prims';
import { along, arc, circle, cut, EDGE, FLAT, reg, rod } from './base';
import { bound } from './arms';
import { filed } from '../parts/worlds';

// Music, games and sport: what is shaken, plucked and blown beside the pipes and drums of quest.ts, and what is played with
// or won.

const v3 = (x: number, y: number, z: number) => new Vector3(x, y, z);

reg({
  id: 'tambourine',
  label: 'Tambourine',
  about: 'A shallow hoop 23 cm across with a skin over one side and five pairs of brass jingles let into it, held by its rim: the hoop stands out from the knuckles (+Z), its skin to -X. `Shake`.',
  kind: 'toy',
  ...filed('ancient medieval-modern'),
  channels: { main: { label: 'Hoop', color: '#a5673a', kind: 'plastic' }, skin: { label: 'Skin', color: '#e6d8b8', kind: 'leather' }, metal: { label: 'Jingles', color: '#d3b04e', kind: 'metal' }, paint: { label: 'Painting', color: '#b0382e', kind: 'leather' } },
  grip: 'handle',
  thick: 0.024,
  build({ m, sk, worn }) {
    const R = 0.115, at = xf([0, 0, R], [0, 0, 90 * DEG]), W = 0.021;
    // the hoop in runs, with a slot between each where a pair of jingles is
    for (let i = 0; i < 5; i++) for (const [a, b, lo, hi] of [[0.17, 1, -W, W], [0, 0.17, -W, -W * 0.5], [0, 0.17, W * 0.5, W]] as const) {
      const a0 = ((i + a + 0.415) / 5) * TAU, a1 = ((i + b + 0.415) / 5) * TAU, n = 6;
      for (let k = 0; k < n; k++) { const q = lerp(a0, a1, (k + 0.5) / n); box(m('main'), at.clone().multiply(xf([R * Math.cos(q), (lo + hi) / 2, R * Math.sin(q)], [0, -q, 0])), [0.007, hi - lo, ((a1 - a0) / n) * R + 0.0014], sk); }
    }
    if (worn < 3) lathe(m('skin'), [[R + 0.0045, W - 0.007], [R + 0.0045, W + 0.001], [R - 0.004, W + 0.003], [0, W + 0.003], [0, W + 0.001], [R - 0.005, W]], at, sk, { cols: 26 });
    const P = W + 0.0038;
    if (worn < 3) { lathe(m('paint'), [[0.088, P], [0.083, P]], at, sk, { cols: 26 }); for (let i = 0; i < 8; i++) box(m('paint'), at.clone().multiply(xf([0.045 * Math.cos(i * TAU / 8), P, 0.045 * Math.sin(i * TAU / 8)], [0, -i * TAU / 8, 0])), [0.03, 0.0008, 0.008], sk); lathe(m('paint'), [[0.018, P], [0, P]], at, sk, { cols: 12 }); }
    for (let i = 0; i < 5; i++) {
      if (worn >= 2 && i === 3) continue;
      const q = ((i + 0.5) / 5) * TAU, c = v3(R * Math.cos(q), 0, R * Math.sin(q)).applyMatrix4(at);
      for (const s of [-1, 1]) lathe(m('metal'), [[0, 0.0014], [0.005, 0.0016], [0.0155, 0], [0.0155, -0.0008], [0.005, 0.0006], [0, 0.0004]], xf([c.x + s * 0.0042, c.y, c.z], [0, 0, 90 * DEG + s * 0.12]), sk, { cols: 12 });
    }
  },
});

reg({
  id: 'smallharp',
  label: 'Small harp',
  about: 'A harp for the lap or the arm, 62 cm high: its curved pillar in the left fist, the neck over it with a row of pegs, the sound box slanting away towards the palm (-Z) and twelve strings between. `Strum`.',
  kind: 'toy',
  ...filed('ancient medieval-machine norse europe africa nile | fantasy'),
  channels: { main: { label: 'Wood', color: '#8a5530', kind: 'plastic' }, box: { label: 'Sound box', color: '#b9824a', kind: 'plastic' }, trim: { label: 'Pegs', color: '#d8d0b8', kind: 'metal' }, string: { label: 'Strings', color: '#efe6cc', kind: 'plastic', ink: false }, gold: { label: 'Carving', color: '#c9a040', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.012 * hand, foot = v3(0, -0.36, -0.05), top = v3(0, 0.2, -0.02), far = v3(0, 0.1, -0.29);
    // the pillar bows out ahead and carries a carved head; the neck dips and rises; the box runs from the foot to the far end of the neck
    sweep(m('main'), [foot, v3(0, -0.2, 0.004), v3(0, -0.05, 0), v3(0, 0.06, 0), v3(0, 0.15, 0.004), top], (f) => r * (1.12 - 0.2 * Math.sin(Math.PI * f)), sk, { cols: 9, caps: true });
    sweep(m('main'), [top.clone().add(v3(0, 0.005, 0.02)), v3(0, 0.165, -0.08), v3(0, 0.115, -0.16), v3(0, 0.1, -0.23), far], (): [number, number] => [0.0125, 0.0155], sk, { cols: 8, caps: true });
    const beast = top.clone().add(v3(0, 0.018, 0.026)); ball(m('gold'), xf(beast.toArray(), [0.5, 0, 0], [0.016, 0.018, 0.026]), sk, { rows: 6, cols: 9 }); cut(m('gold'), sk, [[0, 0.01], [0.012, 0.03], [0.004, 0.042], [-0.012, 0.02]], 0.006, { m: xf([0, beast.y, beast.z - 0.01]).multiply(EDGE) });
    const dir = far.clone().sub(foot).normalize(), nrm = v3(0, dir.z, -dir.y).negate(), L = far.distanceTo(foot), on = (f: number, o = 0) => foot.clone().addScaledVector(dir, f * L).addScaledVector(nrm, o);
    sweep(m('box'), [on(0, -0.012), on(0.06, -0.018), on(0.5, -0.016), on(0.94, -0.012), on(1, -0.008)], (f) => { const w = lerp(0.062, 0.03, f) * (f < 0.03 ? 0.7 : 1); return [w, lerp(0.034, 0.018, f)] as [number, number]; }, sk, { cols: 10, caps: true, up: nrm });
    for (const f of [0.28, 0.62]) for (const x of [-0.022, 0.022]) lathe(m('main'), [[0.0085, 0], [0, 0.0006]], along(on(f, 0.0175 - 0.01 * f).add(v3(x * (1.2 - f * 0.6), 0, 0)), nrm), sk, { cols: 10 });
    for (let i = 0; i < 12; i++) {
      if (worn >= 2 && (i === 4 || (worn >= 3 && i % 5 === 0))) continue;
      const f = i / 11, a = on(lerp(0.16, 0.93, f), 0.014), nz = lerp(-0.04, -0.27, f), ny = nz > -0.16 ? lerp(0.155, 0.108, (nz + 0.04) / -0.12) : lerp(0.108, 0.098, (nz + 0.16) / -0.11);
      sweep(m('string'), [a, v3(0.006, ny, nz)], 0.0011, sk, { cols: 3 }); cyl(m('trim'), xf([0.008, ny, nz], [0, 0, 90 * DEG]), 0.0034, 0.0034, 0.026, sk, 6);
    }
    for (const y of [-0.12, 0.09]) rod(m('gold'), sk, r * 1.22, y - 0.006, y + 0.006, { segs: 9 });
  },
});

/** The trumpet: where its mouthpiece is, and where the other hand has it. */
export const TRUMPET = { mouth: [0, 0.062, -0.235] as [number, number, number], other: [0.013, 0.02, 0.104] as [number, number, number] };
reg({
  id: 'trumpet',
  label: 'Trumpet',
  about: 'A brass trumpet with three valves: the right fist round the valves with its fingers over their tops, the mouthpiece 23 cm behind it (-Z) and the bell 30 cm ahead (+Z), the tube 6 cm over the fist. `PlayTrumpet`.',
  kind: 'toy',
  ...filed('steam-modern'),
  channels: { main: { label: 'Brass', color: '#d9ad48', kind: 'metal' }, trim: { label: 'Valves & mouthpiece', color: '#d5dade', kind: 'metal' }, dark: { label: 'Finger rings', color: '#8f6f2c', kind: 'metal' } },
  grip: 'handle',
  thick: [0.021, 0.064],
  build({ m, sk, worn }) {
    const [, y, mz] = TRUMPET.mouth, tube = (pts: Vector3[], r = 0.0062) => sweep(m('main'), pts, r, sk, { cols: 7, caps: true });
    // the valves, side by side along Z through the fist, their caps and the finger buttons over them
    for (const [i, z] of [-0.022, 0, 0.022].entries()) { cyl(m('main'), xf([0, 0.002, z]), 0.0102, 0.0102, 0.108, sk, 10); for (const e of [0.058, -0.054]) cyl(m('trim'), xf([0, e, z]), 0.0112, 0.0112, 0.008, sk, 10); rod(m('trim'), sk, 0.0032, 0.06, 0.078 - (worn >= 2 && i === 1 ? 0.012 : 0), { z }); cyl(m('trim'), xf([0, 0.08 - (worn >= 2 && i === 1 ? 0.012 : 0), z]), 0.0078, 0.0078, 0.004, sk, 10); }
    // the lead pipe from the mouthpiece, round the bow ahead and back into the valves; the bell's own tube back round behind and out ahead
    tube([v3(0.012, y, mz + 0.045), v3(0.014, y, -0.08), v3(0.014, y, 0.1), v3(0.014, y - 0.012, 0.142), v3(0.014, y - 0.045, 0.15), v3(0.014, 0.0, 0.142), v3(0.012, -0.012, 0.1), v3(0.006, -0.014, 0.03)]);
    tube([v3(-0.004, -0.014, -0.028), v3(-0.012, -0.014, -0.1), v3(-0.014, 0.0, -0.142), v3(-0.014, y - 0.03, -0.15), v3(-0.014, y - 0.006, -0.138), v3(-0.013, y + 0.002, -0.1), v3(-0.006, y + 0.004, 0.06)]);
    sweep(m('trim'), [v3(0, y, mz), v3(0.004, y, mz + 0.03), v3(0.012, y, mz + 0.05)], (f) => 0.0058 - 0.0016 * Math.sin(Math.PI * f), sk, { cols: 8 });
    lathe(m('trim'), [[0.005, 0.03], [0.0068, 0.014], [0.0124, 0.004], [0.0132, 0], [0.0105, -0.0012], [0.003, 0.009]], along(v3(0, y, mz), v3(0, 0, 1)), sk, { cols: 12 });
    const dent = worn >= 3 ? 0.007 : 0;
    lathe(m('main'), [[0.0062, 0.04], [0.0074, 0.12], [0.011, 0.19], [0.019, 0.24], [0.034, 0.275], [0.061, 0.302], [0.063, 0.304], [0.061, 0.306], [0.032, 0.279], [0.012, 0.215], [0, 0.18]], along(v3(-0.004, y + 0.004, 0), v3(0, 0, 1)), sk, { cols: 20, warp: (q, a, i) => { if (i > 4 && i < 9) q.multiplyScalar(1).setX(q.x + dent * Math.max(0, Math.cos(a * 1 - 1))); } });
    for (const z of [-0.06, 0.066]) sweep(m('main'), [v3(0.014, y, z), v3(-0.012, y + 0.003, z)], 0.003, sk, { cols: 5 });
    sweep(m('main'), [v3(0.014, y, 0.104), v3(0.013, -0.012, 0.1)], 0.0075, sk, { cols: 7, up: v3(0, 0, 1) }); // what the left hand is round
    sweep(m('dark'), arc(0, y - 0.017, 0.012, 20, 330, 12).map(([z, q]) => v3(0.014, q, z + 0.104)), 0.0024, sk, { cols: 5 });
    sweep(m('dark'), [v3(0.0, y + 0.006, 0.03), v3(-0.004, y + 0.02, 0.034), v3(-0.004, y + 0.02, 0.05)], 0.0026, sk, { cols: 5, caps: true });
  },
  spots: () => ({ mouth: TRUMPET.mouth, other: TRUMPET.other }),
});

/** The pan pipes: where the lips are, over the middle of the raft. */
export const PANPIPES = { mouth: [0.008, 0.052, 0.075] as [number, number, number], half: 0.075 };
reg({
  id: 'panpipes',
  label: 'Pan pipes',
  about: 'Ten reeds from long to short, bound side by side with cord between two slats: the right hand has the longer end between its thumb and its flat fingers, the raft going on past the knuckles (+Z) to the other hand, 15 cm on, its open mouths 5 cm over the hands (+Y) and its near side to +X. `PlayPanpipes` slides it along the lips.',
  kind: 'toy',
  ...filed('ancient medieval-modern mediterranean americas europe eastasia | fantasy'),
  channels: { main: { label: 'Reeds', color: '#c9a45e', kind: 'straw' }, slat: { label: 'Slats', color: '#7a5230', kind: 'plastic' }, trim: { label: 'Cord', color: '#a8382e', kind: 'cloth' } },
  grip: 'handle',
  thick: 0.02,
  wide: true,
  build({ m, sk, worn }) {
    const N = 10, W = 2 * PANPIPES.half, z = (i: number) => (i / (N - 1)) * W;
    for (let i = 0; i < N; i++) {
      const L = lerp(0.17, 0.065, i / (N - 1)) - (worn >= 3 && i === 3 ? 0.04 : 0), r = 0.0084 - 0.0012 * (i / N);
      cyl(m('main'), xf([0, 0.05 - L / 2, z(i)]), r, r, L, sk, 8);
      lathe(m('slat'), [[r * 0.66, 0.0506], [0, 0.0502]], xf([0, 0, z(i)]), sk, { cols: 8 });
      if (L > 0.1) cyl(m('main'), xf([0, 0.05 - L * 0.62, z(i)]), r * 1.12, r * 1.12, 0.0036, sk, 8);
    }
    for (const s of [-1, 1]) for (const [y, tilt] of [[0.018, 0], [-0.012, 0.1]] as const) box(m('slat'), xf([s * 0.0094, y + tilt * 0.1, W / 2], [-tilt, 0, 0]), [0.0036, 0.0095, W + 0.018], sk);
    for (let i = 0; i < 5; i++) if (worn < 2 || i !== 2) for (const s of [-1, 1]) box(m('trim'), xf([s * 0.0116, 0.018, 0.008 + i * 0.034], [-0.55, 0, 0]), [0.0022, 0.02, 0.0028], sk);
    for (const e of [-0.0088, W + 0.0088]) sweep(m('trim'), [v3(0.012, 0.02, e), v3(0, 0.02, e + Math.sign(e) * 0.003), v3(-0.012, 0.02, e)], 0.0024, sk, { cols: 4 });
  },
  spots: () => ({ mouth: PANPIPES.mouth, other: [0, 0, 2 * PANPIPES.half] as [number, number, number] }),
});

reg({
  id: 'boneflute',
  label: 'Bone flute',
  about: 'A flute cut from the wing bone of a great bird, 34 cm long with five holes: held as the `pipe` is, its notched mouth 20 cm out past the thumb. The first music there is. `PlayPipe`.',
  kind: 'toy',
  ...filed('prehistoric ancient | norse steppe americas fantasy'),
  channels: { main: { label: 'Bone', color: '#e2d8bd', kind: 'plastic' }, dark: { label: 'Holes & cuts', color: '#4a3a2a', kind: 'felt' }, wrap: { label: 'Sinew', color: '#a5743f', kind: 'straw' } },
  grip: 'handle',
  thick: 0.0176,
  build({ m, sk, worn }) {
    sweep(m('main'), [v3(0, -0.14, -0.004), v3(0, -0.06, 0.001), v3(0, 0.04, 0.002), v3(0, 0.13, 0.0), v3(0, 0.2, -0.002)], (f): [number, number] => { const k = 1 + 0.3 * Math.abs(2 * f - 1) ** 3; return [0.0088 * k, 0.0078 * k]; }, sk, { cols: 9, caps: true });
    for (let i = 0; i < 5; i++) lathe(m('dark'), [[0.0033, 0], [0, 0.0004]], along(v3(0, -0.07 + i * 0.034 + (i > 2 ? 0.01 : 0), 0.0096), v3(0, 0, 1)), sk, { cols: 7 });
    cut(m('dark'), sk, [[-0.004, 0], [0.004, 0], [0.0026, -0.009], [-0.0026, -0.009]], 0.001, { m: xf([0, 0.2015, 0.0088]) }); lathe(m('dark'), [[0.0052, 0.2012], [0, 0.2008]], FLAT, sk, { cols: 8 });
    for (const y of worn >= 2 ? [0.15] : [-0.122, -0.115, 0.15, 0.157]) rod(m('wrap'), sk, 0.0106, y - 0.003, y + 0.003);
    for (let i = 0; i < 6; i++) box(m('dark'), xf([0, 0.098 + i * 0.006, 0.0088], [0, 0, i % 2 ? 0.5 : -0.5]), [0.008, 0.001, 0.0012], sk);
  },
});

reg({
  id: 'conch',
  label: 'Conch',
  about: 'A great spiral shell with its point cut off to blow through: the fist round it with its fingers in the lip, the mouth end 9 cm out past the thumb, the wide pink opening to +Z. `BlowHorn`.',
  kind: 'toy',
  ...filed('prehistoric ancient medieval-steam southseas americas southasia eastasia | fantasy'),
  channels: { main: { label: 'Shell', color: '#e6cfae', kind: 'plastic' }, lip: { label: 'Mouth', color: '#e59a86', kind: 'plastic' }, band: { label: 'Bands', color: '#a5683c', kind: 'plastic' }, trim: { label: 'Mouthpiece & cord', color: '#c9a040', kind: 'metal' } },
  grip: 'handle',
  thick: [0.06, 0.048],
  wide: true,
  build({ m, sk, worn }) {
    // turned about Y: the spire above the fist, a shoulder with knobs, the body narrowing to a canal under the hand
    const knob = (q: Vector3, a: number, i: number) => { if (i === 4 || i === 5) { const k = 1 + 0.16 * Math.max(0, Math.cos(a * 7)) ** 2; q.x *= k; q.z *= k; } const w = 1 + 0.05 * Math.sin(a + i * 1.1); q.x *= w; q.z *= w; };
    lathe(m('main'), [[0.0085, 0.078], [0.014, 0.068], [0.013, 0.063], [0.026, 0.05], [0.05, 0.026], [0.055, 0.014], [0.048, -0.006], [0.036, -0.05], [0.022, -0.098], [0.012, -0.135], [0, -0.142]], xf([0, 0, 0.012]), sk, { cols: 21, warp: knob });
    for (const [y, r] of [[0.004, 0.0535], [-0.022, 0.0445], [-0.046, 0.0378]]) lathe(m('band'), [[r - 0.002, y + 0.005], [r + 0.0012, y], [r - 0.003, y - 0.005]], xf([0, 0, 0.012]), sk, { cols: 21 });
    // the lip, a leaf thrown open to the front and one side, pink within
    const edge = [[0.02, 0.034, 0.038], [0.03, 0.022, 0.066], [0.034, -0.008, 0.078], [0.032, -0.05, 0.07], [0.026, -0.094, 0.048], [0.012, -0.128, 0.026]].map(([x, y, z]) => v3(x, y, z)), root = [[0.004, 0.03, 0.04], [-0.002, 0.016, 0.054], [-0.004, -0.012, 0.05], [-0.004, -0.05, 0.042], [0, -0.092, 0.03], [0.004, -0.126, 0.02]].map(([x, y, z]) => v3(x, y, z));
    const mid = edge.map((e, i) => e.clone().add(root[i]).multiplyScalar(0.5)), out = v3(0.62, 0, -0.78), wide = (f: number, k = 1): [number, number] => { const i = Math.min(4, Math.floor(f * 5)), g = f * 5 - i; return [0.0024, k * lerp(edge[i].distanceTo(root[i]), edge[i + 1].distanceTo(root[i + 1]), g) * 0.5]; };
    sweep(m('main'), mid.map((q) => q.clone().addScaledVector(out, 0.0022)), (f) => wide(f, 1.06), sk, { cols: 8, caps: true, up: out });
    sweep(m('lip'), mid.map((q) => q.clone().addScaledVector(out, -0.0012)), (f) => wide(f, 0.95), sk, { cols: 8, caps: true, up: out });
    lathe(m('trim'), [[0.0092, 0.07], [0.0098, 0.086], [0.0118, 0.092], [0.0078, 0.093], [0.0045, 0.082]], xf([0, 0, 0.006]), sk, { cols: 10 });
    if (worn < 2) sweep(m('trim'), [v3(0.01, 0.072, 0), v3(-0.02, 0.058, -0.028), v3(-0.034, 0.03, -0.046), v3(-0.034, -0.02, -0.05), v3(-0.024, -0.07, -0.036), v3(-0.008, -0.11, -0.012), v3(0.0, -0.13, 0.006)], 0.0022, sk, { cols: 4 });
  },
  spots: () => ({ mouth: [0, 0.093, 0.004] as [number, number, number] }),
});

reg({
  id: 'chesspiece',
  label: 'Chess piece',
  about: 'The knight of a chess set, 9 cm tall, held by its neck between thumb and forefinger, its foot down (-Y) and its muzzle to +Z. Its square is a spot of it (`foot`). `Give`, `Take`.',
  kind: 'toy',
  ...filed('medieval-modern'),
  channels: { main: { label: 'Piece', color: '#e6d9b8', kind: 'plastic' }, trim: { label: 'Turned rings', color: '#b08d55', kind: 'plastic' }, felt: { label: 'Felt', color: '#3f6b4a', kind: 'felt' } },
  grip: 'item',
  pinch: true,
  build({ m, sk, worn }) {
    const B = -0.058;
    lathe(m('main'), [[0.0165, B + 0.002], [0.0175, B + 0.007], [0.013, B + 0.014], [0.0095, B + 0.02], [0.0105, B + 0.026], [0.007, B + 0.03], [0, B + 0.03]], FLAT, sk, { cols: 14 });
    lathe(m('felt'), [[0.0155, B + 0.002], [0.0155, B], [0, B]], FLAT, sk, { cols: 14 }); lathe(m('trim'), [[0.0172, B + 0.008], [0.0158, B + 0.0095], [0.0172, B + 0.011]], FLAT, sk, { cols: 14 });
    cut(m('main'), sk, [[-0.009, B + 0.029], [0.0075, B + 0.029], [0.0055, B + 0.038], [0.0028, B + 0.046], [0.0105, B + 0.045], [0.0165, B + 0.05], [0.0145, B + 0.059], [0.007, B + 0.069], [0.0025, B + 0.077], ...(worn >= 3 ? [] : [[0.0015, B + 0.084] as [number, number]]), [-0.003, B + 0.077], [-0.0098, B + 0.069], [-0.0125, B + 0.054], [-0.0115, B + 0.04]], 0.0115, { m: EDGE });
    for (const s of [-1, 1]) { ball(m('trim'), xf([s * 0.0058, B + 0.0625, 0.0048], [0, 0, 0], [0.001, 0.0016, 0.0016]), sk, { rows: 3, cols: 5 }); for (let i = 0; i < 4; i++) box(m('trim'), xf([s * 0.0058, B + 0.042 + i * 0.0085, -0.008 - 0.0012 * Math.sin(i)], [0.5, 0, 0]), [0.0008, 0.0055, 0.0014], sk); }
  },
  spots: () => ({ foot: [0, -0.058, 0] as [number, number, number] }),
});

/** The tennis racket: how far out the middle of its strings is. */
export const RACKET = { mid: 0.43, a: 0.125, b: 0.165 };
reg({
  id: 'tennisracket',
  label: 'Tennis racket',
  about: 'A racket 66 cm long with a bound grip in the fist: the middle of its strings 43 cm out past the thumb, its face to +Z, which is what meets the ball. `Serve`; `Attack`.',
  kind: 'toy',
  ...filed('machine modern scifi'),
  channels: { main: { label: 'Frame', color: '#b8342c', kind: 'plastic' }, grip: { label: 'Grip', color: '#24262b', kind: 'leather' }, string: { label: 'Strings', color: '#f0ead2', kind: 'plastic', ink: false }, trim: { label: 'Trim', color: '#e8e8e4', kind: 'plastic' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0145 * hand, { mid: M, a: A, b: B } = RACKET, hoop = circle(0, 0, 1, 28).map(([x, y]) => v3(A * x, M + B * y, 0));
    bound(m('grip'), m('trim'), sk, r, -0.085, 0.075, 5); lathe(m('trim'), [[0, -0.094], [r * 1.3, -0.092], [r * 1.24, -0.08], [r, -0.076]], FLAT, sk, { cols: 8 });
    sweep(m('main'), hoop, (): [number, number] => [0.0056, 0.0105], sk, { closed: true, cols: 6, up: v3(0, 0, 1) });
    sweep(m('trim'), hoop.map((q) => q.clone().sub(v3(0, M, 0)).multiplyScalar(1.046).add(v3(0, M, 0))).slice(3, 12), (): [number, number] => [0.0014, 0.006], sk, { cols: 4, up: v3(0, 0, 1), caps: true });
    for (const s of [-1, 1]) sweep(m('main'), [v3(s * 0.006, 0.07, 0), v3(s * 0.014, 0.15, 0), v3(s * 0.045, 0.24, 0), v3(s * 0.085, 0.305, 0)], (f): [number, number] => [0.0068 - 0.001 * f, 0.0105], sk, { cols: 6, up: v3(0, 0, 1), caps: true });
    for (let i = -5; i <= 5; i++) { const x = i * 0.0215, h = B * Math.sqrt(1 - (x / A) ** 2) - 0.003; if (worn < 3 || i !== 1) sweep(m('string'), [v3(x, M - h, 0), v3(x, M + h, 0)], 0.0011, sk, { cols: 3 }); }
    for (let i = -6; i <= 6; i++) { const y = i * 0.0235, w = A * Math.sqrt(1 - (y / B) ** 2) - 0.003; if (worn < 2 || i !== -2) sweep(m('string'), [v3(-w, M + y, 0.0006), v3(w, M + y, 0.0006)], 0.0011, sk, { cols: 3 }); }
  },
  spots: () => ({ face: [0, RACKET.mid, 0] as [number, number, number] }),
});

/** The golf club: how far the middle of its face is from the lower fist. */
export const GOLFCLUB = 0.86;
reg({
  id: 'golfclub',
  label: 'Golf club',
  about: 'An iron, 1.03 m long, swung with both hands: the lower fist here, the other on the grip above it (-Y), the head 86 cm out past the thumb with its toe to +X and its face to +Z, which is where the ball goes. `Swing`; `Attack`.',
  kind: 'toy',
  ...filed('steam-modern'),
  channels: { main: { label: 'Shaft', color: '#b9bfc4', kind: 'metal' }, head: { label: 'Head', color: '#8f979d', kind: 'metal' }, grip: { label: 'Grip', color: '#24262b', kind: 'rubber' }, trim: { label: 'Ferrule', color: '#b8342c', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.025,
  build({ m, sk, hand, worn }) {
    const L = GOLFCLUB, k = Math.min(1.1, Math.max(0.9, hand));
    lathe(m('grip'), [[0, -0.17], [0.0148 * k, -0.168], [0.0138 * k, -0.155], [0.0095, 0.095], [0.0072, 0.1]], FLAT, sk, { cols: 8 });
    sweep(m('main'), [v3(0, 0.09, 0), v3(0, 0.5, worn >= 3 ? 0.012 : 0), v3(0, L - 0.045, 0)], (f) => 0.0062 - 0.0016 * f, sk, { cols: 7 }); rod(m('trim'), sk, 0.0066, L - 0.09, L - 0.062);
    rod(m('head'), sk, 0.0068, L - 0.064, L + 0.004);
    // the blade: broad at the toe, leaned back so that the ball rises, lines across its face
    const o = xf([0, L, 0], [0.38, 0, 0]), blade: [number, number][] = [[-0.008, -0.012], [0.02, -0.018], [0.062, -0.036], [0.074, -0.03], [0.078, 0.006], [0.07, 0.022], [0.02, 0.022], [-0.006, 0.016]];
    cut(m('head'), sk, blade, 0.0085, { m: o }); cut(m('head'), sk, [[-0.004, 0.008], [0.072, 0.008], [0.07, 0.023], [0.018, 0.023], [-0.006, 0.017]], 0.017, { m: o.clone().multiply(xf([0, 0, -0.003])) });
    for (let i = 0; i < 5; i++) box(m('trim'), o.clone().multiply(xf([0.036, -0.018 + i * 0.007, 0.0044])), [0.04, 0.0013, 0.0006], sk);
  },
  spots: () => ({ face: [0.036, GOLFCLUB, 0.005] as [number, number, number] }),
});

reg({
  id: 'hockeystick',
  label: 'Hockey stick',
  about: 'A long flat stick of laminated wood with a taped blade at its foot, played with both hands: the lower fist here, the other near the top of it, 40 cm on (-Y), the blade 88 cm out past the thumb and lying to +X, its face to +Z. `Swing`, `Attack`.',
  kind: 'toy',
  ...filed('machine modern scifi wasteland'),
  channels: { main: { label: 'Wood', color: '#c9a56a', kind: 'plastic' }, tape: { label: 'Tape', color: '#22252a', kind: 'cloth' }, trim: { label: 'Stripes', color: '#2f5fa8', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.025,
  build({ m, sk, worn }) {
    const L = 0.86;
    box(m('main'), xf([0, (L - 0.44) / 2, 0]), [0.0235, L + 0.44, 0.0165], sk);
    for (let i = 0; i < 6; i++) box(m('tape'), xf([0, -0.425 + i * 0.024, 0]), [0.0255, 0.02, 0.0185], sk);
    for (const y of [0.3, 0.34, 0.38]) box(m('trim'), xf([0, y, 0]), [0.0245, 0.02, 0.0175], sk);
    // the blade bends out of the shaft and is a little hollow to the side it plays with
    const pts = [v3(0, L - 0.03, 0), v3(0.006, L + 0.02, 0), v3(0.05, L + 0.034, 0.002), v3(0.13, L + 0.03, 0.007), v3(worn >= 3 ? 0.2 : 0.26, L + 0.02, 0.018)];
    sweep(m('main'), pts, (f): [number, number] => [lerp(0.016, 0.036, Math.min(1, f * 1.8)), 0.0062], sk, { cols: 6, caps: true, up: v3(0, 1, 0) });
    for (let i = 0; i < (worn >= 2 ? 4 : 7); i++) { const x = 0.07 + i * 0.026; box(m('tape'), xf([x, L + 0.031 - 0.00035 * i * i, 0.003 + x * x * 0.2], [0, -0.05 - 0.02 * i, -0.02]), [0.0225, 0.075, 0.0142], sk); }
  },
});

reg({
  id: 'foil',
  label: 'Fencing foil',
  about: 'A fencer\'s practice sword: a square slender blade 88 cm out past the thumb with a button on its point, a round guard and a cord-bound grip. `Lunge`, `Stab`, `Attack`.',
  kind: 'weapon',
  ...filed('sail-modern'),
  channels: { blade: { label: 'Blade', color: '#c3cad0', kind: 'metal' }, guard: { label: 'Guard', color: '#aeb5bb', kind: 'metal' }, grip: { label: 'Grip', color: '#ded6c2', kind: 'cloth' }, trim: { label: 'Pad & button', color: '#b8342c', kind: 'felt' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0115 * hand, E = worn >= 3 ? 0.62 : 0.88;
    bound(m('grip'), m('guard'), sk, r, -0.075, 0.052, 6); lathe(m('guard'), [[0, -0.1], [0.011, -0.097], [0.0128, -0.086], [r * 0.9, -0.074]], FLAT, sk, { cols: 9 });
    lathe(m('guard'), [[0, 0.063], [0.03, 0.062], [0.046, 0.055], [0.0555, 0.044], [0.057, 0.045], [0.047, 0.0575], [0.03, 0.0655], [0, 0.0665]], FLAT, sk, { cols: 20 }); lathe(m('trim'), [[0.042, 0.054], [0.03, 0.058], [r, 0.0585], [r, 0.055], [0.036, 0.053]], FLAT, sk, { cols: 16 });
    sweep(m('blade'), [v3(0, 0.064, 0), v3(0, 0.3, 0.001), v3(0, 0.6 * (E / 0.88), 0.004), v3(0, E, 0.001)], (f) => 0.0048 - 0.0028 * f, sk, { cols: 4, caps: true }); if (worn < 3) ball(m('trim'), xf([0, E, 0.001], [0, 0, 0], [0.0042, 0.0055, 0.0042]), sk, { rows: 4, cols: 7 });
  },
});

/** The barbell: how far apart the two fists are on it. */
export const BARBELL = { apart: 0.56, long: 1.66 };
reg({
  id: 'barbell',
  label: 'Barbell',
  about: 'A steel bar 1.66 m long with a big and a small plate at each end, in both fists: the right one here with the bar going on past its thumb (+Y) to the other, 56 cm on. `PressBar` puts it up overhead.',
  kind: 'load',
  ...filed('machine modern scifi'),
  channels: { main: { label: 'Bar', color: '#b5bcc2', kind: 'metal' }, plate: { label: 'Plates', color: '#2b2e33', kind: 'rubber' }, trim: { label: 'Small plates', color: '#b8342c', kind: 'rubber' }, collar: { label: 'Collars', color: '#8f979d', kind: 'metal' } },
  grip: 'handle',
  thick: 0.0284,
  build({ m, sk }) {
    const C = BARBELL.apart / 2, H = BARBELL.long / 2;
    rod(m('main'), sk, 0.0138, C - H, C + H, { segs: 10 });
    for (const s of [-1, 1]) {
      const y = (d: number) => C + s * (H - d);
      cyl(m('collar'), xf([0, y(0.14), 0]), 0.023, 0.023, 0.27, sk, 12); cyl(m('collar'), xf([0, y(0.275), 0]), 0.034, 0.034, 0.016, sk, 14);
      lathe(m('plate'), [[0.024, -0.021], [0.05, -0.021], [0.056, -0.014], [0.14, -0.014], [0.148, -0.022], [0.176, -0.022], [0.18, -0.016], [0.18, 0.016], [0.176, 0.022], [0.148, 0.022], [0.14, 0.014], [0.056, 0.014], [0.05, 0.021], [0.024, 0.021]], xf([0, y(0.243), 0]), sk, { cols: 26 });
      lathe(m('trim'), [[0.024, -0.016], [0.1, -0.016], [0.106, -0.01], [0.106, 0.01], [0.1, 0.016], [0.024, 0.016]], xf([0, y(0.203), 0]), sk, { cols: 22 });
      cyl(m('collar'), xf([0, y(0.176), 0]), 0.032, 0.032, 0.018, sk, 10); sweep(m('collar'), [v3(0.03, y(0.176), 0), v3(0.052, y(0.176), 0.012)], 0.005, sk, { cols: 5, caps: true });
    }
  },
  spots: () => ({ other: [0, BARBELL.apart, 0] as [number, number, number] }),
});

reg({
  id: 'trophy',
  label: 'Trophy',
  about: 'A tall gilt cup with two handles and a lid with a star on it, on a dark foot with a plate for the names: held round its stem, 31 cm in all, its foot 11 cm under the fist. `Toast` lifts it to the crowd; `Give`, `Take`.',
  kind: 'token',
  ...filed('steam-modern scifi'),
  channels: { main: { label: 'Gilt', color: '#dcb04a', kind: 'metal' }, foot: { label: 'Foot', color: '#3a2a22', kind: 'plastic' }, plate: { label: 'Plate', color: '#d9dde0', kind: 'metal' } },
  grip: 'handle',
  build({ m, sk, hand, worn }) {
    const r = 0.0125 * hand;
    lathe(m('foot'), [[0, -0.115], [0.044, -0.115], [0.044, -0.078], [0.038, -0.072], [0, -0.072]], FLAT, sk, { cols: 16 }); box(m('plate'), xf([0, -0.096, 0.0425]), [0.036, 0.018, 0.004], sk);
    lathe(m('main'), [[0.034, -0.072], [0.03, -0.066], [r * 1.2, -0.052], [r, -0.04], [r, 0.036], [r * 1.5, 0.044], [r * 1.1, 0.052], [0.026, 0.064], [0.046, 0.09], [0.053, 0.125], [0.05, 0.142], [0.054, 0.146], [0.05, 0.149], [0, 0.149]], FLAT, sk, { cols: 18 });
    for (const s of [-1, 1]) if (worn < 3 || s > 0) sweep(m('main'), [v3(s * 0.05, 0.132, 0), v3(s * 0.076, 0.14, 0), v3(s * 0.088, 0.118, 0), v3(s * 0.076, 0.088, 0), v3(s * 0.05, 0.078, 0), v3(s * 0.038, 0.078, 0)], (f) => 0.005 - 0.0016 * Math.abs(2 * f - 1), sk, { cols: 6, caps: true });
    if (worn < 2) { lathe(m('main'), [[0.051, 0.148], [0.044, 0.158], [0.02, 0.17], [0.007, 0.174], [0.0055, 0.182], [0, 0.182]], FLAT, sk, { cols: 18 }); const star = Array.from({ length: 10 }, (_, i): [number, number] => { const a = (i / 10) * TAU + Math.PI / 2, q = i % 2 ? 0.0065 : 0.0152; return [q * Math.cos(a), 0.194 + q * Math.sin(a)]; }); cut(m('main'), sk, star, 0.005); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; ball(m('main'), xf([0.0385 * Math.cos(a), 0.0795, 0.0385 * Math.sin(a)], [0, -a, 0], [0.004, 0.0105, 0.0052]), sk, { rows: 4, cols: 6 }); }
  },
  spots: () => ({ foot: [0, -0.115, 0] as [number, number, number] }),
});
