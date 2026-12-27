#include <algorithm>
#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../reptiles.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace reptiles;
using serpents::band;

constexpr double D = PI / 180;
constexpr const char* ID = "crocodile";
/** How far the mouth is open as it is modelled. */
constexpr double OPEN = 6;
double headOf(const Traits& t) { return 1.22 * t.body["head"] * (1 + 0.12 * t.toon); }
/** Behind the eyes the head has one length, before them the snout's. */
struct Along { double snout; double operator()(double v) const { return v < 0.19 ? v : 0.19 + (v - 0.19) * snout; } };
Along zOf(const Traits& t) { return {t.body["snout"]}; }
V3 EYE(const Traits& t) { return {0.056, 0.073 + 0.02 * (t.body["eyes"] - 1), 0.128}; }

Skel skeleton(const Traits& t) {
  const double L = t.body["trunk"], G = t.body["girth"], legs = t.body["legs"], T = t.body["tail"], K = t.body["tailthick"], H = headOf(t), hipY = 0.02 + 0.158 * legs, up = hipY - 0.172 + (G - 1) * 0.06, zs = 0.25 * L, zh = -0.3 * L;
  const auto tz = [&](double v) { return zh - 0.1 - v * T; };
  const auto y = [&](double v) { return v + up; };
  const double by = 0.178, nk = min(1.3, lerp(1, H, 0.85)), hz = zs + 0.17 * t.body["neck"];
  const double a = G * 0.6 + 0.4, l = 0.45 + 0.55 * legs, sh = hipY - 0.012, hd = y(0.187);
  const V3 e = EYE(t);
  Skel s = sprawler({
    .line = {
      {y(0.187), hz, 0.094 * nk, 0.066 * nk, 0.07 * nk, "Head"},
      {y(0.182), lerp(hz, zs, 0.38), 0.115 * lerp(nk, G, 0.4), 0.084, 0.086, "Neck2"},
      {y(0.18), lerp(hz, zs, 0.75), 0.131 * lerp(nk, G, 0.7), 0.094 * G, 0.1 * G, "Neck1"},
      {y(by), zs - 0.06, 0.163 * G, 0.112 * G, 0.12 * G, "Chest"},
      {y(by), zs * 0.25, 0.188 * G, 0.122 * G, 0.13 * G, "Fore"},
      {y(by), -0.06 * L, 0.196 * G, 0.127 * G, 0.133 * G, "Body"},
      {y(by), -0.18 * L, 0.185 * G, 0.124 * G, 0.127 * G, "Loin"},
      {y(0.177), zh, 0.157 * lerp(G, 1, 0.2), 0.115 * lerp(G, 1, 0.2), 0.11 * lerp(G, 1, 0.2), "Hips"},
      {y(0.17), tz(0), 0.126 * K, 0.105 * K, 0.098 * K, "Tail1"},
      {lerp(0.145, y(0.145), 0.7), tz(0.15), 0.09 * K, 0.09 * K, 0.083 * K},
      {lerp(0.118, y(0.118), 0.4), tz(0.35), 0.064 * K, 0.08 * K, 0.072 * K},
      {lerp(0.092, y(0.09), 0.15), tz(0.6), 0.042 * K, 0.068 * K, 0.06 * K},
      {0.07, tz(0.85), 0.026 * K, 0.053 * K, 0.046 * K},
      {0.046, tz(1.06), 0.013 * K, 0.031 * K, 0.028 * K},
      {0.024, tz(1.16), 0.005, 0.01, 0.01},
    },
    .tail = 10,
    .jaw = {0, hd - 0.02 * H, hz - 0.012 * H},
    .eye = {e[0] * H, hd + e[1] * H, hz + e[2] * H},
    .arm = {.root = {0.118 * a, sh, zs}, .mid = {0.118 * a + 0.115 * l, sh - 0.002, zs - 0.062 * l}, .end = {0.118 * a + 0.135 * l, 0.02 + 0.034 * l, zs + 0.004}, .ball = {0.118 * a + 0.146 * l, 0.018, zs + 0.004 + 0.05 * l}},
    .leg = {.root = {0.1 * a, hipY, zh}, .mid = {0.1 * a + 0.15 * l, hipY + 0.016, zh + 0.07 * l}, .end = {0.1 * a + 0.168 * l, 0.02 + 0.042 * l, zh - 0.04 * l}, .ball = {0.1 * a + 0.182 * l, 0.018, zh + 0.052 * l}},
  });
  ReptileSkel& r = rep(s);
  r.notes = {{"chin", 0.088 * H}, {"eye", 0.027 * H * t.body["eyes"]}, {"jaw", zOf(t)(0.48) * H}, {"lip", 0.045 * H}, {"H", H}};
  r.winds = {.walk = {.girdle = 17, .tail = 30}, .run = {.girdle = 22, .tail = 40}};
  return remember(t, std::move(s));
}
struct Feet { List<Toe> arm, leg; };
Feet TOES(const Traits& t) {
  const double f = t.body["feet"];
  return {
    mapped(List<V2>{{-34, 0.05}, {-8, 0.062}, {16, 0.066}, {40, 0.056}, {66, 0.044}}, [&](const V2& q) { return Toe{q[0], q[1] * f, 0.0125 * f}; }),
    mapped(List<V2>{{-22, 0.07}, {0, 0.092}, {20, 0.096}, {42, 0.08}}, [&](const V2& q) { return Toe{q[0], q[1] * f, 0.0145 * f}; }),
  };
}
/** The lines of the head, all of them from its joint: how wide it is, how high and how deep over and under its middle at every place of its length. */
struct Prof { double z = 0, y = 0, w = 0, up = 0, dn = 0; };
struct Skull { std::array<Prof, 10> top; std::array<Prof, 7> low; double tip = 0; };
Skull skull(const Traits& t) {
  // (`a` of a usual one, `b` of the needle a fish eater has, `c` of a broad one, round in front)
  const auto z = zOf(t);
  const double J = t.body["jaw"];
  const Str& kind = t.options["snout"];
  const bool thin = kind == "needle", broad = kind == "broad";
  const auto v = [&](double zz, double y, double w, double up, double dn) { return Prof{z(zz), y, w, up, dn}; };
  const auto n = [&](double a, double b, double c) { return thin ? b : (broad ? c : a) * J; };
  return {
    .top = {v(-0.04, 0.0, 0.098, 0.064, 0.05), v(0.03, 0.008, 0.119, 0.058, 0.045), v(0.1, 0.012, 0.106, 0.052, 0.048), v(0.17, 0.004, n(0.083, 0.055, 0.097), 0.043, 0.045), v(0.245, -0.006, n(0.07, 0.034, 0.094), n(0.035, 0.028, 0.035) / (thin ? 1 : J), 0.04), v(0.315, -0.01, n(0.074, 0.03, 0.094), 0.031, 0.037), v(0.37, -0.012, n(0.063, 0.028, 0.091), 0.027, 0.034), v(0.405, -0.012, n(0.05, 0.028, 0.087), 0.025, 0.033), v(0.455, -0.01, n(0.057, 0.042, 0.076), 0.028, 0.034), v(0.488, -0.013, n(0.043, 0.036, 0.056), 0.021, 0.026)},
    .low = {v(-0.03, -0.036, 0.096, 0.03, 0.04), v(0.05, -0.05, 0.109, 0.032, 0.036), v(0.15, -0.056, n(0.083, 0.052, 0.092), 0.034, 0.031), v(0.25, -0.056, n(0.062, 0.03, 0.085), 0.032, 0.024), v(0.35, -0.053, n(0.054, 0.025, 0.082), 0.03, 0.02), v(0.43, -0.049, n(0.045, 0.032, 0.067), 0.027, 0.018), v(0.468, -0.047, n(0.034, 0.026, 0.047), 0.022, 0.015)},
    .tip = z(0.5),
  };
}
/** The head's outline at a place of its length. */
template <size_t N> Prof wide(const std::array<Prof, N>& q, double z) {
  size_t i = 0;
  while (i < N - 2 && z > q[i + 1].z) i++;
  const Prof &a = q[i], &b = q[i + 1];
  const double u = clamp((z - a.z) / (b.z - a.z), 0, 1), m = u * u * (3 - 2 * u), v = lerp(u, m, 0.4);
  return {z, lerp(a.y, b.y, v), lerp(a.w, b.w, v), lerp(a.up, b.up, v), lerp(a.dn, b.dn, v)};
}
/** A place of the lower jaw as it is modelled: opened about its hinge. */
struct Opened { double H; V3 h, j; double c, s; V3 operator()(double x, double y, double z) const { const double dy = h[1] + y * H - j[1], dz = h[2] + z * H - j[2]; return {h[0] + x * H, j[1] + dy * c - dz * s, j[2] + dz * c + dy * s}; } };
Opened opened(double H, const Kit& k) { return {H, k.j("Head"), k.j("Jaw"), cos(OPEN * D), sin(OPEN * D)}; }

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const ReptileSkel& s = rep(k);
  const Traits& t = k.traits;
  const double H = headOf(t), G = t.body["girth"], eyes = t.body["eyes"];
  const auto h = k.local("Head", H);
  const auto jw = opened(H, k);
  const auto p = skull(t);
  const auto z = zOf(t);
  const Feet feet = TOES(t);
  const Str &snout = t.options["snout"], &brow = t.options["brow"];
  f.cell = 0.0118;
  f.finer('z', k.j("Head")[2] + 0.02, k.j("Head")[2] + p.tip * H + 0.03, 1.45);
  f.finer('y', -0.01, 0.042, 1.35);
  trunk(k, {.e = 2.25});
  f.tube({.part = "head", .bones = {"Head"}, .keys = mapped(p.top, [&](const Prof& q) { return TubeKey{h(0, q.y, q.z), {q.w * H, q.up * H, q.dn * H}}; }), .k = 0.012, .e = 2.5});
  f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = mapped(p.low, [&](const Prof& q) { return TubeKey{jw(0, q.y, q.z), {q.w * H, q.up * H, q.dn * H}}; }), .k = 0.01, .e = 2.4});
  const V3 E = EYE(t);
  f.both([&] {
    // the flat table of the skull and its corner, the bump the eye sits in, the ridge from there to the nose, the muscle that shuts the jaw
    f.tube({.part = "brow", .bones = {"Head"}, .keys = {{h(0.066, 0.052, -0.012), {0.03 * H, 0.016 * H}}, {h(0.062, 0.058, 0.05), {0.03 * H, 0.016 * H}}, {h(0.05, 0.062, 0.1), {0.03 * H, 0.02 * H}}}, .k = 0.014});
    const double ey = lerp(1, eyes, 0.75);
    f.ball({.part = "brow", .bone = "Head", .at = h(E[0] - 0.012, E[1] - 0.006, E[2] - 0.012), .r = {0.034 * H * ey, 0.0345 * H * ey, 0.043 * H * ey}, .k = 0.014});
    f.tube({.part = "head", .bones = {"Head"}, .keys = {{h(0.036, 0.052, 0.155), 0.014 * H}, {h(0.03, 0.03, z(0.24)), 0.012 * H}, {h(0.026, 0.016, z(0.34)), 0.009 * H}}, .k = 0.014});
    f.ball({.part = "cheek", .bone = "Head", .at = h(0.088, -0.012, 0.0), .r = {0.042 * H, 0.05 * H, 0.07 * H}, .k = 0.03});
    f.ball({.part = "cheek", .bone = "Jaw", .at = jw(0.075, -0.058, 0.025), .r = {0.036 * H, 0.03 * H, 0.06 * H}, .k = 0.02});
    // the nostrils on their mound
    f.ball({.part = "nose", .bone = "Head", .at = h(0.018, 0.02, z(0.455)), .r = {0.02 * H, 0.018 * H, 0.026 * H}, .k = 0.012});
    f.dig({.cut = "nostril", .at = h(0.02, 0.039, z(0.462)), .r = {0.0082 * H, 0.011 * H, 0.0145 * H}, .k = 0.004, .turn = V3{0, 28, 0}});
  });
  // over the eyes: a bony bridge from one to the other, or a horn behind each
  if (brow == "bridge") f.tube({.part = "brow", .bones = {"Head"}, .keys = {{h(0.044, 0.066, 0.165), 0.012 * H}, {h(0, 0.05, 0.196), 0.013 * H}, {h(-0.044, 0.066, 0.165), 0.012 * H}}, .k = 0.01, .side = {0, 0, 1}});
  if (brow == "horns") f.both([&] {
    f.tube({.part = "brow", .bones = {"Head"}, .keys = {{h(0.062, 0.07, 0.115), {0.024 * H, 0.022 * H}}, {h(0.074, 0.1, 0.06), {0.021 * H, 0.022 * H}}, {h(0.086, 0.122, 0.0), {0.011 * H, 0.012 * H}}, {h(0.09, 0.13, -0.032), 0.004 * H}}, .k = 0.012});
    f.tube({.part = "brow", .bones = {"Head"}, .keys = {{h(0.078, 0.048, -0.015), 0.022 * H}, {h(0.1, 0.062, -0.07), 0.013 * H}, {h(0.108, 0.07, -0.1), 0.005 * H}}, .k = 0.012});
  });
  if (snout == "knob" || snout == "needle") f.ball({.part = "nose", .bone = "Head", .at = h(0, 0.032, z(0.462)), .r = {0.034 * H, 0.03 * H, 0.03 * H}, .k = 0.012});
  // the lips swell round the great teeth
  if (snout != "needle") f.both([&] {
    for (const V2& q : {V2{0.315, 0.019}, V2{0.21, 0.015}, V2{0.455, 0.016}}) { const double zz = q[0], r = q[1]; const Prof w = wide(p.top, z(zz)); f.ball({.part = "head", .bone = "Head", .at = h(w.w * 0.88, w.y - w.dn * 0.55, z(zz)), .r = {r * H, 0.02 * H, r * 1.7 * H}, .k = 0.012}); }
    for (const double zz : {0.385, 0.27}) { const Prof w = wide(p.low, z(zz)); f.ball({.part = "jaw", .bone = "Jaw", .at = jw(w.w * 0.92, w.y + 0.004, z(zz)), .r = {0.012 * H, 0.016 * H, 0.022 * H}, .k = 0.01}); }
  });
  const V3 co = h(0, -0.023, 0.035), tip = h(0, -0.036, p.tip + 0.03);
  const double half = tan((OPEN / 2) * D) * (tip[2] - co[2]);
  f.mouth({.corner = co, .tip = {0, tip[1] - half, tip[2]}, .open = OPEN, .gap = 0.009, .sag = 0.004 * H, .k = 0.004});
  f.cutAs("gape");
  // the great muscles: over the shoulder, and from the thigh far back along the tail
  f.both([&] {
    const V3 a = k.j("LeftUpperArm"), b = k.j("LeftThigh");
    f.ball({.part = "trunk", .at = {a[0] * 0.95, a[1] + 0.012, a[2] - 0.01}, .r = {0.05, 0.062, 0.085}, .k = 0.04});
    f.ball({.part = "trunk", .at = {b[0] * 0.95, b[1] - 0.004, b[2] - 0.03}, .r = {0.055 * lerp(G, 1, 0.5), 0.07, 0.11}, .k = 0.05});
    const Vec3 q = s.place(s.tailAt + 0.12).p;
    f.tube({.part = "tail", .bones = {"Hips", "Tail1", "Tail2"}, .keys = {{V3{0.075, q.y - 0.015, k.j("Tail1")[2] + 0.02}, {0.045, 0.06}}, {V3{0.055, q.y - 0.02, q.z}, {0.03, 0.045}}}, .k = 0.04});
  });
  const double l = sqrt(t.body["legs"]);
  const auto sz = [&](const List<V2>& r) { return mapped(r, [&](const V2& q) { return V2{q[0] * l, q[1] * l}; }); };
  limb(k, "arm", {.r = sz({{0.046, 0.046}, {0.034, 0.034}, {0.036, 0.034}, {0.0225, 0.024}}), .palm = {0.029 * t.body["feet"], 0.0165}, .toes = feet.arm});
  limb(k, "leg", {.r = sz({{0.06, 0.055}, {0.042, 0.042}, {0.043, 0.04}, {0.025, 0.027}}), .palm = {0.034 * t.body["feet"], 0.0175}, .toes = feet.leg, .web = 0.62});
}

using Colors = Rec<RGB>;
double fr(double v) { return v - floor(v); }
double tri(double v) { return 1 - 2 * abs(fr(v) * 2 - 1); }
/** Dark bars across the back and right round the tail, or whatever else is on it, by where a scale has its middle (so that a border runs along the scales). */
void pattern(Spot& p, const Colors& c, const Traits& t, const ReptileSkel& s, double v, double r, double id) {
  const double tail = smoothstep(s.tailAt - 0.05, s.tailAt + 0.1, v), n = noise(v * 1.0, r * 0.004, 2, 0.05, t.seed), low = 1 - smoothstep(70, 118, r) * (1 - tail);
  const Str& kind = t.pattern;
  if (kind == "banded") {
    const double gap = lerp(0.185, 0.145, tail), bar = tri(v / gap + 0.14 * (n - 0.5) + 0.0006 * r) - lerp(0.34, 0.06, tail) - 0.5 * (n - 0.5) * (1 - tail * 0.6);
    p.mix(c["dark"], 0.8 * edge(bar, 0, 0.12) * low * (id > lerp(0.22, 0.03, tail) ? 1 : 0.15));
    if (id > 0.9 && bar < 0) p.mix(c["dark"], 0.3 * low);
  } else if (kind == "blotched") {
    const double m = noise(v, r * 0.0035, 5, 0.085, t.seed + 3);
    p.mix(c["dark"], 0.78 * edge(m, 0.56, 0.03) * low);
    p.mix(c["light"], 0.35 * (1 - edge(m, 0.36, 0.05)) * (r < 110 ? 1 : 0));
  } else if (kind == "mossy") {
    // whoever lies in a pond long enough has the pond on him
    const double m = noise(v, r * 0.004, 9, 0.11, t.seed + 7), up = 1 - smoothstep(45, 88, r + 40 * (m - 0.5));
    p.mix(c["dark"], 0.3 * edge(tri(v / 0.17), 0.3, 0.2) * low);
    p.mix(c["moss"], 0.85 * edge(m, 0.4, 0.05) * edge(up, 0.4, 0.2));
    if (id > 0.9 && up > 0.3) p.mix(c["light"], 0.45);
  } else if (kind == "ringed") {
    // a young one: yellow rings on black
    const double bar = tri(v / lerp(0.15, 0.125, tail) + 0.0004 * r) + 0.4 * (n - 0.5);
    p.mix(c["dark"], 0.92 * edge(-bar, -0.3, 0.1) * (1 - smoothstep(96, 124, r) * (1 - tail)));
  } else if (id > 0.8) p.mix(c["dark"], 0.25 * low);
}
/** A scale's own look: a pen line round it, its lower edge in the shade, and no two of one tone. */
Spot& scale(Spot& p, const Colors& c, double gap, double id, double line = 0.5, double wide = 0.11) { return p.tone(0.91 + 0.16 * id).mix(c["dark"], min(1.0, line * 1.35) * (1 - edge(gap, wide, wide * 0.7))).mix({1, 0.98, 0.86}, 0.1 * edge(gap, 0.42, 0.2)); }
/** The head, by places of it in its own size: how far out, how high, how far ahead of its joint. */
void face(Spot& p, const Colors& c, const Traits& t, double x, double y, double z) {
  const double zz = z < 0.19 ? z : 0.19 + (z - 0.19) / t.body["snout"];
  const bool jaw = p.part == "jaw" || (p.part == "cheek" && y < -0.04) || y < -0.03 - 0.09 * z;
  if (p.cut == "gape") {
    // the gum along the teeth, the palate in folds, and the way down
    const Skull head = skull(t);
    const double deep = min((p.ny > 0 ? wide(head.low, z) : wide(head.top, z)).w - x, head.tip - 0.02 - z);
    const bool roof = p.ny < 0;
    p.set(c["mouth"]).mix(c["throat"], 0.55 * (1 - edge(deep, 0.02, 0.006))).mix(c["throat"], smoothstep(0.15, 0.05, zz)).tone(1 - 0.35 * (1 - edge(abs(deep - 0.0205), 0.0022, 0.0016)));
    if (roof && deep > 0.022) p.tone(1 - 0.22 * edge(tri(zz / 0.032 + x * 2), 0.62, 0.2));
    if (!roof && deep > 0.022) p.tone(1 - 0.3 * (1 - edge(x, 0.0022, 0.0016)) - 0.12 * edge(noise(p.x, p.y, p.z, 0.012, 3), 0.6, 0.1));
    p.tone(1 - 0.55 * smoothstep(0.085, 0.035, zz));
    return;
  }
  const Cell q = cells(p.x, p.y, p.z, 0.0265, 8, 0.6);
  const double gap = q.d2 - q.d, id = q.id, top = smoothstep(0.1, 0.6, p.ny);
  p.set(c["coat"]).mix(c["shade"], 0.5 * top);
  if (jaw) p.set(c["light"]).mix(c["belly"], edge(-p.ny, 0.25 + 0.3 * (id - 0.5), 0.1));
  else p.mix(c["light"], 0.55 * edge(-y, 0.004 + 0.06 * zz, 0.02) * (p.ny < 0.4 ? 1 : 0));
  if (t.pattern == "mossy") p.mix(c["moss"], 0.6 * edge(noise(p.x, p.y, p.z, 0.09, t.seed), 0.55, 0.05) * top);
  // dark freckles on the jaws, bars over the snout
  if (t.pattern != "plain") { p.mix(c["dark"], 0.6 * (id > (jaw ? 0.8 : 0.88) ? 1 : 0) * (p.ny > -0.6 ? 1 : 0)); if (!jaw) p.mix(c["dark"], 0.5 * edge(tri(zz / 0.13 + 0.25), 0.5, 0.15) * top); }
  if (p.on == "lid") { p.set(c["coat"]).mix(c["light"], 0.35).tone(1 - 0.25 * edge(tri(p.z / 0.012), 0.55, 0.3)); return; }
  scale(p, c, gap, id, jaw ? 0.3 : 0.45, 0.1);
  // the slit of the ear behind the eye, wrinkles round the eye
  const V3 e = EYE(t);
  const double d = hypot(x - e[0], y - e[1], z - e[2]);
  const double ear = abs(y - 0.041 + 0.12 * max(0.0, 0.05 - z)) + 9 * max(0.0, abs(z - 0.03) - 0.04);
  p.tone(1 - 0.72 * (1 - edge(ear, 0.0045 * smoothstep(0.075, 0.02, z) + 0.0008, 0.002)) * (x > 0.07 ? 1 : 0));
  if (d > 0.033 && d < 0.062) p.tone(1 - 0.4 * (1 - edge(abs(tri(d / 0.0115)), 0.25, 0.2)) * (y < e[1] ? 1 : 0.4));
}
void paint(Spot& p, const Colors& c, const Traits& t) {
  const ReptileSkel& s = painted(t, skeleton);
  const V3 hj = s.bones.j("Head");
  const double H = headOf(t), x = abs(p.x);
  if (startsWith(p.part, "arm") || startsWith(p.part, "leg") || startsWith(p.part, "toe") || startsWith(p.part, "web") || startsWith(p.part, "pad")) {
    const Cell q = cells(p.x, p.y, p.z, p.part == "toe" ? 0.016 : 0.0235, 3, 0.6);
    const double gap = q.d2 - q.d, id = q.id, in2 = p.part == "leg" || p.part == "arm" ? smoothstep(-0.1, -0.5, p.nx * sign(p.x)) * smoothstep(0.35, -0.2, p.ny) : 0;
    p.set(c["coat"]).mix(c["shade"], 0.45 * edge(p.ny + 0.3 * (id - 0.5), 0.35, 0.2)).mix(c["belly"], 0.85 * edge(in2 + smoothstep(-0.2, -0.75, p.ny), 0.5, 0.2));
    if (t.pattern == "banded" || t.pattern == "ringed") p.mix(c["dark"], 0.72 * edge(tri(p.y / 0.075 + p.z * 3.2 + 0.7 * noise(p.x, p.y, p.z, 0.06, 4)), 0.42, 0.14) * (id > 0.25 ? 1 : 0) * (1 - in2));
    else pattern(p, c, t, s, 0.6 + p.z, 60 + 42 * smoothstep(0.19, 0.1, p.y), id);
    if (p.part == "web") { p.mix(c["shade"], 0.4); return; }
    scale(p, c, gap, id, 0.46);
    return;
  }
  const Where w = whereabouts(p, s);
  const double r = abs(w.round), front = p.z - hj[2];
  if (p.on == "lid" || (front > -0.005 && p.on != "plate") || p.part == "jaw" || p.part == "brow" || p.part == "nose") return face(p, c, t, x / H, (p.y - hj[1]) / H, front / H);
  if (p.on == "plate") {
    p.set(c["plates"]).mix(c["shade"], 0.25);
    pattern(p, c, t, s, w.s, r * 0.6, hash(round(w.s / 0.05) * 3 + round(w.round / 12)));
    // (worn pale along the keel)
    const double out = w.far / max(0.01, s.wide(w.s)[1]);
    p.mix(c["light"], 0.45 * edge(out, 1.12, 0.12) * (w.s > s.tailAt + 0.2 ? 0.5 : 1)).tone(0.9 + 0.2 * p.ny);
    return;
  }
  const V3 W = s.wide(w.s);
  const double belly = 116 - 20 * smoothstep(s.tailAt - 0.05, s.tailAt + 0.25, w.s);
  if (r > belly + 9) {
    // the belly's tiles, row behind row
    const double a = w.s / 0.037, b = (w.a / 0.037) + 0.5 * mod(floor(a), 2), g = min(min(fr(a), 1 - fr(a)), min(fr(b), 1 - fr(b))) * 2, id = hash(floor(a) * 5 + floor(b) * 31);
    p.set(c["belly"]).mix(c["light"], 0.3 * id);
    pattern(p, c, t, s, w.s, 175, id);
    scale(p, c, g, id, 0.24, 0.12);
    return;
  }
  const double arc = r * D * (W[0] + W[1]) * 0.5;
  const Cell q = cells(w.s, arc, w.round > 0 ? 0.4 : 0.9, 0.0285, 5, 0.5);
  const double gap = q.d2 - q.d, id = q.id, v = w.s + q.x * 0.0285, rr = r + (q.y * 0.0285) / ((W[0] + W[1]) * 0.5 * D);
  p.set(c["coat"]).mix(c["shade"], 0.55 * smoothstep(75, 45, rr)).mix(c["light"], 0.75 * edge(rr, 78 + 14 * (id - 0.5), 8)).mix(c["belly"], edge(rr, belly - 6 + 12 * (id - 0.5), 3));
  pattern(p, c, t, s, v, rr, id);
  scale(p, c, gap, id, 0.55, 0.12);
}

/** Where the upper lip's edge is at a place of the head, in its own size. */
double lipAt(const Traits& t, double z) { return lerp(-0.023, -0.036, clamp((z - 0.035) / (zOf(t)(0.5) - 0.005), 0, 1)); }
struct Tooth { const char* bone; std::array<V3, 3> pts; double r, big; };
/** Its teeth on the left: the upper ones over the lower lip, the lower ones between them. */
List<Tooth> teethOf(const Kit& k) {
  const Traits& t = k.traits;
  const double H = headOf(t), size = t.body["teeth"] * H;
  const auto h = k.local("Head", H);
  const auto jw = opened(H, k);
  const auto P = skull(t);
  const auto z = zOf(t);
  const int n = int(round(13 * max(1.0, t.body["snout"])));
  List<Tooth> out;
  for (int i = 0; i < n; i++) {
    const double zz = lerp(0.085, 0.478, double(i) / (n - 1)), v = z(zz);
    const Prof q = wide(P.top, v);
    const double big = max(max(0.45, 1.25 * exp(-pow((zz - 0.315) / 0.035, 2))), 0.95 * exp(-pow((zz - 0.45) / 0.04, 2))), len = 0.034 * big * size;
    const V3 a = h(q.w * 0.93, q.y - q.dn * 0.72, v);
    out.push_back({"Head", {a, V3{a[0] + 0.004 * H, a[1] - len * 0.5, a[2]}, V3{a[0] + 0.001 * H, a[1] - len, a[2] - len * 0.1}}, len * 0.27 + 0.0016 * H, big});
  }
  if (t.options["bite"] == "crossed") for (int i = 0; i < n - 1; i++) {
    const double zz = lerp(0.1, 0.46, double(i) / (n - 2)), v = z(zz);
    const Prof q = wide(P.low, v);
    const double big = max(0.42, 1.3 * exp(-pow((zz - 0.395) / 0.022, 2))), len = 0.03 * big * size;
    // (the great fourth one stands in its notch outside the upper lip, the small ones inside it)
    const Prof up = wide(P.top, v);
    const double x0 = big > 1 ? q.w * 0.99 : min(q.w * 0.9, up.w * 0.82), x1 = big > 1 ? up.w + 0.006 : min(x0, up.w * 0.8);
    const V3 a = jw(x0, q.y + q.up * 0.7, v);
    const double e = jw(x1, 0, v)[0];
    out.push_back({"Jaw", {a, V3{lerp(a[0], e, 0.6), a[1] + len * 0.5, a[2]}, V3{e, a[1] + len, a[2] - len * 0.1}}, len * 0.27 + 0.0014 * H, big});
  }
  return out;
}
/** One of them, on the left (1) or the right. */
Pts tooth(const Tooth& q, double g) { Pts out; for (const V3& p : q.pts) out.push_back(Vec3(p[0] * g, p[1], p[2])); return out; }

void parts(Kit& k) {
  const Traits& t = k.traits;
  const ReptileSkel& s = rep(k);
  const double H = headOf(t), S = t.body["scutes"], eyes = t.body["eyes"], big = t.body["feet"];
  const auto h = k.local("Head", H);
  const auto jw = opened(H, k);
  const auto P = skull(t);
  const auto z = zOf(t);
  const Feet feet = TOES(t);
  const V3 E = EYE(t);
  k.eye({.at = h(E[0], E[1], E[2]), .r = 0.027 * H * eyes, .dir = {1, 0.22, 0.75}, .iris = 0.86, .pupil = 0.5, .shape = "slit", .lid = lerp(30, 6, clamp((eyes - 1) / 0.5, 0, 1)), .slant = lerp(11, 0, clamp((eyes - 1) / 0.5, 0, 1)), .rim = 0.2});
  {
    const Prof& q = P.top.back();
    const Opt<Vec3> n = k.flesh.hit(h(0, q.y, q.z - 0.02), {0, -0.12, 1});
    k.anchor("nose", {.bone = "Head", .at = n ? *n : v3(h(0, q.y, q.z)), .up = {0, 0.3, 1}});
    k.anchor("mouth", {.bone = "Jaw", .at = jw(0, -0.03, z(0.34)), .r = wide(P.low, z(0.34)).w * H});
    k.anchor("hat", {.bone = "Head", .at = h(0, 0.09 + 0.05 * (eyes - 1), 0.012), .up = {0, 1, -0.3}, .r = 0.1 * H});
  }
  // the tongue is grown to the floor of the mouth all along
  {
    const V3 a = jw(0, -0.034, z(0.2)), u = jw(0, -0.031, z(0.34));
    k.bead("tongue", jw(0, -0.0335, z(0.2)), {0.045 * H * (t.options["snout"] == "needle" ? 0.5 : 1), 0.013 * H, 0.125 * H * t.body["snout"]}, k.on("Jaw"), {.rows = 10, .cols = 16, .turn = {atan2(a[1] - u[1], u[2] - a[2]) / D, 0, 0}});
  }
  for (const Tooth& q : teethOf(k)) k.sides([&](int g) { k.spike("tooth", tooth(q, g), q.r, k.on(q.bone), {.cols = 7, .steps = 4}); });
  clawed(k, "arm", feet.arm, 0.026 * big, 0.0085 * big, 2);
  clawed(k, "leg", feet.leg, 0.03 * big, 0.0095 * big, 1);
  // plates over the back: rows across it, the keels in lines along it, which draw together into the two crests of the tail and then the one
  k.coat("plate", [&](Sink& sink) {
    const double a = s.neckEnd - 0.045, b = s.tailAt, G = t.body["girth"];
    const int rows = int(round((b - a) / 0.056));
    for (int i = 0; i < rows; i++) {
      const double v = lerp(a, b, (i + 0.5) / rows), at = sin(PI * clamp(double(i + 1) / (rows + 1), 0, 1)), step = 0.053 * G;
      const int cols = at > 0.55 ? 6 : 4;
      for (int j = 0; j < cols; j++) {
        const double off = j - (cols - 1) / 2.0, r = (off * step) / s.wide(v)[0] / D * 0.95, e = abs(off) / 2.5;
        const Upon q = skinAt(k, v, r);
        plate(k, sink, q, 0.052, step * 0.94, (0.017 + 0.009 * (1 - abs(e - 0.35))) * S * (0.9 + 0.2 * hash(i * 7 + j)), {.lean = 0});
      }
    }
    // the shield on the neck
    const double nk = lerp(0, s.neckEnd, 0.52);
    for (const V4& o : {V4{-0.022, 15, 0.056, 1.1}, V4{0.034, 15, 0.056, 1.1}, V4{0.008, 46, 0.05, 0.9}}) for (const double sd : {1.0, -1.0}) plate(k, sink, skinAt(k, nk + o[0], o[1] * sd), 0.055, o[2], 0.03 * S * o[3]);
    for (const double r : {-32.0, -11.0, 11.0, 32.0}) plate(k, sink, skinAt(k, 0.045, r), 0.026, 0.03, 0.013 * S);
    // the tail
    const int n = int(round((s.long_ - s.tailAt) / 0.05));
    const double join = 0.52;
    for (int i = 0; i < n; i++) {
      const double u = (i + 0.4) / n, v = lerp(s.tailAt, s.long_ - 0.02, u), wd = s.wide(v)[0], high = 0.062 * S * smoothstep(-0.25, 0.3, u) * (1 - 0.62 * smoothstep(0.62, 1, u)) * t.body["crest"];
      if (u < join) {
        const double r = lerp(34, 9, smoothstep(0.1, join, u));
        for (const double sd : {1.0, -1.0}) { Upon q = skinAt(k, v, r * sd); q.n.lerp(Vec3(0.3 * sd, 1, 0), 0.6).normalize(); blade(k, sink, q, 0.056, 0.008, high * 0.92, {.lean = 0.6}); }
      } else blade(k, sink, skinAt(k, v, 0), 0.055, 0.0075, high * 1.1, {.lean = 0.6});
      if (u < 0.5) for (const double sd : {1.0, -1.0}) plate(k, sink, skinAt(k, v, sd * 66), 0.05, 0.03 + 0.2 * wd, 0.012 * S);
    }
  });
  yields(k, {"plate"});
}

// ---- what it wears -------------------------------------------------------------------------------------------------------------------------------
/** A place of a thing that stands in a frame, and a way. */
struct Inside { Mat4 m; Vec3 operator()(double x, double y, double z) const { return Vec3(x, y, z).applyMatrix4(m); } Vec3 dir(double x, double y, double z) const { return Vec3(x, y, z).transformDirection(m); } };
Inside inside(const Mat4& m) { return {m}; }
Mat4 moved(const Mat4& m, double x, double y, double z) { return m.clone().multiply(Mat4().makeTranslation(x, y, z)); }
void put(Floats& all, int i, const Vec3& p) { all[i * 3] = float(p.x), all[i * 3 + 1] = float(p.y), all[i * 3 + 2] = float(p.z); }
List<Vec3> places(const List<Edge>& e) { return mapped(e, [](const Edge& q) { return q.p; }); }

void bushhat(Kit& k) {
  const double r = k.need("hat").r * 0.9;
  const Mat4 m = k.stand("hat", {.up = -r * 0.12, .scale = r});
  const Skin s = k.on("Head");
  const auto at = inside(m);
  // the brim: down before and behind, up on its left
  const auto brim = [](Vec3& p, double, int i) {
    const double q = hypot(p.x, p.z), o = max(0.0, q - 1.02);
    if (i > 0) p.y += o * o * (p.x > 0 ? 0.95 * pow(p.x / q, 2) : 0.18 * pow(p.x / q, 2)) + (p.z > 0 ? -0.12 * o : 0.3 * o * o) * pow(p.z / q, 2);
    if (p.x > 0) p.x -= o * o * 0.42 * pow(p.x / q, 2);
  };
  lathed(k, "felt", {{0.9, 0.05}, {1.02, 0.0}, {1.4, -0.03}, {1.78, -0.03}, {1.98, 0.0}, {2.02, 0.045}, {1.96, 0.075}, {1.75, 0.055}, {1.4, 0.05}, {1.12, 0.07}, {1.02, 0.14}, {1.0, 0.4}, {0.95, 0.78}, {0.9, 0.98}, {0.8, 1.1}, {0.62, 1.1}, {0.4, 0.98}, {0.2, 0.9}, {0.001, 0.88}}, m, s, 34, [&](Vec3& p, double a, int i) { brim(p, a, i); if (p.y > 0.7) p.y -= 0.16 * max(0.0, 1 - abs(p.x) / 0.42) * (p.y - 0.7) / 0.4 + 0.1 * (p.z < 0 ? 0 : p.z); p.z *= 1.06; });
  lathed(k, "band", {{1.02, 0.1}, {1.075, 0.12}, {1.07, 0.34}, {1.0, 0.36}}, m, s, 30);
  loop(k, "pin", moved(m, 0.0, 0.23, 1.13).multiply(Mat4().makeRotationX(PI / 2)), 0.15, 0.03 * r, s, 14, 1.25);
  for (const double a : {-52.0, -30.0, 28.0, 48.0}) { const double q = a * D, x = sin(q) * 1.07, z = cos(q) * 1.1; k.spike("fang", {at(x, 0.3, z), at(x * 1.05, 0.12, z * 1.05), at(x * 1.02, -0.02 + 0.03 * cos(a), z * 1.02 + 0.02)}, r * 0.07, s, {.cols = 6, .steps = 4}); }
  // a feather in the side that is turned up, and the stud that holds it there
  k.lock(at(1.0, 0.25, -0.25), at.dir(0.18, 1, -0.55), {.len = r * 1.5, .wide = r * 0.27, .thick = 0.16, .curl = 0.12, .flat = at.dir(0, 0.4, 1), .skin = s, .points = 7, .sink = "feather", .belly = 0.55});
  k.bead("pin", at(1.1, 0.24, 0.05), r * 0.085, s, {.rows = 5, .cols = 8});
}
void shades(Kit& k) {
  const double H = headOf(k.traits), e = k.b("eyes"), R = 0.036 * H * lerp(1, e, 0.8);
  const auto h = k.local("Head", H);
  const Skin s = k.on("Head");
  const V3 E = EYE(k.traits);
  List<Vec3> mid;
  k.sides([&](int g) {
    const Vec3 c = v3(h((E[0] + 0.004) * g, E[1] + 0.001, E[2])).add(Vec3(0.62 * g, 0, 0.78).multiplyScalar(R * 0.98)), n = Vec3(0.62 * g, 0.02, 0.78).normalize();
    const Mat4 m = frame(c, n, V3{0, 1, 0});
    const auto out = [&](double a, double f) { const double x = cos(a), y = sin(a), q = 1 / pow(pow(abs(x), 3.4) + pow(abs(y), 3.4), 1 / 3.4); return V2{x * q * f * 1.16, y * q * f * (y < 0 ? 0.92 : 0.84) + (y > 0 ? 0.06 * f * abs(x) : 0)}; };
    // (in the frame's own plane: x across, z up)
    sweep(k.sink("frame"), filled(26, [&](int i) { const V2 q = out((i / 26.0) * PI * 2, 1); return Vec3(Vec3(q[0] * R, 0 * R, q[1] * R).applyMatrix4(m)); }), [&](double) { return Girth(R * 0.12, R * 0.15); }, s, {.closed = true, .cols = 7, .up = n});
    sheet(k.sink("lens"), 4, 26, [&](double u, double v, Vec3& o) { const V2 q = out(u * PI * 2, max(0.01, v) * 0.97); o.set(q[0] * R, R * (0.05 + 0.16 * (1 - v * v)), q[1] * R).applyMatrix4(m); }, [&](const Vec3&, double, double) { return s; }, n, true);
    const Vec3 inn = Vec3(-1.1 * R * g, 0, 0.3 * R).applyMatrix4(m), side = Vec3(1.14 * R * g, 0, 0.34 * R).applyMatrix4(m);
    mid.push_back(inn);
    k.bead("hinge", side, {R * 0.13, R * 0.16, R * 0.13}, s, {.rows = 5, .cols = 8});
    k.cord("frame", {side, h((E[0] + 0.04) * g, E[1] + 0.006, E[2] - 0.045), h((E[0] + 0.044) * g, E[1] - 0.004, 0.02), h((E[0] + 0.056) * g, E[1] - 0.034, -0.012)}, Girth(R * 0.1, R * 0.15), s);
  });
  k.cord("frame", {mid[0], mid[0].clone().lerp(mid[1], 0.5).add(Vec3(0, R * 0.28, R * 0.35)), mid[1]}, Girth(R * 0.11, R * 0.13), s);
}
void toothbrush(Kit& k) {
  const Traits& t = k.traits;
  const double H = headOf(t);
  const auto h = k.local("Head", H);
  const auto jw = opened(H, k);
  const Skin s = k.on("Head");
  const auto P = skull(t);
  const double v = zOf(t)(0.35), w = wide(P.top, v).w, y = lipAt(t, v) - 0.004;
  const auto at = [&](double x, double u = 0, double a = 0) { return v3(h(x, y + u, v + a + x * 0.12)); };
  const auto c = [&](double a) { return at(lerp(-w - 0.2, w + 0.085, a), 0.018 * sin(a * 3.1) - 0.02 * (1 - a)); };
  sweep(k.sink("handle"), filled(27, [&](int i) { return c(i / 26.0); }), [&](double f) { const double b = f < 0.5 ? lerp(0.0125, 0.0085, smoothstep(0.1, 0.45, f)) : lerp(0.0085, 0.0145, smoothstep(0.72, 0.82, f)); return Girth(b * 0.72 * H, b * 1.2 * H); }, s, {.cols = 10, .caps = true, .up = Vec3(0, 1, 0)});
  for (int i = 0; i < 6; i++) loop(k, "grip", frame(c(0.07 + 0.045 * i), c(0.1 + 0.045 * i).sub(c(0.07 + 0.045 * i)), V3{0, 1, 0}), 0.0132 * H, 0.0026 * H, s, 12, 0.85);
  // rows of bristles on its head, up against the teeth
  for (int i = 0; i < 8; i++) for (int j = 0; j < 3; j++) { const Vec3 q = c(lerp(0.8, 0.985, i / 7.0)).add(Vec3(0, 0.006 * H, (j - 1) * 0.0085 * H)); k.cord(i % 3 == 1 ? "stripe" : "bristle", {q, q.clone().add(Vec3(0, 0.014 * H, 0)), q.clone().add(Vec3(0.002 * (i - 3.5) * 0.3 * H, 0.031 * H, (j - 1) * 0.003 * H))}, 0.0046 * H, s, {.cols = 5}); }
  for (int i = 0; i < 11; i++) { const double f = hash(i * 3.1); const Prof q = wide(P.top, v + (f - 0.4) * 0.12); const double r = 0.006 + 0.0085 * hash(i * 7.7 + 1); k.bead("foam", h(q.w * (0.99 + 0.03 * hash(i)) + 0.002, y + 0.004 - 0.016 * hash(i * 5.3), v + (f - 0.4) * 0.12), r * H, s, {.rows = 6, .cols = 9}); }
  for (const V2& o : {V2{w + 0.004, 0.034}, V2{w * 0.98, 0.05}}) k.bead("foam", jw(o[0], y - o[1], v - 0.02 + o[1] * 0.5), {0.0058 * H, 0.0095 * H, 0.0058 * H}, k.on("Jaw"), {.rows = 6, .cols = 8});
}
void gold(Kit& k) {
  const double H = headOf(k.traits);
  const auto h = k.local("Head", H);
  const Skin s = k.on("Head");
  List<Tooth> top, low;
  for (const Tooth& q : teethOf(k)) (Str(q.bone) == "Head" ? top : low).push_back(q);
  const auto bigger = [](const Tooth& a, const Tooth& b) { return a.big > b.big; };
  std::stable_sort(top.begin(), top.end(), bigger), std::stable_sort(low.begin(), low.end(), bigger);
  const auto cap = [&](const Tooth& q, double g) { k.spike("gold", tooth(q, g), q.r * 1.22, k.on(q.bone), {.tip = 0.2, .cols = 9, .steps = 6}); };
  cap(top[0], 1);
  cap(top.size() > 2 ? top[2] : top[0], -1);
  if (!low.empty()) cap(low[0], -1);
  // through the edge of the ear, behind the left eye
  const Opt<Vec3> on = k.flesh.hit(h(0.05, 0.043, 0.012), {1, 0, 0});
  const Vec3 e = on ? *on : v3(h(0.11, 0.043, 0.012));
  loop(k, "gold", frame(e.clone().add(Vec3(0.008 * H, -0.024 * H, 0)), V3{1, 0.25, 0.1}, V3{0, 1, 0}), 0.027 * H, 0.005 * H, s, 20);
  k.bead("gold", e.clone().add(Vec3(0.012 * H, -0.05 * H, 0)), 0.0115 * H, s, {.rows = 6, .cols = 9});
  k.bead("stone", e.clone().add(Vec3(0.0215 * H, -0.05 * H, 0)), 0.0065 * H, s, {.rows = 5, .cols = 8});
}
void boot(Kit& k) {
  const Traits& t = k.traits;
  const double H = headOf(t);
  const auto h = k.local("Head", H);
  const Skin s = k.on("Head");
  const double v = zOf(t)(0.375), w = wide(skull(t).top, v).w, u = 0.034 * H;
  const Mat4 m = frame(h(w * 0.55, lipAt(t, v) - 0.006, v), V3{1, -0.28, 0.1}, V3{0, 0.3, 1}, u);
  const auto at = inside(m);
  // held by its shaft, which the teeth press flat; its foot hangs out at the side (y is down the shaft, z the way the toe points)
  struct Run { V3 p; V2 r; };
  const List<Run> run{{{0, -0.6, -0.1}, {0.42, 0.95}}, {{0, 0.6, -0.05}, {0.42, 0.95}}, {{0, 1.7, 0}, {0.8, 0.95}}, {{0, 2.5, 0.02}, {0.92, 0.96}}, {{0, 3.2, 0.12}, {0.94, 1.06}}, {{0, 3.72, 0.5}, {0.92, 1.02}}, {{0, 3.9, 1.25}, {0.92, 0.72}}, {{0, 3.98, 2.0}, {0.98, 0.62}}, {{0, 4.02, 2.6}, {0.92, 0.55}}, {{0, 4.06, 3.02}, {0.6, 0.38}}, {{0, 4.08, 3.14}, {0.1, 0.08}}};
  const int many = int(run.size()), n = 30;
  const Curve c = curve(filled(many, [&](int i) { return v3(run[i].p); })), R = curve(filled(many, [&](int i) { return Vec3(i, run[i].r[0], run[i].r[1]); }));
  const Doubles len = filled(many, [&](int i) { return i ? v3(run[i].p).distanceTo(v3(run[i - 1].p)) : 0.0; });
  double all = 0;
  for (const double l : len) all += l;
  sweep(k.sink("boot"), filled(n + 1, [&](int i) { return Vec3(c(double(i) / n).applyMatrix4(m)); }), [&](double f) {
    double lo = 0, hi = 1, been = 0;
    int idx = 0;
    while (idx < many - 2 && been + len[idx + 1] < f * all) been += len[++idx];
    const double x = idx + clamp((f * all - been) / either(len[idx + 1], 1), 0, 1);
    for (int i = 0; i < 18; i++) { const double q = (lo + hi) / 2; if (R(q).x < x) lo = q; else hi = q; }
    const Vec3 r = R((lo + hi) / 2);
    return Girth(r.y * u, r.z * u);
  }, s, {.cols = 14, .caps = true, .up = at.dir(1, 0, 0)});
  // the sole with its heel, on the side away from the shaft
  const auto foot = [&](double f, double a) { const double q = lerp(-0.95, 3.2, f), b = 0.98 * sqrt(max(0.0, 1 - pow(abs(f * 2 - 1), 4.5))) * (0.88 + 0.16 * smoothstep(0.35, 0.75, f)); return at(b * a, 0, q); };
  const Vec3 dn = at.dir(0, 1, 0);
  for (const V2& o : {V2{4.42, -1}, V2{4.78, 1}}) { const double lift = o[0], sg = o[1]; sheet(k.sink("sole"), 14, 6, [&](double x, double y, Vec3& q) { const double hl = sg > 0 ? (y < 0.3 ? 0.36 : 0) : 0; q = foot(y, x * 2 - 1); q.addScaledVector(dn, (lift + hl) * u); }, [&](const Vec3&, double, double) { return s; }, dn.clone().multiplyScalar(sg)); }
  sweep(k.sink("sole"), filled(28, [&](int i) { const double a = (i / 28.0) * PI * 2, f = 0.5 - 0.5 * cos(a); return Vec3(foot(f, sin(a) >= 0 ? 1 : -1).addScaledVector(dn, (4.6 + (f < 0.3 ? 0.18 : 0)) * u)); }), [&](double f) { const double q = 0.5 - 0.5 * cos(f * PI * 2); return Girth((q < 0.3 ? 0.38 : 0.2) * u, 0.1 * u); }, s, {.closed = true, .cols = 7, .up = dn});
  // eyelets and what is left of the lace
  for (int i = 0; i < 4; i++) for (const double x : {1.0, -1.0}) k.bead("eyelet", at(x * 0.4, 2.2 + i * 0.42, 0.95 + i * i * 0.075), u * 0.1, s, {.rows = 4, .cols = 7});
  for (int i = 0; i < 3; i++) k.cord("lace", {at(-0.4, 2.2 + i * 0.42, 1.0 + i * i * 0.075), at(0, 2.42 + i * 0.42, 1.12 + i * i * 0.09), at(0.4, 2.62 + i * 0.42, 1.0 + (i + 1) * (i + 1) * 0.075)}, u * 0.085, s, {.cols = 5});
  k.cord("lace", {at(0.4, 2.2, 0.95), at(0.7, 2.5, 1.5), at(0.6, 3.3, 1.75), at(0.95, 4.3, 1.8), at(0.85, 5.4, 1.95)}, u * 0.08, s, {.cols = 5});
  loop(k, "lining", moved(m, 0, 1.55, 0), u * 0.96, u * 0.08, s, 18, 1);
}
void young(Kit& k) {
  const Traits& t = k.traits;
  const double H = headOf(t);
  const auto h = opened(H, k);
  const double v = zOf(t)(0.3), w = wide(skull(t).top, v).w, y = lipAt(t, v) - 0.002, u = 0.032 * H;
  const Skin s = k.on("Jaw");
  const Curve c = curve(mapped(List<V3>{{-w - 0.17, -0.035, -0.09}, {-w - 0.1, -0.012, -0.055}, {-w - 0.03, 0.004, -0.02}, {-w * 0.4, 0.004, 0}, {w * 0.5, 0.004, 0.005}, {w + 0.03, 0.01, 0.012}, {w + 0.068, 0.014, 0.022}}, [&](const V3& q) { return v3(h(q[0], y + q[1], v + q[2])); }));
  const auto thick = [&](double f) { return u * (f < 0.42 ? lerp(0.08, 0.6, f / 0.42) : f < 0.7 ? 0.68 : lerp(0.68, 0.46, (f - 0.7) / 0.3)); };
  // across the jaws: its tail out on one side, its head on the other, very interested
  sweep(k.sink("young"), filled(31, [&](int i) { return c(i / 30.0); }), [&](double f) { return Girth(thick(f) * 0.86, thick(f)); }, s, {.cols = 10, .caps = true, .up = Vec3(0, 1, 0)});
  for (const double f : {0.1, 0.17, 0.24, 0.31, 0.38, 0.86, 0.94}) loop(k, "bars", frame(c(f), c(f + 0.02).sub(c(f)), V3{0, 1, 0}), thick(f) * 0.97, Girth(thick(f) * 0.16, thick(f) * 0.24), s, 12, 0.9);
  const Vec3 e = c(1);
  const auto at = inside(frame(e.clone().add(Vec3(0.012 * H, 0.004 * H, 0.006 * H)), V3{0, 1, 0.1}, V3{1, 0.12, 0.42}, u));
  k.bead("young", at(0, 0.12, 0), {u * 0.66, u * 0.52, u * 0.78}, s, {.rows = 9, .cols = 14, .turn = {0, 66, 0}});
  sweep(k.sink("young"), {at(0, 0.1, 0.3), at(0, 0.08, 0.9), at(0, 0.08, 1.5), at(0, 0.1, 1.72)}, [&](double f) { return Girth(u * lerp(0.36, 0.2, f), u * (f > 0.75 ? 0.34 : lerp(0.52, 0.3, f))); }, s, {.cols = 10, .caps = true, .up = at.dir(0, 1, 0)});
  sweep(k.sink("belly"), {at(0, -0.12, 0.1), at(0, -0.1, 0.9), at(0, -0.07, 1.55)}, [&](double f) { return Girth(u * 0.2, u * lerp(0.46, 0.27, f)); }, s, {.cols = 9, .caps = true, .up = at.dir(0, 1, 0)});
  for (const double x : {1.0, -1.0}) {
    k.bead("young", at(x * 0.36, 0.5, 0.22), u * 0.27, s, {.rows = 7, .cols = 10});
    k.bead("eye", at(x * 0.45, 0.54, 0.32), u * 0.22, s, {.rows = 7, .cols = 10});
    k.bead("pupil2", at(x * 0.55, 0.57, 0.44), {u * 0.07, u * 0.12, u * 0.07}, s, {.rows = 5, .cols = 7});
    k.bead("bars", at(x * 0.14, 0.3, 1.62), u * 0.055, s, {.rows = 4, .cols = 6});
    // a hand over the lip
    const Vec3 p = v3(h(w * 1.0 + 0.012, y - 0.008, v + x * 0.03 + 0.005));
    k.cord("young", {p.clone().add(Vec3(-0.012 * H, 0.012 * H, 0)), p, p.clone().add(Vec3(0.002 * H, -0.02 * H, 0))}, u * 0.15, s, {.cols = 6});
    for (const double g : {-1.0, 0.0, 1.0}) k.cord("young", {p.clone().add(Vec3(0.002 * H, -0.017 * H, 0)), p.clone().add(Vec3(0.003 * H, -0.027 * H, g * 0.006 * H)), p.clone().add(Vec3(0.002 * H, -0.036 * H, g * 0.009 * H))}, u * 0.065, s, {.cols = 5});
  }
}
void towel(Kit& k) {
  const ReptileSkel& S = rep(k);
  const double W = S.thick(S.neckEnd * 0.72), a = S.neckEnd * 0.72 - W * 0.55, b = S.neckEnd * 0.72 + W * 0.5, T = W * 0.055;
  const auto over = [&](double f, double e) { return W * (0.05 + 0.05 * sin(f * 9 + e * 3) + 0.09 * sin(PI * f) * (1 - abs(e)) + 0.03 * cos(f * 22) * (1 - 0.6 * abs(e))); };
  // hung round the neck, longer on the left, and stripes across both ends
  const auto grid = rug(k, "towel", a, b, [](double, int g) { return g > 0 ? 132.0 : 116.0; }, {.off = W * 0.03, .thick = T, .rows = 12, .cols = 40, .hemR = T * 0.55, .fold = over});
  const int C = int(grid[0].size()) - 1;
  const auto strip = [&](std::string_view ch, double e0, double e1) {
    const auto p = [&](double u, double v) {
      const double j = lerp(e0, e1, v) * C, i = u * 12;
      const int j0 = min(C - 1, int(floor(j))), i0 = min(11, int(floor(i)));
      const auto &q = grid[i0], &r = grid[i0 + 1];
      const Vec3 far = r[j0].p.clone().lerp(r[j0 + 1].p, j - j0);
      return Vec3(q[j0].p.clone().lerp(q[j0 + 1].p, j - j0).lerp(far, i - i0).addScaledVector(q[j0].n, T * 0.22));
    };
    const Edge& mid = grid[6][size_t(round(((e0 + e1) / 2) * C))];
    sheet(k.sink(ch), 3, 14, [&](double u, double v, Vec3& o) { o = p(u, v); }, [&](const Vec3&, double, double) { return mid.skin; }, mid.n);
  };
  strip("stripe", 0.05, 0.12);
  strip("second", 0.15, 0.175);
  strip("stripe", 0.205, 0.275);
  strip("stripe", 0.88, 0.95);
  strip("second", 0.825, 0.85);
  strip("stripe", 0.725, 0.795);
  for (const int j : {0, C}) {
    List<Edge> l;
    for (size_t i = 0; i < grid.size(); i++) { const Edge& q = grid[i][j]; l.push_back(q); if (i + 1 < grid.size()) l.push_back(q.to(q.p.clone().lerp(grid[i + 1][j].p, 0.5))); }
    fringe(k, "thread", l, [](const Edge& q, int) { return Vec3(Vec3(0, -1, 0).addScaledVector(q.n, 0.12)); }, W * 0.19, W * 0.034);
  }
}
void waistcoat(Kit& k) {
  const ReptileSkel& S = rep(k);
  const double a = S.neckEnd - 0.075, b = lerp(S.at("Body"), S.at("Loin"), 0.75), W = S.thick((a + b) / 2), T = W * 0.045;
  const auto g = rug(k, "cloth", a, b, 180.0, {.off = W * 0.03, .thick = T, .cols = 44, .hem = "trim", .hemR = T * 0.75});
  const int R = int(g.size()) - 1, C = int(g[0].size()) - 1;
  const auto at = [&](double f, double deg, double lift = 0) {
    const double i = clamp(f, 0, 1) * R, j = mod(mod(deg + 180, 360) + 360, 360) / 360 * C;
    const int i0 = min(R - 1, int(floor(i))), j0 = min(C - 1, int(floor(j)));
    const Edge& q = g[i0][j0];
    const Vec3 far = g[i0 + 1][j0].p.clone().lerp(g[i0 + 1][j0 + 1].p, j - j0);
    return q.to(q.p.clone().lerp(g[i0][j0 + 1].p, j - j0).lerp(far, i - i0).addScaledVector(q.n, lift));
  };
  const auto seam = [&](const List<V2>& pts, int n) { const Curve c = curve(mapped(pts, [](const V2& q) { return Vec3(q[0], q[1] / 300, 0); })); return filled(n + 1, [&](int i) { const Vec3 q = c(double(i) / n); return at(q.x, q.y * 300, T * 0.12); }); };
  // silk over the spine, with a strap and a buckle to draw it in
  const auto panel = [&](std::string_view ch, double f0, double f1, const Fn<double(double f)>& r0, const Fn<double(double f)>& r1, double lift, int n) {
    Floats P((n + 1) * 15 * 3), G(P.size());
    List<Skin> sk;
    for (int i = 0; i <= n; i++) for (int j = 0; j < 15; j++) { const double u = j / 14.0, v = double(i) / n; const Edge q = at(lerp(f0, f1, v), lerp(r0(v), r1(v), u), lift); put(P, i * 15 + j, q.p), put(G, i * 15 + j, q.n); sk.push_back(q.skin); }
    addGrid(k.sink(ch), n + 1, 15, P, [&](int i, int j) -> const Skin& { return sk[i * 15 + j]; }, {.hint = &G});
  };
  panel("silk", 0.02, 0.98, [](double f) { return -46 + 6 * f; }, [](double f) { return 46 - 6 * f; }, T * 0.2, R);
  for (const double s : {1.0, -1.0}) belt(k, "trim", seam({{0.02, 46 * s}, {0.5, 43 * s}, {0.98, 40 * s}}, 14), T * 1.4, T * 0.35);
  belt(k, "silk", mapped(seam({{0.7, -40}, {0.73, 0}, {0.7, 40}}, 12), [&](const Edge& q) { return q.to(q.out(T * 0.3)); }), W * 0.17, T * 0.5);
  { const Edge q = at(0.73, 0, T * 1.1); buckle(k, "gold", {q.p, q.n}, W * 0.2, Vec3().crossVectors(q.n, q.d).normalize(), q.skin); }
  // the lapels: from the neck back and down under the throat
  for (const double s : {1.0, -1.0}) panel("trim", 0.0, 0.42, [&](double f) { return s * lerp(118, 170, f); }, [&](double f) { return s * lerp(150, 176, f); }, T * 0.35, 8);
  // the arms come out of it
  k.sides([&](int, const Str& side) {
    const Vec3 p = v3(k.j(side + "UpperArm")), q = v3(k.j(side + "Forearm")), d = q.clone().sub(p), c = p.clone().addScaledVector(d, 0.52);
    const double r = pow(k.b("legs"), 0.5);
    sweep(k.sink("trim"), mapped(k.ring(c, d, 18, T * 0.3, true), [&](const RingPoint& e) { return e.p.distanceTo(c) > 0.075 * r ? Vec3(c.clone().add(e.p.clone().sub(c).setLength(0.055 * r))) : e.p; }), T * 0.9, k.on(side + "UpperArm"), {.closed = true, .cols = 7});
  });
  for (int i = 0; i < 4; i++) { const Edge q = at(0.5 + 0.14 * i, 179, T * 0.3); k.bead("button", q.p, {W * 0.055, W * 0.03, W * 0.055}, q.skin, {.rows = 5, .cols = 10}); }
  // a pocket on either flank: a handkerchief in the one, and out of the other the chain
  for (const double s : {1.0, -1.0}) { belt(k, "trim", seam({{0.46, 78 * s}, {0.66, 76 * s}}, 8), W * 0.09, T * 0.7); stitch(k, "button", seam({{0.47, 80 * s}, {0.47, 104 * s}, {0.65, 102 * s}, {0.65, 78 * s}}, 26), T * 0.16); }
  {
    const Edge q = at(0.56, -76, T * 0.4);
    const Vec3 x = q.d;
    for (const V3& o : {V3{-0.09, 0.3, 0.13}, V3{0.02, 0.4, 0.15}, V3{0.12, 0.28, 0.12}}) k.lock(q.p.clone().addScaledVector(x, o[0] * W), Vec3(0, 1, 0).addScaledVector(x, o[0]).addScaledVector(q.n, 0.25), {.len = W * o[1], .wide = W * o[2], .thick = 0.3, .flat = x, .skin = q.skin, .sink = "kerchief", .belly = 0.35});
  }
  const int n = 17;
  const auto chain = [&](double f) { return at(lerp(0.32, 0.55, f), 74 + 30 * sin(PI * f), T * 0.7); };
  for (int i = 0; i < n; i++) { const double f = double(i) / (n - 1); const Edge q = chain(f); const Vec3 z = chain(f + 0.03).p.sub(q.p); loop(k, "gold", frame(q.p, i % 2 ? q.n : Vec3().crossVectors(q.n, z), z), W * 0.032, W * 0.0095, q.skin, 9, 1.5); }
  const Edge b0 = at(0.32, 74, T * 0.5);
  k.bead("gold", b0.p, W * 0.05, b0.skin, {.rows = 6, .cols = 9});
  const Edge w0 = at(0.555, 79, T * 0.8);
  lathed(k, "gold", mapped(List<V2>{{0.001, -0.04}, {0.14, -0.04}, {0.165, 0}, {0.14, 0.035}, {0.001, 0.05}}, [&](const V2& q) { return V2{q[0] * W, q[1] * W}; }), frame(w0.p, w0.n, V3{0, 1, 0}), w0.skin, 18);
}
void plover(Kit& k) {
  const ReptileSkel& S = rep(k);
  const double sc = 0.105, v = lerp(S.at("Fore"), S.at("Body"), 0.6);
  const Edge q = onSkin(k, v, 14);
  const Mat4 m = frame(q.p, V3{0.05, 1, 0}, V3{0.55, 0, 0.85}, sc);
  const Skin s = q.skin;
  const auto at = inside(m);
  const auto egg = [&](std::string_view ch, const V3& c, const V3& r, double tip, const Fn<void(Vec3& p)>& warp = {}) { ball(k.sink(ch), moved(m, c[0], c[1], c[2]).multiply(Mat4().makeRotationX(tip * D)).scale(v3(r)), s, {.rows = 12, .cols = k.n(16), .warp = warp}); };
  const double lift = 0.2 * k.b("scutes");
  // a plump body with its tail up, buff below, slate above, a black breast band and cap, a white stripe over the eye
  egg("buff", {0, 0.86 + lift, 0}, {0.4, 0.4, 0.6}, -14, [](Vec3& p) { if (p.z < 0) p.y += p.z * 0.1; });
  egg("slate", {0, 0.94 + lift, -0.1}, {0.41, 0.36, 0.62}, -10, [](Vec3& p) { if (p.y < 0) p.y *= 0.15; });
  egg("white", {0, 1.3 + lift, 0.42}, {0.28, 0.27, 0.3}, 0);
  egg("black", {0, 1.375 + lift, 0.39}, {0.29, 0.23, 0.31}, 8, [](Vec3& p) { if (p.y < 0) p.y *= 0.05; });
  for (const double x : {1.0, -1.0}) {
    k.cord("white", {at(x * 0.17, 1.4 + lift, 0.66), at(x * 0.285, 1.43 + lift, 0.45), at(x * 0.2, 1.43 + lift, 0.18), at(x * 0.05, 1.38 + lift, 0.09)}, Girth(0.02 * sc, 0.045 * sc), s, {.cols = 6});
    k.cord("black", {at(x * 0.12, 1.28 + lift, 0.7), at(x * 0.27, 1.3 + lift, 0.5), at(x * 0.26, 1.2 + lift, 0.3), at(x * 0.1, 1.0 + lift, 0.16)}, Girth(0.03 * sc, 0.05 * sc), s, {.cols = 6});
    k.bead("eye", at(x * 0.262, 1.33 + lift, 0.52), 0.052 * sc, s, {.rows = 6, .cols = 9});
    k.bead("shine", at(x * 0.3, 1.352 + lift, 0.545), 0.016 * sc, s, {.rows = 4, .cols = 6});
    // the wing folded: three rows of feathers
    for (int i = 0; i < 9; i++) { const int r = i / 3, c = i % 3; k.lock(at(x * (0.37 - 0.05 * r), 1.02 + lift - 0.1 * c + 0.03 * r, 0.24 - 0.26 * r), at.dir(-x * 0.1, -0.12 - 0.1 * c + 0.12 * r, -1), {.len = (0.5 + 0.06 * r) * sc, .wide = 0.1 * sc, .thick = 0.3, .flat = at.dir(0, 1, 0), .skin = s, .sink = r == 2 ? "black" : c == 2 ? "white" : "slate", .belly = 0.6}); }
    // on one leg it scratches; no: both feet on the plates, one a little ahead
    const double f = x > 0 ? 0.14 : -0.04;
    k.cord("shank", {at(x * 0.14, 0.62 + lift, 0.02), at(x * 0.155, 0.36 + lift, f - 0.09), at(x * 0.15, 0.0, f).addScaledVector(q.n, lift * 0.5 * sc)}, 0.032 * sc, s, {.cols = 6});
    for (const V2& o : {V2{-0.09, 0.17}, V2{0.0, 0.2}, V2{0.1, 0.16}, V2{0, -0.1}}) k.cord("shank", {at(x * 0.15, 0, f).addScaledVector(q.n, lift * 0.55 * sc), at(x * 0.15 + o[0] * 0.5, 0, f + o[1] * 0.5).addScaledVector(q.n, (lift * 0.55 + 0.03) * sc), at(x * 0.15 + o[0], 0, f + o[1]).addScaledVector(q.n, lift * 0.45 * sc)}, 0.024 * sc, s, {.cols = 5});
  }
  sweep(k.sink("black"), filled(18, [&](int i) { const double a = (i / 18.0) * PI * 2; return at(cos(a) * 0.33, 1.02 + lift + sin(a) * 0.2, 0.36 - sin(a) * 0.22); }), [&](double) { return Girth(0.035 * sc, 0.055 * sc); }, s, {.closed = true, .cols = 6});
  struct Tail { double i; const char* ch; };
  for (const Tail& o : {Tail{-1, "white"}, Tail{1, "white"}, Tail{-0.5, "slate"}, Tail{0.5, "slate"}, Tail{0, "black"}}) k.lock(at(o.i * 0.09, 0.92 + lift, -0.5), at.dir(o.i * 0.12, 0.2, -1), {.len = 0.46 * sc, .wide = 0.085 * sc, .thick = 0.25, .flat = at.dir(1, 0, 0), .skin = s, .sink = o.ch, .belly = 0.7});
  k.spike("black", {at(0, 1.29 + lift, 0.66), at(0, 1.27 + lift, 0.82), at(0, 1.23 + lift, 0.95)}, 0.058 * sc, s, {.cols = 7, .steps = 5});
}
void saddle(Kit& k) {
  const ReptileSkel& S = rep(k);
  const double mid = S.at("Body"), W = S.thick(mid), T = W * 0.045, sit = mid - W * 0.1;
  rug(k, "blanket", mid - W * 1.35, mid + W * 1.15, 74.0, {.off = W * 0.03, .thick = T, .hem = "hem"});
  // the seat: its own shell over the blanket, high before and behind, with flaps
  const auto seat = [&](double f, double e) { const Edge q = onSkin(k, sit + lerp(-0.8, 0.8, f) * W, e * 56, 0); const double hollow = 0.1 + 0.42 * pow(abs(f * 2 - 1), 2.6) * (1 - pow(abs(e), 1.5)); return q.to(q.out(W * (0.09 + hollow * (1 - 0.8 * e * e)))); };
  const int R = 14, C = 18;
  Floats P((R + 1) * (C + 1) * 3), G(P.size());
  List<Skin> sk;
  Vec3 ahead;
  for (int i = 0; i <= R; i++) for (int j = 0; j <= C; j++) {
    const double wd = 1 - 0.25 * pow(abs((double(i) / R) * 2 - 1), 2);
    const Edge q = seat(double(i) / R, ((double(j) / C) * 2 - 1) * wd);
    put(P, i * (C + 1) + j, q.p), put(G, i * (C + 1) + j, q.n);
    sk.push_back(q.skin);
    if (i == 0 && j == 0) ahead = q.d;
  }
  addGrid(k.sink("seat"), R + 1, C + 1, P, [&](int i, int j) -> const Skin& { return sk[i * (C + 1) + j]; }, {.hint = &G});
  const auto at = [&](int i, int j) { const int o = i * (C + 1) + j; return Edge(Vec3(P[o * 3], P[o * 3 + 1], P[o * 3 + 2]), Vec3(G[o * 3], G[o * 3 + 1], G[o * 3 + 2]), ahead, sk[o]); };
  List<Edge> rim;
  for (int j = 0; j < C; j++) rim.push_back(at(0, j));
  for (int i = 0; i < R; i++) rim.push_back(at(i, C));
  for (int j = 0; j < C; j++) rim.push_back(at(R, C - j));
  for (int i = 0; i < R; i++) rim.push_back(at(R - i, 0));
  sweep(k.sink("leather"), mapped(rim, [&](const Edge& q) { return q.out(-T * 0.6); }), T * 1.2, [&](const Vec3&, double f) { return rim[size_t(round(f * double(rim.size()))) % rim.size()].skin; }, {.closed = true, .cols = 7});
  const Edge horn = at(1, C / 2);
  {
    const Skin b = k.on("Body");
    k.cord("leather", {horn.out(-T), horn.out(W * 0.14), horn.out(W * 0.24).add(Vec3(0, 0, W * 0.05))}, W * 0.075, b);
    k.bead("metal", horn.out(W * 0.28).add(Vec3(0, 0, W * 0.06)), {W * 0.12, W * 0.06, W * 0.12}, b, {.rows = 6, .cols = 12});
  }
  // two girths, stirrups on straps
  for (const double d : {-0.55, 0.6}) { const auto b = band(k, "leather", mid + d * W, {.wide = W * 0.16, .thick = T, .off = W * 0.03 + T * 1.1}); const RingPoint& q = b[size_t(round(double(b.size()) * 0.29))]; buckle(k, "metal", q, W * 0.2, Vec3(0, 1, 0), k.trunkAt(q.p)); }
  for (const double s : {1.0, -1.0}) {
    const auto l = line(k, {{mid - W * 0.12, 46 * s}, {mid - W * 0.16, 80 * s}, {mid - W * 0.18, 106 * s}}, W * 0.03 + T * 1.6, 9);
    belt(k, "leather", l, W * 0.1, T * 0.6);
    const Edge& e = l.back();
    const Mat4 m = frame(e.p.clone().add(Vec3(0, -W * 0.14, 0)).addScaledVector(e.n, T), V3{0, 0, 1}, V3{0, 1, 0});
    const auto in = inside(m);
    loop(k, "metal", m, W * 0.13, W * 0.022, e.skin, 16);
    k.cord("metal", {in(-W * 0.13, 0, -W * 0.07), in(0, 0, -W * 0.09), in(W * 0.13, 0, -W * 0.07)}, Girth(W * 0.018, W * 0.05), e.skin);
  }
  // a rope round the snout with a knot, one behind the skull, reins along the neck to the horn
  const double H = headOf(k.traits);
  const auto h = k.local("Head", H);
  const Skin s = k.on("Head");
  const double v = zOf(k.traits)(0.235), lip = lipAt(k.traits, v), rr = 0.0088 * H, floor_ = h(0, lip - 0.002, 0)[1];
  const Prof w = wide(skull(k.traits).top, v);
  Pts ring;
  for (const RingPoint& q : k.ring(h(0, w.y, v), {0, 0, 1}, 22, 0.007 * H)) if (q.p.y > floor_) ring.push_back(q.p);
  std::rotate(ring.begin(), ring.begin() + (ring.size() + 1) / 2, ring.end());
  k.cord("rope", ring, rr, s, {.cols = 7});
  k.sides([&](int g) {
    const Vec3 a = v3(h((w.w + 0.01) * g, lip + 0.012, v));
    k.bead("rope", a, rr * 1.9, s, {.rows = 6, .cols = 9});
    const Onto cheek = k.flesh.onto(v3(h(0.12 * g, 0.005, 0.02)));
    const auto up = line(k, {{0.03, 66.0 * g}, {S.neckEnd * 0.6, 54.0 * g}, {S.neckEnd + 0.06, 40.0 * g}, {mid - W * 0.75, 18.0 * g}}, rr * 1.3, 18);
    const Vec3 on = cheek.p.clone().addScaledVector(cheek.n, rr * 1.2);
    k.cord("rope", {a, a.clone().lerp(cheek.p, 0.5).add(Vec3(0.012 * g * H, 0.004 * H, 0)), on}, rr, s, {.cols = 7});
    k.cord("rope", listOf<Vec3>(on, places(up), Vec3(horn.out(W * 0.12).add(Vec3(g * W * 0.07, 0, 0)))), rr, [&](const Vec3& p) { return k.skinAt(p); }, {.cols = 7});
  });
  k.cord("rope", places(line(k, {{0.045, 96}, {0.045, 40}, {0.045, 0}, {0.045, -40}, {0.045, -96}}, rr, 18)), rr, s, {.cols = 7});
  // the fare, hung on behind
  {
    const Edge q = onSkin(k, mid + W * 0.86, 58, W * 0.14);
    const auto a = inside(frame(q.p, V3{0, -1, 0}, q.d.clone().negate(), W * 0.52));
    k.cord("rope", {a(0, -0.55, 0), a(0.05, -0.25, 0), a(0, 0.05, 0)}, W * 0.018, q.skin);
    sweep(k.sink("fish"), mapped(Doubles{0, 0.2, 0.5, 0.9, 1.25, 1.45}, [&](double y) { return a(0, y, 0); }), [&](double f) { const double r = f < 0.3 ? lerp(0.12, 0.3, f / 0.3) : lerp(0.3, 0.05, (f - 0.3) / 0.7); return Girth(r * 0.45 * W * 0.52, r * W * 0.52); }, q.skin, {.cols = 10, .caps = true, .up = q.n});
    for (const double x : {1.0, -1.0}) k.lock(a(0, 1.38, 0), Vec3(0, -1, 0).addScaledVector(q.d, x * 0.7), {.len = W * 0.2, .wide = W * 0.065, .thick = 0.25, .flat = q.d, .skin = q.skin, .sink = "fish"});
  }
}
void wellies(Kit& k) {
  const Feet feet = TOES(k.traits);
  const double F = k.b("feet");
  for (const bool arm : {true, false}) k.sides([&](int g, const Str& side) {
    const List<Str> bones = arm ? List<Str>{side + "Forearm", side + "Hand", side + "Paw"} : List<Str>{side + "Shin", side + "Foot", side + "Toe"};
    const List<Toe>& toes = arm ? feet.arm : feet.leg;
    const Vec3 lo = v3(k.j(bones[0])), an = v3(k.j(bones[1])), ball2 = v3(k.j(bones[2])), up = lo.clone().sub(an), u = up.clone().normalize();
    const double long_ = up.length();
    const Vec3 top = an.clone().addScaledVector(u, long_ * 0.58);
    const double way = toes[arm ? 2 : 1].way * D;
    const Vec3 ahead(sin(way) * g, 0, cos(way));
    double L = -INF;
    for (const Toe& q : toes) L = max(L, q.long_);
    L += 0.034 * F;
    const double half = (arm ? 0.056 : 0.058) * F, r = (arm ? 0.037 : 0.045) * sqrt(k.b("legs"));
    const Skin foot = k.on(bones[2]);
    const double back = max(0.0, ball2.clone().sub(an).dot(ahead)) + r * 0.95, len = (L + 0.012 + back) / 2;
    const Vec3 mid = ball2.clone().addScaledVector(ahead, (L + 0.012 - back) / 2);
    const auto sk = k.chain(bones);
    // the shaft, open at the top, turned over there
    const Curve c = curve({top, an.clone().addScaledVector(u, long_ * 0.2), an.clone().lerp(ball2, 0.12).setY(half * 0.55)});
    sweep(k.sink("rubber"), filled(13, [&](int i) { return c(i / 12.0); }), [&](double f) { return Girth(r * lerp(1.06, 0.96, sin(f * 3))); }, [&](const Vec3& p) { return sk(p); }, {.cols = k.n(16)});
    loop(k, "trim", frame(top, u, ahead), r * 1.05, r * 0.13, k.on(bones[0]), 18);
    sweep(k.sink("sole"), filled(13, [&](int i) { return c(0.02 + (i / 12.0) * 0.9); }), [&](double f) { return Girth(r * lerp(0.98, 0.88, sin(f * 3))); }, [&](const Vec3& p) { return sk(p); }, {.cols = 12, .flip = true});
    // the foot: wide in front, for the toes it has
    const Mat4 m = frame(mid.clone().setY(0), V3{0, 1, 0}, ahead);
    const auto out = [&](double a, double f, double y) { const double x = cos(a), zz = sin(a), q = 1 / pow(pow(abs(x), 2.5) + pow(abs(zz), 2.5), 1 / 2.5); return Vec3(Vec3(x * q * half * f * lerp(0.74, 1.08, smoothstep(-0.7, 0.4, zz)), y * lerp(1.45, 1, smoothstep(-0.9, 0.5, zz * q * f)), zz * q * len * f).applyMatrix4(m)); };
    const List<V2> rows{{0.98, 0.012}, {1.02, 0.022}, {1.0, 0.034}, {0.88, 0.047}, {0.62, 0.058}, {0.3, 0.064}, {0.01, 0.066}};
    const int n = k.n(24), many = int(rows.size());
    Floats P(many * n * 3), G(P.size());
    for (int i = 0; i < many; i++) for (int j = 0; j < n; j++) { const Vec3 q = out((double(j) / n) * PI * 2, rows[i][0], rows[i][1] * F * (arm ? 0.95 : 1.05)); put(P, i * n + j, q), put(G, i * n + j, Vec3(q.x - mid.x, i > 2 ? 0.05 : 0.005, q.z - mid.z)); }
    addGrid(k.sink("rubber"), many, n, P, [&](int, int) -> const Skin& { return foot; }, {.closed = true, .hint = &G});
    const double y0 = 0.001, y1 = 0.015, f = 1.05;
    const List<V2> sole{{0.01, y0}, {f, y0}, {f, y1}, {0.96, y1 + 0.001}};
    Floats Q(4 * n * 3), K(Q.size());
    for (int i = 0; i < 4; i++) for (int j = 0; j < n; j++) { const Vec3 q = out((double(j) / n) * PI * 2, sole[i][0], sole[i][1]); put(Q, i * n + j, q), put(K, i * n + j, Vec3((q.x - mid.x) * (i ? 1 : 0), i < 1 ? -1 : i > 2 ? 0.01 : 0.0001, (q.z - mid.z) * (i ? 1 : 0))); }
    addGrid(k.sink("sole"), 4, n, Q, [&](int, int) -> const Skin& { return foot; }, {.closed = true, .hint = &K});
    sweep(k.sink("trim"), filled(24, [&](int i) { return out((i / 24.0) * PI * 2, 1.03, 0.021 * F); }), 0.0032 * F, foot, {.closed = true, .cols = 6});
  });
}
void floats(Kit& k) {
  const ReptileSkel& S = rep(k);
  const double v = lerp(S.tailAt, S.long_, 0.3), W = S.thick(v), r = W * 0.075, turns = 3.3, step = W * 0.36;
  const int n = int(round(26 * turns));
  const auto all = filled(n + 1, [&](int i) {
    const double f = i / 26.0, s0 = v + step * f + W * 0.05 * sin(f * 11);
    const RingPoint q = S.on(s0, f * 360, 0);
    const Opt<Vec3> e = k.flesh.hit(S.place(s0).p, q.n, W * 3);
    const Vec3 p = (e ? *e : q.p).clone().addScaledVector(q.n, r * 0.8);
    return Edge(p, q.n, S.place(s0).d, k.skinAt(e ? q.p : p));
  });
  k.press(places(all), W * 0.3);
  sweep(k.sink("rope"), places(all), r, [&](const Vec3&, double f) { return all[size_t(round(f * n))].skin; }, {.cols = 7, .caps = true});
  // cork and paint
  const auto cork = [&](int i, std::string_view a, std::string_view b) {
    const Edge& q = all[i];
    const Vec3 c = q.out(W * 0.25), t = all[i + 1].p.clone().sub(all[i - 1].p).normalize();
    const Mat4 m = frame(c, t, q.n, W);
    lathed(k, a, {{0.001, -0.34}, {0.12, -0.34}, {0.2, -0.27}, {0.24, -0.14}, {0.25, 0}}, m, q.skin, 14);
    lathed(k, b, {{0.25, 0}, {0.24, 0.14}, {0.2, 0.27}, {0.12, 0.34}, {0.001, 0.34}}, m, q.skin, 14);
    loop(k, b, m, W * 0.252, W * 0.028, q.skin, 14);
    k.cord("rope", {c.clone().addScaledVector(t, -W * 0.44), c.clone().addScaledVector(t, -W * 0.3)}, r * 0.8, q.skin);
    k.cord("rope", {c.clone().addScaledVector(t, W * 0.3), c.clone().addScaledVector(t, W * 0.44)}, r * 0.8, q.skin);
  };
  cork(6, "red", "white");
  cork(33, "blue", "white");
  cork(47, "red", "white");
  cork(72, "blue", "white");
  const Edge& q = all[n];
  const Vec3 c = q.out(W * 0.12);
  const Mat4 m = frame(c.clone().add(Vec3(0, -W * 0.5, 0)).addScaledVector(q.n, W * 0.14), V3{0, 1, 0}, q.d, W * 0.27);
  k.cord("rope", {q.p, c.clone().addScaledVector(q.n, W * 0.1), c.clone().add(Vec3(0, -W * 0.18, 0)).addScaledVector(q.n, W * 0.13)}, r * 0.8, q.skin);
  lathed(k, "bell", {{0.92, 0}, {1.08, 0.02}, {1.04, 0.14}, {0.86, 0.42}, {0.76, 0.86}, {0.6, 1.12}, {0.3, 1.24}, {0.001, 1.26}}, m, q.skin, 16);
  k.bead("dark", c.clone().add(Vec3(0, -W * 0.52, 0)).addScaledVector(q.n, W * 0.14), W * 0.075, q.skin, {.rows = 5, .cols = 8});
}

List<WearDef> wardrobe() {
  const List<Str> both{ID, "lizard"}, own{ID};
  return {
    {.id = "crocodile-bushhat", .label = "Swamp guide's hat", .about = "Greased felt, one side pinned up, and teeth on the band. They are its own: it changes them twice a year.", .slot = "head",
     .channels = {{"felt", {"felt", "#8a6a45"}}, {"band", {"leather", "#4c3222"}}, {"fang", {"plastic", "#f1e6ca"}}, {"pin", {"metal", "#d3a948"}}, {"feather", {"cloth", "#b5432f"}}}, .for_ = both, .build = bushhat},
    {.id = "crocodile-shades", .label = "Sunglasses", .about = "For lying in the sun from ten to four without anybody being able to tell whether it is asleep.", .slot = "face",
     .channels = {{"frame", {"plastic", "#1f1d24"}}, {"lens", {"glass", "#2a2438", 0.86}}, {"hinge", {"metal", "#d9b45a"}}}, .for_ = own, .build = shades},
    {.id = "crocodile-toothbrush", .label = "Toothbrush", .about = "Sixty-six teeth, twice a day. It is a wonder that it gets anything else done.", .slot = "face",
     .channels = {{"handle", {"plastic", "#3aa3c4"}}, {"grip", {"rubber", "#f4f1e8"}}, {"bristle", {"hair", "#fbfaf4"}}, {"stripe", {"hair", "#e0604c"}}, {"foam", {"plastic", "#f7fbff"}}}, .for_ = own, .build = toothbrush},
    {.id = "crocodile-gold", .label = "Gold tooth and earring", .about = "Won, both of them. It does not say what the other one had put on the table.", .slot = "face",
     .channels = {{"gold", {"metal", "#e8b83e"}}, {"stone", {"glow", "#c4303a"}}}, .for_ = own, .build = gold},
    {.id = "crocodile-boot", .label = "An old boot", .about = "It was hoping for a fish. It is thinking about it.", .slot = "face",
     .channels = {{"boot", {"leather", "#7c4c2c"}}, {"sole", {"rubber", "#2f2822"}}, {"lace", {"cloth", "#e8dcc0"}}, {"eyelet", {"metal", "#c9a95a"}}, {"lining", {"cloth", "#c7a272"}}}, .for_ = own, .build = boot},
    {.id = "crocodile-young", .label = "One of its young", .about = "Forty of them in one go, down to the water, and not one scratched.", .slot = "face",
     .channels = {{"young", {"skin", "#c9b256"}}, {"bars", {"skin", "#4a4226"}}, {"belly", {"skin", "#f4e7b2"}}, {"eye", {"eye", "#e9b431"}}, {"pupil2", {"eye", "#17120f"}}}, .for_ = own, .build = young},
    {.id = "crocodile-towel", .label = "Beach towel", .about = "Striped, with a fringe. It was on the sand bank first, and now so is the towel.", .slot = "neck",
     .channels = {{"towel", {"knit", "#f3ead6"}}, {"stripe", {"knit", "#d9583f"}}, {"second", {"knit", "#2f8f9c"}}, {"thread", {.kind = "cloth", .color = "#f3ead6", .ink = false}}}, .for_ = both, .build = towel},
    {.id = "crocodile-waistcoat", .label = "Waistcoat", .about = "Tweed, with a silk back, horn buttons and a watch that goes. Everybody is on time for it.", .slot = "body",
     .channels = {{"cloth", {"check", "#6f7a4d"}}, {"silk", {"cloth", "#8b3440"}}, {"trim", {"cloth", "#2f2a24"}}, {"button", {"plastic", "#d9b98a"}}, {"gold", {"metal", "#e2b445"}}, {"kerchief", {"cloth", "#f2ead8"}}}, .for_ = both, .build = waistcoat},
    {.id = "crocodile-plover", .label = "A bird on its back", .about = "It cleans up, and it shouts when somebody comes. The two have never discussed it.", .slot = "back",
     .channels = {{"slate", {"cloth", "#7f93a4"}}, {"black", {"cloth", "#23242b"}}, {"white", {"cloth", "#f7f2e6"}}, {"buff", {"cloth", "#e8b878"}}, {"shank", {"leather", "#6d7f9a"}}, {"eye", {"eye", "#15110f"}}, {"shine", {"glow", "#ffffff"}}}, .for_ = own, .build = plover},
    {.id = "crocodile-saddle", .label = "Saddle and rope bridle", .about = "For short trips across the river. The rider keeps the fish at the end of the rope.", .slot = "back",
     .channels = {{"blanket", {"stripe", "#c2703a"}}, {"hem", {"cloth", "#2f5a66"}}, {"leather", {"leather", "#6e3f22"}}, {"seat", {"leather", "#9a5e31"}}, {"metal", {"metal", "#cfae62"}}, {"rope", {"braid", "#d8c08c"}}, {"fish", {"metal", "#9fb6bd"}}}, .for_ = own, .build = saddle},
    {.id = "crocodile-wellies", .label = "Rubber boots", .about = "It lives in a swamp and has had enough of wet feet.", .slot = "feet",
     .channels = {{"rubber", {"rubber", "#e2a51f"}}, {"sole", {"rubber", "#6b4a22"}}, {"trim", {"rubber", "#f3d46a"}}}, .for_ = own, .build = wellies},
    {.id = "crocodile-floats", .label = "Rope with floats", .about = "It went through a net once. The net has not been seen since, apart from this.", .slot = "tail",
     .channels = {{"rope", {"braid", "#cdb27c"}}, {"red", {"plastic", "#d6452f"}}, {"white", {"plastic", "#f4efe2"}}, {"blue", {"plastic", "#2f7f97"}}, {"bell", {"metal", "#d9ab45"}}, {"dark", {"plastic", "#1c1815"}}}, .for_ = both, .build = floats},
  };
}

const Named<Gait>& GAITS_OWN() {
  static const Named<Gait> all{
    {"walk", {.time = 1.9, .stride = 2.1, .down = 0.68, .beats = {{"HL", 0}, {"FR", 0.08}, {"HR", 0.5}, {"FL", 0.58}}, .lift = {0.36, 0.3}, .flex = {20, 10}, .curl = 24, .tip = 7, .carry = 0.05, .bob = {.much = 0.025, .times = 2, .at = 0.15}, .sway = 0.05, .roll = 2, .bend = 0, .nod = {.much = 1, .times = 2, .at = 0.1}}},
    {"trot", {.time = 1.15, .stride = 2.6, .down = 0.55, .beats = {{"HL", 0}, {"FR", 0.04}, {"HR", 0.5}, {"FL", 0.54}}, .lift = {0.42, 0.36}, .flex = {24, 12}, .curl = 30, .tip = 8, .carry = 0.28, .bob = {.much = 0.05, .times = 2, .at = 0.3}, .sway = 0.03, .roll = 2, .bend = 0, .nod = {.much = 1.5, .times = 2, .at = 0.1}}},
    {"gallop", {.time = 0.78, .stride = 3.6, .down = 0.44, .beats = {{"HL", 0}, {"FR", 0.03}, {"HR", 0.5}, {"FL", 0.53}}, .lift = {0.5, 0.42}, .flex = {30, 14}, .curl = 36, .tip = 8, .carry = 0.12, .bob = {.much = 0.07, .times = 2, .at = 0.4}, .pitch = {.much = 0, .at = 0}, .arch = {.much = 0, .at = 0}, .sway = 0.04, .roll = 3, .bend = 0, .nod = {.much = 1.5, .times = 2, .at = 0.1}}},
    {"canter", {.time = 0.74, .stride = 3.5, .down = 0.3, .beats = {{"HL", 0}, {"HR", 0.06}, {"FL", 0.46}, {"FR", 0.53}}, .lift = {0.7, 0.62}, .ahead = {0.1, 0.2}, .flex = {30, 14}, .curl = 40, .tip = 9, .carry = 0.3, .bob = {.much = 0.18, .times = 1, .at = 0.36}, .pitch = {.much = 7, .at = 0.16}, .arch = {.much = 24, .at = 0.92}, .roll = 1, .bend = 0, .nod = {.much = 3, .times = 1, .at = 0.6}}},
    {"slink", {.time = 1.15, .stride = 2.2, .down = 0.58, .beats = {{"HL", 0}, {"FR", 0.08}, {"HR", 0.5}, {"FL", 0.58}}, .lift = {0.26, 0.22}, .flex = {18, 10}, .curl = 20, .tip = 6, .carry = -0.14, .bob = {.much = 0.01, .times = 2, .at = 0.15}, .sway = 0.05, .roll = 2, .bend = 0, .nod = {.much = 0, .times = 2, .at = 0}}},
    {"stalk", {.time = 3, .stride = 1.5, .down = 0.76, .beats = {{"HL", 0}, {"FR", 0.12}, {"HR", 0.5}, {"FL", 0.62}}, .lift = {0.24, 0.2}, .flex = {14, 8}, .curl = 16, .tip = 5, .carry = -0.16, .bob = {.much = 0, .times = 2, .at = 0}, .sway = 0.05, .roll = 2, .bend = 0, .nod = {.much = 0, .times = 2, .at = 0}}},
  };
  return all;
}
using A = ClipContext;
double nap(double t) { return 0.35 + 0.65 * blinks(t, 1.6, 4.2, 6.1); }
OwnClips clips() {
  return clipsOf({
    // its voice: head and tail out of the water, a deep breath, and a growl so low that its back trembles
    {"Call", clip("Bellow", "voice", 3.4, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const double k = hold(t, 0.1, 0.9, 2.5, 3.3), g = hold(t, 0.95, 1.2, 2.3, 2.7), buzz = sin(t * 95);
      p.y += 0.16 * k;
      p.up += 5 * k;
      p.spine({.arch = -13 * k});
      p.neck({.up = 20 * k}).head({.up = 17 * k + 0.5 * g * buzz});
      p.jaw(9 * hold(t, 0.2, 0.5, 0.75, 0.95) + 13 * g + 1.4 * g * buzz);
      p.x += 0.007 * g * buzz;
      p.scales.set("Neck1", {1 + 0.1 * g, 1 + 0.12 * g, 1});
      p.scales.set("Neck2", {1 / (1 + 0.1 * g), 1 / (1 + 0.12 * g), 1});
      p.tail({.up = 6 * k, .curl = 46 * k, .wave = 1.2 * g, .at = t * 3});
      p.blink(0.75 * g);
    }, {.marks = {{"call", 1}}})},
    // Food is thrown back into the throat, for a tongue that is grown fast can not push it.
    {"Eat", clip("Snatch, toss and gulp", "eat", 4.6, true, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const double down = 1 - ramp(t, 1.05, 1.5) + ramp(t, 3.7, 4.5), up = hold(t, 1.1, 1.65, 3.1, 3.8), toss = hold(t, 1.75, 1.95, 2, 2.2) + hold(t, 2.35, 2.52, 2.58, 2.8);
      if (down > 0) p.muzzle = {.k = min(1.0, down), .y = 0.03, .pitch = -orElse(a.manner.graze, 20)};
      p.y += 0.12 * up;
      p.up += 6 * up;
      p.neck({.up = 22 * up + 6 * toss, .left = 5 * hold(t, 0.25, 0.5, 0.75, 1)}).head({.up = 16 * up + 9 * toss, .tilt = 13 * hold(t, 0.2, 0.45, 0.8, 1.05)});
      p.jaw(17 * hold(t, 0.05, 0.3, 0.4, 0.5) + 14 * hold(t, 0.5, 0.65, 0.75, 0.86) + 5 * hold(t, 0.9, 1.1, 3, 3.2) + 24 * toss);
      p.blink(0.6 * toss + 0.8 * hold(t, 2.9, 3, 3.2, 3.4));
      p.tail({.wave = 4, .at = t / 4.6 * 2, .turns = 0.6});
    }, {.marks = {{"bite", 0.5}, {"swallow", 2.9}}})},
    {"Bask", clip("Bask with its jaws open", "tricks", 8, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      flop(p, a, 1, 0.8);
      p.breathe(u * 2, 1.5);
      bow(p, 9, 30 + 3 * wave(u));
      p.jaw(33 + 1.5 * wave(u * 2) - 8 * hold(t, 4.8, 5.1, 5.2, 5.6));
      p.neck({.left = 5});
      p.shift("HR", {.out = 0.15, .ahead = -0.3});
      p.blink(nap(t));
    })},
    {"Snap", clip("Clap its jaws", "fight", 1.1, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const double o = hold(t, 0.05, 0.36, 0.4, 0.46), s = hold(t, 0.36, 0.44, 0.5, 0.8), after = exp(-7 * max(0.0, t - 0.45)) * (t > 0.45 ? 1 : 0);
      p.neck({.up = 13 * o + 2 * after * wave((t - 0.45) * 7), .left = 10 * o - 6 * s}).head({.up = 9 * o - 5 * s, .tilt = 10 * o - 12 * s});
      p.jaw(58 * o);
      p.z += 0.16 * s - 0.12 * o;
      bow(p, 8 * o - 4 * s, 18 * o - 12 * s);
      p.blink(0.8 * hold(t, 0.4, 0.44, 0.52, 0.7));
    }, {.marks = {{"bite", 0.45}}})},
    {"TailSlap", clip("Strike with its tail", "fight", 1.5, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const double w = hold(t, 0, 0.4, 0.44, 0.62), s = hold(t, 0.44, 0.66, 0.78, 1.4);
      p.y += 0.12 * (w + s);
      bow(p, 26 * w - 30 * s, 85 * w);
      const List<Str>& tail = p.skel.roles.tail;
      const double bend = keys(t, {{0, 0}, {0.42, 1}, {0.7, -1.15}, {0.85, -0.95}, {1.4, 0}}), late = keys(t, {{0.06, 0}, {0.5, 1}, {0.78, -1.2}, {0.95, -0.9}, {1.45, 0}}), n = double(tail.size());
      for (size_t i = 0; i < tail.size(); i++) p.turn(tail[i], 0, -(double(i) / n < 0.4 ? bend : late) * 11 + 85 * w / n);
      p.neck({.left = 14 * w - 14 * s}).head({.left = 10 * w - 12 * s, .tilt = 5 * s});
      p.jaw(14 * s);
    }, {.marks = {{"hit", 0.68}}})},
    // legs under it for once, its belly well off the ground: how it goes when it has somewhere to be
    {"HighWalk", clip("Walk high", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      ease(p, a, 1);
      stride(p, a.gaits["walk"], u, {.much = 0.9});
      p.y += 0.24;
      p.up += 1.5;
      p.shift("F", {.out = -0.24}).shift("H", {.out = -0.26});
      wind(p, u, {.girdle = 11, .mid = 5, .tail = 30, .turns = 0.7, .head = 0.2});
      p.neck({.up = 5});
      p.level(0.7);
    })},
    {"CarryYoung", clip("Carry its young", "tricks", "walk", true, [](APose& p, double, double u, const A& a) {
      ease(p, a, 0.6);
      stride(p, a.gaits["walk"], u, {.much = 0.7});
      p.y += 0.12;
      wind(p, u, {.girdle = 10, .mid = 4, .tail = 22, .turns = 0.7, .head = -0.1});
      p.neck({.up = 12}).head({.up = -5, .tilt = 3 * wave(u)});
      p.level(0.4);
      p.jaw(21 + 1.5 * wave(u * 2));
      p.look(0, -14);
      p.blink(0.32);
    })},
    // ---- in the water -------------------------------------------------------------------------------------------------------------------------------
    {"SlideIntoWater", clip("Slide into the water", "water", 2.6, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      p.through = true;
      const double k = ramp(t, 0.65, 1.9), dip = hold(t, 0.35, 0.95, 1.3, 2.1), low = hold(t, 0, 0.35, 0.7, 1.2);
      p.y -= 0.42 * low;
      p.z += -0.15 * hold(t, 0, 0.3, 0.4, 0.7) + 1.6 * hold(t, 0.4, 1.1, 1.5, 2.6);
      afloat(p, a, 5, -0.35 * a.L * hold(t, 0.9, 1.4, 1.5, 2.3), k);
      p.up -= 13 * dip;
      p.head({.up = 9 * dip});
      p.shift("F", {.out = 0.12 * low * (1 - k)}).shift("H", {.out = 0.15 * low * (1 - k)});
      trail(p, a, k, {.back = 0.8, .down = 0.34});
      wind(p, t * 0.9, {.girdle = 6 * k, .mid = 3 * k, .tail = 30 * hold(t, 0.4, 1, 1.6, 2.6), .turns = 0.8, .head = 0});
    }, {.into = "Float"})},
    {"Float", clip("Float, only its eyes out", "water", 7, true, [](APose& p, double t, double u, const A& a) {
      afloat(p, a, 5, -0.012 * a.L * wave(u * 2));
      p.roll += 1.6 * wave(u);
      trail(p, a, 1, {.back = 0.8, .down = 0.34 + 0.03 * wave(u)});
      p.tail({.wave = 4, .at = u * 2, .turns = 0.7});
      p.head({.left = 8 * hold(t, 3, 3.8, 5, 6)});
      p.look(16 * hold(t, 2.4, 2.6, 5, 5.3));
      p.blink(blinks(t, 1.2, 5.6));
    })},
    {"Dive", clip("Sink without a sound", "water", 3, false, [](APose& p, double t, double, const A& a) {
      const double k = ramp(t, 0.2, 2.6);
      afloat(p, a, 5 - 3 * k, -2.4 * a.L * k);
      trail(p, a, 1, {.back = 0.8, .down = 0.34 - 0.2 * k});
      p.tail({.wave = 5, .at = t * 0.4, .turns = 0.7});
      p.blink(blinks(t, 0.4) + 0.4 * k);
    })},
    {"DeathRoll", clip("Roll with its prey", "water", 1.5, true, [](APose& p, double, double u, const A& a) {
      p.through = true;
      afloat(p, a, 0, -0.75 * a.L);
      p.roll += 360 * (u + 0.05 * wave(u));
      p.jaw(13 + 2 * wave(u * 3));
      p.blink(1);
      p.neck({.up = 3 * wave(u), .tilt = -10}).tail({.up = 14 * sin(6.283 * u), .left = 14 * cos(6.283 * u), .wave = 7, .at = u * 2, .turns = 0.5});
      trail(p, a, 1, {.out = 0.1, .down = 0.1});
    })},
    // up out of the water as high as its tail can drive it, jaws first
    {"LeapOut", clip("Shoot up out of the water", "water", 2.4, false, [](APose& p, double t, double, const A& a) {
      p.through = true;
      const double c = hold(t, 0, 0.45, 0.5, 0.8), rise = keys(t, {{0.45, 0}, {0.65, 0.16}, {1, 0.86}, {1.2, 1.02}, {1.4, 0.92}, {1.8, 0.1}, {2, -0.14}, {2.4, 0}}), tip = hold(t, 0.5, 0.95, 1.25, 1.95);
      afloat(p, a, 5, -0.6 * a.L * c);
      p.up += 58 * tip - 6 * c;
      p.y += 2.1 * rise;
      p.z += -0.6 * tip;
      p.neck({.up = -6 * tip}).head({.up = 4 * tip});
      p.jaw(48 * hold(t, 0.65, 0.98, 1.1, 1.18) + 4 * hold(t, 1.18, 1.3, 1.6, 2));
      trail(p, a, 1, {.out = 0.35, .down = 0.2});
      wind(p, t * 2.2, {.girdle = 5 * tip, .mid = 3 * tip, .tail = 10 + 34 * hold(t, 0.4, 0.6, 1, 1.4), .turns = 0.9, .head = 0});
      p.blink(0.7 * hold(t, 1.08, 1.16, 1.6, 2));
    }, {.marks = {{"bite", 1.17}}})},
  });
}

SpeciesDef crocodile() {
  return {
    .id = ID,
    .label = "Crocodile",
    .about = "A long low hunter in armour, all teeth and patience.",
    .group = "jungle",
    .plan = "quadruped",
    .scale = 1.7,
    .sliders = {
      {"head", {"Head", 0.8, 1.4}},
      {"snout", {"Snout", 0.6, 1.6}},
      {"jaw", {"Jaws", 0.7, 1.4}},
      {"eyes", {"Eyes", 0.7, 1.6}},
      {"teeth", {"Teeth", 0.4, 1.6}},
      {"neck", {"Neck", 0.8, 1.4}},
      {"trunk", {"Body", 0.75, 1.3}},
      {"girth", {"Girth", 0.75, 1.35}},
      {"legs", {"Legs", 0.75, 1.4}},
      {"feet", {"Feet", 0.8, 1.4}},
      {"tail", {"Tail", 0.6, 1.3}},
      {"tailthick", {"Tail thickness", 0.75, 1.3}},
      {"scutes", {"Plates", 0.3, 1.8}},
      {"crest", {"Tail crest", 0.3, 1.6}},
    },
    .options = {
      {"snout", {"Snout", {"usual", "broad", "needle", "knob"}}},
      {"bite", {"Bite", {"crossed", "over"}}},
      {"brow", {"Over its eyes", {"ridge", "bridge", "horns"}}},
    },
    .patterns = {"banded", "plain", "blotched", "mossy", "ringed"},
    .colors = {{"coat", "#8b8452"}, {"shade", "#5e6038"}, {"light", "#c9b872"}, {"dark", "#3a3a26"}, {"belly", "#ecdfae"}, {"plates", "#6f7044"}, {"moss", "#7fa03a"}, {"mouth", "#efb29a"}, {"throat", "#a8543f"}, {"tongue", "#dc9080"}, {"eyes", "#e0ac2e"}},
    .breeds = {
      {"nile", {.label = "Nile crocodile", .about = "Lies on the sand bank with its mouth open and is not asleep."}},
      {"saltwater", {.label = "Saltwater crocodile", .about = "The heaviest of them, in river mouths and out at sea.", .size = 1.25, .body = {{"head", 1.1}, {"jaw", 1.24}, {"girth", 1.14}, {"tailthick", 1.12}, {"scutes", 0.8}, {"crest", 1.25}, {"teeth", 1.15}}, .pattern = "blotched", .colors = {{"coat", "#7d8266"}, {"shade", "#535b47"}, {"light", "#bfb98c"}, {"dark", "#30352a"}, {"belly", "#efe6c4"}, {"plates", "#646b54"}, {"eyes", "#c9b04a"}}}},
      {"alligator", {.label = "Alligator", .about = "Black, broad in the snout, and it hides its lower teeth.", .size = 0.92, .body = {{"snout", 0.94}, {"legs", 1.08}, {"scutes", 1.2}, {"tailthick", 1.08}, {"teeth", 0.75}}, .options = {{"snout", "broad"}, {"bite", "over"}}, .pattern = "plain", .colors = {{"coat", "#565a4a"}, {"shade", "#383d36"}, {"light", "#a9a283"}, {"dark", "#262a26"}, {"belly", "#ece4c6"}, {"plates", "#3f453d"}, {"mouth", "#eebfa8"}, {"eyes", "#c2a545"}}}},
      {"gharial", {.label = "Gharial", .about = "A needle full of small teeth, to snatch at fish, with a knob on its end.", .size = 1.1, .body = {{"head", 0.98}, {"snout", 1.5}, {"legs", 0.86}, {"trunk", 1.08}, {"teeth", 0.55}, {"scutes", 0.65}, {"neck", 1.12}, {"crest", 1.1}, {"eyes", 1.12}, {"girth", 0.92}}, .options = {{"snout", "needle"}}, .colors = {{"coat", "#96925c"}, {"shade", "#6d7046"}, {"light", "#d2c98e"}, {"dark", "#4a4b32"}, {"belly", "#f3ebc8"}, {"plates", "#7f8052"}, {"mouth", "#eeb9a4"}, {"eyes", "#b8b85a"}}}},
      {"caiman", {.label = "Caiman", .about = "Small, with a bridge of bone between its eyes like a pair of glasses.", .size = 0.5, .body = {{"head", 1.12}, {"snout", 0.76}, {"eyes", 1.3}, {"scutes", 1.15}, {"trunk", 0.92}, {"legs", 1.1}, {"teeth", 0.9}}, .options = {{"snout", "broad"}, {"brow", "bridge"}}, .pattern = "blotched", .colors = {{"coat", "#93804a"}, {"shade", "#665c36"}, {"light", "#cdb878"}, {"dark", "#40351f"}, {"belly", "#efe2b4"}, {"plates", "#75673c"}, {"eyes", "#d9b23a"}}}},
      {"albino", {.label = "White alligator", .about = "Born without colour. It keeps to the shade.", .size = 0.88, .body = {{"snout", 0.94}, {"legs", 1.05}, {"scutes", 1.05}, {"teeth", 0.75}}, .options = {{"snout", "broad"}, {"bite", "over"}}, .pattern = "plain", .colors = {{"coat", "#f1e8d4"}, {"shade", "#ddcdb4"}, {"light", "#fbf5e8"}, {"dark", "#cdb49c"}, {"belly", "#fff6e6"}, {"plates", "#e6d6bf"}, {"mouth", "#f6b9ae"}, {"throat", "#cf7a72"}, {"tongue", "#ee9a94"}, {"eyes", "#d8546a"}}}},
      {"hatchling", {.label = "Hatchling", .about = "As long as a hand, all eyes, and already cross.", .size = 0.13, .body = {{"head", 1.36}, {"snout", 0.66}, {"jaw", 0.86}, {"eyes", 1.36}, {"teeth", 0.5}, {"neck", 0.9}, {"trunk", 0.84}, {"girth", 1.05}, {"legs", 1.15}, {"feet", 1.2}, {"tail", 0.84}, {"scutes", 0.55}, {"crest", 0.6}}, .pattern = "ringed", .colors = {{"coat", "#c2ab52"}, {"shade", "#9a8a40"}, {"light", "#e6d37e"}, {"dark", "#38331f"}, {"belly", "#f7ecbc"}, {"plates", "#8f8140"}, {"eyes", "#e8b832"}}}},
      {"ancient", {.label = "Ancient giant", .about = "As long as a bus. It had dinosaurs for dinner.", .size = 2.1, .body = {{"head", 1.16}, {"snout", 1.22}, {"jaw", 1.12}, {"girth", 1.12}, {"legs", 1.05}, {"scutes", 1.7}, {"crest", 1.5}, {"teeth", 1.35}, {"eyes", 0.8}, {"tailthick", 1.12}}, .options = {{"snout", "knob"}, {"brow", "horns"}}, .pattern = "mossy", .colors = {{"coat", "#7a6a4c"}, {"shade", "#534a37"}, {"light", "#b9a679"}, {"dark", "#352e22"}, {"belly", "#dccda0"}, {"plates", "#5e543e"}, {"moss", "#66803c"}, {"eyes", "#e2822c"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = OPEN,
    .lidShut = 90,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"tongue", {"skin", "tongue"}}, {"claw", {"leather", "#3b352c"}}},
    .fine = [](double, double, double z, Kit& k) { return z > k.j("Head")[2] + 0.02 ? 1.7 : 1.0; },
    .manner = {.tail = 0, .graze = 20, .bow = 0.34},
    .gaits = GAITS_OWN(),
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace
}  // namespace fx::animals

namespace fx {
void bring_animals_species_crocodile() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::crocodile());
}
}  // namespace fx
