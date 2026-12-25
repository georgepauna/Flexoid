#include "../caprines.h"

namespace fx::animals {

namespace {

using namespace caprines;
using namespace quadruped_clips;

/** A dairy goat's bones: 68 cm at the withers, narrow and upright. */
const QuadJoints& JOINTS() {
  static const QuadJoints q{
    .body = {0.545, 0}, .loin = {0.555, -0.115}, .hips = {0.55, -0.225}, .chest = {0.525, 0.105},
    .neck = {{0.6, 0.22}, {0.685, 0.27}, {0.765, 0.302}}, .head = {0.83, 0.32}, .jaw = {0.78, 0.36},
    .tail = {{0.585, -0.3}, {0.615, -0.335}, {0.65, -0.354}, {0.682, -0.352}},
    .fore = {.x = 0.07, .foot = 0.062, .blade = {0.62, 0.145}, .shoulder = {0.46, 0.235}, .elbow = {0.375, 0.145}, .wrist = {0.215, 0.162}, .ball = {0.045, 0.168}},
    .hind = {.x = 0.075, .foot = 0.072, .hip = {0.495, -0.24}, .knee = {0.375, -0.165}, .hock = {0.23, -0.31}, .ball = {0.045, -0.28}},
  };
  return q;
}
constexpr double SLOPE = 38, OPEN = 8;
constexpr V3 EYE{0.0435, 0.055, 0.09}, EAR{0.044, 0.05, 0.022};
double headOf(const Traits& t) { return 1.16 * t.body["head"] * (1 + 0.2 * t.toon); }
/** How much the coat stands off the skin: the thick wool of a mountain goat most of all. */
double coatOf(const Traits& t) {
  const Str& coat = t.options["coat"];
  return (coat == "long" ? 0.008 : coat == "ringlets" ? 0.018 : coat == "thick" ? 0.03 : 0) * t.body["hair"];
}
bool hangs(const Traits& t) { return t.options["ears"] == "hanging"; }

struct Known { OnHead on; double nose = 0; };

/** The left ear's line, on the head's own frame: standing out sideways, or hanging down past the jaw. */
List<V3> earLine(const Traits& t) {
  const double e = t.body["ears"];
  const Level to = level(SLOPE);
  return hangs(t)
    ? List<V3>{EAR, to(EAR, 0.028, 0.004, 0.006), to(EAR, 0.036 + 0.004 * e, -0.055 * e, 0.018), to(EAR, 0.03, -0.12 * e, 0.036), to(EAR, 0.028 + 0.012 * e, -0.165 * e, 0.052)}
    : List<V3>{EAR, to(EAR, 0.05 * e, 0.016 * e, 0.0), to(EAR, 0.108 * e, 0.018 * e, 0.012)};
}

Skel skeleton(const Traits& t) {
  const auto& b = t.body;
  const List<V3> l = earLine(t);
  const double thick = coatOf(t);
  QuadJoints J = JOINTS();
  for (YZ& at : J.tail) at[1] -= thick * 0.8;
  return caprine(J, {.legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = b["tail"], .head = headOf(t), .wide = 0.72 + 0.28 * b["bulk"], .slope = SLOPE, .jaw = {0, 0.002, 0.062}, .eye = EYE, .ear = hangs(t) ? List<V3>{l[0], l[2], l[4]} : l});
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const double w = k.b("bulk"), bl = k.b("belly"), hs = headOf(t), c = coatOf(t), thick = k.opt("coat") == "thick" ? k.b("hair") : 0;
  const HeadFrame h = headFrame(k.j("Head"), hs, SLOPE);
  f.cell = 0.012;
  const V3 body = k.j("Body"), hips = k.j("Hips"), chest = k.j("Chest"), arm = k.j("LeftUpperArm"), blade = k.j("LeftBlade");
  const double by = body[1], bz = body[2], hy = hips[1], hz = hips[2], cy = chest[1], cz = chest[2], sy = arm[1], sz = arm[2], wy = blade[1];
  const auto O = [&](double a, double b, double d, double v = 1) -> V3 { return {a * w + c * v, b + c * v, d + c * v}; };
  // narrow and deep: a sharp back, a belly that hangs lowest behind the ribs
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {{0, hy - 0.045, hz - 0.085}, O(0.042, 0.05, 0.05)},
    {{0, hy - 0.045, hz - 0.01}, O(0.082, 0.075, 0.085)},
    {{0, by - 0.045, bz - 0.095}, O(0.098 * lerp(1, bl, 0.7), 0.075, 0.078 + 0.05 * bl)},
    {{0, by - 0.045, bz + 0.02}, O(0.106 * lerp(1, bl, 0.6), 0.082, 0.082 + 0.046 * bl)},
    {{0, cy - 0.03, cz + 0.045}, O(0.09, 0.092, 0.122)},
    {{0, sy + 0.035, sz - 0.02}, O(0.06, 0.09, 0.09)},
  }, .k = 0.045, .e = 2.2});
  // the withers, and the hump of a mountain goat
  f.ball({.part = "trunk", .bone = "Chest", .at = {0, wy - 0.01 + 0.02 * thick, blade[2] - 0.02}, .r = {0.026 + 0.02 * thick, 0.044 + 0.026 * thick, 0.105 + 0.01 * thick}, .k = 0.06, .turn = {-6, 0, 0}});
  const V3 n[] = {k.j("Neck1"), k.j("Neck2"), k.j("Neck3")};
  const double nk = 0.5 + 0.5 * w;
  f.tube({.part = "neck", .bones = {"Chest", "Neck1", "Neck2", "Neck3", "Head"}, .keys = {
    {{0, n[0][1] - 0.06, n[0][2] - 0.05}, O(0.052, 0.075, 0.085)},
    {{0, n[1][1] - 0.02, n[1][2] - 0.01}, {0.04 * nk + c * 1.1, 0.052 * nk + c * 1.1, 0.058 * nk + c * 1.3}},
    {{0, n[2][1], n[2][2]}, {0.036 * nk + c * 0.9, 0.044 * nk + c * 0.9, 0.046 * nk + c * 1.1}},
    {h(0, 0.008, 0.012), {0.04 * hs, 0.043 * hs, 0.046 * hs}},
  }, .k = 0.04});
  const double long_ = t.body["nose"] > 1 ? 1.02 : 1.02 - 0.2 * max(0.0, (k.b("head") - 1) / 0.35);
  const Along reach = skull(k, h, hs, {.long_ = long_, .roman = k.b("nose"), .wide = 0.96, .jaw = 0.94, .slope = SLOPE, .open = OPEN, .dome = 1.12});
  legs(k, {.w = 0.86 * w, .thin = 0.72 + 0.24 * w, .wool = c * 1.1});
  dry(k, w, clamp(1.25 - 0.45 * k.b("hair") * (t.options["coat"] == "short" ? 0 : 1), 0, 1.25));
  if (k.opt("udder") == "yes") {
    const double y = hy - 0.165, z = hz + 0.005;
    f.ball({.part = "udder", .bone = "Hips", .at = {0, y, z}, .r = {0.056, 0.06, 0.064}, .k = 0.025});
    f.both([&] {
      f.ball({.part = "udder", .bone = "Hips", .at = {0.025, y - 0.034, z + 0.008}, .r = {0.034, 0.04, 0.038}, .k = 0.01});
      f.tube({.part = "udder", .bones = {"Hips"}, .keys = {{{0.029, y - 0.062, z + 0.018}, 0.0135}, {{0.036, y - 0.108, z + 0.03}, 0.009}}, .k = 0.01});
    });
  }
  const List<Str>& tail = k.skel.roles.tail;
  const V3 end = k.j(tail.back());
  const double tl = k.b("tail");
  List<TubeKey> brush{{{0, hy + 0.012, hz - 0.055}, {0.02 + c * 0.5, 0.018 + c * 0.4}}};
  for (int i = 0; i < static_cast<int>(tail.size()); i++) brush.push_back({k.j(tail[i]), {0.021 - 0.002 * i + c * 0.5, 0.014 + c * 0.4}});
  brush.push_back({{0, end[1] + 0.045 * tl, end[2] + 0.004}, {0.011 + c * 0.3, 0.008 + c * 0.3}});
  f.limb("tail", 0.025, [&] { f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = brush, .k = 0.02}); });
  keep("goat", t, Known{onHead(k.j("Head"), hs, SLOPE), reach(0.232) - 0.232});
}

/** Short flecks that lie down the coat: salt, or pepper. */
double fleck(const Spot& p, double seed) { return edge(noise(p.x, p.y * 0.45, p.z * 0.8, 0.0062, seed), 0.58, 0.14); }

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Str& pat = t.pattern;
  const Known* m = recall<Known>("goat", t);
  const bool leg = p.part == "foreleg" || p.part == "hindleg" || p.part == "hoofskin", face = p.part == "head" || p.part == "muzzle", trunk = p.part == "trunk";
  const V3 q = m ? m->on(p.x, p.y, p.z) : V3{};
  const double hx = abs(q[0]), hy = q[1], hz = m ? q[2] - m->nose * smoothstep(0.09, 0.2, q[2]) : 0;
  const RGB &light = c["light"], &dark = c["dark"];
  if (m && gob(p, c, hx, hy, hz, SLOPE)) return;
  p.set(c["coat"]);
  const double back = trunk || p.part == "neck" ? edge(p.round + 7 * (noise(p.x, p.y, p.z, 0.03, 3) - 0.5), 74, 7) : 0, sock = leg ? edge(p.s + 0.03 * (noise(p.x, p.y, p.z, 0.02, 5) - 0.5), p.part == "foreleg" ? 0.53 : 0.52, 0.03) : 0;
  // two stripes from the horns through the eyes to the lips
  const double stripe = face ? (1 - edge(abs(hx - lerp(0.042, 0.03, smoothstep(0.08, 0.2, hz))), 0.0085, 0.003)) * edge(hy, 0.012, 0.012) * edge(hz, 0.03, 0.02) : 0;
  if (pat == "chamois") {
    p.mix(light, 0.35 * (trunk ? p.under(-30, 24) : 0)).mix(dark, max(back, sock)).mix(dark, stripe).mix(dark, face ? 0.9 * max(edge(hz, 0.2, 0.012), 1 - edge(hy, -0.02, 0.012)) : 0);
    if (trunk) p.mix(dark, p.under(-70, 8));
    if (p.on == "ear" || p.on == "beard" || p.part == "tail") p.mix(dark, 0.9);
  } else if (pat == "striped") {
    p.mix(light, max(stripe, sock)).mix(light, face ? edge(hz, 0.195, 0.012) : 0);
    if (p.part == "tail" || (trunk && p.s < 0.09)) p.mix(light, 0.9 * (p.part == "tail" ? p.under(0, 20) : 1));
    if (p.on == "ear") p.mix(light, 0.85);
  } else if (pat == "pied") {
    p.mix(light, patches(p, 0.2, 0.56, t.seed)).mix(light, sock).mix(light, face ? (1 - edge(hx, 0.014 + 0.05 * max(0.0, hz - 0.13), 0.004)) * edge(hy, 0.02, 0.01) : 0);
  } else if (pat == "halved") {
    p.set(light).mix(dark, edge(p.z + 0.05 * (noise(p.x, p.y, p.z, 0.06, t.seed) - 0.5), 0.03, 0.006));
  } else if (pat == "spotted") {
    p.mix(light, spots(p, 0.075, 0.31, t.seed) * (face || leg ? 0 : 1)).mix(dark, 0.85 * max(sock, back)).mix(dark, 0.8 * stripe);
    if (p.on == "ear" || p.on == "earIn") p.set(light).mix(dark, 0.7 * spots(p, 0.03, 0.26, t.seed));
  } else if (pat == "grizzled") {
    p.mix(light, 0.6 * fleck(p, 5)).mix(dark, 0.45 * fleck(p, 9)).mix(dark, max(back, sock)).mix(dark, face ? 0.85 * edge(hy, 0.05, 0.02) * edge(-hz, -0.11, 0.02) : 0).mix(light, face ? max(edge(hz, 0.195, 0.015), 0.8 * stripe) : 0);
  } else if (pat == "ibex") {
    p.mix(dark, 0.35 * (trunk || p.part == "neck" ? edge(p.round, 62, 40) : 0));
    if (trunk) p.mix(light, p.under(-46, 8)).mix(dark, 0.9 * (1 - edge(abs(p.round + 40 + 5 * (noise(p.x, p.y, p.z, 0.04, 2) - 0.5)), 8, 4)) * edge(p.s, 0.2, 0.05));
    if (leg) p.mix(dark, 0.9 * edge(p.nz, -0.1, 0.25) * edge(p.s, 0.32, 0.15)).mix(light, 0.8 * edge(-p.nz, 0.35, 0.2) * edge(p.s, 0.3, 0.1));
    if (p.part == "neck" || (trunk && p.s > 0.85)) p.mix(dark, 0.55 * p.under(-35, 30));
    if (p.on == "beard" || p.part == "tail") p.mix(dark, 0.9);
  }
  if (p.part == "udder") p.set(c["udder"]);
  if (p.on == "wattle") p.mix(light, 0.4);
  if (p.on == "earIn" && pat != "spotted") p.set(c["earIn"]);
  if (p.on == "lid") p.set(c["coat"]).mix(dark, pat == "chamois" || pat == "halved" ? 0.9 : 0.15);
  if (face) {
    const double nose = edge(hz + 0.45 * max(0.0, hy) - 0.9 * max(0.0, hx - 0.012), 0.234, 0.008) * edge(hy, -0.012, 0.006), lip = -0.009 + 0.55 * max(0.0, 0.162 - hz);
    p.mix(c["nose"], 0.85 * nose).mix(dark, 0.85 * (1 - edge(abs(hy - lip), 0.0022, 0.0016)) * edge(hz, 0.132, 0.008) * (1 - edge(hz, 0.166, 0.004)));
  }
}

void horning(Kit& k, const HeadFrame& h, double hs) {
  const Str kind = k.opt("horns");
  const double s = k.b("horns") * hs;
  const V3 at = h(0.019, 0.066, 0.05);
  if (kind == "short") horns(k, {.line = sweepBack(at, {.len = 0.1 * s, .up = 92, .bend = 42, .out = 0.022 * s}), .r = {0.0125 * s, 0.0155 * s}, .tip = 0.1, .keel = 0.2, .rings = 6, .deep = 0.16, .front = {0, 0, 1}});
  if (kind == "sabre") horns(k, {.line = sweepBack(at, {.len = 0.25 * s, .up = 88, .bend = 78, .out = 0.06 * s}), .r = {0.0155 * s, 0.022 * s}, .tip = 0.12, .hold = 1.2, .keel = 0.3, .rings = 13, .deep = 0.18, .front = {0, 0, 1}});
  if (kind == "ibex") horns(k, {.line = sweepBack(at, {.len = 0.62 * s, .up = 84, .bend = 134, .out = 0.115 * s}), .r = {0.022 * s, 0.034 * s}, .tip = 0.16, .hold = 1.5, .keel = 0.12, .rings = 17, .deep = 0.3, .front = {0, 0, 1}, .steps = 85});
  if (kind == "spiral") horns(k, {.line = corkscrew(at, {0.52, 1, -0.62}, {.len = 0.4 * s, .wind = 0.034 * s, .turns = 2.2}), .r = {0.021 * s, 0.027 * s}, .tip = 0.14, .hold = 1.1, .keel = 0.7, .screw = 2.2, .front = {0.6, 0, 1}, .steps = 60});
}

/** The long hair, by the kind of coat. */
void pelt(Kit& k) {
  const Str kind = k.opt("coat");
  const double l = k.b("hair");
  const V3 neck = k.j("Neck3");
  const double ny = neck[1], nz = neck[2], eyeZ = k.j("LeftEye")[2];
  const auto low = [&](const char* n, const char* up, double v) { return lerp(k.j(Str("Left") + up)[1], k.j(Str("Left") + n)[1], v); };
  // the tail is a brush, whatever the coat
  k.shag([](const ShagAt& q) { return q.part == "tail" && q.s > 0.3 ? 0.9 : 0; }, {.len = 0.045 * (0.7 + 0.3 * k.b("tail")), .wide = 0.012, .gap = 0.017, .rise = 0.3});
  if (kind == "short" || l < 0.1) return;
  const bool thick = kind == "thick";
  const double foreTo = low("Hand", "Forearm", thick ? 0.85 : 0.4), hindTo = low("Foot", "Shin", thick ? 0.9 : 0.4);
  const auto leg = [=](const ShagAt& q) { return (q.part == "foreleg" && q.y > foreTo) || (q.part == "hindleg" && q.y > hindTo); };
  if (kind == "ringlets") {
    strew(k, 0.036, [&](const ShagAt& q) { return q.part == "trunk" || q.part == "neck" || leg(q) ? (q.n.y > 0.95 ? 0 : 0.95) : q.part == "head" && q.z < eyeZ - 0.012 && q.n.y > 0.35 ? 1 : 0; }, [&](const Vec3& p, const Vec3& n, double id) {
      const bool head = p.y > ny + 0.02 && p.z > nz;
      ringlet(k, p.clone().addScaledVector(n, -0.004), head ? Vec3(n.x * 0.8, 0.1, 0.9) : n.clone().multiplyScalar(0.6).add(Vec3(0, -0.75, -0.05)),
        {.len = (head ? 0.075 : 0.105 + 0.055 * id) * l, .r = 0.0125, .wind = 0.0095, .turns = (head ? 1.6 : 2.4) + id, .droop = head ? 0.9 : 0.5, .phase = id * 6, .tip = 0.82});
    });
    return;
  }
  // over the sides it hangs like a skirt; along the back it stands in a crest
  k.shag([=](const ShagAt& q) { return q.part == "trunk" && q.round < (thick ? 78 : 30) && q.round > -70 ? 0.95 : 0; },
    {.len = (thick ? 0.075 : 0.125) * l, .wide = 0.02, .droop = 0.12, .gap = 0.03, .rise = 0.22, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.15, -1, -0.12); }});
  k.shag([](const ShagAt& q) { return q.part == "neck" && q.s > 0.08 && q.s < 0.88 ? 0.95 : 0; },
    {.len = (thick ? 0.07 : 0.1) * l, .wide = 0.0165, .droop = 0.12, .gap = 0.027, .rise = 0.22, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.25, -1, n.z > 0 ? 0.25 : -0.4); }});
  if (!thick) k.shag([](const ShagAt& q) { return q.part == "neck" && q.s > 0.12 && q.s < 0.95 && q.n.z > 0.45 ? 1 : q.part == "trunk" && q.s > 0.88 && q.n.z > 0.4 ? 1 : 0; },
    {.len = 0.165 * l, .wide = 0.018, .droop = 0.12, .gap = 0.026, .rise = 0.3, .way = [](const Vec3&, const Vec3&) { return Vec3(0, -1, 0.1); }});
  k.shag([=](const ShagAt& q) { return leg(q) ? 0.95 : 0; },
    {.len = (thick ? 0.075 : 0.07) * l, .wide = 0.0165, .droop = 0.12, .gap = 0.026, .rise = 0.16, .way = [](const Vec3&, const Vec3&) { return Vec3(0, -1, -0.12); }});
  k.shag([=](const ShagAt& q) { return (q.part == "trunk" || q.part == "neck") && q.round > (thick ? 70 : 74) ? 0.95 : 0; },
    {.len = (thick ? 0.075 : 0.055) * l, .wide = 0.014, .droop = 0.25, .gap = 0.021, .rise = thick ? 0.5 : 0.55, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.4, 0, -1); }});
  if (thick) k.shag([=](const ShagAt& q) { return q.part == "head" && q.z < eyeZ - 0.02 ? 0.9 : 0; },
    {.len = 0.035 * l, .wide = 0.012, .droop = 0.12, .gap = 0.02, .rise = 0.22, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.3, -0.8, -0.6); }});
}

void parts(Kit& k) {
  const Traits& t = k.traits;
  const double hs = headOf(t), e = k.b("ears");
  const HeadFrame h = headFrame(k.j("Head"), hs, SLOPE);
  const Known* m = recall<Known>("goat", t);
  const Reach z = [nose = m ? m->nose : 0](double v) { return v + nose * smoothstep(0.09, 0.2, v); };
  k.eye({.at = h(EYE), .r = 0.0192 * hs, .dir = {0.86, 0.02, 0.5}, .iris = 0.8, .pupil = 0.58, .shape = "bar", .lid = 16, .slant = 4});
  const List<V3> line = mapped(earLine(t), [&](const V3& p) { return h(p); });
  if (k.opt("ears") == "hanging") k.ear({.line = line, .face = {-1, 0, -0.25}, .wide = [=](double v) { return (0.021 + 0.009 * e) * hs * pow(sin(PI * (0.12 + 0.8 * pow(v, 0.9))), 0.65); }, .cup = 0.35});
  else k.ear({.line = line, .face = {0.1, 0.1, 1}, .wide = [=](double v) { return 0.0225 * hs * sqrt(e) * pow(sin(PI * pow(0.12 + 0.88 * v, 0.85)), 0.7) + 0.0004; }, .cup = 0.65});
  mouthful(k, h, hs, z);
  beard(k, h, hs, z, k.b("beard"));
  hooves(k, 0.72 + 0.24 * k.b("bulk"));
  horning(k, h, hs);
  if (k.opt("wattles") == "yes") k.sides([&](int s) {
    const V3 n = k.j("Neck3");
    if (const Opt<Vec3> p = k.flesh.hit({0, n[1] - 0.012, n[2]}, {0.45 * s, -0.35, 1})) k.lock(*p, {0.12 * s, -1, 0.1}, {.len = 0.062, .wide = 0.0095, .thick = 0.95, .on = "wattle", .belly = 0.75});
  });
  pelt(k);
  if (t.options["coat"] != "short") overcoat(k, (t.options["coat"] == "ringlets" ? 0.026 : 0.022) * clamp(k.b("hair"), 0, 1.4));
}

/** Up on its hind legs with the forefeet on a trunk or a wall before it, `k` of the way; `tuck` folds the forelegs on the way there. */
void upright(APose& p, const ClipContext& a, double k, double tuck) {
  rear(p, a, 62 * k);
  const double c = clamp(k, 0, 1), f = smoothstep(0.05, 0.4, k);
  p.z += 0.1 * c;
  p.y -= 0.1 * hold(k, -0.2, -0.09, -0.08, 0);
  p.leg("F", {.up = 0.3 * hold(k, 0.05, 0.2, 0.3, 0.45)});
  p.leg("FL", {.free = f, .joints = {34 - 20 * tuck, -6 + 60 * tuck, -6 - 90 * tuck, 24}}).leg("FR", {.free = f, .joints = {22 - 20 * tuck, 10 + 50 * tuck, -14 - 80 * tuck, 26}});
  p.leg("HL", {.out = 0.05 * c, .ahead = 0.1 * c, .splay = 6 * c}).leg("HR", {.out = 0.05 * c, .ahead = -0.1 * c, .splay = 6 * c});
  p.hips(-10 * c);
  p.neck({.up = (-22 - orElse(a.manner.neck, 0.0)) * c}).head({.up = -10 * c});
}
/** Lying on its side (`over` 1) with its legs as straight and stiff as they were when it stood, so much of it. */
void toppled(APose& p, double over, double stiff, double quiver) {
  // it turns over its feet, and they slide a little: the trunk comes down as the end of a pole does, till it lies on its side
  const Skel& s = p.skel;
  const double h = s.at[0].y, L = either(s.at[s.index["LeftThigh"]].y - s.at[s.index["LeftToe"]].y, h), a = (86 * over * PI) / 180;
  p.roll += 86 * over;
  p.x -= (0.35 * h * sin(a)) / L;
  p.y -= (h * (1 - cos(a)) - 0.07 * sin(a)) / L;
  p.lie = max(p.lie, smoothstep(0.5, 1, over));
  p.sink = 0.02;
  const double soft = 1 - stiff, free = max(stiff * smoothstep(0, 0.12, over), soft * smoothstep(0, 0.4, over));
  for (const auto& [id, d] : {std::pair{"FL", 9.0}, std::pair{"FR", 4.0}}) p.leg(id, {.splay = 7 * stiff, .free = free, .joints = {d + quiver - 14 * soft, 4 + 40 * soft, -4 - 50 * soft, 8}});
  for (const auto& [id, d] : {std::pair{"HL", -6.0}, std::pair{"HR", -2.0}}) p.leg(id, {.splay = 7 * stiff, .free = free, .joints = {d + 14 * stiff - quiver, -22 * stiff, 22 * stiff, 6}});
}

OwnClips clips() {
  using A = ClipContext;
  constexpr auto clip = clipOf;
  OwnClips all = CAPRINE();
  return all.take({
    {"Call", clip("Bleat", "voice", 1.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      bleat(p, t, a, {.long_ = 0.68, .rate = 11, .wide = 22, .up = 20});
    }, {.marks = {{"call", 0.32}}})},
    {"Scream", clip("Scream like a person", "voice", 2.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double breath = hold(t, 0.05, 0.4, 0.42, 0.55), k = hold(t, 0.42, 0.62, 1.85, 2.3), v = hold(t, 0.48, 0.58, 1.75, 2);
      p.up += 3 * breath - 2 * k;
      p.y -= 0.03 * k;
      p.leg("F", {.out = 0.07 * k});
      p.neck({.up = -9 * breath + 9 * k, .left = 6 * k * wave(t * 1.2)}).head({.up = -8 * breath + 34 * k + 1.5 * v * wave(t * 13), .tilt = 12 * k * wave(t * 1.2)});
      p.jaw(4 * breath + 36 * v + 3 * v * wave(t * 13));
      p.spine({.arch = -7 * breath + 11 * k});
      p.ears({.back = 30 * k, .out = 14 * k});
      p.tail({.up = 16 * k});
      p.blink(max(0.85 * v, blinks(t, 2.2, 2.42)));
    }, {.marks = {{"call", 0.5}}})},
    {"ButtHeads", clip("Rear up and butt heads", "tricks", 2.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // up on the hind legs with the head cocked, a moment of balance, and all of it comes down on the horns
      const double up = keys(t, {{0.12, 0}, {0.32, -5}, {0.82, 56}, {1.08, 60}, {1.4, -7}, {1.52, -3}, {1.8, 0}}), high = clamp(up / 58, 0, 1), hit = t < 1.4 ? 0 : ring(t - 1.4, 3.4, 0.55), cock = hold(t, 0.4, 0.75, 1.05, 1.36), low = hold(t, 1, 1.36, 1.46, 1.8);
      p.z += keys(t, {{0.75, 0}, {1.05, 0.14}, {1.4, 0.62}, {1.5, 0.5}, {2.2, 0.1}, {2.5, 0}});
      p.y -= 0.1 * hold(t, 0.05, 0.3, 0.34, 0.55) + 0.08 * hold(t, 1.36, 1.46, 1.5, 1.8);
      rear(p, a, up);
      const double f = hold(t, 0.4, 0.62, 1.12, 1.36), on = 0.72 * smoothstep(1.2, 1.38, t) * (1 - smoothstep(1.7, 2.05, t)), on2 = 0.66 * smoothstep(1.2, 1.4, t) * (1 - smoothstep(2.05, 2.4, t));
      const auto hop = [&](double a0, double b0) { return 0.12 * hold(t, a0, (a0 + b0) / 2, (a0 + b0) / 2, b0); };
      p.leg("FL", {.up = 0.55 * hold(t, 0.32, 0.5, 1.2, 1.4) + hop(1.7, 2.05), .ahead = on, .free = f, .joints = {8, 52, -92, -30}}).leg("FR", {.up = 0.55 * hold(t, 0.32, 0.5, 1.2, 1.42) + hop(2.05, 2.4), .ahead = on2, .free = f, .joints = {-8, 66, -112, -36}});
      p.leg("HL", {.up = hop(1.08, 1.32) + hop(1.85, 2.15), .ahead = 0.42 * smoothstep(1.08, 1.32, t) * (1 - smoothstep(1.85, 2.15, t)), .splay = 8 * high}).leg("HR", {.up = hop(0.9, 1.15) + hop(2.15, 2.45), .ahead = 0.3 * smoothstep(0.9, 1.15, t) * (1 - smoothstep(2.15, 2.45, t)), .splay = 8 * high});
      p.neck({.up = -26 * cock - (30 + orElse(a.manner.neck, 0.0)) * low + 9 * hit, .left = 10 * cock}).head({.up = -44 * cock - 30 * low + 16 * hit, .tilt = 24 * cock + 10 * hit});
      p.spine({.arch = 14 * low - 6 * cock});
      p.ears({.back = 30 * max(cock, low)});
      p.tail({.up = 20 * high});
      p.blink(max(hold(t, 1.36, 1.4, 1.5, 1.66), blinks(t, 2.1)));
    }, {.marks = {{"rise", 0.35}, {"clash", 1.4}}})},
    {"RearUp", clip("Up against the tree", "tricks", 1.1, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      upright(p, a, keys(t, {{0, 0}, {0.22, -0.09}, {0.78, 1.06}, {1.1, 1}}), t < 0.75 ? 0.6 * hold(t, 0.2, 0.4, 0.5, 0.75) : 0);
      p.head({.up = 0});
    }, {.into = "Browse", .marks = {{"hold", 0.7}}})},
    {"Browse", clip("Eat out of a tree", "tricks", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      upright(p, a, 1, 0);
      const double pick = hold(t, 0.3, 0.7, 0.85, 1.05) + hold(t, 2.2, 2.6, 2.8, 3), pull = hold(t, 0.85, 1, 1.1, 1.5) + hold(t, 2.8, 2.95, 3.05, 3.4), chewing = max(hold(t, 1.1, 1.3, 2, 2.3), hold(t, 3.1, 3.3, 4.6, 4.9));
      p.x += 0.03 * wave(u);
      p.up += 2 * wave(u + 0.2) - 4 * pull + 3 * pick;
      p.neck({.up = 11 * pick - 5 * pull, .left = 16 * wave(u)}).head({.up = 12 * pick - 14 * pull, .left = 8 * wave(u + 0.05), .tilt = 10 * wave(u)});
      p.jaw(12 * hold(t, 0.35, 0.6, 0.75, 0.88) + 12 * hold(t, 2.25, 2.5, 2.68, 2.82) + chewing * (5 + 5 * wave(t * 2.4))).turn("Jaw", 0, 7 * chewing * wave(t * 2.4 + 0.25), 0);
      // a hind foot finds a better place
      p.shift("HR", {.up = 0.07 * (hold(t, 3.4, 3.55, 3.55, 3.7) + hold(t, 4.5, 4.67, 4.67, 4.85)), .ahead = 0.07 * hold(t, 3.4, 3.7, 4.5, 4.85)});
      p.ears({.back = -8, .turn = 12 * hold(t, 1.4, 1.5, 1.9, 2.1)}, 'L');
      p.tail({.up = 12, .wave = 16 * hold(t, 0.6, 0.8, 1.6, 2), .at = t * 3});
      p.blink(blinks(t, 0.95, 2.9, 4.1));
    }, {})},
    {"BrowseEnd", clip("Down from the tree", "tricks", 0.95, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      upright(p, a, keys(t, {{0, 1}, {0.12, 1.05}, {0.62, -0.1}, {0.95, 0}}), 0.5 * hold(t, 0.12, 0.3, 0.42, 0.62));
    }, {.into = "Idle"})},
    {"Faint", clip("Go stiff and fall over", "tricks", 2.5, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // a fright, four legs like table legs, a wobble, and over it goes
      const double jump = hold(t, 0.1, 0.2, 0.22, 0.36), stiff = ramp(t, 0.12, 0.3), over = keys(t, {{0.6, 0}, {0.8, 6}, {0.93, 4}, {1.12, 12}, {1.28, 30}, {1.43, 52}, {1.66, 87}, {1.76, 83}, {1.9, 86}, {2.5, 86}}) / 86;
      p.y += 0.07 * jump;
      p.leg("*", {.up = 0.07 * jump});
      p.neck({.up = 16 * stiff * (1 - ramp(t, 1.1, 1.5)) + 4 * ring(t - 1.66, 4, 0.4)}).head({.up = 10 * stiff, .tilt = 6 * (t > 1.66 ? ring(t - 1.66, 4, 0.4) : 0)});
      toppled(p, over, stiff, wave(t * 14) * 1.6 * stiff);
      p.ears({.back = -12 * stiff});
      p.tail({.up = 34 * stiff});
      p.jaw(7 * hold(t, 0.1, 0.16, 0.3, 0.5));
      p.blink(blinks(t, 1.66));
    }, {.into = "Fainted", .marks = {{"fright", 0.12}, {"fall", 1.66}}})},
    {"Fainted", clip("Lie there, stiff", "tricks", 3, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      toppled(p, 1, 1, wave(t * 5) * 1.2 * hold(t, 1.4, 1.6, 2, 2.4));
      p.neck({.up = 0}).head({.up = 10});
      p.ears({.back = -12}).ears({.turn = 20 * hold(t, 1.8, 1.9, 2.1, 2.3)}, 'L');
      p.tail({.up = 34});
      p.spine({.arch = 1.5 * wave(u * 2)});
      // (it is awake all the time, and thinks about it)
      p.look(14 * wave(u), 10 * wave(u * 2));
      p.blink(blinks(t, 0.8, 2.4, 2.65));
    }, {})},
    {"FaintOver", clip("Up again as if nothing was", "tricks", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double over = keys(t, {{0.35, 1}, {0.95, 0.12}, {1.15, 0}}), soft = ramp(t, 0.15, 0.7);
      if (over > 0) toppled(p, over, 1 - soft, 0);
      const double s = keys(t, {{0.8, 1}, {1.2, 1}, {1.75, 0.44}, {1.95, 0.42}, {2.45, 0}});
      /** A leg as it lay, stiff, and how far it has come from there to where it is folded under. */
      struct Lain { LegPose* leg; double free; Doubles joints; double splay, w; };
      const auto lain = mapped(p.skel.legs, [&](const LegDef& l) { LegPose& leg = p.legs[l.id]; return Lain{&leg, leg.free, leg.joints, leg.splay, ramp(t, l.side > 0 ? 0.35 : 0.7, 1.12)}; });
      settle(p, a, s);
      if (t < 1.15) {
        couch(p, 1);
        for (const auto& [l, free, joints, splay, w] : lain) if (!joints.empty()) {
          l->splay = lerp(splay, l->splay, w);
          l->lay *= w;
          Doubles to = joints;
          for (size_t i = 0; i < to.size(); i++) to[i] = lerp(joints[i], i < l->joints.size() ? l->joints[i] : 0, l->free > 0 ? w : 0);
          l->joints = to;
          l->free = max(l->free, free * (1 - w));
        }
        p.roll -= 3 * (1 - ramp(t, 0.35, 1.1));
      }
      p.neck({.up = 14 * hold(t, 0.3, 0.7, 1, 1.4)}).head({.up = 10 * (1 - soft), .tilt = 10 * hold(t, 2.05, 2.12, 2.5, 2.7) * wave(t * 5)});
      p.ears({.out = 26 * hold(t, 2.05, 2.12, 2.5, 2.7) * abs(wave(t * 5))});
      p.tail({.up = 34 * (1 - soft), .wave = 18 * hold(t, 2, 2.1, 2.5, 2.75), .at = t * 5});
      p.blink(blinks(t, 0.4, 1.3, 2.3));
    }, {.into = "Idle"})},
    {"Peak", clip("Stand on a peak, all feet together", "tricks", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const Skel& s = p.skel;
      const double fore = s.at[s.index["LeftPaw"]].z / a.L, hind = s.at[s.index["LeftToe"]].z / a.L, mid = (fore + hind) / 2, sway = wave(u) + 0.4 * wave(u * 3 + 0.2);
      // four hooves on a place for one: the weight goes round over them, and the head and the tail against it
      p.leg("FL", {.out = -0.05, .ahead = mid - fore + 0.13}).leg("FR", {.out = -0.05, .ahead = mid - fore + 0.1}).leg("HL", {.out = -0.05, .ahead = mid - hind - 0.12}).leg("HR", {.out = -0.05, .ahead = mid - hind - 0.09});
      p.z += mid - 0.02 + 0.02 * wave(u * 2);
      p.y += 0.02;
      p.x += 0.035 * sway;
      p.roll -= 2.2 * sway;
      p.spine({.arch = 24 + 2 * wave(u * 2)});
      p.neck({.up = 10, .left = keys(t, {{0, 0}, {1, 30}, {2.4, 28}, {3.3, -26}, {4.8, -30}, {6, 0}})}).head({.up = -4 - 10 * hold(t, 2.6, 2.9, 3.1, 3.4), .left = keys(t, {{0, 0}, {1, 18}, {2.4, 16}, {3.3, -16}, {4.8, -18}, {6, 0}}), .tilt = -3 * sway});
      p.tail({.up = 8, .left = -14 * sway});
      p.ears({.turn = 14 * hold(t, 1.3, 1.45, 1.9, 2.2)}, 'R').ears({.back = 14 * hold(t, 3.8, 3.86, 3.9, 4.1)}, 'L');
      p.breathe(u * 2, 0.7);
      p.blink(blinks(t, 0.95, 3.1, 4.6));
    }, {})},
  });
}

SpeciesDef goat() {
  return {
    .id = "goat",
    .label = "Goat",
    .about = "Angular, bearded and never where it was put, from a kid to an ibex.",
    .group = "farm",
    .plan = "quadruped",
    .scale = 1,
    .sliders = {
      {"legs", {"Legs", 0.5, 1.3}},
      {"trunk", {"Length", 0.7, 1.3}},
      {"bulk", {"Bulk", 0.7, 1.5}},
      {"belly", {"Belly", 0.6, 1.6}},
      {"neck", {"Neck", 0.55, 1.35}},
      {"head", {"Head", 0.75, 1.45}},
      {"nose", {"Roman nose", -0.6, 2, 0.1}},
      {"ears", {"Ears", 0.4, 1.5}},
      {"horns", {"Horns", 0.35, 1.5}},
      {"beard", {"Beard", 0, 2.2}},
      {"hair", {"Hair", 0, 1.7}},
      {"tail", {"Tail", 0.4, 1.5}},
    },
    .options = {
      {"coat", {"Coat", {"short", "long", "ringlets", "thick"}}},
      {"horns", {"Horns", {"sabre", "none", "short", "spiral", "ibex"}}},
      {"ears", {"Ears", {"standing", "hanging"}}},
      {"udder", {"Udder", {"no", "yes"}}},
      {"wattles", {"Tassels at the throat", {"no", "yes"}}},
    },
    .patterns = {"chamois", "plain", "striped", "pied", "halved", "spotted", "grizzled", "ibex"},
    .colors = {{"coat", "#9c6a48"}, {"dark", "#2f2523"}, {"light", "#efe3cd"}, {"eyes", "#e0b545"}, {"nose", "#3a2c2a"}, {"earIn", "#d9a08e"}, {"mouth", "#6a3237"}, {"nostril", "#241a19"}, {"udder", "#e8b7a4"}, {"horn", "#9a8566"}, {"hoof", "#3c332d"}},
    .breeds = {
      {"dairy", {.label = "Dairy goat", .about = "Brown with a black stripe down the back, a full udder and two tassels at the throat.", .body = {{"beard", 0.75}, {"legs", 0.93}, {"belly", 1.15}, {"neck", 0.95}, {"head", 1.05}}, .options = {{"udder", "yes"}, {"wattles", "yes"}}}},
      {"pygmy", {.label = "Pygmy goat", .about = "As wide as it is long, on four short legs, and into everything.", .size = 0.62, .body = {{"legs", 0.58}, {"trunk", 0.84}, {"bulk", 1.42}, {"belly", 1.45}, {"neck", 0.72}, {"head", 1.22}, {"nose", -0.4}, {"ears", 0.8}, {"horns", 0.95}, {"beard", 0.6}, {"tail", 1.1}}, .options = {{"horns", "short"}}, .pattern = "grizzled", .colors = {{"coat", "#7f7a76"}, {"light", "#e4ddd2"}, {"dark", "#2b2829"}, {"horn", "#8d7c66"}}, .manner = {.neck = 8, .tail = 12, .wagRate = 1.6}}},
      {"billy", {.label = "Billy goat", .about = "The old buck: hair to his knees, a beard to match, and a smell that arrives first.", .size = 1.2, .body = {{"bulk", 1.22}, {"legs", 0.9}, {"neck", 0.95}, {"head", 1.06}, {"horns", 1.3}, {"beard", 1.8}, {"hair", 1.4}, {"ears", 0.95}, {"belly", 1.05}}, .options = {{"coat", "long"}}, .pattern = "halved", .colors = {{"dark", "#33292a"}, {"light", "#e9dfcf"}, {"coat", "#33292a"}, {"horn", "#85735a"}, {"eyes", "#e8c04c"}}, .manner = {.neck = 0, .head = -2, .tail = 8}}},
      {"angora", {.label = "Angora goat", .about = "Hung with silky white ringlets down to the hocks and a fringe over the eyes.", .size = 0.92, .body = {{"bulk", 1.05}, {"legs", 0.86}, {"neck", 0.85}, {"head", 1.02}, {"ears", 1.0}, {"horns", 0.95}, {"beard", 1}, {"hair", 1}, {"nose", 0.4}}, .options = {{"coat", "ringlets"}, {"ears", "hanging"}, {"horns", "sabre"}}, .pattern = "plain", .colors = {{"coat", "#efe6d4"}, {"light", "#f8f2e6"}, {"dark", "#8d7a62"}, {"nose", "#c79a90"}, {"earIn", "#e2ab9e"}, {"horn", "#bda885"}, {"eyes", "#c8963a"}, {"hoof", "#6b5a48"}}, .manner = {.neck = -2}}},
      {"nubian", {.label = "Long-eared goat", .about = "Tall and proud, a bowed nose, spots like spilt milk and ears down to the chin.", .size = 1.12, .body = {{"legs", 1.08}, {"nose", 1.45}, {"head", 0.96}, {"ears", 1.25}, {"beard", 0}, {"neck", 1.08}, {"bulk", 0.92}}, .options = {{"ears", "hanging"}, {"horns", "none"}}, .pattern = "spotted", .colors = {{"coat", "#8a4527"}, {"dark", "#2a1d1b"}, {"light", "#efe0c8"}, {"eyes", "#c98f34"}, {"earIn", "#d8a491"}}, .manner = {.neck = 7, .head = 5}}},
      {"screwhorn", {.label = "Screw-horned goat", .about = "A cliff goat with a ruff from chin to knees and horns wound like two corkscrews.", .size = 1.3, .body = {{"bulk", 1.12}, {"legs", 1.02}, {"neck", 1.02}, {"horns", 1.1}, {"beard", 2}, {"hair", 0.72}, {"ears", 0.8}, {"nose", 0.5}}, .options = {{"coat", "long"}, {"horns", "spiral"}}, .pattern = "ibex", .colors = {{"coat", "#a08263"}, {"dark", "#40332c"}, {"light", "#e8dcc6"}, {"horn", "#7d6850"}}, .manner = {.neck = 4}}},
      {"ibex", {.label = "Ibex", .about = "Lord of the crags, under ringed horns that reach half way down his back.", .size = 1.25, .body = {{"bulk", 1.24}, {"legs", 0.86}, {"neck", 0.8}, {"head", 1.0}, {"ears", 0.62}, {"beard", 0.7}, {"horns", 1.05}, {"tail", 0.7}, {"belly", 0.9}, {"nose", 0.3}}, .options = {{"horns", "ibex"}}, .pattern = "ibex", .colors = {{"coat", "#8d755c"}, {"dark", "#3b2f29"}, {"light", "#e4d8c2"}, {"horn", "#6f5d4a"}, {"eyes", "#d99c3a"}, {"hoof", "#29231f"}}, .manner = {.neck = 0, .head = 2, .tail = -30}}},
      {"mountain", {.label = "Mountain goat", .about = "A white shaggy hump in trousers, on black hooves that stick to anything.", .size = 1.35, .body = {{"bulk", 1.3}, {"legs", 0.82}, {"neck", 0.72}, {"head", 0.98}, {"ears", 0.7}, {"horns", 1.15}, {"beard", 1.3}, {"hair", 1}, {"belly", 0.9}, {"nose", 0}, {"tail", 0.7}}, .options = {{"coat", "thick"}, {"horns", "short"}}, .pattern = "plain", .colors = {{"coat", "#f1ebdf"}, {"light", "#fbf8f0"}, {"dark", "#2a2526"}, {"nose", "#2a2526"}, {"horn", "#2c2727"}, {"hoof", "#221e1e"}, {"eyes", "#8b5a2b"}, {"earIn", "#d9b7a6"}}, .manner = {.neck = -10, .head = 4, .tail = -26}}},
      {"kid", {.label = "Kid", .about = "Two buds for horns, four stilts for legs, and springs in all of them.", .size = 0.5, .body = {{"legs", 1.24}, {"trunk", 0.78}, {"bulk", 0.88}, {"belly", 0.85}, {"neck", 0.82}, {"head", 1.4}, {"nose", -0.6}, {"ears", 1.15}, {"horns", 0.42}, {"beard", 0}, {"tail", 1.2}}, .options = {{"horns", "short"}}, .pattern = "pied", .colors = {{"coat", "#a4663d"}, {"light", "#f3e9d8"}, {"eyes", "#c98f34"}, {"nose", "#b9857b"}, {"earIn", "#e0a898"}}, .manner = {.neck = 6, .tail = 14, .wag = 16, .wagRate = 2, .tempo = 1.25}}},
    },
    .skeleton = skeleton,
    .jawOpen = OPEN,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.045, .gap = 0.0115, .much = 0.32, .dark = 0.36, .light = 0.16},
    .parts = parts,
    .channels = {{"horn", {"leather", "horn"}}, {"hoof", {"leather", "hoof"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > k.j("Head")[1] - 0.2 ? 1.8 : 1.0; },
    .manner = {.neck = 4, .head = 0, .tail = 0, .tailRun = 14, .wag = 9, .wagRate = 1, .graze = 48},
    .gaits = GOING(),
    .clips = clips(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_goat() {
  bring_animals_clips_quadruped();
  bring_animals_caprines();
  animals::registerSpecies(animals::goat());
}
}  // namespace fx
