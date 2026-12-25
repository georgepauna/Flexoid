#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../cetaceans.h"
#include "../wear.h"

/**
 * A ray is a plate with a body in the middle of it. The plate is one flat tube of flesh from tip to tip, and under it lie
 * three chains of three bones on each side (`WingA` in front, `WingC` behind), so that a beat can travel out along it and
 * back over it: `wings` does both, and every one of the plan's clips has it laid over what the body does (`winged`).
 */
namespace fx::animals {

namespace {

using namespace swimmers;
using namespace swimmer_clips;
using cetaceans::S, cetaceans::chain, cetaceans::finFlesh, cetaceans::shift, cetaceans::times;
using swimmers::Place;

struct Beat {
  /** Degrees a joint; how much of a round lies on the wing from its front to its back, and from its root to its tip. */
  double much = 13, turns = 0.85, lag = 0.09;
  /** How much of it the root does (the rest is done further out). */
  double root = 0.55;
  /** How far the wings are held up, at the root and further out. */
  double lift = 0, curl = 0;
};
struct Build {
  List<Station> st;
  double head, chest, back;
  /** Where the tail begins, how many bones it has. */
  struct Tail { double z; int bones; } tail;
  /** Half the span; its front and back edge at six places from the middle to the tip (z), and half its thickness there. */
  double span;
  Doubles lead, trail, thick;
  /** How the plate is bent: y at the tip. */
  double tip = 0;
  struct Eye { double z, round, r; V3 dir; double lid, out = 0.004; } eye;
  /** The mouth: under the head, or (`front`) between the horns: z, half its width. */
  struct Maw { double z, w; bool front = false; } mouth;
  bool horns = false;
  /** How long and how wide. */
  Opt<V2> saw{};
  /** Where, and how big. */
  List<V2> dorsals{};
  bool tailFin = false;
  double sting = 0;
  V2 gills{};
  Beat beat{};
  /** What its way of swimming differs in from one build to the next. */
  struct Style { Str axis = "up"; double much = 0.022, from = 0.42, bank = 27; } style{};
};
const Named<Build>& BUILDS() {
  static const Named<Build> all{
    // wide as a barn door, with paddles that feed it
    {"manta", {
      .st = {S(0.305, 0.08, 0.034, 0.029), S(0.265, 0.103, 0.043, 0.034), S(0.17, 0.118, 0.06, 0.045), S(0.03, 0.112, 0.074, 0.054), S(-0.11, 0.076, 0.056, 0.042), S(-0.21, 0.034, 0.028, 0.024), S(-0.29, 0.0135, 0.013), S(-0.5, 0.01, 0.01), S(-0.78, 0.0072, 0.0072)},
      .head = 0.17, .chest = 0.085, .back = -0.08, .tail = {-0.2, 5}, .span = 0.66, .lead = {0.235, 0.205, 0.11, 0.0, -0.105, -0.205}, .trail = {-0.235, -0.2, -0.105, -0.085, -0.14, -0.225}, .thick = {0.05, 0.037, 0.026, 0.0185, 0.0135, 0.0095}, .tip = -0.03,
      .eye = {.z = 0.232, .round = 4, .r = 0.0195, .dir = {1, 0.05, 0.3}, .lid = 14}, .mouth = {.z = 0.292, .w = 0.082, .front = true}, .horns = true, .dorsals = {{-0.185, 0.6}}, .gills = {0.15, 0.045}, .beat = {.much = 19, .turns = 0.16, .lag = 0.13, .root = 0.8},
    }},
    // the one that is trodden on
    {"kite", {
      .st = {S(0.33, 0.02, 0.014, 0.013), S(0.285, 0.05, 0.028, 0.022), S(0.2, 0.086, 0.055, 0.034), S(0.1, 0.1, 0.078, 0.043), S(-0.04, 0.094, 0.07, 0.044), S(-0.17, 0.056, 0.043, 0.032), S(-0.26, 0.026, 0.024, 0.02), S(-0.36, 0.0155, 0.0155), S(-0.58, 0.0105, 0.0105), S(-0.86, 0.0072, 0.0072)},
      .head = 0.14, .chest = 0.065, .back = -0.08, .tail = {-0.22, 6}, .span = 0.44, .lead = {0.29, 0.255, 0.18, 0.08, -0.025, -0.11}, .trail = {-0.265, -0.255, -0.24, -0.21, -0.17, -0.13}, .thick = {0.046, 0.037, 0.028, 0.02, 0.0145, 0.0095},
      .eye = {.z = 0.185, .round = 46, .r = 0.0225, .dir = {0.85, 0.36, 0.5}, .lid = 16, .out = 0.013}, .mouth = {.z = 0.2, .w = 0.036}, .sting = 0.3, .gills = {0.12, 0.02}, .beat = {.root = 0.45},
    }},
    {"round", {
      .st = {S(0.29, 0.03, 0.016, 0.014), S(0.24, 0.06, 0.034, 0.026), S(0.16, 0.088, 0.062, 0.036), S(0.06, 0.1, 0.078, 0.044), S(-0.07, 0.092, 0.068, 0.044), S(-0.2, 0.054, 0.042, 0.032), S(-0.29, 0.03, 0.028, 0.024), S(-0.42, 0.019, 0.019), S(-0.58, 0.0125, 0.014), S(-0.74, 0.0075, 0.0085)},
      .head = 0.11, .chest = 0.045, .back = -0.09, .tail = {-0.25, 5}, .span = 0.335, .lead = {0.29, 0.282, 0.245, 0.18, 0.085, -0.035}, .trail = {-0.29, -0.285, -0.26, -0.215, -0.145, -0.055}, .thick = {0.046, 0.039, 0.031, 0.023, 0.016, 0.01},
      .eye = {.z = 0.145, .round = 48, .r = 0.026, .dir = {0.82, 0.38, 0.5}, .lid = 12, .out = 0.015}, .mouth = {.z = 0.17, .w = 0.032}, .sting = 0.42, .gills = {0.1, 0.01}, .beat = {.much = 12, .turns = 1.2, .root = 0.3},
    }},
    // a bird's wings and a duck's bill
    {"eagle", {
      .st = {S(0.44, 0.03, 0.01, 0.012, -0.016), S(0.4, 0.046, 0.018, 0.02, -0.014), S(0.33, 0.058, 0.044, 0.036, -0.004), S(0.24, 0.08, 0.066, 0.05), S(0.1, 0.104, 0.084, 0.06), S(-0.05, 0.088, 0.066, 0.05), S(-0.16, 0.045, 0.036, 0.03), S(-0.24, 0.0165, 0.016), S(-0.5, 0.0095, 0.0095), S(-0.98, 0.0068, 0.0068)},
      .head = 0.215, .chest = 0.11, .back = -0.06, .tail = {-0.18, 7}, .span = 0.62, .lead = {0.235, 0.17, 0.08, -0.025, -0.135, -0.24}, .trail = {-0.2, -0.165, -0.11, -0.095, -0.16, -0.262}, .thick = {0.052, 0.04, 0.028, 0.0195, 0.0135, 0.0095}, .tip = 0.02,
      .eye = {.z = 0.312, .round = 14, .r = 0.0205, .dir = {1, 0.1, 0.4}, .lid = 14}, .mouth = {.z = 0.32, .w = 0.034}, .dorsals = {{-0.175, 0.45}}, .sting = 0.12, .gills = {0.19, 0.09}, .beat = {.much = 20, .turns = 0.12, .lag = 0.14, .root = 0.85},
    }},
    // a hot-water bottle with a grudge
    {"plate", {
      .st = {S(0.235, 0.1, 0.026, 0.022), S(0.17, 0.13, 0.044, 0.034), S(0.03, 0.128, 0.062, 0.044), S(-0.11, 0.1, 0.058, 0.044), S(-0.22, 0.07, 0.052, 0.042), S(-0.34, 0.048, 0.043, 0.036), S(-0.45, 0.028, 0.03, 0.026), S(-0.49, 0.022, 0.022)},
      .head = 0.1, .chest = 0.035, .back = -0.09, .tail = {-0.2, 3}, .span = 0.305, .lead = {0.262, 0.265, 0.25, 0.205, 0.125, 0.0}, .trail = {-0.215, -0.215, -0.205, -0.175, -0.115, -0.035}, .thick = {0.055, 0.05, 0.044, 0.036, 0.026, 0.015},
      .eye = {.z = 0.16, .round = 62, .r = 0.0145, .dir = {0.75, 0.45, 0.55}, .lid = 24, .out = 0.012}, .mouth = {.z = 0.165, .w = 0.034}, .dorsals = {{-0.27, 1.15}, {-0.375, 0.95}}, .tailFin = true, .gills = {0.09, 0.0}, .beat = {.much = 6, .turns = 0.8, .root = 0.3}, .style = {.axis = "side", .much = 0.09, .from = 0.42, .bank = 12},
    }},
    // half a shark, with a tool in front
    {"saw", {
      .st = {S(0.21, 0.052, 0.024, 0.022), S(0.16, 0.078, 0.042, 0.034), S(0.06, 0.094, 0.066, 0.046), S(-0.08, 0.086, 0.076, 0.05), S(-0.23, 0.057, 0.06, 0.042), S(-0.38, 0.033, 0.042, 0.032), S(-0.52, 0.018, 0.026, 0.022), S(-0.56, 0.0155, 0.02, 0.018)},
      .head = 0.1, .chest = 0.03, .back = -0.1, .tail = {-0.21, 4}, .span = 0.27, .lead = {0.2, 0.155, 0.08, 0.005, -0.05, -0.095}, .trail = {-0.13, -0.135, -0.135, -0.13, -0.125, -0.12}, .thick = {0.042, 0.034, 0.026, 0.019, 0.014, 0.0095},
      .eye = {.z = 0.135, .round = 40, .r = 0.0175, .dir = {0.9, 0.3, 0.4}, .lid = 16, .out = 0.009}, .mouth = {.z = 0.13, .w = 0.034}, .saw = V2{0.34, 0.03}, .dorsals = {{-0.13, 1.7}, {-0.36, 1.5}}, .tailFin = true, .gills = {0.06, -0.02}, .beat = {.much = 4, .turns = 0.6, .root = 0.4}, .style = {.axis = "side", .much = 0.1, .from = 0.34, .bank = 14},
    }},
    {"shovel", {
      .st = {S(0.365, 0.024, 0.0115, 0.0115), S(0.31, 0.058, 0.019, 0.017), S(0.22, 0.094, 0.036, 0.03), S(0.08, 0.1, 0.063, 0.043), S(-0.07, 0.084, 0.066, 0.045), S(-0.23, 0.053, 0.054, 0.04), S(-0.39, 0.031, 0.04, 0.031), S(-0.53, 0.0175, 0.025, 0.021), S(-0.57, 0.015, 0.02, 0.018)},
      .head = 0.13, .chest = 0.05, .back = -0.1, .tail = {-0.21, 4}, .span = 0.245, .lead = {0.235, 0.205, 0.14, 0.055, -0.02, -0.08}, .trail = {-0.13, -0.135, -0.135, -0.13, -0.12, -0.105}, .thick = {0.04, 0.033, 0.026, 0.02, 0.0145, 0.0095},
      .eye = {.z = 0.165, .round = 46, .r = 0.0185, .dir = {0.87, 0.34, 0.45}, .lid = 14, .out = 0.011}, .mouth = {.z = 0.17, .w = 0.032}, .dorsals = {{-0.2, 1.35}, {-0.375, 1.25}}, .tailFin = true, .gills = {0.09, 0.0}, .beat = {.much = 5, .turns = 0.7, .root = 0.4}, .style = {.axis = "side", .much = 0.1, .from = 0.34, .bank = 14},
    }},
    // all wing
    {"leaf", {
      .st = {S(0.2, 0.022, 0.014, 0.012), S(0.165, 0.05, 0.028, 0.022), S(0.09, 0.08, 0.052, 0.034), S(-0.01, 0.084, 0.058, 0.037), S(-0.11, 0.05, 0.036, 0.027), S(-0.18, 0.021, 0.02, 0.017), S(-0.25, 0.012, 0.012), S(-0.42, 0.0078, 0.0078)},
      .head = 0.075, .chest = 0.03, .back = -0.05, .tail = {-0.15, 3}, .span = 0.66, .lead = {0.198, 0.165, 0.105, 0.03, -0.055, -0.145}, .trail = {-0.165, -0.18, -0.185, -0.18, -0.175, -0.17}, .thick = {0.04, 0.031, 0.024, 0.0175, 0.013, 0.0095},
      .eye = {.z = 0.105, .round = 46, .r = 0.0195, .dir = {0.85, 0.36, 0.48}, .lid = 14, .out = 0.012}, .mouth = {.z = 0.115, .w = 0.03}, .sting = 0.25, .gills = {0.06, -0.01}, .beat = {.much = 16, .turns = 0.35, .lag = 0.12, .root = 0.6},
    }},
  };
  return all;
}
/** A smooth line through six numbers, `v` 0 at the first and 1 at the last. */
double between(const Doubles& a, double v) {
  const double q = clamp(v, 0, 1) * 5;
  const int i = min(4, toInt(floor(q)));
  const double u = q - i, u2 = u * u, u3 = u2 * u;
  const auto m = [&](int j) { return j <= 0 ? a[1] - a[0] : j >= 5 ? a[5] - a[4] : (a[j + 1] - a[j - 1]) / 2; };
  return (2 * u3 - 3 * u2 + 1) * a[i] + (u3 - 2 * u2 + u) * (i ? m(i) : 0) + (-2 * u3 + 3 * u2) * a[i + 1] + (u3 - u2) * m(i + 1);
}

struct Shape {
  const Build& b;
  Hull h;
  double span, bulk;
  /** Where the plate's edges are, `v` 0 at its middle and 1 at its tip; how high its middle layer lies there. */
  double lead(double v) const { return between(b.lead, v); }
  double trail(double v) const { return between(b.trail, v); }
  double thick(double v) const { return between(b.thick, v) * lerp(1, bulk, 0.6); }
  double mid(double v) const { return b.tip * v * v; }
  /** Its eyes sit on its back. */
  bool top() const { return b.eye.round > 30; }
  /** How far out the first bones are. */
  double root = 0;
  V3 eye{};
  double er = 0;
  /** (as near as the outline knows it; `flesh` finds where the skin really is) */
  V3 mouth{};
  List<List<V3>> gills{};
  /** The line of the small mouth underneath, and of a nostril. */
  List<V3> grin{};
  List<V3> nose{};
  double wide = 0;
  List<Fin> fins{};
  Fin wing{};
  SwimJoints joints{};
  double snout = 0;
};
/** The bone a fin on the back is rooted in. */
Str near(const Build& b, double end, double q) {
  const int n = b.tail.bones, i = toInt(floor(((b.tail.z - q) / (b.tail.z - end)) * n));
  return i < 0 ? Str("Loin") : "Tail" + text(min(n, i + 1));
}
Shape shapeOf(const Traits& t) {
  const Build* const named = BUILDS().find(t.options["build"]);
  const Build& b = named ? *named : BUILDS().at("manta");
  const double bulk = t.body["bulk"], T = t.body["tail"], z0 = b.tail.z, W = b.span * t.body["span"], toon = 1 + 0.12 * t.toon;
  const auto Z = [&](double z) { return z < z0 ? z0 + (z - z0) * T : z; };
  Shape s{.b = b, .h = mapped(b.st, [&](const Station& q) { return Station{Z(q.z), q.y * bulk, q.w * lerp(1, bulk, 0.5), q.up * bulk, orElse(q.down, q.up) * bulk}; }), .span = W, .bulk = bulk};
  const Hull& h = s.h;
  s.er = b.eye.r * t.body["eyes"] * toon;
  s.eye = h.on(b.eye.z, b.eye.round, b.eye.out - s.er * 0.2);
  s.root = h.at(0).w * 0.72;
  s.wide = b.mouth.w;
  s.snout = b.saw ? (*b.saw)[0] * t.body["snout"] : 0;
  const Outline m = h.at(b.mouth.z);
  s.mouth = b.mouth.front ? V3{0, m.y + 0.003, b.mouth.z} : V3{0, min(m.y - m.down, -s.thick(0)) * 0.97, b.mouth.z};
  const auto line = [&](double x) { const double v = x / W; return mapped(List<double>{0, 0.5, 1}, [&](double f) { return V3{x, s.mid(v), lerp(s.lead(v), s.trail(v), f)}; }); };
  s.wing = {.name = "Wing", .role = "other", .on = {"Chest", "Body", "Loin"}, .pair = true, .lines = mapped(List<double>{0, 0.33, 0.66, 1}, [&](double f) { return line(lerp(s.root, W, f)); }), .chains = 3, .joints = 3};
  s.fins.push_back(s.wing);
  if (b.horns) {
    const double g = t.body["horns"], y = h.at(0.27).y;
    s.fins.push_back(blade("Horn", "Head", "other", {{0.086, y, 0.25}, {0.104, y - 0.004, 0.25 + 0.062 * g}, {0.094, y - 0.016, 0.25 + 0.125 * g}, {0.068, y - 0.03, 0.25 + 0.165 * g}}, {0.05, 0.062, 0.054, 0.026}, {.pair = true, .joints = 3, .ahead = {0, 1, 0}}));
  }
  // the pair behind the plate
  if (!b.horns && t.options["build"] != "leaf") {
    const double z = s.trail(0) + 0.045, w = h.at(z).w, y = h.at(z).y, k = b.tailFin ? 1.3 : 1.45;
    s.fins.push_back(blade("Pelvic", "Loin", "belly", {{w * 0.5, y - 0.004, z}, {w * 0.7 + 0.05 * k, y - 0.012, z - 0.03 * k}, {w * 0.7 + 0.075 * k, y - 0.016, z - 0.062 * k}}, {0.07 * k, 0.06 * k, 0.02}, {.pair = true, .joints = 1}));
  }
  for (size_t i = 0; i < b.dorsals.size(); i++) {
    const double g = b.dorsals[i][1], q = Z(b.dorsals[i][0]), y = h.top(q)[1], tall = 0.075 * g;
    s.fins.push_back(blade(i ? "Dorsal2nd" : "Dorsal", near(b, Z(b.st.back().z), q), "back", {{0, y - 0.018, q}, {0, y + tall * 0.45, q - 0.02 * g}, {0, y + tall, q - 0.05 * g}}, {0.075 * g, 0.052 * g, 0.016}, {.joints = 1}));
  }
  if (b.tailFin) {
    const double y = h.at(h.end()).y, z = h.end(), up = b.saw ? 1.25 : 1;
    const Str last = "Tail" + text(b.tail.bones);
    s.fins.push_back(blade("TailUp", last, "tail", {{0, y, z + 0.02}, {0, y + 0.06 * up, z - 0.03}, {0, y + 0.125 * up, z - 0.085 * up}}, {0.06, 0.066, 0.018}, {.joints = 2}));
    s.fins.push_back(blade("TailLow", last, "tail", {{0, y, z + 0.015}, {0, y - 0.04, z - 0.022}, {0, y - 0.08, z - 0.05}}, {0.055, 0.056, 0.016}, {.joints = 2}));
  }
  s.joints = {
    .hull = h, .head = b.head, .chest = {b.chest}, .back = {b.back}, .tail = filled(b.tail.bones, [&](int i) { return lerp(z0, h.end(), double(i) / b.tail.bones); }),
    .jaw = YZ{s.mouth[1], b.mouth.z - (b.mouth.front ? 0.075 : 0.045)}, .eye = s.eye,
    .style = {.axis = b.style.axis, .much = b.style.much, .head = 0.06, .from = b.style.from, .arms = 0, .soft = 0.35, .bank = b.style.bank, .gape = 0},
  };
  return s;
}
Shape& shape(const Traits& t) { return t.told.get<Shape>([&] { return shapeOf(t); }); }
/** Where a point of the plate lies: `f` 0 at its front edge and 1 behind, `v` 0 at the first bones and 1 at the tip. */
struct OnWing { double f, v; };
OnWing onWing(const Shape& s, double x, double z) {
  const double a = abs(x) / s.span, l = s.lead(a), t = s.trail(a);
  return {clamp((l - z) / max(1e-4, l - t), 0, 1), clamp((abs(x) - s.root) / (s.span - s.root), 0, 1)};
}

// ---- movement ---------------------------------------------------------------------------------------------------------------------------------
const Beat& beatOf(const APose& p) { return *p.skel.kept.find<Beat>(); }
struct WingMove { double much = 1, lift = 0, curl = 0, twist = 0; Opt<double> turns, lag; double feather = 0.35; };
/** One beat of the wings, `at` in rounds: out along them and back over them. `much` times as wide as this one's, held up by `lift` (at the root) and `curl` (further out) degrees more; `twist` turns the front edge down. `side` 'L' or 'R': one alone. */
void wings(APose& p, double at, const WingMove& o = {}, char side = 0) {
  static const Vec3 Z1(0, 0, 1), X1(1, 0, 0);
  const Fin& w = *skelOf(p.skel).fin("Wing");
  const Beat& b = beatOf(p);
  const double m = o.much * b.much, turns = orElse(o.turns, b.turns), lag = orElse(o.lag, b.lag), lift = o.lift + b.lift, curl = o.curl + b.curl;
  for (int g : {1, -1}) {
    if (side && (side == 'L') != (g > 0)) continue;
    for (int c = 0; c < 3; c++) for (int j = 0; j < 3; j++) {
      const Str bone = (g > 0 ? "Left" : "Right") + finBone(w, c, j);
      const double q = at - (turns * c) / 3 - lag * j * 1.6, deg = m * (j ? 1 : b.root) * wave(q) + (j ? curl / 2 : lift);
      about(p, bone, Z1, g * deg);
      // (going down it cuts in with its front edge, going up with its back one)
      if (j) about(p, bone, X1, o.twist / 2 - o.feather * m * wave(q + 0.25));
    }
  }
}
/** The plan's clip with something of its own after it. */
AnimalClip winged(std::string_view name, ClipFn more) {
  const AnimalClip& c = SWIMMER()[name];
  return c.with({.fn = [fn = c.fn, more = std::move(more)](APose& p, double t, double u, const ClipContext& a) {
    fn(p, t, u, a);
    more(p, t, u, a);
  }});
}
/** The body goes up as the wings go down. */
void heave(APose& p, double at, double much = 1) { const Beat& b = beatOf(p); p.y -= 0.0011 * b.much * b.root * much * wave(at - 0.06); }
/** The whip lifted over its back, `k` 0 to 1. */
void scorpion(APose& p, double k) { p.tail({.up = 38 * k, .curl = 112 * k}); }
OwnClips clips() {
  return {
    {"Idle", winged("Idle", [](APose& p, double, double u) { wings(p, u * 3, {.much = 0.42}); heave(p, u * 3, 0.42); p.tail({.sweep = 7 * wave(u + 0.2)}); })},
    {"LookAround", winged("LookAround", [](APose& p, double, double u) { wings(p, u * 4, {.much = 0.45}); heave(p, u * 4, 0.45); })},
    {"Alert", winged("Alert", [](APose& p, double, double u) { wings(p, u * 4, {.much = 0.22, .lift = 7, .curl = 10}); })},
    {"Swim", winged("Swim", [](APose& p, double, double u) { wings(p, u); heave(p, u); })},
    {"SwimFast", winged("SwimFast", [](APose& p, double, double u) { wings(p, u, {.much = 1.4}); heave(p, u, 1.4); })},
    {"Glide", winged("Glide", [](APose& p, double, double u) { wings(p, u, {.much = 0.16, .lift = 5, .curl = 9 + 4 * wave(u + 0.3)}); p.tail({.sweep = 6 * wave(u)}); })},
    {"SwimBack", winged("SwimBack", [](APose& p, double, double u) { wings(p, -u, {.much = 0.8, .lift = 4, .feather = -0.35}); heave(p, -u, 0.8); })},
    {"TurnLeft", winged("TurnLeft", [](APose& p, double, double u) { wings(p, u, {.much = 0.35, .curl = -9}, 'L'); wings(p, u, {.much = 1.1, .lift = 4, .curl = 8}, 'R'); p.tail({.sweep = 16}); })},
    {"TurnRight", winged("TurnRight", [](APose& p, double, double u) { wings(p, u, {.much = 0.35, .curl = -9}, 'R'); wings(p, u, {.much = 1.1, .lift = 4, .curl = 8}, 'L'); p.tail({.sweep = -16}); })},
    {"Circle", winged("Circle", [](APose& p, double, double u) { wings(p, u, {.much = 0.45, .curl = -7}, 'L'); wings(p, u, {.much = 1, .lift = 3, .curl = 7}, 'R'); })},
    {"Dive", winged("Dive", [](APose& p, double, double u) { wings(p, u, {.much = 0.7, .lift = 6}); })},
    {"Rise", winged("Rise", [](APose& p, double, double u) { wings(p, u, {.much = 1.25}); heave(p, u, 1.25); })},
    {"Dart", winged("Dart", [](APose& p, double t) { wings(p, t * 3 - 0.2, {.much = 1.7 * hold(t, 0.1, 0.24, 0.6, 1.1), .lift = 22 * hold(t, 0, 0.13, 0.16, 0.3)}); })},
    {"Leap", clip("Leap out of the water", "move", 3.2, false, [](APose& p, double t, double, const ClipContext& a) {
      // straight up, two beats in the air as if it could stay there, and down flat with a bang
      const double from = 1;
      const Leap l = leap(a, t, from, 0.75, 1.6);
      const double mid = (from + l.back) / 2, air = hold(t, from, from + 0.1, l.back - 0.05, l.back + 0.06), bang = hold(t, l.back - 0.02, l.back + 0.06, l.back + 0.12, l.back + 0.5);
      p.y += plunge(l, t, from, 0.3, 3.2);
      p.up += keys(t, {{0, 0}, {0.4, -26}, {from - 0.3, 20}, {from, 66}, {mid, 26}, {l.back, -3}, {l.back + 0.4, -14}, {3.2, 0}});
      p.roll += 7 * air * wave((t - from) * 0.9);
      wings(p, t * 1.9, {.much = 1.5 * hold(t, 0.25, 0.5, from - 0.1, from + 0.05) + 1.7 * air + 0.8 * hold(t, l.back + 0.3, l.back + 0.6, 2.8, 3.2), .lift = 24 * bang + 9 * air, .curl = 26 * bang});
      p.tail({.curl = -24 * air + 20 * bang, .sweep = 12 * air * wave(t * 1.3)});
      undulate(p, t * 1.9, {.stride = a.gaits["swimfast"].stride, .much = 0.7});
      p.blink(bang);
    }, {.marks = {{"out", 1}}})},
    {"Eat", winged("Eat", [](APose& p, double t, double u) { wings(p, u * 5, {.much = 0.5, .curl = -9 * hold(t, 0.4, 0.7, 3.2, 3.7)}); })},
    {"Attack", clip("Slap with a wing", "fight", 1.4, false, [](APose& p, double t, double, const ClipContext& a) {
      const double w = hold(t, 0, 0.32, 0.36, 0.5), s = hold(t, 0.38, 0.5, 0.56, 1);
      p.roll += 28 * w - 34 * s;
      p.left += -12 * w + 16 * s;
      p.x += 0.1 * s;
      p.z += -0.04 * w + 0.12 * s;
      wings(p, 0, {.much = 0, .lift = 34 * w - 30 * s, .curl = 44 * w - 52 * keys(t - 0.05, {{0.38, 0}, {0.52, 1}, {0.6, 0.9}, {1, 0}})}, 'L');
      wings(p, 0, {.much = 0, .lift = -10 * w + 12 * s, .curl = 12 * s}, 'R');
      p.tail({.sweep = -22 * w + 30 * s});
      undulate(p, t * 2, {.stride = a.gaits["swim"].stride, .much = 0.8});
      p.blink(0.5 * s);
    }, {.marks = {{"hit", 0.52}}})},
    {"Threaten", clip("Raise its tail", "fight", 3, true, [](APose& p, double t, double u) {
      // nose down, back up, and the whip over its head: everybody knows what that means
      float_(p, u, 0.6);
      p.up -= 13;
      scorpion(p, 0.92 + 0.05 * wave(u * 2));
      p.tail({.sweep = 16 * wave(u * 2 - 0.1)});
      wings(p, u * 4, {.much = 0.4, .lift = -8, .curl = -12});
      p.head({.up = 6}).look(8 * wave(u), 4).blink(blinks(t, 2.1));
    })},
    {"Sting", clip("Sting", "fight", 1.7, false, [](APose& p, double t, double, const ClipContext& a) {
      // the tail comes over the back quicker than the eye, stands, and is drawn out again
      const double w = hold(t, 0, 0.34, 0.4, 0.52), k = keys(t, {{0.4, 0}, {0.54, 1.12}, {0.62, 1}, {0.9, 0.94}, {1.6, 0}}), hit = hold(t, 0.5, 0.55, 0.6, 0.85);
      p.up += 9 * w - 24 * k;
      p.z += -0.05 * w + 0.07 * k;
      p.y += 0.03 * k;
      p.tail({.up = -14 * w + 44 * k, .curl = -30 * w + 138 * k, .sweep = 5 * wave(t * 9) * hit});
      wings(p, t * 1.4, {.much = 0.5 * hold(t, 0.7, 1, 1.4, 1.7), .lift = 15 * w - 14 * k, .curl = 22 * w - 24 * k});
      undulate(p, t * 2, {.stride = a.gaits["swim"].stride, .much = 0.5});
      p.blink(0.6 * hit);
    }, {.marks = {{"sting", 0.55}}})},
    {"Hurt", winged("Hurt", [](APose& p, double t) { const double k = keys(t, {{0, 0}, {0.1, 1}, {0.3, 0.6}, {0.9, 0}}); wings(p, t * 3, {.much = 0.7 * k, .lift = 24 * k, .curl = 40 * k}); p.tail({.curl = 40 * k}); })},
    {"Die", winged("Die", [](APose& p, double t) { const double k = ramp(t, 0.9, 2.4); wings(p, t * 2, {.much = 1.1 * hold(t, 0.05, 0.2, 0.6, 1.4), .lift = 9 * k, .curl = 20 * k}); p.tail({.curl = 24 * k}); })},
    {"Dead", winged("Dead", [](APose& p, double, double u) { wings(p, u, {.much = 0.16, .lift = 9, .curl = 20}); p.tail({.curl = 24}); })},
    {"Sleep", clip("Sleep on the bottom", "rest", 7, true, [](APose& p, double, double u) {
      // flat as a rug; only the holes behind its eyes and the hem of it move
      wings(p, u * 2, {.much = 0.1, .lift = -5, .curl = -7});
      p.y += 0.004 * wave(u * 2);
      p.up += 1;
      p.tail({.curl = -9, .sweep = 34});
      p.jaw(2 + 2 * wave(u * 3)).blink(1);
    })},
    {"Call", clip("Clap its wings and click", "voice", 2.6, false, [](APose& p, double t, double u, const ClipContext& a) {
      // three hard clicks nobody expected from it, each with a clap of both wings over its back
      const auto clap = [&](double at) { return hold(t, at - 0.24, at - 0.02, at + 0.05, at + 0.36); };
      const double k = clap(0.6) + clap(1.15) + clap(1.75), up = pow(sin(PI * u), 0.8);
      float_(p, u, 0.5 * up);
      p.up += 13 * up;
      p.y += 0.03 * k;
      wings(p, 0, {.much = 0, .lift = 30 * k - 6 * up, .curl = 58 * k - 8 * up});
      p.head({.up = 5 * k}).jaw(24 * k);
      p.tail({.curl = 16 * up - 14 * k, .sweep = 8 * wave(t * 0.8) * up});
      undulate(p, t, {.stride = a.gaits["swim"].stride, .much = 0.5 * up});
      p.blink(0.5 * k);
    }, {.marks = {{"call", 0.58}, {"call2", 1.13}, {"call3", 1.73}}})},
    {"Happy", winged("Happy", [](APose& p, double, double u) { wings(p, u * 5, {.much = 0.9, .lift = 6}); p.tail({.sweep = 26 * wave(u * 3)}); })},
    {"Scared", winged("Scared", [](APose& p, double, double u) { wings(p, u * 6, {.much = 0.12, .lift = 12 + 2 * wave(u), .curl = 46}); })},
    {"Beached", winged("Beached", [](APose& p, double, double u) { const double k = max(0.0, wave(u * 3)); wings(p, u * 4, {.much = 0.35, .lift = 16 * k, .curl = 24 * k}); })},

    {"Soar", clip("Soar", "move", 6, true, [](APose& p, double, double u, const ClipContext& a) {
      // one great beat, and then a long bank on spread wings, first to one side and then to the other
      const double beat = hold(u, 0, 0.06, 0.2, 0.28) + hold(u, 0.5, 0.56, 0.7, 0.78), q = u * 4, tilt = wave(u - 0.12);
      for (char side : {'L', 'R'}) wings(p, q, {.much = 1.25 * beat, .lift = 7 - 5 * beat, .curl = 17 * (1 - beat)}, side);
      heave(p, q, 1.6 * beat);
      p.roll += 27 * tilt;
      p.left -= 13 * wave(u - 0.02);
      p.x -= 0.07 * wave(u + 0.13);
      p.up += 7 * wave(u * 2 + 0.05);
      p.y += 0.05 * wave(u * 2 - 0.2);
      p.tail({.curl = 7, .sweep = 20 * wave(u - 0.22)});
      undulate(p, q, {.stride = a.gaits["swim"].stride, .much = 0.4});
      p.look(8 * tilt);
    }, {.speed = 0.9})},
    {"BarrelRoll", clip("Barrel roll", "tricks", 2.6, false, [](APose& p, double t, double, const ClipContext& a) {
      const double k = keys(t, {{0.3, 0}, {0.55, 0.04}, {1.85, 0.97}, {2.2, 1}}), r = hold(t, 0.3, 0.7, 1.7, 2.1);
      p.roll += 360 * k;
      p.up += 13 * hold(t, 0.1, 0.45, 0.7, 1.3) - 7 * hold(t, 1.3, 1.7, 1.9, 2.5);
      p.y += 0.09 * sin(PI * clamp((t - 0.35) / 1.7, 0, 1));
      // the wing that goes over reaches, the other is drawn in
      wings(p, t * 1.4, {.much = 0.7, .lift = -20 * hold(t, 0.1, 0.3, 0.35, 0.6) + 24 * r, .curl = 18 * r}, 'L');
      wings(p, t * 1.4, {.much = 0.7, .lift = 20 * hold(t, 0.1, 0.3, 0.35, 0.6) - 18 * r, .curl = -26 * r}, 'R');
      p.tail({.curl = 12 * r, .sweep = 30 * r});
      undulate(p, t * 1.4, {.stride = a.gaits["swim"].stride, .much = 0.6});
    }, {.speed = 0.8})},
    {"Somersault", clip("Loop through a cloud of plankton", "eat", 4.6, true, [](APose& p, double, double u, const ClipContext& a) {
      // round and round on its back with the mouth wide open and the paddles unrolled, as mantas do where the soup is thick
      const double R = 0.42, q = TAU * u;
      p.up += 360 * u;
      p.z += R * sin(q);
      p.y += R * (1 - cos(q)) - R;
      p.spine({.arch = -13}).head({.up = 7});
      wings(p, u * 3, {.much = 0.75, .lift = 9, .curl = 13});
      p.jaw(21);
      moveFin(p, "Horn", {.flap = -9, .curl = -7 + 7 * wave(u * 3)});
      p.tail({.curl = 26});
      undulate(p, u * 3, {.stride = a.gaits["swim"].stride, .much = 0.5});
    }, {.speed = 0.0})},
    {"BuryInSand", clip("Bury itself in the sand", "tricks", 8, false, [](APose& p, double t, double, const ClipContext& a) {
      // down flat, a shiver through the hem that throws the sand up over it, and then only two eyes; until somebody comes too near
      const double down = hold(t, 0.2, 1, 6.6, 7.1), dig = hold(t, 0.9, 1.15, 2.1, 2.5), out = hold(t, 6.35, 6.5, 6.8, 7.7), cover = hold(t, 1.2, 2.3, 6.4, 6.72), side = hold(t, 1.05, 1.5, 6.4, 6.75);
      p.y -= 0.09 * down;
      p.up += 6 * hold(t, 0.1, 0.5, 0.6, 1) + 17 * out;
      wings(p, t * 3.4, {.much = 1.25 * dig, .lift = 9 * dig - 5 * down * (1 - dig), .curl = 8 * dig - 6 * down * (1 - dig), .turns = 1.1});
      wings(p, t * 2.4, {.much = 1.1 * out + 0.3 * hold(t, 0, 0.2, 0.5, 0.9), .lift = 10 * out});
      p.x += 0.006 * wave(t * 6.8) * dig;
      p.tail({.curl = -5 * down, .sweep = 11 * wave(t * 3.4) * dig});
      if (p.skel.has("Sand")) p.scales.set("Sand", {1 + 39 * side, 1 + 39 * cover, 1 + 39 * side});
      p.look(26 * hold(t, 3, 3.2, 3.9, 4.1) - 26 * hold(t, 4.4, 4.6, 5.3, 5.5), 6 * cover).blink(max(blinks(t, 2.75, 4.25, 5.8), 0.5 * dig));
      p.jaw(2 * cover * (1 + wave(t * 0.7)));
      undulate(p, t, {.stride = a.gaits["swim"].stride, .much = 0.4 * out});
    }, {.marks = {{"sand", 1.2}, {"buried", 2.4}, {"out", 6.45}}})},
    {"Shock", clip("Let it have two hundred volts", "fight", 2.2, false, [](APose& p, double t, double, const ClipContext& a) {
      // it folds itself over what it has caught, and goes stiff
      const double w = hold(t, 0, 0.4, 0.5, 0.7), k = hold(t, 0.55, 0.7, 1.5, 1.9), z = hold(t, 0.72, 0.78, 1.4, 1.5), j = wave(t * 17) * z;
      p.up += 13 * w - 20 * k + 1.5 * j;
      p.z += 0.09 * k;
      p.x += 0.005 * wave(t * 21) * z;
      wings(p, 0, {.much = 0, .lift = 13 * w - 24 * k + 3 * j, .curl = 20 * w - 56 * k + 6 * j});
      p.tail({.curl = 32 * k + 7 * j}).spine({.arch = 20 * k});
      const auto flash = [&](const char* bone, double o) { const double f = max(0.0, wave(t * 7 + o)) * z; p.scales.set(bone, {1 + 39 * f, 1 + 39 * f, 1 + 39 * f}); };
      if (p.skel.has("Spark")) flash("Spark", 0), flash("Spark2", 0.37);
      p.blink(0.8 * k).jaw(9 * k);
      undulate(p, t, {.stride = a.gaits["swim"].stride, .much = 0.3});
    }, {.marks = {{"shock", 0.75}}})},
  };
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
/** The skin of its upper side, plate and all, at a place seen from above, `up` over it. */
Place above(Kit& k, double x, double z, double up = 0) {
  const Vec3 p = orElse(k.flesh.hit({x, 0.3, z}, {0, -1, 0}, 0.6), Vec3(x, 0, z));
  Vec3 n = k.flesh.normal(p.x, p.y, p.z);
  const Skin skin = k.skinAt(p);
  if (n.y < 0.2) n.set(n.x, 0.2, n.z).normalize();
  return {p.clone().addScaledVector(n, up), n, skin};
}
void put(Floats& to, const Vec3& p) { to.insert(to.end(), {float(p.x), float(p.y), float(p.z)}); }
List<Vec3> middles(const List<Place>& all) { return mapped(all, [](const Place& q) { return q.p; }); }
/** Cloth that lies on the plate and moves with it: `at` from [0, 0] to [1, 1] gives a place seen from above. */
template <class At> List<List<Place>> lies(Kit& k, std::string_view ch, int rows, int cols, double up, const At& at, bool closed = false) {
  const int nc = closed ? cols : cols + 1;
  Floats P, H;
  const auto G = filled(rows + 1, [&](int i) { return filled(nc, [&](int j) { const V2 q = at(double(j) / cols, double(i) / rows); return above(k, q[0], q[1], up); }); });
  for (const auto& r : G) for (const Place& q : r) put(P, q.p), put(H, q.n);
  addGrid(k.sink(ch), rows + 1, nc, P, [&](int i, int j) -> const Skin& { return G[i][j].skin; }, {.closed = closed, .hint = &H});
  return G;
}
/** A band that goes round the plate from its front edge to its back one at `x`: the only way anything can be strapped to a ray. (`Kit::ring` cannot look along X.) Returns the points on top of it. */
List<Place> girth(Kit& k, const Shape& s, std::string_view ch, double x, double wide, double thick) {
  const double v = abs(x) / s.span, a = s.lead(v), b = s.trail(v);
  const int n = 22;
  const auto at = [&](int i) { return lerp(a - 0.004, b + 0.004, 0.5 - 0.5 * cos((PI * i) / n)); };
  const auto end = [&](double z, double g) { const Vec3 p(x, s.mid(v), z + g * thick * 0.8); return Place{p, Vec3(0, 0, g), k.skinAt(p)}; };
  const List<Place> top = filled(n - 1, [&](int i) { return above(k, x, at(i + 1), thick * 0.55); });
  const List<Place> low = filled(n - 1, [&](int i) {
    const double z = at(n - 1 - i);
    Vec3 p = orElse(k.flesh.hit({x, -0.3, z}, {0, 1, 0}, 0.6), Vec3(x, 0, z));
    const Vec3 m = k.flesh.normal(p.x, p.y, p.z);
    p.addScaledVector(m, thick * 0.55);
    return Place{p, m, k.skinAt(p)};
  });
  const Place front = end(a, 1), behind = end(b, -1);
  const auto all = listOf<Place>(front, top, behind, low);
  const int N = int(all.size());
  sweep(k.sink(ch), middles(all), Girth(wide / 2, thick / 2), [&](const Vec3&, double f) { return all[size_t(round(f * N)) % N].skin; }, {.closed = true, .cols = 8, .up = {1, 0, 0}});
  for (int g : {-1, 1}) sweep(k.sink("thread"), mapped(top, [&](const Place& q) { return Vec3(q.p.clone().add(Vec3(g * wide * 0.36, 0, 0)).addScaledVector(q.n, thick * 0.4)); }), thick * 0.13, [&](const Vec3&, double f) { return top[size_t(round(f * (n - 2)))].skin; }, {.cols = 4});
  return top;
}

void rug(Kit& k) {
  const Shape& s = shape(k.traits);
  const Build& b = s.b;
  const double X = s.span * 0.36, z1 = min(s.lead(0.36) - 0.022, s.eye[2] - s.er * (s.top() ? 4.4 : 2.6)), z0 = max(s.trail(0.36) + 0.02, s.trail(0.1) + 0.02, b.dorsals.empty() ? -9 : b.dorsals[0][0] + 0.05 * b.dorsals[0][1]), zm = (z0 + z1) / 2, Z = (z1 - z0) / 2, t = 0.0065, R = min(X * 0.5, Z);
  const auto G = lies(k, "field", 10, 26, t, [&](double u, double v) { return V2{lerp(-X, X, u), lerp(z0, z1, v)}; });
  // the band inside the edge, with teeth on it, and what is woven in the middle
  const auto frame = [&](double a, double c, std::string_view ch, double up) {
    lies(k, ch, 1, 48, up, [&](double u, double v) {
      const double q = mod(mod(u * 4, 4) + 4, 4), i = floor(q), f = 2 * (q - i) - 1, g = lerp(a, c, v) * R;
      const V2 side[] = {{f, -1}, {1, f}, {-f, 1}, {-1, -f}};
      const V2& w = side[size_t(i)];
      return V2{w[0] * (X - g), zm + w[1] * (Z - g)};
    }, true);
  };
  frame(0.1, 0.36, "border", t + 0.0022);
  frame(0.43, 0.49, "pale", t + 0.0022);
  const auto gem = [&](double x, double z, double rx, double rz, std::string_view ch, double up, bool steps = false) {
    lies(k, ch, 2, 24, up, [&](double u, double v) {
      const double a = u * TAU, c = cos(a), d = sin(a), g = v / (abs(c) + abs(d)) * (steps ? 1 + 0.09 * sign(sin(a * 8)) : 1);
      return V2{x + c * g * rx, z + d * g * rz};
    }, true);
  };
  gem(0, zm, X * 0.5, Z * 0.5, "pale", t + 0.003, true);
  gem(0, zm, X * 0.37, Z * 0.36, "border", t + 0.0055);
  gem(0, zm, X * 0.17, Z * 0.17, "hem", t + 0.008);
  for (int x : {-1, 1}) {
    gem(x * X * 0.62, zm, X * 0.09, Z * 0.2, "hem", t + 0.003);
    for (int i = 0; i < 7; i++) gem(x * (X - R * 0.23), lerp(z0 + R * 0.23, z1 - R * 0.23, i / 6.0), R * 0.09, R * 0.09, "hem", t + 0.0048);
  }
  for (double z : {z0 + R * 0.23, z1 - R * 0.23}) for (int i = 1; i < 12; i++) gem(lerp(-X + R * 0.23, X - R * 0.23, i / 12.0), z, R * 0.09, R * 0.09, "pale", t + 0.0048);
  // the hem all the way round, and the fringe of the two ends
  List<Place> e = G[0];
  for (int i = 1; i < 10; i++) e.push_back(G[i].back());
  e.insert(e.end(), G[10].rbegin(), G[10].rend());
  for (int i = 9; i > 0; i--) e.push_back(G[i][0]);
  sweep(k.sink("hem"), mapped(e, [&](const Place& q) { return Vec3(q.p.clone().addScaledVector(q.n, -t * 0.45)); }), t * 0.72, [&](const Vec3&, double f) { return e[size_t(round(f * double(e.size()))) % e.size()].skin; }, {.closed = true, .cols = 6});
  const int n = max(9, toInt(round((z1 - z0) / 0.0125)));
  const double L = min(0.034, X * 0.2);
  for (int x : {-1, 1}) for (int i = 0; i <= n; i++) {
    const double z = lerp(z0, z1, double(i) / n);
    const auto q = [&](double f) { return above(k, x * (X + L * f), z + 0.003 * sin(i * 2.7) * f, t * (0.9 - 0.4 * f)); };
    const Place a = q(0), c = q(0.5), g = q(1);
    k.bead("hem", a.p, t * 0.62, a.skin, {.rows = 4, .cols = 6});
    sweep(k.sink("fringe"), {a.p, c.p, g.p}, [](double f) { return Girth(0.0032 + 0.0022 * f); }, [&](const Vec3&, double f) { return (f < 0.4 ? a : f < 0.8 ? c : g).skin; }, {.cols = 5, .caps = true});
  }
}

void fez(Kit& k) {
  const Anchor& a = k.need("hat");
  const double r = max(a.r, 0.044) * 0.86;
  const Skin s = k.on(a.bone);
  const Mat4 m = shift(k.stand("hat", {.up = -r * 0.3}), 0, 0, 0, -7, 0, 8);
  lathe(k.sink("felt"), times(r, {{1.03, -0.12}, {1.04, 0.1}, {0.97, 0.6}, {0.87, 1.24}, {0.83, 1.34}, {0.74, 1.38}, {0.3, 1.365}, {0, 1.36}}), m, s, {.cols = k.n(28), .warp = [](Vec3& p, double q, int) { p.x *= 1 + 0.012 * sin(q * 5); }});
  lathe(k.sink("band"), times(r, {{1.05, -0.13}, {1.1, -0.1}, {1.1, 0.13}, {1.04, 0.16}}), m, s, {.cols = k.n(28)});
  for (int i = 0; i < 26; i++) {
    const double q = (i / 26.0) * TAU;
    const auto w = [&](double y) { return at3(m, cos(q) * r * 1.105, r * y, sin(q) * r * 1.105); };
    k.cord("gold", {w(0.07), w(0.095), w(0.12)}, r * 0.016, s, {.cols = 4});
  }
  hoop(k, "band", m, r * 0.8, r * 1.35, r * 0.035, s);
  // a button, the cord over the edge, and the tassel that swings on it
  k.bead("silk", at3(m, 0, r * 1.38, 0), {r * 0.13, r * 0.07, r * 0.13}, s, {.rows = 5, .cols = 9});
  const auto c = mapped(List<V3>{{0, 1.41, 0}, {0.4, 1.45, -0.18}, {0.8, 1.42, -0.36}, {0.98, 1.18, -0.45}, {1.04, 0.82, -0.5}}, [&](const V3& q) { return at3(m, q[0] * r, q[1] * r, q[2] * r); });
  const Vec3 e = c[4], d = at3(m, 1.06 * r, 0, -0.52 * r).sub(e).normalize();
  k.cord("silk", c, r * 0.042, s, {.cols = 6});
  k.bead("silk", e, {r * 0.12, r * 0.13, r * 0.12}, s, {.rows = 6, .cols = 8});
  k.cord("gold", filled(9, [&](int i) { const double q = (i / 8.0) * TAU; return Vec3(e.clone().addScaledVector(d, r * 0.13).add(Vec3(cos(q) * r * 0.1, 0, sin(q) * r * 0.1))); }), r * 0.025, s, {.cols = 5});
  for (int i = 0; i < 13; i++) {
    const double q = i * 2.4, f = sqrt(i / 13.0);
    const Vec3 o(cos(q) * f, 0, sin(q) * f);
    sweep(k.sink("silk"), mapped(List<double>{0.1, 0.4, 0.72}, [&](double v) { return Vec3(e.clone().addScaledVector(d, r * v).addScaledVector(o, r * (0.08 + 0.13 * v))); }), [&](double v) { return Girth(r * (0.045 + 0.01 * v)); }, s, {.cols = 5, .caps = true});
  }
  // the star: seven points, on the front
  const Mat4 st = shift(m, 0, r * 0.66, r * 0.985, 83.5);
  const auto P = filled(14, [&](int i) { const double q = (i / 14.0) * TAU + PI / 2, w = r * (i % 2 ? 0.12 : 0.27); return Vec3(cos(q) * w, 0, -sin(q) * w); });
  sheet(k.sink("gold"), 2, 14, [&](double u, double v, Vec3& p) {
    p.copy(P[size_t(round(u * 14)) % 14]).multiplyScalar(v);
    p.y = r * (0.05 * (1 - v) + 0.012);
    p.applyMatrix4(st);
  }, [&](const Vec3&) { return s; }, Vec3(0, 0, 1), true);
}

void glasses(Kit& k) {
  const Shape& s = shape(k.traits);
  const Skin sk = k.on("Head");
  const double er = max(s.er, 0.017), R = er * 1.55;
  const bool top = s.top();
  /** Of each side: where the bridge begins, and the two corners a sidepiece may hang on. */
  List<List<Vec3>> C;
  k.sides([&](int sd) {
    const V3& way = s.b.eye.dir;
    const Vec3 d = Vec3(way[0] * sd * (top ? 0.75 : 1), way[1] + (top ? 0.12 : 0.1), way[2] * (top ? 1.5 : 1)).normalize(), c = Vec3(s.eye[0] * sd, s.eye[1], s.eye[2]).addScaledVector(d, s.er * 1.25), up = Vec3(0, 1, 0).addScaledVector(d, -d.y).normalize(), x = Vec3().crossVectors(up, d).multiplyScalar(sd);
    // (`x` outwards, or for eyes at the sides backwards: that is where the frame has its points)
    const auto rim = [&](double f) {
      return filled(28, [&](int i) {
        const double a = (i / 28.0) * TAU, u = cos(a), v = sin(a), wing = pow(max(0.0, u * 0.6 + v * 0.8), 5);
        return Vec3(c.clone().addScaledVector(x, R * f * (u * 1.12 + 0.42 * wing)).addScaledVector(up, R * f * (v * (v < 0 ? 0.95 : 0.86) + 0.3 * wing)));
      });
    };
    const auto o = rim(1);
    sweep(k.sink("frame"), o, [&](double f) {
      const double a = f * TAU, w = pow(max(0.0, cos(a) * 0.6 + sin(a) * 0.8), 3);
      return Girth(R * 0.1, R * (0.12 + 0.12 * max(0.0, sin(a)) + 0.08 * w));
    }, sk, {.closed = true, .cols = 8, .up = d});
    Floats P, H;
    const auto g = rim(0.97);
    for (double f : {0.001, 0.6, 1.0}) for (const Vec3& q : g) put(P, c.clone().lerp(q, f).addScaledVector(d, R * 0.12 * (1 - f * f))), put(H, d);
    addGrid(k.sink("glass"), 3, 28, P, [&](int, int) -> const Skin& { return sk; }, {.closed = true, .hint = &H});
    for (int i : {2, 4, 6}) k.bead("stone", o[i].clone().addScaledVector(d, R * 0.12), R * (i == 4 ? 0.1 : 0.07), sk, {.rows = 4, .cols = 7});
    C.push_back({o[14], o[1], o[4]});
  });
  // the bridge over the forehead; the sidepieces back along the head; the pearls from one end to the other
  const Vec3 &l = C[0][0], &r = C[1][0];
  const double hi = max(above(k, 0, (l.z + r.z) / 2, er * 0.2).p.y, (l.y + r.y) / 2 + er * 0.1);
  List<Vec3> bridge{l};
  for (double f : {0.04, 0.09, 0.16, 0.33, 0.5, 0.67, 0.84, 0.91, 0.96}) {
    Vec3 p = l.clone().lerp(r, f);
    p.y = max(above(k, p.x, p.z, er * 0.22).p.y, lerp(p.y, hi, sin(PI * f)));
    bridge.push_back(p);
  }
  bridge.push_back(r);
  k.cord("frame", bridge, er * 0.17, sk);
  const auto ends = mapped(C, [&](const List<Vec3>& o, int i) {
    const double g = i ? -1 : 1, z = s.eye[2] - er * (top ? 4.2 : 3.6), x = abs(s.eye[0]) * (top ? 1.15 : 1);
    const Vec3 e = above(k, g * x * (top ? 1 : 0.86), z, er * 0.16).p;
    const Vec3 m = above(k, g * (top ? x + er * 1.3 : x * 0.94), z + er * (top ? 2.4 : 1.3), er * 0.24).p;
    k.cord("frame", {o[top ? 1 : 2], m, e}, Girth(er * 0.09, er * 0.17), sk, {.up = Vec3(0, 1, 0)});
    return e;
  });
  const int n = 23;
  const double W = abs(ends[0].x), back = min(0.09, s.span * 0.2);
  for (int i = 0; i <= n; i++) {
    const double a = double(i) / n * PI;
    const Place p = above(k, cos(a) * (W + er * 0.8 * sin(a)), ends[0].z - back * pow(sin(a), 0.7), er * 0.2);
    k.bead(i % 6 == 3 ? "gold" : "pearl", p.p, er * (i % 6 == 3 ? 0.17 : 0.24), p.skin, {.rows = 5, .cols = 7});
  }
}

void lei(Kit& k) {
  const Shape& s = shape(k.traits);
  const double A = max(s.span * 0.19, 0.078), z1 = s.eye[2] - s.er * (s.top() ? 4.6 : 3.1), Bz = min(0.105, (z1 - s.trail(0)) * 0.36), zc = z1 - Bz, L = TAU * sqrt((A * A + Bz * Bz) / 2), r = clamp(L / 34, 0.012, 0.0175);
  const int n = toInt(round(L / (r * 1.72)));
  const auto at = [&](double f, double up = 0) { const double a = f * TAU; return above(k, sin(a) * A, zc + cos(a) * Bz * (cos(a) < 0 ? 1.25 : 1), up); };
  const auto line = filled(40, [&](int i) { return at(i / 40.0, r * 0.25); });
  sweep(k.sink("string"), middles(line), r * 0.16, [&](const Vec3&, double f) { return line[size_t(round(f * 40)) % 40].skin; }, {.closed = true, .cols = 5});
  const auto petal = [&](const Mat4& m, std::string_view ch, double q, double len, double wide, const Skin& sk, double rise, double bend = 0.5) {
    sweep(k.sink(ch), mapped(List<double>{0.12, 0.45, 0.8, 1}, [&](double v) { return at3(m, cos(q) * len * v, len * (rise * v - bend * v * v * v), sin(q) * len * v); }),
      [&](double v) { return Girth(wide * 0.13, wide * (0.42 + 0.7 * sin(PI * min(1, v * 0.82 + 0.06))) * (v > 0.96 ? 0.6 : 1)); }, sk, {.cols = 7, .caps = true, .up = Vec3(0, 1, 0).transformDirection(m)});
  };
  constexpr const char* flowers[] = {"red", "pale", "yellow"};
  for (int i = 0; i < n; i++) {
    const Place q = at(double(i) / n, r * 0.3);
    const Vec3 after = at((i + 0.3) / n).p;
    const Vec3 before = at((i - 0.3) / n).p;
    const Vec3 t = after.clone().sub(before).normalize(), out = Vec3().crossVectors(q.n, t);
    const bool big = i % 3 != 1;
    const Mat4 m = shift(stud(q.p, q.n.clone().addScaledVector(out, (hash(i) - 0.5) * 0.7).normalize(), t), 0, 0, 0, 0, hash(i * 3.3) * 360);
    const double R = r * (big ? 1.22 : 0.92);
    const Str ch = flowers[i % 3];
    for (int j = 0; j < 5; j++) petal(m, ch, (j / 5.0) * TAU, R, R * 0.44, q.skin, 0.55);
    if (big) {
      const Mat4 g = shift(m, 0, 0, 0, 24);
      k.cord(ch == "red" ? "yellow" : "red", {at3(g, 0, 0, 0), at3(g, 0, R * 0.45, 0), at3(g, 0, R * 0.8, 0)}, R * 0.06, q.skin, {.cols = 5});
      k.bead("yellow", at3(g, 0, R * 0.84, 0), R * 0.13, q.skin, {.rows = 4, .cols = 6});
    } else k.bead("red", at3(m, 0, R * 0.24, 0), R * 0.2, q.skin, {.rows = 4, .cols = 7});
    const Mat4 w = shift(stud(q, out.clone().multiplyScalar(i % 2 ? 1 : -1)), 0, -r * 0.2, 0);
    petal(w, "leaf", PI / 2 + (hash(i * 7) - 0.5) * 0.9, r * 1.95, r * 0.42, q.skin, 0.12, 0.12);
  }
}

void chest(Kit& k) {
  const Shape& s = shape(k.traits);
  const Anchor& a = k.need("saddle");
  const Skin sk = k.on(a.bone);
  const double R = clamp(s.span * 0.13, 0.036, 0.074), X = max(s.span * 0.22, s.eye[0] + s.er * 1.6 + R * 0.2), t = R * 0.09, w = R * 0.42;
  const Mat4 m = k.stand("saddle", {.up = -R * 0.14});
  /** How wide, how high, how deep. */
  constexpr double B[] = {1.45, 0.86, 1.02};
  const auto P = [&](double x, double y, double z) { return at3(m, x * R, y * R, z * R); };
  const auto loops = mapped(List<double>{X, -X}, [&](double x) { return girth(k, s, "strap", x, w, t); });
  // buckles in front of it, and two straps from loop to loop that hold the chest down
  for (const auto& l : loops) {
    const Place* q = &l[0];
    for (const Place& e : l) if (abs(e.p.z - a.at.z - R * 1.9) < abs(q->p.z - a.at.z - R * 1.9)) q = &e;
    buckle(k, "gold", {q->p.clone().addScaledVector(q->n, t * 0.3), q->n}, w * 0.95, Vec3(0, 0, 1), k.skinAt(q->p));
  }
  for (double z : {-0.6, 0.6}) {
    const double zz = a.at.z + z * R;
    const auto side = [&](int g) { return mapped(List<double>{1, 0.82, 0.62}, [&](double f) { return above(k, g * lerp(B[0] * R * 0.5, X, f), zz, t * 0.6).p; }); };
    const auto l = side(-1), r = side(1);
    for (const List<Vec3>& p : {List<Vec3>{l[0], l[1], l[2], P(-0.76, 0.1, z), P(-0.77, 0.86, z)}, List<Vec3>{P(0.77, 0.86, z), P(0.76, 0.1, z), r[2], r[1], r[0]}})
      k.cord("strap", p, Girth(t * 0.7, w * 0.3), [&](const Vec3& v) { return abs(v.x) < B[0] * R * 0.6 ? sk : k.skinAt(v); }, {.up = Vec3(0, 1, 0.01)});
  }
  // the box: five boards, corners in iron, the lining
  for (int i = 0; i < 3; i++) for (int g : {1, -1}) {
    box(k.sink("wood"), shift(m, 0, R * (0.14 + 0.285 * i), g * R * (B[2] / 2 - 0.04)), {R * (B[0] - 0.01 * i), R * 0.27, R * 0.08}, sk);
    box(k.sink("wood"), shift(m, g * R * (B[0] / 2 - 0.05), R * (0.14 + 0.285 * i), 0), {R * 0.09, R * 0.27, R * (B[2] - 0.1)}, sk);
  }
  box(k.sink("lining"), shift(m, 0, R * 0.52, 0), {R * (B[0] - 0.16), R * 0.1, R * (B[2] - 0.14)}, sk);
  for (int x : {-1, 1}) for (int z : {-1, 1}) {
    box(k.sink("iron"), shift(m, x * R * (B[0] / 2 - 0.09), R * 0.43, z * R * (B[2] / 2 + 0.005)), {R * 0.22, R * 0.9, R * 0.05}, sk);
    box(k.sink("iron"), shift(m, x * R * (B[0] / 2 + 0.005), R * 0.43, z * R * (B[2] / 2 - 0.09)), {R * 0.05, R * 0.9, R * 0.22}, sk);
    for (double y : {0.12, 0.44, 0.76}) k.bead("gold", P(x * (B[0] / 2 - 0.09), y, z * (B[2] / 2 + 0.035)), R * 0.045, sk, {.rows = 4, .cols = 6});
  }
  // the lid, half a barrel, open; its hinge at the back
  const Mat4 L = shift(m, 0, R * 0.87, -R * B[2] / 2, -38);
  const auto still = [&](const Vec3&) { return sk; };
  const auto arch = [&](double r, double x0, double x1, std::string_view ch) {
    for (int inn : {0, 1}) {
      const double q = r - inn * R * 0.08;
      sheet(k.sink(ch), 1, 12, [&](double u, double v, Vec3& p) { const double e = u * PI; p.set(lerp(x0, x1, v) * R, sin(e) * q * 0.82, R * B[2] / 2 - cos(e) * q).applyMatrix4(L); }, still,
        [&](const Vec3& p) { return Vec3(p.clone().sub(at3(L, 0, 0, R * B[2] / 2)).setX(0).multiplyScalar(inn ? -1 : 1)); });
    }
  };
  arch((R * B[2]) / 2, -B[0] / 2, B[0] / 2, "wood");
  for (double x : {-0.62, 0.0, 0.62}) {
    arch((R * (B[2] + 0.07)) / 2, x - 0.09, x + 0.09, "iron");
    for (double f : {0.18, 0.5, 0.82}) k.bead("gold", at3(L, x * R, sin(f * PI) * R * (B[2] + 0.1) * 0.41, R * B[2] / 2 - cos(f * PI) * R * (B[2] + 0.1) * 0.5), R * 0.045, sk, {.rows = 4, .cols = 6});
  }
  for (int g : {1, -1}) for (int o : {0, 1}) sheet(k.sink("wood"), 1, 12, [&](double u, double v, Vec3& p) {
    const double e = u * PI, q = ((R * B[2]) / 2) * (1 - 0.02 * o) * v;
    p.set(g * R * (B[0] / 2 - 0.06 * o), sin(e) * q * 0.82, R * B[2] / 2 - cos(e) * q).applyMatrix4(L);
  }, still, Vec3(o ? -g : g, 0, 0));
  // the edge of the lid, the lock plate, a hasp that hangs
  const Vec3 corners[] = {at3(L, -B[0] / 2 * R, 0 * R, 0 * R), at3(L, -B[0] / 2 * R, 0 * R, B[2] * R), at3(L, B[0] / 2 * R, 0 * R, B[2] * R), at3(L, B[0] / 2 * R, 0 * R, 0 * R)};
  List<Vec3> edge;
  for (int i = 1; i < 4; i++) for (double f : {0.03, 0.97}) edge.push_back(corners[i - 1].clone().lerp(corners[i], f));
  k.cord("iron", edge, R * 0.035, sk, {.cols = 5});
  box(k.sink("gold"), shift(m, 0, R * 0.62, R * (B[2] / 2 + 0.03)), {R * 0.32, R * 0.36, R * 0.05}, sk);
  k.bead("iron", P(0, 0.66, B[2] / 2 + 0.06), {R * 0.05, R * 0.05, R * 0.02}, sk, {.rows = 4, .cols = 7});
  box(k.sink("iron"), shift(m, 0, R * 0.56, R * (B[2] / 2 + 0.06)), {R * 0.03, R * 0.1, R * 0.02}, sk);
  // what is in it: a heap of coins, a goblet, stones, pearls that hang out over the front
  for (int i = 0; i < 46; i++) {
    const double u = hash(i * 1.7) * 2 - 1, v = hash(i * 2.9 + 1) * 2 - 1, y = 0.62 + 0.36 * (1 - u * u) * (1 - 0.6 * v * v) * (0.75 + 0.25 * hash(i * 5));
    cyl(k.sink("gold"), shift(m, u * R * 0.58, R * y, v * R * 0.36, 60 * (hash(i * 3.1) - 0.5), 0, 70 * (hash(i * 4.7) - 0.5)), R * 0.105, R * 0.105, R * 0.03, sk, 9);
  }
  const Mat4 G = shift(m, R * 0.36, R * 0.86, R * 0.05, 18, 0, -24);
  lathe(k.sink("gold"), times(R, {{0.15, 0}, {0.13, 0.03}, {0.035, 0.07}, {0.035, 0.2}, {0.13, 0.28}, {0.18, 0.42}, {0.19, 0.55}, {0.165, 0.55}, {0.14, 0.4}, {0, 0.32}}), G, sk, {.cols = 12});
  k.bead("ruby", at3(G, 0, R * 0.42, R * 0.18), R * 0.05, sk, {.rows = 4, .cols = 6});
  k.bead("ruby", P(-0.32, 0.98, 0.12), R * 0.1, sk, {.rows = 3, .cols = 6});
  k.bead("ruby", P(0.02, 1.03, 0.2), R * 0.075, sk, {.rows = 3, .cols = 6});
  const Curve way = curve({P(-0.4, 0.92, 0.1), P(-0.36, 0.94, 0.42), P(-0.34, 0.82, 0.6), P(-0.28, 0.5, 0.63), P(-0.16, 0.38, 0.65), P(-0.04, 0.5, 0.65), P(0.04, 0.8, 0.62), P(0.1, 0.95, 0.4)});
  for (int i = 0; i <= 22; i++) k.bead("pearl", way(i / 22.0), R * 0.052, sk, {.rows = 5, .cols = 7});
}

void lantern(Kit& k) {
  const Shape& s = shape(k.traits);
  const Anchor& a = k.need("tail");
  const double R = clamp(s.span * 0.055, 0.017, 0.036);
  const Skin sk = k.on(a.bone);
  const auto wrap = k.strap("strap", a.at, a.ahead, {.wide = R * 1.0, .thick = R * 0.16, .skin = [&](const Vec3&) { return sk; }});
  Vec3 low = wrap[0].p;
  for (const RingPoint& e : wrap) if (e.p.y < low.y) low = e.p;
  const Vec3 c = low.clone().add(Vec3(0, -R * 0.35, 0));
  buckle(k, "brass", wrap[size_t(round(double(wrap.size()) * 0.27))], R * 0.7, Vec3(0, 1, 0), sk);
  k.cord("brass", filled(13, [&](int i) { const double q = (i / 12.0) * TAU; return Vec3(low.clone().add(Vec3(sin(q) * R * 0.24, -R * 0.12 - cos(q) * R * 0.24, 0))); }), R * 0.06, sk, {.cols = 5});
  chain(k, "iron", filled(2, [&](int i) { return RingPoint{c.clone().add(Vec3(0, -R * 0.75 * i, 0)), Vec3(0, 0, 1)}; }), R * 0.13, sk);
  const Mat4 m = Mat4().setPosition(c.x, c.y - R * 3.6, c.z);
  hoop(k, "brass", shift(m, 0, R * 2.72, 0, 90), R * 0.2, 0, R * 0.05, sk);
  lathe(k.sink("iron"), times(R, {{0.95, 1.86}, {1.02, 1.92}, {0.8, 2.12}, {0.36, 2.34}, {0.3, 2.5}, {0.12, 2.58}, {0, 2.58}}), m, sk, {.cols = 14});
  lathe(k.sink("iron"), times(R, {{0, -0.14}, {0.7, -0.14}, {0.86, -0.04}, {0.92, 0.12}, {0.84, 0.24}, {0, 0.26}}), m, sk, {.cols = 14});
  lathe(k.sink("glass"), times(R, {{0.68, 0.24}, {0.82, 0.7}, {0.82, 1.3}, {0.68, 1.86}}), m, sk, {.cols = 14});
  for (int i = 0; i < 6; i++) {
    const double q = (i / 6.0) * TAU + 0.26;
    const auto w = [&](double y, double r) { return at3(m, cos(q) * R * r, y * R, sin(q) * R * r); };
    k.cord("iron", {w(0.2, 0.82), w(0.7, 0.92), w(1.3, 0.92), w(1.88, 0.84)}, R * 0.055, sk, {.cols = 5});
  }
  hoop(k, "brass", m, R * 0.95, R * 1.0, R * 0.05, sk);
  hoop(k, "brass", m, R * 0.98, R * 1.88, R * 0.07, sk);
  lathe(k.sink("brass"), times(R, {{0.36, 0.24}, {0.34, 0.42}, {0.16, 0.5}, {0.1, 0.64}, {0, 0.64}}), m, sk, {.cols = 10});
  lathe(k.sink("flame"), times(R, {{0.05, 0.6}, {0.2, 0.76}, {0.22, 0.94}, {0.12, 1.22}, {0, 1.5}}), m, sk, {.cols = 10, .warp = [&](Vec3& p, double, int) { p.x += 0.12 * R * sin((p.y / R) * 4); }});
}

List<WearDef> wardrobe() {
  const ChannelLook GOLD{"metal", "#d2a64a"};
  return {
    {.id = "ray-rug", .label = "Flying carpet", .about = "Woven for a sultan who was promised it would fly. It does, but only here.", .slot = "body",
     .channels = {{"field", {"knit", "#a8322f"}}, {"border", {"knit", "#27406a"}}, {"pale", {"knit", "#ecdcb0"}}, {"hem", {"cloth", "#d9a441"}}, {"fringe", {"hair", "#e8d6a6"}}}, .build = rug},
    {.id = "ray-fez", .label = "Fez", .about = "Red felt, a black tassel, and a star with one point too many. It came with the carpet.", .slot = "head",
     .channels = {{"felt", {"felt", "#b3262b"}}, {"band", {"cloth", "#7d1a20"}}, {"silk", {"hair", "#23232b"}}, {"gold", GOLD}}, .build = fez},
    {.id = "ray-glasses", .label = "Reading glasses", .about = "Swept up at the corners, with stones, on a string of pearls. For the small print on wrecks.", .slot = "face",
     .channels = {{"frame", {"plastic", "#8c2f58"}}, {"glass", {"glass", "#cfeaf0", 0.3}}, {"stone", {"glow", "#f3f7ff"}}, {"pearl", {"plastic", "#f4ecdf"}}, {"gold", GOLD}}, .build = glasses},
    {.id = "ray-lei", .label = "Garland", .about = "Hibiscus and leaves, laid about its shoulders by an island that likes it.", .slot = "neck",
     .channels = {{"red", {"cloth", "#d94a56"}}, {"pale", {"cloth", "#f7efe2"}}, {"yellow", {"cloth", "#f0b13a"}}, {"leaf", {"cloth", "#4f8a44"}}, {"string", {"cloth", "#7a6a3f"}}}, .build = lei},
    {.id = "ray-chest", .label = "Treasure chest", .about = "Strapped on from front to back, because there is no other way round a ray. The lid never did shut.", .slot = "back",
     .channels = {{"wood", {"leather", "#7a5231"}}, {"iron", {"metal", "#4a5054"}}, {"strap", {"leather", "#5b3a2a"}}, {"thread", {"cloth", "#d8bf8c"}}, {"gold", GOLD}, {"pearl", {"plastic", "#f4ecdf"}}, {"ruby", {"glow", "#ff5a6a"}}, {"lining", {"cloth", "#7b2234"}}}, .build = chest},
    {.id = "ray-lantern", .label = "Stern lantern", .about = "Hung on its tail so that nobody runs into it from behind.", .slot = "tail",
     .channels = {{"iron", {"metal", "#3f474b"}}, {"brass", GOLD}, {"glass", {"glass", "#ffe9b0", 0.35}}, {"flame", {"glow", "#ffc04a"}}, {"strap", {"leather", "#5a3b28"}}}, .build = lantern},
  };
}

// ---- the animal -------------------------------------------------------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const Shape& s = shape(t);
  Skel sk = swimmer(s.joints);
  for (const Fin& f : s.fins) addFin(sk, f);
  sk.kept.set<Beat>(s.b.beat);
  sk.bone("Sand", "Body", {0, -0.004, (s.lead(0) + s.trail(0)) / 2});
  if (t.options["build"] == "plate") sk.bone("Spark", "Body", {0.05, 0, 0.05}).bone("Spark2", "Body", {-0.05, 0, 0.02});
  return sk;
}

/** The plate goes with its three chains of bones, more and more of it the further out; the lower lip goes with the jaw. */
void weights(Kit& k, const Shape& s) {
  Flesh& f = k.flesh;
  std::array<std::array<int, 9>, 2> B;
  for (int i = 0; i < 2; i++) for (int c = 0; c < 3; c++) for (int j = 0; j < 3; j++) B[i][c * 3 + j] = k.skel.index[(i ? "Right" : "Left") + finBone(s.wing, c, j)];
  f.weighBy = [&f, s, B, J = k.skel.index["Jaw"]](double x, double y, double z, const Forms& list, bool trunkOnly) {
    Weighed r = f.ownWeigh(x, y, z, list, trunkOnly);
    const auto less = [&](double by) { for (float& w : r.skin) w = float(w * (1 - by)); };
    const auto more = [&](int bone, double w) { r.skin[bone] = float(r.skin[bone] + w); };
    const bool trunk = r.form && r.form->part == "trunk", wing = r.form && r.form->part == "Wing";
    const double a = abs(x), jaw = (*s.joints.jaw)[1];
    // the lower lip
    if (trunk && z > jaw - 0.02) {
      const V3& m = s.mouth;
      const double d = s.b.mouth.front ? (y < m[1] + 0.002 ? smoothstep(jaw - 0.02, jaw + 0.035, z) * smoothstep(s.wide * 1.25, s.wide * 0.85, a) : 0)
        : y < 0 && z < m[2] + 0.004 ? 1 - smoothstep(0.5, 1, hypot(x / (s.wide * 1.35), (z - m[2] + 0.012) / 0.034)) : 0;
      if (d > 0) less(d), more(J, d);
    }
    if (trunkOnly || (!wing && (!trunk || a < s.root))) return r;
    const OnWing at = onWing(s, x, z);
    const double v = at.v;
    double go = smoothstep(0, 0.17, v);
    if (wing) {
      const Weighed body = f.ownWeigh(x, y, z, list, true);
      if (body.form) r.skin = body.skin;
      else r.skin.fill(0), go = 1;
    }
    if (go <= 0) return r;
    less(go);
    // (where the plate runs out to a point one chain has all of it, or the three would crumple it)
    const double A = a / s.span, narrow = clamp((1.7 * (s.lead(A) - s.trail(A))) / (s.lead(0) - s.trail(0)) - 0.12, 0, 1), q = clamp((0.5 + (at.f - 0.5) * narrow) * 3 - 0.5, 0, 2);
    const int c0 = min(1, toInt(floor(q)));
    const double t = smoothstep(0, 1, q - c0), j1 = smoothstep(0.33 - 0.17, 0.33 + 0.17, v), j2 = smoothstep(0.66 - 0.17, 0.66 + 0.17, v);
    const auto chain = [&](int c, double w) {
      const int* own = &B[x > 0 ? 0 : 1][c * 3];
      more(own[0], go * w * (1 - j1));
      more(own[1], go * w * j1 * (1 - j2));
      more(own[2], go * w * j1 * j2);
    };
    chain(c0, 1 - t);
    chain(c0 + 1, t);
    return r;
  };
}
void flesh(Kit& k) {
  Shape& s = shape(k.traits);
  Flesh& f = k.flesh;
  const Build& b = s.b;
  const Hull& h = s.h;
  const V3& eye = s.eye;
  const double er = s.er;
  V3& m = s.mouth;
  const int n = 7;
  f.cell = 0.0138;
  f.tube({.part = "trunk", .bones = along(k), .keys = h.keys(14), .k = 0.03});
  // the plate, from tip to tip
  const auto key = [&](double i) {
    const double v = min(1, abs(i) / n), c = s.lead(v) - s.trail(v);
    const auto P = [&](double w) { return Vec3(w * s.span, s.mid(w), (s.lead(w) + s.trail(w)) / 2); };
    const Vec3 way = P(min(1, v + 0.04)).sub(P(max(0, v - 0.04))).normalize(), p = P(v);
    return TubeKey{{p.x * sign(i), p.y, p.z}, {max(s.thick(1), (c / 2) * sqrt(max(0.1, 1 - pow(v ? way.z : 0, 2)))), s.thick(v)}};
  };
  // (in two halves that lie over each other in the middle, each in two lengths: what is far from a point costs it nothing)
  f.limb("Wing", 0.05, [&] {
    for (double x : {1, -1}) for (const auto& part : {std::array{-1, 4}, std::array{3, n}})
      f.tube({.part = "Wing", .bones = {"Body"}, .keys = filled(part[1] - part[0] + 1, [&](int i) { return key(x * (part[0] + i)); }), .k = 0.002, .side = {0, 0, 1}, .e = 2.5, .cap = 0.8});
  });
  for (const Fin& q : s.fins) if (q.name != "Wing") {
    const bool horn = q.name == "Horn";
    finFlesh(k, q, {.thick = horn ? V2{0.017, 0.0105} : startsWith(q.name, "Tail") ? V2{0.0135, 0.0088} : V2{0.014, 0.0088}, .k = horn ? 0.026 : 0.024, .n = horn ? 7 : 5});
  }
  if (b.saw) {
    const double w = (*b.saw)[1], z = h.nose(), l = s.snout, y = h.at(z).y - 0.001;
    f.tube({.part = "saw", .bones = {"Head"}, .keys = mapped(List<V3>{{-0.04, 1.35, 0.017}, {0.03, 1.02, 0.0125}, {l * 0.5, 0.86, 0.0105}, {l * 0.92, 0.7, 0.0098}, {l, 0.5, 0.0092}}, [&](const V3& q) { return TubeKey{{0, y, z + q[0]}, {w * q[1], q[2]}}; }), .k = 0.03, .e = 2.6});
  }
  // where the belly's skin is, for all that is cut into it
  const auto low = [&](double x, double z) {
    const auto p = f.hit({x, -0.2, z}, {0, 1, 0}, 0.3);
    return p ? p->y : h.at(z).y - h.at(z).down;
  };
  if (!b.mouth.front) m[1] = low(0, m[2]);
  s.gills = filled(5, [&](int i) {
    const double z = lerp(b.gills[0], b.gills[1], i / 4.0), x = h.at(z).w * lerp(0.82, 0.52, i / 4.0);
    return mapped(List<double>{-0.5, 0, 0.5}, [&](double q) { const double X = x + q * 0.026, zz = z + 0.007 * (1 - 4 * q * q) - 0.006 * q; return V3{X, low(X, zz), zz}; });
  });
  s.nose = mapped(List<V2>{{s.wide * 0.6, m[2] + 0.034}, {s.wide * 0.92, m[2] + 0.024}}, [&](const V2& q) { return V3{q[0], low(q[0], q[1]), q[1]}; });
  const List<double> five{-1, -0.5, 0, 0.5, 1};
  const auto lipY = mapped(five, [&](double x) { return low(x * s.wide, m[2] + 0.012 * x * x - 0.004); });
  s.grin = mapped(five, [&](double x, int i) { return V3{x * s.wide, lipY[i] + 0.001, m[2] + 0.012 * x * x - 0.004}; });
  // eyes on hills, with the hole they breathe through behind them
  f.both([&] {
    const double ex = eye[0], ey = eye[1], ez = eye[2];
    f.ball({.part = "trunk", .bone = "Head", .at = {ex * 0.93, ey - er * 0.55, ez - er * 0.35}, .r = {er * 1.25, er * (s.top() ? 1.35 : 1.15), er * 1.9}, .k = 0.03});
    f.tube({.part = "trunk", .bones = {"Head"}, .keys = {{{ex * 0.9, ey + er * 0.35, ez + er * 1.5}, er * 0.24}, {{ex * 0.96, ey + er * 0.98, ez + er * 0.1}, er * 0.42}, {{ex * 0.9, ey + er * 0.35, ez - er * 1.7}, er * 0.24}}, .k = 0.012});
    f.dig({.cut = "socket", .at = {ex + er * 0.24, ey + (s.top() ? er * 0.14 : 0), ez}, .r = er * 0.98, .k = 0.005});
    if (s.top()) {
      const double x = ex * 0.94, z = ez - er * 2.6;
      const auto skin = f.hit({x, 0.25, z}, {0, -1, 0}, 0.3);
      const double y = skin ? skin->y : ey;
      f.dig({.cut = "hole", .k = 0.005, .keys = {{{x - er * 0.3, y + 0.002, z + er * 0.35}, er * 0.36}, {{x + er * 0.3, y - 0.003, z - er * 0.4}, er * 0.3}}});
    }
  });
  // the mouth: a letter box in front, or a small grin underneath with two nostrils that everybody takes for its eyes
  if (b.mouth.front) {
    f.crease(mapped(five, [&](double x) { return V3{x * s.wide, m[1] + 0.022 - 0.004 * x * x, m[2] - 0.004 - 0.01 * x * x}; }), 0.011, -0.005);
    f.dig({.cut = "mouth", .k = 0.006, .keys = mapped(List<double>{-1, -0.6, 0, 0.6, 1}, [&](double x) { return TubeKey{{x * s.wide * 0.94, m[1] - 0.004 * x * x, m[2] - 0.006 - 0.008 * x * x}, {0.052, abs(x) == 1 ? 0.0062 : 0.0098}}; }), .side = {0, 0, 1}});
  } else {
    f.ball({.part = "trunk", .bone = "Jaw", .at = {0, m[1] + 0.004, m[2] - 0.022}, .r = {s.wide * 0.95, 0.011, 0.018}, .k = 0.016});
    f.dig({.cut = "mouth", .k = 0.004, .keys = mapped(five, [&](double x, int i) { return TubeKey{{x * s.wide, lipY[i] + 0.001, m[2] + 0.012 * x * x - 0.004}, abs(x) == 1 ? 0.0055 : 0.0085}; })});
    f.both([&] { f.dig({.cut = "nostril", .k = 0.004, .keys = {{s.nose[0], 0.0078}, {s.nose[1], 0.0062}}}); });
  }
  // five slits on each side of the belly, and the ribs of the shoulder girdle on top
  f.both([&] { for (const auto& g : s.gills) f.crease(g, 0.0072, 0.0075); });
  f.crease({h.top(lerp(b.head, eye[2], 0.4)), h.top(0.02), h.top(-0.12), h.top(b.tail.z)}, 0.014, -0.0042, "trunk");
  f.both([&] {
    const Outline e = h.at(0.08);
    f.crease(mapped(List<double>{0.32, 0.6, 1.05, 1.6}, [&](double x, int i) { const double X = x * e.w, v = X / s.span; return V3{X, s.mid(v) + max(s.thick(v) * 0.8, e.up * sqrt(max(0, 1 - x * x))), 0.11 - 0.02 * i}; }), 0.022, 0.0035);
  });
  f.finer('y', -0.026 + min(0, b.tip), 0.026 + max(0, b.tip), 1.45);
  f.finer('z', b.head + 0.02, h.snout() + (b.horns ? 0.2 : s.snout) + 0.01, 1.4);
  f.finer('z', h.end() - 0.2, s.trail(0) - 0.05, 1.5);
  if (!b.mouth.front) {
    f.finer('z', m[2] - 0.028, m[2] + 0.034, 1.9);
    f.finer('x', -s.wide - 0.012, s.wide + 0.012, 1.5);
  }
  weights(k, s);
}

/** What the paint of every pattern goes by: the place, its colours, and which part of the body it is on. */
struct Coat {
  Spot& p;
  const Traits& t;
  const Shape& s;
  const RGB &coat, &dark, &light, &mark;
  /** How far to the side; blots; a little unevenness for an edge; how near it is to the plate's rim. */
  double a, n, wild, rim;
  bool tail;
};
void shoulders(const Coat& c) {
  const auto& [p, t, s, coat, dark, light, mark, a, n, wild, rim, tail] = c;
  p.mix(dark, 0.55 * edge(n, 0.52, 0.04)).mix(dark, 0.5 * rim);
  // two white wedges over the shoulders, their points towards the middle
  const double x = a / s.span, front = lerp(0.2, 0.165, x * 2), back = 0.055 + 0.13 * smoothstep(0.02, 0.4, x) - 0.35 * max(0, x - 0.36);
  p.mix(light, 0.95 * edge(p.z + wild * 0.05, min(front - 0.002, back + 0.012), 0.014) * (1 - edge(p.z + wild * 0.04, front + 0.01 - 0.42 * max(0, x - 0.12), 0.012)) * edge(x, 0.045 + wild * 0.05, 0.02) * (1 - edge(x, 0.47 + wild * 0.2, 0.05)) * (p.part == "Horn" ? 0 : 1));
  if (p.z < s.trail(0) + 0.09 && !tail) p.mix(mark, 0.35 * edge(noise(p.x, p.y, p.z, 0.03, 4), 0.62, 0.05));
}
void sandy(const Coat& c) {
  const auto& [p, t, s, coat, dark, light, mark, a, n, wild, rim, tail] = c;
  // a net of darker veins, freckles, and paler blots
  const double w = abs(noise(p.x, p.y, p.z, 0.06, t.seed + 3) - 0.5);
  p.mix(mark, 0.65 * edge(n, 0.55, 0.05)).mix(dark, 0.42 * (1 - edge(w, 0.045, 0.035))).mix(dark, 0.7 * spots(p, 0.026, 0.2, t.seed)).mix(dark, 0.45 * rim);
  if (tail) p.mix(dark, 0.8 * edge(sin((p.z / 0.055) * PI), 0.1, 0.2));
}
void bluespots(const Coat& c) {
  const auto& [p, t, s, coat, dark, light, mark, a, n, wild, rim, tail] = c;
  p.mix(dark, 0.35 * edge(n, 0.56, 0.05));
  const Cell q = cells(p.x, p.y * 0.4, p.z, 0.062, t.seed, 0.75);
  const double r = 0.2 + 0.13 * q.id;
  p.mix(dark, 0.8 * (1 - edge(q.d, r + 0.1, 0.05))).mix(mark, 1 - edge(q.d, r, 0.04));
  if (rim > 0) p.mix(mark, 0.85 * rim * edge(noise(p.x, 0, p.z, 0.03, 2), 0.35, 0.1));
  const Outline e = s.h.at(p.z);
  if (tail) p.set(coat).mix(mark, 1 - edge(abs((p.y - e.y) / e.up), 0.45, 0.1));
}
void rings(const Coat& c) {
  const auto& [p, t, s, coat, dark, light, mark, a, n, wild, rim, tail] = c;
  p.mix(dark, 0.6 * edge(n, 0.5, 0.05));
  // the further back the wider: dots, then rings
  const double big = smoothstep(0.26, -0.12, p.z), r = lerp(0.2, 0.33, big), on = p.z < s.eye[2] + 0.03 && !tail ? 1 : 0;
  const Cell q = cells(p.x, p.y * 0.4, p.z, lerp(0.034, 0.066, big), t.seed, 0.7);
  p.mix(mark, on * (1 - edge(q.d, r, 0.05))).mix(coat, on * 0.95 * (1 - edge(q.d, r - 0.13, 0.05)) * (big > 0.45 && q.id > 0.3 ? 1 : 0));
  if (tail) p.mix(dark, 0.9);
}
void marbled(const Coat& c) {
  const auto& [p, t, s, coat, dark, light, mark, a, n, wild, rim, tail] = c;
  const double w = abs(cloud(p.x, p.y, p.z, 0.07, t.seed + 5) - 0.5);
  p.mix(mark, 0.8 * (1 - edge(w, 0.04, 0.02))).mix(dark, 0.75 * edge(n, 0.57, 0.03)).mix(dark, 0.5 * spots(p, 0.02, 0.2, t.seed)).mix(dark, 0.4 * rim);
}
void rows(const Coat& c) {
  const auto& [p, t, s, coat, dark, light, mark, a, n, wild, rim, tail] = c;
  p.mix(dark, 0.35 * edge(n, 0.55, 0.05));
  const double side = round((a - 0.012) / 0.034), q = mod(mod(p.z / 0.036 + side * 0.5, 1) + 1, 1) - 0.5, d = hypot(q * 0.036, a - 0.012 - side * 0.034);
  p.mix(dark, 0.6 * (1 - edge(d, 0.0105, 0.003))).mix(mark, 1 - edge(d, 0.0075, 0.0022));
}
void plain(const Coat& c) {
  const auto& [p, t, s, coat, dark, light, mark, a, n, wild, rim, tail] = c;
  p.mix(mark, 0.4 * edge(n, 0.56, 0.05)).mix(dark, 0.3 * edge(cloud(p.x, p.y, p.z, 0.05, 7), 0.6, 0.04)).mix(dark, 0.35 * rim);
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Shape& s = shape(t);
  const Build& b = s.b;
  const V3 &eye = s.eye, &m = s.mouth;
  const Str& pat = t.pattern;
  const RGB &coat = c["coat"], &dark = c["dark"], &light = c["light"];
  const auto [f, v] = onWing(s, p.x, p.z);
  const bool wing = p.part == "Wing", trunk = p.part == "trunk", saw = p.part == "saw", horn = p.part == "Horn", fin = !trunk && !wing && !saw, tail = p.z < b.tail.z - 0.02;
  const double a = abs(p.x), n = cloud(p.x, p.y, p.z, 0.08, t.seed), wild = (noise(p.x, p.y, p.z, 0.05, t.seed) - 0.5) * 0.3;
  // what is under the edge of the plate, or of the body where the plate ends
  const Outline e = s.h.at(p.z);
  const double under = fin ? (1 - edge(p.ny, -0.3 + wild, 0.25)) * (horn ? 1 - edge(p.s, 0.72, 0.1) : 1)
    : tail || saw ? 1 - edge((p.y - e.y) / max(0.006, e.down), -0.45 + wild, 0.15)
    : 1 - edge((p.y - (wing ? s.mid(a / s.span) : e.y)) / 0.008 + wild * 2, -0.1, 0.35);
  const double rim = wing || trunk ? edge(max(v, abs(f - 0.5) * 2 * (v > 0 ? 1 : 0)), 0.93, 0.08) : 0;
  p.set(coat);
  const Coat w{p, t, s, coat, dark, light, c["mark"], a, n, wild, rim, tail};
  if (pat == "shoulders") shoulders(w);
  else if (pat == "sandy") sandy(w);
  else if (pat == "bluespots") bluespots(w);
  else if (pat == "rings") rings(w);
  else if (pat == "marbled") marbled(w);
  else if (pat == "rows") rows(w);
  else plain(w);
  if (fin && !horn) p.mix(dark, 0.5 * edge(p.s, 0.66 + wild, 0.1));
  if (horn && pat == "shoulders") p.mix(dark, 0.6).mix(light, 0.9 * edge(-p.nx * sign(p.x), 0.1 + wild, 0.2) * (1 - edge(p.s, 0.66 + wild, 0.1)));
  // underneath: pale, with a dark hem and blots by which each is known
  if (under > 0) {
    RGB q = light;
    const auto mix = [&](const RGB& o, double k) { for (int i = 0; i < 3; i++) q[i] += (o[i] - q[i]) * clamp(k, 0, 1); };
    mix(coat, 0.16 * edge(n, 0.55, 0.06));
    if (pat == "shoulders") {
      mix(dark, 0.85 * edge(v, 0.7 + wild * 0.5, 0.12));
      mix(dark, 0.9 * spots(p, 0.05, 0.22, t.seed + 2) * (p.z < 0.06 ? 1 : 0) * (1 - edge(v, 0.4, 0.1)));
    } else mix(coat, 0.75 * edge(max(v, (f - 0.5) * 2 * (v > 0 ? 1 : 0)), 0.84 + wild * 0.4, 0.08));
    if (tail) mix(coat, 0.6);
    p.mix(q, under);
    if (!fin) for (const auto& g : s.gills) p.tone(1 - 0.62 * (1 - edge(p.from(g, true), 0.0042, 0.003)) * under);
  }
  // the middle line and the shoulders, in ink; thorns' feet; the pen
  if (!under && !fin && p.z < b.head) p.tone(1 - 0.22 * (1 - edge(a, 0.004 + 0.006 * noise(0, 0, p.z, 0.03, 5), 0.004)) * edge(noise(0, 0, p.z, 0.02, 8), 0.3, 0.1));
  if (wing && under < 0.5) {
    const double r = v * 9 + f * 2.4, line = abs(mod(mod(r, 1) + 1, 1) - 0.5);
    p.tone(1 - 0.11 * edge(v, 0.16, 0.1) * (1 - edge(line, 0.09, 0.07)) * edge(f, 0.12, 0.1) * edge(noise(p.x, 0, p.z, 0.07, 6), 0.4, 0.1));
  }
  p.tone(1 - 0.16 * strokes(p, 0.09, 0.022, 0.2, 3) * (1 - under));
  if (!under && !tail) p.mix(light, 0.3 * (1 - edge(abs(a - e.w * (0.52 + 0.06 * sin(p.z * 20))), 0.0042 * smoothstep(0.45, 0.7, noise(0, 0, p.z, 0.05, 11)), 0.004)) * (p.z < b.head && p.z > b.tail.z ? 1 : 0));
  // (by where they are, not by triangles: the edge of a mouth is a line)
  p.cut = {};
  if (b.mouth.front) {
    const double x = p.x / s.wide, d = abs(p.y - m[1] + 0.004 * x * x), tall = 0.0098 + 0.0006 - 0.0036 * smoothstep(0.6, 1, abs(x)), on = horn ? 0 : (1 - edge(d, tall, 0.0012)) * (1 - edge(abs(x), 0.985, 0.012)) * edge(p.z, m[2] - 0.075, 0.004);
    p.tone(1 - (horn ? 0 : 0.78) * (1 - edge(d, tall + 0.0034, 0.0012)) * (1 - edge(abs(x), 1.03, 0.012)) * edge(p.z, m[2] - 0.02, 0.004)).mix(c["mouth"], on).tone(1 - 0.75 * on * smoothstep(m[2] + 0.012, m[2] - 0.028, p.z));
  } else if (!s.grin.empty() && p.ny < 0.6 && p.y < 0.01 && p.z > b.head - 0.02) {
    const double d = p.from(s.grin, false), q = p.from(s.nose, true);
    p.mix(dark, 0.85 * (1 - edge(d, 0.0122, 0.0012))).mix(c["mouth"], 1 - edge(d, 0.0089, 0.0008)).tone(1 - 0.55 * (1 - edge(d, 0.0085, 0.0006)) * edge(p.y, lerp(s.grin[2][1], s.grin[0][1], pow(p.x / s.wide, 2)) + 0.004, 0.003));
    p.mix(dark, 1 - edge(q, 0.0098, 0.001)).tone(1 - 0.5 * (1 - edge(q, 0.0075, 0.001)));
  }
  p.tone(1 - 0.65 * max(p.near(eye, s.er * 1.25, 0.12), p.near({-eye[0], eye[1], eye[2]}, s.er * 1.25, 0.12)));
}

/** One or two spears on the root of the whip, saw-edged. */
void stings(Kit& k, const Shape& s) {
  const double z = lerp(s.b.tail.z, s.h.end(), s.b.sting), L = 0.12;
  struct Spear { double behind, l, x; };
  for (const Spear& o : {Spear{0, 1, 0.003}, Spear{0.03, 0.72, -0.003}}) {
    const V3 q = s.h.top(z - o.behind, 0.001);
    const Skin skin = k.skinAt(v3(q));
    const auto at = [&](double f) { return Vec3(o.x + o.x * f, q[1] + 0.002 + 0.02 * sin(f * 1.5) * o.l, q[2] - f * L * o.l); };
    k.spike("sting", {at(0), at(0.5), at(1)}, 0.0066, skin, {.tip = 0.05, .cols = 7, .flat = 0.6, .up = {0, 1, 0}, .steps = 6});
    for (int i = 1; i < 8; i++) for (int g : {1, -1}) {
      const Vec3 e = at(i / 9.0);
      const double w = 0.0056 * (1 - i / 11.0);
      k.spike("sting", {e.clone().add(Vec3(g * w * 0.4, 0, -0.002)), e.clone().add(Vec3(g * w * 1.7, 0, 0.004))}, w * 0.55, skin, {.tip = 0.1, .cols = 5, .steps = 2});
    }
  }
}
/** How high its back is at a place, by its outlines alone. */
double roof(const Shape& s, double x, double z) {
  const double v = abs(x) / s.span, l = s.lead(v), t = s.trail(v), g = abs((2 * (l - z)) / max(1e-4, l - t) - 1);
  const Outline e = s.h.at(z);
  const double u = abs(x) / e.w;
  return max(v < 1 && g < 1 ? s.mid(v) + s.thick(v) * pow(1 - pow(g, 2.5), 0.4) : -0.02, u < 1 && z < s.h.nose() && z > s.h.end() ? e.y + e.up * sqrt(1 - u * u) : -0.02);
}
/** The sand it lies under, forty times smaller than it is heaped up: over all of it but its eyes. */
void sand(Kit& k, const Shape& s) {
  const V3 o = k.j("Sand");
  const Skin skin = k.on("Sand");
  const int rows = 12, cols = 48;
  const double zm = o[2];
  Floats P, H;
  for (int i = 0; i <= rows; i++) for (int j = 0; j < cols; j++) {
    const double a = (double(j) / cols) * TAU, c = cos(a), d = sin(a), f = double(i) / rows;
    // (out to a little beyond the edge of the plate)
    double R = 0.05;
    for (double r = 0.05; r < s.span * 1.05; r += 0.01) { const double v = abs(r * c) / s.span, z = zm + r * d; if (v <= 1 && z < s.lead(v) + 0.002 && z > s.trail(v) - 0.002) R = r; }
    R = (R + 0.055) * (1 + 0.05 * sin(a * 5 + 1) + 0.035 * sin(a * 11));
    const double r = R * pow(f, 0.75), x = r * c, z = zm + r * d;
    double hill = -INF;
    for (double u : {-0.03, 0.0, 0.03}) hill = max(hill, roof(s, x + u, z), roof(s, x, z + u));
    const double e = s.top() ? smoothstep(3.4, 1.6, hypot(abs(x) - s.eye[0], z - s.eye[2]) / s.er) : 0;
    const double y = f >= 0.99 ? -0.055 : min(e > 0 ? lerp(hill + 0.02, s.eye[1] - s.er * 0.3, e) : 9, hill + 0.02 + 0.016 * (noise(x, 0, z, 0.05, 3) - 0.4));
    put(P, {o[0] + (x - o[0]) / 40, o[1] + (y - o[1]) / 40, o[2] + (z - o[2]) / 40});
    put(H, {c * f * 0.4, 1, d * f * 0.4});
  }
  addGrid(k.sink("sand"), rows + 1, cols, P, [&](int, int) -> const Skin& { return skin; }, {.closed = true, .hint = &H});
  for (int i = 0; i < 26; i++) {
    const double a = hash(i) * TAU, r = s.span * (0.75 + 0.5 * hash(i * 3.1)), q = 0.006 + 0.009 * hash(i * 7.7);
    k.bead("grit", {o[0] + (cos(a) * r) / 40, o[1] + (0.05 * hash(i * 1.7) - 0.035) / 40, o[2] + (sin(a) * r * 0.75) / 40}, q / 40, skin, {.rows = 4, .cols = 6});
  }
}
/** Lightning, small enough to be hidden in its body. */
void sparks(Kit& k, const Shape& s, std::string_view bone) {
  const Vec3 o = v3(k.j(bone));
  const Skin skin = k.on(bone);
  const int seed = int(bone.size());
  for (int i = 0; i < 6; i++) {
    const double a = (i / 6.0) * TAU + seed;
    sweep(k.sink("spark"), filled(7, [&](int j) {
      const double r = s.span * (0.45 + 0.17 * j), w = a + (hash(i * 7 + j * 3 + seed) - 0.5) * 0.45;
      return Vec3(o.clone().add(Vec3(cos(w) * r, 0.03 + (hash(i * 5 + j + seed) - 0.5) * 0.16, sin(w) * r).multiplyScalar(1 / 40.0)));
    }), [](double f) { return Girth((0.0075 * (1 - 0.8 * f)) / 40); }, skin, {.cols = 4, .caps = true});
  }
}

void parts(Kit& k) {
  const Shape& s = shape(k.traits);
  const Build& b = s.b;
  const Hull& h = s.h;
  const bool top = s.top();
  k.eye({.at = s.eye, .r = s.er, .dir = b.eye.dir, .iris = 0.86, .pupil = top ? 0.62 : 0.6, .shape = top ? "bar" : "round", .lid = b.eye.lid, .slant = 4, .rim = 0.28});
  if (b.saw) {
    const double z = h.nose(), l = s.snout, y = h.at(z).y - 0.001;
    const int n = 19;
    k.sides([&](int sd) {
      for (int i = 0; i < n; i++) {
        const double f = 0.08 + (0.88 * i) / (n - 1), q = z + l * f, L = lerp(0.016, 0.024, sin(f * 2.6)), w = (*b.saw)[1] * lerp(1.02, 0.72, f);
        k.spike("sting", {{sd * (w - 0.006), y, q}, {sd * (w + L * 0.6), y, q + 0.002}, {sd * (w + L), y, q + 0.0035}}, 0.0048, k.on("Head"), {.tip = 0.25, .cols = 6, .steps = 3});
      }
    });
  }
  if (b.sting) stings(k, s);
  if (k.b("thorns") > 0) {
    // a row down the back, bigger over the shoulders
    const int n = toInt(round(16 * k.b("thorns"))) + 3;
    for (int i = 0; i < n; i++) {
      const double z = lerp(0.07, h.end() * 0.62, double(i) / (n - 1)), L = 0.015 * (z > -0.15 ? 1 : 0.75) * (i % 2 ? 0.8 : 1);
      const V3 q = h.top(z);
      k.spike("sting", {{0, q[1] - 0.004, z + 0.004}, {0, q[1] + L * 0.6, z}, {0, q[1] + L, z - L * 0.7}}, 0.0062, k.skinAt(v3(q)), {.tip = 0.15, .cols = 6, .steps = 3});
    }
  }
  // (it has no neck: a collar goes round the root of its tail, where no fin is in the way)
  double collar = s.trail(0) - 0.03;
  const auto finned = [&](const Fin& q) {
    if (q.role != "back") return false;
    const double z0 = q.lines[0].front()[2], z1 = q.lines[0].back()[2];
    return abs(collar - (z0 + z1) / 2) < abs(z0 - z1) / 2 + 0.014;
  };
  for (int i = 0; i < 30 && std::any_of(s.fins.begin(), s.fins.end(), finned); i++) collar -= 0.008;
  places(k, h, {.hat = top ? s.eye[2] - s.er * 0.4 : s.eye[2] - 0.02, .collar = collar, .girth = -0.06, .saddle = 0.01, .tail = min(collar - 0.03, lerp(b.tail.z, h.end(), 0.16))});
  Anchor &neck = k.anchors["neck"], &hat = k.anchors["hat"];
  neck.bone = "Tail1";
  neck.r = max(0.036, neck.r);
  hat.r = max(0.04, hat.r * 0.62);
  if (b.saw) k.anchor("nose", {.bone = "Head", .at = {0, h.at(h.nose()).y, h.nose() + s.snout}, .up = {0, 0.3, 1}, .ahead = {0, 0, 1}, .r = 0.02});
  sand(k, s);
  if (k.skel.has("Spark")) for (const char* n : {"Spark", "Spark2"}) sparks(k, s, n);
}

SpeciesDef ray() {
  return {
    .id = "ray",
    .label = "Ray",
    .about = "It does not swim, it flies: mantas and stingrays, and their cousins with a saw or two hundred volts.",
    .group = "water",
    .plan = "swimmer",
    .scale = 1.7,
    .sliders = {
      {"span", {"Wings", 0.75, 1.3}},
      {"bulk", {"Bulk", 0.75, 1.35}},
      {"tail", {"Tail", 0.5, 1.5}},
      {"eyes", {"Eyes", 0.7, 1.7}},
      {"horns", {"Paddles", 0.5, 1.6}},
      {"snout", {"Saw", 0.6, 1.4}},
      {"thorns", {"Thorns", 0, 1, 0}},
    },
    .options = {{"build", {"Build", mapped(BUILDS(), [](const auto& e) { return e.first; })}}},
    .patterns = {"shoulders", "sandy", "bluespots", "rings", "marbled", "rows", "plain"},
    .colors = {{"coat", "#2f3a49"}, {"dark", "#191f29"}, {"light", "#eef0ea"}, {"mark", "#cfd6da"}, {"eyes", "#3b2c1e"}, {"mouth", "#a4545b"}, {"gum", "#d79a99"}, {"sting", "#e8dcc0"}, {"sand", "#d8c08e"}},
    .breeds = {
      {"manta", {.label = "Manta", .about = "A black cloak with a white collar, and the biggest brain of all fish."}},
      {"stingray", {.label = "Stingray", .about = "A kite the colour of the sand it lies in. It would rather not use the thing on its tail.", .size = 0.55, .body = {{"thorns", 0.5}}, .options = {{"build", "kite"}}, .pattern = "sandy", .colors = {{"coat", "#a98f68"}, {"dark", "#6b5640"}, {"light", "#f2ead6"}, {"mark", "#cdb88c"}, {"eyes", "#c99a3a"}}, .manner = {.tempo = 1.05}}},
      {"bluespotted", {.label = "Blue-spotted ray", .about = "Small, round, golden, and dotted as if somebody had an ocean left over.", .size = 0.34, .body = {{"eyes", 1.1}}, .options = {{"build", "round"}}, .pattern = "bluespots", .colors = {{"coat", "#c79a4a"}, {"dark", "#7d5a2c"}, {"light", "#f7efdc"}, {"mark", "#2f93dd"}, {"eyes", "#e8b02c"}}, .manner = {.tempo = 1.2}}},
      {"eagle", {.label = "Spotted eagle ray", .about = "A bird's wings, a duck's bill, a cheetah's coat and a tail twice as long as itself.", .size = 0.95, .options = {{"build", "eagle"}}, .pattern = "rings", .colors = {{"coat", "#2b3444"}, {"dark", "#161c28"}, {"light", "#f4f3ec"}, {"mark", "#f2f2ea"}, {"eyes", "#2f2418"}}, .manner = {.tempo = 1.08}}},
      {"electric", {.label = "Electric ray", .about = "Soft, slow, round as a plate. Do not pick it up.", .size = 0.42, .body = {{"eyes", 0.9}}, .options = {{"build", "plate"}}, .pattern = "marbled", .colors = {{"coat", "#9a6a48"}, {"dark", "#4f3223"}, {"light", "#f0dfc4"}, {"mark", "#d6ab74"}, {"eyes", "#1f1a16"}}, .manner = {.tempo = 0.85}}},
      {"sawfish", {.label = "Sawfish", .about = "A ray that was going to be a shark, and then found a use for its nose.", .size = 1.9, .options = {{"build", "saw"}}, .pattern = "plain", .colors = {{"coat", "#93866a"}, {"dark", "#5a5140"}, {"light", "#efe9d6"}, {"mark", "#b5a987"}, {"eyes", "#c8a23c"}}, .manner = {.tempo = 0.9}}},
      {"guitarfish", {.label = "Guitarfish", .about = "A shovel in front, a shark behind, and white dots all along.", .size = 0.8, .body = {{"thorns", 1}}, .options = {{"build", "shovel"}}, .pattern = "rows", .colors = {{"coat", "#8a8467"}, {"dark", "#4e4a3a"}, {"light", "#f3eedd"}, {"mark", "#eeeadb"}, {"eyes", "#b9912f"}}}},
      {"butterfly", {.label = "Butterfly ray", .about = "Nothing but wings, and hardly any tail to steer them by.", .size = 0.6, .options = {{"build", "leaf"}}, .pattern = "sandy", .colors = {{"coat", "#8d8f7a"}, {"dark", "#54584a"}, {"light", "#f3efe2"}, {"mark", "#c9c8ae"}, {"eyes", "#6d5a2c"}}, .manner = {.tempo = 1.1}}},
    },
    .skeleton = skeleton,
    .jawOpen = 0,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"sting", {"plastic", "sting"}}, {"sand", {"felt", "sand"}}, {"grit", {.kind = "felt", .color = "sand", .ink = false}}, {"spark", {.kind = "glow", .color = "#bff3ff", .ink = false}}},
    .fine = [](double, double, double z, Kit& k) { const Shape& s = shape(k.traits); return z > s.b.head ? 1.7 : z < s.trail(0) - 0.05 ? 1.4 : 1.0; },
    .gaits = {{"swim", {.time = 1.7, .stride = 0.95}}, {"swimfast", {.time = 0.85, .stride = 1.15}}},
    .clips = clips(),
    .wear = listOf<WearDef>(wardrobe(), swimwear("ray", {"fish-bow"})),
    .bare = {"feet"},
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_ray() {
  bring_animals_clips_swimmer();
  animals::registerSpecies(animals::ray());
}
}  // namespace fx
