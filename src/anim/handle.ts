import { BONE_NAMES } from '../core/bones';
import { lerp, smoothstep } from '../core/math';
import type { Hand } from '../hold';
import { curve, Pose, Reach, rx, ry, ypr } from './pose';
import { ClipDef } from './gait';
import { guardArmed, mix3, pulse, stand, V3 } from './story';
import { pistol } from './combat';

/**
 * Things taken from where the body keeps them and put back: a sword from its scabbard, a pistol from its holster,
 * a blade from across the back. Each goes from standing easy into the pose the thing is used from, and back. The hand
 * is sent to the carry point itself (`space: 'carry'`), so it finds the hilt on every body and whatever the outfit;
 * the thing changes from the body to the hand at the `take` mark, and back at `stow`.
 */

const _to = new Pose();
const FOOT = ['x', 'y', 'z', 'pitch', 'yaw', 'free'] as const;
const SIDES = ['L', 'R'] as const;

/**
 * Part of the way from the pose `p` has to another: every turn, the hips, the feet and the fingers. An arm the other
 * pose sends to a point is sent there as far as `k`. Gives back that other pose, for what is not mixed here.
 */
export function mixPose(p: Pose, to: (p: Pose) => void, k: number): Pose {
  const o = _to.reset();
  to(o);
  for (const n of BONE_NAMES) p.q[n].slerp(o.q[n], k);
  p.hipsOffset.lerp(o.hipsOffset, k);
  for (const key of FOOT) {
    p.footL[key] = lerp(p.footL[key], o.footL[key], k);
    p.footR[key] = lerp(p.footR[key], o.footR[key], k);
  }
  for (const side of SIDES) {
    const one = (a: number | null, b: number | null) => (a === null && b === null ? null : lerp(a ?? p.curl[side], b ?? o.curl[side], k));
    p.index[side] = one(p.index[side], o.index[side]);
    p.thumb[side] = one(p.thumb[side], o.thumb[side]);
    p.curl[side] = lerp(p.curl[side], o.curl[side], k);
    const from = side === 'L' ? p.reachL : p.reachR;
    const next = side === 'L' ? o.reachL : o.reachR;
    if (from) p.reach(side, { ...from, mix: (from.mix ?? 1) * (next ? 1 : 1 - k) });
    if (next) (from ? p.reachOver : p.reach).call(p, side, { ...next, mix: (next.mix ?? 1) * k });
    const aim = o.grips[side] ?? p.grips[side];
    if (aim) p.grip(side, { ...aim, mix: (aim.mix ?? 1) * (o.grips[side] ? k : 1 - k) });
  }
  return o;
}

interface Draw {
  hand: Hand;
  /** The pose it ends in. */
  ready: (p: Pose) => void;
  /** Seconds: the hand has closed on the handle. It leaves for it at 0. */
  on: number;
  /** The thing comes out along its way, from when to when. */
  out: [number, number];
  /** Carried clear through a point (from the chest joint, world axes) on the way to the ready pose: where a long blade leaves its scabbard. */
  via?: { at: V3; elbow?: V3; span: [number, number] };
  /** Once it is clear, the way a blade swings round to where the ready pose has it: where its point goes, in turn. */
  swing?: V3[];
  /** The body goes over into the ready pose, and the hand settles there. */
  body: [number, number];
  into: [number, number];
  /** By when the thing is the hand's own, to point where the ready pose has it. */
  clear: number;
  elbow?: V3;
  /** The side of the handle the wrist comes to (`Reach.from`). */
  from?: V3;
  /** The trunk helps while the hand is at the handle: the chest turned (degrees, + to the character's left) and bowed, the hips turned the other way to bring the thing round, the shoulder rolled forward. */
  turn?: number;
  bow?: number;
  hips?: number;
  shoulder?: number;
  /** The eyes go to it: pitch and yaw of the head. */
  look?: [number, number];
  /** The other hand steadies what keeps the thing: where it holds, in the thing's own axes. */
  steady?: V3;
}

/** `x` is seconds into the draw; `care` 0..1 is how much the eyes help (putting away takes more than taking out). */
function draw(o: Draw): (p: Pose, x: number, care: number) => void {
  const H = o.hand;
  const O = H === 'L' ? 'R' : 'L';
  const go = curve([[0, 0], [o.on * 0.3, 0.12], [o.on * 0.85, 0.96], [o.on, 1]]);
  return (p, x, care) => {
    stand(p);
    const k = smoothstep(o.body[0], o.body[1], x);
    const to = mixPose(p, o.ready, k);
    const ready = H === 'L' ? to.reachL : to.reachR;
    const at = go(x);
    const grab = smoothstep(o.on - 0.09, o.on + 0.02, x);
    const out = smoothstep(o.out[0], o.out[1], x);
    const held = 1 - smoothstep(o.clear, o.clear + 0.22, x);
    const settle = smoothstep(o.into[0], o.into[1], x);
    // the trunk goes with the hand to the handle and comes away as the thing comes out
    const lean = pulse(x, 0, o.on * 0.75, o.out[1] - 0.12, o.out[1] + 0.25);
    const twist = ((o.turn ?? 0) - (o.hips ?? 0)) * 0.5 * lean;
    p.q.Hips.premultiply(ry((o.hips ?? 0) * lean));
    p.q.Spine.premultiply(ry(twist)).multiply(rx((o.bow ?? 0) * 0.5 * lean));
    p.q.Chest.premultiply(ry(twist)).multiply(rx((o.bow ?? 0) * 0.5 * lean));
    p.q[H === 'L' ? 'LeftShoulder' : 'RightShoulder'].premultiply(ry((H === 'L' ? -1 : 1) * (o.shoulder ?? 0) * lean));
    if (o.look) {
      // a glance at it on the way out; putting it away, the eyes stay on the mouth until the point is in
      const last = o.via ? o.via.span[1] : o.out[1];
      const see = pulse(x, 0, o.on * 0.6, lerp(o.out[0], last - 0.1, care), lerp(o.out[1], last + 0.15, care)) * lerp(0.4, 1, care);
      p.q.Neck.multiply(ypr(o.look[0] * 0.4 * see, o.look[1] * 0.4 * see, 0));
      p.q.Head.multiply(ypr(o.look[0] * 0.6 * see, o.look[1] * 0.6 * see, 0));
    }
    const list: Reach[] = [{ at: [0, 0, 0], space: 'carry', out, mix: at, elbow: o.elbow, from: o.from }];
    if (o.via) list.push({ at: o.via.at, space: 'body', elbow: o.via.elbow, hand: held, mix: smoothstep(o.via.span[0], o.via.span[1], x) });
    if (ready) list.push({ ...ready, hand: held, mix: settle });
    else for (const r of list) r.mix = (r.mix ?? 1) * (1 - settle);
    p.reach(H, list[0]);
    p.over[H] = list.slice(1);
    // the fingers open on the way to the handle and close on it
    const open = pulse(x, 0.04, o.on * 0.6, o.on - 0.1, o.on);
    const shut = to.curl[H];
    const index = to.index[H];
    p.fingers(H, lerp(lerp(0.45, 0.14, open), shut, grab), index === null ? null : lerp(shut, index, settle), null);
    // in line with what keeps it until it is clear, then round to where the ready pose points it
    const end = to.grips[H];
    if (o.swing) {
      const keys = end?.up && end.up !== 'other' ? [...o.swing, end.up] : o.swing;
      const f = smoothstep(o.clear, o.into[1] - 0.1, x) * (keys.length - 1);
      const i = Math.min(keys.length - 2, Math.floor(f));
      p.grip(H, { up: keys.length > 1 ? mix3(keys[i], keys[i + 1], f - i) : keys[0], mix: end ? 1 : pulse(x, o.clear - 0.1, o.clear, o.into[0] + 0.1, o.into[1]), stowed: held });
    } else p.grip(H, { ...(end ? { ...end, mix: settle } : {}), stowed: held });
    if (o.steady) {
      const there = pulse(x, 0.02, o.on * 0.8, o.out[1] - 0.1, o.out[1] + 0.2);
      const next = O === 'L' ? p.reachL : p.reachR;
      p.reach(O, { at: o.steady, space: 'carry', hand: -1, mix: there });
      p.over[O] = next ? [next] : [];
      p.curl[O] = lerp(p.curl[O], 0.8, there);
    }
  };
}

const sword = draw({
  hand: 'R',
  ready: (p) => guardArmed(p),
  on: 0.36,
  out: [0.42, 0.72],
  via: { at: [0.34, 0.33, 0.36], elbow: [0.6, -0.6, -0.4], span: [0.6, 0.94] },
  swing: [[0.5, -0.6, 0.3], [0.2, 0, 1]],
  body: [0.5, 1.2],
  into: [0.96, 1.32],
  clear: 0.84,
  elbow: [0.7, -0.3, 0.9],
  from: [0.5, 0.3, 1],
  turn: 22,
  bow: 12,
  hips: -8,
  shoulder: 18,
  look: [22, 24],
  steady: [0, 0.27, 0],
});

const gun = draw({
  hand: 'R',
  ready: (p) => pistol(p, 0, 0),
  on: 0.24,
  out: [0.28, 0.42],
  body: [0.3, 0.78],
  into: [0.4, 0.8],
  clear: 0.42,
  elbow: [0.5, -0.2, -1],
  from: [0.1, 1, -0.3],
  turn: -5,
  shoulder: -8,
  look: [12, -16],
});

const back = draw({
  hand: 'R',
  ready: (p) => guardArmed(p),
  on: 0.42,
  out: [0.48, 0.76],
  via: { at: [0.2, 0.42, 0.42], elbow: [0.7, 0.2, -0.3], span: [0.66, 1.0] },
  swing: [[-0.2, -0.5, -0.85], [-0.3, 0.5, -0.85], [-0.3, 1, 0]],
  body: [0.56, 1.26],
  into: [1.02, 1.38],
  clear: 0.9,
  elbow: [0.8, 0.6, 0.2],
  from: [0.2, 0.4, 1],
  turn: -8,
  bow: 10,
  look: [8, 14],
});

/** A draw run backwards for putting away: [seconds, seconds into the draw] keys. The slow part is finding the mouth. */
export const away = (d: (p: Pose, x: number, care: number) => void, keys: [number, number][], care = 1) => {
  const x = curve(keys);
  return (p: Pose, t: number) => d(p, x(t), care);
};

export const HANDLE: Record<string, ClipDef> = {
  DrawSword: {
    label: 'Draw sword',
    group: 'Fight',
    duration: 1.4,
    loop: false,
    carry: { hand: 'R', points: ['hipL'], holds: ['sword'] },
    into: 'Guard',
    fn: (p, t) => sword(p, t, 0),
  },
  SheatheSword: {
    label: 'Sheathe sword',
    group: 'Fight',
    duration: 2.1,
    loop: false,
    carry: { hand: 'R', points: ['hipL'], holds: ['sword'] },
    from: 'Guard',
    fn: away(sword, [[0, 1.4], [0.5, 0.92], [1.05, 0.72], [1.45, 0.41], [1.62, 0.3], [2.1, 0]]),
  },
  DrawPistol: {
    label: 'Draw pistol',
    group: 'Ranged',
    duration: 0.9,
    loop: false,
    carry: { hand: 'R', points: ['hipR', 'thighR'], holds: ['pistol'] },
    into: 'AimPistol',
    fn: (p, t) => gun(p, t, 0),
  },
  HolsterPistol: {
    label: 'Holster pistol',
    group: 'Ranged',
    duration: 1.4,
    loop: false,
    carry: { hand: 'R', points: ['hipR', 'thighR'], holds: ['pistol'] },
    from: 'AimPistol',
    fn: away(gun, [[0, 0.9], [0.5, 0.44], [0.85, 0.29], [1.0, 0.2], [1.4, 0]]),
  },
  DrawBack: {
    label: 'Draw from the back',
    group: 'Fight',
    duration: 1.45,
    loop: false,
    carry: { hand: 'R', points: ['backR'], holds: ['sword'] },
    into: 'Guard',
    fn: (p, t) => back(p, t, 0),
  },
  SheatheBack: {
    label: 'Sheathe on the back',
    group: 'Fight',
    duration: 2.2,
    loop: false,
    carry: { hand: 'R', points: ['backR'], holds: ['sword'] },
    from: 'Guard',
    fn: away(back, [[0, 1.45], [0.55, 0.98], [1.15, 0.76], [1.55, 0.47], [1.72, 0.34], [2.2, 0]], 0.5),
  },
};
