import { Matrix4, Vector3 } from 'three';
import { sweep } from '../../core/builder';
import { clamp, hash, lerp, smoothstep, TAU } from '../../core/math';
import { box, cyl, lathe, sheet } from '../../core/prims';
import { APose, arc, blinks, CetBuild, chain, cetClips, cetFace, cetFlesh, cetParts, cetShape, CetShape, cetSkeleton, cetSpot, clip, float, fold, hold, keys, leap, lines, lip, moveFins, pegs, plunge, rope, S, shift, shoulder, spout, strand, undulate, wave, wet } from '../cetaceans';
import { Kit } from '../kit';
import { cells, cloud, edge, noise, RGB, spots, Spot, strokes } from '../paint';
import type { V3 } from '../skel';
import { at3, flank, hoop, lay, Place, rig, stud, SwimSkel, swimwear } from '../swimmers';
import { AnimalClip, registerSpecies, Traits, WearDef } from '../types';

const OPEN = 6;
const TAIL = [-0.2, -0.29, -0.365], SLOW = { much: 0.085, from: 0.36, head: 0.12, arms: 0.5, armRate: 0.4, soft: 0.5, bank: 18 };
const BUILDS: Record<string, CetBuild> = {
  // a stout one with arms a third as long as itself
  wing: {
    st: [S(0.452, 0.042, 0.027, 0.026, 0.004), S(0.42, 0.064, 0.035, 0.046, 0.002), S(0.33, 0.09, 0.05, 0.094), S(0.21, 0.113, 0.09, 0.136), S(0.07, 0.124, 0.12, 0.142), S(-0.07, 0.11, 0.118, 0.12), S(-0.19, 0.075, 0.09, 0.082), S(-0.29, 0.042, 0.06, 0.052), S(-0.37, 0.023, 0.037, 0.033), S(-0.405, 0.019, 0.025, 0.024)],
    head: 0.2, chest: [0.1], back: [-0.09], tail: TAIL, eye: { z: 0.232, round: -16, r: 0.0155, lid: 16, slant: -8 }, mouth: { corner: [-0.05, 0.236], tip: [-0.006, 0.462], sag: -0.018 },
    blow: 0.262, arm: [0.142, -34], fin: -0.1, pleats: { to: -0.04, high: -14, gap: 17 }, style: SLOW,
  },
  // the longest there ever was: a blade with a flat broad head
  long: {
    st: [S(0.47, 0.046, 0.024, 0.022, 0.002), S(0.435, 0.062, 0.029, 0.036), S(0.34, 0.076, 0.038, 0.066), S(0.22, 0.084, 0.062, 0.088), S(0.08, 0.087, 0.074, 0.09), S(-0.07, 0.078, 0.074, 0.076), S(-0.2, 0.056, 0.061, 0.056), S(-0.3, 0.033, 0.045, 0.039), S(-0.38, 0.019, 0.03, 0.026), S(-0.42, 0.015, 0.02, 0.019)],
    head: 0.19, chest: [0.09], back: [-0.1], tail: [-0.21, -0.3, -0.38], eye: { z: 0.232, round: -10, r: 0.0125, lid: 18, slant: -4 }, mouth: { corner: [-0.034, 0.238], tip: [-0.008, 0.485], sag: -0.013 },
    blow: 0.262, arm: [0.13, -36], fin: -0.215, pleats: { to: -0.05, high: -16, gap: 17 }, style: { ...SLOW, much: 0.075 },
  },
  // a third of it is forehead
  box: {
    st: [S(0.45, 0.086, 0.1, 0.07, 0.022), S(0.42, 0.093, 0.107, 0.077, 0.02), S(0.3, 0.103, 0.114, 0.088, 0.014), S(0.18, 0.112, 0.114, 0.108, 0.008), S(0.07, 0.122, 0.116, 0.128), S(-0.07, 0.112, 0.11, 0.116), S(-0.19, 0.076, 0.086, 0.08), S(-0.29, 0.043, 0.06, 0.052), S(-0.37, 0.024, 0.038, 0.034), S(-0.41, 0.019, 0.026, 0.025)],
    head: 0.15, chest: [0.07], back: [-0.1], tail: TAIL, eye: { z: 0.138, round: -26, r: 0.0155, lid: 22, slant: 8, out: 0.014 }, mouth: { corner: [-0.064, 0.158], tip: [-0.063, 0.4], sag: 0 },
    jaw: [[0.12, -0.094, 0.05, 0.026], [0.2, -0.093, 0.026, 0.0165], [0.3, -0.09, 0.0175, 0.0135], [0.392, -0.088, 0.0165, 0.0125]],
    blow: 0.43, arm: [0.082, -40], fin: -0.13, box: 0.12, style: { ...SLOW, head: 0.08, from: 0.42 },
  },
  // round as a tub, a mouth like a bridge
  arch: {
    st: [S(0.4, 0.03, 0.022, 0.03, 0.036), S(0.37, 0.054, 0.038, 0.078, 0.034), S(0.29, 0.092, 0.075, 0.128, 0.018), S(0.18, 0.124, 0.108, 0.15), S(0.05, 0.146, 0.128, 0.158), S(-0.08, 0.13, 0.126, 0.138), S(-0.2, 0.086, 0.096, 0.09), S(-0.3, 0.046, 0.062, 0.054), S(-0.37, 0.025, 0.038, 0.034), S(-0.405, 0.02, 0.026, 0.025)],
    head: 0.19, chest: [0.09], back: [-0.09], tail: TAIL, eye: { z: 0.196, round: -32, r: 0.0145, lid: 14, slant: -10 }, mouth: { corner: [-0.086, 0.212], tip: [0.02, 0.41], sag: -0.05 },
    blow: 0.232, arm: [0.12, -40], fin: -0.1, style: { ...SLOW, much: 0.08 },
  },
  // small, quick and pointed
  dart: {
    st: [S(0.462, 0.018, 0.018, 0.016, 0.002), S(0.42, 0.042, 0.029, 0.036), S(0.32, 0.076, 0.048, 0.076), S(0.19, 0.1, 0.085, 0.112), S(0.05, 0.108, 0.106, 0.12), S(-0.08, 0.096, 0.104, 0.104), S(-0.2, 0.064, 0.08, 0.073), S(-0.3, 0.036, 0.055, 0.048), S(-0.38, 0.02, 0.034, 0.03), S(-0.415, 0.017, 0.023, 0.022)],
    head: 0.19, chest: [0.09], back: [-0.1], tail: TAIL, eye: { z: 0.236, round: -12, r: 0.0165, lid: 14, slant: 2 }, mouth: { corner: [-0.04, 0.244], tip: [-0.004, 0.472], sag: -0.012 },
    blow: 0.268, arm: [0.142, -36], fin: -0.15, pleats: { to: 0.0, high: -18, gap: 17 }, style: { ...SLOW, much: 0.09 },
  },
  // an old boulder that swims
  knuckle: {
    st: [S(0.42, 0.034, 0.022, 0.03, 0.01), S(0.385, 0.06, 0.042, 0.062, 0.008), S(0.3, 0.086, 0.072, 0.1, 0.004), S(0.19, 0.108, 0.1, 0.126), S(0.05, 0.12, 0.118, 0.136), S(-0.08, 0.11, 0.115, 0.12), S(-0.2, 0.076, 0.09, 0.084), S(-0.3, 0.043, 0.061, 0.054), S(-0.37, 0.024, 0.038, 0.034), S(-0.405, 0.02, 0.026, 0.025)],
    head: 0.19, chest: [0.09], back: [-0.09], tail: TAIL, eye: { z: 0.216, round: -20, r: 0.0145, lid: 22, slant: -8 }, mouth: { corner: [-0.058, 0.228], tip: [-0.002, 0.432], sag: -0.026 },
    blow: 0.246, arm: [0.13, -38], fin: -0.13, style: SLOW,
  },
};
const shape = (t: Traits): CetShape => cetShape(t, BUILDS, OPEN);

/** The throat full of water, `k` 0 to 1 (a little under 0 presses it flat). */
const pouch = (p: APose, k: number): void => { if (p.skel.has('Throat')) p.scales.set('Throat', [1 + 0.42 * k, 1 + 0.95 * k, 1 + 0.1 * k]); };
/** Slow work of the long arms, `at` in rounds: never both at once. */
const row = (p: APose, at: number, k: number): void => { for (const [side, o] of [['L', 0], ['R', 0.12]] as const) moveFins(p, 'arm', { flap: 13 * k * wave(at + o), twist: 9 * k * wave(at + o + 0.25), curl: 12 * k * wave(at + o - 0.18) }, side); };
const CLIPS: Record<string, AnimalClip | null> = {
  ...cetClips(),
  SwimBack: null,
  Dart: null,
  Leap: null,
  Breach: clip('Breach', 'tricks', 5.2, false, (p, t, _u, a) => {
    // two thirds of forty tons out of the water, over on its back with one arm thrown wide, and down flat: nothing in it is quick
    const from = 1.6, l = leap(a, t, from, 0.6, 2.2), mid = (from + l.back) / 2, air = hold(t, from - 0.1, from + 0.3, l.back - 0.05, l.back + 0.35), after = hold(t, l.back, l.back + 0.3, l.back + 0.5, 5.1);
    p.y += plunge(l, t, from, 0.46, 5.2);
    p.up += keys(t, [[0, 0], [0.55, -26], [1.15, 34], [from, 70], [mid, 60], [l.back, 14], [l.back + 0.5, -5], [5.2, 0]]);
    p.roll += keys(t, [[0.9, 0], [from, 24], [mid, 82], [l.back, 158], [l.back + 0.5, 186], [4.9, 360]]);
    arc(p, -12 * hold(t, 0.2, 0.6, 0.8, 1.2) + 24 * air);
    undulate(p, t * 1.5, { much: 1.25 * hold(t, 0.3, 0.8, from - 0.1, from + 0.3) + 0.45 * hold(t, 3.9, 4.3, 4.7, 5.2), stride: a.gaits.swimfast.stride });
    moveFins(p, 'arm', { flap: 48 * air, sweep: 26 * hold(t, 0.3, 0.8, 1.3, from) - 14 * air, curl: 20 * air - 26 * after }, 'L');
    moveFins(p, 'arm', { flap: 20 * air, sweep: 26 * hold(t, 0.3, 0.8, 1.3, from) + 12 * air, curl: 8 * air - 18 * after }, 'R');
    pouch(p, 0.16 * air);
    p.blink(0.9 * hold(t, l.back - 0.1, l.back, l.back + 0.3, l.back + 0.7));
  }, { marks: { out: 1.6 } }),
  TailSlap: clip('Slap the water with its tail', 'tricks', 5.2, true, (p, t, u, a) => {
    // head down in the deep, the stem of the tail stands out of the water: up slowly, and down with all it has
    const up = (at: number) => keys(t, [[at, 0], [at + 1.25, 1], [at + 1.5, 1.04], [at + 1.78, -0.36], [at + 2.1, -0.1], [at + 2.6, 0]]), k = t < 2.6 ? up(0) : up(2.6), hit = hold(t, 1.7, 1.8, 1.84, 2.3) + hold(t, 4.3, 4.4, 4.44, 4.9);
    p.up -= 52 + 3 * wave(u * 2 + 0.2) - 5 * hit;
    p.y += 0.02 + 0.03 * k - 0.02 * hit;
    p.roll += 5 * wave(u);
    p.spine({ arch: 13 - 11 * k }).tail({ up: 17 * k - 4, curl: 46 * k - 4 });
    // (the flukes are late both ways)
    const late = t < 2.6 ? up(-0.14 + (t < 0.14 ? 2.6 : 0) * 0) : up(2.46);
    moveFins(p, 'tail', { flap: -20 * (late - k) + 9 * hit, curl: -30 * (late - k) + 12 * hit });
    row(p, u * 2, 1);
    moveFins(p, 'arm', { flap: 14 });
    p.head({ up: 9 }).blink(blinks(t, 2.3, 4.9));
    void a;
  }, { marks: { slap: 1.76, slap2: 4.36 } }),
  FlipperWave: clip('Wave a flipper', 'tricks', 6, true, (p, t, u, a) => {
    // on its side at the surface, one arm in the air: a wave, a wave, and a slap that is heard for miles
    const w = keys(t, [[0, 0], [0.8, 26], [1.7, -22], [2.6, 26], [3.5, -8], [4, 34], [4.35, -58], [4.8, -40], [6, 0]]), slap = hold(t, 4.22, 4.36, 4.45, 5);
    float(p, u, 1.3);
    p.roll += 74 + 7 * wave(u + 0.1) - 9 * slap;
    p.up += 3;
    arc(p, 8 + 4 * wave(u));
    moveFins(p, 'arm', { flap: 46 + w, sweep: -6, twist: 0.3 * w, curl: 0.55 * keys(t - 0.22, [[0, 0], [0.8, 26], [1.7, -22], [2.6, 26], [3.5, -8], [4, 34], [4.35, -58], [4.8, -40], [6, 0]]) }, 'L');
    moveFins(p, 'arm', { flap: 10 + 7 * wave(u * 2), curl: 6 * wave(u * 2 - 0.2) }, 'R');
    undulate(p, u * 2, { much: 0.3, stride: a.gaits.swim.stride });
    p.look(0, 10).blink(blinks(t, 1.9, 4.4));
  }, { marks: { slap: 4.32 } }),
  LungeFeed: clip('Lunge through a shoal', 'eat', 6, false, (p, t, _u, a) => {
    // up from below with the mouth wide open: the throat unfolds like an accordion, shuts, and the water is pressed out through the plates
    const open = keys(t, [[1, 0], [1.6, 0.9], [1.9, 1], [2.3, 0.9], [2.9, 0]]), full = keys(t, [[1.4, 0], [2.1, 0.85], [2.6, 1.1], [3, 1], [3.4, 0.93], [4.2, 0.55], [5.3, 0.02], [5.6, 0]]), drag = hold(t, 1.7, 2.2, 2.6, 3.4), press = hold(t, 3, 3.3, 5, 5.5);
    p.up += keys(t, [[0, 0], [0.7, -17], [1.5, 27], [2.3, 30], [3.2, 6], [4.2, -3], [6, 0]]);
    p.y += keys(t, [[0, 0], [0.8, -0.13], [2.2, 0.12], [3.2, 0.15], [4.6, 0.02], [6, 0]]);
    p.z += keys(t, [[0, 0], [0.8, -0.04], [1.7, 0.16], [2.3, 0.2], [3.3, 0.08], [6, 0]]);
    p.roll += 38 * hold(t, 1, 2, 2.5, 3.9);
    arc(p, 15 * open - 9 * drag);
    p.head({ up: 13 * open - 4 * press }).jaw(p.skel.has('Throat') ? 74 * open : 56 * open);
    pouch(p, full);
    undulate(p, t * 1.25, { much: 1.25 * hold(t, 0.3, 0.8, 1.6, 2.1) + 0.32 * hold(t, 2.6, 3.4, 5.2, 6), stride: a.gaits.swim.stride });
    fold(p, 0.7 * hold(t, 0.3, 0.7, 1.3, 1.7));
    moveFins(p, 'arm', { flap: 26 * drag, twist: 22 * drag, sweep: -12 * drag });
    p.blink(0.7 * hold(t, 1.6, 1.9, 2.4, 2.8)).look(0, 5 * open);
  }, { speed: 0.6, marks: { open: 1.6, shut: 2.9 } }),
  Blow: clip('Come up to blow', 'move', 5, false, (p, t, u, a) => {
    // the hole comes up first; out with it in one bang, a long breath in, and the whole back rolls after
    const k = Math.sin(Math.PI * u) ** 2;
    p.y += 0.12 * keys(t, [[0, 0], [0.5, -0.3], [1.6, 1], [2.6, 0.8], [4, -0.35], [5, 0]]);
    p.up += keys(t, [[0, 0], [0.9, 14], [1.8, 5], [2.9, -14], [4, -8], [5, 0]]);
    arc(p, -24 * hold(t, 1.8, 2.8, 3.2, 4.4));
    undulate(p, t * 0.6, { much: 0.6 * k, stride: a.gaits.swim.stride });
    fold(p, 0.4 * k);
    spout(p, t, 1.35, 1.9);
    p.head({ up: 5 * hold(t, 1.2, 1.4, 1.9, 2.5) }).blink(0.7 * hold(t, 1.25, 1.4, 1.7, 2.1));
    pouch(p, 0.1 * hold(t, 1.7, 2.1, 2.4, 3));
  }, { speed: 0.42, marks: { blow: 1.35 } }),
  Call: clip('Moan', 'voice', 3.8, false, (p, t, u, a) => {
    // one long note that slides down, and a short one after it: the mouth stays shut, the throat and the whole body carry it
    const n = hold(t, 0.4, 0.9, 1.8, 2.3), m = hold(t, 2.5, 2.7, 2.9, 3.3), k = Math.sin(Math.PI * u) ** 0.8, hum = n * wave(t * 5) + m * wave(t * 7);
    float(p, u, 0.5 * k);
    p.up += 11 * hold(t, 0.1, 0.8, 1.2, 2.3) - 6 * hold(t, 1.4, 2.2, 2.4, 3.6);
    p.head({ up: 9 * n - 7 * hold(t, 1.5, 2.2, 2.4, 3) + 8 * m, tilt: 5 * n }).spine({ arch: -7 * n });
    pouch(p, 0.2 * n + 0.17 * m + 0.03 * hum);
    p.scales.set('Head', [1 + 0.004 * hum, 1 + 0.004 * hum, 1]);
    moveFins(p, 'arm', { flap: 15 * n + 10 * m, curl: 8 * n });
    undulate(p, t * 0.5, { much: 0.4 * k, stride: a.gaits.swim.stride });
    p.blink(0.55 * n + 0.3 * m);
  }, { marks: { call: 0.5, answer: 2.55 } }),
  Sing: clip('Sing', 'voice', 12, true, (p, t, u, a) => {
    // the singer hangs head down in the blue with its arms spread, and rocks on its own bass
    const phrase = (at: number, long: number) => hold(t, at, at + 0.35, at + long - 0.4, at + long), low = phrase(0.6, 2.4) + phrase(6.6, 2.2), high = phrase(3.6, 0.9) + phrase(4.8, 0.9) + phrase(9.4, 1.7), v = low + high;
    float(p, u * 2, 1.4);
    p.up -= 58 + 4 * wave(u) - 6 * high + 4 * low;
    p.roll += 11 * wave(u + 0.2);
    p.left += 6 * wave(u + 0.45);
    arc(p, -10 - 9 * low + 9 * high);
    p.head({ up: 13 * high - 8 * low, left: 6 * wave(u * 2 + 0.1) });
    pouch(p, 0.2 * low + 0.12 * high + 0.03 * v * wave(t * 5));
    moveFins(p, 'arm', { flap: 24 + 8 * v, sweep: -10, curl: 7 * v });
    row(p, u * 2, 1.1);
    undulate(p, u * 4, { much: 0.22, stride: a.gaits.swim.stride });
    p.blink(0.4 + 0.45 * low);
  }, { marks: { low: 0.8, high: 3.7 } }),
  FlukeDive: clip('Show its flukes and dive', 'tricks', 7.4, false, (p, t, _u, a) => {
    // a last breath, the back goes over like a wheel, and the tail follows it up into the air, streams, and slides under
    const roll = keys(t, [[0, 0], [0.8, 10], [1.4, 4], [2.4, -40], [3.4, -80], [4.6, -86], [5.6, -40], [6.4, 8], [7.4, 0]]), over = hold(t, 1.4, 2.3, 2.7, 3.5), sink = keys(t, [[0, 0], [1, 0.1], [1.7, 0.13], [2.6, 0.06], [3.4, -0.02], [4.9, -0.7], [5.5, -0.62], [7.4, 0]]);
    p.up += roll;
    p.y += sink;
    p.z += 0.1 * hold(t, 1.4, 2.8, 3.4, 6.8);
    arc(p, -76 * over + 22 * hold(t, 5, 5.5, 5.9, 6.9));
    // the flukes trail behind, bent down by their own weight as they rise, and stand up straight at the last
    p.tail({ curl: 24 * hold(t, 2.9, 3.5, 3.9, 4.7) });
    moveFins(p, 'tail', { flap: -24 * hold(t, 2.4, 3, 3.3, 4), curl: -30 * hold(t, 2.4, 3.1, 3.5, 4.3) });
    undulate(p, t * 0.65, { much: 0.4 * hold(t, 0, 0.5, 1.4, 2.2) + 0.75 * hold(t, 4.9, 5.4, 6.6, 7.4), stride: a.gaits.swim.stride });
    fold(p, 0.7 * hold(t, 2.6, 3.4, 5, 6.2));
    spout(p, t, 0.75, 1.5);
    pouch(p, 0.12 * hold(t, 1.1, 1.5, 1.8, 2.4));
    p.blink(0.8 * hold(t, 0.7, 0.85, 1, 1.3));
  }, { speed: 0.35, marks: { blow: 0.75, flukes: 3.3 } }),
  Rest: clip('Lie at the surface', 'rest', 10, true, (p, t, u, a) => {
    // a log with a breath in it
    const b = hold(t, 2.6, 3.3, 3.8, 5.2);
    float(p, u, 1.4);
    p.y += 0.012 * b;
    p.up += 2 * b - 1;
    arc(p, -10 - 3 * wave(u) + 4 * b);
    row(p, u * 2, 0.45);
    moveFins(p, 'arm', { flap: -8 });
    undulate(p, u * 2, { much: 0.1, stride: a.gaits.swim.stride });
    spout(p, t, 3, 1.9, 0.7);
    pouch(p, 0.07 * hold(t, 3.4, 4, 4.6, 6));
    p.blink(0.55 + 0.45 * hold(t, 5.4, 5.8, 9.2, 9.7) - 0.4 * b);
  }, { marks: { blow: 3 } }),
  Sleep: clip('Sleep standing in the water', 'rest', 12, true, (p, _t, u) => {
    // whole families of them hang like this, noses up, as a wood stands
    p.y += 0.05 * wave(u) + 0.012 * wave(u * 3 + 0.2);
    p.x += 0.012 * wave(u + 0.3);
    p.up += 87 + 2.4 * wave(u + 0.15);
    p.roll += 17 * wave(u);
    p.left += 1.6 * wave(u + 0.4);
    arc(p, -7 + 3 * wave(u * 2));
    p.head({ up: -7 + 2 * wave(u + 0.3) });
    moveFins(p, 'arm', { flap: -16 + 4 * wave(u * 2), sweep: 24, curl: -9 + 4 * wave(u * 2 - 0.2) });
    moveFins(p, 'tail', { flap: 11 + 4 * wave(u * 2 + 0.3), curl: 12 + 6 * wave(u * 2 + 0.1) });
    p.blink(1);
  }),
  Attack: clip('Ram', 'fight', 2.8, false, (p, t, _u, a) => {
    // it takes a run, puts its head down and does not stop at what it hits
    const w = hold(t, 0, 0.7, 0.85, 1.2), s = keys(t, [[0.8, 0], [1.25, 1], [1.45, 0.92], [2.8, 0]]), hit = hold(t, 1.18, 1.27, 1.33, 1.9);
    p.z += -0.12 * w + 0.4 * s;
    p.up += -10 * w + 9 * hit;
    arc(p, 26 * w - 15 * hit);
    p.head({ up: 9 * w - 11 * hit });
    undulate(p, t * 1.7, { much: 1.35 * hold(t, 0.65, 0.95, 1.2, 1.5) + 0.4 * hold(t, 1.5, 1.8, 2.3, 2.8), stride: a.gaits.swimfast.stride });
    fold(p, keys(t, [[0, 0], [0.7, -0.9], [1.2, 1], [1.5, -0.8], [2.8, 0]]));
    p.blink(0.9 * hit);
  }, { marks: { hit: 1.24 } }),
};
/** A crust of small volcanoes on something worn, or on the whale itself. */
function barnacle(sink: ReturnType<Kit['sink']>, m: Matrix4, r: number, seed: number, skin: Place['skin']): void {
  const h = r * (0.9 + 0.5 * hash(seed));
  lathe(sink, [[r * 1.15, 0], [r * 0.9, h * 0.5], [r * 0.56, h], [r * 0.4, h * 0.94], [r * 0.3, h * 0.45], [0, h * 0.4]], m, skin, { cols: 8, warp: (p, a) => { p.multiplyScalar(1 + 0.07 * Math.sin(a * 4 + seed)); } });
}
const IRON = { kind: 'metal', color: '#6f787c' } as const, ROPE = { kind: 'cloth', color: '#c0a271' } as const;
const WEAR: WearDef[] = [
  {
    id: 'whale-crown', label: 'Sunken crown', about: 'Went down with a king on it. The barnacles moved in; the whale took it over.', slot: 'head',
    channels: { gold: { kind: 'metal', color: '#d9a93a' }, gem: { kind: 'plastic', color: '#b3263a' }, pearl: { kind: 'plastic', color: '#efe8d8' }, crust: { kind: 'plastic', color: '#cfc7ae' }, weed: { kind: 'cloth', color: '#5b7a3a' } },
    build(k) {
      const a = k.need('hat'), r = a.r * 1.06, s = k.on(a.bone), m = shift(k.stand('hat', { up: -r * 0.3 }), 0, 0, 0, -5, 0, 7), N = 7, peak = (q: number) => 0.78 + 0.62 * Math.pow(Math.abs(Math.cos((q * N) / 2)), 1.7), out = (y: number) => 1 + 0.13 * Math.max(0, y - 0.5);
      // the band and its points, cut out of one sheet and thick
      lathe(k.sink('gold'), [[0.94, 0.1], [1.0, 0.06], [1.02, 0.5], [1.02, 1], [0.955, 1], [0.95, 0.5], [0.94, 0.1]].map(([x, y]) => [x * r, y * r] as [number, number]), m, s, { cols: N * 8, warp: (p, q, i) => { if (i === 3 || i === 4) { const y = peak(q); p.y = y * r; p.x *= out(y); p.z *= out(y); } } });
      for (const y of [0.12, 0.52]) hoop(k, 'gold', m, r * 1.03, r * y, r * 0.05, s);
      for (let i = 0; i < N; i++) {
        const q = (i / N) * TAU, w = q + TAU / N / 2, y = peak(q);
        k.bead('pearl', at3(m, Math.cos(q) * r * out(y) * 0.99, r * (y + 0.06), Math.sin(q) * r * out(y) * 0.99), r * 0.105, s, { rows: 6, cols: 9 });
        k.bead(i % 2 ? 'pearl' : 'gem', at3(m, Math.cos(w) * r * 1.05, r * 0.32, Math.sin(w) * r * 1.05), i % 2 ? r * 0.075 : r * 0.12, s, { rows: 6, cols: 8 });
      }
      for (const [q, y, z] of [[0.4, 0.22, 0.13], [0.62, 0.12, 0.1], [0.5, 0.42, 0.085], [3.5, 0.2, 0.14], [3.75, 0.36, 0.1], [3.3, 0.4, 0.08], [3.9, 0.12, 0.09], [1.9, 0.6, 0.08], [2.1, 0.68, 0.07], [5.2, 0.25, 0.11], [5.4, 0.12, 0.08]]) barnacle(k.sink('crust'), stud({ p: at3(m, Math.cos(q) * r * 1.02, r * y, Math.sin(q) * r * 1.02), n: new Vector3(Math.cos(q), 0.15, Math.sin(q)).transformDirection(m) }), r * z, q * 9, s);
      // kelp caught on two of the points, down over its side
      for (const [q, l] of [[0.05, 1.5], [0.35, 1.05], [3.0, 1.25]]) { const c = [0.85, 0.5, 0.1, -0.2, -0.45].map((y, i) => { const p = at3(m, Math.cos(q + 0.12 * Math.sin(i * 1.9)) * r * (1.12 + 0.1 * i), r * (0.3 + y * l * 0.75), Math.sin(q + 0.12 * Math.sin(i * 1.9)) * r * (1.12 + 0.1 * i)), on = k.flesh.onto(p, true), d = p.clone().sub(on.p).dot(on.n); return d < r * 0.05 ? on.p.addScaledVector(on.n, r * 0.05) : p; }); strand(k, 'weed', c, (f) => [r * 0.022, r * (0.1 - 0.05 * f) * (0.75 + 0.25 * Math.sin(f * 26))], s, { cols: 6, up: new Vector3(Math.cos(q), 0, Math.sin(q)) }); }
    },
  },
  {
    id: 'whale-monocle', label: 'Monocle', about: 'A porthole on a gold chain, for reading ships\' names.', slot: 'face',
    channels: { gold: { kind: 'metal', color: '#d6ab45' }, glass: { kind: 'glass', color: '#cfe8ee', opacity: 0.14 } },
    build(k) {
      const e = k.rims[0], r = Math.max(e.r * 1.75, 0.022), s = k.on('Head'), c = new Vector3(...e.at), n = new Vector3(1, 0.06, 0.3).normalize(), on = k.flesh.hit(c.clone().addScaledVector(n, 0.2), n.clone().negate(), 0.3, true) ?? c, m = stud({ p: c.clone().addScaledVector(n, Math.max(e.r * 1.02, on.distanceTo(c) * 0.6)), n }, [0, 1, 0]);
      lathe(k.sink('gold'), [[0.92, -0.1], [1.04, -0.22], [1.16, -0.1], [1.16, 0.1], [1.04, 0.2], [0.92, 0.1], [0.92, -0.1]].map(([x, y]) => [x * r, y * r] as [number, number]), m, s, { cols: k.n(26) });
      lathe(k.sink('glass'), [[0.94, 0], [0.7, 0.07], [0.4, 0.11], [0, 0.13]].map(([x, y]) => [x * r, y * r] as [number, number]), m, s, { cols: k.n(22) });
      for (let i = 0; i < 6; i++) k.bead('gold', at3(m, Math.cos((i / 6) * TAU) * r * 1.04, r * 0.2, Math.sin((i / 6) * TAU) * r * 1.04), r * 0.07, s, { rows: 4, cols: 6 });
      // the chain hangs from the ring at the lower edge to a pin behind the eye
      const from = at3(m, 0, 0, -r * 1.3), z = c.z - r * 4.2, pin = flank(k, z, 14, r * 0.1), pts = Array.from({ length: 9 }, (_, i) => { const f = i / 8, p = from.clone().lerp(pin.p, f).add(new Vector3(0, -r * 1.7 * 4 * f * (1 - f) * 0.5, 0)), q = k.flesh.onto(p, true); return { p: q.p.addScaledVector(q.n, r * 0.14), n: q.n }; });
      chain(k, 'gold', [{ p: from, n: pts[0].n }, ...pts.slice(1)], r * 0.12, s);
      k.bead('gold', pin.p, r * 0.24, s, { rows: 6, cols: 9 });
    },
  },
  {
    id: 'whale-scarf', label: 'Endless scarf', about: 'Four harbours knitted at it for a winter. Its ends stream out behind.', slot: 'neck',
    channels: { wool: { kind: 'knit', color: '#c8433a' }, stripe: { kind: 'knit', color: '#f1e6cf' } },
    build(k) {
      const a = k.need('neck'), w = a.r * 0.46, t = a.r * 0.1, up = (d: number, o: number, ch: string, wide: number, off: number) => k.strap(ch, a.at.clone().addScaledVector(a.ahead, d), a.ahead.clone().add(new Vector3(0, o, 0)).normalize(), { wide, thick: t, off, round: true, skin: k.trunkAt });
      const one = up(0, 0.08, 'wool', w, 0.002);
      up(-w * 0.34, -0.1, 'wool', w * 0.86, t * 0.75);
      for (const d of [-0.28, 0.28]) up(d * w, 0.08, 'stripe', w * 0.13, t * 0.32);
      up(-w * 0.34, -0.1, 'stripe', w * 0.12, t * 1.05);
      // the knot on its left cheek, and two ends that lie back along the flank
      const at = one[Math.round(one.length * 0.2)], z0 = at.p.z, deg = (Math.atan2(at.p.y - a.at.y, at.p.x) * 180) / Math.PI;
      const put = (g: number, f: number, l: number) => flank(k, z0 - w * 0.3 - l * f, deg + g * 11 * Math.sin(Math.min(1, f * 1.4) * 1.57) + 5 * Math.sin(f * 7 + g), t * (0.9 + 0.5 * Math.sin(f * 9 + g) ** 2 + (g > 0 ? 0.5 : 0)));
      for (const [g, l] of [[1, a.r * 2.3], [-1, a.r * 1.8]]) {
        const n = 16, q = Array.from({ length: n + 1 }, (_, i) => put(g, i / n, l)), W = w * 0.36;
        sweep(k.sink('wool'), q.map((e) => e.p), (f) => [t * 0.36, W * (0.62 + 0.38 * Math.min(1, f * 3))], (_p, f) => q[Math.round(f * n)].skin, { cols: 8, caps: true, up: q[8].n });
        for (const f of [0.35, 0.47, 0.76, 0.88]) { const b = Array.from({ length: 5 }, (_, i) => put(g, f + (i - 2) * 0.011, l)); sweep(k.sink('stripe'), b.map((e) => e.p), () => [t * 0.46, W * 1.05], b[2].skin, { cols: 8, caps: true, up: b[2].n }); }
        // fringes
        const e = q[n], d = q[n].p.clone().sub(q[n - 1].p).normalize(), x = new Vector3().crossVectors(e.n, d).normalize();
        for (let i = -3; i <= 3; i++) { const p = e.p.clone().addScaledVector(x, (i / 3) * W * 0.86); strand(k, i % 2 ? 'stripe' : 'wool', [p, p.clone().addScaledVector(d, w * 0.2), p.clone().addScaledVector(d, w * 0.42).addScaledVector(e.n, -t * 0.2)], (f) => t * (0.3 - 0.12 * f), e.skin, { cols: 5 }); }
      }
      const kn = lay(k, at.p, t * 0.9);
      k.bead('wool', kn.p, [w * 0.34, w * 0.4, w * 0.34], kn.skin, { rows: 8, cols: 12 });
    },
  },
  {
    id: 'whale-ropes', label: 'Old whaler\'s rope', about: 'What is left of an argument: two turns of rope, a broken iron and the keg that was meant to tire it out.', slot: 'body',
    channels: { rope: ROPE, wood: { kind: 'leather', color: '#8a6238' }, iron: { kind: 'metal', color: '#7c6a5a' } },
    build(k) {
      const g = k.need('girth'), R = g.r, r = R * 0.06, ring = (d: number, tilt: number, off = 0.75) => k.ring(g.at.clone().add(new Vector3(0, 0, d)), new Vector3(tilt * 0.4, tilt, 1).normalize(), 40, r * off);
      const A = ring(R * 0.18, 0.12), B = ring(-R * 0.12, -0.16, 1.05);
      rope(k, 'rope', A, r, k.trunkAt, true);
      rope(k, 'rope', B, r, k.trunkAt, true);
      // the keg, lashed on high on its left: staves, two hoops at each end, a bung
      const c = flank(k, g.at.z + R * 0.02, 52, R * 0.3), m = shift(stud(c), 0, 0, 0, 90), h = R * 0.62, w = (y: number) => R * (0.36 - 0.075 * (y / h) ** 2 * 4 * 0.25 * 4);
      lathe(k.sink('wood'), [[0, -h * 0.86], [w(-h) * 0.86, -h * 0.86], [w(-h) * 0.88, -h], [w(-h), -h], ...[-0.6, -0.3, 0, 0.3, 0.6].map((v) => [w(v * h), v * h] as [number, number]), [w(h), h], [w(h) * 0.88, h], [w(h) * 0.86, h * 0.86], [0, h * 0.86]], m, c.skin, { cols: 30, warp: (p, a) => { const q = 1 - 0.035 * Math.pow(Math.abs(Math.cos(a * 7.5)), 12); p.x *= q; p.z *= q; } });
      for (const v of [-0.88, -0.5, 0.5, 0.88]) lathe(k.sink('iron'), [[w(v * h) * 1.0, -R * 0.045], [w(v * h) * 1.05, -R * 0.04], [w(v * h) * 1.05, R * 0.04], [w(v * h) * 1.0, R * 0.045]], shift(m, 0, v * h, 0), c.skin, { cols: 24 });
      k.bead('wood', at3(m, 0, 0, -w(0) * 1.0), [R * 0.07, R * 0.05, R * 0.07], c.skin, { rows: 5, cols: 8 });
      for (const v of [-0.22, 0.22]) rope(k, 'rope', Array.from({ length: 16 }, (_, i) => { const q = (i / 16) * TAU, p = at3(m, Math.cos(q) * (w(0) + r * 0.6), v * h, Math.sin(q) * (w(0) + r * 0.6)); return { p, n: p.clone().sub(at3(m, 0, v * h, 0)).normalize() }; }), r * 0.75, c.skin, true);
      // the iron: grown in long ago, its shaft snapped off short, a rope's end still on it
      const q = flank(k, g.at.z - R * 0.5, 148, -R * 0.05), d = q.n.clone().add(new Vector3(0, 0.1, -0.75)).normalize(), e = (l: number) => q.p.clone().addScaledVector(d, R * l);
      k.cord('iron', [e(-0.1), e(0.2), e(0.45)], R * 0.04, q.skin, { cols: 7 });
      k.cord('iron', [e(0.4), e(0.55)], R * 0.075, q.skin, { cols: 8 });
      k.cord('wood', [e(0.5), e(0.8), e(1.05)], R * 0.062, q.skin, { cols: 8 });
      for (let i = 0; i < 5; i++) { const a = i * 1.26, x = new Vector3(0, 1, 0).cross(d).normalize(), y = new Vector3().crossVectors(d, x), p = e(1.02).addScaledVector(x, Math.cos(a) * R * 0.035).addScaledVector(y, Math.sin(a) * R * 0.035); k.spike('wood', [p, p.clone().addScaledVector(d, R * (0.1 + 0.12 * hash(i))), p.clone().addScaledVector(d, R * (0.16 + 0.2 * hash(i)))], R * 0.028, q.skin, { steps: 2, cols: 5 }); }
      const near = A.reduce((b, p) => (p.p.distanceTo(e(0.3)) < b.p.distanceTo(e(0.3)) ? p : b)), hang = [0, 0.25, 0.5, 0.75, 1].map((f) => { const p = near.p.clone().lerp(e(0.34), f), o = k.flesh.onto(p, true); return { p: f > 0.7 ? p : o.p.addScaledVector(o.n, r * 0.8), n: o.n }; });
      rope(k, 'rope', hang, r * 0.7, q.skin);
      for (const f of [0.28, 0.36]) { const x = new Vector3(0, 1, 0).cross(d).normalize(), y = new Vector3().crossVectors(d, x); rope(k, 'rope', Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * TAU, o = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)); return { p: e(f).addScaledVector(o, R * 0.06), n: o }; }), r * 0.5, q.skin, true); }
    },
  },
  {
    id: 'whale-turret', label: 'Deck gun', about: 'Two barrels, a hatch and a signal flag, riveted to a plate and strapped on. The admiral was sure it would work.', slot: 'back',
    channels: { paint: { kind: 'metal', color: '#7f8f86' }, iron: { kind: 'metal', color: '#3c4346' }, strap: { kind: 'leather', color: '#5a3d2a' }, brass: { kind: 'metal', color: '#c9a24c' }, canvas: { kind: 'cloth', color: '#cdbd93' }, flag: { kind: 'cloth', color: '#c9372c' } },
    build(k) {
      rig(k, 'strap', 'brass', { wide: 0.2, round: 48 });
      const a = k.need('saddle'), s = k.on(a.bone), R = Math.min(a.r * 0.56, 0.072), m = shift(k.stand('saddle', { up: -R * 0.12 }), 0, 0, 0), S = (p: [number, number][]) => p.map(([x, y]) => [x * R, y * R] as [number, number]);
      lathe(k.sink('iron'), S([[1.42, -0.35], [1.42, 0.12], [1.36, 0.2], [0.9, 0.22]]), m, s, { cols: k.n(30) });
      for (let i = 0; i < 14; i++) { const q = (i / 14) * TAU; k.bead('brass', at3(m, Math.cos(q) * R * 1.24, R * 0.21, Math.sin(q) * R * 1.24), R * 0.065, s, { rows: 4, cols: 7 }); }
      lathe(k.sink('paint'), S([[1.02, 0.18], [1.02, 0.5], [1.08, 0.54], [1.08, 0.62], [0.9, 0.62]]), m, s, { cols: k.n(28) });
      // the house: a square with round corners, its face laid back
      const sq = (p: Vector3, q: number, i: number) => { const g = 1 / Math.pow(Math.abs(Math.cos(q)) ** 5 + Math.abs(Math.sin(q)) ** 5, 0.2); p.x *= g * 0.95; p.z = p.z * g * 1.05 - (p.z > 0 ? 0.3 * Math.max(0, p.y - 0.75 * R) * (i > 2 ? 1 : 0) : 0); };
      lathe(k.sink('paint'), S([[0.9, 0.62], [0.96, 0.66], [0.98, 0.95], [0.9, 1.3], [0.78, 1.42], [0, 1.44]]), m, s, { cols: 40, warp: sq });
      const row = (y: number, r: number) => { for (let i = 0; i < 20; i++) { const q = (i / 20) * TAU, p = new Vector3(Math.cos(q) * r * R, y * R, Math.sin(q) * r * R); sq(p, q, 3); k.bead('iron', p.applyMatrix4(m), R * 0.04, s, { rows: 3, cols: 6 }); } };
      row(0.76, 0.985);
      // the barrels: a canvas bag at the root, a sleeve, the tube, a swelling at the mouth
      for (const x of [-0.4, 0.4]) {
        const b = shift(m, x * R, R * 1.0, R * 0.78, 82);
        k.bead('canvas', at3(b, 0, R * 0.06, 0), [R * 0.3, R * 0.28, R * 0.24], s, { rows: 8, cols: 12, warp: (p) => { p.multiplyScalar(1 + 0.05 * Math.sin(p.z * 14)); } });
        lathe(k.sink('iron'), S([[0.21, 0.1], [0.21, 0.72], [0.165, 0.78], [0.145, 1.7], [0.2, 1.8], [0.2, 1.98], [0.115, 2.0], [0.11, 1.7], [0, 1.7]]), b, s, { cols: 14 });
        hoop(k, 'brass', b, R * 0.215, R * 0.6, R * 0.03, s);
      }
      // the hatch with its hinge, half open, and a sight; the aerial with a swallowtail
      const H = shift(m, R * 0.3, R * 1.42, -R * 0.35);
      lathe(k.sink('iron'), S([[0.36, -0.02], [0.36, 0.1], [0.28, 0.1], [0.27, 0.0], [0, 0.0]]), H, s, { cols: 18 });
      lathe(k.sink('paint'), S([[0.36, -0.04], [0.36, 0.03], [0.24, 0.09], [0, 0.1]]), shift(H, 0, R * 0.3, -R * 0.32, -62), s, { cols: 18 });
      box(k.sink('iron'), shift(m, -R * 0.45, R * 1.5, R * 0.1), [R * 0.24, R * 0.2, R * 0.34], s);
      const F = shift(m, -R * 0.62, R * 1.35, -R * 0.72);
      strand(k, 'iron', [at3(F, 0, 0, 0), at3(F, 0, R * 0.9, 0), at3(F, 0, R * 1.7, 0)], (f) => R * 0.05 * (1 - 0.5 * f), s, { cols: 6 });
      k.bead('brass', at3(F, 0, R * 1.74, 0), R * 0.07, s, { rows: 5, cols: 7 });
      for (const g of [1, -1]) sheet(k.sink('flag'), 6, 10, (u, v, p) => { const e = 1 - 0.32 * (1 - Math.abs(2 * v - 1)) * (u > 0.7 ? (u - 0.7) / 0.3 : 0); p.set(R * 0.16 * Math.sin(u * 5) * u + g * R * 0.008, R * (1.62 - 0.62 * v - 0.1 * u), -R * 1.15 * u * e).applyMatrix4(F); }, () => s, new Vector3(g, 0, 0));
    },
  },
  {
    id: 'whale-lighthouse', label: 'Lighthouse', about: 'Somebody took it for an island. The light is still lit every night.', slot: 'back',
    channels: { white: { kind: 'plastic', color: '#f3eee0' }, red: { kind: 'plastic', color: '#c23a2c' }, rock: { kind: 'felt', color: '#7d7a6e' }, grass: { kind: 'fur', color: '#6f8f45' }, iron: IRON, dark: { kind: 'metal', color: '#2d3538' }, light: { kind: 'glow', color: '#fff0a8' }, wood: { kind: 'leather', color: '#6d4a2c' }, rope: ROPE },
    build(k) {
      const a = k.need('saddle'), s = k.on(a.bone), R = Math.min(a.r * 0.52, 0.066), m = k.stand('saddle', { up: -R * 0.35 }), S = (p: [number, number][]) => p.map(([x, y]) => [x * R, y * R] as [number, number]), rough = (q: number, y: number) => 1 + 0.11 * Math.sin(q * 3 + 1 + y) + 0.07 * Math.sin(q * 7 + 2.3 * y) + 0.05 * Math.sin(q * 13);
      // the rock it stands on, with turf on top, lashed down
      lathe(k.sink('rock'), S([[2.15, -0.5], [2.05, 0.05], [1.75, 0.3], [1.6, 0.62]]), m, s, { cols: 26, warp: (p, q, i) => { const g = rough(q, i * 1.7); p.x *= g; p.z *= g * 1.25; } });
      lathe(k.sink('grass'), S([[1.66, 0.52], [1.6, 0.68], [1.2, 0.82], [0, 0.9]]), m, s, { cols: 26, warp: (p, q, i) => { const g = rough(q, 5); p.x *= g; p.z *= g * 1.25; p.y += R * 0.05 * Math.sin(q * 9 + i); } });
      for (const d of [-1.55, 1.5]) { const at = k.need('saddle').at.clone().add(new Vector3(0, 0, d * R)), c = flank(k, at.z, 90).p.add(flank(k, at.z, -90).p).multiplyScalar(0.5); rope(k, 'rope', k.ring(c, [0, 0, 1], 40, R * 0.09), R * 0.1, k.trunkAt, true); }
      // the tower, narrower as it goes up, in five bands
      const w = (y: number) => 0.92 - 0.12 * (y - 0.8) + 0.012 * (y - 0.8) ** 2, Y = [0.72, 1.32, 1.92, 2.52, 3.12, 3.7];
      for (let i = 0; i < 5; i++) lathe(k.sink(i % 2 ? 'red' : 'white'), S([[w(Y[i]), Y[i]], [w((Y[i] + Y[i + 1]) / 2), (Y[i] + Y[i + 1]) / 2], [w(Y[i + 1]), Y[i + 1]]]), m, s, { cols: k.n(24) });
      hoop(k, 'rock', m, R * w(0.8) * 1.02, R * 0.84, R * 0.09, s);
      // gallery, railing, lantern, roof
      lathe(k.sink('dark'), S([[0.55, 3.62], [0.88, 3.72], [0.92, 3.82], [0, 3.84]]), m, s, { cols: 22 });
      hoop(k, 'iron', m, R * 0.86, R * 4.2, R * 0.035, s);
      hoop(k, 'iron', m, R * 0.86, R * 4.02, R * 0.022, s);
      for (let i = 0; i < 10; i++) { const q = (i / 10) * TAU, x = Math.cos(q) * R * 0.86, z = Math.sin(q) * R * 0.86; k.cord('iron', [at3(m, x, R * 3.8, z), at3(m, x, R * 4.2, z)], R * 0.028, s, { cols: 5 }); }
      cyl(k.sink('light'), shift(m, 0, R * 4.2, 0), R * 0.44, R * 0.44, R * 0.76, s, 16);
      for (let i = 0; i < 6; i++) { const q = (i / 6) * TAU, x = Math.cos(q) * R * 0.46, z = Math.sin(q) * R * 0.46; k.cord('dark', [at3(m, x, R * 3.8, z), at3(m, x, R * 4.6, z)], R * 0.036, s, { cols: 5 }); }
      lathe(k.sink('red'), S([[0.4, 4.54], [0.64, 4.52], [0.62, 4.62], [0.36, 4.96], [0.1, 5.12], [0, 5.14]]), m, s, { cols: 22 });
      k.bead('dark', at3(m, 0, R * 5.22, 0), R * 0.11, s, { rows: 6, cols: 8 });
      // a door at the back, two windows up the front
      const pane = (q: number, y: number, r: [number, number], ch: string) => { const c = Math.cos(q), z = Math.sin(q), rr = w(y); k.bead(ch, at3(m, c * R * rr * 0.98, R * y, z * R * rr * 0.98), [Math.abs(c) * 0.05 * R + Math.abs(z) * r[0] * R, r[1] * R, Math.abs(z) * 0.05 * R + Math.abs(c) * r[0] * R], s, { rows: 6, cols: 10 }); };
      pane(-1.57, 1.12, [0.24, 0.36], 'wood');
      pane(1.57, 1.62, [0.13, 0.19], 'dark');
      pane(1.57, 2.82, [0.12, 0.17], 'dark');
      pane(0, 2.22, [0.12, 0.17], 'dark');
      pane(Math.PI, 2.22, [0.12, 0.17], 'dark');
    },
  },
  {
    id: 'whale-anchor', label: 'Anchor and chain', about: 'It once held a schooner. Now it keeps the tail company.', slot: 'tail',
    channels: { iron: { kind: 'metal', color: '#565c5e' }, rust: { kind: 'metal', color: '#8a5a3c' } },
    build(k) {
      const a = k.need('tail'), r = Math.max(0.0085, a.r * 0.24), pts = k.ring(a.at, a.ahead, 28, r * 0.75);
      chain(k, 'iron', pts, r, k.trunkAt, true);
      const low = pts[Math.round(pts.length * 0.5)], s = k.trunkAt(low.p), top = low.p.clone().add(new Vector3(0, -r * 0.6, 0)), drop = [0, 0.5, 1].map((f) => ({ p: top.clone().add(new Vector3(0, -r * 7 * f, -r * 0.8 * f)), n: new Vector3(0, 0, 1) }));
      chain(k, 'iron', drop, r * 0.9, s);
      // ring, stock with its balls, shank, arms with their palms
      const H = r * 11, c = drop[2].p.clone().add(new Vector3(0, -r * 1.2, 0)), at = (x: number, y: number, z: number) => c.clone().add(new Vector3(x * H, y * H, z * H));
      k.cord('iron', Array.from({ length: 13 }, (_, i) => at(0, Math.cos((i / 12) * TAU) * 0.13, Math.sin((i / 12) * TAU) * 0.13)), r * 0.42, s, { cols: 6 });
      strand(k, 'rust', [at(0, -0.1, 0), at(0, -0.55, 0), at(0, -1.02, 0)], (f) => r * (0.62 + 0.35 * f), s, { cols: 8 });
      k.cord('iron', [at(-0.36, -0.24, 0), at(0, -0.24, 0), at(0.36, -0.24, 0)], r * 0.46, s, { cols: 7 });
      for (const g of [-1, 1]) {
        k.bead('iron', at(0.38 * g, -0.24, 0), r * 0.75, s, { rows: 6, cols: 8 });
        strand(k, 'rust', [at(0, -1.02, 0), at(0, -0.99, 0.26 * g), at(0, -0.84, 0.44 * g), at(0, -0.64, 0.52 * g)], (f) => r * (0.95 - 0.5 * f), s, { cols: 7 });
        k.spike('iron', [at(0, -0.9, 0.36 * g), at(0, -0.72, 0.44 * g), at(0, -0.52, 0.52 * g)], r * 1.5, s, { flat: 0.3, tip: 0.1, cols: 8, up: new Vector3(0, 0.2, g) });
      }
    },
  },
];

/** The pleats of the throat: how deep in one a place is, 0 to 1, or -1 where there are none. They run from the chin back to the navel, narrower towards their ends. */
function pleat(s: CetShape, L: number, x: number, y: number, z: number): number {
  const q = s.b.pleats;
  if (!q) return -1;
  const e = s.h.at(z), a = (Math.atan2((y - e.y) / e.down, Math.abs(x) / e.w) * 180) / Math.PI, from = s.h.nose + 0.01, to = q.to * L;
  if (z > from || z < to - 0.02) return -1;
  // (under the lips, and further round towards the navel)
  const m = s.mouth, high = Math.min(q.high - 40 * smoothstep(to + 0.14 * L, to, z), z > m.corner[2] - 0.05 ? ((Math.atan2((lerp(m.corner[1], m.tip[1], clamp((z - m.corner[2]) / (m.tip[2] - m.corner[2]), 0, 1)) - e.y - 0.022) / e.down, 0.72) * 180) / Math.PI) : 90), v = (a + 90) / q.gap;
  if (a > high) return -1;
  const f = Math.abs(v - Math.floor(v) - 0.5) * 2;
  // (they give way to the arm)
  const [r0, r1] = s.fins[0].lines[0], arm = Math.hypot((z - (r0[2] + r1[2]) / 2) / 0.085, (y - r0[1]) / 0.055);
  return smoothstep(0.9, 1.25, arm) * smoothstep(0.3, 0.95, f) * smoothstep(to - 0.02, to + 0.05, z) * smoothstep(from, from - 0.04, z) * smoothstep(high, high - 7, a);
}
/** The knobs on a humpback's snout and on the front of its arms, and the crusts on a right whale's head: middle, and how wide. */
const KNOBS = new WeakMap<CetShape, { at: V3; r: number; h: number }[]>();
function knobs(s: CetShape, t: Traits): { at: V3; r: number; h: number }[] {
  let k = KNOBS.get(s);
  if (k) return k;
  k = [];
  const on = (z: number, round: number, r: number, h: number) => { const p = s.h.on(s.Z(z), round); k!.push({ at: p, r, h }); if (Math.abs(round - 90) > 1) k!.push({ at: [-p[0], p[1], p[2]], r, h }); };
  if (t.options.build === 'wing') {
    for (const z of [0.445, 0.405, 0.365, 0.325]) on(z, 90, 0.0105, 0.0105);
    for (const [z, a] of [[0.43, 48], [0.39, 42], [0.35, 38], [0.31, 38], [0.27, 40]]) on(z, a, 0.0105, 0.0105);
    for (const [z, a] of [[0.425, -34], [0.38, -34], [0.335, -36]]) on(z, a, 0.0105, 0.009);
    const f = s.fins[0].lines;
    for (let i = 0; i < 9; i++) { const v = 0.18 + i * 0.094, q = v * (f.length - 1), j = Math.min(f.length - 2, Math.floor(q)), u = q - j, p = [0, 1, 2].map((c) => lerp(f[j][0][c], f[j + 1][0][c], u)) as V3, r = 0.0135 * (1 - 0.35 * v); k.push({ at: p, r, h: r * 0.75 }, { at: [-p[0], p[1], p[2]], r, h: r * 0.75 }); }
  } else if (t.options.build === 'knuckle') for (let i = 0; i < 8; i++) { const p = s.h.top(s.Z(-0.165 - 0.024 * i)); k.push({ at: p, r: 0.0125, h: 0.011 * (1 - 0.06 * i) }); }
  else if (t.options.build === 'box') for (let i = 0; i < 6; i++) { const p = s.h.top(s.Z(-0.2 - 0.028 * i)); k.push({ at: p, r: 0.0125, h: 0.009 * (1 - 0.08 * i) }); }
  KNOBS.set(s, k);
  return k;
}
/** The rough white crusts of a right whale: on its bonnet, over its eyes, on its chin. 0 to 1. */
const CRUSTS: [number, number, number, number][] = [[0.405, 90, 0.036, 0.024], [0.345, 90, 0.018, 0.02], [0.292, 90, 0.02, 0.018], [0.235, 28, 0.02, 0.015], [0.225, -8, 0.018, 0.011], [0.345, -48, 0.03, 0.017], [0.29, -56, 0.022, 0.014]];
function crust(s: CetShape, x: number, y: number, z: number): number {
  let m = 0;
  for (const [a, r, l, w] of CRUSTS) { const p = s.h.on(s.Z(a), r), dz = (z - p[2]) / (l * s.size), d = Math.hypot(Math.abs(x) - p[0], y - p[1]) / (w * s.size); if (Math.abs(dz) < 1.6 && d < 1.6) m = Math.max(m, 1 - edge(Math.hypot(dz, d) + (noise(x, y, z, 0.012, 5) - 0.5) * 0.7, 0.95, 0.12)); }
  return m;
}

registerSpecies({
  id: 'whale',
  label: 'Whale',
  about: 'The giants: slow, old, and heard across half an ocean.',
  group: 'water',
  plan: 'swimmer',
  scale: 14,
  sliders: {
    long: { label: 'Length', min: 0.85, max: 1.2 },
    bulk: { label: 'Bulk', min: 0.78, max: 1.3 },
    head: { label: 'Head', min: 0.85, max: 1.25 },
    eyes: { label: 'Eyes', min: 0.7, max: 2 },
    flippers: { label: 'Flippers', min: 0.6, max: 1.35 },
    fin: { label: 'Back fin', min: 0.5, max: 1.6 },
    flukes: { label: 'Flukes', min: 0.7, max: 1.35 },
    barnacles: { label: 'Barnacles', min: 0, max: 1, def: 0.4 },
    scars: { label: 'Scars', min: 0, max: 1, def: 0 },
  },
  options: {
    build: { label: 'Build', values: Object.keys(BUILDS) },
    fin: { label: 'Back fin', values: ['hump', 'hook', 'sickle', 'none'] },
    flippers: { label: 'Flippers', values: ['wing', 'blade', 'fan', 'stub'] },
    flukes: { label: 'Flukes', values: ['wide', 'wedge', 'sickle'] },
  },
  patterns: ['cloak', 'marbled', 'wrinkled', 'bearded', 'banded', 'stony'],
  colors: { coat: '#3f4a55', dark: '#232b34', light: '#e9e8df', mark: '#7c8b97', eyes: '#3a2a1c', mouth: '#a7585f', gum: '#d59a97', baleen: '#c9b27a', barnacle: '#d8d2bd' },
  breeds: {
    humpback: { label: 'Humpback', about: 'Arms like wings, a chin full of pleats, and a song that takes half an hour.' },
    blue: { label: 'Blue whale', about: 'The biggest thing that has ever lived, and it eats what you can hardly see.', size: 1.85, options: { build: 'long', fin: 'hook', flippers: 'blade' }, body: { barnacles: 0, scars: 0, fin: 0.6, flukes: 0.86 }, pattern: 'marbled', colors: { coat: '#6d93ad', dark: '#3f6480', light: '#c4d6da', mark: '#9dbccb', baleen: '#2f343c' }, manner: { tempo: 0.72 } },
    sperm: { label: 'Sperm whale', about: 'A forehead with a whale behind it: dives a mile down and comes back with squid.', size: 1.15, options: { build: 'box', flippers: 'stub', flukes: 'wedge' }, body: { barnacles: 0, scars: 0.7 }, pattern: 'wrinkled', colors: { coat: '#6a645f', dark: '#3e3a39', light: '#d9d3c6', mark: '#928a80', eyes: '#2b2018', mouth: '#e2d3c2' } },
    right: { label: 'Right whale', about: 'A tub with a bridge for a mouth, and white crusts it wears like a bonnet.', size: 1.1, options: { build: 'arch', fin: 'none', flippers: 'fan' }, body: { barnacles: 0, scars: 0 }, pattern: 'bearded', colors: { coat: '#33373d', dark: '#1b1e23', light: '#e4dfd2', mark: '#5a6169', baleen: '#3b3a33' }, manner: { tempo: 0.8 } },
    minke: { label: 'Minke', about: 'The little one with a sharp nose and white cuffs.', size: 0.58, options: { build: 'dart', fin: 'sickle', flippers: 'blade', flukes: 'sickle' }, body: { barnacles: 0, scars: 0, fin: 0.62, flukes: 1.1 }, pattern: 'banded', colors: { coat: '#4b5560', dark: '#2b323b', light: '#f0eee6', mark: '#8a97a2' }, manner: { tempo: 1.05 } },
    grey: { label: 'Grey whale', about: 'Mottled as a harbour wall, and as much lives on it.', size: 0.95, options: { build: 'knuckle', fin: 'none', flippers: 'fan' }, body: { barnacles: 1, scars: 0.4, flippers: 0.85 }, pattern: 'stony', colors: { coat: '#7d8488', dark: '#4c5358', light: '#d6d5cb', mark: '#b3b6b2', baleen: '#e0cf9c' } },
    calf: { label: 'Humpback calf', about: 'Four metres of curiosity, and it never leaves its mother\'s side.', size: 0.4, body: { long: 0.86, bulk: 1.06, head: 1.14, eyes: 1.75, flippers: 0.86, flukes: 0.86, barnacles: 0, scars: 0, fin: 0.8 }, colors: { coat: '#5f6d79', dark: '#3f4b56', light: '#efede5', mark: '#93a1ab' }, manner: { tempo: 1.25 } },
    white: { label: 'White bull', about: 'Every scar on it is somebody\'s story, and it remembers all of them.', size: 1.35, options: { build: 'box', flippers: 'stub', flukes: 'wedge' }, body: { barnacles: 0.35, scars: 1, bulk: 1.06, head: 1.05 }, pattern: 'wrinkled', colors: { coat: '#e4dfd2', dark: '#aaa395', light: '#faf6ea', mark: '#c4bcab', eyes: '#8c2a1c', mouth: '#c98f86' }, manner: { tempo: 0.85 } },
  },
  clips: CLIPS,
  wear: [...WEAR, ...swimwear('whale', 'fish-lamp', 'fish-bow')],
  manner: { tempo: 0.82 },
  jawOpen: OPEN,
  fur: null,
  bare: ['feet'],
  channels: { spray: { kind: 'glow', color: '#eef8fb' }, baleen: { kind: 'leather', color: 'baleen' }, barnacle: { kind: 'plastic', color: 'barnacle' } },
  fine: (_x, _y, z, k) => (z > (k.skel as SwimSkel).at[k.skel.index.Head].z ? 1.6 : 1),
  skeleton: (t) => cetSkeleton(shape(t)),

  flesh(k) {
    const s = shape(k.traits), f = k.flesh, L = k.b('long'), o = k.opt('build'), { mouth: m, h } = s, ks = knobs(s, k.traits);
    cetFlesh(k, s);
    if (ks.length) f.relief((x, y, z) => { let v = 0; for (const { at, r, h: up } of ks) { const dx = x - at[0], dz = z - at[2]; if (dx > 3 * r || dx < -3 * r || dz > 3 * r || dz < -3 * r) continue; const d2 = (dx * dx + (y - at[1]) ** 2 + dz * dz) / (r * r); if (d2 < 7) v = Math.max(v, up * Math.exp(-d2)); } return v; }, 0.014);
    if (s.b.pleats) {
      f.relief((x, y, z) => { const v = pleat(s, L, x, y, z); return v > 0 ? -0.0075 * v : 0; }, 0.0075);
      // the throat goes with its own bone, most of it where it hangs lowest
      const was = f.weigh.bind(f), T = k.skel.index.Throat, J = k.skel.index.Jaw, to = s.Z(s.b.pleats.to);
      f.weigh = (x, y, z, out, list, trunkOnly) => {
        const r = was(x, y, z, out, list, trunkOnly);
        if (z > to && z < m.tip[2] && y < m.corner[1] + 0.05 && (!r.form || r.form.part === 'trunk')) {
          const e = h.at(z), deep = smoothstep(-0.1, 0.75, (e.y - y) / e.down), w = 0.92 * deep * smoothstep(to, to + 0.14 * L, z) * (1 - smoothstep(lerp(m.corner[2], m.tip[2], 0.25), m.tip[2] - 0.02, z));
          if (w > 0) { for (let i = 0; i < r.skin.length; i++) r.skin[i] *= 1 - w; r.skin[T] += w; void J; }
        }
        return r;
      };
    }
    f.both(() => {
      const a = lip(s, m.corner[2] + 0.004, 0);
      f.crease([[a[0], a[1], a[2] + 0.02], [a[0] + 0.002, a[1] - 0.001, a[2] - 0.006], [a[0] + 0.004, a[1] - 0.012, a[2] - 0.022]], 0.0065, 0.007, null);
      if (o !== 'box') {
        // the lower lip stands out like the rim of a boat; the ridge along the snout, the sides of the splash guard
        f.crease([0.12, 0.35, 0.6, 0.85].map((u) => { const q = lip(s, lerp(m.corner[2], Math.min(h.nose, m.tip[2]), u), -1); return [q[0] * 1.01, q[1] - 0.012, q[2]] as V3; }), 0.011, -0.0055, null);
        f.crease([[0.013, s.blow[1] - 0.001, s.blow[2] - 0.014], [0.0155, s.blow[1] + 0.002, s.blow[2] + 0.012], [0.004, h.top(s.blow[2] + 0.045)[1], s.blow[2] + 0.045]], 0.008, -0.0085, null);
      } else {
        // the seam of the box over the jaw, a groove along the head
        f.crease([0.4, 0.3, 0.2].map((z) => h.on(s.Z(z), 34)), 0.018, 0.0035, null);
        f.crease([0.16, 0.15, 0.13].map((z, i) => h.on(s.Z(z), [34, 6, -10][i])), 0.012, 0.004, null);
      }
    });
    if (o !== 'box') f.crease([s.blow[2] + 0.05, lerp(s.blow[2], h.nose, 0.6), h.nose].map((z) => h.top(z)), 0.008, -0.0055, null);
    if (o === 'arch') f.relief((x, y, z) => { const c = z > s.Z(0.16) ? crust(s, x, y, z) : 0; return c > 0 ? c * (0.0035 + 0.006 * noise(x, y, z, 0.011, 3)) : 0; }, 0.0095);
  },

  paint(p, c, t) {
    const s = shape(t), q = cetSpot(p, s, t), { hi, z, wild, fin, trunk } = q, L = t.body.long, pat = t.pattern, under = fin === 'Flipper' || fin === 'Fluke' ? 1 - edge(p.ny, -0.3, 0.2) : 0, n = cloud(p.x, p.y, p.z, 0.09, t.seed), sh = trunk ? shoulder(p, s, 0.056) : 0;
    p.set(c.coat);
    const pl = trunk ? pleat(s, L, p.x, p.y, p.z) : -1;
    if (pat === 'cloak') {
      if (trunk) p.mix(c.dark, 0.8 * edge(hi, 0.3 + wild * 1.6, 0.08)).mix(c.mark, 0.35 * edge(n, 0.6, 0.03) * (1 - edge(hi, 0.35, 0.2))).mix(c.light, 0.9 * (1 - edge(hi, -0.62 + wild * 1.4, 0.05)) * edge(cloud(p.x, p.y, p.z, 0.05, t.seed + 4), 0.36, 0.04) * (1 - sh));
      // white under its arms and on the back of its tail, blotted: no two are alike
      const blot = edge(cloud(p.x, p.y, p.z, 0.06, t.seed + 8), 0.42, 0.03);
      if (fin === 'Flipper') p.mix(c.light, Math.max(under, 0.95 * edge(p.s + wild * 0.5, 0.42, 0.06) * edge(noise(p.x, p.y, p.z, 0.03, t.seed + 1), 0.24, 0.06)) * edge(p.s, 0.2 + wild * 0.3, 0.05));
      if (fin === 'Fluke') p.mix(c.dark, 0.7).mix(c.light, under * blot * (1 - edge(p.s, 0.86, 0.06)));
      if (fin === 'Dorsal') p.mix(c.dark, 0.8);
    } else if (pat === 'marbled') {
      if (trunk || fin) p.mix(c.mark, 0.62 * edge(n, 0.53, 0.025)).mix(c.dark, 0.45 * (1 - edge(cloud(p.x, p.y, p.z, 0.06, t.seed + 6), 0.4, 0.025))).mix(c.light, 0.5 * spots(p, 0.05, 0.2, t.seed) * edge(noise(p.x, p.y, p.z, 0.16, t.seed + 2), 0.45, 0.1));
      if (trunk) p.mix(c.dark, 0.6 * edge(p.z, s.eye[2] + 0.02, 0.05) * edge(hi, -0.1, 0.1)).mix(c.light, 0.35 * (1 - edge(hi, -0.55 + wild, 0.06)));
      p.mix(c.light, 0.6 * under);
    } else if (pat === 'wrinkled') {
      if (trunk || p.part === 'jaw') {
        p.mix(c.mark, 0.5 * (1 - edge(hi, 0.05 + wild * 2, 0.08))).mix(c.dark, 0.5 * edge(hi, 0.62 + wild, 0.1));
        // skin like a dried plum from behind the head to the tail: long folds that waver, broken, and close together
        if (z < 0.13 && z > -0.36) { const v = hi * 8 + 3 * noise(p.x, p.y, p.z, 0.075, 3) + 1.2 * noise(p.x, p.y, p.z, 0.03, 8) + 0.35 * Math.sin(z * 46 + hi * 9), i = Math.floor(v), g = noise(i * 7.1, hi * 0.2, p.z, 0.06, 5), w = 0.11 * smoothstep(0.42, 0.66, g); p.tone(1 - 0.42 * (1 - edge(Math.abs(v - i - 0.5), w, 0.07)) * (w > 0.01 ? 1 : 0)).mix(c.light, 0.28 * (1 - edge(Math.abs(v - i - 0.78), w * 0.8, 0.07)) * (w > 0.02 ? 1 : 0)); }
        // white lips
        const near = lip(s, clamp(p.z, s.mouth.corner[2], s.mouth.tip[2]), 0);
        if (p.z > s.mouth.corner[2] - 0.01) p.mix(c.light, 0.9 * (1 - edge(Math.abs(p.y - near[1]) + 0.02 * wild, 0.017, 0.006)) * (p.z < s.mouth.tip[2] + 0.02 ? 1 : 0));
        p.mix(c.light, 0.5 * edge(n, 0.68, 0.03) * (hi < 0.1 ? 1 : 0));
        // the rings that squids have left on its brow
        if (t.body.scars > 0 && z > 0.17) { const e = cells(p.x, p.y, p.z, 0.075, t.seed + 1, 0.9); if (e.id < 0.75 * t.body.scars) p.mix(hi > 0 ? c.light : c.dark, 0.6 * (1 - edge(Math.abs(e.d - 0.16 - 0.1 * e.id), 0.028, 0.03))); }
      }
      if (fin) p.mix(c.dark, 0.4 * edge(p.s, 0.6 + wild, 0.1));
    } else if (pat === 'bearded') {
      if (trunk) p.mix(c.mark, 0.4 * edge(n, 0.62, 0.03)).mix(c.dark, 0.5 * edge(hi, 0.4 + wild, 0.1)).mix(c.light, 0.95 * (1 - edge(Math.hypot((z - 0.0) / 0.12, (hi + 1) / 0.4) + wild * 2, 1, 0.08)));
      const k = z > 0.16 ? crust(s, p.x, p.y, p.z) : 0;
      p.mix(c.light, k).tone(1 - 0.4 * k * edge(noise(p.x, p.y, p.z, 0.0095, 3), 0.52, 0.06));
    } else if (pat === 'banded') {
      if (trunk) p.mix(c.dark, 0.85 * edge(hi, 0.28 + wild + 0.35 * Math.sin(z * 16 + 0.6), 0.05)).mix(c.mark, 0.75 * (1 - edge(Math.hypot((z - 0.0 - 0.09 * hi) / 0.12, (hi - 0.08) / 0.26) + wild * 1.6, 1, 0.08))).mix(c.light, (1 - edge(hi, -0.28 + wild * 0.8 - 0.12 * Math.sin(z * 14), 0.05)) * (1 - sh));
      if (fin === 'Flipper') p.mix(c.dark, 0.7).mix(c.light, edge(p.s, 0.3 + wild * 0.3, 0.04) * (1 - edge(p.s, 0.66 + wild * 0.3, 0.04)));
      if (fin && fin !== 'Flipper') p.mix(c.dark, 0.8).mix(c.light, 0.9 * under * (1 - edge(p.s, 0.8, 0.06)));
    } else {
      p.mix(c.dark, 0.6 * edge(n, 0.52, 0.03)).mix(c.mark, 0.8 * (1 - edge(cloud(p.x, p.y, p.z, 0.05, t.seed + 5), 0.42, 0.03))).mix(c.light, 0.8 * spots(p, 0.042, 0.27, t.seed) * edge(noise(p.x, p.y, p.z, 0.12, t.seed), 0.4, 0.1)).mix(c.light, 0.7 * spots(p, 0.017, 0.24, t.seed + 3) * edge(noise(p.x, p.y, p.z, 0.09, t.seed + 7), 0.5, 0.1));
      if (trunk) p.mix(c.dark, 0.35 * edge(hi, 0.7 + wild, 0.1));
    }
    if (pl > 0) p.mix(pat === 'cloak' || pat === 'banded' ? c.dark : c.dark, 0.72 * edge(pl, 0.55, 0.3));
    // the knobs are paler, each with a hair in the middle
    if (t.options.build === 'wing') for (const k of knobs(s, t)) { const d = Math.hypot(p.x - k.at[0], p.y - k.at[1], p.z - k.at[2]); if (d < k.r * 1.6) p.mix(c.mark, 0.55 * (1 - edge(d, k.r * 1.05, k.r * 0.4))).tone(1 - 0.6 * (1 - edge(d, k.r * 0.32, k.r * 0.2))); }
    if (fin) p.tone(1 - 0.22 * edge(p.s, 0.84, 0.1));
    if (t.body.scars > 0 && trunk) scar(p, c, t, hi);
    p.tone(1 - 0.18 * lines(p, q, 0.22, t.seed) * (trunk ? 1 : 0)).tone(1 - 0.14 * strokes(p, 0.09, 0.02, 0.2, 3) * (fin ? 1 : 0));
    wet(p, q, s, c.light, 0.34);
    cetFace(p, s, c, pat === 'wrinkled' ? 0.35 : 0.5, 0.024);
  },

  parts(k) {
    const s = shape(k.traits), o = k.opt('build'), b = s.b;
    cetParts(k, s, { iris: 0.84, pupil: 0.55, hat: o === 'box' ? 0.36 : b.blow - 0.03, collar: b.arm[0] + (o === 'box' ? 0.018 : 0.05), girth: b.arm[0] - 0.13, saddle: b.arm[0] - 0.05, plume: o === 'box' ? 0.34 : 0.36, twin: o !== 'box', tilt: o === 'box' ? 0.5 : 0 });
    if (o === 'box') pegs(k, s, 11, 0.013, { upper: false, from: 0.95, to: 0.3, thick: 0.4, lean: 0 });
    else baleen(k, s);
    if (k.b('barnacles') > 0) barnacles(k, s, k.b('barnacles'));
  },
});

/** Long pale lines of old fights, and round dents. */
function scar(p: Spot, c: Record<string, RGB>, t: Traits, hi: number): void {
  const e = cells(p.x, p.y, p.z, 0.15, t.seed + 12, 0.8);
  if (e.id > 0.7 * t.body.scars) return;
  const a = e.id * 40, u = Math.cos(a) * e.z + Math.sin(a) * e.y, v = -Math.sin(a) * e.z + Math.cos(a) * e.y, d = 1 - edge(Math.abs(v + 0.12 * Math.sin(u * 5 + a)), 0.022 * (1 - u * u * 6), 0.014);
  p.mix(c.light, 0.75 * d * (1 - edge(Math.abs(u), 0.36, 0.04)) * edge(hi, -0.6, 0.1)).tone(1 - 0.3 * (1 - edge(Math.abs(v + 0.12 * Math.sin(u * 5 + a) - 0.05), 0.016, 0.014)) * (1 - edge(Math.abs(u), 0.34, 0.04)));
}
/** A curtain of plates that hangs from the upper jaw, each frayed on its inside. */
function baleen(k: Kit, s: CetShape): void {
  const { corner: c, tip: p } = s.mouth, z1 = lerp(c[2], Math.min(p[2], s.h.nose), 0.84), deep = k.opt('build') === 'arch' ? 0.06 : 0.019, n = 22, skin = k.on('Head');
  k.sides((sd) => {
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n, z = lerp(z1, c[2] + 0.02, f), q = lip(s, z, 1, 0.2), l = deep * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, f * 1.05 + 0.08)) ** 0.7);
      k.spike('baleen', [[q[0] * sd, q[1] + 0.002, z], [q[0] * 1.0 * sd, q[1] - l * 0.5, z - 0.001], [q[0] * 0.92 * sd, q[1] - l, z - 0.003]], ((z1 - c[2]) / n) * 0.52, skin, { steps: 3, tip: 0.55, cols: 6, flat: 0.5, up: new Vector3(1, 0, 0) });
    }
  });
}
/** Small volcanoes in clusters: on its chin and brow, on the tips of its flippers and its tail, along its back. */
function barnacles(k: Kit, s: CetShape, much: number): void {
  const sink = k.sink('barnacle'), put = (at: Place, r: number, seed: number) => barnacle(sink, stud(at, [0.2, 0.1, 1], { up: -r * 0.25 }), r, seed, at.skin);
  const grey = k.opt('build') === 'knuckle', on: [number, number, number][] = grey ? [[0.37, 60, 7], [0.3, 100, 8], [0.26, 40, 6], [0.33, 150, 6], [0.2, 118, 5], [0.12, 70, 6], [0.02, 105, 6], [-0.1, 60, 5], [-0.2, 110, 5], [0.34, -20, 5], [0.05, 160, 4]] : [[0.4, -60, 7], [0.36, -125, 6], [0.3, 122, 6]];
  on.forEach(([z, a, n], g) => { for (let i = 0; i < Math.round(n * Math.min(1, much * 1.4)); i++) { const w = i * 2.4 + g, d = 0.0105 * Math.sqrt(i); put(flank(k, s.Z(z) + Math.cos(w) * d, a + (Math.sin(w) * d * 57) / 0.1, 0), 0.0052 * (1.15 - 0.6 * hash(i * 3.1 + g)) * (0.8 + 0.4 * much), i + g * 9); } });
  // on the fins they sit along the edge
  for (const f of s.fins) if (f.pair) for (const sd of [1, -1]) for (let i = 0; i < 5 * much + 2; i++) { const e = f.lines[f.lines.length - 1], r = f.lines[f.lines.length - 2], u = 0.25 + 0.7 * hash(i * 2.7 + sd), v = 0.12 + 0.5 * hash(i * 5.3 + sd), q = new Vector3(...e[0]).lerp(new Vector3(...e[1]), v).lerp(new Vector3(...r[0]).lerp(new Vector3(...r[1]), v), u), at = k.flesh.onto([q.x * sd, q.y + 0.03, q.z]); put({ p: at.p, n: at.n, skin: k.skinAt(at.p) }, 0.0042 * (0.7 + 0.5 * hash(i)), i); }
}
