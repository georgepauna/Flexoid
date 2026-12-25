#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../canids.h"
#include "../clips/quadruped.h"
#include "../gait.h"
#include "../kit.h"
#include "../paint.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace canids;
using namespace quadruped_clips;

/** A red fox's bones as it stands, half a unit high at the withers: 38 cm. Its tail is as long as its body. */
constexpr YZ HEAD{0.56, 0.285};
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.43, 0}, .loin = {0.438, -0.095}, .hips = {0.428, -0.195}, .chest = {0.415, 0.085},
    .neck = {{0.462, 0.18}, {0.5, 0.218}, {0.532, 0.252}}, .head = HEAD, .jaw = {HEAD[0] - 0.004, HEAD[1] + 0.036},
    .tail = {{0.44, -0.285}, {0.405, -0.375}, {0.365, -0.465}, {0.335, -0.56}, {0.322, -0.655}, {0.328, -0.75}, {0.348, -0.83}, {0.37, -0.89}},
    .fore = {.x = 0.06, .foot = 0.05, .blade = {0.475, 0.125}, .shoulder = {0.335, 0.2}, .elbow = {0.262, 0.13}, .wrist = {0.11, 0.14}, .ball = {0.02, 0.164}},
    .hind = {.x = 0.058, .foot = 0.058, .hip = {0.385, -0.22}, .knee = {0.255, -0.145}, .hock = {0.142, -0.292}, .ball = {0.02, -0.258}},
    .eye = {0.0385, HEAD[0] + 0.047, HEAD[1] + 0.0915}, .ear = {{0.04, HEAD[0] + 0.078, HEAD[1] + 0.018}, {0.06, HEAD[0] + 0.125, HEAD[1] + 0.008}, {0.078, HEAD[0] + 0.18, HEAD[1] + 0.006}},
  };
  return q;
}
double headOf(const Traits& t) { return 1.2 * t.body["head"] * (1 + 0.2 * t.toon); }
/** Where things are on this one. */
struct Placed { double hs; QuadJoints j; };
const Placed& placed(const Traits& t) {
  return t.kept.get<Placed>([&] {
    const auto& b = t.body;
    return Placed{headOf(t), shaped(JOINTS(), {.legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = b["tail"], .head = headOf(t), .wide = 0.72 + 0.28 * b["bulk"]})};
  });
}
/** The tails of a fox that has more than one: the same bones, each fanned out so many degrees to the side and up. */
List<V2> fans(std::string_view tails) {
  if (tails == "three") return {{0, 34}, {36, 14}, {-36, 14}};
  if (tails == "five") return {{0, 50}, {28, 34}, {-28, 34}, {52, 10}, {-52, 10}};
  return {{0, 0}};
}
/** A point of the tail fanned out from its root, degrees to the side and up. */
V3 fan(const V3& p, const Vec3& root, double side, double up) {
  if (!side && !up) return p;
  const Vec3 q = v3(p).sub(root).applyAxisAngle(Vec3(1, 0, 0), (up * PI) / 180).applyAxisAngle(Vec3(0, 1, 0), (-side * PI) / 180).add(root);
  return {q.x, q.y, q.z};
}
/** How much further up a thick brush is carried, degrees. */
double thick(const Rec<double>& b) { return 62 * max(0.0, b["brush"] * (0.72 + 0.28 * b["fur"]) - 0.97); }
/** Where it lies on its side with more tails than one: they go up from the ground at the root and level off again. */
void spare(APose& p, const ClipContext& a, double k) {
  double wide = -INF;
  for (const V2& f : fans(a.options.has("tails") ? std::string_view(a.options["tails"]) : "one")) wide = max(wide, f[0]);
  p.tail({.left = 1.55 * wide * k, .sweep = -0.6 * wide * k});
}
/** From a ball to a box: what a point on the unit ball is multiplied by. */
double boxed3(const Vec3& p, double e) { return lerp(1, 1 / either(max(abs(p.x), abs(p.y), abs(p.z)), 1), e); }
/** A curl drawn with a brush, 0 to 1: a spiral of one turn and a half about a point, `r` big. */
double swirl(double a, double b, double r) {
  const double d = hypot(a, b) / r;
  if (d > 1) return 0;
  const double f = d * 1.6 - atan2(b, a) / (2 * PI) + 4, u = abs(f - floor(f) - 0.5);
  return edge(d, 0.12, 0.05) * (1 - edge(u, 0.2 - 0.12 * d, 0.06));
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
/** The point of a ring so far round it. */
const RingPoint& pick(const List<RingPoint>& ring, double f) { return ring[int(fx::round(double(ring.size()) * f))]; }

void hooded(Kit& k) {
  const Anchor &g = k.need("girth"), &N = k.need("neck");
  const double r = g.r, t = r * 0.055, hs = headOf(k.traits);
  const auto h = k.local("Head", hs);
  const V3 hp = k.j("Hips"), ch = k.j("Chest"), n[] = {k.j("Neck1"), k.j("Neck2"), k.j("Neck3")};
  // over the back, longer behind, in folds that open towards its edge
  const auto line = mapped(backLine(k, 0, 1, 9), [&](const V3& p, int i) { return Vec3(0, p[1], i ? p[2] : hp[2] - 0.055); });
  cloak(k, "cloth", line, {.reach = [=](double f) { return r * (3.3 - 0.95 * f + 0.1 * cos(f * 26)); }, .off = t * 1.1, .thick = t * 0.8, .rows = 28, .cols = 28, .flare = 0.22, .hem = "hem"});
  // the cowl lies over its front edge; the hood goes on up from it, past the ears to the brow
  drape(k, "cloth", {{.c = {0, ch[1] + 0.005, ch[2] - 0.012}, .z = {0, 0.12, 1}, .off = t * 2.6, .arc = V2{-128, 128}}, {.c = {0, n[0][1] - 0.035, n[0][2] - 0.035}, .z = {0, 0.6, 1}, .off = t * 2, .arc = V2{-148, 148}}, {.c = n[1], .z = {0, 0.9, 0.9}, .off = t * 1.3, .arc = V2{-164, 164}}, {.c = n[2], .z = {0, 0.8, 0.9}, .off = t * 1.1, .arc = V2{-164, 164}}},
    {.thick = t * 0.8, .rows = 12, .cols = 34, .hem = "hem", .limbs = true, .fold = [=](double f, double a) { return (1 - f) * t * 0.7 * cos(a * 0.16); }});
  drape(k, "cloth", {{.c = n[1], .z = {0, 0.9, 0.9}, .off = t * 0.9, .arc = V2{-160, 160}}, {.c = h(0, 0.02, -0.012), .z = {0, 0.45, 1}, .off = 0.008 * hs, .arc = V2{-138, 138}}, {.c = h(0, 0.03, 0.03), .z = {0, 0.12, 1}, .off = 0.009 * hs, .arc = V2{-122, 122}}, {.c = h(0, 0.034, 0.062), .z = {0, 0.05, 1}, .off = 0.014 * hs, .arc = V2{-114, 114}}},
    {.thick = t * 0.8, .rows = 14, .cols = 32, .hem = "hem"});
  // a seam round the root of each ear
  const double big = k.b("ears"), inside = h(0, 0.03, 0)[1];
  k.sides([&](int s) {
    const Vec3 c = v3(h(s * 0.0435, 0.081, 0.0165)), up = Vec3(s * 0.2, 1, -0.1).normalize(), x = Vec3(1, 0, 0).addScaledVector(up, -up.x).normalize(), z = Vec3().crossVectors(x, up);
    const double w = 0.03 * hs * pow(big, 0.9);
    const auto seam = filled(18, [&](int i) {
      const double a = (i / 18.0) * TAU;
      const Vec3 p = c.clone().addScaledVector(x, cos(a) * w).addScaledVector(z, sin(a) * w * 0.78), from(p.x * 0.4, inside, p.z);
      const auto q = k.flesh.hit(from, p.clone().sub(from), 0.3);
      return q ? Vec3(q->clone().addScaledVector(q->clone().sub(v3(h(0, 0.03, 0.02))).normalize(), 0.0095 * hs + t * 0.8)) : p;
    });
    sweep(k.sink("hem"), seam, t * 0.7, k.on("Head"), {.closed = true, .cols = 6});
  });
  // the clasp, and the cord it holds
  const Vec3 at = k.flesh.hit(N.at.clone().addScaledVector(N.ahead, -N.r * 0.5), {0, -0.5, 1}, 0.5).value(), o = Vec3(0, -0.25, 1).normalize(), c = at.clone().addScaledVector(o, t * 2.4);
  const Skin m = k.skinAt(at);
  for (const auto& [a, l] : {V2{0, 1.1}, V2{58, 0.85}, V2{-58, 0.85}}) k.lock(c.clone().addScaledVector(o, t * 0.2), {sin((a * PI) / 180), -cos((a * PI) / 180), -0.1}, {.len = r * 0.42 * l, .wide = r * 0.13, .thick = 0.3, .flat = {cos((a * PI) / 180), sin((a * PI) / 180), 0}, .skin = m, .sink = "metal", .belly = 0.45});
  k.bead("metal", c, r * 0.115, m);
  k.sides([&](int s) {
    k.cord("cord", {c, c.clone().add(Vec3(s * r * 0.3, r * 0.14, -r * 0.03)), c.clone().add(Vec3(s * r * 0.55, r * 0.36, -r * 0.2))}, t * 0.45, m, {.cols = 6});
    k.cord("cord", {c, c.clone().add(Vec3(s * r * 0.08, -r * 0.3, r * 0.06)), c.clone().add(Vec3(s * r * 0.13, -r * 0.62, r * 0.05))}, t * 0.4, m, {.cols = 6});
    k.lock(c.clone().add(Vec3(s * r * 0.13, -r * 0.58, r * 0.05)), {0, -1, 0}, {.len = r * 0.24, .wide = r * 0.06, .thick = 0.9, .skin = m, .points = 3, .sink = "cord"});
  });
}

void satchel(Kit& k) {
  const Anchor& g = k.need("girth");
  const double r = g.r, t = r * 0.06, zc = k.j("Body")[2] - r * 0.1, L = r * 1.08, H = r * 0.9, W = r * 0.34;
  const Skin on = k.on("Body");
  const Vec3 hit = k.flesh.hit({0, k.j("Body")[1] - r * 0.15, zc}, {1, 0, 0}, 1, true).value();
  // it hangs on its left side: x out from the flank, y up along it, z ahead
  const Vec3 lean = Vec3(0.16, 1, 0).normalize(), x = Vec3(1, -0.16, 0).normalize(), z(0, 0, 1), c = hit.clone().addScaledVector(x, W + t * 1.4 + 0.004 * k.b("fur")).add(Vec3(0, -r * 0.2, 0));
  const Mat4 m = Mat4().makeBasis(x, lean, z).setPosition(c);
  const auto at = [&](double a, double b, double d) { return Vec3(Vec3(a, b, d).applyMatrix4(m)); };
  List<Vec3> pressed{hit};
  for (double e : {-1.0, -0.5, 0.5, 1.0}) for (double y : {-0.8, 0.0, 0.7}) pressed.push_back(k.flesh.onto(hit.clone().add(Vec3(0, y * H, e * L)), true).p);
  k.press(pressed, 0.05);
  k.bead("leather", {0, 0, 0}, {1, 1, 1}, on, {.rows = 14, .cols = 24, .warp = [&](Vec3& q) {
    q.multiplyScalar(boxed3(q, 0.62));
    q.x *= 1 + 0.16 * max(0.0, -q.y);
    q.z *= 1 + 0.05 * -q.y;
    q.set(q.x * W, q.y * H, q.z * L).applyMatrix4(m);
  }});
  // the flap: over the top and two thirds down the outside, with a stitched edge
  const auto fl = [&](double u, double f, double d) {
    const double a = f * 1.62, w = L * (1.045 - 0.12 * max(0.0, f - 0.6) * 2.5 * abs(u));
    return f < 0.36 ? at(lerp(-W * 0.8, W * 0.98, f / 0.36) + 0, H * (0.93 + 0.14 * sin((f / 0.36) * PI * 0.75)) + d, u * w) : at(W * (1.08 + 0.14 * sin(((f - 0.36) / 0.64) * PI * 0.8)) + d, H * (0.86 - (a - 0.58) * (1.18 - 0.2 * u * u)), u * w);
  };
  const auto whole = [&](const Vec3&) { return on; };
  const Vec3 behind = at(-W, -H * 0.4, 0);
  sheet(k.sink("flap"), 12, 10, [&](double u, double f, Vec3& out) { out = fl(u * 2 - 1, f, t * 0.7); }, whole, [&](const Vec3& p) { return Vec3(p.clone().sub(behind)); });
  sheet(k.sink("flap"), 12, 10, [&](double u, double f, Vec3& out) { out = fl(u * 2 - 1, f, 0); }, whole, [&](const Vec3& p) { return Vec3(behind.clone().sub(p)); });
  List<Vec3> rim;
  for (int i = 0; i < 13; i++) rim.push_back(fl(-1, i / 12.0, t * 0.35));
  for (int i = 0; i < 7; i++) rim.push_back(fl(-1 + ((i + 1) / 8.0) * 2, 1, t * 0.35));
  for (int i = 0; i < 13; i++) rim.push_back(fl(1, 1 - i / 12.0, t * 0.35));
  k.cord("strap", rim, t * 0.5, on, {.cols = 6});
  // two straps down over it into their buckles
  for (double s : {1, -1}) {
    const double d = s * L * 0.5;
    k.cord("strap", mapped(List<double>{0.3, 0.55, 0.8, 1.02}, [&](double f) { return Vec3(fl(d / L, min(1.0, f), t * 1.1).add(Vec3(0, f > 1 ? -r * 0.14 : 0, 0))); }), Girth(t * 0.35, r * 0.075), on, {.cols = 7, .up = x});
    buckle(k, "metal", {fl(d / L, 0.92, t * 1.5), x}, r * 0.2, Vec3(0, 1, 0), on);
  }
  // what sticks out behind: a map with its seal, and a loaf
  k.cord("paper", {at(0, H * 0.7, -L * 0.62), at(-W * 0.05, H * 1.25, -L * 0.86), at(-W * 0.1, H * 1.72, -L * 1.06)}, r * 0.13, on, {.cols = 12});
  k.cord("strap", {at(-W * 0.1, H * 1.72, -L * 1.06), at(-W * 0.103, H * 1.735, -L * 1.068)}, r * 0.07, on, {.cols = 10});
  sweep(k.sink("seal"), filled(12, [&](int i) {
    const double a = (i / 12.0) * TAU;
    const Vec3 y(0, 0.93, -0.36);
    return Vec3(at(-W * 0.06, H * 1.34, -L * 0.9).addScaledVector(x, cos(a) * r * 0.14).addScaledVector(Vec3().crossVectors(x, y).normalize(), sin(a) * r * 0.14));
  }), r * 0.028, on, {.closed = true, .cols = 6});
  k.bead("bread", at(0, H * 1.02, L * 0.72), {r * 0.17, r * 0.2, r * 0.42}, on, {.rows = 10, .cols = 14, .turn = {-34, 0, 0}});
  // the strap goes over the back and down before the right foreleg, a girth keeps it from swinging
  const auto s = k.strap("strap", {0, g.at.y, zc + r * 0.42}, {0.62, 0, 1}, {.wide = r * 0.2, .thick = t * 0.8, .off = t * 0.5});
  const RingPoint& b = pick(s, 0.86);
  buckle(k, "metal", b, r * 0.23, Vec3().crossVectors(b.n, Vec3(0.62, 0, 1)), k.trunkAt(b.p));
  k.strap("strap", {0, g.at.y, zc - r * 0.05}, {0, 0, 1}, {.wide = r * 0.15, .thick = t * 0.7, .off = t * 0.4});
  for (double e : {1, -1}) k.bead("metal", at(-W * 0.2, H * 0.98, e * L * 0.92), r * 0.075, on, {.rows = 6, .cols = 8});
}

void mask(Kit& k) {
  const double hs = headOf(k.traits), er = 0.0155 * hs * k.b("eyes"), t = 0.0022 * hs;
  const auto h = k.local("Head", hs);
  const Skin s = k.on("Head");
  const Vec3 E = v3(h(0.0385, 0.047, 0.0915)), n0 = Vec3(0.62, 0.12, 1).normalize(), y = Vec3(0, 1, 0).addScaledVector(n0, -n0.y).normalize(), x = Vec3().crossVectors(y, n0);
  constexpr int cols = 32, rows = 5;
  // one half round the eye: from the bridge of the nose, up over the brow to a point at the temple, and under the eye again
  const auto outer = [&](double a) { const double d = (a * 180) / PI, peak = exp(-pow((d - 34) / 24, 2)); return er * (1.95 + 0.95 * peak + 0.75 * exp(-pow((d - 182) / 34, 2)) + 0.25 * exp(-pow((d - 262) / 30, 2))); };
  const auto P = [&](double a, double f) {
    const double l = lerp(er * 1.24, outer(a), f);
    Vec3 p = E.clone().addScaledVector(x, cos(a) * l).addScaledVector(y, sin(a) * l);
    p.x = max(p.x, 0);
    const Vec3 c = v3(h(0, 0.026, min(0.1, (p.z - h(0, 0, 0)[2]) / hs)));
    const Onto q = k.flesh.onto(p);
    Vec3 o = q.n.clone().lerp(p.clone().sub(c).normalize(), 0.5);
    if (p.x == 0) o.x = 0;
    o.normalize();
    return Vec3(q.p.clone().addScaledVector(o, 0.0035 * hs + 0 + 0.004 * hs * (1 - f)));
  };
  const auto pts = filled(cols, [&](int i) { return filled(rows + 1, [&](int j) { return P((double(i) / cols) * TAU, double(j) / rows); }); });
  k.sides([&](int e) {
    const auto M = [&](const Vec3& p) { return Vec3(p.x * e, p.y, p.z); };
    const auto at = [&](double u, double f) { return M(pts[int(fx::round(u * cols)) % cols][int(fx::round(f * rows))]); };
    const Vec3 c = M(E.clone().addScaledVector(n0, -0.05 * hs));
    sheet(k.sink("velvet"), rows, cols, [&](double u, double f, Vec3& out) { out = at(u, f); }, [&](const Vec3&) { return s; }, [&](const Vec3& p) { return Vec3(p.clone().sub(c)); }, true);
    for (int f : {0, 1}) sweep(k.sink("gilt"), mapped(pts, [&](const List<Vec3>& q) { return M(q[f ? rows : 0]); }), t * (f ? 1.15 : 1), s, {.closed = true, .cols = 6});
    // feathers at the temple, fanned back and up
    const Vec3 root = at(34 / 360.0, 0.86);
    for (const auto& [i, l] : {V2{0, 0.086}, V2{1, 0.1}, V2{2, 0.078}}) {
      const Vec3 d = Vec3(e * (0.5 + 0.22 * i), 0.95 - 0.42 * i, -0.75 - 0.1 * i).normalize();
      feather(k, i == 1 ? "light" : "feather", "quill", root.clone().addScaledVector(d, -0.008 * hs), d, l * hs, 0.0135 * hs, Vec3().crossVectors(d, Vec3(e, 0.3, 0.6)), s, 0.12);
    }
    k.bead("jewel", root, {0.0062 * hs, 0.0075 * hs, 0.0062 * hs}, s, {.rows = 7, .cols = 10});
  });
  const auto front = k.flesh.hit(h(0, 0.03, 0.09), {0, 1, 0.35}, 0.3);
  if (front) k.bead("jewel", front->clone().addScaledVector(Vec3(0, 0.9, 0.4), 0.0055 * hs), {0.007 * hs, 0.0055 * hs, 0.009 * hs}, s, {.rows = 7, .cols = 10, .turn = {25, 0, 0}});
  // tied behind the ears with a ribbon
  const auto back = k.strap("ribbon", h(0, 0.03, -0.004), {0, 0.42, 1}, {.wide = 0.012 * hs, .thick = t, .skin = k.skinAt});
  k.sides([&](int e) {
    const Vec3& a = pts[int(fx::round((20 / 360.0) * cols))][rows];
    const Vec3 from(a.x * e, a.y, a.z), to = pick(back, e > 0 ? 0.25 : 0.75).p;
    const Onto m = k.flesh.onto(from.clone().lerp(to, 0.5));
    ribbon(k, "ribbon", {from, m.p.clone().addScaledVector(m.n, t * 1.5), to}, 0.006 * hs, t * 0.5, {double(e), 0.2, 0}, s);
  });
}

void feathercap(Kit& k) {
  const Anchor& a = k.need("hat");
  const double hs = headOf(k.traits), R = 0.047 * hs;
  const Skin s = k.on("Head");
  const Mat4 m = Mat4().makeTranslation(a.at.x, a.at.y - R * 0.16, a.at.z + R * 0.12).multiply(Mat4().makeRotationZ(-0.1)).multiply(Mat4().makeRotationX(0.1));
  const auto at = [&](double x, double y, double z) { return Vec3(Vec3(x * R, y * R, z * R).applyMatrix4(m)); };
  const auto big = [&](List<V2> line) { for (V2& p : line) p = {p[0] * R, p[1] * R}; return line; };
  // narrow across, for it sits between the ears; the crown leans back and has a dent along it
  const auto shape = [](Vec3& p) { p.x *= 0.74; p.z *= p.z > 0 ? 1.3 : 1.05; };
  const auto crown = [&](Vec3& p) {
    shape(p);
    const double h = p.y / R;
    p.z -= R * 0.3 * pow(max(0.0, h), 1.5) * 0.6;
    if (h > 0.7) p.y -= R * 0.22 * exp(-pow(p.x / (R * 0.24), 2)) * min(1.0, (h - 0.7) * 4);
  };
  lathe(k.sink("felt"), big({{0.94, 0}, {0.93, 0.3}, {0.86, 0.66}, {0.7, 0.98}, {0.4, 1.16}, {0.02, 1.2}}), m, s, {.cols = 24, .warp = crown});
  // the brim: down to a beak before, turned up high at the sides and behind
  const auto brim = [&](double lift) {
    return [=](Vec3& p) {
      const double r = hypot(p.x, p.z) / R, c = p.z / (r * R), e = max(0.0, r - 0.94) / 0.5;
      shape(p);
      if (c > 0) p.z += R * 0.85 * e * pow(c, 3);
      p.y += R * e * (c > 0.55 ? lerp(0.35, -0.12, (c - 0.55) / 0.45) : 0.35 + 0.4 * min(1.0, (0.55 - c) / 1)) * 1.1 + lift;
      p.x *= 1 - 0.2 * e;
    };
  };
  lathe(k.sink("felt"), {{0.92 * R, 0}, {1.1 * R, 0}, {1.28 * R, 0}, {1.44 * R, 0}}, m, s, {.cols = 28, .warp = brim(R * 0.07)});
  lathe(k.sink("inner"), {{1.44 * R, 0}, {1.28 * R, 0}, {1.1 * R, 0}, {0.92 * R, 0}}, m, s, {.cols = 28, .warp = brim(0)});
  sweep(k.sink("band"), filled(28, [&](int i) { const double q = (i / 28.0) * TAU; Vec3 p(cos(q) * 1.44 * R, 0, sin(q) * 1.44 * R); brim(R * 0.035)(p); return Vec3(p.applyMatrix4(m)); }), R * 0.05, s, {.closed = true, .cols = 6});
  lathe(k.sink("band"), big({{0.95, 0.06}, {0.985, 0.1}, {0.97, 0.3}, {0.92, 0.34}}), m, s, {.cols = 24, .warp = crown});
  // two feathers in the band at its left side, long and back
  const Vec3 root = at(0.6, 0.3, 0.3), d = Vec3(-0.06, 0.95, -0.8).normalize(), flat(0.5, 0.6, 0.8);
  feather(k, "feather", "quill", root, d, R * 3.3, R * 0.27, flat, s, 0.16);
  feather(k, "light", "quill", root.clone().add(Vec3(R * 0.06, 0, 0)), Vec3(-0.02, 0.62, -1), R * 2.1, R * 0.2, flat, s, 0.1);
  k.bead("metal", root.clone().add(Vec3(R * 0.06, 0, R * 0.04)), {R * 0.08, R * 0.16, R * 0.16}, s, {.rows = 7, .cols = 12});
}

void tailbells(Kit& k) {
  // (more tails than one are tied together where they part)
  const List<Str>& T = k.skel.roles.tail;
  const int i = k.opt("tails") == "one" ? 1 : 0;
  const Vec3 a = v3(k.j(T[i])), b = v3(k.j(T[i + 1])), z = b.clone().sub(a).normalize(), c = a.clone().lerp(b, 0.35);
  const Skin on = k.on(T[i]);
  const auto out = k.flesh.hit(c, {1, 0, 0}, 0.3);
  const double r = out ? out->x : 0.03;
  const auto w = wound(k, "ribbon", c, z, r * (i ? 1.25 : 2), r * 0.62, r * 0.1, on);
  for (double e : {-1, 1}) wound(k, "hem", c.clone().addScaledVector(z, e * r * 0.3), z, r * (i ? 1.27 : 2.02), r * 0.11, r * 0.14, on);
  // the bow on top, its ends down both sides
  const Vec3 up = w[0].n, x(1, 0, 0), p = w[0].p.clone().addScaledVector(up, r * 0.06);
  for (double s : {1, -1}) {
    const auto way = [&](double l, double y, double back) { return Vec3(p.clone().addScaledVector(x, s * l * r * 1.3).addScaledVector(up, y * r * 1.2).addScaledVector(z, back * r)); };
    ribbon(k, "ribbon", {way(0, 0, 0), way(0.55, 0.5, -0.06), way(1.12, 0.52, 0), way(1.2, 0.2, 0.06), way(0.6, 0.02, 0.06), way(0, 0, 0)}, [=](double f) { return r * (0.13 + 0.2 * pow(sin(PI * f), 0.6)); }, r * 0.045, z.clone().cross(x), on);
    ribbon(k, "ribbon", {way(0, 0, 0.05), way(0.5, 0.1, 0.36), way(1.0, -0.3, 0.7), way(1.2, -0.85, 0.86)}, [=](double f) { return r * (0.12 + 0.14 * f); }, r * 0.04, up, on);
  }
  k.bead("ribbon", p, {r * 0.2, r * 0.16, r * 0.24}, on, {.rows = 7, .cols = 10});
  for (double f : {0.44, 0.57}) {
    const RingPoint& q = pick(w, f);
    k.cord("hem", {q.p, q.p.clone().add(Vec3(0, -r * 0.16, 0))}, r * 0.04, on, {.cols = 5});
    bell(k, "bell", "dark", q.p.clone().add(Vec3(0, -r * 0.12, 0)), r * 0.24, on);
  }
}

List<WearDef> wardrobe() {
  List<WearDef> all{
    {.id = "fox-cloak", .label = "Hooded cloak", .about = "A green travelling cloak with its hood up and two holes for the ears, closed at the throat with a leaf of brass. For going where a fox had better not be seen.", .slot = "body",
     .channels = {{"cloth", {"cloth", "#3f6b4c"}}, {"hem", {"cloth", "#d3ab52"}}, {"metal", {"metal", "#c99b45"}}, {"cord", {"braid", "#d3ab52"}}}, .build = hooded},
    {.id = "fox-satchel", .label = "Satchel", .about = "A leather satchel on a long strap, with a map and a loaf sticking out from under its flap.", .slot = "back",
     .channels = {{"leather", {"leather", "#a87444"}}, {"flap", {"leather", "#8d5a34"}}, {"strap", {"leather", "#4a2f1e"}}, {"metal", {"metal", "#c9a45a"}}, {"paper", {"plastic", "#eadfbf"}}, {"seal", {"plastic", "#b23a2c"}}, {"bread", {"felt", "#c98a45"}}}, .build = satchel},
    {.id = "fox-mask", .label = "Masquerade mask", .about = "A half mask of black velvet with a gilt edge and feathers at its corners. Nobody would ever guess.", .slot = "face",
     .channels = {{"velvet", {"felt", "#2c2836"}}, {"gilt", {"metal", "#d0a64a"}}, {"feather", {"felt", "#8c2f4a"}}, {"light", {"felt", "#e2b04a"}}, {"quill", {"plastic", "#d8c7a0"}}, {"ribbon", {"cloth", "#8c2f4a"}}, {"jewel", {"glass", "#b0263e"}}}, .build = mask},
    {.id = "fox-feathercap", .label = "Feathered cap", .about = "A felt cap turned up behind and pointed before, with a pheasant's feather: it robs the rich, and has a hat for it.", .slot = "head",
     .channels = {{"felt", {"felt", "#4f6b35"}}, {"inner", {"felt", "#3a5028"}}, {"band", {"leather", "#6d4327"}}, {"metal", {"metal", "#c9a45a"}}, {"feather", {"felt", "#a8502c"}}, {"light", {"felt", "#e8dcc0"}}, {"quill", {"plastic", "#d8c7a0"}}}, .build = feathercap},
    {.id = "fox-tailbells", .label = "Ribbon and bells", .about = "A red ribbon tied round the brush, with two small bells. So much for stealth.", .slot = "tail",
     .channels = {{"ribbon", {"cloth", "#b23a2c"}}, {"hem", {"cloth", "#e6c25a"}}, {"bell", {"metal", "#d6ac4c"}}, {"dark", {"metal", "#4a3b22"}}}, .build = tailbells},
  };
  for (WearDef& w : CANID_WEAR()) all.push_back(std::move(w));
  return all;
}

// ---- the four a species is made of: its bones, its body, its coat, and whatever else is on it ---------------------------------------------------
Skel skeleton(const Traits& t) { return quadruped(placed(t).j); }

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), fur = k.b("fur"), hs = headOf(k.traits), mz = k.b("muzzle"), jo = k.b("jowl"), fat = 0.0085 * fur;
  f.cell = 0.0112;
  const V3 body = k.j("Body"), loin = k.j("Loin"), hip = k.j("Hips"), chest = k.j("Chest"), arm = k.j("LeftUpperArm"), blade = k.j("LeftBlade");
  const double by = body[1], bz = body[2], ly = loin[1], lz = loin[2], hy = hip[1], hz = hip[2], cy = chest[1], sy = arm[1], sz = arm[2], ey = k.j("LeftForearm")[1], wy = blade[1], wz = blade[2];
  const double keel = min(cy - 0.08, ey + 0.012) - fat;
  const auto deep = [](double top, double low) { return V2{(top + low) / 2, (top - low) / 2}; };
  const auto [y1, r1] = deep(by + 0.058 * w + fat, lerp(keel, by - 0.07, 0.3));
  const auto [y2, r2] = deep(wy + 0.022 * w + fat, keel);
  const auto [y3, r3] = deep(cy + 0.075, keel + 0.03);
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {.p = {0, hy - 0.022, hz - 0.095}, .r = {0.036 * w, 0.048}},
    {.p = {0, hy - 0.016, hz - 0.02}, .r = {0.06 * w + fat, 0.062 + fat, 0.068}},
    {.p = {0, ly - 0.012, lz}, .r = {0.054 * w + fat, 0.056 * w + fat, 0.06 * w + fat}},
    {.p = {0, y1, bz + 0.012}, .r = {0.064 * w + fat, r1}},
    {.p = {0, y2, wz - 0.035}, .r = {0.068 * w + fat, r2}},
    {.p = {0, y3, sz - 0.02}, .r = {0.056 * w + fat, r3}},
    {.p = {0, sy + 0.035, sz + 0.02}, .r = {0.032 * w, 0.045}},
  }, .k = 0.035});
  // a slim neck, that the fur of the throat makes thick
  const V3 n[] = {k.j("Neck1"), k.j("Neck2"), k.j("Neck3")};
  const auto h = k.local("Head", hs);
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Head"}, .keys = {
    {.p = {0, n[0][1] - 0.05, n[0][2] - 0.055}, .r = {0.056 * w + fat, 0.068, 0.085}},
    {.p = {0, n[0][1] - 0.022, n[0][2] + 0.002}, .r = {0.05 * w + 0.016 * fur, 0.05 + 0.006 * fur, 0.07 + 0.012 * fur}},
    {.p = {0, n[1][1] - 0.008, n[1][2] + 0.004}, .r = {0.043 * w + 0.018 * fur, 0.043 + 0.006 * fur, 0.05 + 0.018 * fur}},
    {.p = {0, n[2][1] - 0.004, n[2][2] + 0.002}, .r = {0.04 * w + 0.015 * fur, 0.042 + 0.005 * fur, 0.044 + 0.014 * fur}},
    {.p = h(0, 0.024, 0.008), .r = {0.046 * hs, 0.042 * hs}},
  }, .k = 0.035});
  // the head: a small round skull with wide cheeks, that runs to a point
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.044, 0.032), .r = {0.066 * hs, 0.05 * hs, 0.071 * hs}, .k = 0.028 * hs});
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.028, 0.062), .r = {0.045 * hs, 0.038 * hs, 0.037 * hs}},
    {.p = h(0, 0.021, 0.085 + 0.026 * mz), .r = {0.0325 * hs, 0.028 * hs, 0.028 * hs}},
    {.p = h(0, 0.015, 0.085 + 0.066 * mz), .r = {0.0245 * hs, 0.022 * hs, 0.022 * hs}},
    {.p = h(0, 0.011, 0.085 + 0.104 * mz), .r = {0.0195 * hs, 0.018 * hs, 0.018 * hs}},
  }, .k = 0.026 * hs, .e = 2.3, .cap = 0.8});
  f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = {
    {.p = h(0, -0.004, 0.034), .r = {0.04 * hs, 0.024 * hs}},
    {.p = h(0, -0.013, 0.085 + 0.026 * mz), .r = {0.0265 * hs, 0.018 * hs}},
    {.p = h(0, -0.015, 0.085 + 0.086 * mz), .r = {0.016 * hs, 0.0135 * hs}},
  }, .k = 0.014 * hs, .e = 2.2, .cap = 0.8});
  f.both([&] {
    f.ball({.part = "head", .bone = "Head", .at = h(0.045 * (0.7 + 0.3 * jo), 0.012, 0.036), .r = {0.034 * hs * jo, 0.036 * hs, 0.038 * hs}, .k = 0.028 * hs});
    f.tube({.part = "head", .bones = {"Head"}, .keys = {
      {.p = h(0.012, 0.052, 0.1), .r = 0.008 * hs},
      {.p = h(0.034, 0.066, 0.09), .r = 0.0105 * hs},
      {.p = h(0.056, 0.07, 0.066), .r = 0.0105 * hs},
    }, .k = 0.018 * hs});
    f.dig({.cut = "socket", .at = h(0.039, 0.0475, 0.094), .r = 0.0145 * hs, .k = 0.008 * hs});
    f.ball({.part = "head", .bone = "Head", .at = h(0.041, 0.0285, 0.08), .r = {0.017 * hs, 0.0105 * hs, 0.018 * hs}, .k = 0.014 * hs});
    f.crease({h(0.031, 0.006, 0.084), h(0.0285, 0.0, 0.085 + 0.04 * mz), h(0.02, -0.002, 0.085 + 0.095 * mz)}, 0.006 * hs, -0.0026 * hs);
  });
  f.mouth({.corner = h(0, 0.0, 0.072), .tip = h(0, -0.0045, 0.085 + 0.104 * mz), .open = 9, .gap = 0.0048 * hs});

  legs(k, {.u = 0.74 * (0.85 + 0.15 * w), .paw = 1.02 * k.b("paws"), .bulk = w * 0.92, .fat = fat * 0.9});
  f.finer('y', 0, 0.05, 1.5);
  f.finer('y', h(0, -0.035, 0)[1], h(0, 0.09, 0)[1], 1.6);
  f.finer('z', h(0, 0, 0.055)[2], h(0, 0, 0.22)[2], 1.5);

  // the brush: from a thin root it swells to as thick as the body, and ends in a point
  const List<Str>& tail = k.skel.roles.tail;
  const Vec3 root = v3(k.j(tail[0]));
  const double br = k.b("brush");
  const int T = int(tail.size());
  const V3 last = k.j(tail[T - 1]), prev = k.j(tail[T - 2]);
  auto line = mapped(tail, [&](const Str& b) { return k.j(b); });
  line.push_back({0, last[1] + 1.25 * (last[1] - prev[1]), last[2] + 1.25 * (last[2] - prev[2])});
  const auto R = [&](int i) { return (0.021 + (0.02 + 0.055 * br) * pow(sin(PI * pow(double(i) / T, 1.3)), 1.15)) * (0.72 + 0.28 * fur); };
  const auto all = fans(k.opt("tails"));
  for (size_t i = 0; i < all.size(); i++) {
    const double thin = all.size() > 1 ? 0.78 : 1;
    f.limb(i ? "tail" + std::to_string(i) : Str("tail"), 0.02, [&] {
      List<TubeKey> keys{{.p = {0, hy - 0.004, hz - 0.055}, .r = 0.026}};
      for (int m = 0; m <= T; m++) keys.push_back({fan(line[m], root, all[i][0], all[i][1]), m < T ? R(m) * thin : 0.009 * thin});
      f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = keys, .k = 0.016});
    });
  }
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Placed& at = placed(t);
  const QuadJoints& j = at.j;
  const Str& pat = t.pattern;
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"], &tan = c["tan"], &sign = c["paint"];
  const double hs = at.hs, hy = j.head[0], hz = j.head[1], mz = t.body["muzzle"];
  const bool fore = p.part == "foreleg", hind = p.part == "hindleg", leg = fore || hind, paw = p.part == "paw", face = p.part == "head" || p.part == "muzzle" || p.part == "jaw", tail = p.part == "tail", neck = p.part == "neck", trunk = p.part == "trunk";
  const double X = abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs, out = p.nx * p.side, j1 = face ? 0 : jag(p, 0.06, t.seed), j2 = face ? 0 : jag(p, 0.04, t.seed + 5), ring = fringe(p, 9, t.seed);
  const double back = lerp(j.hips[0] + 0.05, j.fore.blade[0] + 0.03, min(1.0, max(0.0, (p.z - j.hips[1]) / (j.fore.blade[1] - j.hips[1])))), high = (p.y - j.fore.elbow[0]) / (back - j.fore.elbow[0]) + (neck && p.ny < 0 ? -0.35 : 0), down = leg ? 1 - p.y / (fore ? j.fore.elbow[0] : j.hind.knee[0]) : 0;
  // the face: how high the white of the cheek comes, the crown between the ears, and the dark stroke from the eye down to the lips
  const double low = 0.03 - 0.55 * max(0.0, 0.075 - Z) * 0.6 - 0.1 * max(0.0, Z - 0.12) + 0.22 * max(0.0, X - 0.03), white = face ? 1 - edge(Y, low, 0.004) : 0;
  const double tear = face ? 1 - edge(p.from({{0.027 * hs, hy + 0.04 * hs, hz + 0.108 * hs}, {0.0215 * hs, hy + 0.02 * hs, hz + (0.085 + 0.045 * mz) * hs}, {0.0165 * hs, hy + 0.007 * hs, hz + (0.085 + 0.085 * mz) * hs}}, true) / hs, 0.0062 - 0.03 * max(0.0, Z - 0.12), 0.003) : 0;
  const double bib = neck ? 1 - edge(p.round + 30 * j1, -8, 5) : trunk ? max(1 - edge(high + 0.24 * j1, 0.16, 0.04), (1 - edge(high + 0.2 * j2, 0.75, 0.04)) * edge(p.nz + 0.2 * j2, 0.62, 0.05)) : 0;
  p.set(coat);
  if (pat == "red" || pat == "cross") {
    if (tail) p.mix(tan, 0.75 * edge(p.round + 34 * j1, 18, 6)).mix(dark, 0.7 * edge(p.s + 0.07 * ring, 0.5, 0.2) * edge(p.round + 40 * j2, 30, 10)).mix(light, edge(p.s + 0.11 * ring, 0.76, 0.015));
    else if (!face) p.mix(tan, 0.7 * edge(high + 0.26 * j1, 0.82, 0.05)).mix(light, bib).mix(light, leg ? 0.8 * edge(-out, 0.3, 0.3) * (1 - edge(down, -0.12, 0.05)) : 0).mix(dark, leg ? edge(down + 0.16 * ring, 0.16, 0.03) : paw ? 1 : 0);
    else p.mix(tan, 0.6 * (1 - edge(Z + 0.4 * X + 0.01 * fringe(p, 14, 3), 0.09, 0.01)) * edge(Y, 0.055, 0.01)).mix(light, white).mix(dark, 0.9 * tear);
    if (pat == "cross" && !face && !tail) p.mix(dark, 0.9 * max(edge(p.ny + 0.22 * j1, 0.82, 0.04), 1 - edge(abs(p.z - j.fore.blade[1] - 0.02 + 0.03 * j2), 0.038, 0.01)) * (neck || trunk || (leg && down < 0) ? 1 : 0) * (1 - bib));
  } else if (pat == "silver") {
    const double s = strokes(p, 0.045, 0.012, 0.75, 3);
    if (tail) p.mix(light, 0.35 * s).mix(light, edge(p.s + 0.11 * ring, 0.76, 0.015));
    else if (!face) p.mix(light, 0.7 * s * (leg || paw ? 1 - edge(down, 0, 0.1) : 1) * edge(high + 0.3 * j2 - 0.5 * max(0.0, (p.z - j.chest[1]) * 4), 0.35, 0.2)).mix(dark, leg ? edge(down, 0.05, 0.1) : paw ? 1 : 0);
    else p.mix(light, 0.55 * s * edge(Y, 0.03, 0.02) * (1 - edge(Z, 0.11, 0.02))).mix(dark, 0.9 * tear).mix(light, 0.4 * (1 - edge(Y, low - 0.03, 0.004)));
  } else if (pat == "plain") {
    if (tail) p.mix(dark, 0.25 * edge(p.round + 30 * j1, 30, 8));
    else if (!face) p.mix(dark, 0.35 * edge(high + 0.26 * j1, 0.86, 0.05)).mix(light, 0.8 * bib);
    else p.mix(dark, 0.35 * (1 - edge(Z + 0.4 * X + 0.01 * fringe(p, 14, 3), 0.08, 0.01)) * edge(Y, 0.055, 0.01)).mix(light, white).mix(dark, 0.55 * tear);
  } else if (pat == "grizzled") {
    const double s = strokes(p, 0.03, 0.009, 0.7, 3);
    if (tail) p.mix(light, 0.45 * s).mix(tan, 1 - edge(p.round + 26 * j1, -28, 5)).mix(dark, max(edge(p.round + 22 * j1, 62, 5), edge(p.s + 0.09 * ring, 0.84, 0.015)));
    else if (!face) {
      const double cloak = edge(high + 0.24 * j1, leg ? 0.42 : 0.44, 0.03);
      p.set(tan).mix(coat, cloak).mix(light, 0.6 * s * cloak).mix(dark, 0.45 * edge(high + 0.2 * j2, 0.95, 0.04)).mix(light, bib * (neck ? 1 - edge(p.round + 26 * j1, -34, 5) : 1));
      if (leg) p.mix(coat, 0.7 * edge(down + 0.1 * ring, 0.4, 0.04));
      if (paw) p.mix(coat, 0.7);
    } else p.mix(light, 0.45 * s).mix(tan, 0.85 * (1 - edge(Z + 0.2 * X, 0.03, 0.01))).mix(light, white).mix(dark, tear);
  } else if (pat == "sand") {
    if (tail) p.mix(tan, 0.7 * edge(p.round + 30 * j1, 25, 6)).mix(dark, edge(p.s + 0.09 * ring, 0.84, 0.015));
    else if (!face) p.mix(tan, 0.7 * edge(high + 0.26 * j1, 0.84, 0.05)).mix(light, bib).mix(light, leg ? max(edge(-out, 0.1, 0.3), 0.8 * edge(down + 0.14 * ring, 0.2, 0.04)) : paw ? 0.8 : 0);
    else p.mix(tan, 0.5 * (1 - edge(X + 0.004 * ring, 0.011, 0.003)) * edge(Y, 0.03, 0.01)).mix(light, max(1 - edge(Y, low + 0.008, 0.004), 1 - edge(hypot(X - 0.034, (Y - 0.072) * 1.3, Z - 0.088), 0.017, 0.004))).mix(tan, 0.9 * tear);
  } else if (pat == "mask") {
    const double s = strokes(p, 0.03, 0.009, 0.5, 3);
    if (tail) p.mix(dark, max(edge(p.round + 26 * j1, 40, 6), edge(p.s + 0.09 * ring, 0.62, 0.02)));
    else if (!face) p.mix(light, 0.35 * s).mix(light, 0.9 * bib).mix(dark, leg ? edge(down + 0.16 * ring, -0.05, 0.03) : paw ? 1 : 0);
    else p.mix(light, edge(Y, 0.058, 0.004) * (1 - edge(Y, 0.082, 0.006))).mix(dark, max(1 - edge(Y + 0.12 * (0.09 - Z), 0.055, 0.004), 0) * edge(Z - 0.35 * X, 0.048, 0.005)).mix(dark, 0.9 * edge(Z, 0.13, 0.01));
  } else {
    // signs on white: a flame on the brow, a stroke at the eye, drops on the cheeks, and bands on the legs and the tails
    const double flame = face ? 1 - edge(X + 0.0045 * ring, 0.0135 * sin(PI * min(1.0, max(0.0, (Y - 0.05) / 0.045))), 0.003) : 0;
    if (tail) p.mix(sign, edge(p.s + 0.12 * ring, 0.76, 0.015));
    else if (!face) p.mix(tan, 0.6 * edge(high + 0.26 * j1, 0.86, 0.05)).mix(light, bib).mix(sign, leg ? max(1 - edge(abs(down + 0.05 * ring - 0.3), 0.045, 0.02), 1 - edge(abs(down + 0.05 * ring - 0.46), 0.026, 0.02)) : 0).mix(sign, swirl(p.z - j.hind.hip[1] - 0.012, p.y - j.hind.hip[0] + 0.01, 0.052) * edge(out, 0.35, 0.1)).mix(sign, swirl(p.z - j.fore.blade[1] - 0.02, p.y - j.fore.blade[0] + 0.055, 0.046) * edge(out, 0.35, 0.1));
    else p.mix(light, white).mix(sign, max(flame * edge(Z, 0.02, 0.01), 0.95 * (1 - edge(p.from({{0.046 * hs, hy + 0.05 * hs, hz + 0.092 * hs}, {0.062 * hs, hy + 0.056 * hs, hz + 0.074 * hs}, {0.074 * hs, hy + 0.068 * hs, hz + 0.045 * hs}}, true) / hs, 0.0065, 0.003))));
  }
  if (p.cut == "mouth" && (Z > 0.078 + 0.104 * mz || X > lerp(0.034, 0.015, (Z - 0.072) / (0.013 + 0.104 * mz)))) p.cut = {}, p.set(c["nose"]);
  else if (face) p.mix(c["nose"], 0.85 * (1 - edge(abs(p.y - lerp(hy, hy - 0.0045 * hs, (Z - 0.072) / (0.013 + 0.104 * mz))) / hs, 0.0036, 0.003)) * edge(Z, 0.068, 0.006));
  if (p.on == "ear") p.set(pat == "plain" || pat == "marked" ? coat : pat == "sand" ? tan : dark).mix(pat == "marked" ? sign : dark, pat == "plain" ? 0 : edge((p.y - hy) / hs, 0.08 + 0.055 * t.body["ears"], 0.008) * (pat == "sand" ? 0 : 1));
  if (p.on == "earIn") p.set(c["earIn"]).mix(dark, pat == "sand" || pat == "plain" || pat == "marked" ? 0 : 0.85 * edge((p.y - hy) / hs, 0.075 + 0.092 * t.body["ears"], 0.008));
  if (p.on == "fluff") p.set(light);
}

void parts(Kit& k) {
  const double hs = headOf(k.traits), mz = k.b("muzzle"), fur = k.b("fur"), jo = k.b("jowl");
  const auto h = k.local("Head", hs);
  eyes(k, {.at = h(0.0385, 0.047, 0.0915), .r = 0.0155 * hs * k.b("eyes"), .dir = {0.55, 0.0, 1}, .iris = 0.95, .pupil = 0.46, .shape = "slit", .lid = 22, .slant = -11});
  nose(k, h(0, 0.02, 0.091 + 0.112 * mz), 0.0132 * hs);
  const double big = k.b("ears");
  const bool round = k.opt("ears") == "round";
  const auto e = [&](double x, double y, double z) { return h(0.043 + x * big, 0.074 + y * big, 0.018 + z * big); };
  k.ear({.line = {h(0.04, 0.062, 0.022), e(0.015, 0.045, -0.008), e(0.034, 0.108, -0.006)}, .face = {0.42, 0.05, 1}, .wide = [=](double v) { return 0.04 * pow(big, 0.9) * hs * (round ? pow(sin(PI * (0.22 + 0.72 * v)), 0.6) : pow(1 - v, 0.72) * (0.86 + 0.75 * v)); }, .cup = 0.75, .thick = 0.011 * hs, .rows = 12});
  k.sides([&](int s) {
    for (const auto& [x, z, l] : {V3{-0.013, 0.008, 0.055}, V3{0.0, 0.012, 0.068}, V3{0.013, 0.008, 0.05}}) k.lock(h(s * (0.042 + x * big), 0.069, 0.017 + z * 0.6), {s * (0.3 + 7 * x), 1, 0.0}, {.len = l * big * hs, .wide = 0.0085 * hs * big, .thick = 0.4, .flat = {1, 0, 0}, .skin = k.on(s > 0 ? "LeftEar" : "RightEar"), .points = 4, .on = "fluff"});
  });
  mouth(k, {.hs = hs * 0.72, .tip = (0.085 + 0.104 * mz) / 0.72, .corner = 0.078 / 0.72, .y = 0.002, .drop = 0.006, .wide = 0.0132 / 0.72, .end = 0.0092 / 0.72, .fang = 0.9});
  pawClaws(k, 0.74 * 1.02 * k.b("paws"), 0.016);
  if (fur > 0.15) {
    const double g = 0.85 + 0.15 * fur;
    const auto L = [&](double x) { return x * (0.35 + 0.65 * fur); };
    // the cheeks: white points that stand out to the sides and make the face a triangle
    k.sides([&](int s) {
      for (int i = 0; i < 5; i++) {
        const double f = i / 4.0;
        const Onto at = k.flesh.onto(h(s * lerp(0.08, 0.052, f), lerp(0.045, -0.03, f), lerp(0.012, 0.036, f)));
        k.lock(at.p, {s * lerp(1, 0.55, f), lerp(-0.05, -0.75, f), lerp(-0.6, -0.4, f)}, {.len = L(lerp(0.044, 0.058, sin(PI * f)) * hs * jo), .wide = 0.018 * hs * g, .thick = 0.4, .droop = 0.12, .flat = {0, 1, -0.4}, .skin = k.on("Head")});
      }
    });
    using Q = const ShagAt&;
    const ShagOptions o{.wide = 0.02 * g, .thick = 0.42, .droop = 0.1, .points = 4, .gap = 0.033, .rise = 0.22, .vary = 0.4};
    ShagOptions ruff = o, coat = o, belly = o, trousers = o, brush = o;
    ruff.len = L(0.078), ruff.way = [](const Vec3&, const Vec3& m) { return Vec3(m.x * 0.3, m.y > 0.25 ? 0 : -1, m.y > 0.25 ? -1 : -0.4); };
    k.shag([](Q q) { return q.part == "neck" && q.s > 0.08 && q.s < 0.88 ? (q.n.y > 0.3 ? 0.7 : 1) : q.part == "trunk" && q.s > 0.86 && q.n.z > 0.3 ? 1 : 0; }, ruff);
    coat.len = L(0.05), coat.gap = 0.042, coat.rise = 0.1, coat.way = [](const Vec3&, const Vec3& m) { return Vec3(0, m.y > 0.6 ? 0 : -0.35, -1); };
    if (fur > 1.25) k.shag([](Q q) { return q.part == "trunk" && q.s > 0.1 && q.s < 0.88 && q.round > -30 ? 0.6 : 0; }, coat);
    belly.len = L(0.036), belly.wide = 0.015 * g, belly.way = [] { return Vec3(0, -0.5, -1); };
    k.shag([](Q q) { return q.part == "trunk" && q.s > 0.3 && q.round < -50 ? 0.7 : 0; }, belly);
    trousers.len = L(0.048), trousers.wide = 0.016 * g, trousers.way = [] { return Vec3(0, -1, -0.35); };
    k.shag([](Q q) { return (q.part == "hindleg" && q.s < 0.42 && q.n.z < -0.35) || (q.part == "foreleg" && q.s > 0.22 && q.s < 0.45 && q.n.z < -0.5) ? 0.9 : 0; }, trousers);
    // the brush in big clumps that all run to its end
    const double many = k.opt("tails") == "one" ? 1 : 1.35;
    brush.thick = 0.36, brush.rise = 0.07, brush.droop = 0, brush.vary = 0.35, brush.belly = 0.4;
    brush.len = L(0.06), brush.wide = 0.021 * g, brush.gap = 0.036 * many;
    k.shag([](Q q) { return q.part == "tail" && q.s > 0.1 && q.s < 0.36 ? 1 : 0; }, brush);
    brush.len = L(0.1), brush.wide = 0.031 * g, brush.gap = 0.048 * many;
    k.shag([](Q q) { return q.part == "tail" && q.s >= 0.36 ? 1 : 0; }, brush);
  }
}

// ---- its clips ---------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
OwnClips clips() {
  OwnClips all = canidClips({.sit = 82, .sitRound = 150, .lie = 14, .curl = 0, .more = thick});
  all.take({
    // (a tail of seven bones swings further than one of five: some of it is taken off again)
    {"Trot", over("Trot", [](APose& p, double, double u) { p.tail({.at = u, .turns = 0.4, .dip = -1.5}); })},
    {"Canter", over("Canter", [](APose& p, double, double u) { p.tail({.at = u, .turns = 0.4, .dip = -4.5}); })},
    {"Run", over("Run", [](APose& p, double, double u) { p.tail({.up = -8, .at = u, .turns = 0.45, .dip = -6}); })},
    {"Jump", over("Jump", [](APose& p, double t) { p.tail({.up = -12 * hold(t, 0.4, 0.6, 0.7, 1)}); })},
    {"Stretch", over("Stretch", [](APose& p, double t) { p.tail({.up = -10 * hold(t, 0.1, 0.8, 1.3, 1.9), .curl = -14 * hold(t, 0.1, 0.8, 1.3, 1.9)}); })},
    {"Scared", over("Scared", [](APose& p, double, double, const A& a) { p.tail({.up = 34 + 0.45 * thick(a.body), .curl = 52, .sweep = 34}); })},
    // (a fan of tails is laid over to the upper side, or half of them would be in the ground)
    {"Die", over("Die", [](APose& p, double t, double, const A& a) { spare(p, a, ramp(t, 0.1, 0.8)); })},
    {"Dead", over("Dead", [](APose& p, double, double, const A& a) { spare(p, a, 1); })},
    // three short barks, high and hoarse
    {"Call", own("Bark", "voice", 1.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const auto k = [&](double at) { return hold(t, at, at + 0.06, at + 0.09, at + 0.24); };
      const double b = k(0.2) + k(0.55) + 0.9 * k(0.9), on = hold(t, 0.02, 0.2, 1.1, 1.5);
      p.neck({.up = 9 * on + 3 * b}).head({.up = 7 * on + 5 * b});
      p.z += 0.045 * b;
      p.up += 3 * on;
      p.jaw(4 * on + 24 * b);
      p.spine({.arch = -5 * b});
      p.ears({.back = 6 * on + 16 * b});
      p.tail({.up = 5 * on, .dip = 1.5 * b});
      p.blink(0.5 * b);
    }, {.marks = {{"call", 0.22}}})},
    {"Scream", own("Scream", "voice", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the whole of it goes into the voice: feet braced, throat out straight, the jaws as wide as they go
      const double w = hold(t, 0, 0.35, 0.4, 0.62), k = hold(t, 0.45, 0.72, 1.7, 2.2), s = wave(t * 9) * k;
      p.y += -0.05 * w - 0.12 * k;
      p.z += -0.09 * w + 0.07 * k;
      p.up += -4 * w + 3 * k;
      p.shift("F", {.out = 0.07 * k, .ahead = 0.1 * k});
      p.shift("H", {.out = 0.05 * k, .ahead = -0.06 * k});
      p.spine({.arch = 14 * w - 11 * k});
      p.neck({.up = 10 * w - 16 * k}).head({.up = -9 * w + 28 * k + 1.2 * s, .tilt = 2 * s});
      p.jaw(6 * w + 42 * hold(t, 0.5, 0.72, 1.55, 1.9) + 1.5 * s);
      p.turn("Tongue", -9 * k);
      p.ears({.back = 20 * w + 46 * k, .out = 12 * k});
      p.tail({.up = -4 * k, .wave = 3 * k, .at = t * 4});
      p.blink(max(0.85 * k, 0.3 * w));
    }, {.marks = {{"call", 0.6}}})},
    {"Listen", own("Listen", "stand", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // something under the snow: the head goes over to one side and to the other until both ears have it, one paw up
      const double l = keys(t, {{0, 0}, {0.5, 0}, {0.85, 1}, {2, 1}, {2.35, -1}, {3.7, -1}, {4.2, 0}, {5, 0}}), paw = hold(t, 0.4, 0.9, 4, 4.5);
      p.neck({.up = 8, .left = 9 * l}).head({.up = -17 + 3 * wave(u * 2), .left = 5 * l, .tilt = -24 * l});
      p.up += 1.5;
      p.x += -0.035 * paw;
      p.leg("FL", {.up = 0.24 * paw, .ahead = 0.06 * paw, .flat = 1 - paw, .curl = 34 * paw, .flex = 66 * paw});
      p.ears({.back = -12}).ears({.turn = 34 * hold(t, 1.1, 1.2, 1.6, 1.75)}, 'L').ears({.turn = 34 * hold(t, 2.7, 2.8, 3.2, 3.35)}, 'R');
      p.breathe(u * 3, 0.5);
      p.tail({.up = 5, .wave = 3, .at = u});
      p.blink(blinks(t, 2.15, 4.4));
    })},
    {"MousePounce", own("Pounce into the snow", "fight", 3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double up0 = 0.95, fly = 0.52, down0 = up0 + fly, high = min(1.08, (9.81 * fly * fly) / 8 / a.leg), v = min(1.0, max(0.0, (t - up0) / fly)), rise = 4 * v * (1 - v) * high;
      const double ear = hold(t, 0.02, 0.2, 0.5, 0.7), low = hold(t, 0.42, 0.8, 0.86, 0.96), dig = hold(t, down0 - 0.02, down0 + 0.1, 2.3, 2.7), rum = hold(t, down0 + 0.1, down0 + 0.25, 2.1, 2.3), air = hold(t, up0 - 0.13, up0 - 0.02, down0 - 0.03, down0 + 0.05);
      // it listens, gathers, and goes up off its hind legs; over the top it turns down nose first onto its forepaws
      p.neck({.up = 8 * ear}).head({.up = -26 * ear, .tilt = 20 * hold(t, 0.1, 0.24, 0.38, 0.5)});
      p.ears({.back = -12 * ear + 14 * air});
      p.y += -0.27 * low + rise;
      p.z += -0.06 * low + 0.12 * hold(t, up0, up0 + 0.3, 2.3, 2.8);
      p.up += keys(t, {{0.45, 0}, {0.8, 8}, {up0, 36}, {up0 + 0.17, 28}, {up0 + 0.33, -20}, {down0, -52}, {down0 + 0.15, -25}, {down0 + 0.4, -14}, {2.2, -13}, {2.7, 0}});
      p.spine({.arch = 16 * low + keys(t, {{up0, 0}, {up0 + 0.08, -14}, {up0 + 0.27, 30}, {down0 - 0.05, 16}, {down0 + 0.2, 6}, {2.5, 0}})});
      const double tuck = hold(t, up0 - 0.06, up0 + 0.08, up0 + 0.2, down0 - 0.1), reach = ramp(t, up0 + 0.22, down0 - 0.06);
      p.leg("F", {.out = 0.03 * dig, .up = rise, .ahead = 0.16 * dig, .free = air, .joints = {14 * tuck + 46 * reach, 62 * tuck + 6 * reach, -78 * tuck, -20 * tuck - 10 * reach}});
      const double kick = hold(t, up0 - 0.05, up0 + 0.05, up0 + 0.1, up0 + 0.26), trail = ramp(t, up0 + 0.14, down0 - 0.1);
      p.leg("H", {.out = 0.05 * dig, .up = rise, .tip = 34 * hold(t, up0 - 0.12, up0 - 0.01, up0, up0 + 0.06), .free = hold(t, up0, up0 + 0.09, down0 + 0.02, down0 + 0.2), .joints = {-44 * kick + 6 * trail, 26 * kick - 26 * trail, -26 * kick + 22 * trail, -30}});
      p.muzzle = {.k = dig, .y = 0.005 + 0.05 * max(0.0, wave(t * 2.6)) * rum, .pitch = -72};
      p.neck({.left = 13 * wave(t * 1.9) * rum}).head({.left = 8 * wave(t * 1.9 + 0.1) * rum, .tilt = 10 * wave(t * 1.3) * rum});
      p.shift("FL", {.up = 0.1 * max(0.0, wave(t * 4 + 0.25)) * rum, .ahead = 0.14 * wave(t * 4) * rum}).shift("FR", {.up = 0.1 * max(0.0, -wave(t * 4 + 0.25)) * rum, .ahead = -0.14 * wave(t * 4) * rum});
      p.jaw(22 * hold(t, down0 - 0.16, down0 - 0.04, down0, down0 + 0.08) + 6 * hold(t, 2.1, 2.2, 2.8, 2.98) + 7 * max(0.0, wave(t * 3.5)) * hold(t, 2.5, 2.6, 2.8, 2.95));
      p.neck({.up = 12 * hold(t, 2.4, 2.65, 2.75, 3)});
      p.tail({.up = keys(t, {{0.42, 0}, {0.8, 20}, {up0, 40}, {up0 + 0.15, 14}, {up0 + 0.35, 24}, {down0 + 0.05, 34}, {down0 + 0.3, 18}, {2.2, 14}, {2.8, 0}}), .curl = 26 * hold(t, up0 + 0.25, down0, down0 + 0.1, 2.1), .wave = 7 * rum, .at = t * 2});
      p.blink(max(blinks(t, 0.3, 2.75), 0.8 * hold(t, down0 - 0.06, down0, down0 + 0.1, down0 + 0.3)));
    }, {.tempo = false, .marks = {{"leap", 0.95}, {"land", 1.47}, {"up", 2.4}}})},
    {"CarryPrey", own("Trot off with its prey", "move", "trot", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.7);
      p.neck({.up = 13}).head({.up = -5});
      stride(p, a.gaits["trot"], u, {.much = 0.92});
      p.level(0.6);
      p.jaw(15);
      p.ears({.back = 4 + 5 * wave(u * 2)});
      p.tail({.up = 4, .wave = 5, .at = u, .turns = 0.4, .dip = 1.2});
    }, {.speed = 0.92})},
    // the look back over its shoulder before it is gone
    {"LookBack", own("Look back", "stand", 3.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = keys(t, {{0.1, 0}, {0.65, 1.05}, {0.9, 1}, {2.3, 1}, {2.9, 0}}), grin = hold(t, 1, 1.3, 2, 2.4);
      p.spine({.left = 26 * k});
      p.neck({.up = 9 * k, .left = 62 * k}).head({.up = -4 * k, .left = 38 * k, .tilt = 9 * k});
      p.x += 0.03 * k;
      p.jaw(8 * grin + 2 * wave(t * 3) * grin);
      p.ears({.back = -10 * k + 10 * grin});
      p.tail({.up = 5 * k, .left = 12 * k, .wave = 10 * hold(t, 1.1, 1.4, 1.9, 2.5), .at = t * 1.6});
      p.blink(max(blinks(t, 0.4, 2.45), 0.55 * grin));
    })},
  });
  return all;
}

SpeciesDef fox() {
  return {
    .id = "fox",
    .label = "Fox",
    .about = "Small, light and quick, with a pointed face between great ears, black stockings and a tail as big as itself. With its kin from the ice to the desert.",
    .group = "forest",
    .plan = "quadruped",
    .scale = 0.75,
    .sliders = {
      {"legs", {"Legs", 0.65, 1.3}},
      {"trunk", {"Length", 0.8, 1.25}},
      {"bulk", {"Bulk", 0.75, 1.5}},
      {"neck", {"Neck", 0.5, 1.7}},
      {"head", {"Head", 0.8, 1.4}},
      {"muzzle", {"Muzzle", 0.55, 1.2}},
      {"jowl", {"Cheeks", 0.7, 1.5}},
      {"ears", {"Ears", 0.45, 1.9}},
      {"eyes", {"Eyes", 0.8, 1.4}},
      {"paws", {"Paws", 0.8, 1.4}},
      {"tail", {"Tail", 0.6, 1.25}},
      {"brush", {"Brush", 0.4, 1.4}},
      {"fur", {"Fur", 0, 1.7}},
    },
    .options = {{"tails", {"Tails", {"one", "three", "five"}}}, {"ears", {"Ears", {"pointed", "round"}}}},
    .patterns = {"red", "silver", "cross", "plain", "grizzled", "sand", "mask", "marked"},
    .colors = {{"coat", "#cf6a26"}, {"dark", "#2a201e"}, {"light", "#f6eee0"}, {"tan", "#a94a1c"}, {"eyes", "#d98a1f"}, {"nose", "#1d1716"}, {"earIn", "#d8b8a4"}, {"mouth", "#53222a"}, {"paint", "#c23a2e"}},
    .breeds = {
      {"red", {.label = "Red fox", .about = "The one everybody knows, from the hedge and from the fables."}},
      {"silver", {.label = "Silver fox", .about = "Black, frosted with silver, the tip of its tail white.", .body = {{"fur", 1.2}, {"brush", 1.12}, {"jowl", 1.05}}, .pattern = "silver", .colors = {{"coat", "#34343b"}, {"dark", "#1b1a1f"}, {"light", "#e4e6ea"}, {"tan", "#4a4a52"}, {"eyes", "#e0a52c"}, {"earIn", "#6d6769"}}}},
      {"arctic", {.label = "Arctic fox", .about = "Round and white, with short ears, short legs and fur to its toes.", .size = 0.85, .body = {{"fur", 1.6}, {"bulk", 1.42}, {"legs", 0.74}, {"trunk", 0.92}, {"muzzle", 0.7}, {"ears", 0.55}, {"jowl", 1.35}, {"head", 1.02}, {"paws", 1.2}, {"brush", 1.2}, {"tail", 0.88}, {"neck", 0.85}}, .options = {{"ears", "round"}}, .pattern = "plain", .colors = {{"coat", "#f1efe9"}, {"dark", "#c3c6cb"}, {"light", "#ffffff"}, {"tan", "#d6d3cc"}, {"eyes", "#c98a35"}, {"earIn", "#d8c4ba"}}, .manner = {.tail = 5}}},
      {"fennec", {.label = "Fennec", .about = "The smallest of them all, with the largest ears: it hears a beetle under the sand.", .size = 0.56, .body = {{"fur", 0.75}, {"bulk", 0.94}, {"legs", 0.9}, {"trunk", 0.86}, {"muzzle", 0.68}, {"ears", 1.85}, {"eyes", 1.3}, {"jowl", 1}, {"head", 1.16}, {"paws", 0.95}, {"tail", 0.76}, {"brush", 0.78}, {"neck", 0.85}}, .pattern = "sand", .colors = {{"coat", "#e3bf88"}, {"dark", "#4a3527"}, {"light", "#fbf3e3"}, {"tan", "#cf9f62"}, {"eyes", "#3d2415"}, {"earIn", "#ecc9b0"}}, .manner = {.tempo = 1}}},
      {"grey", {.label = "Grey fox", .about = "Pepper and salt with rusty sides and a black stripe down its tail: the one that climbs trees.", .size = 0.95, .body = {{"fur", 0.85}, {"legs", 0.9}, {"bulk", 1.05}, {"muzzle", 0.85}, {"ears", 0.8}, {"tail", 0.96}, {"brush", 0.9}, {"jowl", 1.05}}, .pattern = "grizzled", .colors = {{"coat", "#81807f"}, {"dark", "#262426"}, {"light", "#f0ebe0"}, {"tan", "#c1713a"}, {"eyes", "#8a5a2a"}}}},
      {"bateared", {.label = "Bat-eared fox", .about = "A slight insect hunter in a black mask, under ears as long as its face.", .size = 0.8, .body = {{"fur", 0.65}, {"bulk", 0.86}, {"legs", 1.12}, {"muzzle", 0.8}, {"ears", 1.55}, {"head", 1}, {"jowl", 0.85}, {"tail", 0.8}, {"brush", 0.85}, {"trunk", 0.92}}, .options = {{"ears", "round"}}, .pattern = "mask", .colors = {{"coat", "#a89472"}, {"dark", "#241f1f"}, {"light", "#ece0c6"}, {"tan", "#8a7654"}, {"eyes", "#6b3f1d"}, {"earIn", "#d9c0aa"}}, .manner = {.tempo = 1}}},
      {"spirit", {.label = "Spirit fox", .about = "White with red signs on its brow, and with more tails the older it grows.", .size = 1.15, .body = {{"fur", 1.1}, {"bulk", 0.88}, {"legs", 1.18}, {"neck", 1.18}, {"muzzle", 1.06}, {"ears", 1.2}, {"tail", 1.1}, {"brush", 0.95}}, .options = {{"tails", "three"}}, .pattern = "marked", .colors = {{"coat", "#f3efe8"}, {"dark", "#3a2f3a"}, {"light", "#ffffff"}, {"tan", "#e3dbd0"}, {"eyes", "#d8a62e"}, {"earIn", "#e6b9ae"}, {"paint", "#c23a2e"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = 9,
    .lidShut = 106,
    .flesh = flesh,
    .paint = paint,
    .parts = parts,
    // (hardly any white shows in a wild dog's eye)
    .channels = {{"eyeWhite", {"eye", "#43291c"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.01 && y > k.j("Head")[1] - 0.09 ? 2.0 : 1.0; },
    .manner = {.neck = 2, .head = -4, .tail = -3, .tailRun = 20, .wag = 4, .wagRate = 0.4, .graze = 64, .tempo = 1.1},
    // (carried a little lower than a dog: the forelegs of these are short, and a knee that is pulled straight snaps)
    .gaits = {{"gallop", {.time = 0.46, .carry = -0.09, .arch = {.much = 32, .at = 0.93}}}},
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_fox() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::fox());
}
}  // namespace fx
