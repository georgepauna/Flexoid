#include "turn.h"

#include "math.h"

namespace fx {

void armTurn(const Quat& upper, bool right, Quat& swing, Quat& half) {
  if (hyp(upper.x, upper.w) < 1e-6) { // straight through the chest
    swing = upper;
    half = Quat();
    return;
  }
  // as a left arm: x out to the side, y up, z ahead (the turn about x reads the same on both sides)
  Vec3 d(right ? -1 : 1, 0, 0);
  d.applyQuaternion(upper);
  const double behind = smoothstep(0.3, 0.9, -d.z), from = (PI / 2) * (behind - smoothstep(0, 0.8, d.y) * (1 - behind));
  double turn = 2 * atan2(upper.x, upper.w) - from;
  turn = from + turn - 2 * PI * round(turn / (2 * PI));
  half.set(sin(turn / 4), 0, 0, cos(turn / 4));
  swing.copy(upper).multiply(Quat(-sin(turn / 2), 0, 0, cos(turn / 2)));
}

}  // namespace fx
