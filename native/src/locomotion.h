#pragma once
#include "Flexoid.h"
#include "base.h"

namespace fx {

/** What going faster comes to: a run that opens into longer and longer leaps, or a sprint and no more. */
enum class Top : uint8_t { leaps, sprint };

struct LocomotionOptions {
  /**
   * What the fastest going is. `leaps`: past a fast run every step becomes a longer leap, four metres and more
   * at 8.6 m/s. `sprint`: it stays a man's sprint, 6.8 m/s and a little over.
   */
  Top top = Top::leaps;
  /** The gaits it goes through, slowest first, in place of its own (empty). */
  List<Str> gaits{};
  /** What it does standing still. */
  Str idle = "Idle";
  /** Metres a second each second it picks up speed by, and loses it by (at 1.75 m). `INF`: it is at the speed asked for at once. */
  double accel = 9;
  double brake = 16;
  /** How much the trunk leans into speeding up, slowing down and turning (0: not at all). */
  double lean = 1;
  /** False: one gait at a time, the nearest, and none blended with the next: for a figure far off. */
  bool blend = true;
  /**
   * True: a stride is reckoned by how long this body's legs make it. False: by its height, a thirtieth or so more than that,
   * which a foot slips back where no `Planter` holds it. Going another way than it faces it is always the first.
   */
  bool fit = false;
  /** Plays a clip, where something stands between this and the flexoid (it must pass `at` and `mirror` on). Default: `Flexoid::play`. */
  Fn<std::shared_ptr<AnimationAction>(const Str& name, const PlayOptions& opts)> play{};
};

/**
 * Going on foot at any speed, from a slow amble to a run and into leaps: give it the speed you want each frame and
 * move the character at the speed it gives back. The gait is made for that speed (the two drawn next to it, blended
 * at the same moment of the stride), so the steps get longer and quicker as it goes faster and the feet stay where
 * they come down. It walks up to about 2.1 m/s and runs from there. It leans into speeding up, slowing down and turning.
 *
 *     Locomotion go(flexoid);
 *     // each frame, before flexoid.update(dt):
 *     const double speed = go.update(dt, wanted);
 *     character.position.addScaledVector(forward, speed * dt);
 *     character.position.y = ground + go.rise;
 *
 * `jump(height)` takes a jump at any speed, that high, off the next foot that is down for it, and comes back into the
 * gait in step; standing, it is one on the spot. `leap(3)` is one that flies three metres. `roll()` goes over the
 * shoulders and up into the gait again. Speeds are this body's own: the old and the heavy make less of each gait
 * (`speedOf`), in metres a second for a figure of its height. (The flexoid is not copied: it has to outlive this.)
 *
 * Whoever has somebody before them goes one way and faces another: set `heading` to the way it is to go, in degrees to the
 * left of the way it faces, and move the character along `way`, which follows it as fast as a body gets round.
 */
class Locomotion {
 public:
  Top top;
  const Str idle;
  double accel, brake, lean;
  bool blend;
  /** Its strides are as long as this body's legs make them: see `LocomotionOptions::fit`. */
  bool fit;
  /** The clip that has the most of the body (empty: none yet), and whether both feet are off the ground in a leap. */
  Str clip{};
  bool airborne = false;
  /** In a leap with both feet off the ground: the seconds until one comes down. 0 otherwise. */
  double flight = 0;
  /**
   * In a jump: how far the body is above where its clips have it at this moment, metres (below it, in one lower than
   * they are drawn). Add it to the height the character is at. 0 otherwise.
   */
  double rise = 0;
  /** The speed over the ground the feet are drawn for at this moment. */
  double speed = 0;
  /** The way it is to go, degrees to the left of the way it faces: 90 to its left, 180 straight back. */
  double heading = 0;
  /** The way over the ground the feet are drawn for at this moment, the same way counted: move the character along it. */
  double way = 0;
  /**
   * How much of a gait's own stride is taken, where something else shortens it: the treads of a flight of stairs, a load
   * carried. The legs are played as fast as for the full stride and a `Planter` keeps the feet where they come down.
   */
  double stride = 1;
  /** How long its steps are of what they are at the speed it goes, where a foot is to come down at one place (the edge it leaps from): shorter ones come as much quicker. */
  double trim = 1;

  explicit Locomotion(Flexoid& flex, LocomotionOptions opts = {});
  Locomotion(const Locomotion&) = delete;
  Locomotion& operator=(const Locomotion&) = delete;

  /** The gaits it goes through where it was given none of its own, slowest first. */
  static const List<Str>& ladder(Top top);
  /** The gaits it goes through, slowest first. */
  const List<Str>& gaits() const;
  /** The speed this body walks at, where nobody hurries. */
  double walk() const;
  /** The fastest it goes, the way it is to go. */
  double most() const;
  /** A gait's speed over the ground on this body. */
  double speedOf(const Str& name) const;
  /** In a leap or a roll: it will not change its mind until that is done. */
  bool busy() const { return doing != Doing::gait; }
  /**
   * A jump as high as asked (metres the body is thrown up; left out, as high as its gait leaps by itself), at the next
   * moment a foot can push off for it: a quarter of a second or so, half of one at the most. Standing, one on the spot. How long it is in the
   * air follows from how high it goes, and how far it gets from that and the speed it runs at. In the air it holds
   * the split of its stride where it is low, and is tucked up with the arms thrown high where it is high.
   */
  void jump(Opt<double> height = {});
  /**
   * The same by its length: `far` is the metres it has to fly, where that is more than the leap of its gait
   * (`leapIn()->air`, and no more than its `most`): it is in the air for as long as that takes at the speed it goes, and as much higher.
   */
  void leap(double far = 0);
  void roll();
  /** Something else was played on the flexoid: this begins again from whatever that left. */
  void reset();
  struct LeapIn { double to, step, air, most; };
  /**
   * What a leap asked for now would be, in metres over the ground at the speed it goes: how far off its push-off is
   * (`to`), how far apart two chances to push off are (`step`: the feet come down where they come down, and a leap
   * begins on one of them), and how far it flies (`air`; `most`: at the furthest, asked for with `leap(far)`). Nothing
   * where it is not in a gait that has a leap, or is in one. For whoever has an edge to leap from: asked while the
   * push-off is still short of the edge and the one after is not.
   */
  Opt<LeapIn> leapIn();
  /**
   * Call each frame before the flexoid's own `update`, with the speed wanted; gives the speed to move at. `now`: it is
   * moved at that speed by something else, and only the legs are to go with it.
   */
  double update(double dt, double want, bool now = false);

 private:
  using ActionPtr = std::shared_ptr<AnimationAction>;
  /** The jump out of a gait, as the gait would have it and for height. */
  using Pair = std::array<Str, 2>;
  enum class Doing : uint8_t { gait, leap, jump, roll };
  struct Rung {
    Str name;
    /** The gaits that are one way of going, and blend: the walks, the runs. */
    Str kind;
    /** Metres a second on this body, and metres a stride. */
    double speed, stride;
    /** The way it goes, degrees to the left of the way it faces, and how far the hips are turned with it. */
    double heading, hips;
    /** The moment of each half of the stride (of 0.5) at which a foot leaves the ground: in a walk the one behind, in a run the one that was down. */
    double off;
  };
  /** The gaits that go one way, slowest first. */
  struct Column { double heading; List<const Rung*> rungs; };
  struct Asked { bool roll = false; Opt<double> far, height; };
  /** The jump it is in: its two clips and how much of the high one, seconds in the air and how many of them have gone, the foot it goes off, the moment of the stride it began at, and the seconds since it came down. */
  struct Arc { Pair pair; double high, T, drawn, t; bool side; double from, since; };

  Flexoid& flex;
  List<Str> own;
  decltype(LocomotionOptions::play) play;
  ActionPtr action;
  Doing doing = Doing::gait;
  /** Where in the stride it is, 0..1 from the left foot coming down. */
  double u = 0;
  /** How much of the gait each clip is, in the order they came in. */
  Named<double> share;
  Str kind;
  /** It goes backwards. */
  bool back = false;
  Opt<Asked> asked;
  double patience = 0;
  Opt<Arc> arc;
  double rate = 1, hurry = 1, pushed = 0, yaw = NaN, bank = 0;
  bool mixing = false;
  /** What the rungs were worked out for. */
  struct For { List<Str> gaits; bool blend; double K, pace; bool operator==(const For&) const = default; };
  Opt<For> key;
  List<Rung> steps;
  /** For each way that is not ahead (`FACING_WAYS`), one after the other. */
  List<List<Rung>> asides;

  /** The body's height over that of the figure the clips are written for. */
  double size() const;
  double shareOf(const Str& name) const;
  const Pair* leapsAt() const;
  const List<Rung>& rungs();
  /** The one or two ways there are gaits for that the way it goes lies between, and how far it is from the first to the second. */
  struct Between { List<Column> of; double t; };
  Between columns();
  double steers(double heading) const;
  double mostOf(const Str& last) const;
  List<const Rung*> every();
  struct Evens { double on, off; };
  double even = 0;
  Evens evens();
  double length(bool now = false);
  void shares(double speed, double aim, double dt);
  void put(double over = 0, double fade = 0.25);
  List<MixPart> arcParts(double over) const;
  void lay(const List<MixPart>& parts, double fade);
  void start(const Str& name, const PlayOptions& opts);
  void pull(double ahead, double aside);
  void feel(double dt, double was);
  void go(double dt, double want, bool now);
  double toward(double want, double up, double down, bool now);
  Arc arcOf(const Pair& pair, Opt<double> height, double far, bool side, double from) const;
  void aloft();
  void landed(double over);
  void strides(double step, double dt);
  void fly(double dt, double want);
  void spring(double dt, double want);
};

}  // namespace fx
