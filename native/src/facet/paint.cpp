#include "paint.h"

namespace fx::facet {
namespace {
constexpr double TAU = PI * 2, TURNS = 512, STEPS = 32, LEAST = 0.004, STEP = 1.17;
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

}  // namespace fx::facet
