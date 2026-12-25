#include "fit.h"

#include "../../core/math.h"
#include "../wear.h"

namespace fx::animals::wardrobe {

namespace {
/** A thickness in a place's own measure, in the animal's. */
Girth scaled(const Girth& g, double r) { return g.round ? Girth(g.along * r) : Girth(g.along * r, g.across * r); }
/** Turned about Y, then X, then Z, degrees. */
Mat4& turned(Mat4& m, double x, double y, double z) {
  const double d = PI / 180;
  return m.multiply(Mat4().makeRotationY(y * d)).multiply(Mat4().makeRotationX(x * d)).multiply(Mat4().makeRotationZ(z * d));
}
}  // namespace

Vec3 square(const Vec3& d, const Vec3& n) {
  Vec3 v = d.clone().addScaledVector(n, -d.dot(n));
  if (v.lengthSq() > 1e-6) return v.normalize();
  Vec3 w(n.y, -n.x, 0);
  return w.lengthSq() > 1e-6 ? w.normalize() : Vec3(1, 0, 0);
}

double Spot::over(double x, double z) const {
  constexpr int A = 24;
  constexpr std::array R{1.0, 1.25, 1.5, 1.8, 2.2};
  constexpr int many = int(R.size());
  if (heights.empty()) {
    const Flesh& f = k.flesh;
    const Vec3 up = way(0, 1, 0);
    heights = filled(A * many, [&](int i) {
      const double a = (double(i % A) / A) * TAU, r = R[i / A];
      Vec3 p = at(sin(a) * r, 1.3, cos(a) * r);
      double y = 1.3;
      for (int e = 0; e < 30 && y > -0.6; e++) {
        const double d = f.at(p.x, p.y, p.z);
        if (d < 0.0015) break;
        const double s = max(0.002, d * 0.9);
        p.addScaledVector(up, -s);
        y -= s / this->r;
      }
      return y > 1.2 ? -1 : y;
    });
  }
  const double r = hypot(x, z), a = mod(mod((atan2(x, z) / TAU) * A, A) + A, A);
  if (r < 1.02) return -1;
  int i = 0;
  while (i < many - 2 && R[i + 1] <= r) i++;
  const int j = int(floor(a));
  const double u = a - j, v = clamp((r - R[i]) / (R[i + 1] - R[i]), 0, 1);
  const auto h = [&](int n, int m) { return heights[n * A + (m % A)]; };
  return lerp(lerp(h(i, j), h(i, j + 1), u), lerp(h(i + 1, j), h(i + 1, j + 1), u), v) + 0.04;
}
Spot Spot::turn(const SpotTurn& o) const {
  Mat4 to = m;
  const double s = o.size;
  if (o.to) to.multiply(Mat4().makeTranslation((*o.to)[0], (*o.to)[1], (*o.to)[2]));
  turned(to, o.x, o.y, o.z).scale(Vec3(s, s, s));
  return Spot(k, to, r * s, skin, dome / s);
}
void Spot::lathe(std::string_view channel, const List<V2>& profile, const SpotLathe& o) const {
  fx::lathe(k.sink(channel), animals::turned(profile), m, skin, {.cols = k.n(o.cols), .arc = o.arc, .warp = o.warp, .flip = o.flip});
}
void Spot::ball(std::string_view channel, const V3& at, const Radius& r, const SpotBall& o) const {
  Mat4 to = m;
  to.multiply(Mat4().makeTranslation(at[0], at[1], at[2]));
  turned(to, o.x, o.y, o.z).scale(Vec3(r.x, r.y, r.z));
  fx::ball(k.sink(channel), to, skin, {.rows = o.rows, .cols = k.n(o.cols), .warp = o.warp});
}
void Spot::cord(std::string_view channel, const List<V3>& pts, const Of<Girth(double f)>& w, const SpotLine& o) const { line(channel, mapped(pts, [&](const V3& p) { return at(p); }), w, o); }
void Spot::line(std::string_view channel, const List<Vec3>& pts, const Of<Girth(double f)>& w, const SpotLine& o) const {
  sweep(k.sink(channel), pts, [&](double f) { return scaled(w(f), r); }, [&](const Vec3& p) { return skin(p); }, {.closed = o.closed, .cols = o.cols, .caps = !o.closed, .up = o.up});
}
void Spot::hoop(std::string_view channel, const Fn<V2(double a)>& at, const Of<Girth(double f)>& w, const SpotLine& o) const {
  const int n = k.n(o.n);
  SpotLine round = o;
  round.closed = true;
  line(channel, filled(n, [&](int i) {
    const double a = (double(i) / n) * TAU;
    const auto [r, y] = at(a);
    return this->at(sin(a) * r, y, cos(a) * r);
  }), w, round);
}

Spot hat(Kit& k, const HatOptions& o) {
  const Kit::Crown& a = k.crown();
  const double r = a.r * o.size;
  if (!o.bare) k.cap(a.at, r * 1.05);
  Mat4 m = a.m;
  return Spot(k, m.scale(Vec3(r, r, r)), r, k.on(a.bone), a.dome / r).turn({.x = o.x, .z = o.z});
}

Eye eye(Kit& k) {
  const Kit::Rim* all = nullptr;
  for (const Kit::Rim& e : k.rims) if (e.at[0] > 0 && (!all || e.r > all->r)) all = &e;
  if (!all) throw Refused("an animal without eyes");
  const Str name = "Left" + (k.skel.roles.eye.empty() ? Str("Eye") : k.skel.roles.eye);
  const Vec3 p(all->at);
  Vec3 n;
  if (const Sink* s = k.drawn("pupil")) for (int i = 0; i < s->count(); i++) {
    const Vec3 q = Vec3().fromArray(s->pos, i * 3);
    if (q.distanceTo(p) < all->r * 1.3) n.add(q).sub(p);
  }
  if (n.lengthSq() < 1e-8) n.set(0.7, 0, 0.7);
  const Str up = k.skel.has(name) ? k.skel.names[k.skel.parent[k.skel.index[name]]] : k.skel.roles.head;
  return {p, all->r, n.normalize(), up, k.on(up)};
}

RingPoint Neck::at(double turn) const {
  const int n = int(ring.size());
  const double v = mod(mod(front + way * turn * n, n) + n, n);
  const int i = int(floor(v));
  const RingPoint &e = ring[i % n], &g = ring[(i + 1) % n];
  return {e.p.clone().lerp(g.p, v - i), e.n.clone().lerp(g.n, v - i).normalize()};
}
Neck round(Kit& k, List<RingPoint> ring, const Anchor& a) {
  const int n = int(ring.size());
  const Vec3 f(0, -max(0.15, abs(a.ahead.z)), abs(a.ahead.y));
  Vec3 c;
  for (const RingPoint& e : ring) c.add(e.p);
  c.multiplyScalar(1.0 / n);
  // (it starts in the middle plane, above or below)
  const double front = ring[0].p.clone().sub(c).dot(f) > ring[int(fx::round(n / 2.0)) % n].p.clone().sub(c).dot(f) ? 0 : n / 2.0;
  // (which way round is the left)
  const int way = ring[int(fx::round(front + n / 4.0)) % n].p.x >= c.x ? 1 : -1;
  return {c, a.r, a.ahead, std::move(ring), k.neckAt, front, way};
}

Back back(Kit& k, double f) {
  const Roles& roles = k.skel.roles;
  const List<Str>& names = k.skel.names;
  const Anchor *g = k.anchors.find("girth"), *neck = k.anchors.find("neck");
  // (a serpent has none but what is behind its neck)
  if (!g && neck) {
    const Anchor& a = k.collar();
    const Vec3 n = square(Vec3(0, 1, 0).addScaledVector(Vec3(0, 0, -1), abs(a.ahead.y)), a.ahead), c = a.at.clone().addScaledVector(a.ahead, -a.r * 1.3);
    const auto out = k.flesh.hit(c, n, 1);
    const Vec3 p = out ? *out : c.clone().addScaledVector(n, a.r);
    return {p, n, a.ahead, a.r, c, k.skinAt(p), a.bone};
  }
  const auto girth = [&]() -> const Anchor& { return k.need("girth"); };
  const auto line = mapped(listOf<Str>(List<Str>(roles.back.rbegin(), roles.back.rend()), names[0], roles.front), [&](const Str& b) { return Vec3(k.j(b)); });
  const Vec3 lo = line[0], hi = line.size() > 1 && line.back().distanceTo(lo) > girth().r * 0.4 ? line.back() : neck ? neck->at : lo;
  Vec3 along = hi.clone().sub(lo).setX(0).normalize();
  if (!(along.lengthSq() > 0.5)) along.set(0, 0, 1);
  if (along.z < 0 && along.y < 0.5) along.negate();
  const Vec3 n = square(Vec3(0, along.z, -along.y), along), c0 = lo.clone().lerp(hi, f);
  Vec3 c(0, c0.y, c0.z);
  const auto low = k.flesh.hit(c, n.clone().negate(), 2, true), over = k.flesh.hit(c, n, 2, true);
  const Vec3 top = over ? *over : girth().at;
  if (low) c = low->clone().lerp(top, 0.5);
  const auto out = k.flesh.hit(c, n, 2, true);
  const Vec3 p = out ? *out : top;
  const auto w = k.flesh.hit(c, {1, 0, 0}, 2, true);
  const Skin skin = k.trunkAt(p);
  const int b = int(std::max_element(skin.begin(), skin.end()) - skin.begin());
  const Vec3 way = k.flesh.normal(p, {}, true).setX(0).lerp(n, 0.5).normalize();
  return {p, way, square(along, n), w ? w->x - c.x : girth().r, c, skin, names[b]};
}
Fn<Vec3(double z)> core(Kit& k) {
  return [l = backLine(k, 0, 1, 13)](double z) {
    size_t i = 0;
    while (i < l.size() - 2 && z > l[i + 1][2]) i++;
    const V3 &a = l[i], &b = l[i + 1];
    return Vec3(0, lerp(a[1], b[1], clamp((z - a[2]) / either(b[2] - a[2], 1), -0.3, 1.3)), z);
  };
}
Vec3 onRibs(Kit& k, const Vec3& c, double a, double off) {
  const auto out = k.flesh.hit(c, {sin(a), cos(a), 0}, 2, true);
  Vec3 p = out ? *out : c;
  const Vec3 n = k.flesh.normal(p, {}, true);
  return p.addScaledVector(n, off);
}
Spot onBack(Kit& k, const Back& b, double r, double off) {
  const Vec3 z = square(b.along, b.n), x = Vec3().crossVectors(b.n, z);
  return Spot(k, Mat4().makeBasis(x, b.n, z).setPosition(b.p.clone().addScaledVector(b.n, off)).scale(Vec3(r, r, r)), r, b.skin);
}
Spot facing(Kit& k, const Vec3& p, const Vec3& n, const Vec3& up, double r, const SkinOpt& skin) {
  const Vec3 y = n.clone().normalize(), z = square(up, y), x = Vec3().crossVectors(y, z);
  return Spot(k, Mat4().makeBasis(x, y, z).setPosition(p).scale(Vec3(r, r, r)), r, skin ? *skin : SkinAt(k.skinAt(p)));
}

// ---- small things ----------------------------------------------------------------------------------------------------------------------------

void bow(Kit& k, std::string_view channel, const Vec3& at, const Vec3& n, const Vec3& up, double size, const SkinAt& skin, const BowOptions& o) {
  const Vec3 y = square(up, n), x = Vec3().crossVectors(y, n).normalize();
  const double ends = o.ends, wide = o.wide;
  const auto own = [&](const Vec3& p) { return skin(p); };
  for (int s : {1, -1}) {
    const auto point = [&](double u, double v, double side) {
      const double a = u * 2 - 1, w = (0.17 + 0.42 * pow(v, 0.75) - 0.09 * pow(v, 6)) * wide, deep = sin(PI * min(1, v * 0.96 + 0.04)) * 0.19 * (1 - a * a * 0.7) + 0.035 * (v < 0.98 ? 1 : 0), fold = 0.045 * cos(a * 7) * (1 - v * 0.6) * v * 2;
      return at.clone().addScaledVector(x, s * size * (0.04 + v * (1 - 0.07 * a * a))).addScaledVector(y, a * w * size).addScaledVector(n, size * (0.1 + side * deep + fold));
    };
    for (int side : {1, -1}) sheet(k.sink(channel), 8, 8, [&](double u, double v, Vec3& out) { out = point(u, v, side); }, own, n.clone().multiplyScalar(side));
    if (!o.edge.empty()) for (double u : {0.02, 0.98}) k.cord(o.edge, mapped(List<double>{0.12, 0.4, 0.7, 1}, [&](double v) { return point(u, v, 0.4); }), size * 0.022, skin, {.cols = 5});
    if (ends) {
      // cut to a swallow's tail
      const auto P = [&](double u, double v, double lift) {
        const double a = u * 2 - 1, l = ends * (v - (v > 0.8 ? (1 - abs(a)) * 0.16 * (v - 0.8) * 5 : 0));
        return at.clone().addScaledVector(x, s * size * (0.07 + 0.42 * l) + a * size * (0.07 + 0.11 * v) * wide).addScaledVector(y, -size * l * 0.95).addScaledVector(n, size * (lift + 0.05 + 0.07 * sin(v * 5 + s) * v));
      };
      for (int side : {1, -1}) sheet(k.sink(channel), 8, 6, [&](double u, double v, Vec3& out) { out = P(u, v, side * 0.014); }, own, n.clone().multiplyScalar(side));
    }
  }
  const Spot s = facing(k, at.clone().addScaledVector(n, size * 0.13), n, y, size, skin);
  s.ball(o.knot.empty() ? channel : std::string_view(o.knot), {0, 0, 0}, {0.19, 0.16, 0.23}, {.rows = 7, .cols = 10, .warp = [](Vec3& p) { p.x *= 1 - 0.2 * cos(p.z * 5); }});
}
void daisy(Kit& k, std::string_view petal, std::string_view middle, const Vec3& at, const Vec3& n, double size, const SkinAt& skin, const DaisyOptions& o) {
  const Spot s = facing(k, at, n, abs(n.y) > 0.9 ? Vec3(0, 0, 1) : Vec3(0, 1, 0), size, skin);
  const int c = o.petals;
  for (int i = 0; i < c; i++) {
    const double a = (double(i) / c) * 360 + o.turn;
    s.turn({.y = a}).ball(petal, {0, 0.1 + 0.02 * (i % 2), 0.56}, {o.wide, 0.045, 0.45}, {.rows = 5, .cols = 8, .warp = [](Vec3& p) { p.x *= 0.75 + 0.35 * p.z; p.y += p.z * p.z * 0.6; }, .x = -o.cup - (i % 3) * 5});
  }
  s.ball(middle, {0, 0.12, 0}, {0.27, 0.17, 0.27}, {.rows = 5, .cols = 10});
}
void rose(Kit& k, std::string_view petal, const Vec3& at, const Vec3& n, double size, const SkinAt& skin, double turn) {
  const Spot s = facing(k, at, n, abs(n.y) > 0.9 ? Vec3(0, 0, 1) : Vec3(0, 1, 0), size, skin);
  struct Cup { double r, h, c, t; };
  for (const Cup& cup : {Cup{0.98, 0.42, 5, 0}, Cup{0.68, 0.62, 4, 40}, Cup{0.38, 0.74, 3, 10}}) {
    const double r = cup.r, h = cup.h, c = cup.c;
    const Spot w = s.turn({.y = turn + cup.t});
    const auto lobe = [c](Vec3& p, double q, int i) {
      const double l = abs(sin(q * c * 0.5));
      const int rim = i < 3 ? 1 : 0;
      p.y += rim * (l - 0.7) * 0.16;
      const double g = 1 - (1 - l) * 0.12;
      p.x *= g;
      p.z *= g;
    };
    w.lathe(petal, {{0, h * 0.34}, {r * 0.55, h * 0.4}, {r * 0.78, h * 0.62}, {r * 0.9, h - 0.02}, {r, h}, {r * 1.02, h - 0.05}}, {.cols = 13, .warp = [=](Vec3& p, double q, int i) { lobe(p, q, 5 - i); }});
    w.lathe(petal, {{r * 1.02, h - 0.05}, {r * 0.96, h * 0.6}, {r * 0.68, 0.1}, {0.1, 0}}, {.cols = 13, .warp = [=](Vec3& p, double q, int i) { lobe(p, q, 3 - i); }});
  }
  s.ball(petal, {0, 0.62, 0}, {0.16, 0.2, 0.16}, {.rows = 5, .cols = 8});
}
void leaf(Kit& k, std::string_view channel, const Vec3& at, const Vec3& dir, const Vec3& n, double len, const SkinAt& skin) {
  k.lock(at, dir, {.len = len, .wide = len * 0.24, .thick = 0.13, .droop = 0.12, .flat = Vec3().crossVectors(dir, n).normalize(), .skin = skin, .points = 7, .sink = Str(channel), .belly = 0.42});
}
void jingle(Kit& k, std::string_view channel, const Vec3& at, double r, const SkinAt& skin, std::string_view dark, const Vec3& down) {
  const Spot s = facing(k, at.clone().addScaledVector(down, r * 1.25), down.clone().negate(), {0, 0, 1}, r, skin);
  s.lathe(channel, {{0, 1}, {0.3, 0.95}, {0.62, 0.78}, {0.86, 0.5}, {0.98, 0.16}, {1.1, 0.1}, {1.13, 0}, {1.1, -0.1}, {0.98, -0.16}, {0.86, -0.5}, {0.62, -0.78}, {0.3, -0.95}, {0, -1}}, {.cols = 18});
  s.hoop(channel, [] { return V2{0.2, 1.12}; }, 0.09, {.cols = 5, .n = 10});
  // the slit under it, a hole at each end
  s.cord(dark, {{-0.62, -0.74, 0}, {-0.3, -0.945, 0}, {0, -1.0, 0}, {0.3, -0.945, 0}, {0.62, -0.74, 0}}, Girth(0.055, 0.03), {.cols = 5});
  for (double x : {-0.62, 0.62}) s.ball(dark, {x, -0.72, 0}, 0.13, {.rows = 4, .cols = 8});
}
void pompon(const Spot& s, std::string_view channel, const V3& at, double r, int n) {
  s.ball(channel, at, r * 0.82, {.rows = 7, .cols = 12});
  const Vec3 c = s.at(at);
  const double R = r * s.r;
  const Skin skin = s.skin(c);
  for (int i = 0; i < n; i++) {
    const double y = 1 - (2 * (i + 0.5)) / n, q = i * 2.39996, w = sqrt(1 - y * y);
    const Vec3 d(cos(q) * w, y, sin(q) * w);
    s.k.lock(c.clone().addScaledVector(d, R * 0.62), d.clone().add(Vec3(0.2 * sin(i * 7.1), -0.15, 0.2 * cos(i * 5.3))), {.len = R * (0.5 + 0.12 * sin(i * 3.7)), .wide = R * 0.2, .thick = 0.7, .skin = skin, .points = 4, .sink = Str(channel), .belly = 0.55});
  }
}
void furred(Kit& k, std::string_view channel, const List<Vec3>& pts, const List<Vec3>& ways, double w, const Fn<Skin(int i)>& skin) {
  const int n = int(pts.size());
  for (int i = 0; i < n; i++) for (double t : {-1.0, -0.33, 0.33, 1.0}) {
    const Vec3 &p = pts[i], &next = pts[(i + 1) % n], along = next.clone().sub(p).normalize(), side = Vec3().crossVectors(along, ways[i]);
    const Vec3 d = ways[i].clone().addScaledVector(side, t * 1.25 + 0.2 * sin(i * 5.1)).addScaledVector(along, 1.3 + 0.5 * sin(i * 3.3 + t * 4)).normalize();
    k.lock(p.clone().lerp(next, 0.4 * (t + 1)).addScaledVector(d, w * 0.42), d, {.len = w * (0.95 + 0.2 * sin(i * 2.7 + t * 2)), .wide = w * 0.33, .thick = 0.6, .droop = 0.3, .skin = skin(i), .points = 3, .sink = Str(channel), .belly = 0.4});
  }
}
List<Vec3> coil(const Vec3& a, const Vec3& b, double r, int turns, const Vec3& up) {
  const Vec3 d = b.clone().sub(a).normalize(), x = square(up, d), y = Vec3().crossVectors(d, x);
  const int n = turns * 9;
  return filled(n + 1, [&](int i) {
    const double f = double(i) / n, q = f * turns * TAU, w = r * min(1, f * 6, (1 - f) * 6);
    return Vec3(a.clone().lerp(b, f).addScaledVector(x, cos(q) * w).addScaledVector(y, sin(q) * w));
  });
}

}  // namespace fx::animals::wardrobe
