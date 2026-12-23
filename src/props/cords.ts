import { Matrix4, Vector3 } from 'three';
import { Skin } from '../core/bones';
import { Sink, sweep } from '../core/builder';
import { TAU } from '../core/math';
import { ball, box, cyl, lathe, sheet, xf } from '../core/prims';
import { FLAT, reg, rod, type PropDef } from './base';
import { bound } from './arms';
import { hung } from './house';
import { filed, type Filed } from '../parts/worlds';

// Things with a rope to them: what cracks, leads, whirls, is thrown and is let out. The rope is drawn straight along +Z
// in a frame of its own and moves by itself (`PropDef.cords`, `cord.ts`).

/**
 * A length of cord, straight along +Z from `from` to `to`, `r` thick (a radius, or by how far along it is, 0..1), with a
 * ring every `step` metres to bend at: rings a build that thins its meshes leaves where they are.
 */
export function cordTube(sink: Sink, sk: Skin, r: number | ((f: number) => number), from: number, to: number, o: { step?: number; cols?: number; caps?: boolean } = {}): void {
  const n = Math.max(2, Math.round((to - from) / (o.step ?? 0.045))), cols = o.cols ?? 6;
  const pts = Array.from({ length: n + 1 }, (_, i) => new Vector3(0, 0, from + ((to - from) * i) / n)), grid = sink.grids.length / 3;
  sweep(sink, pts, r, sk, { cols, caps: o.caps ?? true });
  const rows = n + 1 + (o.caps === false ? 0 : 2);
  for (let i = 0; i < rows; i++) sink.frame.push(grid, 0, i);
}

/** A line laid in turns beside the thing, for a cord nobody moves: it leaves `at` along +Y (`way` -1: along -Y) and winds about a place `r` ahead (+Z) of it, each turn `step` further to its left. */
export const coiled = (at: [number, number, number], r: number, length: number, step = 0.014, way: 1 | -1 = 1) => (u: number): [number, number, number] => {
  const a = (u * length) / r, w = r * (1 - 0.12 * u);
  return [at[0] + (step * a) / TAU, at[1] + way * w * Math.sin(a), at[2] + r - w * Math.cos(a)];
};

const WHIP = { top: 0.215, long: 2.15, fall: 0.3 };

reg({
  id: 'whip',
  label: 'Whip',
  about: 'A drover\'s whip of plaited hide: a stiff bound handle 32 cm long in the fist, a thong of 2.15 m that is thick where it leaves the handle and thins all the way down, and a light cord at its end that makes the noise. The thong is a cord (`cordOf(whip)`): it goes as the hand does. `Crack`.',
  kind: 'weapon',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Thong', color: '#5b3a24', kind: 'leather' }, grip: { label: 'Handle', color: '#2f2119', kind: 'leather' }, trim: { label: 'Bindings', color: '#a8873f', kind: 'metal' }, fall: { label: 'End cord', color: '#c9b48a', kind: 'straw' } },
  grip: 'handle',
  thick: 0.029,
  build({ m, part, sk, hand, worn }) {
    const r = 0.0138 * hand;
    bound(m('grip'), m('grip'), sk, r, -0.1, 0.08, 5);
    ball(m('grip'), xf([0, -0.108, 0], [0, 0, 0], [r * 1.5, r * 1.3, r * 1.5]), sk, { rows: 5, cols: 8 });
    for (const y of [-0.092, 0.084]) cyl(m('trim'), xf([0, y, 0]), r + 0.0028, r + 0.0028, 0.012, sk, 8);
    // on past the fist, thinner, to where the thong is plaited out of it
    rod(m('main'), sk, r * 0.92, 0.08, WHIP.top, { r1: r * 0.8 });
    cyl(m('trim'), xf([0, WHIP.top - 0.012, 0]), r * 0.98, r * 0.98, 0.012, sk, 8);
    const thong = part('thong'), L = WHIP.long - (worn >= 3 ? WHIP.fall : 0);
    cordTube(thong('main'), sk, (f) => 0.0108 * hand * (1 - f) + 0.0042, 0, WHIP.long - WHIP.fall, { step: 0.05 });
    if (L > WHIP.long - WHIP.fall) cordTube(thong('fall'), sk, 0.0034, WHIP.long - WHIP.fall - 0.02, L, { step: 0.05, cols: 4 });
    // the knot between the two
    ball(thong('fall'), xf([0, 0, WHIP.long - WHIP.fall], [0, 0, 0], [0.0072, 0.0072, 0.012]), sk, { rows: 4, cols: 6 });
  },
  cords: {
    thong: { about: 'the thong, from the top of the handle to the cord at its end', at: [0, WHIP.top - 0.004, 0], out: [0, 1, 0], length: WHIP.long, thick: 0.007, points: 30, taper: 0.1, stiff: 0.12, drag: 0.3, rest: coiled([0, WHIP.top - 0.004, 0], 0.13, WHIP.long) },
  },
});

/**
 * Turns of rope hung from the fist, in the plane of the fist and the forearm: `n` of them `r` across the middle (a radius),
 * the lowest `drop` under the fist (+Z), each a little off the last: side by side through the fist, spread where they hang.
 */
export function turns(sink: Sink, sk: Skin, hand: number, o: { r: number; drop: number; n: number; thick: number }): void {
  const { r: R, drop } = o, at = hung(drop), cy = drop - R - 0.008;
  for (let i = 0; i < o.n; i++) {
    const dx = ((i % 3) - 1) * o.thick * 1.2 * hand, dr = (Math.floor(i / 3) - 0.5) * o.thick * 2.4;
    const pts = Array.from({ length: 20 }, (_, j) => {
      const a = (j / 20) * TAU, low = 0.5 - 0.5 * Math.cos(a - Math.PI / 2);
      return new Vector3(dx * (1 + 1.2 * low) + 0.4 * o.thick * Math.sin(3 * a + i), cy + (R + dr * low) * Math.sin(a) - o.thick * low * (i % 2), (R + dr * low) * Math.cos(a)).applyMatrix4(at);
    });
    sweep(sink, pts, o.thick, sk, { cols: 5, closed: true });
  }
}

/** From the coil in the fist out past the thumb and down beside it: how the end of a line lies while nobody has it. */
const overThumb = (at: [number, number, number], long: number) => (u: number): [number, number, number] => {
  const s = u * long, b = Math.min(s, 0.12), a = (b / 0.12) * Math.PI;
  return [at[0], at[1] + 0.038 * (1 - Math.cos(a)), at[2] + 0.038 * Math.sin(a) * 0.4 + Math.max(0, s - 0.09)];
};

const LEAD = { long: 1.75, hook: 0.085 };

reg({
  id: 'leadrope',
  label: 'Lead rope',
  about: 'A lead rope of soft plaited cord in the fist: 1.75 m of it out behind the little finger to a brass snap for the ring of a halter, and a tail of half a metre past the thumb. Its end is the beast\'s: `cordOf(rope).tie(horse, [0, 1.3, 0.6])`, a place on it; `Lead` has it fast behind the right shoulder until then.',
  kind: 'tool',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Rope', color: '#a8894f', kind: 'straw' }, wrap: { label: 'Binding', color: '#6a3a2a', kind: 'leather' }, trim: { label: 'Snap', color: '#b0893e', kind: 'metal' } },
  grip: 'handle',
  thick: 0.026,
  build({ m, part, sk, hand, worn }) {
    rod(m('main'), sk, 0.0092 * hand, -0.062, 0.062);
    const rope = part('rope'), L = LEAD.long;
    cordTube(rope('main'), sk, 0.0092, 0, L);
    // the snap: its eye bound into the rope, the swivel and the hook
    cyl(rope('wrap'), xf([0, 0, L - 0.035], [Math.PI / 2, 0, 0]), 0.0118, 0.0118, 0.05, sk, 8);
    cyl(rope('trim'), xf([0, 0, L + 0.012], [Math.PI / 2, 0, 0]), 0.009, 0.009, 0.024, sk, 8);
    sweep(rope('trim'), Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * 1.72 * Math.PI; return new Vector3(0.0165 * Math.sin(a), 0, L + 0.05 - 0.026 * Math.cos(a)); }), 0.0046, sk, { cols: 6, caps: true });
    const tail = part('tail');
    cordTube(tail('main'), sk, 0.0092, 0, 0.5);
    cyl(tail('wrap'), xf([0, 0, 0.47], [Math.PI / 2, 0, 0]), 0.0118, 0.0118, 0.03, sk, 8);
    if (worn >= 2) for (const s of [-1, 0, 1]) sweep(tail('main'), [new Vector3(0, 0, 0.485), new Vector3(s * 0.009, 0.004 * s, 0.535)], 0.0034, sk, { cols: 4, caps: true });
  },
  cords: {
    rope: { about: 'the rope to the beast\'s halter, out behind the little finger', at: [0, -0.058, 0], out: [0, -1, 0], length: LEAD.long, thick: 0.0092, stiff: 0.05, drag: 0.8, weight: 0.12, tip: LEAD.hook, tipThick: 0.012, rest: coiled([0, -0.058, 0], 0.11, LEAD.long, 0.02, -1) },
    tail: { about: 'its end, past the thumb', at: [0, 0.058, 0], out: [0, 1, 0], length: 0.5, thick: 0.0092, stiff: 0.05, drag: 0.8, rest: overThumb([0, 0.058, 0], 0.5) },
  },
});

const SLING = { long: 0.66, pouch: 0.1, stone: [0, 0.011, 0.05] as const, r: 0.0235 };

reg({
  id: 'sling',
  label: 'Sling',
  about: 'A shepherd\'s sling: two plaited strings of 66 cm from the fist to a leather pouch with a round stone in it. It swings from the fist and stands out as it is whirled; let go (`cordOf(sling).loose()`, which `Sling` does at its `launch`) the stone is gone and the pouch hangs open. The stone in the air is the game\'s.',
  kind: 'weapon',
  ...filed('prehistoric ancient medieval'),
  channels: { main: { label: 'Strings', color: '#b59a68', kind: 'straw' }, pouch: { label: 'Pouch', color: '#6d4a2f', kind: 'leather' }, stone: { label: 'Stone', color: '#8d8a83', kind: 'plastic' } },
  grip: 'handle',
  thick: 0.02,
  build({ m, part, sk, hand, worn }) {
    rod(m('main'), sk, 0.0062 * hand, -0.06, 0.05);
    ball(m('main'), xf([0, -0.066, 0], [0, 0, 0], [0.011, 0.012, 0.011]), sk, { rows: 4, cols: 6 });
    const s = part('strings'), L = SLING.long, [cx, cy, cz] = SLING.stone;
    // the two strings, together at the fist and either side of the stone at the pouch
    for (const side of [-1, 1]) {
      const n = 15, pts = Array.from({ length: n + 1 }, (_, i) => { const f = i / n; return new Vector3(side * (0.0055 + 0.0165 * f ** 5), 0, f * (L + 0.012)); }), grid = s('main').grids.length / 3;
      sweep(s('main'), pts, 0.0044, sk, { cols: 5, caps: true });
      for (let i = 0; i < n + 3; i++) s('main').frame.push(grid, 0, i);
    }
    ball(s('pouch'), xf([0, -0.004, L + cz], [0, 0, 0], [0.028, 0.0215, SLING.pouch / 2]), sk, { rows: 7, cols: 10 });
    if (worn < 3) ball(s('stone'), xf([cx, cy, L + cz], [0, 0, 0], SLING.r), sk, { rows: 7, cols: 9 });
  },
  cords: {
    strings: {
      about: 'its two strings and the pouch at their end', at: [0, 0.044, 0], out: [0, 1, 0], length: SLING.long, thick: 0.006, points: 14, weight: 1.6, stiff: 0.02, drag: 0.4, tip: SLING.pouch, tipThick: 0.02,
      opens: {
        thrown: true, rate: 45,
        // (the stone draws together to nothing inside the leather, and the leather falls flat)
        to: (p, o) => {
          const [x, y, z] = SLING.stone;
          if (Math.abs(Math.hypot(p.x - x, p.y - y, p.z - z) - SLING.r) < 0.0009 && p.y > -0.02) o.set(x, -0.004, z);
          else o.set(p.x * 0.8, -0.004 + (p.y + 0.004) * 0.22, p.z);
        },
      },
      rest: overThumb([0, 0.044, 0], SLING.long),
    },
  },
});

const LASSO = { r: 0.15, drop: 0.32, long: 1.5, hand: 1.12, noose: 0.74, shut: 0.055, open: 0.32 };
/** How far to the side a noose is at `z` along it, against its widest. */
const round = (z: number) => Math.sqrt(Math.max(0, 1 - ((z - LASSO.noose / 2) / (LASSO.noose / 2)) ** 2));

reg({
  id: 'lasso',
  label: 'Lasso',
  about: 'A lasso of stiff rope: a coil hung from one fist and out of it the line that the other hand has, with a running noose at its end that opens as it is whirled. Thrown (`cordOf(lasso).fly(at, { holds: true })`), it runs out to 9 m off the coil. `Lasso`; hung from a fist (`CarryHung`), the noose is drawn up beside the coil.',
  kind: 'tool',
  ...filed('sail-modern frontier|wasteland'),
  channels: { main: { label: 'Rope', color: '#c7a669', kind: 'straw' }, trim: { label: 'Honda & bindings', color: '#6b4527', kind: 'leather' } },
  grip: 'handle',
  thick: 0.036,
  hangs: true,
  build({ m, part, sk, hand, worn }) {
    turns(m('main'), sk, hand, { r: LASSO.r, drop: LASSO.drop, n: worn >= 3 ? 4 : 6, thick: 0.0088 });
    for (const s of [-1, 1]) cyl(m('trim'), xf([0, s * 0.056, 0.01]), 0.0185 * hand, 0.0185 * hand, 0.018, sk, 8);
    const line = part('line'), L = LASSO.long;
    cordTube(line('main'), sk, 0.0072, 0, L + 0.01);
    // the noose, drawn up, and the eye it runs through
    sweep(line('main'), Array.from({ length: 30 }, (_, i) => { const a = (i / 30) * TAU, z = LASSO.noose * (0.5 - 0.5 * Math.cos(a)); return new Vector3(LASSO.shut * Math.sin(a), 0, L + z); }), 0.0072, sk, { cols: 5, closed: true });
    cyl(line('trim'), xf([0, 0, L], [Math.PI / 2, 0, 0], [1.3, 1, 1]), 0.0125, 0.0125, 0.034, sk, 8);
  },
  spots: () => ({ foot: [0, 0, LASSO.drop], up: [0, 0, -1] }),
  cords: {
    line: {
      about: 'the line off the coil and the noose at its end', at: [0, 0.05, 0.004], out: [0, 1, 0], length: LASSO.long, idle: 0.2, thick: 0.0072, points: 20, stiff: 0.1, drag: 0.5, weight: 0.5, tip: LASSO.noose, tipThick: 0.012, runs: 9, other: LASSO.hand,
      opens: { to: (p, o) => o.set(p.x + Math.sign(p.x) * (LASSO.open - LASSO.shut) * round(p.z), p.y, p.z), rate: 8, holds: 0.45 },
      rest: overThumb([0, 0.05, 0.004], 0.2),
    },
  },
});

const HOOK = { r: 0.13, drop: 0.28, long: 1.75, hand: 1.05, head: 0.24 };

reg({
  id: 'grapplinghook',
  label: 'Grappling hook',
  about: 'A grappling hook on its line: a coil hung from one fist, and at the end of the line that the other hand swings an iron shank with a ring and four claws. Thrown (`cordOf(hook).fly(at, { holds: true })`), it runs out to 14 m off the coil. `ThrowHook`; hung from a fist (`CarryHung`), the iron hangs beside the coil.',
  kind: 'tool',
  ...filed('medieval-modern wasteland'),
  channels: { main: { label: 'Line', color: '#8d7b58', kind: 'straw' }, trim: { label: 'Bindings', color: '#4b3a28', kind: 'straw' }, iron: { label: 'Iron', color: '#4a4e53', kind: 'metal' } },
  grip: 'handle',
  thick: 0.034,
  hangs: true,
  build({ m, part, sk, hand, worn }) {
    turns(m('main'), sk, hand, { r: HOOK.r, drop: HOOK.drop, n: 6, thick: 0.0078 });
    for (const s of [-1, 1]) cyl(m('trim'), xf([0, s * 0.055, 0.01]), 0.0175 * hand, 0.0175 * hand, 0.022, sk, 8);
    const line = part('line'), L = HOOK.long, iron = line('iron');
    cordTube(line('main'), sk, 0.0064, 0, L + 0.005);
    cyl(line('trim'), xf([0, 0, L - 0.03], [Math.PI / 2, 0, 0]), 0.0105, 0.0105, 0.05, sk, 7);
    // ring, shank, and the claws: out from the foot of the shank and back towards the line, each drawn to a point
    sweep(iron, Array.from({ length: 10 }, (_, i) => new Vector3(0.017 * Math.sin((i / 10) * TAU), 0, L + 0.018 - 0.017 * Math.cos((i / 10) * TAU))), 0.0048, sk, { cols: 5, closed: true });
    sweep(iron, [new Vector3(0, 0, L + 0.032), new Vector3(0, 0, L + 0.12), new Vector3(0, 0, L + HOOK.head - 0.02)], 0.0098, sk, { cols: 7, caps: true });
    cyl(iron, xf([0, 0, L + HOOK.head - 0.034], [Math.PI / 2, 0, 0]), 0.0165, 0.0165, 0.03, sk, 8);
    for (let k = 0; k < (worn >= 3 ? 3 : 4); k++) {
      const a = k * 0.25 * TAU + TAU / 8, claw: [number, number][] = [[0.004, HOOK.head - 0.028], [0.036, HOOK.head - 0.008], [0.072, HOOK.head - 0.026], [0.094, HOOK.head - 0.066], [0.1, HOOK.head - 0.108]];
      sweep(iron, claw.map(([r, z]) => new Vector3(r * Math.cos(a), r * Math.sin(a), L + z)), (f) => 0.0096 * (1 - 0.72 * f * f), sk, { cols: 6, caps: true });
    }
  },
  spots: () => ({ foot: [0, 0, HOOK.drop], up: [0, 0, -1] }),
  cords: {
    line: { about: 'the line off the coil and the iron at its end', at: [0, 0.05, 0.004], out: [0, 1, 0], length: HOOK.long, idle: 0.2, thick: 0.0064, points: 20, stiff: 0.03, drag: 0.25, weight: 2.2, tip: HOOK.head, tipThick: 0.07, runs: 14, other: HOOK.hand, rest: overThumb([0, 0.05, 0.004], 0.2) },
  },
});

reg({
  id: 'climbingrope',
  label: 'Climbing rope',
  about: 'A climber\'s rope of bright sheathed cord, coiled and bound at the top with its own end and a steel snap link through it: it hangs from the fist to +Z, its foot 42 cm down. `CarryHung`.',
  kind: 'load',
  ...filed('modern scifi wasteland'),
  channels: { main: { label: 'Rope', color: '#d2452f', kind: 'cloth' }, fleck: { label: 'Binding', color: '#2f6fa8', kind: 'cloth' }, trim: { label: 'Snap link', color: '#b9c0c6', kind: 'metal' } },
  grip: 'handle',
  thick: 0.038,
  hangs: true,
  build({ m, sk, hand, worn }) {
    turns(m('main'), sk, hand, { r: 0.2, drop: 0.42, n: worn >= 3 ? 6 : 9, thick: 0.0066 });
    // bound round under the fist, the end tucked through and hanging
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) cyl(m('fleck'), xf([0, s * (0.05 + 0.0128 * i), 0.012 + 0.003 * i], [s * 0.07 * i, 0, 0]), (0.0205 + 0.0008 * i) * hand, (0.0205 + 0.0008 * i) * hand, 0.0118, sk, 9);
    const drop: [number, number, number][] = [[0.014, 0.1, 0.03], [0.034, 0.108, 0.1], [0.038, 0.1, 0.18], [0.034, 0.094, 0.25]];
    sweep(m('fleck'), drop.map((p) => new Vector3(...p)), 0.0066, sk, { cols: 6, caps: true });
    // the snap link on the binding
    sweep(m('trim'), Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * TAU; return new Vector3(-0.03 - 0.004 * Math.cos(a), -0.086 + 0.02 * Math.sin(a) * (1 + 0.25 * Math.cos(a)), 0.062 - 0.044 * Math.cos(a)); }), 0.0048, sk, { cols: 6, closed: true });
  },
  spots: () => ({ foot: [0, 0, 0.42], up: [0, 0, -1] }),
});

const HOSE = { long: 2.7, r: 0.033, back: -0.17 };

reg({
  id: 'firehose',
  label: 'Fire hose',
  about: 'A fire hose under water: a brass branch with a lever and a black nozzle, one fist round its handle and the other hand on it 27 cm ahead, the water out past the thumb; and 2.7 m of thick woven hose behind the fist, which lies on the ground and drags. Its far end is the pump\'s: `cordOf(hose).tie(pump)`. `Hose`; the jet is the game\'s.',
  kind: 'tool',
  ...filed('steam-scifi'),
  channels: { main: { label: 'Hose', color: '#c9b98c', kind: 'cloth' }, stripe: { label: 'Stripe', color: '#a8322a', kind: 'cloth' }, brass: { label: 'Branch', color: '#b98f3c', kind: 'metal' }, grip: { label: 'Nozzle & handle', color: '#26282b', kind: 'rubber' } },
  grip: 'handle',
  thick: 0.036,
  build({ m, part, sk, hand, worn }) {
    // the branch: a coupling, the handle the fist is on, the body with its lever, and the nozzle
    cyl(m('brass'), xf([0, HOSE.back + 0.03, 0]), 0.041, 0.041, 0.062, sk, 10);
    for (const y of [0.006, 0.054]) cyl(m('brass'), xf([0, HOSE.back + y, 0]), 0.045, 0.045, 0.012, sk, 10);
    for (let k = 0; k < 3; k++) box(m('brass'), xf([0.046 * Math.cos(k * TAU / 3 + 0.5), HOSE.back + 0.03, 0.046 * Math.sin(k * TAU / 3 + 0.5)]), [0.013, 0.02, 0.013], sk);
    cyl(m('brass'), xf([0, -0.088, 0]), 0.0205 * hand, 0.034, 0.036, sk, 10);
    rod(m('grip'), sk, 0.018 * hand, -0.072, 0.07, { segs: 10 });
    lathe(m('brass'), [[0.018 * hand, 0.068], [0.03, 0.082], [0.036, 0.1], [0.036, 0.2], [0.031, 0.222], [0.029, 0.34]], FLAT, sk, { cols: 10 });
    ball(m('brass'), xf([0, 0.148, 0], [0, 0, 0], [0.042, 0.034, 0.042]), sk, { rows: 6, cols: 10 });
    // the lever over the valve, laid back: open
    for (const s of [-1, 1]) sweep(m('grip'), [new Vector3(s * 0.043, 0.148, 0), new Vector3(s * 0.045, 0.12, 0.034), new Vector3(s * 0.03, 0.088, 0.062)], 0.006, sk, { cols: 5, caps: true });
    cyl(m('grip'), xf([0, 0.088, 0.062], [0, 0, Math.PI / 2]), 0.0075, 0.0075, 0.066, sk, 6);
    cyl(m('grip'), xf([0, 0.365, 0]), 0.036, 0.031, 0.06, sk, 10);
    for (const y of [0.342, 0.366, 0.39]) cyl(m('brass'), xf([0, y, 0]), 0.0375, 0.0375, 0.006, sk, 10);
    const hose = part('hose'), L = HOSE.long, r = HOSE.r;
    cordTube(hose('main'), sk, r, 0, L, { cols: 9, step: 0.06 });
    // the woven stripe down either side (gone where it has been dragged over years of kerbs)
    if (worn < 3) for (const s of [-1, 1]) {
      const n = Math.round(L / 0.06), g = hose('stripe').grids.length / 3;
      sweep(hose('stripe'), Array.from({ length: n + 1 }, (_, i) => new Vector3(s * (r - 0.001), 0, (i / n) * L)), () => [0.0085, 0.003], sk, { cols: 5, up: new Vector3(0, 1, 0) });
      for (let i = 0; i <= n; i++) hose('stripe').frame.push(g, 0, i);
    }
  },
  cords: {
    hose: { about: 'the hose behind the branch', at: [0, HOSE.back, 0], out: [0, -1, 0], length: HOSE.long, thick: HOSE.r, points: 26, stiff: 0.6, drag: 2.5, rest: (u) => { const s = u * HOSE.long, a = Math.max(0, s - 0.1) / 0.34, w = 0.34 + 0.004 * a; return [0.012 * a, HOSE.back - Math.min(s, 0.1) - w * Math.sin(a), w - w * Math.cos(a)]; } },
  },
});

const REIN = { long: 1.02, off: 1.2, hand: 0.2 };

reg({
  id: 'reins',
  label: 'Reins',
  about: 'A pair of leather reins held in both hands: from the left fist one goes ahead to the bit, and the other across to the right hand (20 cm along it) and from there to the bit on that side; the ends hang down over the withers. Where the bit is, is the mount\'s: `cordOf(reins, \'near\').tie(horse, …)` and `\'off\'`. `DriveCart`, `Ride`.',
  kind: 'tool',
  ...filed('ancient medieval-modern wasteland'),
  channels: { main: { label: 'Leather', color: '#4a2f1f', kind: 'leather' }, trim: { label: 'Buckles', color: '#b0893e', kind: 'metal' } },
  grip: 'handle',
  thick: 0.02,
  build({ m, part, sk, hand, worn }) {
    rod(m('main'), sk, 0.0075 * hand, -0.05, 0.05);
    const strap = (name: string, L: number, buckle: boolean) => {
      const s = part(name), n = Math.round(L / 0.05), g = s('main').grids.length / 3;
      sweep(s('main'), Array.from({ length: n + 1 }, (_, i) => new Vector3(0, 0, (i / n) * L)), () => [0.0092, 0.0034], sk, { cols: 6, caps: true, up: new Vector3(0, 1, 0) });
      for (let i = 0; i < n + 3; i++) s('main').frame.push(g, 0, i);
      if (buckle) box(s('trim'), xf([0, 0, L - 0.07]), [0.026, 0.011, 0.02], sk);
    };
    strap('near', REIN.long, true);
    strap('off', REIN.off, true);
    strap('ends', worn >= 3 ? 0.26 : 0.42, false);
  },
  cords: {
    near: { about: 'the rein on the side of the hand that has them', at: [0, -0.046, 0], out: [0, 0, 1], length: REIN.long, thick: 0.006, points: 14, stiff: 0.02, drag: 1, rest: coiled([0, -0.046, 0], 0.09, REIN.long, 0.02, -1) },
    off: { about: 'the rein on the other side, through the other hand', at: [0, -0.046, 0], out: [0, 0, 1], length: REIN.off, thick: 0.006, points: 18, stiff: 0.02, drag: 1, other: REIN.hand, rest: coiled([0.012, -0.046, 0], 0.115, REIN.off, 0.02, -1) },
    ends: { about: 'their ends, over the thumb', at: [0, 0.046, 0], out: [0, 1, 0], length: 0.42, thick: 0.006, points: 8, stiff: 0.05, drag: 1.5, rest: overThumb([0, 0.046, 0], 0.42) },
  },
});

const NET = { drop: 0.56, r: 0.094, line: 0.075, wide: 1.25, sag: 0.3 };

/** A net gathered in the fist that spreads when it is thrown: what it is, how many cords go round each way, how thick they and their leads are. */
export const netOf = (def: Pick<PropDef, 'id' | 'label' | 'about' | 'kind' | 'channels'> & Filed, o: { mesh: number; cord: number; lead: number }) =>
  reg({
    ...def,
    grip: 'handle',
    thick: 0.03,
    hangs: true,
    build({ m, part, sk, hand, worn }) {
      const { drop: DROP, r: R, line: TOP } = NET, { mesh: N, cord: C, lead: LD } = o, LOBES = 5, LONG = DROP - TOP - 0.03, net = part('net');
      // the hand line: three turns in the fist and an end
      for (let i = 0; i < 3; i++) sweep(m('main'), Array.from({ length: 12 }, (_, j) => new Vector3(0.021 * hand * Math.cos((j / 12) * TAU), 0.024 * (i - 1), 0.012 + 0.03 * Math.sin((j / 12) * TAU))), 0.005, sk, { cols: 5, closed: true });
      sweep(m('main'), [new Vector3(0.018, 0.03, 0.03), new Vector3(0.046, 0.045, 0.09), new Vector3(0.05, 0.04, 0.17)], 0.005, sk, { cols: 5, caps: true });
      cordTube(net('main'), sk, 0.0062, 0, TOP + 0.02, { step: 0.02 });
      // gathered: thin at the top, widest a quarter of the way up from the foot, drawn in a little by the weights (v: 0 the foot, 1 the top)
      const rad = (v: number, a: number) => (0.013 * hand + (R - 0.013) * Math.pow(Math.sin(Math.PI * Math.pow(1 - v, 0.62) * 0.86), 1.3)) * (1 + 0.13 * Math.cos(LOBES * a + 2.2 * v) * (1 - v));
      const P = (v: number, a: number, out = 0) => new Vector3((rad(v, a) + out) * Math.cos(a), (rad(v, a) + out) * Math.sin(a), TOP + (1 - v) * LONG);
      const hint = new Vector3();
      sheet(net('shade'), 18, 30, (u, v, o) => { o.copy(P(1 - v, u * TAU, v > 0.99 ? -rad(0, u * TAU) * 0.7 : 0)); hint.set(Math.cos(u * TAU), Math.sin(u * TAU), 0); }, () => sk, () => hint, true);
      // the mesh: cords wound down both ways over the folds, a few gone where it is rent
      for (let i = 0; i < N; i++)
        for (const s of [1, -1]) {
          if (worn >= 2 && s > 0 && (i === 3 || i === 4)) continue;
          sweep(net('main'), Array.from({ length: 15 }, (_, j) => P(1 - (j / 14) * 0.97, (i / N) * TAU + s * (j / 14) * 2.4, 0.003)), 0.0038 * C, sk, { cols: 5, caps: true });
        }
      // the rim rope and its weights, bunched at the foot
      sweep(net('main'), Array.from({ length: 20 }, (_, j) => P(0.035 + 0.02 * Math.sin(j * 1.9), (j / 20) * TAU, 0.004)), 0.005, sk, { cols: 5, closed: true });
      for (let i = 0; i < 10; i++) {
        if (worn >= 3 && i % 3 === 1) continue;
        ball(net('trim'), new Matrix4().makeScale(0.011 * LD, 0.011 * LD, 0.015 * LD).setPosition(P(0.012 + 0.012 * (i % 2), (i / 10) * TAU + 0.2, 0.006)), sk, { rows: 5, cols: 7 });
      }
      // and spread: a shallow bell of the same cords from its middle to the rim, the weights spaced along that
      const wide = part('spread'), W = NET.wide, S = (f: number, a: number) => new Vector3(W * f * Math.cos(a), W * f * Math.sin(a), TOP + NET.sag * f ** 1.7 * (1 + 0.12 * Math.sin(3 * a + 1)));
      cordTube(wide('main'), sk, 0.0062, 0, TOP + 0.02, { step: 0.02 });
      const M = Math.round((N * 20) / 9);
      for (let i = 0; i < M; i++)
        for (const s of [1, -1]) {
          if (worn >= 2 && s > 0 && i > 5 && i < 9) continue;
          sweep(wide('main'), Array.from({ length: 11 }, (_, j) => { const f = 0.03 + 0.97 * (j / 10) ** 0.8; return S(f, (i / M) * TAU + s * 1.25 * f); }), 0.0042 * C, sk, { cols: 4 });
        }
      sweep(wide('main'), Array.from({ length: 36 }, (_, j) => S(1, (j / 36) * TAU)), 0.0075 * C, sk, { cols: 5, closed: true });
      for (let i = 0; i < 24; i++) {
        if (worn >= 3 && i % 3 === 1) continue;
        ball(wide('trim'), new Matrix4().makeScale(0.015 * LD, 0.015 * LD, 0.019 * LD).setPosition(S(1, (i / 24) * TAU).add(new Vector3(0, 0, 0.008))), sk, { rows: 4, cols: 6 });
      }
    },
    spots: () => ({ foot: [0, 0, NET.drop], up: [0, 0, -1] }),
    cords: {
      net: {
        about: 'the net, on the hand line it hangs by', at: [0, 0, 0.012], length: NET.line, points: 6, thick: 0.006, stiff: 0.1, drag: 1.2, weight: 3, tip: NET.drop - NET.line, tipThick: 0.06, runs: 6,
        opens: { part: 'spread', thrown: true, rate: 5, level: true },
      },
    },
  });

netOf({
  id: 'castnet',
  label: 'Casting net',
  about: 'A round casting net gathered up and hung from the fist by its middle, the hand line in a few turns at the top: the folds swell towards the foot, where the lead weights of its rim hang together. It hangs to +Z, its foot 56 cm from the fist, and swings there. A worn one is rent, and a torn one has lost weights. Thrown (`cordOf(castnet).fly(at)`, which `CastNet` does) it spreads to 2.5 m across on its way and lies flat, the line in the hand still. `CarryHung`, `CastNet`.',
  kind: 'load',
  ...filed('prehistoric ancient medieval-modern wasteland'),
  channels: { main: { label: 'Cords', color: '#b9a67c', kind: 'straw' }, shade: { label: 'Folds', color: '#6f6248', kind: 'cloth' }, trim: { label: 'Weights', color: '#6a6e72', kind: 'metal' } },
}, { mesh: 9, cord: 1, lead: 1 });
