#pragma once
#include "solid.h"
#include "tube.h"

namespace fx {

/**
 * The curves where the trunk runs into a thigh, for tuning: how wide the hollow is that the two meet in (metres).
 * `fold` is it under the inner half of a cheek, `cheek` further out.
 * Under the seat it is a fold; in the groin and at the side of the hip a wide sweep, and wider still in the middle
 * of the front, where the two groins run together over the wedge the trunk ends in (`pubis`).
 */
inline constexpr struct { double fold = 0.01, cheek = 0.03, groin = 0.022, pubis = 0.045, flank = 0.036; } HOLLOW;

/**
 * The cheeks of a full seat, for tuning: what they are at the top of the Seat slider (reference metres, for hips of
 * the usual size). `at` is the middle of the left one: out from the middle of the body, over the hip joints, behind
 * the trunk's axis; `r` its half sizes the same three ways. `join` is how wide the hollow is that a cheek runs into
 * the trunk in, `mid` how far to either side of the middle the two round into each other, and `from` how much of
 * its size a cheek has where the slider is at 1: small enough to lie inside the trunk, so nothing starts with a jump.
 */
inline constexpr struct { V3 at{0.066, -0.028, 0.086}, r{0.07, 0.068, 0.07}; double join = 0.022, mid = 0.02, from = 0.67; } CHEEK;

/** A cheek as it is on one body: how full the seat is (0..1), and the left one's middle and half sizes (the right is its mirror image). */
struct Cheeks {
  double full = 0;
  Vec3 at;
  Vec3 r;
};

/**
 * The cheeks of a seat that is `full` (0..1, over the top of the Seat slider): none where it is not. The trunk's rings
 * are one form right across, two cheeks only by their square corners, which is what a firm seat needs. A full one
 * is two rounds with a valley between them, fullest higher up, each with an underside of its own: a ball on each
 * side, which grows out of the trunk as the slider goes up. `wide` and `deep` are how much wider and deeper than
 * usual the hips are.
 */
Opt<Cheeks> makeCheeks(double full, double hipY, double wide, double deep);

/** The trunk and the left thigh, each as a solid, and how wide the hollow between them is at a point. It looks at the two tubes. (`Hips` in TypeScript, which is a bone here) */
class HipsSolid {
 public:
  HipsSolid(const Tube& torso, const Tube& leg, const Opt<Cheeks>& cheeks);
  double T(const Vec3& q) const;
  double L(const Vec3& q) const { return thigh(q); }
  double wide(const Vec3& q) const;

 private:
  double half;
  Solid trunk, thigh;
  Opt<Cheeks> cheeks;
  double least = 0;
};

/**
 * The hips as one form: the trunk and a thigh run together, with a hollow where they meet that is a fold behind and
 * a sweep in front and at the side. A full seat's cheeks are part of the trunk.
 */
inline HipsSolid hipsSolid(const Tube& torso, const Tube& leg, const Opt<Cheeks>& cheeks) { return HipsSolid(torso, leg, cheeks); }

/**
 * The hips as cloth lies on them, for tuning (metres): the least width of the hollow between trunk and thigh
 * (`join`: cloth spans a fold that skin goes into), how far a seat goes under a trouser leg once the thigh has
 * taken over from the trunk (`under`), and how far the hollow still stands off the thigh where it starts to and
 * where it has got there (`proud`: no further than the thinnest thing worn on a leg is thick, or skin shows).
 */
inline constexpr struct { double join = 0.03, under = 0.006; V2 proud{0.0025, 0.0005}; } SEAT;

/** Which body a seat is of: one of the same has the same table (all of its sliders, and how far its head is a person's). */
using SeatKey = std::array<double, 34>;

/**
 * What lies over the torso's own surface at the hips, for whatever is worn there: the trunk and the thighs as one
 * form, as the skin has them (`hipsSolid`). A seat drawn on the torso then lies on the hips as they are, out over
 * the top of each thigh and round under the buttocks, and is not a bag that the legs come out of; where the thigh
 * has taken over and the hollow between has run out it goes under, so a trouser leg drawn on the leg crosses it
 * with nothing open between. Worked out once, on first use: how far out the form is from the middle of the torso's
 * rings, by height and direction. The right side is the left's mirror image. `body` says which body this is: one of
 * the same has the same table, and it is nine tenths of what the skeleton of another figure of a person takes.
 */
Fn<void(Vec3&)> seatRelief(const Tube& torso, const Tube& leg, const Opt<Cheeks>& cheeks, const SeatKey& body);

}  // namespace fx
