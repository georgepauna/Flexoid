import { clamp, lerp, smoothstep, TAU } from '../core/math';
import { at, unit } from './chores';
import { ClipDef, ClipWhirl, whirlTurn } from './gait';
import { curve, Pose } from './pose';
import { breath, looks, lookWith, shifts, shiftWith, weigh } from './living';
import { hopOver, mix3, mixArm, pulse, REST, stand, swung, V3 } from './story';

/**
 * What is done with a rope (`cord.ts`, `props/cords.ts`): cracked, led by, whirled and thrown. The clip moves the body and the
 * hands, and the rope goes by them: where it is is worked out while the clip plays, not kept in it.
 */
const sin = Math.sin, cos = Math.cos;
/** The beast of `Lead`: where the ring of its halter is. The mark of `Lasso`: the neck the noose comes over. The edge the hook of `ThrowHook` bites on. Where the hose of `Hose` lies behind the feet, and where the net of `CastNet` comes down. */
export const ROPE_ENDS = {
  halter: [-0.42, 1.28, -0.95] as V3, neck: [0, 1.42, 4.6] as V3, edge: [0, 4.4, 3.1] as V3, hose: [-0.42, 0.035, -2.1] as V3, water: [0.1, 0.32, 3.5] as V3,
  /** The bit of the mount of `Ride`, either side; and the ring of its harness before the dash of a cart, `DriveCart`. */
  bit: [0.075, 1.36, 1.16] as V3, ring: [0.17, 0.86, 1.12] as V3,
};
/** When the hand lets go in each of the throws, seconds. */
export const ROPE_THROWS = { stone: 2.02, noose: 2.62, hook: 2.3, net: 1.34 };
/** What is whirled in them, and how (`ClipInfo.whirl`): the hand goes round a small ring a little ahead of the rope it swings. */
export const WHIRLS: Record<'Sling' | 'Lasso' | 'ThrowHook', ClipWhirl> = {
  Sling: { cord: 'strings', from: 0.38, to: ROPE_THROWS.stone, turns: [0.9, 2.3, 1.3], round: 'over', leaves: -12 },
  Lasso: { cord: 'line', from: 0.45, to: ROPE_THROWS.noose, turns: [0.8, 1.4, 1.2], round: 'over', leaves: -20 },
  ThrowHook: { cord: 'line', from: 0.45, to: ROPE_THROWS.hook, turns: [0.75, 1.5, 1.4], round: 'side', leaves: 62 },
};
const AHEAD = 0.9;

export const ROPED: Record<string, ClipDef> = {
  Crack: {
    label: 'Crack a whip',
    group: 'Fight',
    duration: 2.2,
    loop: false,
    fn: (() => {
      // the whip hangs ahead: the hand goes up past the ear with the thong after it, back over the shoulder, and comes
      // forward and stops, and the bend goes on down the thong to its end, where it cracks; then the arm lets it fall
      const hy = curve([[0, 1.02], [0.16, 1.12], [0.36, 1.72], [0.5, 1.84], [0.72, 1.74], [0.86, 1.72], [0.97, 1.68], [1.07, 1.44], [1.2, 1.34], [1.6, 1.2], [2.2, 1.02]]);
      const hz = curve([[0, 0.32], [0.16, 0.44], [0.36, 0.22], [0.5, -0.02], [0.72, -0.14], [0.86, -0.06], [0.97, 0.34], [1.07, 0.56], [1.2, 0.5], [1.6, 0.42], [2.2, 0.32]]);
      const hx = curve([[0, -0.28], [0.36, -0.34], [0.72, -0.35], [1.07, -0.2], [1.6, -0.24], [2.2, -0.28]]);
      // which way the handle points, degrees up from straight ahead: over the shoulder it lies back
      const rise = curve([[0, -8], [0.16, 30], [0.36, 96], [0.5, 138], [0.72, 162], [0.86, 150], [0.97, 80], [1.07, 14], [1.2, 6], [1.6, 0], [2.2, -8]]);
      const lean = curve([[0, 0], [0.42, -0.8], [0.76, -1], [1.03, 1], [1.45, 0.95], [1.9, -0.1], [2.2, 0]]);
      const step = smoothstep;
      return (p: Pose, t: number) => {
        const v = lean(t), f = clamp(v, 0, 1), b = clamp(-v, 0, 1), go = step(0.76, 1.0, t) * (1 - step(1.62, 1.94, t));
        p.hips(0, -0.035 - 0.05 * f - 0.02 * b, 0.12 * f - 0.05 * b - 0.1 * pulse(t, 1.5, 1.86, 1.88, 2.2), 3 + 5 * f - 3 * b, -14 - 14 * b + 24 * f, 0);
        p.spine(3 + 8 * f - 7 * b, -8 - 18 * b + 22 * f, 0);
        p.head(1 - 4 * f + 3 * b, 20 + 26 * b - 38 * f, 0);
        p.arm('R', { ...REST, shrug: 7 * pulse(t, 0.16, 0.42, 0.88, 1.12) });
        p.reach('R', { at: at('R', [hx(t), hy(t), hz(t)], p.size), space: 'world', point: 'grip', elbow: [lerp(0.7, 1, b), lerp(-1, -0.25, pulse(t, 0.16, 0.4, 0.88, 1.08)), -0.35] });
        const a = (rise(t) * Math.PI) / 180;
        p.grip('R', swung(unit([0.06, Math.sin(a), Math.cos(a)]), [1, 0, 0], 1));
        p.arm('L', mixArm(REST, { raise: -44, fwd: 26, elbow: 44, twist: -6 }, Math.max(b, 0.6 * f)));
        p.fingers('L', 0.45).fingers('R', 1);
        p.foot('L', { x: 0.1, z: 0.08 + 0.26 * go, y: 0.055 * (pulse(t, 0.74, 0.84, 0.86, 0.98) + pulse(t, 1.62, 1.74, 1.78, 1.94)), yaw: 6 });
        p.foot('R', { x: -0.12, z: -0.14, yaw: 34 - 8 * f, pitch: 26 * f });
      };
    })(),
  },

  Lead: {
    label: 'Lead a beast',
    group: 'Act',
    duration: 5,
    loop: true,
    body: 0,
    fn: (() => {
      // a rope in the right fist, a hand's breadth before the hip, with a beast at the end of it behind that shoulder: the arm a
      // little back and out, the trunk half turned to look round at it now and then. Over a gait, as a gesture, it is the arm alone
      const look = looks(5, [0.9, -46, 2], [2.1, -40, 4], [3.1, 6, 0]), weight = shifts(5, [0.8, 0.4], [2.6, 0.2]);
      return (p: Pose, _t: number, u: number) => {
        const a = 0.5 + 0.5 * breath(u, 1), b = sin(2 * u * TAU + 0.6);
        stand(p);
        p.hips(0.006, -0.032 - 0.003 * a, 0, 0, -4, 0);
        shiftWith(p, weight(u), 0.008);
        p.spine(1 + 0.5 * a, -4, 0);
        p.head(-1, -2, 0);
        p.arm('L', { ...REST, raise: -67 + 1.2 * a, elbow: 24 });
        p.arm('R', { raise: -60, swing: -6 + 1.5 * b, elbow: 44, twist: -8, shrug: 2 });
        p.fingers('R', 1);
        lookWith(p, look(u), 0.35, 0);
      };
    })(),
  },

  Sling: {
    label: 'Sling a stone',
    group: 'Ranged',
    duration: 3,
    loop: false,
    whirl: WHIRLS.Sling,
    fn: (() => {
      // the other arm out at the mark; the sling is swung up from the side and whirled over the head, faster and faster, the
      // hand going round a small ring; then a step, the arm goes through at the mark and one string is let slip
      const REL = ROPE_THROWS.stone, up = curve([[0, 0], [0.18, 0], [0.62, 1], [REL + 0.1, 1], [REL + 0.5, 0.2], [3, 0]]), mark = curve([[0, 0], [0.5, 0.9], [REL - 0.25, 1], [REL + 0.2, 0.1], [3, 0]]);
      const go = curve([[0, 0], [REL - 0.42, -0.6], [REL - 0.25, -0.5], [REL + 0.06, 1], [REL + 0.42, 0.95], [2.86, -0.1], [3, 0]]);
      return (p: Pose, t: number) => {
        const k = clamp(up(t), 0, 1), m = clamp(mark(t), 0, 1), g = go(t), f = clamp(g, 0, 1), b = clamp(-g, 0, 1), done = smoothstep(REL + 0.25, 2.8, t);
        const turn = whirlTurn(WHIRLS.Sling, Math.min(t, REL)) + AHEAD, r = 0.095 * k * (1 - smoothstep(REL - 0.02, REL + 0.08, t));
        p.hips(0.01 * cos(turn) * k, -0.045 - 0.05 * f, 0.13 * f - 0.04 * b - 0.1 * pulse(t, 2.46, 2.8, 2.82, 3), 2 + 5 * f, lerp(-24 * m, 16, f) * (1 - done), 0);
        p.spine(2 + 8 * f - 4 * b, lerp(-20 * m, 26, f) * (1 - done), 1.5 * sin(turn) * k);
        p.head(-6 * m + 2, lerp(40 * m, -34, f) * (1 - done), 0);
        // (left, up, ahead of the figure's place: a ring over the right shoulder, and the way through at the mark)
        const ring: V3 = [-0.2 - r * cos(turn), 1.86 + 0.02 * sin(turn), 0.06 + r * sin(turn)], low: V3 = [-0.33, 0.86, 0.1], out: V3 = [-0.02, 1.42, 0.62];
        const thru = smoothstep(REL - 0.05, REL + 0.14, t) * (1 - done);
        p.arm('R', { ...REST, shrug: 9 * k });
        p.reach('R', { at: at('R', mix3(mix3(low, ring, k), out, thru), p.size), space: 'world', point: 'grip', elbow: [lerp(0.7, 0.9, k), lerp(-1, -0.4, k), lerp(-0.4, -0.1, k)] });
        // the thumb's side leans out the way the stone is
        p.grip('R', { up: unit(mix3([-0.1, -0.35, 1], [-0.4 * cos(turn - AHEAD) * (1 - thru), lerp(0.8, 0.35, thru), 0.3 * sin(turn - AHEAD) + 0.1 + thru], k)), fwd: unit([0.2, -0.3, 1]), mix: 0.75 });
        p.arm('L', mixArm(REST, { raise: 2, fwd: 74, elbow: 12, twist: 0 }, m));
        p.fingers('L', lerp(0.45, 0.2, m)).fingers('R', lerp(1, 0.7, thru));
        p.foot('L', { x: 0.09, z: 0.1 + 0.3 * f, y: hopOver((t - REL + 0.26) / 0.26, 0.055) + hopOver((t - 2.6) / 0.24, 0.045), yaw: 10 });
        p.foot('R', { x: -0.12, z: -0.14, yaw: 42 - 10 * f, pitch: 34 * f });
      };
    })(),
  },

  Lasso: {
    label: 'Throw a lasso',
    group: 'Work',
    duration: 5.2,
    loop: false,
    whirl: WHIRLS.Lasso,
    fn: (() => {
      // the coil in the left hand at the belt, the line in the right: the noose is swung up and whirled flat over the head
      // till it stands open, thrown over a step with the arm going out after it, and left to settle; then both hands are on
      // the line, the heels in and the weight back on it, twice
      const REL = ROPE_THROWS.noose, up = curve([[0, 0], [0.2, 0], [0.75, 1], [REL + 0.05, 1], [REL + 0.45, 0.35], [3.5, 0], [5.2, 0]]);
      const go = curve([[0, 0], [REL - 0.4, -0.5], [REL - 0.22, -0.4], [REL + 0.1, 1], [REL + 0.5, 0.9], [3.6, 0], [5.2, 0]]);
      const pull = curve([[0, 0], [3.35, 0], [3.75, 1], [4.05, 0.7], [4.35, 1.08], [4.7, 1], [4.98, 0.7], [5.2, 0]]);
      return (p: Pose, t: number) => {
        const k = clamp(up(t), 0, 1), g = go(t), f = clamp(g, 0, 1), b = clamp(-g, 0, 1), h = clamp(pull(t), 0, 1.1), on = smoothstep(3.1, 3.5, t) * (1 - smoothstep(4.75, 5.15, t));
        const turn = whirlTurn(WHIRLS.Lasso, Math.min(t, REL)) + AHEAD, r = 0.12 * k * (1 - smoothstep(REL - 0.05, REL + 0.08, t));
        p.hips(0.014 * cos(turn) * k, -0.05 - 0.05 * f - 0.09 * h, 0.12 * f - 0.05 * b - 0.17 * h, 2 + 5 * f - 9 * h, -10 * k * (1 - f) + 8 * f, 0);
        p.spine(2 + 7 * f - 4 * b - 7 * h, -12 * k * (1 - f) + 20 * f, 2 * sin(turn) * k);
        p.head(-5 * k + 8 * h, 16 * k * (1 - f) - 22 * f, 0);
        const ring: V3 = [-0.17 - r * cos(turn), 1.88 + 0.025 * sin(turn), 0.04 + r * sin(turn)], low: V3 = [-0.3, 1.0, 0.2], out: V3 = [-0.06, 1.5, 0.6], line: V3 = [-0.02, 1.06 + 0.05 * h, 0.44 - 0.12 * h];
        const thru = smoothstep(REL - 0.08, REL + 0.12, t);
        p.arm('R', { ...REST, shrug: 9 * k });
        p.reach('R', { at: at('R', mix3(mix3(low, mix3(ring, out, thru), k), line, on), p.size), space: 'world', point: 'grip', elbow: [0.8, lerp(-1, -0.4, k * (1 - on)), -0.3] });
        p.grip('R', { up: unit(mix3(mix3([0.1, 0.2, 1], [-0.35 * cos(turn - AHEAD) * (1 - thru), lerp(0.7, 0.2, thru), 0.3 * sin(turn - AHEAD) + 0.3 + thru], k), [0.25, 0.1, 1], on)), fwd: unit(mix3([-0.3, -0.7, 0.4], [0, -1, 0.35], Math.max(k, on))), mix: 0.8 });
        const coil: V3 = [0.17, 1.03, 0.27], held: V3 = [0.13, 1.0 + 0.03 * h, 0.27 - 0.08 * h];
        p.arm('L', { ...REST, shrug: 3 });
        p.reach('L', { at: at('L', mix3(coil, held, on), p.size), space: 'world', point: 'grip', elbow: [0.7, -0.9, -0.3] });
        p.grip('L', { up: unit([-0.5, 0.15, 1]), fwd: [0, -1, 0], lead: 'fwd', mix: 0.85 });
        p.fingers('L', 1).fingers('R', lerp(1, 0.25, pulse(t, REL - 0.03, REL + 0.05, 3.2, 3.5)));
        const back = smoothstep(3.2, 3.5, t);
        p.foot('L', { x: 0.1, z: 0.19 + 0.2 * f * (1 - back), y: hopOver((t - REL + 0.24) / 0.27, 0.055) + hopOver((t - 3.2) / 0.3, 0.04), yaw: 8 });
        p.foot('R', { x: -0.12, z: -0.15, yaw: 38 - 8 * f, pitch: 30 * f * (1 - back) });
      };
    })(),
  },

  ThrowHook: {
    label: 'Throw a grappling hook',
    group: 'Act',
    duration: 5,
    loop: false,
    whirl: WHIRLS.ThrowHook,
    fn: (() => {
      // the coil in the left hand, the iron a metre down the line from the right: it is let swing beside the leg, goes round
      // twice, and is sent up ahead as the arm comes up under it; the eyes go after it, and the line is tried with the weight
      const REL = ROPE_THROWS.hook, on = (t: number) => smoothstep(3.3, 3.75, t) * (1 - smoothstep(4.55, 4.95, t));
      const go = curve([[0, 0], [REL - 0.35, -0.7], [REL - 0.1, 0.2], [REL + 0.12, 1], [REL + 0.7, 0.7], [3.5, 0], [5, 0]]);
      const tug = curve([[0, 0], [3.7, 0], [3.95, 1], [4.15, 0.45], [4.35, 1], [4.7, 0], [5, 0]]);
      return (p: Pose, t: number) => {
        const g = go(t), f = clamp(g, 0, 1), b = clamp(-g, 0, 1), h = clamp(tug(t), 0, 1), o = on(t);
        // round beside the leg: back and down, forward and up (0: at its lowest, on its way ahead)
        const turn = whirlTurn(WHIRLS.ThrowHook, Math.min(t, REL)) + 0.5, sway = -0.07 * smoothstep(0, 0.4, t), k = smoothstep(0.4, 0.8, t) * (1 - smoothstep(REL - 0.12, REL, t));
        p.hips(0.02, -0.055 - 0.04 * b + 0.02 * f - 0.09 * h * o, 0.07 * f - 0.03 * b - 0.1 * h * o, 4 - 3 * f - 5 * h * o, -14 * (1 - f) * (1 - o) + 6 * f, 0);
        p.spine(6 - 14 * f + 2 * b - 4 * h * o, -10 * (1 - f) * (1 - o) + 8 * f, 0);
        p.head(4 - 26 * f * (1 - o) - 24 * o, 18 * (1 - f) * (1 - o) - 8 * f, 0);
        const side: V3 = [-0.36, 1.06, 0.2 + sway], round: V3 = [-0.4, 1.14 - 0.1 * cos(turn), 0.22 + 0.11 * sin(turn)], out: V3 = [-0.16, 1.92, 0.42], line: V3 = [-0.05, 1.62 - 0.22 * h, 0.4];
        const thru = smoothstep(REL - 0.16, REL + 0.1, t);
        p.arm('R', { ...REST, shrug: 8 * thru * (1 - o) + 4 * o });
        p.reach('R', { at: at('R', mix3(mix3(mix3(side, round, k), out, thru), line, smoothstep(2.9, 3.6, t) * (1 - smoothstep(4.55, 4.98, t))), p.size), space: 'world', point: 'grip', elbow: [0.8, -1, -0.4] });
        p.grip('R', { up: unit(mix3(mix3([0, -0.3, 1], [0, -0.5 * cos(turn), 0.7 + 0.5 * sin(turn)], k), [0, 1, 0.6], Math.max(thru * (1 - smoothstep(4.5, 4.95, t)), o))), fwd: unit([0.15, -0.6, 0.5]), mix: 0.7 });
        const coil: V3 = [0.2, 1.0, 0.24], held: V3 = [0.06, 1.38 - 0.2 * h, 0.36];
        p.arm('L', { ...REST, shrug: 3 });
        p.reach('L', { at: at('L', mix3(coil, held, o), p.size), space: 'world', point: 'grip', elbow: [0.8, -0.9, -0.3] });
        p.grip('L', { up: unit(mix3([-0.4, 0.15, 1], [0, 0.6, 0.8], o)), fwd: [0, -1, 0], lead: 'fwd', mix: 0.8 });
        p.fingers('L', 1).fingers('R', lerp(1, 0.2, pulse(t, REL - 0.03, REL + 0.05, 3.1, 3.5)));
        p.foot('L', { x: 0.11, z: 0.2, yaw: 10 });
        p.foot('R', { x: -0.12, z: -0.16, yaw: 34, pitch: 22 * f * (1 - o) });
      };
    })(),
  },

  Hose: {
    label: 'Play a fire hose',
    group: 'Work',
    duration: 4,
    loop: true,
    fn: (p: Pose, _t: number, u: number) => {
      // both hands on a branch that pushes back: the rear fist at the hip, the other on the nozzle ahead, the trunk leant into
      // it over a long stance; the hips turn it slowly from side to side, and it shakes as the water goes through it
      const hip = sin(u * TAU), aim = (15 * Math.PI) / 180 * sin(u * TAU - 0.4), tr = 0.003 * sin(u * TAU * 23) + 0.002 * sin(u * TAU * 37), b = sin(2 * u * TAU + 0.4);
      p.hips(-0.01, -0.135 - 0.004 * b, 0.05, 13, -20 + 7 * hip, 0);
      p.spine(9 + b, -4 + 5 * sin(u * TAU - 0.25), 0);
      p.head(-13, 21 - 5 * hip + 8 * sin(u * TAU - 0.7), 0);
      const d = unit([sin(aim), 0.13, cos(aim)]), rear: V3 = [-0.16 + 0.05 * sin(aim), 0.98 + tr, 0.17 - tr], lead: V3 = [rear[0] + d[0] * 0.27, rear[1] + d[1] * 0.27, rear[2] + d[2] * 0.27];
      p.arm('R', { ...REST, shrug: 4 });
      p.arm('L', { ...REST, shrug: 4 });
      p.reach('R', { at: at('R', rear, 1), space: 'world', point: 'grip', elbow: [0.6, -0.3, -1] });
      p.grip('R', { up: d, fwd: unit([-0.35, -0.8, 0.2]), mix: 1 });
      p.reach('L', { at: at('L', lead, 1), space: 'world', point: 'grip', elbow: [0.7, -0.8, -0.2] });
      p.grip('L', { up: d, fwd: unit([0.5, -0.8, 0.1]), mix: 0.6 });
      p.fingers('R', 1).fingers('L', 0.8);
      p.foot('L', { x: 0.1, z: 0.34, yaw: 6 });
      p.foot('R', { x: -0.13, z: -0.34, yaw: 42, pitch: 14 });
    },
  },

  CastNet: {
    label: 'Cast a net',
    group: 'Work',
    duration: 3,
    loop: false,
    fn: (() => {
      // the net hangs from the right fist, a fold of its rim in the left hand: the body winds up away from the water with the
      // net swinging out behind, comes round all of a piece with both arms long, and lets it go turning; then the hand line is drawn in
      const REL = ROPE_THROWS.net, wind = curve([[0, 0], [0.25, 0.12], [0.8, -1], [0.95, -1.02], [REL, 0.5], [REL + 0.2, 1], [1.95, 0.8], [2.6, 0], [3, 0]]);
      const level = curve([[0, 0], [0.5, 0.2], [0.9, 0.55], [REL, 1], [1.8, 0.8], [2.5, 0], [3, 0]]);
      return (p: Pose, t: number) => {
        const w = wind(t), b = clamp(-w, 0, 1), f = clamp(w, 0, 1), l = clamp(level(t), 0, 1), rest = smoothstep(2.3, 2.95, t);
        p.hips(0.03 * w, -0.06 - 0.09 * b - 0.03 * f, 0.1 * f - 0.05 * b, 4 + 4 * f, 34 * w, 0);
        p.spine(6 + 4 * b, 36 * w, 0);
        p.head(2, -44 * w * (b ? 0.8 : 0.7), 0);
        // (the arms go with the trunk: where the fists are from it)
        const near: V3 = [-0.2, 0.98, 0.3], a = (w * 78 * Math.PI) / 180;
        const far: V3 = [0.62 * sin(a) - 0.05 * cos(a), lerp(0.98, 1.36, l), 0.62 * cos(a)], reach = clamp(Math.max(b, f, l * 0.8), 0, 1);
        const R = mix3(near, far, reach * (1 - rest));
        p.arm('R', { ...REST, shrug: 5 * l });
        p.reach('R', { at: at('R', R, p.size), space: 'world', point: 'grip', elbow: [0.6, -0.9, -0.2] });
        p.grip('R', { fwd: unit(mix3([0, -1, 0], [sin(a), -0.6, cos(a)], reach * (1 - rest))), up: unit([cos(a) * 0.8, 0.1, -sin(a) * 0.4 + 0.5]), lead: 'fwd', mix: 0.8 });
        const L: V3 = [R[0] + 0.24 * cos(a) + 0.03, R[1] - 0.12, R[2] - 0.2 * sin(a)];
        const hold = smoothstep(0.1, 0.45, t) * (1 - smoothstep(2.2, 2.8, t));
        p.arm('L', mixArm({ ...REST, shrug: 0 }, { raise: -30, fwd: 40, elbow: 40 }, hold));
        p.reach('L', { at: at('L', mix3([0.3, 0.86, 0.08], L, hold), p.size), space: 'world', point: 'grip', elbow: [0.8, -0.8, -0.2] });
        p.fingers('R', lerp(1, 0.55, pulse(t, REL - 0.02, REL + 0.05, 2, 2.4))).fingers('L', lerp(0.45, lerp(0.95, 0.15, smoothstep(REL - 0.03, REL + 0.05, t)), hold));
        p.foot('L', { x: 0.13, z: 0.22, yaw: 12 });
        p.foot('R', { x: -0.14, z: -0.16, yaw: 38 - 10 * f, pitch: 26 * f });
      };
    })(),
  },
};
