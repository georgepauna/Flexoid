import { Pose } from './pose';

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

