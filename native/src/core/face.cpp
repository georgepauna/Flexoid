#include "face.h"

#include "ear.h"
#include "math.h"

namespace fx {

const V3& EyeShapes::operator[](std::string_view eyes) const {
  if (eyes == "round") return round;
  if (eyes == "tall") return tall;
  if (eyes == "sleepy") return sleepy;
  if (eyes == "narrow") return narrow;
  throw Refused("no eyes by the name " + Str(eyes));
}

EyePlace eyePlace(const BodyParams& P, double w0) {
  const double more = clamp((P.eyeSize - 1.3) / 0.5, 0, 1);
  const double IN_ = 0.0115 - 0.002 * more, out = (0.055 + 0.0065 * more) * lerp(1, P.faceWidth, 0.8), k = w0 * (1 - 0.1 * smoothstep(1.12, 1.4, P.cheeks));
  const double es = min(EYE_SCALE * P.eyeSize, (out - IN_) / (2 * k)), w = k * es;
  return {.xc = max(min(0.0326 * P.eyeSpacing * lerp(1, P.faceWidth, 0.6), out - w), w + IN_), .w = w, .es = es, .tall = lerp(es, EYE_SCALE * P.eyeSize, 0.7 * more)};
}

Vec3 eyeOf(const Rig& rig) {
  const double U = rig.dims.hh / HH;
  return Vec3(eyePlace(rig.params).xc * U, rig.dims.chinY + FE * rig.dims.hh, rig.dims.headZ + 0.0855 * U);
}

Vec3 mouthOf(const Rig& rig) { return Vec3(0, rig.dims.chinY + FM * rig.dims.hh, rig.dims.headZ + 0.0957 * (rig.dims.hh / HH)); }

}  // namespace fx
