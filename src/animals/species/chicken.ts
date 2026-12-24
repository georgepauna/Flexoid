import { Matrix4, Vector3 } from 'three';
import { addGrid, sweep } from '../../core/builder';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { lathe, sheet } from '../../core/prims';
import { Barb, barb, beak, beakTo, bird, birdOf, BirdJoints, BIRD_CHANNELS, claws, cloth, dangle, feather, globe, headAt, hem, legs, neckTo, places, plumage, press, ribbon, scales, shapedBird, tailFan, trunk, tufts, wing } from '../birds';
import { alive, beat, brood, carried, dangling, darts, fan, over, settle, toes, wings } from '../clips/bird';
import { curve, Kit, v3 } from '../kit';
import { cells, edge, noise, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, ring, wave } from '../pose';
import type { V3 } from '../skel';
import { AnimalClip, ClipContext, ClipKind, registerSpecies, Traits, WearDef } from '../types';

/** A laying hen as she stands, 1 unit from the ground to her comb. */
const HEN: BirdJoints = {
  body: [0.485, -0.01], hips: [0.485, -0.12], chest: [0.485, 0.1],
  neck: [[0.6, 0.155], [0.675, 0.195], [0.74, 0.21]], head: [0.8, 0.22], jaw: [0.797, 0.262], beak: [0.788, 0.378],
  eye: [0.0385, 0.826, 0.27],
  tail: [[0.58, -0.265], [0.675, -0.345], [0.77, -0.41], [0.85, -0.47]],
  leg: { x: 0.08, foot: 0.085, hip: [0.44, -0.03], knee: [0.325, 0.055], hock: [0.195, -0.055], ball: [0.022, 0.012] },
  wing: { x: [0.09, 0.14, 0.138, 0.15], shoulder: [0.59, 0.105], elbow: [0.55, -0.11], wrist: [0.455, 0.1], tip: [0.41, -0.03], lie: [-92, -87, -80, -78, -76] },
};
/** A chick a few days old: a head on a ball. */
const CHICK: BirdJoints = {
  body: [0.4, -0.02], hips: [0.4, -0.11], chest: [0.42, 0.06],
  neck: [[0.52, 0.06], [0.58, 0.075]], head: [0.64, 0.085], jaw: [0.632, 0.18], beak: [0.624, 0.335],
  eye: [0.094, 0.702, 0.185],
  tail: [[0.44, -0.25], [0.48, -0.32]],
  leg: { x: 0.09, foot: 0.1, hip: [0.34, -0.03], knee: [0.25, 0.03], hock: [0.15, -0.05], ball: [0.024, 0.02] },
  toes: { In: [0.1, -36], Mid: [0.13, -2], Out: [0.105, 34], Back: [0.055, 168] },
  wing: { x: [0.14, 0.185, 0.185, 0.175], shoulder: [0.5, 0.06], elbow: [0.47, -0.07], wrist: [0.41, 0.05], tip: [0.38, -0.04], lie: [-86, -80, -72, -70, -68] },
};
const headOf = (t: Traits): number => (t.options.age === 'chick' ? 1 : 1.14) * t.body.head * (1 + 0.2 * t.toon);
const chick = (t: Traits): boolean => t.options.age === 'chick';
const jointsOf = (t: Traits): BirdJoints => {
  const b = t.body;
  return shapedBird(chick(t) ? CHICK : HEN, { legs: b.legs, neck: b.neck, tail: b.tail, wing: b.wings, head: headOf(t), wide: 0.55 + 0.45 * b.bulk, stance: b.stance, toes: 0.6 + 0.4 * b.legs });
};
const FACE = new WeakMap<Traits, BirdJoints>();
const faceOf = (t: Traits): BirdJoints => { let j = FACE.get(t); if (!j) FACE.set(t, (j = jointsOf(t))); return j; };

// ---- its own ways ----------------------------------------------------------------------------------------------------------------------------------
const clip = (label: string, kind: ClipKind, length: number, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
const cock = (a: ClipContext) => a.options.tail === 'sickles', babe = (a: ClipContext) => a.options.age === 'chick';
const level = (a: ClipContext) => a.manner.head ?? 0;
/** One cluck at `t` = 0: the head jerked up and ahead, the beak open for a blink of an eye, the throat behind it. */
const buk = (t: number, long = 0.12): number => hold(t, -0.06, 0, long * 0.5, long * 0.5 + 0.12);

/** A crow, 3.2 seconds from its `t` = 0: two claps of the wings, up on his toes, all of the neck in it, and a bow at the end. */
function crow(p: APose, t: number, a: ClipContext): void {
  const low = hold(t, 0, 0.25, 0.3, 0.5), flap = hold(t, 0.2, 0.36, 0.86, 1.06), sing = keys(t, [[0.85, 0], [1.12, 1], [2.2, 1], [2.5, 0]]), arch = keys(t, [[1.1, 0], [1.5, 1], [2.2, 1], [2.5, 0]]), end = hold(t, 2.2, 2.42, 2.5, 2.9);
  p.y += -0.13 * low + 0.1 * sing;
  p.up += -7 * low + 15 * flap * 0.6 + 19 * sing - 7 * end;
  p.leg('*', { tip: 20 * sing + 14 * flap });
  // up, then over ahead as the voice breaks on the last of it
  const N = headAt(p, { up: 0.32 * sing + 0.1 * flap - 0.18 * low - 0.2 * end, ahead: -0.16 * sing + 0.24 * arch + 0.16 * low + 0.2 * end }).add(new Vector3(0, p.y * a.L * 0.8, 0));
  neckTo(p, a.L, N, { up: level(a) + 34 * sing - 12 * arch - 6 * end, tilt: 1.5 * sing * wave(t * 9), arch: 0 });
  p.jaw(34 * keys(t, [[0.98, 0], [1.1, 0.7], [1.3, 0.55], [1.5, 1], [2.1, 0.9], [2.3, 0]]) + 3 * sing * wave(t * 13));
  const f = beat(Math.max(0, t - 0.3) * 3.4, { up: 34, down: 26, fold: 0.6 }, 1, 82), s = settle(p, t - 2.45);
  wings(p, a, { ...f, raise: f.raise! * flap + 9 * sing * (1 - flap) + s.raise!, spread: 0.72 * flap + s.spread!, bend: f.bend! * flap });
  p.tail({ up: 10 * sing - 14 * flap - 8 * end });
  fan(p, 12 * sing);
  p.breathe(t * 1.2, sing * 1.5);
  p.blink(Math.max(0.85 * arch, blinks(t, 2.6)));
}
/** A hen's cackle: three small ones, and the big one that the yard is to hear. */
function cackle(p: APose, t: number, a: ClipContext): void {
  const small = buk(t - 0.3) + buk(t - 0.62) + buk(t - 0.9) + 0.7 * buk(t - 2.05), big = hold(t, 1.08, 1.24, 1.62, 1.86), up = hold(t, 0.1, 0.4, 1.7, 2.3);
  p.up += 4 * up + 5 * big;
  p.leg('*', { tip: 9 * big });
  p.y += 0.05 * big;
  neckTo(p, a.L, headAt(p, { up: 0.1 * up + 0.1 * small + 0.2 * big, ahead: 0.05 * up + 0.13 * small + 0.02 * big }).add(new Vector3(0, p.y * a.L * 0.7, 0)), { up: level(a) + 5 * small + 26 * big, left: darts(t, [[0, 0], [0.2, 9], [0.75, -7], [1.9, 14], [2.4, 0]]) });
  p.jaw(17 * small + 30 * big + 3 * big * wave(t * 11));
  p.tail({ up: 7 * small + 9 * big });
  wings(p, a, { raise: 5 * small + 15 * big, spread: 0.07 * big });
  p.blink(Math.max(0.5 * big, blinks(t, 0.76, 2.2)));
}
/** Peep, peep, peep: all of it is in it. */
function peep(p: APose, t: number, a: ClipContext): void {
  const n = [0.3, 0.72, 1.14, 1.75, 2.12].reduce((s, b) => s + hold(t, b - 0.08, b, b + 0.1, b + 0.22), 0);
  p.up += 9 * n;
  p.y += 0.05 * n;
  neckTo(p, a.L, headAt(p, { up: 0.05 + 0.16 * n, ahead: 0.05 * n }), { up: 15 * n, left: darts(t, [[0, 0], [0.55, 18], [1.5, -20], [2.4, 0]]) });
  p.jaw(27 * n);
  wings(p, a, { raise: 26 * n, spread: 0.3 * n });
  p.blink(0.35 * n);
}
/** A foot put forward and raked back through the litter, from `t` = 0 to 0.62; the weight has to be on the other one. */
function rake(p: APose, id: 'L' | 'R', t: number, much = 1): number {
  const on = hold(t, 0, 0.12, 0.46, 0.62), ahead = keys(t, [[0, 0], [0.17, 0.4], [0.38, -0.5], [0.44, -0.52], [0.62, 0]]), up = keys(t, [[0, 0], [0.09, 0.26], [0.18, 0.07], [0.33, 0.06], [0.42, 0.3], [0.52, 0.2], [0.62, 0]]);
  p.leg(id, { ahead: ahead * much, up: up * much, flat: 1 - 0.9 * on, curl: keys(t, [[0, 0], [0.1, 25], [0.2, -26], [0.3, 6], [0.42, 58], [0.62, 0]]) });
  toes(p, { grip: keys(t, [[0, 0], [0.1, 20], [0.2, -8], [0.32, 14], [0.42, 24], [0.62, 0]]) }, id);
  return on;
}

const CLIPS: Record<string, AnimalClip | null> = {
  ...alive({
    Call: clip('Call', 'voice', 3.2, false, (p, t, _u, a) => { carried(p, a); (babe(a) ? peep : cock(a) ? crow : cackle)(p, t, a); }, { into: 'Idle', marks: { call: 1.12 } }),
    Crow: clip('Crow', 'voice', 3.2, false, (p, t, _u, a) => { carried(p, a); crow(p, t, a); }, { into: 'Idle', marks: { call: 1.12 } }),
    Cluck: clip('Cluck to herself', 'voice', 4.8, true, (p, t, u, a) => {
      carried(p, a);
      const n = buk(t - 0.5) + 0.7 * buk(t - 0.8) + buk(t - 1.9) + 0.8 * buk(t - 2.15) + 0.6 * buk(t - 2.4) + 1.2 * buk(t - 3.7, 0.3), left = darts(t, [[0, 0], [0.4, 14], [1.1, 24], [1.8, -12], [2.7, -28], [3.6, 6], [4.5, 0]]), tilt = darts(t, [[0, 0], [1.1, 14], [1.8, 0], [2.7, -16], [3.6, 0]]);
      over(p, a, -0.5 * wave(u));
      p.breathe(u * 2, 0.8);
      neckTo(p, a.L, headAt(p, { up: 0.03 + 0.05 * n, ahead: 0.11 * n, left: left * 0.0025 }), { left, tilt, up: level(a) + 5 * n });
      p.jaw(12 * n);
      p.tail({ up: 3.5 * n, left: -left * 0.1 });
      p.blink(blinks(t, 0.42, 1.82, 2.72, 4.5));
    }),
    ScratchGround: clip('Scratch for a worm', 'tricks', 5, true, (p, t, u, a) => {
      carried(p, a);
      // left, left, right; a step back to see what has come up, with one eye and then with the other
      const l = Math.max(hold(t, 0.1, 0.3, 1.3, 1.5), 0), r = hold(t, 1.4, 1.6, 2.05, 2.25), back = hold(t, 2.3, 2.6, 4.1, 4.7), look = hold(t, 2.45, 2.75, 4.2, 4.7), work = Math.max(l, r), jab = buk(t - 3.3, 0.06) + buk(t - 3.62, 0.06) + buk(t - 3.9, 0.06);
      over(p, a, -0.95 * l + 0.95 * r);
      rake(p, 'L', t - 0.3);
      rake(p, 'L', t - 0.86, t > 0.86 ? 1 : 0);
      rake(p, 'R', t - 1.6);
      p.z -= 0.3 * back;
      for (const [id, d] of [['L', 0], ['R', 0.16]] as const) { const o = hold(t, 2.3 + d, 2.46 + d, 4.3 + d, 4.46 + d), s = hold(t, 2.3 + d, 2.38 + d, 2.38 + d, 2.46 + d) + hold(t, 4.3 + d, 4.38 + d, 4.38 + d, 4.46 + d); p.shift(id, { ahead: -0.3 * o, up: 0.16 * s }); }
      p.up -= 9 * work;
      p.y -= 0.05 * work;
      p.tail({ up: 6 * work + 8 * look, left: 6 * (l - r) });
      // (while the feet work the head is up and somewhere else)
      const g = darts(t, [[0, 0], [0.4, 12], [1, -10], [1.7, 14], [2.4, 0]]);
      neckTo(p, a.L, headAt(p, { up: -0.12 * work, ahead: 0.2 * work }).add(new Vector3(0, 0, -p.z * a.L * 0.2 * back)), { left: g, up: level(a) - 8 * work }, 1 - look);
      if (look > 0) beakTo(p, a.L, look, 0.24 - 0.22 * clamp(jab, 0, 1), 56, { look: darts(t, [[0, 0], [2.7, 34], [3.05, -30], [3.25, 0]]) * (1 - clamp(jab, 0, 1)) });
      p.jaw(14 * (buk(t - 3.24, 0.04) + buk(t - 3.56, 0.04) + buk(t - 3.84, 0.04)) + (4 + 4 * wave(t * 6)) * hold(t, 4.2, 4.3, 4.6, 4.8));
      wings(p, a, { raise: 5 * work });
      p.breathe(u * 3, 0.6);
      p.blink(blinks(t, 0.42, 1.72, 2.72, 3.3, 4.4));
    }, { marks: { rake: 0.5, rake2: 1.06, rake3: 1.8 } }),
    LayEgg: clip('Lay an egg', 'tricks', 6.4, false, (p, t, _u, a) => {
      carried(p, a);
      // down over the place, three times hard work, up with a start, a look at it, and then everybody is told
      const down = keys(t, [[0, 0], [0.8, 1], [3, 1], [3.45, 0]]), push = hold(t, 1, 1.2, 1.35, 1.6) + hold(t, 1.7, 1.9, 2.05, 2.25) + 1.3 * hold(t, 2.35, 2.6, 2.95, 3.12), peek = hold(t, 3.55, 3.9, 4.3, 4.7), tell = t - 4.5;
      p.lie = 0.84 * down;
      p.up += (12 + 5 * push) * down;
      p.leg('*', { out: 0.1 * down, splay: 8 * down, lay: 0.6 * down });
      if (tell > 0 && !cock(a)) cackle(p, tell, a);
      else if (peek <= 0) neckTo(p, a.L, headAt(p, { up: 0.02 * down - 0.14 * push, ahead: 0.05 * down }), { up: level(a) + 6 * push, left: darts(t, [[0, 0], [0.5, 16], [0.95, 0]]) });
      if (peek > 0) { p.up -= 20 * peek; neckTo(p, a.L, headAt(p, { up: -1.35, ahead: -0.1, left: 0.55 }), { up: -58, left: 118 * peek, arch: 1 }, peek); }
      p.jaw(9 * push);
      wings(p, a, { raise: 17 * down + 7 * push, spread: 0.1 * down });
      p.tail({ up: 22 * down - 9 * push + 5 * wave(t * 8) * push });
      fan(p, 12 * down);
      p.blink(Math.max(clamp(push, 0, 1), blinks(t, 0.5, 3.4, 4.4)));
    }, { into: 'Idle', marks: { egg: 3 } }),
    DustBath: clip('Bathe in the dust', 'tricks', 5.2, true, (p, t, u, a) => {
      carried(p, a);
      // over on its right side, a wing up, the legs kicking dust through its feathers, the neck rubbed along the ground
      const kick = hold(t, 0.4, 0.6, 1.7, 1.9) + hold(t, 2.9, 3.1, 4.3, 4.5), n = wave(t * 5) * kick, rub = hold(t, 1.7, 2.1, 2.7, 3), shake = hold(t, 4.5, 4.6, 4.9, 5.1);
      brood(p, a, 1, 0);
      p.roll += 25 + 4 * n + 5 * shake * wave(t * 7.5);
      dangling(p, 'L', 1, [84 + 16 * n, 50 + 18 * n, 88 - 34 * n, 112 - 34 * n], 26);
      dangling(p, 'R', 1, [88 - 6 * n, 38 - 10 * n, 86, 98], -4);
      toes(p, { grip: 14 + 14 * n }, 'L');
      p.y += 0.02 * Math.abs(n);
      p.x += 0.02 * n;
      const h = headAt(p, { up: lerp(-0.62, -1.05, rub), ahead: lerp(0.3, 0.42, rub) + 0.12 * rub * wave(t * 2.5), left: -0.42 - 0.12 * rub });
      neckTo(p, a.L, h.add(new Vector3(0, p.y * a.L * 0.5, 0)), { tilt: lerp(-16, -58, rub), up: -8 - 10 * rub, left: -14 + 8 * wave(u * 2) }, 1);
      wings(p, a, { raise: 40 + 15 * n, spread: 0.45 + 0.12 * n, bend: 10 * n }, 'L');
      wings(p, a, { raise: 13 + 5 * n, spread: 0.12 }, 'R');
      p.tail({ left: 9 * n, up: 4 });
      fan(p, 20 + 6 * n);
      p.breathe(u * 3, 1);
      p.blink(clamp(0.45 + 0.5 * rub + 0.5 * shake, 0, 1));
    }),
    Cockfight: clip('Fight like a cock', 'fight', 3, false, (p, t, _u, a) => {
      carried(p, a);
      // breast to breast, the necks down and up again together; then a leap, both spurs first; then he stands and dares him
      const face = hold(t, 0, 0.35, 1.05, 1.3), w = hold(t, 1.05, 1.24, 1.28, 1.38), v = clamp((t - 1.36) / 0.58, 0, 1), rise = 4 * v * (1 - v) * 0.8, kick = hold(t, 1.42, 1.56, 1.66, 1.84), land = hold(t, 1.9, 2.02, 2.06, 2.4), on = keys(t, [[1.3, 0], [1.95, 0.4], [2.35, 0.4], [2.9, 0]]), proud = hold(t, 2.1, 2.4, 2.6, 3), bob = wave(t * 1.9), much = babe(a) ? 0.55 : 0.8;
      p.y += -0.1 * face - 0.3 * w + rise * much - 0.2 * land;
      p.z += -0.1 * w + on * much * 1.25;
      p.up += -15 * face - 6 * w + 30 * kick + 6 * proud;
      p.leg('*', { flat: 1 - hold(t, 1.34, 1.42, 1.78, 1.9), ahead: on * much * 1.25 });
      for (const [id, d] of [['L', 0], ['R', 0.06]] as const) {
        const c = hold(t, 1.4 + d, 1.54 + d, 1.62 + d, 1.8 + d), s = hold(t, 2.4 + 2 * d, 2.52 + 2 * d, 2.52 + 2 * d, 2.64 + 2 * d);
        p.shift(id, { up: rise * much + 0.6 * c + 0.14 * s, ahead: 0.55 * c });
        p.legs[id].curl = -24 * c;
        toes(p, { grip: -18 * c + 46 * hold(t, 1.58 + d, 1.68 + d, 1.72 + d, 1.86 + d) }, id);
      }
      const k = hold(t, 1.1, 1.34, 1.88, 2.15), f = beat(Math.max(0, t - 1.32) * 4.6, { up: 54, down: 40, fold: 0.6 }, 1, 92), ruff = Math.max(face, 0.6 * proud);
      wings(p, a, { ...f, raise: f.raise! * k + 14 * ruff * (1 - k), spread: 0.95 * k + 0.08 * ruff, bend: f.bend! * k });
      fan(p, 30 * k + 14 * ruff);
      p.tail({ up: 8 * ruff - 10 * k });
      neckTo(p, a.L, headAt(p, { up: face * (-0.5 + 0.34 * bob) - 0.1 * w + 0.12 * kick - 0.12 * land + 0.16 * proud, ahead: 0.34 * face + 0.05 * w - 0.12 * kick }).add(new Vector3(0, p.y * a.L * 0.7, p.z * a.L * 0.9)), { up: level(a) + 6 * kick + 8 * proud, tilt: 5 * bob * face });
      p.jaw(8 * face + 22 * hold(t, 1.4, 1.5, 1.75, 1.95));
      p.blink(blinks(t, 2.06));
    }, { into: 'Idle', marks: { kick: 1.58, land: 1.94 } }),
    Waltz: clip('Dance round a hen', 'tricks', 2.4, true, (p, t, u, a) => {
      carried(p, a);
      // one wing let down to the ground, its quills rattling on the foot, and quick little steps sideways round her
      const n = 6, go = (u * n) % 1;
      p.roll += 11;
      p.turn('Body', 0, 13 * wave(u));
      p.up -= 5;
      p.y -= 0.12 + 0.03 * Math.abs(wave(u * n * 0.5));
      for (const [id, o] of [['L', 0], ['R', 0.5]] as const) { const v = (go + o) % 1, lift = v < 0.45 ? Math.sin((Math.PI * v) / 0.45) : 0; p.leg(id, { up: 0.17 * lift, curl: 24 * lift, out: 0.05 * Math.cos(TAU * v) + 0.03, ahead: 0.05 * Math.cos(TAU * v) }); }
      p.x += 0.03 * wave(u * n);
      wings(p, a, { raise: 24 + 3 * wave(t * 12.5), spread: 0.82, sweep: -12, bend: -12, pitch: -8, fold: 0.2 }, 'R');
      wings(p, a, { raise: 7 + 2 * wave(t * 12.5), spread: 0.06 }, 'L');
      p.tail({ up: 6, left: -12 });
      fan(p, 22);
      neckTo(p, a.L, headAt(p, { up: -0.16, ahead: 0.14, left: 0.2 * wave(u) }).add(new Vector3(p.x * a.L, p.y * a.L * 0.5, 0)), { up: level(a) - 10, left: 20 + 8 * wave(u), tilt: 9 });
      p.jaw(5 + 4 * wave(t * 5));
      p.blink(blinks(t, 1.3));
    }),
  } as Record<string, AnimalClip>),
  // (a hen comes down from her roost with her wings going all the way: she has never soared, and water is for ducks)
  Soar: null,
  Swim: null,
};

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
/** A thing turned round the axis of the hat's place. */
const onHead = (k: Kit, o: { ahead?: number; up?: number; tilt?: number; roll?: number } = {}): Matrix4 => k.stand('hat', o).multiply(new Matrix4().makeRotationZ(((o.roll ?? 0) * Math.PI) / 180));
/** A place in the trunk's own frame, over the root bone and along the trunk: [up, ahead]. */
const inTrunk = (k: Kit) => { const [, by, bz] = k.j('Body'), a = (birdOf(k.skel).slope * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return (p: Vector3): [number, number] => [(p.y - by) * c - (p.z - bz) * s, (p.z - bz) * c + (p.y - by) * s]; };
const WEAR: WearDef[] = [
  {
    id: 'chicken-jumper', label: 'Knitted jumper', slot: 'body', about: 'For a hen that is moulting in November: a roll-neck, two holes for the wings and a stripe.',
    channels: { knit: { kind: 'knit', color: '#3f7f86' }, stripe: { kind: 'knit', color: '#f1e3c6' }, rib: { kind: 'knit', color: '#c9572f' } },
    build(k) {
      const a = k.need('neck'), T = inTrunk(k), q = birdOf(k.skel).joints, W = [q.wing.shoulder, q.wing.elbow, q.wing.wrist, q.wing.tip].map(([y, z]) => T(new Vector3(0, y, z))), young = chick(k.traits), wl = k.b('wings'), top = Math.max(...W.map((w) => w[0])), low = Math.min(...W.map((w) => w[0])), front = Math.max(...W.map((w) => w[1])), knee = lerp(k.j('LeftShin')[1], k.j('LeftThigh')[1], young ? 0.15 : 0.28);
      const neck = a.at.clone().addScaledVector(a.ahead, young ? -a.r * 0.35 : -a.r * 0.1), back = young ? -0.17 : -0.165, cy = (top + low) / 2 - 0.012, cz = front - (young ? 0.09 : 0.158) * (0.4 + 0.6 * wl), ry = (top - low) / 2 + (young ? 0.03 : 0.045), rz = front + 0.03 - cz;
      const hole = (p: Vector3): number => { const [y, z] = T(p), d = Math.hypot((y - cy + 0.16 * (z - cz) * -1) / ry, (z - cz) / rz); return Math.max((d - 1) * 0.06, 0.05 - Math.abs(p.x)); };
      const inside = (p: Vector3, part: string) => (/^(head|shank|toe)$/.test(part) ? -0.02 : Math.min(-p.clone().sub(neck).dot(a.ahead), T(p)[1] - back, part === 'thigh' ? p.y - knee : hole(p)));
      const stripes = (p: Vector3) => { const z = T(p)[1]; return 0.0115 - Math.min(Math.abs(z - front - 0.045), Math.abs(z - back - 0.045)); };
      press(k, (p, part) => inside(p, part) + 0.012);
      const lines = cloth(k, 'knit', 0.006, inside);
      cloth(k, 'stripe', 0.0074, (p, part) => (part === 'thigh' || part === 'neck' ? -0.01 : Math.min(inside(p, part), stripes(p))));
      for (const l of lines) {
        const c = l.reduce((m, e) => m.add(e.p), new Vector3()).multiplyScalar(1 / l.length), up = c.distanceTo(neck) < a.r * 0.9;
        hem(k, 'rib', l, up ? a.r * 0.2 : 0.0095);
        if (up) hem(k, 'rib', l.map((e) => ({ p: e.p.clone().addScaledVector(a.ahead, a.r * 0.26), skin: e.skin })), a.r * 0.185);
      }
    },
  },
  {
    id: 'chicken-strawhat', label: 'Straw hat', slot: 'head', about: 'Plaited straw with a ribbon and a daisy, worn well back so that the comb gets the sun.',
    channels: { straw: { kind: 'straw', color: '#dcb964' }, ribbon: { kind: 'cloth', color: '#3f6fa3' }, petal: { kind: 'cloth', color: '#f6f0df' }, middle: { kind: 'cloth', color: '#e3a72f' } },
    build(k) {
      const a = k.need('hat'), r = a.r * 0.78, m = onHead(k, { up: -r * 0.2, tilt: -4, roll: -6 }), M4 = m.clone().scale(new Vector3(r, r, r)), H = k.on(a.bone), hs = headOf(k.traits), P = (x: number, y: number, z: number) => new Vector3(x, y, z).applyMatrix4(M4);
      // rows of plait, and a brim that has been sat on
      const bend = (p: Vector3, q: number) => { const e = Math.hypot(p.x, p.z); if (e > 1.05) p.y += (0.1 * Math.sin(q * 3 + 0.8) + 0.12 * Math.sin(q * 2)) * (e - 1.05); };
      const top: [number, number][] = [[2.02, -0.02], [2.08, 0.03]], dome: [number, number][] = [];
      for (let i = 0; i <= 14; i++) top.push([lerp(2.04, 1.0, i / 14), 0.07 + (i % 2 ? 0.02 : 0)]);
      for (let i = 0; i <= 16; i++) { const q = (i / 16) * Math.PI * 0.5; dome.push([Math.max(0.001, Math.pow(Math.cos(q), 0.55) * (i % 2 ? 1.0 : 0.965)), 0.1 + Math.pow(Math.sin(q), 0.85) * 1.02]); }
      lathe(k.sink('straw'), [...top, ...dome], M4, H, { cols: k.n(34), warp: bend });
      lathe(k.sink('straw'), [[2.02, -0.02], [1.5, 0.01], [0.98, 0.02]], M4, H, { cols: k.n(34), warp: bend, flip: true });
      lathe(k.sink('ribbon'), [[1.0, 0.1], [1.07, 0.12], [1.06, 0.44], [0.99, 0.46]], M4, H, { cols: k.n(28) });
      const at = P(0.98, 0.3, 0.42), n = at.clone().sub(P(0, 0.3, 0)).normalize(), x = new Vector3(0, 1, 0).cross(n).normalize(), y = new Vector3().crossVectors(n, x);
      for (let i = 0; i < 9; i++) { const q = (i / 9) * TAU, d = x.clone().multiplyScalar(Math.cos(q)).addScaledVector(y, Math.sin(q)); k.lock(at.clone().addScaledVector(n, r * 0.1), d.addScaledVector(n, 0.25), { len: r * 0.42, wide: r * 0.115, thick: 0.3, belly: 0.7, droop: -0.05, skin: H, sink: 'petal', flat: n.clone().cross(d) }); }
      k.bead('middle', at.clone().addScaledVector(n, r * 0.14), [r * 0.13, r * 0.13, r * 0.1], H, { rows: 6, cols: 9 });
      // held by a ribbon under the chin
      k.sides((s) => { const [, jy, jz] = k.j('Jaw'), w = k.skel.has('LeftWattle') ? k.j('LeftWattle') : [0, jy - 0.02 * hs, jz - 0.012]; k.cord('ribbon', [P(1.02 * s, 0.05, 0.1), k.flesh.onto([0.05 * s, (P(0, 0, 0).y + w[1]) / 2, w[2] - 0.058]).p.add(new Vector3(0.007 * s, 0, 0)), k.flesh.onto([0.022 * s, w[1] - 0.014, w[2] - 0.045]).p.add(new Vector3(0, -0.006, 0.0)), [0, w[1] - 0.026, w[2] - 0.042]], [0.0022, 0.0055], H); });
    },
  },
  {
    id: 'chicken-crown', label: 'Crown', slot: 'head', about: 'Who else would have woken everybody?',
    channels: { gold: { kind: 'metal', color: '#e4b53a' }, velvet: { kind: 'felt', color: '#7a2140' }, jewel: { kind: 'plastic', color: '#2f8f6a' }, pearl: { kind: 'plastic', color: '#f4eedd' } },
    build(k) {
      const a = k.need('hat'), r = a.r * 0.82, m = onHead(k, { up: -r * 0.12, tilt: -6, roll: 6 }).scale(new Vector3(r, r, r)), s = k.on(a.bone), n = 5, P = (q: number, h: number, o = 0) => new Vector3(Math.sin(q) * (1 + 0.2 * h + o), h, Math.cos(q) * (1 + 0.2 * h + o)).applyMatrix4(m);
      const wall = (g: number, sign: number) => sheet(k.sink('gold'), 6, 60, (u, v, out) => { const q = u * TAU, f = (((u * n) % 1) + 1) % 1; out.copy(P(q, v * (0.5 + 0.72 * Math.pow(Math.abs(f * 2 - 1), 1.5)), g)); }, () => s, (p) => p.clone().sub(P(0, 0, -1)).multiplyScalar(sign), true);
      wall(0, 1);
      wall(-0.08, -1);
      for (const [h, w] of [[0.02, 0.09], [0.38, 0.05]]) sweep(k.sink('gold'), Array.from({ length: 30 }, (_, i) => P((i / 30) * TAU, h, 0.02)), r * w, s, { closed: true, cols: 7 });
      lathe(k.sink('velvet'), [[0.95, 0.1], [1.0, 0.42], [0.86, 0.72], [0.5, 0.86], [0.001, 0.8]], m, s, { cols: 20, warp: (p, q) => { p.y += 0.05 * Math.cos(q * n) * (p.y > 0.5 ? 1 : 0); } });
      k.bead('gold', new Vector3(0, 0.88, 0).applyMatrix4(m), r * 0.15, s, { rows: 7, cols: 10 });
      for (let i = 0; i < n; i++) {
        k.bead('pearl', P((i / n) * TAU, 1.26, 0), r * 0.13, s, { rows: 6, cols: 9 });
        k.bead('jewel', P(((i + 0.5) / n) * TAU, 0.2, 0.05), [r * 0.13, r * 0.11, r * 0.13], s, { rows: 5, cols: 8 });
      }
    },
  },
  {
    id: 'chicken-bow', label: 'Satin bow', slot: 'neck', about: 'A ribbon round the neck with a great bow at the back, for the show table.',
    channels: { ribbon: { kind: 'cloth', color: '#c7426a' } },
    build(k) {
      const a = k.need('neck'), t = a.r * 0.08, out = k.strap('ribbon', a.at, a.ahead, { wide: a.r * 0.36, thick: t, skin: k.skinAt }), top = out[0], n = top.n.clone().add(new Vector3(0, 0.25, -0.1)).normalize();
      ribbon(k, 'ribbon', top.p.clone().addScaledVector(top.n, t * 0.5), n, a.r * 1.25, k.skinAt(top.p), 1.15);
    },
  },
  {
    id: 'chicken-boots', label: 'Rubber boots', slot: 'feet', about: 'Two of them, for the puddle behind the barn. Three toes fit in one boot if nobody asks the toes.',
    channels: { rubber: { kind: 'rubber', color: '#4c8a54' }, sole: { kind: 'rubber', color: '#3b3632' }, band: { kind: 'rubber', color: '#e6d9b4' } },
    build(k) {
      const all = birdOf(k.skel).joints.toes ?? {}, long = (n: 'In' | 'Mid' | 'Out' | 'Back') => all[n]?.[0] ?? 0.1;
      k.sides((s, side) => {
        const b = v3(k.j(side + 'Toe')), h = v3(k.j(side + 'Foot')), S = (o: Record<string, number>) => k.skel.skin(Object.fromEntries(Object.entries(o).map(([n, w]) => [side + n, w]))), len = long('Mid') + 0.034, heel = long('Back') * 0.62, half = long('Out') * 0.6 + 0.018, tall = 0.05;
        // the foot of it: a sole's outline, and over it a vamp that rises to the leg; it bends where the toes do
        const line = (v: number): [number, number, number] => { const z = lerp(-heel - 0.012, len, v), f = clamp((z + heel) / (len + heel), 0, 1); return [z, half * (0.52 + 0.48 * smoothstep(0.2, 0.72, f)) * Math.sqrt(Math.max(0, 1 - Math.pow(clamp((v - 0.8) / 0.2, 0, 1), 2.4))) * Math.sqrt(clamp(v / 0.09, 0, 1)), lerp(tall * 1.25, tall * 0.66, smoothstep(0.3, 0.75, v)) * Math.pow(Math.max(0, 1 - Math.pow(clamp((v - 0.72) / 0.28, 0, 1), 3)), 0.5) * Math.sqrt(clamp(v / 0.1, 0, 1))]; };
        const skin = (x: number, z: number) => { const w = smoothstep(0.2, 0.42, z / len), e = smoothstep(0.55, 0.8, z / len), o = clamp((x * s) / half, -1, 1), mid = 1 - Math.abs(o) * 0.75, near = o > 0 ? 'Out' : 'In', W: Record<string, number> = { Toe: 1 - w }; for (const [n, q] of [['Mid', mid], [near, 1 - mid]] as const) if (q > 0) (W[`Toe${n}`] = w * q * (1 - e)), (W[`Tip${n}`] = w * q * e); return S(W); };
        const rows = 18, cols = 14, P = new Float32Array((rows + 1) * cols * 3), H = new Float32Array(P.length), sk: Float32Array[] = [];
        for (let i = 0; i <= rows; i++) { const [z, w, y] = line(i / rows); for (let j = 0; j < cols; j++) { const q = (j / cols) * TAU, c = Math.cos(q), n = Math.sin(q), px = Math.sign(c) * Math.pow(Math.abs(c), 0.75) * w, py = 0.008 + (n > 0 ? Math.pow(n, 0.8) * y : 0), o = (i * cols + j) * 3; P.set([b.x + px, py, b.z + z], o); H.set([c, n > 0 ? n : -0.4, i < 2 ? -0.6 : i > rows - 3 ? 0.8 : 0], o); sk.push(skin(px, z)); } }
        addGrid(k.sink('rubber'), rows + 1, cols, P, (i, j) => sk[i * cols + j], { closed: true, hint: H });
        // the sole with its heel
        const edge = Array.from({ length: 40 }, (_, i) => { const f = (i / 40) * 2, v = f < 1 ? f : 2 - f, [z, w] = line(clamp(v, 0.015, 0.985)); return new Vector3(b.x + w * 1.05 * (f < 1 ? 1 : -1), 0.0065, b.z + z); });
        sweep(k.sink('sole'), edge, () => [0.0065, 0.0065], (p) => skin(p.x - b.x, p.z - b.z), { closed: true, cols: 6 });
        // the leg of it, up to under the hock, wider at the top where the leg has room in it
        const up = h.clone().sub(b).setLength(1), at = (f: number) => b.clone().add(new Vector3(0, 0.012, -0.004)).lerp(h.clone().addScaledVector(up, -0.012), f), R = (f: number) => lerp(0.036, 0.041, f) - 0.005 * Math.exp(-(((f - 0.36) / 0.16) ** 2)), leg = (f: number) => { const w = smoothstep(0.02, 0.34, f); return S({ Toe: 1 - w, Foot: w }); }, pts = Array.from({ length: 13 }, (_, i) => at(0.12 + (i / 12) * 0.88));
        sweep(k.sink('rubber'), pts, (f) => R(f), (_p, f) => leg(0.12 + f * 0.88), { cols: 14, up: new Vector3(0, 0, 1) });
        const top = at(1), x = new Vector3(1, 0, 0), y = new Vector3().crossVectors(up, x).normalize(), hoop = (c: Vector3, r: number) => Array.from({ length: 24 }, (_, i) => c.clone().addScaledVector(x, Math.cos((i / 24) * TAU) * r).addScaledVector(y, Math.sin((i / 24) * TAU) * r));
        sweep(k.sink('band'), hoop(top, R(1) + 0.001), () => [0.0042, 0.0075], leg(1), { closed: true, cols: 7, up });
        // (it is dark in there)
        const S2 = k.sink('sole'), n0 = S2.count;
        S2.vertex(top.clone().addScaledVector(up, -0.008), up, 0, 0, leg(1));
        hoop(top.clone().addScaledVector(up, -0.004), R(1)).forEach((p) => S2.vertex(p, up, p.x * 4, p.z * 4, leg(1)));
        for (let i = 0; i < 24; i++) S2.idx.push(n0, n0 + 1 + ((i + 1) % 24), n0 + 1 + i);
      });
    },
  },
  {
    id: 'chicken-basket', label: 'Egg basket', slot: 'back', about: 'A little wicker basket on two straps: she carries her own.',
    channels: { wicker: { kind: 'straw', color: '#b98848' }, rim: { kind: 'straw', color: '#8f6230' }, strap: { kind: 'leather', color: '#6d4226' }, metal: { kind: 'metal', color: '#cdb06a' }, egg: { kind: 'plastic', color: '#f0dfc3' }, brown: { kind: 'plastic', color: '#c98f63' }, hay: { kind: 'straw', color: '#e2c566' } },
    build(k) {
      const g = k.need('girth'), T = trunk(k), a = k.need('saddle'), slope = birdOf(k.skel).slope, y0 = k.flesh.hit(T(0, 0, -0.03), [0, 1, 0], 1, true) ?? a.at, r = Math.min(0.1, g.r * 0.68), c = y0.clone().add(new Vector3(0, r * 0.12, 0)), s = k.on('Body'), P = (x: number, y: number, z: number) => new Vector3(c.x + x * r, c.y + y * r, c.z + z * r);
      // woven: rods round upright stakes, in and out by turns, on a pad that takes the slope of the back
      const M4 = new Matrix4().makeScale(r, r, r).setPosition(c), wall: [number, number][] = [], rows = 15, R = (h: number) => 0.8 + 0.26 * h;
      for (let i = 0; i <= rows; i++) wall.push([R((i / rows) * 1.05), (i / rows) * 1.05]);
      lathe(k.sink('wicker'), [[0.001, 0.02], [0.78, 0.0], ...wall], M4, s, { cols: 48, warp: (p, q, i) => { if (i < 2) return; const e = 1 + 0.045 * Math.sin(q * 12 + (i % 2 ? Math.PI : 0)); p.x *= e; p.z *= e; } });
      lathe(k.sink('wicker'), [[0.96, 0.5], [1.02, 1.04]], M4, s, { cols: 24, flip: true });
      const hoop = (h: number, e: number) => Array.from({ length: 36 }, (_, i) => { const q = (i / 36) * TAU; return P(Math.sin(q) * (R(h) + e), h, Math.cos(q) * (R(h) + e)); });
      sweep(k.sink('rim'), hoop(1.06, 0), r * 0.085, s, { closed: true, cols: 7 });
      sweep(k.sink('rim'), hoop(0.04, 0.02), r * 0.075, s, { closed: true, cols: 7 });
      // two strands twisted for its handle
      for (const o of [0, Math.PI]) k.cord('rim', Array.from({ length: 15 }, (_, i) => { const f = i / 14, q = Math.PI * f, w = f * 22 + o; return P(Math.cos(q) * 1.08 + 0.05 * Math.cos(w), 1.0 + Math.sin(q) * 1.02, 0.07 * Math.sin(w)); }), r * 0.05, s, { cols: 6 });
      lathe(k.sink('hay'), [[1.0, 0.8], [0.7, 0.93], [0.001, 0.96]], M4, s, { cols: 20, warp: (p, q) => { p.y += 0.04 * Math.sin(q * 7); } });
      for (let i = 0; i < 26; i++) { const q = i * 2.4, w = 0.55 + 0.42 * ((i * 0.37) % 1); k.lock(P(Math.sin(q) * w, 0.9, Math.cos(q) * w), new Vector3(Math.sin(q * 1.7), 0.35, Math.cos(q * 1.3)), { len: r * 0.42, wide: r * 0.035, thick: 0.4, skin: s, sink: 'hay' }); }
      for (const [x, z, t, ch] of [[-0.34, 0.3, 24, 'egg'], [0.38, 0.22, -30, 'brown'], [0.02, -0.4, 70, 'egg']] as const) k.bead(ch, P(x, 1.16, z), [r * 0.3, r * 0.4, r * 0.3], s, { rows: 12, cols: 14, turn: [t * 0.8, 0, t], warp: (p) => { const e = 1 - 0.16 * p.y; p.x *= e; p.z *= e; } });
      k.bead('strap', c.clone().add(new Vector3(0, -r * 0.08, 0)), [r * 0.98, r * 0.2, r * 1.15], s, { rows: 8, cols: 20, turn: [-slope, 0, 0] });
      // one strap before the wings and one behind them, and a buckle on each
      const n = new Vector3(0, Math.sin((slope * Math.PI) / 180), Math.cos((slope * Math.PI) / 180)), w = r * 0.24, t = r * 0.055;
      const f = k.strap('strap', T(0, -0.01, 0.155), n.clone().add(new Vector3(0, 0.62, 0)), { wide: w, thick: t, off: 0.004 }), m = f[Math.round(f.length * 0.5)];
      const frame = (q: { p: Vector3; n: Vector3 }, along: Vector3) => { const y = new Vector3().crossVectors(q.n, along).normalize(), at = q.p.clone().addScaledVector(q.n, t * 0.4), e = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => at.clone().addScaledVector(along, i * w * 0.42).addScaledVector(y, j * w * 0.7)), sk = k.skinAt(q.p); for (let i = 0; i < 4; i++) k.cord('metal', [e[i], e[i].clone().lerp(e[(i + 1) % 4], 0.5), e[(i + 1) % 4]], w * 0.09, sk, { cols: 6 }); k.cord('metal', [at.clone().addScaledVector(along, -w * 0.4), at.clone().addScaledVector(along, w * 0.44).addScaledVector(q.n, w * 0.06)], w * 0.07, sk, { cols: 6 }); };
      frame(m, new Vector3(1, 0, 0));
      for (const q of [1, -1]) { const e = f[Math.round(f.length * (q > 0 ? 0.08 : 0.92)) % f.length]; k.cord('strap', [e.p, e.p.clone().lerp(P(0.5 * q, 0.02, 0.62), 0.5).add(new Vector3(0, r * 0.12, 0)), P(0.52 * q, 0.04, 0.72)], [t * 0.7, w * 0.42], (p) => k.trunkAt(p)); }
    },
  },
];

registerSpecies({
  id: 'chicken',
  label: 'Chicken',
  about: 'Hen, cock and chick, from a barnyard layer to a silky ball of fluff.',
  group: 'farm',
  plan: 'bird',
  scale: 0.44,
  sliders: {
    legs: { label: 'Legs', min: 0.6, max: 1.6 },
    bulk: { label: 'Bulk', min: 0.65, max: 1.4 },
    neck: { label: 'Neck', min: 0.6, max: 1.6 },
    head: { label: 'Head', min: 0.8, max: 1.6 },
    stance: { label: 'Stance', min: 0, max: 34, def: 4 },
    tail: { label: 'Tail', min: 0.3, max: 1.5 },
    wings: { label: 'Wings', min: 0.6, max: 1.4 },
    comb: { label: 'Comb', min: 0, max: 2.2 },
    fluff: { label: 'Fluff', min: 0.4, max: 1.6 },
  },
  options: {
    age: { label: 'Age', values: ['grown', 'chick'] },
    comb: { label: 'Comb', values: ['single', 'rose', 'walnut', 'horns'] },
    tail: { label: 'Tail', values: ['fan', 'sickles', 'puff'] },
    plumage: { label: 'Plumage', values: ['feathers', 'silk'] },
    neck: { label: 'Neck', values: ['hackles', 'bare'] },
    crest: { label: 'Crest', values: ['none', 'globe'] },
    feet: { label: 'Feet', values: ['clean', 'feathered'] },
  },
  patterns: ['plain', 'laced', 'barred', 'speckled', 'collared'],
  colors: { coat: '#a8592b', hackle: '#cf8136', breast: '#b9693a', tail: '#3b2a24', dark: '#2c2422', light: '#f2e3c6', crest: '#f4efe4', comb: '#cf2f2a', lobe: '#d8544a', eyes: '#e08a2a', beak: '#dcae58', beakTip: '#a97a3c', mouth: '#8c3c3a', legs: '#e0ae45', scale: '#8f6726', claws: '#6b5636' },
  breeds: {
    hen: { label: 'Hen', about: 'The brown layer of every farmyard.' },
    rooster: { label: 'Rooster', about: 'The cock of the yard: a golden collar, a green tail of sickles and a comb he is proud of.', size: 1.2, body: { stance: 17, neck: 1.18, legs: 1.18, comb: 1.75, tail: 1.15, head: 1.04, bulk: 1.02 }, options: { tail: 'sickles' }, colors: { coat: '#8c3420', hackle: '#e8a23a', breast: '#23302c', tail: '#1f3d38', dark: '#1d2322' } },
    chick: { label: 'Chick', about: 'Three days old, and all of it down.', size: 0.4, options: { age: 'chick' }, body: { comb: 0 }, colors: { coat: '#f3cf57', hackle: '#f6d868', breast: '#f8e28c', tail: '#dcae3c', dark: '#b07f35', beak: '#e9a558', beakTip: '#d98c45', legs: '#e9a558', scale: '#b9743a', eyes: '#2a1c16', claws: '#c98a4a' }, manner: { tempo: 1.35 } },
    silkie: { label: 'Silkie', about: 'Feathers like fur, a puff on its head and trousers down to its toes.', size: 0.8, body: { legs: 0.72, bulk: 1.12, neck: 0.8, stance: 6, comb: 0.8, fluff: 1.25, tail: 0.6, head: 1.05 }, options: { comb: 'walnut', tail: 'puff', plumage: 'silk', crest: 'globe', feet: 'feathered' }, colors: { coat: '#f2eee4', hackle: '#faf7f0', breast: '#f6f2ea', tail: '#ece6da', dark: '#b8ae9e', crest: '#fbf9f3', comb: '#5b2e44', lobe: '#4fa3b0', eyes: '#2b1a18', beak: '#5a6170', beakTip: '#434a57', legs: '#5d6675', scale: '#343b48', claws: '#8d93a0' } },
    game: { label: 'Game cock', about: 'All leg and temper, upright and hard-feathered.', size: 1.15, body: { stance: 31, legs: 1.5, neck: 1.5, bulk: 0.74, tail: 0.72, comb: 0.5, fluff: 0.72, head: 0.95 }, options: { tail: 'sickles', comb: 'rose' }, pattern: 'collared', colors: { coat: '#b9552a', hackle: '#e0912f', breast: '#2b2a2b', tail: '#22302f', legs: '#9aa06a', scale: '#5c6138', eyes: '#d8502a' }, manner: { neck: 4 } },
    nakedneck: { label: 'Naked neck', about: 'Bare and red from the breast to the ears, and none the worse for it.', body: { neck: 1.3, legs: 1.12, comb: 1.1, stance: 10 }, options: { neck: 'bare' }, pattern: 'speckled', colors: { coat: '#6b4430', hackle: '#7a4c33', breast: '#7b4d36', tail: '#2c2320', light: '#ead9bd' } },
    bantam: { label: 'Bantam', about: 'A pocket cock with his breast out and his tail against his head.', size: 0.6, body: { stance: 27, legs: 0.68, bulk: 1.02, neck: 0.95, tail: 1.25, comb: 1.9, head: 1.22 }, options: { tail: 'sickles' }, pattern: 'speckled', colors: { coat: '#c9762f', hackle: '#e6a347', breast: '#d08a45', tail: '#2a2f36', light: '#fbf3e0' }, manner: { neck: -4 } },
    crested: { label: 'Crested', about: 'A silver-laced lady under a hat of her own feathers.', size: 0.95, body: { neck: 1.05, comb: 0.5, legs: 1.05, stance: 9 }, options: { comb: 'horns', crest: 'globe' }, pattern: 'laced', colors: { coat: '#f1ece0', hackle: '#f1ece0', breast: '#f1ece0', tail: '#efe9dc', dark: '#22201f', crest: '#26241f', lobe: '#f3efe6', legs: '#8f98a3', scale: '#4d555f', beak: '#8d8a84', beakTip: '#5b5955' } },
    laced: { label: 'Laced', about: 'Broad, round and matronly, every feather edged in black.', size: 1.08, body: { bulk: 1.28, legs: 0.82, neck: 0.85, tail: 0.85, fluff: 1.15, comb: 0.75 }, options: { comb: 'rose' }, pattern: 'laced', colors: { coat: '#d9953f', hackle: '#d9953f', breast: '#dd9f4c', tail: '#2a2422', dark: '#231d1b' } },
    barred: { label: 'Barred', about: 'Striped grey and white like a cook\'s trousers.', size: 1.05, body: { bulk: 1.1, comb: 1.1 }, pattern: 'barred', colors: { coat: '#dcdad4', hackle: '#dcdad4', breast: '#dcdad4', tail: '#d2d0ca', dark: '#3a3f47', light: '#ecebe6', eyes: '#c9702a' } },
  },
  fur: null,
  channels: { ...BIRD_CHANNELS, comb: { kind: 'skin', color: 'comb' }, lobe: { kind: 'skin', color: 'lobe' } },
  manner: { tail: 0 },
  gaits: { walk: { stride: 1.12, time: 1.05, lift: 0.24, down: 0.62, curl: 46, tip: 24 }, trot: { stride: 2.3, time: 0.72, lift: 0.3 }, bound: { stride: 1.9, time: 0.62, lift: 0.3 } },

  clips: CLIPS,
  wear: WEAR,

  skeleton(t) {
    const j = jointsOf(t), s = bird(j, { bob: 1, waddle: 1.2, legs: 'up', beat: { rate: 5 } }), h = headOf(t), [hy, hz] = j.head;
    const at = (x: number, y: number, z: number): V3 => [x * h, hy + y * h, hz + z * h];
    if (chick(t)) return s;
    s.bone('Comb', 'Head', at(0, 0.062, 0.03)).pair('Wattle', 'Head', at(0.013, -0.022, 0.078)).bone('Crest', 'Head', at(0, 0.055, 0.0));
    return dangle(s, { Comb: 0.8, Wattle: -1.4, Crest: 0.5 });
  },

  flesh(k) {
    const f = k.flesh, w = k.b('bulk'), t = k.traits, hs = headOf(t), T = trunk(k), h = k.local('Head', hs), tr = k.j('Tail1');
    if (chick(t)) {
      f.cell = 0.014;
      f.tube({ part: 'trunk', bones: ['Chest', 'Body', 'Hips'], k: 0.06, keys: [
        { p: T(0, 0.02, 0.17), r: 0.1 * w }, { p: T(0, 0.01, 0.06), r: [0.185 * w, 0.17, 0.17] }, { p: T(0, 0, -0.08), r: [0.19 * w, 0.165, 0.17] }, { p: T(0, 0.02, -0.21), r: 0.085 * w },
      ] });
      f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Head'], k: 0.06, keys: [{ p: k.j('Neck1'), r: 0.125 }, { p: h(0, 0, 0.02), r: 0.11 * hs }] });
      f.ball({ part: 'head', bone: 'Head', at: h(0, 0.045, 0.06), r: [0.125 * hs, 0.118 * hs, 0.125 * hs], k: 0.04 });
      legs(k, { thigh: [0.075, 0.08], drum: [0.03, 0.032], shank: 0.0165, toe: 0.0135 });
      f.finer('y', h(0, -0.04, 0)[1], h(0, 0.12, 0)[1], 1.4);
      return;
    }
    f.cell = 0.0135;
    const n = [1, 2, 3].map((i) => k.j(`Neck${i}`)), bare = k.opt('neck') === 'bare';
    // a deep breast, a full belly, and a back that dips between the neck and the tail
    f.tube({ part: 'trunk', bones: ['Chest', 'Body', 'Hips'], k: 0.05, keys: [
      { p: T(0, 0.005, 0.245), r: [0.09 * w, 0.095, 0.1] },
      { p: T(0, -0.005, 0.17), r: [0.142 * w, 0.14, 0.158 * w] },
      { p: T(0, -0.02, 0.03), r: [0.172 * w, 0.122, 0.178 * w] },
      { p: T(0, -0.005, -0.11), r: [0.162 * w, 0.11, 0.18 * w] },
      { p: T(0, 0.045, -0.21), r: [0.112 * w, 0.09, 0.145 * w] },
      { p: [0, tr[1] - 0.012, tr[2] - 0.005], r: [0.055, 0.05] },
    ] });
    const nk = (bare ? 0.72 : 1) * (0.7 + 0.3 * w);
    f.tube({ part: 'neck', bones: ['Chest', 'Neck1', 'Neck2', 'Neck3', 'Head'], k: 0.05, keys: [
      { p: [0, n[0][1] - 0.05, n[0][2] - 0.03], r: [0.115 * w, 0.115] },
      { p: [0, lerp(n[0][1], n[1][1], 0.8), n[1][2] - 0.01], r: [0.076 * nk, 0.08 * nk] },
      { p: [0, n[2][1], n[2][2]], r: 0.054 * nk },
      { p: h(0, 0.0, 0.01), r: 0.044 * hs },
    ] });
    if (bare) for (let i = 0; i < 6; i++) { const c = curve([v3(h(0, -0.02, 0)), v3(n[2]), v3(n[1]), v3(n[0])])(0.12 + i * 0.13), r = 0.05 + 0.006 * i; f.crease([-1, -0.4, 0.4, 1].map((a): V3 => [Math.sin(a * 2.4) * r, c.y - 0.02 * Math.cos(a * 2.4), c.z + Math.cos(a * 2.4) * r]), 0.008, 0.005); }
    f.ball({ part: 'head', bone: 'Head', at: h(0, 0.018, 0.038), r: [0.046 * hs, 0.05 * hs, 0.06 * hs], k: 0.03 * hs });
    f.ball({ part: 'head', bone: 'Head', at: h(0, 0.002, 0.075), r: [0.032 * hs, 0.033 * hs, 0.034 * hs], k: 0.02 * hs });
    f.both(() => f.ball({ part: 'head', bone: 'Head', at: h(0.026, 0.045, 0.058), r: [0.016 * hs, 0.01 * hs, 0.024 * hs], k: 0.014 * hs }));
    legs(k, { thigh: [0.08 * w, 0.1 * (0.5 + 0.5 * w)], drum: [0.03, 0.036], shank: 0.0158, toe: 0.0128 });
    f.finer('y', h(0, -0.05, 0)[1], h(0, 0.09, 0)[1], 1.7);
  },

  paint(p, c, t) {
    if (p.part === 'shank' || p.part === 'toe') return p.on ? void p.set(c.coat) : scales(p, c.legs, c.scale);
    const b = barb(p), pat = t.pattern, young = chick(t);
    p.set(c.coat);
    if (young) {
      p.mix(c.breast, 0.9 * p.under(-12, 40));
      if (p.part === 'head' || p.on === 'lid') p.set(c.hackle);
      // a chipmunk's stripes on some of them
      if (pat !== 'plain') p.mix(c.dark, edge(p.round, 58, 12) * (p.part === 'trunk' || p.part === 'head' ? 0.8 : 0) + edge(noise(p.x, p.y, p.z, 0.09, t.seed), 0.7, 0.05) * 0.5);
      if (b?.kind === 'primary' || b?.kind === 'secondary') p.set(c.coat).mix(c.tail, 0.4);
      if (b) p.tone(1 - 0.16 * edge(Math.abs(b.u), 0.85, 0.1));
      return;
    }
    if (!b) {
      const j = faceOf(t), hs = headOf(t), y = (p.y - j.head[0]) / hs, z = (p.z - j.head[1]) / hs;
      if (p.part === 'neck' || p.part === 'head') p.set(c.hackle);
      if (p.part === 'thigh' || (p.part === 'trunk' && (p.z > 0.12 || p.ny < -0.15))) p.set(c.breast);
      if (p.on !== 'lock') {
        // the bare red face, from the beak back past the eye
        const f = Math.hypot((z - 0.052) / 0.046, (y - 0.014) / 0.033), ear = Math.hypot((z - 0.004) / 0.02, (y + 0.006) / 0.022);
        if (p.part !== 'trunk' && p.part !== 'thigh' && (f < 1 || ear < 1)) p.set(c.comb).tone(0.9 - 0.12 * edge(f, 0.86, 0.06) + 0.1 * noise(p.x, p.y, p.z, 0.012, 3));
        else if (t.options.neck === 'bare' && (p.part === 'neck' || p.part === 'head') && y < 0.02) p.set(c.comb).tone(0.86 + 0.2 * noise(p.x, p.y, p.z, 0.02, 5));
        else if (p.part !== 'head') p.tone(0.9);
        if (p.on === 'lid') p.set(c.comb).tone(0.82);
      }
      return;
    }
    plume(p, b, c, t);
  },

  parts(k) {
    const t = k.traits, hs = headOf(t), h = k.local('Head', hs), fl = k.b('fluff'), T = trunk(k), tip = birdOf(k.skel).beak;
    if (chick(t)) return young(k, h, hs);
    const n = [1, 2, 3].map((i) => k.j(`Neck${i}`)), silk = k.opt('plumage') === 'silk', bare = k.opt('neck') === 'bare', sick = k.opt('tail') === 'sickles', tl = k.b('tail');
    k.eye({ at: k.j('LeftEye'), r: 0.0168 * hs, dir: [1, 0.05, 0.45], iris: 0.86, pupil: 0.5, lid: sick ? 20 : 13, slant: sick ? 16 : 2, rim: 0.3 });
    const at = h(0, -0.003, 0.09);
    beak(k, { at, len: tip[2] - at[2], wide: 0.024 * hs, high: 0.023 * hs, low: 0.016 * hs, hook: 0.16, full: 0.78, tip: 0.66 });
    // the body in its rows, bigger towards the tail; those of the breast come down over the bend of the wing
    const line = [T(0, 0.005, 0.31), T(0, -0.01, 0.2), T(0, -0.01, 0.05), T(0, 0, -0.1), T(0, 0.045, -0.2), k.j('Tail1')], y0 = k.j('LeftShin')[1];
    if (!silk) {
      plumage(k, { line, gap: 0.052, len: 0.105 * fl, wide: 0.036, rise: 0.16, where: ({ p, s, part }) => (part === 'head' || (bare && part === 'neck') ? 0 : (p.y < y0 + 0.06 ? 0.85 : 1) * lerp(0.82, 1.1, s)) });
      if (!bare) plumage(k, { kind: 'hackle', line: [h(0, -0.008, 0.0), n[2], n[1], [0, n[0][1] - 0.01, n[0][2]]], gap: sick ? 0.026 : 0.03, len: 0.125 * (0.6 + 0.4 * fl) * (sick ? 1.4 : 1), wide: 0.0165, tip: 0.6, rise: 0.07, fine: 4, lift: sick ? 0.013 : 0.004, way: (_p, q) => new Vector3(q.x * 0.55, -1, -0.42), where: ({ n: q, s }) => (s < 0.1 && q.z > 0.1 ? 0 : (0.55 + 0.6 * s) * (q.z > 0.45 ? 1 - 0.55 * s : 1)) });
      else plumage(k, { kind: 'body', line: [[0, n[0][1] + 0.01, n[0][2]], [0, n[0][1] - 0.05, n[0][2] - 0.04]], gap: 0.03, len: 0.08, wide: 0.026, rise: 0.22 });
      tufts(k, 'fluff', (q) => (q.part === 'thigh' && q.s > 0.18 ? (q.s > 0.9 ? 0.6 : 1) : 0), { gap: 0.04, len: 0.075 * fl, wide: 0.026, rise: 0.2, way: (_p, q) => [q.x * 0.2, -1, -0.3] });
    } else {
      // hair more than feathers: long soft locks, lying anyhow
      const o = { len: 0.086 * fl, wide: 0.0165, thick: 0.6, gap: 0.0325, rise: 0.36, droop: 0.42, vary: 0.8 };
      k.shag((q) => (q.part === 'trunk' || (q.part === 'neck' && q.s < 0.94) ? 0.95 : 0), { ...o, way: (_p, q) => [q.x * 0.35, -0.7, -0.75] });
      k.shag((q) => (q.part === 'thigh' ? 0.95 : q.part === 'shank' ? 0.6 : 0), { ...o, len: 0.085 * fl, gap: 0.033, way: (_p, q) => [q.x * 0.6, -1, -0.1] });
    }
    const wl = k.b('wings');
    wing(k, { long: [0.2 * wl, 0.235 * wl, 0.24 * wl, 0.24 * wl, 0.165 * wl], wide: 0.03, off: 0.014, thick: 0.021, camber: 0.1 });
    if (k.opt('tail') === 'puff') k.shag((q) => (q.part === 'trunk' && q.s > 0.8 ? 1 : 0), { len: 0.15 * tl * 1.5, wide: 0.02, thick: 0.5, gap: 0.024, rise: 0.75, droop: 0.35, way: (_p, q) => [q.x * 0.5, 0.35, -1] });
    else tailFan(k, { n: 14, len: (m) => (0.27 - 0.06 * m * m) * tl, wide: 0.037, open: sick ? 40 : 56, tent: 68, droop: -0.05, coverts: 3, fine: 2 });
    if (sick) sickles(k, tl);
    if (k.opt('crest') === 'globe') { if (silk) puff(k, h, hs, fl); else globe(k, h(0, 0.055, 0.012), 0.058 * hs * (0.75 + 0.25 * fl), 0.02 * hs); }
    if (k.opt('feet') === 'feathered') boots(k, fl);
    claws(k, 0.03, 0.0065);
    if (sick) k.sides((s, side) => { const [x, y, z] = k.j(side + 'Toe'), [fx, fy, fz] = k.j(side + 'Foot'), a = 0.42, q: V3 = [lerp(x, fx, a) - s * 0.008, lerp(y, fy, a), lerp(z, fz, a) - 0.006]; k.spike('claw', [q, [q[0] - s * 0.016, q[1] + 0.004, q[2] - 0.022], [q[0] - s * 0.022, q[1] + 0.018, q[2] - 0.04]], 0.0085, k.on(side + 'Foot'), { steps: 6, cols: 7 }); });
    headgear(k, h, hs, k.b('comb'), k.opt('comb'), sick);
    places(k, silk ? [0.04, 0.034] : [0.02, 0.021]);
    // a hat sits behind the comb
    const back = k.flesh.hit(h(0, 0.02, 0.012), [0, 1, -0.35]);
    if (back) k.anchor('hat', { bone: 'Head', at: back, up: [0, 1, -0.42], r: 0.047 * hs });
  },
  fine: (_x, y, _z, k) => (y > k.j('Head')[1] - 0.05 ? 2.2 : y < 0.2 ? 1.4 : 1),
});

type RGBs = Record<string, [number, number, number]>;
/** One feather's colours. */
function plume(p: Spot, b: Barb, c: RGBs, t: Traits): void {
  const pat = t.pattern, small = b.kind === 'body' || b.kind === 'covert' || b.kind === 'lesser' || b.kind === 'fluff' || b.kind === 'crest' || b.kind === 'under' || b.kind === 'uppertail', rim = small ? Math.max(edge(Math.abs(b.u), 0.65, 0.06), edge(b.v, 0.83, 0.04)) : Math.max(edge(Math.abs(b.u), 0.76, 0.12), edge(b.v, 0.93, 0.05)), shaft = Math.abs(b.u) < 0.05, quill = b.kind === 'primary' || b.kind === 'secondary' || b.kind === 'tertial', tail = b.kind === 'tail' || b.kind === 'sickle' || b.kind === 'uppertail' || b.kind === 'undertail';
  const cape = b.kind === 'hackle' || b.kind === 'saddle';
  p.set(cape ? c.hackle : tail ? c.tail : b.kind === 'crest' ? c.crest : (b.kind === 'body' && (p.z > 0.12 || p.ny < -0.15)) || b.kind === 'fluff' ? c.breast : c.coat);
  if (quill && pat !== 'laced' && pat !== 'barred') p.mix(c.tail, b.kind === 'primary' ? 0.85 : 0.35);
  if (b.kind === 'covert' && t.options.tail === 'sickles') p.mix(c.tail, edge(b.i, 0.1, 0.02) * (b.v > 0.6 ? 0.9 : 0.5));
  if (cape && pat !== 'barred' && pat !== 'laced') p.mix(c.dark, (pat === 'collared' ? 0.95 : 0.5) * (1 - edge(Math.abs(b.u), 0.5, 0.3)) * edge(b.v, 0.42, 0.2));
  if (b.kind === 'crest') return void p.mix(c.crest[0] > 0.5 ? c.dark : c.light, (c.crest[0] > 0.5 ? 0.4 : 0.32) * rim);
  if (pat === 'laced') p.mix(c.dark, rim * (b.kind === 'fluff' ? 0.5 : 1));
  else if (pat === 'barred') {
    const gap = b.kind === 'tail' || b.kind === 'sickle' ? 0.16 : 0.235;
    p.mix(c.dark, 0.92 * (small ? (b.v > 0.6 && b.v < 0.83 ? 1 : b.v < 0.1 ? 1 : 0) : edge(Math.cos((2 * Math.PI * (b.v - 0.78)) / gap), 0.05, 0.5)));
  } else {
    p.tone(t.options.plumage === 'silk' ? 1 - 0.08 * rim : small ? 1 - 0.24 * rim : 1 - 0.3 * rim);
    if (pat === 'speckled' && !cape && b.kind !== 'tail' && b.kind !== 'sickle') p.mix(c.dark, 0.8 * edge(b.v, 0.62, 0.05) * (1 - edge(b.v, 0.83, 0.04))).mix(c.light, edge(b.v, 0.83, 0.04));
  }
  // (a green sheen on a cock's tail)
  if (t.options.tail === 'sickles' && tail) p.mix([0.36, 0.62, 0.5], 0.34 * edge(Math.abs(b.u), 0.1, 0.1) * (1 - edge(Math.abs(b.u), 0.7, 0.2)));
  if (shaft && !cape) p.tone(tail || quill ? 1.25 : 0.88);
}

/** The long curved feathers of a cock's tail, and those that hang from his back on either side. */
function sickles(k: Kit, tl: number): void {
  const bones = k.skel.roles.tail, a = v3(k.j('Tail1')), d = v3(k.j('Tail2')).sub(a).normalize(), up = new Vector3(0, -d.z, d.y), L = 0.62 * tl, chain = k.chain(bones);
  const one = (s: number, i: number, f: number, out: number, rise: number) => {
    const pts = [0, 0.18, 0.4, 0.62, 0.82, 1].map((v) => a.clone().addScaledVector(d, L * f * (1.02 * v - 0.42 * v ** 2.6)).addScaledVector(up, L * f * (rise * Math.sin(v * 2.2) - 0.62 * v ** 2.4)).add(new Vector3(s * (0.012 + out * (0.35 + v * 0.9)), 0, 0)));
    const c = curve(pts);
    feather(k, 'sickle', { line: pts, out: new Vector3(s * 0.9, 0.5, 0.1), wide: 0.03 * (0.7 + 0.3 * f) * (0.7 + 0.3 * tl), tip: 0.75, fine: 3, cup: 0.35, i, skin: (v) => chain(c(v)) });
  };
  for (const s of [1, -1]) {
    one(s, 0, 1.12, 0.012, 0.5);
    one(s, 0.2, 0.92, 0.03, 0.44);
    one(s, 0.4, 0.8, 0.045, 0.32);
    one(s, 0.6, 0.66, 0.056, 0.2);
    one(s, 0.8, 0.54, 0.062, 0.06);
  }
  const T = trunk(k), fl = k.b('fluff');
  plumage(k, { kind: 'saddle', line: [T(0, 0.02, -0.06), T(0, 0.04, -0.15), T(0, 0.055, -0.22)], gap: 0.03, len: 0.17 * fl, wide: 0.0145, tip: 0.7, rise: 0.07, fine: 4, droop: 0.12, lift: 0.01, way: (p, q) => new Vector3(Math.sign(p.x) * Math.abs(q.x) * 0.5, -0.75, -0.8), where: ({ n }) => (n.y > 0.28 ? 1 : 0) });
}

/** A silkie's puff: locks from the crown out over it on all sides. (`globe` in birds.ts is the one of real feathers.) */
function puff(k: Kit, h: (x: number, y: number, z: number) => V3, hs: number, fl: number): void {
  const c = v3(h(0, 0.05, 0.012)), skin = k.on('Crest'), n = 120, R = 0.05 * hs * (0.75 + 0.25 * fl);
  for (let i = 0; i < n; i++) {
    const y = 1 - (i / n) * 1.45, a = i * 2.39996, r = Math.sqrt(Math.max(0, 1 - y * y)), d = new Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    // (the eyes see out from under it)
    if (d.z > 0.15 && d.y < 0.3) continue;
    k.lock(c.clone().addScaledVector(d, R * 0.62), d.clone().add(new Vector3(0, 0.05 - 0.5 * r, d.z > 0 ? 0 : -0.12)).normalize(), { len: R * 1.05, wide: 0.0135 * hs, thick: 0.6, droop: 0.35, skin, on: 'lock' });
  }
}
/** Feathers down the leg and out over the toes. */
function boots(k: Kit, fl: number): void {
  k.sides((s, side) => {
    const [x, , z] = k.j(side + 'Toe'), on = k.on(side + 'Toe');
    for (let i = 0; i < 15; i++) { const a = lerp(-0.2, 2.7, i / 14), q = new Vector3(Math.sin(a) * s, 0, Math.cos(a)); k.lock([x + q.x * 0.016, 0.034 + 0.018 * (i % 2), z + q.z * 0.016], [q.x, -0.05 + 0.12 * (i % 3), q.z], { len: 0.09 * fl * (0.8 + 0.2 * (i % 2)), wide: 0.0165, thick: 0.4, droop: 0.2, skin: on }); }
  });
}

/** Comb, wattles and ear lobes. */
function headgear(k: Kit, h: (x: number, y: number, z: number) => V3, hs: number, m: number, kind: string, cock: boolean): void {
  if (m > 0.05) {
    if (kind === 'single') {
      // one blade over the crown, notched into points that lean back, its end free of the head
      const n = 46, c = 9, P = new Float32Array((n + 1) * c * 3), H = new Float32Array(P.length), spikes = 5, skins: Float32Array[] = [];
      for (let i = 0; i <= n; i++) {
        const s = i / n, z = lerp(0.098, -0.035, s), top = k.flesh.hit(h(0, 0.02, Math.max(z, 0.0)), [0, 1, 0]), y0 = (top ? top.y : h(0, 0.07, 0)[1]) - 0.006 * hs + (z < 0 ? -z * 0.2 * hs : 0), env = Math.pow(Math.sin(Math.PI * Math.pow(clamp(s * 0.94 + 0.02, 0, 1), 0.85)), 0.55), f = (s * spikes) % 1, tooth = s > 0.97 ? 0 : Math.pow(1 - Math.abs(f * 2 - 1.1) / 1.1, 0.9), high = hs * m * (0.02 + 0.017 * env + 0.03 * env * clamp(tooth, 0, 1)) * (s > 0.86 ? lerp(1, 0.35, (s - 0.86) / 0.14) : 1), wide = 0.0075 * hs * (0.7 + 0.3 * m) * Math.pow(Math.sin(Math.PI * clamp(s * 0.9 + 0.05, 0, 1)), 0.4);
        for (let j = 0; j < c; j++) {
          const q = (j / (c - 1)) * Math.PI, y = Math.pow(Math.sin(q), 0.75) * high, x = Math.sign(Math.cos(q)) * Math.pow(Math.abs(Math.cos(q)), 0.6) * wide * (1 - 0.45 * (y / high)), o = (i * c + j) * 3, lean = (y / (0.06 * hs)) * 0.014 * hs;
          P.set([x, y0 + y, h(0, 0, z)[2] - lean], o);
          H.set([Math.cos(q), Math.sin(q), 0], o);
          const w = smoothstep(0.1, 0.9, y / (0.075 * hs));
          skins.push(k.skel.skin({ Head: 1 - w, Comb: w }));
        }
      }
      addGrid(k.sink('comb'), n + 1, c, P, (i, j) => skins[i * c + j], { hint: H });
    } else if (kind === 'horns') k.sides((s) => k.spike('comb', [h(0.008 * s, 0.045, 0.085), h(0.016 * s, 0.075, 0.09), h(0.032 * s, 0.1, 0.078)], 0.0095 * hs, k.on('Head'), { steps: 7, cols: 8, tip: 0.35 }));
    else {
      // a low cushion sunk on the crown, warty: a rose with a spike behind, or a walnut over the beak
      const rose = kind === 'rose', g = 0.7 + 0.4 * m;
      k.bead('comb', h(0, rose ? 0.062 : 0.05, rose ? 0.058 : 0.082), [0.021 * hs * g, 0.02 * hs * g, (rose ? 0.042 : 0.026) * hs * (0.8 + 0.2 * g)], k.on('Head'), { rows: 22, cols: 30, turn: [rose ? 14 : 24, 0, 0], warp: (p) => {
        const c = cells(p.x * 0.9, p.y, p.z * (rose ? 1.7 : 1), 0.42, 5), v = 1 + 0.2 * (1 - smoothstep(0, 0.55, c.d)) * smoothstep(-0.3, 0.2, p.y);
        p.multiplyScalar(v);
        if (rose && p.z < -0.35) { const e = (-p.z - 0.35) / 0.65; p.x *= 1 - 0.8 * e; p.y = p.y * (1 - 0.7 * e) + 0.55 * e; p.z -= 0.35 * e; }
      } });
    }
  }
  const wt = kind === 'walnut' ? 0.5 : 0.45 + 0.55 * m;
  if (m > 0.05) k.sides((s, side) => {
    const j = v3(k.j(side + 'Wattle')), l = 0.034 * hs * wt * (cock ? 1.15 : 1);
    k.bead('comb', j.clone().add(new Vector3(0.002 * s, -l * 0.82, 0)), [0.0075 * hs * (0.7 + 0.3 * wt), l, 0.021 * hs * (0.55 + 0.45 * wt)], k.on(side + 'Wattle'), { rows: 10, cols: 12, turn: [-8, 0, 5 * s], warp: (p) => { const f = (1 - p.y) / 2; p.z *= 0.55 + 0.55 * f; p.x *= 1 + 0.12 * Math.sin(p.z * 9) * f; } });
  });
  k.sides((s) => k.bead('lobe', h(0.0445 * s, -0.012, 0.004), [0.006 * hs, 0.0165 * hs, 0.0125 * hs], k.on('Head'), { rows: 8, cols: 10, turn: [0, 12 * s, 0] }));
}

/** What a chick has: down, a big dark eye, wings no longer than a thumb. */
function young(k: Kit, h: (x: number, y: number, z: number) => V3, hs: number): void {
  const fl = k.b('fluff'), tip = birdOf(k.skel).beak, at = h(0, 0.0, 0.17);
  k.eye({ at: k.j('LeftEye'), r: 0.03 * hs, dir: [1, 0.05, 0.62], iris: 0.98, pupil: 0.86, lid: 12, rim: 0.14, glint: 0.3 });
  beak(k, { at, len: tip[2] - at[2], wide: 0.036 * hs, high: 0.032 * hs, low: 0.022 * hs, hook: 0.08, full: 0.7, tip: 0.7 });
  const o = { len: 0.064 * fl, wide: 0.0175, thick: 0.6, gap: 0.031, rise: 0.5, droop: 0.12, vary: 0.8 }, eye = h(0.1, 0.062, 0.1);
  k.shag((q) => (q.part === 'trunk' || q.part === 'neck' ? 1 : q.part === 'thigh' ? 0.8 : 0), { ...o, way: (_p, n) => [n.x * 0.2, -0.45, -0.9] });
  k.shag((q) => (q.part === 'head' && Math.hypot(Math.abs(q.x) - eye[0], q.y - eye[1], q.z - eye[2]) > 0.048 * hs && q.z < h(0, 0, 0.165)[2] ? 1 : 0), { ...o, len: 0.042 * fl, wide: 0.0135, gap: 0.0265, way: (p, n) => [n.x * 0.2, p.y < h(0, 0.02, 0)[1] ? -0.5 : 0.1, -0.9] });
  const wl = k.b('wings');
  wing(k, { long: [0.08 * wl, 0.1 * wl, 0.1 * wl, 0.1 * wl, 0.07 * wl], wide: 0.022, primaries: 6, secondaries: 6, tertials: 2, coverts: 2, off: 0.02, thick: 0.024 });
  claws(k, 0.022, 0.006);
  places(k, [0.036, 0.034]);
}
