import { clamp, lerp, smoothstep } from '../core/math';
import type { ClipDef, ClipMark, ClipPlace } from './gait';
import { breath } from './living';
import { curve, Pose } from './pose';
import { mix3, mixArm, pulse, REST, stand, V3, weigh } from './story';
import { settle } from './weight';

/**
 * How people of one age and another say good day: two empty hands shown, the forearm clasped, a leg made with the hat arm
 * swept wide, a hat tipped, two fists put together, a finger flicked from the brow. (Of other ages there is more in
 * `story.ts`: `Greet`, `Bow`, `BowDeep`, `Curtsy`, `Kowtow`, `HandOnHeart`, `FistSalute`, `Salute`; `Handshake` and `HighFive` are in `social.ts`.)
 */
const sin = Math.sin;

/** When what is done in each, seconds. */
export const GREETINGS = {
  Clasp: { grips: 0.62, lets: 2.1 },
  Fists: { meet: 0.56 },
  Hat: { touch: 0.5, off: 1.35 },
};
/** Which foot has the weight while the other steps: 1 the left, -1 the right, from when to when. */
const borne = (t: number, ...steps: [from: number, to: number, on: 1 | -1][]) => steps.reduce((s, [a, b, on]) => s + on * pulse(t, a - 0.14, a, b, b + 0.14), 0);
/** How far off whoever is greeted stands, metres: forearm to forearm, and fist to fist. */
export const CLASPED = 0.86, BUMPED = 1.2;

export const GREETING_CLIPS: Record<string, ClipDef> = {
  OpenHand: {
    label: 'Show an empty hand',
    group: 'Talk',
    duration: 3.2,
    loop: false,
    fn: (() => {
      // to somebody not yet met, from a few steps off: both hands come out low with the palms ahead, and there is nothing in
      // them; one goes up beside the shoulder and stays there, open; the head goes down a little and the eyes do not
      const show = curve([[0, 0], [0.5, 1.03], [0.65, 1], [2.45, 1], [3.1, 0], [3.2, 0]]), up = curve([[0, 0], [0.5, 0], [1.05, 1.04], [1.2, 1], [2.3, 1], [2.95, 0], [3.2, 0]]), nod = curve([[0, 0], [1.15, 0], [1.5, 1], [1.75, 1], [2.15, 0], [3.2, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const s = clamp(show(t), 0, 1), h = clamp(up(t), 0, 1), n = nod(t), b = breath(t / 3.2, 1);
        weigh(p, 0.3 * h);
        p.hips(0.006 * h, -0.024 - 0.006 * n, -0.012 * s, 2 * n - 1, -3 * h, 0);
        p.spine(-2 * s + 5 * n + b * 0.5, -3 * h, 0);
        p.head(9 * n - 1, 5 * h, 2 * h);
        const low: V3 = [0.29, -0.2, 0.2], high: V3 = [0.285, 0.155, 0.225];
        p.arm('L', { ...REST, wrist: [-34 * s, 0, 0] });
        p.reach('L', { at: low, space: 'body', elbow: [0.7, -1, -0.3], roll: 62, mix: s });
        p.arm('R', { ...REST, wrist: [lerp(-34, -26, h) * s, 0, 0], shrug: 4 * h });
        p.reach('R', { at: mix3(low, high, h), space: 'body', elbow: mix3([0.7, -1, -0.3], [0.9, -1, -0.1], h), roll: lerp(62, -84, h), mix: s });
        p.fingers('L', lerp(0.45, 0.12, s), null, lerp(0.45, 0.15, s)).fingers('R', lerp(0.45, 0.05, s), null, lerp(0.45, 0.12, s));
      };
    })(),
  },

  ClaspArm: {
    label: 'Clasp forearms',
    group: 'Talk',
    duration: 2.8,
    loop: false,
    fn: (() => {
      // half a step up to each other, the right arm put past the other's hand and closed under the elbow, each on the other's
      // forearm: one hard shake with the shoulder behind it, held, and let go with a push
      const { grips, lets } = GREETINGS.Clasp, k = curve([[0, 0], [0.18, 0.04], [grips, 1.03], [grips + 0.1, 1], [lets, 1], [2.65, 0], [2.8, 0]]), step = curve([[0, 0], [0.12, 0], [0.5, 1], [1.9, 1], [2.4, 0], [2.8, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const c = clamp(k(t), 0, 1), w = clamp(step(t), 0, 1), jolt = settle(t - grips - 0.12, 2, 3.4) * (1 - smoothstep(1.7, lets, t)), warm = pulse(t, 1.1, 1.35, 1.8, lets), lift = (a: number, z: number) => 0.05 * sin(Math.PI * clamp((t - a) / (z - a), 0, 1));
        p.hips(-0.01 * w, -0.035 - 0.012 * jolt, 0.075 * w + 0.01 * warm, 3 * c, 9 * c, 0);
        p.spine(5 * c + 2 * jolt + 2 * warm, 9 * c, 0);
        p.head(-3 * c + 2 * settle(t - grips - 0.2, 1.8, 3.4) + 3 * warm, -14 * c, 3 * c);
        p.arm('R', { ...REST, shrug: 3 * c + 3 * jolt });
        p.reach('R', { at: [0.075, -0.13 - 0.03 * jolt, 0.45 + 0.008 * warm], space: 'body', elbow: [0.7, -1, -0.1], roll: 6, mix: c });
        p.fingers('R', lerp(lerp(0.45, 0.16, pulse(t, 0.1, 0.4, grips - 0.08, grips + 0.04)), 0.74, smoothstep(grips - 0.06, grips + 0.06, t) * (1 - smoothstep(lets - 0.05, lets + 0.1, t))), null, lerp(0.45, 0.25, c));
        p.arm('L', mixArm(REST, { raise: -70, swing: -10, elbow: 34, twist: -8 }, c));
        weigh(p, 1.9 * borne(t, [0.14, 0.46, -1], [2.34, 2.68, -1]));
        p.foot('L', { x: 0.04, y: lift(0.14, 0.46) + lift(2.34, 2.68), z: 0.02 + 0.13 * smoothstep(0.14, 0.46, t) * (1 - smoothstep(2.34, 2.68, t)), yaw: 14, pitch: 0 });
        p.foot('R', { x: -0.0455, z: -0.04, yaw: 24, pitch: 12 * w });
      };
    })(),
  },

  SweepBow: {
    label: 'Make a leg',
    group: 'Talk',
    duration: 3.8,
    loop: false,
    fn: (() => {
      // the bow of a gentleman: a foot slid out ahead with its toe turned out and that leg straight, the other knee bent under
      // the body; the hat arm comes in over the heart and is swept out and down in one wide line as the back goes over; the
      // other hand lies on the small of the back; and the eyes come up first
      const leg = curve([[0, 0], [0.6, 1], [2.7, 1], [3.45, 0], [3.8, 0]]), bow = curve([[0, 0], [0.55, 0.04], [1.45, 1.03], [1.65, 1], [2.05, 1], [3.05, 0], [3.8, 0]]), heart = curve([[0, 0], [0.55, 1], [2.6, 1], [3.4, 0], [3.8, 0]]), wide = curve([[0, 0], [0.62, 0], [1.5, 1], [2.1, 1], [2.75, 0.3], [3.4, 0], [3.8, 0]]), behind = curve([[0, 0], [0.6, 1], [2.9, 1], [3.6, 0], [3.8, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const l = clamp(leg(t), 0, 1), b = bow(t), h = clamp(heart(t), 0, 1), w = clamp(wide(t), 0, 1), z = clamp(behind(t), 0, 1), first = bow(t + 0.16), late = bow(t - 0.08);
        p.hips(0.05 * l, -0.024 - 0.075 * l - 0.03 * b, -0.055 * l - 0.09 * b, 4 * l + 24 * b, -8 * l, 0);
        p.spine(26 * b, -5 * w, 2 * w);
        p.head(14 * late - 20 * (late - first) * 0.6 - 4 * l * (1 - b), 6 * l, 0);
        // the wrist's way: the heart, then out in a bow over the front, down past the forward foot to the side
        const q = w, way = mix3(mix3([-0.03, 0.03, 0.17], [0.16, 0.05, 0.52], q), mix3([0.16, 0.05, 0.52], [0.56, -0.13, 0.17], q), q);
        p.arm('R', { ...REST, shrug: 3 * h, wrist: [lerp(0, -16, w), 0, 0] });
        p.reach('R', { at: way, space: 'body', elbow: mix3([1, -0.6, 0.1], [0.5, -0.8, -0.5], w), roll: lerp(-20, 50, w), mix: h });
        p.fingers('R', lerp(0.45, 0.14, h), lerp(0.45, 0.06, h));
        p.arm('L', { ...REST, wrist: [10 * z, 0, 0] });
        p.reach('L', { at: [0.02, 0.1, -0.125], space: 'hips', elbow: [1, -0.1, -0.5], roll: 150, mix: z });
        p.fingers('L', lerp(0.45, 0.35, z));
        weigh(p, 1.7 * borne(t, [0.1, 0.56, 1], [2.72, 3.45, 1]));
        p.foot('R', { x: -0.07 - 0.04 * l, z: -0.02 + 0.3 * l, y: 0.03 * sin(Math.PI * clamp(t / 0.6, 0, 1)) + 0.03 * sin(Math.PI * clamp((t - 2.7) / 0.75, 0, 1)), yaw: lerp(14, 38, l), pitch: -6 * l });
        p.foot('L', { x: 0.07, z: -0.02, yaw: lerp(14, 34, l), pitch: 0 });
      };
    })(),
  },

  TipHat: {
    label: 'Tip the hat',
    group: 'Talk',
    duration: 2,
    loop: false,
    fn: (() => {
      // thumb and two fingers to the front of the brim, which goes down over the eyes and up a finger's breadth; it is all one
      // nod, and the walk goes on
      const { touch, off } = GREETINGS.Hat, up = curve([[0, 0], [touch, 1], [off, 1], [1.95, 0], [2, 0]]), nod = curve([[0, 0], [touch - 0.05, 0], [0.8, 1], [0.95, 1], [1.4, 0], [2, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const h = clamp(up(t), 0, 1), n = nod(t);
        weigh(p, 0.2 * h);
        p.hips(0.004 * h, -0.024, 0, 1.5 * n, 2 * h, 0);
        p.spine(2.5 * n, 3 * h, 0);
        p.head(12 * n - 2 * h, 2 * h, -2 * h);
        p.arm('R', { ...REST, shrug: 6 * h });
        p.reach('R', { at: [0.055, 0.148 + 0.014 * n, 0.17], space: 'head', point: 'pinch', along: [0.62, 0.5, -0.35], elbow: [0.85, -1, 0.35], roll: -26, mix: h });
        p.fingers('R', lerp(0.45, 0.6, h), lerp(0.45, 0.34, h), lerp(0.45, 0.42, h));
      };
    })(),
  },

  FistBump: {
    label: 'Bump fists',
    group: 'Talk',
    duration: 1.7,
    loop: false,
    fn: (() => {
      // a loose fist put out at the height of the ribs and met; it springs back a hand's breadth and hangs there a moment open
      const { meet } = GREETINGS.Fists, up = curve([[0, 0], [0.4, 1], [1.05, 1], [1.6, 0], [1.7, 0]]), out = curve([[0, 0], [0.36, 0.3], [meet, 1], [0.72, 0.55], [1.05, 0.4], [1.6, 0], [1.7, 0]]), open = curve([[0, 0], [meet + 0.04, 0], [0.84, 1], [1.05, 0.9], [1.5, 0], [1.7, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const h = clamp(up(t), 0, 1), o = out(t), body = out(t + 0.05), f = clamp(open(t), 0, 1), jar = settle(t - meet, 3, 6);
        p.hips(0, -0.028, 0.03 * body, 3 * body, 6 * body, 0);
        p.spine(3 * body, 8 * body, 0);
        p.head(-2 * h + 5 * pulse(t, 0.6, 0.78, 0.9, 1.2) + 1.5 * jar, -10 * body, 2 * h);
        p.arm('R', { ...REST, shrug: 3 * h, wrist: [-6 * h, 0, 0] });
        p.reach('R', { at: [0.085, -0.07, 0.36 + 0.15 * o], space: 'body', elbow: [0.6, -1, 0], roll: -60, mix: h });
        p.fingers('R', lerp(0.45, lerp(1, 0.14, f), h), lerp(0.45, lerp(1, 0.08, f), h), lerp(0.45, lerp(0.8, 0.1, f), h));
        p.arm('L', { ...REST, swing: REST.swing! - 8 * body, elbow: REST.elbow! + 6 * h });
        p.foot('L', { x: 0.065, z: 0.05, yaw: 14 });
        p.foot('R', { x: -0.065, z: -0.04, yaw: 16, pitch: 7 * clamp(body, 0, 1) });
      };
    })(),
  },

  FlickSalute: {
    label: 'Flick a salute',
    group: 'Talk',
    duration: 1.8,
    loop: false,
    fn: (() => {
      // a finger to the corner of the brow and away from it with a turn of the wrist, half a joke and half meant; the head goes
      // the other way
      const up = curve([[0, 0], [0.42, 1], [1.0, 1], [1.65, 0], [1.8, 0]]), flick = curve([[0, 0], [0.6, 0], [0.7, -0.12], [0.88, 1.06], [1.02, 1], [1.8, 1]]);
      return (p: Pose, t: number) => {
        stand(p);
        const h = clamp(up(t), 0, 1), f = flick(t), g = clamp(f, 0, 1);
        weigh(p, 0.35 * h);
        p.hips(0.008 * h, -0.024, 0, 0, -3 * h, 1.5 * h);
        p.spine(-1 * h, -2 * h, -2 * h);
        p.head(-3 * h - 3 * g * h, 5 * h, lerp(5, -5, g) * h);
        p.arm('R', { ...REST, shrug: 5 * h, wrist: [18 * (1 - f) * h, 0, 0] });
        p.reach('R', { at: mix3([0.215, 0.045, 0.07], [0.3, 0.09, 0.26], f), space: 'head', elbow: [1, -0.5, -0.05], roll: lerp(-66, -36, g), mix: h });
        p.fingers('R', lerp(0.45, 0.82, h), lerp(0.45, 0, h), lerp(0.45, 0.5, h));
      };
    })(),
  },
};

/** Who they are said to. */
export const GREETING_PLACES: Record<string, ClipPlace[]> = {
  ClaspArm: [{ thing: 'whoever is greeted stands here, facing, and does the same', at: [0, 0, CLASPED] }],
  FistBump: [{ thing: 'whoever is greeted stands here, facing, and does the same', at: [0, 0, BUMPED] }],
};

const m = (kind: ClipMark['kind'], bone: ClipMark['bone'], ...t: number[]): ClipMark[] => t.map((x) => ({ t: x, kind, bone }));
/** Their moments. */
export const GREETING_MARKS: Record<string, ClipMark[]> = {
  ClaspArm: [...m('step', 'LeftFoot', 0.46), ...m('reach', 'RightHand', GREETINGS.Clasp.grips), ...m('release', 'RightHand', GREETINGS.Clasp.lets), ...m('step', 'LeftFoot', 2.68)],
  SweepBow: [...m('step', 'RightFoot', 0.6), ...m('step', 'RightFoot', 3.45)],
  TipHat: [...m('reach', 'RightHand', GREETINGS.Hat.touch), ...m('release', 'RightHand', GREETINGS.Hat.off)],
  FistBump: m('reach', 'RightHand', GREETINGS.Fists.meet),
};
