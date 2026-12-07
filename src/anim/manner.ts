/**
 * What of a body shows in the way it goes, each 0..1: the bent back of age, a heavy trunk, a child's light one.
 * `bakeClip` reads it off the body's sliders and gives it to the pose (`Pose.manner`); the gaits that are `paced` use it.
 */
export interface Manner {
  old: number;
  heavy: number;
  young: number;
}
export const NO_MANNER: Manner = { old: 0, heavy: 0, young: 0 };
const unit = (v: number) => Math.min(Math.max(v, 0), 1);
export function mannerOf(b: { stoop?: number; waist?: number; belly?: number; headSize?: number; height?: number }): Manner {
  return { old: unit((b.stoop ?? 0) * 1.5), heavy: unit(((b.waist ?? 1) - 1.05) / 0.4 + (b.belly ?? 0) * 0.6), young: unit(((b.headSize ?? 1) - 1.08) / 0.24) * unit((1.6 - (b.height ?? 1.75)) / 0.2) };
}
/** How much of a gait's stride and speed such a body makes: the old step short, the heavy a little shorter than most. */
export const paceOf = (m: Manner): number => 1 - 0.24 * m.old - 0.1 * m.heavy;
/** Something made for a pace, kept for the next frame that asks at the same one. */
export const paced = <T>(make: (pace: number) => T): ((pace: number) => T) => {
  const kept = new Map<number, T>();
  return (pace) => kept.get(pace) ?? (kept.set(pace, make(pace)), kept.get(pace)!);
};
