#include "oldreptiles.h"

namespace fx::animals::oldreptiles {

// ---- poses ---------------------------------------------------------------------------------------------------------------------------------------
void spin(APose& p, std::string_view bone, const Vec3& axis, double deg) {
  if (deg) give(p, bone, Quat().setFromAxisAngle(axis, deg * D));
}
void give(APose& p, std::string_view bone, const Quat& q, double k) {
  if (!p.skel.has(bone)) return;
  const Quat e = k >= 1 ? q : Quat().slerp(q, max(0, k));
  if (Quat* at = p.turns.get(bone)) at->multiply(e);
  else p.turns.set(bone, e);
}

// ---- a thing that is not always there --------------------------------------------------------------------------------------------------------------
Fn<Vec3(double, double, double)> kept(const Kit& k, std::string_view bone) {
  return [j = v3(k.j(bone))](double x, double y, double z) { return Vec3(V(x, y, z).multiplyScalar(SMALL).add(j)); };
}
void show(APose& p, std::string_view bone, double k) {
  if (k <= 0.001 || !p.skel.has(bone)) return;
  const double s = lerp(1, 1 / SMALL, k);
  p.scales.set(bone, {s, s, s});
}
void fish(Kit& k, std::string_view bone, double long_, const FishOptions& o) {
  const auto T = kept(k, bone);
  const Skin sk = k.on(bone);
  const V3 &at = o.at, &e = o.turn;
  const Quat q = Quat().setFromAxisAngle(Y, e[1] * D).multiply(Quat().setFromAxisAngle(X, e[0] * D)).multiply(Quat().setFromAxisAngle(Z, e[2] * D));
  const auto P = [&](double x, double y, double z) { const Vec3 v = V(x, y, z).multiplyScalar(long_).applyQuaternion(q); return T(v.x + at[0], v.y + at[1], v.z + at[2]); };
  const double S = long_ * SMALL;
  const Curve c = curve({P(0, 0, -0.34), P(0, 0.01, 0), P(0, 0, 0.42)});
  const Vec3 up = V(0, 1, 0).applyQuaternion(q);
  sweep(k.sink("fish"), filled(15, [&](int i) { return c(i / 14.0); }), [&](double f) { const double w = pow(sin(PI * pow(clamp(0.06 + 0.92 * f, 0, 1), 0.72)), 0.8); return Girth(max(0.03, 0.165 * w) * S, max(0.016, 0.085 * w) * S); }, sk, {.cols = 12, .caps = true, .up = up});
  const auto fin = [&](const List<V2>& pts, double t = 0.008) {
    const Curve line = curve(mapped(pts, [](const V2& p) { return V(0, p[0], p[1]); }));
    constexpr int n = 16;
    V2 mid{0, 0};
    for (const V2& b : pts) mid = {mid[0] + b[0] / double(pts.size()), mid[1] + b[1] / double(pts.size())};
    for (int g : {1, -1}) {
      Floats A(2 * (n + 1) * 3), B(A.size());
      const Vec3 nx = V(g, 0, 0).applyQuaternion(q);
      for (int i = 0; i <= n; i++) {
        const Vec3 v = line(double(i) / n);
        P(g * t, mid[0], mid[1]).toArray(A, i * 3);
        P(g * t * 0.3, v.y, v.z).toArray(A, (n + 1 + i) * 3);
        nx.toArray(B, i * 3);
        nx.toArray(B, (n + 1 + i) * 3);
      }
      addGrid(k.sink("fishFin"), 2, n + 1, A, [&](int, int) -> const Skin& { return sk; }, {.hint = &B});
    }
  };
  fin({{0.03, -0.3}, {0.16, -0.5}, {0.04, -0.44}, {-0.04, -0.44}, {-0.16, -0.5}, {-0.03, -0.3}, {0.03, -0.3}});
  fin({{0.12, 0.12}, {0.24, -0.02}, {0.17, -0.1}, {0.1, -0.16}, {0.12, 0.12}});
  for (int s : {1, -1}) k.bead("fishEye", P(0.055 * s, 0.03, 0.29), 0.026 * S, sk, {.rows = 5, .cols = 8});
}

// ---- a bill ------------------------------------------------------------------------------------------------------------------------------------------
Lip lipAt(const List<Lip>& rows, double z) {
  const int n = int(rows.size());
  int i = 0;
  while (i < n - 2 && z > rows[i + 1].z) i++;
  const double h = either(rows[i + 1].z - rows[i].z, 1e-6), u = clamp((z - rows[i].z) / h, 0, 1), u2 = u * u, u3 = u2 * u;
  const auto g = [&](double Lip::*c) {
    const auto slope = [&](int from) { return (rows[from + 1].*c - rows[from].*c) / (rows[from + 1].z - rows[from].z); };
    const auto s = [&](int j) {
      if (j <= 0) return slope(0);
      if (j >= n - 1) return slope(n - 2);
      const double a = slope(j - 1), b = slope(j);
      return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
    };
    return rows[i].*c * (2 * u3 - 3 * u2 + 1) + s(i) * h * (u3 - 2 * u2 + u) + rows[i + 1].*c * (3 * u2 - 2 * u3) + s(i + 1) * h * (u3 - u2);
  };
  return {z, g(&Lip::y), max(0, g(&Lip::w)), max(0, g(&Lip::up)), max(0, g(&Lip::dn))};
}
void bill(Kit& k, const At& H, const List<Lip>& rows, const BillOptions& o) {
  const double z0 = rows[0].z, z1 = rows.back().z, low0 = o.from.value_or(z0);
  const int n = k.n(o.n), nc = k.n(12);
  const auto half = [&](const char* bone, bool up) {
    const double g = up ? 1 : -1, a0 = up ? z0 : low0, a1 = up ? z1 : z1 - 0.012 * (z1 - z0), pw = up ? o.ridge : o.keel;
    const Skin skin = k.on(bone);
    for (bool inside : {false, true}) {
      Floats P((n + 1) * (nc + 1) * 3), Q(P.size());
      for (int i = 0; i <= n; i++) {
        // (closer together towards the tip)
        const double f = 1 - pow(1 - double(i) / n, 1.25);
        const Lip q = lipAt(rows, lerp(a0, a1, f));
        const double end = pow(1 - pow(f, 24), 0.5), w = q.w * (up ? 1 : 0.93) * end, h = (up ? q.up : q.dn) * end;
        for (int j = 0; j <= nc; j++) {
          const double s = sin(((double(j) / nc) * 2 - 1) * PI * 0.5), v = pow(max(0, 1 - pow(abs(s), pw)), 1 / 1.35);
          const int c = (i * (nc + 1) + j) * 3;
          v3(H(w * s, inside ? q.y + g * h * o.in * (1 - s * s) : q.y + g * h * v, q.z)).toArray(P, c);
          V(inside ? 0 : s, inside ? -g : g * 0.6, 0).toArray(Q, c);
        }
      }
      k.coat(inside ? "palate" : up ? "bill" : "billLow", [&](Sink& sink) { addGrid(sink, n + 1, nc + 1, P, [&](int, int) -> const Skin& { return skin; }, {.hint = &Q}); });
    }
  };
  half("Head", true);
  half("Jaw", false);
}
void pegs(Kit& k, const At& H, const List<Lip>& rows, std::string_view bone, double a, double b, int n, const Fn<double(double)>& size, const PegOptions& o) {
  const double g = bone == "Head" ? -1 : 1, s0 = H(1, 0, 0)[0] - H(0, 0, 0)[0];
  const Skin skin = k.on(bone);
  for (int i = 0; i < n; i++) {
    const double f = n > 1 ? double(i) / (n - 1) : 0.5, z = lerp(a, b, f);
    const Lip q = lipAt(rows, z);
    const double l = size(f), x = q.w * (g < 0 ? 0.86 : 0.8);
    if (l <= 0) continue;
    k.sides([&](int s) { k.spike(o.channel, {H(x * s, q.y - g * l * 0.25, z), H((x + o.out * l * 0.6) * s, q.y + g * l * 0.5, z + o.lean * l * 0.35), H((x + o.out * l) * s, q.y + g * l, z + o.lean * l)}, l * o.thick * s0, skin, {.tip = 0.12, .cols = o.cols, .steps = 3}); });
  }
}

// ---- a blade ------------------------------------------------------------------------------------------------------------------------------------------
void blade(Kit& k, const Str& on, const List<Vec3>& foot, const List<Vec3>& edge, const Of<double(double, double)>& thick, const SkinBy<const Vec3&, double, double>& skin, const BladeOptions& o) {
  const Curve a = curve(foot), b = curve(edge);
  const int n = k.n(o.n), rows = max(5, k.n(o.rows)), cut = int(fx::round(rows * 0.75));
  const Vec3& side = o.side;
  const auto th = [&](double f, double v) { return thick.isFn() ? thick(f, v) : thick.value() * pow(max(0, 1 - pow(v, 3)), 0.6) * pow(sin(PI * clamp(0.03 + 0.94 * f, 0, 1)), 0.4); };
  const auto part = [&](const Str& tag, int r0, int r1) {
    k.coat(tag, [&](Sink& s) {
      for (int g : {1, -1}) {
        const int m = r1 - r0 + 1;
        Floats P(m * (n + 1) * 3), H(P.size());
        List<Skin> S;
        for (int i = 0; i < m; i++) for (int j = 0; j <= n; j++) {
          const double f = double(j) / n, v = double(r0 + i) / rows;
          Vec3 p = a(f).lerp(b(f), v);
          const int c = (i * (n + 1) + j) * 3;
          S.push_back(skin(p, f, v));
          p.addScaledVector(side, g * th(f, v)).toArray(P, c);
          V(side.x * g, side.y * g, side.z * g).toArray(H, c);
        }
        addGrid(s, m, n + 1, P, [&](int i, int j) -> const Skin& { return S[i * (n + 1) + j]; }, {.hint = &H});
      }
    });
  };
  part(on, 0, cut);
  part(on + "Rim", cut, rows);
}

// ---- for what they wear ----------------------------------------------------------------------------------------------------------------------------------
Mat4 stand(const Vec3& at, const Vec3& up, const Vec3& ahead, double s) {
  const Vec3 y = up.clone().normalize(), z = ahead.clone().addScaledVector(y, -ahead.dot(y)).normalize(), x = Vec3().crossVectors(y, z);
  return Mat4().makeBasis(x, y, z).scale(Vec3(s, s, s)).setPosition(at);
}
void round(Kit& k, std::string_view ch, const Mat4& m, const List<V2>& prof, const SkinAt& skin, const RoundOptions& o) {
  const int cols = k.n(o.cols), rows = int(prof.size());
  Floats P(rows * cols * 3), H(P.size());
  List<Skin> S;
  for (int i = 0; i < rows; i++) {
    const V2 &a = prof[max(0, i - 1)], &b = prof[min(rows - 1, i + 1)];
    const double r = prof[i][0], y = prof[i][1], tr = b[0] - a[0], ty = b[1] - a[1];
    for (int j = 0; j < cols; j++) {
      const double q = (double(j) / cols) * TAU;
      const int c = (i * cols + j) * 3;
      Vec3 p(cos(q) * r, y, sin(q) * r);
      if (o.warp) o.warp(p);
      p.applyMatrix4(m).toArray(P, c);
      S.push_back(skin(p));
      p.set(cos(q) * ty, -tr, sin(q) * ty).transformDirection(m).toArray(H, c);
    }
  }
  addGrid(k.sink(ch), rows, cols, P, [&](int i, int j) -> const Skin& { return S[i * cols + j]; }, {.closed = true, .hint = &H});
}
void wire(Kit& k, std::string_view ch, const Opt<Mat4>& m, const List<V3>& pts, const Of<Girth(double)>& r, const SkinAt& skin, const WireOptions& o) {
  List<Vec3> at = mapped(pts, [&](const V3& p) { Vec3 v = v3(p); if (m) v.applyMatrix4(*m); return v; });
  if (o.closed) at.push_back(Vec3(at[0]));
  const Curve c = curve(at);
  const int n = o.n ? o.n : max(8, int(pts.size()) * 4);
  const List<Vec3> line = filled(o.closed ? n : n + 1, [&](int i) { return c(double(i) / n); });
  sweep(k.sink(ch), line, r, [&](const Vec3& p, double) { return skin(p); }, {.closed = o.closed, .cols = k.n(o.cols), .caps = !o.closed, .up = o.up});
}
void buckle(Kit& k, std::string_view ch, const Vec3& at, const Vec3& n, const Vec3& along, double w, const Skin& skin) {
  const Mat4 m = stand(at, n, along);
  const double a = w * 1.35, b = w * 1.05, r = w * 0.2;
  wire(k, ch, m, {{-a, r, -b}, {0, r * 1.3, -b * 1.06}, {a, r, -b}, {a * 1.05, r, 0}, {a, r, b}, {0, r * 1.3, b * 1.06}, {-a, r, b}, {-a * 1.05, r, 0}}, r, skin, {.n = 24, .cols = 7, .closed = true});
  wire(k, ch, m, {{0, r * 1.2, -b}, {0, r * 2.4, 0}, {0, r * 1.6, b * 1.05}}, r * 0.7, skin, {.cols = 6});
}
void stitch(Kit& k, std::string_view ch, const List<Vec3>& line, double r, double gap, const SkinAt& skin) {
  const Curve c = curve(line);
  double long_ = 0;
  for (size_t i = 1; i < line.size(); i++) long_ += line[i].distanceTo(line[i - 1]);
  const int n = int(max(2, floor(long_ / gap)));
  for (int i = 0; i < n; i++) {
    const Vec3 a = c((i + 0.2) / n), b = c((i + 0.7) / n);
    sweep(k.sink(ch), {a, a.clone().lerp(b, 0.5), b}, r, [&](const Vec3& p, double) { return skin(p); }, {.cols = 5, .caps = true});
  }
}
void slab(Kit& k, std::string_view ch, const Mat4& m, const List<V2>& outline, double t, const SkinAt& skin, const SlabOptions& o) {
  const int n = int(outline.size());
  V2 mid{0, 0};
  for (const V2& b : outline) mid = {mid[0] + b[0] / n, mid[1] + b[1] / n};
  static constexpr double rows[] = {0, 0.35, 0.7, 1};
  constexpr int nr = 4;
  const auto put = [&](const auto& y, double g) {
    Floats P(nr * n * 3), H(P.size());
    List<Skin> S;
    const Vec3 u = V(0, g, 0).transformDirection(m);
    for (int i = 0; i < nr; i++) for (int j = 0; j < n; j++) {
      const double f = rows[i];
      const Vec3 p = V(lerp(mid[0], outline[j][0], f), y(f), lerp(mid[1], outline[j][1], f)).applyMatrix4(m);
      const int c = (i * n + j) * 3;
      p.toArray(P, c);
      u.toArray(H, c);
      S.push_back(skin(p));
    }
    addGrid(k.sink(ch), nr, n, P, [&](int i, int j) -> const Skin& { return S[i * n + j]; }, {.closed = true, .hint = &H});
  };
  const double d = o.dome;
  put([&](double f) { return t + d * (1 - f * f); }, 1);
  put([&](double f) { return d * (1 - f * f); }, -1);
  wire(k, o.hem.empty() ? ch : std::string_view(o.hem), m, mapped(outline, [&](const V2& p) { return V3{p[0], t * 0.5, p[1]}; }), o.r.value_or(t * 0.62), skin, {.n = n * 2, .cols = 6, .closed = true});
}
List<V2> oval(double a, double b, double e, int n) {
  return filled(n, [&](int i) {
    const double q = (double(i) / n) * TAU, c = cos(q), s = sin(q), g = pow(pow(abs(c), e) + pow(abs(s), e), -1 / e);
    return V2{a * c * g, b * s * g};
  });
}

}  // namespace fx::animals::oldreptiles
