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

/** What a build of fish is measured by: its outline, and where on it things sit. All in units, before the sliders. */
struct Build {
  List<Station> st;
  /** Where the gill cover ends, the joints ahead of and behind the middle. */
  double gill, head, chest, back;
  Doubles tail;
  /** The eye: how far along, how high round the body, how big, and its lid. */
  struct Eye { double z, round, r, lid, slant = 0; } eye;
  /** The mouth: how far it is cut back from the nose, how high its corner and its lips are, how wide the lips are and how thick; how far the chin stands out. */
  struct Maw { double back, corner, tip; V2 lip; double chin = 0; } mouth;
  SwimStyle style;
};
Station S(double z, double w, double up, double down, double y = 0) { return {z, y, w, up, down}; }
Station S(double z, double w, double up) { return {z, 0, w, up, up}; }
const Named<Build>& BUILDS() {
  static const Named<Build> all{
    {"egg", {
      .st = {S(0.35, 0.026, 0.024, 0.024, -0.012), S(0.31, 0.055, 0.056, 0.05, -0.008), S(0.27, 0.085, 0.098, 0.082, -0.002), S(0.2, 0.122, 0.148, 0.13), S(0.06, 0.15, 0.216, 0.196), S(-0.07, 0.134, 0.2, 0.186), S(-0.18, 0.076, 0.122, 0.108), S(-0.25, 0.036, 0.068, 0.062, 0.008), S(-0.29, 0.022, 0.058, 0.052, 0.012)},
      .gill = 0.115, .head = 0.12, .chest = 0.06, .back = -0.07, .tail = {-0.15, -0.21, -0.26},
      .eye = {.z = 0.238, .round = 20, .r = 0.05, .lid = 4}, .mouth = {.back = 0.045, .corner = -0.016, .tip = -0.01, .lip = {0.03, 0.018}},
      .style = {.much = 0.105, .head = 0.22, .from = 0.22, .arms = 1.1, .soft = 1.7},
    }},
    {"oval", {
      .st = {S(0.37, 0.028, 0.03, 0.03, -0.01), S(0.32, 0.06, 0.075, 0.066), S(0.2, 0.09, 0.142, 0.13), S(0.03, 0.098, 0.178, 0.17), S(-0.12, 0.08, 0.158, 0.152), S(-0.24, 0.046, 0.102, 0.1), S(-0.31, 0.024, 0.07, 0.07), S(-0.345, 0.018, 0.066, 0.066)},
      .gill = 0.13, .head = 0.14, .chest = 0.07, .back = -0.08, .tail = {-0.17, -0.25, -0.31},
      .eye = {.z = 0.262, .round = 26, .r = 0.044, .lid = 4}, .mouth = {.back = 0.055, .corner = -0.004, .tip = -0.008, .lip = {0.027, 0.0145}},
      .style = {.much = 0.1, .head = 0.25, .from = 0.2, .arms = 1.25, .soft = 1.1},
    }},
    {"tall", {
      .st = {S(0.325, 0.018, 0.022, 0.022, -0.03), S(0.27, 0.04, 0.066, 0.06, -0.018), S(0.16, 0.058, 0.178, 0.168), S(0.03, 0.066, 0.262, 0.252), S(-0.09, 0.056, 0.245, 0.235), S(-0.19, 0.035, 0.15, 0.142), S(-0.25, 0.02, 0.08, 0.076), S(-0.29, 0.014, 0.066, 0.063)},
      .gill = 0.12, .head = 0.12, .chest = 0.05, .back = -0.07, .tail = {-0.14, -0.2, -0.25},
      .eye = {.z = 0.205, .round = 18, .r = 0.036, .lid = 4}, .mouth = {.back = 0.04, .corner = -0.034, .tip = -0.026, .lip = {0.018, 0.012}},
      .style = {.much = 0.07, .head = 0.12, .from = 0.4, .arms = 1.2, .soft = 1.5},
    }},
    {"disc", {
      .st = {S(0.335, 0.02, 0.024, 0.024, -0.01), S(0.29, 0.04, 0.1, 0.09, -0.005), S(0.17, 0.058, 0.222, 0.21), S(0.01, 0.066, 0.288, 0.278), S(-0.14, 0.054, 0.252, 0.242), S(-0.25, 0.03, 0.14, 0.134), S(-0.3, 0.017, 0.074, 0.07), S(-0.335, 0.013, 0.062, 0.06)},
      .gill = 0.12, .head = 0.13, .chest = 0.05, .back = -0.08, .tail = {-0.16, -0.23, -0.29},
      .eye = {.z = 0.215, .round = 16, .r = 0.036, .lid = 4}, .mouth = {.back = 0.04, .corner = -0.014, .tip = -0.006, .lip = {0.02, 0.0135}},
      .style = {.much = 0.07, .head = 0.12, .from = 0.4, .arms = 1.2, .soft = 1.1},
    }},
    {"ball", {
      .st = {S(0.3, 0.048, 0.04, 0.04, -0.004), S(0.265, 0.098, 0.086, 0.078), S(0.18, 0.15, 0.142, 0.138), S(0.04, 0.166, 0.16, 0.18), S(-0.1, 0.136, 0.134, 0.15), S(-0.2, 0.074, 0.08, 0.082), S(-0.28, 0.032, 0.042, 0.042), S(-0.335, 0.02, 0.034, 0.034)},
      .gill = 0.09, .head = 0.11, .chest = 0.05, .back = -0.1, .tail = {-0.18, -0.24, -0.295},
      .eye = {.z = 0.188, .round = 34, .r = 0.06, .lid = 10, .slant = -8}, .mouth = {.back = 0.055, .corner = 0.0, .tip = -0.012, .lip = {0.05, 0.018}},
      .style = {.much = 0.05, .head = 0.1, .from = 0.6, .arms = 1.5, .armRate = 2.2, .soft = 0.9},
    }},
    {"carp", {
      .st = {S(0.435, 0.036, 0.026, 0.026, -0.018), S(0.385, 0.07, 0.056, 0.052, -0.012), S(0.26, 0.099, 0.1, 0.088), S(0.09, 0.112, 0.13, 0.116), S(-0.08, 0.1, 0.12, 0.108), S(-0.22, 0.067, 0.084, 0.078), S(-0.32, 0.036, 0.054, 0.052), S(-0.39, 0.02, 0.048, 0.046)},
      .gill = 0.19, .head = 0.2, .chest = 0.09, .back = -0.09, .tail = {-0.18, -0.27, -0.345},
      .eye = {.z = 0.325, .round = 28, .r = 0.029, .lid = 10}, .mouth = {.back = 0.05, .corner = -0.034, .tip = -0.032, .lip = {0.034, 0.0145}},
      .style = {.much = 0.115, .head = 0.18, .from = 0.24, .arms = 0.8, .soft = 1.3},
    }},
    {"sleek", {
      .st = {S(0.42, 0.024, 0.024, 0.024, -0.006), S(0.37, 0.054, 0.054, 0.056), S(0.25, 0.082, 0.1, 0.1), S(0.08, 0.092, 0.126, 0.122), S(-0.1, 0.08, 0.112, 0.108), S(-0.23, 0.05, 0.073, 0.07), S(-0.32, 0.028, 0.048, 0.047), S(-0.38, 0.017, 0.05, 0.049)},
      .gill = 0.18, .head = 0.19, .chest = 0.09, .back = -0.09, .tail = {-0.18, -0.27, -0.335},
      .eye = {.z = 0.302, .round = 26, .r = 0.033, .lid = 14, .slant = 6}, .mouth = {.back = 0.13, .corner = -0.032, .tip = -0.008, .lip = {0.024, 0.0135}},
      .style = {.much = 0.115, .head = 0.18, .from = 0.22, .arms = 0.7, .soft = 0.8},
    }},
    {"spindle", {
      .st = {S(0.455, 0.014, 0.016, 0.016, -0.004), S(0.385, 0.05, 0.052, 0.05), S(0.25, 0.096, 0.112, 0.108), S(0.08, 0.114, 0.142, 0.138), S(-0.08, 0.1, 0.126, 0.122), S(-0.22, 0.062, 0.076, 0.074), S(-0.33, 0.03, 0.032, 0.032), S(-0.4, 0.022, 0.018, 0.018), S(-0.43, 0.014, 0.018, 0.018)},
      .gill = 0.17, .head = 0.18, .chest = 0.09, .back = -0.1, .tail = {-0.21, -0.31, -0.385},
      .eye = {.z = 0.33, .round = 12, .r = 0.031, .lid = 14, .slant = 8}, .mouth = {.back = 0.115, .corner = -0.03, .tip = -0.004, .lip = {0.017, 0.0115}},
      .style = {.much = 0.1, .head = 0.08, .from = 0.6, .arms = 0.15, .soft = 0.25, .bank = 12},
    }},
    {"deep", {
      .st = {S(0.315, 0.05, 0.045, 0.055, -0.035), S(0.28, 0.074, 0.096, 0.09, -0.012), S(0.17, 0.092, 0.17, 0.158), S(0.03, 0.094, 0.204, 0.194), S(-0.11, 0.072, 0.172, 0.165), S(-0.22, 0.042, 0.1, 0.098), S(-0.29, 0.023, 0.057, 0.056), S(-0.335, 0.016, 0.052, 0.051)},
      .gill = 0.1, .head = 0.11, .chest = 0.05, .back = -0.08, .tail = {-0.16, -0.24, -0.3},
      .eye = {.z = 0.215, .round = 30, .r = 0.037, .lid = 34, .slant = 16}, .mouth = {.back = 0.13, .corner = -0.066, .tip = -0.03, .lip = {0.05, 0.0165}, .chin = 0.02},
      .style = {.much = 0.095, .head = 0.16, .from = 0.3, .arms = 0.8, .soft = 0.7},
    }},
    {"maw", {
      .st = {S(0.32, 0.105, 0.07, 0.1, -0.01), S(0.27, 0.142, 0.13, 0.15), S(0.14, 0.172, 0.178, 0.182), S(0, 0.158, 0.182, 0.172), S(-0.13, 0.108, 0.132, 0.12), S(-0.24, 0.056, 0.075, 0.07), S(-0.32, 0.027, 0.048, 0.046), S(-0.36, 0.02, 0.042, 0.042)},
      .gill = 0.02, .head = 0.07, .chest = 0.03, .back = -0.09, .tail = {-0.17, -0.24, -0.3},
      .eye = {.z = 0.2, .round = 52, .r = 0.027, .lid = 22, .slant = 12}, .mouth = {.back = 0.23, .corner = -0.045, .tip = 0.045, .lip = {0.115, 0.022}, .chin = 0.03},
      .style = {.much = 0.09, .head = 0.2, .from = 0.35, .arms = 1, .soft = 1, .gape = 17},
    }},
  };
  return all;
}

constexpr double OPEN = 10;
/** The fish as its sliders have it: worked out once for the bones, the flesh, the paint and the fins. */
struct Shape {
  Build b;
  Hull h;
  V3 eye;
  double er;
  Mouth mouth;
  List<V3> gill;
  V3 nostril;
  List<Fin> fins;
  SwimJoints joints;
};
List<Fin> finsOf(const Traits& t, const Shape& s);
/** (Kept for every animal: the paint asks for it at every point.) */
const Shape& shapeOf(const Traits& t) {
  return t.kept.get<Shape>([&] {
    const Build* named = BUILDS().find(t.options["build"]);
    const Build& b = named ? *named : BUILDS().at("egg");
    const double long_ = t.body["long"], tall = t.body["tall"], wide = t.body["wide"], head = t.body["head"];
    const auto big = [&](double z) { return lerp(1, head * (1 + 0.12 * t.toon), smoothstep(b.gill - 0.12, b.gill + 0.06, z)); };
    const auto Z = [&](double z) { return z * long_; };
    const Hull h(mapped(b.st, [&](const Station& s) { return Station{Z(s.z), s.y, s.w * wide * big(s.z), s.up * tall * big(s.z), *s.down * tall * big(s.z)}; }));
    const double er = b.eye.r * t.body["eyes"] * (0.6 + 0.4 * head) * (1 + 0.1 * t.toon);
    const V3 eye = h.on(Z(b.eye.z), b.eye.round, -er * 0.42);
    const Build::Maw& M = b.mouth;
    const double mb = M.back * t.body["mouth"];
    const Outline nose = h.at(h.nose());
    const V3 tip{0, nose.y + (M.tip - b.st[0].y) * tall, h.snout() - 0.006}, corner{0, nose.y + (M.corner - b.st[0].y) * tall, h.nose() - mb};
    const double g = Z(b.gill), out = h.at(g).up > 0.2 ? 1.1 : 1;
    const auto gill = mapped(List<V2>{{58, 0.035}, {40, 0.012}, {18, -0.012}, {-6, -0.022}, {-28, -0.01}, {-48, 0.025}, {-66, 0.075}}, [&](const V2& q) { return h.on(g + q[1] * long_ * out, q[0]); });
    Shape s{.b = b, .h = h, .eye = eye, .er = er, .mouth = {.corner = corner, .tip = tip, .open = OPEN}, .gill = gill, .nostril = h.on(lerp(h.nose(), eye[2], 0.42), 42)};
    s.fins = finsOf(t, s);
    s.joints = {.hull = h, .head = Z(b.head), .chest = {Z(b.chest)}, .back = {Z(b.back)}, .tail = mapped(b.tail, Z), .jaw = YZ{corner[1], corner[2] - 0.012}, .eye = eye, .style = b.style};
    return s;
  });
}

/** Its fins, by the options: every one is hung on the hull. */
List<Fin> finsOf(const Traits& t, const Shape& s) {
  const Hull& h = s.h;
  const Str &build = t.options["build"], &dorsal = t.options["dorsal"], &tail = t.options["tail"], &pec = t.options["pectoral"];
  const double F = t.body["fins"], T = t.body["tail"] * F, L = t.body["long"], g = s.b.gill * L;
  List<Fin> out;
  const auto sized = [&](const List<YZ>& e) { return mapped(e, [&](const YZ& p) { return YZ{p[0] * L, p[1] * F}; }); };
  const auto line = [&](const Str& name, const Bones& on, double z0, double z1, const List<YZ>& edge, KeelOptions o) { o.mid = sized(o.mid); out.push_back(keel(h, name, on, z0 * L, z1 * L, sized(edge), o)); };
  // over the back
  const auto back = [&](double z0, double z1, const List<YZ>& edge, const KeelOptions& more, const Str& name = "Dorsal", const Bones& on = {"Body", "Loin"}) { line(name, on, z0, z1, edge, KeelOptions{.rays = 12, .chains = 2}.with(more)); };
  if (dorsal == "sail") back(0.13, -0.16, {{0.02, 0.1}, {0.07, 0.2}, {0.17, 0.205}, {0.29, 0.15}, {0.37, 0.07}}, {.scallop = 0.07, .ruffle = 0.012});
  else if (dorsal == "spiny") back(0.16, -0.25, {{0.02, 0.04}, {0.09, 0.085}, {0.19, 0.072}, {0.235, 0.075}, {0.3, 0.12}, {0.39, 0.115}, {0.45, 0.055}}, {.rays = 17, .chains = 3, .scallop = 0.05, .spines = 9}, "Dorsal", {"Body", "Loin", "Tail1"});
  else if (dorsal == "mast") back(0.06, -0.24, {{0.4, 0.47}, {0.31, 0.24}, {0.32, 0.1}, {0.32, 0.03}}, {.rays = 12, .joints = 3, .scallop = 0.03, .ruffle = 0.012, .mid = {{0.12, 0.2}, {0.17, 0.13}, {0.24, 0.07}, {0.3, 0.02}}});
  else if (dorsal == "rim") back(0.17, -0.3, {{0.02, 0.04}, {0.11, 0.105}, {0.27, 0.13}, {0.45, 0.165}, {0.54, 0.11}}, {.rays = 20, .chains = 3, .scallop = 0.06}, "Dorsal", {"Body", "Loin", "Tail1"});
  else if (dorsal == "long") back(0.1, -0.18, {{0.07, 0.13}, {0.13, 0.118}, {0.22, 0.08}, {0.33, 0.055}}, {.rays = 13, .scallop = 0.07});
  else if (dorsal == "short") {
    back(0.06, -0.08, {{0.05, 0.1}, {0.11, 0.085}, {0.175, 0.03}}, {.rays = 9});
    back(-0.235, -0.262, {{0.035, 0.036}, {0.055, 0.028}}, {.rays = 3, .chains = 1, .joints = 1, .thick = 0.009, .scallop = 0}, "Adipose", "Tail1");
  } else if (dorsal == "blades") {
    back(0.12, 0.0, {{0.03, 0.1}, {0.08, 0.045}, {0.125, 0.012}}, {.rays = 9, .chains = 1, .spines = 8}, "Dorsal", "Body");
    back(-0.06, -0.115, {{0.16, 0.17}, {0.105, 0.06}, {0.085, 0.012}}, {.rays = 7, .chains = 1, .thick = 0.008, .scallop = 0, .mid = {{0.05, 0.075}, {0.06, 0.03}, {0.065, 0.006}}}, "Sickle", "Loin");
  } else back(-0.12, -0.215, {{0.055, 0.085}, {0.1, 0.098}, {0.135, 0.07}, {0.14, 0.02}}, {.rays = 8, .chains = 1}, "Dorsal", "Loin");
  // and under the belly
  const auto low = [&](double z0, double z1, const List<YZ>& edge, const KeelOptions& more = {}, const Bones& on = "Loin") { line("Anal", on, z0, z1, edge, KeelOptions{.rays = 8, .chains = 1, .low = true}.with(more)); };
  if (dorsal == "mast") low(0.02, -0.24, {{0.38, 0.46}, {0.29, 0.23}, {0.285, 0.1}, {0.28, 0.03}}, {.rays = 12, .joints = 3, .scallop = 0.03, .ruffle = 0.012, .mid = {{0.12, 0.19}, {0.16, 0.12}, {0.21, 0.07}, {0.26, 0.02}}});
  else if (dorsal == "rim") low(0.03, -0.3, {{0.03, 0.05}, {0.12, 0.115}, {0.24, 0.145}, {0.36, 0.16}, {0.42, 0.1}}, {.rays = 16, .chains = 2, .scallop = 0.06}, {"Loin", "Tail1"});
  else if (dorsal == "spiny") low(-0.06, -0.25, {{0.03, 0.05}, {0.09, 0.115}, {0.17, 0.12}, {0.23, 0.06}}, {.rays = 9});
  else if (dorsal == "blades") low(-0.08, -0.13, {{0.155, 0.165}, {0.1, 0.06}, {0.08, 0.012}}, {.rays = 7, .thick = 0.008, .scallop = 0, .mid = {{0.05, 0.075}, {0.055, 0.03}, {0.06, 0.006}}});
  else if (tail == "fan") {
    const V3 a = h.low(-0.13 * L, -0.012), c = h.low(-0.19 * L, -0.012);
    const auto e = [&](double x, double y, double z) { return V3{x * F, a[1] + y * F, a[2] + z * F}; };
    out.push_back({.name = "Anal", .role = "belly", .on = "Loin", .pair = true, .lines = {{{0.012, a[1], a[2]}, {0.012, c[1], c[2]}}, {e(0.05, -0.1, -0.1), e(0.055, -0.1, -0.15), e(0.045, -0.055, -0.17)}}, .rays = 7, .ruffle = 0.006});
  } else if (build == "deep") low(-0.04, -0.25, {{0.06, 0.085}, {0.12, 0.062}, {0.22, 0.035}}, {.rays = 12});
  else low(-0.14, -0.215, {{0.05, 0.075}, {0.09, 0.075}, {0.115, 0.025}});
  // the paired ones: behind the gill, and under the belly
  const double veil = tail == "fan" ? 1.15 : 1;
  if (pec == "sickle") out.push_back(arm(h, "Pectoral", "Chest", {.z0 = g - 0.02, .r0 = 6, .z1 = g - 0.06, .r1 = -12}, {{0.05 * F, -0.045 * F, -0.27 * F}, {0.022 * F, -0.045 * F, -0.12 * F}, {0.01, -0.03, -0.04}}, {.rays = 8, .thick = 0.007, .scallop = 0, .mid = {{0.035 * F, 0.0, -0.13 * F}, {0.018 * F, -0.022 * F, -0.07 * F}, {0.006, -0.018, -0.025}}}));
  else {
    const bool fan = pec == "fan";
    const double w = fan ? 1.35 : 1, q = F * w * veil;
    out.push_back(arm(h, "Pectoral", build == "ball" ? "Puff" : "Chest", {.z0 = g - 0.015, .r0 = fan ? 0.0 : -8.0, .z1 = g - 0.05, .r1 = fan ? -26.0 : -34.0}, {{0.045 * q, 0.03 * q, -0.1 * q}, {0.066 * q, -0.012 * q, -0.142 * q}, {0.066 * q, -0.06 * q, -0.128 * q}, {0.045 * q, -0.082 * q, -0.082 * q}}, {.rays = 11, .scallop = 0.06}));
  }
  if (dorsal == "mast") out.push_back(arm(h, "Pelvic", "Body", {.z0 = 0.09 * L, .r0 = -80, .z1 = 0.045 * L, .r1 = -80}, {{0.03, -0.44 * F, -0.25 * F}}, {.role = "belly", .rays = 5, .joints = 4, .thick = 0.007, .scallop = 0, .mid = {{0.04, -0.15 * F, -0.05 * F}, {0.03, -0.13 * F, -0.09 * F}}}));
  else if (build != "ball" && build != "maw") {
    const double q = F * veil, z = build == "oval" || build == "disc" || build == "egg" || build == "deep" ? 0.05 : -0.03;
    out.push_back(arm(h, "Pelvic", "Body", {.z0 = z * L, .r0 = -66, .z1 = (z - 0.045) * L, .r1 = -70}, {{0.05 * q, -0.1 * q, -0.07 * q}, {0.055 * q, -0.1 * q, -0.115 * q}, {0.03 * q, -0.045 * q, -0.115 * q}}, {.role = "belly", .rays = 7}));
  }
  // the tail's
  const auto k = [&](const List<YZ>& e) { return mapped(e, [&](const YZ& p) { return YZ{p[0] * T, p[1] * T}; }); };
  const Bones last = "Tail3";
  if (tail == "fan") out.push_back(tailFin(h, {.on = last, .rays = 19, .joints = 3, .scallop = 0.05, .ruffle = 0.026, .folds = 3.5, .edge = k({{0.4, 0.23}, {0.44, 0.12}, {0.31, 0.0}, {0.47, -0.13}, {0.44, -0.3}, {0.26, -0.38}}), .mid = k({{0.15, 0.125}, {0.16, 0.06}, {0.14, 0}, {0.16, -0.075}, {0.14, -0.15}}), .double_ = 38}));
  else if (tail == "round") out.push_back(tailFin(h, {.on = last, .rays = 13, .joints = 2, .edge = k({{0.09, 0.115}, {0.16, 0.1}, {0.205, 0.045}, {0.21, 0}, {0.205, -0.045}, {0.16, -0.1}, {0.09, -0.115}})}));
  else if (tail == "streamers") out.push_back(tailFin(h, {.on = last, .rays = 13, .joints = 2, .scallop = 0.04, .edge = k({{0.31, 0.16}, {0.2, 0.085}, {0.17, 0.03}, {0.17, -0.03}, {0.2, -0.085}, {0.31, -0.16}})}));
  else if (tail == "forked") out.push_back(tailFin(h, {.on = last, .rays = 15, .joints = 2, .edge = k({{0.23, 0.185}, {0.19, 0.11}, {0.12, 0.025}, {0.12, -0.025}, {0.185, -0.105}, {0.215, -0.165}}), .mid = k({{0.09, 0.085}, {0.085, 0.045}, {0.07, 0.01}, {0.07, -0.01}, {0.085, -0.045}, {0.085, -0.08}})}));
  else if (tail == "crescent") out.push_back(tailFin(h, {.on = last, .rays = 13, .joints = 2, .thick = 0.009, .scallop = 0, .edge = k({{0.19, 0.27}, {0.125, 0.17}, {0.075, 0.075}, {0.062, 0}, {0.075, -0.075}, {0.125, -0.17}, {0.19, -0.27}}), .mid = k({{0.055, 0.12}, {0.05, 0.07}, {0.04, 0.02}, {0.04, 0}, {0.04, -0.02}, {0.05, -0.07}, {0.055, -0.12}})}));
  else out.push_back(tailFin(h, {.on = last, .rays = 13, .joints = 2, .edge = k({{0.17, 0.13}, {0.155, 0.06}, {0.145, 0}, {0.155, -0.06}, {0.17, -0.13}})}));
  if (t.options["face"] == "lure") {
    const V3 a = h.top(0.21 * L);
    const auto p = [&](double y, double z) { return V3{0, a[1] + y, a[2] + z}; };
    out.push_back({.name = "Lure", .role = "other", .on = "Head", .lines = {{p(-0.015, 0.004), p(-0.015, -0.004)}, {p(0.11, 0.035), p(0.11, 0.03)}, {p(0.17, 0.12), p(0.165, 0.12)}, {p(0.13, 0.215), p(0.128, 0.215)}, {p(0.05, 0.235), p(0.05, 0.234)}}, .rays = 3, .joints = 5});
  }
  return out;
}

// ---- movement ---------------------------------------------------------------------------------------------------------------------------------
/** Blown up, `k` of the way: a puffer is a ball of thorns; the others spread all they have and look as big as they can. */
void puff(APose& p, double k, bool ball) {
  if (ball) {
    const double s = 1 + 1.05 * k;
    p.scales.set("Puff", {s, s, s});
    // (its side fins hang on it and stay as big as they are; the little turn is there because a bone that only grows gets no track)
    p.turn("Puff", 0.4 * k);
    for (const char* n : {"LeftPectoral", "RightPectoral"}) p.scales.set(n, {1 / s, 1 / s, 1 / s}), p.turn(n, 0.4 * k);
    moveFins(p, "arm", {.flap = 14 * k});
  } else p.head({.up = 7 * k}).jaw(9 * k);
  fold(p, -1.2 * k);
}
bool isBall(const ClipContext& a) { return a.options["build"] == "ball"; }
/** A ball cannot bend as the others do: a puffer turns on the spot, with its fins. */
AnimalClip turning(std::string_view name, double way) {
  const AnimalClip& c = SWIMMER().at(name);
  return c.with({.fn = [first = c.fn, way](APose& p, double t, double u, const ClipContext& a) {
    first(p, t, u, a);
    if (!isBall(a)) return;
    bow(p, -24 * way);
    moveFins(p, "arm", {.flap = 16 * wave(u * 2), .twist = 20 * wave(u * 2 + 0.25)});
    moveFins(p, "tail", {.flap = 12 * way});
  }});
}

OwnClips clips() {
  static const List<Str> LURE{"Lure", "Lure2", "Lure3", "Lure4", "Lure5"}, REST{"Lure2", "Lure3", "Lure4", "Lure5"};
  static const Vec3 X(1, 0, 0);
  return {
    // no fish is dumb: it drums on its swim bladder, and all of it shivers
    {"Call", clip("Drum", "voice", 1.7, false, [](APose& p, double t, double u, const ClipContext& a) {
      double beat = 0;
      for (double at : {0.3, 0.52, 0.74, 1.12}) beat = max(beat, hold(t, at - 0.03, at, at + 0.05, at + 0.17));
      const double k = hold(t, 0, 0.22, 1.25, 1.65);
      p.up += 9 * k;
      fold(p, -0.9 * k);
      p.x += 0.005 * beat * wave(t * 14);
      p.roll += 5 * beat * wave(t * 9);
      p.jaw(13 * beat).head({.up = 5 * beat});
      p.spine({.arch = -7 * beat});
      undulate(p, u * 2, {.stride = a.gaits["swim"].stride, .much = 0.3 * k});
      moveFins(p, "arm", {.flap = 16 * beat});
      p.blink(0.3 * beat);
    }, {.marks = {{"call", 0.3}}})},
    {"PuffUp", clip("Puff itself up", "tricks", 1.9, false, [](APose& p, double t, double u, const ClipContext& a) {
      // gulp by gulp, each one shaking it
      const double k = keys(t, {{0.25, 0}, {0.45, 0.34}, {0.62, 0.28}, {0.85, 0.66}, {1.02, 0.6}, {1.28, 1.06}, {1.45, 0.96}, {1.6, 1}}), gulp = max(hold(t, 0.12, 0.24, 0.3, 0.44), hold(t, 0.52, 0.64, 0.7, 0.84), hold(t, 0.92, 1.04, 1.1, 1.26));
      puff(p, k, isBall(a));
      p.jaw(24 * gulp);
      p.head({.up = 9 * gulp});
      p.up += 8 * k;
      p.y += 0.03 * k;
      p.roll += 6 * wave(t * 2.4) * hold(t, 0.3, 0.5, 1.2, 1.8);
      undulate(p, t * 2, {.stride = a.gaits["swim"].stride, .much = 0.45 * (1 - ramp(u, 0.6, 0.95))});
      moveFins(p, "arm", {.flap = 18 * wave(t * 5) * (1 - ramp(u, 0.8, 1))});
      p.blink(0.5 * gulp);
    }, {.into = "Puffed", .marks = {{"big", 1.28}}})},
    {"Puffed", clip("Puffed up", "tricks", 4, true, [](APose& p, double t, double u, const ClipContext& a) {
      // too round to swim: it bobs, turns a little, and only the small fins whirr
      puff(p, 1 + 0.03 * wave(u * 2), isBall(a));
      p.up += 8 + 4 * wave(u + 0.2);
      p.y += 0.03 + 0.018 * wave(u);
      p.roll += 7 * wave(u);
      p.left += 9 * wave(u + 0.25);
      moveFins(p, "arm", {.flap = 20 * wave(t * 4), .twist = 14 * wave(t * 4 + 0.25)});
      moveFins(p, "back", {.wave = 12, .at = t * 3, .turns = 0.5});
      moveFins(p, "tail", {.flap = 14 * wave(t * 2)});
      p.look(12 * wave(u + 0.1));
      p.blink(blinks(t, 2.2));
    })},
    {"PuffDown", clip("Let the water out", "tricks", 1.8, false, [](APose& p, double t, double, const ClipContext& a) {
      // the way a balloon does: it goes backward, wobbling
      const double k = keys(t, {{0.15, 1}, {0.4, 0.74}, {0.8, 0.3}, {1.2, 0.04}, {1.4, 0}}), out = hold(t, 0.12, 0.24, 0.85, 1.2);
      puff(p, k, isBall(a));
      p.up += 8 * k;
      p.y += 0.03 * k;
      p.z -= 0.14 * hold(t, 0.15, 0.6, 0.8, 1.75);
      p.roll += 13 * out * wave(t * 2.6);
      p.jaw((17 + 5 * wave(t * 7)) * out);
      undulate(p, t * 2.2, {.stride = a.gaits["swim"].stride, .much = 0.7 * hold(t, 0.4, 0.8, 1.2, 1.78)});
      p.blink(0.5 * out);
    }, {.into = "Idle"})},
    {"School", clip("Turn with the school", "tricks", 4.4, true, [](APose& p, double t, double u, const ClipContext& a) {
      // all of them at once and for no reason: a flick, a glide, a flick
      const auto flick = [&](double at) { return hold(t, at - 0.12, at, at + 0.06, at + 0.4); };
      const double turn = keys(t, {{0, 0}, {0.5, 0}, {0.74, 34}, {1.7, 30}, {1.94, -26}, {2.9, -22}, {3.1, 8}, {3.5, 0}, {4.4, 0}}), f = flick(0.6) - flick(1.82) + 0.7 * flick(3);
      float_(p, u, 0.6);
      p.left += turn;
      p.roll -= 15 * f;
      bow(p, 62 * f);
      p.x += 0.1 * keys(t, {{0.6, 0}, {1.7, 1}, {2.9, -0.5}, {4, 0}});
      p.z += 0.06 * (hold(t, 0.6, 0.85, 1.2, 1.8) + hold(t, 1.85, 2.1, 2.4, 3) + 0.6 * hold(t, 3, 3.2, 3.5, 4.2));
      undulate(p, u * 11, {.stride = a.gaits["swimfast"].stride, .much = 0.35 + 0.65 * abs(f)});
      fold(p, 0.7 * abs(f));
      scull(p, u * rounds(a, 1.3), 0.5);
      breathe(p, u * 6);
      p.look(12 * sign(turn) * hold(abs(turn), 5, 15, 40, 41));
    }, {.speed = 0.55})},
    {"Beg", clip("Beg at the surface", "eat", 3.2, true, [](APose& p, double t, double u, const ClipContext& a) {
      // upright under the crumbs, its mouth going like a purse
      const double gulp = pow(max(0.0, wave(t * 1.875)), 2);
      p.up += 58 + 5 * wave(u * 2);
      p.y += 0.05 + 0.02 * wave(u * 6);
      p.left += 8 * wave(u);
      p.head({.up = 4 + 8 * gulp}).jaw(27 * gulp);
      undulate(p, u * 6, {.stride = a.gaits["swim"].stride, .much = 0.62, .from = 0.2});
      scull(p, u * rounds(a, 1.9), 1.2);
      p.look(0, 10);
      p.blink(blinks(t, 1.7));
    }, {.marks = {{"gulp", 0.13}}})},
    {"Ambush", clip("Lie in wait and snap", "fight", 4.2, false, [](APose& p, double t, double u, const ClipContext& a) {
      // dead still, the lamp (if it has one) swung out in front of its mouth and dancing; then the mouth is where the lamp was
      const double wait = hold(t, 0.1, 0.7, 2.35, 2.5), snap = hold(t, 2.42, 2.52, 2.56, 2.68), go = hold(t, 2.42, 2.56, 2.75, 3.9);
      float_(p, u, 0.5 * sin(PI * u));
      p.up += 5 * wait + 7 * snap;
      p.y -= 0.02 * wait;
      p.turn("Lure", 62 * wait + 20 * snap);
      ripple(p, REST, X, {.much = 11 * wait, .at = t * 1.7, .turns = 0.6, .grow = 2, .bend = -78 * wait});
      ripple(p, LURE, X, {.much = 9 * hold(t, 2.6, 2.75, 3, 4), .at = t * 2.2, .turns = 0.4, .grow = 2});
      p.jaw(7 * wait + 52 * snap + 9 * hold(t, 2.8, 3, 3.5, 4) * max(0.0, wave(t * 2.6)));
      p.head({.up = -4 * wait + 15 * snap}).look(0, 16 * wait);
      p.z += -0.05 * wait + 0.24 * go;
      fold(p, 0.7 * wait - 1 * snap);
      scull(p, t * 1.1, 0.35 * hold(t, 0, 0.3, 3.6, 4.1));
      undulate(p, t * 2, {.stride = a.gaits["swimfast"].stride, .much = 1.1 * hold(t, 2.4, 2.52, 2.7, 3.3)});
      p.blink(0.32 * wait + hold(t, 2.62, 2.72, 2.9, 3.1));
    }, {.marks = {{"bite", 2.6}}})},
    {"Nestle", clip("Nestle in", "rest", 4, true, [](APose& p, double t, double u, const ClipContext& a) {
      // into the arms of its anemone: shoulder, hip and belly, and round again
      p.roll += 24 * wave(u) + 5 * wave(u * 8);
      p.up += 7 * wave(u * 2 + 0.2);
      p.y -= 0.02 + 0.012 * wave(u * 2);
      p.x += 0.03 * wave(u);
      p.left += 10 * wave(u + 0.3);
      undulate(p, u * 9, {.stride = a.gaits["swim"].stride, .much = 0.6, .from = 0.05, .head = 0.75});
      scull(p, u * rounds(a, 2.2), 1.2);
      fold(p, -0.4);
      p.jaw(2 + 2 * wave(t));
      p.blink(0.45 + 0.3 * wave(u + 0.1));
    })},
    {"Spin", clip("Roll right round", "tricks", 1.7, false, [](APose& p, double t, double, const ClipContext& a) {
      const double go = keys(t, {{0.2, 0}, {0.32, -0.03}, {1.1, 1.03}, {1.3, 1}}), k = hold(t, 0.1, 0.35, 0.9, 1.35);
      p.roll += 360 * go;
      p.z += 0.2 * hold(t, 0.2, 0.7, 0.9, 1.65);
      p.y += 0.05 * k * wave((t - 0.25) / 0.9);
      undulate(p, t * 2.8, {.stride = a.gaits["swimfast"].stride, .much = 0.9 * hold(t, 0, 0.3, 1, 1.6)});
      bow(p, 14 * k);
      moveFins(p, "arm", {.flap = 30 * k, .twist = 30 * k}, 'L');
      moveFins(p, "arm", {.flap = -8 * k, .twist = -20 * k}, 'R');
      p.jaw(6 * k);
    })},
    {"TurnLeft", turning("TurnLeft", 1)},
    {"TurnRight", turning("TurnRight", -1)},
  };
}

// ---- what it wears ----------------------------------------------------------------------------------------------------------------------------
void topHat(Kit& k) {
  const Anchor& a = k.need("hat");
  const double r = a.r * 0.74, h = r * 1.75;
  const Skin s = k.on(a.bone);
  const Mat4 m = k.stand("hat", {.up = -r * 0.16, .left = r * 0.12}).multiply(Mat4().makeRotationZ(-0.16));
  lathe(k.sink("felt"), turned({{0, h * 0.97}, {r * 0.9, h}, {r * 1.06, h * 0.985}, {r * 1.05, h * 0.9}, {r * 0.92, h * 0.5}, {r * 0.88, r * 0.16}, {r * 0.95, r * 0.03}, {r * 1.3, 0}, {r * 1.6, r * 0.09}, {r * 1.63, r * 0.14}, {r * 1.56, r * 0.17}, {r * 1.3, r * 0.08}, {r * 0.95, r * 0.1}}), m, s,
    {.cols = k.n(28), .warp = [r](Vec3& p) { if (hypot(p.x, p.z) > r) p.y += max(0.0, (abs(p.x) / r - 0.8) * r * 0.34); }});
  lathe(k.sink("band"), {{r * 0.885, r * 0.06}, {r * 0.965, r * 0.08}, {r * 0.975, r * 0.5}, {r * 0.9, r * 0.54}}, m, s, {.cols = k.n(28)});
  hoop(k, "metal", m, r * 0.955, r * 0.1, r * 0.03, s);
  const Mat4 t = m.clone().multiply(Mat4().makeRotationY(0.75)).multiply(Mat4().makeTranslation(0, r * 0.62, r * 0.985)).multiply(Mat4().makeRotationZ(0.3));
  box(k.sink("ticket"), t, {r * 0.52, r * 0.74, r * 0.05}, s);
  box(k.sink("band"), t.clone().multiply(Mat4().makeTranslation(0, r * 0.12, r * 0.02)), {r * 0.34, r * 0.07, r * 0.05}, s);
}

void crown(Kit& k) {
  const Anchor& a = k.need("hat");
  const double r = a.r * 0.82;
  const Skin s = k.on(a.bone);
  const Mat4 m = k.stand("hat", {.up = -r * 0.2});
  const int n = 5, cols = n * 8;
  const auto top = [=](double q) { const double f = abs(mod((q / TAU) * n, 1) - 0.5) * 2; return r * (0.62 + 0.62 * pow(f, 1.6)); };
  const auto flare = [=](double y) { return 1 + 0.16 * (y / r); };
  // a band whose upper edge runs up into the points, inside and outside
  for (const List<V2>& side : {List<V2>{{1, 0}, {1.05, 0.02}, {1.05, 0.5}, {1, 1}}, List<V2>{{0.96, 1}, {0.95, 0.5}, {0.95, 0}}}) lathe(k.sink("gold"), side, m, s, {.cols = cols, .warp = [=](Vec3& p, double q) { const double y = p.y * top(q), f = flare(y) * r; p.set(p.x * f, y, p.z * f); }});
  hoop(k, "gold", m, r * 1.05, r * 0.06, r * 0.085, s);
  hoop(k, "gold", m, r * 1.1, r * 0.4, r * 0.045, s);
  lathe(k.sink("cushion"), {{r * 0.93, r * 0.06}, {r * 0.99, r * 0.4}, {r * 0.82, r * 0.74}, {r * 0.4, r * 0.9}, {0, r * 0.84}}, m, s, {.cols = k.n(20), .warp = [](Vec3& p, double q) { p.y *= 1 + 0.05 * cos(q * 6); }});
  k.bead("gold", at3(m, 0, r * 0.88, 0), r * 0.1, s);
  for (int i = 0; i < n; i++) {
    const double q = (double(i) / n) * TAU, y = top(q), f = flare(y) * r, e = q + TAU / n / 2;
    k.bead("pearl", at3(m, cos(q) * f, y + r * 0.08, sin(q) * f), r * 0.125, s, {.rows = 6, .cols = 10});
    k.bead("gem", at3(m, cos(e) * r * 1.1, r * 0.24, sin(e) * r * 1.1), r * 0.1, s, {.rows = 6, .cols = 8});
  }
}

/** One wing of a bow tie, gathered at the knot and wide at its end. */
void wing(Kit& k, const Vec3& c, const Vec3& n, const Vec3& y, double g, double r, const Skin& skin) {
  const auto at = [&](double v) { return Vec3(c.clone().add(Vec3(g * r * v, 0, 0)).addScaledVector(n, r * (0.12 + 0.12 * sin(v * 3)))); };
  const Vec3 root = at(0.05), end = at(1);
  for (const auto& [f, h] : {V2{1, 0.0}, V2{0.72, 0.09}}) k.lock(root.clone().addScaledVector(n, r * h), end.clone().sub(root), {.len = r * f, .wide = r * 0.46 * f, .thick = 0.16, .flat = y, .skin = skin, .points = 8, .sink = "silk", .belly = 0.86});
}
void bowtie(Kit& k) {
  const Anchor& a = k.need("neck");
  const double t = a.r * 0.06;
  const auto out = k.strap("collar", a.at, a.ahead, {.wide = a.r * 0.17, .thick = t, .skin = k.trunkAt});
  const double count = double(out.size());
  const RingPoint& low = out[size_t(round(count / 2))];
  const Skin skin = k.trunkAt(low.p);
  const Vec3 n = low.n.clone().multiplyScalar(0.3).add(a.ahead).normalize();
  // the collar's two points, turned down over it
  for (int g : {1, -1}) {
    const RingPoint &e = out[size_t(round(count * (0.5 - g * 0.06)))], &f = out[size_t(round(count * (0.5 - g * 0.17)))];
    const Vec3 tip = low.p.clone().addScaledVector(a.ahead, -a.r * 0.36).add(Vec3(g * a.r * 0.2, -a.r * 0.06, 0));
    k.cord("collar", {f.p.clone().addScaledVector(a.ahead, a.r * 0.08), e.p.clone().addScaledVector(e.n, t * 0.5), tip}, Girth(t * 0.5, a.r * 0.12), k.trunkAt, {.up = e.n});
  }
  const double r = a.r * 0.78;
  const Vec3 c = low.p.clone().addScaledVector(low.n, a.r * 0.14).addScaledVector(a.ahead, a.r * 0.13), y = Vec3().crossVectors(n, Vec3(1, 0, 0)).normalize();
  for (int g : {1, -1}) wing(k, c, n, y, g, r, skin);
  k.bead("silk", c.clone().addScaledVector(n, r * 0.16), {r * 0.17, r * 0.17, r * 0.15}, skin);
  for (double v : {0.3, 0.62}) k.bead("button", c.clone().addScaledVector(low.n, r * 0.02).addScaledVector(a.ahead, -r * (0.2 + v)), r * 0.06, skin, {.rows = 5, .cols = 8});
}

void scuba(Kit& k) {
  const Anchor& g = k.need("girth");
  const double z = g.at.z + g.r * 0.12, wide = flank(k, z, 20).p.x, R = min(g.r * 0.25, wide * 0.5), l = g.r * 1.0, t = g.r * 0.05;
  const Vec3 above = flank(k, z, 90).p, below = flank(k, z, -90).p;
  const auto out = k.strap("strap", above.clone().add(below).multiplyScalar(0.5), {0, 0, 1}, {.wide = g.r * 0.24, .thick = t, .skin = k.trunkAt});
  const RingPoint& b = out[size_t(round(double(out.size()) * 0.4))];
  buckle(k, "metal", b, g.r * 0.25, Vec3(0, 1, 0).addScaledVector(b.n, -b.n.y), k.trunkAt(b.p));
  List<Vec3> valves;
  for (int s : {1, -1}) {
    const double round = s > 0 ? 34 : 146;
    const Place at = flank(k, z, round);
    const Vec3 fore = flank(k, z + l * 0.4, round).p, aft = flank(k, z - l * 0.4, round).p, ahead = fore.clone().sub(aft);
    const Mat4 m = stud(at, ahead, {.up = R * 0.92}).multiply(Mat4().makeRotationX(PI / 2));
    const Skin& skin = at.skin;
    lathe(k.sink("tank"), {{0, -l * 0.56}, {R * 0.5, -l * 0.54}, {R * 0.88, -l * 0.48}, {R, -l * 0.38}, {R, l * 0.36}, {R * 0.86, l * 0.47}, {R * 0.42, l * 0.54}, {R * 0.3, l * 0.56}}, m, skin, {.cols = k.n(18)});
    for (double y : {-0.24, 0.24}) hoop(k, "metal", m, R * 1.03, l * y, R * 0.1, skin);
    lathe(k.sink("metal"), {{R * 0.3, l * 0.55}, {R * 0.34, l * 0.6}, {R * 0.34, l * 0.7}, {0, l * 0.71}}, m, skin, {.cols = 12});
    k.cord("metal", {at3(m, -R * 0.55, l * 0.65, 0), at3(m, 0, l * 0.65, 0), at3(m, R * 0.55, l * 0.65, 0)}, R * 0.11, skin, {.cols = 6});
    for (int x : {-1, 1}) k.bead("strap", at3(m, x * R * 0.58, l * 0.65, 0), R * 0.2, skin, {.rows = 5, .cols = 8});
    // a foot that holds it to the strap
    box(k.sink("strap"), stud(at, ahead, {.up = R * 0.2}), {R * 1.1, R * 0.7, g.r * 0.26}, skin);
    valves.push_back(at3(m, 0, l * 0.7, 0));
  }
  // the hose from the left one over the cheek to the mouth
  const V3& tip = shapeOf(k.traits).mouth.tip;
  const Mat4 m = stud(Vec3(0, tip[1], tip[2] + R * 0.3), Vec3(0, 0, 1), {0, 1, 0});
  const Vec3 end = at3(m, R * 0.9, R * 0.1, 0);
  const Skin head = k.on("Head");
  const double from = k.j("Head")[2];
  Pts hose{valves[0], valves[0].clone().add(Vec3(0, 0, R * 0.7))};
  for (double f : {0.2, 0.42, 0.64, 0.84}) hose.push_back(lay(k, valves[0].clone().lerp(end, f).add(Vec3(0.08, -0.03 * sin(f * 3), 0)), R * 0.3).p);
  hose.push_back(end);
  k.cord("hose", hose, R * 0.17, [&](const Vec3& p) { return p.z > from + 0.02 ? head : k.trunkAt(p); }, {.cols = 7});
  lathe(k.sink("strap"), {{0, -R * 0.55}, {R * 0.4, -R * 0.5}, {R * 0.45, 0}, {R * 0.85, R * 0.04}, {R * 0.9, R * 0.4}, {R * 0.74, R * 0.52}, {0, R * 0.54}}, m, head, {.cols = 20});
  hoop(k, "metal", m, R * 0.8, R * 0.5, R * 0.09, head);
  k.bead("metal", at3(m, 0, R * 0.55, 0), {R * 0.4, R * 0.4, R * 0.12}, head, {.rows = 6});
  k.cord("metal", {end, at3(m, R * 0.6, R * 0.15, 0)}, R * 0.24, head, {.cols = 8});
}

List<WearDef> wardrobe() {
  return {
    {.id = "fish-tophat", .label = "Top hat", .about = "A small tall hat with a curled brim, a silk band and a ticket in it.", .slot = "head",
     .channels = {{"felt", {"felt", "#2b2a33"}}, {"band", {"cloth", "#a8323a"}}, {"ticket", {"cloth", "#efe3c2"}}, {"metal", {"metal", "#d3b05a"}}}, .build = topHat},
    {.id = "fish-crown", .label = "Crown", .about = "Five points, five pearls and a red cushion, for whoever rules the pond.", .slot = "head",
     .channels = {{"gold", {"metal", "#e0b13c"}}, {"cushion", {"cloth", "#a62c3b"}}, {"pearl", {"plastic", "#f5efe2"}}, {"gem", {"glass", "#3fae8f", 0.85}}}, .build = crown},
    {.id = "fish-bowtie", .label = "Bow tie", .about = "Silk with a clean collar, for evenings in the good aquarium.", .slot = "neck",
     .channels = {{"collar", {"cloth", "#f4f0e6"}}, {"silk", {"cloth", "#2f5fa0"}}, {"button", {"plastic", "#2b2a33"}}}, .build = bowtie},
    {.id = "fish-scuba", .label = "Tanks of air", .about = "Two small tanks and a hose, for a fish that goes for a walk. Nobody has told it.", .slot = "back",
     .channels = {{"tank", {"plastic", "#d9b32f"}}, {"strap", {"rubber", "#2b2f36"}}, {"metal", {"metal", "#b4babd"}}, {"hose", {"rubber", "#22262b"}}}, .build = scuba},
  };
}

// ---- the animal -------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const Shape& s = shapeOf(t);
  Skel sk = swimmer(s.joints);
  if (t.options["build"] == "ball") sk.bone("Puff", "Body", {0, -0.01, 0.04 * t.body["long"]});
  for (const Fin& f : s.fins) addFin(sk, f);
  return sk;
}

void flesh(Kit& k) {
  const Shape& s = shapeOf(k.traits);
  const Hull& h = s.h;
  const Build& b = s.b;
  const Mouth& m = s.mouth;
  Flesh& f = k.flesh;
  const Str &build = k.traits.options["build"], &face = k.traits.options["face"];
  const double W = b.mouth.lip[0] * k.b("mouth") * k.b("wide"), T = b.mouth.lip[1] * (0.7 + 0.3 * k.b("mouth")), L = k.b("long");
  f.cell = 0.0112;
  f.tube({.part = "trunk", .bones = along(k), .keys = h.keys(14), .k = 0.03});
  if (build == "ball") f.ball({.part = "belly", .bone = "Puff", .at = {0, -0.012, 0.04 * L}, .r = {h.at(0.04).w * 1.015, h.at(0.04).up * 1.03, 0.19 * L}, .k = 0.05});
  // the lips
  const double ty = m.tip[1], tz = m.tip[2], slope = (m.tip[1] - m.corner[1]) / (m.tip[2] - m.corner[2]);
  const bool hook = face == "hook";
  const double chin = (hook ? 0.012 : b.mouth.chin) * L, bent = build == "maw" ? 0.85 : 0.95;
  if (face != "beak") for (int g : {1, -1}) f.tube({.part = "lip", .bones = {g > 0 ? "Head" : "Jaw"}, .keys = mapped(List<double>{-1, -0.6, 0, 0.6, 1}, [&](double x) {
    const double z = tz - 0.004 + (g < 0 ? chin * (1 - 0.6 * x * x) : 0) - x * x * W * bent;
    return TubeKey{{x * W, m.tip[1] + slope * (z - tz) + g * T * (g > 0 ? 1.05 : 0.95), z}, T * (1 - 0.3 * x * x) * (g > 0 ? 1 : 0.95)};
  }), .k = 0.01});
  if (chin) f.ball({.part = "trunk", .bone = "Jaw", .at = {0, ty - T * 2.2, tz - W * 0.5 + chin * 0.5}, .r = {W * 1.05, T * 2.2, W * 0.75}, .k = 0.03});
  // (a salmon's: the tip of the jaw bent up into the snout, and the snout down over it)
  if (hook) {
    f.tube({.part = "lip", .bones = {"Jaw"}, .keys = {{{0, ty - T * 1.6, tz - 0.03}, 0.015}, {{0, ty - T * 0.9, tz + 0.012}, 0.015}, {{0, ty + T * 1.1, tz + 0.026}, 0.0095}, {{0, ty + T * 2.4, tz + 0.02}, 0.006}}, .k = 0.014});
    f.tube({.part = "lip", .bones = {"Head"}, .keys = {{{0, ty + T * 2.6, tz - 0.06}, 0.02}, {{0, ty + T * 1.6, tz - 0.014}, 0.016}, {{0, ty + T * 0.7, tz + 0.002}, 0.01}}, .k = 0.02});
  }
  f.mouth({.corner = m.corner, .tip = m.tip, .open = m.open, .gap = 0.006});
  f.both([&] {
    // the gill's cover: a plate with a sharp edge behind, and the cheek ahead of it
    f.crease(s.gill, 0.011, 0.01, "trunk");
    f.crease(mapped(s.gill, [](const V3& q) { return V3{q[0], q[1], q[2] + 0.024}; }), 0.02, -0.006, "trunk");
    f.crease(filled(5, [&](int i) { const V3& q = s.gill[i + 1]; return V3{q[0], q[1], q[2] + 0.075 + 0.01 * abs(i - 2)}; }), 0.008, 0.004, "trunk");
    // the brow, the socket
    const auto [ex, ey, ez] = s.eye;
    const double r = s.er;
    f.ball({.part = "trunk", .at = {ex * 0.93, ey, ez}, .r = {r * 0.95, r * 1.25, r * 1.3}, .k = 0.02});
    f.dig({.cut = "socket", .at = {ex + r * 0.25, ey, ez + r * 0.05}, .r = r * 1.02, .k = 0.006});
    if (b.eye.lid > 20) f.tube({.part = "trunk", .bones = {"Head"}, .keys = {{{ex + r * 0.1, ey + r * 0.65, ez + r * 1.25}, r * 0.24}, {{ex + r * 0.55, ey + r * 1.0, ez + r * 0.3}, r * 0.34}, {{ex + r * 0.3, ey + r * 1.15, ez - r * 0.9}, r * 0.22}}, .k = 0.012});
    f.dig({.cut = "nostril", .at = s.nostril, .r = 0.0062, .k = 0.004});
  });
  if (build == "spindle") f.both([&] { f.crease({h.on(-0.33 * L, 0), h.on(-0.385 * L, 0, 0.004), h.on(-0.43 * L, 0)}, 0.012, -0.012); });
  if (build == "maw") for (int i = 0; i < 26; i++) {
    // warts
    const double z = lerp(0.24, -0.22, mod(i * 0.618, 1)) * L, a = -60 + (i * 47) % 150, r = 0.009 + 0.011 * mod(i * 0.37, 1);
    const V3 p = h.on(z, a);
    f.both([&] { f.ball({.part = "trunk", .at = p, .r = r, .k = 0.012}); });
  }
  f.finer('z', s.eye[2] - 0.04, h.nose() + 0.03, 1.5);
}

// ---- paint ------------------------------------------------------------------------------------------------------------------------------------
/** Three white bands with inked edges, the middle one with a bulge forward. */
void bands(Spot& p, const Rec<RGB>& c, double L) {
  const double z = p.z / L, y = p.y;
  for (const auto& [m, w] : {V2{0.155 + 0.5 * y * y - 0.02 * cos(y * 20), 0.034}, V2{-0.055 + 0.055 * exp(-pow(y / 0.07, 2)) - 0.3 * y * y, 0.036 + 0.01 * exp(-pow(y / 0.06, 2))}, V2{-0.3, 0.024}}) {
    const double d = abs(z - m) - w;
    p.mix(c["dark"], 1 - edge(d, 0.0135, 0.004)).mix(c["mark"], 1 - edge(d, 0, 0.004));
  }
}
/** The dark bars of an angelfish: through the eye, over the middle, over the back of it and the root of the tail. */
double bars(double z, double y) {
  double most = -INF;
  for (const auto& [m, w] : {V2{0.2 + 0.04 * y, 0.013}, V2{0.055 - 0.1 * y * sign(y), 0.02}, V2{-0.105 - 0.1 * y * sign(y), 0.032}, V2{-0.262, 0.014}}) most = max(most, 1 - edge(abs(z - m), w + 0.004 * sin(y * 40), 0.008));
  return most;
}
/** And those of a discus. */
double faint(double z) {
  double most = -INF;
  for (double m : {0.205, 0.09, 0.0, -0.09, -0.18, -0.285}) most = max(most, 1 - edge(abs(z - m), 0.014, 0.02));
  return most;
}

void finPaint(Spot& p, const FinSpot& q, const Rec<RGB>& c, const Traits& t) {
  const Str& pat = t.pattern;
  const double L = t.body["long"];
  const bool tail = q.name == "TailFin", dorsal = q.name == "Dorsal", anal = q.name == "Anal";
  const auto rim = [&](double w) { return edge(q.v + 0.02 * sin(q.f * 40), 1 - w, 0.05); };
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"], &fin = c["fin"], &mark = c["mark"];
  p.set(coat).mix(fin, edge(q.v, 0.16 + 0.1 * noise(p.x, p.y, p.z, 0.05, t.seed), 0.16));
  if (pat == "golden") {
    p.mix(light, 0.75 * edge(q.v, 0.6, 0.35));
    rayed(p, q, dark, 0.6);
  } else if (pat == "koi") {
    p.set(light).mix(fin, edge(q.v, 0.3, 0.3)).mix(coat, 0.9 * (1 - edge(q.v, 0.35, 0.25)) * (dorsal || tail ? 1 : 0)).mix(dark, 0.85 * edge(noise(p.x, p.y, p.z, 0.05, t.seed), 0.66, 0.05) * (1 - edge(q.v, 0.6, 0.2)));
    rayed(p, q, dark, 0.35);
  } else if (pat == "bands") {
    rayed(p, q, dark, 0.22);
    if (dorsal || anal) bands(p, c, L);
    p.mix(dark, rim(0.2)).mix(mark, 0.8 * edge(q.v, 0.955, 0.02) * (tail ? 1 : 0));
  } else if (pat == "bars") {
    p.mix(light, 0.3 * edge(q.v, 0.5, 0.4));
    if (q.name != "Pectoral" && !tail) p.mix(dark, 0.95 * bars((p.z + (q.name == "Pelvic" ? 0 : 0.42 * q.v * q.v)) / L, 0.1));
    if (tail) p.mix(dark, 0.7 * stripes(p, p.z, 0.05, 0.35, 0.3, 2));
    rayed(p, q, dark, 0.5);
  } else if (pat == "trout") {
    rayed(p, q, dark, 0.5);
    if (tail || dorsal || q.name == "Adipose") p.mix(dark, 0.95 * spots(p, 0.036, 0.26, t.seed));
    else p.mix(mark, 0.45 * (1 - edge(q.v, 0.8, 0.1))).mix(light, 0.9 * (1 - edge(q.f, 0.08, 0.05)));
  } else if (pat == "twotone") {
    p.set(fin);
    if (q.name == "Sickle" || anal) p.mix(mark, 0.95 * edge(q.v, 0.35, 0.3));
    rayed(p, q, dark, 0.4);
  } else if (pat == "belly") {
    p.set(fin);
    if (q.name == "Pectoral" || q.name == "Pelvic" || anal) p.mix(mark, 0.92 * (1 - edge(q.v, 0.75, 0.15)));
    if (tail) p.mix(light, 0.5 * (1 - edge(abs(q.v - 0.55), 0.18, 0.08)));
    rayed(p, q, dark, 0.55);
    p.mix(dark, 0.85 * rim(0.2));
  } else if (pat == "blotched") {
    p.set(fin).mix(mark, 0.5 * edge(q.v, 0.5, 0.3));
    rayed(p, q, dark, 0.55);
    p.mix(dark, tail ? 0.6 * rim(0.22) : 0);
  } else if (pat == "mottled") {
    rayed(p, q, light, 0.6);
    p.mix(dark, 0.6 * rim(0.25));
  } else if (pat == "rivulets") {
    rayed(p, q, dark, 0.45);
    if (dorsal || anal) p.mix(dark, 0.6 * (1 - edge(q.v, 0.32, 0.1))).mix(mark, 0.95 * (1 - edge(abs(q.v - 0.62), 0.09, 0.05)));
    p.mix(mark, tail ? 0.8 * (1 - edge(abs(sin(q.v * 16)), 0.4, 0.2)) : 0).mix(dark, 0.7 * rim(0.12));
  }
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  if (const auto q = finOf(p)) return finPaint(p, *q, c, t);
  const Shape& s = shapeOf(t);
  const Hull& h = s.h;
  const double L = t.body["long"], gill = s.b.gill;
  const Str& pat = t.pattern;
  const Outline mid = h.at(clamp(p.z, h.end(), h.nose()));
  const double hi = (p.y - mid.y) / (p.y > mid.y ? mid.up : mid.down);
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"], &mark = c["mark"];
  // (what is dug out is painted by where it is, or its edge is as jagged as the triangles)
  p.cut = {};
  const auto under = [&](double at, double soft = 0.1) { return 1 - edge(hi, at, soft); };
  const auto over = [&](double at, double soft = 0.1) { return edge(hi, at, soft); };
  const double wild = (noise(p.x, p.y, p.z, 0.07, t.seed) - 0.5) * 0.3;
  p.set(coat);
  if (pat == "golden") p.mix(dark, 0.6 * over(0.62 + wild)).mix(light, 0.85 * under(-0.38 + wild, 0.14)).mix(light, 0.35 * under(0.0 + wild, 0.12));
  else if (pat == "koi") {
    // red over the back in big plates, and ink spilt on it
    p.set(light).mix(coat, patches(p, 0.17, 0.62, t.seed + 2) * over(-0.35 + wild)).mix(dark, patches(p, 0.085, 0.24, t.seed + 5) * over(0.0 + wild) * (1 - edge(p.z / L, 0.17, 0.03)));
    if (p.z > 0.3 * L) p.mix(light, 0.9 * edge(p.z / L, 0.36 + wild * 0.2, 0.02));
  } else if (pat == "bands") {
    p.mix(light, 0.55 * under(-0.45 + wild, 0.12)).mix(dark, 0.12 * over(0.7));
    bands(p, c, L);
  } else if (pat == "bars") {
    p.mix(light, under(-0.2 + wild, 0.3) * 0.7).mix(mark, 0.85 * over(0.5 + wild * 0.6, 0.2) * edge(p.z, 0.04, 0.1));
    p.mix(dark, bars(p.z / L, p.y));
  } else if (pat == "trout") {
    p.mix(light, under(-0.42 + wild * 0.5, 0.12)).mix(dark, 0.72 * over(0.42 + wild * 0.6, 0.12)).mix(mark, 0.82 * (1 - edge(abs(hi - 0.03 + wild * 0.5), 0.2, 0.08)));
    p.mix(dark, 0.95 * spots(p, 0.042, 0.24, t.seed) * over(-0.12, 0.05));
  } else if (pat == "hood") {
    p.mix(dark, 0.6 * over(0.5 + wild)).mix(light, 0.6 * under(-0.62 + wild)).mix(dark, 0.75 * spots(p, 0.05, 0.2, t.seed) * over(0.1, 0.05));
    const double g = gill * L - 0.03 * (1 - hi * hi);
    p.mix(mark, edge(p.z + 0.04 * wild, g, 0.012)).mix(light, 0.75 * edge(p.z, g + 0.02, 0.02) * under(-0.35 + 0.4 * wild));
  } else if (pat == "twotone") {
    const double line = 0.3 + 0.12 * sin((p.z / L) * 7) + wild * 0.3;
    p.mix(light, under(-0.15, 0.3)).mix(dark, over(line, 0.07)).mix({0.45, 0.6, 0.72}, 0.6 * over(line - 0.14, 0.05) * under(line, 0.05));
    p.mix(dark, 0.2 * stripes(p, p.z, 0.036, 0.22, 0.2, t.seed) * under(line - 0.16, 0.05) * over(-0.75, 0.2));
  } else if (pat == "belly") p.mix(light, 0.4 * spots(p, 0.026, 0.3, t.seed)).mix(dark, 0.75 * over(0.4 + wild)).mix(mark, under(-0.22 + wild * 0.8 + 0.5 * smoothstep(0.05, 0.3, p.z), 0.12));
  else if (pat == "blotched") {
    const double line = -0.1 + wild * 0.4;
    p.mix(mark, 0.5 * under(0.25 + wild)).mix(dark, 0.85 * spots(p, 0.095, 0.33, t.seed) * over(line, 0.05)).mix(dark, 0.35 * over(0.75 + wild)).mix(light, under(line, 0.05));
    p.mix(dark, 0.5 * spots(p, 0.04, 0.2, t.seed + 4) * over(line, 0.05));
  } else if (pat == "mottled") p.mix(light, 0.55 * patches(p, 0.09, 0.32, t.seed)).mix(dark, 0.7 * patches(p, 0.07, 0.36, t.seed + 3)).mix(dark, 0.5 * over(0.5 + wild)).mix(mark, 0.7 * spots(p, 0.075, 0.13, t.seed));
  else if (pat == "rivulets") {
    p.mix(light, 0.6 * under(-0.2 + wild)).mix(dark, 0.5 * faint(p.z / L));
    const double v = p.y + 0.028 * sin(p.z * 26) + 0.02 * sin(p.z * 57 + p.y * 24) + 0.3 * p.z * p.z * sign(p.y) * 2, w = abs(mod(mod(v / 0.038, 1) + 1, 1) - 0.5) * 2;
    p.mix(mark, (1 - edge(w, 0.36 + 0.5 * wild, 0.16)) * (0.55 + 0.45 * edge(abs(hi), 0.12, 0.2)));
  }
  // the scales, the line along its side
  const Str& skin = t.options["skin"];
  const bool face = p.z > gill * L + 0.01 - 0.5 * max(0.0, abs(hi) - 0.55) * 0.12;
  const double tone = p.c[0] * 0.3 + p.c[1] * 0.6 + p.c[2] * 0.1;
  if (skin != "bare" && !face && p.part != "lip") {
    const ScaleSpot e = scales(p, skin == "fine" ? 0.026 : 0.042);
    const double m = skin == "fine" ? 0.5 : 1;
    p.tone(1 - 0.38 * m * e.line * (tone > 0.75 ? 0.55 : 1)).tone(1 - 0.12 * m * e.shade).mix({1, 0.98, 0.9}, 0.26 * m * e.lit * (0.5 + 0.5 * e.id));
  }
  if ((skin != "bare" || pat == "twotone") && !face) p.tone(1 - 0.4 * lateral(p, [&](double z) { const Outline a = h.at(z); return a.y + a.up * 0.16 + 0.1 * max(0.0, z) * a.up * 3; }, 0.0035));
  // the gill's edge, as a pen would have it
  const double gl = abs(p.z - s.gill[3][2] - 0.04 * L) < 0.09 * L ? p.from(s.gill, true) : 1;
  p.tone(1 - 0.72 * (1 - edge(gl, 0.0055, 0.004)));
  if (p.part == "lip") p.set(c["lip"]);
  const V3& n = s.nostril;
  p.mix(c["mouth"], inMouth(p, s.mouth)).tone(1 - 0.85 * max(p.near(n, 0.011, 0.3), p.near({-n[0], n[1], n[2]}, 0.011, 0.3)));
}

// ---- what is not the skin ---------------------------------------------------------------------------------------------------------------------
/** The line of the lips from the middle to the left corner: above (`g` 1) or below, `out` ahead of them. */
Pts lipLine(const Shape& s, double W, double g, double out, const List<double>& at, double bent, double high) {
  const Mouth& m = s.mouth;
  const double ty = m.tip[1], tz = m.tip[2], slope = (m.tip[1] - m.corner[1]) / (m.tip[2] - m.corner[2]), T = s.b.mouth.lip[1];
  return mapped(at, [&](double x) { const double z = tz + out - x * x * W * bent; return Vec3(x * W, ty + slope * (z - tz) + g * T * high, z); });
}
/** The lamp of an anglerfish on its rod, and its needles of teeth. */
void lure(Kit& k, const Shape& s, double W) {
  struct Row { int g; const char* bone; int n; };
  for (const auto& [g, bone, n] : {Row{-1, "Jaw", 7}, Row{1, "Head", 6}}) {
    const Curve at = curve(lipLine(s, W, g, g < 0 ? 0.026 : 0.0, {0.08, 0.62, 1.02}, 0.85, 0.6));
    for (int sd : {1, -1}) for (int i = 0; i < n; i++) {
      const double f = (i + 0.35) / n, l = (0.074 + 0.036 * sin(i * 2.4 + g)) * (1 - 0.5 * f);
      Vec3 q = at(f);
      q.x *= sd;
      k.spike("tooth", {{q.x, q.y + g * 0.014, q.z}, {q.x * 1.06, q.y - g * l * 0.5, q.z + 0.012}, {q.x * 1.02, q.y - g * l, q.z + 0.002}}, 0.0088 * (1 - 0.35 * f), k.on(bone), {.cols = 6, .steps = 5});
    }
  }
  const List<Str> bones{"Lure", "Lure2", "Lure3", "Lure4", "Lure5"};
  const V3 end = skelOf(k).fin("Lure")->lines[4][0];
  k.spike("rod", listOf<Vec3>(mapped(bones, [&](const Str& b) { return Vec3(k.j(b)); }), Vec3(end)), 0.0105, k.chain(listOf<Str>("Head", bones)), {.tip = 0.5, .cols = 8, .steps = 18});
  const Skin last = k.on("Lure5");
  k.bead("glow", {end[0], end[1] - 0.016, end[2] + 0.004}, {0.033, 0.039, 0.033}, last);
  for (int i = 0; i < 5; i++) {
    const double a = (i / 5.0) * TAU;
    const auto at = [&](double r, double down) { return Pt(end[0] + r * cos(a), end[1] - down, end[2] + r * sin(a)); };
    k.spike("rod", {at(0.006, 0.05), at(0.012, 0.075), at(0.03, 0.098)}, 0.0045, last, {.cols = 5, .steps = 4});
  }
}

void parts(Kit& k) {
  const Shape& s = shapeOf(k.traits);
  const Hull& h = s.h;
  const Build& b = s.b;
  const Mouth& m = s.mouth;
  const Str &build = k.traits.options["build"], &face = k.traits.options["face"];
  const double L = k.b("long");
  const Skin head = k.on("Head");
  k.eye({.at = s.eye, .r = s.er, .dir = build == "maw" ? V3{0.75, 0.5, 0.75} : V3{1, 0.06, 0.34}, .iris = face == "lure" ? 0.5 : 0.78, .pupil = face == "lure" ? 0.3 : 0.62, .lid = b.eye.lid, .slant = b.eye.slant, .rim = 0.16});
  for (const Fin& f : s.fins) if (f.name != "Lure") drawFin(k, f.name);
  const double W = b.mouth.lip[0] * k.b("mouth") * k.b("wide"), ty = m.tip[1], tz = m.tip[2];
  if (face == "beak") for (int g : {1, -1}) k.bead("beak", {0, ty + g * 0.015, tz - 0.012}, {W * 0.92, 0.021, 0.036}, k.on(g > 0 ? "Head" : "Jaw"), {.rows = 8, .cols = 16, .warp = [g](Vec3& q) { q.y = q.y * g < -0.35 ? -0.35 * g : q.y; if (abs(q.x) < 0.09 && q.z > 0) q.z -= 0.16; }});
  if (face == "teeth") {
    k.teeth(lipLine(s, W, -1, 0.02, {0.1, 0.6, 1.02}, 1, 0.5), 6, [](double f) { return 0.034 * (1 - 0.35 * f); }, {0.08, 1, 0.05}, "Jaw");
    k.teeth(lipLine(s, W, 1, 0.002, {0.1, 0.6, 1.02}, 1, 0.5), 6, [](double f) { return 0.026 * (1 - 0.35 * f); }, {0.05, -1, 0.05}, "Head");
  }
  if (face == "lure") lure(k, s, W);
  if (face == "whiskers") k.sides([&](int g) {
    k.spike("whisker", {{g * W * 0.95, ty - 0.004, tz - W * 0.8}, {g * W * 1.5, ty - 0.034, tz - W * 0.6}, {g * W * 1.75, ty - 0.066, tz - W * 1.2}}, 0.0056, head, {.cols = 6, .steps = 7});
    k.spike("whisker", {{g * W * 0.7, ty + 0.008, tz - W * 0.35}, {g * W * 1.15, ty - 0.004, tz + 0.006}, {g * W * 1.4, ty - 0.03, tz + 0.012}}, 0.004, head, {.cols = 6, .steps = 6});
  });
  if (build == "spindle") for (int g : {1, -1}) for (int i = 0, n = g > 0 ? 8 : 7; i < n; i++) {
    const double z = lerp(-0.16, -0.385, double(i) / (n - 1)) * L, l = 0.03 - 0.0012 * i;
    const V3 p = g > 0 ? h.top(z, -0.004) : h.low(z, -0.004);
    k.spike("finlet", {p, {0, p[1] + g * l * 0.7, p[2] - l * 0.6}, {0, p[1] + g * l * 0.75, p[2] - l * 1.4}}, 0.009, k.skinAt, {.cols = 6, .flat = 0.4, .steps = 4});
  }
  if (build == "ball") for (int i = 0; i < 150; i++) {
    // short thorns that lie in the skin, and stand when it is blown up
    const double z = lerp(0.2, -0.13, mod(i * 0.61803, 1)) * L, a = -88 + mod(i * 137.5, 176);
    const V3 w = h.on(z, a);
    const Onto x = k.flesh.onto({w[0] * (i % 2 ? 1 : -1), w[1], w[2]});
    if (a > 10 && z > 0.13 * L) continue;
    k.spike("thorn", {x.p.clone().addScaledVector(x.n, -0.004), x.p.clone().addScaledVector(x.n, 0.011).add(Vec3(0, 0, -0.004)), x.p.clone().addScaledVector(x.n, 0.022).add(Vec3(0, 0, -0.014))}, 0.005, k.skinAt(x.p), {.cols = 5, .steps = 3});
  }
  places(k, h, {.hat = lerp(s.eye[2], b.gill * L, 0.5), .collar = b.gill * L + 0.02, .girth = (build == "ball" ? -0.05 : b.gill - 0.13) * L, .saddle = (k.traits.options["dorsal"] == "small" ? 0.02 : b.gill) * L, .tail = lerp(h.end(), b.tail[0] * L, 0.35)});
  // (a hat for a head as broad as a puffer's would be a tub)
  k.anchors["hat"].r = min(k.anchors["hat"].r, 0.108);
}

SpeciesDef fish() {
  return {
    .id = "fish",
    .label = "Fish",
    .about = "Everything with fins and scales, from a goldfish to a tuna.",
    .group = "water",
    .plan = "swimmer",
    .scale = 0.3,
    .sliders = {
      {"long", {"Length", 0.8, 1.25}},
      {"tall", {"Height", 0.7, 1.3}},
      {"wide", {"Fat", 0.7, 1.45}},
      {"head", {"Head", 0.8, 1.3}},
      {"eyes", {"Eyes", 0.6, 1.6}},
      {"mouth", {"Mouth", 0.7, 1.5}},
      {"fins", {"Fins", 0.6, 1.5}},
      {"tail", {"Tail fin", 0.6, 1.5}},
    },
    .options = {
      {"build", {"Build", mapped(BUILDS(), [](const auto& e) { return e.first; })}},
      {"dorsal", {"Back fin", {"sail", "spiny", "mast", "rim", "long", "short", "blades", "small"}}},
      {"tail", {"Tail", {"fan", "round", "streamers", "forked", "crescent", "square"}}},
      {"pectoral", {"Side fins", {"plain", "fan", "sickle"}}},
      {"face", {"Face", {"lips", "whiskers", "beak", "teeth", "lure", "hook"}}},
      {"skin", {"Skin", {"scales", "fine", "bare"}}},
    },
    .patterns = {"golden", "koi", "bands", "bars", "trout", "twotone", "belly", "blotched", "mottled", "rivulets", "hood"},
    .colors = {{"coat", "#e8742a"}, {"dark", "#b8451c"}, {"light", "#ffd58a"}, {"fin", "#f59a45"}, {"mark", "#f6f0e2"}, {"eyes", "#d99a2b"}, {"mouth", "#7c2f2c"}, {"lip", "#e88a55"}, {"glow", "#b8f5d8"}},
    .breeds = {
      {"goldfish", {.label = "Goldfish", .about = "Round as an egg, with a tail like a veil.", .size = 0.6}},
      {"clownfish", {.label = "Clownfish", .about = "Orange with white bands, and at home among the stings.", .size = 0.4, .options = {{"build", "oval"}, {"dorsal", "spiny"}, {"tail", "round"}, {"pectoral", "fan"}, {"skin", "fine"}}, .pattern = "bands", .colors = {{"coat", "#f07818"}, {"dark", "#1d1a1c"}, {"light", "#ffab4d"}, {"fin", "#f07818"}, {"mark", "#f8f4ea"}, {"eyes", "#c9702a"}, {"lip", "#d9601a"}}}},
      {"angelfish", {.label = "Angelfish", .about = "Tall, flat and stately, with fins like sails.", .size = 0.6, .options = {{"build", "tall"}, {"dorsal", "mast"}, {"tail", "streamers"}, {"skin", "fine"}}, .pattern = "bars", .colors = {{"coat", "#dfe3dc"}, {"dark", "#24262c"}, {"light", "#f7f4e6"}, {"fin", "#cfd5d2"}, {"mark", "#e2b23c"}, {"eyes", "#d8452c"}, {"lip", "#c9b98e"}}}},
      {"puffer", {.label = "Puffer", .about = "A box with a beak, and a ball of thorns when it is cross.", .size = 0.8, .body = {{"tail", 0.8}, {"fins", 0.95}}, .options = {{"build", "ball"}, {"dorsal", "small"}, {"tail", "round"}, {"pectoral", "fan"}, {"face", "beak"}, {"skin", "bare"}}, .pattern = "blotched", .colors = {{"coat", "#c2a343"}, {"dark", "#5a4420"}, {"light", "#f6efdc"}, {"fin", "#d9b956"}, {"mark", "#e6cf7a"}, {"eyes", "#4aa79a"}, {"lip", "#d7bb74"}}}},
      {"koi", {.label = "Koi", .about = "A garden carp in white and red, with whiskers.", .size = 2.1, .options = {{"build", "carp"}, {"dorsal", "long"}, {"tail", "forked"}, {"pectoral", "fan"}, {"face", "whiskers"}}, .pattern = "koi", .colors = {{"coat", "#dd4522"}, {"dark", "#26262c"}, {"light", "#f7f1e6"}, {"fin", "#f3ebe0"}, {"mark", "#f0b9a0"}, {"eyes", "#3a3230"}, {"lip", "#eed0bd"}}}},
      {"trout", {.label = "Rainbow trout", .about = "Speckled, with a red stripe, and made for running water.", .size = 1.7, .options = {{"build", "sleek"}, {"dorsal", "short"}, {"tail", "square"}, {"face", "lips"}, {"skin", "fine"}}, .pattern = "trout", .colors = {{"coat", "#a9b7a5"}, {"dark", "#34443a"}, {"light", "#eeeadb"}, {"fin", "#9aa48a"}, {"mark", "#d9646a"}, {"eyes", "#d9b65a"}, {"lip", "#8d9a82"}}}},
      {"salmon", {.label = "Salmon", .about = "On its way home up the river: red, humped, and with a hook for a jaw.", .size = 2.6, .body = {{"tall", 1.14}, {"mouth", 1.25}}, .options = {{"build", "sleek"}, {"dorsal", "short"}, {"tail", "square"}, {"face", "hook"}, {"skin", "fine"}}, .pattern = "hood", .colors = {{"coat", "#c9372c"}, {"dark", "#5c1f22"}, {"light", "#e89a7c"}, {"fin", "#a8302a"}, {"mark", "#5f7a4c"}, {"eyes", "#e0c25a"}, {"lip", "#4c6340"}}}},
      {"tuna", {.label = "Tuna", .about = "A torpedo with a sickle for a tail; it never stops.", .size = 6, .options = {{"build", "spindle"}, {"dorsal", "blades"}, {"tail", "crescent"}, {"pectoral", "sickle"}, {"skin", "bare"}}, .pattern = "twotone", .colors = {{"coat", "#b9c7cf"}, {"dark", "#1f3a5f"}, {"light", "#eef0ea"}, {"fin", "#2d4560"}, {"mark", "#f2c331"}, {"eyes", "#e6d9a8"}, {"lip", "#5d7488"}}}},
      {"piranha", {.label = "Piranha", .about = "All jaw, with a red belly and a short temper.", .size = 0.9, .options = {{"build", "deep"}, {"dorsal", "short"}, {"tail", "forked"}, {"face", "teeth"}}, .pattern = "belly", .colors = {{"coat", "#6f7f88"}, {"dark", "#2b343c"}, {"light", "#c2cdd0"}, {"fin", "#4a545c"}, {"mark", "#d63a22"}, {"eyes", "#d8371f"}, {"lip", "#a33422"}}}},
      {"anglerfish", {.label = "Anglerfish", .about = "A mouth in the deep sea, and a lamp to fill it with.", .size = 1.2, .body = {{"fins", 0.9}}, .options = {{"build", "maw"}, {"dorsal", "small"}, {"tail", "round"}, {"face", "lure"}, {"skin", "bare"}}, .pattern = "mottled", .colors = {{"coat", "#4d3b3a"}, {"dark", "#231a1d"}, {"light", "#7d645a"}, {"fin", "#5b4542"}, {"mark", "#8f6d5c"}, {"eyes", "#cfe6df"}, {"mouth", "#5d1f2a"}, {"lip", "#6b4d48"}}}},
      {"discus", {.label = "Discus", .about = "Round and thin as a plate, painted in blue rivers.", .size = 0.6, .options = {{"build", "disc"}, {"dorsal", "rim"}, {"tail", "square"}, {"skin", "bare"}}, .pattern = "rivulets", .colors = {{"coat", "#d9702c"}, {"dark", "#5f2a1a"}, {"light", "#f3b55e"}, {"fin", "#c4562a"}, {"mark", "#3fb6c4"}, {"eyes", "#d62f1f"}, {"lip", "#e09a5a"}}}},
    },
    .skeleton = skeleton,
    .jawOpen = OPEN,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"beak", {"plastic", "#efe6c8"}}, {"rod", {"skin", "lip"}}, {"glow", {"glow", "glow"}}, {"whisker", {"skin", "lip"}}, {"finlet", {"plastic", "mark"}}, {"thorn", {"plastic", "#efe3bd"}}},
    .fine = [](double, double, double z, Kit& k) { return z > k.j("Head")[2] ? 1.5 : 1.0; },
    .clips = clips(),
    .wear = listOf<WearDef>(wardrobe(), swimwear("fish")),
    .bare = {"feet"},
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_fish() {
  bring_animals_clips_swimmer();
  animals::registerSpecies(animals::fish());
}
}  // namespace fx
