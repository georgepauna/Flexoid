#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../clips/fight.h"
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

/** A camel's bones as it stands, in units of two metres: 0.95 at the withers. Its neck leaves the breast low, hangs, and comes up again; that of a llama goes straight up. */
QuadJoints jointsOf(const Traits& t) {
  static const List<YZ> LOW{{0.775, 0.245}, {0.69, 0.355}, {0.67, 0.478}, {0.722, 0.595}, {0.832, 0.67}, {0.958, 0.703}}, HIGH{{0.815, 0.225}, {0.872, 0.312}, {0.962, 0.374}, {1.062, 0.408}, {1.162, 0.425}, {1.258, 0.434}};
  const double c = t.body["curve"];
  const auto y = [&](const YZ& a, const YZ& b) -> YZ { return {lerp(a[0], b[0], c), lerp(a[1], b[1], c)}; };
  return {
    .body = {0.8, -0.01}, .loin = {0.81, -0.145}, .hips = {0.795, -0.27}, .chest = {0.79, 0.13},
    .neck = mapped(HIGH, [&](const YZ& p, int i) { return y(p, LOW[i]); }), .head = y({1.342, 0.442}, {1.065, 0.718}), .jaw = {1, 0.7},
    .tail = {{0.85, -0.38}, {0.805, -0.415}, {0.735, -0.43}, {0.66, -0.434}, {0.585, -0.43}},
    .fore = {.x = 0.092, .foot = 0.084, .blade = {0.88, 0.19}, .shoulder = {0.7, 0.265}, .elbow = {0.6, 0.17}, .wrist = {0.335, 0.182}, .ball = {0.066, 0.176}},
    .hind = {.x = 0.085, .foot = 0.084, .hip = {0.765, -0.285}, .knee = {0.6, -0.195}, .hock = {0.355, -0.362}, .ball = {0.066, -0.332}},
  };
}
constexpr double OPEN = 7;
constexpr V3 EYE{0.045, 0.036, 0.088}, LOOK{0.92, 0.06, 0.42};
double slopeOf(const Traits& t) { return lerp(26, 12, clamp(t.body["curve"], 0, 1)); }
double headOf(const Traits& t) { return 1.22 * t.body["head"] * (1 + 0.16 * t.toon); }
double far(double z, double m) { return z < 0.1 ? z : 0.1 + (z - 0.1) * m * 0.92; }
/** Small and round and far back on a camel; on a llama long, and bent in like a pair of bananas. */
List<V3> earLine(const Traits& t) {
  const double e = t.body["ears"];
  const Str& kind = t.options["ears"];
  if (kind == "banana") return {{0.027, 0.056, 0.016}, {0.04, 0.056 + 0.045 * e, 0.012}, {0.043, 0.056 + 0.088 * e, 0.012}, {0.029, 0.056 + 0.124 * e, 0.016}};
  if (kind == "spear") return {{0.028, 0.055, 0.014}, {0.042, 0.055 + 0.04 * e, 0.006}, {0.05, 0.055 + 0.085 * e, 0.004}};
  return {{0.034, 0.048, 0.004}, {0.048, 0.048 + 0.02 * e, -0.01}, {0.058, 0.05 + 0.044 * e, -0.026}};
}
/** Where the humps stand, from the middle of the back. */
Doubles humpsOf(const Traits& t) {
  const Str& humps = t.options["humps"];
  return humps == "none" ? Doubles{} : humps == "two" ? Doubles{0.13, -0.175} : Doubles{-0.045};
}

/** What is on its back shakes. */
void rock(APose& p, double at, double much) { p.turn("Hump", 5 * much * wave(at), 0, 4 * much * wave(at + 0.2)).turn("Hump2", 6 * much * wave(at - 0.08), 0, 5 * much * wave(at + 0.1)); }
/** Its neck swims ahead of it like a goose's. */
const Ways& WAYS() {
  static const Ways w{.graze = {.pitch = -46, .bow = 0, .curve = 34, .apart = 0.12}, .nod = {10, 8, 14, 17}, .side = 5, .aside = 0, .shake = rock};
  return w;
}

// ---- its bones and its body --------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const auto& b = t.body;
  const auto m = [&](double z) { return far(z, b["muzzle"]); };
  Skel s = longneck(jointsOf(t), {.legs = b["legs"], .trunk = b["trunk"], .neck = b["neck"], .tail = b["tail"], .head = headOf(t), .wide = 0.72 + 0.28 * b["bulk"], .slope = slopeOf(t), .jaw = {0, -0.016, 0.06}, .eye = EYE, .ear = earLine(t), .lips = {0, -0.04, m(0.262)},
    .tongue = {{0, -0.031, m(0.13)}, {0, -0.0335, m(0.165)}, {0, -0.0355, m(0.195)}, {0, -0.0375, m(0.225)}}});
  // a hump is fat, and shakes
  const Doubles humps = humpsOf(t);
  const V3 body = s.j("Body");
  for (size_t i = 0; i < humps.size(); i++) s.bone(i ? "Hump2" : "Hump", "Body", {0, body[1] + 0.13, body[2] + humps[i] * b["trunk"]});
  return s;
}

/** What says how much of the fleece is on a place: where the head is and how it points, and the height of the knee. */
struct Fleece { V3 h{}; double hs = 1, slope = 0, knee = 0; };
/** How much of the fleece is on a place: not the face and not the shanks. */
double woolly(const Fleece& b, double y, double z) {
  const double s = sin((b.slope * PI) / 180), q = cos((b.slope * PI) / 180), dy = (y - b.h[1]) / b.hs, dz = (z - b.h[2]) / b.hs, along = dz * q - dy * s;
  const double face = max(smoothstep(-0.005, 0.025, along) * (1 - smoothstep(0.036, 0.046, dy * q + dz * s)), smoothstep(0.075, 0.095, along));
  return smoothstep(b.knee * 1.18, b.knee * 1.55, y) * (y > b.h[1] - 0.09 * b.hs ? 1 - face : 1);
}
/** What the paint keeps of a camel: where its joints are, and the curls of its fleece. */
struct Coat : Fleece { double kneeX = 0, hock = 0, elbow = 0; V3 hip{}, chest{}; double back = 0; std::shared_ptr<const Net> wool; };
const Coat& record(Kit& k) {
  const Body& body = bodyOf(k.skel);
  const double w = k.b("wool"), g = 0.041 * (0.8 + 0.25 * w);
  Coat now{{.h = k.j("Head"), .hs = body.hs, .slope = body.slope, .knee = k.j("LeftHand")[1]}, k.j("LeftHand")[0], k.j("LeftFoot")[1], k.j("LeftForearm")[1], k.j("Hips"), k.j("Chest"), k.j("Body")[1], nullptr};
  if (w > 0.12) now.wool = std::make_shared<const Net>(strewn(k, [&](double x, double y, double z, std::string_view part) {
    return part == "trunk" || part == "neck" || part == "foreleg" || part == "hindleg" || part == "tail" ? g * (0.72 + 0.6 * noise(x, y, z, 0.07, 9)) : part == "crown" ? g * 0.75 : 0;
  }), 5, 0);
  return keep(k.traits, std::move(now));
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const Body& body = bodyOf(k.skel);
  const HeadFrame& h = body.h;
  const double hs = body.hs, slope = body.slope, w = k.b("bulk"), lp = k.b("lips"), wool = k.b("wool"), fl = 0.032 * wool;
  const auto z = [&](double v) { return far(v, k.b("muzzle")); };
  const V3 b = k.j("Body"), l = k.j("Loin"), hip = k.j("Hips"), ch = k.j("Chest"), sh = k.j("LeftUpperArm");
  const double by = b[1], bz = b[2], ly = l[1], lz = l[2], hy = hip[1], hz = hip[2], cy = ch[1], cz = ch[2], sy = sh[1], sz = sh[2];
  f.cell = 0.0138 + 0.001 * min(1.0, wool);
  // the trunk: a deep breast, a belly drawn up to nothing, a small steep rump
  f.tube({.part = "trunk", .bones = {"Hips", "Loin", "Body", "Chest"}, .keys = {
    {{0, hy - 0.005, hz - 0.095}, {0.062 * w + fl, 0.075 + fl, 0.08 + fl}},
    {{0, hy - 0.015, hz - 0.015}, {0.1 * w + fl, 0.105 + fl, 0.11 + fl}},
    {{0, ly - 0.02, lz}, {0.126 * w + fl, 0.118 + fl, 0.13 * w + fl}},
    {{0, by - 0.035, bz}, {0.154 * w + fl, 0.135 + fl, 0.168 * w + fl}},
    {{0, cy - 0.04, cz - 0.01}, {0.146 * w + fl, 0.12 + fl, 0.182 * w + fl}},
    {{0, cy - 0.055, cz + 0.085}, {0.108 * w + fl, 0.102 + fl, 0.146 * w + fl}},
    {{0, cy - 0.065, cz + 0.145}, {0.068 * w + fl, 0.082 + fl, 0.1 * w + fl}},
  }, .k = 0.05, .e = 2.2, .cap = 0.7});
  // the pad on its breast that it lies on
  f.ball({.part = "pad", .bone = "Chest", .at = {0, cy - 0.205 * (0.45 + 0.55 * w) - fl, cz + 0.045}, .r = {0.05, 0.03, 0.062}, .k = 0.03});
  f.ball({.part = "trunk", .bone = "Chest", .at = {0, sy - 0.02, sz + 0.035}, .r = {0.058 * w + fl * 0.6, 0.08, 0.05}, .k = 0.05});
  const double hp = k.b("hump");
  const bool two = k.opt("humps") == "two";
  const Doubles humps = humpsOf(t);
  if (hp > 0.02) for (size_t i = 0; i < humps.size(); i++) {
    const double y = by + 0.07, g = pow(hp, 0.6), a = (two ? 0.62 : 1) * g, q = bz + humps[i] * k.b("trunk");
    f.tube({.part = "hump", .bones = {"Body", i ? "Hump2" : "Hump"}, .keys = {
      {{0, y - 0.03, q + 0.012}, {0.106 * w * (0.6 + 0.4 * g), 0.205 * a}},
      {{0, y + 0.06 * hp, q + 0.008}, {0.092 * w * (0.6 + 0.4 * g), 0.172 * a}},
      {{0, y + 0.14 * hp, q - 0.004}, {0.067 * w * g, 0.122 * a}},
      {{0.004 * (i ? -1 : 1), y + (two ? 0.215 : 0.2) * hp, q - 0.02}, {0.036 * g, 0.056 * a}},
    }, .k = 0.05, .side = {1, 0, 0}});
  }

  // the neck, deep where it leaves the breast
  const List<Str>& neck = k.skel.roles.neck;
  const List<V3> n = mapped(neck, [&](const Str& e) { return k.j(e); });
  const double thick = 0.65 + 0.35 * w, ry = n[1][1] - n[0][1], rz = n[1][2] - n[0][2], c = clamp(k.b("curve"), 0, 1), nf = fl * 1.05;
  constexpr double girth[] = {0.128, 0.1, 0.0835, 0.0735, 0.067, 0.0625}, flat[] = {0.76, 0.7, 0.68, 0.7, 0.73, 0.76};
  List<TubeKey> keys{{{0, n[0][1] - 0.7 * ry, n[0][2] - 0.7 * rz - 0.01}, {0.105 * w + nf * 0.7, 0.142 + nf * 0.7}}};
  for (int i = 0; i < int(n.size()); i++) keys.push_back({n[i], {girth[i] * flat[i] * thick + nf, girth[i] * thick * lerp(0.9, 1, c) + nf}});
  keys.push_back({h(0, 0.004, 0.004), {0.038 * hs + nf * 0.5, 0.043 * hs + nf * 0.5}});
  f.tube({.part = "neck", .bones = listOf<Str>("Chest", neck, "Head"), .keys = keys, .k = 0.045});

  // the head: flat on top, bulging over the eyes, the nose bowed, and all lips
  const V3 S{slope, 0, 0};
  f.ball({.part = "head", .bone = "Head", .at = h(0, 0.018, 0.024), .r = {0.041 * hs, 0.043 * hs, 0.052 * hs}, .k = 0.03 * hs, .turn = S});
  f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {h(0, 0.02, 0.05), {0.041 * hs, 0.035 * hs, 0.044 * hs}},
    {h(0, 0.012, z(0.11)), {0.033 * hs, 0.0315 * hs, 0.04 * hs}},
    {h(0, 0.007, z(0.165)), {0.0285 * hs, 0.034 * hs, 0.031 * hs}},
    {h(0, 0.003, z(0.216)), {0.028 * hs, 0.0325 * hs, 0.029 * hs}},
  }, .k = 0.026 * hs, .e = 2.3, .cap = 0.8});
  // (the upper lip hangs over in two halves, the lower one hangs down)
  const double sq = 0.35 + 0.65 * k.b("muzzle"), lq = hs * lerp(1, sq, 0.6);
  f.tube({.part = "muzzle", .bones = {"Jaw"}, .keys = {{h(0, -0.036, 0.09), {0.026 * hs, 0.018 * hs}}, {h(0, -0.039, z(0.15)), {0.0225 * hs, 0.0165 * hs}}, {h(0, -0.045, z(0.195)), {0.0205 * lq, 0.0145 * hs}}, {h(0, -0.047, z(0.225)), {0.0215 * lq, 0.0135 * hs}}}, .k = 0.013 * hs});
  f.ball({.part = "muzzle", .bone = "Jaw", .at = h(0, -0.049 - 0.006 * lp, z(0.236)), .r = {0.022 * lq, (0.011 + 0.0095 * lp) * lq, 0.0195 * hs * sq}, .k = 0.012 * hs, .turn = {slope + 30, 0, 0}});
  if (wool > 0.5) f.tube({.part = "crown", .bones = {"Head"}, .keys = {{h(0, 0.034, -0.012), {0.04 * hs, 0.03 * hs}}, {h(0, 0.05 + 0.008 * wool, 0.026), {(0.026 + 0.016 * wool) * hs, (0.01 + 0.017 * wool) * hs}}, {h(0, 0.05 + 0.004 * wool, 0.056), {(0.022 + 0.01 * wool) * hs, (0.008 + 0.01 * wool) * hs}}}, .k = 0.02 * hs});
  f.both([&] {
    f.ball({.part = "muzzle", .bone = "Head", .at = h(0.0118, -0.0135 - 0.0075 * lp, z(0.247)), .r = {(0.0145 + 0.0035 * lp) * lq, (0.022 + 0.0095 * lp) * lq, (0.0165 + 0.005 * lp) * hs * sq}, .k = 0.013 * hs, .turn = {slope - 14, 0, 0}});
    f.ball({.part = "head", .bone = "Head", .at = h(0.022, -0.016, 0.062), .r = {0.0185 * hs, 0.037 * hs, 0.046 * hs}, .k = 0.022 * hs, .turn = S});
    // the shelf of bone over the eye
    f.ball({.part = "head", .bone = "Head", .at = h(0.036, 0.045, 0.082), .r = {0.0165 * hs, 0.0125 * hs, 0.029 * hs}, .k = 0.014 * hs, .turn = S});
    f.ball({.part = "head", .bone = "Head", .at = h(0.035, 0.03, 0.084), .r = {0.0165 * hs, 0.018 * hs, 0.026 * hs}, .k = 0.013 * hs, .turn = S});
    // nostrils it can shut against the sand
    f.ball({.part = "muzzle", .bone = "Head", .at = h(0.0145, 0.019, z(0.226)), .r = {0.0115 * hs, 0.0125 * hs, 0.02 * hs}, .k = 0.009 * hs, .turn = S});
    f.dig({.cut = "nostril", .at = h(0.0205, 0.0205, z(0.236)), .r = {0.0028 * hs, 0.0062 * hs, 0.0135 * hs}, .k = 0.004 * hs, .turn = {slope - 24, 0, 34}});
    f.crease({h(0.044, 0.012, 0.1), h(0.036, 0.002, z(0.135)), h(0.029, -0.006, z(0.18))}, 0.008 * hs, 0.0038 * hs);
    f.crease({h(0.045, 0.028, 0.112), h(0.035, 0.018, z(0.145)), h(0.026, 0.014, z(0.19))}, 0.007 * hs, -0.0032 * hs);
    f.crease({h(0.038, -0.004, 0.012), h(0.04, -0.046, 0.042), h(0.035, -0.052, 0.085)}, 0.009 * hs, 0.005 * hs);
  });
  f.crease({h(0, 0.012, z(0.25)), h(0, -0.006, z(0.268)), h(0, -0.03, z(0.268)), h(0, -0.045, z(0.26))}, 0.005 * hs, 0.0045 * hs);
  f.mouth({.corner = h(0, -0.0265, z(0.15)), .tip = h(0, -0.036, z(0.272)), .open = OPEN, .gap = 0.0056 * hs, .sag = -0.003 * hs});

  legs(k, {.arm = 0.78 + 0.2 * w, .thigh = 0.72 + 0.2 * w, .thin = 0.86 + 0.14 * w, .knee = k.b("knees") * 1.35, .wool = fl * 0.75, .to = 0.55, .foot = 1.0, .high = 0.075, .pad = [&](const V3& b, const Str& bone) {
    // two toes on one broad cushion
    const double d = 0.8 + 0.2 * w;
    f.ball({.part = "foot", .bone = bone, .at = {b[0], 0.026, b[2] + 0.02}, .r = {0.043 * d, 0.026, 0.052 * d}, .k = 0.014});
    for (const int x : {-1, 1}) f.ball({.part = "foot", .bone = bone, .at = {b[0] + x * 0.0195 * d, 0.0255, b[2] + 0.058 * d}, .r = {0.0215 * d, 0.025, 0.029 * d}, .k = 0.007});
  }});
  f.both([&] {
    f.ball({.part = "trunk", .at = {0.07 * w + fl * 0.6, cy, cz + 0.045}, .r = {0.044, 0.072, 0.058}, .k = 0.07, .turn = {-16, 0, 16}});
    f.ball({.part = "trunk", .at = {0.08 * w + fl * 0.6, hy + 0.065, hz + 0.045}, .r = {0.026, 0.024, 0.04}, .k = 0.045});
    if (wool < 0.4) for (int i = 0; i < 5; i++) { const double v = bz + 0.09 - i * 0.045; f.crease({{0.12 * w, by + 0.03, v + 0.02}, {0.156 * w, by - 0.07, v}, {0.14 * w, by - 0.16, v - 0.02}}, 0.012, -0.0035); }
  });
  const List<Str>& tail = k.skel.roles.tail;
  const V3 end = k.j(tail.back());
  f.limb("tail", 0.022, [&] {
    List<TubeKey> keys{{{0, hy + 0.045, hz - 0.075}, 0.028 + 0.5 * fl}};
    for (int i = 0; i < int(tail.size()); i++) keys.push_back({k.j(tail[i]), 0.0225 - 0.0022 * i + 0.8 * fl});
    keys.push_back({{0, end[1] - 0.06 * k.b("tail"), end[2] + 0.002}, 0.012 + 0.7 * fl});
    f.tube({.part = "tail", .bones = listOf<Str>("Hips", tail), .keys = keys, .k = 0.02});
  });
  f.finer('y', h(0, -0.075, z(0.28))[1], h(0, 0.075, -0.03)[1], 1.75);

  // the fleece: curls that stand out of it as cushions do
  const Coat& coat = record(k);
  if (coat.wool) {
    const double high = 0.0125 * min(1.2, 0.35 + wool);
    f.relief([high, net = coat.wool, on = Fleece(coat)](double x, double y, double z) {
      const double v = woolly(on, y, z);
      if (v <= 0.02) return 0.0;
      const auto s = net->on(x, y, z);
      return s ? high * v * (1 - pow(min(1.0, s->d / (0.86 * s->gap)), 2) - 0.25) : 0;
    }, high);
  }
}

// ---- its coat ----------------------------------------------------------------------------------------------------------------------------------
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Coat* const known = recall<Coat>(t);
  if (!known) return;
  const Coat& b = *known;
  const Str& pat = t.pattern;
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"], &wool = c["wool"];
  const bool leg = p.part == "foreleg" || p.part == "hindleg" || p.part == "foot", head = p.part == "head" || p.part == "muzzle", llama = t.options["humps"] == "none";
  const double seed = t.seed, wild = noise(p.x, p.y, p.z, 0.05, seed + 40) - 0.5;
  const double s = sin((b.slope * PI) / 180), q = cos((b.slope * PI) / 180), qy = (p.y - b.h[1]) / b.hs, qz = (p.z - b.h[2]) / b.hs, up = qy * q + qz * s, along = qz * q - qy * s, m = t.body["muzzle"], fleece = b.wool ? woolly(b, p.y, p.z) : 0;
  p.set(coat);
  const double low = p.part == "trunk" || p.part == "pad" ? edge(-p.ny, 0.45, 0.35) : 0, shin = p.part == "hindleg" ? b.hock : b.knee, inner = leg ? edge(-p.side * p.nx, 0.45, 0.25) : 0;
  if (pat == "shaded") {
    p.mix(light, 0.7 * low).mix(dark, 0.45 * edge(p.ny + 0.5 * wild, 0.55, 0.3) * (head || leg ? 0 : 1));
    if (p.part == "hump") p.mix(wool, 0.75 * edge(p.s + 0.25 * wild, 0.62, 0.1));
    if (p.part == "neck") p.mix(wool, 0.6 * edge(-p.ny + p.nz * 0.3 + 0.5 * wild, 0.45, 0.15));
    if (leg) p.mix(light, 0.6 * inner).mix(dark, 0.35 * (1 - edge(p.y + 0.06 * wild, shin * 0.8, 0.1)));
  } else if (pat == "pied") {
    p.mix(dark, patches(p, 0.3, 0.46, seed + 3, 0.012) * (leg ? edge(p.y, shin * 1.2, 0.02) : 1));
  } else if (pat == "bib") {
    const double belly = p.part == "trunk" ? max(edge(lerp(b.elbow, b.back, 0.16 + 0.3 * edge(p.z, b.chest[2], 0.14)) - p.y + 0.05 * wild, 0, 0.012), edge(-p.z + 0.04 * wild, -b.hip[2] + 0.085, 0.01) * edge(b.back - p.y, 0.03, 0.02)) : 0;
    const double bib = p.part == "neck" ? edge(p.nz * 0.8 - p.ny * 0.3 + wild, 0.55, 0.06) * (1 - edge(p.y, lerp(b.chest[1], b.h[1], 0.45), 0.05)) : 0;
    p.mix(dark, 0.4 * edge(p.ny + 0.6 * wild, 0.7, 0.2) * (leg || head ? 0 : 1)).mix(light, max(belly, bib, leg ? max(inner, edge(-p.nz * (p.part == "hindleg" ? 1 : -1), 0.3, 0.2) * edge(p.y, shin, 0.05)) : 0.0));
  } else {
    p.mix(light, 0.6 * low).mix(dark, 0.22 * edge(p.ny + 0.6 * wild, 0.6, 0.3) * (head || leg ? 0 : 1));
    if (p.part == "hump") p.mix(wool, 0.5 * edge(p.s + 0.25 * wild, 0.66, 0.1));
    if (leg) p.mix(light, 0.5 * inner);
  }
  // callouses: the knees, the elbow, the breast
  const RGB& pad = c["pad"];
  if (p.part == "pad" && p.ny < -0.2) p.mix(pad, 0.9 * edge(-p.ny, 0.45, 0.1));
  if (p.part == "foreleg" && p.nz > 0) p.mix(pad, 0.6 * (1 - edge(hypot((p.y - b.knee) / 0.034, (abs(p.x) - b.kneeX) / 0.021) + 0.6 * wild, 0.85, 0.25)) * min(1.0, t.body["knees"]));
  if (p.part == "foot") p.mix(pad, 1 - edge(p.y + 0.01 * wild, 0.014, 0.006));
  // (all of its hair is `lock`, so that it lies flat under whatever it wears: which it is, its place says)
  if (p.on == "lock") {
    if (head || p.part == "crown") p.set(wool);
    else if (llama) { if (t.body["wool"] < 0.3 && (p.part == "neck" || p.part == "trunk")) p.set(light); }
    else if (p.part == "tail" || p.part == "hump" || p.part == "foreleg" || (p.part == "neck" && p.ny < 0.1 && abs(p.x) < 0.045)) p.mix(wool, 0.85);
  }
  if (head && p.on.empty()) {
    const RGB& nose = c["nose"];
    p.mix(light, 0.45 * edge(-up, 0.022, 0.03)).mix(light, 0.5 * edge(along, far(0.19, m), 0.05));
    if (pat == "pied") p.set(dark).mix(light, edge(0.018 - abs(p.x) / b.hs + 0.02 * wild, 0, 0.004) * edge(along, 0.03, 0.02)).mix(light, edge(along + 0.04 * wild, far(0.17, m), 0.01));
    // the split lip, and dark round the nostrils
    if (llama) p.mix(nose, 0.9 * edge(along + 0.02 * wild, far(0.232, m), 0.012) * edge(up, -0.022, 0.01));
    p.mix(nose, 0.85 * (1 - edge(abs(p.x) / b.hs, 0.0014, 0.0016)) * edge(along, far(0.25, m), 0.006) * edge(0.004 - up, 0, 0.006));
  }
  if (fleece > 0.05 && p.on.empty()) if (const auto v = b.wool->on(p.x, p.y, p.z)) {
    // each curl a scallop, inked on its underside only, with a hook of the pen in some
    const double under = v->y / either(v->d, 1), r = v->d / v->gap, hook = sin(atan2(v->y, abs(p.nx) > 0.6 ? v->z : v->x) + r * 9 + v->id * 20);
    p.tone(1 - 0.24 * fleece * edge(under, 0.35, 0.5) * (1 - edge(v->edge, 0.0036 * (0.3 + under), 0.0035)));
    p.mix(light, 0.3 * fleece * edge(-under, 0.2, 0.7) * edge(r, 0.15, 0.3));
    p.tone(1 - 0.13 * fleece * edge(v->id, 0.5, 0.1) * edge(hook, 0.8, 0.2) * edge(r, 0.14, 0.05) * (1 - edge(r, 0.42, 0.1)));
  }
  if (p.on == "ear") p.set(pat == "pied" ? dark : coat).mix(dark, 0.25);
  if (p.on == "earIn") p.set(c["earIn"]);
  if (p.on == "lock") {
    const double v = hash(floor(p.x * 997) + 31 * floor(p.y * 997) + 57 * floor(p.z * 997)), w = b.wool ? 0.25 : 1;
    p.mix(dark, 0.3 * w * edge(v, 0.6, 0.3)).mix(light, 0.22 * edge(1 - v, 0.65, 0.3));
  }
}

// ---- what is not its skin ----------------------------------------------------------------------------------------------------------------------
/** Two rows of them would be right; one, long and hanging, does. */
void lashes(Kit& k, const V3& at, double r, const V3& dir, double hs, double len) {
  k.sides([&](int s, const Str& side) {
    const Vec3 z = Vec3(dir[0] * s, dir[1], dir[2]).normalize(), x = Vec3(0, 1, 0).cross(z).normalize(), y = Vec3().crossVectors(z, x);
    const double R = r * (1 + 0.12 * k.traits.toon) * 1.08;
    for (int i = 0; i < 7; i++) {
      const double w = ((i - 3) * 18 * PI) / 180, e = (27 * PI) / 180;
      const Vec3 d = x.clone().multiplyScalar(sin(w)).addScaledVector(z, cos(w) * cos(e)).addScaledVector(y, cos(w) * sin(e));
      k.lock(Vec3(at[0] * s, at[1], at[2]).addScaledVector(d, R * 0.96), d.clone().addScaledVector(y, -0.25), {.len = len * hs, .wide = 0.0023 * hs, .droop = 0.15, .skin = k.on(side + "Lid"), .points = 3, .sink = "lash"});
    }
  });
}

/** The woolly crown, the beard along the throat, the chaps, the tops of the humps; or a fringe; and the tail's tassel. */
void hair(Kit& k, const HeadFrame& h, double hs) {
  const double g = k.b("shag"), wool = k.b("wool"), long_ = k.b("tail");
  const Str& tip = k.skel.roles.tail.back();
  const V3 last = k.j(tip);
  const bool llama = k.opt("humps") == "none";
  using Q = const ShagAt&;
  if (!llama) for (int i = 0; i < 16; i++) {
    const double a = i * 2.4, r = 0.35 + 0.65 * hash(i * 7.3);
    k.lock({last[0] + cos(a) * 0.006, last[1] - 0.05 * long_ * hash(i * 3.1), last[2] + sin(a) * 0.006}, {cos(a) * 0.24 * r, -1, sin(a) * 0.24 * r}, {.len = 0.1 * (0.5 + 0.5 * long_) * (0.7 + 0.5 * hash(i * 1.7)), .wide = 0.0145, .thick = 0.6, .skin = k.on(tip), .points = 4, .belly = 0.45});
  }
  // the crown, between the ears and down over the brow
  const double knee = k.j("LeftHand")[1] * 1.5, chin = h(0, -0.13, 0)[1];
  if (wool > 0.12) k.shag([&](Q q) { return (q.part == "trunk" || q.part == "neck" || ((q.part == "hindleg" || q.part == "foreleg") && q.y > knee)) && q.y < chin && q.n.y > -0.85 ? 0.62 : 0; },
    {.len = 0.022 + 0.024 * wool, .wide = 0.014 + 0.005 * wool, .thick = 0.6, .droop = 0.3, .points = 3, .belly = 0.5, .gap = 0.045, .rise = 0.22, .seed = 4, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -1, -0.45); }, .vary = 0.8});
  const double top = llama ? max(0.0, wool - 0.35) : 0.4 + 0.6 * g;
  if (top > 0.05) {
    const int N = static_cast<int>(round((llama ? 30 : 18) + 18 * min(1.3, top)));
    for (int i = 0; i < N; i++) {
      const double a = i * 2.4, r = sqrt((i + 0.5) / N), x = cos(a) * r * 0.034, v = 0.012 + sin(a) * r * 0.034;
      auto q = k.flesh.hit(h(x, 0.02, v), {0, 1, 0}, 0.4);
      if (!q) continue;
      k.lock(q->add(Vec3(0, -0.006 * hs, 0)), {x * 22, 0.75 - 0.25 * r, llama ? 0.9 : (v - 0.02) * 26 + 0.1}, {.len = (llama ? 0.056 : 0.032) * top * hs * (0.75 + 0.5 * hash(i * 2.9)), .wide = 0.0115 * hs, .thick = 0.65, .droop = llama ? 0.85 : 0.45, .skin = k.on("Head"), .points = 4, .belly = 0.45});
    }
  }
  // the bib of the wild one
  if (llama && wool < 0.3) {
    const double most = lerp(k.j("Neck1")[1], k.j("Neck3")[1], 0.6);
    k.shag([&](Q q) { return (q.part == "neck" || q.part == "trunk") && q.n.z > 0.35 && q.y < most && abs(q.x) < 0.06 ? 0.95 : 0; }, {.len = 0.085, .wide = 0.014, .thick = 0.5, .droop = 0.15, .points = 4, .belly = 0.4, .gap = 0.024, .rise = 0.12, .way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.3, -1, 0); }});
  }
  if (llama || g < 0.08) return;
  const ShagOptions o{.wide = 0.0165, .thick = 0.5, .points = 4, .belly = 0.42, .rise = 0.14};
  const V3 el = k.j("LeftForearm"), wr = k.j("LeftHand");
  // under the throat and down to the breast, each lock over the next
  const double end = lerp(k.j("Neck2")[2], k.j("Neck1")[2], min(1.0, g));
  ShagOptions beard = o, tuft = o;
  beard.wide = 0.0135 + 0.005 * g, beard.gap = 0.022 + 0.006 * g, beard.len = 0.026 + 0.075 * g, beard.rise = 0.3, beard.droop = 0.35, beard.way = [] { return Vec3(0, -1, -0.75); };
  k.shag([&](Q q) { return q.part == "neck" && q.z > end && q.n.y < 0.1 && abs(q.x) < 0.03 + 0.012 * g ? 0.95 : 0; }, beard);
  if (g > 0.5) {
    ShagOptions chaps = o, mane = o, breast = o, belly = o;
    chaps.gap = 0.032, chaps.len = 0.085 * g, chaps.droop = 0.2, chaps.way = [] { return Vec3(0, -1, -0.12); };
    k.shag([&](Q q) { return q.part == "foreleg" && q.y > lerp(wr[1], el[1], 0.35) && q.y < el[1] + 0.12 ? 0.95 : 0; }, chaps);
    mane.gap = 0.033, mane.len = 0.055 * g, mane.rise = 0.1, mane.droop = 0.15, mane.way = [](const Vec3&, const Vec3& n) { return Vec3(n.x * 0.2, -0.8, -0.8); };
    k.shag([](Q q) { return q.part == "neck" && (q.n.y >= 0.1 || abs(q.x) >= 0.03) ? 0.95 : 0; }, mane);
    breast.gap = 0.036, breast.len = 0.06 * g, breast.rise = 0.1, breast.droop = 0.2, breast.way = [] { return Vec3(0, -1, -0.45); };
    k.shag([&](Q q) { return q.part == "trunk" && q.z > el[2] - 0.05 && q.round < 40 && q.n.y > -0.9 ? 0.9 : 0; }, breast);
    belly.gap = 0.036, belly.len = 0.055 * g, belly.rise = 0.12, belly.droop = 0.25, belly.way = [] { return Vec3(0, -0.7, -0.8); };
    k.shag([&](Q q) { return q.part == "trunk" && q.z < el[2] - 0.02 && q.round < -28 && q.n.y > -0.92 ? 0.9 : 0; }, belly);
  }
  // a tuft on every hump
  tuft.gap = 0.027, tuft.len = 0.045 + 0.055 * g, tuft.rise = 0.4, tuft.droop = 0.55, tuft.way = [](const Vec3&, const Vec3& n) { return Vec3(n.x, -0.2, n.z - 0.4); };
  k.shag([](Q q) { return q.part == "hump" && q.s > 0.62 ? 0.95 : 0; }, tuft);
}

void parts(Kit& k) {
  bedded(k);
  const Body& body = bodyOf(k.skel);
  const HeadFrame& h = body.h;
  const double hs = body.hs, slope = body.slope, e = k.b("ears");
  const auto z = [&](double v) { return far(v, k.b("muzzle")); };
  const Str kind = k.opt("ears");
  const bool round = kind == "round";
  measure(k);
  k.eye({.at = h(EYE), .r = 0.0195 * hs, .dir = LOOK, .iris = 0.92, .pupil = 0.62, .shape = "bar", .lid = 34, .slant = -6, .rim = 0.2});
  lashes(k, h(EYE), 0.0195 * hs, LOOK, hs, 0.017);
  k.ear({.line = mapped(earLine(k.traits), h), .face = {round ? 0.5 : 0.35, 0, 1}, .wide = [=](double v) { return (round || kind == "banana" ? 0.0175 : 0.0195) * (0.5 + 0.5 * e) * hs * pow(sin(PI * min(1.0, (round ? 0.2 : 0.14) + (round ? 0.72 : 0.84) * v)), 0.7); }, .cup = 0.75});
  tongue(k, mapped(Doubles{0.125, 0.145, 0.165, 0.18, 0.195, 0.21, 0.225, 0.24}, [&](double v) { return h(0, -0.0305 - 0.075 * (v - 0.125), z(v)); }), {0.0036 * hs, 0.0115 * hs});
  k.teeth({h(0, -0.036, z(0.253)), h(0.0085, -0.036, z(0.251)), h(0.0145, -0.036, z(0.243))}, 3, 0.0085 * hs, {0, 1, 0.25}, "Jaw");
  for (const Str bone : {"Paw", "Toe"}) {
    const V3 at = k.j("Left" + bone);
    const double x = at[0], v = at[2], d = 0.8 + 0.2 * k.b("bulk");
    k.sides([&](int s, const Str& side) {
      for (const int q : {-1, 1}) k.spike("nail", {{(x + q * 0.02 * d) * s, 0.032, v + 0.07 * d}, {(x + q * 0.021 * d) * s, 0.026, v + 0.087 * d}, {(x + q * 0.022 * d) * s, 0.012, v + 0.1 * d}}, 0.0125 * d, k.on(side + bone), {.tip = 0.35, .cols = 8, .flat = 0.75, .steps = 4});
    });
  }
  hair(k, h, hs);
  const double sn = sin((slope * PI) / 180), cs = cos((slope * PI) / 180);
  k.anchor("nose", {.bone = "Head", .at = h(0, -0.012, z(0.264)), .up = {0, -sn, cs}, .ahead = {0, cs, sn}, .r = 0.03 * hs});
  k.anchor("mouth", {.bone = "Jaw", .at = h(0, -0.034, z(0.25)), .r = 0.03 * hs});
}

// ---- its clips ---------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
/** Its chin on the ground, as far ahead as the neck goes. */
void flat(APose& p, const A& a, double k) { reach(p, a, k, {.over = 0.075, .pitch = 5, .curve = 46, .steep = -80, .tilt = 2}); }
/** The neck drawn back like a bow (`k` 1), or shot out straight ahead (-1). */
void coil(APose& p, double k, double head) {
  const Doubles& rest = bodyOf(p.skel).rest;
  along(p, min(1.0, abs(k)), [&](double f, int i) { return Way{k > 0 ? rest[i] + 26 - 6 * f : lerp(rest[i], 16, 0.85)}; }, {head});
}
/** A tremor that runs up the neck, bone by bone. */
void gargle(APose& p, double much, double at, double later) {
  const List<Str>& neck = p.skel.roles.neck;
  for (size_t i = 0; i < neck.size(); i++) p.turn(neck[i], much * wave(at - double(i) * later));
}

/** Its own ways, and how it does what they all do. */
OwnClips clips() {
  constexpr auto act = clipOf;
  OwnClips all = longClips(WAYS());
  const AnimalClip idle = *all.at("Idle");
  all = fights({"Bite", "Lunge", "Spit"}).take(all);
  all.take({
    {"Sit", std::nullopt}, {"SitDown", std::nullopt}, {"StandUp", std::nullopt}, {"Sneak", std::nullopt},
    {"Idle", idle.with({.fn = [stand = idle.fn](APose& p, double t, double u, const A& a) { stand(p, t, u, a); chew(p, t * 1.2, hold(t, 3.4, 3.9, 6, 6.7), 13); }})},
    {"FallAsleep", act("Fall asleep", "rest", 3.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      couch(p, a, 1, 1, 1);
      carry(p, a, 1, {.up = -12 * hold(t, 0.3, 0.9, 1, 1.4), .head = -12 * hold(t, 0.3, 0.9, 1, 1.4)});
      flat(p, a, ramp(t, 1.3, 3.1));
      p.ears({.back = 12 * ramp(t, 1.5, 3), .out = 10 * ramp(t, 1.5, 3)});
      p.blink(keys(t, {{0, 0}, {0.7, 0.8}, {1.15, 0.3}, {2.2, 0.6}, {3, 1}}));
    }, {.into = "Sleep"})},
    {"Sleep", act("Sleep", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      couch(p, a, 1, 1, 1);
      p.breathe(u, 1.6);
      flat(p, a, 1);
      p.jaw(1.5 * hold(t, 1, 1.6, 2, 2.6));
      p.ears({.back = 12, .out = 10}).ears({.back = 14 * hold(t, 3, 3.08, 3.16, 3.35)}, 'L');
      p.blink(1);
    }, {})},

    {"Call", act("Groan and gurgle", "voice", 2.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // it complains with all of its neck
      const double k = hold(t, 0.1, 0.55, 2, 2.6), g = hold(t, 0.35, 0.6, 1.8, 2.2);
      p.up += 2 * k;
      p.neck({.up = 16 * k}).head({.up = 20 * k + 3 * g * wave(t * 5), .left = 7 * k * wave(t * 0.7), .tilt = 6 * k * wave(t * 0.9)});
      gargle(p, 1.3 * g, t * 5, 0.16);
      p.jaw(25 * g + 4 * g * wave(t * 5 + 0.2));
      lap(p, 0.5 * g * (0.6 + 0.4 * wave(t * 5)), 20, 0, 0.7);
      p.spine({.arch = 6 * hold(t, 0.4, 1.6, 1.9, 2.5)});
      p.ears({.back = 24 * k});
      p.tail({.up = 12 * k});
      p.blink(0.5 * k);
    }, {.marks = {{"call", 0.4}}})},
    {"Hum", act("Hum", "voice", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      // a question every time: up at the end of it, with the head put on one side
      const double one = hold(t, 0.4, 0.8, 1.3, 1.7), two = hold(t, 2.3, 2.7, 3.1, 3.6), k = one + two;
      p.neck({.up = 5 * k}).head({.up = 7 * k, .left = 9 * one - 9 * two, .tilt = 13 * one - 13 * two});
      gargle(p, 0.4 * k, t * 8, 0.2);
      p.jaw(1.2 * k);
      p.breathe(u * 2, 0.8);
      p.ears({.back = -10 * k, .turn = 10 * wave(u)}, 'L').ears({.back = -10 * k + 14 * hold(t, 1.8, 1.9, 2, 2.2), .turn = -10 * wave(u)}, 'R');
      wag(p, t, 6, 0.5);
      p.blink(blinks(t, 1.5, 3.3));
    }, {.marks = {{"hum", 0.6}, {"again", 2.5}}})},

    {"Threaten", act("Gurgle, about to spit", "fight", 2.4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      p.up += 2;
      p.neck({.up = 12, .left = 4 * wave(u)}).head({.up = 15 + 2 * wave(t * 5), .left = 5 * wave(u - 0.08)});
      gargle(p, 1.2, t * 5, 0.15);
      chew(p, t * 2.5, 0.8, 9);
      p.shift("F", {.out = 0.04});
      p.leg("FR", {.ahead = 0.1});
      p.ears({.back = 46, .out = -8});
      p.tail({.up = 26, .wave = 5, .at = u * 2});
      p.blink(0.3);
      p.breathe(u * 3, 1.2);
    }, {})},
    {"Attack", act("Snap", "fight", 1.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0, 0.32, 0.38, 0.5), s = hold(t, 0.4, 0.55, 0.64, 1.15), step = hold(t, 0.4, 0.48, 0.48, 0.58);
      p.z += -0.1 * w + 0.17 * s;
      p.y -= 0.05 * w;
      p.up += -4 * w + 3 * s;
      coil(p, 0.8 * w, 2);
      coil(p, -s, 4);
      p.head({.tilt = 12 * s});
      p.jaw(32 * hold(t, 0.26, 0.46, 0.52, 0.57) + 5 * hold(t, 0.56, 0.62, 0.8, 1.1));
      p.leg("FL", {.up = 0.1 * step, .ahead = 0.24 * s, .flex = 30 * step});
      p.leg("H", {.tip = 18 * s});
      p.ears({.back = 42 * max(w, s)});
      p.tail({.up = 22 * s});
      rock(p, t * 2, w + s);
    }, {.marks = {{"bite", 0.56}}})},
    {"Kick", act("Kick out behind", "fight", 1.3, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // one hind leg, straight from the hip, while it looks as if it were thinking of something else
      const double w = hold(t, 0, 0.3, 0.34, 0.46), k = hold(t, 0.38, 0.52, 0.56, 0.82), on = hold(t, 0.05, 0.3, 0.75, 1.15);
      p.x -= 0.05 * on;
      p.z += 0.04 * on;
      p.up -= 3 * w + 5 * k;
      p.leg("HL", {.out = 0.05 * w + 0.12 * k, .up = 0.16 * w + 0.36 * k, .ahead = 0.24 * w - 0.62 * k, .flat = 1 - hold(t, 0.05, 0.2, 0.8, 0.95), .curl = 20 * w});
      carry(p, a, 1, {.up = 5 * on, .left = 34 * on, .turn = 16 * on});
      p.ears({.back = 38 * on});
      p.tail({.up = 30 * k, .left = -30 * k});
      rock(p, t * 2.2, k);
      p.blink(0.25 * on);
    }, {.marks = {{"hit", 0.52}}})},

    {"KneelDown", act("Kneel for the rider", "tricks", 4.6, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // the knees with a bump, a pause to say what it thinks of it, and then the hindquarters in two folds
      const double kl = ramp(t, 0.5, 1.15), kr = ramp(t, 0.75, 1.4), h = 0.55 * ramp(t, 2, 2.7) + 0.45 * ramp(t, 2.75, 3.25), g = hold(t, 1.4, 1.65, 2, 2.3);
      couch(p, a, kl, kr, h);
      carry(p, a, 1, {.up = -15 * hold(t, 0.1, 0.9, 1.3, 1.9) + 14 * hold(t, 1.4, 1.8, 3.2, 4.2), .head = 18 * g});
      p.jaw(22 * g + 3 * g * wave(t * 5));
      p.ears({.back = 26 * hold(t, 0.4, 0.8, 3.2, 3.9)});
      rock(p, t * 2.2, hold(t, 0.9, 1.1, 3.4, 4.4));
      p.blink(max(0.5 * g, blinks(t, 3.25)));
    }, {.into = "Kneeling", .marks = {{"knees", 1.3}, {"down", 3.2}}})},
    {"Kneeling", act("Wait on its knees", "tricks", 7, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      couch(p, a, 1, 1, 1);
      p.breathe(u * 2, 1);
      // a look back at whoever is taking so long
      const double back = hold(t, 2, 2.9, 4.3, 5.2);
      carry(p, a, 1, {.up = 4 * back, .left = 82 * back, .head = 3 * wave(u), .turn = 26 * back, .tilt = -6 * back});
      chew(p, t * 1.2, hold(t, 0.2, 0.6, 1.7, 2) + hold(t, 5.4, 5.8, 6.4, 6.8), 14);
      p.ears({.back = 20 * back, .turn = 12 * wave(u)}).ears({.back = 16 * hold(t, 1.2, 1.3, 1.4, 1.6)}, 'R');
      p.tail({.left = 20 * hold(t, 4.4, 4.6, 4.7, 5.1)});
      p.blink(max(0.35 * back, blinks(t, 1, 3.4, 3.7, 6)));
    }, {})},
    {"RiseWithRider", act("Get up with a rider", "tricks", 3.8, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // hindquarters first, all at once: hold on; then one knee, and the other
      const double h = 1 - (0.4 * ramp(t, 0.45, 0.85) + 0.6 * ramp(t, 0.85, 1.4)), kr = 1 - ramp(t, 1.75, 2.35), kl = 1 - ramp(t, 2.1, 2.85);
      couch(p, a, kl, kr, h);
      carry(p, a, 1, {.up = 16 * hold(t, 0, 0.4, 0.45, 0.8) - 20 * hold(t, 0.5, 1, 1.3, 1.9) + 14 * hold(t, 1.7, 2.1, 2.3, 3.4), .head = 9 * hold(t, 0.1, 0.3, 0.5, 0.8) - 6 * hold(t, 0.6, 1, 1.4, 1.9)});
      p.jaw(18 * hold(t, 0.2, 0.4, 0.9, 1.2));
      p.ears({.back = 30 * hold(t, 0.1, 0.4, 2.4, 3)});
      rock(p, t * 2.4, 1.3 * hold(t, 0.6, 0.8, 2.6, 3.7));
      p.blink(blinks(t, 0.5, 2.9));
    }, {.into = "Idle", .marks = {{"lurch", 0.8}, {"hind", 1.4}, {"up", 2.7}}})},
    {"Spit", act("Spit", "tricks", 2.2, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      const double w = hold(t, 0.1, 0.8, 1.05, 1.16), s = hold(t, 1.08, 1.22, 1.32, 1.8);
      chew(p, t * 3, hold(t, 0.1, 0.3, 0.8, 1), 13);
      coil(p, 0.95 * w, 20);
      coil(p, -0.8 * s, 12);
      p.z += -0.05 * w + 0.05 * s;
      p.jaw(3 * w + 17 * hold(t, 1.12, 1.22, 1.28, 1.45));
      lap(p, 0.8 * hold(t, 1.14, 1.22, 1.27, 1.42), -20, 0, 0.6);
      p.ears({.back = 48 * max(w, s)});
      p.tail({.up = 20 * w});
      // and no regrets
      p.head({.up = 14 * hold(t, 1.6, 1.9, 2, 2.2), .left = -10 * hold(t, 1.5, 1.8, 1.9, 2.2)});
      rock(p, t * 2, s);
      p.blink(max(0.35 * w, blinks(t, 1.24, 1.8)));
    }, {.marks = {{"spit", 1.24}}})},
    {"ChewSideways", act("Chew from side to side", "eat", 5, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      lean(p, wave(u));
      p.leg("HL", {.tip = 24 * hold(t, 1, 1.5, 3.6, 4.2)});
      p.neck({.up = 3 + 2 * wave(u), .left = 6 * wave(u - 0.1)}).head({.up = 7, .left = 4 * wave(u - 0.2)});
      chew(p, t * 1.2, 1.15, 19);
      p.breathe(u * 2, 0.7);
      p.ears({.back = 14 * hold(t, 2.4, 2.5, 2.6, 2.85), .out = 8}, 'L').ears({.back = 14 * hold(t, 0.8, 0.9, 1, 1.25), .out = 8}, 'R');
      wag(p, t, 7, 2.0 / 5);
      p.blink(max(0.35, blinks(t, 1.8, 4.3)));
    }, {})},
    {"RollInDust", act("Roll in the dust", "tricks", 4, true, [](APose& p, double, double u, const A& a) {
      carried(p, a);
      // from its side up over its back and down again, with the legs rowing in the air
      const double s = wave(u - 0.25), over = 0.5 + 0.5 * s;
      p.roll += 82 + 66 * over;
      p.lie = 1;
      p.sink = 0.02;
      p.hips(0, 9 * wave(u * 3), 8 * wave(u * 3 + 0.2));
      p.spine({.arch = 8 * over, .left = 9 * wave(u * 3 + 0.4)});
      for (const auto& [id, d] : {std::pair("FL", 0.0), std::pair("FR", 0.5)}) { const double v = wave(u * 3 + d); p.leg(id, {.splay = 10 * over, .free = 1, .joints = {26 * over + 18 * v, 26 - 10 * v, -58 * over - 26 * over * v - 12, -30}}); }
      for (const auto& [id, d] : {std::pair("HL", 0.25), std::pair("HR", 0.75)}) { const double v = wave(u * 3 + d); p.leg(id, {.splay = 10 * over, .free = 1, .joints = {14 * over + 18 * v, -36 * over + 10 * v, 44 * over + 14 * v, -20}}); }
      const Doubles& rest = bodyOf(p.skel).rest;
      along(p, 1, [&](double f, int i) { return Way{rest[i] * 0.6 + 10 + 14 * f * wave(u * 3), lerp(-14, 2, f) - 10 * over * f + 8 * f * wave(u * 3 + 0.3)}; }, {-4 + 14 * over + 8 * wave(u * 3 + 0.1), 6 + 10 * wave(u * 3 + 0.2), 0}, true);
      p.jaw(6 + 5 * wave(u * 3));
      p.ears({.back = 16 + 10 * wave(u * 3), .out = 14});
      p.tail({.left = 20 * wave(u * 3 + 0.2), .wave = 10, .at = u * 3});
      p.blink(0.5 + 0.4 * wave(u));
      rock(p, u * 3, 0.8);
    }, {})},
    {"Refuse", act("Sit down and not go on", "tricks", 4.4, false, [](APose& p, double t, double, const A& a) {
      carried(p, a);
      // pulled at, it leans back with its feet planted, thinks about it, and folds up where it stands
      const double tug = hold(t, 0.1, 0.5, 1.2, 1.7), kl = ramp(t, 1.5, 2.1), kr = ramp(t, 1.7, 2.3), h = ramp(t, 2.2, 3);
      p.z -= (0.13 + 0.015 * wave(t * 3)) * tug;
      p.y -= 0.05 * tug;
      p.up += 3 * tug;
      couch(p, a, kl, kr, h);
      carry(p, a, 1, {.up = -16 * tug + 8 * hold(t, 1.8, 2.3, 2.8, 4.2), .curve = -22 * tug, .left = -46 * ramp(t, 3, 3.9), .head = 26 * tug + 16 * ramp(t, 3, 3.8), .turn = -14 * ramp(t, 3, 3.9)});
      p.ears({.back = 44 * hold(t, 0, 0.4, 5, 6) - 10 * ramp(t, 3, 4)});
      p.jaw(6 * tug);
      p.tail({.up = 14 * tug});
      rock(p, t * 2.4, hold(t, 0.4, 0.6, 3, 4));
      p.blink(keys(t, {{0, 0}, {0.5, 0.35}, {3.2, 0.35}, {3.9, 0.5}}));
    }, {.into = "Refusing", .marks = {{"stop", 0.5}, {"down", 3}}})},
    {"Refusing", act("Will not go", "tricks", 6, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      couch(p, a, 1, 1, 1);
      p.breathe(u * 2, 1);
      // its nose in the air and turned away; one look out of the corner of its eye
      const double peep = hold(t, 2.4, 2.7, 3.4, 3.7);
      carry(p, a, 1, {.left = -46 + 9 * peep, .head = 16 + 2 * wave(u), .turn = -14 + 10 * peep});
      p.look(26 * peep);
      chew(p, t * 1.5, hold(t, 4, 4.3, 5.4, 5.8), 12);
      p.ears({.back = 34 - 26 * peep}, 'L').ears({.back = 34}, 'R');
      p.tail({.left = 24 * hold(t, 1, 1.2, 1.3, 1.7)});
      p.blink(max(0.5 - 0.35 * peep, blinks(t, 0.8, 4.6)));
    }, {})},
    {"Pronk", act("Bounce on all fours", "tricks", 0.85, true, [](APose& p, double, double u, const A& a) {
      carried(p, a, 0.6);
      // all four at once off the ground, as stiff as a table
      const double v = min(1.0, max(0.0, (u - 0.26) / 0.62)), rise = 4 * v * (1 - v), give = 0.5 + 0.5 * cos(6.2832 * (u - 0.08)), low = pow(give, 3), air = u < 0.26 ? 0 : 1;
      p.y += 0.4 * rise - 0.13 * low;
      p.up += 7 * wave(u + 0.02);
      p.spine({.arch = 10 * low - 8 * rise});
      // (the feet go back under it while they are down, and ahead again through the air)
      const double foot = keys(u, {{0, 0.04}, {0.26, -0.14}, {0.57, -0.02}, {0.88, 0.12}, {1, 0.04}});
      p.leg("*", {.up = 0.4 * rise, .ahead = foot, .flat = 1 - air * min(1.0, 6 * v * (1 - v)), .curl = 30 * rise, .flex = 12 * rise});
      const List<Str>& neck = p.skel.roles.neck;
      for (size_t i = 0; i < neck.size(); i++) p.turn(neck[i], (12 * wave(u - 0.05 * double(i) + 0.1)) / double(neck.size()));
      p.neck({.up = 8}).level(0.8);
      p.tail({.up = 40, .at = u, .dip = 8});
      p.ears({.back = 12 + 14 * wave(u + 0.4)});
      rock(p, u, 1.6);
    }, {.speed = 1.6, .marks = {{"land", 0.05}}})},
    {"Sway", act("Sway to the music", "tricks", 4, true, [](APose& p, double t, double u, const A& a) {
      carried(p, a);
      const double s = wave(u * 2);
      lean(p, 1.5 * s);
      p.hips(0, 8 * wave(u * 2 + 0.1), -4 * s);
      p.spine({.left = 7 * wave(u * 2 - 0.1)});
      const List<Str>& neck = p.skel.roles.neck;
      for (size_t n = 0; n < neck.size(); n++) { const double i = double(n); p.turn(neck[n], 3.5 * wave(u * 4 - 0.1 * i), 10 * wave(u * 2 - 0.1 * i), 4 * wave(u * 2 - 0.1 * i)); }
      p.head({.up = 6 + 4 * wave(u * 4), .left = -10 * wave(u * 2 - 0.5), .tilt = 14 * wave(u * 2 - 0.65)});
      for (const auto& [id, d] : {std::pair("FR", 0.0), std::pair("HL", 0.0), std::pair("FL", 0.5), std::pair("HR", 0.5)}) { const double v = max(0.0, wave(u * 2 + d)); p.leg(id, {.up = 0.1 * v, .curl = 14 * v, .flex = 26 * v}); }
      p.ears({.back = 8, .out = 14 * wave(u * 2 - 0.4)});
      p.tail({.left = 34 * wave(u * 2 - 0.2), .wave = 10, .at = u * 2});
      chew(p, t, 0.7, 14);
      rock(p, u * 2 - 0.1, 1.2);
      p.blink(max(0.5 * hold(t, 0.4, 1, 2.6, 3.4), blinks(t, 3.6)));
    }, {})},
  });
  return all;
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
/** Where a saddle's frame stands, before and behind the hump, or between two of them. */
struct Frames { double fore, hind; };
Frames frameOf(const Kit& k) {
  const double z = k.j("Body")[2], b = k.b("trunk"), g = pow(max(0.05, k.b("hump")), 0.6);
  const Doubles h = mapped(humpsOf(k.traits), [&](double v) { return z + v * b; });
  if (h.size() == 1) return {h[0] + 0.075 + 0.075 * g, h[0] - 0.075 - 0.07 * g};
  if (!h.empty()) return {lerp(h[0], h[1], 0.5) + 0.062, lerp(h[0], h[1], 0.5) - 0.062};
  return {z + 0.1 * b, z - 0.105 * b};
}
/** A lathe's profile, its radii times `r` and its heights times `h`. */
List<V2> scaled(std::initializer_list<V2> p, double r, double h) { return mapped(p, [&](const V2& e) -> V2 { return {e[0] * r, e[1] * h}; }); }
/** A ring of `n` places, `f(cos, sin)`. */
template <class F> List<Vec3> loop(int n, F f) { return filled(n, [&](int i) -> Vec3 { const double a = (double(i) / n) * 6.2832; return f(cos(a), sin(a)); }); }

void saddle(Kit& k) {
  const double g = k.need("girth").r, t = 0.0075, by = k.j("Body")[1], low = by - g * 0.45;
  const Skin body = k.on("Body");
  const auto [zf, zb] = frameOf(k);
  const double fore = zf, hind = zb, middle = (zf + zb) / 2;
  const List<V3> line = evenLine(k, 0.12, 0.88, 11);
  const Sheet cloth = k.cover("blanket", line, {.reach = downTo(k, line, low), .off = t * 0.6, .thick = t, .rows = 22, .cols = 30, .hem = "hem"});
  for (const size_t j : {size_t(0), cloth[0].size() - 1}) fringe(k, "yarn2", mapped(cloth, [&](const List<Vec3>& r) { return r[j]; }), g * 0.2, g * 0.07, k.trunkAt, 0.05);
  for (const double z : {fore - 0.02, hind + 0.03}) girth(k, "strap", "metal", z, g * 0.13, t, t * 2.2);
  // the seat: a quilted cloth of its own from pommel to pommel
  const List<V3> seatLine = mapped(Doubles{0.06, 0.28, 0.5, 0.72, 0.94}, [&](double f) -> V3 { const double z = lerp(hind, fore, f); return {0, lerp(line.front()[1], line.back()[1], (z - line.front()[2]) / (line.back()[2] - line.front()[2])), z}; });
  double high = topAt(k, fore).y;
  high = max(high, topAt(k, hind).y);
  high = max(high, topAt(k, middle).y);
  const Sheet seat = k.cover("seat", seatLine, {.reach = downTo(k, seatLine, high - g * 0.62), .off = t * 2.4, .thick = 0.017, .rows = 10, .cols = 20, .hang = false, .hem = "trim"});
  for (size_t i = 2; i + 1 < seat.size(); i += 3) for (size_t j = 3; j + 2 < seat[0].size(); j += 4) k.bead("metal", seat[i][j], 0.0062, k.trunkAt(seat[i][j]), {.rows = 4, .cols = 7});
  for (const int way : {1, -1}) {
    // a bent wood over the back, a cushion under it, and the post
    const double z = way > 0 ? fore : hind;
    const Vec3 top = topAt(k, z);
    List<Vec3> bow = side(k, z, 1, top.y - g * 0.78, t * 3.2);
    const List<Vec3> right = side(k, z, -1, top.y - g * 0.78, t * 3.2);
    std::reverse(bow.begin(), bow.end());
    bow.insert(bow.end(), right.begin() + 1, right.end());
    sweep(k.sink("wood"), bow, [](double f) { return Girth(0.0165 - 0.004 * abs(f * 2 - 1), 0.0115); }, body, {.cols = 8, .caps = true, .up = {0, 0, 1}});
    k.bead("metal", bow.front(), 0.0165, body, {.rows = 7, .cols = 10});
    k.bead("metal", bow.back(), 0.0165, body, {.rows = 7, .cols = 10});
    const Mat4 m = Mat4().makeRotationX(way * 0.3).setPosition(top.clone().add(Vec3(0, t * 3, 0)));
    const double H = g * 0.92;
    lathe(k.sink("wood"), scaled({{0.02, 0}, {0.026, 0.05}, {0.0175, 0.12}, {0.0215, 0.2}, {0.0135, 0.27}, {0.0125, 0.7}, {0.0175, 0.76}, {0.0125, 0.82}, {0.0125, 0.9}}, 1, H), m, body, {.cols = 11});
    lathe(k.sink("metal"), scaled({{0.012, 0.88}, {0.019, 0.9}, {0.021, 0.96}, {0.0155, 1.03}, {0.006, 1.06}, {0.001, 1.12}}, 1, H), m, body, {.cols = 12});
    const Vec3 neck = Vec3(0, H * 0.8, 0).applyMatrix4(m);
    for (const int s : {1, -1}) {
      const Vec3 q = neck.clone().add(Vec3(s * 0.016, 0, 0)), e = q.clone().add(Vec3(s * 0.022, -0.02, way * 0.012));
      k.cord("trim", {neck, q, e}, 0.0032, body, {.cols = 5});
      tassel(k, s > 0 ? "yarn" : "yarn2", "knot", e, g * (way < 0 ? 0.72 : 0.5), body);
    }
  }
  for (const int s : {1, -1}) {
    // rails from bow to bow, and a woven bag on each side with tassels nearly to the ground
    for (const double d : {0.4, 0.66}) k.cord("wood", mapped(Doubles{fore + 0.024, middle, hind - 0.024}, [&](double z) { const double y = topAt(k, fore).y - g * d; return side(k, z, s, y, t * 4.4).back(); }), 0.0088, body, {.cols = 8});
    const double l = max(0.15, (fore - hind) * 0.85), z0 = middle, y0 = by - g * 0.12, x = abs(side(k, z0, s, y0, t * 2.4).back().x), h = g * 0.8, w = g * 0.16;
    const Vec3 m(s * (x + w), y0 - h * 0.42, z0);
    const List<Vec3> strap = side(k, z0 + l * 0.3, s, y0 + h * 0.08, t * 3.4);
    k.bead("bag", m, 1, body, {.rows = 14, .cols = 24, .warp = [&](Vec3& v) {
      const auto p = [](double a, double e) { return sign(a) * pow(abs(a), e); };
      const double Y = v.y;
      v.set(p(v.x, 0.7) * w * (1 - 0.35 * max(0.0, Y)), p(Y, 0.4) * h * 0.5, p(v.z, 0.35) * l * 0.5);
    }});
    for (const double e : {0.34, 0.1, -0.3}) k.cord("trim", mapped(Doubles{-0.5, -0.25, 0, 0.25, 0.5}, [&](double v) { return Vec3(m.x + s * w * (1.02 - 0.35 * max(0.0, e * 2)) * (abs(v) > 0.45 ? 0.72 : 1), m.y + e * h, z0 + v * l * 0.97); }), 0.0042, body, {.cols = 5});
    struct Lozenge { double a; const char* channel; double o; };
    for (const double v : {-0.25, 0.25}) for (const Lozenge& q : {Lozenge{1, "trim", 0.004}, Lozenge{0.45, "seat", 0.007}})
      k.bead(q.channel, Vec3(m.x + s * w * 0.985, m.y - h * 0.1, z0 + v * l), 1, body, {.rows = 4, .cols = 4, .warp = [&](Vec3& e) { e.set(s * (e.y * 0.003 + q.o), e.z * h * 0.15 * q.a, e.x * l * 0.15 * q.a); }});
    int i = 0;
    for (const double v : {-0.42, -0.14, 0.14, 0.42}) { tassel(k, i % 2 ? "yarn2" : "yarn", "knot", Vec3(m.x + s * w * 0.3, m.y - h * 0.47, z0 + v * l), g * (i % 3 ? 0.62 : 0.5), body); i++; }
    for (const int e : {1, -1}) band(k, "strap", mapped(strap, [&](const Vec3& p) -> Vec3 { return p.clone().setZ(z0 + e * l * 0.3); }), g * 0.09, 0.007, k.trunkAt, {0, 0, 1});
  }
}

/** A rug rolled up from `a` to `b`, tied twice, its end seen as a coil on both sides. */
void rolled(Kit& k, const char* channel, const Vec3& a, const Vec3& b, double R, const Skin& skin, double sag = 0) {
  const Vec3 ax = b.clone().sub(a).normalize(), up(0, 1, 0), v = Vec3().crossVectors(ax, up).normalize();
  const auto at = [&](double f) -> Vec3 { return a.clone().lerp(b, f).add(Vec3(0, -sag * pow(2 * f - 1, 2), 0)); };
  sweep(k.sink(channel), filled(13, [&](int i) { return at(i / 12.0); }), [&](double f) { return Girth(R * (f < 0.01 || f > 0.99 ? 0.9 : 1 + 0.02 * sin(f * 21))); }, skin, {.cols = 18, .caps = true, .up = up});
  for (const int end : {0, 1}) {
    const Vec3 c = at(end).addScaledVector(ax, end ? 0.006 : -0.006);
    k.cord("roll", filled(36, [&](int i) -> Vec3 { const double a = i * 0.46, r = R * (0.93 - 0.024 * i); return c.clone().addScaledVector(up, cos(a) * r).addScaledVector(v, sin(a) * r); }), R * 0.05, skin, {.cols = 5});
  }
  for (const double f : {0.22, 0.78}) {
    const Vec3 c = at(f);
    for (const double d : {-0.008, 0.008}) sweep(k.sink("rope"), loop(18, [&](double x, double y) { return c.clone().addScaledVector(ax, d).add(Vec3(0, x * R * 1.03, 0)).addScaledVector(v, y * R * 1.03); }), 0.0046, skin, {.closed = true, .cols = 6});
  }
}
void pack(Kit& k) {
  const double g = k.need("girth").r, t = 0.0075, by = k.j("Body")[1];
  const Skin body = k.on("Body");
  const auto [zf, zb] = frameOf(k);
  const double z0 = (zf + zb) / 2, L = max(0.36, zf - zb + 0.1);
  const List<V3> line = evenLine(k, 0.14, 0.86, 11);
  k.cover("felt", line, {.reach = downTo(k, line, by - g * 0.4), .off = t * 0.6, .thick = t * 1.2, .rows = 22, .cols = 30, .hem = "hem"});
  for (const double z : {zf - 0.02, zb + 0.03}) girth(k, "strap", "metal", z, g * 0.13, t, t * 2.4);
  // rugs across the back, before the hump and behind it, or one between two
  const double R0 = g * 0.25;
  const Doubles across = humpsOf(k.traits).size() == 2 ? Doubles{z0} : Doubles{zf, zb};
  for (size_t i = 0; i < across.size(); i++) { const double z = across[i], y = topAt(k, z).y + R0 + t; rolled(k, i ? "rug2" : "rug", Vec3(-g * 0.98, y, z), Vec3(g * 0.98, y, z), R0 * (i ? 0.9 : 1), body, g * 0.12); }
  for (const int s : {1, -1}) {
    const double y1 = by + g * 0.28, x = abs(side(k, z0, s, y1, t * 3).back().x), R = g * 0.3;
    const Vec3 c(s * (x + R * 0.92), y1, z0);
    // a long rug and a sack below it on a pole, slung over the back
    k.cord("wood", {Vec3(s * (x + 0.006), y1 + R * 1.02, z0 - L * 0.56), Vec3(s * (x + 0.006), y1 + R * 1.02, z0 + L * 0.56)}, 0.0115, body, {.cols = 8});
    rolled(k, s > 0 ? "rug2" : "rug", c.clone().add(Vec3(0, 0, -L * 0.52)), c.clone().add(Vec3(0, 0, L * 0.52)), R, body);
    for (const double z : {z0 - L * 0.4, z0 + L * 0.4}) {
      List<Vec3> w = side(k, z, s, y1 + R * 1.1, t * 3.2);
      for (const auto& [out, up] : {V2{1.5, 0.95}, V2{2.0, 0}, V2{1.5, -0.95}, V2{0.4, -1.02}}) w.push_back(Vec3(s * (x + R * out), y1 + R * up, z));
      k.cord("rope", w, 0.0056, k.trunkAt, {.cols = 6});
    }
    const double y2 = y1 - R * 1.05;
    if (s > 0) for (const int i : {0, 1}) {
      // jars in slings
      const double r = g * (i ? 0.27 : 0.3), dz = i ? 0.24 : -0.27;
      const Vec3 p(s * (x + r * 1.02), y2 - r * 2.5, z0 + dz * L);
      lathe(k.sink("jar"), scaled({{0.001, -0.62}, {0.32, -0.6}, {0.4, -0.52}, {0.78, 0.1}, {0.98, 0.75}, {0.94, 1.15}, {0.62, 1.6}, {0.4, 1.78}, {0.38, 1.98}, {0.52, 2.1}, {0.5, 2.18}, {0.36, 2.14}, {0.001, 2.0}}, r, r), Mat4().setPosition(p), body, {.cols = 18});
      k.bead("sack", p.clone().add(Vec3(0, r * 2.16, 0)), {r * 0.42, r * 0.2, r * 0.42}, body, {.rows = 6, .cols = 12});
      for (const double e : {0.35, 1.28}) sweep(k.sink("rope"), loop(18, [&](double a, double b) { const double rr = r * (e < 1 ? 0.88 : 0.9); return p.clone().add(Vec3(a * rr, e * r, b * rr)); }), 0.0044, body, {.closed = true, .cols = 6});
      for (int j = 0; j < 4; j++) {
        const double a = j * 1.5708 + 0.78;
        const auto o = [&](double rr, double y) -> Vec3 { return p.clone().add(Vec3(cos(a) * rr * r, y * r, sin(a) * rr * r)); };
        k.cord("rope", {o(0.36, -0.6), o(0.9, 0.35), o(1.02, 0.85), o(0.93, 1.28), o(0.55, 1.95), Vec3(s * (x + R * 0.7), y2 + R * 0.2, p.z + sin(a) * 0.012)}, 0.004, body, {.cols = 6});
      }
    } else {
      // a full sack tied at its neck, and the kettle
      const double r = g * 0.36, u = g * 0.23;
      const Vec3 p(s * (x + r * 0.82), y2 - r * 1.0, z0 + L * 0.2), o(s * (x + u * 1.05), y2 - u * 2.1, z0 - L * 0.3);
      k.bead("sack", p, {r * 0.82, r * 1.08, r}, body, {.rows = 12, .cols = 20, .warp = [](Vec3& v) {
        const double a = atan2(v.z, v.x);
        v.y = v.y < 0 ? -pow(-v.y, 0.7) : v.y;
        const double w = 1 + 0.05 * sin(a * 5) * (0.5 + v.y) - 0.22 * max(0.0, v.y);
        v.x *= w, v.z *= w;
      }});
      k.bead("sack", p.clone().add(Vec3(0, r * 1.12, 0)), {r * 0.34, r * 0.2, r * 0.34}, body, {.rows = 6, .cols = 12});
      sweep(k.sink("rope"), loop(14, [&](double a, double b) { return p.clone().add(Vec3(a * r * 0.27, r * 0.98, b * r * 0.27)); }), 0.0056, body, {.closed = true, .cols = 6});
      lathe(k.sink("copper"), scaled({{0.001, -1}, {0.62, -0.98}, {0.95, -0.55}, {1, -0.1}, {0.86, 0.36}, {0.5, 0.62}, {0.5, 0.7}, {0.3, 0.86}, {0.1, 0.94}, {0.1, 1.05}, {0.15, 1.12}, {0.001, 1.2}}, u, u), Mat4().setPosition(o), body, {.cols = 18});
      k.spike("copper", {o.clone().add(Vec3(0, -u * 0.1, u * 0.9)), o.clone().add(Vec3(0, u * 0.25, u * 1.45)), o.clone().add(Vec3(0, u * 0.75, u * 1.7))}, u * 0.26, body, {.tip = 0.5, .cols = 8});
      k.cord("metal", mapped(Doubles{-0.8, -0.5, 0, 0.5, 0.8}, [&](double v) -> Vec3 { return o.clone().add(Vec3(0, u * (0.5 + 1.15 * cos(v * 1.5)), u * v)); }), u * 0.075, body, {.cols = 6});
      k.cord("rope", {o.clone().add(Vec3(0, u * 1.62, 0)), Vec3(o.x * 0.98, y2 + R * 0.3, o.z)}, 0.0045, body, {.cols = 6});
    }
  }
}
List<WearDef> wardrobe() {
  using namespace LOOKS;
  return {
    {.id = "camel-saddle", .label = "Desert saddle", .about = "A wooden frame round the hump, or between two of them, with two tall pommels, woven bags and tassels nearly to the sand.", .slot = "back",
     .channels = {{"blanket", {"stripe", "#a52f38"}}, {"hem", braid("#eac069")}, {"seat", cloth("#274f66")}, {"wood", wood("#8a5530")}, {"metal", metal("#d6ab48")}, {"bag", {"stripe", "#7b2d4d"}}, {"trim", cloth("#eac069")}, {"yarn", knit("#c8323b")}, {"yarn2", knit("#e9a83a")}, {"knot", knit("#f2e6ca")}, {"strap", leather("#5a3825")}},
     .build = saddle},
    {.id = "camel-pack", .label = "Caravan pack", .about = "Rolled rugs, sacks, jars of oil in rope slings, a kettle: a shop on its way to market.", .slot = "back",
     .channels = {{"felt", cloth("#8b7a5c")}, {"hem", braid("#c9b07a")}, {"rug", {"check", "#8d2f3a"}}, {"rug2", {"stripe", "#2f6172"}}, {"roll", cloth("#e7d6ab")}, {"sack", cloth("#c8ab77")}, {"jar", wood("#b5683c")}, {"rope", braid("#d9c390")}, {"wood", wood("#7d4f2c")}, {"copper", metal("#c06f3c")}, {"strap", leather("#583723")}, {"metal", metal("#bba45f")}},
     .build = pack},
  };
}

SpeciesDef camel() {
  return {
    .id = "camel",
    .label = "Camel",
    .about = "One hump, two or none: the ships of the desert, and their woolly kin from the mountains.",
    .group = "savanna",
    .plan = "quadruped",
    .scale = 2,
    .sliders = {
      {"hump", {"Hump", 0, 1.6}},
      {"neck", {"Neck", 0.6, 1.3}},
      {"curve", {"Curve of the neck", 0, 1.2}},
      {"legs", {"Legs", 0.6, 1.25}},
      {"knees", {"Knees", 0.3, 2}},
      {"trunk", {"Length", 0.75, 1.25}},
      {"bulk", {"Bulk", 0.7, 1.4}},
      {"head", {"Head", 0.75, 1.45}},
      {"muzzle", {"Muzzle", 0.6, 1.25}},
      {"lips", {"Lips", 0.4, 1.8}},
      {"ears", {"Ears", 0.6, 1.6}},
      {"wool", {"Fleece", 0, 1.6, 0}},
      {"shag", {"Long hair", 0, 1.6, 0.35}},
      {"tail", {"Tail", 0.4, 1.3}},
    },
    .options = {{"humps", {"Humps", {"one", "two", "none"}}}, {"ears", {"Ears", {"round", "banana", "spear"}}}},
    .patterns = {"shaded", "plain", "pied", "bib"},
    .colors = {{"coat", "#c8975a"}, {"dark", "#8b5b33"}, {"light", "#ecd3a5"}, {"wool", "#a06d3f"}, {"eyes", "#4b2b17"}, {"nose", "#6b4a3a"}, {"earIn", "#d9b08a"}, {"nail", "#4a3b31"}, {"pad", "#8a7462"}, {"mouth", "#5e2f33"}, {"tongue", "#c97a78"}, {"tooth", "#e6d9a8"}},
    .breeds = {
      {"dromedary", {.label = "Dromedary", .about = "One hump, two rows of lashes, and an opinion of everybody."}},
      {"bactrian", {.label = "Bactrian", .about = "Two humps, a beard, chaps of wool on its forelegs: built for a desert that freezes.", .size = 1.02, .body = {{"legs", 0.86}, {"bulk", 1.16}, {"neck", 0.98}, {"head", 1.06}, {"shag", 1.25}, {"hump", 1.05}, {"knees", 0.8}, {"tail", 0.9}}, .options = {{"humps", "two"}}, .pattern = "shaded", .colors = {{"coat", "#96633a"}, {"dark", "#54331f"}, {"light", "#c6955f"}, {"wool", "#5e3a23"}, {"nose", "#4b342b"}}, .manner = {.neck = -4}}},
      {"racing", {.label = "Racing camel", .about = "All leg and ribs, with a hump like a jockey's cap.", .size = 0.98, .body = {{"legs", 1.12}, {"bulk", 0.8}, {"hump", 0.62}, {"neck", 1.08}, {"head", 0.94}, {"muzzle", 0.94}, {"shag", 0.12}, {"knees", 1.25}, {"trunk", 1.04}}, .pattern = "plain", .colors = {{"coat", "#d9a868"}, {"dark", "#a87340"}, {"light", "#f1ddb4"}, {"wool", "#b98450"}}, .manner = {.neck = 4, .tempo = 1.1}}},
      {"white", {.label = "White camel", .about = "The colour of cream, kept for the days that matter.", .body = {{"hump", 1.15}, {"neck", 1.03}, {"shag", 0.5}}, .pattern = "plain", .colors = {{"coat", "#efe5d0"}, {"dark", "#cdb994"}, {"light", "#fbf6ea"}, {"wool", "#dccba8"}, {"nose", "#b58d7c"}, {"earIn", "#ecc9b4"}, {"pad", "#b59f8b"}, {"nail", "#8d7a69"}}}},
      {"calf", {.label = "Calf", .about = "A week old: legs, eyelashes, and the promise of a hump.", .size = 0.58, .body = {{"legs", 1.2}, {"neck", 0.84}, {"trunk", 0.84}, {"bulk", 0.86}, {"head", 1.32}, {"muzzle", 0.76}, {"lips", 0.8}, {"hump", 0.42}, {"ears", 1.25}, {"knees", 1.5}, {"shag", 0.75}, {"wool", 0.25}, {"tail", 0.75}}, .pattern = "plain", .colors = {{"coat", "#dcb782"}, {"dark", "#a97b4c"}, {"light", "#f5e6c6"}, {"wool", "#c0925d"}}, .manner = {.tempo = 1.35}}},
      {"llama", {.label = "Llama", .about = "A neck like a periscope, ears like bananas, and it keeps its best spit for its friends.", .size = 0.6, .body = {{"curve", 0}, {"legs", 0.95}, {"neck", 0.98}, {"trunk", 0.94}, {"bulk", 0.98}, {"head", 1.12}, {"muzzle", 0.82}, {"lips", 0.72}, {"ears", 1.05}, {"hump", 0}, {"wool", 0.7}, {"shag", 0}, {"knees", 0.55}, {"tail", 0.65}}, .options = {{"humps", "none"}, {"ears", "banana"}}, .pattern = "pied", .colors = {{"coat", "#f0e7d6"}, {"dark", "#7a4a2c"}, {"light", "#f8f1e3"}, {"wool", "#7a4a2c"}, {"nose", "#3c2c28"}, {"earIn", "#c99c84"}}}},
      {"alpaca", {.label = "Alpaca", .about = "A cushion on four sticks, with a fringe it cannot see through.", .size = 0.5, .body = {{"curve", 0}, {"legs", 0.74}, {"neck", 0.8}, {"trunk", 0.84}, {"bulk", 1.06}, {"head", 1.24}, {"muzzle", 0.6}, {"lips", 0.6}, {"ears", 0.85}, {"hump", 0}, {"wool", 1.5}, {"shag", 0}, {"knees", 0.4}, {"tail", 0.5}}, .options = {{"humps", "none"}, {"ears", "spear"}}, .pattern = "plain", .colors = {{"coat", "#cf9a62"}, {"dark", "#a56d3e"}, {"light", "#ecc797"}, {"wool", "#cf9a62"}, {"nose", "#4a332b"}, {"earIn", "#e0b490"}}}},
      {"vicuna", {.label = "Vicuna", .about = "The wild one: slender as a deer, cinnamon above and snow below, with a bib.", .size = 0.5, .body = {{"curve", 0.05}, {"legs", 1.08}, {"neck", 1.08}, {"trunk", 0.95}, {"bulk", 0.76}, {"head", 1.06}, {"muzzle", 0.72}, {"lips", 0.6}, {"ears", 1.05}, {"hump", 0}, {"wool", 0}, {"shag", 0}, {"knees", 0.5}, {"tail", 0.6}}, .options = {{"humps", "none"}, {"ears", "spear"}}, .pattern = "bib", .colors = {{"coat", "#c98a52"}, {"dark", "#9c6236"}, {"light", "#f6ecd9"}, {"wool", "#f6ecd9"}, {"nose", "#3a2a26"}, {"earIn", "#d9ab8c"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = OPEN,
    .flesh = flesh,
    .paint = paint,
    .fur = FurLook{.len = 0.045, .gap = 0.0095, .much = 0.15, .dark = 0.24, .light = 0.13},
    .parts = parts,
    .under = {.body = {{"wool", 0}, {"shag", 0}}},
    .channels = {{"lash", {"leather", "#1a1310"}}, {"nail", {"leather", "nail"}}, {"tooth", {"plastic", "tooth"}}, {"tongue", {"skin", "tongue"}}},
    .fine = [](double, double y, double q, Kit& k) { return y > k.j("Head")[1] - 0.12 * k.b("head") && q > k.j("Head")[2] - 0.05 ? 1.9 : 1; },
    .manner = {.neck = 0, .head = 0, .tail = 0, .tailRun = 40, .curl = 0, .wag = 6, .wagRate = 0.35, .graze = 40, .tempo = 0.9},
    .gaits = {
      // a pacer in everything: both legs of a side, and the rider learns to sway
      {"walk", {.time = 1.25, .stride = 1.5, .down = 0.62, .beats = {{"HL", 0}, {"FL", 0.09}, {"HR", 0.5}, {"FR", 0.59}}, .lift = {0.15, 0.12}, .flex = {46, 14}, .bob = {.much = 0.018, .times = 2, .at = 0.2}, .sway = 0.045, .roll = 3, .bend = 3, .nod = {.much = 0, .times = 2, .at = 0}}},
      {"trot", {.time = 0.86, .stride = 2.2, .down = 0.46, .beats = {{"HL", 0}, {"FL", 0.05}, {"HR", 0.5}, {"FR", 0.55}}, .lift = {0.2, 0.16}, .flex = {58, 18}, .curl = 50, .carry = -0.015, .bob = {.much = 0.038, .times = 2, .at = 0.42}, .sway = 0.06, .roll = 4.6, .bend = 2.4, .nod = {.much = 0, .times = 2, .at = 0}}},
      {"canter", {.time = 0.68, .stride = 2.8, .down = 0.35, .lift = {0.26, 0.2}, .flex = {76, 26}, .bob = {.much = 0.065, .times = 1, .at = 0.95}, .pitch = {.much = 8, .at = 0.05}, .arch = {.much = 6, .at = 0}, .nod = {.much = 0, .times = 1, .at = 0}}},
      {"gallop", {.time = 0.53, .stride = 3.9, .down = 0.235, .beats = {{"HL", 0}, {"HR", 0.09}, {"FR", 0.45}, {"FL", 0.55}}, .lift = {0.38, 0.3}, .flex = {70, 34}, .bob = {.much = 0.08, .times = 1, .at = 0.9}, .pitch = {.much = 9, .at = 0.13}, .arch = {.much = 14, .at = 0.93}, .nod = {.much = 0, .times = 1, .at = 0}}},
    },
    .clips = clips(),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_camel() {
  bring_animals_clips_quadruped();
  bring_animals_longnecks();
  animals::registerSpecies(animals::camel());
}
}  // namespace fx
