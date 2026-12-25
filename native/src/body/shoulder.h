#pragma once
#include "../core/bones.h"
#include "../core/rig.h"
#include "../core/tube.h"

namespace fx::parts {
struct Ctx;
}

namespace fx::body {
using parts::Ctx;

/** How far past the arm's surface a point of the torso lies (metres along the torso, 0 where it is still outside). */
struct Past {
  double past = 0;
};

/**
 * The chest and the back run out onto the arm in an arc tangent to both,
 * instead of meeting it at a seam. Given a point of the torso's surface and
 * its normal there, this is how far the skin is lifted, and `n` is changed to
 * the way it is lifted: along that normal, less what of it goes round the arm.
 * The body uses it for the skin, garments for whatever lies over it. `info`,
 * if given, is told how far past the arm's surface the point lies.
 * It looks at the rig's arm, which has to be there for as long as it is asked.
 */
class ShoulderBlend {
 public:
  explicit ShoulderBlend(const Ctx& c);
  double operator()(const Vec3& p, Vec3& n, Past* info = nullptr) const;

 private:
  double shoulderY, shX;
  const Tube* arm;
};
inline ShoulderBlend shoulderBlend(const Ctx& c) { return ShoulderBlend(c); }

/**
 * The skin of the shoulder hangs partly from the upper arm, more so the further
 * out it is. The torso, a bare arm and whatever is worn over either take their
 * weights from this one field, so where they meet they move as one in any pose.
 * It looks at the rig, which has to be there for as long as it is asked.
 */
class ShoulderSkin {
 public:
  explicit ShoulderSkin(const Ctx& c);
  /** How much of the skin at a point hangs from the upper arm, 0..1. On the arm itself the share depends only on how far out the point is. */
  double share(const Vec3& p, bool onArm = false) const;
  /** Give a point of the torso (or of anything worn on it) its share of the upper arm. */
  void torso(Skin& s, const Vec3& p) const;
  /** Hold the root of an arm (or of a sleeve) to the torso by the same share. */
  void arm(Skin& s, const Vec3& p) const;
  /** What the trunk itself hangs on at a point by the shoulder, into `out`: the torso's bones at that height, and beside the joint the collar bone. */
  Skin& trunk(const Vec3& p, Skin& out) const;

 private:
  Skin& collared(Skin& s, const Vec3& p) const;
  double shoulderY, shX, capR;
  const Tubes* t;
};
inline ShoulderSkin shoulderSkin(const Ctx& c) { return ShoulderSkin(c); }

}  // namespace fx::body
