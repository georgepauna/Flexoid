#pragma once
#include "rig.h"

namespace fx {

/** Height of the head the ear's own measures are drawn for (chin to crown, metres, at `U` = 1). */
inline constexpr double HH = 0.229;

/** Where an ear sits on a head and which way it grows: `U` the scale of the head, `es` that of the ear on it. */
struct EarFrame {
  Vec3 O;
  Vec3 up;
  Vec3 out;
  Vec3 back;
  double es = 1;
  double U = 1;
};

EarFrame earOn(const Tube& head, const Dims& d, double earSize, double sgn);

/** The lobe of an ear in the ear's own outline (`earFrame`): the middle of its pad along `back` and `up`, and how far out its front and its back are there. */
inline constexpr struct { double back = 0.0017, up = -0.0219, front = 0.0018, behind = -0.0075, foot = -0.0285; } LOBE;
/** Where an earlobe is pierced. */
Vec3 pierced(const EarFrame& f);

}  // namespace fx
