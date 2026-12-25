import { Matrix4, Vector3 } from 'three';
import type { Sink } from '../../core/builder';
import { clamp, lerp, TAU } from '../../core/math';
import { ball, box, lathe, sheet } from '../../core/prims';
import { alive, breathe, claws, CRAWLER, feel, fidget, gaze, jaws, palps, squat, tail, wrist } from '../clips/crawler';
import { bring, bristles, clawEdge, crawl, crawler, CrawlerJoints, crawlerOf, CrawlLeg, feelers, gloss, joints, legOf, legs, LEGS, lift, onLegs, pincers, pits, places, point, show, thick, tips } from '../crawlers';
import type { Kit } from '../kit';
import { cells, cloud, edge, noise, RGB, Spot } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import type { V3, YZ } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';

const DEG = Math.PI / 180;
/** What it has in front: thin nippers; one that is as big as half of it; clubs, folded under the chin; long ones held out; broad ones like leaves. */
type Arms = 'small' | 'snapper' | 'clubs' | 'long' | 'leaf';
/** Six rings of a tail, each with its pair of paddles (the last has the fan), and the measures that bones, flesh, paint and parts have in common, before the legs lift it. */
interface Shape { b: (n: string) => number; arms: Arms; sizes: [number, number]; W: number; H: number; y: number; zf: number; zb: number; eye: number; line: YZ[]; q: CrawlerJoints; tilt: number }
const SHAPES = new WeakMap<Traits, Shape>(), RINGS = 6, BEND = [20, 10, -9, -31, -50, -52];
function shapeOf(t: Traits): Shape {
  const had = SHAPES.get(t);
  if (had) return had;
  const b = (n: string) => t.body[n] ?? 1, arms = (t.options.arms as Arms) || 'small', c = b('claws'), left = t.options.hand !== 'right', hd = b('head'), th = b('thick');
  const z = arms === 'small' ? 0.52 * c : arms === 'long' ? 0.95 * c : arms === 'leaf' ? 0.95 * c : c, sizes: [number, number] = arms === 'snapper' ? (left ? [2.15 * c, 0.6 * c] : [0.6 * c, 2.15 * c]) : [z, z];
  const W = 0.07 * th * b('wide'), H = 0.1 * th, y = 0.285, zf = 0.2 * hd, zb = -0.1, eye = 0.044 * b('eyes') * (1 + 0.12 * t.toon), st = b('stalks'), f = b('feelers'), arch = b('arch');
  // the line of its tail: up a little behind the back, over, and down to the fan
  const line: YZ[] = [[y + 0.012, zb + 0.012]];
  BEND.forEach((a, i) => { const l = 0.074 * b('long') * (i === RINGS - 1 ? 1.15 : 1), w = a * arch * DEG, p = line[i]; line.push([p[0] + Math.sin(w) * l, p[1] - Math.cos(w) * l]); });
  // (never with its end in the ground)
  const low = 0.03 + 0.175 * b('fan') * (0.32 + Math.sin(DEG * (4 + 0.3 * 52 * arch))) - line[RINGS][0];
  if (low > 0) line.forEach((p, i) => (p[0] += low * (i / RINGS) ** 2));
  const leg = (v: number, way: number, k: number): CrawlLeg => { const h: V3 = [W * 0.62, y - H * 0.72, lerp(zb, zf, v)]; return { hip: h, way, knee: [0.085 * k, y + 0.012], ankle: [0.178 * k, 0.122], foot: 0.206 * k }; };
  const ex = Math.max(0.02 + W * 0.22 + eye * 0.55, eye * 1.06 + 0.004), ey = y + H * 0.42 + eye * 0.35, ez = zf + 0.012, a = b('reach'), s: V3 = [W * 0.72, y - H * 0.55, zf - 0.08];
  const at: Record<Arms, [V3, V3, V3, V3, V3]> = {
    small: [s, [s[0] + 0.04 * a, s[1] + 0.03, s[2] + 0.085 * a], [s[0] + 0.03 * a, s[1] - 0.012, s[2] + 0.17 * a], [0, 0, 0], [0, 0, 0]],
    snapper: [s, [s[0] + 0.075 * a, s[1] + 0.03, s[2] + 0.06 * a], [s[0] + 0.095 * a, s[1] + 0.012, s[2] + 0.125 * a], [0, 0, 0], [0, 0, 0]],
    long: [s, [s[0] + 0.09 * a, s[1] + 0.045, s[2] + 0.11 * a], [s[0] + 0.115 * a, s[1] + 0.05, s[2] + 0.23 * a], [0, 0, 0], [0, 0, 0]],
    leaf: [s, [s[0] + 0.05 * a, s[1] + 0.02, s[2] + 0.07 * a], [s[0] + 0.045 * a, s[1] + 0.015, s[2] + 0.13 * a], [0, 0, 0], [0, 0, 0]],
    clubs: [s, [s[0] + 0.045 * a, s[1] - 0.022, s[2] + 0.13 * a], [s[0] + 0.035 * a, s[1] + 0.06, s[2] + 0.185 * a], [0, 0, 0], [0, 0, 0]],
  }, g = at[arms], w = g[2];
  if (arms === 'clubs') (g[3] = [w[0] - 0.004, w[1] - 0.112, w[2] + 0.024]), (g[4] = [w[0] - 0.006, w[1] - 0.13, w[2] + 0.022]);
  else { const d = arms === 'long' ? [0.13, 0.27] : arms === 'leaf' ? [0.075, 0.17] : [0.095, 0.2]; g[3] = [w[0] - 0.14 * d[0], w[1] + 0.022, w[2] + d[0]]; g[4] = [w[0] - 0.16 * d[1], w[1], w[2] + d[1]]; }
  const q: CrawlerJoints = {
    body: [y, 0], head: [y, lerp(zb, zf, 0.52)], abdomen: line,
    stalk: [[ex * 0.5, ey - eye * 0.35 - 0.012 * st, zf - 0.03]], eye: [ex + 0.02 * (st - 1), ey + 0.034 * (st - 1), ez + 0.012 * (st - 1)],
    jaws: [[0.026, y - H * 0.62, zf - 0.055], [0.013, y - H * 0.62 - 0.052, zf + 0.026]],
    palps: [[0.013, y, zf - 0.006], [0.024, y + 0.012 + 0.022 * f, zf + 0.03 + 0.09 * f], [0.05 + 0.03 * f, y + 0.015 + 0.13 * f, zf + 0.04 + 0.23 * f]],
    // (out under the eyes first, then up: in front of them they would hide them)
    feelers: [[0.034, y - H * 0.24, zf - 0.004], [ex + eye * 0.75 + 0.03 * f, y - H * 0.2 + 0.035 * f, zf + 0.03 + 0.1 * f], [ex + eye + 0.15 * f, y + 0.24 * f, zf + 0.12 * f], [ex + eye + 0.27 * f, y + 0.25 * f, zf - 0.33 * f]],
    arms: { at: g, size: sizes },
    legs: [leg(0.72, 42, 1.04), leg(0.55, 14, 1), leg(0.38, -14, 1.02), leg(0.2, -42, 1.08)],
    mouth: [y - H * 0.62 - 0.03, zf + 0.02],
  };
  const made: Shape = { b, arms, sizes, W, H, y, zf, zb, eye, line, q, tilt: BEND[RINGS - 1] * arch };
  SHAPES.set(t, made);
  return made;
}
interface Ring { a: Vector3; c: Vector3; back: Vector3; up: Vector3; w: number; h: number; bone: string }
/** The rings of the tail as they lie on the skeleton: where each begins and ends, which way it goes, half as wide and high as it is. */
function ringsOf(k: Kit): Ring[] {
  const { W, H, b } = shapeOf(k.traits), pts = crawlerOf(k.skel).joints.abdomen!, names = k.skel.roles.back, rear = b('rear');
  return Array.from({ length: RINGS }, (_, i) => {
    const a = new Vector3(0, ...pts[i]), c = new Vector3(0, ...pts[i + 1]), back = c.clone().sub(a).normalize(), v = i / (RINGS - 1);
    return { a, c, back, up: new Vector3(1, 0, 0).cross(back).normalize().multiplyScalar(back.z < 0 ? 1 : -1), w: W * lerp(0.98, 0.5 * rear, v), h: H * lerp(0.94, 0.48 * Math.min(1.1, rear), v) * [1, 1.1, 1.13, 1.06, 1, 1][i], bone: names[i] };
  });
}
/** A blade of the fan, from its root: how far out it is spread, degrees, how long, half as wide. */
interface Blade { x: number; way: number; long: number; w: number; bone: string }
const bladesOf = (k: Kit): Blade[] => { const f = k.b('fan'), w = Math.sqrt(k.b('rear')); return [{ x: 0, way: 0, long: 0.14 * f, w: 0.032 * w, bone: 'Abdomen6' }, { x: 0.018, way: 27, long: 0.175 * f, w: 0.043 * w, bone: 'LeftFan' }, { x: 0.03, way: 57, long: 0.175 * f, w: 0.045 * w, bone: 'LeftFan' }]; };
const A = (v: Vector3): V3 => [v.x, v.y, v.z];

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------
const clip = (label: string, kind: AnimalClip['kind'], length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** The claw it is proud of, and the other one. */
const pair = (p: APose): ['L' | 'R', 'L' | 'R'] => { const z = crawlerOf(p.skel).joints.arms!.size ?? [1, 1]; return z[1] > z[0] ? ['R', 'L'] : ['L', 'R']; };
const humped = (a: ClipContext) => a.body.arch ?? 1, clubbed = (a: ClipContext) => a.options.arms === 'clubs';
/** Its swimming legs, `at` in strokes: one pair after the other from behind, quicker back than forward. `much` in degrees. */
function row(p: APose, at: number, much: number, back = 0): void {
  for (let i = 1; i < RINGS; i++) { const v = at + i * 0.13, f = v - Math.floor(v), s = f < 0.38 ? -Math.cos((Math.PI * f) / 0.38) : Math.cos((Math.PI * (f - 0.38)) / 0.62); p.turn('Paddle' + i, s * much - 0.12 * much + back); }
}
/** The fan of its tail spread, degrees (under 0: shut). */
const spread = (p: APose, open: number): void => void p.both('Fan', 0, -open, 0);
/** Its walking legs folded away under its breast, `k` of the way. */
function tuck(p: APose, k: number, at = 0): void {
  for (const l of crawlerOf(p.skel).walk) { const n = +l.slice(1), s = l[0] === 'L' ? 0 : 0.5; point(p, l, k, { way: 84 - 11 * n, up: -13 - 3 * n + 4 * wave(at + n * 0.2 + s), far: 0.47 }); }
}
/** In the water: its tail stretched, its legs away, its feelers streaming back. `at` counts the strokes. */
function swim(p: APose, a: ClipContext, at: number, o: { k?: number; high?: number; nose?: number; beat?: number } = {}): void {
  const k = o.k ?? 1;
  p.y += (o.high ?? 0.9) * k;
  p.up += (o.nose ?? 3) * k;
  tail(p, { up: -4 * k, curl: 40 * humped(a) * k });
  tuck(p, k, at);
  feel(p, { out: -10 * k, up: -4 * k, curl: -8 * k, wave: 4 * k, at });
  lift(p, a.L, 'A', k, { up: 0.04, ahead: 0.06, out: -0.12 });
  row(p, at, (o.beat ?? 36) * k);
}
/** Sat up, its first legs in its lap, `k` of the way: on its own tail folded under it as a chair, or, where that chair would be higher than its legs are long, with the tail laid out behind it. */
function sit(p: APose, a: ClipContext, k: number): void {
  const out = (a.body.long ?? 1) > (a.body.legs ?? 1) || humped(a) < 0.5;
  tail(p, out ? { up: 24 * k, curl: 46 * humped(a) * k } : { up: -10 * k, curl: -(64 + 30 * (1 - Math.min(1, humped(a)))) * k });
  p.up += (out ? 30 : 40) * k;
  squat(p, a, k, true);
  p.shift('H', { ahead: 0.16 * k });
  for (const [s, d] of [['L', 0], ['R', 7]] as const) point(p, s + 1, k, { way: 64 + d, up: -34 - d, far: 0.62 }), point(p, s + 2, k, { way: 40 + d, up: -46, far: 0.66 });
  lift(p, a.L, 'A', k, { out: -0.22, up: -0.12, ahead: -0.12 });
}
const POP = 30, GUEST = 60, FROTH = 24;
const bubbles = (p: APose, u: number, k = 1): void => [0, 1, 2].forEach((i) => { const v = (u + i / 3) % 1; show(p, 'Bubble' + (i + 1), Math.max(0.5, FROTH * k * ramp(v, 0.02, 0.7) * (v < 0.92 ? 1 : 0))); });
/** One blow, `t` seconds from when it lands: out in a twentieth of a second, held, and folded away. */
function blow(p: APose, a: ClipContext, id: 'L' | 'R', t: number): number {
  const cock = hold(t, -0.42, -0.14, -0.05, -0.02), out = hold(t, -0.055, 0, 0.13, 0.42), clubs = clubbed(a);
  point(p, id + 'A', Math.max(cock, out), { way: lerp(58, 82, out), up: lerp(20, clubs ? 10 : 4, out), far: lerp(0.5, 0.97, out) });
  // (the club hangs from its wrist: it swings forward from there)
  wrist(p, clubs ? { up: -22 * cock + 96 * out, out: -6 * out } : { out: -8 * out }, id);
  claws(p, clubs ? 4 : 2, id);
  return out;
}
const OWN: Record<string, AnimalClip> = {
  Call: clip('Click and crackle', 'voice', 1.9, false, (p, t, _u, a) => {
    // three clicks and a roll of them, froth at its mouth
    const k = hold(t, 0, 0.26, 1.5, 1.85), at = [0.45, 0.72, 1.0, 1.1, 1.2, 1.3], c = (s: number) => at.reduce((m, x, i) => (i % 2 === s ? Math.max(m, hold(t, x - 0.11, x - 0.03, x - 0.02, x)) : m), 0), j = at.reduce((m, x) => m + hold(t, x - 0.015, x + 0.01, x + 0.02, x + 0.07), 0), [big, small] = pair(p);
    p.up += 10 * k;
    p.y += 0.08 * k - 0.05 * j;
    lift(p, a.L, 'A', k, { up: 0.42, out: 0.2, ahead: 0.12 });
    claws(p, 3 + 54 * c(0), big);
    claws(p, 3 + 54 * c(1), small);
    wrist(p, { up: 12 * k });
    jaws(p, 0.5 * k + 0.5 * j);
    feel(p, { up: 9 * k + 3 * j, out: 6 * k, curl: 6 * k });
    palps(p, { up: 14 * k - 10 * j });
    tail(p, { up: -6 * k, curl: -10 * k - 8 * j });
    spread(p, 12 * k);
    row(p, t * 1.6, 12 * k);
    if (t > 0.3 && t < 1.7) bubbles(p, (t - 0.3) / 0.7, 0.8);
    p.blink(0.45 * j);
  }, { marks: { call: 0.45 }, tempo: false }),
  Sit: clip('Sit on its tail', 'rest', 5, true, (p, t, u, a) => {
    breathe(p, u * 2);
    sit(p, a, 1);
    fidget(p, u, 3, 0.7);
    gaze(p, { left: 12 * wave(u), up: -14 + 3 * wave(u + 0.3), tilt: 6 * wave(u + 0.2) });
    row(p, u * 3, 5, -18);
    p.blink(blinks(t, 0.8, 2.7, 4.2));
  }),
  SitDown: clip('Sit down on its tail', 'rest', 1.1, false, (p, t, _u, a) => { const k = keys(t, [[0, 0], [0.75, 1.05], [1.1, 1]]); sit(p, a, k); gaze(p, { up: -14 * k + 3 * k * wave(0.3), tilt: 6 * k * wave(0.2) }); feel(p, { up: 8 * hold(t, 0, 0.4, 0.6, 1.1) }); row(p, 0, 5 * k, -18 * k); }, { into: 'Sit' }),
  StandUp: clip('Stand up from sitting', 'rest', 0.9, false, (p, t, _u, a) => { const k = keys(t, [[0, 1], [0.7, -0.04], [0.9, 0]]); sit(p, a, k); gaze(p, { up: -14 * k }); row(p, 0, 5 * k, -18 * k); }, { into: 'Idle' }),
  RowSwim: clip('Swim', 'move', 1.5, true, (p, t, u, a) => {
    // the wave goes through its swimming legs from behind; it rises a little on each
    swim(p, a, u * 3, { high: 0.95 + 0.05 * wave(u * 3), nose: 4 + 2 * wave(u), beat: 40 });
    p.roll += 2.5 * wave(u + 0.2);
    tail(p, { left: 4 * wave(u + 0.4) });
    spread(p, -10 + 3 * wave(u));
    gaze(p, { left: 5 * wave(u) }, 1);
    p.blink(blinks(t, 0.9));
  }, { speed: 0.5 }),
  FlickBack: clip('Shoot off backward', 'move', 1.7, false, (p, t, _u, a) => {
    // a clap of the tail under it, and it is gone the way it cannot see; a second one, and down (the game moves it, between the marks)
    const c = hold(t, 0, 0.16, 0.2, 0.3), clap = hold(t, 0.2, 0.28, 0.44, 0.7) + 0.85 * hold(t, 0.72, 0.8, 0.94, 1.24), v = clamp((t - 0.22) / 1.02, 0, 1), air = hold(t, 0.22, 0.32, 1.06, 1.26);
    tail(p, { up: 14 * c - 18 * clap, curl: 40 * humped(a) * (c + 0.6 * air) - (110 + 40 * humped(a)) * clap });
    p.z -= 0.9 * hold(t, 0.22, 0.75, 1.15, 1.65);
    p.y += -0.2 * c + 3.4 * v * (1 - v) - 0.18 * hold(t, 1.2, 1.32, 1.36, 1.6);
    p.up += 7 * c - 15 * hold(t, 0.22, 0.32, 0.5, 0.75) - 12 * hold(t, 0.74, 0.84, 1.0, 1.25);
    // everything it has trails ahead of it
    for (const l of crawlerOf(p.skel).walk) point(p, l, air, { way: 86 - 7 * +l.slice(1), up: -16 - 4 * +l.slice(1), far: 0.8 });
    for (const s of ['L', 'R']) point(p, s + 'A', air, { way: 84, up: 4, far: 0.96 });
    if (clubbed(a)) wrist(p, { up: 60 * air });
    feel(p, { up: -8 * air, out: -34 * air, curl: -26 * air });
    palps(p, { up: -10 * air });
    spread(p, 20 * c + 16 * air - 40 * clap);
    row(p, 0, 0, 26 * air);
    p.blink(0.85 * hold(t, 0.18, 0.26, 0.36, 0.55));
  }, { marks: { leap: 0.22, land: 1.24 }, tempo: false }),
  FeelAbout: clip('Feel its way about', 'tricks', 4.8, true, (p, t, u, a) => {
    // low in front; one feeler draws a circle over the ground while the other tries behind it, then the other way about
    const l = 0.5 + 0.5 * wave(u), r = 1 - l, find = hold(t, 3.1, 3.2, 3.9, 4.2);
    p.up -= 6;
    p.y -= 0.08;
    p.z += 0.08 * wave(u + 0.1);
    p.x += 0.1 * wave(u);
    breathe(p, u * 4, 0.6);
    feel(p, { up: -26 * l + 8 * r + 8 * wave(u * 4), out: -26 * l + 34 * r + 9 * wave(u * 4 + 0.25), curl: 14 * r - 6, wave: 7, at: u * 4 }, 'L');
    feel(p, { up: -26 * r + 8 * l + 8 * wave(u * 4 + 0.5), out: -26 * r + 34 * l + 9 * wave(u * 4 + 0.75), curl: 14 * l - 6, wave: 7, at: u * 4 + 0.4 }, 'R');
    // the small ones flick, twice and wait
    for (const [s, d] of [['L', 0], ['R', 0.11]] as const) palps(p, { up: 20 * [0.5, 0.75, 1.9, 2.15, 3.3, 3.55, 4.4].reduce((m, x) => Math.max(m, hold(t, x + d - 0.07, x + d, x + d + 0.01, x + d + 0.12)), 0) - 4 }, s);
    gaze(p, { left: 13 * wave(u) * (1 - find), up: -5, tilt: 6 * wave(u) }, 0.7);
    for (const [s, d] of [['L', 0], ['R', 0.5]] as const) lift(p, a.L, s + 'A', 1, { ahead: 0.05 + 0.08 * wave(u * 2 + d), up: -0.1 + 0.05 * wave(u * 4 + d), out: 0.05 }), claws(p, 6 + 12 * Math.max(0, wave(u * 6 + d)), s);
    p.shift('L1', { up: 0.4 * hold(t, 1.2, 1.32, 1.36, 1.5), ahead: 0.1 * hold(t, 1.2, 1.34, 3.4, 3.5) }).shift('R1', { up: 0.4 * hold(t, 3.4, 3.52, 3.56, 3.7) });
    tail(p, { left: 5 * wave(u + 0.3), up: 3 });
    row(p, u * 4, 9);
    p.blink(blinks(t, 0.6, 2.9, 4.3));
  }),
  Box: clip('Spar', 'fight', 2.4, true, (p, t, u, a) => {
    // up on its toes, weaving, its fists before its face; a jab, a jab, and one that is meant
    const [big, small] = pair(p), b = Math.abs(wave(u * 3)), jab = (at: number, w = 0.09) => hold(t, at - w, at, at + 0.03, at + 0.2), s = jab(0.6) + jab(1.0), g = jab(1.75, 0.13), side = big === 'L' ? 1 : -1;
    p.up += 13 - 5 * (s + g);
    p.y += 0.16 * b + 0.04;
    p.x += 0.12 * wave(u);
    p.z += 0.06 * s + 0.24 * g;
    p.roll += 4 * wave(u + 0.1);
    p.left += 5 * wave(u * 2) - 8 * side * s * 0.6 + 9 * side * g;
    for (const [id, k, d] of [[small, Math.min(1, s), 0], [big, g, 0.5]] as const) {
      point(p, id + 'A', 1, { way: lerp(64, 84, k), up: lerp(26, 8, k) + 6 * wave(u * 3 + d) * (1 - k), far: lerp(0.52, 0.97, k) });
      wrist(p, clubbed(a) ? { up: lerp(22, 92, k) } : { up: lerp(24, 0, k), out: lerp(-14, -6, k) }, id);
      claws(p, 2, id);
    }
    feel(p, { up: 10, out: 10, wave: 5, at: u * 3 });
    tail(p, { up: -6, curl: -10 - 16 * g, left: 6 * wave(u * 2) });
    spread(p, 8 + 10 * g);
    row(p, u * 3, 14);
    gaze(p, { up: -8 }, 0.4);
    p.blink(Math.max(0.2, 0.7 * hold(t, 1.7, 1.75, 1.8, 1.95)));
  }, { tempo: false, marks: { hit: 1.75 } }),
  Punch: clip('Punch', 'fight', 1.7, false, (p, t, _u, a) => {
    // takes aim with both eyes; one, and with the other one two: each lands before one has seen it start, and leaves a flash
    const [big, small] = pair(p), k = hold(t, 0, 0.3, 1.2, 1.6), one = blow(p, a, big, t - 0.56), two = blow(p, a, small, t - 0.98), g = big === 'L' ? 1 : -1, jolt = hold(t, 0.55, 0.58, 0.6, 0.78) + hold(t, 0.97, 1.0, 1.02, 1.22);
    p.up += 7 * k - 5 * (one + two) * 0.6;
    p.y -= 0.06 * k;
    p.z += -0.16 * hold(t, 0.15, 0.45, 0.5, 0.56) + 0.24 * (one + two) - 0.16 * jolt;
    p.left += -7 * g * one + 7 * g * two;
    gaze(p, { up: -6 * k }, 0.4);
    feel(p, { up: 9 * k - 8 * jolt, out: 16 * k, curl: -8 * jolt });
    tail(p, { up: -5 * k, curl: -12 * k - 14 * jolt });
    spread(p, 14 * k);
    row(p, t * 1.4, 10 * k);
    const f = hold(t, 0.545, 0.575, 0.6, 0.72), n = hold(t, 0.965, 0.995, 1.02, 1.14);
    if (f > 0) show(p, 'Pop', POP * f);
    if (n > 0) show(p, 'Pop2', POP * 1.15 * n);
    p.blink(0.6 * Math.max(hold(t, 0.56, 0.59, 0.62, 0.74), hold(t, 0.98, 1.01, 1.04, 1.16)));
  }, { marks: { hit: 0.56, second: 0.98 }, tempo: false }),
  SnapClaw: clip('Fire its claw', 'fight', 2.2, false, (p, t, _u, a) => {
    // it cocks the claw open, wider, and holds it, aiming; then it shuts, and the shot throws it back
    const [big, small] = pair(p), g = big === 'L' ? 1 : -1, aim = hold(t, 0.05, 0.5, 1.7, 2.15), open = keys(t, [[0.15, 3], [0.62, 52], [0.8, 50], [1.02, 66], [1.18, 66], [1.215, 0], [2.2, 3]]), kick = keys(t, [[1.2, 0], [1.28, 1], [1.45, 0.62], [1.95, 0]]), shake = hold(t, 0.85, 1, 1.15, 1.2) * wave(t * 13);
    p.up += 9 * aim + 11 * kick;
    p.y += 0.05 * aim + 0.12 * kick;
    p.z -= 0.62 * kick;
    p.left -= 7 * g * aim;
    point(p, big + 'A', aim, { way: 76, up: lerp(6, 30, kick) + 0.7 * shake, far: lerp(0.92, 0.74, kick) });
    wrist(p, { up: 14 * kick - 4 * aim, out: -8 * aim }, big);
    claws(p, open, big);
    lift(p, a.L, small + 'A', aim, { up: 0.2, out: 0.15 });
    claws(p, 4 + 18 * aim, small);
    gaze(p, { left: 5 * g * aim, up: -10 * aim }, 0.5);
    feel(p, { up: 6 * aim - 20 * kick, out: 20 * aim, curl: -20 * kick });
    palps(p, { up: 14 * aim });
    tail(p, { up: -5 * aim - 10 * kick, curl: -14 * aim - 30 * kick });
    spread(p, 10 * aim + 12 * kick);
    row(p, t * 1.3, 9 * aim, 24 * kick);
    const f = hold(t, 1.2, 1.25, 1.3, 1.55);
    if (f > 0) show(p, 'Pop', POP * 1.5 * f);
    p.blink(Math.max(blinks(t, 0.3), 0.35 * hold(t, 0.8, 0.95, 1.18, 1.2), 0.95 * hold(t, 1.2, 1.24, 1.36, 1.6)));
  }, { marks: { cock: 0.62, snap: 1.21 }, tempo: false }),
  CleanCustomer: clip('Clean a customer', 'tricks', 4.8, true, (p, t, u, a) => {
    // it rocks from side to side, as the sign over the door, and picks: a scale, a tooth, behind the gill
    const rock = wave(u * 2), [big] = pair(p);
    p.roll += 6 * rock;
    p.x += 0.16 * wave(u * 2 + 0.08);
    p.up += 9 + 2 * wave(u * 4);
    p.y += 0.06 + 0.05 * wave(u * 4 + 0.2);
    p.z += 0.05 * wave(u * 2 + 0.25);
    breathe(p, u * 4, 0.5);
    for (const [s, d] of [['L', 0], ['R', 0.5]] as const) {
      // out to the fish, a tug, and to its own mouth with it
      const v = (u * 4 + d) % 1, reach = hold(v, 0.0, 0.25, 0.45, 0.68), tug = hold(v, 0.28, 0.34, 0.38, 0.46), m = crawlerOf(p.skel).mouth;
      point(p, s + 'A', 1, { way: 80 + 5 * wave(u * 2 + d), up: 12 + 9 * wave(u + d) - 3 * tug, far: lerp(0.6, 0.97, reach) - 0.08 * tug });
      bring(p, s + 'A', hold(v, 0.6, 0.78, 0.9, 1), [0.045, m[1] + 0.02, m[2] + 0.11]);
      wrist(p, { out: -30 * hold(v, 0.6, 0.78, 0.9, 1), up: 6 * reach }, s);
      claws(p, 3 + 22 * hold(v, 0.1, 0.22, 0.26, 0.32), s);
    }
    jaws(p, 0.25 + 0.2 * wave(u * 12));
    feel(p, { up: -10 + 7 * wave(u * 4), out: -16 + 5 * wave(u * 2), curl: -10, wave: 6, at: u * 4 }, 'L');
    feel(p, { up: -10 + 7 * wave(u * 4 + 0.4), out: -16 - 5 * wave(u * 2), curl: -10, wave: 6, at: u * 4 + 0.5 }, 'R');
    palps(p, { up: 8 * wave(u * 8) });
    gaze(p, { left: 7 * wave(u + 0.1), up: 4 }, 1);
    tail(p, { left: -6 * rock, up: 2 });
    spread(p, 8);
    row(p, u * 4, 10);
    // the fish holds still, more or less, and opens wide
    show(p, 'Guest', GUEST);
    p.turn('Guest', 2 * wave(u * 2 + 0.3), 3 * wave(u + 0.2), 4 * wave(u + 0.5));
    const gape = 1 + 0.34 * hold(t, 0.6, 1.1, 2.6, 3.1) + 0.05 * wave(u * 4);
    p.scales.set('GuestMouth', [gape, gape, 1]);
    p.turn('GuestMouth', 0.3);
    p.blink(blinks(t, 1.35, 3.6));
    void big;
  }, { tempo: false }),
};
/** What a kind does by itself. */
const MANTIS = alive({
  Call: clip('Rumble', 'voice', 2.2, false, (p, t, _u, a) => {
    // deep, out of its shield: two long ones and a short, the whole of it humming
    const k = hold(t, 0, 0.3, 1.8, 2.15), hum = hold(t, 0.35, 0.42, 0.85, 0.95) + hold(t, 1.05, 1.12, 1.4, 1.5) + hold(t, 1.58, 1.62, 1.72, 1.78), b = hum * wave(t * 14);
    p.up += 13 * k;
    p.y += 0.06 * k + 0.012 * b;
    p.x += 0.012 * b;
    tail(p, { up: 6 * k, curl: 24 * k + 1.5 * b });
    spread(p, 18 * k + 4 * b);
    lift(p, a.L, 'A', k, { up: 0.16, out: 0.18, ahead: 0.04 });
    wrist(p, { out: 10 * k, up: 6 * k });
    feel(p, { up: 12 * k + 2 * b, out: 14 * k });
    palps(p, { up: 16 * k });
    jaws(p, 0.3 * k + 0.15 * b);
    for (const [n, g] of [['Left', 1], ['Right', -1]] as const) p.turn(n + 'Stalk', 0, 0, -10 * k * g);
    row(p, t * 1.4, 12 * k);
    p.blink(0.3 * hum);
  }, { marks: { call: 0.38 }, tempo: false }),
  RollEyes: clip('Look two ways at once', 'tricks', 4, true, (p, t, u, a) => {
    // each eye goes where it likes; for a moment both look at the same thing, and it does not like that
    const j = (k: [number, number][]) => { let v = k[0][1]; for (let i = 1; i < k.length; i++) v = lerp(v, k[i][1], ramp(t, k[i][0], k[i][0] + 0.12)); return v; };
    p.turn('LeftStalk', j([[0, 0], [0.4, -26], [1.1, 14], [2.3, 0], [3.0, 20], [3.7, 0]]), j([[0, 0], [0.4, 22], [1.1, 38], [2.3, -14], [3.0, 10], [3.7, 0]]), j([[0, 0], [0.7, 24], [1.5, -18], [2.3, 0], [3.2, 16], [3.75, 0]]));
    p.turn('RightStalk', j([[0, 0], [0.75, 20], [1.6, -22], [2.35, 0], [2.9, -20], [3.65, 0]]), j([[0, 0], [0.75, -30], [1.6, 6], [2.35, 14], [2.9, -34], [3.65, 0]]), j([[0, 0], [0.3, -20], [1.3, 22], [2.35, 0], [3.1, -20], [3.7, 0]]));
    breathe(p, u * 3);
    fidget(p, u, 3, 0.6);
    p.up += 6;
    p.head({ tilt: 9 * hold(t, 2.4, 2.6, 2.85, 3.0) });
    lift(p, a.L, 'A', 1, { out: 0.05 + 0.03 * wave(u * 2), up: 0.03 * wave(u * 2 + 0.2) });
    spread(p, 6 + 5 * wave(u));
    row(p, u * 4, 9);
    p.blink(blinks(t, 2.7, 3.55));
  }, { tempo: false }),
});
const BOXER = alive({
  Cheer: clip('Cheer with its anemones', 'tricks', 2.4, true, (p, t, u, a) => {
    // up left, up right, both, and a shake: go, team
    const l = hold(t, 0.02, 0.16, 0.42, 0.56) + hold(t, 1.2, 1.36, 2.1, 2.36), r = hold(t, 0.6, 0.74, 1.0, 1.14) + hold(t, 1.2, 1.36, 2.1, 2.36), sh = hold(t, 1.4, 1.5, 2.0, 2.1) * wave(t * 5), b = Math.abs(wave(u * 4));
    p.y += 0.24 * b;
    p.up += 13;
    p.roll += -7 * (l - r);
    p.x += 0.12 * (l - r);
    for (const [s, k, g] of [['L', l, 1], ['R', r, -1]] as const) point(p, s + 'A', 1, { way: lerp(46, 34, k) + 9 * sh * g, up: lerp(8, 62, k) + 8 * sh, far: lerp(0.62, 0.97, k) }), wrist(p, { up: 10 * k + 14 * sh, out: 12 * k }, s), claws(p, 16, s);
    feel(p, { up: 10, out: 6, curl: 8, wave: 8, at: u * 4 });
    tail(p, { left: 9 * (l - r), up: 4, curl: -6 * b });
    spread(p, 12);
    row(p, u * 4, 16);
    gaze(p, { up: 4, left: 8 * (l - r), tilt: 6 * (l - r) });
    p.blink(0.2);
  }, { tempo: false }),
});
/** Krill never stands about: it hangs in the water, rowing, and goes everywhere so. */
const hangs = (label: string, kind: AnimalClip['kind'], length: number, strokes: number, o: { high?: number; nose?: number; beat?: number; bank?: number; look?: [number, number]; speed?: number }): AnimalClip => clip(label, kind, length, true, (p, t, u, a) => {
  swim(p, a, (o.speed ?? 0) < 0 ? -u * strokes : u * strokes, { high: (o.high ?? 0.7) + 0.14 * wave(u) + 0.03 * wave(u * strokes), nose: (o.nose ?? 9) + 3 * wave(u + 0.2), beat: o.beat ?? 30 });
  const [side, up] = o.look ?? [0, 0];
  p.roll += (o.bank ?? 0) + 3 * wave(u + 0.25);
  gaze(p, { left: side, up }, 0.8);
  tail(p, { left: 4 * wave(u + 0.1) - (o.bank ?? 0) * 0.7 });
  spread(p, 3 * wave(u * 2));
  palps(p, { up: 6 * wave(u * 2) });
  p.blink(blinks(t, length * 0.4, length * 0.85));
}, o.speed !== undefined ? { speed: o.speed } : {});
const KRILL = alive({
  Idle: hangs('Hang in the water', 'stand', 4, 6, {}),
  LookAround: clip('Look about', 'stand', 5, true, (p, t, u, a) => { swim(p, a, u * 8, { high: 0.75 + 0.12 * wave(u), nose: 10, beat: 28 }); const l = 34 * hold(t, 0.4, 0.6, 1.8, 2) - 34 * hold(t, 2.5, 2.7, 3.9, 4.2); gaze(p, { left: l, up: 6 * wave(u * 2) }, 0.6); p.roll -= l * 0.2; tail(p, { left: -l * 0.3 }); p.blink(blinks(t, 0.5, 2.6, 4.4)); }),
  Alert: clip('Stop and listen', 'stand', 3, true, (p, t, u, a) => { swim(p, a, u * 8, { high: 0.95, nose: 16, beat: 14 }); feel(p, { up: 16, out: 26 + 6 * wave(u * 2), curl: 14 }); spread(p, 14); p.blink(blinks(t, 2.2)); }),
  Walk: hangs('Swim along', 'move', 1.6, 3, { high: 0.8, nose: 3, beat: 36, speed: 0.3 }),
  Run: hangs('Swim as fast as it can', 'move', 1, 3, { high: 0.9, nose: -2, beat: 46, speed: 0.8 }),
  Sneak: hangs('Drift nearer', 'move', 3, 3, { high: 0.45, nose: 0, beat: 16, speed: 0.1 }),
  WalkBack: hangs('Row backward', 'move', 1.6, 3, { high: 0.8, nose: 12, beat: 26, speed: -0.2 }),
  TurnLeft: hangs('Turn, left', 'move', 1.5, 3, { bank: -13, look: [22, 0] }),
  TurnRight: hangs('Turn, right', 'move', 1.5, 3, { bank: 13, look: [-22, 0] }),
  SideLeft: hangs('Sidle, left', 'move', 1.5, 3, { bank: -7, look: [10, 0] }),
  SideRight: hangs('Sidle, right', 'move', 1.5, 3, { bank: 7, look: [-10, 0] }),
  Swarm: clip('Swarm', 'tricks', 3, true, (p, t, u, a) => {
    // round and round with four hundred others: up, over and down again
    swim(p, a, u * 9, { high: 1.5 + 0.55 * wave(u), nose: 26 * wave(u + 0.25), beat: 42 });
    p.x += 0.55 * wave(u * 2);
    p.roll += 22 * wave(u * 2 + 0.2);
    p.left += 16 * wave(u * 2 + 0.25);
    tail(p, { left: 10 * wave(u * 2 + 0.1), curl: 8 * wave(u) });
    spread(p, 8 * wave(u * 3));
    p.blink(blinks(t, 1.2, 2.6));
  }, { tempo: false }),
});
// What the plan's clips get on top: its tail gives way under it when it lies, its swimming legs fan, the fan of the tail goes with its mood.
const FLAT: Record<string, (t: number) => number> = { LieDown: (t) => ramp(t, 0.1, 1.0), Lie: () => 1, FallAsleep: () => 1, Sleep: () => 1, GetUp: (t) => 1 - ramp(t, 0.1, 0.9), Scared: () => 0.6 }, OARS: Record<string, number> = { Stand: 0, Dead: 0, Die: 5, Sleep: 3, FallAsleep: 4, Lie: 5, LieDown: 6, GetUp: 6, Walk: 13, WalkBack: 13, Run: 22, Sneak: 7, Jump: 24, Happy: 16, Scared: 6, Alert: 5, Attack: 18 }, FAN: Record<string, number> = { Alert: 10, Happy: 13, Threaten: 18, Scared: -14, Sleep: -8, Jump: 12, Attack: 12 };
const plans: Record<string, AnimalClip> = Object.fromEntries(Object.entries(CRAWLER).filter(([n]) => !(n in OWN)).map(([name, c]) => [name, { ...c, fn: (p, t, u, a) => {
  const flat = FLAT[name]?.(t) ?? 0;
  if (flat) tail(p, { curl: 32 * humped(a) * flat });
  c.fn(p, t, u, a);
  const much = OARS[name] ?? 8, n = Math.max(1, Math.round(a.length / 1.3)), k = c.loop ? 1 : hold(u, 0, 0.2, 0.8, 1);
  if (much) row(p, u * n, much, name === 'Jump' ? 14 * k : 0);
  if (FAN[name]) spread(p, FAN[name] * k);
} } satisfies AnimalClip]));

const basis = (x: Vector3, y: Vector3, z: Vector3, at: Vector3): Matrix4 => new Matrix4().makeBasis(x, y, z).setPosition(at);
// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
const loop = (n: number, at: (a: number) => Vector3): Vector3[] => Array.from({ length: n }, (_, i) => at((i / n) * TAU));
const WEAR: WearDef[] = [
  {
    id: 'shrimp-tankhelmet',
    label: 'Tank driver\'s helmet',
    about: 'Padded leather with goggles and earphones. It has never seen a tank. It has been in one, with gravel and a plastic castle.',
    slot: 'head',
    channels: { leather: { kind: 'leather', color: '#6d4a2c' }, pad: { kind: 'leather', color: '#8a6038' }, strap: { kind: 'leather', color: '#3b2a1e' }, rubber: { kind: 'rubber', color: '#2b2a2e' }, brass: { kind: 'metal', color: '#c9a24a' }, lens: { kind: 'glass', color: '#8ccfe0', opacity: 0.45 } },
    build(k) {
      const a = k.need('hat'), r = Math.min(a.r * 0.98, 0.1), s = k.on(a.bone), m = k.stand('hat', { up: -r * 0.34, tilt: -3 }), P = (x: number, y: number, z: number) => new Vector3(x * r, y * r, z * r).applyMatrix4(m), dir = (x: number, y: number, z: number) => new Vector3(x, y, z).transformDirection(m), dome = (x: number, q: number, o = 0) => { const c = Math.sqrt(Math.max(0, 1 - x * x)); return P(x * (0.9 + o), Math.cos(q) * c * (0.86 + o), Math.sin(q) * c * (1.12 + o)); };
      ball(k.sink('leather'), m.clone().multiply(new Matrix4().makeScale(r * 0.9, r * 0.86, r * 1.12)), s, { rows: 12, cols: 20 });
      // rolls of padding from front to back, stitched, one across the forehead, a rim round it
      for (const x of [-0.56, -0.29, 0, 0.29, 0.56]) k.cord('pad', Array.from({ length: 13 }, (_, i) => dome(x, lerp(-1.36, 0.98, i / 12), 0.035)), (f) => { const w = Math.min(1, 5 * f, 5 * (1 - f)); return [r * 0.115 * (0.6 + 0.4 * w), r * 0.075 * (0.4 + 0.6 * w)]; }, s, { cols: 7, up: dir(0, 1, 0) });
      k.cord('pad', Array.from({ length: 11 }, (_, i) => { const q = lerp(-1.3, 1.3, i / 10); return P(Math.sin(q) * 0.94, 0.3 + 0.16 * Math.cos(q), Math.cos(q) * 1.13); }), [r * 0.13, r * 0.12], s, { cols: 8 });
      k.cord('strap', loop(26, (q) => P(Math.sin(q) * 0.95, 0.14 + 0.07 * Math.cos(q), Math.cos(q) * 1.17)), r * 0.05, s, { closed: true, caps: false, cols: 6 });
      // the goggles pushed up on it: two glasses in rubber, a band all round
      const gp = (x: number, u: number, o = 0) => dome(0, 0.7 + u, o).add(dir(x, 0, 0).multiplyScalar(r)), gn = dir(0, Math.cos(0.72), Math.sin(0.72) * 1.05);
      k.cord('strap', Array.from({ length: 15 }, (_, i) => { const q = lerp(0.42, TAU - 0.42, i / 14); return P(Math.sin(q) * 0.99, 0.62 + 0.0 * Math.cos(q) - 0.16 * (1 - Math.cos(q)), Math.cos(q) * 0.99); }), [r * 0.022, r * 0.075], s, { cols: 6, up: dir(0, 1, 0) });
      for (const g of [1, -1]) {
        const c = gp(0.36 * g, 0, 0.13), x = dir(1, 0, 0), y = new Vector3().crossVectors(gn, x).normalize(), at = (q: number, w: number, o = 0) => c.clone().addScaledVector(x, Math.cos(q) * w * r).addScaledVector(y, Math.sin(q) * w * r * 0.82).addScaledVector(gn, o * r);
        k.cord('rubber', loop(18, (q) => at(q, 0.3, 0)), r * 0.085, s, { closed: true, caps: false, cols: 7 });
        k.cord('brass', loop(18, (q) => at(q, 0.27, 0.075)), r * 0.035, s, { closed: true, caps: false, cols: 6 });
        sheet(k.sink('lens'), 3, 16, (u, v, out) => { out.copy(at(u * TAU, 0.26 * v, 0.1 - 0.05 * v * v)); }, () => s, gn, true);
      }
      k.cord('rubber', [gp(-0.1, 0, 0.17), gp(0, 0, 0.18), gp(0.1, 0, 0.17)], r * 0.05, s, { cols: 6 });
      // an earphone on either side, wired up over the back, and the strap under the chin
      for (const g of [1, -1]) {
        const e = new Matrix4().makeBasis(dir(0, 0, 1), dir(g, 0, 0), dir(0, g, 0)).setPosition(P(0.82 * g, 0.06, -0.08));
        lathe(k.sink('strap'), [[r * 0.42, -r * 0.1], [r * 0.43, r * 0.1], [r * 0.36, r * 0.2], [r * 0.0005, r * 0.21]], e, s, { cols: 18 });
        lathe(k.sink('brass'), [[r * 0.24, r * 0.17], [r * 0.25, r * 0.25], [r * 0.19, r * 0.29], [r * 0.0005, r * 0.29]], e, s, { cols: 14 });
        k.cord('rubber', [P(1.04 * g, 0.0, -0.25), P(1.02 * g, 0.1, -0.7), P(0.6 * g, 0.42, -1.12), P(0.12 * g, 0.5, -1.24)], r * 0.032, s, { cols: 5 });
      }
      k.strap('strap', [0, k.j('Body')[1], a.at.z - r * 0.08], [0, 0, 1], { wide: r * 0.15, thick: r * 0.07, off: 0.001 });
    },
  },
  {
    id: 'shrimp-lemon',
    label: 'Slice of lemon',
    about: 'With a paper parasol, a cherry and two leaves of mint. It was in the glass when the glass was tipped into the harbour, and it suits it.',
    slot: 'head',
    channels: { rind: { kind: 'plastic', color: '#f4c91f' }, pith: { kind: 'plastic', color: '#fdf6d8' }, flesh: { kind: 'plastic', color: '#fbdf55' }, paper: { kind: 'cloth', color: '#e8486a' }, paper2: { kind: 'cloth', color: '#fdf1dc' }, stick: { kind: 'leather', color: '#c99f63' }, mint: { kind: 'plastic', color: '#4fa558' }, cherry: { kind: 'plastic', color: '#c51f33' } },
    build(k) {
      const a = k.need('hat'), r = Math.min(a.r * 1.28, 0.125), s = k.on(a.bone), m = k.stand('hat', { up: r * 0.09, ahead: -r * 0.05, tilt: -12 }).multiply(new Matrix4().makeRotationZ(0.2)), P = (x: number, y: number, z: number) => new Vector3(x * r, y * r, z * r).applyMatrix4(m), dir = (x: number, y: number, z: number) => new Vector3(x, y, z).transformDirection(m), t = 0.095;
      // the rind, the white under it, and nine wedges on either face, each a cushion with drops in it
      lathe(k.sink('rind'), [[r * 0.93, -r * t], [r * 0.99, -r * t * 0.6], [r, r * t * 0.6], [r * 0.93, r * t]], m, s, { cols: 36 });
      for (const g of [1, -1]) sheet(k.sink('pith'), 3, 36, (u, v, out) => { out.copy(P(Math.cos(u * TAU) * 0.94 * v, g * t * (1 - 0.12 * v), Math.sin(u * TAU) * 0.94 * v)); }, () => s, dir(0, g, 0), true);
      for (const g of [1, -1]) for (let i = 0; i < 9; i++) sheet(k.sink('flesh'), 5, 8, (u, v, out) => { const w = (i + 0.5) / 9 * TAU, h = Math.sin(Math.PI * clamp(u, 0, 1)) * Math.sin(Math.PI * clamp(v * 0.94 + 0.03, 0, 1)), d = lerp(0.12, 0.8, v), q = w + (u - 0.5) * lerp(0.2, 0.6, Math.sqrt(v)); out.copy(P(Math.cos(q) * d, g * (t * 0.86 + 0.045 * Math.sqrt(h)), Math.sin(q) * d)); }, () => s, dir(0, g, 0));
      // the parasol, stuck through it and leaning
      const up = dir(-0.36, 1, -0.3), root = P(0.26, 0, -0.1), top = root.clone().addScaledVector(up, r * 1.3), x = dir(1, 0, 0).addScaledVector(up, -dir(1, 0, 0).dot(up)).normalize(), z = new Vector3().crossVectors(x, up), can = (q: number, v: number, o = 0) => { const fold = 0.5 + 0.5 * Math.cos(q * 10), d = r * 0.78 * v * (1 - 0.05 * fold * v); return top.clone().addScaledVector(x, Math.cos(q) * d).addScaledVector(z, Math.sin(q) * d).addScaledVector(up, r * (-0.42 * v ** 1.25 + 0.035 * fold * v + o)); };
      k.cord('stick', [root.clone().addScaledVector(up, -r * 0.22), top.clone().addScaledVector(up, r * 0.13)], r * 0.024, s, { cols: 6 });
      k.bead('stick', top.clone().addScaledVector(up, r * 0.05), r * 0.05, s, { rows: 5, cols: 8 });
      for (let i = 0; i < 10; i++) for (const g of [1, -1]) sheet(k.sink(i % 2 ? 'paper' : 'paper2'), 5, 4, (u, v, out) => { out.copy(can(((i + u) / 10) * TAU, v, 0.006 * g)); }, () => s, up.clone().multiplyScalar(g));
      k.cord('paper', loop(40, (q) => can(q, 1)), r * 0.014, s, { closed: true, caps: false, cols: 5 });
      for (let i = 0; i < 5; i++) k.cord('stick', [can((i / 5) * TAU + 0.31, 0.72, -0.03), root.clone().addScaledVector(up, r * 0.86)], r * 0.011, s, { cols: 4 });
      const c = P(-0.38, 0.27, 0.24);
      k.bead('cherry', c, [r * 0.19, r * 0.18, r * 0.19], s, { rows: 9, cols: 13 });
      k.bead('glint', c.clone().addScaledVector(dir(0.3, 0.7, 0.55).normalize(), r * 0.17), [r * 0.05, r * 0.035, r * 0.04], s, { rows: 4, cols: 7 });
      k.cord('mint', [c.clone().addScaledVector(dir(0, 1, 0), r * 0.16), P(-0.42, 0.62, 0.2), P(-0.26, 0.82, 0.12)], r * 0.018, s, { cols: 5 });
      for (const [w, l] of [[2.5, 0.42], [3.35, 0.36]]) { const d = dir(Math.cos(w), 0.34, Math.sin(w)), n = dir(-Math.cos(w) * 0.34, 1, -Math.sin(w) * 0.34), sd = new Vector3().crossVectors(n, d).normalize(), o = P(-0.4, 0.14, 0.2); for (const g of [1, -1]) sheet(k.sink('mint'), 8, 6, (u, v, out) => { const e = (u - 0.5) * 2, b = Math.sin(Math.PI * v ** 0.8) * 0.17 * (1 + 0.07 * Math.sin(v * 40)); out.copy(o).addScaledVector(d, v * l * r).addScaledVector(sd, e * b * r).addScaledVector(n, r * (0.06 * Math.abs(e) * Math.sin(Math.PI * v) - 0.1 * v * v + 0.008 * g)); }, () => s, n.clone().multiplyScalar(g)); }
    },
  },
  {
    id: 'shrimp-pearls',
    label: 'Three rows of pearls',
    about: 'A present from an oyster, who says there was nothing to it. The clasp is a small gold shell.',
    slot: 'neck',
    channels: { pearl: { kind: 'plastic', color: '#fbf4ea' }, shine: { kind: 'glow', color: '#ffffff', ink: false }, gold: { kind: 'metal', color: '#e2b23c' } },
    build(k) {
      const a = k.need('neck'), y = k.j('Body')[1], { W } = shapeOf(k.traits), R = clamp(W * 0.135, 0.0085, 0.0125);
      // each row a little further forward and lower than the one before it, its pearls growing towards the middle
      for (const [n, d] of [0, 1, 2].entries()) {
        const ring = k.ring([a.at.x, y, a.at.z + (d - 1) * R * 2.15], a.ahead, 96, R * 0.62), at = (f: number) => { const q = (((f % 1) + 1) % 1) * ring.length, i = Math.floor(q), v = q - i, b = ring[(i + 1) % ring.length]; return ring[i % ring.length].p.clone().lerp(b.p, v); };
        let long = 0;
        for (let i = 0; i < ring.length; i++) long += ring[i].p.distanceTo(ring[(i + 1) % ring.length].p);
        const count = Math.max(12, Math.floor(long / (R * 1.86)));
        for (let i = 0; i < count; i++) { const p = at((i + (n % 2) * 0.5) / count), big = 0.86 + 0.22 * (1 - clamp((p.y - y) / 0.1, -1, 1)) * 0.5, skin = k.trunkAt(p); k.bead('pearl', p, R * big, skin, { rows: 7, cols: 10 }); if (p.y > y - 0.02) k.bead('shine', p.clone().add(new Vector3(0.28 * Math.sign(p.x || 1), 0.7, 0.62).normalize().multiplyScalar(R * big * 0.88)), R * 0.27, skin, { rows: 4, cols: 6 }); }
      }
      // the clasp on its back: a fan of gold with ribs
      const top = { p: k.flesh.hit([0, y, a.at.z], [0, 1, 0], 1, true) ?? new Vector3(0, y + 0.1, a.at.z), n: new Vector3(0, 1, 0) }, skin = k.trunkAt(top.p), z = new Vector3(0, 0, 1).addScaledVector(top.n, -top.n.z).normalize(), x = new Vector3().crossVectors(top.n, z).normalize(), c = top.p.clone().addScaledVector(top.n, R * 1.5).addScaledVector(z, -R * 2.6);
      for (const g of [1, -1]) sheet(k.sink('gold'), 6, 24, (u, v, out) => { const w = (u - 0.5) * 2.2, d = R * 6 * v * (1 + 0.05 * Math.cos(w * 11) * v); out.copy(c).addScaledVector(z, Math.cos(w) * d).addScaledVector(x, Math.sin(w) * d).addScaledVector(top.n, R * ((1.3 * Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.06)) + 0.16 * Math.cos(w * 11) * v) * (g > 0 ? 1 : 0.1) - 0.2)); }, () => skin, top.n.clone().multiplyScalar(g));
      k.bead('gold', c, R * 0.8, skin, { rows: 6, cols: 9 });
    },
  },
  {
    id: 'shrimp-apron',
    label: 'Barber\'s apron',
    about: 'Worn on the back, because the front is full of legs. Comb and scissors on one side, a toothbrush on the other, for the bigger customers.',
    slot: 'body',
    channels: { cloth: { kind: 'cloth', color: '#f6f1e6' }, red: { kind: 'cloth', color: '#cf3340' }, blue: { kind: 'cloth', color: '#2f5fa8' }, pocket: { kind: 'cloth', color: '#e9e1d0' }, comb: { kind: 'plastic', color: '#c9793a' }, steel: { kind: 'metal', color: '#cfd5da' }, handle: { kind: 'plastic', color: '#3f9f9a' }, bristle: { kind: 'plastic', color: '#f4fbff' } },
    build(k) {
      const { W, H, zb, zf } = shapeOf(k.traits), y = k.j('Body')[1], z0 = zb + 0.03, z1 = lerp(zb, zf, 0.6), low = y - H * 0.34, long = z1 - z0;
      const inside = (p: Vector3, part: string) => (part === 'shell' ? Math.min(p.z - z0, z1 - p.z, p.y - low - 0.035 * clamp((Math.abs((p.z - (z0 + z1) / 2) / (long / 2)) - 0.72) / 0.28, 0, 1) ** 2) : -1);
      // white cloth with a hem of red, and the stripes of the trade at both its ends
      k.shell('cloth', 0.0085, inside, { even: 1, hem: 'red', edge: [0.0052, 0.0042] });
      const side = (s: number, h: number, z: number, off = 0) => { const from = new Vector3(0, h, z), p = k.flesh.hit(from, [s, 0, 0], 1, true) ?? from.clone().add(new Vector3(s * W, 0, 0)), n = k.flesh.normal(p.x, p.y, p.z, new Vector3()); return { p: p.addScaledVector(n, off), n }; };
      const mid = lerp(z0, z1, 0.5), pw = long * 0.27, pb = y - H * 0.2, pt = y + H * 0.36;
      for (const s of [1, -1]) {
        // a pocket on either flank, its mouth turned over in red and standing off a little
        const grid = Array.from({ length: 7 }, (_, i) => Array.from({ length: 8 }, (_v, j) => side(s, lerp(pb, pt, i / 6) - (i === 0 ? 0.004 * Math.abs(j / 3.5 - 1) ** 2 * -2 : 0), mid + (j / 3.5 - 1) * pw * s, 0.0115 + 0.007 * (i / 6) ** 2 * (1 - (j / 3.5 - 1) ** 2)).p)), skin = k.on('Body');
        k.cloth('pocket', grid, { off: 0, thick: 0.004, hem: 'pocket', skin: () => skin });
        k.cord('red', grid[6].map((p) => p.clone()), [0.0042, 0.0075], skin, { cols: 6, up: new Vector3(s, 0, 0) });
        for (const e of [0, 7]) k.cord('blue', [1, 2, 3, 4, 5].map((i) => grid[i][e].clone().lerp(grid[i][e ? 6 : 1], 0.35).add(new Vector3(0.004 * s, 0, 0))), 0.0016, skin, { cols: 4 });
        const o = side(s, pt, mid, 0.0125), out = (dz: number, up: number, q = 0) => o.p.clone().add(new Vector3(s * (q + 0.002 - 0.1 * up), up, dz * s));
        if (s > 0) {
          // the comb, and the scissors by their rings
          const lean = 0.18, C = (u: number, v: number, q = 0) => out(-0.019 + v * 0.026 - u * lean * 0.08, -0.006 + u * 0.086, q);
          k.cord('comb', [C(0, 0), C(0.5, 0), C(1, 0)], [0.0036, 0.006], skin, { cols: 6, up: new Vector3(0, 0, 1) });
          for (let i = 0; i < 15; i++) k.cord('comb', [C(0.1 + i * 0.062, 0.1), C(0.1 + i * 0.062, i % 14 ? 0.95 : 1.0)], [0.0022, i % 14 ? 0.0013 : 0.0026], skin, { cols: 4 });
          for (const g of [1, -1]) { const c = out(-0.034 + 0.0135 * g * -1 - 0.008, 0.058 + 0.007 * g, 0.004); k.cord('steel', loop(12, (q) => c.clone().add(new Vector3(0, Math.sin(q) * 0.0145, Math.cos(q) * 0.0115))), 0.0034, skin, { closed: true, caps: false, cols: 6 }); k.cord('steel', [c.clone().add(new Vector3(0, -0.014, 0)), out(-0.038, 0.014, 0.004), out(-0.036 + 0.003 * g, -0.005, 0.002)], [0.0024, 0.0042], skin, { cols: 5 }); }
          k.bead('steel', out(-0.038, 0.016, 0.0065), 0.0038, skin, { rows: 5, cols: 7 });
        } else {
          // the toothbrush, bristles up, with a stripe of paste
          const B = (u: number, q = 0, v = 0) => out(0.006 - 0.028 * u + v, -0.006 + u * 0.115, q), head = [B(0.74), B(0.88), B(1.02)];
          k.cord('handle', [B(0), B(0.3), B(0.55), B(0.68), B(0.74), B(1.03)], (f) => (f < 0.5 ? [0.0042, 0.0068] : f < 0.7 ? [0.0034, 0.0042] : [0.0036, 0.0078]), skin, { cols: 7, up: new Vector3(0, 0, 1) });
          for (let i = 0; i < 6; i++) for (const e of [-1, 1]) k.cord('bristle', [B(0.78 + i * 0.046, 0.002, 0.0036 * e), B(0.78 + i * 0.046, 0.019, 0.0042 * e)], [0.0031, 0.0037], skin, { cols: 5 });
          k.cord('red', [B(0.79, 0.021), B(0.9, 0.023), B(1.0, 0.021)], [0.0032, 0.0028], skin, { cols: 6 });
          void head;
        }
      }
      // tied under its breast, with a bow on top
      for (const z of [z0 + long * 0.17, z1 - long * 0.12]) k.strap('red', [0, y, z], [0, 0, 1], { wide: 0.0125, thick: 0.004, off: 0.0105 });
      for (const z of [z0 + long * 0.17 + 0.0155, z1 - long * 0.12 - 0.0155]) k.strap('blue', [0, y, z], [0, 0, 1], { wide: 0.0085, thick: 0.003, off: 0.0122, arc: [-112, 112] });
      const top = k.flesh.hit([0, y, z0 + long * 0.17], [0, 1, 0], 1, true) ?? new Vector3(0, y + H, z0), n = k.flesh.normal(top.x, top.y, top.z, new Vector3()), sk = k.on('Body'), b = top.clone().addScaledVector(n, 0.0185), z = new Vector3(0, 0, 1).addScaledVector(n, -n.z).normalize();
      for (const g of [1, -1]) {
        k.cord('red', [[0, 0], [0.026, 0.02], [0.056, 0.013], [0.06, -0.001], [0.044, -0.008], [0.02, -0.004], [0, 0]].map(([x, h]) => b.clone().add(new Vector3(x * g, 0, 0)).addScaledVector(n, h).addScaledVector(z, 0.12 * x)), [0.0016, 0.0105], sk, { cols: 6, up: z });
        k.cord('red', [b, b.clone().add(new Vector3(0.02 * g, 0, 0)).addScaledVector(z, -0.026).addScaledVector(n, -0.004), b.clone().add(new Vector3(0.038 * g, 0, 0)).addScaledVector(z, -0.056).addScaledVector(n, -0.012)], [0.0016, 0.0085], sk, { cols: 6, up: new Vector3(1, 0, 0) });
      }
      k.bead('red', b, [0.0105, 0.0085, 0.0105], sk, { rows: 6, cols: 9 });
    },
  },
  {
    id: 'shrimp-gloves',
    label: 'Boxing gloves',
    about: 'Blue leather with a star, taped at the wrist. The referee, a sea cucumber, asked for them after the last fight.',
    slot: 'feet',
    channels: { glove: { kind: 'leather', color: '#2c57b4' }, palm: { kind: 'leather', color: '#1f3f86' }, cuff: { kind: 'cloth', color: '#f5efe0' }, tape: { kind: 'cloth', color: '#e34a3a' }, star: { kind: 'plastic', color: '#f7cf46' }, lace: { kind: 'cloth', color: '#fbf6ea' } },
    build(k) {
      const info = crawlerOf(k.skel), { arms } = shapeOf(k.traits), club = arms === 'clubs', over0 = info.ways.clawOver;
      k.sides((s, side) => {
        const { tip, r: r0 } = info.claws[s > 0 ? 0 : 1], c = k.skel.at[k.skel.index[side + 'Claw']], h = k.skel.at[k.skel.index[side + 'Finger']], len = tip.length(), z = tip.clone().normalize(), over = club ? new Vector3(-0.8 * s, 0, 0.5) : new Vector3(over0[0] * s, over0[1], over0[2]), x = new Vector3().crossVectors(over, z).normalize(), y = new Vector3().crossVectors(z, x).normalize(), R = Math.max(r0 * (club ? 1.42 : arms === 'leaf' ? 1.02 : 1.2), 0.036), mid = club ? 0.86 : 0.62, half = club ? R * 1.1 : Math.max(R * 1.05, len * 0.47), claw = k.on(side + 'Claw'), w = c.clone(), at = (a: number, b: number, d = 0) => w.clone().addScaledVector(z, a).addScaledVector(y, b).addScaledVector(x, d);
        // the mitt: fat in front, a seam round it, a darker palm underneath
        const o = at(len * mid, -R * 0.1), hull = (d: Vector3, g = 1) => { const f = d.dot(z), fat = 1 + 0.15 * f; return o.clone().addScaledVector(z, f * half * g).addScaledVector(y, d.dot(y) * R * fat * g).addScaledVector(x, d.dot(x) * R * 0.95 * fat * g); };
        sheet(k.sink('glove'), 16, 24, (u, v, out) => { const q = v * Math.PI, a = u * TAU; out.copy(hull(z.clone().multiplyScalar(-Math.cos(q)).addScaledVector(x, Math.sin(q) * Math.cos(a)).addScaledVector(y, Math.sin(q) * Math.sin(a)))); }, () => claw, (p) => p.clone().sub(o), true);
        k.cord('palm', loop(26, (q) => hull(z.clone().multiplyScalar(Math.cos(q)).addScaledVector(y, Math.sin(q)), 1.005)), R * 0.045, claw, { closed: true, caps: false, cols: 5 });
        // its thumb goes with the finger that opens
        if (club) k.cord('glove', [at(len * mid - half * 0.55, R * 0.72, R * 0.2), at(len * mid - half * 0.05, R * 1.08, R * 0.3), at(len * mid + half * 0.55, R * 0.92, R * 0.26)], (f) => R * (0.32 + 0.1 * Math.sin(Math.PI * f)), claw, { cols: 12 });
        else { const turn = info.ways.clawOpen * DEG, way = z.clone().multiplyScalar(Math.cos(turn)).addScaledVector(y, Math.sin(turn)), l = len - h.clone().sub(c).dot(z), t = h.clone().addScaledVector(y, R * 0.16); k.cord('glove', [t.clone().addScaledVector(way, -l * 0.05), t.clone().addScaledVector(way, l * 0.5), t.clone().addScaledVector(way, l * 1.02)], (f) => R * (0.5 + 0.12 * Math.sin(Math.PI * f)), k.on(side + 'Finger'), { cols: 14 }); }
        // the cuff, taped, with laces on its upper side and a bow
        const cr = R * (club ? 0.62 : 0.72), c0 = club ? len * mid - half * 1.12 : -len * 0.05, cl = club ? half * 0.52 : Math.max(len * 0.24, 0.03), m = basis(x, z, y.clone().negate(), at(c0, 0));
        lathe(k.sink('cuff'), [[cr * 0.7, -cl * 0.04], [cr * 1.0, 0], [cr * 1.08, cl * 0.12], [cr * 1.04, cl * 0.5], [cr * 1.12, cl * 0.9], [cr * 1.02, cl * 1.02], [cr * 0.7, cl * 1.04]], m, claw, { cols: 20 });
        lathe(k.sink('tape'), [[cr * 1.02, cl * 0.24], [cr * 1.13, cl * 0.27], [cr * 1.13, cl * 0.52], [cr * 1.02, cl * 0.55]], m, claw, { cols: 20 });
        for (let i = 0; i < 3; i++) for (const g of [1, -1]) k.cord('lace', [-1, 0, 1].map((e) => { const v = 0.62 + i * 0.3 + 0.1 * e * g, q = e * 0.36, rr = v > 1.02 ? cr * 1.12 + (v - 1.02) * R * 0.5 : cr * 1.17; return at(c0 + cl * v, rr * Math.cos(q), rr * Math.sin(q)); }), R * 0.045, claw, { cols: 5 });
        // a star on its outer side
        const X = x.clone().multiplyScalar(x.x * s >= 0 ? 1 : -1), st = (q: number, v: number, g: number) => { const five = Math.abs((((q / TAU) * 5) % 1) - 0.5) * 2, rr = lerp(0.2, 0.47, five ** 1.15) * v, a = Math.cos(q) * rr, b = Math.sin(q) * rr; return hull(X.clone().multiplyScalar(Math.sqrt(1 - a * a - b * b)).addScaledVector(z, a).addScaledVector(y, b), 1.012 + g); };
        sheet(k.sink('star'), 4, 30, (u, v, out) => { out.copy(st(u * TAU, v, 0.03 * (1 - v ** 6))); }, () => claw, X, true);
      });
    },
  },
  {
    id: 'shrimp-motor',
    label: 'Outboard motor',
    about: 'Four horsepower, two strokes, on a long shaft, because of the fan. For going backward it is no quicker than without, but one can sit down.',
    slot: 'tail',
    channels: { hood: { kind: 'plastic', color: '#d8412f' }, band: { kind: 'plastic', color: '#f7f1e2' }, block: { kind: 'metal', color: '#7f878d' }, steel: { kind: 'metal', color: '#c3cbd0' }, grip: { kind: 'rubber', color: '#2a282c' }, brass: { kind: 'metal', color: '#d9ab45' } },
    build(k) {
      const R = ringsOf(k), r = R[RINGS - 1], fan = Math.max(...bladesOf(k).map((l) => l.long)), skin = k.on('Abdomen6'), e = clamp(shapeOf(k.traits).W * 0.62, 0.033, 0.05), up = r.up.clone(), z = r.back.clone(), x = new Vector3().crossVectors(up, z).normalize(), base = k.flesh.hit(r.a.clone().lerp(r.c, 0.42), up, 0.4, true) ?? r.a.clone().lerp(r.c, 0.42).addScaledVector(up, r.h);
      // out over the fan, a little steeper up than that lies
      const lean = (shapeOf(k.traits).tilt * 0.3 + 9) * DEG, d = new Vector3(0, Math.sin(lean), -Math.cos(lean)), n = new Vector3().crossVectors(x, d).normalize();
      if (n.y < 0) n.negate();
      const o = base.clone().addScaledVector(up, e * 0.85), P = (a: number, b: number, c: number) => o.clone().addScaledVector(d, a * e).addScaledVector(n, b * e).addScaledVector(x, c * e), M = (a: number, b: number, c: number) => basis(x, n, d, P(a, b, c));
      // the bracket that holds it, a clamp on either side with its screw
      box(k.sink('block'), M(0.1, -0.62, 0), [e * 1.15, e * 0.42, e * 1.25], skin);
      for (const g of [1, -1]) {
        k.cord('steel', [P(0.1, -0.7, 0.55 * g), P(0.1, -1.05, 0.98 * g * Math.max(1, r.w / e / 1.12)), P(0.1, -1.75, 1.08 * g * Math.max(1, r.w / e / 1.05)), P(0.1, -2.15, 0.7 * g)], [e * 0.1, e * 0.22], skin, { cols: 6, up: d });
        const q = P(0.1, -1.55, 1.12 * g * Math.max(1, r.w / e / 1.05));
        k.cord('steel', [q.clone().addScaledVector(x, -0.2 * e * g), q.clone().addScaledVector(x, 0.42 * e * g)], e * 0.09, skin, { cols: 6 });
        k.cord('brass', [q.clone().addScaledVector(x, 0.42 * e * g).addScaledVector(n, -0.24 * e), q.clone().addScaledVector(x, 0.42 * e * g).addScaledVector(n, 0.24 * e)], e * 0.075, skin, { cols: 6 });
      }
      // the engine: a ribbed block, a hood with a band round it, a cap, a cord to pull, a pipe
      for (let i = 0; i < 4; i++) box(k.sink('block'), M(0.08, -0.34 + i * 0.13, 0), [e * (1.42 - 0.03 * i), e * 0.07, e * 1.55], skin);
      box(k.sink('block'), M(0.08, -0.14, 0), [e * 1.2, e * 0.5, e * 1.35], skin);
      const boxy = (p: Vector3) => { const g = (v: number) => Math.sign(v) * Math.abs(v) ** 0.62; p.set(g(p.x), g(p.y), g(p.z)); p.x *= 1 - 0.1 * p.y; p.z *= 1 - 0.1 * p.y; };
      ball(k.sink('hood'), M(0.05, 0.66, 0).multiply(new Matrix4().makeScale(e * 0.8, e * 0.58, e * 0.98)), skin, { rows: 14, cols: 24, warp: boxy });
      ball(k.sink('band'), M(0.05, 0.5, 0).multiply(new Matrix4().makeScale(e * 0.835, e * 0.17, e * 1.015)), skin, { rows: 10, cols: 24, warp: boxy });
      lathe(k.sink('grip'), [[e * 0.24, 0], [e * 0.25, e * 0.12], [e * 0.17, e * 0.18], [0.0002, e * 0.18]], M(0.3, 1.18, 0), skin, { cols: 14 });
      k.cord('steel', [P(-0.75, 0.62, 0.3), P(-1.12, 0.6, 0.32), P(-1.2, 0.3, 0.36)], e * 0.035, skin, { cols: 5 });
      k.cord('grip', [P(-1.2, 0.3, 0.12), P(-1.2, 0.27, 0.6)], e * 0.09, skin, { cols: 7 });
      k.cord('steel', [P(0.4, -0.1, 0.6), P(0.62, -0.12, 0.98), P(1.05, -0.02, 1.06), P(1.4, 0.16, 1.0)], (f) => e * (0.09 + 0.08 * f), skin, { cols: 8 });
      // the tiller, forward over its back
      k.cord('steel', [P(-0.6, -0.1, -0.35), P(-1.3, 0.1, -0.42), P(-1.9, 0.42, -0.42)], e * 0.075, skin, { cols: 6 });
      k.cord('grip', [P(-1.75, 0.34, -0.42), P(-2.45, 0.72, -0.42)], (f) => e * (0.14 + 0.02 * Math.cos(f * 40)), skin, { cols: 9 });
      // the shaft, a plate over the screw, three blades and a brass nut
      const end = (fan * 1.12) / e + 0.6;
      k.cord('block', [P(0.6, -0.3, 0), P(end * 0.5, -0.3, 0), P(end - 0.1, -0.3, 0)], e * 0.13, skin, { cols: 9 });
      k.cord('steel', [P(0.7, -0.3, 0), P(1.05, -0.3, 0)], e * 0.22, skin, { cols: 10 });
      ball(k.sink('block'), M(end + 0.05, -0.3, 0).multiply(new Matrix4().makeScale(e * 0.22, e * 0.22, e * 0.46)), skin, { rows: 9, cols: 12 });
      k.cord('block', [P(end - 0.2, -0.02, 0), P(end + 0.15, 0.4, 0), P(end + 0.6, 0.44, 0)], [e * 0.05, e * 0.16], skin, { cols: 6, up: x });
      for (let i = 0; i < 3; i++) { const q = (i / 3) * TAU + 0.5, ra = n.clone().multiplyScalar(Math.cos(q)).addScaledVector(x, Math.sin(q)), ta = new Vector3().crossVectors(d, ra), c = P(end + 0.42, -0.3, 0); for (const g of [1, -1]) sheet(k.sink('brass'), 7, 7, (u, v, out) => { const w = (u - 0.5) * 2, b = 0.36 * Math.sin(Math.PI * (0.16 + 0.8 * v)) * w; out.copy(c).addScaledVector(ra, e * (0.12 + 0.72 * v)).addScaledVector(ta, e * b * 0.82).addScaledVector(d, e * (b * 0.6 + 0.035 * g * (1 - w * w) * (1 - v * v))); }, () => skin, d.clone().multiplyScalar(g)); }
      lathe(k.sink('brass'), [[e * 0.2, 0], [e * 0.2, e * 0.16], [e * 0.08, e * 0.36], [0.0002, e * 0.38]], basis(x, d, n.clone().negate(), P(end + 0.4, -0.3, 0)), skin, { cols: 12 });
    },
  },
];

registerSpecies({
  id: 'shrimp',
  label: 'Shrimp',
  about: 'A humped back, a fan for a tail and more legs than it can count: cleaners with white feelers, a mantis with a punch, one with a claw like a pistol, prawns, krill, and a boxer with two anemones.',
  group: 'water',
  plan: 'crawler',
  scale: 0.17,
  sliders: {
    long: { label: 'Length of the tail', min: 0.65, max: 1.5 },
    thick: { label: 'Stoutness', min: 0.7, max: 1.45 },
    wide: { label: 'Width', min: 0.7, max: 1.6 },
    arch: { label: 'Hump of the back', min: 0, max: 1.5 },
    rear: { label: 'Width of the tail', min: 0.7, max: 2.4 },
    head: { label: 'Head and shield', min: 0.7, max: 1.4 },
    nose: { label: 'Beak between the eyes', min: 0, max: 2.2 },
    eyes: { label: 'Eyes', min: 0.55, max: 1.7 },
    stalks: { label: 'Eye stalks', min: 0.5, max: 2.4 },
    feelers: { label: 'Feelers', min: 0.35, max: 1.8 },
    claws: { label: 'Claws', min: 0.6, max: 1.6 },
    reach: { label: 'Length of the arms', min: 0.7, max: 1.6 },
    legs: { label: 'Legs', min: 0.75, max: 1.5 },
    stout: { label: 'Stoutness of the legs', min: 0.7, max: 1.8 },
    paddles: { label: 'Swimming legs', min: 0.4, max: 1.8 },
    fan: { label: 'Fan of the tail', min: 0.6, max: 1.7 },
  },
  options: {
    arms: { label: 'Arms', values: ['small', 'snapper', 'clubs', 'long', 'leaf'] },
    hand: { label: 'The big claw', values: ['left', 'right'] },
    held: { label: 'In its claws', values: ['nothing', 'anemones'] },
    beak: { label: 'Its beak', values: ['saw', 'plain'] },
    lights: { label: 'Lights', values: ['none', 'glowing'] },
    fringe: { label: 'Legs', values: ['bare', 'feathered'] },
  },
  patterns: ['skunk', 'plain', 'bands', 'tiger', 'reef', 'glass', 'dots', 'flowers', 'marbled'],
  shapedBy: ['pattern'],
  colors: { shell: '#d8402f', light: '#f3c877', dark: '#7a1f1c', mark: '#fbf4ea', accent: '#fbf4ea', legs: '#f0c070', claws: '#f3d7a0', tips: '#fbf4ea', eyes: '#3a2430', feeler: '#fdfaf2', fan: '#d8402f', paddle: '#f4d9a4' },
  breeds: {
    cleaner: { label: 'Cleaner shrimp', about: 'Red, with a white stripe down its back and the longest white feelers in the reef. It keeps a shop, and fishes queue at it.', body: { feelers: 1.35, legs: 1.08 }, options: { arms: 'small' }, pattern: 'skunk', clips: { Punch: null, SnapClaw: null, Box: null } },
    mantis: { label: 'Mantis shrimp', about: 'Every colour there is and four that only it can see. Under its chin are two clubs that hit like bullets.', size: 1.6, body: { arch: 0.14, rear: 2.05, wide: 1.25, thick: 0.98, head: 0.84, nose: 0.12, eyes: 1.12, stalks: 2, feelers: 0.62, claws: 1.25, legs: 0.82, stout: 1.25, paddles: 1.05, fan: 1.15, long: 1.08 }, options: { arms: 'clubs', beak: 'plain' }, pattern: 'reef', colors: { shell: '#2f9468', light: '#f0cf62', dark: '#143c3c', mark: '#ee5a2c', accent: '#3b7fe0', legs: '#ee7f38', claws: '#e23b2e', tips: '#ffe08a', eyes: '#c0508a', feeler: '#ff8a4a', fan: '#2a62c8', paddle: '#f2556a' }, clips: { ...MANTIS, SnapClaw: null, CleanCustomer: null } },
    glass: { label: 'Glass shrimp', about: 'One can see through it, and what it had for lunch. It is easier to find by its shadow.', size: 0.7, body: { thick: 0.86, wide: 0.9, nose: 1.35, legs: 1.15, stout: 0.72, arch: 1.12, eyes: 0.95, stalks: 1.25, reach: 1.25, claws: 0.8, feelers: 1.1 }, options: { arms: 'small' }, pattern: 'glass', colors: { shell: '#bfe0e6', light: '#e8f6f4', dark: '#3f7f94', mark: '#e88a4a', accent: '#6b8f3e', legs: '#cfe8ec', claws: '#d6eef0', tips: '#f0b05a', eyes: '#20242c', feeler: '#e4f4f6', fan: '#c8e6ea', paddle: '#dcf0f0' }, clips: { Punch: null, SnapClaw: null, Box: null } },
    pistol: { label: 'Pistol shrimp', about: 'One claw is as big as half of it. When that shuts, the sea goes off like a shot, and whoever was near it lies on his back.', size: 0.9, body: { thick: 1.12, wide: 1.15, head: 1.05, nose: 0.42, eyes: 0.8, stalks: 0.6, legs: 0.92, stout: 1.3, arch: 0.78, feelers: 0.95, rear: 1.15 }, options: { arms: 'snapper', beak: 'plain' }, pattern: 'marbled', colors: { shell: '#8a9a4c', light: '#eadfa4', dark: '#3f4a26', mark: '#c9c47a', accent: '#e8a03c', legs: '#d9a45a', claws: '#e07a34', tips: '#f7e6b4', eyes: '#2a2420', feeler: '#f0924a', fan: '#6d8240', paddle: '#e9c98a' }, clips: { Punch: null, CleanCustomer: null } },
    tiger: { label: 'Tiger prawn', about: 'The big one with stripes: a saw on its forehead, a tail that is all muscle, and feelers it could tie a bow in.', size: 2, body: { long: 1.28, thick: 1.12, nose: 1.95, feelers: 1.7, paddles: 1.35, fan: 1.18, arch: 1.12, legs: 0.98, eyes: 0.98, stalks: 1.2, stout: 1.05 }, options: { arms: 'small' }, pattern: 'tiger', colors: { shell: '#b9ad8c', light: '#ece2c0', dark: '#3b3a48', mark: '#d9573a', accent: '#e8c25a', legs: '#d8674a', claws: '#cf8a5a', tips: '#f4e2b4', eyes: '#241f26', feeler: '#e2593c', fan: '#8a4a5a', paddle: '#e87a4e' }, clips: { Punch: null, SnapClaw: null, CleanCustomer: null } },
    krill: { label: 'Krill', about: 'Never alone: it is one of four hundred million million. Lamps along its sides, feathers on its legs, and always on the way.', size: 0.5, body: { thick: 0.76, long: 1.12, head: 0.9, nose: 0.4, eyes: 1.4, stalks: 0.8, legs: 0.95, stout: 0.72, claws: 0.6, paddles: 1.7, fan: 1, feelers: 0.75, arch: 0.72 }, options: { arms: 'small', beak: 'plain', lights: 'glowing', fringe: 'feathered' }, pattern: 'dots', colors: { shell: '#f6b8a0', light: '#fbe3d2', dark: '#c23a2c', mark: '#e2452f', accent: '#7fae4a', legs: '#f7a88c', claws: '#f7b8a0', tips: '#e2452f', eyes: '#15131a', feeler: '#f2674e', fan: '#ee7a62', paddle: '#fbd0bc' }, clips: { ...KRILL, Punch: null, SnapClaw: null, Box: null, CleanCustomer: null } },
    boxer: { label: 'Boxer shrimp', about: 'Striped like a barber\'s pole, with a sea anemone in each fist. The anemones sting. It is not known what they think of it.', size: 0.95, body: { feelers: 1.4, thick: 0.95, claws: 1.05, reach: 1.12, legs: 1.12, nose: 0.85, arch: 1.1, stout: 0.95 }, options: { arms: 'long', held: 'anemones' }, pattern: 'bands', colors: { shell: '#fbf2ea', light: '#fbf2ea', dark: '#7c1b22', mark: '#d5272e', accent: '#7a4fb0', legs: '#fbeee4', claws: '#fbf2ea', tips: '#d5272e', eyes: '#2a1c24', feeler: '#fffaf4', fan: '#fbf2ea', paddle: '#f4a6a0' }, clips: { ...BOXER } },
    harlequin: { label: 'Harlequin shrimp', about: 'Painted like china, with claws like two plates. It eats nothing but starfish, and starts at the toes.', size: 0.75, body: { thick: 1.08, wide: 1.1, long: 0.86, head: 1.02, nose: 0.75, feelers: 0.55, eyes: 0.95, stalks: 1.3, stout: 1.35, arch: 1.25, fan: 0.95, claws: 1.1 }, options: { arms: 'leaf', beak: 'plain' }, pattern: 'flowers', colors: { shell: '#fbf1e2', light: '#fff8ee', dark: '#6a3f7c', mark: '#ef8fb4', accent: '#4f7fd6', legs: '#fbf1e2', claws: '#fbf1e2', tips: '#6a7fd0', eyes: '#5a78c8', feeler: '#f3a9c4', fan: '#fbf1e2', paddle: '#f7c9d8' }, clips: { Punch: null } },
    baby: { label: 'Baby shrimp', about: 'Three weeks old. Mostly eyes. It has fallen over its feelers twice this morning.', size: 0.36, body: { head: 1.22, thick: 1.12, long: 0.7, eyes: 1.62, stalks: 0.7, legs: 0.8, stout: 1.25, feelers: 0.55, claws: 0.85, nose: 0.32, fan: 0.82, paddles: 0.95, arch: 1.15 }, options: { arms: 'small', beak: 'plain' }, pattern: 'plain', colors: { shell: '#ff9a66', light: '#ffe0b8', dark: '#c4553a', mark: '#fff0d8', accent: '#ffd0a0', legs: '#ffbe8a', claws: '#ffc894', tips: '#fff0d8', eyes: '#2c2030', feeler: '#ffb07a', fan: '#ff7f56', paddle: '#ffd9b4' }, clips: { Punch: null, SnapClaw: null } },
  },
  skeleton(t) {
    const { b, q, W, arms, sizes, line } = shapeOf(t), s = crawler(onLegs(q, b('legs')), { head: 0.4, low: 0.84, jaw: [26, 14, 0], clawOver: arms === 'clubs' ? [0, 0.1, -1] : [0.15, 1, 0], clawOpen: arms === 'clubs' ? 4 : 16, plumb: ['Bubble1', 'Bubble2', 'Bubble3'] });
    const pts = crawlerOf(s).joints.abdomen!, names = s.roles.back;
    // (one bone for each pair of paddles: they beat together, one pair after the other)
    for (let i = 0; i < RINGS - 1; i++) s.bone('Paddle' + (i + 1), names[i], [0, (pts[i][0] + pts[i + 1][0]) / 2 - 0.05, (pts[i][1] + pts[i + 1][1]) / 2]);
    s.pair('Fan', names[RINGS - 1], [0.02, ...pts[RINGS]]);
    const at = (side: 'Left' | 'Right'): V3 => { const g = side === 'Left' ? 1 : -1, [, , w, , t2] = q.arms!.at, c = crawlerOf(s).joints.arms!.at[2], z = sizes[g > 0 ? 0 : 1], v = arms === 'clubs' ? 0.75 : 0.3; return [(c[0] + (t2[0] - w[0]) * v * z) * g, c[1] + (t2[1] - w[1]) * v * z, c[2] + (t2[2] - w[2]) * v * z]; }, big = sizes[1] > sizes[0] ? 'Right' : 'Left', other = big === 'Left' ? 'Right' : 'Left';
    s.bone('Pop', big + 'Claw', at(big)).bone('Pop2', other + 'Claw', at(other)).bone('Guest', 'Tow', s.j('Body')).bone('GuestMouth', 'Guest', s.j('Body'));
    for (const n of [1, 2, 3]) s.bone('Bubble' + n, 'Head', [0, crawlerOf(s).joints.head[0] - 0.02, crawlerOf(s).joints.head[1] + 0.05]);
    void W; void line;
    return s;
  },
  flesh(k) {
    const f = k.flesh, { b, arms, sizes, W, H, zf, zb, eye, tilt } = shapeOf(k.traits), J = crawlerOf(k.skel).joints, y = J.body[0], st = b('stout'), nose = b('nose');
    f.cell = 0.0112;
    // the shield over head and breast in one, higher than wide
    const at = (v: number, w: number, u: number, d: number, up = 0) => ({ p: [0, y + up * H, lerp(zb, zf, v)] as V3, r: [w * W, u * H, d * H] as [number, number, number] });
    f.tube({ part: 'shell', bones: ['Body', 'Head'], k: 0.012, cap: 0.35, e: 2.25, keys: [at(0, 0.94, 0.94, 0.72), at(0.3, 1.06, 1.05, 0.88), at(0.64, 1, 1, 0.86), at(0.86, 0.82, 0.8, 0.7), at(1, 0.52, 0.5, 0.44)] });
    // its lower edge comes down over the roots of the legs
    f.both(() => { f.ball({ part: 'shell', bone: 'Body', at: [W * 0.72, y - H * 0.42, lerp(zb, zf, 0.34)], r: [0.022, H * 0.46, 0.44 * (zf - zb)], k: 0.02 }); });
    const g = lerp(zb, zf, 0.6);
    f.both(() => { f.crease([[0, y + H * 1.05, g - 0.06], [W * 0.66, y + H * 0.74, g - 0.03], [W * 1.05, y + H * 0.1, g + 0.03], [W * 0.98, y - H * 0.4, g + 0.075]], 0.011, 0.011, 'shell'); f.crease([[W * 1.02, y + H * 0.1, g + 0.03], [W * 1.02, y + H * 0.18, g - 0.06], [W * 0.98, y + H * 0.22, zb + 0.02]], 0.01, 0.0042, 'shell'); });
    if (nose > 0.05) {
      const z0 = lerp(zb, zf, 0.62), l = 0.13 * nose, u = y + H * 0.86;
      f.tube({ part: 'beak', bones: ['Head'], k: 0.016, keys: [{ p: [0, u - 0.012, z0], r: [0.016, 0.026] }, { p: [0, u + 0.002, zf - 0.02], r: [0.0135, 0.021] }, { p: [0, u + 0.004 + 0.05 * l, zf + l * 0.5], r: [thick(k, 0.009), 0.0125] }, { p: [0, u + 0.22 * l, zf + l], r: thick(k, 0.005) }] });
    }
    f.ball({ part: 'face', bone: 'Head', at: [0, y - H * 0.18, zf - 0.02], r: [W * 0.62, H * 0.42, 0.04], k: 0.016 });
    // the rings of its tail, each under the one before it, with a lobe down either side; the second one's lies over both its neighbours
    const R = ringsOf(k), P = (r: Ring, v: number, u = 0, x = 0): V3 => A(r.a.clone().lerp(r.c, v).addScaledVector(r.up, u).add(new Vector3(x, 0, 0)));
    for (let i = RINGS - 1; i >= 0; i--) {
      const r = R[i], part = 'ring' + i, long = r.a.distanceTo(r.c);
      f.tube({ part, bones: [r.bone], k: 0.003, cap: 0.3, e: 2.3, keys: [{ p: P(r, -0.16), r: [r.w * 0.9, r.h * 0.88, r.h * 0.6] }, { p: P(r, 0.74), r: [r.w * 1.06, r.h * 1.06, r.h * 0.68] }, { p: P(r, 1.12), r: [r.w * 0.94, r.h * 0.9, r.h * 0.6] }] });
      if (i < RINGS - 1) f.both(() => f.ball({ part, bone: r.bone, at: P(r, 0.42, -r.h * 0.66, r.w * 0.8), r: [0.0165, r.h * (i === 1 ? 0.62 : 0.5), long * (i === 1 ? 0.82 : 0.6)], turn: [Math.atan2(r.back.y, -r.back.z) / DEG, 0, 0], k: 0.009 }));
    }
    // the fan: the pointed plate in the middle and two blades to either side
    const end = R[RINGS - 1].c, lean = (tilt * 0.3 - 4) * DEG;
    bladesOf(k).forEach((l, n) => {
      const a = l.way * DEG, fall = n * 0.16, d = new Vector3(Math.sin(a) * Math.cos(lean), Math.sin(lean) - fall, -Math.cos(a) * Math.cos(lean)).normalize(), o = new Vector3(l.x, end.y, end.z).addScaledVector(d, -0.02), key = (v: number, w: number, h: number) => ({ p: A(o.clone().addScaledVector(d, v * (l.long + 0.02))), r: [Math.max(0.011, l.w * w), h] as [number, number] }), draw = () => f.tube({ part: n ? 'fan' : 'telson', bones: [l.bone], k: 0.006, cap: 0.5, e: 2, side: [Math.cos(a), -0.4 * n, Math.sin(a)], keys: n ? [key(0, 0.4, 0.013), key(0.5, 0.95, 0.011), key(0.82, 0.98, 0.0095), key(1, 0.7, 0.008)] : [key(0, 0.85, 0.017), key(0.5, 0.75, 0.014), key(1, 0.3, 0.0085)] });
      if (n) f.both(() => f.limb('fan' + n, 0.003, draw)); else draw();
    });
    // small legs at its mouth, and the flat blades beside its feelers
    const [h0, h1] = J.jaws!;
    f.both(() => {
      f.limb('jaw', 0.005, () => f.tube({ part: 'jaw', bones: ['LeftJaw'], k: 0.004, keys: [{ p: [h0[0], h0[1] + 0.012, h0[2]], r: 0.013 }, { p: [h0[0] + 0.004, h0[1] - 0.03, h0[2] + 0.02], r: 0.0125 }, { p: [h1[0] + 0.004, h1[1] + 0.004, h1[2] - 0.02], r: 0.011 }, { p: h1, r: thick(k, 0.007) }] }));
      const l = arms === 'clubs' ? 0.17 : 0.115, w = arms === 'clubs' ? 0.037 : 0.026;
      f.limb('blade', 0.006, () => f.tube({ part: 'blade', bones: ['Head'], k: 0.006, side: [1, 0.12, -0.35], keys: [{ p: [W * 0.46, y - H * 0.18, zf - 0.03], r: [w * 0.55, 0.011] }, { p: [W * 0.46 + 0.35 * l * 0.55, y - H * 0.18, zf - 0.03 + l * 0.6], r: [w, 0.0105] }, { p: [W * 0.46 + 0.4 * l, y - H * 0.16, zf - 0.03 + l * 1.1], r: [w * 0.72, 0.009] }] }));
      const s = J.stalk![0], e = J.eye;
      f.limb('stalk', 0.008, () => f.tube({ part: 'stalk', bones: ['LeftStalk'], k: 0.006, keys: [{ p: [s[0] * 0.8, s[1], s[2] - 0.012], r: thick(k, 0.019) }, { p: [lerp(s[0], e[0], 0.5), lerp(s[1], e[1], 0.5), lerp(s[2], e[2], 0.5)], r: thick(k, Math.min(0.02, eye * 0.5)) }, { p: [lerp(s[0], e[0], 0.88), lerp(s[1], e[1], 0.88), lerp(s[2], e[2], 0.88) - eye * 0.2], r: thick(k, eye * 0.66) }] }));
    });
    legs(k, (i) => ({ ...LEGS.crab, r: 0.0148 * st * [1.05, 1, 1, 1.05][i], flat: 0.85, bow: -0.02, coxa: 1.15 }));
    if (arms === 'clubs') clubs(k);
    else {
      const r = 0.0145 * st, look = { small: { arm: r, fore: r * 1.05, palm: [0.026, 0.033], finger: 0.5, bow: 0.12 }, snapper: { arm: 0, fore: 0, palm: [0.036, 0.047], finger: 0.42, bow: 0.12 }, long: { arm: r * 1.05, fore: r * 1.3, palm: [0.026, 0.036], finger: 0.5, bow: 0.14 }, leaf: { arm: r * 1.05, fore: r * 1.3, palm: [0.018, 0.078], finger: 0.34, bow: 0.3 } }[arms] as { arm: number; fore: number; palm: [number, number]; finger: number; bow: number };
      pincers(k, (side) => { const big = sizes[side === 'Left' ? 0 : 1]; return arms === 'snapper' ? { ...look, arm: big > 1 ? 0.027 : r, fore: big > 1 ? 0.034 : r * 1.1 } : look; });
    }
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] && y > k.j('Head')[0] ? 1.2 : 1),
  fur: null,
  paint(p, c, t) { paint(p, c, t); },
  channels: {
    feeler: { kind: 'plastic', color: 'feeler', ink: false }, band: { kind: 'plastic', color: 'shell', ink: false }, whisker: { kind: 'plastic', color: 'feeler', ink: false }, thorn: { kind: 'plastic', color: 'tips' }, nip: { kind: 'plastic', color: 'tips' }, light: { kind: 'glow', color: '#8ff0ff', ink: false }, anemone: { kind: 'leather', color: '#f2b8c6' }, bud: { kind: 'plastic', color: '#8fd06a', ink: false },
    flash: { kind: 'glow', color: '#fff2a0', ink: false }, bubble: { kind: 'glass', color: '#e4f6fc', opacity: 0.5, ink: false }, froth: { kind: 'glass', color: '#cdebf6', opacity: 0.45 }, guest: { kind: 'plastic', color: '#4a92d2' }, guestFin: { kind: 'plastic', color: '#f5bf3a' }, guestBar: { kind: 'plastic', color: '#e9f4fb', ink: false }, guestLip: { kind: 'plastic', color: '#f0a08c' },
  },
  parts(k) {
    const t = k.traits, { arms, eye, H, zf, b, sizes } = shapeOf(t), J = crawlerOf(k.skel).joints, y = J.body[0], f = b('feelers'), mantis = arms === 'clubs';
    k.eye({ at: J.eye, r: eye / (1 + 0.12 * t.toon), dir: mantis ? [0.5, 0.1, 1] : [0.62, 0.12, 1], iris: 0.72, pupil: mantis ? 0.42 : 0.64, shape: mantis ? 'bar' : 'round', lid: 8, rim: 0.12, glint: 0.28 });
    feelers(k, 'feeler', [0.0105, 0.0045], { pieces: Math.round(10 + 6 * f), knob: 0.22, other: t.pattern === 'bands' || t.pattern === 'tiger' ? 'band' : undefined });
    // the small feelers, two whips on each root
    const pp = J.palps!;
    k.sides((s, side) => {
      const m = (p: V3, x = 0, u = 0, z = 0) => new Vector3((p[0] + x) * s, p[1] + u, p[2] + z), skin = k.chain([side + 'Palp1', side + 'Palp2']);
      if (arms === 'leaf') { k.cord('whisker', [m(pp[0]), m(pp[1])], 0.008, skin, { cols: 6 }); k.cord('whisker', [m(pp[1]), m(pp[1], 0.012, 0.03, 0.03), m(pp[1], 0.02, 0.09, 0.05)], (v) => [0.008 + 0.03 * Math.sin(Math.PI * Math.min(1, v * 0.86 + 0.1)), 0.006], skin, { cols: 10, up: new Vector3(0.3 * s, 0.4, 1) }); }
      else { k.cord('whisker', [m(pp[0]), m(pp[1], -0.004, 0, -0.02)], [0.011, 0.0095], skin, { cols: 6 }); for (const g of [1, -1]) k.cord('whisker', [m(pp[1], -0.004, 0, -0.02), m(pp[1], 0.012 * g, 0.012 * g, 0.03), m(pp[2], 0.03 * f * g, g > 0 ? 0.02 : -0.07 * f, g > 0 ? -0.02 : 0.03)], (v) => lerp(0.0072, 0.004, v), skin, { cols: 5 }); }
    });
    // the saw on its beak
    const nose = b('nose');
    if (nose > 0.35 && k.opt('beak') !== 'plain') { const n = Math.round(4 + 3 * nose); for (let i = 0; i < n; i++) { const v = i / (n - 1), z = lerp(zf - 0.075, zf + 0.13 * nose * 0.78, v), q = k.flesh.hit([0, y + H * 0.7, z], [0, 1, 0], 0.4, true) ?? null; if (q) k.spike('thorn', [q.clone().add(new Vector3(0, -0.006, -0.004)), q.clone().add(new Vector3(0, 0.011, 0.004)), q.clone().add(new Vector3(0, 0.017, 0.015))], 0.0062, k.on('Head'), { cols: 5, steps: 3 }); } }
    paddles(k);
    if (arms === 'snapper' || arms === 'long') for (const side of ['Left', 'Right'] as const) { const z = sizes[side === 'Left' ? 0 : 1], n = z > 1 ? 4 : 3; for (let i = 0; i < n; i++) k.bead('nip', clawEdge(k, side, lerp(0.25, 0.8, i / (n - 1))), 0.0062 * z * (i % 2 ? 0.8 : 1.1), k.on(side + 'Claw'), { rows: 4, cols: 6 }); }
    tips(k, 0.012, 0.0042, 'thorn');
    if (k.opt('fringe') === 'feathered') bristles(k, (p) => (/^(tibia|foot|jaw)/.test(p.part) && p.n.z * 0.6 + p.n.y * -0.5 > 0.1 ? 1 : 0), { len: 0.045, wide: 0.0022, gap: 0.0135, rise: 0.85, droop: 0, sink: 'whisker' });
    if (k.opt('lights') === 'glowing') lights(k);
    if (k.opt('held') === 'anemones' && !mantis) anemones(k);
    k.anchor('hat', { bone: 'Head', at: k.flesh.hit([0, y, lerp(-0.1, zf, 0.7)], [0, 1, 0], 1, true) ?? [0, y + H, 0.1], up: [0, 1, 0.05], r: 0.085 * b('thick') });
    // (its nose is the end of its beak; and what is held in the mouth is measured there, not across to its arms)
    k.anchor('nose', nose > 0.35 ? { bone: 'Head', at: [0, y + H * 0.86 + 0.026 * nose, zf + 0.12 * nose], up: [0, 0.3, 1], r: 0.03 } : { bone: 'Head', at: [0, y - H * 0.05, zf + 0.022], up: [0, 0.3, 1], r: 0.034 });
    k.anchor('trunkHold', { bone: 'Head', at: [0, y - H * 0.6, zf + 0.035], r: 0.023 });
    places(k, { neck: { at: [y, lerp(-0.1, zf, 0.5)], way: [0.12, 1] }, saddle: [y, -0.03], girth: [y, 0] });
    // (the fan is a limb of its own: how low it is has to be said)
    const end = ringsOf(k)[RINGS - 1].c, lean = shapeOf(t).tilt * 0.3 - 4;
    bladesOf(k).forEach((l, n) => { for (const s of n ? [1, -1] : [1]) for (const v of [0.6, 1]) crawlerOf(k.skel).probes.push({ at: new Vector3((l.x + Math.sin(l.way * DEG) * l.long * v) * s, end.y + (Math.sin(lean * DEG) - n * 0.16) * l.long * v - 0.012, end.z - Math.cos(l.way * DEG) * l.long * v), bone: k.skel.index.Abdomen6 }); });
    props(k);
  },
  manner: {},
  gaits: crawl(8),
  clips: { ...plans, ...alive(OWN) },
  wear: WEAR,
});

/** The arms of a mantis: a thick thigh forward, a short shin up, and the club folded down under it with its spike. */
function clubs(k: Kit): void {
  const f = k.flesh, { joints: J } = crawlerOf(k.skel), z = J.arms!.size ?? [1, 1];
  k.sides((s, side) => {
    const c = z[s > 0 ? 0 : 1], [a, b, w, , t] = J.arms!.at.map(([x, y, v]) => new Vector3(x * s, y, v)), way = t.clone().sub(w), club = w.clone().addScaledVector(way, 0.78 * c), r = 0.043 * c, sd = side + 'Claw';
    crawlerOf(k.skel).claws[s > 0 ? 0 : 1] = { tip: club.clone().add(new Vector3(0, -r * 0.6, 0)).sub(w), r: r * 1.05 };
    f.limb('arm' + side, 0.012, () => {
      f.tube({ part: 'arm', bones: [side + 'Arm'], k: 0.01, keys: [{ p: A(a.clone().lerp(b, -0.1)), r: [0.018, 0.022] }, { p: A(a.clone().lerp(b, 0.45)), r: [0.025, 0.034] }, { p: A(a.clone().lerp(b, 0.85)), r: [0.024, 0.03] }, { p: A(b.clone().lerp(a, -0.04)), r: 0.02 }] });
      f.tube({ part: 'forearm', bones: [side + 'Forearm'], k: 0.01, keys: [{ p: A(b), r: 0.0185 }, { p: A(b.clone().lerp(w, 0.55)), r: 0.0235 }, { p: A(w), r: 0.019 }] });
    });
    f.limb('claw' + side, 0.008, () => {
      f.tube({ part: 'palm', bones: [sd], k: 0.01, keys: [{ p: A(w.clone().addScaledVector(way, -0.06)), r: 0.018 }, { p: A(w.clone().addScaledVector(way, 0.4 * c)), r: [0.0165, 0.02] }, { p: A(club), r: [0.02, 0.024] }] });
      f.ball({ part: 'club', bone: sd, at: A(club), r: [r * 0.86, r, r * 0.96], k: 0.012 });
      f.ball({ part: 'club', bone: sd, at: A(club.clone().add(new Vector3(0, -r * 0.35, r * 0.4))), r: r * 0.66, k: 0.012 });
    });
    // the spike lies up along the back of it
    f.limb('finger' + side, 0.006, () => f.tube({ part: 'finger', bones: [side + 'Finger'], k: 0.006, keys: [{ p: A(club.clone().add(new Vector3(0, -r * 0.4, -r * 0.7))), r: 0.0125 }, { p: A(club.clone().add(new Vector3(0, r * 0.8, -r * 1.3))), r: 0.0095 }, { p: A(club.clone().add(new Vector3(0, r * 1.9, -r * 1.05))), r: thick(k, 0.005) }] }));
  });
}
// (one place of the coat's texture for all of it: that has the strokes of hair)
const bare = (k: Kit, on: string, draw: (sink: Sink) => void) => k.coat(on, (sink) => { const from = sink.uv.length; draw(sink); for (let i = from; i < sink.uv.length; i++) sink.uv[i] = 0.03; });
/** Its swimming legs: a pair of leaves under each ring, a long one outside and a short one within. */
function paddles(k: Kit): void {
  const much = k.b('paddles');
  ringsOf(k).slice(0, RINGS - 1).forEach((r, i) => {
    const skin = k.on('Paddle' + (i + 1)), l = 0.105 * much * [0.95, 1, 1, 0.9, 0.76][i];
    k.sides((s) => {
      for (const [x, len, w, lean, out] of [[0.74, l, 0.0225, 0.36, 0.34], [0.3, l * 0.84, 0.017, 0.16, 0.06]]) {
        const d = r.up.clone().multiplyScalar(-1).addScaledVector(r.back, lean).add(new Vector3(out * s, 0, 0)).normalize(), root = r.a.clone().lerp(r.c, 0.5).addScaledVector(r.up, -r.h * 0.6).add(new Vector3(x * r.w * s, 0, 0)), n = r.back.clone().addScaledVector(d, -d.dot(r.back)).normalize(), side = new Vector3().crossVectors(d, n);
        // (turned to the side a good way, or nothing of them is seen from there)
        side.applyAxisAngle(d, 0.95 * s), n.applyAxisAngle(d, 0.95 * s);
        bare(k, 'paddle', (sink) => ball(sink, basis(side, d, n, root.addScaledVector(d, len * 0.5)).multiply(new Matrix4().makeScale(w * Math.sqrt(much), len * 0.56, 0.0052)), skin, { rows: 9, cols: k.n(12), warp: (p) => { p.x *= 0.72 + 0.4 * p.y; p.z += -0.9 * p.y * p.y; } }));
      }
    });
  });
}
/** Lights along its side, as a krill has them: a small one under every ring, two at its breast. */
function lights(k: Kit): void {
  const { W, H } = shapeOf(k.traits), y = k.j('Body')[1];
  for (const r of ringsOf(k).slice(0, 5)) k.sides((s) => { const o = r.a.clone().lerp(r.c, 0.5), p = k.flesh.hit(o, r.up.clone().multiplyScalar(-0.35).add(new Vector3(s, 0, 0)), 0.4, true); if (p) k.bead('light', p, 0.0115, k.on(r.bone), { rows: 6, cols: 9 }); });
  for (const z of [0.0, 0.07]) k.sides((s) => { const p = k.flesh.hit([0, y - H * 0.1, z], [s * W, -H * 0.4, 0], 0.4, true); if (p) k.bead('light', p, 0.0125, k.on('Body'), { rows: 6, cols: 9 }); });
}
/** A sea anemone in either claw: a stalk held by the fingers and a tuft of arms with a bud on each. */
function anemones(k: Kit): void {
  k.sides((s, side) => {
    const c = clawEdge(k, side, 0.72), skin = k.on(side + 'Claw'), up = new Vector3(0.16 * s, 1, 0.34).normalize(), x = new Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize(), z = new Vector3().crossVectors(x, up), at = (a: number, r: number, h: number) => c.clone().addScaledVector(x, Math.cos(a) * r).addScaledVector(z, Math.sin(a) * r).addScaledVector(up, h);
    k.cord('anemone', [at(0, 0, -0.034), at(0, 0, 0), at(0, 0, 0.036)], (v) => 0.018 + 0.016 * v * v, skin, { cols: 12 });
    for (let i = 0; i < 26; i++) { const ring = i < 5 ? 0 : i < 14 ? 1 : 2, a = i * 2.39996, e = [0.012, 0.042, 0.072][ring] * (0.9 + 0.2 * Math.sin(i * 7.3)), h = [0.1, 0.088, 0.058][ring] * (0.92 + 0.16 * Math.sin(i * 5.1)), p = [at(a, 0.012 + 0.007 * ring, 0.03), at(a + 0.1, e * 0.62, 0.03 + h * 0.62), at(a + 0.25, e, 0.03 + h)]; k.cord('anemone', p, [0.0072, 0.0052], skin, { cols: 5 }); k.bead('bud', p[2], 0.0098, skin, { rows: 5, cols: 7 }); }
  });
}

/** What is there in one clip only: the flash of a blow at either fist, froth before its mouth, and a fish that has come to be cleaned. */
function props(k: Kit): void {
  const info = crawlerOf(k.skel), J = info.joints, big = J.arms!.size![1] > J.arms!.size![0] ? 'Right' : 'Left', { arms } = shapeOf(k.traits);
  for (const [bone, side] of [['Pop', big], ['Pop2', big === 'Left' ? 'Right' : 'Left']] as const) {
    const o = new Vector3(...k.j(bone)), s = side === 'Left' ? 1 : -1, { tip } = info.claws[s > 0 ? 0 : 1], w = new Vector3(...k.j(side + 'Claw')), way = tip.clone().normalize(), c = w.add(tip).addScaledVector(way, arms === 'clubs' ? 0.03 : 0.07), at = (v: Vector3) => o.clone().addScaledVector(c.clone().add(v).sub(o), 1 / POP), skin = k.on(bone), n = 17;
    k.bead('flash', at(new Vector3()), 0.034 / POP, skin, { rows: 6, cols: 9 });
    for (let i = 0; i < n; i++) { const y = 1 - (2 * i + 1) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = new Vector3(Math.cos(a) * r, y, Math.sin(a) * r), l = i % 2 ? 0.075 : 0.125; k.spike('flash', [at(d.clone().multiplyScalar(0.012)), at(d.clone().multiplyScalar(l * 0.6)), at(d.clone().multiplyScalar(l))], 0.0135 / POP, skin, { cols: 4, steps: 2 }); if (i % 3 === 0) k.bead('bubble', at(d.clone().multiplyScalar(0.13)), 0.014 / POP, skin, { rows: 6, cols: 8 }); }
  }
  const m = new Vector3(...k.j('Bubble1'));
  for (const [i, x, y, z, r] of [[1, 0.05, -0.02, 0.27, 0.034], [2, -0.055, -0.05, 0.25, 0.04], [3, 0.0, 0.05, 0.29, 0.028]]) { const at = m.clone().add(new Vector3(x, y, z).multiplyScalar(1 / FROTH)), skin = k.on('Bubble' + i); k.bead('froth', at, r / FROTH, skin, { rows: 8, cols: 11 }); k.bead('glint', at.clone().add(new Vector3(-0.4 * r, 0.5 * r, 0.72 * r).multiplyScalar(1 / FROTH)), (r * 0.17) / FROTH, skin, { rows: 4, cols: 6 }); }
  // the customer: a round reef fish with thick lips, its eyes shut for pleasure, facing it
  const o = new Vector3(...k.j('Guest')), z0 = J.arms!.at[2][2] + info.claws[0].tip.length(), c = new Vector3(0, 0.07, z0 + 0.26), g = (x: number, y: number, z: number) => o.clone().add(new Vector3(x, y, z).add(c).multiplyScalar(1 / GUEST)), G = 1 / GUEST, skin = k.on('Guest'), lip = k.on('GuestMouth'), oval = (ch: string, at: Vector3, r: V3, o2: Parameters<Kit['bead']>[4] = {}, sk = skin) => k.bead(ch, at, [r[0] * G, r[1] * G, r[2] * G], sk, o2);
  oval('guest', g(0, 0, 0), [0.115, 0.165, 0.235], { rows: 16, cols: 24, warp: (p) => { const v = p.z; p.y *= 1 - 0.3 * Math.max(0, v) - 0.16 * Math.max(0, -v); p.x *= 1 - 0.45 * Math.max(0, v); } });
  oval('guestFin', g(0, 0.01, 0.285), [0.012, 0.13, 0.075], { rows: 9, cols: 12, warp: (p) => { p.y *= 0.42 + 0.62 * (p.z * 0.5 + 0.5); p.z += 0.42 * Math.abs(p.y) * Math.abs(p.y); } });
  oval('guestFin', g(0, 0.15, 0.05), [0.012, 0.07, 0.13], { rows: 8, cols: 14, turn: [10, 0, 0] });
  oval('guestFin', g(0, -0.145, 0.08), [0.011, 0.05, 0.07], { rows: 7, cols: 10, turn: [-24, 0, 0] });
  for (const s of [1, -1]) {
    oval('guestFin', g(0.125 * s, -0.035, 0.03), [0.012, 0.045, 0.07], { rows: 7, cols: 10, turn: [22, 34 * s, 0] });
    // an eye shut so that it smiles, a cheek, two bars down its side
    k.cord('pupil', Array.from({ length: 7 }, (_, i) => { const q = lerp(0.25, Math.PI - 0.25, i / 6); return g((0.094 + 0.006 * Math.sin(q)) * s, 0.048 + 0.026 * Math.sin(q), -0.115 + 0.034 * Math.cos(q)); }), [0.0062 * G, 0.0062 * G], skin, { cols: 5 });
    for (const [z, h, x] of [[-0.02, 0.105, 0.117], [0.09, 0.09, 0.102]]) k.cord('guestBar', Array.from({ length: 7 }, (_, i) => { const q = lerp(-1, 1, i / 6); return g(x * Math.sqrt(1 - 0.62 * q * q) * s, q * h, z + 0.02 * q * q); }), [0.004 * G, 0.013 * G], skin, { cols: 6, up: new Vector3(s, 0, 0) });
  }
  const mouth = (a: number, r: number, z = 0) => g(Math.cos(a) * r, -0.018 + Math.sin(a) * r * 0.92, -0.222 + z);
  k.cord('guestLip', Array.from({ length: 16 }, (_, i) => mouth((i / 16) * TAU, 0.036)), 0.0165 * G, lip, { closed: true, caps: false, cols: 8 });
  oval('pupil', g(0, -0.018, -0.216), [0.034, 0.031, 0.008], { rows: 6, cols: 12 }, lip);
}

/** Which ring of the tail a part is, or -1. */
const ringOf = (part: string): number => (part.startsWith('ring') ? +part.slice(4) : -1);
function paint(p: Spot, c: Record<string, RGB>, t: Traits): void {
  const seed = t.seed, l = legOf(p), n = noise(p.x, p.y, p.z, 0.05, seed), ring = ringOf(p.part), back = ring >= 0 || p.part === 'shell' || p.part === 'beak' || p.part === 'telson', arm = /^(arm|forearm|palm|finger|club)$/.test(p.part), fan = p.part === 'fan', blade = p.part === 'blade', pat = t.pattern, ax = Math.abs(p.x), top = edge(p.ny, -0.2, 0.35), out = !!l && l.piece !== 'coxa' && ax > shapeOf(t).W * 1.02, line = (from: number, to = 0.85) => (ring >= 0 ? edge(p.s, from, 0.02) * (1 - edge(p.s, to, 0.02)) : 0);
  if (p.on === 'paddle') { p.set(c.paddle).mix(c.legs, 0.5 * edge(n, 0.5, 0.2)); if (pat === 'reef') p.mix(c.accent, 0.8 * edge(cloud(p.x, p.y, p.z, 0.05, seed), 0.55, 0.05)); p.tone(0.95 + 0.1 * n); return; }
  if (l && ax < shapeOf(t).W * 0.98) p.set(c.legs).mix(c.light, 0.3);
  else if (l) p.set(c.legs).mix(c.light, 0.35 * p.under(-35, 30)).mix(c.tips, 0.8 * (l.piece === 'foot' ? edge(p.s, 0.72, 0.1) : 0));
  else if (arm) p.set(c.claws).mix(c.light, 0.35 * p.under(-30, 30)).mix(c.tips, p.part === 'finger' ? edge(p.s, 0.45, 0.1) : 0);
  else if (fan) p.set(c.fan);
  else if (blade) p.set(c.fan).mix(c.light, 0.25);
  else if (p.part === 'jaw' || p.part === 'face' || p.part === 'stalk') p.set(c.legs).mix(c.shell, p.part === 'stalk' ? 0.5 : 0.25);
  else p.set(c.shell);
  if (back && ring < 5) p.mix(c.light, 0.85 * (1 - edge(p.ny, -0.35, 0.25)));
  if (pat === 'skunk') {
    if (back) p.set(c.shell).mix(c.light, ring > 4 || p.part === 'telson' || p.part === 'beak' ? 0 : 1 - edge(p.round, 36 + 14 * n, 5) * edge(p.ny, 0.24 + 0.12 * n, 0.07)).mix(c.mark, 1 - edge(ax, 0.0125 + 0.004 * n, 0.003));
    if (fan) p.mix(c.mark, Math.max(edge(p.s, 0.74, 0.04), 1 - edge(cells(p.x, p.y, p.z, 0.05, seed, 0.3).d, 0.22, 0.05)));
  } else if (pat === 'bands') {
    // red and white by the ring; the shield red behind the eyes, white, and red again
    const v = p.part === 'shell' ? hoop(p.z, 0.1, 0.055, 0.02 * (n - 0.5)) + hoop(p.z, -0.055, 0.04, 0.02 * (n - 0.5)) : ring >= 0 ? (ring % 2 ? 1 : 0) * line(0.24, 0.84) : p.part === 'telson' ? edge(p.s, 0.4, 0.05) : 0;
    if (back) p.mix(c.mark, clamp(v, 0, 1));
    if (l && out) p.mix(c.mark, l.piece === 'femur' ? edge(p.s, 0.45, 0.03) : edge(p.s, 0.3, 0.03) * (1 - edge(p.s, 0.66, 0.03)));
    if (arm) p.mix(c.mark, p.part === 'palm' ? edge(p.s, 0.12, 0.03) * (1 - edge(p.s, 0.42, 0.03)) : p.part === 'finger' ? edge(p.s, 0.6, 0.04) : edge(p.s, 0.35, 0.03) * (1 - edge(p.s, 0.75, 0.03))).mix(c.accent, p.part === 'palm' ? 0.8 * edge(p.s, 0.42, 0.02) * (1 - edge(p.s, 0.5, 0.02)) : 0);
    if (fan) p.mix(c.mark, edge(p.s, 0.35, 0.04) * (1 - edge(p.s, 0.75, 0.04)));
    if (p.part === 'beak') p.mix(c.mark, edge(p.s, 0.35, 0.05));
  } else if (pat === 'tiger') {
    const w = 0.12 * (n - 0.5);
    if (ring >= 0) p.mix(c.dark, 0.88 * line(0.42 + w, 0.72) * edge(p.ny, -0.75, 0.3)).mix(c.accent, 0.85 * line(0.735, 0.83));
    if (p.part === 'shell') { const z = p.z + 0.35 * (p.y - 0.28); p.mix(c.dark, 0.85 * top * clamp(hoop(z, 0.12, 0.022, 0.05 * w) + hoop(z, 0.035, 0.026, 0.05 * w) + hoop(z, -0.06, 0.024, 0.05 * w), 0, 1)); }
    if (p.part === 'beak') p.mix(c.mark, 0.7 * edge(p.s, 0.4, 0.1));
    if (out) p.mix(c.accent, 0.85 * edge(p.s, 0.4, 0.03) * (1 - edge(p.s, 0.68, 0.03)));
    if (fan) p.mix(c.dark, 0.7 * (1 - edge(p.s, 0.45, 0.06))).mix(c.accent, 0.9 * hoop(p.s, 0.56, 0.06)).mix(c.mark, 0.85 * edge(p.s, 0.68, 0.05));
    if (arm) p.mix(c.accent, 0.8 * hoop(p.s, 0.45, 0.16));
  } else if (pat === 'reef') {
    // green going to olive, a red and a blue line at the edge of each ring, eyes of blue on the shield, spots on the arms
    if (back) p.mix(c.dark, 0.35 * edge(cloud(p.x, p.y, p.z, 0.08, seed), 0.55, 0.06) * top).mix(c.light, 0.35 * edge(cloud(p.x, p.y, p.z, 0.05, seed + 4), 0.6, 0.05) * top);
    if (ring >= 0) p.mix(c.mark, line(0.62, 0.74) * edge(p.ny, -0.7, 0.2)).mix(c.accent, line(0.74, 0.84) * edge(p.ny, -0.7, 0.2));
    if (ring >= 4 || p.part === 'telson') { const d = cells(p.x, p.y, p.z, 0.05, seed, 0.6); p.mix(c.accent, 0.9 * (1 - edge(d.d, 0.36, 0.05))).mix(c.light, 1 - edge(d.d, 0.18, 0.04)); }
    if (p.part === 'shell') { const d = cells(p.x, p.y, p.z, 0.062, seed + 2, 0.7), low = 1 - edge(p.y, 0.31, 0.02); p.mix(c.mark, 0.95 * low * (1 - edge(d.d, 0.4, 0.05))).mix(c.light, low * (1 - edge(d.d, 0.24, 0.04))); }
    if (arm) { const d = cells(p.x, p.y, p.z, 0.036, seed, 0.6); if (p.part === 'arm' || p.part === 'forearm') p.set(c.legs).mix(c.light, 0.95 * (1 - edge(d.d, 0.3, 0.06))).mix(c.dark, 0.7 * edge(d.d, 0.3, 0.03) * (1 - edge(d.d, 0.38, 0.03))); }
    if (fan) p.mix(c.dark, 0.5 * (1 - edge(p.s, 0.3, 0.1))).mix(c.mark, edge(p.s, 0.72, 0.03)).mix(c.light, edge(p.s, 0.86, 0.03)).mix(c.light, 0.9 * (1 - edge(cells(p.x, p.y, p.z, 0.05, seed, 0.4).d, 0.2, 0.04)));
    if (blade) p.set(c.mark).mix(c.light, edge(p.s, 0.75, 0.05)).mix(c.accent, 1 - edge(p.s, 0.3, 0.05));
    if (out) p.mix(c.accent, 0.8 * joints(p, 0.12));
  } else if (pat === 'glass') {
    // what is in it shows: the gut along its back, a lunch, the muscles in their rows; dots of rust on top
    const y = p.y - 0.285, inner = p.part === 'shell' ? 1 - edge(Math.hypot((p.z - 0.055) * 0.8, (y - 0.02) * 1.15), 0.05, 0.02) : 0;
    if (back) p.mix(c.light, 0.6 * edge(cloud(p.x, p.y, p.z, 0.09, seed), 0.5, 0.1)).mix(c.accent, 0.75 * inner).mix(c.dark, 0.4 * inner * edge(cloud(p.x, p.y, p.z, 0.03, seed), 0.55, 0.06)).mix(c.accent, 0.65 * (1 - edge(ax, 0.008, 0.004)) * (ring >= 0 ? 1 : 0));
    if (ring >= 0) p.mix(c.dark, 0.32 * (1 - edge(Math.abs(((p.s * 2.2 + p.ny * 0.7) % 0.5) - 0.25), 0.03, 0.03)) * (1 - top * 0.6));
    if (back || arm || l) p.mix(c.mark, 0.9 * (1 - edge(cells(p.x, p.y, p.z, 0.044, seed, 0.95).d, l || arm ? 0.12 : 0.15, 0.04)));
    if (l || arm) p.mix(c.mark, 0.75 * joints(p, 0.07));
    if (fan) p.mix(c.dark, 0.4 * edge(p.s, 0.86, 0.04)).mix(c.mark, 0.85 * hoop(p.s, 0.55, 0.05));
  } else if (pat === 'dots') {
    if (back || arm || fan || blade) p.mix(c.mark, 0.92 * (1 - edge(cells(p.x, p.y, p.z, 0.036, seed, 0.95).d, 0.2 + 0.14 * n, 0.06))).mix(c.mark, 0.45 * edge(cloud(p.x, p.y, p.z, 0.09, seed + 3), 0.6, 0.08) * top);
    if (p.part === 'shell') p.mix(c.accent, 0.8 * (1 - edge(Math.hypot(p.z - 0.05, p.y - 0.27), 0.034, 0.014)));
    if (fan) p.mix(c.mark, 0.8 * edge(p.s, 0.8, 0.06));
  } else if (pat === 'flowers') {
    // blots of rose with a rim of violet, a few with blue in them
    const d = cells(p.x, p.y, p.z, l ? 0.05 : fan ? 0.06 : 0.082, seed, 0.75), w = 0.33 + 0.1 * (n - 0.5) + 0.05 * Math.sin(d.id * 5), k = back || arm || fan || blade ? 1 : 0, r = d.d;
    if (k) p.mix(c.dark, 1 - edge(r, w + 0.055, 0.02)).mix(c.mark, 1 - edge(r, w, 0.02)).mix(c.accent, 0.85 * (Math.sin(d.id * 12.9) > 0.1 ? 1 : 0) * (1 - edge(r, w * 0.42, 0.03)));
    if (out) p.mix(c.dark, 0.9 * hoop(p.s, 0.5, 0.21)).mix(c.accent, 0.9 * hoop(p.s, 0.5, 0.16));
  } else if (pat === 'marbled') {
    if (back || fan || arm || blade) p.mix(c.dark, 0.6 * top * edge(cloud(p.x, p.y, p.z, 0.075, seed), 0.56, 0.05)).mix(c.mark, 0.7 * top * edge(cloud(p.x, p.y, p.z, 0.06, seed + 5), 0.6, 0.05));
    if (p.part === 'palm' || p.part === 'finger') p.mix(c.dark, 0.7 * hoop(p.s, p.part === 'palm' ? 0.46 : 0.3, 0.045, 0.03 * (n - 0.5))).mix(c.accent, 0.5 * edge(cloud(p.x, p.y, p.z, 0.05, seed + 9), 0.58, 0.05));
    if (out) p.mix(c.dark, 0.6 * hoop(p.s, 0.5, 0.12));
    if (fan) p.mix(c.accent, 0.9 * edge(p.s, 0.82, 0.04));
  } else {
    if (back) p.mix(c.dark, 0.4 * edge(p.ny, 0.45 + 0.3 * (n - 0.5), 0.1)).mix(c.light, 0.75 * edge(-p.ny, -0.12, 0.1)).mix(c.mark, 0.85 * edge(p.ny, 0, 0.1) * (1 - edge(cells(p.x, p.y, p.z, 0.066, seed, 0.9).d, 0.17, 0.04)));
    if (fan) p.mix(c.light, 0.8 * edge(p.s, 0.76, 0.05));
  }
  // where each ring slides under the one before it: the same shadow on both, or the seam between them shows its teeth
  if (ring >= 0) p.mix(c.dark, (pat === 'glass' ? 0.42 : 0.34) * Math.max(edge(p.s, 0.86, 0.04), 1 - edge(p.s, 0.19, 0.05)));
  if (back || arm || l) p.mix(c.dark, (pat === 'glass' ? 0.05 : 0.16) * pits(p, 0.024, 0.18, seed));
  if (l) p.mix(c.dark, 0.25 * joints(p, 0.05));
  if (fan || blade || p.part === 'telson') p.mix(c.dark, 0.32 * (1 - edge(Math.abs(p.round % 90), 5, 4)));
  if (p.on === 'lid') p.set(pat === 'bands' ? c.mark : pat === 'flowers' ? c.mark : c.shell).tone(1.06);
  p.on ||= 'skin';
  p.tone(0.95 + 0.1 * n).mix([1, 1, 1], (pat === 'glass' ? 0.85 : 0.6) * gloss(p, arm || l ? 13 : pat === 'glass' ? 13 : 10));
}
/** A band across: 1 within `half` of `at`. */
const hoop = (v: number, at: number, half: number, wild = 0): number => 1 - edge(Math.abs(v - at + wild), half, 0.012);
