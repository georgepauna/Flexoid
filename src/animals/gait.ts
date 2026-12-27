import { lerp, smoothstep, TAU } from '../core/math';
import { APose } from './pose';

/**
 * A way of going, for any number of legs. Lengths are leg lengths and `time` is seconds a stride for a leg one metre
 * long (a shorter leg goes round faster, as the root of its length: a mouse and a horse in the same gait move alike).
 */
export interface Gait {
  time: number;
  /** How far a stride takes it. */
  stride: number;
  /** How much of a stride a foot is on the ground: over a half is a walk, under it there is a moment in the air. */
  down: number;
  /** When in the stride each foot comes down, 0 to 1. */
  beats: Record<string, number>;
  /** How high the feet are lifted: all, or [fore, hind]. */
  lift: number | [number, number];
  /** How far ahead of where it stands the middle of a foot's step is: [fore, hind]. */
  ahead?: [number, number];
  /** How much a lifted foot folds back at the wrist and the hock, and its toe, degrees: [fore, hind]. */
  flex?: [number, number];
  curl?: number;
  /** How far the heel comes up before the foot leaves, degrees. */
  tip?: number;
  /** The feet nearer to the middle line (under 0) or further out. */
  out?: number;
  /** The trunk: carried higher or lower, up and down `times` a stride with its highest place at `at`. */
  carry?: number;
  bob?: { much: number; times: number; at: number };
  /** Its nose up and down once a stride (degrees), highest at `at`; the back rounded and stretched, roundest at `at`. */
  pitch?: { much: number; at: number };
  arch?: { much: number; at: number };
  /** From side to side with the hips and the shoulders: the trunk in leg lengths, the roll and the bend in degrees. */
  sway?: number;
  roll?: number;
  bend?: number;
  /** The head nods (degrees), `times` a stride. */
  nod?: { much: number; times: number; at: number };
}

export const GAITS: Record<'walk' | 'trot' | 'pace' | 'canter' | 'gallop' | 'bound' | 'stalk' | 'slink' | 'tripod' | 'ripple', Gait> = {
  walk: { time: 1.15, stride: 1.5, down: 0.64, beats: { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75, L: 0, R: 0.5 }, lift: [0.15, 0.12], flex: [55, 14], curl: 40, tip: 30, bob: { much: 0.018, times: 2, at: 0.12 }, sway: 0.03, roll: 2.4, bend: 5, nod: { much: 4, times: 2, at: 0.05 } },
  trot: { time: 0.72, stride: 2.2, down: 0.42, beats: { HL: 0, FR: 0.01, HR: 0.5, FL: 0.51, L: 0, R: 0.5 }, lift: [0.26, 0.2], flex: [75, 22], curl: 60, tip: 36, carry: -0.02, bob: { much: 0.045, times: 2, at: 0.46 }, sway: 0.012, roll: 1.6, bend: 3, nod: { much: 1.5, times: 2, at: 0.4 } },
  pace: { time: 0.8, stride: 2.1, down: 0.5, beats: { HL: 0, FL: 0.04, HR: 0.5, FR: 0.54, L: 0, R: 0.5 }, lift: [0.2, 0.16], flex: [55, 18], curl: 50, tip: 32, bob: { much: 0.03, times: 2, at: 0.4 }, sway: 0.07, roll: 5, bend: 2, nod: { much: 3, times: 2, at: 0.3 } },
  canter: { time: 0.56, stride: 2.9, down: 0.34, beats: { HL: 0, HR: 0.2, FL: 0.24, FR: 0.46, L: 0, R: 0.42 }, lift: [0.3, 0.24], flex: [85, 30], curl: 60, tip: 40, carry: -0.035, bob: { much: 0.07, times: 1, at: 0.95 }, pitch: { much: 7, at: 0.05 }, arch: { much: 9, at: 0.0 }, roll: 1.5, bend: 1.5, nod: { much: 6, times: 1, at: 0.6 } },
  gallop: { time: 0.42, stride: 4.2, down: 0.21, beats: { HL: 0, HR: 0.1, FR: 0.46, FL: 0.56, L: 0, R: 0.4 }, lift: [0.42, 0.34], ahead: [0.04, 0.1], flex: [70, 40], curl: 70, tip: 45, carry: -0.055, bob: { much: 0.075, times: 1, at: 0.88 }, pitch: { much: 7, at: 0.14 }, arch: { much: 26, at: 0.93 }, roll: 1, nod: { much: 9, times: 1, at: 0.66 } },
  bound: { time: 0.5, stride: 3.4, down: 0.24, beats: { HL: 0, HR: 0.02, FL: 0.48, FR: 0.55, L: 0, R: 0 }, lift: [0.34, 0.3], ahead: [0.05, 0.12], flex: [80, 30], curl: 60, tip: 45, bob: { much: 0.14, times: 1, at: 0.36 }, pitch: { much: 13, at: 0.16 }, arch: { much: 34, at: 0.9 }, nod: { much: 8, times: 1, at: 0.6 } },
  stalk: { time: 2.2, stride: 1.15, down: 0.74, beats: { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75, L: 0, R: 0.5 }, lift: [0.17, 0.12], flex: [50, 10], curl: 35, tip: 16, carry: -0.24, bob: { much: 0.01, times: 2, at: 0.1 }, sway: 0.03, roll: 4, bend: 8, nod: { much: 1, times: 2, at: 0 } },
  // lower than a stalk and nearly as fast as a trot: long flat steps one foot after the other, never all four off the ground, and the trunk rides level over them
  slink: { time: 0.66, stride: 1.9, down: 0.54, beats: { HL: 0, FL: 0.2, HR: 0.5, FR: 0.7, L: 0, R: 0.5 }, lift: [0.15, 0.13], ahead: [0.05, 0.03], flex: [62, 16], curl: 50, tip: 26, carry: -0.42, bob: { much: 0.008, times: 2, at: 0.1 }, sway: 0.015, roll: 2.5, bend: 5, nod: { much: 0.8, times: 2, at: 0 } },
  // three legs at a time, as an insect goes; and one after the other along each side, as a spider's and a centipede's do
  tripod: { time: 0.5, stride: 1.1, down: 0.54, beats: { L1: 0, R2: 0, L3: 0, R1: 0.5, L2: 0.5, R3: 0.5 }, lift: 0.16, curl: 10, tip: 0, bob: { much: 0.012, times: 2, at: 0.25 }, roll: 1.2, bend: 1 },
  ripple: { time: 0.6, stride: 1, down: 0.62, beats: { L1: 0, R2: 0.06, L3: 0.12, R4: 0.18, R1: 0.5, L2: 0.56, R3: 0.62, L4: 0.68 }, lift: 0.18, curl: 8, tip: 0, bob: { much: 0.012, times: 2, at: 0.25 }, roll: 0.8, bend: 0.8 },
};

const fr = (x: number): number => x - Math.floor(x);
const cosAt = (u: number, times: number, at: number): number => Math.cos(TAU * times * (u - at));

/**
 * The legs and the trunk of a gait at `u` (0 to 1) of its stride, laid on a pose. `much` under 1 takes shorter and
 * lower steps in the same time; `back` goes backward, `side` sideways (to its left), `turn` round to its left on the spot.
 */
export function stride(p: APose, g: Gait, u: number, o: { much?: number; back?: boolean; side?: number; turn?: number } = {}): void {
  const much = o.much ?? 1, d = g.down, half = (g.stride * d * much) / 2, sgn = o.back ? -1 : 1;
  p.y += g.carry ?? 0;
  if (g.bob) p.y += g.bob.much * much * cosAt(u, g.bob.times, g.bob.at);
  if (g.pitch) p.up += g.pitch.much * much * cosAt(u, 1, g.pitch.at);
  if (g.arch) p.spine({ arch: g.arch.much * much * cosAt(u, 1, g.arch.at) });
  // (over the hind foot that is down: hips and shoulders go from side to side with the walk)
  const s = Math.sin(TAU * (u - (g.beats.HL ?? g.beats.L ?? 0) + 0.02)) * much;
  p.x += (g.sway ?? 0) * s;
  p.roll += -(g.roll ?? 0) * s;
  p.spine({ left: (g.bend ?? 0) * Math.cos(TAU * (u - (g.beats.HL ?? 0))) * much });
  if (g.nod) p.neck({ up: g.nod.much * much * cosAt(u, g.nod.times, g.nod.at) });
  for (const l of p.skel.legs) {
    const fore = l.kind === 'fore' ? 0 : 1, at = fr(u - (g.beats[l.id] ?? (l.side > 0 ? 0 : 0.5))), lift = (typeof g.lift === 'number' ? g.lift : g.lift[fore]) * (0.35 + 0.65 * much), mid = g.ahead?.[fore] ?? 0, flex = g.flex?.[fore] ?? 0;
    // where on its way the foot is, from 1 (as far ahead as it comes) to -1
    let way: number, up = 0, flat = 1, tip = 0, bend = 0, curl = 0;
    if (at < d) {
      way = 1 - (2 * at) / d;
      tip = (g.tip ?? 0) * smoothstep(0.62, 1, at / d);
    } else {
      // through the air: it leaves and comes down as fast as the ground goes
      const v = (at - d) / (1 - d), v2 = v * v, v3 = v2 * v, m = (-2 / d) * (1 - d);
      way = -(2 * v3 - 3 * v2 + 1) + (v3 - 2 * v2 + v) * m + (-2 * v3 + 3 * v2) + (v3 - v2) * m;
      up = lift * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.8)), 1.25);
      flat = 1 - smoothstep(0, 0.3, v) * (1 - smoothstep(0.72, 1, v));
      tip = (g.tip ?? 0) * (1 - smoothstep(0, 0.35, v));
      bend = flex * Math.sin(Math.PI * Math.pow(v, 0.75));
      curl = (g.curl ?? 0) * Math.sin(Math.PI * Math.pow(v, 0.7));
    }
    const go = way * half * sgn, legs = p.legs[l.id], rest = p.skel.at[p.skel.index[l.toe]];
    // (round on the spot, a foot goes along a circle about the root)
    const turn = o.turn ?? 0, root = p.skel.at[0], rx = rest.x - root.x, rz = rest.z - root.z, r = Math.hypot(rx, rz) || 1;
    if (turn) (legs.ahead += (way * half * turn * -rx) / r), (legs.out += (way * half * turn * rz * l.side) / r);
    else (legs.ahead += go * (1 - Math.abs(o.side ?? 0)) + mid * much), (legs.out += way * half * (o.side ?? 0) * l.side);
    legs.out += g.out ?? 0;
    legs.up += up;
    legs.flat = Math.min(legs.flat, flat);
    legs.tip += tip * (o.back ? 0.4 : 1);
    legs.flex += bend;
    legs.curl += curl;
  }
}

/** One gait on the way into another (`k` 0 to 1): the numbers between theirs. */
export function between(a: Gait, b: Gait, k: number): Gait {
  const n = (x: number | undefined, y: number | undefined) => lerp(x ?? 0, y ?? 0, k), two = (x?: number | [number, number], y?: number | [number, number]): [number, number] => { const f = (v?: number | [number, number]): [number, number] => (v === undefined ? [0, 0] : typeof v === 'number' ? [v, v] : v), p = f(x), q = f(y); return [n(p[0], q[0]), n(p[1], q[1])]; };
  return { ...(k < 0.5 ? a : b), time: n(a.time, b.time), stride: n(a.stride, b.stride), down: n(a.down, b.down), lift: two(a.lift, b.lift), ahead: two(a.ahead, b.ahead), flex: two(a.flex, b.flex), curl: n(a.curl, b.curl), tip: n(a.tip, b.tip), out: n(a.out, b.out), carry: n(a.carry, b.carry), sway: n(a.sway, b.sway), roll: n(a.roll, b.roll), bend: n(a.bend, b.bend) };
}
/** How fast a gait goes, m/s, on legs so many metres long; and how long its stride takes. */
export const gaitSpeed = (g: Gait, leg: number): number => (g.stride * leg) / gaitTime(g, leg);
export const gaitTime = (g: Gait, leg: number): number => g.time * Math.sqrt(leg);
