import { clamp, lerp, smoothstep, TAU } from '../core/math';
import type { ClipMark } from './clips';
import type { ClipDef } from './gait';
import { spot } from './fallen';
import { fitted, going, goingAt, legs } from './going';
import { mixPose } from './handle';
import { breath, looks, lookWith, shifts, shiftWith } from './living';
import { paceOf } from './manner';
import { inThree } from './parts';
import { curve, type Pose, rx, ry, rz } from './pose';
import { dropped, mix3, pulse, REST, stand, stepped } from './story';
import { settle } from './weight';

/**
 * Somebody out of their mind with hunger. The body is whole and quick, and nobody is at home in it: bent, the head leading, the
 * hands never still. They seize, they bite, they eat off the ground with both hands; and once they are fed they come back to themselves.
 */
type V3 = [number, number, number];
const SIDES = ['L', 'R'] as const;

/** Bent over their own hunger, on bent legs, the chin out ahead; `b` the breath, `low` 0..1 sunk further to spring. The feet stand in it. */
function hungry(p: Pose, b = 0, low = 0): void {
  p.hips(0, -0.1 - 0.13 * low - 0.004 * b, -0.055 - 0.05 * low, 17 + 6 * low, 0, 0);
  p.spine(27 + 5 * low - 2.2 * b, 0, 0);
  p.head(-33 - 9 * low + 1.2 * b, 0, 0);
  for (const side of SIDES) p.arm(side, { raise: -58, swing: 30, elbow: 86, twist: 6, wrist: [16, 0, 0], shrug: 9 + 1.6 * b });
  p.fingers('both', 0.42);
  p.foot('L', { x: 0.095, z: 0.1, yaw: 14 }).foot('R', { x: -0.105, z: -0.12, yaw: 24 });
}
/** Where the two hands are before the chest (`body`), as `hungry` stands. */
const PAWS: Record<'L' | 'R', V3> = { L: [0.135, -0.14, 0.33], R: [0.145, -0.07, 0.28] };
const paw = (p: Pose, side: 'L' | 'R', x = 0, y = 0, z = 0): void => {
  const at = PAWS[side];
  p.reach(side, { at: [at[0] + x, at[1] + y, at[2] + z], space: 'body', elbow: [0.7, -1, -0.2], roll: -55 });
};
/** The hand at the lips, the fingers to them. */
const lips = (p: Pose, side: 'L' | 'R', mix: number): void => {
  p.reachOver(side, { at: [0.055, -0.085, 0.1], space: 'mouth', elbow: [0.8, -1, 0.1], roll: 62, mix });
};

// ---- going ------------------------------------------------------------------------------------------------------------------

const WALK = fitted({ ...goingAt('walk', 1.45), time: 0.84, down: 0.6, ahead: 0.44, ride: -0.105, sink: 0.022, lean: [19, 20], heel: [-7, 0.52, 48, 4], thigh: [0, 0, 0, 0, 24, 46, 40], knee: [0, 0, 0, 0, 76, 52, 26], turn: [9, 15], list: 4.5, sway: 0.036 });
const RUN = (() => {
  const g = goingAt('run', 5.6);
  // thrown ahead of their own feet, the hands out for what they run at
  return { ...g, lean: [g.lean[0] + 12, g.lean[1] + 21] as [number, number], arm: [64, -14] as [number, number], elbow: [38, 88] as [number, number], off: g.off + 10, inward: 4, turn: [g.turn[0] + 2, g.turn[1] + 6] as [number, number], list: g.list + 2, sway: 0.018, curl: 0.3 };
})();
/** The strides of one round of each. */
const PACES = 4;

// ---- eating -----------------------------------------------------------------------------------------------------------------

const KNELT = { x: 0.1, z: -0.65, pitch: 75, yaw: -4 };
/** The hips of one who eats off the ground, low enough for the hands to get there; and what the hands take is there. */
const OVER = { y: -0.6, z: -0.21, pitch: 47 };
const food = (side: 'L' | 'R', x = 0, z = 0): V3 => [0.165 + x, 0.045, (side === 'R' ? 0.44 : 0.49) + z];
/** Seconds of the loop, and the handfuls in it (the hands take turns). */
const FED = 5.2, HANDFULS = 5;
/** How far a hand is on its way from the ground (0) to the mouth (1), `f` handfuls in: quick up, a moment there with the teeth in it, down again. */
const lifted = (f: number): number => { const k = f - Math.floor(f); return smoothstep(0.1, 0.4, k) * (1 - smoothstep(0.62, 0.92, k)); };
/** Down on both knees over what lies before them, without the hands: `f` how many handfuls the right hand has had (the left is half of one behind), `up` 0..1 the head raised from it, `b` the breath. */
function bent(p: Pose, f: number, up = 0, b = 0): void {
  const r = lifted(f), l = lifted(f + 0.5), bob = r + l;
  p.hips(0.012 * (r - l), OVER.y + 0.02 * up, OVER.z + 0.03 * up, OVER.pitch - 12 * up, 0, 1.6 * (l - r));
  p.spine(52 - 21 * up - 2 * b - 2.5 * bob, 5 * (l - r), 0);
  // (the mouth comes to meet the hand)
  p.head(-24 - 17 * up + 9 * bob * (1 - up), 5 * (r - l), 0);
  for (const side of SIDES) p.foot(side, { ...KNELT, x: side === 'L' ? KNELT.x : -KNELT.x });
}
/** And with them: from the ground to the mouth in turns. */
function eating(p: Pose, f: number, up = 0, b = 0): void {
  bent(p, f, up, b);
  for (const side of SIDES) {
    const k = lifted(side === 'R' ? f : f + 0.5), tear = Math.sin(TAU * 2 * f) * (1 - k);
    p.arm(side, { ...REST, wrist: [lerp(-34, 22, k), 0, 0], shrug: 9 });
    p.reach(side, { at: food(side, 0.018 * tear, 0.02 * tear), space: 'world', elbow: [1, -0.2, -0.5], roll: -62 });
    lips(p, side, k);
    p.fingers(side, lerp(0.5, 0.75, k));
  }
}
/** The handfuls through the loop: a stop once, as the head comes up to see who is there. */
const mouthfuls = curve([[-0.9, -0.95], [0, 0], [1.6, 1.75], [2.9, 3.18], [3.25, 3.42], [3.75, 3.5], [4.0, 3.62], [FED, HANDFULS], [FED + 1.6, HANDFULS + 1.75]]);

/** Sat back on the heels with the hands in the lap: `b` the breath, `bow` 0..1 how far the head hangs. */
function back(p: Pose, b = 0, bow = 0): void {
  p.hips(0, -0.705 - 0.003 * b, -0.4, 2, 0, 0);
  p.spine(9 + 9 * bow - 2.4 * b, 0, 0);
  p.head(-15 + 39 * bow + 1.1 * b, 0, 0);
  for (const side of SIDES) {
    const L = side === 'L';
    p.arm(side, { ...REST, wrist: [-8, 0, 0], shrug: 3 + 2 * b });
    p.reach(side, { at: [L ? 0.12 : 0.1, L ? 0.02 : 0.03, L ? 0.31 : 0.27], space: 'hips', elbow: [0.8, -1, -0.5], roll: L ? 40 : 58 });
    p.foot(side, { ...KNELT, x: L ? KNELT.x : -KNELT.x });
  }
  p.fingers('L', 0.34).fingers('R', 0.28);
}

// ---- the moments ------------------------------------------------------------------------------------------------------------

const G = { step: 0.3, shut: 0.32, home: 0.92, all: 1.1 };
const N = { wound: 0.5, off: 0.56, step: 0.76, hold: 0.8, bite: 0.9, let: 1.5, home: 1.86, all: 2.1 };
const D = { one: 0.5, two: 0.6, all: 1.1 };
const U = { one: 0.42, two: 0.82, all: 1.05 };
/** Coming back: the hands slow, stop; the one before the face is seen; back onto the heels; the head up; the eyes find somebody. */
const R = { stop: 1.7, sink: 3.05, down: 4.1, up: 4.45, found: 5.05, all: 6 };

/** The great bite: down and back with the hands wide, in with both, the teeth after them; it is worried, and let go. */
function bite(p: Pose, t: number): void {
  const wind = pulse(t, 0, 0.42, N.off - 0.02, 0.84), on = pulse(t, N.off - 0.06, N.bite, N.let - 0.05, N.home), grip = pulse(t, N.off + 0.04, N.hold, N.let, N.home), worry = pulse(t, N.bite + 0.02, 1.02, 1.3, N.let);
  // (the head is kept back until the hands have hold, and goes in then)
  const teeth = pulse(t, N.hold - 0.06, N.bite + 0.04, N.let, N.home), kept = on * (1 - teeth);
  const shake = worry * Math.sin(TAU * 3.4 * (t - N.bite));
  hungry(p, 0, wind);
  p.hipsOffset.z += 0.36 * on - 0.03 * wind;
  p.hipsOffset.y -= 0.05 * on;
  p.q.Hips.multiply(ry(5 * shake));
  p.spine(27 + 5 * wind + 9 * on - 13 * wind * (1 - on) - 17 * kept + 5 * teeth, 9 * shake, 0);
  p.head(-33 - 11 * wind * (1 - teeth) + 14 * teeth, 15 * shake, 9 * worry);
  for (const side of SIDES) {
    const L = side === 'L';
    const wide: V3 = [L ? 0.44 : 0.47, L ? 0.12 : 0.2, 0.14], held: V3 = [(L ? 0.17 : 0.15) + 0.02 * (L ? shake : -shake), L ? 0.06 : 0.13, 0.42];
    // (one reach that goes from place to place, not one over the other: `mixPose` takes the first alone into the parts of it)
    p.reach(side, { at: mix3(mix3(PAWS[side], wide, wind), held, grip), space: 'body', elbow: mix3(mix3([0.7, -1, -0.2], [0.8, -0.5, -1], wind), [1, -0.7, 0], grip), roll: lerp(lerp(-55, -40, wind), -66, grip) });
  }
  p.fingers('both', lerp(0.42, 0.12, Math.max(wind, pulse(t, N.off, 0.62, N.hold - 0.06, N.hold))) + 0.4 * grip * smoothstep(N.hold - 0.06, N.hold + 0.04, t));
  const [r, ry_] = stepped(t, N.off, N.step, 0.09), [rb, rby] = stepped(t, N.let + 0.04, N.home - 0.02, 0.05);
  p.foot('R', { x: -0.105, z: -0.12 + 0.8 * (r - rb), y: ry_ + rby, yaw: 24 - 10 * (r - rb), pitch: 14 * pulse(t, 0.1, 0.4, N.off, N.off + 0.1) });
  p.foot('L', { x: 0.095, z: 0.1, yaw: 14, pitch: 30 * pulse(t, N.off + 0.06, N.hold, N.let, N.home - 0.1) });
}

const GRAB: ClipDef = {
  label: 'Starved: grab', group: 'Fight', duration: G.all, loop: false, blow: { free: 0.8, reach: 0.95, arc: 60, by: 'body' },
  fn: (p, t) => {
    // both hands out from the shoulders, open, and shut on what is there; it is dragged in against the chest
    const back_ = pulse(t, 0, 0.09, 0.12, 0.24), out = pulse(t, 0.08, G.shut, 0.42, 0.72), hold = pulse(t, 0.42, 0.62, 0.74, G.all), [r, y] = stepped(t, 0.1, G.step, 0.07), [h, hy] = stepped(t, 0.64, G.home, 0.05);
    hungry(p, 0, 0.35 * back_ + 0.25 * out);
    p.hipsOffset.z += 0.18 * pulse(t, 0.03, 0.37, 0.6, 0.98) - 0.03 * back_;
    p.spine(27 + 7 * out - 8 * hold - 4 * back_, -7 * out + 9 * hold, 0);
    p.head(-33 - 8 * out + 2 * hold, 5 * out - 7 * hold, 0);
    for (const side of SIDES) {
      const L = side === 'L', wide = pulse(t, 0.06, 0.2, 0.24, 0.36);
      paw(p, side, 0, 0, -0.05 * back_);
      p.reachOver(side, { at: [(L ? 0.13 : 0.11) + 0.15 * wide, L ? 0.06 : 0.12, L ? 0.53 : 0.56], space: 'body', elbow: [1, -0.7, 0], roll: -72, mix: out });
      p.reachOver(side, { at: [L ? 0.1 : 0.12, L ? -0.02 : 0.04, 0.27], space: 'body', elbow: [1, -0.6, -0.3], roll: -60, mix: hold });
    }
    p.fingers('both', lerp(0.42, 0.06, pulse(t, 0.04, 0.2, G.shut - 0.05, G.shut + 0.03)) + 0.45 * pulse(t, G.shut - 0.04, G.shut + 0.06, 0.76, G.all));
    p.foot('R', { x: -0.105, z: -0.12 + 0.52 * (r - h), y: y + hy, yaw: 24 - 10 * (r - h) });
    p.foot('L', { x: 0.095, z: 0.1, yaw: 14, pitch: 24 * pulse(t, 0.14, 0.32, 0.5, 0.72) });
  },
};
/** The grab held back: the head drawn in between the shoulders and both hands open beside them, the elbows behind. */
function poised(p: Pose): void {
  hungry(p, 0, 0.75);
  p.spine(24, 0, 0);
  p.head(-34, 0, 5);
  for (const side of SIDES) {
    const L = side === 'L';
    p.reach(side, { at: [L ? 0.25 : 0.27, L ? 0.08 : 0.15, L ? 0.17 : 0.2], space: 'body', elbow: [0.8, -0.5, -1], roll: -64 });
  }
  p.fingers('both', 0.05);
}

/** Up from sitting on the heels, seconds: the weight comes over the knees, a foot is set, the legs do it, the other foot comes beside; and a helper's hand has hold from `grip` to `off`. */
const UP = { on: 0.25, knees: 1.0, foot: 1.5, rise: 1.75, up: 2.65, close: 2.95, all: 3.4, grip: 0.95, off: 2.8 };
/** So far ahead of where they sat they stand then. */
const AHEAD = 0.16;
/** The one who gives a hand, from the one who sits there. */
const RAISES = { left: 0, ahead: 1.07, yaw: 180 };
/** Where the two hands have each other, metres, as the one who gets up has it. */
const handed = (t: number): V3 => { const k = smoothstep(UP.foot, UP.up, t); return [-0.03, 0.8 + 0.2 * k, 0.48 + 0.1 * k]; };
const highs = curve([[0, -0.705], [UP.on, -0.712], [UP.knees, -0.5], [UP.foot, -0.485], [UP.rise, -0.5], [2.2, -0.27], [UP.up, -0.05], [UP.all, -0.03]]), aheads = curve([[0, -0.4], [UP.on, -0.4], [UP.knees, -0.02], [UP.foot, -0.04], [UP.rise, 0.05], [2.2, 0.13], [UP.up, AHEAD - 0.01], [UP.all, AHEAD]]);
const folds = curve([[0, 2], [UP.on, 8], [0.7, 16], [UP.knees, 6], [UP.foot, 5], [UP.rise + 0.05, 24], [2.2, 22], [UP.up, 6], [UP.all, 2]]);
/** Slowly, as somebody does who has not much left: `led` with a hand in another's, else with both on the knee that is up. */
function offHeels(p: Pose, t: number, led: boolean): void {
  const over = smoothstep(UP.on, UP.knees, t), [f, fy] = stepped(t, UP.knees, UP.foot, 0.07), [c, cy] = stepped(t, 2.35, UP.close, 0.05), done = smoothstep(2.2, UP.all - 0.1, t), push = pulse(t, UP.foot - 0.35, UP.foot + 0.02, 2.15, 2.6);
  // (out of the breath `StarvedDazed` begins with)
  const b = breath(0, 3) * (1 - smoothstep(0, 0.6, t));
  back(p);
  p.hips(0.035 * pulse(t, UP.on, UP.knees, 1.2, UP.foot + 0.1) * -1 + 0.05 * pulse(t, UP.rise, 2.2, 2.6, UP.close), highs(t), aheads(t), folds(t) - (led ? 9 * push : 0), 0, 2 * pulse(t, UP.knees - 0.2, UP.knees + 0.2, 1.3, UP.foot) - 2.5 * pulse(t, 2.2, 2.55, 2.7, UP.close));
  p.spine(lerp(9, 4, done) - 2.4 * b + 12 * pulse(t, 0.1, 0.55, 0.7, UP.knees) + (led ? 5 : 20) * push, 0, 0);
  // (down at the hands and the knee, and up at last)
  p.head(lerp(-15, 0, done) + 1.1 * b + (led ? -10 : 14) * pulse(t, 0.2, 0.7, 2.0, 2.6) - 6 * pulse(t, 2.4, 2.8, 3.0, UP.all), 0, 0);
  for (const side of SIDES) {
    const L = side === 'L', own = led && !L;
    p.arm(side, { ...REST, wrist: [-8 * (1 - over), 0, 0], shrug: 3 * (1 - done) + 2 * b });
    p.reach(side, { at: [L ? 0.12 : 0.1, L ? 0.02 : 0.03, L ? 0.31 : 0.27], space: 'hips', elbow: [0.8, -1, -0.5], roll: L ? 40 : 58, mix: 1 - smoothstep(own ? 0.2 : UP.knees - 0.1, own ? 0.6 : UP.foot - 0.1, t) });
    if (own) p.reachOver('R', { at: spot(p, 'R', handed(t)), space: 'world', point: 'grip', elbow: [1, -0.8, -0.6], roll: 20, mix: pulse(t, 0.3, UP.grip, UP.off, UP.all - 0.1) });
    // (one hand on the other, on the knee)
    else p.reachOver(side, { at: L ? [0.1, 0.56, 0.27] : [-0.075, 0.612, 0.29], space: 'world', elbow: [1, -0.3, -0.5], roll: L ? 46 : 58, mix: push });
    p.fingers(side, own ? lerp(0.3, 0.75, pulse(t, UP.grip - 0.1, UP.grip + 0.06, UP.off - 0.04, UP.off + 0.1)) : lerp(0.32, 0.45, done));
  }
  p.foot('L', { x: lerp(KNELT.x, 0.08, f), y: fy, z: lerp(KNELT.z, AHEAD + 0.04, f), pitch: lerp(KNELT.pitch, 0, smoothstep(UP.knees + 0.1, UP.foot, t)), yaw: lerp(KNELT.yaw, 14, f) });
  p.foot('R', { x: lerp(-KNELT.x, -0.075, c), y: cy, z: lerp(KNELT.z, AHEAD - 0.03, c), pitch: lerp(lerp(KNELT.pitch, 58, smoothstep(UP.rise, 2.3, t)), 0, smoothstep(2.5, UP.close, t)), yaw: lerp(KNELT.yaw, 16, c) });
}
/** Stood before somebody who sits there: a step in, bent down to them with a hand out; the weight goes back as they come up. */
function hands(p: Pose, t: number): void {
  const [f, fy] = stepped(t, 0.1, 0.42, 0.05), [b, by] = stepped(t, 2.95, 3.25, 0.04), low = smoothstep(0.15, 0.85, t) * (1 - smoothstep(UP.foot, UP.up, t)), pull = pulse(t, UP.foot, 2.1, 2.45, 2.95), k = f - b, h = handed(t);
  stand(p);
  // (onto the foot behind before the one in front goes back)
  const off = pulse(t, UP.off - 0.08, 3.0, 3.12, UP.all);
  p.hips(-0.03 * k - 0.07 * off, -0.03 - 0.13 * low - 0.04 * pull, 0.13 * k - 0.13 * low - 0.05 * pull - 0.24 * off, 2 + 30 * low + 3 * pull, 0, 0);
  p.spine(1 + 26 * low - 6 * pull, -10 * low - 4 * pull, 0);
  p.head(-2 - 18 * low + 14 * pulse(t, 0.1, 0.5, 2.1, 2.9), 6 * low, 0);
  p.arm('L', { ...REST, swing: -5 - 8 * low, elbow: 16 + 26 * low }).arm('R', REST);
  p.reachOver('L', { at: [0.11, 0.0, 0.24], space: 'hips', elbow: [0.9, -0.2, -0.8], roll: 40, mix: 0.9 * low });
  p.reachOver('R', { at: spot(p, 'R', [-h[0], h[1], RAISES.ahead - h[2]]), space: 'world', point: 'grip', elbow: [0.8, -1, -0.2], roll: 20, mix: pulse(t, 0.25, UP.grip, UP.off, UP.all - 0.1) });
  p.fingers('R', lerp(0.2, 0.75, pulse(t, UP.grip - 0.1, UP.grip + 0.06, UP.off - 0.04, UP.off + 0.1))).fingers('L', 0.4);
  p.foot('L', { x: 0.085, y: fy + by, z: 0.02 + 0.27 * k, yaw: 14 }).foot('R', { x: -0.09, z: -0.06, yaw: 24, pitch: 10 * low });
}

const BITE: ClipDef = { label: 'Starved: throw themselves on somebody and bite', group: 'Fight', duration: N.all, loop: false, blow: { free: N.home, reach: 0.95, arc: 40, by: 'body' }, fn: bite };

export const STARVED: Record<string, ClipDef> = {
  StarvedIdle: {
    label: 'Starved: restless', group: 'Fight', duration: 9, loop: true,
    fn: (() => {
      // the head goes to one thing and at once to the next; the ground is searched, the air is smelled
      const look = looks(9, [0.4, 31, -3], [1.2, 17, 4], [1.9, -29, -2], [2.6, -41, -15], [4.3, 7, -24], [5.2, -6, 13], [6.4, 38, -4], [7.5, 0, 0]), weight = shifts(9, [1.0, 0.5], [2.5, -0.5], [5.4, 0.35], [7.3, -0.15]);
      const pick = curve([[0, 0], [0.7, 1], [1.1, 0.2], [1.6, 0.9], [2.4, 0], [3.1, 1], [3.5, 0.3], [4.1, 0.8], [5.2, 0.1], [6.1, 1], [6.6, 0.4], [7.2, 1], [8.0, 0], [9, 0]], true);
      return (p: Pose, _t: number, u: number) => {
        const t = u * 9, w = weight(u), wipe = pulse(t, 2.9, 3.3, 3.75, 4.3), belly = pulse(t, 5.0, 5.5, 6.5, 7.2), k = pick(t), k1 = pick(t - 0.55);
        hungry(p, 0.6 * (breath(u, 5) - breath(0, 5)), 0.16 * w.dip);
        shiftWith(p, w);
        // the hands work at nothing, each by itself; the back of one goes over the mouth, the other digs into the belly
        paw(p, 'L', -0.03 * k1, 0.05 * k, -0.04 * k1), paw(p, 'R', -0.04 * k, 0.045 * k1, 0.035 * k);
        p.reachOver('R', { at: [-0.02 + 0.07 * smoothstep(3.3, 3.75, t), -0.06, 0.085], space: 'mouth', elbow: [1, -0.7, 0.2], roll: 10, mix: wipe });
        p.reachOver('L', { at: [0.03, 0.12 + 0.012 * Math.sin(TAU * 1.5 * t) * belly, 0.2], space: 'hips', elbow: [1, -0.6, -0.2], roll: -20, mix: belly });
        p.fingers('L', 0.3 + 0.35 * k1 + 0.15 * belly).fingers('R', 0.28 + 0.4 * k);
        p.foot('R', { x: -0.105, z: -0.12, yaw: 24, pitch: 13 * clamp(w.k * 2, 0, 1) });
        lookWith(p, look(u), 0.24, 0);
      };
    })(),
  },
  StarvedWalk: {
    label: 'Starved: walk', group: 'Move', duration: PACES * WALK.time, loop: true, speed: WALK.speed, paced: true, fine: true,
    fn: (() => {
      const walk = going(WALK), at = legs(WALK), D4 = PACES * WALK.time, look = looks(D4, [0.2, 26, -8], [0.95, 9, -16], [1.6, -30, -4], [2.4, -12, 4], [3.0, 0, 0]);
      const pick = curve([[0, 0], [0.6, 1], [1.0, 0.25], [1.5, 0.95], [2.1, 0.05], [2.7, 0.8], [D4, 0]], true);
      return (p: Pose, t: number, u: number) => {
        const s = (u * PACES) % 1, a = s * TAU, k = pick(u * D4), k1 = pick(u * D4 - 0.4);
        walk(p, t, s);
        const h = at(paceOf(p.manner)).hips(s);
        p.spine(WALK.lean[1] + 5 + 2.5 * Math.cos(2 * a - 1.2), -h.yaw + 9 * Math.cos(a - 0.2), -1.2 * h.roll);
        p.head(-37 - 3 * Math.cos(2 * a - 1.6), -7 * Math.cos(a - 0.2), 0.3 * h.roll);
        for (const side of SIDES) {
          const L = side === 'L', c = (L ? -1 : 1) * Math.cos(a - 0.4);
          p.arm(side, { raise: -58, swing: 30, elbow: 86, wrist: [14 + 8 * c, 0, 0], shrug: 9 + 2 * c });
          paw(p, side, -0.03 * (L ? k1 : k), 0.03 * (L ? k : k1) + 0.012 * Math.cos(2 * a - 0.9), 0.055 * c);
        }
        p.fingers('L', 0.28 + 0.35 * k1).fingers('R', 0.28 + 0.35 * k);
        lookWith(p, look(u), 0.2, 0);
      };
    })(),
  },
  StarvedRun: {
    label: 'Starved: run at somebody', group: 'Move', duration: PACES * RUN.time, loop: true, speed: RUN.speed, paced: true, fine: true,
    fn: (() => {
      const run = going(RUN), lurch = curve([[0, 0], [1.3, 0], [1.75, 1], [2.3, -0.45], [2.9, 0], [PACES, 0]]);
      return (p: Pose, t: number, u: number) => {
        const s = u * PACES, k = lurch(s);
        run(p, t, s % 1);
        // the feet are not looked after: one comes down badly, the shoulders go over it, an arm is flung out, and they run on
        p.q.Spine.multiply(ry(-3 * k)).multiply(rz(7 * k)), p.q.Chest.multiply(ry(-7 * k)).multiply(rx(6 * Math.abs(k))).multiply(rz(5 * k));
        p.q.Head.multiply(rx(-17 - 5 * Math.abs(k))).multiply(rz(-9 * k));
        p.fingers('both', 0.3 + 0.16 * Math.sin(TAU * s + 1));
      };
    })(),
  },
  StarvedGrab: GRAB,
  ...inThree('StarvedGrab', { label: 'Starved: grab', of: GRAB, ready: 0.32, at: (t) => 0.09 * smoothstep(0, 0.32, t), from: 0.09, blend: 0.2, blow: { free: 0.71, reach: 0.95, arc: 60, by: 'body' }, wound: poised }),
  StarvedBite: BITE,
  ...inThree('StarvedBite', { label: 'Starved: bite', of: BITE, ready: 0.55, at: (t) => N.wound * smoothstep(0, 0.55, t), from: N.wound, blend: 0.12, blow: { free: N.home - N.wound, reach: 0.95, arc: 40, by: 'body' }, wound: (p) => bite(p, N.wound) }),

  StarvedEatDown: {
    label: 'Starved: down onto the food', group: 'Act', duration: D.all, loop: false,
    fn: (p, t) => {
      // the legs are let go and the hands are there first
      const k = smoothstep(0.08, D.two, t), fall = dropped(t - 0.06, D.two - 0.06), onto = smoothstep(0.12, 0.62, t);
      hungry(p);
      mixPose(p, (q) => bent(q, 0), k);
      p.hips(0, lerp(-0.1, OVER.y, fall) - 0.018 * settle(t - D.two, 3, 9), lerp(-0.055, OVER.z, k), lerp(17, OVER.pitch, k), 0, 3 * pulse(t, 0.2, 0.45, 0.5, 0.7));
      for (const side of SIDES) {
        p.arm(side, { ...REST, wrist: [lerp(16, side === 'L' ? 22 : -34, k), 0, 0], shrug: 9 });
        paw(p, side);
        p.reachOver(side, { at: food(side), space: 'world', elbow: [1, -0.2, -0.5], roll: -62, mix: onto });
        lips(p, side, side === 'L' ? lifted(0.5) * smoothstep(0.72, D.all, t) : 0);
      }
      p.fingers('both', lerp(0.42, 0.15, pulse(t, 0.05, 0.3, 0.55, 0.75)) + 0.12 * smoothstep(0.7, 1, t));
      const [r, ry_] = stepped(t, 0.14, D.one, 0.04), [l, ly] = stepped(t, 0.24, D.two, 0.04);
      p.foot('R', { x: lerp(-0.105, -KNELT.x, r), z: lerp(-0.12, KNELT.z, r), y: ry_, yaw: lerp(24, KNELT.yaw, r), pitch: lerp(0, KNELT.pitch, smoothstep(0.1, D.one, t)) });
      p.foot('L', { x: lerp(0.095, KNELT.x, l), z: lerp(0.1, KNELT.z, l), y: ly, yaw: lerp(14, KNELT.yaw, l), pitch: lerp(0, KNELT.pitch, smoothstep(0.2, D.two, t)) });
    },
  },
  StarvedEat: {
    label: 'Starved: eat off the ground', group: 'Act', duration: FED, loop: true,
    fn: (() => {
      // once a round the head comes up with the mouth full: is there somebody who wants it?
      const seen = looks(FED, [0.1, 0, 0], [3.2, 34, 4], [3.68, -20, 3], [4.05, 0, 0]);
      return (p: Pose, _t: number, u: number) => {
        const t = u * FED, up = pulse(t, 3.05, 3.34, 3.8, 4.25);
        eating(p, mouthfuls(t), up, breath(u, 4));
        lookWith(p, seen(u), 0.2, 0);
      };
    })(),
  },
  StarvedEatUp: {
    label: 'Starved: up from the food', group: 'Act', duration: U.all, loop: false,
    fn: (p, t) => {
      // disturbed: the hands push off and the legs are under them at once
      const k = smoothstep(0.14, 0.86, t), [r, ry_] = stepped(t, 0.08, U.one, 0.05), [l, ly] = stepped(t, U.one + 0.06, U.two, 0.05);
      bent(p, 0, 0.8 * pulse(t, 0, 0.2, 0.4, 0.8));
      mixPose(p, (q) => hungry(q), k);
      p.hips(-0.05 * pulse(t, 0.36, 0.52, 0.6, 0.9), lerp(OVER.y, -0.1, smoothstep(0.08, 0.86, t)), lerp(OVER.z, -0.055, k) + 0.09 * pulse(t, 0.1, 0.4, 0.5, 0.95), lerp(OVER.pitch, 17, k) + 9 * pulse(t, 0.1, 0.4, 0.5, 0.9), 0, 0);
      for (const side of SIDES) {
        p.arm(side, { ...REST, wrist: [lerp(side === 'L' ? 22 : -34, 16, k), 0, 0], shrug: 9 });
        p.fingers(side, lerp(side === 'L' ? 0.75 : 0.5, 0.42, k));
        paw(p, side);
        p.reachOver(side, { at: food(side), space: 'world', elbow: [1, -0.2, -0.5], roll: -62, mix: 1 - smoothstep(0.22, 0.6, t) });
        lips(p, side, side === 'L' ? lifted(0.5) * (1 - smoothstep(0, 0.32, t)) : 0);
      }
      p.foot('R', { x: lerp(-KNELT.x, -0.105, r), z: lerp(KNELT.z, -0.12, r), y: ry_, yaw: lerp(KNELT.yaw, 24, r), pitch: lerp(KNELT.pitch, 0, smoothstep(0.3, 0.72, t)) });
      p.foot('L', { x: lerp(KNELT.x, 0.095, l), z: lerp(KNELT.z, 0.1, l), y: ly, yaw: lerp(KNELT.yaw, 14, l), pitch: lerp(KNELT.pitch, 0, smoothstep(U.one, U.two, t)) });
    },
  },
  StarvedReturn: {
    label: 'Starved: fed, and themselves again', group: 'Feel', duration: R.all, loop: false, holds: true,
    fn: (() => {
      // the handfuls come slower and stop, one hand still at the mouth; it is held off and seen; then the weight goes back
      const had = curve([[-0.9, -0.95], [0, 0], [0.55, 0.52], [1.1, 0.98], [R.stop, 1.42], [2.1, 1.5], [R.all, 1.5]]);
      const chest = curve([[0, 0], [R.stop, 0], [2.5, 0.22], [R.sink, 0.3], [R.down, 1], [R.all, 1]]), heels = curve([[0, 0], [2.75, 0], [3.4, 0.45], [R.down, 1], [4.3, 1.01], [R.all, 1]]);
      return (p: Pose, t: number) => {
        const k = chest(t), h = heels(t), b = breath(clamp((t - R.stop) / (R.all - R.stop), 0, 1), 2), up = smoothstep(R.up, R.found + 0.1, t);
        bent(p, had(t), 0.3 * smoothstep(1.2, 2.2, t));
        const { y, z } = p.hipsOffset;
        // the shoulders fall with a long breath, and a second one comes in as the head lifts
        mixPose(p, (q) => back(q, b, 1 - up), k);
        p.hipsOffset.y = lerp(y, -0.705, h), p.hipsOffset.z = lerp(z, -0.4, h);
        p.q.Head.multiply(rx(7 * pulse(t, 2.0, 2.5, 3.0, 3.8))).multiply(ry(-4 * pulse(t, 2.0, 2.5, 3.2, 3.9) + 3.5 * settle(t - R.found, 0.9, 3))).multiply(rz(3 * pulse(t, R.up, R.found, 5.4, R.all)));
        for (const side of SIDES) {
          const L = side === 'L', own = lifted(had(t) + (L ? 0.5 : 0)), rest = L ? smoothstep(2.9, R.down + 0.05, t) : smoothstep(3.3, R.down + 0.35, t);
          p.arm(side, { ...REST, wrist: [lerp(lerp(-34, 22, own), -8, rest), 0, 0], shrug: lerp(9, 3, k) + 2.4 * b * k });
          p.reach(side, { at: food(side), space: 'world', elbow: [1, -0.2, -0.5], roll: -62 });
          lips(p, side, own);
          // the right hand is taken from the mouth and turned to the eyes, open
          if (!L) p.reachOver('R', { at: [0.0, -0.17, 0.25], space: 'mouth', elbow: [0.9, -1, 0], roll: 64, mix: smoothstep(1.95, 2.6, t) });
          p.reachOver(side, { at: [L ? 0.12 : 0.1, L ? 0.02 : 0.03, L ? 0.31 : 0.27], space: 'hips', elbow: [0.8, -1, -0.5], roll: L ? 40 : 58, mix: rest });
          p.fingers(side, L ? lerp(0.5, 0.34, rest) : lerp(lerp(0.7, 0.14, smoothstep(2.1, 2.7, t)), 0.28, rest));
          p.foot(side, { ...KNELT, x: L ? KNELT.x : -KNELT.x });
        }
      };
    })(),
  },
  StarvedDazed: {
    label: 'Themselves again, and not knowing where', group: 'Feel', duration: 10, loop: true,
    fn: (() => {
      // at the one who fed them; round at a place they do not know; down at their own hands; and back to that face
      const look = looks(10, [1.2, 3, 2], [2.4, 30, 5], [3.7, -26, 3], [5.4, 2, -30], [7.6, 0, 0]), weight = shifts(10, [2.8, 0.25], [6.4, -0.2]);
      return (p: Pose, _t: number, u: number) => {
        const t = u * 10, w = weight(u), b = breath(u, 3), turn = pulse(t, 5.3, 6.0, 6.9, 7.8);
        back(p, b);
        p.hipsOffset.x += 0.012 * w.k;
        p.reach('R', { at: [0.1 - 0.01 * turn, 0.03 + 0.075 * turn, 0.27 + 0.03 * turn], space: 'hips', elbow: [0.8, -1, -0.5], roll: 58 + 14 * turn });
        p.fingers('R', 0.28 - 0.16 * turn);
        lookWith(p, look(u), 0.16, 0);
      };
    })(),
  },
  KneesUp: { label: 'Get up slowly, off the heels', group: 'Act', duration: UP.all, loop: false, body: 0, sized: true, ends: [0, 0, AHEAD], fn: (p, t) => offHeels(p, t, false) },
  HandUpGive: { label: 'Give a hand to somebody who sits there', group: 'Act', duration: UP.all, loop: false, body: 0, sized: true, with: [{ clip: 'HandUpTake', ...RAISES }], fn: hands },
  HandUpTake: { label: 'Get up off the heels with a hand', group: 'Act', duration: UP.all, loop: false, body: 0, sized: true, ends: [0, 0, AHEAD], with: [{ clip: 'HandUpGive', ...RAISES }], fn: (p, t) => offHeels(p, t, true) },
};

const at = (t: number, kind: ClipMark['kind'], bone: ClipMark['bone']): ClipMark => ({ t, kind, bone });
/** (the left foot lands as a stride begins, the right one half a stride on) */
const paces = (time: number): ClipMark[] => Array.from({ length: 2 * PACES }, (_, i) => at((i * time) / 2, 'step', i % 2 ? 'RightFoot' : 'LeftFoot'));
const BITTEN: ClipMark[] = [at(N.step, 'step', 'RightFoot'), at(N.hold, 'reach', 'LeftHand'), at(N.hold, 'reach', 'RightHand'), at(N.bite, 'strike', 'Head'), at(N.let, 'release', 'LeftHand'), at(N.let, 'release', 'RightHand'), at(N.home - 0.02, 'step', 'RightFoot')];
export const STARVED_MARKS: Record<string, ClipMark[]> = {
  StarvedWalk: paces(WALK.time), StarvedRun: paces(RUN.time),
  StarvedGrab: [at(0.27, 'strike', 'RightHand'), at(G.step, 'step', 'RightFoot'), at(G.home, 'step', 'RightFoot')],
  StarvedGrabStrike: [at(0.18, 'strike', 'RightHand'), at(G.step - 0.09, 'step', 'RightFoot'), at(G.home - 0.09, 'step', 'RightFoot')],
  StarvedBite: BITTEN,
  StarvedBiteStrike: BITTEN.map((m) => ({ ...m, t: m.t - N.wound })),
  StarvedEatDown: [at(D.one, 'land', 'RightLowerLeg'), at(D.two, 'land', 'LeftLowerLeg'), at(0.62, 'reach', 'RightHand')],
  StarvedEatUp: [at(U.one, 'step', 'RightFoot'), at(U.two, 'step', 'LeftFoot')],
  KneesUp: [at(UP.foot, 'step', 'LeftFoot'), at(UP.close, 'step', 'RightFoot')],
  HandUpGive: [at(0.42, 'step', 'LeftFoot'), at(UP.grip, 'reach', 'RightHand'), at(UP.off, 'release', 'RightHand'), at(3.25, 'step', 'LeftFoot')],
  HandUpTake: [at(UP.grip, 'reach', 'RightHand'), at(UP.foot, 'step', 'LeftFoot'), at(UP.off, 'release', 'RightHand'), at(UP.close, 'step', 'RightFoot')],
};
