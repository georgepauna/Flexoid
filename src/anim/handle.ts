import { BONE_NAMES, HelperBone } from '../core/bones';
import { clamp, lerp, smoothstep } from '../core/math';
import type { Hand } from '../hold';
import { HUNG, SLEEVED } from '../carry';
import { ArmPose, curve, FootPose, Pose, Reach, rx, ry, rz, ypr } from './pose';
import { ClipDef } from './gait';
import { guardArmed, hopOver, mix3, mixArm, pulse, REST, stand, swung, V3, weigh } from './story';
import { pistol } from './combat';
import { WEAPONS } from './weapons';

/**
 * Things taken from where the body keeps them and put back: a sword from its scabbard, a pistol from its holster,
 * a blade from across the back. Each goes from standing easy into the pose the thing is used from, and back. The hand
 * is sent to the carry point itself (`space: 'carry'`), so it finds the hilt on every body and whatever the outfit;
 * the thing changes from the body to the hand at the `take` mark, and back at `stow`.
 */

const _to = new Pose();
const _moved = new Pose(), _hung = new Pose();
const ARM = ['Shoulder', 'UpperArm', 'LowerArm', 'Hand'] as const;
const FOOT = ['x', 'y', 'z', 'pitch', 'yaw', 'free', 'knee', 'along'] as const;
const SIDES = ['L', 'R'] as const;

/**
 * Part of the way from the pose `p` has to another: every turn, the hips, the feet and the fingers. An arm the other
 * pose sends to a point is sent there as far as `k`. Gives back that other pose, for what is not mixed here.
 */
export function mixPose(p: Pose, to: (p: Pose) => void, k: number): Pose {
  const o = _to.reset();
  // (posed for the same body, at the same thing)
  (o.size = p.size), (o.work = p.work), (o.manner = p.manner), (o.lens = p.lens);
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

/**
 * How far the cloth the outfit lays over a place is held out of the hand's way (`Pose.aside`) at `x` seconds: swept
 * back between `comes` and `there`, as the hand arrives, and fallen back a third of a second after it `leaves`.
 */
export const heldAside = (x: number, comes: number, there: number, leaves: number): number => smoothstep(comes, there, x) * (1 - smoothstep(leaves, leaves + 0.34, x));

/** A foot taken from one spot to another in a step while k goes 0 → 1: lifted on the way, the toes last off the floor and first on it. */
export function stepTo(f: Required<FootPose>, a: Required<FootPose>, b: Required<FootPose>, k: number, lift = 0.05): void {
  for (const key of FOOT) f[key] = lerp(a[key], b[key], k);
  f.y += hopOver(k, lift);
  f.pitch += 12 * Math.sin(Math.PI * k);
}

interface Draw {
  hand: Hand;
  /** The pose it ends in. */
  ready: (p: Pose) => void;
  /** Seconds: the hand has closed on the handle. It leaves for it at 0. */
  on: number;
  /** The thing comes out along its way, from when to when. */
  out: [number, number];
  /** Carried clear through a point (from the chest joint, world axes) on the way to the ready pose: where a long blade leaves its scabbard. `roll` turns the forearm there (`Reach.roll`). */
  via?: { at: V3; elbow?: V3; span: [number, number]; roll?: number };
  /**
   * Once it is clear, the way a blade swings round to where the ready pose has it: where its point goes, in turn,
   * the first as it leaves what kept it. `swung` is when it is round (default a tenth of a second before the hand
   * has settled), `whip` how far past the last it goes before it comes back to it, as a share of the last turn.
   */
  swing?: V3[];
  /** And where its front (its edge, a shield's face) goes with that, a key to a key of `swing`: for a ready pose that says it. Left out, it is all the while where the ready pose has it. */
  face?: V3[];
  swung?: number;
  whip?: number;
  /**
   * Putting it away, the way home where that is not the way out backwards: a point to go through and a swing of its
   * own, both written as `via` and `swing` are (in the order of the draw), and when the blade is round. A draw that
   * cuts out and round at shoulder height comes home low, the point dropping past the knee to the mouth.
   */
  home?: { via?: Draw['via']; swing?: V3[]; swung?: number };
  /** The body goes over into the ready pose, and the hand settles there. */
  body: [number, number];
  into: [number, number];
  /** When the thing is free of what kept it, and how long it then takes to be the hand's own, pointing where the swing or the ready pose has it (default 0.22 s). */
  clear: number;
  free?: number;
  /** Where the elbow points with the hand on the handle, and at the end of the pull where that is elsewhere. */
  elbow?: V3;
  elbowOut?: V3;
  /** The side of the handle the wrist comes to (`Reach.from`). */
  from?: V3 | 'arm';
  /** How far the hand turns to lie along the handle (`Reach.hand`, default 1). Less for a thing an arm that hangs lies on as it comes, and which turns into the hand as it leaves. */
  lie?: number;
  /** The thing hangs in plain sight, outside whatever the outfit lays over the place: nothing is held aside for the hand. */
  bare?: boolean;
  /** The trunk helps while the hand is at the handle: the chest turned (degrees, + to the character's left) and bowed, the hips turned the other way to bring the thing round, the shoulder rolled forward. */
  turn?: number;
  bow?: number;
  hips?: number;
  shoulder?: number;
  /**
   * The body makes room for the hand as it goes for the handle: the shoulder lifted to bring the elbow up behind the
   * thing (`shrug`, degrees), the weight onto the foot of the other side (`weigh`; 1 is all of it), the knees giving
   * by `dip` leg lengths.
   */
  shrug?: number;
  weight?: number;
  dip?: number;
  /** The eyes go to it: pitch and yaw of the head. */
  look?: [number, number];
  /** The other hand steadies what keeps the thing: where it holds, in the thing's own axes. */
  steady?: V3;
  /** Where the other hand has nothing to steady, it waits here for the thing (from the chest joint, world axes) and goes on from here to its place in the ready pose. */
  meet?: { at: V3; elbow?: V3; roll?: number };
  /** Or it has no part in it, and swings against the turn of the trunk: its pose with the hand at the handle. */
  other?: ArmPose;
  /**
   * What keeps the thing is turned to meet the hand that takes it, by the other hand where that holds it (`steady`):
   * the bone it hangs on and its turn at the full tilt (pitch, yaw and roll in degrees). A scabbard that hangs steep
   * is laid level, so the blade leaves it forward and not up past the face.
   */
  tilt?: { bone: HelperBone; to: V3 };
  /** The feet go over to the ready pose in a step each: from when to when, left and right. Left out, they go with the body. */
  steps?: { L: [number, number]; R: [number, number] };
  /**
   * The other hand comes to its place in the ready pose later than the body goes over: from when to when. For a
   * blade that is turned over before the body on its way up, where a fist that rose with the body would be in its way.
   */
  wait?: [number, number];
}

/**
 * `x` is seconds into the draw; `care` 0..1 is how much the eyes help (putting away takes more than taking out).
 * `back` says the draw is being run backwards to put the thing away: the other hand is then on what keeps it before
 * the thing comes, and not only until it has left.
 */
function draw(o: Draw): (p: Pose, x: number, care: number, back?: boolean) => void {
  const H = o.hand;
  const O = H === 'L' ? 'R' : 'L';
  const go = curve([[0, 0], [o.on * 0.3, 0.12], [o.on * 0.85, 0.96], [o.on, 1]]);
  const _l = { ...new Pose().footL }, _r = { ...new Pose().footR };
  const swung = o.swung ?? o.into[1] - 0.1;
  const whip = o.whip ? curve([[o.clear, 0], [swung, 1 + o.whip], [swung + 0.22, 1]]) : (x: number) => smoothstep(o.clear, swung, x);
  return (p, x, care, back = false) => {
    stand(p);
    Object.assign(_l, p.footL);
    Object.assign(_r, p.footR);
    const k = smoothstep(o.body[0], o.body[1], x);
    const to = mixPose(p, o.ready, k);
    const home = back ? o.home : undefined;
    const via = home?.via ?? o.via;
    const swing = home?.swing ?? o.swing;
    if (o.steps) {
      // a step with each foot, the hips over the one that stands and giving as the other lands
      const kl = smoothstep(o.steps.L[0], o.steps.L[1], x), kr = smoothstep(o.steps.R[0], o.steps.R[1], x);
      stepTo(p.footL, _l, to.footL, kl);
      stepTo(p.footR, _r, to.footR, kr);
      // the weight is on the other foot before one leaves the ground, and comes back as it lands
      const [l0, l1] = o.steps.L, [r0, r1] = o.steps.R;
      const onL = pulse(x, Math.max(0, r0 - 0.14), r0 + 0.04, r1 - 0.08, r1 + 0.08), onR = pulse(x, Math.max(0, l0 - 0.14), l0 + 0.04, l1 - 0.08, l1 + 0.08);
      p.hipsOffset.x += 0.085 * (onL - onR);
      p.hipsOffset.z += (to.footL.z - _l.z) * 0.3 * onL * kl + (to.footR.z - _r.z) * 0.3 * onR * kr;
      p.hipsOffset.y -= 0.014 * (pulse(x, o.steps.L[1] - 0.06, o.steps.L[1] + 0.02, o.steps.L[1] + 0.04, o.steps.L[1] + 0.2) + pulse(x, o.steps.R[1] - 0.06, o.steps.R[1] + 0.02, o.steps.R[1] + 0.04, o.steps.R[1] + 0.2));
    }
    // the other hand on what keeps the thing: there before the hand that takes it, and until the thing has left
    const hold = o.steady ? smoothstep(0.02, o.on * 0.6, x) * (1 - (back ? smoothstep(o.clear + 0.12, o.into[1], x) : smoothstep(o.out[1] - 0.02, o.out[1] + 0.22, x))) : 0;
    if (o.tilt) {
      // laid level as the hand comes for it; let go once the thing is out, it swings back and hangs still
      const since = x - o.out[1];
      const up = smoothstep(o.on * 0.35, o.on * 0.9, x);
      const tilt = back ? up * (1 - smoothstep(o.clear + 0.2, o.into[1] - 0.05, x)) : since < 0 ? up : Math.exp(-6 * since) * Math.cos(9 * since) * (1 - smoothstep(o.into[1] - 0.25, o.into[1], x));
      p.q[o.tilt.bone].copy(ypr(o.tilt.to[0] * tilt, o.tilt.to[1] * tilt, o.tilt.to[2] * tilt));
      // the hand that has drawn is still where the blade left: by what kept it as it was held, not as it swings
      if (!back && since > 0) p.carryTurn = { bone: o.tilt.bone, q: ypr(o.tilt.to[0], o.tilt.to[1], o.tilt.to[2]) };
    }
    p.aside = o.bare ? 0 : heldAside(x, o.on * 0.1, o.on * 0.75, o.out[1] + 0.04);
    const ready = H === 'L' ? to.reachL : to.reachR;
    const at = go(x);
    const grab = smoothstep(o.on - 0.09, o.on + 0.02, x);
    const out = smoothstep(o.out[0], o.out[1], x);
    const held = 1 - smoothstep(o.clear, o.clear + (o.free ?? 0.22), x);
    const settle = smoothstep(o.into[0], o.into[1], x);
    // the trunk goes with the hand to the handle and comes away as the thing comes out
    // putting it away the trunk is over the mouth before the point comes to it
    const lean = back && o.home ? pulse(x, 0, o.on * 0.75, o.out[1] + 0.08, o.out[1] + 0.42) : pulse(x, 0, o.on * 0.75, o.out[1] - 0.12, o.out[1] + 0.25);
    const twist = ((o.turn ?? 0) - (o.hips ?? 0)) * 0.5 * lean;
    p.q.Hips.premultiply(ry((o.hips ?? 0) * lean));
    p.q.Spine.premultiply(ry(twist)).multiply(rx((o.bow ?? 0) * 0.5 * lean));
    p.q.Chest.premultiply(ry(twist)).multiply(rx((o.bow ?? 0) * 0.5 * lean));
    const s = H === 'L' ? -1 : 1;
    p.q[H === 'L' ? 'LeftShoulder' : 'RightShoulder'].premultiply(ry(s * (o.shoulder ?? 0) * lean)).multiply(rz(-s * (o.shrug ?? 0) * lean));
    weigh(p, s * (o.weight ?? 0) * lean);
    p.hipsOffset.y -= (o.dip ?? 0) * lean;
    if (o.look) {
      // a glance at it on the way out; putting it away, the eyes stay on the mouth until the point is in
      const last = via ? via.span[1] : o.out[1];
      const see = pulse(x, 0, o.on * 0.6, lerp(o.out[0], last - 0.1, care), lerp(o.out[1], last + 0.15, care)) * lerp(0.4, 1, care);
      p.q.Neck.multiply(ypr(o.look[0] * 0.4 * see, o.look[1] * 0.4 * see, 0));
      p.q.Head.multiply(ypr(o.look[0] * 0.6 * see, o.look[1] * 0.6 * see, 0));
    }
    const list: Reach[] = [{ at: [0, 0, 0], space: 'carry', out, mix: at, elbow: o.elbow && o.elbowOut ? mix3(o.elbow, o.elbowOut, out) : o.elbow, from: o.from, ...(o.lie === undefined ? {} : { hand: o.lie }) }];
    if (via) list.push({ at: via.at, space: 'body', elbow: via.elbow, hand: held, from: o.from, mix: smoothstep(via.span[0], via.span[1], x), ...(via.roll === undefined ? {} : { roll: via.roll }) });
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
    if (swing) {
      const keys = end && Array.isArray(end.up) ? [...swing, end.up] : swing;
      // past the last by a share of the last turn, and back; home in one even turn
      const w = home?.swing ? smoothstep(o.clear, home.swung ?? swung, x) : whip(x);
      const f = Math.min(w, 1) * (keys.length - 1) + Math.max(0, w - 1);
      const i = Math.max(0, Math.min(keys.length - 2, Math.floor(f)));
      const front = end && Array.isArray(end.fwd) ? end.fwd : null, face = (j: number): V3 => o.face?.[j] ?? front!;
      p.grip(H, { up: keys.length > 1 ? mix3(keys[i], keys[i + 1], f - i) : keys[0], ...(front ? { fwd: mix3(face(i), face(i + 1), f - i), firm: end!.firm } : {}), mix: end ? 1 : pulse(x, o.clear - 0.1, o.clear, o.into[0] + 0.1, o.into[1]), stowed: held });
    } else p.grip(H, { ...(end ? { ...end, mix: settle } : {}), stowed: held });
    if (o.wait) {
      const up = O === 'L' ? p.reachL : p.reachR, at = O === 'L' ? to.reachL : to.reachR;
      if (up && at) up.mix = (at.mix ?? 1) * smoothstep(o.wait[0], o.wait[1], x);
    }
    if (o.steady) {
      const next = O === 'L' ? p.reachL : p.reachR;
      p.reach(O, { at: o.steady, space: 'carry', hand: -smoothstep(0.5, 1, hold), mix: hold });
      p.over[O] = next ? [{ ...next, mix: (next.mix ?? 1) * (1 - hold) }] : [];
      p.curl[O] = lerp(p.curl[O], 0.85, hold);
    } else if (o.meet) {
      // up before the body while the other hand is still at the handle, and on to the thing as it comes
      const next = O === 'L' ? p.reachL : p.reachR;
      p.reach(O, { ...o.meet, space: 'body', mix: smoothstep(0.02, o.on * 1.1, x) * (next ? 1 : 1 - settle) });
      p.over[O] = next ? [next] : [];
    } else if (o.other) {
      // its move away from hanging, on top of what the ready pose asks of that arm: the draw ends in that pose
      _moved.arm(O, mixArm(REST, o.other, pulse(x, 0.06, o.on, o.out[1] - 0.04, o.out[1] + 0.42)));
      _hung.arm(O, REST);
      for (const part of ARM) {
        const n = `${O === 'L' ? 'Left' : 'Right'}${part}` as const;
        p.q[n].premultiply(_hung.q[n].invert()).premultiply(_moved.q[n]);
      }
    }
  };
}

const sword = draw({
  hand: 'R',
  ready: (p) => guardArmed(p),
  on: 0.36,
  out: [0.42, 0.72],
  via: { at: [0.34, 0.2, 0.5], elbow: [0.9, -0.4, -0.3], span: [0.72, 0.96] },
  swing: [[0.4, -0.35, -0.85], [0.95, -0.15, 0.1], [0.45, 0.15, 0.9], [-0.1, 0.55, 0.85]],
  swung: 1.12,
  whip: 0.25,
  home: { via: { at: [0.12, -0.06, 0.4], elbow: [0.6, -1, -0.2], span: [0.72, 0.94] }, swing: [[0.4, -0.35, -0.85], [0.3, -0.9, -0.25], [0.1, -0.62, 0.78]], swung: 1.16 },
  body: [0.3, 1.1],
  into: [0.74, 1.22],
  clear: 0.72,
  free: 0.14,
  elbow: [0.7, -0.3, 0.9],
  elbowOut: [0.9, -0.5, -0.3],
  from: 'arm',
  turn: 22,
  bow: 12,
  hips: -8,
  shoulder: 18,
  look: [22, 24],
  steady: [0, 0.17, 0],
  tilt: { bone: 'LeftHipGear', to: [34, -18, 0] },
  steps: { L: [0.06, 0.34], R: [0.44, 0.72] },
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
  shrug: 10,
  weight: 0.45,
  dip: 0.012,
  look: [12, -16],
  meet: { at: [0.02, 0.0, 0.2], elbow: [0.7, -1, -0.2], roll: 40 },
});

// A dagger hangs at the hip of the hand that draws it, hilt up and raked forward. The hand is turned over to take it,
// thumb down to the guard and the elbow out behind, so that the blade leaves past the thumb as it does a fist
// that fights with it; it is lifted its own length, which is all there is to clear, and turned up into the guard.
const KNIFE: Draw = {
  hand: 'R',
  ready: (p) => guardArmed(p),
  on: 0.3,
  out: [0.36, 0.5],
  // turned over before the belly, palm down, on its way up: the blade comes round with the fist, its point across the front and never at the body
  via: { at: [0.11, -0.03, 0.24], elbow: [1, -0.4, -0.3], span: [0.5, 0.72], roll: -80 },
  swing: [[-0.1, -0.9, -0.42], [0.4, -0.9, -0.05], [0.9, -0.35, 0.1], [0.85, 0.5, 0.2]],
  swung: 0.94,
  body: [0.34, 0.94],
  into: [0.64, 0.98],
  clear: 0.5,
  free: 0.06,
  // the elbow behind and out, the wrist at the outer back of the hilt: as far as a forearm turns, and no further
  elbow: [0.5, 0, 1],
  from: [0.7, 0, -0.7],
  turn: -6,
  shoulder: -6,
  shrug: 12,
  dip: 0.01,
  look: [10, -14],
  other: { ...REST, swing: 8, raise: -62 },
  wait: [0.74, 1.02],
  steps: { L: [0.04, 0.3], R: [0.6, 0.84] },
};
const knife = draw(KNIFE);

/** The same draw for the hand of the other side. */
const other = (d: Draw): Draw => ({ ...d, hand: d.hand === 'L' ? 'R' : 'L', swing: d.swing?.map(([x, y, z]): V3 => [-x, y, z]), face: d.face?.map(([x, y, z]): V3 => [-x, y, z]) });

// A dagger from each hip, both hands at once: each arm as the one alone, over a trunk that leans to neither.
const pair = (() => {
  const each: Draw = { ...KNIFE, turn: 0, shoulder: -4, shrug: 8, look: [12, 0], other: undefined, wait: undefined };
  const right = draw(each), left = draw(other(each)), o = new Pose();
  return (p: Pose, x: number, care: number, back = false): void => {
    o.reset();
    (o.size = p.size), (o.work = p.work), (o.manner = p.manner), (o.lens = p.lens);
    left(o, x, care, back);
    right(p, x, care, back);
    for (const part of ARM) p.q[`Left${part}`].copy(o.q[`Left${part}`]);
    p.reachL = o.reachL;
    p.over.L = o.over.L;
    p.grips.L = o.grips.L;
    p.fingers('L', o.curl.L, o.index.L, o.thumb.L);
  };
})();

// The scabbard on the back is a cup for the point with an open tray above it (parts/back.ts): the hilt is pulled up
// along the tray as far as an arm goes, which clears the cup, the blade is lifted out of the tray with its point
// let down behind the shoulder, and brought forward past the ear into the guard. Putting away it is laid in the tray
// and slid home.
const back = draw({
  hand: 'R',
  ready: (p) => guardArmed(p),
  on: 0.42,
  out: [0.48, 0.7],
  via: { at: [0.3, 0.3, 0.38], elbow: [0.8, 0, -0.3], span: [0.68, 1.0] },
  swing: [[-0.5, -0.55, -0.65], [0.1, 0.5, -0.85], [0.12, 1, 0.1]],
  body: [0.56, 1.26],
  into: [1.02, 1.38],
  clear: 0.7,
  elbow: [0.8, 0.6, 0.2],
  from: [0.2, 0.4, 1],
  turn: -8,
  bow: 10,
  look: [8, 14],
  // tugged a little forward and out over the shoulder, so the hilt is beside the head and not behind it
  tilt: { bone: 'BackGear', to: [14, 0, 10] },
  // the other hand at the baldric where it crosses the body
  meet: { at: [0.05, -0.1, 0.15], elbow: [0.7, -1, -0.2], roll: 30 },
});

/** How a thing off the belt is carried, and one about to be hung back: in the fist of an arm that hangs, its top to the front. */
export function carried(p: Pose): void {
  stand(p);
  p.fingers('R', 0.6);
}

// behind the hip, where an arm that hangs all but has it: the hand lies on the thing as it comes, lifts it off and lets the arm hang with it
const hung = draw({
  hand: 'R',
  ready: carried,
  on: 0.34,
  out: [0.4, 0.6],
  body: [0.5, 0.95],
  into: [0.64, 1.02],
  clear: 0.6,
  free: 0.3,
  elbow: [0.6, -0.3, -1],
  elbowOut: [0.8, 0.1, -1],
  lie: 0.3,
  bare: true,
  turn: -10,
  hips: 3,
  bow: 2,
  shoulder: -10,
  shrug: 8,
  weight: 0.5,
  dip: 0.005,
  look: [24, -50],
  other: { raise: -66, swing: 5, elbow: 32, twist: -6 },
});

/**
 * A slate out of its sleeve: on the flat of the hand before the belly, tipped to the eyes, where `TakeNotes` has its
 * board on the other hand (a take is written for the right hand and played by the hand of the thing's own side).
 */
export function heldSlate(p: Pose): void {
  stand(p);
  // where the slate's top and its face go, and its hand from the chest: `TakeNotes`' own, mirrored
  const U: V3 = [0.21, 0.57, 0.79], F: V3 = [-0.15, 0.82, -0.55];
  const at = (x: number, y: number, z: number): V3 => [-0.02 + (-0.96 * x - 0.21 * y + 0.15 * z) / p.size, -0.04 + (0.57 * y + 0.82 * z) / p.size, 0.285 + (-0.26 * x + 0.79 * y - 0.55 * z) / p.size];
  p.arm('R', { ...REST, wrist: [45, 0, 0], shrug: 3 });
  p.reach('R', { at: at(-0.05, -0.02, 0.0096), space: 'body', point: 'grip', elbow: [0.7, -1, -0.1], roll: 88 });
  p.grip('R', { up: U, fwd: F, flat: 1 });
  p.fingers('R', 0.08);
  p.head(20, -7, 0);
}

// in a sleeve behind the hip, its face out: the hand comes in level from the front of it, its back to the hip and its
// fingers toward the spine behind the slate, lifts it out and turns it up before the body as it comes round
const slate = draw({
  hand: 'R',
  ready: heldSlate,
  on: 0.5,
  out: [0.56, 0.8],
  // out round the side of the body on the open hand, as a tray is carried, and in before the belly
  via: { at: [0.37, -0.1, 0.06], elbow: [0.2, -1, -0.3], span: [0.78, 1.1], roll: 80 },
  body: [0.7, 1.4],
  into: [1.02, 1.56],
  clear: 0.8,
  free: 0.3,
  elbow: [0.6, -0.6, 0.5],
  elbowOut: [0.8, -0.6, 0.1],
  from: [0.77, 0, 0.64],
  bare: true,
  turn: -12,
  hips: 4,
  bow: 2,
  shoulder: -10,
  weight: 0.5,
  dip: 0.005,
  look: [26, -52],
  other: { raise: -66, swing: 6, elbow: 34, twist: -6 },
});

/** A stance as the pose a draw ends in: the one place each of its hands goes to is where a draw looks for it. */
const stance = (name: string) => (p: Pose): void => {
  WEAPONS[name].fn(p, 0, 0);
  for (const side of SIDES) {
    const r = p.over[side].shift();
    if (r) p.reach(side, r);
  }
};

// An axe in its ring behind the hip hangs as what is on the belt does and is lifted off as that is, some way up its haft;
// from there it comes up at the side of the body, its head going forward over the fist into the guard.
const axe = draw({
  hand: 'R',
  ready: (p) => guardArmed(p),
  on: 0.32,
  out: [0.38, 0.54],
  via: { at: [0.42, -0.2, 0.12], elbow: [0.6, -0.5, -1], span: [0.54, 0.8] },
  swing: [[0.1, 0.9, -0.2], [0.2, 1, 0.3]],
  body: [0.36, 1.0],
  into: [0.7, 1.08],
  clear: 0.54,
  free: 0.2,
  elbow: [0.6, -0.3, -1],
  elbowOut: [0.8, 0.1, -1],
  lie: 0.3,
  bare: true,
  turn: -10,
  hips: 3,
  bow: 4,
  weight: 0.3,
  shoulder: -10,
  shrug: -4,
  dip: 0.024,
  look: [20, -40],
  steps: { L: [0.06, 0.32], R: [0.56, 0.82] },
});

// A shield on its strap across the back is hitched round to the side of the arm that carries it, by the other hand at the
// strap; the arm goes behind the back to the bar, low, and brings the board out round its own side with its face outward all the way.
const shield = draw({
  hand: 'L',
  ready: stance('CarryShield'),
  on: 0.42,
  out: [0.46, 0.62],
  via: { at: [0.5, -0.2, -0.08], elbow: [0.7, -0.4, -1], span: [0.58, 0.88] },
  swing: [[0, 1, -0.1], [0.05, 1, 0]],
  face: [[0.1, 0, -1], [0.95, 0, -0.3]],
  body: [0.5, 1.15],
  into: [0.84, 1.28],
  clear: 0.6,
  free: 0.35,
  elbow: [1, -1, 0],
  lie: 0,
  bare: true,
  turn: 14,
  hips: -4,
  bow: 6,
  shoulder: 6,
  weight: 0.4,
  dip: 0.008,
  look: [10, 30],
  tilt: { bone: 'BackGear', to: [24, -10, 45] },
  meet: { at: [0.02, -0.02, 0.17], elbow: [0.7, -1, -0.2], roll: 30 },
});

// A staff slung over the other shoulder stands its foot behind the hip of the hand that takes it: unhooked backwards,
// swung upright as it comes round the side, and carried.
const pole = draw({
  hand: 'R',
  ready: stance('CarryStaff'),
  on: 0.36,
  out: [0.42, 0.6],
  via: { at: [0.42, -0.22, 0], elbow: [0.5, -0.5, -1], span: [0.58, 0.9] },
  swing: [[0.5, 0.86, 0], [0.1, 1, -0.05]],
  body: [0.46, 1.1],
  into: [0.82, 1.24],
  clear: 0.58,
  free: 0.3,
  elbow: [0.6, -0.3, -1],
  lie: 0.5,
  bare: true,
  turn: -12,
  hips: 4,
  bow: 3,
  shoulder: -10,
  weight: 0.4,
  look: [16, -36],
  meet: { at: [0.06, -0.06, 0.16], elbow: [0.7, -1, -0.2], roll: 30 },
});

// A crossbow hangs nose down with its butt over the shoulder: taken by the grip from above, lifted, and brought round on
// the outside with the arm out and its palm down, the nose going round from the ground to ahead. (Straight over the
// shoulder the hand would pass so near the joint that the arm turns inside out.)
const bow = draw({
  hand: 'R',
  ready: stance('CarryCrossbow'),
  on: 0.44,
  out: [0.5, 0.7],
  via: { at: [0.48, 0.34, 0.24], elbow: [0.6, -0.8, 0.2], span: [0.6, 1.04] },
  swing: [[0, 0.3, 1], [0.05, 0.4, 0.9], [-0.1, 0.8, 0.5]],
  face: [[-0.25, -1, -0.1], [-0.95, -0.3, 0.1], [-0.65, -0.15, 0.75]],
  body: [0.56, 1.26],
  into: [1.0, 1.42],
  clear: 0.7,
  free: 0.5,
  elbow: [0.6, 0.9, 0.2],
  lie: 0.4,
  turn: -8,
  bow: 10,
  shoulder: 10,
  look: [8, 14],
  tilt: { bone: 'BackGear', to: [10, 0, 8] },
  meet: { at: [0.05, -0.12, 0.2], elbow: [0.7, -1, -0.2], roll: 30 },
});

/** A draw run backwards for putting away: [seconds, seconds into the draw] keys. The slow part is finding the mouth. */
export const away = (d: (p: Pose, x: number, care: number, back?: boolean) => void, keys: [number, number][], care = 1) => {
  const x = curve(keys);
  return (p: Pose, t: number) => d(p, x(t), care, true);
};

export const HANDLE: Record<string, ClipDef> = {
  DrawSword: {
    label: 'Draw sword',
    group: 'Fight',
    duration: 1.4,
    loop: false,
    carry: { hand: 'R', points: ['hipL'], holds: ['sword', 'mace'] },
    into: 'Guard',
    fn: (p, t) => sword(p, t, 0),
  },
  DrawCut: {
    label: 'Draw and cut',
    group: 'Fight',
    duration: 1.7,
    loop: false,
    carry: { hand: 'R', points: ['hipL'], holds: ['sword'] },
    into: 'Guard',
    fn: (() => {
      // the blade is not brought to a guard and then used: it leaves the mouth of the scabbard already on its way, goes flat across
      // in front of the chest over a long step, and is held there a moment before it comes back to the guard
      const x = curve([[0, 0], [0.12, 0.1], [0.32, 0.36], [0.4, 0.44], [0.58, 0.66], [0.7, 0.72], [1.7, 0.72]]);
      const swing = curve([[0, 0], [0.5, 0], [0.58, 0.18], [0.66, 0.88], [0.72, 1.04], [0.86, 1], [1.7, 1]]);
      const A: V3 = [-0.1, 0.02, 0.5], B: V3 = [0.12, 0.13, 0.68], C: V3 = [0.5, 0.16, 0.34];
      const cut = (p: Pose, t: number) => {
        const s = swing(t), on = clamp(s, 0, 1), two = mix3(mix3(A, B, on), mix3(B, C, on), on);
        stand(p);
        p.hips(0, -0.17 * smoothstep(0.42, 0.7, t), 0.16 * smoothstep(0.42, 0.76, t), 8, lerp(20, -26, on), 0);
        p.spine(9, lerp(18, -30, s), 0);
        p.head(-6, lerp(-20, 44, on), 0);
        p.arm('R', { ...REST, shrug: 5 });
        p.reach('R', { at: two, space: 'body', elbow: [lerp(0.4, 0.7, on), -1, -0.2], roll: lerp(-62, -30, on) });
        p.grip('R', swung(mix3(mix3([0.95, -0.12, 0.2], [0.35, 0, 1.2], on), mix3([0.35, 0, 1.2], [-0.72, 0.1, 0.7], on), on), [0, -1, 0]));
        // the other hand has drawn the scabbard back from the blade, and stays with it
        p.arm('L', mixArm(REST, { raise: -58, swing: -26, elbow: 74, twist: 6 }, 1));
        p.fingers('R', 1).fingers('L', 0.8);
        p.foot('L', { x: 0.07, z: 0.02 + 0.55 * smoothstep(0.42, 0.66, t), y: hopOver((t - 0.42) / 0.24, 0.06), yaw: 4 });
        p.foot('R', { x: -0.1, z: -0.13 * smoothstep(0.3, 0.5, t), yaw: 34, pitch: 30 * on });
      };
      return (p: Pose, t: number) => {
        sword(p, x(t), 0);
        const k = smoothstep(0.42, 0.62, t);
        if (k > 0) mixPose(p, (o) => cut(o, t), k);
        const home = smoothstep(1.16, 1.6, t);
        if (home > 0) {
          mixPose(p, (o) => guardArmed(o), home);
          p.footL.y = Math.max(p.footL.y, hopOver((t - 1.2) / 0.32, 0.05));
        }
      };
    })(),
  },
  SheatheSword: {
    label: 'Sheathe sword',
    group: 'Fight',
    duration: 2.1,
    loop: false,
    carry: { hand: 'R', points: ['hipL'], holds: ['sword', 'mace'] },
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
  BeltTake: {
    label: 'Take from the belt',
    group: 'Act',
    duration: 1.1,
    loop: false,
    carry: { hand: 'R', points: ['hipR'], holds: HUNG },
    fn: (p, t) => hung(p, t, 0.5),
  },
  BeltPut: {
    label: 'Hang on the belt',
    group: 'Act',
    duration: 1.5,
    loop: false,
    carry: { hand: 'R', points: ['hipR'], holds: HUNG },
    fn: away(hung, [[0, 1.1], [0.4, 0.72], [0.74, 0.6], [1.0, 0.38], [1.14, 0.28], [1.5, 0]]),
  },
  SlateTake: {
    label: 'Take slate from its sleeve',
    group: 'Act',
    duration: 1.65,
    loop: false,
    carry: { hand: 'R', points: ['hipR'], holds: SLEEVED },
    fn: (p, t) => slate(p, t, 0.6),
  },
  SlatePut: {
    label: 'Put slate in its sleeve',
    group: 'Act',
    duration: 2.05,
    loop: false,
    carry: { hand: 'R', points: ['hipR'], holds: SLEEVED },
    fn: away(slate, [[0, 1.65], [0.62, 1.04], [1.06, 0.8], [1.4, 0.5], [1.54, 0.4], [2.05, 0]]),
  },
  DrawDagger: {
    label: 'Draw dagger',
    group: 'Fight',
    duration: 1.05,
    loop: false,
    carry: { hand: 'R', points: ['hipR'], holds: ['dagger'] },
    into: 'Guard',
    fn: (p, t) => knife(p, t, 0),
  },
  SheatheDagger: {
    label: 'Sheathe dagger',
    group: 'Fight',
    duration: 1.6,
    loop: false,
    carry: { hand: 'R', points: ['hipR'], holds: ['dagger'] },
    from: 'Guard',
    fn: away(knife, [[0, 1.05], [0.5, 0.6], [0.95, 0.5], [1.15, 0.34], [1.28, 0.25], [1.6, 0]]),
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
    fn: away(back, [[0, 1.45], [0.55, 0.98], [1.15, 0.7], [1.55, 0.47], [1.72, 0.34], [2.2, 0]], 0.5),
  },
  DrawDaggers: {
    label: 'Draw two daggers',
    group: 'Fight',
    duration: 1.05,
    loop: false,
    carry: { hand: 'R', points: ['hipR'], holds: ['dagger'], both: true },
    into: 'Guard',
    fn: (p, t) => pair(p, t, 0),
  },
  SheatheDaggers: {
    label: 'Sheathe two daggers',
    group: 'Fight',
    duration: 1.6,
    loop: false,
    carry: { hand: 'R', points: ['hipR'], holds: ['dagger'], both: true },
    from: 'Guard',
    fn: away(pair, [[0, 1.05], [0.5, 0.6], [0.95, 0.5], [1.15, 0.34], [1.28, 0.25], [1.6, 0]]),
  },
  DrawAxe: {
    label: 'Draw axe',
    group: 'Fight',
    duration: 1.15,
    loop: false,
    carry: { hand: 'R', points: ['hipR'], holds: ['axe'] },
    into: 'Guard',
    fn: (p, t) => axe(p, t, 0),
  },
  StowAxe: {
    label: 'Hang up axe',
    group: 'Fight',
    duration: 1.7,
    loop: false,
    carry: { hand: 'R', points: ['hipR'], holds: ['axe'] },
    from: 'Guard',
    fn: away(axe, [[0, 1.15], [0.62, 0.55], [0.94, 0.535], [1.2, 0.36], [1.34, 0.26], [1.7, 0]]), // (the foot is down before the hand looks for the ring)
  },
  DrawShield: {
    label: 'Take shield from the back',
    group: 'Fight',
    duration: 1.35,
    loop: false,
    carry: { hand: 'L', points: ['backL'], holds: ['shield'] },
    into: 'CarryShield',
    fn: (p, t) => shield(p, t, 0),
  },
  StowShield: {
    label: 'Sling shield on the back',
    group: 'Fight',
    duration: 2.1,
    loop: false,
    carry: { hand: 'L', points: ['backL'], holds: ['shield'] },
    from: 'CarryShield',
    fn: away(shield, [[0, 1.35], [0.6, 0.84], [1.15, 0.6], [1.5, 0.46], [1.66, 0.34], [2.1, 0]], 0.4),
  },
  DrawStaff: {
    label: 'Take staff from the back',
    group: 'Fight',
    duration: 1.35,
    loop: false,
    carry: { hand: 'R', points: ['backR'], holds: ['staff'] },
    into: 'CarryStaff',
    fn: (p, t) => pole(p, t, 0),
  },
  StowStaff: {
    label: 'Sling staff on the back',
    group: 'Fight',
    duration: 1.95,
    loop: false,
    carry: { hand: 'R', points: ['backR'], holds: ['staff'] },
    from: 'CarryStaff',
    fn: away(pole, [[0, 1.35], [0.55, 0.84], [1.05, 0.58], [1.4, 0.4], [1.55, 0.28], [1.95, 0]], 0.5),
  },
  DrawCrossbow: {
    label: 'Take crossbow from the back',
    group: 'Ranged',
    duration: 1.5,
    loop: false,
    sized: true,
    carry: { hand: 'R', points: ['backR'], holds: ['crossbow'] },
    into: 'CarryCrossbow',
    fn: (p, t) => bow(p, t, 0),
  },
  StowCrossbow: {
    label: 'Sling crossbow on the back',
    group: 'Ranged',
    duration: 2.3,
    loop: false,
    sized: true,
    carry: { hand: 'R', points: ['backR'], holds: ['crossbow'] },
    from: 'CarryCrossbow',
    fn: away(bow, [[0, 1.5], [0.6, 1.02], [1.2, 0.7], [1.6, 0.48], [1.76, 0.36], [2.3, 0]], 0.5),
  },
};
