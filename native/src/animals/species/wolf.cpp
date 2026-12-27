#include "../../core/prims.h"
#include "../canids.h"
#include "../clips/fight.h"
#include "../clips/quadruped.h"
#include "../gait.h"
#include "../kit.h"
#include "../paint.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace canids;
using namespace quadruped_clips;

/** A grey wolf's bones as it stands, in metres: 80 cm at the withers, the head held no higher than the back. */
constexpr YZ HEAD{0.775, 0.45};
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.675, 0}, .loin = {0.685, -0.13}, .hips = {0.675, -0.275}, .chest = {0.655, 0.13},
    .neck = {{0.7, 0.27}, {0.73, 0.335}, {0.755, 0.395}}, .head = HEAD, .jaw = {HEAD[0] - 0.006, HEAD[1] + 0.045},
    .tail = {{0.7, -0.4}, {0.655, -0.475}, {0.575, -0.52}, {0.485, -0.54}, {0.395, -0.545}, {0.31, -0.535}, {0.24, -0.515}},
    .fore = {.x = 0.092, .foot = 0.082, .blade = {0.745, 0.2}, .shoulder = {0.525, 0.315}, .elbow = {0.415, 0.215}, .wrist = {0.165, 0.232}, .ball = {0.03, 0.268}},
    .hind = {.x = 0.09, .foot = 0.092, .hip = {0.605, -0.315}, .knee = {0.405, -0.205}, .hock = {0.215, -0.425}, .ball = {0.03, -0.375}},
    .eye = {0.0405, HEAD[0] + 0.049, HEAD[1] + 0.112}, .ear = {{0.055, HEAD[0] + 0.082, HEAD[1] + 0.022}, {0.07, HEAD[0] + 0.12, HEAD[1] + 0.012}, {0.08, HEAD[0] + 0.16, HEAD[1] + 0.01}},
  };
  return q;
}
/** The head is drawn half as big again as it is. */
double headOf(const Traits& t) { return 1.5 * t.body["head"] * (1 + 0.2 * t.toon); }
/** The back falls away behind, as a hyena's: everything behind the shoulders lower, the hind legs shorter. */
QuadJoints fall(QuadJoints q, double s) {
  if (!s) return q;
  const auto down = [&](YZ& p) { p[0] = p[0] * lerp(1, 1 - 0.24 * s, min(1.0, max(0.0, (0.2 - p[1]) / 0.42))); };
  for (YZ* p : {&q.body, &q.loin, &q.hips, &q.hind.hip, &q.hind.knee, &q.hind.hock}) down(*p);
  for (YZ& p : q.tail) down(p);
  return q;
}
/** Where things are on this one. */
struct Placed { double hs; QuadJoints j; };
const Placed& placed(const Traits& t) {
  return t.kept.get<Placed>([&] {
    const auto& b = t.body;
    return Placed{headOf(t), shaped(fall(JOINTS(), b["slope"]), {.legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = b["tail"], .head = headOf(t), .wide = 0.72 + 0.28 * b["bulk"]})};
  });
}

/** Its tail hangs; to lie level behind a wolf that sits it has to come up by so much. */
const TailWays& TAIL() { static const TailWays t{.sit = 84, .sitRound = 110, .lie = 24, .curl = 62}; return t; }
/** The breath in, the head thrown slowly up, the long note with the throat straight, and the head let down again. */
void howl(APose& p, double t) {
  const double breath = hold(t, 0.1, 0.55, 0.7, 1.05), k = keys(t, {{0.6, 0}, {1.35, 1.04}, {1.8, 0.97}, {3.2, 1.03}, {4.1, 0.94}, {4.9, 0.1}, {5.4, 0}}), note = hold(t, 0.95, 1.4, 3.7, 4.25);
  p.neck({.up = -9 * breath + 34 * k}).head({.up = -8 * breath + 32 * k + 0.5 * wave(t * 5.5) * note, .tilt = 3 * wave(t * 0.4) * note});
  p.up += 4 * k;
  p.z -= 0.03 * k;
  p.spine({.arch = 7 * breath - 9 * k + 6 * ramp(t, 2, 4) * k});
  p.jaw(7 * breath + 17 * note + 4 * wave(t * 0.62) * note + 1.2 * wave(t * 5.5) * note);
  p.ears({.back = 30 * k, .out = 5 * k});
  p.blink(max(note, blinks(t, 0.3, 4.95)));
  p.tail({.up = 5 * k + 3 * ring(t - 4.5, 1.2, 0.8) * ramp(t, 4.4, 4.6)});
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
/** A long bone with its two knobs at both ends, from `a` to `b`. */
void bone(Kit& k, const Vec3& a, const Vec3& b, double r, const Skin& skin, const Vec3& flat) {
  k.cord("bone", {a, a.clone().lerp(b, 0.5), b}, r, skin, {.cols = 7});
  for (const Vec3& e : {a, b}) for (double s : {1, -1}) k.bead("bone", e.clone().addScaledVector(flat, s * r * 0.95), r * 1.3, skin, {.rows = 6, .cols = 8});
}
/** The point of a ring so far round it. */
const RingPoint& pick(const List<RingPoint>& ring, double f) { return ring[int(fx::round(double(ring.size()) * f))]; }

void bonecollar(Kit& k) {
  const Anchor& a = k.need("neck");
  const double r = a.r, t = r * 0.1;
  const auto out = k.strap("cord", a.at, a.ahead, {.wide = r * 0.2, .thick = t, .cols = 40, .round = true, .skin = k.skinAt});
  const int n = int(out.size());
  k.strap("cord", a.at.clone().addScaledVector(a.ahead, r * 0.26), a.ahead, {.wide = r * 0.12, .thick = t * 0.8, .round = true, .skin = k.skinAt});
  const auto spot = [&](double f) {
    const double g = f * n, e = g - floor(g);
    const int i = int(floor(g)) % n;
    return RingPoint{out[i].p.clone().lerp(out[(i + 1) % n].p, e), out[i].n.clone().lerp(out[(i + 1) % n].n, e).normalize()};
  };
  const auto down = [](const RingPoint& q) { return Vec3(Vec3(q.n.x * 0.16, -1, 0.04).normalize()); };
  const auto ahead = [](const RingPoint& q) { return Vec3(Vec3(q.n.x, 0, 0.35 + 0.65 * (1 - abs(q.n.x))).normalize()); };
  // (the bib is parted for what hangs before it)
  const auto rows = filled(13, [&](int i) { return spot(0.23 + 0.54 * (i / 12.0)); });
  under(k, mapped(rows, [&](const RingPoint& q, int i) { return mapped(List<double>{0, 0.3, 0.6, 0.9}, [&](double h) { return Vec3(q.p.clone().addScaledVector(down(q), r * h * lerp(0.7, 1.15, 1 - std::abs(i - 6) / 6.0))); }); }),
    mapped(rows, [&](const RingPoint& q) { return List<Vec3>(4, ahead(q)); }));
  // round the front half a fang, a bone, a fang; the longest in the middle, with a bead at the root of each
  for (int i = 0; i <= 12; i++) {
    if (i == 6) continue;
    const double f = 0.23 + 0.54 * (i / 12.0), mid = 1 - std::abs(i - 6) / 6.0, len = r * lerp(0.42, 0.72, mid);
    const RingPoint q = spot(f);
    const Vec3 d = down(q), o = ahead(q), x = Vec3().crossVectors(d, o).normalize(), at = q.p.clone().addScaledVector(q.n, t * 0.15).addScaledVector(o, t * 0.6);
    const Skin s = k.skinAt(q.p);
    k.bead(i % 4 < 2 ? "bead" : "red", at.clone().addScaledVector(d, r * 0.1), r * 0.085, s, {.rows = 6, .cols = 8});
    if (i % 2) bone(k, at.clone().addScaledVector(d, r * 0.22), at.clone().addScaledVector(d, len + r * 0.12), r * 0.042, s, x);
    else k.spike("bone", {at.clone().addScaledVector(d, r * 0.13), at.clone().addScaledVector(d, len * 0.6).addScaledVector(o, r * 0.05), at.clone().addScaledVector(d, len * 1.05).addScaledVector(o, -r * 0.02)}, r * 0.082, s, {.tip = 0.06, .steps = 6});
  }
  // the disc before the breast with an eye cut into it, three feathers under it
  const RingPoint q = spot(0.5);
  const Vec3 d = down(q), c = q.p.clone().addScaledVector(d, r * 0.36).add(Vec3(0, 0, r * 0.1)), y = d.clone().negate(), z = Vec3(0, 0, 1).addScaledVector(d, -d.z).normalize(), x = Vec3().crossVectors(y, z);
  const Skin s = k.skinAt(q.p);
  const Mat4 m = Mat4().makeBasis(x, z, x.clone().cross(z)).setPosition(c);
  const double R = r * 0.3;
  lathe(k.sink("bone"), turned({{0.001, R * 0.14}, {R * 0.5, R * 0.16}, {R * 0.86, R * 0.12}, {R, 0}, {R * 0.86, -R * 0.12}, {0.001, -R * 0.14}}), m, s, {.cols = 20});
  for (const V2& e : {V2{0.68, 0.05}, V2{0.34, 0.06}}) k.cord("cord", filled(13, [&](int i) { return Vec3(c.clone().addScaledVector(x, cos((i / 12.0) * TAU) * R * e[0]).addScaledVector(y, sin((i / 12.0) * TAU) * R * e[0] * 0.98).addScaledVector(z, R * 0.15)); }), R * e[1], s, {.cols = 5});
  k.bead("red", c.clone().addScaledVector(z, R * 0.14), R * 0.17, s, {.rows = 6, .cols = 10});
  k.cord("cord", {q.p.clone().addScaledVector(q.n, t * 0.4), c.clone().addScaledVector(y, R * 0.86)}, r * 0.04, s, {.cols = 5});
  struct Hung { double e, len; const char* vane; };
  for (const Hung& h : {Hung{-0.62, 0.8, "feather"}, Hung{0.62, 0.8, "feather"}, Hung{0, 1.02, "light"}}) {
    const Vec3 o = c.clone().addScaledVector(x, h.e * R).addScaledVector(d, R * (0.95 - 0.25 * abs(h.e))), w = d.clone().addScaledVector(x, h.e * 0.45);
    k.bead("bead", o, r * 0.065, s, {.rows = 5, .cols = 8});
    feather(k, h.vane, "quill", o, w, r * h.len, r * 0.16, x, s, 0);
  }
  // two more on its left side, tied behind the ear
  const RingPoint l = spot(0.14);
  const Skin ls = k.skinAt(l.p);
  for (const Hung& h : {Hung{0.0, 1.15, "feather"}, Hung{0.5, 0.9, "light"}}) {
    const Vec3 w = a.ahead.clone().negate().addScaledVector(l.n, 0.32).add(Vec3(0, -0.25 - h.e, 0));
    feather(k, h.vane, "quill", l.p.clone().addScaledVector(l.n, t * 0.4), w, r * h.len, r * 0.17, Vec3().crossVectors(w, l.n), ls, 0.12);
  }
  k.bead("red", l.p.clone().addScaledVector(l.n, t * 0.5), r * 0.1, ls, {.rows = 6, .cols = 8});
}

void harness(Kit& k) {
  const Anchor& g = k.need("girth");
  const double r = g.r, t = r * 0.055;
  // a red cloth cut in points under a leather coat
  k.cover("cloth", backLine(k, 0.0, 0.96, 9), {.reach = [=](double f) { return r * (2.05 + 0.22 * abs(mod(f * 6, 1) * 2 - 1)); }, .off = t * 0.4, .thick = t * 0.6, .rows = 24, .flare = 0.1});
  onTop(k, [&] { k.cover("leather", backLine(k, 0.02, 0.94, 9), {.reach = r * 1.72, .off = t * 1.1, .thick = t, .rows = 18, .flare = 0.1, .hem = "hem"}); });
  // the lames, one over the other from the hips forward, each with its trim, two rivets and a spine
  constexpr int M = 6;
  const V3 hip = k.j("Hips"), chest = k.j("Chest");
  const Vec3 z(0, 0, 1);
  const double step = ((chest[2] - hip[2]) * 0.83) / (M - 1);
  onTop(k, [&] {
    for (int i = 0; i < M; i++) {
      const double f = lerp(0.1, 0.93, double(i) / (M - 1)), wide = step * 1.3, o = t * (2.4 + 0.9 * (i % 2));
      const Vec3 c(0, lerp(hip[1], chest[1], f), lerp(hip[2], chest[2], f));
      const V2 arc{-58, 58};
      const auto s = k.strap("plate", c, z, {.wide = wide, .thick = t, .off = o, .cols = 22, .arc = arc});
      k.strap("trim", c.clone().addScaledVector(z, -wide * 0.46), z, {.wide = wide * 0.14, .thick = t * 0.5, .off = o + t * 0.8, .cols = 22, .arc = arc});
      for (size_t e : {size_t(1), s.size() - 2}) { const RingPoint& q = s[e]; k.bead("trim", q.p.clone().addScaledVector(q.n, t * 0.15), t * 0.8, k.trunkAt(q.p), {.rows = 6, .cols = 10}); }
      const RingPoint& top = s[s.size() >> 1];
      const double h = r * lerp(0.46, 0.7, sin((double(i) / (M - 1)) * PI));
      const Skin w = k.trunkAt(top.p);
      k.bead("trim", top.p, {r * 0.16, t * 0.8, r * 0.16}, w, {.rows = 6, .cols = 12});
      k.spike("spine", {top.p.clone().addScaledVector(top.n, -t * 0.3), top.p.clone().addScaledVector(top.n, h * 0.55).addScaledVector(z, -h * 0.12), top.p.clone().addScaledVector(top.n, h).addScaledVector(z, -h * 0.42)}, r * 0.115, w, {.tip = 0.05, .cols = 10, .steps = 8});
    }
  });
  // the shoulders: a round plate with a boss on each blade
  k.sides([&](int, const Str& side) {
    const Vec3 b = v3(k.j(side + "Blade")).lerp(v3(k.j(side + "UpperArm")), 0.36);
    const Skin on = k.on(side + "Blade");
    const double R = r * 0.62;
    const Laid p = laid(k, "plate", b, {.r = {R, R * 1.12}, .thick = t, .off = t * 2.4, .bulge = r * 0.13, .hem = "trim", .edge = t * 0.9, .skin = on, .rows = 6});
    k.bead("trim", p(0, 0).p, {r * 0.17, r * 0.17, r * 0.17}, on, {.rows = 8, .cols = 14});
    for (int i = 0; i < 8; i++) { const double a = ((i + 0.5) / 8) * TAU; k.bead("trim", p(cos(a) * 0.78, sin(a) * 0.78).p, t * 0.62, on, {.rows = 5, .cols = 8}); }
  });
  // straps: two girths with buckles, and one round the breast with a shield on it
  for (double back : {0.0, -r * 1.5}) {
    const auto s = k.strap("hem", g.at.clone().add(Vec3(0, 0, back)), {0, 0, 1}, {.wide = r * 0.24, .thick = t * 0.9, .off = t * 2.1});
    const RingPoint& b = pick(s, 0.34);
    buckle(k, "trim", b, r * 0.27, Vec3(0, 1, 0), k.trunkAt(b.p));
  }
  // (from the withers down round both shoulders to the breast)
  const V3 bl = k.j("LeftBlade");
  const Vec3 W = k.flesh.hit({0, bl[1], bl[2]}, {0, 1, 0}, 1, true).value();
  const Vec3 B = k.flesh.hit({0, k.j("LeftUpperArm")[1] + r * 0.25, chest[2]}, {0, 0, 1}, 1, true).value(), lean = Vec3(1, 0, 0).cross(B.clone().sub(W)).normalize();
  k.strap("hem", W.clone().lerp(B, 0.5), lean, {.wide = r * 0.26, .thick = t * 0.9, .off = t * 0.6, .limbs = true, .skin = k.skinAt});
  const Laid sh = laid(k, "plate", B, {.r = {r * 0.6, r * 0.78}, .thick = t, .shape = shield, .off = t * 1.8, .bulge = r * 0.14, .hem = "trim", .skin = k.on("Chest"), .rows = 6, .trunk = true});
  k.spike("spine", {sh(0, 0.15).p, sh(0, 0.15, r * 0.2).p, sh(0, 0.15, r * 0.42).p}, r * 0.15, k.on("Chest"), {.tip = 0.06, .cols = 10});
  for (const auto& [a, b] : {V2{-0.6, 0.62}, V2{0.6, 0.62}, V2{0, -0.7}}) k.bead("trim", sh(a, b).p, t * 0.7, k.on("Chest"), {.rows = 5, .cols = 8});
}

void saddle(Kit& k) {
  const Anchor &g = k.need("girth"), &a = k.need("saddle");
  const double r = g.r, t = r * 0.06, zc = k.j("Body")[2] + r * 0.1, L = r * 1.25, y0 = k.flesh.hit({0, k.j("Body")[1], zc}, {0, 1, 0}, 2, true).value().y;
  const Skin body = k.on("Body"), loin = k.on("Loin");
  k.cover("fleece", backLine(k, 0.2, 0.86, 8), {.reach = [=](double f) { return r * (1.55 + 0.25 * sin(PI * f)); }, .off = t * 0.8, .thick = t * 1.3, .rows = 16, .hem = "hem"});
  // the flaps, then the seat over them: high before and behind, hollow where one sits
  k.sides([&](int s) {
    const Laid p = laid(k, "leather", {s * r, y0 - r * 0.75, zc + r * 0.1}, {.r = {r * 0.62, r * 0.72}, .thick = t * 0.8, .shape = boxed(4), .off = t * 2.7, .hem = "strap", .edge = t * 0.6, .skin = SkinAt(k.trunkAt), .trunk = true});
    for (const auto& [u, w] : {V2{-0.7, -0.62}, V2{0.7, -0.62}, V2{0, -0.78}}) k.bead("metal", p(u, w).p, t * 0.6, body, {.rows = 5, .cols = 8});
  });
  const double lift = t * 2.4;
  const auto high = [&](double v) { return y0 + lift + r * (0.16 + 0.62 * pow(max(0.0, (v - 0.62) / 0.38), 1.6) + 0.5 * pow(max(0.0, (0.34 - v) / 0.34), 1.7)); };
  const auto half = [&](double v) { return r * (0.2 + 0.42 * pow(sin(PI * (0.12 + 0.76 * (1 - v))), 0.7) * (1 - 0.35 * v)); };
  const auto seat = [&](double u, double v, double d) {
    const double x = u * half(v), side = pow(abs(u), 2.2);
    return Vec3(x, high(v) - side * r * (0.2 + 0.24 * max(0.0, 1 - abs(v - 0.45) * 2.4)) - d, zc + (v - 0.48) * L * 1.12 + (v > 0.62 ? (v - 0.62) * r * 0.25 : 0));
  };
  const auto whole = [&](const Vec3&) { return body; };
  sheet(k.sink("seat"), 14, 12, [&](double u, double v, Vec3& out) { out = seat(u * 2 - 1, v, 0); }, whole, Vec3(0, 1, 0));
  sheet(k.sink("leather"), 14, 12, [&](double u, double v, Vec3& out) { out = seat(u * 2 - 1, v, t * 1.6); }, whole, Vec3(0, -1, 0));
  List<Vec3> rim;
  const auto edge = [&](double u, double v) { rim.push_back(seat(u, v, t * 0.8)); };
  for (int i = 0; i < 13; i++) edge(-1, i / 12.0);
  for (int i = 0; i < 5; i++) edge(-1 + ((i + 1) / 5.0) * 2, 1);
  for (int i = 0; i < 12; i++) edge(1, 1 - (i + 1) / 12.0);
  for (int i = 0; i < 4; i++) edge(1 - ((i + 1) / 5.0) * 2, 0);
  rim.push_back(Vec3(rim[0]));
  k.cord("leather", rim, t * 1.15, body, {.cols = 7});
  // the underside goes down to the fleece on both sides of the spine
  k.sides([&](int s) { k.cord("leather", mapped(List<double>{0.12, 0.35, 0.6, 0.85}, [&](double f) { Vec3 p = seat(s * 0.62, f, t * 3.2); p.y = max(y0 - r * 0.08 + lift, min(p.y, y0 + lift + r * 0.12)); return p; }), r * 0.16, body, {.cols = 10}); });
  const Vec3 pom = seat(0, 0.98, 0);
  k.cord("strap", mapped(List<double>{-1, -0.7, 0, 0.7, 1}, [&](double e) { return Vec3(pom.clone().add(Vec3(e * r * 0.24, r * (0.26 * (1 - e * e) - 0.06), -r * 0.06))); }), r * 0.055, body, {.cols = 8});
  k.sides([&](int s) { k.bead("metal", pom.clone().add(Vec3(s * r * 0.24, -r * 0.05, -r * 0.05)), r * 0.075, body, {.rows = 6, .cols = 8}); });
  // the bedroll behind it, tied on with two straps
  const double back = y0 + lift + r * 0.36, bz = zc - L * 0.8;
  k.cord("roll", mapped(List<double>{-1, -0.5, 0, 0.5, 1}, [&](double e) { return Vec3(e * r * 0.98, back - r * 0.16 * e * e, bz); }), r * 0.25, loin, {.cols = 14});
  k.sides([&](int s) {
    k.cord("strap", filled(13, [&](int i) { return Vec3(s * r * 0.5, back - r * 0.04 + cos((i / 12.0) * TAU) * r * 0.27, bz + sin((i / 12.0) * TAU) * r * 0.27); }), Girth(t * 0.35, r * 0.07), loin, {.cols = 6});
    k.bead("metal", Vec3(s * r * 0.5, back + r * 0.1, bz - r * 0.22), r * 0.06, loin, {.rows = 5, .cols = 8});
  });
  // stirrups on short leathers
  k.sides([&](int s) {
    const Vec3 side = k.flesh.hit({0, y0 - r * 0.7, zc + r * 0.18}, {double(s), 0, 0}, 1, true).value();
    const double x = side.x + s * t * 4.4;
    const Vec3 top(s * half(0.6) * 0.96, y0 + lift - r * 0.02, zc + r * 0.18), low(x + s * r * 0.05, y0 - r * 1.28, zc + r * 0.18);
    ribbon(k, "strap", {top, Vec3(x * 0.99, y0 - r * 0.45, zc + r * 0.18), Vec3(x + s * r * 0.02, y0 - r * 0.9, zc + r * 0.18), low}, r * 0.075, t * 0.4, {double(s), 0, 0}, body);
    k.cord("metal", mapped(List<V2>{{0, 0}, {0.13, -0.08}, {0.2, -0.36}, {0.2, -0.42}, {0, -0.44}, {-0.2, -0.42}, {-0.2, -0.36}, {-0.13, -0.08}, {0, 0}}, [&](const V2& p) { return Vec3(low.clone().add(Vec3(0, p[1] * r, p[0] * r))); }), r * 0.035, body, {.cols = 6});
    k.cord("strap", mapped(List<double>{-0.19, 0, 0.19}, [&](double z) { return Vec3(low.clone().add(Vec3(0, -r * 0.42, z * r))); }), Girth(r * 0.035, r * 0.1), body, {.cols = 6});
  });
  for (double z : {g.at.z, zc - r * 0.55}) {
    const auto s = k.strap("strap", {0, g.at.y, z}, {0, 0, 1}, {.wide = r * 0.2, .thick = t * 0.8, .off = t * 2.4});
    const RingPoint& b = pick(s, 0.36);
    buckle(k, "metal", b, r * 0.24, Vec3(0, 1, 0), k.trunkAt(b.p));
  }
  const Anchor& N = k.need("neck");
  const auto bs = k.strap("strap", N.at.clone().addScaledVector(N.ahead, -N.r * 0.95), N.ahead, {.wide = r * 0.18, .thick = t * 0.8, .off = t * 0.4, .skin = k.skinAt});
  const RingPoint& c = bs[bs.size() >> 1];
  k.bead("metal", c.p, {r * 0.17, r * 0.17, r * 0.05}, k.skinAt(c.p), {.cols = 14, .turn = {20, 0, 0}});
  k.anchor("rider", {.bone = "Body", .at = seat(0, 0.45, 0), .up = {0, 1, 0}, .ahead = a.ahead, .r = half(0.45)});
}

void warmask(Kit& k) {
  const double hs = headOf(k.traits), mz = k.b("muzzle"), t = 0.0042 * hs, tip = 0.1 + 0.095 * mz;
  const auto h = k.local("Head", hs);
  const Skin s = k.on("Head");
  constexpr int rows = 18, cols = 16;
  // how far round it goes at each place from the nose back over the brow: narrow between the eyes, wide over them, to a point behind
  const auto wide = [&](double z) {
    const double e = min(1.0, max(0.0, (z - 0.128) / 0.035));
    return z > 0.128 ? lerp(26, 62, e * e * (3 - 2 * e)) * (z > tip - 0.012 ? 0.9 : 1) : z > 0.092 ? 25 + 3 * max(0.0, (0.104 - z) / 0.012) : z > 0.05 ? lerp(63, 28, max(0.0, (z - 0.082) / 0.01)) : lerp(8, 63, max(0.0, z + 0.008) / 0.058);
  };
  Sheet grid, nor;
  for (int i = 0; i <= rows; i++) {
    const double z = lerp(tip, -0.008, double(i) / rows), w = wide(z);
    const Vec3 c = v3(h(0, z > 0.1 ? 0.012 : 0.02, z));
    List<Vec3> row, nr;
    for (int j = 0; j <= cols; j++) {
      const double u = (double(j) / cols) * 2 - 1, a = (u * w * PI) / 180;
      const Vec3 d(sin(a), cos(a), 0);
      const auto on = k.flesh.hit(c, d, 0.4);
      const Vec3 p = on ? *on : c, n = k.flesh.normal(p.x, p.y, p.z).lerp(d, 0.4).normalize();
      row.push_back(p.clone().addScaledVector(n, t * 1.9 + 0.004 * hs * max(0.0, 1 - abs(u) * 3)));
      nr.push_back(n);
    }
    grid.push_back(std::move(row));
    nor.push_back(std::move(nr));
  }
  const auto at = [&](double u, double f, double lift = 0) { const int i = std::min(rows, int(fx::round(f * rows))), j = int(fx::round(((u + 1) / 2) * cols)); return Vec3(grid[i][j].clone().addScaledVector(nor[i][j], lift)); };
  const Vec3 middle = v3(h(0, 0.01, 0.08));
  const auto whole = [&](const Vec3&) { return s; };
  sheet(k.sink("plate"), rows, cols, [&](double u, double f, Vec3& out) { out = at(u * 2 - 1, f); }, whole, [&](const Vec3& p) { return Vec3(p.clone().sub(middle)); });
  sheet(k.sink("plate"), rows, cols, [&](double u, double f, Vec3& out) { out = at(u * 2 - 1, f, -t); }, whole, [&](const Vec3& p) { return Vec3(middle.clone().sub(p)); });
  List<Vec3> rim = grid[0];
  for (int i = 1; i <= rows; i++) rim.push_back(grid[i][cols]);
  for (int j = cols - 1; j >= 0; j--) rim.push_back(grid[rows][j]);
  for (int i = rows - 1; i >= 1; i--) rim.push_back(grid[i][0]);
  rim.push_back(grid[0][0]);
  k.cord("trim", rim, t * 0.85, s, {.cols = 6});
  under(k, grid);
  k.cord("trim", filled(9, [&](int i) { return at(0, i / 8.0, t * 0.3); }), t * 1.05, s, {.cols = 6});
  for (const auto& [f, u] : {V2{0.06, 0.72}, V2{0.22, 0.72}, V2{0.72, 0.78}, V2{0.82, 0.7}}) for (int x : {1, -1}) k.bead("trim", at(x * u, f, t * 0.1), t * 1.05, s, {.rows = 5, .cols = 8});
  // the horns, out of a socket on each brow
  k.sides([&](int x) {
    const Vec3 p = at(x * 0.5, 0.7), n = Vec3(x * 0.55, 1, 0.12).normalize();
    const double l = 0.062 * hs;
    k.cord("trim", {p.clone().addScaledVector(n, -t), p.clone().addScaledVector(n, 0.009 * hs)}, 0.0125 * hs, s, {.cols = 10});
    k.spike("horn", {p, p.clone().addScaledVector(n, l * 0.6).add(Vec3(x * l * 0.06, 0, -l * 0.08)), p.clone().addScaledVector(n, l).add(Vec3(x * l * 0.02, l * 0.06, -l * 0.42))}, 0.0098 * hs, s, {.tip = 0.06, .rings = 4, .deep = 0.07, .cols = 10, .steps = 9});
  });
  // two straps: behind the ears round the throat, and round the muzzle behind the lips' corners
  const auto back = k.strap("strap", h(0, 0.02, -0.018), {0, 0.3, 1}, {.wide = 0.016 * hs, .thick = t, .skin = k.skinAt});
  k.sides([&](int x) {
    const Vec3 e = at(x, 0.76, t * 0.2), to = pick(back, x > 0 ? 0.27 : 0.73).p;
    const Onto m = k.flesh.onto(e.clone().lerp(to, 0.5));
    ribbon(k, "strap", {e, m.p.clone().addScaledVector(m.n, t), to}, 0.0075 * hs, t * 0.45, {double(x), 0.2, 0});
  });
  buckle(k, "trim", pick(back, 0.36), 0.019 * hs, Vec3(0, 1, 0));
}

void tailrings(Kit& k) {
  const List<Str>& T = k.skel.roles.tail;
  struct Wound { List<RingPoint> out; Vec3 z; double r; Skin on; };
  const auto wind = [&](int i, double f, int turns) {
    const Vec3 a = v3(k.j(T[i])), b = v3(k.j(T[i + 1])), z = b.clone().sub(a).normalize(), c = a.clone().lerp(b, f);
    const auto side = k.flesh.hit(c, {1, 0, 0}, 0.3);
    Wound w{{}, z, side ? side->x : 0.04, k.on(T[i])};
    const double r = w.r;
    w.out = wound(k, "cord", c, z, r * 1.2, r * 0.34, r * 0.13, w.on);
    for (int q = 1; q < turns; q++) w.out = wound(k, "cord", c.clone().addScaledVector(z, q * r * 0.32), z, r * 1.2, r * 0.34, r * 0.13, w.on);
    return w;
  };
  const Wound A = wind(1, 0.25, 3), B = wind(3, 0.3, 2);
  // the bone lies across the upper one; the feathers hang from both
  const RingPoint& top = A.out[0];
  const Vec3 across(1, 0, 0), p = top.p.clone().addScaledVector(A.z, -A.r * 0.3).addScaledVector(top.n, A.r * 0.06);
  bone(k, p.clone().addScaledVector(across, -A.r * 0.95), p.clone().addScaledVector(across, A.r * 0.95), A.r * 0.1, A.on, A.z);
  struct Hung { const Wound& w; double f, len; const char* vane; };
  for (const Hung& h : {Hung{A, 0.14, 2.3, "feather"}, Hung{A, 0.2, 1.8, "light"}, Hung{A, 0.86, 2.1, "feather"}, Hung{B, 0.1, 1.9, "light"}, Hung{B, 0.88, 1.7, "feather"}}) {
    const RingPoint& q = pick(h.w.out, h.f);
    const Vec3 d = h.w.z.clone().addScaledVector(q.n, 0.42);
    k.bead("bead", q.p, h.w.r * 0.17, h.w.on, {.rows = 6, .cols = 8});
    feather(k, h.vane, "quill", q.p, d, h.w.r * h.len, h.w.r * 0.36, Vec3().crossVectors(d, q.n), h.w.on, 0.05);
  }
}

List<WearDef> wardrobe() {
  List<WearDef> all{
    {.id = "wolf-bonecollar", .label = "Shaman's collar", .about = "Bones, fangs and beads on a plaited cord, with a carved disc and the feathers of three birds. It rattles when the wolf wants it to.", .slot = "neck",
     .channels = {{"cord", {"braid", "#6b4630"}}, {"bone", {"plastic", "#eadfc4"}}, {"bead", {"plastic", "#2f8b86"}}, {"red", {"plastic", "#b23a2c"}}, {"feather", {"felt", "#34333d"}}, {"light", {"felt", "#e6dcc8"}}, {"quill", {"plastic", "#d8c7a0"}}}, .build = bonecollar},
    {.id = "wolf-harness", .label = "War harness", .about = "Lames of iron over a leather coat, spines along the back, a boss on each shoulder and a shield before the breast.", .slot = "body",
     .channels = {{"leather", {"leather", "#4c3023"}}, {"hem", {"leather", "#7a4c2f"}}, {"plate", {"metal", "#80858c"}}, {"trim", {"metal", "#b58a4a"}}, {"spine", {"plastic", "#ddd2b8"}}, {"cloth", {"cloth", "#8a2c28"}}}, .build = harness},
    {.id = "wolf-saddle", .label = "Small rider's saddle", .about = "A high saddle on a fleece, with stirrups for short legs, a grip to hold on to and a blanket rolled up behind. Best on a dire wolf.", .slot = "body",
     .channels = {{"fleece", {"felt", "#e2d6bc"}}, {"hem", {"cloth", "#a63f2c"}}, {"leather", {"leather", "#7d4a2a"}}, {"seat", {"leather", "#52301f"}}, {"strap", {"leather", "#3d261a"}}, {"metal", {"metal", "#b8a878"}}, {"roll", {"stripe", "#4f7079"}}}, .build = saddle},
    {.id = "wolf-warmask", .label = "War mask", .about = "Iron over the brow and down the muzzle, with a ridge, rivets and two short horns.", .slot = "face",
     .channels = {{"plate", {"metal", "#7d828a"}}, {"trim", {"metal", "#b58a4a"}}, {"strap", {"leather", "#4c3023"}}, {"horn", {"plastic", "#d9ccae"}}}, .build = warmask},
    {.id = "wolf-tailrings", .label = "Tail bindings", .about = "Red cord wound about the tail, with a bone through it and feathers that trail behind.", .slot = "tail",
     .channels = {{"cord", {"braid", "#a8362a"}}, {"bone", {"plastic", "#eadfc4"}}, {"bead", {"plastic", "#2f8b86"}}, {"feather", {"felt", "#34333d"}}, {"light", {"felt", "#e6dcc8"}}, {"quill", {"plastic", "#d8c7a0"}}}, .build = tailrings},
  };
  for (WearDef& w : CANID_WEAR()) all.push_back(std::move(w));
  return all;
}

// ---- the four a species is made of: its bones, its body, its coat, and whatever else is on it ---------------------------------------------------
Skel skeleton(const Traits& t) { return quadruped(placed(t).j); }

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), fur = k.b("fur"), hs = headOf(k.traits), mz = k.b("muzzle"), jo = k.b("jowl"), fat = 0.009 * fur, ruff = k.opt("mane") == "ruff" ? fur : 0.2 * fur;
  f.cell = 0.0135;
  const V3 body = k.j("Body"), loin = k.j("Loin"), hip = k.j("Hips"), chest = k.j("Chest"), arm = k.j("LeftUpperArm"), blade = k.j("LeftBlade");
  const double by = body[1], bz = body[2], ly = loin[1], lz = loin[2], hy = hip[1], hz = hip[2], cy = chest[1], sy = arm[1], sz = arm[2], ey = k.j("LeftForearm")[1], wy = blade[1], wz = blade[2];
  // the trunk: narrow, as deep as the elbows ahead and drawn up at the flank
  const double keel = min(cy - 0.12, ey + 0.015) - fat;
  const auto deep = [](double top, double low) { return V2{(top + low) / 2, (top - low) / 2}; };
  const auto [y1, r1] = deep(by + 0.095 * w + fat, lerp(keel, by - 0.11, 0.3));
  const auto [y2, r2] = deep(wy + 0.045 * w + fat, keel);
  const auto [y3, r3] = deep(cy + 0.12, keel + 0.055);
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {.p = {0, hy - 0.045, hz - 0.14}, .r = {0.055 * w, 0.075}},
    {.p = {0, hy - 0.03, hz - 0.03}, .r = {0.093 * w + fat, 0.1 + fat, 0.11}},
    {.p = {0, ly - 0.02, lz}, .r = {0.082 * w + fat, 0.09 * w + fat, 0.095 * w + fat}},
    {.p = {0, y1, bz + 0.02}, .r = {0.1 * w + fat, r1}},
    {.p = {0, y2, wz - 0.06}, .r = {0.108 * w + fat, r2}},
    {.p = {0, y3, sz - 0.03}, .r = {0.09 * w + fat, r3}},
    {.p = {0, sy + 0.06, sz + 0.035}, .r = {0.05 * w, 0.075}},
  }, .k = 0.05});
  // the neck goes forward out of the shoulders, thick with fur
  const V3 n[] = {k.j("Neck1"), k.j("Neck2"), k.j("Neck3")};
  const auto h = k.local("Head", hs);
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Head"}, .keys = {
    {.p = {0, n[0][1] - 0.05, n[0][2] - 0.09}, .r = {0.09 * w + fat, 0.12, 0.15}},
    {.p = {0, n[0][1] - 0.03, n[0][2] + 0.01}, .r = {0.088 * w + 0.024 * ruff, 0.105 + 0.014 * ruff, 0.135 + 0.02 * ruff}},
    {.p = {0, n[1][1] - 0.02, n[1][2] + 0.01}, .r = {0.078 * w + 0.034 * ruff, 0.09 + 0.018 * ruff, 0.105 + 0.036 * ruff}},
    {.p = {0, n[2][1] - 0.012, n[2][2] + 0.005}, .r = {0.07 * w + 0.03 * ruff, 0.08 + 0.014 * ruff, 0.085 + 0.03 * ruff}},
    {.p = h(0, 0.02, 0.012), .r = {0.06 * hs, 0.052 * hs}},
  }, .k = 0.05});
  // the head: a broad flat skull that runs into a heavy muzzle with hardly a step, and a brow over the eyes
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.042, 0.042), .r = {0.074 * hs, 0.054 * hs, 0.085 * hs}, .k = 0.03 * hs});
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.026, 0.072), .r = {0.054 * hs, 0.044 * hs, 0.045 * hs}},
    {.p = h(0, 0.02, 0.1 + 0.04 * mz), .r = {0.042 * hs, 0.036 * hs, 0.036 * hs}},
    {.p = h(0, 0.013, 0.1 + 0.09 * mz), .r = {0.0365 * hs, 0.031 * hs, 0.032 * hs}},
    {.p = h(0, 0.009, 0.1 + 0.124 * mz), .r = {0.0325 * hs, 0.0285 * hs, 0.029 * hs}},
  }, .k = 0.026 * hs, .e = 2.8, .cap = 0.6});
  f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = {
    {.p = h(0, -0.012, 0.04), .r = {0.05 * hs, 0.03 * hs}},
    {.p = h(0, -0.026, 0.1 + 0.03 * mz), .r = {0.036 * hs, 0.024 * hs}},
    {.p = h(0, -0.03, 0.1 + 0.104 * mz), .r = {0.0255 * hs, 0.0205 * hs}},
  }, .k = 0.018 * hs, .e = 2.4, .cap = 0.8});
  f.both([&] {
    f.ball({.part = "head", .bone = "Head", .at = h(0.045 * (0.75 + 0.25 * jo), 0.008, 0.045), .r = {0.038 * hs * jo, 0.044 * hs, 0.045 * hs}, .k = 0.03 * hs});
    f.tube({.part = "head", .bones = {"Head"}, .keys = {
      {.p = h(0.011, 0.056, 0.123), .r = 0.01 * hs},
      {.p = h(0.035, 0.0685, 0.111), .r = 0.0125 * hs},
      {.p = h(0.06, 0.07, 0.08), .r = 0.013 * hs},
    }, .k = 0.022 * hs});
    f.dig({.cut = "socket", .at = h(0.0415, 0.0495, 0.115), .r = 0.0155 * hs, .k = 0.009 * hs});
    f.ball({.part = "head", .bone = "Head", .at = h(0.043, 0.0285, 0.1), .r = {0.02 * hs, 0.012 * hs, 0.021 * hs}, .k = 0.016 * hs});
    // the lips hang over the jaw, and the cheek is parted from the muzzle
    f.crease({h(0.044, 0.006, 0.098), h(0.04, -0.004, 0.1 + 0.05 * mz), h(0.032, -0.008, 0.095 + 0.12 * mz)}, 0.0075 * hs, -0.004 * hs);
    f.crease({h(0.03, 0.052, 0.125), h(0.037, 0.03, 0.1 + 0.05 * mz), h(0.037, 0.018, 0.1 + 0.08 * mz)}, 0.007 * hs, 0.003 * hs);
  });
  f.mouth({.corner = h(0, -0.012, 0.086), .tip = h(0, -0.021, 0.1 + 0.124 * mz), .open = 9, .gap = 0.005 * hs});
  f.crease({h(0, 0.095, 0.06), h(0, 0.068, 0.118), h(0, 0.054, 0.14)}, 0.008 * hs, 0.0045 * hs);

  legs(k, {.u = 1.28 * (0.85 + 0.15 * w), .paw = 1.16 * k.b("paws"), .bulk = w, .fat = fat});
  f.finer('y', 0, 0.075, 1.7);
  f.finer('y', h(0, -0.05, 0)[1], h(0, 0.1, 0)[1], 1.8);
  f.finer('z', h(0, 0, 0.07)[2], h(0, 0, 0.27)[2], 1.6);

  // a brush that hangs: thin at its root, thickest past the middle
  const List<Str>& tail = k.skel.roles.tail;
  const V3 end = k.j(tail.back());
  const int T = int(tail.size());
  f.limb("tail", 0.025, [&] {
    List<TubeKey> keys{{.p = {0, hy - 0.005, hz - 0.09}, .r = 0.042}};
    for (int i = 0; i < T; i++) keys.push_back({k.j(tail[i]), 0.03 + (0.013 + 0.016 * fur) * sin(PI * min(1.0, 0.12 + double(i) / T))});
    keys.push_back({{0, end[1] - 0.06 * k.b("tail"), end[2] + 0.018}, 0.012 + 0.008 * fur});
    f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = keys, .k = 0.02});
  });
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Placed& at = placed(t);
  const QuadJoints& j = at.j;
  const Str& pat = t.pattern;
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"], &tan = c["tan"];
  const double hs = at.hs, hy = j.head[0], hz = j.head[1], mz = t.body["muzzle"];
  const bool fore = p.part == "foreleg", hind = p.part == "hindleg", leg = fore || hind, paw = p.part == "paw", face = p.part == "head" || p.part == "muzzle" || p.part == "jaw", tail = p.part == "tail", neck = p.part == "neck", trunk = p.part == "trunk";
  const double X = abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs, out = p.nx * p.side, j1 = face ? 0 : jag(p, 0.085, t.seed), j2 = face ? 0 : jag(p, 0.055, t.seed + 5), ring = fringe(p, 9, t.seed);
  // how high on the body it is, 0 at the elbow and 1 on the back, whichever form it is on; on a leg how far down it
  const double back = lerp(j.hips[0] + 0.07, j.fore.blade[0] + 0.05, min(1.0, max(0.0, (p.z - j.hips[1]) / (j.fore.blade[1] - j.hips[1])))), high = (p.y - j.fore.elbow[0]) / (back - j.fore.elbow[0]) + (neck && p.ny < 0 ? -0.35 : 0), down = leg ? 1 - p.y / (fore ? j.fore.elbow[0] : j.hind.knee[0]) : 0;
  const double eyes = face ? hypot(X - 0.031, (Y - 0.0785) * 1.7 - (X - 0.031) * 0.5, Z - 0.112) : 9, low = 0.036 - 0.35 * max(0.0, 0.1 - Z) - 0.12 * max(0.0, Z - 0.13) + 0.1 * (X - 0.03), crown = !face ? 0 : (1 - edge(Z + 0.5 * X + 0.012 * fringe(p, 14, 3), 0.108, 0.012)) * edge(Y, 0.05, 0.012);
  // the line from the eye back to the cheek, and the black rim of the lips
  const auto line = [&](double w) { return 1 - edge(p.from({{0.055 * hs, hy + 0.048 * hs, hz + 0.106 * hs}, {0.08 * hs, hy + 0.03 * hs, hz + 0.05 * hs}}, true) / hs, w, 0.003); };
  p.set(coat);
  if (pat == "wild" || pat == "warpaint") {
    if (!face && !tail && !paw) p.mix(tan, 0.55 * (1 - edge(high + 0.2 * j2, 0.56, 0.05))).mix(dark, 0.88 * edge(high + 0.28 * j1, 0.78, 0.05)).mix(light, max(trunk ? 1 - edge(high + 0.25 * j1, 0.18, 0.04) : 0, neck ? 1 - edge(p.round + 30 * j2, -14, 5) : 0));
    if (tail) p.mix(dark, max(edge(p.s + 0.09 * ring, 0.8, 0.02), 0.86 * edge(p.round + 34 * j1, 30, 6) * (1 - edge(p.s, 0.45, 0.2)))).mix(light, 0.6 * (1 - edge(p.round + 30 * j1, -40, 6)) * (1 - edge(p.s, 0.7, 0.05)));
    // pale inside and down the feet, with the wolf's own dark line down the front of the foreleg
    if (leg) p.mix(light, max(edge(-out, 0.15, 0.3), 0.8 * edge(down + 0.12 * ring, 0.35, 0.04)));
    if (paw) p.set(coat).mix(light, 0.85);
    if (fore) p.mix(dark, 0.75 * edge(p.round + 14 * j2, 56, 8) * edge(down, 0.02, 0.05) * (1 - edge(down, 0.72, 0.05)));
    if (face) p.mix(tan, 0.5 * edge(Z, 0.12, 0.03)).mix(dark, 0.78 * crown).mix(light, 1 - edge(Y, low, 0.004)).mix(light, 1 - edge(eyes, 0.0165, 0.004)).mix(dark, 0.8 * line(0.0055));
  } else if (pat == "plain") {
    // one colour, a little of the dark along the back and of the light under it
    if (!face) p.mix(dark, 0.6 * edge((tail ? 0.5 + p.round / 180 : high) + 0.25 * j1, 0.84, 0.05)).mix(light, 0.6 * (tail || leg || paw ? 0 : 1 - edge(high + 0.25 * j2, 0.16, 0.04))).mix(light, leg ? 0.45 * edge(-out, 0.2, 0.3) : 0);
    else p.mix(dark, 0.5 * crown).mix(light, 0.6 * (1 - edge(Y, low - 0.012, 0.004))).mix(light, 0.8 * (1 - edge(eyes, 0.0125, 0.004))).mix(dark, 0.6 * line(0.004));
  } else if (pat == "saddle") {
    // a cloak of black and silver with a hard edge over a red body
    const double cloak = !face && !tail && !leg && !paw ? edge(high + 0.2 * j1 + 0.1 * min(1.0, max(0.0, (p.z - j.chest[1]) / 0.1)), 0.52, 0.02) : tail ? edge(p.round + 30 * j1, 20, 6) : leg ? edge(high + 0.2 * j1, 0.62, 0.02) : 0, silver = strokes(p, 0.05, 0.016, 0.5, 3);
    p.mix(light, face ? 1 - edge(Y, low - 0.006, 0.004) : leg ? 0.8 * edge(-out, 0.15, 0.25) : paw || tail ? 0 : max(1 - edge(high + 0.2 * j2, 0.16, 0.04), neck ? 1 - edge(p.round + 26 * j2, -24, 5) : 0)).mix(dark, cloak).mix(light, 0.75 * cloak * silver);
    if (tail) p.mix(dark, edge(p.s + 0.09 * ring, 0.74, 0.02));
    if (face) p.mix(tan, 0.6 * crown).mix(light, 0.9 * (1 - edge(eyes, 0.012, 0.004))).mix(dark, 0.7 * line(0.004));
  } else if (pat == "patches") {
    // a painted dog: no two alike; black at the muzzle with a line up the brow, and the flag of its tail white
    if (face || (neck && p.s > 0.62)) p.set(tan).mix(dark, max(edge(Z + 0.35 * Y + 0.006 * ring, 0.15, 0.006), (1 - edge(X, 0.006, 0.003)) * edge(Y, 0.03, 0.01) * edge(Z, -0.02, 0.02), 1 - edge(Y + 0.25 * (0.1 - Z), 0.012, 0.004)));
    else if (tail) p.set(tan).mix(dark, edge(p.s + 0.06 * ring, 0.26, 0.02)).mix(light, edge(p.s + 0.09 * ring, 0.52, 0.02));
    else p.set(dark).mix(tan, patches(p, 0.17, 0.44, t.seed)).mix(light, patches(p, 0.15, leg || paw ? 0.52 : 0.34, t.seed + 9));
  } else if (pat == "spotted") {
    const double s = spots(p, 0.075, 0.3, t.seed);
    if (face) p.mix(dark, max(0.9 * edge(Z + 0.3 * (0.03 - Y) + 0.006 * ring, 0.145, 0.012), 0.55 * line(0.007)));
    else if (tail) p.mix(dark, edge(p.s + 0.09 * ring, 0.5, 0.02));
    else p.mix(light, 0.7 * (leg || paw ? 0 : 1 - edge(high + 0.2 * j2, 0.14, 0.05))).mix(dark, 0.88 * s * (neck ? 1 - edge(p.s, 0.3, 0.1) : 1)).mix(dark, leg ? 0.75 * edge(down + 0.14 * ring, 0.5, 0.05) : paw ? 0.75 : 0).mix(tan, 0.8 * edge((neck || trunk ? p.round : -90) + 20 * j2, 66, 6));
  } else {
    // red with black stockings, a black mane and a white throat
    p.mix(dark, leg ? edge(down + 0.12 * ring, 0.0, 0.03) : paw ? 1 : (neck || trunk) && p.z > j.fore.blade[1] - 0.12 ? edge(p.round + 24 * j1, 60, 5) : 0);
    if (tail) p.mix(light, edge(p.s + 0.1 * ring, 0.5, 0.02));
    if (neck) p.mix(light, 1 - edge(p.round + 26 * j2, -34, 5));
    if (face) p.mix(dark, 0.92 * edge(Z + 0.02 * ring + 0.2 * (0.03 - Y), 0.17, 0.008)).mix(light, 1 - edge(Y + 0.1 * max(0.0, Z - 0.1), -0.012, 0.004)).mix(light, 0.5 * (1 - edge(eyes, 0.012, 0.004)));
  }
  if (pat == "warpaint") {
    // laid on with fingers: a hand's bars over the haunch and the shoulder, a ring round the eye and lines down the muzzle
    const auto bar = [&](double a, double z, double y, double tilt) {
      const double u = (p.z - z) + tilt * (p.y - y), v = p.y - y, f = u / 0.032, i = round(f);
      return abs(i) <= 1 && abs(v + 0.02 * i * i) < a * (1 - 0.18 * abs(i)) + 0.02 * j2 ? 1 - edge(abs(f - i), 0.3 - 0.1 * edge(-v, a * 0.5, a), 0.08) : 0;
    };
    p.mix(c["paint"], 0.95 * out * 1.4 * max(bar(0.075, j.hind.hip[1] + 0.02, j.hind.hip[0] - 0.02, 0.3), bar(0.075, j.fore.blade[1] + 0.05, j.fore.blade[0] - 0.09, -0.3)));
    if (face) p.mix(c["paint"], 0.95 * max(1 - edge(abs(hypot(X - 0.043, Y - 0.05, Z - 0.106) - 0.0265), 0.0042, 0.002), Y > 0.02 && Z < 0.1 + 0.1 * mz ? 1 - edge(abs(X - 0.012), 0.0042, 0.002) : 0));
  }
  // (the slit's own edge is lip, not maw: its cells are bigger than the line)
  if (p.cut == "mouth" && (Z > 0.092 + 0.124 * mz || X > lerp(0.043, 0.025, (Z - 0.086) / (0.014 + 0.124 * mz)))) p.cut = {}, p.set(c["nose"]);
  else if (face) p.mix(c["nose"], 0.9 * (1 - edge(abs(p.y - lerp(hy - 0.012 * hs, hy - 0.021 * hs, (Z - 0.086) / (0.014 + 0.124 * mz))) / hs, 0.0052, 0.003)) * edge(Z, 0.078, 0.008));
  if (p.on == "ear") p.set(pat == "patches" || pat == "spotted" ? dark : pat == "plain" ? coat : tan).mix(dark, pat == "plain" ? 0.4 : 0.6 * edge(p.y - hy, 0.125 * hs, 0.016));
  if (p.on == "earIn") p.set(c["earIn"]);
  if (p.on == "fluff") p.set(light);
}

void parts(Kit& k) {
  const double hs = headOf(k.traits), mz = k.b("muzzle"), fur = k.b("fur");
  const auto h = k.local("Head", hs);
  const Str mane = k.opt("mane");
  eyes(k, {.at = h(0.0405, 0.049, 0.112), .r = 0.0165 * hs, .dir = {0.48, 0.0, 1}, .iris = 0.92, .pupil = 0.36, .lid = 33, .slant = -20});
  nose(k, h(0, 0.021, 0.111 + 0.13 * mz), 0.0195 * hs);
  const double big = k.b("ears");
  const bool torn = k.opt("ears") == "torn";
  const auto e = [&](double x, double y, double z) { return h(0.053 + x * big, 0.078 + y * big, 0.022 + z * big); };
  const EarOptions pointed{.line = {h(0.05, 0.068, 0.026), e(0.01, 0.03, -0.008), e(0.018, 0.07, -0.004)}, .face = {0.4, 0.08, 1}, .wide = [=](double v) { return 0.034 * big * hs * pow(1 - v, 0.62) * (0.85 + 0.6 * v); }, .cup = 0.7, .thick = 0.014 * hs};
  if (k.opt("ears") == "round") {
    EarOptions dish = pointed;
    dish.line = {h(0.05, 0.07, 0.026), e(0.02, 0.035, -0.008), e(0.036, 0.075, -0.004)};
    dish.wide = [=](double v) { return 0.036 * big * hs * pow(sin(PI * (0.2 + 0.72 * v)), 0.55); };
    k.ear(dish);
  } else k.ear(pointed, torn ? "Left" : "");
  // an old fighter: the right one has lost its tip, and a bite out of its edge
  if (torn) {
    EarOptions rag = pointed;
    rag.rows = 18;
    rag.line = {h(0.05, 0.068, 0.026), e(0.012, 0.026, -0.008), e(0.022, 0.05, -0.006)};
    rag.wide = [=](double v) { return 0.034 * big * hs * pow(1 - 0.8 * v, 0.62) * (0.85 + 0.5 * v) * (1 - 0.3 * exp(-pow((v - 0.55) / 0.06, 2)) - (v > 0.95 ? 0.3 : 0)); };
    k.ear(rag, "Right");
  }
  k.sides([&](int s) {
    for (const auto& [x, z, l] : {V3{-0.012, 0.012, 0.05}, V3{0.004, 0.016, 0.06}, V3{0.018, 0.01, 0.045}}) k.lock(h(s * (0.05 + x * big), 0.074, 0.022 + z * 0.5), {s * (0.16 + 9 * x), 1, 0.02}, {.len = l * big * hs * (torn && s < 0 ? 0.7 : 1), .wide = 0.009 * hs * big, .thick = 0.4, .flat = {1, 0, 0}, .skin = k.on(s > 0 ? "LeftEar" : "RightEar"), .points = 4, .on = "fluff"});
  });
  const bool bared = k.opt("fangs") == "bared";
  mouth(k, {.hs = hs, .tip = 0.1 + 0.126 * mz, .corner = 0.092, .y = -0.012, .drop = 0.009, .wide = 0.0225, .end = 0.0175, .fang = bared ? 1.5 : 1, .bared = bared});
  pawClaws(k, 1.28 * 1.16 * k.b("paws"), 0.017);
  if (fur > 0.15) {
    const double w = 0.85 + 0.15 * fur;
    const auto L = [&](double v) { return v * (0.35 + 0.65 * fur); };
    // the cheeks' own ruff, in big points back and down
    k.sides([&](int s) {
      for (int i = 0; i < (fur < 0.45 ? 4 : 6); i++) {
        const double f = i / 5.0;
        const Onto at = k.flesh.onto(h(s * lerp(0.075, 0.05, f), lerp(0.062, -0.045, f), lerp(0.012, 0.045, f)));
        k.lock(at.p, {s * lerp(0.75, 0.35, f), lerp(-0.1, -0.9, f), lerp(-0.75, -0.5, f)}, {.len = L(lerp(0.05, 0.062, sin(PI * f)) * hs), .wide = 0.021 * hs * w, .thick = 0.4, .droop = 0.12, .flat = {0, 1, -0.4}, .skin = k.on("Head")});
      }
    });
    using Q = const ShagAt&;
    const ShagOptions o{.wide = 0.031 * w, .thick = 0.42, .droop = 0.1, .points = 4, .gap = 0.046, .rise = 0.2, .vary = 0.4};
    ShagOptions ruff = o, crest = o, belly = o, trousers = o, brush = o;
    ruff.len = L(0.15), ruff.wide = 0.036 * w, ruff.gap = 0.05, ruff.rise = 0.26, ruff.way = [](const Vec3&, const Vec3& m) { return Vec3(m.x * 0.35, m.y > 0.25 ? 0 : -1, m.y > 0.25 ? -1 : -0.55); };
    if (mane == "ruff") k.shag([](Q q) { return q.part == "neck" && q.s > 0.06 && q.s < 0.86 ? 1 : q.part == "trunk" && q.s > 0.86 && q.n.z > 0.3 ? 1 : 0; }, ruff);
    crest.len = L(0.1), crest.way = [] { return Vec3(0, 0, -1); };
    if (mane != "none") k.shag([](Q q) { return q.part == "trunk" && q.s > 0.5 && q.round > 42 ? 0.9 : 0; }, crest);
    belly.len = L(0.06), belly.wide = 0.022 * w, belly.gap = 0.045, belly.way = [] { return Vec3(0, -0.5, -1); };
    k.shag([](Q q) { return q.part == "trunk" && q.s > 0.35 && q.round < -52 ? 0.7 : 0; }, belly);
    trousers.len = L(0.075), trousers.wide = 0.024 * w, trousers.gap = 0.042, trousers.way = [] { return Vec3(0, -1, -0.35); };
    k.shag([](Q q) { return (q.part == "hindleg" && q.s < 0.4 && q.n.z < -0.35) || (q.part == "foreleg" && q.s > 0.22 && q.s < 0.5 && q.n.z < -0.5) ? 0.9 : 0; }, trousers);
    brush.len = L(0.085), brush.wide = 0.025 * w, brush.gap = 0.042, brush.rise = 0.2, brush.droop = 0;
    k.shag([](Q q) { return q.part == "tail" && q.s > 0.14 ? 1 : 0; }, brush);
  }
}

// ---- its clips ---------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
OwnClips clips() {
  OwnClips all = canidClips(TAIL());
  all.take(fights({"Bite", "Lunge", "Leap"}));
  all.take({
    // a gruff bark from the chest, and one after it
    {"Call", own("Bark gruffly", "voice", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const auto k = [&](double at) { return hold(t, at, at + 0.07, at + 0.1, at + 0.3); };
      const double b = k(0.24) + 0.8 * k(0.72), in = hold(t, 0, 0.2, 0.22, 0.32);
      p.neck({.up = 7 * hold(t, 0.05, 0.25, 1, 1.4) - 6 * in + 5 * b}).head({.up = 9 * b});
      p.z += -0.02 * in + 0.05 * b;
      p.y -= 0.02 * b;
      p.up += 2.5 * b;
      p.jaw(26 * b);
      p.spine({.arch = 5 * in - 5 * b});
      p.ears({.back = -8 + 16 * b});
      p.tail({.up = 10 * hold(t, 0.1, 0.3, 1, 1.4)});
      p.blink(0.35 * b);
    }, {.marks = {{"call", 0.26}, {"again", 0.74}}})},
    {"Howl", own("Howl", "voice", 5.4, false, [](APose& p, double t, double, const A& a) { carried(p, a); howl(p, t); }, {.tempo = false, .marks = {{"howl", 1.05}, {"end", 4.2}}})},
    {"HowlSitting", own("Howl, sitting", "voice", 5.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      sit(p, 1, a);
      tailSeat(p, 1, TAIL(), a);
      howl(p, t);
    }, {.tempo = false, .into = "Sit", .marks = {{"howl", 1.05}, {"end", 4.2}}})},
    {"Prowl", own("Prowl", "move", "prowl", true, [](APose& p, double t, double u, const A& a) {
      carried(p, a, 0.3);
      // round its prey: the head lower than the shoulders and never off it
      p.neck({.up = -M0(a).neck - 24, .left = 9 * wave(t)}).head({.up = 10});
      stride(p, a.gaits["prowl"], u);
      p.level(0.9);
      p.head({.left = 7 * wave(t + 0.08)}).look(9 * wave(t + 0.02));
      p.ears({.back = -8 + 5 * wave(t * 2)});
      p.tail({.up = -4, .wave = 4, .at = u, .turns = 0.5});
      p.jaw(3);
      p.blink(blinks(t * 5.6, 3.2));
    }, {.strides = 2})},
    {"Snarl", own("Snarl", "fight", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // back on its haunches and up again, the teeth bare all the while; and one snap at the air
      const double s = wave(u), snap = hold(t, 1.9, 2.02, 2.05, 2.4), back = hold(t, 1.45, 1.8, 1.86, 1.98), tremble = wave(t * 11) * (1 - snap);
      p.y -= 0.1 + 0.02 * s;
      p.z += -0.06 - 0.03 * s - 0.05 * back + 0.15 * snap;
      p.up += -6 + 2 * s + 6 * snap;
      p.shift("F", {.out = 0.07, .ahead = 0.05});
      p.spine({.arch = 13 + 3 * s - 10 * snap});
      p.neck({.up = -M0(a).neck - 15 + 5 * back - 2 * snap, .left = 7 * s}).head({.up = 9 + 0.8 * tremble + 8 * snap, .left = 5 * s, .tilt = -6 * s + 9 * snap});
      p.jaw(12 + 2 * tremble + 26 * hold(t, 1.82, 1.94, 1.97, 2.03) - 9 * hold(t, 2.0, 2.04, 2.1, 2.3));
      p.ears({.back = 40 - 6 * s, .out = 6});
      p.tail({.up = 16, .wave = 3, .at = u * 3, .turns = 0.3});
      p.turn("Tongue", -6);
      p.blink(0.22);
      p.breathe(u * 3, 1.3);
    }, {.marks = {{"snap", 2.03}}})},
    {"ShakePrey", own("Shake its prey", "fight", 2.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double low = hold(t, 0, 0.3, 1.6, 2.1), k = hold(t, 0.32, 0.55, 1.35, 1.6);
      const auto w = [&](double d) { return wave((t - d) * 3.2) * k; };
      p.jaw(26 * hold(t, 0.02, 0.18, 0.24, 0.34) + 9 * ramp(t, 0.25, 0.34) * (1 - ramp(t, 1.75, 2)));
      p.neck({.up = -34 * low + 9 * k, .left = 26 * w(0.03)}).head({.up = -12 * low + 6 * k, .left = 20 * w(0.07), .tilt = -26 * w(0.05)});
      p.y -= 0.13 * low;
      p.up -= 5 * low;
      p.shift("*", {.out = 0.07 * low});
      p.spine({.arch = 8 * low, .left = 9 * w(0), .twist = 7 * w(0.02)});
      p.roll += 4 * w(0.0);
      p.hips(0, -6 * w(0.06));
      p.ears({.back = 24 * low, .out = 14 * abs(w(0.1))});
      p.tail({.up = 12 * low, .wave = 9 * k, .at = t * 3.2});
      p.blink(0.7 * k);
    }, {.marks = {{"bite", 0.32}}})},
    {"CarryPup", own("Carry a pup", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.4);
      // what hangs from its jaws must not touch the ground: the neck up, the steps soft
      p.neck({.up = 20}).head({.up = -8});
      stride(p, a.gaits["walk"].with({.bob = {.much = 0.01, .times = 2, .at = 0.12}, .nod = {.much = 2, .times = 2, .at = 0.05}}), u, {.much = 0.86});
      p.level(0.4);
      p.jaw(14);
      p.ears({.back = 14 + 4 * wave(u * 2)});
      p.tail({.up = 8, .wave = 5, .at = u, .turns = 0.4});
      p.look(0, -10);
    }, {.speed = 0.86})},
    // side by side with another it gives way: down, ears flat, the muzzle turned up to the other's
    {"Submit", own("Give in", "feel", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.y -= 0.24;
      p.z -= 0.05;
      p.up += 5;
      p.roll += 5 + 2 * wave(u);
      p.spine({.arch = 12, .left = 12 + 4 * wave(u)});
      p.hips(16, 6 * wave(u * 3));
      p.neck({.up = -20, .left = 12 + 6 * wave(u)}).head({.up = 24 + 3 * wave(u * 2), .tilt = 18});
      p.ears({.back = 44, .out = 16});
      p.tail({.up = -16, .curl = -26, .wave = 12, .at = u * 5, .turns = 0.3});
      p.turn("Tongue", 8 * wave(t * 2));
      p.jaw(4 + 3 * max(0.0, wave(t * 1.33)));
      p.blink(0.3 + 0.5 * hold(t, 1.6, 1.8, 2, 2.3));
    })},
    {"Scared", over("Scared", [](APose& p) { p.tail({.up = -12}); })},
    // (a heavy one lies on its haunch, not in the ground)
    {"Die", over("Die", [](APose& p, double t, double u) { p.sink = -0.008 - 0.014 * sin(PI * u); p.leg("HR", {.splay = -13 * ramp(t, 0.1, 0.8)}); })},
    {"Dead", over("Dead", [](APose& p) { p.sink = -0.008; p.leg("HR", {.splay = -13}); })},
  });
  return all;
}

SpeciesDef wolf() {
  return {
    .id = "wolf",
    .label = "Wolf",
    .about = "The one that hunts in a pack: a heavy head carried low, a deep narrow chest and long legs. With its wild kin, from the jackal to the dire wolf.",
    .group = "forest",
    .plan = "quadruped",
    .scale = 1,
    .sliders = {
      {"legs", {"Legs", 0.7, 1.25}},
      {"trunk", {"Length", 0.8, 1.25}},
      {"bulk", {"Bulk", 0.7, 1.6}},
      {"neck", {"Neck", 0.5, 1.6}},
      {"head", {"Head", 0.75, 1.4}},
      {"muzzle", {"Muzzle", 0.6, 1.25}},
      {"jowl", {"Cheeks", 0.6, 1.5}},
      {"ears", {"Ears", 0.6, 2}},
      {"paws", {"Paws", 0.7, 1.4}},
      {"tail", {"Tail", 0.4, 1.2}},
      {"fur", {"Fur", 0, 1.7}},
      {"slope", {"Falling back", 0, 1.2, 0}},
    },
    .options = {
      {"ears", {"Ears", {"pointed", "round", "torn"}}},
      {"mane", {"Mane", {"ruff", "crest", "none"}}},
      {"fangs", {"Fangs", {"hidden", "bared"}}},
    },
    .patterns = {"wild", "plain", "saddle", "patches", "spotted", "stockings", "warpaint"},
    .colors = {{"coat", "#8c8375"}, {"dark", "#35322f"}, {"light", "#e9e1cf"}, {"tan", "#a87b4e"}, {"eyes", "#e0a32a"}, {"nose", "#211c1b"}, {"earIn", "#b59a86"}, {"mouth", "#53222a"}, {"paint", "#b33a2c"}},
    .breeds = {
      {"grey", {.label = "Grey wolf", .about = "The wolf of the northern woods, dark over the back and pale in the face."}},
      {"black", {.label = "Black wolf", .about = "Coal black, silvered at the muzzle, with yellow eyes.", .body = {{"fur", 1.15}, {"bulk", 1.05}}, .pattern = "plain", .colors = {{"coat", "#3a393d"}, {"dark", "#1d1c20"}, {"light", "#77757a"}, {"tan", "#4b4648"}, {"eyes", "#f0c23a"}, {"earIn", "#6a5f60"}, {"nose", "#141213"}}}},
      {"arctic", {.label = "Arctic wolf", .about = "White, thickset and thickly furred, with short ears and a short muzzle.", .size = 0.95, .body = {{"fur", 1.5}, {"bulk", 1.15}, {"legs", 0.93}, {"muzzle", 0.85}, {"ears", 0.78}, {"tail", 0.92}, {"head", 1.04}, {"jowl", 1.12}}, .pattern = "plain", .colors = {{"coat", "#eeeae0"}, {"dark", "#c9c4ba"}, {"light", "#ffffff"}, {"tan", "#ddd2bd"}, {"eyes", "#d99a2b"}, {"earIn", "#d9bfae"}}}},
      {"red", {.label = "Red wolf", .about = "A lean wolf of the southern marshes, rust red with long legs and tall ears.", .size = 0.85, .body = {{"fur", 0.55}, {"bulk", 0.88}, {"legs", 1.08}, {"ears", 1.35}, {"muzzle", 1.06}, {"head", 0.96}}, .colors = {{"coat", "#98674a"}, {"dark", "#4a332a"}, {"light", "#ecd9bb"}, {"tan", "#b06c40"}, {"eyes", "#d8952a"}}}},
      {"dire", {.label = "Dire wolf", .about = "Huge and heavy, with a skull like an anvil and its fangs showing.", .size = 1.5, .body = {{"fur", 1.35}, {"bulk", 1.42}, {"legs", 0.9}, {"head", 1.22}, {"muzzle", 0.88}, {"jowl", 1.28}, {"neck", 0.92}, {"ears", 0.72}, {"paws", 1.22}, {"slope", 0.32}, {"tail", 0.95}}, .options = {{"fangs", "bared"}}, .colors = {{"coat", "#625c58"}, {"dark", "#262324"}, {"light", "#b9b0a4"}, {"tan", "#6e5a49"}, {"eyes", "#e8b53a"}}}},
      {"coyote", {.label = "Coyote", .about = "Small and slim, with a narrow muzzle, large ears and an eye for its chance.", .size = 0.66, .body = {{"fur", 0.7}, {"bulk", 0.8}, {"legs", 1.02}, {"head", 0.94}, {"muzzle", 1.1}, {"jowl", 0.8}, {"ears", 1.6}, {"paws", 0.8}, {"tail", 0.95}, {"neck", 0.95}}, .colors = {{"coat", "#a69378"}, {"dark", "#5a4a3c"}, {"light", "#efe4cc"}, {"tan", "#c08a50"}, {"eyes", "#d9a02c"}}}},
      {"jackal", {.label = "Black-backed jackal", .about = "A light trotter of the dry plains under a cloak of black and silver.", .size = 0.52, .body = {{"fur", 0.4}, {"bulk", 0.76}, {"legs", 1.08}, {"head", 0.96}, {"muzzle", 0.98}, {"jowl", 0.75}, {"ears", 1.9}, {"paws", 0.74}, {"tail", 0.85}}, .options = {{"mane", "none"}}, .pattern = "saddle", .colors = {{"coat", "#c4824a"}, {"dark", "#2b2827"}, {"light", "#f1e6d0"}, {"tan", "#b4703a"}, {"eyes", "#c98a2e"}}}},
      {"painted", {.label = "Painted dog", .about = "The hunter of the savanna, patched in black, tan and white, with ears like dishes.", .size = 0.84, .body = {{"fur", 0.18}, {"bulk", 0.84}, {"legs", 1.12}, {"head", 1.0}, {"muzzle", 0.86}, {"jowl", 1.05}, {"ears", 1.75}, {"paws", 0.86}, {"tail", 0.85}}, .options = {{"ears", "round"}, {"mane", "none"}}, .pattern = "patches", .colors = {{"coat", "#c08a45"}, {"dark", "#26211f"}, {"light", "#efe6d2"}, {"tan", "#c48a42"}, {"eyes", "#7a4a22"}, {"earIn", "#5a4640"}}}},
      {"maned", {.label = "Maned wolf", .about = "A shy red walker through the high grass, on black stilts.", .size = 0.92, .body = {{"fur", 0.5}, {"bulk", 0.78}, {"legs", 1.3}, {"trunk", 0.86}, {"head", 0.86}, {"muzzle", 1.02}, {"jowl", 0.72}, {"ears", 2}, {"paws", 0.78}, {"tail", 0.6}, {"neck", 1.1}}, .options = {{"mane", "crest"}}, .pattern = "stockings", .colors = {{"coat", "#c8703a"}, {"dark", "#2a2020"}, {"light", "#f3ead8"}, {"tan", "#c8703a"}, {"eyes", "#b9772a"}, {"earIn", "#ecd9c6"}}}},
      {"hyena", {.label = "Spotted hyena", .about = "No wolf at all but at home among them: high in front, low behind, with jaws that crack bone.", .size = 0.98, .body = {{"fur", 0.3}, {"bulk", 1.12}, {"legs", 0.98}, {"trunk", 0.94}, {"neck", 1.2}, {"head", 1.1}, {"muzzle", 0.72}, {"jowl", 1.3}, {"ears", 0.95}, {"paws", 0.95}, {"tail", 0.55}, {"slope", 1}}, .options = {{"ears", "round"}, {"mane", "crest"}}, .pattern = "spotted", .colors = {{"coat", "#b89f78"}, {"dark", "#43342a"}, {"light", "#d9c8a6"}, {"tan", "#8f7350"}, {"eyes", "#4a3120"}, {"earIn", "#8a7060"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = 9,
    .lidShut = 111,
    .flesh = flesh,
    .paint = paint,
    .parts = parts,
    // (hardly any white shows in a wild dog's eye)
    .channels = {{"eyeWhite", {"eye", "#4a3526"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.01 && y > k.j("Head")[1] - 0.12 ? 2.0 : 1.0; },
    .manner = {.neck = 0, .head = -4, .tail = 0, .tailRun = 26, .wag = 3, .wagRate = 0.35, .graze = 66},
    .gaits = {
      {"prowl", {.time = 1.4, .stride = 1.4, .down = 0.68, .lift = {0.13, 0.1}, .flex = {50, 12}, .curl = 34, .tip = 24, .carry = -0.1, .bob = {.much = 0.012, .times = 2, .at = 0.12}, .sway = 0.035, .roll = 4, .bend = 8, .nod = {.much = 2, .times = 2, .at = 0.05}}},
      {"trot", {.stride = 2.35, .out = -0.03}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_wolf() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::wolf());
}
}  // namespace fx
