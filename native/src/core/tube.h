#pragma once
#include "../three/math.h"
#include "bones.h"

namespace fx {

/**
 * A Tube is a parametric body segment: a stack of super-elliptic rings along a
 * straight axis. The body is drawn from tubes, and garments are drawn as
 * offset shells of the same tubes, so clothes always fit and always deform
 * exactly like the skin underneath them.
 *
 * Surface coordinates: t in [0,1] along the tube, theta around it.
 * Ring radii are [u+, u-, v+, v-] so front/back and inner/outer can differ.
 */
struct Radii {
  V4 r{};
  Radii() = default;
  /** One for all, one across and one deep, or `{u+, u-, v+, v-}`. */
  Radii(double all) : r{all, all, all, all} {}
  Radii(double u, double v) : r{u, u, v, v} {}
  Radii(double u, double u2, double v, double v2) : r{u, u2, v, v2} {}
  Radii(const V2& uv) : r{uv[0], uv[0], uv[1], uv[1]} {}
  Radii(const V4& all) : r(all) {}
  double operator[](int i) const { return r[i]; }
  double& operator[](int i) { return r[i]; }
};

struct TubeKeyDef {
  double s = 0;    // station along the axis (reference metres)
  V3 c{};          // ring centre
  Radii r;
  Opt<double> e;   // super-ellipse exponent (2 = ellipse, higher = boxier)
  Opt<double> eb;  // the same for the v- half alone (the back of a head), where it differs
};

struct Ring {
  Vec3 c;
  V4 r{};
  double e = 2;
  /** The exponent of the v- half. */
  double eb = 2;
  double s = 0;
};
inline Ring makeRing() { return {}; }

/** A place along a tube: its ring, and the two beside it that tell which way the surface leans there. */
struct Rings {
  double t = 0;
  Ring own, before, after;
};

/**
 * An angle round a tube, and the ones a little further on and a little further back, for `surfOn`: of each its cosine
 * and sine and the logarithms of their sizes, by which a ring raises them to a power for a fraction of what `pow` takes.
 */
using Angles = std::array<double, 12>;
Angles angles(double theta);

class Tube {
 public:
  using SkinFn = Fn<Skin&(double s, Skin& out)>;

  Str name;
  Vec3 axis, u, v;
  List<TubeKeyDef> keys;
  /** Named landmarks, as t values. */
  Named<double> marks;
  /** A shape laid over the rings: it moves a ring's point to where the surface is (the bust on the torso). */
  Fn<void(Vec3&)> relief;
  SkinFn skinAt;
  /** Run the rings together with no jump in how fast the surface turns (a head: any such jump is a line across a face under a light). */
  bool smooth = false;
  int n = 0;
  Doubles st;
  double s0 = 0, s1 = 0, length = 0;
  bool poleStart = false, poleEnd = false;

  Tube() = default;
  Tube(Str name, const Vec3& axis, const Vec3& u, const Vec3& v, List<TubeKeyDef> keys, const Named<double>& marksS, SkinFn skinAt, bool smooth = false);

  double tOf(double s) const { return (s - s0) / length; }
  double sOf(double t) const { return s0 + t * length; }
  /** t of a named landmark, plus an optional offset in reference metres. */
  double m(std::string_view name, double ds = 0) const;

  Ring ring(double t) const;
  /** Point on a ring. */
  static Vec3 ringPoint(const Ring& ring, const Vec3& u, const Vec3& v, double theta);
  /** Point of the surface on a ring of this tube: the ring's own point, and whatever relief lies over it. */
  Vec3 point(const Ring& ring, double theta) const;
  Vec3 pos(double t, double theta) const { return point(ring(t), theta); }
  /** Surface point and outward unit normal. */
  void surf(double t, double theta, Vec3& outP, Vec3& outN) const { surfOn(rings(t), angles(theta), outP, outN); }
  /** The rings `surf` needs for a place along the tube: its own, and one close by to either side. A loft, whose columns all cross the same rows, has them once a row. */
  Rings rings(double t) const;
  void surfOn(const Rings& r, const Angles& a, Vec3& outP, Vec3& outN) const;
  Skin& skin(double t, Skin& out) const { return skinAt(sOf(clamp01(t)), out); }

  /**
   * Row positions between two t values: every key in range is hit exactly and
   * rounded ends get denser rows so domes stay smooth.
   */
  Doubles stations(double from, double to, const Of<double(double)>& density) const;

  /** Mirror across the YZ plane (left ↔ right). */
  Tube mirror(Str name) const;

 private:
  static double clamp01(double x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  Vec3 pointAt(const Ring& ring, const double* at) const;
  Doubles data, tang;
};

}  // namespace fx
