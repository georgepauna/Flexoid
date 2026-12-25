import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { lathe } from '../../core/prims';
import { Barb, barb, beak, beakTo, bird, birdOf, BirdJoints, BirdWays, BIRD_CHANNELS, claws, cloth, dangle, feather, headAt, hem, legs, neckTo, places, plumage, press, scales, shapedBird, tailFan, trunk, tufts, wing } from '../birds';
import { alive, beat, BIRD, carried, dangling, darts, fan, over as weight, toes, Wings, wings } from '../clips/bird';
import { curve, Kit, v3 } from '../kit';
import { edge, noise, RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, ring, wave } from '../pose';
import type { V3 } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';
import { buckle } from '../wear';
import { airborne, between, clip, facing, foremost, inTrunk, level, loop, OPEN, ribbonOn, shankOf, shell, TUCK, tuckLegs, underwing, upon, upright } from './eagle';
import { plumb } from './owl';

// ---- the build -------------------------------------------------------------------------------------------------------------------------------------
const JOINTS: BirdJoints = {
  body: [0.485, -0.02], hips: [0.42, -0.115], chest: [0.55, 0.075], neck: [[0.63, 0.122], [0.68, 0.146]], head: [0.735, 0.162], jaw: [0.734, 0.212], beak: [0.722, 0.41], eye: [0.0505, 0.779, 0.224],
  tail: [[0.4, -0.19], [0.27, -0.41]],
  leg: { x: 0.07, foot: 0.08, hip: [0.395, -0.03], knee: [0.32, 0.05], hock: [0.18, -0.035], ball: [0.022, 0.02] },
  toes: { In: [0.082, -26], Mid: [0.112, 2], Out: [0.086, 30], Back: [0.078, 180] },
  wing: { x: [0.092, 0.142, 0.134, 0.104], shoulder: [0.605, 0.075], elbow: [0.445, -0.115], wrist: [0.555, 0.1], tip: [0.415, -0.08], lie: [-59, -56, -55, -57, -59] },
};
const WAYS: BirdWays = { bob: 0.55, waddle: 1.7, legs: 'behind', neck: 0.6, beat: { rate: 3.4, up: 50, down: 42, fold: 0.58 }, open: { arm: -14, fore: 26, hand: -10, quills: [-98, -94, -80, -40, -2] }, fan: 20 };
const headOf = (t: Traits): number => t.body.head * (1 + 0.16 * t.toon);
const jointsOf = (t: Traits): BirdJoints => {
  const b = t.body, j = shapedBird(JOINTS, { legs: b.legs, neck: b.neck, tail: 0.6 + 0.4 * b.tail, wing: b.wings, head: headOf(t), wide: 0.4 + 0.6 * b.bulk, stance: b.stance, toes: b.feet });
  // (the beak's end goes by how long that is)
  const root = j.head[1] + 0.082 * headOf(t);
  return { ...j, beak: [j.beak[0] - 0.05 * (b.bend - 0.3) * b.beak, root + (j.beak[1] - root) * b.beak] };
};
const FACE = new WeakMap<Traits, BirdJoints>();
const faceOf = (t: Traits): BirdJoints => { let j = FACE.get(t); if (!j) FACE.set(t, (j = jointsOf(t))); return j; };
/** A place in the trunk's own frame: up from its axis, along it. */
const lying = (t: Traits, y: number, z: number): [number, number] => { const { body: [by, bz], hips: h, chest: c } = faceOf(t), a = Math.atan2(c[0] - h[0], c[1] - h[1]), C = Math.cos(a), S = Math.sin(a); return [(y - by) * C - (z - bz) * S, (z - bz) * C + (y - by) * S]; };

// ---- the coat --------------------------------------------------------------------------------------------------------------------------------------
type Cs = Record<string, RGB>;
/** How far to the front of the neck a place is: 1 the middle of the throat, -1 the nape. */
const fore = (t: Traits, p: Spot): number => { const j = faceOf(t), l = [j.chest, ...j.neck, j.head]; let i = 0; while (i < l.length - 2 && p.y > l[i + 1][0]) i++; const z = p.z - lerp(l[i][1], l[i + 1][1], clamp((p.y - l[i][0]) / (l[i + 1][0] - l[i][0] || 1), 0, 1)); return z / (Math.hypot(z, p.x) || 1); };
/** The head: the crown, the nape behind the eye, the throat, and what is drawn in it. */
function head(p: Spot, c: Cs, t: Traits, b: Barb | null = null): void {
  const j = faceOf(t), hs = headOf(t), y = (p.y - j.head[0]) / hs, z = (p.z - j.head[1]) / hs, ey = (j.eye[0 + 1] - j.head[0]) / hs, ez = (j.eye[2] - j.head[1]) / hs, back = ez - z, pat = t.pattern;
  p.set(c.head);
  // the cap ends behind the eye and a little under it
  p.mix(c.nape, edge(back + 0.35 * (y - ey), pat === 'naped' ? 0.024 : 0.085, 0.012));
  p.mix(c.throat, edge(-(y - ey) - 0.03 - 0.25 * back, 0, 0.008) * (1 - edge(back, 0.07, 0.02)));
  if (pat === 'jay') {
    p.mix(c.dark, edge(0.0175 - Math.hypot((back + 0.022) * 0.55, (y - ey + 0.05 + 0.25 * back) * 0.85), 0, 0.004));
    if (y > ey + 0.012) p.mix(c.light, 0.75 * edge(back, -0.045, 0.02) * (1 - edge(back, 0.04, 0.03))).mix(c.dark, b ? 0.9 * (Math.abs(b.u) < 0.5 && b.v > 0.3 ? 1 : 0) : 0);
  }
  if (pat === 'speckled') p.mix(c.light, b ? 0.95 * edge(b.v, 0.6, 0.05) * (1 - edge(Math.abs(b.u), 0.55, 0.2)) * (y > ey + 0.018 ? 0 : 1) : 0);
}
function plume(p: Spot, b: Barb, c: Cs, t: Traits): void {
  const pat = t.pattern, quill = b.kind === 'primary' || b.kind === 'secondary' || b.kind === 'tertial', tail = b.kind === 'tail', rump = b.kind === 'uppertail' || b.kind === 'undertail', small = !quill && !tail;
  const rim = small ? Math.max(edge(Math.abs(b.u), 0.65, 0.06), edge(b.v, 0.83, 0.04)) : Math.max(edge(Math.abs(b.u), 0.76, 0.12), edge(b.v, 0.93, 0.05));
  const [up, along] = lying(t, p.y, p.z), front = b.kind === 'body' && up < -0.01 && (p.nz > 0.1 || up < -0.045);
  p.set(b.kind === 'fluff' ? c.legging : front ? c.breast : c.coat);
  if (b.kind === 'hackle') p.set(c.nape).mix(c.throat, edge(fore(t, p), 0.34, 0.12));
  if (b.kind === 'beard') p.set(c.throat);
  if (b.kind === 'head' || b.kind === 'crest') head(p, c, t, b);
  if (b.kind === 'bristle') p.set(c.bristle);
  if (tail) p.set(c.tail);
  if (rump) p.set(c.rump);
  if (quill) p.set(c.wing).mix(c.coat, b.kind === 'tertial' && pat === 'jay' ? 0.4 : 0);
  if (b.kind === 'covert' || b.kind === 'lesser') p.mix(c.wing, b.kind === 'covert' ? 0.85 : 0.55);
  if (b.kind === 'under') p.set(c.lining);
  if (pat === 'pied') {
    // white below, over the shoulders, and in the hand of the wing where it opens
    if (front) p.mix(c.light, along < 0.142 ? 1 : 0);
    if (b.kind === 'lesser' || (b.kind === 'covert' && b.i < 0.34) || (b.kind === 'tertial' && b.v < 0.5)) p.set(c.light);
    if (b.kind === 'primary') p.mix(c.light, edge(b.v, 0.3, 0.03) * (1 - edge(b.v, 0.86, 0.03)) * (Math.abs(b.u) < 0.72 ? 1 : 0));
    if (b.kind === 'under') p.set(c.wing);
  }
  if (pat === 'jay') {
    // a blue ladder at the wrist, a white window behind it
    if (b.kind === 'covert' && b.i > 0.46) { const f = b.v * 4.6 + 0.2 * Math.abs(b.u), d = Math.abs(f - Math.floor(f) - 0.5) * 2; p.set(c.patch).mix(c.light, 0.35 * edge(d, 0.6, 0.1)).mix(c.dark, 0.95 * (1 - edge(d, 0.36, 0.08))); }
    if (b.kind === 'secondary') p.mix(c.light, edge(b.v, 0.36, 0.03) * (1 - edge(b.v, 0.68, 0.03)));
    if (b.kind === 'primary') p.mix(c.light, 0.7 * edge(b.u, 0.4, 0.1));
    if (rump) p.set(c.light);
  }
  if (pat === 'speckled' && small && !rump && b.kind !== 'under' && b.kind !== 'head' && b.kind !== 'bristle' && b.kind !== 'covert') p.mix(c.light, 0.95 * edge(b.v, 0.6, 0.05) * (1 - edge(Math.abs(b.u), 0.5, 0.2)));
  if (pat === 'speckled' && (tail || rump)) p.mix(c.light, tail ? edge(b.v, 0.86, 0.02) : 1);
  // black is never only black: on one vane of a feather lies the sky, and its rim is lighter; a pale one has a dark rim
  const sum = p.c[0] + p.c[1] + p.c[2], dark = sum < 0.75, pale = sum > 1.7;
  if (dark) {
    const n = noise(p.x, p.y, p.z, 0.05, 5);
    p.mix(tail || quill ? c.gloss : c.sheen, (quill || tail ? 0.55 : 0.3) * edge(b.u, 0.15, 0.4) * (0.3 + 0.8 * n)).mix(c.sheen, 0.42 * rim);
  } else p.tone(1 - (pale ? 0.16 : 0.24) * rim);
  if (Math.abs(b.u) < 0.05 && !small) p.tone(pale ? 0.8 : dark ? 0.72 : 1.25);
}

/** What stands on its head: the bristles over the nostrils, and a jay's crest. */
function topknot(k: Kit, h: (x: number, y: number, z: number) => V3, hs: number): void {
  const n = k.opt('crest') === 'none' ? 0 : 16, H = k.skel.has('Crest') ? k.on('Crest') : k.on('Head');
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1), x = (((i * 7) % 16) / 15 - 0.5) * 0.07, o = k.flesh.onto(h(x, 0.11, lerp(0.07, -0.03, f))), d = new Vector3(x * 4, lerp(0.75, 0.3, f), -1).normalize(), l = lerp(0.062, 0.082, Math.sin(f * Math.PI)) * hs * k.b('crest'), p = o.p.clone().addScaledVector(o.n, -0.005 * hs);
    feather(k, 'crest', { line: [p, p.clone().addScaledVector(d, l * 0.5), p.clone().addScaledVector(d, l).add(new Vector3(0, -0.012 * hs, 0))], out: o.n, wide: 0.0135 * hs, tip: 0.5, cup: 0.3, fine: 4, skin: H, i: f });
  }
}

// ---- its own ways ----------------------------------------------------------------------------------------------------------------------------------
/** The beard and the throat under it swollen with a word. */
const swell = (p: APose, k: number): void => { if (k > 0.001) p.scales.set('Throat', [1 + 0.2 * k, 1 + 0.16 * k, 1 + 0.5 * k]), p.turn('Throat', -16 * k); };
/** One eye turned on a thing ahead of it: the head to one side (`left` over 0: the right eye), tipped towards it. */
const oneEye = (p: APose, a: ClipContext, left: number, tilt: number, up: number, at: { up?: number; ahead?: number; left?: number } = {}): void => neckTo(p, a.L, headAt(p, at).add(new Vector3(p.x * a.L * 0.4, p.y * a.L * 0.8, p.z * a.L * 0.8)), { left, tilt, up: level(a) + up });

/** Craaa, craaa, craaa: each one is thrown out from the tail up, with the wings half lifted and the tail spread. */
function caw(p: APose, t: number, a: ClipContext, notes: [number, number][], k: number): void {
  let n = 0, w = 0;
  for (const [b, l] of notes) { n += hold(t, b - 0.09, b, b + l, b + l + 0.16); w += hold(t, b - 0.3, b - 0.14, b - 0.1, b); }
  const rough = n * wave(t * 13);
  weight(p, a, 0.15 * wave(t * 0.5) * k);
  p.up += -13 * n + 5 * w + 0.5 * rough;
  p.y -= 0.07 * k + 0.05 * n - 0.03 * w;
  neckTo(p, a.L, headAt(p, { up: -0.02 * k - 0.2 * n + 0.08 * w, ahead: 0.1 * k + 0.3 * n - 0.12 * w }).add(new Vector3(0, p.y * a.L * 0.6, 0)), { up: level(a) + 3 * k + 13 * n - 7 * w, tilt: 4 * wave(t * 0.7) * k });
  p.jaw(29 * n + 1.5 * rough);
  swell(p, 0.25 * k + 0.75 * n);
  wings(p, a, { raise: 7 * k + 15 * n + 2 * rough, spread: 0.05 * k + 0.12 * n, sweep: 4 * n });
  p.tail({ up: 4 * k - 9 * n });
  fan(p, 5 * k + 26 * n);
  p.turn('Crest', 30 * k + 14 * n);
  p.blink(Math.max(0.5 * n, blinks(t, 0.12)));
}
/** A magpie's, a jay's: a rattle, and the tail goes with it. */
function chatter(p: APose, t: number, a: ClipContext): void {
  const k = hold(t, 0.05, 0.3, 2.3, 2.75), n = hold(t, 0.36, 0.42, 1.05, 1.15) + hold(t, 1.42, 1.48, 2.2, 2.3), r = n * wave(t * 9.5);
  p.up += -7 * k + 1.4 * r;
  p.y += 0.03 * k;
  neckTo(p, a.L, headAt(p, { up: 0.12 * k + 0.02 * r, ahead: 0.06 * k + 0.05 * r }), { up: level(a) + 8 * k + 3 * r, left: 16 * wave(t * 0.55) * k });
  p.jaw(13 * n + 9 * r);
  swell(p, 0.5 * n);
  wings(p, a, { raise: 6 * k + 3 * r });
  p.tail({ up: 16 * k + 9 * r, left: 5 * wave(t * 1.1) * k });
  fan(p, 9 * k);
  p.turn('Crest', 40 * k);
  p.blink(blinks(t, 1.25, 2.6));
}
/** The beard hangs from the breast as much as from the neck: where that is laid back over the shoulder, it stays below. */
const hanging = (clips: Record<string, AnimalClip | null>): Record<string, AnimalClip | null> => Object.fromEntries(Object.entries(clips).map(([n, c]) => [n, c && n !== 'Stand' ? { ...c, fn: (p, t, u, a) => {
  c.fn(p, t, u, a);
  const q = p.turns.get('Neck1');
  if (!q) return;
  const k = smoothstep(25, 75, 2 * Math.acos(Math.min(1, Math.abs(q.w))) * 57.3);
  if (k > 0) p.turns.set('Throat', new Quaternion().slerp(q.clone().invert(), k).multiply(p.turns.get('Throat') ?? new Quaternion()));
} } satisfies AnimalClip : c]));
const WALK = (a: ClipContext): ClipContext => ({ ...a, gaits: { ...a.gaits, walk: a.gaits.strut } });

const CLIPS: Record<string, AnimalClip | null> = {
  ...alive({
    Idle: clip('Stand', 'stand', 8, true, (p, t, u, a) => {
      carried(p, a);
      // nothing about it is slow: it looks, and looks again with the other eye; the wings are shuffled into place, the tail twitches
      const left = darts(t, [[0, 0], [0.7, 38], [1.5, 54], [2.3, -14], [3.1, -58], [4.4, -44], [5.3, 22], [6.6, 0]], 0.13), tilt = darts(t, [[0, 0], [1.5, 14], [2.3, 0], [3.1, -20], [4.4, -6], [5.3, 9], [6.6, 0]], 0.13), up = darts(t, [[0, 0], [1.5, -8], [2.3, 4], [3.1, -14], [4.4, 2], [6.6, 0]], 0.13), flick = hold(t, 2.52, 2.6, 2.64, 2.76) + 0.8 * hold(t, 2.8, 2.88, 2.92, 3.06), shuffle = hold(t, 5.7, 5.8, 6.1, 6.3);
      weight(p, a, keys(t, [[0, 0.2], [2.1, 0.25], [2.9, -0.5], [6.0, -0.45], [7.2, 0.2], [8, 0.2]]));
      p.breathe(u * 4, 0.8);
      neckTo(p, a.L, headAt(p, { up: 0.012 * wave(u * 4) - 0.05 * Math.min(1, Math.abs(tilt) / 20), left: left * 0.0014 }), { left, tilt, up: level(a) + up });
      wings(p, a, { raise: 9 * flick + 5 * shuffle + 3 * shuffle * wave(t * 7), spread: 0.05 * flick });
      p.tail({ up: 1.5 * wave(u * 4) - 9 * flick, left: 8 * ring(t - 6.2, 5, 0.5) });
      fan(p, 9 * flick);
      p.blink(blinks(t, 0.74, 2.34, 3.14, 5.34, 7.3));
    }),
    Call: clip('Caw', 'voice', 3.2, false, (p, t, _u, a) => {
      carried(p, a);
      if (a.options.tail === 'steps' || a.options.crest === 'crest') chatter(p, t, a);
      else if (a.body.beard > 0.9) caw(p, t, a, [[0.62, 0.34], [1.72, 0.5]], hold(t, 0.1, 0.45, 2.5, 3.05));
      else caw(p, t, a, [[0.5, 0.26], [1.16, 0.26], [1.82, 0.34]], hold(t, 0.1, 0.4, 2.35, 2.95));
    }, { into: 'Idle', marks: { call: 0.5, long: 1.8 } }),
    Hop: upon('Hop', (p, _t, u, a) => {
      // one foot is always first, and the wings help a little
      const g = a.gaits.bound, air = hold(u, g.down * 0.6, g.down + 0.12, 0.76, 0.95);
      p.leg('L', { ahead: p.legs.L.ahead + 0.07 }).leg('R', { ahead: p.legs.R.ahead - 0.06 });
      wings(p, a, { raise: 13 * air, spread: 0.08 * air });
      p.tail({ up: -5 * air });
    }),
    Strut: { ...clip('Strut', 'tricks', 1, true, (p, t, u, a) => {
      BIRD.Walk.fn(p, t, u, WALK(a));
      // the breast first, the shoulders after it, and the head says yes to itself at every step
      const s = wave(u - 0.05), n = wave(u * 2 + 0.1);
      p.up += 7 + 1.5 * n;
      p.roll += 5 * s;
      p.left += 7 * wave(u + 0.2);
      p.scales.set('Chest', [1.05, 1.02, 1.06]);
      p.neck({ up: 8 }).head({ up: -5 + 6 * n, left: -7 * wave(u + 0.2), tilt: -4 * s });
      wings(p, a, { raise: 7 + 3 * n, sweep: 3 });
      p.tail({ up: 5 - 3 * n, left: -9 * wave(u + 0.1) });
      fan(p, 5);
      p.turn('Crest', 24);
      p.blink(0.22);
    }), length: 'strut' },
    Tilt: clip('Look with one eye', 'tricks', 4.4, false, (p, t, _u, a) => {
      carried(p, a);
      // first with this eye, then with that; it does not trust the first
      const l = darts(t, [[0, 0], [0.25, 66], [1.05, 72], [1.6, -64], [2.5, -72], [3.1, -58], [3.7, 0]], 0.15), tilt = darts(t, [[0, 0], [0.25, 22], [1.05, 40], [1.6, -20], [2.5, -44], [3.1, -30], [3.7, 0]], 0.15), k = hold(t, 0.2, 0.5, 3.6, 4.0), low = darts(t, [[0, 0], [1.05, 1], [1.6, 0.3], [2.5, 1.2], [3.1, 0.8], [3.7, 0]], 0.15);
      weight(p, a, l / 130);
      p.up -= 5 * k + 3 * low;
      oneEye(p, a, l, tilt, -9 * low, { up: -0.09 * low, ahead: 0.16 * k + 0.05 * low, left: -l * 0.002 });
      p.tail({ up: 5 * k, left: -l * 0.06 });
      p.breathe(t * 0.6, 0.6);
      p.turn('Crest', 18 * k);
      p.blink(blinks(t, 0.3, 1.64, 2.9, 3.74));
    }, { into: 'Idle' }),
    UseTool: clip('Fish with a twig', 'tricks', 7, false, (p, t, _u, a) => {
      carried(p, a);
      // one look into the hole; the twig goes in and is worked, the head on its side; out with it, what hangs on it is eaten; and proud
      const peek = hold(t, 0.15, 0.4, 0.95, 1.15), k = hold(t, 1.0, 1.4, 3.7, 4.0), work = hold(t, 1.5, 1.7, 3.3, 3.5), w = wave(t * 2.3), pull = hold(t, 3.45, 3.75, 4.2, 4.5), eat = hold(t, 4.3, 4.6, 5.3, 5.6), jab = hold(t, 4.62, 4.7, 4.74, 4.84) + hold(t, 4.96, 5.04, 5.08, 5.18), gulp = hold(t, 5.6, 5.85, 6.2, 6.6);
      weight(p, a, 0.3 * k - 0.4 * eat);
      p.leg('*', { out: 0.03 * k });
      if (peek > 0) { p.up -= 16 * peek; oneEye(p, a, 62 * peek, 26 * peek, -14 * peek, { up: -0.34 * peek, ahead: 0.24 * peek }); }
      beakTo(p, a.L, k, 0.42 + 0.07 * w * work + 0.12 * hold(t, 2.4, 2.55, 2.6, 2.8), 34 + 5 * w * work, { ahead: 0.75, left: 0.03 * wave(t * 1.1) * work, look: 9 * wave(t * 0.75) * work });
      if (k > 0) p.head({ tilt: 24 * k + 12 * wave(t * 1.15) * work });
      beakTo(p, a.L, eat, 0.2 - 0.17 * clamp(jab, 0, 1), 58, { ahead: 0.55 });
      const h = Math.max(pull * (1 - k), gulp);
      if (h > 0) neckTo(p, a.L, headAt(p, { up: 0.1, ahead: 0.02 }), { up: level(a) + 14 + 9 * hold(t, 5.86, 5.96, 6.0, 6.1) + 7 * hold(t, 6.14, 6.22, 6.26, 6.36), left: 20 * pull * (1 - k) }, h);
      p.jaw(4 * k + 13 * hold(t, 4.5, 4.62, 4.66, 4.74) + 12 * hold(t, 4.88, 4.98, 5.0, 5.08) + 9 * gulp * hold(t, 5.8, 5.9, 6.0, 6.1));
      p.tail({ up: 9 * k + 9 * eat + 2 * w * work });
      wings(p, a, { raise: 3 * work * w + 10 * hold(t, 6.3, 6.4, 6.45, 6.6) });
      p.blink(Math.max(blinks(t, 1.1, 2.6, 4.66, 6.2), 0.0));
    }, { into: 'Idle', marks: { in: 1.5, out: 3.6, eat: 4.68 } }),
    PickShiny: clip('Take something shiny', 'tricks', 6.6, false, (p, t, _u, a) => {
      carried(p, a);
      // it has seen it. Is anybody looking? It has not seen it. It has it.
      const see = hold(t, 0.1, 0.25, 0.85, 1.0), left = darts(t, [[0, 0], [0.95, 78], [1.4, -82], [1.9, 0]], 0.13), k = hold(t, 2.0, 2.24, 2.44, 2.75), up = hold(t, 2.5, 2.85, 5.6, 6.1), turn = darts(t, [[0, 0], [2.9, 34], [3.5, -30], [4.1, 20], [4.6, -86], [5.05, 86], [5.6, 0]], 0.16), tilt = darts(t, [[0, 0], [2.9, 26], [3.5, -28], [4.1, 16], [4.6, 0]], 0.16), creep = hold(t, 1.85, 2.1, 2.5, 2.9);
      weight(p, a, 0.3 * see + left / 300);
      p.y -= 0.1 * creep;
      if (see > 0) p.up -= 9 * see;
      if (k <= 0) oneEye(p, a, 58 * see + left + turn, 30 * see + tilt * up, -20 * see + 9 * up, { up: -0.16 * see + 0.09 * up, ahead: 0.2 * see });
      beakTo(p, a.L, k, 0.02, 60, { ahead: 0.9 });
      p.jaw(18 * hold(t, 2.06, 2.2, 2.24, 2.32) + 4 * hold(t, 2.3, 2.4, 5.9, 6.2));
      wings(p, a, { raise: 7 * creep + 12 * hold(t, 2.86, 2.95, 3.0, 3.15) + 5 * hold(t, 4.5, 4.7, 5.4, 5.8), spread: 0.05 * creep });
      p.tail({ up: 10 * k + 5 * see, left: 6 * ring(t - 2.95, 5, 0.5) * (t > 2.95 ? 1 : 0) });
      p.turn('Crest', 24 * see + 20 * hold(t, 4.5, 4.6, 5.5, 5.7));
      p.breathe(t * 0.7, 0.6);
      p.blink(blinks(t, 0.98, 1.44, 2.3, 3.54, 5.1));
    }, { into: 'Idle', marks: { take: 2.3 } }),

    // (the wing on top lies on it, it does not hover)
    Die: upon('Die', (p, t, _u, a) => void wings(p, a, { raise: -13 * ramp(t, 0.8, 1.3), spread: -0.18 * ramp(t, 0.8, 1.3) }, 'L')),
    Dead: upon('Dead', (p, _t, _u, a) => void wings(p, a, { raise: -13, spread: -0.18 }, 'L')),

    // ---- in the air
    TakeOff: upon('TakeOff', (p, t) => { const l = 0.1 * hold(t, 0.42, 0.66, 0.76, 1.15); p.y += l; p.leg('*', { up: p.legs.L.up + l + 0.05 * hold(t, 0.44, 0.6, 0.66, 0.9) }); tuckLegs(p, ramp(t, 0.55, 1.1)); }),
    Fly: upon('Fly', (p) => tuckLegs(p, 1)),
    Glide: upon('Glide', (p) => tuckLegs(p, 1)),
    Soar: upon('Soar', (p) => tuckLegs(p, 1)),
    Land: upon('Land', (p, t) => void (p.y += 0.24 * hold(t, 0, 0.12, 0.2, 0.58))),
    Mob: clip('Mob a hawk', 'air', 2.4, true, (p, t, u, a) => {
      // down at it with the feet out and a scream, up again over it, and once more from the other side
      const low = Math.pow(0.5 + 0.5 * Math.cos(TAU * (u - 0.42)), 2), rise = 0.5 - 0.5 * Math.cos(TAU * (u - 0.5)), s = wave(u), note = hold(t, 0.72, 0.8, 1.02, 1.14) + hold(t, 1.26, 1.33, 1.5, 1.62), up = -20 * Math.sin(TAU * (u - 0.17)) + 20 * low;
      p.y += 0.19 + 0.5 * rise - 0.24 * low + 0.07 * Math.sin(TAU * (u * 7 - 0.3));
      airborne(p, a, up, { bank: 20 * s, fan: 16 + 26 * low, legs: 1 - low, look: lerp(-6, -30, low), left: -14 * s });
      dangling(p, '*', 1, [58, -28, 10, 70].map((v, i) => lerp(TUCK[i] + up, v, low)) as typeof TUCK, 5 * low);
      toes(p, { grip: lerp(26, -14, low), shut: 0.5 * (1 - low) });
      const f: Wings = { spread: 1, ...beat(u * 7, { up: 52, down: 40, fold: 0.55 }) };
      wings(p, a, between({ ...OPEN, raise: 116, sweep: 12, bend: 12 }, f, 1 - 0.45 * low));
      p.jaw(27 * note + 1.5 * note * wave(t * 13));
      swell(p, note);
      p.tail({ left: -12 * s });
      p.turn('Crest', 30);
    }, { speed: 5 }),
    Tumble: clip('Tumble for the fun of it', 'air', 1.9, false, (p, t, u, a) => {
      // half shut, over on its back, a croak upside down, and round
      const r = keys(t, [[0, 0], [0.22, -14], [0.72, 176], [0.98, 188], [1.5, 366], [1.75, 360]]), k = hold(t, 0.1, 0.4, 1.15, 1.6), on = hold(t, 0.62, 0.74, 0.95, 1.08);
      airborne(p, a, 6 * hold(t, 0, 0.2, 0.3, 0.6) - 8 * k, { fan: 18 - 10 * k });
      p.roll += r;
      p.y += 0.3 * hold(t, 0.05, 0.35, 0.45, 0.95) - 0.12 * hold(t, 0.8, 1.2, 1.3, 1.85);
      wings(p, a, between({ ...OPEN, raise: 93 + 3 * wave(u) }, { spread: 0.52, raise: 62, sweep: 10, fold: 0.3, bend: 4 }, k));
      p.jaw(20 * on);
      swell(p, on);
      p.blink(blinks(t, 0.5));
    }, { into: 'Glide', speed: 5, marks: { over: 0.78 } }),
  } as Record<string, AnimalClip>),
};

// ---- what it wears --------------------------------------------------------------------------------------------------------------------------------
const X = new Vector3(1, 0, 0), UP = new Vector3(0, 1, 0), FW = new Vector3(0, 0, 1);
/** Between the two halves of the beak, `f` of the way to its end, and how high and wide the upper one is there. */
const inBeak = (k: Kit, f: number): { p: Vector3; w: number; hs: number } => { const hs = headOf(k.traits), a = v3(k.local('Head', hs)(0, 0.01, 0.092)), len = birdOf(k.skel).beak[2] - a.z; return { p: new Vector3(0, a.y - 0.075 * k.b('bend') * len * f * f - 0.001, a.z + len * f), w: 0.0225 * hs * Math.pow(1 - f * f, 0.62), hs }; };

/** A ring of points about a place, square to `n`, its first one on the side `y`. */
const circleOn = (at: Vector3, n: Vector3, y: Vector3, r: number, steps = 22): Vector3[] => { const x = new Vector3().crossVectors(y, n).normalize(), v = new Vector3().crossVectors(n, x); return Array.from({ length: steps }, (_, i) => at.clone().addScaledVector(v, Math.cos((i / steps) * TAU) * r).addScaledVector(x, Math.sin((i / steps) * TAU) * r)); };

const WEAR: WearDef[] = [
  {
    id: 'crow-waistcoat', label: 'Waistcoat', slot: 'body', about: 'Checked wool, five horn buttons, a pocket, and in the pocket somebody\'s watch.',
    channels: { wool: { kind: 'check', color: '#8c4a3c' }, lapel: { kind: 'cloth', color: '#5a2c2a' }, trim: { kind: 'braid', color: '#d8b468' }, button: { kind: 'plastic', color: '#e6d4a8' }, chain: { kind: 'metal', color: '#e0b04a' } },
    build(k) {
      const L = inTrunk(k), T = trunk(k), g = k.need('girth').r, w = g / 0.125, S = k.trunkAt, [ny, nz] = k.j('Neck1').slice(1), vy = ny - 0.06;
      // to the hips behind, longer in two points before; the neck a deep V in front
      const where = (p: Vector3, part: string): number => { if (part !== 'trunk' && part !== 'neck') return -0.02; const [up, along] = L(p), x = Math.abs(p.x), front = smoothstep(0.03, -0.04, up - 0.35 * Math.max(0, along - 0.1)); return Math.min(along + lerp(0.035, 0.058, front) + 0.03 * front * Math.max(0, 1 - Math.abs(x - 0.035 * w) / (0.035 * w)), 0.2 - along + 0.06 * front, p.z > nz - 0.07 ? (vy + 1.25 * x - p.y) * 0.8 : 1); };
      press(k, (p, part) => where(p, part) + 0.016, ['body', 'hackle', 'fluff', 'beard']);
      for (const l of cloth(k, 'wool', 0.0085, where)) hem(k, 'trim', l, 0.0042);
      // a place on the breast: `a` degrees down from the way it points, or as one looks at it from in front
      const o = v3(T(0, 0, 0.06)), ax = v3(T(0, 0, 1)).sub(v3(T(0, 0, 0))), dn = v3(T(0, -1, 0)).sub(v3(T(0, 0, 0))), hit = (from: Vector3, d: Vector3, off: number) => { const p = k.flesh.hit(from, d, 0.4, true) ?? from.clone().addScaledVector(d, 0.1), n = k.flesh.normal(p.x, p.y, p.z, new Vector3()).clone(); return { p: p.clone().addScaledVector(n, off), n }; };
      const at = (x: number, a: number, off = 0.009) => hit(o.clone().add(new Vector3(x * w, 0, 0)), ax.clone().multiplyScalar(Math.cos(a / 57.3)).addScaledVector(dn, Math.sin(a / 57.3)), off), fr = (x: number, y: number, off = 0.009) => hit(new Vector3(x * w, y, nz - 0.08), FW, off);
      const top = v3([0, vy, fr(0, vy).p.z]).sub(o), a0 = Math.atan2(top.dot(dn), top.dot(ax)) * 57.3 + 3, a1 = 100;
      // the edge where it buttons, and the buttons, each sewn on with a cross
      const line = Array.from({ length: 9 }, (_, i) => at(0.012, lerp(a0, a1, i / 8), 0.0095));
      ribbonOn(k, 'wool', line.map((q) => q.p), line.map((q) => q.n), 0.024 * w, 0.0028, S);
      k.cord('trim', line.map((q) => q.p.clone().add(new Vector3(-0.012 * w, 0, 0)).addScaledVector(q.n, 0.0018)), 0.002, S, { cols: 5 });
      for (let i = 0; i < 5; i++) {
        const q = at(0.012, lerp(a0 + 6, a1 - 12, i / 4), 0.0135), m = upright(q.p, q.n, 0.0082 * w);
        lathe(k.sink('button'), [[1, -0.3], [1.06, 0.1], [0.92, 0.36], [0.72, 0.2], [0.001, 0.16]], m, S(q.p), { cols: 14 });
        for (const e of [1, -1]) k.cord('lapel', [new Vector3(-0.3, 0.22, -0.3 * e), new Vector3(0, 0.34, 0), new Vector3(0.3, 0.22, 0.3 * e)].map((v) => v.applyMatrix4(m)), 0.0007 * w, S(q.p), { cols: 4 });
      }
      // the lapels, folded back from the neck, with their notch; two pockets
      k.sides((s) => {
        const v = (x: number, dy: number, off: number) => fr(s * x, vy + 1.25 * x * w + dy, off), pts = [v(0.005, -0.004, 0.0125), v(0.022, -0.009, 0.0135), v(0.042, -0.012, 0.0135), v(0.06, -0.01, 0.0125), v(0.076, -0.006, 0.011)];
        ribbonOn(k, 'lapel', pts.map((q) => q.p), pts.map((q) => q.n), 0.028 * w, 0.0035, S);
        const a = v(0.04, -0.016, 0.0136), b = v(0.054, -0.052, 0.0128);
        ribbonOn(k, 'lapel', [a.p, a.p.clone().lerp(b.p, 0.5).addScaledVector(a.n, 0.001), b.p], [a.n, a.n, b.n], 0.022 * w, 0.0038, S);
        const c = fr(s * 0.04, vy - 0.092, 0.01), d = fr(s * 0.074, vy - 0.082, 0.01);
        ribbonOn(k, 'lapel', [c.p, c.p.clone().lerp(d.p, 0.5).addScaledVector(c.n, 0.0015), d.p], [c.n, c.n, d.n], 0.012 * w, 0.0026, S);
      });
      // the watch chain from a buttonhole into the left pocket
      const a = at(0.012, lerp(a0 + 6, a1 - 12, 0.25), 0.016).p, b = fr(0.057, vy - 0.086, 0.014).p, c = curve([a, a.clone().lerp(b, 0.35).add(new Vector3(0, -0.02 * w, 0.004)), a.clone().lerp(b, 0.7).add(new Vector3(0, -0.02 * w, 0.004)), b]);
      for (let i = 0; i < 15; i++) { const p = c((i + 0.5) / 15), q = k.flesh.onto(p, true), d = p.clone().sub(q.p).dot(q.n); if (d < 0.0135) p.addScaledVector(q.n, 0.0135 - d); if (i % 2) k.bead('chain', p, 0.003 * w, S(p), { rows: 4, cols: 6 }); else loop(k, 'chain', [0, 1, 2, 3, 4, 5, 6, 7].map((e) => p.clone().addScaledVector(c((i + 1) / 15).sub(c(i / 15)).normalize(), Math.cos((e / 8) * TAU) * 0.0056 * w).add(new Vector3(0, Math.sin((e / 8) * TAU) * 0.0035 * w, 0))), 0.0013 * w, S(p)); }
    },
  },
  {
    id: 'crow-plaguehat', label: 'Plague doctor\'s hat', slot: 'head', about: 'Waxed black leather with a brim to keep the bad air off, and a sprig of lavender. The beak it had already.',
    channels: { felt: { kind: 'leather', color: '#2e2a30' }, band: { kind: 'leather', color: '#6d3a2c' }, metal: { kind: 'metal', color: '#cda04a' }, stalk: { kind: 'cloth', color: '#6f8a4c' }, bloom: { kind: 'knit', color: '#9a7cc4' } },
    build(k) {
      const hs = headOf(k.traits), h = k.local('Head', hs), H = k.on('Head'), s = shell(k, 'felt', { at: h(0, 0.03, 0.022), tilt: 4, low: () => 62, off: 0.004 * hs, thick: 0.004 * hs, stiff: 12, far: 0.1 * hs });
      // the brim stands on the edge of the cap: wide, bent up at the sides, down before and behind
      const up = new Vector3(0, 1, -0.07).normalize(), ring = Array.from({ length: 36 }, (_, i) => s.on(i * 10, 58, -0.001).p), c = ring.reduce((a, p) => a.add(p), new Vector3()).multiplyScalar(1 / 36), R = ring.reduce((a, p) => a + p.distanceTo(c), 0) / 36, m = upright(c, up, R), bent = (p: Vector3): Vector3 => { const x = p.x / R, z = (p.z - c.z) / R, q = Math.max(0, Math.hypot(x, z) - 1); p.y += R * q * (0.34 * Math.min(1, x * x) - 0.12 * Math.min(1, z * z)); return p; };
      const P = (a: number, l: number, y: number) => bent(new Vector3(Math.sin(a) * l, y, Math.cos(a) * l * 1.08).applyMatrix4(m)), rows: [number, number][] = [[0.86, 0.03], [1.12, 0.05], [1.5, 0.06], [1.95, 0.05], [2.0, 0.0], [1.95, -0.05], [1.5, -0.03], [1.12, -0.05], [0.86, -0.06]], cols = k.n(44), sink = k.sink('felt'), base = sink.count;
      rows.forEach(([l, y], i) => { for (let j = 0; j < cols; j++) { const a = (j / cols) * TAU, n = i === 4 ? new Vector3(Math.sin(a), 0, Math.cos(a)) : up.clone().multiplyScalar(i < 4 ? 1 : -1); sink.vertex(P(a, l, y), n, j / 6, l, H); } });
      for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < cols; j++) { const a = base + i * cols + j, b = base + i * cols + ((j + 1) % cols); sink.idx.push(a, a + cols, b, b, a + cols, b + cols); }
      loop(k, 'felt', Array.from({ length: 48 }, (_, i) => P((i / 48) * TAU, 1.98, 0)), 0.0032 * hs, H);
      // the crown over the cap, low and flat, dented on top; the band and its buckle
      lathe(k.sink('felt'), [[1.04, 0.02], [1.0, 0.3], [0.93, 0.78], [0.86, 0.98], [0.72, 1.03], [0.4, 0.93], [0.001, 0.9]], new Matrix4().copy(m).scale(new Vector3(1, 1, 1.06)), H, { cols: k.n(32) });
      lathe(k.sink('band'), [[1.045, 0.06], [1.075, 0.08], [1.05, 0.33], [1.0, 0.35]], new Matrix4().copy(m).scale(new Vector3(1, 1, 1.06)), H, { cols: k.n(32) });
      const e = new Vector3(Math.sin(0.5) * 1.065, 0.2, Math.cos(0.5) * 1.065 * 1.06).applyMatrix4(m), n = new Vector3(Math.sin(0.5), 0.12, Math.cos(0.5)).normalize();
      buckle(k, 'metal', { p: e, n }, 0.028 * hs, UP, H);
      // the lavender stuck in it on the other side
      for (let i = 0; i < 3; i++) {
        const w = -1.35 - i * 0.16, a = new Vector3(Math.sin(w) * 1.05, 0.12, Math.cos(w) * 1.1).applyMatrix4(m), d = new Vector3(-0.35 - 0.12 * i, 1, -0.32 + 0.22 * i).normalize(), l = (0.092 - 0.01 * Math.abs(i - 1)) * hs, end = a.clone().addScaledVector(d, l);
        k.cord('stalk', [a, a.clone().addScaledVector(d, l * 0.5).add(new Vector3(0, 0, 0.003 * hs)), end], 0.0016 * hs, H, { cols: 5 });
        for (let j = 0; j < 8; j++) { const f = j / 7, o = j * 2.4, p = a.clone().lerp(end, 0.48 + 0.55 * f).add(new Vector3(Math.sin(o), 0, Math.cos(o)).multiplyScalar(0.0045 * hs * (1 - 0.6 * f))); k.bead('bloom', p, [0.0066 * hs * (1 - 0.4 * f), 0.0078 * hs, 0.0066 * hs * (1 - 0.4 * f)], H, { rows: 4, cols: 6 }); }
      }
    },
  },
  {
    id: 'crow-ring', label: 'A ring', slot: 'face', about: 'Gold, with a red stone. It was lying there. On a dressing table.',
    channels: { gold: { kind: 'metal', color: '#e4b140' }, stone: { kind: 'plastic', color: '#c9213a' } },
    build(k) {
      const { p, hs } = inBeak(k, 0.72), H = k.on('Head'), R = 0.033 * hs, n = new Vector3(0.3, 0.1, 1).normalize(), y = UP.clone().addScaledVector(n, -n.y).normalize(), c = p.clone().addScaledVector(y, -R * 0.93), pts = circleOn(c, n, y, R);
      loop(k, 'gold', pts, [0.0044 * hs, 0.0066 * hs], H);
      // the setting: a cup with four claws, and a stone cut in facets
      const at = c.clone().addScaledVector(y, -R - 0.002 * hs), m = upright(at, y.clone().negate(), 0.0165 * hs, n);
      lathe(k.sink('gold'), [[0.3, -0.35], [0.55, -0.1], [0.92, 0.25], [1.0, 0.45], [0.9, 0.5], [0.001, 0.42]], m, H, { cols: 14 });
      lathe(k.sink('stone'), [[0.86, 0.42], [1.02, 0.72], [0.72, 1.12], [0.001, 1.18]], m, H, { cols: 8 });
      for (let i = 0; i < 4; i++) { const a = (i + 0.5) * (TAU / 4), q = (l: number, h: number) => new Vector3(Math.sin(a) * l, h, Math.cos(a) * l).applyMatrix4(m); k.cord('gold', [q(0.9, 0.3), q(1.08, 0.7), q(0.86, 1.04)], 0.0016 * hs, H, { cols: 5 }); }
    },
  },
  {
    id: 'crow-key', label: 'A key', slot: 'face', about: 'Old, iron, as long as its head. Something is now going to stay shut.',
    channels: { iron: { kind: 'metal', color: '#8d8478' }, cord: { kind: 'cloth', color: '#b8342e' } },
    build(k) {
      const { p, hs } = inBeak(k, 0.76), H = k.on('Head'), x = new Vector3(1, -0.1, 0.05).normalize(), z = new Vector3(0, 0.35, 1).addScaledVector(x, -x.dot(new Vector3(0, 0.35, 1))).normalize(), y = new Vector3().crossVectors(z, x), m = new Matrix4().makeBasis(x, y, z).setPosition(p.clone().addScaledVector(x, 0.012 * hs)), P = (a: number, b: number, c = 0) => new Vector3(a * hs, b * hs, c * hs).applyMatrix4(m), r = 0.0058 * hs;
      k.cord('iron', [P(-0.062, 0), P(0, 0), P(0.066, 0)], r, H, { cols: 10 });
      for (const a of [-0.05, 0.036, 0.05]) loop(k, 'iron', circleOn(P(a, 0), x, y, r * 1.25), r * 0.42, H);
      // the bow: three rings round a small one
      for (const w of [0, 1, 2]) { const a = ((w - 1) * 100 * Math.PI) / 180; loop(k, 'iron', circleOn(P(0.0855 + 0.0145 * Math.cos(a), 0.0195 * Math.sin(a)), z, y, 0.0125 * hs), r * 0.72, H); }
      // the bit with its cuts
      for (const [a, b0, b1, w] of [[-0.052, -0.004, -0.036, 0.0052], [-0.0385, -0.004, -0.024, 0.0052], [-0.027, -0.004, -0.034, 0.0042]]) ribbonOn(k, 'iron', [P(a, b0, -0.0026), P(a, (b0 + b1) / 2, -0.0026), P(a, b1, -0.0026)], [z, z, z], w * 2.3 * hs, 0.0054 * hs, () => H);
      ribbonOn(k, 'iron', [P(-0.058, -0.0075, -0.0026), P(-0.04, -0.0075, -0.0026), P(-0.022, -0.0075, -0.0026)], [z, z, z], 0.011 * hs, 0.0054 * hs, () => H);
      // a loop of red cord and its ends
      const o = P(0.108, 0.0);
      k.cord('cord', [o.clone().add(new Vector3(0, 0.006 * hs, 0)), o.clone().add(new Vector3(0.011 * hs, -0.004 * hs, 0)), o.clone().add(new Vector3(0.004 * hs, -0.03 * hs, 0.002)), o.clone().add(new Vector3(0.01 * hs, -0.062 * hs, 0.0))], 0.0026 * hs, H, { cols: 6 });
      k.cord('cord', [o.clone().add(new Vector3(0, 0.006 * hs, 0.003)), o.clone().add(new Vector3(-0.006 * hs, -0.006 * hs, 0.004)), o.clone().add(new Vector3(0.0, -0.028 * hs, 0.004)), o.clone().add(new Vector3(-0.006 * hs, -0.052 * hs, 0.002))], 0.0026 * hs, H, { cols: 6 });
      k.bead('cord', o.clone().add(new Vector3(0.001 * hs, -0.017 * hs, 0.002)), 0.0052 * hs, H, { rows: 5, cols: 8 });
    },
  },
  {
    id: 'crow-twig', label: 'A twig', slot: 'face', about: 'Cut to length, stripped, bent at the end. It is a tool, and it was not the first try.',
    channels: { bark: { kind: 'leather', color: '#7a5a3c' }, wood: { kind: 'leather', color: '#d9bd8c' }, leaf: { kind: 'cloth', color: '#6f9a45' } },
    build(k) {
      const { p, hs } = inBeak(k, 0.8), H = k.on('Head'), f = v3(birdOf(k.skel).beak).sub(inBeak(k, 0.4).p).normalize(), a = p.clone().add(new Vector3(0.05 * hs, 0.004 * hs, -0.075 * hs)), b = p.clone().addScaledVector(f, 0.13 * hs).add(new Vector3(-0.05 * hs, -0.022 * hs, 0)), c = curve([a, p.clone(), p.clone().lerp(b, 0.55).add(new Vector3(0, 0.006 * hs, 0)), b]);
      k.cord('bark', [0, 0.2, 0.42, 0.62, 0.74].map((v) => c(v)), 0.0052 * hs, H, { cols: 8 });
      k.cord('wood', [0.73, 0.85, 1].map((v) => c(v)), 0.0042 * hs, H, { cols: 7 });
      // the hook at its end, where a side twig was
      k.spike('wood', [b, b.clone().add(new Vector3(-0.006 * hs, 0.004 * hs, 0.006 * hs)), b.clone().add(new Vector3(-0.003 * hs, 0.018 * hs, -0.004 * hs))], 0.0044 * hs, H, { steps: 5, cols: 7, tip: 0.3 });
      for (const v of [0.24, 0.5, 0.63]) k.bead('bark', c(v), [0.0066 * hs, 0.0066 * hs, 0.0066 * hs], H, { rows: 5, cols: 8 });
      k.bead('wood', a, 0.0046 * hs, H, { rows: 4, cols: 8 });
      // one leaf it left on
      const r = c(0.26), d = new Vector3(0.75, 0.6, 0.1).normalize(), l = 0.05 * hs, side = new Vector3().crossVectors(d, FW).normalize(), rows = 7;
      for (const g of [1, -1]) { const pts = Array.from({ length: rows }, (_, i) => r.clone().addScaledVector(d, (0.16 + 0.84 * (i / (rows - 1))) * l).add(new Vector3(0, 0.006 * hs * Math.sin((i / (rows - 1)) * Math.PI), 0))); for (let i = 0; i + 1 < rows; i++) { const u = (i + 0.5) / (rows - 1), wv = 0.0165 * hs * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.75)), 0.8); ribbonOn(k, 'leaf', [pts[i], pts[i + 1]].map((q) => q.clone().addScaledVector(side, g * wv * 0.5)), [FW, FW].map((n) => n.clone().addScaledVector(side, g * 0.35)), wv * 1.06, 0.0009 * hs, () => H); } }
      k.cord('bark', [r, r.clone().addScaledVector(d, 0.3 * l), r.clone().addScaledVector(d, 0.96 * l)].map((q, i) => q.clone().add(new Vector3(0, i === 1 ? 0.005 * hs : 0, 0.0012 * hs))), 0.0011 * hs, H, { cols: 5 });
    },
  },
  {
    id: 'crow-stockings', label: 'Striped stockings', slot: 'feet', about: 'Hand-knitted, one pair, no two rows the same. Nobody ever asks a crow if its feet are cold.',
    channels: { yarn: { kind: 'knit', color: '#c8472f' }, stripe: { kind: 'knit', color: '#f1e2bd' } },
    build(k) {
      const F = k.j('LeftFoot'), B = k.j('LeftToe'), hi = F[1] - 0.012, lo = B[1] + 0.022;
      press(k, (p, part) => (part === 'shank' ? 1 : -1), ['fluff']);
      const leg = (p: Vector3, part: string): number => (part === 'shank' ? Math.min(hi - p.y, p.y - lo) : -0.02), n = 6, s = (hi - lo) / n;
      cloth(k, 'yarn', 0.0052, leg);
      for (let i = 1; i < n; i += 2) cloth(k, 'stripe', 0.0066, (p, part) => Math.min(leg(p, part), s * 0.5 - Math.abs(p.y - (lo + (i + 0.5) * s))));
      k.sides((_s, side) => {
        // turned over at the top with a ribbed edge, tight at the ankle
        const top = shankOf(k, side, (F[1] - hi) / (F[1] - B[1])), low = shankOf(k, side, (F[1] - lo) / (F[1] - B[1])), S = k.on(side + 'Foot');
        loop(k, 'stripe', circleOn(top.p, top.up, FW, top.r + 0.0062), [0.0042, 0.0085], S);
        circleOn(top.p, top.up, FW, top.r + 0.0098, 16).forEach((p) => k.cord('stripe', [-1, 0, 1].map((e) => p.clone().addScaledVector(top.up, e * 0.0068)), 0.0019, S, { cols: 5 }));
        loop(k, 'yarn', circleOn(low.p, low.up, FW, low.r + 0.0045), 0.0036, S);
      });
    },
  },
];

registerSpecies({
  id: 'crow',
  label: 'Crow',
  about: 'The cleverest thing in feathers. It knows your face, your hours and where you keep your keys.',
  group: 'forest',
  plan: 'bird',
  clips: hanging(plumb({ ...BIRD, ...CLIPS })),
  lidShut: 96,
  scale: 0.44,
  sliders: {
    legs: { label: 'Legs', min: 0.7, max: 1.5 },
    bulk: { label: 'Bulk', min: 0.72, max: 1.35 },
    head: { label: 'Head', min: 0.78, max: 1.35 },
    neck: { label: 'Neck', min: 0.7, max: 1.5 },
    beak: { label: 'Beak length', min: 0.5, max: 1.4 },
    deep: { label: 'Beak depth', min: 0.5, max: 1.5 },
    bend: { label: 'Beak bend', min: 0, max: 3, def: 0.3 },
    crest: { label: 'Crest', min: 0.4, max: 1.8 },
    beard: { label: 'Throat hackles', min: 0, max: 1.6, def: 0.25 },
    fluff: { label: 'Trousers', min: 0.5, max: 1.6 },
    stance: { label: 'Stance', min: -20, max: 18, def: 0 },
    wings: { label: 'Wings', min: 0.7, max: 1.3 },
    tail: { label: 'Tail', min: 0.6, max: 2.3 },
    feet: { label: 'Feet', min: 0.7, max: 1.4 },
  },
  options: {
    tail: { label: 'Tail', values: ['round', 'wedge', 'steps'] },
    wing: { label: 'Wing', values: ['fingers', 'round'] },
    crest: { label: 'Crest', values: ['none', 'crest'] },
    bristles: { label: 'Bristles on the beak', values: ['bristles', 'bare'] },
  },
  patterns: ['plain', 'naped', 'pied', 'jay', 'speckled'],
  shapedBy: ['pattern'],
  colors: {
    coat: '#24252b', breast: '#25262c', legging: '#232429', head: '#1f2025', nape: '#26272e', throat: '#24252b', bristle: '#18191d', wing: '#1f2026', lining: '#35363e', tail: '#1f2026', rump: '#24252b', sheen: '#56607e', gloss: '#475883', dark: '#15161c', light: '#f3f1ea', patch: '#3f8fd6',
    eyes: '#3a2418', beak: '#2b2c33', beakTip: '#1d1e24', mouth: '#b0616a', legs: '#2a2b31', scale: '#4a4c57', claws: '#17181d',
  },
  breeds: {
    carrion: { label: 'Carrion crow', about: 'Black from the beak to the toes, and it has been watching you for some time.' },
    raven: { label: 'Raven', about: 'Half as big again, with a beard, an axe of a beak and a wedge for a tail. It can wait.', size: 1.4, body: { beak: 1.14, deep: 1.38, bend: 0.9, beard: 1.25, neck: 1.18, head: 1.04, bulk: 1.06, wings: 1.1, tail: 1.18, fluff: 1.1 }, options: { tail: 'wedge' }, colors: { coat: '#1f1f27', breast: '#1f1f27', head: '#1a1a21', nape: '#21212b', throat: '#20202b', legging: '#1e1e25', wing: '#1a1a22', tail: '#1a1a22', rump: '#1f1f27', sheen: '#5a557f', gloss: '#4b4d86' } },
    hooded: { label: 'Hooded crow', about: 'A crow in a grey waistcoat, that kept the hood and the sleeves.', colors: { coat: '#9a9da3', breast: '#aaacb0', legging: '#8e9198', nape: '#9a9da3', rump: '#8f9299', throat: '#22242d', lining: '#8a8d95' } },
    magpie: { label: 'Magpie', about: 'Black and white and full of green and blue, with a tail as long as the rest of it. Lock up your spoons.', size: 0.88, body: { tail: 2.05, head: 0.98, beak: 0.72, deep: 0.86, bulk: 0.9, legs: 1.12, wings: 0.84, stance: -4, fluff: 0.8 }, options: { tail: 'steps', wing: 'round' }, pattern: 'pied', colors: { coat: '#1e1f25', breast: '#1e1f25', head: '#1b1c21', nape: '#1e1f25', throat: '#1b1c21', legging: '#1e1f25', wing: '#18263a', tail: '#123a3c', rump: '#1e1f25', sheen: '#545d7c', gloss: '#1f9a86', light: '#f7f6f0' } },
    jackdaw: { label: 'Jackdaw', about: 'A small one with a silver scarf and an eye like a pearl. It lives in your chimney.', size: 0.74, body: { beak: 0.62, deep: 0.86, head: 1.1, bulk: 1.02, neck: 0.86, tail: 0.86, legs: 0.96, stance: 6 }, pattern: 'naped', colors: { coat: '#33353f', breast: '#41434d', head: '#1c1d25', nape: '#a9acb5', throat: '#3a3c46', legging: '#3b3d47', wing: '#23252e', tail: '#23252e', rump: '#33353f', sheen: '#5b6284', gloss: '#46548a', eyes: '#dfe6e6' } },
    jay: { label: 'Jay', about: 'Pink as a dawn, with a piece of blue sky at the wrist. It plants the oaks and forgets where.', size: 0.78, body: { beak: 0.6, deep: 0.92, head: 1.12, bulk: 0.98, tail: 1.18, wings: 0.86, legs: 1.02, neck: 0.9, crest: 1 }, options: { crest: 'crest', wing: 'round' }, pattern: 'jay', colors: { coat: '#b88874', breast: '#d2a893', head: '#c49682', nape: '#bd8c78', throat: '#f2e6da', legging: '#cfa590', bristle: '#a87b68', wing: '#262832', lining: '#c7b6ae', tail: '#22232c', rump: '#f3f1ea', sheen: '#4c587f', gloss: '#3a4b74', dark: '#1b1c24', patch: '#3f93dd', eyes: '#a9d0e4', legs: '#a98270', scale: '#7f5f52', claws: '#4a3a34' } },
    chough: { label: 'Chough', about: 'Red stockings, a red sickle of a beak, and the best flyer on the cliff.', size: 0.86, body: { beak: 1.12, deep: 0.62, bend: 2.5, head: 0.96, wings: 1.16, bulk: 0.94, tail: 0.94, legs: 1.05 }, options: { bristles: 'bare' }, colors: { coat: '#1f2127', breast: '#1f2127', head: '#1c1d23', nape: '#202228', throat: '#1f2127', legging: '#1e2026', wing: '#1a1c22', tail: '#1a1c22', rump: '#1f2127', sheen: '#4d6184', gloss: '#2f6e8f', beak: '#d23b2a', beakTip: '#a92a20', legs: '#d8402d', scale: '#96271d', claws: '#26171a' } },
    nutcracker: { label: 'Nutcracker', about: 'Chocolate, and snowed on. It remembers ten thousand places where it has put a nut.', size: 0.8, body: { beak: 0.86, deep: 0.82, bulk: 0.96, tail: 0.86, wings: 0.94, head: 1.02, stance: 2 }, pattern: 'speckled', colors: { coat: '#6a4a38', breast: '#75523e', head: '#3f2b22', nape: '#5e4131', throat: '#75523e', legging: '#6a4a38', bristle: '#6e5240', wing: '#2a2324', lining: '#4b3a34', tail: '#262123', rump: '#f3efe4', sheen: '#5a5168', gloss: '#435073', dark: '#2a1c16', light: '#f5f0e4', eyes: '#2a1a14' } },
    white: { label: 'White raven', about: 'One in ten thousand. It brings news, and nobody has yet agreed whether good.', size: 1.36, body: { beak: 1.12, deep: 1.34, bend: 0.9, beard: 1.25, neck: 1.18, head: 1.04, bulk: 1.05, wings: 1.1, tail: 1.18, fluff: 1.1 }, options: { tail: 'wedge' }, colors: { coat: '#eeece6', breast: '#f5f3ee', head: '#f3f1ec', nape: '#edebe6', throat: '#f7f5f1', legging: '#efede8', bristle: '#e0ddd5', wing: '#e6e3dc', lining: '#f7f6f2', tail: '#e6e3dc', rump: '#eeece6', sheen: '#cfd3e2', gloss: '#c5cadb', eyes: '#6fa7d2', beak: '#d8c0b2', beakTip: '#bb9f92', mouth: '#d5868a', legs: '#cfae9f', scale: '#a98678', claws: '#8d7468' } },
  },
  fur: null,
  channels: { ...BIRD_CHANNELS },
  manner: { tail: 0 },
  wear: WEAR,
  gaits: { walk: { stride: 1.35, time: 0.86, lift: 0.3, down: 0.6, curl: 42, tip: 22 }, trot: { stride: 2.0, time: 0.5, lift: 0.36 }, bound: { stride: 1.8, time: 0.76, lift: 0.36 }, strut: { stride: 1.2, time: 1.05, lift: 0.4, down: 0.6, curl: 52, tip: 26, bend: 1, roll: 2 } },

  skeleton(t) {
    const j = jointsOf(t), s = bird(j, WAYS, 2), [hy, hz] = j.head, hs = headOf(t);
    s.bone('Throat', 'Neck1', [0, lerp(j.neck[0][0], j.neck[1][0], 0.6), j.neck[0][1] + 0.05]);
    s.bone('Pendant', 'Chest', [0, j.neck[0][0] - 0.06, j.neck[0][1] + 0.07]);
    if (t.options.crest !== 'none') { s.bone('Crest', 'Head', [0, hy + 0.08 * hs, hz + 0.02 * hs]); dangle(s, { Crest: 0.3 }); }
    return s;
  },

  flesh(k) {
    const f = k.flesh, w = k.b('bulk'), t = k.traits, hs = headOf(t), T = trunk(k), h = k.local('Head', hs), tl = k.j('Tail1'), names = k.skel.roles.neck, n = names.map((b) => k.j(b)), deep = k.b('deep'), G = (x: number, u: number, d: number): V3 => [x * w, u * (0.45 + 0.55 * w), d * (0.45 + 0.55 * w)];
    f.cell = 0.0125;
    f.tube({ part: 'trunk', bones: ['Chest', 'Body', 'Hips'], k: 0.05, keys: [
      { p: T(0, 0.008, 0.205), r: G(0.078, 0.07, 0.08) }, { p: T(0, -0.006, 0.125), r: G(0.118, 0.098, 0.12) }, { p: T(0, -0.02, 0.01), r: G(0.13, 0.1, 0.135) }, { p: T(0, -0.016, -0.105), r: G(0.108, 0.08, 0.13) }, { p: [0, tl[1] + 0.004, tl[2] + 0.012], r: [0.046, 0.038] },
    ] });
    f.ball({ part: 'trunk', bone: 'Chest', at: T(0, -0.062, 0.09), r: [0.096 * w, 0.07, 0.115], k: 0.06 });
    f.ball({ part: 'trunk', bone: 'Body', at: T(0, -0.08, -0.02), r: [0.092 * w, 0.076, 0.15], k: 0.06 });
    f.tube({ part: 'neck', bones: ['Chest', ...names, 'Head'], k: 0.045, keys: [{ p: [0, n[0][1] - 0.04, n[0][2] - 0.018], r: [0.1 * w, 0.094] }, { p: n[1], r: 0.078 * lerp(1, hs, 0.5) }, { p: h(0, 0.004, 0.0), r: 0.066 * hs }] });
    { const [, y, z] = k.j('Throat'), b = k.b('beard'); f.ball({ part: 'neck', bone: 'Throat', at: [0, y, z - 0.01], r: [0.052, 0.05, 0.034 + 0.016 * Math.min(1, b)], k: 0.045 }); }
    // a long low skull that runs out into the beak
    f.ball({ part: 'head', bone: 'Head', at: h(0, 0.03, 0.026), r: [0.0595 * hs, 0.058 * hs, 0.079 * hs], k: 0.035 * hs });
    f.ball({ part: 'head', bone: 'Head', at: h(0, 0.014, 0.078), r: [0.034 * hs, (0.03 + 0.008 * deep) * hs, 0.042 * hs], k: 0.032 * hs });
    f.both(() => f.ball({ part: 'head', bone: 'Head', at: h(0.03, 0.004, 0.03), r: [0.032 * hs, 0.034 * hs, 0.046 * hs], k: 0.03 * hs }));
    legs(k, { thigh: [0.066 * (0.5 + 0.5 * w), 0.082], drum: [0.037, 0.043], shank: 0.0138, toe: 0.0128 * (0.4 + 0.6 * k.b('feet')) });
    f.finer('y', h(0, -0.05, 0)[1], h(0, 0.1, 0)[1], 1.6);
  },

  paint(p, c, t) {
    if (p.part === 'shank' || p.part === 'toe') { if (!p.on) return scales(p, c.legs, c.scale, 0.018); if (!barb(p)) return void p.set(c.legging).tone(0.85); }
    const b = barb(p);
    if (b) return plume(p, b, c, t);
    if (p.on === 'lid') return void p.set(c.head).tone(t.pattern === 'jay' ? 0.9 : 1.25);
    if (p.part === 'head') return head(p, c, t);
    if (p.part === 'neck') return void p.set(c.nape).mix(c.throat, edge(fore(t, p), 0.34, 0.12)).tone(0.9);
    const [up, along] = lying(t, p.y, p.z);
    p.set(p.part === 'thigh' ? c.legging : up < -0.01 ? c.breast : c.coat);
    if (t.pattern === 'pied' && up < -0.01 && along < 0.142 && p.part !== 'thigh') p.set(c.light);
    p.tone(0.86);
  },

  parts(k) {
    const t = k.traits, hs = headOf(t), h = k.local('Head', hs), T = trunk(k), tip = birdOf(k.skel).beak, wl = k.b('wings'), tl = k.b('tail'), fl = k.b('fluff'), necks = k.skel.roles.neck.map((b) => k.j(b)), eye = k.j('LeftEye'), deep = k.b('deep'), beard = k.b('beard');
    k.eye({ at: eye, r: 0.021 * hs, dir: [1, 0.05, 0.62], iris: 0.9, pupil: 0.5, lid: 12, slant: -8, rim: 0.3, glint: 0.32 });
    const at = h(0, 0.01, 0.092), bl = tip[2] - at[2], bend = k.b('bend');
    beak(k, { at, len: bl, wide: 0.0225 * hs * lerp(1, deep, 0.5), high: 0.031 * hs * deep, low: 0.0155 * hs * lerp(1, deep, 0.7), full: 0.62, hook: 0.07 + 0.05 * (deep - 0.5), bend: 0.075 * bend, lower: 0.94, tip: 0.6, nostril: k.opt('bristles') === 'bare' ? 0.2 : 0 });
    if (k.opt('bristles') === 'bristles') k.sides((s) => {
      // stiff little feathers that lie ahead over the nostrils
      for (let i = 0; i < 7; i++) { const f = i / 6, p = k.flesh.onto(h(s * lerp(0.007, 0.034, f), lerp(0.05, 0.012, f), 0.1)), l = lerp(0.048, 0.036, f) * hs * lerp(1, k.b('beak'), 0.5), d = new Vector3(s * lerp(0.1, 0.0, f), lerp(-0.22, -0.02, f), 1).normalize(), r = 0.031 * hs * deep; const a = p.p.clone().addScaledVector(p.n, -0.002), e = a.clone().addScaledVector(d, l); e.y = Math.min(e.y, at[1] + r * lerp(1.12, 0.45, f)); e.x = s * Math.max(Math.abs(e.x), lerp(0.004, 0.0215, f) * hs); feather(k, 'bristle', { line: [a, a.clone().lerp(e, 0.5).addScaledVector(p.n, 0.0035 * hs), e], out: p.n.clone().add(new Vector3(0, 0.4, 0)), wide: 0.0078 * hs, tip: 0.8, cup: 0.3, fine: 0, skin: k.on('Head'), i: f }); }
    });
    const line = [T(0, 0, 0.25), T(0, -0.01, 0.16), T(0, -0.02, 0.03), T(0, -0.01, -0.09), T(0, 0, -0.16), k.j('Tail1')];
    plumage(k, { line, gap: 0.0425, len: 0.092, wide: 0.031, rise: 0.12, tip: 0.15, fine: t.pattern === 'speckled' ? 4 : 1, where: ({ part, s, p }) => (part === 'head' || p.y > necks[0][1] + 0.012 ? 0 : lerp(0.85, 1.05, s)) });
    plumage(k, { kind: 'hackle', line: [h(0, 0.004, 0.012), h(0, 0.0, -0.014), ...[...necks].reverse(), T(0, 0.015, 0.175)], gap: 0.0255, len: 0.09, wide: 0.0165, tip: 0.5, rise: 0.09, fine: 4, lift: 0.006, way: (_p, q) => new Vector3(q.x * 0.35, -1, -0.5 - 0.5 * q.y), where: ({ p, n: q, s, part }) => (part === 'head' && (q.z > 0.2 || s < 0.1) && p.y > h(0, -0.03, 0)[1] ? 0 : 0.62 + 0.5 * s) });
    tufts(k, 'head', (q) => { const z = (q.z - h(0, 0, 0)[2]) / hs, y = (q.y - h(0, 0, 0)[1]) / hs; return (q.part === 'head' || (q.part === 'neck' && z < 0.03)) && z < 0.095 && y > -0.035 && Math.hypot(q.z - eye[2], q.y - eye[1]) > 0.0235 * hs ? lerp(1, 0.62, clamp(z / 0.08, 0, 1)) : 0; }, { gap: 0.0185 * hs, len: 0.043 * hs, wide: 0.0128 * hs, tip: 0.35, rise: 0.09, fine: 4, way: (_p, q) => [q.x * 0.1, -0.3 - 0.4 * Math.max(0, -q.y), -1] });
    // a raven's beard: long pointed ones under the chin that stand off when it speaks
    if (beard > 0.05) { const th = k.j('Throat'), S = k.on('Throat'); for (let row = 0; row < 4; row++) for (let i = 0; i < 7; i++) { const a = ((i - 3 + (row % 2) * 0.5) / 3.6) * 1.05, y = th[1] + lerp(0.034, -0.045, row / 3), o = k.flesh.hit(new Vector3(0, y, th[2] - 0.05), [Math.sin(a), 0, Math.cos(a)], 0.3); if (!o) continue; const l = lerp(0.05, 0.075, row / 3) * lerp(0.7, 1.15, beard) * (1 - 0.12 * Math.abs(a)), n = k.flesh.normal(o.x, o.y, o.z, new Vector3()).clone(), d = new Vector3(Math.sin(a) * 0.22, -1, 0.3 - 0.2 * (1 - beard)).normalize(), p = o.clone().addScaledVector(n, 0.002); feather(k, 'beard', { line: [p, p.clone().addScaledVector(d, l * 0.5).addScaledVector(n, 0.012 * beard), p.clone().addScaledVector(d, l).addScaledVector(n, 0.013 * beard)], out: n, wide: 0.0115, tip: 0.85, cup: 0.35, fine: 4, skin: S, i: (i + row * 0.3) / 7 }); } }
    // what presses fur flat, a collar, a bandana, presses these too
    if (beard > 0.05) { const was = k.press.bind(k); k.press = (pts, near) => { was(pts, near); press(k, (p) => (pts.some((q) => q.distanceToSquared(p) < near * near * 1.6) ? 1 : -1), ['beard']); }; }
    tufts(k, 'fluff', (q) => (q.part === 'thigh' ? 1 : 0), { gap: 0.03, len: 0.082 * fl, wide: 0.0215, tip: 0.25, rise: 0.17, way: (_p, q) => [q.x * 0.2, -1, -0.34] });
    const round = k.opt('wing') === 'round';
    wing(k, { primaries: 9, secondaries: 10, tertials: 3, long: (round ? [0.24, 0.3, 0.31, 0.32, 0.24] : [0.24, 0.31, 0.34, 0.42, 0.36]).map((l) => l * wl) as unknown as [number, number, number, number, number], wide: 0.031, off: 0.011, thick: 0.019, tip: 0.3, notch: round ? 0.62 : 0.5, coverts: 3, camber: 0.07 });
    underwing(k, 1.4);
    const tk = k.opt('tail'), tw = 0.27 * tl;
    tailFan(k, { n: 12, len: tk === 'wedge' ? (m) => tw * (1.12 - 0.44 * m) : tk === 'steps' ? (m) => tw * (1.08 - 0.62 * m) : (m) => tw * (1 - 0.1 * m * m), wide: 0.029, open: tk === 'steps' ? 7 : 12, tent: tk === 'steps' ? 20 : 14, fine: 2, coverts: 2, tip: 0.15 });
    claws(k, 0.03 * k.b('feet'), 0.007, 0.8);
    topknot(k, h, hs);
    places(k);
  },
  fine: (_x, y, _z, k) => (y > k.j('Head')[1] - 0.05 ? 2.4 : y < 0.2 ? 1.5 : 1),
});
