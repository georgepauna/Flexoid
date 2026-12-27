import { clamp, lerp, smoothstep, TAU } from '../core/math';
import type { BlowInfo, ClipDef, ClipMark } from './gait';
import { breath } from './living';
import { stance, tense } from './parts';
import { curve, type Pose } from './pose';
import { mix3, pulse, REST, stand, stepped } from './story';

/**
 * Spells a game holds for as long as its rules say, beside the three forms of a cast (`parts.ts`): a charge that is seen to grow in
 * three steps, over a gait too; one that is set down on a spot of the ground; a ward thrown up; and hands laid on somebody to mend them.
 * From across a field each is to be known by its outline: what is thrown at somebody goes out from the breast in one line, what
 * is set on the ground comes down from an arm held up like a flag, a ward leans back behind its hands, and one who mends is bent over
 * somebody.
 */
type V3 = [number, number, number];
const SIDES = ['L', 'R'] as const;
const HELD = 2;
const at = (kind: ClipMark['kind'], bone: ClipMark['bone']) => (t: number): ClipMark => ({ t, kind, bone });
/** A place of the world's, in metres whoever plays it, for a reach of that side (x to the figure's left). */
const spot = (p: Pose, side: 'L' | 'R', v: V3): V3 => [((side === 'L' ? 1 : -1) * v[0]) / p.size, v[1] / p.size, v[2] / p.size];

// ---- a charge --------------------------------------------------------------------------------------------------------------------

/** What is gathered between the palms at each step: how far apart they are, how high and how far ahead; the elbows; the back, the head and the knees. */
const STEPS = [
  { hands: [0.145, -0.2, 0.28], elbow: [0.7, -0.8, -0.5], roll: 24, wrist: 0, back: 12, head: 10, down: 0.02, open: 0.42 },
  { hands: [0.29, 0.06, 0.32], elbow: [1, 0.15, -0.35], roll: 0, wrist: 0, back: 1, head: 2, down: 0.05, open: 0.26 },
  { hands: [0.19, 0.6, 0.1], elbow: [1, 0, 0.1], roll: -30, wrist: 0, back: -13, head: -14, down: 0.075, open: 0.1 },
] as const;
/** Gathered as far as `step`, 0 to 2, `u` into the loop: it beats twice a loop, and the more there is of it the more it shakes. */
function charged(p: Pose, step: number, u: number): void {
  const s = STEPS[step], a = u * TAU, beat = Math.sin(a * 2), slow = Math.sin(a), shake = [0, 0.25, 1][step] * Math.sin(a * 14);
  stand(p);
  p.hips(0, -0.036 - s.down - 0.004 * beat, 0, 2, 0.6 * slow, 0);
  p.foot('L', { x: 0.07, z: 0.1, yaw: 12 }).foot('R', { x: -0.08, z: -0.1, yaw: 24, pitch: 5 });
  p.spine(s.back - 1.2 * beat, 2 * slow, 0.8 * slow + 0.5 * shake);
  p.head(s.head, -2 * slow, 0);
  for (const side of SIDES) {
    const L = side === 'L', [x, y, z] = s.hands;
    p.arm(side, { ...REST, wrist: [s.wrist, 0, 0], shrug: 3 + 4 * step + breath(u, 2) });
    // (the ball between them swells on the beat)
    p.reach(side, { at: [x + (0.012 + 0.008 * step) * beat + 0.004 * shake, y + (L ? 0.015 : -0.015) * slow + 0.005 * shake, z], space: 'body', elbow: [...s.elbow], roll: s.roll });
  }
  p.fingers('both', s.open + 0.05 * beat);
}
const THROWN = 0.2;
/** From over the head down before the breast with all of the back behind it. */
function chargeLet(p: Pose, t: number): void {
  const g = clamp(1 - smoothstep(0.02, THROWN, t), 0, 1), out = OUT(t), k = clamp(out, 0, 1), b = BACK(t), on = t < THROWN ? 1 : k, s = STEPS[2];
  stand(p);
  p.hips(0, -0.036 - 0.075 * g - 0.06 * k, 0.03 * Math.max(b, 0), 2 + 3 * Math.max(b, 0), 0, 0);
  p.foot('L', { x: 0.07, z: 0.1, yaw: 12 }).foot('R', { x: -0.08, z: -0.1, yaw: 24, pitch: 5 });
  p.spine(b < 0 ? 13 * b : 15 * b, 0, 0);
  p.head(b < 0 ? 14 * b : -9 * b, 0, 0);
  for (const side of SIDES) {
    p.arm(side, { ...REST, wrist: [-56 * k, 0, 0], shrug: 10 * on });
    p.reach(side, { at: mix3([...s.hands], [0.13, 0.13, 0.55], out), space: 'body', elbow: mix3([...s.elbow], [1, -0.8, 0], k), roll: lerp(s.roll, -60, k), mix: on });
  }
  p.fingers('both', lerp(0.45, lerp(s.open, 0.02, k), on));
}
const OUT = curve([[0, 0], [0.04, -0.02], [THROWN, 1.04], [0.3, 1], [0.5, 0.96], [1, 0]]), BACK = curve([[0, -1], [0.05, -1.05], [THROWN, 0.5], [0.32, 1], [0.52, 0.8], [1, 0]]);

// ---- set down on the ground ---------------------------------------------------------------------------------------------------

/** One arm up like a flag, the other low and ahead with its palm to the ground, `g`; and the high one brought over and down to point at the spot, `th`. */
function grounded(p: Pose, g: number, th: number): void {
  const up = clamp(g, 0, 1), out = clamp(th, 0, 1), on = Math.max(up, out);
  stand(p);
  p.hips(0, -0.03 - 0.055 * up - 0.1 * out, 0.01 * up + 0.12 * th, -3 * up + 10 * th, -16 * up + 14 * out, 0);
  p.spine(-5 * g + 13 * th, -14 * up + 18 * out, 4 * up);
  p.head(4 * up - 3 * th, 28 * up - 30 * out, -3 * up);
  p.arm('R', { ...REST, wrist: [-28 * up * (1 - out) + 8 * out, 0, 0], shrug: 12 * up + 4 * out }).arm('L', { ...REST, wrist: [-30 * up, 0, 0], shrug: 2 * up });
  p.reach('R', { at: [0.27, 0.64, 0.04], space: 'body', elbow: [1, -0.2, -0.2], roll: -70, mix: up });
  p.reachOver('R', { at: [0.1, 0.06, 0.64], space: 'body', elbow: [1, -0.5, 0], roll: -84, mix: out });
  p.reach('L', { at: mix3([0.13, -0.13, 0.54], [0.3, -0.3, -0.06], out), space: 'body', elbow: mix3([1, -0.4, 0], [0.8, 0, -1], out), roll: -80, mix: on });
  p.fingers('R', lerp(0.45, lerp(0.06, 0, out), on)).fingers('L', lerp(0.45, lerp(0.05, 0.6, out), on));
}

// ---- a ward ------------------------------------------------------------------------------------------------------------------------

/** Both palms thrown up before the face, one over the other, the weight gone back from them and the head low behind: `k` of the way; `push` is what it takes, in waves. */
function warded(p: Pose, k: number, push = 0): void {
  const up = clamp(k, 0, 1);
  stand(p);
  p.hips(0, -0.03 - 0.07 * up, -0.045 * k - 0.006 * push, 2 - 4 * up, -14 * up, 0);
  p.foot('L', { x: 0.075, z: 0.1, yaw: 10 }).foot('R', { x: -0.08, z: -0.12, yaw: 34 });
  p.spine(-3 * up - 2 * push, -12 * up, 0);
  p.head(9 * up + 1.5 * push, 24 * up, 0);
  for (const side of SIDES) {
    const L = side === 'L';
    p.arm(side, { ...REST, wrist: [-62 * up, 0, 0], shrug: 9 * up });
    p.reach(side, { at: L ? [0.06, 0.31 - 0.004 * push, 0.47 - 0.02 * push] : [0.17, 0.09, 0.41 - 0.016 * push], space: 'body', elbow: [1, -0.7, 0.1], roll: -56, mix: up });
  }
  p.fingers('both', lerp(0.45, 0.03, up));
}
const WARD = 0.18;

// ---- hands laid on ----------------------------------------------------------------------------------------------------------------

/** Where the one lies who is mended (on the back, `Fallen`), from the one who mends: metres at 1.75 m to the left and ahead, and turned so far to the left; the breast is straight ahead then. */
export const MENDED = { left: 0.559, ahead: 0.262, yaw: 130 };
/** And where the one who mends kneels, from the one who lies. */
export const MENDS = { left: 0.5600219, ahead: -0.2598085, yaw: -130 };
/** Standing before one who stands: as far, face to face. */
export const STOOD = 0.66;
/** Down on both knees over somebody: `kneel` how far down, `lean` how far over them, `on` the hands on the breast, `w` a slow wave, `press` how far they sink with it. */
export function mends(p: Pose, kneel: number, lean: number, on: number, w = 0, press = 0): void {
  p.hips(0, lerp(-0.03, -0.5, kneel), 0.02 * kneel - 0.02 * lean, 2 + 10 * kneel + 25 * lean + 0.8 * w, 0, 0);
  p.spine(12 * kneel + 22 * lean + 1.2 * w, 1.5 * w, 0);
  p.head(14 * kneel - 9 * lean, 0, 3 * w * on);
  p.arm('L', { ...REST, swing: -5 + 42 * kneel }).arm('R', { ...REST, swing: -5 + 46 * kneel });
  for (const side of SIDES) {
    const L = side === 'L';
    p.reach(side, { at: spot(p, side, [L ? 0.08 : -0.1, (L ? 0.285 : 0.29) - 0.014 * press, L ? 0.62 : 0.68]), space: 'world', elbow: [0.9, -0.6, -0.1], roll: L ? -58 : -62, mix: on });
  }
  p.fingers('both', lerp(0.45, 0.1, on));
}
/** The knees put down one after the other, and taken up again: `r` and `l` how far back each foot has gone, `on` the right one set out ahead to rise over. */
export function knelt(p: Pose, r: number, l: number, ry = 0, ly = 0, on = 0): void {
  p.foot('R', { x: -0.07, z: -0.02 - 0.63 * r + 0.26 * on, y: 0.06 * ry, pitch: 75 * r, yaw: lerp(14, -3, r) });
  p.foot('L', { x: 0.07, z: 0.02 - 0.67 * l, y: 0.06 * ly, pitch: 75 * l, yaw: lerp(18, -3, l) });
}
/** Before one who stands: a palm to the breast and the other under it, turned up; the head bowed over them. */
export function lays(p: Pose, on: number, w = 0, press = 0): void {
  stand(p);
  p.hips(0, -0.034 - 0.012 * on, 0.02 * on, 2 + 3 * on, 0.8 * w, 0);
  p.spine(3 + 7 * on + 0.8 * w, 2 * w, 0);
  p.head(13 * on, -2 * w, 4 * w * on);
  p.arm('R', { ...REST, wrist: [-46 * on, 0, 0], shrug: 4 * on }).arm('L', { ...REST, wrist: [-20 * on, 0, 0], shrug: 2 * on });
  p.reach('R', { at: spot(p, 'R', [-0.05, 1.23, STOOD - 0.19 + 0.012 * press]), space: 'world', elbow: [1, -0.7, 0], roll: -60, mix: on });
  p.reach('L', { at: spot(p, 'L', [0.06, 1.06, STOOD - 0.24 + 0.012 * press]), space: 'world', elbow: [0.8, -1, 0], roll: 92, mix: on });
  p.fingers('both', lerp(0.45, 0.12, on));
}
export const waves = (t: number): [number, number] => [Math.sin((TAU * t) / HELD), 0.5 - 0.5 * Math.cos((TAU * 2 * t) / HELD)];

export const SPELLS: Record<string, ClipDef> = (() => {
  const spell = (label: string, duration: number, more: Partial<ClipDef>, fn: ClipDef['fn']): ClipDef => ({ label, group: 'Ranged', duration, loop: false, body: 0, ...more, fn });
  const thrown = (free: number): BlowInfo => ({ free, reach: 0, arc: 0, by: 'thrown' });
  const charge = (label: string, step: number): ClipDef => spell(label, HELD, { loop: true, squares: true }, (p, _t, u) => charged(p, step, u));
  const rises = curve([[0, 0], [0.42, 1.04], [0.5, 1]]), falls = curve([[0, 1], [0.05, 1.03], [0.25, 0], [1.25, 0]]), points = curve([[0, 0], [0.05, -0.03], [0.25, 1.03], [0.38, 1], [0.7, 0.97], [1.25, 0]]);
  const throwsUp = curve([[0, 0], [0.13, 0.9], [WARD, 1.03], [0.3, 1]]);
  return {
    ChargeLow: charge('Charge a spell: begun', 0),
    ChargeMid: charge('Charge a spell: half', 1),
    ChargeFull: charge('Charge a spell: full', 2),
    ChargeRelease: spell('Charge a spell: let go', 1, { squares: true, blow: thrown(0.8) }, chargeLet),
    CastGroundReady: spell('Cast on the ground: a hand up', 0.5, { holds: true }, (p, t) => {
      const [k, y] = stepped(t, 0.12, 0.34, 0.05);
      grounded(p, rises(t), 0), stance(p, k, y, 0.24);
      p.hipsOffset.x -= 0.12 * pulse(t, 0, 0.12, 0.26, 0.44);
    }),
    CastGroundHold: spell('Cast on the ground: held', HELD, { loop: true }, (p, t) => { grounded(p, 1, 0), stance(p, 1, 0, 0.24), tense(p, t); }),
    CastGroundRelease: spell('Cast on the ground: set down', 1.25, { blow: thrown(1.02) }, (p, t) => {
      const [k, y] = stepped(t, 0.78, 1.02, 0.04);
      grounded(p, falls(t), points(t)), stance(p, 1 - k, y, 0.24);
      p.hipsOffset.x -= 0.16 * pulse(t, 0.52, 0.76, 0.92, 1.14), p.hipsOffset.z -= 0.12 * pulse(t, 0.5, 0.76, 0.88, 1.1);
    }),
    WardReady: spell('Ward: thrown up', 0.3, { holds: true, squares: true }, (p, t) => warded(p, throwsUp(t))),
    WardHold: spell('Ward: held', HELD, { loop: true, squares: true }, (p, t) => { const [w, b] = waves(t); warded(p, 1, b), tense(p, t, 0.4), p.hipsOffset.x += 0.006 * w; }),
    WardEnd: spell('Ward: let down', 0.6, { squares: true }, (p, t) => warded(p, 1 - smoothstep(0, 0.52, t))),
    MendReady: spell('Mend one who lies there: down beside them', 1.3, { group: 'Act', holds: true, sized: true, with: [{ clip: 'Fallen', ...MENDED }] }, (p, t) => {
      const r = smoothstep(0.06, 0.38, t), l = smoothstep(0.34, 0.64, t);
      mends(p, smoothstep(0.08, 0.74, t), smoothstep(0.44, 1.14, t), smoothstep(0.55, 1.2, t));
      p.hipsOffset.x += 0.05 * pulse(t, 0.04, 0.2, 0.3, 0.5);
      knelt(p, r, l, pulse(t, 0.06, 0.18, 0.26, 0.38), pulse(t, 0.34, 0.46, 0.52, 0.64));
    }),
    MendHold: spell('Mend one who lies there', HELD, { group: 'Act', loop: true, sized: true, with: [{ clip: 'Fallen', ...MENDED }] }, (p, t) => { const [w, b] = waves(t); mends(p, 1, 1, 1, w, b), knelt(p, 1, 1); }),
    MendEnd: spell('Mend one who lies there: up again', 1.7, { group: 'Act', sized: true, with: [{ clip: 'Fallen', ...MENDED }] }, (p, t) => {
      // a foot set and up over it, the hands from them first
      const r = 1 - smoothstep(0.4, 0.72, t), l = 1 - smoothstep(0.98, 1.28, t), on = smoothstep(0.4, 0.72, t) * (1 - smoothstep(1.36, 1.56, t));
      mends(p, 1 - smoothstep(0.66, 1.3, t), 1 - smoothstep(0.1, 0.72, t), 1 - smoothstep(0, 0.42, t));
      p.hipsOffset.x += 0.06 * pulse(t, 0.24, 0.42, 0.62, 0.86) - 0.05 * pulse(t, 0.84, 1.0, 1.16, 1.4);
      p.hipsOffset.z += 0.11 * pulse(t, 0.6, 0.94, 1.1, 1.5);
      knelt(p, r, l, 2 * pulse(t, 0.4, 0.52, 0.6, 0.72) + 0.5 * pulse(t, 1.36, 1.44, 1.48, 1.56), pulse(t, 0.98, 1.1, 1.16, 1.28), on);
    }),
    MendStandReady: spell('Mend one who stands: hands laid on', 0.7, { group: 'Act', holds: true, sized: true, with: [{ clip: 'Idle', left: 0, ahead: STOOD, yaw: 180 }] }, (p, t) => lays(p, smoothstep(0.02, 0.62, t))),
    MendStandHold: spell('Mend one who stands', HELD, { group: 'Act', loop: true, sized: true, with: [{ clip: 'Idle', left: 0, ahead: STOOD, yaw: 180 }] }, (p, t) => { const [w, b] = waves(t); lays(p, 1, w, b); }),
    MendStandEnd: spell('Mend one who stands: hands taken back', 0.8, { group: 'Act', sized: true, with: [{ clip: 'Idle', left: 0, ahead: STOOD, yaw: 180 }] }, (p, t) => lays(p, 1 - smoothstep(0.04, 0.72, t))),
  };
})();

const L = at('step', 'LeftFoot'), R = at('step', 'RightFoot'), offL = at('launch', 'LeftHand'), offR = at('launch', 'RightHand');
const onL = at('reach', 'LeftHand'), onR = at('reach', 'RightHand'), awayL = at('release', 'LeftHand'), awayR = at('release', 'RightHand');
export const SPELLS_MARKS: Record<string, ClipMark[]> = {
  ChargeRelease: [offL(THROWN), offR(THROWN)],
  CastGroundReady: [L(0.34)], CastGroundRelease: [offR(0.25), L(1.02)],
  MendReady: [R(0.38), L(0.64), onL(1.14), onR(1.14)], MendEnd: [awayL(0.08), awayR(0.08), R(0.72), L(1.28), R(1.56)],
  MendStandReady: [onL(0.58), onR(0.58)], MendStandEnd: [awayL(0.1), awayR(0.1)],
};
