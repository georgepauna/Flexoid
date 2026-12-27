import { lerp, smoothstep, TAU } from '../core/math';
import { at, unit } from './chores';
import type { ClipDef, ClipMark, ClipPlace } from './gait';
import { curve, type Pose } from './pose';
import { mix3, pulse, REST, type V3 } from './story';

/** An animal that lies there is skinned, on both knees: down beside it, round and round for as long as a game wants, and up again. */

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

/** The feet under one who kneels: `r` and `l` how far each knee is down, `ry` and `ly` a foot lifted on its way, `on` the right one set out ahead to get up over. */
function knelt(p: Pose, r: number, l: number, ry = 0, ly = 0, on = 0): void {
  p.foot('R', { x: -0.07, z: -0.02 - 0.63 * r + 0.26 * on, y: 0.06 * ry, pitch: 75 * r, yaw: lerp(14, -3, r) });
  p.foot('L', { x: 0.07, z: 0.02 - 0.67 * l, y: 0.06 * ly, pitch: 75 * l, yaw: lerp(18, -3, l) });
}

/** The knees put down in turn: how long that is; and up again over the right one, set out ahead. */
const DOWN = 1.15, UP = 1.55;

export const GATHERING: Record<string, ClipDef> = (() => {
  const work = (label: string, duration: number, more: Partial<ClipDef>, fn: ClipDef['fn']): ClipDef => ({ label, group: 'Work', duration, loop: false, ...more, fn });
  return {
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
  SkinReady: [R(0.36), L(0.6), ...m('reach', 'LeftHand', 1.06)],
  Skin: [...m('strike', 'RightHand', ...CUTS), ...m('release', 'LeftHand', S.lets), ...m('reach', 'LeftHand', S.has)],
  SkinEnd: [...m('release', 'LeftHand', 0.06), R(0.6), L(1.16), R(1.42)],
};
export const GATHERING_PLACES: Record<string, ClipPlace[]> = Object.fromEntries(['SkinReady', 'Skin', 'SkinEnd'].map((n) => [n, [{ thing: 'an animal that lies there: where its hide comes off, the middle of the cuts', at: HIDE }]]));
