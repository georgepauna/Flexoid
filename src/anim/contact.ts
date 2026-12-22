import { Quaternion, Vector3 } from 'three';
import { hipSkin, HipSkin } from '../body/hip';
import { BONE_COUNT, BONE_INDEX, BONE_NAMES, BONE_PARENT, BoneName, Skin, TURN_BONES } from '../core/bones';
import { armTurn } from '../core/turn';
import { Rig } from '../core/rig';
import { Tube } from '../core/tube';
import { gripFrame, Hand } from '../hold';
import type { TossWay } from '../works';
import type { ClipToss } from './gait';
import { Frame } from './pose';

type V3 = [number, number, number];

/** What a clip sits the body on, for a game that brings the chair, the vehicle or the mount. */
export interface SeatInfo {
  /** 'chair': a seat with the feet on the floor in front of it. 'ground': the floor itself. 'saddle': astride, with the feet off the ground. */
  on: 'chair' | 'ground' | 'saddle';
  /** What the clip was drawn for, in a few words. */
  thing: string;
  /** The hands are on a wheel: its middle and radius are worked out for each body. */
  wheel?: boolean;
  /** The hands work at a desk or a table: the middle of the paper on its top (left, up, ahead), in metres for a 1.75 m figure. `ClipContacts.desk` has it for each body. */
  desk?: V3;
}

/**
 * Where one character touches what it sits on in a clip, in its own space: metres from the spot on the floor
 * it stands on, x to its left, y up, z ahead (`flexoid.object`'s space; in a loaded file, the scene's root).
 * Taken at the start of the loop, from the bare body: clothes add their thickness.
 */
export interface ClipContacts {
  /** The top of the seat under the middle of the hips: a chair's seat, the saddle, the floor. */
  seat: V3;
  /** A chair: how far forward of `seat` the thighs lie on it. A seat this deep ends at the back of the knees. */
  depth?: number;
  /** A saddle: how far the seat goes up and down from `seat` over the loop. */
  bounce?: number;
  /** A chair: the hindmost point of the back, where a backrest would meet it. */
  back?: V3;
  /** Under each foot, on its sole: below the ankle, and below the ball of the foot (where a pedal or a stirrup goes). */
  feet: Record<'L' | 'R', { heel: V3; ball: V3 }>;
  /** Each hand's grip point: on the thighs, on the wheel's rim, on the reins. On the ground, the spot of the floor under the palm. */
  hands: Record<'L' | 'R', V3>;
  /** The wheel the hands are on: its middle and the radius of its rim. It stands upright, facing the driver. */
  wheel?: { at: V3; radius: number };
  /** The top of the desk worked at, under the middle of the paper. The hand that holds the paper lies on a top this high, and the pen's point comes down on it. */
  desk?: V3;
  /** A saddle: the room between the legs at the knees, inner side to inner side, which is how wide the mount's back may be there. */
  girth?: number;
}

/** The shoulder's own bones of a frame set from its upper arms (`TURN_BONES`): they are never posed, only derived. */
export function turnArms(q: Quaternion[]): void {
  for (const [cap, half, arm] of TURN_BONES) armTurn(q[BONE_INDEX[arm]], arm[0] === 'R', (q[BONE_INDEX[cap]] ??= new Quaternion()), (q[BONE_INDEX[half]] ??= new Quaternion()));
}

/** Every bone's place and turn in the character's space, for one solved frame. */
export function boneFrames(frame: Frame, rig: Rig): { at: Vector3[]; q: Quaternion[] } {
  const at: Vector3[] = [];
  const q: Quaternion[] = [];
  turnArms(frame.q);
  BONE_NAMES.forEach((bone, i) => {
    const parent = BONE_PARENT[bone];
    if (!parent) return void ((at[i] = new Vector3()), (q[i] = new Quaternion()));
    if (bone === 'Hips') return void ((at[i] = frame.hips.clone()), (q[i] = frame.q[i].clone()));
    const p = BONE_INDEX[parent];
    at[i] = rig.joints[bone].clone().sub(rig.joints[parent]).multiplyScalar(rig.K).applyQuaternion(q[p]).add(at[p]);
    q[i] = q[p].clone().multiply(frame.q[i]);
  });
  return { at, q };
}

/**
 * The two ends of each way of a clip's tossed things (`ClipInfo.tossed`) on one body: where the grip point of the hand
 * that lets go is as it does, and that of the hand that has it next, with their turns, in the character's space.
 */
export function tossWays(tossed: ClipToss[], rig: Rig, frames: Frame[], times: ArrayLike<number>, grips: Record<Hand, (Quaternion | undefined)[]>, duration: number): TossWay[][] {
  const at = (hand: Hand, t: number): TossWay['a'] => {
    const when = t > duration + 1e-6 ? t - duration : t;
    let i = 0;
    while (i < times.length - 1 && times[i + 1] <= when + 1e-6) i++;
    const f = i < frames.length - 1 ? Math.min(Math.max((when - times[i]) / (times[i + 1] - times[i]), 0), 1) : 0, rest = gripFrame(rig, hand), h = BONE_INDEX[hand === 'L' ? 'LeftHand' : 'RightHand'];
    const one = (k: number) => {
      const b = boneFrames(frames[k], rig), q = b.q[h].clone().multiply(grips[hand][k] ?? rest.quaternion), p = rest.position.clone().multiplyScalar(rig.K).applyQuaternion(b.q[h]).add(b.at[h]);
      return { p, q };
    };
    const a = one(i), b = f > 0 ? one(i + 1) : a;
    return [...a.p.lerp(b.p, f).toArray(), ...a.q.slerp(b.q, f).toArray()] as TossWay['a'];
  };
  return tossed.map((toss) => {
    // (the hand that lets go is the one that had it last)
    let hand = toss.hand;
    return toss.ways.map((w) => {
      const way: TossWay = { ...w, a: at(hand, w.from), b: at(w.into, w.to) };
      hand = w.into;
      return way;
    });
  });
}

const _p = new Vector3();
const _v = new Vector3();
const _skin: Skin = new Float32Array(BONE_COUNT);

/** A point of a body tube's surface, carried by its bones to where the frame puts it: at the hips partly by the thighs, as the skin is (`hip`). */
function carried(tube: Tube, t: number, theta: number, rig: Rig, bones: { at: Vector3[]; q: Quaternion[] }, out: Vector3, hip: HipSkin): Vector3 {
  tube.pos(t, theta, _p);
  tube.skin(t, _skin);
  if (tube === rig.tubes.torso) hip.torso(_skin, _p);
  else if (tube === rig.tubes.legL || tube === rig.tubes.legR) hip.leg(_skin, _p);
  out.set(0, 0, 0);
  let sum = 0;
  for (let b = 0; b < BONE_COUNT; b++) {
    const w = _skin[b];
    if (!w) continue;
    out.addScaledVector(_v.copy(_p).sub(rig.joints[BONE_NAMES[b]]).multiplyScalar(rig.K).applyQuaternion(bones.q[b]).add(bones.at[b]), w);
    sum += w;
  }
  return out.multiplyScalar(1 / sum);
}

const num = (x: number): number => +x.toFixed(4) + 0; // + 0: no minus zero in a file
const round = (v: Vector3): V3 => [num(v.x), num(v.y), num(v.z)];

/** The contacts of a seated clip for one body, from its solved frames (the first is the start of the loop). */
export function seatContacts(seat: SeatInfo, rig: Rig, frames: Frame[]): ClipContacts {
  const K = rig.K;
  const bones = boneFrames(frames[0], rig);
  const at = (bone: BoneName) => bones.at[BONE_INDEX[bone]];
  const hips = at('Hips');
  const knee = { L: at('LeftLowerLeg'), R: at('RightLowerLeg') };
  const legs = [rig.tubes.legL, rig.tubes.legR];
  const p = new Vector3();
  const BACK = -Math.PI / 2;
  const hip = hipSkin(rig.dims, rig.tubes.torso);

  // what the seat holds up: the lowest of the trunk's underside and, where the thighs lie on the seat, of theirs from behind the hips to short of the knees.
  // Astride, the thighs go down the mount's flanks, and the saddle is under the trunk alone.
  const under = (frame: Frame): number => {
    const b = frame === frames[0] ? bones : boneFrames(frame, rig);
    let low = Infinity;
    const torso = rig.tubes.torso;
    for (let i = 0; i <= 12; i++) for (let k = 0; k < 24; k++) low = Math.min(low, carried(torso, torso.m('crotch') + (i / 12) * (torso.m('hips') - torso.m('crotch')), (k / 24) * Math.PI * 2, rig, b, p, hip).y);
    if (seat.on === 'saddle') return low;
    for (const leg of legs) for (let i = 0; i <= 8; i++) for (let k = -4; k <= 4; k++) low = Math.min(low, carried(leg, leg.m('hip') + (i / 8) * 0.6 * (leg.m('knee') - leg.m('hip')), BACK + k * 0.2, rig, b, p, hip).y);
    return low;
  };
  const top = seat.on === 'ground' ? 0 : under(frames[0]);
  const out: ClipContacts = {
    seat: round(p.set(hips.x, top, hips.z)),
    feet: { L: { heel: [0, 0, 0], ball: [0, 0, 0] }, R: { heel: [0, 0, 0], ball: [0, 0, 0] } },
    hands: { L: [0, 0, 0], R: [0, 0, 0] },
  };
  for (const side of ['L', 'R'] as const) {
    const name = side === 'L' ? 'Left' : 'Right';
    const foot = BONE_INDEX[`${name}Foot`];
    const toes = BONE_INDEX[`${name}Toes`];
    // straight down from the ankle and from the toe joint, in the foot's own frame, by as much as they stand off the ground at rest
    out.feet[side].heel = round(p.set(0, -rig.joints[`${name}Foot`].y * K, 0).applyQuaternion(bones.q[foot]).add(bones.at[foot]));
    out.feet[side].ball = round(p.set(0, -rig.joints[`${name}Toes`].y * K, 0).applyQuaternion(bones.q[foot]).add(bones.at[toes]));
    const hand = BONE_INDEX[`${name}Hand`];
    p.copy(gripFrame(rig, side).position).applyQuaternion(bones.q[hand]).add(bones.at[hand]);
    if (seat.on === 'ground') p.y = 0; // the spot of the floor under the palm: the hand itself is a little over or under it, by the body
    out.hands[side] = round(p);
  }
  if (seat.on === 'chair') {
    // the seat may come forward as far as the back of the calves
    const calf = Math.min(...(['L', 'R'] as const).map((side, s) => knee[side].z - rig.tubes.legL.ring(legs[s].m('calf')).r[3] * K));
    out.depth = num(calf - hips.z);
    const torso = rig.tubes.torso;
    const hind = new Vector3(0, 0, Infinity);
    for (let i = 0; i <= 24; i++) if (carried(torso, torso.m('hips') + (i / 24) * (torso.m('shoulder') - torso.m('hips')), BACK, rig, bones, p, hip).z < hind.z) hind.copy(p);
    out.back = round(hind);
  }
  if (seat.on === 'saddle') {
    const tops = frames.map(under);
    out.bounce = num((Math.max(...tops) - Math.min(...tops)) / 2);
    // the room between the legs at the knees, where they grip a mount: inner side to inner side, a fifth of the way up the thigh and down the calf
    const inner = [Infinity, -Infinity];
    legs.forEach((leg, s) => {
      const at = leg.m('knee');
      for (let i = -5; i <= 5; i++) for (let k = 0; k < 24; k++) {
        carried(leg, at + (i / 25) * (i < 0 ? at - leg.m('hip') : leg.m('ankle') - at), (k / 24) * Math.PI * 2, rig, bones, p, hip);
        inner[s] = s ? Math.max(inner[s], p.x) : Math.min(inner[s], p.x);
      }
    });
    out.girth = num(inner[0] - inner[1]);
  }
  if (seat.desk) out.desk = round(p.fromArray(seat.desk).multiplyScalar(K)); // a desk is as big as its seat, and that as who sits on it
  if (seat.wheel) {
    // the rim goes through both grip points all the way round the loop: the circle that fits them best, in the upright plane they keep to
    const pts: Vector3[] = [];
    for (const frame of frames) {
      const b = boneFrames(frame, rig);
      for (const side of ['L', 'R'] as const) {
        const hand = BONE_INDEX[side === 'L' ? 'LeftHand' : 'RightHand'];
        pts.push(gripFrame(rig, side).position.applyQuaternion(b.q[hand]).add(b.at[hand]));
      }
    }
    const mean = pts.reduce((s, q) => s.add(q), new Vector3()).multiplyScalar(1 / pts.length);
    // least squares for x² + y² = 2ax + 2by + c, about the mean
    let sxx = 0, sxy = 0, syy = 0, sxz = 0, syz = 0, szz = 0;
    for (const q of pts) {
      const x = q.x - mean.x;
      const y = q.y - mean.y;
      const z = x * x + y * y;
      sxx += x * x;
      sxy += x * y;
      syy += y * y;
      sxz += x * z;
      syz += y * z;
      szz += z;
    }
    const det = sxx * syy - sxy * sxy;
    const a = (sxz * syy - syz * sxy) / (2 * det);
    const b = (syz * sxx - sxz * sxy) / (2 * det);
    out.wheel = { at: round(p.set(mean.x + a, mean.y + b, mean.z)), radius: num(Math.sqrt(a * a + b * b + szz / pts.length)) };
  }
  return out;
}
