import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { PANEL } from '../props/gadget';
import type { ClipDef, ClipMark, ClipPlace, GunWork } from './gait';
import { stride } from './gait';
import { at } from './chores';
import { track } from './combat';
import { mixPose } from './handle';
import { breath, looks, lookWith, shifts, shiftWith } from './living';
import { legFrom } from './moves';
import { curve, Pose } from './pose';
import { mix3, mixArm, pulse, REST, stand, V3, weigh } from './story';
import { settle } from './weight';

/**
 * The far future: without weight and without a floor (adrift, a push off from a wall, boots that hold to the hull, a jet on
 * the back, a field that keeps a sleeper, a mind that lifts its own body), somebody arriving out of nowhere, and the two
 * ways a machine is spoken to with the hands: a panel to stand at and the screen on one's own arm.
 */
const sin = Math.sin, cos = Math.cos;
const SIDES = ['L', 'R'] as const;
/** A leg, metres, for the usual body. */
const LEG = 0.87;

/** When what is done in each, seconds. */
export const ALOFT = {
  Push: { soles: 1.0, off: 1.5, ends: 3.1 },
  Teleport: { land: 0.2 },
  Console: { slide: [0.5, 1.7], flicks: [2.72, 3.22], press: 4.5, back: [6.6, 7.5] },
};

/** Adrift: every joint half bent, as a body has it that nothing pulls at; the arms hang up before the breast by themselves. */
function float(p: Pose, u: number, more: { y?: number; z?: number; pitch?: number; k?: number } = {}): void {
  const a = u * TAU, k = more.k ?? 1, hips = { y: 0.17 + k * 0.03 * sin(a) + (more.y ?? 0), z: k * 0.025 * sin(a - 0.9) + (more.z ?? 0), pitch: 9 + k * 5 * sin(a - 0.5) + (more.pitch ?? 0) };
  p.hips(k * 0.03 * sin(a + 0.6), hips.y, hips.z, hips.pitch, k * 9 * sin(a), k * 6 * sin(a - 1.1));
  p.spine(13 + k * 2 * sin(a - 1), k * 4 * sin(a - 0.8), k * 3 * sin(a - 1.6));
  p.head(-9 - k * 3 * sin(a - 1.2), k * 4 * sin(a - 1.4), k * -3 * sin(a - 1.8));
  for (const s of SIDES) {
    const g = s === 'L' ? 0 : 1.3, w = k * sin(a - 1.5 - g), v = k * sin(a - 2.1 - g);
    p.arm(s, { raise: -46 + 5 * w, fwd: 26, swing: 34 + 5 * v, elbow: 62 + 6 * w, twist: -8, shrug: 5, wrist: [-8 + 6 * v, 0, 0] });
    p.fingers(s, 0.34 + 0.05 * w);
    p.foot(s, legFrom(s, hips, { down: (s === 'L' ? 0.8 : 0.84) + 0.02 * v, fwd: (s === 'L' ? 0.4 : 0.3) + 0.03 * w, out: 0.07 + 0.015 * v, pitch: 34 + 4 * w }));
  }
}
/** The seat of `SitFloorCross`, for a body that is not on the floor. */
const LOTUS = 0.6;

/** The panel's sloping face: so far to the left (metres), so far up it (0 its near edge, 1 its far one), so far off it. */
const face = (x: number, f: number, off = 0): V3 => [x, lerp(PANEL.near[0], PANEL.far[0], f) + 0.92 * off, lerp(PANEL.near[1], PANEL.far[1], f) - 0.39 * off];
const slid = curve([[0, 0], [ALOFT.Console.slide[0], 0], [1.0, 0.45], [1.2, 0.5], [ALOFT.Console.slide[1], 1], [ALOFT.Console.back[0], 1], [ALOFT.Console.back[1], 0], [8, 0]]);
const flicked = (t: number, i: number) => pulse(t, ALOFT.Console.flicks[i] - 0.06, ALOFT.Console.flicks[i], ALOFT.Console.flicks[i] + 0.08, ALOFT.Console.flicks[i] + 0.2);
/** The three places of the switches, and of the button. */
const SWITCH = (i: number): V3 => [PANEL.switches[0] + i * PANEL.switches[3], PANEL.switches[1], PANEL.switches[2]];

export const ALOFT_CLIPS: Record<string, ClipDef> = {
  Float: {
    label: 'Float without weight',
    group: 'Traverse',
    duration: 9,
    loop: true,
    fn: (() => {
      const eyes = looks(9, [0.6, -20, 4], [3, 8, 16], [5.2, 24, -10], [7.6, 0, 0]);
      return (p: Pose, _t: number, u: number) => {
        float(p, u);
        lookWith(p, eyes(u), 0.15, 0);
      };
    })(),
  },

  PushOff: {
    label: 'Push off from a wall',
    group: 'Traverse',
    duration: ALOFT.Push.ends,
    loop: false,
    from: 'Float',
    into: 'Float',
    ends: [0, 0, 3],
    fn: (() => {
      // out of the drift: the body is brought down on its front with the knees up under it and the soles flat on the wall
      // behind; the arms gather, the legs go straight, all at once, and there is nothing to stop what they gave: hands ahead,
      // long and still, and only at the end the joints come loose again
      const { soles, off, ends } = ALOFT.Push, WALL = -0.62, END = 3 / LEG;
      const bent = curve([[0, 0.8], [soles, 0.48], [1.12, 0.46], [off, 0.985], [2.4, 0.97], [ends, 0.8]]), pitch = curve([[0, 0], [soles, 80], [off, 82], [2.2, 78], [ends, 60]]);
      const y = curve([[0, 0.17], [soles, 0.16], [off, 0.2], [ends, 0.2]]);
      // (the hips stand off the wall by the leg while the soles are on it, and go on at the speed they leave it with)
      const z = track([[0, 0, 0], [soles, WALL + 0.48, 0], [1.12, WALL + 0.46, 0.1], [off, WALL + 0.985, 2.35], [2.6, 2.85, 2.1], [ends, END, 1.0]]);
      const arms = curve([[0, 0], [soles, 0.3], [1.12, 0], [off + 0.08, 1], [2.5, 1], [ends, 0.8]]);
      return (p: Pose, t: number) => {
        const w = smoothstep(0, soles - 0.1, t), f = pitch(t), hips = { y: y(t), z: z(t), pitch: f }, a = clamp(arms(t), 0, 1), out = smoothstep(off - 0.02, off + 0.16, t);
        p.hips(0, hips.y, hips.z, f, 0, 0);
        p.spine(18 * (1 - a) * w - 5 * a, 0, 0);
        p.head(-0.62 * f, 0, 0);
        for (const s of SIDES) {
          p.arm(s, mixArm({ raise: -70, fwd: 0, swing: 40, elbow: 112, twist: 0, shrug: 4 }, { raise: -84, swing: 164, elbow: 10, twist: 0, shrug: 13 }, a));
          const g = s === 'L' ? 1 : -1, leg = legFrom(s, hips, { down: bent(t), fwd: 0.16 * (1 - smoothstep(soles, off, t)) + 0.03 * g * sin(4 * (t - off)) * out, out: 0.075 - 0.045 * out, pitch: lerp(10, 62, out) });
          p.foot(s, { ...leg, z: lerp(WALL, leg.z, out), pitch: lerp(90, leg.pitch, out), yaw: lerp(g * 8, 0, out) });
        }
        p.fingers('both', lerp(0.4, 0.06, a));
        if (t < soles) mixPose(p, (o) => float(o, 0), 1 - w);
        const back = smoothstep(2.25, ends, t);
        if (back > 0) mixPose(p, (o) => float(o, 0, { z: hips.z }), back);
      };
    })(),
  },

  MagWalk: {
    label: 'Walk in magnet boots',
    group: 'Move',
    duration: 1.9,
    loop: true,
    speed: 0.47,
    fn: (() => {
      // no weight holds the body down, the boots do: each is torn loose heel first with a jerk that goes up the leg, taken
      // ahead low and set flat, and it bites by itself; the body has nothing to stand on and sways after the feet like weed
      const ST = 0.64, z = stride(ST, 0.27, 0.36, [[0.76, -0.16], [0.9, 0.2]]);
      const y = curve([[0, 0], [ST, 0], [0.72, 0.035], [0.82, 0.075], [0.92, 0.065], [0.975, 0.03]], true), pitch = curve([[0, 0], [0.46, 0], [0.56, 7], [ST, 30], [0.72, 24], [0.86, -4], [0.95, -7]], true);
      const jerk = (u: number) => pulse(u, ST - 0.12, ST - 0.01, ST + 0.01, ST + 0.09);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU, v = (u + 0.5) % 1, j = jerk(u) + jerk(v), late = sin(a - 0.9);
        p.hips(0.035 * sin(a - 0.2), -0.05 + 0.012 * cos(2 * a - 2.2) - 0.014 * j, -0.02 + 0.016 * sin(2 * a - 0.6), 5 + 3 * j, -6 * cos(a), 3.5 * late);
        p.spine(8 + 3 * sin(2 * a - 1.6) - 4 * j, 5 * cos(a - 0.5), -3 * sin(a - 1.4));
        p.head(-6 + 2 * j, 0, -2 * sin(a - 1.9));
        for (const s of SIDES) {
          const g = s === 'L' ? 1 : -1, w = sin(a - 1.6 - g * 0.5), q = sin(2 * a - 2);
          p.arm(s, { raise: -50 + 5 * w, fwd: 16, swing: 18 - 9 * g * cos(a - 0.6), elbow: 46 + 5 * q, twist: -8, shrug: 5, wrist: [-6 + 5 * q, 0, 0] });
        }
        p.fingers('both', 0.32);
        const foot = (k: number, x: number) => ({ x, z: z(k), y: y(k), pitch: pitch(k), yaw: 8 });
        p.foot('L', foot(u, 0.085));
        p.foot('R', foot(u + 0.5, -0.085));
      };
    })(),
  },

  JetHover: {
    label: 'Hover on a jetpack',
    group: 'Traverse',
    duration: 4,
    loop: true,
    fn: (() => {
      // hung from the shoulders over a push that is never quite even: the grips at the ends of its two arms are steered all the
      // time, a little too much and a little back; the legs hang and swing after
      const wob = (u: number, o: number) => 0.6 * sin(u * TAU + o) + 0.4 * sin(u * TAU * 3 + o * 2.3), eyes = looks(4, [0.3, 0, -22], [1.6, 10, -14], [3, -8, -4]);
      return (p: Pose, _t: number, u: number) => {
        const x = wob(u, 0), y = wob(u, 1.7), late = wob(u - 0.07, 0), last = wob(u - 0.12, 0), hips = { y: 0.36 + 0.035 * y, z: 0.012 * late, pitch: 5 + 3 * late };
        p.hips(0.03 * x, hips.y, hips.z, hips.pitch, 2 * late, 4 * x);
        p.spine(-3 - 2 * y, 0, -3 * x);
        p.head(6, 0, -2 * x);
        for (const s of SIDES) {
          const g = s === 'L' ? 1 : -1;
          p.arm(s, { ...REST, shrug: 9 + 2 * y });
          p.reach(s, { at: [0.225, -0.215 + 0.012 * g * x, 0.27 + 0.014 * y], space: 'body', point: 'grip', elbow: [0.6, -0.9, -0.6] });
          p.grip(s, { up: [0, 0.96, 0.28 - 0.1 * y], fwd: [-0.25 * g, -0.26, 0.93] });
          p.foot(s, legFrom(s, hips, { down: (s === 'L' ? 0.93 : 0.88) - 0.015 * y, fwd: (s === 'L' ? 0.12 : 0.28) - 0.06 * last, out: 0.055 + 0.03 * last * g, pitch: 40 + 6 * last }));
        }
        p.fingers('both', 0.95, 0.9, 0.6);
        lookWith(p, eyes(u), 0.15, 0);
      };
    })(),
  },

  JetDash: {
    label: 'Dash on a jetpack',
    group: 'Traverse',
    duration: 1.2,
    loop: true,
    speed: 11,
    fn: (() => {
      // laid out ahead of the push with the chin up and the grips drawn in: everything shakes with it, the legs trail together
      const shake = (u: number, n: number, o: number) => sin(u * TAU * n + o);
      return (p: Pose, _t: number, u: number) => {
        const a = u * TAU, q = 0.5 * shake(u, 7, 0) + 0.5 * shake(u, 9, 1), hips = { y: 0.32 + 0.02 * sin(a) + 0.003 * q, z: 0, pitch: 62 + 2 * sin(a - 0.7) + 0.4 * q };
        p.hips(0.012 * sin(a + 0.8), hips.y, 0, hips.pitch, 0, 3 * sin(a));
        p.spine(-9 - 2 * sin(a - 1.1), 0, -2 * sin(a));
        p.head(-46, 0, 0.6 * q);
        for (const s of SIDES) {
          const g = s === 'L' ? 1 : -1;
          p.arm(s, { ...REST, shrug: 12 });
          p.reach(s, { at: [0.2, -0.19 + 0.003 * q, 0.2], space: 'body', point: 'grip', elbow: [0.7, -0.5, -0.9] });
          p.fingers(s, 1);
          p.foot(s, legFrom(s, hips, { down: s === 'L' ? 0.98 : 0.92, fwd: (s === 'L' ? 0.03 : 0.17) + 0.02 * g * sin(a - 1.6), out: 0.03, pitch: 66 }));
        }
      };
    })(),
  },

  Teleport: {
    label: 'Arrive out of nowhere',
    group: 'Act',
    duration: 3,
    loop: false,
    fn: (() => {
      // there all at once, drawn together a hand over the ground as it was drawn together where it left: down on both feet, the
      // knees give, an arm goes out; up, and first of all a look at whether both hands have come along
      const land = ALOFT.Teleport.land, y = curve([[0, 0.085], [land, 0]]), give = curve([[0, 0.5], [land, 0.42], [0.4, 1.02], [0.56, 0.96], [1.15, 0.05], [1.3, 0], [3, 0]]), tight = curve([[0, 1], [land - 0.03, 1], [0.48, 0], [3, 0]]);
      const hands = curve([[0, 0], [1.05, 0], [1.55, 1], [2.3, 1], [2.9, 0], [3, 0]]), over = curve([[0, 0], [1.6, 0], [1.9, 1], [2.3, 1], [2.75, 0], [3, 0]]);
      return (p: Pose, t: number) => {
        const g = give(t), k = clamp(tight(t), 0, 1), h = clamp(hands(t), 0, 1), o = clamp(over(t), 0, 1), up = y(t), late = give(t - 0.06), sway = 5 * settle(t - 0.4, 1.4, 1.9) * (1 - k);
        p.hips(0.01 * sway * 0.3, -0.03 - 0.3 * g + up, -0.08 * g, 6 + 22 * g - 6 * (1 - g), 0, 0.4 * sway);
        p.spine(4 + 22 * late + 6 * k - 2 * h, 0, -0.5 * sway);
        p.head(2 + 14 * k - 12 * g * (1 - k) + 15 * h, 0, 4 * h * (1 - 2 * o));
        const out = pulse(t, land, 0.42, 0.7, 1.2);
        for (const s of SIDES) {
          const n = s === 'L' ? 1 : -1;
          p.arm(s, mixArm({ ...REST, shrug: 3 }, { raise: -34 + 1.2 * n * sway, swing: 14, elbow: 34, twist: -10, shrug: 7 }, out));
          p.reach(s, { at: [-0.05, 0.05 - 0.07 * (n > 0 ? 0 : 1), 0.15 + 0.03 * (n > 0 ? 0 : 1)], space: 'body', elbow: [0.8, -1, 0.2], roll: -30, mix: k });
          p.reachOver(s, { at: [0.125, -0.06, 0.33], space: 'body', elbow: [0.7, -1, -0.1], roll: lerp(62, -70, o), mix: h });
          p.fingers(s, lerp(lerp(0.42, 0.9, k), 0.16 + 0.14 * sin(t * 13 + n) * pulse(t, 1.5, 1.6, 2.2, 2.4), h));
        }
        p.foot('L', { x: 0.075, y: up, z: 0.05, yaw: 15, pitch: up * 260 });
        p.foot('R', { x: -0.075, y: up, z: -0.03, yaw: 15, pitch: up * 260 });
      };
    })(),
  },

  Stasis: {
    label: 'Kept asleep in a field',
    group: 'Basics',
    duration: 12,
    loop: true,
    body: 0.3,
    fn: (p, _t, u) => {
      // upright and a hand clear of the floor, held at every point alike: the head has sunk, the hands hang open a little out from
      // the sides, the feet point down; one breath takes twelve seconds, and the body turns by a degree or two and back
      const a = u * TAU, b = 0.5 - 0.5 * cos(a), hips = { y: 0.13 + 0.008 * sin(a - 0.5), z: 0, pitch: 3 + 0.8 * sin(a - 1) };
      p.hips(0.004 * sin(a), hips.y, 0, hips.pitch, 1.6 * sin(a), 0.6 * sin(a - 1.4));
      p.spine(5 - 2.2 * b, 0, 0);
      p.head(20 + 1.6 * sin(a - 1.6), 5, 5 + sin(a - 2));
      for (const s of SIDES) {
        const g = s === 'L' ? 1 : -1, w = sin(a - 1.2 - 0.5 * g);
        p.arm(s, { raise: -66 + 1.2 * w, fwd: 8, swing: 8, elbow: 22 + 1.5 * w, twist: 14, shrug: 2 + 1.4 * b, wrist: [10, 0, 0] });
        p.fingers(s, 0.36);
        p.foot(s, legFrom(s, hips, { down: s === 'L' ? 0.975 : 0.955, fwd: s === 'L' ? 0.02 : 0.1, out: 0.035, pitch: 46 }));
      }
    },
  },

  Levitate: {
    label: 'Meditate in the air',
    group: 'Basics',
    duration: 10,
    loop: true,
    fn: (p, _t, u) => {
      // the seat of whoever sits cross-legged, with half a metre of nothing under it: the back long, the palms open on the
      // knees; it rises with the breath and sinks with it, and the feet and hands come after
      const a = u * TAU, b = breath(u, 2), rise = 0.03 * sin(2 * a - 0.5), late = 0.03 * sin(2 * a - 1), y = LOTUS + rise;
      p.hips(0.012 * sin(a), -0.895 + y, -0.1 + 0.008 * sin(a - 1), -3 + 1.2 * sin(a - 0.4), 0, 1.4 * sin(a));
      p.spine(5 - 2.4 * b, 0, -1.2 * sin(a - 0.4));
      p.head(5 + b, 0, -1 * sin(a - 0.9));
      for (const s of SIDES) {
        p.arm(s, { ...REST, wrist: [6, 0, 0], shrug: 1 + 1.5 * b });
        p.reach(s, { at: [0.225, 0.045 + 0.06 * (late - rise), 0.36], space: 'hips', elbow: [0.9, -0.8, -0.2], roll: 74 });
      }
      p.fingers('both', 0.3, 0.42, 0.46);
      p.foot('L', { x: -0.25, y: 0.02 + LOTUS + late, z: 0.38, pitch: 20, yaw: -50, free: 1, knee: 80 });
      p.foot('R', { x: 0.25, y: 0.02 + LOTUS + late, z: 0.28, pitch: 20, yaw: -50, free: 1, knee: 80 });
    },
  },

  Console: {
    label: 'Work at a panel',
    group: 'Act',
    duration: 8,
    loop: true,
    fn: (() => {
      // a slider pushed up in two goes while the other hand types; two switches on the upright; the button; both hands on the
      // edge and the body over them to read what comes of it; and the slider drawn back
      const { flicks, press } = ALOFT.Console, type = (t: number, o: number) => Math.max(0, sin((t / 8) * TAU * 19 + o));
      const S: [number, V3][] = [], L: [number, V3][] = [];
      const knob = (t: number, off = 0.03) => face(PANEL.slider[0], lerp(PANEL.slider[1], PANEL.slider[2], slid(t)), off);
      const add = (to: [number, V3][], ...keys: [number, V3][]) => to.push(...keys);
      const hover = (i: number): V3 => { const w = SWITCH(i); return [w[0] + 0.07, w[1] + 0.01, w[2] - 0.045]; }, on = (i: number): V3 => { const w = SWITCH(i); return [w[0] + 0.07, w[1] - 0.02, w[2] - 0.004]; };
      add(S, [2.35, hover(0)], [flicks[0] - 0.12, hover(0)], [flicks[0], on(0)], [flicks[0] + 0.18, hover(1)], [flicks[1] - 0.12, hover(1)], [flicks[1], on(1)], [flicks[1] + 0.2, hover(1)], [4.3, face(-0.25, -0.02, 0.012)], [6.1, face(-0.25, -0.02, 0.012)], [6.45, knob(6.45, 0.045)]);
      const keys = (x: number, f: number, off = 0.022) => face(PANEL.keys[0] + x, PANEL.keys[1] + f, off), but = face(PANEL.button[0] - 0.035, PANEL.button[1], 0.018), down = face(PANEL.button[0] - 0.035, PANEL.button[1] - 0.06, -0.012);
      add(L, [0, keys(0.03, 0)], [0.6, keys(0.05, 0.08)], [1.2, keys(-0.04, 0.02)], [1.9, keys(0.02, 0.1)], [2.6, keys(0, 0)], [3.6, keys(0.02, 0.05)], [press - 0.35, but], [press - 0.08, but], [press, down], [press + 0.1, down], [press + 0.25, but], [5.1, face(0.25, -0.02, 0.012)], [6.5, face(0.25, -0.02, 0.012)], [7.2, keys(0.02, 0.06)], [8, keys(0.03, 0)]);
      const way = (k: [number, V3][]) => { const c = [0, 1, 2].map((i) => curve(k.map(([t, v]) => [t, v[i]] as [number, number]))); return (t: number): V3 => [c[0](t), c[1](t), c[2](t)]; };
      const free = way(S), left = way(L), edge = curve([[0, 0], [4.7, 0], [5.2, 1], [6.1, 1], [6.6, 0], [8, 0]]), edgeR = curve([[0, 0], [3.7, 0], [4.3, 1], [6.05, 1], [6.4, 0], [8, 0]]), edgeL = curve([[0, 0], [4.75, 0], [5.1, 1], [6.5, 1], [7, 0], [8, 0]]);
      const reach = curve([[0, 0], [1.9, 0], [2.4, 1], [3.45, 1], [4.1, 0], [8, 0]]), eyes = looks(8, [0, -10, -22], [1.7, 0, 4], [2.3, -10, 8], [3.5, 14, -20], [4.8, 0, 6], [6.3, -10, -24], [7.6, 0, 4]);
      return (p: Pose, t: number, u: number) => {
        const K = p.size, e = clamp(edge(t), 0, 1), r = clamp(reach(t), 0, 1), b = breath(u, 2), high = clamp((K - 0.963) / 0.11, -2, 1.4), low = Math.max(0, -high);
        stand(p);
        weigh(p, -0.35 * r + 0.25 * pulse(t, 4, 4.4, 4.7, 5));
        p.hips(-0.03 * r, -0.03, 0.06 * low + (0.02 + 0.04 * low) * r + 0.015 * e, 5 + 3 * high + 6 * e + 7 * low * r, -7 * r, 0);
        p.spine(9 + 4 * high - (4 - 9 * low) * r + 5 * e + 0.6 * b, 7 * low * r - 4 * r, 0);
        p.head(3 + high * 1.5 - 5 * e, 0, 0);
        // the right hand is on the slider's knob, or on its way through the air
        const off = smoothstep(1.85, 2.2, t) * (1 - smoothstep(6.4, 6.55, t)), R = mix3(knob(t), free(clamp(t, 2.35, 6.45)), off), hr = clamp(edgeR(t), 0, 1), hl = clamp(edgeL(t), 0, 1);
        p.arm('R', { ...REST, shrug: 2 + 6 * r, fwd: 10 * r }).arm('L', { ...REST, shrug: 2 });
        const l = left(t), tap = type(t, 0) * 0.008 * (1 - smoothstep(3.5, 3.9, t) * (1 - smoothstep(7, 7.3, t)));
        p.reach('R', { at: at('R', R, K), space: 'world', point: 'pinch', along: mix3(mix3([0.12, -0.5, 0.86], [0.05, 0.22, 0.97], r), [0.05, -0.1, 0.99], hr), elbow: [0.75, -0.9, -0.3], roll: lerp(-62, -78, hr) });
        p.reach('L', { at: at('L', [l[0], l[1] - tap, l[2]], K), space: 'world', point: 'pinch', along: mix3([-0.12, -0.5, 0.86], [-0.05, -0.1, 0.99], hl), elbow: [0.75, -0.9, -0.3], roll: lerp(-72, -78, hl) });
        p.fingers('R', lerp(lerp(0.52, 0.68, r), 0.42, hr), lerp(lerp(0.4, 0.12, r), 0.42, hr), 0.42).fingers('L', lerp(0.36 + 0.1 * type(t, 1), 0.42, hl), lerp(0.24 + 0.16 * type(t, 2.4), 0.42, hl), 0.3);
        p.foot('L', { x: 0.085, z: 0.03 + 0.07 * low, yaw: 14 });
        p.foot('R', { x: -0.085, z: -0.03 + 0.07 * low, yaw: 16 });
        lookWith(p, eyes(u), 0.15, 0);
      };
    })(),
  },

  Hack: {
    label: 'Work the screen on the forearm',
    group: 'Act',
    duration: 6,
    loop: true,
    fn: (() => {
      // the left forearm level before the breast with its back up, the right fingers over the screen a hand above the wrist: a
      // run of taps, a page drawn aside, taps, a wait with a look over the shoulder, and one more
      const busy = curve([[0, 1], [0.24, 1], [0.28, 0], [0.36, 0], [0.4, 1], [0.6, 1], [0.64, 0], [0.86, 0], [0.9, 1], [1, 1]], true), draw = curve([[0, 0], [0.27, 0], [0.3, 1], [0.35, -1], [0.39, 0], [1, 0]], true), off = curve([[0, 0], [0.62, 0], [0.67, 1], [0.84, 1], [0.89, 0], [1, 0]], true);
      const sway = shifts(6, [1.6, 1], [4.2, 0]), eyes = looks(6, [0, 0, -4], [3.85, 34, 8], [4.7, -8, 4], [5.4, 0, -4]);
      return (p: Pose, _t: number, u: number) => {
        const b = breath(u, 2), k = busy(u), d = draw(u), o = clamp(off(u), 0, 1), w = u * TAU, tap = k * Math.max(0, sin(w * 15)) * Math.max(0, sin(w * 5 + 0.7));
        stand(p);
        shiftWith(p, sway(u));
        p.spine(6 + 0.8 * b, -4, 0);
        p.head(17 - 9 * o, 8 * (1 - o), 0);
        // the wrist and the elbow say where the screen is: 9 cm up the arm from the wrist, on the back of it
        const W: V3 = [-0.045, 1.155 + 0.003 * b, 0.33], E: V3 = [0.235, 1.09, 0.19], len = Math.hypot(E[0] - W[0], E[1] - W[1], E[2] - W[2]), f = 0.092 / p.size / len, on: V3 = [lerp(W[0], E[0], f), lerp(W[1], E[1], f) + 0.052 / p.size, lerp(W[2], E[2], f) - 0.012];
        p.arm('L', { ...REST, shrug: 2 });
        p.reach('L', { at: at('L', W), space: 'world', elbow: [0.9, -1, -0.2], roll: -88 });
        p.fingers('L', 0.42);
        p.arm('R', { ...REST, shrug: 3 });
        p.reach('R', { at: at('R', [on[0] + 0.018 * sin(w * 2) * k - 0.02 * d - 0.03 * o, on[1] + 0.022 * (1 - tap) * k + 0.03 * o + 0.004, on[2] + 0.012 * sin(w * 3) * k - 0.02 * o]), space: 'world', point: 'pinch', along: [-0.55, -0.62, 0.55], elbow: [0.9, -1, -0.1], roll: -66 });
        p.fingers('R', 0.66, lerp(0.2, 0.36, tap), 0.4);
        lookWith(p, eyes(u), 0.12, 0);
      };
    })(),
  },
};

const beats = (n: number, T: number, f: (t: number) => number): [number, number][] => Array.from({ length: n + 1 }, (_, i) => [(i / n) * T, f((i / n) * T)]);
/** What moves on the panel. */
export const ALOFT_PARTS: Record<string, GunWork[]> = {
  Console: [{ prop: 'controlpanel', part: 'slider', keys: beats(40, 8, slid) }, ...([0, 1] as const).map((i) => ({ prop: 'controlpanel' as const, part: `switch${i + 1}`, keys: [[0, 0], ...beats(6, 0.26, (t) => flicked(ALOFT.Console.flicks[i] - 0.06 + t, i)).map(([t, v]) => [ALOFT.Console.flicks[i] - 0.06 + t, v]), [8, 0]] as [number, number][] }))],
};

/** What stands where it is done. */
export const ALOFT_PLACES: Record<string, ClipPlace[]> = {
  PushOff: [{ thing: 'wall behind, upright: the soles are on it, about 0.9 m up, and leave it at 1.5 s', at: [0, 0.95, -0.54], up: [0, 1, 0], fwd: [0, 0, 1] }],
  Console: [{ thing: 'floor: the panel stands here, its face to whoever works at it', at: [0, 0, 0], prop: 'controlpanel' }],
};

const m = (kind: ClipMark['kind'], bone: ClipMark['bone'], ...t: number[]): ClipMark[] => t.map((x) => ({ t: x, kind, bone }));
/** Their moments. */
export const ALOFT_MARKS: Record<string, ClipMark[]> = {
  MagWalk: [...m('step', 'LeftFoot', 0), ...m('step', 'RightFoot', 0.95)],
  PushOff: m('leap', 'Hips', ALOFT.Push.off),
  Teleport: m('land', 'Hips', ALOFT.Teleport.land),
  Console: [...m('reach', 'RightHand', ...ALOFT.Console.flicks), ...m('reach', 'LeftHand', ALOFT.Console.press)].sort((a, b) => a.t - b.t),
};
