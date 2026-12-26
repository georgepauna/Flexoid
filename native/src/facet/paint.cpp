#include "paint.h"

#include "../core/math.h"
#include "net.h"

namespace fx::facet {
namespace {
constexpr double TURNS = 512, STEPS = 32, LEAST = 0.004, STEP = 1.17;
/** How finely the second number says a shape, and from where to where: the first side along itself, the third corner along it and off it, each a share of the size. */
constexpr V2 FAR{0, 1.8}, ALONG{-1, 1.8}, OFF{0, 1.55};
}

double told(const Floats& p, int a, int b, int c, double x, double y, double z, int much) {
  if (!much) return 0;
  const auto side = [&](int u, int v, int q) { return double(p[v * 3 + q]) - p[u * 3 + q]; };
  const auto len = [&](int u, int v) { const double x = side(u, v, 0), y = side(u, v, 1), z = side(u, v, 2); return sqrt(x * x + y * y + z * z); };
  // two ways that lie in the triangle: one level (or, of one that lies flat, towards X), and what stands on it
  const bool flat = abs(y) > 0.9;
  const double tx = flat ? 0 : z, ty = flat ? -z : 0, tz = flat ? y : -x, l = either(sqrt(tx * tx + ty * ty + tz * tz), 1);
  const double ex = side(a, b, 0), ey = side(a, b, 1), ez = side(a, b, 2), s = (ex * tx + ey * ty + ez * tz) / l, u = (ex * (y * tz - z * ty) + ey * (z * tx - x * tz) + ez * (x * ty - y * tx)) / l;
  const double turn = std::fmod(floor((atan2(u, s) / TAU + 1) * TURNS + 0.5), TURNS), mean = (len(a, b) + len(b, c) + len(c, a)) / 3;
  double size = 1;
  for (double k = LEAST * STEP; size < STEPS - 1 && mean > k * STEP; k *= STEP) size++;
  return ((much * STEPS + size) * TURNS + turn) / 65535;
}

double shaped(const Floats& p, int a, int b, int c, double x, double y, double z, double own) {
  const double w = round(own * 65535), much = floor(w / (TURNS * STEPS)), size = LEAST * pow(STEP, floor(w / TURNS) - much * STEPS + 0.5), turn = (std::fmod(w, TURNS) * TAU) / TURNS;
  if (much < 3 || size < KINDS[0]) return 0;
  const bool flat = abs(y) > 0.9;
  const double tx = flat ? 0 : z, ty = flat ? -z : 0, tz = flat ? y : -x, l = either(sqrt(tx * tx + ty * ty + tz * tz), 1), C = cos(turn) / l, S = sin(turn) / l;
  // (the two ways in it, as the shader has them)
  const V3 s{C * tx + S * (y * tz - z * ty), C * ty + S * (z * tx - x * tz), C * tz + S * (x * ty - y * tx)}, u{y * s[2] - z * s[1], z * s[0] - x * s[2], x * s[1] - y * s[0]};
  const auto on = [&](const V3& way, int v) { return ((double(p[v * 3]) - p[a * 3]) * way[0] + (double(p[v * 3 + 1]) - p[a * 3 + 1]) * way[1] + (double(p[v * 3 + 2]) - p[a * 3 + 2]) * way[2]) / size; };
  const auto step = [](double v, const V2& in, int n) { return round(clamp((v - in[0]) / (in[1] - in[0]), 0, 1) * n); };
  const double far = on(s, b), along = on(s, c), off = on(u, c);
  // (one that stands on edge to the way it is said to face has no room for a net)
  if (far < 0.25 || off < 0.15) return 0;
  return (step(far, FAR, 31) * 2048 + step(along, ALONG, 63) * 32 + step(off, OFF, 31)) / 65535;
}

}  // namespace fx::facet
