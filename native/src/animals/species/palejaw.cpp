#include "../canids.h"
#include "../clips/fight.h"
#include "../clips/quadruped.h"
#include "../kit.h"
#include "../paint.h"

/**
 * A monster that hunts in a pack. A plate of bare bone lies over its skull from the nape to the lip, and it is the only pale thing
 * on it: from behind and above it says where the head points. Ears, quills and tail all run the other way.
 */
namespace fx::animals {

namespace {

using namespace canids;
using namespace quadruped_clips;
using A = ClipContext;

/** The bones of a grown one, 80 cm at the withers as they are modelled here: high in front, drawn in at the waist, the head hung forward. */
constexpr YZ HEAD{0.72, 0.47};
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.67, 0}, .loin = {0.67, -0.135}, .hips = {0.655, -0.285}, .chest = {0.665, 0.13},
    .neck = {{0.715, 0.275}, {0.73, 0.345}, {0.73, 0.41}}, .head = HEAD, .jaw = {HEAD[0] - 0.004, HEAD[1] + 0.03},
    .tail = {{0.675, -0.405}, {0.65, -0.495}, {0.615, -0.585}, {0.575, -0.67}, {0.54, -0.755}, {0.515, -0.84}, {0.505, -0.92}},
    .fore = {.x = 0.108, .foot = 0.098, .blade = {0.765, 0.195}, .shoulder = {0.535, 0.325}, .elbow = {0.42, 0.22}, .wrist = {0.165, 0.238}, .ball = {0.03, 0.276}},
    .hind = {.x = 0.098, .foot = 0.105, .hip = {0.59, -0.325}, .knee = {0.4, -0.195}, .hock = {0.225, -0.45}, .ball = {0.03, -0.39}},
    .eye = {0.05, HEAD[0] + 0.046, HEAD[1] + 0.108}, .ear = {{0.054, HEAD[0] + 0.066, HEAD[1] + 0.002}, {0.07, HEAD[0] + 0.094, HEAD[1] - 0.045}, {0.086, HEAD[0] + 0.116, HEAD[1] - 0.115}},
  };
  return q;
}
double headOf(const Traits& t) { return 1.5 * t.body["head"] * (1 + 0.15 * t.toon); }
struct Placed { double hs; QuadJoints j; };
const Placed& placed(const Traits& t) {
  return t.kept.get<Placed>([&] {
    const auto& b = t.body;
    return Placed{headOf(t), shaped(JOINTS(), {.legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = b["tail"], .head = headOf(t), .wide = 0.72 + 0.28 * b["bulk"]})};
  });
}
/** Where the lips part, in the head's units: height and how far ahead. The corner lies under the eye's back edge, so that it gapes. */
constexpr YZ LIP[2] = {{-0.012, 0.058}, {-0.017, 0.262}};
const TailWays& TAIL() { static const TailWays t{.sit = 62, .sitRound = 100, .lie = -12, .curl = 6}; return t; }

/** The quills of its neck: flat blades that lie back, the longest over the withers' front. */
void quills(Kit& k) {
  const double much = k.b("quills");
  const bool mane = k.opt("crest") == "mane";
  if (much < 0.05) return;
  const V3 n1 = k.j("Neck1"), n3 = k.j("Neck3"), bl = k.j("LeftBlade");
  const int N = mane ? 7 : 6;
  for (const double deg : mane ? List<double>{0, 20, -20, 42, -42} : List<double>{0, 17, -17}) for (int i = 0; i < N; i++) {
    const double f = (i + (deg ? 0.5 : 0)) / N, z = lerp(n3[2] + 0.02, bl[2] - 0.11, f), a = (deg * PI) / 180, y = lerp(n3[1], n1[1], min(1.0, f * 1.6)) - 0.02;
    const Opt<Vec3> hit = k.flesh.hit({0, y, z}, {sin(a), cos(a), 0}, 0.5);
    if (!hit) continue;
    const double len = 0.23 * much * (0.45 + 0.55 * sin(PI * min(1.0, 0.18 + 0.8 * f))) * (deg ? (abs(deg) > 25 ? 0.72 : 0.86) : 1), x = sin(a), up = 0.78 - 0.3 * f;
    const auto p = [&](double d, double lift) { return V3{hit->x + x * d * 0.7, hit->y + d * lift, hit->z - d * 0.85}; };
    k.spike("quill", {V3{hit->x - x * 0.012, hit->y - 0.014, hit->z + 0.006}, p(len * 0.5, up), p(len, up * 0.72)}, 0.029 * (0.65 + 0.35 * much), k.skinAt(*hit), {.tip = 0.05, .cols = 6, .flat = 0.42, .steps = 5});
  }
}

Skel skeleton(const Traits& t) { return quadruped(placed(t).j); }

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk"), fur = k.b("fur"), hs = headOf(k.traits), fat = 0.008 * fur;
  f.cell = 0.0135;
  const V3 body = k.j("Body"), loin = k.j("Loin"), hip = k.j("Hips"), chest = k.j("Chest"), arm = k.j("LeftUpperArm"), blade = k.j("LeftBlade");
  const double by = body[1], bz = body[2], ly = loin[1], lz = loin[2], hy = hip[1], hz = hip[2], cy = chest[1], sy = arm[1], sz = arm[2], ey = k.j("LeftForearm")[1], wy = blade[1], wz = blade[2];
  // a keel of a chest to below the elbows, and hardly a waist behind it
  const double keel = min(cy - 0.13, ey - 0.004) - fat;
  const auto deep = [](double top, double low) { return V2{(top + low) / 2, (top - low) / 2}; };
  const auto [y1, r1] = deep(by + 0.088 * w + fat, lerp(keel, by - 0.1, 0.42));
  const auto [y2, r2] = deep(wy + 0.062 * w + fat, keel);
  const auto [y3, r3] = deep(cy + 0.13, keel + 0.05);
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {.p = {0, hy - 0.035, hz - 0.135}, .r = {0.055 * w, 0.072}},
    {.p = {0, hy - 0.02, hz - 0.03}, .r = {0.096 * w + fat, 0.098 + fat, 0.106}},
    {.p = {0, ly + 0.002, lz}, .r = {0.071 * w + fat, 0.078 * w + fat, 0.072 * w + fat}},
    {.p = {0, y1, bz + 0.02}, .r = {0.1 * w + fat, r1}},
    {.p = {0, y2, wz - 0.06}, .r = {0.12 * w + fat, r2}},
    {.p = {0, y3, sz - 0.03}, .r = {0.099 * w + fat, r3}},
    {.p = {0, sy + 0.06, sz + 0.035}, .r = {0.055 * w, 0.075}},
  }, .k = 0.05});
  const V3 n[] = {k.j("Neck1"), k.j("Neck2"), k.j("Neck3")};
  const auto h = k.local("Head", hs);
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Head"}, .keys = {
    {.p = {0, n[0][1] - 0.045, n[0][2] - 0.09}, .r = {0.106 * w + fat, 0.13 * lerp(1, w, 0.45), 0.155 * lerp(1, w, 0.3)}},
    {.p = {0, n[0][1] - 0.03, n[0][2] + 0.01}, .r = {0.1 * w + fat, 0.118 * lerp(1, w, 0.6), 0.138 * lerp(1, w, 0.4)}},
    {.p = {0, n[1][1] - 0.02, n[1][2] + 0.01}, .r = {0.088 * w + fat, 0.096 * lerp(1, w, 0.6), 0.112 * lerp(1, w, 0.4)}},
    {.p = {0, n[2][1] - 0.012, n[2][2] + 0.005}, .r = {0.07 * w + fat, 0.076 * lerp(1, w, 0.5), 0.088}},
    {.p = h(0, 0.022, 0.012), .r = {0.058 * hs, 0.05 * hs}},
  }, .k = 0.05});
  // the skull is a wedge; the plate lies on it like a roof with eaves, over the eyes and down to the lip
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.036, 0.036), .r = {0.068 * hs, 0.052 * hs, 0.08 * hs}, .k = 0.028 * hs});
  f.tube({.part = "muzzle", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.026, 0.065), .r = {0.053 * hs, 0.042 * hs}},
    {.p = h(0, 0.02, 0.13), .r = {0.0415 * hs, 0.034 * hs}},
    {.p = h(0, 0.012, 0.2), .r = {0.034 * hs, 0.027 * hs}},
    {.p = h(0, 0.008, 0.248), .r = {0.0305 * hs, 0.024 * hs}},
  }, .k = 0.02 * hs, .e = 2.6, .cap = 0.6});
  f.tube({.part = "mask", .bones = {"Head"}, .keys = {
    {.p = h(0, 0.076, -0.02), .r = {0.03 * hs, 0.013 * hs}},
    {.p = h(0, 0.083, 0.03), .r = {0.066 * hs, 0.021 * hs}},
    {.p = h(0, 0.08, 0.09), .r = {0.066 * hs, 0.0225 * hs}},
    {.p = h(0, 0.06, 0.145), .r = {0.046 * hs, 0.021 * hs}},
    {.p = h(0, 0.044, 0.205), .r = {0.038 * hs, 0.0195 * hs}},
    {.p = h(0, 0.028, 0.262), .r = {0.033 * hs, 0.021 * hs}},
  }, .k = 0.005 * hs, .e = 3.2, .cap = 0.55});
  f.tube({.part = "jaw", .bones = {"Jaw"}, .keys = {
    {.p = h(0, -0.014, 0.024), .r = {0.053 * hs, 0.034 * hs}},
    {.p = h(0, -0.034, 0.1), .r = {0.042 * hs, 0.029 * hs}},
    {.p = h(0, -0.038, 0.18), .r = {0.033 * hs, 0.0235 * hs}},
    {.p = h(0, -0.036, 0.238), .r = {0.029 * hs, 0.0215 * hs}},
  }, .k = 0.014 * hs, .e = 2.6, .cap = 0.75});
  f.both([&] {
    // the muscle that shuts such a jaw
    f.ball({.part = "head", .bone = "Head", .at = h(0.05, 0.006, 0.026), .r = {0.03 * hs, 0.05 * hs, 0.04 * hs}, .k = 0.022 * hs});
    f.dig({.cut = "socket", .at = h(0.053, 0.047, 0.112), .r = 0.0165 * hs, .k = 0.007 * hs});
    f.crease({h(0.055, 0.03, 0.085), h(0.046, 0.018, 0.14), h(0.036, 0.012, 0.215)}, 0.007 * hs, 0.0035 * hs);
    // a split in the plate from the brow to the side of the nose
    f.crease({h(0.03, 0.105, 0.05), h(0.026, 0.094, 0.1), h(0.03, 0.074, 0.14)}, 0.006 * hs, 0.004 * hs, "mask");
    f.dig({.cut = "nostril", .at = h(0.017, 0.031, 0.283), .r = {0.0055 * hs, 0.009 * hs, 0.012 * hs}, .k = 0.003 * hs});
  });
  f.crease({h(0, 0.108, 0.02), h(0, 0.103, 0.09), h(0, 0.083, 0.145), h(0, 0.066, 0.21)}, 0.009 * hs, -0.0055 * hs, "mask");
  f.mouth({.corner = h(0, LIP[0][0], LIP[0][1]), .tip = h(0, LIP[1][0], LIP[1][1]), .open = 9, .gap = 0.005 * hs});

  legs(k, {.u = 1.34 * (0.85 + 0.15 * w), .paw = 1.22 * k.b("paws"), .bulk = w, .fat = fat});
  // the ribs show where there is little fur over them
  if (fur < 1.2) f.both([&] {
    for (int i = 0; i < 4; i++) {
      const double z = bz + 0.075 - 0.042 * i;
      f.crease({V3{0.07 * w, by + 0.045, z + 0.016}, V3{0.115 * w, by - 0.02, z}, V3{0.085 * w, by - 0.095, z - 0.006}}, 0.011, 0.0042 * (1.3 - fur), "trunk");
    }
  });
  f.finer('y', 0, 0.075, 1.7);
  f.finer('y', h(0, -0.06, 0)[1], h(0, 0.115, 0)[1], 1.9);
  f.finer('z', h(0, 0, 0.04)[2], h(0, 0, 0.29)[2], 1.7);

  const List<Str>& tail = k.skel.roles.tail;
  const V3 end = k.j(tail.back());
  const int T = int(tail.size());
  f.limb("tail", 0.025, [&] {
    List<TubeKey> keys{{.p = {0, hy + 0.005, hz - 0.085}, .r = 0.046}};
    for (int i = 0; i < T; i++) keys.push_back({k.j(tail[i]), lerp(0.036, 0.0155, double(i) / T) + 0.2 * fat});
    keys.push_back({{0, end[1] - 0.008, end[2] - 0.075 * k.b("tail")}, 0.012});
    f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = keys, .k = 0.02});
  });
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Placed& at = placed(t);
  const QuadJoints& j = at.j;
  const bool cold = t.pattern == "cold";
  const RGB &coat = c["coat"], &dark = c["dark"], &bare = cold ? c["cold"] : c["bare"];
  const double hs = at.hs, hy = j.head[0], hz = j.head[1];
  const bool fore = p.part == "foreleg", leg = fore || p.part == "hindleg", paw = p.part == "paw", tail = p.part == "tail", trunk = p.part == "trunk", neck = p.part == "neck", mask = p.part == "mask", face = p.part == "head" || p.part == "muzzle" || p.part == "jaw";
  const double X = abs(p.x) / hs, Y = (p.y - hy) / hs, Z = (p.z - hz) / hs, out = p.nx * p.side, j1 = face || mask ? 0 : jag(p, 0.08, t.seed);
  if (mask) {
    // bone: worn pale along its ridge, stained at the seams and dark under its eaves
    p.set(c["bone"]).mix(coat, 0.3 * edge(noise(p.x, p.y, p.z, 0.05 * hs, 7), 0.62, 0.1)).mix(dark, 0.75 * edge(-p.ny, 0.25, 0.3)).mix(dark, 0.5 * (1 - edge(Z, -0.008, 0.016)));
    if (t.options["scar"] == "across" && p.x > -0.03 * hs) p.mix(dark, 0.9 * (1 - edge(abs(Z - 0.105 + 0.9 * (p.x / hs - 0.02)), 0.0042, 0.003)) * edge(p.x / hs, -0.028, 0.01));
  } else if (face) {
    p.set(dark).mix(coat, 0.55 * (1 - edge(Z, 0.05, 0.05))).mix(bare, 0.5 * (1 - edge(hypot(X - 0.053, Y - 0.04, Z - 0.112), 0.026, 0.008)));
    // the gums show along the lip
    const double lip = lerp(LIP[0][0], LIP[1][0], (Z - LIP[0][1]) / (LIP[1][1] - LIP[0][1]));
    p.mix(bare, 0.85 * (1 - edge(abs(Y - lip), 0.008, 0.004)) * edge(Z, LIP[0][1] - 0.004, 0.01));
  } else {
    const double back = lerp(j.hips[0] + 0.07, j.fore.blade[0] + 0.05, min(1.0, max(0.0, (p.z - j.hips[1]) / (j.fore.blade[1] - j.hips[1])))), high = (p.y - j.fore.elbow[0]) / (back - j.fore.elbow[0]), down = leg ? 1 - p.y / (fore ? j.fore.elbow[0] : j.hind.knee[0]) : 0;
    p.set(coat);
    if (trunk || neck || leg) p.mix(dark, 0.9 * edge(high + 0.24 * j1, neck ? 0.86 : 0.8, 0.05));
    // bars that lean forward as they come down: they too point to where it goes
    if (t.pattern != "plain" && (trunk || (leg && down < 0.1))) p.mix(dark, 0.85 * stripes(p, p.z - 0.55 * abs(high - 0.85) * 0.3, 0.082, 0.36, 0.35, t.seed) * edge(high, 0.3, 0.12));
    if (tail) p.mix(dark, 0.9 * edge(p.round + 34 * j1, 25, 8)).mix(c["flag"], edge(p.s + 0.06 * j1, 0.6, 0.03));
    if (leg) p.mix(dark, 0.88 * edge(down + 0.14 * j1, 0.3, 0.05));
    if (paw) p.set(dark);
    // the bare skin of the belly, the groin and the armpits
    p.mix(bare, trunk ? 0.9 * (1 - edge(high + 0.1 * j1, 0.13, 0.06)) * (1 - edge(p.z, j.fore.elbow[1] - 0.01, 0.05)) : leg ? 0.7 * edge(-out, 0.45, 0.3) * (1 - edge(down, 0.05, 0.1)) : 0);
  }
  if (p.cut == "mouth" && (Z > LIP[1][1] || X > lerp(0.046, 0.026, (Z - LIP[0][1]) / 0.2))) p.cut = {}, p.set(bare);
  if (p.on == "ear") p.set(dark).mix(coat, 0.35);
  if (p.on == "earIn") p.set(cold ? c["cold"] : c["earIn"]);
  if (p.on == "flag") p.set(c["flag"]);
}

void parts(Kit& k) {
  const double hs = headOf(k.traits), fur = k.b("fur"), big = k.b("ears");
  const auto h = k.local("Head", hs);
  const bool cold = k.traits.pattern == "cold";
  eyes(k, {.at = h(0.05, 0.046, 0.108), .r = 0.0165 * hs, .dir = {0.62, 0.02, 1}, .iris = 0.95, .pupil = 0.3, .shape = "slit", .lid = 30, .slant = -24});
  const auto e = [&](double x, double y, double z) { return h(0.054 + x * big, 0.066 + y * big, 0.002 + z * big); };
  k.ear({.line = {h(0.05, 0.056, 0.006), e(0.016, 0.028, -0.042), e(0.032, 0.05, -0.112)}, .face = {0.85, 0.1, 0.55}, .wide = [=](double v) { return 0.027 * big * hs * pow(1 - v, 0.55) * (0.7 + 0.9 * v); }, .cup = 0.6, .thick = 0.011 * hs});
  // teeth like a trap's: long ones with room between them, in two rows that pass each other
  k.teeth({h(0.0275, -0.013, 0.25), h(0.031, -0.0125, 0.16), h(0.044, -0.009, 0.078)}, 8, [=](double f) { return hs * (f < 0.1 ? 0.02 : f < 0.24 ? 0.0075 : 0.0115 - 0.005 * f); }, {0, -1, 0}, "Head");
  k.teeth({h(0.023, -0.0225, 0.24), h(0.0275, -0.0225, 0.155), h(0.039, -0.018, 0.08)}, 7, [=](double f) { return hs * (f < 0.1 ? 0.0165 : 0.0105 - 0.004 * f); }, {0, 1, 0}, "Jaw");
  k.teeth({h(0.004, -0.0135, 0.262), h(0.018, -0.0135, 0.257)}, 2, 0.008 * hs, {0, -1, 0}, "Head");
  k.teeth({h(0.004, -0.0235, 0.252), h(0.016, -0.0235, 0.247)}, 2, 0.007 * hs, {0, 1, 0}, "Jaw");
  k.cord(cold ? "chill" : "tongue", {h(0, -0.017, 0.045), h(0, -0.0205, 0.14), h(0, -0.0225, 0.222)}, Girth{0.0045 * hs, 0.02 * hs}, k.on("Jaw"));
  pawClaws(k, 1.34 * 1.22 * k.b("paws"), 0.024);
  quills(k);
  if (k.opt("horns") == "swept") k.sides([&](int s) { k.spike("horn", {h(0.042 * s, 0.085, 0.055), h(0.068 * s, 0.132, 0.02), h(0.092 * s, 0.158, -0.055), h(0.088 * s, 0.196, -0.125)}, 0.0175 * hs, k.on("Head"), {.rings = 7, .cols = 9}); });
  const auto L = [&](double v) { return v * (0.35 + 0.65 * fur); };
  using Q = const ShagAt&;
  if (fur > 0.15) {
    const ShagOptions o{.wide = 0.028, .thick = 0.42, .droop = 0.1, .points = 4, .gap = 0.045, .rise = 0.2, .vary = 0.4};
    ShagOptions throat = o, trousers = o, wool = o;
    throat.len = L(0.07), throat.way = [] { return Vec3(0, -1, -0.7); };
    k.shag([](Q q) { return q.part == "neck" && q.s > 0.1 && q.s < 0.8 && q.round < 20 ? 0.75 : 0; }, throat);
    trousers.len = L(0.065), trousers.wide = 0.023, trousers.way = [] { return Vec3(0, -1, -0.4); };
    k.shag([](Q q) { return (q.part == "hindleg" && q.s < 0.4 && q.n.z < -0.35) || (q.part == "foreleg" && q.s > 0.2 && q.s < 0.48 && q.n.z < -0.5) ? 0.9 : 0; }, trousers);
    wool.len = L(0.055), wool.way = [] { return Vec3(0, -0.35, -1); };
    if (fur > 1.2) k.shag([](Q q) { return q.part == "trunk" && q.round > -30 ? 0.8 : 0; }, wool);
  }
  // the flag at the end of its tail
  const List<Str>& tail = k.skel.roles.tail;
  const double T = k.b("tail");
  for (int i = 0; i < 4; i++) {
    const Str& b = tail[tail.size() - 4 + i];
    const V3 q = k.j(b);
    for (const auto& [x, y] : {V2{0, 1}, V2{0.9, 0.35}, V2{-0.9, 0.35}, V2{0.6, -0.7}, V2{-0.6, -0.7}}) k.lock({q[0] + 0.008 * x, q[1] + 0.008 * y, q[2] - 0.02}, {0.42 * x, 0.42 * y, -1}, {.len = (0.13 + 0.022 * i) * T, .wide = 0.036 * (0.6 + 0.4 * T), .thick = 0.4, .flat = {y, -x, 0}, .skin = k.on(b), .points = 5, .on = "flag"});
  }
}

/** Its mouth is its weapon: it opens further than any other's. */
OwnClips gape() {
  const AttackDef bite = ATTACKS().at("Bite");
  AttackDef d = bite;
  d.wind = [bite](APose& p, double k, const A& a) { bite.wind(p, k, a); p.jaw(16 * k); };
  d.strike = [bite](APose& p, double t, const A& a) { bite.strike(p, t, a); p.jaw(16 * (1 - ramp(t, 0, 0.1)) + 14 * hold(t, 0.02, 0.06, 0.09, 0.13)); };
  return attack("Bite", d);
}
/** The lead's leap, held to six metres. */
OwnClips leap() {
  AttackDef d = ATTACKS().at("Leap");
  d.speed = 10.4;
  return attack("Leap", d);
}
OwnClips clips() {
  OwnClips all = canidClips(TAIL());
  all.take(fights({"Bite", "Lunge", "Leap", "Charge"})).take(gape()).take({
    {"PackHowl", own("Call the pack", "voice", 3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // a breath with the head drawn in, then up and back with the throat open, quills on end; two seconds of it, and down again
      const double breath = hold(t, 0.05, 0.3, 0.36, 0.6), k = keys(t, {{0.3, 0}, {0.66, 1.06}, {0.85, 0.98}, {2.4, 1.02}, {2.9, 0.06}, {3, 0}}), note = hold(t, 0.48, 0.64, 2.35, 2.6);
      p.neck({.up = -16 * breath + 44 * k}).head({.up = -10 * breath + 28 * k + 0.8 * wave(t * 7) * note, .tilt = 3 * wave(t * 0.7) * note});
      p.y += -0.05 * breath + 0.02 * k;
      p.up += -3 * breath + 7 * k;
      p.z -= 0.06 * k;
      p.spine({.arch = 9 * breath - 10 * k});
      p.shift("F", {.out = 0.05 * k});
      p.jaw(8 * breath + 34 * note + 3 * wave(t * 5) * note);
      p.ears({.back = 26 * k});
      p.tail({.up = 20 * k + 4 * wave(t * 3) * note});
      p.blink(0.6 * note);
    }, {.tempo = false, .marks = {{"howl", 0.56}, {"end", 2.4}}})},
    // (its haunch is broad: it lies on it, not in the ground)
    {"Die", over("Die", [](APose& p, double t, double u) { p.sink -= 0.022 * ramp(t, 0.3, 0.9) + 0.006 * sin(PI * u); p.leg("HR", {.splay = -15 * ramp(t, 0.1, 0.8)}); })},
    {"Dead", over("Dead", [](APose& p) { p.sink -= 0.022; p.leg("HR", {.splay = -15}); })},
    {"Sneak", over("Sneak", [](APose& p, double, double, const A& a) { p.neck({.up = -10}).head({.up = 8}); p.tail({.up = -8 - 0.3 * orElse(a.manner.tail, 0.0)}); })},
  });
  return all;
}

SpeciesDef palejaw() {
  return {
    .id = "palejaw",
    .label = "Palejaw",
    .about = "A monster that hunts in a pack: a plate of bare bone for a face, jaws that open to behind the eyes, and quills laid back over high shoulders.",
    .group = "tales",
    .plan = "quadruped",
    .scale = 1.22,
    .sliders = {
      {"legs", {"Legs", 0.7, 1.25}},
      {"trunk", {"Length", 0.8, 1.2}},
      {"bulk", {"Bulk", 0.7, 1.6}},
      {"neck", {"Neck", 0.6, 1.4}},
      {"head", {"Head", 0.75, 1.4}},
      {"ears", {"Ears", 0.5, 2}},
      {"paws", {"Paws", 0.7, 1.6}},
      {"tail", {"Tail", 0.4, 1.2}},
      {"quills", {"Quills", 0, 2}},
      {"fur", {"Fur", 0, 1.6}},
    },
    .options = {
      {"crest", {"Crest", {"ridge", "mane"}}},
      {"horns", {"Horns", {"none", "swept"}}},
      {"scar", {"Scar", {"none", "across"}}},
    },
    // `cold`: no blood in it. Its gums, its tongue and the bare skin of its belly are bluish
    .patterns = {"barred", "plain", "cold"},
    .shapedBy = {"pattern"},
    .colors = {{"coat", "#6a5a50"}, {"dark", "#2c2625"}, {"bone", "#ece0c4"}, {"bare", "#b0695c"}, {"cold", "#7f93ad"}, {"flag", "#9a452c"}, {"quill", "#39302d"}, {"horn", "#cdbd98"}, {"eyes", "#f2b52c"}, {"earIn", "#8d5a50"}, {"gum", "#c4565c"}},
    .breeds = {
      {"grown", {.label = "Grown", .about = "One of the pack: a metre at the shoulder, made to run a straight line fast and to leap."}},
      {"yearling", {.label = "Yearling", .about = "Half grown and hunting already: all leg, narrow in the chest, with paws and ears it has yet to grow into, and hardly a quill.", .size = 0.74, .body = {{"legs", 1.13}, {"trunk", 0.9}, {"bulk", 0.76}, {"neck", 0.92}, {"head", 1.06}, {"ears", 1.65}, {"paws", 1.36}, {"tail", 0.8}, {"quills", 0.36}, {"fur", 0.75}}, .colors = {{"coat", "#a08462"}, {"dark", "#54433a"}, {"bone", "#e9dcc0"}, {"flag", "#b8693c"}, {"quill", "#6a5344"}}}},
      {"lead", {.label = "Lead", .about = "The one the others follow: a head taller, heavy in the neck, with horns swept back from the brow, a mane of pale quills and an old scar.", .size = 1.4, .body = {{"legs", 0.95}, {"bulk", 1.32}, {"neck", 0.96}, {"head", 1.1}, {"ears", 0.78}, {"paws", 1.12}, {"quills", 1.55}, {"fur", 1.1}}, .options = {{"crest", "mane"}, {"horns", "swept"}, {"scar", "across"}}, .colors = {{"coat", "#3f383a"}, {"dark", "#1d191b"}, {"flag", "#b04a28"}, {"quill", "#d9cba8"}}, .clips = leap()}},
      {"young", {.label = "Young", .about = "Round and woolly, all head and paws. It keeps behind the others and runs.", .size = 0.52, .body = {{"legs", 0.86}, {"trunk", 0.82}, {"bulk", 1.18}, {"neck", 0.72}, {"head", 1.32}, {"ears", 1.3}, {"paws", 1.38}, {"tail", 0.6}, {"quills", 0}, {"fur", 1.45}}, .colors = {{"coat", "#b59a76"}, {"dark", "#6b5646"}, {"bone", "#f1e7d0"}, {"flag", "#c07a48"}}, .manner = {.bow = 0.7},
        .clips = {{"DieRunning", over("DieRunning", [](APose& p, double t) { for (const char* id : {"FL", "FR"}) p.legs[id].free *= 1 - 0.8 * hold(t, 0.2, 0.34, 0.5, 0.75); })}}, .gaits = {{"gallop", {.stride = 4, .flex = {50, 34}, .curl = 48, .tip = 30}}, {"slink", {.curl = 18, .carry = -0.36}}}}},
    },
    .skeleton = skeleton,
    .jawOpen = 9,
    .lidShut = 104,
    .flesh = flesh,
    .paint = paint,
    .parts = parts,
    .under = {.body = {{"quills", 0}}},
    .channels = {{"eyeWhite", {"eye", "#2a1d18"}}, {"quill", {"leather", "quill"}}, {"tongue", {"skin", "gum"}}, {"chill", {"skin", "cold"}}, {"claw", {"leather", "#26201e"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 && y > k.j("Head")[1] - 0.12 ? 2.0 : 1.0; },
    .manner = {.neck = -6, .head = -4, .tail = 8, .tailRun = 14, .wag = 4, .wagRate = 0.3, .graze = 62, .bow = 0.92},
    .gaits = {{"gallop", {.stride = 4.75}}, {"trot", {.stride = 2.4}}, {"slink", {.stride = 2.08, .lift = {0.11, 0.12}, .flex = {100, 16}, .curl = 30, .carry = -0.46}}},
    .clips = clips(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_palejaw() {
  bring_animals_clips_quadruped();
  animals::registerSpecies(animals::palejaw());
}
}  // namespace fx
