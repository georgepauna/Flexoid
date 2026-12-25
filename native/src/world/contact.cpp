#include "contact.h"

namespace fx::world {

const Terrain& FLAT() {
  static const Terrain flat{.ground = [] { return 0.0; }};
  return flat;
}

// ---- stairs ---------------------------------------------------------------------------------------

V2 alongStairs(const Stairs& s, double x, double z) {
  const double dx = x - s.origin.x, dz = z - s.origin.z;
  return {dx * s.dir.x + dz * s.dir.z, dx * s.dir.z - dz * s.dir.x};
}

double stairsGround(const Stairs& s, double x, double z) {
  const auto [d, w] = alongStairs(s, x, z);
  if (abs(w) > s.width / 2 || d < 0 || d > s.run * s.count) return -INF;
  return s.origin.y + s.rise * min(s.count, floor(d / s.run + 1e-6) + 1);
}

double stairsSlope(const Stairs& s, double x, double z) {
  const double d = alongStairs(s, x, z)[0];
  return s.origin.y + s.rise * min(max(d / s.run + 0.5, 0), s.count);
}

V2 onTread(const Stairs& s, double x, double z, double heel, double toe) {
  const auto [d, w] = alongStairs(s, x, z);
  if (abs(w) > s.width / 2 || d < -toe || d > s.run * s.count + heel) return {x, z};
  // the tread the middle of the foot is over; the floor below the flight is tread -1, the landing above it the last
  const double mid = d + (toe - heel) / 2, i = floor(mid / s.run);
  const double lo = i * s.run + heel, hi = (i + 1) * s.run - toe;
  double to = d;
  if (i < 0) to = min(d, -toe);
  else if (i >= s.count) to = max(d, s.run * s.count + heel);
  else to = lo > hi ? (lo + hi) / 2 : min(max(d, lo), hi);
  return {x + (to - d) * s.dir.x, z + (to - d) * s.dir.z};
}

// ---- ladders --------------------------------------------------------------------------------------

double rungHeight(const Ladder& l, double i) { return l.base.y + l.first + i * l.spacing; }
int rungNear(const Ladder& l, double y) {
  return toInt(min(max(round((y - l.base.y - l.first) / l.spacing), 0), floor((l.top - l.base.y - l.first) / l.spacing + 1e-6)));
}
Vec3 onRung(const Ladder& l, double i, double side) {
  return {l.base.x + l.facing.z * side, rungHeight(l, i), l.base.z - l.facing.x * side};
}

// ---- ledges ---------------------------------------------------------------------------------------

Opt<LedgeWay> ledgeWay(double height, double body) {
  const double h = height / body;
  if (h < 0.22) return LedgeWay::step;
  if (h < 0.62) return LedgeWay::vault;
  if (h < 0.98) return LedgeWay::mantle;
  if (h < 1.52) return LedgeWay::hang;
  return {};
}

// ---- carrying -------------------------------------------------------------------------------------

CarryLoad carryWay(const Carryable& c, double body, Opt<double> weight) {
  const double bodyMass = weight ? *weight : 70 * pow(body / 1.75, 2);
  const double load = min(max((c.mass / bodyMass - 0.08) / 0.42, 0), 1);
  const double big = max(c.size.x, c.size.z) / body, small = max(c.size.x, c.size.y, c.size.z) / body;
  if (c.handle || (small < 0.17 && c.mass / bodyMass < 0.1)) return {CarryWay::hand, load};
  return {big > 0.3 || c.size.y / body > 0.34 ? CarryWay::hug : CarryWay::arms, load};
}

}  // namespace fx::world
