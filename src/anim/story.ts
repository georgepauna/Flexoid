import { breath, looks, lookWith, shifts, shiftWith, weigh } from './living';
import { Quaternion, Vector3 } from 'three';
import { clamp, lerp, smoothstep, TAU, hyp } from '../core/math';
import { ArmPose, curve, GripAim, Pose, rz } from './pose';
import { ClipDef, stride, strideThrown } from './gait';
import { flight, late, settle } from './weight';
import { BLOWPIPE, CAMERA, FIDDLE, LUTE, MICROPHONE, TOBACCOPIPE, WHISTLE } from '../props';

/**
 * The clips an adventure or story game asks for beyond standing, walking and
 * waving: getting around quietly or with a load, talking and feeling, handling
 * things, and a fight from guard to defeat. Same house style as the basics:
 * clear silhouettes, anticipation before a move, a held extreme after it.
 */

/** Where the fist with the pestle is over the mortar on the left palm (`Grind`), and where the right hand meets the skin of the drum (`Drum`); how far the hand comes away before each of its eight beats. */
const GRIND: V3 = [0.075, -0.02, 0.3];
const DRUM: V3 = [0.04, 0.1, 0.29];
const DRUMMED = [1, 0.45, 0.45, 1, 0.45, 1, 0.45, 0.3];

/** `Fiddle`: the way the neck of the fiddle runs from the chin, the way its belly faces and the way the bow lies across it (to its tip), as the player has them (left is +X), and where the end under the jaw is from the chest. */
const FIDDLED: Record<'d' | 'top' | 'bow' | 'chin', V3> = { d: [0.6, -0.05, 0.8], top: [-0.169, 0.968, 0.188], bow: [0.783, 0.247, -0.572], chin: [0.07, 0.25, 0.1] };
/** `PlayLute`: the way the neck of the lute runs up to the fist, the way its strings face and the way down across them, as the player has them (left is +X), and where the middle of its body is from the chest. */
const LUTED = ((): Record<'d' | 'top' | 'across' | 'mid', V3> => {
  const d = new Vector3(0.87, 0.42, 0.22).normalize(), top = new Vector3(-0.1, 0.3, 0.95), across = new Vector3();
  top.addScaledVector(d, -top.dot(d)).normalize();
  across.crossVectors(d, top);
  return { d: d.toArray(), top: top.toArray(), across: across.toArray(), mid: [-0.09, -0.1, 0.26] };
})();
const sin = Math.sin;
const cos = Math.cos;
const _chest = new Quaternion();
const _v = new Vector3();

export type V3 = [number, number, number];

/** Arms hanging the way every one-shot starts and ends. */
export const REST: ArmPose = { raise: -68, swing: -5, elbow: 30, twist: -8 };

/** How much further out a hand before the belt is held by the heaviest trunk than by a slight one (reference metres; `Manner.heavy`). */
export const BELLY = 0.07;

export function mixArm(a: ArmPose, b: ArmPose, k: number): ArmPose {
  const wa = a.wrist ?? [0, 0, 0];
  const wb = b.wrist ?? [0, 0, 0];
  return {
    raise: lerp(a.raise ?? 0, b.raise ?? 0, k),
    swing: lerp(a.swing ?? 0, b.swing ?? 0, k),
    fwd: lerp(a.fwd ?? 0, b.fwd ?? 0, k),
    twist: lerp(a.twist ?? 0, b.twist ?? 0, k),
    elbow: lerp(a.elbow ?? 0, b.elbow ?? 0, k),
    shrug: lerp(a.shrug ?? 0, b.shrug ?? 0, k),
    wrist: [lerp(wa[0], wb[0], k), lerp(wa[1], wb[1], k), lerp(wa[2], wb[2], k)],
  };
}

export const mix3 = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/** 0 → 1 between a and b, back to 0 between c and d. */
export const pulse = (t: number, a: number, b: number, c: number, d: number) => smoothstep(a, b, t) * (1 - smoothstep(c, d, t));
/** A tool swung round an axis: its head goes along `dir`, and its edge leads the way round. */
export const swung = (dir: V3, about: V3, mix = 1): GripAim => ({
  up: dir,
  fwd: [about[1] * dir[2] - about[2] * dir[1], about[2] * dir[0] - about[0] * dir[2], about[0] * dir[1] - about[1] * dir[0]],
  mix,
});
/** A foot picked up and put down again while k goes 0 → 1. */
export const hopOver = (k: number, h: number) => h * sin(Math.PI * clamp(k, 0, 1));

/** Standing easy: the pose a one-shot leaves from and comes back to. */
export function stand(p: Pose): void {
  p.hips(0, -0.03, 0);
  p.arm('L', REST);
  p.arm('R', REST);
  p.fingers('both', 0.45);
  p.foot('L', { x: 0.06, z: 0.02, yaw: 18 });
  p.foot('R', { x: -0.06, z: -0.02, yaw: 14 });
}

// (what a body does while it waits is there; the clip files have it from here)
export { weigh };

// ---- onto a seat and off it ------------------------------------------------------

/** `Sit` as its loop begins: what sitting down ends in and getting up starts from. */
const SEATED = {
  thigh: 0.512,
  L: { raise: -76, swing: 15.5, elbow: 70, twist: -40, wrist: [-58, -15, 0], shrug: 3 } as ArmPose,
  R: { raise: -84, swing: 27, elbow: 47, twist: -41, wrist: [-46, -8, 0], shrug: 3 } as ArmPose,
};
/**
 * Where the feet are under a body that sits down or gets up, in leg lengths ahead of the spot it sits over: under the
 * knees of the seated, where `Sit` has its left foot. The body stands over them before `SitDown` and after `StandUp`,
 * so a character is that far in front of its seat when the one begins and the other ends.
 */
export const SEAT_FEET = SEATED.thigh - 0.1;

/**
 * A body between standing before a seat and sitting on it. `down`: the hips on their way back and down. `lean`: the
 * trunk forward over the feet, for as long as the legs have the weight. `slouch`: let go into the seat. `arms`: the
 * hands on the thighs. `feet`: out from under the knees to where the seated have them. `glance`: a look back at the seat.
 */
function overSeat(p: Pose, o: { down: number; lean: number; slouch: number; arms: number; feet: number; glance: number }): void {
  const d = SEATED.thigh;
  p.hips(0, lerp(-0.03, -d + 0.03, o.down), lerp(SEAT_FEET - 0.04, -0.07, o.down), lerp(2 + 16 * o.lean, -14, o.slouch), 0, 0);
  p.spine(lerp(-2 + 40 * o.lean, 24, o.slouch), 0, -3 * o.slouch);
  p.head(lerp(6 * o.glance - 22 * o.lean, -8, o.slouch), lerp(-34 * o.glance, 10 * sin(1), o.slouch), 5 * o.slouch);
  // the arms go forward with the trunk, for the balance, and come to rest on the thighs
  const out = (rest: ArmPose): ArmPose => ({ ...rest, swing: (rest.swing ?? 0) + 34 * o.lean, elbow: (rest.elbow ?? 0) + 18 * o.lean });
  p.arm('L', mixArm(out(REST), SEATED.L, o.arms));
  p.arm('R', mixArm(out({ ...REST, raise: -71, swing: -3 }), SEATED.R, clamp(o.arms * 1.1 - 0.1, 0, 1)));
  // (a foot with no weight on it is slid, not lifted: the right goes out on its heel)
  p.foot('L', { x: lerp(0.09, 0.14, o.feet), z: SEAT_FEET, yaw: lerp(14, 32, o.feet) });
  p.foot('R', { x: lerp(-0.09, -0.12, o.feet), z: lerp(SEAT_FEET, d + 0.2, o.feet), yaw: lerp(12, 22, o.feet), pitch: -24 * o.feet });
}

export const STORY: Record<string, ClipDef> = {
  // ---- standing about ------------------------------------------------------------

  SitDown: {
    label: 'Sit down',
    group: 'Basics',
    duration: 1.8,
    loop: false,
    into: 'Sit',
    fn: (() => {
      const lean = curve([[0, 0], [0.25, 0.35], [0.65, 1], [0.95, 1], [1.4, 0.12], [1.8, 0]]);
      return (p, t) =>
        // a look back for the seat, the seat goes back and the chest forward, down onto it, and only then let go
        overSeat(p, { down: smoothstep(0.25, 1.15, t), lean: lean(t), slouch: smoothstep(1.05, 1.6, t), arms: smoothstep(0.7, 1.5, t), feet: smoothstep(1.2, 1.65, t), glance: smoothstep(0, 0.3, t) * (1 - smoothstep(0.55, 0.95, t)) });
    })(),
  },

  StandUp: {
    label: 'Stand up',
    group: 'Basics',
    duration: 1.7,
    loop: false,
    from: 'Sit',
    fn: (() => {
      const lean = curve([[0, 0], [0.45, 0.8], [0.75, 1], [1.0, 0.9], [1.4, 0.12], [1.7, 0]]);
      return (p, t) =>
        // the feet come back under the knees and the chest over them first: then the legs can take the weight, and the hands push off the thighs
        overSeat(p, { down: 1 - smoothstep(0.5, 1.3, t), lean: lean(t), slouch: 1 - smoothstep(0.1, 0.55, t), arms: 1 - smoothstep(0.75, 1.5, t), feet: 1 - smoothstep(0.05, 0.45, t), glance: 0 });
    })(),
  },

  Crouch: {
    label: 'Crouch',
    group: 'Basics',
    duration: 7,
    loop: true,
    fn: (() => {
      const look = looks(7, [0.4, 34, 2], [2.0, 12, -4], [3.2, -36, 2], [5.4, 0, 3]), weight = shifts(7, [0.7, 0.35], [3.5, -0.35]);
      return (p: Pose, _t: number, u: number) => {
        const b = breath(u, 3), w = weight(u);
        // down on the haunches, back heel off the ground, watching: the eyes go first, the chest after them, and the weight
        // rocks over the foot on the side it looks to
        p.hips(0.03 * w.k, -0.47 - 0.005 * b - 0.02 * w.dip, -0.12 + 0.015 * w.k, 22, 0, 2 * w.k);
        p.spine(18 - 1.7 * b, 0, -3 * w.k);
        p.head(-32, 0, 0);
        p.arm('L', { raise: -60, swing: 40 + 5 * w.k, elbow: 58 + 2 * b, twist: -16, wrist: [-10, 0, 0], shrug: 1.5 * b });
        p.arm('R', { raise: -62, swing: 34 - 5 * w.k, elbow: 66 + 1.5 * b, twist: -16, wrist: [-10, 0, 0], shrug: 1.5 * b });
        p.fingers('both', 0.4);
        p.foot('L', { x: 0.12, z: 0.08, yaw: 26 });
        p.foot('R', { x: -0.12, z: -0.12, yaw: 20, pitch: 30 + 7 * w.k });
        lookWith(p, look(u), 0.36, 0.06);
      };
    })(),
  },

  Kneel: {
    label: 'Kneel',
    group: 'Basics',
    duration: 7,
    loop: true,
    fn: (() => {
      const look = looks(7, [3.0, 7, 13], [4.9, 0, 0]);
      return (p: Pose, _t: number, u: number) => {
        const b = breath(u, 2.0), up = pulse(u, 0.42, 0.53, 0.68, 0.8);
        // one knee on the ground, the other up with a hand on it, head bowed: a deep breath lifts it a moment, and it goes down again
        p.hips(-0.01, -0.515 - 0.003 * b + 0.006 * up, 0.012 * up, 4, 0, 0);
        p.spine(9 - 1.8 * b - 6 * up, -3 * up, 0);
        p.head(17 + 0.9 * b, 0, -2);
        p.arm('L', { ...REST, wrist: [-35, 0, 0], shrug: 1.5 * b });
        p.reach('L', { at: [0.1, 0.05, 0.33], space: 'hips', elbow: [0.9, -0.6, -0.2] });
        p.arm('R', { raise: -80 - b, swing: 2 - 5 * up, elbow: 10 + 5 * up, twist: -8, shrug: 1.5 * b });
        p.fingers('L', 0.4).fingers('R', 0.85);
        p.foot('L', { x: 0.02, z: 0.47, yaw: 6 });
        p.foot('R', { x: -0.02, z: -0.65, pitch: 75, yaw: 4 });
        lookWith(p, look(u), 0.15, 0);
      };
    })(),
  },

  KneelBoth: {
    label: 'Kneel on both knees',
    group: 'Basics',
    duration: 7,
    loop: true,
    fn: (() => {
      const look = looks(7, [1.4, -5, 6], [3.6, 6, 2], [5.8, 0, 0]), weight = shifts(7, [1.2, 0.4], [4.8, -0.3]);
      return (p: Pose, _t: number, u: number) => {
        const b = breath(u, 2), w = weight(u);
        // both knees down and the thighs upright, the toes tucked under; the hands lie on the thighs and the head is a little
        // bowed. A knee gets hard after a time, and the weight goes over to the other
        p.hips(0.022 * w.k, -0.5 - 0.004 * b, 0.02 - 0.01 * w.dip, 3, 0, 2 * w.k);
        p.spine(2 - 1.8 * b + 2 * w.dip, 0, -3.5 * w.k);
        p.head(10 + 0.9 * b, 0, 1.5 * w.k);
        for (const side of ['L', 'R'] as const) {
          p.arm(side, { ...REST, wrist: [-14, 0, 0], shrug: 1.4 * b });
          p.reach(side, { at: [0.105, -0.17, 0.13], space: 'hips', elbow: [0.7, -1, -0.5], roll: -70 });
        }
        p.fingers('both', 0.25);
        p.foot('L', { x: 0.085, z: -0.65, pitch: 75, yaw: -3 });
        p.foot('R', { x: -0.085, z: -0.65, pitch: 75, yaw: -3 });
        lookWith(p, look(u), 0.15, 0);
      };
    })(),
  },

  Squat: {
    label: 'Squat on the heels',
    group: 'Basics',
    duration: 8,
    loop: true,
    fn: (() => {
      const look = looks(8, [0.5, 26, 0], [2.6, 4, -9], [4.4, -26, 2], [6.7, 6, 0]), weight = shifts(8, [2.2, 0.4], [6.3, -0.3]);
      return (p: Pose, _t: number, u: number) => {
        const b = breath(u, 3), w = weight(u);
        // right down with the heels on the ground and the knees wide: the trunk forward between them to keep the weight over
        // the feet, the forearms across the knees and the hands hanging. A rest by the road, a talk at a fire
        p.hips(0.02 * w.k, -0.63 - 0.004 * b - 0.012 * w.dip, -0.17, 30, 0, 1.5 * w.k);
        p.spine(14 - 1.8 * b, 0, -2.5 * w.k);
        p.head(-34, 0, 0);
        for (const side of ['L', 'R'] as const) {
          const k = side === 'L' ? w.k : -w.k;
          p.arm(side, { ...REST, wrist: [26 + 6 * k, 0, 0], shrug: 2 + b });
          p.reach(side, { at: [0.15, 0.12 + 0.002 * b, 0.5 + 0.012 * k], space: 'hips', elbow: [1, -0.5, 0.1], roll: -30 });
        }
        p.fingers('both', 0.3);
        p.foot('L', { x: 0.17, z: 0.04, yaw: 32 });
        p.foot('R', { x: -0.17, z: 0.04, yaw: 32 });
        lookWith(p, look(u), 0.28, 0.05);
      };
    })(),
  },

  SitKnees: {
    label: 'Sit with the knees up',
    group: 'Basics',
    duration: 8,
    loop: true,
    fn: (() => {
      const look = looks(8, [0.6, 18, 2], [2.8, -3, -8], [4.6, -20, 5], [6.8, 4, 0]), rock = shifts(8, [2.5, 1], [6.5, 0]);
      return (p: Pose, _t: number, u: number) => {
        const b = breath(u, 3), w = rock(u).k;
        // on the floor with the knees drawn up and the ankles crossed, the back rounded over them and the hands on the knees
        p.hips(0, -0.9 - 0.002 * b, -0.1, -8, 0, 0);
        p.spine(13 - 1.8 * b + 4 * w, 0, 1.5 * w);
        p.head(-4 + 0.8 * b - 2 * w, 0, 2 - 4 * w);
        for (const side of ['L', 'R'] as const) {
          p.arm(side, { ...REST, wrist: [18, 0, 0], shrug: 1.5 + b });
          p.reach(side, { at: [0.27, 0.19 + 0.002 * b, 0.25], space: 'hips', elbow: [1, -0.6, -0.2], roll: -50 });
        }
        p.fingers('both', 0.3);
        p.foot('L', { x: -0.13, y: 0.035, z: 0.5, pitch: 6, yaw: 22 });
        p.foot('R', { x: 0.13, y: 0, z: 0.4, pitch: -4, yaw: 22 });
        lookWith(p, look(u), 0.22, 0);
      };
    })(),
  },

  Wake: {
    label: 'Wake',
    group: 'Basics',
    duration: 4.6,
    loop: false,
    holds: true,
    fn: (() => {
      const up = curve([[0, 0], [1.0, 0], [1.25, 0.08], [1.75, 0.8], [2.05, 1.03], [2.3, 1], [4.6, 1]]);
      const rub = curve([[0, 0], [2.1, 0], [2.6, 1], [3.5, 1], [4.0, 0], [4.6, 0]]);
      const LAID: ArmPose = { raise: -58, swing: -14, elbow: 6, twist: 30 };
      return (p: Pose, t: number) => {
        const sit = clamp(up(t), 0, 1.03), r = clamp(rub(t), 0, 1), stir = pulse(t, 0.1, 0.5, 0.8, 1.2), b = sin(t * 2.1);
        // on the back as Sleep leaves it: the head rolls over, the body gathers and sits up off the left hand, the right
        // hand rubs the eyes, and it looks about; it ends sitting on the ground
        p.hips(0, -1.0 + 0.03 * sit, -0.5 + 0.02 * sit, -88 + 72 * sit, 0, 0);
        p.spine(-1.2 * b * (1 - sit) + 20 * sit + 5 * stir, 0, 0);
        p.head(-4 + 14 * sit + 8 * r, 26 * (1 - smoothstep(0.2, 1.0, t)) + 24 * smoothstep(3.9, 4.4, t), 0);
        p.arm('L', { ...mixArm(LAID, REST, clamp(sit, 0, 1)), wrist: [-60 * smoothstep(0.3, 0.75, sit), 0, 0] });
        p.reach('L', { at: [0.33, 0.035, -0.74], space: 'world', elbow: [1, -0.2, -0.6], mix: smoothstep(0.3, 0.75, sit) });
        p.arm('R', { ...REST, wrist: [20 * (1 - r), 0, 0] });
        p.reach('R', { at: [0.02, -0.22, 0.15 + 0.006 * b], space: 'chest', elbow: [1, -0.2, -0.5] });
        p.reachOver('R', { at: [0.03 + 0.008 * sin(t * 11), 0.075, 0.085], space: 'mouth', elbow: [0.9, -0.5, 0.2], roll: 50, mix: r });
        p.fingers('L', lerp(0.3, 0.1, clamp(sit, 0, 1))).fingers('R', lerp(0.25, 0.6, r));
        p.foot('L', { x: 0.07, z: lerp(0.67, 0.56, clamp(sit, 0, 1)), pitch: lerp(-72, -48, clamp(sit, 0, 1)), yaw: lerp(28, 12, clamp(sit, 0, 1)) });
        p.foot('R', { x: -0.06, z: lerp(0.63, 0.6, clamp(sit, 0, 1)), pitch: lerp(-70, -62, clamp(sit, 0, 1)), yaw: lerp(32, 14, clamp(sit, 0, 1)) });
      };
    })(),
  },

  Hide: {
    label: 'Hide',
    group: 'Basics',
    duration: 7,
    loop: true,
    fn: (() => {
      const look = looks(7, [0.6, 34, 8], [2.3, 10, -3], [3.2, -34, 8], [5.6, -4, 0]);
      return (p: Pose, _t: number, u: number) => {
        // down behind something low on one knee, made small: the back rounded, the head pulled in between the shoulders and
        // coming up a little to look past it, first on one side, then on the other; a hand on the ground to be off again
        const b = breath(u, 4), l = look(u), peer = pulse(u, 0.1, 0.17, 0.3, 0.38) + pulse(u, 0.47, 0.54, 0.74, 0.82), side = clamp(l.chest / 34, -1, 1);
        p.hips(-0.01 + 0.012 * side, -0.56 - 0.003 * b + 0.022 * peer, -0.04 + 0.012 * peer, 16, 0, 0);
        p.spine(29 - 1.6 * b - 7 * peer, 0, -5 * side * peer);
        p.head(-18 - 3 * peer, 0, 0);
        p.arm('L', { ...REST, wrist: [-30, 0, 0], shrug: 9 + b });
        p.reach('L', { at: [0.1, 0.07, 0.34], space: 'hips', elbow: [0.9, -0.6, -0.2] });
        p.arm('R', { ...REST, wrist: [-62, 0, 0], shrug: 9 + b });
        p.reach('R', { at: [0.2, -0.385 - 0.02 * peer, 0.2], space: 'hips', elbow: [0.9, -0.3, -0.6], roll: -30 });
        p.fingers('L', 0.4).fingers('R', 0.15);
        p.foot('L', { x: 0.03, z: 0.44, yaw: 8 });
        p.foot('R', { x: -0.03, z: -0.6, pitch: 75, yaw: 4 });
        lookWith(p, l, 0.28, 0.06);
      };
    })(),
  },

  Sleep: {
    label: 'Sleep',
    group: 'Basics',
    duration: 6,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU * 2);
      // flat on the back, one hand on the belly, riding the breath
      p.hips(0, -1.0, -0.5, -88, 0, 0);
      p.spine(-1.2 * b, 0, 0);
      p.head(-4, 26, 0);
      p.arm('L', { raise: -58, swing: -14, elbow: 6, twist: 30 });
      p.arm('R', { ...REST, wrist: [20, 0, 0] });
      p.reach('R', { at: [0.02, -0.22 + 0.004 * b, 0.15 + 0.006 * b], space: 'chest', elbow: [1, -0.2, -0.5] });
      p.fingers('L', 0.3).fingers('R', 0.25);
      p.foot('L', { x: 0.07, z: 0.67, pitch: -72, yaw: 28 });
      p.foot('R', { x: -0.06, z: 0.63, pitch: -70, yaw: 32 });
    },
  },

  Lie: {
    label: 'Lie awake',
    group: 'Basics',
    duration: 7,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU * 2);
      // on the back and awake: the head straight on its pillow, for a look to turn it to whoever is by the bed (`watch`),
      // the left hand on the belly where Sleep has the right
      p.hips(0, -1.0, -0.5, -88, 0, 0);
      p.spine(-1.2 * b, 0, 0);
      p.head(-5 + 0.6 * b, 2.5 * sin(u * TAU), 0);
      p.arm('R', { raise: -60, swing: -14, elbow: 8, twist: 30 });
      p.arm('L', { ...REST, wrist: [20, 0, 0] });
      p.reach('L', { at: [0.03, -0.2 + 0.004 * b, 0.15 + 0.006 * b], space: 'chest', elbow: [1, -0.2, -0.5] });
      p.fingers('R', 0.3).fingers('L', 0.25);
      p.foot('L', { x: 0.06, z: 0.64, pitch: -70, yaw: 30 });
      p.foot('R', { x: -0.07, z: 0.67, pitch: -72, yaw: 26 });
    },
  },

  // ---- getting around ------------------------------------------------------------

  Sneak: {
    label: 'Sneak',
    group: 'Move',
    duration: 1.5,
    loop: true,
    speed: 0.63,
    fn: (() => {
      const ST = 0.62;
      const z = stride(ST, 0.3, 0.38, [[0.8, 0.02], [0.93, 0.3]]);
      const y = curve([[0, 0], [ST, 0], [0.74, 0.17], [0.86, 0.13], [0.95, 0.03]], true);
      // the ball of the foot goes down first, then the heel is let down
      const pitch = curve([[0, 12], [0.1, 0], [0.4, 0], [ST, 42], [0.74, 52], [0.9, 30], [0.97, 16]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        // the weight is let down onto each foot after it has felt the ground: lowest a moment after the touch, and well over that foot
        p.hips(0.04 * sin(a + 0.3), -0.3 - 0.02 * cos(2 * a - 0.9), -0.04, 24, -8 * cos(a), 3 * sin(a + 0.3));
        p.spine(22, 12 * cos(a), -3 * sin(a + 0.3));
        p.head(-34, 24 * sin(a + 0.6), 0);
        // hands held out in front, feeling the way: the forearms a moment behind the upper arms, and not quite alike
        const sw = cos(a), lag = cos(a - 0.5);
        p.arm('L', { raise: -52, swing: 36 - 14 * sw, elbow: 84 + 7 * lag, twist: 10, wrist: [-20 - 6 * lag, 0, 0], shrug: 5 });
        p.arm('R', { raise: -54, swing: 33 + 12 * sw, elbow: 88 - 6 * lag, twist: 10, wrist: [-20 + 6 * lag, 0, 0], shrug: 5 });
        p.fingers('both', 0.3);
        p.foot('L', { x: 0.05, z: z(u), y: y(u), pitch: pitch(u), yaw: 10 });
        p.foot('R', { x: -0.05, z: z(u + 0.5), y: y(u + 0.5), pitch: pitch(u + 0.5), yaw: 10 });
      };
    })(),
  },

  March: {
    label: 'March',
    group: 'Move',
    duration: 1,
    loop: true,
    speed: 1.2,
    fn: (() => {
      const ST = 0.58;
      const z = strideThrown(ST, 0.36, 0.45, 0.18, 0.25);
      // the leg thrown out straight and low with the toe pointed, the foot set down nearly flat
      const y = curve([[0, 0], [ST, 0], [0.66, 0.03], [0.78, 0.07], [0.9, 0.05], [0.97, 0.012]], true);
      const pitch = curve([[0, -6], [0.06, 0], [0.36, 0], [0.52, 24], [ST, 50], [0.66, 58], [0.78, 30], [0.9, 12], [0.97, -4]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU, sw = cos(a);
        // drilled out of its swagger: the trunk upright and square, the hips hardly rolling, the eyes to the front
        p.hips(0.02 * sin(a - 0.3), -0.022 - 0.01 * cos(2 * a - 0.35), 0, 1, -6 * cos(a), 2.5 * sin(a));
        p.spine(-3, 9 * cos(a), -3 * sin(a));
        p.head(2, -3 * cos(a), 0);
        // the arms swung straight from the shoulder, to the height of the belt in front, the fists shut
        p.arm('L', { raise: -79, swing: 6 - 34 * sw, elbow: 5 + 5 * Math.max(0, -sw), twist: -8, shrug: 1.5 * sin(a) });
        p.arm('R', { raise: -79, swing: 6 + 34 * sw, elbow: 5 + 5 * Math.max(0, sw), twist: -8, shrug: -1.5 * sin(a) });
        p.fingers('both', 0.9);
        p.foot('L', { x: 0.045, z: z(u), y: y(u), pitch: pitch(u), yaw: 9 });
        p.foot('R', { x: -0.045, z: z(u + 0.5), y: y(u + 0.5), pitch: pitch(u + 0.5), yaw: 9 });
      };
    })(),
  },

  Wade: {
    label: 'Wade',
    group: 'Move',
    duration: 1.8,
    loop: true,
    speed: 0.42,
    fn: (() => {
      // through water to the thigh: each leg is lifted high and brought round and forward against it, the trunk leans
      // into it and turns with the leg, the arms are held up out of the wet and row the air
      const ST = 0.62;
      const z = strideThrown(ST, 0.24, 0.3, 0.2, 0.25);
      const y = curve([[0, 0], [ST, 0], [0.7, 0.1], [0.8, 0.21], [0.9, 0.13], [0.97, 0.02]], true);
      const pitch = curve([[0, -4], [0.08, 0], [0.4, 0], [ST, 30], [0.72, 44], [0.86, 14], [0.97, -4]], true);
      const out = curve([[0, 0], [ST, 0], [0.8, 1], [0.97, 0.1]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU, sw = cos(a);
        p.hips(0.045 * sin(a - 0.3), -0.05 - 0.014 * cos(2 * a - 0.5), 0, 9, -10 * cos(a), 4 * sin(a));
        p.spine(10, 14 * cos(a), -4 * sin(a));
        p.head(-6, -6 * cos(a), 0);
        p.arm('L', { raise: -36 + 5 * sin(a), swing: 14 - 16 * sw, elbow: 80 + 8 * sw, twist: 24, wrist: [-10, 0, 0], shrug: 6 });
        p.arm('R', { raise: -36 - 5 * sin(a), swing: 14 + 16 * sw, elbow: 80 - 8 * sw, twist: 24, wrist: [-10, 0, 0], shrug: 6 });
        p.fingers('both', 0.25);
        p.foot('L', { x: 0.1 + 0.05 * out(u), z: z(u), y: y(u), pitch: pitch(u), yaw: 12 });
        p.foot('R', { x: -0.1 - 0.05 * out(u + 0.5), z: z(u + 0.5), y: y(u + 0.5), pitch: pitch(u + 0.5), yaw: 12 });
      };
    })(),
  },

  Balance: {
    label: 'Balance along a beam',
    group: 'Move',
    duration: 2.4,
    loop: true,
    speed: 0.23,
    fn: (() => {
      // one foot set before the other on a beam, a log or the top of a wall: slow, the arms out wide and tipping
      // against each sway of the hips, the eyes on the next step
      const ST = 0.66;
      const z = strideThrown(ST, 0.2, 0.22, 0.2, 0.25);
      const y = curve([[0, 0], [ST, 0], [0.74, 0.05], [0.86, 0.06], [0.975, 0.024]], true);
      const pitch = curve([[0, 8], [0.1, 0], [0.42, 0], [ST, 34], [0.74, 40], [0.9, 22], [0.97, 12]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU, tip = sin(a + 0.5) + 0.35 * sin(3 * a + 1);
        p.hips(0.022 * sin(a - 0.3), -0.04 - 0.01 * cos(2 * a - 0.5), 0, 3, -5 * cos(a), 3 * sin(a));
        p.spine(4, 6 * cos(a), -4 * tip);
        p.head(16, 0, 2 * tip);
        p.arm('L', { raise: -14 + 11 * tip, swing: 4, elbow: 12, twist: -20, wrist: [-12, 0, 0], shrug: 4 + 3 * tip });
        p.arm('R', { raise: -14 - 11 * tip, swing: 4, elbow: 12, twist: -20, wrist: [-12, 0, 0], shrug: 4 - 3 * tip });
        p.fingers('both', 0.15);
        p.foot('L', { x: 0.014, z: z(u), y: y(u), pitch: pitch(u), yaw: 7 });
        p.foot('R', { x: -0.014, z: z(u + 0.5), y: y(u + 0.5), pitch: pitch(u + 0.5), yaw: 7 });
      };
    })(),
  },

  Stroll: {
    label: 'Stroll',
    group: 'Move',
    duration: 3.2,
    loop: true,
    speed: 0.6,
    fn: (() => {
      // two strides of an idle walk to one look about
      const ST = 0.64;
      const z = strideThrown(ST, 0.27, 0.44, 0.18, 0.25);
      const y = curve([[0, 0], [ST, 0], [0.7, 0.03], [0.78, 0.06], [0.87, 0.045], [0.95, 0.02]], true);
      const pitch = curve([[0, -12], [0.08, 0], [0.38, 0], [0.54, 22], [ST, 52], [0.7, 60], [0.8, 30], [0.9, -4], [0.96, -13]], true);
      return (p: Pose, _t: number, u: number) => {
        const g = u * 2, a = g * TAU, w = u * TAU;
        // the chest out and the weight a little back, the hips rolling as they like; the head goes where the eyes do
        p.hips(0.03 * sin(a - 0.3), -0.03 - 0.008 * cos(2 * a - 0.35), 0, -2, -7 * cos(a), 4 * sin(a));
        p.spine(-5, 10 * cos(a), -5 * sin(a));
        p.head(-3 + 3 * sin(w + 0.6), 17 * sin(w), 2 * sin(a));
        // the hands behind the back: the left lying in the small of it, the right holding that wrist
        p.arm('L', { ...REST, shrug: -2 });
        p.arm('R', { ...REST, shrug: -2 });
        p.reach('L', { at: [-0.03, 0.035, -0.15], space: 'hips', elbow: [1, -0.2, -0.7], roll: -60 });
        p.reach('R', { at: [-0.045, 0.075, -0.185], space: 'hips', elbow: [1, -0.2, -0.7], roll: -40 });
        p.fingers('L', 0.45).fingers('R', 0.75);
        p.foot('L', { x: 0.05, z: z(g), y: y(g), pitch: pitch(g), yaw: 13 });
        p.foot('R', { x: -0.05, z: z(g + 0.5), y: y(g + 0.5), pitch: pitch(g + 0.5), yaw: 13 });
      };
    })(),
  },

  Wounded: {
    label: 'Walk wounded',
    group: 'Move',
    duration: 1.5,
    loop: true,
    speed: 0.42,
    fn: (() => {
      const ST = 0.66;
      const z = strideThrown(ST, 0.2, 0.29, 0.2, 0.22);
      const y = curve([[0, 0], [ST, 0], [0.76, 0.035], [0.9, 0.025]], true);
      const pitch = curve([[0, -5], [0.08, 0], [0.42, 0], [ST, 26], [0.78, 14], [0.94, -5]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        // the right foot coming down jars the hurt side: the body gives over it and is gathered up again
        const jar = pulse((u + 0.5) % 1, 0, 0.1, 0.24, 0.42);
        // bent over the hurt on the right, the left hand pressed flat to it and the right arm hanging; short flat steps
        p.hips(0.025 * sin(a) - 0.012, -0.07 - 0.025 * jar, 0, 13, -3 * cos(a), -5 - 3 * jar);
        p.spine(19 + 3 * jar, 4 * cos(a) - 5, -8 - 3 * jar);
        p.head(8 + 5 * jar, 3, -4);
        p.arm('L', { ...REST, wrist: [10, 0, 0], shrug: 5 + 2 * jar });
        p.reach('L', { at: [-0.13, 0.06, 0.1], space: 'hips', elbow: [1, -0.5, -0.1], roll: -80 });
        p.arm('R', { raise: -74, swing: -4 + 5 * cos(a - 0.5), elbow: 16 + 4 * jar, twist: -6, shrug: -4 });
        p.fingers('L', 0.12).fingers('R', 0.4);
        p.foot('L', { x: 0.06, z: z(u), y: y(u), pitch: pitch(u), yaw: 12 });
        p.foot('R', { x: -0.06, z: z(u + 0.5), y: y(u + 0.5), pitch: pitch(u + 0.5), yaw: 16 });
      };
    })(),
  },

  Skip: {
    label: 'Skip',
    group: 'Move',
    duration: 1.1,
    loop: true,
    speed: 1.7,
    fn: (() => {
      // a step and a hop on the same foot, then the other: on the ground to A, in the air to B, down again on the foot
      // it left from, and the other foot takes the next step at a half
      const D = 1.1, A = 0.2, B = 0.4, F = 0.28, V = (1.7 * D) / 0.86;
      const z1 = F - V * A, z2 = z1 + 0.17, z3 = z2 - V * (0.5 - B);
      // from one place to another, leaving and arriving at the ground's speed
      const pass = (k: number, a: number, b: number, h: number) => {
        const k2 = k * k, k3 = k2 * k;
        return (2 * k3 - 3 * k2 + 1) * a + (3 * k2 - 2 * k3) * b - V * h * (k3 - 2 * k2 + k + k3 - k2);
      };
      const z = (w: number) => {
        w -= Math.floor(w);
        if (w < A) return F - V * w;
        if (w < B) return pass((w - A) / (B - A), z1, z2, B - A);
        if (w < 0.5) return z2 - V * (w - B);
        return pass((w - 0.5) / 0.5, z3, F, 0.5);
      };
      // the hopping foot just clears the ground; the other knee is thrown up as the hop goes off
      const y = curve([[0, 0], [A, 0], [0.3, 0.05], [B, 0], [0.5, 0], [0.6, 0.12], [0.74, 0.34], [0.86, 0.26], [0.96, 0.04]], true);
      const pitch = curve([[0, -8], [0.05, 0], [0.12, 0], [A, 34], [0.3, 42], [B, 22], [0.44, 4], [0.5, 30], [0.62, 46], [0.8, 24], [0.94, -10]], true);
      const push = curve([[0, -0.06], [0.07, -0.085], [A * D, -0.015]]);
      const give = curve([[B * D, -0.03], [B * D + 0.06, -0.075], [0.5 * D, -0.06]]);
      return (p: Pose, _t: number, u: number) => {
        const h = ((u * 2) % 1) * 0.5 * D, a = u * TAU;
        const up = pulse((u * 2) % 1, A * 2 - 0.12, A * 2 + 0.14, B * 2 - 0.1, B * 2 + 0.12);
        p.hips(0.02 * sin(a), h < A * D ? push(h) : h < B * D ? flight(h, A * D, B * D, -0.015, -0.03) : give(h), 0, 4, 8 * cos(a), 3 * sin(a));
        p.spine(2, -12 * cos(a), -3 * sin(a));
        p.head(-4 - 3 * up, 4 * cos(a), 0);
        // the arm opposite the lifted knee swings up with it
        const sw = cos(a + 0.5);
        p.arm('L', { raise: -66 + 8 * up, swing: -24 * sw, elbow: 52 + 22 * Math.max(-sw, 0), twist: -8, shrug: 3 * up });
        p.arm('R', { raise: -66 + 8 * up, swing: 24 * sw, elbow: 52 + 22 * Math.max(sw, 0), twist: -8, shrug: 3 * up });
        p.fingers('both', 0.45);
        p.foot('L', { x: 0.06, z: z(u), y: y(u), pitch: pitch(u), yaw: 10 });
        p.foot('R', { x: -0.06, z: z(u + 0.5), y: y(u + 0.5), pitch: pitch(u + 0.5), yaw: 10 });
      };
    })(),
  },

  Drunk: {
    label: 'Walk drunk',
    group: 'Move',
    duration: 2.4,
    loop: true,
    speed: 0.52,
    fn: (() => {
      // two strides to one long lurch from side to side
      const ST = 0.66;
      const z = strideThrown(ST, 0.2, 0.3, 0.2, 0.24);
      const y = curve([[0, 0], [ST, 0], [0.74, 0.05], [0.86, 0.045], [0.95, 0.015]], true);
      const pitch = curve([[0, -8], [0.08, 0], [0.42, 0], [ST, 24], [0.78, 10], [0.94, -8]], true);
      return (p: Pose, _t: number, u: number) => {
        const g = u * 2, a = g * TAU, w = u * TAU;
        // the body goes where its weight takes it and the feet are put out after it to catch it: wide, and across each
        // other; the head hangs and comes up late, one arm out to hold on to the air
        const lurch = sin(w), after = sin(w - 0.7);
        p.hips(0.085 * lurch + 0.02 * sin(a), -0.06 - 0.012 * cos(2 * a), 0, 7 + 3 * sin(w * 2), -6 * cos(a) + 5 * lurch, 6 * lurch + 3 * sin(a));
        p.spine(9 + 4 * cos(w), 6 * cos(a), -9 * after);
        p.head(14 + 6 * sin(w * 2 + 1), 8 * after, -12 * sin(w - 1.3));
        p.arm('L', { raise: -58 + 20 * Math.max(0, -after), swing: 8 * cos(a + 0.4), elbow: 28, twist: -6, wrist: [10, 0, 0] });
        p.arm('R', { raise: -56 + 26 * Math.max(0, after), swing: -8 * cos(a + 0.4), elbow: 34, twist: -6, wrist: [16, 0, 0] });
        p.fingers('both', 0.3);
        p.foot('L', { x: 0.06 + 0.1 * lurch, z: z(g), y: y(g), pitch: pitch(g), yaw: 16 + 8 * lurch });
        p.foot('R', { x: -0.06 + 0.1 * lurch, z: z(g + 0.5), y: y(g + 0.5), pitch: pitch(g + 0.5), yaw: 16 - 8 * lurch });
      };
    })(),
  },

  Climb: {
    label: 'Climb',
    group: 'Traverse',
    duration: 1.2,
    loop: true,
    fn: (() => {
      // a hand or a foot on its rung goes down with the ladder at a steady pace (the body climbs past it), then lets go
      // and is put up to the next in a third of the time: on the rung at 0.25 of the loop, off it at 0.9
      const HOLD = 0.65;
      const rung = (u: number) => {
        u -= 0.25 + Math.floor(u - 0.25);
        return u < HOLD ? 1 - u / HOLD : smoothstep(0, 1, (u - HOLD) / (1 - HOLD));
      };
      const free = (u: number) => {
        u -= 0.25 + Math.floor(u - 0.25);
        return u < HOLD ? 0 : sin((Math.PI * (u - HOLD)) / (1 - HOLD));
      };
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        const s = sin(a - 0.5);
        // opposite hand and foot go up together; the body hangs to the side of the hand that has just taken hold and pulls
        // the seat hangs back from the ladder, the knees turned out past its sides
        p.hips(0.035 * s, -0.03 + 0.025 * cos(2 * a - 1.2), -0.15, 9, 0, 5 * s);
        p.spine(-4, 0, -7 * s);
        p.head(-26, 0, -2 * s);
        const hl = rung(u), hr = rung(u + 0.5);
        const fl = free(u), fr = free(u + 0.5);
        p.arm('L', { ...REST, shrug: 4 + 8 * hl });
        p.arm('R', { ...REST, shrug: 4 + 8 * hr });
        // the hand comes off the rung towards the body on its way up, and the foot is drawn back clear of the next one
        p.reach('L', { at: [0.13, 0.14 + 0.34 * hl, 0.34 - 0.06 * fl], space: 'body', elbow: [0.5, -1, -0.2], roll: -70 });
        p.reach('R', { at: [0.13, 0.14 + 0.34 * hr, 0.34 - 0.06 * fr], space: 'body', elbow: [0.5, -1, -0.2], roll: -70 });
        p.fingers('L', 0.95 - 0.5 * fl).fingers('R', 0.95 - 0.5 * fr);
        p.foot('L', { x: 0.05, y: 0.04 + 0.34 * hr, z: 0.18 - 0.07 * fr, pitch: 10 + 16 * fr, yaw: 14 });
        p.foot('R', { x: -0.05, y: 0.04 + 0.34 * hl, z: 0.18 - 0.07 * fl, pitch: 10 + 16 * fl, yaw: 14 });
      };
    })(),
  },

  Push: {
    label: 'Push',
    group: 'Move',
    duration: 1.2,
    loop: true,
    speed: 0.7,
    fn: (() => {
      const ST = 0.64;
      const z = stride(ST, 0.2, 0.42, [[0.82, -0.05], [0.94, 0.22]]);
      const y = curve([[0, 0], [ST, 0], [0.76, 0.08], [0.9, 0.04]], true);
      const pitch = curve([[0, 0], [0.3, 6], [ST, 50], [0.78, 30], [0.92, 4]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        // the whole weight behind two straight arms, driving off the back foot
        // each step is a shove: the hips sink as the foot takes hold and are driven up and in as the leg behind straightens, the back rounding with it
        const drive = cos(2 * a - 1.1);
        p.hips(0.025 * sin(a + 0.3), -0.2 - 0.02 * drive, -0.16 - 0.012 * drive, 32 + 2 * drive, -5 * cos(a), 2.5 * sin(a + 0.3));
        p.spine(12 + 3 * drive, 6 * cos(a), -2 * sin(a + 0.3));
        p.head(-30 - 3 * drive, 0, 0);
        for (const side of ['L', 'R'] as const) {
          p.arm(side, { ...REST, wrist: [-70, 0, 0], shrug: 8 });
          p.reach(side, { at: [0.16, -0.02 + 0.01 * cos(2 * a), 0.67], space: 'body', elbow: [1, -0.5, 0], roll: -80 });
        }
        p.fingers('both', 0.05);
        p.foot('L', { x: 0.05, z: z(u), y: y(u), pitch: pitch(u), yaw: 8 });
        p.foot('R', { x: -0.05, z: z(u + 0.5), y: y(u + 0.5), pitch: pitch(u + 0.5), yaw: 8 });
      };
    })(),
  },

  Carry: {
    label: 'Carry',
    group: 'Move',
    duration: 1.1,
    loop: true,
    speed: 0.96,
    fn: (() => {
      const ST = 0.62;
      const z = stride(ST, 0.3, 0.46, [[0.8, 0.04], [0.93, 0.32]]);
      const y = curve([[0, 0], [ST, 0], [0.72, 0.06], [0.82, 0.05], [0.93, 0.025]], true);
      const pitch = curve([[0, -10], [0.09, 0], [0.33, 0], [0.5, 16], [ST, 46], [0.72, 28], [0.86, -4], [0.95, -12]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        // a load held against the belly: leaning back from it, short careful steps
        p.hips(0.03 * sin(a - 0.3), -0.05 - 0.01 * cos(2 * a - 0.35), 0, -2, -6 * cos(a), 4 * sin(a));
        p.spine(-9, 8 * cos(a), -4 * sin(a));
        p.head(5, -4 * cos(a), 0);
        for (const side of ['L', 'R'] as const) {
          p.arm(side, { ...REST, wrist: [18, 0, 0], shrug: 5 });
          // the load comes down on the arms a moment after each foot does
          p.reach(side, { at: [0.15, -0.13 + 0.012 * cos(2 * a - 1.1), 0.31], elbow: [0.8, -1, -0.1], roll: 35 });
        }
        // flat on its sides
        p.fingers('both', 0.12);
        const foot = (v: number, x: number) => ({ x, z: z(v), y: y(v), pitch: pitch(v), yaw: 12 });
        p.foot('L', foot(u, 0.045));
        p.foot('R', foot(u + 0.5, -0.045));
      };
    })(),
  },

  Fall: {
    label: 'Fall',
    group: 'Traverse',
    duration: 0.9,
    loop: true,
    fn: (p, _t, u) => {
      const a = u * TAU;
      // in the air: arms wheeling for balance, legs treading, eyes on the ground coming up
      p.hips(0, 0, 0, -6 + 4 * sin(a), 0, 3 * sin(a));
      p.spine(-10, 6 * sin(a), 0);
      p.head(18, 0, 0);
      p.arm('L', { raise: 12 + 20 * sin(2 * a), fwd: 14, elbow: 52 + 22 * cos(2 * a), twist: 40, shrug: 8 });
      p.arm('R', { raise: 12 - 20 * sin(2 * a), fwd: 14, elbow: 52 - 22 * cos(2 * a), twist: 40, shrug: 8 });
      p.fingers('both', 0.1);
      p.foot('L', { x: 0.1, y: 0.28 + 0.08 * sin(a), z: 0.08 * cos(a), pitch: 42, yaw: 14 });
      p.foot('R', { x: -0.1, y: 0.3 - 0.08 * sin(a), z: -0.08 * cos(a), pitch: 42, yaw: 14 });
    },
  },

  Dodge: {
    label: 'Dodge',
    group: 'Traverse',
    duration: 0.9,
    loop: false,
    fn: (() => {
      // the head and the chest are out of the way first; the hips are thrown after them off the left foot, and go on a little as the right one catches them
      const k = curve([[0, 0], [0.06, 0.1], [0.24, 1.06], [0.36, 1], [0.52, 1], [0.9, 0]]);
      const top = curve([[0, 0], [0.14, 1.1], [0.28, 1], [0.5, 1], [0.86, 0], [0.9, 0]]);
      const arms = late(top, 0.04);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        const w = top(t);
        const give = 0.03 * settle(t - 0.22, 2.4, 7);
        // a long step out to the side, the body thrown after it and away from the blow
        p.hips(-0.24 * v, -0.03 - 0.17 * c - give, -0.1 * v, -8 * v, 14 * v, -10 * v);
        p.spine(-16 * w, 18 * w, -14 * w);
        p.head(8 * w, -24 * w, 6 * w);
        p.arm('L', mixArm(REST, { raise: -20, swing: 24, elbow: 74, twist: 30 }, clamp(arms(t), 0, 1.1)));
        p.arm('R', mixArm(REST, { raise: -36, swing: -32, elbow: 50, twist: 0 }, clamp(arms(t - 0.03), 0, 1.1)));
        p.foot('L', { x: 0.06, z: 0.02, yaw: 18, pitch: 26 * c });
        p.foot('R', { x: -0.06 - 0.32 * c, z: -0.02 - 0.06 * c, y: hopOver(t < 0.4 ? t / 0.24 : (t - 0.55) / 0.3, 0.07), yaw: 14 + 16 * c });
      };
    })(),
  },

  // ---- talking and feeling -------------------------------------------------------

  Talk: {
    label: 'Talk',
    group: 'Talk',
    duration: 4,
    loop: true,
    fn: (p, _t, u) => {
      const a = u * TAU;
      const b = sin(a * 2);
      const g = sin(a * 3);
      const g2 = sin(a * 3 + 1.3);
      p.hips(-0.03 + 0.012 * sin(a), -0.025, 0, 1, -4, -3 + sin(a));
      p.spine(-3 + 1.5 * b, 5 + 4 * sin(a), 3);
      // the head nods on the beats of the sentence
      p.head(2 + 5 * Math.max(0, g), 6 * sin(a + 0.8), 3 * g2);
      // one hand does the talking, palm up, turning from the elbow; the other joins in now and then
      p.arm('R', { raise: -58 + 8 * g, swing: 22 + 8 * g, elbow: 92 + 14 * g2, twist: 62 + 10 * g, wrist: [-12 + 10 * g2, 0, 0], shrug: 2 * g });
      const l = Math.max(0, g2);
      p.arm('L', { raise: -64 + 5 * g2, swing: 8 + 10 * l, elbow: 58 + 30 * l, twist: 30 * l, shrug: 1 });
      p.fingers('L', 0.35).fingers('R', 0.15);
      p.foot('L', { x: 0.09, z: 0.04, yaw: 24 });
      p.foot('R', { x: -0.05, z: -0.02, yaw: 14 });
    },
  },

  // (hands held before the belt are that much further out on a heavy trunk: `BELLY`)
  TalkLow: {
    label: 'Talk, hands low',
    group: 'Talk',
    duration: 4.4,
    loop: true,
    fn: (p, _t, u) => {
      const a = u * TAU;
      const b = sin(a * 2);
      const g = sin(a * 3);
      const g2 = sin(a * 3 + 1.3);
      p.hips(-0.025 + 0.01 * sin(a), -0.022, 0, 1, -3, -2.5 + sin(a));
      p.spine(-2 + 1.2 * b, 4 + 3 * sin(a), 2);
      p.head(2 + 4 * Math.max(0, g), 5 * sin(a + 0.8), 2.5 * g2);
      // said for a camera on the face: one hand turns palm up at the waist, from the elbow, a beat behind the head; the
      // other lies before the belt and comes up to it now and then. Nothing of either gets as high as the chest
      const h = sin(a * 3 - 0.5), l = Math.max(0, sin(a * 3 + 0.8)), out = BELLY * p.manner.heavy;
      p.arm('R', { ...REST, wrist: [-3 + 6 * h, 0, 0], shrug: 1.5 * g });
      p.reach('R', { at: [0.17 + 0.035 * h, -0.132 + 0.02 * g2, 0.26 + out + 0.03 * h], elbow: [0.5, -1, -0.5], roll: 52 + 26 * h });
      p.arm('L', { ...REST, wrist: [-8, 0, 0], shrug: 1 });
      p.reach('L', { at: [0.07 + 0.02 * l, -0.132 + 0.03 * l, 0.2 + out + 0.03 * l], elbow: [0.8, -0.8, -0.3], roll: -25 + 45 * l });
      p.fingers('L', 0.42 - 0.12 * l).fingers('R', 0.16);
      p.foot('L', { x: 0.08, z: 0.035, yaw: 22 });
      p.foot('R', { x: -0.05, z: -0.02, yaw: 14 });
    },
  },

  TalkClasped: {
    label: 'Talk, hands together',
    group: 'Talk',
    duration: 5.2,
    loop: true,
    fn: (p, t, u) => {
      const a = u * TAU;
      const b = sin(a * 2);
      // the hands lie in each other before the belt and open on a point made: wide once, the right alone once more
      const wide = pulse(t, 0.5, 0.95, 1.5, 2.1), one = pulse(t, 2.9, 3.25, 3.6, 4.2);
      const say = pulse(t + 0.12, 0.5, 0.95, 1.5, 2.1) + 0.6 * pulse(t + 0.12, 2.9, 3.25, 3.6, 4.2);
      p.hips(0.012 * sin(a), -0.02, 0, 1, 2 * sin(a), 0.8 * sin(a));
      p.spine(1.5 * b + 2.5 * say, 3 * sin(a + 0.4), 0);
      p.head(2 + 5 * say + 2 * Math.max(0, sin(a * 4)), 5 * sin(a + 1.1), -2 + 3 * sin(a * 2 + 0.6));
      const r = Math.min(1, wide + one), l = wide, out = BELLY * p.manner.heavy;
      p.arm('L', { ...REST, wrist: [-8 - 4 * l, 0, 0], shrug: 1 + 2 * l });
      p.arm('R', { ...REST, wrist: [4 - 12 * r, 0, 0], shrug: 1 + 2 * r });
      p.reach('L', { at: [0.05 + 0.11 * l, -0.132 + 0.02 * l, 0.2 + out + 0.06 * l], elbow: [0.8, -0.8, -0.3], roll: -30 + 75 * l });
      p.reach('R', { at: [0.1 + 0.075 * r, -0.09 + 0.004 * r, 0.225 + out + 0.05 * r], elbow: [0.8, -0.8, -0.3], roll: -30 + 80 * r });
      p.fingers('L', 0.4 - 0.22 * l).fingers('R', 0.62 - 0.45 * r);
      p.foot('L', { x: 0.05, z: 0.015, yaw: 16 });
      p.foot('R', { x: -0.05, z: -0.01, yaw: 13 });
    },
  },

  Listen: {
    label: 'Listen',
    group: 'Talk',
    duration: 7,
    loop: true,
    fn: (p, t, u) => {
      const a = u * TAU;
      const b = sin(a * 2);
      const s = sin(a);
      // the weight on the left leg, the right loose in front of it, one hand over the other before the belt; the head
      // a little on one side, and it nods as it follows: twice quickly, once slowly, once hardly at all
      const out = BELLY * p.manner.heavy;
      const nod = 5 * pulse(t, 1.0, 1.18, 1.22, 1.45) + 4.5 * pulse(t, 1.5, 1.68, 1.72, 2.0) + 7 * pulse(t, 4.1, 4.5, 4.6, 5.2) + 2.5 * pulse(t, 6.0, 6.2, 6.25, 6.55);
      p.hips(0.056 + 0.006 * s, -0.026 - 0.003 * b, 0, 1, 4, 6 + 0.6 * s);
      p.spine(2 - 1.2 * b + 0.25 * nod, -3, -7.5 - 0.5 * s);
      p.head(1 + 0.8 * b + nod, -3 + 4 * sin(a + 2), 5 + 1.5 * sin(a + 0.7));
      p.arm('L', { ...REST, wrist: [-8, 0, 0], shrug: 1.5 * b });
      p.arm('R', { ...REST, wrist: [4, 0, 0], shrug: 1.5 * b - 1 });
      p.reach('L', { at: [0.05, -0.132 - 0.004 * b, 0.2 + out], elbow: [0.8, -0.8, -0.3], roll: -32 });
      p.reach('R', { at: [0.1, -0.09 - 0.004 * b, 0.225 + out], elbow: [0.8, -0.8, -0.3], roll: -32 });
      p.fingers('L', 0.4).fingers('R', 0.64);
      p.foot('L', { x: 0.03, z: -0.015, yaw: 11 });
      p.foot('R', { x: -0.08, z: 0.065, yaw: 22 });
    },
  },

  Nod: {
    label: 'Nod',
    group: 'Talk',
    duration: 1.4,
    loop: false,
    fn: (p, t) => {
      stand(p);
      const env = pulse(t, 0.05, 0.25, 0.95, 1.3);
      const n = sin((t - 0.12) * TAU * 1.8) * env;
      p.spine(2 * n + 1.5 * env);
      p.head(11 * n + 4 * env, 0, 0);
    },
  },

  ShakeHead: {
    label: 'Shake head',
    group: 'Talk',
    duration: 1.7,
    loop: false,
    fn: (p, t) => {
      stand(p);
      const env = pulse(t, 0.05, 0.25, 1.2, 1.6);
      const n = sin((t - 0.1) * TAU * 1.7) * env;
      p.spine(-2 * env, 4 * n, 0);
      p.head(5 * env, 27 * n, -2 * n);
    },
  },

  Shrug: {
    label: 'Shrug',
    group: 'Talk',
    duration: 1.8,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.3, 1.1], [0.45, 1], [1.1, 1], [1.8, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        p.spine(-3 * v);
        // the head tips after the shoulders have gone up
        p.head(-4 * v, 0, 9 * k(t - 0.06));
        // shoulders to the ears, palms turned up and out: the shoulders first, the hands after them, one side a little ahead of the other
        for (const side of ['L', 'R'] as const) {
          const own = side === 'L' ? 0.03 : 0;
          const hand = clamp(k(t - 0.05 - own), 0, 1);
          p.arm(side, { ...REST, shrug: (side === 'L' ? 15 : 17) * k(t - own), wrist: [-22 * hand, 0, 0] });
          p.reach(side, { at: [0.36, side === 'L' ? -0.15 : -0.13, 0.2], elbow: [0.2, -1, -0.4], roll: 85, mix: hand });
        }
        p.fingers('both', lerp(0.45, 0.05, clamp(k(t - 0.08), 0, 1)));
      };
    })(),
  },

  Point: {
    label: 'Point',
    group: 'Talk',
    duration: 2,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.3, 1.08], [0.42, 1], [1.4, 1], [2, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const body = k(t + 0.05);
        const v = k(t);
        const c = clamp(v, 0, 1);
        const b = clamp(body, 0, 1);
        // the shoulder goes in behind the finger a moment before the arm is out, the head stays on the target;
        // the arm stops on its mark and shakes there once
        const jab = 0.02 * settle(t - 0.3, 3, 8);
        p.hips(0, -0.03, 0.03 * b, 2 * b, 6 * b, 0);
        p.spine(4 * body, 12 * body, 0);
        p.head(0, -14 * body, 0);
        p.arm('R', { ...REST, shrug: 6 * c });
        p.reach('R', { at: [0.12, 0.13 + jab, 0.4 + 0.18 * v], elbow: [0.6, -1, 0], mix: clamp(v * 1.4, 0, 1) });
        p.fingers('R', lerp(0.45, 1, c), lerp(0.45, 0, clamp(k(t - 0.04), 0, 1)));
        p.arm('L', mixArm(REST, { raise: -62, swing: -14, elbow: 44, twist: -8 }, c));
      };
    })(),
  },

  Think: {
    label: 'Think',
    group: 'Feel',
    duration: 4.5,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU * 2);
      const s = sin(u * TAU);
      p.hips(-0.04, -0.025, 0, 0, -6, -5);
      p.spine(-2 - b, 6, 6);
      // eyes up and away, chin on a fist, the other arm across the body under the elbow
      p.head(-6 + 4 * s, 14 + 8 * s, 8);
      p.arm('R', { ...REST, wrist: [24, 0, 0] });
      p.reach('R', { at: [0.035, -0.15, 0.115], space: 'head', elbow: [0.2, -1, 0.1] });
      p.arm('L', { ...REST, wrist: [10, 0, 0] });
      p.reach('L', { at: [-0.1, -0.27, 0.17], elbow: [0.6, -1, -0.2] });
      p.fingers('R', 0.8, 0.15).fingers('L', 0.5);
      p.foot('L', { x: 0.1, z: 0.05, yaw: 26 });
      p.foot('R', { x: -0.05, z: -0.02, yaw: 12 });
    },
  },

  LookAround: {
    label: 'Look around',
    group: 'Feel',
    duration: 5,
    loop: true,
    fn: (p, _t, u) => {
      // lingers at each side; the head is round first, the chest follows, the hips last, and the weight goes onto the foot of that side
      const to = (by: number) => {
        const raw = sin((u + by) * TAU);
        return Math.sign(raw) * Math.pow(Math.abs(raw), 0.5);
      };
      const look = to(0);
      const b = sin(u * TAU * 3);
      p.hips(0.02 * to(-0.03), -0.03 - 0.003 * b, 0.01, 4, 10 * to(-0.03), 1.5 * to(-0.03));
      p.spine(6 - b, 26 * look, -2 * look);
      p.head(-4, 34 * to(0.03), 0);
      // a hand shading the eyes, the other on the hip
      p.arm('R', { ...REST, shrug: 6 });
      p.reach('R', { at: [0.17, 0.15, 0.17], space: 'head', elbow: [1, 0, 0.3], roll: -75 });
      p.arm('L', { ...REST, wrist: [30, 0, 0] });
      p.reach('L', { at: [0.2, 0.0, 0.02], space: 'hips', elbow: [1, -0.2, -0.7] });
      p.fingers('R', 0.02).fingers('L', 0.6);
      p.foot('L', { x: 0.1, z: 0.03, yaw: 22 });
      p.foot('R', { x: -0.09, z: -0.02, yaw: 18 });
    },
  },

  Laugh: {
    label: 'Laugh',
    group: 'Feel',
    duration: 1.6,
    loop: true,
    fn: (p, _t, u) => {
      const a = u * TAU;
      const j = sin(a * 6);
      const env = 0.6 + 0.4 * sin(a);
      // head thrown back, shoulders jumping, a hand on the belly
      p.hips(0, -0.03 - 0.012 * Math.abs(j), -0.02, -4, 0, 0);
      p.spine(-12 + 5 * j * env + 6 * sin(a), 0, 3 * sin(a));
      p.head(-20 + 6 * j * env, 6 * sin(a), 0);
      p.arm('L', { ...REST, shrug: 6 + 5 * j, wrist: [20, 0, 0] });
      p.reach('L', { at: [-0.02, -0.26, 0.17], elbow: [1, -0.4, -0.3] });
      p.arm('R', { raise: -60, swing: -14, elbow: 40 + 6 * j, twist: -8, shrug: 6 + 5 * j });
      p.fingers('L', 0.2).fingers('R', 0.5);
      p.foot('L', { x: 0.1, z: 0.03, yaw: 22 });
      p.foot('R', { x: -0.08, z: -0.02, yaw: 18 });
    },
  },

  Sad: {
    label: 'Sad',
    group: 'Feel',
    duration: 5,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU * 2);
      const s = sin(u * TAU);
      // everything hangs: head, shoulders, hands; the feet turn in
      p.hips(0.01 * s, -0.04, -0.02, 6, 0, 0);
      p.spine(20 + 2 * b, 0, 2 * s);
      p.head(30 - 2 * b, 4 * s, 4);
      const arm: ArmPose = { raise: -80, swing: 4, elbow: 8, twist: -14, shrug: -7 + 2 * b };
      p.arm('L', arm);
      p.arm('R', arm);
      p.fingers('both', 0.3);
      p.foot('L', { x: 0.02, z: 0.0, yaw: 4 });
      p.foot('R', { x: -0.02, z: -0.01, yaw: 2 });
    },
  },

  Angry: {
    label: 'Angry',
    group: 'Feel',
    duration: 1.4,
    loop: true,
    fn: (() => {
      const stomp = curve([[0, 0], [0.1, 0.14], [0.2, 0], [1, 0]], true);
      // the weight is on the left foot before the right one comes up, and is thrown back onto the right with the stamp
      const over = curve([[0, 1], [0.14, 1], [0.32, 0.2], [0.78, 0.2], [0.93, 1]], true);
      const jolt = curve([[0, 0], [0.19, 0], [0.26, 1], [0.42, 0], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        const sh = sin(a * 3);
        const late3 = sin(a * 3 - 0.6);
        const st = stomp(u);
        const w = over(u);
        const j = jolt(u);
        // leaning in, a fist shaken at shoulder height, the other clenched at the side, a foot stamped
        p.hips(0.12 * w, -0.07 - 0.01 * Math.abs(sh) - 0.02 * j, 0.03, 10 + 2 * j, 0, -4 * w + 2 * j);
        p.spine(12 + 3 * j, 8 * sin(a), 5 * w);
        p.head(-4 + 3 * late3 + 3 * j, 0, -2 * w);
        // the forearm shakes a moment behind the upper arm; the other fist jerks with the stamp
        p.arm('R', { raise: -14 + 6 * sh, fwd: 62, twist: 84, elbow: 104 + 14 * late3, shrug: 8 + 2 * sh });
        p.arm('L', { raise: -58 + 3 * j, swing: -22 - 5 * j, elbow: 46 + 8 * j, twist: -10, shrug: 6 + 3 * j });
        p.fingers('both', 1);
        p.foot('L', { x: 0.09, z: 0.06, yaw: 22 });
        p.foot('R', { x: -0.13, z: -0.03, yaw: 20, y: st, pitch: 200 * st });
      };
    })(),
  },

  Startled: {
    label: 'Startled',
    group: 'Feel',
    duration: 1.3,
    loop: false,
    fn: (() => {
      // the hands and the head are up at once; the legs need a moment: a flinch down, a hop back that is as high as
      // a fifth of a second in the air makes it, a landing that gives, and a step each to come back
      const k = curve([[0, 0], [0.12, 1.15], [0.24, 1], [0.7, 0.9], [1.3, 0]]);
      const OFF = 0.15, ON = 0.35, V = 1.11; // leg lengths a second, up at the take-off and down at the landing
      const after = curve([[ON + 0.14, -0.078], [0.78, -0.05], [1.3, 0]]);
      const hipY = (t: number) => {
        if (t < 0.07) return -0.045 * smoothstep(0, 0.07, t);
        if (t < OFF) return -0.045 + (0.5 * V * (t - 0.07) ** 2) / (OFF - 0.07);
        if (t < ON) return flight(t, OFF, ON, 0, 0);
        if (t < ON + 0.14) return -V * (t - ON) + (0.5 * V * (t - ON) ** 2) / 0.14;
        return after(t);
      };
      const back = curve([[0, 0], [0.1, 0], [OFF, 0.2], [ON, 0.9], [ON + 0.14, 1], [0.8, 1], [1.25, 0], [1.3, 0]]);
      const lean = curve([[0, 0], [0.16, 1.1], [0.3, 1], [0.7, 0.9], [1.3, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        const air = pulse(t, OFF - 0.02, OFF + 0.06, ON - 0.06, ON + 0.01);
        const out = smoothstep(OFF, ON, t);
        // the right foot lands well back and steps home at the end, the weight on the left meanwhile
        const homeR = smoothstep(0.98, 1.2, t);
        const w = pulse(t, 0.72, 0.96, 1.16, 1.3);
        const ln = lean(t);
        // a jump back off the ground, hands up and open
        p.hips(0, -0.03 + hipY(t), -0.08 * back(t), -6 * ln, 0, 0);
        weigh(p, 1.8 * w);
        p.spine(-14 * ln);
        p.head(-8 * v, 0, 0);
        const up: ArmPose = { raise: -46, fwd: 30, elbow: 122, twist: 78, shrug: 14 };
        p.arm('L', mixArm(REST, up, k(t - 0.02)));
        p.arm('R', mixArm({ ...REST, wrist: [0, 0, 0] }, { ...up, raise: -40, elbow: 116 }, v));
        p.fingers('both', lerp(0.45, 0, c));
        const lift = Math.max(0, hipY(t)) * 1.15 + 0.03 * air;
        const r = out * (1 - homeR);
        p.foot('L', { x: 0.06, z: 0.02, y: lift, yaw: 18, pitch: 40 * air });
        p.foot('R', { x: -0.06 - 0.02 * r, z: -0.02 - 0.14 * r, y: lift + hopOver((t - 0.98) / 0.22, 0.04), yaw: 14, pitch: 40 * air });
      };
    })(),
  },

  Clap: {
    label: 'Clap',
    group: 'Talk',
    duration: 0.8,
    loop: true,
    fn: (p, _t, u) => {
      const a = u * TAU * 2;
      // hands fly apart and are brought together sharply, twice a loop
      const open = Math.pow(0.5 - 0.5 * cos(a), 0.7);
      p.hips(0, -0.03 - 0.004 * cos(a), 0, 0, 0, 2 * sin(u * TAU));
      p.spine(-3, 0, 2 * sin(u * TAU));
      p.head(-3 + 2 * (1 - open), 0, 0);
      for (const side of ['L', 'R'] as const) {
        p.arm(side, { ...REST, shrug: 3 });
        p.reach(side, { at: [0.035 + 0.12 * open, -0.03, 0.3], elbow: [0.5, -1, -0.1] });
      }
      p.fingers('both', 0.05);
      p.foot('L', { x: 0.07, z: 0.02, yaw: 18 });
      p.foot('R', { x: -0.07, z: -0.02, yaw: 14 });
    },
  },

  Salute: {
    label: 'Salute',
    group: 'Talk',
    duration: 2,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.28, 1.06], [0.4, 1], [1.4, 1], [1.62, 0.2], [2, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        // drawn up straight, heels together, a flat hand snapped to the brow
        // the right foot is brought in to the left, which the weight is on and which does not move; it steps out again at the end
        const in_ = smoothstep(0.04, 0.3, t) * (1 - smoothstep(1.6, 1.95, t));
        const on = pulse(t, 0, 0.1, 0.24, 0.36) + pulse(t, 1.5, 1.62, 1.88, 2);
        p.hips(0.045 * in_, -0.03 + 0.018 * c, 0, 0, 0, 0);
        weigh(p, 0.5 * on * (1 - in_) + 0.3 * on);
        p.spine(-5 * c);
        p.head(-2 * c);
        // the hand stops at the brow and quivers there once
        const snap = 0.012 * settle(t - 0.28, 3.5, 9);
        p.arm('R', { ...REST, shrug: 4 * c });
        p.reach('R', { at: [0.25, 0.01 + snap, 0.07], space: 'head', elbow: [1, -0.05, -0.1], roll: -70, mix: c });
        p.arm('L', mixArm(REST, { raise: -82, swing: 0, elbow: 4, twist: -8 }, clamp(k(t - 0.04), 0, 1)));
        p.fingers('R', lerp(0.45, 0, c)).fingers('L', lerp(0.45, 0.3, c));
        const step = hopOver((t - 0.04) / 0.26, 0.03) + hopOver((t - 1.6) / 0.35, 0.03);
        p.foot('L', { x: 0.06, z: 0.02, yaw: lerp(18, 24, in_) });
        p.foot('R', { x: lerp(-0.06, 0.036, in_), z: lerp(-0.02, 0.02, in_), yaw: lerp(14, 24, in_), y: step });
      };
    })(),
  },

  // ---- handling things -----------------------------------------------------------

  Lift: {
    label: 'Lift',
    group: 'Act',
    duration: 1.5,
    loop: false,
    into: 'Carry',
    fn: (() => {
      const down = curve([[0, 0], [0.5, 1], [0.66, 1.03], [0.8, 1], [1.3, 0.06], [1.5, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const d = down(t), c = clamp(d, 0, 1);
        // down on the knees with the back kept long, a hand to either side of the thing, and up with the legs: the load
        // is against the belly before the back comes upright, and the body ends leaning back from it as it will walk
        const up = smoothstep(0.8, 1.4, t), back = smoothstep(0.95, 1.5, t);
        p.hips(0, lerp(-0.03, -0.05, back) - 0.56 * d, -0.12 * c, 30 * d - 2 * back, 0, 0);
        p.spine(26 * d - 9 * back, 0, 0);
        p.head(-16 * d + 12 * pulse(t, 0, 0.2, 0.5, 0.8) + 5 * back, 0, 0);
        const go = smoothstep(0.15, 0.55, t);
        for (const side of ['L', 'R'] as const) {
          p.arm(side, mixArm(REST, { ...REST, wrist: [18, 0, 0], shrug: 5 }, go));
          // on the floor ahead of the feet, then held as `Carry` holds it
          p.reach(side, { at: [0.2, 0.2, 0.4], space: 'world', elbow: [0.8, -1, -0.1], roll: 35, mix: go * (1 - up) });
          if (up > 0) p.reach(side, { at: [0.15, -0.13, 0.31], elbow: [0.8, -1, -0.1], roll: 35, mix: up });
        }
        p.fingers('both', lerp(0.3, 0.12, smoothstep(0.3, 0.6, t)));
        p.foot('L', { x: 0.1, z: 0.02, yaw: 18, pitch: 16 * c });
        p.foot('R', { x: -0.1, z: -0.02, yaw: 18, pitch: 16 * c });
      };
    })(),
  },

  PickUp: {
    label: 'Pick up',
    group: 'Act',
    duration: 2,
    loop: false,
    fn: (() => {
      const down = curve([[0, 0], [0.55, 1], [0.8, 1.03], [1.0, 1], [1.5, 0.08], [2, 0]]);
      const go = curve([[0, 0], [0.25, 0], [0.75, 1], [1.0, 1], [1.45, 0], [2, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const d = down(t);
        const grab = smoothstep(0.78, 0.95, t);
        const hold = pulse(t, 1.0, 1.45, 1.7, 2.0);
        // down on bent knees, a hand to the floor, and up again with the find held at the waist
        // the eyes are on it before the knees give, and on the find as it comes up
        const seen = pulse(t, 0, 0.22, 0.5, 0.8);
        p.hips(0, -0.03 - 0.58 * d, -0.1 * d, 34 * d, -8 * d, 0);
        p.spine(40 * d, -10 * d, 0);
        p.head(-22 * d + 16 * seen + 10 * hold, -6 * seen, 0);
        p.arm('R', mixArm(REST, { raise: -66, swing: 14, elbow: 84, twist: 24 }, hold));
        p.reach('R', { at: [0.12, 0.09, 0.36], space: 'world', mix: go(t) });
        p.arm('L', mixArm(REST, { raise: -50, swing: -30, elbow: 40, twist: 0 }, clamp(d, 0, 1)));
        p.fingers('R', lerp(lerp(0.45, 0.1, smoothstep(0.2, 0.6, t)), lerp(0.9, 0.45, smoothstep(1.75, 2, t)), grab));
        p.foot('L', { x: 0.08, z: 0.1, yaw: 18 });
        p.foot('R', { x: -0.08, z: -0.08, yaw: 16, pitch: 34 * clamp(d, 0, 1) });
      };
    })(),
  },

  Interact: {
    label: 'Use',
    group: 'Act',
    duration: 1.6,
    loop: false,
    fn: (() => {
      // reach out, press or pull, let go: a switch, a door handle, a chest lid
      const k = curve([[0, 0], [0.35, 1], [0.6, 1.14], [0.8, 1], [1.05, 1], [1.6, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        // the weight goes onto the front foot and the shoulder in behind the hand; the other arm goes back a little against it
        const b = clamp(k(t + 0.06), 0, 1);
        p.hips(0, -0.03, 0.03 * b, 3 * b, 6 * b, 0);
        weigh(p, 0.4 * b);
        p.spine(6 * k(t + 0.06), 10 * b, 0);
        p.head(2 * c + 6 * pulse(t, 0, 0.18, 0.9, 1.3), -8 * b, 0);
        p.arm('R', { ...REST, wrist: [-30 * c, 0, 0] });
        p.arm('L', mixArm(REST, { raise: -62, swing: -16, elbow: 42, twist: -8 }, b));
        p.reach('R', { at: [0.1, 0.0, 0.28 + 0.2 * v], elbow: [0.5, -1, 0], mix: clamp(v * 1.5, 0, 1) });
        p.fingers('R', lerp(0.45, 0.2, c));
        p.foot('L', { x: 0.06, z: 0.06, yaw: 16 });
        p.foot('R', { x: -0.06, z: -0.04, yaw: 14 });
      };
    })(),
  },

  ShowPapers: {
    label: 'Show papers',
    group: 'Act',
    duration: 3.2,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.55, 1.05], [0.7, 1], [2.3, 1], [3.2, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        // a badge or a pass brought up before the shoulder and held out with its face to whoever asks, steady, while
        // the eyes stay on them; then it is put away
        const c = clamp(k(t), 0, 1), b = clamp(k(t + 0.07), 0, 1);
        p.hips(0, -0.01, 0.015 * b, 1.5 * b, -3 * b, 0);
        weigh(p, 0.2 * b);
        p.spine(2 * b, -5 * b, 0);
        p.head(-2 * c, 2 * c, 0);
        p.arm('R', { ...REST });
        p.reach('R', { at: [0.15, 0.13, 0.36], elbow: [0.5, -0.9, -0.1], roll: 80, mix: c });
        if (c > 0.02) p.grip('R', { fwd: [0, 0.25, 1], up: [0, 1, -0.25], mix: c }); // its face to them, its top up
        p.fingers('R', lerp(0.45, 0.15, c));
      };
    })(),
  },

  Give: {
    label: 'Give',
    group: 'Act',
    duration: 2.2,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.5, 1.05], [0.65, 1], [1.5, 1], [2.2, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        // something held out on an open hand, with a small bow over it: the eyes go to it, the weight goes onto the
        // front foot and the trunk in behind the arm a moment before the hand is out
        const b = clamp(k(t + 0.07), 0, 1);
        const seen = pulse(t, 0, 0.2, 0.42, 0.7);
        p.hips(0, -0.03, 0.04 * b, 5 * b, 0, 0);
        weigh(p, 0.45 * b);
        p.spine(8 * k(t + 0.07), 6 * b, 0);
        p.head(5 * c + 9 * seen, -4 * c - 5 * seen, 0);
        p.arm('R', { ...REST, wrist: [-8 * c, 0, 0] });
        p.reach('R', { at: [0.08, -0.04, 0.46], elbow: [0.3, -1, 0], roll: 80, mix: c });
        p.arm('L', mixArm(REST, { raise: -60, swing: -12, elbow: 50, twist: -8 }, c));
        p.fingers('R', lerp(0.45, 0.12, c));
        p.foot('L', { x: 0.06, z: 0.06, yaw: 16 });
        p.foot('R', { x: -0.06, z: -0.04, yaw: 14 });
      };
    })(),
  },

  Take: {
    label: 'Take',
    group: 'Act',
    duration: 2.0,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.5, 1], [0.74, 1], [1.3, 0.25], [2.0, 0]]);
      const shut = curve([[0, 0.45], [0.34, 0.14], [0.48, 0.14], [0.64, 0.6], [1.5, 0.6], [2.0, 0.5]]);
      return (p: Pose, t: number) => {
        stand(p);
        const c = clamp(k(t), 0, 1);
        // a hand held out under what is handed over, closed on it and brought back: the other half of Give
        // the eyes are on it and the weight on the front foot before the hand is under it; brought back, the eyes follow it down
        const b = clamp(k(t + 0.07), 0, 1);
        const seen = pulse(t, 0, 0.2, 1.3, 1.8);
        p.hips(0, -0.03, 0.04 * b, 4 * b, 0, 0);
        weigh(p, 0.45 * b);
        p.spine(6 * b, 5 * b, 0);
        p.head(4 * c + 8 * seen, -4 * c - 4 * seen, 0);
        p.arm('R', { ...REST, wrist: [-6 * c, 0, 0] });
        p.arm('L', mixArm(REST, { raise: -62, swing: -12, elbow: 44, twist: -8 }, b));
        p.reach('R', { at: [0.06, -0.06, 0.44], elbow: [0.4, -1, 0], roll: 60, mix: c });
        p.fingers('R', shut(t));
        p.foot('L', { x: 0.06, z: 0.06, yaw: 16 });
        p.foot('R', { x: -0.06, z: -0.04, yaw: 14 });
      };
    })(),
  },

  Drink: {
    label: 'Drink',
    group: 'Act',
    duration: 2.8,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.6, 1], [1.9, 1], [2.8, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const tip = pulse(t, 0.7, 1.0, 1.6, 1.9);
        // cup to the lips, head tipped back with it, elbow coming up as it empties: the eyes on the cup as it comes up,
        // the weight settled on one foot, the chest lifting into the swallow and a breath let out after it
        const seen = pulse(t, 0.05, 0.3, 0.55, 0.8);
        const out = pulse(t, 1.85, 2.1, 2.3, 2.7);
        weigh(p, -0.5 * v);
        p.spine(-5 * tip + 3 * out, 0, 0);
        p.head(-20 * tip + 8 * seen + 4 * out, -5 * seen, 0);
        p.arm('L', mixArm(REST, { raise: -64, swing: -10, elbow: 40, twist: -8 }, clamp(v, 0, 1)));
        p.arm('R', { ...REST, wrist: [10, 0, 0], shrug: 4 * v });
        p.reach('R', { at: [0.07, -0.11 + 0.05 * tip, 0.19], space: 'head', elbow: [0.8, -1 + 0.3 * tip, 0.1], mix: v });
        p.grip('R', { up: mix3([0, 1, 0], [0.12, 0.42, -0.9], tip), fwd: [0, 0, 1] }); // kept upright, and tipped to the lips
        p.fingers('R', lerp(0.45, 0.7, smoothstep(0, 0.2, t)));
      };
    })(),
  },

  Throw: {
    label: 'Throw',
    group: 'Act',
    duration: 1.3,
    loop: false,
    fn: (() => {
      // arm cocked back behind the ear → the whole body whipped round after it → follow-through across the body
      const raise = curve([[0, -68], [0.3, 40], [0.46, 52], [0.58, 10], [0.66, -30], [0.9, -40], [1.3, -68]]);
      const across = curve([[0, 0], [0.3, -36], [0.46, -44], [0.58, 60], [0.66, 84], [0.9, 70], [1.3, 0]]);
      const elbow = curve([[0, 30], [0.3, 105], [0.46, 112], [0.58, 20], [0.66, 6], [0.9, 24], [1.3, 30]]);
      const twist = curve([[0, -8], [0.3, 92], [0.46, 96], [0.62, 40], [1.3, -8]]);
      const yaw = curve([[0, 0], [0.3, -38], [0.46, -46], [0.58, 34], [0.66, 44], [0.9, 38], [1.3, 0]]);
      // the weight goes back onto the rear foot, then forward over a step: it starts before the arm does and is still going as the hand lets go
      const lunge = curve([[0, 0], [0.24, -0.06], [0.34, -0.07], [0.72, 0.18], [0.92, 0.17], [1.3, 0]]);
      const drop = curve([[0, -0.03], [0.4, -0.06], [0.68, -0.12], [0.92, -0.1], [1.3, -0.03]]);
      const step = curve([[0, 0.02], [0.38, 0.02], [0.58, 0.42], [1.0, 0.42], [1.22, 0.02], [1.3, 0.02]]);
      const lift = curve([[0, 0], [0.38, 0], [0.48, 0.08], [0.58, 0], [1.0, 0], [1.11, 0.05], [1.22, 0], [1.3, 0]]);
      return (p: Pose, t: number) => {
        const yw = yaw(t);
        const lg = lunge(t);
        const k = clamp(lg / 0.2, 0, 1);
        const back = clamp(-lg / 0.08, 0, 1);
        // the hips come round a frame ahead of the chest, and the arm is dragged after both
        const hy = yaw(t + 0.035);
        p.hips(0, drop(t), lg, 4 + 0.25 * hy, hy * 0.45, -0.05 * hy);
        p.spine(6 + 0.3 * yw, yw * 0.75, -0.1 * yw);
        p.head(-4, -(hy * 0.45 + yw * 0.75) * 0.8, 0);
        p.arm('R', { raise: raise(t), fwd: across(t), elbow: elbow(t), twist: twist(t), swing: -5 * (1 - back) * (1 - k), shrug: 8 * back + 5 * pulse(t, 0.5, 0.6, 0.7, 0.95), wrist: [-30 * back + 40 * pulse(t, 0.56, 0.64, 0.8, 1.1), 0, 0] });
        // the other arm points the way, then is pulled in as the throw comes through
        p.arm('L', mixArm(mixArm(REST, { raise: -12, fwd: 64, elbow: 12, twist: 0 }, back), { raise: -50, swing: -40, elbow: 60, twist: -10 }, k));
        p.fingers('L', 0.4).fingers('R', lerp(lerp(0.45, 0.95, smoothstep(0, 0.2, t)), lerp(0.05, 0.45, smoothstep(0.9, 1.3, t)), smoothstep(0.55, 0.62, t)));
        p.foot('L', { x: 0.06, z: step(t), y: lift(t), yaw: 8 });
        p.foot('R', { x: -0.07, z: -0.04 - 0.14 * back, y: 0, pitch: 40 * k, yaw: 30 });
      };
    })(),
  },

  Bat: {
    label: 'Swing a bat',
    group: 'Act',
    duration: 2.4,
    loop: true,
    fn: (() => {
      // 0 in the stance, side on with the bat up behind the rear shoulder; 1 at the ball, the arms long; 2 wrapped round the front shoulder
      const sw = curve([[0, 0], [0.34, 0], [0.44, -0.12], [0.5, 0.05], [0.565, 1], [0.66, 1.9], [0.74, 2.04], [0.82, 1.95], [1, 0]], true);
      // the front foot is picked up as the hands go back, and put down a little nearer the ball before they come through
      const lift = curve([[0, 0], [0.36, 0], [0.42, 0.045], [0.49, 0], [0.84, 0], [0.9, 0.03], [0.96, 0], [1, 0]], true);
      const step = curve([[0, 0], [0.36, 0], [0.49, 1], [0.84, 1], [0.96, 0], [1, 0]], true);
      // the weight: back over the rear foot for the stride, then driven onto the front one
      const shift = curve([[0, -0.03], [0.28, -0.04], [0.36, -0.12], [0.45, -0.13], [0.51, -0.05], [0.58, 0.05], [0.76, 0.06], [0.84, -0.02], [0.88, -0.11], [0.95, -0.1], [1, -0.03]], true);
      const via = (a: V3, b: V3, c: V3, s: number): V3 => (s < 1 ? mix3(a, b, smoothstep(0, 1, s)) : mix3(b, c, smoothstep(1, 2, s)));
      const num = (a: number, b: number, c: number, s: number) => (s < 1 ? lerp(a, b, clamp(s, -0.2, 1)) : lerp(b, c, Math.min(1.1, s - 1)));
      return (p: Pose, _t: number, u: number) => {
        // the hips open first, the chest after them, the hands last
        const sh = sw(u + 0.02), s = sw(u), sa = sw(u - 0.012);
        const k1 = clamp(sa, 0, 1), k2 = clamp(sa - 1, 0, 1);
        const hy = num(-70, -8, 22, sh), cy = num(-20, 6, 30, s);
        p.hips(0.01, -0.07 - 0.03 * k1 + 0.02 * k2, shift(u), 6 + 3 * k1, hy, 0);
        p.spine(8 + 4 * k1 - 4 * k2, cy, 0);
        // the eyes stay on where the ball comes from
        p.head(2, clamp(-(hy + cy) * 0.85, -70, 70), 0);
        p.arm('L', { ...REST, shrug: 5 });
        p.arm('R', { ...REST, shrug: 6 + 4 * (1 - k1) });
        // (in the chest's own frame, so the trunk carries the hands round; x is to each arm's own side)
        p.reach('R', { at: via([0.17, 0.08, 0.14], [0.07, -0.07, 0.47], [-0.14, 0.12, 0.3], sa), space: 'chest', elbow: [0.7, -1, -0.1] });
        p.reach('L', { at: via([-0.07, -0.02, 0.2], [0.03, -0.11, 0.44], [0.08, 0.05, 0.35], sa), space: 'chest', elbow: [0.6, -1, 0] });
        p.fingers('both', 1);
        // the bat: up and back in the stance, lagging level behind the hands, square across the plate at the ball, on round to behind the other shoulder
        const up = sa < 0.5 ? mix3([-0.2, 0.9, -0.38], [-0.45, 0.15, -0.88], smoothstep(0, 0.5, sa)) : sa < 1 ? mix3([-0.45, 0.15, -0.88], [-0.99, -0.06, 0.1], smoothstep(0.5, 1, sa)) : sa < 1.5 ? mix3([-0.99, -0.06, 0.1], [0.1, 0.2, 0.97], smoothstep(1, 1.5, sa)) : mix3([0.1, 0.2, 0.97], [0.72, 0.55, -0.42], smoothstep(1.5, 2, sa));
        p.grip('R', swung(up, [0, 1, 0]));
        const open = smoothstep(0.3, 1.2, sh);
        p.foot('L', { x: 0.03, z: 0.16 + 0.1 * step(u), y: lift(u), yaw: -62 + 34 * open });
        p.foot('R', { x: -0.03, z: -0.2, yaw: 78 - 62 * open, pitch: 34 * smoothstep(0.5, 1.2, sh) });
      };
    })(),
  },

  // ---- fighting ------------------------------------------------------------------

  HoldTorch: {
    label: 'Hold up a light',
    group: 'Act',
    duration: 6,
    loop: true,
    fn: (p, _t, u) => {
      // a light held up before the right shoulder and out from it, clear of the face and the hair. The eyes go slowly
      // from one side of the dark to the other; the chest follows them, and the light comes round after the chest
      stand(p);
      const look = sin(u * TAU), arm = sin(u * TAU - 0.6), b = sin(u * TAU * 2);
      p.hips(0, -0.03, 0, 1, 5 * look, 0);
      weigh(p, 0.25 * look);
      p.spine(2, 7 * sin(u * TAU - 0.25), 0);
      p.head(-3 + 1.5 * b, 16 * sin(u * TAU + 0.3), 0);
      p.arm('R', { ...REST, shrug: 6 });
      p.reach('R', { at: [0.2 - 0.05 * arm, 0.13 + 0.008 * b, 0.33], space: 'body', point: 'grip', along: [0.05, 1, 0.16], elbow: [0.5, -1, 0.1] });
      p.grip('R', { up: [-0.05, 1, 0.16], fwd: [0, -0.16, 1] }); // the flame up, and leant a little away from the face
      p.fingers('R', 1);
    },
  },

  WaveFlag: {
    label: 'Wave a flag',
    group: 'Act',
    duration: 2.4,
    loop: true,
    fn: (p, _t, u) => {
      // a flag held up before the shoulder by its staff and swung from side to side over the head: the hips go first, the chest
      // after them and the staff last, leaning the way it is going; the other fist on the hip
      stand(p);
      const lead = sin(u * TAU + 0.5), mid = sin(u * TAU + 0.25), sw = sin(u * TAU), b = sin(u * TAU * 2);
      p.hips(0, -0.03 - 0.008 * b, 0, 0, -4 * lead, 0);
      weigh(p, -0.45 * lead);
      p.spine(-3, -6 * mid, 0);
      p.head(-10, -8 * sw, 0);
      p.arm('R', { ...REST, shrug: 10 });
      p.reach('R', { at: [0.2 + 0.14 * sw, 0.15, 0.34], space: 'body', point: 'grip', along: [0.42 * sw, 1, 0.14], elbow: [0.5, -1, 0.1] });
      p.grip('R', { up: [0.42 * sw, 1, 0.14], fwd: [0, -0.14, 1] });
      p.fingers('R', 1);
      p.arm('L', { raise: -48, swing: -16, elbow: 74, twist: -14 });
      p.fingers('L', 0.8);
    },
  },

  BearStandard: {
    label: 'Bear a standard',
    group: 'Act',
    duration: 5,
    loop: true,
    fn: (p, _t, u) => {
      // a standard borne upright before the right hip, on parade or at the head of a column: the right fist low on the
      // pole and the left a forearm higher across the body, the back straight and the chin up. The cloth's weight leans
      // the pole a little forward, and it sways after the breath; the eyes go along the line
      stand(p);
      const a = sin(u * TAU), b = sin(u * TAU * 2 + 0.4), after = sin(u * TAU - 0.5);
      p.hips(0, -0.012 - 0.003 * b, 0, -1, 0, 0);
      weigh(p, 0.12 * a);
      p.spine(-3 - 0.6 * b, 1.5 * a, 0);
      p.head(-4, 3 * after, 0);
      const lean = 0.05 + 0.015 * after, up: V3 = [0, 1, lean], x = 0.2, z = 0.22, rise = 0.27;
      p.arm('R', { ...REST, shrug: 3 });
      p.arm('L', { ...REST, shrug: 4 });
      p.reach('R', { at: [x, -0.11 + 0.004 * b, z], space: 'body', point: 'grip', elbow: [0.8, -0.6, -0.5] });
      p.grip('R', { up, fwd: [0, -lean, 1] });
      // (the left fist is across the body on the same pole: the same place to the figure's right, higher and as far on as the pole leans)
      p.reach('L', { at: [-x, -0.11 + rise + 0.004 * b, z + lean * rise], space: 'body', point: 'grip', elbow: [0.9, -0.4, -0.2] });
      p.grip('L', { up, fwd: [0, -lean, 1] });
      p.fingers('R', 1);
      p.fingers('L', 1);
    },
  },

  Toast: {
    label: 'Raise a cup',
    group: 'Talk',
    duration: 2.6,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.55, 1], [1.7, 1], [2.6, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = clamp(k(t), 0, 1), hail = pulse(t, 0.7, 0.9, 1.1, 1.4);
        // the cup lifted out towards somebody at the height of the eyes, a little higher on the word, and down again:
        // upright all the way, the weight on one foot and the chest open to them
        weigh(p, -0.4 * v);
        p.spine(-3 * v - 2 * hail, -4 * v, 0);
        p.head(-5 * v - 4 * hail, 0, 0);
        p.arm('L', mixArm(REST, { raise: -64, swing: -10, elbow: 30, twist: -8 }, v));
        p.arm('R', { ...REST, wrist: [10, 0, 0], shrug: 5 * v });
        p.reach('R', { at: [0.16, 0.18 + 0.05 * hail, 0.4], space: 'chest', elbow: [0.8, -0.8, 0.1], mix: v });
        p.grip('R', { up: [0, 1, 0], fwd: [0, 0, 1] });
        p.fingers('R', lerp(0.45, 0.7, smoothstep(0, 0.2, t)));
      };
    })(),
  },

  RollDice: {
    label: 'Roll dice',
    group: 'Act',
    duration: 2.4,
    loop: false,
    fn: (() => {
      const shake = curve([[0, 0], [0.25, 1], [0.85, 1], [1.02, 0], [2.4, 0]]);
      const cast = curve([[0, 0], [0.85, 0], [1.15, 1], [1.8, 1], [2.3, 0], [2.4, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const s = clamp(shake(t), 0, 1), c = clamp(cast(t), 0, 1), rattle = s * sin(t * 28);
        // the dice shaken in the fist beside the ear, then the knees give and they are cast low and forward off the
        // opening hand, and it stays down to see what they show
        p.hips(0, -0.03 - 0.14 * c, 0.02 * c, 4 + 10 * c, 6 * s - 8 * c, 0);
        p.spine(4 + 16 * c, 8 * s - 10 * c, 0);
        p.head(2 + 10 * c, -6 * s, 0);
        p.arm('L', mixArm(REST, { raise: -56, swing: 10, elbow: 50, twist: -6 }, c));
        p.arm('R', { ...REST, wrist: [20 * s - 30 * c, 0, 0], shrug: 6 * s });
        p.reach('R', { at: [0.2, 0.025 * rattle, 0.22 + 0.02 * rattle], space: 'chest', elbow: [0.9, -0.6, -0.2], mix: s });
        p.reachOver('R', { at: [0.1, -0.5, 0.45], space: 'body', elbow: [0.6, -0.8, -0.2], roll: 40, mix: c });
        p.fingers('L', 0.4).fingers('R', lerp(lerp(0.45, 0.95, smoothstep(0, 0.2, t)), lerp(0.08, 0.45, smoothstep(1.9, 2.4, t)), smoothstep(1.08, 1.16, t)));
      };
    })(),
  },

  Bless: {
    label: 'Bless',
    group: 'Talk',
    duration: 4,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.8, 1], [3.1, 1], [4, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = clamp(k(t), 0, 1), a = smoothstep(1.0, 2.9, t) * TAU;
        // a holy thing held out high over who is blessed and drawn slowly once round, the other hand open before the
        // body, the head a little bowed to them
        p.spine(-2 * v, 0, 0);
        p.head(5 * v, 0, 0);
        p.arm('R', { ...REST, shrug: 5 * v });
        p.reach('R', { at: [0.12 + 0.07 * sin(a), 0.14 + 0.07 * (1 - cos(a)), 0.42], space: 'body', point: 'grip', along: [0.08, 1, 0.14], elbow: [0.6, -1, 0.1], mix: v });
        p.grip('R', { up: [0.08, 1, 0.14], fwd: [0, -0.14, 1] });
        p.fingers('R', 1);
        p.arm('L', { ...REST, wrist: [10 * v, 0, 0] });
        p.reach('L', { at: [-0.02, -0.1, 0.13], space: 'chest', elbow: [1, -0.5, -0.3], roll: 50, mix: v });
        p.fingers('L', lerp(0.45, 0.12, v));
      };
    })(),
  },

  Greet: {
    label: 'Greet, palms together',
    group: 'Talk',
    duration: 2.8,
    loop: false,
    fn: (() => {
      const up = curve([[0, 0], [0.55, 1], [2.1, 1], [2.8, 0]]);
      const bow = curve([[0, 0], [0.45, 0], [1.1, 1.04], [1.3, 1], [1.7, 1], [2.4, -0.02], [2.8, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const h = clamp(up(t), 0, 1), b = bow(t), lead = bow(t + 0.08);
        // the palms come together before the breast, and the head and the back go down over them a little, from the hips
        p.hips(0, -0.01 * b, -0.04 * lead, 8 * lead, 0, 0);
        p.spine(14 * b, 0, 0);
        p.head(12 * b, 0, 0);
        for (const side of ['L', 'R'] as const) {
          p.arm(side, { ...REST, shrug: 3 * h, wrist: [-55 * h, 0, 0] });
          p.reach(side, { at: [0.038, 0.03, 0.19], space: 'body', elbow: [1, -0.9, -0.1], mix: h });
          p.fingers(side, lerp(0.45, 0.04, h));
        }
      };
    })(),
  },

  Kowtow: {
    label: 'Kowtow',
    group: 'Talk',
    duration: 6,
    loop: true,
    fn: (() => {
      const down = curve([[0, 0], [0.1, 0], [0.4, 1], [0.64, 1], [0.92, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const d = down(u), lead = down(u + 0.02), late = down(u - 0.025);
        // on both knees: the seat goes back towards the heels, the trunk folds down over the thighs, the hands go flat
        // on the floor and the forehead down between them; held, and up again the way it came
        p.hips(0, -0.5 - 0.2 * lead, 0.02 - 0.25 * lead, 3 + 52 * lead, 0, 0);
        p.spine(2 + 56 * d, 0, 0);
        p.head(10 + 14 * late, 0, 0);
        for (const side of ['L', 'R'] as const) {
          p.arm(side, { ...REST, wrist: [-14 - 40 * late, 0, 0] });
          p.reach(side, { at: [0.105, -0.17, 0.13], space: 'hips', elbow: [0.7, -1, -0.5], roll: -70 });
          p.reachOver(side, { at: [0.18, 0.03, 0.44], space: 'world', elbow: [1, -0.3, -0.2], roll: -30, mix: d });
        }
        p.fingers('both', lerp(0.25, 0.06, d));
        p.foot('L', { x: 0.085, z: -0.65, pitch: 75 + 6 * d, yaw: -3 });
        p.foot('R', { x: -0.085, z: -0.65, pitch: 75 + 6 * d, yaw: -3 });
      };
    })(),
  },

  Knead: {
    label: 'Knead dough',
    group: 'Work',
    duration: 1.8,
    loop: true,
    fn: (p, _t, u) => {
      stand(p);
      const s = sin(u * TAU), lead = sin(u * TAU + 0.5), late = sin(u * TAU - 0.5), press = Math.max(0, late);
      // at a table: the heels of both hands push the dough away and down with the weight of the trunk behind them,
      // and draw it back; the push starts in the hips and arrives in the hands
      p.hips(0, -0.03 - 0.012 * Math.max(0, lead), 0.02 + 0.03 * lead, 9 + 5 * lead, 0, 0);
      p.spine(13 + 6 * s, 0, 0);
      p.head(14 - 2 * s, 0, 0);
      for (const side of ['L', 'R'] as const) {
        p.arm(side, { ...REST, shrug: 4 + 3 * press, wrist: [-62 - 8 * press, 0, 0] });
        p.reach(side, { at: [0.13, 0.95 - 0.02 * press, 0.34 + 0.07 * late], space: 'world', elbow: [1, -0.4, -0.2], roll: -40 });
        p.fingers(side, 0.28 + 0.2 * Math.max(0, -late));
      }
    },
  },

  ScrubFloor: {
    label: 'Scrub the floor',
    group: 'Work',
    duration: 3.2,
    loop: true,
    fn: (p, _t, u) => {
      const s = sin(u * TAU * 3), lead = sin(u * TAU * 3 + 0.5), late = sin(u * TAU * 3 - 0.5), over = sin(u * TAU);
      // on both knees and the left hand, the back near level: the right hand scrubs away and back with the shoulder
      // behind it, and works slowly from one side to the other
      p.hips(0, -0.5, 0.02 + 0.02 * lead, 42 + 2 * lead, 3 * s, 0);
      p.spine(34, 7 * s - 4 * over, 0);
      p.head(-8, -8 * over, 0);
      p.arm('L', { ...REST, shrug: 5, wrist: [-70, 0, 0] });
      p.reach('L', { at: [0.17, 0.02, 0.5], space: 'world', elbow: [1, -0.2, -0.3], roll: -60 });
      p.arm('R', { ...REST, shrug: 3, wrist: [-45, 0, 0] });
      p.reach('R', { at: [0.1 - 0.09 * over, 0.035, 0.58 + 0.1 * late], space: 'world', elbow: [1, -0.4, -0.2], roll: -50 });
      p.fingers('L', 0.08).fingers('R', 0.3);
      p.foot('L', { x: 0.085, z: -0.65, pitch: 75, yaw: -3 });
      p.foot('R', { x: -0.085, z: -0.65, pitch: 75, yaw: -3 });
    },
  },

  CarryTray: {
    label: 'Carry a tray',
    group: 'Act',
    duration: 5,
    loop: true,
    fn: (p, _t, u) => {
      // a tray flat on the right hand before the body, the forearm level under it and the elbow at the side; the other
      // hand behind the back. The body sways a little and the tray does not: the hand stays where it is in the room
      stand(p);
      const s = sin(u * TAU), b = sin(u * TAU * 2), look = sin(u * TAU + 0.5);
      p.hips(0.006 * s, -0.02, 0, 1, 3 * s, 0);
      weigh(p, 0.2 * s);
      p.spine(-2, 2 * s, 0);
      p.head(-2 + b, 12 * look, 0);
      p.arm('R', { ...REST, shrug: 3, wrist: [-10, 0, 0] });
      p.reach('R', { at: [0.19, -0.14 + 0.003 * b, 0.32], space: 'body', elbow: [-0.15, -1, -0.2], roll: 90 });
      p.grip('R', { up: [-1, 0, 0], fwd: [0, 0, 1] }); // the tray level, whatever the forearm does
      p.fingers('R', 0.1);
      p.arm('L', { raise: -74, swing: -34, elbow: 74, twist: -60 });
      p.fingers('L', 0.6);
    },
  },

  BlowHorn: {
    label: 'Blow a horn',
    group: 'Act',
    duration: 4,
    loop: false,
    fn: (() => {
      const held = curve([[0, 0], [0.12, 0], [0.62, 1], [3.2, 1], [3.85, 0], [4, 0]]);
      const lips = curve([[0, 0], [0.4, 0], [0.9, 1], [2.9, 1], [3.3, 0], [4, 0]]);
      const blow = curve([[0, 0], [0.95, 0], [1.15, -0.4], [1.45, 1], [2.6, 0.92], [2.9, 0], [4, 0]]);
      const OUT = 0.095, D: V3 = [0.3, 0.28, 0.91];
      return (p: Pose, t: number) => {
        stand(p);
        const h = clamp(held(t), 0, 1), m = clamp(lips(t), 0, 1), k = blow(t), lead = blow(t + 0.08);
        // the horn comes up the front of the body to the lips; a breath in that lifts the chest, and then the whole body
        // is behind the note: the feet take the weight, the back arches a little and the horn goes up with the head
        weigh(p, -0.3 * h);
        p.hips(0, -0.025 - 0.01 * Math.max(0, lead), 0.015 * lead, -2 * lead, 0, 0);
        p.spine(-6 * k, 0, 0);
        p.head(-10 * Math.max(0, k) - 3 * m, 0, 0);
        p.arm('L', mixArm(REST, { raise: -62, swing: -12, elbow: 44, twist: -8 }, h));
        p.arm('R', { ...REST, shrug: 4 * h + 4 * Math.max(0, k) });
        p.reach('R', { at: [0.17, -0.18, 0.3], point: 'grip', along: [-0.25, 0.8, 0.5], elbow: [0.7, -1, 0], roll: 10, mix: h });
        const l = hyp(D[0], D[1], D[2]) * p.size;
        p.reachOver('R', { at: [(D[0] * OUT) / l, (D[1] * OUT) / l, (D[2] * OUT) / l], space: 'mouth', point: 'grip', along: [-D[0], -D[1], -D[2]], elbow: [1, -0.4, 0.2], roll: 0, mix: m });
        p.grip('R', { up: 'mouth', fwd: [0, -1, 0.2], free: [0.25, 0.8, 0.5], freed: 1 - smoothstep(0.4, 0.6, m), mix: 1 - smoothstep(0.02, 0.25, m) * (1 - smoothstep(0.75, 0.98, m)) });
        p.fingers('R', 0.9).fingers('L', lerp(0.45, 0.6, h));
      };
    })(),
  },

  BlowDart: {
    label: 'Blow a dart',
    group: 'Ranged',
    duration: 2.6,
    loop: false,
    fn: (() => {
      const held = curve([[0, 0], [0.08, 0], [0.5, 1], [1.7, 1], [2.3, 0], [2.6, 0]]);
      const lips = curve([[0, 0], [0.3, 0], [0.75, 1], [1.5, 1], [1.95, 0], [2.6, 0]]);
      const blow = curve([[0, 0], [0.78, 0], [1.02, -0.5], [1.12, -0.5], [1.19, 1], [1.3, 0.5], [1.6, 0], [2.6, 0]]);
      const D: V3 = [0.03, -0.03, 1];
      return (p: Pose, t: number) => {
        stand(p);
        const h = clamp(held(t), 0, 1), m = clamp(lips(t), 0, 1), k = blow(t);
        // the pipe comes up from the hip to the lips and the other hand takes it a forearm further out; it is laid on
        // the mark, a breath is drawn that lifts the chest, and the dart goes on one hard puff from the belly
        weigh(p, -0.2 * h);
        p.hips(0, -0.03 * h, 0.012 * Math.max(0, k), 2 * h, -6 * h, 0);
        p.spine(3 * h + 5 * k, 4 * h, 0);
        p.head(-2 * m, 2 * h, 0);
        p.arm('L', mixArm(REST, { raise: -40, swing: 10, elbow: 50, twist: -8 }, h));
        p.arm('R', { ...REST, shrug: 4 * h });
        p.reach('R', { at: [0.17, -0.12, 0.3], point: 'grip', along: [-0.15, 0.6, 0.78], elbow: [0.7, -1, 0], roll: 10, mix: h });
        const l = hyp(D[0], D[1], D[2]) * p.size, on = (d: number): V3 => [(D[0] * d) / l, (D[1] * d) / l, (D[2] * d) / l];
        p.reachOver('R', { at: on(BLOWPIPE.mouth + 0.005), space: 'mouth', point: 'grip', along: [-D[0], -D[1], -D[2]], elbow: [1, -0.5, 0.2], roll: 0, mix: m });
        p.grip('R', { up: 'mouth', fwd: [0, -1, 0.2], free: [-0.15, 0.6, 0.78], freed: 1 - smoothstep(0.4, 0.6, m), mix: 1 - smoothstep(0.02, 0.25, m) * (1 - smoothstep(0.75, 0.98, m)) });
        p.reachOver('L', { at: on(BLOWPIPE.mouth + BLOWPIPE.fore), space: 'mouth', point: 'grip', elbow: [1, -0.7, 0.1], roll: 0, mix: smoothstep(0.35, 1, m) });
        p.fingers('R', 0.9).fingers('L', lerp(0.4, 0.8, m));
      };
    })(),
  },

  PlayPipe: {
    label: 'Play a pipe',
    group: 'Act',
    duration: 4,
    loop: true,
    fn: (p, _t, u) => {
      // a pipe held down before the chest from the lips, the right hand low on it and the left above; the fingers go on
      // its holes, the body sways with the tune and the head and the pipe go with it
      stand(p);
      const s = sin(u * TAU), b = sin(u * TAU * 2), late = sin(u * TAU - 0.5);
      const D: V3 = [0.02, -0.8, 0.6], l = hyp(D[0], D[1], D[2]) * p.size;
      p.hips(0.008 * s, -0.02 - 0.004 * b, 0, 1, 0, 1.5 * s);
      weigh(p, 0.25 * s);
      p.spine(3 + b, 0, 2 * late);
      p.head(8 + 2 * b, 0, 3 * late);
      p.arm('R', { ...REST, shrug: 2 });
      p.reach('R', { at: [(D[0] * 0.2) / l, (D[1] * 0.2) / l, (D[2] * 0.2) / l], space: 'mouth', point: 'grip', along: [-D[0], -D[1], -D[2]], elbow: [1, -0.8, 0.1], roll: 0 });
      p.grip('R', { up: 'mouth', fwd: [0, 0.5, 1] });
      p.arm('L', { ...REST, shrug: 2 });
      p.reach('L', { at: [(D[0] * 0.105) / l, (D[1] * 0.105) / l, (D[2] * 0.105) / l], space: 'mouth', point: 'grip', along: [-D[0], -D[1], -D[2]], elbow: [1, -0.8, 0.1], roll: 0 });
      p.fingers('R', 0.78 + 0.1 * sin(u * TAU * 6)).fingers('L', 0.78 + 0.1 * sin(u * TAU * 4 + 1));
    },
  },

  Sing: {
    label: 'Sing',
    group: 'Feel',
    duration: 6,
    loop: true,
    fn: (() => {
      const swell = curve([[0, 0], [0.22, 1], [0.4, 0.5], [0.62, 1.05], [0.78, 0.7], [0.92, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        stand(p);
        const k = swell(u), lead = swell(u + 0.02), late = swell(u - 0.03), s = sin(u * TAU);
        // the chest lifts and opens on the long notes and the head goes back with it; one hand lies on the breast, the
        // other opens out from the body as the note grows and comes home as it ends
        p.hips(0.006 * s, -0.025 + 0.008 * lead, 0, -2 * lead, 3 * s, 0);
        weigh(p, 0.2 * s);
        p.spine(-5 * k, 3 * s, 0);
        p.head(-8 * late + 2, 6 * s, 2 * s);
        p.arm('L', { ...REST, shrug: 2 + 2 * k, wrist: [-10, 0, 0] });
        p.reach('L', { at: [0.03, -0.09, 0.12], space: 'chest', elbow: [1, -0.6, -0.2], roll: 50 });
        p.arm('R', mixArm(REST, { raise: -52, swing: -30, elbow: 38, twist: -50 }, late));
        p.fingers('L', 0.15).fingers('R', lerp(0.45, 0.12, late));
      };
    })(),
  },

  Jeer: {
    label: 'Jeer',
    group: 'Feel',
    duration: 2.8,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.4, -0.25], [0.75, 1.06], [0.95, 1], [2.0, 0.94], [2.8, 0]]);
      const up = curve([[0, 0], [0.25, 0], [0.7, 1], [2.05, 1], [2.8, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t), lead = k(t + 0.07), h = clamp(up(t), 0, 1), c = clamp(v, 0, 1);
        const shake = h * sin((t - 0.7) * TAU * 2.4) * (1 - smoothstep(1.9, 2.3, t));
        // the body goes forward behind the voice, a hand cupped at the mouth, and the other fist is shaken overhead
        p.hips(0, -0.02 - 0.02 * c, 0.05 * lead, 6 * lead, 0, 0);
        weigh(p, 0.2 * lead);
        p.spine(9 * v, -4 * c, 0);
        p.head(-11 * v, 0, 0);
        p.arm('L', { ...REST, shrug: 8 * h, wrist: [-20 * h, 0, 0] });
        p.reach('L', { at: [0.085, 0.215, 0.19 + 0.05 * c], space: 'body', elbow: [1, -0.45, 0], roll: 20, mix: h });
        p.arm('R', { ...REST, shrug: 10 * h });
        p.reach('R', { at: [0.3, 0.47 + 0.05 * shake, 0.1 + 0.04 * shake], space: 'body', elbow: [1, -0.5, -0.3], roll: 0, mix: h });
        p.fingers('L', lerp(0.45, 0.16, h)).fingers('R', lerp(0.45, 1, h));
        p.foot('L', { x: 0.08, z: 0.08, yaw: 14 });
        p.foot('R', { x: -0.08, z: -0.06, yaw: 16 });
      };
    })(),
  },

  PickFruit: {
    label: 'Pick fruit',
    group: 'Work',
    duration: 3.4,
    loop: false,
    fn: (() => {
      const up = curve([[0, 0], [0.25, 0], [0.95, 1.03], [1.15, 1], [1.45, 1], [2.1, 0], [3.4, 0]]);
      const have = curve([[0, 0], [1.5, 0], [2.2, 1], [2.8, 1], [3.4, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const r = up(t), c = clamp(r, 0, 1), lead = clamp(up(t + 0.1), 0, 1), h = clamp(have(t), 0, 1);
        const pluck = pulse(t, 1.22, 1.3, 1.34, 1.5);
        // up onto the toes under a branch, the eyes on the fruit and the hand after them; a turn of the wrist and a
        // small tug, and it comes down before the chest to be looked at
        p.hips(0, -0.03 + 0.05 * lead, 0.02 * lead, -2 * lead, 0, 0);
        p.spine(-7 * c + 4 * h, -5 * c, -3 * c);
        p.head(-26 * lead + 14 * h, -8 * lead, 0);
        p.arm('L', mixArm(REST, { raise: -62, swing: -8, elbow: 30, twist: -8 }, lead));
        p.arm('R', { ...REST, shrug: 12 * c, wrist: [-10 * c, 0, 30 * pluck] });
        p.reach('R', { at: [0.13, 0.33 - 0.03 * pluck, 0.26], space: 'head', elbow: [1, -0.3, 0.2], roll: 30 + 40 * pluck, mix: c });
        p.reachOver('R', { at: [0.1, -0.06, 0.3], space: 'chest', elbow: [0.6, -1, 0], roll: 70, mix: h });
        p.fingers('R', lerp(0.45, lerp(0.15, 0.6, smoothstep(1.15, 1.3, t)), Math.max(c, h)));
        p.foot('L', { x: 0.07, z: 0.03, yaw: 16, pitch: 24 * lead });
        p.foot('R', { x: -0.07, z: 0.0, yaw: 14, pitch: 24 * lead });
      };
    })(),
  },

  Feed: {
    label: 'Scatter feed',
    group: 'Work',
    duration: 2.6,
    loop: true,
    fn: (() => {
      const cast = curve([[0, 0], [0.12, -0.2], [0.4, 1.05], [0.5, 1], [0.62, 1], [0.95, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        stand(p);
        const k = cast(u), lead = cast(u + 0.03), late = cast(u - 0.04), c = clamp(late, 0, 1);
        // a handful taken at the left hip and cast out low to the right in a long sweep, the body turning with it
        // and the hand opening at the end of it
        p.hips(0, -0.04 - 0.01 * c, 0.01, 4, -9 + 20 * lead, 0);
        weigh(p, 0.3 - 0.6 * clamp(lead, 0, 1));
        p.spine(8, -8 + 18 * k, 0);
        p.head(8, -6 + 14 * late, 0);
        p.arm('L', { ...REST, shrug: 3 });
        p.reach('L', { at: [0.11, -0.2, 0.2], space: 'body', elbow: [0.9, -1, -0.2], roll: 60 }); // the bowl or the apron held up, with the feed in it
        p.arm('R', { ...REST, wrist: [-10, 0, 0] });
        p.reach('R', { at: [lerp(0.0, 0.42, c), lerp(-0.17, -0.16, c), lerp(0.32, 0.26, c) + 0.14 * sin(Math.PI * c)], space: 'body', elbow: [0.8, -1, -0.2], roll: lerp(-10, 60, c) });
        p.fingers('L', 0.6).fingers('R', lerp(0.8, 0.08, smoothstep(0.55, 0.95, late)));
      };
    })(),
  },

  Grind: {
    label: 'Grind in a mortar',
    group: 'Work',
    duration: 3.2,
    loop: true,
    fn: (p, _t, u) => {
      // a mortar on the left palm before the belly, the pestle upright in the right fist over it: round and round against
      // the wall with the weight of the forearm, and twice in the round it is lifted and brought straight down
      stand(p);
      const lift = pulse(u, 0.26, 0.4, 0.41, 0.46) + pulse(u, 0.72, 0.86, 0.87, 0.92), a = u * TAU * 4, r = 0.013 * (1 - lift);
      const land = pulse(u, 0.44, 0.47, 0.48, 0.56) + pulse(u, 0.9, 0.93, 0.94, 1);
      p.hips(0, -0.03 - 0.004 * land, 0, 0, 0, 0);
      p.spine(7 + 1.5 * land, 0, 1.5 * sin(u * TAU));
      p.head(20 + 2 * land, -4, 0);
      p.arm('L', { ...REST, wrist: [10, 0, 0] });
      p.reach('L', { at: [0.07, -0.16 - 0.004 * land, 0.27], elbow: [0.6, -1, -0.2], roll: 80 });
      p.fingers('L', 0.3);
      p.grip('L', { up: [0, 1, 0], fwd: [0, 0, 1] }); // the mortar kept level
      p.arm('R', { ...REST, shrug: 3 * lift });
      p.reach('R', { at: [GRIND[0] + r * cos(a), GRIND[1] + 0.035 * lift - 0.004 * land, GRIND[2] + r * sin(a)], point: 'grip', elbow: [0.8, -1, 0], roll: 0 });
      p.grip('R', { up: [0.22 * cos(a) * (1 - lift), 1, 0.22 * sin(a) * (1 - lift)], fwd: [0, 0, 1] });
      p.fingers('R', 0.85);
    },
  },

  Drum: {
    label: 'Beat a hand drum',
    group: 'Act',
    duration: 3.2,
    loop: true,
    fn: (p, _t, u) => {
      // the drum held up by its handle before the left shoulder, its skin to the right; the right hand beats it with the
      // flat of the fingers, eight to the round and three of them hard, and the knees and the head keep the time
      stand(p);
      const beat = u * 8, i = Math.floor(beat) % 8, f = beat - Math.floor(beat);
      const away = (f < 0.5 ? DRUMMED[i] : DRUMMED[(i + 1) % 8]) * Math.abs(cos(Math.PI * f));
      const sway = sin(u * TAU), bounce = 0.5 - 0.5 * cos(u * TAU * 4), nod = sin(u * TAU * 4 - 0.6);
      p.hips(0.01 * sway, -0.022 - 0.008 * bounce, 0, 0.5, 2 * sway, 0);
      weigh(p, 0.3 * sway);
      p.spine(2 + bounce, 3 + 2 * sway, 1.5 * sway);
      p.head(4 + 2.5 * nod, 8 - 3 * sway, 3 * sway);
      p.arm('L', { ...REST, shrug: 4 });
      p.reach('L', { at: [0.2, -0.08 + 0.004 * nod, 0.27], space: 'body', point: 'grip', elbow: [0.7, -1, -0.1] });
      p.grip('L', { up: [0.06, 1, 0.05], fwd: [0.3, 0, 1] });
      p.fingers('L', 1);
      p.arm('R', { ...REST, shrug: 2 + 2 * away });
      p.reach('R', { at: [DRUM[0] - 0.075 * away, DRUM[1] + 0.02 * away, DRUM[2] + 0.015 * away], space: 'body', elbow: [0.7, -1, 0.1], roll: 0 });
      p.fingers('R', 0.12 + 0.12 * away);
    },
  },

  Photograph: {
    label: 'Take a photograph',
    group: 'Act',
    duration: 3.8,
    loop: false,
    fn: (() => {
      // a camera in the right fist; it comes up to the eye and the left hand closes on its other end, the elbows out. A breath
      // held and leant into, the forefinger goes down, and it comes away from the face and down again
      const up = curve([[0, 0], [0.2, 0], [0.9, 1], [2.6, 1], [3.4, 0], [3.8, 0]]);
      const lean = curve([[0, 0], [0.5, 0], [1.2, 1], [2.4, 1], [3.2, 0], [3.8, 0]]);
      const [fx, fy, fz] = CAMERA.finder;
      return (p: Pose, t: number) => {
        stand(p);
        const OUT = Math.max(0.012, p.beforeEye() + 0.002);
        const v = clamp(up(t), 0, 1), l = lean(t), press = pulse(t, 1.85, 1.95, 2.0, 2.25), arrive = settle(t - 0.9, 2.6, 6);
        p.headLevel = v;
        p.hips(0, -0.03 - 0.008 * l, -0.015 * l, 1.5 * l, 0, 0);
        p.spine(5 * l, 0, 0);
        p.head(-3 * l - 2 * v, 0, 0);
        // the eyepiece of the finder stops a finger short of the right eye, or at the lens of what is worn before it
        p.arm('R', { ...REST, shrug: 5 * v + 3 * arrive });
        p.reach('R', { at: [fx / p.size, -(fy - 0.025) / p.size, (OUT - fz) / p.size], space: 'eye', point: 'grip', elbow: [1, -0.4 + 0.1 * arrive, 0.1], roll: 0, mix: v });
        p.grip('R', { up: [0, 1, 0], fwd: [0, 0, 1], mix: smoothstep(0.2, 0.8, v) });
        p.fingers('R', 0.68 + 0.14 * press);
        p.arm('L', { ...REST, shrug: 4 * v + 2 * arrive });
        // (the body is 13 cm wide: its far end comes to just short of the left eye, and the left fist closes on it there)
        p.reach('L', { at: [0.03 / p.size, -(fy - 0.035) / p.size, (OUT - fz + 0.004) / p.size], space: 'eye', point: 'grip', elbow: [1, -0.4 + 0.1 * arrive, 0.1], roll: 0, mix: v });
        p.grip('L', { up: [0, 1, 0], fwd: [0, 0, 1], mix: smoothstep(0.2, 0.8, v) });
        p.fingers('L', 0.3 + 0.3 * v);
      };
    })(),
  },

  Pet: {
    label: 'Pet an animal',
    group: 'Act',
    duration: 4,
    loop: false,
    fn: (() => {
      // a dog or a goat at the knee: the knees give and the back rounds down to it, the left hand goes to the thigh to
      // carry the trunk, and the right strokes it three times along the back of its neck
      const down = curve([[0, 0], [0.2, -0.04], [0.9, 1.03], [1.1, 1], [3.0, 1], [3.7, -0.02], [4, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const c = clamp(down(t), 0, 1), lead = clamp(down(t + 0.08), 0, 1), after = clamp(down(t - 0.1), 0, 1);
        const ph = clamp((t - 1.05) / 1.95, 0, 0.999) * 3, f = ph - Math.floor(ph);
        const stroke = c * (smoothstep(0, 0.7, f) - smoothstep(0.7, 1, f)), lift = c * (f > 0.7 ? sin((Math.PI * (f - 0.7)) / 0.3) : 0);
        p.hips(0, -0.15 * lead, -0.07 * lead, 14 * lead, 0, 0);
        p.spine(20 * c + 2 * stroke, 0, 0);
        p.head(4 * after, 0, 0);
        p.arm('L', { ...REST });
        // (the places are told from the chest, which is tipped well forward by then)
        p.reach('L', { at: [0.13, -0.38, 0.22], space: 'body', elbow: [1, -0.5, -0.3], roll: -20, mix: after });
        p.arm('R', { ...REST, shrug: 3 * c });
        p.reach('R', { at: [-0.08 + 0.17 * stroke, -0.17 + 0.03 * lift, 0.54 - 0.03 * stroke], space: 'body', elbow: [0.8, -1, -0.2], roll: -60, mix: c });
        p.fingers('L', lerp(0.3, 0.2, after)).fingers('R', lerp(0.3, 0.18 + 0.1 * stroke, c));
      };
    })(),
  },

  Haggle: {
    label: 'Haggle',
    group: 'Talk',
    duration: 4.8,
    loop: true,
    fn: (p, _t, u) => {
      // the two palms weigh the price against the goods, up and down by turns; then the head goes from side to side, a
      // hand is flung out at the absurdity of it, and the weighing begins again
      stand(p);
      const fling = pulse(u, 0.5, 0.6, 0.74, 0.9), lead = pulse(u + 0.015, 0.5, 0.6, 0.74, 0.9);
      const s = sin(u * TAU * 2) * (1 - 0.8 * fling), no = fling * sin((u - 0.55) * TAU * 7);
      p.hips(0.012 * s, -0.02, 0, 1, 2 * s - 4 * lead, 0);
      weigh(p, 0.3 * s);
      p.spine(2 + 3 * lead, 3 * s - 5 * lead, -2 * s);
      p.head(2 - 4 * fling, 9 * no, 5 * s);
      for (const [side, sg] of [['L', 1], ['R', -1]] as const) {
        p.arm(side, { ...REST, shrug: 4 + 5 * fling });
        p.reach(side, { at: [0.17, -0.17 + 0.05 * sg * s, 0.27], space: 'body', elbow: [0.8, -1, -0.1], roll: 75 });
      }
      p.reachOver('R', { at: [0.42, -0.1, 0.16], space: 'body', elbow: [0.8, -1, -0.2], roll: 80, mix: fling });
      p.fingers('both', 0.2);
    },
  },

  Preach: {
    label: 'Preach',
    group: 'Talk',
    duration: 7,
    loop: true,
    fn: (() => {
      // both arms go up and out to the whole room and are held there, shaken a little on each word; the right hand
      // comes down and is carried along the faces, a finger out; then both hands are laid on the breast, and the head bows
      const wide = curve([[0, 0], [0.1, 0.2], [0.2, 1], [0.44, 1], [0.54, 0], [1, 0]], true);
      const point = curve([[0, 0], [0.48, 0], [0.56, 1], [0.76, 1], [0.84, 0], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        stand(p);
        const w = clamp(wide(u), 0, 1), pt = clamp(point(u), 0, 1), heart = clamp(1 - w - pt, 0, 1), beat = sin(u * TAU * 9), go = smoothstep(0.54, 0.78, u);
        p.hips(0, -0.012 - 0.01 * heart, 0, -2 * w + 3 * heart, 10 * pt * (1 - 2 * go), 0);
        p.spine(-5 * w + 4 * heart, 14 * pt * (1 - 2 * go), 0);
        p.head(-10 * w + 14 * heart + 2 * beat * w, 12 * pt * (1 - 2 * go), 0);
        for (const side of ['L', 'R'] as const) {
          const r = side === 'R' ? pt : 0, up: V3 = [0.4, 0.44 + 0.018 * beat, 0.16], breast: V3 = [side === 'R' ? 0.13 : 0.13, side === 'R' ? 0.12 : 0.05, 0.14];
          p.arm(side, { ...REST, shrug: 4 * w });
          const rest = mix3(breast, up, w);
          p.reach(side, { at: mix3(rest, [lerp(-0.1, 0.26, go), 0.2 + 0.015 * beat, 0.36], r), space: 'body', elbow: [0.9, -0.5, -0.1], roll: lerp(lerp(-25, 60, w), -10, r) });
          p.fingers(side, lerp(0.15, 1, r), lerp(0.15, 0, r));
        }
      };
    })(),
  },

  Lecture: {
    label: 'Lecture',
    group: 'Talk',
    duration: 6,
    loop: true,
    fn: (() => {
      // one hand behind the back, the other with a finger up that beats on each point made; half-way the hand opens and
      // is offered to the room, and the trunk turns with it to the other half of them
      const up = curve([[0, 1], [0.38, 1], [0.5, 0], [0.82, 0], [0.94, 1]], true);
      return (p: Pose, _t: number, u: number) => {
        stand(p);
        const f = clamp(up(u), 0, 1), open = 1 - f, lead = 1 - clamp(up(u + 0.012), 0, 1), beat = sin(u * TAU * 5), sway = sin(u * TAU);
        p.hips(0.01 * sway, -0.015, 0, 0, 5 * sway - 5 * lead, 0);
        weigh(p, 0.25 * sway);
        p.spine(1 + 2 * open, 5 * sway - 7 * open, 0);
        p.head(-2 + 2.5 * beat * f, 7 * sway - 9 * open, 0);
        p.arm('L', { ...REST });
        p.reach('L', { at: [0.07, -0.36, -0.13], space: 'body', elbow: [1, -0.4, -0.6], roll: -40 });
        p.fingers('L', 0.5);
        p.arm('R', { ...REST, shrug: 3 });
        p.reach('R', { at: [lerp(0.36, 0.2, f), lerp(-0.12, 0.12 + 0.025 * beat, f), lerp(0.3, 0.26, f)], space: 'body', elbow: [0.7, -1, 0], roll: lerp(75, 0, f) });
        p.fingers('R', lerp(0.15, 1, f), lerp(0.15, 0, f));
      };
    })(),
  },

  Deal: {
    label: 'Deal cards',
    group: 'Act',
    duration: 1.3,
    loop: true,
    fn: (p, _t, u) => {
      // the deck on the palm before the belly (the right, as every clip with one loose thing has it: with the deck in the
      // left it plays the other way round); the other hand takes the top card by its edge and a turn of the wrist sends
      // it out over the table, and the eyes go to the player it is for
      stand(p);
      const out = pulse(u, 0.18, 0.5, 0.56, 0.86), flick = pulse(u, 0.34, 0.5, 0.56, 0.7), lead = pulse(u + 0.04, 0.18, 0.5, 0.56, 0.86);
      p.hips(0, -0.02, 0, 1, 3 * lead, 0);
      p.spine(5, 4 * out, 0);
      p.head(9 - 5 * out, 10 * out, 0);
      p.arm('R', { ...REST, wrist: [10, 0, 0] });
      p.reach('R', { at: [0.07, -0.16, 0.27], elbow: [0.6, -1, -0.2], roll: 80 });
      p.fingers('R', 0.3, null, -0.6);
      p.grip('R', { up: [-1, 0, 0], fwd: [0, 0, 1] });
      p.arm('L', { ...REST });
      p.reach('L', { at: [lerp(0.02, 0.16, out), lerp(-0.1, -0.08, out), lerp(0.31, 0.53, out)], elbow: [0.7, -1, 0], roll: lerp(-50, 0, out) });
      p.fingers('L', lerp(0.45, 0.15, flick)).hand('L', 1 - flick, 0.6);
    },
  },

  Announce: {
    label: 'Speak into a microphone',
    group: 'Talk',
    duration: 5,
    loop: true,
    fn: (p, _t, u) => {
      // the microphone at the lips in the right fist, the elbow out; the free hand takes the words to one half of the room
      // and then the other, and the body goes with it
      stand(p);
      const turn = sin(u * TAU), late = sin(u * TAU - 0.35), beat = sin(u * TAU * 4), open = 0.5 + 0.5 * sin(u * TAU * 2 - 0.6);
      const D: V3 = [0.2, -0.72, 0.62], l = hyp(D[0], D[1], D[2]) * p.size, OUT = MICROPHONE + 0.045;
      p.hips(0.01 * turn, -0.02, 0, 0, 7 * turn, 0);
      weigh(p, 0.3 * turn);
      p.spine(1 + 1.5 * open, 5 * late, 0);
      p.head(-2 + 1.5 * beat, 8 * late, 0);
      p.arm('R', { ...REST, shrug: 4 });
      p.reach('R', { at: [(D[0] * OUT) / l, (D[1] * OUT) / l, (D[2] * OUT) / l], space: 'mouth', point: 'grip', along: [-D[0], -D[1], -D[2]], elbow: [1, -0.6, 0.1], roll: 0 });
      p.grip('R', { up: 'mouth', fwd: [0, 0.5, 1] });
      p.arm('L', { ...REST, shrug: 3 * open });
      p.reach('L', { at: [0.3 + 0.08 * open, -0.16 + 0.12 * open + 0.012 * beat, 0.24 + 0.06 * open], space: 'body', elbow: [0.8, -1, -0.2], roll: 70 });
      p.fingers('R', 0.9).fingers('L', 0.2 - 0.06 * open);
    },
  },

  Weigh: {
    label: 'Weigh on hand scales',
    group: 'Work',
    duration: 4.6,
    loop: false,
    fn: (() => {
      // the scales come up before the chest and hang from the fist; the left hand lays the goods in the nearer pan, the
      // beam rocks and comes to rest under a level eye, and they are let down again
      const up = curve([[0, 0], [0.15, 0], [0.85, 1.03], [1.05, 1], [3.7, 1], [4.4, 0], [4.6, 0]]);
      const put = curve([[0, 0], [0.9, 0], [1.55, 1], [1.8, 1], [2.4, 0], [4.6, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const h = clamp(up(t), 0, 1), lead = clamp(up(t + 0.08), 0, 1), g = clamp(put(t), 0, 1);
        const rock = t > 1.7 ? Math.exp(-(t - 1.7) * 1.6) * sin((t - 1.7) * TAU * 1.1) : 0;
        p.hips(0, -0.02 - 0.01 * h, 0, 2 * lead, 0, 0);
        p.spine(3 * h, 0, 0);
        p.head(8 * h + 2 * g, -6 * h, 3 * rock);
        p.arm('R', { ...REST, shrug: 4 * h });
        p.reach('R', { at: [0.1, 0.06 + 0.006 * rock, 0.34], space: 'body', point: 'grip', elbow: [0.8, -1, 0], roll: 0, mix: h });
        p.grip('R', { up: [0.16 * rock, 1, 0], fwd: [0, 0, 1], mix: smoothstep(0.1, 0.6, h) });
        p.arm('L', { ...REST });
        p.reach('L', { at: [0.02, -0.14 + 0.05 * (1 - g), 0.33], space: 'body', elbow: [0.8, -1, -0.1], roll: -30, mix: g });
        p.fingers('R', 0.92).fingers('L', lerp(0.3, 0.55 - 0.3 * smoothstep(1.5, 1.75, t), g));
      };
    })(),
  },

  FanSelf: {
    label: 'Fan oneself',
    group: 'Feel',
    duration: 2.4,
    loop: true,
    fn: (p, _t, u) => {
      // a fan held open before the throat, its leaf to the face, beaten quick from the wrist; the chin is up out of the
      // collar, the weight is on one hip and the free hand on it
      stand(p);
      const f = sin(u * TAU * 7), sway = sin(u * TAU), slow = sin(u * TAU * 2);
      p.hips(0.02 + 0.006 * sway, -0.02, 0, 0, -3, 2);
      weigh(p, 0.45 + 0.05 * sway);
      p.spine(-2 + slow, 0, -2);
      p.head(-9 + 1.5 * slow, 6, 3);
      p.arm('R', { ...REST, shrug: 3 });
      p.reach('R', { at: [0.07, -0.04 + 0.004 * f, 0.26], space: 'body', point: 'grip', elbow: [0.6, -1, 0], roll: 0 });
      p.grip('R', { up: [0.05, 1, -0.12], fwd: [Math.cos(0.42 * f), 0, Math.sin(0.42 * f)] });
      p.arm('L', { ...REST });
      p.reach('L', { at: [0.19, -0.33, 0.03], space: 'body', elbow: [1, -0.5, -0.5], roll: -30 });
      p.fingers('R', 0.85).fingers('L', 0.35);
    },
  },

  Strum: {
    label: 'Play the lyre',
    group: 'Act',
    duration: 4,
    loop: true,
    fn: (p, _t, u) => {
      // the lyre upright against the left of the chest, held by its nearer arm; the right hand comes across to the
      // strings and plucks them, four to the bar, while the body sways to the slow beat and the head leans to listen
      stand(p);
      const sway = sin(u * TAU), beat = sin(u * TAU * 4), half = sin(u * TAU * 2);
      p.hips(0.012 * sway, -0.02, 0, 0, 3 * sway, 0);
      weigh(p, 0.3 * sway);
      p.spine(2 + 0.5 * half, -4 + 3 * sway, 2 * sway);
      p.head(6 + 1.5 * half, 14 - 6 * sway, 5);
      p.arm('L', { ...REST, shrug: 4 });
      p.reach('L', { at: [0.2, -0.04 + 0.004 * half, 0.29], space: 'body', point: 'grip', along: [-0.12, 1, 0.1], elbow: [0.7, -1, -0.2] });
      p.grip('L', { up: [-0.1, 1, 0.12], fwd: [1, 0.1, 0.35] });
      p.fingers('L', 1);
      // the plucking hand travels down the strings and back, the fingers curling at each note
      p.arm('R', { ...REST, shrug: 2 });
      p.reach('R', { at: [-0.07 + 0.014 * half, -0.1 + 0.035 * sin(u * TAU * 2 - 0.5), 0.365], space: 'body', elbow: [0.6, -1, 0.1], roll: 20 });
      p.fingers('R', 0.45 + 0.25 * beat);
    },
  },

  PlayLute: {
    label: 'Play the lute',
    group: 'Act',
    duration: 4,
    loop: true,
    fn: (p, _t, u) => {
      // a lute or a guitar across the belly, its neck up to the left in the left fist; the right hand goes down across the
      // strings and back twice to the beat, the body sways to the bar and the head goes from the left hand to the hall
      stand(p);
      const { d, top, across, mid } = LUTED;
      const sway = sin(u * TAU), beat = sin(u * TAU * 4), stroke = sin(u * TAU * 8);
      p.hips(0.022 * sway, -0.025 - 0.008 * beat, 0, 0, 5 * sway, 0);
      weigh(p, 0.45 * sway);
      p.spine(3 + 1.2 * beat, 5 * sway, 3 * sway);
      p.head(8 + 3 * beat + 6 * Math.max(0, -sway), 16 * (0.3 - sway), 4 * sway);
      // (the instrument has its own size, whatever the player's)
      const on = (k: number, off = 0, side = 0): V3 => [mid[0] + (d[0] * k + top[0] * off + across[0] * side) / p.size, mid[1] + (d[1] * k + top[1] * off + across[1] * side) / p.size, mid[2] + (d[2] * k + top[2] * off + across[2] * side) / p.size];
      p.arm('L', { ...REST, shrug: 3 });
      p.reach('L', { at: on(LUTE.middle), space: 'body', point: 'grip', elbow: [0.4, -1, 0.1] });
      p.grip('L', { up: d, fwd: top });
      p.fingers('L', 0.9 + 0.08 * beat);
      // the playing hand: the fingertips on the strings, the forearm over the edge of the body
      const s = on(LUTE.middle - LUTE.played, LUTE.string + 0.05, -0.05 + 0.03 * stroke);
      p.arm('R', { ...REST, shrug: 2 });
      p.reach('R', { at: [-s[0], s[1], s[2]], space: 'body', elbow: [0.9, -0.5, -0.3], roll: 10 + 8 * stroke });
      p.fingers('R', 0.5 + 0.15 * stroke);
    },
  },

  Fiddle: {
    label: 'Play the fiddle',
    group: 'Act',
    duration: 3.2,
    loop: true,
    fn: (p, _t, u) => {
      // the fiddle on the left collar bone under the jaw, its neck in the left fist out ahead and to the left; the bow goes
      // out across the strings and back four times to the round, the first the longest, and the body rocks to it
      stand(p);
      const { d, top, bow, chin } = FIDDLED;
      const sway = sin(u * TAU), beat = u * 4, i = Math.floor(beat) % 4, f = beat - Math.floor(beat);
      const s = 0.12 + (i === 0 ? 0.3 : 0.2) * (0.5 - 0.5 * cos(TAU * f)), dip = sin(u * TAU * 4);
      p.hips(0.01 * sway, -0.02 - 0.005 * dip, 0, 0, 2 * sway, 0);
      weigh(p, 0.3 * sway);
      p.spine(2, 2 * sway, 1.5 * sway);
      p.head(9 + 1.5 * dip, 20, 9);
      // (the fiddle and the bow have their own size, whatever the player's)
      const neck = (k: number, off = 0): V3 => [chin[0] + (d[0] * k + top[0] * off) / p.size, chin[1] + (d[1] * k + top[1] * off) / p.size, chin[2] + (d[2] * k + top[2] * off) / p.size];
      p.arm('L', { ...REST, shrug: 3 });
      p.reach('L', { at: neck(FIDDLE.chin), space: 'body', point: 'grip', elbow: [0.5, -1, 0.1] });
      p.grip('L', { up: d, fwd: top });
      p.fingers('L', 1);
      // the hair lies on the strings; the fist on the frog is `s` back along the stick from there
      const on = neck(FIDDLE.chin - FIDDLE.bowed, FIDDLE.string + FIDDLE.hair);
      p.arm('R', { ...REST, shrug: 2 });
      p.reach('R', { at: [-(on[0] - (bow[0] * s) / p.size), on[1] - (bow[1] * s) / p.size, on[2] - (bow[2] * s) / p.size], space: 'body', point: 'grip', elbow: [0.8, -0.7, -0.2] });
      p.grip('R', { up: bow, fwd: d });
      p.fingers('R', 1);
    },
  },

  Smoke: {
    label: 'Smoke a pipe',
    group: 'Act',
    duration: 6,
    loop: true,
    fn: (() => {
      // a pipe by its stem in the right fist before the chest, the weight on one leg; it comes to the lips, a draw lifts
      // the chest, it comes away, and the smoke is let out slowly with the head a little back
      const lips = curve([[0, 0], [0.8, 0], [1.5, 1], [2.9, 1], [3.6, 0], [6, 0]]);
      const OUT = TOBACCOPIPE + 0.004, D: V3 = [0.22, -0.42, 0.88], UP: V3 = [0.05, 0.85, 0.5];
      return (p: Pose, t: number) => {
        stand(p);
        const m = clamp(lips(t), 0, 1), draw = pulse(t, 1.7, 2.3, 2.5, 2.9), out = pulse(t, 3.5, 4.0, 4.8, 5.5);
        weigh(p, -0.4);
        p.hips(-0.02, -0.03, 0, 0, -3, 0);
        p.spine(1 - 2.5 * draw + 2 * out, -2, 0);
        p.head(4 + 5 * m * (1 - draw) - 9 * out, 3 * m - 5 * out, 0);
        p.arm('L', mixArm(REST, { raise: -64, swing: -10, elbow: 38, twist: -8 }, 0.6));
        p.arm('R', { ...REST, shrug: 3 * m });
        p.reach('R', { at: [0.14, 0.05, 0.29], point: 'grip', along: [-UP[0], UP[1], UP[2]], elbow: [0.7, -1, 0], roll: 10 });
        const l = hyp(D[0], D[1], D[2]) * p.size;
        p.reachOver('R', { at: [(D[0] * OUT) / l, (D[1] * OUT) / l, (D[2] * OUT) / l], space: 'mouth', point: 'grip', along: [-D[0], -D[1], -D[2]], elbow: [1, -0.75, 0.2], roll: 0, mix: m });
        p.grip('R', { up: 'mouth', free: UP, freed: 1 - smoothstep(0.4, 0.6, m), mix: 1 - smoothstep(0.02, 0.25, m) * (1 - smoothstep(0.75, 0.98, m)) });
        p.fingers('R', 0.8).fingers('L', 0.5);
      };
    })(),
  },

  BlowWhistle: {
    label: 'Blow a whistle',
    group: 'Act',
    duration: 2.3,
    loop: false,
    fn: (() => {
      // a whistle in the right fist: up to the lips, a breath in that lifts the chest, one hard blast with the trunk
      // behind it while the other arm goes up, hand open, to stop whatever it was; then both come down
      const lips = curve([[0, 0], [0.1, 0], [0.52, 1], [1.5, 1], [2.0, 0], [2.3, 0]]);
      const up = curve([[0, 0], [0.5, 0], [0.92, 1.04], [1.08, 1], [1.5, 1], [2.1, 0], [2.3, 0]]);
      const OUT = WHISTLE + 0.004, D: V3 = [0.25, -0.2, 0.9], UP: V3 = [0.05, 0.85, 0.5];
      return (p: Pose, t: number) => {
        stand(p);
        const m = clamp(lips(t), 0, 1), a = up(t), inb = pulse(t, 0.4, 0.6, 0.66, 0.76), blast = pulse(t, 0.72, 0.82, 1.3, 1.5);
        weigh(p, -0.2 * m);
        p.hips(0, -0.012 * blast, 0.012 * blast, 0, 0, 0);
        p.spine(-4 * inb + 5 * blast, 0, 0);
        p.head(-4 * inb + 3 * blast, 0, 0);
        p.arm('L', mixArm(REST, { raise: 74, swing: 14, elbow: 16, twist: -8, shrug: 10 }, a));
        p.arm('R', { ...REST, shrug: 4 * m });
        p.reach('R', { at: [0.14, -0.08, 0.27], point: 'grip', along: [-UP[0], UP[1], UP[2]], elbow: [0.7, -1, 0], roll: 10, mix: smoothstep(0, 0.6, m) });
        const l = hyp(D[0], D[1], D[2]) * p.size;
        p.reachOver('R', { at: [(D[0] * OUT) / l, (D[1] * OUT) / l, (D[2] * OUT) / l], space: 'mouth', point: 'grip', along: [-D[0], -D[1], -D[2]], elbow: [1, -0.6, 0.2], roll: 0, mix: m });
        p.grip('R', { up: 'mouth', free: UP, freed: 1 - smoothstep(0.4, 0.6, m), mix: 1 - smoothstep(0.02, 0.25, m) * (1 - smoothstep(0.75, 0.98, m)) });
        p.fingers('R', 0.9).fingers('L', lerp(0.5, 0.04, clamp(a, 0, 1)));
      };
    })(),
  },

  Conduct: {
    label: 'Conduct',
    group: 'Act',
    duration: 3.2,
    loop: true,
    fn: (() => {
      // two bars of four: the baton comes down on the first beat, in across the body on the second, out on the third and
      // up on the fourth, with a small bounce off each; the other hand, open, asks for more and lets it go again
      const bx = curve([[0, 0], [0.25, -0.12], [0.5, 0.14], [0.75, 0.05], [0.9, 0], [1, 0]], true);
      const by = curve([[0, -0.12], [0.12, -0.03], [0.25, -0.06], [0.37, 0], [0.5, -0.04], [0.62, 0.02], [0.75, -0.02], [0.9, 0.12], [1, -0.12]], true);
      return (p: Pose, _t: number, u: number) => {
        stand(p);
        const bar = (u * 2) % 1, x = bx(bar), y = by(bar), swell = 0.5 - 0.5 * cos(u * TAU), sway = sin(u * TAU);
        p.hips(0.008 * sway, -0.02 + 0.05 * Math.min(0, y), 0, 0, 2 * sway, 0);
        weigh(p, 0.25 * sway);
        p.spine(3 - 14 * y, 3 * sway - 10 * x, 0);
        p.head(2 - 30 * y, 6 * sway, 0);
        p.arm('R', { ...REST, shrug: 3 + 20 * Math.max(0, y) });
        p.reach('R', { at: [0.2 + 1.4 * x, 0.2 + 1.5 * y, 0.34], space: 'body', point: 'grip', elbow: [0.9, -0.6, -0.1] });
        p.grip('R', { up: [0.25 - 1.2 * x, 1 + 2 * y, 0.6], fwd: [0, -0.6, 1] });
        p.fingers('R', 0.9, 0.5);
        p.arm('L', { ...REST, shrug: 3 * swell });
        p.reach('L', { at: [0.24 + 0.08 * swell, 0.0 + 0.2 * swell, 0.26 + 0.06 * swell], space: 'body', elbow: [0.8, -1, -0.2], roll: 75 });
        p.fingers('L', 0.3 - 0.12 * swell);
      };
    })(),
  },

  PresentArms: {
    label: 'Present arms',
    group: 'Basics',
    duration: 3.6,
    loop: false,
    fn: (() => {
      // a rifle carried across the chest, its muzzle up to the left: it is brought upright before the middle of the body, the
      // right fist at its grip under the left hand on the fore-end, held there with the chin up, and taken back across
      const up = curve([[0, 0], [0.25, 0], [0.62, 1.04], [0.75, 1], [2.7, 1], [3.2, 0], [3.6, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const k = up(t), snap = pulse(t, 0.55, 0.64, 0.68, 0.9);
        p.hips(0, 0.004 - 0.006 * snap, 0.005, -1, 0, 0);
        p.spine(-3 - 1.5 * k, 0, 0);
        p.head(3 - 4 * k, 0, 0);
        p.arm('R', { ...REST, shrug: 2 });
        p.reach('R', { at: mix3([0.14, -0.2, 0.2], [0, -0.18, 0.25], k), space: 'body', point: 'grip', elbow: [0.9, -0.7, -0.2] });
        p.arm('L', { ...REST, shrug: 2 + 2 * k });
        p.reach('L', { at: mix3([0.1, 0.1, 0.24], [0, 0.17, 0.29], k), space: 'body', elbow: [0.8, -0.8, 0], roll: 60 });
        p.grip('R', { fwd: 'other', up: [0, 0, -1], lead: 'fwd' }); // the barrel lies in the hand above
        p.fingers('R', 0.9, 0.5).fingers('L', 0.8);
        p.foot('L', { x: 0.035, z: 0, yaw: 22 });
        p.foot('R', { x: -0.035, z: 0, yaw: 22 });
      };
    })(),
  },

  Knock: {
    label: 'Knock',
    group: 'Act',
    duration: 2.2,
    loop: false,
    fn: (() => {
      // the fist comes up before the face, raps three times, and the head goes over to listen for an answer
      const up = curve([[0, 0], [0.42, 1], [1.45, 1], [2.2, 0]]);
      const rap = (t: number) => pulse(t, 0.5, 0.6, 0.62, 0.74) + pulse(t, 0.76, 0.86, 0.88, 1.0) + pulse(t, 1.02, 1.12, 1.14, 1.3);
      return (p: Pose, t: number) => {
        stand(p);
        const k = clamp(up(t), 0, 1), b = clamp(up(t + 0.06), 0, 1), r = rap(t), hear = pulse(t, 1.2, 1.5, 1.8, 2.1);
        p.hips(0, -0.02, 0.025 * b, 2 * b, 5 * b, 0);
        weigh(p, 0.3 * b);
        p.spine(3 * b + 1.5 * r, 7 * b, 0);
        p.head(2 * k, -6 * b + 16 * hear, 7 * hear);
        p.arm('R', { ...REST, shrug: 4 * k, wrist: [-12 * r, 0, 0] });
        p.reach('R', { at: [0.15, 0.2, 0.33 + 0.07 * r], space: 'body', elbow: [0.7, -1, 0], roll: -60, mix: k });
        p.fingers('R', lerp(0.45, 1, k));
        p.arm('L', mixArm(REST, { raise: -64, swing: -10, elbow: 30, twist: -6 }, b));
        p.foot('L', { x: 0.06, z: 0.05, yaw: 14 });
        p.foot('R', { x: -0.06, z: -0.04, yaw: 14 });
      };
    })(),
  },

  PressButton: {
    label: 'Press a button',
    group: 'Act',
    duration: 1.3,
    loop: false,
    fn: (() => {
      // a finger out to a button at chest height, a short push, and away
      const k = curve([[0, 0], [0.34, 0.86], [0.5, 1.06], [0.62, 1], [0.78, 0.9], [1.3, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t), c = clamp(v, 0, 1), b = clamp(k(t + 0.05), 0, 1);
        p.hips(0, -0.02, 0.02 * b, 2 * b, 4 * b, 0);
        weigh(p, 0.25 * b);
        p.spine(3 * b, 6 * b, 0);
        p.head(4 * c, -6 * b, 0);
        p.arm('R', { ...REST, wrist: [-10 * c, 0, 0] });
        p.reach('R', { at: [0.13, 0.02, 0.27 + 0.17 * v], space: 'body', elbow: [0.6, -1, 0], roll: -80, mix: clamp(v * 1.4, 0, 1) });
        p.fingers('R', lerp(0.45, 0.72, c));
        p.arm('L', mixArm(REST, { raise: -66, swing: -8, elbow: 24, twist: -4 }, b));
        p.foot('L', { x: 0.06, z: 0.04, yaw: 14 });
        p.foot('R', { x: -0.06, z: -0.03, yaw: 14 });
      };
    })(),
  },

  Swipe: {
    label: 'Swipe a card',
    group: 'Act',
    duration: 1.5,
    loop: false,
    fn: (() => {
      // a card between finger and thumb: out to a reader at chest height, down through its slot in one stroke, a look
      // for the light, and away
      const out = curve([[0, 0], [0.42, 1], [0.98, 1], [1.5, 0]]);
      const down = curve([[0, 0], [0.42, 0], [0.6, 1.05], [0.68, 1], [1.5, 1]]);
      return (p: Pose, t: number) => {
        stand(p);
        const o = clamp(out(t), 0, 1), d = down(t), b = clamp(out(t + 0.05), 0, 1);
        p.hips(0, -0.02, 0.02 * b, 2 * b, 4 * b, 0);
        weigh(p, 0.25 * b);
        p.spine(3 * b, 6 * b, 0);
        p.head(4 * o + 5 * d * o, -7 * b, 0);
        p.arm('R', { ...REST });
        p.reach('R', { at: [0.14, 0.11 - 0.15 * d, 0.43], space: 'body', point: 'pinch', elbow: [0.7, -1, 0], roll: -60, mix: o });
        // the card on edge, its long side ahead: the thumb on top, as a hand is held out to be shaken
        p.grip('R', { up: [0, 1, 0], fwd: [0, 0.15, 1], mix: o });
        p.fingers('R', 0.62);
        p.arm('L', mixArm(REST, { raise: -66, swing: -8, elbow: 24, twist: -4 }, b));
        p.foot('L', { x: 0.06, z: 0.04, yaw: 14 });
        p.foot('R', { x: -0.06, z: -0.03, yaw: 14 });
      };
    })(),
  },

  PullLever: {
    label: 'Pull a lever',
    group: 'Act',
    duration: 3,
    loop: false,
    fn: (() => {
      // up to a handle above the shoulder, the fist closes on it, and the whole body comes down and back with it
      const up = curve([[0, 0], [0.5, 1], [2.0, 1], [3, 0]]);
      const pull = curve([[0, 0], [0.62, 0], [0.82, -0.08], [1.1, 1.06], [1.3, 1], [1.8, 1], [3, 0.9]]);
      return (p: Pose, t: number) => {
        stand(p);
        const k = clamp(up(t), 0, 1), d = pull(t), dc = clamp(d, 0, 1), lead = clamp(pull(t + 0.07), 0, 1);
        p.hips(0, -0.02 - 0.09 * lead, 0.03 * k - 0.07 * lead, 2 * k + 8 * lead, 6 * k - 4 * lead, 0);
        weigh(p, 0.3 * k - 0.4 * lead);
        p.spine(-4 * k + 14 * lead, 8 * k - 4 * dc, 0);
        p.head(-10 * k + 14 * dc, -6 * k, 0);
        p.arm('R', { ...REST, shrug: 10 * k * (1 - dc) });
        p.reach('R', { at: [0.17, 0.36 - 0.5 * d, 0.36 - 0.06 * dc], space: 'body', elbow: [0.5, -1, -0.2], roll: -70, mix: k });
        p.fingers('R', lerp(0.4, 1, clamp((t - 0.45) / 0.15, 0, 1) * (1 - clamp((t - 1.9) / 0.2, 0, 1))));
        p.arm('L', mixArm(REST, { raise: -58, swing: -20, elbow: 46, twist: -8 }, Math.max(0.5 * k, lead)));
        p.foot('L', { x: 0.07, z: 0.07, yaw: 14 });
        p.foot('R', { x: -0.07, z: -0.06, yaw: 16 });
      };
    })(),
  },

  WarmHands: {
    label: 'Warm the hands',
    group: 'Basics',
    duration: 5,
    loop: true,
    fn: (p, _t, u) => {
      // at a fire: both palms out low to it, turned over now and then and rubbed together once a round, the weight
      // going from foot to foot as it does on a cold night
      stand(p);
      const s = sin(u * TAU), q = sin(u * TAU * 2), rub = pulse(u, 0.55, 0.62, 0.8, 0.88), r = sin(u * TAU * 12) * rub;
      p.hips(0.014 * s, -0.035, 0.02, 4, 2 * s, 0);
      weigh(p, 0.35 * s);
      p.spine(9 + q, 2 * s, 0);
      p.head(8 + 2 * q, -3 * s, 0);
      for (const [side, sg] of [['L', 1], ['R', -1]] as const) {
        const turn = pulse(u, sg > 0 ? 0.12 : 0.2, sg > 0 ? 0.2 : 0.28, 0.38, 0.46);
        p.arm(side, { ...REST, shrug: 5 + 2 * q, wrist: [-28 * (1 - rub), 0, 0] });
        p.reach(side, { at: [lerp(0.13, 0.058, rub), lerp(-0.13, -0.04, rub) + 0.014 * sg * r, lerp(0.4, 0.3, rub) + 0.012 * q * (1 - rub)], space: 'body', elbow: [lerp(0.8, 0.5, rub), -1, -0.1 * rub], roll: lerp(-90, 70, turn) * (1 - rub) });
        p.fingers(side, 0.18 + 0.08 * q);
      }
      p.foot('L', { x: 0.08, z: 0.02, yaw: 14 });
      p.foot('R', { x: -0.08, z: -0.02, yaw: 14 });
    },
  },

  Wash: {
    label: 'Wash hands and face',
    group: 'Act',
    duration: 5.4,
    loop: false,
    fn: (() => {
      // bent over a basin at the height of the belt: the hands rubbed in the water, brought up full to the face twice, and shaken off
      const bend = curve([[0, 0], [0.75, 1], [4.3, 1], [5.4, 0]]);
      const up = curve([[0, 0], [1.9, 0], [2.45, 1], [2.8, 0.7], [3.15, 1], [3.55, 0.9], [4.15, 0], [5.4, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const k = clamp(bend(t), 0, 1), lead = clamp(bend(t + 0.12), 0, 1), f = clamp(up(t), 0, 1), late = clamp(up(t - 0.08), 0, 1);
        const rub = sin(t * 9) * (1 - f) * k, scrub = sin(t * 11) * f, shake = pulse(t, 4.25, 4.4, 4.8, 5.05) * sin(t * 28);
        p.hips(0, -0.035 * k, -0.075 * lead, 15 * lead, 0, 0);
        weigh(p, 0.12 * lead);
        p.spine(24 * k - 9 * late, 0, 0);
        p.head(12 * k + 12 * late, 0, 0);
        for (const [side, sg] of [['L', 1], ['R', -1]] as const) {
          p.arm(side, { ...REST, wrist: [-18 * k + 16 * shake, 0, 0] });
          p.reach(side, { at: [0.062 + 0.008 * sg * rub, 0.1, 0.37 + 0.022 * sg * rub], space: 'hips', elbow: [0.35, -1, -0.2], roll: -20, mix: k });
          p.reachOver(side, { at: [0.088, 0.03 + 0.022 * scrub, 0.075], space: 'mouth', elbow: [1, -0.8, 0.1], roll: 30, mix: f });
          p.fingers(side, lerp(0.45, 0.12, Math.max(f, 0.6 * k)));
        }
      };
    })(),
  },

  TieBoot: {
    label: 'Tie a boot',
    group: 'Act',
    duration: 4.4,
    loop: false,
    fn: (() => {
      const down = curve([[0, 0], [0.15, 0], [0.95, 1], [3.4, 1], [4.2, 0], [4.4, 0]]);
      const back = curve([[0, 0], [0.2, 0], [0.6, 1], [3.65, 1], [4.15, 0], [4.4, 0]]);
      const hands = curve([[0, 0], [0.7, 0], [1.25, 1], [3.1, 1], [3.6, 0], [4.4, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const k = clamp(down(t), 0, 1), bk = clamp(back(t), 0, 1), h = clamp(hands(t), 0, 1);
        // the right foot goes back a long step and that knee to the ground, the body down over the left boot; the laces are
        // drawn up, crossed and pulled tight twice, and then up again the way it came
        const lift = sin(Math.PI * clamp(t < 2 ? (t - 0.2) / 0.4 : (t - 3.65) / 0.5, 0, 1));
        // (the weight goes onto the left foot before the right one leaves the ground, both times)
        const onL = pulse(t, 0, 0.2, 0.55, 0.9) + pulse(t, 3.35, 3.65, 4.1, 4.35);
        const tie = h * sin(t * 7.5), pull = pulse(t, 2.1, 2.25, 2.45, 2.6) + pulse(t, 2.7, 2.85, 3.0, 3.15);
        p.hips(-0.01 * k + 0.07 * onL, -0.03 - 0.5 * k, -0.45 * k, 4 + 16 * h, 0, -3 * onL);
        p.spine(4 + 26 * h - 5 * pull, 0, 0);
        p.head(6 + 22 * h, 0, 0);
        for (const side of ['L', 'R'] as const) {
          const sg = side === 'L' ? 1 : -1;
          p.arm(side, { ...REST, wrist: [-20 * h, 0, 0], shrug: 4 * h });
          p.reach(side, { at: [sg * 0.075 + 0.035 + 0.012 * sg * tie + 0.03 * sg * pull, -0.285 + 0.01 * tie + 0.03 * pull, 0.46 - 0.01 * sg * tie], space: 'hips', elbow: [0.9, -0.5, -0.1], roll: -40, mix: h });
        }
        p.fingers('both', lerp(0.3, 0.75, h));
        p.foot('L', { x: 0.06 - 0.04 * k, z: 0.02, yaw: lerp(18, 6, k) });
        p.foot('R', { x: -0.06 + 0.04 * k, z: -0.02 - 1.08 * bk, y: 0.07 * lift, pitch: 75 * smoothstep(0.1, 0.6, bk), yaw: lerp(14, 4, k) });
      };
    })(),
  },

  Cuff: {
    label: 'Put handcuffs on somebody',
    group: 'Act',
    duration: 3,
    loop: false,
    fn: (() => {
      // the other one stands 80 cm off with the wrists held out low (`Cuffed`): the left hand takes the nearer forearm and
      // holds it, the right brings the cuffs over, claps one ring down on a wrist and the other on the second, and lets go
      const hold = curve([[0, 0], [0.15, 0], [0.6, 1], [2.3, 1], [2.75, 0], [3, 0]]);
      const over = curve([[0, 0], [0.45, 0], [0.95, 1], [1.95, 1], [2.45, 0], [3, 0]]);
      const across = curve([[0, 0], [1.25, 0], [1.6, 1], [3, 1]]);
      const clap = (t: number) => pulse(t, 0.98, 1.08, 1.12, 1.3) + pulse(t, 1.62, 1.72, 1.76, 1.95);
      const lean = late(hold, -0.06);
      return (p: Pose, t: number) => {
        stand(p);
        const h = clamp(hold(t), 0, 1), o = clamp(over(t), 0, 1), x = across(t), c = clap(t), l = clamp(lean(t), 0, 1);
        p.hips(0, -0.03 - 0.02 * l, 0.03 * l, 3 * l, 0, 0);
        p.spine(11 * l + 1.5 * c, -3 * l + 5 * x * o, 0);
        p.head(14 * l, -4 * x * o, 0);
        p.arm('L', { ...REST, shrug: 3 * h });
        p.arm('R', { ...REST, shrug: 4 * o });
        p.reach('L', { at: [0.085, 1.0, 0.5], space: 'world', elbow: [1, -0.6, -0.2], roll: -50, mix: h });
        p.reach('R', { at: [lerp(0.05, -0.05, x), 1.02 + 0.035 * (1 - c) + 0.05 * Math.sin(Math.PI * x) * (1 - x) * 4 * x, 0.6], space: 'world', elbow: [1, -0.7, -0.2], roll: -60, mix: o });
        p.fingers('L', lerp(0.45, 0.75, h)).fingers('R', lerp(0.5, 0.3, o));
        p.foot('L', { x: 0.07, z: 0.1 * smoothstep(0.1, 0.5, t), y: hopOver(smoothstep(0.1, 0.5, t), 0.03), yaw: 10 });
        p.foot('R', { x: -0.08, z: -0.06, yaw: 16 });
      };
    })(),
  },

  SearchBody: {
    label: 'Search a body',
    group: 'Act',
    duration: 5,
    loop: true,
    fn: (() => {
      const along = curve([[0, -1], [0.3, 0], [0.5, 1], [0.62, 0.3], [0.9, 0.3]], true);
      const found = curve([[0, 0], [0.56, 0], [0.66, 1], [0.8, 1], [0.9, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const s = along(u), f = clamp(found(u), 0, 1), b = sin(u * TAU * 2);
        // on both knees over somebody who lies there, bent well forward: the hands pat along them from one side to the
        // other, the right one comes up with what it has found, that is looked at, and the hands go back to it
        p.hips(0.02 * s, -0.5 - 0.004 * b, 0.02, 22 - 9 * f, 7 * s, 0);
        p.spine(30 - 15 * f - 1.5 * b, 9 * s, 0);
        p.head(12 - 4 * f, 10 * s - 12 * f, 0);
        for (const side of ['L', 'R'] as const) {
          const sg = side === 'L' ? 1 : -1;
          const tap = (1 - f) * Math.max(0, sin(u * TAU * 7 + (sg > 0 ? 0 : Math.PI)));
          p.arm(side, { ...REST, wrist: [-30, 0, 0], shrug: 3 });
          p.reach(side, { at: [0.17 + sg * 0.15 * s, 0.2 + 0.035 * tap, 0.58], space: 'world', elbow: [0.9, -0.5, -0.1], roll: -40 });
        }
        p.reachOver('R', { at: [0.03, -0.06, 0.3], space: 'chest', elbow: [0.9, -0.6, 0.1], roll: 10, mix: f });
        p.fingers('L', 0.2).fingers('R', 0.2 + 0.5 * f);
        p.foot('L', { x: 0.085, z: -0.65, pitch: 75, yaw: -3 });
        p.foot('R', { x: -0.085, z: -0.65, pitch: 75, yaw: -3 });
      };
    })(),
  },

  KickBall: {
    label: 'Kick a ball',
    group: 'Act',
    duration: 1.4,
    loop: false,
    fn: (() => {
      const over = curve([[0, 0], [0.2, 1], [0.95, 1], [1.3, 0], [1.4, 0]]); // the weight on the left leg from before the foot leaves till it is back
      const backswing = curve([[0, 0], [0.12, 0], [0.36, 1], [0.44, 0.9], [0.56, 0], [1.4, 0]]);
      const through = curve([[0, 0], [0.4, 0], [0.5, 0.45], [0.62, 1.05], [0.74, 1], [1.02, 0.1], [1.2, 0], [1.4, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const w = over(t), bs = backswing(t), th = through(t);
        // the leg is drawn back from the hip with the knee bent, comes through low with the instep and goes on up after
        // the ball; the body leans back from it and the opposite arm goes across
        p.hips(0.075 * w, -0.03 - 0.02 * w, -0.03 * bs + 0.06 * th, 6 * bs - 10 * th, -10 * bs + 16 * th, -4 * w);
        p.spine(8 * bs - 9 * th, 12 * bs - 16 * th, 3 * w);
        p.head(6 * bs + 4 * th, -4 * bs + 6 * th, 0);
        p.arm('L', mixArm(REST, { raise: -44 + 16 * th, swing: -26 * bs + 44 * th, elbow: 46, twist: 6 }, w));
        p.arm('R', mixArm(REST, { raise: -40 - 6 * th, swing: 30 * bs - 36 * th, elbow: 40, twist: 6 }, w));
        p.fingers('both', lerp(0.45, 0.6, w));
        p.foot('L', { x: 0.06, z: 0.02, yaw: 20 });
        p.foot('R', { x: -0.07, z: -0.02 - 0.42 * bs + 0.78 * th, y: 0.3 * bs + 0.03 * sin(Math.PI * clamp((t - 0.36) / 0.2, 0, 1)) + 0.34 * th * th, pitch: 46 * bs + 34 * th, yaw: 22 });
      };
    })(),
  },

  Pray: {
    label: 'Pray',
    group: 'Feel',
    duration: 6,
    loop: true,
    fn: (p, _t, u) => {
      // standing, the palms together before the breast and the head bowed over them; it breathes, and that is all
      stand(p);
      const b = sin(u * TAU * 2), s = sin(u * TAU);
      p.hips(0.004 * s, -0.012, 0, 1, 0, 0);
      p.spine(5 - b, 0, 0.6 * s);
      p.head(22 + 1.5 * b, 0, 1.5 * s);
      for (const [side, sg] of [['L', 1], ['R', -1]] as const) {
        p.arm(side, { ...REST, shrug: 3 + b, wrist: [-55, 0, 0] });
        p.reach(side, { at: [0.038, 0.015 + 0.003 * b, 0.2], space: 'body', elbow: [1, -0.9, -0.1], roll: sg * 0 });
        p.fingers(side, 0.04);
      }
    },
  },

  TellBeads: {
    label: 'Tell beads',
    group: 'Feel',
    duration: 6,
    loop: true,
    fn: (p, _t, u) => {
      // standing with the head bowed over a string of beads: the right fist before the breast with the string over its
      // fingers, the thumb passing one bead at each beat, the left hand open under the fist, the loop lying through its palm. It rocks a very little
      stand(p);
      const b = sin(u * TAU * 2), s = sin(u * TAU), beat = Math.max(0, sin(u * TAU * 6)) ** 3;
      p.hips(0.004 * s, -0.012, 0, 1, 0, 0);
      weigh(p, 0.08 * s);
      p.spine(6 - b, 0, 0.6 * s);
      p.head(20 + 1.5 * b, -2, 1.5 * s);
      p.arm('R', { ...REST, shrug: 3 + b });
      p.reach('R', { at: [0.05, -0.03 + 0.003 * b, 0.22], space: 'body', point: 'grip', elbow: [1, -0.9, -0.1] });
      p.grip('R', { fwd: [0, -1, 0], up: [0.85, 0.3, 0.4], lead: 'fwd' });
      p.fingers('R', 0.8 - 0.12 * beat);
      p.arm('L', { ...REST, shrug: 2, wrist: [-20, 0, 0] });
      p.reach('L', { at: [0.07, -0.2 + 0.003 * b, 0.2], space: 'body', elbow: [1, -0.8, -0.1], roll: 60 });
      p.fingers('L', 0.3);
    },
  },

  Shout: {
    label: 'Shout',
    group: 'Feel',
    duration: 2.6,
    loop: false,
    fn: (() => {
      // a breath in that lifts the chest, then the whole body goes forward behind the voice, a hand cupped at the mouth
      const k = curve([[0, 0], [0.5, -0.3], [0.86, 1.06], [1.05, 1], [1.8, 0.94], [2.6, 0]]);
      const up = curve([[0, 0], [0.3, 0], [0.74, 1], [1.85, 1], [2.6, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t), lead = k(t + 0.07), h = clamp(up(t), 0, 1), c = clamp(v, 0, 1);
        p.hips(0, -0.02 - 0.02 * c, 0.05 * lead, 5 * lead, 0, 0);
        weigh(p, 0.2 * lead);
        p.spine(10 * v, 0, 0);
        p.head(-13 * v, 0, 0);
        p.arm('R', { ...REST, shrug: 8 * h, wrist: [-20 * h, 0, 0] });
        p.reach('R', { at: [0.085, 0.215, 0.19 + 0.05 * c], space: 'body', elbow: [1, -0.45, 0], roll: 20, mix: h });
        p.fingers('R', lerp(0.45, 0.16, h));
        p.arm('L', mixArm(REST, { raise: -58, swing: -24, elbow: 34, twist: -6 }, c));
        p.fingers('L', lerp(0.45, 0.9, c));
        p.foot('L', { x: 0.08, z: 0.06, yaw: 14 });
        p.foot('R', { x: -0.08, z: -0.06, yaw: 16 });
      };
    })(),
  },

  Whisper: {
    label: 'Whisper',
    group: 'Talk',
    duration: 3.4,
    loop: false,
    fn: (() => {
      // a look round, then over to somebody at the left side: the hips stay, the chest and the head lean across, and
      // the right hand comes up flat beside the mouth to keep the words in
      const k = curve([[0, 0], [0.5, 0], [1.05, 1.04], [1.25, 1], [2.6, 1], [3.4, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = clamp(k(t), 0, 1), lead = clamp(k(t + 0.08), 0, 1), round = pulse(t, 0.05, 0.22, 0.38, 0.55), say = sin(t * 9) * v;
        p.hips(0.035 * lead, -0.02 - 0.015 * lead, 0, 1, -4 * lead, -2 * lead);
        weigh(p, 0.5 * lead);
        p.spine(5 * v, -6 * v, -9 * v);
        p.head(6 * v + 1.2 * say, 26 * round - 22 * v, -8 * v);
        p.arm('R', { ...REST, shrug: 6 * v, wrist: [-16 * v, 0, 0] });
        p.reach('R', { at: [0.06 - 0.02 * v, 0.25, 0.15], space: 'body', elbow: [1, -0.7, 0], roll: 30, mix: clamp(k(t - 0.05), 0, 1) });
        p.fingers('R', lerp(0.45, 0.08, v));
        p.arm('L', mixArm(REST, { raise: -64, swing: -6, elbow: 26, twist: -4 }, v));
        p.foot('L', { x: 0.08, z: 0.02, yaw: 16 });
        p.foot('R', { x: -0.08, z: -0.02, yaw: 12 });
      };
    })(),
  },

  Count: {
    label: 'Count them',
    group: 'Talk',
    duration: 3.6,
    loop: false,
    fn: (() => {
      // a finger out over a row of things ahead, dipped at each of four from the right to the left, the head and the
      // lips going with it; then the hand drops with the sum
      const up = curve([[0, 0], [0.45, 1], [2.9, 1], [3.6, 0]]);
      const along = curve([[0, 0], [0.6, 0], [0.9, 0.33], [1.2, 0.33], [1.5, 0.67], [1.8, 0.67], [2.1, 1], [3.6, 1]]);
      const dip = (t: number) => pulse(t, 0.48, 0.58, 0.62, 0.78) + pulse(t, 1.08, 1.18, 1.22, 1.38) + pulse(t, 1.68, 1.78, 1.82, 1.98) + pulse(t, 2.28, 2.38, 2.42, 2.6);
      return (p: Pose, t: number) => {
        stand(p);
        const k = clamp(up(t), 0, 1), b = clamp(up(t + 0.06), 0, 1), a = along(t), d = dip(t);
        p.hips(0, -0.02, 0.02 * b, 2 * b, 3 * b + 3 * a * b, 0);
        weigh(p, 0.2 * b);
        p.spine(3 * b, 4 * b + 5 * a * b, 0);
        p.head(2 * k + 5 * d, (-12 + 22 * a) * k, 0);
        p.arm('R', { ...REST, shrug: 4 * k, wrist: [-8 * d, 0, 0] });
        p.reach('R', { at: [0.2 - 0.24 * a, 0.1 - 0.035 * d, 0.46], space: 'body', elbow: [0.6, -1, 0], mix: k });
        p.fingers('R', lerp(0.45, 1, k), lerp(0.45, 0, k));
        p.arm('L', mixArm(REST, { raise: -52, swing: -12, elbow: 74, twist: 30 }, b));
        p.fingers('L', lerp(0.45, 0.7, b));
        p.foot('L', { x: 0.07, z: 0.04, yaw: 14 });
        p.foot('R', { x: -0.07, z: -0.03, yaw: 14 });
      };
    })(),
  },

  Curtsy: {
    label: 'Curtsy',
    group: 'Talk',
    duration: 2.8,
    loop: false,
    fn: (() => {
      // the right foot goes back behind the left on its toe, both knees give, the hands hold the skirt out at the
      // sides and the head dips; up again as lightly
      const k = curve([[0, 0], [0.5, 0], [1.1, 1.05], [1.3, 1], [1.7, 1], [2.3, -0.04], [2.8, 0]]);
      const hold = curve([[0, 0], [0.5, 1], [2.1, 1], [2.8, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t), d = clamp(v, 0, 1), o = clamp(hold(t), 0, 1);
        const back = smoothstep(0.3, 0.62, t) * (1 - smoothstep(2.15, 2.5, t));
        p.hips(0.03 * back, -0.02 - 0.13 * d, -0.03 * d, 4 * d, 0, 0);
        weigh(p, 1.3 * (pulse(t, 0.12, 0.3, 0.6, 0.8) + pulse(t, 2.0, 2.15, 2.5, 2.68)) + 0.5 * back);
        p.spine(7 * d, 0, 0);
        p.head(16 * d, 0, 3 * d);
        for (const side of ['L', 'R'] as const) {
          p.arm(side, mixArm(REST, { raise: -52, swing: -4, elbow: 26, twist: -30, wrist: [-14, 0, 0] }, o));
          p.fingers(side, lerp(0.45, 0.8, o));
        }
        p.foot('L', { x: 0.06, z: 0.03, yaw: 18 });
        p.foot('R', { x: -0.06 + 0.1 * back, z: -0.24 * back, y: 0.16 * back * (1 - back), yaw: 24 + 8 * back, pitch: 38 * back });
      };
    })(),
  },

  Whistle: {
    label: 'Whistle',
    group: 'Talk',
    duration: 2.4,
    loop: false,
    fn: (() => {
      // two fingers to the lips, a breath that lifts the chest, and the whole body pushes the note out
      const up = curve([[0, 0], [0.5, 1], [1.7, 1], [2.4, 0]]);
      const blow = curve([[0, 0], [0.5, -0.3], [0.8, 1.05], [0.95, 1], [1.55, 0.9], [2.0, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const k = clamp(up(t), 0, 1), v = blow(t), lead = blow(t + 0.06), c = clamp(v, 0, 1);
        p.hips(0, -0.02 - 0.015 * c, 0.03 * lead, 3 * lead, 0, 0);
        weigh(p, 0.2 * lead);
        p.spine(7 * v, 0, 0);
        p.head(-9 * v, 0, 0);
        p.arm('R', { ...REST, shrug: 8 * k, wrist: [-24 * k, 0, 0] });
        p.reach('R', { at: [0.03, 0.228, 0.185 + 0.03 * c], space: 'body', elbow: [1, -0.5, 0], roll: -20, mix: k });
        p.fingers('R', lerp(0.45, 0.85, k), lerp(0.45, 0.3, k), lerp(0.4, 0.5, k));
        p.arm('L', mixArm(REST, { raise: -62, swing: -16, elbow: 28, twist: -6 }, c));
        p.foot('L', { x: 0.08, z: 0.04, yaw: 14 });
        p.foot('R', { x: -0.08, z: -0.04, yaw: 16 });
      };
    })(),
  },

  Attention: {
    label: 'Stand to attention',
    group: 'Basics',
    duration: 5,
    loop: true,
    fn: (p, _t, u) => {
      // heels together, the arms straight down the seams, the chest up and the chin in; only the breath moves it
      stand(p);
      const b = sin(u * TAU * 2), s = sin(u * TAU);
      p.hips(0.002 * s, 0.004, 0.005, -1, 0, 0);
      p.spine(-4 - 0.8 * b, 0, 0.3 * s);
      p.head(3 + 0.4 * b, 0, 0);
      for (const side of ['L', 'R'] as const) {
        p.arm(side, { raise: -82, swing: -2, elbow: 5, twist: -8, shrug: -2 + 0.6 * b, wrist: [0, 0, 0] });
        p.fingers(side, 0.5);
      }
      p.foot('L', { x: 0.035, z: 0, yaw: 22 });
      p.foot('R', { x: -0.035, z: 0, yaw: 22 });
    },
  },

  Faint: {
    label: 'Faint',
    group: 'Feel',
    duration: 3.4,
    loop: false,
    holds: true,
    fn: (() => {
      const fall = curve([[0, 0], [1.2, 0], [1.5, 0.07], [2.0, 0.55], [2.32, 0.97], [2.46, 1.02], [2.66, 1], [3.4, 1]]);
      const buckle = curve([[0, 0], [1.15, 0], [1.6, 1], [2.1, 0.6], [2.5, 0], [3.4, 0]]);
      const brow = curve([[0, 0], [0.2, 0], [0.7, 1], [1.15, 1], [1.5, 0], [3.4, 0]]);
      const LAID: ArmPose = { raise: -46, swing: -14, elbow: 22, twist: 34 };
      const LOOSE: ArmPose = { raise: -58, swing: 16, elbow: 38, twist: 10 };
      return (p: Pose, t: number) => {
        const k = clamp(fall(t), 0, 1.02), bk = buckle(t), up = clamp(brow(t), 0, 1);
        const lie = smoothstep(0.3, 1, k);
        // the swaying before it: round and wider until the knees go
        const sway = smoothstep(0.2, 1.2, t) * (1 - smoothstep(1.2, 1.7, t));
        const sx = sway * sin(t * 3.6), sz = sway * cos(t * 3.6);
        // a hand to the brow, the eyes go up, the body sways, and then nothing holds it: the knees fold, it sinks and goes over on its back
        p.hips(0.025 * sx + 0.02 * bk, -0.03 * up - 0.97 * k - 0.16 * bk * (1 - k), 0.015 * sz - 0.5 * k, -88 * Math.pow(Math.min(k, 1), 1.3) + 14 * bk * (1 - k) - 2 * sz, 0, 2.5 * sx);
        p.spine(-4 * up * (1 - k) - 10 * bk * (1 - k), 0, -3 * sx);
        p.head(-14 * up * (1 - lie) - 10 * bk * (1 - k) + 20 * pulse(t, 2.1, 2.28, 2.36, 2.5) + 6 * settle(t - 2.4, 2.5, 6), -30 * lie, 6 * sx * (1 - lie));
        const armL = mixArm(mixArm(REST, LOOSE, clamp(bk * 1.3, 0, 1)), LAID, smoothstep(0.6, 1, clamp(fall(t - 0.1), 0, 1)));
        const armR = mixArm(mixArm(REST, LOOSE, clamp(bk * 1.3, 0, 1)), LAID, smoothstep(0.6, 1, clamp(fall(t - 0.2), 0, 1)));
        p.arm('L', armL);
        p.arm('R', { ...armR, raise: (armR.raise ?? 0) + 16 * lie, elbow: (armR.elbow ?? 0) + 50 * lie });
        p.reach('R', { at: [0.02, 0.105, 0.085], space: 'mouth', elbow: [0.9, -0.5, 0.2], roll: 60, mix: up });
        p.fingers('both', 0.3);
        // the legs fall to the right as they go
        p.foot('L', { x: lerp(0.06, -0.02, lie), z: lerp(0.02, 0.6, lie), pitch: lerp(0, -60, lie), yaw: lerp(14, -10, lie) });
        p.foot('R', { x: lerp(-0.06, -0.2, lie), z: lerp(-0.02, 0.46, lie), pitch: lerp(0, -40, lie), yaw: lerp(14, 52, lie) });
      };
    })(),
  },

  Sneeze: {
    label: 'Sneeze',
    group: 'Feel',
    duration: 2.6,
    loop: false,
    fn: (() => {
      // it gathers: the head goes back in two catches of breath and the hand comes up; then the whole body snaps
      // forward into the crook of the hand, and comes up slowly, blinking
      const back = curve([[0, 0], [0.35, 0.45], [0.5, 0.4], [0.85, 1], [0.95, 1], [1.17, -1.0], [1.36, -0.86], [2.0, -0.15], [2.6, 0]]);
      const up = curve([[0, 0], [0.3, 0], [0.9, 1], [1.5, 1], [2.3, 0], [2.6, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = back(t), lead = back(t + 0.04), k = clamp(up(t), 0, 1), dn = clamp(-v, 0, 1.2), bk = clamp(v, 0, 1);
        p.hips(0, -0.02 - 0.04 * dn, -0.012 * bk + 0.018 * dn, 6 * clamp(-lead, 0, 1.2) - 2 * clamp(lead, 0, 1), 0, 0);
        weigh(p, 0.15 * dn);
        p.spine(-7 * bk + 22 * dn, 0, 0);
        p.head(-16 * bk + 18 * dn, 0, 0);
        p.arm('R', { ...REST, shrug: 10 * k, wrist: [-20 * k, 0, 0] });
        p.reach('R', { at: [0.03, 0.2 - 0.07 * dn, 0.2 + 0.1 * dn], space: 'body', elbow: [1, -0.5, 0], roll: 10, mix: k });
        p.fingers('R', lerp(0.45, 0.2, k));
        p.arm('L', mixArm(REST, { raise: -58, swing: -8, elbow: 50, twist: -4 }, Math.max(0.6 * bk, dn)));
        p.foot('L', { x: 0.08, z: 0.03, yaw: 14 });
        p.foot('R', { x: -0.08, z: -0.03, yaw: 14 });
      };
    })(),
  },

  Cough: {
    label: 'Cough',
    group: 'Feel',
    duration: 2.8,
    loop: false,
    fn: (() => {
      // a fist to the mouth, the head turned a little away, and the chest jerks into it three times, each smaller
      const up = curve([[0, 0], [0.4, 1], [1.9, 1], [2.8, 0]]);
      const hack = (t: number) => pulse(t, 0.5, 0.58, 0.64, 0.86) + 0.8 * pulse(t, 0.95, 1.03, 1.09, 1.3) + 0.55 * pulse(t, 1.45, 1.53, 1.59, 1.85);
      return (p: Pose, t: number) => {
        stand(p);
        const k = clamp(up(t), 0, 1), h = hack(t), lead = hack(t + 0.04);
        p.hips(0, -0.02 - 0.02 * h, 0.012 * lead, 2 * k + 3 * lead, -3 * k, 0);
        weigh(p, 0.1 * k);
        p.spine(6 * k + 9 * h, -5 * k, 0);
        p.head(8 * k + 7 * h, -12 * k, 0);
        p.arm('R', { ...REST, shrug: 7 * k + 4 * h, wrist: [-16 * k, 0, 0] });
        p.reach('R', { at: [0.0, 0.185 - 0.02 * h, 0.2 + 0.03 * h], space: 'body', elbow: [1, -0.6, 0], roll: -40, mix: k });
        p.fingers('R', lerp(0.45, 0.95, k));
        p.arm('L', mixArm(REST, { raise: -60, swing: -4, elbow: 60, twist: 20 }, 0.7 * k));
        p.foot('L', { x: 0.08, z: 0.03, yaw: 14 });
        p.foot('R', { x: -0.08, z: -0.03, yaw: 14 });
      };
    })(),
  },

  BowDeep: {
    label: 'Bow deep',
    group: 'Talk',
    duration: 3.6,
    loop: false,
    fn: (() => {
      // a formal bow: heels together, the back goes down flat from the hips with the seat going back under it, the hands
      // slide down the front of the thighs; it is held, and comes up slower than it went down
      const k = curve([[0, 0], [0.3, -0.05], [1.05, 1.03], [1.25, 1], [2.2, 1], [3.1, -0.03], [3.6, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const b = k(t), d = clamp(b, 0, 1), lead = clamp(k(t + 0.09), -0.1, 1.05);
        p.hips(0, -0.015 - 0.012 * d, -0.14 * lead, 24 * lead, 0, 0);
        p.spine(40 * b, 0, 0);
        p.head(6 * d - 6 * Math.min(0, b), 0, 0);
        for (const side of ['L', 'R'] as const) {
          p.arm(side, { raise: lerp(-68, -78, d), swing: lerp(-5, 58, d), elbow: lerp(30, 6, d), twist: lerp(-8, 10, d) });
          p.fingers(side, lerp(0.42, 0.12, d));
        }
        p.foot('L', { x: 0.045, z: 0, yaw: 10 });
        p.foot('R', { x: -0.045, z: 0, yaw: 10 });
      };
    })(),
  },

  HandOnHeart: {
    label: 'Hand on the heart',
    group: 'Talk',
    duration: 3,
    loop: false,
    fn: (() => {
      // the right palm goes flat to the left of the breast, and the head and the chest bow a little over it: thanks, a
      // promise, a greeting to somebody honoured
      const up = curve([[0, 0], [0.55, 1], [2.25, 1], [3, 0]]);
      const bow = curve([[0, 0], [0.5, 0], [1.05, 1.05], [1.25, 1], [1.8, 1], [2.4, 0], [3, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const h = clamp(up(t), 0, 1), b = bow(t), lead = bow(t + 0.07);
        p.hips(0, -0.02 - 0.006 * b, -0.03 * lead, 4 * lead, 0, 0);
        p.spine(11 * b, 0, 0);
        p.head(13 * bow(t - 0.05), 0, 0);
        p.arm('R', { ...REST, shrug: 3 * h });
        p.reach('R', { at: [-0.03, 0.07, 0.105], space: 'body', elbow: [1, -0.8, 0.1], roll: -20, mix: h });
        p.fingers('R', lerp(0.45, 0.06, h));
        p.arm('L', mixArm(REST, { raise: -70, swing: -8, elbow: 22, twist: -6 }, h));
      };
    })(),
  },

  FistSalute: {
    label: 'Fist to the chest',
    group: 'Talk',
    duration: 2.4,
    loop: false,
    fn: (() => {
      // the heels come together and the back straightens; the right fist comes up and across and lands on the left of the
      // chest, which gives a little under it; held with the chin up, and down again
      const up = curve([[0, 0], [0.18, 0.05], [0.5, 1], [1.6, 1], [2.4, 0]]);
      const tall = curve([[0, 0], [0.35, 1], [1.7, 1], [2.4, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const h = clamp(up(t), 0, 1), s = tall(t), thump = 0.012 * settle(t - 0.5, 2.6, 7);
        p.hips(0, -0.02 + 0.012 * s, -0.004 * s - thump, -1.5 * s, 0, 0);
        p.spine(-4 * s + 60 * thump, 0, 0);
        p.head(-5 * s + 3 * pulse(t, 0.4, 0.5, 0.56, 0.8), 0, 0);
        p.arm('R', { ...REST, shrug: 4 * h });
        p.reach('R', { at: [-0.05, 0.075, 0.112 + 0.05 * (1 - h) - thump], space: 'body', elbow: [1, -0.25, 0.1], roll: -35, mix: h });
        p.fingers('R', lerp(0.45, 1, clamp(up(t + 0.2), 0, 1)));
        p.arm('L', mixArm(REST, { raise: -80, swing: 0, elbow: 8, twist: 0 }, s));
        p.fingers('L', lerp(0.45, 0.8, s));
      };
    })(),
  },

  CountFingers: {
    label: 'Count on the fingers',
    group: 'Talk',
    duration: 4.4,
    loop: false,
    fn: (() => {
      // the left hand comes up open before the chest; the right forefinger goes to its fingers one after the other, four
      // of them, the head nodding each off and the lips going with it; then a look up with the sum and the hands down
      const up = curve([[0, 0], [0.55, 1], [3.5, 1], [4.4, 0]]);
      const along = curve([[0, 0], [0.7, 0], [1.0, 0.33], [1.4, 0.33], [1.7, 0.67], [2.1, 0.67], [2.4, 1], [4.4, 1]]);
      const dip = (t: number) => pulse(t, 0.55, 0.68, 0.72, 0.9) + pulse(t, 1.25, 1.38, 1.42, 1.6) + pulse(t, 1.95, 2.08, 2.12, 2.3) + pulse(t, 2.65, 2.78, 2.82, 3.0);
      return (p: Pose, t: number) => {
        stand(p);
        const k = clamp(up(t), 0, 1), b = clamp(up(t + 0.08), 0, 1), a = along(t), d = dip(t), sum = pulse(t, 3.0, 3.3, 3.6, 4.1);
        p.hips(0, -0.02, 0.01 * b, 1.5 * b, 2 * b, 0);
        weigh(p, 0.2 * b);
        p.spine(4 * b - 3 * sum, 3 * b, 0);
        p.head((14 + 3 * d) * k * (1 - sum) - 4 * sum, 6 * k * (1 - sum), 0);
        p.arm('L', { ...REST, shrug: 3 * k });
        p.reach('L', { at: [0.13, -0.02, 0.25], space: 'body', elbow: [0.7, -1, -0.2], roll: 80, mix: k });
        p.fingers('L', lerp(0.45, 0.04, k), null, lerp(0.3, 0, k));
        p.arm('R', { ...REST, shrug: 3 * k, wrist: [-10 * d, 0, 0] });
        p.reach('R', { at: [0.15 - 0.06 * a, 0.075 - 0.035 * d, 0.29], space: 'body', elbow: [1, -0.4, 0], roll: -40, mix: k });
        p.fingers('R', lerp(0.45, 1, k), lerp(0.45, 0, k));
      };
    })(),
  },

  Peek: {
    label: 'Peek round a corner',
    group: 'Act',
    duration: 4,
    loop: false,
    fn: (() => {
      // behind the edge of a wall on the right: a hand comes up to it, the weight goes onto the near foot and the head and
      // a shoulder go out past the edge, slowly; a look one way, a look the other, and back in quicker than out
      const out = curve([[0, 0], [0.3, 0], [1.3, 1], [2.9, 1], [3.5, -0.04], [4, 0]]);
      const hand = curve([[0, 0], [0.6, 1], [3.2, 1], [4, 0]]);
      const look = curve([[0, 0], [1.3, 0], [1.75, 1], [2.25, 1], [2.7, -0.6], [3.0, 0], [4, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const o = out(t), lead = out(t + 0.1), h = clamp(hand(t), 0, 1), l = look(t);
        // (the character's right is -x: the hips go that way first, and the chest leans out over them)
        p.hips(-0.075 * lead, -0.03 - 0.03 * clamp(o, 0, 1), 0.02 * o, 3 * o, 0, 5 * lead);
        weigh(p, -0.85 * clamp(lead, 0, 1));
        p.spine(7 * o, 0, 12 * o);
        p.head(-2 * o, -16 * l, 8 * o);
        p.arm('R', { ...REST, shrug: 5 * h });
        p.reach('R', { at: [0.36, 0.2, 0.25], space: 'body', elbow: [0.8, -1, 0], roll: -10, mix: h });
        p.fingers('R', lerp(0.45, 0.2, h));
        p.arm('L', mixArm(REST, { raise: -62, swing: -14, elbow: 44, twist: -4 }, clamp(o, 0, 1)));
        p.fingers('L', lerp(0.45, 0.7, clamp(o, 0, 1)));
        p.foot('L', { x: 0.09, z: -0.02, yaw: 8 });
        p.foot('R', { x: -0.09, z: 0.04, yaw: 20 });
      };
    })(),
  },

  OpenDoor: {
    label: 'Open a door',
    group: 'Act',
    duration: 2.6,
    loop: false,
    fn: (() => {
      // the hand goes out to a handle at the height of the hip, presses it down, and the door is pushed away with the
      // weight of the body behind the arm; the hand lets go as it swings, and the body comes back upright
      const to = curve([[0, 0], [0.5, 1], [1.75, 1], [2.3, 0], [2.6, 0]]);
      const push = curve([[0, 0], [0.8, 0], [1.3, 1.05], [1.5, 1], [1.75, 1], [2.3, 0], [2.6, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const k = clamp(to(t), 0, 1), s = push(t), lead = push(t + 0.08), turn = pulse(t, 0.52, 0.68, 1.2, 1.5);
        p.hips(0, -0.025 - 0.01 * k, 0.03 * k + 0.07 * lead, 3 * k + 4 * lead, 6 * k, 0);
        weigh(p, 0.3 * k);
        p.spine(5 * k + 5 * s, 8 * k + 4 * s, 0);
        p.head(6 * k - 8 * s, -6 * k, 0);
        p.arm('R', { ...REST, shrug: 3 * k, wrist: [18 * turn, 0, 0] });
        p.reach('R', { at: [0.1, -0.2 - 0.025 * turn, 0.36 + 0.16 * s], space: 'body', elbow: [0.6, -1, 0], roll: -70, mix: k });
        p.fingers('R', lerp(0.45, 0.85, smoothstep(0.3, 0.5, t) * (1 - smoothstep(1.7, 1.85, t))));
        p.arm('L', mixArm(REST, { raise: -64, swing: -16, elbow: 34, twist: -6 }, k));
        p.foot('L', { x: 0.07, z: 0.07, yaw: 10 });
        p.foot('R', { x: -0.07, z: -0.06, yaw: 16 });
      };
    })(),
  },

  Text: {
    label: 'Write a message on a phone',
    group: 'Talk',
    duration: 4,
    loop: true,
    fn: (p, _t, u) => {
      // a phone on the fingers before the chest and the head down over it: the thumb goes in a burst, stops while what
      // came back is read, and goes again; the weight is on one leg, as it is for anybody who is somewhere else
      stand(p);
      const b = sin(u * TAU), tap = Math.max(0, sin(u * TAU * 10)) * pulse(u, 0.04, 0.1, 0.5, 0.56), read = pulse(u, 0.58, 0.68, 0.9, 0.98);
      weigh(p, 0.4);
      p.hips(0.004 * b, -0.02, 0, 0, 0, 0);
      p.spine(6 + 0.6 * b, 0, 0);
      p.head(27 - 4 * read, -4, 2 * b);
      p.arm('R', { ...REST, shrug: 2, wrist: [-14, 0, 0] });
      p.reach('R', { at: [0.03, 0.06, 0.27], elbow: [0.5, -1, 0], roll: 78 });
      p.fingers('R', 0.3, 0.26, 0.25 + 0.35 * tap);
      p.arm('L', { ...REST, raise: -66, elbow: 34 });
    },
  },

  Umbrella: {
    label: 'Under an umbrella',
    group: 'Act',
    duration: 5,
    loop: true,
    fn: (p, _t, u) => {
      // the handle in the right fist before the chest, the shaft leant in over the shoulder so that the canopy is over
      // the head; a look out from under it at the sky, and the canopy tipped a little to the weather
      stand(p);
      const a = sin(u * TAU), b = sin(u * TAU * 2), out = pulse(u, 0.5, 0.62, 0.78, 0.92);
      weigh(p, -0.2 * a);
      p.spine(1 + 0.6 * b, 2 * a, 0);
      p.head(-2 - 9 * out, 5 * a + 10 * out, 0);
      p.arm('R', { ...REST, shrug: 3 });
      const lean: V3 = [0.15 + 0.02 * a, 1, -0.13 + 0.03 * out];
      p.reach('R', { at: [0.1, -0.07 + 0.005 * b, 0.25], space: 'body', point: 'grip', along: [-lean[0], lean[1], lean[2]], elbow: [0.4, -1, -0.1] });
      p.grip('R', { up: lean, fwd: [0, 0.13, 1] });
      p.fingers('R', 1);
    },
  },

  Guard: {
    label: 'Guard',
    group: 'Fight',
    duration: 2,
    loop: true,
    fn: (p, _t, u) => {
      // light on the feet: the knees give and come back without a jolt at either end, the fists ride it, and the weight rocks between the feet
      const b = sin(u * TAU * 2);
      const bounce = 0.5 - 0.5 * cos(u * TAU * 4);
      guardArmed(p, b, bounce);
      p.hipsOffset.z += 0.012 * sin(u * TAU);
      p.hipsOffset.x += 0.004 * (1 - cos(u * TAU));
      p.q.Chest.multiply(rz(1.2 * sin(u * TAU * 2)));
    },
  },

  Punch: {
    label: 'Punch',
    group: 'Fight',
    duration: 0.8,
    loop: false,
    fn: (() => {
      // a dip back, the rear hand driven straight through from the hip and the back foot, held, and back to guard
      const k = curve([[0, 0], [0.14, -0.25], [0.26, 1.1], [0.36, 1], [0.48, 0.9], [0.8, 0]]);
      // the hips turn first and carry the weight forward, the shoulders a frame after, the fist last
      const body = curve([[0, 0], [0.1, -0.22], [0.24, 1.04], [0.36, 1], [0.5, 0.88], [0.8, 0]]);
      return (p: Pose, t: number) => {
        const v = k(t);
        const c = clamp(v, 0, 1);
        const h = body(t), hc = clamp(h, 0, 1), sh = body(t - 0.02);
        guard(p, 0, 0);
        p.hips(0, -0.1 - 0.03 * hc, 0.05 * h, 6 + 4 * hc, -28 + 44 * h, 0);
        p.spine(10, -10 + 30 * sh, 0);
        p.head(4, 34 - (44 * h + 30 * sh) * 0.9, 0);
        p.arm('R', { ...REST, shrug: 6 + 6 * c });
        p.reach('R', { at: mix3(GUARD_R, [0.03, 0.14, 0.78], c), space: 'body', elbow: [0.4, -1, 0], roll: -80 * c });
        p.reach('L', { at: mix3(GUARD_L, [0.1, 0.12, 0.16], c), space: 'body', elbow: [0.3, -1, 0] });
        p.foot('R', { x: -0.06, z: -0.24, yaw: 50 - 28 * c, pitch: 16 + 22 * c });
      };
    })(),
  },

  Kick: {
    label: 'Kick',
    group: 'Fight',
    duration: 1,
    loop: false,
    fn: (() => {
      const up = curve([[0, 0], [0.07, 0], [0.24, 1], [0.62, 1], [0.86, 0], [1, 0]]); // knee brought up
      const over = curve([[0, 0], [0.16, 1], [0.7, 1], [1, 0]]); // the weight is on the other leg before the foot leaves, and stays until it is back
      const ext = curve([[0, 0], [0.26, 0], [0.38, 1.05], [0.46, 1], [0.58, 0.15], [1, 0]]); // and the foot snapped out
      return (p: Pose, t: number) => {
        stand(p);
        const k = up(t);
        const e = ext(t);
        const w = over(t);
        // weight over the standing leg, leaning away from the kick; the hips go into it and the knee of the standing leg gives as it lands
        p.hips(0.08 * w, -0.03 - 0.02 * w - 0.02 * e, -0.07 * e, -9 * e - 2 * k, 6 * w + 8 * e, -4 * w);
        p.spine(-10 * e + 6 * k * (1 - e), -10 * e, 3 * w);
        p.head(9 * e, 0, 0);
        p.arm('L', mixArm(REST, { raise: -40, swing: 26 + 10 * e, elbow: 100, twist: 30 }, w));
        p.arm('R', mixArm(REST, { raise: -46, swing: -30 * e + 14, elbow: 96 - 30 * e, twist: 30 }, over(t - 0.03)));
        p.fingers('both', lerp(0.45, 1, w));
        p.foot('L', { x: 0.06, z: 0.02, yaw: 18 });
        p.foot('R', { x: -0.06, z: -0.02 + 0.25 * k + 0.6 * e, y: 0.44 * k + 0.13 * e, pitch: 34 * k * (1 - e) - 8 * e, yaw: 14 });
      };
    })(),
  },

  Block: {
    label: 'Block',
    group: 'Fight',
    duration: 1.6,
    loop: true,
    fn: (p, _t, u) => {
      const b = sin(u * TAU * 2);
      // braced behind crossed forearms, chin tucked
      p.hips(0, -0.14 - 0.006 * b, -0.05, 8, -14, 0);
      p.spine(14 + 1.2 * b, -6, 0);
      p.head(12 - 0.8 * b, 20, 0);
      p.arm('L', { ...REST, shrug: 10 + 1.5 * b });
      p.arm('R', { ...REST, shrug: 12 + 1.5 * b });
      p.reach('L', { at: [-0.04, 0.31 + 0.004 * b, 0.27], space: 'body', elbow: [0.5, -1, 0.1] });
      p.reach('R', { at: [-0.04, 0.26 + 0.004 * b, 0.31], space: 'body', elbow: [0.5, -1, 0.1] });
      p.fingers('both', 1);
      p.foot('L', { x: 0.06, z: 0.16, yaw: 6 });
      p.foot('R', { x: -0.08, z: -0.2, yaw: 44, pitch: 10 });
    },
  },

  Hit: {
    label: 'Hit',
    group: 'Fight',
    duration: 0.7,
    loop: false,
    fn: (() => {
      // the chest takes it and is gone at once; the hips are dragged after, and are back over the front foot before the other steps in
      const k = curve([[0, 0], [0.09, 1.15], [0.2, 1], [0.34, 0.75], [0.7, 0]]);
      const hip = curve([[0, 0], [0.14, 1.08], [0.24, 1], [0.34, 0.7], [0.5, 0.12], [0.7, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t), h = hip(t);
        const c = clamp(v, 0, 1);
        const [back, up] = stepped(t, 0, 0.15, 0.06), [home, up2] = stepped(t, 0.46, 0.67, 0.05);
        // knocked back and round by a blow to the shoulder, a foot thrown out behind to stay up
        p.hips(0.03 * h + 0.075 * pulse(t, 0.34, 0.47, 0.6, 0.7), -0.03 - 0.05 * clamp(h, 0, 1), -0.12 * h, -10 * h, 16 * h, 4 * h);
        p.spine(-18 * v, 22 * v, 6 * v);
        p.head(-16 * k(t - 0.04) + 10 * pulse(t, 0, 0.05, 0.06, 0.16), 20 * k(t - 0.04), 8 * v);
        // the arms are left behind by the trunk and come after it, the one on the side that was hit first
        p.arm('L', mixArm(REST, { raise: -42, swing: 4, elbow: 54, twist: 10 }, clamp(k(t - 0.03), 0, 1)));
        p.arm('R', mixArm(REST, { raise: -44, swing: -30, elbow: 70, twist: 0 }, clamp(k(t - 0.06), 0, 1)));
        p.fingers('both', lerp(0.45, 0.15, c));
        p.foot('R', { x: -0.07, z: -0.02 - 0.22 * (back - home), y: up + up2, yaw: 24 });
      };
    })(),
  },

  HitHead: {
    label: 'Hit: head',
    group: 'Fight',
    duration: 0.75,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.07, 1.2], [0.16, 1], [0.32, 0.7], [0.75, 0]]);
      // the head goes first, the chest is pulled after it, the hips last; they are back over the front foot before the other steps in
      const hip = curve([[0, 0], [0.16, 1.06], [0.26, 1], [0.36, 0.7], [0.52, 0.12], [0.75, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t), tr = k(t - 0.04), h = hip(t);
        const c = clamp(tr, 0, 1);
        const [back, up] = stepped(t, 0.02, 0.18, 0.05), [home, up2] = stepped(t, 0.5, 0.71, 0.04);
        // the head thrown back and round by a blow to the jaw, the trunk after it and a foot back to stay up
        p.hips(-0.02 * h - 0.075 * pulse(t, 0.38, 0.51, 0.64, 0.74), -0.03 - 0.03 * clamp(h, 0, 1), -0.07 * h, -5 * h, -8 * h, -3 * h);
        p.spine(-12 * tr, -10 * tr, -4 * tr);
        p.head(-26 * v, -30 * v, -12 * v);
        p.arm('L', mixArm(REST, { raise: -50, swing: -16, elbow: 38, twist: 0 }, clamp(k(t - 0.07), 0, 1)));
        p.arm('R', mixArm(REST, { raise: -44, swing: -28, elbow: 52, twist: 0 }, clamp(k(t - 0.1), 0, 1)));
        p.fingers('both', lerp(0.45, 0.2, c));
        p.foot('L', { x: 0.07, z: 0.02 - 0.18 * (back - home), y: up + up2, yaw: 22 });
      };
    })(),
  },

  HitGut: {
    label: 'Hit: body',
    group: 'Fight',
    duration: 0.95,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.1, 1.15], [0.22, 1], [0.5, 0.85], [0.95, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t), sp = k(t - 0.03);
        const c = clamp(v, 0, 1);
        // folded over a blow to the belly: the hips go back, the knees give, the trunk comes down over it, the head and the hands a moment after
        p.hips(0, -0.03 - 0.08 * c, -0.1 * v, 12 * v, 0, 0);
        p.spine(30 * sp, 3 * sp, 0);
        p.head(12 * k(t - 0.07) - 8 * pulse(t, 0, 0.05, 0.06, 0.18), 0, 3 * sp);
        p.arm('L', { ...REST, shrug: 8 * c }).arm('R', { ...REST, shrug: 10 * c });
        p.reach('R', { at: [0.05, 0.1, 0.17], space: 'hips', elbow: [1, -0.5, -0.2], mix: clamp(k(t - 0.05), 0, 1) });
        p.reach('L', { at: [0.03, 0.06, 0.18], space: 'hips', elbow: [1, -0.5, -0.2], mix: clamp(k(t - 0.09), 0, 1) });
        p.fingers('both', lerp(0.45, 0.3, c));
      };
    })(),
  },

  Stagger: {
    label: 'Stagger',
    group: 'Fight',
    duration: 1.4,
    loop: false,
    fn: (() => {
      // the chest is pushed back at once; the hips are carried after it over two steps, and brought back over two more
      const k = curve([[0, 0], [0.09, 1.15], [0.24, 1], [0.7, 0.6], [1.4, 0]]);
      const hip = curve([[0, 0], [0.2, 0.62], [0.42, 1.05], [0.56, 1], [0.76, 0.86], [1.02, 0.34], [1.3, 0], [1.4, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t), h = hip(t);
        const c = clamp(v, 0, 1);
        // each foot moves only while it is up: right back, left back, then left home and right home, the weight on the other each time
        const [r1, ry1] = stepped(t, 0.02, 0.2, 0.06), [l1, ly1] = stepped(t, 0.24, 0.44, 0.05);
        const [l2, ly2] = stepped(t, 0.72, 0.96, 0.04), [r2, ry2] = stepped(t, 1.04, 1.28, 0.05);
        // shoved in the chest: thrown back onto the heels, the arms out in front for balance, two steps to catch it
        p.hips(-0.11 * pulse(t, 0.12, 0.25, 0.4, 0.5) - 0.07 * pulse(t, 0.58, 0.72, 0.92, 1.02) + 0.07 * pulse(t, 0.96, 1.05, 1.24, 1.36), -0.03 - 0.06 * clamp(h, 0, 1), -0.2 * h, -12 * v, 0, 0);
        p.spine(-16 * v + 10 * pulse(t, 0.3, 0.55, 0.7, 1.0), 0, 0);
        p.head(-8 * k(t - 0.05) + 12 * pulse(t, 0, 0.05, 0.07, 0.2), 0, 0);
        // the arms are left where they were as the chest goes, and come up in front to keep it from going over
        p.arm('L', mixArm(REST, { raise: -26, swing: 34, elbow: 44, twist: 0 }, clamp(k(t - 0.05), 0, 1)));
        p.arm('R', mixArm(REST, { raise: -32, swing: 28, elbow: 52, twist: 0 }, clamp(k(t - 0.08), 0, 1)));
        p.fingers('both', lerp(0.45, 0.1, c));
        p.foot('R', { x: -0.07, z: -0.02 - 0.3 * (r1 - r2), y: ry1 + ry2, yaw: 24 });
        p.foot('L', { x: 0.07, z: 0.02 - 0.2 * (l1 - l2), y: ly1 + ly2, yaw: 18 });
      };
    })(),
  },

  Stumble: {
    label: 'Stumble',
    group: 'Fight',
    duration: 1.4,
    loop: false,
    fn: (() => {
      // struck from behind: the chest is thrown forward, the hips are carried after it over two steps and brought back over two more
      const k = curve([[0, 0], [0.09, 1.15], [0.24, 1], [0.7, 0.6], [1.4, 0]]);
      const hip = curve([[0, 0], [0.2, 0.62], [0.42, 1.05], [0.56, 1], [0.76, 0.86], [1.02, 0.34], [1.3, 0], [1.4, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t), h = hip(t);
        const c = clamp(v, 0, 1);
        // each foot moves only while it is up: right forward, left forward, then left home and right home, the weight on the other each time
        const [r1, ry1] = stepped(t, 0.02, 0.2, 0.06), [l1, ly1] = stepped(t, 0.24, 0.44, 0.05);
        const [l2, ly2] = stepped(t, 0.72, 0.96, 0.04), [r2, ry2] = stepped(t, 1.04, 1.28, 0.05);
        p.hips(-0.11 * pulse(t, 0.12, 0.25, 0.4, 0.5) - 0.07 * pulse(t, 0.58, 0.72, 0.92, 1.02) + 0.07 * pulse(t, 0.96, 1.05, 1.24, 1.36), -0.03 - 0.06 * clamp(h, 0, 1), 0.22 * h, 13 * v, 0, 0);
        p.spine(20 * v - 9 * pulse(t, 0.3, 0.55, 0.7, 1.0), 0, 0);
        // the head is left behind for a moment, then looks at the ground coming up
        p.head(10 * k(t - 0.05) - 14 * pulse(t, 0, 0.05, 0.07, 0.2), 0, 0);
        // the arms go out in front and wide, for whatever is there to fall on
        p.arm('L', mixArm(REST, { raise: -34, swing: 20, elbow: 30, twist: 0 }, clamp(k(t - 0.05), 0, 1)));
        p.arm('R', mixArm(REST, { raise: -42, swing: 14, elbow: 22, twist: 0 }, clamp(k(t - 0.08), 0, 1)));
        p.fingers('both', lerp(0.45, 0.05, c));
        p.foot('R', { x: -0.07, z: -0.02 + 0.34 * (r1 - r2), y: ry1 + ry2, yaw: 24 });
        p.foot('L', { x: 0.07, z: 0.02 + 0.22 * (l1 - l2), y: ly1 + ly2, yaw: 18 });
      };
    })(),
  },

  StaggerSide: {
    label: 'Stagger aside',
    group: 'Fight',
    duration: 1.4,
    loop: false,
    fn: (() => {
      // struck on its right side: thrown to its left (mirrored for the other side), caught with the left foot out wide and the right brought after it
      const k = curve([[0, 0], [0.09, 1.15], [0.24, 1], [0.7, 0.6], [1.4, 0]]);
      const hip = curve([[0, 0], [0.2, 0.62], [0.42, 1.05], [0.56, 1], [0.76, 0.86], [1.02, 0.34], [1.3, 0], [1.4, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t), h = hip(t);
        const c = clamp(v, 0, 1);
        // left out, right after it, then right home and left home: a foot moves only while it is up
        const [l1, ly1] = stepped(t, 0.02, 0.2, 0.06), [r1, ry1] = stepped(t, 0.24, 0.44, 0.05);
        const [r2, ry2] = stepped(t, 0.72, 0.96, 0.04), [l2, ly2] = stepped(t, 1.04, 1.28, 0.05);
        p.hips(0.2 * h + 0.17 * pulse(t, 0.14, 0.25, 0.4, 0.5) + 0.06 * pulse(t, 0.58, 0.72, 0.92, 1.02) - 0.15 * pulse(t, 0.96, 1.05, 1.24, 1.36), -0.03 - 0.05 * clamp(h, 0, 1), 0, 2 * v, 0, -9 * v);
        p.spine(4 * v, 0, -14 * v + 9 * pulse(t, 0.3, 0.55, 0.7, 1.0));
        p.head(0, 0, 9 * k(t - 0.05) - 12 * pulse(t, 0, 0.05, 0.07, 0.2));
        // the arm on the side it is going to is flung out over the ground, the other comes up across
        p.arm('L', mixArm(REST, { raise: 36, swing: 8, elbow: 26, twist: 0 }, clamp(k(t - 0.05), 0, 1)));
        p.arm('R', mixArm(REST, { raise: 22, swing: 12, elbow: 48, twist: 0 }, clamp(k(t - 0.08), 0, 1)));
        p.fingers('both', lerp(0.45, 0.1, c));
        p.foot('L', { x: 0.07 + 0.32 * (l1 - l2), z: 0.02, y: ly1 + ly2, yaw: 22 });
        p.foot('R', { x: -0.07 + 0.2 * (r1 - r2), z: -0.02, y: ry1 + ry2, yaw: 20 });
      };
    })(),
  },

  Shove: {
    label: 'Shove',
    group: 'Fight',
    duration: 1.0,
    loop: false,
    fn: (() => {
      // the hands come up to the chest unhurried; it is the push that is fast
      const k = curve([[0, 0], [0.19, -0.3], [0.3, 1.06], [0.42, 1], [1.0, 0]]);
      // the body starts first and is still going forward as the hands land
      const body = curve([[0, 0], [0.15, -0.3], [0.36, 1.04], [0.5, 1], [1.0, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t), h = body(t);
        const c = clamp(v, 0, 1);
        const on = pulse(t, 0, 0.22, 0.6, 0.95);
        // both palms drawn back to the chest and thrown out, the weight behind them: off the rear foot, which is left on its toes
        p.hips(0, -0.05 - 0.09 * clamp(-h, 0, 1) - 0.02 * clamp(h, 0, 1), 0.12 * h, 12 * h, 4 * h, 0);
        p.spine(14 * h - 5 * pulse(t, 0.26, 0.32, 0.4, 0.6), 0, 0);
        p.head(-10 * c, -4 * h, 0);
        p.arm('L', { ...REST, wrist: [-50 * on, 0, 0], shrug: 6 * on + 5 * c });
        p.arm('R', { ...REST, wrist: [-50 * on, 0, 0], shrug: 6 * on + 7 * c });
        p.reach('L', { at: [0.1, 0.05, 0.22 + 0.29 * k(t - 0.015)], space: 'body', elbow: [0.6, -1, 0], roll: -85, mix: on });
        p.reach('R', { at: [0.1, 0.07, 0.22 + 0.3 * v], space: 'body', elbow: [0.7, -1, 0], roll: -85, mix: on });
        p.foot('R', { x: -0.06, z: -0.02, yaw: 14, pitch: 30 * clamp(h, 0, 1) });
        p.fingers('both', lerp(0.45, 0.05, on));
      };
    })(),
  },

  Tackle: {
    label: 'Tackle',
    group: 'Fight',
    duration: 1.6,
    loop: false,
    fn: (() => {
      // down onto the back foot, and off it with one long step: the shoulder arrives low with all the weight behind it and
      // the arms close round what it has hit; then back up off the front foot, which comes home last
      const drive = curve([[0, 0], [0.2, -0.16], [0.36, 0.3], [0.52, 0.96], [0.68, 1.03], [0.88, 0.94], [1.16, 0.12], [1.6, 0]]);
      const low = curve([[0, 0], [0.2, 0.62], [0.5, 1.03], [0.66, 1], [0.88, 0.86], [1.2, 0.3], [1.6, 0]]);
      // the arms are thrown open on the way in and shut as the shoulder lands
      const wrap = curve([[0, 0], [0.24, 0.25], [0.42, 0.55], [0.54, 1.05], [0.66, 1], [0.92, 1], [1.28, 0.2], [1.6, 0]]);
      const body = late(low, 0.03), neck = late(low, 0.06);
      return (p: Pose, t: number) => {
        stand(p);
        const d = drive(t), dc = clamp(d, 0, 1), l = low(t), w = wrap(t), wc = clamp(w, 0, 1), open = pulse(t, 0.12, 0.28, 0.4, 0.54);
        // the front foot moves only while it is up, and the weight is on the other while it is
        const [out, outY] = stepped(t, 0.24, 0.5, 0.06), [home, homeY] = stepped(t, 1.22, 1.5, 0.05);
        p.hips(-0.05 * pulse(t, 0.06, 0.22, 0.46, 0.58) - 0.05 * pulse(t, 1.1, 1.22, 1.48, 1.58), -0.03 - 0.21 * l, 0.38 * d, 30 * l, 14 * dc, 0);
        p.spine(24 * body(t), 12 * clamp(late(drive, 0.02)(t), 0, 1), 0);
        // the head goes past on the outside, and the eyes stay on where it is going
        p.head(-34 * neck(t) + 6 * settle(t - 0.54, 3, 7), -12 * dc, -8 * dc);
        p.arm('L', { ...REST, shrug: 10 * wc }).arm('R', { ...REST, shrug: 14 * wc });
        p.reach('L', { at: [lerp(0.34, 0.1, wc) + 0.12 * open, -0.07, lerp(0.2, 0.46, wc)], space: 'body', elbow: [1, -0.5, 0], roll: -40, mix: clamp(w / 0.25, 0, 1) });
        p.reach('R', { at: [lerp(0.34, 0.08, wc) + 0.12 * open, -0.12, lerp(0.22, 0.5, wc)], space: 'body', elbow: [1, -0.5, 0], roll: -40, mix: clamp(late(wrap, 0.02)(t) / 0.25, 0, 1) });
        p.fingers('both', lerp(0.45, 0.2, open) + 0.3 * wc * (1 - open));
        p.foot('L', { x: 0.08, z: 0.02 + 0.6 * (out - home), y: outY + homeY, yaw: 8 });
        p.foot('R', { x: -0.08, z: -0.04, yaw: 30, pitch: 38 * clamp(d, 0, 1) });
      };
    })(),
  },

  Duck: {
    label: 'Duck',
    group: 'Fight',
    duration: 0.9,
    loop: false,
    fn: (() => {
      const up = curve([[0, 1], [0.52, 1], [0.66, 0.8], [0.84, 0.1], [0.9, 0]]);
      // the head and the shoulders are pulled in at once; the body can only fall after them
      const tuck = curve([[0, 0], [0.12, 1], [0.5, 1], [0.9, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const c = dropped(t, 0.3) * up(t), tk = tuck(t);
        // dropped under a high blow, the legs let go and the fall caught low, fists up, eyes still on whoever threw it
        p.hips(0, -0.03 - 0.46 * c - 0.02 * settle(t - 0.3, 3, 9), -0.1 * c, 20 * c, 0, 0);
        p.spine(14 * tk + 26 * c, 0, 0);
        p.head(14 * tk - 48 * c, 0, 0);
        p.arm('L', { ...REST, shrug: 14 * tk }).arm('R', { ...REST, shrug: 14 * tk });
        // (the fists stay before the face as the trunk folds over them: held where they were, they would be in the neck)
        p.reach('L', { at: [0.02, 0.2 - 0.1 * c, 0.22 + 0.15 * c], space: 'body', elbow: [0.5, -1, 0.1], mix: smoothstep(0, 0.2, t) * smoothstep(0.9, 0.6, t) });
        p.reach('R', { at: [0.02, 0.16 - 0.1 * c, 0.26 + 0.15 * c], space: 'body', elbow: [0.5, -1, 0.1], mix: smoothstep(0.03, 0.24, t) * smoothstep(0.9, 0.6, t) });
        p.fingers('both', lerp(0.45, 0.9, c));
      };
    })(),
  },

  HandsUp: {
    label: 'Hands up',
    group: 'Feel',
    duration: 3.2,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.35, 1.08], [0.5, 1], [2.6, 1], [3.2, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const v = k(t);
        const c = clamp(v, 0, 1);
        // both open hands up beside the head, a little back from whatever is pointed this way
        p.hips(0, -0.03, -0.03 * c, -3 * c, 0, 0);
        const br = sin(t * TAU * 0.6) * c;
        p.spine(-5 * v + 1.2 * br, 0, 1.5 * c);
        p.head(-4 * c, 0, -2 * c);
        // not twins: the left comes up a moment after the right and stops a little lower; both ride the breath, and tremble
        const cl = clamp(k(t - 0.05), 0, 1);
        p.arm('R', { ...REST, shrug: 12 * c + 1.5 * br });
        p.arm('L', { ...REST, shrug: 10 * cl + 1.5 * br });
        p.reach('R', { at: [0.25, 0.34 + 0.006 * sin(t * TAU * 3) + 0.006 * br, 0.08], space: 'body', elbow: [0.4, -1, 0], roll: -85, mix: c });
        p.reach('L', { at: [0.27, 0.31 + 0.006 * sin(t * TAU * 3 + 1.3) + 0.006 * br, 0.07], space: 'body', elbow: [0.4, -1, 0], roll: -80, mix: cl });
        p.fingers('both', lerp(0.45, 0.05, c));
      };
    })(),
  },

  Comfort: {
    label: 'Comfort',
    group: 'Talk',
    duration: 3.0,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.7, 1], [2.3, 1], [3.0, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const c = clamp(k(t), 0, 1);
        const pat = sin((t - 0.9) * TAU * 1.5) * pulse(t, 0.9, 1.0, 2.0, 2.2);
        // a hand laid on the other one's shoulder, and left there: leaning in, the head on one side
        // the eyes go first, the body leans after them, the hand comes last
        const see = clamp(k(t + 0.15), 0, 1), br = sin(t * TAU * 0.45) * c;
        p.hips(0, -0.03, 0.05 * c, 4 * c, 0, 0);
        p.spine(6 * c + 0.8 * br, 8 * c, 0);
        p.head(8 * see, -6 * see, 6 * c);
        p.arm('R', { ...REST, wrist: [-20 * c, 0, 0], shrug: 5 * c });
        p.arm('L', { ...REST, swing: -5 + 4 * c, elbow: 30 + 6 * c });
        p.reach('R', { at: [0.1, 0.14 + 0.012 * pat, 0.5], space: 'body', elbow: [0.6, -1, 0], roll: -30, mix: c });
        p.fingers('R', lerp(0.45, 0.2, c));
        p.foot('L', { x: 0.06, z: 0.06, yaw: 16 });
        p.foot('R', { x: -0.06, z: -0.04, yaw: 14 });
      };
    })(),
  },

  Hug: {
    label: 'Hug',
    group: 'Talk',
    duration: 3.2,
    loop: false,
    fn: (() => {
      const k = curve([[0, 0], [0.8, 1], [2.4, 1], [3.2, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const c = clamp(k(t), 0, 1);
        // leaning in with both arms round the other one, the right over and the left under, the head past theirs
        p.hips(0, -0.03, 0.08 * c, 6 * c, 0, 0);
        // held a little tighter once the arms are round, and breathing
        const hold = pulse(t, 0.8, 1.1, 2.0, 2.4), br = sin(t * TAU * 0.5) * hold;
        p.spine(10 * c + 3 * hold + 0.8 * br, 0, 2 * c);
        p.head(4 * c, 26 * c, 10 * c);
        p.arm('L', { ...REST, shrug: 5 * c }).arm('R', { ...REST, shrug: 8 * c });
        // the under arm is there a moment before the over arm
        p.reach('R', { at: [-0.1, 0.1, 0.42 - 0.02 * hold], space: 'body', elbow: [1, -0.4, 0], mix: c });
        p.reach('L', { at: [-0.1, -0.06, 0.42 - 0.02 * hold], space: 'body', elbow: [1, -0.6, 0], mix: clamp(k(t + 0.06), 0, 1) });
        p.fingers('both', lerp(0.45, 0.25, c));
      };
    })(),
  },

  Die: {
    label: 'Die',
    group: 'Fight',
    duration: 2.4,
    loop: false,
    holds: true,
    fn: (() => {
      const fall = curve([[0, 0], [0.25, 0.05], [0.7, 0.5], [1.05, 0.97], [1.2, 1.02], [1.4, 1], [2.4, 1]]);
      const buckle = curve([[0, 0], [0.35, 1], [0.9, 0.6], [1.3, 0], [2.4, 0]]);
      const FLUNG: ArmPose = { raise: -8, swing: 14, elbow: 44, twist: 30 };
      const LAID: ArmPose = { raise: -46, swing: -14, elbow: 22, twist: 34 };
      return (p: Pose, t: number) => {
        const k = clamp(fall(t), 0, 1.02);
        const bk = buckle(t);
        const lie = smoothstep(0.3, 1, k);
        // the knees give, the body goes over backwards and comes to rest on its back
        p.hips(0.02 * bk, -0.03 - 0.97 * k - 0.1 * bk * (1 - k), -0.5 * k, -88 * Math.pow(Math.min(k, 1), 1.3) + 10 * bk * (1 - k), 0, 0);
        p.spine(-12 * bk * (1 - k), 0, 0);
        // the head is the last thing down, and rocks once; the arms come to rest after the back does, one after the other
        p.head(-16 * bk * (1 - k) + 22 * pulse(t, 0.8, 1.0, 1.08, 1.22) + 6 * settle(t - 1.12, 2.5, 6), 28 * lie, 0);
        const flung = clamp(bk * 1.4, 0, 1);
        const arm = mixArm(mixArm(REST, FLUNG, flung), LAID, smoothstep(0.6, 1, clamp(fall(t - 0.08), 0, 1)));
        const armR = mixArm(mixArm(REST, FLUNG, flung), LAID, smoothstep(0.6, 1, clamp(fall(t - 0.16), 0, 1)));
        p.arm('L', arm);
        p.arm('R', { ...armR, raise: (armR.raise ?? 0) - 12 * lie, elbow: (armR.elbow ?? 0) + 30 * lie });
        p.fingers('both', 0.3);
        p.foot('L', { x: lerp(0.06, 0.1, lie), z: lerp(0.02, 0.66, lie), pitch: lerp(0, -70, lie), yaw: lerp(18, 34, lie) });
        p.foot('R', { x: lerp(-0.06, -0.13, lie), z: lerp(-0.02, 0.5, lie), pitch: lerp(0, -46, lie), yaw: lerp(14, 42, lie) });
      };
    })(),
  },

  Cast: {
    label: 'Cast',
    group: 'Ranged',
    duration: 1.8,
    loop: false,
    fn: (() => {
      const gather = curve([[0, 0], [0.4, 1], [0.62, 1], [0.78, 0], [1.8, 0]]);
      const thrust = curve([[0, 0], [0.62, 0], [0.8, 1.1], [0.92, 1], [1.3, 1], [1.8, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const g = gather(t);
        const th = thrust(t);
        const c = clamp(th, 0, 1);
        // something gathered between the hands at the hip, then thrown out through an open palm
        p.hips(0, -0.03 - 0.1 * g - 0.04 * c, -0.05 * g + 0.1 * th, 6 * g + 8 * th, -14 * g + 10 * th, 0);
        p.spine(10 * g + 6 * th, -18 * g + 14 * th, 0);
        p.head(-2, 14 * g - 10 * th, 0);
        const shake = sin(t * 44) * 0.006 * c;
        p.arm('R', { ...REST, wrist: [-56 * c, 0, 0], shrug: 6 * c });
        p.reach('R', { at: mix3([0.07, -0.08, 0.24], [0.1, 0.18 + shake, 0.54], c), elbow: [lerp(0.4, 1, c), lerp(-1, -0.4, c), 0], roll: -80 * c, mix: Math.max(g, c) });
        p.arm('L', mixArm(REST, { raise: -44, swing: -34, elbow: 34, twist: 20 }, c));
        p.reach('L', { at: [0.07, -0.15, 0.24], mix: g * (1 - c) });
        p.fingers('R', lerp(lerp(0.45, 0.55, g), 0, c)).fingers('L', lerp(0.45, 0.55, g));
        const fwd = pulse(t, 0.62, 0.82, 1.45, 1.7);
        p.foot('L', { x: 0.06, z: 0.02 + 0.2 * fwd, y: hopOver((t - 0.62) / 0.2, 0.06) + hopOver((t - 1.45) / 0.25, 0.05), yaw: 12 });
        p.foot('R', { x: -0.07, z: -0.04, yaw: 14 + 16 * c, pitch: 22 * c });
      };
    })(),
  },

  WandCast: {
    label: 'Cast with a wand',
    group: 'Ranged',
    duration: 1.7,
    loop: false,
    fn: (() => {
      const wind = curve([[0, 0], [0.4, 1], [0.66, 1], [0.8, 0], [1.7, 0]]);
      const flick = curve([[0, 0], [0.66, 0], [0.84, 1.12], [0.96, 1], [1.25, 1], [1.7, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const w = wind(t), f = flick(t), c = clamp(f, 0, 1), on = Math.max(w, c);
        // the wand drawn up and back beside the head while its tip writes a small circle, then whipped down to
        // point: the hips turn first and the wrist is the last to arrive. The free hand goes out behind to balance it
        const a = t * 14;
        // (the weight is back over the right foot before the left one comes home)
        const back = pulse(t, 1.12, 1.3, 1.56, 1.68);
        p.hips(-0.09 * back, -0.03 - 0.03 * w - 0.03 * c, -0.03 * w + 0.07 * f * (1 - smoothstep(1.02, 1.3, t)) - 0.08 * back, 2 * w + 5 * f, -12 * w + 12 * f, 0);
        p.spine(-3 * w + 7 * f, -14 * w + 12 * flick(t - 0.05), 0);
        p.head(-2 + 3 * w, 10 * w - 8 * f, 0);
        p.arm('R', { ...REST, shrug: 6 * on });
        const up: V3 = [0.24 + 0.03 * sin(a) * w, 0.3 + 0.03 * cos(a) * w, 0.06];
        p.reach('R', { at: mix3(up, [0.12, 0.12, 0.52], c), space: 'body', point: 'grip', elbow: [0.8, -0.6, -0.3], mix: on });
        p.grip('R', { up: mix3([0.25 + 0.3 * sin(a), 1, 0.1 + 0.3 * cos(a)], [0, 0.12, 1], clamp(flick(t - 0.04), 0, 1)), fwd: mix3([0, 0, 1], [0, -1, 0.1], c) });
        p.fingers('R', 1);
        p.arm('L', mixArm(REST, { raise: -40, swing: -30, elbow: 30, twist: 20 }, c));
        p.fingers('L', 0.45);
        const step = pulse(t, 0.66, 0.84, 1.3, 1.6);
        p.foot('L', { x: 0.06, z: 0.02 + 0.16 * step, y: hopOver((t - 0.66) / 0.18, 0.05) + hopOver((t - 1.3) / 0.3, 0.04), yaw: 10 });
        p.foot('R', { x: -0.07, z: -0.04, yaw: 14 + 14 * c, pitch: 18 * c });
      };
    })(),
  },

  Shoot: {
    label: 'Shoot',
    group: 'Ranged',
    duration: 2.4,
    loop: false,
    fn: (() => {
      const turn = curve([[0, 0], [0.4, 1], [1.95, 1], [2.4, 0]]);
      const draw = curve([[0, 0], [0.5, 0], [1.1, 1], [1.6, 1.02], [2.4, 1]]);
      // a small jump round to side-on and one back: the knees give, the feet are off the floor for a fifth of a second and turn only then, and the landing is taken up
      const AIR = 0.2;
      const jump = (t: number, t0: number): [number, number] => {
        const up = t > t0 && t < t0 + AIR ? flight(t, t0, t0 + AIR, 0, 0) : 0;
        return [up, up - 0.04 * pulse(t, t0 - 0.1, t0 - 0.03, t0 - 0.03, t0) - 0.05 * pulse(t, t0 + AIR, t0 + AIR + 0.05, t0 + AIR + 0.05, t0 + AIR + 0.24)];
      };
      return (p: Pose, t: number) => {
        stand(p);
        const k = turn(t);
        const [up1, y1] = jump(t, 0.1), [up2, y2] = jump(t, 2.08);
        const kf = smoothstep(0.1, 0.1 + AIR, t) * (1 - smoothstep(2.08, 2.08 + AIR, t));
        const d = draw(t);
        const loose = smoothstep(1.62, 1.68, t);
        // side-on to the target: bow arm out along the line of the shot, string hand drawn back to the corner of the mouth and let fly
        p.hips(0, -0.03 - 0.03 * k + y1 + y2, 0, 0, -70 * k, 0);
        p.spine(-3 * k, -12 * k, -3 * k);
        p.head(0, 78 * k, 0);
        p.arm('L', { ...REST, shrug: 4 * k });
        // (the bow goes out as the string comes back: the string hand is on it from the nocking, an arm's reach across the chest)
        p.reach('L', { at: mix3([0.5, 0.15, 0.1], [0.72, 0.185, 0.05], d), point: 'grip', elbow: [0, -1, -0.3], mix: k });
        // upright, its string to the string hand; after the loose it stays as it was
        const chest = _chest.copy(p.q.Hips).multiply(p.q.Spine).multiply(p.q.Chest);
        p.grip('L', { fwd: 'other', free: _v.set(-1, 0.14, 0).applyQuaternion(chest).toArray(), freed: loose, up: [0, 1, 0], lead: 'fwd', mix: k });
        p.arm('R', { ...REST, shrug: 6 * k });
        // (the string hand starts on the string, as far across the chest as a shoulder brings an arm, and the elbow comes up behind as it draws)
        p.reach('R', { at: mix3([-0.31, 0.15, 0.1], [-0.04 + 0.08 * loose, 0.215, 0.1], d), point: 'grip', elbow: mix3([0.6, -0.7, 0.1], [0.3, 0.3, -1], smoothstep(0, 1, d)), mix: k });
        p.fingers('L', lerp(0.45, 0.9, k)).fingers('R', lerp(lerp(0.45, 0.8, k), 0.1, loose * k));
        const hop = 1.25 * (up1 + up2);
        p.foot('L', { x: lerp(0.06, 0, kf), z: 0.02 + 0.2 * kf, y: hop, pitch: 300 * hop, yaw: lerp(18, -55, kf) });
        p.foot('R', { x: lerp(-0.06, 0, kf), z: -0.02 - 0.2 * kf, y: hop, pitch: 300 * hop, yaw: lerp(14, 75, kf) });
      };
    })(),
  },
};

/** Where the fists sit in the guard, from the chest joint, world axes. The rear one before the breastbone, well under the chin: a hilt in it is then clear of the face of someone who stoops. */
export const GUARD_L: V3 = [0.1, 0.11, 0.38];
export const GUARD_R: V3 = [0.12, -0.02, 0.26];
const GUARD_BLADE: V3 = [-0.55, 0.72, 0.42];

/** The guard as it is stood in, and as a draw ends: a blade in the rear fist is carried up and forward, clear of the face. The blows from the guard are bare-handed. */
export function guardArmed(p: Pose, b = 0, bounce = 0): void {
  guard(p, b, bounce);
  p.grip('R', { up: GUARD_BLADE });
}

/** Fighting stance: side-on, lead foot and fist forward, rear fist under the chin, light on the feet. */
export function guard(p: Pose, b: number, bounce: number): void {
  p.hips(0, -0.1 - 0.02 * bounce, 0, 6, -28, 0);
  p.spine(10, -10, 0);
  p.head(4, 34, 0);
  p.arm('L', { ...REST, shrug: 6 });
  p.arm('R', { ...REST, shrug: 6 });
  p.reach('L', { at: [GUARD_L[0], GUARD_L[1] + 0.01 * b, GUARD_L[2]], space: 'body', elbow: [0.3, -1, 0] });
  p.reach('R', { at: [GUARD_R[0], GUARD_R[1] + 0.01 * b, GUARD_R[2]], space: 'body', elbow: [0.4, -1, 0] });
  p.fingers('both', 1);
  p.foot('L', { x: 0.04, z: 0.22, yaw: 0 });
  p.foot('R', { x: -0.06, z: -0.24, yaw: 50, pitch: 16 });
}

/** A step taken between two moments: 0 to 1 for where the foot goes, and how high it is on the way (leg lengths). A foot moves only while it is up. */
export function stepped(t: number, from: number, to: number, high = 0.05): [number, number] {
  return [smoothstep(from, to, t), hopOver((t - from) / (to - from), high)];
}

/** A drop that is caught: 0 to 1 over `time`, a fall for most of it and stopped `brake` times as hard at the end, as a body is that lets its legs go. */
export function dropped(t: number, time: number, brake = 2.5): number {
  const k = clamp(t / time, 0, 1), k1 = brake / (1 + brake);
  return k < k1 ? (k * k) / k1 : 1 - ((1 - k) * (1 - k)) / (1 - k1);
}
