import { Quaternion, Vector3 } from 'three';
import type { BoneName } from '../core/bones';
import { hyp, smoothstep } from '../core/math';

/**
 * How far a human body bends, joint by joint, in degrees: what a supple, trained body reaches, and a margin of a
 * tenth or so on top (the figures are athletes and the style is drawn large). Every bone rests unturned in the
 * T-pose, so a bone's own rotation is the joint's angle and can be read straight off: each joint is taken apart into
 * the turns anatomy names (`measure`), and each has its range here.
 *
 * | joint | what | from | to | a body does about |
 * |---|---|---|---|---|
 * | neck (neck + head) | `nod`: chin down + / back - | -85 | 75 | 60 down, 75 back |
 * | | `tilt`: ear to shoulder | -50 | 50 | 45 |
 * | | `turn` | -95 | 95 | 80 |
 * | spine (both bones) | `bend`: forward + / back - | -40 | 95 | 85 forward, 30 back |
 * | | `side` | -42 | 42 | 35 |
 * | | `twist` | -52 | 52 | 45 |
 * | collar (shoulder bone) | `shrug`: any way | 0 | 40 | 30 up, 10 down, 20 forward or back |
 * | shoulder (upper arm on the chest) | `behind`: the arm back of the body's own plane | | 65 | 60 hanging, 45 at shoulder height |
 * | | `across`: past the middle of the chest | | 55 | 45 |
 * | | `roll`: the upper arm about itself | -115 | 115 | 90 either way |
 * | elbow | `flex` | -8 | 162 | 0 to 150 |
 * | | `side`: it is a hinge | -6 | 6 | 0 |
 * | forearm (elbow + wrist) | `turn`: palm up or down | -100 | 100 | 85 either way |
 * | wrist | `bend`: palm side or back | -95 | 95 | 85, 75 |
 * | | `side` | -48 | 48 | 20 to the thumb, 40 to the little finger |
 * | hip (thigh on the pelvis) | `flex`: forward + / back - | -45 | 140, 118 with the knee straight | 125 knee bent, 90 straight, 25 back |
 * | | `out`: away from the other leg + / across - | -40 | 68 | 50 out, 30 across |
 * | | `roll`: the thigh about itself, knee out + | -60 | 65, 88 with the thigh up and the knee bent (`rollMost`: sat cross-legged, where a bent knee lets the shin turn as well) | 45, 50 |
 * | knee | `flex` | -3 | 160 | 0 to 150, 160 sat on the heels |
 * | | `side`: it is a hinge | -3 | 3 | 0 |
 * | ankle | `point`: toes down + / up - | -42 | 68 | 55 down, 30 up (38 in a deep squat) |
 * | | `roll`: sole in or out | -40 | 40 | 35, 25 |
 * | | `turn`: the foot about the shin (what a bent knee lets the shin turn is counted here); of its own will it turns `ANKLE_TURN`, and the thigh turns in its socket for the rest | -48 | 48 | 40 |
 * | toes | `curl`: down + / up - | -95 | 45 | 90 up as the heel lifts |
 *
 * A finger only ever curls towards the palm (`Pose.fingers`), and a thumb comes round no further than `OPPOSE` in
 * `pose.ts` takes it (`Pose.hand`), so neither has an entry.
 */
export interface Range {
  /** Which joint, without its side: `neck`, `spine`, `collar`, `shoulder`, `elbow`, `forearm`, `wrist`, `hip`, `knee`, `ankle`, `toes`. */
  joint: string;
  what: string;
  min: number;
  max: number;
}

const R = (joint: string, what: string, min: number, max: number): Range => ({ joint, what, min, max });
export const JOINT_LIMITS: Range[] = [
  R('neck', 'nod', -85, 75), R('neck', 'tilt', -50, 50), R('neck', 'turn', -95, 95),
  R('spine', 'bend', -40, 95), R('spine', 'side', -42, 42), R('spine', 'twist', -52, 52),
  R('collar', 'shrug', 0, 40),
  R('shoulder', 'behind', -90, 65), R('shoulder', 'across', -90, 55), R('shoulder', 'roll', -115, 115),
  R('elbow', 'flex', -8, 162), R('elbow', 'side', -6, 6),
  R('forearm', 'turn', -100, 100),
  R('wrist', 'bend', -95, 95), R('wrist', 'side', -48, 48),
  R('hip', 'flex', -45, 140), R('hip', 'out', -40, 68), R('hip', 'roll', -60, 65),
  R('knee', 'flex', -3, 160), R('knee', 'side', -3, 3),
  R('ankle', 'point', -42, 68), R('ankle', 'roll', -40, 40), R('ankle', 'turn', -48, 48),
  R('toes', 'curl', -95, 45),
];
/** With the knee straighter than `STRAIGHT` degrees the back of the thigh stops the hip here. */
export const STRAIGHT = 35, HIP_STRAIGHT = 118;
/** How far out a thigh turns about itself, degrees, by how far it is up (`flex`) and the knee bent: the ligaments that stop it are slack in a hip that is bent, and a bent knee lets the shin go further yet. */
export const rollMost = (flex: number, knee: number): number => 65 + 23 * smoothstep(55, 80, flex) * smoothstep(60, 95, knee);
const RANGE = new Map(JOINT_LIMITS.map((r) => [`${r.joint} ${r.what}`, r]));
/** The range of one turn of one joint. */
export const rangeOf = (joint: string, what: string): Range => RANGE.get(`${joint} ${what}`)!;

const DEG = 180 / Math.PI;
const AX = new Vector3(1, 0, 0), AY = new Vector3(0, 1, 0);
const _q = new Quaternion(), _s = new Quaternion(), _t = new Quaternion(), _a = new Quaternion(), _b = new Quaternion();
const _v = new Vector3(), _d = new Vector3(), _e = new Vector3();

/** A right-hand bone seen as the left one: the same joint, mirrored, so that one set of signs serves both sides. */
const mirrored = (q: Quaternion, out: Quaternion): Quaternion => out.set(q.x, -q.y, -q.z, q.w);

/**
 * A rotation as a turn about `axis` (degrees, into `out[0]`) after which a swing takes the axis where it goes: the
 * swing as its rotation vector, degrees (`out[1..3]`), which has nothing along the axis.
 */
function apartAbout(q: Quaternion, axis: Vector3, out: number[]): number[] {
  const p = q.x * axis.x + q.y * axis.y + q.z * axis.z;
  _t.set(axis.x * p, axis.y * p, axis.z * p, q.w);
  if (_t.lengthSq() < 1e-12) _t.identity();
  else _t.normalize();
  if (_t.w < 0) _t.set(-_t.x, -_t.y, -_t.z, -_t.w);
  out[0] = 2 * Math.atan2(_t.x * axis.x + _t.y * axis.y + _t.z * axis.z, _t.w) * DEG;
  _s.copy(q).multiply(_q.copy(_t).invert());
  if (_s.w < 0) _s.set(-_s.x, -_s.y, -_s.z, -_s.w);
  const n = hyp(_s.x, _s.y, _s.z), k = n < 1e-9 ? 0 : (2 * Math.atan2(n, _s.w) * DEG) / n;
  out[1] = _s.x * k;
  out[2] = _s.y * k;
  out[3] = _s.z * k;
  return out;
}
/** And back: the swing of a rotation vector (degrees), then the turn about `axis` under it. */
function together(turn: number, sx: number, sy: number, sz: number, axis: Vector3, out: Quaternion): Quaternion {
  const n = hyp(sx, sy, sz);
  if (n < 1e-9) out.identity();
  else out.setFromAxisAngle(_v.set(sx / n, sy / n, sz / n), n / DEG);
  return out.multiply(_q.setFromAxisAngle(axis, turn / DEG));
}

/** One turn of one joint, as it is. */
export interface Turn {
  /** `neck`, `spine`, `left shoulder`, `right knee` … */
  joint: string;
  what: string;
  value: number;
  range: Range;
}
/** A turn that is out of its range, and by how many degrees. */
export interface Strain extends Turn {
  over: number;
}

/**
 * How far the upper arm may be turned about itself, for where it points (`d`, in the left arm's frame: x out to the
 * side, y up, z ahead). Read against the T-pose the turn only means what anatomy means by it while the arm hangs or is
 * held out: lifted overhead or brought across the chest, the same arm has another turn by the way it got there, so
 * the range is opened as it rises or crosses and says nothing overhead.
 */
function rollRange(d: Vector3): Range {
  const r = rangeOf('shoulder', 'roll'), up = Math.min(1, Math.max(0, (d.y + 0.2) / 0.7)), over = Math.min(1, Math.max(0, -d.x / 0.5)), open = 100 * Math.max(up * up * (3 - 2 * up), over * over * (3 - 2 * over));
  return open > 0 ? { ...r, min: r.min - open, max: r.max + open } : r;
}

const SIDES = [['Left', 'left ', false], ['Right', 'right ', true]] as const;
const m = [0, 0, 0, 0];

/**
 * Every joint's turns, read from the bones' own rotations (`get`: a bone's rotation against its parent, as a clip's
 * frame or a live skeleton has it). The hip's range is the narrower one where the knee is straight.
 */
export function measure(get: (bone: BoneName) => Quaternion, out: Turn[] = []): Turn[] {
  out.length = 0;
  const put = (joint: string, side: string, what: string, value: number, range = rangeOf(joint, what)) => out.push({ joint: side + joint, what, value, range });
  apartAbout(_a.copy(get('Neck')).multiply(get('Head')), AY, m);
  put('neck', '', 'nod', m[1]), put('neck', '', 'tilt', m[3]), put('neck', '', 'turn', m[0]);
  apartAbout(_a.copy(get('Spine')).multiply(get('Chest')), AY, m);
  put('spine', '', 'bend', m[1]), put('spine', '', 'side', m[3]), put('spine', '', 'twist', m[0]);
  for (const [P, side, right] of SIDES) {
    const bone = (name: string) => (right ? mirrored(get((P + name) as BoneName), _b) : _b.copy(get((P + name) as BoneName)));
    const collar = bone('Shoulder').clone();
    put('collar', side, 'shrug', 2 * Math.acos(Math.min(1, Math.abs(collar.w))) * DEG);
    // the upper arm against the chest: where it points, and how far it is turned about itself
    _a.copy(collar).multiply(bone('UpperArm'));
    _d.set(1, 0, 0).applyQuaternion(_a);
    put('shoulder', side, 'behind', Math.asin(Math.min(1, Math.max(-1, -_d.z))) * DEG);
    put('shoulder', side, 'across', Math.asin(Math.min(1, Math.max(-1, -_d.x))) * DEG);
    put('shoulder', side, 'roll', apartAbout(_a, AX, m)[0], rollRange(_d));
    apartAbout(bone('LowerArm'), AX, m);
    const fore = m[0];
    put('elbow', side, 'flex', -m[2]), put('elbow', side, 'side', m[3]);
    apartAbout(bone('Hand'), AX, m);
    put('forearm', side, 'turn', fore + m[0]);
    put('wrist', side, 'bend', -m[3]), put('wrist', side, 'side', -m[2]);
    // the thigh on the pelvis
    apartAbout(bone('LowerLeg'), AX, m);
    const knee = m[0];
    const kneeSide = hyp(m[2], m[3]);
    _a.copy(bone('UpperLeg'));
    _d.set(0, -1, 0).applyQuaternion(_a);
    const flexRange = rangeOf('hip', 'flex');
    const flex = Math.atan2(_d.z, -_d.y) * DEG;
    put('hip', side, 'flex', flex, knee < STRAIGHT ? { ...flexRange, max: HIP_STRAIGHT } : flexRange);
    put('hip', side, 'out', Math.asin(Math.min(1, Math.max(-1, _d.x))) * DEG);
    put('hip', side, 'roll', apartAbout(_a, AY, m)[0], { ...rangeOf('hip', 'roll'), max: rollMost(flex, knee) });
    put('knee', side, 'flex', knee), put('knee', side, 'side', kneeSide);
    apartAbout(bone('Foot'), AY, m);
    put('ankle', side, 'point', m[1]), put('ankle', side, 'roll', m[3]), put('ankle', side, 'turn', m[0]);
    apartAbout(bone('Toes'), AY, m);
    put('toes', side, 'curl', m[1]);
  }
  return out;
}

/** The turns that are out of their range by more than `slack` degrees, worst first. */
export function strains(get: (bone: BoneName) => Quaternion, slack = 0.5): Strain[] {
  const out: Strain[] = [];
  for (const t of measure(get)) {
    const over = Math.max(t.range.min - t.value, t.value - t.range.max);
    if (over > slack) out.push({ ...t, over });
  }
  return out.sort((a, b) => b.over - a.over);
}
/** The same of anything that has bones (a `Flexoid`, an exported skeleton by name): what a run-time layer made of the pose. */
export function withinLimits(f: { getBone(name: BoneName): { quaternion: Quaternion } }, slack = 0.5): Strain[] {
  return strains((bone) => f.getBone(bone).quaternion, slack);
}

/** How near its end a range begins to give, degrees. */
const SOFT = 9;
/**
 * A value brought into a range without a corner: untouched until `SOFT` degrees from an end, eased over those so that
 * it comes to the end and never past it, however far out it was asked.
 */
export function eased(v: number, min: number, max: number, soft = SOFT): number {
  const k = Math.min(soft, (max - min) / 2);
  if (k <= 0) return Math.min(Math.max(v, min), max);
  if (v > max - k) return max - k + k * Math.tanh((v - (max - k)) / k);
  if (v < min + k) return min + k - k * Math.tanh((min + k - v) / k);
  return v;
}
const held = (joint: string, what: string, v: number, range = rangeOf(joint, what), soft = SOFT): number => eased(v, range.min, range.max, soft);

/** Two bones that share a bend (spine and chest, neck and head) brought into the joint's range; each keeps its share. Gives true if it moved them. */
function clampPair(first: Quaternion, second: Quaternion, joint: string, names: [string, string, string]): boolean {
  apartAbout(_a.copy(first).multiply(second), AY, m);
  const bend = held(joint, names[0], m[1]), side = held(joint, names[1], m[3]), turn = held(joint, names[2], m[0]);
  if (Math.abs(bend - m[1]) + Math.abs(side - m[3]) + Math.abs(turn - m[0]) < 1e-4) return false;
  const whole = together(turn, bend, m[2], side, AY, new Quaternion());
  const a1 = 2 * Math.acos(Math.min(1, Math.abs(first.w))), a2 = 2 * Math.acos(Math.min(1, Math.abs(second.w)));
  first.identity().slerp(whole, a1 + a2 < 1e-6 ? 0.5 : a1 / (a1 + a2));
  second.copy(first).invert().multiply(whole);
  return true;
}
/** The spine's two bones brought into what a back does. */
export const clampSpine = (spine: Quaternion, chest: Quaternion): boolean => clampPair(spine, chest, 'spine', ['bend', 'side', 'twist']);
/** The neck and the head brought into what a neck does. */
export const clampNeck = (neck: Quaternion, head: Quaternion): boolean => clampPair(neck, head, 'neck', ['nod', 'tilt', 'turn']);

/**
 * An arm that is posed by its angles brought into what a shoulder, an elbow and a wrist do: the upper arm no further
 * behind the body or across it than it goes, not wrung about itself, the elbow a hinge that opens to straight and
 * folds to 162, the wrist within its bend. `collar` is left as it is but for its size. The hand moves with it: an arm
 * that is sent to a point (`reach`) is not for this.
 */
export function clampArm(right: boolean, collar: Quaternion, upper: Quaternion, lower: Quaternion, hand: Quaternion): boolean {
  const a = clampShoulder(right, collar, upper), b = clampForearm(right, lower, hand);
  return a || b;
}
/**
 * The first half of `clampArm`: the collar bone and the upper arm. `soft: 0` holds only what is past the range and
 * leaves alone what is inside it, however near its end (an arm solved to a point is not to be moved off it for that).
 */
export function clampShoulder(right: boolean, collar: Quaternion, upper: Quaternion, soft = SOFT): boolean {
  let moved = false;
  const c = right ? mirrored(collar, new Quaternion()) : collar.clone();
  const shrug = 2 * Math.acos(Math.min(1, Math.abs(c.w))) * DEG, most = held('collar', 'shrug', shrug, undefined, soft);
  if (shrug - most > 1e-4) (c.slerp(_q.identity(), 1 - most / shrug), (moved = true));
  const u = _a.copy(c).multiply(right ? mirrored(upper, _b) : upper).clone();
  _d.set(1, 0, 0).applyQuaternion(u);
  const behind = Math.asin(Math.min(1, Math.max(-1, -_d.z))) * DEG, across = Math.asin(Math.min(1, Math.max(-1, -_d.x))) * DEG;
  const b1 = held('shoulder', 'behind', behind, undefined, soft), a1 = held('shoulder', 'across', across, undefined, soft);
  if (behind - b1 > 1e-4 || across - a1 > 1e-4) {
    // where it points, taken to the nearest place it can: what is left of its length goes to the way up or down it had
    const z = -Math.sin(b1 / DEG), x = -Math.sin(a1 / DEG);
    _e.set(across - a1 > 1e-4 ? x : _d.x, _d.y, behind - b1 > 1e-4 ? z : _d.z);
    const rest = Math.sqrt(Math.max(0, 1 - (across - a1 > 1e-4 ? x * x : 0) - (behind - b1 > 1e-4 ? z * z : 0)));
    if (across - a1 > 1e-4 && behind - b1 > 1e-4) _e.y = (Math.sign(_d.y) || -1) * rest;
    else {
      const free = across - a1 > 1e-4 ? hyp(_d.y, _d.z) : hyp(_d.x, _d.y), k = free < 1e-6 ? 0 : rest / free;
      if (across - a1 > 1e-4) (_e.y = _d.y * k), (_e.z = _d.z * k);
      else (_e.x = _d.x * k), (_e.y = _d.y * k);
    }
    u.premultiply(_q.setFromUnitVectors(_d, _e.normalize()));
    moved = true;
  }
  apartAbout(u, AX, m);
  const roll = held('shoulder', 'roll', m[0], rollRange(_d.set(1, 0, 0).applyQuaternion(u)), soft);
  if (Math.abs(roll - m[0]) > 1e-4) (together(roll, m[1], m[2], m[3], AX, u), (moved = true));
  if (moved) {
    const local = c.clone().invert().multiply(u);
    upper.copy(right ? mirrored(local, _b) : local);
    collar.copy(right ? mirrored(c, _b) : c);
  }
  return moved;
}
/**
 * The second half, which moves no wrist far and is for every arm, sent to a point or not: the elbow made the hinge it
 * is (two answers blended are not one), no further folded than it folds, the forearm's turn and the wrist's bend
 * within what they do. `wrist: false` leaves the forearm's turn and the wrist alone (a hand solved onto a handle
 * has had its own limits, and turning it afterwards would take its grip off the thing); `soft: 0` holds only what
 * is past the range and leaves alone what has been eased into it already.
 */
export function clampForearm(right: boolean, lower: Quaternion, hand: Quaternion, wrist = true, soft = SOFT): boolean {
  let moved = false;
  const l = right ? mirrored(lower, new Quaternion()) : lower.clone();
  apartAbout(l, AX, m);
  const fore = m[0], flex = held('elbow', 'flex', -m[2], undefined, soft), side = 0;
  const h = right ? mirrored(hand, new Quaternion()) : hand.clone();
  const hm = apartAbout(h, AX, [0, 0, 0, 0]);
  // the forearm's turn is shared between the elbow's bone and the wrist's: what is too much is taken off both alike
  const turn = fore + hm[0], turned = wrist ? held('forearm', 'turn', turn, undefined, soft) : turn, k = Math.abs(turn) < 1e-6 ? 1 : turned / turn;
  if (Math.abs(flex + m[2]) + Math.abs(side - m[3]) > 1e-4 || Math.abs(k - 1) > 1e-6) {
    together(fore * k, m[1], -flex, side, AX, l);
    lower.copy(right ? mirrored(l, _b) : l);
    moved = true;
  }
  if (!wrist) return moved;
  const bend = held('wrist', 'bend', -hm[3], undefined, soft), aside = held('wrist', 'side', -hm[2], undefined, soft);
  if (Math.abs(bend + hm[3]) + Math.abs(aside + hm[2]) > 1e-4 || Math.abs(k - 1) > 1e-6) {
    together(hm[0] * k, hm[1], -aside, -bend, AX, h);
    hand.copy(right ? mirrored(h, _b) : h);
    moved = true;
  }
  return moved;
}

/**
 * The least a knee's angle may leave between hip and ankle, as a share of the two bones' lengths: a leg (or an arm)
 * solved to a point no nearer than this folds no further than `most` degrees.
 */
export const leastReach = (upper: number, lower: number, most: number): number => Math.sqrt(upper * upper + lower * lower - 2 * upper * lower * Math.cos(((180 - most) * Math.PI) / 180));

/**
 * How far an upper arm (its rotation against the chest, collar bone and all) is past what a shoulder does, degrees:
 * behind the body, across it, or turned about itself. 0 inside its ranges. What an arm solved to a point asks of its
 * elbow's side: the side that leaves this 0 is one the shoulder has.
 */
export function shoulderOver(arm: Quaternion, right: boolean): number {
  const q = right ? mirrored(arm, _a) : _a.copy(arm);
  _d.set(1, 0, 0).applyQuaternion(q);
  const behind = Math.asin(Math.min(1, Math.max(-1, -_d.z))) * DEG, across = Math.asin(Math.min(1, Math.max(-1, -_d.x))) * DEG;
  const range = rollRange(_d), roll = apartAbout(q, AX, m)[0];
  return Math.max(0, behind - rangeOf('shoulder', 'behind').max, across - rangeOf('shoulder', 'across').max, roll - range.max, range.min - roll);
}
/** How far an upper arm (its rotation against the chest, collar bone and all) is turned about itself beyond what it turns there, degrees: 0 within its range, and signed for the left arm (the right's is seen as the left). */
export function shoulderWrung(arm: Quaternion, right: boolean): number {
  const q = right ? mirrored(arm, new Quaternion()) : arm, range = rollRange(_d.set(1, 0, 0).applyQuaternion(q)), roll = apartAbout(q, AX, m)[0];
  return eased(roll, range.min, range.max) - roll;
}
/**
 * How far past their ranges a forearm's turn and a wrist's bend are, degrees, added up: 0 where the hand is held as a
 * hand can be. The same hand in the world is another wrist for another turn of the forearm under it: what is a bend
 * the wrist has with the forearm turned one way is a bend sideways it does not have with it turned another.
 */
export function wristStrain(right: boolean, lower: Quaternion, hand: Quaternion): number {
  const fore = apartAbout(right ? mirrored(lower, _b) : lower, AX, m)[0];
  apartAbout(right ? mirrored(hand, _b) : hand, AX, m);
  const over = (joint: string, what: string, v: number, r = rangeOf(joint, what)) => Math.max(0, r.min - v, v - r.max);
  return over('forearm', 'turn', fore + m[0]) + over('wrist', 'bend', -m[3]) + over('wrist', 'side', -m[2]);
}
/**
 * The turn of a hand about the forearm's length given to the forearm's own bone: a hand is turned over by the forearm,
 * and the wrist only bends. Both stay where they are in the scene.
 */
export function forearmTakes(lower: Quaternion, hand: Quaternion): void {
  const turn = apartAbout(hand, AX, m)[0] / DEG;
  if (Math.abs(turn) < 1e-5) return;
  lower.multiply(_q.setFromAxisAngle(AX, turn));
  hand.premultiply(_q.invert());
}
/** A wrist's easy range, degrees: what it bends to with a thing in the hand before the hand's own turn gives instead. */
export const WRIST_EASY = { bend: 50, side: 22 };
/** A hand brought into the wrist's easy range (`WRIST_EASY`), by its bend and its bend sideways alone. Gives true if it moved it. */
export function easeWrist(right: boolean, hand: Quaternion): boolean {
  const h = right ? mirrored(hand, new Quaternion()) : hand.clone();
  apartAbout(h, AX, m);
  const bend = eased(-m[3], -WRIST_EASY.bend, WRIST_EASY.bend), aside = eased(-m[2], -WRIST_EASY.side, WRIST_EASY.side);
  if (Math.abs(bend + m[3]) + Math.abs(aside + m[2]) < 1e-3) return false;
  together(m[0], m[1], -aside, -bend, AX, h);
  hand.copy(right ? mirrored(h, _b) : h);
  return true;
}
/** How far a forearm's own bone is turned about itself, degrees (the wrist's bone has the rest of the forearm's turn). */
export const forearmTurn = (lower: Quaternion): number => apartAbout(lower, AX, m)[0];
/** How far a thigh is turned about itself against the pelvis, degrees, knee out +: the left leg's, or the right's seen as the left. */
export const hipRoll = (thigh: Quaternion, right: boolean): number => apartAbout(right ? mirrored(thigh, _b) : thigh, AY, m)[0];
/** How far a thigh is up against the pelvis, degrees: forward +. */
export const hipFlex = (thigh: Quaternion): number => (_d.set(0, -1, 0).applyQuaternion(thigh), Math.atan2(_d.z, -_d.y) * DEG);
/** How far a foot is pointed against its shin, degrees: toes down +, up -. */
export const anklePoint = (foot: Quaternion): number => apartAbout(foot, AY, m)[1];
/**
 * How far a foot turns on its shin before the thigh turns in its socket after it, degrees. A leg turns at the hip: the
 * range of the ankle's `turn` is what a foot can be wrung to (a body lying limp, a kick), not what a standing leg uses.
 */
export const ANKLE_TURN = 15;
/** How far a foot is turned about its shin, degrees. */
export const ankleTurn = (foot: Quaternion): number => apartAbout(foot, AY, m)[0];
/**
 * A foot against its shin brought into what an ankle does (pointed, rolled, turned), and the toes into what toes do.
 * `firm`: a foot that stands: its turn is stopped at `ANKLE_TURN` and left alone short of it (held frame after frame,
 * easing would let it creep).
 */
export function clampFoot(foot: Quaternion, toes: Quaternion, firm = false): boolean {
  let moved = false;
  apartAbout(foot, AY, m);
  const point = held('ankle', 'point', m[1]), roll = held('ankle', 'roll', m[3]), turn = firm ? Math.min(Math.max(m[0], -ANKLE_TURN), ANKLE_TURN) : held('ankle', 'turn', m[0]);
  if (Math.abs(point - m[1]) + Math.abs(roll - m[3]) + Math.abs(turn - m[0]) > 1e-4) (together(turn, point, m[2], roll, AY, foot), (moved = true));
  apartAbout(toes, AY, m);
  const curl = held('toes', 'curl', m[1]);
  if (Math.abs(curl - m[1]) > 1e-4) (together(m[0], curl, m[2], m[3], AY, toes), (moved = true));
  return moved;
}

/** Off for a look at what the clips themselves ask (`scripts/dev/limits.ts --asked`): the solver then lets every joint go where it is sent. */
export const limiting = { on: true };
