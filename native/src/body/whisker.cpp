#include "whisker.h"

#include "../core/math.h"
#include "../parts/types.h"
#include "body.h"
#include "head.h"

namespace fx::body {
using parts::Ctx;
namespace {

/** A number out of a hat that is always the same for the same place. */
double chance(double n) {
  const double v = sin(n * 127.1 + 11.7) * 43758.5453;
  return v - floor(v);
}
double ss(double a, double b, double x) { return smoothstep(a, b, x); }

}  // namespace

void whisker(Sink& sink, const List<Vec3>& C, const Vec3& up, double wide, const Skin& skin, int root, List<int>* roots, double tone) {
  const int n = static_cast<int>(C.size()), first = sink.count();
  for (int i = 0; i < n; i++) {
    const Vec3 t = C[min(i + 1, n - 1)].clone().sub(C[max(i - 1, 0)]).normalize();
    const Vec3 s = Vec3().crossVectors(t, up).normalize();
    const double along = double(i) / (n - 1), w = wide * pow(1 - pow(along, 2), 0.7) + wide * 0.08;
    for (const double side : {-1, 1}) {
      sink.vertex(C[i].clone().addScaledVector(s, side * w), up.clone().addScaledVector(s, 0.5 * side).normalize(), side * 0.5 + 0.5, along, skin);
      sink.tone(sink.count() - 1, tone * lerp(0.8, 1.15, along));
      if (roots) roots->push_back(root);
    }
    if (i) {
      const int v = first + i * 2;
      sink.idx.insert(sink.idx.end(), {v - 2, v - 1, v, v - 1, v + 1, v});
    }
  }
}

void faceHairs(Ctx& c, HeadGrid& g, const FaceOptions& face) {
  const Anchors& row = g.row;
  const int cols = g.cols;
  const double U = g.U, soft = g.soft;
  const Skin& hd = c.rigid(Head);
  const double xc = g.eye.xc, ye = g.eye.ye, w = g.eye.w;
  const auto X = [&](int v) { return double(g.X[v]); };
  const auto Y = [&](int v) { return double(g.Y[v]); };
  const auto ang = [&](int j) { return double(g.ang[j]); };
  g.hairs = HeadGrid::Hairs{};
  const auto p = [&](int v) { return Vec3().fromArray(g.P, v * 3); };
  // the place on the face at a height over the chin and so far from the middle: the four points of the grid round it
  const auto place = [&](double x, double y, Vec3& at, Vec3& n) {
    int j = 1;
    while (j < cols - 2 && !(abs(ang(j)) < 88 && X(row.brow * cols + j + 1) > x)) j++;
    int i = row.lidU;
    while (i < row.top && Y((i + 1) * cols + j) < y) i++;
    const int v = i * cols + j;
    const double fj = clamp((x - X(v)) / max(1e-6, X(v + 1) - X(v)), 0, 1), fi = clamp((y - Y(v)) / max(1e-6, Y(v + cols) - Y(v)), 0, 1);
    Vec3 A = p(v), B = p(v + 1), C = p(v + cols), D = p(v + cols + 1);
    n.crossVectors(Vec3().subVectors(B, A), Vec3().subVectors(C, A)).normalize();
    at = A.lerp(B, fj).lerp(C.lerp(D, fj), fi);
    return fj > 0.5 ? v + 1 : v;
  };
  Vec3 at, n;

  if (face.brows != "none") {
    Sink& sink = c.m("brow");
    const double thick = (face.brows == "thick" ? 1.35 : face.brows == "thin" ? 0.5 : 0.95) * (1 - 0.22 * soft);
    const double lift = (face.brows == "thin" ? 0.0022 : 0) + 0.0012 * soft + g.eye.browUp, tilt = face.brows == "angry" ? -1 : face.brows == "worried" ? 1 : 0;
    const int many = toInt(round((face.brows == "thin" ? 340 : 600) * lerp(1, 0.8, soft)));
    for (const double side : {1, -1})
      for (int k = 0; k < many; k++) {
        const auto r = [&](double q) { return chance(k * 5.137 + q * 1.7 + (side > 0 ? 0 : 900)); };
        // (thin at its inner end, full a quarter of the way out, a line at the temple)
        const double t = pow(r(1), 0.92), v = 2 * r(2) - 1, dense = lerp(0.45, 1, ss(0, 0.2, t)) * lerp(1, 0.25, ss(0.55, 1, t));
        if (r(3) > dense) continue;
        const double arch = ye + 0.0196 + lift + (0.0046 + 0.0014 * soft) * sin(PI * pow(t, 1.25)) * (1 - 0.35 * t) - 0.0034 * t * t - 0.003 * ss(0.55, 1, t) * t + tilt * 0.0042 * (0.45 - t);
        const double half = lerp(0.0052, 0.0011, pow(t, 1.25)) * lerp(0.75, 1, ss(0, 0.2, t)) * thick;
        const double x = 0.0098 + 0.0395 * t + 0.0012 * (r(4) - 0.5), y = arch + v * half;
        const int root = place(side * x, y, at, n);
        // they stand up at the nose, lie outward along the brow, and the upper ones comb down over the lower
        const double turn = lerp(1.25, 0.12, ss(0, 0.32, t)) - 0.42 * v * ss(0.1, 0.5, t) + 0.35 * (r(5) - 0.5), len = lerp(0.0062, 0.0078, sin(PI * t)) * lerp(0.7, 1.1, r(6)) * lerp(1, 0.72, ss(0.7, 1, t));
        List<Vec3> C;
        for (int i = 0; i < 5; i++) {
          const double f = double(i) / 4, a = turn - 0.5 * f * sign(turn) * min(1, abs(turn));
          Vec3 q = at, m = n;
          if (i) place(side * (x + cos(a) * len * f), y + sin(a) * len * f, q, m);
          C.push_back(q.addScaledVector(m, (0.00005 + 0.0011 * f * (1 - 0.55 * f) * (0.6 + 0.7 * r(7))) * U));
        }
        whisker(sink, C, n, 0.000052 * U * lerp(0.7, 1.3, r(8)), hd, root, &g.hairs->brow, 0.95 + 0.7 * r(9));
      }
  }

  Sink& sink = c.m("lash");
  const double full = face.lashes == "full" ? 1 : 0;
  // the columns between the corners of an eye, by the way across it
  for (const double side : {1, -1}) {
    struct Place { int j; double s; };
    List<Place> mine;
    for (int j = 0; j < cols; j++) if (ang(j) * side > 0 && abs(ang(j)) < 88) mine.push_back({j, (abs(X(row.lidU * cols + j)) - xc) / w});
    std::stable_sort(mine.begin(), mine.end(), [](const Place& a, const Place& b) { return a.s < b.s; });
    for (const bool upper : {true, false}) {
      const double many = upper ? 95 + 45 * full : 52;
      const int r0 = upper ? row.lidU : row.lidL;
      for (int k = 0; k < many; k++) {
        const auto r = [&](double q) { return chance(k * 7.31 + q + (side > 0 ? 40 : 1300) + (upper ? 0 : 500)); };
        const double s = lerp(upper ? -0.86 : -0.7, 0.985, (k + r(1)) / many);
        size_t i = 0;
        while (i + 2 < mine.size() && mine[i + 1].s < s) i++;
        const Place &a = mine[i], &b = mine[i + 1];
        const double f = clamp((s - a.s) / max(1e-6, b.s - a.s), 0, 1);
        const int root = r0 * cols + (f > 0.5 ? b.j : a.j);
        at = p(r0 * cols + a.j).lerp(p(r0 * cols + b.j), f);
        // (they grow in two or three rows, in little bunches, and fan out to the sides)
        at.y += (upper ? -1 : 1) * 0.00035 * r(2) * U;
        at.z += 0.0002 * U;
        const double bunch = 0.16 * sin(k * 1.9), fan = (0.12 + 0.5 * s + bunch + 0.16 * (r(3) - 0.5)) * side;
        const double len = (upper ? (0.0066 + 0.0022 * ss(-0.8, 0.6, s) + 0.0016 * full) : 0.0036 + 0.0012 * ss(-0.5, 0.7, s)) * lerp(0.72, 1.08, r(4)) * U;
        List<Vec3> C;
        for (int q = 0; q < 6; q++) {
          const double v = double(q) / 5, curl = upper ? -0.42 * v + 0.72 * v * v : -0.62 * v + 0.2 * v * v;
          C.push_back(Vec3(at.x + fan * len * v, at.y + curl * len, at.z + len * (upper ? 1.02 * v - 0.24 * v * v : 0.72 * v)));
        }
        whisker(sink, C, Vec3(0.2 * side, upper ? 0.8 : -0.6, 0.6).normalize(), 0.000072 * U * (upper ? 1.1 : 0.72) * lerp(0.8, 1.15, r(5)), hd, root, &g.hairs->lash, 0.9);
      }
    }
  }
}

void faceShards(Ctx& c, HeadGrid& g, const FaceOptions& face) {
  const Anchors& row = g.row;
  const int cols = g.cols;
  const double U = g.U, soft = g.soft, xc = g.eye.xc, ye = g.eye.ye, w = g.eye.w;
  const Skin& hd = c.rigid(Head);
  const auto X = [&](int v) { return double(g.X[v]); };
  const auto Y = [&](int v) { return double(g.Y[v]); };
  const auto ang = [&](int j) { return double(g.ang[j]); };
  const auto p = [&](int v) { return Vec3().fromArray(g.P, v * 3); };
  g.hairs = HeadGrid::Hairs{};
  // a corner: the place of the face at a width and a height, so far off the skin
  const auto corner = [&](Sink& sink, List<int>& list, double x, double y, double off) {
    int j = 1;
    while (j < cols - 2 && !(abs(ang(j)) < 88 && X(row.brow * cols + j + 1) > x)) j++;
    int i = row.lidU;
    while (i < row.top && Y((i + 1) * cols + j) < y) i++;
    const int v = i * cols + j;
    const double fj = clamp((x - X(v)) / max(1e-6, X(v + 1) - X(v)), 0, 1), fi = clamp((y - Y(v)) / max(1e-6, Y(v + cols) - Y(v)), 0, 1);
    Vec3 at(0, 0, 0);
    at.addScaledVector(p(v), (1 - fj) * (1 - fi)).addScaledVector(p(v + 1), fj * (1 - fi)).addScaledVector(p(v + cols), (1 - fj) * fi).addScaledVector(p(v + cols + 1), fj * fi);
    const Vec3 n = Vec3().crossVectors(p(v + 1).sub(p(v)), p(v + cols).sub(p(v))).normalize();
    list.push_back(fj > 0.5 ? v + 1 : v);
    return sink.vertex(at.addScaledVector(n, off * U), n, 0, 0, hd);
  };
  // a strip of quads between two rows of corners, facing out on either side of the face
  const auto strip = [](Sink& sink, const List<int>& lo, const List<int>& hi, double side) {
    for (size_t k = 0; k + 1 < lo.size(); k++) {
      const int a = lo[k], b = lo[k + 1], d = hi[k], e = hi[k + 1];
      const std::array<int, 6> t = k & 1 ? std::array<int, 6>{a, b, d, b, e, d} : std::array<int, 6>{a, b, e, a, e, d};
      for (int m = 0; m < 6; m += 3) sink.idx.insert(sink.idx.end(), {t[m], side > 0 ? t[m + 1] : t[m + 2], side > 0 ? t[m + 2] : t[m + 1]});
    }
  };
  if (face.brows != "none") {
    Sink& sink = c.m("brow");
    const double thick = (face.brows == "thick" ? 1.45 : face.brows == "thin" ? 0.62 : 1) * (1 - 0.2 * soft);
    const double lift = (face.brows == "thin" ? 0.0022 : 0) + 0.0012 * soft + g.eye.browUp, tilt = face.brows == "angry" ? -1 : face.brows == "worried" ? 1 : 0;
    for (const double side : {1, -1}) {
      List<int> lo, hi;
      for (const auto& [t, wide] : {V2{0, 0.62}, V2{0.16, 1}, V2{0.42, 0.98}, V2{0.66, 0.78}, V2{0.86, 0.46}, V2{1, 0.1}}) {
        const double x = side * (0.0094 + 0.0405 * t), y = ye + 0.0192 + lift + (0.0048 + 0.0014 * soft) * sin(PI * pow(t, 1.25)) * (1 - 0.35 * t) - 0.0038 * t * t - 0.0032 * ss(0.55, 1, t) * t + tilt * 0.0042 * (0.45 - t);
        lo.push_back(corner(sink, g.hairs->brow, x, y - 0.0042 * wide * thick, 0.0006));
        hi.push_back(corner(sink, g.hairs->brow, x, y + 0.0034 * wide * thick, 0.0012));
      }
      strip(sink, lo, hi, side);
    }
  }
  // the upper lashes: along the edge of the lid, from near the inner corner to a little past the outer one
  Sink& sink = c.m("lash");
  const double full = face.lashes == "full" ? 1.5 : 1;
  for (const double side : {1, -1}) {
    List<int> lo, hi;
    struct Place { int j; double s; };
    List<Place> mine;
    for (int j = 0; j < cols; j++) if (ang(j) * side > 0 && abs(ang(j)) < 88) mine.push_back({j, (abs(X(row.lidU * cols + j)) - xc) / w});
    std::stable_sort(mine.begin(), mine.end(), [](const Place& a, const Place& b) { return a.s < b.s; });
    for (const auto& [s, high] : {V2{-0.9, 0.15}, V2{-0.5, 0.7}, V2{-0.05, 1}, V2{0.42, 1.1}, V2{0.8, 1.1}, V2{0.99, 0.75}, V2{1.2, 0.12}}) {
      const double on = min(s, 0.99);
      size_t i = 0;
      while (i + 2 < mine.size() && mine[i + 1].s < on) i++;
      const Place &m = mine[i], &k = mine[i + 1];
      const double f = clamp((on - m.s) / max(1e-6, k.s - m.s), 0, 1);
      const int root = row.lidU * cols + (f > 0.5 ? k.j : m.j);
      const auto put = [&](int up) { return p((row.lidU + up) * cols + m.j).lerp(p((row.lidU + up) * cols + k.j), f); };
      Vec3 at = put(0);
      const Vec3 n = put(3).sub(at).setLength(0.0019 * high * full * U);
      at.x += side * (s - on) * w * U, at.y += 0.35 * (s - on) * w * U, at.z += 0.0007 * U;
      const Vec3 out = Vec3(0.2 * side, 0.1, 1).normalize();
      lo.push_back(sink.vertex(at, out, 0, 0, hd));
      hi.push_back(sink.vertex(at.clone().add(n), out, 0, 0, hd));
      g.hairs->lash.insert(g.hairs->lash.end(), {root, root});
    }
    strip(sink, lo, hi, side);
  }
}

void beardHairs(Ctx& c, Sink& sink) {
  const double hs = c.d.hs, chinY = c.d.chinY, hh = c.d.hh;
  // (references to lists that grow as the hairs are drawn)
  Doubles &pos = sink.pos, &nor = sink.nor;
  const List<int>& idx = sink.idx;
  const int many = sink.count(), corners = static_cast<int>(idx.size());
  List<int> solid;
  Doubles sum;
  double all = 0;
  for (int t = 0; t < corners; t += 3) {
    if (sink.uv[idx[t] * 2] >= HAIRS - 4) continue;
    const Vec3 A = Vec3().fromArray(pos, idx[t] * 3);
    Vec3 B = Vec3().fromArray(pos, idx[t + 1] * 3), C = Vec3().fromArray(pos, idx[t + 2] * 3);
    all += B.sub(A).cross(C.sub(A)).length() / 2;
    solid.push_back(t), sum.push_back(all);
  }
  if (solid.empty()) return;
  const double total = min(8000, round(all / (0.0011 * 0.0011 * hs * hs * 1.1)));
  size_t i = 0;
  for (int k = 0; k < total; k++) {
    const auto r = [&](double q) { return chance(k * 3.717 + q * 1.31 + 5); };
    const double goal = ((k + r(0)) / total) * all;
    while (i + 1 < sum.size() && sum[i] < goal) i++;
    const int t = solid[i];
    const double u = sqrt(r(1)), v = r(2), a = 1 - u, b = u * (1 - v), e = u * v;
    const int ia = idx[t], ib = idx[t + 1], ic = idx[t + 2];
    const auto mixed = [&](const Doubles& from) { return Vec3(0, 0, 0).addScaledVector(Vec3().fromArray(from, ia * 3), a).addScaledVector(Vec3().fromArray(from, ib * 3), b).addScaledVector(Vec3().fromArray(from, ic * 3), e); };
    Vec3 at = mixed(pos), n = mixed(nor);
    n.normalize();
    const double y = (at.y - chinY) / hh, lip = ss(0.2, 0.235, y) * (1 - ss(0.03, 0.042, abs(at.x) / hs)), hang = 1 - ss(-0.06, 0.02, y);
    // (under the chin and round the back of a hanging one nothing grows inward)
    Vec3 way(sign(at.x) * lerp(0.12 + 0.3 * r(3), 1, lip) + 0.3 * (r(4) - 0.5), -lerp(1, 0.42 + 0.3 * r(5), lip), lerp(0.18, 0.25, lip) * (1 - hang));
    way.addScaledVector(n, 0.12);
    way.addScaledVector(n, -way.dot(n) * 0.75).addScaledVector(n, 0.2).normalize();
    const double len = lerp(lerp(0.012, 0.0095, lip), 0.026, hang) * lerp(0.6, 1.25, r(6)) * hs, curl = 0.22 * (r(7) - 0.5);
    const Vec3 side = Vec3().crossVectors(way, n).normalize();
    at.addScaledVector(n, -0.0022 * hs);
    List<Vec3> P;
    for (int s = 0; s < 5; s++) {
      const double f = double(s) / 4;
      P.push_back(at.clone().addScaledVector(way, len * f).addScaledVector(side, len * curl * sin(3 * f + 6 * r(8)) * f).addScaledVector(n, len * 0.34 * f * (1 - 0.95 * f)).add(Vec3(0, -0.12 * len * f * f, 0)));
    }
    Skin sk{};
    for (int q = 0; q < 4; q++) sk[sink.si[ia * 4 + q]] = float(double(sk[sink.si[ia * 4 + q]]) + sink.sw[ia * 4 + q]);
    whisker(sink, P, n, 0.00012 * hs * lerp(0.7, 1.3, r(9)), sk, 0, nullptr, lerp(0.7, 1.25, r(13)));
  }
  std::vector<uint8_t> seen(many);
  for (const int t : solid)
    for (int k = 0; k < 3; k++) {
      const int v = idx[t + k];
      if (v >= many || seen[v]) continue;
      seen[v] = 1;
      for (int q = 0; q < 3; q++) pos[v * 3 + q] -= nor[v * 3 + q] * 0.0028 * hs;
      const double was = v < static_cast<int>(sink.tones.size()) ? sink.tones[v] : NaN;
      sink.tone(v, 0.8 * (was == was ? was : 1));
    }
}

}  // namespace fx::body
