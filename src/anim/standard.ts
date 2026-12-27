import { clamp, lerp, smoothstep } from '../core/math';
import { BANNER } from '../props/quest';
import { at, unit } from './chores';
import type { ClipDef, ClipMark, ClipPlace } from './gait';
import { breath, looks, lookWith, shifts, shiftWith } from './living';
import { curve, Pose } from './pose';
import { mix3, pulse, REST, stand, stepped, type V3 } from './story';

/**
 * A banner that marks a place: borne on the shoulder, driven into the ground, left standing there and taken up again. The right
 * fist has it where it is made to be held, all the time that a hand has it; the left one helps from above. And one knee to the ground
 * with the weapon kept in the hand.
 */

/** Where it stands before whoever set it, and how high the fist is on it then (metres at 1.75 m). */
const HOLE: V3 = [-0.15, 0, 0.53], STOOD = BANNER.foot - BANNER.in, OTHER = 0.29;
/** The moments: the point goes in, it is home, the two hands leave it; and taking it up: both hands on it, out of the ground, on the shoulder. */
export const STANDARD = { set: { in: 1.0, home: 1.4, right: 1.62, left: 1.86, all: 3.0 }, take: { left: 0.42, right: 0.56, out: 1.12, laid: 1.95, all: 2.6 } };
const S = STANDARD.set, T = STANDARD.take;

/** The pole as it lies on the right shoulder: the way it goes up, back over it, and the way the knuckles face. */
const LAID: { up: V3; fwd: V3 } = { up: [-0.1, 0.94, -0.33], fwd: [0, 0.33, 0.94] };
/** The right fist with the pole at its shoulder, `k` how much; on the way to it or from it the hands are laid over that (`holds`). */
function shouldered(p: Pose, k = 1): void {
  p.arm('R', { ...REST, shrug: 4 * k });
  p.reach('R', { at: [0.19, -0.17, 0.225], space: 'body', point: 'grip', elbow: [0.9, -0.8, -0.6], mix: k });
}
/** Both hands on the pole where that is told in the world: `g` the right fist, `up` along it, `r` and `l` how much each has of it, `off` how far each has drawn back from it. */
function holds(p: Pose, g: V3, up: V3, r: number, l: number, offR = 0, offL = 0): void {
  const K = p.size, h: V3 = [g[0] + up[0] * OTHER, g[1] + up[1] * OTHER, g[2] + up[2] * OTHER];
  p.reachOver('R', { at: at('R', [g[0] - 0.07 * offR, g[1], g[2] - 0.12 * offR], K), space: 'world', point: 'grip', elbow: [0.9, -0.7, -0.4], mix: r });
  p.reachOver('L', { at: at('L', [h[0] + 0.07 * offL, h[1], h[2] - 0.12 * offL], K), space: 'world', point: 'grip', elbow: [0.9, -0.8, -0.1], mix: l });
}
/** Borne at the shoulder, waiting: `b` the breath. */
function bears(p: Pose, b = 0): void {
  stand(p);
  p.spine(1 - 1.2 * b, 0, 2);
  p.head(-2 + 0.6 * b, 4, 0);
  shouldered(p);
  p.grip('R', LAID).fingers('R', 1);
}
const upright = (k: number, lean = 0): { up: V3; fwd: V3 } => ({ up: unit(mix3([0, 1, lean], LAID.up, k)), fwd: unit(mix3([0, -lean, 1], LAID.fwd, k)) });
/** The left foot set out ahead and taken back; the weight goes onto the right one for both. */
function strides(p: Pose, t: number, out: [number, number], back: [number, number], heel: number): void {
  const [o, ho] = stepped(t, ...out, 0.04), [b, hb] = stepped(t, ...back, 0.04), over = pulse(t, out[0] - 0.12, out[0] + 0.06, out[1] - 0.1, out[1] + 0.1) + pulse(t, back[0] - 0.2, back[0], back[1] - 0.06, back[1] + 0.2);
  p.hipsOffset.x -= 0.1 * over;
  p.foot('L', { x: 0.08, y: ho + hb, z: 0.05 + 0.27 * (o - b), yaw: 12 });
  p.foot('R', { x: -0.08, z: -0.06, yaw: 20, pitch: heel });
}

/** Down on the right knee, `t` of 0.8 s: the left foot a step ahead, the right one back, and the knee comes down beside it; the weapon's point goes down with it, and the head stays up. */
const DOWN = 0.8;
function kneels(p: Pose, t: number, b = 0): void {
  const [l, hl] = stepped(t, 0.02, 0.24, 0.035), [r, hr] = stepped(t, 0.24, 0.54, 0.05), k = smoothstep(0.16, 0.74, t), low = curve([[0, -0.03], [0.16, -0.05], [0.4, -0.22], [0.66, -0.5], [0.72, -0.518], [DOWN, -0.515]])(t);
  const arm = smoothstep(0.1, 0.7, t);
  p.hips(-0.03 * pulse(t, 0, 0.08, 0.18, 0.3) + 0.03 * pulse(t, 0.2, 0.3, 0.45, 0.6) - 0.01 * k, low - 0.003 * b, -0.2 * smoothstep(0.2, 0.7, t), 2 + 2 * k + 8 * pulse(t, 0.1, 0.35, 0.5, 0.8), 0, 0);
  p.spine(2 + 3 * k + 9 * pulse(t, 0.1, 0.4, 0.55, 0.8) - 1.6 * b, -4 * k, 0);
  p.head(-7 * k - 9 * pulse(t, 0.1, 0.4, 0.55, 0.8) + 0.7 * b, 4 * k, 0);
  p.arm('L', { ...REST, wrist: [-35 * arm, 0, 0], shrug: 1.5 * b });
  p.reach('L', { at: [0.1, 0.05, 0.33], space: 'hips', elbow: [0.9, -0.6, -0.2], mix: smoothstep(0.35, 0.76, t) });
  p.arm('R', { ...REST, shrug: 2 * arm + 1.5 * b });
  p.reach('R', { at: [0.19, -0.4, 0.05], space: 'body', point: 'grip', elbow: [0.6, -0.6, -1], mix: arm });
  p.grip('R', { up: unit([-0.12, -0.44, 0.9]), fwd: unit([0, -0.9, -0.44]), mix: arm });
  p.fingers('L', lerp(0.45, 0.4, k)).fingers('R', 1);
  p.foot('L', { x: lerp(0.075, 0.03, l), y: hl, z: 0.03 + 0.24 * l, yaw: lerp(16, 6, l) });
  p.foot('R', { x: lerp(-0.075, -0.03, r), y: hr, z: -0.02 - 0.83 * r, pitch: 75 * smoothstep(0.24, 0.6, t), yaw: lerp(18, 4, r) });
}

export const STANDARDS: Record<string, ClipDef> = {
  BannerShoulder: {
    label: 'Bear a banner on the shoulder', group: 'Act', duration: 6, loop: true,
    fn: (() => {
      const look = looks(6, [1.2, 14, 0], [3.2, -8, 2], [5.0, 0, 0]), weight = shifts(6, [1.8, 0.4], [4.4, -0.3]);
      return (p: Pose, _t: number, u: number) => {
        bears(p, breath(u, 2) - breath(0, 2));
        shiftWith(p, weight(u));
        lookWith(p, look(u), 0.15, 0);
      };
    })(),
  },
  BannerSet: {
    label: 'Set a banner in the ground', group: 'Act', duration: S.all, loop: false, body: 0, sized: true,
    fn: (() => {
      // off the shoulder and up in both fists, down into the ground with the whole body over it, leant on until it stands; the hands
      // leave it one after the other, and the eyes go up to the cloth
      const high = curve([[0, 1.0], [0.45, 1.03], [0.72, 1.12], [0.8, 1.11], [S.in, BANNER.foot - 0.06], [1.12, BANNER.foot - 0.09], [S.home, STOOD], [S.all, STOOD]]);
      const sinks = curve([[0, -0.03], [0.45, -0.03], [0.74, -0.015], [S.in, -0.2], [S.home, -0.33], [1.8, -0.31], [2.45, -0.045], [2.7, -0.03], [S.all, -0.03]]);
      const leans = curve([[0, 0], [0.45, 0.1], [0.74, -0.3], [S.in, 0.7], [S.home, 1], [1.8, 0.95], [2.45, 0.08], [S.all, 0]]);
      return (p: Pose, t: number) => {
        const lay = 1 - smoothstep(0.02, 0.5, t), r = smoothstep(0.02, 0.4, t), offR = smoothstep(S.right, S.right + 0.4, t), offL = smoothstep(S.left, S.left + 0.4, t), k = leans(t), low = Math.max(0, k), eyes = pulse(t, 2.05, 2.55, 2.75, 3.0);
        const g = mix3([HOLE[0], 0, HOLE[2]], [-0.235, 0, 0.27], lay);
        // (up before the breast and no higher than whoever does it reaches, and out ahead on the way down)
        const raise = pulse(t, 0.2, 0.7, 0.8, S.in);
        g[1] = high(t) - 0.5 * raise * Math.max(0, 1 - p.size), g[2] -= 0.13 * raise;
        bears(p);
        p.hips(0, sinks(t), 0.09 * low - 0.07 * pulse(t, 0.02, 0.2, 0.32, 0.5) + 0.1 * pulse(t, 0.4, 0.68, 0.8, 1), 2 + 26 * k, 0, 0);
        p.spine(lerp(1, 2, 1 - lay) + 25 * k, 0, 2 * lay + 7 * low);
        p.head(-2 * lay - 6 * low - 16 * eyes, 4 * lay + 10 * low, 5 * low);
        strides(p, t, [0.12, 0.42], [2.08, 2.42], 22 * low);
        p.grip('R', { ...upright(lay), mix: 1 - smoothstep(S.right, S.right + 0.08, t) }).grip('L', { up: upright(lay).up, fwd: [-0.45, 0, 0.9], mix: smoothstep(0.1, 0.4, t) * (1 - smoothstep(0, 0.2, offL)) });
        // (once it has let go the arm is a hanging one again, not the one that bears)
        if (t > S.right) p.arm('R', REST), p.reach('R', { at: [0.19, -0.2, 0.235], space: 'body', mix: 0 });
        holds(p, g, upright(lay).up, r * (1 - offR), smoothstep(0.12, 0.45, t) * (1 - offL), offR, offL);
        p.fingers('R', lerp(1, 0.45, smoothstep(S.right - 0.04, S.right + 0.14, t))).fingers('L', lerp(lerp(0.45, 1, smoothstep(0.34, 0.46, t)), 0.45, smoothstep(S.left - 0.04, S.left + 0.14, t)));
      };
    })(),
  },
  BannerTake: {
    label: 'Take up a banner', group: 'Act', duration: T.all, loop: false, body: 0, sized: true,
    fn: (() => {
      // both hands to the pole, a pull that rocks it loose, out of the ground with the legs, and over to the shoulder
      const high = curve([[0, STOOD], [0.74, STOOD], [0.92, STOOD + 0.05], [T.out, BANNER.foot + 0.02], [1.4, 0.98], [1.7, 1.05], [T.laid, 1.0], [T.all, 1.0]]);
      const sinks = curve([[0, -0.03], [0.5, -0.29], [0.74, -0.33], [0.92, -0.28], [T.out, -0.17], [1.42, -0.03], [T.laid, -0.04], [2.2, -0.03], [T.all, -0.03]]);
      const leans = curve([[0, 0], [0.5, 0.95], [0.74, 1], [0.92, 0.78], [T.out, 0.4], [1.42, -0.12], [T.laid, 0.05], [2.2, 0], [T.all, 0]]);
      return (p: Pose, t: number) => {
        const lay = smoothstep(1.4, T.laid, t), k = leans(t), low = Math.max(0, k), rock = 0.05 * Math.sin((clamp((t - 0.62) / 0.5, 0, 1)) * 2 * Math.PI), pole = upright(lay, rock), own = smoothstep(1.7, T.laid + 0.1, t);
        const g = mix3([HOLE[0], 0, HOLE[2]], [-0.235, 0, 0.27], smoothstep(T.out, T.laid, t));
        const raise = pulse(t, T.out, 1.36, 1.5, T.laid);
        g[1] = high(t) - 0.5 * raise * Math.max(0, 1 - p.size), g[2] -= 0.1 * raise;
        bears(p);
        p.hips(0, sinks(t), 0.09 * low + 0.04 * pulse(t, 1.0, 1.15, 1.2, 1.4), 2 + 26 * k, 0, 0);
        p.spine(lerp(2, 1, lay) + 25 * k, 0, 2 * lay + 7 * low);
        p.head(-2 * lay - 6 * low, 4 * lay + 10 * low, 5 * low);
        strides(p, t, [0.06, 0.36], [1.42, 1.74], 22 * low);
        const onR = smoothstep(0.12, T.right, t), onL = smoothstep(0.04, T.left, t), offL = smoothstep(1.66, T.laid + 0.05, t);
        shouldered(p, own);
        p.grip('R', { ...pole, mix: smoothstep(0.3, T.right, t) }).grip('L', { up: pole.up, fwd: [-0.45, 0, 0.9], mix: smoothstep(0.16, T.left, t) * (1 - smoothstep(0, 0.2, offL)) });
        holds(p, g, pole.up, onR * (1 - own), onL * (1 - offL), 1 - onR, Math.max(1 - onL, offL));
        p.fingers('R', lerp(0.35, 1, smoothstep(T.right - 0.08, T.right + 0.04, t))).fingers('L', lerp(lerp(0.35, 1, smoothstep(T.left - 0.08, T.left + 0.04, t)), 0.45, smoothstep(1.64, 1.8, t)));
      };
    })(),
  },

  KneelArmedReady: { label: 'Kneel with a weapon in hand: down', group: 'Fight', duration: DOWN, loop: false, holds: true, body: 0, fn: (p, t) => kneels(p, t) },
  KneelArmedHold: {
    label: 'Kneel with a weapon in hand', group: 'Fight', duration: 6, loop: true, body: 0,
    fn: (() => {
      const look = looks(6, [1.6, 8, 2], [3.6, -7, 0], [5.2, 0, 0]);
      return (p: Pose, _t: number, u: number) => { kneels(p, DOWN, breath(u, 2) - breath(0, 2)), lookWith(p, look(u), 0.15, 0); };
    })(),
  },
  KneelArmedEnd: { label: 'Kneel with a weapon in hand: up', group: 'Fight', duration: DOWN, loop: false, body: 0, fn: (p, t) => kneels(p, DOWN - t) },
};

const m = (kind: ClipMark['kind'], bone: ClipMark['bone'], ...t: number[]): ClipMark[] => t.map((x) => ({ t: x, kind, bone }));
export const STANDARD_MARKS: Record<string, ClipMark[]> = {
  BannerSet: [...m('step', 'LeftFoot', 0.42), ...m('reach', 'LeftHand', 0.45), ...m('strike', 'RightHand', S.in), ...m('release', 'RightHand', S.right), ...m('release', 'LeftHand', S.left), ...m('step', 'LeftFoot', 2.42)],
  BannerTake: [...m('step', 'LeftFoot', 0.36), ...m('reach', 'LeftHand', T.left), ...m('reach', 'RightHand', T.right), ...m('step', 'LeftFoot', 1.74), ...m('release', 'LeftHand', 1.7)].sort((a, b) => a.t - b.t),
  KneelArmedReady: [...m('step', 'LeftFoot', 0.24), ...m('step', 'RightFoot', 0.54)],
  KneelArmedEnd: [...m('step', 'RightFoot', 0.56), ...m('step', 'LeftFoot', 0.78)],
};
const stood: ClipPlace = { thing: 'ground: the banner stands here, 20 cm of its pole in it, where the fist has it 0.5 m up, its cloth to whoever goes on past it', at: [HOLE[0], STOOD, HOLE[2]], up: [0, 1, 0], fwd: [0, 0, 1], prop: 'banner' };
export const STANDARD_PLACES: Record<string, ClipPlace[]> = { BannerSet: [stood], BannerTake: [stood] };
