// The shapes of three.js r187 that Flexoid uses: a box, a cylinder, a plane, an outline drawn out into a solid, and a curve
// through points. What they work out is worked out as three.js does, step for step. (MIT, © 2010-2026 three.js authors:
// native/src/three/LICENSE)
#pragma once
#include "geometry.h"

namespace fx {

Geometry boxGeometry(double width = 1, double height = 1, double depth = 1);
Geometry planeGeometry(double width = 1, double height = 1);
Geometry cylinderGeometry(double radiusTop = 1, double radiusBottom = 1, double height = 1, int radialSegments = 32, int heightSegments = 1);

/** An outline of straight lines. (three.js has curves in it as well; nobody here draws one.) */
struct Path {
  List<Vec2> corners;
  Path() = default;
  Path(List<Vec2> corners) : corners(std::move(corners)) {}
  List<Vec2> getPoints() const;
};
struct Shape : Path {
  using Path::Path;
  List<Path> holes;
};

struct ExtrudeOptions {
  double depth = 1;
  bool bevelEnabled = true;
  double bevelThickness = 0.2;
  /** Default: a tenth less than `bevelThickness`. */
  Opt<double> bevelSize{};
  double bevelOffset = 0;
  int bevelSegments = 3;
  /** Nobody here draws a curve in an outline: it changes nothing. */
  int curveSegments = 12;
};
Geometry extrudeGeometry(const Shape& shape, const ExtrudeOptions& options = {});

/** Triangles that fill an outline with holes in it: `data` is x, y after x, y, `holes` the first vertex of each hole. */
List<int> earcut(const Doubles& data, const List<int>& holes = {});

enum class CurveType : uint8_t { centripetal, chordal, catmullrom };
/** A curve through points, open or closed, that neither loops nor has a cusp ('centripetal'), or the plain one with a tension. */
struct CatmullRomCurve3 {
  List<Vec3> points;
  bool closed = false;
  CurveType curveType = CurveType::centripetal;
  double tension = 0.5;
  CatmullRomCurve3(List<Vec3> points = {}, bool closed = false, CurveType curveType = CurveType::centripetal, double tension = 0.5) : points(std::move(points)), closed(closed), curveType(curveType), tension(tension) {}
  Vec3 getPoint(double t) const;
  Vec3& getPoint(double t, Vec3& point) const { return point = getPoint(t); }
  /** How long it is, by two hundred straight pieces. */
  double getLength() const;
  List<Vec3> getPoints(int divisions = 5) const;
  Vec3 getTangent(double t) const;
  Vec3& getTangent(double t, Vec3& tangent) const { return tangent = getTangent(t); }
};

}  // namespace fx
