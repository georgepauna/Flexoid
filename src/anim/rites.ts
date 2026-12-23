import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import { CENSER } from '../props/rite';
import { LAUNCHER } from '../props/shot';
import type { ClipDef, ClipMark, ClipPlace, GunWork } from './gait';
import { at, unit } from './chores';
import { breath, looks, lookWith, shifts, shiftWith } from './living';
import { curve, Pose } from './pose';
import { mix3, pulse, REST, stand, V3 } from './story';

/**
 * Arms and rites that have a movement of their own: a lance couched at the gallop, a rocket sent off the shoulder; a censer
 * swung, lots cast and read, a rattle shaken, the crook and the flail of a king held crossed. Each is posed to its thing
 * (`props/melee.ts`, `props/shot.ts`, `props/rite.ts`).
 */
const sin = Math.sin, cos = Math.cos;
const small = (K: number) => clamp((0.963 - K) / 0.27, 0, 1.2);
/** Where the casting cloth lies. */
const CLOTH: V3 = [0, 0, 0.52];

/** When what is done in each, seconds. */
export const RITES = {
  ShoulderFire: { launch: 0.85 },
  Lots: { cast: 1.62, read: 2.5, point: 3.3, next: 4.15 },
  Censer: { beat: 1.6 },
};
const beats = (n: number, T: number, f: (u: number) => number): [number, number][] => Array.from({ length: n + 1 }, (_, i) => [(i / n) * T, f(i / n)]);

/** The censer on its chains: how far it is out ahead (1) or behind (-1) at `u` of the clip, twice there and back. */
const pendulum = (u: number) => sin(u * 2 * TAU);

export const RITE_CLIPS: Record<string, ClipDef> = {
  Couch: {
    label: 'Couch a lance, riding',
    group: 'Fight',
    duration: 0.7,
    loop: true,
    speed: 6,
    fn: (p, _t, u) => {
      // the gallop of `Ride` with the body gathered behind a point: the lance under the right arm, its butt held in by the
      // elbow, laid over the neck of the mount to the left of it; both reins in the other hand, the head down behind the plate
      const a = u * TAU, s = sin(a), c = cos(a);
      p.hips(0, -0.2 + 0.035 * s, 0.01 * c, 15 + 5 * c, 7, 0);
      p.spine(12 - 7 * c, 9, 0);
      p.head(-15 + 3 * c, -14, 5);
      p.arm('R', { ...REST, shrug: 5 });
      p.arm('L', REST);
      // (the point keeps its height: what the seat does the wrist takes out)
      const dir = unit([0.1, 0.012 - 0.018 * sin(a - 0.3), 1]);
      p.reach('R', { at: [0.215, -0.085 + 0.016 * sin(a + 0.4), 0.17 + 0.012 * c], space: 'body', point: 'grip', along: dir.map((x, i) => (i ? x : -x)) as V3, elbow: [0.75, -0.35, -0.8] });
      p.grip('R', { up: dir, fwd: [0, -1, 0] });
      p.reach('L', { at: [0.03, -0.17 + 0.03 * sin(a + 0.6), 0.33 + 0.03 * c], space: 'body', elbow: [0.6, -1, -0.2], roll: -20 });
      p.fingers('both', 0.95);
      p.foot('L', { x: 0.3, y: 0.24 + 0.01 * s, z: 0.1, pitch: -14, yaw: 22 });
      p.foot('R', { x: -0.3, y: 0.24 + 0.01 * s, z: 0.1, pitch: -14, yaw: 22 });
    },
  },

  ShoulderFire: {
    label: 'Fire from the shoulder',
    group: 'Ranged',
    duration: 2.6,
    loop: false,
    fn: (() => {
      // a launcher on the right shoulder: feet apart, the cheek beside the tube and the eye behind its sight; a breath held,
      // and it goes with a jolt that lifts the front of it and a wind from behind; the eyes stay with what was sent
      const go = RITES.ShoulderFire.launch, kick = curve([[0, 0], [go, 0], [go + 0.06, 1], [go + 0.2, 0.55], [go + 0.42, -0.14], [go + 0.7, 0], [2.6, 0]]);
      return (p: Pose, t: number) => {
        const k = kick(t), b = sin((t / 2.6) * TAU * 2) * (1 - pulse(t, 0.3, 0.6, go + 0.1, go + 0.6)), after = pulse(t, go + 0.35, go + 0.75, 2.0, 2.55);
        p.hips(0.01, -0.105 - 0.012 * k, -0.02 * k, 4 - 3 * k, -24, 0);
        p.spine(6 - 5 * k + 0.6 * b, 14 - 3 * k, -2);
        p.head(2 - 3 * after, 12 + 3 * after, -9 * (1 - 0.6 * after));
        p.arm('R', { ...REST, shrug: 6 + 3 * k });
        p.arm('L', { ...REST, shrug: 5 });
        // the fist under the tube, as far ahead of the shoulder as its pad is behind the grip
        const K = p.size, y = 0.122 - LAUNCHER.rest[1] / K + 0.003 * b + 0.016 * k, z = 0.055 - LAUNCHER.rest[2] / K - 0.045 * k, x = 0.178, tip = 0.02 + 0.11 * k, fore = LAUNCHER.fore[2] / K;
        p.reach('R', { at: [x, y, z], space: 'body', point: 'grip', elbow: [0.7, -1, -0.1] });
        p.grip('R', { up: [0, 1, -tip], fwd: [0, tip, 1], lead: 'fwd' });
        p.reach('L', { at: [-x, y + tip * fore, z + fore], space: 'body', point: 'grip', elbow: [0.35, -1, 0] });
        p.grip('L', { up: [0, 1, -tip], fwd: [0, tip, 1], lead: 'fwd' });
        p.fingers('R', 0.9, lerp(0.42, 0.85, pulse(t, go - 0.12, go - 0.02, go + 0.3, go + 0.8))).fingers('L', 0.92);
        p.foot('L', { x: 0.1, z: 0.2, yaw: 2 });
        p.foot('R', { x: -0.11, z: -0.22, yaw: 46, pitch: 6 });
      };
    })(),
  },

  SwingCenser: {
    label: 'Swing a censer',
    group: 'Act',
    duration: 3.2,
    loop: true,
    fn: (() => {
      // the censer at the length of its chains beside the right leg, sent ahead and let come back: the wrist and the arm give
      // it a little each time it turns, the body goes with it by a finger's breadth; the other hand flat on the breast
      const eyes = looks(3.2, [0, 0, 2], [1.9, 6, -5]);
      return (p: Pose, _t: number, u: number) => {
        const lead = sin(u * 2 * TAU + 0.75), s = pendulum(u), br = breath(u, 1), K = p.size;
        stand(p);
        p.hips(0.012, -0.014, 0.012 * lead, 1 + 0.8 * lead, 3 * lead, 0);
        p.spine(1 + 1.4 * lead + 0.6 * br, 4 * lead, 0);
        p.head(5 - lead, -4 - 2 * lead, 0);
        // (as high over the floor as the chains are long and two hands more, on anyone)
        p.arm('R', { ...REST, shrug: 5 });
        p.reach('R', { at: at('R', [-0.29, CENSER + 0.32 * K + 0.02 * Math.abs(s), 0.2 + 0.07 * lead], K), space: 'world', point: 'grip', elbow: [0.9, -0.4, -0.7] });
        p.grip('R', { up: [0.85, 0.1, 0.5], fwd: [0, -1, 0.2 + 0.12 * lead] });
        p.arm('L', { ...REST, shrug: 2 });
        p.reach('L', { at: [-0.045, -0.055 + 0.004 * br, 0.155], space: 'chest', point: 'grip', elbow: [1, -0.6, 0.1], roll: 6 });
        p.fingers('R', 0.95).fingers('L', 0.12, 0.08, 0.1);
        lookWith(p, eyes(u), 0.1, 0);
      };
    })(),
  },

  CastLots: {
    label: 'Cast lots',
    group: 'Act',
    duration: 6,
    loop: false,
    fn: (() => {
      // on the knees before the cloth: the stones shaken between the closed hands with the face lifted, cast with a turn of
      // the wrist; then the body bends over them, a finger goes to one and to another, and it stays there and reads
      const T = RITES.Lots, shake = curve([[0, 0.6], [0.25, 1], [1.05, 1], [1.3, 0], [6, 0]]), cast = curve([[0, 0], [1.18, 0], [1.42, -0.25], [T.cast, 1], [2.0, 1], [2.45, 0], [6, 0]]);
      const over = curve([[0, 0], [T.cast, 0.25], [T.read, 1], [5, 1], [6, 0.82]]), finger = curve([[0, 0], [T.read, 0], [T.point - 0.1, 1], [4.75, 1], [5.4, 0], [6, 0]]), next = (t: number) => smoothstep(T.next - 0.35, T.next + 0.05, t);
      return (p: Pose, t: number) => {
        const s = clamp(shake(t), 0, 1), c = cast(t), o = over(t), f = clamp(finger(t), 0, 1), n = next(t), K = p.size, S = small(K), r = s * sin(t * 26), tap = f * (pulse(t, T.point, T.point + 0.12, T.point + 0.16, T.point + 0.32) + pulse(t, T.next + 0.1, T.next + 0.22, T.next + 0.26, T.next + 0.42));
        p.hips(0.01 * f, -0.5, 0.02, 8 + 27 * o + 6 * Math.max(0, c) * (1 - o), 0, 0);
        p.spine(6 + 29 * o - 3 * s - 5 * S * o, -5 * c * (1 - o) - 4 * f, 0);
        p.head(lerp(-13, 15, smoothstep(0.1, 0.8, o + Math.max(0, c))) + 2 * n * f, 4 * n * f, 0);
        p.arm('R', { ...REST, shrug: 3 + 3 * s });
        p.arm('L', { ...REST, shrug: 3 + 3 * s });
        // the two hands closed over the stones before the breast, going up and down with them
        const k = clamp(1 - smoothstep(1.2, 1.5, t), 0, 1);
        const held: V3 = [-0.012, 0.79 * K + 0.018 * r, 0.27], swing: V3 = mix3([-0.2, 0.5, 0.3], [-0.03, 0.27, 0.47], clamp(c, 0, 1)), lap: V3 = [-0.17, 0.53 * K, 0.2];
        const one: V3 = [-0.1, 0.035 + 0.04 * (1 - tap), CLOTH[2] + 0.05], two: V3 = [0.05, 0.035 + 0.04 * (1 - tap), CLOTH[2] + 0.06];
        const out = pulse(t, 1.24, 1.5, 1.95, 2.45), right = mix3(mix3(mix3(lap, swing, out), held, k), mix3(one, two, n), f);
        p.reach('R', { at: at('R', right, K), space: 'world', point: f > 0.5 ? 'pinch' : 'grip', elbow: [0.9, -0.5, -0.3], roll: lerp(lerp(-40, 62, k), 30 * clamp(c, 0, 1) - 45, out * (1 - k)) });
        const left = mix3([0.17, 0.53 * K, 0.2], [0.03, held[1] + 0.05 + 0.012 * r, 0.275], k);
        p.reach('L', { at: at('L', left, K), space: 'world', point: 'grip', elbow: [0.9, -0.5, -0.3], roll: lerp(-60, -52, k) });
        const open = smoothstep(T.cast - 0.1, T.cast + 0.02, t);
        p.fingers('R', lerp(lerp(0.72, 0.08, open), 0.8, f), lerp(lerp(0.72, 0.06, open), 0.04, f), 0.5);
        p.fingers('L', lerp(0.2, 0.55, k));
        p.foot('L', { x: 0.1, z: -0.65, pitch: 75, yaw: -3 });
        p.foot('R', { x: -0.1, z: -0.65, pitch: 75, yaw: -3 });
      };
    })(),
  },

  Shake: {
    label: 'Shake a rattle',
    group: 'Act',
    duration: 2,
    loop: true,
    fn: (() => {
      // eight shakes from the wrist beside the shoulder, every other one the stronger, over two steps from foot to foot: the
      // knees give on the beat and the head goes with it; the other hand keeps the time in the air
      const eyes = looks(2, [0, 0, 2], [1.0, 10, -3]);
      return (p: Pose, _t: number, u: number) => {
        const w = u * 8 * TAU, big = 1 - 0.3 * (0.5 - 0.5 * cos(w / 2)), r = big * sin(w), late = big * sin(w - 0.7), sway = sin(u * TAU), dip = 0.5 - 0.5 * cos(u * 4 * TAU);
        stand(p);
        p.hips(0.034 * sway, -0.045 - 0.022 * dip, 0, 3 + dip, 3 * sway, 2.4 * sway);
        p.spine(3 + 1.5 * dip, 4 * sway, -3 * sway);
        p.head(1 + 3 * dip, -5 * sway, 2 * sway);
        p.arm('R', { ...REST, shrug: 6 });
        p.reach('R', { at: [0.27 + 0.004 * r, 0.03 + 0.02 * late + 0.012 * dip, 0.29 + 0.028 * r], space: 'body', point: 'grip', elbow: [0.8, -1, 0] });
        const e = (62 - 24 * r) * DEG;
        p.grip('R', { up: unit([0.1, sin(e), cos(e)]), fwd: unit([0, -cos(e), sin(e)]) });
        p.arm('L', { ...REST, shrug: 3 });
        p.reach('L', { at: [0.23, -0.1 + 0.03 * dip, 0.28 + 0.01 * sway], space: 'body', elbow: [0.8, -1, 0], roll: -30 + 8 * sway });
        p.fingers('R', 0.95).fingers('L', 0.35);
        p.foot('L', { x: 0.1, z: 0.02, yaw: 14, pitch: 12 * Math.max(0, -sway) });
        p.foot('R', { x: -0.1, z: -0.02, yaw: 14, pitch: 12 * Math.max(0, sway) });
        lookWith(p, eyes(u), 0.1, 0);
      };
    })(),
  },

  HoldRegalia: {
    label: 'Hold the crook and the flail',
    group: 'Act',
    duration: 6,
    loop: true,
    fn: (() => {
      // upright and very still, the forearms crossed on the breast, a thing of office in either fist and each laid back to the
      // shoulder on the far side: only the breath moves them, and the eyes go along the crowd
      const eyes = looks(6, [0, -11, 1], [2.6, 11, 1], [5.2, -11, 1]), weight = shifts(6, [1.4, 0.2], [4.4, -0.2]);
      return (p: Pose, t: number, u: number) => {
        const b = breath(u, 2);
        stand(p);
        p.hips(0, -0.008, 0, -1, 0, 0);
        shiftWith(p, weight(t), 0.004);
        p.spine(-3 - 1.1 * b, 0, 0);
        p.head(-3 + 0.4 * b, 0, 0);
        p.arm('L', { ...REST, shrug: 3 });
        p.arm('R', { ...REST, shrug: 3 });
        // (the right forearm lies over the left)
        p.reach('L', { at: [-0.13, 0.115, 0.13], space: 'chest', point: 'grip', elbow: [0.7, -1, -0.2] });
        p.grip('L', { up: unit([-0.34, 1, -0.12]), fwd: unit([-0.35, 0.1, 1]) });
        p.reach('R', { at: [-0.12, 0.13, 0.225], space: 'chest', point: 'grip', elbow: [0.7, -1, 0.3] });
        p.grip('R', { up: unit([0.34, 1, -0.2]), fwd: unit([0.35, 0.18, 1]) });
        p.fingers('both', 0.95);
        lookWith(p, eyes(u), 0.12, 0);
      };
    })(),
  },
};

/** What is done to the parts of the things in them. */
export const RITE_PARTS: Record<string, GunWork[]> = {
  ShoulderFire: [{ prop: 'rocketlauncher', part: 'rocket', keys: [[0, 0]], gone: [[RITES.ShoulderFire.launch, 2.61]] }],
  SwingCenser: [{ prop: 'censer', part: 'swing', keys: beats(32, 3.2, pendulum) }],
  CastLots: [{ prop: 'runecloth', part: 'cast', keys: [[0, 0]], gone: [[0, RITES.Lots.cast + 0.12]] }],
};

/** What stands where it is done. */
export const RITE_PLACES: Record<string, ClipPlace[]> = {
  CastLots: [{ thing: 'ground: the cloth the lots fall on', at: CLOTH, prop: 'runecloth' }],
};

/** Their moments. */
export const RITE_MARKS: Record<string, ClipMark[]> = {
  ShoulderFire: [{ t: RITES.ShoulderFire.launch, kind: 'launch', bone: 'RightHand' }],
  CastLots: [{ t: RITES.Lots.cast, kind: 'release', bone: 'RightHand' }],
};

