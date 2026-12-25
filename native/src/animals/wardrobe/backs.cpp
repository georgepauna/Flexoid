#include "../../core/math.h"
#include "../wear.h"
#include "coats.h"
#include "necks.h"

namespace fx::animals::wardrobe {
namespace {

/** A ball made square: the lower `e`, the more so. */
void boxy(Vec3& p, double e) {
  p.x = sign(p.x) * pow(abs(p.x), e);
  p.y = sign(p.y) * pow(abs(p.y), e);
  p.z = sign(p.z) * pow(abs(p.z), e);
}
/** A strap round the trunk at a place of the back, whichever way the trunk stands. */
void girth(Kit& k, const Back& b, std::string_view strap, std::string_view metal, double shift = 0, double wide = 0.2) {
  const auto s = k.strap(strap, b.c + b.along * (shift * b.r), b.along, {.wide = b.r * wide, .thick = b.r * 0.055, .lie = true});
  const RingPoint& e = s[int(fx::round(double(s.size()) * 0.31))];
  buckle(k, metal, e, b.r * wide * 1.15, square({0, 1, 0}, b.along), k.trunkAt(e.p));
}
/** Straps from the pack forward round the front of the breast, on an animal that stands level. */
void yoke(Kit& k, const Back& b, std::string_view channel) {
  if (b.along.z < 0.75 || !k.anchors.has("girth")) return;
  const Trunk t = trunk(k);
  const Anchor a = breast(k, lerp(t.g.at.z, t.chest, 0.55));
  band(k, channel, {.wide = 0.17, .thick = 0.05, .a = &a});
}
/** How big a thing on the back is made: by the trunk's width, and no longer than there is back. */
double size(const Kit& k, const Back& b) {
  const Anchor* g = k.anchors.find("girth");
  return min(b.r, g ? g->r * 1.15 : b.r);
}

void rucksack(Kit& k) {
  const Back b = back(k, 0.68);
  const double u = size(k, b) * 0.86;
  const Spot s = onBack(k, b, u);
  girth(k, b, "leather", "metal", 0.05);
  yoke(k, b, "leather");
  s.ball("canvas", {0, 0.3, 0}, {0.72, 0.52, 0.78}, {.rows = 14, .cols = 28, .warp = [](Vec3& p) { boxy(p, 0.55); }});
  // the lid comes over the end at the head and is strapped down on top
  s.ball("canvas", {0, 0.66, 0.18}, {0.78, 0.26, 0.68}, {.rows = 10, .cols = 28, .warp = [](Vec3& p) { boxy(p, 0.5); if (p.y < 0) p.y *= 0.7; p.y -= 0.12 * p.x * p.x; }});
  s.cord("leather", filled(13, [](int i) { const double x = lerp(-0.76, 0.76, i / 12.0); return V3{x, 0.62 - 0.05 * x * x, -0.5 + 0.12 * x * x * x * x}; }), 0.035, {.cols = 5});
  for (double x : {0.34, -0.34}) {
    s.cord("leather", {{x, 0.93, 0.35}, {x, 0.94, 0}, {x, 0.9, -0.4}, {x, 0.72, -0.62}, {x, 0.45, -0.8}}, Girth(0.075, 0.03), {.cols = 6, .up = s.way(1, 0, 0)});
    const auto corner = [&](double a, double z) { return V3{x + a, 0.86 - (z + 0.42) * -0.9 - 0.01, z}; };
    s.cord("metal", {corner(-0.12, -0.38), corner(0.12, -0.38), corner(0.12, -0.56), corner(-0.12, -0.56)}, 0.028, {.closed = true, .cols = 6});
  }
  // a pocket on each side, a bedroll behind and a mug beside it
  for (int x : {1, -1}) {
    s.ball("canvas", {x * 0.74, 0.22, -0.02}, {0.17, 0.32, 0.42}, {.rows = 10, .cols = 18, .warp = [](Vec3& p) { boxy(p, 0.6); }});
    s.cord("leather", {{x * 0.8, 0.5, -0.36}, {x * 0.93, 0.4, -0.2}, {x * 0.94, 0.4, 0.1}, {x * 0.8, 0.5, 0.34}}, 0.04, {.cols = 5});
    s.ball("metal", {x * 0.95, 0.35, -0.04}, 0.05, {.rows = 5, .cols = 8});
  }
  constexpr double L = 0.92, r = 0.27;
  const Spot roll = s.turn({.z = 90, .to = V3{0, 0.42, -1.02}});
  roll.lathe("roll", {{0.001, L}, {r * 0.4, L + 0.01}, {r * 0.85, L}, {r, L - 0.06}, {r * 0.97, 0.3}, {r, 0}, {r * 0.97, -0.3}, {r, -L + 0.06}, {r * 0.85, -L}, {r * 0.4, -L - 0.01}, {0.001, -L}}, {.cols = 20});
  for (int e : {1, -1}) roll.line("leather", filled(26, [&](int i) { const double f = i / 25.0, q = f * 2.4 * TAU, w = r * (0.12 + 0.8 * f); return roll.at(cos(q) * w, e * (L + 0.012), sin(q) * w); }), 0.018, {.cols = 4});
  for (double x : {0.42, -0.42}) roll.hoop("leather", [&] { return V2{r * 1.03, x}; }, Girth(0.02, 0.06), {.up = roll.way(0, 1, 0), .n = 22});
  const Spot mug = s.turn({.x = 8, .to = V3{0.98, 0, -0.62}});
  mug.lathe("metal", {{0, 0.02}, {0.13, 0.02}, {0.145, 0.26}, {0.165, 0.28}, {0.165, 0.25}, {0.155, 0}, {0, -0.02}}, {.cols = 16});
  mug.cord("metal", {{0.15, 0.22, 0}, {0.27, 0.19, 0}, {0.27, 0.09, 0}, {0.15, 0.06, 0}}, 0.022, {.cols = 5});
  mug.cord("leather", {{0, 0.24, 0.15}, {-0.1, 0.42, 0.22}, {-0.2, 0.5, 0.3}}, 0.02, {.cols = 5});
}

void flowerbasket(Kit& k) {
  const Back b = back(k, 0.62);
  const double u = size(k, b) * 0.8;
  const Spot s = onBack(k, b, u);
  // (upright on an upright back)
  const Spot up = b.along.z < 0.6 ? facing(k, b.p + b.n * (u * 0.92) + b.along * (-u * 0.3), b.along, b.n, u, b.skin) : s;
  girth(k, b, "strap", "metal");
  yoke(k, b, "strap");
  // the weave: ribs that go over and under
  up.lathe("wicker", {{0.8, 0.74}, {0.9, 0.72}, {0.95, 0.55}, {0.93, 0.3}, {0.86, 0.05}, {0.76, -0.2}}, {.cols = 48, .warp = [](Vec3& p, double a, int i) { const double g = 1 + 0.03 * cos(a * 24 + i * PI); p.x *= g; p.z *= g * 1.12; }});
  const auto oval = [](double r, double a) { return r * hypot(sin(a), cos(a) * 1.12); };
  for (int i = 0; i < 5; i++) up.hoop("wicker", [&](double a) { return V2{oval(lerp(0.87, 0.96, i / 4.0) + 0.02 * cos(a * 24 + i * PI), a), 0.02 + i * 0.14}; }, 0.042, {.cols = 5, .n = 48});
  for (int q : {0, 1}) up.hoop("rim", [&](double a) { return V2{oval(0.93 + 0.04 * cos(a * 12 + q * PI), a), 0.76 + 0.045 * sin(a * 12 + q * PI)}; }, 0.055, {.cols = 6, .n = 60});
  for (double q : {0.03, -0.03}) up.line("rim", filled(21, [&](int i) { const double a = lerp(-1.62, 1.62, i / 20.0); return up.at(sin(a) * 0.94, 0.7 + cos(a) * 0.98, q * cos(i * 1.9) * 1.6); }), 0.045, {.cols = 6});
  up.lathe("leaf", {{0, 0.96}, {0.5, 0.9}, {0.86, 0.7}}, {.cols = 18, .warp = [](Vec3& p) { p.z *= 1.1; }});
  constexpr int n = 13;
  const Skin& sk = b.skin;
  for (int i = 0; i < n; i++) {
    const double q = i * 2.39996, r = 0.78 * sqrt((i + 0.4) / n);
    const Vec3 p = up.at(cos(q) * r, 1.0 + 0.2 * (1 - r) + 0.06 * sin(i * 5), sin(q) * r * 1.1), o = up.way(cos(q) * r * 0.9, 1, sin(q) * r * 0.9);
    if (i % 3 == 0) rose(k, "rose", p, o, u * 0.23, sk, i * 31);
    else if (i % 3 == 1) daisy(k, "petal", "middle", p, o, u * 0.27, sk, {.turn = i * 13.0});
    else daisy(k, "blue", "middle", p, o, u * 0.23, sk, {.petals = 5, .wide = 0.36, .cup = 28, .turn = i * 23.0});
  }
  for (int i = 0; i < 14; i++) {
    const double q = (i / 14.0) * TAU + 0.2;
    leaf(k, "leaf", up.at(cos(q) * 0.72, 0.8, sin(q) * 0.8), up.way(cos(q), 0.25 + 0.35 * sin(i * 4), sin(q)), up.way(0, 1, 0), u * (0.42 + 0.08 * sin(i * 3)), sk);
  }
  bow(k, "strap", up.at(0.98, 0.5, 0), up.way(1, 0.1, 0), up.way(0, 1, 0), u * 0.26, sk, {.ends = 1.3, .wide = 0.7});
}

void littlewings(Kit& k) {
  const Back b = back(k, 0.78);
  const double u = max(size(k, b), 0.05) * 1.25;
  const Spot s = onBack(k, b, u, -b.r * 0.02);
  girth(k, b, "strap", "metal", 0, 0.16);
  yoke(k, b, "strap");
  s.ball("strap", {0, 0.05, 0}, {0.24, 0.09, 0.34}, {.rows = 7, .cols = 14});
  struct Row { int n; double first, last, wide; Str channel; double lift; };
  static const List<Row> rows{{9, 0.55, 1.25, 0.11, "feather", 0}, {8, 0.38, 0.72, 0.1, "down", 0.03}, {7, 0.22, 0.4, 0.09, "feather", 0.06}};
  for (int x : {1, -1}) {
    const auto bone = [&](double f) { return s.at(x * (0.12 + 0.42 * f + 0.1 * sin(f * 3)), 0.08 + 0.78 * sin(f * 1.75), 0.06 + 0.2 * sin(f * 2.6) - 0.1 * f); };
    const Vec3 flat = s.way(x * 0.9, -0.25, 0.32);
    // the bone, and the feathers that hang from it: long ones, and two rows of small ones over them
    k.cord("down", {bone(0), bone(0.25), bone(0.5), bone(0.75), bone(1)}, [&](double f) { return u * lerp(0.085, 0.045, f); }, b.skin, {.cols = 7});
    for (const Row& row : rows) for (int i = 0; i < row.n; i++) {
      const double f = (i + 0.5) / row.n, a = lerp(-0.25, 1.05, pow(f, 1.1));
      const Vec3 d = s.way(x * (0.28 + 0.25 * f), sin(a), -cos(a));
      k.lock(bone(min(1, 0.08 + f * 0.95)) + flat * (u * row.lift), d, {.len = u * lerp(row.first, row.last, pow(f, 0.8)), .wide = u * row.wide, .thick = 0.2, .droop = 0.12, .flat = Vec3().crossVectors(d, flat).normalize(), .skin = b.skin, .points = 6, .sink = row.channel, .belly = 0.62});
    }
  }
}

void windupkey(Kit& k) {
  const Anchor* own = !k.anchors.has("girth") || k.skel.roles.back.empty() ? &k.need("saddle") : nullptr;
  Back b = back(k, 0.52);
  if (own) {
    b.p = own->at;
    b.n = k.flesh.normal(own->at);
    b.along = square({0, 0, 1}, b.n);
    b.skin = k.skinAt(own->at);
    b.r = clamp(own->r, 0.04, 0.16);
  }
  const double u = max(0.045, min(size(k, b), own ? 1 : k.need("girth").r) * 0.62);
  const Spot s = onBack(k, b, u), t = s.turn({.x = 9, .z = -8});
  // a plate screwed on, a keyhole collar, the shaft and the two wings of the key
  s.lathe("plate", {{0, 0.12}, {0.5, 0.12}, {0.62, 0.09}, {0.66, 0.02}, {0.66, -0.25}}, {.cols = 24});
  for (int i = 0; i < 4; i++) {
    const double a = (i / 4.0) * TAU + 0.78;
    const Spot screw = s.turn({.y = i * 37.0, .to = V3{sin(a) * 0.48, 0.12, cos(a) * 0.48}});
    screw.lathe("brass", {{0, 0.05}, {0.07, 0.04}, {0.09, 0}}, {.cols = 10});
    screw.cord("dark", {{-0.06, 0.055, 0}, {0, 0.06, 0}, {0.06, 0.055, 0}}, 0.014, {.cols = 4});
  }
  t.lathe("brass", {{0, 1.0}, {0.1, 1.0}, {0.11, 0.9}, {0.1, 0.34}, {0.2, 0.31}, {0.22, 0.22}, {0.2, 0.12}, {0.24, 0.05}}, {.cols = 14});
  t.ball("brass", {0, 1.12, 0}, {0.13, 0.2, 0.2}, {.rows = 8, .cols = 12});
  constexpr double R = 0.36;
  for (int z : {1, -1}) {
    const auto ring = filled(26, [&](int i) { const double q = (i / 26.0) * TAU; return t.at(0, 1.3 + cos(q) * R * 0.92 + 0.02, z * (0.56 + sin(q) * R)); });
    t.line("brass", ring, Girth(0.085, 0.13), {.closed = true, .cols = 8, .up = t.way(1, 0, 0)});
    t.cord("brass", {{0, 1.1, 0}, {0, 1.16, z * 0.12}, {0, 1.24, z * 0.26}}, 0.11, {.cols = 8});
  }
}

void ridingsaddle(Kit& k) {
  const Trunk b = trunk(k);
  const Anchor& g = b.g;
  const auto m = core(k);
  const double t = b.t, R = g.r, z0 = lerp(b.hips, g.at.z, 0.42), z1 = g.at.z + R * 0.32, zc = (z0 + z1) / 2, h = min((z1 - z0) / 2, R * 0.95), top = onRibs(k, m(zc), 0, 0).y;
  k.cover("pad", backBetween(k, zc - h * 1.16, zc + h * 1.16), {.reach = R * 1.7, .off = t * 0.4, .thick = t * 1.2, .rows = 14, .cols = 26, .hem = "trim", .over = true, .to = [&](double f) { return top - R * 0.82 + R * 0.16 * pow(2 * f - 1, 2); }});
  const auto on = [&](double u, double a, double off) { return onRibs(k, m(zc + u * h), a, off); };
  const auto rise = [](double u) { return 0.36 * exp(-pow((u - 0.86) / 0.2, 2)) + 0.56 * exp(-pow((u + 0.88) / 0.24, 2)); };
  // the flaps first, the seat over them
  for (int x : {1, -1}) {
    const Sheet flap = filled(9, [&](int i) {
      const double v = i / 8.0;
      return filled(9, [&](int j) {
        const double w = ((j / 8.0) * 2 - 1) * (0.62 - 0.2 * pow(v, 3));
        return on(w + 0.12 + 0.12 * v, x * lerp(0.35, 1.32, v), t * 2.2);
      });
    });
    k.cloth("dark", flap, {.off = t * 1.9, .thick = t * 0.8, .even = 1, .skin = k.trunkAt, .press = false});
    // stirrup leather and iron
    const Vec3 a = on(0.18, x * 0.72, t * 3.4), e = on(0.2, x * 1.5, t * 2.6), q = e + Vec3(x * R * 0.03, -R * 0.12, 0);
    const double l = R * 0.34, w = R * 0.17;
    k.cord("leather", {a, a.clone().lerp(e, 0.5).add({x * t * 0.6, 0, 0}), e, q}, Girth(R * 0.055, t * 0.35), k.trunkAt, {.cols = 6, .up = Vec3(x, 0, 0)});
    const auto iron = [&](double down, double ahead) { return Vec3(0, -l * down, w * ahead) + q; };
    k.cord("metal", {iron(0, 0), iron(0.25, 0.75), iron(0.75, 1), iron(1, 0.9), iron(1, 0), iron(1, -0.9), iron(0.75, -1), iron(0.25, -0.75)}, R * 0.03, k.trunkAt(e), {.closed = true, .cols = 7});
    k.cord("metal", {iron(1, 0.85), iron(1, 0), iron(1, -0.85)}, Girth(R * 0.06, R * 0.022), k.trunkAt(e), {.cols = 6, .up = {1, 0, 0}});
    k.anchor(x > 0 ? "stirrupLeft" : "stirrupRight", {.bone = k.skel.names[0], .at = q + Vec3(0, -l * 0.94, 0), .r = w});
  }
  const Sheet seat = filled(19, [&](int i) {
    const double u = (i / 18.0) * 2 - 1;
    return filled(13, [&](int j) {
      const double v = (j / 12.0) * 2 - 1, wide = lerp(0.62, 0.86, smoothstep(0.7, -0.9, u)) * (1 - 0.25 * pow(abs(u), 6));
      return on(u, v * wide, t * 3.1) + Vec3(0, 1, 0) * (R * rise(u) * pow(max(0, 1 - v * v), 0.6)) + Vec3(0, 0, u < -0.6 ? -R * 0.12 * rise(u) : 0);
    });
  });
  const Sheet G = k.cloth("leather", seat, {.off = t * 2.4, .thick = t * 1.6, .even = 1, .hem = "dark", .skin = k.trunkAt, .press = false});
  // the seam round the seat, the studs, the handle on the pommel
  List<Vec3> round, seam;
  for (const auto& r : G) round.push_back(r[3]);
  for (size_t i = G.size(); i--;) round.push_back(G[i][9]);
  for (size_t i = 0; i < round.size(); i += 2) seam.push_back(round[i] + Vec3(0, t * 0.12, 0));
  k.cord("trim", seam, t * 0.22, k.trunkAt, {.closed = true, .cols = 5});
  for (int i : {3, 15}) for (int j : {1, 11}) {
    const Vec3& p = G[i][j];
    facing(k, p, (p - m(p.z)).normalize(), {0, 0, 1}, R * 0.06, k.trunkAt(p)).lathe("metal", {{0, 0.5}, {0.5, 0.42}, {0.95, 0.15}, {1, 0}}, {.cols = 10});
  }
  const Vec3& pommel = G[17][6];
  k.cord("dark", mapped(List<double>{-1, -0.75, 0, 0.75, 1}, [&](double x) { return pommel + Vec3(x * R * 0.17, R * (0.27 - 0.32 * pow(abs(x), 3)), R * 0.04); }), R * 0.045, k.trunkAt(pommel));
  const auto s = k.strap("dark", g.at, g.ahead, {.wide = R * 0.2, .thick = t * 0.9, .off = [&](const Vec3& p) { return p.y > top - R * 0.86 ? t * 2 : t * 0.4; }, .lie = true});
  const RingPoint& e = s[int(fx::round(double(s.size()) * 0.33))];
  buckle(k, "metal", e, R * 0.22, {0, 1, 0}, k.trunkAt(e.p));
  const Anchor a = breast(k, lerp(g.at.z, trunk(k).chest, 0.6));
  band(k, "dark", {.wide = 0.13, .thick = 0.045, .a = &a});
  k.anchor("rider", {.bone = k.skel.names[0], .at = G[9][6] + Vec3(0, t * 0.5, 0), .r = R * 0.8});
}

List<WearDef> backs() {
  return {
    {
      .id = "rucksack", .label = "Rucksack", .about = "Canvas and leather, packed for a week: bedroll, tin mug and two pockets.", .slot = "back",
      .channels = {{"canvas", {.kind = "cloth", .color = "#71804a"}}, {"leather", {.kind = "leather", .color = "#6b4328"}}, {"roll", {.kind = "check", .color = "#a5503c"}}, {"metal", {.kind = "metal", .color = "#c7c2b2"}}},
      .not_ = {"swimmer", "serpent", "crawler", "tentacled", "bear", "cat", "frog", "monkey", "camel", "turtle", "hedgehog", "eagle", "duck", "pigeon", "dragon", "peacock", "bat", "crow", "gorilla", "lizard", "owl", "panda", "pterosaur"},
      .build = rucksack,
    },
    {
      .id = "flowerbasket", .label = "Flower basket", .about = "A round wicker basket full of what was growing by the road.", .slot = "back",
      .channels = {
        {"wicker", {.kind = "straw", .color = "#c08a48"}}, {"rim", {.kind = "braid", .color = "#9c6a34"}}, {"strap", {.kind = "leather", .color = "#7a4a2e"}}, {"metal", {.kind = "metal", .color = "#c9b27a"}},
        {"leaf", {.kind = "cloth", .color = "#5c9450"}}, {"petal", {.kind = "cloth", .color = "#f6efe0"}}, {"middle", {.kind = "cloth", .color = "#e2a832"}}, {"rose", {.kind = "cloth", .color = "#d65a6a"}}, {"blue", {.kind = "cloth", .color = "#6f7fc6"}},
      },
      .not_ = {"swimmer", "serpent", "crawler", "tentacled", "chicken", "panda", "rabbit", "turtle", "hedgehog", "dragon", "peacock", "bat", "pterosaur"},
      .build = flowerbasket,
    },
    {
      .id = "littlewings", .label = "Little wings", .about = "Goose feathers sewn on a harness. They flap in the wind, if there is one.", .slot = "back",
      .channels = {{"feather", {.kind = "cloth", .color = "#f4f0e6"}}, {"down", {.kind = "cloth", .color = "#dfe6ea"}}, {"strap", {.kind = "cloth", .color = "#d59aa8"}}, {"metal", {.kind = "metal", .color = "#d8bb66"}}},
      .not_ = {"bird", "swimmer", "serpent", "crawler", "tentacled", "pig", "dragon", "griffin", "turtle", "hedgehog", "bat", "boar", "pterosaur"},
      .build = littlewings,
    },
    {
      .id = "windupkey", .label = "Wind-up key", .about = "Eleven turns are a day. Whoever took it out has not been told what happens then.", .slot = "back",
      .channels = {{"brass", {.kind = "metal", .color = "#d0a040"}}, {"plate", {.kind = "metal", .color = "#8f9299"}}, {"dark", {.kind = "leather", .color = "#2c2624"}}},
      .not_ = {"bee", "butterfly", "crow", "octopus", "jellyfish", "starfish", "ray", "scorpion", "dragon", "turtle", "hedgehog", "camel", "peacock", "bat", "pterosaur"},
      .build = windupkey,
    },
    {
      .id = "ridingsaddle", .label = "Saddle", .about = "A deep little leather saddle with a high cantle, a handle and two stirrups, for whoever is small enough.", .slot = "back",
      .channels = {{"leather", {.kind = "leather", .color = "#8a4f2c"}}, {"dark", {.kind = "leather", .color = "#4d2f20"}}, {"pad", {.kind = "felt", .color = "#d9cba8"}}, {"trim", {.kind = "braid", .color = "#3f6f73"}}, {"metal", {.kind = "metal", .color = "#c9ccd0"}}},
      .not_ = {"bird", "swimmer", "serpent", "crawler", "tentacled", "boar", "camel", "crocodile", "deer", "horse", "rhino", "tiger", "wolf", "turtle", "hedgehog", "kangaroo", "frog", "dragon", "antelope", "monkey", "gorilla", "sloth", "bat", "griffin", "hornface", "leopard", "lion", "tyrant", "pterosaur"},
      .build = ridingsaddle,
    },
  };
}

}  // namespace
}  // namespace fx::animals::wardrobe

namespace fx {
void bring_animals_wardrobe_backs() { animals::registerWear(animals::wardrobe::backs()); }
}  // namespace fx
