#pragma once
#include "../core/params.h"
#include "../core/rig.h"

namespace fx::body {

// The muscle under bare skin. A muscle is a belly between two ends, not a groove cut in a tube: each is laid out on the
// limb unrolled (how far along it, how far round) from where it starts to where it goes in, and stands out of the limb
// as a low dome. Where two of them meet there is a valley between, which is where the light and the ink find a line.

// Most of a belly is the body's own form, for whatever is worn as much as for the skin: `limbForm` and `trunkForm` lay that
// share of it over the tubes as their relief, so a sleeve lies on the shoulder and the calf that are in it. The skin adds
// the rest (`armAnatomy`, `legAnatomy`), and with it what cloth spans: the valleys, the bones, the tendons.

/** How much of a muscle is in the form under cloth: the rest is the skin's alone. */
inline constexpr double FORM = 0.72;

/**
 * How drawn a body's muscle is, 0..1: a hero's in full, a thin or a soft one's faintly, and rounder on a body with a
 * bust. `limb` is the slider of what it is drawn on.
 */
double tone(const BodyParams& P, double limb);

/** What the skin of an arm has over a point of its tube: over the tube as whatever is worn has it, or (`whole`) over its bare rings. */
Fn<void(Vec3&)> armAnatomy(const Dims& d, const BodyParams& P, double sgn, bool whole = false);
/** What the skin of a leg has over a point of its tube, or over its bare rings (`whole`). */
Fn<void(Vec3&)> legAnatomy(const Dims& d, const BodyParams& P, double sgn, bool whole = false);

/**
 * The muscle of the stomach, the flanks and the back, as a height over the trunk: `ax` out from the middle, `y` up from
 * the hip joints. (the plates of the chest, the collar bones and the cleft of the seat are drawn in `body.cpp`)
 */
class TrunkMuscle {
 public:
  explicit TrunkMuscle(const BodyParams& P);
  double operator()(double ax, double y, bool front, bool cloth = false) const;

 private:
  double k, lean, w, s, abs;
};
inline TrunkMuscle trunkMuscle(const BodyParams& P) { return TrunkMuscle(P); }

/**
 * The neck, by height over the shoulder joints and the angle round it (90 the front): the two cords from behind the
 * ears to the notch between the collar bones, the edge of the trapezius behind them, and the throat.
 */
Fn<double(double y, double a)> neckMuscle(const BodyParams& P, double top);

/** The relief of the left arm's tube: the muscle that whatever is worn on it lies on. */
Fn<void(Vec3&)> armRelief(const Dims& d, const BodyParams& P);
/** The relief of the left leg's tube. */
Fn<void(Vec3&)> legRelief(const Dims& d, const BodyParams& P);
/** The relief of the trunk: the muscle of the back, which a shirt lies on. (`trunkCloth` is its height, for the skin to add only the rest) */
Fn<double(double ax, double y, double z)> trunkCloth(const BodyParams& P);
Fn<void(Vec3&)> trunkRelief(const Dims& d, const BodyParams& P);

}  // namespace fx::body
