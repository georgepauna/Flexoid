import { Quaternion, Vector3 } from 'three';
import { BoneName } from '../core/bones';
import { curve, Pose } from './pose';
import { paced, paceOf } from './manner';
import type { SeatInfo } from './contact';
import type { GesturePart } from './layer';
import type { ClipCarry } from '../carry';
import type { FaceTrack } from '../expression';
import type { GunId, PropId } from '../props';

export type ClipGroup = 'Basics' | 'Move' | 'Traverse' | 'Talk' | 'Feel' | 'Act' | 'Work' | 'Fight' | 'Ranged' | 'View';

/** What a clip does to somebody as it lands (`ClipInfo.blow`), at its `strike` or `launch`. */
export interface BlowInfo {
  /** Seconds into the clip from which the body can turn and go again: what is left of it only settles. */
  free: number;
  /** How far ahead of the figure's place what strikes gets as it lands, with the thing the clip was drawn with (`Lunge`: a sword; a longer blade gets as much further), and over how wide an arc; metres at 1.75 m, and degrees. 0 for what is sent off and flies. */
  reach: number;
  arc: number;
  /** What lands: an edge, a point, the weight of a head or a board, the body itself, or something that was sent off. (The bone is in the clip's `strike` or `launch`.) */
  by: 'edge' | 'point' | 'weight' | 'body' | 'thrown';
}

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
  /**
   * Here is the far end of a cord of the thing in hand, by the cord's name (`PropDef.cords`): the ring of the halter a
   * lead rope is fast to. With `from` it is thrown and not fast: seconds into the clip at which it is sent on its way
   * here, there in `time` seconds, and held where it comes with `holds` (`ClipProp.cords`).
   */
  end?: string;
  from?: number;
  time?: number;
  holds?: true;
  /** It is thrown nowhere: what it has at its end is let go of `from` then on (the stone of a sling). */
  lets?: true;
  /** And from when to when the other hand has the line again (`PropCord.other`), close to the first: both pull on it. */
  again?: [number, number];
  /** Where that prop is made to measure (a trivet as high as the hearth was told): how high, and for how wide a pot (`PropOptions`). */
  made?: { tall?: number; across?: number };
  /** The place is one of the body and not of the world: `at` and `made` grow with whoever plays the clip (what is pushed, at the height of the hands that push). */
  body?: true;
  /** Whose it is, where both hands have a thing of the same kind with a place of its own (the spent cell and the new one). */
  hand?: 'L' | 'R';
  /** The thing goes where the character goes (a cart that is pushed), and is not left standing where the clip began. */
  goes?: true;
}

/**
 * A clip whirls a cord of the thing in hand (a sling, a noose, a hook on its line): which way that stands out from the
 * hand is `whirlAt(w, t)`, and `Flexoid.propAt` has the cord go by it (`Cord.swing`).
 */
export interface ClipWhirl {
  /** The cord, by its name in the prop. */
  cord: string;
  /** From when it is swung up to when it is let go, seconds into the clip. */
  from: number;
  to: number;
  /** Turns a second at the start and at the end, and seconds from the one to the other. */
  turns: [number, number, number];
  /** Round over the head, from the right to ahead to the left; or round beside the leg, from below to ahead to above. */
  round: 'over' | 'side';
  /** Where in its round it is let go, degrees from where that begins (the right; below). */
  leaves: number;
}
/** How far round a whirled cord is `t` seconds into its clip, radians (0: to the right, or below). */
export const whirlTurn = (w: ClipWhirl, t: number): number => {
  const [v0, v1, T] = w.turns, gone = (at: number) => { const s = Math.max(0, at - w.from), u = Math.min(s, T); return v0 * u + ((v1 - v0) * u * u) / (2 * T) + v1 * (s - u); };
  return (gone(t) - gone(w.to)) * 2 * Math.PI + (w.leaves * Math.PI) / 180;
};
/** Which way a whirled cord stands out from the hand `t` seconds into its clip, in the character's space (to its left, up, ahead), and how much of it is whirled, 0..1. */
export function whirlAt(w: ClipWhirl, t: number): { way: [number, number, number]; much: number } {
  const much = t < w.from || t > w.to ? 0 : Math.min((t - w.from) / 0.45, 1), a = whirlTurn(w, t), low = 0.16 + 0.9 * (1 - much) ** 2, level = Math.cos(low);
  return { way: w.round === 'over' ? [-Math.cos(a) * level, -Math.sin(low), Math.sin(a) * level] : [-0.12, -Math.cos(a), Math.sin(a)], much };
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
   * `Write` (0.74 for a figure of 1.75 m; 0.6 to 0.9 of that), the top the head of `Hammer` comes down on, the
   * top of the wood of `Saw` (0.72), the anvil of `Forge` (0.76, the iron 2 cm thick on it) and the struck end of the chisel of `Chisel`, 21 cm over
   * what its edge is on (these four from 0.55 to 1.15), where the edge of `ChopLog` stops in a log on the ground (0.4; 0.2 to 0.8), what the foot of the cup of `PourOut` and `OfferCup` is on: a
   * table, or the hand that holds it out (0.975; 0.55 to 1.15), and what the pail of `SetDownPail` and `TakeUpPail`
   * stands on (the floor, 0; a bench or a rim up to 0.9).
   */
  height?: number;
  /** `Stir`, for a pot that is not the library's: how far its rim is above what it stands on (0.15), and how wide it is there (0.26). With either, or `handle: false`, the pot is the game's own and `propsFor` makes none. */
  deep?: number;
  across?: number;
  /** `Stir`: false for a pot with no handle at its rim. The other hand is then on the thigh. */
  handle?: boolean;
  /**
   * How far ahead of the figure's place it is, which is as far as an arm has it: the figure leans out to it. The middle of the pot of `Stir` (0.42
   * as drawn; 0.34 to 0.6), where `Hammer` strikes (0.38), `Forge` too (0.46), the chisel of `Chisel` (0.36) and where the saw of `Saw` goes
   * through the wood (0.5): of these four 6 cm less to 14 cm more.
   */
  ahead?: number;
  /**
   * `Stir`: the pot is over an open fire this wide (a fire pit, a ring of stones; metres across), and not on a top of
   * the game's. `propsFor` then gives a trivet that stands in the fire under the pot, as high as `height`, and the
   * clip's places name the middle of the fire (`placesOf`): ahead of the cook by half its width and 0.34 more, the
   * toes short of its edge. The pot is in that middle where an arm has it there (a fire up to 0.52 wide), and otherwise
   * 0.6 ahead, on the cook's side of the middle; `ahead` puts it somewhere else.
   */
  fire?: number;
  /** The `View` clips and those that aim: the gun they are played with (`carbine` as drawn), for the hands to be on its own fore-end and magazine and the eye behind its own sights. */
  gun?: GunId;
}

/** From and to which height, and how far ahead, a clip can be told that its work is (`Workplace.height`, `Workplace.ahead`; metres, for `Write` of a figure of 1.75 m). */
export interface ClipTakes {
  height: [number, number];
  ahead?: [number, number];
}

/**
 * What a part of a thing does while a clip plays (`PropDef.moves`, by name): `keys` how far of its way it is at each
 * moment; `held` from when to when the other hand has it (a magazine on its way out, a new one in), and `gone` while it
 * is nowhere to be seen. `workGun` does it to a gun. With `prop` it is a part of that thing of the clip's own (the handle
 * of a bellows, the ramrod of a musket), and `Flexoid.propAt` does it; `hand` is then the hand that has it, where that
 * is not the one the thing is not in.
 */
export interface GunWork {
  prop?: PropId;
  hand?: 'L' | 'R';
  part: string;
  keys?: [t: number, k: number][];
  held?: [from: number, to: number][];
  gone?: [from: number, to: number][];
}

/**
 * A thing that leaves the hand while the clip plays and comes back to one: a ball that is bounced, balls that are
 * juggled. It is in `hand` as the clip begins, and each of `ways` has it in the air from one moment to another (past
 * the end of a loop: into its next round) and then `into` a hand; by way of the floor with `bounce`, turning over
 * `spin` times. Where the hands are at those moments is worked out for each body as the clip is baked, and
 * `Flexoid.propAt` has the thing between them.
 */
export interface ClipToss {
  prop: PropId;
  also?: PropId[];
  hand: 'L' | 'R';
  ways: { from: number; to: number; into: 'L' | 'R'; bounce?: true; spin?: number }[];
}

/** Where the other of two stands, seen from the one who plays the clip: metres to the left of it and ahead of it (at 1.75 m), turned so many degrees to the left of the way it faces. For a clip played mirrored, `left` and `yaw` with the other sign, and the other's clip mirrored as well. */
export interface ClipOther { clip: string; left: number; ahead: number; yaw: number }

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
  /** For a clip that is under way only at first (a dodge, a throw backwards): how many seconds it goes at that speed from its beginning. After them it stays where it is. Left out: for the whole of it. */
  travels?: number;
  /** Degrees to turn the character, spread evenly over the clip, for the feet to hold their ground (left is positive). */
  turn?: number;
  /** Where the figure ends up from where it started (metres at 1.75 m: left, up, forward), for a clip that climbs out of its spot: put the character there when it ends. */
  ends?: [number, number, number];
  /** The stretch of a one-shot that can be gone round for as long as a game likes (seconds, from and to): the pose at its end is the one at its beginning. Played again with `at` its beginning and `fade` 0 when it comes to its end, or let go on. */
  loops?: [number, number];
  /** Which heights the thing it is done at can have, for a clip that `Flexoid.workAt` can be told one for. */
  takes?: ClipTakes;
  /** What the clip does to somebody, where it is a blow, a shot or a spell let go: what a game's rules read, without a figure or a picture. */
  blow?: BlowInfo;
  /** The clip is one half of an act of two, started in the same frame: which clips the other may have, and where the other one stands with each. */
  with?: ClipOther[];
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
  /** The clip whirls a cord of the thing it is done with. */
  whirl?: ClipWhirl;
  /** The things the clip lets go of and has again (`propsFor` makes each of them). */
  tossed?: ClipToss[];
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
  /**
   * Laid over a gait as an 'upper' gesture, its trunk faces where the figure does, however far the gait has the hips turned to a side or
   * swings them: for what is struck, thrown or aimed ahead. A hand that finds a place on the hips goes with them instead.
   */
  squares?: true;
  /** The clip's moments, in order: footfalls, the blow landing, the hand on the thing. Left out where it has none. */
  marks?: ClipMark[];
  /**
   * The clip takes a thing from where it is kept on the body, or puts it back: with which hand, from which places and
   * what kinds of thing. The hand finds the place on each body; the baked clip says which place it was given (`userData.carry`).
   */
  carry?: ClipCarry;
  /** The clip whose pose it begins in and the one whose pose it ends in: a draw ends in `Guard`, a parry begins in it too. The pose of a clip is its first, of one that `holds` its last. Which clip may follow which without a jump, then. Left out: standing easy, as every one-shot starts and ends. */
  from?: string;
  into?: string;
  /** A gait whose stride follows the body (`Manner`): the old and the heavy step shorter. `speed` here is that of a grown body in its prime; on a baked clip (`userData.speed`) it is this body's. */
  paced?: boolean;
  /** Too quick for thirty frames a second (a foot that goes back at 5 m/s): baked with twice as many. */
  fine?: boolean;
  /** On a baked clip: it was baked the other way round, left for right, as a left-hander does it. Hands, marks and carry are those of the mirrored clip. */
  mirrored?: boolean;
  /** Its hands are on a gun with parts of its own (`GUN_IDS`), and it is baked for the one the character has (`Flexoid.armed`). */
  armed?: true;
  /** What the parts of the gun in its hands do meanwhile (`workGun`), or those of a thing of the clip's own (`GunWork.prop`). */
  works?: GunWork[];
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
export type ClipDef = ClipInfo & {
  fn: PoseFn;
  /** How much of the body's own part is laid under the arms as the clip is baked (`bodily`), against what the clip leaves out by itself: 0 none, for a figure that is to stand like a post. Default 1. */
  body?: number;
};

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
const _q = new Quaternion(), _s = new Quaternion(), _v = new Vector3();
/** How far the weight of the arms and the legs of a pose is above its hips, as a share of the whole body's (leg lengths): what is thrown up there takes the hips down as much. */
export function limbs(p: Pose): number {
  let up = 0;
  for (const side of ['Left', 'Right'] as const) {
    const s = side === 'Left' ? 1 : -1, foot = side === 'Left' ? p.footL : p.footR;
    // (the leg by where its ankle is from its hip, the knee ahead of that line; the arm by its own turns, from the shoulder)
    const a = foot.pitch * (Math.PI / 180), free = foot.free, z0 = foot.pitch >= 0 ? 0.15 : -0.082, y0 = foot.pitch >= 0 ? 0.023 : 0;
    const dy = foot.y + (1 - free) * (y0 + (0.091 - y0) * Math.cos(a) + z0 * Math.sin(a) - 0.091) - 1 - p.hipsOffset.y, dz = foot.z + (1 - free) * (z0 + (0.091 - y0) * Math.sin(a) - z0 * Math.cos(a)) - p.hipsOffset.z;
    const far = Math.min(Math.sqrt(dy * dy + dz * dz), 0.9995), ky = -0.512 * Math.cos(Math.acos(Math.min(1, (0.0242 + far * far) / (1.024 * far))) + Math.atan2(dz, -dy));
    up += 0.043 * ky + 0.0465 * (ky + (dy - ky) * 0.43) + 0.0145 * dy;
    _q.copy(p.q.Hips).multiply(p.q.Spine).multiply(p.q.Chest).multiply(p.q[`${side}Shoulder`]).multiply(p.q[`${side}UpperArm`]);
    const upper = _v.set(s * 0.306, 0, 0).applyQuaternion(_q).y, fore = _v.set(s * 0.283, 0, 0).applyQuaternion(_s.copy(_q).multiply(p.q[`${side}LowerArm`])).y;
    up += 0.0123 * upper + 0.016 * (upper + 0.43 * fore) + 0.006 * (upper + fore);
  }
  return up;
}
const _lean = new Quaternion(), _X = new Vector3(1, 0, 0), _Y = new Vector3(0, 1, 0), _Z = new Vector3(0, 0, 1);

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
  /**
   * 0..1: a leap for height and not for length: the leading knee driven up to the chest and the other heel under the
   * seat, both arms thrown up, the legs let down again for the ground, and a landing that goes deep.
   */
  tall?: number;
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
  const G = 9.81 / 0.88, give = o.give ?? 0.05, high = o.high ?? 0.06, thrown = o.thrown ?? 0, tall = o.tall ?? 0, RAD = Math.PI / 180;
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
  // the push begins where the gait's hips are lowest over the foot
  const t0 = Math.max(0, off - (o.load ?? 0.11)), bottom = land + 0.5 * Math.min(o.down, 0.5) * R;
  // the gait hangs at one moment of its stride while the body is up; no quicker at the ends of that than it was going
  const m = Math.min(1 / R, (3 * (0.5 - o.off)) / o.air);
  // a tall one: the arms are on their way up before the foot has left, and down again before the other lands
  const up = new Pose(), ramp = (t: number, a: number, b: number) => ease(Math.min(1, Math.max(0, (t - a) / (b - a))));
  const reached = (p: Pose, t: number, y: number) => {
    const arms = tall * ramp(t, off - 0.12, off + 0.12) * (1 - ramp(t, land - 0.2, land + 0.12)), s = (t - off) / o.air;
    // (thrown up past the head, the one across from the driven knee the higher; they float out as it hangs)
    const wide = ramp(t, off, land);
    up.arm('L', { raise: -70 + 16 * wide, swing: 128 - 30 * wide, elbow: 52 - 16 * wide, shrug: 12, twist: 0 });
    up.arm('R', { raise: -66 + 18 * wide, swing: 104 - 36 * wide, elbow: 66 - 18 * wide, shrug: 9, twist: 0 });
    for (const side of ['Left', 'Right'] as const) for (const b of ['Shoulder', 'UpperArm', 'LowerArm', 'Hand'] as const) p.q[`${side}${b}`].slerp(up.q[`${side}${b}`], 0.85 * arms);
    if (s <= 0 || s >= 1) return;
    // the legs: drawn up under the body as it rises, let down for the ground from its top
    const leg = (foot: Pose['footL'], w: number, thigh: number, knee: number, point: number) => {
      const a = thigh * RAD, b = (knee - thigh) * RAD, pitch = knee - thigh + point;
      foot.z += (0.512 * Math.sin(a) - 0.488 * Math.sin(b) - foot.z) * w;
      foot.y += (y + 1 - 0.512 * Math.cos(a) - 0.488 * Math.cos(b) - foot.y) * w;
      foot.pitch += (pitch - foot.pitch) * w;
      foot.free = Math.max(foot.free, w);
    };
    const lead = tall * ramp(s, 0, 0.36) * (1 - ramp(s, 0.5, 0.96)), trail = tall * ramp(s, 0.04, 0.5) * (1 - ramp(s, 0.72, 1.15));
    leg(p.footR, 0.92 * lead, 88, 96, 14);
    leg(p.footL, 0.9 * trail, 12, 98, 22);
    p.q.Hips.multiply(_lean.setFromAxisAngle(_X, -6 * lead * RAD));
    p.q.Chest.multiply(_lean.setFromAxisAngle(_X, (-6 * ramp(s, 0, 0.3) * (1 - ramp(s, 0.3, 0.6)) + 8 * lead) * tall * RAD));
  };
  const shape: (p: Pose, t: number, sunk?: (t: number) => number, dip?: [number, number]) => void = (p, t, sunk, dip = [0, 0]) => {
    const u = t < off ? t / R : t < land ? hermite(t, off, o.off, m, land, 0.5, m) : 0.5 + (t - land) / R;
    o.gait(p, t, u >= 1 ? 0 : u);
    const k = ease(Math.min(1, Math.max(0, (t - off) / 0.1))) * (1 - ease(Math.min(1, Math.max(0, (t - land + 0.1) / 0.1))));
    // the hips: the gait's own to the push, thrown, a flight, a landing that gives, and the gait's again
    const had = p.hipsOffset.y;
    let y = had;
    if (t > t0) {
      const up = own(p, o.off), down = own(p, 0.5), top = down + high;
      if (t < off) y = hermite(t, t0, ...going(p, t0 / R), off, up, v0 - dip[0]);
      else if (t < land) y = up + (top - up) * ((t - off) / o.air) + 0.5 * G * (t - off) * (land - t) - (sunk?.(t) ?? 0);
      else if (t < bottom) y = hermite(t, land, top, v1 - dip[1], bottom, down - give, 0);
      else {
        // (a deep landing is not risen out of in the one step: what is left of it goes over the rest of the clip)
        const k = (t - bottom) / (T - bottom), at = 0.5 + (bottom - land) / R, [low, rate] = going(p, at);
        y = had + (down - give - low) * (1 - k * k * k * (10 - 15 * k + 6 * k * k)) - rate * (t - bottom) * (1 - k) ** 3;
      }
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
    if (tall > 0) reached(p, t, y);
    if (thrown <= 0 || t <= off || t >= land) return;
    // a leap's own shape, from the push to where the foot is let down again: it is thrown open, hangs, and gathers
    const s = (t - off) / o.air, w = thrown * ease(Math.min(1, s / 0.34)) * (1 - ease(Math.min(1, Math.max(0, (s - 0.62) / 0.38))));
    // the leg that will land reaches out ahead, knee up and toes up; the one that pushed off trails long, its toes pointed
    p.footR.z += 0.36 * w;
    p.footR.y += 0.155 * w;
    p.footR.pitch -= 18 * w;
    p.footL.z -= 0.03 * w;
    p.footL.y += 0.155 * w;
    p.footL.pitch += 18 * w;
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
  // it is the body's weight that flies as a thrown thing does, not its hips: what the legs and the arms take up of it
  // takes them down. Measured on the leap's own poses, for each manner of body
  const made = new Map<string, { sunk: (t: number) => number; dip: [number, number] }>();
  const fn: PoseFn = (p, t) => {
    const key = `${p.manner.old} ${p.manner.heavy} ${p.manner.young}`;
    let m = made.get(key);
    if (!m) {
      const q = new Pose(), at = (t: number) => (q.reset(), shape(q, t), limbs(q)), N = 24, h = o.air / N;
      q.manner = p.manner;
      q.size = p.size;
      const w = Array.from({ length: N + 1 }, (_, i) => at(off + i * h + (i ? (i === N ? -1e-6 : 0) : 1e-6)));
      const over = w.map((v, i) => v - w[0] - ((w[N] - w[0]) * i) / N);
      const sunk = (t: number) => {
        const x = Math.min(Math.max((t - off) / h, 0), N - 1e-6), i = Math.floor(x);
        return over[i] + (over[i + 1] - over[i]) * (x - i);
      };
      made.set(key, (m = { sunk, dip: [(over[2] - over[0]) / (2 * h), (over[N] - over[N - 2]) / (2 * h)] }));
    }
    shape(p, t, m.sunk, m.dip);
  };
  return { fn, duration: T, leap: off, land };
}
