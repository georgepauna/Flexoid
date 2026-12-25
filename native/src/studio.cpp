#include "studio.h"

#include "core/math.h"
#include "three/math.h"

namespace fx {

/** GLSL's `mix`, of three numbers. */
static V3 mix(const V3& a, const V3& b, double t) { return {lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)}; }

V3 studioRoom(double y) {
  const V3 wall = mix({0.20, 0.19, 0.18}, {0.30, 0.31, 0.33}, smoothstep(-0.2, 0.9, y));
  return mix({0.24, 0.21, 0.185}, wall, smoothstep(-0.35, -0.1, y));
}

V3 studioLight(const V3& dir) {
  const Vec3 way(dir[0], dir[1], dir[2]);
  double nearest = INF;
  const StudioLamp* lit = nullptr;
  for (const StudioLamp& lamp : STUDIO_LAMPS) {
    const Vec3 at(lamp.at[0], lamp.at[1], lamp.at[2]);
    // it is flat and looks at the middle: its own axes, and where the way out from there comes through it
    const Mat4 turned = Mat4().lookAt(Vec3(), at, Vec3(0, 1, 0));
    const Vec3 x = Vec3().setFromMatrixColumn(turned, 0), y = Vec3().setFromMatrixColumn(turned, 1), z = Vec3().setFromMatrixColumn(turned, 2);
    const double facing = way.dot(z);
    if (facing >= 0) continue;
    const double far = at.dot(z) / facing;
    const Vec3 on = way.clone().multiplyScalar(far).sub(at);
    if (far < nearest && abs(on.dot(x)) <= lamp.w / 2 && abs(on.dot(y)) <= lamp.h / 2) nearest = far, lit = &lamp;
  }
  if (!lit) return studioRoom(dir[1]);
  const Color c = Color(lit->tint).multiplyScalar(lit->power);
  return {c.r, c.g, c.b};
}

}  // namespace fx
