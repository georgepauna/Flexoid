#include "things.h"

namespace fx::parts {

void pocket(Sink& sink, const Mat4& M, const V3& at, const V3& half, const Skin& skin, const PocketOpts& o) {
  const double k = o.k;
  const double taper = o.taper;
  const double lean = o.lean;
  ball(sink, M.clone().multiply(xf(at, o.turn, half)), skin, {
    .rows = o.rows,
    .cols = o.cols,
    .warp = [=](Vec3& q) {
      q.multiplyScalar(1 / max(abs(q.x), abs(q.y), abs(q.z), k));
      q.x = q.x * (1 + taper * q.y) + lean * q.y;
    },
  });
}

void bent(Sink& sink, const Mat4& M, const List<V3>& pts, double w, double t, const Skin& skin) {
  const Vec3 side = Vec3(1, 0, 0).transformDirection(M);
  List<Vec3> path;
  for (const V3& p : pts) path.push_back(Vec3(p).applyMatrix4(M));
  sweep(sink, path, Girth(w, t), skin, {.cols = 6, .caps = true, .up = side});
}

void pistol(Ctx& c, const Str& gun, const Str& grip, const Mat4& M, const Skin& skin) {
  Sink& g = c.m(gun);
  block(g, M, {0, 0.062, 0.052}, {0.0125, 0.017, 0.092}, skin, {.k = 0.84});
  block(g, M, {0, 0.038, 0.058}, {0.011, 0.011, 0.07}, skin);
  bent(g, M, {{0, 0.03, 0.03}, {0, 0.007, 0.034}, {0, 0.004, 0.058}, {0, 0.03, 0.07}}, 0.0055, 0.0026, skin);
  // sights, hammer and the muzzle standing out of the slide
  block(g, M, {0, 0.082, -0.03}, {0.0045, 0.004, 0.006}, skin);
  block(g, M, {0, 0.082, 0.132}, {0.0028, 0.004, 0.005}, skin);
  block(g, M, {0, 0.068, -0.043}, {0.004, 0.009, 0.006}, skin);
  cyl(g, M.clone().multiply(xf({0, 0.064, 0.146}, {PI / 2, 0, 0})), 0.0068, 0.0068, 0.01, skin, 8);
  // the grip, raked back, and the foot of the magazine
  block(c.m(grip), M, {0, -0.008, -0.003}, {0.0128, 0.051, 0.021}, skin, {.turn = {0.24, 0, 0}});
  block(g, M, {0, -0.061, -0.016}, {0.0115, 0.0045, 0.0215}, skin, {.turn = {0.24, 0, 0}});
}

void mouth(Sink& sink, const Mat4& M, double x, double z, const Skin& skin, double deep, double tall) {
  const auto square = [](Vec3& p, double a) {
    const double s = 1 / max(abs(cos(a)), abs(sin(a)), 0.8);
    p.x *= s;
    p.z *= s;
  };
  lathe(sink, {{1, -tall}, {1.03, -0.005}, {1, 0}, {0.93, 0.003}, {0.86, 0}, {0.84, -deep}, {0, -deep}}, M.clone().scale(Vec3(x, 1, z)), skin, {.cols = 12, .warp = square});
}

Mat4 holsterFrame(const Mat4& M) { return M.clone().multiply(Mat4().makeBasis(Vec3(0, 1, 0), Vec3(0, 0, -1), Vec3(-1, 0, 0))); }

void holster(Sink& sink, const Mat4& M, const Skin& skin, double long_, double thick) {
  const Mat4 H = holsterFrame(M);
  pocket(sink, H, {0.0475, -(long_ + 0.027) / 2, 0}, {0.0385, (long_ - 0.027) / 2, thick}, skin, {.taper = 0.143, .lean = -0.143, .k = 0.86, .rows = 8, .cols = 12});
  mouth(sink, H.clone().multiply(Mat4().makeTranslation(0.042, -0.015, 0)), 0.0475, thick + 0.0015, skin);
}

}  // namespace fx::parts
