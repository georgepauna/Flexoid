import { Quaternion, Vector3 } from 'three';
import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { GUNS } from '../props/gundata';
import type { ClipDef, ClipMark } from './gait';
import { curve, Pose } from './pose';
import { REST } from './story';
import { fr, Frame3, gunOf, hand, handOn, moved, on, path, VIEW } from './view';

/**
 * The same guns in the hands of a whole figure, as everybody else sees it: held on a target, leant out of cover, fired
 * blind over it, kept in one hand while the other throws or talks into a radio, and a door kicked in or blown. Posed as
 * the view clips are (`view.ts`): the gun as a thing in metres, the hands where they are on that gun (`armed`).
 *
 * `AimGun` faces ahead with the hips and turns only the trunk, so it lies over any gait ('upper') and an `Aimer`
 * (`world/aim.ts`) can put its barrel on a line: that is what `AimRifle`, drawn out of a turned stance, cannot do.
 */
type V3 = [number, number, number];
const sin = Math.sin;

/** Behind the gun: the chest turned side-on to it, the head over the stock, looking along it. `k` 0..1 the kick of a shot. */
function behind(p: Pose, long: boolean, k = 0, b = 0): void {
  p.spine(7 - 3 * k + 0.5 * b, long ? -33 - 2 * k : -6, 0);
  p.head(1 + 2 * k, long ? 32 : 6, long ? -7 : 0);
  p.arm('L', { ...REST, shrug: 5 }).arm('R', { ...REST, shrug: 9 + 4 * k });
}
/** The gun on a line with the eyes, a hand under them so that the face is over the stock and not in it. */
const aimed = (id: ReturnType<typeof gunOf>, k = 0, b = 0): Frame3 => {
  const g = GUNS[id];
  return g.long ? fr([-0.07, -g.eye[1] - 0.045 + 0.012 * k + 0.002 * b, 0.15 - 0.035 * k], [0.0, 0.05 * k, 1], [0.06, 1, 0]) : fr([-0.01, -g.eye[1] - 0.035 + 0.03 * k + 0.002 * b, 0.42 - 0.05 * k], [0, 0.22 * k, 1]);
};
/** Both hands on it. */
function hold(p: Pose, g: Frame3, l: Frame3 | null, o: { pull?: number; curl?: number; space?: 'view' | 'body'; elbowL?: V3; elbowR?: V3 } = {}): void {
  hand(p, 'R', g, o.elbowR ?? [0.9, -0.8, -0.3], 0, o.space);
  if (l) hand(p, 'L', l, o.elbowL ?? [0.5, -1, 0], 60, o.space);
  p.fingers('R', 0.9, (o.pull ?? 0) < 0 ? 0.2 : 0.46).fingers('L', o.curl ?? 0.72);
}
/** `sink` 0..1: the muzzle let down a little, for a look over it. */
export function aim(p: Pose, k = 0, b = 0, id = gunOf(p), sink = 0): void {
  const up = aimed(id, k, b), g = sink ? on(up, fr([0, -0.07 * sink, 0.015 * sink], [0, -0.16 * sink, 1])) : up;
  behind(p, GUNS[id].long, k, b);
  hold(p, g, on(g, handOn(id, 'fore')));
}
/** Standing to it: the left foot ahead, the weight on both, the hips square to the target. */
export function ready(p: Pose, k = 0): void {
  p.hips(0, -0.075, 0.01 - 0.03 * k, 4 - 2 * k, 0, 0);
  p.foot('L', { x: 0.05, z: 0.19, yaw: 4 });
  p.foot('R', { x: -0.07, z: -0.2, yaw: 30, pitch: 9 });
}
/** Low across the body, its muzzle to the ground ahead and to the left: where a gun is while the other hand is busy, from the chest. */
const LOW = fr([-0.12, -0.13, 0.2], [0.5, -0.5, 0.75], [0.25, 1, 0.2]), LOW_PISTOL = fr([-0.13, -0.18, 0.24], [0.2, -0.75, 0.65], [0, 0.6, 0.8]);

const lean = (side: 1 | -1): ClipDef['fn'] => (p, _t, u) => {
  // round the edge of a wall on that side: the foot of it a step out, the weight and the chest over it, the gun and the eye
  // out past the edge and nothing else; the other leg stays behind the wall
  const b = sin(u * TAU * 2);
  aim(p, 0, b);
  p.hips(0.2 * side, -0.13, 0.01, 4, 0, -7 * side);
  p.q.Spine.premultiply(rollZ(-9 * side));
  p.q.Chest.premultiply(rollZ(-9 * side));
  p.q.Neck.premultiply(rollZ(9 * side));
  p.foot('L', { x: side > 0 ? 0.24 : 0.02, z: 0.16, yaw: side > 0 ? 14 : 4 });
  p.foot('R', { x: side > 0 ? -0.05 : -0.26, z: -0.16, yaw: side > 0 ? 24 : 34, pitch: side > 0 ? 16 : 4 });
};
const rollZ = (deg: number) => new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), (deg * Math.PI) / 180);

/** How high the top of the cover is that `BlindFire` fires over, for a figure of 1.75 m, metres; the gun is just over it. */
export const BLIND_COVER = 1.12;

export const SOLDIER: Record<string, ClipDef> = {
  AimGun: {
    label: 'Aim, the hips ahead', group: 'Ranged', duration: 3, loop: true, body: 0, sized: true, armed: true,
    fn: (p, _t, u) => (ready(p), aim(p, 0, sin(u * TAU * 2))),
  },
  FireGun: {
    label: 'Fire, the hips ahead', group: 'Ranged', duration: 0.3, loop: true, body: 0, sized: true, armed: true,
    fn: (() => {
      const kick = curve([[0, 0], [0.15, 1], [0.5, 0.3], [0.8, 0]], true);
      return (p: Pose, _t: number, u: number) => (ready(p, kick(u)), aim(p, kick(u)));
    })(),
    works: [{ part: 'trigger', keys: [[0, 1], [0.1, 1], [0.2, 0]] }, { part: 'bolt', keys: [[0, 0], [0.034, 1], [0.05, 1], [0.1, 0]] }],
  },
  LeanLeft: { label: 'Lean out to the left', group: 'Ranged', duration: 3, loop: true, body: 0, sized: true, armed: true, fn: lean(1) },
  LeanRight: { label: 'Lean out to the right', group: 'Ranged', duration: 3, loop: true, body: 0, sized: true, armed: true, fn: lean(-1) },

  BlindFire: {
    label: 'Fire blind over cover', group: 'Ranged', duration: 0.4, loop: true, body: 0, sized: true, armed: true,
    fn: (() => {
      const kick = curve([[0, 0], [0.12, 1], [0.45, 0.3], [0.8, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        // down behind it on the haunches, the head between the shoulders, the gun held up over the edge and nothing to look along
        const id = gunOf(p), k = kick(u);
        p.hips(0, -0.5, -0.1, 14 - k, 0, 0);
        p.spine(16 - 2 * k, 0, 0);
        p.head(18 + 2 * k, 14, 0);
        p.arm('L', { ...REST, shrug: 18 }).arm('R', { ...REST, shrug: 18 });
        const g = GUNS[id].long ? fr([-0.13, 0.46 + 0.012 * k, 0.2 - 0.03 * k], [0.12, -0.12 + 0.05 * k, 1], [1.2, 1, 0]) : fr([-0.03, 0.46 + 0.02 * k, 0.3 - 0.03 * k], [0, -0.1 + 0.15 * k, 1]);
        hold(p, g, on(g, handOn(id, 'fore')), { space: 'body', elbowR: [1, 0.7, -0.6], elbowL: [1, 0.3, -0.3] });
        p.foot('L', { x: 0.1, z: 0.14, yaw: 14 });
        p.foot('R', { x: -0.1, z: -0.2, yaw: 18, pitch: 42 });
      };
    })(),
    works: [{ part: 'trigger', keys: [[0, 1], [0.1, 1], [0.2, 0]] }, { part: 'bolt', keys: [[0, 0], [0.034, 1], [0.05, 1], [0.1, 0]] }],
  },

  ThrowGun: {
    label: 'Throw, a gun in the other hand', group: 'Ranged', duration: 1.75, loop: false, body: 0, sized: true, armed: true,
    fn: (() => {
      // the times of `ViewThrow`: to the belt 0.4, the pin 0.72, thrown 1.2
      const wind = curve([[0, 0], [0.75, 0], [1.04, 1], [1.12, 1], [1.3, -0.65], [1.75, 0]]), hips = curve([[0, 0], [0.72, 0], [0.98, 1], [1.05, 1], [1.22, -0.8], [1.75, 0]]), go = curve([[0, 0], [1.02, 0], [1.24, 1], [1.4, 1], [1.75, 0]]);
      return (p: Pose, t: number) => {
        const id = gunOf(p), long = GUNS[id].long, w = wind(t), h = hips(t), f = go(t), busy = smoothstep(0, 0.3, t) * (1 - smoothstep(1.4, 1.75, t));
        ready(p);
        p.hips(0.03 * h, -0.075 - 0.03 * Math.abs(h), 0.01 - 0.07 * Math.max(0, h) + 0.09 * f, 4 - 5 * Math.max(0, h) + 7 * f, 12 * h, 0);
        p.spine(7 - 9 * Math.max(0, w) + 10 * f, lerp(long ? -33 : -6, 4, busy) + 24 * w, 0);
        p.head(1 + 4 * f, lerp(long ? 32 : 6, -4, busy) - 30 * w, 0);
        p.arm('L', { ...REST, shrug: 5 + 8 * Math.max(0, w) }).arm('R', { ...REST, shrug: 6 });
        const low = long ? LOW : LOW_PISTOL, start = path([[0, aimed(id)], [0.3, aimed(id)], [1.75, aimed(id)]]);
        hold(p, start(t), on(start(t), handOn(id, 'fore')), { pull: -1 });
        // (the gun's aim is before the eyes and what it does meanwhile from the chest: the one gives way to the other)
        const K = p.size, up = new Vector3(0, 1, 0).applyQuaternion(low.q), fw = new Vector3(0, 0, 1).applyQuaternion(low.q), at0 = start(t);
        p.reachOver('R', { at: [-low.p.x / K, low.p.y / K, low.p.z / K], space: 'body', point: 'grip', elbow: [0.9, -1, -0.4], mix: busy });
        const uq = new Vector3(0, 1, 0).applyQuaternion(at0.q).lerp(up, busy), fq = new Vector3(0, 0, 1).applyQuaternion(at0.q).lerp(fw, busy);
        p.grip('R', { up: uq.toArray(), fwd: fq.toArray(), lead: 'fwd' });
        const belt: V3 = [0.2, -0.33, 0.06], pin: V3 = [0.02, -0.02, 0.3], back: V3 = [0.33, 0.28, -0.16], off: V3 = [0.16, 0.42, 0.34], after: V3 = [-0.08, -0.08, 0.42];
        const seg = curve3([[0.02, belt], [0.36, belt], [0.4, belt], [0.66, pin], [0.74, pin], [1.04, back], [1.1, back], [1.2, off], [1.36, after], [1.42, after]]);
        p.reachOver('L', { at: seg(t), space: 'body', elbow: [1, -0.5 + 0.5 * Math.max(0, w), -0.3], roll: 20 * Math.max(0, w), mix: smoothstep(0, 0.3, t) * (1 - smoothstep(1.4, 1.72, t)) });
        const open = smoothstep(1.17, 1.22, t) * (1 - smoothstep(1.5, 1.7, t));
        p.fingers('L', 0.75 - 0.6 * open);
        p.grips.L = null;
        // the step into it comes back as the gun goes up again
        p.foot('L', { x: 0.05, z: 0.19 + 0.1 * smoothstep(1.0, 1.18, t) * (1 - smoothstep(1.45, 1.7, t)), y: 0.05 * (bump(t, 1.0, 1.18) + bump(t, 1.45, 1.7)), yaw: 4 });
        p.foot('R', { x: -0.07, z: -0.2, yaw: 30, pitch: 9 + 26 * f });
      };
    })(),
    works: [{ part: 'pin', keys: [[0, 0], [0.72, 0], [0.84, 1]], gone: [[0.86, 9]] }, { part: 'lever', keys: [[0, 0], [1.2, 0], [1.26, 1]] }],
  },

  RadioGun: {
    label: 'On the radio, a gun in the other hand', group: 'Ranged', duration: 4, loop: true, body: 0, sized: true, armed: true,
    fn: (p, _t, u) => {
      // the thumb on the switch at the shoulder and the mouth down to it, the gun low in its own hand; the eyes stay up
      const id = gunOf(p), a = u * TAU, long = GUNS[id].long, word = sin(3 * a) * 0.5 + sin(5 * a + 1) * 0.5;
      p.hips(0.02 + 0.008 * sin(a), -0.045, 0, 3, 0, 1.5);
      p.spine(5 + 0.5 * sin(2 * a), -6, -1.5);
      p.head(7 + 1.2 * word, 24 + 2 * sin(a - 0.4), 7);
      p.arm('L', { ...REST, shrug: 9 }).arm('R', { ...REST, shrug: 4 });
      hand(p, 'R', moved(long ? LOW : LOW_PISTOL, [0, 0.004 * sin(2 * a), 0]), [0.9, -1, -0.4], 0, 'body');
      p.reach('L', { at: [0.13, 0.135, 0.17], space: 'body', elbow: [0.9, -1, 0.15], roll: 10 });
      p.fingers('R', 0.9, 0.2).fingers('L', 0.62, 0.45);
      p.foot('L', { x: 0.07, z: 0.1, yaw: 12 });
      p.foot('R', { x: -0.07, z: -0.12, yaw: 26 });
    },
  },

  KickDoor: {
    label: 'Kick a door in', group: 'Fight', duration: 1.35, loop: false, body: 0, sized: true, armed: true,
    fn: (() => {
      const up = curve([[0, 0], [0.12, 0], [0.34, 1], [0.62, 1], [0.95, 0], [1.35, 0]]), over = curve([[0, 0], [0.24, 1], [0.8, 1], [1.05, 0], [1.35, 0]]), ext = curve([[0, 0], [0.4, 0], [0.52, 1.04], [0.6, 1], [0.76, 0.1], [0.95, 0], [1.35, 0]]);
      return (p: Pose, t: number) => {
        // the gun drawn in across the chest, the whole weight put behind the sole beside the lock, and down into the stance again
        const id = gunOf(p), long = GUNS[id].long, k = up(t), w = over(t), e = ext(t);
        p.hips(0.075 * w, -0.075 + 0.01 * w - 0.02 * e, 0.01 + 0.13 * w - 0.02 * e, 4 - 20 * e - 4 * k, 12 * e, -4 * w);
        const g0 = aimed(id), port = long ? fr([-0.09, -0.02, 0.2], [0.72, 0.5, 0.5], [-0.3, 1, 0]) : fr([-0.08, 0.02, 0.26], [0.15, 0.8, 0.6], [0, 0.6, -0.8]);
        p.spine(lerp(7, 9, w) - 2 * e, lerp(long ? -33 : -6, -8 - 8 * e, w), 3 * w);
        p.head(1 + 8 * e, lerp(long ? 32 : 6, 6 - 2 * e, w), lerp(long ? -7 : 0, 0, w));
        p.arm('L', { ...REST, shrug: 6 }).arm('R', { ...REST, shrug: 8 });
        blendGun(p, id, g0, port, w);
        p.foot('L', { x: 0.05, z: 0.19, yaw: 4 + 10 * w });
        const z = -0.2 + 0.46 * k + 0.72 * e;
        p.foot('R', { x: lerp(-0.07, -0.02, w), z, y: 0.46 * k + 0.2 * e, pitch: lerp(9, 30 * (1 - e) - 68 * e, k), yaw: lerp(30, 6, k), free: 0 });
      };
    })(),
  },

  PlantCharge: {
    label: 'Stick a charge to a door', group: 'Ranged', duration: 2.3, loop: false, body: 0, sized: true, fine: true,
    fn: (p, t, u) => {
      // the hands are those of `ViewPlant`, moment for moment and at the same place before the eyes; the body goes in behind them
      VIEW.ViewPlant.fn(p, t, u);
      const push = curve([[0, 0], [0.55, 0], [0.8, 1], [1.0, 1], [1.3, 0.3], [2.3, 0]])(t), in_ = smoothstep(0, 0.5, t) * (1 - smoothstep(1.7, 2.3, t));
      // (over the foot that stays while the other steps)
      const step = pulseOf(t, 0.04, 0.2, 0.42, 0.6) + pulseOf(t, 1.7, 1.85, 2.08, 2.28);
      p.hips(-0.075 * step, -0.04 - 0.05 * in_ - 0.02 * push, -0.1 * step + 0.02 * in_ + 0.03 * push, 3 * in_, 0, 0);
      p.foot('L', { x: 0.06, z: 0.02 + 0.14 * smoothstep(0.2, 0.5, t) * (1 - smoothstep(1.85, 2.15, t)), y: 0.04 * (bump(t, 0.2, 0.5) + bump(t, 1.85, 2.15)), yaw: 14 });
      p.foot('R', { x: -0.07, z: -0.03, yaw: 18, pitch: 6 * push });
    },
    works: [{ part: 'switch', keys: [[0, 0], [1.47, 0], [1.54, 1]] }],
  },
};

const pulseOf = (t: number, a: number, b: number, c: number, d: number): number => smoothstep(a, b, t) * (1 - smoothstep(c, d, t));
const bump = (t: number, a: number, b: number): number => (t <= a || t >= b ? 0 : sin((Math.PI * (t - a)) / (b - a)));
function curve3(keys: [number, V3][]): (t: number) => V3 {
  const c = [0, 1, 2].map((i) => curve(keys.map(([t, v]) => [t, v[i]] as [number, number])));
  return (t) => [c[0](t), c[1](t), c[2](t)];
}
/** Both hands on a gun that goes from a place before the eyes (0) to one from the chest (1). */
function blendGun(p: Pose, id: ReturnType<typeof gunOf>, eye: Frame3, body: Frame3, k: number): void {
  const K = p.size, l0 = on(eye, handOn(id, 'fore')), l1 = on(body, handOn(id, 'fore'));
  hold(p, eye, l0, { pull: k > 0.1 ? -1 : 0 });
  for (const [side, a, b] of [['R', eye, body], ['L', l0, l1]] as const) {
    const s = side === 'L' ? 1 : -1, q = a.q.clone().slerp(b.q, clamp(k, 0, 1));
    p.reachOver(side, { at: [(s * b.p.x) / K, b.p.y / K, b.p.z / K], space: 'body', point: 'grip', elbow: side === 'R' ? [0.9, -0.9, -0.3] : [0.6, -1, 0], roll: side === 'L' ? 60 : 0, mix: k });
    p.grip(side, { up: new Vector3(0, 1, 0).applyQuaternion(q).toArray(), fwd: new Vector3(0, 0, 1).applyQuaternion(q).toArray(), lead: 'fwd' });
  }
}

const L = 'LeftHand' as const, R = 'RightHand' as const;
export const SOLDIER_MARKS: Record<string, ClipMark[]> = {
  FireGun: [{ t: 0, kind: 'launch', bone: R }],
  BlindFire: [{ t: 0, kind: 'launch', bone: R }],
  ThrowGun: [{ t: 0.4, kind: 'take', bone: L }, { t: 0.72, kind: 'reach', bone: L }, { t: 1.18, kind: 'step', bone: 'LeftFoot' }, { t: 1.2, kind: 'launch', bone: L }, { t: 1.7, kind: 'step', bone: 'LeftFoot' }],
  KickDoor: [{ t: 0.52, kind: 'strike', bone: 'RightFoot' }, { t: 0.95, kind: 'step', bone: 'RightFoot' }],
  PlantCharge: [{ t: 0.5, kind: 'step', bone: 'LeftFoot' }, { t: 0.8, kind: 'reach', bone: R }, { t: 1.02, kind: 'release', bone: R }, { t: 1.47, kind: 'reach', bone: L }, { t: 2.15, kind: 'step', bone: 'LeftFoot' }],
};
