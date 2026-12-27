#pragma once
#include "../base.h"

namespace fx {

inline constexpr double DEG = PI / 180, TAU = PI * 2;

inline double clamp(double x, double a, double b) { return x < a ? a : x > b ? b : x; }
inline double lerp(double a, double b, double t) { return a + (b - a) * t; }
inline double saturate(double x) { return clamp(x, 0, 1); }

inline double smoothstep(double a, double b, double x) {
  const double t = saturate((x - a) / (b - a));
  return t * t * (3 - 2 * t);
}

/** 0 outside [a,d], 1 inside [b,c], smooth in between. */
inline double band(double a, double b, double c, double d, double x) { return smoothstep(a, b, x) * (1 - smoothstep(c, d, x)); }

/** The length of a vector: `hypot`, which minds numbers too big or small to be squared and takes twice the time for it. */
inline double hyp(double x, double y, double z = 0) { return sqrt(x * x + y * y + z * z); }

/** Signed power: keeps the sign of x. */
inline double spow(double x, double p) { return p == 1 ? x : x < 0 ? -pow(-x, p) : pow(x, p); }

/** Cheap deterministic hash noise in [0,1). */
double hash(double n);
/** A number from 0 to 1 that is always the same for the same place. */
double chance(double x, double y, double z, double n);
/** Smooth periodic value noise on a circle / line. */
double noise1(double x);
/** Wrap an angle difference into [-PI, PI]. */
double angDiff(double a, double b);

/** Small seedable generator (mulberry32): each call gives the next number in 0..1. */
struct Rng {
  uint32_t a = 0;
  double operator()();
};
inline Rng rng(double seed) { return {toUint(seed)}; }

}  // namespace fx
