#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../kit.h"
#include "../paint.h"
#include "../ursids.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace ursids;

/** A giant panda's bones as it stands, 1 to 1.5 m: short thick legs, a barrel of a trunk, a great round head carried low. */
const QuadJoints JOINTS{
  .body = {0.42, 0}, .loin = {0.42, -0.09}, .hips = {0.405, -0.175}, .chest = {0.42, 0.09},
  .neck = {{0.43, 0.18}, {0.445, 0.225}, {0.455, 0.265}}, .head = {0.465, 0.3}, .jaw = {0.445, 0.355},
  .tail = {{0.395, -0.305}, {0.36, -0.33}, {0.32, -0.345}, {0.275, -0.36}, {0.225, -0.375}, {0.175, -0.395}, {0.125, -0.425}},
  .fore = {.x = 0.118, .foot = 0.112, .blade = {0.48, 0.125}, .shoulder = {0.33, 0.185}, .elbow = {0.215, 0.11}, .wrist = {0.078, 0.13}, .ball = {0.04, 0.174}},
  .hind = {.x = 0.112, .foot = 0.12, .hip = {0.33, -0.19}, .knee = {0.195, -0.115}, .hock = {0.055, -0.245}, .ball = {0.042, -0.142}},
  .eye = V3{0.0435, 0.521, 0.414}, .ear = List<V3>{{0.064, 0.555, 0.32}, {0.08, 0.59, 0.315}},
};
/** With the long tail of a red panda, that trails behind it. */
const QuadJoints BRUSH = [] {
  QuadJoints q = JOINTS;
  q.tail = {{0.4, -0.3}, {0.39, -0.345}, {0.365, -0.395}, {0.335, -0.445}, {0.305, -0.497}, {0.285, -0.55}, {0.275, -0.6}};
  return q;
}();

const List<Str> BOTH{"bear", "panda"};
const ChannelLook BRASS{"metal", "#d0a23f"}, HIDE{"leather", "#6b4128"};

/** The point of a band that is `i` points round it. */
const RingPoint& along(const List<RingPoint>& band, double i) { return band[toInt(round(i))]; }
/** A cane of bamboo through points: green joints with a paler ring at every knot. */
void cane(Kit& k, const List<Vec3>& pts, double r, int knots, const Skin& skin) {
  const Curve c = curve(pts);
  const int n = knots * 6;
  sweep(k.sink("cane"), filled(n + 1, [&](int i) { return c(double(i) / n); }), [&](double f) {
    const double g = mod(f * knots, 1), d = min(g, 1 - g);
    return r * (1 + 0.16 * exp(-pow(d / 0.07, 2)) - 0.04 * sin(g * PI));
  }, skin, {.cols = 10, .caps = true});
  for (int i = 1; i < knots; i++) {
    const Vec3 p = c(double(i) / knots), d = c(double(i) / knots + 0.02).sub(p).normalize();
    sweep(k.sink("knot"), {p.clone().addScaledVector(d, -r * 0.16), p, p.clone().addScaledVector(d, r * 0.16)}, r * 1.19, skin, {.cols = 10, .caps = true});
  }
}
/** A twig with long narrow leaves. */
void twig(Kit& k, const Vec3& at, const Vec3& d, double len, double r, int leaves, const Skin& skin, double seed = 0) {
  const Vec3 e = d.clone().normalize(), side = Vec3(0, 1, 0).cross(e).normalize(), tip = at.clone().addScaledVector(e, len).add({0, -len * 0.12, 0});
  const List<Vec3> pts{at, at.clone().lerp(tip, 0.5).add({0, len * 0.06, 0}), tip};
  const Curve way = curve(pts);
  k.spike("cane", pts, r, skin, {.tip = 0.4, .cols = 6, .steps = 5});
  for (int i = 0; i < leaves; i++) {
    const double f = 0.35 + (0.65 * i) / (leaves - 1), q = mod(i * 1.7 + seed, 1);
    const int s = i == leaves - 1 ? 0 : i % 2 ? 1 : -1;
    k.lock(way(f), e.clone().addScaledVector(side, 0.85 * s).add({0, 0.35 - 0.6 * q, 0}), {.len = len * (0.62 + 0.25 * q), .wide = len * 0.105, .thick = 0.13, .droop = 0.35, .skin = skin, .points = 5, .sink = i % 3 == 1 ? "young" : "leaf", .belly = 0.4});
  }
}
/** The colours of what is made of bamboo, and those that go with it. */
Rec<ChannelLook> leafy(const Rec<ChannelLook>& more) {
  Rec<ChannelLook> all{{"cane", {"plastic", "#7fa33f"}}, {"knot", {"plastic", "#c9cf86"}}, {"leaf", {"cloth", "#4f8a3a"}}, {"young", {"cloth", "#86b84a"}}};
  for (const auto& [name, look] : more) all[name] = look;
  return all;
}

// ---- what it wears ----------------------------------------------------------------------------------------------------------------------------
void bamboo(Kit& k) {
  const Anchor& a = k.need("mouth");
  const Skin s = k.on(a.bone);
  const double u = a.r, r = u * 0.24;
  const auto at = [&](double x, double y, double z = 0) { return a.at.clone().add({x * u, (y + 0.1) * u, z * u}); };
  const List<Vec3> line{at(-2.6, -0.2, 0.1), at(-1.2, 0, 0.06), at(0.4, 0.1, 0), at(2, 0.05, -0.1), at(3.9, -0.12, -0.3)};
  cane(k, line, r, 5, s);
  // the end it has bitten off: splinters round the pale pith
  const Vec3 e = line[0], d = line[0].clone().sub(line[1]).normalize();
  k.bead("pith", e.clone().addScaledVector(d, r * 0.55), {r * 0.7, r * 0.82, r * 0.82}, s, {.rows = 6, .cols = 10});
  for (int i = 0; i < 7; i++) {
    const double q = i * 0.9;
    const Vec3 o(0, cos(q), sin(q));
    k.spike("cane", {e.clone().addScaledVector(o, r * 0.72), e.clone().addScaledVector(o, r * 0.86).addScaledVector(d, r * 0.6), e.clone().addScaledVector(o, r * (0.85 + 0.2 * (i % 2))).addScaledVector(d, r * (0.95 + 0.6 * mod(i * 0.6, 1)))}, r * 0.3, s, {.cols = 5, .flat = 0.5, .steps = 3});
  }
  twig(k, at(3.8, -0.08, -0.28), {1, 0.25, -0.35}, u * 2.3, r * 0.5, 6, s);
  twig(k, at(2.85, 0.12, -0.18), {0.5, 1, 0.35}, u * 1.7, r * 0.4, 5, s, 0.4);
  twig(k, at(1.95, -0.1, -0.1), {0.7, -0.75, 0.5}, u * 1.35, r * 0.35, 4, s, 0.7);
}

void spectacles(Kit& k) {
  const double hs = headOf(k.traits), R = 0.0255 * hs, w = 0.0034 * hs;
  const auto h = k.local("Head", hs);
  const Skin s = k.on("Head");
  const Vec3 bridge = k.flesh.onto(h(0, 0.052, 0.14)).p;
  k.sides([&](int x) {
    Vec3 c = v3(h(0.0445 * x, 0.053, 0.131));
    const Vec3 n = Vec3(0.3 * x, 0.06, 1).normalize(), a = Vec3(0, 1, 0).cross(n).normalize(), b = Vec3().crossVectors(n, a);
    const auto at = [&](double q, double f = 1) { return c.clone().addScaledVector(a, cos(q) * R * f).addScaledVector(b, sin(q) * R * f); };
    // (clear of the brow and the cheek wherever they stand out)
    for (int i = 0; i < 12; i++) {
      const Vec3 p = at((i / 12.0) * PI * 2);
      const Onto q = k.flesh.onto(p);
      const double d = p.clone().sub(q.p).dot(q.n);
      if (d < w * 1.2 && q.n.dot(n) > 0.1) c.addScaledVector(n, (w * 1.2 - d) / max(0.35, q.n.dot(n)));
    }
    sweep(k.sink("frame"), filled(26, [&](int i) { return at((i / 26.0) * PI * 2); }), w, s, {.closed = true, .cols = 7, .up = n});
    // (no pane over the eye, only the light on it)
    struct Glint { double f, q0, q1, g; };
    for (const Glint& l : {Glint{0.76, 1.75, 2.95, 0.11}, Glint{0.48, 2.0, 2.7, 0.07}})
      sweep(k.sink("glass"), filled(9, [&](int i) { return at(lerp(l.q0, l.q1, i / 8.0), l.f).addScaledVector(n, w * 0.3); }), [&](double v) { return Girth(w * 0.12, R * l.g * sin(PI * (0.06 + 0.88 * v))); }, s, {.cols = 6, .caps = true, .up = n});
    const Vec3 inner = at(x > 0 ? PI * 0.93 : PI * 0.07), top = bridge.clone().add({0.004 * hs * x, 0.006 * hs, 0.003 * hs});
    k.cord("frame", {inner, inner.clone().lerp(top, 0.6).add({0, 0.003 * hs, 0}), top, top.clone().setX(-top.x * 0.2)}, w * 0.95, s, {.cols = 6});
    // the arm goes back under the ear and ends in a hook; the cord hangs from it
    const Vec3 o = at(x > 0 ? 0.08 : PI - 0.08);
    const List<Vec3> past = [&] {
      List<Vec3> out;
      for (const auto& [X, z] : {V2{0.075, 0.095}, V2{0.094, 0.062}, V2{0.1, 0.02}, V2{0.092, -0.008}}) {
        const int i = static_cast<int>(out.size());
        const Onto q = k.flesh.onto(h(X * x, 0.062 - 0.004 * i, z));
        out.push_back(q.p.clone().addScaledVector(q.n, w * (1.4 + i)));
      }
      return out;
    }();
    k.cord("frame", listOf<Vec3>(o, past), w * 0.8, s, {.cols = 6});
    k.bead("frame", o, w * 1.5, s, {.rows = 5, .cols = 7});
    tuck(k, past, 0.018 * hs);
    const Vec3 e = past[3], back = v3(h(0, 0.02, -0.05));
    List<Vec3> low;
    for (const double f : {0.35, 0.7, 1.0}) {
      const Onto q = k.flesh.onto(e.clone().lerp(back, f).add({0.05 * hs * x * sin(f * PI), -0.045 * hs * sin(f * PI * 0.8), 0}));
      low.push_back(q.p.clone().addScaledVector(q.n, 0.008 * hs));
    }
    tuck(k, low, 0.024 * hs);
    k.cord("cord", listOf<Vec3>(e, low), w * 0.8, k.skinAt, {.cols = 5});
  });
}

void strawhat(Kit& k) {
  const double hs = headOf(k.traits), e = k.b("ears"), W = 0.142 + 0.018 * e;
  const Skin s = k.on("Head");
  const Mat4 m = k.stand("hat", {.up = -0.012 * hs, .ahead = -0.02 * hs, .tilt = -7, .scale = hs});
  const auto wave = [&](Vec3& p, double a) {
    const double d = hypot(p.x, p.z), v = max(0, d - 0.066) / (W - 0.066);
    p.y += 0.008 * v * sin(a * 3 + 0.6) - 0.016 * v * v;
  };
  const auto at = [&](double a, double r, double y) {
    Vec3 p(cos(a) * r, y, sin(a) * r);
    wave(p, a);
    return p.applyMatrix4(m);
  };
  // the crown and the brim, plaited round and round
  List<V2> prof{{0, 0.066}, {0.03, 0.065}, {0.05, 0.058}, {0.058, 0.044}, {0.062, 0.02}, {0.066, 0.004}};
  for (int i = 1; i <= 7; i++) prof.push_back({lerp(0.066, W, i / 7.0), 0.003 + 0.0016 * (i % 2)});
  prof.push_back({W, -0.002});
  prof.push_back({0.066, -0.002});
  lathe(k.sink("straw"), turned(prof), m, s, {.cols = 40, .warp = wave});
  for (const double f : {0.28, 0.55, 0.8}) sweep(k.sink("edge"), filled(44, [&](int i) { return at((i / 44.0) * PI * 2, lerp(0.066, W, f), 0.0048); }), 0.0012 * hs, s, {.closed = true, .cols = 4});
  sweep(k.sink("edge"), filled(48, [&](int i) { return at((i / 48.0) * PI * 2, W, 0.001); }), 0.0034 * hs, s, {.closed = true, .cols = 6});
  for (int i = 0; i < 30; i++) {
    const double a = i * 2.39996;
    const Vec3 p = at(a, W * 0.985, 0.001), q = at(a + 0.12 * sin(i * 5), W * 1.12, -0.004 + 0.008 * sin(i * 3));
    k.lock(p, q - p, {.len = hs * (0.012 + 0.012 * mod(i * 0.618, 1)), .wide = 0.0015 * hs, .thick = 0.8, .skin = s, .points = 3, .sink = "straw"});
  }
  lathe(k.sink("band"), {{0.066, 0.004}, {0.0685, 0.0055}, {0.0655, 0.021}, {0.062, 0.0225}}, m, s, {.cols = 32, .warp = wave});
  earholes(k, "edge", 0.0042 * hs, 0.15);
  // a daisy in the ribbon
  const Vec3 c = at(0.95, 0.071, 0.016), o = at(0.95, 0.2, 0.05).sub(c).normalize(), u = Vec3(0, 1, 0).cross(o).normalize(), v = Vec3().crossVectors(o, u);
  for (int i = 0; i < 9; i++) {
    const double q = (i / 9.0) * PI * 2;
    const Vec3 way = u.clone().multiplyScalar(cos(q)).addScaledVector(v, sin(q));
    k.lock(c, way.clone().addScaledVector(o, 0.25), {.len = 0.0165 * hs, .wide = 0.0048 * hs, .thick = 0.25, .flat = o.clone().cross(way), .skin = s, .points = 3, .sink = "flower", .belly = 0.65});
  }
  k.bead("heart", c.clone().addScaledVector(o, 0.003 * hs), 0.0055 * hs, s, {.rows = 5, .cols = 8});
  chinstrap(k, "cord", 0.0065, 62);
}

void cape(Kit& k) {
  const Anchor& g = k.need("girth");
  const double r = g.r, t = r * 0.045;
  const auto skin = k.trunkAt;
  constexpr int R = 18, C = 30;
  const Sheet grid = cloth(k, "cloth", spine(k, 0.02, 0.97, 8), {.reach = [&](double f) { return r * (1.95 - 1.1 * smoothstep(0.55, 1, f) + 0.06 * cos(f * PI * 7)); }, .off = t * 0.8, .thick = t, .rows = R, .cols = C, .flare = 0.16, .hem = "hem"});
  const int L = static_cast<int>(grid[0].size()) - 1;
  // folds pressed into it, and a row of gold inside the hem
  const auto lift = [&](const Vec3& p, double d) { return p.clone().addScaledVector(k.flesh.onto(p, true).n, d); };
  struct Fold { double i0, j0, i1, j1; };
  for (const Fold& e : {Fold{15, 11, 2, 9}, Fold{15, 9, 4, 5}, Fold{14, 7, 8, 3.5}, Fold{16, 12.5, 6, 12.5}}) for (const bool m : {false, true}) {
    const auto line = filled(7, [&](int n) {
      const double f = n / 6.0, j = lerp(e.j0, e.j1, f * f), J = m ? L - j : j;
      const auto& a = grid[toInt(round(lerp(e.i0, e.i1, f)))];
      const int at = toInt(floor(J));
      return lift(a[at].clone().lerp(a[std::min(L, at + 1)], mod(J, 1)), -t * 0.1);
    });
    ribbon(k, "cloth", line, [&](double f) { return r * 0.05 * pow(sin(PI * min(0.97, f + 0.03)), 0.8); }, t * 0.55, {m ? -0.7 : 0.7, 0.7, 0}, skin);
  }
  for (const int j : {2, L - 2}) {
    List<Vec3> row;
    for (int i = 1; i < R - 1; i++) row.push_back(lift(grid[i][j], t * 0.3));
    k.cord("hem", row, t * 0.55, skin, {.cols = 5});
  }
  // the collar stands up behind the head, open in front, where the clasp holds it
  const Anchor& a = k.need("neck");
  const Vec3 at = a.at.clone().addScaledVector(a.ahead, -a.r * 0.42);
  constexpr int N = 40;
  constexpr double arc = 128;
  const auto ring = k.ring(at, a.ahead, 72);
  const auto pick = [&](double u) {
    const double f = mod((lerp(-arc, arc, u) / 360) * 72 + 72, 72);
    const int i = toInt(floor(f));
    return RingPoint{ring[i % 72].p.clone().lerp(ring[(i + 1) % 72].p, f - i), ring[i % 72].n.clone().lerp(ring[(i + 1) % 72].n, f - i).normalize()};
  };
  const auto col = [&](double u, double v, double d) {
    const RingPoint q = pick(u);
    const double w = 1 - pow(abs(u * 2 - 1), 3) * 0.7;
    return q.p.clone().addScaledVector(q.n, t * 1.5 + d + a.r * 0.34 * v * w).addScaledVector(a.ahead, a.r * w * (0.42 * v - 0.2 * (1 - v)) - d * 0.4);
  };
  const auto sk = [&](const Vec3&, double u) { return k.skinAt(pick(u).p); };
  sheet(k.sink("cloth"), 5, N, [&](double u, double v, Vec3& out) { out = col(u, v, t); }, sk, [&](const Vec3& p) { return p - at; }, false);
  sheet(k.sink("lining"), 5, N, [&](double u, double v, Vec3& out) { out = col(u, v, 0); }, sk, [&](const Vec3& p) { return at - p; }, false);
  const auto rim = filled(44, [](int i) { return i / 43.0; });
  sweep(k.sink("hem"), mapped(rim, [&](double u) { return col(u, 1, t * 0.5); }), t * 0.75, sk, {.cols = 6, .caps = true});
  List<Vec3> under;
  for (const double u : rim) for (const double v : {0.0, 0.25, 0.5}) under.push_back(col(u, v, 0));
  tuck(k, under, a.r * 0.24);
  const RingPoint mid = k.ring(at, a.ahead, 24)[12];
  const Vec3 c = mid.p.clone().addScaledVector(mid.n, t * 2.4);
  const Skin s = k.skinAt(c);
  for (const Vec3& p : {col(0, 0.5, t), col(1, 0.5, t)}) {
    const Onto q = k.flesh.onto(p.clone().lerp(c, 0.5));
    k.cord("clasp", {p, q.p.clone().addScaledVector(q.n, t * 1.8), c}, t * 0.55, k.skinAt, {.cols = 6});
    k.bead("clasp", p, a.r * 0.075, k.skinAt(p), {.rows = 6, .cols = 9});
  }
  const V3 turn{(-asin(mid.n.y) * 180) / PI, 0, 0};
  k.bead("clasp", c, {a.r * 0.17, a.r * 0.17, a.r * 0.05}, s, {.rows = 6, .cols = 16, .turn = turn});
  k.bead("jade", c.clone().addScaledVector(mid.n, a.r * 0.03), {a.r * 0.115, a.r * 0.115, a.r * 0.055}, s, {.rows = 6, .cols = 14, .turn = turn});
}

void bell(Kit& k) {
  const Anchor& a = k.need("neck");
  const double r = a.r * 0.066;
  constexpr int N = 72;
  const auto ring = k.ring(a.at, a.ahead, N);
  const RingPoint& low = ring[N / 2];
  const Skin s = k.skinAt(low.p);
  List<Vec3> under;
  for (int i = 0; i < N; i++) {
    under.push_back(ring[i].p);
    under.push_back(ring[i].p.clone().lerp(ring[(i + 1) % N].p, 0.5));
  }
  tuck(k, under, a.r * 0.2);
  for (const int w : {0, 1}) sweep(k.sink("cord"), filled(N, [&](int i) {
    const RingPoint& q = ring[i];
    const double v = (double(i) / N) * PI * 2 * 14 + w * PI;
    return q.p.clone().addScaledVector(q.n, r * (1.3 + 0.75 * cos(v))).addScaledVector(a.ahead, r * 0.75 * sin(v));
  }), r, [&](const Vec3& p) { return k.skinAt(p); }, {.closed = true, .cols = 6});
  for (const int i : {-9, 9}) {
    const RingPoint& q = ring[N / 2 + i];
    k.bead("jade", q.p.clone().addScaledVector(q.n, r * 1.3), r * 2.1, k.skinAt(q.p), {.rows = 7, .cols = 10});
    for (const int x : {-1, 1}) {
      const RingPoint& e = ring[N / 2 + i + x * 3];
      k.bead("bell", e.p.clone().addScaledVector(e.n, r * 1.3), r * 1.6, k.skinAt(e.p), {.rows = 6, .cols = 9});
    }
  }
  // the bell: two halves with a rib, a slit below, on a loop
  const double R = a.r * 0.26;
  const Vec3 c = low.p.clone().add({0, -R * 0.95, R * 0.75}).addScaledVector(low.n, r);
  const auto at = [&](double x, double y, double z) { return Vec3(x, y, z).multiplyScalar(R).add(c); };
  k.cord("cord", {low.p.clone().addScaledVector(low.n, r * 1.4), at(0, 1.35, 0), at(0, 1.02, 0)}, r * 0.9, s, {.cols = 6});
  sweep(k.sink("bell"), filled(12, [&](int i) { return at(cos((i / 6.0) * PI) * 0.2, 1.14 + sin((i / 6.0) * PI) * 0.2, 0); }), R * 0.06, s, {.closed = true, .cols = 5});
  k.bead("bell", c, R, s, {.rows = 12, .cols = 20});
  sweep(k.sink("bell"), filled(24, [&](int i) { return at(cos((i / 12.0) * PI) * 1.02, -0.05, sin((i / 12.0) * PI) * 1.02); }), Girth(R * 0.09, R * 0.075), s, {.closed = true, .cols = 6});
  k.cord("dark", filled(7, [&](int i) { const double q = ((i - 3) / 3.0) * 0.95; return at(sin(q) * 0.985, -0.42 - 0.12 * cos(q), sqrt(max(0, 1 - 0.27 - pow(sin(q), 2) * 0.72)) * 0.985); }), R * 0.06, s, {.cols = 5});
  for (const int x : {1, -1}) {
    const double q = sin(x * 0.95), z = sqrt(max(0, 1 - 0.23 - q * q * 0.72));
    k.bead("dark", at(q * 0.985, -0.49, z * 0.97), R * 0.12, s, {.rows = 6, .cols = 9});
  }
  // the tassel under it
  k.bead("jade", at(0, -1.14, 0), R * 0.2, s, {.rows = 6, .cols = 9});
  k.bead("tassel", at(0, -1.42, 0), {R * 0.17, R * 0.19, R * 0.17}, s, {.rows = 6, .cols = 9});
  for (int i = 0; i < 13; i++) {
    const double q = i * 2.4, w = 0.22 * sqrt(i / 12.0);
    k.lock(at(cos(q) * w * 0.4, -1.45, sin(q) * w * 0.4), {cos(q) * w, -1, sin(q) * w}, {.len = R * (1.05 + 0.1 * sin(i * 5)), .wide = R * 0.075, .thick = 0.9, .skin = s, .points = 3, .sink = "tassel", .belly = 0.75});
  }
  sweep(k.sink("bell"), filled(12, [&](int i) { return at(cos((i / 6.0) * PI) * 0.16, -1.54, sin((i / 6.0) * PI) * 0.16); }), R * 0.035, s, {.closed = true, .cols = 5});
}

void basket(Kit& k) {
  const Anchor& g = k.need("girth");
  const double r = g.r, t = r * 0.05;
  const Vec3 top = *k.flesh.hit(spine(k, 0.34, 0.58, 3)[1], {0, 1, 0}, 2, true);
  const Skin s = k.trunkAt(top);
  const auto at = [&](double x, double y, double z) { return Vec3(top.x + x * r, top.y + y * r, top.z + z * r); };
  const auto sq = [](double a) { return pow(pow(abs(cos(a)), 5) + pow(abs(sin(a)), 5), -1 / 5.0); };
  cloth(k, "pad", spine(k, 0.24, 0.68, 5), {.reach = r * 0.95, .off = t * 0.6, .thick = t * 1.3, .rows = 8, .cols = 18, .hang = false, .hem = "hem"});
  // the basket: square below, round at its rim, wider above, woven in and out of its stakes
  constexpr double H = 0.98;
  constexpr int W = 44;
  const auto wall = [&](double a, double v, double d = 0) {
    const double w = lerp(0.42, 0.56, v) + 0.05 * sin(v * PI) + d, q = lerp(sq(a), 1, v);
    return at(sin(a) * w * q, 0.1 + v * H, cos(a) * w * q * 1.08);
  };
  sheet(k.sink("wicker"), 14, W, [&](double u, double v, Vec3& out) {
    const int i = toInt(round(u * W)), j = toInt(round(v * 14));
    out = wall(u * PI * 2, v, mod(0.016 * ((i >> 1) + j), 2) != 0 ? 0.012 : -0.008);
  }, [&] { return s; }, [&](const Vec3& p) { return (p - at(0, 0.6, 0)).setY(0); }, true);
  sheet(k.sink("hoop"), 6, W, [&](double u, double v, Vec3& out) { out = wall(u * PI * 2, 1 - v * 0.5, -0.045); }, [&] { return s; }, [&](const Vec3& p) { return at(0, 0.6, 0) - p; }, true);
  for (const auto& [v, w] : {V2{0.02, 0.05}, V2{0.5, 0.028}, V2{0.97, 0.05}, V2{1.03, 0.034}}) sweep(k.sink("hoop"), filled(36, [&, v = v](int i) { return wall((i / 36.0) * PI * 2, v, 0.012); }), Girth(r * w, r * w * 1.1), s, {.closed = true, .cols = 7});
  for (int i = 0; i < 11; i++) k.cord("hoop", mapped(List<double>{0, 0.35, 0.7, 1}, [&](double v) { return wall((i / 11.0) * PI * 2, v, 0.018); }), r * 0.02, s, {.cols = 5});
  // what is in it
  k.bead("leaf", at(0, 0.82, 0), {r * 0.5, r * 0.14, r * 0.54}, s, {.rows = 6, .cols = 14, .warp = [](Vec3& p) { p.y += 0.25 * sin(p.x * 9) * cos(p.z * 8); }});
  struct Stalk { double x, z, dx, dz, h; };
  const List<Stalk> stalks{{-0.2, -0.22, -0.16, -0.25, 1.95}, {0.1, -0.28, 0.12, -0.4, 2.2}, {0.27, -0.08, 0.36, -0.12, 1.75}, {-0.05, -0.02, -0.03, 0.02, 1.6}};
  for (int i = 0; i < static_cast<int>(stalks.size()); i++) {
    const Stalk& e = stalks[i];
    const Vec3 foot = at(e.x, 0.7, e.z), end = at(e.x + e.dx, e.h, e.z + e.dz);
    cane(k, {foot, foot.clone().lerp(end, 0.5), end}, r * (0.062 - 0.006 * i), 4, s);
    const Vec3 d = end.clone().sub(foot).normalize();
    twig(k, end.clone().addScaledVector(d, -r * 0.02), d.clone().add({0.4 * sin(i * 2.1), 0.15, 0.4 * cos(i * 2.1)}), r * 0.5, r * 0.025, 5, s, i * 0.3);
    twig(k, foot.clone().lerp(end, 0.75), {cos(i * 2.6), 0.6, sin(i * 2.6)}, r * 0.4, r * 0.02, 4, s, i * 0.5);
  }
  for (const auto& [x, z] : {V2{0.18, 0.28}, V2{-0.18, 0.3}}) {
    k.bead("peach", at(x, 1.0, z), {r * 0.155, r * 0.15, r * 0.155}, s, {.rows = 9, .cols = 14, .warp = [](Vec3& p) {
      p.multiplyScalar(1 - 0.1 * exp(-pow(p.x / 0.16, 2)) * (p.z > 0 ? 1 : 0));
      if (p.y > 0.8) p.y -= 0.12;
    }});
    k.lock(at(x, 1.13, z), {x * 2, 0.5, 0.6}, {.len = r * 0.17, .wide = r * 0.045, .thick = 0.15, .skin = s, .sink = "leaf", .belly = 0.5});
  }
  // lashed on: two girths over its foot, one round the breast
  for (const int x : {1, -1}) for (const double z : {-0.2, 0.2}) {
    const double a = x * (PI / 2) + z * x;
    k.cord("strap", {wall(a, 0.5, 0.03), wall(a, 0.2, 0.05), at(x * 0.6, 0.0, z * 1.2), at(x * 0.78, -0.2, z * 1.25)}, Girth(r * 0.022, r * 0.05), s, {.cols = 6});
    buckle(k, "metal", {wall(a, 0.28, 0.07), {double(x), 0, 0}}, r * 0.1, {0, 1, 0}, s);
  }
  const auto b = belt(k, "strap", {0, g.at.y, top.z - r * 0.05}, {0, 0, 1}, {.wide = r * 0.17, .thick = t, .off = t * 0.5});
  const RingPoint& q = along(b, b.size() * 0.3);
  buckle(k, "metal", q, r * 0.2, {0, 1, 0}, k.trunkAt(q.p));
  const V3 N = k.j("Neck1");
  const auto f = belt(k, "strap", {0, N[1] - 0.045, N[2] - 0.085}, {0, 0.72, 1}, {.wide = r * 0.15, .thick = t, .off = t * 0.5, .limbs = true});
  const RingPoint& e = along(f, f.size() * 0.36);
  buckle(k, "metal", e, r * 0.18, {0, 1, 0}, k.skinAt(e.p));
}

List<WearDef> wardrobe() {
  return {
    {.id = "panda-bamboo", .label = "Bamboo cane", .about = "A cane of bamboo between the teeth, bitten off at one end, in leaf at the other.", .slot = "face",
     .channels = leafy({{"pith", {"plastic", "#eee8bf"}}}), .for_ = BOTH, .build = bamboo},
    {.id = "panda-spectacles", .label = "Reading glasses", .about = "Round brass spectacles on the bridge of the nose, on a cord round the neck of a scholar.", .slot = "face",
     .channels = {{"frame", BRASS}, {"glass", {"plastic", "#f2fafd"}}, {"cord", {"braid", "#a8322f"}}}, .for_ = BOTH, .build = spectacles},
    {.id = "panda-strawhat", .label = "Straw hat", .about = "A wide plaited hat with a frayed brim and a ribbon; the ears come up through it.", .slot = "head",
     .channels = {{"straw", {"straw", "#dcb765"}}, {"edge", {"straw", "#b98f42"}}, {"band", {"cloth", "#b43a34"}}, {"flower", {"cloth", "#f4ecd8"}}, {"heart", {"cloth", "#e9ab2c"}}, {"cord", {"braid", "#8a3a30"}}}, .for_ = BOTH, .build = strawhat},
    {.id = "panda-cape", .label = "Wanderer's cape", .about = "A wide cape from the shoulders over the rump, with a high collar, a gold hem and a jade clasp.", .slot = "body",
     .channels = {{"cloth", {"cloth", "#a62f2b"}}, {"lining", {"cloth", "#e0b04a"}}, {"hem", {"cloth", "#e0b04a"}}, {"clasp", BRASS}, {"jade", {"glass", "#3f9a72"}}}, .for_ = BOTH, .build = cape},
    {.id = "panda-bell", .label = "Bell and tassel", .about = "A twisted red cord with a big round bell and a silk tassel, for luck.", .slot = "neck",
     .channels = {{"cord", {"braid", "#c0302b"}}, {"bell", BRASS}, {"dark", {"rubber", "#2b1f18"}}, {"jade", {"glass", "#3f9a72"}}, {"tassel", {"knit", "#c0302b"}}}, .for_ = BOTH, .build = bell},
    {.id = "panda-basket", .label = "Bamboo basket", .about = "A plaited carrying basket, lashed on the back, full of canes, leaves and two peaches.", .slot = "back",
     .channels = leafy({{"wicker", {"braid", "#c79a55"}}, {"hoop", {"straw", "#8d5f2f"}}, {"pad", {"cloth", "#3f5f7d"}}, {"hem", {"cloth", "#e6d3a4"}}, {"strap", HIDE}, {"metal", BRASS}, {"peach", {"skin", "#ef9a62"}}}), .for_ = BOTH, .build = basket},
  };
}

// ---- the animal ------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) { return t.options["tail"] == "brush" ? ursidSkeleton(BRUSH, t, 1.5 * t.body["tail"]) : ursidSkeleton(JOINTS, t, 0.42 * t.body["tail"]); }

void flesh(Kit& k) {
  const bool brush = k.opt("tail") == "brush";
  const List<Str>& names = k.skel.roles.tail;
  const auto at = mapped(names, [&](const Str& n) { return k.j(n); });
  const V3 end = at.back(), root = at[0];
  const double fur = k.b("fur");
  ursidFlesh(k, [&](Flesh& f) {
    const auto bones = listOf<Str>("Hips", names);
    if (brush) f.limb("tail", 0.03, [&] {
      List<TubeKey> keys{{.p = {0, root[1] + 0.01, root[2] + 0.05}, .r = 0.04}};
      for (int i = 0; i < static_cast<int>(at.size()); i++) keys.push_back({.p = at[i], .r = (0.04 + 0.036 * sin((PI * (i + 0.6)) / at.size())) * (0.75 + 0.25 * fur)});
      keys.push_back({.p = {0, end[1] - 0.005, end[2] - 0.075 * k.b("tail")}, .r = 0.03});
      f.tube({.part = "tail", .bones = bones, .keys = keys, .k = 0.02});
    });
    else f.tube({.part = "tail", .bones = bones, .keys = {{.p = {0, root[1] - 0.005, root[2] + 0.02}, .r = 0.045}, {.p = root, .r = 0.042}, {.p = end, .r = 0.03}}, .k = 0.03});
  });
  const double hs = headOf(k.traits), e = k.b("ears");
  const auto h = k.local("Head", hs);
  if (k.opt("ears") == "round") roundEar(k, h(0.074 + 0.006 * e, 0.1 + 0.012 * e, 0.012), 0.033 * e * hs, 20, 0.5);
  else k.flesh.both([&] {
    Flesh& f = k.flesh;
    const V3 a = h(0.066, 0.075, 0.012), b = h(0.084 + 0.012 * e, 0.085 + 0.03 * e, 0.01), t = h(0.094 + 0.02 * e, 0.085 + 0.058 * e, 0.014);
    f.tube({.part = "ear", .bones = {"LeftEar"}, .keys = {{.p = a, .r = {0.034 * e * hs, 0.02 * hs}}, {.p = b, .r = {0.03 * e * hs, 0.0145 * hs}}, {.p = t, .r = {0.0165 * e * hs, 0.008 * hs}}}, .k = 0.014, .side = {1, -0.35, -0.3}});
    f.dig({.cut = "ear", .k = 0.005, .keys = {{.p = {a[0] + 0.012 * hs, a[1] + 0.012 * hs, a[2] + 0.017 * hs}, .r = {0.018 * e * hs, 0.012 * hs}}, {.p = {b[0] + 0.004 * hs, b[1], b[2] + 0.0145 * hs}, .r = {0.018 * e * hs, 0.011 * hs}}, {.p = {t[0], t[1] - 0.012 * hs, t[2] + 0.01 * hs}, .r = {0.004 * hs, 0.005 * hs}}}, .side = {1, -0.35, -0.3}});
  });
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Places& at = places(JOINTS, t);
  const auto& h = at.h;
  const double hs = at.hs;
  const Str& pat = t.pattern;
  const bool leg = p.part == "foreleg" || p.part == "hindleg", foot = p.part == "paw", ear = p.part == "ear", head = p.part == "head" || p.part == "cheek" || p.part == "muzzle" || ear;
  const double n = cloud(p.x, p.y, p.z, 0.06, t.seed) - 0.5, x = abs(p.x);
  p.set(c["coat"]);
  if (pat == "plain") {
    if (!head) p.mix(c["dark"], 0.7 * edge(-p.round + 60 * n, 46, 14));
    p.mix(c["light"], 0.8 * edge(p.round + 80 * n, 40, 14));
    if (ear) p.mix(c["dark"], 0.6);
  } else if (pat == "panda") {
    if (!head && !leg && !foot) p.mix(c["light"], 0.5 * edge(p.round + 80 * n, 50, 14));
    // the black vest: up the forelegs, over the shoulders, across the breast
    const V3 arm = at.j("LeftUpperArm"), chest = at.j("Chest");
    const double sy = arm[1], sz = arm[2], cy = chest[1], cz = chest[2], up = min(1, max(0, (p.y - sy) / (cy + 0.09 - sy))), mid = sz - 0.03 + (cz + 0.055 - sz + 0.03) * up;
    const double wide = 0.105 - 0.045 * up + (p.z < mid ? 0.05 * edge(sy + 0.05 - p.y, 0.05, 0.045) : 0);  // (wider low behind the foreleg: that skin goes up with a raised arm)
    const double py = p.on == "lock" ? p.y - 0.045 : p.y, vest = 1 - edge(abs(p.z - mid) + 0.07 * n, wide, 0.008), breast = py < cy - 0.03 && p.z > mid ? 1 - edge(py + 0.06 * n, cy - 0.055, 0.008) : 0;
    if (p.part == "foreleg" || foot) p.set(c["dark"]);
    else if (p.part == "hindleg") p.mix(c["dark"], 1 - edge(p.y + 0.05 * n, at.j("LeftThigh")[1] - 0.055, 0.008));
    else if (!head) p.mix(c["dark"], max(vest, breast));
    if (ear) p.set(c["dark"]);
    if (head && !ear) {
      // the patches hang from the inner corner of the eye out and down
      const V3 e = h(0.0435, 0.056, 0.112);
      const double u = (x - e[0]) / hs, v = (p.y - e[1]) / hs, a = 0.85, r = u * cos(a) - v * sin(a), q = u * sin(a) + v * cos(a), d = hypot((r - 0.0095) / 0.034, q / (0.0225 + 0.18 * max(-0.02, min(0.03, r))));
      if (p.on == "lid") p.set(c["dark"]);
      else if (p.z > h(0, 0, 0.055)[2]) p.mix(c["dark"], 1 - edge(d + 0.35 * n, 1, 0.12));
    }
  } else {
    // a red panda: russet over black, a white mask with a russet tear, a ringed tail
    if (!head) p.mix(c["light"], 0.45 * edge(p.round + 80 * n, 40, 16)).mix(c["dark"], edge(-p.round + 40 * n, 24, 10));
    if (leg) p.set(c["coat"]).mix(c["dark"], edge(p.s + 0.4 * n, 0.3, 0.06));
    if (foot) p.set(c["dark"]);
    if (p.part == "tail") {
      const bool pale = mod(floor(p.s * 11 + 0.5 * n), 2) != 0;
      p.set(pale ? c["mark"] : c["coat"]).mix(c["light"], pale ? 0.45 : 0);
      if (p.s > 0.92) p.set(c["dark"]);
    }
    if (ear) p.set(c["mark"]).mix(c["coat"], edge(p.y, h(0, 0.1, 0)[1], 0.01) * edge(-p.nz, 0.1, 0.1));
    if (head && !ear) {
      const V3 e = h(0.0435, 0.056, 0.112), m = h(0, -0.004, 0.13);
      const double eye = hypot(x - e[0], p.y - e[1]) / hs, snout = hypot(p.x - m[0], (p.y - m[1]) * 1.1, (p.z - m[2]) * 0.8) / hs;
      const double browy = hypot(x - h(0.05, 0, 0)[0], (p.y - h(0, 0.092, 0)[1]) * 1.5) / hs, cheek = hypot(x - h(0.09, 0, 0)[0], p.y - h(0, 0.018, 0)[1]) / hs, tear = p.from({h(0.0435, 0.05, 0.112), h(0.056, 0.01, 0.1), h(0.05, -0.04, 0.07)}, true) / hs;
      p.mix(c["mark"], 1 - edge(snout + 0.06 * n, 0.066, 0.008)).mix(c["mark"], (1 - edge(browy + 0.08 * n, 0.029, 0.006)) * edge(p.nz, 0.1, 0.1)).mix(c["mark"], (1 - edge(cheek + 0.08 * n, 0.047, 0.008)));
      p.mix(c["coat"], 1 - edge(eye, 0.0185, 0.005)).mix(c["coat"], (1 - edge(tear + 0.05 * n, 0.0125, 0.005))).mix(c["dark"], 0.9 * edge(-p.ny, 0.72, 0.1) * (p.part == "muzzle" ? 0 : 1));
    }
  }
  if ((p.part == "muzzle" || p.part == "cheek") && p.on.empty()) p.mix(c["mouth"], lips(p, h, t.body["muzzle"], hs));
  if (p.on == "lock") p.tone(0.92 + 0.16 * noise(p.x, p.y, p.z, 0.012, 5));
}

void parts(Kit& k) {
  ursidParts(k);
  if (k.opt("tail") == "brush") k.shag([](const ShagAt& q) { return q.part == "tail" && q.s > 0.08 ? 0.9 : 0.0; }, {.len = 0.038 * k.b("fur"), .wide = 0.016, .thick = 0.3, .points = 4, .gap = 0.028, .rise = 0.16, .seed = 6});
}

/** (A panda sits like a person at once.) */
OwnClips clips() {
  OwnClips all = URSID_CLIPS();
  for (const char* name : {"SneakFast", "SitUpright", "Rear", "Hibernate"}) all[name] = {};
  all["Wave"]->into = "Sit";
  return all.take(sitting(64)).take(BAMBOO());
}

SpeciesDef panda() {
  Rec<SliderDef> sliders = URSID_SLIDERS();
  sliders["tail"] = {"Tail", 0.5, 1.4};
  return {
    .id = "panda",
    .label = "Panda",
    .about = "Round, black and white, and busy with its bamboo.",
    .group = "forest",
    .plan = "quadruped",
    .scale = 1.5,
    .sliders = sliders,
    .options = {{"ears", {"Ears", {"round", "pointed"}}}, {"tail", {"Tail", {"stump", "brush"}}}},
    .patterns = {"panda", "red", "plain"},
    .colors = {{"coat", "#f3eee2"}, {"dark", "#262226"}, {"light", "#fbf8f0"}, {"mark", "#fbf8f0"}, {"muzzle", "#f3eee2"}, {"eyes", "#6b3b1c"}, {"nose", "#1b1718"}, {"ear", "#141113"}, {"mouth", "#40201f"}},
    .breeds = {
      {"giant", {.label = "Giant panda", .about = "Black and white and as round as they come.", .body = {{"cheeks", 1.5}, {"muzzle", 0.62}, {"brow", 1.15}, {"hump", 0.25}, {"ears", 1.2}, {"belly", 1.6}, {"claws", 0.55}, {"head", 1.12}, {"bulk", 1.05}}}},
      {"qinling", {.label = "Qinling panda", .about = "The rare brown one: smaller, with a rounder head.", .size = 0.9, .body = {{"cheeks", 1.7}, {"muzzle", 0.5}, {"brow", 1.5}, {"hump", 0.1}, {"ears", 1.05}, {"belly", 1.8}, {"claws", 0.5}, {"head", 1.18}, {"legs", 0.88}}, .colors = {{"coat", "#ecdcc0"}, {"dark", "#7a5236"}, {"light", "#f6ecd8"}, {"mark", "#f6ecd8"}, {"muzzle", "#ecdcc0"}, {"ear", "#4b2f20"}}}},
      {"elder", {.label = "Elder panda", .about = "The big ancestor, lean and long in the leg.", .size = 1.18, .body = {{"cheeks", 1.15}, {"muzzle", 0.95}, {"brow", 0.6}, {"hump", 0.9}, {"ears", 0.95}, {"belly", 0.5}, {"claws", 1.1}, {"head", 0.98}, {"legs", 1.15}, {"trunk", 1.12}, {"bulk", 1.08}, {"fur", 1.4}}, .colors = {{"coat", "#e2d9c6"}, {"dark", "#2c2523"}}}},
      {"snow", {.label = "Snow panda", .about = "White from ear to toe, with red eyes.", .size = 0.95, .body = {{"cheeks", 1.4}, {"muzzle", 0.7}, {"brow", 1}, {"hump", 0.2}, {"ears", 1.35}, {"belly", 1}, {"claws", 0.6}, {"head", 1.08}, {"fur", 1.5}, {"neck", 0.8}}, .pattern = "plain", .colors = {{"coat", "#f7f3ea"}, {"dark", "#e3d8c4"}, {"light", "#ffffff"}, {"mark", "#ffffff"}, {"muzzle", "#f7efe4"}, {"eyes", "#c0504a"}, {"nose", "#c98a86"}, {"ear", "#d9a9a0"}}}},
      {"cub", {.label = "Panda cub", .about = "A ball with ears that rolls more than it walks.", .size = 0.42, .body = {{"cheeks", 1.35}, {"muzzle", 0.5}, {"brow", 1.4}, {"hump", 0}, {"ears", 1.35}, {"belly", 2}, {"claws", 0.3}, {"head", 1.5}, {"legs", 0.7}, {"trunk", 0.8}, {"neck", 0.65}, {"paws", 1.1}, {"fur", 0.9}}}},
      {"red", {.label = "Red panda", .about = "The other panda: small and russet, with a white face and a long ringed tail.", .size = 0.42, .body = {{"cheeks", 1.2}, {"muzzle", 0.48}, {"brow", 1}, {"hump", 0}, {"ears", 1.3}, {"belly", 0.6}, {"claws", 0.6}, {"head", 1.22}, {"legs", 0.78}, {"trunk", 1.1}, {"bulk", 0.82}, {"neck", 0.75}, {"paws", 0.9}, {"fur", 1.1}, {"tail", 1.1}}, .options = {{"ears", "pointed"}, {"tail", "brush"}}, .pattern = "red", .colors = {{"coat", "#b4502a"}, {"dark", "#2a1a17"}, {"light", "#d98848"}, {"mark", "#f8ecd8"}, {"muzzle", "#f8ecd8"}, {"eyes", "#4a2a18"}, {"ear", "#5b2f22"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = 9,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.05, .gap = 0.0105, .much = 0.3, .dark = 0.26, .light = 0.15},
    .parts = parts,
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > k.j("Head")[1] - 0.1 ? 2.4 : 1.0; },
    .manner = {.neck = -3, .head = 0, .tail = 0, .tailRun = 0, .wag = 3, .wagRate = 0.4, .graze = 50},
    .gaits = URSID_GAITS(),
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_panda() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::panda());
}
}  // namespace fx
