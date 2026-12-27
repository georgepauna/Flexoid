#include "math.h"

namespace fx {

double hash(double n) {
  const double s = sin(n * 127.1 + 311.7) * 43758.5453;
  return s - floor(s);
}

double chance(double x, double y, double z, double n) {
  const double s = sin(x * 127.1 + y * 311.7 + z * 74.7 + n * 53.3) * 43758.5453;
  return s - floor(s);
}

double noise1(double x) {
  const double i = floor(x);
  const double f = x - i;
  const double u = f * f * (3 - 2 * f);
  return lerp(hash(i), hash(i + 1), u);
}

double angDiff(double a, double b) {
  double d = mod(a - b, TAU);
  if (d > PI) d -= TAU;
  if (d < -PI) d += TAU;
  return d;
}

double Rng::operator()() {
  a += 0x6d2b79f5;
  uint32_t t = a;
  t = (t ^ (t >> 15)) * (t | 1);
  t ^= t + (t ^ (t >> 7)) * (t | 61);
  return (t ^ (t >> 14)) / 4294967296.0;
}

}  // namespace fx
