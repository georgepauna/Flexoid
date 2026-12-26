import { clamp, lerp, smoothstep } from '../core/math';
import type { ClipDef } from './gait';
import type { Pose } from './pose';
import { hopOver } from './story';
import { blow, LOW_BLADE, SECOND, SHOULDERED, Station, strikes, Struck, through, UPRIGHT, V3 } from './weapons';

/**
 * Blows that flow into one another. A blow is written as its moments, a list for each part of the body, so that the hips
 * go first, the chest after them and the hand last; and where one ends the next begins: `then` takes the last moment of
 * each list as the first of the next blow. What is the follow-through of the one is the wind-up of the other, and nobody
 * comes back to standing in between.
 */
interface Blow {
  /** The hips: to the left, up and ahead (leg lengths), their pitch and yaw. */
  hips: [t: number, x: number, y: number, z: number, pitch: number, yaw: number][];
  /** The back and the chest: pitch, yaw and roll. */
  trunk: [t: number, pitch: number, yaw: number, roll: number][];
  /** The weapon, in the fist that leads. */
  arm: Station[];
  /** The arm that has no part in it: raise, swing, elbow, twist, and how far its shoulder is up. */
  free: [t: number, raise: number, swing: number, elbow: number, twist: number, shrug: number][];
  /** A foot that is put down somewhere else: from when to when, how far to the left and ahead (leg lengths), and its yaw. */
  steps: [side: 'L' | 'R', from: number, to: number, x: number, z: number, yaw: number][];
  /** How far the heels are up, left and right, in degrees. */
  heels: [t: number, left: number, right: number][];
}
type Foot = [x: number, z: number, yaw: number];
interface Moved extends Blow { feet: { L: Foot; R: Foot } }

/** Standing easy with the weapon as it is carried (`WEAPONS`): where the first blow of a chain comes from and the last goes back to. */
const from = (s: Struck, elbow = 26): Moved => ({
  hips: [[0, 0, -0.036, 0, 1, 0]], trunk: [[0, 2, 0, 1]], arm: [[0, s.fist, s.blade, s.edge, s.elbow]], free: [[0, -68, -5, elbow, -8, 0]], steps: [], heels: [[0, 0, 0]],
  feet: { L: [0.06, 0.02, 18], R: [-0.06, -0.02, 14] },
});
const last = <T>(list: T[]): T => list[list.length - 1];
const feetAfter = (m: Moved): Moved['feet'] => m.steps.reduce((f, [side, , , x, z, yaw]) => ({ ...f, [side]: [x, z, yaw] as Foot }), m.feet);
/** A blow that begins as another ends. */
function then(before: Moved, b: Blow): Moved {
  const at0 = <T extends [number, ...unknown[]]>(list: T[], next: T[]): T[] => [[0, ...last(list).slice(1)] as unknown as T, ...next];
  // (where the elbow points is said once and holds until it is said again)
  const elbow = [...before.arm].reverse().find((s) => s[4])![4], [, fist, blade, edge] = last(before.arm);
  return { hips: at0(before.hips, b.hips), trunk: at0(before.trunk, b.trunk), arm: [[0, fist, blade, edge, elbow], ...b.arm], free: at0(before.free, b.free), steps: b.steps, heels: at0(before.heels, b.heels), feet: feetAfter(before) };
}

/** The body of a blow at its moments, with the weapon in the hands as `held` has it. */
function fights(m: Moved, held: (p: Pose, b: Struck, t: number) => void): ClipDef['fn'] {
  const line = (list: number[][], i: number) => through(list.map((k) => [k[0], k[i]]));
  const [hx, hy, hz, hp, hw] = [1, 2, 3, 4, 5].map((i) => line(m.hips, i)), [tp, tw, tr] = [1, 2, 3].map((i) => line(m.trunk, i)), free = [1, 2, 3, 4, 5].map((i) => line(m.free, i)), heel = [1, 2].map((i) => line(m.heels, i));
  const arm = blow(m.arm);
  return (p, t) => {
    const yaw = hw(t), turn = tw(t), pitch = hp(t), bow = tp(t), roll = tr(t);
    p.hips(hx(t), hy(t), hz(t), pitch, yaw, 0);
    p.spine(bow, turn, roll);
    // the eyes stay on the one who is struck
    p.head(-0.5 * (pitch + bow), clamp(-(yaw + turn) * 0.86, -74, 74), -0.6 * roll);
    const [raise, swing, elbow, twist, shrug] = free.map((f) => f(t));
    p.arm('L', { raise, swing, elbow, twist, shrug });
    p.arm('R', { raise: -68, swing: -5, elbow: 32, twist: -8 });
    p.fingers('L', 0.6);
    held(p, arm(t), t);
    for (const side of ['L', 'R'] as const) {
      let [x, z, toes] = m.feet[side], y = 0;
      for (const [s, a, b, x1, z1, yaw1] of m.steps) {
        if (s !== side) continue;
        const k = smoothstep(a, b, t);
        x = lerp(x, x1, k), z = lerp(z, z1, k), toes = lerp(toes, yaw1, k), y += hopOver((t - a) / (b - a), 0.055);
      }
      p.foot(side, { x, z, y, yaw: toes, pitch: heel[side === 'L' ? 0 : 1](t) });
    }
  };
}
const oneHand = (p: Pose, b: Struck): void => { strikes(p, 'R', b), p.fingers('R', 1); };

// ---- one-handed: across, back across, and down ---------------------------------------------------------------------------------

const ACROSS = then(from(LOW_BLADE), {
  hips: [[0.18, -0.02, -0.07, -0.05, 3, -26], [0.38, 0.01, -0.13, 0.16, 7, 22], [0.5, 0.015, -0.135, 0.19, 7, 30], [0.76, 0.01, -0.115, 0.17, 6, 24]],
  trunk: [[0.21, 1, -36, 3], [0.41, 8, 20, -3], [0.54, 9, 38, -5], [0.76, 6, 34, -3]],
  arm: [
    [0.11, [-0.41, -0.14, 0.02], [-0.74, 0.45, 0.42], [-0.2, -0.75, 0.6], [-0.9, -0.6, -0.5]],
    [0.23, [-0.45, 0.13, -0.09], [-0.42, 0.62, -0.66], [-0.5, 0.35, 0.79], [-0.9, -0.5, -0.5]],
    [0.33, [-0.35, 0.1, 0.38], [-0.84, 0.32, 0.4], [0.35, -0.1, 0.93], [-0.9, -0.5, 0]],
    [0.4, [-0.04, 0.02, 0.63], [-0.2, 0.2, 0.96], [0.95, -0.25, 0.2], [-0.9, -0.6, 0]],
    [0.48, [0.2, -0.06, 0.55], [0.4, 0.12, 0.9], [0.88, -0.25, -0.4]],
    [0.6, [0.34, -0.06, 0.36], [0.62, 0.45, 0.64], [0.74, -0.2, -0.62], [-0.3, -1, 0.3]],
    [0.76, [0.33, 0.02, 0.24], [0.32, 0.86, -0.4], [0.86, -0.1, 0.5]],
  ],
  free: [[0.2, -46, 26, 58, 0, 4], [0.44, -44, -34, 48, 0, 2], [0.56, -42, -48, 50, 0, 2], [0.76, -46, -40, 52, 0, 2]],
  steps: [['L', 0.18, 0.39, 0.07, 0.44, 6]],
  heels: [[0.24, 0, 4], [0.42, 0, 36], [0.76, 0, 30]],
});
// (a blow with the back of the hand to the front: the elbow goes first, and the forearm swings round after it with the blade behind)
const BACK = then(ACROSS, {
  hips: [[0.12, 0.02, -0.12, 0.14, 6, 28], [0.3, -0.01, -0.12, 0.2, 6, -8], [0.44, -0.035, -0.115, 0.2, 5, -26], [0.7, -0.03, -0.1, 0.17, 4, -24]],
  trunk: [[0.13, 7, 40, -5], [0.32, 7, 2, 2], [0.47, 5, -36, 5], [0.7, 1, -36, 4]],
  arm: [
    [0.13, [0.34, 0.1, 0.16], [0.4, 0.52, -0.76], [0.88, -0.1, 0.42], [-0.2, -1, 0.5]],
    [0.22, [0.22, 0.09, 0.42], [0.62, 0.72, -0.05], [0.3, -0.2, 0.93], [0.3, -1, 0.5]],
    [0.31, [-0.18, 0.06, 0.6], [0.42, 0.3, 0.86], [-0.88, -0.1, 0.46], [0.3, -1, 0.1]],
    [0.39, [-0.42, 0.03, 0.5], [-0.12, 0.28, 0.95], [-0.97, -0.1, -0.1], [-0.2, -1, 0]],
    [0.5, [-0.54, 0.04, 0.26], [-0.55, 0.45, 0.7], [-0.8, -0.05, -0.6], [-0.6, -1, -0.2]],
    [0.7, [-0.42, 0.22, 0.0], [-0.2, 0.84, -0.5], [-0.1, 0.45, 0.88], [-0.8, -0.7, -0.35]],
  ],
  free: [[0.13, -46, -46, 54, 0, 2], [0.36, -50, 14, 56, 0, 3], [0.5, -48, 30, 60, 0, 4], [0.7, -46, 30, 58, 0, 4]],
  steps: [['R', 0.12, 0.31, -0.13, 0.06, 32]],
  heels: [[0.12, 0, 36], [0.31, 0, 6], [0.44, 14, 0], [0.7, 8, 0]],
});
const DOWN = then(BACK, {
  hips: [[0.12, -0.03, -0.07, 0.11, 1, -28], [0.3, 0, -0.13, 0.24, 9, 10], [0.42, 0.01, -0.16, 0.3, 12, 22], [0.6, 0.01, -0.15, 0.29, 11, 18], [0.86, 0, -0.07, 0.1, 4, 4], [1.1, 0, -0.036, 0, 1, 0]],
  trunk: [[0.13, -3, -38, 5], [0.33, 12, 14, -3], [0.46, 17, 30, -5], [0.62, 15, 26, -4], [1.1, 2, 0, 1]],
  arm: [
    [0.13, [-0.4, 0.33, -0.13], [-0.14, 0.42, -0.9], [0, 0.9, 0.42]],
    [0.24, [-0.27, 0.41, 0.24], [-0.05, 0.98, -0.12], [0.1, 0.12, 0.99], [-0.8, -0.6, -0.2]],
    [0.32, [-0.03, 0.08, 0.7], [0.2, 0.56, 0.8], [0.22, -0.82, 0.52], [-0.6, -0.9, -0.2]],
    [0.4, [0.15, -0.14, 0.62], [0.56, 0.14, 0.81], [0.24, -0.96, -0.02]],
    [0.56, [0.26, -0.27, 0.42], [0.8, -0.1, 0.59], [0.05, -0.97, -0.24]],
    [0.82, [0, -0.36, 0.34], [0.36, -0.2, 0.91], [0, -0.96, -0.26]],
    [1.1, LOW_BLADE.fist, LOW_BLADE.blade, LOW_BLADE.edge, LOW_BLADE.elbow],
  ],
  free: [[0.13, -36, 42, 60, 0, 6], [0.36, -40, -30, 40, 0, 2], [0.5, -40, -50, 40, 0, 2], [1.1, -68, -5, 26, -8, 0]],
  steps: [['L', 0.12, 0.31, 0.07, 0.52, 6], ['L', 0.6, 0.84, 0.06, 0.02, 18], ['R', 0.84, 1.02, -0.06, -0.02, 14]],
  heels: [[0.12, 0, 4], [0.34, 0, 30], [0.58, 0, 26], [0.8, 0, 0]],
});

const strike = (label: string, duration: number, m: Moved, held: Parameters<typeof fights>[1], more: Partial<ClipDef> = {}): ClipDef => ({ label, group: 'Fight', duration, loop: false, fn: fights(m, held), ...more });

export const STRIKES: Record<string, ClipDef> = {
  CutAcross: strike('Cut across', 0.76, ACROSS, oneHand, { holds: true }),
  CutBack: strike('Cut back across', 0.7, BACK, oneHand, { holds: true }),
  CutDown: strike('Cut down', 1.1, DOWN, oneHand),
};
void SECOND, void SHOULDERED, void UPRIGHT;
