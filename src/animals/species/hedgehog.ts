import { Matrix4, Vector3 } from 'three';
import type { Skin } from '../../core/bones';
import { sweep } from '../../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../../core/math';
import { carried, QUADRUPED } from '../clips/quadruped';
import { stride } from '../gait';
import { curve, Kit, v3 } from '../kit';
import { edge, noise, strokes } from '../paint';
import { APose, blinks, hold, keys, ramp, ring, wave } from '../pose';
import type { QuadJoints, V3 } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits } from '../types';
import { body, bones, build, Build, claws, clip, combed, crown, CURLED, DIG, Face, faceParts, frameAt, fringe, fur, hoop, jag, JUMP, lipLine, Make, pad, plate, PROWL_CHANNELS, remember, sliders, tidy, turned, UP } from '../prowlers';

/** A dome on four short legs. One unit is 28 cm. */
const JOINTS: QuadJoints = {
  body: [0.24, -0.03], loin: [0.246, -0.125], hips: [0.218, -0.205], chest: [0.223, 0.07],
  neck: [[0.21, 0.135], [0.2, 0.168]], head: [0.19, 0.2], jaw: [0.183, 0.236], tail: [[0.148, -0.325], [0.133, -0.355], [0.12, -0.38]],
  fore: { x: 0.1, foot: 0.098, blade: [0.264, 0.105], shoulder: [0.164, 0.15], elbow: [0.108, 0.085], wrist: [0.04, 0.11], ball: [0.018, 0.138] },
  hind: { x: 0.105, foot: 0.112, hip: [0.164, -0.2], knee: [0.108, -0.115], hock: [0.042, -0.235], ball: [0.018, -0.168] },
};
const SNOUT: Face = {
  skull: [0.064, 0.053, 0.06], at: [0.04, 0.03], cheek: { at: [0.038, 0.01, 0.03], r: [0.038, 0.035, 0.037] }, brow: 0.8, base: 0.072, long: 0.08,
  muzzle: [[-0.34, 0.02, 0.043, 0.033, 0.034], [0.22, 0.0125, 0.028, 0.0215, 0.0225], [0.62, 0.0125, 0.0165, 0.014, 0.0145], [1, 0.0185, 0.0105, 0.0105, 0.0105]],
  jaw: [[-0.65, -0.008, 0.033, 0.018], [0.2, -0.0135, 0.02, 0.0115], [0.64, -0.0105, 0.011, 0.008]], lips: [-0.06, -0.003, 0.003],
  eye: [0.0345, 0.0425, 0.0775], eyeR: 0.0148, dir: [0.62, 0.06, 1], lid: 4, slant: 8,
  ear: { at: [0.053, 0.062, 0], way: [0.7, 0.72, -0.06], len: 0.037, wide: 0.036, face: [0.5, 0, 1] }, nose: [0.0205, 0.013, 0.004],
};
/** A hedgehog's upturned snout, a porcupine's blunt one, an echidna's beak. */
const FACES: Record<string, Face> = {
  hedgehog: SNOUT,
  porcupine: {
    ...SNOUT, skull: [0.063, 0.054, 0.066], cheek: { at: [0.036, 0.008, 0.036], r: [0.037, 0.036, 0.042] }, base: 0.074, long: 0.056,
    muzzle: [[-0.45, 0.021, 0.047, 0.035, 0.036], [0.3, 0.0185, 0.0385, 0.032, 0.03], [0.72, 0.0165, 0.0335, 0.0285, 0.0265], [1, 0.0175, 0.0255, 0.021, 0.0195]],
    jaw: [[-0.85, -0.009, 0.036, 0.019], [0.2, -0.0155, 0.0265, 0.0135], [0.78, -0.0165, 0.0185, 0.0105]], lips: [0.05, -0.006, -0.0085],
    eye: [0.038, 0.047, 0.0825], eyeR: 0.012, dir: [0.8, 0.04, 1], lid: 12, slant: -2,
    ear: { at: [0.056, 0.05, 0.002], way: [0.8, 0.55, -0.2], len: 0.026, wide: 0.026, face: [0.6, 0, 1] }, nose: [0.0275, 0.0165, 0.001],
  },
  beak: {
    ...SNOUT, skull: [0.054, 0.046, 0.055], at: [0.036, 0.028], cheek: { at: [0.03, 0.012, 0.026], r: [0.032, 0.032, 0.035] }, brow: 0.5, base: 0.062, long: 0.132,
    muzzle: [[-0.2, 0.022, 0.036, 0.03, 0.031], [0.14, 0.015, 0.019, 0.0175, 0.018], [0.55, 0.0085, 0.0125, 0.0115, 0.0115], [1, 0.003, 0.0105, 0.0098, 0.0098]],
    jaw: [[0.3, 0.002, 0.012, 0.009], [0.55, -0.0005, 0.0105, 0.0075], [0.9, -0.005, 0.0085, 0.0062]], lips: [0.5, 0.0035, -0.0015],
    eye: [0.0325, 0.0385, 0.068], eyeR: 0.0098, dir: [0.85, 0.06, 1], lid: 8, slant: 0,
    ear: { at: [0.045, 0.04, -0.01], way: [0.85, 0.5, -0.2], len: 0.014, wide: 0.012, face: [0.6, 0, 1] }, nose: [0.007, 0.0098, 0],
  },
};
const MAKE: Make = { joints: () => JOINTS, face: (t) => FACES[t.options.face] ?? SNOUT, big: 1.46 };
const made = (t: Traits) => build(t, MAKE);
/** The bones that raise the spines: one in every part of the trunk, about its core. */
const QUILLS = ['Chest', 'Body', 'Loin', 'Hips'];
/** The ball it rolls up into is there all the time, so much smaller than life, in its middle. */
export const BALL = 40;
/** Half as thick as the ball is without its spines, and with them; the spines' own length. */
const long = (t: Traits) => 0.082 * (t.body.spines ?? 1), core = (t: Traits) => 0.194 * (0.55 + 0.45 * (t.body.bulk ?? 1)), round = (t: Traits) => core(t) + (t.options.spines === 'quills' ? 0.13 * (t.body.spines ?? 1) : long(t) * 0.86);

/** A spine from its root: `bands` are where along it one colour ends and the next begins, with what the paint calls each. */
function spine(k: Kit, root: Vector3, dir: Vector3, len: number, r: number, bands: [number, string][], skin: (f: number) => Skin, at: Vector3 | V3 = root, o: { cols?: number; bend?: Vector3; fat?: number } = {}): void {
  const cols = o.cols ?? 5, fat = o.fat ?? 0.3, up = Math.abs(dir.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0), wide = (f: number) => r * (f < fat ? lerp(0.72, 1, f / fat) : Math.max(0.05, 1 - Math.pow((f - fat) / (1 - fat), 1.35)));
  let from = 0;
  bands.forEach(([to, on], i) => {
    const n = i === 0 && bands.length < 3 ? 2 : 1, fs = Array.from({ length: n + 1 }, (_, j) => lerp(from, to, j / n)), last = i === bands.length - 1;
    if (last) fs.splice(1, 0, lerp(from, 1, 0.55));
    k.coat(on, (sink) => sweep(sink, fs.map((f) => root.clone().addScaledVector(dir, len * f).addScaledVector(o.bend ?? up, o.bend ? len * f * f : 0)), (v) => wide(lerp(from, to, v)), (_p, v) => skin(lerp(from, to, v)), { cols, caps: last, up }), at);
    from = to;
  });
}
/** The spines: rows from the brow over the back to the tail, one between two of the row before, none in the face or under the skirt; and the ball. */
function spines(k: Kit, m: Build): void {
  const t = k.traits, kind = k.opt('spines'), { q, hs } = m, many = 1 / Math.sqrt(clamp(k.detail, 0.35, 1.2)), g = (kind === 'short' ? 0.0335 : kind === 'stout' ? 0.052 : 0.046) * many, R = (kind === 'stout' ? 0.0128 : kind === 'quills' ? 0.0088 : 0.0096) * (0.8 + 0.2 / many) * many, len = long(t);
  const [, by] = k.j('Body'), w = k.b('bulk'), O = new Vector3(0, by - 0.01, lerp(q.hips[1], q.head[1], 0.44)), rx = 0.23 * w, ry = 0.22, rz = (q.head[1] - q.hips[1]) * 0.5 + 0.12, tail = q.tail[0], bands: [number, string][] = kind === 'stout' ? [[0.5, 'spine'], [1, 'tip']] : [[0.46, 'spine'], [1, 'tip']];
  // where they begin: behind the ears over the brow, and down the flanks to the skirt
  const low = (z: number) => lerp(by - 0.105, by - 0.06, smoothstep(q.chest[1], q.chest[1] + 0.09, z)), face = q.head[1] + (kind === 'quills' ? -0.03 : 0.022) * hs, crown = q.head[0] + 0.052 * hs;
  const rows = Math.round((Math.PI * 0.98 * (rz + ry) * 0.5 * 1.08) / g), skins = QUILLS.map((b) => [k.skel.index[b], k.skel.index['Quill' + b]]);
  const raised = (s: Skin, f: number): Skin => { const out = s.slice(); for (const [a, b] of skins) { out[b] += s[a] * f; out[a] = s[a] * (1 - f); } return out; };
  for (let i = 1; i <= rows; i++) {
    const a = (i / rows) * Math.PI * 0.985, across = Math.max(3, Math.round((TAU * Math.sin(a) * (rx + ry) * 0.5) / (g * 1.04)));
    for (let j = 0; j < across; j++) {
      const h = hash(i * 13.1 + j * 7.7), b = ((j + (i % 2) * 0.5 + 0.22 * (h - 0.5)) / across) * TAU - Math.PI, a1 = a + (0.25 * (hash(i * 3.3 + j) - 0.5) * g) / rz;
      if (Math.cos(b) < -0.75) continue;
      const at = k.flesh.onto(new Vector3(rx * Math.sin(a1) * Math.sin(b), ry * Math.sin(a1) * Math.cos(b), rz * Math.cos(a1)).add(O)), p = at.p, n = at.n;
      if (p.y < low(p.z) + 0.012 * Math.sin(i * 2.1) || p.z > face || (p.z > q.head[1] - 0.055 * hs && p.y < crown) || (p.z < tail[1] + 0.03 && p.y < tail[0] + 0.05)) continue;
      // they lie back and down over the flanks, each a little its own way
      const back = smoothstep(q.chest[1], q.hips[1] + 0.03, p.z), d = new Vector3((h - 0.5) * 0.35, -0.5 * Math.abs(n.x) + 0.2 * (hash(i + j * 3.7) - 0.5), -1);
      d.addScaledVector(n, -d.dot(n)).normalize();
      const root = p.clone().addScaledVector(n, -0.006), s = k.skinAt(p), one = (f: number) => raised(s, f * f * 0.35 + f * 0.65);
      if (kind === 'quills') {
        // short and dark over the shoulders, long and banded over the rump, and a crest of thin ones on the nape
        const L = lerp(0.1, 0.3, back) * (0.85 + 0.3 * h) * k.b('spines') * lerp(1, 0.55, smoothstep(0.35, 0.95, Math.abs(n.x)) * (1 - 0.4 * back)), crest = p.z > q.chest[1] + 0.01 && Math.abs(p.x) < 0.06;
        if (crest) { spine(k, root, d.multiplyScalar(0.6).addScaledVector(n, 0.62).normalize(), 0.19 * (0.8 + 0.4 * h) * k.b('spines'), 0.0052, [[0.6, 'spine'], [1, 'tip']], one, p, { bend: new Vector3(0, -0.1, -0.35), cols: 4 }); continue; }
        d.multiplyScalar(lerp(0.86, 0.8, back)).addScaledVector(n, lerp(0.34, 0.44, back)).normalize();
        spine(k, root, d, L, R * lerp(0.75, 1.1, back), back > 0.25 ? [[0.2, 'tip'], [0.36, 'spine'], [0.52, 'tip'], [0.68, 'spine'], [1, 'tip']] : [[0.6, 'spine'], [1, 'tip']], one, p, { cols: back > 0.25 ? 5 : 4, fat: 0.55 });
      } else {
        const rise = kind === 'stout' ? 0.62 : 0.56;
        d.multiplyScalar(1 - rise).addScaledVector(n, rise).normalize();
        spine(k, root, d, len * (0.86 + 0.28 * h) * (kind === 'stout' ? 1.15 : 1) * lerp(0.74, 1, smoothstep(q.head[1], q.chest[1], p.z)), R, bands, one, p);
      }
    }
  }
  // the ball: its spines go every way, one like the next
  const c = v3(k.j('Ball')), r0 = core(t), n = Math.round((4 * Math.PI * r0 * r0) / (g * g * (kind === 'quills' ? 0.8 : 1.02))), skin = k.on('Ball'), over = round(t) - r0 + 0.012;
  k.bead('pelt', c, r0 / BALL, skin, { rows: 14, cols: 20 });
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, a = i * 2.399963, s = Math.sqrt(1 - y * y), u = new Vector3(s * Math.cos(a), y, s * Math.sin(a)), h = hash(i * 1.9), d = new Vector3(hash(i * 3.1) - 0.5, hash(i * 5.3) - 0.5, hash(i * 7.9) - 0.5).multiplyScalar(0.55).add(u).normalize(), L = over * (0.94 + 0.1 * h);
    spine(k, u.clone().multiplyScalar((r0 - 0.012) / BALL).add(c), d, L / BALL, (R * 1.12) / BALL, kind === 'quills' ? [[0.3, 'tip'], [0.45, 'spine'], [0.6, 'tip'], [0.74, 'spine'], [1, 'tip']] : bands, () => skin, k.flesh.onto(c.clone().addScaledVector(u, 0.2)).p, { cols: 5 });
  }
}

// ---- its own ways ------------------------------------------------------------------------------------------------------------------------------------
/** The spines raised, `k` of the way; `left` more on one side (it turns its back to who asks for it). */
function bristle(p: APose, k: number): void {
  const long = p.skel.has('QuillBody');
  if (!long) return;
  for (const [b, x] of [['QuillChest', -9], ['QuillBody', -11], ['QuillLoin', -13], ['QuillHips', -16]] as const) p.turn(b, x * k), p.scales.set(b, [1 + 0.09 * k, 1 + 0.09 * k, 1 + 0.05 * k]);
}
/** How far the middle of the ball is over the ground, in leg lengths from where the back is as it stands; by skeleton. */
const balls = new WeakMap<object, number>();
/** Rolled up into a ball, `k` of the way: it ducks, the nose goes to the belly and the legs in, and the spines close over them. */
function roll(p: APose, a: ClipContext, k: number): void {
  const duck = smoothstep(0, 0.45, k), shut = smoothstep(0.3, 0.8, k), full = smoothstep(0.42, 0.86, k), hop = hold(k, 0.1, 0.34, 0.42, 0.72), R = balls.get(p.skel) ?? 0.25, body = p.skel.j('Body')[1];
  // (a little hop: a snout as long as this has to pass under a chin as low as that)
  p.up += 17 * hop;
  p.y += 0.42 * hop;
  p.leg('*', { up: 0.12 * hop });
  p.spine({ arch: 34 * duck + 34 * shut });
  p.hips(38 * shut);
  p.neck({ up: -34 * duck - 40 * shut }).head({ up: -26 * duck - 50 * shut });
  p.jaw(-4 * shut);
  p.leg('*', { free: shut, splay: 0 });
  p.leg('F', { joints: [-30, 80, -60, -40] }).leg('H', { joints: [60, -90, 60, 40] });
  p.tail({ up: -40 * duck, curl: -60 * duck });
  p.y += lerp(-0.1 * duck, (R - body) / a.L, shut);
  const s = 1 - 0.42 * shut, c = 1 - 0.5 * shut, d = 1 - 0.43 * shut;
  // (what the ball closes over is drawn in under its spines)
  p.scales.set('Chest', [c, c, c]).set('Loin', [d, d, d]).set('Neck1', [s, s, s]);
  for (const side of ['Left', 'Right']) p.scales.set(side + 'UpperArm', [s, s, s]).set(side + 'Thigh', [s, s, s]);
  const b = Math.max(0.001, full) * BALL;
  p.scales.set('Ball', [b, b, b]);
  bristle(p, duck);
}
/** One of the plan's clips with its spines up, as much as `k` says. */
const raised = (name: string, k: (t: number, u: number) => number): AnimalClip => ({ ...QUADRUPED[name], fn: (p, t, u, a) => (QUADRUPED[name].fn(p, t, u, a), bristle(p, k(t, u))) });
const CLIPS: Record<string, AnimalClip | null> = {
  RollUp: clip('Roll up', 'tricks', 1.1, false, (p, t, _u, a) => (carried(p, a), roll(p, a, ramp(t, 0.05, 0.85)), p.blink(ramp(t, 0.1, 0.25)), (p.roll += 4 * ring(t - 0.8, 3, 0.3) * ramp(t, 0.8, 0.85) * (1 - ramp(t, 1, 1.1))), tidy(p, a)), { into: 'Rolled', marks: { shut: 0.75 } }),
  Rolled: clip('Rolled up', 'tricks', 4, true, (p, t, u, a) => {
    carried(p, a);
    roll(p, a, 1);
    // it breathes, and once in a while it shakes itself tight
    const b = BALL * (1 + 0.018 * wave(u * 2) + 0.03 * hold(t, 2.5, 2.6, 2.7, 3));
    p.scales.set('Ball', [b, b, b]);
    p.roll += 2.2 * wave(u) + 2 * hold(t, 2.5, 2.6, 2.7, 3) * wave(t * 7);
    p.blink(1);
  }),
  Unroll: clip('Unroll', 'tricks', 1.7, false, (p, t, _u, a) => {
    // a crack at first, and a nose in it; then the rest
    const k = 1 - keys(t, [[0, 0], [0.35, 0.36], [0.8, 0.4], [1.5, 1], [1.7, 1]]);
    carried(p, a);
    roll(p, a, k);
    p.head({ left: 9 * hold(t, 0.4, 0.6, 0.9, 1.2) * wave(t * 1.6), up: 5 * hold(t, 0.5, 0.7, 1, 1.3) * wave(t * 4) });
    p.blink(1 - ramp(t, 0.7, 0.9));
    tidy(p, a);
  }, { into: 'Idle' }),
  // (once round is as far as the ball is round: 11.6 leg lengths)
  RollAlong: clip('Roll along', 'tricks', 0.95, true, (p, _t, u, a) => {
    carried(p, a);
    roll(p, a, 1);
    p.up -= 360 * u;
    p.blink(1);
    tidy(p, a);
  }, { speed: 12.2, tempo: false }),
  Bristle: clip('Bristle', 'tricks', 1.8, false, (p, t, _u, a) => {
    carried(p, a);
    // it hisses and jerks at whoever it is, brow first
    const k = keys(t, [[0, 0], [0.16, 1.15], [0.3, 1], [1.3, 1], [1.7, 0]]), j = hold(t, 0.5, 0.56, 0.6, 0.72) + hold(t, 0.95, 1.01, 1.05, 1.17);
    bristle(p, k + 0.35 * j);
    p.y -= 0.1 * k - 0.24 * j;
    p.up -= 2 * k - 4 * j;
    p.leg('*', { up: 0.1 * j });
    p.spine({ arch: 18 * k });
    p.neck({ up: -13 * k }).head({ up: -8 * k });
    p.jaw(5 * j);
    p.ears({ back: 26 * k });
    p.blink(0.6 * k);
  }, { marks: { jab: 0.56 } }),
  Snuffle: clip('Snuffle along', 'tricks', 'stalk', true, (p, _t, u, a) => {
    carried(p, a);
    stride(p, a.gaits.stalk, u);
    p.muzzle = { k: 1, y: 0.1 + 0.05 * wave(u * 2), pitch: -26 };
    p.neck({ left: 15 * wave(u) }).head({ left: 9 * wave(u + 0.07), up: 3 * wave(u * 9), tilt: 5 * wave(u + 0.2) });
    p.ears({ back: 5 * wave(u * 2) });
    p.breathe(u * 4, 0.5);
    p.blink(0.8 * hold(u, 0.34, 0.42, 0.46, 0.58));
  }),
  OnItsBack: clip('On its back', 'tricks', 4, true, (p, t, u, a) => {
    carried(p, a);
    // it rocks on its spines and has not quite worked out how to get up
    p.roll += 180 + 13 * wave(u) + 4 * wave(u * 3);
    p.lie = 1;
    p.sink = -0.24;
    bristle(p, -0.7);
    p.spine({ arch: 16 });
    p.neck({ up: -24 + 6 * wave(u * 2), left: 12 * wave(u + 0.2) }).head({ up: -10, left: 10 * wave(u + 0.1) });
    for (const [id, at] of [['FL', 0], ['HR', 0.3], ['FR', 0.5], ['HL', 0.8]] as const) {
      const w = wave(t * 1.5 + at), v = wave(t * 1.5 + at + 0.2);
      p.leg(id, { free: 1, joints: id[0] === 'F' ? [10 + 24 * w, 14 + 14 * v, -16, -24] : [8 + 22 * w, -12 - 14 * v, 14, 10], splay: 12 });
    }
    p.tail({ wave: 10, at: t });
    p.blink(blinks(t, 0.8, 1.05, 2.9));
  }),
  ...CURLED,
  Jump: JUMP,
  Dig: DIG,
  Rattle: clip('Rattle', 'tricks', 2, true, (p, t, u, a) => {
    carried(p, a);
    // tail to the enemy: quills up and shaking, and a hind foot that stamps
    const s = wave(t * 9), st = Math.max(0, wave(u * 3)) ** 2, L = Math.floor(u * 3) % 2 ? 'HL' : 'HR';
    bristle(p, 1.25);
    for (const b of ['QuillLoin', 'QuillHips', 'QuillBody']) p.turn(b, 1.6 * wave(t * 9 + 0.2), 2.6 * s);
    p.up -= 7;
    p.y -= 0.05;
    p.hips(-8, 5 * wave(u), 1.2 * s);
    p.leg(L, { up: 0.16 * st });
    p.tail({ up: 30, left: 12 * s });
    p.neck({ up: -8, left: 24 * wave(u) }).head({ left: 16 * wave(u), up: -4 });
    p.ears({ back: 22 });
    p.blink(blinks(t, 0.9));
  }),
  Call: clip('Huff and squeak', 'voice', 1.7, false, (p, t, _u, a) => {
    carried(p, a);
    // four puffs and a squeak
    const puff = [0.15, 0.4, 0.65, 0.9].reduce((s, at) => s + hold(t, at, at + 0.05, at + 0.07, at + 0.2), 0), k = hold(t, 1.05, 1.18, 1.35, 1.6);
    bristle(p, 0.5 * puff);
    p.up += 3 * k;
    p.y += 0.05 * puff;
    p.spine({ arch: 10 * puff - 6 * k });
    p.neck({ up: -4 * puff + 16 * k }).head({ up: -6 * puff + 14 * k });
    p.jaw(4 * puff + 20 * k);
    p.ears({ back: 12 * k });
    p.blink(0.6 * k + 0.2 * puff);
  }, { marks: { call: 1.1 } }),
  // (it falls on its side over an arm as thick as itself)
  Die: { ...QUADRUPED.Die, fn: (p, t, u, a) => (QUADRUPED.Die.fn(p, t, u, a), (p.y += 0.08 * hold(t, 0, 0.35, 0.5, 0.9))) },
  Alert: raised('Alert', () => 0.35),
  Scared: raised('Scared', (t) => 1 + 0.06 * wave(t * 6)),
  Threaten: raised('Threaten', (t) => 1.1 + 0.08 * wave(t * 5)),
  Hurt: raised('Hurt', (t) => hold(t, 0, 0.08, 0.4, 0.75)),
  Attack: clip('Jab with its spines', 'fight', 0.95, false, (p, t, _u, a) => {
    carried(p, a);
    // down, and up and ahead with the brow lowered
    const w = hold(t, 0, 0.24, 0.27, 0.42), v = Math.max(0, Math.min(1, (t - 0.3) / 0.3)), h = 4 * v * (1 - v), s = hold(t, 0.28, 0.44, 0.52, 0.92);
    bristle(p, hold(t, 0.05, 0.25, 0.6, 0.95) * 1.2);
    p.y += -0.2 * w + 0.3 * h - 0.08 * hold(t, 0.56, 0.64, 0.68, 0.9);
    p.z += -0.1 * w + 0.32 * s;
    p.leg('*', { up: 0.24 * h, ahead: 0.32 * s });
    p.spine({ arch: 22 * Math.max(w, s) });
    p.neck({ up: -30 * Math.max(w, s) }).head({ up: -20 * s });
    p.ears({ back: 30 * s });
    p.blink(0.7 * s);
    tidy(p, a);
  }, { marks: { bite: 0.45 } }),
};

// ---- what it wears, or has stuck on it ---------------------------------------------------------------------------------------------------------------
/** A place among the tips of the spines: so many degrees to the left of the middle of the back, so far ahead. */
function ontop(k: Kit, deg: number, z: number, high = 1): { p: Vector3; n: Vector3 } {
  const [, y, z0] = k.j('Body'), a = (deg * Math.PI) / 180, o = k.flesh.onto(new Vector3(0.24 * Math.sin(a) * k.b('bulk'), y + 0.24 * Math.cos(a), z0 + z), true), up = high * (k.opt('spines') === 'quills' ? 0.055 : long(k.traits) * 0.62);
  return { p: o.p.clone().addScaledVector(o.n, up), n: o.n };
}
/** A lobed leaf with its veins and its stalk, lying at a place and turned so far round; curled a little, as they are when they are dry. */
function leaf(k: Kit, ch: string, at: { p: Vector3; n: Vector3 }, len: number, turn: number, skin: Skin, vein: string): void {
  const m = frameAt(at.p, at.n).multiply(new Matrix4().makeRotationY(turn)).multiply(new Matrix4().makeRotationX(-0.12)), R = len * 0.5, wave = (x: number, z: number) => R * 0.32 * ((x * x) / (R * R)) + R * 0.14 * Math.sin((z / R) * 2.4);
  // (the point is ahead: five lobes on either side of it, the stalk behind)
  const out = (a: number) => { const b = Math.abs(((a - Math.PI / 2 + Math.PI * 3) % TAU) - Math.PI), f = b / Math.PI; return R * lerp(1.12, 0.82, f) * lerp(0.62, 1, Math.pow(Math.abs(Math.cos(f * Math.PI * 3.5)), 0.7)) * (0.74 + 0.26 * Math.abs(Math.cos(b))) * (f > 0.93 ? 0.7 : 1); };
  plate(k, ch, m, out, R * 0.035, skin, { cols: 44, wave: (p) => wave(p.x, p.z) });
  const P = (x: number, z: number) => new Vector3(x * R, wave(x * R, z * R) + R * 0.05, z * R).applyMatrix4(m);
  k.cord(vein, [P(0, -1.25), P(0, -0.7), P(0, 0), P(0, 0.92)], [R * 0.05, R * 0.02], skin, { cols: 4 });
  for (const g of [1, -1]) for (const [z, x, e] of [[-0.35, 0.5, -0.12], [0.05, 0.52, 0.42], [0.42, 0.28, 0.76]]) k.cord(vein, [P(0, z), P(g * x * 0.55, lerp(z, e, 0.45)), P(g * x, e)], [R * 0.03, R * 0.014], skin, { cols: 4 });
}

registerSpecies({
  id: 'hedgehog',
  label: 'Hedgehog',
  about: 'A nose under a dome of spines, that turns into a ball when it has had enough. With the porcupine and the echidna, who had the same idea.',
  group: 'forest',
  plan: 'quadruped',
  scale: 0.3,
  // (its tail is under the spines, and all the fur it has is the skirt)
  sliders: Object.fromEntries(Object.entries(sliders({ brush: { label: 'Skirt', min: 0.4, max: 1.8 }, spines: { label: 'Spines', min: 0.6, max: 1.5 } })).filter(([s]) => s !== 'tail' && s !== 'fur')),
  options: { face: { label: 'Face', values: ['hedgehog', 'porcupine', 'beak'] }, spines: { label: 'Spines', values: ['short', 'quills', 'stout'] } },
  patterns: ['masked', 'pale', 'dark'],
  colors: { coat: '#a47c55', dark: '#4b3527', light: '#e9d5b2', tan: '#c39c6e', spine: '#4a3628', tip: '#ead9b6', eyes: '#2a1810', nose: '#1d1614', earIn: '#d69f86', mouth: '#7a3338', paws: '#8a6148', claws: '#3d2c22', whisker: '#d9cbb4' },
  breeds: {
    hedgehog: { label: 'Hedgehog', about: 'Snuffles through the leaves at night, and thinks nobody can hear it.' },
    white: { label: 'White hedgehog', about: 'Cream spines, a pink nose and a snowy face: the one kept at home.', size: 0.86, body: { bulk: 0.98, ears: 1.12, eyes: 1.08, spines: 0.92, muzzle: 0.86, cheeks: 1.08 }, pattern: 'pale', colors: { coat: '#f1e6d4', dark: '#cdb49c', light: '#fffaf0', tan: '#e6d3ba', spine: '#a08a78', tip: '#fbf5e8', nose: '#c98380', earIn: '#eab5a5', paws: '#dcaa98', claws: '#c9a794', eyes: '#451d1c' } },
    desert: { label: 'Desert hedgehog', about: 'Long ears against the heat, long legs against the sand.', size: 0.9, body: { legs: 1.45, bulk: 0.86, ears: 2, muzzle: 1.12, head: 1.05, spines: 0.9, cheeks: 0.88, eyes: 1.08, brush: 0.8 }, colors: { coat: '#d9bc90', dark: '#4a392d', light: '#f7ecd6', tan: '#e2c79c', spine: '#6b5240', tip: '#f0dfbb', earIn: '#e8b99c', paws: '#8f6d53' } },
    hoglet: { label: 'Hoglet', about: 'Its spines are still soft, and it has not found out yet what they are for.', size: 0.5, body: { legs: 0.9, trunk: 0.86, bulk: 0.95, head: 1.28, muzzle: 0.7, ears: 0.95, eyes: 1.25, spines: 0.68, paws: 1.12, claws: 0.6, cheeks: 1.08, brush: 0.8 }, colors: { coat: '#c09a72', dark: '#6a4d39', spine: '#6d5442', tip: '#f3e7cc' } },
    porcupine: { label: 'Porcupine', about: 'Banded quills as long as an arm that rise, rattle, and make their point.', size: 2.3, body: { legs: 1.15, bulk: 1.02, trunk: 1.1, head: 0.96, ears: 0.9, claws: 1.2, cheeks: 1.05, eyes: 0.95 }, options: { face: 'porcupine', spines: 'quills' }, pattern: 'dark', colors: { coat: '#4a3b32', dark: '#251d19', light: '#d9cbb2', tan: '#6e5746', spine: '#2a201b', tip: '#f0e6d0', earIn: '#6b4d41', nose: '#3a2a25', paws: '#2c221d', claws: '#b09a80' } },
    echidna: { label: 'Echidna', about: 'It lays eggs, it has a beak, it is spiny all over, and it does not care what you call that.', size: 1.35, body: { legs: 0.92, bulk: 1.06, claws: 2.1, paws: 1.25, spines: 1.0, brush: 1.35, cheeks: 0.9, head: 0.95 }, options: { face: 'beak', spines: 'stout' }, pattern: 'dark', colors: { coat: '#6b4a34', dark: '#2e211a', light: '#c7a47a', tan: '#8a6446', spine: '#5a3d29', tip: '#f0d69c', nose: '#1f1917', earIn: '#4a342a', paws: '#33261f', claws: '#cdb793' } },
  },
  jawOpen: 9,
  lidShut: 100,
  channels: { ...PROWL_CHANNELS, pelt: { kind: 'leather', color: 'spine' } },
  manner: { neck: 0, head: 0, tail: 0, tailRun: 0, wag: 2, wagRate: 0.3, graze: 40, low: true, tempo: 1.1 },
  // it trundles: many small steps, and no great leaps
  gaits: { walk: { time: 1.5, stride: 1.35, roll: 3.4 }, stalk: { stride: 1, carry: -0.12 }, trot: { time: 1.5, stride: 1.75, flex: [40, 14], curl: 34 }, canter: { time: 1.5, stride: 2.2, flex: [40, 18], curl: 34, arch: { much: 6, at: 0 } }, gallop: { time: 1.35, stride: 2.7, flex: [36, 20], curl: 34, tip: 30, arch: { much: 10, at: 0.93 }, bob: { much: 0.09, times: 1, at: 0.88 } } },

  skeleton(t) {
    const m = made(t), s = bones(m);
    for (const b of QUILLS) { const [, y, z] = s.j(b); s.bone('Quill' + b, b, [0, y - 0.02, z]); }
    return s.bone('Ball', 'Body', s.j('Body'));
  },
  flesh(k) {
    const m = made(k.traits), beak = k.opt('face') === 'beak';
    body(k, m, {
      bands: [['Hips', -0.108, 0.0, 0.075, 0.08], ['Hips', -0.05, 0.1, 0.105, 0.152], ['Loin', 0, 0.138, 0.148, 0.192], ['Body', 0.01, 0.144, 0.15, 0.2], ['Chest', 0, 0.128, 0.138, 0.178], ['Chest', 0.075, 0.075, 0.1, 0.12]],
      neck: [[0.1, 0.075, 0.08], [0.082, 0.062, 0.068], [0.06, 0.05, 0.05]], fat: 0.006, leg: 0.96, muscle: 0.92, paw: k.b('paws') * (beak ? 1.05 : 0.92),
      tail: (f) => lerp(0.02, 0.008, f), cell: 0.0115,
    });
  },

  paint(p, c, t) {
    const m = made(t), pat = t.pattern, [, hy, hz] = m.h(0, 0, 0), hs = m.hs, X = Math.abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs, { q, F } = m;
    const leg = p.part === 'foreleg' || p.part === 'hindleg', paw = p.part === 'paw', muz = p.part === 'muzzle' || p.part === 'jaw', face = p.part === 'head' || p.part === 'cheek' || muz, trunk = p.part === 'trunk' || p.part === 'neck';
    if (p.on === 'spine') { p.set(c.spine); return; }
    if (p.on === 'tip') { p.set(c.tip); return; }
    const n = noise(p.x, p.y, p.z, 0.045, t.seed) - 0.5, j = face ? 0 : jag(p, 0.05, t.seed), ring = fringe(p, 9, t.seed), pen = strokes(p, 0.03, 0.0085, 0.7, 3), E = F.eye, far = (Z - F.base) / m.long;
    // the skin under the spines is dark, and so are the gaps between them
    const under = trunk ? 1 - edge(p.y, q.body[0] - 0.088 + 0.02 * j, 0.012) : 1;
    p.set(c.coat).mix(c.light, 0.35 * pen).mix(c.dark, 0.35 * edge(n, 0.1, 0.05));
    if (trunk) p.mix(c.light, 0.35 * p.under(-50 + 20 * j, 10)).mix(c.spine, 0.92 * (1 - under));
    if (leg || paw) p.mix(c.paws, leg ? 0.8 * edge(1 - p.y / q.fore.elbow[0] + 0.12 * ring, 0.3, 0.1) : 1);
    if (face) {
      const at = (x: number, y: number, z: number): V3 => [x * hs, hy + y * hs, hz + z * hs], line = (...l: V3[]) => p.from(l.map((a) => at(...a)), true) / hs;
      p.set(c.coat).mix(c.light, 0.3 * pen);
      if (pat === 'masked') {
        // a pale brow over a dark mask that runs from the eyes to the nose, pale cheeks
        const mask = Math.max(1 - edge(line([E[0] + 0.004, E[1] - 0.004, E[2] - 0.004], [E[0] - 0.012, E[1] - 0.012, E[2] + 0.012], [0.008, 0.024, m.z(0.9)]) + 0.002 * ring, lerp(0.019, 0.011, clamp(far, 0, 1)), 0.005), muz ? 0.8 * edge(far, 0.28, 0.12) * edge(Y, 0.006, 0.006) : 0);
        p.mix(c.light, 0.85 * edge(Y, E[1] + 0.012 + 0.0025 * ring, 0.005)).mix(c.light, 0.7 * (1 - edge(Y + 0.1 * X, 0.012 + 0.0025 * ring, 0.005))).mix(c.dark, 0.85 * mask);
      } else if (pat === 'pale') p.mix(c.light, 0.6).mix(c.tan, 0.5 * (1 - edge(line([E[0], E[1], E[2]], [0.012, 0.02, m.z(0.8)]), 0.014, 0.008)));
      else p.mix(c.dark, 0.55 * edge(Y, 0.03, 0.02)).mix(c.dark, muz ? edge(far, m.F === FACES.beak ? -0.05 : 0.5, 0.15) * (m.F === FACES.beak ? 0.95 : 0.6) : 0).mix(c.light, m.F === FACES.porcupine ? 0.7 * (1 - edge(Math.abs(far - 0.25) + 0.06 * ring, 0.14, 0.04)) * edge(Y, -0.004, 0.01) : 0);
    }
    if (p.on === 'ear') p.set(c.coat).mix(c.dark, 0.3);
    if (p.on === 'earIn') p.set(c.earIn);
    if (paw && p.ny < -0.5) p.set(c.paws).tone(0.85);
    if (face && !p.on && p.cut === null) p.mix(c.nose, 0.85 * (1 - edge(lipLine(p, m), 0.0022, 0.0016)));
    combed(p, m);
  },
  parts(k) {
    const m = made(k.traits), kind = k.opt('face'), sk = k.b('brush'), u = 0.96 * k.b('paws') * (kind === 'beak' ? 1.05 : 0.92);
    faceParts(k, m, { pupil: 0.72, whiskers: kind === 'beak' ? 0 : kind === 'porcupine' ? 1 : 0.6, fang: kind === 'hedgehog' ? 0.55 : 0, glint: 0.36 });
    claws(k, u, 0.016 * k.b('claws'), { fore: kind === 'beak' ? 1.3 : 1, thick: kind === 'beak' ? 0.0062 : 0.0036 });
    const g = 0.9 + 0.1 * sk, c = { wide: 0.0165 * g, thick: 0.32, belly: 0.4, points: 4, vary: 0.5 }, by = k.j('Body')[1], front = m.q.chest[1] + 0.03;
    // the skirt, from under the last row of spines down over the tops of the legs
    if (sk > 0) k.shag((q) => (q.part === 'trunk' || q.part === 'neck') && (q.y < by - 0.04 || (q.z > front && q.n.z > 0.25)) && q.n.y > -0.75 ? 1 : (q.part === 'foreleg' || q.part === 'hindleg') && q.y > 0.13 ? 0.9 : 0, { ...c, len: 0.062 * (0.1 + 0.9 * sk), gap: 0.029, rise: 0.16, way: (_p, n) => [n.x * 0.15, -1, -0.5] });
    fur(k, m, { fur: 0.6 * Math.min(1, sk), cheeks: kind === 'beak' ? 0 : 0.8, back: 0 });
    spines(k, m);
    remember(k);
    balls.set(k.skel, round(k.traits));
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.01 && y > k.j('Head')[1] - 0.09 ? 2 : 1),
  clips: CLIPS,
  // (cloth over spines is a sieve)
  bare: ['body', 'tail'],
  wear: [
    {
      id: 'hedgehog-apple', label: 'Apple', about: 'Stuck on the spines, for later. How it got there is nobody\'s business.', slot: 'back',
      channels: { skin: { kind: 'plastic', color: '#c8352b' }, stem: { kind: 'straw', color: '#5b3d25' }, leaf: { kind: 'felt', color: '#5f8f3a' } }, for: ['hedgehog'],
      build(k) {
        const s = k.on('Body'), r = 0.068, { p, n } = ontop(k, 9, 0.0), up = n.clone().add(new Vector3(0.25, 0.3, -0.5)).normalize(), m = frameAt(p.clone().addScaledVector(n, r * 0.62), up), prof: [number, number][] = [[0.001, -0.74], [0.16, -0.86], [0.42, -0.86], [0.74, -0.58], [0.96, -0.1], [1.0, 0.22], [0.86, 0.6], [0.56, 0.8], [0.28, 0.76], [0.1, 0.6], [0.001, 0.52]];
        turned(k, 'skin', m, prof.map(([a, b]) => [a * r, b * r] as [number, number]), s, 24, (q, a) => { const f = 1 + 0.03 * Math.cos(a * 5) * clamp(-q.y / r + 0.3, 0, 1); q.x *= f; q.z *= f; });
        k.cord('stem', [[0, 0.5, 0], [0.03, 0.8, 0.02], [0.14, 1.12, 0.06]].map(([x, y, z]) => new Vector3(x * r, y * r, z * r).applyMatrix4(m)), [r * 0.05, r * 0.085], s, { cols: 6 });
        k.lock(new Vector3(0.04 * r, 0.82 * r, 0).applyMatrix4(m), new Vector3(-0.8, 0.42, 0.45).transformDirection(m), { len: r * 1.15, wide: r * 0.3, thick: 0.22, belly: 0.45, droop: 0.3, points: 5, skin: s, sink: 'leaf', flat: new Vector3(0.3, 1, 0.2).transformDirection(m) });
        // the leaf it lay on came along
        leaf(k, 'leaf', ontop(k, 42, -0.02, 1.25), 0.13, 0.6, s, 'stem');
      },
    },
    {
      id: 'hedgehog-leaves', label: 'Autumn leaves', about: 'It went through the heap, and the heap came with it.', slot: 'back',
      channels: { red: { kind: 'felt', color: '#b8432a' }, orange: { kind: 'felt', color: '#d9822b' }, gold: { kind: 'felt', color: '#dcb045' }, vein: { kind: 'straw', color: '#6b4226' } }, for: ['hedgehog'],
      build(k) {
        const s = k.on('Body');
        for (const [x, z, len, turn, ch] of [[8, 0.085, 0.13, 0.5, 'orange'], [-34, 0.02, 0.13, -0.9, 'red'], [38, 0.0, 0.145, 2.2, 'gold'], [-6, -0.09, 0.125, 3.6, 'red'], [-60, -0.08, 0.125, 1.3, 'gold'], [64, 0.08, 0.115, -0.5, 'red'], [58, -0.115, 0.125, 4.4, 'orange'], [-66, 0.075, 0.11, 2.7, 'orange']] as const) leaf(k, ch, ontop(k, x, z, 1.2 + 0.12 * Math.sin(turn * 3)), len, turn, s, 'vein');
      },
    },
    {
      id: 'hedgehog-scarf', label: 'Scarf', about: 'Knitted in stripes on two matches, with fringes. It is the only warm thing it can get into.', slot: 'neck',
      channels: { wool: { kind: 'knit', color: '#b23a34' }, stripe: { kind: 'knit', color: '#f0dfb8' } }, for: ['hedgehog', 'raccoon', 'badger'],
      build(k) {
        // (on one that rolls up it slips under the spines at the nape, and goes in with the neck)
        const a = k.need('neck'), r = a.r, rigid = k.skel.has('Ball'), sk1 = k.on('Neck1'), out = k.strap('wool', a.at, rigid ? [0, 0.62, 1] : a.ahead, { wide: r * (rigid ? 0.36 : 0.52), thick: r * 0.2, round: true, skin: rigid ? () => sk1 : k.skinAt }), n = out.length, knot = out[Math.round(n * 0.42)], sk = rigid ? sk1 : k.skinAt(knot.p), c = knot.p.clone().addScaledVector(knot.n, r * 0.12);
        pad(k, 'wool', frameAt(c, knot.n, UP), [r * 0.23, r * 0.17, r * 0.26], sk, 0.3);
        k.cord('stripe', Array.from({ length: 9 }, (_, i) => { const b = (i / 8 - 0.5) * 2.4; return new Vector3(Math.sin(b) * r * 0.25, Math.cos(b) * r * 0.18, 0).applyMatrix4(frameAt(c, knot.n, UP)); }), r * 0.035, sk, { cols: 5 });
        // two ends hang over the chest, one shorter
        for (const [g, L] of [[1, 1.05], [-0.7, 0.78]] as const) {
          const at = (f: number): Vector3 => { const q = c.clone().add(new Vector3(g * r * (0.1 + 0.34 * f), -L * r * f, r * 0.05)), o = k.flesh.onto(q); return new Vector3(q.x, q.y, Math.max(q.z, o.p.z + o.n.z * r * 0.14 + r * 0.02)); }, bits = 6;
          const w = (f: number) => r * (0.13 + 0.09 * Math.min(1, f * 3)), t = r * 0.055, skins = (_p: Vector3, f: number) => (rigid ? sk1 : k.trunkAt(at(f)));
          for (let i = 0; i < bits; i++) { const fs = [0, 0.34, 0.67, 1].map((v) => (i + v) / bits); sweep(k.sink(i % 2 ? 'stripe' : 'wool'), fs.map(at), (v) => [w((i + v) / bits), t * (i % 2 ? 0.94 : 1)], skins, { cols: 8, caps: true, up: new Vector3(1, 0, 0) }); }
          const e = at(1), d = e.clone().sub(at(0.85)).normalize(), s = rigid ? sk1 : k.trunkAt(e);
          for (let i = 0; i < 6; i++) k.cord(i % 2 ? 'stripe' : 'wool', [e.clone().add(new Vector3((i / 5 - 0.5) * 1.75 * w(1), 0, 0)), e.clone().add(new Vector3((i / 5 - 0.5) * 2.1 * w(1), 0, 0)).addScaledVector(d, r * (0.17 + 0.04 * hash(i)))], [r * 0.028, r * 0.02], s, { cols: 4 });
        }
      },
    },
    {
      id: 'hedgehog-nightcap', label: 'Nightcap', about: 'Striped flannel with a tassel, for sleeping from November to March.', slot: 'head',
      channels: { flannel: { kind: 'cloth', color: '#4f6f94' }, stripe: { kind: 'cloth', color: '#e9e2cf' }, brim: { kind: 'knit', color: '#e9e2cf' }, tassel: { kind: 'hair', color: '#d8a83e' } }, for: ['hedgehog', 'raccoon', 'badger'],
      build(k) {
        const c = crown(k), r = c.r, m = c.at(0, -0.02, 0.02), P = (x: number, y: number, z: number) => new Vector3(x * r, y * r, z * r).applyMatrix4(m);
        // a cone that stands up a little, tips over to the left and hangs down beside the ear
        const way = [P(0, 0, 0), P(0.02, 0.38, -0.06), P(0.18, 0.82, -0.16), P(0.6, 1.12, -0.2), P(1.08, 0.98, -0.1), P(1.36, 0.5, 0.02), P(1.42, 0.02, 0.08)], line = curve(way), bits = 9, wide = (f: number) => r * (0.86 * Math.pow(1 - f, 0.8) * (1 + 0.05 * Math.sin(f * 26)) + 0.07);
        for (let i = 0; i < bits; i++) { const fs = [0, 0.33, 0.67, 1].map((v) => (i + v) / bits); sweep(k.sink(i % 2 ? 'stripe' : 'flannel'), fs.map((f) => line(f)), (v) => wide((i + v) / bits), c.skin, { cols: k.n(18), caps: true, up: new Vector3(0, 0, 1) }); }
        sweep(k.sink('brim'), Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * TAU; return P(Math.cos(a) * 0.93, 0.0, Math.sin(a) * 0.95); }), r * 0.145, c.skin, { closed: true, cols: 10 });
        for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU, q = (e: number, y: number) => P(Math.cos(a) * (0.93 + e), y, Math.sin(a) * (0.95 + e)); k.cord('stripe', [q(0.075, 0.13), q(0.15, 0), q(0.075, -0.13)], r * 0.016, c.skin, { cols: 4 }); }
        const e = line(1);
        k.bead('tassel', e, r * 0.13, c.skin, { rows: 7, cols: 10 });
        for (let i = 0; i < 9; i++) { const a = i * 2.4, q = Math.sqrt((i + 0.5) / 9); k.lock(e.clone().add(new Vector3(Math.cos(a) * q * r * 0.07, -r * 0.05, Math.sin(a) * q * r * 0.07)), new Vector3(Math.cos(a) * q * 0.35, -1, Math.sin(a) * q * 0.35), { len: r * 0.42, wide: r * 0.055, thick: 0.8, belly: 0.6, points: 3, skin: c.skin, sink: 'tassel' }); }
      },
    },
    {
      id: 'hedgehog-acorn', label: 'Acorn cup', about: 'With its stalk still on. It fits as if it had been made for this, and who says it was not.', slot: 'head',
      channels: { cup: { kind: 'straw', color: '#8a6238' }, scale: { kind: 'straw', color: '#a87c49' }, rim: { kind: 'straw', color: '#5d3f24' }, leaf: { kind: 'felt', color: '#7c9a3f' } }, for: ['hedgehog', 'raccoon', 'badger'],
      build(k) {
        const c = crown(k), r = c.r, m = c.at(0, 0.0, 0.03), R = (y: number) => r * 1.02 * Math.sqrt(Math.max(0, 1 - Math.pow(clamp((y + 0.12) / 0.8, 0, 1), 2)));
        turned(k, 'cup', m, [-0.14, 0, 0.2, 0.4, 0.55, 0.64].map((y) => [R(y), y * r] as [number, number]).concat([[0.001, 0.68 * r]]), c.skin, 28);
        hoop(k, 'rim', m.clone().multiply(new Matrix4().makeTranslation(0, -r * 0.14, 0)), r * 1.0, r * 0.07, c.skin);
        // scales in rows, one between two of the row before
        for (let i = 0; i < 5; i++) { const y = 0.5 - 0.135 * i, n = Math.round(9 + 3.2 * i); for (let j = 0; j < n; j++) { const a = ((j + (i % 2) / 2) / n) * TAU, q = R(y) * 0.99, d = new Vector3(Math.cos(a) * (0.15 + 0.3 * y), -1, Math.sin(a) * (0.15 + 0.3 * y)); if (i < 2) d.set(Math.cos(a), -0.55 - 0.3 * i, Math.sin(a)); k.lock(new Vector3(Math.cos(a) * q, y * r, Math.sin(a) * q).applyMatrix4(m), d.transformDirection(m), { len: r * 0.24, wide: r * 0.115, thick: 0.4, belly: 0.4, points: 3, skin: c.skin, sink: 'scale', flat: new Vector3(Math.cos(a), 0.4, Math.sin(a)).transformDirection(m) }); } }
        k.cord('rim', [[0, 0.62, 0], [0.02, 0.85, -0.02], [0.12, 1.08, -0.1]].map(([x, y, z]) => new Vector3(x * r, y * r, z * r).applyMatrix4(m)), [r * 0.075, r * 0.1], c.skin, { cols: 7 });
        leaf(k, 'leaf', { p: new Vector3(-r * 0.12, r * 0.72, 0).applyMatrix4(m), n: new Vector3(-0.35, 1, 0.25).normalize() }, r * 1.05, 2.5, c.skin, 'rim');
      },
    },
    {
      id: 'hedgehog-specs', label: 'Reading glasses', about: 'Round, of wire, and too far down the nose.', slot: 'face',
      channels: { wire: { kind: 'metal', color: '#b98f3e' }, lens: { kind: 'glass', color: '#e8f2f2', opacity: 0.22 } }, for: ['hedgehog', 'raccoon', 'badger'],
      build(k) {
        const m = made(k.traits), { F, h, hs, z } = m, M = F.muzzle, s = k.on('Head'), R = Math.max(F.eyeR * hs * 1.35, 0.021 * hs), top = (f: number) => v3(k.flesh.hit([0, h(0, F.at[0], 0)[1] - 0.012, h(0, 0, z(f))[2]], [0, 1, 0], 0.3, true) ?? h(0, M[1][1] + M[1][3], z(f))), eye = k.j('LeftEye')[1], mid = top([0.3, 0.38, 0.46, 0.54, 0.62].find((f) => top(f).y < eye + R * 0.2) ?? 0.66), w = R * 1.22, y = mid.y - R * 0.3, tilt = new Vector3(0, 0.22, 1).normalize();
        k.sides((g) => {
          const c = new Vector3(g * w, y, mid.z + R * 0.1), f = frameAt(c, tilt.clone().add(new Vector3(g * 0.16, 0, 0)).normalize(), UP);
          hoop(k, 'wire', f, R, R * 0.075, s);
          turned(k, 'lens', f, [[R * 0.98, -R * 0.02], [R * 0.6, R * 0.06], [0.001, R * 0.09]], s, 18);
          // the arms go back over the cheeks to the ears
          const e = F.ear.at, side = (x: number, yy: number, zz: number) => { const o = k.flesh.onto(h(g * x, yy, zz), true); return o.p.addScaledVector(o.n, R * 0.09); };
          k.cord('wire', [c.clone().add(new Vector3(g * R * 0.98, R * 0.12, 0)), side(F.skull[0] * 1.02, F.eye[1] + 0.012, F.eye[2] - 0.026), side(F.skull[0] * 1.05, lerp(F.eye[1] + 0.01, e[1], 0.5), F.at[1] + 0.02), side(e[0], e[1] - 0.02, e[2] - 0.012)], R * 0.065, s, { cols: 5 });
        });
        k.cord('wire', [new Vector3(-w + R * 0.8, y + R * 0.55, mid.z + R * 0.16), new Vector3(0, mid.y + R * 0.12, mid.z + R * 0.12), new Vector3(w - R * 0.8, y + R * 0.55, mid.z + R * 0.16)], R * 0.075, s, { cols: 6 });
      },
    },
  ],
});
