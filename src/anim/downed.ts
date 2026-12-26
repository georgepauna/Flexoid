import { clamp, lerp, smoothstep, TAU } from '../core/math';
import type { ClipDef, ClipMark } from './gait';
import { mixPose } from './handle';
import { curve, Pose } from './pose';
import { dropped, REST } from './story';
import { fr, hand } from './view';

/**
 * Down but alive: sat back on the ground with a pistol still up, dragging along backwards behind it, and brought back
 * on the feet by somebody or alone. `ReviveGive` and `ReviveTake` are one act of two: started together, with the one who
 * gives beside the one who is down (`REVIVE`), they have their hands on each other at the same moments.
 */
type V3 = [number, number, number];
const sin = Math.sin;
const pulse = (t: number, a: number, b: number, c: number, d: number) => smoothstep(a, b, t) * (1 - smoothstep(c, d, t));
const mix = (a: V3, b: V3, k: number): V3 => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
/** A place of the world's, in metres whoever plays it, for a reach of that side (x to the figure's left). */
const spot = (p: Pose, side: 'L' | 'R', v: V3): V3 => [((side === 'L' ? 1 : -1) * v[0]) / p.size, v[1] / p.size, v[2] / p.size];

/**
 * Sat back on the seat and the left hand, the left leg out and no use, the right drawn up; the pistol ahead on one arm.
 * `b` the breath, `up` 0..1 the pistol up on its target (0: down on the thigh), `kick` that of a shot.
 */
function down(p: Pose, b = 0, up = 1, kick = 0): void {
  p.hips(0.01, -0.93, -0.36, -34 - 0.8 * b, 4, 3);
  p.spine(15 + 1.6 * b - 2 * kick, -4, -3);
  p.head(20 - 1.2 * b, 0, -2);
  p.arm('L', { ...REST, shrug: 12, wrist: [-58, 0, 0] }).arm('R', { ...REST, shrug: 6 + 3 * kick });
  p.reach('L', { at: [0.33, 0.075, -0.68], space: 'world', elbow: [0.6, -0.2, -1] });
  hand(p, 'R', fr([-0.06, lerp(-0.42, -0.1, up) + 0.03 * kick + 0.003 * b, lerp(0.34, 0.47, up) - 0.04 * kick], [lerp(0.35, 0, up), lerp(-0.45, 0, up) + 0.2 * kick, 1]), [0.7, -1, -0.1]);
  p.fingers('R', 0.9, 0.46).fingers('L', 0.12);
  p.foot('L', { x: 0.1, z: 0.52, pitch: -52, yaw: 24 });
  p.foot('R', { x: -0.08, z: 0.13, pitch: 0, yaw: 8 });
}
/** Low over the feet, on the way up. */
function low(p: Pose): void {
  p.hips(0, -0.5, -0.1, 34, 0, 0);
  p.spine(22, 0, 0);
  p.head(-14, 0, 0);
  p.arm('L', { ...REST, swing: 30 }).arm('R', { ...REST, swing: 26 });
  p.fingers('both', 0.45);
  p.foot('L', { x: 0.07, z: 0.03, yaw: 18, pitch: 16 });
  p.foot('R', { x: -0.07, z: -0.02, yaw: 14 });
}
function up(p: Pose): void {
  p.hips(0, -0.03, 0, 2, 0, 0);
  p.arm('L', REST).arm('R', REST);
  p.fingers('both', 0.45);
  p.foot('L', { x: 0.06, z: 0.02, yaw: 18 });
  p.foot('R', { x: -0.06, z: -0.02, yaw: 14 });
}
/** From down to standing: `a` over the feet, `b` straight. The pistol stays in the right hand. */
function rising(p: Pose, a: number, b: number): void {
  mixPose(p, low, a);
  mixPose(p, up, b);
}

/** How the two of a revival stand: the one who gives this far to the left and ahead of the spot of the one who is down (metres at 1.75 m), turned this many degrees to its left (-90: facing its left side). */
export const REVIVE = { left: 0.68, ahead: -0.14, yaw: -90 };
/** The moments both have: the hand laid on, the needle in, out, hand in hand, on the way up, let go. */
const RV = { on: 0.75, dose: 1.35, out: 1.95, grip: 2.75, pull: 2.95, stand: 4.05, off: 4.3, all: 4.9 };
/** Where the two hands have each other, from the spot of the one who is down: metres, to its left, up, ahead. */
const clasp = (t: number): V3 => {
  const k = smoothstep(RV.pull, RV.stand, t);
  return [0.32 - 0.02 * k, 0.6 + 0.45 * k, lerp(-0.12, 0.33, smoothstep(0, 0.55, k))];
};
/** A place of the one who is down as the one beside has it. */
const beside = (v: V3): V3 => [v[2] - REVIVE.ahead, v[1], REVIVE.left - v[0]];

export const DOWNED: Record<string, ClipDef> = {
  DownFall: {
    label: 'Shot down, but alive', group: 'Fight', duration: 1.35, loop: false, holds: true, body: 0, sized: true,
    fn: (p, t) => {
      // the legs go, the seat meets the ground, the hand is thrown back to catch the rest; then the pistol comes up
      const k = dropped(t - 0.08, 0.62, 2.2), hit = clamp(1 - Math.abs(t - 0.74) / 0.16, 0, 1), aim = smoothstep(0.8, 1.25, t);
      up(p);
      mixPose(p, (q) => {
        q.hips(0, -0.42, -0.2, 6, 0, 3), q.spine(26, 0, 0), q.head(18, 0, 0);
        q.arm('L', { ...REST, raise: -50, swing: -24, elbow: 24 }).arm('R', { ...REST, swing: 34, elbow: 62 });
        q.foot('L', { x: 0.09, z: 0.1, yaw: 20 }), q.foot('R', { x: -0.07, z: 0.04, yaw: 12 });
      }, smoothstep(0, 0.4, t));
      mixPose(p, (q) => down(q, 0, aim), smoothstep(0.26, 0.74, t));
      p.hipsOffset.y = lerp(-0.03, -0.93, k);
      p.spine(15 + 12 * hit + 16 * pulse(t, 0, 0.18, 0.34, 0.7), -4 * k, -3 * k);
    },
  },
  DownAim: {
    label: 'Down, with a pistol', group: 'Ranged', duration: 4, loop: true, body: 0, sized: true,
    fn: (p, _t, u) => down(p, sin(u * TAU * 3), 1 - 0.05 * (1 + sin(u * TAU))),
  },
  DownFire: {
    label: 'Fire, down', group: 'Ranged', duration: 0.45, loop: false, body: 0, sized: true,
    fn: (() => {
      const kick = curve([[0, 0], [0.05, 1], [0.16, 0.5], [0.45, 0]]);
      return (p: Pose, t: number) => down(p, 0, 0.95, kick(t));
    })(),
    works: [{ part: 'trigger', keys: [[0, 1], [0.08, 1], [0.18, 0]] }, { part: 'bolt', keys: [[0, 0], [0.034, 1], [0.05, 1], [0.1, 0]] }],
  },
  DownDrag: {
    label: 'Down, dragging along backwards', group: 'Move', duration: 1.6, loop: true, speed: 0.3, heading: 180, body: 0, sized: true,
    fn: (p, _t, u) => {
      // the good leg shoves and the arm behind hauls; both stay on their spot of the ground while the body goes from
      // them, and are fetched one after the other. The other leg comes along on its heel
      const way = (0.3 * 1.6) / 0.9, STAND = 0.66;
      const step = (v: number): [number, number] => { const w = ((v % 1) + 1) % 1; return w < STAND ? [w / STAND - 0.5, 0] : [0.5 - smoothstep(STAND, 1, w), sin((Math.PI * (w - STAND)) / (1 - STAND))]; };
      const [f, fy] = step(u), [h, hy] = step(u + 0.42), shove = sin(u * TAU);
      down(p, 0, 1);
      const g = way * STAND;
      p.hipsOffset.y += 0.012 * Math.max(0, shove);
      p.spine(16 + 3 * shove, -4 + 3 * sin(u * TAU + 1), -3 + 3 * sin(u * TAU - 0.6));
      p.head(20 - 3 * shove, 3 * sin(u * TAU + 0.6), -2);
      p.reach('L', { at: [0.33 + 0.03 * hy, 0.075 + 0.07 * hy, -0.72 + g * 0.9 * h], space: 'world', elbow: [0.6, -0.2, -1] });
      p.foot('R', { x: -0.08, z: 0.2 + g * f, y: 0.05 * fy, pitch: 8 * fy, yaw: 8 });
    },
  },
  DownRise: {
    label: 'Get up, from being down', group: 'Fight', duration: 2.3, loop: false, body: 0, sized: true,
    fn: (p, t) => {
      // the pistol let down, a shove off the hand behind, over the feet and up, the bad leg last
      const over = smoothstep(0.55, 1.25, t), rise = smoothstep(1.2, 2.05, t);
      down(p, 0, 1 - smoothstep(0, 0.4, t));
      p.spine(15 + 14 * pulse(t, 0.3, 0.6, 0.9, 1.3), -4, -3);
      p.foot('L', { x: 0.1, z: lerp(0.52, 0.03, smoothstep(0.35, 0.8, t)), y: 0.05 * pulse(t, 0.35, 0.5, 0.62, 0.8), pitch: lerp(-52, 0, smoothstep(0.35, 0.7, t)), yaw: 24 });
      rising(p, over, rise);
      p.reachOver('L', { at: [0.33, 0.075, -0.68], space: 'world', elbow: [0.6, -0.2, -1], mix: 1 - smoothstep(0.75, 1.05, t) });
    },
  },

  ReviveTake: {
    label: 'Brought back on the feet', group: 'Act', duration: RV.all, loop: false, body: 0, sized: true, with: [{ clip: 'ReviveGive', ...REVIVE }],
    fn: (p, t) => {
      const eased = smoothstep(0.1, 0.7, t), sting = pulse(t, RV.dose - 0.02, RV.dose + 0.06, RV.dose + 0.2, RV.out), better = smoothstep(RV.out, RV.grip, t), over = smoothstep(RV.pull, 3.55, t), rise = smoothstep(3.45, RV.stand + 0.1, t);
      // the pistol down on the thigh, the face to the one who has come; the needle; a hand held up, and pulled up by it
      down(p, 0.6 * sin(t * 5) * (1 - better), 1 - smoothstep(0.05, 0.6, t));
      p.spine(15 - 7 * eased + 9 * sting + 9 * better, -4 + 8 * eased, -3);
      p.head(20 - 6 * eased + 8 * sting, 38 * eased, -2 - 4 * eased);
      p.foot('L', { x: 0.1, z: lerp(0.52, 0.05, smoothstep(2.3, 2.85, t)), y: 0.05 * pulse(t, 2.3, 2.5, 2.65, 2.85), pitch: lerp(-52, 0, smoothstep(2.3, 2.7, t)), yaw: 24 });
      rising(p, over, rise);
      const look = 1 - smoothstep(RV.off, RV.all - 0.1, t);
      if (over > 0) p.head(lerp(14, 0, rise), 38 * look, 0);
      p.reachOver('L', { at: spot(p, 'L', clasp(t)), space: 'world', point: 'grip', elbow: [1, -0.8, -0.6], roll: 20, mix: pulse(t, 2.4, RV.grip, RV.off, RV.all - 0.1) });
      p.fingers('L', lerp(0.12, 0.75, pulse(t, RV.grip - 0.1, RV.grip + 0.06, RV.off - 0.04, RV.off + 0.1)));
    },
  },
  ReviveGive: {
    label: 'Bring somebody back on the feet', group: 'Act', duration: RV.all, loop: false, body: 0, sized: true, with: [{ clip: 'ReviveTake', left: 0.14, ahead: 0.68, yaw: 90 }],
    fn: (p, t) => {
      // down on the right knee beside them, a hand laid on them; the injector to the chest; then hand in hand, and up
      const kneel = smoothstep(0.05, 0.62, t) * (1 - smoothstep(RV.pull + 0.1, RV.stand, t)), lean = pulse(t, 0.4, 0.8, RV.grip, RV.stand - 0.2), dose = pulse(t, RV.dose - 0.35, RV.dose, RV.out, RV.out + 0.3), pull = pulse(t, RV.pull, RV.pull + 0.3, RV.stand - 0.2, RV.off);
      up(p);
      mixPose(p, (q) => {
        q.hips(-0.01, -0.515, 0.02, 14, 0, 0), q.spine(16, 0, 0), q.head(16, 0, 0);
        q.foot('L', { x: 0.03, z: 0.44, yaw: 8 }), q.foot('R', { x: -0.03, z: -0.6, pitch: 75, yaw: 4 });
      }, kneel);
      p.spine(16 * kneel + 12 * lean - 16 * pull, -20 * lean + 8 * pull, 0);
      p.head(16 * kneel - 4 * pull, lerp(0, -8, lean) + 10 * pull, 0);
      const shoulder = beside([0.16, 0.42, -0.34]), chest = beside([0.09, 0.6, -0.46]), pouch: V3 = [-0.24, 0.6, 0.3];
      // (the arms hang from a chest that is bent over: down, not back)
      p.arm('L', { ...REST, swing: -5 + 42 * kneel }).arm('R', { ...REST, swing: -5 + 46 * kneel });
      p.reach('L', { at: spot(p, 'L', shoulder), space: 'world', elbow: [0.8, -1, 0], roll: -40, mix: pulse(t, 0.35, RV.on, 2.3, 2.8) });
      p.reachOver('L', { at: spot(p, 'L', beside(clasp(t))), space: 'world', point: 'grip', elbow: [0.6, -1, -0.2], roll: 20, mix: pulse(t, 2.35, RV.grip, RV.off, RV.all - 0.1) });
      p.reach('R', { at: spot(p, 'R', mix(pouch, chest, dose)), space: 'world', elbow: [0.9, -0.6, -0.4], roll: -30, mix: pulse(t, 0.45, 0.85, 2.3, 2.6) });
      p.fingers('L', lerp(0.2, 0.75, pulse(t, RV.grip - 0.1, RV.grip + 0.06, RV.off - 0.04, RV.off + 0.1))).fingers('R', lerp(0.45, 0.8, pulse(t, 0.6, 0.85, 2.15, 2.4)));
    },
  },
};

const LH = 'LeftHand' as const, RH = 'RightHand' as const;
export const DOWNED_MARKS: Record<string, ClipMark[]> = {
  DownFall: [{ t: 0, kind: 'struck', bone: 'Chest' }, { t: 0.7, kind: 'land', bone: 'Hips' }],
  DownFire: [{ t: 0, kind: 'launch', bone: RH }],
  DownDrag: [{ t: 1.55, kind: 'step', bone: 'RightFoot' }],
  DownRise: [{ t: 0.72, kind: 'step', bone: 'LeftFoot' }],
  ReviveGive: [{ t: RV.on, kind: 'reach', bone: LH }, { t: 0.8, kind: 'take', bone: RH }, { t: RV.dose, kind: 'reach', bone: RH }, { t: RV.out, kind: 'release', bone: RH }, { t: 2.3, kind: 'stow', bone: RH }, { t: RV.grip, kind: 'reach', bone: LH }, { t: RV.off, kind: 'release', bone: LH }],
  ReviveTake: [{ t: RV.dose, kind: 'struck', bone: 'Chest' }, { t: RV.grip, kind: 'reach', bone: LH }, { t: 2.77, kind: 'step', bone: 'LeftFoot' }, { t: RV.off, kind: 'release', bone: LH }],
};
