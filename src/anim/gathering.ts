import { lerp, smoothstep, TAU } from '../core/math';
import { at, unit } from './chores';
import type { ClipDef, ClipMark, ClipPlace } from './gait';
import { mixPose } from './handle';
import { footMix } from './moves';
import { curve, type Pose } from './pose';
import { SOCIAL } from './social';
import { knelt } from './spells';
import { mix3, pulse, REST, stand, stepped, type V3 } from './story';

/**
 * Wood, ore, herbs and hides. The strokes of `Chop`, `Mine` and `Gather` go round and round: here is the way into each from
 * standing and the way out of it, short enough for a game that fills two or three seconds with work and breaks it off when it
 * likes. And an animal that lies there is skinned, on both knees.
 */

/** How long the way into a stroke is, and the way out of it. */
export const INTO = 0.6, OUT = 0.6;
/** When a foot leaves and when it is down, and how high it is lifted between (leg lengths). */
type Step = [from: number, to: number, high: number];
const L_IN: Step = [0.07, 0.27, 0.045], R_IN: Step = [0.34, 0.54, 0.045], R_OUT: Step = [0.07, 0.27, 0.045], L_OUT: Step = [0.34, 0.54, 0.045];
/** Between standing and the stroke `name` as it begins: `k` how far the body is, `l` and `r` when each foot goes; `out` the other way round. */
function between(p: Pose, name: string, t: number, k: number, l: Step, r: Step, out = false): void {
  stand(p);
  const feet = { L: { ...p.footL }, R: { ...p.footR } };
  const o = mixPose(p, (q) => SOCIAL[name].fn(q, 0, 0), k), ends = { L: { ...o.footL }, R: { ...o.footR } };
  for (const [side, s] of [['L', l], ['R', r]] as const) {
    const [a, y] = stepped(t, ...s), f = footMix(feet[side], ends[side], out ? 1 - a : a);
    p.foot(side, { ...f, y: f.y! + y });
  }
  // (the weight is on the other foot while one goes)
  const [onL, onR] = [r, l].map(([from, to]) => pulse(t, from - 0.13, from + 0.08, to - 0.08, to + 0.13));
  p.hipsOffset.x += 0.12 * onL - 0.08 * onR;
  p.hipsOffset.z += 0.02 * onL;
}

// ---- a hide -----------------------------------------------------------------------------------------------------------------

/** Where the hide comes away from an animal that lies there: metres to the left, up and ahead of whoever kneels. */
export const HIDE: V3 = [0, 0.24, 0.52];
/** Three cuts to a round, each as the hide is drawn off a little further; then a new hold of it. */
const ROUND = 3.2, CUTS = [0.62, 1.32, 2.02], S = { lets: 2.3, has: 2.86 };
/** The knife's way: laid in ahead and to the left, drawn along under the hide to the right, and back above it. */
const stroke = (t: number): number => CUTS.reduce((s, c) => s + pulse(t, c - 0.2, c + 0.06, c + 0.16, c + 0.48), 0);
const into = (t: number): number => CUTS.reduce((s, c) => s + pulse(t, c - 0.3, c - 0.14, c + 0.1, c + 0.24), 0);
/** How far the hide is drawn off: with every cut, and let down to be taken hold of lower. */
const drawn = curve([[0, 0], [0.5, 0.06], [0.86, 0.36], [1.2, 0.4], [1.56, 0.68], [1.9, 0.72], [2.24, 1], [S.lets, 1], [2.62, 0.35], [S.has, 0], [ROUND, 0]]);
/** Over it on both knees: `kneel` how far down, `lean` how far over it, `on` the hands at it, `t` in the round. */
function skins(p: Pose, kneel: number, lean: number, on: number, t: number): void {
  const K = p.size, c = stroke(t), i = into(t), d = drawn(t), open = pulse(t, S.lets - 0.06, S.lets + 0.08, S.has - 0.12, S.has), slow = Math.sin((TAU * t) / ROUND);
  p.hips(-0.012 * d * on, lerp(-0.03, -0.5, kneel) + 0.006 * d * on, 0.02 * kneel - 0.015 * lean - 0.012 * d * on, 2 + 8 * kneel + 17 * lean - 2 * d * on, 3 * d * on, 0);
  p.spine(10 * kneel + 17 * lean + (3 * i - 4 * d + slow) * on, (7 * d - 6 * c) * on, -2 * d * on);
  p.head(14 * kneel - 3 * lean + 2 * d * on, (4 * c - 5 * d) * on, 4 * on);
  p.arm('L', { ...REST, swing: -5 + 40 * kneel, shrug: 5 * d * on }).arm('R', { ...REST, swing: -5 + 40 * kneel });
  // the left hand has the edge of the hide and draws it up and towards the breast, off what the knife frees
  const hold: V3 = mix3([HIDE[0] + 0.13, HIDE[1] + 0.05, HIDE[2] + 0.02], [HIDE[0] + 0.2, HIDE[1] + 0.27, HIDE[2] - 0.17], d);
  p.reach('L', { at: at('L', [hold[0], hold[1] + 0.05 * open, hold[2]], K), space: 'world', point: 'grip', elbow: [1, -0.2, -0.3], roll: -60, mix: on });
  const y = HIDE[1] + 0.055 - 0.05 * i + 0.035 * d;
  p.reach('R', { at: at('R', mix3([HIDE[0] - 0.02, y, HIDE[2] - 0.02], [HIDE[0] - 0.17, y - 0.015, HIDE[2] - 0.12], c), K), space: 'world', point: 'grip', elbow: [1, -0.4, -0.4], roll: -30, mix: on });
  p.grip('R', { up: unit(mix3([0.55, -0.2, 0.8], [0.8, -0.16, 0.56], c)), fwd: unit([0.35, -0.86, -0.36]), mix: on });
  p.fingers('R', lerp(0.8, 1, on)).fingers('L', lerp(0.45, lerp(0.95, 0.35, open), on));
}

/** The knees put down in turn: when each foot goes; and up again over the right one, set out ahead. */
const DOWN = 1.15, UP = 1.55;

export const GATHERING: Record<string, ClipDef> = (() => {
  const work = (label: string, duration: number, more: Partial<ClipDef>, fn: ClipDef['fn']): ClipDef => ({ label, group: 'Work', duration, loop: false, ...more, fn });
  const swung = curve([[0, 0], [0.12, -0.05], [0.48, 0.94], [INTO, 1]]), rests = curve([[0, 1], [0.1, 0.94], [0.44, 0.05], [0.52, -0.01], [OUT, 0]]);
  const kneels = (t: number, time: number): number => smoothstep(0.02, time, t);
  const steps = { in: { l: [0.03, 0.29, 0.05] as Step, r: [0.29, 0.53, 0.05] as Step }, out: { l: [0.31, 0.57, 0.05] as Step, r: [0.05, 0.31, 0.05] as Step } };
  return {
    ChopReady: work('Chop: the axe lifted to it', INTO, { holds: true }, (p, t) => between(p, 'Chop', t, swung(t), L_IN, R_IN)),
    ChopEnd: work('Chop: the axe let down', OUT, {}, (p, t) => between(p, 'Chop', t, rests(t), L_OUT, R_OUT, true)),
    MineReady: work('Mine: the pick lifted to it', INTO, { holds: true }, (p, t) => between(p, 'Mine', t, swung(t), L_IN, R_IN)),
    MineEnd: work('Mine: the pick let down', OUT, {}, (p, t) => between(p, 'Mine', t, rests(t), L_OUT, R_OUT, true)),
    GatherReady: work('Gather: down on a knee', 0.6, { holds: true }, (p, t) => between(p, 'Gather', t, kneels(t, 0.6), steps.in.l, steps.in.r)),
    GatherEnd: work('Gather: up again', 0.6, {}, (p, t) => between(p, 'Gather', t, 1 - kneels(t, 0.58), steps.out.l, steps.out.r, true)),
    SkinReady: work('Skin an animal: down beside it', DOWN, { holds: true }, (p, t) => {
      const r = smoothstep(0.06, 0.36, t), l = smoothstep(0.32, 0.6, t);
      skins(p, smoothstep(0.06, 0.7, t), smoothstep(0.4, 1.08, t), smoothstep(0.5, 1.1, t), 0);
      p.hipsOffset.x += 0.05 * pulse(t, 0.04, 0.2, 0.28, 0.46);
      knelt(p, r, l, pulse(t, 0.06, 0.18, 0.24, 0.36), pulse(t, 0.32, 0.44, 0.48, 0.6));
    }),
    Skin: work('Skin an animal', ROUND, { loop: true }, (p, t) => { skins(p, 1, 1, 1, t), knelt(p, 1, 1); }),
    SkinEnd: work('Skin an animal: up again', UP, {}, (p, t) => {
      const r = 1 - smoothstep(0.3, 0.6, t), l = 1 - smoothstep(0.86, 1.16, t), on = smoothstep(0.3, 0.6, t) * (1 - smoothstep(1.22, 1.42, t));
      skins(p, 1 - smoothstep(0.54, 1.18, t), 1 - smoothstep(0.06, 0.6, t), 1 - smoothstep(0, 0.4, t), 0);
      p.hipsOffset.x += 0.06 * pulse(t, 0.14, 0.32, 0.5, 0.74) - 0.05 * pulse(t, 0.72, 0.88, 1.04, 1.28);
      p.hipsOffset.z += 0.11 * pulse(t, 0.48, 0.82, 0.98, 1.36);
      knelt(p, r, l, 2 * pulse(t, 0.3, 0.42, 0.48, 0.6) + 0.5 * pulse(t, 1.22, 1.3, 1.34, 1.42), pulse(t, 0.86, 0.98, 1.04, 1.16), on);
    }),
  };
})();

const m = (kind: ClipMark['kind'], bone: ClipMark['bone'], ...t: number[]): ClipMark[] => t.map((x) => ({ t: x, kind, bone }));
const L = (t: number): ClipMark => m('step', 'LeftFoot', t)[0], R = (t: number): ClipMark => m('step', 'RightFoot', t)[0];
export const GATHERING_MARKS: Record<string, ClipMark[]> = {
  ChopReady: [L(L_IN[1]), R(R_IN[1]), ...m('reach', 'LeftHand', 0.42)].sort((a, b) => a.t - b.t), ChopEnd: [...m('release', 'LeftHand', 0.12), R(R_OUT[1]), L(L_OUT[1])], MineReady: [L(L_IN[1]), R(R_IN[1]), ...m('reach', 'LeftHand', 0.42)].sort((a, b) => a.t - b.t), MineEnd: [...m('release', 'LeftHand', 0.12), R(R_OUT[1]), L(L_OUT[1])],
  GatherReady: [L(0.29), R(0.53)], GatherEnd: [R(0.31), L(0.57)],
  SkinReady: [R(0.36), L(0.6), ...m('reach', 'LeftHand', 1.06)],
  Skin: [...m('strike', 'RightHand', ...CUTS), ...m('release', 'LeftHand', S.lets), ...m('reach', 'LeftHand', S.has)],
  SkinEnd: [...m('release', 'LeftHand', 0.06), R(0.6), L(1.16), R(1.42)],
};
export const GATHERING_PLACES: Record<string, ClipPlace[]> = Object.fromEntries(['SkinReady', 'Skin', 'SkinEnd'].map((n) => [n, [{ thing: 'an animal that lies there: where its hide comes off, the middle of the cuts', at: HIDE }]]));
