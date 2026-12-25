#include "creepers.h"

#include "insects.h"

namespace fx::animals::creepers {

namespace {

constexpr Vec3 X(1, 0, 0), Y(0, 1, 0), Z(0, 0, 1);

Quat turnOf(const Way& w) {
  return Quat().setFromAxisAngle(Y, w.left * DEG).multiply(Quat().setFromAxisAngle(X, -w.up * DEG)).multiply(Quat().setFromAxisAngle(Z, w.roll * DEG));
}

}  // namespace

APose& lay(APose& p, const List<Str>& bones, const Fn<Way(int i)>& way, const Way& from) {
  Quat up = turnOf(from);
  for (int i = 0; i < static_cast<int>(bones.size()); i++) {
    const Quat q = turnOf(way(i));
    Quat t = up.clone().invert().multiply(q);
    if (const Quat* was = p.turns.get(bones[i])) t.multiply(*was);
    p.turns.set(bones[i], t);
    up = q;
  }
  return p;
}

// ---- plates --------------------------------------------------------------------------------------------------------------------------------------
void plate(Kit& k, const Str& part, const List<Str>& bones, const V3& a, const V3& b, const V3& r0, const V3& r1, const PlateOptions& o) {
  auto at = [&](double v) { return V3{lerp(a[0], b[0], v), lerp(a[1], b[1], v), lerp(a[2], b[2], v)}; };
  auto w = [&](double v, double g) { return V3{lerp(r0[0], r1[0], v) * g, lerp(r0[1], r1[1], v) * g, lerp(r0[2], r1[2], v) * (0.5 + 0.5 * g)}; };
  k.flesh.tube({.part = part, .bones = bones, .keys = {{at(-0.12), w(0, 0.86)}, {at(0.42), w(0.42, 0.985)}, {at(0.9), w(0.9, o.lip)}, {at(1.1), w(1, 0.9)}}, .k = o.k, .e = o.e, .cap = 0.3});
}
void seams(Spot& p, double s, const RGB& rim, const RGB& dark, const SeamOptions& o) {
  p.mix(rim, o.rim * edge(s, o.at, 0.05) * (1 - edge(s, 0.93, 0.03))).mix(dark, o.dark * edge(s, 0.94, 0.03));
}
double scars(const Spot& p, double seed) {
  double m = 0;
  for (int i = 0; i < 4; i++) {
    const double a = i * 1.9 + seed, x = p.x * cos(a) + p.z * sin(a), z = -p.x * sin(a) + p.z * cos(a), g = 0.17, u = z / g + i * 0.37, n = floor(u), f = u - n;
    if (noise(n * 3.1, i * 7.7, 0.5, 1, seed) < 0.62) continue;
    const double off = abs(x - (noise(n, i, 2.5, 1, seed + 3) - 0.5) * 0.3 - 0.012 * sin(z * 40));
    m = max(m, (1 - edge(off, 0.0035 + 0.0035 * sin(PI * f), 0.003)) * edge(f, 0.12, 0.05) * (1 - edge(f, 0.8, 0.05)));
  }
  return m;
}

// ---- what hangs on them ------------------------------------------------------------------------------------------------------------------------------
void lantern(Kit& k, const Vec3& top, double r, const Skin& skin, const Vec3& ahead) {
  const Vec3 x = Vec3().crossVectors(Y, ahead).normalize(), z = Vec3().crossVectors(x, Y);
  const Mat4 m = Mat4().makeBasis(x, Y, z).setPosition(top);
  auto P = [&](double a, double b, double c) { return Vec3(a * r, b * r, c * r).applyMatrix4(m); };
  auto l = [&](std::string_view ch, const List<V2>& prof) { lathe(k.sink(ch), turned(mapped(prof, [&](const V2& q) { return V2{q[0] * r, q[1] * r}; })), m, skin, {.cols = 16}); };
  k.cord("iron", insects::hoop(12, [&](double q) { return P(sin(q) * 0.3, -0.26 + cos(q) * 0.3, 0); }), r * 0.075, skin, {.closed = true, .cols = 6, .caps = false});
  l("iron", {{0.0005, -0.42}, {0.14, -0.46}, {0.2, -0.62}, {0.34, -0.72}, {0.94, -0.92}, {1, -1.04}, {0.92, -1.08}, {0.0005, -1.05}});
  l("pane", {{0.56, -1.06}, {0.74, -1.34}, {0.74, -1.72}, {0.58, -1.98}});
  l("iron", {{0.0005, -1.94}, {0.68, -1.96}, {0.9, -2.06}, {0.92, -2.34}, {0.76, -2.46}, {0.0005, -2.46}});
  for (int i = 0; i < 4; i++) {
    const double q = (double(i) / 4) * TAU + 0.78;
    auto c = [&](double R, double y) { return P(cos(q) * R, y, sin(q) * R); };
    k.cord("iron", {c(0.78, -1.02), c(0.86, -1.5), c(0.78, -2.02)}, r * 0.065, skin, {.cols = 5});
  }
  k.spike("flame", {P(0, -2.0, 0), P(0, -1.66, 0), P(0.04, -1.16, 0)}, r * 0.32, skin, {.tip = 0.12, .cols = 9});
}

}  // namespace fx::animals::creepers
