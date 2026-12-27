#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../clips/fight.h"
#include "../clips/quadruped.h"
#include "../kit.h"
#include "../paint.h"
#include "../ursids.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace ursids;

/** A brown bear's bones as it stands, 1 to 1.9 m: 1.1 m at the hump, its heels on the ground and its head no higher than its shoulders. */
const QuadJoints JOINTS{
  .body = {0.45, 0}, .loin = {0.445, -0.11}, .hips = {0.43, -0.215}, .chest = {0.445, 0.11},
  .neck = {{0.45, 0.225}, {0.462, 0.285}, {0.47, 0.34}}, .head = {0.475, 0.385}, .jaw = {0.455, 0.44},
  .tail = {{0.44, -0.355}, {0.415, -0.378}, {0.39, -0.39}},
  .fore = {.x = 0.105, .foot = 0.098, .blade = {0.51, 0.15}, .shoulder = {0.355, 0.225}, .elbow = {0.235, 0.135}, .wrist = {0.08, 0.155}, .ball = {0.04, 0.202}},
  .hind = {.x = 0.1, .foot = 0.108, .hip = {0.365, -0.23}, .knee = {0.215, -0.15}, .hock = {0.055, -0.295}, .ball = {0.042, -0.185}},
  .eye = V3{0.0435, 0.531, 0.499}, .ear = List<V3>{{0.06, 0.565, 0.405}, {0.075, 0.6, 0.4}},
};

const List<Str> BOTH{"bear", "panda"};
const ChannelLook STEEL{"metal", "#9aa3ab"}, BRASS{"metal", "#c9a252"}, HIDE{"leather", "#6b4128"};

/** The point of a band that is `i` points round it. */
const RingPoint& along(const List<RingPoint>& band, double i) { return band[toInt(round(i))]; }
/** Fringe at the end of a ribbon: threads side by side, `dir` the way they hang. */
void fringe(Kit& k, const Str& sink, const Vec3& at, const Vec3& across, const Vec3& dir, double wide, double len, int n, const Skin& skin) {
  for (int i = 0; i < n; i++) k.lock(at.clone().addScaledVector(across, ((i + 0.5) / n - 0.5) * wide), dir.clone().addScaledVector(across, 0.12 * sin(i * 2.4)), {.len = len * (0.85 + 0.3 * mod(i * 0.37, 1)), .wide = (wide / n) * 0.52, .thick = 0.6, .skin = skin, .sink = sink, .belly = 0.65});
}

// ---- what it wears ----------------------------------------------------------------------------------------------------------------------------
void honeypot(Kit& k) {
  const Anchor& a = k.need("neck");
  const double w = a.r * 0.2, t = a.r * 0.07;
  const auto out = belt(k, "strap", a.at, a.ahead, {.wide = w, .thick = t, .skin = k.skinAt});
  const int n = static_cast<int>(out.size());
  const RingPoint &low = along(out, n / 2.0), &side = along(out, n * 0.3);
  const double R = a.r * 0.43;
  const Skin s = k.skinAt(low.p);
  const Vec3 f(0, 0, 1);
  buckle(k, "metal", side, w * 1.1, Vec3().crossVectors(a.ahead, side.n));
  const Vec3 c = low.p.clone().add({0, -R * 0.62, R * 0.72});
  const Mat4 m = Mat4().makeScale(R, R, R).setPosition(c);
  const auto at = [&](double x, double y, double z) { return Vec3(x, y, z).multiplyScalar(R).add(c); };
  lathe(k.sink("clay"), {{0, -0.98}, {0.5, -0.98}, {0.62, -0.9}, {0.9, -0.52}, {1.01, -0.08}, {0.95, 0.3}, {0.74, 0.6}, {0.66, 0.7}, {0.68, 0.76}, {0.78, 0.8}, {0.8, 0.89}, {0.74, 0.94}, {0.64, 0.92}, {0.6, 0.8}}, m, s, {.cols = 24});
  lathe(k.sink("band"), turned({{0.985, 0.02}, {1.035, 0}, {1.02, -0.3}, {0.955, -0.33}}), m, s, {.cols = 24, .warp = [](Vec3& p, double q) { p.y += 0.035 * sin(q * 6); }});
  // the honey stands to the rim and has run over it in three places
  k.bead("honey", at(0, 0.86, 0), {R * 0.66, R * 0.13, R * 0.66}, s, {.rows = 6, .cols = 20});
  for (const auto& [q, l] : {V2{0.25, 0.62}, V2{1.05, 0.95}, V2{-0.75, 0.45}}) {
    const double x = sin(q), z = cos(q);
    k.cord("honey", {at(x * 0.6, 0.93, z * 0.6), at(x * 0.81, 0.93, z * 0.81), at(x * 0.8, 0.74, z * 0.8), at(x * lerp(0.8, 1.04, l), 0.74 - l * 0.6, z * lerp(0.8, 1.04, l))}, Girth(R * 0.055, R * 0.1), s, {.cols = 7});
    k.bead("honey", at(x * lerp(0.82, 1.05, l), 0.7 - l * 0.6, z * lerp(0.82, 1.05, l)), {R * 0.11, R * 0.14, R * 0.09}, s, {.rows = 6, .cols = 8});
  }
  // the dipper: a stick with a grooved head
  const Vec3 d = Vec3(-0.5, 1, 0.1).normalize(), foot = at(0.12, 0.7, 0), far = foot.clone().addScaledVector(d, R * 1.35);
  k.cord("wood", {foot, foot.clone().lerp(far, 0.5), far}, R * 0.055, s, {.cols = 7});
  k.bead("wood", far, R * 0.095, s, {.rows = 5, .cols = 8});
  // two lugs, and the thongs they hang from
  for (const int x : {1, -1}) {
    const RingPoint& e = out[toInt(round(n / 2.0)) + toInt(round(n * 0.1)) * -x];
    const Vec3 l = at(x * 0.72, 0.55, 0);
    k.cord("clay", {at(x * 0.68, 0.7, 0), at(x * 1.04, 0.66, 0), at(x * 1.05, 0.42, 0), at(x * 0.86, 0.36, 0)}, R * 0.08, s, {.cols = 7});
    k.cord("strap", {e.p.clone().addScaledVector(e.n, t * 0.3), e.p.clone().lerp(at(x * 1.0, 0.62, 0), 0.5).addScaledVector(f, R * 0.12), at(x * 0.98, 0.56, 0.02), l}, R * 0.055, s, {.cols = 6});
    k.bead("strap", e.p, {w * 0.42, w * 0.42, t * 1.4}, k.skinAt(e.p), {.rows = 5, .cols = 8});
  }
  // the bee on the shoulder of the pot
  const Vec3 b = at(0.56, 0.66, 0.56);
  k.bead("bee", b, {R * 0.12, R * 0.12, R * 0.17}, s, {.rows = 7, .cols = 10, .turn = {-20, 60, 0}});
  for (const double v : {-0.06, 0.05}) k.bead("stripe", b.clone().add({v * R * 0.87, -v * R * 0.2, v * R * 0.5}), {R * 0.126, R * 0.126, R * 0.026}, s, {.rows = 5, .cols = 10, .turn = {-20, 60, 0}});
  k.bead("stripe", b.clone().add({R * 0.15, R * 0.05, R * 0.08}), R * 0.08, s, {.rows = 5, .cols = 8});
  for (const int x : {1, -1}) k.lock(b.clone().add({0, R * 0.08, 0}), {-0.5, 1, x * 0.7}, {.len = R * 0.27, .wide = R * 0.08, .thick = 0.15, .skin = s, .sink = "wing", .belly = 0.65});
}

void ruff(Kit& k) {
  const Anchor& a = k.need("neck");
  const double t = a.r * 0.08;
  const auto band = belt(k, "band", a.at.clone().addScaledVector(a.ahead, a.r * 0.06), a.ahead, {.wide = a.r * 0.3, .thick = t, .round = true, .skin = k.skinAt});
  const int N = k.n(108), P = 18;
  const auto ring = k.ring(a.at, a.ahead, 36);
  const auto skins = mapped(ring, [&](const RingPoint& q) { return k.skinAt(q.p); });
  const auto pick = [&](double u) {
    const double f = mod(u, 1) * 36;
    const int i = toInt(floor(f));
    return RingPoint{ring[i % 36].p.clone().lerp(ring[(i + 1) % 36].p, f - i), ring[i % 36].n.clone().lerp(ring[(i + 1) % 36].n, f - i).normalize()};
  };
  const auto skin = [&](double u) { return skins[toInt(round(mod(u, 1) * 36)) % 36]; };
  struct Layer { const char* sink; double w, lean, turn, lift; };
  for (const Layer& l : {Layer{"ruff", 0.62, -0.1, 0, 0}, Layer{"frill", 0.44, 0.2, 0.5, 0.03}}) {
    const auto at = [&](double u, double v) {
      const RingPoint q = pick(u);
      return q.p.clone().addScaledVector(q.n, t * 0.4 + v * a.r * l.w).addScaledVector(a.ahead, a.r * (l.lift + l.lean * v + sin((u * P + l.turn) * PI * 2) * (0.03 + 0.09 * v)));
    };
    const auto edge = filled(N, [&](int i) { return at(double(i) / N, 1); });
    sheet(k.sink(l.sink), 4, N, [&](double u, double v, Vec3& out) { out = at(u, v); }, [&](const Vec3&, double u) { return skin(u); }, a.ahead, true);
    sweep(k.sink("hem"), edge, a.r * 0.022, [&](const Vec3&, double f) { return skin(f); }, {.closed = true, .cols = 5});
    if (Str(l.sink) == "ruff") {
      List<Vec3> pts;
      for (int i = 0; i < N; i++) for (const double v : {0.1, 0.35, 0.6}) pts.push_back(at(double(i) / N, v));
      tuck(k, pts, a.r * 0.22);
    }
  }
  const int n = static_cast<int>(band.size());
  for (int i = -3; i <= 3; i++) {
    const RingPoint& q = along(band, n / 2.0 + i * n * 0.085);
    const Skin s = k.skinAt(q.p);
    const Vec3 c = q.p.clone().addScaledVector(q.n, a.r * 0.07);
    k.bead("bell", c, a.r * 0.105, s, {.rows = 7, .cols = 10});
    k.cord("bell", {c.clone().addScaledVector(q.n, a.r * 0.06).addScaledVector(a.ahead, -a.r * 0.09), c.clone().addScaledVector(q.n, a.r * 0.115), c.clone().addScaledVector(q.n, a.r * 0.06).addScaledVector(a.ahead, a.r * 0.09)}, a.r * 0.014, s, {.cols = 5});
  }
}

void tophat(Kit& k) {
  const double hs = headOf(k.traits);
  const Skin s = k.on("Head");
  const Mat4 m = k.stand("hat", {.up = 0.001 * hs, .ahead = 0.004 * hs, .scale = hs}).multiply(Mat4().makeRotationZ(-0.2));
  const auto at = [&](double x, double y, double z) { return Vec3(x, y, z).applyMatrix4(m); };
  lathe(k.sink("felt"), {{0, -0.004}, {0.044, -0.006}, {0.06, 0.0005}, {0.0655, 0.0065}, {0.0645, 0.0095}, {0.058, 0.0055}, {0.044, 0.003}, {0.0405, 0.006}, {0.0385, 0.03}, {0.041, 0.06}, {0.0455, 0.077}, {0.0445, 0.081}, {0.03, 0.0785}, {0, 0.0775}}, m, s, {.cols = 26, .warp = [](Vec3& p) { p.y += 9 * p.x * p.x * (hypot(p.x, p.z) > 0.046 && p.y < 0.02 ? 0.45 : 0); }});
  lathe(k.sink("band"), {{0.0398, 0.004}, {0.0425, 0.0055}, {0.0412, 0.022}, {0.0385, 0.0235}}, m, s, {.cols = 26});
  // a bow of the ribbon, and the feather behind it
  const Vec3 b = at(0.041, 0.014, 0.012), o = at(1.041, 0.014, 0.312).sub(b).normalize();
  for (const int y : {1, -1}) k.lock(b.clone().addScaledVector(o, 0.002 * hs), {0.1, 0.35 * y + 0.1, 0.7 * y}, {.len = 0.026 * hs, .wide = 0.0085 * hs, .thick = 0.4, .skin = s, .sink = "band", .belly = 0.7});
  k.bead("metal", b.clone().addScaledVector(o, 0.004 * hs), 0.0055 * hs, s, {.rows = 5, .cols = 8});
  const List<Vec3> q{at(0.04, 0.012, -0.004), at(0.054, 0.05, -0.014), at(0.056, 0.085, -0.03), at(0.046, 0.108, -0.056)};
  k.spike("quill", q, 0.0024 * hs, s, {.cols = 5, .steps = 7});
  const Curve way = curve(q);
  for (int i = 0; i < 13; i++) for (const int x : {1, -1}) {
    const double f = 0.18 + i * 0.066;
    const Vec3 c = way(f), d = way(min(1, f + 0.05)).sub(way(max(0, f - 0.05))).normalize();
    k.lock(c, d.clone().multiplyScalar(0.75).add({0.1 * x, 0, 0.75 * x}), {.len = 0.034 * hs * (1 - 0.45 * f), .wide = 0.0055 * hs, .thick = 0.3, .skin = s, .points = 3, .sink = "feather", .belly = 0.5});
  }
  chinstrap(k, "elastic", 0.007, 46);
}

void scarf(Kit& k) {
  const Anchor& a = k.need("neck");
  const double t = a.r * 0.09;
  const auto out = belt(k, "cloth", a.at, a.ahead, {.wide = a.r * 0.36, .thick = t, .round = true, .skin = k.skinAt});
  const int n = static_cast<int>(out.size()), rows = 8, half = toInt(round(n * 0.27));
  Sheet grid;
  // a second fold of the roll, laid a little askew
  belt(k, "cloth", a.at.clone().addScaledVector(a.ahead, -a.r * 0.17), a.ahead.clone().add({0.05, 0.05, 0}), {.wide = a.r * 0.24, .thick = t * 1.25, .round = true, .skin = k.skinAt});
  // the corner lies over the shoulders, narrower row by row
  for (int i = 0; i <= rows; i++) {
    const double f = double(i) / rows;
    List<Vec3> row;
    for (int j = -7; j <= 7; j++) {
      const double e = (j / 7.0) * half * (1 - f);
      const int i0 = ((toInt(floor(e)) % n) + n) % n;
      Vec3 c = out[i0].p.clone().lerp(out[(i0 + 1) % n].p, e - floor(e));
      const Onto q = k.flesh.onto(c.addScaledVector(a.ahead, -a.r * (0.2 + f * 1.55)), true);
      row.push_back(q.p.clone().addScaledVector(q.n, t * (0.75 + 0.35 * cos((j / 7.0) * PI * 3) * (1 - f))));
    }
    grid.push_back(row);
  }
  List<Vec3> flat;
  for (const auto& row : grid) flat.insert(flat.end(), row.begin(), row.end());
  tuck(k, flat, a.r * 0.24);
  for (int i = 0; i < rows; i++) for (int j = 0; j < 14; j++) quad(k, "cloth", {grid[i][j], grid[i][j + 1], grid[i + 1][j + 1], grid[i + 1][j]});
  for (const auto& [d, r] : {std::pair{0, 0.035}, std::pair{1, 0.02}}) for (const int j : {d, 14 - d}) {
    List<Vec3> edge;
    for (int i = 0; i < rows - d; i++) edge.push_back(grid[i][j]);
    edge.push_back(grid[rows - d][7]);
    k.cord(d ? "hem" : "cloth", edge, a.r * r, k.skinAt, {.cols = 5});
  }
  // the slide at the throat and the two ends under it
  const RingPoint& low = along(out, n / 2.0);
  const Skin s = k.skinAt(low.p);
  const Vec3 c = low.p.clone().addScaledVector(low.n, t * 0.3), down = Vec3(0, -1, 0).addScaledVector(a.ahead, 0.1);
  for (const int x : {1, -1}) {
    const auto p = hang(k, c.clone().add({x * a.r * 0.04, -a.r * 0.12, 0}), down.clone().add({x * 0.42, 0, 0}), a.r * 0.85, t * 0.9, 4);
    ribbon(k, "cloth", p, [&](double f) { return a.r * (0.09 + 0.13 * sin(min(1, f * 1.5) * 1.5) - 0.17 * max(0, f - 0.62)); }, t * 0.45, low.n, s);
    ribbon(k, "hem", {p[3].clone().addScaledVector(low.n, t * 0.32).add({-x * a.r * 0.02, 0, 0}), p[3].clone().lerp(p[4], 0.35).addScaledVector(low.n, t * 0.3)}, a.r * 0.16, t * 0.3, low.n, s);
  }
  k.bead("slide", c, {a.r * 0.17, a.r * 0.14, a.r * 0.15}, s, {.rows = 8, .cols = 12, .warp = [](Vec3& p) { p.y = max(-0.72, min(0.72, p.y)); }});
  for (const int y : {1, -1}) sweep(k.sink("slide"), filled(14, [&](int i) { return c.clone().add({cos(i / 14.0 * PI * 2) * a.r * 0.145, y * a.r * 0.095, sin(i / 14.0 * PI * 2) * a.r * 0.128}); }), a.r * 0.022, s, {.closed = true, .cols = 5});
  // an acorn on it, pressed in brass
  const Vec3 q = c.clone().add({0, 0, a.r * 0.15});
  k.bead("metal", q.clone().add({0, -a.r * 0.02, 0}), {a.r * 0.05, a.r * 0.065, a.r * 0.03}, s, {.rows = 6, .cols = 8});
  k.bead("metal", q.clone().add({0, a.r * 0.035, 0}), {a.r * 0.066, a.r * 0.03, a.r * 0.04}, s, {.rows = 5, .cols = 8});
}

/** Nine places of a piece, `far` out to its sides, for the fur under it. */
List<Vec3> places9(const Patch& at, double far) {
  List<Vec3> out;
  for (const double u : {-far, 0.0, far}) for (const double v : {-far, 0.0, far}) out.push_back(at(u, v).p);
  return out;
}

void armour(Kit& k) {
  const Anchor& g = k.need("girth");
  const double r = g.r, t = r * 0.055;
  const auto skin = k.trunkAt;
  cloth(k, "quilt", spine(k, 0.12, 0.93, 9), {.reach = [&](double f) { return r * (2.0 + 0.12 * cos(f * PI * 12)); }, .off = t * 0.7, .thick = t, .rows = 12, .cols = 24, .hem = "strap"});
  // five plates from the rump to the withers, each over the one behind it
  for (int i = 0; i < 5; i++) {
    const double f = 0.17 + i * 0.138;
    const Sheet p = k.cover("steel", spine(k, f, f + 0.175, 4), {.reach = r * (1.36 + 0.1 * sin(i * 0.9)), .off = t * (1.9 + i * 0.16), .thick = t * 0.8, .rows = 3, .cols = 22, .hem = "trim"});
    const int last = static_cast<int>(p[0].size()) - 1;
    for (const int j : {1, 4, 7, last - 7, last - 4, last - 1}) {
      const Vec3& q = p[2][j];
      const Vec3 n = k.flesh.onto(q, true).n;
      stud(k, "trim", {q, n}, r * 0.034, skin(q));
    }
    const Vec3& top = p[2][last / 2];
    const Vec3 n = k.flesh.onto(top, true).n;
    k.spike("steel", {top.clone().addScaledVector(n, -t), top.clone().addScaledVector(n, r * 0.15), top.clone().addScaledVector(n, r * 0.27).add({0, 0, -r * 0.13})}, r * 0.085, skin(top), {.cols = 10, .steps = 5});
  }
  for (const auto& [z, d] : {V2{g.at.z + 0.005, 0}, V2{k.j("Loin")[2] + 0.02, 0.01}}) {
    const auto s = k.strap("strap", {0, g.at.y + d, z}, {0, 0, 1}, {.wide = r * 0.17, .thick = t * 0.8, .off = t * 1.9, .arc = V2{84, 276}});
    const RingPoint& b = along(s, s.size() * 0.16);
    buckle(k, "trim", b, r * 0.2, {0, 1, 0}, skin(b.p));
  }
  // the shoulders: two plates, the lower one under the upper
  const V3 S = k.j("LeftUpperArm");
  k.sides([&](int s) {
    struct Plate { double y, z, w, h, o; };
    for (const Plate& e : {Plate{-0.012, 0.0, 0.52, 0.4, 1.3}, Plate{0.075, -0.012, 0.58, 0.46, 2.7}}) {
      const Patch at = patch(k, "steel", {s * 0.3, S[1] + e.y, S[2] - 0.045 + e.z}, {.r = {r * e.w, r * e.h}, .square = 0.12, .off = t * e.o, .thick = t * 0.8, .bulge = r * 0.07, .hem = "trim", .edge = t * 0.62, .skin = skin});
      for (const auto& [u, v] : {V2{-0.72, -0.45}, V2{0, -0.84}, V2{0.72, -0.45}}) stud(k, "trim", at(u, v), r * 0.036);
    }
  });
  // the breast plate on its straps
  const V3 C = k.j("Neck1");
  const Patch at = patch(k, "steel", {0, C[1] - 0.12, C[2] + 0.2}, {.r = {r * 0.5, r * 0.42}, .square = 0.05, .off = t * 1.6, .thick = t, .bulge = r * 0.05, .hem = "trim", .edge = t * 0.75, .skin = skin, .trunk = true});
  tuck(k, places9(at, 0.6), r * 0.3);
  stud(k, "trim", at(0, 0, 0), r * 0.13);
  for (int i = 0; i < 10; i++) {
    const double q = (i / 10.0) * PI * 2;
    const RingPoint e = at(cos(q) * 0.5, sin(q) * 0.6), i0 = at(cos(q) * 0.3, sin(q) * 0.36);
    k.spike("trim", {i0.p, i0.p.clone().lerp(e.p, 0.5), e.p}, r * 0.03, skin(e.p), {.cols = 6, .steps = 3});
  }
  k.sides([&](int s) {
    const RingPoint a = at(s * 0.86, 0.4, -t * 0.3);
    const Vec3 e(s * 0.19, S[1] + 0.05, S[2] - 0.015);
    List<Vec3> p{a.p};
    for (const double f : {0.25, 0.5, 0.75, 1.0}) {
      const Onto q = k.flesh.onto(a.p.clone().lerp(e, f).add({s * 0.05 * sin(f * PI), 0, 0}));
      p.push_back(q.p.clone().addScaledVector(q.n, t * 1.5));
    }
    tuck(k, p, r * 0.2);
    ribbon(k, "strap", p, r * 0.075, t * 0.6, {s * 0.8, 0.2, 0.7}, skin);
    stud(k, "trim", {a.p.clone().addScaledVector(a.n, t * 0.6), a.n}, r * 0.04);
  });
}

void helmet(Kit& k) {
  const double hs = headOf(k.traits);
  const auto h = k.local("Head", hs);
  const Cap c = cap(k, "steel", {.off = 0.011 * hs, .tall = 1.0, .tilt = 8, .point = 0.8});
  const Skin s = c.skin;
  sweep(k.sink("trim"), c.rim, 0.0062 * hs, s, {.closed = true, .cols = 7});
  earholes(k, "trim", 0.0052 * hs, 0.32);
  for (int i = 0; i < 14; i++) {
    const double q = ((i + 0.5) / 14) * PI * 2;
    const Vec3 p = c.at(q, 0.13, 0.001 * hs);
    if (abs(sin(q)) < 0.93) stud(k, "trim", {p, p.clone().sub(k.need("hat").at.clone().setY(p.y)).normalize()}, 0.0055 * hs, s);
  }
  // the comb from the brow over the crown, and the crest that stands on it
  const auto line = filled(11, [&](int i) { return c.at(i < 5.5 ? 0 : PI, 0.12 + 0.88 * (1 - abs(i - 5) / 5.0), 0.003 * hs); });
  sweep(k.sink("trim"), line, Girth(0.006 * hs, 0.01 * hs), s, {.cols = 7, .caps = true, .up = {0, 1, 0.01}});
  const Curve way = curve(line);
  for (int i = 0; i < 34; i++) {
    const double f = 0.1 + (i / 33.0) * 0.88;
    const Vec3 p = way(f), d = p.clone().sub(v3(h(0, 0.05, 0.03))).normalize();
    for (const int x : {-1, 0, 1}) k.lock(p.clone().add({x * 0.0045 * hs, 0, 0}), d.clone().add({x * 0.14, 0, -0.5}), {.len = hs * (0.032 + 0.022 * sin(f * PI)) * (1 + 0.12 * sin(i * 4 + x)), .wide = 0.0065 * hs, .thick = 0.5, .skin = s, .points = 3, .sink = "crest", .belly = 0.55});
  }
  // the guard down the bridge of the nose, wider at its end
  const double mz = k.b("muzzle");
  const Vec3 top = c.at(0, 0.05, 0.004 * hs);
  List<Vec3> nose{top};
  for (const auto& [y, z] : {V2{0.072, 0.122}, V2{0.058, 0.128 + 0.012 * mz}, V2{0.05, 0.125 + 0.03 * mz}, V2{0.046, 0.12 + 0.048 * mz}}) {
    const Onto q = k.flesh.onto(h(0, y, z));
    nose.push_back(q.p.clone().addScaledVector(q.n, hs * (0.0075 - 0.001 * (double(nose.size()) - 1))));
  }
  ribbon(k, "steel", nose, [&](double f) { return hs * (0.0125 - 0.004 * sin(f * PI) + 0.006 * f * f); }, 0.0042 * hs, {0, 0.75, 0.65}, s);
  stud(k, "trim", {nose[4].clone().add({0, 0.004 * hs, 0}), {0, 0.9, 0.4}}, 0.0065 * hs, s);
  // cheek plates on short straps
  k.sides([&](int x) {
    const Patch at = patch(k, "steel", h(x * 0.1, 0.004, 0.05), {.r = {0.03 * hs, 0.036 * hs}, .square = 0.1, .off = 0.01 * hs, .thick = 0.005 * hs, .bulge = 0.006 * hs, .hem = "trim", .edge = 0.0042 * hs, .skin = s});
    tuck(k, places9(at, 0.7), 0.03 * hs);
    stud(k, "trim", at(0, 0), 0.0075 * hs, s);
    const Vec3 e = c.at(x * 1.25, 0.02, 0.001 * hs);
    const Vec3 mid = e.clone().lerp(at(0, 0.7).p, 0.5).add({x * 0.004 * hs, 0, 0});
    ribbon(k, "strap", {e, mid, at(0, 0.7, 0.001).p}, 0.011 * hs, 0.003 * hs, {double(x), 0, 0}, s);
  });
  const auto st = belt(k, "strap", h(0, 0.0, 0.05), {0, 0.12, 1}, {.wide = 0.013 * hs, .thick = 0.004 * hs, .arc = V2{118, 242}, .skin = k.skinAt});
  buckle(k, "trim", along(st, st.size() * 0.3), 0.014 * hs, {1, 0, 0});
}

void vest(Kit& k) {
  const Anchor& g = k.need("girth");
  const double r = g.r, t = r * 0.045;
  const auto skin = k.trunkAt;
  const Sheet grid = cloth(k, "canvas", spine(k, 0.36, 0.95, 7), {.reach = [&](double f) { return r * (1.95 - 0.8 * smoothstep(0.42, 0.72, f)); }, .off = t * 0.7, .thick = t, .rows = 14, .cols = 26, .hem = "hem"});
  const int G = static_cast<int>(grid[0].size()) - 1;
  // seams over the shoulders
  for (const int i : {5, 9}) {
    List<Vec3> seam;
    for (int j = 0; j <= G; j += 2) seam.push_back(grid[i][j]);
    k.cord("hem", seam, t * 0.3, skin, {.cols = 5});
  }
  k.sides([&](int s) {
    const auto put = [&](int row, int col, double w, double h) {
      const Patch at = patch(k, "pocket", grid[row][s > 0 ? col : G - col], {.r = {r * w, r * h}, .square = 0.75, .off = t * 1.75, .thick = t * 1.1, .bulge = r * 0.045, .hem = "hem", .edge = t * 0.5, .skin = skin, .trunk = true});
      // its flap, held by a button
      const List<double> across{-1, -0.5, 0, 0.5, 1};
      const auto e = mapped(across, [&](double u) { return at(u * 1.08, 0.84, t * 0.9).p; }), f = mapped(across, [&](double u) { return at(u * 1.06, 0.36 - 0.14 * (1 - abs(u)), t * 1.7).p; });
      for (int j = 0; j < 4; j++) quad(k, "canvas", {e[j], e[j + 1], f[j + 1], f[j]});
      k.cord("hem", f, t * 0.38, skin, {.cols = 5});
      k.cord("hem", e, t * 0.38, skin, {.cols = 5});
      stud(k, "metal", at(0, 0.36, t * 2), r * 0.035);
    };
    put(4, 5, 0.34, 0.3);
    put(11, 5, 0.25, 0.22);
  });
  // the fleece with the flies he ties himself, high on the left
  const Patch fl = patch(k, "fleece", grid[11][11], {.r = {r * 0.19, r * 0.15}, .square = 0.4, .off = t * 1.75, .thick = t * 1.4, .bulge = r * 0.03, .skin = skin, .trunk = true});
  struct Fly { double u, v; const char* c; };
  int nth = 0;
  for (const Fly& e : {Fly{-0.55, 0.1, "red"}, Fly{0, 0.35, "blue"}, Fly{0.5, -0.05, "red"}, Fly{-0.1, -0.5, "blue"}}) {
    const int i = nth++;
    const RingPoint q = fl(e.u, e.v, t * 0.4);
    const Skin s = skin(q.p);
    k.bead("metal", q.p, r * 0.022, s, {.rows = 4, .cols = 6});
    for (const int x : {-1, 0, 1}) k.lock(q.p, Vec3(0.3 * x, 0.25, -1 + 0.2 * i).addScaledVector(q.n, 0.7), {.len = r * 0.13, .wide = r * 0.024, .skin = s, .points = 3, .sink = e.c});
  }
  // a girth closes it, and a strap round the breast
  const double z = grid[3][G / 2].z;
  const auto st = k.strap("strap", {0, g.at.y, z}, {0, 0, 1}, {.wide = r * 0.12, .thick = t * 0.8, .off = t * 1.3, .arc = V2{96, 264}});
  const RingPoint& b = along(st, st.size() * 0.2);
  const V3 N = k.j("Neck1");
  buckle(k, "metal", b, r * 0.15, {0, 1, 0}, skin(b.p));
  const auto f = belt(k, "strap", {0, N[1] - 0.045, N[2] - 0.06}, {0, 0.5, 1}, {.wide = r * 0.12, .thick = t * 0.8, .off = t * 0.4, .limbs = true, .arc = V2{62, 298}});
  const RingPoint& e = along(f, f.size() * 0.24);
  buckle(k, "metal", e, r * 0.15, {0, 1, 0}, k.skinAt(e.p));
  // the landing net lies along the back, its handle to the front
  const Vec3 a = grid[2][G / 2].clone().add({0, r * 0.13, -r * 0.18});
  const Skin s = skin(a);
  const double R = r * 0.42, y = a.y, tilt = -0.12;
  const auto at = [&](double q, double f, double d = 0) { return Vec3(sin(q) * R * f, y + d + cos(q) * R * f * tilt, a.z + cos(q) * R * f * 1.25 - r * 0.1); };
  sweep(k.sink("wood"), filled(22, [&](int i) { return at((i / 22.0) * PI * 2, 1); }), r * 0.035, s, {.closed = true, .cols = 7});
  const Vec3 j0 = at(0, 1), ring = grid[7][G / 2].clone().add({0, r * 0.1, 0});
  k.cord("wood", {j0, j0.clone().lerp(ring, 0.5).add({0, r * 0.03, 0}), ring}, r * 0.05, k.chain({"Body", "Chest"}), {.cols = 7});
  k.bead("wood", ring, r * 0.062, skin(ring), {.rows = 6, .cols = 8});
  for (int i = 0; i < 11; i++) {
    const double q = (i / 11.0) * PI * 2;
    for (const double d : {2.2, -2.2}) k.cord("net", {at(q, 1), at(q + d * 0.35, 0.72, -r * 0.05), at(q + d * 0.75, 0.42, -r * 0.075), at(q + d, 0.2, -r * 0.08)}, r * 0.011, s, {.cols = 4});
  }
}

void backpack(Kit& k) {
  const Anchor& g = k.need("girth");
  const double r = g.r, t = r * 0.05;
  const V3 mid = spine(k, 0.36, 0.64, 3)[1];
  const Vec3 top = *k.flesh.hit(mid, {0, 1, 0}, 2, true);
  const Skin s = k.trunkAt(top);
  const Vec3 n(0, 1, 0), c = top.clone().add({0, r * 0.4, 0});
  const auto at = [&](double x, double y, double z) { return Vec3(c.x + x * r, c.y + y * r, c.z + z * r); };
  const auto cube = [](double e) {
    return [e](Vec3& p) {
      const double m = pow(pow(abs(p.x), e) + pow(abs(p.y), e) + pow(abs(p.z), e), 1 / e);
      p.multiplyScalar(1 / either(m, 1));
    };
  };
  // a pad on the back, the sack on it, its lid of leather over the top
  cloth(k, "flap", spine(k, 0.3, 0.72, 5), {.reach = r * 0.85, .off = t * 0.6, .thick = t * 1.3, .rows = 8, .cols = 16, .hang = false});
  k.bead("canvas", c, {r * 0.56, r * 0.42, r * 0.68}, s, {.rows = 14, .cols = 28, .warp = [&](Vec3& p) {
    cube(5)(p);
    const double b = 1 - 0.1 * p.y;
    p.x *= b;
    p.z *= b;
    p.x += 0.03 * sin(p.y * 5 + p.z * 3);
  }});
  k.bead("flap", at(0, 0.2, 0), {r * 0.585, r * 0.25, r * 0.7}, s, {.rows = 10, .cols = 28, .warp = [&](Vec3& p) { cube(4.5)(p); p.y = max(-0.15, p.y); }});
  for (const int x : {1, -1}) for (const double z : {-0.32, 0.32}) {
    ribbon(k, "strap", {at(x * 0.52, 0.36, z), at(x * 0.6, 0.18, z), at(x * 0.615, -0.05, z), at(x * 0.6, -0.26, z)}, r * 0.05, t * 0.35, {double(x), 0, 0}, s);
    buckle(k, "metal", {at(x * 0.635, -0.03, z), {double(x), 0, 0}}, r * 0.11, {0, 1, 0}, s);
  }
  // pockets on both sides, at the back a coil of rope, the mug on its hook
  for (const int x : {1, -1}) {
    k.bead("canvas", at(x * 0.6, -0.17, 0), {r * 0.13, r * 0.2, r * 0.22}, s, {.rows = 8, .cols = 16, .warp = cube(4)});
    k.bead("flap", at(x * 0.625, -0.04, 0), {r * 0.125, r * 0.09, r * 0.235}, s, {.rows = 6, .cols = 16, .warp = cube(4)});
    stud(k, "metal", {at(x * 0.75, -0.08, 0), {double(x), 0, 0}}, r * 0.03, s);
  }
  for (int i = 0; i < 3; i++) sweep(k.sink("rope"), filled(20, [&](int j) { const double q = (j / 20.0) * PI * 2; return at(0.02 * i + sin(q) * (0.24 - 0.02 * i), 0.02 + cos(q) * (0.23 - 0.02 * i), -0.72 - 0.045 * i); }), r * 0.034, s, {.closed = true, .cols = 6});
  k.cord("strap", {at(0, 0.32, -0.66), at(0, 0.3, -0.82), at(0, 0.12, -0.86), at(0, 0.1, -0.7)}, r * 0.03, s, {.cols = 6});
  const Mat4 mug = Mat4().makeRotationZ(0.25).scale({r, r, r}).setPosition(at(-0.66, -0.12, -0.5));
  lathe(k.sink("mug"), {{0, -0.115}, {0.09, -0.115}, {0.1, -0.1}, {0.108, 0.1}, {0.118, 0.11}, {0.108, 0.115}, {0.098, 0.1}, {0.088, -0.09}, {0, -0.095}}, mug, s, {.cols = 16});
  k.cord("mug", mapped(List<Vec3>{{-0.1, 0.07, 0}, {-0.2, 0.06, 0}, {-0.2, -0.05, 0}, {-0.1, -0.07, 0}}, [&](const Vec3& p) { return p.clone().applyMatrix4(mug); }), r * 0.018, s, {.cols = 6});
  k.cord("strap", {at(-0.55, 0.12, -0.5), at(-0.74, 0.12, -0.5), at(-0.86, -0.02, -0.5), at(-0.8, -0.1, -0.5)}, r * 0.014, s, {.cols = 5});
  // the bedroll across the top, its end a spiral, held by two straps
  const double R = 0.21, y = 0.62, z = 0.18;
  sweep(k.sink("roll"), mapped(List<double>{-0.78, -0.76, -0.4, 0, 0.4, 0.76, 0.78}, [&](double x) { return at(x, y, z); }), [&](double f) { return Girth(r * R * (f < 0.01 || f > 0.99 ? 0.9 : 1)); }, s, {.cols = 18, .caps = false});
  for (const int x : {1, -1}) {
    k.bead("lining", at(x * 0.765, y, z), {r * 0.03, r * R * 0.9, r * R * 0.9}, s, {.rows = 6, .cols = 18});
    k.cord("roll", filled(22, [&](int i) { const double q = i * 0.62, d = R * (0.92 - 0.036 * i); return at(x * 0.79, y + cos(q) * d, z + sin(q) * d); }), r * 0.02, s, {.cols = 5});
    sweep(k.sink("strap"), filled(18, [&](int i) { const double q = (i / 18.0) * PI * 2; return at(x * 0.36, y + cos(q) * (R + 0.02), z + sin(q) * (R + 0.02)); }), Girth(r * 0.02, r * 0.05), s, {.closed = true, .cols = 6, .up = Vec3(1, 0, 0.001).cross({0, 1, 0})});
    buckle(k, "metal", {at(x * 0.36, y + 0.03, z + R + 0.04), {0, 0, 1}}, r * 0.1, n, s);
  }
  // what holds it: a girth, and a strap that goes round the breast in front of the forelegs
  const auto b = belt(k, "strap", {0, g.at.y, c.z - r * 0.12}, {0, 0, 1}, {.wide = r * 0.17, .thick = t, .off = t * 0.5});
  const RingPoint& q = along(b, b.size() * 0.3);
  buckle(k, "metal", q, r * 0.2, {0, 1, 0}, k.trunkAt(q.p));
  const V3 N = k.j("Neck1");
  const auto f = belt(k, "strap", {0, N[1] - 0.045, N[2] - 0.085}, {0, 0.72, 1}, {.wide = r * 0.15, .thick = t, .off = t * 0.5, .limbs = true});
  const RingPoint& e = along(f, f.size() * 0.36);
  buckle(k, "metal", e, r * 0.18, {0, 1, 0}, k.trunkAt(e.p));
}

void beanie(Kit& k) {
  const double hs = headOf(k.traits);
  const Cap c = cap(k, "wool", {.off = 0.009 * hs, .tall = 1.2, .tilt = 14, .point = 0.86});
  const Skin s = c.skin;
  const int N = k.n(84);
  // the brim: turned up, in ribs
  sheet(k.sink("brim"), 7, N, [&](double u, double v, Vec3& out) {
    const double a = u * PI * 2, rib = 0.0022 * hs * cos(u * 42 * PI * 2), q = v * PI;
    out = c.at(a, 0.075 - 0.13 * cos(q), sin(q) * (0.0125 * hs + rib));
  }, [&] { return s; }, [&](const Vec3& p) { return p.clone().sub(c.at(0, 0).setX(0).setZ(p.z * 0.3 + 0.4)); }, true);
  sweep(k.sink("zigzag"), filled(48, [&](int i) { return c.at((i / 48.0) * PI * 2, 0.36 + (i % 4 < 2 ? -0.05 : 0.05), 0.0012 * hs); }), 0.0034 * hs, s, {.closed = true, .cols = 5});
  earholes(k, "wool", 0.006 * hs, 0.42);
  const Vec3 top = c.at(0, 1);
  for (int i = 0; i < 64; i++) {
    const double y = 1 - ((i + 0.5) / 64) * 1.8, q = i * 2.4, w = sqrt(max(0, 1 - y * y));
    const Vec3 d(cos(q) * w, y, sin(q) * w);
    k.lock(top.clone().add({0, 0.017 * hs, 0}).addScaledVector(d, 0.006 * hs), d, {.len = 0.024 * hs, .wide = 0.0085 * hs, .thick = 0.8, .skin = s, .points = 3, .sink = "pompon", .belly = 0.65});
  }
}

void muffler(Kit& k) {
  const Anchor& a = k.need("neck");
  const double R = a.r * 0.15;
  constexpr int N = 40;
  // (a big head on a short neck: it goes round behind it)
  const double lean = max(0, min(0.75, (k.ring(a.at, a.ahead, 8)[0].p.z - k.local("Head", headOf(k.traits))(0, 0, -0.085)[2]) / a.r));
  // once round, in pieces of two colours; what it gives back is the middle of the roll
  const auto turn = [&](double d, double tx, double ty, double out, double w) {
    const Vec3 z = a.ahead.clone().add({tx, ty + lean, 0}).normalize();
    auto ring = k.ring(a.at.clone().addScaledVector(a.ahead, d * a.r), z, N);
    List<Vec3> under;
    for (int i = 0; i < N; i++) {
      RingPoint& q = ring[i];
      q.p.addScaledVector(q.n, R * out).addScaledVector(z, R * 0.18 * sin(i * 1.7));
      under.push_back(q.p.clone().addScaledVector(q.n, -R * 0.5));
      under.push_back(q.p);
    }
    tuck(k, under, a.r * 0.26);
    for (int i = 0; i < 8; i++) sweep(k.sink(i % 2 ? "stripe" : "wool"), filled(7, [&](int j) { return ring[(i * 5 + j) % N].p; }), [&](double f) { return Girth(R * (0.92 + 0.05 * sin(f * 20)), R * w * (0.96 + 0.05 * sin(f * 20 + 1))); }, [&](const Vec3& p) { return k.skinAt(p); }, {.cols = 10, .caps = true, .up = a.ahead.clone().cross({1, 0, 0})});
    return ring;
  };
  turn(-0.2, -0.05, 0.12, 0.65, 1.35);
  const auto ring = turn(0.16, 0.1, -0.1, 0.95, 1.25);
  const RingPoint &low = along(ring, N * 0.42), &back = along(ring, N * 0.86);
  const auto end = [&](const Vec3& from, const Vec3& dir, double len, const Vec3& n, bool lay = false) {
    const auto p = hang(k, from, dir, len, R * 0.75, 8, lay);
    const double w = a.r * 0.21;
    List<Vec3> under;
    for (const Vec3& q : p) for (const double x : {-0.8, 0.0, 0.8}) under.push_back(q.clone().addScaledVector(Vec3().crossVectors(n, dir).normalize(), x * w));
    tuck(k, under, a.r * 0.2);
    for (int i = 0; i < 8; i++) ribbon(k, i % 3 == 2 ? "stripe" : "wool", {p[i], p[i].clone().lerp(p[i + 1], 0.5), p[i].clone().lerp(p[i + 1], 1.12)}, w * (1 + 0.02 * i), R * 0.42, n);
    const Vec3 &e = p[8], d = e.clone().sub(p[7]).normalize();
    fringe(k, "fringe", e, Vec3().crossVectors(n, d).normalize(), d, w * 1.9, a.r * 0.24, 9, k.skinAt(e));
  };
  end(low.p.clone().addScaledVector(low.n, R), {0.12, -1, 0.05}, a.r * 1.35, Vec3(0.35, 0.1, 1).normalize());
  end(back.p.clone().addScaledVector(back.n, R * 0.9), {-0.75, -0.35, -1}, a.r * 1.25, Vec3(-0.75, 0.75, 0).normalize(), true);
  const Vec3 q = low.p.clone().addScaledVector(low.n, R * 1.05);
  k.bead("wool", q, {a.r * 0.25, a.r * 0.2, R * 1.15}, k.skinAt(q), {.rows = 8, .cols = 14});
}

void salmon(Kit& k) {
  const Anchor& a = k.need("mouth");
  const Skin s = k.on(a.bone);
  const double u = a.r * 1.85;
  const auto at = [&](double x, double y, double z = 0) { return a.at.clone().add({x * u, (y + 0.12 - 0.17 * x * x) * u, (z + 0.18 * sin(x * 1.3)) * u}); };
  const Doubles X{-1.72, -1.6, -1.3, -0.8, -0.2, 0.5, 1.1, 1.6, 1.86}, W{0.1, 0.12, 0.17, 0.3, 0.4, 0.42, 0.36, 0.22, 0.07};
  const auto w = [&](double f) {
    const double v = f * 8;
    const int i = toInt(min(7, floor(v)));
    return lerp(W[i], W[i + 1], v - i) * u;
  };
  const Vec3 up(0, 1, 0);
  const auto body = [&](std::string_view sink, double y, double high, double wide, int cols) {
    sweep(k.sink(sink), filled(static_cast<int>(X.size()), [&](int i) { return at(X[i], W[i] * y); }), [&](double f) { return Girth(w(f) * high, w(f) * wide); }, s, {.cols = cols, .caps = true, .up = up});
  };
  body("fish", 0, 1, 0.62, 14);
  body("back", 0.3, 0.78, 0.52, 12);
  body("belly", -0.3, 0.76, 0.5, 12);
  // fins and tail, flat, with rays
  const auto fin = [&](const Vec3& p, const Vec3& d, double l, double wd, const Vec3& flat = {1, 0, 0}) {
    for (const int q : {-1, 0, 1}) k.lock(p, d.clone().addScaledVector(flat, q * 0.35), {.len = l * u * (q ? 0.9 : 1), .wide = wd * u, .thick = 0.16, .flat = flat, .skin = s, .sink = "fin", .belly = 0.7});
  };
  fin(at(0.1, 0.36), {-0.5, 1, 0}, 0.38, 0.13);
  fin(at(-1.1, 0.18), {-0.8, 1, 0}, 0.2, 0.06);
  fin(at(-0.55, -0.28), {-0.7, -1, 0}, 0.32, 0.1);
  for (const int z : {1, -1}) fin(at(0.95, -0.16, z * 0.2), {-0.8, -0.6, z * 0.5}, 0.34, 0.08, up);
  for (const int y : {1, -1}) for (int q = 0; q < 3; q++) k.lock(at(-1.62, 0), {-1, y * (0.25 + 0.36 * q), 0}, {.len = u * (0.42 + 0.09 * q), .wide = u * 0.1, .thick = 0.2, .flat = up, .skin = s, .sink = "fin", .belly = 0.7});
  for (const int z : {1, -1}) {
    k.bead("eye", at(1.55, 0.05, z * 0.115), u * 0.062, s, {.rows = 6, .cols = 10});
    k.bead("pupil", at(1.565, 0.05, z * 0.155), u * 0.034, s, {.rows = 5, .cols = 8});
    k.cord("back", {at(1.2, 0.24, z * 0.13), at(1.08, 0.04, z * 0.24), at(1.22, -0.2, z * 0.15)}, u * 0.026, s, {.cols = 5});
  }
}

List<WearDef> wardrobe() {
  return {
    {.id = "bear-honeypot", .label = "Honey pot", .about = "A round clay pot of honey under the throat, with a dipper in it and a bee that has found it.", .slot = "neck",
     .channels = {{"strap", HIDE}, {"metal", BRASS}, {"clay", {"plastic", "#b4663c"}}, {"band", {"plastic", "#e9d8ad"}}, {"honey", {"glass", "#f0a51e"}}, {"wood", {"leather", "#a87643"}}, {"bee", {"fur", "#f2c12e"}}, {"stripe", {"fur", "#2a2019"}}, {"wing", {"plastic", "#eef4f7"}}}, .for_ = BOTH, .build = honeypot},
    {.id = "bear-ruff", .label = "Circus ruff", .about = "A pleated ruff in two colours on a ribbon with brass bells.", .slot = "neck",
     .channels = {{"ruff", {"cloth", "#c93b35"}}, {"frill", {"cloth", "#f0d9a2"}}, {"hem", {"cloth", "#e0a531"}}, {"band", {"cloth", "#2f5f8a"}}, {"bell", BRASS}}, .for_ = BOTH, .build = ruff},
    {.id = "bear-tophat", .label = "Little top hat", .about = "A small felt hat worn at a slant, with a ribbon, a feather and an elastic.", .slot = "head",
     .channels = {{"felt", {"felt", "#2c3f63"}}, {"band", {"cloth", "#d9a62e"}}, {"feather", {"fur", "#c93b35"}}, {"quill", {"cloth", "#f0e4c8"}}, {"metal", BRASS}, {"elastic", {"cloth", "#33272a"}}}, .for_ = BOTH, .build = tophat},
    {.id = "bear-scarf", .label = "Ranger's scarf", .about = "A big square of cotton rolled round the neck, its corner over the shoulders, its ends through a leather slide.", .slot = "neck",
     .channels = {{"cloth", {"cloth", "#4f7a4a"}}, {"hem", {"cloth", "#e4c169"}}, {"slide", HIDE}, {"metal", BRASS}}, .for_ = BOTH, .build = scarf},
    {.id = "bear-armour", .label = "War armour", .about = "Overlapping steel plates on a quilted coat, plates on the shoulders and a boss on the breast.", .slot = "body",
     .channels = {{"quilt", {"check", "#6d2f2c"}}, {"steel", STEEL}, {"trim", BRASS}, {"strap", HIDE}}, .for_ = BOTH, .build = armour},
    {.id = "bear-helmet", .label = "War helmet", .about = "A steel cap with holes for the ears, a guard down the nose, cheek plates and a red crest.", .slot = "head",
     .channels = {{"steel", STEEL}, {"trim", BRASS}, {"crest", {"fur", "#b3332c"}}, {"strap", HIDE}}, .for_ = BOTH, .build = helmet},
    {.id = "bear-vest", .label = "Angler's vest", .about = "A canvas vest full of pockets, with flies on a patch of fleece and a landing net on the back.", .slot = "body",
     .channels = {{"canvas", {"cloth", "#a99a68"}}, {"pocket", {"cloth", "#8f7f50"}}, {"hem", {"cloth", "#5f5636"}}, {"fleece", {"fur", "#efe5cf"}}, {"metal", STEEL}, {"wood", {"leather", "#9a6236"}}, {"net", {"knit", "#3f6b5b"}}, {"red", {"fur", "#d2452f"}}, {"blue", {"fur", "#2f7fa8"}}, {"strap", HIDE}}, .for_ = BOTH, .build = vest},
    {.id = "bear-backpack", .label = "Backpack", .about = "A canvas pack with a bedroll, side pockets, a rope and a tin mug, on straps round breast and belly.", .slot = "back",
     .channels = {{"canvas", {"cloth", "#7c6b3f"}}, {"flap", {"leather", "#7d4a2b"}}, {"strap", HIDE}, {"metal", BRASS}, {"roll", {"stripe", "#a8473a"}}, {"lining", {"knit", "#ecdfc2"}}, {"mug", {"metal", "#d7dde0"}}, {"rope", {"braid", "#d3bb88"}}}, .for_ = BOTH, .build = backpack},
    {.id = "bear-beanie", .label = "Woolly hat", .about = "A knitted hat with a turned-up brim, a band of zigzags and a pompon; the ears come through.", .slot = "head",
     .channels = {{"wool", {"knit", "#b5363a"}}, {"brim", {"knit", "#f0e6d0"}}, {"zigzag", {"knit", "#f0e6d0"}}, {"pompon", {"fur", "#f0e6d0"}}}, .for_ = BOTH, .build = beanie},
    {.id = "bear-muffler", .label = "Woolly scarf", .about = "A thick knitted scarf wound twice, one striped end down the breast, one over the shoulder.", .slot = "neck",
     .channels = {{"wool", {"knit", "#b5363a"}}, {"stripe", {"knit", "#f0e6d0"}}, {"fringe", {"knit", "#f0e6d0"}}}, .for_ = BOTH, .build = muffler},
    {.id = "bear-salmon", .label = "Salmon", .about = "The catch, across the jaws, still flapping.", .slot = "face",
     .channels = {{"fish", {"rubber", "#c9604f"}}, {"back", {"rubber", "#5c6f5a"}}, {"belly", {"rubber", "#ecd9c0"}}, {"fin", {"rubber", "#8f4238"}}, {"eye", {"eye", "#f3d36a"}}, {"pupil", {"eye", "#16120f"}}}, .build = salmon},
  };
}

// ---- the animal ------------------------------------------------------------------------------------------------------------------------------
void flesh(Kit& k) {
  ursidFlesh(k);
  const double hs = headOf(k.traits), e = k.b("ears");
  roundEar(k, k.local("Head", hs)(0.064 + 0.008 * e, 0.102 + 0.013 * e, 0.012), 0.032 * e * hs);
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Places& at = places(JOINTS, t);
  const auto& h = at.h;
  const double hs = at.hs;
  const Str& pat = t.pattern;
  const bool leg = p.part == "foreleg" || p.part == "hindleg", foot = p.part == "paw", head = p.part == "head" || p.part == "cheek" || p.part == "muzzle" || p.part == "ear", snow = pat == "snow";
  const double n = cloud(p.x, p.y, p.z, 0.07, t.seed) - 0.5;
  p.set(c["coat"]);
  // a paler saddle of worn fur over the back, dark legs and a dark belly, all with a ragged edge
  if (!head && !leg && !foot) p.mix(c["light"], (snow ? 0.8 : 0.38) * edge(p.round + 90 * n, 34, 14)).mix(c["dark"], (snow ? 0.3 : 0.55) * edge(-p.round + 60 * n, 46, 14));
  if (leg) p.mix(c["dark"], (snow ? 0.25 : 0.82) * edge(p.s + 0.5 * n, snow ? 0.75 : 0.42, 0.06));
  if (foot) p.mix(c["dark"], snow ? 0.12 : 0.9);
  if (p.part == "ear") p.mix(c["dark"], snow ? 0 : 0.55);
  if (pat == "grizzled" && !head && !foot && p.on == "lock" && noise(p.x, p.y, p.z, 0.011, t.seed + 3) > (leg ? 0.6 : 0.42)) p.mix(c["light"], (leg ? 0.3 : 0.62) * edge(p.y + 0.2 * n, 0.3, 0.1));
  if (head) {
    const V3 q = h(0, 0, 0.145);
    const double d = hypot(p.x - q[0], (p.y - q[1]) * (p.y > q[1] ? 1.15 : 1), (p.z - q[2]) * 0.8) / hs + 0.1 * n;
    p.mix(c["muzzle"], 1 - edge(d, 0.066, 0.012));
    if (!snow) p.mix(c["dark"], 0.75 * (1 - edge(abs(p.x) / hs + 0.03 * n, 0.012, 0.012)) * edge(p.y, h(0, 0.02, 0)[1], 0.01) * edge(p.z, h(0, 0, 0.1)[2], 0.02) * (p.part == "muzzle" ? 1 : 0));
  }
  if (pat == "spectacles" && (head || p.part == "neck")) {
    const V3 e = h(0.0435, 0.056, 0.106);
    const double x = abs(p.x), d = hypot(x - e[0] - 0.006 * hs, p.y - e[1] - 0.004 * hs, (p.z - e[2]) * 0.7) / hs + 0.05 * n;
    if (head) p.mix(c["mark"], edge(d, 0.0235, 0.006) * (1 - edge(d, 0.041, 0.008)));
    // from the rings down the cheeks to the throat
    p.mix(c["mark"], (1 - edge(p.from({h(0.066, 0.045, 0.09), h(0.07, 0, 0.07), h(0.03, -0.075, 0.05), h(0, -0.1, 0)}, true) / hs + 0.09 * n, 0.024, 0.008)));
  }
  if (pat == "bib") {
    const V3 j = at.j("Neck1");
    const double x = abs(p.x) / (0.7 + 0.3 * t.body["bulk"]), y = p.y - j[1], d = abs(y + 0.115 - 7.5 * x * x) / hypot(1, 15 * x);
    if (p.z > j[2] - 0.02 && !head && p.nz > 0) p.mix(c["mark"], (1 - edge(d + 0.03 * n, 0.022 - 0.09 * x, 0.007)) * (1 - edge(x, 0.115, 0.01)));
  }
  if (pat == "collar" && (p.part == "neck" || p.part == "trunk" || p.part == "hump")) {
    const V3 j = at.j("Neck1");
    p.mix(c["mark"], 0.8 * (1 - edge(abs(p.z - j[2] + 0.02 + 0.3 * (p.y - j[1])) + 0.1 * n, 0.042, 0.02)));
  }
  if (p.part == "muzzle" || p.part == "cheek") p.mix(c["mouth"], p.on.empty() ? lips(p, h, t.body["muzzle"], hs) : 0);
  if (p.on == "lid") p.set(c["coat"]).mix(c["dark"], snow ? 0.9 : 0.35);  // (darker than the face, or a shut eye is a blind one)
  if (p.on == "lock") p.tone(0.9 + 0.2 * noise(p.x, p.y, p.z, 0.012, 5));
}

void parts(Kit& k) {
  ursidParts(k);
  if (k.opt("ears") == "shaggy") {
    const double hs = headOf(k.traits), e = k.b("ears"), r = 0.032 * e * hs;
    const V3 ear = k.local("Head", hs)(0.064 + 0.008 * e, 0.102 + 0.013 * e, 0);
    k.shag([&](const ShagAt& q) { return q.part == "ear" && hypot(abs(q.x) - ear[0], q.y - ear[1]) > r * 0.5 ? 0.9 : 0.0; },
      {.len = 0.055 * hs, .wide = 0.013 * hs, .droop = 0.25, .gap = 0.016 * hs, .rise = 0.5, .seed = 4, .way = [](const Vec3& p, const Vec3& n) { return Vec3(n.x + sign(p.x) * 0.6, n.y - 0.5, -0.3); }});
  }
}

SpeciesDef bear() {
  OwnClips clips = URSID_CLIPS();
  clips.take(sitting(40)).take(FISHING()).take(quadruped_clips::fights({"Bite", "Swipe", "Stamp"}));
  return {
    .id = "bear",
    .label = "Bear",
    .about = "A mountain of fur on flat soles.",
    .group = "forest",
    .plan = "quadruped",
    .scale = 1.9,
    .sliders = URSID_SLIDERS(),
    .options = {{"ears", {"Ears", {"round", "shaggy"}}}},
    .patterns = {"plain", "grizzled", "bib", "spectacles", "collar", "snow"},
    .colors = {{"coat", "#80542f"}, {"dark", "#472c1b"}, {"light", "#c08f58"}, {"mark", "#efe0c0"}, {"muzzle", "#a87a4c"}, {"eyes", "#6a3d18"}, {"nose", "#1d1716"}, {"ear", "#2f1d15"}, {"mouth", "#40201f"}},
    .breeds = {
      {"brown", {.label = "Brown bear", .about = "The bear of the northern woods: a hump, dark legs and a tan muzzle."}},
      {"grizzly", {.label = "Grizzly", .about = "A high hump, long claws and silver tips to its fur.", .size = 1.1, .body = {{"hump", 1.7}, {"claws", 1.5}, {"fur", 1.25}, {"bulk", 1.1}, {"brow", 0.6}, {"cheeks", 1.2}}, .pattern = "grizzled", .colors = {{"coat", "#6b472c"}, {"dark", "#35231a"}, {"light", "#d9c7a4"}, {"muzzle", "#9a7148"}}}},
      {"polar", {.label = "Polar bear", .about = "A long neck, a small head and great white paws, for ice and water.", .size = 1.18, .body = {{"neck", 1.75}, {"head", 0.82}, {"hump", 0.1}, {"legs", 1.14}, {"ears", 0.62}, {"bulk", 1.04}, {"trunk", 1.08}, {"brow", 0.1}, {"muzzle", 1.12}, {"paws", 1.22}, {"claws", 0.6}, {"cheeks", 0.65}, {"fur", 0.9}}, .pattern = "snow", .colors = {{"coat", "#f1ebdb"}, {"dark", "#c9b88f"}, {"light", "#fbf8f0"}, {"muzzle", "#f4eee0"}, {"eyes", "#33241c"}, {"nose", "#17181c"}, {"ear", "#4b4640"}, {"mouth", "#23222b"}}}},
      {"black", {.label = "Black bear", .about = "Smaller and higher on its legs, with a straight face and tall ears.", .size = 0.76, .body = {{"hump", 0.12}, {"legs", 1.1}, {"bulk", 0.88}, {"ears", 1.35}, {"brow", 0.35}, {"muzzle", 1.12}, {"cheeks", 0.75}, {"fur", 0.75}, {"claws", 0.6}, {"trunk", 0.95}}, .colors = {{"coat", "#2f2b2e"}, {"dark", "#1b191c"}, {"light", "#4a4446"}, {"muzzle", "#b0855a"}, {"ear", "#191517"}}}},
      {"sun", {.label = "Sun bear", .about = "The smallest: a short sleek coat, a gold crescent on its breast and a very long tongue.", .size = 0.62, .body = {{"fur", 0}, {"hump", 0}, {"legs", 1.02}, {"bulk", 0.8}, {"neck", 0.75}, {"head", 1.18}, {"muzzle", 0.72}, {"brow", 0.9}, {"ears", 0.68}, {"cheeks", 0.7}, {"claws", 1.6}, {"paws", 1.2}, {"trunk", 0.86}, {"belly", 0.4}}, .pattern = "bib", .colors = {{"coat", "#33292a"}, {"dark", "#1d1819"}, {"light", "#4a3b38"}, {"mark", "#eba93a"}, {"muzzle", "#cf9a5c"}, {"ear", "#1b1414"}}}},
      {"spectacled", {.label = "Spectacled bear", .about = "A bear of the cloud forest with cream rings round its eyes.", .size = 0.74, .body = {{"hump", 0.2}, {"muzzle", 0.68}, {"brow", 1.1}, {"head", 1.08}, {"fur", 1.05}, {"bulk", 0.95}, {"cheeks", 1.15}, {"ears", 1.05}, {"neck", 0.8}}, .pattern = "spectacles", .colors = {{"coat", "#3a2b27"}, {"dark", "#221917"}, {"light", "#56403a"}, {"mark", "#ecd9ae"}, {"muzzle", "#c9a172"}}}},
      {"sloth", {.label = "Sloth bear", .about = "A shaggy black mop with a long pale snout and big ragged ears.", .size = 0.72, .body = {{"fur", 1.75}, {"hump", 0.4}, {"muzzle", 1.45}, {"ears", 1.45}, {"legs", 1.04}, {"bulk", 0.86}, {"claws", 1.7}, {"brow", 0.2}, {"cheeks", 0.8}, {"belly", 0.3}}, .options = {{"ears", "shaggy"}}, .pattern = "bib", .colors = {{"coat", "#2b2625"}, {"dark", "#171414"}, {"light", "#4b423f"}, {"mark", "#efe2c4"}, {"muzzle", "#d2c0a4"}, {"ear", "#171212"}}}},
      {"cave", {.label = "Cave bear", .about = "A giant of the ice age: steep forehead, great head, high shoulders.", .size = 1.42, .body = {{"hump", 1.5}, {"head", 1.24}, {"brow", 2}, {"bulk", 1.22}, {"belly", 1.5}, {"fur", 1.5}, {"legs", 0.96}, {"ears", 0.75}, {"cheeks", 1.35}, {"claws", 1.25}, {"muzzle", 1.15}}, .colors = {{"coat", "#8e5f3d"}, {"dark", "#4d2c1f"}, {"light", "#c49266"}, {"muzzle", "#84583a"}}}},
      {"cub", {.label = "Cub", .about = "All head, ears and paws, with a pale collar.", .size = 0.4, .body = {{"head", 1.5}, {"ears", 1.35}, {"muzzle", 0.55}, {"hump", 0}, {"legs", 0.76}, {"trunk", 0.76}, {"bulk", 1}, {"belly", 1.8}, {"paws", 1.25}, {"claws", 0.45}, {"fur", 0.85}, {"brow", 1}, {"cheeks", 1.05}, {"neck", 0.75}}, .pattern = "collar", .colors = {{"coat", "#7a4f30"}, {"dark", "#4d301f"}, {"light", "#b98656"}, {"muzzle", "#b98c60"}}}},
    },
    .skeleton = [](const Traits& t) { return ursidSkeleton(JOINTS, t); },
    .jawOpen = 9,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.05, .gap = 0.0105, .much = 0.32, .dark = 0.32, .light = 0.15},
    .parts = parts,
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > k.j("Head")[1] - 0.1 ? 2.4 : 1.0; },
    .manner = {.neck = -3, .head = 0, .tail = 0, .tailRun = 0, .wag = 2, .wagRate = 0.5, .graze = 50},
    .gaits = URSID_GAITS(),
    .clips = clips,
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_bear() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::bear());
}
}  // namespace fx
