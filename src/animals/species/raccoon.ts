import { carried, down, HUNTING, QUADRUPED } from '../clips/quadruped';
import { stride } from '../gait';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import { Matrix4, Vector3 } from 'three';
import { sweep } from '../../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { v3 } from '../kit';
import { backLine } from '../wear';
import { cells, edge, noise, strokes } from '../paint';
import type { QuadJoints, V3, YZ } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits } from '../types';
import { band, body, bones, build, claws, clip, combed, crown, CURLED, Face, faceParts, fingers, frameAt, fringe, fur, grip, hands, hoop, jag, JUMP, lipLine, Make, Now, pad, plate, PROWL_CHANNELS, reach, remember, SCARED, shell, showing, SITTING, sleeves, sliders, squat, standing, tufts, turned, UP, upright } from '../prowlers';

/** A raccoon's bones as it stands: low before and high behind, on whole soles. One unit is 75 cm. */
const JOINTS: QuadJoints = {
  body: [0.33, 0], loin: [0.358, -0.1], hips: [0.338, -0.205], chest: [0.302, 0.1],
  neck: [[0.312, 0.175], [0.326, 0.208]], head: [0.338, 0.24], jaw: [0.331, 0.276], tail: [],
  fore: { x: 0.082, foot: 0.076, blade: [0.385, 0.13], shoulder: [0.255, 0.2], elbow: [0.172, 0.122], wrist: [0.052, 0.142], ball: [0.018, 0.17] },
  hind: { x: 0.084, foot: 0.092, hip: [0.29, -0.215], knee: [0.172, -0.125], hock: [0.052, -0.262], ball: [0.018, -0.188] },
};
/** Tails as they are carried: trailing behind, or up like a flagpole with its end bent over. */
const TAILS: Record<string, YZ[]> = {
  trailing: [[0.33, -0.3], [0.285, -0.375], [0.235, -0.45], [0.2, -0.53], [0.183, -0.615], [0.185, -0.7], [0.2, -0.775]],
  up: [[0.36, -0.295], [0.43, -0.345], [0.515, -0.37], [0.605, -0.375], [0.695, -0.37], [0.78, -0.35], [0.85, -0.31]],
};
const LEAN: Face = {
  skull: [0.075, 0.053, 0.067], at: [0.044, 0.038], cheek: { at: [0.052, 0.014, 0.034], r: [0.043, 0.039, 0.04] }, brow: 1, base: 0.083, long: 0.068,
  muzzle: [[-0.32, 0.027, 0.05, 0.034, 0.036], [0.24, 0.02, 0.035, 0.026, 0.027], [0.7, 0.0145, 0.0235, 0.0195, 0.0205], [1, 0.0135, 0.0175, 0.0155, 0.0165]],
  jaw: [[-0.7, -0.006, 0.037, 0.02], [0.3, -0.0125, 0.022, 0.0135], [0.84, -0.0135, 0.0125, 0.01]], lips: [-0.06, -0.001, -0.006],
  eye: [0.0345, 0.049, 0.0945], eyeR: 0.0142, dir: [0.5, 0.04, 1], lid: 16, slant: -6,
  ear: { at: [0.055, 0.078, 0.012], way: [0.46, 0.88, -0.12], len: 0.048, wide: 0.032, face: [0.42, 0, 1] }, nose: [0.0195, 0.0145, 0.003],
};
/** A raccoon's pointed face, a red panda's round one, a coati's long snout, a raccoon dog's between a fox's and a badger's. */
const FACES: Record<string, Face> = {
  raccoon: LEAN,
  panda: {
    ...LEAN, skull: [0.077, 0.056, 0.067], at: [0.047, 0.038], cheek: { at: [0.049, 0.016, 0.036], r: [0.042, 0.041, 0.04] }, base: 0.08, long: 0.062,
    muzzle: [[-0.3, 0.025, 0.047, 0.03, 0.036], [0.3, 0.018, 0.034, 0.025, 0.028], [0.75, 0.0135, 0.0255, 0.0205, 0.022], [1, 0.013, 0.02, 0.0165, 0.018]],
    jaw: [[-0.8, -0.008, 0.039, 0.02], [0.25, -0.0135, 0.025, 0.014], [0.82, -0.0145, 0.0155, 0.011]], eye: [0.0365, 0.049, 0.0905], eyeR: 0.0145, slant: 6, lid: 10,
    ear: { at: [0.054, 0.08, 0.012], way: [0.5, 0.86, -0.1], len: 0.074, wide: 0.041, face: [0.4, 0, 1], tip: 0.35 }, nose: [0.0195, 0.0145, 0.003],
  },
  coati: {
    ...LEAN, skull: [0.059, 0.047, 0.068], at: [0.043, 0.036], cheek: { at: [0.034, 0.014, 0.04], r: [0.029, 0.032, 0.036] }, brow: 0.8, base: 0.08, long: 0.15,
    muzzle: [[-0.16, 0.027, 0.04, 0.029, 0.032], [0.25, 0.02, 0.027, 0.0215, 0.024], [0.62, 0.0165, 0.018, 0.0155, 0.018], [0.88, 0.0225, 0.0135, 0.0125, 0.0155], [1, 0.0285, 0.0135, 0.0125, 0.0145]],
    jaw: [[-0.4, -0.006, 0.031, 0.019], [0.25, -0.0125, 0.019, 0.0125], [0.68, -0.0115, 0.0105, 0.0085]], lips: [0, -0.001, -0.002],
    eye: [0.0315, 0.049, 0.09], eyeR: 0.0128, dir: [0.75, 0.05, 1], ear: { at: [0.04, 0.072, 0.008], way: [0.6, 0.78, -0.2], len: 0.04, wide: 0.027, face: [0.6, 0, 1] }, nose: [0.034, 0.0135, 0.002],
  },
  tanuki: {
    ...LEAN, skull: [0.074, 0.053, 0.067], cheek: { at: [0.049, 0.012, 0.034], r: [0.042, 0.04, 0.041] }, long: 0.075,
    muzzle: [[-0.3, 0.026, 0.045, 0.031, 0.035], [0.3, 0.019, 0.0305, 0.0235, 0.026], [0.72, 0.0145, 0.0215, 0.0185, 0.02], [1, 0.0135, 0.0165, 0.015, 0.0165]],
    eye: [0.035, 0.05, 0.0925], ear: { at: [0.049, 0.078, 0.016], way: [0.42, 0.9, -0.1], len: 0.049, wide: 0.032, face: [0.4, 0, 1] },
  },
};
const MAKE: Make = { joints: (t) => ({ ...JOINTS, tail: TAILS[t.options.tail] ?? TAILS.trailing }), face: (t) => FACES[t.options.face] ?? LEAN, big: 1.36, root: 0.096 };
const made = (t: Traits) => build(t, MAKE), brush = (t: Traits) => (t.body.brush ?? 1) * (0.5 + 0.5 * (t.body.fur ?? 1));

// ---- its own ways ------------------------------------------------------------------------------------------------------------------------------------
/** The burglar's stoop: up on its toes with the knees bent. */
const stooped = (p: APose, k: number): APose => p.ears({ back: 16 * k });
const CLIPS: Record<string, AnimalClip | null> = {
  ...HUNTING,
  ...standing('Stand up and look'),
  ...SITTING,
  ...CURLED,
  Jump: JUMP,
  Scared: SCARED,
  // (on its way down a long snout would be in the ground before the head is level with it)
  ...Object.fromEntries((['EatStart', 'EatEnd'] as const).map((n) => [n, { ...QUADRUPED[n], fn: (p: APose, t: number, u: number, a: ClipContext) => { QUADRUPED[n].fn(p, t, u, a); const m = p.muzzle; if (m) m.y += 1.1 * m.k * (1 - m.k); } }])),
  Call: clip('Chitter', 'voice', 1.7, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.08, 0.3, 1.25, 1.6), r = hold(t, 0.22, 0.32, 1.1, 1.3);
    p.y -= 0.05 * k;
    p.neck({ up: 6 * k, left: 8 * k * wave(t * 0.9) }).head({ up: 9 * k, tilt: 9 * k * wave(t * 0.9 + 0.2) });
    // a purr with a hammer in it
    p.jaw(r * (11 + 7 * wave(t * 7)));
    p.spine({ arch: 5 * k + 1.5 * r * wave(t * 7) });
    p.ears({ back: 18 * k });
    p.tail({ up: 14 * k, wave: 7 * k, at: t * 1.5 });
    p.blink(0.3 * k);
  }, { marks: { call: 0.3 } }),
  RummageBin: clip('Rummage in a bin', 'tricks', 4, true, (p, t, _u, a) => {
    carried(p, a);
    // head and shoulders over the rim, both hands at work in there; then up it comes to see whether anybody heard
    const up = hold(t, 2.45, 2.65, 3.4, 3.7), dn = 1 - up, l = keys(t, [[2.6, 0], [2.8, 34], [3.0, 32], [3.2, -34], [3.4, -30], [3.65, 0]]), r = wave(t * 2.25);
    p.neck({ left: 6 * dn * r + l * 0.5, up: 10 * up }).head({ left: 5 * dn * r + l * 0.5, tilt: 7 * dn * r });
    upright(p, a, 1, { lean: -30 * dn - 8 * up + 2 * dn * wave(t * 1.5), tip: 24 * dn + 6 * up, ahead: -0.1 });
    p.neck({ up: -22 * dn }).head({ up: -20 * dn });
    p.hips(0, 7 * dn * r);
    hands(p, a, 1, { ahead: 0.5 - 0.06 * up, up: -0.42 + 0.22 * up, apart: 0.24, curl: 10 }, (g) => [0.05 * wave(t * 2.25 + (g > 0 ? 0 : 0.5)) * dn, 0.17 * wave(t * 2.25 + (g > 0 ? 0 : 0.5)) * dn, 0.1 * wave(t * 2.25 + (g > 0 ? 0.25 : 0.75)) * dn]);
    grip(p, 40 + 24 * r * dn);
    p.tail({ up: 10 * dn, wave: 9, at: t * 1.5 });
    p.ears({ back: 14 * dn - 14 * up });
    p.blink(blinks(t, 0.7, 2.5, 3.1));
  }),
  WashFood: clip('Wash its food', 'tricks', 3.2, true, (p, t, u, a) => {
    carried(p, a);
    // both hands turn the morsel over and over under water; it feels what it has got and looks elsewhere, and then it tastes
    const eat = hold(t, 2.2, 2.45, 2.75, 3.05), w = 1 - eat, r = t * 2.5;
    p.neck({ left: 14 * w * wave(u) }).head({ left: 9 * w * wave(u), tilt: 8 * w * wave(u + 0.1), up: -8 * w - 12 * eat });
    squat(p, a, 1, 46 + 8 * eat);
    hands(p, a, 1, { ahead: lerp(0.62, 0.52, eat), up: lerp(-0.66, 0.06, eat), apart: 0.1, curl: lerp(20, 60, eat), splay: 20 }, (g) => [0.03 * w * wave(r + 0.25), 0.05 * w * wave(r) * g, 0.09 * w * wave(r + 0.25) * g]);
    grip(p, 58 + 14 * wave(r) * w);
    p.jaw(eat * (8 + 7 * wave(t * 5)));
    p.tail({ sweep: 40, wave: 3, at: u });
    p.ears({ turn: 16 * hold(t, 0.6, 0.8, 1.4, 1.6) }, 'L');
    p.blink(Math.max(0.35 * w, blinks(t, 1.2, 2.1)));
  }),
  RubHands: clip('Rub its hands', 'tricks', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    const r = t * 2.5, l = wave(u);
    p.neck({ left: 12 * l }).head({ left: 10 * l, tilt: -8 * l, up: -6 });
    upright(p, a, 1, { lean: -10 + 1.5 * wave(u * 2), crouch: 0.45 + 0.05 * wave(u * 2) });
    p.spine({ arch: 8 });
    hands(p, a, 1, { ahead: 0.42, up: -0.12, apart: 0.075, curl: 56, splay: 26 }, (g) => [0, 0.07 * wave(r) * g, 0.03 * wave(r) * g]);
    grip(p, 10);
    p.turn('LeftPaw', 0, 0, -34).turn('RightPaw', 0, 0, 34);
    p.tail({ up: 6, wave: 10, at: u * 2 });
    p.ears({ back: 10 });
    p.blink(Math.max(0.42, blinks(t, 1.1)));
  }),
  Climb: clip('Climb', 'tricks', 1.5, true, (p, _t, u, a) => {
    carried(p, a);
    // flat against the trunk of a tree: a hand and the other foot, and then the other two
    p.up += 84;
    p.neck({ up: -34, left: 9 * wave(u) }).head({ up: -16, left: 6 * wave(u) });
    p.spine({ left: 9 * wave(u + 0.25), arch: 4 + 3 * wave(u * 2) });
    p.y += 1.25 + 0.05 * wave(u * 2 + 0.1);
    p.z -= 0.1;
    const now = new Now(p, a), c = now.at('Body'), wall = c.z + 0.64 * a.L;
    for (const [id, at] of [['FL', 0], ['HR', 0.02], ['FR', 0.5], ['HL', 0.52]] as const) {
      // on the bark a foot goes down as fast as the body goes up, and lets go for a moment to reach
      const v = (u + at) % 1, grab = v < 0.62 ? lerp(1, -1, v / 0.62) : -Math.cos(((v - 0.62) / 0.38) * Math.PI), off = v < 0.62 ? 0 : Math.sin(((v - 0.62) / 0.38) * Math.PI), g = id[1] === 'L' ? 1 : -1, j = now.at((g > 0 ? 'Left' : 'Right') + (id[0] === 'F' ? 'UpperArm' : 'Thigh')), fore = id[0] === 'F';
      j.x += g * (fore ? 0.2 : 0.42) * a.L;
      j.y += (fore ? 0.42 + 0.26 * grab : -0.4 + 0.26 * grab) * a.L;
      j.z = wall - (0.16 * off + (fore ? 0 : 0.05)) * a.L;
      reach(p, a, id, j, 1, { curl: fore ? 8 : -24, splay: fore ? 34 : 40 });
    }
    grip(p, 26);
    p.tail({ up: 40, wave: 9, at: u });
    p.ears({ back: 10 });
  }),
  SneakOff: clip('Make off with the loot', 'tricks', 'tiptoe', true, (p, _t, u, a) => {
    carried(p, a);
    // on two legs, on tiptoe, one hand at the sack's neck over the shoulder; every other step a look behind
    stride(p, a.gaits.tiptoe, u);
    const l = hold(u, 0.52, 0.6, 0.78, 0.9);
    p.neck({ left: 30 * l }).head({ left: 34 * l, up: 4 * l });
    upright(p, a, 1, { lean: -16, crouch: 0.34, tip: 14 });
    p.spine({ arch: 8 });
    hands(p, a, 1, { ahead: 0.3, up: -0.05, apart: 0.2, curl: 60 }, (g) => (g > 0 ? [0.1, 0.26, -0.1] : [0.02, -0.16 + 0.03 * wave(u * 2), 0.12]));
    grip(p, 96, 'Left');
    grip(p, 30, 'Right');
    stooped(p, 1);
    p.tail({ up: 4, wave: 9, at: u });
    p.blink(hold(u, 0.4, 0.46, 0.48, 0.56));
  }),
  HandsUp: clip('Make itself big', 'tricks', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    // up on its hind legs with both arms in the air: as terrible as it gets
    const j = hold(t, 0.9, 1.0, 1.05, 1.25) + hold(t, 1.35, 1.45, 1.5, 1.7);
    p.neck({ left: 4 * wave(u) }).head({ up: 6 * j - 3, left: 5 * wave(u) });
    p.x += 0.05 * wave(u);
    upright(p, a, 1, { lean: 4 * j + 2 * wave(u * 2), crouch: 0.12 });
    hands(p, a, 1, { ahead: 0.34, up: 0.52, apart: 0.52, curl: 20, splay: 0 }, (g) => [0.03 * wave(u * 2) * g, 0.1 * j + 0.03 * wave(u * 2), 0.14 * j]);
    grip(p, -16);
    p.jaw(5 + 17 * j);
    p.ears({ back: 8 + 14 * j });
    p.tail({ up: 26, wave: 5, at: u });
    p.blink(blinks(t, 0.5, 1.95));
  }),
  PlayDead: clip('Play dead', 'tricks', 6, false, (p, t, _u, a) => {
    carried(p, a);
    // stiff as a board, over it goes; then a leg twitches, an eye opens, and up it gets as if nothing had been
    const k = keys(t, [[0.25, 0], [1, 1.03], [1.15, 0.99], [1.3, 1], [4.7, 1], [5.6, 0]]), look = hold(t, 3.1, 3.3, 4.4, 4.7);
    p.y += 0.05 * hold(t, 0.1, 0.25, 0.3, 0.5);
    down(p, Math.max(0, k));
    p.neck({ up: 14 * hold(t, 0.1, 0.4, 0.5, 0.9) - 14 * ramp(t, 0.8, 1.4) * (1 - ramp(t, 4.4, 5.2)) + 16 * look }).head({ up: 9 * look, left: 10 * look * wave((t - 3.1) * 0.9) });
    p.jaw(13 * hold(t, 0.8, 1.1, 2.9, 3.2));
    p.turn('Tongue', 8 * hold(t, 0.9, 1.2, 2.9, 3.2));
    p.turn('LeftFoot', 16 * hold(t, 2.2, 2.26, 2.3, 2.5));
    p.tail({ wave: 6 * look, at: t });
    p.ears({ back: 12 * k, turn: 20 * look });
    p.blink(Math.max(ramp(t, 0.5, 0.8) * (1 - ramp(t, 3.05, 3.2)), blinks(t, 3.8), hold(t, 4.5, 4.6, 4.7, 4.9)));
  }, { into: 'Idle', marks: { fall: 0.95 } }),
};

registerSpecies({
  id: 'raccoon',
  label: 'Raccoon',
  about: 'A burglar by its mask and by its trade, with a ringed tail and hands that open anything. With its kin and those who are taken for it.',
  group: 'forest',
  plan: 'quadruped',
  scale: 0.75,
  sliders: sliders(),
  options: { face: { label: 'Face', values: ['raccoon', 'panda', 'coati', 'tanuki'] }, tail: { label: 'Tail', values: ['trailing', 'up'] } },
  patterns: ['masked', 'panda', 'coati', 'tanuki', 'plain'],
  colors: { coat: '#8f8a83', dark: '#2b2624', light: '#efe8da', tan: '#a68a68', eyes: '#6a3f1c', nose: '#1d1817', earIn: '#5b4c46', mouth: '#53222a', paws: '#3a312e', claws: '#1f1a18', whisker: '#f4efe4' },
  breeds: {
    raccoon: { label: 'Raccoon', about: 'The one with the mask that knows how your bin opens.' },
    panda: { label: 'Red panda', about: 'Rust above and black below, with a striped tail as long as itself and a face like a cream cake.', size: 0.92, body: { legs: 0.94, bulk: 1.04, tail: 1.12, brush: 1.05, ears: 1.05, fur: 1.15, claws: 0.8 }, options: { face: 'panda' }, pattern: 'panda', colors: { coat: '#c4562a', dark: '#2a1c18', light: '#f6ecda', tan: '#dc9a5c', eyes: '#4a2a18', earIn: '#3a2620', paws: '#261a17' } },
    coati: { label: 'Coati', about: 'A nose on legs, with a banded tail held up like a flag so that the others find it in the grass.', size: 1, body: { legs: 1.05, bulk: 0.86, trunk: 1.04, neck: 1.1, tail: 1.15, brush: 0.55, fur: 0.55, claws: 1.5, cheeks: 0.9 }, options: { face: 'coati', tail: 'up' }, manner: { graze: 34 }, pattern: 'coati', colors: { coat: '#8a5a36', dark: '#36241b', light: '#eadcc2', tan: '#c08a55', eyes: '#3d2415', earIn: '#c9a184', paws: '#33251f' } },
    tanuki: { label: 'Raccoon dog', about: 'Round as a kettle in its winter coat. It is a dog, and no raccoon at all.', size: 0.95, body: { legs: 0.8, bulk: 1.22, trunk: 0.94, cheeks: 1.3, tail: 0.68, brush: 1.35, fur: 1.55, neck: 0.8 }, options: { face: 'tanuki' }, pattern: 'tanuki', colors: { coat: '#a58560', dark: '#33271f', light: '#e9dcc4', tan: '#c6a477', eyes: '#5a3518', earIn: '#4a3a31', paws: '#2b211d' } },
    albino: { label: 'Albino', about: 'White from the nose to the tail, with the ghost of a mask.', body: { fur: 1.1 }, pattern: 'plain', colors: { coat: '#f1ebe0', dark: '#cbbfb0', light: '#ffffff', tan: '#e6dac8', eyes: '#c2414a', nose: '#d98a8c', earIn: '#e8b9b0', paws: '#e2a9a2', claws: '#e8d9c8' } },
    kit: { label: 'Kit', about: 'All head, belly and paws; it has been in the bin already.', size: 0.5, body: { legs: 0.78, trunk: 0.8, bulk: 1.08, neck: 0.72, head: 1.42, muzzle: 0.72, cheeks: 1.12, ears: 1.05, eyes: 1.3, paws: 1.15, tail: 0.66, brush: 0.85, fur: 0.85, claws: 0.6 }, colors: { coat: '#96908a', tan: '#b09a7c' } },
  },
  jawOpen: 9,
  lidShut: 100,
  channels: PROWL_CHANNELS,
  manner: { neck: 0, head: -4, tail: 0, tailRun: 14, wag: 5, wagRate: 0.4, graze: 58, low: true, tempo: 1.1 },
  gaits: { walk: { roll: 3.2, bend: 7 }, trot: { time: 0.95, stride: 2, flex: [60, 20], curl: 46 }, slink: { time: 0.9, stride: 1.7, ahead: [0.05, -0.12], carry: -0.23 }, canter: { time: 0.85, stride: 2.6, flex: [60, 24], curl: 46, arch: { much: 12, at: 0 } }, gallop: { time: 0.74, stride: 3.6, flex: [55, 30], curl: 50, arch: { much: 24, at: 0.93 } }, tiptoe: { time: 1.7, stride: 1.1, down: 0.6, beats: { HL: 0, HR: 0.5, FL: 0.25, FR: 0.75 }, lift: [0, 0.24], flex: [0, 14], curl: 24, tip: 24, bob: { much: 0.035, times: 2, at: 0.3 }, sway: 0.05, roll: 3, bend: 4, nod: { much: 0, times: 1, at: 0 } } },
  clips: CLIPS,

  skeleton: (t) => bones(made(t)),
  flesh(k) {
    const m = made(k.traits), F = k.b('fur'), br = k.b('brush'), up = k.opt('tail') === 'up';
    body(k, m, {
      bands: [['Hips', -0.096, 0.03, 0.085, 0.06], ['Hips', -0.02, 0.105, 0.13, 0.118], ['Loin', 0, 0.115, 0.175, 0.13], ['Body', 0.02, 0.108, 0.175, 0.126], ['Chest', 0.03, 0.098, 0.15, 0.108], ['Chest', 0.115, 0.052, 0.095, 0.074]],
      neck: [[0.076, 0.07, 0.082], [0.068, 0.062, 0.07], [0.058, 0.05, 0.052]], fat: 0.012 * F, leg: 1, muscle: 1, paw: k.b('paws'), hands: true,
      tail: (f) => (up ? lerp(0.03, 0.011, f) * (0.6 + 0.7 * br) : (0.02 + 0.045 * br * Math.pow(Math.sin(Math.PI * clamp(0.1 + 0.82 * f, 0, 1)), 0.6)) * (0.75 + 0.25 * F)) * (f > 0.99 ? 0.55 : 1),
    });
  },

  paint(p, c, t) {
    const m = made(t), pat = t.pattern, [, hy, hz] = m.h(0, 0, 0), hs = m.hs, X = Math.abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs, { q } = m;
    const fore = p.part === 'foreleg', hind = p.part === 'hindleg', leg = fore || hind, paw = p.part === 'paw', muz = p.part === 'muzzle' || p.part === 'jaw', face = p.part === 'head' || p.part === 'cheek' || muz, tail = p.part === 'tail';
    const n = noise(p.x, p.y, p.z, 0.045, t.seed) - 0.5, j1 = face ? 0 : jag(p, 0.06, t.seed), ring = fringe(p, 9, t.seed), far = (Z - m.F.base) / m.long;
    const down = leg ? 1 - p.y / (fore ? q.fore.elbow[0] : q.hind.knee[0]) : 0, at = (x: number, y: number, z: number): [number, number, number] => [x * hs, hy + y * hs, hz + z * hs], line = (...l: [number, number, number][]) => p.from(l.map((a) => at(...a)), true) / hs;
    // (a lock of the brush has the colour of the ring it ends in)
    const s = p.on === 'brush' ? Math.min(1, p.s + showing(m, brush(t))) : p.s, E = m.F.eye, C = m.F.cheek, under = p.part === 'trunk' || p.part === 'neck' ? p.under(-38 + 24 * j1, 8) : 0;
    p.set(c.coat);
    // the bands of a tail: `many` of them, dark ones `wide`, the tip dark
    const bands = (many: number, wide: number) => { const v = (1 - s) * many + (p.on === 'brush' ? 0 : 0.16 * ring), i = v - Math.floor(v); return Math.max(edge(i, 1 - wide, 0.05) * (1 - edge(i, 0.985, 0.03)), 1 - edge(v, 0.72, 0.05)); };
    if (pat === 'masked' || pat === 'plain') {
      const ghost = pat === 'plain' ? 0.6 : 1, grey = strokes(p, 0.034, 0.0095, 0.7, 3);
      if (tail) p.mix(c.tan, 0.35).mix(c.light, 0.5 * (1 - bands(5.6, 0.5))).mix(c.dark, ghost * bands(5.6, 0.5));
      else if (!face) {
        p.mix(c.light, 0.42 * grey).mix(c.dark, ghost * 0.45 * edge(p.round + 30 * j1, 52, 10) * (leg ? 0 : 1)).mix(c.tan, 0.4 * edge(n, 0.05, 0.05) * (leg ? 0.4 : 1)).mix(c.light, 0.65 * under);
        if (leg) p.mix(c.dark, ghost * 0.7 * edge(down + 0.16 * ring, fore ? 0.35 : 0.5, 0.05));
        if (paw) p.mix(c.paws, 0.92);
      } else {
        // a white brow over a black mask, a dark line down the nose, white lips
        const mask = Math.max(1 - edge(line([E[0] - 0.012, E[1] - 0.006, E[2] + 0.012], [E[0] + 0.004, E[1] - 0.004, E[2]], [C.at[0] + 0.02, C.at[1] + 0.012, C.at[2] + 0.022]) - 0.011 * edge(Y, E[1] - 0.004, 0.03) * 0 + 0.002 * ring, 0.0225, 0.003), 1 - edge(line([C.at[0] + 0.016, C.at[1] + 0.014, C.at[2] + 0.026], [C.at[0] + 0.034, C.at[1] - 0.012, C.at[2] - 0.004]), 0.018, 0.003));
        const brow = 1 - edge(line([0.017, E[1] + 0.028, E[2] + 0.006], [E[0] + 0.004, E[1] + 0.033, E[2] - 0.012], [C.at[0] + 0.032, E[1] + 0.012, C.at[2] + 0.012], [C.at[0] + 0.042, C.at[1] - 0.004, C.at[2] - 0.014]) + 0.0025 * ring, 0.0135, 0.003);
        const nose = (1 - edge(X, 0.0085 + 0.012 * edge(Y, 0.075, 0.05) * edge(-Z, -0.1, 0.05), 0.003)) * edge(p.ny + p.nz * 0.4, 0.3, 0.1);
        p.mix(c.light, 0.35 * grey).mix(c.dark, 0.3 * edge(Y, 0.09, 0.015)).mix(c.light, muz ? 1 : Math.max(1 - edge(Y + 0.25 * X, 0.012, 0.005), 0)).mix(c.light, brow).mix(c.dark, ghost * mask).mix(c.dark, ghost * 0.85 * nose);
      }
      if (p.on === 'ear') p.set(c.coat).mix(c.dark, 0.6 * ghost).mix(c.light, edge(p.y - (hy + hs * (m.F.ear.at[1] + m.F.ear.len * t.body.ears * 0.62)), 0, 0.006));
    } else if (pat === 'panda') {
      if (tail) p.mix(c.tan, 1 - bands(9.5, 0.55)).mix(c.dark, 1 - edge((1 - s) * 9.5, 0.55, 0.1));
      else if (!face) p.mix(c.tan, 0.45 * edge(p.round + 26 * j1, 48, 8) * (leg ? 0 : 1)).mix(c.dark, Math.max(leg ? edge(down + 0.14 * ring, -0.28, 0.04) : paw ? 1 : 0, leg ? 0 : p.under(-12 + 26 * j1, 6)));
      else {
        // cream over the eyes, on the cheeks and round the mouth, and a rust tear from the eye to the jaw
        const tear = 1 - edge(line([E[0], E[1] - 0.012, E[2] + 0.006], [E[0] + 0.004, 0.02, E[2] - 0.004], [E[0] + 0.012, -0.012, C.at[2] + 0.03]) + 0.002 * ring, 0.0125, 0.003), spot = 1 - edge(Math.hypot((X - E[0] + 0.004) * 0.8, (Y - E[1] - 0.031) * 1.35), 0.0145, 0.004), cheek = edge(X - 0.35 * Math.abs(Y - 0.012), 0.047, 0.004) * (1 - edge(Y, 0.05, 0.006)) * edge(Z, -0.012, 0.01);
        p.mix(c.tan, 0.35 * (1 - edge(X, 0.016, 0.006)) * edge(Y, 0.03, 0.01)).mix(c.light, Math.max(spot, cheek, muz ? 1 - 0.8 * edge(p.ny, 0.8, 0.1) * (1 - edge(far, 0.55, 0.1)) : 0)).mix(c.coat, tear * (muz ? 0.6 : 1)).mix(c.dark, 0.75 * edge(-Y, 0.012, 0.004) * (1 - edge(far, 0.1, 0.1)));
      }
      if (p.on === 'ear') p.set(c.light);
    } else if (pat === 'coati') {
      if (tail) p.mix(c.tan, 0.75 * (1 - bands(8, 0.5))).mix(c.dark, 0.85 * bands(8, 0.5));
      else if (!face) p.mix(c.dark, 0.4 * edge(p.round + 30 * j1, 44, 10) * (leg ? 0 : 1)).mix(c.tan, 0.7 * under).mix(c.dark, leg ? 0.8 * edge(down + 0.16 * ring, 0.25, 0.05) : 0).mix(c.light, p.part === 'neck' ? 0.7 * p.under(-30 + 20 * j1, 8) : 0);
      else {
        // spots of white over, behind and under the eye, a dark snout with pale lips
        const dot = (x: number, y: number, r: number) => 1 - edge(Math.hypot(X - E[0] - x, Y - E[1] - y), r, 0.003);
        p.mix(c.dark, muz ? 0.75 * edge(far, 0.15, 0.1) : 0.35 * edge(Y, 0.055, 0.02)).mix(c.dark, 0.6 * (1 - edge(line([E[0] - 0.01, E[1], E[2] + 0.01], [E[0] + 0.012, E[1] + 0.002, E[2] - 0.02]), 0.018, 0.004))).mix(c.light, Math.max(dot(-0.004, 0.0245, 0.0085), dot(0.022, -0.012, 0.0085), dot(-0.001, -0.026, 0.008), p.part === 'jaw' || Y < 0.004 ? 1 : 0));
      }
      if (p.on === 'ear') p.set(c.dark).mix(c.light, edge(p.y - (hy + hs * (m.F.ear.at[1] + m.F.ear.len * t.body.ears * 0.45)), 0, 0.006));
    } else {
      const pen = strokes(p, 0.045, 0.012, 0.6, 3);
      if (tail) p.mix(c.dark, 0.55 * pen).mix(c.dark, Math.max(edge(p.round + 26 * j1, 35, 8) * 0.8, edge(s + 0.1 * ring, 0.66, 0.03)));
      else if (!face) {
        // black over the shoulders, along the back and down the legs
        const back = Math.max(edge(p.round + 26 * j1, 58, 6), (1 - edge(Math.abs(p.z - q.fore.blade[1] + 0.01 + 0.03 * j1), 0.045, 0.01)) * edge(p.round, 5, 10));
        p.mix(c.light, 0.35 * pen).mix(c.dark, leg ? edge(down + 0.16 * ring, -0.2, 0.04) : paw ? 1 : 0.85 * back).mix(c.tan, 0.8 * under).mix(c.dark, p.part === 'neck' ? 0.85 * p.under(-25 + 22 * j1, 8) : 0);
      } else {
        const mask = 1 - edge(line([E[0] - 0.006, E[1] - 0.008, E[2] + 0.004], [E[0] + 0.008, E[1] - 0.016, E[2] - 0.006], [C.at[0] + 0.016, C.at[1] + 0.004, C.at[2] + 0.024], [C.at[0] + 0.018, C.at[1] - 0.02, C.at[2] + 0.004]) + 0.003 * ring, 0.0225, 0.003);
        p.mix(c.light, muz ? 0.9 : 0.75 * edge(Y, E[1] + 0.006, 0.01) * (1 - edge(Z, 0.1, 0.02) * 0)).mix(c.coat, 0.55 * edge(Y, 0.085, 0.008)).mix(c.light, 0.6 * edge(X, 0.066, 0.005)).mix(c.dark, mask).mix(c.dark, p.part === 'jaw' ? 0.6 * (1 - edge(far, 0.2, 0.2)) : 0);
      }
      if (p.on === 'ear') p.set(c.dark);
    }
    if (p.on === 'earIn') p.set(c.earIn);
    if (p.on === 'tuft') p.set(c.light);
    if (paw && p.ny < -0.5) p.set(c.paws);
    if (face && !p.on) {
      const d = lipLine(p, m);
      if (p.cut === null) p.mix(c.nose, 0.9 * (1 - edge(d, 0.0026, 0.0016)));
      if (muz && far > 0.3 && far < 0.85 && Math.abs(Y - 0.0085) < 0.012) { const d = cells(p.x, p.y, p.z, 0.0105 * hs, 3, 0.35); if (d.d < 0.16) p.tone(0.5); }
    }
    combed(p, m);
  },
  parts(k) {
    const m = made(k.traits), F = k.b('fur'), up = k.opt('tail') === 'up';
    faceParts(k, m, { pupil: 0.6 });
    tufts(k, m, 'tuft');
    fingers(k, k.b('paws'));
    claws(k, k.b('paws'), 0.016 * k.b('claws'), { hands: true });
    fur(k, m, { fur: F, tail: up ? 0 : brush(k.traits), cheeks: k.opt('face') === 'coati' ? 0.35 : 1 });
    remember(k);
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] - 0.01 && y > k.j('Head')[1] - 0.09 ? 2 : 1),
  wear: [
    {
      id: 'raccoon-jersey', label: 'Striped jersey', about: 'Black and white hoops, long in the sleeve: worn by those who wish to be recognised from afar.', slot: 'body',
      channels: { dark: { kind: 'knit', color: '#26262b' }, pale: { kind: 'knit', color: '#ece6d8' } }, for: ['raccoon', 'badger'],
      build(k) {
        const g = k.need('girth').r, t = g * 0.055, n1 = k.j('Neck1'), rows = 24, s = shell(k, [...backLine(k, 0.1, 0.98, 6), [0, n1[1] - 0.004, n1[2] + 0.004]], { thick: t, rows, most: 0.045 });
        for (let i = 0; i < rows; i += 3) band(k, (i / 3) % 2 ? 'pale' : 'dark', s, [i, i + 3], { lift: 0 });
        // ribbed at both ends
        for (const [i, w] of [[0, 1.1], [rows, 1.7]] as const) for (const e of [0, 1]) sweep(k.sink('dark'), s.grid[i].map((p, j) => p.clone().addScaledVector(s.nor[i][j], t * (e * 0.5 - 0.1)).add(new Vector3(0, 0, (i ? 1 : -1) * e * t * 1.3))), t * w * (e ? 0.75 : 1), (_p, f) => s.skin[i][Math.round(f * s.grid[i].length) % s.grid[i].length], { closed: true, cols: 7 });
        sleeves(k, ['pale', 'dark', 'pale', 'dark'], t * 0.9, 0.6, 'dark');
      },
    },
    {
      id: 'raccoon-sack', label: 'Sack of loot', about: 'Patched, tied with a cord and heavier than it was an hour ago. A spoon looks out.', slot: 'back',
      channels: { sack: { kind: 'cloth', color: '#a98a5c' }, patch: { kind: 'check', color: '#8c4a36' }, cord: { kind: 'braid', color: '#5b4630' }, silver: { kind: 'metal', color: '#cdd2d6' } }, for: ['raccoon', 'badger'],
      build(k) {
        const a = k.need('saddle'), r = a.r * 1.5, c = v3(k.flesh.hit([0, k.j('Body')[1], k.j('Body')[2] - r * 0.25], [0, 1, 0], 2, true) ?? a.at), skin = k.on('Body'), m = frameAt(c.clone().add(new Vector3(r * 0.08, r * 0.3, -r * 0.1)), [0.16, 1, -0.1]), lump = (p: Vector3) => 1 + 0.07 * Math.sin(p.x * 5 + p.z * 3) + 0.05 * Math.sin(p.z * 7 + p.y * 4);
        k.press([c, ...[-0.4, 0, 0.4].flatMap((x) => [-0.5, 0, 0.5].map((z) => k.flesh.onto(c.clone().add(new Vector3(x * r, 0, z * r)), true).p))], r * 0.34);
        // it lies on its side: the full end back, the neck drawn together ahead and to the left
        pad(k, 'sack', m, [r * 0.62, r * 0.5, r * 0.78], skin, 0.16, (p) => { const l = lump(p); p.x *= l * (1 - 0.34 * smoothstep(0.1, 1, p.z)); p.y *= l * (1 - 0.28 * smoothstep(0.1, 1, p.z)); if (p.y < -0.55) p.y = lerp(p.y, -0.55, 0.7); });
        const neck = new Vector3(0, r * 0.1, r * 0.78).applyMatrix4(m), d = new Vector3(0.12, 0.42, 1).normalize(), nm = frameAt(neck, d, UP);
        turned(k, 'sack', nm, [[r * 0.34, -r * 0.2], [r * 0.15, r * 0.02], [r * 0.12, r * 0.08], [r * 0.2, r * 0.2], [r * 0.29, r * 0.3], [r * 0.27, r * 0.3], [r * 0.1, r * 0.16]], skin, 20, (p, ang, i) => { const w = 1 + (i > 2 ? 0.16 : 0.07) * Math.sin(ang * 7); p.x *= w; p.z *= w; });
        for (const y of [0.0, 0.055]) hoop(k, 'cord', nm.clone().multiply(new Matrix4().makeTranslation(0, r * y, 0)), r * 0.155, r * 0.034, skin);
        for (const x of [-1, 1]) k.cord('cord', [new Vector3(x * r * 0.15, r * 0.02, 0).applyMatrix4(nm), new Vector3(x * r * 0.27, r * 0.0, r * 0.06).applyMatrix4(nm), new Vector3(x * r * 0.33, -r * 0.2, r * 0.1).applyMatrix4(nm)], r * 0.026, skin, { cols: 6 });
        const pm = m.clone().multiply(new Matrix4().makeRotationZ(-0.85)).multiply(new Matrix4().makeTranslation(0, r * 0.565, -r * 0.18)), square = (e: number) => Math.pow(Math.pow(Math.abs(Math.cos(e)), 6) + Math.pow(Math.abs(Math.sin(e)), 6), -1 / 6) * r * 0.19;
        plate(k, 'patch', pm, square, r * 0.02, skin, { dome: r * 0.05 });
        for (let i = 0; i < 12; i++) { const e = (i / 12) * TAU + 0.1, q = square(e); k.cord('cord', [0.84, 1.14].map((f) => new Vector3(Math.cos(e) * q * f, r * 0.028, Math.sin(e) * q * f).applyMatrix4(pm)), r * 0.013, skin, { cols: 4 }); }
        // the spoon
        const sp = new Vector3(-0.04 * r, r * 0.14, 0).applyMatrix4(nm), up = new Vector3(-0.25, 0.75, 0.75).normalize();
        k.cord('silver', [sp, sp.clone().addScaledVector(up, r * 0.3)], [r * 0.018, r * 0.03], skin, { cols: 6 });
        k.bead('silver', sp.clone().addScaledVector(up, r * 0.4), [r * 0.075, r * 0.115, r * 0.03], skin, { turn: [35, -15, 12], warp: (p) => { if (p.z > 0) p.z *= 0.2; } });
        // what holds it: a cord round the chest
        const st = k.strap('cord', [0, k.j('Chest')[1] - 0.01, k.j('Chest')[2] - r * 0.2], [0.35, 0.1, 1], { wide: r * 0.13, thick: r * 0.06, round: true }), q = st[Math.round(st.length * 0.08)];
        k.cord('cord', [q.p, q.p.clone().lerp(neck, 0.5).add(new Vector3(0, r * 0.06, 0)), neck], r * 0.045, (p) => k.trunkAt(p));
      },
    },
    {
      id: 'raccoon-cap', label: 'Peaked cap', about: 'Tweed, eight panels and a button, pulled down over the brow.', slot: 'head',
      channels: { tweed: { kind: 'check', color: '#6d6a58' }, seam: { kind: 'cloth', color: '#3e3b32' } }, for: ['raccoon', 'badger', 'hedgehog'],
      build(k) {
        const c = crown(k), r = c.r, m = c.at(0, 0.02, 0.1);
        // the crown bulges out over the band and lies forward on the peak
        turned(k, 'tweed', m, [[0.74, -0.26], [0.78, -0.12], [0.98, 0.06], [1.0, 0.2], [0.84, 0.36], [0.5, 0.45], [0.18, 0.475], [0.001, 0.48]].map(([a, b]) => [a * r, b * r] as [number, number]), c.skin, 32, (p, a) => { const f = 1 + 0.045 * Math.abs(Math.cos(a * 4)); p.x *= f; p.z *= f * 1.04; p.y -= 0.2 * Math.max(0, p.z) * (p.y > 0 ? 1 : 0.2); });
        hoop(k, 'seam', m.clone().multiply(new Matrix4().makeTranslation(0, -r * 0.24, 0)), r * 0.76, r * 0.035, c.skin, 1.04);
        for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + TAU / 16; k.cord('seam', [[1.01, 0.12], [0.92, 0.32], [0.6, 0.45], [0.12, 0.5]].map(([q, y]) => { const z = Math.sin(a) * q * r * 1.04; return new Vector3(Math.cos(a) * q * r * 1.0, y * r - 0.2 * Math.max(0, z) + r * 0.004, z).applyMatrix4(m); }), r * 0.017, c.skin, { cols: 4 }); }
        k.bead('seam', new Vector3(0, r * 0.5, 0).applyMatrix4(m), [r * 0.085, r * 0.05, r * 0.085], c.skin, { rows: 6, cols: 10 });
        const brim = m.clone().multiply(new Matrix4().makeTranslation(0, -r * 0.17, r * 0.62)).multiply(new Matrix4().makeRotationX(0.3));
        plate(k, 'tweed', brim, (a) => r * (Math.sin(a) > 0 ? 0.76 : lerp(0.76, 0.26, Math.pow(-Math.sin(a), 0.6))), r * 0.035, c.skin, { wave: (p) => -0.55 * (p.x * p.x) / r, cols: 28 });
      },
    },
    {
      id: 'raccoon-peg', label: 'Clothes peg', about: 'For the nose, in places where one has a nose.', slot: 'face',
      channels: { wood: { kind: 'straw', color: '#d9b77e' }, spring: { kind: 'metal', color: '#aab0b4' } }, for: ['raccoon', 'badger', 'hedgehog'],
      build(k) {
        const m = made(k.traits), hs = m.hs, M = m.F.muzzle, i = M.length - 2, tip = m.h(0, M[i][1] + M[i][3] * 0.55, m.z(lerp(M[i][0], 1, 0.35))), w = M[i][2] * hs * 0.72, L = 0.05 * hs, s = k.on('Head');
        // its two halves stand up from the muzzle, open below and pinched together at the spring
        for (const g of [1, -1]) {
          const at = (x: number, y: number): Vector3 => new Vector3(tip[0] + g * x, tip[1] + y, tip[2] - y * 0.22);
          sweep(k.sink('wood'), [at(w * 1.25, -L * 0.34), at(w * 1.2, L * 0.02), at(w * 0.7, L * 0.32), at(w * 0.3 + 0.005 * hs, L * 0.56), at(w * 0.75, L * 1.05)], (f) => [0.0062 * hs * (f < 0.1 ? 0.8 : 1), 0.0105 * hs], s, { cols: 4, caps: true, up: new Vector3(1, 0, 0) });
        }
        const c = new Vector3(tip[0], tip[1] + L * 0.56, tip[2] - L * 0.12);
        for (const z of [-1, 0, 1]) hoop(k, 'spring', frameAt(c.clone().add(new Vector3(0, 0, z * 0.0036 * hs)), [0, 0.2, 1], UP), 0.0085 * hs, 0.0019 * hs, s);
        for (const g of [1, -1]) k.cord('spring', [c.clone().add(new Vector3(0, 0, g * 0.007 * hs)), c.clone().add(new Vector3(g * w * 0.7, L * 0.16, g * 0.0095 * hs)), c.clone().add(new Vector3(g * w * 0.86, L * 0.1, 0))], 0.0019 * hs, s, { cols: 5 });
      },
    },
    {
      id: 'raccoon-flower', label: 'Flower behind the ear', about: 'A daisy, from the garden with the open gate.', slot: 'head',
      channels: { petal: { kind: 'cloth', color: '#f6f1e6' }, heart: { kind: 'felt', color: '#e8b32d' }, leaf: { kind: 'felt', color: '#5d8a3c' } }, for: ['raccoon', 'badger', 'hedgehog'],
      build(k) {
        const { F, h, hs } = made(k.traits), e = F.ear, q = k.flesh.onto(h(e.at[0] * 0.98, e.at[1] + 0.01, e.at[2] + e.wide * 0.55 + 0.012)), n = new Vector3(0.5, 0.45, 0.75).normalize(), R = 0.029 * hs, m = frameAt(q.p.clone().addScaledVector(n, 0.007 * hs), n, UP), s = k.on('Head');
        for (const [r, f, lift] of [[1, 0, 0], [0.8, 0.5, 0.0035]] as const) for (let i = 0; i < 9; i++) { const a = ((i + f) / 9) * TAU, d = new Vector3(Math.cos(a), 0.16 + lift * 40, Math.sin(a)).transformDirection(m); k.lock(new Vector3(Math.cos(a) * R * 0.2, lift * hs, Math.sin(a) * R * 0.2).applyMatrix4(m), d, { len: R * r, wide: R * 0.26, thick: 0.3, belly: 0.66, droop: 0.1, points: 5, skin: s, sink: 'petal', flat: new Vector3(-Math.sin(a), 0, Math.cos(a)).transformDirection(m) }); }
        k.bead('heart', new Vector3(0, 0.0055 * hs, 0).applyMatrix4(m), [R * 0.34, R * 0.34, R * 0.26], s, { rows: 7, cols: 12 });
        for (const a of [2.4, 3.6]) k.lock(m.elements.slice(12, 15) as V3, new Vector3(Math.cos(a), -0.3, Math.sin(a)).transformDirection(m), { len: R * 1.5, wide: R * 0.32, thick: 0.24, belly: 0.45, skin: s, sink: 'leaf', flat: new Vector3(-Math.sin(a), 0, Math.cos(a)).transformDirection(m) });
      },
    },
    {
      id: 'raccoon-lantern', label: 'Dark lantern', about: 'Carried by its ring in the teeth, with a door to shut the light in.', slot: 'face',
      channels: { iron: { kind: 'metal', color: '#4a4d50' }, brass: { kind: 'metal', color: '#c79a45' }, glass: { kind: 'glass', color: '#ffe2a0', opacity: 0.4 }, flame: { kind: 'glow', color: '#ffc24d' } }, for: ['raccoon', 'badger'],
      build(k) {
        const { F, h, hs, z } = made(k.traits), L = F.lips, tip = F.muzzle[F.muzzle.length - 1], y = lerp(L[1], L[2], 0.8), c = v3(h(0, y - 0.002, z(0.78))), s = k.on('Jaw'), w = tip[2] * hs * 1.55, room = Math.max(0.05, c.y - 0.022), H = Math.min(0.105 * hs, room * 0.66), r = H * 0.36, top = c.clone().add(new Vector3(0, -Math.min(0.03 * hs, room * 0.22), 0.004 * hs));
        // the ring goes through the mouth, and the lantern hangs from it
        k.cord('iron', [top.clone(), new Vector3(w * 0.75, (top.y + c.y) / 2, c.z), new Vector3(w * 0.85, c.y, c.z), new Vector3(0, c.y, c.z), new Vector3(-w * 0.85, c.y, c.z), new Vector3(-w * 0.75, (top.y + c.y) / 2, c.z), top.clone()], 0.0026 * hs, s, { cols: 6 });
        const m = frameAt(top.clone().add(new Vector3(0, -H, 0)), UP);
        turned(k, 'iron', m, [[0.001, 0], [r * 1.15, 0], [r * 1.2, H * 0.05], [r * 1.1, H * 0.13], [r * 0.9, H * 0.16]], s, 20);
        turned(k, 'glass', m, [[r * 0.84, H * 0.15], [r * 0.95, H * 0.36], [r * 0.84, H * 0.6]], s, 18);
        turned(k, 'iron', m, [[r * 1.12, H * 0.58], [r * 1.16, H * 0.64], [r * 0.85, H * 0.73], [r * 0.5, H * 0.79], [r * 0.52, H * 0.86], [r * 0.62, H * 0.88], [r * 0.3, H * 0.97], [0.001, H]], s, 20);
        for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78; k.cord('brass', [0.12, 0.36, 0.62].map((f, j) => new Vector3(Math.cos(a) * r * [1.0, 1.05, 1.0][j], H * f, Math.sin(a) * r * [1.0, 1.05, 1.0][j]).applyMatrix4(m)), r * 0.07, s, { cols: 5 }); }
        k.bead('flame', new Vector3(0, H * 0.36, 0).applyMatrix4(m), [r * 0.3, H * 0.17, r * 0.3], s, { warp: (p) => { if (p.y > 0) { p.x *= 1 - 0.8 * p.y; p.z *= 1 - 0.8 * p.y; } } });
        hoop(k, 'brass', m.clone().multiply(new Matrix4().makeTranslation(0, H * 0.14, 0)), r * 1.0, r * 0.08, s);
      },
    },
  ],
});
