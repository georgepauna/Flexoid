#include "solid.h"

namespace fx {

/** How far outside a ring a point of its plane is, along the line from the ring's middle (negative inside): `du`, `dv` from the middle along the ring's axes. */
static double off(const Ring& r, double du, double dv) {
  const double q = hyp(du, dv);
  const double ru = du >= 0 ? r.r[0] : r.r[1], rv = dv >= 0 ? r.r[2] : r.r[3];
  if (ru < 1e-6 || rv < 1e-6) return q;
  if (q < 1e-9) return -min(ru, rv);
  const double e = dv >= 0 ? r.e : r.eb, x = abs(du) / ru, y = abs(dv) / rv;
  // (on an axis the powers undo each other)
  if (x == 0 || y == 0) return q * (1 - 1 / (x + y));
  return q * (1 - 1 / (e == 2 ? hyp(x, y) : pow(pow(x, e) + pow(y, e), 1 / e)));
}

Solid::Solid(const Tube& tube) : tube(&tube), c0(tube.ring(0).c), c1(tube.ring(1).c) {}

double Solid::operator()(const Vec3& p) const {
  const Tube& t = *tube;
  const Vec3 &a = t.axis, &u = t.u, &v = t.v;
  const double s = t.s0 + (p.x - c0.x) * a.x + (p.y - c0.y) * a.y + (p.z - c0.z) * a.z;
  if (s <= t.s0) return p.distanceTo(c0);
  if (s >= t.s1) return p.distanceTo(c1);
  const Ring ring = t.ring((s - t.s0) / t.length);
  const Vec3& c = ring.c;
  const double x = p.x - c.x, y = p.y - c.y, z = p.z - c.z;
  return off(ring, x * u.x + y * u.y + z * u.z, x * v.x + y * v.y + z * v.z);
}

}  // namespace fx
