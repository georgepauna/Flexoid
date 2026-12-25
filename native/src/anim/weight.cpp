#include "weight.h"
#include "../core/math.h"

namespace fx::anim {
namespace {

/**
 * A body's weight, bone by bone: the share of it each piece carries, and how far along from the bone's joint to the
 * next it sits (the usual figures for a grown body, near enough for any build here).
 */
constexpr struct { Bone from, to; double share, along; } MASS[] = {
  {Neck, Head, 0.08, 2},
  {Hips, Spine, 0.142, 0.3},
  {Spine, Chest, 0.139, 0.5},
  {Chest, Neck, 0.216, 0.5},
  {LeftUpperArm, LeftLowerArm, 0.028, 0.44},
  {LeftLowerArm, LeftHand, 0.016, 0.43},
  {LeftHand, LeftHand, 0.006, 0},
  {LeftUpperLeg, LeftLowerLeg, 0.1, 0.43},
  {LeftLowerLeg, LeftFoot, 0.0465, 0.43},
  {LeftFoot, LeftToes, 0.0145, 0.5},
  {RightUpperArm, RightLowerArm, 0.028, 0.44},
  {RightLowerArm, RightHand, 0.016, 0.43},
  {RightHand, RightHand, 0.006, 0},
  {RightUpperLeg, RightLowerLeg, 0.1, 0.43},
  {RightLowerLeg, RightFoot, 0.0465, 0.43},
  {RightFoot, RightToes, 0.0145, 0.5},
};

}  // namespace

Vec3 massCentre(const Fn<Vec3(Bone)>& at) {
  Vec3 out;
  for (const auto& [from, to, share, along] : MASS) out.addScaledVector(at(from).lerp(at(to), along), share);
  return out;
}

double flight(double t, double t0, double t1, double y0, double y1, double slow) {
  const double k = min(max((t - t0) / (t1 - t0), 0), 1);
  return y0 + (y1 - y0) * k + ((0.5 * GRAVITY * slow) / LEG) * pow(t1 - t0, 2) * k * (1 - k);
}

}  // namespace fx::anim
