#include "paint.h"

#include "core/math.h"
#include "three/math.h"

namespace fx {

V3 unAces(const V3& rgb) {
  // three's ACESFilmicToneMapping: into its working space and out of it, in rows, and its curve `(v (v + a) - b) / (v (c v + d) + e)`
  constexpr double a = 0.0245786, b = 0.000090537, c = 0.983729, d = 0.432951, e = 0.238081;
  static const Mat3 IN_BACK = Mat3().set(0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777).invert();
  static const Mat3 OUT_BACK = Mat3().set(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602).invert();
  const auto back = [&](double y) {
    const double A = 1 - c * y;
    const double B = a - d * y;
    return (-B + sqrt(B * B + 4 * A * (b + e * y))) / (2 * A);
  };
  Vec3 v(rgb);
  v.applyMatrix3(OUT_BACK).clampScalar(0, 0.999);
  v.set(back(v.x), back(v.y), back(v.z)).applyMatrix3(IN_BACK).multiplyScalar(0.6);
  return {v.x, v.y, v.z};
}

double PaintHold::shown(double light) const {
  const double at = max(1e-4, level);
  const double lit = max(1e-3, light / at);
  return at * pow(lit, 1 - (lit > 1 ? hold : shade));
}
double PaintHold::held(double light) const {
  const double lit = light / max(1e-4, level);
  return pow(max(lit, 1e-3), -(lit > 1 ? hold : shade));
}
double PaintHold::shineOf(double metalness, double roughness) const { return lerp(shine, 1, max(smoothstep(0, 0.4, metalness), 1 - smoothstep(0.15, 0.35, roughness))); }
PaintUniforms PaintHold::uniforms(ToneMapping toneMapping, double toneMappingExposure) const {
  return {.hold = hold, .shade = shade, .level = max(1e-4, level), .shine = shine, .tone = tone && toneMapping == ToneMapping::ACESFilmic, .exposure = max(1e-4, orElse(exposure, toneMappingExposure))};
}

}  // namespace fx
