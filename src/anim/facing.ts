import type { ClipName } from './clips';
import { type ClipDef, type PoseFn } from './gait';
import { fitted, type Going, goingAt, legs } from './going';
import { paceOf } from './manner';
import type { Pose } from './pose';
import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';

/**
 * Going one way and facing another: whoever has somebody before them and circles them, closes in at an angle or backs away.
 * The legs are those of `going.ts` along the way that is gone; ahead and to the side they go as ever, and further back than
 * that as a stride played backwards, which is how a body does it. The hips turn as far to the way they go as the back
 * lets them, and the chest and the head stay on whoever is faced.
 */

/** How far out of the middle a hip joint is, in leg lengths. */
const HIP = 0.097;

/** One of them: the way it goes (degrees to the left of the way it faces), how far the hips are turned (to the left), and the numbers of its legs. */
interface Facing { heading: number; hips: number; g: Going }

/** The pose of one. */
function facing({ heading, hips: turned, g }: Facing): PoseFn {
  const backwards = Math.abs(heading) > 100, moves = legs(g), S = g.down, runs = S < 0.5;
  // how far a foot is lifted over the path of its legs, and in how much of its way: a run backwards folds its knee late, and the toes would come down again behind the push
  const [skim, edge] = runs && backwards ? [0.03, 0.1] : [0.017, 0.16];
  // the way the legs' own ahead points, and how far that is off the hips
  const way = (backwards ? heading - 180 * Math.sign(heading) : heading), off = way - turned, wx = Math.sin(way * DEG), wz = Math.cos(way * DEG);
  const tx = Math.cos(turned * DEG), tz = -Math.sin(turned * DEG), tip = g.lean[0] + g.lean[1];
  return (p: Pose, _t: number, u: number) => {
    const m = p.manner, { hips, foot } = moves(paceOf(m)), at = backwards ? S - u : u, h = hips(at), a = at * TAU, cos = Math.cos;
    const rolls = 1 + 0.8 * m.heavy - 0.2 * m.old, turns = 1 - 0.4 * m.old - 0.2 * m.heavy, wide = (runs ? 0.014 : 0.03) + 0.035 * m.heavy + 0.012 * m.old;
    p.hips(h.x * rolls * wz, h.y, -h.x * rolls * wx, h.pitch - 3 * m.heavy, turned + h.yaw, h.roll * rolls);
    // the chest on whoever is faced, less what the back does not give, and a little of the arms' swing in it
    const chest = 0.2 * turned + g.turn[1] * turns * cos(a - 0.12);
    p.spine(g.lean[1] - 3 * m.heavy + (runs ? 2 : 1) * cos(2 * a - 2 * TAU * S * 0.5), chest - turned - h.yaw, -1.25 * h.roll * rolls);
    // (the lean is along the hips: seen from the head it is ahead and to the side)
    p.head(-tip * 0.7 * Math.cos(turned * DEG) + 4 * m.heavy + (runs ? 2 : 1.2) * cos(2 * a - 0.9), -chest * 0.96, 0.7 * tip * Math.sin(turned * DEG) + 0.3 * h.roll * rolls);
    // the arms up and ready before the chest, swung a little against the legs
    for (const side of [1, -1] as const) {
      const go = (by: number) => 0.5 - 0.5 * side * cos(a - by);
      p.arm(side > 0 ? 'L' : 'R', {
        raise: -90 + g.off + 8 * m.heavy, swing: lerp(g.arm[1], g.arm[0], go(0.1)) + tip * 0.6, fwd: lerp(0, g.inward, go(0.42)), twist: 6,
        elbow: lerp(g.elbow[1], g.elbow[0], go(0.42)), shrug: 2 + 3 * (go(0) - 0.5), wrist: [lerp(-4, 8, go(0.85)), 0, 0],
      });
    }
    p.fingers('both', g.curl);
    // each foot under its own hip joint as the hips are turned, and along the way that is gone; the toes between the two
    const toes = turned + (S < 0.3 ? 0.55 : 0.4) * off, out = (runs ? 3 : 6) + 6 * m.heavy;
    for (const [side, s, by] of [['L', 1, 0], ['R', -1, 0.5]] as const) {
      const v = u + by - Math.floor(u + by), k = clamp((v - S) / (1 - S), 0, 1);
      // (the sole well clear of the floor on its way: these are mixed with each other, and a mixture passes lower than either)
      const lift = skim * smoothstep(0, edge, Math.min(k, 1 - k));
      const [y, z, pitch] = foot(backwards ? S - u - by : u + by), far = s * (HIP + wide);
      p.foot(side, { x: far * tx - s * HIP + wx * z, z: far * tz + wz * z, y: y + lift, pitch, yaw: s * toes + out });
    }
  };
}

type Pace = 'Pace' | 'Jog' | 'Run';
/** The legs at each pace, along the way and backwards: shorter and quicker strides than somebody takes who looks where they go. (`down` is on a key of the baked clip: between two, a foot would begin to leave the ground before its time.) */
const LEGS: Record<Pace, { speed: number; along: Partial<Going>; back: Partial<Going> }> = {
  Pace: {
    speed: 1.3,
    along: { time: 28 / 30, down: 17 / 28, ride: -0.05, sink: 0.018, lean: [5, 4], turn: [5, 5], list: 3.5, sway: 0.03, heel: [-12, 0.58, 54, 4], thigh: [0, 0, 0, 0, 14, 32, 28], knee: [0, 0, 0, 0, 60, 38, 8] },
    back: { time: 28 / 30, down: 17 / 28, ahead: 0.42, ride: -0.05, sink: 0.016, lean: [5, 4], turn: [5, 5], list: 3, sway: 0.035, heel: [-9, 0.7, 30, 0], thigh: [0, 0, 0, 0, 14, 30, 26], knee: [0, 0, 0, 0, 58, 38, 10] },
  },
  Jog: {
    speed: 3,
    along: { time: 20 / 30, down: 14 / 40, ride: -0.07, sink: 0.03, lean: [8, 6], turn: [6, 6], list: 3.5 },
    back: { time: 18 / 30, down: 13 / 36, ahead: 0.42, ride: -0.085, sink: 0.028, lean: [7, 6], turn: [6, 6], list: 3, heel: [-6, 0.5, 34, 6], thigh: [0, 0, -14, -8, 16, 38, 34], knee: [0, 0, 44, 58, 74, 52, 20] },
  },
  Run: {
    speed: 6,
    along: { time: 18 / 30, down: 9 / 36, ride: -0.08, sink: 0.03, lean: [11, 8], turn: [8, 7], list: 4 },
    back: { time: 16 / 30, down: 9 / 32, ahead: 0.42, ride: -0.1, sink: 0.028, lean: [9, 7], turn: [7, 7], list: 3, heel: [-4, 0.45, 44, 12], thigh: [0, 0, -24, -18, 18, 48, 40], knee: [0, 0, 40, 64, 92, 68, 24] },
  },
};
/** Arms that are ready for something: closer in and less of a swing than a runner's. */
const READY: Record<Pace, Pick<Going, 'arm' | 'elbow' | 'inward' | 'off' | 'curl'>> = {
  Pace: { arm: [24, 2], elbow: [78, 62], inward: 16, off: 20, curl: 0.45 },
  Jog: { arm: [34, -6], elbow: [92, 74], inward: 14, off: 20, curl: 0.55 },
  Run: { arm: [44, -18], elbow: [98, 78], inward: 12, off: 20, curl: 0.6 },
};
/** The eight ways but the one ahead: how far to the left, and how far the hips turn with it at each pace. */
const WAYS: [name: string, label: string, heading: number, hips: Record<Pace, number>][] = [
  ['Ahead', 'ahead and to the', 45, { Pace: 24, Jog: 30, Run: 34 }],
  ['', 'to the', 90, { Pace: 42, Jog: 48, Run: 47 }],
  ['Back', 'back and to the', 135, { Pace: -22, Jog: -26, Run: -30 }],
];
const LABEL: Record<Pace, string> = { Pace: 'Walk', Jog: 'Jog', Run: 'Run' };
const PACES = ['Pace', 'Jog', 'Run'] as const;
/** All of them: a pace, each way to the left and to the right, and straight back. */
const ALL = PACES.flatMap((pace) => [
  ...WAYS.flatMap(([name, label, heading, hips]) => ([['Left', 1], ['Right', -1]] as const).map(([side, s]) => ({ name: pace + name + side, pace, label: `${label} ${side.toLowerCase()}`, heading: s * heading, hips: s * hips[pace] }))),
  { name: `${pace}Back`, pace, label: 'back', heading: 180, hips: 0 },
]);
const legsOf = (pace: Pace, heading: number) => (Math.abs(heading) > 100 ? LEGS[pace].back : LEGS[pace].along);

export const FACING: Record<string, ClipDef> = Object.fromEntries(ALL.map(({ name, pace, label, heading, hips }): [string, ClipDef] => {
  const { speed } = LEGS[pace], g = fitted({ ...goingAt(pace === 'Pace' ? 'walk' : 'run', speed), ...legsOf(pace, heading), ...READY[pace] });
  return [name, { label: `${LABEL[pace]} ${label}, facing ahead`, group: 'Move', duration: g.time, loop: true, speed, heading, paced: true, ...(pace !== 'Pace' ? { fine: true } : {}), fn: facing({ heading, hips, g }) }];
}));
/** What `Locomotion` has to know of each: the share of a stride a foot is down, and how far the hips are turned to the left. */
export const FACED: Record<string, { down: number; hips: number }> = Object.fromEntries(ALL.map(({ name, pace, heading, hips }) => [name, { down: legsOf(pace, heading).down!, hips }]));
/** Their names by the way they go, slowest first. */
export const FACING_WAYS = ['AheadLeft', 'AheadRight', 'Left', 'Right', 'BackLeft', 'BackRight', 'Back'].map((way) => PACES.map((pace) => (pace + way) as ClipName));
