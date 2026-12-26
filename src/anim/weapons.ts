import { hyp } from '../core/math';
import type { ClipDef } from './gait';
import { breath, looks, lookWith, shifts, shiftWith } from './living';
import type { Pose } from './pose';
import { RIFLE } from '../props/arms';
import { REST, stand } from './story';

/**
 * Weapons: how a blow is written, and the stances that carry one. A blow is a way of the fist and a way of the blade, and
 * the arm is what the two leave it: written by its joints a fist comes to lie across the handle, and the handle goes
 * through the fingers.
 */
export type V3 = [number, number, number];

/** A moment of a blow: when, where the fist is (`Reach.space` 'body': metres from the chest joint and square to the world, but here x is to the figure's left), which way the blade points and which way its edge faces, and where the elbow is, if not where it was. */
export type Station = [t: number, fist: V3, blade: V3, edge: V3, elbow?: V3];

/** Through keys at their times on one line without a corner, and without going past a key where the way turns back. */
export function through(keys: [number, number][]): (t: number) => number {
  const n = keys.length, slope = keys.slice(1).map(([t, v], i) => (v - keys[i][1]) / (t - keys[i][0]));
  // (the speed at a key: what the ways before and after it agree on, none where they do not)
  const speed = keys.map((_, i) => {
    const a = slope[i - 1], b = slope[i];
    if (a === undefined || b === undefined || a * b <= 0) return 0;
    const ha = keys[i][0] - keys[i - 1][0], hb = keys[i + 1][0] - keys[i][0];
    return (3 * (ha + hb)) / ((2 * hb + ha) / a + (hb + 2 * ha) / b);
  });
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (t >= keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], k = (t - keys[i][0]) / h, k2 = k * k, k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * keys[i][1] + (k3 - 2 * k2 + k) * h * speed[i] + (3 * k2 - 2 * k3) * keys[i + 1][1] + (k3 - k2) * h * speed[i + 1];
  };
}
const three = (keys: [number, V3][]): ((t: number) => V3) => {
  const [x, y, z] = [0, 1, 2].map((c) => through(keys.map(([t, v]) => [t, v[c]])));
  return (t) => [x(t), y(t), z(t)];
};
const way = (v: V3): V3 => { const l = hyp(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** What a blow asks of the arm that strikes it, at a moment. */
export interface Struck {
  fist: V3;
  blade: V3;
  edge: V3;
  elbow: V3;
}
/** A blow by its stations. Between two of them the blade goes round as it would by itself: put one wherever it is to go another way. */
export function blow(stations: Station[]): (t: number) => Struck {
  let elbow: V3 = stations.find((s) => s[4])?.[4] ?? [-0.6, -1, -0.4];
  const fist = three(stations.map((s) => [s[0], s[1]])), blade = three(stations.map((s) => [s[0], way(s[2])])), edge = three(stations.map((s) => [s[0], way(s[3])])), pole = three(stations.map((s) => [s[0], (elbow = s[4] ?? elbow)]));
  return (t) => ({ fist: fist(t), blade: way(blade(t)), edge: way(edge(t)), elbow: pole(t) });
}
/** The arm of a blow, and the weapon in a fist that keeps hold of it. `mix`: how far the arm has gone over to it from how it is posed. `turned`: a dagger that points out of the fist past the little finger; `blade` is still where its point goes. */
export function strikes(p: Pose, side: 'L' | 'R', b: Struck, mix = 1, turned = false): void {
  const s = side === 'L' ? 1 : -1;
  p.reachOver(side, { at: [s * b.fist[0], b.fist[1], b.fist[2]], space: 'body', point: 'grip', elbow: [s * b.elbow[0], b.elbow[1], b.elbow[2]], mix });
  p.grip(side, { up: turned ? [-b.blade[0], -b.blade[1], -b.blade[2]] : b.blade, fwd: b.edge, mix, firm: true, turned });
}

// ---- the stances that carry one ------------------------------------------------------------------------------------------------
//
// A weapon that is out and not in use: what a figure stands with between two fights and goes about with, laid over any gait
// as a gesture (one arm, or both). The thing keeps its place by the body and swings with nothing: an arm that swung with it
// would have a blade through a leg. All the living is in the trunk, the head and the free arm.

/** A one-handed weapon drawn and low: the fist by the hip and off it, the thing out ahead and down, a little to its own side, clear of a knee that comes up. */
export const LOW_BLADE: Struck = { fist: [-0.31, -0.37, 0.11], blade: [-0.2, -0.3, 0.93], edge: [0, -0.95, -0.3], elbow: [-0.45, -0.3, -1] };
/** A dagger the other way up in the fist: that before the hip, the blade down from it and back along the thigh. */
export const LOW_REVERSED: Struck = { fist: [-0.33, -0.22, 0.2], blade: [-0.16, -0.94, -0.3], edge: [0.05, -0.3, 0.95], elbow: [-0.7, -0.8, -0.8] };
/** A shield on its arm: the forearm level and out from the ribs, the board to that side and a little ahead. */
export const ON_ARM: Struck = { fist: [0.38, -0.19, 0.2], blade: [0.04, 1, 0.02], edge: [0.9, -0.04, 0.44], elbow: [0.3, -1, -0.5] };
/** The same shield up before the breast, its rim under the eyes, the forearm across behind it. */
const BEFORE_ONE: Struck = { fist: [0, 0, 0.37], blade: [-0.05, 1, -0.1], edge: [0.05, 0.1, 1], elbow: [0.8, -1, -0.2] };
/** A staff upright at the side, its foot off the ground by a hand or two and out ahead, clear of a leg that goes sideways. */
export const UPRIGHT: Struck = { fist: [-0.38, -0.17, 0.34], blade: [0.13, 1, -0.1], edge: [-0.65, -0.05, 0.75], elbow: [-0.6, -1, -0.4] };
/** A two-handed weapon over the shoulder of the hand that leads, both fists on the haft before the breast. */
export const SHOULDERED: Struck = { fist: [-0.11, 0.04, 0.33], blade: [-0.32, 0.72, -0.62], edge: [-0.1, 0.62, 0.78], elbow: [-0.8, -1, -0.2] };
/** How far down the haft from the leading fist the other one is, metres: a fist's breadth. */
export const SECOND = 0.095;
/** A crossbow across the body, both hands on it, its nose down and ahead and to the other side: clear of the knees, and level in one move. */
const LOW_BOW: Struck = { fist: [-0.18, -0.1, 0.2], blade: [0.12, 0.95, 0.2], edge: [0.5, -0.14, 0.85], elbow: [-0.9, -0.8, -0.3] };

/** Carried so by somebody who waits: `lean` is the side the thing draws the trunk off (+ to the left), `bent` the elbow of an arm that has nothing to do. */
function carries(at: (p: Pose, a: number) => void, lean: number, bent = 30): ClipDef['fn'] {
  const look = looks(5, [0.8, -14, -2], [2.3, 11, 1], [3.7, 0, 0]), weight = shifts(5, [0.6, 0.4], [2.9, -0.25]);
  return (p, _t, u) => {
    const a = 0.5 + 0.5 * breath(u, 1);
    stand(p);
    p.hips(0, -0.036 - 0.003 * a, 0, 1, 0, 0);
    shiftWith(p, weight(u), 0.01);
    p.spine(2 + 0.7 * a, 0, lean);
    p.head(-1, 0, -lean * 0.7);
    for (const side of ['L', 'R'] as const) p.arm(side, { ...REST, raise: REST.raise! + 1.4 * a, elbow: bent });
    at(p, a);
    lookWith(p, look(u), 0.22, 0);
  };
}
/** Up and down with the breath, by some millimetres: a fist that is held still is held by nobody. */
const breathed = (s: Struck, a: number): Struck => ({ ...s, fist: [s.fist[0], s.fist[1] + 0.006 * a, s.fist[2] + 0.002 * a] });

export const WEAPONS: Record<string, ClipDef> = {
  CarryBlade: {
    label: 'Carry a weapon low', group: 'Fight', duration: 5, loop: true, body: 0,
    fn: carries((p, a) => {
      strikes(p, 'R', breathed(LOW_BLADE, a));
      p.fingers('R', 1);
    }, 1, 26),
  },
  CarryReversed: {
    label: 'Carry a dagger, point down', group: 'Fight', duration: 5, loop: true, body: 0,
    fn: carries((p, a) => {
      strikes(p, 'R', breathed(LOW_REVERSED, a), 1, true);
      p.fingers('R', 1);
    }, 1, 26),
  },
  CarryShield: {
    label: 'Carry a shield', group: 'Fight', duration: 5, loop: true, body: 0,
    fn: carries((p, a) => {
      strikes(p, 'L', breathed(ON_ARM, a));
      p.fingers('L', 1);
    }, -2, 26),
  },
  RaiseShield: {
    label: 'Hold a shield up', group: 'Fight', duration: 5, loop: true, body: 0,
    fn: carries((p, a) => {
      strikes(p, 'L', breathed(BEFORE_ONE, a));
      p.fingers('L', 1);
    }, -1, 26),
  },
  CarryStaff: {
    label: 'Carry a staff', group: 'Fight', duration: 5, loop: true, body: 0,
    fn: carries((p, a) => {
      strikes(p, 'R', breathed(UPRIGHT, a));
      p.fingers('R', 1);
    }, 1, 28),
  },
  CarryGreat: {
    label: 'Carry over the shoulder, in both hands', group: 'Fight', duration: 5, loop: true, sized: true, body: 0,
    fn: carries((p, a) => {
      const b = breathed(SHOULDERED, a), d = way(b.blade), l = SECOND / p.size;
      strikes(p, 'R', b);
      strikes(p, 'L', { ...b, fist: [b.fist[0] - l * d[0], b.fist[1] - l * d[1], b.fist[2] - l * d[2]], elbow: [0.6, -1, 0] });
      p.fingers('both', 1);
    }, 0),
  },
  CarryCrossbow: {
    label: 'Carry a crossbow', group: 'Ranged', duration: 5, loop: true, sized: true, body: 0,
    fn: carries((p, a) => {
      const b = breathed(LOW_BOW, a), f = way(b.edge), d = b.blade[0] * f[0] + b.blade[1] * f[1] + b.blade[2] * f[2], u = way([b.blade[0] - d * f[0], b.blade[1] - d * f[1], b.blade[2] - d * f[2]]);
      strikes(p, 'R', { ...b, blade: u });
      // (the other hand under the tiller, where a long gun has it: the palm up round it from below)
      const at = [0, 1, 2].map((i) => b.fist[i] + (u[i] * RIFLE.fore[1] + f[i] * RIFLE.fore[2] * 0.9) / p.size) as V3;
      p.reachOver('L', { at, space: 'body', point: 'grip', along: f, elbow: [0.5, -1, 0], roll: 60 });
      p.fingers('R', 0.9, 0.2).fingers('L', 0.72);
    }, 0),
  },
};
