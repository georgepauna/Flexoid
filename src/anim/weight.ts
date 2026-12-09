import { Vector3 } from 'three';
import type { BoneName } from '../core/bones';

/**
 * A body's weight, bone by bone: the share of it each piece carries, and how far along from the bone's joint to the
 * next it sits (the usual figures for a grown body, near enough for any build here).
 */
const MASS: [from: BoneName, to: BoneName, share: number, along: number][] = [
  ['Neck', 'Head', 0.08, 2],
  ['Hips', 'Spine', 0.142, 0.3],
  ['Spine', 'Chest', 0.139, 0.5],
  ['Chest', 'Neck', 0.216, 0.5],
  ...(['Left', 'Right'] as const).flatMap((s): [BoneName, BoneName, number, number][] => [
    [`${s}UpperArm`, `${s}LowerArm`, 0.028, 0.44],
    [`${s}LowerArm`, `${s}Hand`, 0.016, 0.43],
    [`${s}Hand`, `${s}Hand`, 0.006, 0],
    [`${s}UpperLeg`, `${s}LowerLeg`, 0.1, 0.43],
    [`${s}LowerLeg`, `${s}Foot`, 0.0465, 0.43],
    [`${s}Foot`, `${s}Toes`, 0.0145, 0.5],
  ]),
];

const _a = new Vector3();
const _b = new Vector3();

/**
 * The centre of a body's weight, from where its joints are (`at` gives a joint's place, in any one space). It is this
 * point that gravity and the ground act on: it cannot fall faster than a dropped stone, it flies in an arc while no
 * foot is down, and a body that stands still has it over its feet. `clipMotion` and `weightFaults` (`motion.ts`) hold a clip to that.
 */
export function massCentre(at: (bone: BoneName) => Vector3, out = new Vector3()): Vector3 {
  out.set(0, 0, 0);
  for (const [from, to, share, along] of MASS) out.addScaledVector(_a.copy(at(from)).lerp(_b.copy(at(to)), along), share);
  return out;
}

/** Metres a second squared. A clip is timed for a figure of 1.75 m: in its own lengths (leg lengths) a fall is 9.81 / 0.88 a second squared. */
export const GRAVITY = 9.81;
/** The length of the reference figure's leg, hip joint to ankle, in metres: what the hips' and the feet's offsets are counted in. */
export const LEG = 0.88;

/**
 * The height of a body thrown into the air, in the units of `y0` and `y1` (leg lengths, for `p.hips`): it leaves the
 * ground at `t0` and height `y0`, comes down at `t1` and `y1`, and between them falls as everything does. How high it
 * gets is not a choice: it follows from how long it is up. `slow` under 1 stretches the hang (a comic leap), over 1
 * would be a heavier world.
 */
export function flight(t: number, t0: number, t1: number, y0: number, y1: number, slow = 1): number {
  const k = Math.min(Math.max((t - t0) / (t1 - t0), 0), 1);
  return y0 + (y1 - y0) * k + ((0.5 * GRAVITY * slow) / LEG) * (t1 - t0) ** 2 * k * (1 - k);
}

/** How high a body gets that is in the air for `time` seconds, in leg lengths: a tenth of a second is a centimetre and a half, half a second 36 cm. */
export const rise = (time: number, slow = 1): number => ((GRAVITY * slow) / LEG) * time * time / 8;

/**
 * What a limb does once it has been stopped: on a little past the place, back, and still; 0 before `t` is 0, and its
 * first swing is the largest, about 0.6 of 1. Add it, times a few degrees, to whatever came to rest at that moment.
 */
export const settle = (t: number, rate = 2.2, fade = 5): number => (t <= 0 ? 0 : Math.exp(-fade * t) * Math.sin(2 * Math.PI * rate * t));

/** The same move a moment later: what is further from the trunk follows what is nearer (chest, then head; upper arm, forearm, hand). */
export const late = (move: (t: number) => number, by: number) => (t: number): number => move(t - by);
