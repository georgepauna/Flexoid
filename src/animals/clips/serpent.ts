import { lerp, smoothstep, TAU } from '../../core/math';
import { GAITS } from '../gait';
import { APose, hold, keys, ramp, ring, wave } from '../pose';
import { breathe, carry, coiled, ease, flick, glide, gulp, Line, lying } from '../serpents';
import type { AnimalClip, ClipContext, ClipKind } from '../types';
import { registerPlan } from './index';

/**
 * What everything can do that lies on the ground its whole length. A clip is drawn on a `Line` (`serpents.ts`): lying
 * straight ahead at the start of every frame, made into bones at its end. Lengths are units, `l.long` all of it; how
 * far a thing of this kind bends, coils and rises is its `SerpentStyle`.
 */
const none = { down: 1, beats: {}, lift: 0 };
// (put here because gaits that only these have are of no use to anybody else. `stride` is the length of the wave as well: it cannot slip)
Object.assign(GAITS, { crawl: { ...none, time: 2.3, stride: 1.02 }, slither: { ...none, time: 1.02, stride: 1.12 }, creep: { ...none, time: 5.4, stride: 1.5 }, paddle: { ...none, time: 1.25, stride: 1.05 } });

export type LineFn = (p: APose, t: number, u: number, a: ClipContext, l: Line) => void;
/** A clip on a line. Your own are made with it too. */
export const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: LineFn, more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn: (p, t, u, a) => { const l = lying(p, t, u); fn(p, t, u, a, l); l.set(p); }, ...more });

/** The end of the tail, which is never quite still. */
export const twitch = (l: Line, much: number, at: number): Line => l.bend((s) => much * smoothstep(l.long * 0.84, l.long, s) * wave(at - s / l.long));
/** The head and what is behind it turned to a side, `long` units of it, degrees in all: the head goes first. */
export const peer = (l: Line, left: number, long = 0.5): Line => { l.nod.left += left * 0.35; return l.bend((s) => left * 0.65 * (1 - smoothstep(0, long, s))); };
/** Lying in a coil with its head on top, `k` of the way from lying at ease; `down` lays the head right down in the middle to sleep. */
export function nest(l: Line, k: number, down = 0, late = 0.6): Line {
  ease(l, 0, 1, 1 - k);
  coiled(l, k, { neck: 0.34 }, k > 0 && k < 1 ? late : 0);
  if (down > 0) l.bend((s) => 120 * down * k * smoothstep(0.62, 0.04, s));
  l.face = { left: lerp(0, 118 * down, k), up: 2 - 4 * down, tilt: 7 * down };
  return l;
}
/** Raised to threaten, `k` of the way from lying at ease: what stays down goes into a ring behind it, the tighter the more this one is on its guard. */
export function stand(l: Line, k: number, o: Parameters<Line['rear']>[1] = {}): Line {
  const g = l.style.guard, w = lerp(1.75, 1, g), long = o?.long ?? l.style.rear;
  ease(l, 0, 1, 1 - k);
  if (g > 0) coiled(l, k, { neck: long * 0.96, in: lerp(3.4, 2.3, g), out: l.style.coil[1] * w }, k > 0 && k < 1 ? 0.35 : 0);
  if (l.style.flag) l.lift((s) => -l.style.flag * k * smoothstep(l.long * 0.83, l.long * 0.93, s));
  l.rear(k, o);
  l.face = { left: (o?.way ?? 0) * 0.5 * k, up: 0 };
  return l;
}
/** Round on the spot: it goes along a ring about the origin that has a wave on it, and what carries it turns after it (`way` 1: to its left). */
function round(l: Line, u: number, way: 1 | -1): void {
  const waves = 5, R = Math.max(0.42, l.long / 5), A = 0.12 * R, on = (u * TAU) / waves, head = 1.05;
  const at = (s: number): [number, number] => { const q = s / R, r = R + A * Math.sin(waves * q); return [-r * Math.cos(q), r * Math.sin(q)]; };
  l.follow({ at }, (head + on) * R - l.skel.joint[l.skel.mid]);
  l.turn((-on * 180) / Math.PI);
  l.steady(0.35, 0.6, (head * 180) / Math.PI + 10);
  if (way < 0) l.mirror();
  carry(l, 0.1);
  l.nod.left += 14 * way;
}

/** Its mouth over something that lies before it, `k` of the way: the lower jaw level, the rest of the head thrown back. */
function maw(l: Line, k: number): void {
  ease(l);
  l.lift((s) => 19 * k * smoothstep(0.5, 0.12, s));
  l.face.up = 25 * k;
}

export const SERPENT: Record<string, AnimalClip> = {
  Stand: clip('Lie at ease', 'stand', 1, true, (_p, _t, _u, _a, l) => void ease(l)),
  Idle: clip('Lie about', 'stand', 6, true, (_p, t, u, _a, l) => {
    ease(l, 0, 1, 1 + 0.35 * wave(u + 0.1));
    breathe(l, u * 2);
    peer(l, 11 * wave(u) + 5 * wave(u * 2 + 0.2));
    twitch(l, 16 * hold(t, 2, 2.6, 4, 4.8), u * 6);
    flick(l, t, 0.7, 1.35, 4.1);
  }),
  LookAround: clip('Look about', 'stand', 7, true, (_p, t, u, _a, l) => {
    const k = hold(t, 0, 0.9, 5.9, 7), left = keys(t, [[0, 0], [0.8, 0], [1.6, 46], [2.8, 40], [3.8, -36], [5, -48], [6.1, 0], [7, 0]]);
    ease(l, 0, 1, 1 - k);
    l.rear(0.62 * k, { way: left * 0.45, long: l.style.rear * 0.8, high: 72 });
    l.face = { left: left * 0.85, up: 4 * k + 4 * wave(u * 2) };
    breathe(l, u * 3);
    twitch(l, 9, u * 3);
    flick(l, t, 1.9, 2.4, 4.3, 4.85);
  }),
  Alert: clip('Up and watchful', 'stand', 4, true, (_p, t, u, _a, l) => {
    stand(l, 0.86, { way: 5 * wave(u), long: l.style.rear * 0.94, high: 82 });
    l.face = { left: 6 * wave(u - 0.08), up: 3 };
    l.hood = 0.35;
    breathe(l, u * 3, 0.7);
    twitch(l, 7, u * 2);
    flick(l, t, 0.5, 1.05, 2.6);
  }),

  Walk: clip('Glide', 'move', 'crawl', true, (_p, t, u, a, l) => {
    glide(l, l.style.glide, a.gaits.crawl.stride, u);
    carry(l, l.style.carry * 1.5);
    l.nod.left += 5 * wave(u + 0.2);
    flick(l, t, 0.12);
  }),
  Run: clip('Glide fast', 'move', 'slither', true, (p, t, u, a, l) => {
    glide(l, l.style.dash, a.gaits.slither.stride, u, 0.6);
    carry(l, l.style.carry * 2.3, 0.55);
    l.nod.left += 4 * wave(u + 0.2);
    l.nod.up -= 3;
    p.blink(0.16);
  }),
  TurnLeft: clip('Turn on the spot, left', 'move', 'crawl', true, (_p, _t, u, _a, l) => round(l, u, 1)),
  TurnRight: clip('Turn on the spot, right', 'move', 'crawl', true, (_p, _t, u, _a, l) => round(l, u, -1)),
  Sneak: clip('Creep on its belly', 'move', 'creep', true, (p, t, u, a, l) => {
    // hardly a bend: the plates of the belly take it on, wave after wave of them
    glide(l, 24, a.gaits.creep.stride, u, 0.6);
    carry(l, 0.012);
    l.each((s, i) => (l.fat[i] += 0.045 * wave(s / 0.5 + u * 5)));
    l.nod.left += 7 * wave(u * 2);
    p.blink(0.3);
    flick(l, t * 5.4, 0.7, 3.3);
  }),
  Swim: clip('Swim', 'water', 'paddle', true, (_p, _t, u, a, l) => {
    const n = a.gaits.paddle.stride;
    // (the water gives way, so it goes less far than its wave is long; and the wave grows to the tail)
    l.wave({ swing: 46, long: n * 1.16, at: u, much: (s) => 0.35 + 0.65 * smoothstep(0, l.long * 0.7, s) });
    l.centre();
    l.float = true;
    l.y = -0.03 + 0.012 * wave(u * 2);
    l.lift((s) => 20 * smoothstep(0.45, 0.2, s) * (1 - 1.2 * smoothstep(0.2, 0, s)));
    l.steady(0.45, 0.6);
    l.face = { left: 3 * wave(u), up: 6 };
  }, { speed: 0.86 }),

  Coil: clip('Coil up', 'rest', 2.6, false, (_p, t, _u, _a, l) => void nest(l, keys(t, [[0, 0], [1.2, 0.42], [2.4, 1.01], [2.6, 1]])), { into: 'Coiled' }),
  Coiled: clip('Lie coiled', 'rest', 6, true, (_p, t, u, _a, l) => {
    nest(l, 1);
    breathe(l, u * 2, 1.3);
    peer(l, 10 * wave(u), 0.3);
    l.nod.up += 3 * wave(u * 2 + 0.3);
    flick(l, t, 1.2, 1.8, 4.7);
  }),
  Uncoil: clip('Uncoil', 'rest', 2.2, false, (_p, t, _u, _a, l) => { nest(l, 1 - keys(t, [[0, 0], [1.8, 1.01], [2.2, 1]])); flick(l, t, 0.3); }, { into: 'Idle' }),
  FallAsleep: clip('Fall asleep', 'rest', 2.8, false, (p, t, _u, _a, l) => {
    nest(l, 1, keys(t, [[0, 0], [0.8, 0.2], [1.1, 0.16], [2.3, 1]]));
    p.blink(keys(t, [[0, 0], [0.8, 0.6], [1.2, 0.3], [2.1, 1]]));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep in a coil', 'rest', 5, true, (p, _t, u, _a, l) => {
    nest(l, 1, 1);
    l.swell(l.long * 0.42, 0.045 * (1 + wave(u)), l.long * 0.3);
    l.nod.up += 1.2 * wave(u - 0.1);
    p.blink(1);
  }),
  GetUp: clip('Wake and uncoil', 'rest', 2.8, false, (p, t, _u, _a, l) => {
    nest(l, 1 - ramp(t, 0.9, 2.7), 1 - ramp(t, 0.1, 0.9));
    p.blink(1 - ramp(t, 0, 0.5));
    flick(l, t, 0.75, 1.3);
  }, { into: 'Idle' }),

  EatStart: clip('Open wide', 'eat', 1.3, false, (p, t, _u, _a, l) => {
    const k = ramp(t, 0, 1.3), up = hold(t, 0, 0.45, 0.6, 1.2);
    maw(l, k);
    l.lift((s) => 16 * up * smoothstep(0.5, 0.1, s));
    l.face.up! += 18 * up;
    p.jaw(78 * hold(t, 0.35, 0.8, 0.95, 1.3) + 36 * ramp(t, 1, 1.3));
    l.fangs = 0.25;
  }, { into: 'Eat' }),
  Eat: clip('Swallow', 'eat', 4, true, (p, t, u, _a, l) => {
    // one half of the jaw and then the other walks on over it; and what went down goes on down
    maw(l, 1);
    const w = wave(u * 4);
    p.jaw(36 + 9 * wave(u * 8));
    l.face.up! += 5 * wave(u * 8);
    l.nod.left = 8 * w;
    l.nod.tilt = 9 * w;
    l.bend((s) => -10 * w * smoothstep(0.45, 0.1, s));
    for (const d of [0, 0.5]) gulp(l, (u + d) % 1, 0.62);
    l.swell(0.05, 0.16 + 0.1 * wave(u * 2), 0.09);
    breathe(l, u * 2, 0.6);
    l.fangs = 0.25;
  }),
  EatEnd: clip('Shut, and set the jaw right', 'eat', 2.6, false, (p, t, _u, _a, l) => {
    maw(l, 1 - ramp(t, 0, 0.7));
    gulp(l, ramp(t, 0, 2.3), 0.6);
    p.jaw(36 * (1 - ramp(t, 0, 0.5)) + 62 * hold(t, 0.8, 1.2, 1.35, 1.7));
    l.face.up! += 18 * hold(t, 0.7, 1.2, 1.4, 1.9);
    l.nod.tilt = 16 * hold(t, 0.9, 1.25, 1.25, 1.55) * wave(t * 1.6);
    l.lift((s) => 14 * hold(t, 0.6, 1.2, 1.5, 2.2) * smoothstep(0.5, 0.1, s));
    l.fangs = 0.25 * (1 - ramp(t, 0, 0.6));
    flick(l, t, 1.95);
  }, { into: 'Idle' }),
  Drink: clip('Drink', 'eat', 3, true, (p, t, u, _a, l) => {
    ease(l, 0, 1, 0);
    l.face.up = -5 + 1.2 * wave(u * 6);
    p.jaw(4 + 3.5 * wave(u * 6));
    l.each((s, i) => (l.fat[i] += 0.13 * Math.max(0, wave(u * 6 - s / 0.32)) * smoothstep(0.75, 0.05, s)));
    twitch(l, 6, u * 2);
  }),
  Sniff: clip('Taste the air', 'eat', 3, true, (_p, t, u, _a, l) => {
    ease(l, 0, 1, 1.4 + 0.8 * wave(u + 0.25));
    peer(l, 26 * wave(u), 0.6);
    l.nod.up += 4 * wave(u * 2);
    flick(l, t, 0.15, 0.75, 1.35, 1.95, 2.42);
    breathe(l, u * 2, 0.6);
  }),

  Call: clip('Hiss', 'voice', 1.9, false, (p, t, _u, _a, l) => {
    const k = hold(t, 0.05, 0.42, 1.35, 1.9), s = hold(t, 0.32, 0.45, 1.15, 1.4);
    ease(l, 0, 1, 1 - k);
    // drawn back into its bends, blown up, and let go
    l.rear(0.55 * k, { long: l.style.rear * 0.72, high: 66, bow: 34 * k });
    l.face = { left: 0, up: 6 * k };
    l.swell(l.long * 0.36, 0.14 * hold(t, 0.05, 0.35, 0.5, 1.5) + 0.012 * s * wave(t * 13), l.long * 0.24);
    p.jaw(42 * s + 1.6 * s * wave(t * 13));
    l.tongue = 0.9 * s;
    l.lick = 9 * s * wave(t * 6.5);
    l.hood = 0.7 * k;
    p.blink(0.3 * k);
  }, { marks: { call: 0.35 } }),
  Yawn: clip('Yawn', 'voice', 2.8, false, (p, t, _u, _a, l) => {
    const k = hold(t, 0.3, 1.1, 1.6, 2.4);
    ease(l);
    l.lift((s) => 20 * k * smoothstep(0.55, 0.1, s));
    l.face.up = 22 * k;
    l.nod.tilt = 8 * k * wave(t * 0.7);
    p.jaw(96 * hold(t, 0.4, 1.15, 1.6, 2.05));
    l.fangs = 0.55 * k;
    p.blink(0.7 * hold(t, 0.6, 1, 1.7, 2.3));
    flick(l, t, 2.15);
  }),

  Happy: clip('Happy', 'feel', 2.4, true, (p, t, u, _a, l) => {
    // it dances: the raised part one way and the head the other, and the end of the tail beats time
    ease(l, 0, 0.9, 0);
    l.rear(0.92, { long: l.style.rear * 0.82, way: 26 * wave(u * 2), high: 78, bow: 16 * wave(u * 2 + 0.25) });
    l.face = { left: -14 * wave(u * 2), up: 8 + 5 * wave(u * 4), tilt: 15 * wave(u * 2 + 0.1) };
    l.lift((s) => -34 * smoothstep(l.long * 0.84, l.long * 0.95, s));
    l.bend((s) => 26 * smoothstep(l.long * 0.8, l.long, s) * wave(u * 4));
    l.swell(l.long * 0.35, 0.03 * (1 + wave(u * 4)), l.long * 0.15);
    p.jaw(9 + 4 * wave(u * 4));
    p.blink(0.42);
    flick(l, t, 0.25, 1.45);
  }),
  Scared: clip('Hide in a ball', 'feel', 2.8, true, (p, t, u, _a, l) => {
    ball(l, 1);
    l.each((_s, i) => (l.yaw[i] += 0.7 * Math.sin(t * TAU * 10 + i * 1.9)));
    l.swell(l.long * 0.45, 0.03 * (1 + wave(u * 5)), l.long * 0.3);
    p.blink(0.5);
  }),
  Stretch: clip('Stretch', 'feel', 3.2, false, (p, t, _u, _a, l) => {
    const k = hold(t, 0.1, 1.3, 1.9, 3.1);
    ease(l, 0, 1 - 0.9 * k);
    l.lift((s) => 16 * k * smoothstep(0.5, 0.1, s));
    l.swell(lerp(0.1, l.long * 0.8, ramp(t, 0.6, 2.4)), 0.1 * k, 0.3);
    p.jaw(26 * hold(t, 0.9, 1.4, 1.6, 2));
    p.blink(hold(t, 0.7, 1.2, 1.8, 2.3));
    twitch(l, 22 * hold(t, 1.2, 1.5, 1.9, 2.3), t * 3);
  }),

  RearUp: clip('Rise', 'fight', 1.2, false, (p, t, _u, _a, l) => {
    stand(l, keys(t, [[0, 0], [0.85, 1.03], [1.2, 1]]));
    l.hood = keys(t, [[0.35, 0], [0.8, 1.08], [1.2, 1]]);
    l.rattle = ramp(t, 0.4, 0.8);
    p.blink(0.28 * ramp(t, 0.2, 0.7));
    flick(l, t, 0.55);
  }, { into: 'Threaten' }),
  Threaten: clip('Threaten', 'fight', 3.2, true, (p, t, u, _a, l) => {
    const s = hold(t, 1.75, 1.95, 2.45, 2.75);
    stand(l, 1, { way: 15 * wave(u), lean: l.style.lean + 7 * wave(u * 2 + 0.2) + 7 * s });
    l.face = { left: -4 * wave(u), up: 2 + 4 * s, tilt: 4 * wave(u) };
    l.hood = 1;
    l.rattle = 1;
    breathe(l, u * 3, 1.4);
    p.jaw(27 * s);
    p.blink(0.28);
    flick(l, t, 0.35, 0.9);
  }),
  Settle: clip('Lie down again', 'fight', 1.4, false, (_p, t, _u, _a, l) => { const k = 1 - ramp(t, 0.1, 1.4); stand(l, k); l.hood = 1 - ramp(t, 0, 0.6); }, { into: 'Idle' }),
  Attack: clip('Strike', 'fight', 1.7, false, (p, t, _u, _a, l) => {
    // gathered in folds; out in a tenth of a second, the head first and its weight left behind; and back as fast as it can
    const g = keys(t, [[0, 0], [0.5, 1], [0.6, 1.04], [0.7, 1], [1.7, 0]]), out = keys(t, [[0.62, 0], [0.72, 1], [0.82, 0.97], [1.15, 0.12], [1.5, 0]]), k = Math.max(0, g), high = lerp(46, 29, smoothstep(0.6, 1, l.style.rear));
    stand(l, k, { bow: 58 * (1 - out) * k, high: lerp(80, 13, out), lean: lerp(l.style.lean, 0, out), top: lerp(0.72, 0.9, out) });
    l.pitch.forEach((v, i) => { const s = l.skel.joint[i]; if (s < l.style.rear) l.pitch[i] = lerp(v, high - 44 * (1 - s / l.style.rear), out * l.style.reach); });
    l.face = { left: 0, up: lerp(4, 26, hold(t, 0.6, 0.67, 0.74, 0.84)) };
    p.jaw(112 * hold(t, 0.6, 0.68, 0.735, 0.77) + 24 * hold(t, 0.74, 0.77, 0.85, 1.05));
    l.fangs = hold(t, 0.58, 0.66, 0.8, 1.05);
    l.hood = 0.8 * k * (1 - 0.8 * out);
    l.rattle = 1 - ramp(t, 0.6, 1.2);
    p.blink(0.35 * k);
  }, { marks: { bite: 0.72 } }),
  Hurt: clip('Hit', 'fight', 0.85, false, (p, t, _u, _a, l) => {
    const k = keys(t, [[0, 0], [0.09, 1], [0.3, 0.6], [0.65, -0.05], [0.85, 0]]);
    ease(l);
    l.bend((s) => 74 * k * Math.exp(-(((s - 0.62) / 0.3) ** 2)) - 58 * k * Math.exp(-(((s - 1.2) / 0.3) ** 2)));
    l.lift((s) => 34 * k * smoothstep(0.7, 0.2, s));
    l.face = { up: 18 * k };
    l.nod.tilt = 18 * k;
    p.jaw(40 * hold(t, 0, 0.07, 0.2, 0.45));
    twitch(l, 40 * Math.max(0, k), t * 6);
    p.blink(hold(t, 0, 0.06, 0.3, 0.5));
  }),
  Die: clip('Writhe and lie dead', 'fight', 3, false, (p, t, _u, _a, l) => {
    const w = hold(t, 0.05, 0.4, 1.1, 2.1), k = ramp(t, 0.9, 2.2);
    dead(l, k);
    l.wave({ swing: 62 * w, long: 1.05, at: t * 1.5 });
    l.lift((s) => 30 * w * smoothstep(0.8, 0.2, s) * Math.max(0, wave(t * 1.4)));
    l.centre();
    l.nod.tilt += 14 * w * wave(t * 3) + 8 * ring(t - 2.2, 2.5, 0.5) * ramp(t, 2.2, 2.25);
    p.jaw(38 * hold(t, 0.05, 0.25, 0.9, 1.5) + 17 * k);
    l.tongue = Math.max(0.9 * k, 0.9 * w * hold(t, 0.4, 0.5, 0.6, 0.8));
    p.blink(0.62 * ramp(t, 1.7, 2.5));
  }, { into: 'Dead', marks: { fall: 1.9 } }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, _a, l) => { dead(l, 1); p.jaw(17); l.tongue = 0.9; p.blink(0.62); }),
};
/** Gone limp, its belly up from behind the neck: `k` of the way from lying at ease. */
export function dead(l: Line, k: number): Line {
  ease(l, 0.06 * k, 1 - 0.3 * k, 1 - k);
  const { still } = l.style, tip = still > 0.3 ? 0.35 : 1;
  l.twist((s) => 168 * k * smoothstep(still, still + 0.73, s) * (1 - 0.55 * smoothstep(l.long * 0.75, l.long, s)));
  l.lift((s) => 6 * k * smoothstep(0.45, 0.1, s));
  l.face = { left: 14 * k, up: -2 * k, tilt: 34 * k * tip };
  return l;
}
/** Rolled into a ball, the head in the middle under all the rest. */
export function ball(l: Line, k: number): Line {
  ease(l, 0, 1, 1 - k);
  l.to(k, (b) => { b.over = -1; b.coil({ neck: 0, r: (f) => lerp(1.45, 3, smoothstep(0.08, 0.14, f)) - 1.5 * smoothstep(0.5, 0.75, f), ahead: 160 }); });
  return l.centre();
}
registerPlan('serpent', SERPENT);
