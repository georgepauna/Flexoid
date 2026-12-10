import { Quaternion, Vector3 } from 'three';
import type { Rig } from '../core/rig';
import { clamp, DEG, smoothstep, TAU } from '../core/math';
import { GRIP_AT, GRIP_CURL, GRIP_THUMB } from '../hold';
import { Aid, STAFF_HOLD } from '../limbs';
import type { ClipDef } from './gait';
import type { Frame, Pose } from './pose';

/** What `bakeClip` lends the aid's layer: the clip as written, a solve of it, and a hand in a solved frame (reference metres). */
export interface AidBake {
  name: string;
  /** Frames baked; in a loop the last is the first again. */
  frames: number;
  pose: Pose;
  /** Writes frame `i` of the clip as it is without the aid; `idle`: `Idle` at its start, which the aid was drawn for (never mirrored). */
  write(i: number): void;
  idle(): void;
  solve(): Frame;
  hand(frame: Frame, side: 'L' | 'R'): { at: Vector3; q: Quaternion };
  /** The hand the clip acts with as it is baked (`actingHand`), if it is one hand's. */
  acts: 'L' | 'R' | null;
  /** The clip has a thing in the aid's own hand (`ClipInfo.hands`). */
  uses: boolean;
}

/** A gait slower than this (its own speed, m/s) sets the aid's foot down with each stride; a faster one carries it. */
const PLANTS = 2;
/** How near its place in `Idle` the wrist stays in a clip that leaves that arm hanging (metres): there an aid held by a handle is kept standing on its spot. */
const REST = 0.13;
/** How far from where it is in `Idle` the chest may go in a clip that acts with the other hand, for an aid held by a handle to be kept standing all the same (metres). */
const STAYS = 0.12;
/** A gait that goes this much lower than `Idle` stands (a sneak) has no room for the aid under the hand, and carries it too. */
const CROUCH = 0.1;
/** How far over its own place the fist on a staff may be before the staff leans instead (metres): a forearm that rises steeper has no wrist left to hold a shaft upright. */
const STAFF_UP = 0.14;
const UP = new Vector3(0, 1, 0);

/**
 * The arm of a walking aid, laid over a clip as it is baked for someone who has one (`Aid`): what makes the aid stand
 * on the ground, which a clip written for an empty hand knows nothing of. It gives a function to call on each frame,
 * in order, once the clip has written the pose (null for the T-pose, which is left as it is).
 *
 * - **A gait on foot** (group Move, looping, with a speed): the aid is walked. Its foot comes down as the foot it
 *   goes with does (the other side's for a cane or a staff, its own for a crutch), stays on that spot of the ground
 *   while the body goes over it, is lifted before that foot is and swung forward. The hand goes half the way with it
 *   and the aid leans for the rest. In a jog and faster it is carried, its foot trailing clear of the ground.
 * - **A staff** in any other clip: the fist stays up before its shoulder and the staff's foot on the floor beside the
 *   feet for as long as the body stays over it; where the body goes away, turns or goes down, the foot is dragged
 *   after it, and stands further out the lower the fist is.
 * - **An aid with a handle** in a clip that leaves its arm hanging: the foot stays on its spot and the hand gives.
 *   So it does where the body stays over its feet and the aid's hand neither acts (`AidBake.acts`) nor has a thing
 *   in it: a wave or a drink with the other hand, talk. In any other clip the arm does what the clip says and the
 *   aid goes with it, tilted where a body that goes down would have its foot under the floor.
 *
 * Lengths here are reference metres, and x is towards the aid's own side.
 */
export function aidLayer(def: ClipDef, rig: Rig, aid: Aid, b: AidBake): ((i: number) => void) | null {
  if (b.name === 'TPose') return null;
  const p = b.pose, side = aid.hand, s = side === 'L' ? 1 : -1, staff = aid.how === 'staff';
  const R = Math.hypot(...aid.tip), N = def.loop ? b.frames - 1 : b.frames;
  const j = rig.joints, d = rig.dims, P = side === 'L' ? 'Left' : 'Right';
  const armLen = j[`${P}LowerArm`].distanceTo(j[`${P}UpperArm`]) + j[`${P}Hand`].distanceTo(j[`${P}LowerArm`]);
  const own = (v: Vector3) => v.setX(v.x * s);
  const chestOf = (f: Frame) => f.chestP.clone().multiplyScalar(1 / rig.K);
  const tipOf = (h: { at: Vector3; q: Quaternion }) => new Vector3(aid.tip[0] * s, aid.tip[1], aid.tip[2]).applyQuaternion(h.q).add(h.at);
  // the wrist's place at home, from the chest joint and square to the world, and the aid's foot on the floor there
  const home = new Vector3(), foot = new Vector3(), wrist0 = new Vector3();
  b.idle();
  const idle = b.solve(), chest0 = chestOf(idle);
  if (staff) {
    const hd = d.handLen / 0.172, k = (Math.abs(j[`${P}Hand`].x) + GRIP_AT[0] * hd - d.shX) / 0.604;
    const fist = new Vector3(d.shX + STAFF_HOLD.out * k, j[`${P}UpperArm`].y - j.Chest.y - STAFF_HOLD.down * k, STAFF_HOLD.fwd * k);
    // (the wrist is behind and under the grip point of a fist on an upright shaft)
    home.copy(fist).add(new Vector3(0, -0.03 * hd, -0.078 * hd));
    foot.set(chest0.x * s + fist.x, 0, chest0.z + fist.z);
  } else {
    const h = b.hand(idle, side);
    own(foot.copy(tipOf(h))).setY(0);
    own(home.copy(h.at).sub(chest0));
    wrist0.copy(h.at);
  }
  const closed = () => p.fingers(side, GRIP_CURL, null, GRIP_THUMB).hand(side, smoothstep(0.3, 0.7, GRIP_CURL));
  const hold = (at: Vector3, spot: Vector3, rel = false) => {
    closed();
    p.over[side] = [];
    p.reach(side, { at: [at.x, at.y, at.z], space: 'body', elbow: staff ? [0.45, -1, -0.2] : undefined, plant: { tip: aid.tip, fwd: aid.fwd, at: [spot.x, spot.y, spot.z], rel } });
  };
  const at = new Vector3(), spot = new Vector3();

  if (def.group === 'Move' && def.loop && def.speed) {
    // carried: the hand up from home, going with the other leg; the foot trails behind, clear of the ground
    const carried = (up: number) => {
      const lean = (staff ? 52 : 36) * DEG;
      return (i: number) => {
        // (as far back as keeps its foot off the ground, however low the body goes)
        const a = Math.max(lean, Math.acos(clamp((chestOf(b.solve()).y + home.y + up - 0.14) / R, 0, 1)));
        b.write(i);
        hold(at.copy(home).setY(home.y + up).setZ(home.z + 0.04 * Math.sin(TAU * (i / N + (aid.foot === 'L' ? 0.25 : 0.75)))), spot.set(0, -R * Math.cos(a), -R * Math.sin(a)), true);
      };
    };
    // where the aid's foot is in each frame of the cycle with a layer laid on
    const feet = (lay: (i: number) => void) =>
      Array.from({ length: N }, (_, i) => {
        b.write(i);
        lay(i);
        return own(tipOf(b.hand(b.solve(), side)));
      });
    // the hand is lifted until the foot is clear all the way round (a sneak has the body low over it)
    const carry = () => {
      for (let up = staff ? 0.02 : 0.06; ; up += 0.07) {
        const lay = carried(up);
        if (up > 0.33 || Math.min(...feet(lay).map((t) => t.y)) > 0.05) return lay;
      }
    };
    b.write(0);
    if (def.speed >= PLANTS || chestOf(b.solve()).y < chest0.y - CROUCH) return carry();
    // the foot it goes with, through the cycle
    const legLen = d.legU + d.legL;
    const steps: Vector3[] = [];
    for (let i = 0; i < N; i++) {
      b.write(i);
      const f = aid.foot === 'L' ? p.footL : p.footR;
      steps.push(new Vector3(f.x * legLen * s, f.free > 0.5 ? 1 : f.y * legLen, f.z * legLen));
    }
    const down = steps.map((f) => f.y < 0.006);
    const k0 = down.findIndex((on, i) => on && !down[(i + N - 1) % N]);
    if (k0 < 0) return carry();
    let stance = 0;
    while (stance < N && down[(k0 + stance) % N]) stance++;
    const step = (k: number) => steps[(k0 + k) % N];
    // It stands for most of that foot's time on the ground, and no further ahead of the shoulder or behind it than the
    // arm and the aid reach with the elbow still bent: ahead first, where the body is low between two steps.
    const ease = Math.sqrt(Math.max(0, (R + armLen * 0.93) ** 2 - (chest0.y + j[`${P}UpperArm`].y - j.Chest.y - 0.02) ** 2));
    const under = new Vector3(d.shX + 0.02, 0, chest0.z);
    // (a staff is stiff in a fist held up: it leans only as far as that arm can take the fist along)
    const most = staff ? { ahead: foot.z - under.z + 0.34, behind: 0.3 - (foot.z - under.z) } : { ahead: ease, behind: 0.7 * ease };
    let np = Math.max(2, Math.round(stance * (staff ? 0.66 : 0.58)));
    const gone = (k: number) => Math.hypot(step(k).x - step(0).x, step(k).z - step(0).z);
    while (np > 2 && gone(np) > most.ahead + most.behind) np--;
    const nsw = N - np;
    const travel = new Vector3().subVectors(step(np), step(0)).setY(0), L = travel.length(), from = travel.clone().multiplyScalar(-1 / Math.max(L, 1e-6));
    const a0 = foot.clone().sub(under).dot(from);
    const p0 = foot.clone().addScaledVector(from, Math.min(most.ahead, a0 + 0.62 * L) - a0);
    const p1 = p0.clone().add(travel);
    const lift = clamp(0.22 * L, 0.025, staff ? 0.1 : 0.075);
    const m = travel.clone().multiplyScalar((0.55 * nsw) / np);
    const path: Vector3[] = [];
    for (let k = 0; k < N; k++) {
      if (k <= np) path.push(p0.clone().add(step(k)).sub(step(0)).setY(0));
      else {
        // swung forward: it goes on back as it leaves the ground, and comes down going back with it
        const t = (k - np) / nsw;
        path.push(p1.clone().lerp(p0, 3 * t * t - 2 * t * t * t).addScaledVector(m, t * (2 * t - 1) * (t - 1)).setY(lift * Math.sin(Math.PI * t) ** 2));
      }
    }
    const at_ = (i: number) => path[((i - k0) % N + N) % N], follow = staff ? 0.62 : 0.5;
    const walked = (i: number) => {
      const t = at_(i);
      // the hand goes half the way with it, and further with a staff
      hold(at.copy(home).setX(home.x + follow * (t.x - foot.x)).setZ(home.z + follow * (t.z - foot.z)), t);
    };
    // where the hand cannot keep it on its spot (a wrist turns so far and no further, under a trunk that leans to push), it is carried
    const off = Math.max(...feet(walked).map((t, i) => (at_(i).y > 0 ? 0 : t.distanceTo(at_(i)))));
    return off > 0.015 ? carry() : walked;
  }

  if (staff) {
    // The fist stays before its shoulder, which turns with the chest, and the foot where it stands for as long as that
    // leaves the fist no more than a little under its place or a hand over it. A body that goes away takes the foot
    // along; one that goes down leans the staff back to the fist, its foot further out ahead the lower the fist is.
    const last = new Vector3(), under = new Vector3(), way = new Vector3(), was = new Vector3(), sh = new Vector3();
    const shoulder = new Vector3(d.shX * s, j[`${P}UpperArm`].y - j.Chest.y, j[`${P}UpperArm`].z - j.Chest.z);
    const drop = shoulder.y - home.y;
    let yaw = 0, lift = 0, begun = false;
    const step = (i: number) => {
      const f = b.solve(), chest = chestOf(f);
      b.write(i);
      // (by the chest's side, which a bow leaves level)
      way.set(1, 0, 0).applyQuaternion(f.chestQ);
      if (Math.hypot(way.x, way.z) > 0.35) yaw = Math.atan2(-way.z, way.x);
      at.set(home.x * s, home.y, home.z).applyAxisAngle(UP, yaw);
      under.copy(chest).add(at).setY(0);
      // how high the fist would be: under a chest that is bowed, no higher than its own shoulder lets it
      const h = Math.min(chest.y + home.y, sh.copy(shoulder).applyQuaternion(f.chestQ).y + chest.y - drop);
      const lo = Math.sqrt(Math.max(0, R * R - (h + STAFF_UP) ** 2)), hi = Math.sqrt(Math.max(0, R * R - Math.max(0, h - 0.03) ** 2));
      const ahead = was.set(0.3 * s, 0, 0.95).applyAxisAngle(UP, yaw).clone();
      if (!begun) last.copy(under).addScaledVector(ahead, foot.z - chest0.z - home.z);
      was.copy(last);
      let gone = way.subVectors(last, under).length();
      // (pushed out, it goes ahead of the fist rather than behind it)
      if (gone < lo) gone = way.addScaledVector(ahead, lo - gone).length();
      last.copy(under).addScaledVector(gone < 1e-4 ? ahead : way.multiplyScalar(1 / gone), clamp(gone, lo, hi));
      const g = last.distanceTo(under);
      // taken along it is off the ground, and a fist higher than the staff is long has it hanging
      lift += ((begun ? clamp(2.5 * was.distanceTo(last) - 0.01, 0, 0.05) : 0) - lift) * 0.5;
      begun = true;
      spot.copy(last).setY(Math.max(lift, h - 0.03 - R));
      at.y = spot.y + Math.sqrt(Math.max(0, R * R - g * g)) - chest.y;
      hold(own(at), own(spot));
    };
    // (once round a loop first, so that it ends as it begins)
    if (def.loop) for (let i = 0; i < N; i++) (b.write(i), step(i));
    return step;
  }

  // By a handle. Where the clip leaves the arm hanging, the foot stays on its spot and the wrist is as the clip has it.
  // Where the body stays over its feet and this hand neither acts nor has a thing in it, the arm is as in `Idle`.
  const rel: Vector3[] = [], wrists: Vector3[] = [], tips: Vector3[] = [];
  let rests = true, stays = true, low = 0;
  for (let i = 0; i < b.frames; i++) {
    b.write(i);
    const f = b.solve(), h = b.hand(f, side), c = chestOf(f);
    if (h.at.distanceTo(wrist0) > REST) rests = false;
    if (Math.hypot(c.x - chest0.x, c.z - chest0.z) > STAYS || Math.abs(c.y - chest0.y) > STAYS) stays = false;
    tips.push(own(tipOf(h)));
    low = Math.min(low, tips[i].y);
    wrists.push(own(h.at.clone()));
    rel.push(own(h.at.clone().sub(c)));
  }
  if (rests) return (i) => hold(rel[i], foot);
  if (stays && b.acts !== side && !b.uses) return () => hold(home, foot);
  // In any other clip the arm does what the clip says and the aid goes with it, in a closed hand. Where that would
  // have its foot under the floor (a body that sits or kneels), it is tilted to stand on it instead, out the way it
  // already leans.
  if (low > -0.005) return closed;
  const off = new Vector3();
  return (i) => {
    const w = wrists[i];
    spot.copy(tips[i]);
    if (spot.y < 0) {
      off.subVectors(spot, w).setY(0);
      off.add(at.set(0.5, 0, 0.87).multiplyScalar(Math.max(0, 0.08 - off.length()))).normalize();
      spot.copy(w).setY(0).addScaledVector(off, Math.sqrt(Math.max(0, R * R - w.y * w.y)));
    }
    closed();
    p.over[side] = [];
    p.reach(side, { at: [rel[i].x, rel[i].y, rel[i].z], space: 'body', plant: { tip: aid.tip, at: [spot.x, spot.y, spot.z] } });
  };
}
