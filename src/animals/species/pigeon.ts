import { Matrix4, Vector3 } from 'three';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { ball, lathe, sheet } from '../../core/prims';
import { Barb, barb, beak, beakTo, BirdJoints, BIRD_CHANNELS, BirdWays, birdOf, claws, crest, dangle, feather, places, scales, tufts } from '../birds';
import { alive, beat, carried, dangling, darts, fan, over, toes, wings } from '../clips/bird';
import { Kit, v3 } from '../kit';
import { edge, noise, Spot } from '../paint';
import { airborne, band, bared, between, big, Build, cap, circle, clip, coat, crush, Cs, eyeOf, facing, figure, finish, foremost, gaze, HOPPING, HOPS, inBill, inside, jointsOf, KIN, Loc, locs, loop, made, neckRing, onHead, outer, PASTIMES, PERCHED, Place, press, rimOf, shankAt, sitter, span, stroll, strung, swell, TIP, upright } from '../perchers';
import { blinks, hold, keys, ramp, wave } from '../pose';
import { AnimalClip, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';

// ---- one build: a great breast on two short legs, and over it a small head that is always a step behind ---------------------------------------------------
const STROLLING: BirdWays = { bob: 1, waddle: 1.5, legs: 'behind', neck: 0.55, beat: { rate: 5, up: 62, down: 48, fold: 0.6 }, open: { arm: -10, fore: 30, hand: -26, quills: [-98, -94, -86, -58, -30] }, fan: 22 };
const DOVE: Build = {
  joints: {
    body: [0.4, -0.045], hips: [0.35, -0.165], chest: [0.45, 0.078], neck: [[0.535, 0.148], [0.605, 0.18]], head: [0.668, 0.19], jaw: [0.7, 0.272], beak: [0.685, 0.385], eye: [0.072, 0.738, 0.242],
    tail: [[0.33, -0.245], [0.265, -0.5]],
    leg: { x: 0.078, foot: 0.088, hip: [0.315, -0.01], knee: [0.25, 0.056], hock: [0.132, -0.026], ball: [0.022, 0.02] }, toes: { In: [0.102, -27], Mid: [0.126, 1], Out: [0.104, 29], Back: [0.066, 178] },
    wing: { x: [0.128, 0.192, 0.192, 0.146], shoulder: [0.515, 0.098], elbow: [0.4, -0.095], wrist: [0.458, 0.14], tip: [0.352, -0.09], lie: [-70, -68, -68, -70, -72] },
  },
  ways: STROLLING,
  trunk: [[0.2, 0.015, 0.094, 0.082, 0.094], [0.12, 0, 0.148, 0.118, 0.146], [-0.01, -0.008, 0.166, 0.116, 0.156], [-0.15, 0, 0.118, 0.08, 0.108]], stern: [0.05, 0.036],
  breast: [0.13, 0.045, 0.14, 0.128, 0.135], belly: [-0.02, 0.05, 0.132, 0.1, 0.16],
  neck: [0.13, 0.094, 0.076], skull: [0.062, 0.026, 0.084, 0.079, 0.098], cheek: [0.036, 0.022, 0.034, 0.05, 0.045, 0.058],
  thigh: [0.048, 0.054], shank: 0.0148, toe: 0.0126, wing: [0.21, 0.25, 0.27, 0.31, 0.3],
};
const headOf = (t: Traits): number => t.body.head * (1 + 0.16 * t.toon);
const fantail = (o: Record<string, string>): boolean => o.tail === 'fan';
const joints = (t: Traits): BirdJoints => {
  const j = jointsOf(DOVE, t, headOf(t)), [y, z] = j.tail[0];
  // a fantail's stands up behind it like a plate on a shelf
  return fantail(t.options) ? { ...j, tail: [[y + 0.02, z + 0.035], [y + 0.26, z + 0.01]] } : t.options.tail === 'long' ? { ...j, tail: [[y, z], [y - 0.04, z - 0.25]] } : j;
};
const loc = locs((t) => new Loc(joints(t), headOf(t)));

// ---- the coats -------------------------------------------------------------------------------------------------------------------------------------
type Coat = (p: Spot, c: Cs, l: Loc, b: Barb | null, t: Traits) => void;
const plain: Coat = (p, c, l, b) => {
  p.set(c.coat).mix(c.breast, inside(l.over(-1, (l.fore - 4) / 400, (4 - l.round) / 500), 0.006)).mix(c.belly, inside(l.over(-1, -1, Math.min((-18 - l.round) / 500, 0.03 - l.along)), 0.006));
  if (!big(b)) p.mix(c.crown, inside(l.over(1, (l.high - 0.7) * 0.2, -1), 0.02));
  if (!b) return;
  if (b.kind === 'primary') p.set(c.wing).mix(c.bar, 0.35 * edge(b.u, 0.6, 0.15));
  if (b.kind === 'secondary') p.set(c.wing).mix(c.cover, 0.4 * outer(b));
  if (b.kind === 'tertial' || b.kind === 'covert') p.set(c.cover);
  if (b.kind === 'lesser') p.set(c.shoulder);
  if (b.kind === 'under') p.set(c.lining);
  if (b.kind === 'tail') p.set(c.tail);
  if (b.kind === 'uppertail') p.set(c.rump);
  if (b.kind === 'undertail') p.set(c.belly);
  if (b.kind === 'crest') p.set(c.crest);
};
/** What a pigeon has round its neck instead of a necklace: green where you look, and purple as soon as it moves. */
function sheen(p: Spot, c: Cs, l: Loc, b: Barb | null, much = 1): void {
  if (big(b) || b?.kind === 'tail') return;
  const d = l.over(Math.min(0.01 - l.y + 0.2 * l.z, 0.05), 0.1, Math.min(l.along - 0.185 + 0.0003 * l.round, 0.1)), k = inside(d, 0.045) * much;
  if (k <= 0) return;
  // (one band of each: green up on the sides, purple under it and in front)
  const v = l.high - 0.24 - 0.0042 * Math.max(0, l.fore) + 0.16 * (noise(p.x, p.y, p.z, 0.035, 2) - 0.5);
  p.mix(c.gloss, k * 0.75).mix(c.sheen, k * 0.95 * edge(v, 0, 0.14) * (1 - 0.7 * edge(v, 0.62, 0.12)));
  if (b) p.tone(1 + 0.3 * edge(b.u, 0.1, 0.3) - 0.12 * rimOf(b));
}
const COATS: Record<string, Coat> = {
  plain,
  rock(p, c, l, b, t) {
    // blue-grey, two black bars over a shut wing and one at the end of the tail
    plain(p, c, l, b, t);
    sheen(p, c, l, b);
    if (!b) return;
    if (b.kind === 'covert') p.mix(c.bar, TIP(b, 0.5) * (b.i < 0.6 ? 1 : 0));
    if (b.kind === 'secondary') p.set(c.cover).mix(c.bar, span(b.v, 0.62, 0.84));
    if (b.kind === 'tertial') p.mix(c.bar, span(b.v, 0.5, 0.76));
    if (b.kind === 'tail') p.mix(c.bar, span(b.v, 0.78, 0.95));
  },
  chequer(p, c, l, b, t) {
    // a flier's coat: every feather of the wing with a dark point, and white where it was ringed for luck
    plain(p, c, l, b, t);
    sheen(p, c, l, b);
    if (!b) return;
    if (b.kind === 'covert' || b.kind === 'lesser' || b.kind === 'tertial') p.mix(c.bar, 0.95 * edge(b.v, 0.3 + 0.42 * Math.abs(b.u), 0.05));
    if (b.kind === 'secondary') p.mix(c.bar, span(b.v, 0.4, 0.8));
    if (b.kind === 'primary') p.mix(c.light, b.i > 0.62 ? 1 : 0);
    if (b.kind === 'tail') p.mix(c.bar, span(b.v, 0.78, 0.95));
  },
  collared(p, c, l, b, t) {
    // the fat one from the wood: a white patch on the neck, a white edge to the wing and a pink shirt
    plain(p, c, l, b, t);
    sheen(p, c, l, b, 0.8);
    if (!big(b) && b?.kind !== 'tail') p.mix(c.light, inside(l.over(-1, 0.03 - Math.hypot((l.high - 0.3) * 0.12, (l.fore + 14) / 700), Math.min(0.02 - Math.abs(l.along - 0.17), (l.round - 5) / 500)), 0.004));
    if (b?.kind === 'covert' && b.i > 0.45) p.set(c.light);
    if (b?.kind === 'primary') p.mix(c.light, 0.8 * edge(b.u, 0.72, 0.06));
    if (b?.kind === 'tail') p.mix(c.bar, TIP(b, 0.72));
  },
  turtle(p, c, l, b, t) {
    // feathers of rust with black hearts, and four fine lines of black and white on the neck
    plain(p, c, l, b, t);
    if (!big(b) && b?.kind !== 'tail') {
      const d = 0.042 - Math.hypot((l.high - 0.42) * 0.11, (l.fore + 8) / 620);
      if (l.high < 1.2 && l.high > -0.2) p.mix(l.high * 9 - Math.floor(l.high * 9) < 0.5 ? c.bar : c.light, inside(d, 0.004));
    }
    if (!b) return;
    if (b.kind === 'covert' || b.kind === 'lesser' || b.kind === 'tertial') p.set(c.mark).mix(c.bar, (1 - edge(Math.abs(b.u) + 0.25 * b.v, 0.52, 0.12)) * edge(b.v, 0.1, 0.05));
    if (b.kind === 'tail') p.mix(c.bar, span(b.v, 0.4, 0.8)).mix(c.light, TIP(b, 0.82));
  },
  laced(p, c, l, b, t) {
    // the queen: all of one blue, a cloak of wine over the shoulders, a white patch in the wing and a mask
    plain(p, c, l, b, t);
    if (l.high > 0.5 && !b) p.mix(c.bar, inside(Math.min(0.03 - Math.abs(l.ey - 0.12 * l.ez), l.ez + 0.045)));
    if (!big(b) && b?.kind !== 'tail') p.mix(c.mark, inside(l.over(-1, -1, Math.min(l.along + 0.02, 0.13 - l.along, (l.round - 26) / 400)), 0.01));
    if (!b) return;
    if (b.kind === 'lesser') p.set(c.mark);
    if (b.kind === 'covert') p.set(b.v > 0.55 ? c.mark : c.light);
    if (b.kind === 'tail') p.mix(c.light, 0.8 * TIP(b, 0.78));
    if (b.kind === 'crest') p.set(c.crest).mix(c.light, 0.7 * TIP(b, 0.88));
  },
  pied(p, c, l, b, t) {
    // a white bib like a half moon, white below and at the ends of the wings
    plain(p, c, l, b, t);
    const w = !big(b) && b?.kind !== 'tail' ? l.over(-1, 0.05 - Math.hypot((l.high - 0.16) * 0.12, (l.fore - 70) / 520), Math.max(Math.min(0.035 - Math.abs(l.along - 0.21), (-l.round - 6) / 400), 0.0 - l.along - 0.0006 * l.round)) : -1;
    sheen(p, c, l, b, 0.7);
    p.mix(c.light, inside(w, 0.006));
    if (b?.kind === 'primary') p.set(c.light);
    if (b?.kind === 'covert' || b?.kind === 'secondary') p.mix(c.bar, 0.8 * TIP(b, 0.72));
    if (b?.kind === 'tail') p.mix(c.bar, span(b.v, 0.78, 0.95));
    if (p.part === 'thigh') p.set(c.light);
  },
};

// ---- what it does ------------------------------------------------------------------------------------------------------------------------------------
/** Round to its left and back to where it was, a ring of so many leg lengths. */
const round = (r: number) => (s: number): Place => [r * (1 - Math.cos(TAU * s)), r * Math.sin(TAU * s), 360 * s];
/** Coo, coo-coo: the beak stays shut, the crop does it. `[when, how long, how much]`. */
const coo = (label: string, length: number, notes: [number, number, number][], o: { bow?: number; crop?: number; fan?: number } = {}): AnimalClip => clip(label, 'voice', length, false, (p, t, _u, a) => {
  carried(p, a);
  const k = hold(t, 0.02, 0.4, length - 0.5, length - 0.1), n = notes.reduce((s, [b, l, v]) => s + v * hold(t, b - 0.1, b + 0.04, b + l, b + l + 0.14), 0), low = o.bow ?? 1, crop = o.crop ?? 1;
  p.up += (5 * k - 15 * n) * low;
  p.y -= 0.07 * n * low;
  swell(p, { throat: (0.55 * k + 0.95 * n) * crop, breast: 0.35 * k + 0.35 * n, belly: 0.15 * k });
  gaze(p, a, { up: 4 * k - 22 * n * low, tilt: 3 * wave(t * 0.8) * k }, { up: 0.1 * k - 0.16 * n * low, ahead: 0.08 * n, keep: 0.25 });
  p.tail({ up: -5 * n });
  fan(p, (o.fan ?? 6) * n);
  wings(p, a, { raise: 4 * n });
  p.blink(Math.max(0.5 * Math.min(1, n), blinks(t, length - 0.3)));
}, { into: 'Idle', marks: { call: notes[0][0] } });
const CLIPS: Record<string, AnimalClip | null> = {
  ...PERCHED,
  ...PASTIMES,
  ...alive({
    Hop: HOPS.Hop,
    Call: coo('Coo', 3.2, [[0.45, 0.22, 0.6], [1.0, 0.62, 1], [2.0, 0.36, 0.75]]),
    Drink: clip('Drink', 'eat', 4, true, (p, t, u, a) => {
      carried(p, a);
      // it alone of all birds sucks: the beak stays in, and what goes down is seen on its throat
      const k = keys(t, [[0, 0], [0.65, 1], [2.9, 1], [3.5, 0], [4, 0]]), suck = hold(t, 0.8, 1, 2.6, 2.85);
      beakTo(p, a.L, k, 0.01 - 0.012 * suck, 50);
      swell(p, { throat: suck * (0.42 + 0.34 * wave(t * 3)) });
      p.jaw(4 * suck);
      p.tail({ up: 9 * k + 2 * suck * wave(t * 3 - 0.2) });
      p.breathe(u * 2, 0.5);
      p.blink(blinks(t, 0.72, 1.9, 3.1));
    }, { marks: { dip: 0.7 } }),
    StrutRound: clip('Strut round and round', 'tricks', 7, true, (p, t, u, a) => {
      carried(p, a);
      // blown up, with its tail on the ground, round somebody who is looking the other way; it bows with every coo
      const n = [0.7, 2.45, 4.2, 5.95].reduce((s, b) => s + hold(t, b - 0.35, b, b + 0.4, b + 0.8), 0);
      p.up += 7 - 19 * n;
      p.y -= 0.05 + 0.06 * n;
      swell(p, { throat: 1.05 + 0.4 * n * (0.8 + 0.2 * wave(t * 6)), breast: 0.7 + 0.2 * n, belly: 0.3 });
      gaze(p, a, { up: 3 - 26 * n, left: 16 + 6 * wave(u * 4), tilt: 5 * wave(u * 8) }, { up: 0.16 - 0.24 * n, ahead: 0.06 * n + 0.05 * wave(u * 16), keep: 0.3 });
      p.tail({ up: -9 * (1 - n) + 4 * n });
      fan(p, 11 + 9 * (1 - n));
      wings(p, a, { raise: 7 + 4 * n, spread: 0.03 });
      p.blink(Math.max(0.3 * n, blinks(t, 1.7, 5.1)));
      stroll(p, a, round(1.15), u, 8, 0.26);
    }),
    PeckCrumbs: clip('Pick up crumbs', 'eat', 8, true, (p, t, u, a) => {
      carried(p, a);
      // a few steps, a crumb, another one, a few steps: there is always somebody with a roll
      const stops: [number, number][] = [[1.0, 2], [3.6, 3], [6.3, 2]], s = keys(t, [[0, 0], [0.75, 0.16], [2.0, 0.19], [3.3, 0.48], [4.85, 0.53], [6.0, 0.8], [7.25, 0.84], [8, 1]]), down = stops.reduce((v, [b, n]) => v + hold(t, b - 0.28, b, b + 0.34 * n - 0.1, b + 0.34 * n + 0.2), 0), jab = stops.reduce((v, [b, n]) => { for (let i = 0; i < n; i++) v += hold(t, b + 0.34 * i - 0.07, b + 0.34 * i, b + 0.34 * i + 0.03, b + 0.34 * i + 0.16); return v; }, 0), on = 1 - down;
      p.y -= 0.05;
      if (down > 0) beakTo(p, a.L, down, 0.17 - 0.16 * jab, 60 + 8 * jab, { left: 0.05 * wave(t * 0.7) });
      else gaze(p, a, { left: darts(t, [[0, 0], [2.3, 20], [2.8, -12], [3.2, 0], [5.4, -24], [5.8, 0], [7.6, 14], [7.9, 0]], 0.1), tilt: darts(t, [[0, 0], [2.3, 8], [2.8, 0], [5.4, -10], [5.8, 0]], 0.1) }, { ahead: 0.16 * wave(s * 10) * on, keep: 0.5 });
      p.jaw(14 * jab * (1 - jab) * 2 + 5 * down * (0.5 + 0.5 * wave(t * 6)));
      p.tail({ up: 10 * down });
      p.blink(blinks(t, 1.02, 1.36, 3.62, 3.96, 4.3, 6.32, 6.66));
      stroll(p, a, round(0.95), s, 5, 0.24);
    }, { marks: { peck: 1 } }),
    DeliverLetter: clip('Deliver a letter', 'tricks', 5.6, false, (p, t, _u, a) => {
      carried(p, a);
      // the leg with the tube on it is held out; it looks at the leg, at you, at the leg again. Then it salutes
      const k = hold(t, 0.45, 0.95, 3.3, 3.75), salute = hold(t, 3.95, 4.25, 4.7, 5.05), proud = hold(t, 0.05, 0.4, 5.0, 5.45), nod = hold(t, 2.55, 2.68, 2.72, 2.9);
      over(p, a, -0.95 * Math.min(1, 1.25 * k));
      p.up += 9 * proud;
      p.leg('L', { up: 0.5 * k, flat: 1 - k });
      dangling(p, 'L', ramp(t, 0.55, 1.05) * (1 - ramp(t, 3.2, 3.6)), [104, 64, 100, 122], 5);
      toes(p, { grip: 16 * k, shut: 0.4 * k }, 'L');
      const see = darts(t, [[0, 0], [1.15, 1], [1.85, 0], [2.95, 0]], 0.12), left = darts(t, [[0, 0], [1.15, 30], [1.85, -16], [3.5, 0]], 0.12);
      swell(p, { breast: 0.65 * proud, throat: 0.4 * proud });
      gaze(p, a, { up: 9 * proud - 48 * see - 14 * nod, left, tilt: 10 * see + 6 * nod }, { up: 0.12 * proud - 0.2 * see, ahead: 0.14 * see, keep: 0.3 });
      wings(p, a, { raise: 4 * proud }, 'L');
      wings(p, a, { raise: 4 * proud + 96 * salute, spread: 0.8 * salute, sweep: 62 * salute, bend: 74 * salute }, 'R');
      p.tail({ up: 6 * proud - 8 * nod });
      p.blink(blinks(t, 1.2, 1.9, 3.5, 5.2));
    }, { into: 'Idle', marks: { offer: 1.1, salute: 4.25 } }),
    FlockTurn: clip('Turn with the flock', 'air', 5, true, (p, t, u, a) => {
      // all grey, then all white: over on one side and over on the other, and through the turn on stiff wings
      const bank = 66 * wave(u + 0.25), g = clamp(Math.abs(bank) / 40 - 0.6, 0, 1);
      p.left += 40 * wave(u);
      p.y += 0.6 * Math.abs(wave(u)) + 0.02 * wave(u * 25);
      airborne(p, a, 5 + 3 * wave(u * 2), { bank, fan: 22 + 16 * g, left: 10 * wave(u + 0.25) });
      wings(p, a, between({ spread: 1, ...beat(u * 25, birdOf(p.skel).ways.beat) }, { spread: 1, raise: 104, bend: 9, pitch: 3 }, g * 0.92));
      p.blink(blinks(t, 1.2, 3.7));
    }, { speed: 11, tempo: false }),
    Tumble: clip('Tumble over backward', 'air', 3, true, (p, t, u, a) => {
      // the wings clapped over the back, twice over like a dropped hat, and on as if nothing had been
      const over_ = keys(t, [[0, 0], [0.55, 0], [0.8, 60], [1.75, 660], [2.0, 720], [3, 720]]), k = hold(t, 0.4, 0.62, 1.72, 2.0), fall = keys(t, [[0, 0], [0.45, 0.9], [0.85, 2.3], [1.35, 1.75], [1.9, 0.3], [2.25, 0], [3, 0]]);
      p.y += fall;
      airborne(p, a, 5 + 12 * hold(t, 2, 2.2, 2.5, 2.9), { fan: 22 + 20 * k });
      p.up += over_;
      wings(p, a, between({ spread: 1, ...beat(u * 15, birdOf(p.skel).ways.beat) }, { spread: 0.72, raise: 146, bend: 12 }, k));
      p.blink(0.8 * hold(t, 0.7, 0.8, 1.7, 1.85));
    }, { speed: 8, tempo: false, marks: { clap: 0.6 } }),
  }),
};
const FANTAIL = alive({
  Quiver: clip('Quiver behind the lace', 'feel', 4, true, (p, t, u, a) => {
    carried(p, a);
    // on tiptoe, the head laid back against its own tail, and the neck trembling with so much beauty
    const s = wave(t * 7) * (0.7 + 0.3 * wave(u)), step = (o: number) => Math.max(0, wave(u * 4 + o));
    over(p, a, 0.5 * wave(u * 4 + 0.5));
    for (const [id, o] of [['L', 0], ['R', 0.5]] as const) { p.leg(id, { up: 0.16 * step(o), flat: 1 - step(o), curl: 22 * step(o), tip: 14 }); toes(p, { grip: 20 * step(o), shut: 0.5 * step(o) }, id); }
    p.up += 13;
    p.y += 0.04;
    swell(p, { throat: 0.5, breast: 0.95 + 0.05 * s });
    gaze(p, a, { up: 14 + 2 * s, left: 14 * wave(u) }, { up: -0.12 + 0.02 * s, ahead: -0.34 + 0.05 * s, left: 0.03 * wave(t * 7 + 0.25) });
    wings(p, a, { raise: 6 + 2 * s, spread: 0.06 });
    p.tail({ up: 3 * s, left: 4 * wave(u) });
    fan(p, 3 * s, 0);
    p.blink(blinks(t, 1.4, 3.1));
  }),
});
const POUTER = alive({
  Call: coo('Coo from the depths', 3.6, [[0.5, 0.3, 0.7], [1.15, 0.8, 1], [2.4, 0.4, 0.8]], { crop: 1.2, bow: 0.6 }),
  Boast: clip('Blow itself up', 'tricks', 5, false, (p, t, _u, a) => {
    carried(p, a);
    // breath by breath, up onto its toes, until it can no longer see over itself; and then the air goes out of it
    const air = keys(t, [[0, 0], [0.45, 0.35], [0.6, 0.3], [1.05, 0.7], [1.2, 0.64], [1.7, 1.08], [1.9, 1], [3.5, 1.04], [3.62, 1.1], [4.3, 0], [5, 0]]), out = hold(t, 3.6, 3.75, 4.1, 4.5), top = clamp(air, 0, 1);
    p.up += 11 * top - 9 * out;
    p.y += 0.09 * top - 0.12 * out;
    p.leg('*', { tip: 26 * top });
    swell(p, { throat: 1.75 * air, breast: 0.5 * air });
    gaze(p, a, { up: 12 * top - 16 * out, left: darts(t, [[0, 0], [2.1, 24], [2.8, -22], [3.4, 0]], 0.12) }, { up: 0.12 * top - 0.14 * out, ahead: -0.16 * top });
    wings(p, a, { raise: 6 * top + 10 * out * (1 + 0.4 * wave(t * 9)), spread: 0.08 * out });
    p.tail({ up: -8 * top });
    p.jaw(16 * out);
    p.blink(Math.max(0.6 * out, blinks(t, 2.15, 2.85, 4.7)));
  }, { into: 'Idle', marks: { full: 1.7, puff: 3.62 } }),
});
const CROWNED = alive({ Call: coo('Boom', 4.2, [[0.6, 0.5, 0.9], [1.6, 0.34, 0.7], [2.3, 0.9, 1.1]], { bow: 1.35, fan: 26 }) });
const HOMING = alive({
  Race: clip('Race home', 'air', 0.25, true, (p, _t, u, a) => {
    p.y += 0.05 * wave(u + 0.3);
    airborne(p, a, -2 + 1.5 * wave(u - 0.1), { fan: 5, look: 0 });
    const b = beat(u, { up: 52, down: 46, fold: 0.7 });
    wings(p, a, { spread: 0.9, ...b, sweep: (b.sweep ?? 0) - 13 });
    gaze(p, a, {}, { ahead: 0.42, up: -0.16 });
  }, { speed: 22, tempo: false }),
});

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
const WEAR: WearDef[] = [
  {
    id: 'pigeon-postcap', label: 'Post cap', slot: 'head', for: KIN, about: 'Blue cloth, a red band, a patent peak and a little horn in brass. The badge of the oldest service there is.',
    channels: { cloth: made('felt', '#33507c'), band: made('cloth', '#b5372f'), peak: made('plastic', '#23242b'), brass: made('metal', '#e0b24c'), strap: made('leather', '#2c2523') },
    build(k) {
      crush(k);
      const { r, m, s, P } = onHead(k, 0.76, { up: -0.22, ahead: 0.02, tilt: -4, roll: 4 }), n = k.n(40);
      // the band, and over it a crown that stands up in front and is a hand too wide
      lathe(k.sink('band'), [[1.0, -0.04], [1.04, -0.02], [1.05, 0.36], [1.0, 0.4]], m, s, { cols: n });
      const rise = (p: Vector3) => { const e = Math.hypot(p.x, p.z), a = p.z / (e || 1); if (p.y > 0.42) p.y += 0.24 * e * a * smoothstep(0.42, 0.7, p.y) + 0.03 * e * Math.sin(Math.atan2(p.x, p.z) * 4); };
      lathe(k.sink('cloth'), [[1.0, 0.38], [1.08, 0.44], [1.34, 0.72], [1.38, 0.8], [1.33, 0.86], [0.8, 0.9], [0.3, 0.88], [0.001, 0.87]], m, s, { cols: n, warp: rise });
      const ring = (e: number, y: number) => Array.from({ length: 48 }, (_, i) => { const p = new Vector3(Math.sin((i / 48) * TAU) * e, y, Math.cos((i / 48) * TAU) * e); rise(p); return p.applyMatrix4(m); });
      loop(k, 'band', ring(1.385, 0.8), r * 0.04, s, 6);
      loop(k, 'brass', ring(1.055, 0.38), r * 0.028, s, 5);
      k.bead('cloth', P(0, 0.93, 0), [r * 0.12, r * 0.06, r * 0.12], s, { rows: 5, cols: 10 });
      // the peak: a new moon bent down over the beak, bound at its edge
      const peak = (u: number, v: number, o: Vector3, h = 0) => { const a = (u * 2 - 1) * 1.12, e = 1.02 + v * 0.66 * Math.pow(Math.cos(a * 1.38), 0.7); return o.copy(P(Math.sin(a) * e, 0.0 - 0.34 * v * v * Math.cos(a) - 0.1 * v + h, Math.cos(a) * e)); };
      for (const g of [1, -1]) sheet(k.sink('peak'), 6, 20, (u, v, o) => void peak(u, v, o, g * 0.02), () => s, new Vector3(0, g, 0));
      loop(k, 'peak', [...Array.from({ length: 25 }, (_, i) => peak(i / 24, 1, new Vector3())), ...Array.from({ length: 12 }, (_, i) => peak(1 - (i + 0.5) / 12, 0, new Vector3()))], r * 0.035, s, 6);
      // the strap over the peak with its two buttons
      k.cord('strap', Array.from({ length: 13 }, (_, i) => { const a = ((i / 12) * 2 - 1) * 1.25; return P(Math.sin(a) * 1.07, 0.06 + 0.06 * a * a, Math.cos(a) * 1.07); }), [r * 0.02, r * 0.055], s, { cols: 6 });
      for (const g of [1, -1]) { const a = 1.25 * g, o = P(Math.sin(a), 0, Math.cos(a)).sub(P(0, 0, 0)).normalize(); k.bead('brass', P(Math.sin(a) * 1.09, 0.16, Math.cos(a) * 1.09), [r * 0.1, r * 0.1, r * 0.055], s, { rows: 6, cols: 10, turn: facing(o) }); }
      // a horn wound once, with its cord
      const H = (x: number, y: number, z = 0) => { const a = x * 0.95; return P(Math.sin(a) * (1.12 + z), 0.52 + y + 0.1, Math.cos(a) * (1.12 + z)); }, w = r * 0.036;
      k.spike('brass', [H(0.3, 0.13, 0.08), H(0.12, 0.17, 0.09), H(-0.1, 0.14, 0.09), H(-0.17, 0.0, 0.08), H(-0.05, -0.1, 0.07), H(0.1, -0.05, 0.1), H(0.08, 0.08, 0.12), H(-0.08, 0.1, 0.14), H(-0.3, 0.06, 0.1)], w * 0.7, s, { tip: 1.5, steps: 20, cols: 7 });
      const bell = H(-0.32, 0.055, 0.1), d = bell.clone().sub(H(-0.2, 0.08, 0.12)).normalize();
      lathe(k.sink('brass'), [[0.4, -0.6], [0.55, 0.1], [0.9, 0.7], [1.5, 1.1], [1.45, 1.2], [0.7, 0.7], [0.001, 0.5]], upright(bell, d, w * 1.7), s, { cols: 12 });
    },
  },
  {
    id: 'pigeon-helmet', label: 'Flying helmet', slot: 'head', for: KIN, about: 'Soft leather lined with fleece, the goggles pushed up. Two hundred crossings, one emergency landing, on a cheese sandwich.',
    channels: { leather: made('leather', '#8a5a36'), seam: made('leather', '#6b4127'), fleece: made('fur', '#efe2c6'), strap: made('leather', '#3d2a20'), frame: made('metal', '#c9a04e'), glass: made('glass', '#a9d4dc'), pad: made('leather', '#33261f') },
    build(k) {
      const R = k.need('hat').r, { e, r } = eyeOf(k), c0 = lerp(e.y, k.need('hat').at.y, 0.12), side = clamp(96 - ((e.y + r * 1.25 - c0) / R) * 60, 50, 82), c = cap(k, 'leather', { off: R * 0.03, thick: R * 0.05, stiff: 3, rows: 18, low: (a) => { const b = Math.abs(a); return lerp(lerp(52, side - 12, smoothstep(20, 60, b)), 116, smoothstep(88, 118, b)) - 12 * smoothstep(140, 180, b); } });
      // fleece turned out along its edge
      const edge = Array.from({ length: 84 }, (_, i) => { const a = (i / 84) * 360; return c.on(a, c.low(a) - 1, 0); });
      loop(k, 'fleece', edge.map((q) => q.p), R * 0.06, c.s, 7);
      edge.forEach((q, i) => { for (const g of [0, 1]) { const d = edge[(i + 1) % 84].p.clone().sub(q.p).normalize(), out = d.clone().cross(q.n).multiplyScalar(g ? 0.5 : -0.5).add(q.n).add(d.multiplyScalar(((i * 7) % 5) * 0.12 - 0.24)); k.lock(q.p, out, { len: R * 0.13, wide: R * 0.055, thick: 0.7, belly: 0.5, droop: 0.1, skin: c.s, sink: 'fleece', points: 3 }); } });
      // three gores with their seams, and a pad over each ear
      for (const a of [40, 180, -40]) k.cord('seam', Array.from({ length: 9 }, (_, i) => c.on(a, (i / 8) * (c.low(a) - 5), R * 0.0).p), [R * 0.022, R * 0.04], c.s, { cols: 6 });
      for (const g of [1, -1]) { const q = c.on(118 * g, 84, -R * 0.03), z = q.n; k.bead('leather', q.p, [R * 0.27, R * 0.3, R * 0.1], c.s, { rows: 8, cols: 18, turn: facing(z) }); loop(k, 'seam', circle(q.p.clone().addScaledVector(z, R * 0.05), z, R * 0.24, 22), R * 0.024, c.s, 5); for (const [x, y] of [[0, 0], [0.09, 0.05], [-0.09, 0.05], [0, -0.1]]) k.bead('strap', q.p.clone().addScaledVector(z, R * 0.09).addScaledVector(new Vector3(0, 1, 0).cross(z).normalize(), x * R).add(new Vector3(0, y * R, 0)), R * 0.024, c.s, { rows: 4, cols: 6 }); }
      // the goggles on the forehead, their strap round the back over the seams
      const t0 = 36, gl = (g: number) => c.on(27 * g, t0 + 3, R * 0.05), size = R * 0.25, st = Array.from({ length: 29 }, (_, i) => { const a = 44 + (i / 28) * 272; return c.on(a, t0 + 26 * Math.sin((i / 28) * Math.PI), R * 0.0); });
      band(k, 'strap', st.map((q) => q.p), st.map((q) => q.n), R * 0.17, R * 0.04, c.s);
      for (const g of [1, -1]) {
        const q = gl(g), z = q.n.clone().add(new Vector3(0, -0.15, 0.55)).normalize(), M = upright(q.p, z, size);
        lathe(k.sink('pad'), [[0.7, -0.6], [1.0, -0.5], [1.1, -0.15], [1.0, 0.12]], M, c.s, { cols: k.n(22) });
        lathe(k.sink('frame'), [[1.0, 0.04], [1.12, 0.1], [1.14, 0.36], [1.04, 0.46], [0.86, 0.46], [0.84, 0.3]], M, c.s, { cols: k.n(24) });
        lathe(k.sink('pad'), [[0.86, 0.18], [0.4, 0.14], [0.001, 0.12]], M, c.s, { cols: 18 });
        lathe(k.sink('glass'), [[0.87, 0.36], [0.6, 0.48], [0.3, 0.54], [0.001, 0.56]], M, c.s, { cols: 18 });
        k.bead('frame', new Vector3(1.12 * g, 0.24, 0).applyMatrix4(M), [size * 0.14, size * 0.24, size * 0.16], c.s, { rows: 5, cols: 8 });
      }
      const a = gl(1).p, b = gl(-1).p, up = c.on(0, t0, R * 0.13).p;
      k.cord('frame', [a.clone().lerp(b, 0.22).addScaledVector(c.on(0, t0).n, R * 0.06), up, b.clone().lerp(a, 0.22).addScaledVector(c.on(0, t0).n, R * 0.06)], R * 0.035, c.s, { cols: 6 });
      // under the chin, with a buckle
      const l = c.on(104, 108, 0), j = v3(k.j('Jaw')), low = k.flesh.hit([0, j.y, k.j('Head')[2]], [0, -0.6, 1], 0.5) ?? j.clone().setX(0), o = (g: number, f: number) => { const w = l.p.clone().setX(l.p.x * g).lerp(low, f), h = k.flesh.onto(w); return { p: h.p.addScaledVector(h.n, R * 0.05), n: h.n }; }, ch = [o(1, 0.02), o(1, 0.3), o(1, 0.62), o(1, 1), o(-1, 0.62), o(-1, 0.3), o(-1, 0.02)];
      // (over a pouter's crop there is no way round)
      if (low.distanceTo(j) < R * 1.5) band(k, 'strap', ch.map((q) => q.p), ch.map((q) => q.n), R * 0.13, R * 0.04, c.s), buckle(k, 'frame', { p: ch[1].p.clone().addScaledVector(ch[1].n, R * 0.05), n: ch[1].n }, R * 0.2, ch[2].p.clone().sub(ch[0].p), c.s);
    },
  },
  {
    id: 'pigeon-pearls', label: 'Pearl necklace', slot: 'neck', for: KIN, about: 'Two rows and a drop. A present; from whom is nobody\'s business on this square.',
    channels: { pearl: made('plastic', '#f4ecdf'), clasp: made('metal', '#dcb04c'), stone: made('plastic', '#3f8f7c') },
    build(k) {
      const S = k.trunkAt;
      for (const [f, lean, w] of [[0.34, 0.22, 0.15], [0.08, 0.5, 0.17]] as const) {
        const a = neckRing(k, f, lean), b = a.r * w, q = k.ring(a.at, a.ahead, 60, b * 0.75), pts = q.map((e) => e.p), i0 = foremost(q), line = [...pts.slice(i0), ...pts.slice(0, i0)], long = line.reduce((l, e, i) => l + e.distanceTo(line[(i + 1) % 60]), 0), n = Math.round(long / (b * 2.02) / 2) * 2;
        k.press(pts, b * 1.25);
        strung(line, n).forEach((p, i) => { const mid = Math.abs(i / n - 0.5) * 2; k.bead(i === n / 2 ? 'clasp' : 'pearl', p, b * lerp(0.92, 1.12, mid), S(p), { rows: 8, cols: 12 }); });
        if (f < 0.2) {
          // the drop in front: a stone in a gold claw, and a pearl under it
          const p = line[0], s = S(p), nn = q[i0].n, d = p.clone().addScaledVector(nn, b * 0.5).add(new Vector3(0, -b * 2.1, 0)), h = k.flesh.onto(d, true), at = h.p.addScaledVector(h.n, b * 0.8);
          k.bead('stone', at, [b * 0.95, b * 1.2, b * 0.6], s, { rows: 8, cols: 14, turn: facing(h.n) });
          loop(k, 'clasp', circle(at, h.n, b * 1.12, 22), b * 0.2, s, 6);
          for (let i = 0; i < 4; i++) { const w2 = (i + 0.5) * (TAU / 4), M = upright(at, h.n, b); k.bead('clasp', new Vector3(Math.sin(w2) * 0.82, 0.45, Math.cos(w2) * 0.86).applyMatrix4(M), b * 0.2, s, { rows: 4, cols: 7 }); }
          const e = k.flesh.onto(at.clone().add(new Vector3(0, -b * 2.4, 0)), true), t = e.p.addScaledVector(e.n, b * 0.7);
          k.cord('clasp', [at.clone().add(new Vector3(0, -b * 1.0, 0)), t.clone().add(new Vector3(0, b * 0.9, 0))], b * 0.12, s, { cols: 5 });
          k.bead('pearl', t, [b * 0.72, b * 0.95, b * 0.72], s, { rows: 9, cols: 12, warp: (v) => { if (v.y > 0) { v.x *= 1 - 0.35 * v.y; v.z *= 1 - 0.35 * v.y; } } });
        }
      }
    },
  },
  {
    id: 'pigeon-pilotscarf', label: 'Pilot\'s scarf', slot: 'neck', for: KIN, about: 'White silk. There is always a wind where he stands, even indoors.',
    channels: { silk: made('cloth', '#f3efe4'), edge: made('cloth', '#b8432f') },
    build(k) {
      const a = neckRing(k, 0.2, 0.05), r = a.r, S = k.trunkAt;
      for (const [up, lean, off] of [[-0.14, 0.1, 0.01], [0.16, -0.12, 0.07]]) { const z = a.ahead.clone().add(new Vector3(lean, 0, 0)).normalize(), c = a.at.clone().addScaledVector(a.ahead, r * up); k.strap('silk', c, z, { wide: r * 0.56, thick: r * 0.12, off: r * off, round: true, lie: true, skin: S, cols: 36 }); for (const e of [0.15, 0, -0.14]) k.strap('silk', c.clone().addScaledVector(z, r * e), z, { wide: r * 0.07, thick: r * 0.17, off: r * off, round: true, skin: S, cols: 36 }); }
      // the knot at the nape on its left, and two ends the wind has
      const ring = k.ring(a.at.clone().addScaledVector(a.ahead, r * 0.05), a.ahead, 36, r * 0.16), q = ring.reduce((b, e) => (e.p.z - e.p.x * 0.5 < b.p.z - b.p.x * 0.5 ? e : b)), s = S(q.p);
      k.bead('silk', q.p, [r * 0.27, r * 0.22, r * 0.2], s, { rows: 9, cols: 13, turn: facing(q.n), warp: (p) => { p.x *= 1 - 0.13 * Math.cos(p.y * 6); } });
      for (const [x, y, l, o] of [[0.42, 0.42, 2.9, 0], [0.72, 0.16, 2.3, 1.7]]) {
        const d = new Vector3(x, y, -1).normalize(), side = new Vector3().crossVectors(d, new Vector3(0, 1, 0)).normalize(), n = 20, c = Array.from({ length: n + 1 }, (_, i) => { const f = i / n; return q.p.clone().addScaledVector(d, r * l * f).addScaledVector(side, -r * 0.3 * f * Math.sin(f * 7 + o)).add(new Vector3(0, r * (0.26 * f * Math.sin(f * 9 + o * 1.3) - 0.35 * f * f), 0)); }), out = c.map((_, i) => side.clone().multiplyScalar(-0.35).add(new Vector3(0, 1, 0)).add(new Vector3(0.7 * Math.sin((i / n) * 6 + o), 0, 0)));
        const wide = (f: number) => r * (0.2 + 0.42 * smoothstep(0, 0.4, f));
        band(k, 'silk', c, out, wide, r * 0.05, s);
        // two lines woven in, and a hem
        for (const i of [15, 17]) band(k, 'edge', [c[i], c[i].clone().lerp(c[i + 1], 0.5)], [out[i], out[i]], wide((i + 0.3) / n) * 1.02, r * 0.062, s);
        const e = c[n], t = e.clone().sub(c[n - 1]).normalize(), w = new Vector3().crossVectors(out[n], t).normalize();
        for (let i = -4; i <= 4; i++) k.lock(e.clone().addScaledVector(w, (i / 4) * wide(1) * 0.47), t.clone().addScaledVector(w, 0.06 * i), { len: r * 0.3, wide: r * 0.035, thick: 0.9, droop: 0.2, skin: s, sink: 'silk', points: 3 });
      }
    },
  },
  {
    id: 'pigeon-postbag', label: 'Post bag', slot: 'body', for: KIN, about: 'Worn on the breast, wings free. Two letters, a card from the seaside, and half a pretzel under them.',
    channels: { bag: made('leather', '#9a6236'), flap: made('leather', '#7c4a28'), strap: made('leather', '#4f3222'), brass: made('metal', '#dcae48'), paper: made('cloth', '#f7f0de'), seal: made('plastic', '#b8322c') },
    build(k) {
      const g = k.need('girth').r, a = neckRing(k, 0.02, 0.3), S = k.trunkAt, ring = k.strap('strap', a.at, a.ahead, { wide: g * 0.17, thick: g * 0.045, off: g * 0.01, lie: true, skin: S }), f = ring[foremost(ring)], w = g * 0.46, h = g * 0.4, d = g * 0.17;
      // it hangs from the strap and lies against the breast
      const q = k.flesh.onto(f.p.clone().add(new Vector3(0, -h * 0.95, 0)), true), n = q.n.clone().setX(0).normalize(), up = new Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize(), c = q.p.clone().setX(0).addScaledVector(n, d * 0.9), s = S(q.p), P = (x: number, y: number, z: number) => c.clone().addScaledVector(X, x * w).addScaledVector(up, y * h).addScaledVector(n, z * d);
      press(k, (p) => Math.min(w * 1.15 - Math.abs(p.x), h * 1.2 - Math.abs(p.clone().sub(c).dot(up)), d * 2.2 - Math.abs(p.clone().sub(c).dot(n))), ['body', 'hackle', 'ruff']);
      const soft = (v: number, e = 0.42) => Math.sign(v) * Math.pow(Math.abs(v), e), M = new Matrix4().makeBasis(X.clone().multiplyScalar(w), up.clone().multiplyScalar(h), n.clone().multiplyScalar(d)).setPosition(c);
      ball(k.sink('bag'), M, s, { rows: 14, cols: k.n(28), warp: (p) => { p.set(soft(p.x), soft(p.y), soft(p.z, 0.55)); p.x *= 1 - 0.09 * p.y; p.z *= 1 - 0.16 * p.y + 0.1 * (1 - p.x * p.x); } });
      // the flap down to its middle, round at the corners and bound; a tongue with a buckle
      const fl = (u: number, v: number, lift: number) => { const e = u * 2 - 1, z = v < 0.35 ? lerp(-0.7, 0.98, v / 0.35) : 1.06 + 0.1 * (1 - e * e) + 0.06 * Math.sin((v - 0.35) * 4), y = v < 0.35 ? 1.03 + 0.05 * Math.sin((v / 0.35) * Math.PI) : 1.0 - ((v - 0.35) / 0.65) * 1.12 * (1 - 0.3 * Math.pow(Math.abs(e), 5)); return P(e * lerp(0.95, 1.02, v), y + (v < 0.35 ? lift : 0), z + (v < 0.35 ? 0 : lift)); };
      for (const e of [0.1, 0]) sheet(k.sink('flap'), 14, 12, (u, v, o) => void o.copy(fl(u, v, e)), () => s, e ? (p) => p.clone().sub(P(0, 0.2, 0)) : (p) => P(0, 0.2, 0).sub(p));
      loop(k, 'strap', [...Array.from({ length: 12 }, (_, i) => fl(0, i / 12, 0.06)), ...Array.from({ length: 12 }, (_, i) => fl(i / 12, 1, 0.06)), ...Array.from({ length: 12 }, (_, i) => fl(1, 1 - i / 12, 0.06)), ...Array.from({ length: 6 }, (_, i) => fl(1 - i / 6, 0, 0.06))], g * 0.018, s, 6);
      const tongue = [fl(0.5, 0.62, 0.16), fl(0.5, 0.8, 0.18), fl(0.5, 1, 0.2), P(0, -0.5, 1.26), P(0, -0.72, 1.2)];
      band(k, 'strap', tongue, tongue.map(() => n), w * 0.3, d * 0.12, s);
      buckle(k, 'brass', { p: tongue[2].clone().addScaledVector(n, d * 0.16), n }, w * 0.42, X, s);
      // letters looking out at the top, one with a seal
      for (const [x, y, t, z, ch] of [[-0.42, 1.2, 0.2, -0.35, 1], [0.34, 1.28, -0.16, -0.1, 0], [0.02, 1.12, 0.02, 0.2, 0]]) {
        const ax = X.clone().multiplyScalar(Math.cos(t)).addScaledVector(up, Math.sin(t)), ay = up.clone().multiplyScalar(Math.cos(t)).addScaledVector(X, -Math.sin(t)), o = P(x, y, z), box = new Matrix4().makeBasis(ax.clone().multiplyScalar(w * 0.42), ay.clone().multiplyScalar(h * 0.42), n.clone().multiplyScalar(d * 0.07)).setPosition(o);
        ball(k.sink('paper'), box, s, { rows: 8, cols: 12, warp: (p) => void p.set(soft(p.x, 0.12), soft(p.y, 0.12), p.z) });
        k.cord('strap', [[-0.98, 0.95], [0, 0.1], [0.98, 0.95]].map(([u, v]) => new Vector3(u, v, 1.1).applyMatrix4(box)), g * 0.006, s, { cols: 4 });
        if (ch) k.bead('seal', new Vector3(0, 0.12, 1.4).applyMatrix4(box), [w * 0.09, w * 0.09, w * 0.03], s, { rows: 5, cols: 9, turn: facing(n) });
      }
      // rings where the strap comes to it
      for (const e of [1, -1]) { const b = P(e * 0.86, 1.0, 0), r = ring.reduce((m, v) => (Math.abs(v.p.x - e * w * 1.05) + (v.p.z < a.at.z ? 1 : 0) < Math.abs(m.p.x - e * w * 1.05) + (m.p.z < a.at.z ? 1 : 0) ? v : m)); band(k, 'strap', [b, b.clone().lerp(r.p, 0.5).addScaledVector(n, d * 0.1), r.p], [n, n, r.n], g * 0.1, g * 0.03, S); loop(k, 'brass', circle(b.clone().addScaledVector(n, d * 0.25), n, g * 0.06, 16), g * 0.016, s, 6); }
    },
  },
  {
    id: 'pigeon-letter', label: 'A letter', slot: 'face', for: KIN, about: 'Held by a corner, addressed in green ink, only a little damp. It has not looked inside. It has held it up to the light.',
    channels: { paper: made('cloth', '#f8f2e2'), fold: made('cloth', '#d9cdb2'), ink: made('cloth', '#2f6b52'), stamp: made('cloth', '#c4473a'), wax: made('plastic', '#a92a2c') },
    build(k) {
      const { at, out, up, r, s } = inBill(k, 0.74), w = r * 0.82, h = r * 0.56, t = -0.16, hang = (d: number) => up.clone().multiplyScalar(Math.cos(d)).addScaledVector(out, -Math.sin(d)), free = (d: number) => [[0, 1], [0.5, 1], [-0.5, 1], [0, 1.8], [0.6, 1.8], [-0.6, 1.8]].every(([a, b]) => { const p = at.clone().addScaledVector(X, a * w).addScaledVector(hang(d), -b * h); return k.flesh.at(p.x, p.y, p.z) > r * 0.05; }), y = hang([-0.12, 0.1, 0.3, 0.5, 0.7, 0.9, 1.1, 1.3].find(free) ?? 1.45).multiplyScalar(Math.cos(t)).addScaledVector(X, Math.sin(t)).normalize(), x = new Vector3().crossVectors(y, out).normalize(), n = new Vector3().crossVectors(x, y).normalize(), c = at.clone().addScaledVector(y, -h * 0.82).addScaledVector(x, -w * 0.12).addScaledVector(n, r * 0.02), P = (u: number, v: number, z = 0) => c.clone().addScaledVector(x, u * w).addScaledVector(y, v * h).addScaledVector(n, z * r - 0.06 * r * (u * u) + 0.03 * r * v * v);
      for (const g of [1, -1]) sheet(k.sink('paper'), 6, 8, (u, v, o) => void o.copy(P(u * 2 - 1, v * 2 - 1, g * 0.024)), () => s, n.clone().multiplyScalar(g));
      const edge = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]].map(([u, v]) => [u, v]), rim = edge.flatMap(([u, v], i) => { const [u2, v2] = edge[(i + 1) % 8]; return [0, 0.33, 0.66].map((f) => P(lerp(u, u2, f), lerp(v, v2, f))); });
      loop(k, 'paper', rim, r * 0.028, s, 5);
      // in front the flap with its seal, behind the address and the stamp
      k.cord('fold', [P(-0.97, 0.95, 0.03), P(-0.5, 0.4, 0.034), P(0, -0.12, 0.036), P(0.5, 0.4, 0.034), P(0.97, 0.95, 0.03)], r * 0.02, s, { cols: 5 });
      for (const g of [1, -1]) k.cord('fold', [P(g * 0.97, -0.95, 0.028), P(g * 0.55, -0.4, 0.03), P(g * 0.26, 0.08, 0.03)], r * 0.015, s, { cols: 4 });
      k.bead('wax', P(0, -0.08, 0.05), [r * 0.13, r * 0.13, r * 0.045], s, { rows: 6, cols: 13, turn: facing(n), warp: (p) => { const a = Math.atan2(p.y, p.x), e = 1 + 0.1 * Math.sin(a * 5); p.x *= e; p.y *= e; } });
      k.bead('wax', P(0, -0.08, 0.09), [r * 0.06, r * 0.06, r * 0.02], s, { rows: 4, cols: 9, turn: facing(n) });
      for (const [v, a, b] of [[0.2, -0.1, 0.72], [-0.1, -0.2, 0.7], [-0.4, 0.05, 0.6]]) k.cord('ink', Array.from({ length: 9 }, (_, i) => P(-lerp(a, b, i / 8), v + 0.05 * Math.sin(i * 2.4 + v * 9), -0.03)), r * 0.014, s, { cols: 4 });
      for (const g of [-1]) sheet(k.sink('stamp'), 1, 1, (u, v, o) => void o.copy(P(0.55 + u * 0.32, 0.3 + v * 0.5, -0.034)), () => s, n.clone().multiplyScalar(g));
    },
  },
  {
    id: 'pigeon-tube', label: 'Letter tube and rings', slot: 'feet', for: KIN, about: 'A capsule with a red cap on the left leg, a number and two colours on the right. Holds a poem or eleven words of news.',
    channels: { tube: made('metal', '#c3c9cf'), cap: made('plastic', '#cf4034'), strap: made('leather', '#4a3226'), paper: made('cloth', '#f6eeda'), ring: made('metal', '#d6b154'), blue: made('plastic', '#3f79b8'), green: made('plastic', '#4c9a58'), mark: made('leather', '#33302e') },
    build(k) {
      const { p, up, r, s } = shankAt(k, 'Left', 0.44), len = v3(k.j('LeftFoot')).distanceTo(v3(k.j('LeftToe'))), q = clamp(r / 0.0148, 0.7, 1.5), R = 0.0165 * q, L = Math.min(0.034 * q, len * 0.36), at = p.clone().add(new Vector3(r + R * 1.05, 0, 0.002)), m = upright(at, up);
      bared(k, p, 0.06 * q);
      lathe(k.sink('tube'), [[0.001, -L * 1.1], [R * 0.6, -L * 1.06], [R * 0.95, -L * 0.88], [R, -L * 0.7], [R, L * 0.62], [R * 0.9, L * 0.64]], m, s, { cols: 18 });
      lathe(k.sink('cap'), [[R * 1.0, L * 0.5], [R * 1.12, L * 0.52], [R * 1.12, L * 0.86], [R * 0.95, L * 1.08], [R * 0.5, L * 1.18], [0.001, L * 1.2]], m, s, { cols: 18 });
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; k.cord('cap', [0.55, 0.7, 0.85].map((f) => new Vector3(Math.sin(a) * R * 1.12, L * f, Math.cos(a) * R * 1.12).applyMatrix4(m)), R * 0.07, s, { cols: 4 }); }
      // a corner of the paper was in a hurry
      k.lock(new Vector3(R * 0.7, L * 0.55, R * 0.8).applyMatrix4(m), new Vector3(0.5, 0.25, 0.8), { len: R * 1.1, wide: R * 0.36, thick: 0.2, belly: 0.3, droop: 0.3, skin: s, sink: 'paper', points: 4 });
      // two straps round the leg and the capsule
      for (const y of [-0.44, 0.24]) { const M = upright(p.clone().addScaledVector(up, y * L), up), a = r * 1.15 + 0.0015, x1 = r + R * 1.05, half = (n: number, f: (w: number) => Vector3) => Array.from({ length: n + 1 }, (_, i) => f((i / n) * Math.PI)); loop(k, 'strap', [...half(8, (w) => new Vector3(-Math.sin(w) * a, 0, Math.cos(w) * a * 1.1)), ...half(8, (w) => new Vector3(x1 + Math.sin(w) * R * 1.1, 0, -Math.cos(w) * R * 1.12))].map((v) => v.applyMatrix4(M)), [0.0024 * q, 0.0052 * q], s, 6); }
      // its number, and its colours
      const o = shankAt(k, 'Right', 0.5), h = Math.min(0.02 * q, len * 0.2);
      bared(k, o.p, 0.06 * q);
      for (const [f, ch, w] of [[0.95, 'blue', 0.7], [0, 'ring', 1], [-0.95, 'green', 0.7]] as const) { const e = o.r * 1.2 + 0.0015, M = upright(o.p.clone().addScaledVector(o.up, f * h * 0.95), o.up); lathe(k.sink(ch), [[e * 0.9, -h * 0.5 * w], [e * 1.14, -h * 0.48 * w], [e * 1.2, -h * 0.3 * w], [e * 1.2, h * 0.3 * w], [e * 1.14, h * 0.48 * w], [e * 0.9, h * 0.5 * w]], M, o.s, { cols: 16 }); if (ch === 'ring') for (let i = 0; i < 5; i++) { const a = -1.5 + i * 0.36, z = (d: number, y: number) => new Vector3(Math.sin(a + d) * e * 1.215, y * h * 0.24, Math.cos(a + d) * e * 1.215).applyMatrix4(M); k.cord('mark', i % 2 ? [z(-0.09, 1), z(0.09, 1), z(-0.02, -1)] : [z(0, 1), z(0.02, 0), z(0, -1)], h * 0.045, o.s, { cols: 4 }); } }
    },
  },
];
const X = new Vector3(1, 0, 0);

registerSpecies({
  id: 'pigeon',
  label: 'Pigeon',
  about: 'Finds its way home from anywhere, and then walks in front of the bus.',
  group: 'pets',
  plan: 'bird',
  scale: 0.36,
  sliders: {
    head: { label: 'Head', min: 0.8, max: 1.4 }, bulk: { label: 'Bulk', min: 0.72, max: 1.35 }, neck: { label: 'Neck', min: 0.6, max: 1.7 }, crop: { label: 'Crop', min: 0, max: 1.15, def: 0 }, beak: { label: 'Beak length', min: 0.5, max: 1.7 }, deep: { label: 'Beak depth', min: 0.6, max: 1.6 }, crest: { label: 'Crest', min: 0.4, max: 1.5 }, legs: { label: 'Legs', min: 0.7, max: 1.6 }, feet: { label: 'Feet', min: 0.7, max: 1.4 },
    wings: { label: 'Wings', min: 0.7, max: 1.35 }, tail: { label: 'Tail', min: 0.6, max: 1.5 }, stance: { label: 'Stance', min: -14, max: 42, def: 0 }, fluff: { label: 'Fluff', min: 0.6, max: 1.5 },
  },
  options: { tail: { label: 'Tail', values: ['square', 'fan', 'long'] }, crest: { label: 'Crest', values: ['none', 'peak', 'lace'] }, boots: { label: 'Feathered feet', values: ['none', 'slippers'] } },
  patterns: Object.keys(COATS),
  colors: { coat: '#8c97a8', breast: '#8a93a6', belly: '#a2acba', crown: '#5f6b80', wing: '#77818f', cover: '#b4bdc9', shoulder: '#aeb8c5', lining: '#e4e8ec', tail: '#7f8a9a', rump: '#c9d1d9', bar: '#2c2f38', light: '#f4f2ec', mark: '#b5653a', crest: '#8c97a8', sheen: '#3f9a78', gloss: '#7f6590', dark: '#2c2f38', eyes: '#d8622a', ring: '#c9ccd0', beak: '#4a4a52', beakTip: '#33333a', cere: '#ece8e0', mouth: '#b06a5c', legs: '#c8505a', scale: '#8f343f', claws: '#2f2b2e' },
  breeds: {
    rock: { label: 'Rock dove', about: 'The one from the square. Knows every step of it, and the times of the bakery.', body: { head: 0.94 }, pattern: 'rock' },
    white: { label: 'White dove', about: 'Comes out of hats, and stands for peace while it argues about the perch.', size: 0.86, body: { bulk: 0.92, head: 1.04, neck: 1.0, tail: 1.06, beak: 0.9 }, pattern: 'plain', colors: { coat: '#f6f4ee', breast: '#f8f6f1', belly: '#f8f6f1', crown: '#f8f6f1', wing: '#f0ede5', bar: '#e4e0d6', cover: '#f6f4ee', shoulder: '#f8f6f1', lining: '#ffffff', tail: '#f1eee6', rump: '#f8f6f1', crest: '#f8f6f1', sheen: '#e4e6ea', gloss: '#f0e2e4', dark: '#8b8790', eyes: '#3a2320', beak: '#e6b9a4', beakTip: '#cf9a86', cere: '#f6e8dd', legs: '#de8076', scale: '#b85c56', claws: '#c49a8c' } },
    fantail: { label: 'Fantail', clips: FANTAIL, about: 'Carries thirty feathers about like a lace plate, and falls over backwards in a wind.', size: 0.9, body: { bulk: 1.06, head: 0.92, neck: 1.22, stance: 26, tail: 1.05, legs: 0.86, beak: 0.8, crop: 0.32 }, options: { tail: 'fan', boots: 'slippers' }, pattern: 'plain', colors: { coat: '#f7f4ec', breast: '#f9f7f1', belly: '#f9f7f1', crown: '#f9f7f1', wing: '#f1ede3', bar: '#e2dccf', cover: '#f7f4ec', shoulder: '#f9f7f1', lining: '#ffffff', tail: '#f6f2e8', rump: '#f9f7f1', crest: '#f9f7f1', dark: '#8b8790', eyes: '#4a2a22', beak: '#eebca6', beakTip: '#d79d88', cere: '#f8eae0', legs: '#e07a6e', scale: '#b95a52', claws: '#d0a090' } },
    homing: { label: 'Homing pigeon', clips: HOMING, about: 'Six hundred miles, no map, home for tea. Does not wish to talk about it.', size: 1.02, body: { bulk: 0.95, head: 0.98, neck: 1.14, stance: 10, wings: 1.12, legs: 1.08, beak: 1.08, deep: 1.1, tail: 0.94 }, pattern: 'chequer', colors: { coat: '#7d8798', breast: '#77819a', crown: '#4f5a70', cover: '#98a2b2', shoulder: '#949eae', bar: '#262932', sheen: '#46a07a', gloss: '#8b6a98', eyes: '#e8842e', cere: '#f6f2ea' } },
    wood: { label: 'Wood pigeon', about: 'Heavy, pink-breasted, sits in the ivy and says the same five words all morning.', size: 1.2, body: { bulk: 1.14, head: 0.86, neck: 0.98, tail: 1.18, legs: 0.84, beak: 0.96, stance: -3 }, pattern: 'collared', colors: { coat: '#8b949f', breast: '#c69aa2', belly: '#d6c2c2', crown: '#7c8a9e', wing: '#565c66', cover: '#939ba5', shoulder: '#8b939d', tail: '#7d858f', rump: '#96a0ab', bar: '#33373f', sheen: '#5a9a86', gloss: '#a97a9e', eyes: '#f2e6a0', beak: '#e8934a', beakTip: '#e8c060', cere: '#f4ddd8', legs: '#cf5a62' } },
    turtle: { label: 'Turtle dove', about: 'Slim, shy and made of rust. When it purrs, it is summer.', size: 0.8, body: { bulk: 0.8, head: 0.96, neck: 1.06, tail: 1.24, legs: 0.84, wings: 1.0, beak: 0.94, deep: 0.82 }, options: { tail: 'long' }, pattern: 'turtle', colors: { coat: '#a08a80', breast: '#d8a8a0', belly: '#f0e6dc', crown: '#94a0ac', wing: '#5c4c46', cover: '#c0713e', shoulder: '#bb6c3c', lining: '#8d8a92', tail: '#5d544f', rump: '#8d8078', bar: '#2c2624', mark: '#c67a44', sheen: '#94a0ac', gloss: '#94a0ac', eyes: '#e8a23a', beak: '#4b3f3e', beakTip: '#352c2c', cere: '#c9a49a', legs: '#c0525a' } },
    pouter: { label: 'Pouter', clips: POUTER, about: 'Has swallowed a balloon and would like you to notice. On tiptoe.', size: 1.1, body: { bulk: 0.78, head: 0.84, neck: 1.3, crop: 1.05, stance: 30, legs: 1.42, tail: 1.1, beak: 0.84, feet: 1.06, wings: 1.06 }, options: { boots: 'slippers' }, pattern: 'pied', colors: { coat: '#a5553c', breast: '#a9583e', belly: '#f4efe4', crown: '#9c4f38', wing: '#f4efe4', cover: '#b66a4a', shoulder: '#ad5f42', tail: '#a8563c', rump: '#b2674a', bar: '#6a2f22', light: '#f6f1e6', sheen: '#a5553c', gloss: '#8c4238', eyes: '#e88a34', beak: '#d9a68e', beakTip: '#b98672', legs: '#d8606a' } },
    crowned: { label: 'Crowned pigeon', clips: CROWNED, about: 'As big as a hen, blue as evening, and it does not take the lace off for walking in mud.', size: 1.85, body: { bulk: 1.06, head: 0.92, neck: 1.18, tail: 1.2, legs: 1.24, beak: 1.12, stance: 3, crest: 1.1 }, options: { crest: 'lace', tail: 'long' }, pattern: 'laced', colors: { coat: '#5f86ae', breast: '#5b81aa', belly: '#6a90b6', crown: '#6d94ba', wing: '#4d6f96', cover: '#6d2d42', shoulder: '#74324a', lining: '#7f9cba', tail: '#527aa4', rump: '#5f86ae', bar: '#1f2636', mark: '#74324a', light: '#eef2f4', crest: '#86acd0', sheen: '#8fbce0', gloss: '#5f86ae', eyes: '#c42a2a', beak: '#3e434c', beakTip: '#2a2d34', cere: '#4a505a', legs: '#a85a64', scale: '#743843' } },
  },
  fur: { len: 0.034, gap: 0.009, much: 0.34, dark: 0.16, light: 0.12 },
  channels: { ...BIRD_CHANNELS, cere: { kind: 'skin', color: 'cere' } },
  manner: { tail: 0, tempo: 1 },
  gaits: { walk: { time: 1.15, stride: 1.45, down: 0.62, lift: 0.33, curl: 26, tip: 14 }, trot: { time: 0.9, stride: 2.3, down: 0.48, lift: 0.4, curl: 34, tip: 18, carry: -0.03 }, bound: HOPPING.bound },
  clips: CLIPS,
  wear: WEAR,
  skeleton(t) {
    const hs = headOf(t), j = loc(t).j, s = sitter(j, DOVE.ways, DOVE, hs, fantail(t.options) ? 3 : 2);
    if (t.options.crest !== 'none') { s.bone('Crest', 'Head', [0, j.head[0] + 0.12 * hs, j.head[1] + 0.02 * hs]); dangle(s, { Crest: 0.22 }); }
    return s;
  },
  flesh(k) {
    const hs = headOf(k.traits), g = k.b('crop');
    figure(k, DOVE, hs);
    // the crop: a balloon under the chin, before the breast
    if (g > 0.02) { const [, y, z] = k.j('Throat'), n = k.j('Neck1'); k.flesh.ball({ part: 'neck', bone: 'Throat', at: [0, lerp(n[1], y, 0.32), z + 0.03 + 0.055 * g], r: [0.08 + 0.085 * g, 0.085 + 0.09 * g, 0.065 + 0.09 * g], k: 0.05 }); }
  },
  paint(p, c, t) {
    if (p.part === 'shank' || p.part === 'toe') { if (!p.on) { scales(p, c.legs, c.scale, 0.024); p.on = 'skin'; return; } }
    const b = barb(p), l = loc(t).at(p);
    if (b?.kind === 'boot') { p.set(c.belly); return finish(p, b, c.sheen, 1); }
    if (p.on === 'lid') { l.ey = 0; l.ez = 0.03; p.on = ''; COATS[t.pattern](p, c, l, null, t); p.on = 'lid'; return void p.tone(0.88); }
    if (!b) { const e = 0.01; l.y += (noise(p.x, p.y, p.z, 0.03, 3) - 0.5) * e; l.z += (noise(p.x, p.y, p.z, 0.03, 9) - 0.5) * e; }
    COATS[t.pattern](p, c, l, b, t);
    // bare skin round the eye
    if (!b && l.high > 0.5) p.mix(c.cere, 0.85 * inside(0.0265 - Math.hypot(l.ey, l.ez), 0.004));
    // (the wing is matt: only the neck shines)
    if (b) finish(p, b, big(b) || b.kind === 'tail' ? null : c.sheen, t.pattern === 'plain' ? 0.6 : 0.8);
  },
  parts(k) {
    const t = k.traits, B = DOVE, hs = headOf(t), h = k.local('Head', hs), tip = birdOf(k.skel).beak, tl = k.b('tail'), [ky, kz, , , kl] = B.skull, tk = k.opt('tail'), g = k.b('deep') * hs, at = h(0, ky - 0.026, kz + kl * 0.8), len = tip[2] - at[2];
    k.eye({ at: k.j('LeftEye'), r: 0.021 * hs, dir: [1, 0.05, 0.4], iris: 0.88, pupil: 0.46, lid: 12, rim: 0.16, glint: 0.32 });
    beak(k, { at, len, wide: 0.0235 * g, high: 0.024 * g, low: 0.0165 * g, full: 0.72, hook: 0.16, bend: 0.06, tip: 0.6, nostril: 0 });
    // the wattle on its nose: two cushions
    k.sides((s) => k.bead('cere', [s * 0.0105 * g, at[1] + 0.0225 * g, at[2] + len * 0.17], [0.0135 * g, 0.0125 * g, 0.025 * hs], k.on('Head'), { rows: 8, cols: 12 }));
    const plate = tk === 'fan', long = tk === 'long';
    coat(k, B, hs, { wing: B.wing, wide: 0.034, soft: k.b('fluff'), tip: 0.35, primaries: 10, secondaries: 9, tail: plate ? { n: 27, len: (m) => 0.5 * (1 - 0.06 * m) * tl, wide: 0.042, open: 88, tent: 0, tip: 0.05, droop: -0.06, fine: 1, coverts: 2, root: 0.03 } : { n: 12, len: (m) => (long ? 0.36 * (1.03 - 0.3 * m) : 0.285 * (1.02 - 0.08 * m)) * tl, wide: 0.036, open: long ? 6 : 8, tent: 12, fine: 1, coverts: 2, tip: 0.15 } });
    if (k.opt('boots') === 'slippers') slippers(k);
    const cs = k.b('crest') * hs;
    if (k.opt('crest') === 'peak') for (let i = 0; i < 9; i++) { const x = ((i % 3) - 1) * 0.02, y = 0.03 + 0.03 * Math.floor(i / 3), q = k.flesh.onto(h(x, y, -0.12)), d = new Vector3(x * 3, 1, -0.35).normalize(); feather(k, 'crest', { line: [q.p, q.p.clone().addScaledVector(d, 0.03 * cs), q.p.clone().addScaledVector(d, 0.065 * cs).add(new Vector3(0, 0, 0.012 * cs))], out: new Vector3(x * 4, 0.2, -1), wide: 0.014 * hs, tip: 0.4, cup: 0.3, fine: 1, skin: k.on('Crest'), i: i / 9 }); }
    // lace: bare stalks with a fan at the end of each
    if (k.opt('crest') === 'lace') for (const [n, a, l0] of [[8, 0, 0.22], [7, 0.014, 0.17]] as const) crest(k, { from: h(0, 0.128, 0.09 - a), to: h(0, 0.118, -0.05 - a), n, len: (f) => (l0 + 0.05 * Math.sin(Math.PI * f)) * cs, wide: 0.042 * hs, lean: [58, 162], spread: a ? 13 : 7, tip: 0.1, droop: -0.1, stalk: 0.42 });
    claws(k, 0.026 * k.b('feet'), 0.0066, 0.6);
    places(k);
  },
  fine: (_x, y, _z, k) => (y > k.j('Head')[1] - 0.08 ? 2.4 : y < 0.2 ? 1.4 : 1),
});
/** Feathers down the leg and out over the toes. */
function slippers(k: Kit): void {
  tufts(k, 'boot', (q) => (q.part === 'shank' ? 1 : 0), { gap: 0.026, len: 0.06, wide: 0.018, tip: 0.2, rise: 0.2, fine: 0, way: (_p, n) => [n.x * 0.5, -1, 0.1 + n.z * 0.4] });
  k.sides((s, side) => { for (const [toe, n] of [['Mid', 3], ['Out', 3], ['In', 3]] as const) { const a = new Vector3(...k.j(`${side}Toe${toe}`)), b = new Vector3(...k.j(`${side}Tip${toe}`)); for (let i = 0; i < n; i++) for (const w of [-1, 1]) { const p = a.clone().lerp(b, i / n * 1.3 - 0.1).add(new Vector3(0, 0.008, 0)), d = b.clone().sub(a).normalize().addScaledVector(new Vector3(s * w, 0, 0), 0.75).normalize(), L = 0.085 - 0.01 * i; feather(k, 'boot', { line: [p, p.clone().addScaledVector(d, L * 0.5).add(new Vector3(0, 0.004, 0)), p.clone().addScaledVector(d, L).add(new Vector3(0, -0.008, 0))], out: new Vector3(0, 1, 0), wide: 0.021, tip: 0.2, cup: -0.3, fine: 0, skin: k.on(`${side}Toe${toe}`), i: i / n }); } } });
}
