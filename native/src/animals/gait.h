#pragma once
#include "pose.h"

namespace fx::animals {

/**
 * A way of going, for any number of legs. Lengths are leg lengths and `time` is seconds a stride for a leg one metre
 * long (a shorter leg goes round faster, as the root of its length: a mouse and a horse in the same gait move alike).
 * As a part of one (`Partial<Gait>`) it says only what it says: nought `stride`, `down`, `time` and no `beats` are not said.
 */
struct Gait {
  double time = 0;
  /** How far a stride takes it. */
  double stride = 0;
  /** How much of a stride a foot is on the ground: over a half is a walk, under it there is a moment in the air. */
  double down = 0;
  /** When in the stride each foot comes down, 0 to 1. */
  Named<double> beats;
  /** How high the feet are lifted: all, or [fore, hind]. */
  Two lift;
  /** How far ahead of where it stands the middle of a foot's step is: [fore, hind]. */
  Two ahead;
  /** How much a lifted foot folds back at the wrist and the hock, and its toe, degrees: [fore, hind]. */
  Two flex;
  Opt<double> curl;
  /** How far the heel comes up before the foot leaves, degrees. */
  Opt<double> tip;
  /** The feet nearer to the middle line (under 0) or further out. */
  Opt<double> out;
  /** The trunk: carried higher or lower, up and down `times` a stride with its highest place at `at`. */
  Opt<double> carry;
  struct Beat { double much = NaN, times = 1, at = 0; explicit operator bool() const { return much == much; } };
  struct Once { double much = NaN, at = 0; explicit operator bool() const { return much == much; } };
  Beat bob;
  /** Its nose up and down once a stride (degrees), highest at `at`; the back rounded and stretched, roundest at `at`. */
  Once pitch;
  Once arch;
  /** From side to side with the hips and the shoulders: the trunk in leg lengths, the roll and the bend in degrees. */
  Opt<double> sway;
  Opt<double> roll;
  Opt<double> bend;
  /** The head nods (degrees), `times` a stride. */
  Beat nod;

  /** `{ ...this, ...o }`: whatever the other says over its own. */
  Gait& take(const Gait& o);
  /** The same as a new one: `a.gaits["walk"].with({.bob = {…}})` for `{ ...a.gaits.walk, bob: { … } }`. */
  Gait with(const Gait& o) const { Gait g = *this; return g.take(o); }
};

/** walk, trot, pace, canter, gallop, bound, stalk, slink, tripod, ripple */
const Rec<Gait>& GAITS();
/**
 * More of them, for whoever goes in none of these ways (`Object.assign(GAITS, …)`): one of a name that is there takes its
 * place. Called from the `bring_…` of the file they are in, before any animal is made.
 */
void registerGaits(const Named<Gait>& more);

struct StrideWay { double much = 1; bool back = false; double side = 0; double turn = 0; };
/**
 * The legs and the trunk of a gait at `u` (0 to 1) of its stride, laid on a pose. `much` under 1 takes shorter and
 * lower steps in the same time; `back` goes backward, `side` sideways (to its left), `turn` round to its left on the spot.
 */
void stride(APose& p, const Gait& g, double u, const StrideWay& o = {});
/** One gait on the way into another (`k` 0 to 1): the numbers between theirs. */
Gait between(const Gait& a, const Gait& b, double k);
/** How fast a gait goes, m/s, on legs so many metres long; and how long its stride takes. */
double gaitSpeed(const Gait& g, double leg);
double gaitTime(const Gait& g, double leg);

}  // namespace fx::animals
