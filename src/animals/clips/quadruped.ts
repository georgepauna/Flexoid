import { clamp, lerp, smoothstep } from '../../core/math';
import { stride } from '../gait';
import { APose, blinks, hold, keys, ramp, ring, waterline, wave } from '../pose';
import type { AnimalClip, ClipContext, ClipKind } from '../types';
import { registerPlan } from './index';

/**
 * What every animal on four legs can do. A species has all of these from the start, in its own proportions and its own
 * manner (`Manner`), and puts its own in place of those it does another way.
 */
const M = (a: ClipContext) => ({ neck: 0, head: 0, tail: 0, tailRun: 10, curl: 0, wag: 6, wagRate: 0.6, graze: 55, ...a.manner });

/** As it stands about: the neck and the tail where this animal has them. */
export function carried(p: APose, a: ClipContext, run = 0): void {
  const m = M(a);
  p.neck({ up: m.neck }).head({ up: m.head }).tail({ up: lerp(m.tail, m.tailRun, run), curl: m.curl });
}
/** The weight shifted to a side (-1 to 1, its left over 0): the trunk goes over, the feet stay. */
export function lean(p: APose, side: number): void {
  p.x += 0.035 * side;
  p.roll += -1.6 * side;
  p.hips(0, 0, -2.5 * side);
}
/** The tail wags: `much` degrees, `rate` a second. */
export const wag = (p: APose, t: number, much: number, rate: number): APose => p.tail({ wave: much * 0.5, left: much * wave(t * rate), at: t * rate, turns: 0.35 });

/** The head brought down to the ground, `k` of the way, and the forelegs making room for it; `over` is how high over it the muzzle stays, in leg lengths. */
export function graze(p: APose, a: ClipContext, k: number, over = 0.03): void {
  p.muzzle = { k, y: over, pitch: -M(a).graze, bend: a.manner.bend };
  // (one foot before the other, as they stand to graze)
  p.shift('FL', { ahead: 0.12 * k });
  p.shift('FR', { ahead: -0.08 * k });
}
/** How it is made, in its own units: the shoulder and the hips above the ground, the length between them, and `leggy`: 1 for a shepherd, a third of that for a dachshund. */
const frames = new WeakMap<object, { fore: number; hips: number; back: number; leggy: number }>();
export function frame(p: APose): { fore: number; hips: number; back: number; leggy: number } {
  let f = frames.get(p.skel);
  if (!f) {
    const at = (b: string) => p.skel.at[p.skel.index[b]], [s, h] = [at('LeftUpperArm'), at('LeftThigh')], back = s.z - h.z;
    frames.set(p.skel, (f = { fore: s.y, hips: h.y, back, leggy: Math.min(1, s.y / back / 0.88) }));
  }
  return f;
}
/** Put after a pose that sits (`sit`, `k` of the way): on short legs a long back rises only as far as the forelegs hold it, and the rump is let down until it is on the ground. Gives back how far the back rises, in degrees. */
export function low(p: APose, k: number): number {
  const { fore, hips, back, leggy } = frame(p), w = smoothstep(0.95, 0.85, leggy), up = lerp(34, Math.min(34, (Math.asin((0.98 * fore - 0.35 * hips) / back) * 180) / Math.PI), w);
  p.up += (up - 34) * k;
  p.lie = Math.max(p.lie, w * clamp(k, 0, 1));
  p.sink = 0.02 * w * k;
  return up;
}
/** Sitting on its hind legs, `k` of the way; `manner.low` lets a short-legged one down as `low` does. */
export function sit(p: APose, k: number, a: ClipContext): void {
  p.y -= 0.3 * k;
  p.z -= 0.1 * k;
  p.up += 34 * k;
  p.hips(24 * k);
  p.leg('H', { lay: k, ahead: 0.34 * k, out: 0.12 * k, splay: 14 * k });
  p.leg('F', { ahead: -0.12 * k });
  p.neck({ up: -10 * k }).head({ up: -18 * k });
  p.tail({ up: -8 * k });
  if (a.manner.low) low(p, k);
}
/** Lying on its belly, `k` of the way: the hind legs folded under it, the forelegs out ahead. */
export function lie(p: APose, k: number): void {
  const d = smoothstep(0, 1, k);
  p.lie = d;
  p.sink = 0.015 * d;
  p.leg('H', { lay: d, ahead: 0.36 * d, out: 0.2 * d, splay: 30 * d });
  p.leg('F', { lay: d, ahead: 0.52 * d, out: 0.03 * d });
}
/** Lying on its side as if thrown there, `k` of the way over (to its right). */
export function down(p: APose, k: number): void {
  p.roll += 86 * k;
  p.lie = smoothstep(0.35, 1, k);
  p.sink = 0.02;
  const f = smoothstep(0.1, 0.8, k);
  for (const [id, js] of [['FL', [12, 10, -14, -20]], ['FR', [26, 6, -20, -20]], ['HL', [-10, -14, 16, -16]], ['HR', [6, -22, 24, -16]]] as const) if (p.legs[id]) p.leg(id, { free: f, joints: [...js] });
}

const clip = (label: string, kind: ClipKind, length: number | string, loop: boolean, fn: AnimalClip['fn'], more: Partial<AnimalClip> = {}): AnimalClip => ({ label, kind, length, loop, fn, ...more });

export const QUADRUPED: Record<string, AnimalClip> = {
  Stand: clip('Stand as modelled', 'stand', 1, true, () => {}),
  Idle: clip('Stand', 'stand', 6, true, (p, t, u, a) => {
    carried(p, a);
    const s = wave(u);
    lean(p, 0.8 * s);
    p.breathe(u * 2);
    p.neck({ up: 2.5 * wave(u + 0.2), left: 5 * wave(u + 0.05) }).head({ left: 5 * wave(u + 0.02), tilt: 2 * wave(u * 2) });
    p.ears({ turn: 14 * hold(t, 1.2, 1.4, 2.1, 2.5) }, 'L').ears({ back: 8 * hold(t, 3.4, 3.6, 3.9, 4.3) }, 'R');
    wag(p, t, M(a).wag, Math.max(1, Math.round(M(a).wagRate * 6)) / 6);
    p.blink(blinks(t, 0.9, 3.1, 3.35, 5.2));
  }),
  LookAround: clip('Look about', 'stand', 7, true, (p, t, u, a) => {
    carried(p, a);
    const l = keys(t, [[0, 0], [0.7, 0], [1.3, 42], [2.7, 38], [3.5, -30], [4.9, -44], [5.8, 0], [7, 0]]), up = keys(t, [[0, 0], [1.3, 8], [3.1, 2], [4.6, 10], [7, 0]]);
    p.neck({ left: l * 0.6, up: up * 0.8 }).head({ left: l * 0.45, up: up * 0.3, tilt: l * 0.12 });
    p.spine({ left: l * 0.12 });
    lean(p, -l / 60);
    p.ears({ back: -10 * hold(t, 1, 1.3, 2.7, 3.2), turn: l * 0.3 });
    p.breathe(u * 3, 0.8);
    p.look(l * 0.25 * hold(t, 0.8, 1.0, 1.4, 1.9));
    wag(p, t, M(a).wag * 0.7, 3 / 7);
    p.blink(blinks(t, 1.05, 3.1, 5.4));
  }),
  Alert: clip('Prick up its ears', 'stand', 4, true, (p, t, u, a) => {
    carried(p, a);
    p.neck({ up: 14, left: 3 * wave(u) }).head({ up: -6, left: 4 * wave(u) });
    p.up += 2.5;
    p.ears({ back: -14 });
    p.ears({ turn: 26 * hold(t, 1.6, 1.75, 2.3, 2.5) }, 'R');
    p.breathe(u * 4, 0.7);
    p.leg('FR', { ahead: -0.05 });
    p.tail({ up: 10 });
    p.blink(blinks(t, 2.9));
  }),

  Walk: clip('Walk', 'move', 'walk', true, (p, _t, u, a) => {
    carried(p, a, 0.3);
    stride(p, a.gaits.walk, u);
    p.level(0.6);
    p.tail({ wave: 5, at: u, turns: 0.4 });
    p.ears({ back: 3 * wave(u * 2 + 0.1) });
  }),
  Trot: clip('Trot', 'move', 'trot', true, (p, _t, u, a) => {
    carried(p, a, 0.7);
    p.neck({ up: 4 });
    stride(p, a.gaits.trot, u);
    p.level(0.6);
    p.tail({ wave: 5, at: u, turns: 0.4, dip: 3 });
    p.ears({ back: 6 + 6 * wave(u * 2 + 0.2) });
  }),
  Canter: clip('Canter', 'move', 'canter', true, (p, _t, u, a) => {
    carried(p, a, 0.8);
    stride(p, a.gaits.canter, u);
    p.level(0.7);
    p.tail({ dip: 7, at: u, turns: 0.4 });
    p.ears({ back: 10 + 9 * wave(u + 0.3) });
  }),
  Run: clip('Run', 'move', 'gallop', true, (p, _t, u, a) => {
    carried(p, a, 1);
    p.neck({ up: -12 }).head({ up: 6 });
    stride(p, a.gaits.gallop, u);
    p.level(0.75);
    p.tail({ dip: 9, at: u, turns: 0.45 });
    p.ears({ back: 26 + 10 * wave(u + 0.3) });
    p.jaw(8);
  }),
  WalkBack: clip('Walk backward', 'move', 'walk', true, (p, _t, u, a) => {
    carried(p, a);
    p.neck({ up: 5 });
    stride(p, { ...a.gaits.walk, bob: { much: 0.01, times: 2, at: 0 } }, 1 - u, { much: 0.55 });
    p.level(0.7);
    p.ears({ back: 12 });
  }, { speed: -0.55 }),
  TurnLeft: clip('Turn on the spot, left', 'move', 'walk', true, (p, _t, u, a) => turn(p, u, a, 1)),
  TurnRight: clip('Turn on the spot, right', 'move', 'walk', true, (p, _t, u, a) => turn(p, u, a, -1)),
  Sneak: clip('Creep', 'move', 'stalk', true, (p, _t, u, a) => {
    carried(p, a, 0.5);
    p.neck({ up: -(M(a).neck + 22) }).head({ up: 14 });
    stride(p, a.gaits.stalk, u);
    p.level(0.9);
    p.ears({ back: -8 });
    p.tail({ up: -14, wave: 4, at: u, turns: 0.6 });
  }),
  Jump: clip('Jump', 'move', 1.15, false, (p, t, _u, a) => {
    carried(p, a, ramp(t, 0.2, 0.45));
    const crouch = hold(t, 0, 0.26, 0.3, 0.42), air = hold(t, 0.36, 0.46, 0.76, 0.86), land = hold(t, 0.78, 0.9, 0.96, 1.15);
    // up and down again as a thing thrown up is
    const v = clamp((t - 0.4) / 0.42, 0, 1), rise = 4 * v * (1 - v);
    p.y += -0.24 * crouch + 0.62 * rise - 0.2 * land;
    p.up += -6 * crouch + keys(t, [[0.28, 0], [0.42, 24], [0.62, 0], [0.8, -18], [0.95, -4], [1.15, 0]]);
    p.spine({ arch: 16 * crouch - 14 * hold(t, 0.38, 0.5, 0.56, 0.7) + 14 * land });
    p.leg('F', { flat: 1 - air, up: (0.62 * rise + 0.24 * hold(t, 0.32, 0.5, 0.62, 0.82)), ahead: keys(t, [[0.3, 0], [0.5, 0.18], [0.78, 0.26], [0.9, 0.05], [1.15, 0]]), flex: 95 * hold(t, 0.34, 0.5, 0.6, 0.8), curl: 60 * air });
    p.leg('H', { flat: 1 - air, up: 0.62 * rise + 0.12 * hold(t, 0.55, 0.7, 0.74, 0.88), ahead: keys(t, [[0, 0], [0.26, 0.05], [0.46, -0.34], [0.7, -0.1], [0.88, 0.16], [1.15, 0]]), tip: 40 * hold(t, 0.32, 0.42, 0.42, 0.5), curl: 50 * air });
    p.level(0.7);
    p.tail({ up: 20 * hold(t, 0.4, 0.6, 0.7, 1), dip: 0 });
    p.ears({ back: 24 * hold(t, 0.36, 0.5, 0.8, 1.1) });
  }, { marks: { leap: 0.4, land: 0.82 } }),
  Swim: clip('Swim', 'water', 0.9, true, (p, _t, u, a) => {
    p.up += 5;
    p.y += 0.02 * wave(u * 2);
    p.through = true;
    p.draft = waterline(p.skel, a.L);
    p.neck({ up: 16 - M(a).neck * 0.3 }).level(0.9);
    p.head({ up: 4 });
    for (const l of p.skel.legs) {
      const s = u + (l.id === 'FL' || l.id === 'HR' ? 0 : 0.5);
      p.leg(l.id, { flat: 0, up: 0.3 + 0.14 * wave(s + 0.25), ahead: (l.kind === 'fore' ? 0.16 : -0.1) + 0.3 * wave(s), flex: 40 + 30 * wave(s + 0.1), curl: 40 + 20 * wave(s) });
    }
    p.tail({ up: 8, wave: 8, at: u });
    p.ears({ back: 14 });
  }, { speed: 0.9 }),

  SitDown: clip('Sit down', 'rest', 1.1, false, (p, t, _u, a) => (carried(p, a), sit(p, keys(t, [[0, 0], [0.8, 1.04], [1.1, 1]]), a)), { into: 'Sit' }),
  Sit: clip('Sit', 'rest', 5, true, (p, t, u, a) => {
    carried(p, a);
    sit(p, 1, a);
    p.breathe(u * 2);
    p.neck({ left: 9 * wave(u) }).head({ left: 8 * wave(u), tilt: 5 * wave(u + 0.3) });
    wag(p, t, M(a).wag, Math.round(M(a).wagRate * 5) / 5);
    p.ears({ turn: 16 * hold(t, 2, 2.2, 2.8, 3.1) }, 'L');
    p.blink(blinks(t, 0.8, 2.6, 4.1));
  }),
  StandUp: clip('Stand up from sitting', 'rest', 0.9, false, (p, t, _u, a) => (carried(p, a), sit(p, keys(t, [[0, 1], [0.7, -0.03], [0.9, 0]]), a)), { into: 'Idle' }),
  LieDown: clip('Lie down', 'rest', 1.8, false, (p, t, _u, a) => {
    carried(p, a);
    // the forehand first, and then the hips are let down after it
    lie(p, ramp(t, 0.2, 1.5));
    const f = hold(t, 0, 0.7, 0.7, 1.6);
    p.up -= 12 * f;
    p.neck({ up: -14 * f });
    p.level(0.5);
  }, { into: 'Lie' }),
  Lie: clip('Lie', 'rest', 6, true, (p, t, u, a) => {
    carried(p, a);
    lie(p, 1);
    p.breathe(u * 2, 1.2);
    p.neck({ left: 12 * wave(u), up: 3 * wave(u + 0.3) }).head({ left: 8 * wave(u), tilt: 4 * wave(u + 0.2) });
    p.tail({ sweep: 24, wave: 4, at: u });
    p.ears({ turn: 16 * hold(t, 1.4, 1.6, 2.3, 2.6) }, 'R');
    p.blink(blinks(t, 0.7, 2.9, 4.8));
  }),
  FallAsleep: clip('Fall asleep', 'rest', 2.6, false, (p, t, _u, a) => {
    carried(p, a);
    lie(p, 1);
    sleep(p, keys(t, [[0, 0], [0.7, 0.35], [1.1, 0.2], [2.2, 1]]), a);
    p.blink(keys(t, [[0, 0], [0.6, 0.7], [1, 0.3], [1.8, 1]]));
  }, { into: 'Sleep' }),
  Sleep: clip('Sleep', 'rest', 5, true, (p, t, u, a) => {
    carried(p, a);
    lie(p, 1);
    sleep(p, 1, a);
    p.breathe(u, 2.2);
    p.blink(1);
    p.ears({ back: 10 * hold(t, 3, 3.05, 3.1, 3.25) }, 'L');
  }),
  GetUp: clip('Get up', 'rest', 1.5, false, (p, t, _u, a) => {
    carried(p, a);
    lie(p, 1 - ramp(t, 0.1, 1.25));
    p.up += 9 * hold(t, 0.2, 0.6, 0.7, 1.3);
    p.level(0.5);
  }, { into: 'Idle' }),

  EatStart: clip('Head down to eat', 'eat', 0.9, false, (p, t, _u, a) => (carried(p, a), graze(p, a, ramp(t, 0, 0.9))), { into: 'Eat' }),
  Eat: clip('Eat off the ground', 'eat', 4, true, (p, t, u, a) => {
    carried(p, a);
    graze(p, a, 1, 0.03 + 0.1 * hold(t, 2.4, 2.7, 3.3, 3.8));
    // it tears and chews, and moves on a hand's breadth
    p.jaw(7 + 7 * wave(t * 2));
    p.head({ up: 3 * wave(t * 2 + 0.2), left: 6 * wave(u), tilt: 3 * wave(u * 2) });
    p.neck({ left: 9 * wave(u) });
    p.breathe(u * 2, 0.5);
    p.ears({ turn: 14 * hold(t, 1, 1.2, 1.7, 2) }, 'L').ears({ back: 4 * wave(t * 1.5) }, 'R');
    wag(p, t, M(a).wag, Math.max(1, Math.round(M(a).wagRate * 4)) / 4);
    p.blink(blinks(t, 0.6, 2.5));
  }),
  EatEnd: clip('Head up again', 'eat', 0.9, false, (p, t, _u, a) => (carried(p, a), graze(p, a, 1 - ramp(t, 0, 0.9)), p.jaw(8 * wave(t * 2.5) * (1 - ramp(t, 0.6, 0.9)))), { into: 'Idle' }),
  Drink: clip('Drink', 'eat', 3, true, (p, t, u, a) => {
    carried(p, a);
    graze(p, a, 1, 0.02);
    p.jaw(7 + 5 * wave(t * 3));
    p.head({ up: 1.5 * wave(t * 3) });
    p.breathe(u * 2, 0.6);
    p.turn('Tongue', 14 * wave(t * 3));
    p.ears({ back: 5 + 3 * wave(u) });
    p.tail({ wave: M(a).wag * 0.5, at: u });
    p.blink(blinks(t, 1.4));
  }),
  Sniff: clip('Sniff the ground', 'eat', 3, true, (p, t, u, a) => {
    carried(p, a);
    graze(p, a, 1, 0.07 + 0.03 * wave(t));
    p.neck({ left: 16 * wave(u) }).head({ left: 8 * wave(u + 0.06), up: 3 + 2 * wave(t * 4) });
    p.breathe(t * 2, 0.45);
    p.ears({ back: -5 });
    wag(p, t, M(a).wag, 1);
    p.blink(blinks(t, 1.8));
  }),

  Call: clip('Call', 'voice', 1.6, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.12, 0.4, 1, 1.4);
    p.neck({ up: 12 * k }).head({ up: 10 * k });
    p.up += 3 * k;
    p.jaw(24 * hold(t, 0.28, 0.42, 0.95, 1.15) + 2 * k * wave(t * 9));
    p.spine({ arch: -5 * hold(t, 0.1, 0.3, 0.35, 0.6) + 5 * hold(t, 0.4, 0.9, 1, 1.4) });
    p.ears({ back: 14 * k });
    p.tail({ up: 8 * k });
    p.blink(0.5 * k);
  }, { marks: { call: 0.3 } }),
  Yawn: clip('Yawn', 'voice', 2.6, false, (p, t, _u, a) => {
    carried(p, a);
    const k = hold(t, 0.3, 1.1, 1.6, 2.2);
    p.neck({ up: 8 * k }).head({ up: 14 * k, tilt: 6 * k });
    p.jaw(38 * hold(t, 0.4, 1.1, 1.6, 1.95));
    p.turn('Tongue', -10 * k);
    p.ears({ back: 22 * k, out: 8 * k });
    p.blink(hold(t, 0.6, 1, 1.7, 2.3));
    p.breathe(0.25 * k, 2);
  }),

  Happy: clip('Happy', 'feel', 1.6, true, (p, t, u, a) => {
    carried(p, a);
    const b = Math.abs(wave(u));
    p.y += 0.05 * b;
    p.up += 4 * wave(u * 2 + 0.1);
    p.leg('FL', { up: 0.12 * Math.max(0, wave(u)), flex: 40 * Math.max(0, wave(u)) }).leg('FR', { up: 0.12 * Math.max(0, -wave(u)), flex: 40 * Math.max(0, -wave(u)) });
    p.hips(0, 7 * wave(u * 2));
    p.neck({ up: 8, left: 6 * wave(u) }).head({ up: 4, tilt: 7 * wave(u + 0.1) });
    p.tail({ up: 14 });
    wag(p, t, 26, 2.5);
    p.jaw(10 + 2 * wave(u * 4));
    p.ears({ back: 8 + 8 * wave(u * 2) });
    p.blink(0.25);
  }),
  Scared: clip('Cower', 'feel', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    p.y -= 0.2;
    p.z -= 0.06;
    p.up -= 3;
    p.spine({ arch: 16 });
    p.hips(14);
    p.neck({ up: -M(a).neck - 26 }).head({ up: 16 + 1.2 * wave(t * 12.5), left: 7 * wave(u) });
    p.x += 0.004 * wave(t * 12.5);
    p.ears({ back: 40, out: 12 });
    p.tail({ up: -34 - M(a).tail, curl: -44 });
    p.blink(0.1 + 0.5 * hold(t, 1.2, 1.3, 1.4, 1.6));
    p.breathe(u * 4);
  }),
  ShakeOff: clip('Shake itself', 'feel', 1.5, false, (p, t, _u, a) => {
    carried(p, a);
    // from the nose to the tail, one after the other
    const f = (d: number) => hold(t, 0.12 + d, 0.3 + d, 0.8 + d, 1.05 + d) * wave(t * 6 - d * 2.2);
    p.leg('*', { out: 0.07 * hold(t, 0, 0.2, 1.1, 1.4) });
    p.y -= 0.05 * hold(t, 0, 0.2, 1.1, 1.4);
    p.head({ tilt: 26 * f(0) }).neck({ up: -12 * hold(t, 0, 0.2, 0.9, 1.3), tilt: 18 * f(0.05) });
    p.turn('Chest', 0, 0, 8 * f(0.13)).turn('Loin', 0, 0, 6 * f(0.22)).hips(0, 0, 11 * f(0.28));
    p.ears({ out: 34 * Math.abs(f(0.02)), back: 14 * f(0.1) });
    p.tail({ left: 24 * f(0.34), wave: 14 * hold(t, 0.4, 0.6, 1.1, 1.4), at: t * 5 });
    p.blink(hold(t, 0.1, 0.2, 0.9, 1.05));
  }),
  Stretch: clip('Stretch', 'feel', 2.8, false, (p, t, _u, a) => {
    carried(p, a);
    // down before with the hips up, then the hind legs, one at a time
    const f = hold(t, 0.1, 0.8, 1.3, 1.9);
    p.up -= 20 * f;
    p.y -= 0.19 * f;
    p.z -= 0.14 * f;
    p.shift('F', { ahead: 0.16 * f });
    p.spine({ arch: -20 * f });
    p.neck({ up: 14 * f }).level(0.5);
    p.tail({ up: 22 * f });
    p.jaw(16 * hold(t, 0.6, 0.9, 1.2, 1.6));
    p.blink(hold(t, 0.5, 0.9, 1.3, 1.7));
    p.shift('HL', { ahead: -0.3 * hold(t, 1.7, 2.05, 2.2, 2.6), up: 0.05 * hold(t, 1.7, 2, 2.2, 2.6) });
    p.z += 0.05 * hold(t, 1.7, 2.05, 2.2, 2.7);
    p.ears({ back: 14 * f });
  }),

  Threaten: clip('Threaten', 'fight', 2.4, true, (p, t, u, a) => {
    carried(p, a);
    p.up -= 4;
    p.y -= 0.07;
    p.shift('F', { out: 0.06 });
    p.neck({ up: -M(a).neck - 12, left: 4 * wave(u) }).head({ up: 10 + 1 * wave(t * 10), left: 3 * wave(u) });
    p.jaw(13 + 2.5 * wave(t * 10));
    p.spine({ arch: 8 });
    p.ears({ back: 34 });
    p.tail({ up: 14, wave: 5, at: u * 2 });
    p.blink(0.2);
    p.breathe(u * 3);
  }),
  Attack: clip('Lunge and bite', 'fight', 0.95, false, (p, t, _u, a) => {
    carried(p, a);
    const w = hold(t, 0, 0.24, 0.27, 0.4), s = hold(t, 0.28, 0.42, 0.5, 0.9);
    p.z += -0.13 * w + 0.26 * s;
    p.y += -0.11 * w - 0.03 * s;
    p.up += -5 * w + 9 * s;
    p.spine({ arch: 12 * w - 10 * s });
    p.neck({ up: 7 * w - 9 * s }).head({ up: 11 * s, tilt: 9 * s });
    p.jaw(34 * hold(t, 0.2, 0.36, 0.41, 0.46) + 6 * hold(t, 0.44, 0.5, 0.7, 0.9));
    p.leg('FL', { ahead: 0.32 * s, up: 0.14 * hold(t, 0.28, 0.36, 0.36, 0.44), flex: 30 * hold(t, 0.28, 0.36, 0.36, 0.44) });
    p.leg('FR', { ahead: 0.22 * s, up: 0.1 * hold(t, 0.32, 0.4, 0.4, 0.47) });
    p.leg('H', { tip: 26 * s });
    p.ears({ back: 34 * Math.max(w, s) });
    p.tail({ up: 12 * s });
  }, { marks: { bite: 0.43 } }),
  Hurt: clip('Hit', 'fight', 0.75, false, (p, t, _u, a) => {
    carried(p, a);
    const k = keys(t, [[0, 0], [0.09, 1], [0.24, 0.7], [0.6, -0.06], [0.75, 0]]);
    p.x -= 0.1 * k;
    p.z -= 0.07 * k;
    p.y -= 0.1 * k;
    p.roll += 7 * k;
    p.spine({ left: 15 * k, arch: 8 * k });
    p.neck({ up: 11 * k, left: 13 * k }).head({ tilt: 13 * k, up: 8 * k });
    p.jaw(18 * hold(t, 0, 0.08, 0.2, 0.4));
    p.ears({ back: 34 * k });
    p.tail({ up: -20 * k });
    p.blink(hold(t, 0, 0.06, 0.25, 0.4));
  }),
  Die: clip('Fall and lie dead', 'fight', 1.9, false, (p, t, _u, a) => {
    carried(p, a);
    const b = hold(t, 0, 0.35, 0.5, 0.9), k = keys(t, [[0.3, 0], [1, 1.03], [1.2, 0.99], [1.35, 1]]);
    p.y -= 0.24 * b;
    p.up -= 7 * b;
    down(p, Math.max(0, k));
    p.neck({ up: 14 * hold(t, 0, 0.2, 0.3, 0.7) - (M(a).neck + 16) * ramp(t, 0.8, 1.5) }).head({ up: -10 * ramp(t, 0.8, 1.4), tilt: 5 * ring(t - 1.05, 2, 0.5) });
    p.jaw(12 * ramp(t, 0.1, 0.4));
    p.tail({ up: -M(a).tail * ramp(t, 0.7, 1.3) });
    p.ears({ back: 16 * ramp(t, 0.7, 1.2) });
    p.blink(ramp(t, 1.1, 1.5));
  }, { into: 'Dead', marks: { fall: 1 } }),
  Dead: clip('Lie dead', 'fight', 1, true, (p, _t, _u, a) => {
    carried(p, a);
    down(p, 1);
    p.neck({ up: -(M(a).neck + 16) }).head({ up: -10 });
    p.jaw(12);
    p.tail({ up: -M(a).tail });
    p.ears({ back: 16 });
    p.blink(1);
  }),
};

function turn(p: APose, u: number, a: ClipContext, way: 1 | -1): void {
  carried(p, a);
  stride(p, a.gaits.walk, u, { much: 0.5, turn: way });
  p.spine({ left: 14 * way });
  p.neck({ left: 18 * way }).head({ left: 10 * way });
  p.level(0.5);
}
/** The head laid down on the forelegs, `k` of the way. */
function sleep(p: APose, k: number, a: ClipContext): void {
  p.neck({ up: -(M(a).neck + 40) * k, left: 10 * k }).head({ up: (24 - M(a).head) * k, tilt: 8 * k });
  p.tail({ sweep: 60 * k });
  p.ears({ back: 14 * k, out: 8 * k });
}
registerPlan('quadruped', QUADRUPED);
