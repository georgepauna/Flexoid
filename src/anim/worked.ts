import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { CROSSBOW, MUSKET } from '../props/ranged';
import { MINECART } from '../props/standing';
import { at, unit } from './chores';
import { ClipDef, ClipMark, ClipPlace, ClipToss, GunWork } from './gait';
import { breath, looks, lookWith } from './living';
import { curve, Pose } from './pose';
import { hopOver, mix3, mixArm, pulse, REST, stand, V3, weigh } from './story';

/**
 * What is done at a thing that has parts of its own, and what is let go of and had again: a crossbow spanned, a musket
 * rammed, a cell changed in a machine, a beacon stood on the ground; a ball bounced, three of them juggled. The clip moves the
 * hands and says when a part is in them (`GunWork`) or a thing in the air (`ClipToss`); `Flexoid.propAt` does the rest.
 */
const sin = Math.sin, cos = Math.cos;
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** A thing that stands with its +Z along `fwd` and its +Y as near to `up` as that leaves: where a point of it is, and the two axes. */
function stood(point: V3, there: V3, fwd: V3, up: V3) {
  const f = unit(fwd), x = unit(cross(up, f)), y = cross(f, x), on = (p: V3, o: V3 = [0, 0, 0]): V3 => [0, 1, 2].map((i) => o[i] + p[0] * x[i] + p[1] * y[i] + p[2] * f[i]) as V3, foot = on(point), at = there.map((v, i) => v - foot[i]) as V3;
  return { at, up: y, fwd: f, on: (p: V3) => on(p, at) };
}

// the crossbow of `Span`, nose down with the toes of the right foot in its stirrup, its top away from whoever spans it
const BOWED = stood([0, 0.06, CROSSBOW.foot - 0.006], [-0.075, 0.004, 0.31], [0.05, -0.995, -0.03], [0, -0.03, 1]);
// the musket of `Ramrod`, its butt on the ground before the feet and its muzzle leant to the chest, the ramrod on the near side
const MUSKETED = stood([0, -0.01, MUSKET.butt], [0.085, 0.002, 0.66], [-0.09, 0.93, -0.32], [0, 0.32, 0.93]);
/** The cell in its socket on a wall, `SwapCell`; and the beacon on the ground, by its grip, `SetBeacon`. */
const SOCKET: V3 = [-0.03, 1.2, 0.5], STOOD: V3 = [-0.155, 0.088, 0.33];

/** When what is done in each, seconds. */
export const WORKED = {
  Span: { on: 0.62, back: 1.42, bolt: 1.98, laid: 2.62 },
  Ramrod: { on: 0.45, out: 1.02, over: 1.2, down: 1.72, up: 2.72, home: 3.42 },
  SwapCell: { on: 0.5, out: 0.7, home: 1.5 },
  SetBeacon: { down: 0.92, lit: 1.5 },
};
const W = WORKED;

/** Where the string of the crossbow is at `t`: at the middle of the bow, drawn back to the nut, along it. */
const drawn = curve([[0, CROSSBOW.slack], [W.Span.on + 0.12, CROSSBOW.slack], [W.Span.back - 0.1, CROSSBOW.nut - 0.012], [W.Span.back, CROSSBOW.nut], [9, CROSSBOW.nut]]);
/** How far along the musket the fist on the ramrod is, and how far over it has gone from the rod's pipes to the line of the barrel. */
const rammed = (() => {
  const { on, out, over, down, up, home } = W.Ramrod, H = MUSKET.hold, high = H + 0.78, low = MUSKET.mouth + 0.075;
  return curve([[0, H], [on, H], [out, high], [over, high], [down, low], [down + 0.22, low + 0.24], [down + 0.4, low], [down + 0.48, low + 0.005], [up, high], [up + 0.16, high], [home, H], [9, H]]);
})();
const across = (t: number) => smoothstep(W.Ramrod.out - 0.02, W.Ramrod.over, t) * (1 - smoothstep(W.Ramrod.up, W.Ramrod.up + 0.17, t));

/** When the ball of `Dribble` leaves the hand and when it is back in it, in each of its two bounces of 0.6 s. */
const BOUNCE = { lets: 0.14, have: 0.44 };
/** How often a hand of `Juggle` throws, and how long a ball is in the air: with three of them, half as long again as a hand's round less the time it holds one. */
const JUGGLED = { every: 0.7, air: 0.69 };

export const WORKED_CLIPS: Record<string, ClipDef> = {
  Span: {
    label: 'Span a crossbow',
    group: 'Ranged',
    duration: 3.3,
    loop: false,
    fn: (() => {
      // the bow stands on its nose with a foot in the stirrup: down to the string with a hand either side of the tiller,
      // the legs and the back draw it up until it is over the nut; a hand to the belt for a bolt, and that into its groove
      const { on, back, bolt, laid } = W.Span;
      const down = curve([[0, 0], [on - 0.05, 1], [on + 0.14, 1.02], [back - 0.02, 0.55], [back + 0.2, 0.42], [bolt, 0.3], [laid - 0.12, 0.62], [laid + 0.1, 0.62], [3.3, 0]]);
      const pull = curve([[0, 0], [on, 0], [on + 0.2, 1], [back, 1], [back + 0.2, 0], [3.3, 0]]);
      return (p: Pose, t: number) => {
        const d = down(t), k = clamp(d, 0, 1.05), h = clamp(pull(t), 0, 1), K = p.size, Y = 0.075;
        stand(p);
        const big = clamp((K - 0.963) / 0.11, -1, 1.5);
        p.hips(-0.03 * k, -0.03 - (0.27 + 0.05 * Math.max(0, big)) * k - (0.05 + 0.13 * Math.max(-0.4, big)) * h, -0.29 * k - 0.02 * h, 4 + 58 * k - 6 * h, 0, 0);
        p.spine(3 + 46 * k - 10 * h, 5 * pulse(t, bolt - 0.35, bolt, bolt + 0.1, laid - 0.2) * -1, -3 * k);
        p.head(6 + 2 * k - 6 * h, 0, -7 * k); // (the stock passes beside the right cheek)
        const s = drawn(t), both = pulse(t, 0.1, on, back, back + 0.22), string = (x: number): V3 => BOWED.on([x, Y + 0.004, s]);
        for (const side of ['L', 'R'] as const) {
          const g = side === 'L' ? 1 : -1;
          p.arm(side, { ...REST, shrug: 5 * h });
          p.reach(side, { at: at(side, string(g * 0.085), K), space: 'world', point: 'grip', elbow: [0.9, 0.1, -0.7], mix: both });
          p.grip(side, { up: [-g, 0, 0], fwd: [0, -1, 0.12], mix: both });
          p.fingers(side, lerp(0.4, 0.95, both));
        }
        // the left hand stays with the bow, round the tiller; the right one goes to the belt and to the groove
        const stay = smoothstep(back + 0.12, back + 0.42, t) * (1 - smoothstep(2.95, 3.25, t)) * smoothstep(0.8, 0.92, K); // (it is too high for a child to lean on)
        p.reachOver('L', { at: at('L', BOWED.on([0.012, 0.035, 0]), K), space: 'world', point: 'grip', elbow: [0.9, -0.2, -0.5], mix: stay });
        if (stay > 0.5) p.grip('L', { up: [0, 1, -0.1], fwd: [-0.2, 0.1, 1], mix: stay });
        if (stay > 0) p.fingers('L', lerp(0.4, 0.9, stay));
        const belt = pulse(t, back + 0.08, bolt - 0.04, bolt + 0.04, bolt + 0.3), lay = pulse(t, bolt + 0.1, laid - 0.12, laid + 0.02, laid + 0.34), up = 0.12 * (1 - smoothstep(laid - 0.2, laid - 0.02, t)) + 0.1 * smoothstep(laid, laid + 0.25, t);
        p.reachOver('R', { at: [0.2, 0.03, 0.02], space: 'hips', point: 'grip', elbow: [0.7, 0.1, -1], mix: belt });
        p.reachOver('R', { at: at('R', BOWED.on([0, 0.082 + up, 0.34]), K), space: 'world', point: 'grip', elbow: [1, 0.2, -0.3], mix: lay });
        if (t > back + 0.1) p.grip('R', { up: mix3([0, -0.4, 0.9], BOWED.fwd, smoothstep(bolt, laid - 0.2, t)), fwd: mix3([0.3, -1, 0], [0.55, -0.35, -0.75], smoothstep(bolt, laid - 0.2, t)), mix: Math.max(belt, lay) }), p.fingers('R', lerp(0.4, 0.8, Math.max(belt, lay)));
        // the right foot goes into the stirrup and stays there, the left beside it to stand on
        const inn = smoothstep(0.05, 0.34, t) * (1 - smoothstep(2.86, 3.16, t));
        p.foot('R', { x: lerp(-0.07, -0.02, inn), z: lerp(-0.02, 0.125, inn), y: hopOver((t - 0.05) / 0.29, 0.05) + hopOver((t - 2.86) / 0.3, 0.05), yaw: lerp(14, 20, inn) });
        p.foot('L', { x: 0.11, z: -0.04, yaw: 20 });
        weigh(p, 0.5 * (pulse(t, 0, 0.1, 0.24, 0.42) + pulse(t, 2.7, 2.88, 3.06, 3.24)));
      };
    })(),
  },

  Ramrod: {
    label: 'Ram a musket',
    group: 'Ranged',
    duration: 3.9,
    loop: false,
    fn: (() => {
      // the musket stands on its butt in the left hand; the ramrod is drawn up out of its pipes over the head, put to the
      // muzzle and run down it, rammed once more, drawn out, and put back where it was
      const { on, home } = W.Ramrod;
      return (p: Pose, t: number) => {
        const K = p.size, e = pulse(t, 0.05, on - 0.06, home + 0.02, 3.8), s = rammed(t), a = across(t), high = clamp((s - 1) / 0.55, 0, 1), ram = pulse(t, W.Ramrod.down - 0.16, W.Ramrod.down, W.Ramrod.down + 0.46, W.Ramrod.down + 0.6);
        stand(p);
        const go = pulse(t, 0, 0.16, 0.36, 0.56) + pulse(t, 3.1, 3.42, 3.6, 3.9);
        p.hips(0.02 * e * (1 - go) - 0.175 * go, -0.03 - 0.03 * e - 0.02 * ram, 0.02 * e, 3 + 5 * e * (1 - high) + 3 * ram, 6 * e, 0);
        p.spine(3 + 9 * e * (1 - high) - 6 * high + 5 * ram, 5 * e - 8 * high * e, 0);
        p.head(8 * e - 22 * high * e + 4 * ram, -4 * e, 0);
        // the left hand round the stock and the barrel, under the muzzle
        p.arm('L', { ...REST, shrug: 3 * e });
        p.reach('L', { at: at('L', MUSKETED.on([0, 0.052, 0.6]), K), space: 'world', point: 'grip', elbow: [0.8, -0.7, -0.4], mix: e });
        p.grip('L', { up: MUSKETED.fwd, fwd: [-0.45, 0.2, 0.85], mix: e });
        const line = lerp(MUSKET.rod[1], MUSKET.bore, a);
        p.arm('R', { ...REST, shrug: 16 * high * e });
        p.reach('R', { at: at('R', MUSKETED.on([0, line, s]), K), space: 'world', point: 'grip', elbow: [lerp(0.9, 1, high), lerp(-0.7, 0.1, high), lerp(-0.3, 0.1, high)], mix: e });
        p.grip('R', { up: MUSKETED.fwd, fwd: mix3([0.5, 0.2, 0.8], [0.65, 0.35, 0.6], high), mix: e });
        p.fingers('both', lerp(0.4, 0.92, e));
        const out = smoothstep(0.14, 0.4, t) * (1 - smoothstep(3.46, 3.7, t));
        p.foot('L', { x: 0.08 + 0.05 * out, z: 0.02 + 0.08 * out, y: hopOver((t - 0.14) / 0.26, 0.045) + hopOver((t - 3.46) / 0.24, 0.045), yaw: 16 });
        p.foot('R', { x: -0.1, z: -0.05, yaw: 24 });
      };
    })(),
  },

  SwapCell: {
    label: 'Change a power cell',
    group: 'Act',
    duration: 2.6,
    loop: false,
    fn: (() => {
      // a machine's socket at the height of the chest: the right hand has the spent cell by its ends and pulls it out of its
      // clips, the left brings the new one up under it and pushes it home with the palm, and the lamp comes on
      const { on, out, home } = W.SwapCell;
      return (p: Pose, t: number) => {
        const K = p.size, dy = clamp((K - 0.963) / 0.11, -1, 1.5), r = pulse(t, 0.02, on - 0.04, out + 0.12, out + 0.6), l = pulse(t, 0.55, home - 0.2, home + 0.2, home + 0.75), hit = pulse(t, home - 0.1, home, home + 0.12, home + 0.3);
        stand(p);
        const e = Math.max(r, l);
        const go = pulse(t, 0, 0.16, 0.36, 0.56) + pulse(t, 2.0, 2.24, 2.48, 2.6);
        p.hips(-0.14 * go, -0.03 - 0.02 * e - 0.03 * Math.max(0, dy) * e, 0.03 * r + 0.05 * hit, 3 + 3 * e + 3 * hit, 8 * r - 12 * l, 0);
        p.spine(4 * e + 4 * hit, 6 * r - 10 * l, 0);
        p.head(4 * e, -8 * r + 14 * l, 0);
        // out: a tug, then away to the side and down to the hip, the spent cell still in the hand
        const tug = smoothstep(on, out, t), away = smoothstep(out, out + 0.5, t), P: V3 = [SOCKET[0] - 0.12 * away, SOCKET[1] - 0.16 * away + 0.014 * sin(Math.PI * tug), SOCKET[2] - 0.13 * tug - 0.06 * away];
        p.arm('R', mixArm(REST, { ...REST, elbow: 74, raise: -62, swing: 10, twist: 34 }, smoothstep(out + 0.2, out + 0.7, t) * (1 - smoothstep(2.1, 2.6, t))));
        p.reach('R', { at: at('R', P, K), space: 'world', point: 'grip', elbow: [0.9, -0.7, -0.2], roll: -76, mix: r });
        p.grip('R', { up: [1, 0, 0], fwd: [0, 0, 1], mix: pulse(t, 0.1, on - 0.12, out + 0.12, out + 0.5) });
        // in: from beside the belt, up before the socket, and pushed home
        const near = 1 - smoothstep(home - 0.22, home, t) + 0.6 * smoothstep(home + 0.16, home + 0.6, t);
        p.arm('L', mixArm(REST, { ...REST, elbow: 82, raise: -60, swing: 12, twist: 40 }, 1 - smoothstep(home + 0.3, 2.5, t)));
        p.reach('L', { at: at('L', [SOCKET[0], SOCKET[1] - 0.05 * near, SOCKET[2] - 0.15 * near], K), space: 'world', point: 'grip', elbow: [0.9, -0.7, -0.2], roll: -76, mix: l });
        p.grip('L', { up: [-1, 0, 0], fwd: [0, 0, 1], mix: pulse(t, 0.7, home - 0.3, home + 0.16, home + 0.5) });
        p.fingers('R', lerp(0.42, 0.55, r)).fingers('L', lerp(0.5, 0.12, pulse(t, home - 0.02, home + 0.06, home + 0.2, 2.4)));
        const near2 = smoothstep(0.14, 0.4, t) * (1 - smoothstep(2.24, 2.5, t));
        p.foot('L', { x: 0.07, z: 0.02 + 0.13 * near2, y: hopOver((t - 0.14) / 0.26, 0.045) + hopOver((t - 2.24) / 0.26, 0.045), yaw: 12 });
        p.foot('R', { x: -0.08, z: -0.03, yaw: 18, pitch: 8 * hit });
      };
    })(),
  },

  SetBeacon: {
    label: 'Stand a beacon on the ground',
    group: 'Act',
    duration: 3,
    loop: false,
    fn: (() => {
      // down on one knee, the beacon pressed into the ground upright, turned on with the thumb of the other hand, a look
      // whether it stands, and up again
      const { down: put, lit } = W.SetBeacon;
      const low = curve([[0, 0], [0.12, 0], [0.8, 1], [1.95, 1], [2.75, 0], [3, 0]]);
      const step = curve([[0, 0], [0.14, 0], [0.5, 1], [2.2, 1], [2.66, 0], [3, 0]]);
      return (p: Pose, t: number) => {
        stand(p);
        const K = p.size, k = clamp(low(t), 0, 1), s = clamp(step(t), 0, 1), r = pulse(t, 0.25, put - 0.06, put + 0.32, put + 0.8), l = pulse(t, put, lit - 0.08, lit + 0.12, lit + 0.55), press = pulse(t, put - 0.1, put + 0.02, put + 0.12, put + 0.3), e = Math.max(r, l);
        const onL = pulse(t, 0, 0.14, 0.42, 0.7) + pulse(t, 1.95, 2.2, 2.6, 2.9);
        p.hips(-0.01 * k + 0.07 * onL, -0.03 - 0.5 * k - 0.012 * press, -0.3 * k, 4 + 32 * e, 0, -3 * onL);
        p.spine(3 + 50 * e + 4 * press, 7 * l - 5 * r, 0);
        p.head(4 - 6 * e, 4 * r - 5 * l, 0);
        p.arm('R', mixArm({ ...REST, elbow: 52, raise: -64, twist: 10 }, REST, smoothstep(put + 0.3, 2.4, t)));
        p.reach('R', { at: at('R', [STOOD[0], STOOD[1] + 0.12 * (1 - smoothstep(put - 0.24, put, t)) + 0.16 * smoothstep(put + 0.1, put + 0.55, t), STOOD[2]], K), space: 'world', point: 'grip', elbow: [0.9, 0, -0.6], mix: r });
        p.grip('R', { up: [0, 1, 0], fwd: [0.35, 0, 1], mix: Math.max(r, 1 - smoothstep(0.1, 0.3, t)) });
        p.reach('L', { at: at('L', [STOOD[0] + 0.045, STOOD[1] + 0.105, STOOD[2] - 0.03], K), space: 'world', point: 'pinch', elbow: [0.9, 0, -0.5], roll: -30, mix: l });
        p.fingers('R', lerp(1, 0.2, smoothstep(put + 0.06, put + 0.2, t))).fingers('L', lerp(0.4, 0.55, l));
        p.foot('L', { x: 0.06 - 0.03 * k, z: 0.02, yaw: lerp(18, 8, k) });
        p.foot('R', { x: -0.06 + 0.03 * k, z: -0.02 - 0.93 * s, y: 0.07 * sin(Math.PI * clamp(t < 1.5 ? (t - 0.14) / 0.36 : (t - 2.2) / 0.46, 0, 1)), pitch: 75 * smoothstep(0.1, 0.6, s), yaw: lerp(14, 4, k) });
      };
    })(),
  },

  Scry: {
    label: 'Gaze into a crystal ball',
    group: 'Ranged',
    duration: 6,
    loop: true,
    fn: (() => {
      const about = looks(6, [0.6, 3, -2], [2.7, -4, 1], [4.6, 2, 0]);
      return (p: Pose, _t: number, u: number) => {
        // the ball on the left palm before the breast, the right hand going round over it with its fingers spread, never on it;
        // the head bent to what is in it, and lifted a moment to say it
        stand(p);
        const a = u * TAU * 2, b = breath(u, 2), up = pulse(u, 0.66, 0.74, 0.84, 0.93), draw = 0.5 - 0.5 * cos(a);
        p.hips(0, -0.035, 0, 2, 5 * sin(u * TAU), 0);
        p.spine(6 - 4 * up - 1.2 * b, -5 * sin(u * TAU), 0);
        p.head(17 - 15 * up, 3 * sin(u * TAU), 0);
        lookWith(p, about(u), 0.2, 0.05);
        const C: V3 = [0.02, -0.075 + 0.006 * b, 0.33];
        p.arm('L', { ...REST, wrist: [-6, 0, 0], shrug: 2 });
        p.reach('L', { at: C, space: 'body', point: 'grip', elbow: [0.7, -1, -0.3], roll: 78 });
        p.grip('L', { up: [-1, 0, 0.35], fwd: [0, 1, 0] });
        p.arm('R', { ...REST, wrist: [-14, 0, 0], shrug: 5 });
        p.reach('R', { at: [0.01 + 0.055 * sin(a), C[1] + 0.17 + 0.03 * draw + 0.05 * up, C[2] - 0.01 + 0.05 * cos(a)], space: 'body', point: 'grip', elbow: [1, -0.25, -0.1], roll: -84 });
        p.fingers('L', 0.22).fingers('R', 0.16 + 0.1 * draw);
        p.foot('L', { x: 0.08, z: 0.05, yaw: 14 });
        p.foot('R', { x: -0.09, z: -0.05, yaw: 20 });
      };
    })(),
  },

  Dribble: {
    label: 'Dribble a ball',
    group: 'Act',
    duration: 1.2,
    loop: true,
    fn: (() => {
      // twice to the floor in a loop, low and in front of the right foot: the hand goes down with the ball, lets it go, waits for it
      // and gives with it as it comes up; the knees bent, the other arm between the ball and whoever wants it, the eyes up
      const hand = curve([[0, 0.915], [0.05, 0.89], [BOUNCE.lets, 0.77], [0.2, 0.75], [0.34, 0.8], [BOUNCE.have, 0.83], [0.54, 0.905], [0.6, 0.915]], true);
      return (p: Pose, t: number, u: number) => {
        const v = t % 0.6, y = hand(v), k = (y - 0.75) / 0.165, a = u * TAU;
        p.hips(-0.01 + 0.012 * sin(a), -0.17 + 0.018 * k, -0.02, 14 - 2 * k, -14, 0);
        p.spine(12 - 3 * k, 5 + 2 * sin(a), 0);
        p.head(-15 + 2 * k, 9 + 8 * sin(a), 0);
        p.arm('R', { ...REST, wrist: [lerp(16, -20, k), 0, 0], shrug: 3 + 4 * k });
        p.reach('R', { at: [0.27, y, 0.35], space: 'world', point: 'grip', elbow: [0.9, -0.2, -0.6], roll: -84 });
        p.grip('R', { up: [0.95, 0, -0.3], fwd: [0, -1, 0] });
        p.fingers('R', 0.22);
        p.arm('L', { ...REST, shrug: 4 });
        p.reach('L', { at: [0.2 + 0.01 * sin(a), 0.0 + 0.015 * cos(a), 0.36], space: 'body', elbow: [1, -0.4, -0.1], roll: -20 });
        p.fingers('L', 0.25);
        p.foot('L', { x: 0.14, z: 0.2, yaw: 4 });
        p.foot('R', { x: -0.17, z: -0.17, yaw: 28, pitch: 12 + 3 * k });
      };
    })(),
  },

  Juggle: {
    label: 'Juggle three balls',
    group: 'Act',
    duration: 2.1,
    loop: true,
    fn: (() => {
      // three balls in a cascade: each hand throws from near the middle, goes out for the next that comes down, and brings
      // that in under it; the hands take turns, the eyes on the top of the throws
      const P = JUGGLED.every, X = curve([[0, 0.1], [0.44, 0.235], [0.6, 0.22], [0.84, 0.12]], true), Y = curve([[0, 0.02], [0.18, 0.03], [0.46, 0.0], [0.66, -0.075], [0.84, -0.05]], true);
      return (p: Pose, t: number, u: number) => {
        stand(p);
        const a = u * TAU * 3, L = ((t + P / 2) % P) / P, R = (t % P) / P;
        p.hips(0.012 * sin(a), -0.045 - 0.006 * cos(2 * a), 0, 2, 2.5 * sin(a), 0);
        p.spine(1, -2 * sin(a), 0);
        p.head(-15 + 1.2 * cos(2 * a), 2.5 * sin(a - 0.6), 0);
        for (const [side, v] of [['L', L], ['R', R]] as const) {
          const g = side === 'L' ? 1 : -1;
          p.arm(side, { ...REST, wrist: [-6, 0, 0] });
          p.reach(side, { at: [X(v), -0.2 + Y(v), 0.33], space: 'body', point: 'grip', elbow: [0.5, -1, -0.35], roll: 80 });
          p.grip(side, { up: [g * 0.85, 0, 0.5], fwd: [0, 1, 0.05] });
          p.fingers(side, lerp(0.12, 0.4, 1 - pulse(v, 0.3, 0.42, 0.52, 0.62) - 0.35 * pulse(v, 0.05, 0.2, 0.3, 0.42)));
        }
        p.foot('L', { x: 0.1, z: 0.02, yaw: 14 });
        p.foot('R', { x: -0.1, z: -0.02, yaw: 16 });
      };
    })(),
  },
};

/** What of a thing's own the clips work, and when (`ClipInfo.works`). */
export const WORKED_PARTS: Record<string, GunWork[]> = {
  Span: [
    { prop: 'crossbow', part: 'slack', keys: Array.from({ length: 24 }, (_, i) => ((t) => [t, clamp((drawn(t) - CROSSBOW.nut) / (CROSSBOW.slack - CROSSBOW.nut), 0, 1)])(W.Span.on + (i / 23) * (W.Span.back - W.Span.on)) as [number, number]) },
    { prop: 'crossbow', part: 'bolt', hand: 'R', gone: [[0, W.Span.bolt]], held: [[W.Span.bolt, W.Span.laid]] },
  ],
  Ramrod: [{ prop: 'musket', part: 'ramrod', hand: 'R', held: [[W.Ramrod.on, W.Ramrod.home]] }],
  SwapCell: [{ prop: 'cellport', part: 'lamp', gone: [[0, W.SwapCell.home + 0.06]], held: [] }],
  Pump: (() => {
    const dn = curve([[0, 0], [0.34, 1], [0.44, 1.02], [0.86, 0.04], [1, 0]], true), keys = Array.from({ length: 31 }, (_, i) => [(i / 30) * 1.8, dn(i / 30)] as [number, number]);
    // (the board is a little behind the pole: the strap takes up its slack)
    return [{ prop: 'bellows', part: 'pole', keys }, { prop: 'bellows', part: 'breath', keys }];
  })(),
  Push: ['back', 'front'].map((part) => ({ prop: 'minecart' as const, part, keys: [[0, 0], [1.2, 1]] as [number, number][] })),
};

/** The things they let go of and have again. */
export const TOSSED: Record<string, ClipToss[]> = {
  Dribble: [{ prop: 'basketball', also: ['ball'], hand: 'R', ways: [0, 0.6].map((t) => ({ from: t + BOUNCE.lets, to: t + BOUNCE.have, into: 'R' as const, bounce: true as const })) }],
  Juggle: (() => {
    // each ball: thrown by the hand that has it every one and a half rounds of a hand, across to the other
    const { every: P, air: F } = JUGGLED, way = (from: number, into: 'L' | 'R') => ({ from, to: from + F, into, spin: 1 });
    return ([['R', [way(0, 'L'), way(1.5 * P, 'R')]], ['L', [way(0.5 * P, 'R'), way(2 * P, 'L')]], ['R', [way(P, 'L'), way(2.5 * P, 'R')]]] as const).map(([hand, ways]) => ({ prop: 'ball' as const, also: ['apple' as const], hand, ways: [...ways] }));
  })(),
};

/** What stands where they work. */
export const WORKED_PLACES: Record<string, ClipPlace[]> = {
  Span: [{ thing: 'ground: the crossbow stands on its nose here, the toes of the right foot in its stirrup', at: BOWED.at, up: BOWED.up, fwd: BOWED.fwd, prop: 'crossbow' }],
  Ramrod: [{ thing: 'ground: the musket stands on its butt before the feet, leant to the chest, its ramrod on the near side', at: MUSKETED.at, up: MUSKETED.up, fwd: MUSKETED.fwd, prop: 'musket' }],
  SwapCell: [
    { thing: 'the socket of a machine, at a wall: the cell lies in it, the spent one before and the new one after', at: SOCKET, prop: 'cellport' },
    { thing: 'the spent cell, in its clips', at: SOCKET, up: [1, 0, 0], fwd: [0, 0, 1], prop: 'powercell', hand: 'R' },
    { thing: 'the new cell, in its clips', at: SOCKET, up: [-1, 0, 0], fwd: [0, 0, 1], prop: 'powercell', hand: 'L' },
  ],
  SetBeacon: [{ thing: 'ground: the beacon is stood here, upright, by its grip', at: STOOD, up: [0, 1, 0], fwd: [0.35, 0, 1], prop: 'beacon' }],
  Pump: [{ thing: 'pump handle: the middle of the bar across its end, up', at: [0, 1.304, 0.456] }, { thing: 'the same, down', at: [0, 0.778, 0.465] }, { thing: 'its pivot', at: [0, 1.05, 1] }, { thing: 'floor: a bellows stands here, under that pivot', at: [0, 0, 1], up: [0, 1, 0], fwd: [0, 0, -1], prop: 'bellows' }],
  Forge: [{ thing: 'the anvil: the middle of its face, 0.76 m up', at: [-0.03, 0.76, 0.47], prop: 'anvil', made: { tall: 0.76 } }],
  Push: [{ thing: 'what is pushed: the middle of its near end on the ground, the palms flat on it a metre up; it goes along', at: [0, 0, 0.745], prop: 'minecart', made: { tall: MINECART.tall }, body: true, goes: true }],
};

const m = (kind: ClipMark['kind'], bone: ClipMark['bone'], ...t: number[]): ClipMark[] => t.map((x) => ({ t: x, kind, bone }));
export const WORKED_MARKS: Record<string, ClipMark[]> = {
  Span: [...m('step', 'RightFoot', 0.34), ...m('reach', 'LeftHand', W.Span.on), ...m('reach', 'RightHand', W.Span.on), ...m('release', 'LeftHand', W.Span.back), ...m('release', 'RightHand', W.Span.back), ...m('reach', 'RightHand', W.Span.bolt), ...m('release', 'RightHand', W.Span.laid), ...m('step', 'RightFoot', 3.16)],
  Ramrod: [...m('step', 'LeftFoot', 0.4), ...m('reach', 'RightHand', W.Ramrod.on), ...m('release', 'RightHand', W.Ramrod.home), ...m('step', 'LeftFoot', 3.7)],
  SwapCell: [...m('step', 'LeftFoot', 0.4), ...m('reach', 'RightHand', W.SwapCell.on), ...m('release', 'LeftHand', W.SwapCell.home), ...m('step', 'LeftFoot', 2.5)],
  SetBeacon: [...m('step', 'RightFoot', 0.5), ...m('release', 'RightHand', W.SetBeacon.down + 0.06), ...m('reach', 'LeftHand', W.SetBeacon.lit), ...m('step', 'RightFoot', 2.65)],
  Dribble: [0, 0.6].flatMap((t) => [...m('release', 'RightHand', t + BOUNCE.lets), ...m('reach', 'RightHand', t + BOUNCE.have)]),
  Juggle: [0, 1, 2].flatMap((k) => (({ every: P, air: F }) => [...m('release', 'RightHand', k * P), ...m('reach', 'RightHand', ((k + 0.5) * P + F) % (3 * P)), ...m('release', 'LeftHand', (k + 0.5) * P), ...m('reach', 'LeftHand', (k * P + F) % (3 * P))])(JUGGLED)).sort((a, b) => a.t - b.t),
};
