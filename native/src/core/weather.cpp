#include "weather.h"

namespace fx {

namespace {

double h3(int32_t x, int32_t y, int32_t z, int32_t seed) {
  uint32_t h = uint32_t(imul(x, int32_t(0x8da6b343)) ^ imul(y, int32_t(0xd8163841)) ^ imul(z, int32_t(0xcb1ab31f)) ^ imul(seed, int32_t(0x9e3779b1)));
  h ^= h >> 15;
  h *= 0x2c1b3c6du;
  h ^= h >> 12;
  return h / 4294967296.0;
}
double fade(double t) { return t * t * (3 - 2 * t); }
double noise3(double x, double y, double z, double seed) {
  const double xi = floor(x), yi = floor(y), zi = floor(z);
  const double u = fade(x - xi), v = fade(y - yi), w = fade(z - zi);
  const int32_t of = toInt(seed + 1);
  const auto c = [&](int a, int b, int d) { return h3(toInt(xi + a), toInt(yi + b), toInt(zi + d), of); };
  const auto mix = [](double a, double b, double t) { return a + (b - a) * t; };
  return mix(mix(mix(c(0, 0, 0), c(1, 0, 0), u), mix(c(0, 1, 0), c(1, 1, 0), u), v), mix(mix(c(0, 0, 1), c(1, 0, 1), u), mix(c(0, 1, 1), c(1, 1, 1), u), v), w);
}
double ss(double a, double b, double x) {
  const double t = min(1.0, max(0.0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

}  // namespace

void grime(Geometry& geometry, double K, double level, double seed) {
  if (geometry.color.empty() || level <= 0) return;
  const Floats& pos = geometry.position;
  Floats& c = geometry.color;
  const int at = int(min(3.0, level));
  const double amount = V4{0, 0.2, 0.36, 0.5}[at];
  const double start = V4{0, 0.56, 0.5, 0.45}[at];
  for (size_t i = 0; i < pos.size(); i += 3) {
    const double x = pos[i] / K, y = pos[i + 1] / K, z = pos[i + 2] / K;
    const double n = 0.6 * noise3(x * 8, y * 8, z * 8, seed) + 0.3 * noise3(x * 19, y * 19, z * 19, seed + 5) + 0.1 * noise3(x * 47, y * 47, z * 47, seed + 9);
    // patches with an edge, as a stain has, and a second finer spatter
    const double stain = ss(start, start + 0.07, n);
    const double spatter = ss(0.66, 0.7, noise3(x * 31, y * 31, z * 31, seed + 17)) * (level > 1 ? 1 : 0.4);
    const double mud = 1 - ss(0.03, 0.42, y);
    const double a = min(0.62, amount * (0.12 + 0.75 * stain + 0.35 * spatter + 0.9 * mud * (0.5 + 0.5 * n)));
    c[i] = float(c[i] * (1 - a * 0.82));
    c[i + 1] = float(c[i + 1] * (1 - a * 0.95));
    c[i + 2] = float(c[i + 2] * (1 - a * 1.12));
  }
}

}  // namespace fx
