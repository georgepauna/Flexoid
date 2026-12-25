#pragma once
#include "../core/bones.h"
#include "../core/rig.h"
#include "../core/tube.h"

namespace fx::body {

/**
 * The curves of the hip, for tuning: the line a thigh turns under the trunk on (`line`: heights from the hip joint,
 * at the middle of the body and at its side) and over how much height above and below that line the skin passes
 * from the hips to the thigh (`band`). In front the line is the crease of the groin, and the pass is short. Behind
 * it is the fold under the seat, and the pass is long: the whole seat goes a little way with its thigh, as the
 * muscle in it does, or it would stay behind as a bag when a leg swings forward.
 */
struct HipLine { V2 line, band; };
inline constexpr struct {
  HipLine front{{-0.09, 0.005}, {0.03, 0.07}};
  HipLine back{{-0.1, -0.06}, {0.13, 0.1}};
  /** At the side of the hip the pass is longest of all: a leg that stands out to its side would else fold the flank in a notch. */
  V2 side{0.1, 0.13};
  /** Between the legs a point is both thighs' in equal parts; this far out to a side it is all that side's. */
  double mid = 0.05;
  /** Heights from the hip joint between which that ends: below the crotch a thigh is its own. */
  V2 under{-0.155, -0.11};
} HIP;

/**
 * The skin of the hip hangs partly from the thigh, more so the further down it is. The trunk, a bare leg and
 * whatever is worn over either take their weights from this one field, so where a seat meets a leg they move as
 * one in any pose, as the shoulder does (`shoulderSkin`). So does what a seat is found by (`seatContacts`).
 * It looks at the torso's tube, which has to be there for as long as it is asked.
 */
class HipSkin {
 public:
  HipSkin(const Dims& d, const Tube& torso);
  /** How much of what lies at a point goes with the thighs and not with the hips, 0..1. */
  double share(const Vec3& p) const;
  /** Give a point of the torso (or of anything worn on it) its share of the thighs. */
  void torso(Skin& s, const Vec3& p) const;
  /** Hold the top of a leg (or of a trouser leg) to the hips by the same share. */
  void leg(Skin& s, const Vec3& p) const;

 private:
  double own(const Vec3& p) const;
  double hipY, half;
  const Tube* tube;
};
inline HipSkin hipSkin(const Dims& d, const Tube& torso) { return HipSkin(d, torso); }

}  // namespace fx::body
