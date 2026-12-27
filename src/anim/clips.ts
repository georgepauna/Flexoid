import { AnimationClip, Matrix4, Quaternion, QuaternionKeyframeTrack, Vector3, VectorKeyframeTrack } from 'three';
import { BONE_INDEX, BONE_NAMES, BoneName, HANG_BONES, LAP_TURN } from '../core/bones';
import { GRIP_NAMES, gripFrame, Hand } from '../hold';
import { ClipCarried, Kept, mirrorBone, mirrorUse, underTails } from '../carry';
import { Rig } from '../core/rig';
import { clamp, DEG, lerp, smoothstep, TAU } from '../core/math';
import { aimGrip, curve, firmly, Frame, Pose, Solver, threaded } from './pose';
import { ClipDef, ClipInfo, ClipMark, ClipPlace, ClipToss, HandUse, leapFrom, Leaping, MarkKind, PoseFn, Workplace } from './gait';
import { GAIT, GAIT_NAMES, GAITS, GaitName } from './going';
import { mannerOf, paced, paceOf } from './manner';
import { SeatInfo, seatContacts, tossWays, turnArms } from './contact';
import { swingAll } from './hang';
import type { GesturePart } from './layer';
import type { PropId } from '../props';
import { pulse, STORY, swung, weigh } from './story';
import { breath, looks, lookWith, shifts, shiftWith } from './living';
import { AFOOT } from './afoot';
import { FACING } from './facing';
import { blow, strikes, WEAPONS } from './weapons';
import { DODGES, DODGE_MARKS } from './dodges';
import { FALLEN, FALLEN_MARKS } from './fallen';
import { STARVED, STARVED_MARKS } from './starved';
import { YIELDING, YIELDING_MARKS } from './yielding';
import { CUT_AT, PARTS, PARTS_MARKS } from './parts';
import { GATHERING, GATHERING_MARKS, GATHERING_PLACES } from './gathering';
import { SPELLS, SPELLS_MARKS } from './spells';
import { WEAKNESS, WEAKNESS_MARKS } from './weak';
import { STANDARD, STANDARD_MARKS, STANDARD_PLACES, STANDARDS } from './standard';
import { HURT, HURT_MARKS } from './hurt';
import { AHEAD, AHEAD_MARKS } from './ahead';
import { SKIRMISH, SKIRMISH_MARKS, SKIRMISH_PLACES, SKIRMISHED } from './skirmish';
import { STRIKES } from './strikes';
import { MOVES } from './moves';
import { ROPE_ENDS, ROPE_THROWS, ROPED } from './roped';
import { SOCIAL } from './social';
import { BASKET_BORNE, CHORES, CRATE_BORNE, deskAt, PAIL, SACK_BORNE, SACK_SHOULDER, SACK_STANDS, SACK_TIMES, SACK_TUGGED, TAKES, WORKPLACES as PLACED } from './chores';
import { COMBAT, track } from './combat';
import { VIEW, VIEW_MARKS } from './view';
import { PASTIME_CLIPS, PASTIME_MARKS, PASTIME_PARTS, PASTIME_PLACES, PASTIMES } from './pastimes';
import { ALOFT_CLIPS, ALOFT_MARKS, ALOFT_PARTS, ALOFT_PLACES } from './aloft';
import { GREETING_CLIPS, GREETING_MARKS, GREETING_PLACES } from './greetings';
import { ARTS, ARTS_CLIPS, ARTS_MARKS, ARTS_PARTS, ARTS_PLACES } from './arts';
import { RITE_CLIPS, RITE_MARKS, RITE_PARTS, RITE_PLACES, RITES } from './rites';
import { TRADE_CLIPS, TRADE_MARKS, TRADE_PARTS, TRADE_PLACES } from './trades';
import { BABY_BORNE, HEARTH_CLIPS, HEARTH_MARKS, HEARTH_PARTS, HEARTH_PLACES } from './hearth';
import { TOSSED, WORKED, WORKED_CLIPS, WORKED_MARKS, WORKED_PARTS, WORKED_PLACES } from './worked';
import { AFIELD, AFIELD_MARKS } from './afield';
import { BORNE_CLIPS } from './borne';
import { LAID, QUIET_CLIPS, TAKEN } from './quiet';
import { COMPANY_CLIPS, COMPANY_MARKS, COMPANY_PARTS, COMPANY_PLACES } from './company';
import { SOLDIER, SOLDIER_MARKS } from './soldier';
import { DOWNED, DOWNED_MARKS } from './downed';
import { flight, GRAVITY, LEG, settle } from './weight';
import { HANDLE } from './handle';
import { POCKETS } from './pockets';
import { clipCarry } from './carry';
import { aidLayer } from './aid';
import { bodily } from './bodily';
import { calming } from './calm';
import type { Aid } from '../limbs';
import { clipFace, mirrorFace } from './face';
import { eyeOf, mouthOf } from '../core/face';

import type { ClipGroup } from './gait';
export { whirlAt, whirlTurn } from './gait';
export type { ClipInfo, ClipGroup, ClipMark, ClipOther, ClipPlace, ClipTakes, ClipToss, ClipWhirl, GunWork, HandUse, MarkKind, Workplace } from './gait';
export { marksPassed } from './gait';
export type { ClipContacts, SeatInfo } from './contact';

const sin = Math.sin;
const cos = Math.cos;

/** A jump on the spot, `air` seconds off the ground from 0.7 on: sink into the legs, thrown up off them, tucked at the top of an arc, down through the knees, up again. `more`, 0..1: deeper into it and out of it, and tucked up further. */
function jump(air: number, more: number): PoseFn {
  const OFF = 0.7, ON = OFF + air, on = (k: number) => OFF + k * air, END = ON + 0.69 + 0.11 * more;
  const v = (0.5 * GRAVITY * air) / LEG; // the speed that keeps a body up that long
  const sunk = -0.38 - 0.08 * more, taken = -0.36 - 0.12 * more, tuck = 0.62 + 0.42 * more;
  const push = track([[0, -0.03, 0], [0.43, sunk, 0], [0.47, sunk, 0], [OFF, 0.04, v]]);
  const give = track([[ON, 0, -v - 0.09], [ON + 0.27, taken, 0], [END, -0.03, 0]]);
  const hipY = (t: number) => (t < OFF ? push(t) : t < ON ? flight(t, OFF, ON, 0.04, 0) : give(t));
  const footY = curve([[0, 0], [OFF, 0], [on(0.22), 0.2 + 0.1 * more], [on(0.5), tuck], [on(0.78), 0.3 + 0.1 * more], [ON, 0], [END, 0]]);
  const footP = curve([[0, 0], [0.52, 0], [OFF, 52], [on(0.26), 62], [on(0.78), 34], [ON, 16], [ON + 0.09, 0], [END, 0]]);
  const spread = curve([[0, 0.05], [OFF, 0.05], [on(0.5), 0.11], [ON, 0.09], [END, 0.05]]);
  const lean = curve([[0, 1], [0.42, 34 + 4 * more], [0.72, -10], [on(0.5), -4 + 12 * more], [ON, 8], [ON + 0.24, 32 + 6 * more], [END, 1]]);
  // the arms go back as the body sinks and are thrown up ahead of it: they are on their way before the feet leave
  const armSwing = curve([[0, -4], [0.4, -78], [0.68, 150], [0.76, 160], [on(0.5), 148 - 30 * more], [ON, 84], [ON + 0.22, -30], [END, -4]]);
  const armRaise = curve([[0, -68], [0.42, -62], [0.72, -74], [on(0.5), -66 + 10 * more], [ON, -52], [ON + 0.24, -48], [END, -68]]);
  const elbow = curve([[0, 28], [0.42, 40], [0.72, 14], [on(0.5), 30], [ON, 30], [ON + 0.24, 55], [END, 28]]);
  const fist = curve([[0, 0.4], [0.42, 0.9], [on(0.5), 0.9], [ON + 0.24, 0.6], [END, 0.4]]);
  return (p: Pose, t: number) => {
    const l = lean(t);
    const down = clamp(l / 34, 0, 1);
    // it is the weight that flies the arc: as the legs are drawn up under it the hips come down a little
    p.hips(0, hipY(t) - 0.16 * footY(t), -0.07 * down, l * 0.55);
    p.spine(l * 0.75);
    p.head(-lean(t - 0.04) * 0.75);
    // the left a frame behind the right, and a little wider
    const arm = (t: number, more: number) => ({ raise: armRaise(t) + more, swing: armSwing(t), elbow: elbow(t) + more, twist: 0, shrug: 8 * clamp(armSwing(t) / 150, 0, 1) });
    p.arm('R', arm(t, 0));
    p.arm('L', arm(t - 0.03, 4));
    p.fingers('both', fist(t));
    const x = spread(t);
    p.foot('L', { x, y: footY(t), pitch: footP(t), yaw: 14 });
    p.foot('R', { x: -x, y: footY(t), pitch: footP(t), yaw: 14 });
  };
}

// the leaps out of a walk, a run and a sprint, each as its gait would have it and once more for height
const from = (gait: GaitName, off: number, more: Partial<Leaping>) => ({ gait, ...leapFrom({ gait: GAITS[gait].fn, stride: GAIT[gait].time, down: GAIT[gait].down, off, air: 0.44, ...more }) });
const LEAPS = {
  Hop: { label: 'Hop', ...from('Walk', 0.44, { air: 0.3, load: 0.16, give: 0.08, high: 0 }) },
  HopHigh: { label: 'Hop up', ...from('Walk', 0.44, { air: 0.62, load: 0.26, give: 0.16, high: 0.02, tall: 1 }) },
  Leap: { label: 'Leap', ...from('Run', GAIT.Run.down, { thrown: 0.7 }) },
  LeapHigh: { label: 'Leap up', ...from('Run', GAIT.Run.down, { air: 0.66, load: 0.15, give: 0.075, high: 0.03, tall: 1 }) },
  Bound: { label: 'Bound', ...from('Sprint', GAIT.Sprint.down, { give: 0.04, high: 0.05, thrown: 1 }) },
  BoundHigh: { label: 'Bound up', ...from('Sprint', GAIT.Sprint.down, { air: 0.58, load: 0.12, give: 0.045, high: 0.03, thrown: 0.25, tall: 0.85 }) },
  Soar: { label: 'Soar', ...from('Soaring', GAIT.Soaring.down, { air: 0.46, load: 0.117, give: 0.045, high: 0.03, thrown: 0.5 }) },
  SoarHigh: { label: 'Soar up', ...from('Soaring', GAIT.Soaring.down, { air: 0.55, load: 0.117, give: 0.045, high: 0.03, thrown: 0.25, tall: 0.8 }) },
};

const BASICS: Record<string, ClipDef> = {
  TPose: {
    label: 'T-pose',
    group: 'Basics',
    duration: 1,
    loop: true,
    fn: () => {},
  },

  Idle: {
    label: 'Idle',
    group: 'Basics',
    duration: 8,
    loop: true,
    fn: (() => {
      const look = looks(8, [0.5, -3, 0], [1.7, 20, 3], [3.4, 2, -1], [5.3, -18, 1], [7.1, 8, 0]), weight = shifts(8, [3.1, 0.5], [6.7, 0]);
      return (p: Pose, _t: number, u: number) => {
        const b = breath(u, 3), w = weight(u);
        // weight on the right leg, hip thrown out; the left leg stands off to the side. Now and then it goes half-way over, and back
        p.hips(-0.052, -0.022 - 0.003 * b, 0.005, 2, -9, -6);
        // chest out, shoulders back and tipped against the hips
        p.spine(-6 - 2.6 * b, 7, 10);
        p.head(1 + 1.2 * b, 6, -5);
        // gunslinger arms: off the body, elbows bent, hands hovering by the hips
        p.arm('L', { raise: -69 - 1.5 * b - 2 * w.dip, swing: -9 + 4 * w.k, elbow: 30 + 3 * b, twist: -6, shrug: 2 + 2.4 * b, wrist: [6, 0, 0] });
        p.arm('R', { raise: -72 - 1.5 * b + 2 * w.dip, swing: -5 - 4 * w.k, elbow: 34 + 3 * b, twist: -10, shrug: -1 + 2.4 * b, wrist: [6, 0, 0] });
        p.foot('L', { x: 0.115, z: 0.07, yaw: 30 });
        p.foot('R', { x: -0.055, z: -0.025, yaw: 14 });
        shiftWith(p, w);
        lookWith(p, look(u), 0.2, 0.05);
      };
    })(),
  },

  Jump: { label: 'Jump', group: 'Traverse', duration: 1.85, loop: false, fn: jump(0.46, 0) },
  JumpHigh: { label: 'Jump high', group: 'Traverse', duration: 2.2, loop: false, fn: jump(0.7, 1) },

  // a jump taken without stopping: out of the walk, the run and the sprint, and back into them in step
  ...(Object.fromEntries(Object.entries(LEAPS).map(([name, l]) => [name, { label: l.label, group: 'Traverse', duration: l.duration, loop: false, speed: GAIT[l.gait].speed, paced: true, fine: true, from: l.gait, into: l.gait, fn: l.fn }])) as Record<keyof typeof LEAPS, ClipDef>),

  Wave: {
    label: 'Wave',
    group: 'Talk',
    duration: 2.8,
    loop: true,
    fn: (() => {
      // the arm shoots up past its mark, settles, waves, and drops
      const up = curve([[0, 0], [0.34, 1.12], [0.5, 1], [2.2, 1], [2.36, 1.06], [2.8, 0]]);
      return (p: Pose, t: number, u: number) => {
        const k = up(t);
        const on = clamp(k, 0, 1);
        const wave = sin((t - 0.4) * TAU * 2.5) * smoothstep(0.35, 0.6, t) * (1 - smoothstep(2.1, 2.35, t));
        const b = sin(u * TAU);
        // the whole body leans into the greeting, up on the toes of the far foot
        p.hips(0.03 * on, -0.03 + 0.012 * on, 0, 1, 5 * on, -5 * on + 1.5 * wave);
        p.spine(-3 * on, -6 * on, -9 * on + 2.5 * wave);
        p.head(-5 * on, -8 * on, 9 * on + 5 * wave);
        // the other hand rests on the hip
        p.arm('L', { raise: lerp(-66, -50, on), swing: lerp(-6, -24, on), elbow: lerp(30, 84, on) + 2 * b, twist: lerp(-6, -52, on), shrug: 2 });
        p.arm('R', {
          raise: lerp(-68, 32, k),
          swing: -5 * (1 - on),
          twist: lerp(-8, 96, on),
          elbow: lerp(32, 42, on) + 28 * wave,
          wrist: [0, 24 * wave, 0],
          shrug: 9 * on,
        });
        p.fingers('L', lerp(0.4, 0.75, on)).fingers('R', lerp(0.4, 0, on));
        p.foot('L', { x: 0.09, z: 0.03, yaw: 24 });
        p.foot('R', { x: -0.07, z: -0.02, yaw: 14, pitch: 0 });
      };
    })(),
  },

  Dance: {
    label: 'Dance',
    group: 'Feel',
    duration: 2,
    loop: true,
    fn: (() => {
      const step = curve([[0, 0], [0.11, 0.13], [0.24, 0], [1, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        const beat = Math.abs(sin(a * 2));
        const side = sin(a);
        const snap = Math.sign(side) * Math.pow(Math.abs(side), 0.6); // hips hang at the extremes
        const pump = sin(a * 2);
        // the weight is over the one foot before the other is kicked out
        const over = sin(a + 0.6);
        p.hips(0.13 * Math.sign(over) * Math.pow(Math.abs(over), 0.6), -0.075 - 0.07 * beat, 0.01 * pump, 4, 14 * snap, -11 * snap);
        p.spine(3 - 5 * beat, -24 * snap, 15 * snap);
        p.head(-4 + 8 * beat, 12 * snap, -7 * snap);
        // one fist punches the sky while the other pumps at the chest, then they trade
        p.arm('L', { raise: -15 + 55 * snap, swing: 14, fwd: 30, twist: 70, elbow: 84 + 34 * pump - 30 * Math.max(0, snap), shrug: 5 * snap });
        p.arm('R', { raise: -15 - 55 * snap, swing: 14, fwd: 30, twist: 70, elbow: 84 - 34 * pump - 30 * Math.max(0, -snap), shrug: -5 * snap });
        const l = step(u + 0.5);
        const r = step(u);
        p.foot('L', { x: 0.08 + 0.32 * l, y: l, pitch: 260 * l, yaw: 20 });
        p.foot('R', { x: -0.08 - 0.32 * r, y: r, pitch: 260 * r, yaw: 20 });
      };
    })(),
  },

  Sit: {
    label: 'Sit',
    group: 'Basics',
    duration: 8,
    loop: true,
    fn: (() => {
      // (it begins with the head where `SitDown` leaves it and `StandUp` takes it up)
      const look = looks(8, [1.0, -16, 0], [3.1, 20, 4], [4.9, -4, -6], [6.4, 8.4, 0]), lean = shifts(8, [2.7, 1], [6.1, 0]);
      return (p: Pose, _t: number, u: number) => {
        const b = breath(u, 3) + 1, w = lean(u).k;
        const d = 0.512; // thigh length in leg lengths
        // slouched back, knees wide, one boot kicked out on its heel; the back shifts from one side of the seat to the other, and the boot rocks
        p.hips(0, -d + 0.03, -0.07, -14, 0, 0);
        p.spine(24 - 1.4 * b, 0, -3 + 5 * w);
        p.head(-8 + 0.7 * b, 0, 5 - 6 * w);
        // a hand resting on each thigh
        p.arm('L', { raise: -76, swing: 15.5, elbow: 70, twist: -40, wrist: [-58, -15, 0], shrug: 3 + b });
        p.arm('R', { raise: -84, swing: 27, elbow: 47, twist: -41, wrist: [-46, -8, 0], shrug: 3 + b });
        p.foot('L', { x: 0.14, z: d - 0.1, yaw: 32 });
        p.foot('R', { x: -0.12, z: d + 0.2, yaw: 22 + 9 * pulse(u, 0.42, 0.46, 0.5, 0.55) + 9 * pulse(u, 0.55, 0.59, 0.63, 0.68), pitch: -24 });
        lookWith(p, look(u), 0.22, 0);
      };
    })(),
  },

  Attack: {
    label: 'Attack',
    group: 'Fight',
    duration: 1.25,
    loop: false,
    fn: (() => {
      // long wind-up → a lunging swing that carries the whole body → held follow-through → recover
      const arm = blow([
        [0.22, [-0.44, 0.2, 0], [-0.12, 0.8, -0.6], [0, 0.6, 0.8], [-0.8, -0.7, -0.35]],
        [0.32, [-0.42, 0.31, -0.14], [-0.12, 0.45, -0.88], [0, 0.88, 0.45]],
        [0.44, [-0.37, 0.35, -0.2], [-0.16, 0.3, -0.94], [0, 0.94, 0.3]],
        [0.5, [-0.26, 0.4, 0.26], [-0.05, 0.98, -0.1], [0.1, 0.1, 1], [-0.8, -0.6, -0.2]],
        [0.56, [0, 0.05, 0.74], [0.28, 0.58, 0.77], [0.26, -0.81, 0.52], [-0.6, -0.9, -0.2]],
        [0.63, [0.2, -0.15, 0.65], [0.66, 0.16, 0.73], [0.3, -0.95, -0.05]],
        [0.78, [0.34, -0.27, 0.42], [0.84, -0.08, 0.53], [0.1, -0.95, -0.3]],
        [0.92, [0.22, -0.28, 0.47], [0.8, 0, 0.6], [0.05, -0.98, -0.1]],
      ]);
      const yaw = curve([[0, 0], [0.3, -40], [0.42, -46], [0.57, 40], [0.62, 50], [0.86, 44], [1.25, 0]]);
      // the body is on its way before the arm is, and still going as the blow lands: it takes a third of a second to throw that much weight a foot forward
      const lunge = curve([[0, 0], [0.28, -0.07], [0.38, -0.085], [0.7, 0.17], [0.9, 0.16], [1.25, 0]]);
      const drop = curve([[0, -0.03], [0.3, -0.07], [0.4, -0.05], [0.68, -0.13], [0.9, -0.12], [1.25, -0.03]]);
      const step = curve([[0, 0.02], [0.38, 0.02], [0.58, 0.44], [0.86, 0.44], [1.25, 0.02]]);
      // the back foot steps away for the wind-up and stays put while the body is thrown forward off it
      const brace = curve([[0, 0], [0.05, 0], [0.27, 1], [0.92, 1], [1.2, 0], [1.25, 0]]);
      const lift = curve([[0, 0], [0.37, 0], [0.48, 0.09], [0.58, 0], [0.9, 0], [1.05, 0.05], [1.2, 0]]);
      const held = curve([[0, 0], [0.22, 1], [0.9, 1], [1.25, 0]]);
      return (p: Pose, t: number) => {
        const yw = yaw(t);
        const lg = lunge(t);
        const k = clamp(lg / 0.17, 0, 1);
        const back = clamp(-lg / 0.085, 0, 1);
        const br = brace(t);
        p.hips(0, drop(t), lg, 5 + 0.18 * yw, yw * 0.45, -0.06 * yw);
        p.spine(8 + 0.24 * yw, yw * 0.75, -0.1 * yw);
        p.head(-5 - 0.12 * Math.abs(yw), -yw * 0.95, 0);
        // the weapon: cocked back over the shoulder, brought over the top and down across to the left
        p.arm('R', { raise: -68, swing: -5, elbow: 32, twist: -8, shrug: 8 * back });
        strikes(p, 'R', arm(t), held(t));
        // the off arm guards during the wind-up and is flung back by the swing
        p.arm('L', { raise: lerp(-58, -34, k), swing: lerp(34 * back - 6, -62, k), elbow: lerp(40 + 50 * back, 30, k), twist: lerp(10, -20, k) });
        p.foot('L', { x: 0.06, z: step(t), y: lift(t), yaw: 6, pitch: -14 * sin(clamp((t - 0.4) / 0.18, 0, 1) * Math.PI) });
        p.foot('R', { x: -0.07, z: -0.05 - 0.2 * br, y: 0.2 * br * (1 - br), pitch: 34 * k, yaw: 30 });
      };
    })(),
  },

  Cheer: {
    label: 'Cheer',
    group: 'Feel',
    duration: 1.2,
    loop: true,
    fn: (() => {
      // off the ground for two fifths of the loop, which is as high as that goes; down through the knees, and off them again
      const T = 1.2, OFF = 0.24, ON = 0.64;
      const v = (0.5 * GRAVITY * (ON - OFF) * T * T) / LEG;
      const down = track([[ON, 0, -v], [0.9, -0.24, 0], [1.04, -0.24, 0], [1 + OFF, 0, v]]);
      const hop = (u: number) => (u >= OFF && u < ON ? flight(u * T, OFF * T, ON * T, 0, 0) : down(u < OFF ? u + 1 : u));
      const footY = curve([[0, 0], [OFF, 0], [0.44, 0.24], [ON, 0], [1, 0]], true);
      const spread = curve([[0, 0.07], [OFF, 0.07], [0.44, 0.16], [ON, 0.08]], true);
      // both fists drop with the crouch and are thrown up with the hop
      const pump = curve([[0, 0.1], [0.2, 0.35], [0.42, 1.08], [0.6, 1], [0.86, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU;
        const k = pump(u);
        const crouch = clamp(-hop(u) / 0.24, 0, 1);
        p.hips(0, hop(u), -0.03 * crouch, 2 + 10 * crouch);
        p.spine(-9 * k + 12 * crouch, 0, 4 * sin(a));
        p.head(-18 * k + 4 * crouch, 0, 5 * sin(a));
        const arm = { raise: lerp(-40, 72, k), fwd: lerp(56, 6, k), twist: 84, elbow: lerp(122, 12, k), shrug: 12 * k };
        p.arm('L', arm);
        p.arm('R', { ...arm, raise: arm.raise - 6 * sin(a) });
        const y = footY(u);
        const x = spread(u);
        p.foot('L', { x, y, pitch: Math.min(60, y * 320), yaw: 16 });
        p.foot('R', { x: -x, y, pitch: Math.min(60, y * 320), yaw: 16 });
      };
    })(),
  },

  Bow: {
    label: 'Bow',
    group: 'Talk',
    duration: 3,
    loop: false,
    fn: (() => {
      // a showman's bow: rise and open the arms, step back and sweep down low over a straight front leg, snap back up
      const k = curve([[0, 0], [0.38, -0.16], [1.05, 1.06], [1.3, 1], [1.95, 1], [2.45, -0.1], [3, 0]]);
      const open = curve([[0, 0], [0.38, 1], [1.05, 0.4], [1.95, 0.4], [2.45, 0.6], [3, 0]]);
      return (p: Pose, t: number) => {
        const b = k(t);
        const d = clamp(b, 0, 1);
        const o = open(t);
        p.hips(0.01 * d, -0.03 - 0.012 * d, -0.27 * d, 30 * b, 6 * d);
        p.spine(48 * b, 0, 0);
        p.head(lerp(0, -22, d) - 8 * Math.min(0, b), 6 * d, 0);
        // one arm folds across the waist, the other sweeps out wide and back
        p.arm('R', { raise: lerp(-68, -36, d), swing: lerp(-5, 46, d), fwd: 46 * d, elbow: lerp(32, 112, d), twist: lerp(-8, 44, d) });
        p.arm('L', { raise: lerp(-66, -4, Math.max(o, d)), swing: lerp(-6, -12, d), fwd: -10 * d, elbow: lerp(30, 12, Math.max(o, d)), twist: lerp(-6, 80, Math.max(o, d)), wrist: [-20 * d, 0, 0] });
        p.fingers('L', lerp(0.4, 0.05, Math.max(o, d)));
        // a step back onto one leg; the other stays out in front, straight, on its heel
        p.foot('L', { x: 0.06, z: 0.04, yaw: 16, pitch: -26 * d });
        // the foot goes back before the weight does, and comes home only once the weight is forward again
        const back = smoothstep(0.4, 0.8, t) * (1 - smoothstep(2.38, 2.8, t));
        weigh(p, 1.5 * (pulse(t, 0.22, 0.44, 0.74, 0.95) + pulse(t, 2.2, 2.42, 2.74, 2.95)));
        p.foot('R', { x: -0.06 - 0.03 * back, z: -0.4 * back, y: 0.2 * back * (1 - back), yaw: 26 + 12 * back });
      };
    })(),
  },
};

const DEFS: Record<string, ClipDef> = { ...BASICS, ...GAITS, ...AFOOT, ...FACING, ...STORY, ...MOVES, ...SOCIAL, ...CHORES, ...COMBAT, ...WEAPONS, ...STRIKES, ...AHEAD, ...SKIRMISH, ...DODGES, ...HURT, ...FALLEN, ...YIELDING, ...STARVED, ...PARTS, ...SPELLS, ...WEAKNESS, ...STANDARDS, ...GATHERING, ...HANDLE, ...POCKETS, ...VIEW, ...SOLDIER, ...DOWNED, ...ROPED, ...WORKED_CLIPS, ...AFIELD, ...COMPANY_CLIPS, ...BORNE_CLIPS, ...QUIET_CLIPS, ...HEARTH_CLIPS, ...TRADE_CLIPS, ...RITE_CLIPS, ...ARTS_CLIPS, ...ALOFT_CLIPS, ...GREETING_CLIPS, ...PASTIME_CLIPS };

export type ClipName =
  | 'TPose' | 'Idle' | 'Sit' | 'Crouch' | 'Kneel' | 'KneelBoth' | 'Squat' | 'SitKnees' | 'SitFloorCross' | 'Faint' | 'Hide' | 'Wake' | 'SearchBody' | 'Cuff' | 'Cuffed' | 'Drag' | 'Dragged' | 'TieBoot' | 'KickBall' | 'Wash' | 'Sleep' | 'Lie' | 'SitGround' | 'Lean' | 'ArmsCrossed' | 'HandsOnHips' | 'Wait' | 'CheckWatch' | 'Stretch' | 'Meditate' | 'Stand' | 'StandEasy' | 'HandsClasped' | 'AtEase' | 'Captive' | 'SitDown' | 'StandUp'
  | 'Amble' | 'Saunter' | 'Walk' | 'Stride' | 'Jog' | 'Run' | 'Dash' | 'Sprint' | 'Bounding' | 'Soaring' | 'Sneak' | 'Push' | 'Carry' | 'WalkBack' | 'StrafeLeft' | 'StrafeRight' | 'PaceAheadLeft' | 'PaceAheadRight' | 'PaceLeft' | 'PaceRight' | 'PaceBackLeft' | 'PaceBackRight' | 'PaceBack' | 'JogAheadLeft' | 'JogAheadRight' | 'JogLeft' | 'JogRight' | 'JogBackLeft' | 'JogBackRight' | 'JogBack' | 'RunAheadLeft' | 'RunAheadRight' | 'RunLeft' | 'RunRight' | 'RunBackLeft' | 'RunBackRight' | 'RunBack' | 'TurnLeft' | 'TurnRight' | 'Limp' | 'Pull' | 'Shamble' | 'March' | 'Barrow' | 'Wade' | 'Balance' | 'Stroll' | 'Wounded' | 'Skip' | 'Drunk'
  | 'Jump' | 'JumpHigh' | 'Hop' | 'HopHigh' | 'Leap' | 'LeapHigh' | 'Bound' | 'BoundHigh' | 'Soar' | 'SoarHigh' | 'Climb' | 'Fall' | 'Dodge' | 'DodgeBack' | 'DodgeLeft' | 'DodgeRight' | 'DodgeBackLeft' | 'DodgeBackRight' | 'DodgeAheadLeft' | 'DodgeAheadRight' | 'DodgeRoll' | 'Land' | 'Roll' | 'Slide' | 'Crawl' | 'Swim' | 'Tread' | 'Hang' | 'Mantle' | 'ClimbUp' | 'Vault' | 'Flip' | 'Fly'
  | 'Wave' | 'Bow' | 'Talk' | 'TalkLow' | 'TalkClasped' | 'Listen' | 'Nod' | 'ShakeHead' | 'Shrug' | 'Point' | 'Clap' | 'Salute' | 'ThumbsUp' | 'Beckon' | 'Halt' | 'Handshake' | 'HighFive' | 'Phone' | 'Argue' | 'Comfort' | 'Hug'
  | 'Dance' | 'Cheer' | 'Think' | 'LookAround' | 'Laugh' | 'Sad' | 'Angry' | 'Startled' | 'Cry' | 'Facepalm' | 'Yawn' | 'Scared' | 'Shiver' | 'Tired' | 'Flex' | 'Taunt' | 'Defeat' | 'HandsUp'
  | 'ClimbRope' | 'Rappel' | 'ZipLine' | 'Parachute' | 'Ski' | 'Skate' | 'Dive' | 'RidePillion' | 'Mount' | 'Dismount' | 'DriveCart'
  | 'Waltz' | 'WaltzFollow' | 'RingDance' | 'FolkDance' | 'Auction' | 'MimeWall' | 'Fold' | 'Shear' | 'Dress' | 'CarryBody' | 'CarriedBody'
  | 'SitLap' | 'OnArm' | 'HoldChild' | 'InArms' | 'BearInArms' | 'BorneByTwo' | 'BearShoulders' | 'LeanOn' | 'PropUp' | 'BearLegs' | 'BearPole'
  | 'StandGrave' | 'SitCold' | 'LieSick' | 'LastBreath' | 'SitBedside' | 'LowerRope' | 'PileStone' | 'TakeSlow' | 'EatHungry' | 'WalkLaden' | 'PlayGround'
  | 'Iron' | 'Spin' | 'Knit' | 'Comb' | 'Shave' | 'RingBell' | 'Cradle' | 'Stamp' | 'PaintPicture' | 'SipTea' | 'GrindQuern' | 'WashClothes' | 'Dust'
  | 'Churn' | 'Plough' | 'Winnow' | 'Bore' | 'Plane' | 'File' | 'Weave' | 'ThrowPot' | 'Pan' | 'SetTrap' | 'Atlatl' | 'Falcon' | 'Pole' | 'Steer'
  | 'Couch' | 'ShoulderFire' | 'SwingCenser' | 'CastLots' | 'Shake' | 'HoldRegalia'
  | 'Serve' | 'Swing' | 'PressBar' | 'PlayTrumpet' | 'PlayPanpipes' | 'Game' | 'Drip' | 'Peer' | 'ChalkUp' | 'BearStretcher' | 'Protest' | 'PlantFlag'
  | 'Float' | 'PushOff' | 'MagWalk' | 'JetHover' | 'JetDash' | 'Teleport' | 'Stasis' | 'Levitate' | 'Console' | 'Hack'
  | 'Signal' | 'Blow' | 'Plunge' | 'SkipRope' | 'FlyKite' | 'PlayBagpipes' | 'PlayAccordion' | 'ListenChest' | 'Dowse' | 'PickLitter' | 'BlowLeaves'
  | 'OpenHand' | 'ClaspArm' | 'SweepBow' | 'TipHat' | 'FistBump' | 'FlickSalute'
  | 'SwapCell' | 'SetBeacon' | 'Dribble' | 'Juggle' | 'Announce' | 'Weigh' | 'FanSelf' | 'Pet' | 'Haggle' | 'Lecture' | 'Deal' | 'Grind' | 'Drum' | 'Fiddle' | 'PlayLute' | 'Smoke' | 'Conduct' | 'PresentArms' | 'ReadMap' | 'Paint' | 'Sow' | 'Haul' | 'Plant' | 'Preach' | 'Weld' | 'Fry' | 'RollDough' | 'Cycle' | 'Curl' | 'Bat' | 'Measure' | 'Pitch' | 'Milk' | 'HangWash' | 'Snip' | 'Pump' | 'Thresh' | 'Lay' | 'Jackhammer' | 'Chainsaw' | 'Drill' | 'Row' | 'Wring' | 'Forge' | 'Sew' | 'ShowPapers' | 'Photograph' | 'Sing' | 'Jeer' | 'PickFruit' | 'Feed' | 'CarryTray' | 'BlowHorn' | 'BlowDart' | 'BlowWhistle' | 'PlayPipe' | 'Greet' | 'Kowtow' | 'Knead' | 'ScrubFloor' | 'WaveFlag' | 'BearStandard' | 'Toast' | 'RollDice' | 'Bless' | 'PickUp' | 'Lift' | 'Interact' | 'Give' | 'Take' | 'Drink' | 'Pour' | 'PourJug' | 'PourOut' | 'OfferCup' | 'Throw' | 'Eat' | 'Read' | 'Type' | 'Catch' | 'Search' | 'Drive' | 'Ride' | 'GlovesOff'
  | 'Chop' | 'Mine' | 'Dig' | 'Hammer' | 'Chisel' | 'Fish' | 'Gather' | 'Water' | 'Spray' | 'StrikeLight' | 'Repair' | 'Stir' | 'Slice' | 'Sweep' | 'Wipe' | 'Write' | 'TakeNotes' | 'Lever' | 'Spyglass' | 'ReadGauge' | 'Swig' | 'Prune' | 'CarryHung' | 'CarryCrook' | 'SetDownPail' | 'TakeUpPail' | 'CarryShoulder' | 'CarryArms' | 'ShoulderSack' | 'SetDownSack' | 'TugSack' | 'HoldTorch' | 'RaiseLantern' | 'Umbrella' | 'Strum' | 'WandCast' | 'Knock' | 'PressButton' | 'Swipe' | 'PullLever' | 'WarmHands' | 'Pray' | 'TellBeads' | 'Shout' | 'Whisper' | 'Count' | 'Curtsy' | 'Whistle' | 'Attention' | 'Sneeze' | 'Cough' | 'Examine' | 'Inject' | 'BowDeep' | 'HandOnHeart' | 'FistSalute' | 'CountFingers' | 'Peek' | 'OpenDoor' | 'Binoculars' | 'ReadCompass' | 'Text' | 'Hoe' | 'Mow' | 'Saw' | 'Paddle' | 'Reap' | 'Lead' | 'Lasso' | 'ThrowHook' | 'Hose' | 'CastNet' | 'ChopLog'
  | 'SmashReady' | 'SmashHold' | 'SmashStrike' | 'GreatSlashReady' | 'GreatSlashHold' | 'GreatSlashStrike' | 'LungeReady' | 'LungeHold' | 'LungeStrike' | 'SpearThrustReady' | 'SpearThrustHold' | 'SpearThrustStrike' | 'ShieldBashReady' | 'ShieldBashHold' | 'ShieldBashStrike' | 'TackleReady' | 'TackleHold' | 'TackleStrike' | 'ThrowReady' | 'ThrowHold' | 'ThrowStrike' | 'ShootReady' | 'ShootHold' | 'ShootStrike'
  | 'ChopReady' | 'ChopEnd' | 'MineReady' | 'MineEnd' | 'GatherReady' | 'GatherEnd' | 'SkinReady' | 'Skin' | 'SkinEnd'
  | 'CastReady' | 'CastHold' | 'CastRelease' | 'CastHighReady' | 'CastHighHold' | 'CastHighRelease' | 'CastStaffReady' | 'CastStaffHold' | 'CastStaffRelease' | 'CastBroken' | 'BannerShoulder' | 'BannerSet' | 'BannerTake' | 'KneelArmedReady' | 'KneelArmedHold' | 'KneelArmedEnd' | 'Fainted' | 'FaintWalk' | 'RiseWeak' | 'WeakStand' | 'WeakWalk' | 'HurtStand' | 'HurtWalk' | 'HoldStiff' | 'HoldSide' | 'HungryIdle' | 'CastFails' | 'CastStaffFails' | 'BandageArmReady' | 'BandageArmHold' | 'BandageArmEnd' | 'BandageSideReady' | 'BandageSideHold' | 'BandageSideEnd' | 'BandageThighReady' | 'BandageThighHold' | 'BandageThighEnd' | 'TendHold' | 'StitchHold' | 'TendStandHold' | 'LieStill' | 'HoldStill' | 'ChargeLow' | 'ChargeMid' | 'ChargeFull' | 'ChargeRelease' | 'CastGroundReady' | 'CastGroundHold' | 'CastGroundRelease' | 'WardReady' | 'WardHold' | 'WardEnd' | 'MendReady' | 'MendHold' | 'MendEnd' | 'MendStandReady' | 'MendStandHold' | 'MendStandEnd'
  | 'Yield' | 'YieldHold' | 'YieldHard' | 'YieldAfraid' | 'YieldBound' | 'YieldKept' | 'BindHands' | 'YieldRise' | 'FleeRun' | 'FleeCaught'
  | 'StarvedIdle' | 'StarvedWalk' | 'StarvedRun' | 'StarvedGrab' | 'StarvedGrabReady' | 'StarvedGrabHold' | 'StarvedGrabStrike' | 'StarvedBite' | 'StarvedBiteReady' | 'StarvedBiteHold' | 'StarvedBiteStrike' | 'StarvedEatDown' | 'StarvedEat' | 'StarvedEatUp' | 'StarvedReturn' | 'StarvedDazed' | 'KneesUp' | 'HandUpGive' | 'HandUpTake'
  | 'Attack' | 'Guard' | 'Punch' | 'Kick' | 'Block' | 'Hit' | 'HitHead' | 'HitGut' | 'HitBehind' | 'HitSide' | 'Rooted' | 'Dazed' | 'WoundedStand' | 'KnockedBack' | 'PulledIn' | 'Die' | 'Slash' | 'CutAcross' | 'CutBack' | 'CutDown' | 'HewAcross' | 'HewBack' | 'HewDown' | 'StaffSweep' | 'StaffButt' | 'StaffDown' | 'BladeParry' | 'Riposte' | 'ReverseStab' | 'BackStab' | 'TwinCut' | 'Stab' | 'Smash' | 'GreatSlash' | 'Parry' | 'Uppercut' | 'Roundhouse' | 'Knockdown' | 'GetUp' | 'GetUpFront' | 'KnockdownFront' | 'KnockdownSide' | 'Fallen' | 'FallenFront' | 'FallenSide' | 'GetUpSide' | 'HelpUpGive' | 'HelpUpTake' | 'HelpUpTakeFront' | 'HelpUpTakeSide' | 'Slain' | 'Stunned' | 'Stumble' | 'StaggerSide' | 'Shove' | 'Stagger' | 'Duck' | 'Tackle' | 'ShieldGuard' | 'ShieldBlock' | 'ShieldBash' | 'Lunge' | 'SpearThrust' | 'SpearGuard' | 'StaffStrike' | 'Crack'
  | 'RaiseShield' | 'BraceShield' | 'AimCrossbow' | 'ShootCrossbow' | 'PlantShield' | 'AimBehind' | 'ShootBehind' | 'TakeUpShield' | 'SlingQuick' | 'Lob' | 'SetSnare'
  | 'CutQuick' | 'HewQuick' | 'StaffQuick' | 'StabQuick' | 'PunchQuick' | 'CastQuick' | 'BurstQuick' | 'ChannelQuick'
  | 'CarryBlade' | 'CarryReversed' | 'CarryShield' | 'CarryStaff' | 'CarryGreat' | 'CarryCrossbow'
  | 'Span' | 'Ramrod' | 'Scry' | 'Cast' | 'ThrowSpear' | 'Sling' | 'Shoot' | 'AimPistol' | 'FirePistol' | 'AimRifle' | 'AimKneel' | 'AimProne' | 'FireRifle' | 'FireKneel' | 'FireProne' | 'DropProne' | 'RiseProne' | 'Rack' | 'Reload' | 'ReloadPistol' | 'Channel' | 'Summon'
  | 'AimGun' | 'FireGun' | 'LeanLeft' | 'LeanRight' | 'BlindFire' | 'ThrowGun' | 'RadioGun' | 'KickDoor' | 'PlantCharge'
  | 'DownFall' | 'DownAim' | 'DownFire' | 'DownDrag' | 'DownRise' | 'ReviveGive' | 'ReviveTake'
  | 'ViewIdle' | 'ViewRaise' | 'ViewLower' | 'ViewAim' | 'ViewUnaim' | 'ViewFire' | 'ViewFireAim' | 'ViewRack' | 'ViewRackAim' | 'ViewReload' | 'ViewReloadEmpty' | 'ViewShellIn' | 'ViewShell' | 'ViewShellOut' | 'ViewSprintIn' | 'ViewSprint' | 'ViewSprintOut' | 'ViewMelee' | 'ViewThrow' | 'ViewInject' | 'ViewPlant'
  | 'DrawSword' | 'DrawCut' | 'SheatheSword' | 'DrawDagger' | 'SheatheDagger' | 'DrawPistol' | 'HolsterPistol' | 'DrawBack' | 'SheatheBack' | 'DrawDaggers' | 'SheatheDaggers' | 'DrawAxe' | 'StowAxe' | 'DrawShield' | 'StowShield' | 'DrawStaff' | 'StowStaff' | 'DrawCrossbow' | 'StowCrossbow' | 'BeltTake' | 'BeltPut'
  | 'HoldItem' | 'PocketTake' | 'PocketPut' | 'BackPocketTake' | 'BackPocketPut' | 'BreastPocketTake' | 'BreastPocketPut' | 'CoatPocketTake' | 'CoatPocketPut'
  | 'PouchTake' | 'PouchPut' | 'BagTake' | 'BagPut' | 'PackTake' | 'PackPut' | 'SlateTake' | 'SlatePut';

export const CLIP_INFO = DEFS as Record<ClipName, ClipInfo>;
/** The clips that are baked for the gun a character has (`ClipInfo.armed`). */
export const ARMED = (Object.keys(DEFS) as ClipName[]).filter((name) => DEFS[name].armed);

const handle = (thing: string): HandUse => ({ thing, grip: 'handle' });
const item = (thing: string, from?: number, to?: number): HandUse => ({ thing, grip: 'item', ...(from !== undefined ? { from } : {}), ...(to !== undefined ? { to } : {}) });
const fixed = (thing: string): HandUse => ({ thing, grip: 'fixed' });
const second = (thing: string): HandUse => ({ thing, grip: 'support' });
const both = (use: HandUse) => ({ L: use, R: use });
const twoHanded = (thing: string) => ({ R: handle(thing), L: second(thing) });
/** Drawn with this prop of the library's (`props.ts`). */
const of = (prop: PropId, use: HandUse, ...also: PropId[]): HandUse => ({ ...use, prop, ...(also.length ? { also } : {}) });

/** The long guns whose parts move (`props/guns.ts`): held as the `rifle` is. */
const LONG_GUNS: PropId[] = ['carbine', 'compactsmg', 'lmg', 'pumpgun', 'marksman'];

/** What one hand strikes with. */
const ONE_HANDED: PropId[] = ['sword', 'club', 'hatchet', 'mace', 'truncheon', 'dagger', 'sabre', 'machete', 'bat', 'prybar', 'wrench', 'hammer', 'mallet', 'sickle', 'torch', 'gladius', 'stoneaxe', 'flintknife', 'skinningknife', 'handaxe', 'katana', 'rapier', 'warhammer', 'cleaver', 'cutlass', 'scimitar', 'throwknife', 'arcblade', 'shockbaton', 'stoneclub', 'fryingpan', 'rollingpin', 'poker', 'trowel', 'iceaxe', 'boltcutters', 'geohammer', 'billhook', 'falchion', 'warflail', 'morningstar', 'chain', 'brokenbottle', 'boneclub', 'obsidianclub', 'khopesh', 'tomahawk', 'throwaxe', 'chainblade', 'vibroknife', 'tennisracket', 'golfclub', 'hockeystick', 'foil', 'rugbeater', 'kukri', 'swordcane'];

/** What the hands have hold of, clip by clip. Where a clip is not listed its hands are empty; the pocket clips say theirs, and their marks, where they are made (pockets.ts). */
const HELD: Partial<Record<ClipName, ClipInfo['hands']>> = {
  // (a blow is struck with what the fighter has: the thing drawn from the outfit, or the one the game names with `prefer`; none is made unasked)
  Attack: { R: { ...handle('one-handed weapon: sword, club, hand axe, or what is to hand'), also: ONE_HANDED } },
  ...Object.fromEntries((['BladeParry', 'Riposte'] as const).map((n) => [n, { R: { ...handle('blade, or a club with something to it'), also: ONE_HANDED } }])),
  ...Object.fromEntries((['CarryReversed', 'ReverseStab'] as const).map((n) => [n, { R: of('dagger', handle('dagger, the other way up: its blade out of the fist past the little finger'), 'flintknife', 'skinningknife', 'throwknife') }])),
  CutQuick: { R: { ...handle('one-handed weapon'), also: ONE_HANDED } },
  StabQuick: { R: { ...handle('dagger, or any one-handed weapon with a point'), also: ONE_HANDED } },
  PunchQuick: { R: { ...handle('the fist: bare, or in iron'), also: ['knuckledusters'] } },
  BackStab: { R: of('dagger', handle('dagger or short blade, driven in from below'), 'gladius', 'flintknife', 'skinningknife', 'machete') },
  TwinCut: { R: of('dagger', handle('dagger or short blade'), 'gladius', 'sword', 'sabre', 'hatchet', 'machete', 'cutlass', 'sickle', 'flintknife', 'skinningknife'), L: of('dagger', handle('another one'), 'gladius', 'sword', 'sabre', 'hatchet', 'machete', 'cutlass', 'sickle', 'flintknife', 'skinningknife') },
  ...Object.fromEntries((['HewAcross', 'HewBack', 'HewDown', 'HewQuick'] as const).map((n) => [n, { R: of('greatsword', handle('two-handed weapon, the leading fist under its head or cross'), 'greataxe', 'maul', 'sledgehammer', 'splittingmaul', 'broadaxe', 'bat', 'boneclub', 'obsidianclub', 'chainblade'), L: second('the same haft, a fist nearer its end') }])),
  ...Object.fromEntries((['StaffSweep', 'StaffButt', 'StaffDown', 'StaffQuick'] as const).map((n) => [n, { R: of('staff', handle('staff or pole arm, the rear fist a third of the way up the shaft'), 'wizardstaff', 'halberd', 'spear', 'glaive', 'totemstaff', 'measuringrod', 'trident', 'boathook'), L: second('the same shaft, the lead fist 46 cm nearer the top') }])),
  ...Object.fromEntries((['CutAcross', 'CutBack', 'CutDown'] as const).map((n) => [n, { R: { ...handle('one-handed weapon'), also: ONE_HANDED } }])),
  Slash: { R: { ...handle('blade'), also: ['sword', 'sabre', 'machete', 'dagger', 'sickle', 'gladius', 'katana', 'rapier', 'cutlass', 'scimitar', 'arcblade', 'billhook', 'ridingcrop', 'falchion', 'khopesh', 'obsidianclub', 'chainblade', 'vibroknife', 'ritualknife', 'kukri', 'swordcane', 'rugbeater'] } },
  Stab: { R: { ...handle('blade, or a short spear'), also: ['gladius', 'sword', 'dagger', 'sabre', 'stabspear', 'spear', 'javelin', 'harpoon', 'trident', 'flintknife', 'skinningknife', 'rapier', 'katana', 'halberd', 'cutlass', 'throwknife', 'arcblade', 'brokenbottle', 'vibroknife', 'ritualknife', 'glaive', 'foil', 'kukri', 'swordcane', 'handdart'] } },
  Crack: { R: of('whip', handle('a whip: its handle in the fist, the thong out past the thumb'), 'chain') },
  SpearThrust: { R: of('spear', handle('spear or staff, the rear fist a third of the way up the shaft'), 'staff', 'trident', 'javelin', 'harpoon', 'wizardstaff', 'halberd', 'goad', 'pike', 'glaive', 'boathook'), L: second('spear or staff, the lead fist 46 cm nearer the point') },
  ShieldGuard: { L: of('shield', handle('shield, by the bar behind its boss: the board before the knuckles'), 'scutum', 'kiteshield', 'riotshield', 'hideshield', 'signshield', 'buckler', 'pavise'), R: { ...handle('one-handed weapon, low beside the shield'), also: ['sword', 'hatchet', 'mace', 'club', 'sabre', 'machete', 'dagger', 'truncheon', 'shockbaton', 'stabspear', 'falchion', 'khopesh', 'warflail', 'morningstar', 'tomahawk'] } },
  ShieldBlock: { L: of('shield', handle('shield, by the bar behind its boss: thrown up and tipped back'), 'scutum', 'kiteshield', 'riotshield', 'hideshield', 'signshield', 'buckler', 'pavise'), R: { ...handle('one-handed weapon, low beside the shield'), also: ['sword', 'hatchet', 'mace', 'club', 'sabre', 'machete', 'dagger', 'truncheon', 'shockbaton', 'stabspear', 'falchion', 'khopesh', 'warflail', 'morningstar', 'tomahawk'] } },
  RaiseShield: { L: of('shield', handle('shield, by the bar behind its boss: up before the breast, its rim under the eyes'), 'scutum', 'kiteshield', 'riotshield', 'hideshield', 'signshield', 'buckler', 'pavise') },
  BraceShield: { L: of('shield', handle('shield, by the bar behind its boss: before the breast, a blow driven into it'), 'scutum', 'kiteshield', 'riotshield', 'hideshield', 'signshield', 'buckler', 'pavise'), R: { ...handle('one-handed weapon, low beside the shield'), also: ['sword', 'hatchet', 'mace', 'club', 'sabre', 'machete', 'dagger', 'truncheon', 'shockbaton', 'stabspear', 'falchion', 'khopesh', 'warflail', 'morningstar', 'tomahawk'] } },
  AimCrossbow: { R: of('crossbow', handle('crossbow, by its grip: its nose straight ahead'), 'harpoongun', 'handcannon', 'matchlock', 'blunderbuss'), L: second('its tiller, from below') },
  ShootCrossbow: { R: of('crossbow', handle('crossbow, by its grip: its nose straight ahead'), 'harpoongun', 'handcannon', 'matchlock', 'blunderbuss'), L: second('its tiller, from below') },
  PlantShield: { L: { ...of('pavise', handle('a tall shield, by the grip behind it: rammed into the ground, and let go of once its stay is out')), to: SKIRMISHED.Plant.stands }, R: of('crossbow', handle('crossbow, by its grip: held off to its side, then brought to the rim')) },
  AimBehind: { L: second('the tiller of the crossbow, from below'), R: of('crossbow', handle('crossbow, by its grip: its tiller on the rim of the shield')) },
  ShootBehind: { L: second('the tiller of the crossbow, from below'), R: of('crossbow', handle('crossbow, by its grip: its tiller on the rim of the shield')) },
  TakeUpShield: { L: { ...of('pavise', handle('a tall shield, by the grip behind it: out of the ground and onto its arm')), from: SKIRMISHED.TakeUp.on }, R: of('crossbow', handle('crossbow, by its grip: held off to its side')) },
  SlingQuick: { R: of('sling', handle('a sling, the ends of its strings in the fist'), 'bola') },
  Lob: { R: { ...of('potion', handle('bottle or flask, by its neck or round its body: the neck past the thumb'), 'firebottle', 'labflask', 'medbottle', 'bottle'), to: SKIRMISHED.Lob } },
  SetSnare: { R: { ...of('snare', item('a snare on the flat of the hand: its peg pressed into the ground, its loop upright beside it')), to: SKIRMISHED.Snare }, L: { ...fixed('the loop of the snare, opened'), from: SKIRMISHED.Loop[0], to: SKIRMISHED.Loop[1] } },
  ShieldBash: { L: of('shield', handle('shield, by the bar behind its boss: driven out flat at who stands before it'), 'scutum', 'kiteshield', 'riotshield', 'hideshield', 'signshield', 'buckler'), R: { ...handle('one-handed weapon, low beside the shield'), also: ['sword', 'hatchet', 'mace', 'club', 'sabre', 'machete', 'dagger', 'truncheon', 'shockbaton', 'stabspear', 'falchion', 'khopesh', 'warflail', 'morningstar', 'tomahawk'] } },
  Lunge: { R: { ...handle('thrusting blade, its point at the target'), also: ['rapier', 'sword', 'sabre', 'gladius', 'dagger', 'katana', 'cutlass', 'arcblade', 'foil', 'swordcane'] } },
  HoldTorch: { R: of('torch', handle('a light held up before the shoulder, its flame above the fist: torch, candlestick'), 'candle', 'wizardstaff', 'banner', 'flare', 'beacon', 'sunsymbol', 'sceptre', 'flag', 'ritetorch', 'chamberstick', 'plantflag', 'probe', 'stickmask', 'stoppaddle', 'balloon', 'beesmoker') },
  RaiseLantern: { R: { ...of('hurricane', handle('a lamp or a lantern by its bail, held up at the side level with the face: it hangs straight down from the fist'), 'lantern', 'oillamp', 'plumbline', 'fishstring', 'gamebird', 'rabbit', 'samplebag', 'astrolabe'), hangs: true } },
  BearStandard: { R: of('banner', handle('a standard or a flag by its pole, upright before the right hip: the fist low on it'), 'flag', 'halberd', 'spear', 'staff', 'wizardstaff', 'ritetorch', 'pike', 'glaive', 'lance', 'totemstaff', 'measuringrod', 'placard', 'plantflag', 'fruitpicker', 'boathook'), L: second('the same pole a forearm higher, across the body') },
  TellBeads: { R: { ...of('prayerbeads', handle('a string of beads over the fingers of the fist, before the breast: the loop hangs under it')), hangs: true } },
  WaveFlag: { R: of('flag', handle('a flag or a standard, swung overhead by its staff'), 'banner', 'signalflag', 'stoppaddle') },
  Toast: { R: of('cup', handle('cup raised to somebody, upright'), 'tankard', 'goblet', 'drinkinghorn', 'wineglass', 'papercup', 'chalice', 'tincan', 'trophy') },
  RollDice: { R: of('dice', item('dice, shaken in the fist and cast', 0, 1.12)) },
  Knead: both(fixed('the dough on the table top, under the heels of the hands')),
  ScrubFloor: { R: of('scrubbrush', item('scrubbing brush, its bristles down under the palm')), L: fixed('the floor, leaned on') },
  CarryTray: { R: of('tray', item('tray, flat on the open hand: the palm under its middle'), 'servingdish', 'crowncushion') },
  Announce: { R: of('microphone', { ...handle('microphone, its head 9 cm out past the thumb'), mouth: true }, 'megaphone') },
  Weigh: { R: of('scales', handle('hand scales, by the stirrup at the top: the beam and the pans hang under the fist')) },
  FanSelf: { R: of('fan', handle('folding fan, by the ends of its sticks: the open leaf above the fist'), 'featherfan', 'stickmask') },
  Deal: { R: of('cards', item('deck of cards, squared up on the palm'), 'fatecards') },
  Grind: { L: of('mortar', item('mortar, level on the palm'), 'poulticebowl'), R: of('pestle', handle('pestle, its heavy end 11 cm down past the little finger and in the mortar')) },
  Drum: { L: of('handdrum', handle('hand drum, by its handle: the hoop above the fist, its skin towards the palm'), 'spiritdrum'), R: second('the skin of the drum, beaten with the flat of the fingers') },
  Photograph: { R: of('camera', handle('camera, by the grip at its right end: the body to the left of the fist, the lens forward')), L: second('camera, by its other end') },
  BlowWhistle: { R: of('whistle', { ...handle('whistle, its barrel in the fist: the mouthpiece 5 cm out past the thumb'), mouth: true }, 'duckcall') },
  BlowDart: { R: of('blowpipe', { ...handle('blowpipe, a hand from its mouth end: that is 9 cm out past the thumb, and the pipe runs on the other way'), mouth: true }), L: second('the pipe, a forearm further from the lips') },
  BlowHorn: { R: of('horn', { ...handle('horn, below its mouthpiece: that is 9 cm out past the thumb'), mouth: true }, 'heraldtrumpet', 'conch', 'ramshorn') },
  PlayPipe: { R: of('pipe', { ...handle('pipe, low on it: its mouthpiece 20 cm out past the thumb'), mouth: true }, 'boneflute'), L: second('pipe, above the right hand') },
  PickFruit: { R: of('apple', item('the fruit that is picked', 1.3)) },
  Bless: { R: of('sunsymbol', handle('a holy thing held out over who is blessed'), 'sceptre', 'wand', 'candle', 'chamberstick', 'incense', 'ritualknife', 'crookofoffice', 'stickmask', 'prayerwheel') },
  Strum: { L: of('lyre', handle('lyre, by the nearer of its two arms: upright against the left of the chest, its strings towards the palm'), 'smallharp'), R: second('the strings, plucked with the fingertips') },
  WandCast: { R: of('wand', handle('wand, by its grip: its tip 27 cm out past the thumb, pointed where the spell goes'), 'pointer') },
  Umbrella: { R: of('umbrella', handle('umbrella, by its handle before the chest: the canopy 80 cm up the shaft, over the head'), 'parasol') },
  BannerShoulder: { R: of('banner', handle('a banner or a flag by its pole, 70 cm of that under the fist: over the right shoulder'), 'flag', 'ritetorch') },
  BannerSet: { R: { ...of('banner', handle('a banner by its pole, the lower of two fists: its foot 0.7 m under it')), to: STANDARD.set.right }, L: { ...second('the pole, 29 cm higher'), from: 0.45, to: STANDARD.set.left } },
  BannerTake: { R: { ...of('banner', handle('a banner that stands in the ground, by its pole, the lower of two fists')), from: STANDARD.take.right }, L: { ...second('the pole, 29 cm higher'), from: STANDARD.take.left, to: 1.7 } },
  ...Object.fromEntries((['KneelArmedReady', 'KneelArmedHold', 'KneelArmedEnd'] as const).map((n) => [n, { R: of('sword', handle('one-handed weapon, its point let down to the ground'), ...ONE_HANDED.slice(1)) }])),
  CarryBlade: { R: { ...handle('one-handed weapon, drawn and low'), also: ONE_HANDED } },
  CarryShield: { L: of('shield', handle('shield, by the bar behind its boss: on its arm, the board out to that side'), 'scutum', 'kiteshield', 'riotshield', 'hideshield', 'signshield', 'buckler', 'pavise') },
  CarryStaff: { R: of('staff', handle('staff or pole arm, upright at the side, its foot off the ground'), 'wizardstaff', 'spear', 'trident', 'halberd', 'glaive', 'javelin', 'harpoon', 'stabspear', 'totemstaff', 'boathook') },
  CarryGreat: { R: of('greatsword', handle('two-handed weapon, over the shoulder'), 'greataxe', 'maul', 'sledgehammer', 'splittingmaul', 'broadaxe', 'bat', 'boneclub', 'obsidianclub', 'chainblade'), L: second('the same haft, a fist nearer its end') },
  CarryCrossbow: { R: of('crossbow', handle('crossbow, by its grip: across the body, its nose down'), 'harpoongun', 'handcannon', 'matchlock', 'blunderbuss'), L: second('its tiller, from below') },
  SpearGuard: { R: of('spear', handle('spear or staff, the rear fist a third of the way up the shaft: held level, its point at a chest'), 'staff', 'trident', 'javelin', 'harpoon', 'wizardstaff', 'halberd', 'pike', 'glaive', 'boathook'), L: second('spear or staff, the lead fist 46 cm nearer the point') },
  StaffStrike: { R: of('staff', handle('staff or pole arm, the rear fist a third of the way up the shaft: its top comes down from over the shoulder onto a head'), 'wizardstaff', 'halberd', 'spear', 'glaive', 'totemstaff', 'measuringrod'), L: second('the same shaft, the lead fist 46 cm nearer the top') },
  GreatSlash: { R: of('greatsword', handle('two-handed sword or great axe, the fist under the cross: its edge goes round level, at the height of the chest'), 'greataxe', 'halberd', 'chainblade', 'glaive'), L: second('the same grip, a fist nearer the pommel') },
  Smash: { R: of('maul', handle('two-handed weapon: maul, great axe'), 'sledgehammer', 'greataxe', 'greatsword', 'bat', 'splittingmaul', 'broadaxe', 'boneclub', 'obsidianclub'), L: second('two-handed weapon: maul, great axe') },
  AimPistol: { R: of('pistol', handle('pistol'), 'revolver', 'blaster', 'flintlock', 'raygun', 'stungun', 'sidearm', 'flaregun', 'foamgun', 'needlegun', 'nailgun', 'pepperspray', 'signallamp', 'hairdryer'), L: second('pistol') },
  FirePistol: { R: of('pistol', handle('pistol'), 'revolver', 'blaster', 'flintlock', 'raygun', 'stungun', 'sidearm', 'flaregun', 'needlegun', 'nailgun'), L: second('pistol') },
  AimKneel: { R: of('rifle', handle('long gun, by its grip: on one knee'), 'huntingrifle', 'sniperrifle', 'shotgun', 'crossbow', 'blastrifle', 'musket', 'smg', 'plasmarifle', 'mininglaser', ...LONG_GUNS, 'blunderbuss', 'railgun', 'matchlock', 'handcannon', 'tranqgun', 'harpoongun', 'netgun'), L: second('long gun, under its fore-end') },
  AimRifle: { R: of('rifle', handle('long gun, by its grip'), 'huntingrifle', 'sniperrifle', 'shotgun', 'crossbow', 'blastrifle', 'musket', 'smg', 'plasmarifle', 'mininglaser', ...LONG_GUNS, 'blunderbuss', 'railgun', 'matchlock', 'handcannon', 'tranqgun', 'harpoongun', 'netgun'), L: second('long gun, under its fore-end') },
  AimProne: { R: of('sniperrifle', handle('long gun, by its grip: lying on the front, up on both elbows'), 'huntingrifle', 'rifle', 'shotgun', 'crossbow', 'blastrifle', 'musket', 'smg', 'plasmarifle', ...LONG_GUNS, 'railgun'), L: second('long gun, under its fore-end') },
  DropProne: { R: of('sniperrifle', handle('long gun, by its grip: taken down from the standing aim onto the ground'), 'huntingrifle', 'rifle', 'shotgun', 'crossbow', 'blastrifle', 'musket', 'smg', 'plasmarifle', ...LONG_GUNS), L: second('long gun, under its fore-end') },
  RiseProne: { R: of('sniperrifle', handle('long gun, by its grip: brought up off the ground into the standing aim'), 'huntingrifle', 'rifle', 'shotgun', 'crossbow', 'blastrifle', 'musket', 'smg', 'plasmarifle', ...LONG_GUNS), L: second('long gun, under its fore-end') },
  FireProne: { R: of('sniperrifle', handle('long gun, by its grip: lying on the front, up on both elbows'), 'huntingrifle', 'rifle', 'shotgun', 'crossbow', 'blastrifle', 'musket', 'smg', 'plasmarifle', ...LONG_GUNS, 'railgun'), L: second('long gun, under its fore-end') },
  FireKneel: { R: of('rifle', handle('long gun, by its grip: on one knee'), 'huntingrifle', 'sniperrifle', 'shotgun', 'crossbow', 'blastrifle', 'musket', 'smg', 'plasmarifle', 'mininglaser', ...LONG_GUNS, 'blunderbuss', 'railgun'), L: second('long gun, under its fore-end') },
  FireRifle: { R: of('rifle', handle('long gun, by its grip'), 'huntingrifle', 'sniperrifle', 'shotgun', 'crossbow', 'blastrifle', 'musket', 'smg', 'plasmarifle', 'mininglaser', ...LONG_GUNS, 'blunderbuss', 'railgun', 'matchlock', 'handcannon', 'tranqgun', 'harpoongun', 'netgun'), L: second('long gun, under its fore-end') },
  Rack: { R: of('shotgun', handle('pump gun, by its grip, at the aim'), 'pumpgun'), L: second('the slide under the barrel: hauled back 9 cm and shoved home') },
  // what one sees of one's own hands (view.ts): the gun is the one the character was told (`Flexoid.armed`)
  ...Object.fromEntries((Object.keys(VIEW) as ClipName[]).map((n) => [n, { R: of('carbine', handle('gun, by its grip'), ...LONG_GUNS.slice(1), 'sidearm'), L: handle('gun, by its fore-end: and what the clip has that hand take, a magazine, a shell') }])),
  ...Object.fromEntries((['AimGun', 'FireGun', 'LeanLeft', 'LeanRight', 'BlindFire', 'KickDoor'] as const).map((n) => [n, { R: of('carbine', handle('gun, by its grip'), ...LONG_GUNS.slice(1), 'sidearm'), L: handle('gun, by its fore-end') }])),
  ...Object.fromEntries((['DownFall', 'DownAim', 'DownFire', 'DownDrag', 'DownRise', 'ReviveTake'] as const).map((n) => [n, { R: of('sidearm', handle('pistol, by its grip'), 'pistol') }])),
  ReviveGive: { R: { ...of('injector', handle('injector, to the chest of the one who is down')), from: 0.8, to: 2.3 } },
  ThrowGun: { R: of('carbine', handle('gun, by its grip: low, while the other hand throws'), ...LONG_GUNS.slice(1), 'sidearm'), L: { ...of('fraggrenade', handle('grenade, from the belt'), 'smokegrenade', 'flashgrenade'), from: 0.4, to: 1.2 } },
  RadioGun: { R: of('carbine', handle('gun, by its grip: low, the muzzle to the ground'), ...LONG_GUNS.slice(1), 'sidearm'), L: fixed('the switch of a radio, at the left shoulder') },
  PlantCharge: { R: { ...of('breachcharge', handle('breaching charge, by the handle on its back'), 'magclamp'), to: 1.02 }, L: handle('the edge of the charge, and its switch') },
  ViewThrow: { R: of('carbine', handle('gun, by its grip'), ...LONG_GUNS.slice(1), 'sidearm'), L: { ...of('fraggrenade', handle('grenade'), 'smokegrenade', 'flashgrenade'), from: 0.4, to: 1.2 } },
  ViewInject: { R: of('injector', handle('injector')), L: handle('nothing: the arm it goes into') },
  ViewPlant: { R: { ...of('breachcharge', handle('breaching charge, by the handle on its back'), 'magclamp'), to: 1.02 }, L: handle('the edge of the charge, and its switch') },
  ReloadPistol: { R: of('pistol', handle('pistol, drawn back before the chest with its muzzle up'), 'blaster', 'raygun', 'stungun', 'sidearm'), L: second('the pistol, and the magazine or the cell that goes up into its grip') },
  Reload: { R: of('rifle', handle('long gun, by its grip'), 'blastrifle', 'smg', 'carbine', 'compactsmg', 'lmg', 'marksman'), L: second('long gun, and the magazine that goes into it') },
  Shoot: { L: of('bow', handle('bow, by its grip: upright, its string toward the other hand and drawn by it (`ClipProp.strung`), the arrow the bow\'s own'), 'longbow', 'horsebow'), R: item('the string, hooked by the fingers under the arrow, from the nocking to the loose', 0.5, 1.65) },
  ChopLog: { R: of('axe', handle('felling axe, held near the end of the haft'), 'fireaxe', 'splittingmaul', 'adze', 'broadaxe'), L: second('felling axe, on the haft beside the other fist') },
  Chop: { R: of('axe', handle('felling axe, held near the end of the haft'), 'fireaxe', 'splittingmaul', 'adze', 'broadaxe'), L: second('felling axe, on the haft beside the other fist') },
  Mine: { R: of('pickaxe', handle('pickaxe, held near the end of the haft'), 'iceaxe'), L: second('pickaxe, on the haft beside the other fist') },
  Dig: { R: of('spade', handle('spade or shovel, by the crossbar at its top: the bar in the fist, the shaft out along the knuckles (+Z), a metre to the point of the blade'), 'shovel', 'pitchfork', 'diggingstick'), L: second('spade or shovel, lower on its shaft') },
  Hammer: { R: of('hammer', handle('hammer, or a heavier one: its face out past the thumb, 20 to 26 cm from the fist'), 'mallet', 'handaxe', 'drillhammer', 'geohammer'), L: fixed('the work on the bench or anvil') },
  Chisel: { R: of('mallet', handle('mallet: its face 26 cm up the haft and 7 cm off it, down on the head of the chisel'), 'hammer', 'stonehammer', 'drillhammer', 'geohammer'), L: of('chisel', handle('chisel: its edge on the work, 13.5 cm under the fist, its head 8 cm over it'), 'stonechisel', 'wedge', 'drillsteel', 'tentpeg') },
  Repair: { R: of('wrench', handle('wrench, spanner or screwdriver'), 'screwdriver', 'pliers', 'multitool', 'awl', 'solderingiron'), L: fixed('the machine being mended') },
  Stir: { R: of('spoon', handle('spoon or ladle, its bowl 23 cm from the fist and down in the pot'), 'ladle', 'whisk'), L: of('pot', fixed('the pot, by its handle at the rim, palm down: held level there, it stands on the stove')) },
  Slice: { R: of('knife', handle('kitchen knife, edge down'), 'flintknife', 'skinningknife', 'cleaver', 'scalpel', 'leatherknife'), L: fixed('what is cut, held down on the board') },
  Sweep: { R: of('broom', handle('broom or rake, held near the top of its stick, its head 1.17 m down from the fist'), 'rake', 'mop', 'vacuum'), L: second('broom, a forearm down the stick') },
  Hoe: { R: of('hoe', handle('hoe, held near the top of its stick, its blade 1.17 m down from the fist')), L: second('hoe, 38 cm down the stick') },
  Mow: { R: of('scythe', handle('scythe, by the top of its snath, the heel of the blade 1.3 m down from the fist')), L: second('scythe, 46 cm down the snath') },
  Paddle: { R: of('paddle', handle('paddle, by the top of its shaft under the knob: the middle of the blade 1.3 m down from the fist, its faces fore and aft')), L: second('paddle, 52 cm down the shaft') },
  PlayLute: { L: of('lute', handle('lute or guitar, by its neck: across the belly, the head up to the left past the thumb, the body down to the right hip, its strings out ahead'), 'guitar'), R: second('the strings, 42 cm down from the other fist: struck down and up with the fingertips') },
  Fiddle: { L: of('fiddle', handle('fiddle, by its neck: the scroll out past the thumb, the body back to the collar bone under the jaw, its belly and strings up')), R: of('fiddlebow', handle('bow, by its frog: the stick out past the thumb across the strings, its hair to the palm side and on them')) },
  Smoke: { R: of('tobaccopipe', { ...handle('pipe, by its stem over the bowl: the mouthpiece 12.5 cm out past the thumb'), mouth: true }) },
  Conduct: { R: of('baton', handle('baton, by its grip: the tip 32 cm out past the thumb'), 'wand', 'drumstick', 'pointer') },
  PresentArms: { R: of('rifle', handle('long gun, by its grip: upright before the middle of the body, its muzzle up'), 'huntingrifle', 'musket', 'shotgun', 'blastrifle', 'plasmarifle'), L: second('long gun, on its fore-end') },
  Reap: { R: of('sickle', handle('sickle, its blade out past the thumb and hooked round the stalks')), L: fixed('the stalks, a bunch of them gathered in the fist at the height of the knee') },
  Paint: { R: of('wallbrush', handle('wall brush, its hairs out past the thumb: down into the can, then flat on a wall half a metre ahead'), 'paintroller', 'squeegee'), L: { ...of('paintcan', handle('paint can, by its bail: it hangs from the fist before the left hip')), hangs: true } },
  Sow: { L: { ...of('seedbag', handle('seed bag, by its strap: it hangs from the fist before the left hip')), hangs: true }, R: fixed('the seed: a handful out of the bag, flung wide') },
  LowerRope: { R: fixed('a rope that goes out ahead and down (from 93 cm up and 20 cm ahead, at the belly, to 72 cm up and 47 cm ahead), let out hand over hand 17 cm a second'), L: fixed('the rope, half a round after the other hand') },
  PileStone: { R: { ...of('stone', item('a stone as big as a fist or two, taken up from the ground at the right and laid on the mound', LAID.on, 3.8)), also: ['brick'] }, L: second('the stone, as it is laid down') },
  TakeSlow: { R: { ...of('loaf', item('what is held out, taken from under: 44 cm ahead of the breast', TAKEN.on)), also: ['apple', 'bowl', 'waterskin'] }, L: second('it too, from the breast on') },
  EatHungry: { R: { ...of('loaf', item('bread, in both hands')), mouth: true, also: ['apple'] }, L: second('the bread') },
  WalkLaden: both(fixed('the straps of the load on the back, at the breast')),
  Haul: { R: fixed('a rope that runs down from ahead and above (through 1.2 m up, 0.38 m ahead) to the belly: taken hand over hand'), L: fixed('the rope, half a round after the other hand') },
  Plant: { L: fixed('a seedling, by its stem: brought from a tray at the left and held upright in its hole, 0.4 m ahead'), R: { ...fixed('the earth, drawn in round the stem and pressed down; or a small tool that does it'), also: ['dibber', 'handfork', 'trowel'] } },
  Weld: { R: of('weldtorch', handle('welding torch, by its grip: the nozzle turned down to a seam on a bench, 0.9 m up and 0.44 m ahead'), 'plasmacutter', 'solderingiron', 'anglegrinder'), L: fixed('the work on the bench, held flat') },
  Forge: { R: of('mallet', handle('heavy hammer, or a lighter one: its face 23 cm up the haft, down on the iron on an anvil 0.76 m up and 0.46 m ahead'), 'hammer'), L: of('tongs', handle('tongs: their jaws 42 cm out past the thumb, the iron in them on the anvil')) },
  Sew: { R: of('needle', item('needle, pinched, its point to the cloth: in, and drawn out to the right'), 'tweezers'), L: item('the cloth that is sewn, held up before the belly') },
  Row: { R: of('oar', handle('oar, by its grip: in a rowlock 60 cm out past the thumb and 0.72 m to that side of the thwart, the blade beyond')), L: of('oar', handle('the other oar, in the rowlock at the other side')) },
  Wring: both(handle('a wet cloth gathered to a rope: twisted between the two fists')),
  Chainsaw: { R: of('chainsaw', handle('chainsaw, by its rear handle: the bar out along the knuckles and a little down, through a log 0.7 m ahead'), 'hedgetrimmer'), L: second('chainsaw, by the hoop of its front handle: 15 cm up the rear grip and 31 cm ahead of it') },
  Drill: { R: of('drill', handle('power drill, by its pistol grip: the bit out along the knuckles, 6.5 cm over the fist, into a wall half a metre ahead'), 'sampledrill', 'foamgun', 'nailgun'), L: fixed('the wall, leaned on beside the hole') },
  Jackhammer: { R: of('jackhammer', handle('jackhammer, by one end of the bar across its top, the back of the hand up: the steel straight down from the palms, its point 95 cm under the bar')), L: second('jackhammer, by the other end of the bar, 28 cm along it') },
  Thresh: { R: of('flail', handle('flail, held 24 cm up from the end of its staff: the staff 1.05 m out past the thumb, the beater on from there')), L: second('flail, on the end of the staff under the other fist') },
  Lay: { R: of('masontrowel', handle('mason\'s trowel: its blade 11 to 31 cm past the thumb, flat on a wall top 0.9 m up and 0.46 m ahead, then on edge against its face'), 'trowel'), L: of('brick', item('brick, held from above: the hand over it, its long way across the body'), 'stone') },
  Snip: { R: of('scissors', handle('scissors, the back of the hand up: the blades out past the thumb and away from the cutter, the lower one on the table'), 'shears'), L: fixed('the cloth on the table, held flat beside the cut') },
  Pump: both(fixed('the bar across the end of the handle of a pump or a bellows, 28 cm between the fists, the backs of the hands up')),
  Barrow: { R: of('wheelbarrow', handle('wheelbarrow, by its right handle with the thumb forward: the fists 0.62 m up beside the hips, its wheel on the ground 1.3 m ahead')), L: second('the other handle, 56 cm to the left') },
  Milk: both(fixed('what is milked: a teat in each fist, half a metre up and ahead of the stool, a pail under them')),
  HangWash: { R: of('cloth', item('a piece of washing from the basket: held up to the line by its edge till it is pegged', 0, 2.1), 'towel', 'sheet'), L: fixed('the line: a peg pushed on beside the other hand, the piece smoothed along') },
  Measure: { L: of('rule', item('rule, flat on the table under the flat of the hand: its length across the palm, most of it out to the right, its marked edge away from the body'), 'tapemeasure'), R: of('pen', item('pencil, in the fingertips with its point down: it ticks the table at the far edge of the rule'), 'stylus') },
  Pitch: { R: of('pitchfork', handle('hay fork, by the crossbar at its top: the bar in the fist, the shaft out along the knuckles (+Z), a metre to the points of the tines')), L: second('hay fork, lower on its shaft') },
  ThrowSpear: { R: { ...of('javelin', handle('javelin or light spear, lying in the upturned hand beside the ear: its point out past the thumb, at the mark'), 'spear', 'harpoon', 'handdart'), to: 0.66 } },
  Curl: both(of('dumbbell', handle('dumbbell, by its bar: a weight at each end of the fist'))),
  Cycle: { R: of('bicycle', handle('bicycle, by the right grip of its bar with the knuckles forward: the bar 1.02 m up and half a metre ahead of the hips, its wheels on the ground')), L: second('the other grip, 42 cm to the left') },
  Fry: { R: of('fryingpan', handle('frying pan, by its long handle: the pan ahead of the fist on a stove 0.9 m up, open upward')), L: fixed('the edge of the stove, leaned on') },
  RollDough: { R: of('rollingpin', handle('rolling pin, by one handle: the roller out past the thumb across a table 0.9 m up')), L: second('rolling pin, by its other handle, 33 cm from the first') },
  ShowPapers: { R: of('badge', item('badge, pass or paper, on the open hand: held up before the shoulder with its face to whoever asks'), 'letter', 'keycard', 'sheet', 'banknotes', 'ticket', 'bankcard', 'passport', 'creditchit') },
  ReadMap: { L: of('map', item('map, open on the hand as the book of `Read` is: its fold on the palm, its drawn face to the grip\'s +Z')), R: second('map: under its other half, then off it to point the way') },
  Saw: { R: of('saw', handle('hand saw: the blade out along the knuckles, its teeth down'), 'twomansaw', 'bonesaw'), L: fixed('the board that is sawn, held down') },
  Wipe: { R: of('cloth', item('cloth, flat under the hand'), 'towel', 'scrubbrush'), L: fixed('the table top, leaned on') },
  Write: { R: of('pen', item('pen or pencil, in the fingertips with its point down'), 'quill', 'brush'), L: fixed('the paper, held flat on the desk') },
  TakeNotes: { L: of('board', item('clipboard, pad or slate, lying on the open hand: its back on the palm (1.8 cm under the grip point), its face to the grip\'s +Z and 1 cm under the point, its top to +Y, the hand under its left half'), 'slate', 'datapad', 'waxtablet', 'laptop', 'claytablet'), R: of('pen', item('pen or pencil, in the fingertips with its point down'), 'stylus', 'chalk') },
  Lever: { R: of('prybar', handle('pry bar or iron bar, by its end with the hand on top of it: the claw 72 cm out past the thumb and turned up, to the back of the hand'), 'boltcutters'), L: second('the bar, a forearm along it from the other fist') },
  CarryHung: { R: { ...of('bucket', handle('a pail, a basket, a lantern or a kettle by the bail or the handle over its top: it hangs straight down from the fist'), 'basket', 'lantern', 'kettle', 'lasso', 'grapplinghook', 'climbingrope', 'suitcase', 'briefcase', 'shoppingbag', 'toolbox', 'jerrycan', 'extinguisher', 'amphora', 'firstaid', 'handbag', 'oxybottle', 'ropecoil', 'oillamp', 'milkpail', 'cablecoil', 'castnet', 'paintcan', 'seedbag', 'minelamp', 'tote', 'lunchbox', 'clothesiron', 'feedbucket', 'eggbasket', 'creel', 'fishstring', 'gamebird', 'rabbit', 'plumbline', 'pulleyblock', 'saddlebag', 'fightnet', 'censer', 'chain', 'samplebag', 'astrolabe', 'biocanister', 'cashbox', 'fuelrod', 'tetherreel', 'containmentjar', 'chamberpot', 'crabpot', 'anchor', 'shopsign', 'hoop', 'surfboard', 'quipu', 'puppet', 'healercase'), hangs: true } },
  CarryCrook: { R: of('basket', second('a basket by its hoop in the crook of this elbow: it is in no hand but hangs from the forearm (`ClipInfo.borne`, `ClipProp.borne`), the hand loosely shut before the ribs'), 'eggbasket') },
  CarryArms: { R: of('grainsack', second('a tied sack in both arms against the belly: it is in no hand but borne on the chest (`ClipInfo.borne`, `ClipProp.borne`), this arm round its side'), 'parcel', 'blanket', 'firewood', 'kindling', 'pillow', 'newsbundle'), L: second('the sack: this forearm under its foot') },
  SetDownPail: { R: { ...of('bucket', handle('the pail of `CarryHung`, by its bail: stood down beside the foot on that side (`ClipInfo.world`), and the hand off it'), 'milkpail', 'chamberpot'), hangs: true, to: PAIL.leave } },
  TakeUpPail: { R: { ...of('bucket', handle('a pail that stands beside the foot on that side (`ClipInfo.world`), by its bail: taken up to hang from the fist, where `CarryHung` has it'), 'milkpail'), hangs: true, from: PAIL.take } },
  ShoulderSack: { R: { ...of('sack', handle('a sack that stands on the floor before the feet (`ClipInfo.world`), by its neck: swung up round the side of that arm onto the shoulder, where `CarryShoulder` has it')), from: SACK_TIMES.take } },
  SetDownSack: { R: { ...of('sack', handle('the sack off the shoulder: swung down round the side of that arm and stood on the floor before the feet (`ClipInfo.world`)')), to: SACK_TIMES.leave } },
  TugSack: { R: of('grainsack', fixed('a tied sack that stands on the floor before the feet (`ClipInfo.world`): a fistful of the cloth of its shoulder, hauled at; the sack stays where it is')) },
  CarryShoulder: { R: of('sack', handle('a sack slung over the shoulder, by its gathered neck: the neck goes back over the shoulder past the thumb, the sack lies on the back; or a length of timber or a stick with a bundle on the shoulder, the fist round it'), 'timber', 'bindle', 'carrypole', 'ladder', 'tentpole') },
  Prune: { R: of('shears', handle('pruning shears, the blades out past the thumb and across what is cut, 8 cm from the fist'), 'scissors', 'billhook'), L: fixed('the shoot that is cut, taken by its tip, nearer than the cut; the cutting goes with the hand and is dropped') },
  ReadGauge: { R: of('gauge', handle('hand gauge, meter or scanner, by its grip: the dial or the screen 11 cm out past the thumb, its face to the reader'), 'scanner') },
  Examine: { R: of('magnifier', handle('magnifying glass, or a vial or a flask held up to the light: what is looked at 10 cm out past the thumb and turned to the eye'), 'testtube', 'labflask', 'potion', 'medbottle', 'fish', 'skull', 'handmirror', 'spiritlevel', 'sampletube', 'pillbottle', 'thermometer', 'beaker', 'specimenjar', 'callipers', 'leechjar', 'armillary') },
  Cuff: { R: of('handcuffs', item('handcuffs, on the open hand: clapped onto the wrists somebody holds out (`ClipInfo.world`)', 0, 1.74)), L: fixed('the forearm of the one who is cuffed') },
  Inject: { R: of('syringe', handle('syringe: its needle 12 cm out past the thumb, into the other upper arm'), 'injector', 'stim') },
  Binoculars: { R: of('binoculars', handle('binoculars, round the right barrel: the eyepieces 7 cm out past the thumb, the other barrel 11 cm to the left')), L: second('binoculars, round the left barrel') },
  ReadCompass: { R: of('compass', item('compass, flat on the open palm before the belly: its face up'), 'holoprojector') },
  Text: { R: of('phone', item('phone, lying along the fingers of the open hand before the chest, its screen up to the face'), 'remote') },
  Spyglass: { R: of('telescope', handle('hand telescope, round its barrel: the eyepiece 16 cm out past the thumb, the big glass the other way'), 'sextant') },
  Pour: { R: of('kettle', handle('kettle or teapot, hung from the fist by the handle over its top: it hangs down the forearm, its spout out past the thumb'), 'teapot'), L: of('cup', handle('cup, held round and upright')) },
  PourJug: { R: of('jug', handle('jug or pitcher, by the handle at its back: upright in the fist, its lip 19 cm out along the knuckles and 8.5 cm over the fist')), L: of('cup', handle('cup, held round and upright'), 'goblet', 'tankard') },
  PourOut: { R: of('kettle', handle('kettle or teapot, hung from the fist by the handle over its top, as in `Pour`: tipped over a cup that stands on a table or is held out by somebody else (`ClipInfo.world`)'), 'teapot') },
  OfferCup: { R: of('cup', handle('cup, held out upright to be filled (`ClipInfo.world`)'), 'goblet', 'wineglass') },
  Fish: { R: of('rod', handle('fishing rod')), L: second('the reel') },
  StrikeLight: { R: of('firesteel', handle('fire steel, the fist through its loop and its striking edge before the knuckles')), L: of('stone', item('a flint, held still for the steel to be struck down')) },
  Spray: { R: { ...of('extinguisher', handle('fire extinguisher, hung from the fist by the lever over its top, before the right hip')), hangs: true }, L: second('the horn on its hose, ahead of the bottle and under the fist: swept from side to side') },
  Water: { R: of('wateringcan', handle('watering can, by the handle at its back'), 'gardenhose') },
  Gather: { R: item('what is picked', 0.6, 1.85) },
  PickUp: { R: item('what is picked up', 0.85) },
  DrawSword: { R: { ...handle('sword from its scabbard, or mace from its ring'), from: 0.4 } },
  SheatheSword: { R: { ...handle('sword to its scabbard, or mace to its ring'), to: 1.46 } },
  DrawDagger: { R: { ...handle('dagger, from its sheath'), from: 0.34 } },
  SheatheDagger: { R: { ...handle('dagger, to its sheath'), to: 1.15 } },
  DrawPistol: { R: { ...handle('pistol, from its holster'), from: 0.27 }, L: { ...second('pistol'), from: 0.75 } },
  HolsterPistol: { R: { ...handle('pistol, to its holster'), to: 0.86 }, L: { ...second('pistol'), to: 0.2 } },
  DrawBack: { R: { ...handle('long blade, from across the back'), from: 0.46 } },
  SheatheBack: { R: { ...handle('long blade, to its place across the back'), to: 1.56 } },
  DrawDaggers: { R: { ...handle('dagger, from its sheath'), from: 0.34 }, L: { ...handle('dagger, from the sheath on that side'), from: 0.34 } },
  SheatheDaggers: { R: { ...handle('dagger, to its sheath'), to: 1.15 }, L: { ...handle('dagger, to the sheath on that side'), to: 1.15 } },
  DrawAxe: { R: { ...handle('axe, from the ring behind the hip'), from: 0.36 } },
  StowAxe: { R: { ...handle('axe, to the ring behind the hip'), to: 1.2 } },
  DrawShield: { L: { ...handle('shield, from the back, by the bar behind its boss'), from: 0.46 } },
  StowShield: { L: { ...handle('shield, to the back'), to: 1.5 } },
  DrawStaff: { R: { ...handle('staff, from across the back'), from: 0.4 } },
  StowStaff: { R: { ...handle('staff, to its loops across the back'), to: 1.4 } },
  DrawCrossbow: { R: { ...handle('crossbow, from the back, by its grip'), from: 0.48 }, L: { ...second('its tiller, from below'), from: 1.35 } },
  StowCrossbow: { R: { ...handle('crossbow, to the back'), to: 1.6 }, L: { ...second('its tiller, from below'), to: 0.2 } },
  BeltTake: { R: { ...handle('what hangs on the belt: canteen, flashlight, radio, keys, wrench, flask'), from: 0.38 } },
  BeltPut: { R: { ...handle('what goes back on the belt'), to: 1.0 } },
  SlateTake: { R: { ...item('datapad or slate out of its sleeve: on the open hand, its back on the palm, its face to the grip\'s +Z and its top to +Y, as `TakeNotes` has one'), from: 0.5 } },
  SlatePut: { R: { ...item('datapad or slate, back into its sleeve'), to: 1.4 } },
  // (what is handed over, thrown and caught is the game's to name: `prefer`)
  Give: { R: { ...item('what is handed over, on the open hand', 0, 1.1), also: ['loaf', 'apple', 'ball', 'coin', 'sheet', 'key', 'phone', 'purse', 'stone', 'letter', 'football', 'basketball', 'flowers', 'giftbox', 'keycard', 'datachip', 'bandage', 'herbs', 'nails', 'banknotes', 'radio', 'brick', 'orb', 'holoprojector', 'handcuffs', 'dice', 'pocketwatch', 'cards', 'badge', 'towel', 'gem', 'egg', 'bone', 'powercell', 'tinderbox', 'cheese', 'rationpack', 'matchbox', 'doll', 'toyhorse', 'inkwell', 'ticket', 'bankcard', 'snare', 'sampletube', 'dynamite', 'hourglass', 'passport', 'firebottle', 'offeringbowl', 'runestones', 'fatecards', 'stateorb', 'laurelwreath', 'chesspiece', 'trophy', 'pillbottle', 'thermometer', 'poulticebowl', 'beaker', 'specimenjar', 'tweezers', 'samplebag', 'callipers', 'menu', 'cashbox', 'remote', 'gamepad', 'creditchit', 'stim', 'artefact', 'probe', 'shoebrush', 'chalkline', 'bambooslips', 'soap', 'discus', 'stopwatch', 'throwstar', 'crowncushion', 'corkscrew', 'nutcracker', 'tallystick', 'quipu', 'leechjar'] } },
  Take: { R: { ...item('what is handed over, taken from under', 0.5), also: ['loaf', 'apple', 'ball', 'coin', 'sheet', 'key', 'phone', 'purse', 'stone', 'letter', 'football', 'basketball', 'flowers', 'giftbox', 'keycard', 'datachip', 'bandage', 'herbs', 'nails', 'banknotes', 'radio', 'brick', 'orb', 'holoprojector', 'handcuffs', 'dice', 'pocketwatch', 'cards', 'badge', 'towel', 'gem', 'egg', 'bone', 'powercell', 'tinderbox', 'cheese', 'rationpack', 'matchbox', 'doll', 'toyhorse', 'inkwell', 'ticket', 'bankcard', 'snare', 'sampletube', 'dynamite', 'hourglass', 'passport', 'firebottle', 'offeringbowl', 'runestones', 'fatecards', 'stateorb', 'laurelwreath', 'chesspiece', 'trophy', 'pillbottle', 'thermometer', 'poulticebowl', 'beaker', 'specimenjar', 'tweezers', 'samplebag', 'callipers', 'menu', 'cashbox', 'remote', 'gamepad', 'creditchit', 'stim', 'artefact', 'probe', 'shoebrush', 'chalkline', 'bambooslips', 'soap', 'discus', 'stopwatch', 'throwstar', 'crowncushion', 'corkscrew', 'nutcracker', 'tallystick', 'quipu', 'leechjar'] } },
  Throw: { R: { ...item('what is thrown', 0, 0.58), also: ['ball', 'apple', 'stone', 'grenade', 'football', 'basketball', 'throwknife', 'brick', 'dice', 'egg', 'bone', 'dynamite', 'boomerang', 'tomahawk', 'throwaxe', 'firebottle', 'throwstar', 'discus', 'handdart', 'throwflask'] } },
  Catch: { R: { ...item('what is caught', 0.5), also: ['ball', 'apple'] }, L: second('what is caught') },
  Bat: { R: of('bat', handle('bat or club, by the grip above its knob: the top hand of the two'), 'club'), L: second('bat, on the grip under the other fist') },
  Drink: { R: of('cup', { ...handle('cup or mug, held round'), mouth: true }, 'tankard', 'goblet', 'drinkinghorn', 'wineglass', 'papercup', 'chalice', 'tincan') },
  Swig: { R: of('bottle', { ...handle('bottle or flask, by its neck: the mouth 10 cm out past the thumb'), mouth: true }, 'waterskin', 'potion', 'medbottle', 'labflask', 'hipflask', 'gourd', 'thermos') },
  Eat: { L: of('bowl', item('bowl or plate'), 'plate', 'messtin', 'ricebowl'), R: of('spoon', { ...handle('spoon, its bowl out past the thumb; or what is eaten from the fist'), mouth: true }, 'ladle', 'drumstick', 'fork', 'sandwich', 'chopsticks', 'skewer') },
  Read: { L: of('book', item('book, open on the hand: its spine on the palm (1.8 cm under the grip point), its pages to the grip\'s +Z, their tops to +Y'), 'datapad', 'spellbook', 'scroll', 'map', 'newspaper', 'ledger', 'abacus', 'claytablet', 'papyrus', 'menu', 'bambooslips'), R: second('book: under its other half, and turns the page') },
  Phone: { R: of('phone', item('phone or handset'), 'radio') },
  Interact: { R: fixed('switch, door handle, lid') },
  Knock: { R: fixed('door, shutter or lid, rapped with the knuckles') },
  OpenDoor: { R: fixed('door handle at the height of the hip, 36 cm ahead: pressed down and pushed 16 cm away') },
  Peek: { R: fixed('the edge of the wall, the tree or the crate that is looked round, at the height of the shoulder') },
  PressButton: { R: fixed('button, bell push or key, at the height of the chest') },
  Swipe: { R: of('keycard', item('card, pinched by one end: drawn down through the slot of a reader at the height of the chest'), 'bankcard', 'creditchit') },
  PullLever: { R: fixed('lever or bell rope, from above the shoulder down to the hip') },
  Type: both(fixed('keyboard or console')),
  Search: both(fixed('chest or bag being gone through')),
  Carry: { R: { ...second('load carried against the belly, a palm flat on each end: hang it on the Chest bone, or ask for the crate, which is borne there (`ClipInfo.borne`)'), also: ['crate'] }, L: second('load carried against the belly: the other end') },
  Push: both(fixed('what is pushed')),
  Pull: both(fixed('rope or handle')),
  Drag: both(fixed('what is dragged, where the hands close on it')),
  Drive: both(fixed('steering wheel')),
  Ride: { L: of('reins', handle('reins, both of them: one goes ahead to the bit from here')), R: second('the other rein, part of the way along it') },
  Lead: { R: of('leadrope', handle('a rope or the reins of a beast that comes behind that shoulder')) },
  Sling: { R: of('sling', handle('a sling, the ends of its strings in the fist'), 'bola') },
  Lasso: { L: of('lasso', handle('the coil of the lasso, hung from the fist')), R: { ...second('the line, a metre from the coil: let go as it is thrown'), from: 0, to: ROPE_THROWS.noose } },
  ThrowHook: { L: of('grapplinghook', handle('the coil of the line, hung from the fist')), R: { ...second('the line, a metre from the iron: let go as it is thrown'), from: 0, to: ROPE_THROWS.hook } },
  Hose: { R: of('firehose', handle('the branch of a fire hose, by its handle: the water out past the thumb'), 'flamethrower'), L: second('the nozzle, 27 cm ahead of the other fist') },
  ClimbRope: both(fixed('a rope that hangs before the breast: hand over hand, and trodden fast between the feet')),
  Rappel: { L: fixed('the rope, before the face'), R: fixed('the same rope below the harness, by the hip: the hand that brakes') },
  ZipLine: both(fixed('the bar of a trolley on a wire, 2.1 m up, a hand either side of its middle')),
  Parachute: both(fixed('the toggles of a parachute, beside the head, each pulled down in its turn')),
  Ski: both(of('skipole', handle('a ski pole'))),
  DriveCart: { L: of('reins', handle('reins, both of them: one goes ahead from here to its ring on the harness')), R: second('the other rein, part of the way along it') },
  RidePillion: both(fixed('whoever rides ahead: round the waist, one hand over the other')),
  Mount: { L: fixed('the pommel of the saddle'), R: fixed('its cantle, then the pommel too') },
  Dismount: { L: fixed('the pommel of the saddle'), R: fixed('the same, then its cantle') },
  Waltz: { L: fixed('the right hand of whoever is led'), R: fixed('their back, under the shoulder blade') },
  WaltzFollow: { R: fixed('the left hand of whoever leads'), L: fixed('their shoulder') },
  CarryBody: { R: fixed('the thighs of whoever is over the shoulder, from the front') },
  Dress: both(item('the shirt or the jersey that is put on, gathered up by its hem', 0.42, 1.6)),
  RingDance: both(fixed('the hand of whoever dances on that side')),
  Auction: { R: of('gavel', handle('a gavel: its face down on the block'), 'hammer', 'mallet') },
  Fold: both(fixed('the linen on the table, by its edges')),
  Shear: { R: of('sheepshears', handle('shears, their points up under the fleece'), 'shears'), L: fixed('the fleece, drawn off tight') },
  Span: { R: of('crossbow', fixed('a crossbow stood on its nose, a hand on its string either side of the tiller; then the bolt, into its groove')), L: fixed('its string, then the butt of its tiller') },
  Ramrod: { L: of('musket', fixed('a musket stood on its butt, round the stock under the muzzle')), R: fixed('its ramrod, by the end: out of its pipes, down the barrel twice, and back') },
  SwapCell: { R: { ...of('powercell', item('the spent cell, out of its socket')), from: WORKED.SwapCell.on }, L: { ...of('powercell', item('the new cell, pushed home with the palm')), to: WORKED.SwapCell.home } },
  SetBeacon: { R: { ...of('beacon', handle('a beacon, or whatever is stood on the ground by its grip'), 'probe'), to: WORKED.SetBeacon.down + 0.06 }, L: fixed('its switch') },
  Scry: { L: of('orb', item('a ball of crystal on the open palm'), 'artefact') },
  Dribble: { R: of('basketball', item('a ball, under the open hand'), 'ball') },
  Juggle: both(of('ball', item('three balls between the two hands'), 'apple')),
  Iron: { R: of('clothesiron', handle('clothes iron, by the handle over it: its sole under the fist, its point ahead')), L: fixed('the cloth, held flat and smoothed') },
  Spin: { L: of('spindle', handle('a drop spindle by the wool it hangs from: the thread runs down out of the fist')), R: second('the stick of the spindle, twirled; then the thread under the wool, drawn thin') },
  Knit: { L: of('knitting', handle('knitting needle with the piece on it, its point 15 cm out past the thumb')), R: of('knitneedle', handle('the other needle')) },
  Comb: { R: of('comb', handle('comb or brush, by its end: its teeth 10 cm out past the thumb, to the head'), 'hairbrush') },
  Shave: { R: of('razor', handle('razor, its blade 5 to 12 cm out past the thumb')), L: of('handmirror', handle('a looking glass held up before the face')) },
  RingBell: { R: of('handbell', handle('hand bell by its handle, its mouth 17 cm out past the thumb')) },
  Cradle: { R: { ...of('baby', second('a swaddled child along both forearms: it is in no hand but borne on the chest (`ClipInfo.borne`, `ClipProp.borne`), this hand at its feet')) }, L: second('the child: its head in the crook of this elbow, the hand under it') },
  Stamp: { R: of('stamp', handle('seal or stamp, its face 8.5 cm under the fist')), L: fixed('the paper, held; and the next one slid under') },
  PaintPicture: { R: of('paintbrush', item('brush in the fingertips, its hairs 10 cm out past them')), L: of('palette', item('palette, the thumb through it: its face up')) },
  SipTea: { R: of('teacup', { ...handle('teacup by its ear: the cup 5 cm ahead of the fist'), mouth: true }), L: of('saucer', item('saucer, level on the open fingers')) },
  GrindQuern: both(fixed('the rubbing stone of a quern, a palm on each end of it')),
  Churn: both(fixed('the dash of a churn, one fist over the other')),
  Plough: both(fixed('the handles of a plough, the ends of them in the fists')),
  Winnow: { R: of('winnowbasket', handle('a broad shallow basket by its rim, held level: the middle of it 27 cm to the left')), L: second('the rim of the basket across from the other fist') },
  Bore: { L: of('brace', handle('brace, by the pad at its top with the palm over it: the bit straight down, 42 cm')), R: second('the crank of the brace, 9.5 cm out from its line') },
  Plane: { R: of('handplane', handle('bench plane, by the handle at its back: its sole flat on the board, 7.4 cm under the fist')), L: second('the knob at the front of the plane') },
  File: { R: of('handfile', handle('file, by its handle: laid level across the work, its cut face down')), L: second('the end of the file, in the fingertips') },
  Weave: { R: of('shuttle', handle('weaver\'s shuttle, round its middle: one point to the left, the way it goes')), L: fixed('the rod of the loom, drawn out and let home') },
  ThrowPot: both(fixed('the wall of the pot, between the fingers of the two hands')),
  Pan: { R: of('goldpan', handle('a gold pan by its rim, held level: the middle of it 19 cm to the left')), L: second('the rim of the pan across from the other fist') },
  SetTrap: { L: { ...fixed('the far jaw of a trap, pressed down flat'), from: 1.05, to: 3.05 }, R: { ...fixed('the near jaw'), from: 1.05, to: 3.05 } },
  Atlatl: { R: of('atlatl', handle('spear thrower, by its near end with the dart lying on it: the point ahead past the thumb, the hook behind')) },
  Falcon: { L: of('falcon', handle('a hawk or a falcon on the gloved fist: its feet on the thumb and the forefinger')) },
  Pole: { R: of('puntpole', handle('a boat pole, upright on the right: 2.2 m of it below the fist'), 'boathook'), L: second('the same pole a forearm higher, across the body') },
  Steer: { R: fixed('the end of a tiller, behind the hip') },
  Couch: { R: of('lance', handle('a lance: its butt back under the arm, its point ahead over the neck of the mount')), L: of('reins', handle('reins, both of them: one goes ahead to the bit from here')) },
  ShoulderFire: { R: of('rocketlauncher', handle('a launcher on the right shoulder, by the grip under it: its tube beside the cheek')), L: second('its other grip, 17 cm ahead') },
  SwingCenser: { R: of('censer', handle('a censer by the ring of its chains: it hangs from the fist and is swung ahead and back')) },
  CastLots: { R: { ...of('runestones', item('stones, sticks or bones to tell from: shaken in the closed hand, then cast on the cloth'), 'dice'), to: RITES.Lots.cast } },
  Shake: { R: of('rattle', handle('rattle, by its stick: shaken beside the shoulder'), 'tambourine', 'prayerwheel', 'puppet') },
  HoldRegalia: { L: of('crookofoffice', handle('a crook of office, by its foot: laid back to the right shoulder')), R: of('flailofoffice', handle('a flail of office, by its foot: laid back to the left shoulder')) },
  Serve: { R: of('tennisracket', handle('racket, by its grip: its strings 43 cm out past the thumb, their face to the ball')), L: { ...of('ball', item('the ball: sent straight up off the open hand')), to: ARTS.Serve.toss } },
  Swing: { R: of('golfclub', handle('club for a ball on the ground, by the lower end of its grip: its head 86 cm out past the thumb, its face to the left at the ball'), 'hockeystick'), L: second('the club, on the grip over the other fist') },
  PressBar: { R: of('barbell', handle('barbell, from over it: the bar goes on past the thumb to the other fist, 56 cm on')), L: second('the bar') },
  PlayTrumpet: { R: of('trumpet', { ...handle('trumpet, round its valves: the mouthpiece 23 cm behind the fist'), mouth: true }), L: second('its tubes, a hand ahead of the valves') },
  PlayPanpipes: { R: of('panpipes', { ...handle('pan pipes, by the end of the long reeds: between the thumb and the flat fingers, the rest of them out along the knuckles'), mouth: true }), L: second('their other end') },
  Game: { R: of('gamepad', handle('controller, by its right horn: its face up, its front edge ahead'), 'dronecontroller'), L: second('its left horn') },
  Drip: { R: of('pipette', handle('pipette, its tip 19 cm down past the little finger, the thumb over its plunger')), L: of('testtube', handle('what the drop falls into, by its middle: its mouth 8 cm over the fist'), 'beaker', 'labflask') },
  Peer: { R: fixed('the wheel at the side of a microscope'), L: fixed('the table') },
  ChalkUp: { R: of('chalk', item('chalk, in the fingertips with its point down')) },
  BearStretcher: { R: of('stretcher', handle('stretcher, by its right pole: the poles go on ahead to whoever bears the other end')), L: second('its other pole, 58 cm to the left') },
  Protest: { R: of('placard', handle('a board on a stick, the lower of two fists: the board 92 cm up')), L: second('the stick, 30 cm higher') },
  PlantFlag: { R: { ...of('plantflag', handle('a flag on a pointed pole, the upper of two fists: its point 1.2 m under it')), to: ARTS.Flag.lets }, L: second('the pole, 26 cm lower') },
  Signal: { R: of('signalflag', handle('a flag on a short stick, held on in the way of the arm')), L: of('signalflag', handle('the other flag')) },
  Blow: { R: of('glasspipe', { ...handle('glassblower\'s pipe, near its mouthpiece: that is 20 cm out past the thumb, the glass 1.1 m the other way'), mouth: true }), L: second('the pipe, 20 cm nearer the glass') },
  Plunge: both({ ...fixed('the bar of a detonator'), from: 0.62, to: 2.95 }),
  SkipRope: { R: of('skippingrope', handle('skipping rope, by its handle: the rope off its end past the thumb, the other handle 84 cm to the left')), L: second('its other handle') },
  FlyKite: { R: of('kite', handle('the reel of a kite\'s line, upright: the kite over it and ahead')), L: second('the line, a forearm further up') },
  PlayBagpipes: { R: of('bagpipes', { ...handle('bagpipes, low on the chanter: the bag under the other arm, the mouthpiece 40 cm up'), mouth: true }), L: second('the chanter, over the right hand') },
  PlayAccordion: { R: of('accordion', handle('accordion, at the keys of its right end: before the belly, its front ahead')), L: second('its left end, drawn out and pushed home') },
  ListenChest: { R: fixed('the disc of a stethoscope, on the breast of whoever is before one'), L: fixed('their shoulder') },
  Dowse: { R: of('diviningrod', handle('a forked twig, by its right arm: the point ahead, the left arm 26 cm to the left')), L: second('its left arm') },
  PickLitter: { R: of('litterpicker', handle('a tube with claws at its end, by its grip: they are 90 cm ahead of the fist, on the ground and then over a bin')) },
  BlowLeaves: { R: of('leafblower', handle('leaf blower, by its grip, before the right hip: its tube ahead and down, swept from side to side')) },
  JetHover: both(fixed('the grips at the ends of the two arms of a jetpack, ahead of the hips')),
  JetDash: both(fixed('the grips of a jetpack, drawn in to the hips')),
  Console: { R: fixed('the slider, the switches and then the edge of the panel'), L: fixed('its keys, its button and then its edge') },
  Hack: { R: fixed('the screen on the back of the left forearm, from 4 to 13 cm over the wrist (`wristcomp` has it there)') },
  ClaspArm: { R: fixed('the forearm of whoever is greeted, under the elbow') },
  TipHat: { R: fixed('the front of the brim') },
  FistBump: { R: fixed('the fist of whoever is greeted') },
  Punch: { R: { ...handle('the fist: bare, or in iron'), also: ['knuckledusters'] } },
  Uppercut: { R: { ...handle('the fist: bare, or in iron'), also: ['knuckledusters'] } },
  WashClothes: { R: of('cloth', item('the wet cloth, bunched under both hands')), L: second('the wet cloth') },
  Dust: { R: of('featherduster', handle('feather duster, its feathers out past the thumb')) },
  DrawCut: { R: { ...handle('a long blade with an edge, from its scabbard straight into the cut'), from: 0.36, also: ['katana', 'sword', 'sabre', 'scimitar', 'cutlass'] } },
  CastNet: { R: of('castnet', handle('a casting net gathered up, hung from the fist by its middle; its line stays in the hand'), 'fightnet'), L: second('a fold of its rim, let go with it') },
};
// (a blow in three parts has in hand what the whole has: taken up before it is cut or after, let go of the same)
for (const [name, cut] of Object.entries(CUT_AT)) {
  const blow = (PARTS[`${name}Strike`] ?? PARTS[`${name}Release`]).blow!;
  DEFS[name].blow = { ...blow, free: Math.round((blow.free + cut) * 1000) / 1000 };
  if (!HELD[name as ClipName]) continue;
  const cutOf = ({ from = 0, to, ...use }: HandUse, part: string): HandUse => ({ ...use, ...(part === 'Ready' && from > 0 ? { from } : {}), ...(part === 'Strike' && to !== undefined ? { to: Math.round((to - cut) * 1000) / 1000 } : {}) });
  for (const part of ['Ready', 'Hold', 'Strike'] as const) HELD[`${name}${part}` as ClipName] = Object.fromEntries(Object.entries(HELD[name as ClipName]!).map(([hand, use]) => [hand, cutOf(use!, part)]));
}
for (const name of ['BandageArmReady', 'BandageArmHold', 'BandageArmEnd', 'BandageSideReady', 'BandageSideHold', 'BandageSideEnd', 'BandageThighReady', 'BandageThighHold', 'BandageThighEnd', 'TendHold', 'TendStandHold'] as const) HELD[name] = { R: of('bandage', item('a roll of linen, wound off as the hand goes round')), L: fixed('its other end, or the arm it goes round') };
HELD.StitchHold = { R: of('needle', item('needle, pinched, its point to the wound: in, and drawn out to the right'), 'tweezers'), L: fixed('the edges of the wound, held together') };
for (const name of ['CastStaffFails', 'CastStaffReady', 'CastStaffHold', 'CastStaffRelease'] as const) HELD[name] = { R: of('wizardstaff', handle('staff as tall as a man, a little over half-way up: its foot on the ground')) };
// (the way into a stroke and out of it: what its loop has, the other hand on the haft as long as it is there)
for (const name of ['Chop', 'Mine'] as const) {
  const { R, L } = HELD[name]!;
  HELD[`${name}Ready`] = { R, L: { ...L!, from: 0.42 } }, HELD[`${name}End`] = { R, L: { ...L!, to: 0.12 } };
}
for (const name of ['SkinReady', 'Skin', 'SkinEnd'] as const) HELD[name] = { R: of('skinningknife', handle('a skinning knife, its edge down along the hide'), 'flintknife', 'knife', 'dagger'), ...(name === 'Skin' ? { L: fixed('the edge of the hide, drawn up off what the knife frees') } : {}) };
for (const [name, hands] of Object.entries(HELD)) DEFS[name].hands = hands;

// what the work of a house is done at: things with their own size, in metres from the figure's place (to its left, up, ahead)
// (those of `TAKES` can be told that theirs is higher or lower, `Flexoid.workAt`: where it then is, `placesOf`)
const WORKPLACES: Partial<Record<ClipName, ClipPlace[]>> = {
  ChopLog: PLACED.ChopLog(),
  Stir: PLACED.Stir(),
  Slice: PLACED.Slice(),
  Sweep: [{ thing: 'floor: where a stroke of the broom begins', at: [0.42, 0, 0.52] }, { thing: 'floor: where it ends', at: [-0.05, 0, 0.36] }],
  Hoe: [{ thing: 'ground: where the hoe bites', at: [0.06, 0, 0.8] }, { thing: 'ground: where it is drawn to', at: [0.06, 0, 0.42] }],
  Mow: [{ thing: 'grass: where a stroke of the scythe begins', at: [-0.81, 0, 0.73] }, { thing: 'grass: where it ends', at: [0.68, 0, 0.92] }],
  Chainsaw: [{ thing: 'log on a trestle or a felled trunk: where the bar goes down through it, from 0.8 m up to 0.6 m', at: [-0.08, 0.7, 0.7] }],
  Thresh: [{ thing: 'floor: the sheaves under the beater', at: [-0.05, 0, 1.45] }],
  Lay: [{ thing: 'wall: the top of the course that is laid on', at: [0, 0.9, 0.46] }],
  Snip: [{ thing: 'table: the cloth on it, where the cut begins; it goes 0.2 m on from there, away from the cutter', at: [-0.06, 0.9, 0.28] }],
  ...SKIRMISH_PLACES,
  ...STANDARD_PLACES,
  ...GATHERING_PLACES,
  ...WORKED_PLACES,
  ...HEARTH_PLACES,
  ...TRADE_PLACES,
  ...RITE_PLACES,
  ...ARTS_PLACES,
  ...ALOFT_PLACES,
  ...PASTIME_PLACES,
  ...GREETING_PLACES,
  ...COMPANY_PLACES,
  DriveCart: [{ thing: 'the harness: the ring the rein on the left goes through, on its way to the bit', at: ROPE_ENDS.ring, end: 'near' }, { thing: 'the same, on the right', at: [-ROPE_ENDS.ring[0], ROPE_ENDS.ring[1], ROPE_ENDS.ring[2]], end: 'off' }],
  HangWash: [{ thing: 'washing line: where the piece is hung', at: [0, 1.62, 0.38] }, { thing: 'basket, on something knee high: where the next piece is taken from', at: [0.2, 0.8, 0.36] }],
  Measure: [{ thing: 'table: its top, under the middle of the rule', at: [-0.02, 0.9, 0.34] }],
  Pitch: [{ thing: 'ground: the heap of hay the fork goes into', at: [0.03, 0, 0.92] }, { thing: 'the top of the load it is pitched on to, to the left: the tines at their highest', at: [0.34, 1.92, 0.52] }],
  Lead: [{ thing: 'the beast: the ring of its halter', at: ROPE_ENDS.halter, end: 'rope' }],
  Couch: [{ thing: 'the mount: the ring of its bit, to the left', at: ROPE_ENDS.bit, end: 'near' }, { thing: 'the same, to the right', at: [-ROPE_ENDS.bit[0], ROPE_ENDS.bit[1], ROPE_ENDS.bit[2]], end: 'off' }],
  Ride: [{ thing: 'the mount: the ring of its bit, to the left', at: ROPE_ENDS.bit, end: 'near' }, { thing: 'the same, to the right', at: [-ROPE_ENDS.bit[0], ROPE_ENDS.bit[1], ROPE_ENDS.bit[2]], end: 'off' }],
  Sling: [{ thing: 'the mark: any way ahead, this is ten metres off', at: [0, 1.4, 10], end: 'strings', from: ROPE_THROWS.stone, lets: true }],
  Lasso: [{ thing: 'the beast: its neck, which the noose comes over', at: ROPE_ENDS.neck, end: 'line', from: ROPE_THROWS.noose, time: 0.7, holds: true, again: [3.5, 4.75] }],
  ThrowHook: [{ thing: 'the top of a wall or a rail: where the iron bites', at: ROPE_ENDS.edge, end: 'line', from: ROPE_THROWS.hook, time: 0.85, holds: true, again: [3.6, 4.6] }],
  Hose: [{ thing: 'floor: the hose lies here, on its way from the pump', at: ROPE_ENDS.hose, end: 'hose' }],
  CastNet: [{ thing: 'water, a hand deep or more: where the middle of the net comes down', at: ROPE_ENDS.water, end: 'net', from: ROPE_THROWS.net, time: 0.75 }],
  Cycle: [{ thing: 'bicycle: the middle of its bar', at: [0, 1.02, 0.5] }, { thing: 'the bracket its cranks go round, 17 cm cranks', at: [0, 0.27, 0.1] }],
  Jackhammer: [{ thing: 'ground that is broken: where the steel goes in', at: [0, 0, 0.3] }],
  Drill: [{ thing: 'wall, post or door: where the bit goes in', at: [-0.12, 1.265, 0.5] }],
  Saw: [{ thing: 'board on a trestle, 0.72 m up: where the saw goes through it', at: [-0.14, 0.72, 0.5] }],
  Wipe: PLACED.Wipe(),
  Lever: [{ thing: 'what is prised: where the claw of the bar goes in under its edge', at: [0.36, 0.55, 0.42] }],
  Prune: [{ thing: 'a shoot that sticks out toward the figure, rising a little to its tip: where it is cut, 7.5 cm behind the hand that has the tip', at: [0.06, 1.04, 0.43] }, { thing: 'a second shoot, higher: where it is cut', at: [-0.03, 1.18, 0.43] }],
};
for (const [name, world] of Object.entries(WORKPLACES)) DEFS[name].world = world;
for (const [name, works] of Object.entries({ ...WORKED_PARTS, ...COMPANY_PARTS, ...HEARTH_PARTS, ...TRADE_PARTS, ...RITE_PARTS, ...ARTS_PARTS, ...ALOFT_PARTS, ...PASTIME_PARTS })) DEFS[name].works = works;
for (const [name, tossed] of Object.entries(TOSSED)) DEFS[name].tossed = tossed;
DEFS.ShoulderSack.world = DEFS.SetDownSack.world = [SACK_STANDS];
DEFS.TugSack.world = [SACK_TUGGED, SACK_SHOULDER];
DEFS.PourOut.world = PLACED.PourOut();
DEFS.SetDownPail.world = DEFS.TakeUpPail.world = PLACED.SetDownPail();
DEFS.OfferCup.world = PLACED.OfferCup();
for (const [name, takes] of Object.entries(TAKES)) DEFS[name].takes = takes;
DEFS.CarryArms.borne = SACK_BORNE;
DEFS.CarryCrook.borne = BASKET_BORNE;
DEFS.Carry.borne = CRATE_BORNE;
DEFS.Cradle.borne = BABY_BORNE;
// and two are posed to things of their own size that are in the hands, with no place in the world to name
for (const name of ['Dig', 'Pour', 'PourJug', 'CarryHung', 'CarryCrook', 'Spyglass', 'Binoculars', 'Photograph', 'Swig', 'CarryArms'] as const) DEFS[name].sized = true;
for (const name of ['Spyglass', 'Binoculars', 'Photograph', 'Facepalm'] as const) DEFS[name].toEye = true;

const mark = (kind: MarkKind, bone: BoneName) => (...at: number[]): ClipMark[] => at.map((t) => ({ t, kind, bone }));
const stepL = mark('step', 'LeftFoot');
const stepR = mark('step', 'RightFoot');
const steps = (...at: number[]) => [...stepL(...at), ...stepR(...at)]; // both feet together
const leap = mark('leap', 'Hips');
const land = mark('land', 'Hips');
const strike = mark('strike', 'RightHand');
const kick = mark('strike', 'RightFoot');
const launch = mark('launch', 'RightHand');
const struck = mark('struck', 'Chest');
const reach = mark('reach', 'RightHand');
const reachL = mark('reach', 'LeftHand');
const release = mark('release', 'RightHand');
const releaseL = mark('release', 'LeftHand');
const take = mark('take', 'RightHand');
const stow = mark('stow', 'RightHand');
const takeL = mark('take', 'LeftHand');
const stowL = mark('stow', 'LeftHand');

/**
 * The moments of each clip, in seconds, read off the motion (`scripts/dev/marks.ts` prints what the feet and hands do).
 * A gait plants the left foot at the start of the loop. Where a clip is not listed it has none: nothing in it lands, lets go or arrives.
 */
const MARKS: Partial<Record<ClipName, ClipMark[][]>> = {
  ...Object.fromEntries(GAIT_NAMES.map((n) => [n, [stepL(0), stepR(GAIT[n].time / 2)]])),
  ...Object.fromEntries(Object.entries(FACING).map(([n, d]) => [n, [stepL(0), stepR(d.duration / 2)]])),
  Sneak: [stepL(0), stepR(0.75)],
  March: [stepL(0), stepR(0.5)],
  Stroll: [stepL(0), stepR(0.8), stepL(1.6), stepR(2.4)],
  Wade: [stepL(0), stepR(0.9)],
  Balance: [stepL(0), stepR(1.2)],
  Wounded: [stepL(0), stepR(0.75)],
  Skip: [stepL(0), stepL(0.44), stepR(0.55), stepR(0.99)],
  Drunk: [stepL(0), stepR(0.6), stepL(1.2), stepR(1.8)],
  TieBoot: [stepR(0.6, 4.15)],
  KickBall: [kick(0.5), stepR(0.97)],
  Push: [stepL(0), stepR(0.6)],
  Plough: [stepL(0), stepR(0.62)],
  Pull: [stepL(0), stepR(0.65)],
  Drag: [stepL(0), stepR(0.75)],
  Carry: [stepL(0), stepR(0.55)],
  Barrow: [stepL(0), stepR(0.55)],
  WalkBack: [stepL(0), stepR(0.55)],
  StrafeLeft: [stepL(0), stepR(0.4)],
  StrafeRight: [stepR(0), stepL(0.4)],
  TurnLeft: [stepL(0.38), stepR(0.72)],
  TurnRight: [stepR(0.38), stepL(0.72)],
  WalkLaden: [stepL(0), stepR(0.65)],
  Limp: [stepL(0), stepR(0.81)],
  Shamble: [stepL(0)], // the other foot is dragged
  Jump: [leap(0.7), land(1.16)],
  JumpHigh: [leap(0.7), land(1.4)],
  ...Object.fromEntries(Object.entries(LEAPS).map(([name, l]) => [name, [stepL(0), leap(l.leap), land(l.land)]])),
  Land: [land(0.1)],
  Flip: [leap(0.5), land(1.06)],
  Vault: [leap(0.14), reachL(0.26), land(0.85)],
  Dodge: [stepR(0.24, 0.85)],
  Roll: [steps(0.74)],
  Slide: [stepL(1.16)],
  Climb: [reachL(0.3), stepR(0.3), reach(0.9), stepL(0.9)], // a hand takes a rung as the opposite foot does
  Mantle: [stepR(0.95), stepL(1.3)],
  ClimbUp: [reach(0.3), reachL(0.3), leap(0.42), land(0.84)],
  Bow: [stepR(0.77, 2.77)],
  Salute: [stepR(0.29, 1.94)],
  Clap: [reach(0, 0.4)],
  Handshake: [reach(0.5), release(1.8)],
  HighFive: [reach(0.56)],
  Dance: [stepR(0.45), stepL(1.45)],
  Cheer: [leap(0.29), land(0.77)],
  Angry: [stepR(0.27)],
  Startled: [steps(0.35), stepR(1.2)],
  PickUp: [reach(0.85)],
  Lift: [reach(0.55), reachL(0.55)],
  DrawCut: [stepL(0.27), reach(0.32), take(0.36), stepL(0.66), strike(0.66), stepL(1.52)], // drawn and cut in one, over a long step; back into the guard
  DrawSword: [stepL(0.3), reach(0.36), take(0.4), stepR(0.68)], // a step with each foot into the guard, and back out of it
  SheatheSword: [stepR(1.38), stow(1.46), release(1.6), stepL(1.88)],
  DrawDagger: [stepL(0.26), reach(0.3), take(0.34), stepR(0.8)], // the lead foot forward as the hand goes for the hilt, the rear one back as the blade comes over
  SheatheDagger: [stepR(0.46), stow(1.15), release(1.28), stepL(1.5)],
  DrawPistol: [reach(0.24), take(0.27), reachL(0.75)], // the other hand comes to the butt as the pistol comes level
  HolsterPistol: [releaseL(0.2), stow(0.86), release(0.98)],
  DrawBack: [reach(0.42), take(0.46)],
  SheatheBack: [stow(1.56), release(1.7)],
  DrawDaggers: [stepL(0.26), reach(0.3), reachL(0.3), take(0.34), takeL(0.34), stepR(0.8)],
  SheatheDaggers: [stepR(0.46), stow(1.15), stowL(1.15), release(1.28), releaseL(1.28), stepL(1.5)],
  DrawAxe: [stepL(0.29), reach(0.32), take(0.36), stepR(0.79)],
  StowAxe: [stepR(0.56), stow(1.2), release(1.34), stepL(1.6)],
  DrawShield: [reachL(0.42), takeL(0.46)],
  StowShield: [stowL(1.5), releaseL(1.66)],
  DrawStaff: [reach(0.36), take(0.4)],
  StowStaff: [stow(1.4), release(1.55)],
  DrawCrossbow: [reach(0.44), take(0.48), reachL(1.35)], // the other hand comes to the tiller as the nose comes round
  StowCrossbow: [releaseL(0.2), stow(1.6), release(1.76)],
  BeltTake: [reach(0.34), take(0.38)],
  BeltPut: [stow(1.0), release(1.14)],
  SlateTake: [reach(0.46), take(0.5)],
  SlatePut: [stow(1.4), release(1.54)],
  Interact: [reach(0.35), release(1.05)],
  Knock: [strike(0.61, 0.87, 1.13)],
  OpenDoor: [reach(0.5), release(1.75)], // the hand is on the handle; and lets the door go
  Peek: [reach(0.6), release(3.2)],
  Curtsy: [stepR(0.62, 2.5)],
  PressButton: [reach(0.5), release(0.78)],
  Swipe: [reach(0.44), release(0.98)], // the card into the slot, and out of it
  PullLever: [reach(0.55), strike(1.02), release(2.0)],
  Give: [release(1.1)],
  ShowPapers: [reach(0.7)], // it is up where it can be read, until 2.3
  PickFruit: [reach(1.3)],
  Take: [reach(0.5)],
  TakeSlow: [reach(TAKEN.on)],
  PileStone: [reach(LAID.on), release(3.8)],
  Throw: [stepL(0.57), launch(0.58), stepL(1.2)],
  Bat: [stepL(1.18), strike(1.36)], // the front foot down, and the bat through the ball
  RollDice: [launch(1.12)],
  Catch: [reach(0.5), stepR(0.57, 1.14)],
  Gather: [reach(0.6), release(1.85)],
  Chop: [strike(0.84)],
  ChopLog: [strike(0.83)], // the edge stops in the wood at 0.84
  Mine: [strike(0.77)],
  Dig: [strike(0.4), launch(1.24)], // the spade bites, and the load is thrown off it
  Hammer: [strike(0.54)],
  Forge: [strike(0.51, 1.25, 2.0)],
  HangWash: [release(2.1)], // pegged: the hand lets the piece go
  Snip: [strike(0.3, 0.75, 1.2, 1.65)], // the blades shut
  Thresh: [strike(1.1)],
  Pitch: [launch(1.63)], // the hay leaves the tines
  Chisel: [strike(0.54)],
  Stir: [strike(2.84, 3.1)], // the spoon knocked on the rim of the pot
  Lever: [strike(0.76, 1.8)], // the bar is borne down on: the thing creaks, and then gives
  Prune: [strike(0.85, 2.5), releaseL(1.5, 3.15)], // the shears close on a shoot, and the cutting is let fall
  Pour: [launch(1.45)], // the water comes, and runs for a second and a half
  PourJug: [launch(1.45)],
  PourOut: [launch(1.45)], // the same, into a cup that is not the pourer's
  OfferCup: [reach(0.75)], // the cup is out where it is filled, until 3.3
  ReadGauge: [reach(1.1, 3.05)], // the gauge is up where it measures; and before the eyes, where it is read
  Examine: [reach(0.95)], // the thing is before the eye, until 4.2
  Cuff: [reachL(0.6), reach(1.1), release(1.74)], // a ring on the first wrist at 1.1, on the second at 1.74
  Inject: [reach(1.45)], // the needle is in, until 2.75
  Weigh: [reachL(1.6)], // the goods are in the pan, and the beam rocks until about 3.4
  Pet: [reach(1.05)], // the hand is on the animal, and strokes it until 3.0
  Photograph: [reach(0.9)], // the camera is at the eye; the picture is taken at 1.95
  Grind: [strike(1.48), strike(2.98)], // the pestle comes down
  Drum: [strike(0.2), strike(1.4), strike(2.2)], // the three hard beats of the round
  Binoculars: [reach(0.95)], // the glasses are at the eyes: what they show begins here, and ends at 4.4
  ReadCompass: [reach(0.7)],
  Swig: [reach(0.9)], // the mouth of the bottle is at the lips, until 2.3
  SetDownPail: [release(PAIL.leave)], // its foot is on the ground and the hand comes off the bail
  TakeUpPail: [reach(PAIL.take)], // the fist closes on the bail of the pail that stands there
  ShoulderSack: [reach(SACK_TIMES.take)], // the fist closes on the neck of the sack that stands there
  SetDownSack: [release(SACK_TIMES.leave)], // it stands on the floor and the hand comes off it
  Spyglass: [reach(1.0)], // the glass is at the eye: what it shows begins here, and ends when the head comes off it at 4.5
  Slice: [strike(0.3, 0.66, 1.02, 1.38, 1.74)], // the knife through to the board
  Hoe: [strike(0.97)], // the blade on its way into the ground, at its fastest
  Mow: [strike(0.66)],
  Reap: [strike(1.2)], // the blade through the stalks // the blade through the grass at its fastest
  Saw: [strike(0.15, 0.9)], // each stroke at its fastest through the wood
  Sweep: [mark('strike', 'LeftHand')(0.4, 1.7)], // the broom at its fastest across the floor, where the dust flies
  Attack: [stepR(0.25), strike(0.54), stepL(0.57), steps(1.18)],
  Slash: [strike(0.41), stepL(0.42, 0.86)],
  CutAcross: [stepL(0.38), strike(0.39)],
  CutBack: [stepR(0.3), strike(0.31)],
  CutDown: [stepL(0.3), strike(0.32), stepL(0.83), stepR(1.01)],
  HewAcross: [stepL(0.49), strike(0.53)],
  BladeParry: [stepR(0.15), mark('struck', 'RightHand')(0.18)], // their blade on the strong of this one
  Riposte: [stepL(0.26), strike(0.27), stepL(0.77), stepR(0.93)],
  ReverseStab: [stepL(0.34), strike(0.38), stepL(0.85)],
  BackStab: [stepL(0.29), reachL(0.28), strike(0.42), mark('release', 'LeftHand')(0.88), stepL(1.19)],
  TwinCut: [stepL(0.35), strike(0.37), stepR(0.62), mark('strike', 'LeftHand')(0.64), stepL(1.01), stepR(1.19)], // the one blade, and the other after it
  HewBack: [stepR(0.39), strike(0.42)],
  HewDown: [stepL(0.49), strike(0.52), stepL(1.17), stepR(1.35)],
  StaffSweep: [stepL(0.4), strike(0.43)],
  StaffButt: [stepR(0.32), strike(0.34)],
  StaffDown: [stepL(0.35), strike(0.38), stepL(1.01), stepR(1.21)],
  Stab: [strike(0.39), stepR(0.36, 0.86)],
  Lunge: [strike(0.44), stepR(0.5, 1.26)],
  ShieldBash: [mark('strike', 'LeftHand')(0.38), stepL(0.38, 0.86)],
  SpearThrust: [strike(0.47), stepL(0.44, 1)],
  ShieldBlock: [mark('struck', 'LeftLowerArm')(0.14)], // the shield is up to meet it
  Smash: [steps(0.7), strike(0.92)],
  Crack: [stepL(0.95, 1.9), strike(1.26)], // the bend is at the end of the thong, out ahead
  StaffStrike: [strike(0.53), stepL(0.52, 1.1)],
  GreatSlash: [stepL(0.68), strike(0.73), stepL(1.5)],
  Punch: [strike(0.24)],
  Uppercut: [strike(0.37)],
  Kick: [kick(0.36), stepR(0.85)],
  Roundhouse: [kick(0.5), stepR(1.09)],
  Parry: [mark('struck', 'LeftLowerArm')(0.14)], // the forearm is there to meet it
  Hit: [struck(0), stepR(0.15, 0.67)],
  HitHead: [mark('struck', 'Head')(0), stepL(0.18, 0.7)],
  HitGut: [mark('struck', 'Hips')(0)],
  Stagger: [struck(0), stepR(0.2, 1.27), stepL(0.44, 0.95)],
  Stumble: [struck(0), stepR(0.2, 1.27), stepL(0.44, 0.95)],
  StaggerSide: [struck(0), stepL(0.2, 1.27), stepR(0.44, 0.95)],
  Shove: [strike(0.3), mark('strike', 'LeftHand')(0.3)],
  Tackle: [stepL(0.5, 1.5), mark('strike', 'RightShoulder')(0.48)],
  Comfort: [reach(0.7), release(2.3)],
  Hug: [reach(0.8), reachL(0.8), release(2.4), releaseL(2.4)],
  Knockdown: [struck(0), land(0.72)],
  Die: [struck(0), land(1.05)],
  Cast: [launch(0.8), stepL(0.82, 1.7)],
  ThrowSpear: [stepL(0.63), launch(0.66), stepL(1.4)],
  Sling: [stepL(ROPE_THROWS.stone, 2.84), launch(ROPE_THROWS.stone)], // the stone leaves the pouch
  Lasso: [stepL(ROPE_THROWS.noose + 0.03, 3.5), launch(ROPE_THROWS.noose), strike(ROPE_THROWS.noose + 0.7)], // the noose is on its way; it is over the neck
  ThrowHook: [launch(ROPE_THROWS.hook), strike(ROPE_THROWS.hook + 0.85)], // the iron is on its way; it bites
  CastNet: [launch(ROPE_THROWS.net), releaseL(ROPE_THROWS.net), strike(ROPE_THROWS.net + 0.75)], // the net is on its way; it is on the water
  BlowDart: [launch(1.17)], // the puff
  WandCast: [launch(0.86), stepL(0.84, 1.6)],
  Summon: [launch(1.7)],
  Shoot: [steps(0.3), reach(0.5), launch(1.65), steps(2.28)],
  FirePistol: [launch(0)],
  FireRifle: [launch(0)],
  FireKneel: [launch(0)],
  FireProne: [launch(0)],
  ReloadPistol: [reachL(0.45), releaseL(0.95)], // a hand to the belt for the magazine, and the magazine home
  Reload: [reachL(0.45), releaseL(0.85)], // a hand to the belt for the magazine, and the magazine home
};
for (const [name, marks] of Object.entries({ ...SKIRMISH_MARKS, ...AHEAD_MARKS, ...DODGE_MARKS, ...HURT_MARKS, ...FALLEN_MARKS, ...YIELDING_MARKS, ...STARVED_MARKS, ...PARTS_MARKS, ...SPELLS_MARKS, ...WEAKNESS_MARKS, ...STANDARD_MARKS, ...GATHERING_MARKS, ...VIEW_MARKS, ...SOLDIER_MARKS, ...DOWNED_MARKS, ...WORKED_MARKS, ...AFIELD_MARKS, ...COMPANY_MARKS, ...HEARTH_MARKS, ...TRADE_MARKS, ...RITE_MARKS, ...ARTS_MARKS, ...ALOFT_MARKS, ...GREETING_MARKS, ...PASTIME_MARKS })) DEFS[name].marks = marks;
for (const [name, marks] of Object.entries(MARKS)) DEFS[name].marks = marks.flat().sort((a, b) => a.t - b.t);

/** What the seated clips sit on. Where that is depends on the body: `bakeClip` works it out for each (`clip.userData.contacts`). */
const SEATS: Partial<Record<ClipName, SeatInfo>> = {
  Sit: { on: 'chair', thing: 'chair, bench, crate or low wall, with a back or without' },
  Drive: { on: 'chair', thing: 'driving seat, with an upright wheel before the chest and a pedal under the right foot', wheel: true },
  SitGround: { on: 'ground', thing: 'the floor, both hands on it behind the hips' },
  SitCold: { on: 'ground', thing: 'the bare ground, the knees drawn up and the arms folded on them' },
  SitBedside: { on: 'chair', thing: 'the edge of a bed, somebody in it with their head to the left: a hand on it behind the hips' },
  SitFloorCross: { on: 'ground', thing: 'the floor, the shins crossed before the seat' },
  Write: { on: 'chair', thing: 'chair at a desk or a table whose top is just under the hands, the paper under the right one', desk: [-0.03, 0.74, 0.36] },
  Knit: { on: 'chair', thing: 'chair, bench or doorstep' },
  ThrowPot: { on: 'chair', thing: 'the bench of a potter\'s wheel, a knee to each side of it' },
  Milk: { on: 'chair', thing: 'milking stool, lower than a chair, beside the animal: the knees wide round a pail' },
  Cycle: { on: 'saddle', thing: 'saddle of a bicycle: both hands on the bar ahead, the feet on pedals that go round' },
  Row: { on: 'chair', thing: 'thwart of a boat, the back to the bow: a rowlock 0.72 m out at each side and 0.72 m up, feet braced ahead' },
  RidePillion: { on: 'saddle', thing: 'the croup of a mount or the back seat of a machine sat astride, close behind whoever steers it: the arms round their waist' },
  DriveCart: { on: 'chair', thing: 'the box of a cart: a plain board, the feet braced ahead a little higher than the ground under them' },
  Ride: { on: 'saddle', thing: 'saddle of a mount at a gallop, or of a machine sat astride: feet in stirrups, reins low in both hands' },
  Couch: { on: 'saddle', thing: 'saddle of a mount at a gallop: feet braced in the stirrups' },
};
for (const [name, seat] of Object.entries(SEATS)) DEFS[name].seat = seat;

// the clips whose arms and head read over a gait as well as standing, and which of them to lay over it:
// one arm (the other goes on swinging), both, or the head alone. Looked at over Walk and Run, each of them.
// Left out: what the trunk or the legs act (Bow, Laugh, Tired, Sad), and what is aimed out of a turned stance
// (the rifle, Punch, Cast), which points 30 to 40 degrees aside over a body that faces ahead. The pistol keeps its aim.
const over = (part: GesturePart, ...names: ClipName[]): [ClipName, GesturePart][] => names.map((n) => [n, part]);
const GESTURES: [ClipName, GesturePart][] = [
  ...over('L', 'CheckWatch', 'CarryShield', 'RaiseShield'),
  ...over('both', 'CarryGreat', 'CarryCrossbow', 'OpenHand', 'SweepBow', 'Hack', 'Falcon', 'HoldRegalia', 'PlayTrumpet', 'PlayPanpipes', 'Game', 'Drip', 'Protest', 'Signal', 'FlyKite', 'PlayBagpipes', 'PlayAccordion', 'Dowse', 'BlowLeaves'),
  ...over('R', 'Shake'),
  ...over('R', 'CarryBlade', 'CarryStaff', 'ClaspArm', 'TipHat', 'FistBump', 'FlickSalute', 'CarryBody', 'Lead', 'Wave', 'Point', 'Salute', 'ThumbsUp', 'Beckon', 'Halt', 'HighFive', 'Facepalm', 'LookAround', 'Give', 'Take', 'Drink', 'HoldItem', 'RaiseLantern', 'CarryHung', 'CarryCrook', 'CarryShoulder', 'HoldTorch', 'Umbrella', 'RingBell'),
  // the trunk goes with the arm that draws: the hand is on the hilt whatever the gait under it does with the body
  ...over('upper', 'DrawSword', 'SheatheSword', 'DrawDagger', 'SheatheDagger', 'DrawPistol', 'HolsterPistol', 'DrawBack', 'SheatheBack', 'DrawDaggers', 'SheatheDaggers', 'DrawAxe', 'StowAxe', 'DrawShield', 'StowShield', 'DrawStaff', 'StowStaff', 'DrawCrossbow', 'StowCrossbow', 'BeltTake', 'BeltPut', 'SlateTake', 'SlatePut'),
  // and with the arm that has a glass at the eye or a bottle at the lips: the back and the head go with it, and the thing stays where they have it
  ...over('upper', 'AimCrossbow', 'ShootCrossbow', 'SlingQuick', 'Lob'),
  ...over('upper', 'CutQuick', 'HewQuick', 'StaffQuick', 'StabQuick', 'PunchQuick', 'CastQuick', 'BurstQuick', 'ChannelQuick'),
  ...over('upper', 'ChargeLow', 'ChargeMid', 'ChargeFull', 'ChargeRelease', 'WardReady', 'WardHold', 'WardEnd'),
  // cloth wound round one's own arm or side on the way, a hurt body held together, a cast that does not come
  ...over('upper', 'BandageArmReady', 'BandageArmHold', 'BandageArmEnd', 'BandageSideReady', 'BandageSideHold', 'BandageSideEnd', 'HoldStiff', 'CastFails', 'CastStaffFails'),
  ...over('L', 'HoldSide'),
  ...over('R', 'BannerShoulder', 'BearPole'),
  // (whoever carries somebody goes as the load has the trunk)
  ...over('upper', 'HoldChild', 'BearInArms', 'BearShoulders', 'BearLegs', 'LeanOn', 'PropUp'),
  // a light blow gives the chest and the head a jolt and the legs go on with what they do
  ...over('upper', 'Hit', 'HitBehind', 'HitSide', 'HitHead'),
  ...over('upper', 'AimGun', 'FireGun', 'ThrowGun', 'RadioGun'),
  ...over('upper', 'Spyglass', 'ReadGauge', 'Swig', 'Examine', 'Binoculars', 'ReadCompass'),
  // and with the arm that goes into a pocket or a bag; what was taken out is held up in one hand as the walk goes on
  ...over('upper', 'PocketTake', 'PocketPut', 'BackPocketTake', 'BackPocketPut', 'BreastPocketTake', 'BreastPocketPut', 'CoatPocketTake', 'CoatPocketPut', 'PouchTake', 'PouchPut', 'BagTake', 'BagPut', 'PackTake', 'PackPut'),
  ...over('both', 'EatHungry', 'Cradle', 'SipTea', 'CarryArms', 'Talk', 'TalkLow', 'TalkClasped', 'Listen', 'Argue', 'Shrug', 'Clap', 'Phone', 'Cheer', 'Think', 'Angry', 'Yawn', 'Taunt', 'Flex', 'Scared', 'Cry', 'Eat', 'Read', 'Throw', 'Catch', 'Guard', 'Block', 'AimPistol', 'FirePistol', 'TakeNotes', 'GlovesOff'),
  ...over('head', 'Nod', 'ShakeHead'),
];
for (const [name, part] of GESTURES) DEFS[name].gesture = part;
for (const name of ['AimCrossbow', 'ShootCrossbow', 'SlingQuick', 'Lob', 'Hit', 'HitBehind', 'HitSide', 'HitHead', 'AimGun', 'FireGun', 'ThrowGun', 'RadioGun'] as const) DEFS[name].squares = true;

/**
 * The poses that clips have in common (`ClipInfo.from`, `into`), where the clip does not say it of itself: which begin and end in one (a
 * blow out of the guard and back to it), which end in it and which begin in it. tests/timing.test.ts holds every one to a few degrees.
 */
const JOINS: Partial<Record<ClipName, { both?: ClipName[]; into?: ClipName[]; from?: ClipName[] }>> = {
  Guard: { both: ['Punch', 'Parry', 'Uppercut', 'DodgeBack', 'DodgeLeft', 'DodgeRight', 'DodgeBackLeft', 'DodgeBackRight', 'DodgeAheadLeft', 'DodgeAheadRight', 'DodgeRoll'] },
  ShieldGuard: { both: ['ShieldBlock', 'ShieldBash', 'BraceShield'], into: ['ShieldBashStrike'], from: ['ShieldBashReady'] },
  AimCrossbow: { both: ['ShootCrossbow'] },
  AimBehind: { both: ['ShootBehind'], into: ['PlantShield'], from: ['TakeUpShield'] },
  CarryShield: { from: ['PlantShield'], into: ['TakeUpShield'] },
  CarryBlade: { from: ['CutAcross', 'BladeParry'], into: ['CutDown', 'Riposte'], both: ['BackStab', 'CutQuick', 'StabQuick'] },
  CarryReversed: { both: ['ReverseStab'] },
  BladeParry: { from: ['Riposte'] },
  CutAcross: { from: ['CutBack'] },
  CutBack: { from: ['CutDown'] },
  CarryGreat: { from: ['HewAcross'], into: ['HewDown'], both: ['HewQuick'] },
  HewAcross: { from: ['HewBack'] },
  HewBack: { from: ['HewDown'] },
  CarryStaff: { from: ['StaffSweep'], into: ['StaffDown'], both: ['StaffQuick'] },
  StaffSweep: { from: ['StaffButt'] },
  StaffButt: { from: ['StaffDown'] },
  SpearGuard: { both: ['SpearThrust'], into: ['SpearThrustStrike'], from: ['SpearThrustReady'] },
  AimPistol: { both: ['FirePistol', 'ReloadPistol'] },
  AimRifle: { both: ['Rack', 'Reload'] },
  AimGun: { both: ['ThrowGun', 'KickDoor'] },
  AimProne: { into: ['DropProne'], from: ['RiseProne'] },
  DownAim: { both: ['DownFire'], into: ['DownFall'], from: ['DownRise', 'ReviveTake'] },
  Fallen: { into: ['Knockdown'], from: ['GetUp', 'HelpUpTake'] },
  FallenFront: { into: ['KnockdownFront'], from: ['GetUpFront', 'HelpUpTakeFront'] },
  FallenSide: { into: ['KnockdownSide'], from: ['GetUpSide', 'HelpUpTakeSide'] },
  YieldHold: { into: ['Yield'], from: ['YieldBound', 'YieldRise'] },
  YieldKept: { into: ['YieldBound'] },
  StarvedIdle: { both: ['StarvedGrab', 'StarvedBite'], into: ['StarvedEatUp'], from: ['StarvedEatDown'] },
  StarvedGrabHold: { into: ['StarvedGrabReady'], from: ['StarvedGrabStrike'] },
  StarvedBiteHold: { into: ['StarvedBiteReady'], from: ['StarvedBiteStrike'] },
  StarvedEat: { into: ['StarvedEatDown'], from: ['StarvedEatUp', 'StarvedReturn'] },
  StarvedDazed: { into: ['StarvedReturn'], from: ['KneesUp', 'HandUpTake'] },
  ...Object.fromEntries(['Smash', 'GreatSlash', 'Lunge', 'SpearThrust', 'ShieldBash', 'Tackle', 'Throw', 'Shoot'].map((n) => [`${n}Hold`, { into: [`${n}Ready`], from: [`${n}Strike`] }])),
  CastHold: { into: ['CastReady'], from: ['CastRelease', 'CastBroken'] },
  CastHighHold: { into: ['CastHighReady'], from: ['CastHighRelease'] },
  CastStaffHold: { into: ['CastStaffReady'], from: ['CastStaffRelease'] },
  Skin: { into: ['SkinReady'], from: ['SkinEnd'] },
  CastGroundHold: { into: ['CastGroundReady'], from: ['CastGroundRelease'] },
  ChargeFull: { from: ['ChargeRelease'] },
  WardHold: { into: ['WardReady'], from: ['WardEnd'] },
  MendHold: { into: ['MendReady'], from: ['MendEnd'], both: ['TendHold', 'StitchHold'] },
  MendStandHold: { into: ['MendStandReady'], from: ['MendStandEnd'], both: ['TendStandHold'] },
  BannerShoulder: { from: ['BannerSet'], into: ['BannerTake'] },
  KneelArmedHold: { into: ['KneelArmedReady'], from: ['KneelArmedEnd'] },
  ...Object.fromEntries(['Chop', 'Mine', 'Gather', 'Skin'].map((n) => [n, { into: [`${n}Ready`], from: [`${n}End`] }])),
  Fainted: { into: ['Faint', 'FaintWalk'], from: ['RiseWeak'] },
  WeakStand: { into: ['RiseWeak'] },
  WeakWalk: { from: ['FaintWalk'] },
  ...Object.fromEntries(['Arm', 'Side', 'Thigh'].map((n) => [`Bandage${n}Hold`, { into: [`Bandage${n}Ready`], from: [`Bandage${n}End`] }])),
  Sleep: { from: ['Wake'] },
  CarryShoulder: { into: ['ShoulderSack'], from: ['SetDownSack'] },
  CarryHung: { into: ['TakeUpPail'], from: ['SetDownPail'] },
  ViewIdle: { both: ['ViewFire', 'ViewRack', 'ViewReload', 'ViewReloadEmpty', 'ViewMelee', 'ViewThrow'], into: ['ViewRaise', 'ViewUnaim', 'ViewSprintOut', 'ViewShellOut'], from: ['ViewLower', 'ViewAim', 'ViewSprintIn', 'ViewShellIn'] },
  ViewAim: { both: ['ViewFireAim', 'ViewRackAim'], from: ['ViewUnaim'] },
  ViewLower: { from: ['ViewRaise'] },
  ViewShell: { into: ['ViewShellIn'], from: ['ViewShellOut'] },
  ViewSprint: { into: ['ViewSprintIn'], from: ['ViewSprintOut'] },
};
for (const [pose, { both = [], into = [], from = [] }] of Object.entries(JOINS)) {
  for (const name of [...both, ...into]) DEFS[name].into = pose;
  for (const name of [...both, ...from]) DEFS[name].from = pose;
}
// and what each asks of the face (face.ts), at the clip's own moments
for (const name of Object.keys(DEFS)) DEFS[name].face = clipFace(name as ClipName, DEFS[name]);

/** The groups the clips are sorted into, in display order. */
export const CLIP_GROUPS: ClipGroup[] = ['Basics', 'Move', 'Traverse', 'Talk', 'Feel', 'Act', 'Work', 'Fight', 'Ranged', 'View'];

const FPS = 30;
const CAPE = ['Cape1', 'Cape2', 'Cape3', 'Cape4'] as const;
const DOWN = new Vector3(0, -1, 0);

const _lift = new Vector3(), _thigh = new Quaternion(), _one = new Quaternion(), X_AXIS = new Vector3(1, 0, 0), Y_AXIS = new Vector3(0, 1, 0);
/** How far the cloth on a lap goes round its own leg towards the other, where the knees are a third of a thigh's length and more apart: radians. */
const LAP_SAG = 0.7;
/** How far the same cloth is held up off a thigh that is lifted alone, in a stride: drawn tight from that knee to the other leg it passes over the inside of the thigh, not through it. */
const LAP_TAUT = 0.55;
const LAP = (['Left', 'Right'] as const).map((S) => (['UpperLeg', 'LowerLeg', 'Hem', 'Bend', 'Fall', 'Lap', 'BendLap', 'Drape'] as const).map((n) => BONE_INDEX[`${S}${n}`]));
/** How far below the knee the cloth that hangs plumb from it is taken to reach, for the ground under it: reference metres (a skirt to the ankle). */
const HEM_DROP = 0.4;
/** How much a thigh's front faces up: 1 where it is level, 0 where it hangs. */
const facesUp = (hips: Quaternion, thigh: Quaternion): number => _lift.set(0, 0, 1).applyQuaternion(_thigh.copy(hips).multiply(thigh)).y;
/**
 * How far the cloth in front of each leg has come down on it, 0..1 for the left and the right: by how far the thigh is
 * lifted (from a third of the way to level, to two thirds), and only as far as the other thigh is lifted as well. In a
 * seat and a squat it lies in the lap; in a kick, a running stride and a step up it is drawn tight from the lifted
 * knee to the leg that stands, and stays the sheet it is cut as.
 */
export function lapOf(hips: Quaternion, left: Quaternion, right: Quaternion): [number, number] {
  return settled(facesUp(hips, left), facesUp(hips, right));
}
/** The same from how much the front of each thigh faces up in the scene: 1 level, 0 hanging. */
export function settled(l: number, r: number): [number, number] {
  const both = 1 - smoothstep(0.3, 0.7, Math.abs(l - r));
  return [both * smoothstep(0.55, 0.9, l), both * smoothstep(0.55, 0.9, r)];
}

/**
 * What cloth that hangs from the hips does in each frame, on its own bones (`CLOTH_BONES`, `LAP_BONES`): nothing is
 * keyed by hand. While a figure stands or walks the hem goes four fifths of the way with its shin, as a cloth that
 * hangs from the hip does; where the thighs are lifted the hem is the shin's, hanging from the knee, the cloth over
 * the knee turns half as far as what hangs below it, and the lap bones turn the cloth in front of the leg down onto
 * it. In front, what hangs from a lifted knee does not go in under the lap with a shin that goes back (the haunches,
 * feet under a chair): cloth cannot lie on a shin whose front faces the floor, so it hangs plumb (`Fall`), or as near
 * to plumb as the ground under the knee leaves a hem room.
 */
function hangCloth(frames: Frame[], rig: Rig): void {
  const J = rig.joints, drop = HEM_DROP * rig.K;
  for (const fr of frames) {
    const hips = fr.q[BONE_INDEX.Hips], lifted = lapOf(hips, fr.q[LAP[0][0]], fr.q[LAP[1][0]]);
    LAP.forEach(([upper, lower, hem, bend, fall, ...laps], side) => {
      const g = lifted[side], S = side ? 'Right' : 'Left';
      fr.q[hem] = new Quaternion().slerp(_one.copy(fr.q[lower]).invert(), 0.2 * (1 - g));
      // how far the hem's front faces the floor, which is how far the shin is off plumb towards the back; and how far off plumb a hem must stay to end over the ground
      const shin = _thigh.copy(hips).multiply(fr.q[upper]), knee = _lift.copy(J[`${S}LowerLeg`]).sub(J[`${S}UpperLeg`]).applyQuaternion(shin).y + _lift.copy(J[`${S}UpperLeg`]).sub(J.Hips).applyQuaternion(hips).y + fr.hips.y;
      shin.multiply(fr.q[lower]).multiply(fr.q[hem]);
      const back = Math.atan2(-_lift.set(0, 0, 1).applyQuaternion(shin).y, _lift.set(0, 1, 0).applyQuaternion(shin).y);
      const plumb = g * Math.max(0, back - Math.acos(clamp((knee - 0.02 * rig.K) / drop, 0, 1)));
      fr.q[fall] = new Quaternion().setFromAxisAngle(X_AXIS, -plumb);
      fr.q[bend] = new Quaternion().slerp(_one.copy(fr.q[lower]).multiply(fr.q[hem]).multiply(fr.q[fall]), 0.5);
      // and where the knees are apart the cloth between them hangs into the gap: each side's goes round its own leg, inwards
      const out = (side ? -1 : 1) * _lift.set(0, -1, 0).applyQuaternion(fr.q[upper]).x;
      // (a run and a kick; a walk leaves the cloth as it hangs, and so does kneeling on the other knee)
      const Other = side ? 'Left' : 'Right', stands = _lift.copy(J[`${Other}LowerLeg`]).sub(J[`${Other}UpperLeg`]).applyQuaternion(fr.q[LAP[1 - side][0]]).add(J[`${Other}UpperLeg`]).sub(J.Hips).applyQuaternion(hips).y + fr.hips.y;
      const alone = smoothstep(0.66, 0.8, facesUp(hips, fr.q[upper]) - facesUp(hips, fr.q[LAP[1 - side][0]])) * smoothstep(0.2 * rig.K, 0.32 * rig.K, stands);
      // (what hangs below the knee has no gap to hang into: between two knees it is a curtain from one to the other)
      const turn = _thigh.setFromAxisAngle(X_AXIS, LAP_TURN * g - LAP_TAUT * alone), lap = _one.setFromAxisAngle(Y_AXIS, (side ? 1 : -1) * LAP_SAG * g * clamp(out / 0.35, 0, 1)).multiply(turn);
      laps.forEach((b, i) => (fr.q[b] = (i < 2 ? lap : turn).clone()));
    });
  }
}

/**
 * Cape bones are not keyed by hand: a small pendulum solver hangs a chain from
 * the shoulder blades, drags it with the motion and keeps it behind the back,
 * the seat and the swinging legs. The result is baked into the clip, so it
 * plays in any engine. Lengths are the reference skeleton's, scaled by K.
 */
function solveCape(frames: Frame[], info: ClipInfo, K: number, dt: number): Quaternion[][] {
  const n = frames.length;
  const out: Quaternion[][] = frames.map(() => []);
  const dirs = CAPE.map(() => DOWN.clone());
  // the cape only knows the wind from ahead: going backwards or sideways it gets what there is of it
  const under = Math.max(0, (info.speed ?? 0) * Math.cos(((info.heading ?? 0) * Math.PI) / 180));
  const passes = info.loop ? 4 : 1;
  const SEG = 0.22 * K; // spacing of the cape joints
  const TAIL = 0.5 * K; // cloth carried by the last joint
  const REST = 0.12 * K; // how far behind the spine the chain hangs at rest
  const prevP = frames[0].chestP.clone();
  const vel = new Vector3();
  const target = new Vector3();
  const local = new Vector3();
  const P = new Vector3();
  const E = new Vector3();
  const chestInv = new Quaternion();
  const hipsInv = new Quaternion();
  const q = new Quaternion();
  const swing = new Quaternion();
  const chestDown = new Vector3();
  const thigh = new Vector3();
  const shin = new Vector3();
  // legs in the hips' side view: [hipY, hipZ, kneeY, kneeZ, ankleY, ankleZ] per leg
  const legs = [new Float32Array(6), new Float32Array(6)];
  const LEG = [
    [BONE_INDEX.LeftUpperLeg, BONE_INDEX.LeftLowerLeg],
    [BONE_INDEX.RightUpperLeg, BONE_INDEX.RightLowerLeg],
  ];
  // flutter repeats with the clip, so loops stay seamless
  const duration = (n - 1) * dt;
  const w1 = (TAU * Math.max(1, Math.round(duration * 1.3))) / duration;
  const w2 = (TAU * Math.max(1, Math.round(duration * 1.9))) / duration;

  /** Push a point of the chain out of the body. */
  const collide = (fr: Frame, pt: Vector3): void => {
    // back: a plane behind the chest that gives way below the waist
    local.copy(pt).sub(fr.chestP).applyQuaternion(chestInv);
    const below = Math.max(0, -0.26 * K - local.y);
    const backZ = -REST + 0.004 * K + below * 0.9;
    if (local.z > backZ) {
      local.z = backZ;
      pt.copy(local).applyQuaternion(fr.chestQ).add(fr.chestP);
    }
    // seat and legs, seen from the side in the hips' frame
    local.copy(pt).sub(fr.hips).applyQuaternion(hipsInv);
    let maxZ = Infinity;
    if (local.y > -0.24 * K) maxZ = -REST + 0.004 * K + Math.max(0, local.y - 0.12 * K) * 0.9;
    for (const l of legs) {
      for (let s = 0; s < 2; s++) {
        const ay = l[s * 2], az = l[s * 2 + 1], by = l[s * 2 + 2], bz = l[s * 2 + 3];
        const r = (s ? 0.1 : 0.115) * K;
        const dy = by - ay, dz = bz - az;
        const u = clamp(((local.y - ay) * dy + (local.z - az) * dz) / (dy * dy + dz * dz), 0, 1);
        const cy = ay + dy * u, cz = az + dz * u;
        const off = local.y - cy;
        if (Math.abs(off) < r) maxZ = Math.min(maxZ, cz - Math.sqrt(r * r - off * off));
      }
    }
    if (local.z > maxZ) {
      local.z = maxZ;
      pt.copy(local).applyQuaternion(fr.q[BONE_INDEX.Hips]).add(fr.hips);
    }
    // floor
    if (pt.y < 0.03 * K) pt.y = 0.03 * K;
  };

  for (let pass = 0; pass < passes; pass++) {
    for (let f = 0; f < n; f++) {
      if (info.loop && f === n - 1 && pass < passes - 1) continue; // last frame repeats the first
      const fr = frames[f];
      const time = f * dt, speed = info.travels === undefined || time < info.travels ? under : 0;
      vel.copy(fr.chestP).sub(prevP).divideScalar(dt * K);
      if (vel.length() > 6) vel.setLength(6);
      prevP.copy(fr.chestP);
      const hipsQ = fr.q[BONE_INDEX.Hips];
      chestInv.copy(fr.chestQ).invert();
      hipsInv.copy(hipsQ).invert();
      chestDown.copy(DOWN).applyQuaternion(fr.chestQ);
      for (let s = 0; s < 2; s++) {
        thigh.copy(DOWN).applyQuaternion(fr.q[LEG[s][0]]);
        shin.copy(DOWN).applyQuaternion(q.copy(fr.q[LEG[s][0]]).multiply(fr.q[LEG[s][1]]));
        const l = legs[s];
        l[0] = 0;
        l[1] = 0;
        l[2] = l[0] + thigh.y * 0.43 * K;
        l[3] = l[1] + thigh.z * 0.43 * K;
        l[4] = l[2] + shin.y * 0.45 * K;
        l[5] = l[3] + shin.z * 0.45 * K;
      }
      // the chain starts between the shoulder blades
      P.set(0, 0.22 * K, -REST).applyQuaternion(fr.chestQ).add(fr.chestP);
      let parentW = fr.chestQ.clone();
      for (let i = 0; i < 4; i++) {
        const depth = (i + 1) / 4;
        // gravity, drag from travel and from the body's own motion, flutter
        target.set(0, -1, 0);
        target.z -= speed * 0.13 * (0.15 + 1.3 * depth);
        target.x -= vel.x * 0.1 * (0.4 + depth);
        target.z -= vel.z * 0.1 * (0.4 + depth);
        // air catches the cloth on the way down and holds it back on the way up
        const fall = Math.max(0, -vel.y);
        target.y += fall * 0.2 * depth - Math.max(0, vel.y) * 0.03;
        target.z -= fall * 0.16 * depth;
        const fl = (0.012 + 0.03 * Math.min(speed, 5)) * depth;
        target.x += fl * 0.7 * sin(time * w1 - i * 1.3);
        target.z += fl * cos(time * w2 - i * 1.1);
        target.normalize();
        const rate = 15 / (1 + i * 0.7);
        dirs[i].lerp(target, 1 - Math.exp(-dt * rate)).normalize();
        // the body is solid: bend the segment around it
        const last = i === 3;
        for (let it = 0; it < 2; it++) {
          E.copy(P).addScaledVector(dirs[i], SEG);
          collide(fr, E);
          dirs[i].copy(E).sub(P).normalize();
          if (last) {
            E.copy(P).addScaledVector(dirs[i], TAIL);
            collide(fr, E);
            dirs[i].copy(E).sub(P).normalize();
          }
        }
        P.addScaledVector(dirs[i], SEG);
        swing.setFromUnitVectors(chestDown, dirs[i]);
        const world = swing.clone().multiply(fr.chestQ);
        out[f][i] = parentW.clone().invert().multiply(world);
        parentW = world;
      }
    }
  }
  if (info.loop) out[n - 1] = out[0].map((x) => x.clone());
  return out;
}

/** Finger curl per clip [left, right]: 0 flat, 0.26 relaxed, 1 fist. Clips may still override it per frame. */
const HANDS: Partial<Record<ClipName, [number, number]>> = {
  TPose: [0, 0],
  Idle: [0.46, 0.52],
  Jump: [0.5, 0.5],
  JumpHigh: [0.5, 0.5],
  Attack: [0.6, 1],
  Cheer: [1, 1],
  Dance: [0.95, 0.95],
  Wave: [0.4, 0.05],
  Sit: [0.36, 0.3],
  SitDown: [0.32, 0.3],
  StandUp: [0.32, 0.3],
  Bow: [0.4, 0.4],
};

/** The longest gap, in frames, that key reduction may leave between two keys. */
const MAX_GAP = 15;

/**
 * Drop the keys a player would put back by itself: a key goes when interpolating
 * between its neighbours that stay lands within `fits` of it. The first and last
 * keys always stay, so loops still close.
 */
function thin(times: Float32Array, values: Float32Array, size: number, fits: (a: number, c: number, i: number, k: number) => boolean): [Float32Array, Float32Array] {
  const n = times.length;
  const keep = [0];
  let a = 0;
  while (a < n - 1) {
    let b = a + 1;
    for (let c = a + 2; c < n && c - a <= MAX_GAP; c++) {
      let ok = true;
      for (let i = a + 1; i < c && ok; i++) ok = fits(a, c, i, (times[i] - times[a]) / (times[c] - times[a]));
      if (!ok) break;
      b = c;
    }
    keep.push(b);
    a = b;
  }
  if (keep.length === n) return [times, values];
  const t = new Float32Array(keep.length);
  const v = new Float32Array(keep.length * size);
  keep.forEach((k, j) => {
    t[j] = times[k];
    for (let s = 0; s < size; s++) v[j * size + s] = values[k * size + s];
  });
  return [t, v];
}

const _qa = new Quaternion();
const _qc = new Quaternion();
const _qi = new Quaternion();

const ARM = ['Shoulder', 'UpperArm', 'LowerArm', 'Hand'];
const _m = new Matrix4();
const _y = new Vector3();
const _q = new Quaternion();
const _qe = new Quaternion();
/** Half round about the edge: a thing the other way up in the fist (`GripAim.turned`). */
const OVER = new Quaternion(0, 0, 1, 0);
const _z = new Vector3();

/** A hand's turn and its grip point's place in the character's space, for one solved frame. */
function gripAt(frame: Frame, rig: Rig, side: 'L' | 'R', rest: Vector3, q: Quaternion, at: Vector3): void {
  let parent: BoneName = 'Hips';
  q.copy(frame.q[BONE_INDEX.Hips]);
  at.copy(frame.hips);
  for (const bone of ['Spine', 'Chest', ...ARM.map((n) => (side === 'L' ? 'Left' : 'Right') + n)] as BoneName[]) {
    at.add(_y.copy(rig.joints[bone]).sub(rig.joints[parent]).multiplyScalar(rig.K).applyQuaternion(q));
    q.multiply(frame.q[BONE_INDEX[bone]]);
    parent = bone;
  }
  at.add(_y.copy(rest).applyQuaternion(q));
}

/** The eye on a hand's own side in the character's space, for one solved frame (`eyeOf`); or the lips, given `mouthOf`. */
function eyeAt(frame: Frame, rig: Rig, side: 'L' | 'R', eye: Vector3, at: Vector3): Vector3 {
  let parent: BoneName = 'Hips';
  _qe.copy(frame.q[BONE_INDEX.Hips]);
  at.copy(frame.hips);
  for (const bone of ['Spine', 'Chest', 'Neck', 'Head'] as BoneName[]) {
    at.add(_y.copy(rig.joints[bone]).sub(rig.joints[parent]).multiplyScalar(rig.K).applyQuaternion(_qe));
    _qe.multiply(frame.q[BONE_INDEX[bone]]);
    parent = bone;
  }
  return at.add(_y.copy(eye).sub(rig.joints.Head).setX(side === 'L' ? eye.x : -eye.x).multiplyScalar(rig.K).applyQuaternion(_qe));
}

/**
 * A left-hander does these the other way round: the clips drawn with something in a hand or taken from the body, and
 * the fight. The rest are the same for everyone (a handshake is with the right hand, a turn to the left goes left).
 */
export function isHanded(name: ClipName): boolean {
  const info = DEFS[name];
  return !!info && (!!info.hands || !!info.carry || info.group === 'Fight' || info.group === 'Ranged');
}

/**
 * The hand a clip has a loose thing in from its start, where it is that hand's alone: holding it, handing it over,
 * putting it away. Played on a character with a thing in one hand only, such a clip goes with the hand that has it.
 * `handled` counts a thing held by a handle as well (a bottle drunk from): what was lifted off the belt is used by
 * the hand that took it.
 */
export function itemHand(name: ClipName, handled = false): Hand | null {
  const h = DEFS[name]?.hands;
  if (!h || (h.L && h.R)) return null;
  const hand = h.L ? 'L' : 'R';
  return (h[hand]!.grip === 'item' || (handled && h[hand]!.grip === 'handle')) && !h[hand]!.from ? hand : null;
}

/** The hand that eats or drinks in a clip: played on a character with a thing in one hand only, it is that hand that does. */
export function mouthHand(name: ClipName): Hand | null {
  const h = DEFS[name]?.hands;
  return h?.R?.mouth ? 'R' : h?.L?.mouth ? 'L' : null;
}

/**
 * The things a clip is done at (`ClipInfo.world`) where a character was told what that is (`Flexoid.workAt`): the pot
 * of `Stir` on a hearth of 0.4 m has its rim at 0.55. As `CLIP_INFO[name].world` for a clip that takes nothing of it.
 */
export function placesOf(name: ClipName, work?: Workplace | null): ClipPlace[] | undefined {
  return (work && (PLACED as Partial<Record<ClipName, (w: Workplace) => ClipPlace[] | null>>)[name]?.(work)) || DEFS[name]?.world;
}

/** What a clip says of itself, for the clip baked the other way round. */
function mirrorInfo(info: ClipInfo): ClipInfo {
  const out: ClipInfo = { ...info, mirrored: true };
  if (info.hands) out.hands = { ...(info.hands.R ? { L: info.hands.R } : {}), ...(info.hands.L ? { R: info.hands.L } : {}) };
  if (info.marks) out.marks = info.marks.map((m) => ({ ...m, bone: mirrorBone(m.bone) }));
  if (info.gesture === 'L' || info.gesture === 'R') out.gesture = info.gesture === 'L' ? 'R' : 'L';
  if (info.carry) out.carry = mirrorUse(info.carry);
  if (info.face) out.face = mirrorFace(info.face);
  if (info.world) out.world = info.world.map((w) => ({ ...w, at: [-w.at[0], w.at[1], w.at[2]] }));
  if (info.tossed) out.tossed = info.tossed.map((x) => ({ ...x, hand: x.hand === 'L' ? 'R' : 'L', ways: x.ways.map((w) => ({ ...w, into: w.into === 'L' ? 'R' : 'L' })) }));
  if (info.with) out.with = info.with.map((o) => ({ ...o, left: -o.left, yaw: -o.yaw }));
  if (info.seat?.desk) out.seat = { ...info.seat, desk: [-info.seat.desk[0], info.seat.desk[1], info.seat.desk[2]] };
  return out;
}

const SWUNG: ReadonlySet<string> = new Set(HANG_BONES);
const GEAR = ['LeftHipGear', 'RightHipGear'] as const;
const _down = new Vector3(0, -1, 0);

/** A clip on foot that goes somewhere: what hangs at a hip swings in it (`hipSwing`), so it is baked for what the outfit hangs there. */
/** The clips drawn with a prop of the library's, or that take it as well (`also`), and the hand that has it in each as a right-hander plays them. */
export function clipsOf(prop: PropId): { clip: ClipName; hand: Hand }[] {
  const has = (use?: HandUse) => use?.prop === prop || !!use?.also?.includes(prop);
  return (Object.keys(DEFS) as ClipName[]).flatMap((clip) => (['L', 'R'] as const).filter((hand) => has(DEFS[clip].hands?.[hand])).map((hand) => ({ clip, hand })));
}

export const swings = (name: ClipName): boolean => !!DEFS[name]?.loop && !!DEFS[name].speed;
/** Does an outfit hang anything at a hip, for such a clip to swing? */
export const hangs = (kept: Kept[]): boolean => kept.some((k) => (GEAR as readonly string[]).includes(k.bone) && !k.inside);

/**
 * What the outfit hangs at a hip swings a little with each step of a gait: the turn of its helper bone at `u` of
 * the cycle, for each thing kept on one. A thing that hangs where the bone is (a scabbard) swings to and fro with
 * the leg of its side. One that hangs further round the belt bounces off the hip after each footfall, about the
 * line from the bone to where it hangs, so that its hanger stays where the belt has it.
 */
function hipSwing(def: ClipDef, rig: Rig, kept: Kept[]): ((p: Pose, u: number) => void) | null {
  if (!def.loop || !def.speed) return null;
  const by = clamp(1.5 + 2.2 * def.speed, 0, 9) * DEG;
  const turns: ((p: Pose, u: number) => void)[] = [];
  for (const bone of GEAR) {
    const k = kept.find((q) => q.bone === bone && !q.inside);
    if (!k) continue;
    const r = k.at.clone().sub(rig.joints[bone]).setY(0);
    const q = new Quaternion();
    if (r.length() < 0.06) {
      // back as the leg of its side goes back under the body, a little late
      const lag = bone === 'LeftHipGear' ? 0.1 : 0.6;
      turns.push((p, u) => p.q[bone].multiply(q.setFromAxisAngle(_x, by * Math.sin(TAU * (u - lag)))));
    } else {
      const axis = r.normalize();
      const out = new Vector3(k.at.x, 0, k.at.z).normalize();
      const s = Math.sign(new Vector3().crossVectors(axis, _down).dot(out)) || 1;
      turns.push((p, u) => p.q[bone].multiply(q.setFromAxisAngle(axis, s * by * 1.5 * (0.5 - 0.5 * Math.cos(TAU * (2 * u + 0.26))))));
    }
  }
  return turns.length ? (p, u) => turns.forEach((f) => f(p, u)) : null;
}
const _x = new Vector3(1, 0, 0);
const _zero = new Vector3();

const ACTS = new WeakMap<Rig, Map<ClipName, Hand | null>>();
/** How far from where it hangs in `Idle` the wrist of a hand that acts goes (reference metres), and how many times as far as the other's. */
const ACTING = { far: 0.28, over: 1.7 };
/**
 * The hand a clip acts with, where it is one hand's: the one whose wrist goes far from where it hangs in `Idle`
 * while the other's stays nearer its own place (a wave, a salute, a finger pointed); null where both hands do or
 * neither does, as in a gait. It is measured on the skeleton given, once for each clip and skeleton. Who has a walking aid in
 * that hand does such a clip with the other (`Flexoid` plays it mirrored).
 */
export function actingHand(name: ClipName, rig: Rig): Hand | null {
  let of = ACTS.get(rig);
  if (!of) ACTS.set(rig, (of = new Map()));
  const known = of.get(name);
  if (known !== undefined) return known;
  const def = DEFS[name];
  let acts: Hand | null = null;
  if (def && name !== 'TPose' && !def.carry) {
    const pose = new Pose(), solver = new Solver(rig, true, null), q = new Quaternion();
    pose.manner = mannerOf(rig.params);
    pose.size = rig.K;
    const wrists = (of: ClipDef, t: number) => {
      pose.reset();
      of.fn(pose, t, t / of.duration);
      const frame = solver.solve(pose);
      return (['L', 'R'] as const).map((side) => {
        const at = new Vector3();
        gripAt(frame, rig, side, _zero, q, at);
        return at.sub(frame.chestP).multiplyScalar(1 / rig.K);
      });
    };
    const home = wrists(DEFS.Idle, 0), far = [0, 0];
    for (let t = 0; t < def.duration; t += 2 / FPS) wrists(def, t).forEach((w, k) => (far[k] = Math.max(far[k], w.distanceTo(home[k]))));
    if (far[0] > ACTING.far && far[0] > ACTING.over * far[1]) acts = 'L';
    else if (far[1] > ACTING.far && far[1] > ACTING.over * far[0]) acts = 'R';
  }
  of.set(name, acts);
  return acts;
}

/**
 * Bake a named animation for one skeleton, sampled at 30 frames a second.
 * `precision` is how far, in degrees, a joint may stray from those samples
 * so that keys can be left out (the hips get about half a millimetre for each
 * tenth of a degree); 0 keeps every frame.
 *
 * A clip that takes a thing from the body or puts it back (`CLIP_INFO[name].carry`)
 * is baked for the place this character keeps it: `kept` is what the outfit gives
 * (`flexoid.carry` as `Kept`; `Flexoid` passes it), and without it the usual place of
 * such a thing on this body. `userData.carry` says which place it was, and whether
 * the outfit gave it. `mirror` bakes the clip for the other hand, under the same name
 * (`userData.mirrored`): its hands, marks and carry point are those of the other side.
 * `aid`: the walking aid this character has (`aidOf`), whose arm is laid over the clip
 * (`aidLayer`: it is walked in a gait and stands on the floor where the arm is at rest).
 * `beforeEye`: how far what the figure wears stands before its left and its right eye, in metres
 * (`Flexoid.beforeEye`), for a clip that brings a thing or a hand to the eye (`toEye`); where anything is, the clip
 * says what it was baked for (`userData.beforeEye`).
 * `calm`: 0..1, how far the clip is taken from the comic's broad poses to a person's (`calming`); it says so (`userData.calm`).
 */
export function bakeClip(name: ClipName, rig: Rig, precision = 0.1, kept: Kept[] = [], mirror = false, swept = false, aid: Aid | null = null, work: Workplace | null = null, beforeEye: [number, number] = [0, 0], calm = 0): AnimationClip {
  const def = DEFS[name];
  if (!def) throw new Error(`Unknown animation "${name}"`);
  const carry = def.carry && mirror ? mirrorUse(def.carry) : def.carry;
  const pose = new Pose();
  pose.manner = mannerOf(rig.params);
  pose.size = rig.K;
  if (work) pose.work = work;
  pose.lens = mirror ? [beforeEye[1], beforeEye[0]] : beforeEye;
  const n = Math.max(2, Math.round(def.duration * FPS * (def.fine ? 2 : 1)) + 1);
  const dt = def.duration / (n - 1);
  const frames: Frame[] = [];
  // where the clip says which way a held thing points, the grip point of that hand gets a track of its own
  const rest = { L: gripFrame(rig, 'L'), R: gripFrame(rig, 'R') };
  // a clip that draws or puts away is baked for the place this outfit keeps the thing, or where one is usually kept
  const use = carry ? clipCarry(carry, rig, kept) : null;
  const too = carry?.both && use ? { hand: (carry.hand === 'L' ? 'R' : 'L') as Hand, ...clipCarry(mirrorUse(carry), rig, kept)! } : null;
  const solver = new Solver(rig, name !== 'TPose', use ? { kept: use.kept, grips: rest, under: swept ? underTails(use.kept.id) : undefined, ...(too ? { other: too } : {}) } : null);
  for (const h of ['L', 'R'] as const) solver.holds[mirror ? (h === 'L' ? 'R' : 'L') : h] = def.hands?.[h]?.grip === 'handle';
  const swing = hipSwing(def, rig, kept);
  const grips: Record<'L' | 'R', Quaternion[]> = { L: [], R: [] };
  const hq = { L: new Quaternion(), R: new Quaternion() };
  const at = { L: new Vector3(), R: new Vector3() };
  // the clip as it is written, frame by frame; whoever has a walking aid has its arm laid over that
  const write = (i: number, of = def, hands = HANDS[name], flip = mirror) => {
    const t = of.loop && i === n - 1 ? 0 : i * dt;
    pose.reset();
    if (hands) pose.fingers('L', hands[0]).fingers('R', hands[1]);
    of.fn(pose, t, t / of.duration);
    if (flip) pose.mirror();
    if (of === def) swing?.(pose, t / of.duration);
  };
  // and the body put behind what the arms do
  const under = aid ? null : bodily(def, n, dt, (i) => (write(i), pose));
  const eased = calm > 0 && name !== 'TPose' && !aid ? calming(def, calm, n, (i) => (write(i), pose)) : null;
  const hand = (frame: Frame, side: 'L' | 'R') => {
    const q = new Quaternion(), at = new Vector3();
    gripAt(frame, rig, side, _zero, q, at);
    return { at: at.multiplyScalar(1 / rig.K), q };
  };
  // (the clip as it is baked: mirrored, what is written for one hand is the other's)
  const as = (h: Hand): Hand => (mirror ? (h === 'L' ? 'R' : 'L') : h), acts = aid && actingHand(name, rig);
  let eyes: Vector3 | undefined, lips: Vector3 | undefined;
  const aided = aid && aidLayer(def, rig, aid, { name, frames: n, pose, write, idle: () => write(0, DEFS.Idle, HANDS.Idle, false), solve: () => solver.solve(pose), hand, acts: acts && as(acts), uses: !!aid && !!def.hands?.[as(aid.hand)] });
  // (a hand comes round to its thing over a few frames, `Solver.step`: a loop is run in from its last frames, and ends as it begins)
  solver.step = dt;
  if (def.loop && (solver.holds.L || solver.holds.R)) for (let i = Math.max(0, n - 10); i < n - 1; i++) write(i), under?.(pose, i), eased?.(pose), solver.solve(pose);
  for (let i = 0; i < n; i++) {
    write(i);
    under?.(pose, def.loop && i === n - 1 ? 0 : i);
    eased?.(pose);
    aided?.(i);
    const frame = def.loop && i === n - 1 && i > 0 && (solver.holds.L || solver.holds.R) && !aided ? { ...frames[0], q: frames[0].q.map((q) => q.clone()), hips: frames[0].hips.clone() } : solver.solve(pose);
    frames.push(frame);
    if (!pose.grips.L && !pose.grips.R) continue;
    for (const side of ['L', 'R'] as const) gripAt(frame, rig, side, rest[side].position, hq[side], at[side]);
    for (const side of ['L', 'R'] as const) {
      const aim = pose.grips[side];
      if (!aim) continue;
      const other = at[side === 'L' ? 'R' : 'L'].clone().sub(at[side]).normalize();
      const eye = aim.up === 'eye' || aim.fwd === 'eye' ? eyeAt(frame, rig, side, (eyes ??= eyeOf(rig)), new Vector3()).sub(at[side]) : aim.up === 'mouth' || aim.fwd === 'mouth' ? eyeAt(frame, rig, side, (lips ??= mouthOf(rig)), new Vector3()).sub(at[side]) : null;
      const q = aimGrip(aim, hq[side].clone().multiply(rest[side].quaternion), other, side, eye);
      if (aim.firm) firmly(q, hq[side].clone().multiply(rest[side].quaternion));
      const stowed = clamp(aim.stowed ?? 0, 0, 1);
      if (stowed > 0 && use && frame.carry) {
        const own = too?.hand === side ? { ...frame.carryToo!, pull: too.kept.pull } : { ...frame.carry, pull: use.kept.pull };
        const lie = threaded(own.at, own.q, own.pull, at[side], rig.K);
        q.slerp(lie.q, stowed * lie.near);
      }
      if (aim.turned) q.multiply(OVER);
      grips[side][i] = hq[side].clone().invert().multiply(q);
    }
  }
  if (name !== 'TPose') {
    hangCloth(frames, rig);
    swingAll(frames, rig, dt, !!def.loop, def.speed ?? 0, (mirror ? -1 : 1) * (def.heading ?? 0), def.travels);
  }
  // the shoulder's own bones last: whatever has turned an arm by now, they go with it
  for (const fr of frames) turnArms(fr.q);
  const cape = name === 'TPose' ? null : solveCape(frames, def, rig.K, dt);
  const times = new Float32Array(n);
  for (let i = 0; i < n; i++) times[i] = i * dt;
  const tracks = [];
  const hips = new Float32Array(n * 3);
  frames.forEach((f, i) => f.hips.toArray(hips, i * 3));
  const slack = precision * 0.005 * rig.K; // 0.1 degrees: half a millimetre on a 1.75 m figure
  const [ht, hv] =
    precision > 0
      ? thin(times, hips, 3, (a, c, i, k) => {
          for (let s = 0; s < 3; s++) if (Math.abs(hips[a * 3 + s] + (hips[c * 3 + s] - hips[a * 3 + s]) * k - hips[i * 3 + s]) > slack) return false;
          return true;
        })
      : [times, hips];
  tracks.push(new VectorKeyframeTrack('Hips.position', ht, hv));
  const half = (precision * DEG) / 2;
  const miss = (half * half) / 2; // 1 - cos(half the angle)
  for (const bone of BONE_NAMES) {
    if (bone === 'Root') continue;
    const bi = BONE_INDEX[bone];
    const ci = CAPE.indexOf(bone as (typeof CAPE)[number]);
    const values = new Float32Array(n * 4);
    const prev = new Quaternion();
    for (let i = 0; i < n; i++) {
      const q = ci >= 0 && cape ? cape[i][ci] : frames[i].q[bi];
      if (i > 0 && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      prev.copy(q);
      q.toArray(values, i * 4);
    }
    // a bone that never moves in this clip only needs its first and last key
    let still = true;
    for (let i = 4; i < values.length && still; i++) if (Math.abs(values[i] - values[i % 4]) > 1e-5) still = false;
    if (still && n > 2) {
      tracks.push(new QuaternionKeyframeTrack(bone + '.quaternion', new Float32Array([0, times[n - 1]]), new Float32Array([...values.subarray(0, 4), ...values.subarray(0, 4)])));
      continue;
    }
    // (what only swings needs no more of its swing than is seen: five times as much slack)
    const short = SWUNG.has(bone) ? 25 * miss : miss;
    const [qt, qv] =
      precision > 0
        ? thin(times, values, 4, (a, c, i, k) => {
            _qa.fromArray(values, a * 4);
            _qc.fromArray(values, c * 4);
            _qi.fromArray(values, i * 4);
            _qa.slerp(_qc, k);
            return 1 - Math.abs(_qa.dot(_qi)) / Math.sqrt(_qa.lengthSq() * _qi.lengthSq()) <= short;
          })
        : [times, values];
    tracks.push(new QuaternionKeyframeTrack(bone + '.quaternion', qt, qv));
  }
  for (const side of ['L', 'R'] as const) {
    if (!grips[side].length) continue;
    const values = new Float32Array(n * 4);
    const prev = new Quaternion();
    for (let i = 0; i < n; i++) {
      const q = grips[side][i] ?? rest[side].quaternion.clone();
      if (i > 0 && prev.dot(q) < 0) q.set(-q.x, -q.y, -q.z, -q.w);
      prev.copy(q);
      q.toArray(values, i * 4);
    }
    const [qt, qv] =
      precision > 0
        ? thin(times, values, 4, (a, c, i, k) => {
            _qa.fromArray(values, a * 4);
            _qc.fromArray(values, c * 4);
            _qi.fromArray(values, i * 4);
            _qa.slerp(_qc, k);
            return 1 - Math.abs(_qa.dot(_qi)) / Math.sqrt(_qa.lengthSq() * _qi.lengthSq()) <= miss;
          })
        : [times, values];
    tracks.push(new QuaternionKeyframeTrack(GRIP_NAMES[side] + '.quaternion', qt, qv));
  }
  if (pose.askedEye && !def.toEye) throw new Error(`"${name}" asks what is before the eye (Pose.beforeEye) and does not say so: give it toEye, or it is not baked again when the spectacles change`);
  const clip = new AnimationClip(name, def.duration, tracks);
  // what CLIP_INFO says of it travels with the clip, and into an exported file as the animation's extras
  const { fn: _fn, body: _body, ...drawn } = def;
  // (told what it is done at, it says so, and where that puts its things)
  const info: ClipInfo = work ? { ...drawn, work, ...((world) => (world ? { world } : {}))(placesOf(name, work)), ...(drawn.seat?.desk ? { seat: { ...drawn.seat, desk: [drawn.seat.desk[0], deskAt(work, rig.K), drawn.seat.desk[2]] } } : {}) } : drawn;
  clip.userData = JSON.parse(JSON.stringify(mirror ? mirrorInfo(info) : info));
  // a gait whose stride follows the body goes at this body's speed
  if (def.paced && def.speed) clip.userData.speed = def.speed * paceOf(pose.manner);
  if (def.toEye && (beforeEye[0] || beforeEye[1])) clip.userData.beforeEye = [...beforeEye];
  if (calm > 0) clip.userData.calm = calm;
  // and for a clip that sits, where this body's seat, feet and hands are
  if (def.seat) clip.userData.contacts = seatContacts(clip.userData.seat as SeatInfo, rig, frames);
  // and for one that lets go of a thing and has it again, where the hands are then
  if (def.tossed) clip.userData.ways = tossWays(clip.userData.tossed as ClipToss[], rig, frames, times, grips, def.duration);
  // and for one that draws or puts away, which place it was given
  if (carry && use) clip.userData.carry = { hand: carry.hand, point: use.kept.id, holds: use.kept.holds, given: use.given, ...(too ? { other: { hand: too.hand, point: too.kept.id, holds: too.kept.holds, given: too.given } } : {}) } satisfies ClipCarried;
  return clip;
}
