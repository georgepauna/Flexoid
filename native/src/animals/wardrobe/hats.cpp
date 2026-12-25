#include "../../core/math.h"
#include "fit.h"

namespace fx::animals::wardrobe {
namespace {

/** A place round a hat: `a` radians from the front by the left, `r` out and `y` up. */
V3 around(double a, double r, double y) { return {sin(a) * r, y, cos(a) * r}; }

/** A felt cone that has been slept on: a bent line with its width along it, folds where it bends. Returns the line. */
List<Vec3> cone(const Spot& s, std::string_view channel, const List<V3>& line, const Doubles& wide) {
  constexpr int n = 30;
  const auto p = mapped(line, [&](const V3& e) { return s.at(e); });
  const int last = int(p.size()) - 1, ends = int(wide.size()) - 1;
  const auto way = filled(n + 1, [&](int i) {
    const double f = (double(i) / n) * last;
    const int j = min(last - 1, int(floor(f)));
    const double t = f - j;
    return Vec3().addScaledVector(p[max(0, j - 1)], -0.5 * t + t * t - 0.5 * pow(t, 3)).addScaledVector(p[j], 1 - 2.5 * t * t + 1.5 * pow(t, 3)).addScaledVector(p[j + 1], 0.5 * t + 2 * t * t - 1.5 * pow(t, 3)).addScaledVector(p[min(last, j + 2)], -0.5 * t * t + 0.5 * pow(t, 3));
  });
  const auto fold = [](double f, double at) { return exp(-pow((f - at) / 0.028, 2)); };
  s.line(channel, way, [&](double f) {
    const double v = f * ends;
    const int i = min(ends - 1, int(floor(v)));
    return lerp(wide[i], wide[i + 1], v - i) * (1 - 0.075 * fold(f, 0.36) - 0.09 * fold(f, 0.56));
  }, {.cols = 20, .up = {0, 0, 1}});
  return way;
}
/** A buckle with its tongue on a hat band, in front. */
void clasp(const Spot& s, std::string_view channel, double r, double y, double w, double h) {
  const auto at = [&](double u, double v) { return around((u * w) / r, r, y + v * h); };
  s.cord(channel, {at(-1, -1), at(0, -1), at(1, -1), at(1, 0), at(1, 1), at(0, 1), at(-1, 1), at(-1, 0)}, 0.05, {.closed = true, .cols = 6});
  s.cord(channel, {at(-1, 0), at(0, 0), at(0.8, 0)}, 0.035, {.cols = 5});
}

void strawhat(Kit& k) {
  const Spot s = hat(k, {.x = -4, .z = -3});
  const double h = max(0.82, s.dome + 0.3);
  const auto wave = [&](Vec3& p) {
    const double r = hypot(p.x, p.z), o = max(0, r - 1.05);
    p.y += o * (0.1 * sin(atan2(p.x, p.z) * 3 + 0.6) - 0.16 * abs(p.x / either(r, 1))) + 0.1 * o * o * (p.z > 0 ? 1 : 0);
    p.y = max(p.y, s.over(p.x, p.z) + (p.y > -0.04 - o * 0.1 ? 0.05 : 0));
  };
  s.lathe("straw", {{0, h}, {0.4, h - 0.015}, {0.72, h - 0.06}, {0.88, h - 0.17}, {0.95, h * 0.55}, {1.02, 0.08}, {1.1, 0.02}, {1.5, -0.02}, {1.95, -0.09}, {2.02, -0.12}, {1.95, -0.15}, {1.5, -0.08}, {1.1, -0.05}, {0.95, -0.03}}, {.cols = 36, .warp = wave});
  // the plait is sewn round and round, and its last turn is thicker
  struct Turn { double r, y, w; };
  for (const Turn& t : {Turn{1.28, 0.012, 0.026}, Turn{1.52, -0.012, 0.026}, Turn{1.76, -0.048, 0.026}, Turn{2.0, -0.115, 0.06}, Turn{0.79, h - 0.09, 0.035}}) s.hoop("plait", [&](double a) { Vec3 p(around(a, t.r, t.y)); wave(p); return V2{t.r, p.y}; }, t.w, {.cols = 5, .n = 44});
  for (int i = 0; i < 13; i++) {
    const double a = i * 2.39996, b = a + 0.5 * sin(i * 3);
    Vec3 p(around(a, 2, -0.11));
    wave(p);
    k.lock(s.at(p.x, p.y, p.z), s.way(sin(b), 0.12 * sin(i * 5), cos(b)), {.len = s.r * (0.2 + 0.09 * sin(i * 7)), .wide = s.r * 0.025, .thick = 0.8, .skin = s.skin, .points = 3, .sink = "straw"});
  }
  s.lathe("ribbon", {{0.985, 0.42}, {1.02, 0.4}, {1.075, 0.08}, {1.04, 0.05}}, {.cols = 30});
  constexpr double q = -1.15;
  bow(k, "ribbon", s.at(around(q, 1.04, 0.24)), s.way(sin(q), 0.1, cos(q)), s.way(0, 1, 0), s.r * 0.5, s.skin, {.ends = 1.2});
}

void tophat(Kit& k) {
  const Spot s = hat(k, {.x = -3, .z = -6});
  const double h = 1.75 + s.dome * 0.4;
  const auto roll = [&](Vec3& p) {
    const double r = hypot(p.x, p.z);
    if (r <= 1.05) return;
    p.y += (r - 1.05) * (0.75 * pow(abs(p.x / r), 2) - 0.12);
    p.y = max(p.y, s.over(p.x, p.z) + 0.02);
  };
  s.lathe("felt", {{0, h - 0.02}, {0.6, h}, {1.03, h - 0.01}, {1.1, h - 0.06}, {1.06, h - 0.2}, {0.95, h * 0.62}, {0.93, h * 0.35}, {1.0, 0.1}, {1.06, 0.02}, {1.35, 0.0}, {1.6, -0.03}, {1.66, -0.07}, {1.6, -0.1}, {1.35, -0.06}, {1.06, -0.05}, {0.95, -0.03}}, {.cols = 34, .warp = roll});
  s.hoop("band", [&](double a) { Vec3 p(around(a, 1.64, -0.06)); roll(p); return V2{1.64, p.y}; }, 0.045, {.n = 40});
  s.lathe("band", {{0.95, 0.52}, {0.99, 0.5}, {1.03, 0.12}, {1.0, 0.09}}, {.cols = 30});
  clasp(s, "metal", 1.04, 0.31, 0.2, 0.2);
  // the ticket is stuck in the band
  const Spot t = s.turn({.y = (0.95 * 180) / PI});
  for (int side : {1, -1}) k.cord("ticket", {t.at(-0.02, 0.3, 1.04), t.at(0.03, 0.55, 1.05), t.at(0.1, 0.86, 1.03)}, Girth(s.r * 0.17, s.r * 0.022), s.skin, {.up = t.way(1, 0, 0) * side});
}

void bobblehat(Kit& k) {
  const Spot s = hat(k, {.x = -6});
  const double h = max(1.12, s.dome + 0.35);
  const auto ribbed = [](double deep) { return [deep](Vec3& p, double a) { const double g = 1 + deep * cos(a * 20); p.x *= g; p.z *= g; }; };
  s.lathe("knit", {{0, h}, {0.22, h - 0.02}, {0.5, h - 0.12}, {0.78, h - 0.32}, {0.95, h - 0.6}, {1.02, 0.4}, {1.03, 0.1}, {0.95, 0}}, {.cols = 40, .warp = ribbed(0.012)});
  for (const V2& at : {V2{0.86, h - 0.42}, V2{0.985, h - 0.62}}) s.hoop("stripe", [&] { return V2{at[0] + 0.03, at[1]}; }, Girth(0.05, 0.075), {.up = s.way(0, 1, 0), .n = 36});
  // the cuff, turned up and ribbed
  s.lathe("stripe", {{1.02, 0.42}, {1.1, 0.43}, {1.16, 0.36}, {1.18, 0.16}, {1.15, -0.06}, {1.06, -0.12}, {0.98, -0.06}}, {.cols = 60, .warp = ribbed(0.022)});
  pompon(s, "pompon", {0, h + 0.27, -0.02}, 0.44);
}

/** A rolled edge of fur round a hat, `r` out and `y` up, its hair going out and `rise` up. */
void furEdge(const Spot& s, double r, double y, double rise, double thick, double hair, int round, int hairs) {
  const auto turn = [&](int i) { return (double(i) / hairs) * TAU; };
  const auto pts = filled(hairs, [&](int i) { return s.at(around(turn(i), r, y)); }), ways = filled(hairs, [&](int i) { return s.way(sin(turn(i)), rise, cos(turn(i))); });
  s.hoop("fur", [&] { return V2{r, y}; }, thick, {.cols = 9, .n = round});
  furred(s.k, "fur", pts, ways, s.r * hair, s.skin);
}
void wintercap(Kit& k) {
  const Spot s = hat(k, {.x = -4});
  const double d = max(0, s.dome - 0.35);
  const auto line = cone(s, "felt", {{0, 0, 0}, {0, 0.55 + d, -0.02}, {0.06, 1.05 + d, -0.1}, {0.3, 1.42 + d, -0.24}, {0.72, 1.44 + d, -0.38}, {1.08, 1.12 + d, -0.46}, {1.26, 0.68 + d, -0.46}}, {1.02, 0.98, 0.82, 0.58, 0.4, 0.26, 0.14});
  const Vec3 tip = line.back().clone().applyMatrix4(s.m.clone().invert());
  pompon(s, "fur", {tip.x, tip.y - 0.12, tip.z}, 0.3, 34);
  furEdge(s, 1.05, 0.06, 0.25, 0.23, 0.3, 30, 26);
}

void flowercrown(Kit& k) {
  const Spot s = hat(k, {.size = 1.08, .x = 6});
  const double y = max(0.08, s.dome * 0.35);
  for (int t : {0, 1, 2}) s.hoop("vine", [&](double a) { return V2{1.04 + 0.075 * cos(a * 5 + (t * TAU) / 3), y + 0.075 * sin(a * 5 + (t * TAU) / 3)}; }, 0.06, {.cols = 5, .n = 60});
  constexpr int n = 9;
  for (int i = 0; i < n; i++) {
    const double a = (double(i) / n) * TAU;
    const Vec3 o = s.way(sin(a), 0.5, cos(a));
    if (i % 3 == 0) rose(k, "rose", s.at(around(a, 1.08, y + 0.1)), o, s.r * 0.3, s.skin, i * 40);
    else if (i % 3 == 1) daisy(k, "petal", "middle", s.at(around(a, 1.13, y + 0.1)), o, s.r * 0.34, s.skin, {.turn = i * 17.0});
    else daisy(k, "bell", "middle", s.at(around(a, 1.13, y + 0.1)), o, s.r * 0.27, s.skin, {.petals = 5, .wide = 0.34, .cup = 26, .turn = i * 23.0});
    for (double q : {0.3, 0.42}) {
      const double l = a + q;
      leaf(k, "leaf", s.at(around(l, 1.08, y)), s.way(sin(l + 0.5), q < 0.4 ? 0.75 : -0.35, cos(l + 0.5)), s.way(sin(l), 0.3, cos(l)), s.r * 0.42, s.skin);
    }
  }
}

void goldcrown(Kit& k) {
  const Spot s = hat(k, {.x = -3, .z = 4});
  constexpr int n = 5;
  const auto tall = [](double a) {
    const double f = mod(mod((a * n) / TAU, 1) + 1, 1), t = abs(f * 2 - 1);
    return 0.48 + 0.55 * pow(t, 1.5) + 0.12 * exp(-pow(t / 0.2, 2));
  };
  const auto pointed = [&](Vec3& p, double a) { p.y = 0.08 + p.y * tall(PI / 2 - a); };
  constexpr double in = 0.96;
  s.lathe("gold", {{1.15, 1}, {1.1, 0.75}, {1.06, 0.5}, {1.03, 0.25}, {1.02, 0}}, {.cols = 70, .warp = pointed});
  s.lathe("gold", {{in, 0}, {in + 0.01, 0.25}, {in + 0.04, 0.5}, {in + 0.08, 0.75}, {1.15, 1}}, {.cols = 70, .warp = pointed});
  s.hoop("gold", [&](double a) { return V2{1.165, 0.09 + tall(a)}; }, 0.04, {.cols = 6, .n = 80});
  for (const auto& [y, w] : {V2{0.2, 0.035}, V2{0.46, 0.03}}) {
    const V2 at{1.05 + y * 0.06, y};
    s.hoop("gold", [&] { return at; }, w, {.cols = 6, .n = 36});
  }
  List<V2> cap{{0, 0.78}, {0.35, 0.76}, {0.7, 0.62}, {0.9, 0.42}, {0.97, 0.2}, {0.9, 0.05}};
  for (V2& e : cap) e[1] = max(e[1], e[1] + s.dome - 0.5);
  s.lathe("velvet", cap, {.cols = 30, .warp = [](Vec3& p, double a) { const double g = 1 - 0.05 * abs(sin(a * 4)); p.x *= g; p.z *= g; p.y *= 1 + 0.05 * abs(cos(a * 4)); }});
  for (int i = 0; i < n; i++) {
    const double a = ((i + 0.5) / n) * TAU, b = (double(i) / n) * TAU;
    s.ball("gold", around(b, 1.18, 0.09 + tall(b) + 0.09), 0.115, {.rows = 6, .cols = 10});
    s.ball(i % 2 ? "ruby" : "jewel", around(b, 1.09, 0.36), {0.12, 0.16, 0.07}, {.rows = 6, .cols = 8, .y = (b * 180) / PI});
    s.ball(i % 2 ? "jewel" : "ruby", around(a, 1.08, 0.33), {0.08, 0.08, 0.05}, {.rows = 5, .cols = 8, .y = (a * 180) / PI});
  }
  furEdge(s, 1.05, 0.03, 0.1, 0.15, 0.17, 32, 28);
  for (int i = 0; i < 9; i++) {
    const double a = ((i + 0.3) / 9) * TAU;
    k.lock(s.at(around(a, 1.2, 0.12)), s.way(sin(a) * 0.4, -1, cos(a) * 0.4), {.len = s.r * 0.2, .wide = s.r * 0.055, .thick = 0.6, .skin = s.skin, .points = 4, .sink = "spot", .belly = 0.7});
  }
}

void bobbleband(Kit& k) {
  const Vec3 ahead = k.crown().ahead;
  const Spot s = hat(k);
  constexpr double R = 1.04;
  constexpr int last = 14;
  // over the head from side to side, its ends behind the ears
  const auto pts = filled(last + 1, [&](int i) {
    const double q = ((double(i) / last) * 2 - 1) * 1.75;
    const Vec3 p = s.at(sin(q) * R * 1.02, cos(q) * R * 0.95 - 0.35 + s.dome * 0.4, 0);
    const Onto on = k.flesh.onto(p, true);
    return p.distanceTo(on.p) < s.r * 0.6 || i == 0 || i == last ? on.p + on.n * (s.r * 0.07) : p;
  });
  const auto band = mapped(pts, [&](const Vec3& p, int i) { return i && i < last ? Vec3(p.clone().lerp((pts[i - 1] + pts[i + 1]) * 0.5, 0.5)) : p; });
  s.line("band", band, Girth(0.17, 0.06), {.cols = 9, .up = ahead});
  for (int x : {1, -1}) {
    const Vec3 root = band[7 + x * 3], tip = root + s.way(x * 0.36, 1, 0.05) * (s.r * 1.35);
    s.line("spring", coil(root, tip, s.r * 0.11, 7, s.way(0, 0, 1)), 0.028, {.cols = 5});
    k.bead("band", root, s.r * 0.15, s.skin, {.rows = 5, .cols = 8});
    const Spot t(k, s.m.clone().setPosition(tip), s.r, s.skin);
    pompon(t, "bobble", {0, 0.2, 0}, 0.34, 34);
    // a star sits on each
    for (int i = 0; i < 5; i++) {
      const double q = (i / 5.0) * TAU;
      k.lock(t.at(0, 0.2, 0.31), t.way(sin(q), cos(q), 0.12), {.len = s.r * 0.27, .wide = s.r * 0.085, .thick = 0.45, .flat = t.way(cos(q), -sin(q), 0), .skin = s.skin, .points = 3, .sink = "star", .belly = 0.12});
    }
  }
}

void propellercap(Kit& k) {
  const Spot s = hat(k, {.x = -3});
  const double h = max(0.72, s.dome + 0.16);
  const List<V2> shape{{0.02, h}, {0.3, h - 0.03}, {0.6, h - 0.14}, {0.84, h - 0.33}, {0.98, h - 0.55}, {1.03, 0.04}, {0.98, -0.05}};
  // six gores, sewn with a cord
  for (int i = 0; i < 6; i++) {
    const double a = (i / 6.0) * TAU;
    s.lathe(i % 2 ? "other" : "cloth", shape, {.cols = 6, .arc = V2{a, ((i + 1) / 6.0) * TAU}});
    s.cord("peak", filled(6, [&](int j) { const auto [r, y] = shape[j]; return V3{cos(a) * (r + 0.005), y + 0.005, sin(a) * (r + 0.005)}; }), 0.028, {.cols = 5});
  }
  s.hoop("peak", [] { return V2{1.03, 0}; }, Girth(0.05, 0.075), {.up = s.way(0, 1, 0), .n = 34});
  const Sheet peak = filled(6, [&](int i) {
    const double v = i / 5.0;
    return filled(13, [&](int j) {
      const double q = ((j / 12.0) * 2 - 1) * 1.05, r = 1.0 + v * 0.72 * sqrt(max(0, 1 - pow(q / 1.12, 2)));
      return s.at(around(q, r, 0.02 - 0.16 * v * v + 0.1 * v * (1 - abs(q))));
    });
  });
  k.cloth("peak", peak, {.off = -1, .thick = s.r * 0.06, .even = 0, .skin = s.skin, .press = false});
  s.cord("metal", {{0, h - 0.02, 0}, {0, h + 0.2, 0}, {0, h + 0.36, 0}}, 0.045);
  s.ball("metal", {0, h + 0.02, 0}, {0.15, 0.06, 0.15}, {.rows = 4, .cols = 10});
  s.ball("metal", {0, h + 0.38, 0}, 0.095, {.rows = 6, .cols = 10});
  const Spot top = s.turn({.y = 24, .to = V3{0, h + 0.36, 0}});
  for (int x : {1, -1}) top.ball("blade", {x * 0.5, 0, 0}, {0.5, 0.035, 0.17}, {.rows = 6, .cols = 12, .warp = [x](Vec3& p) { p.z *= 0.45 + 0.6 * (0.5 + 0.5 * p.x * x); }, .x = x * 24.0});
}

void chefhat(Kit& k) {
  const Spot s = hat(k, {.x = -5, .z = 4});
  const double d = max(0, s.dome - 0.6);
  const auto pleat = [&](Vec3& p, double a) {
    const double f = min(1, max(0, (p.y - d - 0.5) / 0.5)), g = 1 - 0.085 * f * abs(sin(a * 9));
    p.x *= g;
    p.z *= g;
    p.y += 0.05 * f * sin(a * 2 + 1);
    p.x += 0.14 * f * f;
  };
  s.lathe("linen", {{0, 1.5 + d}, {0.4, 1.56 + d}, {0.85, 1.58 + d}, {1.2, 1.46 + d}, {1.34, 1.24 + d}, {1.28, 0.98 + d}, {1.12, 0.74 + d}, {1.0, 0.56 + d}, {0.97, 0.5 + d}}, {.cols = 72, .warp = pleat});
  s.lathe("band", {{1.0, 0.6 + d}, {1.045, 0.58 + d}, {1.05, 0.3}, {1.05, 0.02}, {1.0, -0.03}}, {.cols = 30});
  for (double y : {0.06, 0.53 + d}) s.hoop("seam", [&] { return V2{1.05, y}; }, 0.022, {.cols = 5, .n = 34});
  s.cord("seam", {{0.02, 0.05, -1.055}, {0.03, 0.3, -1.06}, {0.02, 0.55 + d, -1.055}}, 0.022, {.cols = 5});
}

void piratehat(Kit& k) {
  const Spot s = hat(k, {.x = -2, .z = -3});
  const double h = max(0.78, s.dome + 0.22);
  const auto cock = [&](Vec3& p) {
    // three corners: one ahead and two behind; between them the brim stands up against the crown
    const double r = hypot(p.x, p.z), a = atan2(p.x, p.z), o = max(0, r - 1.04), c = 0.5 + 0.5 * cos(a * 3 + PI), g = r > 1.04 ? (1.04 + o * lerp(0.98, 0.3, c)) / r : 1;
    p.x *= g;
    p.z *= g;
    p.y += o * lerp(0.12, 1.05, c);
    p.y = max(p.y, s.over(p.x, p.z));
  };
  s.lathe("felt", {{0, h}, {0.4, h - 0.02}, {0.75, h - 0.1}, {0.94, h - 0.28}, {1.0, 0.2}, {1.04, 0.02}, {1.35, 0.03}, {1.7, 0.05}, {1.92, 0.05}, {1.96, 0.02}, {1.92, -0.02}, {1.7, -0.02}, {1.35, -0.03}, {1.04, -0.05}, {0.95, -0.02}}, {.cols = 54, .warp = cock});
  s.hoop("braid", [&](double a) { Vec3 p(around(a, 1.95, 0.03)); cock(p); return V2{hypot(p.x, p.z), p.y}; }, 0.055, {.cols = 7, .n = 66});
  // a fish that has been eaten, on the side that is cocked behind the left corner
  const Spot b = s.turn({.y = 60});
  const auto at = [](double x, double v, double out = 0) { return V3{x, 0.52 + v, 1.4 + 0.03 + v * 0.16 - x * x * 0.14 + out}; };
  b.cord("bone", {at(-0.42, 0), at(-0.1, 0.03), at(0.25, 0)}, 0.035, {.cols = 5});
  for (double x : {-0.26, -0.1, 0.06}) b.cord("bone", {at(x - 0.07, 0.17 + x * 0.06), at(x, 0.02), at(x - 0.07, -0.15 - x * 0.06)}, 0.025, {.cols = 5});
  b.ball("bone", at(0.36, 0), {0.17, 0.135, 0.06}, {.rows = 6, .cols = 10});
  b.ball("felt", at(0.4, 0.03, 0.055), 0.035, {.rows = 4, .cols = 6});
  for (int v : {1, -1}) b.cord("bone", {at(-0.42, 0), at(-0.5, 0.07 * v), at(-0.62, 0.16 * v)}, 0.04, {.cols = 5});
  // the plume curls out of the other side
  const Spot f = s.turn({.y = -62});
  const List<V3> spine{{0, 0.3, 1.12}, {0.1, 0.85, 1.22}, {0.3, 1.25, 1.1}, {0.62, 1.42, 0.82}, {0.9, 1.3, 0.52}};
  f.cord("bone", spine, [](double t) { return 0.035 * (1 - t * 0.7); }, {.cols = 5});
  for (int i = 0; i < 22; i++) {
    const double t = 0.12 + (i / 22.0) * 0.86, v = t * 4;
    const int j = min(3, int(floor(v)));
    const Vec3 a(spine[j]), e(spine[j + 1]), q = a.clone().lerp(e, v - j), d = (e - a).normalize();
    for (int side : {1, -1}) k.lock(f.at(q.x, q.y, q.z), f.way(d.x * 0.9, d.y * 0.9 - 0.25, d.z * 0.9) + f.way(0.25 * side, 0, 0.95 * side), {.len = s.r * (0.42 * sin(PI * min(1, 0.22 + t * 0.7))), .wide = s.r * 0.075, .thick = 0.3, .droop = 0.35, .skin = s.skin, .points = 4, .sink = "plume", .belly = 0.5});
  }
}

void witchhat(Kit& k) {
  const Spot s = hat(k, {.x = -7, .z = 3});
  const double d = max(0, s.dome - 0.5);
  cone(s, "felt", {{0, -0.04, 0}, {0, 0.6 + d, -0.03}, {-0.02, 1.2 + d, -0.12}, {-0.14, 1.75 + d, -0.3}, {-0.4, 2.1 + d, -0.55}, {-0.62, 2.05 + d, -0.95}, {-0.5, 1.8 + d, -1.2}}, {1.0, 0.86, 0.68, 0.48, 0.32, 0.18, 0.04});
  const auto wave = [&](Vec3& p) {
    const double r = hypot(p.x, p.z), a = atan2(p.x, p.z);
    p.y += max(0, r - 1) * (0.17 * sin(a * 3 + 0.9) + 0.1 * sin(a * 5) - 0.12 * max(0, p.z / either(r, 1)));
    p.y = max(p.y, s.over(p.x, p.z) + (p.y > -0.03 ? 0.05 : 0));
  };
  s.lathe("felt", {{0.9, 0.05}, {1.25, 0.06}, {1.7, 0.03}, {2.08, -0.05}, {2.13, -0.09}, {2.06, -0.12}, {1.7, -0.05}, {1.25, -0.02}, {0.9, -0.05}}, {.cols = 44, .warp = wave});
  s.lathe("band", {{0.95, 0.44}, {0.975, 0.43}, {1.045, 0.08}, {1.0, 0.05}}, {.cols = 28});
  clasp(s, "metal", 1.03, 0.25, 0.22, 0.21);
  // a patch on the cone, and the stitches round it
  const Spot t = s.turn({.y = 66});
  const auto at = [&](double x, double y) { return V3{x, y + d, lerp(0.87, 0.69, (y - 0.6) / 0.6) - x * x * 0.55}; };
  k.cloth("patch", filled(5, [&](int i) { return filled(5, [&](int j) { return t.at(at(-0.2 + 0.1 * j + 0.03 * (i - 2), 0.72 + 0.1 * i)); }); }), {.off = -1, .thick = s.r * 0.035, .even = 0, .skin = s.skin, .press = false});
  for (const auto& [x, y, u, v] : {V4{-0.24, 0.8, 0.1, 0}, V4{-0.21, 1.0, 0.1, 0.02}, V4{0.17, 0.8, 0.1, 0}, V4{0.2, 1.0, 0.1, 0.02}, V4{-0.08, 0.68, 0, 0.09}, V4{0.08, 0.68, 0, 0.09}, V4{-0.03, 1.08, 0, 0.09}, V4{0.12, 1.08, 0, 0.09}}) {
    V3 a = at(x, y), b = at(x + u, y + v);
    a[2] += 0.05;
    b[2] += 0.05;
    t.cord("stitch", {a, {(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + 0.01}, b}, 0.018, {.cols = 4});
  }
}

void halo(Kit& k) {
  const Spot s = hat(k, {.x = 5, .z = -5, .bare = true});
  const double y = s.dome + 0.95;
  s.hoop("light", [&] { return V2{0.98, y}; }, Girth(0.12, 0.085), {.cols = 9, .n = 36});
  s.cord("wire", {{0, s.dome * 0.7, -0.55}, {0, s.dome + 0.4, -1.02}, {0, y - 0.02, -0.98}}, 0.022, {.cols = 5});
}

void unicornhorn(Kit& k) {
  const Spot s = hat(k, {.size = 0.9, .x = 16});
  constexpr double h = 2.1;
  constexpr int n = 70;
  const double d = s.dome;
  s.lathe("horn", {{0.03, h + d}, {0.1, h * 0.82 + d}, {0.17, h * 0.6 + d}, {0.24, h * 0.38 + d}, {0.31, h * 0.16 + d}, {0.37, d - 0.05}, {0.38, d - 0.4}}, {.cols = 14});
  s.line("groove", filled(n + 1, [&](int i) { const double f = double(i) / n, q = f * 5.5 * TAU, r = lerp(0.36, 0.05, f); return s.at(cos(q) * r, d - 0.02 + f * h * 0.97, sin(q) * r); }), [](double f) { return 0.055 * (1 - f * 0.65); }, {.cols = 6});
  s.hoop("band", [&] { return V2{0.4, d - 0.02}; }, 0.09, {.n = 20});
  // the ribbon goes down both sides of the head and under it
  const Vec3 ahead = k.crown().ahead;
  const auto band = filled(13, [&](int i) {
    const double q = ((i / 12.0) * 2 - 1) * 1.9;
    const Onto on = k.flesh.onto(s.at(sin(q) * 1.1, cos(q) * 1.05 - 0.3 + d * 0.6, 0.02), true);
    return on.p + on.n * (s.r * 0.035);
  });
  s.line("band", band, Girth(0.13, 0.035), {.cols = 8, .up = ahead});
  for (int x : {1, -1}) {
    const Vec3 &p = band[6 + x * 2], o = s.way(x * 0.75, 0.6, 0.35);
    rose(k, "rose", p, o, s.r * 0.33, s.skin, x * 30);
    for (double t : {0.6, -0.7}) leaf(k, "leaf", p, s.way(x * 0.6, -0.5 + 0.2 * t, t), o, s.r * 0.42, s.skin);
  }
}

List<WearDef> hats() {
  return {
    {
      .id = "strawhat", .label = "Straw hat", .about = "A sun hat of plaited straw with a ribbon, its brim gone soft and frayed.", .slot = "head",
      .channels = {{"straw", {.kind = "straw", .color = "#dfbd6a"}}, {"plait", {.kind = "braid", .color = "#c49a48"}}, {"ribbon", {.kind = "cloth", .color = "#a83a3a"}}},
      .not_ = {"chicken", "hippo", "horse", "panda", "pig", "rabbit", "bear", "boar", "butterfly", "turtle", "pterosaur"},
      .build = strawhat,
    },
    {
      .id = "tophat", .label = "Top hat", .about = "A stovepipe of brushed felt with a satin band, a buckle and a ticket for a race long run.", .slot = "head",
      .channels = {{"felt", {.kind = "felt", .color = "#2f2c34"}}, {"band", {.kind = "cloth", .color = "#7c2f3a"}}, {"metal", {.kind = "metal", .color = "#cfae5e"}}, {"ticket", {.kind = "plastic", .color = "#eee2c4"}}},
      .not_ = {"bear", "duck", "fish", "octopus", "rabbit", "snake", "songbird", "spider", "bat", "dragon", "griffin", "panda", "parrot", "penguin", "pigeon", "pterosaur"},
      .build = tophat,
    },
    {
      .id = "bobblehat", .label = "Bobble hat", .about = "A knitted cap with a turned-up cuff and a pompon that is too big for it.", .slot = "head",
      .channels = {{"knit", {.kind = "knit", .color = "#2f6f8f"}}, {"stripe", {.kind = "knit", .color = "#efe2c4"}}, {"pompon", {.kind = "knit", .color = "#d9553b"}}},
      .not_ = {"bear", "penguin", "dragon", "duck", "panda", "parrot", "pigeon", "songbird", "pterosaur"},
      .build = bobblehat,
    },
    {
      .id = "wintercap", .label = "Winter cap", .about = "Red felt trimmed with white fur, its tip fallen over to one side by its bobble.", .slot = "head",
      .channels = {{"felt", {.kind = "felt", .color = "#b52f33"}}, {"fur", {.kind = "fur", .color = "#f4efe4"}}},
      .not_ = {"pterosaur"},
      .build = wintercap,
    },
    {
      .id = "flowercrown", .label = "Flower crown", .about = "Daisies, roses and leaves on three stems plaited into a ring.", .slot = "head",
      .channels = {{"vine", {.kind = "braid", .color = "#6b7f3a"}}, {"leaf", {.kind = "cloth", .color = "#4f8a45"}}, {"petal", {.kind = "cloth", .color = "#f7f0df"}}, {"middle", {.kind = "cloth", .color = "#e7ad33"}}, {"rose", {.kind = "cloth", .color = "#d8586f"}}, {"bell", {.kind = "cloth", .color = "#7d7fc4"}}},
      .not_ = {"duck", "hippo", "rhino", "sheep", "deer", "antelope", "dog", "goat", "griffin", "pterosaur"},
      .build = flowercrown,
    },
    {
      .id = "goldcrown", .label = "Crown", .about = "A heavy crown with five points, a velvet cap in it and a rim of spotted fur.", .slot = "head",
      .channels = {{"gold", {.kind = "metal", .color = "#dcae3c"}}, {"velvet", {.kind = "felt", .color = "#84233c"}}, {"fur", {.kind = "fur", .color = "#f3ecdd"}}, {"spot", {.kind = "fur", .color = "#2f2a2a"}}, {"jewel", {.kind = "plastic", .color = "#2f8f7a"}}, {"ruby", {.kind = "plastic", .color = "#c4304a"}}},
      .not_ = {"bee", "cat", "chicken", "cow", "duck", "fish", "frog", "jellyfish", "lion", "whale", "ant", "butterfly", "dragon", "dragonfly", "flamingo", "griffin", "ostrich", "peacock", "pterosaur"},
      .build = goldcrown,
    },
    {
      .id = "bobbleband", .label = "Bobble band", .about = "A hair band with two sprung bobbles that never quite keep still.", .slot = "head",
      .channels = {{"band", {.kind = "plastic", .color = "#3c4a7a"}}, {"spring", {.kind = "metal", .color = "#c7ccd2"}}, {"bobble", {.kind = "knit", .color = "#e8743b"}}, {"star", {.kind = "plastic", .color = "#f5d24e"}}},
      .not_ = {"pterosaur"},
      .build = bobbleband,
    },
    {
      .id = "propellercap", .label = "Propeller cap", .about = "A cap in two colours with a peak and a propeller. It has not lifted anybody yet.", .slot = "head",
      .channels = {{"cloth", {.kind = "cloth", .color = "#c93f3a"}}, {"other", {.kind = "cloth", .color = "#f0c541"}}, {"peak", {.kind = "cloth", .color = "#33608f"}}, {"blade", {.kind = "plastic", .color = "#4aa35d"}}, {"metal", {.kind = "metal", .color = "#c2c6cb"}}},
      .not_ = {"ant", "bee", "butterfly", "dragonfly", "pterosaur"},
      .build = propellercap,
    },
    {
      .id = "chefhat", .label = "Cook's hat", .about = "Tall, white and starched, with a hundred pleats. One is said to stand for every way to cook an egg.", .slot = "head",
      .channels = {{"linen", {.kind = "cloth", .color = "#f4f0e6"}}, {"band", {.kind = "cloth", .color = "#e3dccb"}}, {"seam", {.kind = "cloth", .color = "#5d7f9c"}}},
      .not_ = {"octopus", "pig", "pterosaur"},
      .build = chefhat,
    },
    {
      .id = "piratehat", .label = "Captain's cocked hat", .about = "Its brim is cocked on three sides and edged with braid; the badge is what was left of a good dinner.", .slot = "head",
      .channels = {{"felt", {.kind = "felt", .color = "#33303a"}}, {"braid", {.kind = "braid", .color = "#d1a848"}}, {"bone", {.kind = "plastic", .color = "#efe7d2"}}, {"plume", {.kind = "hair", .color = "#c4473f"}}},
      .not_ = {"crab", "parrot", "pigeon", "songbird", "pterosaur"},
      .build = piratehat,
    },
    {
      .id = "witchhat", .label = "Pointed hat", .about = "A black pointed hat with a crooked tip, a patch and a buckle, for brewing in the rain.", .slot = "head",
      .channels = {{"felt", {.kind = "felt", .color = "#3a3346"}}, {"band", {.kind = "leather", .color = "#7b4a9a"}}, {"metal", {.kind = "metal", .color = "#d3b052"}}, {"patch", {.kind = "check", .color = "#7d8f4c"}}, {"stitch", {.kind = "cloth", .color = "#e8dfc6"}}},
      .not_ = {"cat", "bat", "pterosaur"},
      .build = witchhat,
    },
    {
      .id = "halo", .label = "Halo", .about = "It floats over the head by itself; the wire is only there for the photograph.", .slot = "head",
      .channels = {{"light", {.kind = "glow", .color = "#ffe58a"}}, {"wire", {.kind = "metal", .color = "#c9c4b4"}}},
      .not_ = {"pterosaur"},
      .build = halo,
    },
    {
      .id = "unicornhorn", .label = "Horn on a band", .about = "A twisted horn on a ribbon with two paper roses. Nobody asks.", .slot = "head",
      .channels = {{"horn", {.kind = "plastic", .color = "#f0e3c0"}}, {"groove", {.kind = "metal", .color = "#dcb65a"}}, {"band", {.kind = "cloth", .color = "#d984a8"}}, {"rose", {.kind = "cloth", .color = "#8fb8d8"}}, {"leaf", {.kind = "cloth", .color = "#5f9a5a"}}},
      .not_ = {"rhino", "pterosaur"},
      .build = unicornhorn,
    },
  };
}

}  // namespace
}  // namespace fx::animals::wardrobe

namespace fx {
void bring_animals_wardrobe_hats() { animals::registerWear(animals::wardrobe::hats()); }
}  // namespace fx
