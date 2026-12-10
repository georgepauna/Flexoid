import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { curve, Pose } from './pose';
import { ClipDef } from './gait';
import { mix3, pulse, REST, V3, weigh } from './story';

/**
 * The work of a house and an office: cooking, cleaning and writing. Loops, each at a thing that stands in the
 * world (a pot, a board, a floor, a table, a desk), so the hands are placed from the floor (`space: 'world'`)
 * and stay on their thing while the body works behind them.
 *
 * What stands where, for a figure at the origin facing +Z (x to its left; `WORKPLACES` in clips.ts says it to a game and
 * `SETS` in demo/props.ts draws it): a pot 26 cm across with its rim at 0.95 m and its middle 0.42 m ahead, the handle on
 * the left; a board at 0.92 m on a table of 0.90 m, what is cut lying across it 0.42 m ahead; a broom of 1.3 m. These have
 * their own size, whoever works at them: the lengths are metres and not the figure's (`Pose.size`), so a small body
 * reaches up to a table that a tall one bends to. The desk of `Write` is the seat's, and a seat is as big as who sits on it.
 */

const sin = Math.sin;
const cos = Math.cos;
/** A short dip and back with its lowest point at `at`: a knock, a cut. Down in `w` seconds, up again in rather more. */
const dip = (t: number, at: number, w: number) => (t < at ? smoothstep(at - w, at, t) : 1 - smoothstep(at, at + 1.6 * w, t));
const unit = (v: V3): V3 => {
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l];
};
/**
 * A place in the character's space (x to its left) as a reach takes it (x to the arm's own side). With `size`
 * (`Pose.size`) the place is in metres whatever the size of the body.
 */
export const at = (side: 'L' | 'R', v: V3, size = 1): V3 => [((side === 'L' ? 1 : -1) * v[0]) / size, v[1] / size, v[2] / size];
/**
 * How much taller the body is than the one these tables suit, about -1 (1.55 m) to 1 (1.95 m): the work does not come up
 * to a tall body, so it bends its back and its knees to it, and a small one stands straight at it.
 */
const tall = (p: Pose) => clamp((p.size - 0.963) / 0.11, -1, 1.5);
/** The pen's point from the fingertips that have it, in the grip's own axes. */
const PEN: V3 = [0, -0.035, 0];

export const CHORES: Record<string, ClipDef> = {
  Stir: {
    label: 'Stir',
    group: 'Work',
    duration: 4,
    loop: true,
    fn: (p, t, u) => {
      // a pot on the stove, its rim at the waist: one hand has its handle, the other takes a spoon three times round in it,
      // lifts it out, knocks it twice on the rim and goes back in
      const going = u < 0.6 ? lerp(u / 0.6, smoothstep(0, 0.6, u), 0.6) : 1;
      const phi = 3 * TAU * going;
      const out = pulse(u, 0.58, 0.68, 0.84, 0.97); // the spoon out of the pot, over the rim
      const knock = dip(t, 2.84, 0.07) + dip(t, 3.1, 0.07);
      const smell = pulse(u, 0.8, 0.88, 0.93, 1.0); // and a nose over it before the next round
      const go = 1 - out;
      // the trunk goes round a little with the arm, the hips the other way, so the weight stays over the feet
      const big = tall(p);
      p.hips(0.01 * cos(phi) * go, -0.04 - 0.01 * smell - 0.03 * Math.max(0, big), -0.015 - 0.008 * sin(phi) * go - 0.02 * smell - 0.02 * big, 3 + 3 * smell + 3 * big, 2.5 * cos(phi) * go, 0);
      p.spine(8 + 1.5 * sin(phi) * go + 8 * smell - 2 * out + 8 * big, -3.5 * cos(phi) * go + 5 * out, 1.2 * cos(phi) * go);
      p.head(22 - 6 * out + 8 * smell, 3 * cos(phi) * go - 12 * out * (1 - smell), 0);
      p.arm('L', { ...REST, wrist: [-20, 0, 0], shrug: 3 });
      p.reach('L', { at: at('L', [0.18, 0.945, 0.42], p.size), space: 'world', point: 'grip', elbow: [0.8, -0.7, -0.2], roll: -60 });
      // the fist goes round above the pot and the bowl of the spoon round its floor, wider: the spoon leans out to the wall
      const fist: V3 = [0.045 * cos(phi), 1.078 + 0.008 * sin(2 * phi), 0.42 + 0.045 * sin(phi)];
      const bowl: V3 = [0.075 * cos(phi), 0.85, 0.42 + 0.075 * sin(phi)];
      // over the rim it hangs into the pot from the near right, and its stem comes down on the rim
      const rim: V3 = [-0.14, 1.065 - 0.035 * knock, 0.27];
      p.arm('R', { ...REST, shrug: 4 + 2 * sin(phi) * go + 3 * out });
      p.reach('R', { at: at('R', mix3(fist, rim, out), p.size), space: 'world', point: 'grip', elbow: [0.9, -0.6, -0.3], roll: lerp(-50, -30, out) });
      p.grip('R', { up: mix3(unit([bowl[0] - fist[0], bowl[1] - fist[1], bowl[2] - fist[2]]), [0.52, -0.65, 0.56], out), fwd: [0, 0, 1] });
      p.fingers('R', 0.9).fingers('L', 0.75);
      p.foot('L', { x: 0.09, z: 0.05, yaw: 14 });
      p.foot('R', { x: -0.09, z: -0.04, yaw: 20 });
    },
  },

  Slice: {
    label: 'Slice',
    group: 'Work',
    duration: 3.2,
    loop: true,
    fn: (() => {
      const CUTS = [0.3, 0.66, 1.02, 1.38, 1.74];
      return (p: Pose, t: number, u: number) => {
        // at a board on a table: one hand holds down what is cut and walks back from the knife, which comes down five times
        // and then pushes what it has cut aside
        const cut = CUTS.reduce((s, c) => s + dip(t, c, 0.1), 0);
        const done = CUTS.reduce((s, c) => s + smoothstep(c, c + 0.2, t), 0) / CUTS.length;
        const push = pulse(u, 0.62, 0.74, 0.8, 0.94);
        const walk = 0.06 * done * (1 - smoothstep(0.8, 0.97, u)); // and the piece is fed back under the knife for the next loop
        const big = tall(p);
        p.hips(-0.008 + 0.02 * push, -0.045 - 0.005 * cut - 0.03 * Math.max(0, big), -0.015 - 0.02 * big, 3 + 3 * big, 3 * push, 0);
        p.spine(10 + 2 * cut + 8 * big, -2 - 7 * push, 2 * push);
        p.head(24 - 2 * cut, 4 - 10 * push, 0);
        // fingertips on it, knuckles to the blade
        p.arm('L', { ...REST, wrist: [-30, 10, 0], shrug: 3 });
        p.reach('L', { at: at('L', [0.075 + walk, 0.98, 0.42], p.size), space: 'world', point: 'grip', elbow: [0.8, -0.6, -0.2], roll: -70 });
        p.fingers('L', 0.5, 0.5, 0.4);
        // the point stays near the board and the heel of the blade comes down through the piece
        const slice: V3 = [-0.05 + walk, 1.03 - 0.073 * cut, 0.3 + 0.02 * cut];
        const aside: V3 = [-0.17, 0.955, 0.36];
        p.arm('R', { ...REST, shrug: 3 + 4 * (1 - cut) * (1 - push) });
        p.reach('R', { at: at('R', mix3(slice, aside, push), p.size), space: 'world', point: 'grip', elbow: [0.9, -0.6, -0.4], roll: lerp(-20, -60, push) });
        p.grip('R', { up: mix3(mix3([0.1, -0.3, 0.95], [0.1, -0.04, 0.99], cut), [0.3, -0.03, 0.95], push), fwd: mix3([0, -1, 0], [-0.9, -0.4, 0], push) });
        p.fingers('R', 1);
        p.foot('L', { x: 0.08, z: 0.04, yaw: 12 });
        p.foot('R', { x: -0.09, z: -0.03, yaw: 18 });
      };
    })(),
  },

  Sweep: {
    label: 'Sweep',
    group: 'Work',
    duration: 2.6,
    loop: true,
    fn: (() => {
      // two strokes to a loop, the second a little shorter: the head is set down ahead to the left, drawn across before
      // the feet, and carried back just clear of the floor (both over one stroke, 0..1)
      const pull = curve([[0, 0], [0.15, 0.06], [0.48, 1], [0.6, 1.04], [0.78, 0.6]], true);
      const lift = curve([[0, 0.2], [0.12, 0], [0.5, 0], [0.66, 1], [0.86, 0.8]], true);
      const STICK = 1.17; // from the upper fist to where the bristles meet the floor
      const APART = 0.32; // and from the upper fist to the lower
      return (p: Pose, _t: number, u: number) => {
        const s = (u * 2) % 1;
        const k = pull(s);
        const far = 1 - 0.16 * pulse(u, 0.225, 0.31, 0.725, 0.81); // (changed while the head is at the feet, where it makes no difference)
        // where the head of the broom is on the floor, and the fist near the top of the stick before the chest, as high as the stick is long;
        // the other fist is on the line between
        // (the broom is as long for a small body as for any, and the floor it goes over the same: under about 1.68 m the
        // top of the stick comes in to its own shoulder as the stroke does, elbow down, and not up before the face. Only
        // as it comes in: held to the side from the start, the stick lies so flat that the other hand cannot reach it)
        const small = clamp(1 - p.size / 0.93, 0, 0.075);
        const head: V3 = [lerp(0.42 * far, -0.05, k), 0.03 + 0.05 * lift(s), lerp(0.52 * far, 0.36, k)];
        const tx = lerp(-0.05, -0.03 - 3 * small, k);
        const tz = lerp(0.33, 0.25 - 1.5 * small, k);
        const top: V3 = [tx, head[1] + Math.sqrt(STICK * STICK - (head[0] - tx) ** 2 - (head[2] - tz) ** 2), tz];
        const dir = unit([head[0] - top[0], head[1] - top[1], head[2] - top[2]]);
        const low: V3 = [top[0] + dir[0] * APART, top[1] + dir[1] * APART, top[2] + dir[2] * APART];
        // the weight goes from the front foot to the back one with the stroke, and the trunk turns after the arms
        const big = tall(p);
        p.hips(0, -0.05 - 0.03 * (1 - k) - 0.03 * Math.max(0, big), -0.02 - 0.02 * big, 5 + 6 * (1 - k) + 3 * big, 8 - 14 * k, 0);
        weigh(p, lerp(0.5, -0.35, k));
        p.spine(10 + 10 * (1 - k) + 8 * big, 6 - 18 * pull(s - 0.03), 0);
        p.head(14, 12 - 14 * k, 0);
        p.arm('R', { ...REST, shrug: 5 });
        p.reach('R', { at: at('R', top, p.size), space: 'world', point: 'grip', elbow: [0.9 - 6 * small, -0.3 - 8 * small, -0.5], roll: -10 });
        p.arm('L', { ...REST, shrug: 3 });
        p.reach('L', { at: at('L', low, p.size), space: 'world', point: 'grip', elbow: [0.9, -0.5, -0.3], roll: -70 });
        // held near its top with the head down, as a spade is: the stick goes down from the upper fist through the lower one
        p.grip('R', { up: [-dir[0], -dir[1], -dir[2]], fwd: [0, 0, 1] });
        p.fingers('both', 1);
        p.foot('L', { x: 0.13, z: 0.12, yaw: 24 });
        p.foot('R', { x: -0.12, z: -0.1, yaw: 10 });
      };
    })(),
  },

  Wipe: {
    label: 'Wipe',
    group: 'Work',
    duration: 3.6,
    loop: true,
    fn: (p, _t, u) => {
      const a = u * TAU;
      // a cloth under the flat of the hand, taken in long ovals over a table top, with the other hand leaned on it;
      // then one spot is rubbed at, short and hard, before the ovals go on
      const rub = pulse(u, 0.56, 0.64, 0.82, 0.92);
      const wide = 1 - rub;
      const cloth: V3 = [-0.16 - wide * 0.15 * sin(2 * a) - rub * (0.05 + 0.03 * sin(12 * a)), 0.918, 0.4 + wide * 0.05 * cos(2 * a) + rub * (0.02 + 0.018 * cos(12 * a))];
      // the body goes after the hand, and bears down on the spot
      const big = tall(p);
      p.hips(0.02 * wide * sin(2 * a), -0.045 - 0.012 * rub - 0.03 * Math.max(0, big), -0.02 - 0.02 * big, 4 + 2 * rub + 3 * big, 3 * wide * sin(2 * a), 0);
      p.spine(11 + 6 * rub + 2 * wide * cos(2 * a) + 8 * big, 6 * wide * sin(2 * a) + 4 * rub, 2 * wide * sin(2 * a));
      p.head(20 + 6 * rub, 8 * wide * sin(2 * a - 0.4) + 6 * rub, 0);
      p.arm('L', { ...REST, wrist: [-60, 0, 0], shrug: 6 + 3 * rub });
      p.reach('L', { at: at('L', [0.2, 0.93, 0.4], p.size), space: 'world', point: 'grip', elbow: [0.9, -0.5, -0.3], roll: -85 });
      p.arm('R', { ...REST, wrist: [-38, 0, 0], shrug: 3 + 4 * rub });
      p.reach('R', { at: at('R', cloth, p.size), space: 'world', point: 'grip', elbow: [0.8, -0.7, -0.3], roll: -85 });
      p.fingers('R', 0.12).fingers('L', 0.1);
      p.foot('L', { x: 0.1, z: 0.05, yaw: 16 });
      p.foot('R', { x: -0.1, z: -0.05, yaw: 20 });
    },
  },

  Write: {
    label: 'Write',
    group: 'Work',
    duration: 6,
    loop: true,
    fn: (p, t, u) => {
      const d = 0.512; // thigh length in leg lengths, as in Sit
      // seated at a desk: one hand flat on the paper, the other writing three lines across it, with a look up to think before the last
      const LINE = [0, 0.3, 0.68, 1];
      const line = u < LINE[1] ? 0 : u < LINE[2] ? 1 : 2;
      const from = LINE[line];
      const to = LINE[line + 1];
      // a line is written over most of its time, and the hand comes back to the margin in the rest; before the third it waits
      const think = pulse(u, 0.56, 0.6, 0.66, 0.7);
      const span = (to - from) * (line === 1 ? 0.72 : 0.86);
      const along = clamp((u - from) / span, 0, 1);
      const home = smoothstep(from + span, to, u);
      const col = along * (1 - home);
      const row = line === 2 ? 2 - 2 * home : line + home;
      const marks = (1 - home) * (along > 0 && along < 1 ? 1 : 0) * (1 - think);
      const b = sin(u * TAU * 2);
      p.hips(0, -d + 0.03, -0.07, 2, 0, 0);
      p.spine(17 - 6 * think - 0.8 * b, -3 + 3 * col + 2 * think, 2);
      p.head(24 - 26 * think + 0.6 * b, 2 - 8 * col + 14 * think, -3 + 4 * think);
      p.arm('L', { ...REST, wrist: [-35, 0, 0], shrug: 4 });
      p.reach('L', { at: at('L', [0.14, 0.765, 0.41]), space: 'world', point: 'grip', elbow: [0.9, -0.5, -0.2], roll: -80 });
      // the pen is in the fingertips and its point on the paper: a small quick hand, lifted a finger's breadth to come back
      const pen: V3 = [0.04 - 0.11 * col - 0.004 * marks * sin(t * TAU * 3.1), 0.744 + 0.018 * sin(Math.PI * home) + 0.02 * think, 0.4 - 0.014 * row + 0.006 * marks * sin(t * TAU * 5.3)];
      p.arm('R', { ...REST, wrist: [-12, 8, 0], shrug: 4 });
      p.reach('R', { at: at('R', pen), space: 'world', point: 'pinch', tip: PEN, elbow: [0.9, -0.5, -0.2], roll: -35 });
      p.fingers('R', 0.8, 0.62, 0.5).hand('R', 0.85).fingers('L', 0.08);
      p.foot('L', { x: 0.11, z: d - 0.16, yaw: 12 });
      p.foot('R', { x: -0.1, z: d - 0.04, yaw: 8 });
    },
  },

  TakeNotes: {
    label: 'Take notes',
    group: 'Work',
    duration: 5.2,
    loop: true,
    fn: (() => {
      // a board before the belly, tipped to the eyes with its top a little to the right: where its top, its face and its right
      // edge go as the one who holds it has them (the left grip's +Y, +Z and +X), and its middle from the chest
      const U: V3 = [-0.21, 0.57, 0.79];
      const F: V3 = [0.15, 0.82, -0.55];
      const X: V3 = [-0.96, 0, -0.26];
      const MID: V3 = [-0.02, -0.04, 0.285];
      // the pen's point: over the head of a line while the eyes are up, along the line, then a tick under it and back
      const px = curve([[0, -0.04], [0.4, -0.04], [0.78, 0.05], [0.86, 0.0], [0.9, 0.008], [0.95, 0.032], [1, -0.04]]);
      const py = curve([[0, 0.03], [0.78, 0.03], [0.86, -0.035], [0.9, -0.048], [0.95, -0.022], [1, 0.03]]);
      const pz = curve([[0, 0.02], [0.36, 0.02], [0.41, 0], [0.78, 0], [0.82, 0.016], [0.87, 0.014], [0.895, 0], [0.92, 0], [0.96, 0.02], [1, 0.02]]);
      return (p: Pose, t: number, u: number) => {
        const a = u * TAU;
        /** A place on the board, which has its own size: `x` to its right and `y` up it from the middle, `z` off the paper. */
        const on = (x: number, y: number, z = 0): V3 => [MID[0] + (X[0] * x + U[0] * y + F[0] * z) / p.size, MID[1] + (X[1] * x + U[1] * y + F[1] * z) / p.size, MID[2] + (X[2] * x + U[2] * y + F[2] * z) / p.size];
        // standing with a board on the left hand: a look up at what is noted, the eyes back down, a line written, a tick, and up again
        const look = pulse(u, 0.02, 0.1, 0.26, 0.36);
        const write = pulse(u, 0.41, 0.44, 0.75, 0.78);
        const tick = pulse(u, 0.86, 0.9, 0.92, 0.97);
        const b = sin(a * 2);
        p.hips(0.035, -0.035, -0.01, 1, 4, 2.5);
        weigh(p, 0.45);
        p.spine(5 + 3 * write - 3 * look - 0.8 * b, 5 - 4 * look, -2);
        p.head(22 - 30 * look + 2 * write, 8 - 14 * look, 2);
        // the board lies on the flat of the left hand, which is under its left half
        // (the palm is 1.8 cm under the grip point, the board's back on it, its paper 1 cm under the point: the wrist bent
        // and the forearm turned until the palm faces the way the board does, within a few degrees all the way through)
        p.arm('L', { ...REST, wrist: [45, 0, 0], shrug: 3 });
        p.reach('L', { at: at('L', on(-0.05, -0.02, 0.0096)), space: 'body', point: 'grip', elbow: [0.7, -1, -0.1], roll: 88 });
        p.grip('L', { up: U, fwd: F });
        const pen = on(px(u) + 0.003 * write * sin(t * TAU * 3.3), py(u) + 0.005 * write * sin(t * TAU * 5.1), pz(u));
        // (the hand turned onto its edge: the little finger lies on the paper, and does not go through the board to show on its back)
        p.arm('R', { ...REST, wrist: [35, -10, -10], shrug: 3 + 2 * write + 2 * tick });
        p.reach('R', { at: at('R', pen), space: 'body', point: 'pinch', tip: PEN, elbow: [0.8, -0.9, -0.1], roll: -60 });
        p.fingers('R', 0.8, 0.62, 0.5).hand('R', 0.85).fingers('L', 0.2);
        p.foot('L', { x: 0.07, z: 0.02, yaw: 18 });
        p.foot('R', { x: -0.09, z: -0.03, yaw: 24 });
      };
    })(),
  },
};
