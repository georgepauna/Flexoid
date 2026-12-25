import { Matrix4, Vector3 } from 'three';
import { addGrid } from '../../core/builder';
import { clamp, lerp, TAU } from '../../core/math';
import { ball, lathe, sheet } from '../../core/prims';
import { alive, breathe, claws, drawIn, feel, fidget, gaze, go, jaws, squat, tail, wrist } from '../clips/crawler';
import { bring, clawEdge, crawl, crawler, CrawlerJoints, crawlerOf, CrawlLeg, feelers, gloss, joints, legOf, legs, LEGS, lift, onLegs, pincers, pits, places, point, show, spines, thick } from '../crawlers';
import type { Kit } from '../kit';
import { cells, cloud, edge, noise } from '../paint';
import { APose, blinks, hold, keys, ramp, wave } from '../pose';
import type { V3, YZ } from '../skel';
import { AnimalClip, ClipContext, registerSpecies, Traits, WearDef } from '../types';

/** Four ways to be built: broad and flat with the tail folded under it; soft behind, in a borrowed shell; the same grown up, armoured, with no shell; long, with a tail to swim with. */
type Form = 'crab' | 'hermit' | 'robber' | 'lobster';
const formOf = (t: Traits): Form => (t.options.form as Form) || 'crab';
/** The measures that bones, flesh and parts have in common, before the legs lift it. */
function plan(t: Traits) {
  const b = (n: string) => t.body[n] ?? 1, form = formOf(t), c = b('claws'), big = t.options.big, sizes: [number, number] = big === 'left' ? [c * 1.3, c * 0.84] : big === 'right' ? [c * 0.84, c * 1.3] : big === 'huge' ? [c * 2.1, c * 0.5] : [c * 1.1, c * 1.1];
  const most = Math.max(...sizes), st = b('stalks'), eye = 0.057 * b('eyes') * (1 + 0.12 * t.toon);
  // half as wide, half as long, how high over its edge
  const W = form === 'crab' ? 0.325 * b('wide') : (form === 'robber' ? 0.135 : form === 'lobster' ? 0.108 : 0.092) * b('wide'), D = form === 'crab' ? 0.205 * b('long') : 0, H = (form === 'crab' ? 0.138 : form === 'robber' ? 0.13 : form === 'lobster' ? 0.1 : 0.085) * b('tall');
  return { b, form, sizes, most, st, eye, W, D, H };
}
const leg = (hip: V3, way: number, knee: YZ, ankle: YZ, foot: number, k = 1): CrawlLeg => ({ hip, way, knee: [knee[0] * k, hip[1] + (knee[1] - hip[1]) * k], ankle: [ankle[0] * k, ankle[1] * Math.min(1, k)], foot: foot * k });
function bones(t: Traits): CrawlerJoints {
  const { b, form, sizes, most, st, eye, W, D, H } = plan(t), f = b('feelers');
  // the wrist high enough for the claw on it
  const wy = Math.max(0.165, 0.078 * most + 0.03);
  if (form === 'crab') {
    const x = W * 0.7, ex = (t.options.outline === 'oval' ? 0.24 : t.options.outline === 'square' ? 0.22 : 0.2) * W + 0.012 + eye * 0.35, ey = 0.232 + H * 0.5, z = D * 0.9, reach = b('arms');
    const el: V3 = [x + 0.1 * reach, 0.205, D * 0.55 + 0.1 * reach], wr: V3 = [x + 0.085 * reach, wy, D * 0.7 + 0.21 * reach], claw = (d: number, up: number): V3 => [wr[0] - 0.5 * d, wy + up, wr[2] + 0.866 * d];
    return {
      body: [0.235, 0], head: [0.225, D * 0.6],
      stalk: [[ex * 0.86, ey - 0.012, z - 0.02]], eye: [ex + 0.012 * st, ey + 0.028 + 0.062 * st, z + 0.016],
      jaws: [[0.06, 0.19, D * 0.92], [0.012, 0.13, D * 1.02]],
      feelers: [[0.03, 0.225, D * 1.02], [0.06, 0.25, D * 1.02 + 0.05 * f], [0.12, 0.27, D * 1.02 + 0.1 * f]],
      arms: { at: [[x, 0.195, D * 0.52], el, wr, claw(0.1, 0.022), claw(0.225, 0)], size: sizes },
      legs: [
        leg([x, 0.19, D * 0.36], 26, [0.16, 0.325], [0.31, 0.16], 0.39),
        leg([x * 1.02, 0.19, D * 0.02], 5, [0.165, 0.34], [0.32, 0.165], 0.405),
        leg([x, 0.19, -D * 0.34], -16, [0.16, 0.33], [0.31, 0.155], 0.39),
        leg([x * 0.92, 0.19, -D * 0.68], -42, [0.145, 0.305], [0.28, 0.14], 0.36),
      ],
      mouth: [0.16, D * 1.02],
    };
  }
  const s = form === 'robber' ? 1.25 : 1, y = form === 'robber' ? 0.235 : 0.185, z0 = form === 'lobster' ? 0.29 : 0.21 * s, reach = b('arms') * s;
  const el: V3 = [W + 0.075 * reach, y + 0.02, z0 * 0.75 + 0.07 * reach], wr: V3 = [W + 0.085 * reach, Math.max(wy, y - 0.02), z0 + 0.11 * reach], side = form === 'lobster' ? 0.2 : 0.36, claw = (d: number, across: number, up = 0): V3 => [wr[0] - side * d - across, wr[1] + up, wr[2] + Math.sqrt(1 - side * side) * d], flat = form === 'lobster';
  const legsAt = (n: number, k: number[]) => Array.from({ length: n }, (_, i) => leg([W * 0.8, y - 0.025, z0 * 0.62 - i * 0.062 * s], [32, 8, -18, -44][i], [0.13 * s, y + 0.105 * s], [0.25 * s, 0.13 * s], 0.32 * s, k[i]));
  return {
    body: [y + 0.02, 0], head: [y + 0.02, z0 * 0.7],
    abdomen: form === 'lobster' ? [[y + 0.015, -0.12], [y + 0.02, -0.12 - 0.13 * b('long')], [y - 0.005, -0.12 - 0.25 * b('long')], [y - 0.05, -0.12 - 0.37 * b('long')]] : form === 'robber' ? [[y + 0.03, -0.09], [y + 0.035, -0.09 - 0.15 * b('long')], [y - 0.05, -0.09 - 0.27 * b('long')]] : [[y + 0.03, -0.02], [y + 0.12, -0.3]],
    stalk: [[0.028 + eye * 0.3, y + 0.02 + H * 0.45, z0 * 0.9]], eye: [0.036 + eye * 0.62, y + 0.045 + H * 0.5 + 0.05 * st, z0 * 0.92 + 0.045],
    jaws: [[0.045, y - 0.005, z0 * 0.9], [0.014, y - 0.065, z0 + 0.03]],
    feelers: [[0.03, y + 0.015, z0 + 0.005], [0.03 + 0.1 * f, y + 0.1 * f, z0 + 0.1 * f], [0.05 + 0.27 * f, y + 0.2 * f, z0 + 0.02 * f], [0.08 + 0.4 * f, y + 0.17 * f, z0 - 0.22 * f]],
    arms: { at: [[W * 0.85, y - 0.005, z0 * 0.68], el, wr, flat ? claw(0.1, 0.022, 0.004) : claw(0.09, 0, 0.022), claw(flat ? 0.25 : 0.215, 0)], size: sizes },
    legs: form === 'hermit' ? legsAt(3, [1.12, 1.08, 0.82]) : form === 'robber' ? legsAt(4, [1.15, 1.18, 1.05, 0.72]) : legsAt(4, [1, 1.06, 1.05, 1]),
    mouth: [y - 0.045, z0 + 0.03],
  };
}

const clip = (label: string, kind: AnimalClip['kind'], length: number, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });
/** The claw it is proud of, and the other one. */
const pair = (p: APose): ['L' | 'R', 'L' | 'R'] => { const z = crawlerOf(p.skel).joints.arms!.size ?? [1, 1]; return z[1] > z[0] ? ['R', 'L'] : ['L', 'R']; };
/** The eyes folded down on their stalks to the sides, `k` of the way. */
const stalks = (p: APose, k: number, side?: 'L' | 'R'): void => { for (const [n, g, s] of [['Left', 1, 'L'], ['Right', -1, 'R']] as const) if (!side || side === s) p.turn(n + 'Stalk', 22 * k, 0, -62 * k * g); };
/** All of it drawn in under its back, the claws shut before its face like a door; a hermit's house comes down over it. */
function shut(p: APose, a: ClipContext, k: number, much = 0.3): void {
  const m = crawlerOf(p.skel).mouth, [big, small] = pair(p), hermit = p.skel.has('Abdomen') && a.options.form === 'hermit';
  drawIn(p, k, much);
  if (hermit) p.turn('Abdomen', 26 * k), (p.up -= 4 * k);
  squat(p, a, k, true);
  bring(p, big + 'A', k, [0.1, m[1] + 0.02, m[2] + 0.1]);
  bring(p, small + 'A', k, [0.12, m[1] - 0.02, m[2] + 0.05]);
  wrist(p, { out: -34 * k }, big);
  wrist(p, { out: -20 * k }, small);
  feel(p, { up: -10 * k, out: 40 * k, curl: -16 * k });
}
const SAND = 20, FROTH = 20;
const CLIPS: Record<string, AnimalClip> = {
  Call: clip('Clack its claws', 'voice', 2, false, (p, t, _u, a) => {
    // up, and shut with a crack: one, two, and both together
    const k = hold(t, 0, 0.3, 1.55, 1.95), [big, small] = pair(p), snap = (at: number) => hold(t, at - 0.26, at - 0.1, at - 0.05, at), l = Math.max(snap(0.52), snap(1.2), snap(1.5)), r = Math.max(snap(0.82), snap(1.2), snap(1.5)), jolt = (at: number) => hold(t, at - 0.02, at + 0.01, at + 0.03, at + 0.14);
    p.up += 9 * k;
    p.y += 0.12 * k - 0.08 * (jolt(0.52) + jolt(0.82) + jolt(1.2) + jolt(1.5));
    lift(p, a.L, 'A', k, { up: 0.75, out: 0.2, ahead: 0.1 });
    lift(p, a.L, big + 'A', k * 0.6 * Math.max(l, jolt(0.52)), { up: 1, out: 0.25, ahead: 0.15 });
    claws(p, 4 + 44 * l, big);
    claws(p, 4 + 44 * r, small);
    gaze(p, { up: 4 * k, left: 6 * hold(t, 0.3, 0.4, 0.56, 0.64) * (big === 'L' ? 1 : -1) }, 0.8);
    feel(p, { up: 10 * k, wave: 4 * k, at: t * 3 });
    p.blink(0.5 * Math.max(jolt(0.52), jolt(1.2), jolt(1.5)));
  }, { marks: { call: 0.52 } }),
  Wave: clip('Wave the big one', 'tricks', 2.4, true, (p, t, u, a) => {
    // out to the side, up as high as it will go with all of the body after it, and back in with a jerk
    const [big, small] = pair(p), g = big === 'L' ? 1 : -1, out = keys(u, [[0.05, 0], [0.34, 1], [0.62, 0.92], [0.86, 0], [1, 0]]), up = keys(u, [[0.1, 0], [0.42, 1], [0.66, 0.85], [0.84, 0], [1, 0]]), high = hold(u, 0.2, 0.44, 0.6, 0.82);
    point(p, big + 'A', 1, { way: lerp(52, 14, out), up: lerp(-6, 62, up), far: lerp(0.62, 0.96, Math.max(out, up)) });
    wrist(p, { out: 16 * out, up: 12 * up }, big);
    claws(p, 4 + 26 * high, big);
    lift(p, a.L, small + 'A', 1, { up: 0.25 * high, out: -0.1 });
    claws(p, 4 + 14 * Math.max(0, wave(u * 6)) * (1 - high), small);
    p.y += 0.3 * high - 0.05;
    p.roll += 7 * g * high;
    p.up += 5 * high;
    p.x -= 0.12 * g * high;
    gaze(p, { left: 8 * g * high, up: 6 * high }, 0.9);
    fidget(p, u, 2, 0.6);
    p.blink(blinks(t, 0.2, 2.1));
  }),
  SideStep: clip('Dance sideways', 'tricks', 2.4, true, (p, t, u, a) => {
    // three steps to its left and three back, its claws in the air and snapping on the beat
    const way = wave(u) >= 0 ? 1 : -1, x = 0.9 * wave(u - 0.25), beat = u * 8, up = Math.abs(wave(beat / 2)), [big, small] = pair(p), v = Math.abs(wave(u));
    p.x += x;
    p.y += 0.16 * up - 0.02;
    p.roll -= 6 * wave(u);
    p.left += 6 * wave(u + 0.1);
    for (const l of crawlerOf(p.skel).walk) {
      // (each foot stays where it is while the body goes over it, and catches up in the air)
      const s = l[0] === 'L' ? 1 : -1, n = +l.slice(1), q = u * 4 + ((n + (s > 0 ? 0 : 1)) % 2) / 2, f = q - Math.floor(q), at = (w: number) => 0.9 * wave(w / 4 - ((n + (s > 0 ? 0 : 1)) % 2) / 8 - 0.25), from = at(Math.floor(q) + 0.35), to = at(Math.floor(q) + 1.35);
      p.shift(l, { out: s * lerp(from, to, ramp(f, 0.55, 1)), up: 0.45 * hold(f, 0.55, 0.75, 0.8, 1) });
    }
    for (const [s, d] of [[big, 0], [small, 0.5]] as const) point(p, s + 'A', 1, { way: 38, up: 40 + 12 * wave(u * 4 + d), far: 0.86 }), claws(p, 6 + 30 * Math.max(0, wave(u * 4 + d)), s);
    feel(p, { up: 10, wave: 8, at: u * 4 });
    tail(p, { left: 10 * wave(u) });
    gaze(p, { left: 14 * way * v }, 1);
    p.blink(blinks(t, 1.15, 2.2));
    void a;
  }, { tempo: false }),
  Hide: clip('Shut itself up', 'feel', 1.1, false, (p, t, _u, a) => {
    const k = keys(t, [[0, 0], [0.16, -0.08], [0.55, 1.04], [0.7, 0.98], [0.85, 1]]);
    shut(p, a, Math.max(0, k));
    p.y += 0.3 * Math.max(0, -k);
    stalks(p, ramp(t, 0.12, 0.42));
    p.blink(ramp(t, 0.15, 0.4));
  }, { into: 'Hidden' }),
  Hidden: clip('Stay shut up', 'feel', 5, true, (p, t, u, a) => {
    // one eye comes up to see whether it has gone
    const look = hold(t, 2.4, 2.8, 3.7, 3.85), [, small] = pair(p);
    shut(p, a, 1);
    p.y += 0.02 * wave(u * 2);
    stalks(p, 1, small);
    stalks(p, 1 - look, small === 'L' ? 'R' : 'L');
    gaze(p, { left: 10 * hold(t, 2.9, 3, 3.2, 3.3) - 10 * hold(t, 3.3, 3.4, 3.6, 3.7) }, 1);
    p.blink(1 - 0.9 * look);
  }),
  Dig: clip('Dig itself in', 'tricks', 3.4, false, (p, t, _u, a) => {
    // down, and shuffled from side to side till the sand is over it; then the eyes come up
    const k = ramp(t, 0, 0.7), w = hold(t, 0.4, 0.7, 2.2, 2.6), s = wave(t * 2.6);
    buried(p, a, k, clamp((t - 0.45) / 1.9, 0, 1));
    p.left += 11 * w * s;
    p.x += 0.12 * w * wave(t * 2.6 + 0.25);
    p.roll += 5 * w * wave(t * 2.6 + 0.1);
    for (const l of crawlerOf(p.skel).walk) p.shift(l, { out: 0.22 * w * Math.max(0, wave(t * 2.6 + (l[0] === 'L' ? 0 : 0.5))), up: 0.12 * w * Math.max(0, wave(t * 5.2 + +l.slice(1) * 0.3)) });
    stalks(p, 0.9 * hold(t, 0.7, 1, 2.6, 2.85));
    p.blink(Math.max(hold(t, 0.7, 0.95, 2.6, 2.9), blinks(t, 3.15)));
  }, { into: 'Buried', tempo: false }),
  Buried: clip('Lie buried', 'tricks', 5, true, (p, t, u, a) => {
    buried(p, a, 1, 1);
    gaze(p, { left: 14 * hold(t, 0.8, 0.9, 1.9, 2) - 14 * hold(t, 2.6, 2.7, 3.8, 3.9) }, 1);
    stalks(p, 0.8 * hold(t, 4.2, 4.28, 4.4, 4.7), 'L');
    p.turn('RightStalk', 0, 0, 7 * hold(t, 0.8, 0.9, 1.9, 2)).turn('LeftStalk', 0, 0, -7 * hold(t, 2.6, 2.7, 3.8, 3.9));
    p.y += 0.02 * wave(u * 2);
    p.blink(blinks(t, 0.83, 2.63, 4.3));
  }, { tempo: false }),
  Bubbles: clip('Blow bubbles', 'eat', 3, true, (p, t, u, a) => {
    const puff = [0, 1, 2].map((i) => (u + i / 3) % 1);
    p.up += 8;
    breathe(p, u * 3, 1.2);
    jaws(p, 0.3 + 0.2 * wave(u * 3));
    puff.forEach((v, i) => { show(p, 'Bubble' + (i + 1), Math.max(0.5, FROTH * ramp(v, 0.02, 0.72) * (v < 0.94 ? 1 : 0) + (v >= 0.94 ? 0 : 0))); p.turn('Bubble' + (i + 1), 0, 0, 12 * wave(u + i * 0.3)); });
    lift(p, a.L, 'A', 1, { out: 0.3, up: -0.1 });
    gaze(p, { up: 8 + 4 * wave(u * 3), left: 8 * wave(u) }, 1);
    feel(p, { up: 6, wave: 4, at: u * 2 });
    p.blink(blinks(t, 0.95, 1.95, 2.8));
  }, { tempo: false }),
  Dart: clip('Shoot away backward', 'move', 1.5, false, (p, t, _u, a) => {
    // a clap of the tail (or a spring of all its legs), and it is a yard off (the game moves it, between the marks)
    const c = hold(t, 0, 0.18, 0.22, 0.36), clap = hold(t, 0.22, 0.34, 0.52, 0.8) + 0.6 * hold(t, 0.78, 0.9, 0.98, 1.2), v = clamp((t - 0.24) / 0.8, 0, 1), air = hold(t, 0.24, 0.36, 0.86, 1.04), z = -0.7 * hold(t, 0.22, 0.6, 0.9, 1.4);
    p.z += z;
    p.y += -0.25 * c + 1.7 * v * (1 - v) - 0.15 * hold(t, 1.0, 1.12, 1.16, 1.4);
    p.up += 8 * c - 9 * air;
    tail(p, a.options.form === 'hermit' ? { up: 8 * c - 10 * clap } : { up: 10 * c - 14 * clap, curl: -84 * clap });
    for (const l of crawlerOf(p.skel).walk) point(p, l, air, { way: 56 - 8 * +l.slice(1), up: -20, far: 0.86 });
    for (const s of ['L', 'R']) point(p, s + 'A', air, { way: 80, up: 2, far: 0.98 });
    feel(p, { up: -6 * air, out: -22 * air, curl: -8 * air });
    p.blink(0.8 * hold(t, 0.2, 0.3, 0.4, 0.6));
  }, { marks: { leap: 0.26, land: 1.02 }, tempo: false }),
};
/** Down flat with sand over it: `k` how far down it is, `sand` how much of the heap there is. */
function buried(p: APose, a: ClipContext, k: number, sand: number): void {
  drawIn(p, k, 0.28);
  squat(p, a, k, true);
  const m = crawlerOf(p.skel).mouth;
  bring(p, 'A', k, [0.13, m[1] - 0.03, m[2] - 0.0]);
  wrist(p, { out: -56 * k });
  feel(p, { up: 6 * k, out: 8 * k });
  if (sand > 0) show(p, 'Sand', SAND * lerp(0.42, 1, sand));
}
/** What is there in one clip only: a heap of sand, and three bubbles before its mouth. */
function props(k: Kit): void {
  const info = crawlerOf(k.skel), c = new Vector3(...k.j('Body')), low = Math.min(...info.probes.map((q) => q.at.y)), top = Math.max(...info.probes.filter((q) => q.bone <= k.skel.index.Head).map((q) => q.at.y)), h = c.y - low, high = Math.min(0.24, (top - low) * 0.93), R = Math.max(...info.joints.legs.map((l) => l.hip[0] + Math.cos((l.way * Math.PI) / 180) * l.foot)) * 0.86, s = k.on('Sand'), tail = info.joints.abdomen, front = info.mouth[2] + 0.12, back = info.joints.tail ? 0 : tail && tail.length > 3 ? tail[2][1] : tail && tail.length > 2 ? tail[1][1] - 0.1 : -R, rz = Math.max(R * 0.92, (front - back) / 2), cz = (front + back) / 2;
  // (deeper than the ground, so that it stands in it while it grows)
  const prof: [number, number][] = [[1.12, -0.5], [1.06, 0], [0.98, 0.2], [0.84, 0.52], [0.64, 0.82], [0.4, 0.97], [0.18, 1.0], [0.0005, 1.02]];
  sheet(k.sink('sand'), 9, k.n(28), (u, v, out) => { const q = v * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(q)), r = lerp(prof[i][0], prof[i + 1][0], q - i) * R, y = lerp(prof[i][1], prof[i + 1][1], q - i), a = u * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, b = 1 + 0.12 * (noise(x, y, z, 0.13, 3) - 0.5) * (r > 0.02 ? 1 : 0); out.set(c.x + (x * b) / SAND, c.y + ((y < 0 ? y * 0.3 : y * high * (0.9 + 0.35 * noise(x, 0, z, 0.1, 8))) - h) / SAND, c.z + ((z * b * rz) / R + cz) / SAND); }, () => s, (p) => p.clone().sub(c).add(new Vector3(0, h / SAND, 0)));
  const m = new Vector3(...k.j('Bubble1'));
  for (const [i, x, y, r] of [[1, 0.075, 0.1, 0.046], [2, -0.08, 0.07, 0.054], [3, 0.0, 0.17, 0.038]]) { const at = m.clone().add(new Vector3(x, y, 0.185).multiplyScalar(1 / FROTH)); ball(k.sink('bubble'), new Matrix4().makeScale(r / FROTH, r / FROTH, r / FROTH).setPosition(at), k.on('Bubble' + i), { rows: 9, cols: 12 }); k.bead('glint', at.clone().add(new Vector3(-0.4 * r, 0.5 * r, 0.72 * r).multiplyScalar(1 / FROTH)), (r * 0.16) / FROTH, k.on('Bubble' + i), { rows: 4, cols: 6 }); }
}

/** What a hermit's house has on it for other things: a loop round it to tie them to. */
const LOOP = new WeakMap<Kit, Vector3[]>();
/** Two ropes round it before and behind what lies on its back (round the house of a hermit), `deep` apart; and where they lie on the back: [front, behind]. */
function ropes(k: Kit, channel: string, deep: number, r: number): void {
  const a = k.need('saddle'), loop = LOOP.get(k), y = k.j('Body')[1];
  if (loop) { k.cord(channel, loop, r, k.on('Abdomen'), { closed: true, caps: false, cols: 6 }); return; }
  for (const g of [1, -1]) k.strap(channel, [0, y, a.at.z + g * deep], [0, 0, 1], { wide: r * 2, thick: r * 1.7, round: true, off: r * 0.2, skin: k.trunkAt });
}
const basis = (x: Vector3, y: Vector3, z: Vector3, at: Vector3): Matrix4 => new Matrix4().makeBasis(x, y, z).setPosition(at);
const WEAR: WearDef[] = [
  {
    id: 'crab-pirate-hat',
    label: 'Pirate hat',
    about: 'A captain\'s hat with gold braid and a skull, for whoever rules this pool.',
    slot: 'head',
    channels: { felt: { kind: 'felt', color: '#2a2730' }, braid: { kind: 'braid', color: '#e0b648' }, bone: { kind: 'plastic', color: '#f3ecd8' }, black: { kind: 'plastic', color: '#1b181e' } },
    build(k) {
      const a = k.need('hat'), r = Math.min(a.r * 0.66, 0.125), s = k.on(a.bone), m = k.stand('hat', { up: -r * 0.12, tilt: -4 }), P = (x: number, y: number, z: number) => new Vector3(x * r, y * r, z * r).applyMatrix4(m), dir = (x: number, y: number, z: number) => new Vector3(x, y, z).transformDirection(m);
      ball(k.sink('felt'), m.clone().multiply(new Matrix4().makeScale(r * 0.98, r * 1.02, r * 0.8)), s, { rows: 9, cols: 16 });
      // the brim, turned up before and behind and coming to a point on both sides
      const edgeAt = (u: number, g: number, v: number, o = 0): Vector3 => { const c = Math.sqrt(Math.max(0, 1 - u * u)), top = 0.34 + 1.12 * Math.pow(c, 0.8) + 0.16 * Math.exp(-((u / 0.2) ** 2)) * (g > 0 ? 1 : 0.4); return P(u * lerp(1.32, 1.72, v), lerp(0.02, top, v) - 0.1 * u * u, g * (0.84 * Math.pow(c, 0.7) + 0.05 + 0.16 * v * c + o)); };
      for (const g of [1, -1]) {
        for (const o of [1, -1]) sheet(k.sink('felt'), 6, 20, (u, v, out) => { out.copy(edgeAt(u * 2 - 1, g, v, 0.035 * o)); }, () => s, dir(0, 0, g * o));
        k.cord('braid', Array.from({ length: 17 }, (_, i) => edgeAt((i / 8 - 1) * 0.995, g, 1)), r * 0.07, s, { cols: 6 });
      }
      k.cord('braid', Array.from({ length: 13 }, (_, i) => { const u = i / 6 - 1, q = edgeAt(u * 0.86, 1, 0.8, 0.05); return q; }), [r * 0.02, r * 0.035], s, { cols: 5 });
      const c = edgeAt(0, 1, 0.5, 0.06), x = dir(1, 0, 0), y = dir(0, 1, -0.1), z = dir(0, 0.1, 1), at = (u: number, v: number, w = 0) => c.clone().addScaledVector(x, u * r).addScaledVector(y, v * r).addScaledVector(z, w * r);
      ball(k.sink('bone'), basis(x, y, z, at(0, 0.08)).multiply(new Matrix4().makeScale(r * 0.23, r * 0.21, r * 0.1)), s, { rows: 7, cols: 12 });
      ball(k.sink('bone'), basis(x, y, z, at(0, -0.12)).multiply(new Matrix4().makeScale(r * 0.13, r * 0.1, r * 0.09)), s, { rows: 6, cols: 10 });
      for (const g of [1, -1]) {
        ball(k.sink('black'), basis(x, y, z, at(0.09 * g, 0.05, 0.075)).multiply(new Matrix4().makeScale(r * 0.065, r * 0.075, r * 0.04)), s, { rows: 5, cols: 8 });
        k.cord('bone', [at(-0.4 * g, -0.27), at(0, -0.03, -0.03), at(0.4 * g, 0.2)], r * 0.045, s, { cols: 6 });
        for (const [e, f] of [[-1, -0.27], [1, 0.2]]) for (const h of [0.05, -0.05]) k.bead('bone', at(0.41 * g * e, f + h), r * 0.062, s, { rows: 5, cols: 7 });
      }
    },
  },
  {
    id: 'crab-bucket',
    label: 'Bucket',
    about: 'A child\'s tin pail, upside down. Found on the beach on a Sunday evening.',
    slot: 'head',
    channels: { pail: { kind: 'metal', color: '#d8402f' }, rim: { kind: 'metal', color: '#c9cdd0' }, star: { kind: 'plastic', color: '#f3d24a' } },
    build(k) {
      const a = k.need('hat'), r = Math.min(a.r * 0.6, 0.115), s = k.on(a.bone), m = k.stand('hat', { up: -r * 0.1, tilt: -9 }).multiply(new Matrix4().makeRotationZ(0.14)), P = (x: number, y: number, z: number) => new Vector3(x * r, y * r, z * r).applyMatrix4(m), side = (y: number) => lerp(1.08, 0.78, y / 1.6), on = (q: number, y: number, o = 0) => P(Math.sin(q) * (side(y) + o), y, Math.cos(q) * (side(y) + o));
      lathe(k.sink('pail'), [[r * 1.0, r * 0.05], [r * 1.08, 0], [r * 0.95, r * 0.7], [r * 0.93, r * 0.72], [r * 0.78, r * 1.56], [r * 0.72, r * 1.62], [r * 0.68, r * 1.56], [0.0005, r * 1.54]], m, s, { cols: 24 });
      for (const [y, w] of [[0.02, 0.055], [1.58, 0.045]]) k.cord('rim', Array.from({ length: 20 }, (_, i) => on((i / 20) * TAU, y, 0.02)), r * w, s, { closed: true, caps: false, cols: 6 });
      // its handle, hanging down behind, on two ears
      for (const g of [1, -1]) ball(k.sink('rim'), new Matrix4().makeScale(r * 0.05, r * 0.11, r * 0.11).setPosition(on((g * Math.PI) / 2, 0.24, 0.03)), s, { rows: 6, cols: 8 });
      k.cord('rim', Array.from({ length: 11 }, (_, i) => { const q = lerp(-1, 1, i / 10); return P(Math.sin((q * Math.PI) / 2) * 1.12, 0.24 + 0.42 * Math.cos((q * Math.PI) / 2), -1.2 * Math.cos((q * Math.PI) / 2)); }), r * 0.035, s, { cols: 6 });
      const pts = Array.from({ length: 10 }, (_, i) => { const q = (i / 10) * TAU, w = i % 2 ? 0.13 : 0.3; return [Math.sin(q) * w, Math.cos(q) * w]; });
      for (let i = 0; i < 10; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % 10]; k.cord('star', [on(x0 / 0.95, 0.86 + y0, 0.03), on((x0 + x1) / 1.9, 0.86 + (y0 + y1) / 2, 0.035), on(x1 / 0.95, 0.86 + y1, 0.03)], r * 0.035, s, { cols: 5 }); }
      ball(k.sink('star'), basis(new Vector3(1, 0, 0).transformDirection(m), new Vector3(0, 1, 0.17).transformDirection(m), new Vector3(0, -0.17, 1).transformDirection(m), on(0, 0.86, 0)).multiply(new Matrix4().makeScale(r * 0.17, r * 0.17, r * 0.05)), s, { rows: 6, cols: 10 });
    },
  },
  {
    id: 'crab-eyepatch',
    label: 'Eyepatch',
    about: 'For one eye. The other one sees twice as well with it, it says.',
    slot: 'face',
    channels: { patch: { kind: 'leather', color: '#26222a' }, cord: { kind: 'leather', color: '#4a3527' } },
    build(k) {
      const { eye } = plan(k.traits), e = new Vector3(...crawlerOf(k.skel).joints.eye), s = k.on('LeftStalk'), d = new Vector3(0.2, 0.02, 1).normalize(), x = new Vector3(0, 1, 0).cross(d).normalize(), y = new Vector3().crossVectors(d, x), r = eye * 1.1;
      // a shield that follows the ball, with a rim; its cord goes round behind
      const at = (u: number, v: number, o = 1) => { const q = u * TAU, w = v * 0.86 * (1 - 0.1 * Math.sin(q) + 0.06 * Math.sin(3 * q)); return e.clone().addScaledVector(x, Math.cos(q) * Math.sin(w) * r * o).addScaledVector(y, Math.sin(q) * Math.sin(w) * r * o).addScaledVector(d, Math.cos(w) * r * o); };
      sheet(k.sink('patch'), 6, 20, (u, v, out) => { out.copy(at(u, v, 1.045)); }, () => s, d, true);
      k.cord('patch', Array.from({ length: 18 }, (_, i) => at(i / 18, 1, 1.03)), eye * 0.075, s, { closed: true, caps: false, cols: 6 });
      const t = x.clone().addScaledVector(y, 0.42).normalize();
      k.cord('cord', Array.from({ length: 15 }, (_, i) => { const q = lerp(0.72, TAU - 0.72, i / 14); return e.clone().addScaledVector(d, Math.cos(q) * r * 1.06).addScaledVector(t, Math.sin(q) * r * 1.06); }), [eye * 0.045, eye * 0.1], s, { cols: 6 });
    },
  },
  {
    id: 'crab-bottle',
    label: 'Message in a bottle',
    about: 'Corked, with a letter in it, tied on with a bit of rope. It has been on the way for years.',
    slot: 'back',
    channels: { glass: { kind: 'glass', color: '#8fc9a8', opacity: 0.42 }, cork: { kind: 'leather', color: '#b98a58' }, paper: { kind: 'cloth', color: '#f0e2bd' }, tie: { kind: 'cloth', color: '#b8322f' }, rope: { kind: 'braid', color: '#c2a06a' } },
    build(k) {
      const a = k.need('saddle'), r = Math.min(0.062, a.r * 0.36), long = r * 4.6, s = k.on(a.bone), up = a.up.clone(), x = new Vector3(1, 0, -0.16).normalize(), ax = x.addScaledVector(up, -x.dot(up)).normalize(), c = a.at.clone().addScaledVector(up, r * 0.86), z = new Vector3().crossVectors(ax, up).normalize(), m = basis(z, ax, up, c.clone().addScaledVector(ax, -long * 0.5)), L = (f: number, h = 0, w = 0) => c.clone().addScaledVector(ax, (f - 0.5) * long).addScaledVector(up, h * r).addScaledVector(z, w * r);
      lathe(k.sink('glass'), [[0.0005, r * 0.3], [r * 0.6, r * 0.1], [r * 0.92, r * 0.12], [r, r * 0.4], [r, long * 0.58], [r * 0.82, long * 0.68], [r * 0.42, long * 0.77], [r * 0.36, long * 0.94], [r * 0.46, long * 0.95], [r * 0.46, long * 1.0], [r * 0.3, long * 1.0]], m, s, { cols: 20 });
      lathe(k.sink('cork'), [[0.0005, long * 0.93], [r * 0.3, long * 0.93], [r * 0.34, long * 1.06], [r * 0.28, long * 1.09], [0.0005, long * 1.09]], m, s, { cols: 12 });
      k.cord('paper', [L(0.12, -0.35), L(0.35, -0.32), L(0.58, -0.28)], r * 0.42, s, { cols: 12 });
      k.cord('tie', Array.from({ length: 12 }, (_, i) => L(0.35, -0.32 + 0.45 * Math.sin((i / 12) * TAU), 0.45 * Math.cos((i / 12) * TAU))), r * 0.07, s, { closed: true, caps: false, cols: 5 });
      const t = r * 0.13, deep = r * 1.35;
      ropes(k, 'rope', deep, t);
      for (const f of [0.2, 0.52]) k.cord('rope', Array.from({ length: 9 }, (_, i) => { const q = lerp(-2.15, 2.15, i / 8); return L(f, Math.cos(q) * 1.12 + (Math.abs(q) > 1.6 ? -0.1 : 0), Math.sin(q) * 1.12 * (Math.abs(q) > 1.6 ? 1.25 : 1)); }), t, s, { cols: 6 });
      const knot = L(0.52, 1.18);
      k.bead('rope', knot, t * 1.9, s, { rows: 5, cols: 8 });
      for (const g of [1, -1]) k.cord('rope', [knot, L(0.52 + 0.05 * g, 1.5, 0.2), L(0.52 + 0.11 * g, 1.28, 0.5)], t * 0.75, s, { cols: 5 });
    },
  },
  {
    id: 'crab-pearl',
    label: 'Pearl in its shell',
    about: 'The biggest pearl in the bay, carried about in half an oyster. Nobody is to touch it.',
    slot: 'back',
    channels: { shell: { kind: 'plastic', color: '#c98f86' }, inside: { kind: 'plastic', color: '#f4e3dc' }, pearl: { kind: 'plastic', color: '#fbf4ea' }, shine: { kind: 'glow', color: '#ffffff' }, rope: { kind: 'braid', color: '#7f9a5a' } },
    build(k) {
      const a = k.need('saddle'), r = Math.min(0.115, a.r * 0.62), s = k.on(a.bone), z = a.ahead.clone().addScaledVector(a.up, -a.ahead.dot(a.up)).normalize(), x = new Vector3().crossVectors(a.up, z).normalize(), hinge = a.at.clone().addScaledVector(z, -r * 0.8).addScaledVector(a.up, r * 0.12);
      // both halves: a fan of ribs from the hinge, dished; the upper one stands open behind
      for (const lid of [0, 1]) {
        const q = lid ? 1.32 : 0.1, f = z.clone().multiplyScalar(Math.cos(q)).addScaledVector(a.up, Math.sin(q)), n = new Vector3().crossVectors(f, x).normalize().multiplyScalar(lid ? 1 : -1), at = (u: number, v: number, o: number) => { const w = (u - 0.5) * 2.5, d = r * 1.75 * v * (0.86 + 0.14 * Math.cos(w)) * (1 + 0.035 * Math.cos(w * 9.2) * v), h = Math.sin(Math.PI * Math.min(1, v * 0.92 + 0.02)) * r * 0.36 * Math.cos(w * 0.62) + r * 0.02 * Math.cos(w * 9.2) * v; return hinge.clone().addScaledVector(f, Math.cos(w) * d).addScaledVector(x, Math.sin(w) * d * 0.86).addScaledVector(n, lid ? h + o : -h * 0.7 - o); };
        sheet(k.sink('shell'), 10, 30, (u, v, out) => { out.copy(at(u, v, r * 0.045)); }, () => s, n.clone().multiplyScalar(lid ? 1 : -1));
        sheet(k.sink('inside'), 10, 30, (u, v, out) => { out.copy(at(u, v, 0)); }, () => s, n.clone().multiplyScalar(lid ? -1 : 1));
        k.cord('shell', Array.from({ length: 25 }, (_, i) => at(i / 24, 1, r * 0.02)), r * 0.04, s, { cols: 5 });
      }
      const c = hinge.clone().addScaledVector(z, r * 0.92).addScaledVector(a.up, r * 0.42);
      k.bead('pearl', c, r * 0.45, s, { rows: 14, cols: 20 });
      k.bead('shine', c.clone().addScaledVector(new Vector3(0.3, 0.75, 0.55).normalize(), r * 0.43), [r * 0.09, r * 0.06, r * 0.07], s, { rows: 5, cols: 8 });
      ropes(k, 'rope', r * 0.5, r * 0.07);
    },
  },
  {
    id: 'crab-gloves',
    label: 'Boxing gloves',
    about: 'Laced up, for a crab that wants to fight fair.',
    slot: 'feet',
    channels: { glove: { kind: 'leather', color: '#c9302c' }, cuff: { kind: 'cloth', color: '#f0e9d8' }, lace: { kind: 'cloth', color: '#f6f2e6' } },
    build(k) {
      const info = crawlerOf(k.skel), over0 = info.ways.clawOver;
      k.sides((s, side) => {
        const { tip, r } = info.claws[s > 0 ? 0 : 1], c = k.skel.at[k.skel.index[side + 'Claw']], h = k.skel.at[k.skel.index[side + 'Finger']], len = tip.length(), z = tip.clone().normalize(), x = new Vector3().crossVectors(z, new Vector3(over0[0] * s, over0[1], over0[2])).normalize(), y = new Vector3().crossVectors(x, z).normalize().negate();
        if (y.dot(new Vector3(over0[0] * s, over0[1], over0[2])) < 0) y.negate();
        const at = (a: number, b: number, d = 0) => c.clone().addScaledVector(z, a * len).addScaledVector(y, b * r).addScaledVector(x, d * r), claw = k.on(side + 'Claw'), fat = 1.06 + 0.35 * clamp(1.2 - r / 0.07, 0, 1);
        // the mitt over the palm and the finger that is one with it; the thumb of it is on the other finger
        ball(k.sink('glove'), basis(x, y, z, at(0.62, -0.2)).multiply(new Matrix4().makeScale(r * 0.98 * fat, r * 0.98 * fat, len * 0.52)), claw, { rows: 14, cols: 20, warp: (p) => { const v = p.z; p.x *= 1 + 0.12 * v; p.y *= 1 + 0.1 * v; } });
        const f = k.on(side + 'Finger'), t0 = h.clone().addScaledVector(y, r * 0.12), turn = info.ways.clawOpen * (Math.PI / 180), way = z.clone().multiplyScalar(Math.cos(turn)).addScaledVector(y, Math.sin(turn));
        ball(k.sink('glove'), basis(x, new Vector3().crossVectors(way, x).normalize(), way, t0.clone().addScaledVector(way, len * 0.26)).multiply(new Matrix4().makeScale(r * 0.52 * fat, r * 0.5 * fat, len * 0.38)), f, { rows: 10, cols: 14 });
        k.cord('glove', Array.from({ length: 16 }, (_, i) => { const q = (i / 16) * TAU; return at(0.62 + 0.525 * Math.cos(q), -0.2 + 0, 0).addScaledVector(x, 0).addScaledVector(y, Math.sin(q) * r * 1.0 * fat * (1 + 0.1 * Math.cos(q))); }), r * 0.03, claw, { closed: true, caps: false, cols: 5 });
        // its cuff, padded, and the laces on it
        const cuff = basis(x, z, y, at(0, 0)), R = r * 0.66 * fat;
        lathe(k.sink('cuff'), [[R * 0.7, -len * 0.14], [R * 0.98, -len * 0.13], [R * 1.08, -len * 0.04], [R * 1.1, len * 0.12], [R * 1.04, len * 0.2], [R * 0.8, len * 0.22]], cuff, claw, { cols: 18 });
        for (let i = 0; i < 3; i++) for (const g of [1, -1]) k.cord('lace', [-1, 0, 1].map((e) => at(-0.08 + 0.09 * i + 0.035 * e * g, 0, 0).addScaledVector(y, R * 1.12 * Math.cos(e * 0.34)).addScaledVector(x, R * 1.12 * Math.sin(e * 0.34))), r * 0.045, claw, { cols: 5 });
        for (const g of [1, -1]) k.cord('lace', [at(-0.1, (R * 1.12) / r), at(-0.16, (R * 1.3) / r, 0.3 * g), at(-0.24, (R * 1.02) / r, 0.55 * g), at(-0.14, (R * 1.12) / r, 0.42 * g), at(-0.1, (R * 1.12) / r)], r * 0.035, claw, { cols: 5 });
      });
    },
  },
  {
    id: 'crab-flag',
    label: 'Flag from a sandcastle',
    about: 'The castle is gone. The flag was saved.',
    slot: 'tail',
    channels: { pole: { kind: 'leather', color: '#c79a62' }, flag: { kind: 'cloth', color: '#e8b93a' }, mark: { kind: 'cloth', color: '#c9402f' }, blob: { kind: 'felt', color: '#dcc08c' } },
    build(k) {
      const a = k.need('pole'), s = k.on(a.bone), h = 0.3, up = a.up.clone(), z = new Vector3(0, 0, -1).addScaledVector(up, up.z).normalize(), P = (y: number, b: number, x = 0) => a.at.clone().addScaledVector(up, y * h).addScaledVector(z, b * h).add(new Vector3(x * h, 0, 0));
      k.cord('pole', [P(-0.06, 0), P(0.5, 0), P(1.02, 0)], h * 0.022, s, { cols: 7 });
      k.bead('pole', P(1.03, 0), h * 0.036, s, { rows: 6, cols: 8 });
      // stuck in a pat of sand
      lathe(k.sink('blob'), [[h * 0.2, -h * 0.05], [h * 0.17, h * 0.03], [h * 0.1, h * 0.085], [0.0005, h * 0.1]], basis(new Vector3().crossVectors(up, z).normalize(), up, z, a.at), s, { cols: 14 });
      // a pennant with a wave in it, a disc on it, hemmed
      const at = (u: number, v: number, o = 0) => P(lerp(0.96, 0.52, 0.5 + (v - 0.5) * (1 - u)) - 0.02 * u, 0.02 + u * 0.68, 0.045 * Math.sin(u * 5.6) * Math.min(1, u * 3) + o);
      for (const g of [1, -1]) sheet(k.sink('flag'), 8, 14, (u, v, out) => { out.copy(at(u, v, 0.006 * g)); }, () => s, new Vector3(g, 0, 0));
      k.cord('flag', [...Array.from({ length: 8 }, (_, i) => at(i / 7, 0)), ...Array.from({ length: 8 }, (_, i) => at(1 - i / 7, 1))], h * 0.011, s, { cols: 5 });
      for (const g of [1, -1]) k.cord('mark', Array.from({ length: 10 }, (_, i) => { const q = (i / 10) * TAU; return at(0.24 + 0.085 * Math.cos(q), 0.5 + 0.17 * Math.sin(q), 0.01 * g); }), [h * 0.006, h * 0.028], s, { closed: true, caps: false, cols: 5, up: new Vector3(1, 0, 0) });
    },
  },
];

registerSpecies({
  id: 'crab',
  label: 'Crab',
  about: 'Armour, claws and eyes on stalks: shore crabs that go sideways, a fiddler with one huge claw, a hermit in a borrowed house, and their long cousins with a tail.',
  group: 'water',
  plan: 'crawler',
  scale: 0.26,
  sliders: {
    legs: { label: 'Legs', min: 0.7, max: 2 },
    stout: { label: 'Stoutness of the legs', min: 0.5, max: 1.6 },
    wide: { label: 'Width', min: 0.75, max: 1.35 },
    long: { label: 'Length', min: 0.8, max: 1.3 },
    tall: { label: 'Height of the back', min: 0.65, max: 1.5 },
    claws: { label: 'Claws', min: 0.55, max: 1.6 },
    arms: { label: 'Length of the arms', min: 0.8, max: 1.8 },
    stalks: { label: 'Eye stalks', min: 0.4, max: 2.2 },
    eyes: { label: 'Eyes', min: 0.6, max: 1.5 },
    feelers: { label: 'Feelers', min: 0.3, max: 1.6 },
    thorns: { label: 'Thorns', min: 0, max: 2 },
    shell: { label: 'The house it carries', min: 0.7, max: 1.4 },
  },
  options: {
    form: { label: 'Build', values: ['crab', 'hermit', 'robber', 'lobster'] },
    outline: { label: 'Outline of the back', values: ['oval', 'square', 'pear'] },
    rim: { label: 'Edge of the back', values: ['teeth', 'crust', 'smooth'] },
    big: { label: 'Claws', values: ['alike', 'left', 'right', 'huge'] },
    house: { label: 'What it lives in (a hermit)', values: ['turban', 'spire', 'moon', 'tin'] },
    growth: { label: 'What grows on it', values: ['none', 'weed', 'barnacles'] },
  },
  patterns: ['mottled', 'plain', 'speckled', 'mosaic', 'bands'],
  shapedBy: ['seed'],
  colors: { shell: '#5f7a4a', light: '#e9dcb4', dark: '#2c3326', mark: '#c9b45a', legs: '#6f8450', claws: '#7a8a4c', tips: '#3a2f2a', eyes: '#c98a2e', feeler: '#a8583a', house: '#d9b98a', houseMark: '#a4573a' },
  breeds: {
    shore: { label: 'Shore crab', about: 'The one under every stone at low tide: green, quick and ready to fight anybody.', body: {}, options: { form: 'crab', outline: 'oval', rim: 'teeth', big: 'left' }, pattern: 'mottled' },
    edible: { label: 'Brown crab', about: 'Broad and heavy, with a rim like a pie\'s and black tips to its claws.', size: 1.5, body: { wide: 1.22, long: 1.12, tall: 1.12, claws: 1.3, legs: 0.86, stout: 1.15, stalks: 0.6, eyes: 0.95 }, options: { form: 'crab', outline: 'oval', rim: 'crust' }, pattern: 'plain', colors: { shell: '#b5653a', light: '#efd3a6', dark: '#4a241a', mark: '#d98a52', legs: '#a85634', claws: '#bd6b3c', tips: '#241a1a', eyes: '#8fa05a', feeler: '#8a3f2a' } },
    fiddler: { label: 'Fiddler crab', about: 'One claw as big as himself, to wave at the ladies with, and one to eat with.', size: 0.75, body: { wide: 0.92, tall: 1.2, legs: 1.05, stalks: 1.9, eyes: 1.05, claws: 1, stout: 0.9 }, options: { form: 'crab', outline: 'square', rim: 'smooth', big: 'huge' }, pattern: 'mosaic', colors: { shell: '#33406b', light: '#e7e2d2', dark: '#1a2038', mark: '#63b6c4', legs: '#8a3f3a', claws: '#e8833a', tips: '#f3dcae', eyes: '#d9a13a', feeler: '#7a4a3a' } },
    hermit: { label: 'Hermit crab', about: 'Soft behind, so it lives in what somebody else has left, and moves when that gets too tight.', size: 0.9, body: { claws: 1.02, eyes: 1.15, stalks: 1.5, stout: 1.1 }, options: { form: 'hermit', big: 'left', house: 'turban' }, pattern: 'speckled', colors: { shell: '#c9593a', light: '#f3d7b0', dark: '#5a241c', mark: '#f0a878', legs: '#cf6240', claws: '#d4603c', tips: '#f2e6cf', eyes: '#3f8f9a', feeler: '#e08a4a', house: '#d9b98a', houseMark: '#a4573a' } },
    coconut: { label: 'Coconut crab', about: 'A hermit that has outgrown every shell there is. It climbs palms and carries off whatever is not tied down.', size: 2, body: { claws: 1.3, legs: 1.15, stout: 1.25, eyes: 0.9, stalks: 0.6, feelers: 0.9, tall: 1.05 }, options: { form: 'robber', big: 'left' }, pattern: 'bands', colors: { shell: '#5b4a78', light: '#d8b7a0', dark: '#2a2038', mark: '#c2694a', legs: '#544a7c', claws: '#6a4a72', tips: '#251c2c', eyes: '#d2583a', feeler: '#c65a3c' } },
    spidercrab: { label: 'Spider crab', about: 'Legs without end and a small thorny body, which it hides under weed that it plants there itself.', size: 1.3, body: { legs: 1.75, stout: 0.95, wide: 0.78, long: 1.12, tall: 1.35, claws: 0.72, arms: 1.7, stalks: 0.75, thorns: 1.2 }, options: { form: 'crab', outline: 'pear', rim: 'smooth', growth: 'weed' }, pattern: 'bands', colors: { shell: '#c8542f', light: '#f2d3a2', dark: '#5e2318', mark: '#f0b26a', legs: '#d2643a', claws: '#cf5c34', tips: '#f3e6cf', eyes: '#4f8a6a', feeler: '#a8442c' } },
    lobster: { label: 'Lobster', about: 'Blue-black in the sea, whatever the cook says, with a crusher on one arm and a cutter on the other.', size: 1.8, body: { claws: 1.5, feelers: 1.3, stout: 0.95, stalks: 0.7 }, options: { form: 'lobster', big: 'left' }, pattern: 'speckled', colors: { shell: '#2f4a6e', light: '#e0a27a', dark: '#141f33', mark: '#7fa3bf', legs: '#3c5878', claws: '#34507a', tips: '#d9875a', eyes: '#c98a2e', feeler: '#c2542f' } },
    crayfish: { label: 'Crayfish', about: 'The lobster of the brook, no longer than a hand, under a root with its feelers out.', size: 0.8, body: { claws: 0.92, feelers: 0.95, legs: 0.95, tall: 1.08, stalks: 0.8, eyes: 1.12, arms: 1.05 }, options: { form: 'lobster' }, pattern: 'mottled', colors: { shell: '#8a5a34', light: '#ecd3a0', dark: '#3c2416', mark: '#b98a4a', legs: '#94683e', claws: '#9a5a34', tips: '#c9452e', eyes: '#6f8f4a', feeler: '#a8442e' } },
  },
  skeleton(t) {
    const { form, b } = plan(t), s = crawler(onLegs(bones(t), b('legs')), form === 'crab' ? { head: 0.12, sideways: true, jaw: [0, 46, 0], clawOver: [0.12, 1, 0], plumb: ['Bubble1', 'Bubble2', 'Bubble3'] } : { head: 0.35, jaw: [0, 40, 0], clawOver: form === 'lobster' ? [-1, 0.12, 0] : [0.12, 1, 0], plumb: ['Bubble1', 'Bubble2', 'Bubble3'] });
    s.bone('Sand', 'Tow', s.j('Body'));
    const m = crawlerOf(s).mouth;
    for (const n of [1, 2, 3]) s.bone('Bubble' + n, 'Head', [0, m[1] + 0.02, m[2] - 0.045]);
    return s;
  },
  flesh(k) {
    const f = k.flesh, t = k.traits, { form, W, D, H, b, eye } = plan(t), B = k.local('Body'), J = crawlerOf(k.skel).joints, st = b('stout'), rim = k.opt('rim');
    f.cell = 0.0112;
    if (form === 'crab') {
      // (across, not along: a form has to be longer than it is wide) at each place its front and its back edge and its height
      const outline = k.opt('outline'), prof: [number, number, number, number][] = outline === 'square' ? [[0, 1, -1, 1], [0.4, 1, -0.98, 0.97], [0.7, 0.98, -0.86, 0.84], [0.88, 0.93, -0.58, 0.62], [0.97, 0.78, -0.2, 0.4]] : outline === 'pear' ? [[0, 1.2, -1, 1.06], [0.24, 1.04, -0.99, 1.04], [0.46, 0.62, -0.92, 0.92], [0.72, 0.28, -0.74, 0.7], [0.93, -0.02, -0.42, 0.4]] : [[0, 1, -1, 1], [0.34, 0.99, -0.94, 0.97], [0.6, 0.87, -0.76, 0.84], [0.82, 0.64, -0.46, 0.6], [0.95, 0.4, -0.12, 0.36]], y = -0.012;
      const across = (r: (h: number, half: number) => [number, number, number], up = 0, x1 = 1, z1 = 1) => [...prof.slice(1).reverse().map((q) => [-1, q] as const), ...prof.map((q) => [1, q] as const)].map(([g, [x, a, c, h]]) => ({ p: B(g * x * W * x1, y + up, ((a + c) / 2) * D * z1), r: r(h, ((a - c) / 2) * D * z1) }));
      if (outline === 'pear') {
        f.ball({ part: 'shell', bone: 'Body', at: B(0, y + 0.03, -0.26 * D), r: [W * 0.98, H * 0.72, 0.78 * D], k: 0.02 });
        f.ball({ part: 'shell', bone: 'Body', at: B(0, y + 0.02, 0.44 * D), r: [W * 0.66, H * 0.6, 0.72 * D], k: 0.07 });
        f.ball({ part: 'belly', bone: 'Body', at: B(0, y - 0.045, 0), r: [W * 0.72, 0.05, 0.84 * D], k: 0.03 });
      } else {
        // (one form for the back and the belly: two flat ones, one on the other, take three times as long to mesh)
        f.tube({ part: 'shell', bones: ['Body'], k: 0.012, cap: 0.5, e: 1.85, side: [0, 0, 1], keys: across((h, half) => [half, h * H, 0.052 * h + 0.036]) });
      }
      const front = (x: number): number => { const i = Math.max(0, prof.findIndex((q, j) => j < prof.length - 1 && x <= prof[j + 1][0])), [x0, z0] = prof[i], [x1, z1] = prof[i + 1]; return lerp(z0, z1, (x - x0) / (x1 - x0)) * D; };
      // its lobes: the stomach's, the heart's, the gills' on both sides, with grooves between them
      const top = (z: number) => y + H * lerp(1, 0.82, Math.abs(z));
      f.ball({ part: 'shell', at: B(0, top(0.35) - 0.03, 0.34 * D), r: [0.34 * W, 0.042, 0.36 * D], k: 0.03 });
      f.ball({ part: 'shell', at: B(0, top(-0.4) - 0.036, -0.42 * D), r: [0.22 * W, 0.042, 0.3 * D], k: 0.03 });
      f.both(() => {
        f.ball({ part: 'shell', at: B(0.52 * W, top(-0.25) - 0.062, -0.22 * D), r: [0.32 * W, 0.05, 0.5 * D], k: 0.03 });
        f.crease([B(0.4 * W, H * 0.72, 0.74 * D), B(0.36 * W, H * 0.95, 0.16 * D), B(0.2 * W, H, -0.06 * D), B(0.25 * W, H * 0.92, -0.4 * D), B(0.17 * W, H * 0.6, -0.84 * D)], 0.012, 0.014, 'shell');
        f.crease([B(0.36 * W, top(0.2) + 0.01, 0.16 * D), B(0.66 * W, top(0.2) - 0.02, 0.24 * D), B(0.95 * W, 0.0, 0.3 * D)], 0.009, 0.009, 'shell');
      });
      f.crease([B(-0.2 * W, top(0) + 0.01, -0.06 * D), B(0, top(0) + 0.01, -0.12 * D), B(0.2 * W, top(0) + 0.01, -0.06 * D)], 0.01, 0.012, 'shell');
      // teeth along its front edge, and lobes between the eyes
      if (rim !== 'smooth') {
        const n = rim === 'crust' ? 9 : 5, at = (a: number): [number, number] => { const x = lerp(0.42, 1.0, Math.sin(a * Math.PI * 0.5)); return [x * W, front(Math.min(x, 0.95))]; };
        f.both(() => { for (let i = 0; i < n; i++) { const [x, z] = at((i + 0.25) / n), a = lerp(62, 12, i / (n - 1)) * (Math.PI / 180), out = rim === 'crust' ? 0.009 : 0.026; if (rim === 'crust') f.ball({ part: 'rim', bone: 'Body', at: B(x + Math.cos(a) * out * 0.5, y + 0.005, z + Math.sin(a) * out * 0.5), r: 0.022, k: 0.006 }); else f.tube({ part: 'rim', bones: ['Body'], k: 0.012, keys: [{ p: B(x - 0.012, y + 0.002, z - 0.006), r: 0.021 }, { p: B(x + Math.cos(a) * out, y + 0.008, z + Math.sin(a) * out + 0.004), r: 0.0065 }] }); } });
      }
      for (const x of [-0.5, 0, 0.5]) f.ball({ part: 'rim', bone: 'Body', at: B(x * 0.026 * (W / 0.25), y + 0.012 + H * 0.24, D * 1.05 + (x ? 0 : 0.007)), r: [0.013, 0.012, 0.02], k: 0.01 });
      // under it the tail, folded forward: a flap in bands
      const yb = y - 0.099;
      f.tube({ part: 'flap', bones: ['Body'], k: 0.006, cap: 0.3, e: 3, keys: [{ p: B(0, yb + 0.012, -D * 0.74), r: [0.05, 0.014] }, { p: B(0, yb, -D * 0.5), r: [0.075, 0.014] }, { p: B(0, yb - 0.004, -D * 0.1), r: [0.062, 0.014] }, { p: B(0, yb, D * 0.42), r: [0.02, 0.012] }] });
      for (const z of [-0.6, -0.36, -0.12, 0.12]) f.crease([B(-0.07, yb - 0.02, z * D), B(0, yb - 0.022, z * D), B(0.07, yb - 0.02, z * D)], 0.008, 0.008, 'flap');
      f.tube({ part: 'face', bones: ['Head'], k: 0.014, e: 3, keys: [{ p: B(-0.3 * W, -0.028, D * 0.92), r: [0.03, 0.036, 0.04] }, { p: B(0, -0.028, D * 0.97), r: [0.03, 0.036, 0.045] }, { p: B(0.3 * W, -0.028, D * 0.92), r: [0.03, 0.036, 0.04] }], side: [0, 0, 1] });
    } else {
      const [cy, cz] = J.head, z1 = J.eye[2] - 0.03, z0 = form === 'lobster' ? -0.13 : form === 'robber' ? -0.1 : -0.05, up = (v: number, w: number, h: number) => ({ p: [0, lerp(B(0, 0, 0)[1], cy, v), lerp(z0, z1, v)] as V3, r: [w * W, h * H, 0.8 * h * (0.055 + 0.012 * b('wide'))] as [number, number, number] });
      f.tube({ part: 'shell', bones: ['Body', 'Head'], k: 0.012, cap: 0.4, e: 2.3, keys: form === 'robber' ? [up(0, 1.1, 0.84), up(0.24, 1.25, 1), up(0.5, 1, 1.02), up(0.8, 0.78, 0.86), up(1, 0.44, 0.5)] : [up(0, 0.84, 0.84), up(0.22, 1, 1), up(0.55, 1, 1.04), up(0.84, 0.76, 0.82), up(1.0, 0.42, 0.42)] });
      // the groove across its neck, and a seam down its back; a beak between the eyes
      const g = lerp(z0, z1, 0.56), yt = B(0, 0, 0)[1] + H;
      f.both(() => f.crease([[0, yt + 0.01, g - 0.055], [W * 0.62, yt - H * 0.24, g - 0.02], [W * 1.02, B(0, 0, 0)[1], g + 0.045]], 0.012, 0.014, 'shell'));
      f.crease([[0, yt + 0.02, g - 0.06], [0, yt + 0.02, z0 + 0.02]], 0.009, 0.01, 'shell');
      f.tube({ part: 'rim', bones: ['Head'], k: 0.016, keys: [{ p: [0, cy + H * 0.62, z1 - 0.06], r: 0.024 }, { p: [0, cy + H * 0.5, z1 + 0.02], r: 0.015 }, { p: [0, cy + H * 0.52, z1 + (form === 'lobster' ? 0.085 : 0.045)], r: 0.005 }] });
      const names = k.skel.roles.back, pts = J.abdomen!, end = pts[pts.length - 1];
      if (form === 'lobster') {
        // the tail in rings, each under the one before it, and the fan at its end
        const n = 6, line = (v: number): V3 => { const q = v * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(q)); return [0, lerp(pts[i][0], pts[i + 1][0], q - i), lerp(pts[i][1], pts[i + 1][1], q - i)]; };
        for (let i = n - 1; i >= 0; i--) { const v = i / n, w = lerp(0.94, 0.62, v) * W, h = lerp(0.9, 0.6, v) * H, a = line(v), c = line((i + 1.12) / n); f.tube({ part: 'ring' + i, bones: [names[Math.min(names.length - 1, Math.floor(v * names.length + 0.01))]], k: 0.003, cap: 0.3, e: 2.4, keys: [{ p: [0, a[1], a[2] + 0.012], r: [w * 0.9, h * 0.86, 0.045] }, { p: [0, lerp(a[1], c[1], 0.75), lerp(a[2], c[2], 0.75)], r: [w * 1.04, h * 1.02, 0.05] }, { p: c, r: [w * 0.9, h * 0.84, 0.04] }] }); }
        const e = names[names.length - 1], fan = (x: number, a: number, long: number, w: number) => { const d: V3 = [Math.sin(a) * long, -0.03, -Math.cos(a) * long]; f.tube({ part: 'fan', bones: [e], k: 0.006, side: [Math.cos(a), 0, Math.sin(a)], keys: [{ p: [x, end[0] + 0.004, end[1] + 0.02], r: [w * 0.5, 0.013] }, { p: [x + d[0] * 0.6, end[0] + d[1] * 0.6, end[1] + d[2] * 0.6], r: [w, 0.011] }, { p: [x + d[0], end[0] + d[1], end[1] + d[2]], r: [w * 0.86, 0.008] }] }); };
        fan(0, 0, 0.13, 0.038);
        f.both(() => { f.limb('fanA', 0.004, () => fan(0.03, 0.5, 0.135, 0.036)); f.limb('fanB', 0.004, () => fan(0.04, 0.98, 0.14, 0.034)); });
      } else if (form === 'robber') {
        const r = 0.155 * b('tall'), P = (v: number): V3 => (v < 0.5 ? [0, lerp(pts[0][0], pts[1][0], v * 2), lerp(pts[0][1], pts[1][1], v * 2)] : [0, lerp(pts[1][0], end[0], v * 2 - 1), lerp(pts[1][1], end[1], v * 2 - 1)]);
        f.tube({ part: 'tail', bones: names, k: 0.014, keys: [{ p: P(0), r: [r * 0.82, r * 0.7, r * 0.62] }, { p: P(0.42), r: [r * 1.04, r * 0.96, r * 0.8] }, { p: P(0.8), r: [r * 0.84, r * 0.8, r * 0.66] }, { p: P(1), r: [r * 0.4, r * 0.4, r * 0.4] }] });
        for (const v of [0.14, 0.36, 0.58, 0.78]) { const p = P(v), a = lerp(0.1, -0.75, v); f.crease(Array.from({ length: 9 }, (_, i) => { const q = lerp(-1.75, 1.75, i / 8); return [Math.sin(q) * r * 1.05, p[1] + Math.cos(q) * r * Math.cos(a), p[2] + Math.cos(q) * r * Math.sin(a) * 0.9] as V3; }), 0.013, 0.016, 'tail'); }
      } else f.ball({ part: 'soft', bone: 'Abdomen', at: [0, pts[0][0] + 0.01, pts[0][1] - 0.05], r: [0.062, 0.06, 0.08], k: 0.02 });
      f.ball({ part: 'face', bone: 'Head', at: [0, cy - 0.028, z1 - 0.015], r: [0.055, 0.045, 0.05], k: 0.016 });
    }
    // the outer jaws, shut like a pair of doors
    const [h0, h1] = J.jaws!;
    f.both(() => f.limb('jaw', 0.004, () => f.tube({ part: 'jaw', bones: ['LeftJaw'], k: 0.004, e: 2.8, cap: 0.4, keys: [{ p: [0.03, h0[1] + 0.008, h0[2] + 0.014], r: [0.027, 0.014] }, { p: [0.031, lerp(h0[1], h1[1], 0.5), h1[2] + 0.006], r: [0.028, 0.015] }, { p: [0.024, h1[1] + 0.006, h1[2]], r: [0.02, 0.012] }] })));
    // the stalks
    const s = J.stalk![0], e = J.eye;
    f.both(() => f.limb('stalk', 0.008, () => f.tube({ part: 'stalk', bones: ['LeftStalk'], k: 0.006, keys: [{ p: s, r: thick(k, 0.026) }, { p: [lerp(s[0], e[0], 0.5), lerp(s[1], e[1], 0.5), lerp(s[2], e[2], 0.5)], r: thick(k, 0.019) }, { p: [lerp(s[0], e[0], 0.9), lerp(s[1], e[1], 0.9), lerp(s[2], e[2], 0.9) - eye * 0.2], r: thick(k, eye * 0.62) }] })));
    legs(k, (i) => ({ ...LEGS.crab, r: 0.039 * st * (form === 'crab' ? 1 : form === 'robber' ? 1 : 0.68) * [1, 1.02, 0.98, 0.86][i] * (form === 'hermit' && i === 2 ? 0.8 : 1) }));
    const z = b('claws'), r = (form === 'robber' ? 0.036 : form === 'lobster' ? 0.027 : 0.034);
    pincers(k, (side) => { const q = J.arms!.size![side === 'Left' ? 0 : 1] / z; return form === 'lobster' ? { arm: r, fore: r * 1.15, palm: [0.056, 0.042 * (q > 1 ? 1.15 : 1)], finger: 0.52, bow: 0.16 } : { arm: r * Math.min(1.5, Math.sqrt(q * z)), fore: r * 1.2 * Math.min(1.6, Math.sqrt(q * z)), palm: [0.041, 0.064], finger: 0.5, bow: q > 1.5 ? 0.34 : 0.22 }; });
  },
  fine: (_x, y, z, k) => (z > k.j('Head')[2] && y > 0.12 ? 1.3 : 1),
  fur: null,
  paint(p, c, t) {
    const seed = t.seed, l = legOf(p), n = noise(p.x, p.y, p.z, 0.05, seed);
    if (p.on === 'house' || p.on === 'houseBand' || p.on === 'houseIn') {
      p.set(p.on === 'houseBand' ? c.houseMark : c.house).tone(0.9 + 0.22 * n);
      if (p.on === 'houseIn') p.set(c.light);
      else p.mix(c.houseMark, 0.5 * edge(cloud(p.x, p.y, p.z, 0.08, seed + 4), 0.62, 0.05)).mix(c.dark, 0.3 * edge(cloud(p.x, p.y, p.z, 0.05, seed + 7), 0.68, 0.05)).mix([1, 1, 1], 0.55 * gloss(p, 15));
      return;
    }
    const claw = p.part === 'palm' || p.part === 'finger' || p.part === 'forearm' || p.part === 'arm', shell = /^(shell|rim|ring\d|tail|fan)$/.test(p.part);
    if (l) {
      p.set(c.legs).mix(c.light, 0.55 * p.under(-35, 30));
      if (t.pattern === 'bands') p.mix(c.mark, 0.85 * edge(p.s, 0.3, 0.04) * (1 - edge(p.s, 0.62, 0.04)) * (l.piece === 'coxa' ? 0 : 1));
      if (l.piece === 'foot') p.mix(c.tips, 0.9 * edge(p.s, 0.72, 0.1));
      if (l.piece !== 'coxa') p.mix(c.light, 0.6 * joints(p, 0.05));
    } else if (claw) {
      const tip = (p.part === 'palm' ? edge(p.s, 0.74 + 0.05 * n, 0.03) : p.part === 'finger' ? edge(p.s, 0.3 + 0.1 * n, 0.05) : 0);
      p.set(c.claws).mix(c.light, 0.75 * (p.part === 'palm' ? edge(-p.ny, 0.35, 0.3) : p.under(-30, 30))).mix(c.tips, tip);
      if (p.part === 'arm' || p.part === 'forearm') p.mix(c.light, 0.6 * joints(p, 0.05));
    } else if (shell) p.set(c.shell);
    else if (p.part === 'stalk') p.set(c.shell).mix(c.light, 0.4 + 0.3 * rings3(p.s));
    else if (p.part === 'jaw') p.set(c.shell).mix(c.light, 0.3).mix(c.dark, 0.6 * (1 - edge(Math.abs(p.s - 0.42), 0.04, 0.03)));
    else p.set(c.light).mix(c.shell, p.part === 'face' ? 0.55 : 0.12);
    if (shell || claw || l) {
      const top = edge(p.ny, -0.1, 0.4), limb = !shell;
      if (t.pattern === 'mottled') p.mix(c.dark, 0.5 * top * edge(cloud(p.x, p.y, p.z, limb ? 0.05 : 0.1, seed), 0.58, 0.05)).mix(c.mark, 0.7 * top * edge(cloud(p.x, p.y, p.z, 0.07, seed + 5), 0.62, 0.04));
      if (t.pattern === 'speckled') { const d = cells(p.x, p.y, p.z, limb ? 0.024 : 0.034, seed, 0.9); p.mix(c.mark, 0.85 * top * (1 - edge(d.d, 0.26 + 0.12 * n, 0.08))).mix(c.dark, 0.45 * top * edge(cloud(p.x, p.y, p.z, 0.12, seed), 0.6, 0.08)); }
      if (t.pattern === 'mosaic' && shell) p.mix(c.mark, top * edge(cloud(p.x, p.y, p.z, 0.075, seed), 0.52, 0.03)).mix(c.light, 0.8 * top * edge(cloud(p.x, p.y, p.z, 0.075, seed), 0.62, 0.03));
      if (t.pattern === 'bands' && shell) p.mix(c.mark, 0.8 * top * edge(cloud(p.x * 0.8, p.y, p.z * 1.6, 0.09, seed), 0.56, 0.04));
      if (shell) p.mix(c.dark, 0.3 * pits(p, 0.026, 0.2, seed) * top);
      if (shell && p.part !== 'fan') p.mix(c.light, (p.part === 'shell' ? 0.85 : 0.5) * (1 - edge(p.ny, -0.4, 0.2)));
    }
    if (p.part === 'fan') p.mix(c.mark, 0.6 * edge(p.s, 0.84, 0.04)).mix(c.dark, 0.35 * (1 - edge(Math.abs(p.round % 90), 5, 4)));
    if (/^ring/.test(p.part)) p.mix(c.dark, 0.55 * edge(p.s, 0.9, 0.05)).mix(c.mark, 0.4 * edge(p.s, 0.78, 0.03) * (1 - edge(p.s, 0.88, 0.03)));
    if (p.on === 'lid') p.set(c.shell).tone(1.12).mix(c.light, 0.1);
    p.on ||= 'skin';
    p.tone(0.94 + 0.12 * n).mix([1, 1, 1], 0.6 * gloss(p, claw || l ? 13 : 9));
  },
  channels: {
    feeler: { kind: 'plastic', color: 'feeler' }, thorn: { kind: 'plastic', color: 'light' }, nip: { kind: 'plastic', color: 'light' }, tin: { kind: 'metal', color: '#b7bcbf' }, label: { kind: 'stripe', color: 'houseMark' }, weed: { kind: 'leather', color: '#5f7a34', ink: false }, barnacle: { kind: 'plastic', color: '#e6dfcf' }, sand: { kind: 'felt', color: '#dcc08c' }, bubble: { kind: 'glass', color: '#cfeaf5', opacity: 0.35 },
  },
  parts(k) {
    const t = k.traits, { form, W, D, H, b, eye } = plan(t), J = crawlerOf(k.skel).joints, f = b('feelers'), thorns = b('thorns');
    k.eye({ at: J.eye, r: eye / (1 + 0.12 * t.toon), dir: [0.2, 0.06, 1], iris: 0.66, pupil: 0.58, lid: 14, rim: 0.14, glint: 0.26 });
    feelers(k, 'feeler', form === 'crab' ? [0.0075, 0.003] : [form === 'lobster' ? 0.012 : 0.009, 0.0035], { pieces: form === 'crab' ? 4 : Math.round(9 + 5 * f), knob: 0.3 });
    // the teeth of its claws
    for (const side of ['Left', 'Right'] as const) { const z = J.arms!.size![side === 'Left' ? 0 : 1], n = z > 1.5 ? 7 : 4; for (let i = 0; i < n; i++) k.bead('nip', clawEdge(k, side, lerp(0.2, 0.86, i / (n - 1))), 0.0095 * z * (1 - (0.5 * i) / n) * (i % 2 ? 0.8 : 1.15), k.on(side + 'Claw'), { rows: 5, cols: 7 }); }
    if (thorns > 0.15 && form === 'crab') {
      const o: V3 = k.local('Body')(0, 0, 0), row: Parameters<typeof spines>[2] = [];
      for (const [x, z, l] of [[0.2, 0.3, 1], [0.5, 0.0, 1.1], [0.62, -0.42, 1], [0.25, -0.2, 0.9], [0.28, -0.7, 1], [0.86, 0.1, 1.2], [0.8, -0.3, 1.1], [0.36, 0.62, 0.9]]) row.push({ from: [o[0], o[1] - 0.02, o[2] + z * D], way: [x * W, H * (1.1 - x), 0.01], len: 0.034 * thorns * l, r: 0.0085 * Math.sqrt(thorns) });
      if (b('thorns') !== 1 || k.opt('outline') === 'pear') spines(k, 'thorn', row, { cols: 6 });
    }
    if (form === 'hermit') house(k);
    growth(k);
    const y = k.j('Body')[1];
    if (form === 'crab') { const p = k.flesh.hit([0, y, D * 0.28], [0, 1, 0])!; k.anchor('hat', { bone: 'Body', at: p, up: [0, 1, 0.12], r: Math.min(0.17, W * 0.62) }); }
    { const z = form === 'crab' ? -0.6 * D : form === 'robber' ? k.j('Abdomen2')[2] : k.j('Abdomen')[2] + 0.02, p = k.flesh.hit([0, y, z], [0, 1, 0]); const q = k.flesh.hit([0, y, k.j('Head')[2] * (form === 'crab' ? 1 : 0.86)], [0, 1, 0]); if (form === 'hermit') k.anchor('hat', { bone: 'Head', at: [0, J.eye[1] + eye * 0.2, J.eye[2] - eye * 1.25], up: [0, 1, -0.12], r: 0.115 }); else if (q && form !== 'crab') k.anchor('hat', { bone: 'Head', at: q, up: [0, 1, -0.16], r: W * 1.25 }); if (p && form !== 'hermit') k.anchor('pole', { bone: form === 'robber' ? 'Abdomen' : 'Body', at: p, up: [0, 1, -0.3] }); }
    places(k, { neck: null, ...(form === 'crab' ? { saddle: [y, -0.12 * D], girth: [y, -0.12 * D] } : {}) });
    for (const p of HOUSED.get(k) ?? []) crawlerOf(k.skel).probes.push({ at: p, bone: k.skel.index.Abdomen });
    props(k);
  },
  manner: {},
  gaits: crawl(8),
  clips: alive(CLIPS),
  wear: WEAR,
  bare: ['neck', 'body'],
});
const rings3 = (s: number): number => { const v = s * 3, f = v - Math.floor(v); return edge(f, 0.5, 0.1); };

/** The house on a hermit's back: a shell wound about an axis that points back and up to its left, or a tin. */
function house(k: Kit): void {
  const kind = k.opt('house') || 'turban', z = k.b('shell'), a = new Vector3(...k.j('Abdomen')), skin = k.on('Abdomen');
  if (kind === 'tin') {
    // open to the front, its lid bent up over it
    const w = new Vector3(0.12, 0.26, -1).normalize(), x = new Vector3(0, 1, 0).cross(w).normalize(), y = new Vector3().crossVectors(w, x), r = 0.155 * z, long = 0.36 * z, o = a.clone().addScaledVector(y, r * 0.45).addScaledVector(w, -0.03), m = new Matrix4().makeBasis(x, w, new Vector3().crossVectors(x, w)).setPosition(o), P = (q: number, l: number, g = 1) => o.clone().addScaledVector(x, Math.sin(q) * r * g).addScaledVector(y, Math.cos(q) * r * g).addScaledVector(w, l * long);
    lathe(k.sink('tin'), [[r * 0.95, long * 0.5], [r * 0.95, 0.004], [r * 1.03, 0], [r * 1.03, 0.012], ...Array.from({ length: 13 }, (_, i): [number, number] => [r * (1 + (i % 2 ? 0.018 : 0)), long * lerp(0.06, 0.94, i / 12)]), [r * 1.03, long * 0.97], [r * 1.03, long], [r * 0.94, long], [r * 0.93, long * 0.97], [0.0005, long * 0.97]], m, skin, { cols: 28 });
    lathe(k.sink('label'), [[r * 1.0, long * 0.2], [r * 1.028, long * 0.21], [r * 1.028, long * 0.79], [r * 1.0, long * 0.8]], m, skin, { cols: 28 });
    const lid = (u: number, v: number) => P(0, 0).addScaledVector(y, r * v * (1.5 - 0.35 * v)).addScaledVector(w, -r * (0.75 * Math.sin(v * 2) + 0.05)).addScaledVector(x, r * 0.95 * (u * 2 - 1) * Math.sqrt(Math.max(0.02, 1 - (v * 2 - 1) ** 2)) * (v < 0.5 ? 1 : 1));
    for (const g of [1, -1]) sheet(k.sink('tin'), 10, 14, (u, v, out) => { out.copy(lid(u, v)).addScaledVector(w, 0.003 * g); }, () => skin, w.clone().multiplyScalar(g));
    k.anchor('saddle', { bone: 'Abdomen', at: P(0, 0.5), up: y, r: r });
    k.anchor('pole', { bone: 'Abdomen', at: P(0, 0.86), up: [0, 1, -0.2] });
    k.anchor('girth', { bone: 'Abdomen', at: P(0, 0.5, 0), r });
    LOOP.set(k, Array.from({ length: 20 }, (_, i) => P((i / 20) * TAU, 0.5, 1.05)));
    HOUSED.set(k, Array.from({ length: 24 }, (_, i) => P((i / 12) * TAU, i < 12 ? 0 : 1)));
    return;
  }
  const [turns, shrink, high, R, tube, rib, knob] = ({ turban: [3.4, 0.5, 0.42, 0.115, 0.125, 0.025, 0.16], spire: [5.2, 0.68, 0.62, 0.075, 0.095, 0.05, 0], moon: [2.8, 0.36, 0.22, 0.125, 0.145, 0, 0] } as Record<string, number[]>)[kind];
  const ax = new Vector3(0.5, 0.42, -0.62).normalize(), T = new Vector3(0, 0.12, 1).normalize(), u = new Vector3().crossVectors(T, ax).normalize(), v = new Vector3().crossVectors(ax, u).normalize();
  if (u.y > 0) (u.negate(), v.negate());
  // (`u` down: its mouth is the lowest place of it, and there the axis is just over it)
  const c0 = a.clone().add(new Vector3(0, 0.01, 0.015)).addScaledVector(u, -R * z), per = 24, rows = Math.round(turns * per), cols = k.n(22);
  const at = (th: number, ph: number, out = 1): Vector3 => {
    const g = Math.pow(shrink, th / TAU), lip = 1 + 0.16 * Math.exp(-th * 5), r = tube * z * g * lip * out * (1 + rib * Math.max(0, Math.sin(th * 9)) + (knob ? knob * Math.exp(-(((ph - 0.7) / 0.45) ** 2)) * Math.max(0, Math.sin(th * 5.5)) ** 2 : 0)), way = u.clone().multiplyScalar(Math.cos(th)).addScaledVector(v, -Math.sin(th));
    return c0.clone().addScaledVector(ax, high * z * (1 - g)).addScaledVector(way, R * z * g + Math.cos(ph) * r).addScaledVector(ax, Math.sin(ph) * r);
  };
  const strip = (on: string, p0: number, p1: number, n: number, from = 0, to = rows, inside = false) => k.coat(on, (sink) => {
    const P = new Float32Array((to - from + 1) * (n + 1) * 3), N = new Float32Array(P.length);
    for (let i = from; i <= to; i++) for (let j = 0; j <= n; j++) {
      const th = (i / per) * TAU, ph = lerp(p0, p1, j / n), p = at(th, ph, inside ? 0.86 : 1), m = at(th, ph, 0.2), q = ((i - from) * (n + 1) + j) * 3;
      P.set([p.x, p.y, p.z], q);
      m.sub(p).multiplyScalar(inside ? 1 : -1);
      N.set([m.x, m.y, m.z], q);
    }
    addGrid(sink, to - from + 1, n + 1, P, () => skin, { hint: N });
  });
  const band = [[0.45, 0.85], [1.35, 1.6]];
  let from = -Math.PI;
  for (const [p0, p1] of [...band, [Math.PI, Math.PI]]) { const n = Math.max(2, Math.round((cols * (p0 - from)) / TAU)); strip('house', from, p0, n); if (p1 > p0) strip('houseBand', p0, p1, 3); from = p1; }
  strip('houseIn', -Math.PI, Math.PI, cols, 0, 9, true);
  // where things go on it: its top, its point, a loop round it; and how low it is
  const tops = Array.from({ length: 60 }, (_, i) => ({ th: lerp(2, 4.4, i / 59), ph: 0 })).flatMap(({ th }) => [-0.6, -0.3, 0, 0.3, 0.6].map((ph) => ({ th, ph, p: at(th, ph) }))).reduce((m, q) => (q.p.y > m.p.y ? q : m)), end = at(turns * TAU, 0);
  k.anchor('saddle', { bone: 'Abdomen', at: tops.p.clone().add(new Vector3(0, -0.006, 0)), up: [0, 1, 0.1], r: 0.16 * z });
  k.anchor('pole', { bone: 'Abdomen', at: end, up: ax.clone().lerp(new Vector3(0, 1, 0), 0.6) });
  k.anchor('girth', { bone: 'Abdomen', at: c0, r: 0.24 * z });
  LOOP.set(k, Array.from({ length: 18 }, (_, i) => at(tops.th, (i / 18) * TAU, 1.03)));
  HOUSED.set(k, Array.from({ length: 40 }, (_, i) => at((i / 40) * 2 * TAU, (i % 5) * 0.4 - 0.8)));
}
const HOUSED = new WeakMap<Kit, Vector3[]>();
/** What has settled on it: ribbons of weed, or barnacles. On the house of a hermit, on the back of the others. */
function growth(k: Kit): void {
  const kind = k.opt('growth'), t = plan(k.traits), rnd = (i: number) => { const v = Math.sin(i * 127.1 + k.traits.seed * 31.7) * 43758.5; return v - Math.floor(v); };
  if (kind !== 'weed' && kind !== 'barnacles') return;
  const c = new Vector3(...k.j('Body')), n = kind === 'weed' ? 15 : 11;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + rnd(i), r = Math.sqrt((i + 0.6) / n) * 0.86, crab = t.form === 'crab', d = new Vector3(Math.cos(a) * r * (crab ? t.W : t.W * 0.9), t.H * 1.4, Math.sin(a) * r * (crab ? t.D : 0.11) - (crab ? 0 : 0.02)), p = k.flesh.hit(c.clone().add(new Vector3(d.x, 0.004, d.z)), [d.x * 0.7, t.H, d.z * 0.3], 0.5, true);
    if (!p) continue;
    const up = k.flesh.normal(p.x, p.y, p.z, new Vector3()), s = k.skinAt(p);
    if (kind === 'barnacles') { const q = 0.013 + 0.014 * rnd(i + 9), m = new Matrix4().makeBasis(new Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize(), up, new Vector3(1, 0, 0).addScaledVector(up, -up.x).normalize().cross(up)).setPosition(p); lathe(k.sink('barnacle'), [[q * 1.05, -q * 0.3], [q * 0.9, q * 0.35], [q * 0.55, q * 0.95], [q * 0.4, q * 0.92], [q * 0.3, q * 0.4], [0.0005, q * 0.3]], m, s, { cols: 9 }); continue; }
    for (let j = 0; j < 2; j++) { const w = a + j * 2.1 + rnd(i * 3 + j), l = 0.07 + 0.075 * rnd(i + j * 5), side = new Vector3(Math.cos(w), 0, Math.sin(w)), q = (f: number, o: number) => p.clone().addScaledVector(up, l * f * 0.75).addScaledVector(side, l * (0.28 * f + o)); k.cord('weed', [q(-0.05, 0), q(0.35, 0.08), q(0.7, -0.04), q(1, 0.16)], [0.0028, 0.0105 + 0.005 * rnd(j + i)], s, { cols: 5, up: side }); }
  }
}
