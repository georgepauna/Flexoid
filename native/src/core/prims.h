#pragma once
#include "builder.h"

namespace fx {

/** One size for all three ways, or one for each. */
struct Size3 {
  double x = 1, y = 1, z = 1;
  Size3() = default;
  Size3(double all) : x(all), y(all), z(all) {}
  Size3(int all) : x(all), y(all), z(all) {}
  Size3(double x, double y, double z) : x(x), y(y), z(z) {}
  Size3(const V3& s) : x(s[0]), y(s[1]), z(s[2]) {}
};

/** Compose a transform: position, XYZ euler rotation (radians), scale. */
Mat4 xf(const V3& p = {0, 0, 0}, const V3& r = {0, 0, 0}, const Size3& s = {});

/** Transform whose +Z axis points along `dir` (and +Y stays as upright as possible). */
Mat4 facing(const Vec3& pos, const Vec3& dir, const Size3& s = {}, double roll = 0);

struct BallOpts {
  int rows = 8;
  int cols = 12;
  /** Deform the unit sphere before the transform is applied. */
  Fn<void(Vec3& p)> warp;
};

/** Unit sphere under a transform: smooth, seamless, no pinched poles. */
void ball(Sink& sink, const Mat4& m, const SkinAt& skinAt, const BallOpts& o = {});

struct LatheOpts {
  int cols = 20;
  /** Partial revolution [start, end] in radians. */
  Opt<V2> arc;
  Fn<void(Vec3& p, double a, int i)> warp;
  bool flip = false;
};

/**
 * Revolve a profile of [radius, height] points around +Y, then transform.
 * A non-uniform scale in the matrix gives elliptical hats that fit the head.
 */
void lathe(Sink& sink, const List<V2>& profile, const Mat4& m, const SkinAt& skinAt, const LatheOpts& o = {});

/** Box with flat faces; size is the full extent. */
void box(Sink& sink, const Mat4& m, const V3& size, const SkinAt& skinAt);

/** Cylinder / cone along +Y, centred. */
void cyl(Sink& sink, const Mat4& m, double rTop, double rBottom, double h, const SkinAt& skinAt, int segs = 12);

/** A direction that is the same all over, or asked for at each point. */
struct Hint {
  Vec3 way;
  Fn<Vec3(const Vec3& p)> of;
  Hint(const Vec3& v) : way(v) {}
  template <class F> requires(!std::is_same_v<std::decay_t<F>, Hint> && std::is_constructible_v<Fn<Vec3(const Vec3&)>, F>) Hint(F&& f) : of(std::forward<F>(f)) {}
};

/** A free-form sheet: rows×cols points from a function (capes, brims, flaps). */
void sheet(Sink& sink, int rows, int cols, const Fn<void(double u, double v, Vec3& out)>& fn, const Fn<Skin(const Vec3& p, double u, double v)>& skinAt, const Hint& hintDir, bool closed = false);

}  // namespace fx
