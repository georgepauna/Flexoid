import { Vector3 } from 'three';

import { carried } from '../clips/quadruped';
import { APose, blinks, hold, keys, ramp, ring, wave } from '../pose';
import { beard, bleat, CAPRINE, caprine, GOING, corkscrew, couch, dry, gob, headFrame, hooves, horns, keep, legs, level, mouthful, onHead, overcoat, rear, recall, ringlet, settle, skull, strew, sweepBack } from '../caprines';
import type { Kit } from '../kit';
import { edge, noise, patches, Spot, spots } from '../paint';
import type { QuadJoints, V3 } from '../skel';
import { ClipContext, registerSpecies, Traits } from '../types';
import { clamp, lerp, smoothstep } from '../../core/math';

/** A dairy goat's bones: 68 cm at the withers, narrow and upright. */
const JOINTS: QuadJoints = {
  body: [0.545, 0], loin: [0.555, -0.115], hips: [0.55, -0.225], chest: [0.525, 0.105],
  neck: [[0.6, 0.22], [0.685, 0.27], [0.765, 0.302]], head: [0.83, 0.32], jaw: [0.78, 0.36],
  tail: [[0.585, -0.3], [0.615, -0.335], [0.65, -0.354], [0.682, -0.352]],
  fore: { x: 0.07, foot: 0.062, blade: [0.62, 0.145], shoulder: [0.46, 0.235], elbow: [0.375, 0.145], wrist: [0.215, 0.162], ball: [0.045, 0.168] },
  hind: { x: 0.075, foot: 0.072, hip: [0.495, -0.24], knee: [0.375, -0.165], hock: [0.23, -0.31], ball: [0.045, -0.28] },
};
const SLOPE = 38, EYE: V3 = [0.0435, 0.055, 0.09], OPEN = 8, EAR: V3 = [0.044, 0.05, 0.022];
const headOf = (t: Traits): number => 1.16 * t.body.head * (1 + 0.2 * t.toon);
/** How much the coat stands off the skin: the thick wool of a mountain goat most of all. */
const coatOf = (t: Traits): number => ({ short: 0, long: 0.008, ringlets: 0.018, thick: 0.03 }[t.options.coat] ?? 0) * t.body.hair;

interface Known { on: (x: number, y: number, z: number) => V3; nose: number }

/** The left ear's line, on the head's own frame: standing out sideways, or hanging down past the jaw. */
function earLine(t: Traits): V3[] {
  const e = t.body.ears, to = level(SLOPE);
  return t.options.ears === 'hanging'
    ? [EAR, to(EAR, 0.028, 0.004, 0.006), to(EAR, 0.036 + 0.004 * e, -0.055 * e, 0.018), to(EAR, 0.03, -0.12 * e, 0.036), to(EAR, 0.028 + 0.012 * e, -0.165 * e, 0.052)]
    : [EAR, to(EAR, 0.05 * e, 0.016 * e, 0.0), to(EAR, 0.108 * e, 0.018 * e, 0.012)];
}

registerSpecies({
  id: 'goat',
  label: 'Goat',
  about: 'Angular, bearded and never where it was put, from a kid to an ibex.',
  group: 'farm',
  plan: 'quadruped',
  scale: 1,
  sliders: {
    legs: { label: 'Legs', min: 0.5, max: 1.3 },
    trunk: { label: 'Length', min: 0.7, max: 1.3 },
    bulk: { label: 'Bulk', min: 0.7, max: 1.5 },
    belly: { label: 'Belly', min: 0.6, max: 1.6 },
    neck: { label: 'Neck', min: 0.55, max: 1.35 },
    head: { label: 'Head', min: 0.75, max: 1.45 },
    nose: { label: 'Roman nose', min: -0.6, max: 2, def: 0.1 },
    ears: { label: 'Ears', min: 0.4, max: 1.5 },
    horns: { label: 'Horns', min: 0.35, max: 1.5 },
    beard: { label: 'Beard', min: 0, max: 2.2 },
    hair: { label: 'Hair', min: 0, max: 1.7 },
    tail: { label: 'Tail', min: 0.4, max: 1.5 },
  },
  options: {
    coat: { label: 'Coat', values: ['short', 'long', 'ringlets', 'thick'] },
    horns: { label: 'Horns', values: ['sabre', 'none', 'short', 'spiral', 'ibex'] },
    ears: { label: 'Ears', values: ['standing', 'hanging'] },
    udder: { label: 'Udder', values: ['no', 'yes'] },
    wattles: { label: 'Tassels at the throat', values: ['no', 'yes'] },
  },
  patterns: ['chamois', 'plain', 'striped', 'pied', 'halved', 'spotted', 'grizzled', 'ibex'],
  colors: { coat: '#9c6a48', dark: '#2f2523', light: '#efe3cd', eyes: '#e0b545', nose: '#3a2c2a', earIn: '#d9a08e', mouth: '#6a3237', nostril: '#241a19', udder: '#e8b7a4', horn: '#9a8566', hoof: '#3c332d' },
  breeds: {
    dairy: { label: 'Dairy goat', about: 'Brown with a black stripe down the back, a full udder and two tassels at the throat.', options: { udder: 'yes', wattles: 'yes' }, body: { beard: 0.75, legs: 0.93, belly: 1.15, neck: 0.95, head: 1.05 } },
    pygmy: { label: 'Pygmy goat', about: 'As wide as it is long, on four short legs, and into everything.', size: 0.62, body: { legs: 0.58, trunk: 0.84, bulk: 1.42, belly: 1.45, neck: 0.72, head: 1.22, nose: -0.4, ears: 0.8, horns: 0.95, beard: 0.6, tail: 1.1 }, options: { horns: 'short' }, pattern: 'grizzled', colors: { coat: '#7f7a76', light: '#e4ddd2', dark: '#2b2829', horn: '#8d7c66' }, manner: { neck: 8, tail: 12, wagRate: 1.6 } },
    billy: { label: 'Billy goat', about: 'The old buck: hair to his knees, a beard to match, and a smell that arrives first.', size: 1.2, body: { bulk: 1.22, legs: 0.9, neck: 0.95, head: 1.06, horns: 1.3, beard: 1.8, hair: 1.4, ears: 0.95, belly: 1.05 }, options: { coat: 'long' }, pattern: 'halved', colors: { dark: '#33292a', light: '#e9dfcf', coat: '#33292a', horn: '#85735a', eyes: '#e8c04c' }, manner: { neck: 0, head: -2, tail: 8 } },
    angora: { label: 'Angora goat', about: 'Hung with silky white ringlets down to the hocks and a fringe over the eyes.', size: 0.92, body: { bulk: 1.05, legs: 0.86, neck: 0.85, head: 1.02, ears: 1.0, horns: 0.95, beard: 1, hair: 1, nose: 0.4 }, options: { coat: 'ringlets', ears: 'hanging', horns: 'sabre' }, pattern: 'plain', colors: { coat: '#efe6d4', light: '#f8f2e6', dark: '#8d7a62', nose: '#c79a90', earIn: '#e2ab9e', horn: '#bda885', eyes: '#c8963a', hoof: '#6b5a48' }, manner: { neck: -2 } },
    nubian: { label: 'Long-eared goat', about: 'Tall and proud, a bowed nose, spots like spilt milk and ears down to the chin.', size: 1.12, body: { legs: 1.08, nose: 1.45, head: 0.96, ears: 1.25, beard: 0, neck: 1.08, bulk: 0.92 }, options: { ears: 'hanging', horns: 'none' }, pattern: 'spotted', colors: { coat: '#8a4527', dark: '#2a1d1b', light: '#efe0c8', eyes: '#c98f34', earIn: '#d8a491' }, manner: { neck: 7, head: 5 } },
    screwhorn: { label: 'Screw-horned goat', about: 'A cliff goat with a ruff from chin to knees and horns wound like two corkscrews.', size: 1.3, body: { bulk: 1.12, legs: 1.02, neck: 1.02, horns: 1.1, beard: 2, hair: 0.72, ears: 0.8, nose: 0.5 }, options: { coat: 'long', horns: 'spiral' }, pattern: 'ibex', colors: { coat: '#a08263', dark: '#40332c', light: '#e8dcc6', horn: '#7d6850' }, manner: { neck: 4 } },
    ibex: { label: 'Ibex', about: 'Lord of the crags, under ringed horns that reach half way down his back.', size: 1.25, body: { bulk: 1.24, legs: 0.86, neck: 0.8, head: 1.0, ears: 0.62, beard: 0.7, horns: 1.05, tail: 0.7, belly: 0.9, nose: 0.3 }, options: { horns: 'ibex' }, pattern: 'ibex', colors: { coat: '#8d755c', dark: '#3b2f29', light: '#e4d8c2', horn: '#6f5d4a', eyes: '#d99c3a', hoof: '#29231f' }, manner: { neck: 0, head: 2, tail: -30 } },
    mountain: { label: 'Mountain goat', about: 'A white shaggy hump in trousers, on black hooves that stick to anything.', size: 1.35, body: { bulk: 1.3, legs: 0.82, neck: 0.72, head: 0.98, ears: 0.7, horns: 1.15, beard: 1.3, hair: 1, belly: 0.9, nose: 0, tail: 0.7 }, options: { coat: 'thick', horns: 'short' }, pattern: 'plain', colors: { coat: '#f1ebdf', light: '#fbf8f0', dark: '#2a2526', nose: '#2a2526', horn: '#2c2727', hoof: '#221e1e', eyes: '#8b5a2b', earIn: '#d9b7a6' }, manner: { neck: -10, head: 4, tail: -26 } },
    kid: { label: 'Kid', about: 'Two buds for horns, four stilts for legs, and springs in all of them.', size: 0.5, body: { legs: 1.24, trunk: 0.78, bulk: 0.88, belly: 0.85, neck: 0.82, head: 1.4, nose: -0.6, ears: 1.15, horns: 0.42, beard: 0, tail: 1.2 }, options: { horns: 'short' }, pattern: 'pied', colors: { coat: '#a4663d', light: '#f3e9d8', eyes: '#c98f34', nose: '#b9857b', earIn: '#e0a898' }, manner: { neck: 6, tail: 14, wag: 16, wagRate: 2, tempo: 1.25 } },
  },
  jawOpen: OPEN,
  gaits: GOING,
  manner: { neck: 4, head: 0, tail: 0, tailRun: 14, wag: 9, wagRate: 1, graze: 48 },
  channels: { horn: { kind: 'leather', color: 'horn' }, hoof: { kind: 'leather', color: 'hoof' } },
  clips: {
    ...CAPRINE,
    Call: { label: 'Bleat', kind: 'voice', length: 1.5, loop: false, marks: { call: 0.32 }, fn: (p, t, _u, a) => (carried(p, a), bleat(p, t, a, { long: 0.68, rate: 11, wide: 22, up: 20 })) },
    Scream: { label: 'Scream like a person', kind: 'voice', length: 2.6, loop: false, marks: { call: 0.5 }, fn: (p, t, _u, a) => {
      carried(p, a);
      const breath = hold(t, 0.05, 0.4, 0.42, 0.55), k = hold(t, 0.42, 0.62, 1.85, 2.3), v = hold(t, 0.48, 0.58, 1.75, 2);
      p.up += 3 * breath - 2 * k;
      p.y -= 0.03 * k;
      p.leg('F', { out: 0.07 * k });
      p.neck({ up: -9 * breath + 9 * k, left: 6 * k * wave(t * 1.2) }).head({ up: -8 * breath + 34 * k + 1.5 * v * wave(t * 13), tilt: 12 * k * wave(t * 1.2) });
      p.jaw(4 * breath + 36 * v + 3 * v * wave(t * 13));
      p.spine({ arch: -7 * breath + 11 * k });
      p.ears({ back: 30 * k, out: 14 * k });
      p.tail({ up: 16 * k });
      p.blink(Math.max(0.85 * v, blinks(t, 2.2, 2.42)));
    } },
    ButtHeads: { label: 'Rear up and butt heads', kind: 'tricks', length: 2.6, loop: false, marks: { rise: 0.35, clash: 1.4 }, fn: (p, t, _u, a) => {
      carried(p, a);
      // up on the hind legs with the head cocked, a moment of balance, and all of it comes down on the horns
      const up = keys(t, [[0.12, 0], [0.32, -5], [0.82, 56], [1.08, 60], [1.4, -7], [1.52, -3], [1.8, 0]]), high = clamp(up / 58, 0, 1), hit = t < 1.4 ? 0 : ring(t - 1.4, 3.4, 0.55), cock = hold(t, 0.4, 0.75, 1.05, 1.36), low = hold(t, 1, 1.36, 1.46, 1.8);
      p.z += keys(t, [[0.75, 0], [1.05, 0.14], [1.4, 0.62], [1.5, 0.5], [2.2, 0.1], [2.5, 0]]);
      p.y -= 0.1 * hold(t, 0.05, 0.3, 0.34, 0.55) + 0.08 * hold(t, 1.36, 1.46, 1.5, 1.8);
      rear(p, a, up);
      const f = hold(t, 0.4, 0.62, 1.12, 1.36), on = 0.72 * smoothstep(1.2, 1.38, t) * (1 - smoothstep(1.7, 2.05, t)), on2 = 0.66 * smoothstep(1.2, 1.4, t) * (1 - smoothstep(2.05, 2.4, t)), hop = (a0: number, b0: number) => 0.12 * hold(t, a0, (a0 + b0) / 2, (a0 + b0) / 2, b0);
      p.leg('FL', { free: f, joints: [8, 52, -92, -30], ahead: on, up: 0.55 * hold(t, 0.32, 0.5, 1.2, 1.4) + hop(1.7, 2.05) }).leg('FR', { free: f, joints: [-8, 66, -112, -36], ahead: on2, up: 0.55 * hold(t, 0.32, 0.5, 1.2, 1.42) + hop(2.05, 2.4) });
      p.leg('HL', { ahead: 0.42 * smoothstep(1.08, 1.32, t) * (1 - smoothstep(1.85, 2.15, t)), up: hop(1.08, 1.32) + hop(1.85, 2.15), splay: 8 * high }).leg('HR', { ahead: 0.3 * smoothstep(0.9, 1.15, t) * (1 - smoothstep(2.15, 2.45, t)), up: hop(0.9, 1.15) + hop(2.15, 2.45), splay: 8 * high });
      p.neck({ up: -26 * cock - (30 + (a.manner.neck ?? 0)) * low + 9 * hit, left: 10 * cock }).head({ up: -44 * cock - 30 * low + 16 * hit, tilt: 24 * cock + 10 * hit });
      p.spine({ arch: 14 * low - 6 * cock });
      p.ears({ back: 30 * Math.max(cock, low) });
      p.tail({ up: 20 * high });
      p.blink(Math.max(hold(t, 1.36, 1.4, 1.5, 1.66), blinks(t, 2.1)));
    } },
    RearUp: { label: 'Up against the tree', kind: 'tricks', length: 1.1, loop: false, into: 'Browse', marks: { hold: 0.7 }, fn: (p, t, _u, a) => (carried(p, a), upright(p, a, keys(t, [[0, 0], [0.22, -0.09], [0.78, 1.06], [1.1, 1]]), t < 0.75 ? 0.6 * hold(t, 0.2, 0.4, 0.5, 0.75) : 0), p.head({ up: 0 })) },
    Browse: { label: 'Eat out of a tree', kind: 'tricks', length: 5, loop: true, fn: (p, t, u, a) => {
      carried(p, a);
      upright(p, a, 1, 0);
      const pick = hold(t, 0.3, 0.7, 0.85, 1.05) + hold(t, 2.2, 2.6, 2.8, 3), pull = hold(t, 0.85, 1, 1.1, 1.5) + hold(t, 2.8, 2.95, 3.05, 3.4), chewing = Math.max(hold(t, 1.1, 1.3, 2, 2.3), hold(t, 3.1, 3.3, 4.6, 4.9));
      p.x += 0.03 * wave(u);
      p.up += 2 * wave(u + 0.2) - 4 * pull + 3 * pick;
      p.neck({ up: 11 * pick - 5 * pull, left: 16 * wave(u) }).head({ up: 12 * pick - 14 * pull, left: 8 * wave(u + 0.05), tilt: 10 * wave(u) });
      p.jaw(12 * hold(t, 0.35, 0.6, 0.75, 0.88) + 12 * hold(t, 2.25, 2.5, 2.68, 2.82) + chewing * (5 + 5 * wave(t * 2.4))).turn('Jaw', 0, 7 * chewing * wave(t * 2.4 + 0.25), 0);
      // a hind foot finds a better place
      p.shift('HR', { ahead: 0.07 * hold(t, 3.4, 3.7, 4.5, 4.85), up: 0.07 * (hold(t, 3.4, 3.55, 3.55, 3.7) + hold(t, 4.5, 4.67, 4.67, 4.85)) });
      p.ears({ back: -8, turn: 12 * hold(t, 1.4, 1.5, 1.9, 2.1) }, 'L');
      p.tail({ up: 12, wave: 16 * hold(t, 0.6, 0.8, 1.6, 2), at: t * 3 });
      p.blink(blinks(t, 0.95, 2.9, 4.1));
    } },
    BrowseEnd: { label: 'Down from the tree', kind: 'tricks', length: 0.95, loop: false, into: 'Idle', fn: (p, t, _u, a) => (carried(p, a), upright(p, a, keys(t, [[0, 1], [0.12, 1.05], [0.62, -0.1], [0.95, 0]]), 0.5 * hold(t, 0.12, 0.3, 0.42, 0.62))) },
    Faint: { label: 'Go stiff and fall over', kind: 'tricks', length: 2.5, loop: false, into: 'Fainted', marks: { fright: 0.12, fall: 1.66 }, fn: (p, t, _u, a) => {
      carried(p, a);
      // a fright, four legs like table legs, a wobble, and over it goes
      const jump = hold(t, 0.1, 0.2, 0.22, 0.36), stiff = ramp(t, 0.12, 0.3), over = keys(t, [[0.6, 0], [0.8, 6], [0.93, 4], [1.12, 12], [1.28, 30], [1.43, 52], [1.66, 87], [1.76, 83], [1.9, 86], [2.5, 86]]) / 86;
      p.y += 0.07 * jump;
      p.leg('*', { up: 0.07 * jump });
      p.neck({ up: 16 * stiff * (1 - ramp(t, 1.1, 1.5)) + 4 * ring(t - 1.66, 4, 0.4) }).head({ up: 10 * stiff, tilt: 6 * (t > 1.66 ? ring(t - 1.66, 4, 0.4) : 0) });
      toppled(p, over, stiff, wave(t * 14) * 1.6 * stiff);
      p.ears({ back: -12 * stiff });
      p.tail({ up: 34 * stiff });
      p.jaw(7 * hold(t, 0.1, 0.16, 0.3, 0.5));
      p.blink(blinks(t, 1.66));
    } },
    Fainted: { label: 'Lie there, stiff', kind: 'tricks', length: 3, loop: true, fn: (p, t, u, a) => {
      carried(p, a);
      toppled(p, 1, 1, wave(t * 5) * 1.2 * hold(t, 1.4, 1.6, 2, 2.4));
      p.neck({ up: 0 }).head({ up: 10 });
      p.ears({ back: -12 }).ears({ turn: 20 * hold(t, 1.8, 1.9, 2.1, 2.3) }, 'L');
      p.tail({ up: 34 });
      p.spine({ arch: 1.5 * wave(u * 2) });
      // (it is awake all the time, and thinks about it)
      p.look(14 * wave(u), 10 * wave(u * 2));
      p.blink(blinks(t, 0.8, 2.4, 2.65));
    } },
    FaintOver: { label: 'Up again as if nothing was', kind: 'tricks', length: 2.8, loop: false, into: 'Idle', fn: (p, t, _u, a) => {
      carried(p, a);
      const over = keys(t, [[0.35, 1], [0.95, 0.12], [1.15, 0]]), soft = ramp(t, 0.15, 0.7);
      if (over > 0) toppled(p, over, 1 - soft, 0);
      const s = keys(t, [[0.8, 1], [1.2, 1], [1.75, 0.44], [1.95, 0.42], [2.45, 0]]), legs = p.skel.legs.map((l) => ({ l: p.legs[l.id], free: p.legs[l.id].free, js: [...p.legs[l.id].joints], sp: p.legs[l.id].splay, w: ramp(t, l.side > 0 ? 0.35 : 0.7, 1.12) }));
      settle(p, a, s);
      if (t < 1.15) { couch(p, 1); for (const { l, free, js, sp, w } of legs) if (js.length) { l.splay = lerp(sp, l.splay, w); l.lay *= w; l.joints = js.map((v, i) => lerp(v, l.joints[i] ?? 0, l.free > 0 ? w : 0)); l.free = Math.max(l.free, free * (1 - w)); } p.roll -= 3 * (1 - ramp(t, 0.35, 1.1)); }
      p.neck({ up: 14 * hold(t, 0.3, 0.7, 1, 1.4) }).head({ up: 10 * (1 - soft), tilt: 10 * hold(t, 2.05, 2.12, 2.5, 2.7) * wave(t * 5) });
      p.ears({ out: 26 * hold(t, 2.05, 2.12, 2.5, 2.7) * Math.abs(wave(t * 5)) });
      p.tail({ up: 34 * (1 - soft), wave: 18 * hold(t, 2, 2.1, 2.5, 2.75), at: t * 5 });
      p.blink(blinks(t, 0.4, 1.3, 2.3));
    } },
    Peak: { label: 'Stand on a peak, all feet together', kind: 'tricks', length: 6, loop: true, fn: (p, t, u, a) => {
      carried(p, a);
      const s = p.skel, at = (n: string) => s.at[s.index[n]].z / a.L, mid = (at('LeftPaw') + at('LeftToe')) / 2, sway = wave(u) + 0.4 * wave(u * 3 + 0.2);
      // four hooves on a place for one: the weight goes round over them, and the head and the tail against it
      p.leg('FL', { ahead: mid - at('LeftPaw') + 0.13, out: -0.05 }).leg('FR', { ahead: mid - at('LeftPaw') + 0.1, out: -0.05 }).leg('HL', { ahead: mid - at('LeftToe') - 0.12, out: -0.05 }).leg('HR', { ahead: mid - at('LeftToe') - 0.09, out: -0.05 });
      p.z += mid - 0.02 + 0.02 * wave(u * 2);
      p.y += 0.02;
      p.x += 0.035 * sway;
      p.roll -= 2.2 * sway;
      p.spine({ arch: 24 + 2 * wave(u * 2) });
      p.neck({ up: 10, left: keys(t, [[0, 0], [1, 30], [2.4, 28], [3.3, -26], [4.8, -30], [6, 0]]) }).head({ up: -4 - 10 * hold(t, 2.6, 2.9, 3.1, 3.4), left: keys(t, [[0, 0], [1, 18], [2.4, 16], [3.3, -16], [4.8, -18], [6, 0]]), tilt: -3 * sway });
      p.tail({ up: 8, left: -14 * sway });
      p.ears({ turn: 14 * hold(t, 1.3, 1.45, 1.9, 2.2) }, 'R').ears({ back: 14 * hold(t, 3.8, 3.86, 3.9, 4.1) }, 'L');
      p.breathe(u * 2, 0.7);
      p.blink(blinks(t, 0.95, 3.1, 4.6));
    } },
  },
  fur: { len: 0.045, gap: 0.0115, much: 0.32, dark: 0.36, light: 0.16 },

  skeleton(t) {
    const b = t.body, l = earLine(t), thick = coatOf(t), J = { ...JOINTS, tail: JOINTS.tail.map(([y, z]) => [y, z - thick * 0.8] as [number, number]) };
    return caprine(J, { legs: b.legs, trunk: b.trunk, neck: b.neck, tail: b.tail, head: headOf(t), wide: 0.72 + 0.28 * b.bulk, slope: SLOPE, jaw: [0, 0.002, 0.062], eye: EYE, ear: t.options.ears === 'hanging' ? [l[0], l[2], l[4]] : l });
  },

  flesh(k) {
    const f = k.flesh, t = k.traits, w = k.b('bulk'), bl = k.b('belly'), hs = headOf(t), h = headFrame(k.j('Head'), hs, SLOPE), c = coatOf(t), thick = k.opt('coat') === 'thick' ? k.b('hair') : 0;
    f.cell = 0.012;
    const [, by, bz] = k.j('Body'), [, hy, hz] = k.j('Hips'), [, cy, cz] = k.j('Chest'), [, sy, sz] = k.j('LeftUpperArm'), [, wy] = k.j('LeftBlade');
    const O = (a: number, b: number, d: number, v = 1): [number, number, number] => [a * w + c * v, b + c * v, d + c * v];
    // narrow and deep: a sharp back, a belly that hangs lowest behind the ribs
    f.tube({ part: 'trunk', bones: ['Hips', 'Loin', 'Body', 'Chest'], k: 0.045, e: 2.2, keys: [
      { p: [0, hy - 0.045, hz - 0.085], r: O(0.042, 0.05, 0.05) },
      { p: [0, hy - 0.045, hz - 0.01], r: O(0.082, 0.075, 0.085) },
      { p: [0, by - 0.045, bz - 0.095], r: O(0.098 * lerp(1, bl, 0.7), 0.075, 0.078 + 0.05 * bl) },
      { p: [0, by - 0.045, bz + 0.02], r: O(0.106 * lerp(1, bl, 0.6), 0.082, 0.082 + 0.046 * bl) },
      { p: [0, cy - 0.03, cz + 0.045], r: O(0.09, 0.092, 0.122) },
      { p: [0, sy + 0.035, sz - 0.02], r: O(0.06, 0.09, 0.09) },
    ] });
    // the withers, and the hump of a mountain goat
    f.ball({ part: 'trunk', bone: 'Chest', at: [0, wy - 0.01 + 0.02 * thick, k.j('LeftBlade')[2] - 0.02], r: [0.026 + 0.02 * thick, 0.044 + 0.026 * thick, 0.105 + 0.01 * thick], k: 0.06, turn: [-6, 0, 0] });
    const n = [1, 2, 3].map((i) => k.j(`Neck${i}`)), nk = 0.5 + 0.5 * w;
    f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'], k: 0.04, keys: [
      { p: [0, n[0][1] - 0.06, n[0][2] - 0.05], r: O(0.052, 0.075, 0.085) },
      { p: [0, n[1][1] - 0.02, n[1][2] - 0.01], r: [0.04 * nk + c * 1.1, 0.052 * nk + c * 1.1, 0.058 * nk + c * 1.3] },
      { p: [0, n[2][1], n[2][2]], r: [0.036 * nk + c * 0.9, 0.044 * nk + c * 0.9, 0.046 * nk + c * 1.1] },
      { p: h(0, 0.008, 0.012), r: [0.04 * hs, 0.043 * hs, 0.046 * hs] },
    ] });
    const long = k.traits.body.nose > 1 ? 1.02 : 1.02 - 0.2 * Math.max(0, (k.b('head') - 1) / 0.35), reach = skull(k, h, hs, { long, roman: k.b('nose'), slope: SLOPE, open: OPEN, wide: 0.96, jaw: 0.94, dome: 1.12 });
    legs(k, { w: 0.86 * w, thin: 0.72 + 0.24 * w, wool: c * 1.1 });
    dry(k, w, clamp(1.25 - 0.45 * k.b('hair') * (t.options.coat === 'short' ? 0 : 1), 0, 1.25));
    if (k.opt('udder') === 'yes') {
      const y = hy - 0.165, z = hz + 0.005;
      f.ball({ part: 'udder', bone: 'Hips', at: [0, y, z], r: [0.056, 0.06, 0.064], k: 0.025 });
      f.both(() => { f.ball({ part: 'udder', bone: 'Hips', at: [0.025, y - 0.034, z + 0.008], r: [0.034, 0.04, 0.038], k: 0.01 }); f.tube({ part: 'udder', bones: ['Hips'], k: 0.01, keys: [{ p: [0.029, y - 0.062, z + 0.018], r: 0.0135 }, { p: [0.036, y - 0.108, z + 0.03], r: 0.009 }] }); });
    }
    const tail = k.skel.roles.tail, end = k.j(tail[tail.length - 1]), tl = k.b('tail');
    f.limb('tail', 0.025, () => f.tube({ part: 'tail', bones: ['Hips', ...tail], k: 0.02, keys: [
      { p: [0, hy + 0.012, hz - 0.055], r: [0.02 + c * 0.5, 0.018 + c * 0.4] },
      ...tail.map((b, i) => ({ p: k.j(b), r: [0.021 - 0.002 * i + c * 0.5, 0.014 + c * 0.4] as [number, number] })),
      { p: [0, end[1] + 0.045 * tl, end[2] + 0.004], r: [0.011 + c * 0.3, 0.008 + c * 0.3] },
    ] }));
    keep<Known>('goat', t, { on: onHead(k.j('Head'), hs, SLOPE), nose: reach(0.232) - 0.232 });
  },

  paint(p, c, t) {
    const pat = t.pattern, m = recall<Known>('goat', t), leg = p.part === 'foreleg' || p.part === 'hindleg' || p.part === 'hoofskin', face = p.part === 'head' || p.part === 'muzzle', trunk = p.part === 'trunk', q = m?.on(p.x, p.y, p.z), hx = q ? Math.abs(q[0]) : 0, hy = q ? q[1] : 0, hz = q ? q[2] - (m!.nose) * smoothstep(0.09, 0.2, q[2]) : 0;
    if (q && gob(p, c, hx, hy, hz, SLOPE)) return;
    p.set(c.coat);
    const back = trunk || p.part === 'neck' ? edge(p.round + 7 * (noise(p.x, p.y, p.z, 0.03, 3) - 0.5), 74, 7) : 0, sock = leg ? edge(p.s + 0.03 * (noise(p.x, p.y, p.z, 0.02, 5) - 0.5), p.part === 'foreleg' ? 0.53 : 0.52, 0.03) : 0;
    // two stripes from the horns through the eyes to the lips
    const stripe = face ? (1 - edge(Math.abs(hx - lerp(0.042, 0.03, smoothstep(0.08, 0.2, hz))), 0.0085, 0.003)) * edge(hy, 0.012, 0.012) * edge(hz, 0.03, 0.02) : 0;
    if (pat === 'chamois') {
      p.mix(c.light, 0.35 * (trunk ? p.under(-30, 24) : 0)).mix(c.dark, Math.max(back, sock)).mix(c.dark, stripe).mix(c.dark, face ? 0.9 * Math.max(edge(hz, 0.2, 0.012), 1 - edge(hy, -0.02, 0.012)) : 0);
      if (trunk) p.mix(c.dark, p.under(-70, 8));
      if (p.on === 'ear' || p.on === 'beard' || p.part === 'tail') p.mix(c.dark, 0.9);
    } else if (pat === 'striped') {
      p.mix(c.light, Math.max(stripe, sock)).mix(c.light, face ? edge(hz, 0.195, 0.012) : 0);
      if (p.part === 'tail' || (trunk && p.s < 0.09)) p.mix(c.light, 0.9 * (p.part === 'tail' ? p.under(0, 20) : 1));
      if (p.on === 'ear') p.mix(c.light, 0.85);
    } else if (pat === 'pied') p.mix(c.light, patches(p, 0.2, 0.56, t.seed)).mix(c.light, sock).mix(c.light, face ? (1 - edge(hx, 0.014 + 0.05 * Math.max(0, hz - 0.13), 0.004)) * edge(hy, 0.02, 0.01) : 0);
    else if (pat === 'halved') p.set(c.light).mix(c.dark, edge(p.z + 0.05 * (noise(p.x, p.y, p.z, 0.06, t.seed) - 0.5), 0.03, 0.006));
    else if (pat === 'spotted') { p.mix(c.light, spots(p, 0.075, 0.31, t.seed) * (face || leg ? 0 : 1)).mix(c.dark, 0.85 * Math.max(sock, back)).mix(c.dark, 0.8 * stripe); if (p.on === 'ear' || p.on === 'earIn') p.set(c.light).mix(c.dark, 0.7 * spots(p, 0.03, 0.26, t.seed)); }
    else if (pat === 'grizzled') p.mix(c.light, 0.6 * fleck(p, 5)).mix(c.dark, 0.45 * fleck(p, 9)).mix(c.dark, Math.max(back, sock)).mix(c.dark, face ? 0.85 * edge(hy, 0.05, 0.02) * edge(-hz, -0.11, 0.02) : 0).mix(c.light, face ? Math.max(edge(hz, 0.195, 0.015), 0.8 * stripe) : 0);
    else if (pat === 'ibex') {
      p.mix(c.dark, 0.35 * (trunk || p.part === 'neck' ? edge(p.round, 62, 40) : 0));
      if (trunk) p.mix(c.light, p.under(-46, 8)).mix(c.dark, 0.9 * (1 - edge(Math.abs(p.round + 40 + 5 * (noise(p.x, p.y, p.z, 0.04, 2) - 0.5)), 8, 4)) * edge(p.s, 0.2, 0.05));
      if (leg) p.mix(c.dark, 0.9 * edge(p.nz, -0.1, 0.25) * edge(p.s, 0.32, 0.15)).mix(c.light, 0.8 * edge(-p.nz, 0.35, 0.2) * edge(p.s, 0.3, 0.1));
      if (p.part === 'neck' || (trunk && p.s > 0.85)) p.mix(c.dark, 0.55 * p.under(-35, 30));
      if (p.on === 'beard' || p.part === 'tail') p.mix(c.dark, 0.9);
    }
    if (p.part === 'udder') p.set(c.udder);
    if (p.on === 'wattle') p.mix(c.light, 0.4);
    if (p.on === 'earIn' && pat !== 'spotted') p.set(c.earIn);
    if (p.on === 'lid') p.set(c.coat).mix(c.dark, pat === 'chamois' || pat === 'halved' ? 0.9 : 0.15);
    if (face) {
      const nose = edge(hz + 0.45 * Math.max(0, hy) - 0.9 * Math.max(0, hx - 0.012), 0.234, 0.008) * edge(hy, -0.012, 0.006), lip = -0.009 + 0.55 * Math.max(0, 0.162 - hz);
      p.mix(c.nose, 0.85 * nose).mix(c.dark, 0.85 * (1 - edge(Math.abs(hy - lip), 0.0022, 0.0016)) * edge(hz, 0.132, 0.008) * (1 - edge(hz, 0.166, 0.004)));
    }
  },

  parts(k) {
    const t = k.traits, hs = headOf(t), h = headFrame(k.j('Head'), hs, SLOPE), e = k.b('ears'), m = recall<Known>('goat', t), z = (v: number) => v + (m?.nose ?? 0) * smoothstep(0.09, 0.2, v), hang = k.opt('ears') === 'hanging';
    k.eye({ at: h(...EYE), r: 0.0192 * hs, dir: [0.86, 0.02, 0.5], iris: 0.8, pupil: 0.58, shape: 'bar', lid: 16, slant: 4 });
    const line = earLine(t).map((p) => h(...p));
    if (hang) k.ear({ line, face: [-1, 0, -0.25], wide: (v) => (0.021 + 0.009 * e) * hs * Math.pow(Math.sin(Math.PI * (0.12 + 0.8 * Math.pow(v, 0.9))), 0.65), cup: 0.35 });
    else k.ear({ line, face: [0.1, 0.1, 1], wide: (v) => 0.0225 * hs * Math.sqrt(e) * Math.pow(Math.sin(Math.PI * Math.pow(0.12 + 0.88 * v, 0.85)), 0.7) + 0.0004, cup: 0.65 });
    mouthful(k, h, hs, z);
    beard(k, h, hs, z, k.b('beard'));
    hooves(k, 0.72 + 0.24 * k.b('bulk'));
    horning(k, h, hs);
    if (k.opt('wattles') === 'yes') k.sides((s) => { const n = k.j('Neck3'), p = k.flesh.hit([0, n[1] - 0.012, n[2]], [0.45 * s, -0.35, 1]); if (p) k.lock(p, [0.12 * s, -1, 0.1], { len: 0.062, wide: 0.0095, thick: 0.95, belly: 0.75, on: 'wattle' }); });
    pelt(k);
    if (t.options.coat !== 'short') overcoat(k, (t.options.coat === 'ringlets' ? 0.026 : 0.022) * clamp(k.b('hair'), 0, 1.4));
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] && y > k.j('Head')[1] - 0.2 ? 1.8 : 1),
});

/** Up on its hind legs with the forefeet on a trunk or a wall before it, `k` of the way; `tuck` folds the forelegs on the way there. */
function upright(p: APose, a: ClipContext, k: number, tuck: number): void {
  rear(p, a, 62 * k);
  const c = clamp(k, 0, 1), f = smoothstep(0.05, 0.4, k);
  p.z += 0.1 * c;
  p.y -= 0.1 * hold(k, -0.2, -0.09, -0.08, 0);
  p.leg('F', { up: 0.3 * hold(k, 0.05, 0.2, 0.3, 0.45) });
  p.leg('FL', { free: f, joints: [34 - 20 * tuck, -6 + 60 * tuck, -6 - 90 * tuck, 24] }).leg('FR', { free: f, joints: [22 - 20 * tuck, 10 + 50 * tuck, -14 - 80 * tuck, 26] });
  p.leg('HL', { ahead: 0.1 * c, out: 0.05 * c, splay: 6 * c }).leg('HR', { ahead: -0.1 * c, out: 0.05 * c, splay: 6 * c });
  p.hips(-10 * c);
  p.neck({ up: (-22 - (a.manner.neck ?? 0)) * c }).head({ up: -10 * c });
}
/** Lying on its side (`over` 1) with its legs as straight and stiff as they were when it stood, so much of it. */
function toppled(p: APose, over: number, stiff: number, quiver: number): void {
  // it turns over its feet, and they slide a little: the trunk comes down as the end of a pole does, till it lies on its side
  const s = p.skel, h = s.at[0].y, L = s.at[s.index.LeftThigh].y - s.at[s.index.LeftToe].y || h, a = (86 * over * Math.PI) / 180;
  p.roll += 86 * over;
  p.x -= (0.35 * h * Math.sin(a)) / L;
  p.y -= (h * (1 - Math.cos(a)) - 0.07 * Math.sin(a)) / L;
  p.lie = Math.max(p.lie, smoothstep(0.5, 1, over));
  p.sink = 0.02;
  const f = stiff * smoothstep(0, 0.12, over), soft = 1 - stiff;
  for (const [id, s, d] of [['FL', 1, 9], ['FR', 1, 4], ['HL', -1, -6], ['HR', -1, -2]] as const) p.leg(id, { free: Math.max(f, soft * smoothstep(0, 0.4, over)), joints: s > 0 ? [d + quiver - 14 * soft, 4 + 40 * soft, -4 - 50 * soft, 8] : [d + 14 * stiff - quiver, -22 * stiff, 22 * stiff, 6], splay: 7 * stiff });
}

/** Short flecks that lie down the coat: salt, or pepper. */
const fleck = (p: Spot, seed: number): number => edge(noise(p.x, p.y * 0.45, p.z * 0.8, 0.0062, seed), 0.58, 0.14);

function horning(k: Kit, h: (x: number, y: number, z: number) => V3, hs: number): void {
  const kind = k.opt('horns'), s = k.b('horns') * hs, at = h(0.019, 0.066, 0.05);
  if (kind === 'short') horns(k, { line: sweepBack(at, { len: 0.1 * s, up: 92, bend: 42, out: 0.022 * s }), r: [0.0125 * s, 0.0155 * s], tip: 0.1, rings: 6, deep: 0.16, keel: 0.2, front: [0, 0, 1] });
  if (kind === 'sabre') horns(k, { line: sweepBack(at, { len: 0.25 * s, up: 88, bend: 78, out: 0.06 * s }), r: [0.0155 * s, 0.022 * s], tip: 0.12, hold: 1.2, rings: 13, deep: 0.18, keel: 0.3, front: [0, 0, 1] });
  if (kind === 'ibex') horns(k, { line: sweepBack(at, { len: 0.62 * s, up: 84, bend: 134, out: 0.115 * s }), r: [0.022 * s, 0.034 * s], tip: 0.16, hold: 1.5, rings: 17, deep: 0.3, keel: 0.12, front: [0, 0, 1], steps: 85 });
  if (kind === 'spiral') horns(k, { line: corkscrew(at, [0.52, 1, -0.62], { len: 0.4 * s, wind: 0.034 * s, turns: 2.2 }), r: [0.021 * s, 0.027 * s], tip: 0.14, hold: 1.1, keel: 0.7, screw: 2.2, steps: 60, front: [0.6, 0, 1] });
}
/** The long hair, by the kind of coat. */
function pelt(k: Kit): void {
  const kind = k.opt('coat'), l = k.b('hair'), [, ny, nz] = k.j('Neck3'), low = (n: string, up: string, v: number) => lerp(k.j('Left' + up)[1], k.j('Left' + n)[1], v);
  // the tail is a brush, whatever the coat
  k.shag((q) => (q.part === 'tail' && q.s > 0.3 ? 0.9 : 0), { len: 0.045 * (0.7 + 0.3 * k.b('tail')), wide: 0.012, gap: 0.017, rise: 0.3 });
  if (kind === 'short' || l < 0.1) return;
  const o = { gap: 0.03, rise: 0.22, droop: 0.12 }, foreTo = low('Hand', 'Forearm', kind === 'thick' ? 0.85 : 0.4), hindTo = low('Foot', 'Shin', kind === 'thick' ? 0.9 : 0.4), leg = (q: { part: string; y: number }) => (q.part === 'foreleg' && q.y > foreTo) || (q.part === 'hindleg' && q.y > hindTo);
  if (kind === 'ringlets') {
    strew(k, 0.036, (q) => (q.part === 'trunk' || q.part === 'neck' || leg(q) ? (q.n.y > 0.95 ? 0 : 0.95) : q.part === 'head' && q.z < k.j('LeftEye')[2] - 0.012 && q.n.y > 0.35 ? 1 : 0), (p, n, id) => {
      const head = p.y > ny + 0.02 && p.z > nz;
      ringlet(k, p.clone().addScaledVector(n, -0.004), head ? new Vector3(n.x * 0.8, 0.1, 0.9) : n.clone().multiplyScalar(0.6).add(new Vector3(0, -0.75, -0.05)), { len: (head ? 0.075 : 0.105 + 0.055 * id) * l, r: 0.0125, wind: 0.0095, turns: (head ? 1.6 : 2.4) + id, droop: head ? 0.9 : 0.5, phase: id * 6, tip: 0.82 });
    });
    return;
  }
  const thick = kind === 'thick';
  // over the sides it hangs like a skirt; along the back it stands in a crest
  k.shag((q) => (q.part === 'trunk' && q.round < (thick ? 78 : 30) && q.round > -70 ? 0.95 : 0), { ...o, len: (thick ? 0.075 : 0.125) * l, wide: 0.02, way: (_p, n) => [n.x * 0.15, -1, -0.12] });
  k.shag((q) => (q.part === 'neck' && q.s > 0.08 && q.s < 0.88 ? 0.95 : 0), { ...o, gap: 0.027, len: (thick ? 0.07 : 0.1) * l, wide: 0.0165, way: (_p, n) => [n.x * 0.25, -1, n.z > 0 ? 0.25 : -0.4] });
  if (!thick) k.shag((q) => (q.part === 'neck' && q.s > 0.12 && q.s < 0.95 && q.n.z > 0.45 ? 1 : q.part === 'trunk' && q.s > 0.88 && q.n.z > 0.4 ? 1 : 0), { ...o, gap: 0.026, len: 0.165 * l, wide: 0.018, rise: 0.3, way: () => [0, -1, 0.1] });
  k.shag((q) => (leg(q) ? 0.95 : 0), { ...o, gap: 0.026, len: (thick ? 0.075 : 0.07) * l, wide: 0.0165, rise: 0.16, way: () => [0, -1, -0.12] });
  k.shag((q) => ((q.part === 'trunk' || q.part === 'neck') && q.round > (thick ? 70 : 74) ? 0.95 : 0), { ...o, gap: 0.021, len: (thick ? 0.075 : 0.055) * l, wide: 0.014, rise: thick ? 0.5 : 0.55, droop: 0.25, way: (_p, n) => [n.x * 0.4, 0, -1] });
  if (thick) k.shag((q) => (q.part === 'head' && q.z < k.j('LeftEye')[2] - 0.02 ? 0.9 : 0), { ...o, gap: 0.02, len: 0.035 * l, wide: 0.012, way: (_p, n) => [n.x * 0.3, -0.8, -0.6] });
}
