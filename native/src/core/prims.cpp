#include "prims.h"

#include "../three/shapes.h"
#include "math.h"

namespace fx {

namespace {
void put(Floats& to, int k, double x, double y, double z) { to[k] = float(x), to[k + 1] = float(y), to[k + 2] = float(z); }
}  // namespace

Mat4 xf(const V3& p, const V3& r, const Size3& s) {
  Quat q;
  q.setFromEuler(Euler(r[0], r[1], r[2], EulerOrder::YXZ));
  Mat4 m;
  m.compose(Vec3(p), q, Vec3(s.x, s.y, s.z));
  return m;
}

Mat4 facing(const Vec3& pos, const Vec3& dir, const Size3& s, double roll) {
  Vec3 z = dir, x, y;
  z.normalize();
  x.crossVectors(Vec3(0, 1, 0), z);
  if (x.lengthSq() < 1e-8) x.set(1, 0, 0);
  x.normalize();
  y.crossVectors(z, x);
  Mat4 m;
  m.makeBasis(x, y, z);
  if (roll != 0) {
    Mat4 turn;
    turn.makeRotationZ(roll);
    m.multiply(turn);
  }
  m.scale(Vec3(s.x, s.y, s.z));
  m.setPosition(pos);
  return m;
}

void ball(Sink& sink, const Mat4& m, const SkinAt& skinAt, const BallOpts& o) {
  const int rows = o.rows, cols = o.cols;
  Floats P((rows + 1) * cols * 3), H((rows + 1) * cols * 3);
  List<Skin> skins;
  skins.reserve((rows + 1) * cols);
  Vec3 c;
  c.setFromMatrixPosition(m);
  for (int i = 0; i <= rows; i++) {
    const double a = (double(i) / rows) * PI;
    for (int j = 0; j < cols; j++) {
      const double b = (double(j) / cols) * TAU;
      Vec3 p(sin(a) * cos(b), cos(a), sin(a) * sin(b));
      if (o.warp) o.warp(p);
      p.applyMatrix4(m);
      const int k = (i * cols + j) * 3;
      put(P, k, p.x, p.y, p.z);
      put(H, k, p.x - c.x, p.y - c.y, p.z - c.z);
      skins.push_back(skinAt(p));
    }
  }
  addGrid(sink, rows + 1, cols, P, [&](int i, int j) -> const Skin& { return skins[i * cols + j]; }, {.closed = true, .hint = &H});
}

void lathe(Sink& sink, const List<V2>& profile, const Mat4& m, const SkinAt& skinAt, const LatheOpts& o) {
  const int cols = o.cols;
  const bool closed = !o.arc;
  const double a0 = o.arc ? (*o.arc)[0] : 0;
  const double a1 = o.arc ? (*o.arc)[1] : TAU;
  const int nc = closed ? cols : cols + 1;
  const int rows = static_cast<int>(profile.size());
  Floats P(rows * nc * 3), H(rows * nc * 3);
  List<Skin> skins;
  skins.reserve(rows * nc);
  for (int i = 0; i < rows; i++) {
    const auto [r, y] = profile[i];
    // outward hint from the profile direction (rotate the profile tangent by 90°)
    const V2& pa = profile[max(0, i - 1)];
    const V2& pb = profile[min(rows - 1, i + 1)];
    const double tr = pb[0] - pa[0];
    const double ty = pb[1] - pa[1];
    for (int j = 0; j < nc; j++) {
      const double a = a0 + ((a1 - a0) * j) / cols;
      Vec3 p(cos(a) * r, y, sin(a) * r);
      if (o.warp) o.warp(p, a, i);
      p.applyMatrix4(m);
      const int k = (i * nc + j) * 3;
      put(P, k, p.x, p.y, p.z);
      Vec3 hint(cos(a) * ty, -tr, sin(a) * ty);
      hint.transformDirection(m);
      put(H, k, hint.x, hint.y, hint.z);
      skins.push_back(skinAt(p));
    }
  }
  addGrid(sink, rows, nc, P, [&](int i, int j) -> const Skin& { return skins[i * nc + j]; }, {.closed = closed, .hint = &H, .flip = o.flip});
}

void box(Sink& sink, const Mat4& m, const V3& size, const SkinAt& skinAt) { addGeometry(sink, boxGeometry(size[0], size[1], size[2]), &m, skinAt); }

void cyl(Sink& sink, const Mat4& m, double rTop, double rBottom, double h, const SkinAt& skinAt, int segs) {
  addGeometry(sink, cylinderGeometry(rTop, rBottom, h, segs, 1), &m, skinAt);
}

void sheet(Sink& sink, int rows, int cols, const Fn<void(double, double, Vec3&)>& fn, const Fn<Skin(const Vec3&, double, double)>& skinAt, const Hint& hintDir, bool closed) {
  const int nc = closed ? cols : cols + 1;
  Floats P((rows + 1) * nc * 3), H((rows + 1) * nc * 3);
  List<Skin> skins;
  skins.reserve((rows + 1) * nc);
  Vec3 p;
  for (int i = 0; i <= rows; i++) {
    for (int j = 0; j < nc; j++) {
      const double u = double(j) / cols;
      const double v = double(i) / rows;
      fn(u, v, p);
      const int k = (i * nc + j) * 3;
      put(P, k, p.x, p.y, p.z);
      const Vec3 h = hintDir.of ? hintDir.of(p) : hintDir.way;
      put(H, k, h.x, h.y, h.z);
      skins.push_back(skinAt(p, u, v));
    }
  }
  addGrid(sink, rows + 1, nc, P, [&](int i, int j) -> const Skin& { return skins[i * nc + j]; }, {.closed = closed, .hint = &H});
}

}  // namespace fx
