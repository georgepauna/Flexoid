import { Quaternion, Vector3 } from 'three';
import { BoneName } from '../core/bones';
import { curve, Pose } from './pose';
import { paced, paceOf } from './manner';
import type { SeatInfo } from './contact';
import type { GesturePart } from './layer';
import type { ClipCarry } from '../carry';
import type { FaceTrack } from '../expression';
import type { PropId } from '../props';

export type ClipGroup = 'Basics' | 'Move' | 'Traverse' | 'Talk' | 'Feel' | 'Act' | 'Work' | 'Fight' | 'Ranged';

/** What a hand has hold of in a clip, for a game that puts the thing in it (see `Flexoid.hold`). */
export interface HandUse {
  /** What the clip was drawn for, in a few words. */
  thing: string;
  /**
   * 'handle': the fist is round a haft, a hilt or a grip. Put the thing on this hand's grip point.
   * 'item': a small thing in the fingers or on the palm. On the grip point too, the fingers left to the clip.
   * 'support': the hand steadies what the other one holds. Nothing goes on it.
   * 'fixed': the hand is on something that stays where it is: a wheel, reins, the work on a bench. Nothing goes on it;
   * where the library makes the thing (`prop`: the pot of `Stir`) it stands where `ClipInfo.world` names it (`ClipProp.stands`).
   */
  grip: 'handle' | 'item' | 'support' | 'fixed';
  /** Seconds into the clip at which the hand takes the thing up, and lets it go. Left out: it has it from the start, and to the end. */
  from?: number;
  to?: number;
  /** The thing is brought to the mouth: eaten or drunk from. */
  mouth?: true;
  /** The prop the clip was drawn with, where the library makes one (`props.ts`; `Flexoid.propsFor(name)` makes it for a body). Left out: whatever the game has of the kind `thing` says. */
  prop?: PropId;
  /** Other props of the library's that this hand has in the same way: a slate where the clip was drawn with a clipboard (`propsFor(name, { prefer: ['slate'] })`). */
  also?: PropId[];
  /** The thing hangs from the fist and is let hang (a pail by its bail): `propsFor` has it held with `hangs`, so that it hangs straight down over any gait. */
  hangs?: true;
}

/**
 * What happens at a marked moment of a clip.
 * 'step': a foot comes down and takes weight.
 * 'leap': the feet leave the ground. 'land': the body comes down on it, on its feet after a leap or on its back in a fall.
 * 'strike': the blow or the tool lands: do the damage, split the log.
 * 'launch': something is sent on its way: the stone leaves the hand, the arrow the string, the shot the barrel, the spell the fingers. Start it flying here.
 * 'struck': the blow this clip is the answer to arrives. Start the clip so that this meets the other one's 'strike'.
 * 'reach': the hand is on the thing: it is picked up or caught, the handle is taken, two hands meet.
 * 'release': the hand lets go of what it had: handed over, set down, let be.
 * 'take': a thing kept on the body leaves its place in the hand that reached for it: move it from the carry point to that hand's grip point.
 * 'stow': it is back in its place, the hand still on it: move it from the grip point to the carry point. The `release` follows.
 */
export type MarkKind = 'step' | 'leap' | 'land' | 'strike' | 'launch' | 'struck' | 'reach' | 'release' | 'take' | 'stow';

/** A moment in a clip for a game to hang something on: a sound, a puff of dust, the damage, a thing changing hands. */
export interface ClipMark {
  /** Seconds into the clip. */
  t: number;
  kind: MarkKind;
  /** The bone that does it or takes it: a foot, the hand (for a weapon or a tool, the one that holds it), `Hips` for the body as a whole. Where it is in the world is where it happens. */
  bone: BoneName;
}

/** A thing a clip is done at (`ClipInfo.world`). */
export interface ClipPlace {
  thing: string;
  at: [number, number, number];
  /**
   * The prop of the library's that stands there (`props.ts`), where it makes one: its grip point at `at`, its +Y
   * along `up` and its +Z along `fwd`. `Flexoid.propsFor(name)` gives it with where it stands (`ClipProp.stands`).
   */
  prop?: PropId;
  up?: [number, number, number];
  fwd?: [number, number, number];
  /** Where that prop is made to measure (a trivet as high as the hearth was told): how high, and for how wide a pot (`PropOptions`). */
  made?: { tall?: number; across?: number };
}

/**
 * What a clip is done at, where that is not the thing it was drawn at (`ClipInfo.world`, a seat's `desk`): a stove
 * that is lower, a desk that is higher, a pot of a game's own. `Flexoid.workAt(name, place)` has the clip baked for it.
 * Metres, whoever works there. A clip takes what it can use and leaves the rest; one that takes none ignores it.
 */
export interface Workplace {
  /**
   * From the floor to the top the work is done on: what the pot of `Stir` stands on (0.8, down to a hearth of 0.35:
   * under 0.62 the cook is down on the haunches), the table of `Slice` and `Wipe` (0.9; 0.7 to 1.05), the desk of
   * `Write` (0.74 for a figure of 1.75 m; 0.6 to 0.9 of that), what the head of `Hammer` comes down on (0.77 of a
   * figure of 1.75 m as drawn; 0.62 to 1.12 of that), what the foot of the cup of `PourOut` and `OfferCup` is on: a
   * table, or the hand that holds it out (0.975; 0.55 to 1.15), and what the pail of `SetDownPail` and `TakeUpPail`
   * stands on (the floor, 0; a bench or a rim up to 0.9).
   */
  height?: number;
  /** `Stir`, for a pot that is not the library's: how far its rim is above what it stands on (0.15), and how wide it is there (0.26). With either, or `handle: false`, the pot is the game's own and `propsFor` makes none. */
  deep?: number;
  across?: number;
  /** `Stir`: false for a pot with no handle at its rim. The other hand is then on the thigh. */
  handle?: boolean;
  /** `Stir`: how far ahead of the cook's place the middle of the pot is (0.42 as drawn; 0.34 to 0.6, which is as far as an arm has it: the cook leans out to it). */
  ahead?: number;
  /**
   * `Stir`: the pot is over an open fire this wide (a fire pit, a ring of stones; metres across), and not on a top of
   * the game's. `propsFor` then gives a trivet that stands in the fire under the pot, as high as `height`, and the
   * clip's places name the middle of the fire (`placesOf`): ahead of the cook by half its width and 0.34 more, the
   * toes short of its edge. The pot is in that middle where an arm has it there (a fire up to 0.52 wide), and otherwise
   * 0.6 ahead, on the cook's side of the middle; `ahead` puts it somewhere else.
   */
  fire?: number;
}

export interface ClipInfo {
  label: string;
  /** Where the clip is filed: standing about, getting around on foot, getting over and through things, conversation, feeling, handling things, tool work, close combat, combat at range. */
  group: ClipGroup;
  duration: number;
  loop: boolean;
  /** A one-shot that ends in a pose to be held (lying dead) instead of back on its feet. */
  holds?: boolean;
  /** Speed over the ground the motion implies (m/s at 1.75 m): the clip stays on the spot, so move the character at this speed. Drives the cape too. */
  speed?: number;
  /** Which way that speed goes, in degrees from straight ahead: 90 to the figure's left, -90 to its right, 180 backwards. Default 0. */
  heading?: number;
  /** Degrees to turn the character, spread evenly over the clip, for the feet to hold their ground (left is positive). */
  turn?: number;
  /** Where the figure ends up from where it started (metres at 1.75 m: left, up, forward), for a clip that climbs out of its spot: put the character there when it ends. */
  ends?: [number, number, number];
  /** What the hands have hold of, for the clips drawn with something in them. */
  hands?: { L?: HandUse; R?: HandUse };
  /** What the body is sat on, for the clips that sit. Where the seat, the feet and the hands are depends on the body: see `contacts` on the baked clip. */
  seat?: SeatInfo;
  /**
   * The clip is done at things that stand in the world and have their own size, whoever works at them (a pot on a stove,
   * a table): what each is and where, in metres from the figure's place on the floor (to its left, up, ahead). Such a clip
   * is baked for the body's own size: a small body reaches up to what a tall one bends to.
   */
  world?: ClipPlace[];
  /** On a baked clip: what it was baked for, where the character was told (`Flexoid.workAt`). `world` and the `desk` of its `contacts` are then where that puts them. */
  work?: Workplace;
  /**
   * A thing the clip is drawn with that is in no hand: borne on a bone, both arms round it (a sack against the belly).
   * The prop's point `spot` (`propSpots`) is at `at` in the bone's frame (reference metres, x to the left), its +Y along
   * `up` and its +Z along `fwd`. `Flexoid.propsFor(name)` gives it with where it is on this body (`ClipProp.borne`),
   * and so any other thing the clip's hand takes (`also`) that has a point of that name: a parcel for the sack.
   * `hangs`: it hangs from that place by a hoop or a bail (a basket in the crook of an elbow): `up` and `fwd` are how
   * it is turned before it is let hang, and every frame it is turned from there the shortest way to have its +Z
   * straight down, its `spot` kept at `at`. A bone of the right arm is the left one's for a clip played mirrored.
   */
  borne?: { prop: PropId; bone: 'Chest' | 'Hips' | 'RightLowerArm'; spot: string; at: [number, number, number]; up: [number, number, number]; fwd: [number, number, number]; hangs?: true };
  /** Posed to a thing of its own size that is in the hands, with no place in the world to name (a spade of a metre, the spout of a kettle over a cup): baked for the body's own size, as a clip with `world` is. */
  sized?: boolean;
  /** Brings a thing or a hand to the eye, and stops it at what the figure wears there (`Pose.beforeEye`): baked for the outfit's spectacles, as a clip with `carry` is for its pockets. */
  toEye?: boolean;
  /** Its arms and head read over a gait too (a wave over a walk): which of them to lay over, one arm, both, the head alone, or all above the hips ('upper': a draw, where the trunk goes with the arm). Left out where the whole body is the gesture. */
  gesture?: GesturePart;
  /** The clip's moments, in order: footfalls, the blow landing, the hand on the thing. Left out where it has none. */
  marks?: ClipMark[];
  /**
   * The clip takes a thing from where it is kept on the body, or puts it back: with which hand, from which places and
   * what kinds of thing. The hand finds the place on each body; the baked clip says which place it was given (`userData.carry`).
   */
  carry?: ClipCarry;
  /** The clip it leaves from and the one it ends in, pose for pose: a draw ends where `Guard` begins. Left out: standing easy, as every one-shot starts and ends. */
  from?: string;
  into?: string;
  /** A gait whose stride follows the body (`Manner`): the old and the heavy step shorter. `speed` here is that of a grown body in its prime; on a baked clip (`userData.speed`) it is this body's. */
  paced?: boolean;
  /** On a baked clip: it was baked the other way round, left for right, as a left-hander does it. Hands, marks and carry are those of the mirrored clip. */
  mirrored?: boolean;
  /** What the clip asks of the face while it plays: expressions, where the eyes go, a mouth at words (face.ts). `Expression.act` wears it. */
  face?: FaceTrack;
}

/**
 * The marks a clip came to between two of its times, in order. Call it each frame with the action's time before
 * and after the mixer's update. After `from`, up to and including `to`: a mark belongs to the step that arrives at
 * it, which is the frame that shows it (a time short of a mark by rounding counts as the mark's own). A mark at the
 * very start belongs to the step that begins there, since nothing arrives at 0 but by going round. When a loop has
 * gone round (`to` is the smaller) those to the end, then those from the start. Takes a `CLIP_INFO` entry or a clip,
 * baked or loaded from a file.
 */
export function marksPassed(clip: { duration: number; marks?: ClipMark[]; userData?: { marks?: ClipMark[] } }, from: number, to: number): ClipMark[] {
  const marks = clip.marks ?? clip.userData?.marks;
  if (!marks || from === to) return [];
  const lo = from > 0 ? from + NEAR : -1;
  if (to > from) return marks.filter((m) => m.t > lo && m.t <= to + NEAR);
  // round the loop; one that lands on 0 exactly leaves the start's marks to the step that begins there
  return [...marks.filter((m) => m.t > lo), ...(to > 0 ? marks.filter((m) => m.t <= to + NEAR) : [])];
}
/** Seconds within which a time is a mark's own: fixed steps add up a hair short, and a file keeps its times in 32 bits. */
const NEAR = 1e-6;

export type PoseFn = (p: Pose, t: number, u: number) => void;
export type ClipDef = ClipInfo & { fn: PoseFn };

/**
 * One foot's path fore and aft over a stride, in leg lengths, for a gait that
 * stays on the spot. While u < stance the foot is planted and carried straight
 * back at a steady speed, from `front` to `-back`, so it does not slide when
 * the figure is moved forward at the clip's speed; then it swings forward
 * through `swing` ([u, z] keys), leaving and meeting the ground at that speed.
 */
export function stride(stance: number, front: number, back: number, swing: [number, number][]): (u: number) => number {
  const v = -(front + back) / stance;
  const keys: [number, number, number][] = [[stance, -back, v], ...swing.map(([u, z]) => [u, z, 0] as [number, number, number]), [1, front, v]];
  for (let i = 1; i < keys.length - 1; i++) keys[i][2] = (keys[i + 1][1] - keys[i - 1][1]) / (keys[i + 1][0] - keys[i - 1][0]);
  return (u: number) => {
    u -= Math.floor(u);
    if (u < stance) return front + v * u;
    let i = 0;
    while (i < keys.length - 2 && u >= keys[i + 1][0]) i++;
    const [t0, v0, m0] = keys[i];
    const [t1, v1, m1] = keys[i + 1];
    const h = t1 - t0;
    const k = (u - t0) / h;
    const k2 = k * k;
    const k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * v0 + (k3 - 2 * k2 + k) * h * m0 + (-2 * k3 + 3 * k2) * v1 + (k3 - k2) * h * m1;
  };
}


/**
 * `stride` with the swing as one throw of the leg and nothing in it that jerks. Off the ground the foot is still going
 * back as fast as the ground was (it lifts before it comes forward, and trails behind the body: `carry`, the share of
 * the swing over which that dies away), is thrown through, and is out ahead and already being drawn back at the
 * ground's speed as it comes down (`reach`, the same at that end: how far it is out before it lands). Its speed and
 * its change of speed have no step in them at either end. `open` holds the foot back longer and has it ahead sooner:
 * the legs are apart for more of the stride and pass each other quickly, as in a run.
 */
export function strideThrown(stance: number, front: number, back: number, carry = 0.2, reach = carry, open = 0): (u: number) => number {
  const v = -(front + back) / stance, T = 1 - stance, W = v * T, D = front + back;
  // going at the ground's speed and easing off it over `over`: how far that takes it
  const coast = (k: number, over: number) => {
    if (over <= 0) return 0;
    const x = Math.min(k / over, 1);
    return over * (x - x * x * x + (x * x * x * x) / 2);
  };
  const thrown = D - W * (carry + reach) / 2;
  return (u: number) => {
    u -= Math.floor(u);
    if (u < stance) return front + v * u;
    const k = (u - stance) / T, sin = Math.sin(Math.PI * k);
    const w = k - open * Math.sin(2 * Math.PI * k) * sin * sin;
    return -back + W * (coast(k, carry) - coast(1 - k, reach) + reach / 2) + thrown * w * w * w * (10 - 15 * w + 6 * w * w);
  };
}

const TAU = Math.PI * 2;
/** How far the hips come down, in leg lengths, while a leap has its legs and arms thrown up (`Leaping.thrown`): as far as those take the body's weight up. */
const SINK = 0.045;
const _lean = new Quaternion(), _X = new Vector3(1, 0, 0), _Y = new Vector3(0, 1, 0), _Z = new Vector3(0, 0, 1);

/** The numbers of a running gait: see `runner`. Lengths in leg lengths, angles in degrees. */
export interface Running {
  /** Seconds a stride (two steps), and the share of it a foot is down: under a half, the rest of each step is in the air. */
  duration: number;
  stance: number;
  /** Where the foot lands ahead of the hips and leaves behind them: together `speed × stance × duration / 0.88`. */
  front: number;
  back: number;
  /** How high the foot comes up behind and the knee in front (1: a steady run), and how far the foot reaches before it comes down. */
  lift?: number;
  reach?: number;
  /** The share of the swing over which the foot goes on back behind the body after it has left the ground: the leg trails. */
  trail?: number;
  /** How far the hips give over the standing foot (left out: as far as the time in the air asks), and how low they ride. */
  deep?: number;
  low?: number;
  /** The lean of the pelvis and of the back, the turn of the pelvis and of the chest against it. */
  lean?: [number, number];
  turn?: [number, number];
  /** The arms: how far the upper arm swings each way, the bend of the elbow and how much it opens and closes, the curl of the fingers. */
  arms?: number;
  elbow?: [number, number];
  fist?: number;
}

/**
 * A running gait from its numbers: a jog, a run and a sprint are one way of going at three speeds, and differ in how
 * long the foot is down, how far it travels and how high everything is thrown. Each foot lands a little ahead of the
 * hips, is carried back at the speed of the ground and pushes off behind with the leg all but straight; the heel comes
 * up behind, the knee leads the foot through, and the shin swings out only as the foot is drawn back onto the ground.
 * The hips give over the standing foot like a spring and are thrown off it, and what goes up comes down as a thrown
 * thing does. The body's `Manner` shortens the stride of the old and the heavy (and the speed with it: `paceOf`),
 * takes the knees and the arms of the old down, and sets a heavy body's feet wider and rolls it more.
 */
export function runner(o: Running): PoseFn {
  const ST = o.stance, lift = o.lift ?? 1, reach = o.reach ?? 1;
  // the swing has three parts: in the air behind the body, through under it while the other foot is down, and in the
  // air again ahead of it. `sw` takes a share of the swing to its moment of the stride; `A` and `B` are where the parts meet
  const sw = (k: number) => ST + k * (1 - ST), A = (0.5 - ST) / (1 - ST), B = 0.5 / (1 - ST), fore = (k: number) => B + k * (1 - B);
  const st = (u: number) => (u / 0.3) * ST;
  // thrown off the foot, the leg trails where it pushed from and the other is already out ahead: the stride is open
  // while the body is in the air, and the legs pass each other only over the foot that is down
  const z = paced((k) =>
    strideThrown(ST, o.front * k, o.back * k, o.trail ?? 0.09, 0.15 * reach, 0.05),
  );
  const y = curve([[0, 0], [ST, 0], [sw(A * 0.3), 0.15], [sw(A), 0.3 * lift], [sw((A + B) / 2), 0.4 * lift], [sw(B), 0.3 * lift], [sw(fore(0.55)), 0.15 * lift], [sw(fore(0.85)), 0.06], [sw(fore(0.97)), 0.012]], true);
  const pitch = curve([[0, -8], [st(0.05), 0], [st(0.14), 0], [st(0.23), 22], [ST, 60], [sw(A * 0.5), 82], [sw(A), 86], [sw((A + B) / 2), 72 + 12 * lift], [sw(B), 34], [sw(fore(0.55)), 2], [sw(fore(0.9)), -12]], true);
  const DOWN = 2 * ST, low = o.low ?? -0.05;
  // how far the hips give over the foot follows from how long the body is in the air: the spring throws it as fast as
  // it then falls, so the top of each flight is where a thrown thing's would be
  const air = ((1 - DOWN) * o.duration) / 2, DEEP = (((9.81 / 0.88) * air * air) / 8) * ((4 * DOWN) / (Math.PI * (1 - DOWN)));
  const [lean, back] = o.lean ?? [10, 10], [turn, chest] = o.turn ?? [8, 22], [bend, opens] = o.elbow ?? [95, 20];
  const arms = o.arms ?? 40;
  return (p: Pose, _t: number, u: number) => {
    const m = p.manner, k = paceOf(m);
    const a = u * TAU, sin = Math.sin, cos = Math.cos;
    const deep = (o.deep ?? DEEP) * (1 + 0.25 * m.heavy - 0.25 * m.old + 0.15 * m.young);
    // the hips, per step: down and up over the foot, then a flight whose speed at both ends is the spring's
    let s = u * 2;
    s -= Math.floor(s);
    const q = (s - DOWN) / (1 - DOWN);
    const hop = low + (s < DOWN ? -deep * sin((s / DOWN) * Math.PI) : ((deep * Math.PI) / DOWN) * (1 - DOWN) * q * (1 - q));
    const roll = 1 + 0.6 * m.heavy, knees = 1 - 0.4 * m.old - 0.15 * m.heavy, wide = 0.03 * m.heavy + 0.01 * m.old;
    // over the standing foot, the pelvis dropped on the side of the leg that swings; hips and shoulders turn against each other, the head stays on the road
    p.hips(0.012 * roll * sin(a + 0.5), hop, 0, lean - 3 * m.heavy, -turn * cos(a), 4 * roll * sin(a + 0.5));
    p.spine(back - 4 * m.heavy, chest * cos(a), -5 * roll * sin(a + 0.5));
    p.head(-(lean + back) * 0.75 + 5 * m.heavy + 1.5 * cos(2 * a + 0.6), -(chest - turn) * 0.93 * cos(a), 0);
    // elbows near a right angle, driven back past the ribs and up to the chest; the forearm follows the upper arm a moment late
    const go = arms * (1 - 0.4 * m.old - 0.2 * m.heavy + 0.15 * m.young), swing = cos(a - 0.15), late = cos(a - 0.55);
    const out = -75 + 8 * m.heavy;
    p.arm('L', { raise: out, swing: -8 - go * swing, elbow: bend - opens * late, twist: 12 - 10 * swing, shrug: 3 - 3 * swing, wrist: [0, 0, -8 * late] });
    p.arm('R', { raise: out, swing: -8 + go * swing, elbow: bend + opens * late, twist: 12 + 10 * swing, shrug: 3 + 3 * swing, wrist: [0, 0, 8 * late] });
    if (o.fist !== undefined) p.fingers('both', o.fist);
    const zk = z(k);
    p.foot('L', { x: 0.012 + wide, z: zk(u), y: y(u) * knees, pitch: pitch(u), yaw: 4 + 5 * m.heavy });
    p.foot('R', { x: -0.012 - wide, z: zk(u + 0.5), y: y(u + 0.5) * knees, pitch: pitch(u + 0.5), yaw: 4 + 5 * m.heavy });
  };
}

/** The numbers of a leap taken out of a gait: see `leapFrom`. */
export interface Leaping {
  /** The gait it is taken out of: its pose function, the seconds of its stride, and the share of that at which the left foot pushes off for good. */
  gait: PoseFn;
  stride: number;
  off: number;
  /** Seconds in the air: how high it goes follows from that. */
  air: number;
  /** The share of the gait's stride a foot is down. */
  down: number;
  /** Seconds before the push at which the hips begin to load for it, and how far they give after the landing, in leg lengths. */
  load?: number;
  give?: number;
  /** How much higher the hips are as the foot meets the ground than the gait has them there: the leg reaches down for it. */
  high?: number;
  /**
   * How much of a leap's own shape it has in the air, 0..1: the leg that will land reached out ahead with its knee up,
   * the one that pushed off trailed long behind, the chest brought up and the arms thrown wide. 0 (default): the
   * gait's own stride, held (a hop out of a walk is a longer step).
   */
  thrown?: number;
}

/**
 * A leap out of a gait and back into it, with no step missed: the gait goes on as it is to the moment the left foot
 * pushes off, hangs at that moment of its stride for as long as the body is in the air, and goes on from where the
 * right foot comes down. The feet are on the ground only where the gait has them there, so they slide no more than
 * its own do. It begins and ends as the gait is at the start of its stride (the left foot coming down): start it there.
 * Gives the pose function, how long it is, and when it leaves the ground and meets it.
 */
export function leapFrom(o: Leaping): { fn: PoseFn; duration: number; leap: number; land: number } {
  const R = o.stride, off = o.off * R, land = off + o.air, T = land + 0.5 * R;
  const G = 9.81 / 0.88, give = o.give ?? 0.05, high = o.high ?? 0.06, thrown = o.thrown ?? 0, RAD = Math.PI / 180;
  // it comes down higher than it left, on a leg that reaches for the ground: the speed it left with and the speed it lands with
  const v0 = high / o.air + 0.5 * G * o.air, v1 = high / o.air - 0.5 * G * o.air;
  const ease = (k: number) => k * k * (3 - 2 * k);
  const hermite = (t: number, t0: number, v0: number, m0: number, t1: number, v1: number, m1: number) => {
    const h = t1 - t0, k = (t - t0) / h, k2 = k * k, k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * v0 + (k3 - 2 * k2 + k) * h * m0 + (-2 * k3 + 3 * k2) * v1 + (k3 - k2) * h * m1;
  };
  // the gait's own hips, asked of it at any moment of its stride: [height, speed]
  let probe: Pose | undefined;
  const own = (p: Pose, u: number): number => {
    probe ??= new Pose();
    probe.manner = p.manner;
    probe.size = p.size;
    probe.reset();
    o.gait(probe, u * R, u - Math.floor(u));
    return probe.hipsOffset.y;
  };
  const going = (p: Pose, u: number): [number, number] => [own(p, u), (own(p, u + 0.004) - own(p, u - 0.004)) / (0.008 * R)];
  // the push begins where the gait's hips are lowest over the foot, and the landing is given back to the gait as its foot leaves
  const t0 = Math.max(0, off - (o.load ?? 0.11)), bottom = land + 0.5 * Math.min(o.down, 0.5) * R, t1 = land + Math.min(o.down, 0.5) * R;
  // the gait hangs at one moment of its stride while the body is up; no quicker at the ends of that than it was going
  const m = Math.min(1 / R, (3 * (0.5 - o.off)) / o.air);
  const fn: PoseFn = (p, t) => {
    const u = t < off ? t / R : t < land ? hermite(t, off, o.off, m, land, 0.5, m) : 0.5 + (t - land) / R;
    o.gait(p, t, u >= 1 ? 0 : u);
    const k = ease(Math.min(1, Math.max(0, (t - off) / 0.1))) * (1 - ease(Math.min(1, Math.max(0, (t - land + 0.1) / 0.1))));
    // the hips: the gait's own to the push, thrown, a flight, a landing that gives, and the gait's again
    const had = p.hipsOffset.y;
    let y = had;
    if (t > t0 && t < t1) {
      const up = own(p, o.off), down = own(p, 0.5), top = down + high;
      if (t < off) y = hermite(t, t0, ...going(p, t0 / R), off, up, v0);
      else if (t < land) y = up + (top - up) * ((t - off) / o.air) + 0.5 * G * (t - off) * (land - t);
      else if (t < bottom) y = hermite(t, land, top, v1, bottom, down - give, 0);
      else y = hermite(t, bottom, down - give, 0, t1, ...going(p, 0.5 + (t1 - land) / R));
    }
    p.hipsOffset.y = y;
    const fly = t > off && t < land ? y - had : 0;
    // the feet go up with the body, the one that pushed off trailing, the one that will land drawn up under it and let down again
    p.footL.y += fly + 0.05 * k;
    p.footR.y += fly * (1 - 0.12 * k) + 0.07 * k;
    // in the air the back comes up and the arms go out from the body
    p.q.Spine.multiply(_lean.setFromAxisAngle(_X, -5 * k * RAD));
    p.q.LeftShoulder.multiply(_lean.setFromAxisAngle(_Z, 10 * k * RAD));
    p.q.RightShoulder.multiply(_lean.setFromAxisAngle(_Z, -10 * k * RAD));
    if (thrown <= 0 || t <= off || t >= land) return;
    // a leap's own shape, from the push to where the foot is let down again: it is thrown open, hangs, and gathers
    const s = (t - off) / o.air, w = thrown * ease(Math.min(1, s / 0.34)) * (1 - ease(Math.min(1, Math.max(0, (s - 0.62) / 0.38))));
    // the leg that will land reaches out ahead, knee up and toes up; the one that pushed off trails long, its toes pointed
    p.footR.z += 0.36 * w;
    p.footR.y += (0.2 - SINK) * w;
    p.footR.pitch -= 18 * w;
    p.footL.z -= 0.1 * w;
    p.footL.y += (0.2 - SINK) * w;
    p.footL.pitch += 18 * w;
    // (what is thrown up takes the rest down: it is the body's weight that flies as a thrown thing does, not its hips)
    p.hipsOffset.y -= SINK * w;
    // the body comes up out of the gait's lean, the eyes stay on where it will come down
    p.q.Hips.multiply(_lean.setFromAxisAngle(_X, -7 * w * RAD));
    p.q.Chest.multiply(_lean.setFromAxisAngle(_X, -8 * w * RAD));
    p.q.Head.multiply(_lean.setFromAxisAngle(_X, 9 * w * RAD));
    // and the arms are thrown wide and open, the hands with them
    p.q.LeftUpperArm.premultiply(_lean.setFromAxisAngle(_Z, 32 * w * RAD));
    p.q.RightUpperArm.premultiply(_lean.setFromAxisAngle(_Z, -32 * w * RAD));
    p.q.LeftLowerArm.multiply(_lean.setFromAxisAngle(_Y, 22 * w * RAD));
    p.q.RightLowerArm.multiply(_lean.setFromAxisAngle(_Y, -22 * w * RAD));
    p.curl.L += (0.12 - p.curl.L) * w;
    p.curl.R += (0.12 - p.curl.R) * w;
  };
  return { fn, duration: T, leap: off, land };
}

/**
 * A jog, a run and a sprint: one way of going at 2.4, 3.5 and 5.3 m/s. Each is a string of leaps: the foot is down
 * for a fifth of a second or less and the body in the air for nearly as long (a jog 0.13 s, a run and a sprint 0.19),
 * which is what makes the step long (0.94, 1.33 and 1.7 m) where the leg under the body only covers 0.65 m of it.
 */
export const JOG = runner({ duration: 0.78, stance: 0.34, front: 0.26, back: 0.463, lift: 0.66, low: -0.045, lean: [12, 8], turn: [6, 16], arms: 30, elbow: [88, 12] });
export const RUN = runner({ duration: 0.76, stance: 0.25, front: 0.29, back: 0.466, trail: 0.14, lean: [20, 12], turn: [9, 24], arms: 46, elbow: [92, 22] });
// the run with everything turned up: no quicker in its steps but longer in them, more of each in the air than on the
// ground, the heel up to the seat and the knee driven high (legs that only whirr faster read as a film run too fast); loose hands
export const SPRINT = runner({ duration: 0.64, stance: 0.206, front: 0.28, back: 0.514, lift: 1.15, reach: 0.7, trail: 0.13, low: -0.06, lean: [26, 14], turn: [11, 28], arms: 60, elbow: [92, 26], fist: 0.5 });
