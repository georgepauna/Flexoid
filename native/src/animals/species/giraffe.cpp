#include <mutex>

#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../clips/quadruped.h"
#include "../gait.h"
#include "../kit.h"
#include "../longnecks.h"
#include "../paint.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace quadruped_clips;
using namespace longnecks;

/** A giraffe's bones as it stands, in units of 2.75 m: 1.06 at the withers, and the head as high again as the back is long and more. */
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.845, -0.04}, .loin = {0.82, -0.155}, .hips = {0.795, -0.26}, .chest = {0.87, 0.1},
    .neck = {{0.905, 0.195}, {1.0, 0.283}, {1.11, 0.345}, {1.225, 0.388}, {1.34, 0.42}, {1.452, 0.448}, {1.558, 0.478}}, .head = {1.645, 0.51}, .jaw = {1.62, 0.54},
    .tail = {{0.828, -0.37}, {0.772, -0.41}, {0.68, -0.428}, {0.585, -0.433}, {0.49, -0.433}, {0.4, -0.429}},
    .fore = {.x = 0.082, .foot = 0.068, .blade = {0.95, 0.15}, .shoulder = {0.745, 0.23}, .elbow = {0.65, 0.15}, .wrist = {0.365, 0.16}, .ball = {0.08, 0.152}},
    .hind = {.x = 0.078, .foot = 0.068, .hip = {0.765, -0.275}, .knee = {0.62, -0.19}, .hock = {0.36, -0.342}, .ball = {0.08, -0.322}},
  };
  return q;
}
constexpr double SLOPE = 34, OPEN = 8;
constexpr V3 EYE{0.0455, 0.034, 0.088}, LOOK{0.93, 0.08, 0.38};
double headOf(const Traits& t) { return 1.34 * t.body["head"] * (1 + 0.16 * t.toon); }
/** What lies ahead of the eyes goes with the length of the muzzle. */
double far(double z, double m) { return z < 0.1 ? z : 0.1 + (z - 0.1) * m; }
/** The ear out to the side under the horns, in the head's own measures. */
List<V3> earLine(const Traits& t) { const double e = t.body["ears"]; return {{0.042, 0.04, 0.012}, {0.042 + 0.055 * e, 0.052, -0.004}, {0.042 + 0.128 * e, 0.052, -0.004}}; }

/** Its forelegs spread, its neck like a pump handle. */
const Ways& WAYS() {
  static const Ways w{.graze = {.pitch = -34, .bow = 15, .curve = 16, .apart = 0.14}, .nod = {7, 6, 16, 24}, .side = 5, .aside = 1};
  return w;
}

// ---- its bones and its body --------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const auto& b = t.body;
  const double m = b["muzzle"];
  return longneck(JOINTS(), {.legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = b["tail"], .head = headOf(t), .wide = 0.75 + 0.25 * b["bulk"], .slope = SLOPE, .jaw = {0, -0.012, 0.062}, .eye = EYE, .ear = earLine(t), .lips = {0, -0.03, far(0.258, m)},
    .tongue = {{0, -0.0225, far(0.13, m)}, {0, -0.0255, far(0.165, m)}, {0, -0.0275, far(0.195, m)}, {0, -0.0285, far(0.225, m)}}});
}

/** The horns: two knobs of bone under the skin, thicker and bare on a bull; or broad ones, like hands. */
void horns(Kit& k) {
  Flesh& f = k.flesh;
  const Body& body = bodyOf(k.skel);
  const HeadFrame& h = body.h;
  const double hs = body.hs, g = k.b("horns");
  const Str kind = k.opt("horns");
  if (kind == "none") return;
  const bool bald = kind == "bald";
  const double r = (bald ? 0.0155 : 0.0125) * hs;
  const auto tip = [&](double v) { return hornAt(k, v); };
  if (kind != "broad") f.both([&] { f.tube({.part = "horn", .bones = {"Head"}, .keys = {{tip(0), r * 1.25}, {tip(0.5), r}, {tip(0.88), r * 0.98}, {tip(1), r * (bald ? 1.3 : 1.12)}}, .k = 0.012 * hs}); });
  else f.both([&] {
    // the palm of it stands across the head, with a thumb before and three fingers along its edge
    f.tube({.part = "horn", .bones = {"Head"}, .keys = {
      {h(0.024, 0.045, 0.0), {0.021 * hs, 0.024 * hs}},
      {h(0.05, 0.075 + 0.02 * g, -0.018), {0.015 * hs, 0.022 * hs}},
      {h(0.085, 0.09 + 0.06 * g, -0.03), {0.011 * hs, 0.037 * hs * g}},
      {h(0.115 * (0.7 + 0.3 * g), 0.1 + 0.11 * g, -0.03), {0.0095 * hs, 0.041 * hs * g}},
      {h(0.125 * (0.7 + 0.3 * g), 0.1 + 0.155 * g, -0.022), {0.0085 * hs, 0.022 * hs * g}},
    }, .k = 0.014 * hs, .side = {0, 0.25, 1}});
    for (const auto& [a, b, c, d] : {V4{0.095, 0.12, 0.165, 0.135}, V4{0.12, 0.17, 0.185, 0.205}, V4{0.1, 0.19, 0.115, 0.265}})
      f.tube({.part = "horn", .bones = {"Head"}, .keys = {{h(a * (0.7 + 0.3 * g), 0.1 + (b - 0.1) * g, -0.028), 0.011 * hs}, {h(c * (0.7 + 0.3 * g), 0.1 + (d - 0.1) * g, -0.012), 0.0075 * hs}}, .k = 0.01 * hs});
    f.tube({.part = "horn", .bones = {"Head"}, .keys = {{h(0.029, 0.052, 0.07), 0.0125 * hs}, {h(0.034, 0.08, 0.075), 0.0085 * hs}, {h(0.036, 0.096, 0.082), 0.0055 * hs}}, .k = 0.012 * hs});
  });
  if (bald) f.ball({.part = "horn", .bone = "Head", .at = h(0, 0.052, 0.088), .r = {0.021 * hs, 0.026 * hs * g, 0.03 * hs}, .k = 0.018 * hs, .turn = {SLOPE - 10, 0, 0}});
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const double w = k.b("bulk");
  const Body& body = bodyOf(k.skel);
  const HeadFrame& h = body.h;
  const double hs = body.hs;
  const auto z = [&](double v) { return far(v, k.b("muzzle")); };
  const V3 b = k.j("Body"), l = k.j("Loin"), hip = k.j("Hips"), c = k.j("Chest"), sh = k.j("LeftUpperArm");
  const double by = b[1], bz = b[2], ly = l[1], lz = l[2], hy = hip[1], hz = hip[2], cy = c[1], cz = c[2], sy = sh[1], sz = sh[2];
  f.cell = 0.0145;
  // the trunk: deep and narrow before, sloping away behind
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {{0, hy + 0.0, hz - 0.09}, {0.062 * w, 0.07, 0.07}},
    {{0, hy - 0.012, hz - 0.02}, {0.1 * w, 0.1, 0.104}},
    {{0, ly - 0.02, lz}, {0.118 * w, 0.11, 0.12 * w}},
    {{0, by - 0.022, bz + 0.02}, {0.131 * w, 0.134, 0.152 * w}},
    {{0, cy - 0.028, cz}, {0.126 * w, 0.17, 0.175 * w}},
    {{0, cy - 0.03, cz + 0.09}, {0.1 * w, 0.17, 0.162 * w}},
    {{0, cy - 0.04, cz + 0.155}, {0.066 * w, 0.115, 0.122 * w}},
  }, .k = 0.05, .e = 2.2, .cap = 0.7});
  // the withers, the highest of the back, and the keel of the breast
  f.ball({.part = "trunk", .bone = "Chest", .at = {0, cy + 0.118, cz + 0.015}, .r = {0.044, 0.062, 0.115}, .k = 0.07, .turn = {-14, 0, 0}});
  f.ball({.part = "trunk", .bone = "Chest", .at = {0, sy - 0.035, sz + 0.03}, .r = {0.056 * w, 0.075, 0.05}, .k = 0.05});

  // the neck: seven bones of it, as every beast has, only longer
  const List<Str>& neck = k.skel.roles.neck;
  const List<V3> n = mapped(neck, [&](const Str& e) { return k.j(e); });
  const double thick = 0.7 + 0.3 * w, ry = n[1][1] - n[0][1], rz = n[1][2] - n[0][2];
  constexpr double girth[] = {0.128, 0.1, 0.081, 0.069, 0.0615, 0.0575, 0.0555}, flat[] = {0.86, 0.8, 0.74, 0.72, 0.72, 0.73, 0.75};
  List<TubeKey> keys{{{0, n[0][1] - 0.65 * ry, n[0][2] - 0.65 * rz - 0.015}, {0.108 * w, 0.15}}};
  for (int i = 0; i < int(n.size()); i++) keys.push_back({{0, n[i][1], n[i][2] - 0.012 * (1 - i / 6.0)}, {girth[i] * flat[i] * thick, girth[i] * thick}});
  keys.push_back({h(0, 0.006, 0.0), {0.0365 * hs, 0.041 * hs}});
  f.tube({.part = "neck", .bones = listOf<Str>("Chest", neck, "Head"), .keys = keys, .k = 0.05});

  // the head: a narrow wedge, domed at the brow, with lips that hang over
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.016, 0.03), .r = {0.044 * hs, 0.05 * hs, 0.056 * hs}, .k = 0.03 * hs, .turn = {SLOPE, 0, 0}});
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {h(0, 0.018, 0.06), {0.0425 * hs, 0.038 * hs, 0.044 * hs}},
    {h(0, 0.01, z(0.12)), {0.0315 * hs, 0.0285 * hs, 0.037 * hs}},
    {h(0, -0.001, z(0.175)), {0.0255 * hs, 0.0225 * hs, 0.029 * hs}},
    {h(0, -0.007, z(0.222)), {0.029 * hs, 0.0235 * hs, 0.026 * hs}},
  }, .k = 0.028 * hs, .e = 2.3, .cap = 0.8});
  f.ball({.part = "muzzle", .bone = "Head", .at = h(0, -0.0145, z(0.243)), .r = {0.031 * hs, 0.0215 * hs, 0.0245 * hs}, .k = 0.02 * hs, .turn = {SLOPE + 14, 0, 0}});
  f.ball({.part = "muzzle", .bone = "Jaw", .at = h(0, -0.0395, z(0.218)), .r = {0.0235 * hs, 0.0135 * hs, 0.033 * hs}, .k = 0.014 * hs, .turn = {SLOPE, 0, 0}});
  f.tube({.part = "muzzle", .bones = {"Jaw"}, .keys = {{h(0, -0.028, 0.105), {0.021 * hs, 0.014 * hs}}, {h(0, -0.033, z(0.155)), {0.0195 * hs, 0.0125 * hs}}, {h(0, -0.038, z(0.2)), {0.0185 * hs, 0.0115 * hs}}}, .k = 0.012 * hs});
  f.both([&] {
    f.ball({.part = "head", .bone = "Head", .at = h(0.022, -0.012, 0.07), .r = {0.019 * hs, 0.036 * hs, 0.046 * hs}, .k = 0.022 * hs, .turn = {SLOPE, 0, 0}});
    // the eye stands out of the side of the head: it sees behind itself
    f.ball({.part = "head", .bone = "Head", .at = h(0.036, 0.034, 0.083), .r = {0.0185 * hs, 0.0195 * hs, 0.028 * hs}, .k = 0.014 * hs, .turn = {SLOPE, 0, 0}});
    f.ball({.part = "muzzle", .bone = "Head", .at = h(0.0165, 0.004, z(0.234)), .r = {0.0115 * hs, 0.0105 * hs, 0.018 * hs}, .k = 0.01 * hs, .turn = {SLOPE, 0, 0}});
    f.dig({.cut = "nostril", .at = h(0.0195, 0.0085, z(0.2415)), .r = {0.0036 * hs, 0.0085 * hs, 0.012 * hs}, .k = 0.004 * hs, .turn = {SLOPE + 20, 0, 42}});
    f.crease({h(0.046, 0.012, 0.1), h(0.036, 0.0, z(0.135)), h(0.027, -0.008, z(0.18))}, 0.008 * hs, 0.0035 * hs);
    f.crease({h(0.047, 0.03, 0.115), h(0.034, 0.018, z(0.15)), h(0.024, 0.01, z(0.2))}, 0.007 * hs, -0.003 * hs);
    f.crease({h(0.042, -0.01, 0.02), h(0.04, -0.04, 0.05), h(0.036, -0.045, 0.09)}, 0.009 * hs, 0.005 * hs);
  });
  f.mouth({.corner = h(0, -0.0215, z(0.158)), .tip = h(0, -0.029, z(0.275)), .open = OPEN, .gap = 0.0056 * hs, .sag = 0.002 * hs});
  horns(k);

  legs(k, {.arm = 0.8 + 0.2 * w, .thigh = 0.8 + 0.2 * w, .thin = 0.85 + 0.15 * w, .knee = k.b("knees") * 1.5, .foot = 1.25});
  f.both([&] {
    // the shoulder blade under the skin, the point of the hip, the ribs, and the groove along the neck
    f.ball({.part = "trunk", .at = {0.066 * w, cy + 0.05, cz + 0.05}, .r = {0.044, 0.12, 0.06}, .k = 0.07, .turn = {-16, 0, 18}});
    f.ball({.part = "trunk", .at = {0.082 * w, hy + 0.07, hz + 0.045}, .r = {0.026, 0.024, 0.04}, .k = 0.045});
    for (int i = 0; i < 4; i++) { const double v = bz + 0.06 - i * 0.045; f.crease({{0.11 * w, by + 0.03, v + 0.02}, {0.14 * w, by - 0.06, v}, {0.13 * w, by - 0.14, v - 0.02}}, 0.012, -0.0035); }
    const auto side = [&](int i, double s, double d) -> V3 { return {girth[i] * flat[i] * thick * s, n[i][1] - 0.3 * girth[i] * d, n[i][2] + 0.9 * girth[i] * d}; };
    f.crease({side(6, 0.95, 0.2), side(5, 0.95, 0.35), side(3, 0.95, 0.45), side(1, 0.95, 0.5), side(0, 0.95, 0.6)}, 0.011, 0.006);
    f.crease({side(5, 1, -0.3), side(3, 1, -0.35), side(1, 1, -0.3), side(0, 1, -0.2)}, 0.012, -0.0035);
  });
  const List<Str>& tail = k.skel.roles.tail;
  const V3 end = k.j(tail.back());
  f.limb("tail", 0.022, [&] {
    List<TubeKey> keys{{{0, hy + 0.045, hz - 0.075}, 0.026}};
    for (int i = 0; i < int(tail.size()); i++) keys.push_back({k.j(tail[i]), 0.0215 - 0.0021 * i});
    keys.push_back({{0, end[1] - 0.07 * k.b("tail"), end[2] + 0.002}, 0.0105});
    f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = keys, .k = 0.02});
  });
  f.finer('y', h(0, -0.05, z(0.28))[1], h(0, 0.16, -0.03)[1], 1.8);
}

// ---- its coat ----------------------------------------------------------------------------------------------------------------------------------
/** The nets that have been spread over one body, by their seeds: they take a while. */
class Nets {
  std::mutex one;
  std::map<double, std::shared_ptr<const Net>> by;
 public:
  std::shared_ptr<const Net> of(const List<Strewn>& places, double seed) {
    const std::lock_guard lock(one);
    auto& net = by[seed];
    if (!net) net = std::make_shared<const Net>(places, seed, 3);
    return net;
  }
};
/** What the paint keeps of a giraffe: where its joints are, and the places its patches can grow round. */
struct Coat { V3 h{}; double hs = 1, knee = 0, hock = 0, elbow = 0; V3 hip{}; List<Strewn> places; std::shared_ptr<Nets> nets; };

struct Where { bool head, leg; double along, up, ax, shin, wild, m; };
/** The forest cousin: velvet, pale cheeks, barred haunches, and white stockings with a garter. */
void okapi(Spot& p, const Rec<RGB>& c, const Coat& b, const Where& o) {
  const double wild = o.wild;
  const RGB &net = c["net"], &dark = c["dark"];
  p.set(c["coat"]).mix(dark, 0.6 * edge(p.ny + wild, 0.45, 0.3));
  if (o.leg) {
    const bool hind = p.part == "hindleg";
    const double top = hind ? b.hip[1] + 0.06 : b.elbow + 0.03, y = p.y + 0.03 * wild + (hind ? 0.12 : 0.05) * (p.z - (hind ? b.hip[2] : 0)), bar = stripes(p, y, hind ? 0.034 : 0.028, 0.46 * edge(top - p.y, 0, 0.05), 0.32, 3);
    if (p.y > o.shin + 0.035) p.mix(net, bar * (hind ? edge(-p.z, -b.hip[2] - 0.13, 0.02) : 1));
    else p.set(net).mix(dark, max(edge(p.y, o.shin - 0.045, 0.008) * edge(p.y, o.shin + 0.02, -0.008), 1 - edge(p.y, 0.105, 0.008), edge(p.y, o.shin - 0.05, 0.02) * edge(-p.nz, 0.7, 0.2)));
  } else if (p.part == "trunk") p.mix(net, edge(-p.z, -b.hip[2] + 0.03, 0.02) * stripes(p, p.y + 0.12 * p.z, 0.034, 0.46 * edge(b.hip[1] + 0.05 - p.y, 0, 0.05), 0.32, 3));
  if (o.head || (p.part == "neck" && p.y > b.h[1] - (0.085 + 0.05 * wild) * b.hs)) {
    const double cheek = edge(o.along + 0.04 * wild, -0.01, 0.01) * edge(0.045 - o.up - 0.12 * max(0.0, o.along - 0.09), 0.012, 0.008) * (1 - edge(o.along + 0.04 * wild, far(0.17, o.m), 0.012));
    if (o.head) p.set(c["coat"]);
    p.mix(c["muzzle"], edge(o.along, far(0.12, o.m), 0.04)).mix(c["light"], cheek * edge(o.ax, 0.012, 0.006));
  }
}
/** Brown patches with pale lines between them, each grown round a place of its own. */
void netted(Spot& p, const Rec<RGB>& c, const Traits& t, const Coat& b, const Where& o, double low, double inner) {
  const Str& pat = t.pattern;
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"];
  const double seed = t.seed, wild = o.wild;
  const bool star = pat == "star", torn = pat == "jagged" || star, pale = pat == "pale";
  p.set(c["net"]);
  const auto net = b.nets->of(b.places, seed);
  // (leaves and stars: the lines between the patches run astray, and bite into them)
  const double g0 = p.part == "trunk" ? 0.1 : 0.05;
  const auto bend = [&](double d, int n) { return (torn ? g0 * 0.34 * (noise(p.x, p.y, p.z, g0 * 0.42, seed + n) - 0.5) + g0 * 0.16 * (noise(p.x, p.y, p.z, g0 * 0.17, seed + n + 5) - 0.5) : 0) + d; };
  if (const auto spot = net->on(bend(p.x, 1), bend(p.y, 2), bend(p.z, 3))) {
    const double g = spot->gap, arms = 5 + floor(spot->id * 3), turn = atan2(spot->y, abs(p.nx) > 0.6 ? spot->z : spot->x) * arms + spot->id * 20;
    double line = 0.0046 + 0.0014 * noise(p.x, p.y, p.z, 0.03, seed);
    if (pat == "jagged") line = g * (0.075 + 0.08 * (0.5 + 0.5 * sin(turn)) * edge(spot->d, g * 0.16, g * 0.2));
    if (star) line = g * (0.07 + 0.17 * (0.5 + 0.5 * sin(turn)) * edge(spot->d, g * 0.1, g * 0.3));
    if (pale) line = g * (0.085 + 0.05 * wild);
    const double v = edge(spot->edge, line, pale ? 0.006 : 0.0022), stocking = star || pale ? edge(p.y + 0.06 * wild, o.shin * (star ? 0.94 : 0.6), 0.02) : 1;
    // darker in the middle, as if the paint had run together there
    p.mix(coat, v * (o.leg ? stocking * (1 - 0.8 * inner * edge(p.y, o.shin, 0.04)) : 1) * (1 - 0.9 * edge(low + 0.6 * wild, 0.55, 0.12)));
    p.mix(dark, 0.5 * v * (o.leg ? stocking : 1) * (1 - low) * edge(spot->edge + 0.012 * wild, g * (torn ? 0.2 : 0.17), g * (torn ? 0.12 : 0.26)));
    if (o.leg) p.mix(light, 1 - stocking);
  }
  p.mix(light, 0.8 * edge(low + 0.5 * wild, 0.6, 0.15));
  if (p.part == "tail") p.mix(c["net"], edge(p.s, 0.3, 0.15)).mix(coat, 0.5);
  if (o.head) {
    // small spots on the cheeks that run out towards the lips
    const double face = edge(o.along + 0.05 * wild, far(0.085, o.m), 0.05) * edge(o.up, -0.03, 0.02), brow = edge(o.up, 0.03, 0.02) * edge(o.along, 0.0, 0.03);
    p.mix(c["muzzle"], max(face, 0.75 * brow, 0.55 * edge(o.along, far(0.05, o.m), 0.05)));
  }
}
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Coat* const known = recall<Coat>(t);
  if (!known) return;
  const Coat& b = *known;
  const Str &pat = t.pattern, &horn = t.options["horns"];
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"];
  const bool leg = p.part == "foreleg" || p.part == "hindleg", head = p.part == "head" || p.part == "muzzle" || p.part == "horn";
  const double seed = t.seed, wild = noise(p.x, p.y, p.z, 0.05, seed + 40) - 0.5;
  // the head by its own line
  const double s = sin(SLOPE * PI / 180), q = cos(SLOPE * PI / 180), qy = (p.y - b.h[1]) / b.hs, qz = (p.z - b.h[2]) / b.hs, up = qy * q + qz * s, along = qz * q - qy * s, m = t.body["muzzle"], ax = abs(p.x) / b.hs;
  // (all of its hair is `lock`, so that it lies flat under whatever it wears)
  if (p.on == "lock") return void(p.set(p.part == "tail" || p.part == "horn" ? c["tuft"] : c["mane"]));
  const double low = p.part == "trunk" ? p.under(-58, 16) * edge(-p.ny, 0.4, 0.3) : 0, shin = p.part == "foreleg" ? b.knee : p.part == "hindleg" ? b.hock : -1, inner = leg ? edge(-p.side * p.nx, 0.45, 0.2) : 0;
  const Where o{head, leg, along, up, ax, shin, wild, m};
  if (pat == "okapi") okapi(p, c, b, o);
  else if (pat == "plain") {
    p.set(coat).mix(dark, 0.55 * edge(p.ny + 0.6 * wild, 0.62, 0.2) * (head || leg ? 0 : 1)).mix(light, 0.85 * edge(low + 0.5 * wild, 0.5, 0.2));
    if (p.part == "neck" || p.part == "trunk") p.mix(dark, 0.28 * edge(cloud(p.x, p.y, p.z, 0.1, seed), 0.6, 0.06));
    if (leg) p.mix(dark, 0.75 * (1 - edge(p.y + 0.05 * wild, shin * 1.05, 0.04))).mix(light, 0.7 * inner * edge(p.y, shin, 0.05));
    if (p.part == "tail") p.mix(dark, edge(p.s, 0.4, 0.3));
  } else netted(p, c, t, b, o, low, inner);
  if (head && pat != "okapi") p.mix(light, 0.5 * edge(-up, 0.03, 0.03) * (1 - edge(along, far(0.2, m), 0.02)));
  if (p.part == "horn") {
    const bool broad = horn == "broad", tufted = horn == "tufted";
    p.set(c["horn"]).mix(c["tuft"], broad ? 0 : edge(up, 0.052 + (tufted ? 0.066 : 0.058) * t.body["horns"], 0.006) * (tufted ? 1 : 0.65));
    p.mix(light, broad ? 0.45 * edge(noise(p.x, p.y, p.z, 0.02, seed), 0.55, 0.1) : 0);
  }
  if (head && p.part != "horn") p.mix(c["nose"], 0.55 * edge(along + 0.01 * wild, far(0.232, m), 0.012));
  if (p.on == "ear") p.set(pat == "okapi" ? coat : c["muzzle"]).mix(pat == "okapi" ? dark : coat, 0.4);
  if (p.on == "earIn") p.set(c["earIn"]);
  if (leg && p.y < 0.05) p.mix(c["hoof"], 1 - edge(p.y, 0.045, 0.006));
}

// ---- what is not its skin ----------------------------------------------------------------------------------------------------------------------
/** Lashes on the upper lids, long and turned up. */
void lashes(Kit& k, const V3& at, double r, const V3& dir, double hs, double len) {
  k.sides([&](int s, const Str& side) {
    const Vec3 z = Vec3(dir[0] * s, dir[1], dir[2]).normalize(), x = Vec3(0, 1, 0).cross(z).normalize(), y = Vec3().crossVectors(z, x);
    const double R = r * (1 + 0.12 * k.traits.toon) * 1.08;
    for (int i = 0; i < 6; i++) {
      const double w = ((i - 2.5) * 23 * PI) / 180, e = (40 * PI) / 180;
      const Vec3 d = x.clone().multiplyScalar(sin(w)).addScaledVector(z, cos(w) * cos(e)).addScaledVector(y, cos(w) * sin(e));
      k.lock(Vec3(at[0] * s, at[1], at[2]).addScaledVector(d, R * 0.96), d.clone().addScaledVector(y, 0.2), {.len = len * hs, .wide = 0.0025 * hs, .droop = -0.4, .skin = k.on(side + "Lid"), .points = 3, .sink = "lash"});
    }
  });
}

/** The short standing mane, the tufts on the horns, and the tassel of the tail. */
void hair(Kit& k, const HeadFrame& h, double hs) {
  const List<Str> &neck = k.skel.roles.neck, &tail = k.skel.roles.tail;
  const double m = k.b("mane"), long_ = k.b("tail");
  const V3 last = k.j(tail.back());
  if (m > 0.05) {
    const List<V3> line = listOf<V3>(k.j("Chest"), mapped(neck, [&](const Str& b) { return k.j(b); }), h(0, 0.02, 0.01));
    const auto skin = k.chain(listOf<Str>("Chest", neck, "Head"));
    const int total = static_cast<int>(line.size()) - 1, N = static_cast<int>(round(26 * (0.5 + 0.5 * k.b("neck")))) + 14;
    for (int i = 0; i < N; i++) {
      const double f = 1.0 + (total - 1.0) * (double(i) / (N - 1));
      const int a = static_cast<int>(min(total - 1.0, floor(f)));
      const double t = f - a;
      const V3 &from = line[a], &to = line[a + 1];
      const Vec3 p(0, lerp(from[1], to[1], t), lerp(from[2], to[2], t)), d = Vec3(0, to[1] - from[1], to[2] - from[2]).normalize(), back(0, d.z, -d.y);
      const auto q = k.flesh.hit(p, back, 0.6);
      if (!q) continue;
      const double tall = 0.046 * m * (0.12 + 0.88 * pow(min(1.0, i / (0.4 * N)), 0.7) * (1 - 0.2 * (double(i) / N))) * (0.85 + 0.3 * hash(i * 3.1));
      for (const double x : {-0.006, 0.006}) k.lock(q->clone().add(Vec3(x, 0, 0)).addScaledVector(back, -0.012), back.clone().addScaledVector(d, 0.3 + 0.12 * hash(i)).setX(x * 6), {.len = tall + 0.014, .wide = 0.0165, .thick = 0.42, .flat = d, .skin = skin(*q), .points = 3, .belly = 0.55});
    }
  }
  if (k.opt("horns") == "tufted") k.sides([&](int s) {
    const double g = k.b("horns");
    const V3 c = h(0.0275, 0.134 * (0.39 + 0.61 * g), 0.0);
    for (int i = 0; i < 12; i++) {
      const double a = i * 2.4, r = 0.35 + 0.65 * hash(i * 5.1);
      k.lock({(c[0] + cos(a) * 0.005) * s, c[1] - 0.004, c[2] + sin(a) * 0.005}, {cos(a) * 0.55 * r, 1, sin(a) * 0.55 * r - 0.1}, {.len = 0.026 * hs * (0.7 + 0.5 * hash(i)), .wide = 0.0062 * hs, .thick = 0.6, .skin = k.on("Head"), .points = 3, .belly = 0.5});
    }
  });
  for (int i = 0; i < 20; i++) {
    const double a = i * 2.4, r = 0.35 + 0.65 * hash(i * 7.3);
    k.lock({last[0] + cos(a) * 0.006, last[1] - 0.055 * long_ * hash(i * 3.1), last[2] + sin(a) * 0.006}, {cos(a) * 0.2 * r, -1, sin(a) * 0.2 * r}, {.len = 0.15 * (0.5 + 0.5 * long_) * (0.7 + 0.5 * hash(i * 1.7)), .wide = 0.0145, .thick = 0.6, .skin = k.on(tail.back()), .points = 4, .belly = 0.5});
  }
}

void parts(Kit& k) {
  bedded(k);
  const Body& body = bodyOf(k.skel);
  const HeadFrame& h = body.h;
  const double hs = body.hs, e = k.b("ears"), g = k.b("patches"), ny = k.j("Neck1")[1], hy = k.j("Head")[1];
  const auto z = [&](double v) { return far(v, k.b("muzzle")); };
  const Traits& t = k.traits;
  measure(k);
  keep(t, Coat{.h = k.j("Head"), .hs = hs, .knee = k.j("LeftHand")[1], .hock = k.j("LeftFoot")[1], .elbow = k.j("LeftForearm")[1], .hip = k.j("Hips"),
    .places = strewn(k, [&](double, double y, double, std::string_view part) {
      return part == "trunk" ? 0.108 * g : part == "neck" ? lerp(0.1, 0.05, min(1.0, max(0.0, (y - ny) / (hy - ny)))) * g : part == "head" ? 0.034 * g : part == "foreleg" || part == "hindleg" ? lerp(0.034, 0.088, min(1.0, max(0.0, (y - 0.28) / 0.4))) * g : 0;
    }),
    .nets = std::make_shared<Nets>()});
  k.eye({.at = h(EYE), .r = 0.0205 * hs, .dir = LOOK, .iris = 0.9, .pupil = 0.6, .shape = "bar", .lid = 24, .slant = -8, .rim = 0.2});
  lashes(k, h(EYE), 0.0205 * hs, LOOK, hs, 0.02);
  k.ear({.line = mapped(earLine(t), h), .face = {0.15, -0.2, 1}, .wide = [=](double v) { return 0.0315 * (0.45 + 0.55 * e) * hs * pow(sin(PI * min(1.0, 0.12 + 0.87 * pow(v, 0.9))), 0.8); }, .cup = 0.62});
  tongue(k, mapped(Doubles{0.125, 0.145, 0.165, 0.18, 0.195, 0.21, 0.225, 0.24, 0.25}, [&](double v) { return h(0, -0.0225 - 0.075 * (v - 0.125), z(v)); }), {0.0029 * hs, 0.0085 * hs});
  for (const Str bone : {"Paw", "Toe"}) { const V3 at = k.j("Left" + bone); k.hoof(bone, {at[0], 0, at[2] + 0.026}, {0.04, 0.05}, 0.062, true); }
  hair(k, h, hs);
  // (a hat sits on its brow, before the horns; a girth where the belly is level)
  if (k.opt("horns") != "none") if (const auto at = k.flesh.hit(h(0, 0.02, 0.058), {0, 0.86, 0.5}, 0.4)) k.anchor("hat", {.bone = "Head", .at = *at, .up = {0, 0.94, 0.34}, .ahead = {0, -0.34, 0.94}, .r = 0.046 * hs});
  const V3 mid{0, k.j("Body")[1] - 0.03, k.j("LeftForearm")[2] - 0.105};
  const auto wide = k.flesh.hit(mid, {1, 0, 0}, 1, true);
  k.anchor("girth", {.bone = "Body", .at = mid, .r = 1.1 * (wide ? wide->x : 0.12)});
  k.anchor("nose", {.bone = "Head", .at = h(0, -0.012, z(0.262)), .up = {0, -sin(SLOPE * PI / 180), cos(SLOPE * PI / 180)}, .ahead = {0, 1, 0.5}, .r = 0.03 * hs});
  k.anchor("mouth", {.bone = "Jaw", .at = h(0, -0.03, z(0.25)), .r = 0.03 * hs});
}

// ---- its clips ---------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
/** Asleep: the neck bent back in an arch and the head laid on its own haunch. */
void curled(APose& p, double k) {
  // (a short neck does not get that far: its head lies beside the flank and not in it)
  const double q = smoothstep(0.42, 0.85, bodyOf(p.skel).whole());
  along(p, k, [&](double f) {
    const double up = lerp(keys(f, {{0, 38}, {0.3, 24}, {0.6, -12}, {1, -34}}), keys(f, {{0, 62}, {0.18, 68}, {0.34, 48}, {0.52, 6}, {0.72, -42}, {1, -58}}), q);
    return Way{up, lerp(keys(f, {{0, 52}, {0.3, 88}, {0.6, 112}, {1, 128}}), keys(f, {{0, 34}, {0.2, 84}, {0.4, 128}, {0.6, 152}, {1, 164}}), q)};
  }, {lerp(12, 4, q), lerp(140, 168, q), 6 * q});
}
/** The neck swung in a wide bow from side to side: `at` where it is (-1 its right, 1 its left) by how far up the neck, low as it goes by in front. */
template <class F> void blow(APose& p, double k, F at, double s) {
  const Doubles& rest = bodyOf(p.skel).rest;
  along(p, k, [&](double f, int i) { const double v = at(f), low = 1 - v * v; return Way{lerp(rest[i], 44, 0.6) - 34 * low + 14 * f * (1 - low), 88 * v * (0.45 + 0.55 * f)}; }, {-16 + 10 * abs(s), 104 * at(1.1), -26 * at(1.0)});
}

/** Its own ways, and how it does what they all do. */
OwnClips clips() {
  constexpr auto act = clipOf;
  OwnClips all = longClips(WAYS());
  all.take({
    // (it swings its head and kicks: with legs like these nobody lunges)
    {"LungeReady", std::nullopt}, {"LungeHold", std::nullopt}, {"LungeStrike", std::nullopt},
    {"Sit", std::nullopt}, {"SitDown", std::nullopt}, {"StandUp", std::nullopt}, {"Sneak", std::nullopt},
    {"FallAsleep", act("Fall asleep", "rest", 3.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      couch(p, a, 1, 1, 1, 1);
      carry(p, a, 1, {.up = -14 * hold(t, 0.3, 0.9, 1, 1.4), .head = -10 * hold(t, 0.3, 0.9, 1, 1.4)});
      curled(p, ramp(t, 1.2, 3.2));
      p.tail({.sweep = 20});
      p.blink(keys(t, {{0, 0}, {0.7, 0.8}, {1.15, 0.3}, {2.2, 0.6}, {3, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", act("Sleep", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      couch(p, a, 1, 1, 1, 1);
      p.breathe(u, 1.8);
      curled(p, 1);
      p.tail({.sweep = 20});
      p.ears({.back = 16 * hold(t, 3, 3.08, 3.16, 3.35)}, 'L').ears({.out = 10});
      p.blink(1);
    }, {})},
    {"Jump", act("Hop", "move", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a, ramp(t, 0.2, 0.6));
      // much too tall to leap: it rocks back, throws its neck up and is off the ground for as long as it takes to notice
      const double crouch = hold(t, 0, 0.36, 0.4, 0.54), v = min(1.0, max(0.0, (t - 0.5) / 0.45)), rise = 4 * v * (1 - v), land = hold(t, 0.92, 1.05, 1.1, 1.5), air = hold(t, 0.46, 0.58, 0.84, 0.94);
      p.y += -0.14 * crouch + 0.24 * rise - 0.12 * land;
      p.up += keys(t, {{0, 0}, {0.36, -3}, {0.55, 13}, {0.78, 0}, {0.95, -9}, {1.15, -3}, {1.5, 0}});
      p.leg("F", {.up = 0.24 * rise + 0.12 * hold(t, 0.42, 0.58, 0.7, 0.9), .ahead = keys(t, {{0.4, 0}, {0.62, 0.1}, {0.92, 0.14}, {1.1, 0.04}, {1.5, 0}}), .flat = 1 - air, .curl = 40 * air, .flex = 70 * hold(t, 0.44, 0.6, 0.68, 0.86)});
      p.leg("H", {.up = 0.24 * rise + 0.05 * hold(t, 0.62, 0.76, 0.8, 0.94), .ahead = keys(t, {{0, 0}, {0.56, -0.2}, {0.8, -0.05}, {0.96, 0.08}, {1.5, 0}}), .flat = 1 - air, .tip = 34 * hold(t, 0.4, 0.5, 0.5, 0.58), .curl = 34 * air});
      const List<Str>& neck = p.skel.roles.neck;
      for (size_t i = 0; i < neck.size(); i++) { const double q = t - 0.018 * double(i); p.turn(neck[i], (-26 * hold(q, 0.3, 0.55, 0.62, 0.95) + 24 * hold(q, 0.75, 1.02, 1.05, 1.42) + 12 * hold(q, 0, 0.3, 0.34, 0.5)) / double(neck.size())); }
      p.level(0.8);
      p.tail({.up = 46 * hold(t, 0.4, 0.65, 0.85, 1.3)});
      p.ears({.back = 26 * hold(t, 0.4, 0.6, 1, 1.3)});
    }, {.marks = {{"leap", 0.5}, {"land", 0.95}}})},

    {"Call", act("Moan and snort", "voice", 2.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.1, 0.6, 1.2, 1.6), sn = hold(t, 1.5, 1.62, 1.7, 2.2);
      p.neck({.up = 9 * k - 8 * sn}).head({.up = 24 * k - 14 * sn, .tilt = 4 * k});
      p.jaw(15 * hold(t, 0.35, 0.55, 1.1, 1.35) + 1.6 * k * wave(t * 8) + 4 * sn);
      const List<Str>& neck = p.skel.roles.neck;
      for (size_t i = 0; i < neck.size(); i++) p.turn(neck[i], 0.7 * k * sin(6.28 * (t * 6 - double(i) * 0.2)));
      p.spine({.arch = -4 * hold(t, 0.05, 0.35, 0.4, 0.7) + 5 * hold(t, 0.4, 1, 1.1, 1.5) - 3 * sn});
      p.ears({.back = 22 * k + 18 * sn});
      p.tail({.left = 24 * hold(t, 1.6, 1.8, 1.9, 2.3)});
      p.blink(max(0.45 * k, blinks(t, 1.64)));
    }, {.marks = {{"call", 0.4}, {"snort", 1.62}}})},
    {"Hum", act("Hum in the dark", "voice", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.6, 1.2, 3.8, 5);
      p.neck({.up = -4 - 3 * k, .left = 10 * wave(u)}).head({.up = -5 * k, .left = 6 * wave(u - 0.1), .tilt = 7 * k * wave(u + 0.1)});
      const List<Str>& neck = p.skel.roles.neck;
      for (size_t i = 0; i < neck.size(); i++) p.turn(neck[i], 0.35 * k * sin(6.28 * (t * 7 - double(i) * 0.25)));
      p.jaw(1.5 * k);
      p.breathe(u * 2, 1.3);
      p.ears({.back = 6 + 4 * wave(u * 2), .out = 14});
      wag(p, t, 5, 2.0 / 6);
      p.blink(max(0.5 + 0.2 * k, blinks(t, 1.4, 4.4)));
    }, {})},

    {"Threaten", act("Stare down its nose", "fight", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double st = hold(t, 1.1, 1.35, 1.4, 1.52);
      p.up += 3;
      p.neck({.up = 13, .left = 7 * wave(u)}).head({.up = 7 + 2 * wave(u * 2), .left = 8 * wave(u - 0.06)});
      p.shift("F", {.out = 0.05});
      p.leg("FL", {.up = 0.17 * st, .curl = 30 * st, .flex = 40 * st});
      p.x -= 0.03 * hold(t, 0.8, 1.2, 1.45, 1.9);
      p.y -= 0.02 * hold(t, 1.5, 1.54, 1.56, 1.8);
      p.ears({.back = 26, .out = -6});
      p.jaw(3 + 3 * hold(t, 2, 2.1, 2.3, 2.5));
      p.tail({.up = 26, .left = 20 * wave(u * 2)});
      p.blink(0.35);
      p.breathe(u * 3, 1.2);
    }, {})},
    {"Attack", act("Swing its head like a hammer", "fight", 1.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const auto at = [](double q) { return keys(q, {{0, 0}, {0.5, -1}, {0.66, -1}, {0.95, 1}, {1.12, 0.9}, {1.7, 0}}); };
      const double k = hold(t, 0, 0.4, 1.2, 1.8), s = at(t);
      p.shift("F", {.out = 0.11 * k});
      p.y -= 0.03 * k;
      p.roll += -7 * s;
      p.x += 0.06 * s;
      p.spine({.left = 9 * s});
      blow(p, k, [&](double f) { return at(t - 0.07 * f); }, s);
      p.ears({.back = 34 * k});
      p.tail({.up = 20 * k, .left = -34 * s});
      p.jaw(5 * hold(t, 0.85, 0.94, 1.05, 1.3));
      p.blink(hold(t, 0.84, 0.9, 1, 1.15));
    }, {.marks = {{"hit", 0.92}}})},
    {"NeckFight", act("Fight with its neck", "fight", 4.4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      const auto at = [](double q) { const double s = wave(q); return sign(s) * pow(abs(s), 0.72); };
      const double s = wave(u);
      p.shift("F", {.out = 0.13}).shift("H", {.out = 0.05});
      p.y -= 0.045;
      p.roll += -6 * s;
      p.x += 0.075 * wave(u + 0.03);
      p.spine({.left = 9 * s});
      blow(p, 1, [&](double f) { return at(u - 0.035 * f); }, s);
      p.ears({.back = 24});
      p.tail({.up = 14, .left = -26 * wave(u - 0.1)});
      p.blink(0.3 + 0.6 * pow(abs(s), 6));
      p.breathe(u * 4);
    }, {.marks = {{"hit", 1.1}, {"back", 3.3}}})},
    {"KickFore", act("Kick out ahead", "fight", 1.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0.05, 0.42, 0.5, 0.66), k = hold(t, 0.52, 0.7, 0.76, 1.02), on = hold(t, 0.1, 0.42, 0.9, 1.3);
      rear(p, a, 4 * w + 11 * k);
      p.z -= 0.07 * on;
      p.x -= 0.045 * on;
      p.leg("FL", {.up = keys(t, {{0.08, 0}, {0.45, 0.34}, {0.7, 0.44}, {0.85, 0.2}, {1.04, 0}, {1.6, 0}}), .ahead = keys(t, {{0, 0}, {0.45, 0.12}, {0.7, 0.72}, {0.86, 0.5}, {1.04, 0.3}, {1.2, 0.3}, {1.55, 0}}), .flat = 1 - hold(t, 0.1, 0.25, 0.9, 1.02), .curl = 50 * w - 20 * k, .flex = 85 * w});
      p.leg("FR", {.ahead = -0.05 * on});
      carry(p, a, 1, {.up = 8 * w - 14 * k, .head = -10 * k});
      p.ears({.back = 34 * on});
      p.tail({.up = 24 * on});
      p.blink(blinks(t, 0.7));
    }, {.marks = {{"hit", 0.7}}})},

    {"Browse", act("Pick leaves with its tongue", "eat", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // up it goes, the tongue comes out and takes the twig round, and the head strips it sideways
      const double up = hold(t, 0.1, 0.9, 2, 2.9), out = hold(t, 0.7, 1.15, 1.55, 2), pull = hold(t, 1.6, 2, 2.05, 2.7);
      lean(p, 0.5 * wave(u));
      p.up += 2.5 * up;
      p.neck({.up = 11 * up - 5 * pull, .left = 8 * wave(u - 0.1) + 9 * pull}).head({.up = 30 * up + 6 * pull, .left = 5 * wave(u), .tilt = 18 * pull});
      p.jaw(9 * out);
      lap(p, out, 24 + 170 * hold(t, 1.05, 1.4, 1.6, 2), 40 * hold(t, 1.05, 1.4, 1.6, 2), 2.5);
      chew(p, t * 1.5, hold(t, 2.5, 2.9, 5.4, 5.9), 11);
      p.ears({.back = 10 * up, .turn = 16 * hold(t, 3.6, 3.8, 4.5, 4.7)}, 'L').ears({.back = 10 * up + 16 * hold(t, 4.6, 4.7, 4.8, 5)}, 'R');
      wag(p, t, 7, 2.0 / 6);
      p.blink(max(0.5 * hold(t, 1, 1.3, 1.8, 2.2), blinks(t, 0.4, 3.2, 5.1)));
    }, {.marks = {{"bite", 1.5}, {"tear", 2.1}}})},
    {"ChewCud", act("Chew the cud", "eat", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double s = wave(u);
      lean(p, s);
      p.leg("HL", {.tip = 24 * hold(t, 1, 1.6, 4, 4.6)});
      // a ball of it comes up the neck, is chewed forty times, and goes down again
      const auto ball = [&](double from, bool up) {
        const List<Str>& neck = p.skel.roles.neck;
        const double n = double(neck.size());
        for (size_t i = 0; i < neck.size(); i++) { const double f = up ? double(i) / n : 1 - double(i) / n; p.turn(neck[i], 3 * hold(t, from + 0.7 * f, from + 0.7 * f + 0.12, from + 0.7 * f + 0.14, from + 0.7 * f + 0.3)); }
      };
      ball(4.7, false);
      ball(0.1, true);
      p.neck({.up = 2, .left = 5 * s}).head({.up = 4, .left = 5 * wave(u - 0.1)});
      chew(p, t * 1.5, hold(t, 1, 1.3, 4.4, 4.7), 13);
      p.breathe(u * 2, 0.7);
      p.ears({.back = 6 + 14 * hold(t, 2.4, 2.5, 2.6, 2.85), .out = 8}, 'L').ears({.back = 6, .out = 8}, 'R');
      wag(p, t, 7, 2.0 / 6);
      p.blink(max(0.3, blinks(t, 0.8, 3, 5.2)));
    }, {})},
    {"SplayDrink", act("Go down for a drink", "eat", 8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // a look round first, for down there it sees nobody coming; then up again all at once
      const double back = ramp(t, 6.1, 6.8), k = ramp(t, 1.7, 3.3) * (1 - back), l = ramp(t, 0.9, 1.6) * (1 - ramp(t, 6.35, 6.8)), r = ramp(t, 1.5, 2.2) * (1 - ramp(t, 6.6, 7.1)), sip = hold(t, 3.4, 3.6, 5.8, 6), look = keys(t, {{0, 0}, {0.4, 34}, {0.7, 30}, {1.2, -30}, {1.6, -24}, {2.1, 0}});
      stoop(p, a, WAYS(), k, 0.012 + 0.004 * wave(t * 2) * sip, {.l = l, .r = r});
      p.neck({.up = 10 * hold(t, 6.4, 6.8, 6.9, 7.6), .left = look * 0.7}).head({.left = look * 0.5});
      p.jaw(sip * (5 + 4 * wave(t * 2)) + 4 * hold(t, 6.7, 6.8, 7, 7.3));
      lap(p, sip * (0.3 + 0.3 * wave(t * 2 + 0.2)) + 0.7 * hold(t, 6.9, 7.1, 7.3, 7.6), 80 * hold(t, 6.9, 7.1, 7.3, 7.6), 0, 0.6);
      const List<Str>& neck = p.skel.roles.neck;
      for (size_t i = 0; i < neck.size(); i++) p.turn(neck[i], 1.2 * sip * sin(6.28 * (t * 2 - double(i) / double(neck.size()))), 0, 0);
      p.ears({.back = -8 + 18 * k + 16 * back * (1 - ramp(t, 7, 7.6))});
      p.ears({.turn = 26 * hold(t, 4.4, 4.5, 5, 5.2)}, 'R');
      p.tail({.left = 24 * wave(t * 0.75) * hold(t, 2, 2.4, 6, 6.4)});
      p.blink(blinks(t, 0.55, 1.5, 4.2, 6.6));
    }, {.into = "Idle", .marks = {{"sip", 3.6}, {"up", 6.3}}})},
    {"LickEar", act("Clean its ear with its tongue", "tricks", 3.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double k = hold(t, 0.2, 0.7, 2.5, 3), w = wave(t * 1.8);
      p.neck({.up = -4 * k, .left = 12 * k}).head({.up = 10 * k, .tilt = 20 * k + 4 * k * w});
      p.jaw(13 * hold(t, 0.4, 0.7, 2.4, 2.8));
      lap(p, hold(t, 0.55, 1, 2.3, 2.7), 86 + 12 * w, 172 + 10 * w, 2.9);
      p.ears({.back = -10 * k + 12 * k * w, .out = 16 * k}, 'L').ears({.back = 12 * k}, 'R');
      p.blink(max(0.55 * k, blinks(t, 1.2, 2)));
    }, {})},
    {"PeekOver", act("Peek over a wall", "tricks", 8, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const Doubles& rest = bodyOf(p.skel).rest;
      const double up = keys(t, {{0, 0}, {0.7, 0}, {1.6, 0.62}, {2.9, 0.62}, {3.1, 0.58}, {3.5, 1}, {5.6, 1}, {5.9, 0}, {8, 0}}), look = keys(t, {{1.4, 0}, {1.9, 40}, {2.4, 30}, {2.9, -30}, {3.3, -10}, {3.9, 26}, {4.6, -44}, {5.3, -6}, {5.8, 0}}), duck = 1 - up;
      p.y -= 0.1 * duck;
      p.leg("F", {.ahead = 0.06 * duck});
      // folded down behind it, only the horns to be seen; then the eyes; then all of the neck
      along(p, 1, [&](double f, int i) { return Way{rest[i] + 4 * up - duck * 66 * (1 - 0.7 * f), look * (0.2 + 0.6 * f)}; }, {4 - 10 * duck, look * 1.15, 7 * hold(t, 4.3, 4.6, 4.9, 5.3)});
      p.ears({.back = 40 * duck - 12 * up});
      p.ears({.turn = 30 * hold(t, 2, 2.15, 2.6, 2.8)}, 'L').ears({.turn = 30 * hold(t, 4.5, 4.65, 5, 5.2)}, 'R');
      p.tail({.up = 8 * duck, .left = 16 * wave(u * 4)});
      p.breathe(u * 4, 0.6);
      p.blink(blinks(t, 0.4, 1.75, 3.6, 4.2, 6.6));
    }, {.marks = {{"up", 1.6}}})},
    {"Sway", act("Sway to the music", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double s = wave(u * 2);
      lean(p, 1.1 * s);
      p.hips(0, 7 * wave(u * 2 + 0.1), -3 * s);
      p.spine({.left = 7 * wave(u * 2 - 0.1)});
      // the bend runs up the neck, and the head is always a little late
      const List<Str>& neck = p.skel.roles.neck;
      for (size_t n = 0; n < neck.size(); n++) { const double i = double(n); p.turn(neck[n], (4 * wave(u * 4 - 0.1 * i)) / 2, 15 * wave(u * 2 - 0.11 * i), 8 * wave(u * 2 - 0.11 * i)); }
      p.head({.up = 4 * wave(u * 4), .left = -14 * wave(u * 2 - 0.6), .tilt = 15 * wave(u * 2 - 0.75)});
      p.leg("FR", {.up = 0.07 * max(0.0, wave(u * 4)), .flex = 20 * max(0.0, wave(u * 4))});
      p.leg("HL", {.tip = 18 * max(0.0, wave(u * 4 + 0.5))});
      p.ears({.back = 8, .out = 14 * wave(u * 2 - 0.4)});
      p.tail({.left = 34 * wave(u * 2 - 0.2), .wave = 10, .at = u * 2});
      p.jaw(3);
      p.blink(max(0.55 * hold(t, 0.4, 1, 2.6, 3.4), blinks(t, 3.6)));
    }, {})},
  });
  return all;
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
/** For the best lookout there is. */
void crowsnest(Kit& k) {
  const Body& body = bodyOf(k.skel);
  const HeadFrame& h = body.h;
  const double hs = body.hs, slope = body.slope;
  const Skin s = k.on("Head");
  const bool broad = k.opt("horns") == "broad";
  const double r0 = (broad ? 0.034 : 0.05) * hs, r1 = (broad ? 0.043 : 0.064) * hs, H = (broad ? 0.062 : 0.056) * hs;
  const Vec3 c = k.flesh.hit(h(0, 0.01, 0.0), {0, 1, 0}, 0.5)->clone().add(Vec3(0, 0.002 * hs, 0.004 * hs));
  const auto on = [&](double a, double r, double y) -> Vec3 { return c.clone().add(Vec3(sin(a) * r, y, cos(a) * r)); };
  const auto ring = [&](double r, double y) { return filled(28, [&](int i) { return on((i / 28.0) * 6.2832, r, y); }); };
  // a floor, staves set round it one by one, no two of a height, and two hoops
  lathe(k.sink("plank2"), {{0.001, -0.006 * hs}, {r0 * 1.02, -0.006 * hs}, {r0 * 1.02, 0.003 * hs}, {0.001, 0.003 * hs}}, Mat4().setPosition(c), s, {.cols = 22});
  constexpr int N = 16;
  for (int i = 0; i < N; i++) {
    const double a = (double(i) / N) * 6.2832, tall = H * (1 + 0.07 * (hash(i * 2.3) - 0.5));
    const Vec3 y = Vec3(sin(a) * (r1 - r0), H, cos(a) * (r1 - r0)).normalize(), x(cos(a), 0, -sin(a)), z = Vec3().crossVectors(x, y);
    box(k.sink(i % 3 ? "plank" : "plank2"), Mat4().makeBasis(x, y, z).setPosition(on(a, (r0 + r1) / 2, tall / 2)), {((r0 + r1) / 2) * (6.2832 / N) * 0.93, tall, 0.0052 * hs}, s);
  }
  for (const double f : {0.2, 0.76}) {
    const double r = lerp(r0, r1, f) + 0.0038 * hs;
    sweep(k.sink("hoop"), ring(r, H * f), Girth(0.0055 * hs, 0.0016 * hs), s, {.closed = true, .cols = 8});
    for (int i = 0; i < 4; i++) k.bead("hoop", on(i * 1.5708 + 0.4, r + 0.0014 * hs, H * f), 0.0028 * hs, s, {.rows = 4, .cols = 6});
  }
  // rope round the rim, with a coil hung over it
  for (const double y : {0.0, 0.0062}) sweep(k.sink("rope"), ring(r1 + 0.001 * hs, H + y * hs), 0.0036 * hs, s, {.closed = true, .cols = 6});
  for (int i = 0; i < 3; i++) sweep(k.sink("rope"), filled(16, [&](int j) { const double a = (j / 16.0) * 6.2832; return on(1.5 + 0.13 * i + cos(a) * 0.3, r1 * (1 - 0.1 * (1 - sin(a))) + (0.0075 + 0.002 * i) * hs, H * (0.62 + 0.42 * sin(a))); }), 0.0029 * hs, s, {.closed = true, .cols = 5});
  // the flag at the stern, blowing back
  const Vec3 foot = on(3.5, r1 * 0.98, H * 0.3), tip = foot.clone().add(Vec3(0, 0.15 * hs, -0.012 * hs));
  const auto fly = [&](double u, double w) -> Vec3 { return tip.clone().add(Vec3(sin(u * 5.5) * 0.009 * hs * (0.3 + u), (-0.018 + w * 0.0185 * (1 - 0.9 * u) - 0.008 * u) * hs, -0.003 * hs - u * 0.095 * hs)); };
  k.cord("plank2", {foot, foot.clone().lerp(tip, 0.5), tip}, 0.0032 * hs, s, {.cols = 7});
  k.bead("brass", tip, 0.0062 * hs, s, {.rows = 6, .cols = 9});
  for (const int g : {1, -1}) {
    constexpr int R = 5, C = 13;
    Floats P(R * C * 3), Q(P.size());
    for (int i = 0; i < R; i++) for (int j = 0; j < C; j++) {
      const Vec3 p = fly(double(j) / (C - 1), (double(i) / (R - 1)) * 2 - 1);
      const int o = (i * C + j) * 3;
      P[o] = float(p.x + g * 0.0008 * hs), P[o + 1] = float(p.y), P[o + 2] = float(p.z), Q[o] = float(g);
    }
    addGrid(k.sink("flag"), R, C, P, [&](int, int) -> const Skin& { return s; }, {.hint = &Q});
    const Vec3 p = fly(0.24, 0);
    k.bead("mark", {p.x + g * 0.0012 * hs, p.y, p.z}, {0.0012 * hs, 0.0085 * hs, 0.0085 * hs}, s, {.rows = 5, .cols = 10});
  }
  // the spyglass on its fork
  const Vec3 q = on(0.35, r1, H + 0.012 * hs), d = Vec3(0.22, 0.1, 1).normalize(), up = Vec3(0, 1, 0).addScaledVector(d, -d.y).normalize(), x = Vec3().crossVectors(d, up);
  const Mat4 m = Mat4().makeBasis(x, d, Vec3().crossVectors(x, d)).setPosition(q.clone().add(Vec3(0, 0.01 * hs, 0)));
  k.cord("hoop", {q.clone().add(Vec3(0, -0.02 * hs, 0)), q.clone().add(Vec3(0, 0.008 * hs, 0))}, 0.0028 * hs, s, {.cols = 6});
  lathe(k.sink("brass"), mapped(List<V2>{{0.001, -0.04}, {0.0068, -0.04}, {0.0072, -0.036}, {0.0055, -0.034}, {0.0055, -0.012}, {0.0078, -0.011}, {0.0078, 0.012}, {0.01, 0.013}, {0.01, 0.036}, {0.0118, 0.037}, {0.0118, 0.044}, {0.0095, 0.044}}, [&](const V2& e) { return V2{e[0] * hs, e[1] * hs}; }), m, s, {.cols = 14});
  lathe(k.sink("glass"), {{0.0098 * hs, 0.042 * hs}, {0.001, 0.0435 * hs}}, m, s, {.cols = 14});
  // and what holds it all on: a strap under the chin and two stays
  const V3 n{0, -sin((slope * PI) / 180), cos((slope * PI) / 180)};
  const List<RingPoint> strap = k.strap("strap", h(0, -0.005, 0.066), n, {.wide = 0.011 * hs, .thick = 0.004 * hs, .off = 0.002, .cols = 30, .limbs = true, .arc = V2{48, 312}, .skin = [&](const Vec3&) { return s; }});
  buckle(k, "brass", strap[static_cast<int>(round(double(strap.size()) * 0.2))], 0.013 * hs, Vec3(0, 1, -0.4), s);
  for (const RingPoint* e : {&strap.front(), &strap.back()}) {
    const double g = sign(e->p.x);
    k.cord("strap", {e->p, e->p.clone().lerp(on(g * 1.1, r0, 0), 0.6).add(Vec3(g * 0.004, 0.002, 0)), on(g * 1.1, r0 + 0.002 * hs, 0.004 * hs)}, Girth(0.002 * hs, 0.0052 * hs), s, {.cols = 6, .up = {1, 0, 0}});
  }
}
List<WearDef> wardrobe() {
  using namespace LOOKS;
  return {
    {.id = "giraffe-crowsnest", .label = "Crow's nest", .about = "A lookout's barrel on top of its head, with a flag and a spyglass.", .slot = "head",
     .channels = {{"plank", wood("#a9713f")}, {"plank2", wood("#8f5c32")}, {"hoop", metal("#5e626b")}, {"rope", braid("#d8bf86")}, {"strap", leather("#5a3524")}, {"flag", cloth("#b92f35")}, {"mark", cloth("#f3e7c9")}, {"brass", metal("#d2a544")}, {"glass", {"plastic", "#bfe3ea"}}},
     .build = crowsnest},
  };
}

SpeciesDef giraffe() {
  return {
    .id = "giraffe",
    .label = "Giraffe",
    .about = "The tallest of them, its short-necked cousin from the forest and one with antlers of bone from long ago.",
    .group = "savanna",
    .plan = "quadruped",
    .scale = 2.75,
    .sliders = {
      {"neck", {"Neck", 0.35, 1.25}},
      {"legs", {"Legs", 0.6, 1.2}},
      {"knees", {"Knees", 0.3, 2}},
      {"trunk", {"Length", 0.8, 1.35}},
      {"bulk", {"Bulk", 0.7, 1.5}},
      {"head", {"Head", 0.75, 1.5}},
      {"muzzle", {"Muzzle", 0.7, 1.35}},
      {"horns", {"Horns", 0.3, 1.6}},
      {"ears", {"Ears", 0.6, 1.6}},
      {"mane", {"Mane", 0, 1.8}},
      {"tail", {"Tail", 0.6, 1.3}},
      {"patches", {"Size of the patches", 0.55, 1.6}},
    },
    .options = {{"horns", {"Horns", {"tufted", "bald", "broad", "none"}}}},
    .patterns = {"net", "jagged", "star", "pale", "okapi", "plain"},
    .colors = {{"coat", "#a9602c"}, {"dark", "#6f3718"}, {"net", "#f4e6c4"}, {"light", "#f2e4c4"}, {"muzzle", "#cfa878"}, {"eyes", "#4a2a18"}, {"nose", "#5d4238"}, {"earIn", "#e8c9a6"}, {"mane", "#7d4522"}, {"tuft", "#2a1c16"}, {"horn", "#8a5a34"}, {"hoof", "#4c4038"}, {"mouth", "#55303a"}, {"tongue", "#5a4258"}},
    .breeds = {
      {"reticulated", {.label = "Reticulated", .about = "Red-brown fields with clean pale lines between them, like a dry lake bed."}},
      {"masai", {.label = "Masai", .about = "A dark bull with patches torn like vine leaves, bare knobs for horns and a third one on his brow.", .size = 1.06, .body = {{"neck", 1.06}, {"bulk", 1.12}, {"horns", 1.1}, {"head", 1.03}, {"mane", 0.85}, {"patches", 0.95}}, .options = {{"horns", "bald"}}, .pattern = "jagged", .colors = {{"coat", "#7d4526"}, {"dark", "#472514"}, {"net", "#e3c48e"}, {"light", "#ecd6a8"}, {"muzzle", "#b98d62"}, {"mane", "#5b3018"}, {"horn", "#6f4529"}}}},
      {"savanna", {.label = "Savanna", .about = "Stars and splinters of tan on cream, and white stockings she never dirties.", .body = {{"legs", 1.07}, {"bulk", 0.93}, {"muzzle", 1.06}}, .pattern = "star", .colors = {{"coat", "#c07a3a"}, {"dark", "#8a4f22"}, {"net", "#f3e2b8"}, {"light", "#fbf2dc"}, {"muzzle", "#d9b385"}, {"mane", "#a0632f"}}}},
      {"desert", {.label = "Desert", .about = "Bleached by the sun: broad pale fields with washed-out edges.", .size = 0.97, .body = {{"bulk", 0.9}, {"ears", 1.12}, {"patches", 1.25}, {"knees", 1.25}}, .pattern = "pale", .colors = {{"coat", "#d2a066"}, {"dark", "#ae7a44"}, {"net", "#f1dfba"}, {"light", "#f7ecd2"}, {"muzzle", "#dcbb8d"}, {"mane", "#b98550"}}}},
      {"calf", {.label = "Calf", .about = "Two metres tall on its first day, most of it knees, with its horn tufts still floppy.", .size = 0.5, .body = {{"neck", 0.74}, {"legs", 1.12}, {"knees", 1.5}, {"trunk", 0.86}, {"bulk", 0.86}, {"head", 1.42}, {"muzzle", 0.76}, {"ears", 1.22}, {"horns", 0.62}, {"mane", 1.3}, {"tail", 0.8}, {"patches", 0.92}}, .pattern = "net", .colors = {{"coat", "#c4793c"}, {"dark", "#96552a"}, {"net", "#f8ecd0"}, {"muzzle", "#e3c096"}, {"mane", "#8e5226"}}, .manner = {.tempo = 1.35}}},
      {"white", {.label = "White", .about = "As pale as milk from its horns to its hooves: one in many thousands.", .body = {{"neck", 1.02}}, .pattern = "pale", .colors = {{"coat", "#e9dcc4"}, {"dark", "#dccbab"}, {"net", "#fbf7ec"}, {"light", "#fdfaf2"}, {"muzzle", "#ecdcc6"}, {"nose", "#b58d82"}, {"mane", "#e6d3b2"}, {"tuft", "#cdb591"}, {"horn", "#e6d8bf"}, {"hoof", "#a5937c"}, {"earIn", "#f3d9cb"}, {"eyes", "#3a2a22"}}}},
      {"okapi", {.label = "Okapi", .about = "Its shy cousin from the rain forest: velvet brown, with a zebra's legs and a tongue that washes its own ears.", .size = 0.62, .body = {{"neck", 0.5}, {"legs", 0.9}, {"knees", 0.6}, {"trunk", 1.18}, {"bulk", 1.12}, {"head", 1.24}, {"muzzle", 0.98}, {"ears", 1.22}, {"horns", 0.42}, {"mane", 0.25}, {"tail", 0.75}}, .options = {{"horns", "bald"}}, .pattern = "okapi", .colors = {{"coat", "#4c2a24"}, {"dark", "#291619"}, {"net", "#f3e9d8"}, {"light", "#d9c8b4"}, {"muzzle", "#4a3530"}, {"nose", "#2f2422"}, {"mane", "#331a16"}, {"tuft", "#241614"}, {"horn", "#6d5040"}, {"earIn", "#8d6a5c"}, {"hoof", "#2f2624"}, {"tongue", "#4d4a66"}}, .manner = {.neck = -6, .head = 4}}},
      {"ancient", {.label = "Ancient", .about = "From before the ice: an ox of a giraffe with a short neck and horns like two hands.", .size = 0.86, .body = {{"neck", 0.52}, {"legs", 0.8}, {"knees", 0.8}, {"trunk", 1.16}, {"bulk", 1.48}, {"head", 1.42}, {"muzzle", 0.86}, {"ears", 0.95}, {"horns", 1.1}, {"mane", 1.5}, {"tail", 0.8}}, .options = {{"horns", "broad"}}, .pattern = "plain", .colors = {{"coat", "#9a6b42"}, {"dark", "#5d3b26"}, {"net", "#e6cda0"}, {"light", "#ecdab4"}, {"muzzle", "#cdb088"}, {"mane", "#553321"}, {"tuft", "#33221a"}, {"horn", "#a88a63"}, {"hoof", "#3c322c"}}, .manner = {.neck = -4, .tempo = 0.8}}},
    },
    .skeleton = skeleton,
    .jawOpen = OPEN,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.045, .gap = 0.0095, .much = 0.12, .dark = 0.22, .light = 0.12},
    .parts = parts,
    .channels = {{"lash", {"leather", "#1a1310"}}},
    .fine = [](double, double y, double, Kit& k) { return y > k.j("Head")[1] - 0.24 * k.b("head") ? 2 : 1; },
    .manner = {.neck = 0, .head = 0, .tail = 0, .tailRun = 60, .curl = 0, .wag = 7, .wagRate = 0.35, .graze = 50, .tempo = 0.85},
    .gaits = {
      // the two legs of a side together: on legs as long as these they would trip over each other any other way
      {"walk", {.time = 1.3, .stride = 1.4, .down = 0.63, .beats = {{"HL", 0}, {"FL", 0.1}, {"HR", 0.5}, {"FR", 0.6}}, .lift = {0.14, 0.12}, .flex = {48, 14}, .bob = {.much = 0.016, .times = 2, .at = 0.2}, .sway = 0.035, .roll = 2.4, .bend = 2.5, .nod = {.much = 0, .times = 2, .at = 0}}},
      {"trot", {.time = 0.95, .stride = 2, .down = 0.5, .beats = {{"HL", 0}, {"FL", 0.06}, {"HR", 0.5}, {"FR", 0.56}}, .lift = {0.18, 0.15}, .flex = {55, 18}, .curl = 50, .carry = -0.01, .bob = {.much = 0.03, .times = 2, .at = 0.42}, .sway = 0.05, .roll = 3.6, .bend = 2, .nod = {.much = 0, .times = 2, .at = 0}}},
      {"canter", {.time = 0.78, .stride = 2.6, .down = 0.38, .lift = {0.24, 0.18}, .flex = {70, 24}, .carry = -0.025, .bob = {.much = 0.06, .times = 1, .at = 0.95}, .pitch = {.much = 7, .at = 0.06}, .arch = {.much = 5, .at = 0}, .nod = {.much = 0, .times = 1, .at = 0}}},
      {"gallop", {.time = 0.64, .stride = 3.5, .down = 0.27, .beats = {{"HL", 0}, {"HR", 0.07}, {"FR", 0.44}, {"FL", 0.55}}, .lift = {0.34, 0.26}, .flex = {70, 30}, .carry = -0.045, .bob = {.much = 0.075, .times = 1, .at = 0.9}, .pitch = {.much = 9, .at = 0.12}, .arch = {.much = 11, .at = 0.93}, .nod = {.much = 0, .times = 1, .at = 0}}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_giraffe() {
  bring_animals_clips_quadruped();
  bring_animals_longnecks();
  animals::registerSpecies(animals::giraffe());
}
}  // namespace fx
