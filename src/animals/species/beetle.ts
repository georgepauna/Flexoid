import { turned } from '../kit';
import { Matrix4, Vector3 } from 'three';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { ball, lathe, sheet } from '../../core/prims';
import { alive, breathe, cases as open, feel, fidget, FLYING, gaze, go, jaws, onBack, palps, tail, wings } from '../clips/crawler';
import { crawl, crawler, CrawlerJoints, crawlerOf, feelers, gloss, joints, legOf, legs, legIds, LEGS, legWide, longOf, onLegs, pits, places, point, show, sleeve, tips, thick, caseSpot, wing, wingCases, WingShape } from '../crawlers';
import type { Kit } from '../kit';
import { cloud, edge, noise, RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import type { V3, YZ } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';

const RIM = 0.2;
/** The measures that bones, flesh and parts have in common, before the legs lift it. */
function plan(t: Traits) {
  const b = (n: string) => t.body[n] ?? 1, wide = 0.158 * b('wide'), dome = 0.125 * b('dome'), long = 0.46 * b('long'), th = b('thorax'), h = b('head') * (1 + 0.1 * t.toon), z1 = 0.05, z0 = z1 - long;
  // the forebody's front, and where the head sits in it
  const front = z1 + 0.15 * Math.sqrt(th), hz = front - 0.02, shape = t.options.shape;
  const prof: [number, number, number][] = shape === 'globe' ? [[0, 0.5, 0.42], [0.07, 0.8, 0.74], [0.24, 0.99, 0.97], [0.46, 1, 1], [0.7, 0.86, 0.84], [0.87, 0.6, 0.6], [0.95, 0.39, 0.4], [0.988, 0.2, 0.2], [1, 0.04, 0.04]] : shape === 'long' ? [[0, 0.86, 0.8], [0.08, 0.98, 0.96], [0.3, 1, 1], [0.6, 0.92, 0.94], [0.83, 0.71, 0.76], [0.94, 0.48, 0.52], [0.987, 0.24, 0.26], [1, 0.04, 0.05]] : [[0, 0.7, 0.66], [0.09, 0.93, 0.9], [0.32, 1, 1], [0.58, 0.95, 0.94], [0.8, 0.73, 0.75], [0.93, 0.46, 0.48], [0.985, 0.23, 0.24], [1, 0.04, 0.04]];
  const legs = 0.86 * b('legs'), up = (legs - 1) * 0.15 * 0.8;
  return { b, wide, dome, long, th, h, z0, z1, front, hz, legs, up, dome2: { keys: prof.map(([v, w, q]): [number, number, number] => [lerp(z1 + 0.012, z0, v), w * wide, q * dome]), rim: [RIM + up, RIM + up - 0.012] as [number, number] }, y0: prof[0][2], eye: 0.047 * b('eyes') * (1 + 0.12 * t.toon) * Math.sqrt(h) };
}
/** Its left jaw, if it is an antler: from the hinge, out, and in again to the point. */
const antler = (t: Traits): V3[] => { const { h, hz, b } = plan(t), g = b('horns'), o = 0.2; return ([[0.042, 0, 0.115], [0.1, 0.012, 0.17], [0.135, 0.055, 0.265], [0.108, 0.115, 0.355], [0.056, 0.155, 0.4]] as V3[]).map(([x, y, z], i) => [(0.042 + (x - 0.042) * g) * h, o + (y - 0.01) * h * g + 0.0, hz + (0.115 + (z - 0.115) * (i ? g : 1)) * h]); };
function bones(t: Traits): CrawlerJoints {
  const { b, wide, h, hz, z0, front, eye } = plan(t), f = b('feelers'), way = t.options.feelers, H = (x: number, y: number, z: number): V3 => [x * h, 0.2 + y * h, hz + z * h], nose = t.options.nose, ex = (nose === 'snout' ? 0.05 : nose === 'shovel' ? 0.075 : 0.068), jaws = t.options.jaws === 'antlers' ? [antler(t)[0], antler(t)[4]] : nose === 'snout' ? [H(0.016, -0.09, 0.27), H(0.008, -0.11, 0.3)] : [H(0.05, -0.025, 0.115), H(0.012, -0.05, 0.17)];
  const low = nose === 'shovel' || t.options.horn !== 'none' || t.options.jaws === 'antlers', root: V3 = nose === 'snout' ? H(0.022, -0.035, 0.19) : t.options.jaws === 'antlers' ? H(0.112, -0.004, 0.055) : low ? H(0.088, -0.022, 0.075) : H(0.036, 0.05, 0.035);
  // short with a club, long and swept back, bent at an elbow
  const fl: V3[] = way === 'long' ? [[0, 0, 0], [0.14, 0.12, 0.1], [0.34, 0.24, -0.04], [0.48, 0.22, -0.42], [0.5, 0.06, -0.86]] : way === 'elbow' ? [[0, 0, 0], [0.11, 0.05, 0.0], [0.15, 0.02, 0.09]] : low ? [[0, 0, 0], [0.07, 0.012, 0.03], [0.12, -0.005, 0.085]] : [[0, 0, 0], [0.05, 0.075, 0.045], [0.105, 0.09, 0.115]];
  const hip = Math.min(0.125, wide * 0.74);
  return {
    body: [0.19, -0.05], chest: [0.195, 0.05], head: [0.2, hz],
    abdomen: [[0.18, -0.1], [0.172, z0 + 0.03]],
    eye: [ex * h + eye * 0.12, 0.2 + (nose === 'shovel' ? 0.045 : 0.032) * h, hz + (nose === 'shovel' ? 0.055 : 0.08) * h],
    jaws,
    palps: nose === 'snout' ? undefined : [H(0.026, -0.045, 0.12), H(0.036, -0.075, 0.16), H(0.028, -0.095, 0.185)],
    feelers: fl.map(([x, y, z]) => [root[0] + x * f, root[1] + y * f, root[2] + z * f]),
    legs: [
      { hip: [hip * 0.92, 0.15, lerp(0.05, front, 0.45)], way: 42, knee: [0.12, 0.255], ankle: [0.245, 0.07], foot: 0.35, toe: 8, on: 'Chest' },
      { hip: [hip, 0.15, -0.02], way: -2, knee: [0.13, 0.26], ankle: [0.26, 0.07], foot: 0.37 },
      { hip: [hip, 0.15, -0.115], way: -42, knee: [0.15, 0.27], ankle: [0.3, 0.075], foot: 0.425, toe: -6 },
    ],
    cases: [wide * 0.5, RIM + 0.045, 0.035],
    wings: [[[wide * 0.42, RIM + 0.004, 0.02], [wide * 0.5, RIM + 0.004, -0.15], [wide * 0.52, RIM + 0.002, z0 + 0.09]]],
    mouth: nose === 'snout' ? [0.2 - 0.1 * h, hz + 0.28 * h] : [0.2 - 0.04 * h, hz + 0.15 * h],
  };
}

const clip = (label: string, kind: AnimalClip['kind'], length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** What is there in one clip only is modelled so many times too small, out of sight inside it. */
const BALL = 25, HALO = 20;
/** The ball it rolls: how thick by the length of its legs, so that it goes round once in eight strides. */
const round = (t: Traits): number => 1.66 * (0.138 + plan(t).up);
const CLIPS: Record<string, AnimalClip> = {
  Call: clip('Creak', 'voice', 1.9, false, (p, t) => {
    // the hind body rubbed against the wing cases: a short rasp and a long one
    const k = Math.max(hold(t, 0.12, 0.24, 0.5, 0.62), hold(t, 0.78, 0.9, 1.42, 1.58)), up = hold(t, 0, 0.2, 1.5, 1.85), v = wave(t * 7);
    p.up += 7 * up;
    p.y += 0.1 * up + 0.02 * k * v;
    tail(p, { up: k * (-5 + 6 * v) });
    open(p, 0.1 * up + 0.05 * k * v);
    jaws(p, 0.35 * k);
    gaze(p, { up: 6 * up, left: 5 * k * v * 0.4 });
    feel(p, { up: 12 * up, out: 10 * up, wave: 5 * k, at: t * 3.5 });
    palps(p, { up: 16 * k });
    p.blink(0.55 * k);
  }, { marks: { call: 0.2 } }),
  RollBall: clip('Roll its ball', 'tricks', 'walk', true, (p, t, u, a) => {
    // on its front legs, backward and head down, with its hind feet walking up the ball
    // (`t` goes from 0 to 1 over all of it, `u` over each stride)
    const q = t * 8, R = round(TRAITS.get(p.skel)!), zb = ballAt(TRAITS.get(p.skel)!);
    go(p, a, 'walk', 1 - u, { much: 0.767 });
    p.up -= 24 + 1.5 * wave(q);
    p.y += 0.22 + 0.04 * wave(q * 2);
    p.roll += 3 * wave(q);
    show(p, 'Ball', BALL);
    p.turn('Roll', -360 * t);
    for (const [id, g, d] of [['L3', 1, 0], ['R3', -1, 0.5]] as const) {
      const f = q + d - Math.floor(q + d), back = ramp(f, 0.62, 1), up = lerp(28 + 27 * Math.min(1, f / 0.62), 28, back) / 57.3, off = R * (1 + 0.16 * Math.sin(Math.PI * back)) + 0.014, r = p.skel.at[p.skel.index[p.skel.legs.find((l) => l.id === id)!.toe]], c = Math.cos(0.36);
      p.legs[id] = { ...p.legs[id], out: 0, up: 0, ahead: 0, tip: 0 };
      p.shift(id, { out: (Math.sin(0.36) * off - r.x * g) / a.L, up: (R + Math.sin(up) * c * off - r.y) / a.L, ahead: (zb + Math.cos(up) * c * off - r.z) / a.L });
    }
    gaze(p, { up: 14, left: 9 * wave(t) }, 0.8);
    feel(p, { up: 8, wave: 6, at: q });
    tail(p, { up: 4 * wave(q) });
    p.blink(blinks(t * 3.2, 0.7, 2.3));
  }, { strides: 8, speed: -0.767 }),
  Duel: clip('Wrestle', 'fight', 3, false, (p, t) => {
    // down and forward, got hold of it, strains against it, and up and over with it
    const low = hold(t, 0, 0.36, 1.6, 1.82), grip = hold(t, 0.62, 0.7, 1.95, 2.1), strain = hold(t, 0.72, 0.9, 1.5, 1.72), toss = hold(t, 1.7, 1.96, 2.12, 2.7), v = wave(t * 2.1);
    p.up += -13 * low + 24 * toss;
    p.y += -0.18 * low + 0.34 * toss;
    p.z += -0.18 * hold(t, 0.04, 0.36, 0.42, 0.76) + 0.32 * hold(t, 0.42, 0.82, 1.6, 2.6) + 0.13 * strain * v;
    p.x += 0.1 * strain * wave(t * 1.05);
    p.roll += 5 * strain * wave(t * 1.05 + 0.2) - 13 * toss;
    p.left += 4 * strain * v + 16 * toss;
    gaze(p, { up: 14 * hold(t, 0.1, 0.36, 0.5, 0.66) - 10 * strain + 24 * toss, left: 20 * toss, tilt: 8 * strain * wave(t * 1.05) }, 0.5);
    jaws(p, Math.max(0, 1.05 * hold(t, 0.12, 0.4, 0.6, 0.68) + 0.16 * grip + 0.05 * strain * wave(t * 9) + 0.8 * hold(t, 1.94, 2.05, 2.2, 2.6)));
    feel(p, { up: -8 * low, out: 18 * Math.max(low, toss), curl: -10 * low });
    palps(p, { up: 14 * strain });
    tail(p, { up: 8 * low - 6 * toss });
    open(p, 0.12 * strain + 0.1 * strain * Math.max(0, v) + 0.2 * toss);
    breathe(p, t * 2.6, strain);
    p.blink(Math.max(0.45 * strain, 0.8 * hold(t, 0.56, 0.62, 0.66, 0.74), blinks(t, 2.45)));
  }, { marks: { bite: 0.68, throw: 1.95 } }),
  Upset: clip('Lie on its back and row', 'tricks', 5, false, (p, t, _u, a) => {
    // over it goes; it rows, it rocks, and in the end it levers itself up with its wing cases
    const k = keys(t, [[0.16, 0], [0.8, 0.46], [1.42, 1.03], [1.54, 0.985], [1.66, 1], [3.05, 1], [3.25, 1.04], [3.8, 0.54], [4.38, 0.02], [4.6, 0]]), down = clamp(k, 0, 1), row = hold(t, 0.14, 0.5, 4.0, 4.4), rock = hold(t, 1.55, 1.9, 2.9, 3.2), lever = hold(t, 2.65, 3, 3.3, 3.8);
    onBack(p, a, Math.max(0, k), -1, smoothstep(0.3, 1, k));
    p.y += ((0.24 * longOf(p.skel, 'L2')) / a.L) * Math.sin(Math.PI * down);
    p.roll += 9 * rock * wave(t * 1.15);
    p.up += 5 * rock * wave(t * 1.15 + 0.3);
    legIds(p, 'W').forEach((id, i) => { const l = p.skel.legs.find((x) => x.id === id)!, w = [48, -4, -48][+id[1] - 1], f = t * 1.9 + i * 0.37; point(p, id, row, { way: w + 20 * wave(f), up: lerp(-4, -38, down) + 20 * down * wave(f + 0.25) + 6 * l.side * rock * wave(t * 1.15), far: 0.8 + 0.1 * wave(f + 0.1) }); });
    open(p, 0.5 * lever + 0.06 * rock * Math.max(0, wave(t * 1.15)));
    wings(p, 0.35 * lever, 0);
    gaze(p, { left: 14 * rock * wave(t * 0.57), up: -8 * row, tilt: 8 * rock * wave(t * 1.15) }, 0.9);
    feel(p, { up: -10 * row, out: 12 * row, wave: 8 * row, at: t * 2 });
    jaws(p, 0.3 * rock * Math.max(0, wave(t * 1.15)));
    tail(p, { up: 6 * rock * wave(t * 1.15) });
    p.blink(Math.max(hold(t, 1.2, 1.34, 1.5, 1.65), blinks(t, 2.3, 2.45, 4.7)));
  }, { tempo: false, marks: { fall: 1.4 } }),
  Flash: clip('Signal with its light', 'voice', 3.4, true, (p, t, u) => {
    // short, short, long; between them the lamp is out
    const on = Math.max(hold(t, 0.45, 0.53, 0.68, 0.84), hold(t, 0.98, 1.06, 1.2, 1.38), hold(t, 1.62, 1.78, 2.3, 2.75));
    p.up -= 15;
    p.y += 0.24 + 0.05 * on;
    tail(p, { up: 3 * on - 3, left: 6 * wave(u) });
    show(p, 'Lamp', lerp(0.55, 1.06, on));
    show(p, 'Halo', Math.max(0.5, HALO * on));
    open(p, 0.1 + 0.05 * on);
    gaze(p, { up: 12, left: 16 * hold(t, 2.4, 2.55, 2.8, 2.95) - 14 * hold(t, 2.95, 3.05, 3.15, 3.3) }, 0.9);
    feel(p, { up: 10, out: 6, wave: 5, at: u * 3 });
    fidget(p, u, 2, 0.4);
    breathe(p, u * 3, 0.6);
    p.blink(blinks(t, 1.45, 2.95));
  }, { tempo: false }),
};
const TRAITS = new WeakMap<object, Traits>();
/** Where its ball lies behind it. */
const ballAt = (t: Traits): number => plan(t).z0 + 0.01 - round(t) * 0.74;

const basis = (x: Vector3, y: Vector3, z: Vector3, at: Vector3): Matrix4 => new Matrix4().makeBasis(x, y, z).setPosition(at);
const hoop = (n: number, f: (q: number) => Vector3): Vector3[] => Array.from({ length: n }, (_, i) => f((i / n) * TAU));
const WEAR: WearDef[] = [
  {
    id: 'beetle-helmet',
    label: 'Knight\'s helmet',
    about: 'Hammered steel with brass edges, the visor pushed up, and a red plume. It takes the whole business very seriously.',
    slot: 'head',
    channels: { steel: { kind: 'metal', color: '#aab3ba' }, brass: { kind: 'metal', color: '#d1a13d' }, slot: { kind: 'plastic', color: '#1d1b22' }, plume: { kind: 'cloth', color: '#c4302b' } },
    build(k) {
      const a = k.need('hat'), r = Math.min(a.r * 0.78, 0.092), s = k.on(a.bone), m = k.stand('hat', { up: -r * 0.42, ahead: -r * 0.32, tilt: -7 }), P = (x: number, y: number, z: number) => new Vector3(x * r, y * r, z * r).applyMatrix4(m), d = (x: number, y: number, z: number) => new Vector3(x, y, z).transformDirection(m), on = (q: number, w: number, o = 1) => P(Math.sin(q) * Math.cos(w) * o, 0.1 + Math.sin(w) * 1.06 * o, Math.cos(q) * Math.cos(w) * 1.16 * o);
      // the skull of it, with a flange that sweeps out over the neck
      sheet(k.sink('steel'), 14, 28, (u, v, out) => { out.copy(on(u * TAU, lerp(-0.12, 1.5707, v))); }, () => s, (p: Vector3) => p.clone().sub(P(0, 0.1, 0)), true);
      for (const g of [1, -1]) sheet(k.sink('steel'), 5, 20, (u, v, out) => { const q = lerp(0.42, TAU - 0.42, u), back = 0.5 - 0.5 * Math.cos(q); out.copy(P(Math.sin(q) * (0.98 + v * 0.34), 0.0 - v * (0.1 + 0.3 * back) + 0.02 * g, Math.cos(q) * (1.14 + v * (0.24 + 0.42 * back)))); }, () => s, d(0, g, 0));
      const rim = Array.from({ length: 19 }, (_, i) => { const q = lerp(0.42, TAU - 0.42, i / 18), back = 0.5 - 0.5 * Math.cos(q); return P(Math.sin(q) * 1.32, -0.1 - 0.3 * back, Math.cos(q) * (1.38 + 0.42 * back)); });
      k.cord('brass', rim, r * 0.05, s, { cols: 6 });
      k.cord('brass', hoop(26, (q) => on(q, -0.06, 1.015)), r * 0.055, s, { closed: true, caps: false, cols: 6 });
      for (let i = 1; i < 12; i++) if (i !== 6) k.bead('brass', on((i / 12) * TAU, 0.13, 1.01), r * 0.055, s, { rows: 4, cols: 6 });
      // the comb, and the plume in its holder behind
      k.cord('steel', [0.42, 0.8, 1.2, 1.57].map((w) => on(0, w, 1.05)).concat([1.2, 0.8, 0.4].map((w) => on(Math.PI, w, 1.05))), [r * 0.045, r * 0.16], s, { cols: 8, up: d(1, 0, 0) });
      const root = on(0, 1.52, 1.1), dir = (y: number, z: number, x: number) => d(0, 1, 0).multiplyScalar(y * r).add(d(0, 0, 1).multiplyScalar(z * r)).add(d(1, 0, 0).multiplyScalar(x * r));
      k.cord('brass', [root.clone().add(dir(-0.12, 0, 0)), root.clone().add(dir(0.12, 0, 0)), root.clone().add(dir(0.24, -0.02, 0))], r * 0.13, s, { cols: 10 });
      // (feathers up out of it, each row leaning farther back, their ends hanging over)
      for (let i = 0; i < 12; i++) { const g = (i % 3) - 1, f = Math.floor(i / 3), w = 0.1 + 0.07 * f; k.spike('plume', [[0.16, 0, 0], [0.75 - 0.08 * f, 0.16 - 0.26 * f, 0.7 * w * g], [1.12 - 0.17 * f, -0.12 - 0.42 * f, 1.5 * w * g], [0.92 - 0.24 * f, -0.52 - 0.42 * f, 2.2 * w * g]].map(([y, z, x]) => root.clone().add(dir(y, z, x))), r * 0.17, s, { tip: 0.3, cols: 7, steps: 7 }); }
      // a horn wants the room the visor would have
      if (k.opt('horn') !== 'none') return;
      const hinge = (g: number) => on(g * 1.45, 0.34, 1.06), vis = (u: number, v: number, o = 0) => { const q = (u * 2 - 1) * 1.45, w = 0.42 + v * 0.62 * Math.pow(Math.cos(q * 0.72), 0.8), beak = 0.26 * Math.exp(-((q / 0.42) ** 2)) * Math.sin(Math.PI * clamp(v * 0.8 + 0.1, 0, 1)); return on(q, w, 1.12 + beak + o); };
      for (const g of [1, -1]) sheet(k.sink('steel'), 7, 24, (u, v, out) => { out.copy(vis(u, v, 0.018 * g)); }, () => s, (p: Vector3) => p.clone().sub(P(0, 0.1, 0)).multiplyScalar(g));
      for (const v of [0, 1]) k.cord('brass', Array.from({ length: 21 }, (_, i) => vis(i / 20, v)), r * 0.042, s, { cols: 6 });
      for (const v of [0.36, 0.62]) for (const g of [1, -1]) k.cord('slot', [0.56, 0.64, 0.73].map((u) => vis(g > 0 ? u : 1 - u, v, 0.022)), [r * 0.012, r * 0.045], s, { cols: 5 });
      for (const g of [1, -1]) k.bead('brass', hinge(g), [r * 0.1, r * 0.14, r * 0.14], s, { rows: 6, cols: 10 });
    },
  },
  {
    id: 'beetle-goggles',
    label: 'Flying goggles',
    about: 'Brass rims padded with leather, on a strap with a buckle. Nobody flies with their eyes open otherwise.',
    slot: 'face',
    channels: { rim: { kind: 'metal', color: '#c08a34' }, pad: { kind: 'leather', color: '#4a2f22' }, strap: { kind: 'leather', color: '#7a4a2c' }, shine: { kind: 'glass', color: '#dff2ff', opacity: 0.3 } },
    build(k) {
      const e = crawlerOf(k.skel).joints.eye, r = plan(k.traits).eye, s = k.on('Head'), D = new Vector3(0.6, 0.16, 1).normalize(), ends: Vector3[] = [];
      for (const g of [1, -1]) {
        const c = new Vector3(e[0] * g, e[1], e[2]), z = new Vector3(D.x * g, D.y, D.z), x = new Vector3(0, 1, 0).cross(z).normalize(), y = new Vector3().crossVectors(z, x), at = (q: number, R: number, f: number) => c.clone().addScaledVector(x, Math.cos(q) * R * r).addScaledVector(y, Math.sin(q) * R * r).addScaledVector(z, f * r), ring = (ch: string, R: number, f: number, w: number) => k.cord(ch, hoop(22, (q) => at(q, R, f)), r * w, s, { closed: true, caps: false, cols: 7 });
        ring('pad', 1.06, 0.2, 0.17);
        ring('pad', 1.05, 0.42, 0.13);
        lathe(k.sink('rim'), [[r * 0.98, r * 0.44], [r * 1.17, r * 0.46], [r * 1.18, r * 0.72], [r * 1.08, r * 0.78], [r * 0.96, r * 0.76], [r * 0.95, r * 0.5]], basis(x, z, y, c), s, { cols: 24 });
        for (let i = 0; i < 6; i++) k.bead('pad', at((i / 6) * TAU + 0.5, 1.18, 0.6), r * 0.055, s, { rows: 4, cols: 6 });
        ends.push(at(g > 0 ? 0 : Math.PI, 1.17, 0.5));
        const inner = at(g > 0 ? Math.PI : 0, 1.12, 0.6);
        if (g > 0) k.cord('strap', [inner, new Vector3(0, inner.y + r * 0.12, inner.z + r * 0.1), inner.clone().setX(-inner.x)], [r * 0.08, r * 0.16], s, { cols: 7, up: new Vector3(0, 0.3, 1) });
      }
      // the strap, over the head behind the eyes
      const n = 15, back = k.j('Head')[2] - 0.01, top = k.flesh.hit([0, k.j('Head')[1], back], [0, 1, 0]) ?? new Vector3(0, e[1] + r, back), pts = Array.from({ length: n }, (_, i) => { const u = i / (n - 1), q = Math.PI * u, f = Math.sin(q), p = new Vector3(Math.cos(q) * Math.abs(ends[0].x) * 1.02, lerp(ends[0].y, top.y + r * 0.1, Math.pow(f, 0.7)), lerp(ends[0].z, back, Math.pow(f, 0.55))), on = k.flesh.onto(p), v = p.clone().sub(on.p).dot(on.n); return v < r * 0.1 ? on.p.addScaledVector(on.n, r * 0.1) : p; });
      k.cord('strap', pts, [r * 0.07, r * 0.2], s, { cols: 8, up: new Vector3(0, 1, -0.2) });
      const b = pts[10], t = pts[11].clone().sub(pts[9]).normalize(), up = new Vector3(0, 1, 0).addScaledVector(t, -t.y).normalize(), w = new Vector3().crossVectors(t, up).normalize(), q = (u: number, v: number) => b.clone().addScaledVector(up, r * 0.11).addScaledVector(t, u * r * 0.2).addScaledVector(w, v * r * 0.27);
      k.cord('rim', [q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)], r * 0.05, s, { closed: true, caps: false, cols: 5 });
      k.cord('rim', [q(-1, 0), q(0, 0), q(1.2, 0)], r * 0.04, s, { cols: 5 });
    },
  },
  {
    id: 'beetle-lantern',
    label: 'Lantern on a crook',
    about: 'A storm lantern that hangs out in front on a bent stick, for going home late.',
    slot: 'back',
    channels: { stick: { kind: 'leather', color: '#8a5a34' }, iron: { kind: 'metal', color: '#4b4a52' }, pane: { kind: 'glass', color: '#ffd98a', opacity: 0.42 }, flame: { kind: 'glow', color: '#ffc24a' }, strap: { kind: 'leather', color: '#5a3826' }, brass: { kind: 'metal', color: '#c99a3c' } },
    build(k) {
      const g = k.need('girth'), a = k.need('saddle'), r = clamp(g.r, 0.11, 0.17), s = k.on(a.bone), P = (x: number, y: number, z: number) => a.at.clone().add(new Vector3(x * r, y * r, z * r)), t = r * 0.055;
      const ring = k.strap('strap', g.at, [0, 0, 1], { wide: r * 0.24, thick: t, round: true, skin: k.trunkAt });
      buckle(k, ring[Math.round(ring.length * 0.14)], r * 0.17, 'brass');
      // the stick stands in a socket on the strap and bends over its head
      lathe(k.sink('iron'), [[r * 0.34, -r * 0.03], [r * 0.3, r * 0.06], [r * 0.14, r * 0.1], [r * 0.13, r * 0.34], [r * 0.09, r * 0.35]], basis(new Vector3(1, 0, 0), a.up, new Vector3().crossVectors(new Vector3(1, 0, 0), a.up), a.at), s, { cols: 14 });
      const top = [P(0, 0.05, 0), P(0, 0.9, -0.16), P(0, 1.62, 0.06), P(0, 1.96, 0.62), P(0, 1.86, 1.2), P(0, 1.62, 1.42), P(0, 1.56, 1.24)];
      k.cord('stick', top, r * 0.062, s, { cols: 8 });
      for (const y of [0.62, 1.5]) k.bead('stick', y < 1 ? P(0, 0.66, -0.12) : P(0, 1.78, 0.25), r * 0.095, s, { rows: 5, cols: 8 });
      const h = P(0, 1.36, 1.44), m = (y: number) => h.clone().add(new Vector3(0, -y * r, 0)), l = (ch: string, prof: [number, number][], cols = 16) => lathe(k.sink(ch), turned(prof.map(([q, y]): [number, number] => [q * r, y * r])), new Matrix4().setPosition(m(0.62)), s, { cols });
      k.cord('iron', hoop(12, (q) => P(0, 1.62, 1.42).add(new Vector3(Math.sin(q) * r * 0.02, -r * 0.1 + Math.cos(q) * r * 0.12, Math.sin(q) * r * 0.1))), r * 0.028, s, { closed: true, caps: false, cols: 5 });
      l('iron', [[0.05, 0.62], [0.1, 0.54], [0.13, 0.42], [0.34, 0.34], [0.36, 0.29], [0.24, 0.28], [0.0005, 0.29]]);
      l('pane', [[0.2, 0.29], [0.27, 0.16], [0.27, -0.04], [0.21, -0.16]]);
      l('iron', [[0.0005, -0.14], [0.24, -0.15], [0.33, -0.19], [0.33, -0.27], [0.26, -0.31], [0.0005, -0.31]]);
      for (let i = 0; i < 4; i++) { const q = (i / 4) * TAU + 0.78, c = (R: number, y: number) => m(0.62).add(new Vector3(Math.cos(q) * R * r, y * r, Math.sin(q) * R * r)); k.cord('iron', [c(0.29, 0.31), c(0.31, 0.06), c(0.28, -0.18)], r * 0.024, s, { cols: 5 }); }
      k.spike('flame', [m(0.75), m(0.6), m(0.42)], r * 0.12, s, { tip: 0.2, cols: 9 });
    },
  },
  {
    id: 'beetle-backpack',
    label: 'Backpack and bedroll',
    about: 'A canvas pack with a flap and a pocket, a blanket rolled up on top and a tin mug that rattles.',
    slot: 'back',
    channels: { canvas: { kind: 'cloth', color: '#7f8a4e' }, flap: { kind: 'cloth', color: '#6b743f' }, strap: { kind: 'leather', color: '#6f4227' }, brass: { kind: 'metal', color: '#d1a13d' }, roll: { kind: 'check', color: '#b8452f' }, mug: { kind: 'metal', color: '#dfe4e2' } },
    build(k) {
      const g = k.need('girth'), a = k.need('saddle'), r = clamp(g.r, 0.11, 0.165), s = k.on(a.bone), z = a.ahead.clone().addScaledVector(a.up, -a.ahead.dot(a.up)).normalize(), x = new Vector3().crossVectors(a.up, z).normalize(), P = (u: number, v: number, w: number) => a.at.clone().addScaledVector(x, u * r).addScaledVector(a.up, v * r).addScaledVector(z, w * r), t = r * 0.055, sq = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
      const sack = (ch: string, c: V3, w: V3, rows = 12, cols = 20) => ball(k.sink(ch), basis(x, a.up, z, P(...c)).multiply(new Matrix4().makeScale(w[0] * r, w[1] * r, w[2] * r)), s, { rows, cols, warp: (p) => { p.x = sq(p.x, 0.55); p.y = sq(p.y, 0.6); p.z = sq(p.z, 0.6) * (1 - 0.12 * p.y); } });
      sack('canvas', [0, 0.56, -0.06], [0.62, 0.6, 0.36], 14, 24);
      // the flap over it, hemmed, two straps with buckles down its back
      sack('flap', [0, 0.92, -0.08], [0.67, 0.28, 0.41]);
      for (const g2 of [1, -1]) {
        k.cord('strap', [P(0.3 * g2, 1.2, -0.02), P(0.3 * g2, 1.16, -0.42), P(0.3 * g2, 0.86, -0.54), P(0.3 * g2, 0.42, -0.47)], [t * 0.4, r * 0.055], s, { cols: 6, up: z.clone().negate() });
        k.cord('brass', [P(0.21 * g2, 0.6, -0.52), P(0.39 * g2, 0.6, -0.52), P(0.39 * g2, 0.45, -0.5), P(0.21 * g2, 0.45, -0.5)], r * 0.022, s, { closed: true, caps: false, cols: 5 });
        sack('canvas', [0.62 * g2, 0.38, -0.06], [0.2, 0.28, 0.24], 8, 14);
        k.cord('flap', [P(0.79 * g2, 0.5, 0.14), P(0.83 * g2, 0.53, -0.06), P(0.79 * g2, 0.5, -0.26)], [r * 0.03, r * 0.07], s, { cols: 6, up: x });
      }
      sack('canvas', [0, 0.3, -0.46], [0.24, 0.2, 0.12], 8, 14);
      // the blanket: rolled, its end a spiral, tied down twice
      const c = (u: number, q = 0, R = 0) => P(u, 1.38 + Math.sin(q) * R, -0.06 + Math.cos(q) * R);
      lathe(k.sink('roll'), [[0.0005, -r * 0.8], [r * 0.2, -r * 0.8], [r * 0.235, -r * 0.76], [r * 0.24, 0], [r * 0.235, r * 0.76], [r * 0.2, r * 0.8], [0.0005, r * 0.8]], basis(a.up, x, z.clone().negate(), c(0)), s, { cols: 18 });
      for (const e of [1, -1]) k.cord('strap', Array.from({ length: 16 }, (_, i) => c(0.805 * e, i * 0.72, 0.03 + i * 0.0115)), r * 0.012, s, { cols: 4 });
      for (const e of [0.42, -0.42]) k.cord('strap', hoop(14, (q) => c(e, q, 0.25)), [r * 0.02, r * 0.045], s, { closed: true, caps: false, cols: 6, up: x });
      // round its forebody; and the mug on a hook
      const ring = k.strap('strap', g.at, [0, 0, 1], { wide: r * 0.2, thick: t, round: true, skin: k.trunkAt });
      buckle(k, ring[Math.round(ring.length * 0.16)], r * 0.15, 'brass');
      for (const e of [1, -1]) k.cord('strap', [P(0.34 * e, 0.9, 0.3), P(0.4 * e, 0.55, 0.42), P(0.42 * e, 0.12, 0.3), P(0.46 * e, 0.0, 0.06)], [t * 0.4, r * 0.07], s, { cols: 6, up: z });
      const mug = P(0.98, 0.24, 0.05), mm = basis(x, a.up, z, mug);
      lathe(k.sink('mug'), [[0.0005, -r * 0.13], [r * 0.12, -r * 0.13], [r * 0.14, -r * 0.1], [r * 0.14, r * 0.12], [r * 0.16, r * 0.14], [r * 0.125, r * 0.13], [r * 0.12, -r * 0.08], [0.0005, -r * 0.09]], mm, s, { cols: 14 });
      k.cord('mug', [P(0.98, 0.33, 0.17), P(0.98, 0.31, 0.3), P(0.98, 0.18, 0.3), P(0.98, 0.15, 0.18)], r * 0.025, s, { cols: 5 });
      k.cord('strap', [P(0.98, 0.33, 0.24), P(0.94, 0.5, 0.2), P(0.74, 0.62, 0.08)], r * 0.025, s, { cols: 5 });
    },
  },
  {
    id: 'beetle-boots',
    label: 'Six rubber boots',
    about: 'Yellow, with a grey rim, for puddles. Getting them on takes most of the morning.',
    slot: 'feet',
    channels: { boot: { kind: 'rubber', color: '#e8b52e' }, rim: { kind: 'rubber', color: '#5b6670' } },
    build(k) {
      // (a digger's front shins are shovels)
      const dig = k.opt('nose') === 'shovel';
      sleeve(k, 'boot', { piece: 1, from: 0.6, to: 1, off: 0.009, rim: 'rim', n: 1, legs: dig ? [1, 2] : undefined });
      if (dig) sleeve(k, 'boot', { piece: 1, from: 0.55, to: 1, off: 0.02, rim: 'rim', n: 1, legs: [0] });
      crawlerOf(k.skel).joints.legs.forEach((_l, i) => k.sides((_s, side) => {
        const a = k.skel.at[k.skel.index[`${side}Foot${i + 1}`]], b = k.skel.at[k.skel.index[`${side}Tip${i + 1}`]], s = k.on(`${side}Foot${i + 1}`), z = b.clone().sub(a), len = z.length(), y = new Vector3(0, 1, 0).addScaledVector(z.normalize(), -z.y).normalize(), x = new Vector3().crossVectors(y, z), r = 0.031 * Math.sqrt(k.b('stout')), c = a.clone().lerp(b, 0.56).addScaledVector(y, r * 0.24);
        // the foot of it, blunt and high in the toe, on a sole with a heel
        const foot = (ch: string, w: number, top: number, low: number, l: number) => ball(k.sink(ch), basis(x, y, z, c).multiply(new Matrix4().makeScale(r * w, r, len * l)), s, { rows: 12, cols: 16, warp: (p) => { const blunt = Math.sqrt(Math.max(0, 1 - p.z * p.z)), f = blunt > 1e-4 ? Math.pow(blunt, 0.5) / blunt : 1; p.x *= f * (1 + 0.16 * p.z); p.y = clamp(p.y * f * 1.05, low, top); } });
        foot('boot', 1.02, 1.05, -0.62, 0.69);
        foot('rim', 1.13, -0.5, -0.86, 0.72);
        const w = legWide(k, i, 1, 0.97), e = w.r + (dig && !i ? 0.0195 : 0.0088);
        k.bead('boot', new Vector3(w.at.x * _s, w.at.y, w.at.z), e, s, { rows: 10, cols: 16 });
        k.bead('rim', c.clone().addScaledVector(z, -len * 0.4).addScaledVector(y, -r * 0.92), [r * 0.72, r * 0.24, r * 0.6], s, { rows: 5, cols: 10 });
      }));
    },
  },
];
/** A buckle on a strap, where one of its points is. */
function buckle(k: Kit, at: { p: Vector3; n: Vector3 }, w: number, channel: string): void {
  const z = new Vector3(0, 0, 1).addScaledVector(at.n, -at.n.z).normalize(), x = new Vector3().crossVectors(at.n, z).normalize(), q = (u: number, v: number) => at.p.clone().addScaledVector(at.n, w * 0.12).addScaledVector(x, u * w * 0.55).addScaledVector(z, v * w * 0.9), s = k.trunkAt(at.p);
  k.cord(channel, [q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)], w * 0.13, s, { closed: true, caps: false, cols: 6 });
  k.cord(channel, [q(-1, 0), q(0, 0.05), q(1.15, 0)], w * 0.09, s, { cols: 5 });
}

registerSpecies({
  id: 'beetle',
  label: 'Beetle',
  about: 'Six legs, a hard coat that opens, and wings under it: stag and rhinoceros beetles with their weapons, a ladybird, a scarab with its ball, a firefly with its lamp.',
  group: 'small',
  plan: 'crawler',
  scale: 0.16,
  sliders: {
    legs: { label: 'Legs', min: 0.7, max: 1.7 },
    stout: { label: 'Stoutness of the legs', min: 0.5, max: 1.7 },
    wide: { label: 'Width', min: 0.55, max: 1.5 },
    dome: { label: 'Height of the back', min: 0.5, max: 1.8 },
    long: { label: 'Length', min: 0.75, max: 1.4 },
    thorax: { label: 'Forebody', min: 0.6, max: 1.5 },
    head: { label: 'Head', min: 0.65, max: 1.4 },
    eyes: { label: 'Eyes', min: 0.5, max: 1.6 },
    horns: { label: 'Horns or antlers', min: 0.4, max: 1.6 },
    feelers: { label: 'Feelers', min: 0.5, max: 1.5 },
  },
  options: {
    shape: { label: 'Back', values: ['oval', 'globe', 'long'] },
    jaws: { label: 'Jaws', values: ['small', 'antlers'] },
    horn: { label: 'Horns', values: ['none', 'one', 'three'] },
    nose: { label: 'Head', values: ['round', 'snout', 'shovel'] },
    feelers: { label: 'Feelers', values: ['club', 'long', 'elbow', 'fan'] },
    shell: { label: 'Wing cases', values: ['smooth', 'grooved', 'pitted'] },
    lamp: { label: 'A lamp in its tail', values: ['none', 'lit'] },
  },
  patterns: ['plain', 'spots', 'bands', 'metal', 'speckled', 'edged'],
  colors: { shell: '#5a2f22', chest: '#2e2226', light: '#d9b98a', dark: '#1b1518', mark: '#8a4a2c', legs: '#2c2024', horn: '#7a3524', eyes: '#c98a2e', feeler: '#3a2a26', inside: '#4a2a22', wing: '#d8c7a0', lamp: '#d8ff7a' },
  breeds: {
    stag: { label: 'Stag beetle', about: 'A knight of the oak wood, with antlers for jaws. They are for wrestling; it lives on sap.', size: 1.15, body: { head: 1.18, thorax: 1.05, wide: 1, dome: 1.02, eyes: 0.95 }, options: { jaws: 'antlers', feelers: 'elbow', shell: 'smooth' }, pattern: 'plain' },
    rhino: { label: 'Rhinoceros beetle', about: 'As strong as eight hundred and fifty of itself, or so it says, and it has the horns to go with it.', size: 1.3, body: { wide: 1.22, dome: 1.35, thorax: 1.25, head: 0.95, stout: 1.3, long: 0.98 }, options: { horn: 'three', feelers: 'fan', shell: 'smooth' }, pattern: 'plain', colors: { shell: '#7a3b22', chest: '#3a2420', light: '#d9a56a', dark: '#1c1210', mark: '#a8582e', legs: '#33201c', horn: '#33201c', eyes: '#d9a13a', feeler: '#8a4a2c' } },
    ladybird: { label: 'Ladybird', about: 'Seven spots, a good temper, and a hundred greenfly before supper.', size: 0.6, body: { wide: 1.34, dome: 1.55, long: 0.86, thorax: 0.72, head: 0.92, legs: 0.82, stout: 0.95, eyes: 1.3, feelers: 0.9 }, options: { shape: 'globe', feelers: 'club', shell: 'smooth' }, pattern: 'spots', colors: { shell: '#d63a26', chest: '#211c22', light: '#f3ecdc', dark: '#17131a', mark: '#1d181f', legs: '#241e25', horn: '#211c22', eyes: '#4a7a9a', feeler: '#8a5a3a', inside: '#7a2a20' } },
    scarab: { label: 'Scarab', about: 'It rolls its ball by the stars, backward, and nobody has ever talked it out of it.', size: 0.95, body: { wide: 1.28, dome: 1.2, long: 0.86, thorax: 1.12, head: 1.1, stout: 1.4, legs: 1.05, eyes: 0.95, feelers: 0.8 }, options: { nose: 'shovel', feelers: 'fan', shell: 'grooved' }, pattern: 'metal', colors: { shell: '#1f6a5a', chest: '#1f5f58', light: '#d9c27a', dark: '#0f2a2a', mark: '#4fa86a', legs: '#1f4a48', horn: '#1f5f58', eyes: '#e0a83a', feeler: '#b8763a', inside: '#2a2a2a' } },
    firefly: { label: 'Firefly', about: 'By day a plain brown beetle. By night a green light over the meadow that goes on and off, and is answered.', size: 0.6, body: { wide: 0.82, dome: 0.78, long: 1.12, thorax: 0.95, head: 0.88, legs: 0.95, stout: 0.75, eyes: 1.35, feelers: 1.3 }, options: { shape: 'long', feelers: 'club', shell: 'grooved', lamp: 'lit' }, pattern: 'edged', colors: { shell: '#3a3230', chest: '#d9824a', light: '#e8c98a', dark: '#1d1819', mark: '#d9a24a', legs: '#4a3a34', horn: '#3a3230', eyes: '#5a8f5c', feeler: '#3a2e2c', lamp: '#d4ff6a' } },
    longhorn: { label: 'Longhorn beetle', about: 'Its feelers are half as long again as all the rest of it, and it does not know where to put them.', size: 0.95, body: { wide: 0.86, dome: 0.92, long: 1.2, thorax: 0.88, head: 0.96, legs: 1.3, stout: 0.85, eyes: 1.1 }, options: { shape: 'long', feelers: 'long', shell: 'pitted' }, pattern: 'bands', colors: { shell: '#5b83a6', chest: '#5b83a6', light: '#c9dbe6', dark: '#17202c', mark: '#17202c', legs: '#6a8fae', horn: '#5b83a6', eyes: '#d9b03a', feeler: '#7fa6c4', inside: '#2a2f3a' } },
    weevil: { label: 'Weevil', about: 'All nose, with the feelers halfway along it. It falls over a good deal.', size: 0.5, body: { wide: 1.12, dome: 1.3, long: 0.9, thorax: 0.85, head: 0.92, legs: 0.95, eyes: 1.25, feelers: 1.05 }, options: { shape: 'globe', nose: 'snout', feelers: 'elbow', shell: 'grooved' }, pattern: 'speckled', colors: { shell: '#8a6a3f', chest: '#7a5a36', light: '#e6cf9a', dark: '#3a2a1c', mark: '#d9b872', legs: '#6f4f30', horn: '#6a4a2e', eyes: '#7a3a2a', feeler: '#5a3f28' } },
  },
  skeleton(t) {
    const s = crawler(onLegs(bones(t), plan(t).legs), { head: 0.62, jaw: t.options.jaws === 'antlers' ? [0, 24, 0] : [0, 34, 0], wings: [{ open: [0, -84, 0], tip: [0, 0, 0], beat: [52, 34], grow: 1.9 }], air: 22 }), c = s.j('Body'), { z0, up } = plan(t), at = (y: number, z: number): V3 => [0, c[1] + (y - c[1]) / BALL, c[2] + (z - c[2]) / BALL];
    TRAITS.set(s, t);
    s.bone('Ball', 'Tow', c).bone('Roll', 'Ball', at(round(t), ballAt(t)));
    if (t.options.lamp === 'lit') s.bone('Lamp', 'Abdomen', [0, 0.162 + up, z0 + 0.05]).bone('Halo', 'Abdomen', [0, 0.162 + up, z0 + 0.05]);
    return s;
  },
  flesh(k) {
    const f = k.flesh, t = k.traits, { wide, dome, z0, z1, front, hz, h, th, b, up, eye, y0: rise } = plan(t), J = crawlerOf(k.skel).joints, H = (x: number, y: number, z: number): V3 => [x * h, 0.2 + up + y * h, hz + z * h], y0 = 0.2 + up, nose = k.opt('nose'), horn = k.opt('horn'), g = b('horns'), lamp = k.opt('lamp') === 'lit';
    f.cell = 0.0112;
    // under the cases: what carries the legs, and the soft hind body in its rings
    f.tube({ part: 'belly', bones: ['Body', 'Abdomen'], k: 0.012, e: 2.2, cap: 0.5, keys: [{ p: [0, y0 - 0.028, z1 + 0.03], r: [wide * 0.76, Math.max(0.03, dome * rise * 0.86), 0.05] }, { p: [0, y0 - 0.03, lerp(z1, z0, 0.2)], r: [wide * 0.84, dome * 0.62 + 0.02, 0.062] }, { p: [0, y0 - 0.03, lerp(z1, z0, 0.45)], r: [wide * 0.86, dome * 0.5 + 0.02, 0.064] }, { p: [0, y0 - 0.032, lerp(z1, z0, 0.75)], r: [wide * 0.68, dome * 0.32 + 0.02, 0.05] }, { p: [0, y0 - 0.034, z0 + (lamp ? -0.02 : 0.05)], r: [wide * (lamp ? 0.38 : 0.3), 0.028, 0.032] }] });
    for (const v of [0.3, 0.44, 0.57, 0.7, 0.83]) { const z = lerp(z1, z0, v), w = wide * 1.05, q = dome * (0.75 - 0.5 * v); f.crease([[0, y0 + q, z], [-w * 0.6, y0 + q * 0.75, z], [-w, y0 - 0.03, z], [-w * 0.6, y0 - 0.09, z - 0.008], [0, y0 - 0.105, z - 0.012], [w * 0.6, y0 - 0.09, z - 0.008], [w, y0 - 0.03, z], [w * 0.6, y0 + q * 0.75, z], [0, y0 + q, z]], 0.008, 0.008, 'belly'); }
    // the forebody, one plate from edge to edge, with a rim
    const cw = wide * Math.min(1.02, 0.86 + 0.12 * th), ch = 0.115 * Math.sqrt(th) * lerp(1, b('dome'), 0.55);
    f.tube({ part: 'chest', bones: ['Chest'], k: 0.012, e: 2.35, cap: 0.35, keys: [{ p: [0, y0 - 0.006, z1 + 0.018], r: [cw * 0.9, ch * 0.9, 0.05] }, { p: [0, y0 - 0.004, lerp(z1, front, 0.45)], r: [cw, ch, 0.06] }, { p: [0, y0 - 0.004, lerp(z1, front, 0.85)], r: [cw * 0.8, ch * 0.78, 0.055] }, { p: [0, y0, front + 0.004], r: [cw * 0.58, ch * 0.5, 0.045] }] });
    f.crease([[-cw * 0.62, y0 + ch * 0.68, front - 0.018], [0, y0 + ch * 0.78, front - 0.03], [cw * 0.62, y0 + ch * 0.68, front - 0.018]], 0.009, 0.009, 'chest');
    f.crease([[0, y0 + ch * 1.02, z1 + 0.03], [0, y0 + ch * 0.95, front - 0.05]], 0.008, 0.006, 'chest');
    // the head
    if (nose === 'shovel') f.tube({ part: 'head', bones: ['Head'], k: 0.012, e: 2.5, cap: 0.4, keys: [{ p: H(0, 0.0, -0.02), r: [0.085 * h, 0.05 * h, 0.05 * h] }, { p: H(0, 0.004, 0.06), r: [0.112 * h, 0.045 * h, 0.036 * h] }, { p: H(0, -0.016, 0.12), r: [0.108 * h, 0.022 * h, 0.018 * h] }, { p: H(0, -0.024, 0.15), r: [0.07 * h, 0.012 * h, 0.012 * h] }] });
    else f.tube({ part: 'head', bones: ['Head'], k: 0.012, e: 2.25, cap: 0.8, keys: [{ p: H(0, 0, -0.03), r: [0.078 * h, 0.055 * h, 0.05 * h] }, { p: H(0, 0.008, 0.05), r: [0.092 * h, 0.062 * h, 0.052 * h] }, { p: H(0, -0.002, 0.105), r: [0.066 * h, 0.046 * h, 0.042 * h] }] });
    if (nose === 'shovel') for (const [x, z, a] of [[0.088, 0.13, 40], [0.056, 0.152, 62], [0.02, 0.164, 82]]) f.both(() => f.tube({ part: 'head', bones: ['Head'], k: 0.006, keys: [{ p: H(x - 0.006, -0.022, z - 0.022), r: [0.016 * h, 0.012 * h] }, { p: H(x + Math.cos((a * Math.PI) / 180) * 0.022, -0.024, z + Math.sin((a * Math.PI) / 180) * 0.022), r: 0.0075 * h }] }));
    if (nose === 'snout') f.tube({ part: 'snout', bones: ['Head'], k: 0.02, keys: [{ p: H(0, 0.0, 0.08), r: 0.04 * h }, { p: H(0, -0.02, 0.16), r: thick(k, 0.025 * h) }, { p: H(0, -0.06, 0.235), r: thick(k, 0.021 * h) }, { p: H(0, -0.105, 0.285), r: thick(k, 0.024 * h) }] });
    // the back of its eyes, set into the head
    f.both(() => f.ball({ part: 'head', bone: 'Head', at: [J.eye[0] - 0.24 * eye, J.eye[1] - 0.12 * eye, J.eye[2] - 0.36 * eye], r: eye * 0.95, k: 0.016 }));
    // cheeks behind the jaws of a stag
    if (k.opt('jaws') === 'antlers') {
      f.both(() => { f.ball({ part: 'head', bone: 'Head', at: H(0.07, 0.006, 0.03), r: [0.045 * h, 0.048 * h, 0.06 * h], k: 0.02 }); });
      const a = antler(t).map(([x, y, z]): V3 => [x, y + up, z]), r = 0.021 * Math.sqrt(g) * h, P = (i: number, dx: number, dy: number, dz: number): V3 => [a[i][0] + dx * h * g, a[i][1] + dy * h * g, a[i][2] + dz * h * g];
      f.both(() => f.limb('jaw', 0.008, () => {
        f.tube({ part: 'jaw', bones: ['LeftJaw'], k: 0.008, keys: [{ p: a[0], r: r * 1.5 }, { p: a[1], r: [r * 1.15, r * 1.3] }, { p: a[2], r: [r * 0.95, r * 1.15] }, { p: a[3], r: [r * 0.8, r * 0.95] }, { p: a[4], r: thick(k, r * 0.34) }] });
        f.tube({ part: 'jaw', bones: ['LeftJaw'], k: 0.01, keys: [{ p: P(2, -0.004, 0, -0.03), r: r * 0.75 }, { p: P(2, -0.05, 0.004, -0.018), r: thick(k, r * 0.3) }] });
        f.tube({ part: 'jaw', bones: ['LeftJaw'], k: 0.01, keys: [{ p: P(3, 0.004, 0, -0.006), r: r * 0.72 }, { p: P(3, 0.028, 0.012, 0.05), r: thick(k, r * 0.28) }] });
        for (const z of [0.012, 0.034]) f.tube({ part: 'jaw', bones: ['LeftJaw'], k: 0.006, keys: [{ p: P(3, -0.012 - z * 0.5, 0.004, z), r: r * 0.5 }, { p: P(3, -0.032 - z * 0.5, 0.004, z - 0.004), r: thick(k, r * 0.24) }] });
      }));
    } else if (nose !== 'snout') { const [a, c] = J.jaws!; f.both(() => f.limb('jaw', 0.005, () => f.tube({ part: 'jaw', bones: ['LeftJaw'], k: 0.005, keys: [{ p: [a[0] * 0.9, a[1], a[2] - 0.012], r: 0.02 * h }, { p: [a[0] * 0.95, (a[1] + c[1]) / 2, lerp(a[2], c[2], 0.6)], r: 0.016 * h }, { p: c, r: thick(k, 0.007 * h) }] }))); }
    // horns: a long one on the head that forks at its end, and two on the forebody
    if (horn !== 'none') {
      const q = (y: number, z: number, x = 0): V3 => H(x * g, 0.03 + y * g, 0.055 + z * g);
      f.tube({ part: 'horn', bones: ['Head'], k: 0.022, keys: [{ p: q(-0.01, 0), r: 0.036 * h }, { p: q(0.09, 0.075), r: 0.025 * h * Math.sqrt(g) }, { p: q(0.2, 0.09), r: 0.02 * h * Math.sqrt(g) }, { p: q(0.285, 0.055), r: thick(k, 0.015 * h * Math.sqrt(g)) }] });
      f.both(() => f.tube({ part: 'horn', bones: ['Head'], k: 0.012, keys: [{ p: q(0.27, 0.062), r: thick(k, 0.013 * h) }, { p: q(0.33, 0.052, 0.035), r: thick(k, 0.012 * h) }, { p: q(0.355, 0.075, 0.062), r: thick(k, 0.005) }] }));
      if (horn === 'three') {
        const c = (x: number, y: number, z: number): V3 => [x, y0 + ch * 0.86 + y * g, lerp(z1, front, 0.62) + z * g];
        f.tube({ part: 'hornB', bones: ['Chest'], k: 0.03, keys: [{ p: c(0, -0.03, -0.02), r: 0.046 }, { p: c(0, 0.04, 0.045), r: 0.027 }, { p: c(0, 0.06, 0.12), r: 0.019 }] });
        f.both(() => f.tube({ part: 'hornB', bones: ['Chest'], k: 0.012, keys: [{ p: c(0.002, 0.058, 0.108), r: 0.018 }, { p: c(0.03, 0.06, 0.15), r: thick(k, 0.012) }, { p: c(0.05, 0.05, 0.185), r: thick(k, 0.005) }] }));
      }
    }
    // the small plate where the cases and the forebody meet
    f.ball({ part: 'shield', bone: 'Body', at: [0, y0 + dome * rise * 1.0 + 0.004, z1 - 0.012], r: [0.03, 0.017, 0.045], k: 0.002 });
    const r = 0.03 * b('stout'), dig = nose === 'shovel';
    legs(k, (i) => ({ ...LEGS.insect, r: r * (i === 0 && dig ? 1.2 : 1), tibia: i === 0 && dig ? [[0, 0.55], [0.3, 0.8], [0.75, 1.05], [0.98, 0.9]] : LEGS.insect.tibia, foot: [[0, 0.42], [0.5, 0.42], [1, 0.38]] }));
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.02 && y > 0.12 ? 1.4 : 1),
  fur: null,
  paint(p, c, t) {
    const seed = t.seed, l = legOf(p), n = noise(p.x, p.y, p.z, 0.05, seed);
    if (p.cut) { p.set(c.inside).tone(0.8 + 0.3 * n); return; }
    if (p.on === 'caseIn') p.set(c.inside).tone(0.8);
    else if (l && !p.on) {
      p.set(c.legs).mix(c.light, t.pattern === 'bands' && l.piece !== 'coxa' ? 0 : 0.25 * joints(p, 0.05));
      if (t.pattern === 'bands') p.mix(c.dark, 0.9 * joints(p, 0.16));
      if (l.piece === 'foot') { const v = p.s * 4, q = v - Math.floor(v); p.mix(c.dark, 0.7 * (1 - edge(Math.min(q, 1 - q), 0.09, 0.05))); }
    } else if (p.on === 'case') cases(p, c, t);
    else if (p.part === 'chest' || p.part === 'hornB' || p.part === 'shield') {
      p.set(p.part === 'hornB' ? c.horn : c.chest);
      if (t.pattern === 'spots') p.mix(c.light, edge(Math.abs(p.nx), 0.52, 0.05) * edge(p.s, 0.42, 0.05) * edge(p.ny, -0.2, 0.1));
      if (t.pattern === 'edged') p.mix(c.legs, edge(0.22 - p.ny, 0, 0.08)).mix(c.dark, 0.85 * (1 - edge(Math.hypot(p.x / 0.05, (p.s - 0.45) / 0.34), 1, 0.12)) * edge(p.ny, 0, 0.2)).mix(c.light, 0.5 * edge(Math.abs(p.nx), 0.72, 0.1));
      if (t.pattern === 'speckled') p.mix(c.mark, 0.8 * edge(cloud(p.x, p.y, p.z, 0.05, seed), 0.6, 0.05));
      if (t.pattern === 'bands') p.mix(c.dark, 0.9 * (1 - edge(Math.hypot(Math.abs(p.x) - 0.045, (p.s - 0.55) * 0.14), 0.022, 0.008)) * edge(p.ny, 0.2, 0.2));
      p.mix(c.dark, 0.35 * pits(p, 0.02, 0.18, seed) * edge(p.ny, 0, 0.3));
    } else if (p.part === 'head' || p.part === 'snout') {
      p.set(c.chest).mix(c.dark, 0.25);
      if (t.pattern === 'spots') p.mix(c.light, 0.9 * (1 - edge(Math.hypot(Math.abs(p.x) - 0.03, p.ny - 0.75), 0.2, 0.05)) * 0);
      if (p.part === 'snout') p.mix(c.dark, 0.5 * edge(p.s, 0.82, 0.05));
    } else if (p.part === 'horn' || p.part === 'jaw') p.set(c.horn).mix(c.dark, 0.55 * edge(p.s, 0.55, 0.5));
    else { const back = edge(p.ny - Math.max(Math.abs(p.nx), Math.abs(p.nz)), 0.02, 0.12); p.set(c.legs).mix(c.light, 0.05 + 0.3 * edge(-p.ny, 0.35, 0.4)).mix(c.inside, 0.85 * back * (1 - edge(Math.abs(p.x), 0.092, 0.012))).tone(1 + 0.12 * back); }
    if (p.on === 'lid') p.set(c.chest).tone(1.35).mix(c.light, 0.14);
    if (t.pattern === 'metal' && (!p.on || p.on === 'case') && p.part !== 'belly') p.mix(c.mark, 0.75 * edge(p.ny * 0.8 + p.nz * 0.5 + (n - 0.5) * 0.2, 0.45, 0.35)).mix(c.light, 0.3 * edge(p.ny * 0.6 - p.nz * 0.75 + (n - 0.5) * 0.2, 0.6, 0.3));
    p.on ||= 'skin';
    p.tone(0.95 + 0.1 * n);
    if (p.on === 'case' || (p.on === 'skin' && p.part !== 'belly')) p.mix([1, 1, 1], 0.7 * gloss(p, p.on === 'case' ? 12 : l ? 11 : 12, undefined, 0.3));
  },
  channels: { feeler: { kind: 'plastic', color: 'feeler' }, ring: { kind: 'plastic', color: 'dark' }, wing: { kind: 'glass', color: 'wing', opacity: 0.4 }, vein: { kind: 'leather', color: '#7a5a3a', ink: false }, lamp: { kind: 'glow', color: 'lamp' }, halo: { kind: 'glass', color: 'lamp', opacity: 0.22, ink: false }, ball: { kind: 'felt', color: '#7a5636' }, clod: { kind: 'felt', color: '#5f4229' }, straw: { kind: 'straw', color: '#c9a659' }, thorn: { kind: 'plastic', color: 'legs' } },
  parts(k) {
    const t = k.traits, { wide, z0, h, b, eye } = plan(t), J = crawlerOf(k.skel).joints, f = b('feelers'), way = k.opt('feelers'), up = plan(t).up, y0 = 0.2 + up;
    wingCases(k, { ...plan(t).dome2, relief: k.opt('shell') === 'grooved' ? (v, a) => -0.0045 * Math.pow(Math.cos(Math.PI * 7 * a), 8) * (a > 0.1 && a < 0.93 ? 1 : 0) * Math.sin(Math.PI * Math.min(1, v * 1.02 + 0.02)) : undefined });
    k.eye({ at: J.eye, r: eye / (1 + 0.12 * t.toon), dir: [0.6, 0.16, 1], iris: 0.68, pupil: 0.6, lid: 14, rim: 0.12, glint: 0.28 });
    feelers(k, 'feeler', way === 'long' ? [0.013, 0.0045] : [0.009 * Math.sqrt(h), 0.007 * Math.sqrt(h)], { pieces: way === 'long' ? 11 : way === 'elbow' ? 5 : 7, knob: way === 'long' ? 0.5 : 0.3, other: way === 'long' ? 'ring' : undefined, club: way === 'long' ? undefined : [0.013 * f, 0.013 * f, 0.017 * f] });
    if (way === 'fan') k.sides((s, side) => { const e = J.feelers![2], c = new Vector3(e[0] * s, e[1], e[2]); for (const a of [-0.7, -0.1, 0.5]) k.spike('feeler', [c, c.clone().add(new Vector3((0.03 + 0.01 * a) * s, 0.012 + 0.03 * a, 0.03).multiplyScalar(f)), c.clone().add(new Vector3((0.05 + 0.014 * a) * s, 0.01 + 0.055 * a, 0.066).multiplyScalar(f))], 0.0085 * f, k.on(side + 'Feeler2'), { tip: 0.7, cols: 6, steps: 4 }); });
    // the wings, folded small under the cases; they grow as they open
    const [root, , tip] = J.wings![0], long = Math.hypot(tip[0] - root[0], tip[2] - root[2]), w: WingShape = { root, along: [tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]], ahead: [1, 0, 0], long, front: (v) => wide * (0.16 + 0.16 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1))) * (1 - 0.8 * Math.pow(v, 8)), back: (v) => wide * (0.12 + 0.34 * Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.1))) * (1 - 0.8 * Math.pow(v, 8)), camber: 0.006 };
    wing(k, w, { bone: 'Wing', tip: 'WingTip', fold: 0.5, channel: 'wing', vein: 'vein', r: 0.0022, veins: [[0.5, 0.97, 0.5], [0.1, 0.98, -0.1], [-0.3, 0.92, -0.62], [-0.6, 0.6, -0.95]] });
    tips(k, 0.022 * Math.sqrt(b('stout')), 0.0052 * Math.sqrt(b('stout')), 'thorn');
    // spurs on the shins; the front ones of a digger are a rake
    const dig = k.opt('nose') === 'shovel';
    k.sides((s, side) => J.legs.forEach((l, i) => {
      const a = new Vector3(...k.j('LeftTibia' + (i + 1))), c = new Vector3(...k.j('LeftFoot' + (i + 1))), way2 = new Vector3(Math.cos(((l.way + 90) * Math.PI) / 180), 0.1, Math.sin(((l.way + 90) * Math.PI) / 180)), n = dig && !i ? 4 : 3;
      for (let j = 0; j < n; j++) { const p = a.clone().lerp(c, dig && !i ? 0.42 + 0.18 * j : 0.4 + 0.22 * j), out = i === 2 ? way2.clone().negate() : way2.clone(), q = k.flesh.hit(p, out, 0.1); if (!q) continue; const m = (v: Vector3) => new Vector3(v.x * s, v.y, v.z), len = (dig && !i ? 0.034 : 0.02) * Math.sqrt(b('stout')); k.spike('thorn', [m(q.clone().addScaledVector(out, -len * 0.3)), m(q.clone().addScaledVector(out, len * 0.6).add(new Vector3(0, -len * 0.2, 0))), m(q.clone().addScaledVector(out, len).add(new Vector3(0, -len * 0.5, 0)))], len * 0.27, k.on(`${side}Tibia${i + 1}`), { cols: 5, steps: 3 }); }
    }));
    // (three rings of light, the skin of the hind body showing between them)
    if (k.opt('lamp') === 'lit') for (const [d, r, q] of [[0.088, 0.74, 0.056], [0.036, 0.62, 0.049], [-0.018, 0.48, 0.041]]) k.bead('lamp', [0, y0 - 0.038, z0 + d], [wide * r, q, d < 0 ? 0.042 : 0.029], k.on('Lamp'), { rows: 12, cols: 22 });
    if (k.opt('lamp') === 'lit') k.bead('halo', k.j('Halo'), [(wide * 1.25) / HALO, 0.1 / HALO, 0.15 / HALO], k.on('Halo'), { rows: 10, cols: 16 });
    // its ball: earth and straw, the size of a pea until it is wanted
    const R = round(t) / BALL, o = new Vector3(...k.j('Roll')), roll = k.on('Roll');
    k.bead('ball', o, R, roll, { rows: 16, cols: 24, warp: (p) => { p.multiplyScalar(1 + 0.045 * Math.sin(p.x * 5.1 + 1) * Math.cos(p.y * 4.3) + 0.03 * Math.sin(p.z * 9 + p.x * 4)); } });
    for (let i = 0; i < 26; i++) { const y = 1 - (2 * i + 1) / 26, q = i * 2.4, d = new Vector3(Math.cos(q) * Math.sqrt(1 - y * y), y, Math.sin(q) * Math.sqrt(1 - y * y)), e = new Vector3(Math.sin(i * 7.1), Math.cos(i * 3.7), Math.sin(i * 1.9)).cross(d).normalize(), at = (u: number) => o.clone().addScaledVector(d.clone().addScaledVector(e, u).normalize(), R * 1.03); if (i % 3) k.cord('straw', [at(-0.16), at(0), at(0.16)], R * 0.028, roll, { cols: 4 }); else k.bead('clod', at(0), [R * 0.13, R * 0.11, R * 0.13], roll, { rows: 5, cols: 7 }); }
    // what is worn on its back sits on the forebody: the rest of it opens
    const mid: V3 = [0, y0 - 0.004, lerp(0.05, plan(t).front, 0.36)], topAt = k.flesh.hit(mid, [0, 1, 0])!, side = k.flesh.hit(mid, [1, 0, 0], 2, true)!;
    k.anchor('girth', { bone: 'Chest', at: mid, r: side.x });
    k.anchor('saddle', { bone: 'Chest', at: topAt, up: [0, 1, 0.12], r: side.x });
    places(k, { neck: { at: [k.j('Head')[1], k.j('Head')[2] + 0.004], way: [0.05, 1] } });
  },
  manner: {},
  gaits: crawl(6),
  clips: alive({ ...FLYING, ...CLIPS }),
  wear: WEAR,
  bare: ['body'],
});

/** The drawing on its wing cases. */
function cases(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const { v: s, a: up } = caseSpot(p, plan(t).dome2), seed = t.seed, girth = 0.24 * (t.body.wide ?? 1), long = 0.46 * (t.body.long ?? 1);
  p.set(c.shell);
  if (t.options.shell === 'grooved' || t.options.shell === 'pitted') { const v = up * 7, q = Math.abs(v - Math.floor(v) - 0.5) - 0.5; if (t.options.shell === 'grooved') p.mix(c.dark, 0.6 * edge(q, -0.09, 0.05) * edge(up, 0.1, 0.02) * (1 - edge(up, 0.93, 0.02)) * edge(s, 0.03, 0.03) * (1 - edge(s, 0.93, 0.05))); else p.mix(c.dark, 0.7 * pits(p, 0.026, 0.24, seed)); }
  if (t.pattern === 'spots') for (const [v, r, w] of [[0.07, 1.0, 0.05], [0.3, 0.62, 0.052], [0.53, 0.34, 0.044], [0.68, 0.72, 0.05]]) p.mix(c.mark, 1 - edge(Math.hypot((s - v) * long, (up - r) * girth), w * (t.body.wide ?? 1) * 0.86, 0.011)); 
  if (t.pattern === 'spots') p.mix(c.light, 0.95 * (1 - edge(Math.hypot((s - 0.03) * long, (up - 0.8) * girth), 0.024, 0.008)));
  if (t.pattern === 'bands') for (const [v, w] of [[0.16, 0.075], [0.46, 0.085], [0.76, 0.07]]) p.mix(c.mark, (1 - edge(Math.abs(s - v + 0.05 * (noise(p.x, p.y, p.z, 0.05, seed) - 0.5)), w, 0.02)) * (1 - edge(up, 0.86, 0.04)) * edge(up, 0.05, 0.05));
  if (t.pattern === 'edged') p.mix(c.mark, Math.max(1 - edge(up, 0.12, 0.05), edge(up, 0.93, 0.03)));
  if (t.pattern === 'speckled') p.mix(c.mark, 0.85 * edge(cloud(p.x, p.y, p.z, 0.055, seed), 0.56, 0.04)).mix(c.dark, 0.6 * edge(cloud(p.x, p.y, p.z, 0.06, seed + 7), 0.63, 0.04));
  // the seam between them, and their rim
  p.mix(c.dark, 0.55 * edge(up, 0.965, 0.02)).mix(c.dark, 0.4 * (1 - edge(up, 0.03, 0.03)));
}
