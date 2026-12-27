#include "wind.h"

#include "../core/math.h"
#include "../three/scene.h"

namespace fx::props {
namespace {
/** The ripple: how long a wave of it is (metres) and how high at the free end. */
constexpr double LONG = 0.62, HIGH = 0.05;
}  // namespace

Named<PropMove> hanging(const List<Str>& channels, double top, double drop) {
  const auto move = [=](const char* about, Fn<V2(double down, double x)> to) {
    return PropMove{.about = about, .at = {0, top, 0}, .shift = [=](const Str& channel, const Vec3& p, Vec3& out) {
      const double down = max(0.0, top - p.y);
      if (!includes(channels, channel) || !down) return;
      const auto [y, z] = to(down, p.x);
      out.set(0, y, z);
    }};
  };
  const auto wave = [=](double (*f)(double)) { return [=](double down, double x) { return V2{0, HIGH * min(1.0, (1.25 * down) / drop) * f((2 * PI * down) / LONG + 3 * x)}; }; };
  return {
    {"blown", move("the cloth, as a hard wind from behind has it", [=](double down, double) { return V2{(0.3 * down * down) / drop, down * (0.42 + (0.3 * down) / drop)}; })},
    {"ripple", move("half of a ripple that runs down the cloth", wave([](double a) { return sin(a); }))},
    {"ripple2", move("and the other half", wave([](double a) { return cos(a); }))},
  };
}

V3 flown(double wind, double ahead, double lies, double t) {
  const double w = max(0.0, wind), s = w / (w + 6), gust = sin(0.9 * t) + 0.6 * sin(1.7 * t + 1);
  // (two ripples, a slow one that is always there and a quick one that comes with the wind: how fast they go does not change with it, or
  // they would leap when it does)
  const double slow = 0.38 + 0.4 * s, quick = 1.1 * s * s, a = 2.4 * t, b = 9.5 * t;
  const double off = 0.16 * (slow + quick);
  return {clamp(1.5 * s * ahead * (1 + 0.14 * gust) - 1.5 * lies + off, off, 1.3), slow * cos(a) + quick * cos(b), -slow * sin(a) - quick * sin(b)};
}
V3 flownAt(const V3& f, const Wind& wind, double t) {
  double l = hypot(f[0], f[1], f[2]);
  if (!l) l = 1;
  const double h = (wind.heading * PI) / 180;
  return flown(wind.speed, (sin(h) * f[0] + cos(h) * f[2]) / l, f[1] / l, t);
}

bool blow(Object3D* prop, const Wind& wind, double t) {
  Opt<V3> much;
  prop->traverse([&](Object3D* o) {
    auto* m = dynamic_cast<Mesh*>(o);
    if (!m || !m->morphTargetDictionary.has(CLOTH[0])) return;
    if (!much) {
      prop->updateWorldMatrix(true, false);
      const auto& e = prop->matrixWorld.elements;
      much = flownAt({e[8], e[9], e[10]}, wind, t);
    }
    for (int i = 0; i < 3; i++) if (const int* at = m->morphTargetDictionary.find(CLOTH[i])) m->morphTargetInfluences[*at] = (*much)[i];
  });
  return much.has_value();
}

}  // namespace fx::props
