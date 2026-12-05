import { BoneName } from '../core/bones';
import { Pose } from './pose';
import type { SeatInfo } from './contact';
import type { GesturePart } from './layer';
import type { ClipCarry } from '../carry';

export type ClipGroup = 'Basics' | 'Move' | 'Traverse' | 'Talk' | 'Feel' | 'Act' | 'Work' | 'Fight' | 'Ranged';

/** What a hand has hold of in a clip, for a game that puts the thing in it (see `Flexoid.hold`). */
export interface HandUse {
  /** What the clip was drawn for, in a few words. */
  thing: string;
  /**
   * 'handle': the fist is round a haft, a hilt or a grip. Put the thing on this hand's grip point.
   * 'item': a small thing in the fingers or on the palm. On the grip point too, the fingers left to the clip.
   * 'support': the hand steadies what the other one holds. Nothing goes on it.
   * 'fixed': the hand is on something that stays where it is: a wheel, reins, the work on a bench. Nothing goes on it.
   */
  grip: 'handle' | 'item' | 'support' | 'fixed';
  /** Seconds into the clip at which the hand takes the thing up, and lets it go. Left out: it has it from the start, and to the end. */
  from?: number;
  to?: number;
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
  /** On a baked clip: it was baked the other way round, left for right, as a left-hander does it. Hands, marks and carry are those of the mirrored clip. */
  mirrored?: boolean;
}

/**
 * The marks a clip went through between two of its times, in order. Call it each frame with the action's time before
 * and after the mixer's update. From `from` up to but not including `to`; when a loop has gone round (`to` is the
 * smaller) those to the end, then those from the start. Takes a `CLIP_INFO` entry or a clip, baked or loaded from a file.
 */
export function marksPassed(clip: { duration: number; marks?: ClipMark[]; userData?: { marks?: ClipMark[] } }, from: number, to: number): ClipMark[] {
  const marks = clip.marks ?? clip.userData?.marks;
  if (!marks || from === to) return [];
  if (to > from) return marks.filter((m) => m.t >= from && m.t < to);
  return [...marks.filter((m) => m.t >= from), ...marks.filter((m) => m.t < to)];
}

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

