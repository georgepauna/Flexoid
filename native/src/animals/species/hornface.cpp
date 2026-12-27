#include "../../core/prims.h"
#include "../clips/fight.h"
#include "../dinosaurs.h"

namespace fx::animals {

using namespace dinosaurs;
using quadruped_clips::carried, quadruped_clips::QUADRUPED;

namespace {

constexpr int NECK = 3, TAIL = 8;

// ---- its shape ----------------------------------------------------------------------------------------------------------------------------------
/** By its build: 'horned', 'plated' or 'armoured'. */
const Rec<Skull>& SKULLS() {
  static const Rec<Skull> all{
      // a deep wedge that ends in a parrot's beak
      {"horned", {.top = {P(-0.014, 0.004, 0.052, 0.05, 0.046), P(0.035, 0.008, 0.06, 0.05, 0.048), P(0.08, -0.002, 0.051, 0.046, 0.04), P(0.125, -0.018, 0.037, 0.041, 0.03), P(0.158, -0.034, 0.025, 0.033, 0.022), P(0.18, -0.053, 0.0145, 0.023, 0.017)}, .low = {P(0.012, -0.062, 0.045, 0.022, 0.026), P(0.07, -0.062, 0.038, 0.02, 0.023), P(0.12, -0.066, 0.028, 0.015, 0.02), P(0.15, -0.07, 0.018, 0.011, 0.015), P(0.165, -0.071, 0.0105, 0.008, 0.009)},
                  .corner = 0.082, .eye = {0.055, 0.016, 0.06}, .eyeR = 0.0145, .look = {0.92, 0.04, 0.36}, .nostril = {0.029, -0.014, 0.137}, .nr = 0.0085, .hinge = {-0.036, 0}, .brow = 0.6, .cheek = 0.9}},
      // small, narrow and close to the ferns
      {"plated", {.top = {P(-0.01, 0.004, 0.036, 0.034, 0.032), P(0.035, 0.008, 0.041, 0.034, 0.034), P(0.08, 0, 0.032, 0.028, 0.028), P(0.125, -0.01, 0.024, 0.021, 0.02), P(0.155, -0.018, 0.017, 0.013, 0.0125)}, .low = {P(0.012, -0.043, 0.032, 0.017, 0.018), P(0.07, -0.043, 0.027, 0.015, 0.016), P(0.115, -0.04, 0.021, 0.012, 0.0135), P(0.145, -0.039, 0.0135, 0.0085, 0.0095)},
                  .corner = 0.07, .eye = {0.036, 0.013, 0.062}, .eyeR = 0.0145, .look = {0.92, 0.08, 0.36}, .nostril = {0.016, -0.004, 0.128}, .nr = 0.0045, .hinge = {-0.026, 0.002}, .brow = 0.4, .cheek = 0.7}},
      // as broad as it is long, and flat
      {"armoured", {.top = {P(-0.012, 0.004, 0.068, 0.04, 0.04), P(0.035, 0.008, 0.072, 0.042, 0.042), P(0.08, 0, 0.06, 0.038, 0.036), P(0.12, -0.01, 0.046, 0.031, 0.028), P(0.148, -0.02, 0.032, 0.02, 0.018)}, .low = {P(0.012, -0.049, 0.056, 0.019, 0.022), P(0.07, -0.049, 0.047, 0.017, 0.02), P(0.115, -0.047, 0.036, 0.014, 0.0155), P(0.138, -0.046, 0.024, 0.01, 0.011)},
                    .corner = 0.068, .eye = {0.065, 0.013, 0.058}, .eyeR = 0.0135, .look = {0.9, 0.1, 0.42}, .nostril = {0.028, -0.004, 0.132}, .nr = 0.007, .hinge = {-0.03, 0}, .brow = 0.8, .cheek = 0.6}},
  };
  return all;
}
struct Frame {
  YZ hips, loin, body, chest, root, head, tail;
  double long_, drop, hs;
  /** Heights of hip, knee and hock, and how far ahead of the hips each is; the same of shoulder, elbow and wrist (the shoulder's own is nought). */
  struct Hind { double hip, knee, hock, z, zKnee, zHock; } hind;
  struct Fore { double shoulder, elbow, wrist, zElbow, zWrist; } fore;
  double fx, hx;
  /** The trunk at rump, hips, loin, middle, chest and shoulders: half its width, up and down from the bone. */
  List<V3> trunk;
  V3 neck;
  /** The tail at its root and its end, and how fast it runs out. */
  V3 tailR;
  double leg;
};
const Rec<Frame>& FRAMES() {
  static const Rec<Frame> all{
      {"horned", {.hips = {0.43, -0.17}, .loin = {0.437, -0.085}, .body = {0.42, 0}, .chest = {0.385, 0.12}, .root = {0.378, 0.175}, .head = {0.388, 0.262}, .tail = {0.415, -0.245}, .long_ = 0.46, .drop = 0.17, .hs = 1.95, .hind = {0.38, 0.235, 0.105, 0, 0.03, -0.026}, .fore = {0.325, 0.2, 0.09, -0.03, -0.006}, .fx = 0.1, .hx = 0.086,
                  .trunk = {{0.098, 0.082, 0.1}, {0.134, 0.1, 0.135}, {0.158, 0.106, 0.166}, {0.17, 0.108, 0.176}, {0.152, 0.106, 0.15}, {0.118, 0.1, 0.12}}, .neck = {0.112, 0.1, 0.104}, .tailR = {0.08, 0.011, 1.05}, .leg = 1}},
      {"plated", {.hips = {0.5, -0.14}, .loin = {0.528, -0.055}, .body = {0.495, 0.035}, .chest = {0.405, 0.125}, .root = {0.355, 0.175}, .head = {0.285, 0.33}, .tail = {0.478, -0.215}, .long_ = 0.62, .drop = 0.1, .hs = 1.2, .hind = {0.43, 0.265, 0.115, 0, 0.03, -0.024}, .fore = {0.3, 0.185, 0.085, -0.03, -0.006}, .fx = 0.082, .hx = 0.074,
                  .trunk = {{0.088, 0.078, 0.1}, {0.12, 0.088, 0.15}, {0.136, 0.086, 0.19}, {0.14, 0.086, 0.186}, {0.122, 0.084, 0.142}, {0.09, 0.078, 0.1}}, .neck = {0.082, 0.062, 0.048}, .tailR = {0.082, 0.014, 0.95}, .leg = 1}},
      {"armoured", {.hips = {0.32, -0.16}, .loin = {0.332, -0.075}, .body = {0.326, 0.01}, .chest = {0.3, 0.115}, .root = {0.288, 0.17}, .head = {0.272, 0.25}, .tail = {0.302, -0.24}, .long_ = 0.56, .drop = 0.05, .hs = 1.42, .hind = {0.262, 0.17, 0.08, 0, 0.026, -0.02}, .fore = {0.24, 0.155, 0.072, -0.026, -0.006}, .fx = 0.125, .hx = 0.12,
                    .trunk = {{0.12, 0.066, 0.075}, {0.175, 0.082, 0.104}, {0.205, 0.088, 0.124}, {0.214, 0.088, 0.13}, {0.182, 0.084, 0.112}, {0.132, 0.076, 0.09}}, .neck = {0.108, 0.082, 0.076}, .tailR = {0.088, 0.03, 0.8}, .leg = 0.94}},
  };
  return all;
}
struct Body : Head {
  double w = 1;
  Line L;
  double eyes = 1;
  Str kind;
  const Frame* frame = nullptr;
  Fn<double(double f)> tail;
  double leg = 1;
  double frill = 0;
};
const Body& bodyOf(const Skel& s) { return *s.kept.find<Body>(); }
bool has(const Str& name, const char* what) { return name.find(what) != Str::npos; }

Skel skeleton(const Traits& t) {
  const Rec<double>& b = t.body;
  const Str kind = t.options["build"];
  const Frame& F = FRAMES()[kind];
  const double w = b["bulk"], hs = F.hs * b["head"] * (1 + 0.13 * t.toon), foot = 0.034, tr = b["trunk"], l = b["legs"];
  const auto up = [&](double y) { return foot + (y - foot) * l; };
  const double lift = up(F.body[0]) - F.body[0];
  const auto Q = [&](const YZ& p) { return YZ{p[0] + lift, p[1] * tr}; };
  const YZ root = Q(F.root), head0 = Q(F.head);
  const double long_ = lerp(1, b["neck"], 1);
  const YZ head{root[0] + (head0[0] - root[0]) * long_, root[1] + (F.head[1] - F.root[1]) * long_};
  const List<YZ> neck = filled(NECK, [&](int i) { const double f = double(i) / NECK; return YZ{lerp(root[0], head[0], f) + 0.012 * sin(PI * f), lerp(root[1], head[1], f)}; });
  const YZ tz = Q(F.tail);
  const List<YZ> tail = filled(TAIL + 1, [&](int i) { const double f = double(i) / TAIL; return YZ{tz[0] - F.drop * b["tail"] * l * sin(min(1, f * 1.15) * PI * 0.5) + (kind == "plated" ? 0.12 * f * f * b["tail"] : 0), tz[1] - F.long_ * b["tail"] * f}; });
  const auto z = [&](double v) { return v < 0.08 ? v : 0.08 + (v - 0.08) * b["snout"]; };
  Skull skull = SKULLS()[kind];
  for (Prof& q : skull.top) q.z = z(q.z);
  for (Prof& q : skull.low) q.z = z(q.z);
  skull.corner = z(skull.corner);
  skull.nostril[2] = z(skull.nostril[2]);
  skull.eyeR = skull.eyeR * 1.1 * b["eyes"];
  skull.brow = skull.brow * (1 - 0.8 * smoothstep(1.05, 1.3, b["eyes"]));
  const dinosaurs::Place H = headFrame({0, head[0], head[1]}, hs, NOD), J = jawFrame(H, skull.hinge, OPEN);
  const V3 hinge = H(0, skull.hinge[0], skull.hinge[1]);
  const Frame::Hind& hi = F.hind;
  const Frame::Fore& fo = F.fore;
  const double zs = (F.chest[1] + 0.012) * tr, zb = (F.hips[1] + 0.005) * tr, wide_ = 0.35 + 0.65 * w;
  Skel s = quadruped({
      .body = Q(F.body), .loin = Q(F.loin), .hips = Q(F.hips), .chest = Q(F.chest), .neck = neck, .head = head, .jaw = {hinge[1], hinge[2]}, .tail = tail,
      .fore = {.x = F.fx * wide_, .blade = {up(fo.shoulder + 0.085), zs - 0.02}, .shoulder = {up(fo.shoulder), zs}, .elbow = {up(fo.elbow), zs + fo.zElbow}, .wrist = {up(fo.wrist), zs + fo.zWrist}, .ball = {foot, zs + 0.004}},
      .hind = {.x = F.hx * wide_, .hip = {up(hi.hip), zb + hi.z}, .knee = {up(hi.knee), zb + hi.zKnee}, .hock = {up(hi.hock), zb + hi.zHock}, .ball = {foot, zb - 0.002}},
      .eye = H(skull.eye),
  });
  s.bone("Tongue", "Jaw", J(0, -0.045, 0.05)).bone("Tongue2", "Tongue", J(0, -0.045, 0.085));
  const double r0 = F.tailR[0], r1 = F.tailR[1], runs = F.tailR[2], G = lerp(0.35, 1, w);
  Body o;
  o.hs = hs, o.H = H, o.J = J, o.skull = skull;
  o.w = w, o.eyes = b["eyes"], o.leg = l, o.kind = kind, o.frame = &F;
  o.frill = t.options["frill"] == "none" || kind != "horned" ? 0 : b["frill"];
  o.L = Line(s, [&](const Str& n) { return has(n, "Neck") || has(n, "Head") || has(n, "Tail") ? 0 : 0.045 * w; });
  o.tail = [=](double f) { return (r0 * G - r1) * pow(1 - f, runs) + r1 * lerp(0.7, 1, w); };
  s.kept.set(std::move(o));
  if (t.options["egg"] == "shell") eggBones(s, {.r = 0.38, .h = 0.46, .rim = 4});
  s.kept.set(Mouth{v3(H(0, -0.055, skull.top.back().z))});
  return s;
}

// ---- its flesh --------------------------------------------------------------------------------------------------------------------------------------
void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Body& b = bodyOf(k.skel);
  const dinosaurs::Place& H = b.H;
  const Frame& F = *b.frame;
  const Str& kind = b.kind;
  const double w = b.w, hs = b.hs, G = lerp(0.3, 1, w), V = lerp(0.6, 1, w), lg = 1.1 * lerp(0.62, 1, w) * F.leg;
  const V3 hi = k.j("Hips"), lo = k.j("Loin"), bo = k.j("Body"), ch = k.j("Chest");
  const List<V3> T = mapped(F.trunk, [&](const V3& r) { return V3{r[0] * G, r[1] * V, r[2] * V}; });
  f.cell = 0.0128;
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {{0, hi[1] - 0.012, hi[2] - 0.07}, T[0]}, {{0, hi[1] - 0.02, hi[2]}, T[1]}, {{0, lo[1] - 0.034, lo[2]}, T[2]}, {{0, bo[1] - 0.034, bo[2]}, T[3]}, {{0, ch[1] - 0.026, ch[2] - 0.006}, T[4]}, {{0, ch[1] - 0.012, ch[2] + 0.052}, T[5]},
  }, .k = 0.05, .e = kind == "armoured" ? 2.3 : 2.0});
  const List<Str>& names = k.skel.roles.neck;
  const List<V3> nk = mapped(names, [&](const Str& n) { return k.j(n); });
  const double N = double(nk.size()), n0 = F.neck[0], n1 = F.neck[1], n2 = F.neck[2];
  f.tube({.part = "neck", .bones = listOf<Str>("Chest", names, "Head"), .keys = listOf<TubeKey>(
    TubeKey{{0, ch[1] - 0.01, ch[2] + 0.03}, {n0 * G, n0 * G * 0.95, n0 * G * 1.05}},
    mapped(nk, [&](const V3& p, int i) { const double r = lerp(n1 * G, n2 * lerp(G, hs / F.hs, 0.6), i / N); return TubeKey{{0, p[1] - 0.004, p[2]}, {r * 0.95, r, r * 1.05}}; }),
    TubeKey{H(0, 0, 0.002), n2 * lerp(G, hs / F.hs, 0.6) * 0.96}), .k = 0.045});
  const List<Str>& tail = k.skel.roles.tail;
  const V3 end = k.j(tail[TAIL - 1]), last = k.j(tail[TAIL - 2]);
  const double flat = kind == "armoured" ? 1.18 : 0.92;
  f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = listOf<TubeKey>(
    TubeKey{{0, hi[1] - 0.022, hi[2] - 0.05}, {T[0][0] * 0.96, T[0][1], T[0][2]}},
    mapped(tail, [&](const Str& n, int i) { const double r = b.tail((i + 0.2) / TAIL); return TubeKey{k.j(n), {r * flat, r, r * 1.05}}; }),
    TubeKey{{0, 2 * end[1] - last[1], 2 * end[2] - last[2]}, max(0.008, b.tail(1) * 0.8)}), .k = 0.045});
  if (k.opt("end") == "club") {
    // bone grown over the last joints of the tail: a lobe on each side and a knob behind
    const double c = 1.32 * max(0.2, k.b("spikes")), y = 2 * end[1] - last[1], z = 2 * end[2] - last[2];
    f.both([&] { f.ball({.part = "club", .bone = tail[TAIL - 1], .at = {0.047 * c, y, z + 0.012}, .r = {0.055 * c, 0.042 * c, 0.068 * c}, .k = 0.012}); });
    f.ball({.part = "club", .bone = tail[TAIL - 1], .at = {0, y - 0.002, z - 0.045 * c}, .r = {0.046 * c, 0.036 * c, 0.042 * c}, .k = 0.012});
  }
  skullFlesh(k, b, 0.003);

  const V3 sp{1, 0, 0};
  f.both([&] {
    const V3 sh = k.j("LeftUpperArm"), el = k.j("LeftForearm"), wr = k.j("LeftHand"), ba = k.j("LeftPaw"), hp = k.j("LeftThigh"), kn = k.j("LeftShin"), ho = k.j("LeftFoot"), bt = k.j("LeftToe");
    f.limb("fore", 0.042, [&] {
      f.tube({.part = "arm", .bones = {"Chest", "LeftBlade", "LeftUpperArm", "LeftForearm", "LeftHand", "LeftPaw"}, .keys = {
        {{sh[0] * 0.78, sh[1] + 0.07, sh[2] - 0.016}, {0.044 * G, 0.066 * G}}, {{sh[0] * 1.02, sh[1] + 0.004, sh[2]}, {0.056 * lg, 0.076 * lg}}, {{el[0] + 0.01, el[1], el[2]}, {0.045 * lg, 0.056 * lg}}, {mix3(el, wr, 0.55, 0.004), {0.038 * lg, 0.042 * lg}}, {wr, {0.037 * lg, 0.039 * lg}}, {{ba[0], 0.046, ba[2] + 0.002}, {0.043 * lg, 0.046 * lg}}, {{ba[0], 0.018, ba[2] + 0.007}, {0.05 * lg, 0.054 * lg}},
      }, .k = 0.022, .side = sp, .cap = 0.3});
    });
    f.limb("hind", 0.048, [&] {
      f.tube({.part = "thigh", .bones = {"Hips", "LeftThigh", "LeftShin", "LeftFoot", "LeftToe"}, .keys = {
        {{hp[0] * 0.76, hp[1] + 0.045, hp[2] - 0.004}, {0.05 * G, 0.085 * G}}, {{hp[0] * 1.0, hp[1] - 0.02, hp[2] + 0.008}, {0.066 * lg, 0.098 * lg}}, {{kn[0], kn[1], kn[2] - 0.004}, {0.053 * lg, 0.066 * lg}}, {mix3(kn, ho, 0.55), {0.043 * lg, 0.05 * lg}}, {ho, {0.041 * lg, 0.045 * lg}}, {{bt[0], 0.048, bt[2] + 0.002}, {0.046 * lg, 0.05 * lg}}, {{bt[0], 0.018, bt[2] + 0.009}, {0.053 * lg, 0.06 * lg}},
      }, .k = 0.022, .side = sp, .cap = 0.3});
    });
    const auto wrinkles = [&](const V3& q, double r, const V2& at) {
      for (double o : at) f.crease({{q[0] - r * lg * 0.5, q[1] + o, q[2] + r * lg * 0.95}, {q[0] + r * lg * 0.62, q[1] + o + 0.004, q[2] + r * lg * 0.75}, {q[0] + r * lg * 0.95, q[1] + o + 0.002, q[2] - r * lg * 0.1}}, 0.0095, 0.0042);
    };
    wrinkles(el, 0.052, {-0.016, 0.004});
    wrinkles(kn, 0.062, {-0.016, 0.004});
    wrinkles(wr, 0.039, {0.01, -0.008});
    wrinkles(ho, 0.045, {0.01, -0.008});
    f.crease({{sh[0] * 0.8, sh[1] + 0.085, sh[2] - 0.066 * G}, {sh[0] + 0.022, sh[1] + 0.01, sh[2] - 0.076 * lg}, {el[0] + 0.035, el[1] + 0.03, el[2] - 0.046 * lg}}, 0.0145, 0.0065);
    f.crease({{hp[0] * 0.8, hp[1] + 0.085, hp[2] + 0.06 * G}, {hp[0] + 0.034, hp[1] - 0.005, hp[2] + 0.1 * lg}, {kn[0] + 0.034, kn[1] + 0.03, kn[2] + 0.06 * lg}}, 0.0145, 0.0065);
    // ribs, and the folds where the neck goes into the shoulders
    if (kind != "armoured") for (int i = 0; i < 4; i++) { const double z = bo[2] + 0.07 - 0.043 * i; f.crease({{T[3][0] * 0.62, bo[1] + 0.02, z + 0.014}, {T[3][0] * 0.99, bo[1] - 0.05, z}, {T[3][0] * 0.8, bo[1] - 0.034 - T[3][2] * 0.66, z - 0.018}}, 0.012, -0.0032); }
    f.crease({{n0 * G * 0.5, ch[1] + n0 * 0.75, ch[2] + 0.055}, {n0 * G * 1.02, ch[1] - 0.01, ch[2] + 0.066}, {n0 * G * 0.6, ch[1] - n0 * 0.95, ch[2] + 0.055}}, 0.012, 0.0046);
    if (kind == "horned") {
      // the bone the brow horns stand on, and the cheek drawn out to a point
      if (k.opt("horns") == "three" || k.opt("horns") == "brow") f.ball({.part = "brow", .bone = "Head", .at = H(0.04, 0.05, 0.05), .r = {0.02 * hs, 0.018 * hs, 0.024 * hs}, .k = 0.012 * hs});
      f.ball({.part = "cheek", .bone = "Head", .at = H(0.062, -0.046, 0.022), .r = {0.02 * hs, 0.018 * hs, 0.026 * hs}, .k = 0.012 * hs});
      if (b.frill) f.tube({.part = "neck", .bones = {"Head"}, .keys = {{H(0, 0.02, 0.012), {0.05 * hs, 0.036 * hs}}, {H(0, 0.028, -0.022), {0.052 * hs, 0.03 * hs}}}, .k = 0.02 * hs});
    }
  });
  f.finer('y', -0.01, 0.045, 1.2);
  f.finer('z', H(0, 0, 0.03)[2], H(0, 0, 0.19)[2], kind == "horned" ? 1.5 : 1.8);
  f.finer('y', H(0, -0.08, 0.02)[1], H(0, 0.05, 0.02)[1], 1.25);
}

// ---- the frill -----------------------------------------------------------------------------------------------------------------------------------------
/** How far round it goes, degrees from straight up, and how it is built up from the skull: up and back, its sides bent forward again like a collar. */
constexpr double ROUND = 118, FY = 0.012, FZ = 0.006, LEAN = 44;
double edgeOf(double deg, const Str& form, double f) {
  const double a = abs(deg), low = smoothstep(70, ROUND, a);
  const double r = form == "heart" ? 0.128 + 0.03 * exp(-pow((a - 30) / 24, 2)) - 0.014 * exp(-pow(a / 12, 2)) : form == "square" ? 0.12 + 0.034 * exp(-pow((a - 38) / 20, 2)) : 0.132 + 0.016 * cos(2 * a * D);
  return 1.16 * f * r * lerp(1, 0.62, low);
}
V3 frillPoint(const Body& b, double deg, double r, double big, double off = 0) {
  const double a = deg * D, s = sin(a), c = cos(a), v = r / big, y = r * c * (c > 0 ? cos(LEAN * D) * 1.12 : 0.9), z = -r * (max(0, c) * sin(LEAN * D) + 0.42 * s * s) + 0.16 * big * v * v * abs(s);
  return b.H(r * s * 1.02, FY + y + off * sin(LEAN * D), FZ + z + off * cos(LEAN * D));
}
/** A place of the frill by its own measures, from where it is: degrees from straight up (its left over 0), and how far out, 1 at the edge. */
struct OnFrill { double deg, f; };
OnFrill frillAt(const Spot& p, const Body& b, const Str& form) {
  const V3 o = b.H(0, FY, FZ);
  const double x = (p.x - o[0]) / b.hs / 1.02, y = (p.y - o[1]) / b.hs, u = y > 0 ? y / (cos(LEAN * D) * 1.12) : y / 0.9, deg = atan2(x, u) / D;
  return {deg, hypot(x, u) / edgeOf(deg, form, b.frill)};
}
void frill(Kit& k) {
  const Body& b = bodyOf(k.skel);
  if (!b.frill) return;
  const Str form = k.opt("frill");
  const double hs = b.hs, spikes = k.b("spikes"), big = 0.17 * b.frill;
  const Skin skin = k.on("Head");
  const int nc = k.n(104), rows = k.n(26);
  const auto hem = [&](double deg) { return edgeOf(deg, form, b.frill) * (1 + (form == "spiked" ? 0 : 0.035) * (abs(sin(deg * 9 * D)) - 0.6)); };
  k.coat("frill", [&](Sink& s) {
    for (int g : {1, -1}) {
      const int nr = g > 0 ? rows : int(ceil(rows / 3.0));
      Floats pts((nr + 1) * (nc + 1) * 3), hint(pts.size());
      for (int i = 0; i <= nr; i++) for (int j = 0; j <= nc; j++) {
        // thin like a plate, thicker along the edge, and ridges that run out to it
        const double v = pow(double(i) / nr, 0.85), deg = lerp(-ROUND, ROUND, double(j) / nc), r = lerp(0.035, hem(deg), v), t = i == nr ? 0 : 0.0065 + 0.0055 * exp(-pow((v - 0.9) / 0.09, 2)) + 0.002 * max(0, cos(deg * 9 * D)) * v;
        const int n = (i * (nc + 1) + j) * 3;
        v3(frillPoint(b, deg, r, big, g * t)).toArray(pts, n);
        Vec3(0, 0.7 * g, 0.7 * g).toArray(hint, n);
      }
      addGrid(s, nr + 1, nc + 1, pts, [&](int, int) -> const Skin& { return skin; }, {.hint = &hint});
    }
  });
  // what is set along its edge
  const auto out = [&](double deg, double len, double r, double lean, double wide_ = 0, double curl = 0) {
    const double e = hem(deg), l = len * hs, side = either(sign(deg), 1);
    const Vec3 a = v3(frillPoint(b, deg, e * 0.93, big)), d = v3(frillPoint(b, deg, e, big)).sub(v3(frillPoint(b, deg, e * 0.8, big))).normalize();
    const Vec3 m = a.clone().addScaledVector(d, l * 0.5).add(Vec3(side * wide_ * l * 0.5, lean * l * 0.18, 0)), z = a.clone().addScaledVector(d, l).add(Vec3(side * wide_ * l, lean * l, curl * l));
    const SpikeOptions as{.cols = 8, .steps = 7};
    if (len > 0.04) horn(k, {a, m, z}, r * hs, skin, as);
    else k.spike("horn", {a, m, z}, r * hs, skin, as);
  };
  if (form != "spiked") for (int i = -9; i <= 9; i++) { const double deg = (i + 0.5) * 12.3; if (abs(deg) < ROUND - 3) out(deg, 0.024, 0.0125, 0); }
  if (spikes <= 0.05) return;
  struct Spear { double deg, len, wide; };
  if (form == "spiked") k.sides([&](int s) { for (const Spear& e : {Spear{15, 0.15, 0.1}, Spear{41, 0.135, 0.22}, Spear{68, 0.1, 0.2}, Spear{93, 0.062, 0.1}}) out(e.deg * s, e.len * spikes, 0.0165 * lerp(0.7, 1, spikes), 0.1, e.wide); });
  if (form == "heart") k.sides([&](int s) { out(30 * s, 0.075 * spikes, 0.0165, -0.45, 0.1, 0.75); });
  if (form == "square") k.sides([&](int s) { out(37 * s, 0.13 * spikes, 0.0175, 0.05, 0.42); out(66 * s, 0.05 * spikes, 0.0125, 0, 0.2); });
}

// ---- its coat ------------------------------------------------------------------------------------------------------------------------------------------
void paintFrill(Spot& p, const Rec<RGB>& c, const Traits& t, const Body& b) {
  const OnFrill at = frillAt(p, b, t.options["frill"]);
  const double deg = at.deg, f = at.f, a = abs(deg);
  const Cell q = cells(p.x, p.y, p.z, 0.02 * lerp(0.75, 1, b.frill), 8, 0.7);
  const double id = q.id, gap = q.d2 - q.d;
  const bool front = p.nz * 0.75 + p.ny * 0.5 > 0;
  p.set(front ? c["frill"] : c["back"]);
  if (front) {
    const double v = f + 0.03 * (id - 0.5);
    if (t.pattern == "saddled" || t.pattern == "spotted") {
      // a pair of eyes that are none
      const double d = hypot((a - 40) * 0.0125, v - 0.6) + 0.02 * (id - 0.5), e = hypot((a - 88) * 0.012, v - 0.62);
      p.mix(c["rim"], edge(0.36, d, 0.02)).mix(c["mark"], edge(0.28, d, 0.02)).mix(c["eyespot"], edge(0.13, d, 0.02));
      if (e < 0.24) p.mix(e < 0.15 ? c["mark"] : c["rim"], 1);
    } else if (t.pattern == "barred" || t.pattern == "banded") {
      const double w = tri(deg / (t.pattern == "barred" ? 27 : 36) + 0.5) + 0.06 * (id - 0.5), m = w - lerp(0.72, 0.34, smoothstep(0.25, 1, v));
      if (v > 0.3 && m > -0.09) p.mix(m > 0 ? c["mark"] : c["rim"], 1);
    } else if (t.pattern == "toothed") {
      const double m = v - 0.45 - 0.3 * tri(deg / 30 + 0.5);
      if (m > -0.05) p.mix(m > 0 ? c["mark"] : c["rim"], 1);
    }
    p.mix(c["coat"], edge(0.34 + 0.05 * (id - 0.5), v, 0.02));
  }
  const bool m = f > 0.875;
  if (m) p.set(c["rim"]);
  p.tone(0.94 + 0.11 * id).mix(c["ink"], 0.42 * (1 - edge(gap, 0.1, 0.09)) * (m ? 0.4 : 1)).mix(c["ink"], 0.75 * (1 - edge(abs(f - 0.875), 0.007, 0.007)));
}
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Body& b = chart(t, [](const Traits& u) { return Body(bodyOf(skeleton(u))); });
  const std::string_view part = p.part;
  const bool leg = part == "thigh" || part == "arm";
  if (p.on == "frill") return paintFrill(p, c, t, b);
  if (p.on == "plate" || p.on == "plateRim") {
    if (b.kind == "armoured") return void(p.set(c["plate"]).tone(0.9 + 0.2 * noise(p.x, p.y, p.z, 0.045, 3)).mix(c["rim"], 0.55 * edge(p.ny, 0.72, 0.2)));
    // dark at the root, veins that spread from it, and a bright edge
    if (p.on == "plateRim") return void(p.set(c["rim"]).tone(0.96 + 0.08 * hash(floor(p.z / 0.02))));
    const double v = b.L.on(p.x, p.y, p.z).over - 0.1 + 0.03 * noise(p.x, p.y, p.z, 0.05, 3), n = noise(p.y * 0.6, p.z * 1.8, p.x > 0 ? 3 : 9, 0.05, 11);
    p.set(c["plate"]).mix(c["mark"], edge(0.055, v, 0.03)).mix(c["mark"], 0.62 * edge(0.035, abs(n - 0.5), 0.02) * edge(0.2, v, 0.09));
    return;
  }
  if (p.on == "spine") return void(p.set(c["frill"]).tone(0.95 + 0.12 * noise(p.x, p.y, p.z, 0.03, 3)));
  if (part == "club") return void(p.set(c["back"]).mix(c["plate"], 0.55).tone(0.84 + 0.3 * noise(p.x, p.y, p.z, 0.05, 5)).mix(c["ink"], 0.4 * edge(noise(p.x, p.y, p.z, 0.02, 8), 0.66, 0.06)));
  if (p.on == "lid" || part == "head" || part == "jaw" || part == "brow" || part == "cheek") return face(p, c, b, {.band = t.options["mask"] != "none", .beak = b.skull.top.back().z - (b.kind == "horned" ? 0.045 * t.body["snout"] : 0.03), .size = 0.0155 * lerp(1, b.hs, 0.7), .ear = 0.075});
  const double top = 0.27 * b.leg + 0.05 * (hash(floor(p.z / 0.024) + 7 * floor(p.x / 0.03)) - 0.5);
  const Scale scale = hide(p, c, b.L, t, {.size = leg ? 0.026 : 0.031, .back = 50, .light = -14, .belly = -42, .ink = 0.9, .tile = 0.045}, {}, leg && (p.y < top || p.side * p.nx < 0.2));
  if (leg) {
    legBars(p, scale, c, t, 0.08, 0.085, 0.26 * b.leg);
    if (p.y < 0.047) p.mix(c["foot"], edge(0.047 - p.y, 0.004 * (1 + scale.id), 0.004));
    if (p.y < 0.005) p.mix(c["ink"], 0.4);
  }
}

// ---- what is not skin ------------------------------------------------------------------------------------------------------------------------------
void parts(Kit& k) {
  const Body& b = bodyOf(k.skel);
  const dinosaurs::Place& H = b.H;
  const Str &kind = b.kind, horns = k.opt("horns");
  const double hs = b.hs, lg = 1.1 * lerp(0.62, 1, b.w) * b.frame->leg, hn = k.b("horns"), spikes = k.b("spikes");
  const Skin head = k.on("Head");
  skullParts(k, b, {.round = true, .lid = 12});
  k.sides([&](int s, const Str& side) {
    const V3 toe = k.j("LeftToe"), paw = k.j("LeftPaw");
    const auto nail = [&](const char* on, const V3& c, const V2& r, double a, double z) {
      const Vec3 d(sin(a * D) * s, 0, cos(a * D));
      k.bead("claw", Vec3(c[0] * s + d.x * r[0], 0.013 * z, c[2] + d.z * r[1]), {0.0135 * z, 0.0145 * z, 0.0105 * z}, k.on(side + on), {.rows = 6, .cols = 9, .turn = {0, a * s, 0}});
    };
    for (double a : {-40, 0, 40}) nail("Toe", {toe[0], 0, toe[2] + 0.009}, {0.05 * lg, 0.056 * lg}, a, lg);
    for (double a : {-46, -8, 30, 66}) nail("Paw", {paw[0], 0, paw[2] + 0.007}, {0.047 * lg, 0.05 * lg}, a, lg * 0.84);
  });
  if (kind == "horned") {
    frill(k);
    if ((horns == "three" || horns == "brow") && hn > 0.05) k.sides([&](int s) { horn(k, {H(0.041 * s, 0.05, 0.05), H((0.041 + 0.012 * hn) * s, 0.055 + 0.05 * hn, 0.058 + 0.022 * hn), H((0.041 + 0.024 * hn) * s, 0.055 + 0.088 * hn, 0.062 + 0.075 * hn), H((0.041 + 0.024 * hn) * s, 0.055 + 0.112 * hn, 0.064 + 0.148 * hn)}, 0.0192 * hs * lerp(0.7, 1, min(1, hn)), head, {.cols = 11, .steps = 10}); });
    const double nose = horns == "three" ? 0.5 : horns == "nose" ? 1.2 : horns == "bump" ? 0.22 : 0, z = b.skull.nostril[2] - 0.012;
    if (nose && hn > 0.05) { const double n = nose * hn, y = -0.018 + 0.036; horn(k, {H(0, y, z), H(0, y + 0.05 * n, z + 0.02 * n), H(0, y + 0.098 * n, z + 0.026 * n), H(0, y + 0.138 * n, z + 0.02 * n)}, 0.0175 * hs * lerp(0.55, 1, min(1, n)), head, {.cols = 10, .flat = 0.8, .steps = 9}); }
    const double cheek = lerp(0.45, 1, clamp(hn, 0, 1));
    k.sides([&](int s) { horn(k, {H(0.07 * s, -0.048, 0.02), H((0.07 + 0.018 * cheek) * s, -0.048 - 0.014 * cheek, 0.016), H((0.07 + 0.028 * cheek) * s, -0.048 - 0.032 * cheek, 0.008)}, 0.0125 * hs, head, {.cols = 8, .steps = 4}); });
  }
  const Backbone line = backbone(k);
  const Rec<double>& f = line.f;
  const auto at = [&](double v, double round, double side) { return onHide(k, line.c(v), line.way(v), round, side); };
  if (kind == "plated" && k.b("plates") > 0.05) {
    // two rows, one a half step behind the other, from the neck to the spikes: the greatest over the hips
    const double n = k.b("plates");
    constexpr int N = 19;
    static const List<V2> outline{{0.5, -0.12}, {0.55, 0.26}, {0.4, 0.62}, {0.02, 1.0}, {-0.3, 0.72}, {-0.54, 0.3}, {-0.46, -0.12}};
    for (int i = 0; i < N; i++) {
      const double u = double(i) / (N - 1), v = lerp(f["Tail6"] + 0.012, f["Head"] - 0.022, u), g = exp(-pow((v - f["Loin"] - 0.012) / (v < f["Loin"] ? 0.2 : 0.235), 2)), h = n * lerp(0.03, 0.185, g), wd = max(0.026, h * 0.86) * (0.9 + 0.2 * hash(i * 3.1));
      const int s = i % 2 ? 1 : -1;
      const Vec3 d = line.way(v);
      const auto q = at(v, 76, s);
      if (!q) continue;
      const Vec3 up = Vec3(0.24 * s, 0, 0).addScaledVector(Vec3().crossVectors(d, X).normalize(), 1).normalize();
      plate(k, "plate", q->p.clone().addScaledVector(up, -0.004), up, d, mapped(outline, [&](const V2& e) { return V2{e[0] * wd, e[1] * h}; }), 0.0085 + 0.018 * h, k.skinAt(q->p));
    }
  }
  if (k.opt("end") == "spikes" && spikes > 0.05) k.sides([&](int s) {
    for (const V2& e : {V2{lerp(f["Tail7"], f["Tail6"], 0.45), 1}, V2{lerp(f["Tail8"], f["Tail7"], 0.35), 0.92}}) if (const auto q = at(e[0], 34, s)) thorn(k, "horn", *q, 0.165 * e[1] * spikes, 0.0175, 0.55, {.cols = 9});
  });
  if (k.opt("end") == "bristles") for (int i = 0; i < 15; i++) {
    const double v = lerp(f["Tail7"], f["Tail1"], i / 14.0), l = spikes * 0.1 * sin(PI * clamp(0.12 + 0.8 * (i / 14.0), 0, 1)) * (0.85 + 0.3 * hash(i));
    const Vec3 d = line.way(v);
    const auto q = at(v, 90, 1);
    if (q && l > 0.004) k.lock(q->p.clone().addScaledVector(q->n, -0.006), q->n.clone().addScaledVector(d, -0.9), {.len = l, .wide = 0.0135, .thick = 0.5, .droop = 0.12, .flat = d, .points = 5, .on = "spine", .belly = 0.05});
  }
  if (kind == "armoured") {
    // rows of bone across the back, keeled; half rings over the neck; spikes that stand out from the flank; horns at the corners of the skull
    const double n = k.b("plates"), r0 = 0.0265 * lerp(0.75, 1, n);
    if (n > 0.05) {
      struct Row { double round; int m; double size, off; };
      for (const Row& e : {Row{73, 15, 1, 0}, Row{47, 14, 0.96, 0.5}, Row{22, 11, 0.8, 0}}) k.sides([&](int s) {
        for (int i = 0; i < e.m; i++) {
          const double v = lerp(f["Tail6"], f["Neck1"] - 0.012, (i + 0.5 * e.off + 0.2) / e.m), z = e.size * (v < f["Tail1"] ? lerp(0.45, 0.85, (v - f["Tail6"]) / (f["Tail1"] - f["Tail6"])) : 1) * (0.88 + 0.24 * hash(i * 1.7 + e.round));
          if (const auto q = at(v, e.round, s)) boss(k, "plate", *q, r0 * z, 1.25, r0 * z * (0.5 + 0.45 * n), 0.8 * n);
        }
      });
      for (const V2& e : {V2{f["Neck1"] + 0.008, 1}, V2{f["Neck3"] + 0.004, 0.88}}) for (const V2& r : {V2{90, 1}, V2{52, 1}, V2{52, -1}, V2{18, 1}, V2{18, -1}}) if (const auto q = at(e[0], r[0], r[1])) boss(k, "plate", *q, 0.034 * e[1], 0.72, 0.021 * n * e[1], 0.8 * n);
    }
    if (spikes > 0.05) k.sides([&](int s) {
      for (int i = 0; i < 7; i++) {
        const double u = i / 6.0, v = lerp(f["Tail2"], f["Chest"] + 0.022, u);
        auto q = at(v, 2 + 4 * u, s);
        if (!q) continue;
        q->n.lerp(Vec3(s, 0.05, 0), 0.7).normalize();
        thorn(k, "horn", *q, spikes * lerp(0.04, 0.1, pow(u, 0.8)), 0.014 + 0.009 * u, 0.28, {.cols = 8});
      }
    });
    if (hn > 0.05) k.sides([&](int s) {
      horn(k, {H(0.05 * s, 0.026, -0.004), H((0.056 + 0.016 * hn) * s, 0.03 + 0.012 * hn, -0.006 - 0.018 * hn), H((0.06 + 0.034 * hn) * s, 0.034 + 0.018 * hn, -0.01 - 0.044 * hn)}, 0.017 * hs, head, {.cols = 9, .steps = 5});
      horn(k, {H(0.058 * s, -0.024, 0.006), H((0.066 + 0.018 * hn) * s, -0.03 - 0.008 * hn, 0.002), H((0.068 + 0.038 * hn) * s, -0.034 - 0.018 * hn, -0.008 - 0.012 * hn)}, 0.0145 * hs, head, {.cols = 9, .steps = 5});
    });
  }
  eggShell(k);
  const V3 by = k.j("Body");
  const auto top = onHide(k, Vec3(0, by[1], by[2]), Vec3(0, 0, 1), 90);
  // (the tip of the beak: what comes to the ground first)
  const Prof& e = b.skull.top.back();
  k.anchor("nose", {.bone = "Head", .at = v3(H(0, e.y, e.z + 0.6 * e.w)), .up = {0, 0.3, 1}, .ahead = {0, 0, 1}});
  if (kind == "horned") {
    // (a collar goes behind the frill, where the neck comes out of the shoulders)
    const Vec3 p = v3(k.j("Chest")).lerp(v3(k.j("Neck1")), 0.8);
    double r = 0;
    for (const RingPoint& q : k.ring(p, Vec3(0, 0.12, 1), 12)) r += q.p.distanceTo(p);
    k.anchor("neck", {.bone = "Chest", .at = p, .up = {0, 1, -0.12}, .ahead = {0, 0.12, 1}, .r = r / 12});
  }
  if (top) k.anchor("rider", {.bone = "Body", .at = top->p, .r = 0.12 * b.w});
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------------
const Str& kindOf(const APose& p) { return bodyOf(p.skel).kind; }
bool horned(const APose& p) { return kindOf(p) == "horned"; }
/** The tail as each of them carries it: a balance, a flail held ready, or a pole with a weight at its end that hardly bends. */
void wagTail(APose& p, double much, double at, double turns = 0.35) {
  const double m = kindOf(p) == "armoured" ? 0.55 : kindOf(p) == "plated" ? 0.8 : 1;
  lash(p, [&](double f) { return much * m * wave(at - turns * f); }, [&](double f) { return 0.2 * much * m * wave(at * 2 - turns * f); });
}
/** The head let down with the horns ahead, `k` of the way: what it does before it means it. */
void aim(APose& p, double k, double more = 0) {
  p.y -= 0.05 * k;
  p.up -= 5 * k;
  if (horned(p)) p.neck({.up = (-20 - more) * k}).head({.up = (-26 - more) * k});
  else p.neck({.up = -8 * k}).head({.up = -10 * k});
}
/** Down on its haunches, the forehand propped up. */
void haunch(APose& p, double k) {
  const bool low = kindOf(p) == "armoured";
  p.y -= (low ? 0.36 : 0.42) * k;
  p.z -= 0.05 * k;
  p.up += (low ? 14 : kindOf(p) == "plated" ? 27 : 19) * k;
  p.leg("H", {.out = 0.18 * k, .ahead = 0.36 * k, .lay = 0.55 * k, .splay = 24 * k});
  p.leg("F", {.out = 0.04 * k, .ahead = -0.02 * k});
  p.head({.up = (low ? -8 : -14) * k});
  // (a pole with a hammer at its end is held off the ground, a tail lies on it)
  if (low) p.turn(p.skel.roles.tail[0], 15 * k);
  else lash(p, [] { return 0.0; }, [&] { return 1.4 * k; });
}
void rest(APose& p, double k) {
  const Body& b = bodyOf(p.skel);
  const bool plated = b.kind == "plated", armoured = b.kind == "armoured";
  const double d = smoothstep(0, 1, k), L = legOf(p.skel);
  p.lie = d;
  p.sink = -(plated ? 0.09 : 0.075) * d;
  const V3 h0 = p.skel.j("Hips"), c0 = p.skel.j("Chest");
  const double lift = plated ? atan2(h0[1] - c0[1], c0[2] - h0[2]) / D - 6 : 0;
  p.leg("H", {.out = 0.24 * d, .ahead = 0.32 * d, .lay = d, .splay = 32 * d, .toe = 8 * d});
  p.leg("F", {.out = 0.14 * d, .ahead = 0.4 * d, .lay = d, .splay = 12 * d});
  // (the hips of a plate-back are far over its shoulders: lying, it is level)
  p.up += lift * d;
  if (lift) { p.neck({.up = 10 * d}); p.turn(p.skel.roles.tail[0], 0.7 * lift * d); }
  drape(p, d, p.skel.at[0].y + p.y * L - 0.034 - b.frame->trunk[3][2] * lerp(0.6, 1, b.w) + p.sink * L, [&](double f) { return b.tail(f) + (armoured && f > 0.7 ? 0.05 : 0.022); });
}
/** The chin on the ground, the head a little to its side. */
void sleepy(APose& p, double k, const ClipContext& a) {
  const bool young = bodyOf(p.skel).eyes > 1.3;
  p.muzzle = {.k = k, .y = 0.05, .pitch = young ? 6.0 : horned(p) ? -14.0 : -6.0, .bend = a.manner.bend};
  p.neck({.up = (young ? 58 : 26) * k, .left = 14 * k}).head({.left = 10 * k, .tilt = 5 * k});
  lash(p, [&](double f) { return (kindOf(p) == "armoured" ? 3 : 6) * f * k; });
}
/** The hind end thrown round and the tail after it: `w` wound up to its left, `h(f)` how far the blow has gone at a place of the tail. */
void swing(APose& p, double w, const Fn<double(double f)>& h) {
  const double stiff = kindOf(p) == "armoured" ? 0.75 : 1, b = h(0);
  swivel(p, -9 * w + 20 * b, "LeftHand");
  p.hips(0, -10 * w + 16 * b);
  p.spine({.left = 10 * w - 12 * b});
  lash(p, [&](double f) { return stiff * (12 * w * (0.6 + 0.5 * f) - 15 * h(f) * (0.7 + 0.5 * f)); }, [&](double f) { return 2.5 * b * (1 - f); });
}
/** The quick blow with the horns: down, and up to a side. */
void hook(APose& p, double t) {
  const double w = hold(t, 0, 0.36, 0.42, 0.62), k = keys(t, {{0.42, 0}, {0.66, 1}, {0.86, 0.8}, {1.35, 0}});
  aim(p, w, 4);
  p.z += -0.07 * w + 0.15 * k;
  p.up += 9 * k;
  p.neck({.up = 16 * k, .left = 16 * k}).head({.up = 20 * k, .left = 10 * k, .tilt = -22 * k});
  p.leg("FL", {.up = 0.06 * hold(t, 0.4, 0.48, 0.5, 0.6) + 0.05 * hold(t, 1.05, 1.15, 1.2, 1.32), .ahead = 0.13 * k});
  p.jaw(17 * hold(t, 0.45, 0.6, 0.8, 1.1));
  lash(p, [&](double f) { return -4 * k * f; }, [&] { return 1.5 * w - 1.5 * k; });
  p.blink(hold(t, 0.5, 0.58, 0.72, 0.85));
}
Named<AnimalClip> own() {
  return {
      {"Idle", clip("Stand", "stand", 7, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         const double s = wave(u);
         p.x += 0.04 * s;
         p.roll -= 1.6 * s;
         p.breathe(u * 2, 0.9);
         p.neck({.up = 2.5 * wave(u * 2 + 0.2), .left = 7 * wave(u - 0.1)}).head({.up = 2 * wave(u * 2), .left = 8 * wave(u - 0.16), .tilt = 6 * wave(u + 0.1)});
         wagTail(p, 3.4, u);
         p.leg("HR", {.up = 0.02 * hold(t, 1.2, 1.7, 3, 3.5), .ahead = 0.02, .tip = 14 * hold(t, 1.2, 1.7, 3, 3.5)});
         p.jaw(5 * hold(t, 4.4, 4.6, 5.6, 5.9) * (0.5 + 0.5 * wave(t * 1.6)));
         p.blink(blinks(t, 0.9, 3.4, 3.62, 5.8));
       })},
      {"Alert", clip("Head up", "stand", 4, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         p.up += 3;
         p.neck({.up = 14, .left = 8 * hold(t, 1.4, 1.6, 2.5, 2.8)}).head({.up = -2, .left = 14 * hold(t, 1.4, 1.55, 2.5, 2.8), .tilt = 6 * hold(t, 1.4, 1.6, 2.5, 2.8)});
         lash(p, [&](double f) { return 1.5 * wave(u - 0.3 * f); }, [] { return 1.8; });
         p.breathe(u * 4, 0.7);
         p.leg("FL", {.ahead = 0.06});
         p.blink(blinks(t, 3.2));
       })},
      {"Walk", clip("Walk", "move", "walk", true, [](APose& p, double, double u, const ClipContext& a) {
         carried(p, a, 0.2);
         stride(p, a.gaits["walk"], u);
         p.level(0.6);
         // the head is heavy: it goes over with the shoulders, and comes last
         p.head({.up = 1.5 * wave(u * 2 + 0.3), .tilt = 4 * wave(u + 0.05)}).neck({.left = 3 * wave(u + 0.1)});
         wagTail(p, 4.5, u + 0.1, 0.45);
       })},
      {"Trot", clip("Trot", "move", "trot", true, [](APose& p, double, double u, const ClipContext& a) {
         carried(p, a, 0.6);
         p.neck({.up = 3});
         stride(p, a.gaits["trot"], u);
         p.level(0.7);
         p.head({.tilt = 2.5 * wave(u)});
         wagTail(p, 4.5, u + 0.1, 0.45);
         p.jaw(4);
       })},
      {"Run", clip("Run", "move", "gallop", true, [](APose& p, double, double u, const ClipContext& a) {
         carried(p, a, 1);
         p.neck({.up = -5}).head({.up = 3});
         stride(p, a.gaits["gallop"], u);
         p.level(0.72);
         lash(p, [&](double f) { return 2 * wave(u - 0.4 * f); }, [&](double f) { return 1 + 2.6 * wave(u + 0.15 - 0.35 * f); });
         p.jaw(9);
       })},

      {"SitDown", clip("Sit down", "rest", 1.5, false, [](APose& p, double t, double, const ClipContext& a) { carried(p, a); haunch(p, keys(t, {{0, 0}, {1.1, 1.04}, {1.5, 1}})); }, {.into = "Sit"})},
      {"Sit", clip("Sit", "rest", 6, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         haunch(p, 1);
         p.breathe(u * 2);
         p.neck({.up = 2 * wave(u * 2), .left = 9 * wave(u)}).head({.left = 9 * wave(u - 0.05), .tilt = 7 * wave(u + 0.2)});
         lash(p, [&](double f) { return 2.5 * wave(u - 0.3 * f) + 2 * f; });
         p.jaw(5 * hold(t, 2.4, 2.6, 3.8, 4) * (0.5 + 0.5 * wave(t * 1.6)));
         p.blink(blinks(t, 0.8, 3.1, 5.1));
       })},
      {"StandUp", clip("Stand up from sitting", "rest", 1.3, false, [](APose& p, double t, double, const ClipContext& a) {
         const double k = keys(t, {{0, 1}, {1.0, -0.03}, {1.3, 0}});
         carried(p, a);
         haunch(p, k);
         p.neck({.up = -9 * hold(t, 0.05, 0.4, 0.5, 1)});
       }, {.into = "Idle"})},
      {"LieDown", clip("Lie down", "rest", 2.2, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         rest(p, ramp(t, 0.2, 1.9));
         p.up -= 8 * hold(t, 0.2, 0.8, 0.9, 1.8);
         p.neck({.up = 6 * hold(t, 0.2, 0.8, 0.9, 1.9)});
         lash(p, [&](double f) { return 5 * f * ramp(t, 0.6, 2); });
       }, {.into = "Lie"})},
      {"Lie", clip("Lie", "rest", 6, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         rest(p, 1);
         p.breathe(u * 2, 1.1);
         p.neck({.up = 3 * wave(u + 0.3), .left = 10 * wave(u)}).head({.left = 9 * wave(u - 0.05), .tilt = 5 * wave(u + 0.2)});
         lash(p, [&](double f) { return 5 * f + 1.5 * wave(u - 0.3 * f); });
         p.jaw(5 * hold(t, 0.8, 1.1, 3.6, 4) * (0.5 + 0.5 * wave(t * 1.5)));
         p.blink(blinks(t, 0.7, 2.9, 4.8));
       })},
      {"FallAsleep", clip("Fall asleep", "rest", 2.8, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         rest(p, 1);
         lash(p, [](double f) { return 5 * f; });
         sleepy(p, keys(t, {{0, 0}, {0.7, 0.35}, {1.1, 0.2}, {2.4, 1}}), a);
         p.blink(keys(t, {{0, 0}, {0.6, 0.7}, {1, 0.3}, {1.9, 1}}));
       }, {.into = "Sleep"})},
      {"Sleep", clip("Sleep", "rest", 5, true, [](APose& p, double, double u, const ClipContext& a) {
         carried(p, a);
         rest(p, 1);
         lash(p, [](double f) { return 5 * f; });
         sleepy(p, 1, a);
         p.breathe(u, 2.1);
         p.jaw(2 + 2 * wave(u));
         p.blink(1);
       })},
      {"GetUp", clip("Get up", "rest", 1.8, false, [](APose& p, double t, double, const ClipContext& a) {
         const double k = 1 - ramp(t, 0.15, 1.5);
         carried(p, a);
         rest(p, k);
         p.up += 8 * hold(t, 0.2, 0.7, 0.8, 1.5);
         lash(p, [&](double f) { return 5 * f * k; });
       }, {.into = "Idle"})},

      {"Call", clip("Bellow", "voice", 2.6, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         // the breath, the bellow out of the chest with the head stretched forward, and two grunts after it
         const double w = hold(t, 0.05, 0.45, 0.5, 0.75), k = hold(t, 0.5, 0.78, 1.5, 1.8), g = hold(t, 1.85, 1.95, 2.0, 2.12) + 0.7 * hold(t, 2.18, 2.27, 2.31, 2.45), jit = wave(t * 9) * hold(t, 0.7, 0.85, 1.45, 1.65);
         p.up += 3 * w + 3 * k;
         p.neck({.up = -10 * w + 15 * k + 4 * g}).head({.up = -12 * w + 13 * k + 5 * g + 0.9 * jit});
         p.y += -0.03 * w + 0.01 * k;
         p.spine({.arch = 5 * w - 4 * k});
         p.jaw(6 * w + 27 * k + 15 * g);
         p.turn("Tongue", -9 * k + 3 * jit);
         lash(p, [&](double f) { return 1.6 * jit * f; }, [&] { return 2.2 * k + 1.2 * g; });
         p.blink(0.55 * k);
         p.breathe(0.25 * (w + g), 1.4);
       }, {.marks = {{"call", 0.65}}})},
      {"Happy", clip("Happy", "feel", 1.8, true, [](APose& p, double, double u, const ClipContext& a) {
         carried(p, a);
         // from one forefoot onto the other, tossing its head
         const double s = wave(u), l = max(0, s), r = max(0, -s);
         p.x -= 0.055 * s;
         p.y += 0.022 * abs(s);
         p.roll += 2.4 * s;
         p.up += 2.5 * abs(s);
         p.leg("FL", {.up = 0.17 * l, .flat = 1 - 0.7 * l, .flex = 44 * l}).leg("FR", {.up = 0.17 * r, .flat = 1 - 0.7 * r, .flex = 44 * r});
         p.neck({.up = 6 + 7 * wave(u * 2 + 0.1), .left = -7 * s}).head({.up = 4 + 6 * wave(u * 2 - 0.02), .tilt = 13 * wave(u - 0.1)});
         wagTail(p, 8, u * 2, 0.4);
         p.jaw(11 + 3 * wave(u * 4));
         p.blink(0.3);
       })},
      {"Scared", clip("Cower", "feel", 2, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         const double jit = wave(t * 12);
         // it makes itself flat: what is soft goes on the ground, what is hard stays on top
         p.y -= kindOf(p) == "armoured" ? 0.3 : 0.24;
         p.z -= 0.05;
         p.spine({.arch = 8});
         p.leg("F", {.out = 0.06}).leg("H", {.out = 0.06, .ahead = 0.06});
         p.neck({.up = -10, .left = 5 * wave(u)}).head({.up = -13 + 0.8 * jit, .left = 12 * wave(u + 0.05)});
         p.x += 0.005 * jit;
         lash(p, [&](double f) { return 5 + 3 * f + 0.5 * jit; }, [] { return -1.5; });
         p.breathe(u * 4);
         p.look(10 * wave(u));
         p.blink(0.6 * hold(t, 1.2, 1.28, 1.36, 1.5));
       })},
      {"Threaten", clip("Threaten", "fight", 2.4, true, [](APose& p, double, double u, const ClipContext& a) {
         carried(p, a);
         const double s = wave(u);
         if (horned(p)) {
           // the frill put up like a wall, the horns from side to side, and a foot that scrapes
           const double k = hold(u, 0.06, 0.16, 0.18, 0.3) + hold(u, 0.36, 0.46, 0.48, 0.6);
           aim(p, 0.7);
           p.neck({.left = 12 * s}).head({.left = 9 * wave(u - 0.04), .tilt = 13 * wave(u - 0.06)});
           p.leg("FR", {.up = 0.11 * k, .ahead = 0.14 * (hold(u, 0.02, 0.12, 0.14, 0.3) + hold(u, 0.32, 0.42, 0.44, 0.6)) - 0.05, .flex = 24 * k});
           p.jaw(9 + 3 * wave(u * 12));
           wagTail(p, 6, u * 2, 0.4);
         } else {
           // it turns what is dangerous toward whoever it is, and looks back past it
           swivel(p, 22, "LeftHand");
           p.spine({.left = 12});
           p.neck({.left = 26}).head({.up = 4, .left = 20});
           lash(p, [&](double f) { return (kindOf(p) == "armoured" ? 6 : 9) * wave(u * 2 - 0.35 * f); }, [] { return 3.0; });
           p.jaw(13 + 4 * wave(u * 10));
           p.roll += 1.5 * s;
         }
         p.breathe(u * 3, 1.2);
         p.blink(0.18);
       })},
      {"Attack", clip("Strike", "fight", 1.5, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         if (horned(p)) return hook(p, t);
         const double w = hold(t, 0, 0.5, 0.58, 0.86);
         swing(p, w, [&](double f) { return keys(t - 0.12 * f, {{0.55, 0}, {0.8, 1}, {1.0, 0.7}, {1.42, 0}}); });
         p.neck({.left = 34 * hold(t, 0.05, 0.4, 0.95, 1.4)}).head({.left = 22 * hold(t, 0.05, 0.4, 0.95, 1.4)});
         p.jaw(14 * hold(t, 0.55, 0.75, 0.95, 1.2));
       }, {.marks = {{"hit", 0.84}}})},

      // ---- what only these do ----
      {"Charge", clip("Charge", "fight", "gallop", true, [](APose& p, double, double u, const ClipContext& a) {
         carried(p, a, 1);
         const Gait& g = a.gaits["gallop"];
         stride(p, g.with({.carry = orElse(g.carry, 0.0) - 0.03}), u);
         p.level(0.8);
         // (behind the horns there are some tons, and all of them lean on them)
         aim(p, 0.95 + 0.05 * wave(u));
         lash(p, [&](double f) { return 1.5 * wave(u - 0.4 * f); }, [&](double f) { return 2.6 + 2 * wave(u + 0.1 - 0.35 * f); });
         p.jaw(6);
         p.blink(0.25);
       }, {.speed = 1.1})},
      {"PawGround", clip("Paw the ground", "fight", 2.8, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         aim(p, 0.75 + 0.1 * wave(u * 2));
         const double at = mod(t, 1.4), g = at / 1.4, up = hold(g, 0.02, 0.2, 0.3, 0.42), s = t < 1.4 ? 1 : -1, w = hold(at, 0, 0.18, 1.15, 1.4);
         p.x += 0.035 * s * w;
         p.roll -= 1.5 * s * w;
         // forward in the air, and back through the earth
         p.leg(t < 1.4 ? "FR" : "FL", {.up = 0.15 * up, .ahead = keys(g, {{0, 0}, {0.3, 0.2}, {0.44, 0.18}, {0.72, -0.2}, {0.8, -0.2}, {1, 0}}), .tip = 22 * hold(g, 0.45, 0.68, 0.76, 0.9), .curl = 20 * up, .flex = 34 * up});
         p.head({.up = 5 * hold(g, 0.4, 0.55, 0.6, 0.8), .tilt = 7 * wave(u)});
         p.breathe(u * 2, 1.6);
         wagTail(p, 6, u * 2, 0.4);
         p.jaw(5);
         p.blink(0.2);
       })},
      {"Gore", clip("Hook with the horns", "fight", 2.4, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         // two steps in, the horns under it, and up with all four legs
         const double run = ramp(t, 0.45, 0.95) - ramp(t, 1.75, 2.35), z = 0.3 * run;
         aim(p, hold(t, 0.05, 0.42, 0.95, 1.15), 5);
         p.z += z - 0.07 * hold(t, 0.05, 0.4, 0.45, 0.65);
         constexpr const char* L[] = {"FL", "HR", "FR", "HL"};
         for (int i = 0; i < 4; i++) {
           const double on = 0.45 + 0.14 * i, off = 1.75 + 0.13 * i;
           p.shift(L[i], {.up = 0.1 * (hold(t, on, on + 0.08, on + 0.1, on + 0.18) + hold(t, off, off + 0.08, off + 0.1, off + 0.18)), .ahead = 0.3 * (ramp(t, on, on + 0.18) - ramp(t, off, off + 0.18))});
         }
         const double u = keys(t, {{0.95, 0}, {1.14, 1}, {1.35, 0.85}, {1.9, 0}});
         p.up += 13 * u;
         p.y += 0.045 * u - 0.03 * hold(t, 0.7, 0.9, 0.95, 1.05);
         p.neck({.up = 22 * u, .left = 13 * u}).head({.up = 24 * u, .left = 6 * u, .tilt = -20 * u});
         p.jaw(17 * hold(t, 0.9, 1.05, 1.3, 1.7));
         lash(p, [&](double f) { return 3 * u * f; }, [&] { return -2.2 * u + 2 * run; });
         p.blink(hold(t, 0.98, 1.05, 1.2, 1.35));
       }, {.marks = {{"hit", 1.08}}})},
      {"LockHorns", clip("Lock horns", "fight", 3, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         // it leans into somebody who leans as hard: forward a hand's breadth, back a hand's breadth, twisting
         const double push = 0.07 * wave(u) + 0.02 * wave(u * 3 + 0.2), tw = wave(u * 2 + 0.15);
         aim(p, 1, 2);
         p.z += 0.14 + push;
         p.y -= 0.05;
         p.leg("H", {.ahead = -0.16, .tip = 16}).leg("F", {.out = 0.08, .ahead = -0.05});
         p.leg("HL", {.ahead = -0.08});
         p.neck({.left = 6 * wave(u + 0.1)}).head({.up = 3 * wave(u * 3), .left = 5 * wave(u + 0.05), .tilt = 13 * tw});
         p.roll += 2.2 * tw;
         p.spine({.arch = 4 + 2 * wave(u)});
         lash(p, [&](double f) { return 5 * wave(u * 2 - 0.35 * f); }, [] { return 2.4; });
         p.jaw(8 + 3 * wave(t * 6));
         p.breathe(u * 3, 1.4);
         p.blink(0.35 + 0.3 * wave(u * 2));
       })},
      {"TailSwing", clip("Swing its tail", "fight", 2.6, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         // to the one side, and back again with twice as much
         const double w = hold(t, 0.05, 0.5, 0.6, 0.95), w2 = 0.7 * hold(t, 1.02, 1.3, 1.34, 1.6);
         swing(p, w - w2, [&](double f) { return keys(t - 0.13 * f, {{0.6, 0}, {0.88, 0.8}, {1.2, 0.9}, {1.36, 0.85}, {1.68, -0.95}, {1.9, -0.65}, {2.4, 0}}); });
         p.neck({.left = 30 * hold(t, 0.05, 0.4, 1.0, 1.4) - 34 * hold(t, 1.1, 1.45, 1.85, 2.45)}).head({.left = 20 * hold(t, 0.05, 0.4, 1.0, 1.4) - 24 * hold(t, 1.1, 1.45, 1.85, 2.45)});
         p.y -= 0.05 * hold(t, 0, 0.5, 1.9, 2.5);
         p.jaw(15 * hold(t, 1.4, 1.6, 1.8, 2.1));
       }, {.marks = {{"hit", 0.95}, {"back", 1.74}}})},
      {"ShowFrill", clip("Show its frill", "tricks", 4.8, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         // the head let down so that the whole of the frill stands up over it, and turned to be seen from everywhere
         const double k = hold(t, 0.2, 0.9, 3.9, 4.6), s = keys(t, {{0, 0}, {1.2, 0}, {1.7, 1}, {2.1, 0.9}, {2.8, -1}, {3.2, -0.9}, {3.8, 0}, {4.8, 0}});
         p.neck({.up = 4 * k, .left = 16 * s}).head({.up = -40 * k, .left = 12 * s, .tilt = 15 * s});
         p.up += 5 * k;
         p.x += 0.03 * s;
         p.roll -= 1.6 * s;
         p.leg("FL", {.up = 0.06 * hold(t, 0.9, 1.0, 1.05, 1.15)}).leg("FR", {.up = 0.06 * hold(t, 2.2, 2.3, 2.35, 2.45)});
         lash(p, [&](double f) { return 5 * wave(u * 3 - 0.35 * f) * k; }, [&] { return 2.4 * k; });
         p.breathe(u * 3, 1.2);
         p.jaw(5 * k);
         p.blink(blinks(t, 0.4, 2.5, 4.3));
       })},
      {"FlushPlates", clip("Turn broadside", "tricks", 4.8, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         // side on, as tall as it goes, and a shiver that runs along the back
         const double k = hold(t, 0.1, 0.9, 3.9, 4.7), jit = wave(t * 9) * hold(t, 1.5, 1.8, 2.9, 3.2);
         swivel(p, 38 * k, "LeftHand");
         p.y += 0.015 * k;
         p.spine({.arch = 6 * k});
         p.roll += (5 + 1.4 * jit) * k;
         p.neck({.up = 6 * k, .left = -24 * k}).head({.up = 4 * k, .left = -20 * k});
         lash(p, [&](double f) { return (7 * wave(u * 3 - 0.35 * f) - 3) * k; }, [&] { return 3 * k; });
         p.jaw(7 * k + 4 * hold(t, 1.8, 2, 2.6, 2.8));
         p.breathe(u * 3, 1.3);
         p.blink(blinks(t, 0.5, 3.4));
       })},
      {"Hunker", clip("Hunker down in its armour", "tricks", 5, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         // legs, belly and chin on the ground: a stone with a hammer
         const double s = hold(t, 2.4, 2.6, 2.8, 3.1);
         rest(p, 1);
         p.muzzle = {.k = 0.85, .y = 0.05, .pitch = -4, .bend = a.manner.bend};
         p.look(16 * wave(u));
         p.breathe(u * 3, 0.8);
         lash(p, [&](double f) { return 4 * wave(u * 2 - 0.3 * f) + 13 * s * f; }, [] { return 2.2; });
         p.blink(max(0.35, blinks(t, 0.8, 3.6)));
       })},
      {"ShieldYoung", clip("Stand before its young", "tricks", 5, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         const double s = wave(u);
         const auto st = [&](double o) { return hold(mod(u + o, 1), 0.02, 0.1, 0.12, 0.2); };
         // broad legs, the head low and never still; a step to the one side, a step to the other
         p.x += 0.11 * s;
         aim(p, horned(p) ? 0.6 : 0.4);
         p.leg("F", {.out = 0.12}).leg("H", {.out = 0.08});
         struct Step { const char* id; double at; };
         for (const Step& e : {Step{"FL", 0.8}, Step{"HL", 0.72}, Step{"FR", 0.3}, Step{"HR", 0.22}}) p.leg(e.id, {.up = 0.07 * st(e.at), .flex = 14 * st(e.at)});
         p.neck({.left = 20 * wave(u + 0.06)}).head({.left = 15 * wave(u + 0.02), .tilt = 9 * wave(u)});
         if (!horned(p)) lash(p, [&](double f) { return 9 * wave(u * 2 - 0.35 * f); }, [] { return 2.5; });
         else wagTail(p, 6, u * 2);
         p.jaw(9 + 6 * hold(t, 2.2, 2.35, 2.9, 3.1));
         p.breathe(u * 3, 1.3);
         p.blink(blinks(t, 1.6, 4.1) + 0.1);
       })},
      {"Wallow", clip("Roll in the mud", "tricks", 5, false, [](APose& p, double t, double, const ClipContext& a) {
         carried(p, a);
         // down, over on its side, scrubbing its back, and up again
         const double d = hold(t, 0.1, 1.0, 4.0, 4.8), o = keys(t, {{0.9, 0}, {1.6, 0.62}, {2.0, 0.34}, {2.5, 0.68}, {2.9, 0.36}, {3.3, 0.6}, {4.0, 0}}), kick = o * wave(t * 1.6);
         rest(p, d);
         p.roll += 86 * o;
         p.sink -= 0.34 * o;
         p.leg("FL", {.free = clamp(o * 2, 0, 1), .joints = {18 + 22 * kick, 20, -24, -20}}).leg("HL", {.free = clamp(o * 2, 0, 1), .joints = {-8 - 20 * kick, -24, 26, -16}});
         p.spine({.left = 7 * wave(t * 0.9) * o});
         p.neck({.up = 12 * o, .left = 14 * wave(t * 0.9) * o}).head({.up = 8 * o, .tilt = 16 * wave(t * 0.9 + 0.1) * o});
         lash(p, [&](double f) { return 6 * wave(t * 1.1 - 0.35 * f) * o + 4 * f * d; });
         p.jaw(15 * o);
         p.blink(0.75 * o);
       })},
      {"Browse", clip("Tear at a bush", "eat", 4, true, [](APose& p, double t, double u, const ClipContext& a) {
         carried(p, a);
         // the beak shuts on a branch, the whole of it leans back until the branch gives, and it chews what it has
         const double g = hold(t, 0.4, 0.6, 1.5, 1.62), pull = keys(t, {{0.6, 0}, {1.45, 1}, {1.58, 1.25}, {1.8, 0.4}, {2.3, 0}, {4, 0}}), chew = hold(t, 1.8, 2, 3.6, 3.9);
         p.neck({.up = -8 + 10 * pull + 4 * chew}).head({.up = -4 + 8 * pull, .left = 10 * wave(u), .tilt = 14 * pull * wave(t * 1.5) + 4 * chew * wave(t)});
         p.z -= 0.07 * pull;
         p.y -= 0.04 * pull;
         p.leg("F", {.ahead = 0.02});
         p.jaw(max(17 * hold(t, 0.1, 0.35, 0.4, 0.58) + 4 * g, chew * (6 + 6 * wave(t * 1.8))));
         wagTail(p, 4, u, 0.4);
         p.blink(max(0.5 * hold(t, 1.3, 1.5, 1.6, 1.8), blinks(t, 2.6)));
       })},
  };
}
OwnClips eggs() {
  return hatching({
      .curl = [](APose& p, double k) {
        p.y -= 0.3 * k;
        p.z -= 0.1 * k;
        p.leg("H", {.ahead = 0.24 * k, .lay = 0.6 * k, .splay = 20 * k}).leg("F", {.free = clamp(k * 3, 0, 1), .joints = {30, 50, -50, -30}});
        p.up += 66 * k;
        p.neck({.up = -62 * k, .left = 10 * k}).head({.up = -64 * k, .left = 10 * k});
      },
      .leap = [](APose& p, double air) {
        for (const LegDef& l : p.skel.legs) {
          LegPose& g = p.legs[l.id];
          g.up += 0.16 * air;
          g.ahead += 0.14 * (l.kind == "fore" ? 1 : -1) * air;
          g.flat = min(g.flat, 1 - air);
          g.flex += 40 * air;
          g.curl += 40 * air;
        }
      },
      // on its hind legs, with its forefeet over the edge
      .stand = [](APose& p, double k) {
        p.y += 0.5 * k;
        p.z -= 0.44 * k;
        p.up += 50 * k;
        if (k > 0.34) p.leg("F", {.free = 1, .joints = {-4, 46, -66, -30}}).leg("H", {.free = 1, .joints = {-30, -20, 20, -10}});
        p.shift("F", {.up = 0.95 * k, .ahead = -0.05 * k}).shift("H", {.up = 0.2 * k, .ahead = -0.4 * k});
        p.neck({.up = -22 * k}).head({.up = -24 * k});
      },
      .jaw = [](APose& p, double open) { p.jaw(open); },
      .after = [](APose&) {},
  });
}
void tuck(APose& p, double k, double head) {
  p.leg("F", {.free = k, .joints = {44, 50, -60, -40}}).leg("H", {.free = k, .joints = {30, -70, 60, -40}});
  p.neck({.up = -26 * head}).head({.up = -30 * head});
  lash(p, [] { return 0.0; }, [&] { return -7 * k; });
}
/** What a small one does when it has seen the big ones do it: it runs, trips over its own chin and sits up again. */
AnimalClip tumble() {
  return clip("Charge head over heels", "tricks", 3.2, false, [](APose& p, double t, double, const ClipContext& a) {
    carried(p, a, ramp(t, 0, 0.4));
    const double v = clamp((t - 0.7) / 0.7, 0, 1), go = 1.5 * smoothstep(0.62, 1.6, t) - 1.5 * smoothstep(2.3, 3.2, t), air = hold(t, 0.6, 0.7, 1.4, 1.52), sit = hold(t, 1.42, 1.6, 2.0, 2.35), back = hold(t, 2.3, 2.45, 3.05, 3.2);
    aim(p, hold(t, 0.05, 0.4, 0.5, 0.68), 6);
    tuck(p, air, hold(t, 0.6, 0.7, 1.05, 1.3));
    // (round its own middle, over its frill)
    p.up -= 360 * smoothstep(0, 1, v);
    p.y += 1.05 * 4 * v * (1 - v) + 0.12 * air;
    p.z += go;
    haunch(p, sit);
    p.neck({.left = 14 * wave(t * 2.2) * sit}).head({.tilt = 24 * wave(t * 2.2) * sit});
    // and home again backwards, as if nothing had been
    struct Step { const char* id; double at; };
    for (const Step& e : {Step{"FL", 0}, Step{"HR", 0}, Step{"FR", 0.5}, Step{"HL", 0.5}}) p.shift(e.id, {.up = 0.1 * back * max(0, wave(t * 3.2 + e.at))});
    for (const LegDef& l : p.skel.legs) p.shift(l.id, {.up = 0.86 * 4 * v * (1 - v) + 0.1 * air, .ahead = go});
    p.jaw(18 * hold(t, 0.6, 0.8, 1.4, 1.7));
    p.blink(max(air, 0.8 * hold(t, 1.7, 1.75, 1.8, 1.9)));
  }, {.marks = {{"trip", 0.72}, {"sit", 1.55}}});
}
/** Its legs go twice as fast as it does, but no faster than legs can. */
AnimalClip romp(const AnimalClip& charge) {
  return charge.with({.fn = [](APose& p, double, double u, const ClipContext& a) {
    carried(p, a, 1);
    stride(p, a.gaits["gallop"], u);
    p.level(0.8);
    aim(p, 0.7);
    lash(p, [&](double f) { return 3 * wave(u - 0.4 * f); }, [] { return 3.0; });
    p.jaw(10);
  }});
}
Named<Gait> gaits() {
  return {
      {"walk", {.time = 1.14, .stride = 1.34, .down = 0.67, .lift = {0.13, 0.12}, .flex = {44, 12}, .curl = 28, .tip = 22, .carry = -0.015, .bob = {.much = 0.016, .times = 2, .at = 0.12}, .sway = 0.05, .roll = 2.4, .bend = 7, .nod = {.much = 2.5, .times = 2, .at = 0.05}}},
      {"trot", {.time = 0.74, .stride = 1.85, .down = 0.5, .lift = {0.18, 0.16}, .flex = {58, 18}, .curl = 38, .tip = 30, .carry = -0.03, .bob = {.much = 0.028, .times = 2, .at = 0.18}, .sway = 0.025, .roll = 1.6, .bend = 5, .nod = {.much = 1.5, .times = 2, .at = 0.1}}},
      {"gallop", {.time = 0.56, .stride = 2.7, .down = 0.36, .lift = {0.24, 0.24}, .flex = {70, 30}, .curl = 55, .tip = 36, .carry = -0.045, .bob = {.much = 0.045, .times = 1, .at = 0.3}, .pitch = {.much = 4.5, .at = 0.1}, .arch = {.much = 3, .at = 0.1}, .sway = 0.01, .roll = 1, .bend = 3, .nod = {.much = 3, .times = 1, .at = 0.2}}},
      {"stalk", {.time = 2.1, .stride = 1.05, .down = 0.75, .lift = {0.13, 0.11}, .flex = {40, 10}, .carry = -0.1, .sway = 0.05, .roll = 2, .bend = 5}},
  };
}
void tidy(APose& p) {
  if (p.muzzle) p.gape *= 0.62;
  chin(p, bodyOf(p.skel));
}

// ---- what it wears ---------------------------------------------------------------------------------------------------------------------------------
void shieldSaddle(Kit& k) {
  const Anchor g = k.need("girth");
  const V3 by = k.j("Body");
  const double W = abs(k.flesh.hit({0, by[1] - 0.02, by[2]}, {1, 0, 0}, 2, true)->x), r = W * 0.7, z = lerp(by[2], g.at.z, 0.45);
  const Seat s = seat(k, z, r, {.pad = "pad", .trim = "trim", .leather = "leather", .dark = "dark", .brass = "brass", .iron = "iron"}, {.long_ = 1.12, .reach = 1.7, .girth = Vec3(0, g.at.y, z + r * 0.12), .high = 1.1});
  const auto& S = s.S;
  const Skin& skin = s.skin;
  const double t = s.t;
  // the back of the seat: two posts and three slats between them, padded
  for (int q : {1, -1}) {
    k.cord("dark", {S(0.36 * q, 0.14, -0.96), S(0.4 * q, 0.55, -1.12), S(0.38 * q, 0.98, -1.3)}, r * 0.05, SkinAt(skin), {.cols = 8});
    k.bead("brass", S(0.38 * q, 1.03, -1.32), r * 0.078, skin, {.rows = 6, .cols = 10});
  }
  for (const V2& e : {V2{0.52, -1.1}, V2{0.72, -1.18}, V2{0.92, -1.27}}) k.cord("leather", {S(-0.38, e[0], e[1]), S(0, e[0] + 0.03, e[1] - 0.1), S(0.38, e[0], e[1])}, Girth(r * 0.03, r * 0.085), SkinAt(skin), {.cols = 8, .up = s.ahead});
  // a shield on each flank behind the rider's leg, hung over the back by a strap
  const double zs = s.z0 + r * 0.34, R = r * 0.5, y0 = s.top.y - r * 0.98;
  k.sides([&](int q) {
    const Vec3 p = *k.flesh.hit({0, y0, zs}, {double(q), 0, 0}, 2, true), n = k.flesh.normal(p, {}, true).setZ(0).lerp(Vec3(q, 0, 0), 0.5).normalize(), c = p.clone().addScaledVector(n, t * 3.4 + R * 0.05);
    const Skin sk = k.trunkAt(p);
    const Mat4 M = facingTo(c, n, {R, R, R}).multiply(Mat4().makeRotationX(PI / 2));
    const Vec3 up = Vec3(0, 1, 0).addScaledVector(n, -n.y).normalize(), a = Vec3().crossVectors(up, n);
    lathe(k.sink("shield"), {{0.001, -0.08}, {0.6, -0.08}, {1, -0.06}, {1.02, 0.02}, {0.97, 0.05}, {0.7, 0.13}, {0.3, 0.19}, {0.001, 0.2}}, M, sk, {.cols = k.n(28)});
    hoop(k, "dark", c.clone().addScaledVector(n, R * 0.01), n, R * 1.01, R * 0.065, sk, 26);
    const auto at = [&](double d, double f, double h) { return Vec3(c.clone().addScaledVector(up, cos(d) * f * R).addScaledVector(a, sin(d) * f * R).addScaledVector(n, (0.2 - 0.15 * f * f + h) * R)); };
    // its sign: a sun of eight teeth
    for (int i = 0; i < 8; i++) {
      const double d = (i / 8.0) * TAU;
      k.cord(i % 2 ? "red" : "sign", {at(d, 0.36, 0.01), at(d, 0.58, 0.012), at(d, 0.82, 0.01)}, [&](double f) { return Girth(R * 0.018, R * 0.13 * (1 - 0.86 * f)); }, SkinAt(sk), {.cols = 6, .up = n});
      stud(k, "brass", {at(d + PI / 8, 0.9, 0), n}, R * 0.05, R * 0.04, sk);
    }
    ball(k.sink("brass"), facingTo(c.clone().addScaledVector(n, R * 0.17), n, {R * 0.25, R * 0.25, R * 0.17}), sk, {.rows = 7, .cols = 16});
    hoop(k, "dark", at(0, 0, -0.02), n, R * 0.27, R * 0.035, sk, 18);
    const Vec3 top = *k.flesh.hit({0, s.top.y - r * 0.5, zs}, {0, 1, 0}, 2, true), b0 = *k.flesh.hit({0, lerp(top.y, c.y, 0.45), zs}, {double(q), 0, 0}, 2, true);
    k.cord("dark", {Vec3(0, top.y + t * 2.6, zs), Vec3(q * abs(b0.x) * 0.72, lerp(top.y, b0.y, 0.34) + t * 2.6, zs), b0.clone().addScaledVector(n, t * 2.4), c.clone().addScaledVector(up, R * 0.72).addScaledVector(n, -R * 0.06)}, Girth(t * 0.5, r * 0.06), SkinAt(sk), {.cols = 6, .up = Vec3(q * 0.7, 0.7, 0)});
  });
}
void hornKnobs(Kit& k) {
  const List<HornLine>& all = hornsOf(k);
  const Body& b = bodyOf(k.skel);
  const double hs = b.hs;
  double most = 0.001;
  for (const HornLine& h : all) most = max(most, h.len);
  for (const HornLine& h : all) {
    // (what stands out from an armoured flank is left to the saddle)
    if (h.len < 0.03 || h.len < most * 0.22 || (b.kind == "armoured" && h.c(0).z < k.j("Neck1")[2])) continue;
    const double r = h.r, R = clamp(r * 1.12, 0.008 * hs, 0.026 * hs), f0 = clamp(1 - (R * 2.6) / h.len, 0.45, 0.86), f1 = clamp(1 - (R * 0.5) / h.len, 0.7, 0.95);
    const auto wide_ = [&](double f) { return r * lerp(1, h.tip, pow(f, 1.25)); };
    const Vec3 p = h.c(0.95), d = h.c(1).sub(h.c(0.9)).normalize();
    // a ferrule of brass, the ball on it and a light ring round the ball
    const List<Vec3> line = mapped(Doubles{0, 0.33, 0.66, 1}, [&](double v) { return h.c(lerp(f0, f1, v)); });
    sweep(k.sink("brass"), line, [&](double v) { return Girth(wide_(lerp(f0, f1, v)) * 1.12 + R * 0.05); }, h.skin, {.cols = 12, .caps = true});
    hoop(k, "brass", line[0], line[1].clone().sub(line[0]), wide_(f0) * 1.14 + R * 0.05, R * 0.11, h.skin, 14);
    ball(k.sink("ball"), facingTo(p, d, {R, R, R}), h.skin, {.rows = 10, .cols = 16});
    hoop(k, "band", p, d, R * 0.985, Girth(R * 0.2, R * 0.06), h.skin, 18);
    ball(k.sink("brass"), facingTo(p.clone().addScaledVector(d, R * 0.96), d, {R * 0.26, R * 0.26, R * 0.16}), h.skin, {.rows = 5, .cols = 10});
  }
}
void panniers(Kit& k) {
  const V3 by = k.j("Body");
  const Anchor g = k.need("girth");
  const double W = abs(k.flesh.hit({0, by[1] - 0.02, by[2]}, {1, 0, 0}, 2, true)->x), r = W * 0.82, t = r * 0.045, z = lerp(by[2], g.at.z, 0.2), topY = k.flesh.hit({0, by[1], z}, {0, 1, 0}, 2, true)->y;
  const Sheet pad = k.cover("pad", backBetween(k, z - r * 0.82, z + r * 0.82), {.reach = r * 1.3, .off = t * 0.6, .thick = t, .rows = 14, .cols = 28, .hem = "trim", .over = true});
  double low = INF;
  for (const List<Vec3>& q : pad) low = min(low, min(q[0].y, q.back().y));
  clearAway(k, [&](const Vec3& p) { return p.z > z - r * 0.86 && p.z < z + r * 0.86 && p.y > low; });
  const List<RingPoint> s = k.strap("strap", {0, g.at.y, z}, Z, {.wide = r * 0.14, .thick = t, .off = [&](const Vec3& p) { return p.y > low ? t * 2 : t * 0.4; }, .lie = true});
  const double R = r * 0.42, H = r * 0.62;
  k.sides([&](int q) {
    const RingPoint& e = s[int(round(double(s.size()) * (q > 0 ? 0.36 : 0.64)))];
    buckle(k, "brass", e, r * 0.18, Vec3().crossVectors(Z, e.n), SkinAt(k.trunkAt(e.p)));
    const double yc = topY - r * 0.52;
    double out = -INF;
    for (double v : {0.0, -0.5, -0.95}) { const auto h = k.flesh.hit({0, yc + v * H, z}, {double(q), 0, 0}, 2, true); out = max(out, h ? abs(h->x) : 0); }
    const double x = out + t * 2.4 + R * 0.8;
    const Vec3 m(q * x, yc, z);
    const Skin sk = k.trunkAt(Vec3(q * (x - R * 0.9), yc, z));
    const Mat4 M = Mat4().makeTranslation(m.x, m.y - H, m.z).scale(Vec3(0.86, 1, 1.22));
    // a basket with a belly, woven in courses
    List<V2> prof{{0.001, 0}, {R * 0.7, 0}};
    for (int i = 0; i <= 14; i++) { const double f = i / 14.0; prof.push_back({R * (0.74 + 0.27 * sin(PI * pow(f, 0.8) * 0.72)) * (1 + 0.028 * (i % 2)), f * H}); }
    for (const V2& v : {V2{R * 0.86, H}, V2{R * 0.8, H * 0.86}, V2{0.001, H * 0.84}}) prof.push_back(v);
    lathe(k.sink("wicker"), prof, M, sk, {.cols = k.n(26)});
    const auto ring = [&](double y, double w, double th) { sweep(k.sink("rim"), filled(26, [&](int i) { return Vec3(Vec3(sin((i / 26.0) * TAU) * w, y, cos((i / 26.0) * TAU) * w).applyMatrix4(M)); }), th, sk, {.closed = true, .cols = 6}); };
    ring(H, R * 0.93, R * 0.075);
    ring(H * 0.5, R * 1.03, R * 0.04);
    ring(R * 0.03, R * 0.74, R * 0.05);
    // what is in it
    const auto at = [&](double a, double w, double y) { return Vec3(Vec3(sin(a) * w * R, H * 0.9 + y * R, cos(a) * w * R).applyMatrix4(M)); };
    k.bead("melon", at(0.4, 0.36, 0.24), {R * 0.4, R * 0.38, R * 0.5}, sk, {.rows = 9, .cols = 14, .turn = {20, 40.0 * q, 0}});
    k.bead("melon", at(3.5, 0.42, 0.18), {R * 0.36, R * 0.35, R * 0.42}, sk, {.rows = 9, .cols = 14, .turn = {0, -30, 20}});
    for (const V3& o : {V3{1.9, 0.55, 0.2}, V3{2.5, 0.2, 0.45}, V3{5.2, 0.55, 0.2}, V3{4.6, 0.12, 0.5}}) {
      const Vec3 p = at(o[0], o[1], o[2]);
      k.bead("orange", p, R * 0.21, sk, {.rows = 7, .cols = 12});
      k.bead("leaf", p.clone().add(Vec3(0, R * 0.2, 0)), {R * 0.05, R * 0.03, R * 0.05}, sk, {.rows = 4, .cols = 6});
    }
    for (int i = 0; i < 9; i++) {
      const double a = (i / 9.0) * TAU + 0.3;
      const Vec3 p = at(a, 0.72, 0.02), d = p.clone().sub(at(a, 0, 0)).setY(0).normalize();
      k.lock(p, d.clone().addScaledVector(Y, 0.9), {.len = R * (0.62 + 0.3 * hash(i)), .wide = R * 0.16, .thick = 0.2, .droop = 0.55, .flat = Vec3().crossVectors(d, Y), .skin = SkinAt(sk), .points = 6, .sink = "leaf", .belly = 0.4});
    }
    // hung over the back by two straps
    for (double v : {-0.5, 0.5}) {
      const double zz = z + v * R * 1.5;
      const Vec3 tp = *k.flesh.hit({0, by[1], zz}, {0, 1, 0}, 2, true), hang(q * (x - R * 0.5), yc + R * 0.02, zz), sh = *k.flesh.hit({0, lerp(tp.y, yc, 0.5), zz}, {double(q), 0, 0}, 2, true);
      k.cord("strap", {Vec3(0, tp.y + t * 2.4, zz), Vec3(q * abs(sh.x) * 0.68, lerp(tp.y, sh.y, 0.3) + t * 2.6, zz), Vec3(q * (abs(sh.x) + t * 2.2), sh.y + t, zz), hang}, Girth(t * 0.5, r * 0.055), k.trunkAt, {.cols = 6, .up = Vec3(q * 0.7, 0.7, 0)});
    }
  });
}
void frillBells(Kit& k) {
  const Body& b = bodyOf(k.skel);
  const double hs = b.hs, r = 0.0036 * hs;
  const Skin skin = k.on("Head");
  const SkinAt all = skin;
  if (b.frill) {
    const Str form = k.opt("frill");
    const double big = 0.17 * b.frill, step = 23.5;
    const auto at = [&](double deg, double f, double off) { return v3(frillPoint(b, deg, edgeOf(deg, form, b.frill) * f, big, off)); };
    const auto out = [&](double deg, double f) { return Vec3(Vec3().crossVectors(at(deg + 2, f, 0).sub(at(deg - 2, f, 0)), at(deg, f + 0.04, 0).sub(at(deg, f - 0.04, 0))).normalize()); };
    constexpr int n = 9;
    for (int i = 0; i < n; i++) {
      const double d = (i - (n - 1) / 2) * step;
      const Vec3 p = at(d, 0.8, 0.016);
      Vec3 o = out(d, 0.8);
      if (o.z < 0) o.negate();
      if (i < n - 1) k.cord("cord", filled(7, [&](int j) { const double u = j / 6.0; return at(d + u * step, 0.8 - 0.1 * sin(PI * u), 0.0145); }), r, all, {.cols = 6});
      bloom(k, p, o, 0.017 * hs * lerp(0.8, 1, b.frill), "petal", "heart", skin, 7);
      // (it hangs down the face of the frill, and clear of it)
      const Vec3 c = p.clone().addScaledVector(o, 0.012 * hs).add(Vec3(0, -0.012 * hs, 0));
      k.cord("cord", {p, p.clone().lerp(c, 0.5).addScaledVector(o, 0.003 * hs), c}, r * 0.7, all, {.cols = 5});
      jingle(k, c, 0.0095 * hs * lerp(0.8, 1, b.frill), skin, "bell", "dark");
    }
    return;
  }
  const List<RingPoint> s = k.strap("cord", b.H(0, 0, b.skull.eye[2] - b.skull.eyeR * 1.7), Vec3(0, -0.2, 1).normalize(), {.wide = r * 5, .thick = r * 1.3, .limbs = true, .arc = V2{-108, 108}, .skin = [&] { return skin; }, .lie = true, .of = k.only({"Head", "Jaw"})});
  const double n = double(s.size()) - 1;
  for (int i = 0; i <= 8; i++) {
    const RingPoint& q = s[int(round((i / 8.0) * n))];
    if (i % 2 == 0) { bloom(k, q.p, q.n, 0.0125 * hs, "petal", "heart", skin, 7); continue; }
    const Vec3 c = q.p.clone().addScaledVector(q.n, r * 1.6);
    k.bead("dark", c, r * 1.1, skin, {.rows = 5, .cols = 7});
    jingle(k, c.clone().addScaledVector(q.n, 0.005 * hs), 0.0075 * hs, skin, "bell", "dark");
  }
}

List<WearDef> wardrobe() {
  return {
      {.id = "hornface-saddle", .label = "Shield saddle", .about = "A saddle with a high back, two painted shields and a quiver of nothing in particular.", .slot = "back",
       .channels = {{"pad", {.kind = "felt", .color = "#7d3a32"}}, {"trim", {.kind = "braid", .color = "#e0b04e"}}, {"leather", {.kind = "leather", .color = "#94602f"}}, {"dark", {.kind = "leather", .color = "#4a2a1c"}}, {"brass", {.kind = "metal", .color = "#c9973f"}}, {"iron", {.kind = "metal", .color = "#6d7278"}}, {"shield", {.kind = "leather", .color = "#2f7f86"}}, {"sign", {.kind = "cloth", .color = "#f2dfae"}}, {"red", {.kind = "cloth", .color = "#c8452e"}}},
       .build = shieldSaddle},
      {.id = "hornface-horncaps", .label = "Horn knobs", .about = "A painted ball on every point, by order of whoever sleeps next to it.", .slot = "face",
       .channels = {{"ball", {.kind = "plastic", .color = "#c8452e"}}, {"band", {.kind = "plastic", .color = "#f2dfae"}}, {"brass", {.kind = "metal", .color = "#c9973f"}}},
       .build = hornKnobs},
      {.id = "hornface-panniers", .label = "Market baskets", .about = "Two baskets of melons, ferns and oranges. It has been told they are not for it.", .slot = "body",
       .channels = {{"pad", {.kind = "knit", .color = "#3f7f7a"}}, {"trim", {.kind = "braid", .color = "#e6c06a"}}, {"wicker", {.kind = "straw", .color = "#c39350"}}, {"rim", {.kind = "braid", .color = "#8a5a2c"}}, {"strap", {.kind = "leather", .color = "#5a3320"}}, {"brass", {.kind = "metal", .color = "#c9973f"}}, {"melon", {.kind = "stripe", .color = "#5f9a44"}}, {"orange", {.kind = "plastic", .color = "#ee8a2c"}}, {"leaf", {.kind = "cloth", .color = "#4f8a3f"}}},
       .build = panniers},
      {.id = "hornface-frillbells", .label = "Festival bells", .about = "Red cord, brass bells and rosettes along the frill, or round the brow of those who have none. It nods on purpose.", .slot = "head",
       .channels = {{"cord", {.kind = "braid", .color = "#b8322f"}}, {"bell", {.kind = "metal", .color = "#d8a53c"}}, {"dark", {.kind = "metal", .color = "#4c3a26"}}, {"petal", {.kind = "cloth", .color = "#f2dfae"}}, {"heart", {.kind = "cloth", .color = "#2f7f94"}}},
       .build = frillBells},
  };
}

SpeciesDef hornface() {
  const Named<AnimalClip> its = own();
  const AnimalClip& jump = QUADRUPED()["Jump"];
  OwnClips every;
  for (const auto& [n, c] : QUADRUPED()) every[n] = c;
  every.take(quadruped_clips::fights({"Jab", "Butt", "Charge"}));
  for (const auto& [n, c] : its) every[n] = c;
  const OwnClips all = after(every, tidy);
  const OwnClips hornedOnly{{"Charge", std::nullopt}, {"Gore", std::nullopt}, {"LockHorns", std::nullopt}, {"ShowFrill", std::nullopt}, {"PawGround", std::nullopt}};
  return {
    .id = "hornface",
    .label = "Hornface",
    .about = "Dinosaurs on four legs that eat leaves and take no nonsense: horns and frills, plates and spikes, armour and a club.",
    .group = "old",
    .plan = "quadruped",
    .scale = 6.4,
    .sliders = {
        {"head", {.label = "Head", .min = 0.7, .max = 1.5}},
        {"eyes", {.label = "Eyes", .min = 0.8, .max = 1.6}},
        {"snout", {.label = "Snout", .min = 0.7, .max = 1.3}},
        {"frill", {.label = "Frill", .min = 0.35, .max = 1.55}},
        {"horns", {.label = "Horns", .min = 0, .max = 1.5}},
        {"spikes", {.label = "Spikes, or the club", .min = 0, .max = 1.5}},
        {"plates", {.label = "Plates", .min = 0, .max = 1.4}},
        {"neck", {.label = "Neck", .min = 0.75, .max = 1.5}},
        {"trunk", {.label = "Length", .min = 0.8, .max = 1.25}},
        {"bulk", {.label = "Bulk", .min = 0.65, .max = 1.3}},
        {"legs", {.label = "Legs", .min = 0.7, .max = 1.25}},
        {"tail", {.label = "Tail", .min = 0.6, .max = 1.35}},
    },
    .options = {
        {"build", {.label = "Build", .values = {"horned", "plated", "armoured"}}},
        {"horns", {.label = "Horns", .values = {"three", "nose", "brow", "bump", "none"}}},
        {"frill", {.label = "Frill", .values = {"round", "heart", "spiked", "square", "none"}}},
        {"end", {.label = "End of the tail", .values = {"plain", "spikes", "club", "bristles"}}},
        {"mask", {.label = "Mask", .values = {"none", "band"}}},
        {"egg", {.label = "Egg to hatch from", .values = {"none", "shell"}}},
    },
    .patterns = {"saddled", "banded", "barred", "toothed", "spotted", "plain"},
    .colors = {{"coat", "#b9764a"}, {"back", "#7a4438"}, {"light", "#dcab74"}, {"belly", "#f3dfb4"}, {"mark", "#4c2f3a"}, {"rim", "#f0b45a"}, {"ink", "#2a1c22"}, {"foot", "#5c4640"}, {"frill", "#3f8f8c"}, {"eyespot", "#f6e7b8"}, {"plate", "#c98a4a"}, {"horn", "#efe0bd"}, {"beak", "#5a4a45"}, {"crest", "#3f8f8c"}, {"dome", "#c98a4a"}, {"egg", "#ecd9b8"}, {"speck", "#a9684a"}, {"eyes", "#d9a02e"}, {"mouth", "#b05f5c"}, {"throat", "#4a2028"}},
    .breeds = {
        {"threehorn", {.label = "Three-horned", .about = "Three horns, a frill like a barn door, and the last word in most conversations."}},
        {"onehorn", {.label = "One-horned", .about = "One horn on the nose, as long as an arm is, and two hooks that nod on its frill.", .size = 0.82, .body = {{"horns", 1.12}, {"frill", 0.88}, {"head", 0.98}, {"spikes", 1.05}, {"bulk", 0.98}, {"tail", 1.05}}, .options = {{"horns", "nose"}, {"frill", "heart"}, {"mask", "band"}}, .pattern = "banded", .colors = {{"coat", "#6f8794"}, {"back", "#3d5468"}, {"light", "#a9bcb4"}, {"belly", "#ecead2"}, {"mark", "#263a4e"}, {"rim", "#e8c26a"}, {"foot", "#44505a"}, {"frill", "#d9713f"}, {"eyespot", "#f6e2b0"}, {"beak", "#3f444a"}, {"horn", "#e9dcc0"}, {"eyes", "#e0a83a"}}}},
        {"spikefrill", {.label = "Spiked frill", .about = "A crown of spears round its neck and a nose horn to go with it. Hugs are by appointment.", .size = 0.8, .body = {{"horns", 1.0}, {"frill", 0.72}, {"spikes", 1.2}, {"head", 1.02}, {"bulk", 0.95}, {"trunk", 0.97}}, .options = {{"horns", "nose"}, {"frill", "spiked"}}, .pattern = "barred", .colors = {{"coat", "#8c9a5a"}, {"back", "#55663c"}, {"light", "#c3c684"}, {"belly", "#f1ecc4"}, {"mark", "#33402c"}, {"rim", "#e9d27a"}, {"foot", "#4d5338"}, {"frill", "#b8433c"}, {"eyespot", "#f6e2b0"}, {"beak", "#4a4436"}, {"horn", "#f0e4c4"}, {"eyes", "#d8782a"}}}},
        {"twospike", {.label = "Two-spiked", .about = "No bigger than a sheep, with two spikes back off its frill and a row of bristles on its tail.", .size = 0.34, .body = {{"horns", 0.8}, {"frill", 0.92}, {"spikes", 1.1}, {"head", 1.06}, {"eyes", 1.22}, {"bulk", 0.78}, {"legs", 1.12}, {"tail", 1.25}, {"neck", 1.12}, {"snout", 0.88}}, .options = {{"horns", "bump"}, {"frill", "square"}, {"end", "bristles"}, {"mask", "band"}}, .pattern = "toothed", .colors = {{"coat", "#e0b25a"}, {"back", "#6a5488"}, {"light", "#f0d48e"}, {"belly", "#fbf2d2"}, {"mark", "#574478"}, {"rim", "#f6dc9a"}, {"foot", "#6a5464"}, {"frill", "#c86a9a"}, {"eyespot", "#fbf2d2"}, {"beak", "#54465c"}, {"horn", "#f2e6cc"}, {"eyes", "#5aa6a0"}}, .clips = after({{"Jump", jump}}, tidy)}},
        {"plateback", {.label = "Plate-back", .about = "Plates along its back that blush when it is cross, four spikes on its tail, and a very small head to keep it all in.", .size = 1.0, .body = {{"horns", 0}, {"frill", 0.35}}, .options = {{"build", "plated"}, {"horns", "none"}, {"frill", "none"}, {"end", "spikes"}}, .pattern = "spotted", .colors = {{"coat", "#7f9a5c"}, {"back", "#4d6a4a"}, {"light", "#b6c480"}, {"belly", "#f0ebc4"}, {"mark", "#34503f"}, {"rim", "#f0c860"}, {"foot", "#4c5a40"}, {"plate", "#d9683c"}, {"eyespot", "#f6e2b0"}, {"beak", "#5a5440"}, {"horn", "#efe4c6"}, {"eyes", "#d9962e"}}, .manner = {.graze = 22, .bend = 24}, .clips = OwnClips(hornedOnly).take({{"FlushPlates", all.at("FlushPlates")}, {"Wallow", std::nullopt}})}},
        {"clubtail", {.label = "Club-tail", .about = "A table on four legs, set with bone, that swings a hammer at whoever sits down.", .size = 0.92, .options = {{"build", "armoured"}, {"horns", "brow"}, {"frill", "none"}, {"end", "club"}}, .pattern = "banded", .colors = {{"coat", "#a08a72"}, {"back", "#6a5a58"}, {"light", "#c9b08c"}, {"belly", "#ecdcb8"}, {"mark", "#4a3c42"}, {"rim", "#dcb474"}, {"foot", "#4e443e"}, {"plate", "#d8c39a"}, {"eyespot", "#f6e2b0"}, {"beak", "#4c4440"}, {"horn", "#efe2c4"}, {"eyes", "#c9602e"}}, .clips = OwnClips(hornedOnly).take({{"Hunker", all.at("Hunker")}})}},
        {"hatchling", {.label = "Hatchling", .about = "A frill like a bonnet, three buttons where the horns will be, and a charge that ends in a somersault.", .size = 0.12, .body = {{"head", 1.28}, {"eyes", 1.55}, {"snout", 0.78}, {"frill", 0.52}, {"horns", 0.26}, {"spikes", 0.4}, {"bulk", 0.88}, {"legs", 0.86}, {"trunk", 0.84}, {"tail", 0.72}}, .options = {{"egg", "shell"}}, .pattern = "spotted", .colors = {{"coat", "#e2a26c"}, {"back", "#c06f52"}, {"light", "#f2cc94"}, {"belly", "#fcf1d2"}, {"mark", "#9a4e48"}, {"rim", "#f8d890"}, {"foot", "#8a5c50"}, {"frill", "#7cbfae"}, {"eyespot", "#fcf1d2"}, {"beak", "#7a5c54"}, {"horn", "#f8edd2"}, {"egg", "#f0dcc0"}, {"speck", "#c07a5a"}, {"eyes", "#7a4a2a"}}, .manner = {.graze = 12, .tempo = 1.15}, .clips = after({{"Jump", jump}, {"Tumble", tumble()}, {"Charge", romp(its.at("Charge"))}}, tidy).take(eggs())}},
    },
    .skeleton = skeleton,
    .jawOpen = OPEN,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = EGG_LOOKS(),
    .fine = [](double, double, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 ? 1.6 : 1.0; },
    .manner = {.neck = 0, .head = 0, .tail = 0, .tailRun = 8, .wag = 6, .wagRate = 0.35, .graze = 27, .bend = 40, .low = true, .tempo = 0.95},
    .gaits = gaits(),
    .clips = OwnClips(all).take({{"FlushPlates", std::nullopt}, {"Hunker", std::nullopt}, {"Canter", std::nullopt}, {"Jump", std::nullopt}}),
    .wear = wardrobe(),
  };
}

}  // namespace
}  // namespace fx::animals

namespace fx {
void bring_animals_species_hornface() {
  bring_animals_clips_quadruped();
  bring_animals_dinosaurs();
  animals::registerSpecies(animals::hornface());
}
}  // namespace fx
