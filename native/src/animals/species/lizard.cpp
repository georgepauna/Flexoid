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
constexpr const char* ID = "lizard";
/** How far the mouth is open as it is modelled. */
constexpr double OPEN = 5;
double headOf(const Traits& t) { return 1.18 * t.body["head"] * (1 + 0.15 * t.toon); }
/** Behind the eyes the head has one length, before them the snout's. */
struct Along { double snout; double operator()(double v) const { return v < 0.09 ? v : 0.09 + (v - 0.09) * snout * 0.82; } };
Along zOf(const Traits& t) { return {t.body["snout"]}; }
bool turret(const Traits& t) { return t.options["eyes"] == "turret"; }
/** Where a turret looks out. */
constexpr V3 GAZE{0.93, 0.12, 0.42};
V3 EYE(const Traits& t) { return turret(t) ? V3{0.05, 0.024 * t.body["skull"], 0.088} : V3{0.052 * lerp(1, t.body["jaw"], 0.6), 0.027 * t.body["skull"] + 0.004, 0.084}; }
double eyeR(const Traits& t) { return 0.0205 * t.body["eyes"]; }
/** Where along its tail it breaks off. */
constexpr double SHED = 0.4;
int brk(const Skel& s) { return int(round(double(s.roles.tail.size()) * SHED)) + 1; }
/** The rays of a frill: how far round from the back each of the left ones stands. */
constexpr double RAYS[] = {40, 80, 120, 160}, LEANT = 52;
const Str FRILL[] = {"FrillA", "FrillB", "FrillC", "FrillD"};

/** The tail behind the hips, `to` a place behind its root (0 to 1): how it lies and how thick it is. */
List<Station> tailLine(const Traits& t, double Y, double z0) {
  const double T = t.body["tail"], K = t.body["tailthick"];
  const Str& kind = t.options["tail"];
  if (kind == "curled") {
    // back a little, then under and in, winding tighter
    const double R0 = min(0.098 * T, (Y - 0.045) / 2), straight = 0.13, long_ = 0.62 * T;
    const int n = 15;
    List<Station> out;
    double y = Y - 0.004, z = z0, a = 0.05, was = 0;
    for (int i = 0; i <= n; i++) {
      const double s = (double(i) / n) * (straight + long_);
      for (double q = was; q < s - 1e-6; q += 0.004) { const double c = q < straight ? 1.2 : 1 / (R0 * (1 - 0.76 * (q - straight) / long_)); a += c * 0.004; y -= sin(a) * 0.004; z -= cos(a) * 0.004; }
      was = s;
      const double f = double(i) / n, w = 0.056 * K * pow(1 - f, 0.85) + 0.008;
      out.push_back({y, z, w * 0.86, w, w, i ? "" : "Tail1"});
    }
    return out;
  }
  const bool stump = kind == "stump", paddle = kind == "paddle";
  const double long_ = (stump ? 0.52 : paddle ? 0.86 : 1.28) * T;
  const int n = 11;
  return filled(n + 1, [&](int i) {
    const double f = double(i) / n, fat = stump ? (0.98 - 0.16 * exp(-pow((f - 0.06) / 0.07, 2)) + 0.42 * pow(sin(PI * min(1.0, f * 1.18)), 1.4)) * (1 - pow(f, 2.2)) : pow(1 - f, paddle ? 0.75 : 1.12), w = 0.064 * K * fat + 0.0068, tall = paddle ? 1 + 0.8 * sin(PI * min(1.0, f * 1.15)) : 1, slim = paddle ? lerp(1, 0.42, smoothstep(0, 0.4, f)) : 1;
    const double low = w * tall + 0.003;
    return Station{lerp(max(Y - 0.004, low), low, smoothstep(0, stump ? 0.7 : 0.42, f)), z0 - f * long_, w * slim, w * tall, w * tall * 0.95, i ? "" : "Tail1"};
  });
}
Skel skeleton(const Traits& t) {
  const double L = t.body["trunk"], G = t.body["girth"], P = t.body["depth"], legs = t.body["legs"], neck = t.body["neck"], H = headOf(t), dn = 0.1 * G * P, hipY = 0.034 + 0.118 * legs, Y = max(hipY + 0.01, dn + 0.032), zs = 0.2 * L, zh = -0.21 * L;
  const bool up = t.options["feet"] == "pincer";
  const double nk = lerp(1, H, 0.8), hz = zs + 0.115 * neck + 0.012, hy = Y + 0.03 + 0.045 * neck;
  const double a = 0.5 * G + 0.5, l = 0.36 + 0.64 * legs, o = up ? 0.56 : 1, sh = hipY - 0.004;
  const V3 eye = EYE(t);
  Skel s = sprawler({
    .line = listOf<Station>(
      Station{hy, hz, 0.058 * nk, 0.052 * nk, 0.054 * nk, "Head"},
      Station{lerp(hy, Y, 0.28), lerp(hz, zs, 0.36), 0.062 * lerp(nk, G, 0.35), 0.06 * lerp(nk, P * G, 0.3), 0.062 * lerp(nk, P * G, 0.3), "Neck2"},
      Station{lerp(hy, Y, 0.66), lerp(hz, zs, 0.76), 0.075 * lerp(nk, G, 0.7), 0.072 * lerp(nk, P * G, 0.65), 0.076 * lerp(nk, P * G, 0.65), "Neck1"},
      Station{Y + 0.003, zs - 0.045, 0.097 * G, 0.086 * G * P, 0.09 * G * P, "Chest"},
      Station{Y, zs * 0.28, 0.114 * G, 0.094 * G * P, 0.098 * G * P, "Fore"},
      Station{Y, -0.035 * L, 0.121 * G, 0.097 * G * P, 0.1 * G * P, "Body"},
      Station{Y, -0.13 * L, 0.11 * G, 0.091 * G * P, 0.092 * G * P, "Loin"},
      Station{Y, zh, 0.086 * lerp(1, G, 0.6), 0.077 * lerp(1, G * P, 0.6), 0.074 * lerp(1, G * P, 0.6), "Hips"},
      tailLine(t, Y, zh - 0.068)),
    .tail = 10,
    .jaw = {0, hy - 0.012 * H, hz - 0.004 * H},
    .eye = {eye[0] * H, hy + eye[1] * H, hz + eye[2] * H},
    .arm = {.root = {0.078 * a, sh, zs}, .mid = {0.078 * a + 0.086 * l * o, sh - (up ? 0.045 * l : 0.002), zs - 0.045 * l}, .end = {0.078 * a + 0.1 * l * o, 0.016 + 0.028 * l, zs + 0.006}, .ball = {0.078 * a + 0.107 * l * o, 0.0125, zs + 0.006 + 0.034 * l}},
    .leg = {.root = {0.066 * a, hipY, zh}, .mid = {0.066 * a + 0.108 * l * o, hipY + (up ? -0.03 * l : 0.012), zh + 0.056 * l}, .end = {0.066 * a + 0.122 * l * o, 0.016 + 0.034 * l, zh - 0.034 * l}, .ball = {0.066 * a + 0.133 * l * o, 0.0125, zh + 0.034 * l}},
  });
  ReptileSkel& r = rep(s);
  // the tongue, a throat that hangs or swells, the rays of a frill
  const auto z = zOf(t);
  const double c = cos(OPEN * D), n = sin(OPEN * D);
  const auto jw = [&](double y, double zz) { const double dy = (y + 0.012) * H, dz = (zz + 0.004) * H; return V3{0, hy - 0.012 * H + dy * c - dz * n, hz - 0.004 * H + dz * c + dy * n}; };
  s.bone("Tongue", "Jaw", jw(-0.021, 0.035)).bone("TongueMid", "Tongue", jw(-0.021, lerp(0.035, z(0.135), 0.5))).bone("TongueTip", "TongueMid", jw(-0.021, z(0.135)));
  // a piece of tail to leave behind, small as a crumb in the middle of the real one until it is wanted
  const Str& kind = t.options["tail"];
  if (kind == "long" || kind == "stump") {
    const double e = r.tailAt + (r.long_ - r.tailAt) * SHED;
    const Vec3 m = r.place(lerp(e, r.long_, 0.55)).p, q = r.place(lerp(e, r.long_, 0.75)).p;
    s.bone("Shed", s.roles.tail[brk(s) - 1], {0, m.y, m.z}).bone("ShedTip", "Shed", {0, q.y, q.z});
  }
  s.bone("Throat", "Head", {0 * H, hy + -0.045 * H, hz + -0.005 * H});
  for (int i = 0; i < 4; i++) s.pair(FRILL[i], "Head", {sin(RAYS[i] * D) * 0.055 * H, hy + cos(RAYS[i] * D) * 0.05 * H, hz - 0.012 * H});
  r.notes = {{"chin", 0.056 * H}, {"eye", 0.02 * H}, {"jaw", z(0.196) * H}, {"lip", 0.02 * H}, {"H", H}, {"afloat", 6}, {"heavy", kind == "long" ? 0.8 : 0.5}, {"curled", kind == "curled" ? 1 : 0}};
  if (up) r.winds = {.walk = {.girdle = 7, .tail = 5}, .run = {.girdle = 11, .tail = 6}};
  else r.winds = {.walk = {.girdle = 15, .tail = kind == "long" ? 34 : 24, .turns = 0.85}, .run = {.girdle = 21, .tail = kind == "long" ? 48 : 34, .turns = 0.95}};
  return remember(t, std::move(s));
}
struct Feet { List<Toe> arm, leg; };
Feet TOES(const Traits& t) {
  const double f = t.body["feet"];
  const Str& kind = t.options["feet"];
  const auto of = [f](const List<V2>& l, double r) { return mapped(l, [&](const V2& q) { return Toe{q[0], q[1] * f, r * f}; }); };
  if (kind == "pads") return {of({{-62, 0.036}, {-28, 0.043}, {4, 0.046}, {36, 0.043}, {70, 0.036}}, 0.009), of({{-50, 0.038}, {-20, 0.047}, {10, 0.052}, {38, 0.05}, {74, 0.038}}, 0.0094)};
  if (kind == "round") return {of({{-38, 0.03}, {-6, 0.041}, {22, 0.041}, {54, 0.031}}, 0.0082), of({{-42, 0.03}, {-14, 0.041}, {10, 0.047}, {36, 0.043}, {66, 0.031}}, 0.0086)};
  if (kind == "pincer") return {of({{-34, 0.05}, {52, 0.046}}, 0.0165), of({{-30, 0.046}, {56, 0.052}}, 0.0172)};
  return {of({{-42, 0.034}, {-14, 0.048}, {10, 0.054}, {34, 0.05}, {70, 0.034}}, 0.0092), of({{-28, 0.036}, {-6, 0.056}, {11, 0.073}, {29, 0.084}, {74, 0.042}}, 0.0098)};
}
struct Prof { double z = 0, y = 0, w = 0, up = 0, dn = 0; };
struct Skull { std::array<Prof, 7> top; std::array<Prof, 6> low; double tip = 0; };
/** The lines of the head from its joint: how wide it is, how high and how deep over and under its middle at every place of its length. */
Skull skull(const Traits& t) {
  const auto z = zOf(t);
  const double J = t.body["jaw"], U = t.body["skull"];
  const auto v = [&](double zz, double y, double w, double up, double dn) { return Prof{z(zz), y, w * lerp(1, J, smoothstep(-0.04, 0.03, zz)), up * U, dn}; };
  return {
    .top = {v(-0.04, 0, 0.057, 0.048, 0.046), v(0.015, 0.003, 0.068, 0.052, 0.043), v(0.06, 0.004, 0.066, 0.05, 0.04), v(0.1, 0, 0.056, 0.042, 0.036), v(0.14, -0.004, 0.044, 0.032, 0.031), v(0.175, -0.007, 0.033, 0.023, 0.026), v(0.196, -0.01, 0.022, 0.015, 0.018)},
    .low = {v(-0.03, -0.028, 0.055, 0.022, 0.028), v(0.03, -0.035, 0.0645, 0.025, 0.026), v(0.09, -0.036, 0.0535, 0.023, 0.021), v(0.14, -0.035, 0.0405, 0.02, 0.017), v(0.176, -0.033, 0.028, 0.016, 0.0125), v(0.188, -0.032, 0.02, 0.013, 0.01)},
    .tip = z(0.2),
  };
}
/** The head's outline at a place of its length. */
template <size_t N> Prof wide(const std::array<Prof, N>& q, double z) {
  size_t i = 0;
  while (i < N - 2 && z > q[i + 1].z) i++;
  const Prof &a = q[i], &b = q[i + 1];
  const double u = clamp((z - a.z) / (b.z - a.z), 0, 1);
  return {z, lerp(a.y, b.y, u), lerp(a.w, b.w, u), lerp(a.up, b.up, u), lerp(a.dn, b.dn, u)};
}
/** A place of the lower jaw as it is modelled: opened about its hinge. */
struct Opened { double H; V3 h, j; double c, s; V3 operator()(double x, double y, double z) const { const double dy = h[1] + y * H - j[1], dz = h[2] + z * H - j[2]; return {h[0] + x * H, j[1] + dy * c - dz * s, j[2] + dz * c + dy * s}; } };
Opened opened(double H, const Kit& k) { return {H, k.j("Head"), k.j("Jaw"), cos(OPEN * D), sin(OPEN * D)}; }
constexpr V2 CORNER{-0.019, 0.026};
double lipAt(const Traits& t, double z) { return lerp(CORNER[0], -0.026, clamp((z - CORNER[1]) / (zOf(t)(0.2) - CORNER[1]), 0, 1)); }

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const double H = headOf(t);
  const auto h = k.local("Head", H);
  const auto jw = opened(H, k);
  const auto p = skull(t);
  const auto z = zOf(t);
  const Feet feet = TOES(t);
  const V3 E = EYE(t);
  const double J = t.body["jaw"], U = t.body["skull"], Q = t.body["spines"], W = t.body["throat"], eyes = t.body["eyes"];
  const Str &foot = t.options["feet"], &crown = t.options["crown"];
  const bool up = foot == "pincer";
  f.cell = 0.0098;
  f.finer('z', k.j("Head")[2] + 0.02, k.j("Head")[2] + p.tip * H + 0.03, 1.3);
  f.finer('y', -0.01, 0.032, 1.6);
  trunk(k, {.e = foot == "round" ? 2 : 2.15});
  f.tube({.part = "head", .bones = {"Head"}, .keys = mapped(p.top, [&](const Prof& q) { return TubeKey{h(0, q.y, q.z), {q.w * H, q.up * H, q.dn * H}}; }), .k = 0.01, .e = 2.3});
  f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = mapped(p.low, [&](const Prof& q) { return TubeKey{jw(0, q.y, q.z), {q.w * H, q.up * H, q.dn * H}}; }), .k = 0.008, .e = 2.3});
  f.both([&] {
    // the brow over the eye, the jaw's muscle, the jowl under it, the nostril
    if (turret(t)) f.ball({.part = "brow", .bone = "Head", .at = h(E[0] - 0.014, E[1], E[2] - 0.004), .r = {0.034 * H, 0.034 * H, 0.036 * H}, .k = 0.012});
    else {
      f.tube({.part = "brow", .bones = {"Head"}, .keys = {{h(0.034 * J, 0.036 * U, 0.02), 0.014 * H}, {h(E[0] - 0.013, E[1] + 0.017 * lerp(1, eyes, 0.7), E[2] - 0.004), {0.018 * H, 0.0125 * H}}, {h(0.03 * J, 0.026 * U, z(0.128)), 0.0095 * H}}, .k = 0.01});
      f.ball({.part = "brow", .bone = "Head", .at = h(E[0] - 0.011, E[1], E[2]), .r = {0.022 * H, 0.0245 * H * eyes, 0.0265 * H * eyes}, .k = 0.01});
    }
    f.ball({.part = "cheek", .bone = "Head", .at = h(0.05 * J, -0.006, 0.006), .r = {0.026 * H * J, 0.034 * H, 0.04 * H}, .k = 0.022});
    f.ball({.part = "cheek", .bone = "Jaw", .at = jw(0.046 * J, -0.04, 0.018), .r = {0.024 * H * J, 0.021 * H, 0.036 * H}, .k = 0.016});
    f.dig({.cut = "nostril", .at = h(wide(p.top, z(0.172)).w * 0.8, 0.004 * U, z(0.174)), .r = {0.0058 * H, 0.0048 * H, 0.0068 * H}, .k = 0.003});
  });
  // a helmet that rises to a point behind, with a ridge from each brow to it
  if (crown == "casque") {
    // (in two storeys: a form much flatter than it is high says of its inside that it is deeper than it is, and the mesh leaves blocks out there)
    const List<V3> fins{{0.108, 0.03, 0.012}, {0.06, 0.044, 0.034}, {0.01, 0.046, 0.054 + 0.022 * Q}, {-0.036, 0.036, 0.062 + 0.044 * Q}, {-0.066, 0.02, 0.056 + 0.044 * Q}, {-0.082, 0.007, 0.03 + 0.03 * Q}};
    const double top = 0.052;
    f.tube({.part = "crown", .bones = {"Head"}, .keys = mapped(fins, [&](const V3& q) { return TubeKey{h(0, 0.03 * U, q[0]), {q[1] * H, min(q[2], top) * H, 0.05 * H}}; }), .k = 0.016, .side = {1, 0, 0}, .e = 2});
    f.tube({.part = "crown", .bones = {"Head"}, .keys = mapped(List<V3>(fins.begin() + 2, fins.end()), [&](const V3& q) { const double w = q[1], high = q[2], y = max(0.012, high - top); return TubeKey{h(0, 0.03 * U + y, q[0]), {w * sqrt(max(0.2, 1 - pow(y / high, 2))) * H, min(top, high) * H, 0.05 * H}}; }), .k = 0.02, .side = {1, 0, 0}, .e = 2});
    f.both([&] { f.tube({.part = "crown", .bones = {"Head"}, .keys = {{h(0.038, 0.04 * U, 0.1), 0.0075 * H}, {h(0.047, 0.05 * U, 0.05), 0.0088 * H}, {h(0.036, 0.066 * U + 0.012 * Q, -0.004), 0.0082 * H}, {h(0.013, 0.082 * U + 0.036 * Q, -0.052), 0.006 * H}}, .k = 0.009}); });
  }
  // a lobe that stands up from the back of the head like a sail
  if (crown == "lobe") {
    struct Storey { double y; List<V3> keys; };
    for (const Storey& o : {Storey{0.044, {{0.056, 0.01, 0.018}, {0.02, 0.0135, 0.034}, {-0.03, 0.0135, 0.04}, {-0.066, 0.011, 0.038}, {-0.088, 0.006, 0.026}}}, Storey{0.05 + 0.036 * Q, {{0.02, 0.008, 0.016}, {-0.012, 0.012, 0.032}, {-0.05, 0.0115, 0.038}, {-0.08, 0.008, 0.034}, {-0.096, 0.005, 0.022}}}, Storey{0.05 + 0.07 * Q, {{-0.016, 0.0075, 0.012}, {-0.04, 0.0105, 0.026}, {-0.066, 0.0095, 0.03}, {-0.088, 0.0055, 0.022}}}})
      f.tube({.part = "crown", .bones = {"Head"}, .keys = mapped(o.keys, [&](const V3& q) { return TubeKey{h(0, o.y * U, q[0]), {q[1] * H, q[2] * H, 0.02 * H}}; }), .k = 0.018, .side = {1, 0, 0}, .e = 2});
  }
  if (t.options["throat"] == "beard") f.ball({.part = "beard", .bone = "Throat", .at = h(0, -0.05, 0.012), .r = {0.058 * H * lerp(1, W, 0.5), 0.034 * H * W, 0.058 * H}, .k = 0.02});
  if (turret(t)) f.ball({.part = "neck", .bone = "Throat", .at = h(0, -0.045, 0.02), .r = {0.03 * H, 0.03 * H * W, 0.06 * H}, .k = 0.022});
  // thorny ones carry a second head on the nape: a knob with two horns, held out to whoever would bite
  if (t.options["skin"] == "thorny") {
    const ReptileSkel& s = rep(k);
    const Vec3 q = s.place(s.neckEnd * 0.62).p;
    f.ball({.part = "neck", .bone = "Neck1", .at = {0, q.y + s.wide(s.neckEnd * 0.62)[1] + 0.012, q.z}, .r = {0.034, 0.03, 0.032}, .k = 0.018});
  }
  const V3 co = h(0, CORNER[0], CORNER[1]), tip = h(0, -0.026, p.tip + 0.02);
  const double half = tan((OPEN / 2) * D) * (tip[2] - co[2]);
  f.mouth({.corner = co, .tip = {0, tip[1] - half, tip[2]}, .open = OPEN, .gap = 0.0065, .sag = 0.006 * H, .k = 0.003});
  f.cutAs("gape");
  f.both([&] {
    const V3 a = k.j("LeftUpperArm"), b = k.j("LeftThigh");
    const double l = sqrt(t.body["legs"]);
    f.ball({.part = "trunk", .at = {a[0] * 0.94, a[1] + 0.006, a[2] - 0.004}, .r = {0.03 * l, 0.036 * l, 0.048 * l}, .k = 0.028});
    f.ball({.part = "trunk", .at = {b[0] * 0.94, b[1], b[2] - 0.012}, .r = {0.034 * l, 0.04 * l, 0.056 * l}, .k = 0.03});
  });
  const double l = sqrt(t.body["legs"]) * (up ? 0.86 : 1), soft = foot == "round" ? 1.12 : 1;
  const auto sz = [&](const List<V2>& r) { return mapped(r, [&](const V2& q) { return V2{q[0] * l, q[1] * l}; }); };
  limb(k, "arm", {.r = sz({{0.029, 0.029}, {0.0205, 0.0205}, {0.0225 * soft, 0.021 * soft}, {0.0135 * soft, 0.0145 * soft}}), .palm = {(up ? 0.017 : 0.0185) * t.body["feet"], 0.0105}, .toes = feet.arm, .pad = foot == "pads" ? 1.95 : 0});
  limb(k, "leg", {.r = sz({{0.0385, 0.036}, {0.0265, 0.0265}, {0.0275 * soft, 0.0255 * soft}, {0.0155 * soft, 0.0165 * soft}}), .palm = {(up ? 0.018 : 0.0205) * t.body["feet"], 0.011}, .toes = feet.leg, .web = t.options["tail"] == "paddle" ? 0.6 : 0, .pad = foot == "pads" ? 1.95 : 0});
}

using Colors = Rec<RGB>;
double fr(double v) { return v - floor(v); }
double tri(double v) { return 1 - 2 * abs(fr(v) * 2 - 1); }
double onTail(const ReptileSkel& s, double v) { return smoothstep(s.tailAt - 0.05, s.tailAt + 0.06, v); }
double wob(double v) { return sin(v * 41); }
/** What is on it, by where a scale has its middle (so that a border runs along the scales): `v` behind the head, `r` round from the back. */
void pattern(Spot& p, const Colors& c, const Traits& t, const ReptileSkel& s, double v, double r, double id) {
  const double T = onTail(s, v), low = 1 - smoothstep(62, 104, r) * (1 - T), n = noise(v, r * 0.003, 2, 0.05, t.seed);
  const Str& kind = t.pattern;
  if (kind == "banded") {
    const double bar = tri(v / lerp(0.118, 0.098, T) + 0.2 * (n - 0.5) - 0.0016 * r * (1 - T)) - lerp(0.32, 0.06, T);
    p.mix(c["dark"], 0.78 * edge(bar, 0, 0.12) * low * (id > 0.12 ? 1 : 0.3));
  } else if (kind == "spotted") {
    const double d = cells(v, r * 0.0021, 1, 0.043, t.seed, 0.7).d;
    p.mix(c["dark"], 0.55 * edge(0.44 - d, 0, 0.06) * low).mix(c["second"], edge(0.3 - d, 0, 0.05) * low);
  } else if (kind == "dotted") {
    const Cell q = cells(v, r * 0.0021, 1, 0.04, t.seed, 0.8);
    p.mix(c["dark"], 0.9 * edge(0.16 + 0.2 * q.id - q.d, 0, 0.05));
  } else if (kind == "striped") p.mix(c["second"], 0.9 * edge(8 - abs(r - 50), 0, 3)).mix(c["dark"], 0.7 * edge(10 - abs(r - 66), 0, 3));
  else if (kind == "leaf") {
    // broken bars, and a pale stripe along each side with blots on it, as light through leaves
    const double bar = tri(v / 0.088 + 0.35 * (n - 0.5) + 0.0012 * r) - 0.18;
    p.mix(c["dark"], 0.62 * edge(bar, 0, 0.14)).mix(c["second"], 0.95 * edge(11 + 7 * n - abs(r - 66 - 8 * wob(v)), 0, 3) * (1 - T)).mix(c["second"], 0.7 * edge(noise(v, r * 0.003, 6, 0.03, t.seed + 2), 0.68, 0.03) * (1 - T));
  } else if (kind == "blotched") {
    const double m = noise(v, r * 0.0022, 5, 0.075, t.seed + 3), b = tri(v / 0.17) * 0.12;
    p.mix(c["second"], 0.97 * edge(m + b, 0.55, 0.018) * low);
  } else if (kind == "saddled") {
    // broad dark saddles with a pale line down the middle of the back
    const double bar = tri(v / 0.13 + 0.16 * (n - 0.5)) - 0.05 + 0.35 * smoothstep(80, 20, r) * 0.5;
    p.mix(c["second"], 0.92 * edge(bar, 0.05, 0.05) * low).mix(c["dark"], 0.6 * edge(0.09 - abs(bar - 0.05), 0, 0.04) * low).mix(c["light"], 0.7 * edge(5 - r, 0, 2) * (1 - T));
  } else if (id > 0.82) p.mix(c["dark"], 0.2 * low);
}
/** A scale's own look: a pen line round it and no two of one tone. */
Spot& scale(Spot& p, const Colors& c, double gap, double id, double line = 0.5, double w = 0.12) { return p.tone(0.92 + 0.15 * id).mix(c["ink"], line * (1 - edge(gap, w, w * 0.7))).mix({1, 0.99, 0.9}, 0.09 * edge(gap, 0.42, 0.2)); }
/** Moist skin: a mottling, and small wet lights on what looks up. */
void moist(Spot& p) {
  p.tone(0.94 + 0.14 * noise(p.x, p.y, p.z, 0.03, 4));
  const Cell q = cells(p.x, p.y, p.z, 0.02, 9, 0.7);
  p.mix({1, 1, 1}, 0.5 * edge(0.13 * q.id + 0.02 - q.d, 0, 0.03) * smoothstep(0.35, 0.8, p.ny));
}
struct OfSkin { double id = 0.5, gap = 1, dx = 0, dy = 0; };
OfSkin skinOf(const Traits& t, double a, double b, double side) {
  const Str& kind = t.options["skin"];
  // (moist skin has no scales for a pattern to run along)
  if (kind == "smooth") return {};
  const bool beaded = kind == "beaded", glossy = kind == "glossy";
  const double size = beaded ? 0.0205 : kind == "thorny" ? 0.03 : glossy ? 0.034 : 0.0195;
  const Cell q = cells(a, b, side, size, 5, beaded ? 0.35 : glossy ? 0.25 : 0.5);
  return {q.id, q.d2 - q.d, q.x * size, q.y * size};
}
void finish(Spot& p, const Colors& c, const Traits& t, const OfSkin& e, double line = 0.5) {
  const Str& kind = t.options["skin"];
  if (kind == "smooth") return moist(p);
  if (kind == "thorny") { scale(p, c, e.gap, e.id, line * 0.9, 0.1); p.mix(c["light"], 0.35 * edge(e.gap, 0.62, 0.1)); return; }
  scale(p, c, e.gap, e.id, kind == "glossy" ? line * 0.7 : line, kind == "beaded" ? 0.2 : 0.12);
}
bool begins(std::string_view part, std::initializer_list<std::string_view> with) { for (std::string_view w : with) if (startsWith(part, w)) return true; return false; }
void frillPaint(Spot& p, const Colors& c, const Traits& t, const ReptileSkel& s) {
  const V3 h = s.bones.j("Head");
  const double H = headOf(t), a = atan2(p.x, p.y - h[1]) / D, d = hypot(p.x, p.y - h[1]) / (H * 0.24 * t.body["throat"] * cos(LEANT * D) + 0.055 * H);
  double rib = INF;
  for (const double r : RAYS) rib = min(rib, abs(abs(a) - r));
  const Cell q = cells(p.x, p.y, p.z, 0.024, 6, 0.6);
  p.set(c["crest"]).mix(c["second"], 0.75 * edge(d + 0.12 * (noise(p.x, p.y, p.z, 0.04, 3) - 0.5), 0.52, 0.1)).mix(c["dark"], 0.7 * edge(d, 0.9, 0.05)).mix(c["dark"], 0.5 * edge(2.4 - rib, 0, 1.2) * smoothstep(0.2, 0.5, d)).mix(c["light"], 0.55 * edge(0.2 + 0.1 * q.id - q.d, 0, 0.05) * smoothstep(0.35, 0.6, d));
}
/** The head, by places of it in its own size: how far out, how high, how far ahead of its joint. */
void face(Spot& p, const Colors& c, const Traits& t, const ReptileSkel& body, double x, double y, double z, double s, double r) {
  const double S = t.body["snout"], zz = z < 0.09 ? z : 0.09 + (z - 0.09) / S, lip = lipAt(t, z);
  const bool low = p.part == "jaw" || p.part == "beard" || y < lip, smooth = t.options["skin"] == "smooth";
  const V3 E = EYE(t);
  const Str& kind = t.pattern;
  if (p.cut == "gape") {
    const Skull head = skull(t);
    const double deep = (p.ny > 0 ? wide(head.low, z) : wide(head.top, z)).w - x;
    p.set(c["mouth"]).mix(c["throat"], smoothstep(0.075, 0.03, zz)).tone(1 - 0.3 * (1 - edge(abs(deep - 0.012), 0.002, 0.0015)));
    if (deep > 0.014) p.tone(1 - 0.14 * edge(tri(zz / 0.022), 0.6, 0.2));
    return;
  }
  const Cell q = cells(p.x, p.y, p.z, smooth ? 0.03 : 0.0165, 8, 0.55);
  const double gap = q.d2 - q.d, id = q.id, top = smoothstep(0.1, 0.6, p.ny);
  p.set(c["coat"]).mix(c["shade"], 0.5 * top);
  if (low) p.set(c["light"]).mix(c["belly"], edge(-p.ny, 0.2 + 0.3 * (id - 0.5), 0.12));
  else if (!smooth) p.mix(c["light"], 0.5 * edge(0.012 - (y - lip), 0, 0.006));
  if (p.part == "beard") p.set(c["belly"]).mix(c["dark"], 0.75);
  if (p.part == "crown") p.mix(c["crest"], 0.45 * edge(noise(p.x, p.y, p.z, 0.04, 5), 0.45, 0.1));
  // through the eye: a dark stripe, or bars that run out from it
  const double dx = hypot(y - E[1], z - E[2]), out = x > 0.02 ? 1 : 0;
  if (kind == "striped" || kind == "saddled") p.mix(c["dark"], 0.8 * edge(0.0095 - abs(y - E[1] * 0.9 + 0.16 * (E[2] - z) * (z < E[2] ? 1 : 0)), 0, 0.003) * out * (low ? 0 : 1));
  if (kind == "leaf" || kind == "banded") p.mix(c["dark"], 0.5 * edge(tri(atan2(y - E[1], z - E[2]) / (PI / 3)), 0.5, 0.14) * out * (dx < 0.085 ? 1 : 0) * (low ? 0.6 : 1));
  if (kind == "spotted" || kind == "blotched" || kind == "dotted") pattern(p, c, t, body, low ? 3 + s : -z * headOf(t), r * (low ? 1 : 0.55), id);
  if (p.on == "lid") { p.set(c["coat"]).mix(c["light"], 0.3).tone(1 - 0.22 * edge(tri(p.z / 0.009), 0.5, 0.3)); return; }
  if (smooth) return moist(p);
  scale(p, c, gap, id, low ? 0.3 : 0.42, 0.11);
  if (t.options["skin"] == "thorny") p.mix(c["light"], 0.3 * edge(gap, 0.6, 0.1));
  // a row of big scales along each lip
  const double l = abs(y - lip);
  if (l < 0.0125 && zz > 0.02 && x > 0.004) p.tone(1 - 0.32 * edge(tri(zz / 0.0165 + (low ? 0.5 : 0)), 0.72, 0.14) - 0.3 * (1 - edge(abs(l - 0.0118), 0.0013, 0.0012)));
  // the drum of the ear; and under it, on one with a dewlap, the great pale plate
  const double ear = hypot((y + 0.002) * 1.0, z - 0.004);
  if (out && !turret(t) && t.options["crown"] != "casque") p.mix(c["dark"], 0.75 * edge(0.0125 - ear, 0, 0.002)).mix(c["shade"], 0.5 * edge(0.0085 - ear, 0, 0.002));
  if (out && t.options["throat"] == "dewlap") { const double d = hypot(y + 0.037, z - 0.018); p.mix(c["ink"], 0.8 * edge(0.0205 - d, 0, 0.0016)).mix(c["belly"], edge(0.018 - d, 0, 0.0014)); if (d < 0.018) p.tone(1 - 0.12 * smoothstep(0.004, 0.017, d)); }
}
void paint(Spot& p, const Colors& c, const Traits& t) {
  const ReptileSkel& s = painted(t, skeleton);
  const V3 hj = s.bones.j("Head");
  const double H = headOf(t), x = abs(p.x);
  if (p.on == "spine") { const Where w = whereabouts(p, s); const double out = clamp((w.far / max(0.01, s.wide(w.s)[1]) - 1) * 1.6, 0, 1); p.set(c["crest"]).mix(c["dark"], 0.35 * (1 - out)).mix(c["light"], 0.5 * edge(out, 0.75, 0.2)); return; }
  if (p.on == "sail") { const Where w = whereabouts(p, s); const double ray = tri(w.s / 0.032); p.set(c["crest"]).mix(c["dark"], 0.55 * edge(ray, 0.62, 0.16)).mix(c["second"], 0.35 * edge(noise(w.s, w.far, 1, 0.03, 3), 0.6, 0.06)); return; }
  if (p.on == "dewlap") { const Cell q = cells(p.y, p.z, 1, 0.017, 7, 0.5); p.set(c["crest"]).mix(c["second"], 0.6 * edge(noise(p.y, p.z, 2, 0.05, 5), 0.52, 0.08)); scale(p, c, q.d2 - q.d, q.id, 0.4, 0.12); return; }
  if (p.on == "frill") return frillPaint(p, c, t, s);
  if (p.on == "frillBack") { const Cell e = cells(p.x, p.y, p.z, 0.02, 5, 0.5); p.set(c["coat"]).mix(c["shade"], 0.4).mix(c["crest"], 0.35 * smoothstep(0.12, 0.3, hj[2] - p.z)).mix(c["dark"], 0.35 * edge(tri(hypot(p.x, p.y - hj[1]) / 0.07), 0.5, 0.2)); scale(p, c, e.d2 - e.d, e.id, 0.3); return; }
  const Where W = whereabouts(p, s);
  const double r = abs(W.round);
  if (p.on == "turret") {
    // rings round the hole, and bars that run out from it
    const V3 e = s.bones.j("LeftEye"), v{x - e[0], p.y - e[1], p.z - e[2]};
    const double l = hypot(v[0], v[1], v[2]), out = acos(clamp((v[0] * GAZE[0] + v[1] * GAZE[1] + v[2] * GAZE[2]) / (l * hypot(GAZE[0], GAZE[1], GAZE[2])), -1, 1)) / D;
    p.set(c["coat"]).mix(c["light"], 0.75 * edge(46 - out, 0, 8)).mix(c["dark"], 0.55 * edge(tri(atan2(p.y - e[1], p.z - e[2]) / (PI / 4)), 0.4, 0.2) * smoothstep(40, 60, out)).tone(1 - 0.16 * edge(tri(out / 17), 0.6, 0.2));
    return;
  }
  if (p.on.empty() && begins(p.part, {"arm", "leg", "toe", "web", "pad"})) {
    const OfSkin e = skinOf(t, p.x, p.y, p.z);
    const double under = p.part == "leg" || p.part == "arm" ? smoothstep(-0.1, -0.5, p.nx * sign(p.x)) * smoothstep(0.35, -0.2, p.ny) : 0;
    p.set(c["coat"]).mix(c["shade"], 0.45 * edge(p.ny + 0.3 * (e.id - 0.5), 0.35, 0.2)).mix(c["belly"], 0.8 * edge(under + smoothstep(-0.2, -0.75, p.ny), 0.5, 0.2));
    if (t.pattern == "banded") p.mix(c["dark"], 0.68 * edge(tri(p.y / 0.06 + p.z * 4 + 0.7 * noise(p.x, p.y, p.z, 0.05, 4)), 0.4, 0.14) * (1 - under));
    else if (t.pattern != "striped") pattern(p, c, t, s, 0.6 + p.z + p.y, 40, e.id);
    if (p.part == "pad") p.mix(c["light"], 0.5);
    finish(p, c, t, e, 0.42);
    return;
  }
  const double front = p.z - hj[2];
  if (p.on == "lid" || front > -0.004 || begins(p.part, {"jaw", "brow", "nose", "crown", "beard", "cheek"})) return face(p, c, t, s, x / H, (p.y - hj[1]) / H, front / H, W.s, r);
  const Str& kind = t.options["skin"];
  const V3 w = s.wide(W.s);
  const double T = onTail(s, W.s), belly = 118 - 14 * T;
  const double arc = r * D * (w[0] + w[1]) * 0.5;
  const OfSkin e = skinOf(t, W.s, arc, W.round > 0 ? 0.4 : 0.9);
  const double v = W.s + e.dx, rr = r + e.dy / ((w[0] + w[1]) * 0.5 * D);
  p.set(c["coat"]).mix(c["shade"], 0.6 * smoothstep(70, 30, rr)).mix(c["light"], 0.6 * edge(rr, 84, 10)).mix(c["belly"], edge(rr, belly, 4));
  pattern(p, c, t, s, v, rr, e.id);
  if (kind == "smooth") {
    p.tone(1 - 0.22 * edge(tri(W.s / 0.046), 0.78, 0.12) * smoothstep(40, 62, r) * smoothstep(125, 100, r) * (1 - T));
    if (t.pattern == "dotted") { const Cell q = cells(W.s, arc, 7, 0.032, 11, 0.8); p.mix(c["dark"], 0.85 * edge(0.2 + 0.16 * q.id - q.d, 0, 0.05) * edge(rr, belly, 6)); }
  }
  if (rr > belly && kind != "smooth") {
    // the belly's tiles, row behind row
    const double a = W.s / 0.024, b = W.a / 0.024 + 0.5 * mod(floor(a), 2), g = min(min(fr(a), 1 - fr(a)), min(fr(b), 1 - fr(b))) * 2;
    scale(p, c, g, hash(floor(a) * 5 + floor(b) * 31), 0.26, 0.14);
    return;
  }
  if (kind == "beaded") {
    // here and there a yellow bead, and the loose skin of the neck lies in folds
    const double n = noise(W.s, arc, 3, 0.09, t.seed + 1), fold = tri(W.s / 0.036 + 0.35 * sin(r * D * 2.2) + 0.3 * n);
    if (e.id + 0.5 * n > 1.02) p.mix(c["second"], 0.75);
    p.mix(c["ink"], 0.6 * edge(fold, 0.86, 0.08) * smoothstep(s.neckEnd * 1.5, s.neckEnd * 0.9, W.s) * smoothstep(30, 60, r));
    p.mix(c["dark"], 0.35 * edge(noise(W.s, arc, 8, 0.13, t.seed + 6), 0.55, 0.05));
  }
  if (t.options["tail"] == "paddle") p.mix(c["second"], 0.75 * edge(13 - abs(r - 88), 0, 4) * T * smoothstep(s.long_, s.long_ - 0.12, W.s));
  finish(p, c, t, e, 0.52);
}

// ---- eyes, claws, spines and all the rest --------------------------------------------------------------------------------------------------------
Skin mixed(const Skin& a, const Skin& b, double v) { Skin o = a; for (size_t i = 0; i < o.size(); i++) o[i] = float(lerp(a[i], b[i], v)); return o; }
void put(Floats& all, int i, const Vec3& p) { all[i * 3] = float(p.x), all[i * 3 + 1] = float(p.y), all[i * 3 + 2] = float(p.z); }
/** A thin sheet with both its sides (`on` and `back` what they are): `n` along and `m` up it, `at(u, v)` a place, `thick` of it, `skin` by the same. */
void web(Kit& k, std::string_view on, std::string_view back, int n, int m, const Fn<Vec3(double u, double v)>& at, double thick, const Fn<Skin(double u, double v)>& skin) {
  const auto g = filled(m + 1, [&](int j) { return filled(n + 1, [&](int i) { return at(double(i) / n, double(j) / m); }); });
  const auto sk = filled(m + 1, [&](int j) { return filled(n + 1, [&](int i) { return skin(double(i) / n, double(j) / m); }); });
  for (const int side : {1, -1}) k.coat(side > 0 ? on : back, [&](Sink& sink) {
    Floats P((m + 1) * (n + 1) * 3), G(P.size());
    for (int j = 0; j <= m; j++) for (int i = 0; i <= n; i++) {
      const Vec3 a = g[j][min(n, i + 1)].clone().sub(g[j][max(0, i - 1)]), b = g[min(m, j + 1)][i].clone().sub(g[max(0, j - 1)][i]), N = Vec3().crossVectors(a, b).normalize().multiplyScalar(side);
      put(P, j * (n + 1) + i, g[j][i].clone().addScaledVector(N, thick * (j == m ? 0.12 : 0.5)));
      put(G, j * (n + 1) + i, N);
    }
    addGrid(sink, m + 1, n + 1, P, [&](int j, int i) -> const Skin& { return sk[j][i]; }, {.hint = &G});
  });
}
/** A frill on four ribs a side, leant back as it is modelled: it folds along the neck and opens to a wheel. */
void frill(Kit& k) {
  const Traits& t = k.traits;
  const double H = headOf(t), len = 0.24 * t.body["throat"] * H, c = cos(LEANT * D), n = sin(LEANT * D), n0 = 26;
  const V3 h = k.j("Head");
  const std::array<double, 8> all{RAYS[0], RAYS[1], RAYS[2], RAYS[3], 360 - RAYS[3], 360 - RAYS[2], 360 - RAYS[1], 360 - RAYS[0]};
  const Skin head = k.on("Head");
  const auto bone = [&](int i) { return k.on((i < 4 ? "Left" : "Right") + FRILL[i < 4 ? i : 7 - i]); };
  /** The first rib not before an angle, -1 for none. */
  const auto first = [&](double a) { for (int i = 0; i < 8; i++) if (all[i] >= a) return i; return -1; };
  const auto at = [&](double u, double v) {
    const double a = lerp(n0, 360 - n0, u);
    const int i = max(0, first(a));
    const double lo = all[(i ? i : 8) - 1], hi = all[i], m = i > 0 && a <= all[7] && a >= all[0] ? (a - lo) / (hi - lo) : 0, scallop = 1 - 0.17 * sin(PI * m) - (a < all[0] ? 0.5 * (1 - (a - n0) / (all[0] - n0)) : a > all[7] ? 0.5 * ((a - all[7]) / (360 - n0 - all[7])) : 0), l = len * v * scallop * (1 + 0.12 * cos((a - 180) * D));
    return Vec3(sin(a * D) * (0.054 * H + l * c), h[1] + cos(a * D) * (0.049 * H + l * c), h[2] - 0.012 * H - l * n - 0.004 * v * cos(m * TAU));
  };
  web(k, "frill", "frillBack", 72, 8, at, 0.005, [&](double u, double v) {
    const double a = lerp(n0, 360 - n0, u);
    int i = first(a);
    if (i < 0) i = 8;
    const Skin A = bone(std::clamp(i - 1, 0, 7)), B = bone(std::clamp(i, 0, 7));
    const double m = i > 0 && i < 8 ? (a - all[i - 1]) / (all[i] - all[i - 1]) : 0;
    return mixed(head, mixed(A, B, smoothstep(0, 1, m)), smoothstep(0, 0.22, v));
  });
  // the ribs stand out in it
  for (int i = 0; i < 8; i++) k.coat("frillBack", [&](Sink& sink) { sweep(sink, filled(9, [&](int j) { return at((all[i] - n0) / (360 - 2 * n0), j / 8.0); }), [](double f) { return 0.0052 * (1.1 - f * 0.7); }, bone(i), {.cols = 6, .caps = true}); });
}
/** Whatever stands up out of its back: a comb of long spines, a sail, rows of thorns. */
void comb(Kit& k) {
  const Traits& t = k.traits;
  const ReptileSkel& s = rep(k);
  const double H = headOf(t), Q = t.body["spines"];
  const auto h = k.local("Head", H);
  const Str& crest = t.options["crest"];
  if (crest == "comb") {
    // longest on the nape, then shorter and shorter far down the tail
    const double a = 0.004, b = s.tailAt + (s.long_ - s.tailAt) * 0.45;
    const int n = int(round((b - a) / 0.0205));
    k.coat("spine", [&](Sink& sink) { for (int i = 0; i < n; i++) { const double f = double(i) / (n - 1), v = lerp(a, b, f), high = 0.088 * Q * (0.42 + 0.58 * exp(-pow((f - 0.13) / 0.16, 2))) * (1 - 0.72 * f) * (0.88 + 0.24 * hash(i * 3.3)); const Upon q = skinAt(k, v, 0); blade(k, sink, q, 0.024, 0.0062, high, {.lean = 1.1, .sunk = 0.006}); } });
  }
  if (crest == "sail") {
    const bool newt = t.options["tail"] == "paddle";
    const auto piece = [&](double a, double b, const Fn<double(double f)>& high) {
      const int n = int(max(12.0, round((b - a) / 0.011)));
      const auto base = filled(n + 1, [&](int i) { return skinAt(k, lerp(a, b, double(i) / n), 0); });
      const auto sk = mapped(base, [&](const Upon& q) { return k.trunkAt(q.p); });
      const auto p = [&](double u) { const double f = u * n; const int i = min(n - 1, int(floor(f))); return Vec3(base[i].p.clone().lerp(base[i + 1].p, f - i).addScaledVector(base[i].n, -0.006)); };
      web(k, "sail", "sail", n, 5, [&](double u, double v) { const int i = int(round(u * n)); const double w = high(u) * (newt ? 0.72 + 0.28 * abs(sin((lerp(a, b, u) / 0.05) * PI)) : 0.9 + 0.1 * cos((lerp(a, b, u) / 0.032) * TAU)); return Vec3(p(u).addScaledVector(base[i].n, v * w * Q).addScaledVector(base[i].d, -v * w * 0.25 * Q)); }, 0.0055, [&](double u) { return sk[int(round(u * n))]; });
    };
    if (newt) { piece(0.01, s.tailAt - 0.02, [](double f) { return 0.076 * pow(sin(PI * min(1.0, f * 0.92 + 0.06)), 0.7); }); piece(s.tailAt, s.long_ - 0.01, [](double f) { return 0.036 * pow(sin(PI * min(1.0, f * 0.95 + 0.05)), 0.6); }); }
    else { piece(s.neckEnd * 0.55, s.tailAt - 0.02, [](double f) { return 0.082 * pow(sin(PI * min(1.0, f * 0.94 + 0.03)), 0.75); }); piece(s.tailAt + 0.02, s.tailAt + (s.long_ - s.tailAt) * 0.55, [](double f) { return 0.066 * pow(sin(PI * min(1.0, f * 0.95 + 0.03)), 0.7); }); }
  }
  if (crest == "saw") {
    const int n = int(round((s.tailAt + 0.1) / 0.0155));
    k.coat("spine", [&](Sink& sink) { for (int i = 0; i < n; i++) { const Upon q = skinAt(k, lerp(-0.002, s.tailAt + 0.1, double(i) / n), 0); blade(k, sink, q, 0.014, 0.004, 0.0165 * Q * (1 - 0.5 * (double(i) / n)), {.lean = 0.6, .sunk = 0.004}); } });
  }
  const auto thorn = [&](Sink& sink, const Upon& q, double len, double r, double back = 0.35, const Opt<Skin>& skin = {}) {
    const Vec3 w = q.n.clone().addScaledVector(q.d, -back).normalize(), a = q.p.clone().addScaledVector(q.n, -r * 0.6);
    static constexpr double THIN[] = {1.25, 0.72, 0.36, 0.06};
    sweep(sink, {a, a.clone().addScaledVector(w, len * 0.35 + r * 0.6), a.clone().addScaledVector(w, len * 0.75 + r * 0.6).addScaledVector(q.d, -len * 0.06), a.clone().addScaledVector(w, len + r * 0.6).addScaledVector(q.d, -len * 0.14)}, [&](double f) { return r * THIN[min(3, int(round(f * 3)))]; }, skin ? *skin : k.skinAt(q.p), {.cols = 6, .caps = true});
  };
  /** Out of the head from a place inside it. */
  const auto struck = [&](const Vec3& c, const Vec3& dir) { const Opt<Vec3> p = k.flesh.hit(c, dir); return p ? *p : c; };
  if (crest == "fringe") k.coat("spine", [&](Sink& sink) {
    // a bearded one: thorns along each side in two rows, in a ring round the back of the head, and under the chin
    for (const double g : {1.0, -1.0}) {
      const double a = s.neckEnd * 0.7, b = s.tailAt + 0.05;
      const int n = int(round((b - a) / 0.017));
      for (int i = 0; i < n; i++) {
        const double at = double(i) / n, v = lerp(a, b, at);
        thorn(sink, skinAt(k, v, g * (86 + 5 * (i % 2))), 0.027 * Q * (1 - 0.45 * at), 0.0052, 0.6);
        if (i % 2) thorn(sink, skinAt(k, v, g * 68), 0.0135 * Q, 0.0042, 0.6);
        if (i % 3 == 0) thorn(sink, skinAt(k, v, g * 30), 0.009 * Q, 0.004, 0.5);
      }
      for (int i = 0; i < 6; i++) { const double e = lerp(18, 118, i / 5.0); const Vec3 dir(sin(e * D) * g, cos(e * D), -0.25), c = v3(h(0, 0, -0.012)), p = struck(c, dir); thorn(sink, {p, dir.clone().normalize(), Vec3(0, 0, 1)}, 0.029 * Q * H, 0.0058 * H, 0.55, k.on("Head")); }
      if (t.options["throat"] == "beard") for (int row = 0; row < 3; row++) for (int i = 0; i < 6; i++) { const double e = 98 + i * 14 + row * 9, zz = 0.012 + row * 0.022; const Vec3 c = v3(h(0, -0.03, zz)), dir(sin(e * D) * g, cos(e * D), -0.1), p = struck(c, dir); thorn(sink, {p, dir.clone().normalize(), Vec3(0, 0, 1)}, 0.026 * t.body["throat"] * H * (1 - 0.15 * row), 0.0052 * H, 0.7, k.on("Throat")); }
    }
  });
  if (crest == "thorns") k.coat("spine", [&](Sink& sink) {
    const double b = s.long_ - 0.03;
    for (const V4& o : {V4{22, 0.03, 0.05, 0}, V4{50, 0.042, 0.052, 0.5}, V4{82, 0.036, 0.05, 0.1}, V4{104, 0.018, 0.046, 0.6}}) {
      const double r = o[0], len = o[1], step = o[2], off = o[3];
      for (double v = s.neckEnd * 0.9 + off * step; v < b; v += step) for (const double g : {1.0, -1.0}) {
        const double f = smoothstep(s.tailAt - 0.05, s.tailAt + 0.1, v);
        const V3 w = s.wide(v);
        const double e = clamp((w[0] + w[1]) / 0.18, 0.3, 1.1);
        if (r == 104 && f > 0.4) continue;
        thorn(sink, skinAt(k, v, g * r), len * Q * lerp(1, 0.75, f) * lerp(0.6, 1, e), 0.0125 * lerp(0.65, 1, e), 0.25);
      }
    }
    // the horns over its eyes, the thorns behind, those on the knob, and on the legs
    k.sides([&](int g, const Str& side) {
      const V3 E = EYE(t);
      const Skin hd = k.on("Head");
      sweep(sink, {v3(h((E[0] - 0.012) * g, E[1] + 0.012, E[2] - 0.004)), v3(h((E[0] - 0.002) * g, E[1] + 0.036, E[2] - 0.002)), v3(h((E[0] + 0.012) * g, E[1] + 0.062 * Q, E[2] + 0.006))}, [&](double f) { return 0.0135 * H * (1 - f * 0.93); }, hd, {.cols = 7, .caps = true});
      for (const V4& o : {V4{0.055, 0.02, 0.02, 0.026}, V4{0.064, -0.012, 0.006, 0.03}, V4{0.034, 0.044, 0.016, 0.02}, V4{0.03, 0.02, 0.135, 0.012}}) { const Vec3 c = v3(h(0, 0, o[2])), dir = v3(h(o[0] * g, o[1], o[2])).sub(c).normalize(), p = struck(c, dir); thorn(sink, {p, dir, Vec3(0, 0, 1)}, o[3] * Q * H, 0.0085 * H, 0.4, hd); }
      const Vec3 q = s.place(s.neckEnd * 0.62).p, kn(0.012 * g, q.y + s.wide(s.neckEnd * 0.62)[1] + 0.028, q.z), up = Vec3(0.55 * g, 0.85, -0.1).normalize();
      thorn(sink, {kn, up, Vec3(0, 0, 1)}, 0.042 * Q, 0.0125, 0.2, k.on("Neck1"));
      struct Bone { const char *from, *to; Doubles at; };
      for (const Bone& o : {Bone{"UpperArm", "Forearm", {0.35, 0.8}}, Bone{"Forearm", "Hand", {0.35}}, Bone{"Thigh", "Shin", {0.35, 0.8}}, Bone{"Shin", "Foot", {0.35}}}) for (const double f : o.at) { const Vec3 c = v3(k.j(side + o.from)).lerp(v3(k.j(side + o.to)), f), dir = Vec3(0.35 * g, 1, 0.1).normalize(), p = struck(c, dir); thorn(sink, {p, dir, Vec3(0, 0, 1)}, 0.026 * Q, 0.0085, 0.2, k.on(side + o.from)); }
    });
  });
}
void parts(Kit& k) {
  const Traits& t = k.traits;
  const ReptileSkel& s = rep(k);
  const double H = headOf(t), Q = t.body["spines"], W = t.body["throat"], R = eyeR(t) * H;
  const auto h = k.local("Head", H);
  const auto jw = opened(H, k);
  const auto P = skull(t);
  const auto z = zOf(t);
  const Feet feet = TOES(t);
  const V3 E = EYE(t);
  if (turret(t)) {
    // the eye looks out of a hole in a cone of skin that turns with it
    const double RR = 0.0315 * H * t.body["eyes"];
    const V3 dir = GAZE;
    k.eye({.at = h(E[0], E[1], E[2]), .r = RR * 0.72, .dir = dir, .iris = 0.72, .pupil = 0.52, .shape = "round", .lid = -24, .rim = 0.12, .glint = 0.3});
    k.sides([&](int g, const Str& side) {
      k.coat("turret", [&](Sink& sink) {
        const Vec3 c = v3(h(E[0] * g, E[1], E[2])), d = Vec3(dir[0] * g, dir[1], dir[2]).normalize(), x = Vec3(0, 1, 0).cross(d).normalize(), y = Vec3().crossVectors(d, x);
        const int rows = 14, cols = k.n(32);
        Floats N((rows + 1) * cols * 3), G(N.size());
        const Skin sk = k.on(side + "Eye");
        for (int i = 0; i <= rows; i++) for (int j = 0; j < cols; j++) {
          const double a = lerp(23, 118, max(0.0, double(i - 1) / (rows - 1))) * D, q = (double(j) / cols) * TAU, l = i == 0 ? 0.86 : 1 + 0.17 * exp(-pow((a / D - 34) / 17, 2));
          const Vec3 v = d.clone().multiplyScalar(cos(a) * l).addScaledVector(x, sin(a) * cos(q) * (i == 0 ? 0.92 : 1)).addScaledVector(y, sin(a) * sin(q) * (i == 0 ? 0.92 : 1));
          put(N, i * cols + j, c.clone().addScaledVector(v, RR));
          put(G, i * cols + j, v);
        }
        addGrid(sink, rows + 1, cols, N, [&](int, int) -> const Skin& { return sk; }, {.closed = true, .hint = &G});
      });
    });
  } else if (t.options["eyes"] == "bare") k.eye({.at = h(E[0], E[1], E[2]), .r = R, .dir = {1, 0.22, 0.5}, .iris = 1, .pupil = 0.42, .shape = "slit", .lid = -34, .rim = 0.16, .glint = 0.28});
  else k.eye({.at = h(E[0], E[1], E[2]), .r = R, .dir = {1, 0.12, 0.42}, .iris = 0.82, .pupil = 0.5, .shape = "round", .lid = lerp(22, 6, clamp((t.body["eyes"] - 1) / 0.4, 0, 1)), .slant = t.options["skin"] == "smooth" ? 0.0 : 7.0, .rim = 0.2});
  // places
  {
    const Prof& q = P.top.back();
    const Opt<Vec3> n = k.flesh.hit(h(0, q.y, q.z - 0.02), {0, -0.1, 1});
    k.anchor("nose", {.bone = "Head", .at = n ? *n : v3(h(0, q.y, q.z)), .up = {0, 0.3, 1}});
    k.anchor("mouth", {.bone = "Jaw", .at = jw(0, -0.026, z(0.14)), .r = wide(P.low, z(0.14)).w * H});
    const Str& cr = t.options["crown"];
    const bool casque = cr == "casque", lobe = cr == "lobe";
    const V3 b = h(0, 0, casque ? 0.084 : lobe ? 0.07 : 0.022);
    const Opt<Vec3> top = k.flesh.hit(b, {0, 1, 0});
    k.anchor("hat", {.bone = "Head", .at = top ? *top : v3(b), .up = {0, 1, casque ? 0.3 : lobe ? 0.25 : -0.1}, .r = (cr == "none" ? 0.064 : casque ? 0.046 : 0.052) * H * lerp(1, t.body["jaw"], 0.7)});
  }
  // the tongue, as it lies in the mouth: flat, forked, or a club on a spring
  {
    const Str& kind = t.options["tongue"];
    const double l0 = 0.035, l1 = z(0.135);
    const auto pt = [&](double f, double x = 0, double up = 0) { return v3(jw(x, -0.021 + up, lerp(l0, l1, f))); };
    const auto sk = [&](const Vec3& p) { const double v = (p.z - pt(0).z) / (pt(1).z - pt(0).z); return v < 0.75 ? mixed(k.on("Tongue"), k.on("TongueMid"), smoothstep(0.3, 0.7, v)) : mixed(k.on("TongueMid"), k.on("TongueTip"), smoothstep(0.82, 1, v)); };
    if (kind == "club") {
      sweep(k.sink("tongue"), filled(13, [&](int i) { return pt(i / 12.0); }), [&](double f) { return 0.0088 * H * lerp(1.1, 0.8, f); }, sk, {.cols = 8, .caps = true});
      k.bead("tongue", pt(1, 0, 0.0), {0.0135 * H, 0.0125 * H, 0.0155 * H}, k.on("TongueTip"), {.rows = 8, .cols = 12, .warp = [](Vec3& p) { if (p.z > 0.5) p.z = 0.5 + (0.5 - p.z) * 0.6; }});
    } else if (kind == "forked") {
      sweep(k.sink("tongue"), filled(11, [&](int i) { return pt(i / 10.0); }), [&](double f) { return Girth(0.0045 * H, 0.0105 * H * lerp(1, 0.62, f)); }, sk, {.cols = 8, .caps = true, .up = Vec3(0, 1, 0)});
      for (const int x : {1, -1}) k.spike("tongue", {pt(0.97, x * 0.003), pt(1.16, x * 0.0105, 0.001), pt(1.36, x * 0.021, 0.004)}, 0.0052 * H, k.on("TongueTip"), {.cols = 6, .steps = 5});
    } else sweep(k.sink("tongue"), filled(13, [&](int i) { return pt(i / 12.0 * 1.12); }), [&](double f) { return Girth(0.0058 * H * lerp(1, 0.7, f), 0.027 * H * t.body["jaw"] * sqrt(max(0.02, 1 - pow(f, 4))) * lerp(0.8, 1, f)); }, sk, {.cols = 10, .caps = true, .up = Vec3(0, 1, 0)});
  }
  const Str& foot = t.options["feet"];
  const double big = t.body["feet"];
  if (foot == "claws") { clawed(k, "arm", feet.arm, 0.015 * big, 0.005 * big); clawed(k, "leg", feet.leg, 0.017 * big, 0.0054 * big); }
  if (foot == "pincer") for (const bool arm : {true, false}) {
    const Str bone = arm ? "Paw" : "Toe";
    const List<Toe>& toes = arm ? feet.arm : feet.leg;
    for (size_t i = 0; i < toes.size(); i++) {
      const Toe& q = toes[i];
      const int n = (i == 0) == arm ? 3 : 2;
      const Vec3 a = v3(k.j("Left" + bone)), e = v3(toeLine(a.toArray(), q)[1]), d = e.clone().sub(a).setY(0).normalize(), x(d.z, 0, -d.x);
      for (int j = 0; j < n; j++) {
        const double off = j - (n - 1) / 2.0;
        const Vec3 c = e.clone().addScaledVector(x, off * q.r * 0.85).addScaledVector(d, q.r * 0.35 - abs(off) * q.r * 0.25);
        k.claws(bone, {{c.x, q.r * 0.8, c.z}}, 0.0145 * big, 0.0048 * big, {.drop = 0.5, .ahead = {d.x, 0.05, d.z}});
      }
    }
  }
  comb(k);
  if (t.options["throat"] == "dewlap") {
    // a fold of skin from the chin to the chest, with teeth along its front
    const double hz = k.j("Head")[2];
    List<Vec3> raw;
    for (const double v : {0.15, 0.125, 0.1, 0.075, 0.05}) raw.push_back(v3(jw(0, -0.036 - wide(P.low, z(v)).dn + 0.005, z(v))));
    for (const double f : {0.12, 0.35, 0.6, 0.86}) {
      const serpents::Place q = s.place(s.neckEnd * f);
      const Vec3 w = q.u.clone().negate();
      const Opt<Vec3> on = k.flesh.hit(q.p, w, 0.4, true);
      Vec3 p = on ? *on : q.p.clone().addScaledVector(w, 0.05);
      raw.push_back(p.addScaledVector(w, -0.007));
    }
    // (smoothed, so that it hangs from one sweep and not from a jaw and a neck)
    for (int n = 0; n < 2; n++) for (size_t i = 1; i < raw.size() - 1; i++) raw[i].multiplyScalar(0.5).addScaledVector(raw[i - 1], 0.25).addScaledVector(raw[i + 1], 0.25);
    const Curve way = curve(raw);
    const auto tp = [&](double u) { return way(clamp(u, 0, 1)); };
    const auto deep = [&](double u) { return 0.1 * W * H * pow(max(0.0, sin(PI * pow(clamp(u, 0, 1), 0.72))), 0.75); };
    const auto at = [&](double u, double v) { const double d = deep(u); return Vec3(tp(u).add(Vec3(0, -d * v, d * v * 0.25 * (1 - u) - 0.012 * v))); };
    const Skin jaw = k.on("Jaw"), throat = k.on("Throat");
    const auto root = [&](const Vec3& p) { const double j = smoothstep(0.015, 0.05, (p.z - hz) / H); return j >= 1 ? jaw : mixed(k.trunkAt(p), jaw, j); };
    web(k, "dewlap", "dewlap", 40, 10, at, 0.0065, [&](double u, double v) { return mixed(root(tp(u)), throat, pow(v, 0.8) * smoothstep(0, 0.1, u) * (1 - 0.75 * smoothstep(0.6, 1, u))); });
    if (Q > 0.2) for (int i = 0; i < 9; i++) {
      const double u = 0.045 + i * 0.05;
      const Vec3 q = at(u, 1), n = at(u + 0.03, 1).sub(at(u - 0.03, 1)).normalize();
      Vec3 d(0, n.z, -n.y);
      if (d.y > 0) d.negate();
      const double l = Q * (0.7 + 0.5 * sin(PI * (i + 1) / 10));
      k.coat("spine", [&](Sink& sink) { sweep(sink, {q.clone().addScaledVector(d, -0.006), q.clone().addScaledVector(d, 0.014 * l).add(Vec3(0, 0, 0.003)), q.clone().addScaledVector(d, 0.028 * l).add(Vec3(0, -0.003, 0))}, [](double f) { return Girth(0.0042 * (1 - f * 0.9), 0.0075 * (1 - f * 0.9)); }, mixed(root(tp(u)), throat, smoothstep(0, 0.12, u)), {.cols = 6, .caps = true}); });
    }
  }
  if (t.options["throat"] == "frill") frill(k);
  if (k.skel.has("Shed")) {
    const double e = s.tailAt + (s.long_ - s.tailAt) * SHED;
    const int n = 44;
    const auto at = [&](double f) { return s.place(lerp(e, s.long_, f)).p; };
    const Skin a = k.on("Shed"), b = k.on("ShedTip");
    k.coat("shed", [&](Sink& sink) { sweep(sink, filled(n + 1, [&](int i) { return at(double(i) / n); }), [&](double f) { const V3 w = s.wide(lerp(e, s.long_, f)); return Girth((w[1] + w[2]) * 0.46, w[0] * 0.92); }, [&](const Vec3& p) { return mixed(a, b, smoothstep(0.62, 0.92, clamp((at(0).z - p.z) / (at(0).z - at(1).z), 0, 1))); }, {.cols = 18, .caps = true, .up = Vec3(0, 1, 0)}); });
  }
  yields(k, {"spine", "sail"});
}

const Named<Gait>& GAITS_OWN() {
  static const Named<Gait> all{
    {"walk", {.time = 1.35, .stride = 2.2, .down = 0.66, .beats = {{"HL", 0}, {"FR", 0.06}, {"HR", 0.5}, {"FL", 0.56}}, .lift = {0.34, 0.3}, .flex = {20, 10}, .curl = 26, .tip = 6, .carry = 0.03, .bob = {.much = 0.03, .times = 2, .at = 0.15}, .sway = 0.05, .roll = 2, .bend = 0, .nod = {.much = 1, .times = 2, .at = 0.1}}},
    {"trot", {.time = 0.85, .stride = 2.7, .down = 0.54, .beats = {{"HL", 0}, {"FR", 0.03}, {"HR", 0.5}, {"FL", 0.53}}, .lift = {0.4, 0.34}, .flex = {24, 12}, .curl = 32, .tip = 7, .carry = 0.16, .bob = {.much = 0.05, .times = 2, .at = 0.3}, .sway = 0.03, .roll = 2, .bend = 0, .nod = {.much = 1.5, .times = 2, .at = 0.1}}},
    {"gallop", {.time = 0.56, .stride = 3.6, .down = 0.42, .beats = {{"HL", 0}, {"FR", 0.02}, {"HR", 0.5}, {"FL", 0.52}}, .lift = {0.46, 0.4}, .flex = {30, 14}, .curl = 38, .tip = 7, .carry = 0.1, .bob = {.much = 0.07, .times = 2, .at = 0.4}, .pitch = {.much = 0, .at = 0}, .arch = {.much = 0, .at = 0}, .sway = 0.04, .roll = 3, .bend = 0, .nod = {.much = 1.5, .times = 2, .at = 0.1}}},
    {"canter", {.time = 0.6, .stride = 3.4, .down = 0.32, .beats = {{"HL", 0}, {"HR", 0.06}, {"FL", 0.46}, {"FR", 0.53}}, .lift = {0.6, 0.5}, .ahead = {0.05, 0.15}, .flex = {30, 14}, .curl = 40, .tip = 8, .carry = 0.2, .bob = {.much = 0.18, .times = 1, .at = 0.36}, .pitch = {.much = 7, .at = 0.16}, .arch = {.much = 20, .at = 0.92}, .roll = 1, .bend = 0, .nod = {.much = 3, .times = 1, .at = 0.6}}},
    {"slink", {.time = 0.9, .stride = 2.3, .down = 0.56, .beats = {{"HL", 0}, {"FR", 0.06}, {"HR", 0.5}, {"FL", 0.56}}, .lift = {0.24, 0.2}, .flex = {18, 10}, .curl = 20, .tip = 6, .carry = -0.14, .bob = {.much = 0.01, .times = 2, .at = 0.15}, .sway = 0.05, .roll = 2, .bend = 0, .nod = {.much = 0, .times = 2, .at = 0}}},
    {"stalk", {.time = 2.4, .stride = 1.5, .down = 0.75, .beats = {{"HL", 0}, {"FR", 0.12}, {"HR", 0.5}, {"FL", 0.62}}, .lift = {0.24, 0.2}, .flex = {14, 8}, .curl = 16, .tip = 5, .carry = -0.16, .bob = {.much = 0, .times = 2, .at = 0}, .sway = 0.05, .roll = 2, .bend = 0, .nod = {.much = 0, .times = 2, .at = 0}}},
  };
  return all;
}
/** The same gaits for a breed with other legs: `time` as many times as long, `stride` as many times as far ([time, stride]); a small animal takes many steps, and on the shortest legs they would be a blur. */
Named<Gait> paced(const Named<V2>& q) {
  Named<Gait> out;
  for (const auto& [name, by] : q) { const Gait& g = GAITS_OWN().at(name); out.push_back({name, {.time = g.time * by[0], .stride = g.stride * by[1]}}); }
  return out;
}
// ---- what only a lizard moves: tongue, throat, frill, eyes that go each its own way -----------------------------------------------------------------
struct Say {
  /** The tongue out by so many times its own length, and turned at its root: to its left, up; `curl` bends it up along its length, `big` makes all of it bigger. */
  double tongue = 0, left = 0, lift = 0, curl = 0, big = 1;
  /** The throat: 1 as it hangs, more when it is shown. */
  double throat = 1;
  /** The frill, 0 laid back to 1 open. */
  double frill = 0;
  /** Each eye by itself, [to the front, up], degrees; nothing: they wander. */
  struct Eyes { V2 L{}, R{}; };
  Opt<Eyes> eyes;
  /** The tail left behind, 0 to 1; how much of the new one has grown; how it wriggles, degrees. */
  double shed = 0, grown = 1, wriggle = 0;
  /** Nothing to lie on: water, or a wall. */
  bool wet = false;
};
/** (what is said beside a pose, while one clip fills it: `after`, which ends every one of them, has the last look and lets go of it) */
struct Said { const APose* of = nullptr; Say say; };
Said& said() { static thread_local PerThread<Said> s; return s(); }
Say& say(const APose& p) { Said& s = said(); if (s.of != &p) s = {&p, {}}; return s.say; }
/** From one place to the next in a jerk, and there it stays: `n` looks in a round. */
double dart(double u, int n, double seed, double quick = 0.12) {
  const double q = (u - floor(u)) * n;
  const int i = int(floor(q));
  const auto at = [&](int j) { return hash(((j + n) % n) * 7.31 + seed) * 2 - 1; };
  return lerp(at(i - 1), at(i), smoothstep(0, quick * n * 0.5, q - i));
}
using A = ClipContext;
/** A tail that is curled up keeps its curl, whatever a straight one would do, and is held up where the belly lies on the ground. */
void before(APose& p, double, double, const A&) {
  say(p).wet = p.through;
  if (!rep(p.skel).note("curled")) return;
  const List<Str>& tail = p.skel.roles.tail;
  for (const Str& b : tail) if (Quat* q = p.turns.get(b)) *q = Quat().slerp(*q, 0.3);
  if (p.lie > 0 && !p.through) for (int i = 0; i < 3; i++) p.turn(tail[i], 27 * p.lie * (abs(p.roll) > 90 ? -1 : 1));
}
void after(APose& p, double, double u, const A& a) {
  const ReptileSkel& s = rep(p.skel);
  const Say w = say(p);
  said() = {};
  const double H = s.note("H");
  const Str& hung = a.options["throat"];
  // the tongue
  {
    const double o = 1 + w.tongue;
    p.scales.set("Tongue", {1, w.big, w.big * o});
    p.scales.set("TongueTip", {1, 1, 1 / o});
    p.turn("Tongue", -w.lift, w.left, 0).turn("TongueMid", -w.curl * 0.55, 0, 0).turn("TongueTip", -w.curl * 0.45, 0, 0);
  }
  // the frill
  if (hung == "frill") for (int i = 0; i < 4; i++) {
    static constexpr double LAID[] = {-29, -27, -23, -14};
    const double r = RAYS[i], deg = lerp(LAID[i], 47, w.frill) * D;
    for (const int g : {1, -1}) p.turns.set((g > 0 ? "Left" : "Right") + FRILL[i], Quat().setFromAxisAngle(Vec3(cos(r * D), -sin(r * D) * g, 0), deg));
  }
  // the throat: no lower than the ground
  if (hung == "dewlap" || hung == "beard" || w.throat != 1) {
    double y = w.throat;
    if (hung == "dewlap" && !w.wet) {
      const Reached at = reach(p, a.L, listOf<Str>("Loin", "Hips", "Fore", "Chest", p.skel.roles.neck, "Head")).at("Head");
      const double low = p.lie > 0 ? lerp(0, at.p.y - 0.1 * H, p.lie) : 0, room = at.p.y - 0.062 * H - 0.012 - low;
      y = clamp(y, 0.05, max(0.1, room / (0.115 * a.body["throat"] * H)));
    }
    p.scales.set("Throat", hung == "dewlap" ? V3{1, y, lerp(1, y, 0.3)} : V3{lerp(1, y, 0.6), y, lerp(1, y, 0.4)});
  }
  // the eyes
  if (a.options["eyes"] == "turret") for (const int g : {1, -1}) {
    const Str side = g > 0 ? "Left" : "Right";
    const V2 e = w.eyes ? (g > 0 ? w.eyes->L : w.eyes->R) : V2{6 + 34 * dart(u + (g > 0 ? 0 : 0.37), 5, g > 0 ? 3 : 11), 26 * dart(u + (g > 0 ? 0.1 : 0.52), 5, g > 0 ? 5 : 17)};
    p.turns.set(side + "Eye", Quat());
    p.turns.remove(side + "Lid");
    // (to the front is to the right for the left eye)
    p.turn(side + "Eye", -e[1] * 0.45, -e[0] * g, e[1] * g);
    p.turn(side + "Lid", -e[1] * 0.45, -e[0] * g, e[1] * g);
  }
  if (a.options["eyes"] == "bare") p.shut = 0;
  // the tail it can do without
  if (p.skel.has("Shed")) {
    const double k = w.shed;
    p.scales.set("Shed", k > 0 ? V3{k * 0.92, k * 0.92, k * 0.8} : V3{1e-4, 1e-4, 1e-4});
    if (k > 0) p.turn("Shed", 0, w.wriggle, 0).turn("ShedTip", 0, (w.wriggle > 60 ? 80 - w.wriggle : -w.wriggle) * 1.5, 0);
    if (w.grown < 1) { const List<Str>& tail = p.skel.roles.tail; const size_t i = size_t(brk(p.skel)); const double g = max(0.02, w.grown); if (i < tail.size()) p.scales.set(tail[i], {g, g, g}); }
  }
}
OwnClips dress(const OwnClips& all) { return dressed(all, after, before); }

/** Flat on something upright: the legs go with the body and the feet reach along it, diagonal ones together. */
void climb(APose& p, double u, const A& a) {
  const ReptileSkel& s = rep(p.skel);
  Winding w = s.winds.walk;
  const double long_ = s.note("curled") ? 0.42 : (s.long_ - s.tailAt);
  p.through = true;
  p.up += 86;
  p.y += (long_ + 0.36) / a.L + 0.04 * wave(u * 2);
  w.girdle = w.girdle * 0.9, w.tail = orElse(w.tail, 20) * 0.8;
  wind(p, u, w);
  p.neck({.up = 6}).head({.up = 8});
  struct Step { const char* id; double o; };
  for (const Step& f : {Step{"HL", 0}, Step{"FR", 0.04}, Step{"HR", 0.5}, Step{"FL", 0.54}}) {
    const LegDef* l = nullptr;
    for (const LegDef& e : p.skel.legs) if (e.id == f.id) l = &e;
    const Vec3 b = p.skel.where(l->toe);
    const double q = fr(u + f.o), step = q < 0.62 ? 0.5 - q / 0.62 : smoothstep(0.62, 1, q) - 0.5, off = q < 0.62 ? 0 : sin(PI * (q - 0.62) / 0.38);
    place(p, a, f.id, {abs(b.x) * (1 + 0.1 * off), b.y + 0.24 * a.L * off, b.z + 0.62 * a.L * step}, 1, {.flat = 0});
  }
}
OwnClips own() {
  return {
    {"Call", clip("Hiss", "voice", 2.2, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const double k = hold(t, 0.1, 0.5, 1.6, 2.1), g = hold(t, 0.45, 0.6, 1.5, 1.75);
      p.y += 0.16 * k;
      p.up += 4 * k;
      p.spine({.arch = 6 * k});
      p.neck({.up = 10 * k}).head({.up = 6 * k, .tilt = 4 * k});
      p.jaw(24 * g + 1.2 * g * sin(t * 70));
      p.breathe(t * 0.9, 1 + 1.4 * k);
      say(p).throat = 1 + 0.35 * k;
      say(p).frill = 0.55 * k;
      say(p).tongue = 0.1 * g;
      p.tail({.wave = 5 * k, .at = t * 0.8, .turns = 0.6});
    }, {.marks = {{"call", 0.55}}})},
    {"Eat", clip("Snap something up and chew", "eat", 3.4, true, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const double down = 1 - ramp(t, 0.95, 1.4) + ramp(t, 2.8, 3.35), chew = hold(t, 1.2, 1.35, 2.5, 2.7), up = hold(t, 1, 1.5, 2.6, 3.1);
      if (down > 0) p.muzzle = {.k = min(1.0, down), .y = 0.03, .pitch = -orElse(a.manner.graze, 26)};
      p.neck({.up = 9 * up}).head({.up = 9 * up, .tilt = 9 * hold(t, 0.2, 0.4, 0.8, 1) + 5 * chew * wave(t * 1.4)});
      p.jaw(20 * hold(t, 0.35, 0.52, 0.6, 0.72) + 9 * chew * (0.5 + 0.5 * wave(t * 3.2)));
      say(p).tongue = 0.55 * hold(t, 0.42, 0.54, 0.58, 0.68);
      p.blink(0.8 * hold(t, 2.4, 2.5, 2.7, 2.9));
      p.tail({.wave = 3, .at = t / 3.4 * 2, .turns = 0.6});
    }, {.marks = {{"bite", 0.64}, {"swallow", 2.5}}})},
    {"TongueFlick", clip("Taste the air", "tricks", 3, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      const auto f = [&](double at) { return hold(t, at, at + 0.08, at + 0.34, at + 0.44); };
      const double k = f(0.5) + f(1.05) + f(2.1);
      p.neck({.up = 5, .left = 12 * wave(u)}).head({.up = -2 + 3 * k, .left = 9 * wave(u - 0.03)});
      p.jaw(11 * k);
      Say& s = say(p);
      s.tongue = 0.95 * k, s.lift = k * (-7 + 9 * wave(t * 5.5)), s.left = 6 * k * wave(t * 2.3);
      p.breathe(u * 2);
      bow(p, 6 * wave(u + 0.1), 16 * wave(u - 0.1));
      p.blink(blinks(t, 1.7, 2.8));
    })},
    {"PushUps", clip("Push-ups", "tricks", 2.8, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      const double q = hold(t, 0, 0.25, 2.3, 2.8), k = q * (0.5 - 0.5 * cos(TAU * t * 1.4286));
      p.up += -4 * q + 15 * k;
      p.y += -0.14 * q + 0.24 * k;
      p.shift("F", {.out = 0.14 * (1 - k) * q});
      p.neck({.up = 5 * k}).level(0.7);
      p.head({.tilt = 4 * wave(u)});
      say(p).throat = 1 + 0.25 * k;
      p.tail({.up = -3 * k, .wave = 3, .at = u * 2});
      p.blink(0.35 * q);
    })},
    {"Headbob", clip("Nod to a rival", "tricks", 3, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      const double k = hold(t, 0.1, 0.5, 2.3, 2.8), b = hold(t, 0.5, 0.7, 2, 2.3) * wave((t - 0.5) * 2.4) * (1 - 0.35 * smoothstep(1.2, 2.2, t));
      p.y += 0.14 * k + 0.05 * b;
      p.up += 5 * k + 3 * b;
      p.spine({.arch = 7 * k});
      p.neck({.up = 7 * k + 11 * b}).head({.up = -3 * k + 9 * b});
      say(p).throat = 1 + 0.4 * k, say(p).frill = 0.35 * k;
      p.breathe(u * 2);
      bow(p, 10 * k, 30 * k);
      p.blink(0.25 * k);
    })},
    {"Bask", clip("Bask", "tricks", 8, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      flop(p, a, 1, 0);
      p.neck({.up = 12}).head({.up = 9, .left = 7 * wave(u)});
      p.breathe(u * 2, 1.5);
      bow(p, 12, 44 + 5 * wave(u));
      p.shift("HR", {.out = 0.1, .ahead = -0.5}).shift("FL", {.out = 0.12});
      // one hand off the hot stone, and then the other
      for (const bool left : {true, false}) {
        const double at = left ? 1.4 : 4.6, k = hold(t, at, at + 0.4, at + 1.6, at + 2);
        p.shift(left ? "FL" : "FR", {.out = 0.12 * k, .up = 0.42 * k});
        p.leg(left ? "FL" : "FR", {.flat = 1 - 0.8 * k, .curl = -16 * k});
      }
      p.blink(0.35 + 0.65 * hold(t, 2.6, 3.2, 4.2, 4.5) + 0.3 * wave(u * 3) * 0.3);
    })},
    {"Dig", clip("Dig", "tricks", 1.2, true, [](APose& p, double, double u, const A& a) {
      ease(p, a);
      p.up += -8;
      p.y += 0.02;
      p.neck({.up = -4 + 2 * wave(u * 2), .left = 8 * wave(u)}).head({.up = -9, .left = 6 * wave(u + 0.1)});
      p.turn("Chest", 0, 7 * wave(u), 5 * wave(u)).turn("Fore", 0, 5 * wave(u));
      for (const bool left : {true, false}) {
        const double q = fr(u + (left ? 0 : 0.5)), pull = smoothstep(0, 0.55, q) * (1 - smoothstep(0.62, 1, q)), up = q > 0.55 ? sin(PI * (q - 0.55) / 0.45) : 0;
        p.shift(left ? "FL" : "FR", {.out = -0.16 + 0.1 * pull, .up = 0.34 * up, .ahead = 0.42 - 0.85 * pull});
        p.leg(left ? "FL" : "FR", {.tip = 12 * pull, .curl = 40 * up});
      }
      p.shift("H", {.out = 0.06, .ahead = 0.06});
      p.tail({.up = 3, .wave = 8, .at = u, .turns = 0.6});
      p.blink(0.45);
    })},
    {"ClimbWall", clip("Climb a wall", "move", 1.3, true, [](APose& p, double, double u, const A& a) {
      ease(p, a);
      climb(p, u, a);
    })},
    {"DropTail", clip("Leave its tail behind", "tricks", 5.2, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const double w = hold(t, 0.1, 0.4, 0.75, 0.95), off = t > 0.82 && t < 4.1 ? 1 : 0, look = hold(t, 1, 1.35, 3.2, 3.7);
      Say& s = say(p);
      p.z += -0.1 * w;
      p.x += 0.012 * w * wave(t * 13);
      p.turn("Hips", 0, 6 * w * wave(t * 6.5));
      p.tail({.sweep = 22 * w * wave(t * 6.5)});
      bow(p, 26 * look, 0);
      p.neck({.up = 9 * look, .left = 34 * look}).head({.up = -3 * look, .left = 26 * look, .tilt = 9 * hold(t, 1.8, 2, 2.7, 3)});
      p.jaw(9 * hold(t, 1, 1.15, 1.4, 1.7));
      s.shed = off * (1 - smoothstep(3.6, 4.1, t));
      // (it lies across its way, or nobody would see that it is off)
      s.wriggle = 34 * wave(t * 3.1) * exp(-0.7 * max(0.0, t - 0.82)) + 80 * smoothstep(0.82, 1.15, t);
      s.grown = t < 0.82 ? 1 : keys(t, {{0.82, 0.02}, {3.85, 0.02}, {4.55, 1.12}, {4.8, 0.96}, {5.1, 1}});
      p.tail({.wave = 9 * hold(t, 4.2, 4.6, 4.8, 5.2), .at = t * 2, .turns = 0.6});
      p.blink(hold(t, 2, 2.05, 2.15, 2.25));
    }, {.marks = {{"drop", 0.82}, {"grow", 3.7}}})},
  };
}
/** Up and away on its hind legs, the arms hanging, the tail held out behind to weigh against it. */
AnimalClip twoLegs(const Str& label, const Fn<void(APose& p, double u, const A& a)>& more) {
  return clip(label, "move", "gallop", true, [more](APose& p, double, double u, const A& a) {
    ease(p, a, 1);
    stride(p, a.gaits["gallop"], u, {.much = 0.94});
    const double s = wave(u);
    const Winding& w = rep(p.skel).winds.run;
    rear(p, a, 44);
    p.y += 0.12;
    wind(p, u, {.girdle = 10, .mid = 4, .tail = orElse(w.tail, 40) * 0.6, .turns = 0.6, .head = 0});
    p.tail({.up = 34, .curl = 12});
    p.neck({.up = -10}).level(0.92);
    p.shift("H", {.out = 0.12});
    for (const int g : {1, -1}) p.leg(g > 0 ? "FL" : "FR", {.splay = 10, .free = 1, .joints = {-34 + 16 * s * g, 26 - 12 * s * g, 20, -20}});
    p.jaw(11);
    more(p, u, a);
  });
}
OwnClips basilisk() {
  return dress({{"RunOnTwo", twoLegs("Run over the water", [](APose& p, double u) { p.y += 0.05 * abs(wave(u)); p.leg("H", {.curl = 20}); })}});
}
OwnClips chameleon() {
  return dress({
    // two steps forward and one back, like a leaf the wind has got hold of
    {"Walk", clip("Walk like a leaf", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      ease(p, a);
      const double v = u - 0.032 * sin(TAU * u * 6);
      stride(p, a.gaits["walk"], v);
      p.z += 0.055 * sin(TAU * u * 6);
      p.up += 1.6 * sin(TAU * u * 6 + 1);
      wind(p, v, rep(p.skel).winds.walk);
      p.level(0.8);
    })},
    {"TongueShot", clip("Shoot out its tongue", "tricks", 3.6, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const double aim = hold(t, 0.1, 0.9, 1.5, 2.1), out = keys(t, {{1.28, 0}, {1.4, 1}, {1.47, 0.97}, {1.85, 0}}), chew = hold(t, 1.95, 2.1, 3, 3.3);
      Say& s = say(p);
      p.z += -0.22 * aim + 0.3 * hold(t, 1.2, 1.32, 1.45, 1.9);
      p.up += -3 * aim;
      p.neck({.up = 5 * aim - 3 * out}).head({.up = 2 * aim + 5 * chew * wave(t * 0.8)});
      p.jaw(13 * hold(t, 0.8, 1.2, 1.24, 1.3) + 25 * hold(t, 1.2, 1.32, 1.8, 1.96) + 9 * chew * (0.5 + 0.5 * wave(t * 2.6)));
      s.tongue = 0.35 * hold(t, 0.9, 1.22, 1.26, 1.36) + 8.4 * out;
      s.lift = 13 * out;
      const double k = hold(t, 0.3, 0.6, 1.9, 2.3);
      const auto roam = [&](double g) { return V2{lerp(6 + 30 * dart(t / 3.6 + g, 5, 3), 44, k), lerp(20 * dart(t / 3.6 + g, 5, 5), -4, k)}; };
      s.eyes = Say::Eyes{roam(0), roam(0.4)};
      p.blink(0.7 * hold(t, 1.3, 1.36, 1.45, 1.6) + 0.5 * chew);
    }, {.marks = {{"shoot", 1.3}, {"hit", 1.4}}})},
    {"LookTwoWays", clip("Look two ways at once", "tricks", 6, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      const V2 L{keys(t, {{0, 0}, {0.4, 42}, {1.4, 42}, {1.6, -30}, {2.9, -30}, {3.1, 10}, {4.4, 38}, {5.4, 38}, {5.8, 0}}), keys(t, {{0, 0}, {0.4, 22}, {1.4, 22}, {1.6, 5}, {2.9, 5}, {3.1, -24}, {4.4, 0}, {5.8, 0}})}, R{keys(t, {{0, 0}, {0.7, -34}, {1.9, -34}, {2.1, 40}, {3.4, 40}, {3.6, -10}, {4.4, 38}, {5.4, 38}, {5.8, 0}}), keys(t, {{0, 0}, {0.7, 26}, {1.9, 26}, {2.1, -16}, {3.4, -16}, {3.6, 24}, {4.4, 0}, {5.8, 0}})};
      say(p).eyes = Say::Eyes{L, R};
      p.breathe(u * 2);
      p.head({.tilt = 7 * hold(t, 4.3, 4.6, 5.2, 5.6)});
      p.roll += 1.5 * wave(u);
    })},
    {"Sway", clip("Be a leaf", "tricks", 3, true, [](APose& p, double, double u, const A& a) {
      ease(p, a);
      const double s = wave(u) + 0.3 * wave(u * 3 + 0.2);
      p.x += 0.16 * s;
      p.roll -= 9 * s;
      p.z += 0.05 * wave(u * 2);
      p.neck({.tilt = 5 * s}).head({.tilt = 5 * s});
      p.leg("FR", {.up = 0.5 + 0.05 * s, .ahead = 0.42 + 0.08 * wave(u * 2), .flat = 0.3, .curl = 20});
      p.y += 0.06;
      p.blink(0.3);
    })},
    {"ShowColours", clip("Show its colours", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      const double k = hold(t, 0.2, 0.9, 3.1, 3.8);
      p.y += 0.2 * k;
      p.roll += 10 * k;
      const double n = 1 - 0.08 * k, d = 1 + 0.1 * k;
      p.scales.set("Body", {n, d, 1}).set("Loin", {1 / n, 1 / d, 1}).set("Fore", {n, d, 1}).set("Chest", {1 / n, 1 / d, 1});
      bow(p, 22 * k, 0);
      p.neck({.up = 6 * k, .left = 10 * k}).head({.up = 4 * k + 3 * k * wave(u * 6), .left = 8 * k});
      say(p).throat = 1 + 0.9 * k;
      p.jaw(10 * k);
      p.breathe(u * 3);
    })},
    {"Canter", std::nullopt}, {"Jump", std::nullopt},
  });
}
OwnClips gecko() {
  return dress({
    {"Call", clip("Say its own name", "voice", 1.9, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const auto b = [&](double at) { return hold(t, at, at + 0.06, at + 0.14, at + 0.24); };
      const double n = b(0.25) + b(0.62) * 1.2 + b(1.1) + b(1.45) * 0.8, k = hold(t, 0.05, 0.25, 1.5, 1.85);
      p.neck({.up = 12 * k + 3 * n}).head({.up = 9 * k + 5 * n});
      p.y += 0.12 * k;
      p.jaw(18 * n);
      say(p).throat = 1 + 0.5 * n;
      p.tail({.wave = 7 * k, .at = t * 1.2});
    }, {.marks = {{"call", 0.3}}})},
    {"LickEye", clip("Lick its eye clean", "tricks", 2.4, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const double k = hold(t, 0.3, 0.62, 1.5, 1.85), sw = hold(t, 0.5, 0.7, 1.4, 1.6) * wave(t * 1.9);
      Say& s = say(p);
      p.neck({.up = 6 * k}).head({.up = 5 * k, .left = 6 * k, .tilt = -9 * k});
      p.jaw(17 * k);
      s.big = 1 + 1.25 * k, s.left = 46 * k, s.lift = 4 * k, s.curl = (128 + 16 * sw) * k;
    }, {.marks = {{"lick", 0.8}}})},
  });
}
OwnClips frilled() {
  return dress({
    {"OpenFrill", clip("Open its frill", "tricks", 3, false, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      const double k = keys(t, {{0.3, 0}, {0.52, 1.1}, {0.7, 0.97}, {0.85, 1}, {2.3, 1}, {2.85, 0}});
      Say& s = say(p);
      p.up += 13 * k;
      p.y += 0.12 * k;
      p.z += 0.1 * k;
      p.neck({.up = 6 * k, .left = 7 * k * wave(t * 0.7)}).head({.up = 3 * k});
      p.jaw(44 * k);
      s.frill = k + 0.025 * wave(t * 6) * k;
      s.tongue = 0.12 * k;
      p.breathe(u * 2, 1.4);
      p.tail({.wave = 10 * k, .at = t * 0.9, .turns = 0.6});
    }, {.marks = {{"open", 0.5}}})},
    {"Threaten", clip("Threaten with its frill", "fight", 2.8, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      p.up += 12;
      p.y += 0.14;
      p.neck({.up = 6, .left = 6 * wave(u)}).head({.up = 3, .left = 4 * wave(u + 0.05), .tilt = 5 * wave(u + 0.2)});
      p.jaw(42 + 3 * wave(t * 5));
      say(p).frill = 1 + 0.03 * wave(t * 5);
      bow(p, 8 * wave(u + 0.2), 36 * wave(u));
      p.breathe(u * 3, 1.6);
    })},
    {"RunOnTwo", twoLegs("Run away on two legs", [](APose& p, double u) { say(p).frill = 0.12 + 0.04 * wave(u * 2); })},
  });
}
OwnClips bearded() {
  return dress({
    {"ArmWave", clip("Wave with one hand", "tricks", 3.2, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      const double k = hold(t, 0.15, 0.6, 2.5, 3), g = TAU * t * 1.05;
      p.x -= 0.1 * k;
      p.roll -= 3 * k;
      p.y += 0.06 * k;
      p.shift("FL", {.out = 0.1 * k, .up = k * (0.95 + 0.32 * sin(g)), .ahead = k * (0.5 + 0.28 * cos(g))});
      p.leg("FL", {.flat = 1 - 0.9 * k, .curl = -10 * k + 24 * k * sin(g + 1)});
      p.neck({.up = 5 * k, .left = 10 * k}).head({.left = 8 * k, .tilt = 8 * k});
      p.breathe(u * 2);
      p.blink(blinks(t, 1.2, 2.8));
      p.tail({.wave = 3, .at = u});
    })},
    {"PuffBeard", clip("Puff out its beard", "feel", 3.2, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      const double k = hold(t, 0.2, 0.7, 2.4, 3);
      p.y += 0.12 * k;
      p.up += 7 * k;
      p.neck({.up = 7 * k}).head({.up = 9 * k + 5 * k * wave(t * 1.6)});
      p.jaw(26 * hold(t, 0.5, 0.8, 2, 2.5));
      say(p).throat = 1 + 0.5 * k;
      p.breathe(u * 2, 1.6);
      p.tail({.up = 6 * k, .curl = 16 * k});
    })},
  });
}
OwnClips komodo() {
  return dress({
    {"TailLash", clip("Lash out with its tail", "fight", 1.4, false, [](APose& p, double t, double, const A& a) {
      ease(p, a);
      const double w = hold(t, 0, 0.38, 0.42, 0.6), s = hold(t, 0.42, 0.62, 0.74, 1.3), bend = keys(t, {{0, 0}, {0.4, 1}, {0.66, -1.15}, {0.8, -0.95}, {1.3, 0}}), late = keys(t, {{0.06, 0}, {0.48, 1}, {0.74, -1.2}, {0.9, -0.9}, {1.35, 0}});
      const List<Str>& tail = p.skel.roles.tail;
      p.y += 0.1 * (w + s);
      bow(p, 24 * w - 28 * s, 0);
      for (size_t i = 0; i < tail.size(); i++) p.turn(tail[i], 0, -(double(i) / double(tail.size()) < 0.4 ? bend : late) * 11);
      p.neck({.left = 16 * w - 16 * s}).head({.left = 10 * w - 12 * s});
      p.jaw(15 * s);
    }, {.marks = {{"hit", 0.64}}})},
    // it goes with its head from side to side and its tongue out and in
    {"Prowl", clip("Follow its tongue", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      ease(p, a, 0.4);
      stride(p, a.gaits["walk"], u);
      wind(p, u, rep(p.skel).winds.walk);
      p.neck({.up = -9}).head({.up = 3});
      p.level(0.5);
      const double k = hold(fr(u * 2), 0.1, 0.2, 0.5, 0.62);
      p.jaw(10 * k);
      say(p).tongue = 1.05 * k, say(p).lift = k * (9 * wave(u * 12) - 7);
    })},
  });
}
OwnClips skink() {
  return dress({
    {"ShowTongue", clip("Put out its tongue", "tricks", 2.8, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      const double k = keys(t, {{0.3, 0}, {0.55, 1.08}, {0.8, 1}, {1.9, 1}, {2.3, 0}});
      p.up += 6 * k;
      p.y += 0.08 * k;
      p.neck({.up = 8 * k}).head({.up = 5 * k, .tilt = 7 * wave(u) * k});
      p.jaw(40 * k);
      Say& s = say(p);
      s.tongue = 1.05 * k, s.lift = 7 * k, s.curl = -26 * k + 12 * k * wave(t * 2.2);
      p.breathe(u * 2, 1.8);
      p.blink(0.2 * k);
    })},
    {"Canter", std::nullopt},
  });
}
OwnClips devil() {
  return dress({
    // it rocks to and fro before every step
    {"Walk", clip("Walk with a stutter", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      ease(p, a);
      const double v = u - 0.03 * sin(TAU * u * 4);
      stride(p, a.gaits["walk"], v);
      p.z += 0.05 * sin(TAU * u * 4);
      wind(p, v, rep(p.skel).winds.walk);
      p.tail({.up = 12, .curl = 16});
      p.level(0.6);
    })},
    {"FalseHead", clip("Offer its false head", "tricks", 3.4, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      const double k = hold(t, 0.2, 0.7, 2.6, 3.2);
      p.y -= 0.12 * k;
      p.up -= 5 * k;
      p.neck({.up = -30 * k}).head({.up = -34 * k, .left = 4 * wave(u * 2) * k});
      p.spine({.arch = 12 * k});
      p.shift("F", {.out = 0.14 * k});
      p.blink(k);
      p.breathe(u * 3, 1.2);
      p.tail({.up = 8 * k, .curl = 24 * k});
    })},
    {"Canter", std::nullopt}, {"Jump", std::nullopt},
  });
}
OwnClips newt() {
  return dress({
    // tail bent up and over, chin up: look what colour I am underneath
    {"ShowBelly", clip("Show its belly", "feel", 3.6, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      const double k = hold(t, 0.2, 0.9, 2.8, 3.4);
      p.y += 0.06 * k;
      p.spine({.arch = -26 * k});
      p.neck({.up = 30 * k}).head({.up = 26 * k});
      p.tail({.up = 26 * k, .curl = 95 * k, .sweep = 14 * k * wave(u)});
      p.shift("*", {.out = 0.1 * k});
      p.blink(0.9 * k);
      p.breathe(u * 3);
    })},
    {"FanTail", clip("Fan with its tail", "tricks", 2, true, [](APose& p, double t, double u, const A& a) {
      ease(p, a);
      bow(p, 14, 70);
      p.tail({.sweep = 46, .wave = 5 + 2 * wave(u), .at = t * 4, .turns = 0.9});
      p.neck({.left = 9}).head({.left = 9, .tilt = 6 * wave(u)});
      p.y += 0.07;
      p.breathe(u);
    })},
    {"Canter", std::nullopt}, {"Jump", std::nullopt},
  });
}

// ---- its own things --------------------------------------------------------------------------------------------------------------------------------
/** For what is worn at the nape: it goes as the skin there does, half with the head on a neck as short as this, but with no jaw or throat. (With `neckAt` a ring tips over with the neck alone when the chin is laid down, and stands off.) */
Skin napeOf(Kit& k, const Skin& skin) {
  Skin s = skin;
  const int h = k.skel.index["Head"];
  for (int b = 0; b < int(k.skel.names.size()); b++) if (b != h && s[b] != 0 && k.skel.isUnder(k.skel.names[b], "Head")) s[h] = float(double(s[h]) + double(s[b])), s[b] = 0;
  return s;
}
Skin napeAt(Kit& k, const Vec3& p) { return napeOf(k, k.trunkAt(p)); }
/** How much further back than on the others the neck begins that a helmet leaves free. */
double nape(const Kit& k) { return k.opt("crown") == "casque" ? 1.45 : 1; }
/** A place of a thing that stands in a frame. */
struct Inside { Mat4 m; Vec3 operator()(double x, double y, double z) const { return Vec3(x, y, z).applyMatrix4(m); } };
Inside inside(const Mat4& m) { return {m}; }
Mat4 moved(const Mat4& m, double x, double y, double z) { return m.clone().multiply(Mat4().makeTranslation(x, y, z)); }
/** A box with round edges, `size` across, by its middle. */
void slab(Kit& k, std::string_view channel, const Mat4& m, const V3& size, const Skin& skin, double round) {
  const double x = max(0.0, size[0] / 2 - round), y = max(0.0, size[1] / 2 - round), z = max(0.0, size[2] / 2 - round);
  const auto c = [&](double v, double w) { return clamp(v * w * 4, -w, w) + v * round; };
  ball(k.sink(channel), m, skin, {.rows = k.n(12), .cols = k.n(20), .warp = [&](Vec3& p) { p.set(c(p.x, x), c(p.y, y), c(p.z, z)); }});
}
/** A piece of cloth between places it is told: `n` across and `m` along, with an inside. Gives the outside, row by row. */
List<List<Edge>> clothOf(Kit& k, const Str& channel, int n, int m, const Fn<Edge(double u, double v)>& at, double thick, const Str& lining = "") {
  const auto g = filled(m + 1, [&](int i) { return filled(n + 1, [&](int j) { return at(double(j) / n, double(i) / m); }); });
  for (const int side : {1, -1}) {
    Floats P((m + 1) * (n + 1) * 3), G(P.size());
    for (int i = 0; i <= m; i++) for (int j = 0; j <= n; j++) {
      const Edge& q = g[i][j];
      put(P, i * (n + 1) + j, q.out(side > 0 ? thick : 0));
      put(G, i * (n + 1) + j, q.n.clone().multiplyScalar(side));
    }
    addGrid(k.sink(side > 0 || lining.empty() ? channel : lining), m + 1, n + 1, P, [&](int i, int j) -> const Skin& { return g[i][j].skin; }, {.hint = &G});
  }
  List<Edge> rim = g[0];
  for (int i = 1; i <= m; i++) rim.push_back(g[i][n]);
  for (int j = n - 1; j >= 0; j--) rim.push_back(g[m][j]);
  for (int i = m - 1; i >= 1; i--) rim.push_back(g[i][0]);
  sweep(k.sink(channel), mapped(rim, [&](const Edge& q) { return q.out(thick * 0.5); }), thick * 0.55, [&](const Vec3&, double f) { return rim[size_t(round(f * double(rim.size()))) % rim.size()].skin; }, {.closed = true, .cols = 5});
  return g;
}
List<Vec3> places(const List<Edge>& e) { return mapped(e, [](const Edge& q) { return q.p; }); }
List<Vec3> places(const List<List<Edge>>& g) { List<Vec3> all; for (const auto& row : g) for (const Edge& q : row) all.push_back(q.p); return all; }

void lamp(Kit& k) {
  const double r = k.need("hat").r * 0.98;
  const Mat4 m = k.stand("hat", {.up = -r * 0.16, .scale = r});
  const Skin s = k.on("Head");
  const auto at = inside(m);
  // a dome with three ribs along it, and a brim that is longer before and behind
  lathed(k, "shell", {{0.98, 0.0}, {1.22, -0.05}, {1.36, -0.05}, {1.38, 0.0}, {1.3, 0.05}, {1.08, 0.12}, {1.03, 0.3}, {0.96, 0.55}, {0.78, 0.82}, {0.5, 1.0}, {0.22, 1.07}, {0.001, 1.09}}, m, s, 34, [](Vec3& p, double, int) { const double q = hypot(p.x, p.z), o = max(0.0, q - 1.06); p.z += o * 0.55 * sign(p.z) * pow(p.z / either(q, 1), 2); p.y -= o * 0.35 * pow(p.z / either(q, 1), 2); p.z *= 1.08; });
  for (const double x : {0.0, -0.34, 0.34}) {
    const int n = 13;
    const double w = sqrt(1 - x * x);
    k.cord("shell", filled(n, [&](int i) { const double a = lerp(-1.18, 1.18, double(i) / (n - 1)); return at(x * (1 - 0.1 * abs(a)), 0.14 + 0.94 * cos(a) * w * (x != 0 ? 0.99 : 1.005), sin(a) * 1.13 * w); }), Girth(r * 0.05, r * 0.07), s, {.cols = 6, .up = Vec3(1, 0, 0).transformDirection(m)});
  }
  loop(k, "rim", moved(m, 0, 0.13, 0), 1.075, 0.045 * r, s, 28, 1.08);
  // the lamp on its bracket, and the flex that runs back to the battery
  const Mat4 L = moved(m, 0, 0.5, 1.02).multiply(Mat4().makeRotationX(74 * D));
  const auto l = inside(L);
  slab(k, "metal", moved(m, 0, 0.42, 1.04).multiply(Mat4().makeRotationX(-16 * D)), {0.52, 0.5, 0.09}, s, 0.03);
  lathed(k, "metal", {{0.001, -0.06}, {0.2, -0.06}, {0.24, 0.04}, {0.33, 0.2}, {0.42, 0.28}, {0.44, 0.36}, {0.4, 0.4}, {0.35, 0.36}}, L, s, 22);
  lathed(k, "lamp", {{0.36, 0.34}, {0.3, 0.4}, {0.17, 0.45}, {0.001, 0.465}}, L, s, 20);
  for (int i = 0; i < 3; i++) { const double a = (i / 3.0) * TAU + 0.5; k.bead("rim", l(cos(a) * 0.42, 0.33, sin(a) * 0.42), 0.045 * r, s, {.rows = 5, .cols = 7}); }
  slab(k, "rim", moved(m, 0.0, 0.42, -1.13).multiply(Mat4().makeRotationX(12 * D)), {0.46, 0.44, 0.2}, s, 0.05);
  k.cord("rim", {at(0.12, 0.72, 0.94), at(0.3, 0.94, 0.55), at(0.42, 0.98, 0), at(0.34, 0.86, -0.6), at(0.16, 0.62, -1.06)}, 0.034 * r, s, {.cols = 6});
  // under the jaw goes nothing: it has to open. The strap goes round behind it.
  const auto h = k.local("Head", headOf(k.traits));
  const double J = k.traits.body["jaw"];
  const List<V3> pts{{0.07 * J, 0.03, 0.0}, {0.082 * J, -0.012, -0.012}, {0.07 * J, -0.05, -0.026}, {0.035, -0.072, -0.03}, {0, -0.078, -0.032}};
  const auto one = [&](double g) { return mapped(pts, [&](const V3& o) { const Onto q = k.flesh.onto(v3(h(o[0] * g, o[1], o[2]))); return Vec3(q.p.clone().addScaledVector(q.n, 0.004 * r / 0.07)); }); };
  const List<Vec3> a = one(1);
  List<Vec3> b = one(-1);
  b.pop_back();
  std::reverse(b.begin(), b.end());
  const auto ear = [&](double g) { return at(1.05 * g, 0.03, -0.1); };
  k.cord("strap", listOf<Vec3>(ear(1), a, b, ear(-1)), Girth(0.03 * r, 0.075 * r), s, {.cols = 7});
  for (const double g : {1.0, -1.0}) k.bead("metal", at(1.1 * g, 0.09, -0.1), 0.075 * r, s, {.rows = 5, .cols = 8});
}
void monocle(Kit& k) {
  const Traits& t = k.traits;
  const double H = headOf(t);
  const auto h = k.local("Head", H);
  const V3 E = EYE(t);
  const bool on = turret(t);
  const double R0 = on ? 0.0315 * H * t.body["eyes"] : eyeR(t) * H;
  const Vec3 d = v3(on ? GAZE : V3{1, 0.12, t.options["eyes"] == "bare" ? 0.5 : 0.42}).normalize();
  const Skin s = k.on(on ? "LeftEye" : "Head");
  const double R = on ? R0 * 0.66 : R0 * 1.12;
  const Vec3 c = v3(h(E[0], E[1], E[2])).addScaledVector(d, on ? R0 * 1.06 : R0 * 0.95);
  const Mat4 m = frame(c, d, V3{0, 1, 0});
  const auto at = inside(m);
  loop(k, "gold", m, R, Girth(R * 0.15, R * 0.12), s, 26);
  loop(k, "gold", moved(m, 0, R * 0.12, 0), R * 0.93, R * 0.05, s, 24);
  lathed(k, "glass", {{R * 0.95, 0}, {R * 0.7, R * 0.12}, {R * 0.36, R * 0.19}, {0.001, R * 0.21}}, m, s, 22);
  // the gallery that holds it under the brow, and the eye for the ribbon
  for (const double a : {62.0, 118.0}) k.bead("gold", at(cos(a * D) * R, R * 0.1, sin(a * D) * R), {R * 0.16, R * 0.1, R * 0.13}, s, {.rows = 5, .cols = 8});
  const Vec3 low = at(-0.5 * R, 0, -1.02 * R);
  loop(k, "gold", frame(low, V3{0, 0.2, 1}, V3{0, 1, 0}), R * 0.16, R * 0.045, s, 10);
  const Edge end = onSkin(k, rep(k).neckEnd * 0.72, 104, 0.004);
  const Onto mid = k.flesh.onto(v3(h(0.075 * t.body["jaw"], -0.055, -0.012)));
  const Skin hd = k.on("Head");
  const double z0 = low.z, z1 = end.p.z;
  k.cord("cord", {low, low.clone().lerp(mid.p, 0.4).add(Vec3(0.018 * H, -0.024 * H, 0)), mid.p.clone().addScaledVector(mid.n, 0.012 * H), mid.p.clone().lerp(end.p, 0.5).add(Vec3(0.014 * H, -0.02 * H, 0)), end.p}, 0.0042 * H, [&](const Vec3& p) { const double v = smoothstep(z0, z1, 0) >= 0 ? clamp((z0 - p.z) / either(z0 - z1, 1), 0, 1) : 0; return v < 0.35 ? mixed(s, hd, smoothstep(0, 0.35, v)) : mixed(hd, end.skin, smoothstep(0.45, 1, v)); }, {.cols = 6});
  k.bead("gold", end.out(0.004 * H), {0.013 * H, 0.013 * H, 0.013 * H}, end.skin, {.rows = 6, .cols = 10});
}
void scarf(Kit& k) {
  const ReptileSkel& S = rep(k);
  const double N = S.neckEnd * nape(k), W = S.thick(S.neckEnd * 0.75), T = W * 0.05;
  // wound twice, each turn lying over the last
  const auto roll = [&](double s0, double lift, double fat, double ph) {
    const int n = k.n(40);
    const auto q = filled(n, [&](int i) { const double a = (double(i) / n) * 360 - 180, s1 = s0 + W * 0.09 * sin((a + ph) * D); Edge e = onSkin(k, s1, a, W * lift + W * 0.02 * sin(a * D * 5 + ph)); e.skin = napeOf(k, e.skin); return e; });
    k.press(places(q), W * fat * 1.25);
    sweep(k.sink("cloth"), places(q), [&](double f) { const double w = 1 + 0.12 * sin(f * TAU * 6 + ph); return Girth(W * fat * w, W * fat * 0.62 * w); }, [&](const Vec3&, double f) { return q[int(round(f * n)) % n].skin; }, {.closed = true, .cols = 9});
  };
  roll(N * 0.92, 0.1, 0.24, 0);
  roll(N * 0.6, 0.12, 0.23, 140);
  // the corner in front under the throat, in three folds
  const auto bib = [&](double u, double v) { const double a = 180 + lerp(-62, 62, u) * (1 - 0.72 * v), s1 = N * 0.8 + v * W * 0.95; return onSkin(k, s1, a > 180 ? a - 360 : a, W * (0.13 - 0.06 * v) + W * 0.035 * cos((u - 0.5) * TAU * 2.5) * (1 - v * 0.5)); };
  clothOf(k, "cloth", 16, 8, bib, T * 0.7);
  {
    List<Edge> e = filled(9, [&](int i) { return bib(0, i / 8.0); });
    for (int i = 0; i < 9; i++) e.push_back(bib(1, 1 - i / 8.0));
    belt(k, "edge", mapped(e, [&](const Edge& q) { return q.to(q.out(T * 0.6)); }), W * 0.07, T * 0.5);
    const Edge tip = bib(0.5, 1);
    for (const double a : {-0.35, 0.0, 0.35}) k.lock(tip.p, Vec3(a, -0.5, -0.6), {.len = W * 0.26, .wide = W * 0.045, .thick = 0.8, .droop = 0.2, .skin = tip.skin, .sink = "tassel", .belly = 0.7});
  }
  // one end thrown over the shoulder
  const double x0 = 34;
  const auto tail2 = [&](double u, double v) { const double a = x0 + (u - 0.5) * 40 * (1 + 0.25 * v) + 26 * v, s1 = N * 0.72 + v * W * 1.75; return onSkin(k, s1, a, W * (0.16 - 0.1 * smoothstep(0, 0.35, v)) + W * 0.02 * (1 + cos(u * TAU * 2)) + W * 0.02); };
  const auto g = clothOf(k, "cloth", 8, 14, tail2, T * 0.8);
  const auto hem = [&](double v) { return filled(9, [&](int i) { const Edge q = tail2(i / 8.0, v); return q.to(q.out(T * 0.85)); }); };
  k.press(places(g), W * 0.2);
  for (const double v : {0.82, 0.93}) belt(k, "edge", hem(v), W * 0.06, T * 0.25);
  fringe(k, "tassel", filled(8, [&](int i) { return tail2((i + 0.5) / 8, 1); }), [](const Edge& q, int) { return Vec3(q.d.clone().multiplyScalar(-1).addScaledVector(q.n, 0.05).add(Vec3(0, -0.25, 0))); }, W * 0.24, W * 0.035);
}
void cape(Kit& k) {
  const ReptileSkel& S = rep(k);
  const double N = S.neckEnd * nape(k), a = N * 0.6, b = lerp(S.at("Loin"), S.at("Hips"), 0.7), W = S.thick(S.at("Fore")), T = W * 0.035;
  // it falls in folds, deeper towards its lower edge, and stands off behind
  const auto to = [](double f) { return lerp(60, 97, smoothstep(0, 0.5, f)) - 10 * smoothstep(0.8, 1, f); };
  const auto g = rug(k, "cloth", a, b, [&](double f, int) { return to(f); }, {.off = W * 0.035, .thick = T, .cols = 40, .hem = "hem", .hemR = T * 0.95, .fold = [&](double f, double e) { return W * (0.028 + 0.06 * f) * (0.5 + 0.5 * cos(e * PI * 4.5)) * smoothstep(0.12, 0.6, f) + W * 0.16 * pow(smoothstep(0.72, 1, f), 2); }});
  // the collar stands up behind the head
  const int C = k.n(26);
  const auto col = [&](double u, double v) {
    const double e = u * 2 - 1;
    const Edge q = onSkin(k, a + W * 0.06 * (1 - v), e * 74, W * 0.04);
    const Skin foot = onSkin(k, a + W * 0.06, e * 74).skin;
    const double w = W * (0.3 - 0.09 * e * e) * v;
    return Edge(q.p.clone().addScaledVector(q.n, w * 0.9).addScaledVector(q.d, w * 0.25), q.d.clone().multiplyScalar(-1).addScaledVector(q.n, 0.3).normalize(), q.d, napeOf(k, foot));
  };
  k.press(places(clothOf(k, "cloth", C, 5, col, T * 0.8, "lining")), W * 0.22);
  sweep(k.sink("hem"), filled(C + 1, [&](int i) { return col(double(i) / C, 1).p; }), T * 0.8, [&](const Vec3&, double f) { return col(f, 1).skin; }, {.cols = 6, .caps = true});
  // a cord across the throat, and what holds it
  const double r = 84;
  const auto l = line(k, {{a, r}, {a + W * 0.05, 130}, {a + W * 0.08, 179.5}}, W * 0.04, 10);
  const auto m = line(k, {{a, -r}, {a + W * 0.05, -130}, {a + W * 0.08, -179.5}}, W * 0.04, 10);
  for (const auto* q : {&l, &m}) k.cord("hem", places(*q), W * 0.028, [&](const Vec3& p) { return napeAt(k, p); }, {.cols = 7});
  for (const auto* e : {&l, &m}) {
    const Edge& q = (*e)[0];
    k.bead("clasp", q.out(W * 0.02), {W * 0.1, W * 0.1, W * 0.1}, napeAt(k, q.p), {.rows = 7, .cols = 12});
    k.bead("stone", q.out(W * 0.1), W * 0.05, napeAt(k, q.p), {.rows = 6, .cols = 9});
  }
  // a star on the back, sewn on
  const auto on = [&](double f, double deg) {
    const int R = int(g.size()) - 1, Q = int(g[0].size()) - 1;
    const double i = clamp(f, 0, 1) * R, j = (clamp(deg / to(f), -1, 1) * 0.5 + 0.5) * Q;
    const int i0 = min(R - 1, int(floor(i))), j0 = min(Q - 1, int(floor(j)));
    const Edge& q = g[i0][j0];
    const Vec3 far = g[i0 + 1][j0].p.clone().lerp(g[i0 + 1][j0 + 1].p, j - j0);
    return q.to(q.p.clone().lerp(g[i0][j0 + 1].p, j - j0).lerp(far, i - i0).addScaledVector(q.n, T * 0.35));
  };
  const double f0 = 0.52;
  const auto deg = [&](double x) { return (x / (S.thick(lerp(a, b, f0)) * 0.8)) / D; };
  const auto star = [&](double q, double d) {
    const double c = (q / TAU) * 10;
    const int i = int(floor(c));
    const auto at = [&](int j) { const double w = (j % 2 ? 0.25 : 0.6) * W * d, e = (j / 10.0) * TAU; return V2{sin(e) * w, cos(e) * w}; };
    const V2 p = at(i), n = at(i + 1);
    return on(f0 - lerp(p[1], n[1], c - i) / (b - a), deg(lerp(p[0], n[0], c - i)));
  };
  const int n = 40, m2 = 5;
  Floats P((m2 + 1) * (n + 1) * 3), G(P.size());
  List<Skin> sk;
  for (int i = 0; i <= m2; i++) for (int j = 0; j <= n; j++) { const Edge e = star((double(j) / n) * TAU, max(0.01, 1 - double(i) / m2)); put(P, i * (n + 1) + j, e.p), put(G, i * (n + 1) + j, e.n); sk.push_back(e.skin); }
  addGrid(k.sink("lining"), m2 + 1, n + 1, P, [&](int i, int j) -> const Skin& { return sk[i * (n + 1) + j]; }, {.hint = &G});
}
void pack(Kit& k) {
  const ReptileSkel& S = rep(k);
  const double mid = lerp(S.at("Fore"), S.at("Body"), k.opt("throat") == "frill" ? 1.25 : 0.45), W = S.thick(mid), u = W * 0.44, T = W * 0.04;
  const Edge top = onSkin(k, mid, 0, W * 0.04);
  const Mat4 m = frame(top.p, top.n, top.d, u);
  const auto at = inside(m);
  const Skin sk = k.on("Fore");
  rug(k, "leather", mid - W * 0.62, mid + W * 0.62, 34.0, {.off = W * 0.012, .thick = W * 0.03, .hemR = W * 0.02});
  // the pack: a soft box, its lid over it, a pocket on each side
  slab(k, "canvas", moved(m, 0, 0.72, 0), {1.66, 1.4, 2.5}, sk, 0.36);
  slab(k, "canvas", moved(m, 0, 1.36, 0), {1.84, 0.5, 2.7}, sk, 0.24);
  for (const double g : {1.0, -1.0}) {
    slab(k, "canvas", moved(m, 0.94 * g, 0.56, -0.02), {0.5, 0.86, 1.36}, sk, 0.2);
    slab(k, "leather", moved(m, 1.03 * g, 0.92, -0.02), {0.44, 0.24, 1.42}, sk, 0.1);
    k.cord("leather", {at(1.27 * g, 0.94, 0), at(1.27 * g, 0.7, 0), at(1.21 * g, 0.44, 0)}, Girth(0.03 * u, 0.11 * u), sk, {.cols = 6});
    buckle(k, "metal", {at(1.29 * g, 0.68, 0), Vec3(g, 0, 0)}, 0.24 * u, Vec3(0, 1, 0), sk);
  }
  // straps over the lid, with buckles behind
  for (const double x : {-0.46, 0.46}) {
    k.cord("leather", {at(x, 0.7, -1.31), at(x, 1.3, -1.39), at(x, 1.64, -1.2), at(x, 1.67, 0), at(x, 1.64, 1.2), at(x, 1.3, 1.39), at(x, 0.7, 1.31)}, Girth(0.045 * u, 0.12 * u), sk, {.cols = 7});
    buckle(k, "metal", {at(x, 1.02, -1.4), Vec3(0, 0, -1)}, 0.28 * u, Vec3(0, 1, 0), sk);
  }
  // the bedroll across the top, tied twice, its end a spiral
  sweep(k.sink("roll"), mapped(Doubles{-1.3, -1.24, -0.6, 0, 0.6, 1.24, 1.3}, [&](double x) { return at(x, 2.02, 0.15); }), [&](double f) { return Girth(u * (f < 0.02 || f > 0.98 ? 0.34 : 0.42)); }, sk, {.cols = 16, .caps = true});
  for (const double g : {1.0, -1.0}) {
    const int n = 26;
    k.cord("map", filled(n, [&](int i) { const double a = (double(i) / (n - 1)) * TAU * 2.1, r = 0.36 * (1 - double(i) / n) + 0.02; return at(1.31 * g, 2.02 + sin(a) * r, 0.15 + cos(a) * r); }), 0.028 * u, sk, {.cols = 5});
  }
  for (const double x : {-0.72, 0.72}) loop(k, "leather", frame(at(x, 2.02, 0.15), V3{1, 0, 0}, V3{0, 1, 0}), 0.44 * u, Girth(0.045 * u, 0.1 * u), sk, 20);
  // a map in the one side, a coil of rope and a mug on the other
  sweep(k.sink("map"), mapped(Doubles{0, 0.4, 1, 1.5}, [&](double q) { return at(0.98, 0.7 + q * 1.0, 0.86 + q * 0.12); }), 0.13 * u, sk, {.cols = 10, .caps = true});
  const Vec3 c = at(-1.24, 0.62, 0.95);
  for (int i = 0; i < 4; i++) loop(k, "rope", frame(c.clone().add(Vec3((-0.02 - 0.05 * (i % 2)) * u, 0, 0)), V3{1, 0, 0.06 * (i - 1.5)}, V3{0, 1, 0}), (0.44 - 0.055 * i) * u, 0.05 * u, sk, 22, 1.15);
  {
    const Mat4 M4 = frame(at(-1.3, 0.62, -1.06), V3{-0.2, -0.95, -0.1}, V3{0, 0, 1}, u * 0.9);
    const auto q = inside(M4);
    lathed(k, "tin", {{0.001, -0.3}, {0.26, -0.3}, {0.29, -0.26}, {0.3, 0.26}, {0.33, 0.3}, {0.29, 0.31}, {0.26, 0.24}, {0.25, -0.24}, {0.001, -0.25}}, M4, sk, 20);
    k.cord("tin", {q(0.29, 0.18, 0), q(0.5, 0.14, 0), q(0.52, -0.12, 0), q(0.29, -0.18, 0)}, 0.04 * u, sk, {.cols = 6});
    k.cord("leather", {at(-1.02, 1.05, -1.02), q(0.5, 0.02, 0)}, 0.03 * u, sk, {.cols = 5});
  }
  // two girths, and a breast strap that goes round before the shoulders
  for (const double d : {-0.42, 0.5}) { const auto b = band(k, "leather", mid + d * W, {.wide = W * 0.13, .thick = T, .off = W * 0.02}); const RingPoint& q = b[size_t(round(double(b.size()) * 0.3))]; buckle(k, "metal", q, W * 0.17, Vec3(0, 1, 0), k.trunkAt(q.p)); }
  const auto l = line(k, {{mid - W * 0.42, 62}, {S.neckEnd + 0.012, 92}, {S.neckEnd * 0.9, 140}, {S.neckEnd * 0.88, 180}}, W * 0.012, 12);
  const auto r = line(k, {{mid - W * 0.42, -62}, {S.neckEnd + 0.012, -92}, {S.neckEnd * 0.9, -140}, {S.neckEnd * 0.88, -180}}, W * 0.012, 12);
  belt(k, "leather", l, W * 0.1, T * 0.8);
  belt(k, "leather", r, W * 0.1, T * 0.8);
  k.bead("metal", l.back().p, {W * 0.08, W * 0.04, W * 0.08}, l.back().skin, {.rows = 5, .cols = 10});
}
void leaf(Kit& k) {
  const ReptileSkel& S = rep(k);
  const double v = lerp(S.at("Chest"), S.at("Fore"), 0.6), W = S.thick(v), T = W * 0.04;
  const Skin sk = k.on("Chest");
  const auto b = band(k, "strap", v, {.wide = W * 0.15, .thick = T, .off = W * 0.015});
  const RingPoint& q0 = b[size_t(round(double(b.size()) * 0.27))];
  buckle(k, "metal", q0, W * 0.2, Vec3(0, 1, 0), k.trunkAt(q0.p));
  const Edge foot = onSkin(k, v, 0, W * 0.03);
  const V3 hd = k.j("Head");
  const double H = headOf(k.traits), tall = max(W * 1.35, hd[1] + 0.2 * H - foot.p.y + (k.opt("crown") == "none" ? (k.opt("crest") == "thorns" ? 0.1 * H : 0) : 0.09 * H));
  const Vec3 c(0, foot.p.y + tall, lerp(foot.p.z, hd[2], 0.45));
  // a socket on the strap, and the stalk that bends forward over its head
  lathed(k, "strap", mapped(List<V2>{{0.001, -0.05}, {0.17, -0.05}, {0.15, 0.06}, {0.1, 0.24}, {0.085, 0.24}, {0.08, 0.1}}, [&](const V2& q) { return V2{q[0] * W, q[1] * W}; }), frame(foot.p, foot.n, foot.d), sk, 16);
  const Curve way = curve({foot.p, foot.p.clone().add(Vec3(0, tall * 0.4, -W * 0.1)), foot.p.clone().add(Vec3(0, tall * 0.8, W * 0.02)), c});
  sweep(k.sink("stalk"), filled(19, [&](int i) { return way(i / 18.0); }), [&](double f) { return Girth(W * lerp(0.055, 0.036, f)); }, sk, {.cols = 9, .caps = true});
  // the leaf: heart shaped, its rim bent down, in waves
  const double R = max(W * 1.15, 0.2 * H);
  const auto sheet = [&](double a, double f, double up = 0) {
    const double notch = 1 - 0.42 * exp(-pow((abs(a) - PI) / 0.36, 2)), tip = 1 + 0.34 * exp(-pow(a / 0.34, 2)), r = f * notch * tip * R * (1 + 0.03 * cos(a * 9));
    return Vec3(Vec3(sin(a) * r * 0.96, up + R * (0.05 - 0.3 * f * f + 0.035 * f * cos(a * 9) - 0.12 * f * pow(max(0.0, cos(a)), 3)) + R * 0.05 * (1 - exp(-pow(a * 3, 2))) * f, cos(a) * r + R * 0.12).add(c));
  };
  const int n = k.n(54), rows = 9;
  for (const int g : {1, -1}) {
    Floats P((rows + 1) * (n + 1) * 3), G(P.size());
    for (int i = 0; i <= rows; i++) for (int j = 0; j <= n; j++) { put(P, i * (n + 1) + j, sheet(-PI + (double(j) / n) * TAU, max(0.002, double(i) / rows), g > 0 ? T * 0.55 : 0)); put(G, i * (n + 1) + j, Vec3(0, g, 0)); }
    addGrid(k.sink("leaf"), rows + 1, n + 1, P, [&](int, int) -> const Skin& { return sk; }, {.hint = &G});
  }
  k.cord("stalk", filled(40, [&](int i) { return sheet(-PI + (i / 39.0) * TAU, 1, T * 0.28); }), T * 0.42, sk, {.cols = 5});
  for (const double a : {0.0, 38.0, 74.0, 112.0, 148.0, -38.0, -74.0, -112.0, -148.0}) k.cord("vein", filled(7, [&](int i) { return sheet(a * D * (1 - 0.1 * (i / 6.0)), 0.04 + (a != 0 ? 0.86 : 0.93) * (i / 6.0), T * 0.6); }), [&](double f) { const double w = W * (a != 0 ? 0.036 : 0.055) * (1 - 0.7 * f); return Girth(w * 0.5, w); }, sk, {.cols = 6, .up = Vec3(0, 1, 0)});
  // it has rained
  for (const V3& o : {V3{24, 0.55, 0.05}, V3{-50, 0.72, 0.065}, V3{95, 0.6, 0.045}, V3{-120, 0.45, 0.055}, V3{60, 0.85, 0.04}}) { const double r = o[2]; k.bead("drop", sheet(o[0] * D, o[1], T * 0.7), {r * W, r * W * 0.7, r * W}, sk, {.rows = 6, .cols = 10}); }
  k.bead("drop", sheet(0, 1).add(Vec3(0, -W * 0.055, 0)), W * 0.05, sk, {.rows = 7, .cols = 9, .warp = [](Vec3& q) { if (q.y > 0) { q.x *= 1 - 0.75 * q.y; q.z *= 1 - 0.75 * q.y; q.y *= 1.7; } }});
}
void stripes(Kit& k) {
  const ReptileSkel& S = rep(k);
  const double a = S.at("Fore"), b = S.at("Loin"), W = S.thick(S.at("Body")), T = W * 0.012;
  const auto on = [&](std::string_view channel, const List<V2>& at, double wide, int n = 16) { const auto l = line(k, at, W * 0.008, n); k.press(places(l), W * 0.09); belt(k, channel, l, W * wide, T); };
  // angles over the back that point to the head, and strokes between them on the flanks
  for (int i = 0; i < 4; i++) { const double s = lerp(a - W * 0.1, b, i / 3.0); on(i % 2 ? "white" : "red", {{s + W * 0.42, 86}, {s + W * 0.2, 44}, {s, 0}, {s + W * 0.2, -44}, {s + W * 0.42, -86}}, i % 2 ? 0.085 : 0.13, 26); }
  for (const double g : {1.0, -1.0}) for (int i = 0; i < 3; i++) { const double s = lerp(a, b, 0.22 + 0.3 * i); on("blue", {{s, 96 * g}, {s - W * 0.12, 114 * g}}, 0.12, 6); }
  // a hand, or what it has for one, on its left side
  {
    const double s = lerp(a, b, 0.42);
    const Edge c = onSkin(k, s, 70, W * 0.03);
    k.bead("white", c.p, {W * 0.035, W * 0.12, W * 0.12}, c.skin, {.rows = 6, .cols = 10});
    for (int i = 0; i < 4; i++) { const double e = -52 + i * 34; on("white", {{s - cos(e * D) * W * 0.12, 70 - sin(e * D) * 13}, {s - cos(e * D) * W * 0.27, 70 - sin(e * D) * 28}}, 0.055, 5); }
  }
  // rings round the arms, three of them, and one round the root of the tail
  const double l = pow(k.b("legs"), 0.5);
  for (const bool low : {false, true}) cuffs(k, low ? "red" : "white", {"arm", "leg"}, 1, low ? 0.6 : 0.35, {.wide = 0.0095 * l, .thick = 0.0022, .off = 0.0012});
  for (int i = 0; i < 3; i++) band(k, i % 2 ? "white" : "red", S.tailAt + W * (0.3 + 0.24 * i), {.wide = W * 0.1, .thick = T, .off = W * 0.008});
}
void rings(Kit& k) {
  const ReptileSkel& S = rep(k);
  const double n = S.long_ - S.tailAt;
  const bool coil = k.opt("tail") == "curled";
  // (a coil would have a ring measured from outside go round its next turn as well)
  const auto hoop = [&](std::string_view channel, double s, double wide, double thick) {
    if (!coil) { band(k, channel, s, {.wide = wide, .thick = thick, .off = 0.0015}); return; }
    const int m = k.n(26);
    const auto e = filled(m, [&](int i) { const RingPoint q = S.on(s, (double(i) / m) * 360, 0.003); return Edge(q.p, q.n, S.place(s).d, k.trunkAt(q.p)); });
    k.press(places(e), wide);
    belt(k, channel, e, wide, thick, true);
  };
  const auto on = [&](double f, double wide) { const double s = S.tailAt + n * f, w = S.thick(s); hoop("gold", s, max(0.012, w * wide), max(0.0035, w * 0.08)); return V2{s, w}; };
  const V2 first = on(0.2, 0.34);
  const double s = first[0], w = first[1];
  for (int i = 0; i < 6; i++) {
    Vec3 p;
    Skin skin;
    if (coil) p = S.on(s, i * 60, 0.003 + w * 0.08).p, skin = k.trunkAt(S.on(s, i * 60, 0.003).p);
    else { const Edge q = onSkin(k, s, i * 60, max(0.0045, w * 0.095)); p = q.p, skin = q.skin; }
    k.bead("stone", p, max(0.004, w * 0.09), skin, {.rows = 6, .cols = 9});
  }
  on(coil ? 0.27 : 0.29, 0.12);
  on(coil ? 0.31 : 0.34, 0.12);
  // the bow
  const double b0 = S.tailAt + n * (coil ? 0.07 : 0.52);
  const Edge q = onSkin(k, b0, 0, 0.004);
  const double B = max(0.07, S.thick(b0) * 1.0);
  const Mat4 m = frame(q.p, q.n, q.d, B);
  const auto at = inside(m);
  const Skin sk = q.skin;
  hoop("ribbon", b0, B * 0.32, B * 0.05);
  for (const double g : {1.0, -1.0}) {
    const Curve lobe = curve({Vec3(0, 0.18, 0), Vec3(0.42 * g, 0.62, 0.06), Vec3(0.95 * g, 0.72, 0.02), Vec3(1.08 * g, 0.36, -0.02), Vec3(0.62 * g, 0.12, -0.02), Vec3(0, 0.12, 0)});
    sweep(k.sink("ribbon"), filled(19, [&](int i) { return Vec3(lobe(i / 18.0).applyMatrix4(m)); }), [&](double f) { return Girth(B * 0.035, B * lerp(0.13, 0.3, sin(PI * f))); }, sk, {.cols = 6});
    const Curve end = curve({Vec3(0, 0.14, 0), Vec3(0.34 * g, 0.16, -0.3), Vec3(0.62 * g, 0.02, -0.72), Vec3(0.7 * g, 0.08, -1.1)});
    sweep(k.sink("ribbon"), filled(11, [&](int i) { return Vec3(end(i / 10.0).applyMatrix4(m)); }), [&](double f) { return Girth(B * 0.03, B * lerp(0.1, 0.2, f)); }, sk, {.cols = 6, .caps = true, .up = q.n});
  }
  k.bead("ribbon", at(0, 0.2, 0), {B * 0.17, B * 0.17, B * 0.2}, sk, {.rows = 7, .cols = 10});
}

List<WearDef> wardrobe() {
  const List<Str> both{ID, "crocodile"}, own{ID};
  return {
    {.id = "lizard-lamp", .label = "Miner's helmet", .about = "For the gap behind the wall, where it lives. The lamp frightens the moths, which was not the idea.", .slot = "head",
     .channels = {{"shell", {"plastic", "#e0a52b"}}, {"rim", {"rubber", "#3a342e"}}, {"strap", {"leather", "#5b3d28"}}, {"metal", {"metal", "#c4c0b4"}}, {"lamp", {"glow", "#fff2b0"}}}, .for_ = both, .build = lamp},
    {.id = "lizard-monocle", .label = "Monocle", .about = "It sits as well on a turret as on an eye that keeps still. The other eye disapproves.", .slot = "face",
     .channels = {{"gold", {"metal", "#e2b042"}}, {"glass", {"glass", "#dff2f4", 0.14}}, {"cord", {"cloth", "#2f2a33"}}}, .for_ = own, .build = monocle},
    {.id = "lizard-scarf", .label = "Desert scarf", .about = "Against the sand, the sun, and being recognised.", .slot = "neck",
     .channels = {{"cloth", {"check", "#c9573a"}}, {"edge", {"cloth", "#f0e2c0"}}, {"tassel", {"hair", "#f0e2c0"}}}, .for_ = both, .build = scarf},
    {.id = "lizard-cape", .label = "Little cape", .about = "Nobody has asked what its powers are. It would so like to be asked.", .slot = "back",
     .channels = {{"cloth", {"cloth", "#b3263a"}}, {"lining", {"cloth", "#f0b93a"}}, {"hem", {"braid", "#f0b93a"}}, {"clasp", {"metal", "#e2b445"}}, {"stone", {"glow", "#4fb6d8"}}}, .for_ = both, .build = cape},
    {.id = "lizard-pack", .label = "Explorer's pack", .about = "A bedroll, a mug, a map of the garden with one corner still white.", .slot = "back",
     .channels = {{"canvas", {"cloth", "#8c8a4e"}}, {"leather", {"leather", "#6b4326"}}, {"metal", {"metal", "#cdb46a"}}, {"roll", {"stripe", "#b5562f"}}, {"tin", {"metal", "#d9dcd6"}}, {"map", {"cloth", "#f0e3c2"}}, {"rope", {"braid", "#d9c190"}}}, .for_ = own, .build = pack},
    {.id = "lizard-leaf", .label = "Leaf umbrella", .about = "Picked fresh every morning. In the evening it is supper.", .slot = "back",
     .channels = {{"leaf", {"cloth", "#6fae3c"}}, {"vein", {"cloth", "#c5dd7a"}}, {"stalk", {"cloth", "#4f7a2e"}}, {"strap", {"leather", "#6e4a2c"}}, {"metal", {"metal", "#d3ab4c"}}, {"drop", {"glass", "#c5ecf5", 0.7}}}, .for_ = own, .build = leaf},
    {.id = "lizard-stripes", .label = "War paint", .about = "Three days against the big one from the woodpile. Then it rained, and that was that.", .slot = "body",
     .channels = {{"white", {"cloth", "#f4efe2"}}, {"red", {"cloth", "#c9402e"}}, {"blue", {"cloth", "#2f6f9f"}}}, .for_ = both, .build = stripes},
    {.id = "lizard-rings", .label = "Tail rings and a bow", .about = "Whoever has a tail to spare may as well have it look like something.", .slot = "tail",
     .channels = {{"gold", {"metal", "#e6b647"}}, {"stone", {"glow", "#3fb8a0"}}, {"ribbon", {"cloth", "#d6486a"}}}, .for_ = own, .build = rings},
  };
}

SpeciesDef lizard() {
  return {
    .id = ID,
    .label = "Lizard",
    .about = "Old eyes, quick feet and a tail to spare.",
    .group = "jungle",
    .plan = "quadruped",
    .scale = 0.72,
    .sliders = {
      {"head", {"Head", 0.75, 1.45}},
      {"snout", {"Snout", 0.65, 1.5}},
      {"jaw", {"Width of head", 0.7, 1.5}},
      {"skull", {"Height of head", 0.7, 1.3}},
      {"eyes", {"Eyes", 0.7, 1.6}},
      {"neck", {"Neck", 0.6, 1.8}},
      {"trunk", {"Body", 0.75, 1.4}},
      {"girth", {"Girth", 0.65, 1.4}},
      {"depth", {"Depth of body", 0.6, 1.5}},
      {"legs", {"Legs", 0.5, 1.6}},
      {"feet", {"Feet", 0.7, 1.5}},
      {"tail", {"Tail", 0.6, 1.4}},
      {"tailthick", {"Tail thickness", 0.7, 1.6}},
      {"spines", {"Spines and crests", 0.3, 1.8}},
      {"throat", {"Dewlap, beard, frill", 0.4, 1.6}},
    },
    .options = {
      {"crest", {"Back", {"none", "comb", "saw", "sail", "fringe", "thorns"}}},
      {"crown", {"Crown", {"none", "casque", "lobe"}}},
      {"throat", {"Throat", {"none", "dewlap", "beard", "frill"}}},
      {"tail", {"Tail", {"long", "curled", "stump", "paddle"}}},
      {"feet", {"Feet", {"claws", "pads", "pincer", "round"}}},
      {"eyes", {"Eyes", {"lidded", "bare", "turret"}}},
      {"skin", {"Skin", {"scaly", "beaded", "glossy", "thorny", "smooth"}}},
      {"tongue", {"Tongue", {"flat", "forked", "club"}}},
    },
    .patterns = {"banded", "plain", "spotted", "dotted", "striped", "leaf", "blotched", "saddled"},
    .colors = {{"coat", "#7fae4a"}, {"shade", "#55833a"}, {"light", "#c2d77c"}, {"dark", "#35502f"}, {"ink", "#28401f"}, {"belly", "#e4e8b0"}, {"second", "#e08a3c"}, {"crest", "#b9c96a"}, {"mouth", "#eba39a"}, {"throat", "#a84f58"}, {"tongue", "#e07f7a"}, {"eyes", "#d98a2b"}},
    .breeds = {
      {"iguana", {.label = "Green iguana", .about = "Up a tree over the river, with a dewlap to look important.", .body = {{"neck", 1.2}, {"skull", 1.08}, {"jaw", 1.05}, {"girth", 1.05}}, .options = {{"crest", "comb"}, {"throat", "dewlap"}}}},
      {"chameleon", {.label = "Chameleon", .about = "Two eyes that mind their own business and a tongue longer than itself.", .size = 0.42, .body = {{"head", 1.2}, {"snout", 0.82}, {"skull", 1.05}, {"neck", 0.62}, {"girth", 0.72}, {"depth", 1.5}, {"trunk", 0.95}, {"legs", 1.45}, {"feet", 1.05}, {"tail", 1.05}, {"eyes", 1.05}, {"spines", 0.92}, {"throat", 0.9}}, .options = {{"crest", "saw"}, {"crown", "casque"}, {"tail", "curled"}, {"feet", "pincer"}, {"eyes", "turret"}, {"tongue", "club"}}, .pattern = "leaf", .colors = {{"coat", "#5fb04a"}, {"shade", "#3d8a48"}, {"light", "#a8d862"}, {"dark", "#24584a"}, {"ink", "#1f4a35"}, {"belly", "#d9e89a"}, {"second", "#f2d45a"}, {"crest", "#e9dc7a"}, {"eyes", "#b5672a"}, {"tongue", "#e88a86"}, {"mouth", "#f0b8a0"}}, .clips = chameleon(), .gaits = paced({{"trot", {1.7, 0.85}}, {"slink", {1.8, 0.85}}, {"gallop", {1.7, 0.62}}})}},
      {"gecko", {.label = "Gecko", .about = "Walks over the ceiling, licks its own eyes and says its own name.", .size = 0.3, .body = {{"head", 1.28}, {"snout", 0.88}, {"jaw", 1.18}, {"skull", 0.82}, {"eyes", 1.5}, {"neck", 0.72}, {"depth", 0.78}, {"girth", 0.98}, {"legs", 0.95}, {"feet", 1.25}, {"tail", 1.15}, {"tailthick", 1.05}, {"spines", 0.4}}, .options = {{"tail", "stump"}, {"feet", "pads"}, {"eyes", "bare"}}, .pattern = "spotted", .colors = {{"coat", "#7fa6b4"}, {"shade", "#5b8398"}, {"light", "#b9d2d2"}, {"dark", "#3b5a70"}, {"ink", "#33505f"}, {"belly", "#f0e6cc"}, {"second", "#e8743a"}, {"crest", "#b8cdd0"}, {"eyes", "#e2b13c"}, {"tongue", "#e88f94"}}, .clips = gecko(), .gaits = paced({{"gallop", {1.35, 0.9}}, {"canter", {1.4, 0.85}}})}},
      {"frilled", {.label = "Frilled lizard", .about = "Small, until it opens its umbrella and its mouth at once.", .size = 0.62, .body = {{"head", 1.05}, {"snout", 1.05}, {"neck", 0.95}, {"girth", 0.86}, {"legs", 1.18}, {"tail", 1.12}, {"tailthick", 0.9}, {"throat", 1.1}, {"feet", 1.08}}, .options = {{"throat", "frill"}}, .colors = {{"coat", "#a88a5c"}, {"shade", "#836844"}, {"light", "#d3b98a"}, {"dark", "#584330"}, {"ink", "#4a3828"}, {"belly", "#efe2c0"}, {"second", "#e2602f"}, {"crest", "#e9b04a"}, {"mouth", "#f3c25a"}, {"throat", "#c4683a"}, {"tongue", "#e59a7c"}, {"eyes", "#c4781f"}}, .clips = frilled()}},
      {"bearded", {.label = "Bearded dragon", .about = "Waves with one hand, and puffs out a black beard if nobody waves back.", .size = 0.42, .body = {{"head", 1.18}, {"snout", 0.8}, {"jaw", 1.22}, {"skull", 0.88}, {"neck", 0.6}, {"girth", 1.26}, {"depth", 0.68}, {"trunk", 0.92}, {"legs", 0.92}, {"tail", 0.78}, {"tailthick", 1.05}}, .options = {{"crest", "fringe"}, {"throat", "beard"}}, .pattern = "saddled", .colors = {{"coat", "#d9a85e"}, {"shade", "#b9803f"}, {"light", "#f0d79a"}, {"dark", "#7a4f2c"}, {"ink", "#6b4526"}, {"belly", "#f4e6c2"}, {"second", "#c4703a"}, {"crest", "#f2dfb0"}, {"eyes", "#b5702a"}}, .clips = bearded(), .gaits = paced({{"gallop", {1.15, 0.95}}, {"canter", {1.2, 0.9}}})}},
      {"komodo", {.label = "Komodo monitor", .about = "Three metres of it, and it has already smelled you.", .size = 1.9, .body = {{"head", 0.94}, {"snout", 1.28}, {"jaw", 0.96}, {"neck", 1.6}, {"girth", 1.12}, {"depth", 1.05}, {"trunk", 1.08}, {"legs", 1.15}, {"feet", 1.12}, {"tail", 0.98}, {"tailthick", 1.38}, {"eyes", 0.8}}, .options = {{"skin", "beaded"}, {"tongue", "forked"}}, .pattern = "plain", .colors = {{"coat", "#938268"}, {"shade", "#5f5546"}, {"light", "#c2ad83"}, {"dark", "#463d33"}, {"ink", "#3a322a"}, {"belly", "#d8c49a"}, {"second", "#d9b45f"}, {"mouth", "#e7a8a0"}, {"tongue", "#e9c35c"}, {"eyes", "#8a5a22"}}, .clips = komodo()}},
      {"skink", {.label = "Blue-tongued skink", .about = "A sausage on four short legs. It puts out its tongue at everybody.", .size = 0.4, .body = {{"head", 1.2}, {"snout", 0.82}, {"jaw", 1.1}, {"skull", 0.92}, {"neck", 0.72}, {"girth", 1.12}, {"depth", 0.88}, {"trunk", 1.32}, {"legs", 0.6}, {"feet", 0.95}, {"tail", 1.02}, {"tailthick", 1.22}, {"eyes", 0.85}}, .options = {{"tail", "stump"}, {"skin", "glossy"}}, .colors = {{"coat", "#d0a56a"}, {"shade", "#a97a48"}, {"light", "#ecd4a0"}, {"dark", "#6b452c"}, {"ink", "#5d3d28"}, {"belly", "#f4e7c8"}, {"second", "#c98544"}, {"tongue", "#3f6fd0"}, {"mouth", "#e48c98"}, {"eyes", "#c05a2a"}}, .clips = skink(), .gaits = paced({{"walk", {1.1, 1}}, {"trot", {1.2, 0.95}}, {"slink", {1.25, 0.95}}, {"gallop", {1.6, 0.75}}})}},
      {"devil", {.label = "Thorny devil", .about = "All thorns outside, and inside it eats nothing but ants.", .size = 0.3, .body = {{"head", 0.8}, {"snout", 0.85}, {"jaw", 1.02}, {"neck", 0.72}, {"girth", 1.32}, {"depth", 0.86}, {"trunk", 0.86}, {"legs", 0.86}, {"feet", 0.95}, {"tail", 0.95}, {"tailthick", 0.95}, {"spines", 1.35}}, .options = {{"crest", "thorns"}, {"skin", "thorny"}, {"tail", "stump"}}, .pattern = "blotched", .colors = {{"coat", "#c4683a"}, {"shade", "#9b4a2b"}, {"light", "#eccb84"}, {"dark", "#5c2f20"}, {"ink", "#57301f"}, {"belly", "#f3dfae"}, {"second", "#efc873"}, {"crest", "#efd9a2"}, {"eyes", "#3a2418"}}, .clips = devil(), .gaits = paced({{"walk", {1.2, 0.95}}, {"trot", {1.15, 0.95}}, {"slink", {1.2, 0.95}}, {"gallop", {1.4, 0.85}}})}},
      {"newt", {.label = "Crested newt", .about = "A dragon, as far as the pond is concerned.", .size = 0.2, .body = {{"head", 1.02}, {"snout", 0.8}, {"jaw", 1.06}, {"skull", 0.86}, {"neck", 0.7}, {"girth", 0.86}, {"depth", 0.95}, {"trunk", 1.15}, {"legs", 0.84}, {"feet", 1.05}, {"tail", 1.02}, {"tailthick", 1.05}, {"eyes", 1}, {"spines", 1.3}}, .options = {{"crest", "sail"}, {"tail", "paddle"}, {"feet", "round"}, {"skin", "smooth"}}, .pattern = "dotted", .colors = {{"coat", "#6f7440"}, {"shade", "#454f38"}, {"light", "#a09c5c"}, {"dark", "#1f2622"}, {"ink", "#232a24"}, {"belly", "#f0862a"}, {"second", "#c9dcd6"}, {"crest", "#7f8a52"}, {"eyes", "#e0b23a"}, {"tongue", "#e8a08c"}}, .clips = newt(), .gaits = paced({{"walk", {1.2, 1}}, {"trot", {1.4, 0.95}}, {"slink", {1.45, 0.95}}, {"gallop", {1.7, 0.75}}})}},
      {"firesalamander", {.label = "Fire salamander", .about = "Out only when it rains, shining like patent leather.", .size = 0.26, .body = {{"head", 1.16}, {"snout", 0.74}, {"jaw", 1.14}, {"skull", 0.88}, {"eyes", 1.3}, {"neck", 0.62}, {"girth", 1.02}, {"depth", 0.88}, {"trunk", 1.1}, {"legs", 0.86}, {"feet", 1.05}, {"tail", 1.2}, {"tailthick", 0.96}}, .options = {{"tail", "stump"}, {"feet", "round"}, {"skin", "smooth"}}, .pattern = "blotched", .colors = {{"coat", "#2b2a30"}, {"shade", "#1f1e25"}, {"light", "#3c3a44"}, {"dark", "#141318"}, {"ink", "#141318"}, {"belly", "#3a3842"}, {"second", "#f6c42c"}, {"crest", "#f6c42c"}, {"eyes", "#5a4632"}, {"tongue", "#e8a08c"}}, .clips = newt(), .gaits = paced({{"walk", {1.15, 1}}, {"trot", {1.25, 0.95}}, {"slink", {1.3, 0.95}}, {"gallop", {1.5, 0.8}}})}},
      {"basilisk", {.label = "Basilisk", .about = "Runs over water on two legs and looks as surprised about it as anybody.", .size = 0.55, .body = {{"head", 0.98}, {"snout", 1}, {"neck", 0.9}, {"girth", 0.8}, {"depth", 1.1}, {"legs", 1.28}, {"feet", 1.32}, {"tail", 1.18}, {"tailthick", 0.85}, {"spines", 1.15}}, .options = {{"crest", "sail"}, {"crown", "lobe"}}, .pattern = "striped", .colors = {{"coat", "#4fae6a"}, {"shade", "#2f8a5c"}, {"light", "#a2dc8c"}, {"dark", "#1f5a4a"}, {"ink", "#1c4c3c"}, {"belly", "#dff0b8"}, {"second", "#bfe86a"}, {"crest", "#4fb8a0"}, {"eyes", "#e8b23a"}}, .clips = basilisk()}},
    },
    .skeleton = skeleton,
    .jawOpen = OPEN,
    .lidShut = 86,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"tongue", {"skin", "tongue"}}, {"claw", {"leather", "#3b352c"}}},
    .fine = [](double, double, double z, Kit& k) { return z > k.j("Head")[2] + 0.005 ? 2.0 : 1.0; },
    .manner = {.tail = 0, .graze = 26, .bow = 0.34},
    .gaits = GAITS_OWN(),
    .clips = clipsOf(own(), after, before),
    .wear = wardrobe(),
  };
}

}  // namespace
}  // namespace fx::animals

namespace fx {
void bring_animals_species_lizard() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::lizard());
}
}  // namespace fx
