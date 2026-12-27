import { carried, graze, HUNTING, QUADRUPED } from '../clips/quadruped';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import { Matrix4, Vector3 } from 'three';
import { sweep } from '../../core/builder';
import { clamp, lerp, TAU } from '../../core/math';
import { v3 } from '../kit';
import { buckle } from '../wear';
import { cells, edge, noise, spots, strokes } from '../paint';
import type { QuadJoints, V3, YZ } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits } from '../types';
import { bones, build, Build, clip, combed, CURLED, Face, fingers, frameAt, fringe, fur, hands, hoop, jag, JUMP, lipLine, Make, pad, plate, PROWL_CHANNELS, remember, SCARED, showing, SITTING, sliders, squat, tidied, turned, UP } from '../prowlers';
import { beats, call, erect, Frame, frame, longer, onBody, prop, talons, visage, yaw } from '../pouched';

/** Two ways to be a mongoose: high in the leg with a pear of a belly, made to stand up straight, and long and low, made to pour through a hedge. One unit is 50 cm. */
const FRAMES: Record<string, QuadJoints & { look: Frame }> = {
  sentry: {
    body: [0.266, 0], loin: [0.276, -0.098], hips: [0.258, -0.196], chest: [0.266, 0.102],
    neck: [[0.292, 0.16], [0.322, 0.189]], head: [0.35, 0.213], jaw: [0.343, 0.245], tail: [],
    fore: { x: 0.052, foot: 0.055, blade: [0.32, 0.12], shoulder: [0.226, 0.172], elbow: [0.15, 0.112], wrist: [0.044, 0.129], ball: [0.016, 0.153] },
    hind: { x: 0.056, foot: 0.064, hip: [0.228, -0.2], knee: [0.142, -0.12], hock: [0.034, -0.242], ball: [0.016, -0.172] },
    look: { bands: [['Hips', -0.082, 0.018, 0.05, 0.04], ['Hips', -0.018, 0.058, 0.096, 0.076], ['Loin', 0, 0.06, 0.12, 0.081], ['Body', 0.02, 0.055, 0.108, 0.071], ['Chest', 0.03, 0.053, 0.1, 0.066], ['Chest', 0.108, 0.04, 0.074, 0.053]], neck: [[0.052, 0.05, 0.06], [0.046, 0.045, 0.05], [0.044, 0.04, 0.042]], leg: 0.74, muscle: 0.95 },
  },
  stalker: {
    body: [0.24, 0], loin: [0.25, -0.118], hips: [0.238, -0.23], chest: [0.234, 0.118],
    neck: [[0.248, 0.19], [0.265, 0.226]], head: [0.283, 0.258], jaw: [0.275, 0.291], tail: [],
    fore: { x: 0.054, foot: 0.057, blade: [0.286, 0.138], shoulder: [0.198, 0.196], elbow: [0.134, 0.134], wrist: [0.04, 0.15], ball: [0.016, 0.174] },
    hind: { x: 0.058, foot: 0.066, hip: [0.208, -0.234], knee: [0.13, -0.15], hock: [0.034, -0.272], ball: [0.016, -0.204] },
    look: { bands: [['Hips', -0.086, 0.018, 0.048, 0.042], ['Hips', -0.018, 0.058, 0.084, 0.077], ['Loin', 0, 0.06, 0.1, 0.078], ['Body', 0.02, 0.058, 0.102, 0.075], ['Chest', 0.03, 0.058, 0.1, 0.073], ['Chest', 0.112, 0.042, 0.074, 0.058]], neck: [[0.056, 0.05, 0.062], [0.05, 0.044, 0.052], [0.045, 0.04, 0.043]], leg: 0.76, muscle: 1 },
  },
};
/** Tails from their root, against the hips [up, behind]: a whip to lean on, a cone of hair, a long ringed plume. */
const TAILS: Record<string, YZ[]> = {
  whip: [[0.002, -0.086], [-0.026, -0.154], [-0.066, -0.224], [-0.106, -0.294], [-0.138, -0.37], [-0.156, -0.45], [-0.158, -0.532]],
  cone: [[0, -0.088], [-0.026, -0.16], [-0.062, -0.236], [-0.094, -0.316], [-0.114, -0.4], [-0.12, -0.486], [-0.112, -0.57]],
  plume: [[0.002, -0.09], [-0.024, -0.168], [-0.06, -0.248], [-0.092, -0.334], [-0.11, -0.424], [-0.114, -0.516], [-0.104, -0.608], [-0.08, -0.698]],
};
/** A meerkat's, broad in the forehead with a nose like a pencil; a mongoose's, flat and wedged; a genet's, between a cat and a fox. */
const MEER: Face = {
  skull: [0.0625, 0.05, 0.062], at: [0.036, 0.028], cheek: { at: [0.037, 0.011, 0.03], r: [0.034, 0.034, 0.038] }, brow: 0.7, base: 0.07, long: 0.064,
  muzzle: [[-0.4, 0.021, 0.044, 0.031, 0.031], [0.18, 0.0145, 0.0305, 0.0235, 0.0235], [0.6, 0.0105, 0.0195, 0.0165, 0.017], [1, 0.0095, 0.0125, 0.0125, 0.012]],
  jaw: [[-0.85, -0.009, 0.035, 0.019], [0.2, -0.014, 0.0215, 0.0125], [0.82, -0.0135, 0.012, 0.009]], lips: [-0.06, -0.0045, -0.0065],
  eye: [0.0345, 0.0385, 0.0785], eyeR: 0.0148, dir: [0.52, 0.06, 1], lid: 2, slant: 17,
  ear: { at: [0.0565, 0.034, -0.006], way: [0.8, 0.5, -0.3], len: 0.03, wide: 0.036, face: [0.6, 0, 1], tip: 0 }, nose: [0.0125, 0.0125, 0.003],
};
const FACES: Record<string, Face> = {
  meerkat: MEER,
  mongoose: {
    ...MEER, skull: [0.056, 0.041, 0.068], at: [0.032, 0.032], cheek: { at: [0.035, 0.008, 0.035], r: [0.032, 0.03, 0.042] }, brow: 0.8, base: 0.078, long: 0.07,
    muzzle: [[-0.42, 0.02, 0.043, 0.028, 0.03], [0.2, 0.0145, 0.031, 0.0215, 0.023], [0.64, 0.011, 0.0225, 0.0165, 0.018], [1, 0.0105, 0.0155, 0.0135, 0.014]],
    jaw: [[-0.85, -0.009, 0.035, 0.019], [0.2, -0.0145, 0.022, 0.0125], [0.82, -0.014, 0.0135, 0.0095]], lips: [-0.1, -0.005, -0.0075],
    eye: [0.0345, 0.0315, 0.0855], eyeR: 0.0118, dir: [0.6, 0.08, 1], lid: 14, slant: -6, ear: { at: [0.051, 0.037, -0.006], way: [0.82, 0.5, -0.25], len: 0.026, wide: 0.036, face: [0.65, 0.05, 1], tip: 0 }, nose: [0.0135, 0.013, 0.003],
  },
  genet: {
    ...MEER, skull: [0.055, 0.044, 0.063], at: [0.035, 0.03], cheek: { at: [0.032, 0.01, 0.032], r: [0.031, 0.031, 0.038] }, brow: 0.5, base: 0.073, long: 0.07,
    muzzle: [[-0.4, 0.021, 0.041, 0.029, 0.03], [0.2, 0.0145, 0.028, 0.0215, 0.0225], [0.66, 0.0105, 0.0215, 0.0165, 0.0175], [1, 0.0095, 0.0145, 0.013, 0.0135]],
    jaw: [[-0.85, -0.008, 0.034, 0.018], [0.2, -0.014, 0.0205, 0.0122], [0.82, -0.014, 0.0125, 0.009]], lips: [-0.08, -0.005, -0.0075],
    eye: [0.0345, 0.0355, 0.0785], eyeR: 0.0168, dir: [0.6, 0.08, 1], lid: 4, slant: 8, ear: { at: [0.041, 0.061, -0.002], way: [0.42, 0.9, -0.1], len: 0.064, wide: 0.034, face: [0.42, 0, 1], tip: 0.25 }, nose: [0.0125, 0.0125, 0.003],
  },
};
const frameOf = (t: Traits) => FRAMES[t.options.frame] ?? FRAMES.sentry;
const MAKE: Make = { joints: (t) => { const f = frameOf(t), [y, z] = f.hips; return { ...f, tail: (TAILS[t.options.tail] ?? TAILS.whip).map(([a, b]) => [Math.max(0.018, y + a), z + b] as YZ) }; }, face: (t) => FACES[t.options.face] ?? MEER, big: 1.24 };
const made = (t: Traits): Build => build(t, MAKE);
/** How long a tail's locks are, by the kind of tail (0: it has none to speak of). */
const locks = (t: Traits): number => (({ cone: 1.5, plume: 1.0 })[t.options.tail as string] ?? 0) * (t.body.brush ?? 1) * (0.5 + 0.5 * (t.body.fur ?? 1));

// ---- how they move ---------------------------------------------------------------------------------------------------------------------------------
/** The belly under the ribs, where the hands go when they have nothing to do. */
const belly = (p: APose, a: ClipContext, s: number, x = 0.017, z = 0.045, off = 0.012): V3 => { const [, y, bz] = p.skel.j('Body'); return [s * x, y - 0.104 * (0.6 + 0.4 * (a.body.bulk ?? 1)) - off, bz + z]; };
interface Watch { lean?: number; crouch?: number; tip?: number; left?: number; up?: number; tilt?: number; behind?: number }
/** On guard, `k` of the way: bolt upright, belly out, the tail put down behind as a third leg, the hands on the belly, the nose level; from there the head looks `left` and `up`. */
const guard = (p: APose, a: ClipContext, k: number, o: Watch = {}, own?: (s: 1 | -1) => V3 | null): void => {
  const l = (o.left ?? 0) * k, N = p.skel.roles.neck;
  p.spine({ arch: -7 * k });
  p.hips(5 * k);
  erect(p, a, k, 82 + (o.lean ?? 0), o.crouch ?? 0.12, 0, o.tip ?? 0);
  prop(p, a, k, o.behind ?? 1);
  p.neck({ up: -42 * k });
  // (a head on a neck that stands turns about the upright, not about the neck of an animal on four feet)
  N.forEach((b, i) => yaw(p, b, (84 - 42 * ((i + 1) / N.length)) * k, (l * 0.4) / N.length));
  p.level(k);
  p.head({ left: l * 0.6, up: (o.up ?? 0) * k, tilt: (o.tilt ?? 0) * k });
  for (const [id, s] of [['FL', 1], ['FR', -1]] as const) { const v = own?.(s); onBody(p, a, id, 'Body', v ?? belly(p, a, s, 0.019, s > 0 ? 0.056 : 0.042), ramp(k, 0.35, 0.95), { curl: 80, splay: 0 }); }
};
/** Eyes that go ahead of the head to where it is about to look: `l` its heading by the time. */
const ahead = (p: APose, l: (t: number) => number, t: number): void => { p.look(clamp((l(t + 0.09) - l(t)) * 0.7, -26, 26)); };

const LOOKS: [number, number][] = [[0, 0], [0.5, 0], [0.68, 44], [1.75, 41], [1.9, 58], [2.6, 56], [2.86, -14], [3.75, -12], [3.93, -50], [4.9, -47], [5.02, -38], [5.6, -40], [5.86, 4], [7.9, 0], [8, 0]];
const heading = (t: number): number => keys(t, LOOKS);
const OWN: Record<string, AnimalClip | null> = {
  ...CURLED,
  ...SITTING,
  Jump: JUMP,
  Scared: SCARED,
  RiseUp: tidied(clip('Stand up to look', 'stand', 0.95, false, (p, t, _u, a) => {
    carried(p, a);
    const d = hold(t, 0, 0.16, 0.2, 0.42), k = keys(t, [[0.12, 0], [0.56, 1.05], [0.74, 0.985], [0.95, 1]]);
    p.y -= 0.1 * d;
    p.neck({ up: 8 * d });
    guard(p, a, k, { lean: -3 * hold(t, 0.4, 0.56, 0.6, 0.85) });
    p.ears({ back: -8 * k });
  }, { into: 'StandGuard', marks: { up: 0.56 } })),
  // the whole tribe eats because one of them does this: quick looks and long ones, one at the sky, one from the tips of its toes
  StandGuard: clip('Stand guard', 'stand', 8, true, (p, t, u, a) => {
    carried(p, a);
    const l = heading(t), slow = (heading(t - 0.12) + heading(t - 0.26)) / 2, sky = hold(t, 2.68, 2.94, 3.56, 3.8), tall = hold(t, 6.05, 6.35, 7.15, 7.5), hop = hold(t, 5.95, 6.05, 6.08, 6.2);
    p.left += 0.13 * slow;
    p.x += (0.05 * slow) / 45 + 0.012 * wave(u * 2);
    guard(p, a, 1, { lean: 1.2 * wave(u * 2 + 0.2) - 4 * sky + 2.5 * tall, crouch: 0.16 + 0.18 * hop - 0.13 * tall, tip: 27 * tall, left: l - 0.13 * slow, up: 31 * sky - 5 * hold(t, 0.62, 0.8, 1.7, 1.9) + 5 * tall + 2 * hold(t, 4, 4.2, 4.8, 5), tilt: 9 * hold(t, 1.88, 2.02, 2.5, 2.7) - 7 * hold(t, 5, 5.12, 5.5, 5.7), behind: 1 - 0.16 * tall });
    // (a third of a breath: it listens)
    p.spine({ arch: 0.9 * wave(u * 6) * (1 - tall) });
    p.ears({ back: -8 - 6 * tall, turn: 0.2 * l });
    ahead(p, heading, t);
    p.tail({ left: -0.1 * slow });
    p.blink(blinks(t, 0.58, 2.74, 3.84, 5.72, 7.62));
  }, { marks: { sky: 2.94, tall: 6.35 } }),
  DropDown: tidied(clip('Down on all fours', 'stand', 0.8, false, (p, t, _u, a) => {
    carried(p, a);
    guard(p, a, keys(t, [[0, 1], [0.1, 1.01], [0.5, -0.03], [0.8, 0]]), { crouch: 0.12 + 0.3 * hold(t, 0.05, 0.2, 0.25, 0.45) });
    p.y -= 0.09 * hold(t, 0.4, 0.5, 0.54, 0.76);
    p.neck({ up: -6 * hold(t, 0.4, 0.5, 0.56, 0.78) });
  }, { into: 'Idle' })),
  // the first hour of the day belongs to nobody but the belly
  Sunbathe: clip('Turn its belly to the sun', 'rest', 9, true, (p, t, u, a) => {
    carried(p, a);
    const nod = keys(t, [[0, 0], [3.8, 0], [5.6, 0.75], [6.3, 1], [6.42, 1.05], [6.62, -0.2], [7, 0], [9, 0]]), wake = hold(t, 6.5, 6.6, 7.3, 7.8), sway = wave(u);
    p.roll += 2.2 * sway;
    p.x += 0.02 * sway;
    squat(p, a, 1, 70 + 1.5 * wave(u * 2) - 2 * nod);
    p.y += 0.05 + 0.13 * Math.max(0, (a.body.fur ?? 1) - 0.6); // (a thick coat sits higher)
    p.spine({ arch: -20 + 10 * nod });
    p.neck({ up: 14 - 30 * nod }).head({ up: 12 - 26 * nod, tilt: 6 * nod + 3 * sway, left: 24 * hold(t, 6.75, 6.9, 7.1, 7.35) - 20 * hold(t, 7.15, 7.35, 7.5, 7.75) });
    p.shift('H', { ahead: 0.26, out: 0.12, splay: 8 });
    // (its arms are held out: nothing is to come between it and the warmth)
    for (const [id, s] of [['FL', 1], ['FR', -1]] as const) onBody(p, a, id, 'Body', belly(p, a, s, 0.112 + 0.006 * wave(u + 0.1 * s), 0.05, -0.012), 1, { curl: 70 });
    p.tail({ wave: 3, at: u });
    p.ears({ out: 10 * (1 - wake) });
    p.breathe(u * 3, 1.3);
    p.blink(Math.max((1 - wake) * lerp(0.86, 1, nod), blinks(t, 7.4)));
  }),
  // both hands as fast as they go; every now and then it has to know who is standing behind it
  DigFast: clip('Dig in a hurry', 'tricks', 3.2, true, (p, t, _u, a) => {
    carried(p, a, 0.4);
    const see = hold(t, 2.05, 2.2, 2.78, 2.95), w = 1 - see, f = 6.25, sp = wave(t * f);
    p.up -= 15 * w - 5 * see;
    p.y -= 0.12 * w;
    p.z -= 0.02 * sp * w;
    p.spine({ arch: 7 * w + 1.4 * wave(t * f * 2) * w });
    p.hips(3 * sp * w, 4 * wave(t * f) * w);
    p.neck({ up: -18 * w + 20 * see }).head({ up: 2 * w + 2.5 * wave(t * f + 0.2) * w + 2 * see, left: 48 * hold(t, 2.22, 2.32, 2.42, 2.52) - 46 * hold(t, 2.46, 2.56, 2.68, 2.82) });
    for (const [id, at] of [['FL', 0], ['FR', 0.5]] as const) { const s = t * f + at, air = Math.max(0, wave(s)); p.shift(id, { ahead: 0.13 * w + (0.02 - 0.2 * wave(s + 0.25)) * w, out: -0.03 * w, up: 0.13 * air * w, flex: 22 * air * w }); p.leg(id, { flat: 1 - 0.6 * air * w, curl: 22 * air * w }); }
    // (what is heaped up behind it is kicked on by the hind feet, one after the other)
    for (const [id, at] of [['HL', 1.15], ['HR', 1.42]] as const) { const s = hold(t, at, at + 0.1, at + 0.13, at + 0.27); p.shift(id, { ahead: 0.06 - 0.36 * s, up: 0.15 * s, tip: 26 * s }); p.leg(id, { flat: 1 - 0.5 * s }); }
    p.shift('H', { out: 0.1 });
    p.tail({ up: 26 * w + 12 * see, wave: 5 * w, at: t * 2.5 });
    p.ears({ back: 24 * w - 8 * see });
    p.blink(Math.max(0.42 * w, blinks(t, 2.12)));
  }, { marks: { look: 2.2 } }),
  // up, the word that everybody knows, and down again before anybody has asked where
  Alarm: tidied(clip('Sound the alarm', 'voice', 3.1, false, (p, t, _u, a) => {
    carried(p, a);
    const k = keys(t, [[0.04, 0], [0.34, 1.06], [0.48, 0.99], [0.6, 1], [2.36, 1], [2.72, -0.03], [2.9, 0]]), b = [0.52, 0.84, 1.16, 1.6, 1.84].reduce((m, c) => Math.max(m, hold(t, c, c + 0.05, c + 0.1, c + 0.22)), 0), sky = ramp(t, 0.36, 0.52) * (1 - ramp(t, 2.2, 2.4)), duck = hold(t, 2.5, 2.68, 2.76, 3.05), l = keys(t, [[0.3, 0], [0.46, 26], [1.36, 30], [1.5, -8], [2.2, -4], [2.4, 0]]);
    guard(p, a, k, { lean: -3 * sky - 4 * b, crouch: 0.1 - 0.06 * b, tip: 12 * b * k, left: l, up: 24 * sky + 10 * b });
    p.y -= 0.24 * duck;
    p.neck({ up: -14 * duck }).head({ up: 6 * duck });
    p.jaw(27 * b * k);
    p.turn('Tongue', -5 * b);
    p.tail({ up: 5 * b * k + 6 * duck });
    p.ears({ back: 10 * b - 8 * sky + 26 * duck });
    p.blink(Math.max(0.35 * b, 0.4 * duck));
  }, { into: 'Idle', marks: { call: 0.54, down: 2.6 } })),
  // what bites back is asked to bite first: a leap away from under it, and then it is bitten
  Strike: tidied(clip('Fight a snake', 'fight', 3.3, false, (p, t, _u, a) => {
    carried(p, a);
    const low = hold(t, 0.02, 0.2, 2.9, 3.25), weave = keys(t, [[0.12, 0], [0.34, 1], [0.62, -1], [0.86, 0.5], [1, 0]]), air = hold(t, 0.96, 1.08, 1.12, 1.3), back = hold(t, 0.94, 1.14, 1.34, 1.52), go = keys(t, [[1.36, 0], [1.52, 1.06], [1.7, 1], [2.2, 0.72], [2.75, 0.3], [3.2, 0]]), bite = hold(t, 1.5, 1.56, 2.5, 2.66), sh = bite * wave((t - 1.56) * 4.6) * hold(t, 1.62, 1.72, 2.25, 2.45), up = Math.sin(Math.PI * clamp((t - 0.96) / 0.34, 0, 1));
    const leap = Math.sin(Math.PI * clamp((t - 1.32) / 0.24, 0, 1)), brace = hold(t, 1.62, 1.85, 2.4, 2.7);
    p.y += -0.17 * low + 0.72 * up + 0.42 * leap - 0.1 * brace;
    p.z += -0.62 * back + 0.5 * go;
    p.x += 0.12 * weave;
    p.left += 8 * weave;
    p.up += 22 * back - 9 * leap - 3 * go;
    p.spine({ arch: 24 * back + 5 * low - 12 * leap + 9 * brace, left: -11 * weave });
    // (both forefeet come down on it as the teeth do; then it hangs back in its heels and shakes)
    for (const id of ['FL', 'FR', 'HL', 'HR']) { const f = id[0] === 'F'; p.shift(id, { ahead: (-0.62 * back + 0.5 * go) * (f ? 1 : 0.9) + (f ? 0.34 * leap + 0.12 * brace : -0.24 * leap + 0.1 * brace), up: (f ? 0.8 : 0.6) * up + (f ? 0.5 : 0.36) * leap, out: 0.08 * low }); p.leg(id, { curl: 40 * Math.max(up, leap), flat: 1 - 0.7 * Math.max(up, leap) }); }
    p.neck({ up: 5 * low + 20 * back - 14 * go - 10 * leap, left: 13 * weave + 15 * sh }).head({ up: 10 * back - 8 * go, left: -5 * weave + 24 * sh, tilt: 9 * sh });
    p.jaw(9 * low * (1 - bite) + 36 * hold(t, 1.34, 1.46, 1.52, 1.58) + 7 * bite);
    p.ears({ back: 30 * low });
    p.tail({ up: 20 * low + 20 * back, wave: 7, at: t * 1.6 });
    p.blink(Math.max(0.3 * low, 0.7 * bite));
  }, { into: 'Idle', marks: { dodge: 0.98, hit: 1.54 } })),
  // it is five in the morning and twelve of them have one blanket, which is each other
  Huddle: clip('Huddle up', 'rest', 7, true, (p, t, u, a) => {
    carried(p, a);
    const wake = hold(t, 4.1, 4.4, 5.2, 5.9), n = 0.5 * wave(t * 9) * (1 - wake) * (0.6 + 0.4 * wave(u * 3)), snug = hold(t, 5.6, 6, 6.2, 6.7);
    p.roll -= 8 - 3 * wake + 2 * snug;
    squat(p, a, 1, 56 + 5 * wake);
    p.spine({ arch: 13 - 9 * wake + n, left: 5 });
    p.neck({ up: -12 + 24 * wake, left: 12 - 8 * wake }).head({ up: -10 + 14 * wake + n, tilt: -22 + 20 * wake, left: 10 - 40 * hold(t, 4.45, 4.65, 5.05, 5.35) });
    hands(p, a, 1, { ahead: 0.3, up: -0.46, apart: 0.08, curl: 62 }, (s) => [0, 0.03 * s + 0.01 * n, 0]);
    p.shift('H', { out: -0.12, splay: -14 });
    p.tail({ sweep: 60, wave: 2, at: u });
    p.ears({ out: 14 * (1 - wake), back: 6 });
    p.breathe(u * 3, 1.2);
    p.blink(Math.max(0.94 * (1 - wake), blinks(t, 4.95)));
  }),
  // stiff in the leg, every hair on end, the tail a flagpole: twelve of these side by side are one large animal
  Threaten: clip('Bristle and bounce', 'fight', 1.92, true, (p, t, u, a) => {
    carried(p, a);
    const b = Math.max(0, wave(t / 0.48 - 0.25)), h = 0.13 * b * b;
    p.y += 0.05 + h;
    p.shift('*', { up: h, out: 0.04 });
    p.shift('F', { ahead: 0.06 * wave(u) });
    p.spine({ arch: 26 - 5 * b, left: 5 * wave(u) });
    p.up += 2 * b - 4;
    p.neck({ up: -20 + 5 * b, left: 5 * wave(u) }).head({ up: 10, left: 5 * wave(u + 0.1), tilt: 5 * wave(u) });
    p.jaw(8 + 7 * b);
    p.tail({ up: 74 + 5 * b, wave: 3, at: u * 4 });
    p.ears({ back: 26 });
    p.blink(0.16);
  }),
};
const CLIPS: Record<string, AnimalClip | null> = { ...QUADRUPED, ...HUNTING, ...OWN };
const CALLS: Record<string, AnimalClip> = {
  meerkat: call({ label: 'Murmur to the others', beats: [[0.25, 0.14], [0.5, 0.12], [0.95, 0.24]], gape: 10, up: 7, jerk: 2, ears: -6, end: 1.2 }),
  sentinel: call({ label: 'Sing the watchman\'s song', beats: beats(6, 0.3, 0.46, 0.2), gape: 13, up: 24, jerk: 3, ears: -8, end: 2.8 }),
  pup: call({ label: 'Beg until somebody gives in', beats: beats(9, 0.2, 0.19, 0.14), gape: 24, up: 26, jerk: 5, shake: 2, end: 1.85 }),
  banded: call({ label: 'Churr', beats: [[0.25, 0.9], [1.25, 0.3]], gape: 14, up: -5, jerk: 2, shake: 2.2, ears: 10, end: 1.6 }),
  yellow: call({ label: 'Purr and bark once', beats: [[0.25, 0.8], [1.3, 0.16]], gape: 17, up: 5, jerk: 5, shake: 1, end: 1.5 }),
  dwarf: call({ label: 'Tchee!', beats: [[0.3, 0.1], [0.46, 0.42]], gape: 27, up: 18, jerk: 7, ears: 12, end: 0.95 }),
  grey: call({ label: 'Giggle and grumble', beats: [...beats(5, 0.25, 0.13, 0.09), [1.05, 0.7]], gape: 20, up: -8, jerk: 3, shake: 2.6, ears: 20, end: 1.8 }),
  genet: call({ label: 'Hiccup in the dark', beats: [[0.35, 0.12], [0.75, 0.12], [1.35, 0.14]], gape: 19, up: 10, jerk: 8, ears: 4, end: 1.55 }),
};

registerSpecies({
  id: 'meerkat',
  label: 'Meerkat',
  about: 'Somebody has to stand up straight and look. The mongooses, its cousins, look too, but lying down.',
  group: 'savanna',
  plan: 'quadruped',
  scale: 0.5,
  sliders: sliders(),
  options: {
    face: { label: 'Face', values: Object.keys(FACES) },
    frame: { label: 'Frame', values: Object.keys(FRAMES) },
    tail: { label: 'Tail', values: Object.keys(TAILS) },
  },
  patterns: ['meerkat', 'banded', 'yellow', 'grizzled', 'genet', 'plain'],
  colors: { coat: '#c4a37a', dark: '#4a3325', light: '#f3e6cd', tan: '#dcc199', eyes: '#5a3218', nose: '#2f2320', earIn: '#5a4034', mouth: '#b4565a', paws: '#c9a98a', claws: '#3f342d', whisker: '#4a3a30' },
  breeds: {
    meerkat: { label: 'Meerkat', about: 'Dark glasses of its own, a belly that is a solar panel, and duty at ten.', body: { fur: 0.55, bulk: 1.02, claws: 1.35 } },
    sentinel: { label: 'Sentinel', about: 'Long, lean and always the one on the termite hill. Has not sat down since spring.', size: 1.1, body: { fur: 0.5, bulk: 0.84, legs: 1.14, trunk: 1.12, neck: 1.35, head: 0.94, eyes: 1.12, claws: 1.4, tail: 1.08 }, colors: { coat: '#a3917a', dark: '#33271f', light: '#ece2d0', tan: '#c6b496', eyes: '#7a4a20' }, clips: { Call: CALLS.sentinel } },
    pup: { label: 'Pup', about: 'Three weeks old. Falls asleep standing, and then falls.', size: 0.55, body: { legs: 0.8, trunk: 0.82, neck: 0.66, head: 1.36, muzzle: 0.72, ears: 0.9, eyes: 1.25, bulk: 1.12, paws: 1.15, claws: 0.7, tail: 0.76, fur: 1.05, cheeks: 1.15 }, colors: { coat: '#cbb08c', dark: '#6a4c38', light: '#f8efdc', tan: '#e2ccaa' }, clips: { Call: CALLS.pup } },
    banded: { label: 'Banded mongoose', about: 'Twelve stripes, forty relations, and a snake does not stop for either.', size: 1.18, body: { fur: 0.8, bulk: 1.16, claws: 1.5, muzzle: 0.96, tail: 0.92, brush: 0.75 }, options: { face: 'mongoose', frame: 'stalker', tail: 'cone' }, pattern: 'banded', colors: { coat: '#8b7a66', dark: '#2c231e', light: '#cdbda0', tan: '#a8947a', eyes: '#7a3a18', nose: '#3a2a26', paws: '#3a2e28', claws: '#2c241f', earIn: '#8a6a58' }, clips: { Call: CALLS.banded } },
    yellow: { label: 'Yellow mongoose', about: 'The colour of the road, down to the white dot at the end of its tail.', size: 1, body: { fur: 0.95, bulk: 0.94, ears: 1.15, brush: 1.2, muzzle: 0.94 }, options: { face: 'mongoose', frame: 'stalker', tail: 'cone' }, pattern: 'yellow', colors: { coat: '#cf9445', dark: '#8a5a2a', light: '#fbf0da', tan: '#e6b76c', eyes: '#c0702a', nose: '#4a322a', paws: '#e8c896', claws: '#4a3a2e', earIn: '#d9a878' }, clips: { Call: CALLS.yellow } },
    dwarf: { label: 'Dwarf mongoose', about: 'Fits into a coat pocket, lives in a chimney of clay, and is in charge there.', size: 0.62, body: { fur: 0.6, legs: 0.82, trunk: 0.86, head: 1.16, muzzle: 0.78, eyes: 1.2, bulk: 1.04, tail: 0.78, brush: 0.55, ears: 0.92 }, options: { face: 'mongoose', frame: 'stalker', tail: 'cone' }, pattern: 'grizzled', colors: { coat: '#6e4430', dark: '#33201a', light: '#a87a58', tan: '#8f5c40', eyes: '#8a4218', nose: '#5a3a34', paws: '#3a2620', claws: '#2a1f1a', earIn: '#8a5a48' }, clips: { Call: CALLS.dwarf } },
    grey: { label: 'Grey mongoose', about: 'Salt, pepper, and quicker than a cobra by one tenth of a second. That is enough.', size: 1.3, body: { fur: 1.2, trunk: 1.12, bulk: 0.96, brush: 1.3, tail: 1.12, claws: 1.1, muzzle: 1.06 }, options: { face: 'mongoose', frame: 'stalker', tail: 'cone' }, pattern: 'grizzled', colors: { coat: '#8d8a80', dark: '#3e3a36', light: '#e6e0d0', tan: '#a8653f', eyes: '#b0401e', nose: '#7a4a3e', paws: '#4a3a32', claws: '#2f2824', earIn: '#b08468' }, clips: { Call: CALLS.grey } },
    genet: { label: 'Genet', about: 'Not a cat, not a mongoose, and at home on the shelf before you have turned round.', size: 1.35, body: { fur: 0.55, trunk: 1.14, legs: 1.06, bulk: 0.8, neck: 1.2, claws: 0.6, head: 0.98, brush: 1, eyes: 1.08 }, options: { face: 'genet', frame: 'stalker', tail: 'plume' }, pattern: 'genet', colors: { coat: '#cdbb98', dark: '#33261f', light: '#f7efdf', tan: '#b08a58', eyes: '#8a5a1c', nose: '#4a3230', paws: '#c9b08a', claws: '#e0d4bc', earIn: '#d9ab94', whisker: '#f7f0e4' }, clips: { Call: CALLS.genet } },
  },
  jawOpen: 9,
  lidShut: 104,
  channels: { ...PROWL_CHANNELS },
  manner: { neck: 3, head: -3, tail: 0, tailRun: 46, wag: 3, wagRate: 0.3, graze: 52, low: true, tempo: 1.15 },
  gaits: { walk: { roll: 3, bend: 7, sway: 0.035 }, trot: { time: 0.9, stride: 2, flex: [55, 18], curl: 44, roll: 2.4, bend: 4 }, slink: { time: 0.85, stride: 1.7, ahead: [0.05, -0.12], carry: -0.24 }, canter: { time: 0.9, stride: 2.6, flex: [55, 22], curl: 44, arch: { much: 16, at: 0 } }, gallop: { time: 0.8, stride: 3.6, flex: [50, 28], curl: 46, arch: { much: 26, at: 0.93 }, bob: { much: 0.12, times: 1, at: 0.88 } } },
  clips: { ...CLIPS, Call: CALLS.meerkat },

  skeleton: (t) => bones(made(t)),
  flesh(k) {
    const t = k.traits, m = made(t), F = k.b('fur'), br = k.b('brush'), kind = k.opt('tail');
    const tail = ({ whip: (f: number) => lerp(0.0225, 0.0076, Math.pow(f, 0.62)) + 0.002 * F, cone: (f: number) => lerp(0.036, 0.011, Math.pow(f, 0.85)) * (0.75 + 0.25 * br), plume: (f: number) => 0.0145 + 0.0125 * br * Math.pow(Math.sin(Math.PI * clamp(0.1 + 0.8 * f, 0, 1)), 0.6) } as Record<string, (f: number) => number>)[kind];
    frame(k, m, { ...frameOf(t).look, fat: 0.009 * F, paw: k.b('paws'), hands: k.opt('frame') === 'sentry', tail: (f) => tail(f) * (f > 0.99 ? 0.6 : 1), cell: 0.0098 });
  },
  paint(p, c, t) {
    const m = made(t), pat = t.pattern, [, hy, hz] = m.h(0, 0, 0), hs = m.hs, X = Math.abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs, { q, F } = m;
    const fore = p.part === 'foreleg', hind = p.part === 'hindleg', leg = fore || hind, paw = p.part === 'paw', muz = p.part === 'muzzle' || p.part === 'jaw', face = p.part === 'head' || p.part === 'cheek' || muz, tail = p.part === 'tail', trunk = p.part === 'trunk' || p.part === 'neck';
    const n = noise(p.x, p.y, p.z, 0.045, t.seed) - 0.5, j = face ? 0 : jag(p, 0.055, t.seed), ring = fringe(p, 9, t.seed), far = (Z - F.base) / m.long, down = leg ? 1 - p.y / (fore ? q.fore.elbow[0] : q.hind.knee[0]) : 0;
    const at = (x: number, y: number, z: number): V3 => [x * hs, hy + y * hs, hz + z * hs], line = (...l: V3[]) => p.from(l.map((a) => at(...a)), true) / hs, E = F.eye, A = F.ear.at;
    const s = p.on === 'brush' ? Math.min(1, p.s + showing(m, locks(t))) : p.s, pen = strokes(p, 0.036, 0.009, 0.7, 3), tick = strokes(p, 0.03, 0.0085, 0.55, 11), ear = p.on === 'ear', tip = edge(p.y - (hy + hs * (A[1] + F.ear.len * t.body.ears * F.ear.way[1] * 0.62)), 0, 0.005);
    const under = trunk ? p.under(-24 + 24 * j, 7) : 0, along = (q.body[1] + 0.02 - p.z) / (q.body[1] + 0.02 - q.tail[0][1]);
    p.set(c.coat);
    // bars across the back from the middle of it to the tail: how dark here, `n` of them, down to `low` degrees round the flank
    const bars = (count: number, low: number, wide: number): number => { const v = along * count + 0.22 * j, e = v - Math.floor(v); return (trunk || (hind && p.y > q.hips[0] - 0.06)) && along > 0 && along < 1.04 ? edge(e, 0.5 - wide, 0.08) * (1 - edge(e, 0.5 + wide, 0.08)) * edge(p.round + 14 * j, low, 12) : 0; };
    if (pat === 'meerkat') {
      p.mix(c.light, 0.35 * pen).mix(c.dark, 0.22 * tick * (face || leg ? 0.3 : 1)).mix(c.dark, 0.62 * bars(8, 14, 0.2)).mix(c.light, 0.75 * under).mix(c.tan, fore || paw ? 0.6 : hind ? 0.3 : 0);
      if (face) {
        // pale, with dark glasses it has never been seen without
        const eye = 1 - edge(line([E[0] - 0.007, E[1] - 0.006, E[2] + 0.012], [E[0] + 0.004, E[1] + 0.001, E[2] - 0.006]) + 0.0018 * ring, 0.0212, 0.0025);
        p.set(c.light).mix(c.coat, 0.62 * edge(Y + 0.25 * Math.abs(p.nx) * 0.02, 0.052, 0.008) * edge(p.ny, 0.1, 0.2)).mix(c.tan, 0.45 * edge(-Z, -0.03, 0.03)).mix(c.dark, 0.95 * eye).mix(c.dark, muz ? 0.55 * edge(far, 0.62, 0.16) * edge(Y, 0.002, 0.005) : 0);
      }
      if (tail) p.set(c.tan).mix(c.dark, 0.2 * tick).mix(c.dark, edge(s + 0.05 * ring, 0.78, 0.04));
      if (ear) p.set(c.dark);
    } else if (pat === 'banded') {
      p.mix(c.light, 0.45 * pen).mix(c.dark, 0.45 * tick).mix(c.dark, 0.88 * bars(10, -26, 0.27)).mix(c.light, 0.3 * under).mix(c.dark, leg ? 0.75 * edge(down + 0.12 * ring, -0.1, 0.15) : 0);
      if (paw) p.set(c.paws);
      if (face) p.mix(c.dark, 0.45 * (1 - edge(line([E[0] - 0.01, E[1] - 0.004, E[2] + 0.014], [E[0], E[1], E[2]]), 0.0125, 0.004)) + (muz ? 0.4 * edge(p.ny, 0.4, 0.2) : 0)).mix(c.tan, muz ? 0.5 * (1 - edge(p.ny, 0.1, 0.2)) : 0);
      if (tail) p.mix(c.dark, 0.35 * tick + edge(s + 0.06 * ring, 0.62, 0.12) * 0.9);
      if (ear) p.set(c.coat).mix(c.earIn, 0.4);
    } else if (pat === 'yellow') {
      p.mix(c.tan, 0.6 * pen).mix(c.dark, 0.3 * tick * (face ? 0.5 : 1)).mix(c.dark, 0.25 * edge(p.round + 26 * j, 54, 14) * (leg || face ? 0 : 1)).mix(c.light, 0.95 * under).mix(c.light, leg ? 0.6 * edge(down + 0.1 * ring, 0.2, 0.2) : paw ? 0.75 : 0);
      if (face) p.mix(c.light, Math.max(1 - edge(Y + 0.15 * X, 0.003 + 0.0025 * ring, 0.004), 0.6 * (1 - edge(Math.hypot(X - E[0] - 0.003, Y - E[1] - 0.0155), 0.0085, 0.004)))).mix(c.dark, 0.5 * (1 - edge(line([E[0] - 0.012, E[1] - 0.004, E[2] + 0.016], [E[0], E[1], E[2]]), 0.0105, 0.003)));
      if (tail) p.mix(c.light, edge(s + 0.05 * ring, 0.8, 0.03));
      if (ear) p.set(c.tan).mix(c.light, 0.5 * tip);
    } else if (pat === 'grizzled') {
      // every hair ringed light and dark: salt and pepper
      const salt = strokes(p, 0.028, 0.0075, 0.62, 5), pepper = strokes(p, 0.028, 0.0075, 0.62, 23);
      p.mix(c.light, 0.62 * salt * (face ? 0.6 : 1)).mix(c.dark, 0.5 * pepper * (face ? 0.5 : 1)).mix(c.dark, 0.25 * edge(p.round + 26 * j, 52, 14) * (leg || face ? 0 : 1)).mix(c.light, 0.35 * under).mix(c.dark, leg ? 0.6 * edge(down + 0.1 * ring, 0.05, 0.2) : 0);
      if (paw) p.set(c.paws);
      if (face) p.mix(c.tan, muz ? 0.72 : 0.5 * (1 - edge(Z, 0.05, 0.03)) * 0.3 + 0.62 * (1 - edge(line([E[0] - 0.006, E[1] - 0.006, E[2] + 0.016], [E[0] + 0.01, E[1] - 0.004, E[2] - 0.03]), 0.02, 0.008))).mix(c.dark, 0.35 * (1 - edge(line([E[0] - 0.01, E[1], E[2] + 0.012], [E[0], E[1], E[2]]), 0.0108, 0.003)));
      if (tail) p.mix(c.dark, 0.5 * edge(s + 0.06 * ring, 0.86, 0.05));
      if (ear) p.set(c.tan).mix(c.coat, 0.5);
    } else if (pat === 'genet') {
      const dot = spots(p, 0.05, 0.34, t.seed), spine = trunk ? (1 - edge(Math.abs(p.x) + 0.004 * j, 0.008, 0.003)) * edge(p.ny, 0.4, 0.2) : 0;
      p.mix(c.light, 0.3 * pen).mix(c.light, 0.7 * under).mix(c.dark, 0.92 * dot * (muz || paw ? 0 : face ? 0 : leg ? 1 - edge(down, 0.4, 0.1) : tail ? 0 : 1 - under)).mix(c.tan, 0.35 * (trunk ? edge(p.round, 40, 14) : 0) * (1 - dot)).mix(c.dark, spine);
      if (leg) p.mix(c.dark, 0.55 * edge(down, 0.45, 0.12) * (hind ? 1 : 0.4));
      if (face) p.mix(c.dark, muz ? 0.8 * (1 - edge(Math.abs(far - 0.36), 0.2, 0.08)) * edge(X, 0.012, 0.004) : 0).mix(c.light, Math.max(1 - edge(Math.hypot((X - E[0] + 0.006) * 0.9, Y - E[1] + 0.0225), 0.0105, 0.003), muz ? edge(far, 0.66, 0.08) * (1 - edge(Y, 0.012, 0.004)) : 0, 0.8 * (1 - edge(Y + 0.2 * X, 0, 0.004)), 0.6 * (1 - edge(Math.hypot(X - E[0] - 0.002, Y - E[1] - 0.021), 0.0085, 0.004)))).mix(c.dark, 0.7 * (1 - edge(X, 0.0042, 0.002)) * edge(p.ny + p.nz * 0.4, 0.4, 0.1) * edge(far, -0.6, 0.2) * (1 - edge(far, 0.3, 0.1)));
      if (tail) { const v = s * 9.2 + 0.1 * ring, e = v - Math.floor(v); p.set(c.light).mix(c.tan, 0.3 * pen).mix(c.dark, edge(e, 0.42, 0.05) * (1 - edge(e, 0.96, 0.03))); }
      if (ear) p.set(c.coat).mix(c.dark, 0.4 * tip);
    } else p.mix(c.tan, 0.35 * pen).mix(c.light, 0.5 * under);
    if (p.on === 'earIn') p.set(c.earIn);
    if (paw && p.ny < -0.5) p.set(c.paws);
    if (face && !p.on) {
      const d = lipLine(p, m);
      if (p.cut === null) p.mix(c.dark, 0.9 * (1 - edge(d, 0.0026, 0.0016)));
      if (muz && far > 0.25 && far < 0.85 && Math.abs(Y - 0.004) < 0.011) { const d2 = cells(p.x, p.y, p.z, 0.0105 * hs, 3, 0.35); if (d2.d < 0.15) p.tone(0.62); }
      p.tone(1 + 0.1 * n);
    }
    combed(p, m);
  },
  parts(k) {
    const t = k.traits, m = made(t), F = k.b('fur'), sentry = k.opt('frame') === 'sentry', face = k.opt('face'), u = frameOf(t).look.leg * k.b('paws');
    visage(k, m, { iris: face === 'meerkat' ? 0.92 : 0.94, pupil: face === 'meerkat' ? 0.66 : face === 'genet' ? 0.6 : 0.52, shape: face === 'mongoose' ? 'bar' : face === 'genet' ? 'slit' : 'round', whiskers: face === 'genet' ? 1.2 : 0.7, fang: face === 'meerkat' ? 0.5 : 0.8, many: 5, glint: 0.36, ears: { cup: face === 'genet' ? 0.6 : 0.35 } });
    if (sentry) fingers(k, u * 1.05, 0.041);
    talons(k, u, 0.019 * k.b('claws'), { hands: sentry, fore: 1.35, thick: 0.0042 });
    fur(k, m, { fur: F, tail: locks(t), tailRise: k.opt('tail') === 'plume' ? 0.2 : 0.16, cheeks: face === 'genet' ? 0.3 : F > 0.8 ? 0.45 : 0, back: F < 0.7 ? 0.4 : 0.85 });
    if (k.opt('tail') === 'cone' && F > 0.7) longer(k, 'lock', (e) => (e.part === 'trunk' && e.s > 0.1 && e.s < 0.5 && e.n.y > 0 ? 0.6 : 0), 0.075 * F, { gap: 0.05, wide: 0.013, rise: 0.16, seed: 9, way: (_p, e) => [e.x * 0.3, -0.2, -1] });
    remember(k);
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.01 && y > k.j('Head')[1] - 0.09 ? 2 : 1),
  wear: [
    {
      id: 'meerkat-helmet', label: 'Lookout\'s helmet', about: 'With a net on it and a bush in the net. From a distance it is a bush that looks about.', slot: 'head',
      channels: { steel: { kind: 'metal', color: '#6f7a52' }, net: { kind: 'braid', color: '#3f4630' }, strap: { kind: 'leather', color: '#7a5230' }, straw: { kind: 'cloth', color: '#c9b25a' }, leaf: { kind: 'cloth', color: '#6d9a45' }, flower: { kind: 'cloth', color: '#f4f0e2' }, pollen: { kind: 'plastic', color: '#e8a530' } },
      build(k) {
        const c = k.crown(), r = c.r, s = k.on('Head'), m = c.m.clone().multiply(new Matrix4().makeRotationX(-0.07)), top = Math.max(0.82, c.dome / r + 0.16), at = (x: number, y: number, z: number) => new Vector3(x * r, y * r, z * r).applyMatrix4(m), wide = (y: number) => 1.12 * Math.sqrt(Math.max(0, 1 - Math.pow(clamp(y / top, 0, 1), 2.3)));
        k.cap(c.at, r * 1.1);
        // a dish with a rolled edge, a little longer than it is wide
        turned(k, 'steel', m, [[0.98, 0.02], [1.34, -0.04], [1.41, 0], [1.38, 0.05], [1.16, 0.13], ...[0.3, 0.45, 0.6, 0.74, 0.86, 0.95].map((f) => [wide(f * top), f * top]), [0.001, top]].map(([q, y]) => [q * r, y * r] as [number, number]), s, 34, (p) => { p.z *= 1.07; });
        hoop(k, 'steel', m.clone().multiply(new Matrix4().makeTranslation(0, 0.005 * r, 0)), 1.39 * r, 0.04 * r, s, 1.07);
        hoop(k, 'strap', m.clone().multiply(new Matrix4().makeTranslation(0, 0.2 * r, 0)), 1.12 * r, 0.05 * r, s, 1.07);
        // the net: two families of cords that cross each other
        for (const g of [1, -1]) for (let i = 0; i < 9; i++) k.cord('net', [0, 1, 2, 3, 4, 5].map((j) => { const f = j / 5, y = lerp(0.2, 0.97, f) * top, a = (i / 9) * TAU + g * f * 1.25, w = wide(y) * 1.012; return at(Math.sin(a) * w, y + 0.012, Math.cos(a) * w * 1.07); }), 0.017 * r, s, { cols: 4 });
        // what grows in it
        const grow = (a: number, y: number) => { const w = wide(y * top); return { p: at(Math.sin(a) * w, y * top, Math.cos(a) * w * 1.07), n: new Vector3(Math.sin(a) * 0.8, 0.5 + y, Math.cos(a) * 0.8).transformDirection(m) }; };
        for (const [a, y, n] of [[0.9, 0.42, 5], [2.6, 0.55, 5], [4.1, 0.4, 5], [5.5, 0.6, 4]] as const) for (let i = 0; i < n; i++) { const g = grow(a, y), e = i - (n - 1) / 2, d = g.n.clone().add(new Vector3(0.3 * e * Math.cos(a), 0.65, -0.3 * e * Math.sin(a))); k.lock(g.p.clone().addScaledVector(g.n, -0.03 * r), d, { len: (0.78 - 0.1 * Math.abs(e)) * r, wide: 0.05 * r, thick: 0.35, belly: 0.35, droop: 0.35, points: 5, skin: s, sink: i % 2 ? 'straw' : 'leaf' }); }
        for (const [a, y, l] of [[0.35, 0.5, 0.5], [1.7, 0.42, 0.56], [3.4, 0.45, 0.55], [4.9, 0.5, 0.5], [2.1, 0.8, 0.44]]) { const g = grow(a, y); for (const e of [-0.6, 0.6]) k.lock(g.p, g.n.clone().add(new Vector3(e * Math.cos(a), 0.4, -e * Math.sin(a))), { len: l * r, wide: 0.15 * r, thick: 0.2, belly: 0.5, droop: 0.3, points: 6, skin: s, sink: 'leaf' }); }
        const g = grow(0.62, 0.72), f = frameAt(g.p.clone().addScaledVector(g.n, 0.16 * r), g.n, [0, 1, 0]);
        k.cord('leaf', [g.p, new Vector3(0, 0, 0).applyMatrix4(f)], 0.025 * r, s, { cols: 5 });
        plate(k, 'flower', f, (b) => r * (0.13 + 0.12 * Math.pow(Math.abs(Math.cos(b * 4)), 0.7)), 0.018 * r, s, { cols: 48, dome: -0.03 * r });
        k.bead('pollen', new Vector3(0, 0.03 * r, 0).applyMatrix4(f), [0.085 * r, 0.05 * r, 0.085 * r], s, { rows: 6, cols: 10 });
        // the chin strap, buckled on the left
        const e = made(k.traits), w = k.strap('strap', e.h(0, 0.004, e.F.at[1] + 0.012), [0, -0.1, 1], { wide: 0.17 * r, thick: 0.04 * r, skin: () => s }), q = w[Math.round(w.length * 0.27)];
        buckle(k, 'steel', q, 0.12 * r, new Vector3(0, -1, 0), s);
      },
    },
    {
      id: 'meerkat-whistle', label: 'Whistle', about: 'For the alarm, when there is no breath left to shout with. The pea in it is a real one.', slot: 'face',
      channels: { brass: { kind: 'metal', color: '#d6a63c' }, dark: { kind: 'rubber', color: '#2a211c' }, cord: { kind: 'braid', color: '#c23b32' } },
      build(k) {
        const { F, h, hs, z } = made(k.traits), L = F.lips, s = k.on('Jaw'), R = 0.0125 * hs, o = v3(h(0, L[2] - 0.0015, z(1) + 0.004)), m = frameAt(o, [0, 1, 0.08], [0, 0, 1]), at = (x: number, y: number, d: number) => new Vector3(x * R, y * R, d * R).applyMatrix4(m);
        // the flat mouthpiece between its teeth, the drum before it, a slit on top
        sweep(k.sink('brass'), [at(0, 0.1, -1.1), at(0, 0.1, 0.4), at(0, 0.12, 1.5), at(0, 0.1, 2.3)], (f) => [R * lerp(0.62, 0.86, f), R * lerp(0.26, 0.5, f)], s, { cols: 10, caps: true, up: UP });
        const drum = frameAt(at(0, -0.42, 2.75), new Vector3(1, 0, 0), [0, 0, 1]);
        turned(k, 'brass', drum, [[0.001, -0.84], [0.96, -0.84], [1.1, -0.74], [1.1, 0.74], [0.96, 0.84], [0.001, 0.84]].map(([q, y]) => [q * R * 1.05, y * R] as [number, number]), s, 24);
        for (const g of [0.9, -0.9]) hoop(k, 'brass', drum.clone().multiply(new Matrix4().makeTranslation(0, g * 0.86 * R, 0)), R * 0.78, R * 0.1, s);
        pad(k, 'dark', frameAt(at(0, 0.6, 1.75), [0, 1, 0.25], [0, 0, 1]), [R * 0.6, R * 0.14, R * 0.27], s, 0.6);
        hoop(k, 'brass', frameAt(at(0, -0.75, 4.05), [0, 1, 0]), R * 0.34, R * 0.09, s);
        // a cord with a loop and two ends, short enough to run with
        k.cord('cord', [at(0, -0.8, 4.25), at(0.7, -1.9, 4.2), at(0.95, -3.2, 3.6), at(0.35, -3.9, 3.3), at(-0.3, -3.1, 3.5), at(-0.35, -1.9, 4.1), at(0, -0.8, 4.25)], R * 0.13, s, { cols: 6 });
        for (const g of [1, -1]) { const e = at(g * 0.5, -5.6, 2.9); k.cord('cord', [at(0.35, -3.9, 3.3), at(0.35 + g * 0.35, -4.7, 3.15), e], R * 0.13, s, { cols: 6 }); k.lock(e, [0.1 * g, -1, -0.1], { len: R * 1.1, wide: R * 0.3, thick: 0.9, belly: 0.7, droop: 0, points: 5, skin: s, sink: 'cord' }); }
        k.bead('cord', at(0.35, -3.9, 3.3), R * 0.3, s, { rows: 6, cols: 8 });
      },
    },
    {
      id: 'meerkat-binoculars', label: 'Binoculars', about: 'Found at the edge of a road. The eagle is now twice as large, which nobody had wished for.', slot: 'neck',
      channels: { strap: { kind: 'braid', color: '#8a5a34' }, body: { kind: 'leather', color: '#3a3f3a' }, brass: { kind: 'metal', color: '#c79a4a' }, rubber: { kind: 'rubber', color: '#211f22' }, lens: { kind: 'glass', color: '#8fd0c4', opacity: 0.85 } },
      build(k) {
        const a = k.collar(), z = a.ahead.clone().normalize(), R = a.r * 0.27, n = 28, ring = k.ring(a.at, z, n), s = k.on('Chest'), [, cy, cz] = k.j('Chest');
        // (as low on the breast as there is room above the ground: what is before the chest on four feet is under the chin on two)
        const c = { p: k.flesh.hit([0, cy, cz], [0, -1, 0.42], 1, true)!, n: new Vector3(0, -1, 0.42).normalize() }, way = z.clone().addScaledVector(c.n, -z.dot(c.n)).normalize(), m = frameAt(c.p.clone().addScaledVector(c.n, R * 1.02), way, c.n), at = (x: number, y: number, d: number) => new Vector3(x * R, y * R, d * R).applyMatrix4(m);
        k.press([[-1, -1.6], [1, -1.6], [-1, 0], [1, 0], [-1, 1.4], [1, 1.4]].map(([x, y]) => at(x, y, -1)), R * 1.5);
        k.strap('strap', a.at, z, { wide: a.r * 0.13, thick: a.r * 0.035, arc: [-138, 138], skin: k.trunkAt });
        k.sides((g) => { const e = ring[g > 0 ? 10 : n - 10], way2 = [0.3, 0.55, 0.8].map((f) => { const q = k.flesh.onto(e.p.clone().lerp(at(g * 1.3, 0.8, -0.3), f), true); return q.p.addScaledVector(q.n, 0.006); }); k.cord('strap', [e.p.clone().addScaledVector(e.n, 0.004), ...way2, at(g * 1.5, 0.75, 0)], [a.r * 0.06, a.r * 0.022], k.trunkAt, { up: e.n }); });
        for (const g of [1, -1]) {
          const t = m.clone().multiply(new Matrix4().makeTranslation(g * 0.98 * R, 0, 0));
          turned(k, 'body', t, [[0.001, -1.75], [0.88, -1.75], [0.98, -1.6], [0.98, -0.7], [0.72, 0.1], [0.72, 1.0], [0.001, 1.0]].map(([q, y]) => [q * R, y * R] as [number, number]), s, 20);
          turned(k, 'rubber', t, [[0.6, 0.95], [0.6, 1.3], [0.76, 1.5], [0.76, 1.72], [0.5, 1.74], [0.4, 1.55]].map(([q, y]) => [q * R, y * R] as [number, number]), s, 18);
          for (const y of [-1.62, -0.72, 0.98]) hoop(k, 'brass', t.clone().multiply(new Matrix4().makeTranslation(0, y * R, 0)), R * (y < 0 ? 0.97 : 0.7), R * 0.085, s);
          k.bead('lens', new Vector3(0, -1.72 * R, 0).applyMatrix4(t), [R * 0.8, R * 0.8, R * 0.8], s, { rows: 8, cols: 14, warp: (p) => { p.addScaledVector(way, -0.72 * p.dot(way)); } });
          k.bead('lens', new Vector3(0, 1.6 * R, 0).applyMatrix4(t), [R * 0.5, R * 0.5, R * 0.5], s, { rows: 6, cols: 10, warp: (p) => { p.addScaledVector(way, -0.75 * p.dot(way)); } });
        }
        // the bridge between them, and the wheel that is always turned the wrong way
        for (const y of [-0.55, 0.62]) pad(k, 'brass', m.clone().multiply(new Matrix4().makeTranslation(0, y * R, 0.05 * R)), [R * 0.5, R * 0.17, R * 0.3], s, 0.6);
        turned(k, 'rubber', m.clone().multiply(new Matrix4().makeTranslation(0, 0.02 * R, 0.18 * R)), [[0.001, -0.34], [0.42, -0.34], [0.42, 0.34], [0.001, 0.34]].map(([q, y]) => [q * R, y * R] as [number, number]), s, 20, (p, b) => { const f = 1 + 0.07 * Math.cos(b * 10); p.x *= f; p.z *= f; });
      },
    },
    {
      id: 'meerkat-sash', label: 'Sash of the watch', about: 'First watch, second watch, dinner watch. With a badge, a notebook and a pencil on a string.', slot: 'body',
      channels: { sash: { kind: 'cloth', color: '#d9542f' }, edge: { kind: 'cloth', color: '#f4e3b8' }, badge: { kind: 'metal', color: '#dcae44' }, enamel: { kind: 'plastic', color: '#2f6a78' }, book: { kind: 'leather', color: '#3d4f6b' }, paper: { kind: 'cloth', color: '#f5efdd' }, pencil: { kind: 'plastic', color: '#e8b632' } },
      build(k) {
        const g = k.need('girth'), [, by, bz] = k.j('Body'), at = new Vector3(0, by - 0.02, bz + 0.012), way: V3 = [0.95, 0, 1], out = k.strap('sash', at, way, { wide: g.r * 0.5, thick: g.r * 0.05, skin: k.trunkAt, cols: 40, lie: true }), n = out.length, dir = new Vector3(...way).normalize(), sk = (p: Vector3) => k.trunkAt(p);
        for (const e of [-1, 1]) k.strap('edge', at.clone().addScaledVector(dir, e * g.r * 0.2), way, { wide: g.r * 0.07, thick: g.r * 0.05, off: g.r * 0.055, skin: sk, cols: 40, lie: true });
        // the badge where everybody sees it who is looked at: a sun with an eye in it
        const place = (f: number, lift: number) => { const q = out[Math.round(f * n) % n]; return { q, s: k.trunkAt(q.p), m: frameAt(q.p.clone().addScaledVector(q.n, lift * g.r), q.n, dir) }; }, b = place(0.385, 0.03), R = g.r * 0.3;
        plate(k, 'badge', b.m, (a) => R * (0.8 + 0.2 * Math.cos(a * 11)), R * 0.09, b.s, { cols: 88, dome: R * 0.1 });
        plate(k, 'enamel', b.m.clone().multiply(new Matrix4().makeTranslation(0, R * 0.13, 0)), () => R * 0.56, R * 0.06, b.s, { cols: 26, dome: R * 0.07 });
        plate(k, 'edge', b.m.clone().multiply(new Matrix4().makeTranslation(0, R * 0.235, 0)), (a) => R * (0.18 + 0.26 * Math.pow(Math.abs(Math.cos(a)), 1.4)), R * 0.02, b.s, { cols: 30, dome: R * 0.03 });
        k.bead('enamel', new Vector3(0, R * 0.27, 0).applyMatrix4(b.m), [R * 0.15, R * 0.05, R * 0.15], b.s, { rows: 6, cols: 12 });
        hoop(k, 'badge', b.m.clone().multiply(new Matrix4().makeTranslation(0, R * 0.15, 0)), R * 0.58, R * 0.05, b.s);
        // the notebook behind it on its left flank, stuck under the sash
        const c = place(0.21, 0.1), w = g.r * 0.3, box = (ch: string, x: number, y: number, z: number, r: V3) => pad(k, ch, c.m.clone().multiply(new Matrix4().makeTranslation(x * w, y * w, z * w)), [r[0] * w, r[1] * w, r[2] * w], c.s, 0.82);
        k.press([[-0.8, -0.6], [0.8, -0.6], [-0.8, 0.6], [0.8, 0.6], [0, 0]].map(([x, z]) => new Vector3(x * w, 0, z * w).applyMatrix4(c.m)), w);
        box('paper', 0, 0.02, 0.02, [0.92, 0.13, 0.68]);
        box('book', 0, 0.16, 0, [1, 0.045, 0.74]);
        box('book', 0, -0.13, 0, [1, 0.045, 0.74]);
        for (const x of [-0.6, -0.2, 0.2, 0.6]) hoop(k, 'badge', c.m.clone().multiply(new Matrix4().makeTranslation(x * w, 0.02 * w, -0.78 * w)).multiply(new Matrix4().makeRotationZ(Math.PI / 2)), w * 0.2, w * 0.035, c.s);
        k.cord('edge', [new Vector3(-0.98 * w, 0.21 * w, 0.42 * w).applyMatrix4(c.m), new Vector3(0, 0.235 * w, 0.42 * w).applyMatrix4(c.m), new Vector3(0.98 * w, 0.21 * w, 0.42 * w).applyMatrix4(c.m)], w * 0.045, c.s, { cols: 5 });
        // and the pencil, chewed at one end
        const p0 = new Vector3(-0.95 * w, 0.3 * w, -0.1 * w).applyMatrix4(c.m), p1 = new Vector3(0.7 * w, 0.32 * w, 0.12 * w).applyMatrix4(c.m), d = p1.clone().sub(p0).normalize();
        k.cord('pencil', [p0, p0.clone().lerp(p1, 0.5), p1], w * 0.085, c.s, { cols: 6 });
        k.spike('paper', [p1, p1.clone().addScaledVector(d, w * 0.16), p1.clone().addScaledVector(d, w * 0.32)], w * 0.085, c.s, { steps: 3, cols: 6 });
        k.bead('sash', p0, w * 0.1, c.s, { rows: 5, cols: 8 });
      },
    },
    {
      id: 'meerkat-radio', label: 'Field radio', about: 'Hill to burrow, hill to burrow, come in. The burrow is asleep.', slot: 'back',
      channels: { box: { kind: 'plastic', color: '#66754a' }, dark: { kind: 'plastic', color: '#2d3228' }, strap: { kind: 'braid', color: '#4c4531' }, metal: { kind: 'metal', color: '#c9c8bf' }, lamp: { kind: 'glow', color: '#ffb03a' }, flag: { kind: 'cloth', color: '#e4572e' } },
      build(k) {
        const a = k.need('saddle'), r = a.r, s = k.trunkAt(a.at), mid = (z: number): V3 => { const y = k.j('Body')[1], t = k.flesh.hit([0, y, z], [0, 1, 0], 1, true)!, b = k.flesh.hit([0, y, z], [0, -1, 0], 1, true)!; return [0, (t.y + b.y) / 2, z]; }, z0 = a.at.z - r * 0.1, L = r * 0.82, at = (x: number, y: number, z: number) => new Vector3(x * r, a.at.y + y * r, z0 + z * L), box = (ch: string, x: number, y: number, z: number, q: V3, sq = 0.82) => pad(k, ch, new Matrix4().makeTranslation(...at(x, y, z).toArray()), [q[0] * r, q[1] * r, q[2] * L], s, sq);
        for (const f of [0.6, -0.6]) { const l = k.strap('strap', mid(z0 + f * L), [0, 0, 1], { wide: r * 0.17, thick: r * 0.05, skin: k.trunkAt }), q = l[Math.round(l.length * 0.28)]; buckle(k, 'metal', q, r * 0.12, new Vector3(0, -1, 0), k.trunkAt(q.p)); }
        k.press([-0.8, 0, 0.8].flatMap((z) => [-0.5, 0, 0.5].map((x) => at(x, 0, z))), r * 0.4);
        box('strap', 0, 0.06, 0, [0.62, 0.12, 0.98], 0.7);
        box('box', 0, 0.46, 0, [0.58, 0.38, 0.95]);
        for (const z of [-0.94, 0.94]) box('dark', 0, 0.46, z, [0.61, 0.41, 0.09], 0.85);
        // its face is on the left: a dial, two knobs, a lamp, and slots to rustle out of
        const F = frameAt(at(0.585, 0.46, 0), [1, 0, 0], [0, 1, 0]), f = (y: number, z: number, d = 0) => new Vector3(-z * L, d * r, y * r).applyMatrix4(F);
        turned(k, 'metal', frameAt(f(0.12, 0.42), [1, 0, 0]), [[0.001, -0.02], [0.2, -0.02], [0.215, 0.045], [0.17, 0.05], [0.16, 0.025], [0.001, 0.025]].map(([q, y]) => [q * r, y * r] as [number, number]), s, 22);
        k.cord('flag', [f(0.12, 0.42, 0.04), f(0.24, 0.5, 0.045)], r * 0.014, s, { cols: 5 });
        for (const z of [0.0, -0.3]) turned(k, 'dark', frameAt(f(0.17, z), [1, 0, 0]), [[0.001, -0.02], [0.095, -0.02], [0.085, 0.1], [0.001, 0.1]].map(([q, y]) => [q * r, y * r] as [number, number]), s, 14, (p, b) => { const q = 1 + 0.08 * Math.cos(b * 7); p.x *= q; p.z *= q; });
        k.bead('lamp', f(0.18, -0.6, 0.01), [r * 0.05, r * 0.06, r * 0.06], s, { rows: 6, cols: 10 });
        for (const y of [-0.08, -0.16, -0.24]) k.cord('dark', [f(y, 0.62, 0.005), f(y, -0.1, 0.008)], r * 0.022, s, { cols: 5 });
        // the receiver on top, in its fork, with a curly cord
        const T = 0.98;
        k.cord('dark', [at(-0.12, T, -0.62), at(-0.12, T + 0.1, -0.3), at(-0.12, T + 0.12, 0), at(-0.12, T + 0.1, 0.3), at(-0.12, T, 0.62)], r * 0.075, s, { cols: 8 });
        for (const z of [-0.62, 0.62]) turned(k, 'dark', new Matrix4().makeTranslation(...at(-0.12, T - 0.1, z).toArray()), [[0.001, -0.02], [0.17, -0.02], [0.19, 0.06], [0.1, 0.16], [0.001, 0.17]].map(([q, y]) => [q * r, y * r] as [number, number]), s, 16);
        k.cord('dark', Array.from({ length: 36 }, (_, i) => { const e = i / 35, b = e * TAU * 6.5; return at(-0.3 - 0.36 * Math.sin(Math.PI * e * 0.6), T - 0.08 - 0.62 * e + 0.055 * Math.cos(b), lerp(0.6, 0.2, e) + 0.075 * Math.sin(b)); }), r * 0.02, s, { cols: 5 });
        // the aerial: it stands up whether the animal does or not, and has a pennant so that somebody comes when it bends
        const w0 = at(0.36, 0.8, 0.72), up = new Vector3(0.05, 0.86, 0.5).normalize(), P = (l: number, bend = 0) => w0.clone().addScaledVector(up, l * r).add(new Vector3(0, 0, -bend * r));
        turned(k, 'metal', frameAt(w0, up), [[0.001, -0.05], [0.09, -0.05], [0.09, 0.06], [0.05, 0.2], [0.001, 0.2]].map(([q, y]) => [q * r, y * r] as [number, number]), s, 12);
        k.cord('metal', [P(0), P(0.9), P(1.8, 0.05), P(2.6, 0.16)], (e) => r * lerp(0.026, 0.011, e), s, { cols: 6 });
        k.bead('flag', P(2.6, 0.16), r * 0.05, s, { rows: 6, cols: 8 });
        const back = new Vector3(0, -0.42, -1).normalize(), a0 = P(2.5, 0.145), a1 = P(1.9, 0.07);
        k.cloth('flag', Array.from({ length: 9 }, (_, i) => { const v = i / 8, h2 = 1 - 0.94 * v, c = a0.clone().lerp(a1, 0.5).addScaledVector(back, v * 1.05 * r).add(new Vector3(0.08 * r * Math.sin(v * 5.5), 0, 0)); return [0, 0.33, 0.67, 1].map((e) => c.clone().addScaledVector(a1.clone().sub(a0), (e - 0.5) * h2)); }), { thick: r * 0.022, even: 0, skin: () => s, press: false });
      },
    },
    {
      id: 'meerkat-signal', label: 'Signal flag', about: 'Held up: eagle. Held down: snake. Waved about: it is so nice of you to come.', slot: 'tail',
      channels: { wood: { kind: 'leather', color: '#c89a5e' }, tie: { kind: 'braid', color: '#8a4a34' }, red: { kind: 'cloth', color: '#d23c32' }, yellow: { kind: 'cloth', color: '#f3c53d' }, brass: { kind: 'metal', color: '#c9a04a' } },
      build(k) {
        const t = k.tail(0.8), s = t.skin, H = 0.17, W = 0.105, up = UP.clone().addScaledVector(t.d, -0.25 * t.d.y).normalize(), o = t.p.clone().add(new Vector3(t.r + 0.004, 0, 0)), P = (y: number) => o.clone().addScaledVector(up, y * H), back = t.d.clone().addScaledVector(up, -t.d.dot(up)).normalize();
        // a stick bound to the tail with string, a knob on it, and the cloth in two halves, corner to corner
        k.cord('wood', [P(-0.1), P(0.5), P(1.06)], 0.0042, s, { cols: 7 });
        k.bead('brass', P(1.08), 0.0078, s, { rows: 7, cols: 10 });
        for (const e of [-0.013, -0.004, 0.005, 0.014]) k.strap('tie', t.p.clone().addScaledVector(t.d, e), t.d, { wide: 0.0066, thick: 0.0034, round: true, of: t.of, skin: () => s, cols: 14, off: (p) => (p.x > t.p.x + t.r * 0.6 ? 0.008 : 0.001) });
        const N = 9, at = (u: number, v: number) => P(lerp(0.36, 1, v)).addScaledVector(back, u * W).add(new Vector3(0.011 * Math.sin(u * 6.2 + v * 0.8) * Math.min(1, u * 3), -0.012 * u * u, 0));
        for (const [ch, half] of [['red', 0], ['yellow', 1]] as const) k.cloth(ch, Array.from({ length: N }, (_, j) => { const v = j / (N - 1), c = Math.min(0.985, Math.max(0.015, 1 - v)); return [0, 0.2, 0.4, 0.6, 0.8, 1].map((f) => at(half ? lerp(c, 1, f) : lerp(0, c, f), v)); }), { thick: 0.0028, even: 0, skin: () => s, press: false });
        for (const v of [0.04, 0.96]) hoop(k, 'brass', frameAt(at(0.0, v), up), 0.0062, 0.0014, s);
      },
    },
  ],
});

