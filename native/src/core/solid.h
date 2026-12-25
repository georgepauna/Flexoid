#pragma once
#include "math.h"
#include "tube.h"

namespace fx {

// The body as one solid: each tube a field that is negative inside it and grows with the distance outside, and two
// tubes run together into one form with a hollow where they meet. A surface is then wherever the field is nought.

/** The lesser of two fields, rounded where they are within `k` of each other: two solids as one, with a fillet `k` wide between them. */
inline double smin(double a, double b, double k) {
  const double h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

/**
 * A tube as a solid: how far outside its rings a point is, and past an end that closes in a point, how far from that point.
 * It looks at the tube, which has to be there for as long as it is asked.
 */
class Solid {
 public:
  explicit Solid(const Tube& tube);
  double operator()(const Vec3& p) const;

 private:
  const Tube* tube;
  Vec3 c0, c1;
};
inline Solid solid(const Tube& tube) { return Solid(tube); }

/**
 * How far along a ray from inside a solid its surface is: the last place it is left, coming in from `far`. `f` is
 * about how far outside a point is, so the way in is taken in steps of that, and the crossing is then where a
 * straight line through the two values on either side of it says (two or three goes: the field is all but straight
 * there; a side that stays put counts half each time, so a field with a bend in it is still closed in on).
 */
template <class F> double leave(const F& f, const Vec3& o, const Vec3& d, double far) {
  double out = far, r = far, vo = 0, vr = 0;
  const auto on = [&](double at) { Vec3 q = o; return f(q.addScaledVector(d, at)); };
  for (int i = 0; i < 48 && vr >= 0; i++) {
    const double v = on(r);
    if (v < 0) vr = v;
    else {
      out = r, vo = v;
      r -= max(0.9 * v, 2e-4);
      if (r <= 0) return 0;
    }
  }
  if (vr >= 0 || out == r) return r;
  for (int i = 0, side = 0; i < 14; i++) {
    const double m = (r * vo - out * vr) / (vo - vr), v = on(m);
    if (abs(v) < 2e-6 || out - r < 4e-6) return m;
    if (v < 0) {
      if (side < 0) vo /= 2;
      r = m, vr = v, side = -1;
    } else {
      if (side > 0) vr /= 2;
      out = m, vo = v, side = 1;
    }
  }
  return (r * vo - out * vr) / (vo - vr);
}

/** Put a point that is near a solid's surface on it: down the slope of the field, a few millimetres at most, in `steps` goes. */
template <class F> Vec3& onto(const F& f, Vec3& p, int steps = 2) {
  const double e = 4e-4;
  for (int k = 0; k < steps; k++) {
    const double v = f(p);
    Vec3 g;
    g.x = f(Vec3(p.x + e, p.y, p.z)) - f(Vec3(p.x - e, p.y, p.z));
    g.y = f(Vec3(p.x, p.y + e, p.z)) - f(Vec3(p.x, p.y - e, p.z));
    g.z = f(Vec3(p.x, p.y, p.z + e)) - f(Vec3(p.x, p.y, p.z - e));
    g.multiplyScalar(0.5 / e);
    const double l2 = g.lengthSq();
    if (l2 < 1e-10) break;
    const double most = 0.004 / sqrt(l2);
    p.addScaledVector(g, -clamp(v / l2, -most, most));
  }
  return p;
}

}  // namespace fx
