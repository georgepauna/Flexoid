import { clamp, lerp, smoothstep, TAU } from '../../core/math';
import { GAITS } from '../gait';
import { APose, blinks, hold, keys, ramp, ring, wave } from '../pose';
import { Arm, Moment, TentSkel, TentStyle } from '../tentacled';
import type { AnimalClip, ClipContext, ClipKind } from '../types';
import { registerPlan } from './index';

/**
 * What everything can do that is a middle with arms round it. The clips say it on a `Moment` (`tentacled.ts`), in the words of its
 * `TentStyle`: `STANDING` is an octopus' (up on its arms), `LYING` a starfish's (flat), `HANGING` a jellyfish's (in the water, whatever
 * hangs from it trailing). A species takes one of them and says over what it does otherwise.
 * Lengths are the units it is modelled in, `m.skel.high` how high its middle is.
 */
const none = { beats: {}, tip: 0 };
// (put here because gaits that only these have are of no use to anybody else; `lift` in units over the ground)
Object.assign(GAITS, {
  amble: { ...none, time: 3.4, stride: 1.5, down: 0.62, lift: 0.1 }, scurry: { ...none, time: 1.7, stride: 2.4, down: 0.5, lift: 0.13 }, tiptoe: { ...none, time: 6.2, stride: 1, down: 0.74, lift: 0.07 },
  strut: { ...none, time: 2.8, stride: 1.5, down: 0.58, lift: 0.1 }, waft: { ...none, time: 3, stride: 0.9, down: 1, lift: 0 }, creep: { ...none, time: 5, stride: 0.85, down: 0.62, lift: 0 }, pulse: { ...none, time: 4.4, stride: 3.6, down: 1, lift: 0 }, jet: { ...none, time: 2.2, stride: 5.5, down: 1, lift: 0 },
});

export type TentFn = (p: APose, t: number, u: number, a: ClipContext, m: Moment) => void;
/** A clip on a moment. Your own are made with it too. */
export const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: TentFn, more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn: (p, t, u, a) => play(fn, p, t, u, a), ...more });
function play(fn: TentFn, p: APose, t: number, u: number, a: ClipContext): void {
  const m = new Moment(p.skel as TentSkel, p);
  m.t = t;
  m.u = u;
  p.through = true;
  fn(p, t, u, a, m);
  m.set();
}

const has = (m: Moment, b: string) => m.skel.has(b);
/** A bone made bigger or smaller, over what is said of it already. */
export function grow(p: APose, bone: string, x: number, y = x, z = x): void {
  if (!p.skel.has(bone)) return;
  const w = p.scales.get(bone) ?? [1, 1, 1];
  p.scales.set(bone, [w[0] * x, w[1] * y, w[2] * z]);
}
/** The mantle filled and let go, `at` in rounds: slowly in, faster out; the siphon opens as it empties. */
export function breathe(m: Moment, at: number, much = 1): void {
  const v = at - Math.floor(at), s = v < 0.6 ? smoothstep(0, 0.6, v) : 1 - smoothstep(0.6, 1, v), g = 0.055 * much;
  grow(m.p, 'Mantle', 1 + g * (s - 0.35), 1 + 0.4 * g * (s - 0.35), 1 + g * (s - 0.35));
  grow(m.p, 'Siphon', 1 + 0.16 * much * hold(v, 0.55, 0.68, 0.8, 0.98));
}
/** The mantle left behind by what the rest does: degrees it leans back (over 0), to its left, and its end twice that. */
export function sack(p: APose, back: number, left = 0, late = 1.4): void {
  p.turn('Mantle', -back, 0, -left).turn('Mantle2', -back * late, 0, -left * late);
}
/** Where it looks: the head, and the eyes further. */
export function gaze(p: APose, left: number, up = 0, tilt = 0): void {
  p.turn('Head', -up * 0.6, left * 0.6, -tilt);
  p.look(clamp(left * 0.45, -24, 24), clamp(up * 0.5, -18, 18));
}
/** An arm lying as it likes: winding a little, its tip curled up, no two alike; `wind` and `curl` in shares of what this one does. */
export function lie(a: Arm, m: Moment, at: number, much = 1, wind = 1, curl = 1): Arm {
  const s = m.style;
  a.flat(0, 0).bend((f) => s.wind * wind * smoothstep(0.12, 0.6, f) * Math.sin(TAU * (0.7 * f + a.h * 1.3)));
  a.wave({ at: at + a.h, side: 9 * much, turns: 0.7, from: 0.4 });
  // (one is nearly straight, the next a crosier)
  return a.curl(s.curl * curl * (0.25 + 1.1 * ((a.h * 3.7) % 1)) + 24 * much * wave(at + a.h * 1.7), 0.58);
}
/** Where in its step an arm is: `way` 1 as far ahead as it comes to -1, `up` 0 to 1 off the ground. */
export function step(at: number, down: number): { way: number; up: number } {
  const v0 = at - Math.floor(at);
  if (v0 < down) return { way: 1 - (2 * v0) / down, up: 0 };
  const v = (v0 - down) / (1 - down), v2 = v * v, v3 = v2 * v, k = (-2 / down) * (1 - down);
  return { way: -(2 * v3 - 3 * v2 + 1) + (v3 - 2 * v2 + v) * k + (-2 * v3 + 3 * v2) + (v3 - v2) * k, up: Math.pow(Math.sin(Math.PI * Math.pow(v, 0.85)), 1.2) };
}

type Ways = Pick<TentStyle, 'hold' | 'ease' | 'go' | 'swim' | 'hide' | 'show' | 'limp' | 'own'>;
/** Up on its arms: they arch down to the ground and lie on it from their middle on, the tips curled. */
export const STANDING: Ways = {
  hold: 'stand',
  ease(m, at, much) {
    m.each((a) => void lie(a, m, at, much).plant(1));
    m.fins = { at: at * 3, much: 0.3 * much, back: 0 };
    breathe(m, at * 2, much);
    m.y += 0.008 * much * wave(at * 2 + 0.2);
    sack(m.p, 2.4 * much * wave(at * 2 - 0.1), 1.6 * much * wave(at + 0.3));
  },
  go(m, u, g, { fast, turn }) {
    const half = (g.stride * m.skel.high * g.down) / 2, { p } = m;
    m.each((a, i) => {
      const s = step(u + (i % 2 ? 0.5 : 0) + 0.2 * (a.h - 0.5), g.down), r = a.info.stand, l = Math.hypot(r.x, r.z) || 1, go = s.way * half;
      lie(a, m, u, 0.5, 0.75, 0.6);
      a.plant(1, { spread: 0.96, z: turn ? (go * turn * -r.x) / l : go, x: turn ? (go * turn * r.z) / l : 0, y: g.lift * s.up, arch: m.style.arch + 22 * s.up, land: m.style.land * (1 - 0.7 * s.up) });
      // the end of an arm that is lifted trails, and rolls out again as it comes down ahead
      a.curl(95 * s.up * (0.6 + 0.6 * a.h), 0.5).sweep(-26 * s.way * a.left * (1 - fast * 0.5), 0.45);
    });
    const beat = wave(u * 2 + 0.1);
    m.y += (0.014 + 0.02 * fast) * beat - 0.02 * fast;
    m.x += 0.012 * wave(u);
    if (!turn) m.z += 0.01 * wave(u * 2 + 0.35);
    m.fins = { at: u * 2 + 0.2, much: 0.35 + 0.3 * fast, back: 0.2 + 0.4 * fast };
    p.up -= 3 + 9 * fast;
    p.roll += 2.2 * wave(u + 0.05);
    sack(p, (turn ? 0 : 3 + 7 * fast) + (3 + 4 * fast) * wave(u * 2 - 0.12), 3 * wave(u - 0.12) + 5 * turn);
    p.turn('Head', -(3 + 8 * fast) - 1.5 * wave(u * 2), 7 * turn);
    breathe(m, u * 2, 0.8 + fast);
  },
  swim(m, u, fast) {
    // the mantle leads and the arms trail; they are spread as an umbrella is and shut with a snap
    const { p } = m, open = keys(u, [[0, 0.16], [0.34, 1], [0.42, 1], [0.6, 0.02], [0.8, 0], [1, 0.16]]) * lerp(1, 0.72, fast), v = keys(u, [[0, 0], [0.4, -1], [0.62, 0.9], [1, 0]]);
    m.float = true;
    m.y += m.style.hover;
    m.fins = { at: u * 2 + 0.1, much: 1 - 0.3 * fast, back: 0.2 + 0.4 * fast };
    p.up -= 78 - 5 * v;
    m.z += 0.07 * v;
    m.each((a) => {
      a.flat(-88, 1).lift((f) => open * (78 * Math.pow(1 - f, 0.8) + 16 - 46 * f));
      a.wave({ at: u + a.h * 0.25, up: 9 + 5 * (1 - open), side: 7, turns: 0.9, from: 0.2 });
      a.bend((f) => 16 * f * Math.sin(TAU * a.h));
    });
    grow(p, 'Mantle', 1 + 0.07 * open - 0.05 * (1 - open), 1 - 0.03 * open + 0.04 * (1 - open), 1 + 0.07 * open - 0.05 * (1 - open));
    grow(p, 'Siphon', 1 + 0.25 * hold(u, 0.4, 0.5, 0.65, 0.8));
    sack(p, -6 + 5 * v);
    p.turn('Head', -20);
  },
  hide(m, k, at) {
    m.to(k, (b) => {
      b.sit(1);
      b.fins = { at, much: 0.12, back: 0.7 };
      b.each((a, i) => {
        // drawn in and wound round it as a rope is laid up, each over the one before
        a.flat(0, 0).plant(1, { spread: 0.86 + 0.12 * (i % 2), arch: 4, land: 30 }).bend((f) => (86 + 14 * (i % 2)) * smoothstep(0.32, 0.56, f) + 130 * smoothstep(0.5, 1, f)).lift((f) => (4 + 14 * a.h) * smoothstep(0.55, 0.8, f) - 12 * smoothstep(0.75, 1, f));
      });
      grow(b.p, 'Mantle', 0.98, 0.9, 1);
      breathe(b, at, 0.8);
      sack(b.p, 9 + 1.5 * wave(at));
      b.p.turn('Head', 6);
      b.p.blink(0.5);
    });
  },
  show(m, k, at) {
    m.to(k, (b) => {
      b.y += 0.07;
      b.p.up += 9;
      b.each((a) => {
        // the ones behind hold it up, the ones ahead are spread as wide as they go, suckers out
        const fore = smoothstep(-0.55, 0.1, a.ahead);
        lie(a, b, at, 0.4, 0.5).plant(1 - fore, { spread: 0.84 });
        if (fore > 0) { const c = new Arm(b.skel, a.info).flat(26 + 16 * a.h, 1).curl(74 + 46 * a.h + 9 * wave(at + a.h), 0.42).wave({ at: at + a.h, up: 8, side: 8, turns: 0.6 }); a.to(fore, c); }
      });
      grow(b.p, 'Mantle', 1.06, 1.08, 1.06);
      breathe(b, at * 2, 1.4);
      sack(b.p, -7);
    });
  },
  limp(m, k) {
    m.to(k, (b) => {
      b.sit(1);
      b.p.roll += 9;
      b.p.up += 5;
      b.each((a) => void a.flat(0, 0).plant(0.75, { spread: 1.12, arch: 12, land: 14 }).bend((f) => 34 * Math.sin(TAU * (0.55 * f + a.h)) * smoothstep(0.1, 0.5, f)));
      grow(b.p, 'Mantle', 1.03, 0.86, 1.03);
      sack(b.p, 24, 16, 1.2);
      b.p.turn('Head', 4, 0, 6);
      b.p.blink(0.62);
    });
  },
};

/** Level in the water with the arms ahead (a crown at `AHEAD`): a squid, a cuttlefish, a nautilus. Fins or a hem do the work (`m.fins`); away from danger it goes the other way about. */
export const LEVEL: Ways = {
  hold: 'hang',
  ease(m, at, much) {
    const { p } = m;
    m.float = true;
    m.y += m.style.hover + 0.018 * much * wave(at) ;
    m.z += 0.014 * much * wave(at + 0.3);
    p.up += 2 + 2.4 * much * wave(at + 0.15);
    p.roll += 2.2 * much * wave(at + 0.4);
    m.each((a) => void trail(a, m, at, much));
    breathe(m, at * 2, 0.8 * much);
    m.fins = { at: at * 4, much: 0.55 * much, back: 0 };
  },
  go(m, u, _g, { fast, turn }) {
    const { p } = m;
    m.float = true;
    m.y += m.style.hover + 0.012 * wave(u * 2);
    p.up -= 3 + 4 * fast;
    p.roll += 2 * wave(u) + 7 * turn;
    m.each((a) => void trail(a, m, u, 0.6, 0.45 - 0.3 * fast).bend((f) => 24 * turn * f * Math.cos(a.info.way * 0.01745)));
    breathe(m, u * 2, 1 + fast);
    m.fins = { at: u * 2, much: 1 + 0.4 * fast, back: 0.1 };
  },
  swim(m, u, fast) {
    if (!fast) return LEVEL.go(m, u, { stride: 1, down: 1, lift: 0 }, { fast: 0.5, turn: 0 });
    // turned about, the mantle ahead: filled, and emptied at a stroke
    const { p } = m, fill = keys(u, [[0, 0.15], [0.36, 1], [0.44, 1], [0.6, -0.1], [0.8, 0], [1, 0.15]]), v = keys(u, [[0, 0], [0.42, -1], [0.62, 0.9], [1, 0]]);
    m.float = true;
    m.y += m.style.hover;
    p.left += 180;
    m.z += 0.08 * v;
    p.up += 3 * v;
    m.each((a) => a.flat(-88, 1).lift((f) => 20 * Math.max(0, fill) * Math.sin(Math.PI * f)).wave({ at: u + a.h, up: 6, side: 6, turns: 0.8, from: 0.3 }));
    grow(p, 'Mantle', 1 + 0.09 * fill, 1 + 0.09 * fill, 1 - 0.03 * fill);
    grow(p, 'Siphon', 1 + 0.35 * hold(u, 0.42, 0.5, 0.64, 0.8));
    m.fins = { at: u, much: 0.35, back: 1 };
  },
  hide(m, k, at) {
    m.to(k, (b) => {
      b.sit(1);
      b.p.up -= 2;
      b.each((a) => void trail(a, b, at, 0.25, 0.3).droop(18, 0));
      breathe(b, at, 0.8);
      b.fins = { at: at * 2, much: 0.2, back: 0.4 };
      b.p.blink(0.5);
    });
  },
  show(m, k, at) {
    m.to(k, (b) => {
      LEVEL.ease(b, at, 0.6);
      b.p.up += 16;
      b.each((a) => void a.flat(-28 + 14 * a.h, 1).curl(60 + 50 * a.h + 8 * wave(at + a.h), 0.35).wave({ at: at + a.h, up: 7, side: 9, turns: 0.6 }));
      grow(b.p, 'Mantle', 1.08, 1.08, 1);
      b.fins = { at: at * 6, much: 0.8, back: -0.4 };
    });
  },
  limp(m, k) {
    m.to(k, (b) => {
      b.sit(1);
      // (belly up; one in a shell falls on its side)
      b.p.roll += b.skel.has('LeftFin') || b.skel.has('LeftSkirt1') ? 163 : 82;
      b.each((a) => void a.flat(-84 + 26 * a.h, 1).bend((f) => 40 * f * Math.sin(TAU * a.h)));
      grow(b.p, 'Mantle', 0.94, 0.94, 1);
      b.fins = { at: 0, much: 0, back: 0.5 };
      b.p.blink(0.62);
    });
  },
  own: {
    // the long two throw out for a morsel and hand it to the short ones, which pass it in
    Eat(p, t, u, _a, m) {
      m.ease(u, 0.6);
      const k = hold(u, 0.12, 0.34, 0.5, 0.72), chew = Math.max(0, wave(u * 6)) * hold(u, 0.4, 0.55, 0.85, 0.98);
      m.each((a) => void a.curl(-190 * k, 0.3).lift(8 * k), 'club');
      m.each((a) => void a.lift((f) => 26 * hold(u, 0.05, 0.25, 0.36, 0.5) * (1 - f)).curl(-(90 + 40 * a.h) * hold(u, 0.4, 0.55, 0.85, 0.98) - 30 * chew, 0.3), 'arm');
      m.z += 0.02 * k;
      p.up -= 5;
      gaze(p, 0, -5);
      p.blink(Math.max(0.2, blinks(t, 1.4)));
    },
    // it rocks and rolls, its arms a fan that opens and shuts
    Happy(p, _t, u, _a, m) {
      m.ease(u, 0.5);
      p.roll += 16 * wave(u);
      p.up += 7 * wave(u * 2 + 0.1);
      m.y += 0.025 * wave(u * 2);
      m.each((a) => void a.lift((f) => (22 + 20 * wave(u * 2)) * (1 - 0.6 * f)).curl(70 + 50 * wave(u * 2 + a.h), 0.4));
      m.fins = { at: u * 4, much: 1.1, back: 0 };
      p.blink(0.35);
    },
    Stretch(p, t, u, _a, m) {
      m.ease(u, 0.6);
      const k = hold(t, 0.2, 1.2, 1.9, 2.9);
      p.up += 7 * k;
      m.each((a) => { const e = hold(t, 0.15 + 0.4 * a.h, 1.1 + 0.3 * a.h, 1.9, 2.8); a.to(e, new Arm(m.skel, a.info).flat(-90, 1).lift((f) => 34 - 30 * f)); a.curl(90 * hold(t, 1.9, 2.15, 2.3, 2.9) * a.h, 0.6); });
      grow(p, 'Mantle', 1 - 0.05 * k, 1 - 0.05 * k, 1 + 0.1 * k);
      m.fins.back = -0.5 * k;
      p.blink(hold(t, 0.7, 1.1, 1.8, 2.2));
    },
    // drawn back, and the long two shot out as straight as rods (or all of them at once, where it has none)
    Attack(p, t, u, _a, m) {
      m.ease(u, 0.5);
      const g = keys(t, [[0, 0], [0.45, 1], [0.52, 1], [0.68, -1], [0.9, -0.8], [1.5, 0]]), back = Math.max(0, g), out = Math.max(0, -g), clubs = m.arms.some((a) => a.info.kind === 'club');
      m.z += -0.02 * back + 0.03 * out;
      p.up += 9 * back - 3 * out;
      m.each((a) => void a.curl(-230 * back, 0.15).to(out, new Arm(m.skel, a.info).flat(-90, 1).lift((f) => 5 - 10 * f)), 'club');
      m.each((a) => void a.lift((f) => (clubs ? 40 * out : 62 * back - 12 * out) * (1 - f * 0.4)).curl(clubs ? 70 * out : 90 * back, 0.4), 'arm');
      m.fins.back = back * 0.7 - out * 0.4;
      p.blink(0.3 * hold(t, 0.1, 0.3, 0.9, 1.3));
    },
    // it turns over and sinks
    Die(p, t, u, _a, m) {
      const w = hold(t, 0, 0.3, 0.6, 1.3);
      m.ease(u, 0.4 * (1 - ramp(t, 0.6, 1.6)));
      m.each((a) => void a.lift((f) => 40 * w * (1 - f)).curl(90 * w * wave(t * 1.6 + a.h), 0.3));
      m.style.limp(m, ramp(t, 0.3, 2.2));
      m.float = false;
      p.blink(0.4 * ramp(t, 0.9, 1.6));
    },
  },
};
/** An arm held ahead with the others, a little apart, its end hanging; `wide` how far apart (1). */
function trail(a: Arm, m: Moment, at: number, much = 1, wide = 1): Arm {
  void m;
  a.flat(-90, 1).lift((f) => wide * (30 * Math.pow(1 - f, 1.4) + 16 * (a.h - 0.4) * f));
  return a.droop(12 * wide + 20 * wide * a.h).wave({ at: at + a.h, up: 9 * much, side: 9 * much, turns: 0.7, from: 0.25 });
}

/** How far a bell is shut, `v` of a beat: in with a snap, out at leisure. */
export const squeeze = (v0: number): number => keys(v0 - Math.floor(v0), [[0, 0], [0.2, 1], [0.3, 0.94], [0.78, 0], [1, 0]]);
/** One beat of a bell, `k` of all it can: its rim folds in, its crown goes up, and what hangs from it streams and then billows. */
export function beat(m: Moment, v: number, k = 1): void {
  const c = squeeze(v) * k, f0 = v - Math.floor(v);
  m.each((a) => void a.lift((f) => -(20 + 44 * f) * c + 9 * k * hold(f0, 0.62, 0.78, 0.86, 1)), 'rim');
  grow(m.p, 'Crown', 1 - 0.06 * c, 1 + 0.13 * c, 1 - 0.06 * c);
  m.y += 0.055 * k * keys(f0, [[0, -0.5], [0.12, -0.42], [0.36, 0.5], [0.52, 0.55], [1, -0.5]]);
  for (const kind of ['arm', 'lip']) m.each((a) => void a.lift((f) => { const w = v - 0.12 - 0.42 * f; return k * (kind === 'lip' ? 0.6 : 1) * (6 + 26 * f) * (0.5 - squeeze(w)); }), kind);
}
/** What hangs from a bell: straight down but for a slow wave, no two in step; `wide` how far it stands off (degrees), `stiff` how far it goes with the bell. */
export function hangs(m: Moment, at: number, much: number, wide = 7, stiff = 0.25): void {
  m.each((a) => void a.flat(-90, stiff).lift((f) => wide * (0.6 + 0.8 * a.h) * (1 - 0.6 * f)).wave({ at: at + a.h, up: 9 * much, side: 13 * much, turns: 1.05, from: 0.06 }), 'arm');
  m.each((a) => void a.flat(-90, stiff).lift((f) => wide * 0.5 * (1 - f)).wave({ at: at + a.h + 0.3, up: 8 * much, side: 9 * much, turns: 0.9, from: 0.05 }), 'lip');
}
/** On its back in the sand, which is where it lives: arms up, the bell a saucer under it. */
function garden(m: Moment, at: number, much: number, k = 0.4): void {
  const { p } = m;
  p.roll += 180;
  m.y -= m.skel.high - m.style.low;
  m.each((a) => void a.flat(-64 + 16 * a.h, 1).lift((f) => 26 * f * a.h).wave({ at: at + a.h, up: 9 * much, side: 11 * much, turns: 0.8, from: 0.1 }), 'arm');
  m.each((a) => void a.flat(-58 + 10 * a.h, 1).lift((f) => 34 * f).wave({ at: at + a.h, up: 7 * much, side: 9 * much, turns: 0.7, from: 0.1 }), 'lip');
  // it beats where it lies, to have fresh water over it
  const c = squeeze(at * 3) * k;
  m.each((a) => void a.lift((f) => -(16 + 30 * f) * c + 8), 'rim');
}
/** Hanging in the water by its bell: a jellyfish. It goes by beating, and what hangs from it comes after. */
export const HANGING: Ways = {
  hold: 'hang',
  ease(m, at, much) {
    if (m.style.over) return garden(m, at, much);
    m.float = true;
    m.y += m.style.hover;
    hangs(m, at * 2, much);
    beat(m, at * 3, 0.42 * much);
    m.p.up += 3 * much * wave(at + 0.1);
    m.p.roll += 3.5 * much * wave(at * 2 + 0.35);
  },
  go(m, u, _g, { fast, turn }) {
    m.float = true;
    m.y += m.style.hover;
    const lean = lerp(24, 62, fast) * (turn ? 0.4 : 1);
    hangs(m, u, 0.8, 6, 0.55 + 0.3 * fast);
    beat(m, u, 0.75 + 0.25 * fast);
    // (its top goes first)
    m.p.up -= lean + 7 * squeeze(u) - 3;
    m.p.roll += 3 * wave(u + 0.2) + 14 * turn;
    if (turn) m.each((a) => void a.sweep(-34 * turn, 0.1), 'arm');
  },
  swim(m, u, fast) {
    m.float = true;
    m.y += m.style.hover;
    hangs(m, u, 0.7, 5, 0.7);
    beat(m, u, 1);
    m.p.up -= 34 + 30 * fast;
    m.z += (0.03 + 0.03 * fast) * keys(u, [[0, -0.5], [0.12, -0.45], [0.36, 0.5], [0.5, 0.55], [1, -0.5]]);
    m.p.roll += 4 * wave(u + 0.1);
  },
  hide(m, k, at) {
    // (what touches the ground on the way down lies down on it)
    if (k > 0) m.float = false;
    m.to(k, (b) => {
      if (b.style.over) { garden(b, at, 0.2, 0.12); b.each((a) => void a.curl(120, 0.15), 'arm'); b.each((a) => void a.curl(90, 0.15), 'lip'); return; }
      // the bell down on its heap of threads like a tea cosy
      b.sit(1);
      b.each((a) => void a.flat(-60, 0).lift((f) => 58 * smoothstep(0, 0.3, f)).bend((f) => (a.info.i % 2 ? 1 : 0.8) * 120 * f * f + 30 * Math.sin(TAU * (f + a.h))), 'arm');
      b.each((a) => void a.flat(-60, 0).lift((f) => 60 * smoothstep(0, 0.4, f)).bend((f) => 150 * f), 'lip');
      b.each((a) => void a.lift((f) => 6 + 5 * f - 5 * wave(at)), 'rim');
      grow(b.p, 'Crown', 1.03, 0.9 + 0.03 * wave(at), 1.03);
      b.p.roll += 4;
      b.p.up += 3 * wave(at);
      b.p.blink(0.5);
    });
  },
  show(m, k, at) {
    m.to(k, (b) => {
      if (b.style.over) { garden(b, at, 1.4, 0.8); b.each((a) => void a.lift(26).curl(50, 0.4), 'arm'); return; }
      b.float = true;
      b.y += b.style.hover + 0.08 + 0.02 * wave(at * 2);
      // open as wide as it goes, and everything that stings held out
      b.each((a) => void a.lift((f) => 16 + 22 * f + 4 * wave(at * 3)), 'rim');
      b.each((a) => void a.flat(-30 + 16 * a.h, 0.4).curl(-46 - 30 * a.h, 0.35).wave({ at: at * 2 + a.h, up: 13, side: 15, turns: 1, from: 0.1 }), 'arm');
      b.each((a) => void a.flat(-74, 0.4).wave({ at: at * 2 + a.h, up: 12, side: 14, turns: 1.1 }), 'lip');
      grow(b.p, 'Crown', 1.05, 0.94, 1.05);
    });
  },
  limp(m, k) {
    if (k > 0) m.float = false;
    m.to(k, (b) => {
      b.sit(1);
      if (b.style.over) b.p.roll += 164;
      else b.p.roll += 12;
      b.each((a) => void a.lift((f) => (b.style.over ? 10 : 14 + 18 * f)), 'rim');
      for (const kind of ['arm', 'lip']) b.each((a) => void a.flat(-50, 0).lift((f) => 47 * smoothstep(0, 0.3, f)).bend((f) => 60 * Math.sin(TAU * (0.7 * f + a.h))), kind);
      grow(b.p, 'Crown', 1.1, 0.55, 1.1);
      b.p.blink(0.62);
    });
  },
  own: {
    // a thread with something on it is drawn up to the middle, and the frills pass it on
    Eat(p, t, u, _a, m) {
      m.ease(u, 0.6);
      for (const [w, d] of [[30, 0], [-60, 0.5]] as const) { const v = (u + d) % 1; m.near(w).curl(-230 * hold(v, 0.1, 0.4, 0.55, 0.85), 0.05, 0.9); }
      m.each((a) => void a.curl(-40 * hold(u, 0.25, 0.45, 0.7, 0.9)).wave({ at: u * 6 + a.h, up: 9, side: 5, turns: 1.4, from: 0.2 }), 'lip');
      p.blink(Math.max(0.2, blinks(t, 1.4)));
    },
    // it spins, and all it has flies out round it
    Happy(p, _t, u, _a, m) {
      m.ease(u, 0.5);
      const over = m.style.over;
      if (!over) p.left += 360 * u;
      else p.roll += 6 * wave(u);
      beat(m, u * 2, 0.8);
      m.each((a) => void a.lift((f) => 34 + 12 * wave(u * 2 - 0.3 * f)).sweep(over ? 0 : -34, 0.1), 'arm');
      m.each((a) => void a.lift(16).sweep(over ? 20 * wave(u) : -26, 0.1), 'lip');
      p.blink(0.35);
    },
    Stretch(p, t, u, _a, m) {
      const k = hold(t, 0.2, 1.3, 1.9, 2.9);
      m.ease(u, 1 - 0.7 * k);
      m.each((a) => void a.lift(-22 * k + 34 * hold(t, 1.8, 2.1, 2.3, 2.9)), 'rim');
      grow(p, 'Crown', 1 - 0.06 * k, 1 + 0.24 * k, 1 - 0.06 * k);
      m.y += 0.05 * k;
      p.blink(hold(t, 0.7, 1.1, 1.8, 2.2));
    },
    // the threads on the near side are drawn up and thrown
    Attack(p, t, u, _a, m) {
      m.ease(u, 0.5);
      const g = keys(t, [[0, 0], [0.45, 1], [0.52, 1], [0.72, -1], [0.95, -0.8], [1.5, 0]]), back = Math.max(0, g), out = Math.max(0, -g);
      p.up += (m.style.over ? -8 : 1) * (-12 * back + 22 * out) * (m.style.over ? 0.1 : 1);
      m.each((a) => { const w = Math.max(0, a.ahead) ** 0.6; if (w > 0.05) a.curl(200 * back * w, 0.05, 0.8).to(out * w, new Arm(m.skel, a.info).flat(m.style.over ? -50 : -12 - 10 * a.h, 0).lift((f) => 8 - 16 * f)); }, 'arm');
      m.each((a) => void a.lift((f) => 16 * out * f - 30 * back * f), 'rim');
      m.z += 0.05 * out - 0.03 * back;
      p.blink(0.3 * hold(t, 0.1, 0.3, 0.9, 1.3));
    },
    // shut tight, and everything pulled up under it
    Scared(p, t, u, _a, m) {
      m.ease(u, 0.3);
      m.each((a) => void a.lift((f) => -(18 + 34 * f) + 3 * wave(u * 10)), 'rim');
      m.each((a) => void a.curl(-300 - 60 * a.h, 0.1, 0.9), 'arm');
      m.each((a) => void a.curl(-220, 0.1, 0.9), 'lip');
      grow(p, 'Crown', 0.95, 1.08, 0.95);
      p.x += 0.008 * Math.sin(t * TAU * 5);
      p.roll += 1.4 * wave(u * 12);
      p.blink(0.2);
    },
    Hurt(p, t, u, _a, m) {
      const k = keys(t, [[0, 0], [0.12, 1], [0.35, 0.5], [0.7, -0.06], [0.9, 0]]);
      m.ease(u, 0.4);
      m.z -= 0.12 * k;
      p.up += (m.style.over ? 6 : 20) * k;
      m.each((a) => void a.lift((f) => -(14 + 34 * f) * k), 'rim');
      m.each((a) => void a.curl(-170 * k * (0.5 + a.h), 0.2), 'arm');
      p.blink(0.85 * hold(t, 0, 0.11, 0.35, 0.6));
    },
    Die(p, t, u, _a, m) {
      m.ease(u, 1 - ramp(t, 0.3, 1.2));
      beat(m, t * 1.4, 0.8 * hold(t, 0, 0.2, 0.5, 1));
      m.style.limp(m, ramp(t, 0.3, 2.2));
      m.float = false;
      p.blink(0.4 * ramp(t, 0.9, 1.6));
    },
  },
};

/** What lies flat turned about its own middle (`Disc`): `edge` degrees up on its edge, the arm behind it on top and its back ahead; `spin` round its own axis; `over` rolled on its back. */
export function edge(m: Moment, up: number, spin = 0, over = 0): void {
  m.p.turn('Disc', up, 0, 0).turn('Disc', 0, spin, 0).turn('Disc', 0, 0, over);
}
/** How far out its arms go. */
const span = (m: Moment): number => { const a = m.skel.arms[0]; return a.long + Math.hypot(a.joint[0].x, a.joint[0].z); };
/** Flat on the ground, going on a thousand little feet: a starfish. (What of it is thin and long, `wind` over 20, rows.) */
export const LYING: Ways = {
  hold: 'flat',
  ease(m, at, much) {
    const w = m.style.wind;
    m.each((a) => {
      // most of an arm lies; the tip has a look round now and then
      const feel = hold((at * 2 + a.h * 3) % 1, 0.2, 0.34, 0.5, 0.7) * much;
      a.flat(-3, 0).bend((f) => w * smoothstep(0.15, 0.7, f) * Math.sin(TAU * (0.75 * f + a.h * 1.3 + at * 0)) + 7 * much * f * wave(at + a.h));
      a.curl(m.style.curl * (0.4 + 0.9 * ((a.h * 3.7) % 1)) + 46 * feel, 0.6).sweep(24 * feel * wave(at * 6 + a.h), 0.65);
    });
    m.y += 0.006 * much * wave(at * 2);
    grow(m.p, 'Disc', 1, 1 + 0.035 * much * wave(at * 2), 1);
  },
  go(m, u, g, { fast, turn }) {
    const w = m.style.wind, row = w > 20;
    m.each((a, i) => {
      const s = step(u + (row ? 0.5 * (i % 2) : i * 0.4), row ? 0.55 : g.down), side = -a.left * s.way;
      a.flat(-3, 0);
      if (row) a.bend((f) => w * 0.7 * Math.sin(TAU * (0.8 * f - u + a.h)) * smoothstep(0.1, 0.5, f) + (turn ? 26 * turn * s.way : (30 + 14 * fast) * side) * (0.4 + 0.6 * f)).lift((f) => 34 * s.up * (1 - f) - 20 * s.up * f);
      // (the feet do the walking: an arm only bends the way it is taken, and its tip feels ahead)
      else a.bend((f) => (turn ? 15 * turn * s.way : (15 + 12 * fast) * side) * smoothstep(0, 0.8, f)).lift((f) => (24 + 14 * fast) * s.up * smoothstep(0.25, 1, f)).curl(16 + 30 * s.up, 0.6);
    });
    m.y += (row ? 0.035 : 0.008) + 0.007 * (1 + fast) * wave(u * 2);
    m.z += turn ? 0 : 0.008 * (1 + fast) * wave(u * 2 + 0.3);
    edge(m, (row ? 3 : 2) * (1 + fast) * wave(u * 2 + 0.15));
    m.p.turn('Disc', 0, 5 * wave(u) * (row ? 1 : 0.5), 2.5 * wave(u + 0.2));
  },
  swim(m, u, fast) {
    // no swimmer: it flaps like a hat somebody has thrown
    m.float = true;
    m.y += m.style.hover + 0.05 * wave(u + 0.6);
    edge(m, 16 + 14 * fast + 6 * wave(u + 0.2));
    m.each((a) => void a.flat(-4, 1).lift((f) => (18 + 44 * f) * wave(u - 0.22 * f) * (0.85 + 0.3 * a.h)).bend((f) => 14 * f * wave(u + a.h)));
  },
  hide(m, k, at) {
    m.to(k, (b) => {
      // shut like a flower at night
      b.sit(1);
      if (b.style.wind > 20) b.each((a) => void a.flat(0, 0).bend((f) => (300 + 60 * a.h + 6 * wave(at)) * Math.pow(f, 1.5)).lift((f) => 5 * wave(at + a.h) * f));
      else b.each((a) => void a.flat(4 + 4 * wave(at), 0).curl(150 + 40 * a.h, 0.12, 0.85).bend((f) => 34 * f * f));
      grow(b.p, 'Disc', 0.99, 1.05 + 0.03 * wave(at), 0.99);
      b.p.blink(0.5);
    });
  },
  show(m, k, at) {
    m.to(k, (b) => {
      // up on two of its arms, the others spread, as big as it can be
      b.y += Math.cos(0.63) * span(b) * 0.96 + 0.3 * b.skel.wide(b.skel.arms[0], 0.8)[0] + 0.012 - b.skel.at[b.skel.index.Disc].y;
      edge(b, 84, 5 * wave(at));
      b.each((a) => { if (a.ahead > 0.6) a.flat(0, 1).lift(Math.abs(a.left) < 0.45 ? (f) => 26 + 60 * f : -4); else a.flat(6, 1).curl(-26 - 14 * wave(at * 2 + a.h), 0.3).wave({ at: at * 2 + a.h, side: 10, up: 6, turns: 0.5 }); });
    });
  },
  limp(m, k) {
    m.to(k, (b) => {
      b.sit(1);
      edge(b, 0, 0, 180);
      const w = b.skel.wide(b.skel.arms[0], 0.1);
      b.y += Math.max(0, w[1] - w[2]) + 0.012;
      b.each((a) => void a.flat(-(10 + 12 * a.h), 1).curl(-(26 + 60 * a.h), 0.35).bend((f) => 20 * Math.sin(TAU * a.h) * f));
      b.p.blink(0.62);
    });
    // (over on its edge, half of it is under its middle)
    m.y += (0.5 * span(m) + 0.04) * Math.sin(Math.PI * clamp(k, 0, 1));
  },
  own: {
    // over its dinner, humped up on its tips
    Eat(p, t, u, _a, m) {
      const k = 0.85 + 0.15 * wave(u * 2);
      m.y += 0.35 * m.skel.high * k + 0.014;
      m.each((a) => void a.flat(-22 * k, 0).lift((f) => -30 * Math.sin(Math.PI * f) * 0.6 + 26 * f + 10 * f * wave(u * 2 + a.h)).curl(20 * (1 + wave(u + a.h)), 0.75));
      edge(m, 4 * wave(u), 5 * wave(u + 0.25));
      grow(p, 'Disc', 1, 1.03 + 0.03 * wave(u * 4), 1);
      p.blink(Math.max(0.3, blinks(t, 1.4)));
    },
    // on two arms, dancing
    Happy(p, _t, u, _a, m) {
      const b = Math.abs(wave(u * 2));
      m.show(1, 0);
      m.y += 0.05 * m.skel.high * (b - 0.6);
      m.x += 0.16 * m.skel.high * wave(u);
      p.turn('Disc', 0, 13 * wave(u), 0);
      m.each((a) => { if (a.ahead < 0.6) a.flat(0, 1).bend((f) => (26 + 30 * f) * wave(u * 2 + 0.25 * f + (a.left > 0 ? 0 : 0.5))); });
      p.blink(0.3 * b);
    },
    Stretch(p, t, u, _a, m) {
      m.ease(u, 0.6);
      const k = hold(t, 0.2, 1.2, 1.9, 2.9);
      // every arm for itself, right down to the tip
      m.each((a) => { const e = hold(t, 0.1 + 0.6 * a.h, 0.9 + 0.5 * a.h, 1.9, 2.8); a.to(e, new Arm(m.skel, a.info).flat(-2, 0).lift((f) => 34 * Math.sin(Math.PI * Math.min(1, f * 1.2)) * (1 - f)).curl(-20, 0.7)); });
      m.y += 0.12 * m.skel.high * k;
      grow(p, 'Disc', 0.96, 1 + 0.1 * k, 0.96);
      p.blink(hold(t, 0.7, 1.1, 1.8, 2.2));
    },
    // the two ahead go up together and come down flat
    Attack(p, t, u, _a, m) {
      m.ease(u, 0.4);
      const g = keys(t, [[0, 0], [0.5, 1], [0.6, 1], [0.76, -0.2], [0.95, 0], [1.5, 0]]);
      edge(m, -24 * g);
      m.y += 0.24 * m.skel.high * Math.max(0, g);
      m.z += 0.1 * m.skel.high * keys(t, [[0, 0], [0.5, -0.6], [0.78, 1], [1.5, 0]]);
      m.each((a) => { const w = smoothstep(0.1, 0.7, a.ahead); a.lift((f) => w * (g > 0 ? 62 * g * (0.4 + f) : 10 * g)).curl(w * -40 * Math.max(0, g), 0.5); });
      p.blink(0.3 * hold(t, 0.1, 0.3, 0.9, 1.3));
    },
    Scared(p, t, u, _a, m) {
      m.hide(1, u * 3);
      p.x += 0.012 * Math.sin(t * TAU * 5);
      p.roll += 1.2 * wave(u * 12);
    },
  },
};

export const TENTACLED: Record<string, AnimalClip> = {
  Stand: clip('As modelled', 'stand', 1, true, () => {}),
  Idle: clip('Idle', 'stand', 6, true, (p, t, u, _a, m) => {
    m.ease(u);
    gaze(p, 9 * wave(u + 0.1) * hold(u, 0.05, 0.2, 0.7, 0.9), 3 * wave(u * 2));
    p.blink(blinks(t, 1.7, 4.6));
  }),
  LookAround: clip('Look about', 'stand', 7, true, (p, t, u, _a, m) => {
    const l = keys(t, [[0, 0], [0.7, 0], [1.5, 46], [2.7, 40], [3.7, -36], [5, -46], [6.1, 0], [7, 0]]), v = keys(t, [[0, 0], [1.4, 8], [3.2, -5], [4.8, 12], [7, 0]]);
    m.ease(u, 0.8);
    m.y += 0.025 * hold(t, 0.4, 1.2, 5.6, 6.6);
    p.left += l * 0.42;
    gaze(p, l * 0.7, v, l * 0.08);
    sack(p, 0, -l * 0.08);
    p.blink(blinks(t, 1.1, 3.2, 5.7));
  }),
  Alert: clip('Up and watchful', 'stand', 4, true, (p, t, u, _a, m) => {
    m.ease(u, 0.35);
    m.y += 0.055;
    m.each((a) => a.stand.k > 0 && a.plant(1, { spread: 0.9 }));
    sack(p, -8);
    gaze(p, 14 * hold(t, 1.3, 1.45, 2.6, 2.8) - 9 * hold(t, 3, 3.1, 3.6, 3.8), 5);
    p.blink(blinks(t, 2.7));
  }),

  Walk: clip('Walk', 'move', 'amble', true, (p, _t, u, a, m) => {
    m.style.go(m, u, gaitOf(a, 'amble'), { fast: 0, turn: 0 });
    p.blink(hold(u, 0.56, 0.68, 0.7, 0.86));
  }),
  Run: clip('Hurry', 'move', 'scurry', true, (_p, _t, u, a, m) => m.style.go(m, u, gaitOf(a, 'scurry'), { fast: 1, turn: 0 })),
  TurnLeft: clip('Turn on the spot, left', 'move', 'amble', true, (p, _t, u, a, m) => { m.style.go(m, u, gaitOf(a, 'amble'), { fast: 0, turn: 1 }); gaze(p, 22); }),
  TurnRight: clip('Turn on the spot, right', 'move', 'amble', true, (p, _t, u, a, m) => { m.style.go(m, u, gaitOf(a, 'amble'), { fast: 0, turn: -1 }); gaze(p, -22); }),
  Sneak: clip('Creep', 'move', 'tiptoe', true, (p, _t, u, a, m) => {
    m.style.go(m, u, gaitOf(a, 'tiptoe'), { fast: 0, turn: 0 });
    if (m.style.hold === 'stand') { m.sit(0.55); sack(p, 13); }
    gaze(p, 10 * wave(u), 4);
    p.blink(0.3);
  }),
  Swim: clip('Swim', 'water', 'pulse', true, (_p, _t, u, _a, m) => m.style.swim(m, u, 0)),
  SwimFast: clip('Shoot away', 'water', 'jet', true, (_p, _t, u, _a, m) => m.style.swim(m, u, 1)),

  LieDown: clip('Settle down', 'rest', 2, false, (p, t, u, _a, m) => { m.ease(u, 0.6); m.hide(keys(t, [[0, 0], [0.4, -0.06], [1.6, 1.03], [2, 1]])); p.blink(0.5 * ramp(t, 0.6, 1.8)); }, { into: 'Lie' }),
  Lie: clip('Rest', 'rest', 6, true, (p, t, u, _a, m) => { m.hide(1, u); gaze(p, 8 * wave(u) * hold(u, 0.1, 0.3, 0.7, 0.9)); p.blink(blinks(t, 2.1, 4.9)); }),
  GetUp: clip('Get up', 'rest', 1.8, false, (p, t, u, _a, m) => { m.ease(u, 0.6); m.hide(1 - keys(t, [[0, 0], [1.2, 1.04], [1.8, 1]])); p.blink(0.5 * (1 - ramp(t, 0.1, 0.9))); }, { into: 'Idle' }),
  FallAsleep: clip('Fall asleep', 'rest', 2.6, false, (p, t, _u, _a, m) => { m.hide(1); m.y -= 0.01 * ramp(t, 0, 2.2); sack(p, 5 * ramp(t, 0.4, 2.4)); p.blink(keys(t, [[0, 0.5], [0.7, 0.8], [1.1, 0.55], [2.1, 1]])); }, { into: 'Sleep' }),
  Sleep: clip('Sleep', 'rest', 5, true, (p, t, u, _a, m) => {
    m.hide(1, u);
    m.y -= 0.01;
    breathe(m, u, 1.5);
    sack(p, 5 + 1.6 * wave(u - 0.1));
    // (it dreams: a tip twitches)
    m.near(35).curl(40 * hold(t, 2, 2.15, 2.4, 2.8) * (0.7 + 0.3 * wave(t * 5)), 0.7);
    p.blink(1);
  }),
  WakeUp: clip('Wake up', 'rest', 1.6, false, (p, t, _u, _a, m) => { m.hide(1); m.y -= 0.01 * (1 - ramp(t, 0, 0.8)); sack(p, 5 * (1 - ramp(t, 0, 1)) - 4 * hold(t, 0.3, 0.7, 0.9, 1.5)); p.blink(keys(t, [[0, 1], [0.5, 0.4], [0.8, 0.9], [1.3, 0.5]])); }, { into: 'Lie' }),

  Eat: clip('Eat', 'eat', 4.4, true, (p, t, u, _a, m) => {
    m.ease(u, 0.6);
    m.sit(0.25);
    const mouth = m.skel.at[0].clone();
    mouth.y -= m.skel.high * 0.32;
    mouth.z += 0.06;
    // two arms by turns: out over the ground for a morsel, and in under itself to where the beak is
    for (const [w, d] of [[22, 0], [-22, 0.5]] as const) {
      const v = (u * 2 + d) % 1, a = m.near(w), r = a.info.stand, k = keys(v, [[0, 0], [0.24, 0], [0.55, 1], [0.7, 1], [1, 0]]);
      const out = { x: r.x * 1.35, y: 0.03, z: r.z * 1.35 };
      a.flat(0, 0).curl(-120 * k, 0.6).grip([lerp(out.x, mouth.x, k), lerp(out.y, mouth.y, k) + 0.1 * Math.sin(Math.PI * k), lerp(out.z, mouth.z, k)], { f: 0.72, k: 1, leave: [Math.sin(w * 0.0175), 0.5, 1], come: [0, -0.9 + 0.4 * k, 1 - 1.9 * k], wrap: 90 + 90 * hold(v, 0.2, 0.35, 0.7, 0.85) });
    }
    m.y += 0.008 * wave(u * 6);
    p.up -= 5 + 2 * wave(u * 2);
    gaze(p, 5 * wave(u * 2), -9);
    p.blink(Math.max(0.2, blinks(t, 1.4)));
  }),

  Call: clip('Call', 'voice', 1.6, false, (p, t, u, _a, m) => {
    m.ease(u, 0.5);
    const k = keys(t, [[0, 0], [0.45, 1], [0.62, 1.05], [0.8, -0.25], [1.1, 0.06], [1.6, 0]]);
    grow(p, 'Mantle', 1 + 0.16 * k, 1 + 0.06 * k, 1 + 0.16 * k);
    grow(p, 'Siphon', 1 + 0.5 * hold(t, 0.6, 0.7, 0.9, 1.3));
    m.y += 0.03 * k;
    sack(p, 7 * k);
    p.blink(0.8 * hold(t, 0.55, 0.65, 0.9, 1.1));
  }, { marks: { call: 0.66 } }),
  Happy: clip('Happy', 'feel', 2, true, (p, _t, u, _a, m) => {
    m.ease(u, 0.6);
    const b = Math.abs(wave(u));
    m.y += 0.05 * b - 0.02;
    p.roll += 7 * wave(u);
    sack(p, 4 * wave(u * 2 + 0.2), 9 * wave(u - 0.1));
    // four of them wave over its head by turns
    for (const [w, d] of [[50, 0], [-50, 0.5], [80, 0.28], [-80, 0.78]] as const) { const a = m.near(w); a.to(1, new Arm(m.skel, a.info).flat(62, 0).bend(22 * wave(u + d)).curl(70 + 60 * wave(u * 2 + d), 0.4).wave({ at: u * 2 + d, side: 16, up: 10, turns: 0.8 })); }
    p.turn('Head', -5 * b, 0, 5 * wave(u));
    p.blink(0.35);
  }),
  Scared: clip('Afraid', 'feel', 2.4, true, (p, t, u, _a, m) => {
    m.hide(1, u * 3);
    p.x += 0.012 * Math.sin(t * TAU * 5);
    p.roll += 1.2 * wave(u * 12);
    gaze(p, 22 * keys(t, [[0, 1], [0.5, 1], [0.6, -1], [1.3, -1], [1.4, 0.4], [2, 0.4], [2.1, 1], [2.4, 1]]), 4);
  }),
  Stretch: clip('Stretch', 'feel', 3, false, (p, t, u, _a, m) => {
    const k = hold(t, 0.2, 1.2, 1.9, 2.9);
    m.ease(u, 1 - k);
    m.y -= 0.05 * k;
    // (one after the other as far out as they go, the tips last)
    m.each((a) => { const e = hold(t, 0.15 + 0.4 * a.h, 1.1 + 0.3 * a.h, 1.9, 2.8); a.to(e, lie(new Arm(m.skel, a.info), m, 0, 0, 0.1, 0).plant(1, { spread: 1.25, arch: 14, land: 20 }).curl(-14, 0.7)); a.curl(120 * hold(t, 1.9, 2.15, 2.3, 2.9) * a.h, 0.6); });
    grow(p, 'Mantle', 1 - 0.05 * k, 1 + 0.12 * k, 1 - 0.05 * k);
    sack(p, 10 * k);
    p.blink(hold(t, 0.7, 1.1, 1.8, 2.2));
  }),

  Threaten: clip('Threaten', 'fight', 3, true, (p, t, u, _a, m) => {
    m.show(1, u);
    m.x += 0.02 * wave(u);
    p.roll += 3 * wave(u);
    gaze(p, 5 * wave(u + 0.2), 3);
    p.blink(Math.max(0.28, blinks(t, 1.6)));
  }),
  Attack: clip('Lash out', 'fight', 1.5, false, (p, t, u, _a, m) => {
    m.ease(u, 0.5);
    const g = keys(t, [[0, 0], [0.42, 1], [0.5, 1], [0.64, -1], [0.85, -0.85], [1.5, 0]]), back = Math.max(0, g), out = Math.max(0, -g);
    m.z += keys(t, [[0, 0], [0.4, -0.04], [0.72, 0.09], [0.9, 0.08], [1.5, 0]]);
    p.up += 13 * back - 9 * out;
    sack(p, -9 * back + 16 * out);
    for (const [w, late] of [[22, 0], [-22, 0.05], [60, 0.1]] as const) {
      const a = m.near(w), v = t - late, k = hold(v, 0, 0.3, 1, 1.4), o = keys(v, [[0.46, 0], [0.62, 1], [0.84, 0.95], [1.2, 0]]);
      a.to(k, new Arm(m.skel, a.info).flat(lerp(78, 8, o), 0).lift((f) => lerp(-40 * f, 10 * f, o)).curl(lerp(170, -30, o), lerp(0.2, 0.6, o)));
    }
    p.blink(0.3 * hold(t, 0.1, 0.3, 0.9, 1.3));
  }, { marks: { hit: 0.62 } }),
  Hurt: clip('Hit', 'fight', 0.9, false, (p, t, u, _a, m) => {
    const k = keys(t, [[0, 0], [0.1, 1], [0.35, 0.5], [0.7, -0.06], [0.9, 0]]);
    m.ease(u, 0.4);
    m.z -= 0.3 * m.skel.high * k;
    m.y -= 0.14 * m.skel.high * k;
    p.roll -= 12 * k;
    sack(p, -18 * k + 6 * ring(t - 0.1, 3.5, 0.6) * hold(t, 0.1, 0.2, 0.7, 0.9), 14 * k);
    m.each((a) => void a.curl(150 * k * (0.4 + a.h), 0.4));
    p.blink(0.85 * hold(t, 0, 0.11, 0.35, 0.6));
  }),
  Die: clip('Go limp', 'fight', 2.4, false, (p, t, u, _a, m) => {
    const w = hold(t, 0, 0.3, 0.6, 1.3);
    m.ease(u, 0.4 + w);
    m.each((a) => void a.curl(120 * w * (0.4 + a.h) * wave(t * 1.6 + a.h), 0.3));
    m.y += 0.04 * w;
    m.style.limp(m, keys(t, [[0.5, 0], [1.5, 1.03], [1.75, 0.985], [2.1, 1]]));
    p.blink(0.4 * ramp(t, 0.9, 1.6));
  }, { into: 'Dead', marks: { fall: 1.45 } }),
  Dead: clip('Lie dead', 'fight', 1, true, (_p, _t, _u, _a, m) => m.style.limp(m, 1)),
};
for (const [name, c] of Object.entries(TENTACLED)) { const usual = c.fn; c.fn = (p, t, u, a) => { const own = (p.skel as TentSkel).style.own?.[name]; if (own) play(own, p, t, u, a); else usual(p, t, u, a); }; }
export const gaitOf = (a: ClipContext, name: string): { stride: number; down: number; lift: number } => { const g = a.gaits[name]; return { stride: g.stride, down: g.down, lift: typeof g.lift === 'number' ? g.lift : g.lift[0] }; };
registerPlan('tentacled', TENTACLED);
