import { ExtrudeGeometry, Matrix4, Path, Shape, Vector2, Vector3 } from 'three';
import { Skin } from '../core/bones';
import { addGeometry, Sink, sweep } from '../core/builder';
import { DEG, TAU } from '../core/math';
import { box, cyl, lathe, xf } from '../core/prims';
import { filed } from '../parts/worlds';
import { circle, EDGE, FLAT, GunId, PropDef, PropDraw, PropMove, reg } from './base';

/**
 * Guns that work, for whoever looks at one from behind it: six archetypes of today and no maker's, in the frame the
 * long guns and the pistol have (`arms.ts`), with what moves on them as nodes of their own (`PropDef.moves`,
 * `propPart`) and the points a hand, an eye, a flash and a spent case need by name (`spots`). And what is thrown and
 * stuck to a door beside them.
 *
 * The parts are named alike on all of them: `magazine`, `bolt` (the slide of the sidearm), `handle` (what cocks it:
 * the charging handle, the pump), `trigger`, and `shell` on the pump gun. So are the spots, metres in the gun's own
 * frame (grip in the fist at the origin, +Y up, +Z the muzzle's way, +X its left):
 *
 *   muzzle              where the shot leaves
 *   port, throw         the ejection port, and the way a case goes out of it (a direction)
 *   magazine            the middle of the magazine where a hand has it; `well` its mouth, `out` the way it leaves (a direction)
 *   fore                where the other hand is; `forward` the way that hand's own line lies there (a direction)
 *   handle              what is pulled to cock it, where the other hand takes it
 *   eye, look           the eye behind the sights, and the way it looks through them (a direction): the sight line
 *   butt                the middle of the butt plate
 */
type V = [number, number, number];
export interface Gun {
  long: boolean;
  muzzle: V;
  port: V;
  magazine: V;
  well: V;
  out: V;
  fore: V;
  handle: V;
  eye: V;
  butt: V;
  moves: Record<string, PropMove>;
}
const Y = 0.07;
const trigger = (z = 0.07, y = 0.034): PropMove => ({ about: 'the trigger, pulled', at: [0, y, z], turn: [22, 0, 0] });
const bolt = (z: number, back: number, y = Y): PropMove => ({ about: 'the bolt behind the ejection port, back', at: [0, y, z], slide: [0, 0, -back] });
const magazine = (at: V, out: V, about = 'the magazine, down out of its well'): PropMove => ({ about, at, slide: [out[0] * 0.2, out[1] * 0.2, out[2] * 0.2] });

export const GUNS: Record<GunId, Gun> = {
  carbine: {
    long: true, muzzle: [0, Y, 0.62], port: [-0.021, Y + 0.004, 0.115], magazine: [0, -0.075, 0.176], well: [0, 0.01, 0.15], out: [0, -0.985, 0.17], fore: [0, 0.04, 0.35], handle: [0, 0.098, -0.06], eye: [0, 0.146, -0.11], butt: [0, 0.05, -0.3],
    moves: { magazine: magazine([0, -0.05, 0.165], [0, -0.985, 0.17]), bolt: bolt(0.115, 0.07), handle: { about: 'the charging handle over the stock, back', at: [0, 0.098, -0.055], slide: [0, 0, -0.07] }, trigger: trigger() },
  },
  compactsmg: {
    long: true, muzzle: [0, Y, 0.43], port: [-0.021, Y + 0.004, 0.12], magazine: [0, -0.1, 0.165], well: [0, 0, 0.165], out: [0, -1, 0], fore: [0, 0.036, 0.3], handle: [0.036, 0.098, 0.25], eye: [0, 0.146, -0.11], butt: [0, 0.055, -0.27],
    moves: { magazine: magazine([0, -0.07, 0.165], [0, -1, 0]), bolt: bolt(0.12, 0.06), handle: { about: 'the cocking knob on the left over the fore-end, back', at: [0.02, 0.098, 0.25], slide: [0, 0, -0.07] }, trigger: trigger() },
  },
  lmg: {
    long: true, muzzle: [0, Y + 0.004, 0.78], port: [-0.026, 0.05, 0.13], magazine: [0.01, -0.07, 0.17], well: [0, 0.012, 0.17], out: [0.1, -0.995, 0], fore: [0, 0.036, 0.38], handle: [-0.05, 0.062, 0.2], eye: [0, 0.166, -0.11], butt: [0, 0.05, -0.33],
    moves: { magazine: magazine([0.01, -0.05, 0.17], [0.1, -0.995, 0], 'the box of the belt, down off the gun'), bolt: bolt(0.13, 0.07, 0.05), handle: { about: 'the cocking handle on the right, back', at: [-0.036, 0.062, 0.2], slide: [0, 0, -0.1] }, trigger: trigger() },
  },
  pumpgun: {
    long: true, muzzle: [0, Y + 0.004, 0.72], port: [-0.021, Y + 0.002, 0.11], magazine: [0, 0.018, 0.13], well: [0, 0.03, 0.14], out: [0, -0.7, -0.71], fore: [0, 0.036, 0.36], handle: [0, 0.036, 0.36], eye: [0, 0.118, -0.12], butt: [0, 0.03, -0.32],
    moves: { bolt: bolt(0.11, 0.08), handle: { about: 'the pump, back along the tube', at: [0, 0.04, 0.36], slide: [0, 0, -0.09] }, trigger: trigger(), shell: { about: 'one cartridge at the loading gate, up into the tube', at: [0, 0.018, 0.13], slide: [0, 0.018, 0.07], loose: true } },
  },
  marksman: {
    long: true, muzzle: [0, Y, 0.78], port: [-0.022, Y + 0.004, 0.125], magazine: [0, -0.06, 0.17], well: [0, 0.006, 0.165], out: [0, -0.995, 0.1], fore: [0, 0.038, 0.38], handle: [0, 0.098, -0.05], eye: [0, 0.148, -0.11], butt: [0, 0.045, -0.33],
    moves: { magazine: magazine([0, -0.04, 0.168], [0, -0.995, 0.1]), bolt: bolt(0.125, 0.08), handle: { about: 'the charging handle over the stock, back', at: [0, 0.098, -0.045], slide: [0, 0, -0.08] }, trigger: trigger() },
  },
  sidearm: {
    long: false, muzzle: [0, 0.062, 0.166], port: [-0.013, 0.07, 0.07], magazine: [0, -0.068, -0.016], well: [0, -0.062, -0.015], out: [0, -0.978, -0.208], fore: [0, -0.012, 0.03], handle: [0, 0.068, -0.02], eye: [0, 0.0865, -0.34], butt: [0, -0.06, -0.02],
    moves: { magazine: magazine([0, -0.066, -0.016], [0, -0.978, -0.208], 'the magazine, down out of the grip'), bolt: { about: 'the slide, back over the fist', at: [0, 0.064, 0.058], slide: [0, 0, -0.036] }, trigger: trigger(0.05, 0.032) },
  },
};
export const GUN_IDS = Object.keys(GUNS) as GunId[];
const points = (id: GunId) => () => {
  const g = GUNS[id];
  return { muzzle: g.muzzle, port: g.port, throw: [-0.86, 0.48, -0.17] as V, magazine: g.magazine, well: g.well, out: g.out, fore: g.fore, forward: (g.long ? [0, 0, 1] : [0, 1, 0]) as V, handle: g.handle, eye: g.eye, look: [0, 0, 1] as V, butt: g.butt };
};

// ---- what they are made of ----------------------------------------------------------------------

/** What is being drawn is for a figure some way off (`PropDraw.plain`): set by `gun` as each begins. */
let plain = false;
const gun = (def: PropDef): void => reg({ ...def, build: (d) => ((plain = !!d.plain), def.build(d), (plain = false)) });

/** A block cut to an outline (z forward and y up), `wide` across, its edges taken off all round by `bevel`: what light runs along when a gun is held under one's nose. */
function block(sink: Sink, sk: Skin, pts: [number, number][], wide: number, o: { x?: number; bevel?: number; holes?: [number, number][][]; m?: Matrix4 } = {}): void {
  const b = Math.min(o.bevel ?? 0.0022, wide * 0.4), shape = new Shape(pts.map(([x, y]) => new Vector2(x, y)));
  for (const h of o.holes ?? []) shape.holes.push(new Path(h.map(([x, y]) => new Vector2(x, y))));
  const m = (o.m ?? EDGE).clone().premultiply(xf([o.x ?? 0, 0, 0])).multiply(new Matrix4().makeTranslation(0, 0, b - wide / 2));
  if (plain) return addGeometry(sink, new ExtrudeGeometry(shape, { depth: wide, bevelEnabled: false, curveSegments: 1 }), m.multiply(new Matrix4().makeTranslation(0, 0, -b)), sk);
  addGeometry(sink, new ExtrudeGeometry(shape, { depth: Math.max(1e-4, wide - 2 * b), bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 1 }), m, sk);
}
const rect = (z0: number, z1: number, y0: number, y1: number): [number, number][] => [[z0, y0], [z1, y0], [z1, y1], [z0, y1]];
/** Along the barrel: a rod or a tube's outside. */
const bar = (sink: Sink, sk: Skin, r: number, z0: number, z1: number, y = Y, o: { x?: number; r1?: number; segs?: number } = {}) => cyl(sink, xf([o.x ?? 0, y, (z0 + z1) / 2], [90 * DEG, 0, 0]), o.r1 ?? r, r, z1 - z0, sk, plain ? 6 : (o.segs ?? 12));
/** A tube one sees through, open at both ends. */
function tube(sink: Sink, sk: Skin, r: number, thick: number, z0: number, z1: number, y: number, cols = 16): void {
  lathe(sink, [[r - thick, z0], [r, z0], [r, z1], [r - thick, z1], [r - thick, z0]], xf([0, y, 0], [90 * DEG, 0, 0]), sk, { cols: plain ? 8 : cols });
}
const screw = (sink: Sink, sk: Skin, x: number, y: number, z: number, r = 0.0035) => plain || cyl(sink, xf([x, y, z], [0, 0, 90 * DEG]), r, r, 0.0025, sk, 8);

/** The pistol grip in the fist: raked, swelling to the palm, ribbed at the front between the fingers. */
function grip(m: PropDraw['m'], d: PropDraw, ch = 'grip'): void {
  const { sk, hand: k } = d;
  block(m(ch), sk, [[-0.024, 0.036], [0.026, 0.036], [0.02, 0.012], [0.014, -0.02], [0.008, -0.05], [0.004, -0.066], [-0.034, -0.06], [-0.032, -0.03], [-0.025, 0]], 0.027 * k, { bevel: 0.006 });
  for (let i = 0; i < 4 && !plain; i++) box(m(ch), xf([0, 0.004 - i * 0.015, 0.0175 - i * 0.0042], [-14 * DEG, 0, 0]), [0.02 * k, 0.006, 0.004], sk);
}
/** The guard round a trigger, under the action. */
function guard(sink: Sink, sk: Skin, z0 = 0.03, z1 = 0.108, y = 0.034): void {
  sweep(sink, [new Vector3(0, y, z0), new Vector3(0, y - 0.026, z0 + 0.012), new Vector3(0, y - 0.032, (z0 + z1) / 2), new Vector3(0, y - 0.026, z1 - 0.008), new Vector3(0, y, z1)], () => [0.0055, 0.0028], sk, { cols: 4, up: new Vector3(1, 0, 0) });
}
function pull(d: PropDraw, z = 0.07, y = 0.034): void {
  const s = d.part('trigger')('trim');
  sweep(s, [new Vector3(0, y + 0.004, z), new Vector3(0, y - 0.01, z + 0.004), new Vector3(0, y - 0.022, z + 0.001), new Vector3(0, y - 0.027, z + 0.005)], () => [0.0035, 0.0025], d.sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
}
/** A rail with its teeth, for a sight. */
function rail(sink: Sink, sk: Skin, z0: number, z1: number, y: number): void {
  block(sink, sk, rect(z0, z1, y - 0.003, y + 0.002), 0.017, { bevel: 0.001 });
  const n = Math.round((z1 - z0) / 0.0125);
  for (let i = 0; i < n && !plain; i++) box(sink, xf([0, y + 0.0035, z0 + (i + 0.5) * ((z1 - z0) / n)]), [0.0205, 0.004, 0.0065], sk);
}
/** An open sight with a lit dot in its window: what is looked through is a frame and nothing, so there is no glass to draw. */
function dot(d: PropDraw, z: number, line: number, foot: number): void {
  const { m, sk } = d;
  block(m('main'), sk, rect(z - 0.026, z + 0.03, foot, foot + 0.012), 0.03);
  // the window: a hood round it, stood on the foot
  const w = 0.0185, h = 0.017, out: [number, number][] = [[-w - 0.0045, line - h - 0.003], [w + 0.0045, line - h - 0.003], [w + 0.0045, line + h - 0.003], [w - 0.002, line + h + 0.0045], [-w + 0.002, line + h + 0.0045], [-w - 0.0045, line + h - 0.003]];
  block(m('main'), sk, out, 0.03, { m: FLAT.clone().premultiply(xf([0, 0, z + 0.006])), bevel: 0.0015, holes: [[[-w, line - h], [w, line - h], [w, line + h - 0.004], [w - 0.004, line + h], [-w + 0.004, line + h], [-w, line + h - 0.004]]] });
  for (const s of [-1, 1]) screw(m('trim'), sk, s * 0.0155, foot + 0.006, z - 0.012);
  cyl(m('trim'), xf([-0.0245, line - 0.006, z + 0.006], [0, 0, 90 * DEG]), 0.005, 0.005, 0.005, sk, 10);
  // the dot, on the line itself: a hair's breadth across from where the eye is
  cyl(m('dot'), xf([0, line, z + 0.012], [90 * DEG, 0, 0]), 0.0011, 0.0011, 0.0004, sk, 8);
}
/** The port on the right side: dark inside, a lip round it, the bolt in it (a part that moves). */
function port(d: PropDraw, x: number, y: number, z: number, long = 0.062, tall = 0.017): void {
  const { m, sk } = d;
  box(m('grip'), xf([-x, y, z]), [0.0022, tall, long], sk);
  for (const s of [-1, 1]) box(m('main'), xf([-x - 0.0005, y + s * (tall / 2 + 0.0015), z]), [0.004, 0.003, long + 0.006], sk);
  const b = d.part('bolt')('trim');
  block(b, sk, rect(z - long / 2 + 0.001, z + long / 2 - 0.001, y - tall / 2 + 0.0015, y + tall / 2 - 0.0015), 0.004, { x: -x - 0.0006, bevel: 0.001 });
  for (let i = 0; i < 3 && !plain; i++) box(b, xf([-x - 0.0028, y, z - 0.016 + i * 0.006]), [0.001, tall - 0.006, 0.002], sk);
}
/** The brass that shows at the top of a magazine that is out. */
const rounds = (sink: Sink, sk: Skin, y: number, z: number, r = 0.0045, long = 0.036) => { if (!plain) for (const [x, u] of [[0.0025, 0], [-0.0025, -0.006]] as const) bar(sink, sk, r, z - long / 2, z + long / 2, y + u, { x, r1: r * 0.55, segs: 8 }); };
/** A case for a magazine: along a line down from the well, ribbed on both sides. */
function box0(d: PropDraw, spine: [number, number][], deep: number, wide: number, ribs = 4): void {
  const s = d.part('magazine')('mag'), { sk } = d, a = spine[0], n = spine.length;
  const side = (k: number): [number, number][] => spine.map(([z, y], i) => {
    const p = spine[Math.max(0, i - 1)], q = spine[Math.min(n - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    return [z - ((q[1] - p[1]) / l) * k * deep * 0.5, y + ((q[0] - p[0]) / l) * k * deep * 0.5];
  });
  block(s, sk, [...side(1), ...side(-1).reverse()], wide, { bevel: 0.0025 });
  const e = spine[n - 1], p = spine[n - 2], turn = Math.atan2(e[0] - p[0], -(e[1] - p[1]));
  // the foot, and the ribs down its sides
  box(s, xf([0, e[1], e[0]], [-turn, 0, 0]), [wide + 0.005, 0.009, deep + 0.006], sk);
  for (let i = 1; i <= ribs && !plain; i++) {
    const f = (i / (ribs + 1)) * (n - 1), k = Math.min(n - 2, Math.floor(f)), t = f - k, z = spine[k][0] + (spine[k + 1][0] - spine[k][0]) * t, y = spine[k][1] + (spine[k + 1][1] - spine[k][1]) * t;
    const lean = Math.atan2(spine[k + 1][0] - spine[k][0], -(spine[k + 1][1] - spine[k][1]));
    box(s, xf([0, y, z], [-lean, 0, 0]), [wide + 0.0025, 0.005, deep * 0.72], sk);
  }
  rounds(d.part('magazine')('brass'), sk, a[1] + 0.005, a[0]);
}
/** A fore-end of slots: what the other hand is on. */
function foreEnd(d: PropDraw, z0: number, z1: number, y0: number, y1: number, wide: number): void {
  const { m, sk } = d, mid = (y0 + y1) / 2, n = Math.max(2, Math.round((z1 - z0) / 0.05));
  block(m('frame'), sk, [[-wide / 2, y0 + 0.01], [-wide / 2 + 0.01, y0], [wide / 2 - 0.01, y0], [wide / 2, y0 + 0.01], [wide / 2, y1 - 0.008], [wide / 2 - 0.008, y1], [-wide / 2 + 0.008, y1], [-wide / 2, y1 - 0.008]], z1 - z0, { m: FLAT.clone().premultiply(xf([0, 0, (z0 + z1) / 2])), bevel: 0.002 });
  for (let i = 0; i < n && !plain; i++) {
    const z = z0 + ((i + 0.5) * (z1 - z0)) / n;
    for (const s of [-1, 1]) block(m('grip'), sk, [[z - 0.016, mid - 0.004], [z - 0.012, mid - 0.0075], [z + 0.012, mid - 0.0075], [z + 0.016, mid - 0.004], [z + 0.016, mid + 0.004], [z + 0.012, mid + 0.0075], [z - 0.012, mid + 0.0075], [z - 0.016, mid + 0.004]], 0.003, { x: s * (wide / 2 - 0.0002), bevel: 0.0008 });
  }
}
/** The end of the barrel: a cage of slots, dark inside. */
function brake(d: PropDraw, r: number, z0: number, z1: number, y = Y): void {
  const { m, sk } = d;
  bar(m('trim'), sk, r, z0, z1, y, { segs: 12 });
  for (let i = 0; i < 3 && !plain; i++) for (const a of [0, 1, 2]) box(m('grip'), xf([Math.sin(a * TAU / 3 + 0.5) * r * 0.8, y + Math.cos(a * TAU / 3 + 0.5) * r * 0.8, z0 + ((i + 1) * (z1 - z0)) / 4], [0, 0, -(a * TAU / 3 + 0.5)]), [r * 0.9, r * 0.5, (z1 - z0) * 0.14], sk);
  bar(m('grip'), sk, r * 0.5, z1 - 0.001, z1 + 0.0006, y, { segs: 10 });
}
const SLIDE_RAIL = 0.103;

const CHANNELS = {
  main: { label: 'Receiver & barrel', color: '#41454b', kind: 'metal' as const },
  frame: { label: 'Fore-end & stock', color: '#4a4d45', kind: 'plastic' as const },
  grip: { label: 'Grips & recesses', color: '#1f2124', kind: 'rubber' as const },
  trim: { label: 'Bare metal', color: '#8b9096', kind: 'metal' as const },
  mag: { label: 'Magazine', color: '#54575a', kind: 'metal' as const },
  brass: { label: 'Cartridges', color: '#c79a45', kind: 'metal' as const },
};
const { mag: _box, ...NO_BOX } = CHANNELS;
const DOT = { dot: { label: 'Dot of the sight', color: '#ff3b2a', kind: 'glow' as const } };
/** A receiver in two halves with its pins, the hump behind it that the stock goes into, and the well a magazine goes up in. */
function receiver(d: PropDraw, z1: number, well: [number, number, number], wide = 0.036): void {
  const { m, sk } = d, [w0, w1, wy] = well;
  block(m('main'), sk, [[-0.062, 0.058], [z1, 0.058], [z1, 0.092], [z1 - 0.008, 0.099], [-0.05, 0.099], [-0.062, 0.09]], wide);
  block(m('main'), sk, [[-0.066, 0.03], [w0 - 0.012, 0.031], [w0 - 0.006, wy], [w1 + 0.004, wy + 0.004], [w1 + 0.01, 0.034], [z1 - 0.004, 0.046], [z1 - 0.004, 0.058], [-0.066, 0.058]], wide - 0.004);
  for (const s of [-1, 1]) {
    screw(m('trim'), sk, s * (wide / 2 - 0.0015), 0.046, -0.045);
    screw(m('trim'), sk, s * (wide / 2 - 0.0015), 0.048, z1 - 0.022);
  }
  // the selector over the thumb, the catch of the magazine before the trigger
  cyl(m('trim'), xf([wide / 2 - 0.001, 0.047, 0.008], [0, 0, 90 * DEG]), 0.006, 0.006, 0.004, sk, 10);
  box(m('trim'), xf([wide / 2 + 0.001, 0.047, 0.016], [-20 * DEG, 0, 0]), [0.003, 0.004, 0.017], sk);
  box(m('trim'), xf([-wide / 2 + 0.001, 0.04, w0 - 0.022]), [0.004, 0.008, 0.012], sk);
  guard(m('main'), sk);
  grip(m, d);
  pull(d);
}
/** The T of a charging handle over the stock. */
function tee(d: PropDraw, z: number, y: number): void {
  const s = d.part('handle')('trim');
  block(s, d.sk, rect(z - 0.006, z + 0.05, y - 0.004, y + 0.004), 0.012, { bevel: 0.001 });
  block(s, d.sk, [[z - 0.012, y - 0.005], [z + 0.002, y - 0.005], [z + 0.002, y + 0.004], [z - 0.012, y + 0.004]], 0.044, { bevel: 0.0015 });
}

const LONG = { kind: 'weapon' as const, grip: 'handle' as const, thick: [0.027, 0.04] as const, ...filed('modern') };

gun({
  id: 'carbine',
  label: 'Carbine',
  about: 'A short automatic rifle of today: a straight stock on a tube, a slotted fore-end, a curved magazine, an open dot sight on a rail. The magazine, the bolt, the charging handle and the trigger move. `AimRifle`, the `View` clips.',
  ...LONG,
  channels: { ...CHANNELS, ...DOT },
  moves: GUNS.carbine.moves,
  build(d) {
    const { m, sk, worn } = d;
    receiver(d, 0.215, [0.128, 0.186, 0.004]);
    port(d, 0.0185, Y + 0.004, 0.115);
    rail(m('main'), sk, -0.045, 0.21, SLIDE_RAIL);
    foreEnd(d, 0.217, 0.45, 0.044, 0.1, 0.044);
    rail(m('main'), sk, 0.222, 0.445, SLIDE_RAIL);
    bar(m('main'), sk, 0.0095, 0.45, 0.575);
    block(m('main'), sk, rect(0.462, 0.485, 0.055, 0.092), 0.02);
    // the front sight, folded down before the dot
    block(m('main'), sk, [[0.4, 0.108], [0.44, 0.108], [0.436, 0.118], [0.404, 0.118]], 0.014);
    brake(d, 0.0125, 0.572, 0.62);
    box0(d, [[0.157, 0.03], [0.16, -0.02], [0.172, -0.08], [0.196, -0.142]], 0.052, 0.022);
    tee(d, -0.06, 0.0985);
    dot(d, 0.05, 0.146, 0.107);
    // the stock on its tube, its toe cut away
    bar(m('main'), sk, 0.0145, -0.24, -0.06, 0.072);
    for (let i = 0; i < 4; i++) box(m('grip'), xf([0, 0.0575, -0.09 - i * 0.018]), [0.008, 0.004, 0.006], sk);
    block(m('frame'), sk, [[-0.15, 0.09], [-0.292, 0.092], [-0.292, -0.028], [-0.272, -0.03], [-0.236, 0.028], [-0.155, 0.05]], 0.032, { holes: [[[-0.262, 0.035], [-0.272, 0.01], [-0.276, 0.048], [-0.25, 0.05]]] });
    block(m('grip'), sk, rect(-0.302, -0.29, -0.026, 0.092), 0.034);
    if (worn >= 2) for (const z of [-0.2, 0.3]) box(m('grip'), xf([0, 0.07, z]), [0.047, z < 0 ? 0.05 : 0.062, 0.024], sk);
  },
  spots: points('carbine'),
});

gun({
  id: 'compactsmg',
  label: 'Compact submachine gun',
  about: 'A short submachine gun of today: a closed box of a receiver, a straight thin magazine ahead of the trigger, a cocking knob on the left over a short fore-end, a folding frame of a stock and an open dot sight. The magazine, the bolt, the knob and the trigger move. `AimRifle`, the `View` clips.',
  ...LONG,
  channels: { ...CHANNELS, ...DOT },
  moves: GUNS.compactsmg.moves,
  build(d) {
    const { m, sk, worn } = d;
    receiver(d, 0.225, [0.142, 0.186, -0.012], 0.038);
    port(d, 0.0195, Y + 0.004, 0.12, 0.05, 0.016);
    foreEnd(d, 0.222, 0.375, 0.042, 0.088, 0.042);
    block(m('main'), sk, [[0.215, 0.085], [0.375, 0.085], [0.37, 0.1], [0.215, 0.1]], 0.03);
    box(m('grip'), xf([0.0152, 0.097, 0.232]), [0.002, 0.007, 0.12], sk);
    rail(m('main'), sk, -0.045, 0.36, SLIDE_RAIL);
    // the stop a hand on so short a fore-end wants before the muzzle
    block(m('frame'), sk, [[0.352, 0.045], [0.374, 0.045], [0.37, 0.022], [0.36, 0.016]], 0.024);
    bar(m('main'), sk, 0.0085, 0.37, 0.4);
    bar(m('trim'), sk, 0.0115, 0.395, 0.43);
    bar(m('grip'), sk, 0.005, 0.4295, 0.4306);
    box0(d, [[0.165, 0.02], [0.165, -0.06], [0.167, -0.19]], 0.034, 0.02, 6);
    const h = d.part('handle')('trim');
    cyl(h, xf([0.025, 0.098, 0.25], [0, 0, 90 * DEG]), 0.004, 0.004, 0.022, sk, 8);
    cyl(h, xf([0.036, 0.098, 0.25], [0, 0, 90 * DEG]), 0.007, 0.0065, 0.012, sk, 10);
    dot(d, 0.05, 0.146, 0.107);
    block(m('main'), sk, rect(-0.078, -0.06, 0.035, 0.09), 0.034);
    if (worn < 3) {
      for (const [y0, y1] of [[0.082, 0.082], [0.045, 0.02]]) sweep(m('main'), [new Vector3(0, y0, -0.07), new Vector3(0, (y0 + y1) / 2, -0.16), new Vector3(0, y1, -0.262)], () => [0.0055, 0.0055], sk, { cols: 6 });
      block(m('grip'), sk, [[-0.272, -0.002], [-0.258, 0], [-0.256, 0.096], [-0.27, 0.1]], 0.03);
    }
  },
  spots: points('compactsmg'),
});

gun({
  id: 'lmg',
  label: 'Light machine gun',
  about: 'A belt-fed light machine gun of today: a deep receiver under a hinged cover, the belt in a box hung under it, a heavy barrel with a carrying handle, a folded bipod, an open dot sight. The box, the bolt, the cocking handle on the right and the trigger move. `AimRifle`, the `View` clips.',
  ...LONG,
  channels: { ...CHANNELS, mag: { label: 'Belt box', color: '#5a6048', kind: 'plastic' as const }, ...DOT },
  moves: GUNS.lmg.moves,
  build(d) {
    const { m, sk, worn } = d;
    block(m('main'), sk, [[-0.075, 0.03], [0.115, 0.03], [0.125, 0.012], [0.215, 0.012], [0.225, 0.034], [0.27, 0.036], [0.27, 0.086], [-0.075, 0.086]], 0.046);
    // the cover over the feed, its hinge and its catch
    block(m('main'), sk, [[-0.045, 0.086], [0.24, 0.086], [0.236, 0.104], [0.1, 0.112], [-0.03, 0.112], [-0.045, 0.102]], 0.05);
    cyl(m('trim'), xf([0, 0.092, 0.246], [0, 0, 90 * DEG]), 0.005, 0.005, 0.054, sk, 8);
    box(m('trim'), xf([0, 0.1, -0.05]), [0.02, 0.012, 0.01], sk);
    rail(m('main'), sk, -0.03, 0.11, 0.1155);
    port(d, 0.0235, 0.05, 0.13, 0.055, 0.016);
    guard(m('main'), sk);
    grip(m, d);
    pull(d);
    for (const s of [-1, 1]) for (const z of [-0.055, 0.01, 0.25]) screw(m('trim'), sk, s * 0.0225, 0.05, z);
    foreEnd(d, 0.272, 0.47, 0.036, 0.09, 0.05);
    bar(m('main'), sk, 0.0135, 0.27, 0.74, Y + 0.004);
    bar(m('main'), sk, 0.0075, 0.44, 0.6, 0.048);
    block(m('main'), sk, rect(0.58, 0.61, 0.042, 0.095), 0.026);
    // the front sight on its post, the carrying handle laid over to the left
    block(m('main'), sk, [[0.585, 0.093], [0.606, 0.093], [0.6, 0.128], [0.591, 0.128]], 0.007);
    sweep(m('main'), [new Vector3(0, 0.088, 0.485), new Vector3(0.03, 0.106, 0.48), new Vector3(0.05, 0.11, 0.45), new Vector3(0.052, 0.11, 0.36)], () => [0.0048, 0.0048], sk, { cols: 6 });
    bar(m('grip'), sk, 0.0095, 0.35, 0.455, 0.11, { x: 0.052 });
    // the bipod, folded back under the barrel
    for (const s of [-1, 1]) if (worn < 2 || s > 0) {
      sweep(m('trim'), [new Vector3(s * 0.012, 0.046, 0.62), new Vector3(s * 0.024, 0.03, 0.55), new Vector3(s * 0.028, 0.024, 0.44)], () => [0.005, 0.005], sk, { cols: 6, caps: true });
      box(m('grip'), xf([s * 0.028, 0.023, 0.432]), [0.012, 0.012, 0.02], sk);
    }
    brake(d, 0.0165, 0.725, 0.78, Y + 0.004);
    // the box, its lid and its ribs, and the end of the belt going up into the feed on the left
    const b = d.part('magazine')('mag'), br = d.part('magazine')('brass');
    block(b, sk, [[0.105, 0], [0.235, 0], [0.238, -0.095], [0.225, -0.108], [0.115, -0.108], [0.102, -0.095]], 0.072, { x: 0.01, bevel: 0.004 });
    block(b, sk, rect(0.1, 0.24, -0.004, 0.006), 0.076, { x: 0.01 });
    for (const s of [-1, 1]) for (const z of [0.135, 0.17, 0.205]) block(b, sk, rect(z - 0.007, z + 0.007, -0.092, -0.016), 0.004, { x: 0.01 + s * 0.037 });
    for (let i = 0; i < 5; i++) {
      const a = i / 4, x = 0.05 - 0.028 * a * a, y = 0.004 + 0.074 * a;
      bar(br, sk, 0.0055, 0.135, 0.185, y, { x, segs: 8 });
      bar(br, sk, 0.0035, 0.185, 0.2, y, { x, r1: 0.0012, segs: 8 });
      box(d.part('magazine')('trim'), xf([x + 0.001, y, 0.15]), [0.011, 0.013, 0.007], sk);
    }
    const h = d.part('handle')('trim');
    box(h, xf([-0.026, 0.062, 0.2]), [0.012, 0.01, 0.026], sk);
    cyl(h, xf([-0.043, 0.062, 0.2], [0, 0, 90 * DEG]), 0.0065, 0.0055, 0.026, sk, 10);
    dot(d, 0.03, 0.166, 0.119);
    // a solid stock, hollowed under
    block(m('frame'), sk, [[-0.075, 0.088], [-0.32, 0.094], [-0.32, -0.032], [-0.29, -0.034], [-0.235, 0.02], [-0.12, 0.034], [-0.075, 0.032]], 0.038, { bevel: 0.004 });
    block(m('grip'), sk, rect(-0.332, -0.318, -0.03, 0.094), 0.042);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) box(m('grip'), xf([s * 0.0188, 0.062, -0.17 - i * 0.03]), [0.0015, 0.03, 0.01], sk);
  },
  spots: points('lmg'),
});

gun({
  id: 'pumpgun',
  label: 'Pump shotgun',
  about: 'A pump-action shotgun of today in black furniture: a pistol-gripped stock, a ribbed pump on the tube under the barrel, spare cartridges in a rack on the left of the receiver, a ghost ring and a post to aim by. The pump, the bolt and the trigger move, and `shell` is one cartridge for the hand. `AimRifle`, `Rack`, the `View` clips.',
  ...LONG,
  channels: { ...NO_BOX, brass: { label: 'Cartridge heads', color: '#c79a45', kind: 'metal' as const }, shell: { label: 'Cartridges', color: '#a83226', kind: 'plastic' as const }, dot: { label: 'Post', color: '#ff7a3a', kind: 'glow' as const } },
  moves: GUNS.pumpgun.moves,
  build(d) {
    const { m, sk, worn } = d;
    block(m('main'), sk, [[-0.065, 0.034], [0.205, 0.03], [0.215, 0.036], [0.215, 0.088], [0.2, 0.096], [-0.03, 0.096], [-0.065, 0.082]], 0.037, { bevel: 0.004 });
    port(d, 0.019, Y + 0.002, 0.11, 0.07, 0.02);
    block(m('grip'), sk, rect(0.1, 0.185, 0.0285, 0.032), 0.022, { bevel: 0.0008 });
    guard(m('main'), sk);
    grip(m, d);
    pull(d);
    for (const s of [-1, 1]) for (const z of [0.02, 0.06]) screw(m('trim'), sk, s * 0.018, 0.046, z);
    bar(m('main'), sk, 0.0125, 0.21, 0.72, Y + 0.004, { segs: 14 });
    bar(m('grip'), sk, 0.0088, 0.7195, 0.7208, Y + 0.004);
    bar(m('main'), sk, 0.0125, 0.21, 0.63, 0.04);
    bar(m('trim'), sk, 0.0138, 0.61, 0.645, 0.04);
    block(m('main'), sk, rect(0.592, 0.608, 0.03, 0.088), 0.022);
    // the pump, ribbed for the hand
    const p = d.part('handle')('frame'), g = d.part('handle')('grip');
    block(p, sk, [[-0.02, 0.028], [-0.012, 0.018], [0.012, 0.018], [0.02, 0.028], [0.0215, 0.046], [0.0175, 0.058], [-0.0175, 0.058], [-0.0215, 0.046]], 0.18, { m: FLAT.clone().premultiply(xf([0, 0, 0.36])), bevel: 0.004 });
    for (let i = 0; i < 9; i++) box(g, xf([0, 0.0315, 0.29 + i * 0.0175]), [0.0445, 0.022, 0.005], sk);
    for (const s of [-1, 1]) box(d.part('handle')('trim'), xf([s * 0.0135, 0.041, 0.245]), [0.003, 0.009, 0.07], sk);
    // four to hand on the left side
    box(m('grip'), xf([0.0195, 0.064, 0.09]), [0.003, 0.044, 0.112], sk);
    for (let i = 0; i < 4; i++) if (worn < 2 || i !== 2) {
      const z = 0.05 + i * 0.026;
      cyl(m('shell'), xf([0.031, 0.064, z]), 0.0098, 0.0098, 0.05, sk, 10);
      cyl(m('brass'), xf([0.031, 0.036, z]), 0.0102, 0.0106, 0.013, sk, 10);
    }
    // the ring to look through and the post at the muzzle: the eye, the middle of the one and the top of the other in a line
    const line = GUNS.pumpgun.eye[1];
    rail(m('main'), sk, -0.02, 0.09, 0.0985);
    tube(m('main'), sk, 0.0105, 0.0026, -0.004, 0.003, line);
    box(m('main'), xf([0, 0.106, 0]), [0.012, 0.006, 0.016], sk);
    block(m('main'), sk, [[0.688, 0.084], [0.712, 0.084], [0.707, line - 0.004], [0.698, line - 0.004]], 0.007);
    box(m('dot'), xf([0, line - 0.002, 0.702]), [0.003, 0.004, 0.005], sk);
    block(m('frame'), sk, [[-0.065, 0.08], [-0.3, 0.07], [-0.3, -0.055], [-0.28, -0.058], [-0.2, -0.002], [-0.1, 0.028], [-0.065, 0.034]], 0.036, { bevel: 0.005 });
    block(m('grip'), sk, [[-0.32, -0.052], [-0.298, -0.054], [-0.298, 0.07], [-0.318, 0.068]], 0.038, { bevel: 0.004 });
    // the one for the hand, lying the way it goes in
    const s = d.part('shell');
    bar(s('shell'), sk, 0.0098, 0.112, 0.165, 0.018, { segs: 10 });
    bar(s('brass'), sk, 0.0104, 0.1, 0.113, 0.018, { segs: 10 });
  },
  spots: points('pumpgun'),
});

gun({
  id: 'marksman',
  label: 'Marksman rifle',
  about: 'A long self-loading rifle of today: a heavy barrel out of a long slotted fore-end, a straight box magazine, a stock with a raised cheek piece, a telescopic sight one looks through, with a cross in it. The magazine, the bolt, the charging handle and the trigger move. `AimRifle`, `AimProne`, the `View` clips.',
  ...LONG,
  channels: { ...CHANNELS, frame: { label: 'Fore-end & stock', color: '#6d6650', kind: 'plastic' as const } },
  moves: GUNS.marksman.moves,
  build(d) {
    const { m, sk, worn } = d;
    receiver(d, 0.225, [0.13, 0.2, -0.004], 0.04);
    port(d, 0.0205, Y + 0.004, 0.125, 0.07, 0.019);
    rail(m('main'), sk, -0.045, 0.225, SLIDE_RAIL);
    foreEnd(d, 0.227, 0.52, 0.042, 0.1, 0.046);
    bar(m('main'), sk, 0.0115, 0.52, 0.72);
    block(m('main'), sk, rect(0.53, 0.552, 0.052, 0.09), 0.022);
    brake(d, 0.0155, 0.715, 0.78);
    box0(d, [[0.165, 0.026], [0.167, -0.03], [0.176, -0.112]], 0.062, 0.025, 3);
    tee(d, -0.05, 0.0985);
    // the glass: a tube that is hollow, wider at both ends, on two rings; the cross is on the sight line
    const y = GUNS.marksman.eye[1];
    if (plain) for (const [r, a, b] of [[0.0225, -0.055, -0.02], [0.0195, -0.02, 0.075], [0.0245, 0.075, 0.115]]) bar(m('main'), sk, r, a, b, y);
    else lathe(m('main'), [[0.0195, -0.055], [0.0225, -0.055], [0.0225, -0.028], [0.0195, -0.012], [0.0195, 0.066], [0.0245, 0.084], [0.0245, 0.115], [0.0225, 0.115], [0.0225, 0.086], [0.0175, 0.066], [0.0175, -0.012], [0.0195, -0.03], [0.0195, -0.055]], xf([0, y, 0], [90 * DEG, 0, 0]), sk, { cols: 24 });
    for (const z of [0.002, 0.054]) {
      block(m('trim'), sk, rect(z - 0.009, z + 0.009, 0.105, y - 0.016), 0.024);
      tube(m('trim'), sk, 0.0218, 0.0032, z - 0.008, z + 0.008, y);
      for (const s of [-1, 1]) screw(m('main'), sk, s * 0.012, 0.114, z, 0.004);
    }
    cyl(m('main'), xf([0, y + 0.024, 0.028]), 0.008, 0.009, 0.014, sk, 12);
    cyl(m('main'), xf([-0.024, y, 0.028], [0, 0, 90 * DEG]), 0.008, 0.009, 0.014, sk, 12);
    if (!plain) for (const [w, h] of [[0.036, 0.0004], [0.0004, 0.036]]) box(m('grip'), xf([0, y, 0.075]), [w, h, 0.0005], sk);
    if (!plain) for (const s of [-1, 1]) box(m('grip'), xf([s * 0.013, y, 0.075]), [0.0095, 0.0014, 0.0006], sk);
    box(m('grip'), xf([0, y - 0.013, 0.075]), [0.0014, 0.0095, 0.0006], sk);
    // the stock, with the piece a cheek lies on
    bar(m('main'), sk, 0.0145, -0.2, -0.06, 0.072);
    block(m('frame'), sk, [[-0.12, 0.088], [-0.315, 0.09], [-0.315, -0.036], [-0.29, -0.038], [-0.22, 0.024], [-0.12, 0.045]], 0.034, { bevel: 0.003, holes: [[[-0.285, 0.06], [-0.285, 0.022], [-0.268, 0.022], [-0.24, 0.048], [-0.235, 0.06]]] });
    block(m('frame'), sk, [[-0.13, 0.092], [-0.27, 0.092], [-0.275, 0.108], [-0.262, 0.114], [-0.14, 0.114], [-0.128, 0.106]], 0.03, { bevel: 0.005 });
    block(m('grip'), sk, rect(-0.332, -0.313, -0.034, 0.09), 0.037, { bevel: 0.003 });
    if (worn >= 2) for (const z of [0.33, 0.44]) box(m('grip'), xf([0, 0.071, z]), [0.049, 0.062, 0.022], sk);
  },
  spots: points('marksman'),
});

gun({
  id: 'sidearm',
  label: 'Service pistol',
  about: 'A self-loading pistol of today with a moulded frame: a squared slide with grooves front and back, a rail under the muzzle, three dots to aim by, the magazine in the grip. The magazine, the slide (`bolt`) and the trigger move. `AimPistol`, `FirePistol`, the `View` clips.',
  kind: 'weapon',
  ...filed('modern'),
  channels: { main: { label: 'Slide', color: '#3a3d42', kind: 'metal' }, frame: { label: 'Frame', color: '#2c2e31', kind: 'plastic' }, grip: { label: 'Grip & recesses', color: '#1f2124', kind: 'rubber' }, trim: { label: 'Barrel & trigger', color: '#8b9096', kind: 'metal' }, mag: { label: 'Magazine', color: '#54575a', kind: 'metal' }, brass: { label: 'Cartridges', color: '#c79a45', kind: 'metal' }, dot: { label: 'Dots of the sights', color: '#c8f08a', kind: 'glow' } },
  grip: 'handle',
  thick: [0.029, 0.042],
  moves: GUNS.sidearm.moves,
  build(d) {
    const { m, sk, hand: k } = d;
    // the grip, with the well in it, a beaver tail over the web of the hand, panels at the sides
    block(m('frame'), sk, [[-0.036, 0.046], [-0.044, 0.04], [-0.024, 0.026], [-0.025, -0.01], [-0.035, -0.058], [0.004, -0.066], [0.0165, -0.008], [0.022, 0.03], [0.152, 0.034], [0.152, 0.047]], 0.026 * k, { bevel: 0.0045 });
    for (const s of [-1, 1]) block(m('grip'), sk, [[-0.018, 0.012], [0.009, 0.014], [0.005, -0.022], [-0.004, -0.052], [-0.027, -0.048], [-0.02, -0.014]], 0.003, { x: s * 0.0128 * k, bevel: 0.001 });
    for (let i = 0; i < 5 && !plain; i++) box(m('grip'), xf([0, 0.006 - i * 0.0115, 0.0165 - i * 0.0028], [-13 * DEG, 0, 0]), [0.018 * k, 0.005, 0.0035], sk);
    for (let i = 0; i < 3; i++) box(m('frame'), xf([0, 0.0325, 0.107 + i * 0.013]), [0.0215, 0.005, 0.007], sk);
    guard(m('frame'), sk, 0.026, 0.094, 0.033);
    pull(d, 0.05, 0.032);
    box(m('trim'), xf([0.0138 * k, 0.038, 0.016]), [0.0025, 0.005, 0.03], sk);
    // the barrel inside, seen through the port and when the slide is back
    bar(m('trim'), sk, 0.0075, 0.02, 0.163, 0.062);
    bar(m('grip'), sk, 0.0045, 0.1628, 0.1638, 0.062);
    box(m('trim'), xf([0, 0.066, 0.07]), [0.017, 0.016, 0.036], sk);
    // the slide: two walls and a roof, open at the port and at the nose
    const s = d.part('bolt'), W = 0.027;
    block(s('main'), sk, [[-0.044, 0.047], [0.05, 0.047], [0.05, 0.079], [-0.038, 0.079], [-0.044, 0.073]], W, { bevel: 0.003 });
    block(s('main'), sk, rect(0.09, 0.158, 0.071, 0.079), W, { bevel: 0.003 });
    for (const x of [-1, 1]) block(s('main'), sk, rect(0.088, 0.158, 0.047, 0.075), 0.0055, { x: x * (W / 2 - 0.00275), bevel: 0.0015 });
    block(s('main'), sk, rect(0.048, 0.092, 0.047, 0.079), 0.006, { x: W / 2 - 0.003, bevel: 0.002 });
    block(s('main'), sk, rect(0.048, 0.092, 0.047, 0.057), 0.006, { x: -W / 2 + 0.003, bevel: 0.002 });
    for (const x of [-1, 1]) {
      for (let i = 0; i < 6 && !plain; i++) box(s('grip'), xf([x * W / 2, 0.063, -0.036 + i * 0.0068], [10 * DEG, 0, 0]), [0.0012, 0.022, 0.0026], sk);
      for (let i = 0; i < 4 && !plain; i++) box(s('grip'), xf([x * W / 2, 0.063, 0.122 + i * 0.0068], [10 * DEG, 0, 0]), [0.0012, 0.02, 0.0026], sk);
    }
    // the sights: a notch with a dot either side of it and a post with one, all three in the line
    const line = GUNS.sidearm.eye[1];
    for (const x of [-1, 1]) {
      box(s('grip'), xf([x * 0.0065, line - 0.0035, -0.032]), [0.0075, 0.0085, 0.009], sk);
      cyl(s('dot'), xf([x * 0.0065, line - 0.0025, -0.0366], [90 * DEG, 0, 0]), 0.0012, 0.0012, 0.0006, sk, 8);
    }
    box(s('grip'), xf([0, line - 0.006, -0.032]), [0.018, 0.005, 0.009], sk);
    box(s('grip'), xf([0, line - 0.0045, 0.148]), [0.0036, 0.009, 0.008], sk);
    cyl(s('dot'), xf([0, line - 0.0022, 0.1438], [90 * DEG, 0, 0]), 0.0013, 0.0013, 0.0006, sk, 8);
    // the magazine, up in the grip: its foot is what shows until it comes out
    const g = d.part('magazine'), out = GUNS.sidearm.out, a = Math.atan2(out[2], -out[1]);
    box(g('mag'), xf([0, -0.018, -0.0055], [-a, 0, 0]), [0.0145, 0.094, 0.026], sk);
    block(g('mag'), sk, [[-0.038, -0.0665], [0.0075, -0.0745], [0.009, -0.0655], [-0.0365, -0.0575]], 0.028 * k, { bevel: 0.002 });
    rounds(g('brass'), sk, 0.03, 0.0045, 0.0048, 0.024);
  },
  spots: points('sidearm'),
});

// ---- what is thrown, and what is stuck to a door ------------------------------------------------

const PIN: PropMove = { about: 'the pin with its ring, drawn out to the left', at: [0.012, 0.052, 0], slide: [0.05, 0.004, 0] };
const LEVER: PropMove = { about: 'the lever, sprung off', at: [0, 0.062, 0.006], turn: [75, 0, 0], slide: [0, 0.02, 0.02] };
/** The fuse every one of them has: its body and cap, the lever down the front of the thing (`r` from its middle, down to `foot`), the pin through it with its ring on the left. Drawn from where the thing ends (`top`). */
function fuse(d: PropDraw, r: number, foot: number, top = 0.04): void {
  const { m, sk, worn } = d;
  cyl(m('trim'), xf([0, top + 0.004, 0]), 0.0105, 0.012, 0.012, sk, 10);
  block(m('trim'), sk, [[-0.008, 0.046], [0.012, 0.046], [0.012, 0.06], [0.004, 0.064], [-0.008, 0.062]], 0.014);
  if (worn < 3) {
    sweep(d.part('lever')('lever'), [new Vector3(0, 0.0655, -0.006), new Vector3(0, 0.066, 0.01), new Vector3(0, 0.056, r - 0.004), new Vector3(0, 0.036, r + 0.0045), new Vector3(0, foot, r + 0.0045)], () => [0.0065, 0.0012], sk, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
    cyl(d.part('pin')('ring'), xf([0.002, 0.054, 0.006], [0, 0, 90 * DEG]), 0.0014, 0.0014, 0.026, sk, 6);
    lathe(d.part('pin')('ring'), [[0.0105, -0.0012], [0.0125, 0], [0.0105, 0.0012], [0.0095, 0], [0.0105, -0.0012]], xf([0.0175, 0.0445, 0.006], [0, 0, 90 * DEG]), sk, { cols: plain ? 6 : 14 });
  }
}
const THROWN = { kind: 'weapon' as const, grip: 'handle' as const, moves: { pin: PIN, lever: LEVER }, ...filed('modern') };
const thrown = (y0: number, y1: number) => () => ({ top: [0, y1, 0] as V, foot: [0, y0, 0] as V, up: [0, 1, 0] as V, pin: [0.03, 0.05, 0.006] as V });
const FUSE = { trim: { label: 'Fuse', color: '#8d9499', kind: 'metal' as const }, lever: { label: 'Lever', color: '#6f7568', kind: 'metal' as const }, ring: { label: 'Pin & ring', color: '#c9c2a8', kind: 'metal' as const } };

gun({
  id: 'fraggrenade',
  label: 'Fragmentation grenade',
  about: 'A round steel hand grenade of today: a smooth shell with a seam and a yellow band under its neck, a lever down its front, a pin with a ring. In the fist, the fuse past the thumb. The pin and the lever move. `ViewThrow`, `ThrowGun`.',
  ...THROWN,
  thick: 0.054,
  channels: { main: { label: 'Shell', color: '#4d5638', kind: 'metal' }, band: { label: 'Band', color: '#d9b23a', kind: 'plastic' }, ...FUSE },
  build(d) {
    const { m, sk } = d;
    lathe(m('main'), [[0, -0.034], [0.012, -0.033], [0.022, -0.026], [0.0275, -0.013], [0.0285, -0.001], [0.0278, 0.0005], [0.0285, 0.002], [0.0265, 0.015], [0.02, 0.027], [0.0125, 0.035]], xf(), sk, { cols: plain ? 9 : 18 });
    lathe(m('band'), [[0.0222, 0.0245], [0.0186, 0.0295]], xf(), sk, { cols: plain ? 9 : 18 });
    fuse(d, 0.0275, -0.012);
  },
  spots: thrown(-0.034, 0.066),
});

gun({
  id: 'smokegrenade',
  label: 'Smoke grenade',
  about: 'A smoke grenade: a plain can with a rolled rim at both ends and a broad coloured band, vents round its top, a lever down its front, a pin with a ring. In the fist, the fuse past the thumb. The pin and the lever move. `ViewThrow`, `ThrowGun`.',
  ...THROWN,
  thick: 0.05,
  channels: { main: { label: 'Can', color: '#6f7872', kind: 'metal' }, band: { label: 'Band', color: '#d8d6cc', kind: 'plastic' }, ...FUSE },
  build(d) {
    const { m, sk } = d;
    lathe(m('main'), [[0, -0.071], [0.022, -0.071], [0.0262, -0.069], [0.0262, -0.066], [0.0248, -0.064], [0.0248, 0.03], [0.0262, 0.032], [0.0262, 0.035], [0.022, 0.0365], [0, 0.0365]], xf(), sk, { cols: plain ? 9 : 18 });
    lathe(m('band'), [[0.0252, -0.022], [0.0254, -0.021], [0.0254, 0.009], [0.0252, 0.01]], xf(), sk, { cols: plain ? 9 : 18 });
    for (let i = 0; i < 4; i++) cyl(m('trim'), xf([Math.cos((i / 4) * TAU + 0.8) * 0.0165, 0.037, Math.sin((i / 4) * TAU + 0.8) * 0.0165]), 0.0035, 0.0035, 0.0012, sk, 8);
    fuse(d, 0.0245, -0.045, 0.037);
  },
  spots: thrown(-0.071, 0.066),
});

gun({
  id: 'flashgrenade',
  label: 'Flash grenade',
  about: 'A flash grenade: a slim charge in a six-sided steel cage with two rows of holes, a cap at each end, a lever down its front, a pin with a ring. In the fist, the fuse past the thumb. The pin and the lever move. `ViewThrow`, `ThrowGun`.',
  ...THROWN,
  thick: 0.043,
  channels: { main: { label: 'Cage', color: '#3a3d42', kind: 'metal' }, band: { label: 'Charge', color: '#b9bdb8', kind: 'metal' }, ...FUSE },
  build(d) {
    const { m, sk } = d;
    for (const y of [-0.066, 0.029]) cyl(m('main'), xf([0, y, 0], [0, 30 * DEG, 0]), 0.0235, 0.0235, 0.014, sk, 6);
    cyl(m('band'), xf([0, -0.018, 0]), 0.0155, 0.0155, 0.09, sk, 12);
    // six sides, each a plate with two holes
    for (let i = 0; i < 6; i++) {
      const plate: [number, number][] = [[-0.0106, -0.06], [0.0106, -0.06], [0.0106, 0.023], [-0.0106, 0.023]];
      block(m('main'), sk, plate, 0.0032, { m: new Matrix4().makeRotationY((i / 6) * TAU).multiply(new Matrix4().makeTranslation(0, 0, 0.0188)), bevel: 0.0007, holes: plain ? [] : [circle(0, -0.039, 0.0068, 10), circle(0, 0.003, 0.0068, 10)] });
    }
    fuse(d, 0.02, -0.045, 0.037);
  },
  spots: thrown(-0.073, 0.066),
});

/** Where the face of a breaching charge is from the fist on its handle: against the door. */
export const CHARGE = { face: 0.072 };
gun({
  id: 'breachcharge',
  label: 'Breaching charge',
  about: 'A charge to open a door with: a flat plate with a sticky face, two wrapped blocks strapped to it and between them a box with a switch and a lamp, wires over it, and a handle across the back. The fist on the handle, the face away from it (+Z). The switch moves; the lamp is a channel of its own. `ViewPlant`, `PlantCharge`.',
  kind: 'weapon',
  ...filed('modern'),
  channels: { main: { label: 'Plate', color: '#3b3f3a', kind: 'plastic' }, block: { label: 'Blocks', color: '#b8a67c', kind: 'cloth' }, strap: { label: 'Straps & handle', color: '#1f2124', kind: 'rubber' }, trim: { label: 'Box', color: '#5c6166', kind: 'metal' }, wire: { label: 'Wires', color: '#c23a2c', kind: 'plastic' }, lamp: { label: 'Lamp', color: '#ff3b2a', kind: 'glow' } },
  grip: 'handle',
  thick: 0.026,
  moves: { switch: { about: 'the switch on the box, thrown', at: [-0.008, 0.08, 0.02], turn: [-50, 0, 0] } },
  build(d) {
    const { m, sk, worn } = d, F = CHARGE.face;
    block(m('main'), sk, [[-0.1, -0.13], [0.1, -0.13], [0.11, -0.12], [0.11, 0.12], [0.1, 0.13], [-0.1, 0.13], [-0.11, 0.12], [-0.11, -0.12]], 0.012, { m: FLAT.clone().premultiply(xf([0, 0, F - 0.008])), bevel: 0.002 });
    box(m('block'), xf([0, 0, F - 0.001]), [0.2, 0.24, 0.002], sk);
    for (const s of [-1, 1]) {
      block(m('block'), sk, [[s * 0.07 - 0.028, -0.105], [s * 0.07 + 0.028, -0.105], [s * 0.07 + 0.028, 0.105], [s * 0.07 - 0.028, 0.105]], 0.03, { m: FLAT.clone().premultiply(xf([0, 0, F - 0.028])), bevel: 0.005 });
      for (const y of [-0.055, 0.055]) box(m('strap'), xf([s * 0.07, y, F - 0.0285]), [0.062, 0.018, 0.0325], sk);
    }
    // the handle over the middle, a foot at each end of it
    cyl(m('strap'), xf(), 0.013, 0.013, 0.1, sk, 10);
    for (const y of [-0.052, 0.052]) block(m('strap'), sk, [[-0.012, y - 0.007], [0.012, y - 0.007], [F - 0.012, y - 0.012], [F - 0.012, y + 0.012], [0.012, y + 0.007], [-0.012, y + 0.007]], 0.022, { bevel: 0.003 });
    // the box over it, its lamp and its switch, the wires to both blocks
    block(m('trim'), sk, [[-0.03, 0.062], [0.03, 0.062], [0.03, 0.112], [-0.03, 0.112]], 0.034, { m: FLAT.clone().premultiply(xf([0, 0, F - 0.03])), bevel: 0.003 });
    cyl(m('lamp'), xf([0.016, 0.099, F - 0.048], [90 * DEG, 0, 0]), 0.0045, 0.005, 0.005, sk, 10);
    const sw = d.part('switch');
    cyl(sw('trim'), xf([-0.008, 0.088, F - 0.055], [70 * DEG, 0, 0]), 0.0028, 0.0035, 0.02, sk, 8);
    for (const s of [-1, 1]) if (worn < 3 || s > 0) sweep(m('wire'), [new Vector3(s * 0.024, 0.075, F - 0.046), new Vector3(s * 0.04, 0.066, F - 0.058), new Vector3(s * 0.055, 0.03, F - 0.052), new Vector3(s * 0.066, 0.012, F - 0.043)], () => [0.0022, 0.0022], sk, { cols: 6, caps: true });
  },
  spots: () => ({ face: [0, 0, CHARGE.face] as V, foot: [0, -0.13, CHARGE.face - 0.03] as V, up: [0, 1, 0] as V, lamp: [0.016, 0.099, CHARGE.face - 0.05] as V, switch: [-0.008, 0.094, CHARGE.face - 0.06] as V }),
});
