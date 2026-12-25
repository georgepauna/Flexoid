#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../clips/swimmer.h"
#include "../kit.h"
#include "../paint.h"
#include "../swimmers.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace swimmers;
using namespace swimmer_clips;
using swimmers::Place;

/** What a build of shark is measured by, in units, before the sliders. */
struct Build {
  List<Station> st;
  double head, chest, back;
  Doubles tail;
  struct Eye { double z, round, r, lid, slant; } eye;
  /** Its corner and its front, [y, z], and how it is bowed on the way. */
  struct Maw { YZ corner, tip; double sag; } mouth;
  /** The gills: from where back to where. */
  V2 gills;
  /** Its fins: how high the one on the back is, how long the arms are, how far apart their edges; and how big its teeth are. */
  double dorsal, arms, wide, tooth;
  /** What a shark's way of swimming differs in from one build to the next. */
  struct Style { double much = 0.1, head = 0.1, from = 0.42, bank = 16; } style{};
};
Station S(double z, double w, double up, double down, double y = 0) { return {z, y, w, up, down}; }
Station S(double z, double w, double up) { return {z, 0, w, up, up}; }
const Named<Build>& BUILDS() {
  static const Named<Build> all{
    {"white", {
      .st = {S(0.475, 0.014, 0.014, 0.013, 0.004), S(0.43, 0.044, 0.038, 0.032, 0.003), S(0.34, 0.09, 0.078, 0.07), S(0.21, 0.124, 0.118, 0.116), S(0.04, 0.134, 0.134, 0.134), S(-0.1, 0.108, 0.112, 0.108), S(-0.23, 0.064, 0.069, 0.062), S(-0.33, 0.033, 0.037, 0.033), S(-0.39, 0.026, 0.025, 0.024)},
      .head = 0.19, .chest = 0.09, .back = -0.1, .tail = {-0.2, -0.29, -0.355}, .eye = {.z = 0.352, .round = 20, .r = 0.023, .lid = 26, .slant = 12},
      .mouth = {.corner = {-0.03, 0.27}, .tip = {-0.046, 0.392}, .sag = -0.008}, .gills = {0.2, 0.135}, .dorsal = 1, .arms = 1, .wide = 1, .tooth = 1,
    }},
    {"hammer", {
      .st = {S(0.42, 0.05, 0.02, 0.02, 0.012), S(0.38, 0.062, 0.036, 0.034, 0.008), S(0.29, 0.076, 0.066, 0.062), S(0.18, 0.1, 0.105, 0.096), S(0.03, 0.106, 0.122, 0.112), S(-0.1, 0.088, 0.1, 0.09), S(-0.23, 0.052, 0.062, 0.055), S(-0.33, 0.028, 0.035, 0.031), S(-0.39, 0.02, 0.025, 0.022)},
      .head = 0.21, .chest = 0.09, .back = -0.1, .tail = {-0.2, -0.29, -0.355}, .eye = {.z = 0.4, .round = 0, .r = 0.025, .lid = 24, .slant = 0},
      .mouth = {.corner = {-0.022, 0.255}, .tip = {-0.04, 0.335}, .sag = -0.006}, .gills = {0.205, 0.14}, .dorsal = 1.45, .arms = 0.85, .wide = 0.9, .tooth = 0.75,
    }},
    {"tiger", {
      .st = {S(0.44, 0.052, 0.034, 0.03, 0.004), S(0.4, 0.083, 0.057, 0.052, 0.002), S(0.31, 0.114, 0.092, 0.09), S(0.19, 0.13, 0.122, 0.122), S(0.03, 0.124, 0.128, 0.13), S(-0.1, 0.092, 0.1, 0.094), S(-0.23, 0.05, 0.06, 0.052), S(-0.33, 0.026, 0.035, 0.029), S(-0.39, 0.019, 0.026, 0.022)},
      .head = 0.18, .chest = 0.08, .back = -0.1, .tail = {-0.2, -0.29, -0.355}, .eye = {.z = 0.36, .round = 22, .r = 0.026, .lid = 24, .slant = 8},
      .mouth = {.corner = {-0.034, 0.262}, .tip = {-0.05, 0.408}, .sag = -0.01}, .gills = {0.185, 0.115}, .dorsal = 0.95, .arms = 0.98, .wide = 1.05, .tooth = 0.9,
    }},
    {"whale", {
      .st = {S(0.44, 0.15, 0.036, 0.036, -0.002), S(0.4, 0.174, 0.062, 0.062), S(0.3, 0.172, 0.096, 0.096), S(0.16, 0.16, 0.128, 0.124), S(0.0, 0.142, 0.138, 0.13), S(-0.12, 0.106, 0.11, 0.1), S(-0.24, 0.06, 0.066, 0.056), S(-0.34, 0.03, 0.037, 0.032), S(-0.4, 0.021, 0.027, 0.024)},
      .head = 0.17, .chest = 0.07, .back = -0.1, .tail = {-0.2, -0.29, -0.36}, .eye = {.z = 0.375, .round = -4, .r = 0.017, .lid = 14, .slant = -6},
      .mouth = {.corner = {-0.012, 0.36}, .tip = {-0.008, 0.48}, .sag = 0.004}, .gills = {0.2, 0.1}, .dorsal = 0.85, .arms = 1.05, .wide = 1.1, .tooth = 0,
      .style = {.much = 0.085, .from = 0.4, .bank = 10},
    }},
    {"blue", {
      .st = {S(0.485, 0.013, 0.012, 0.011, 0.004), S(0.44, 0.036, 0.029, 0.025, 0.003), S(0.34, 0.063, 0.055, 0.05), S(0.21, 0.08, 0.08, 0.078), S(0.04, 0.084, 0.09, 0.09), S(-0.11, 0.068, 0.076, 0.072), S(-0.24, 0.042, 0.049, 0.044), S(-0.34, 0.023, 0.029, 0.026), S(-0.4, 0.016, 0.022, 0.02)},
      .head = 0.2, .chest = 0.09, .back = -0.1, .tail = {-0.2, -0.29, -0.36}, .eye = {.z = 0.365, .round = 16, .r = 0.024, .lid = 10, .slant = 0},
      .mouth = {.corner = {-0.02, 0.292}, .tip = {-0.036, 0.385}, .sag = -0.005}, .gills = {0.205, 0.15}, .dorsal = 0.68, .arms = 1.35, .wide = 0.85, .tooth = 0.75,
      .style = {.much = 0.115, .head = 0.14, .from = 0.3},
    }},
    {"reef", {
      .st = {S(0.455, 0.022, 0.018, 0.017, 0.004), S(0.41, 0.05, 0.041, 0.036, 0.002), S(0.32, 0.083, 0.074, 0.068), S(0.19, 0.105, 0.106, 0.104), S(0.03, 0.107, 0.115, 0.112), S(-0.1, 0.086, 0.096, 0.09), S(-0.23, 0.05, 0.06, 0.053), S(-0.33, 0.027, 0.035, 0.03), S(-0.39, 0.02, 0.026, 0.023)},
      .head = 0.18, .chest = 0.08, .back = -0.1, .tail = {-0.2, -0.29, -0.355}, .eye = {.z = 0.345, .round = 18, .r = 0.027, .lid = 14, .slant = 2},
      .mouth = {.corner = {-0.028, 0.27}, .tip = {-0.044, 0.378}, .sag = -0.006}, .gills = {0.19, 0.13}, .dorsal = 1, .arms = 1, .wide = 0.95, .tooth = 0.7,
      .style = {.much = 0.11, .from = 0.35},
    }},
    {"mega", {
      .st = {S(0.445, 0.04, 0.034, 0.03, 0.006), S(0.41, 0.084, 0.066, 0.058, 0.004), S(0.32, 0.138, 0.112, 0.108), S(0.2, 0.165, 0.152, 0.158), S(0.04, 0.166, 0.16, 0.166), S(-0.1, 0.132, 0.132, 0.13), S(-0.23, 0.078, 0.081, 0.074), S(-0.33, 0.04, 0.043, 0.039), S(-0.39, 0.03, 0.029, 0.028)},
      .head = 0.16, .chest = 0.07, .back = -0.11, .tail = {-0.21, -0.3, -0.36}, .eye = {.z = 0.348, .round = 24, .r = 0.0225, .lid = 40, .slant = 26},
      .mouth = {.corner = {-0.036, 0.225}, .tip = {-0.056, 0.408}, .sag = -0.012}, .gills = {0.165, 0.09}, .dorsal = 0.95, .arms = 1.1, .wide = 1.15, .tooth = 1.35,
      .style = {.bank = 12},
    }},
  };
  return all;
}

constexpr double OPEN = 11;
/** Its fins in the order they are drawn, and half as thick as each is at its root. */
constexpr std::pair<const char*, double> FINS[] = {{"Dorsal", 0.024}, {"Second", 0.012}, {"Anal", 0.012}, {"Pectoral", 0.024}, {"Pelvic", 0.013}, {"TailUp", 0.021}, {"TailLow", 0.021}};
bool isFin(std::string_view part) { for (const auto& f : FINS) if (part == f.first) return true; return false; }

struct Shape {
  Build b;
  Hull h;
  V3 eye;
  double er;
  Mouth mouth;
  List<List<V3>> gills;
  V3 nostril;
  /** How far out the ends of a hammerhead's hammer are; 0 for the others. */
  double hammer;
  List<Fin> fins;
  SwimJoints joints;
};
List<Fin> finsOf(const Traits& t, const Shape& s);
/** (Kept for every animal: the paint asks for it at every point.) */
const Shape& shapeOf(const Traits& t) {
  return t.kept.get<Shape>([&] {
    const Str& build = t.options["build"];
    const Build* named = BUILDS().find(build);
    const Build& b = named ? *named : BUILDS().at("white");
    const double long_ = t.body["long"], bulk = t.body["bulk"], snout = t.body["snout"], k = t.body["head"] * (1 + 0.1 * t.toon);
    const auto big = [&](double z) { return lerp(1, k, smoothstep(b.head - 0.08, b.head + 0.08, z)); };
    // (the snout is what lies ahead of the eye)
    const auto Z = [&](double z) { return (z > b.eye.z ? b.eye.z + (z - b.eye.z) * snout : z) * long_; };
    const Hull h(mapped(b.st, [&](const Station& q) { return Station{Z(q.z), q.y, q.w * bulk * big(q.z), q.up * bulk * big(q.z), *q.down * bulk * big(q.z)}; }));
    const double er = b.eye.r * t.body["eyes"] * (1 + 0.15 * t.toon) * sqrt(k), hammer = build == "hammer" ? 0.215 * k : 0;
    const V3 eye = hammer ? V3{hammer - er * 0.25, 0.012, Z(b.eye.z) + 0.012} : h.on(Z(b.eye.z), b.eye.round, -er * 0.45);
    const Build::Maw& m = b.mouth;
    const Mouth mouth{.corner = {0, m.corner[0] * bulk * k, Z(m.tip[1]) - (Z(m.tip[1]) - Z(m.corner[1])) * t.body["jaw"]}, .tip = {0, m.tip[0] * bulk * k, Z(m.tip[1])}, .open = OPEN, .gap = 0.007, .sag = m.sag * k};
    const int n = 5;
    const auto gills = filled(n, [&](int i) {
      const double z = lerp(b.gills[0], b.gills[1], double(i) / (n - 1)) * long_, tall = 1 - 0.12 * abs(i - 1.5);
      return mapped(List<V2>{{34, 0}, {14, 0.008}, {-8, 0.008}, {-30, -0.002}}, [&](const V2& q) { return h.on(z - q[1], (q[0] - 4) * tall); });
    });
    Shape s{.b = b, .h = h, .eye = eye, .er = er, .mouth = mouth, .gills = gills, .nostril = hammer ? V3{hammer * 0.72, 0.004, Z(0.41) + 0.02} : h.on(lerp(h.nose(), eye[2], 0.35), -28), .hammer = hammer};
    s.fins = finsOf(t, s);
    s.joints = {.hull = h, .head = Z(b.head), .chest = {Z(b.chest)}, .back = {Z(b.back)}, .tail = mapped(b.tail, Z), .jaw = YZ{mouth.corner[1] + 0.006, mouth.corner[2] - 0.008}, .eye = eye,
      .style = {.much = b.style.much, .head = b.style.head, .from = b.style.from, .arms = 0.14, .armRate = 0.4, .soft = 0.2, .bank = b.style.bank, .gape = 4}};
    return s;
  });
}
/** Its fins, all of flesh: each by the line of its middle and how wide it is there. */
List<Fin> finsOf(const Traits& t, const Shape& s) {
  const Hull& h = s.h;
  const Build& b = s.b;
  const double L = t.body["long"], F = t.body["fins"], T = t.body["tail"], D = b.dorsal * F, A = b.arms * F, W = b.wide, e = h.end(), y = h.at(e).y;
  const auto o = [&](const Str& name, bool low, double z0, double z1, double back, double high, double tip) {
    return keel(h, name, name == "Dorsal" ? "Body" : "Tail1", z0 * L, z1 * L, {{back, high}, {back + tip, high * 0.985}}, {.chains = 1, .low = low, .mid = {{back * 0.5, high * 0.55}, {(z0 - z1) * L * 0.72 + back * 0.28, high * 0.5}}, .sink = 0.02});
  };
  List<Fin> out{
    o("Dorsal", false, 0.075, -0.075, 0.135 * D, 0.168 * D, 0.02), o("Second", false, -0.235, -0.27, 0.045 * F, 0.034 * F, 0.012), o("Anal", true, -0.225, -0.262, 0.048 * F, 0.036 * F, 0.012),
    arm(h, "Pectoral", "Chest", {.z0 = (b.gills[1] + 0.012) * L, .r0 = -30, .z1 = (b.gills[1] - 0.09) * L, .r1 = -36, .sink = 0.03}, {{0.235 * A, -0.082 * A, -0.128 * A}, {0.232 * A, -0.084 * A, -0.15 * A}}, {.joints = 3, .mid = {{0.12 * A, -0.03 * A, 0.01 * W}, {0.1 * A, -0.036 * A, -0.075 * W}}}),
    arm(h, "Pelvic", "Loin", {.z0 = -0.12 * L, .r0 = -50, .z1 = -0.17 * L, .r1 = -54, .sink = 0.02}, {{0.05 * F, -0.045 * F, -0.052 * F}, {0.048 * F, -0.045 * F, -0.066 * F}}, {.role = "belly"}),
  };
  const Str& k = t.options["tail"];
  const V3 lead{0, 0.55, 0.85}, under{0, -0.55, 0.85};
  const auto tail = [&](const Str& name, const List<V3>& path, const Doubles& chord, const V3& ahead, int joints) { out.push_back(blade(name, "Tail3", "tail", path, chord, {.joints = joints, .ahead = ahead})); };
  if (k == "sickle") {
    tail("TailUp", {{0, y + 0.004, e + 0.03}, {0, y + 0.075 * T, e - 0.045 * T}, {0, y + 0.16 * T, e - 0.105 * T}, {0, y + 0.228 * T, e - 0.155 * T}}, {0.056, 0.104 * T, 0.066 * T, 0.012}, lead, 2);
    tail("TailLow", {{0, y - 0.004, e + 0.03}, {0, y - 0.06 * T, e - 0.036 * T}, {0, y - 0.125 * T, e - 0.08 * T}, {0, y - 0.178 * T, e - 0.122 * T}}, {0.056, 0.094 * T, 0.056 * T, 0.012}, under, 2);
  } else if (k == "whip") {
    tail("TailUp", {{0, y + 0.004, e + 0.03}, {0, y + 0.085 * T, e - 0.055 * T}, {0, y + 0.2 * T, e - 0.2 * T}, {0, y + 0.29 * T, e - 0.4 * T}, {0, y + 0.31 * T, e - 0.62 * T}, {0, y + 0.275 * T, e - 0.8 * T}}, {0.056, 0.1, 0.088, 0.066, 0.046, 0.014}, {0, 0.8, 0.6}, 5);
    tail("TailLow", {{0, y - 0.004, e + 0.03}, {0, y - 0.05, e - 0.03}, {0, y - 0.115, e - 0.075}}, {0.056, 0.07, 0.013}, under, 1);
  } else {
    tail("TailUp", {{0, y + 0.004, e + 0.03}, {0, y + 0.07 * T, e - 0.055 * T}, {0, y + 0.15 * T, e - 0.14 * T}, {0, y + 0.205 * T, e - 0.21 * T}, {0, y + 0.235 * T, e - 0.27 * T}}, {0.056, 0.106 * T, 0.078 * T, 0.056 * T, 0.018 * T}, lead, 2);
    tail("TailLow", {{0, y - 0.004, e + 0.03}, {0, y - 0.05 * T, e - 0.03 * T}, {0, y - 0.118 * T, e - 0.082 * T}}, {0.056, 0.084 * T, 0.013}, under, 2);
  }
  return out;
}
/** Where the lips are at a place along the mouth: on the skin, `inside` of the way in from it. */
V3 lip(const Shape& s, double z, double g, double inside) {
  const V3 &c = s.mouth.corner, &p = s.mouth.tip;
  const double l = hypot(p[1] - c[1], p[2] - c[2]) * 1.6, u = clamp((z - c[2]) / l, 0, 1), y = lerp(c[1], p[1], (z - c[2]) / (p[2] - c[2])) - s.mouth.sag * 4 * u * (1 - u) + g * (0.004 + (z - c[2]) * tan((OPEN * PI) / 360));
  const Outline e = s.h.at(z);
  const double v = clamp((y - e.y) / (y > e.y ? e.up : e.down), -0.98, 0.98);
  return {e.w * sqrt(1 - v * v) * (1 - inside), y, z};
}

// ---- movement ---------------------------------------------------------------------------------------------------------------------------------
OwnClips clips() {
  return {
    // (its arms are stiff: a shark cannot swim backward)
    {"SwimBack", std::nullopt},
    // it has no voice: it rounds its back, lets its arms hang, throws the jaw open and snaps
    {"Call", clip("Gape and snap", "voice", 2.4, false, [](APose& p, double t, double u, const ClipContext& a) {
      const auto snap = [&](double at) { return hold(t, at - 0.07, at, at + 0.03, at + 0.2); };
      const double k = hold(t, 0.1, 0.6, 1.7, 2.3), s = max(snap(1.02), snap(1.46));
      p.spine({.arch = -16 * k}).head({.up = 20 * k - 9 * s});
      p.jaw(44 * k * (1 - s));
      moveFins(p, "arm", {.flap = -24 * k, .curl = -8 * k});
      undulate(p, u * 3, {.stride = a.gaits["swim"].stride, .much = 0.7 * k, .head = 0.4});
      p.z += 0.03 * s;
      p.blink(0.5 * s);
    }, {.marks = {{"call", 0.6}, {"snap", 1.02}}})},
    {"Prowl", clip("Prowl", "fight", "swim", true, [](APose& p, double t, double u, const ClipContext& a) {
      // slowly, head low, swinging from side to side with everything (`t` goes over both beats, `u` over one)
      p.up -= 5;
      undulate(p, u, {.stride = a.gaits["swim"].stride, .much = 0.95, .from = 0.2, .head = 0.42});
      p.head({.up = -5, .left = 13 * wave(t - 0.08)}).look(9 * wave(t - 0.02));
      p.left += 7 * wave(t + 0.08);
      p.roll -= 6 * wave(t + 0.02);
      p.y += 0.012 * wave(t + 0.3);
      moveFins(p, "arm", {.flap = -9 + 3 * wave(u)});
      p.jaw(5 + 3 * wave(t));
      p.blink(0.22);
    }, {.strides = 2, .speed = 0.5})},
    {"BiteShake", clip("Bite and shake", "fight", 2.8, false, [](APose& p, double t, double, const ClipContext& a) {
      const double w = hold(t, 0, 0.28, 0.32, 0.46), s = keys(t, {{0.32, 0}, {0.5, 1}, {1.9, 0.8}, {2.2, 0.3}, {2.8, 0}}), q = hold(t, 0.58, 0.72, 1.6, 1.88), at = (t - 0.58) * 2.7;
      p.z += -0.1 * w + 0.3 * s;
      p.up += -6 * w + 9 * hold(t, 0.34, 0.46, 0.54, 0.7) - 10 * q + 24 * hold(t, 1.86, 2.02, 2.12, 2.45);
      bow(p, 32 * w);
      // the head tears one way while the tail beats the other
      p.head({.up = 14 * hold(t, 0.34, 0.44, 0.48, 0.58) + 12 * hold(t, 1.9, 2.04, 2.14, 2.4), .left = 30 * q * wave(at), .tilt = 13 * q * wave(at + 0.1)});
      p.left += 13 * q * wave(at - 0.06);
      p.roll += 15 * q * wave(at + 0.16);
      p.spine({.left = -30 * q * wave(at - 0.16)}).tail({.sweep = -58 * q * wave(at - 0.3) - 40 * w});
      p.jaw(48 * hold(t, 0.26, 0.42, 0.46, 0.53) + 4 * q + 32 * hold(t, 1.9, 2.0, 2.06, 2.2) + 10 * hold(t, 2.25, 2.32, 2.36, 2.46));
      undulate(p, t * 2.6, {.stride = a.gaits["swimfast"].stride, .much = 1.1 * hold(t, 0.34, 0.46, 0.6, 0.8) + 0.3 * ramp(t, 2, 2.3) * (1 - ramp(t, 2.5, 2.8))});
      fold(p, keys(t, {{0, 0}, {0.28, -1}, {0.46, 0.9}, {0.7, -1.1}, {1.8, -1.1}, {2.3, 0}, {2.8, 0}}));
      p.blink(0.9 * hold(t, 0.42, 0.5, 1.7, 1.95));
    }, {.marks = {{"bite", 0.52}, {"tear", 1.95}}})},
    {"Bump", clip("Bump with the snout", "fight", 2.6, false, [](APose& p, double t, double u, const ClipContext& a) {
      // it wants to know what this is: up to it, a knock from below, and off to the side
      const double near = keys(t, {{0, 0}, {0.75, 0.15}, {0.95, 0.3}, {1.15, 0.2}, {1.9, 0.06}, {2.6, 0}}), hit = hold(t, 0.82, 0.96, 0.99, 1.3), off = hold(t, 1.15, 1.6, 1.8, 2.55);
      p.z += near;
      p.up += -7 * hold(t, 0.1, 0.7, 0.8, 0.95) + 15 * hit - 5 * off;
      p.head({.up = 13 * hit});
      p.y += 0.03 * hit;
      bow(p, 34 * off);
      p.roll -= 24 * off;
      p.left += 16 * off;
      undulate(p, t * 1.5, {.stride = a.gaits["swim"].stride, .much = 0.75 * sin(PI * min(1, u * 1.02))});
      moveFins(p, "arm", {.flap = -10 * hit + 16 * off}, 'L');
      moveFins(p, "arm", {.flap = -10 * hit}, 'R');
      p.jaw(3 * hit);
      p.blink(hold(t, 0.78, 0.9, 1.06, 1.35));
    }, {.marks = {{"bump", 0.96}}})},
    {"Breach", clip("Breach", "move", 3.6, false, [](APose& p, double t, double, const ClipContext& a) {
      // straight up out of the deep with its mouth open, over on its side at the top, and flat on the water
      const double from = 1.05;
      const Leap l = leap(a, t, from, 1.05, 1.6);
      const double mid = (from + l.back) / 2, air = hold(t, from, from + 0.06, l.back - 0.02, l.back + 0.16);
      p.y += plunge(l, t, from, 0.42, 3.6);
      p.up += keys(t, {{0, 0}, {0.45, -32}, {from - 0.32, 26}, {from, 72}, {mid, 48}, {l.back, 4}, {l.back + 0.3, -12}, {3.6, 0}});
      p.roll += keys(t, {{from, 0}, {mid, 46}, {l.back, 86}, {l.back + 0.35, 62}, {3.45, 0}});
      bow(p, 34 * air * wave((t - from) * 1.5), 14 * hold(t, from, mid, l.back, l.back + 0.3));
      undulate(p, t * 2.4, {.stride = a.gaits["swimfast"].stride, .much = 1.4 * hold(t, 0.4, 0.62, from, from + 0.2) + 0.5 * hold(t, l.back + 0.1, l.back + 0.4, 3, 3.6)});
      fold(p, keys(t, {{0, 0}, {0.5, 1}, {from, 1}, {from + 0.2, -1.2}, {l.back, -1.2}, {l.back + 0.5, 0}, {3.6, 0}}));
      p.jaw(42 * hold(t, from - 0.18, from + 0.06, mid, mid + 0.22) + 8 * air);
      p.blink(hold(t, l.back - 0.06, l.back, l.back + 0.12, l.back + 0.3));
    }, {.marks = {{"out", 1.05}}})},
    {"TailWhip", clip("Lash with the tail", "fight", 1.9, false, [](APose& p, double t, double, const ClipContext& a) {
      // the arms brake, the nose goes down, and the tail comes over its head like a whip: its root first, its tip last
      const double wind = hold(t, 0, 0.42, 0.46, 0.66);
      const auto over = [&](double late) { return keys(t - late, {{0.44, 0}, {0.7, 1}, {0.86, 0.9}, {1.5, 0}, {1.7, 0}}); };
      p.up += 13 * wind - 40 * over(0.02);
      p.y += 0.05 * over(0.02) - 0.03 * wind;
      p.z += 0.1 * wind + 0.12 * over(0);
      p.spine({.arch = 16 * wind - 34 * over(0)}).head({.up = 16 * over(0)});
      p.tail({.curl = -40 * wind + 112 * over(0.05), .sweep = 26 * over(0.05)});
      const double back = 20 * wind - 26 * over(0.12);
      moveFin(p, "TailUp", {.sweep = back});
      moveFin(p, "TailLow", {.sweep = -back});
      p.roll += 9 * wind - 12 * over(0.05);
      moveFins(p, "arm", {.flap = -30 * wind - 18 * over(0), .twist = -26 * hold(t, 0.1, 0.4, 0.8, 1.4)});
      undulate(p, t * 1.7, {.stride = a.gaits["swim"].stride, .much = 0.5 * hold(t, 0.9, 1.2, 1.5, 1.88)});
      p.jaw(9 * hold(t, 0.5, 0.68, 0.8, 1.1));
      p.blink(0.6 * hold(t, 0.5, 0.62, 0.76, 1));
    }, {.marks = {{"crack", 0.78}}})},
    {"Strain", clip("Strain the water", "eat", 6, true, [](APose& p, double t, double u, const ClipContext& a) {
      // the mouth wide open, straight on through the swarm; now and then it shuts it and swallows
      const double shut = max(hold(t, 2.3, 2.6, 2.8, 3.2), hold(t, 5, 5.25, 5.4, 5.8));
      float_(p, u);
      p.up += 5;
      p.jaw(34 * (1 - shut) + 7 * shut * max(0.0, wave(t * 3)));
      p.head({.up = 9 * (1 - shut) + 3 * wave(u * 2)});
      undulate(p, u * 3, {.stride = a.gaits["swim"].stride, .much = 0.7});
      scull(p, u * 3, 0.5);
      moveFins(p, "arm", {.flap = -5});
      p.blink(blinks(t, 2.7));
    }, {.speed = 0.3})},
  };
}

// ---- what it wears ----------------------------------------------------------------------------------------------------------------------------
/** Where along it the harness closes: behind the fin on its back, ahead of the ones under its belly. */
double behind(const Kit& k) { return -0.103 * k.b("long"); }

void harness(Kit& k) {
  const Rig q = rig(k, "strap", "metal", {.wide = 0.2, .back = behind(k)});
  const Anchor &a = k.need("saddle"), &neck = k.need("neck");
  const double r = neck.r * 0.42;
  const Place at = flank(k, lerp(neck.at.z, a.at.z, 0.45), 90);
  const Skin& s = at.skin;
  const Mat4 m = stud(at);
  // a plate over the back that carries it, held to the front strap and to the sides
  patch(k, "shell", at, {r * 1.15, r * 1.5}, {.off = q.thick * 0.6, .thick = r * 0.1, .hem = "strap", .square = true});
  for (int g : {1, -1}) {
    const Place e = flank(k, at.p.z - r * 0.2, g > 0 ? 34 : 146, q.thick), mid = flank(k, at.p.z - r * 0.1, g > 0 ? 62 : 118, q.thick);
    k.cord("strap", {at3(m, g * r * 0.9, r * 0.12, 0), mid.p, e.p}, Girth(q.thick * 0.6, q.wide * 0.32), k.trunkAt, {.up = mid.n});
  }
  const auto M = [&](double x, double y, double z) { return Mat4(m.clone().multiply(Mat4().makeTranslation(x * r, y * r, z * r))); };
  // the camera: a box with ribs and a lens tube, under a clear dome
  box(k.sink("body"), M(-0.12, 0.62, 0), {r * 0.92, r * 0.8, r * 1.5}, s);
  box(k.sink("shell"), M(-0.12, 1.06, -0.05), {r * 0.72, r * 0.12, r * 1.2}, s);
  for (double z : {-0.5, -0.15, 0.2}) box(k.sink("body"), M(-0.12, 0.62, z), {r * 1.04, r * 0.7, r * 0.12}, s);
  const Mat4 lens = M(-0.12, 0.64, 0.86).multiply(Mat4().makeRotationX(PI / 2));
  lathe(k.sink("body"), {{r * 0.36, -r * 0.2}, {r * 0.4, 0}, {r * 0.4, r * 0.18}, {r * 0.32, r * 0.2}, {r * 0.3, r * 0.06}, {0, r * 0.05}}, lens, s, {.cols = 20});
  lathe(k.sink("metal"), {{r * 0.41, r * 0.06}, {r * 0.44, r * 0.1}, {r * 0.41, r * 0.14}}, lens, s, {.cols = 20});
  lathe(k.sink("glass"), {{r * 0.3, r * 0.14}, {r * 0.24, r * 0.26}, {r * 0.12, r * 0.32}, {0, r * 0.33}}, lens, s, {.cols = 16});
  k.bead("red", at3(m, r * 0.18, r * 1.06, r * 0.62), r * 0.07, s, {.rows = 5, .cols = 8});
  // the lamp at its side
  const Mat4 lamp = M(0.72, 0.5, 0.5).multiply(Mat4().makeRotationX(PI / 2));
  cyl(k.sink("metal"), lamp, r * 0.24, r * 0.18, r * 0.8, s, 16);
  lathe(k.sink("glow"), {{r * 0.21, r * 0.4}, {r * 0.14, r * 0.47}, {0, r * 0.49}}, lamp, s, {.cols = 14});
  box(k.sink("body"), M(0.5, 0.42, 0.42), {r * 0.3, r * 0.16, r * 0.3}, s);
  // the aerial, bent back by the water
  k.cord("body", {at3(m, r * 0.3, r * 0.95, -r * 0.6), at3(m, r * 0.32, r * 1.8, -r * 0.75), at3(m, r * 0.32, r * 2.5, -r * 1.15)}, r * 0.05, s, {.cols = 6});
  k.bead("red", at3(m, r * 0.32, r * 2.56, -r * 1.2), r * 0.11, s, {.rows = 6, .cols = 8});
  cyl(k.sink("body"), M(0.3, 0.95, -0.6), r * 0.1, r * 0.16, r * 0.3, s, 10);
  for (const auto& [x, z] : {V2{-0.95, 1.25}, V2{0.95, 1.25}, V2{-0.95, -1.25}, V2{0.95, -1.25}}) {
    const Place e = lay(k, at3(m, x * r, 0, z * r), q.thick * 0.6 + r * 0.14);
    k.bead("metal", e.p, r * 0.09, e.skin, {.rows = 5, .cols = 8});
  }
}

void bandana(Kit& k) {
  const Anchor& a = k.need("neck");
  const Kit::Rim e = k.rims[0];
  const bool stalk = e.at[0] > 0.15;
  const double t = a.r * 0.05, z0 = a.at.z + a.r * 0.08, z1 = min(e.at[2] - (stalk ? e.r * 2.4 : e.r * 0.2), z0 + a.r * 1.5), y = a.at.y;
  const auto out = k.cover("cloth", mapped(List<double>{0, 0.35, 0.7, 1}, [&](double f) { return Vec3(0, y, lerp(z0, z1, f)); }), {.reach = [&](double f) { return a.r * (1.2 - 0.62 * f * f); }, .off = t * 0.7, .thick = t, .cols = 28, .hang = false, .hem = "hem"});
  const int rows = int(out.size()), cols = int(out[0].size());
  // the dots, sewn on in rows
  for (int i = 2; i < rows - 2; i += 3) for (int j = 3 + i / 3 % 2 * 2; j < cols - 2; j += 4) {
    const Place p = lay(k, out[i][j]);
    const double r = a.r * 0.085;
    patch(k, "dots", p, {r, r}, {.off = t * 1.75, .thick = t * 0.12});
  }
  // the knot, its two ends and a loose fold
  const Vec3& p = out[1][1];
  const Skin s = k.trunkAt(p);
  const Vec3 n = lay(k, p).n, c = p.clone().addScaledVector(n, t * 1.6);
  k.bead("cloth", c, {a.r * 0.13, a.r * 0.15, a.r * 0.17}, s);
  k.cord("hem", mapped(List<double>{-1, 0, 1}, [&](double v) { return Vec3(c.clone().add(Vec3(0, v * a.r * 0.15, 0)).addScaledVector(n, a.r * 0.12 * (1 - v * v))); }), a.r * 0.035, s, {.cols = 6});
  for (const auto& [v, l] : {V2{0.35, 0.95}, V2{-0.5, 0.8}}) k.lock(c, {0.35, v, -1}, {.len = a.r * l, .wide = a.r * 0.17, .thick = 0.16, .droop = 0.12, .flat = {0, 1, 0.2}, .skin = s, .points = 7, .sink = "cloth", .belly = 0.72});
  const Place ring = flank(k, a.at.z - a.r * 0.02, 158, a.r * 0.13);
  const double R = a.r * 0.13;
  k.cord("metal", filled(17, [&](int i) { return Vec3(ring.p.clone().add(Vec3(0, cos((i / 16.0) * TAU) * R - R * 0.8, sin((i / 16.0) * TAU) * R))); }), R * 0.17, ring.skin, {.cols = 6});
}

void mask(Kit& k) {
  const Anchor &a = k.need("neck"), &nose = k.need("nose");
  const Kit::Rim e = k.rims[0];
  const bool stalk = e.at[0] > 0.15;
  const double t = a.r * 0.07, high = k.j("Head")[1], ez = e.at[2], z0 = ez - e.r * 2.6, z1 = nose.at.z - max(0.02, (nose.at.z - ez) * 0.24);
  const Skin s = k.on("Head");
  // the middle line inside the head, sinking to the nose ahead of the eyes
  const auto line = [&](int n, double p, double q) {
    return filled(n, [&](int i) {
      const double z = lerp(p, q, double(i) / (n - 1)), mid = (k.flesh.hit({0, high, min(z, ez)}, {0, 1, 0}, 2, true)->y + high) / 2;
      return Vec3(0, z > ez ? lerp(mid, nose.at.y, (z - ez) / (nose.at.z - ez)) : mid, z);
    });
  };
  const auto top = k.flesh.hit({0, high, ez}, {0, 1, 0}, 2, true);
  const double over = abs(e.at[0]) * (stalk ? 0.32 : 1), brow = hypot(over, max(0.01, (top ? top->y : e.at[1]) - e.at[1])) * 1.02 - e.r * 0.75;
  // three plates, each lying over the one before it: the brow with a notch over the eye, the bridge, the nose
  const double mid = lerp(z0, z1, 0.42), fore = lerp(z0, z1, 0.72);
  struct Plate { double from, to, r0, r1, off; };
  for (const Plate& u : {Plate{fore - t, z1, brow * 0.72, brow * 0.34, 0.6}, Plate{mid - t, fore + t, brow * 0.86, brow * 0.76, 1.4}, Plate{z0, mid + t * 2, brow * 1.3, brow * 0.94, 2.2}}) {
    const auto out = k.cover("plate", line(4, u.from, u.to), {.reach = [&](double f) { return lerp(u.r0, u.r1, f); }, .off = t * u.off * 0.6, .thick = t * 0.6, .rows = 8, .cols = 20, .hang = false, .hem = "edge"});
    const size_t last = out.size() - 2, n = out[0].size();
    for (const auto& [i, j] : {std::pair<size_t, size_t>(1, 1), {1, n - 2}, {last, 1}, {last, n - 2}}) k.bead("rivet", out[i][j], a.r * 0.05, s, {.rows = 5, .cols = 8});
  }
  // the ridge: a row of blades that grow towards the back
  for (int i = 0; i < 5; i++) {
    const double f = i / 4.0, h = a.r * (0.2 + 0.26 * f);
    const Place p = flank(k, lerp(fore, z0 + t * 2, f), 90, t * 1.2);
    k.spike("edge", {p.p.clone().addScaledVector(p.n, -t), p.p.clone().addScaledVector(p.n, h * 0.6).add(Vec3(0, 0, -h * 0.15)), p.p.clone().addScaledVector(p.n, h).add(Vec3(0, 0, -h * 0.65))}, a.r * 0.13, s, {.cols = 8, .flat = 0.28, .up = {1, 0, 0}, .steps = 6});
  }
  // held by a strap behind the jaw, with two that run forward to the brow
  const auto out = k.strap("strap", {0, a.at.y, a.at.z}, a.ahead, {.wide = a.r * 0.17, .thick = t * 0.7, .skin = k.trunkAt});
  const RingPoint& b = out[size_t(round(double(out.size()) * 0.36))];
  buckle(k, "rivet", b, a.r * 0.2, Vec3(0, 1, 0).addScaledVector(b.n, -b.n.y), k.trunkAt(b.p));
  for (int g : {1, -1}) {
    const auto pts = mapped(List<double>{0, 0.33, 0.67, 1}, [&](double f) { return flank(k, lerp(a.at.z, z0 + t * 2, f), g > 0 ? 50 : 130, t * 0.5); });
    k.cord("strap", mapped(pts, [](const Place& q) { return q.p; }), Girth(t * 0.5, a.r * 0.075), k.trunkAt, {.up = pts[1].n});
  }
}

void saddle(Kit& k) {
  const Rig q = rig(k, "strap", "metal", {.wide = 0.17, .round = 30, .back = behind(k)});
  const Anchor& neck = k.need("neck");
  const double z0 = 0.086 * k.b("long"), z1 = neck.at.z - q.wide * 0.6, l = (z1 - z0) / 2, r = min(l * 1.02, neck.r * 0.8), t = q.thick;
  const Place at = flank(k, (z0 + z1) / 2, 90);
  const Skin& s = at.skin;
  const Mat4 m = stud(at);
  // a pad of felt, the flaps over it with a line of stitches, and what holds them to the straps
  patch(k, "pad", at, {r * 1.35, l * 1.0}, {.off = t * 0.9, .thick = t * 0.8, .square = true});
  const PatchAt on = patch(k, "leather", at, {r * 1.18, l * 0.82}, {.off = t * 1.7, .thick = t * 0.7, .hem = "strap", .square = true});
  for (int i = 0; i < 36; i++) {
    const auto w = [&](double f) { const double a = ((i + f) / 36) * TAU, g = 0.86 / pow(pow(abs(cos(a)), 5) + pow(abs(sin(a)), 5), 0.2); return on(cos(a) * g, sin(a) * g, t * 0.12); };
    const Place p = w(0), e = w(0.5);
    k.cord("thread", {p.p, e.p}, t * 0.16, p.skin, {.cols = 4});
  }
  for (int g : {1, -1}) for (double z : {0.55, -0.55}) {
    const Place p = on(g * 0.9, z, t * 0.4), e = flank(k, p.p.z + (z > 0 ? l * 0.1 : -l * 0.1), g > 0 ? 30 : 150, t);
    k.cord("strap", {p.p, p.p.clone().lerp(e.p, 0.5).addScaledVector(p.n, t), e.p}, Girth(t * 0.5, q.wide * 0.26), k.trunkAt, {.up = p.n});
    k.bead("metal", p.p, t * 1.1, p.skin, {.rows = 5, .cols = 8});
  }
  // the seat, hollow in the middle, high behind
  const double base = t * 2;
  const Curve line = curve(filled(9, [&](int i) { const double f = i / 8.0; return at3(m, 0, base + r * (0.24 + 0.34 * pow(abs(f * 2 - 1.08), 2.4) * (f > 0.5 ? 1.25 : 0.8)), lerp(0.62, -0.6, f) * l); }));
  sweep(k.sink("leather"), filled(15, [&](int i) { return line(i / 14.0); }), [&](double f) { return Girth(r * (0.13 + 0.05 * abs(f - 0.5)), r * (0.34 + 0.24 * smoothstep(0.1, 0.75, f))); }, s, {.cols = k.n(14), .caps = true, .up = at.n});
  for (const V3& e : {V3{0.02, 0.32, 0.2}, V3{0.99, 0.56, 0.24}}) {
    const Vec3 c = line(e[0]);
    k.cord("strap", mapped(List<double>{-1, -0.5, 0, 0.5, 1}, [&](double x) { return Vec3(c.clone().add(Vec3(x * r * e[1], -x * x * r * e[2], 0))); }), r * 0.075, s, {.cols = 8});
  }
  // two handles ahead of it and a rail behind
  for (int g : {1, -1}) {
    const Vec3 b0 = at3(m, g * r * 0.2, base, l * 0.72), b1 = at3(m, g * r * 0.62, base * 0.6 - r * 0.08, l * 0.62), top = b0.clone().lerp(b1, 0.5).add(Vec3(g * r * 0.05, r * 0.62, l * 0.08));
    k.cord("metal", {b0, b0.clone().add(Vec3(g * r * 0.02, r * 0.42, l * 0.06)), top, b1.clone().add(Vec3(g * r * 0.04, r * 0.44, l * 0.04)), b1}, r * 0.052, s, {.cols = 8});
    k.cord("strap", {b0.clone().add(Vec3(g * r * 0.06, r * 0.5, l * 0.07)), top, b1.clone().add(Vec3(g * r * 0.01, r * 0.54, l * 0.05))}, r * 0.075, s, {.cols = 8});
  }
}

void remora(Kit& k) {
  const Anchor& a = k.need("neck");
  const Place at = flank(k, a.at.z - a.r * 0.12, -64);
  const Skin& s = at.skin;
  const double l = max(0.15, a.r * 1.7), w = l * 0.085, y0 = w * 1.05;
  const Mat4 m = stud(at);
  // its back is on the shark: the place's +Y is out from the skin, and there its belly is
  static const Doubles E{0.42, 0.85, 1.05, 1.15, 1.08, 0.82, 0.5, 0.24};
  const auto girth = [&](double f) { const int i = min(6, int(floor(f * 7))); return lerp(E[i], E[i + 1], f * 7 - i) * w; };
  const Curve line = curve(mapped(List<double>{0.5, 0.42, 0.3, 0.14, -0.04, -0.22, -0.38, -0.48}, [&](double z) { return at3(m, 0, y0, z * l); }));
  const auto tube = [&](std::string_view ch, double from, double to, double out, double dy) {
    sweep(k.sink(ch), filled(15, [&](int i) { return Vec3(line(lerp(from, to, i / 14.0)).addScaledVector(at.n, dy * w)); }), [&](double f) { const double g = girth(lerp(from, to, f)); return Girth(g * out, g * out); }, s, {.cols = k.n(14), .caps = true, .up = at.n});
  };
  tube("skin", 0, 1, 1, 0);
  tube("white", 0.03, 0.8, 0.84, 0.24);
  const Vec3 side = Vec3().crossVectors(at.n, Vec3(0, 0, 1)).normalize();
  for (int g : {1, -1}) {
    // the dark stripe from the snout through the eye to the tail, a side fin, an eye
    sweep(k.sink("stripe"), filled(15, [&](int i) { const double f = lerp(0.02, 0.97, i / 14.0); return Vec3(line(f).addScaledVector(side, g * girth(f) * 0.93)); }), [&](double f) { return Girth(w * 0.17 * (1 - 0.6 * f), w * 0.12); }, s, {.cols = 6, .caps = true, .up = at.n});
    const Vec3 e = line(0.13).addScaledVector(side, g * girth(0.13) * 0.98).addScaledVector(at.n, w * 0.08);
    k.bead("eye", e, w * 0.24, s, {.rows = 6, .cols = 10});
    k.bead("pupil", e.clone().addScaledVector(side, g * w * 0.12), w * 0.16, s, {.rows = 6, .cols = 8});
    const Vec3 f = line(0.33).addScaledVector(side, g * girth(0.33) * 0.9);
    k.lock(f, side.clone().multiplyScalar(g).add(Vec3(0, 0, -0.9)), {.len = l * 0.17, .wide = w * 0.55, .thick = 0.14, .flat = {0, 0.2, 1}, .skin = s, .sink = "skin", .belly = 0.55});
  }
  const double lipUp = girth(0.03) * 0.25;
  k.cord("stripe", mapped(List<double>{-1, 0, 1}, [&](double x) { return Vec3(line(0.0).addScaledVector(side, x * w * 0.4).add(Vec3(0, 0, l * 0.012 - abs(x) * l * 0.02)).addScaledVector(at.n, lipUp)); }), w * 0.07, s, {.cols = 5});
  // the fins on the middle line, its tail, and the plate it holds on by
  for (int g : {1, -1}) {
    k.lock(line(0.62).addScaledVector(at.n, g * girth(0.62) * 0.8), at.n.clone().multiplyScalar(g * 0.55).add(Vec3(0, 0, -1)), {.len = l * 0.24, .wide = w * 0.42, .thick = 0.12, .flat = {0, 0, 1}, .skin = s, .sink = "stripe", .belly = 0.3});
    k.lock(line(0.97), at.n.clone().multiplyScalar(g * 0.75).add(Vec3(0, 0, -1)), {.len = l * 0.17, .wide = w * 0.42, .thick = 0.14, .flat = at.n, .skin = s, .sink = "stripe", .belly = 0.4});
  }
  sweep(k.sink("sucker"), filled(9, [&](int i) { return Vec3(line(lerp(0.05, 0.34, i / 8.0)).addScaledVector(at.n, -w * 0.9)); }), [&](double f) { return Girth(w * 0.24, w * (0.45 + 0.4 * sin(PI * f))); }, s, {.cols = 10, .caps = true, .up = at.n});
}

List<WearDef> wardrobe() {
  return {
    {.id = "shark-harness", .label = "Research harness", .about = "Webbing with a camera in its housing, a lamp beside it, and an aerial that says where the shark is.", .slot = "body",
     .channels = {{"strap", {"rubber", "#2f3a40"}}, {"metal", {"metal", "#b6bcc0"}}, {"shell", {"plastic", "#e8892b"}}, {"body", {"plastic", "#26292d"}}, {"glass", {"glass", "#8fc7d8", 0.6}}, {"glow", {"glow", "#fff1b8"}}, {"red", {"glow", "#ff4a35"}}}, .build = harness},
    {.id = "shark-bandana", .label = "Pirate's cloth", .about = "A dotted cloth over the head, knotted behind the left eye, and one brass ring.", .slot = "head",
     .channels = {{"cloth", {"cloth", "#a62b2f"}}, {"hem", {"cloth", "#7a1d22"}}, {"dots", {"cloth", "#f3e8cf"}}, {"metal", {"metal", "#d9b04a"}}}, .build = bandana},
    {.id = "shark-mask", .label = "War mask", .about = "Riveted plates over the brow, a ridge like a second fin, and straps behind the jaw.", .slot = "face",
     .channels = {{"plate", {"metal", "#3c464d"}}, {"edge", {"metal", "#c08a3e"}}, {"strap", {"leather", "#4a2f22"}}, {"rivet", {"metal", "#d8b46a"}}}, .build = mask},
    {.id = "shark-saddle", .label = "Saddle", .about = "For whoever dares: a deep seat, two brass handles and a rail, on straps that keep clear of its fins.", .slot = "back",
     .channels = {{"leather", {"leather", "#7b4526"}}, {"strap", {"leather", "#43291c"}}, {"pad", {"knit", "#2f6f7a"}}, {"metal", {"metal", "#d3a84c"}}, {"thread", {"cloth", "#ead9b0"}}}, .build = saddle},
    {.id = "shark-remora", .label = "Remora", .about = "It came with the shark, holds on with the plate on its head, and cannot be talked out of it.", .slot = "neck",
     .channels = {{"skin", {"skin", "#8b9296"}}, {"stripe", {"skin", "#2d3338"}}, {"white", {"skin", "#eceae0"}}, {"eye", {"eye", "#f3dc7a"}}, {"pupil", {"eye", "#141414"}}, {"sucker", {"rubber", "#5d5257"}}}, .build = remora},
  };
}

// ---- the animal -------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const Shape& s = shapeOf(t);
  Skel sk = swimmer(s.joints);
  for (const Fin& f : s.fins) addFin(sk, f);
  return sk;
}

void flesh(Kit& k) {
  const Shape& s = shapeOf(k.traits);
  const Hull& h = s.h;
  const Build& b = s.b;
  const Mouth& m = s.mouth;
  Flesh& f = k.flesh;
  const double L = k.b("long"), w = k.b("bulk");
  f.cell = 0.0112;
  f.tube({.part = "trunk", .bones = along(k), .keys = h.keys(15), .k = 0.03});
  if (s.hammer) {
    // the hammer: a flat wing across the front, its leading edge in scallops, an eye at each end
    struct Half { double out, ahead, wide, high; };
    static const List<Half> HALF{{0, 0.034, 0.056, 0.026}, {0.16, 0.03, 0.05, 0.024}, {0.45, 0.026, 0.05, 0.02}, {0.8, 0.003, 0.047, 0.021}, {1, 0, 0.036, 0.027}};
    TubeForm bar{.part = "hammer", .bones = {"Head"}, .k = 0.028, .side = {0, 0, 1}, .cap = 1};
    for (int i = -4; i <= 4; i++) {
      const Half& q = HALF[abs(i)];
      bar.keys.push_back({{(i < 0 ? -q.out : q.out) * s.hammer, 0.012 + 0.004 * q.out, s.eye[2] + q.ahead - 0.012}, {q.wide, q.high}});
    }
    f.tube(bar);
  }
  // the jaw, a plough under the head
  const double zc = m.corner[2], zt = m.tip[2], jl = zt - zc;
  const Outline at = h.at(lerp(zc, zt, 0.4));
  f.ball({.part = "trunk", .bone = "Jaw", .at = {0, m.corner[1] - 0.03 * w, lerp(zc, zt, 0.42)}, .r = {at.w * 0.84, 0.026 * w * (b.tooth ? 1 : 0.8), jl * 0.66}, .k = 0.025});
  f.mouth(m);
  f.both([&] {
    for (const auto& g : s.gills) {
      f.crease(g, 0.0065, 0.009, "trunk");
      f.crease(mapped(g, [](const V3& q) { return V3{q[0], q[1], q[2] + 0.0085}; }), 0.007, -0.0028, "trunk");
    }
    const auto [ex, ey, ez] = s.eye;
    const double r = s.er;
    if (!s.hammer) {
      // the brow hangs over the eye, the cheek swells behind the mouth
      f.tube({.part = "trunk", .bones = {"Head"}, .keys = {{{ex * 0.96, ey + r * 0.7, ez + r * 1.7}, r * 0.3}, {{ex + r * 0.1, ey + r * 1.05, ez + r * 0.2}, r * (b.eye.lid > 30 ? 0.62 : 0.42)}, {{ex + r * 0.05, ey + r * 1.05, ez - r * 1.8}, r * 0.3}}, .k = 0.02});
      f.ball({.part = "trunk", .at = h.on(zc - 0.01, -18, -0.012), .r = {0.022, 0.034 * w, 0.045}, .k = 0.03});
    }
    f.dig({.cut = "socket", .at = {ex + r * 0.3, ey, ez}, .r = r * 1.0, .k = 0.006});
    f.dig({.cut = "nostril", .at = s.nostril, .r = {0.005, 0.0055, 0.009}, .k = 0.005});
    // the fold at the corner of the mouth
    const V3 a = lip(s, zc + 0.004, 0, 0);
    f.crease({{a[0], a[1] + 0.012, a[2] + 0.018}, {a[0] + 0.002, a[1] + 0.002, a[2] - 0.006}, {a[0], a[1] - 0.016, a[2] + 0.004}}, 0.006, 0.006, "trunk");
    if (k.traits.options["build"] == "whale") for (double r0 : {58, 34, 12}) f.crease(mapped(List<double>{0.17, 0.04, -0.1, -0.22, -0.34}, [&](double z) { return h.on(z * L, r0 - 26 * smoothstep(0.1, -0.35, z)); }), 0.011, -0.009, "trunk");
    // the keel at the root of the tail
    f.crease({h.on(-0.29 * L, 0), h.on(-0.35 * L, 0, 0.003), h.on(h.end() - 0.01, 0, 0.002)}, 0.011, -0.012);
  });
  for (const auto& [name, thick] : FINS) fleshFin(k, name, {.thick = {thick, 0.009}, .k = startsWith(name, "Tail") ? 0.02 : 0.034, .n = name == std::string_view("TailUp") ? 9 : 6});
  f.finer('z', zc - 0.02, h.snout(), 1.4);
}

/** Scratches, three together: where along it, how high (shares of the half height), how far they run, from what share of the slider on. */
struct Scar { double z, y, dz, dy, from; };
constexpr Scar SCARS[] = {{0.09, 0.42, -0.07, -0.035, 0.05}, {0.265, 0.62, -0.035, -0.045, 0.3}, {-0.12, 0.5, -0.05, 0.03, 0.55}, {0.17, 0.7, -0.04, -0.05, 0.75}, {-0.23, 0.35, -0.04, -0.02, 0.9}};

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Shape& s = shapeOf(t);
  const Hull& h = s.h;
  const Build& b = s.b;
  const Str& pat = t.pattern;
  const double L = t.body["long"], scars = t.body["scars"];
  const Outline e = h.at(clamp(p.z, h.end(), h.nose()));
  const std::string_view part = p.part;
  const bool fin = isFin(part), trunk = !fin && part != "hammer";
  const RGB &dark = c["dark"], &light = c["light"], &mark = c["mark"];
  p.cut = {};
  const double wild = (noise(p.x, p.y, p.z, 0.09, t.seed) - 0.5) * 0.35 + (noise(p.x, p.y, p.z, 0.03, t.seed + 3) - 0.5) * 0.14, hi = (p.y - e.y) / (p.y > e.y ? e.up : e.down) + 1.2 * smoothstep(h.nose() - 0.012, h.nose() + 0.004, p.z);
  p.set(c["coat"]);
  // dark over the back, white under: the edge runs from the snout under the eye to the tail, and is torn as paper is
  const double line = trunk ? -0.18 + wild + 0.16 * sin((p.z / L) * 9 + 1) : 0, low = trunk ? 1 - edge(hi, line, 0.05) : part == "hammer" ? 1 - edge(p.ny, -0.25, 0.1) : part == "Pectoral" || part == "Pelvic" ? 1 - edge(p.ny, -0.2, 0.12) : part == "Anal" ? 0.7 : 0;
  p.mix(dark, 0.6 * (trunk ? edge(hi, 0.62 + wild, 0.1) : fin && part != "Pectoral" ? edge(p.s, 0.62 + wild * 0.5, 0.12) : 0));
  if (trunk) p.mix(dark, 0.34 * (1 - edge(abs(hi - line - 0.07), 0.05, 0.03)) * edge(hi, line, 0.02));
  if (pat == "striped") {
    const double up = trunk ? edge(hi, 0.0 + wild, 0.2) : part == "TailUp" || part == "Dorsal" ? 0.8 : 0;
    if (p.z < 0.27 * L) p.mix(mark, 0.8 * up * stripes(p, p.z + 0.05 * p.y, 0.062, 0.42 * (0.5 + 0.5 * smoothstep(-0.1, 0.9, trunk ? hi : 1)), 0.55, t.seed) * (0.55 + 0.45 * edge(noise(p.x, p.y, p.z, 0.05, t.seed + 9), 0.4, 0.1)));
  }
  if (pat == "starry") {
    // stars in rows between pale lines, small ones on the head, larger ones behind it
    const bool head = p.z > (b.gills[0] + 0.004) * L;
    const double u = p.z / (head ? 0.036 : 0.066), v = (trunk ? (atan2(p.y, abs(p.x)) + PI / 2) * 0.13 : p.s * 0.2) / (head ? 0.032 : 0.05), row = floor(v), shift = (int(row) & 1) * 0.5, iu = floor(u + shift), fu = u + shift - iu - 0.5, fv = v - row - 0.5, d = hypot(fu, fv);
    p.mix(mark, (1 - edge(d, 0.2 + 0.08 * noise(iu, row, 1, 1, 4), 0.08)) * (1 - low));
    if (!head && !fin) p.mix(mark, 0.45 * (1 - edge(abs(fu - 0.5 + (fu < 0 ? 1 : 0)), 0.05, 0.05)) * (1 - low));
  }
  const double root = trunk && p.ny > -0.5 && abs(p.z / L - b.gills[1] + 0.04) < 0.14 ? 1 - edge(p.from(s.fins[3].lines[0], true) + wild * 0.05, 0.034, 0.008) : 0;
  p.mix(light, low * (1 - root));
  if (pat == "tipped" && fin) p.mix(mark, edge(p.s, part == "Dorsal" ? 0.66 : part == "Pectoral" ? 0.8 : 0.62, 0.05)).mix(light, 0.85 * (1 - edge(abs(p.s - (part == "Dorsal" ? 0.6 : 0.56)), 0.045, 0.03)) * (part == "Dorsal" || part == "TailUp" ? 1 : 0));
  else if (pat != "tipped" && (part == "Pectoral" || part == "Pelvic")) p.mix(mark, 0.85 * edge(p.s, 0.86, 0.06) * (1 - edge(p.ny, 0.1, 0.2)));
  // old fights
  if (scars > 0) for (const auto& [z, y, dz, dy, from] : SCARS) {
    if (from > scars || abs(p.z / L - z - dz / 2) > 0.075) continue;
    for (int i = 0; i < 3; i++) {
      const double o = (i - 1) * 0.0125, m = 1 - 0.3 * abs(i - 1), d = p.from({{p.x, y * e.up + o, (z + o * 0.7) * L}, {p.x, y * e.up + o + dy * m, (z + dz * m) * L}});
      if (trunk && (z < 0 || p.x > 0)) p.mix(light, 0.7 * (1 - edge(d, 0.0022, 0.002)) * edge(hi, line, 0.05));
    }
  }
  // the pen: a few strokes along it, and pores on the snout
  p.tone(1 - 0.22 * strokes(p, 0.075, 0.017, 0.2, 3) * (trunk || fin ? 1 : 0.5) * (1 - edge(abs(p.ny), 0.72, 0.15)));
  if (trunk && p.z > s.eye[2] + 0.01) p.tone(1 - 0.5 * spots(p, 0.02, 0.13, 3));
  if (trunk && p.z < (b.gills[0] + 0.05) * L && p.z > (b.gills[1] - 0.05) * L) for (const auto& g : s.gills) p.tone(1 - 0.78 * (1 - edge(p.from(g, true), 0.0042, 0.003)));
  const double inner = inMouth(p, s.mouth);
  const V3& n = s.nostril;
  p.mix(c["gum"], 0.85 * inMouth(p, s.mouth, 0.0075) * (b.tooth ? 1 : 0)).mix(c["mouth"], inner).tone(1 - 0.85 * max(p.near(n, 0.012, 0.3), p.near({-n[0], n[1], n[2]}, 0.012, 0.3)));
  // (the socket by where it is: what is dug out is cut triangle by triangle, and its edge would be all thorns)
  const auto [ex, ey, ez] = s.eye;
  const double socket = max(p.near({ex, ey, ez}, s.er * 1.14, 0.1), p.near({-ex, ey, ez}, s.er * 1.14, 0.1));
  p.mix(dark, 0.9 * socket).tone(1 - 0.6 * socket);
}

void parts(Kit& k) {
  const Shape& s = shapeOf(k.traits);
  const Hull& h = s.h;
  const Build& b = s.b;
  const Mouth& m = s.mouth;
  const double size = k.b("teeth") * b.tooth, L = k.b("long");
  k.eye({.at = s.eye, .r = s.er, .dir = s.hammer ? V3{1, 0.05, 0.25} : V3{1, 0.1, 0.42}, .iris = s.hammer ? 1.25 : 0.86, .pupil = s.hammer ? 0.5 : 0.6, .lid = b.eye.lid, .slant = b.eye.slant, .rim = 0.3});
  if (size > 0) {
    // teeth like arrowheads, a second row lying behind the first
    const double zc = m.corner[2], len = m.tip[2] - zc;
    const auto row = [&](int g, int n, double big, double inside, double back) {
      const Skin bone = k.on(g > 0 ? "Head" : "Jaw");
      k.sides([&](int sd) {
        for (int i = 0; i < n; i++) {
          // (from the front, where they meet, round and back to the corner)
          const double f = (i + 0.35) / n, a = f * PI * 0.5, z = zc + 0.012 + (len * 0.985 - 0.012) * pow(cos(a), 0.75) - back;
          const V3 q = lip(s, z, g, inside);
          const double front = lip(s, zc + len * 0.6, g, inside)[0], x = min(q[0], front * sin(a) * 1.05 + 0.002), l = big * size * (1 - 0.55 * f * f), y = q[1] + g * 0.004;
          k.spike("tooth", {{x * sd, y, z}, {(x + 0.002) * sd, y - g * l * 0.5, z + 0.002}, {(x - 0.002) * sd, y - g * l, z - 0.003 * f}}, l * 0.38, bone, {.tip = 0.03, .cols = 8, .flat = 0.42, .up = Vec3(cos(a) * 0.4 * sd, 0, 1).normalize(), .steps = 4});
        }
      });
    };
    const int few = b.tooth > 1.1 ? 2 : 0;
    row(1, 9 - few, 0.028, -0.02, -0.006);
    row(-1, 9 - few, 0.022, 0.09, 0.006);
    row(1, 7, 0.018, 0.2, 0.014);
    row(-1, 6, 0.015, 0.26, 0.02);
  }
  k.cord("tongue", {{0, m.corner[1] - 0.012, m.corner[2] + 0.01}, {0, m.corner[1] - 0.018, lerp(m.corner[2], m.tip[2], 0.45)}, {0, m.tip[1] - 0.008, lerp(m.corner[2], m.tip[2], 0.78)}}, Girth(0.006, 0.03 * k.b("head")), k.on("Jaw"));
  places(k, h, {.hat = s.eye[2] - 0.07, .collar = b.gills[0] * L + 0.03, .girth = (b.gills[1] - 0.15) * L, .saddle = 0.105 * L, .tail = lerp(h.end(), b.tail[0] * L, 0.2)});
  // (a hat sits on top of a head that is as broad as the whole shark)
  k.anchors["hat"].r = min(0.62 * k.anchors["hat"].r, 0.085);
}

SpeciesDef shark() {
  return {
    .id = "shark",
    .label = "Shark",
    .about = "All that glides under a grey fin, from a reef shark to a megalodon.",
    .group = "water",
    .plan = "swimmer",
    .scale = 4.2,
    .sliders = {
      {"long", {"Length", 0.85, 1.2}},
      {"bulk", {"Bulk", 0.75, 1.35}},
      {"head", {"Head", 0.85, 1.3}},
      {"snout", {"Snout", 0.6, 1.5}},
      {"jaw", {"Jaw", 0.75, 1.25}},
      {"teeth", {"Teeth", 0, 1.6}},
      {"eyes", {"Eyes", 0.7, 1.7}},
      {"fins", {"Fins", 0.7, 1.4}},
      {"tail", {"Tail fin", 0.7, 1.3}},
      {"scars", {"Scars", 0, 1, 0.35}},
    },
    .options = {{"build", {"Build", mapped(BUILDS(), [](const auto& e) { return e.first; })}}, {"tail", {"Tail", {"sickle", "lobed", "whip"}}}},
    .patterns = {"counter", "striped", "starry", "tipped", "pale"},
    .colors = {{"coat", "#6d7b87"}, {"dark", "#39444f"}, {"light", "#eef0ea"}, {"mark", "#2a323a"}, {"eyes", "#15181c"}, {"mouth", "#a63a3f"}, {"gum", "#d9827f"}},
    .breeds = {
      {"greatwhite", {.label = "Great white", .about = "The one in everybody's head when they put a foot in the sea."}},
      {"hammerhead", {.label = "Hammerhead", .about = "An eye at each end of a hammer, and a fin like a sail.", .size = 0.9, .body = {{"scars", 0.1}}, .options = {{"build", "hammer"}, {"tail", "lobed"}}, .colors = {{"coat", "#8a8f7c"}, {"dark", "#565d50"}, {"light", "#f0eee2"}, {"mark", "#4a5046"}, {"eyes", "#c9a43c"}}}},
      {"tiger", {.label = "Tiger shark", .about = "Blunt, striped, and eats what it finds.", .size = 1, .body = {{"scars", 0.3}}, .options = {{"build", "tiger"}, {"tail", "lobed"}}, .pattern = "striped", .colors = {{"coat", "#7f8f8a"}, {"dark", "#46554f"}, {"light", "#ece9d6"}, {"mark", "#2f3b37"}, {"eyes", "#2a2a22"}}}},
      {"whaleshark", {.label = "Whale shark", .about = "The biggest fish there is, a night sky with a wide, gentle mouth.", .size = 2.7, .body = {{"scars", 0}, {"teeth", 0}}, .options = {{"build", "whale"}, {"tail", "lobed"}}, .pattern = "starry", .colors = {{"coat", "#4a6378"}, {"dark", "#2c4156"}, {"light", "#eef0e6"}, {"mark", "#e8ecdc"}, {"eyes", "#1d2126"}, {"mouth", "#5b4a55"}}, .manner = {.tempo = 0.85}}},
      {"blue", {.label = "Blue shark", .about = "Slim, indigo, with arms like wings; it crosses oceans.", .size = 0.75, .body = {{"scars", 0}}, .options = {{"build", "blue"}, {"tail", "lobed"}}, .colors = {{"coat", "#45709c"}, {"dark", "#27466f"}, {"light", "#f2f3ee"}, {"mark", "#1f3557"}, {"eyes", "#1a1c20"}}}},
      {"thresher", {.label = "Thresher", .about = "Half of it is tail, and the tail is a whip.", .size = 0.95, .body = {{"snout", 0.7}, {"eyes", 1.4}, {"scars", 0}, {"long", 0.95}, {"jaw", 0.75}, {"teeth", 0.7}}, .options = {{"build", "reef"}, {"tail", "whip"}}, .colors = {{"coat", "#6d6880"}, {"dark", "#434058"}, {"light", "#efeae6"}, {"mark", "#352f4c"}, {"eyes", "#191a24"}}}},
      {"reef", {.label = "Blacktip", .about = "Small and quick, with its fins dipped in ink.", .size = 0.4, .body = {{"scars", 0}, {"eyes", 1.15}}, .options = {{"build", "reef"}, {"tail", "lobed"}}, .pattern = "tipped", .colors = {{"coat", "#b09a72"}, {"dark", "#7d6a4b"}, {"light", "#f5efdf"}, {"mark", "#1f1d20"}, {"eyes", "#d9c26a"}}, .manner = {.tempo = 1.15}}},
      {"megalodon", {.label = "Megalodon", .about = "Older than the ice, longer than a bus, and not in a good mood.", .size = 3.6, .body = {{"scars", 1}, {"teeth", 1.2}}, .options = {{"build", "mega"}, {"tail", "sickle"}}, .colors = {{"coat", "#4f5a5e"}, {"dark", "#262e33"}, {"light", "#cfcabb"}, {"mark", "#1d2327"}, {"eyes", "#c5461f"}}, .manner = {.tempo = 0.9}}},
    },
    .skeleton = skeleton,
    .jawOpen = OPEN,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .fine = [](double, double, double z, Kit& k) { return z > k.j("Head")[2] ? 1.8 : 1.0; },
    .clips = clips(),
    .wear = listOf<WearDef>(wardrobe(), swimwear("shark")),
    .bare = {"feet"},
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_shark() {
  bring_animals_clips_swimmer();
  animals::registerSpecies(animals::shark());
}
}  // namespace fx
