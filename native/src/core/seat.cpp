#include "seat.h"

#include <mutex>
#include "math.h"

namespace fx {

Opt<Cheeks> makeCheeks(double full, double hipY, double wide, double deep) {
  if (full <= 0) return std::nullopt;
  const double k = lerp(CHEEK.from, 1, full);
  const auto [x, y, z] = CHEEK.at;
  const auto [rx, ry, rz] = CHEEK.r;
  return Cheeks{.full = full, .at = Vec3(k * x * wide, hipY + y, -k * z * deep), .r = Vec3(k * rx * wide, k * ry, k * rz * deep)};
}

HipsSolid::HipsSolid(const Tube& torso, const Tube& leg, const Opt<Cheeks>& cheeks) : half(torso.ring(torso.m("hips")).r[0]), trunk(torso), thigh(leg), cheeks(cheeks) {
  if (cheeks) least = min(cheeks->r.x, cheeks->r.y, cheeks->r.z);
}

double HipsSolid::T(const Vec3& q) const {
  if (!cheeks) return trunk(q);
  // both cheeks as a solid: how far outside the nearer one a point is, along the line from its middle
  const Vec3 &at = cheeks->at, &r = cheeks->r;
  const double x = hyp(q.x, CHEEK.mid) - at.x, y = q.y - at.y, z = q.z - at.z, d = hyp(x, y, z);
  const double ball = d < 1e-9 ? -least : d * (1 - 1 / hyp(x / r.x, y / r.y, z / r.z));
  return smin(trunk(q), ball, CHEEK.join);
}

double HipsSolid::wide(const Vec3& q) const {
  // (the fold under a cheek is of its inner half: further out the seat runs over into the thigh)
  const double x = abs(q.x), k = lerp(lerp(HOLLOW.fold, HOLLOW.cheek, smoothstep(0.3, 0.75, x / half)), HOLLOW.groin, smoothstep(-0.05, 0.03, q.z));
  return lerp(lerp(k, HOLLOW.pubis, smoothstep(0.01, 0.045, q.z) * (1 - smoothstep(0.035, 0.075, x))), HOLLOW.flank, smoothstep(0.55, 0.95, x / half));
}

namespace {

constexpr int NY = 48, NA = 64;

/** How far out the hips are, by height and direction, and where the middle of the torso's rings is at each height: never written to once it is made. */
struct Seat {
  Floats table = Floats((NY + 1) * (NA + 1));
  Floats mid = Floats(NY + 1);
};
using SeatRef = std::shared_ptr<const Seat>;

/**
 * Those of the bodies that were asked for last, 13 KB each: the one asked for longest ago first. They are there for every thread: one takes
 * some milliseconds, and people are made on other threads than the one their figures live on.
 */
constexpr size_t SEATS = 64;
struct Seats { std::mutex lock; List<std::pair<SeatKey, SeatRef>> all; };
Seats& seats() { static Seats those; return those; }
/** That of a body, which is then the one asked for last; or put there. */
SeatRef seatOf(const SeatKey& body, const SeatRef& made = nullptr) {
  Seats& s = seats();
  const std::lock_guard held(s.lock);
  const auto had = std::find_if(s.all.begin(), s.all.end(), [&](const auto& x) { return x.first == body; });
  // (another thread may have made the same meanwhile)
  const SeatRef seat = had != s.all.end() ? had->second : made;
  if (!seat) return nullptr;
  if (had != s.all.end()) s.all.erase(had);
  s.all.emplace_back(body, seat);
  if (s.all.size() > SEATS) s.all.erase(s.all.begin());
  return seat;
}

SeatRef build(const Tube& torso, const Tube& leg, const Opt<Cheeks>& cheeks, double y0, double y1) {
  const HipsSolid hips = hipsSolid(torso, leg, cheeks);
  const auto f = [&](const Vec3& q) { return smin(hips.T(q), hips.L(q), max(SEAT.join, hips.wide(q))); };
  auto seat = std::make_shared<Seat>();
  for (int i = 0; i <= NY; i++) {
    const double y = lerp(y0, y1, double(i) / NY), z = torso.ring(torso.tOf(y)).c.z;
    seat->mid[i] = float(z);
    const Vec3 o(0, y, z);
    for (int j = 0; j <= NA; j++) {
      const double az = -PI / 2 + (PI * j) / NA;
      const Vec3 d(cos(az), 0, sin(az));
      const double r = leave(f, o, d, 0.35);
      Vec3 q = o;
      q.addScaledVector(d, r);
      const double a = hips.T(q), b = hips.L(q);
      // (how far the hollow stands off the nearer of the two forms here: nothing, away from where they meet)
      const double proud = min(a, b) - smin(a, b, max(SEAT.join, hips.wide(q)));
      seat->table[i * (NA + 1) + j] = float(max(0.0, r - (a > b ? SEAT.under * (1 - smoothstep(SEAT.proud[1], SEAT.proud[0], proud)) : 0)));
    }
  }
  return seat;
}

}  // namespace

Fn<void(Vec3&)> seatRelief(const Tube& torso, const Tube& leg, const Opt<Cheeks>& cheeks, const SeatKey& body) {
  // (from where the torso ends between the legs to a little over the heads of the thighs, where the trunk is nothing else)
  const double y0 = torso.sOf(0), y1 = leg.ring(0).c.y + 0.01;
  // (tubes of its own: the torso's is about to be given this very relief, and a rig is moved about once it is made)
  struct Of { Tube torso, leg; Opt<Cheeks> cheeks; SeatKey body; SeatRef seat; };
  auto of = std::make_shared<Of>(Of{torso, leg, cheeks, body, nullptr});
  // (how far out, and where the middle of the torso's rings is at each height: they stand forward of its axis low down)
  return [=](Vec3& p) {
    if (p.y <= y0 || p.y >= y1) return;
    if (!of->seat) {
      of->seat = seatOf(of->body);
      if (!of->seat) of->seat = seatOf(of->body, build(of->torso, of->leg, of->cheeks, y0, y1));
    }
    const Floats &table = of->seat->table, &mid = of->seat->mid;
    const double u = ((p.y - y0) / (y1 - y0)) * NY;
    const int i = min(NY - 1, int(floor(u)));
    const double fu = u - i;
    const double z0 = lerp(mid[i], mid[i + 1], fu), dz = p.z - z0, r = hyp(p.x, dz);
    if (r < 1e-6) return;
    const double v = (atan2(dz, abs(p.x)) / PI + 0.5) * NA;
    const int j = min(NA - 1, int(floor(v)));
    const double fv = v - j;
    const int a = i * (NA + 1) + j, b = a + NA + 1;
    const double out = lerp(lerp(table[a], table[a + 1], fv), lerp(table[b], table[b + 1], fv), fu);
    // (the torso's own at its end, where it closes between the legs, and at the top)
    const double k = lerp(1, out / r, smoothstep(y0, y0 + 0.008, p.y) * (1 - smoothstep(y1 - 0.015, y1, p.y)));
    p.x *= k;
    p.z = z0 + dz * k;
  };
}

}  // namespace fx
