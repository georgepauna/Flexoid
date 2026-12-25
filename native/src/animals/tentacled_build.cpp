#include "tentacled.h"

// (the building half: flesh, suckers, webs and what is worn; the skeleton, the arms and a moment of a clip are in tentacled.cpp)
namespace fx::animals::tentacled {

namespace {

/** The points of a grid and which way is out of it, as `addGrid` takes them. */
struct Cloud {
  Floats P, H;
  void add(const Vec3& p, const Vec3& out) { for (const double v : {p.x, p.y, p.z}) P.push_back(static_cast<float>(v)); for (const double v : {out.x, out.y, out.z}) H.push_back(static_cast<float>(v)); }
};

}  // namespace

// ---- its flesh ---------------------------------------------------------------------------------------------------------------------------------
void armFlesh(Kit& k, const ArmFleshOptions& o) {
  const TentSkel& s = skelOf(k);
  Flesh& f = k.flesh;
  const double thin = (0.72 * f.cell) / min(1.2, k.detail), from = o.from;
  for (const ArmInfo& a : s.arms) {
    if (o.only && !o.only(a)) continue;
    const int K = o.keys ? o.keys : static_cast<int>(a.bones.size()) + 2;
    f.limb(a.name, o.k, [&] {
      f.tube({.part = o.part + std::to_string(a.i + 1), .bones = a.bones, .keys = filled(K, [&](int i) {
        const double v = lerp(from, 1, double(i) / (K - 1));
        const V3 w = s.wide(a, v);
        return TubeKey{s.place(a, v).p.toArray(), {max(thin, w[0]), max(thin, w[1]), max(thin, w[2])}};
      }), .k = 0.02, .side = s.place(a, 0.5).x, .e = orElse(o.e, 2)});
    });
    // its back is its back all the way, whichever way it is modelled, and the bones change over at its joints
    Prim& q = *f.forms.back();
    for (int i = 0; i < q.n; i++) {
      double* node = &q.d[i * NODE];
      const Place c = s.place(a, lerp(from, 1, node[12] / q.length));
      node[3] = c.x.x, node[4] = c.x.y, node[5] = c.x.z;
      node[6] = c.u.x, node[7] = c.u.y, node[8] = c.u.z;
    }
    q.cuts.clear();
    for (size_t i = 0; i + 2 < a.f.size(); i++) {
      const double v = a.f[i + 1];
      q.cuts.push_back(((v - from) / (1 - from)) * q.length);
      q.cuts.push_back(min(0.42 * a.seg[i], max(0.3 * a.seg[i], s.wide(a, v)[0])));
    }
  }
}

int armOf(std::string_view part) {
  if (part.size() < 4 || !startsWith(part, "arm")) return -1;
  int n = 0;
  for (const char c : part.substr(3)) { if (c < '0' || c > '9') return -1; n = n * 10 + (c - '0'); }
  return n - 1;
}

void suckers(Kit& k, const SuckerOptions& o) {
  const TentSkel& s = skelOf(k);
  const int cols = k.detail < 0.5 ? 5 : 8;
  Sink& sink = k.sink(o.channel);
  for (const ArmInfo& a : s.arms) {
    if (o.only && !o.only(a)) continue;
    // (as far apart as they are wide: the thinner the arm the closer)
    for (int i = 0; i < o.n; i++) {
      const double v = pow((i + 0.5) / o.n, 0.86), f = lerp(o.from, o.to, v), w = s.wide(a, f)[0], z = o.size(f) * w * (0.92 + 0.16 * hash(i * 3.1 + a.i));
      if (z < 0.0026) continue;
      const RingPoint q = s.on(a, f, 180 + (o.rows == 2 ? (i % 2 ? 1 : -1) * 27 : 0), 0);
      const Vec3 &y = q.n, x = Vec3().crossVectors(y, s.place(a, f).d).normalize();
      const Mat4 m = Mat4().makeBasis(x, y, Vec3().crossVectors(x, y)).setPosition(q.p.clone().addScaledVector(y, -z * 0.3));
      lathe(sink, {{z * 0.8, 0}, {z, z * 0.42}, {z * 0.86, z * 0.66}, {z * 0.56, z * 0.6}, {z * 0.22, z * 0.3}, {0.0001, z * 0.26}}, m, s.skinOf(a, f), {.cols = cols});
    }
  }
}

void web(Kit& k, const WebOptions& o) {
  const TentSkel& s = skelOf(k);
  List<const ArmInfo*> arms;
  for (const ArmInfo& a : s.arms) if (a.kind == o.kind) arms.push_back(&a);
  std::stable_sort(arms.begin(), arms.end(), [](const ArmInfo* a, const ArmInfo* b) { return a->way < b->way; });
  if (arms.size() < 2) return;
  const int rows = k.n(9), cols = k.n(8);
  const double th = o.thick;
  for (size_t i = 0; i < arms.size(); i++) {
    const ArmInfo &a = *arms[i], &b = *arms[(i + 1) % arms.size()];
    if (o.skip && o.skip(a, b)) continue;
    const auto at = [&](double v, double q) {
      // (its edge hangs in a bow from arm to arm)
      const double e = lerp(o.deep(a), o.deep(b), q) * (1 - o.scallop * pow(sin(PI * q), 0.8)), f = lerp(o.from, e, v), c = sin(PI * q);
      const Place A = s.place(a, f), B = s.place(b, f);
      const Vec3 mid = A.u.clone().add(B.u).normalize();
      Seam out{A.p.clone().lerp(B.p, q).addScaledVector(mid, -o.sag * c * v), {}};
      s.skinOf(a, f, out.skin, 1 - q);
      s.skinOf(b, f, out.skin, q);
      return out;
    };
    const auto grid = filled(rows + 1, [&](int r) { return filled(cols + 1, [&](int c) { return at(double(r) / rows, double(c) / cols); }); });
    const Vec3 up = s.place(a, o.from).u.clone().add(s.place(b, o.from).u);
    const auto nor = filled(rows + 1, [&](int r) {
      return filled(cols + 1, [&](int c) {
        const Vec3 along = grid[min(rows, r + 1)][c].p.clone().sub(grid[max(0, r - 1)][c].p), across = grid[r][min(cols, c + 1)].p.clone().sub(grid[r][max(0, c - 1)].p);
        Vec3 e = along.clone().cross(across).normalize();
        return e.dot(up) < 0 ? e.negate() : e;
      });
    });
    for (const int g : {1, -1}) k.coat(g > 0 ? "web" : "webIn", [&](Sink& sink) {
      Cloud all;
      for (int r = 0; r <= rows; r++) for (int c = 0; c <= cols; c++) {
        const Vec3 &p = grid[r][c].p, &n = nor[r][c];
        const double h = th * g * (1 - 0.7 * (double(r) / rows));
        all.add({p.x + n.x * h, p.y + n.y * h, p.z + n.z * h}, {n.x * g, n.y * g, n.z * g});
      }
      addGrid(sink, rows + 1, cols + 1, all.P, [&](int r, int c) -> const Skin& { return grid[r][c].skin; }, {.hint = &all.H});
    });
    // its hem
    k.coat("web", [&](Sink& sink) { sweep(sink, mapped(grid[rows], [](const Seam& q) { return q.p; }), th * 0.75, [&](const Vec3&, double f) { return grid[rows][static_cast<int>(fx::round(f * cols))].skin; }, {.cols = 5}); });
  }
}

void prop(Kit& k, std::string_view name, const Fn<void(const PropSpace& at, const Mat4& m, const Skin& skin, double scale)>& draw) {
  const Vec3 c = k.skel.where(name);
  constexpr double e = 1 / PROP;
  draw([&](double x, double y, double z) { return Vec3(c.x + x * e, c.y + y * e, c.z + z * e); }, Mat4().makeScale(e, e, e).setPosition(c), k.on(name), e);
}

// ---- what is worn on arms ------------------------------------------------------------------------------------------------------------------------------
void sleeve(Kit& k, const ArmInfo& arm, std::string_view channel, double a, double b, const Of<double(double v)>& off, const SleeveOptions& o) {
  const TentSkel& s = skelOf(k);
  const int rows = o.rows ? o.rows : k.n(8), n = k.n(o.cols);
  Cloud all;
  List<Skin> skins;
  // a ring of it, `h` over the skin; `e` how far it faces along the arm (over 0: to the root), as an edge does
  const auto row = [&](double f, double h, double e) {
    const Vec3 d = s.place(arm, f).d;
    for (int j = 0; j < n; j++) {
      const RingPoint q = s.on(arm, f, (double(j) / n) * 360, h);
      all.add(q.p, {q.n.x * (1 - abs(e)) - d.x * e, q.n.y * (1 - abs(e)) - d.y * e, q.n.z * (1 - abs(e)) - d.z * e});
    }
    skins.push_back(s.skinOf(arm, f));
  };
  row(a, 0.0005, 0.8);
  for (int i = 0; i <= rows; i++) row(lerp(a, b, double(i) / rows), off(double(i) / rows), 0);
  if (o.end) {
    const Place c = s.place(arm, 1);
    const double w = s.wide(arm, 1)[0] + off(1);
    for (const auto& [v, g] : {V2{0.6, 0.72}, V2{0.95, 0.1}}) {
      for (int j = 0; j < n; j++) {
        const double t = (double(j) / n) * TAU;
        all.add(c.p.clone().addScaledVector(c.d, w * v * 1.3).addScaledVector(c.x, sin(t) * w * g).addScaledVector(c.u, cos(t) * w * g), {c.d.x + c.x.x * sin(t) * 0.5, c.d.y + c.x.y * sin(t) * 0.5, c.d.z});
      }
      skins.push_back(s.skinOf(arm, 1));
    }
  } else row(b, 0.0005, -0.8);
  addGrid(k.sink(channel), static_cast<int>(skins.size()), n, all.P, [&](int i, int) -> const Skin& { return skins[i]; }, {.closed = true, .hint = &all.H});
  if (!o.rim.empty()) band(k, arm, o.rim, a + 0.004, {.off = off(0) * 0.55, .r = orElse(o.rimR, off(0) * 0.8)});
}

List<RingPoint> band(Kit& k, const ArmInfo& arm, std::string_view channel, double f, const BandOptions& o) {
  const TentSkel& s = skelOf(k);
  const int n = k.n(o.cols);
  const auto pts = filled(n, [&](int j) { return s.on(arm, f, (double(j) / n) * 360, o.off); });
  // (a flat band: how far it stands out, half as wide as it is)
  sweep(k.sink(channel), mapped(pts, [](const RingPoint& q) { return q.p; }), o.r[0] == o.r[1] ? Girth(o.r[0]) : Girth(o.r[0], o.r[1]), s.skinOf(arm, f), {.closed = true, .cols = 6, .up = s.place(arm, f).d});
  return pts;
}

Mat4 held(const Kit& k, const ArmInfo& arm, double f, double out, double tilt) {
  const Place c = skelOf(k).place(arm, f);
  Mat4 m = Mat4().makeBasis(c.x.clone().negate(), c.d, c.u).setPosition(c.p.clone().addScaledVector(c.u, out));
  if (tilt) m.multiply(Mat4().makeRotationX(tilt * DEG));
  return m;
}

}  // namespace fx::animals::tentacled
