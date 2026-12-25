#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../clips/crawler.h"
#include "../crawlers.h"
#include "../insects.h"
#include "../kit.h"
#include "../paint.h"

namespace fx::animals {

namespace {

using namespace crawlers;
using namespace crawler_clips;
using insects::along, insects::basis, insects::bloom, insects::both, insects::clip, insects::daisy, insects::disc, insects::Frame, insects::frame, insects::Groove, insects::grooves, insects::hoop, insects::not_, insects::over, insects::plant, insects::plume, insects::ribbon, insects::spiral, insects::tie, insects::tuft, insects::venation, insects::Venation, insects::WingForm, insects::WingLayer, insects::WingMark, insects::WingPlan, insects::wingTint;
using Q = insects::WingSpot;

double body(const Traits& t, std::string_view n) { const double* v = t.body.find(n); return v ? *v : 1; }
bool caterpillar(const Traits& t) { return t.options["form"] == "caterpillar"; }
/** At rest its wings lie flat over it, as a moth's do. */
bool flatAt(const Rec<Str>& options) { return options["rest"] == "flat"; }
/** The measures that bones, flesh and wings have in common. */
struct Plan {
  double stout, h, long_;
  bool moth;
  double w;
  V3 chest;
  double y, hz, eye;
};
const Plan& plan(const Traits& t) {
  return t.kept.get<Plan>([&] {
    const double stout = body(t, "stout"), h = 0.062 * body(t, "head") * (1 + 0.12 * t.toon);
    return Plan{.stout = stout, .h = h, .long_ = body(t, "long"), .moth = t.options["feelers"] == "plume", .w = body(t, "wings"), .chest = {0.058 * stout, 0.066 * stout, 0.082 * (0.6 + 0.4 * stout)}, .y = 0.2, .hz = 0.075 * (0.6 + 0.4 * stout) + h * 0.72, .eye = h * 0.62 * body(t, "eyes")};
  });
}
CrawlerJoints worm(const Traits& t);
std::array<WingPlan, 2> shapes(const Traits& t);
CrawlerJoints bones(const Traits& t) {
  if (caterpillar(t)) return worm(t);
  const Plan& m = plan(t);
  const double h = m.h, hz = m.hz, y = m.y, eye = m.eye, w = m.w, stout = m.stout, f = body(t, "feelers");
  const auto H = [&](double x, double u, double z) { return V3{x * h, y + 0.018 + u * h, hz + z * h}; };
  const double z0 = -m.chest[2] * 0.82;
  const auto A = [&](double v, double u) { return YZ{y + u * pow(stout, 0.5), z0 - v * 0.33 * m.long_}; };
  const List<V3> fl = m.moth ? List<V3>{{0.36, 0.72, 0.3}, {0.95, 1.35, 0.95}, {1.75, 1.7, 1.45}, {2.5, 1.62, 1.75}} : List<V3>{{0.26, 0.78, 0.34}, {0.85, 1.9, 1.3}, {1.6, 2.95, 2.4}, {2.25, 3.5, 3.7}};
  const std::array<WingPlan, 2> both = shapes(t);
  return {
    .body = {y, 0}, .head = {y + 0.012, hz - h * 0.55}, .abdomen = {A(0, 0.0), A(0.24, 0.004), A(0.5, -0.004), A(0.76, -0.022), A(1, -0.045)},
    .eye = {h * 0.5 + eye * 0.14, y + 0.018 + h * 0.18, hz + h * 0.32},
    .feelers = mapped(fl, [&](const V3& q, int i) { return i ? H(lerp(fl[0][0], q[0], f), lerp(fl[0][1], q[1], f), lerp(fl[0][2], q[2], f)) : H(q[0], q[1], q[2]); }),
    .legs = {
      {.hip = {0.03 * stout, y - 0.045 * stout, 0.045}, .way = 50, .knee = {0.075, 0.215}, .ankle = {0.135, 0.065}, .foot = 0.19, .toe = 10},
      {.hip = {0.034 * stout, y - 0.05 * stout, 0.0}, .way = 2, .knee = {0.08, 0.22}, .ankle = {0.15, 0.065}, .foot = 0.205},
      {.hip = {0.032 * stout, y - 0.045 * stout, -0.045}, .way = -46, .knee = {0.085, 0.225}, .ankle = {0.165, 0.07}, .foot = 0.225, .toe = -8},
    },
    .wings = filled(2, [&](int i) {
      const WingPlan& p = both[i];
      const Vec3 a = Vec3(p.along).normalize();
      const auto at = [&](double u) { return Vec3(p.root).addScaledVector(a, u * w).toArray(); };
      return List<V3>{p.root, at(i ? 0.16 : 0.26), at(i ? 0.34 : 0.55)};
    }),
    .mouth = YZ{y + 0.018 - h * 0.55, hz + h * 0.75},
  };
}

// ---- the caterpillar ---------------------------------------------------------------------------------------------------------------------------
/** Where its feet are along it: three pairs with claws, four of suckers and the pair it holds on by. */
constexpr double FEET[]{0.31, 0.255, 0.2, -0.02, -0.11, -0.2, -0.29, -0.44};
constexpr double ROUND = 0.08;
/** The wave that carries it runs from its tail to its head: when a place of it comes down again. */
double down(double z) { return 0.72 * ((z + 0.44) / 0.75); }
CrawlerJoints worm(const Traits& t) {
  const double l = body(t, "long"), R = ROUND * body(t, "stout"), y = R + 0.034, h = 0.078 * body(t, "head") * (1 + 0.1 * t.toon), f = body(t, "feelers"), hz = 0.36 * l;
  return {
    .body = {y, 0.235 * l}, .head = {y + 0.012, hz - 0.02}, .abdomen = mapped(Doubles{0.145, 0.065, -0.015, -0.1, -0.19, -0.28, -0.37, -0.445, -0.52}, [&](double z) { return YZ{y, z * l}; }),
    .eye = {h * 0.6, y + 0.02 + h * 0.2, hz + h * 0.72}, .jaws = {{h * 0.3, y + 0.012 - h * 0.6, hz + h * 0.72}, {h * 0.05, y + 0.012 - h * 0.74, hz + h * 0.98}},
    .feelers = {{h * 0.45, y + h * 0.75, hz + h * 0.35}, {h * 0.45 + 0.055 * f, y + h * 0.75 + 0.1 * f, hz + h * 0.35 + 0.05 * f}, {h * 0.45 + 0.11 * f, y + h * 0.75 + 0.16 * f, hz + h * 0.35 + 0.15 * f}},
    .legs = filled(8, [&](int i) {
      const Str on = i < 3 ? Str("Body") : i < 7 ? "Abdomen" + std::to_string(i) : Str("Abdomen8");
      const double w = i < 3 ? 0.5 : 0.52;
      return CrawlLeg{.hip = {R * 0.1, y + R * 0.3, FEET[i] * l}, .way = i < 3 ? 14.0 : i == 7 ? -16.0 : 0.0, .knee = {R * 0.72, y - R * 0.1}, .ankle = {R * w + (i < 3 ? 0.022 : 0.014), 0.036}, .foot = R * w + (i < 3 ? 0.028 : 0.016), .on = on};
    }),
    .mouth = YZ{y + 0.012 - h * 0.66, hz + h * 0.85},
  };
}
/** Its back in humps as the wave goes along it, `u` in the stride; `much` of it. */
void hump(APose& p, const ClipContext& a, double u, double much = 1, std::string_view gait = "walk") {
  const Skel& s = p.skel;
  const double* own = a.body.find("long");
  const double l = own ? *own : 1, g = a.gaits[gait].down;
  List<Str> names{"Body"};
  names.insert(names.end(), s.roles.back.begin(), s.roles.back.end());
  Doubles z = mapped(names, [&](const Str& n) { return s.at[s.index[n]].z / l; });
  z.push_back(-0.52);
  const double A = 0.05 * much;
  const auto h = [&](double q) { const double v = u - down(q), at = v - floor(v), w = (at - g) / (1 - g); return w > 0 ? A * pow(sin(PI * w), 1.4) : 0; };
  const Doubles th = mapped(names, [&](const Str&, int i) { return (atan2(h(z[i]) - h(z[i + 1]), (z[i] - z[i + 1]) * l) * 180) / PI; });
  p.y += h(z[0]) / a.L;
  p.up += th[0] * 0.6;
  for (int i = 1; i < static_cast<int>(names.size()); i++) p.turn(names[i], -(th[i] - th[i - 1] * (i == 1 ? 0.6 : 1)));
}

// ---- the wings ---------------------------------------------------------------------------------------------------------------------------------
constexpr double TILT = 24;
struct Shape { List<YZ> front, back, end; Opt<V2> bays; };
const Named<std::array<Shape, 2>>& SHAPES() {
  static const Named<std::array<Shape, 2>> all{
    {"broad", {{
      {.front = {{0, 0.03}, {0.2, 0.15}, {0.42, 0.245}, {0.6, 0.265}}, .back = {{0, -0.03}, {0.2, -0.075}, {0.4, -0.115}}, .end = {{0.4, -0.115}, {0.5, 0.02}, {0.565, 0.15}, {0.6, 0.265}}, .bays = V2{7, 0.008}},
      {.front = {{0, 0.03}, {0.18, 0.04}, {0.37, -0.02}}, .back = {{0, -0.03}, {0.03, -0.2}, {0.075, -0.35}}, .end = {{0.075, -0.35}, {0.2, -0.395}, {0.33, -0.31}, {0.395, -0.17}, {0.37, -0.02}}, .bays = V2{7, 0.014}},
    }}},
    {"round", {{
      {.front = {{0, 0.03}, {0.2, 0.17}, {0.44, 0.26}, {0.63, 0.2}}, .back = {{0, -0.03}, {0.2, -0.08}, {0.41, -0.14}}, .end = {{0.41, -0.14}, {0.55, -0.05}, {0.635, 0.08}, {0.63, 0.2}}, .bays = V2{7, 0.006}},
      {.front = {{0, 0.03}, {0.2, 0.05}, {0.42, -0.02}}, .back = {{0, -0.03}, {0.02, -0.22}, {0.06, -0.41}}, .end = {{0.06, -0.41}, {0.2, -0.47}, {0.37, -0.37}, {0.46, -0.2}, {0.42, -0.02}}, .bays = V2{7, 0.02}},
    }}},
    {"tailed", {{
      {.front = {{0, 0.03}, {0.2, 0.15}, {0.42, 0.24}, {0.6, 0.24}}, .back = {{0, -0.03}, {0.2, -0.09}, {0.4, -0.14}}, .end = {{0.4, -0.14}, {0.51, 0.0}, {0.58, 0.13}, {0.6, 0.24}}, .bays = V2{7, 0.006}},
      {.front = {{0, 0.03}, {0.18, 0.03}, {0.36, -0.05}}, .back = {{0, -0.03}, {0.04, -0.18}, {0.085, -0.34}}, .end = {{0.085, -0.34}, {0.14, -0.41}, {0.19, -0.43}, {0.212, -0.52}, {0.222, -0.6}, {0.245, -0.635}, {0.268, -0.6}, {0.262, -0.52}, {0.262, -0.415}, {0.34, -0.34}, {0.395, -0.2}, {0.36, -0.05}}, .bays = V2{9, 0.01}},
    }}},
    {"narrow", {{
      {.front = {{0, 0.03}, {0.22, 0.13}, {0.46, 0.2}, {0.66, 0.17}}, .back = {{0, -0.03}, {0.2, -0.05}, {0.4, -0.08}}, .end = {{0.4, -0.08}, {0.54, 0.0}, {0.64, 0.085}, {0.66, 0.17}}},
      {.front = {{0, 0.03}, {0.18, 0.03}, {0.36, -0.04}}, .back = {{0, -0.03}, {0.04, -0.12}, {0.1, -0.24}}, .end = {{0.1, -0.24}, {0.2, -0.27}, {0.32, -0.2}, {0.375, -0.12}, {0.36, -0.04}}},
    }}},
    {"hawk", {{
      {.front = {{0, 0.035}, {0.22, 0.14}, {0.48, 0.17}, {0.72, 0.08}}, .back = {{0, -0.035}, {0.14, -0.1}, {0.27, -0.2}}, .end = {{0.27, -0.2}, {0.42, -0.13}, {0.6, -0.03}, {0.72, 0.08}}},
      {.front = {{0, 0.03}, {0.16, 0.0}, {0.33, -0.11}}, .back = {{0, -0.03}, {0.03, -0.14}, {0.07, -0.25}}, .end = {{0.07, -0.25}, {0.17, -0.3}, {0.28, -0.24}, {0.34, -0.17}, {0.33, -0.11}}, .bays = V2{6, 0.008}},
    }}},
    {"delta", {{
      {.front = {{0, 0.04}, {0.2, 0.14}, {0.42, 0.17}, {0.6, 0.1}}, .back = {{0, -0.04}, {0.14, -0.13}, {0.28, -0.23}}, .end = {{0.28, -0.23}, {0.43, -0.18}, {0.56, -0.06}, {0.6, 0.1}}, .bays = V2{8, 0.007}},
      {.front = {{0, 0.03}, {0.17, 0.0}, {0.34, -0.1}}, .back = {{0, -0.03}, {0.02, -0.18}, {0.06, -0.31}}, .end = {{0.06, -0.31}, {0.19, -0.37}, {0.32, -0.3}, {0.37, -0.2}, {0.34, -0.1}}, .bays = V2{6, 0.012}},
    }}},
    {"streamer", {{
      {.front = {{0, 0.035}, {0.2, 0.17}, {0.42, 0.26}, {0.6, 0.215}}, .back = {{0, -0.03}, {0.2, -0.08}, {0.38, -0.13}}, .end = {{0.38, -0.13}, {0.47, 0.0}, {0.52, 0.11}, {0.6, 0.215}}},
      {.front = {{0, 0.03}, {0.18, 0.03}, {0.34, -0.08}}, .back = {{0, -0.03}, {0.03, -0.18}, {0.06, -0.34}}, .end = {{0.06, -0.34}, {0.085, -0.47}, {0.11, -0.62}, {0.15, -0.78}, {0.215, -0.93}, {0.275, -0.98}, {0.275, -0.92}, {0.235, -0.8}, {0.205, -0.66}, {0.205, -0.52}, {0.255, -0.4}, {0.33, -0.25}, {0.34, -0.08}}},
    }}},
  };
  return all;
}
/** The plans of the fore and the hind wing: the sheet the design is laid out on. */
std::array<WingPlan, 2> shapes(const Traits& t) {
  const Plan& m = plan(t);
  const double w = m.w, y = m.y, c = cos((TILT * PI) / 180), u = sin((TILT * PI) / 180);
  const V3& chest = m.chest;
  const std::array<Shape, 2>* own = SHAPES().find(t.options["wing"]);
  const std::array<Shape, 2>& S = own ? *own : SHAPES().at("broad");
  const auto q = [&](const List<YZ>& p) { return mapped(p, [&](const YZ& e) { return YZ{e[0] * w, e[1] * w}; }); };
  const auto of = [&](const Shape& s, int i) {
    return WingPlan{.root = {chest[0] * 0.5, y + chest[1] * (i ? 0.7 : 0.82), i ? -chest[2] * 0.36 : chest[2] * 0.22}, .along = {c, u - (i ? 0.03 : 0), 0}, .ahead = {0, 0, 1}, .front = q(s.front), .back = q(s.back), .end = q(s.end), .bays = s.bays ? Opt<V2>(V2{(*s.bays)[0], (*s.bays)[1] * w}) : std::nullopt, .camber = 0.02 * w, .folds = V2{7, 0.0035}};
  };
  return {of(S[0], 0), of(S[1], 1)};
}
struct Design { Str ground; List<WingLayer> layers; Venation veins; double vein = 0; };
/** What is drawn all over it. */
double all() { return -1; }
/** A band across the wing at `at` (0 the root, 1 the edge), `half` wide in units, bent by `bend`. */
WingMark across(double at, double half, double long_, Fn<double(double s)> bend = [] { return 0.0; }) { return [=](const Q& q) { return abs(q.v - at - bend(q.s)) * long_ - half; }; }
template <class... L> void add(List<WingLayer>& l, L&&... more) { (l.push_back(std::forward<L>(more)), ...); }
using Lay = WingLayer;
const Doubles FORE() { return {0.14, 0.28, 0.42, 0.56, 0.7, 0.84}; }
const Doubles HIND() { return {0.1, 0.24, 0.38, 0.52, 0.66, 0.82}; }
struct Eyespot { double s, v, r; };
struct Oval { double s, v, a, b; };

// (each has the wing, how big it is, and whether it is the hind one)
/** Fire with black glazing bars, and two rows of white dots on the border. */
Design monarch(const WingForm& w, double z, bool hind) {
  const Venation V = hind ? venation(HIND(), {.lo = 0.34, .hi = 0.7, .to = 0.5}) : venation(FORE(), {.lo = 0.4, .hi = 0.78, .to = 0.54});
  List<WingLayer> l{{.on = "wing", .f = all, .tone = 1.18, .face = -1}};
  add(l, Lay{.on = "edge", .f = [=](const Q& q) { return q.rim - 0.056 * z; }}, Lay{.on = "edge", .f = [=](const Q& q) { return (hind ? q.aft : q.fore) - 0.016 * z; }});
  if (!hind) add(l, Lay{.on = "edge", .f = [=](const Q& q) { return (0.7 + 0.12 * (1 - q.s) - q.v) * 0.6 * z + max(0, 0.56 - q.s) * 0.9 * z; }});
  struct Dot { double v, r; };
  for (int k = 0; k < V.cells; k++) for (const Dot& e : {Dot{0.905, 0.0085}, Dot{0.955, 0.0072}}) for (const double d : {-0.24, 0.24}) { const Venation::Mid m = V.mid(k, e.v); add(l, Lay{.on = "spot", .f = disc(w, m.s + d * m.w, e.v, e.r * z)}); }
  if (!hind) for (const Oval& e : {Oval{0.66, 0.79, 0.026, 0.013}, Oval{0.8, 0.75, 0.03, 0.013}, Oval{0.91, 0.72, 0.024, 0.009}, Oval{0.74, 0.86, 0.013, 0.01}, Oval{0.88, 0.84, 0.015, 0.01}}) add(l, Lay{.on = "mark", .f = disc(w, e.s, e.v, V2{e.a * z, e.b * z}, 28)});
  return {.ground = "wing", .layers = l, .veins = V, .vein = 0.0052};
}
/** Blue that is only light, in a black frame; shut, it is dead leaves with eyes on them. */
Design morpho(const WingForm& w, double z, bool hind) {
  const Venation V = hind ? venation(HIND(), {.lo = 0.34, .hi = 0.7, .to = 0.42}) : venation(FORE(), {.lo = 0.4, .hi = 0.78, .to = 0.5});
  List<WingLayer> l{{.on = "wing", .f = [=](const Q& q) { return (q.v - 0.26) * 0.5 * z; }, .tone = 0.78}};
  add(l, Lay{.on = "mark", .f = across(hind ? 0.55 : 0.52, 0.075 * z, 0.55 * z, [](double s) { return 0.03 * cos(s * 9); })});
  // (rays of the deeper blue along the veins, so that it glitters)
  for (size_t i = 3; i < V.lines.size(); i++) add(l, Lay{.on = "wing", .f = [d = w.from(V.lines[i]), z](const Q& q) { return d(q) - 0.0085 * z * (1.3 - q.v); }, .tone = 0.9});
  add(l, Lay{.on = "edge", .f = [=](const Q& q) { return q.rim - (hind ? 0.045 : 0.034 + 0.075 * pow(q.s, 3)) * z; }}, Lay{.on = "edge", .f = [=](const Q& q) { return q.fore - (hind ? 0.014 : 0.015) * z; }});
  for (int k = 0; k < V.cells; k++) { const Venation::Mid m = V.mid(k, hind ? 0.935 : 0.95); add(l, Lay{.on = "spot", .f = disc(w, m.s, hind ? 0.935 : 0.95, (hind ? 0.0085 : 0.007) * z)}); }
  if (!hind) add(l, Lay{.on = "spot", .f = disc(w, 0.93, 0.66, V2{0.02 * z, 0.0095 * z}, 20)}, Lay{.on = "spot", .f = disc(w, 0.9, 0.86, 0.0125 * z)}, Lay{.on = "spot", .f = disc(w, 0.74, 0.88, 0.0095 * z)});
  for (WingLayer& g : l) g.face = 1;
  const List<Eyespot> eyes = hind ? List<Eyespot>{{0.2, 0.72, 0.036}, {0.47, 0.74, 0.045}, {0.84, 0.66, 0.058}} : List<Eyespot>{{0.3, 0.76, 0.045}, {0.56, 0.77, 0.034}, {0.8, 0.77, 0.042}};
  const auto wavy = [](double s) { return 0.05 * sin(s * 11); };
  add(l, Lay{.on = "under", .f = all, .face = -1}, Lay{.on = "under", .f = across(0.36, 0.045 * z, 0.55 * z, wavy), .tone = 0.68, .face = -1}, Lay{.on = "pale", .f = across(0.46, 0.006 * z, 0.55 * z, wavy), .face = -1}, Lay{.on = "under", .f = [=](const Q& q) { return q.rim - 0.04 * z; }, .tone = 0.62, .face = -1}, Lay{.on = "pale", .f = [=](const Q& q) { return abs(q.rim - 0.045 * z) - 0.005 * z; }, .face = -1});
  for (const Eyespot& e : eyes) add(l, Lay{.on = "edge", .f = disc(w, e.s, e.v, (e.r + 0.009) * z), .face = -1}, Lay{.on = "ring", .f = disc(w, e.s, e.v, e.r * z), .face = -1}, Lay{.on = "edge", .f = disc(w, e.s, e.v, e.r * 0.62 * z), .face = -1}, Lay{.on = "spot", .f = disc(w, e.s + 0.012, e.v - 0.02, e.r * 0.2 * z), .face = -1});
  return {.ground = "wing", .layers = l, .veins = V, .vein = 0.0026};
}
/** Butter with black leading, a blue border and a red eye by each tail. */
Design swallowtail(const WingForm& w, double z, bool hind) {
  const Venation V = hind ? venation({0.09, 0.2, 0.33, 0.62, 0.76, 0.88}, {.lo = 0.32, .hi = 0.72, .to = 0.45}) : venation(FORE(), {.lo = 0.4, .hi = 0.78, .to = 0.54});
  List<WingLayer> l;
  for (const List<YZ>& r : V.lines) add(l, Lay{.on = "edge", .f = [d = w.from(r), hind, z](const Q& q) { return d(q) - (hind ? 0.0035 : 0.0062) * z; }});
  if (hind) {
    add(l, Lay{.on = "edge", .f = [=](const Q& q) { return q.aft - (0.03 + 0.03 * q.v) * z; }}, Lay{.on = "edge", .f = [=](const Q& q) { return q.v * 0.5 * z - 0.05 * z; }}, Lay{.on = "edge", .f = [=](const Q& q) { return min(q.rim - 0.082 * z, (0.985 - q.v) * z); }});
    for (int k = 0; k < V.cells; k++) {
      const Venation::Mid m = V.mid(k, 0.8), o = V.mid(k, 0.935);
      if (k != 3) add(l, Lay{.on = "blue", .f = both(disc(w, m.s, 0.8, V2{0.028 * z, 0.024 * z}), [=](const Q& q) { return 0.045 * z - q.rim; })}, Lay{.on = "wing", .f = both(disc(w, o.s, 0.965, V2{0.026 * z, 0.0165 * z}), [=](const Q& q) { return 0.006 * z - q.rim; })});
    }
    add(l, Lay{.on = "edge", .f = disc(w, 0.1, 0.83, 0.05 * z)}, Lay{.on = "blue", .f = disc(w, 0.12, 0.8, 0.037 * z)}, Lay{.on = "ring", .f = both(disc(w, 0.075, 0.86, 0.034 * z), [=](const Q& q) { return 0.004 * z - q.rim; })});
  } else {
    add(l, Lay{.on = "edge", .f = [=](const Q& q) { return q.v * 0.6 * z - (0.13 + 0.06 * q.s) * z; }}, Lay{.on = "edge", .f = [=](const Q& q) { return q.fore - 0.012 * z; }}, Lay{.on = "edge", .f = [=](const Q& q) { return q.rim - 0.07 * z; }}, Lay{.on = "wing", .f = [=](const Q& q) { return abs(q.rim - 0.062 * z) - 0.0055 * z; }, .tone = 0.8});
    add(l, Lay{.on = "edge", .f = disc(w, 0.7, 0.4, V2{0.02 * z, 0.05 * z}, 30)}, Lay{.on = "edge", .f = disc(w, 0.72, 0.55, V2{0.017 * z, 0.05 * z}, 30)}, Lay{.on = "edge", .f = disc(w, 0.9, 0.7, V2{0.018 * z, 0.045 * z}, 30)});
    for (int k = 0; k < V.cells; k++) { const Venation::Mid o = V.mid(k, 0.93); add(l, Lay{.on = "wing", .f = disc(w, o.s, 0.94, V2{0.0085 * z, 0.024 * z}, 24)}); }
  }
  return {.ground = "wing", .layers = l, .veins = V, .vein = 0.0042};
}
Design peacock(const WingForm& w, double z, bool hind) {
  const Venation V = hind ? venation(HIND(), {.lo = 0.34, .hi = 0.7, .to = 0.46}) : venation(FORE(), {.lo = 0.4, .hi = 0.78, .to = 0.5});
  // the scorched leaf it is when it is shut, and over it what is on the upper side
  List<WingLayer> l{
    {.on = "under", .f = all, .face = -1},
    {.on = "under", .f = [](const Q& q) { return q.v - 0.52 - 0.05 * sin(q.s * 17); }, .tone = 0.72, .face = -1},
    {.on = "under", .f = [](const Q& q) { return abs(q.v - 0.56 - 0.05 * sin(q.s * 17)) - 0.014; }, .tone = 1.35, .face = -1},
    {.on = "under", .f = [](const Q& q) { return abs(q.v - 0.82 - 0.03 * sin(q.s * 23)) - 0.02; }, .tone = 0.6, .face = -1},
  };
  const size_t under = l.size();
  add(l, Lay{.on = "wing", .f = [=](const Q& q) { return (q.v - 0.24) * 0.5 * z; }, .tone = 0.8});
  add(l, Lay{.on = "edge", .f = [=](const Q& q) { return q.rim - 0.03 * z; }}, Lay{.on = "edge", .f = [=](const Q& q) { return abs(q.rim - 0.036 * z) - 0.005 * z; }, .tone = 1.6});
  if (hind) {
    const double s = 0.74, v = 0.7;
    add(l, Lay{.on = "pale", .f = disc(w, s, v, 0.1 * z)}, Lay{.on = "edge", .f = disc(w, s, v, 0.08 * z)}, Lay{.on = "blue", .f = both(disc(w, s, v, 0.056 * z), not_(disc(w, s + 0.03, v - 0.08, 0.034 * z)))}, Lay{.on = "pale", .f = disc(w, s - 0.05, v + 0.06, V2{0.02 * z, 0.008 * z}, 60)});
  } else {
    const double s = 0.8, v = 0.81;
    // along its front edge: black, yellow, black, and the eye itself
    add(l, Lay{.on = "mark", .f = [=](const Q& q) { return q.fore - 0.012 * z; }}, Lay{.on = "edge", .f = disc(w, 0.93, 0.32, V2{0.05 * z, 0.036 * z}, 28)}, Lay{.on = "mark", .f = disc(w, 0.91, 0.455, V2{0.034 * z, 0.042 * z}, 28)}, Lay{.on = "edge", .f = disc(w, 0.9, 0.58, V2{0.042 * z, 0.05 * z}, 28)});
    add(l, Lay{.on = "mark", .f = disc(w, s, v, 0.092 * z)}, Lay{.on = "edge", .f = disc(w, s, v, 0.076 * z)}, Lay{.on = "blue", .f = both(disc(w, s, v, 0.068 * z), [=](const Q& q) { return (v + 0.01 - q.v) * 0.6 * z; })}, Lay{.on = "wing", .f = disc(w, s, v - 0.015, 0.05 * z), .tone = 0.92});
    for (const Eyespot& e : {Eyespot{0.62, 0.93, 0.011}, Eyespot{0.52, 0.87, 0.0105}, Eyespot{0.4, 0.85, 0.01}, Eyespot{0.28, 0.86, 0.009}}) add(l, Lay{.on = "pale", .f = disc(w, e.s, e.v, e.r * z)});
  }
  for (size_t i = under; i < l.size(); i++) l[i].face = 1;
  return {.ground = "wing", .layers = l, .veins = V, .vein = 0.0028};
}
/** White as paper: a dipped corner and two ink blots. */
Design white(const WingForm& w, double z, bool hind) {
  const Venation V = hind ? venation(HIND(), {.lo = 0.34, .hi = 0.7, .to = 0.5}) : venation(FORE(), {.lo = 0.4, .hi = 0.78, .to = 0.54});
  List<WingLayer> l{{.on = "pale", .f = [=](const Q& q) { return (q.v - 0.17) * 0.5 * z; }}};
  if (hind) add(l, Lay{.on = "edge", .f = disc(w, 0.95, 0.66, V2{0.022 * z, 0.032 * z}, 10), .face = 1}, Lay{.on = "under", .f = all, .face = -1});
  else add(l, Lay{.on = "edge", .f = [=](const Q& q) { return 0.74 * z - (q.x * 0.9 + q.y * 1.35 + 0.02 * z * sin(q.s * 40)); }}, Lay{.on = "edge", .f = disc(w, 0.56, 0.7, V2{0.03 * z, 0.034 * z})}, Lay{.on = "edge", .f = disc(w, 0.2, 0.7, V2{0.03 * z, 0.032 * z})}, Lay{.on = "under", .f = [=](const Q& q) { return 0.72 * z - (q.x * 0.9 + q.y * 1.35); }, .face = -1});
  for (size_t i = 3; i < V.lines.size(); i++) add(l, Lay{.on = hind ? "under" : "pale", .f = [d = w.from(V.lines[i]), hind, z](const Q& q) { return d(q) - 0.0075 * z * (hind ? 1 : 1.2 - q.v); }, .tone = hind ? 0.8 : 1, .face = hind ? -1 : 0});
  return {.ground = "wing", .layers = l, .veins = V, .vein = 0.0028};
}
/** Windows with a frame round them. */
Design glasswing(const WingForm& w, double z, bool hind) {
  const Venation V = hind ? venation({0.12, 0.3, 0.48, 0.66, 0.84}, {.lo = 0.36, .hi = 0.72, .to = 0.46}) : venation({0.16, 0.32, 0.48, 0.64, 0.82}, {.lo = 0.4, .hi = 0.78, .to = 0.5});
  const auto bent = [](double s) { return 0.05 * (1 - s); };
  List<WingLayer> l{{.on = "", .f = [=](const Q& q) { return max((hind ? 0.036 : 0.044) * z - q.rim, 0.02 * z - q.fore, 0.014 * z - q.aft, 0.012 * z - hypot(q.x, q.y)); }, .sink = "pane"}};
  if (!hind) add(l, Lay{.on = "wing", .f = across(0.68, 0.05 * z, 0.62 * z, bent), .tone = 0.8}, Lay{.on = "spot", .f = both(across(0.655, 0.024 * z, 0.62 * z, bent), [=](const Q& q) { return (0.42 - q.s) * z; })});
  add(l, Lay{.on = "edge", .f = [=](const Q& q) { return q.rim - 0.011 * z; }}, Lay{.on = "edge", .f = [=](const Q& q) { return q.fore - 0.007 * z; }});
  for (int k = 0; k < V.cells; k++) { const Venation::Mid m = V.mid(k, 0.94); add(l, Lay{.on = "spot", .f = disc(w, m.s, 0.945, 0.0075 * z)}); }
  return {.ground = "wing", .layers = l, .veins = V, .vein = 0.0036};
}
/** Chocolate marbled with cream over orange petticoats with blue spots. */
Design tiger(const WingForm& w, double z, bool hind) {
  const Venation V = hind ? venation(HIND(), {.lo = 0.34, .hi = 0.7, .to = 0.5}) : venation(FORE(), {.lo = 0.4, .hi = 0.78, .to = 0.54});
  List<WingLayer> l;
  if (hind) for (const Eyespot& e : {Eyespot{0.18, 0.55, 0.036}, Eyespot{0.3, 0.82, 0.042}, Eyespot{0.55, 0.5, 0.04}, Eyespot{0.58, 0.84, 0.045}, Eyespot{0.84, 0.78, 0.04}, Eyespot{0.87, 0.44, 0.03}}) add(l, Lay{.on = "edge", .f = disc(w, e.s, e.v, (e.r + 0.008) * z)}, Lay{.on = "blue", .f = disc(w, e.s, e.v, (e.r - 0.006) * z)});
  else {
    const List<List<YZ>> lines{{{1, 0.17}, {0.6, 0.24}, {0, 0.2}}, {{1, 0.42}, {0.62, 0.5}, {0.3, 0.4}, {0, 0.46}}, {{1, 0.7}, {0.72, 0.66}, {0.4, 0.78}, {0, 0.72}}, {{0.62, 0.5}, {0.72, 0.66}}, {{0.3, 0.4}, {0.4, 0.78}}, {{0.72, 0.66}, {0.8, 0.86}, {0.7, 1}}, {{0.4, 0.78}, {0.42, 0.9}, {0.3, 1}}, {{0.6, 0.24}, {0.62, 0.5}}};
    for (const List<YZ>& r : lines) add(l, Lay{.on = "pale", .f = [d = w.from(r), z](const Q& q) { return d(q) - 0.0135 * z * (0.8 + 0.4 * sin(q.x * 40 + q.y * 31)); }});
  }
  add(l, Lay{.on = hind ? "wing" : "pale", .f = [=](const Q& q) { return q.rim - 0.011 * z; }, .tone = hind ? 0.8 : 1});
  return {.ground = hind ? "wing" : "mark", .layers = l, .veins = V, .vein = 0.0024};
}
/** Pale green, with a wine-red front edge and four half shut eyes. */
Design luna(const WingForm& w, double z, bool hind) {
  const Venation V = hind ? venation({0.1, 0.26, 0.5, 0.74, 0.88}, {.lo = 0.34, .hi = 0.72, .to = 0.45}) : venation(FORE(), {.lo = 0.4, .hi = 0.78, .to = 0.5});
  const WingMark seam = hind ? WingMark([=](const Q& q) { return abs(q.rim - 0.034 * z) - 0.004 * z; }) : across(0.76, 0.0045 * z, 0.6 * z, [](double s) { return 0.012 * sin(s * 30); });
  List<WingLayer> l{{.on = "wing", .f = [=](const Q& q) { return (q.v - 0.3) * 0.5 * z; }, .tone = 1.12}, {.on = "pale", .f = [=](const Q& q) { return q.rim - 0.013 * z; }}, {.on = "wing", .f = seam, .tone = 0.86}};
  const double s = hind ? 0.72 : 0.74, v = hind ? 0.5 : 0.52;
  add(l, Lay{.on = "edge", .f = disc(w, s, v, V2{0.045 * z, 0.037 * z}, 30)}, Lay{.on = "mark", .f = disc(w, s - 0.012, v + 0.012, V2{0.037 * z, 0.029 * z}, 30)}, Lay{.on = "spot", .f = disc(w, s - 0.022, v + 0.02, V2{0.021 * z, 0.013 * z}, 30)});
  if (!hind) add(l, Lay{.on = "edge", .f = [d = w.from({{1, 0.4}, {0.88, 0.47}, {0.76, 0.51}}), z](const Q& q) { return d(q) - 0.006 * z; }}, Lay{.on = "edge", .f = [=](const Q& q) { return q.fore - 0.019 * z; }}, Lay{.on = "pale", .f = [=](const Q& q) { return abs(q.fore - 0.0205 * z) - 0.003 * z; }});
  return {.ground = "wing", .layers = l, .veins = V, .vein = 0.003};
}
/** Bark and moonlight in waves, over a yellow hind wing with two bands. */
Design deathshead(const WingForm& w, double z, bool hind) {
  const Venation V = hind ? venation(HIND(), {.lo = 0.34, .hi = 0.7, .to = 0.5}) : venation(FORE(), {.lo = 0.4, .hi = 0.78, .to = 0.5});
  const auto wavy = [](double n, double m) { return [=](double s) { return m * sin(s * n) + m * 0.5 * sin(s * n * 2.3 + 1); }; };
  List<WingLayer> l;
  if (hind) add(l, Lay{.on = "edge", .f = across(0.6, 0.017 * z, 0.33 * z, wavy(9, 0.03))}, Lay{.on = "edge", .f = across(0.84, 0.028 * z, 0.33 * z, wavy(12, 0.03))});
  else {
    add(l, Lay{.on = "mark", .f = across(0.24, 0.035 * z, 0.66 * z, wavy(12, 0.035))}, Lay{.on = "pale", .f = across(0.3, 0.006 * z, 0.66 * z, wavy(12, 0.035))}, Lay{.on = "edge", .f = across(0.5, 0.045 * z, 0.66 * z, wavy(15, 0.03)), .tone = 1.7}, Lay{.on = "pale", .f = across(0.66, 0.008 * z, 0.66 * z, wavy(18, 0.03))}, Lay{.on = "mark", .f = across(0.735, 0.03 * z, 0.66 * z, wavy(18, 0.03))}, Lay{.on = "edge", .f = across(0.88, 0.02 * z, 0.66 * z, wavy(26, 0.02)), .tone = 1.5}, Lay{.on = "pale", .f = disc(w, 0.66, 0.47, 0.0115 * z)});
    for (size_t i = 3; i < V.lines.size(); i++) add(l, Lay{.on = "mark", .f = both([d = w.from(V.lines[i]), z](const Q& q) { return d(q) - 0.0035 * z; }, [=](const Q& q) { return (0.72 - q.v) * z; })});
  }
  for (WingLayer& g : l) g.face = 1;
  add(l, Lay{.on = "wing", .f = all, .face = -1}, Lay{.on = "edge", .f = across(0.62, 0.012 * z, 0.5 * z, wavy(10, 0.03)), .tone = 1.6, .face = -1}, Lay{.on = "edge", .f = [=](const Q& q) { return q.rim - 0.05 * z; }, .tone = 1.6, .face = -1});
  return {.ground = hind ? "wing" : "edge", .layers = l, .veins = V, .vein = 0.0028};
}
using Draws = Design (*)(const WingForm& w, double z, bool hind);
Draws designOf(const Str& name) {
  static const Named<Draws> all{{"monarch", monarch}, {"morpho", morpho}, {"swallowtail", swallowtail}, {"peacock", peacock}, {"white", white}, {"glasswing", glasswing}, {"tiger", tiger}, {"luna", luna}, {"deathshead", deathshead}};
  const Draws* d = all.find(name);
  return d ? *d : monarch;
}

constexpr double BIG = 30;
V3 crawlerMouth(const Skel& s) { const V3 j = s.j("LeftJaw"); return {0, j[1], j[2]}; }
V3 tipOf(const Kit& k) { return onLegs(bones(k.traits), 1.3 * body(k.traits, "legs")).feelers[3]; }
void sweepTongue(Kit& k, const List<V3>& pts, const Fn<Skin(double f)>& skin) {
  sweep(k.sink("tongue"), mapped(pts, [](const V3& p) { return Vec3(p); }), [](double f) { return Girth(0.0068 * lerp(1.1, 0.6, f)); }, [&](const Vec3&, double f) { return skin(f); }, {.cols = k.n(7), .caps = true, .up = Vec3(1, 0, 0)});
}
void paintWings(Kit& k) {
  const Traits& t = k.traits;
  const double w = plan(t).w;
  const std::array<WingPlan, 2> S = shapes(t);
  for (int i = 0; i < 2; i++) {
    const WingForm form(S[i]);
    const Design d = designOf(t.options["design"])(form, w, i == 1);
    form.draw(k, {.bone = i ? "Hind" : "Wing", .tip = i ? "HindTip" : "WingTip", .fold = 0.55, .ground = d.ground, .layers = d.layers, .veins = d.veins.lines, .vein = "vein", .r = {d.vein * 0.7, d.vein}});
  }
}
void wormFlesh(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const double stout = body(t, "stout"), l = body(t, "long"), R = ROUND * stout, y = k.j("Body")[1], h = 0.078 * body(t, "head") * (1 + 0.1 * t.toon), hz = 0.36 * l;
  f.cell = 0.0105;
  List<Str> n{"Body"};
  n.insert(n.end(), k.skel.roles.back.begin(), k.skel.roles.back.end());
  const double z0 = 0.33 * l, z1 = -0.5 * l;
  constexpr int N = 11;
  // a string of soft beads
  f.tube({.part = "worm", .bones = n, .keys = filled(N * 2 + 1, [&](int i) { const double v = double(i) / (N * 2), z = lerp(z0, z1, v), end = min(1, 0.72 + 2.6 * v, 0.55 + 3.2 * (1 - v)), r = R * end * (i % 2 ? 1.045 : 0.945); return TubeKey{{0, y, z}, {r, r * 1.02, r * 0.94}}; }), .k = 0.012, .cap = 0.7});
  grooves(k, "worm", filled(N - 1, [&](int i) { return Groove{.y = y, .z = lerp(z0, z1, double(i + 1) / N), .w = R * 1.08, .up = R * 1.1, .down = R * 1.02}; }), 0.009, 0.0075);
  f.ball({.part = "head", .bone = "Head", .at = {0, y + 0.02, hz + h * 0.35}, .r = {h, h * 0.98, h * 0.86}, .k = 0.012});
  f.crease({{0, y + 0.02 + h * 1.0, hz + h * 0.3}, {0, y + 0.02 + h * 0.62, hz + h * 1.02}, {0, y + 0.01 + h * 0.1, hz + h * 1.24}}, 0.007, 0.006, "head");
  const V3 a = k.j("LeftJaw"), c{0.006, y + 0.012 - h * 0.74, hz + h * 0.98};
  f.both([&] { f.limb("jaw", 0.005, [&] { f.tube({.part = "jaw", .bones = {"LeftJaw"}, .keys = {{{a[0], a[1] + 0.004, a[2] - 0.008}, 0.015}, {c, thick(k, 0.007)}}, .k = 0.005}); }); });
  LegLook claw = LEGS().insect.by(0.015 * stout);
  claw.coxa = 0;
  const LegLook sucker{.r = 0.026 * stout, .femur = {{-0.2, 1}, {1, 1}}, .tibia = {{0, 1}, {1.02, 0.92}}, .foot = {{0, 0.9}, {0.6, 1.02}, {1, 1.0}}, .coxa = 0};
  legs(k, [&](int i) { return i < 3 ? claw : sucker; });
}
void leaf(Kit& k);
void wormParts(Kit& k) {
  const Traits& t = k.traits;
  const double h = 0.078 * body(t, "head") * (1 + 0.1 * t.toon), l = body(t, "long"), R = ROUND * body(t, "stout"), y = k.j("Body")[1], eyes = body(t, "eyes");
  k.anchor("eye", {.bone = "Head", .at = k.j("LeftEye"), .ahead = {0.55, 0.12, 0.85}, .r = h * 0.42 * eyes});
  k.eye({.at = k.j("LeftEye"), .r = (h * 0.42 * eyes) / (1 + 0.12 * t.toon), .dir = V3{0.55, 0.12, 0.85}, .iris = 0.72, .pupil = 0.6, .lid = 12, .rim = 0.14, .glint = 0.3});
  feelers(k, "feeler", {0.0085, 0.004}, {.pieces = 5, .knob = 0.12});
  // a second pair at its other end, to keep people guessing
  k.sides([&](int s, const Str&) { k.spike("feeler", {{0.03 * s, y + R * 0.8, -0.4 * l}, {0.055 * s, y + R * 1.5, -0.43 * l}, {0.075 * s, y + R * 2, -0.5 * l}}, 0.0085, k.on("Abdomen7"), {.tip = 0.4, .cols = 7}); });
  const double fur = body(t, "fur");
  if (fur > 1.02) tuft(k, [](const ShagAt& p) { return p.part == "worm" && p.n.y > -0.3 ? 1 : 0; }, {.len = 0.05 * (fur - 0.6), .wide = 0.008, .gap = 0.03, .rise = 0.8});
  const V3 m = k.j("Silk");
  k.cord("silk", {m, {m[0], m[1] + 0.02, m[2]}, {m[0], m[1] + 0.04, m[2]}}, 0.0035, k.on("Silk"), {.cols = 5});
  leaf(k);
  k.anchor("girth", {.bone = "Body", .at = {0, y, 0.2 * l}, .r = R});
  k.anchor("saddle", {.bone = "Body", .at = *k.flesh.hit({0, y, 0.2 * l}, {0, 1, 0}), .r = R});
  places(k, {});
}
/** The leaf it eats, on its edge before it: small until it is wanted. */
void leaf(Kit& k) {
  const Vec3 c(k.j("Leaf"));
  const double hz = k.j("Head")[2];
  const Skin s = k.on("Leaf");
  const Vec3 up(1, 0, 0);
  const auto P = [&](double y, double z, double x = 0) { return Vec3(x, y, z).sub(c).multiplyScalar(1 / BIG).add(c); };
  const List<Vec3> line{P(-0.01, hz + 0.34), P(0.1, hz + 0.27), P(0.23, hz + 0.2), P(0.34, hz + 0.22)};
  k.spike("stem", line, 0.1 / BIG, s, {.tip = 0.05, .cols = 10, .flat = 0.09, .up = up, .steps = 12});
  k.cord("silk", line, Girth(0.007 / BIG, 0.0105 / BIG), s, {.cols = 5, .up = up});
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
struct Spread { double back = 0; Opt<double> hind, hindBack; double flex = 0; int side = 0; };
/** The wings, all four: `up` degrees over level, `back` swept back; the hind ones may be said apart; `flex` bends their outer halves up. */
APose& spread(APose& p, double up, const Spread& o = {}) {
  const double back = o.back, hind = orElse(o.hind, up), hindBack = orElse(o.hindBack, back * 0.45), flex = o.flex;
  for (const int g : {1, -1}) {
    const Str n = g > 0 ? "Left" : "Right";
    if (!o.side || o.side == g) p.turn(n + "Wing", 0, back * g, (up - TILT) * g).turn(n + "Hind", 0, hindBack * g, (hind - TILT) * g).turn(n + "WingTip", 0, 0, flex * g).turn(n + "HindTip", 0, 0, flex * 0.8 * g);
  }
  return p;
}
/** Shut as this one shuts them (1): upright, back to back, or flat over its body like a roof; 0 spread as `open` says. */
APose& fold(APose& p, const A& a, double k, double open = 30, double flex = 0) {
  return flatAt(a.options) ? spread(p, lerp(open, 9, k), {.back = 50 * k, .hind = lerp(open, 3, k), .hindBack = 27 * k, .flex = flex}) : spread(p, lerp(open, 85, k), {.back = 6 * k, .hind = lerp(open, 87, k), .hindBack = 0.0, .flex = flex});
}
/** How far shut they are in the plan's clips. */
const Named<Of<double(double t, double u)>>& SHUT() {
  static const Named<Of<double(double t, double u)>> all{
    {"LookAround", [](double, double u) { return 0.62 + 0.08 * wave(u); }}, {"Alert", 0.8}, {"Walk", [](double, double u) { return 0.72 + 0.07 * wave(u * 2); }}, {"Run", [](double, double u) { return 0.4 + 0.22 * wave(u * 2); }}, {"WalkBack", 0.8}, {"TurnLeft", 0.66}, {"TurnRight", 0.66}, {"SideLeft", 0.66}, {"SideRight", 0.66}, {"Sneak", 0.98},
    {"SitDown", [](double t) { return lerp(0.6, 0.8, ramp(t, 0.1, 0.9)); }}, {"Sit", [](double, double u) { return 0.8 + 0.05 * wave(u); }}, {"StandUp", [](double t) { return lerp(0.8, 0.6, ramp(t, 0.1, 0.8)); }}, {"LieDown", [](double t) { return lerp(0.6, 1, ramp(t, 0.3, 1.3)); }}, {"Lie", [](double, double u) { return 1 - 0.05 * (1 + wave(u)); }}, {"FallAsleep", 1}, {"Sleep", 1}, {"GetUp", [](double t) { return lerp(1, 0.6, ramp(t, 0.3, 1.1)); }},
    {"EatStart", [](double t) { return lerp(0.6, 0.85, ramp(t, 0.1, 0.7)); }}, {"Eat", [](double, double u) { return 0.85 + 0.07 * wave(u); }}, {"EatEnd", [](double t) { return lerp(0.85, 0.6, ramp(t, 0.1, 0.7)); }}, {"Drink", [](double, double u) { return 0.85 + 0.07 * wave(u); }}, {"Groom", [](double, double u) { return 0.7 + 0.06 * wave(u); }},
    {"Scared", [](double t) { return 1 - 0.02 * (1 + wave(t * 12.5)); }}, {"Stretch", [](double t) { return 0.6 - 0.95 * hold(t, 0.2, 0.9, 1.4, 2.4); }}, {"ShakeOff", [](double t) { return 0.6 + 0.3 * hold(t, 0.1, 0.25, 0.9, 1.1) * wave(t * 7); }},
    {"Happy", [](double, double u) { return 0.42 + 0.42 * wave(u * 2 + 0.1); }}, {"Attack", [](double t) { return 0.6 + 0.35 * hold(t, 0, 0.26, 0.29, 0.4) - 0.7 * hold(t, 0.3, 0.44, 0.6, 1); }}, {"Hurt", [](double t) { return 0.6 - 0.6 * keys(t, {{0, 0}, {0.09, 1}, {0.3, 0.6}, {0.75, 0}}); }}, {"Jump", [](double t) { return 0.6 + 0.35 * hold(t, 0.1, 0.3, 0.34, 0.42) - 0.9 * hold(t, 0.38, 0.5, 0.56, 0.7) + 0.3 * hold(t, 0.62, 0.74, 0.78, 0.9) - 0.6 * hold(t, 0.84, 0.94, 1.0, 1.2); }},
  };
  return all;
}
void held(APose& p, double t, double u, const A& a, const Str& name) {
  if (!p.skel.has("LeftWing")) return;
  const Of<double(double, double)>* k = SHUT().find(name);
  fold(p, a, k ? (*k)(t, u) : 0.6);
}
/** One beat and all that goes with it: the body goes up as the wings go down. `b` rounds of the beat. */
void flap(APose& p, double b, double k = 1, double from = 78, double to = -20) {
  const double v = beatAt(b, 1), late = beatAt(b - 0.06, 1);
  spread(p, lerp(60, lerp(to, from, (v + 1) / 2), k), {.back = -7 * v * k, .hind = lerp(60, lerp(to + 4, from, (late + 1) / 2), k), .hindBack = 3 * v * k, .flex = 17 * k * wave(b)});
  p.y += 0.13 * k * wave(b - 0.12);
  p.up += 5 * k * wave(b - 0.2);
  tail(p, {.up = -9 * k * wave(b - 0.3), .curl = 5 * k * wave(b - 0.35)});
}
constexpr double HIGH = 2.3;
/** The legs that answer to a time of their own: which, and how far behind. */
struct Late { const char* leg; double d; };
/** In the air its legs are let go and trail. */
void trail(APose& p, double k, double n = 0) {
  constexpr double way[]{56, -20, -62}, up[]{-48, -62, -50}, far[]{0.5, 0.6, 0.76};
  for (const Late& e : {Late{"L", 0}, Late{"R", 5}}) for (int i = 0; i < 3; i++) point(p, e.leg + std::to_string(i + 1), k, {.way = way[i], .up = up[i] + e.d + 4 * n, .far = far[i]});
}
/** Its tongue rolled out, `k` of the way, and how it feels about at the end. */
void unroll(APose& p, double k, double probe = 0) { for (int i = 1; i <= 6; i++) p.turn("Tongue" + std::to_string(i), (i > 1 ? -92 : -34) * k + (i > 3 ? 7 * probe : 0)); }
void flapOver(APose& p, double b, double k);
void dead(APose& p, const A& a, double k, double shut);
const OwnClips& CLIPS() {
  static const OwnClips all{
    {"Idle", clip("Stand", "stand", 6, true, [](APose& p, double t, double u, const A& a) {
      fold(p, a, flatAt(a.options) ? 0.6 + 0.16 * wave(u) + 0.1 * hold(t, 3.8, 3.9, 3.95, 4.2) : 0.42 + 0.3 * wave(u) - 0.16 * hold(t, 4.6, 4.7, 4.74, 5.0), 28, 3 * wave(u - 0.2));
      p.x += 0.05 * wave(u);
      breathe(p, u * 3);
      fidget(p, u, 3);
      gaze(p, {.up = 4 * wave(u + 0.2), .left = 14 * hold(t, 0.8, 0.95, 2.3, 2.45) - 12 * hold(t, 3.6, 3.72, 4.9, 5.1), .tilt = 7 * hold(t, 3.8, 3.95, 4.8, 5)});
      tail(p, {.left = 3 * wave(u + 0.1), .curl = 4 * wave(u)});
      unroll(p, 0.09 * hold(t, 2.4, 2.6, 2.9, 3.2));
      tap(p, "R2", hold(t, 1.5, 1.6, 1.62, 1.74)).shift("L3", {.up = 0.3 * hold(t, 4.2, 4.3, 4.32, 4.44)});
      p.blink(blinks(t, 0.85, 3.65, 3.9, 5.5));
    })},
    {"Call", clip("Click its wings", "voice", 1.6, false, [](APose& p, double t, double, const A& a) {
      // snapped together over its back, twice and once more
      const auto c = [&](double s) { return hold(t, s, s + 0.09, s + 0.11, s + 0.26); };
      const double k = c(0.3) + c(0.62) + c(1.02), up = hold(t, 0, 0.2, 1.2, 1.55);
      if (flatAt(a.options)) spread(p, 10 + 24 * k, {.back = 34 - 40 * k, .hind = 6 + 20 * k, .hindBack = 20 - 22 * k});
      else spread(p, lerp(47, 88, k) - 6 * up);
      p.up += 6 * up - 5 * k;
      p.y += 0.1 * up - 0.08 * k;
      feel(p, {.up = 10 * up - 8 * k, .out = 8 * up});
      tail(p, {.up = -7 * up + 10 * k});
      gaze(p, {.up = 5 * up});
      p.blink(0.7 * k);
    }, {.marks = {{"call", 0.38}}})},
    {"Threaten", clip("Show its eyes", "fight", 2.4, true, [](APose& p, double t, double u, const A& a) {
      // the wings thrown open and drawn forward, shut a little, and thrown open again
      const double k = hold(t, 0, 0.12, 0.95, 1.2) + hold(t, 1.25, 1.37, 2.1, 2.4), v = 0.02 * wave(t * 10);
      fold(p, a, flatAt(a.options) ? 0.5 * (1 - k) : 0.62 * (1 - k) + v, 20);
      p.both("Wing", 0, -13 * k, 0).both("Hind", 0, -8 * k, 0);
      p.up -= 9 + 5 * k;
      p.y += 0.12 + 0.12 * k;
      p.z += 0.06 * k;
      p.left += 5 * wave(u);
      tail(p, {.up = 12 * k, .curl = 14});
      feel(p, {.up = -6, .out = 22 * k, .wave = 3, .at = u * 3});
      gaze(p, {.up = 12, .left = 8 * wave(u)});
      p.blink(0.24);
      breathe(p, u * 3, 0.6);
    })},
    {"Die", clip("Fall on its side", "fight", 2.2, false, [](APose& p, double t, double, const A& a) {
      const double k = keys(t, {{0.3, 0}, {0.8, 0.5}, {1.15, 1.04}, {1.26, 0.98}, {1.36, 1}}), flutter = hold(t, 0.05, 0.2, 0.6, 1.0), last = hold(t, 1.4, 1.52, 1.56, 1.9);
      dead(p, a, max(0, k), 0.6 - 0.4 * flutter * wave(t * 5) + 0.4 * ramp(t, 0.7, 1.2) - 0.35 * last);
      feel(p, {.up = 12 * hold(t, 0, 0.15, 0.4, 0.8), .out = 6 * k});
      p.blink(max(0.9 * hold(t, 0.02, 0.12, 0.2, 0.32), ramp(t, 1.5, 1.95)));
    }, {.tempo = false, .into = "Dead", .marks = {{"fall", 1.12}}})},
    {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const A& a) { dead(p, a, 1, 1); feel(p, {.out = 6}); p.blink(1); })},

    {"OpenWings", clip("Open its wings", "tricks", 3, false, [](APose& p, double t, double, const A& a) {
      const double k = keys(t, {{0, 0.52}, {0.35, 1}, {0.6, 1}, {1.05, -0.12}, {1.25, 0.02}, {1.4, 0}, {2.2, 0.02}, {2.8, 0.5}, {3, 0.52}});
      fold(p, a, flatAt(a.options) ? k * 1.15 : k * 0.84, 8, 10 * hold(t, 0.6, 0.8, 0.85, 1.05));
      p.up += 7 * hold(t, 0.8, 1.2, 1.9, 2.6);
      feel(p, {.up = 10 * hold(t, 0.8, 1.2, 1.9, 2.6), .out = 8 * hold(t, 0.8, 1.2, 1.9, 2.6)});
      tail(p, {.up = -5 * hold(t, 0.8, 1.2, 1.9, 2.6)});
      p.blink(blinks(t, 0.8, 2.3));
    })},
    {"TakeOff", clip("Take off", "air", 1.8, false, [](APose& p, double t, double, const A& a) {
      const double c = hold(t, 0.06, 0.34, 0.4, 0.55), k = ramp(t, 0.44, 1.78), n = ramp(t, 0.3, 0.44);
      // up against each other, and one great beat down
      if (n < 1) fold(p, a, (1 - n) * lerp(0.5, 1, ramp(t, 0.05, 0.34)), 78 * n + 28 * (1 - n));
      flapOver(p, (t - 0.42) * 3.6, n);
      p.y += -0.32 * c + HIGH * k;
      p.up += 18 * hold(t, 0.44, 0.6, 0.9, 1.4) + 12 * k - 5 * c;
      trail(p, ramp(t, 0.5, 0.8));
      feel(p, {.up = 10 * c, .out = 8 * k});
    }, {.tempo = false, .into = "Fly", .marks = {{"leave", 0.52}}})},
    {"Fly", clip("Fly", "air", 2, true, [](APose& p, double t, double u) {
      // never the same way for two beats together
      flap(p, t * 3 + 0.9);
      p.y += HIGH + 0.4 * wave(u);
      p.x += 0.36 * wave(u) - 0.14 * wave(u * 2);
      p.roll -= 9 * cos(TAU * u) - 5 * cos(TAU * u * 2) - 4;
      p.left += 6 * wave(u + 0.1) - 6 * wave(0.1);
      p.up += 12 + 5 * wave(u + 0.2) - 5 * wave(0.2);
      trail(p, 1, wave(t * 2));
      feel(p, {.out = 8, .wave = 5, .at = t * 2});
      gaze(p, {.up = -6, .left = 10 * wave(u)});
      p.blink(blinks(t, 0.6, 1.5));
    }, {.tempo = false, .speed = 7})},
    {"Hover", clip("Dance on the air", "air", 4, true, [](APose& p, double t, double u) {
      // round on the spot, up and down
      flap(p, t * 3 + 0.9, 1, 80, -14);
      p.y += HIGH + 0.36 * wave(u * 2);
      p.x += 0.3 * cos(TAU * u) - 0.3;
      p.z += 0.3 * wave(u);
      p.left += 360 * u;
      p.roll -= 8;
      p.up += 22 + 5 * wave(u * 3);
      trail(p, 1, wave(t * 2));
      feel(p, {.up = 6, .out = 8, .wave = 5, .at = t * 2});
      gaze(p, {.up = -10, .left = 12 * wave(u * 2)});
      p.blink(blinks(t, 0.9, 2.6));
    }, {.tempo = false})},
    {"Land", clip("Land", "air", 2.1, false, [](APose& p, double t, double, const A& a) {
      const double k = 1 - ramp(t, 0, 1.3), hit = hold(t, 1.2, 1.32, 1.36, 1.7), n = 1 - ramp(t, 1.26, 1.4);
      if (n < 1) fold(p, a, (1 - n) * lerp(1, 0.5, ramp(t, 1.5, 2.1)) * 0.95, 78 * n + 28 * (1 - n));
      flapOver(p, t * 3 + 0.9, n);
      p.y += HIGH * k - 0.26 * hit;
      p.up += 12 * k + 16 * hold(t, 0.5, 0.95, 1.12, 1.35);
      trail(p, min(k * 3, 1) * (1 - ramp(t, 0.85, 1.25)));
      feel(p, {.up = 6 * k - 8 * hit, .out = 8 * k});
      p.blink(blinks(t, 1.3));
    }, {.tempo = false, .into = "Idle", .marks = {{"touch", 1.26}}})},

    {"Flutter", clip("Flutter", "tricks", 2.6, false, [](APose& p, double t, double, const A& a) {
      // three quick beats that lift it off its feet, a turn in the air, and down again looking the other way and back
      const double n = hold(t, 0.12, 0.24, 1.7, 1.9), air = hold(t, 0.25, 0.75, 1.15, 1.7), turn = keys(t, {{0.3, 0}, {0.9, 24}, {1.5, -16}, {2.1, 0}});
      if (n < 1) fold(p, a, (1 - n) * 0.5, 78 * n + 28 * (1 - n));
      flapOver(p, (t - 0.12) * 4, n);
      p.y += 0.62 * air - 0.2 * hold(t, 0.02, 0.18, 0.22, 0.36) - 0.18 * hold(t, 1.62, 1.76, 1.8, 2.1);
      p.left += turn;
      p.roll -= turn * 0.25;
      p.up += 12 * air;
      trail(p, 0.75 * air);
      feel(p, {.up = 10 * n, .wave = 6 * n, .at = t * 2});
      gaze(p, {.left = -turn * 0.6});
      p.blink(blinks(t, 0.3, 1.9));
    }, {.tempo = false})},
    {"Sip", clip("Sip at a flower", "eat", 5, true, [](APose& p, double t, double u, const A& a) {
      const double s = 0.5 + 0.5 * wave(u * 5);
      fold(p, a, (flatAt(a.options) ? 0.45 : 0.5) + 0.36 * wave(u) + 0.05 * wave(u * 2), 24, 3 * wave(u - 0.2));
      bow(p, a, 0.75, 0.62, 15);
      p.y += 0.02 * s;
      plant(p, a, "Flower", BIG);
      unroll(p, 0.88, wave(u * 5) * 0.8);
      p.turn("Tongue1", -58 + 5 * wave(u * 2));
      for (const Late& e : {Late{"L1", 0}, Late{"R1", 7}}) point(p, e.leg, 1, {.way = 66 + e.d, .up = -20 + 3 * wave(u * 2 + e.d), .far = 0.8});
      feel(p, {.up = -6 + 6 * wave(u * 2), .out = 10, .wave = 4, .at = u * 5});
      tail(p, {.up = 5 + 3 * wave(u * 5 + 0.2), .curl = -6});
      gaze(p, {.left = 5 * wave(u)});
      breathe(p, u * 5, 0.8);
      p.blink(0.16 + 0.5 * hold(t, 2.2, 2.5, 2.9, 3.2));
    })},
    {"Bask", clip("Bask in the sun", "rest", 7, true, [](APose& p, double t, double u, const A& a) {
      // laid open to the light, turned to it, with now and then a slow beat
      const double shut = 0.5 * hold(t, 2.6, 3.3, 3.5, 4.4) + 0.12 * hold(t, 5.4, 5.7, 5.8, 6.2);
      fold(p, a, flatAt(a.options) ? shut * 0.7 : shut, 12, 3 * wave(u));
      p.up += 9;
      p.roll += 5;
      lie(p, a, 0.55);
      tail(p, {.up = -4 + 2 * wave(u)});
      breathe(p, u * 3, 1.2);
      feel(p, {.up = -4, .out = 12});
      fidget(p, u, 2, 0.4);
      gaze(p, {.up = 12, .left = 7 * wave(u), .tilt = 5}, 0.1);
      p.blink(max(0.55 + 0.3 * hold(t, 0.8, 1.4, 2.4, 2.8), hold(t, 4.6, 4.9, 5.3, 5.6)));
    })},
    {"Emerge", clip("Come out and spread its wings", "tricks", 7, false, [](APose& p, double t, double, const A& a) {
      // crumpled and wet they hang; it pumps, they fill from the root out, dry, and open for the first time
      const bool flat = flatAt(a.options);
      const double g = keys(t, {{0.4, 0.34}, {1.4, 0.46}, {2.1, 0.6}, {2.9, 0.75}, {3.7, 0.93}, {4.3, 1.03}, {4.7, 1}}), damp = 1 - ramp(t, 2.4, 4.6), pump = hold(t, 0.3, 0.8, 3.7, 4.5) * wave(t * 1.45), first = keys(t, {{4.6, 0}, {5.7, 1}, {6.3, 0.72}, {7, 0.5}});
      spread(p, lerp(flat ? 48 : 84, 28, first) - 5 * damp * wave(t * 0.9), {.back = lerp(flat ? 48 : 20, 0, max(first, 0)) * (flat ? 1 - 0.3 * first : 1), .hindBack = 14 * damp, .flex = 34 * damp + 5 * pump});
      for (const char* s : {"LeftWing", "RightWing", "LeftHind", "RightHind"}) {
        p.scales.set(s, {g, g, lerp(0.7, 1, (g - 0.34) / 0.66) * g});
        p.turn(s, 0.2);
      }
      p.up += 13 * hold(t, 0, 0.5, 4.6, 5.6);
      p.y += 0.12 * hold(t, 0, 0.5, 4.6, 5.6) + 0.05 * pump;
      tail(p, {.up = -6 * damp + 7 * pump, .curl = 8 * pump});
      p.scales.set("Abdomen", {1 + 0.1 * pump * damp + 0.12 * damp, 1 + 0.1 * pump * damp + 0.12 * damp, 1 - 0.04 * pump});
      feel(p, {.up = -26 * damp + 8 * first, .out = -8 * damp, .curl = -16 * damp});
      fidget(p, t / 7, 4, 0.6);
      unroll(p, 0.5 * hold(t, 1.2, 1.6, 1.8, 2.3));
      gaze(p, {.up = -6 + 12 * first, .left = 18 * hold(t, 2.2, 2.4, 3.2, 3.5) - 16 * hold(t, 4.7, 4.9, 5.9, 6.3)});
      p.blink(max(0.5 * damp, blinks(t, 2.1, 4.6, 6)));
    }, {.into = "Idle"})},
  };
  return all;
}
/** The beat laid over a fold that gives way to it, `k` of the way. */
void flapOver(APose& p, double b, double k) {
  if (k <= 0) return;
  if (k >= 1) return flap(p, b);
  p.y += 0.13 * k * wave(b - 0.12);
  p.up += 5 * k * wave(b - 0.2);
}
/** Down on its side, wings shut, `k` of the way. */
void dead(APose& p, const A& a, double k, double shut) {
  // (one with flat wings lies on them, on its back)
  const bool flat = flatAt(a.options);
  if (flat) spread(p, lerp(24, -4, clamp(shut, 0, 1)), {.back = 26 * shut, .hindBack = 8 * shut});
  else spread(p, lerp(28, 86, clamp(shut, 0, 1)));
  p.roll -= (flat ? 176 : 78) * k;
  p.left += 10 * k;
  p.y -= (lowest(p, a.L) / a.L) * smoothstep(0.1, 1, k) - (flat ? 0.45 : 0.25) * sin(PI * clamp(k, 0, 1));
  curlUp(p, ramp(k, 0, 0.35), 0.25 * (1 - k));
  // (those it lies on stretched out on the ground, not kneeling into it)
  struct Out { const char* leg; double w, u; };
  if (!flat) for (const Out& e : {Out{"L1", 118, -50}, Out{"L2", 176, -60}, Out{"L3", -118, -46}}) point(p, e.leg, ramp(k, 0.1, 0.6), {.way = e.w, .up = e.u, .far = 0.95});
  tail(p, {.curl = -10 * k});
}
// ---- how the caterpillar moves -----------------------------------------------------------------------------------------------------------------
/** Both feet of a pair together, and the pairs one after the other from its tail to its head. */
Gait CREEP() {
  Named<double> beats;
  for (int i = 0; i < 8; i++) { const Str n = std::to_string(i + 1); beats["L" + n] = down(FEET[i]); beats["R" + n] = down(FEET[i]) + 0.015; }
  return {.time = 3.4, .stride = 0.5, .down = 0.66, .beats = beats, .lift = 0.42, .flex = {0, 0}, .curl = 0.0, .tip = 0.0, .carry = 0.0, .bob = {.much = 0, .times = 1, .at = 0}, .sway = 0.0, .roll = 0.6, .bend = 0.0, .nod = {.much = 0, .times = 1, .at = 0}};
}
struct Bent { double left = 0, up = 0, wave = 0, at = 0; int from = 0; };
/** Its back bent in the plane of the ground and upright: `left` and `up` degrees over its whole length, with a wave that runs along it. */
void bend(APose& p, const Bent& o) {
  const List<Str>& b = p.skel.roles.back;
  const int n = static_cast<int>(b.size());
  for (int i = o.from; i < n; i++) p.turn(b[i], o.up / n, -o.left / n + o.wave * wave(o.at - double(i) / n));
}
void humps(APose& p, double t, double u, const A& a, const Str& name) {
  const std::string_view g = name == "Run" ? "run" : name == "Sneak" ? "stalk" : name == "Walk" || name == "WalkBack" || name == "TurnLeft" || name == "TurnRight" || name == "SideLeft" || name == "SideRight" ? "walk" : "";
  const bool goes = !g.empty();
  // (its feet are a part of its belly)
  for (int i = goes ? 4 : 1; i <= 8; i++) for (const char* s : {"L", "R"}) aboard(p, s + std::to_string(i));
  if (goes) { p.head({.up = 9}); hump(p, a, name == "WalkBack" ? 1 - u : u, name == "Walk" ? 1 : name == "Run" ? 1.25 : 0.7, g); }
  // what lets its front down leaves the rest of so long a thing on the ground
  const double low = name == "EatStart" ? 24 * ramp(t, 0, 0.75) : name == "Eat" ? 24 : name == "EatEnd" ? 24 * (1 - ramp(t, 0.1, 0.8)) : name == "Drink" ? 28 : name == "Stretch" ? 13 * hold(t, 0.1, 0.8, 1.25, 1.8) : name == "Attack" ? 9 * hold(t, 0.28, 0.5, 0.56, 1) : name == "Scared" ? 4 : name == "Run" || name == "Sneak" ? 3 : 0;
  if (low != 0) p.turn("Abdomen", -low * 0.7).turn("Abdomen2", -low * 0.3);
  if (name == "Happy") bend(p, {.wave = 7, .at = u * 2});
  if (name == "ShakeOff") bend(p, {.wave = 6 * hold(t, 0.1, 0.3, 0.9, 1.2), .at = t * 4});
  if (name == "Hurt") bend(p, {.up = -40 * keys(t, {{0, 0}, {0.09, 1}, {0.26, 0.7}, {0.6, -0.07}, {0.75, 0}})});
}
void perch(APose& p, double k);
void rollUp(APose& p, const A& a, double k);
const OwnClips& WORM() {
  static const OwnClips all{
    {"OpenWings", std::nullopt}, {"TakeOff", std::nullopt}, {"Fly", std::nullopt}, {"Hover", std::nullopt}, {"Land", std::nullopt}, {"Flutter", std::nullopt}, {"Sip", std::nullopt}, {"Bask", std::nullopt}, {"Emerge", std::nullopt},
    {"Jump", std::nullopt},
    {"SitDown", clip("Rear up to rest", "rest", 1.1, false, [](APose& p, double t) { perch(p, keys(t, {{0, 0}, {0.8, 1.05}, {1.1, 1}})); }, {.into = "Sit"})},
    {"Sit", clip("Sit", "rest", 5, true, [](APose& p, double t, double u) {
      breathe(p, u * 2);
      perch(p, 1);
      p.up += 2 * wave(u * 2);
      feel(p, {.wave = 5, .at = u * 2});
      gaze(p, {.left = 12 * wave(u), .tilt = 6 * wave(u + 0.2)});
      p.blink(blinks(t, 0.8, 2.7, 4.2));
    })},
    {"StandUp", clip("Down from resting", "rest", 0.9, false, [](APose& p, double t) { perch(p, keys(t, {{0, 1}, {0.7, -0.03}, {0.9, 0}})); }, {.into = "Idle"})},
    {"Idle", clip("Stand", "stand", 6, true, [](APose& p, double t, double u) {
      p.up += 5 + 3 * wave(u);
      bend(p, {.left = 8 * wave(u), .wave = 1.6, .at = u * 2});
      breathe(p, u * 3);
      fidget(p, u, 3);
      gaze(p, {.up = 6 * wave(u + 0.2), .left = 22 * hold(t, 0.8, 1.1, 2.3, 2.6) - 24 * hold(t, 3.4, 3.7, 4.9, 5.2), .tilt = 9 * hold(t, 3.7, 3.95, 4.8, 5)});
      for (const Late& e : {Late{"L1", 0}, Late{"R1", 0.4}, Late{"L2", 0.2}, Late{"R2", 0.65}}) p.shift(e.leg, {.up = 0.12 * max(0, wave(u * 3 + e.d))});
      p.blink(blinks(t, 0.85, 3.45, 3.7, 5.5));
    })},
    {"Call", clip("Click its jaws", "voice", 1.5, false, [](APose& p, double t) {
      const double k = hold(t, 0, 0.25, 1.1, 1.45);
      double c = 0;
      for (const double s : {0.3, 0.5, 0.7, 1.0}) c += hold(t, s, s + 0.06, s + 0.08, s + 0.16);
      p.up += 24 * k;
      jaws(p, 0.75 * k * (1 - c));
      gaze(p, {.up = -10 * k + 8 * c});
      feel(p, {.up = 12 * k, .out = 10 * k});
      for (const char* i : {"L1", "R1", "L2", "R2"}) point(p, i, k, {.way = 20, .up = -10 + 20 * c, .far = 0.8});
      bend(p, {.up = -4 * c});
      p.blink(0.5 * c);
    }, {.marks = {{"call", 0.33}}})},
    {"Threaten", clip("Rear and puff itself up", "fight", 2.4, true, [](APose& p, double t, double u) {
      p.up += 38 + 4 * wave(u * 2);
      gaze(p, {.up = -26, .left = 14 * wave(u)});
      bend(p, {.wave = 2, .at = u * 2});
      feel(p, {.up = -10, .out = 26, .wave = 8, .at = u * 4});
      p.scales.set("Body", {1.06 + 0.02 * wave(u * 4), 1.06 + 0.02 * wave(u * 4), 1});
      for (const Late& e : {Late{"L1", 0}, Late{"R1", 0.5}, Late{"L2", 0.3}, Late{"R2", 0.8}, Late{"L3", 0.6}, Late{"R3", 0.1}}) point(p, e.leg, 1, {.way = 14, .up = 10 + 22 * wave(u * 3 + e.d), .far = 0.9});
      jaws(p, 0.6 + 0.2 * wave(t * 5));
      p.blink(0.2);
    })},
    {"Scared", clip("Roll up", "feel", 3, true, [](APose& p, double t, double u, const A& a) {
      // the head tucked into its own tail, on its side
      rollUp(p, a, 1);
      p.x += 0.02 * wave(t * 9) * (1 - hold(t, 0.8, 1.2, 2.2, 2.8));
      breathe(p, u * 5, 0.5);
      p.blink(1 - 0.75 * hold(t, 1.0, 1.15, 1.9, 2.05));
    })},
    {"Munch", clip("Eat a leaf", "eat", 3, true, [](APose& p, double t, double u) {
      // from the top of its arc to the bottom, a bite at a time, and up again
      show(p, "Leaf", BIG);
      const double v = u * 2 - floor(u * 2), arc = lerp(1, -1, ramp(v, 0.05, 0.75)) + 2 * ramp(v, 0.78, 1), bite = wave(t * 5);
      p.up += 26 + 13 * arc;
      p.z += 0.5 + 0.1 * bite;
      gaze(p, {.up = -8 - 6 * arc + 4 * bite, .tilt = 10}, 0.2);
      jaws(p, 0.5 + 0.45 * bite);
      feel(p, {.up = 6 * arc, .out = 8, .wave = 4, .at = u * 4});
      bend(p, {.wave = 1.5, .at = u * 2});
      for (const Late& e : {Late{"L1", 0}, Late{"R1", 0.5}, Late{"L2", 0.25}, Late{"R2", 0.75}, Late{"L3", 0.5}, Late{"R3", 0}}) point(p, e.leg, 1, {.way = 58, .up = 4 + 12 * wave(u * 4 + e.d), .far = 0.94});
      tail(p, {.left = 3 * wave(u)});
      p.blink(max(0.2, blinks(t, 1.2, 2.5)));
    })},
    {"RearUp", clip("Look for the next leaf", "tricks", 3.6, false, [](APose& p, double t) {
      // up on its hind feet, reaching out into nothing on one side and on the other
      const double k = keys(t, {{0, 0}, {0.6, 1.06}, {0.85, 1}, {2.9, 1}, {3.5, 0}}), side = keys(t, {{0.7, 0}, {1.2, 32}, {1.7, 26}, {2.3, -32}, {2.7, -26}, {3.3, 0}});
      p.up += 52 * k + 5 * k * wave(t * 1.3);
      p.left += side * 0.6;
      bend(p, {.left = -side * 0.8, .up = 5 * k});
      gaze(p, {.up = -34 * k + 5 * k * wave(t * 1.3 + 0.2), .left = side * 0.7});
      feel(p, {.up = -8 * k, .out = 14 * k, .wave = 7 * k, .at = t * 1.5});
      for (const Late& e : {Late{"L1", 0}, Late{"R1", 0.5}, Late{"L2", 0.3}, Late{"R2", 0.8}, Late{"L3", 0.6}, Late{"R3", 0.1}}) point(p, e.leg, k, {.way = 22, .up = 4 + 24 * wave(t * 1.6 + e.d), .far = 0.9});
      p.blink(blinks(t, 1, 1.9, 2.9));
    })},
    {"Dangle", clip("Hang on a thread", "air", 4, true, [](APose& p, double t, double u) {
      // let down on its own silk, turning, and climbing it hand over hand
      p.y += 9 + 0.7 * wave(u);
      p.up += 78 + 4 * wave(u * 2);
      p.left += 360 * u;
      p.x += 0.5 * wave(u);
      gaze(p, {.up = -30 + 4 * wave(u * 3)});
      bend(p, {.left = 16 * wave(u * 2 + 0.2), .up = -26 + 8 * wave(u * 2), .wave = 3, .at = u * 2});
      p.scales.set("Silk", {1, 34, 1});
      for (const Late& e : {Late{"L1", 0}, Late{"R1", 0.5}, Late{"L2", 0.5}, Late{"R2", 0}, Late{"L3", 0}, Late{"R3", 0.5}}) point(p, e.leg, 1, {.way = 64, .up = 6 + 24 * wave(u * 6 + e.d), .far = 0.9});
      for (int i = 4; i <= 8; i++) for (const Late& e : {Late{"L", 0}, Late{"R", 0.3}}) point(p, e.leg + std::to_string(i), 1, {.way = 0, .up = -70 + 8 * wave(u * 2 + e.d + i * 0.1), .far = 0.8});
      jaws(p, 0.2);
      p.blink(blinks(t, 0.9, 2.8));
    }, {.tempo = false})},
    {"RollOver", clip("Roll up and out again", "tricks", 3.4, false, [](APose& p, double t, double, const A& a) {
      const double k = keys(t, {{0.1, 0}, {0.7, 1.03}, {0.9, 1}, {2.3, 1}, {3.1, -0.03}, {3.4, 0}});
      rollUp(p, a, max(0, k));
      p.blink(max(ramp(t, 0.4, 0.7) * (1 - ramp(t, 1.5, 1.7)), blinks(t, 2.1)));
    })},
  };
  return all;
}
/** The front third held up, its short arms folded before it, `k` of the way. */
void perch(APose& p, double k) {
  p.up += 44 * k;
  bend(p, {.up = 8 * k});
  gaze(p, {.up = -34 * k});
  for (const Late& e : {Late{"L1", 0}, Late{"R1", 4}, Late{"L2", 8}, Late{"R2", 5}, Late{"L3", 2}, Late{"R3", 7}}) point(p, e.leg, k, {.way = 40 + e.d, .up = -14 - e.d, .far = 0.72});
}
/** On its side in a ring, `k` of the way. */
void rollUp(APose& p, const A& a, double k) {
  for (const Str& b : p.skel.roles.back) p.turn(b, -33 * k);
  p.head({.up = -42 * k});
  p.up -= 24 * k;
  p.roll -= 84 * ramp(k, 0.25, 1);
  feel(p, {.up = -20 * k, .curl = -30 * k});
  curlUp(p, ramp(k, 0, 0.6));
  p.y -= (lowest(p, a.L) / a.L) * smoothstep(0, 0.3, k);
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
void sunhat(Kit& k) {
  const bool w = k.opt("form") == "caterpillar";
  const Frame F = frame(k, "hat", clamp(k.need("hat").r, 0.05, 0.085), {.up = -0.12, .ahead = w ? -0.2 : -0.35, .tilt = w ? -8.0 : -14.0});
  const auto P = F.P;
  const auto d = F.d;
  const Skin& s = F.s;
  const double r = F.r;
  const auto wave2 = [](double a, double R) { return 0.09 * max(0, R - 0.9) * sin(a * 3 + 0.6) - 0.1 * pow(max(0, R - 0.95), 2); };
  lathe(k.sink("straw"), mapped(List<V2>{{0.98, 0.06}, {0.95, 0.3}, {0.86, 0.62}, {0.66, 0.8}, {0.34, 0.85}, {0.0005, 0.84}}, [&](const V2& q) { return V2{q[0] * r, q[1] * r}; }), F.m, s, {.cols = 26});
  // the brim, plaited in rounds, each on the one before
  for (int i = 0; i < 9; i++) { const double R = 0.95 + i * 0.125; k.cord(i % 3 == 2 ? "weave" : "straw", hoop(30, [&](double a) { return P(sin(a) * R, 0.07 + wave2(a, R), cos(a) * R); }), Girth(r * 0.045, r * 0.078), s, {.closed = true, .cols = 6, .caps = false, .up = d(0, 1, 0)}); }
  for (const V2& q : {V2{0.36, 0.95}, V2{0.5, 0.92}, V2{0.64, 0.86}, V2{0.76, 0.73}}) k.cord("weave", hoop(22, [&](double a) { return P(sin(a) * q[1], q[0], cos(a) * q[1]); }), r * 0.018, s, {.closed = true, .cols = 4, .caps = false});
  k.cord("band", hoop(26, [&](double a) { return P(sin(a) * 0.995, 0.2, cos(a) * 0.995); }), Girth(r * 0.03, r * 0.115), s, {.closed = true, .cols = 6, .caps = false, .up = d(0, 0, 1)});
  tie(k, "band", "band", P(0, 0.2, -1.0), {.x = d(1, 0, 0), .out = d(0, 0.1, -1), .w = r * 0.5, .skin = s, .tails = 1.5});
  // three flowers and two leaves at its side
  struct Flower { double a, y, q; const char* petal; };
  for (const Flower& e : {Flower{0.85, 0.22, 0.36, "petal"}, Flower{0.35, 0.24, 0.27, "petalB"}, Flower{1.32, 0.26, 0.29, "petalB"}}) daisy(k, e.petal, "heart", P(sin(e.a) * 1.02, e.y, cos(e.a) * 1.02), d(sin(e.a), 0.42, cos(e.a)), r * e.q * 1.25, s);
  for (const V2& q : {V2{0.05, -0.32}, V2{1.62, 1.95}}) {
    const double a = q[0], b = q[1];
    k.spike("leaf", {P(sin(a) * 1.0, 0.2, cos(a) * 1.0), P(sin((a + b) / 2) * 1.14, 0.3, cos((a + b) / 2) * 1.14), P(sin(b) * 1.1, 0.2, cos(b) * 1.1)}, r * 0.13, s, {.tip = 0.1, .cols = 6, .flat = 0.3, .up = d(sin(a), 0, cos(a)), .steps = 5});
  }
}
void bowtie(Kit& k) {
  const Anchor& a = k.need("neck");
  const double r = a.r, t = r * 0.07;
  const List<RingPoint> ring = k.strap("collar", a.at, a.ahead, {.wide = r * 0.36, .thick = t, .round = true, .skin = k.trunkAt});
  const int n = static_cast<int>(ring.size());
  const RingPoint& low = ring[static_cast<int>(round(n * 0.5))];
  const Skin s = k.on(a.bone);
  const bool worm = k.opt("form") == "caterpillar";
  const Vec3 x(1, 0, 0), out = low.n.clone().lerp(Vec3(0, 0, 1), 0.72).normalize(), at = low.p.clone().addScaledVector(a.ahead, r * 0.3).addScaledVector(low.n, r * (worm ? 0.1 : 0.42));
  tie(k, "silk", "knot", at, {.x = x, .out = out, .w = r * (worm ? 1.05 : 1.4), .skin = s, .high = 0.4});
  k.bead("stud", at.clone().addScaledVector(out, r * 0.27), r * 0.07, s, {.rows = 6, .cols = 8});
  // two corners of a collar over the band
  for (const int g : {1, -1}) {
    const RingPoint& q = ring[(static_cast<int>(round(n * (0.5 - 0.07 * g))) + n) % n];
    const Vec3 e = q.p.clone().addScaledVector(q.n, t * 0.5);
    k.spike("collar", {e.clone().addScaledVector(a.ahead, -r * 0.05), e.clone().addScaledVector(x, 0.18 * r * g).addScaledVector(a.ahead, r * 0.22).addScaledVector(q.n, r * 0.06), e.clone().addScaledVector(x, 0.36 * r * g).addScaledVector(a.ahead, r * 0.4).addScaledVector(q.n, r * 0.04)}, r * 0.17, s, {.tip = 0.1, .cols = 6, .flat = 0.2, .up = q.n, .steps = 4});
  }
}
void ribbons(Kit& k) {
  const List<Str>& back = k.skel.roles.back;
  const int n = static_cast<int>(back.size());
  const Anchor& e = k.need("rear");
  const Str& bone = back[std::max(0, n - (n > 5 ? 2 : 1))];
  const Vec3 j(k.j(bone)), way = e.at.clone().sub(j).normalize(), c = j.clone().lerp(e.at, 0.35);
  double r = 0;
  for (const RingPoint& q : k.ring(c, way, 14)) r += q.p.distanceTo(c);
  r /= 14;
  const Skin s = k.on(bone);
  const double w = clamp(r, 0.018, 0.06);
  const RingPoint top = k.strap("knot", c, way, {.wide = w * 0.7, .thick = w * 0.16, .round = true, .skin = [&](const Vec3&) { return s; }})[0];
  const Vec3 x(1, 0, 0), y = top.n;
  tie(k, "ribbon", "knot", top.p, {.x = x, .out = y, .w = w * 2.1, .skin = s, .high = 0.42});
  const double long_ = clamp(w * 9, 0.2, 0.42);
  const auto q = [&](double u, double v, double z) { return top.p.clone().addScaledVector(x, u * long_).addScaledVector(y, v * long_).addScaledVector(way, z * long_); };
  struct Streamer { const char* ch; double g, a; };
  for (const Streamer& b : {Streamer{"ribbon", 0.24, 0.05}, Streamer{"second", -0.22, 0.02}, Streamer{"third", 0.02, 0.1}}) {
    const double g = b.g, a = b.a;
    ribbon(k, b.ch, {q(0, 0.02, 0.03), q(g * 0.5, 0.14 + a, 0.26), q(g * 0.9, 0.04 + a, 0.5), q(g * 0.8, 0.12 + a, 0.76), q(g * 1.3, a - 0.06, 1)}, [&](double f) { return w * lerp(0.24, 0.5, f); }, y, s, {.thick = w * 0.05});
  }
}
void monocle(Kit& k) {
  const Anchor& g = k.need("eye");
  const Vec3 z = g.ahead, x = Vec3(0, 1, 0).cross(z).normalize(), y = Vec3().crossVectors(z, x);
  const double R = g.r * 0.92;
  const Skin s = k.on(g.bone);
  const Vec3 c = g.at.clone().addScaledVector(z, g.r * 0.93);
  const auto P = [&](double u, double v, double w = 0) { return c.clone().addScaledVector(x, u * R).addScaledVector(y, v * R).addScaledVector(z, w * R); };
  k.cord("rim", hoop(26, [&](double a) { return P(sin(a), cos(a)); }), R * 0.085, s, {.closed = true, .cols = 7, .caps = false});
  k.cord("rim", hoop(26, [&](double a) { return P(sin(a) * 0.93, cos(a) * 0.93, 0.05); }), R * 0.03, s, {.closed = true, .cols = 5, .caps = false});
  lathe(k.sink("glass"), {{0.95 * R, 0}, {0.7 * R, 0.14 * R}, {0.35 * R, 0.2 * R}, {0, 0.22 * R}}, basis(x, z, x.clone().cross(z), c), s, {.cols = 24});
  // a gallery to hold it by, and the chain in links down to its collar
  for (const double a : {0.5, 2.6}) k.cord("rim", {P(sin(a) * 1.02, cos(a) * 1.02, 0.02), P(sin(a) * 1.0, cos(a) * 1.0, -0.18), P(sin(a) * 0.9, cos(a) * 0.9, -0.24)}, R * 0.05, s, {.cols = 5});
  const Anchor& n = k.need("neck");
  const Vec3 end = orElse(k.flesh.hit(n.at, {0.8, -0.35, 0.1}, 1, true), n.at), from = P(0.62, -0.86);
  const Curve hang(List<Vec3>{from, from.clone().lerp(end, 0.4).add(Vec3(R * 0.25, -R * 0.75, R * 0.1)), end.clone().add(Vec3(R * 0.12, -R * 0.05, 0))});
  constexpr int N = 13;
  for (int i = 0; i < N; i++) {
    const Vec3 a = hang(double(i) / N), b = hang(double(i + 1) / N), d = b.clone().sub(a), u = Vec3(0, 0, 1).cross(d).normalize(), v = i % 2 ? u : u.clone().cross(d).normalize(), m = a.clone().lerp(b, 0.5);
    k.cord("rim", hoop(8, [&](double q) { return m.clone().addScaledVector(d, cos(q) * 0.62).addScaledVector(v, sin(q) * d.length() * 0.3); }), R * 0.022, s, {.closed = true, .cols = 4, .caps = false});
  }
  k.bead("rim", hang(1), R * 0.09, s, {.rows = 5, .cols = 8});
}
void socks(Kit& k) {
  const bool small = k.opt("form") == "caterpillar";
  const double off = small ? 0.005 : 0.004 + 0.3 * legWide(k, 1, 1, 0.92).r;
  sleeve(k, "wool", {.piece = 1, .from = small ? 0.72 : 0.5, .to = 1, .off = off, .rim = "cuff", .other = "stripe", .n = small ? 2 : 5, .legs = small ? Opt<List<int>>(List<int>{0, 1, 2}) : std::nullopt});
  sleeve(k, "wool", {.from = small ? 0.1 : 0, .to = 1, .off = off * 1.1, .rim = small ? "cuff" : "wool", .other = "stripe", .n = small ? 2 : 4, .toe = true});
}
List<WearDef> wardrobe() {
  return {
    {.id = "butterfly-sunhat", .label = "Straw hat with flowers", .about = "Wide in the brim, a ribbon round it, and real daisies. It has been known to try and drink from its own hat.", .slot = "head",
     .channels = {{"straw", {"straw", "#dfbf78"}}, {"weave", {"straw", "#c39a52"}}, {"band", {"cloth", "#c8474f"}}, {"petal", {"cloth", "#fbf6ea"}}, {"petalB", {"cloth", "#7c9fe0"}}, {"heart", {"felt", "#e8b233"}}, {"leaf", {"felt", "#5f8f48"}}}, .build = sunhat},
    {.id = "butterfly-bowtie", .label = "Bow tie", .about = "Silk, tied by hand, with a collar stud. For the last dance of the summer.", .slot = "neck",
     .channels = {{"silk", {"cloth", "#a8324a"}}, {"knot", {"cloth", "#7d2036"}}, {"collar", {"cloth", "#f4efe2"}}, {"stud", {"metal", "#d9b04a"}}},
     .for_ = {"butterfly", "bee", "ant", "dragonfly"}, .build = bowtie},
    {.id = "butterfly-ribbons", .label = "Ribbons", .about = "A bow and three long ribbons that follow it about the garden.", .slot = "tail",
     .channels = {{"ribbon", {"cloth", "#e0567a"}}, {"second", {"cloth", "#f2c84f"}}, {"third", {"cloth", "#5ab0c4"}}, {"knot", {"cloth", "#b53a5c"}}},
     .for_ = {"butterfly", "bee", "dragonfly", "ant"}, .build = ribbons},
    {.id = "butterfly-monocle", .label = "Monocle", .about = "On a fine gold chain. It reads the small print on a petal.", .slot = "face",
     .channels = {{"rim", {"metal", "#d8b052"}}, {"glass", {"glass", "#dfeef6", 0.1}}},
     .for_ = {"butterfly", "bee", "ant", "dragonfly"}, .build = monocle},
    {.id = "butterfly-socks", .label = "Striped socks", .about = "Three pairs, knitted by an aunt who did not ask how many feet. One spare for when a leg is cold.", .slot = "feet",
     .channels = {{"wool", {"knit", "#d8573f"}}, {"stripe", {"knit", "#f3e7c9"}}, {"cuff", {"knit", "#3f6f8f"}}},
     .for_ = {"butterfly", "bee", "ant", "dragonfly"}, .build = socks},
  };
}

// ---- the four a species is made of: its bones, its body, its coat, and whatever else is on it ---------------------------------------------------
Skel skeleton(const Traits& t) {
  const bool w = caterpillar(t);
  Skel s = crawler(onLegs(bones(t), w ? 1 : 1.3 * body(t, "legs")), {.head = w ? 0.85 : 0.7, .low = w ? 1 : 0.86, .jaw = {0, w ? 30.0 : 0.0, 0}, .wings = List<CrawlerWays::Wing>(w ? 0 : 2), .rate = 3, .air = 14, .plumb = {"Silk"}});
  if (w) {
    s.bone("Silk", "Head", crawlerMouth(s)).bone("Leaf", "Tow", s.j("Body"));
    return s;
  }
  const double h = plan(t).h;
  const V3 j = s.j("Head");
  const List<V3> roll = spiral({0, j[1] - h * 0.42, j[2] + h * 1.16}, h * 0.42, 1.6, 6).joints;
  for (int i = 0; i < static_cast<int>(roll.size()); i++) s.bone("Tongue" + std::to_string(i + 1), i ? "Tongue" + std::to_string(i) : Str("Head"), roll[i]);
  s.bone("Flower", "Tow", s.j("Body"));
  return s;
}

void flesh(Kit& k) {
  if (k.opt("form") == "caterpillar") return wormFlesh(k);
  Flesh& f = k.flesh;
  const Plan& m = plan(k.traits);
  const double h = m.h, stout = m.stout;
  const V3& chest = m.chest;
  const Kit::Local H = k.local("Head", h), B = k.local("Body");
  f.cell = 0.0088;
  f.ball({.part = "chest", .bone = "Body", .at = B(0, 0, 0), .r = chest, .k = 0.02});
  f.ball({.part = "chest", .bone = "Body", .at = B(0, chest[1] * 0.35, chest[2] * 0.42), .r = {chest[0] * 0.82, chest[1] * 0.68, chest[2] * 0.55}, .k = 0.02});
  // the hind body, soft and in rings
  const List<Str> n{"Abdomen", "Abdomen2", "Abdomen3", "Abdomen4"};
  List<V3> line = mapped(n, [&](const Str& b) { return k.j(b); });
  line.push_back({0, line[3][1] * 2 - line[2][1] - 0.004, line[3][2] * 2 - line[2][2]});
  const double r = 0.046 * sqrt(stout) * (0.5 + 0.5 * stout);
  constexpr double shape[]{0.7, 1, 1, 0.78, 0.4};
  f.tube({.part = "abdomen", .bones = n, .keys = {{line[0], r * 0.66}, {line[1], {r * 1.0, r * 0.98}}, {line[2], {r * 1.02, r}}, {line[3], {r * 0.78, r * 0.76}}, {line[4], thick(k, r * 0.34)}}, .k = 0.014, .cap = 0.8});
  grooves(k, "abdomen", mapped(Doubles{0.7, 1.15, 1.6, 2.05, 2.5, 2.95, 3.4}, [&](double v) {
    const int i = std::min(3, static_cast<int>(floor(v)));
    const double q = v - i, w = r * 1.12 * lerp(shape[i], shape[i + 1], q);
    return Groove{.y = lerp(line[i][1], line[i + 1][1], q), .z = lerp(line[i][2], line[i + 1][2], q), .w = w, .up = w, .down = w};
  }), 0.006, 0.005);
  f.ball({.part = "head", .bone = "Head", .at = H(0, 0.1, 0.55), .r = {h * 0.98, h * 0.92, h * 0.86}, .k = 0.014});
  f.both([&] { f.ball({.part = "head", .bone = "Head", .at = H(0.44, 0.17, 0.72), .r = h * 0.56, .k = 0.012}); });
  // the two brushes before its mouth, with the tongue between them
  f.both([&] { f.tube({.part = "palp", .bones = {"Head"}, .keys = {{H(0.2, -0.45, 1.0), h * 0.2}, {H(0.22, -0.2, 1.42), h * 0.2}, {H(0.2, 0.2, 1.62), thick(k, h * 0.1)}}, .k = 0.01}); });
  LegLook look = LEGS().insect.by(0.0125 * sqrt(stout));
  look.coxa = 1.3;
  legs(k, [&](int) { return look; });
}

// ---- the drawing on it -------------------------------------------------------------------------------------------------------------------------
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  if (const auto w = wingTint(p.on)) {
    const RGB* own = c.find(w->name);
    p.set(own ? *own : c["wing"]).tone(w->tone);
    return;
  }
  const LegPart* l = legOf(p);
  const double n = noise(p.x, p.y, p.z, 0.03, t.seed);
  const V3& chest = plan(t).chest;
  const bool worm = caterpillar(t), banded = t.pattern == "banded", mask = t.pattern == "mask";
  const RGB &edge_ = c["edge"], &wing = c["wing"], &spot = c["spot"], &light = c["light"], &fur = c["fur"], &legs = c["legs"];
  if (worm) {
    const double z = p.z / body(t, "long"), v = (z + 0.52) / 0.082, f = v - floor(v), low = edge(p.under(-46, 24), 0.5, 0.2);
    if (l && p.on.empty()) p.set(l->n < 4 ? legs : wing).mix(legs, l->n < 4 ? 0 : 1 - edge(p.y, 0.026, 0.006));
    else if (p.part == "head") p.set(fur).mix(wing, banded ? (1 - edge(abs(abs(p.x) - 0.018 - 0.32 * max(0, p.y - 0.12)), 0.0085, 0.004)) * edge(p.ny, -0.2, 0.2) : 0);
    else if (banded) p.set(wing).mix(edge_, (1 - edge(f, 0.2, 0.05)) + edge(f, 0.8, 0.05)).mix(spot, edge(f, 0.38, 0.05) * (1 - edge(f, 0.62, 0.05))).mix(edge_, (1 - edge(abs(f - 0.34), 0.05, 0.04))).mix(edge_, (1 - edge(abs(f - 0.66), 0.05, 0.04)));
    else {
      p.set(wing).mix(c["pale"], 0.75 * low).mix(edge_, 0.55 * (1 - edge(min(f, 1 - f), 0.06, 0.05))).mix(spot, 1 - edge(hypot((f - 0.5) * 0.082, (abs(p.round) > 90 ? 180 - abs(p.round) : p.round) * 0.0013 - 0.016), 0.0105, 0.004));
      // two eyes behind its head that do not see
      if (mask) {
        const double d = hypot(z - 0.21, (p.y - 0.152) * 1.1, 0), s = edge(abs(p.x), 0.02, 0.01);
        p.mix(edge_, s * (1 - edge(d, 0.04, 0.004))).mix(c["ring"], s * (1 - edge(d, 0.032, 0.004))).mix(edge_, s * (1 - edge(d, 0.021, 0.004))).mix(spot, s * (1 - edge(hypot(z - 0.218, p.y - 0.16), 0.008, 0.003)));
      }
    }
  } else if (l && p.on.empty()) p.set(legs).mix(light, 0.35 * joints(p, 0.05));
  else if (p.part == "abdomen") {
    const double v = mod(p.s * 7.3, 1);
    p.set(c["body"]);
    if (t.pattern == "plain") p.mix(light, 0.3 * (1 - edge(abs(v - 0.06), 0.06, 0.04)) * edge(p.s, 0.1, 0.1));
    else p.mix(light, edge(v, 0.58, 0.05) * edge(p.s, 0.1, 0.02)).mix(c["blue"], mask ? 1 - edge(abs(p.x), 0.012 * (1 - 0.4 * p.s), 0.004) : 0);
    p.mix(fur, 0.6 * p.under(-60, 20) * (banded ? 0 : 0.6));
  } else if (p.part == "palp") p.set(c["body"]).mix(light, 0.7 * edge(-p.ny, 0.1, 0.4));
  else p.set(p.part == "chest" ? fur : c["body"]).mix(fur, p.part == "head" && p.on != "lid" ? 0.75 * edge(p.ny, 0.35, 0.25) : 0);
  // a face on its back that it cannot see
  if (mask && !worm && p.part == "chest" && p.ny > 0.2) {
    const double x = abs(p.x) / chest[0], z = p.z / chest[2], r = hypot(x / 0.44, (z - 0.12) / 0.36), jaw = max(x / 0.24, abs(z + 0.3) / 0.17);
    p.mix(c["pale"], 1 - edge(min(r, jaw), 1, 0.06)).mix(fur, 1 - edge(hypot(x - 0.19, z - 0.06), 0.135, 0.03)).mix(fur, 1 - edge(hypot(x * 1.6, z + 0.16), 0.07, 0.03)).mix(fur, (1 - edge(abs(mod((x + 0.06) * 8.5, 1) - 0.5), 0.12, 0.08)) * (1 - edge(abs(z + 0.34), 0.1, 0.03)) * (x < 0.22 ? 0.8 : 0));
  }
  if (p.on == "lid") p.set(fur).tone(1.3).mix(light, 0.1);
  if (p.on.empty()) p.on = "skin";
  p.tone(0.94 + 0.12 * n);
  if (p.on == "skin") p.mix({1, 1, 1}, 0.5 * gloss(p, 12, {0.42, 0.82, 0.38}, 0.3) * (p.part == "chest" ? 0 : worm ? 0.9 : 1));
}

void parts(Kit& k) {
  if (k.opt("form") == "caterpillar") return wormParts(k);
  const Traits& t = k.traits;
  const Plan& m = plan(t);
  const double h = m.h, eye = m.eye;
  const V3 &chest = m.chest, J = k.j("LeftEye");
  const bool flat = flatAt(t.options);
  k.anchor("eye", {.bone = "Head", .at = J, .up = {0, 1, 0.01}, .ahead = {0.72, 0.14, 0.74}, .r = eye});
  k.eye({.at = J, .r = eye / (1 + 0.12 * t.toon), .dir = V3{0.72, 0.14, 0.74}, .iris = 0.74, .pupil = 0.58, .lid = 12, .rim = 0.12, .glint = 0.3});
  if (m.moth) plume(k, "feeler", {k.j("LeftFeeler1"), k.j("LeftFeeler2"), k.j("LeftFeeler3"), tipOf(k)}, 0.0055, 0.05 * sqrt(body(t, "feelers")));
  else feelers(k, "feeler", flat ? V2{0.007, 0.006} : V2{0.0052, 0.0038}, {.pieces = 9, .knob = 0.12, .club = flat ? V3{0.0075, 0.0075, 0.014} : V3{0.0095, 0.0095, 0.019}});
  paintWings(k);
  const insects::Spiral c = spiral(k.j("Tongue1"), h * 0.42, 1.6, 6);
  sweepTongue(k, c.pts, along(k, filled(static_cast<int>(c.joints.size()), [](int i) { return "Tongue" + std::to_string(i + 1); })));
  bloom(k, "Flower", BIG, {0, 0.085, k.j("Head")[2] + h * 1.0 + 0.075}, 0.13);
  const double fur = body(t, "fur"), shoulder = k.j("Body")[1] - chest[1] * 0.75;
  const auto skull = [&](const ShagAt& p) { return t.pattern == "mask" && p.n.y > 0.35 && hypot(p.x / (chest[0] * 0.5), (p.z - 0.01) / (chest[2] * 0.62)) < 1; };
  if (fur > 0.02) tuft(k, [&](const ShagAt& p) { return p.part == "chest" && p.y > shoulder && !skull(p) ? 1 : p.part == "abdomen" && p.s < 0.12 ? 0.8 : 0; }, {.len = 0.045 * fur, .wide = 0.0125, .gap = 0.0175, .rise = 0.5});
  if (fur > 1) tuft(k, [&](const ShagAt& p) { return p.part == "head" && p.n.y > 0.2 && p.z < J[2] - eye * 0.2 ? 1 : 0; }, {.len = 0.03 * fur, .wide = 0.01, .gap = 0.016, .rise = 0.6});
  tips(k, 0.013, 0.003, "thorn");
  places(k, {});
}

SpeciesDef butterfly() {
  const Gait creep = CREEP();
  return {
    .id = "butterfly",
    .label = "Butterfly",
    .about = "Great painted wings on next to nothing.",
    .group = "small",
    .plan = "crawler",
    .scale = 0.13,
    .sliders = {{"wings", {"Wings", 0.7, 1.35}}, {"stout", {"Stoutness", 0.8, 1.9}}, {"long", {"Length of the hind body", 0.7, 1.4}}, {"head", {"Head", 0.8, 1.5}}, {"eyes", {"Eyes", 0.7, 1.35}}, {"feelers", {"Feelers", 0.5, 1.5}}, {"legs", {"Legs", 0.75, 1.5}}, {"fur", {"Fur", 0, 1.8}}},
    .options = {
      {"form", {"It is", {"winged", "caterpillar"}}},
      {"design", {"Design on the wings", {"monarch", "morpho", "swallowtail", "peacock", "white", "glasswing", "tiger", "luna", "deathshead"}}},
      {"wing", {"Shape of the wings", {"broad", "round", "tailed", "narrow", "delta", "streamer", "hawk"}}},
      {"rest", {"At rest its wings are", {"up", "flat"}}},
      {"feelers", {"Feelers", {"club", "plume"}}},
    },
    .patterns = {"plain", "banded", "mask"},
    .shapedBy = {"pattern"},
    .colors = {{"wing", "#e8741c"}, {"edge", "#1a1418"}, {"vein", "#1a1418"}, {"spot", "#fbf3e2"}, {"mark", "#f7b045"}, {"blue", "#5b7fd6"}, {"pale", "#efe3b4"}, {"ring", "#d9a23a"}, {"under", "#7a5a3a"}, {"body", "#231d22"}, {"light", "#f3ead8"}, {"fur", "#3a2e30"}, {"legs", "#2a2226"}, {"eyes", "#c98a2e"}, {"feeler", "#2a2226"}, {"tongue", "#3a2a26"}, {"pane", "#dfeef2"}},
    .breeds = {
      {"monarch", {.label = "Monarch", .about = "It flies across half a continent to a wood it has never seen, and hangs there with a million others.", .options = {{"design", "monarch"}}}},
      {"morpho", {.label = "Blue morpho", .about = "A piece of the sky that opens and shuts among the trees. The underside is dead leaves with eyes.", .size = 1.25, .body = {{"head", 0.95}}, .options = {{"design", "morpho"}, {"wing", "round"}}, .colors = {{"wing", "#1f63d8"}, {"mark", "#49a4f2"}, {"edge", "#141222"}, {"vein", "#173f94"}, {"spot", "#f4f7fb"}, {"under", "#8a6442"}, {"pale", "#dcc79a"}, {"ring", "#e0ab3c"}, {"body", "#1f1d2c"}, {"fur", "#2a3350"}, {"eyes", "#d98a3a"}}}},
      {"swallowtail", {.label = "Swallowtail", .about = "The tails are for show and for whoever snaps at the wrong end.", .size = 1.15, .body = {{"feelers", 0.95}}, .options = {{"design", "swallowtail"}, {"wing", "tailed"}}, .colors = {{"wing", "#f3dc6a"}, {"edge", "#1b1820"}, {"vein", "#1b1820"}, {"blue", "#5f8bd8"}, {"ring", "#d8452e"}, {"body", "#d9c25a"}, {"light", "#1f1b20"}, {"fur", "#33302e"}, {"legs", "#2a2626"}, {"eyes", "#5a8f8a"}, {"feeler", "#1f1b20"}}}},
      {"peacock", {.label = "Peacock", .about = "Shut it is a scorched leaf. It opens its wings with a hiss, and four eyes look at you.", .body = {{"wings", 0.95}, {"stout", 1.12}, {"fur", 1.2}}, .options = {{"design", "peacock"}}, .colors = {{"wing", "#b8391f"}, {"edge", "#231a20"}, {"vein", "#7a2618"}, {"mark", "#f0c14a"}, {"pale", "#ecdfb4"}, {"blue", "#6d8cec"}, {"under", "#4a3428"}, {"body", "#4a2e26"}, {"light", "#a8704a"}, {"fur", "#8f4a2c"}, {"eyes", "#d9a23a"}, {"feeler", "#3a2622"}}}},
      {"white", {.label = "Cabbage white", .about = "Common as washing on a line and as cheerful. It has plans for your cabbages.", .size = 0.8, .body = {{"wings", 0.9}, {"head", 1.12}, {"eyes", 1.1}, {"fur", 1.15}}, .options = {{"design", "white"}}, .colors = {{"wing", "#f6f2e4"}, {"edge", "#3a3840"}, {"vein", "#cfc8b4"}, {"pale", "#c9c8c2"}, {"under", "#e6dd96"}, {"body", "#4a4850"}, {"light", "#e9e6da"}, {"fur", "#c9c6bc"}, {"legs", "#6a6460"}, {"eyes", "#7fae5a"}, {"feeler", "#4a4648"}}}},
      {"glasswing", {.label = "Glasswing", .about = "Windows with a frame round them. Hold it over a page and read on.", .size = 0.75, .body = {{"wings", 0.95}, {"long", 1.12}, {"stout", 0.85}, {"legs", 1.12}, {"head", 1.05}, {"feelers", 1.15}, {"fur", 0.4}}, .options = {{"design", "glasswing"}, {"wing", "narrow"}}, .colors = {{"wing", "#9a4a26"}, {"edge", "#2a1a18"}, {"vein", "#4a2a20"}, {"body", "#33282a"}, {"light", "#f0e6d4"}, {"fur", "#4a3a36"}, {"legs", "#5a4238"}, {"eyes", "#c9722e"}}}},
      {"tiger", {.label = "Tiger moth", .about = "Goes about at night in a fur coat with an orange petticoat, and shows it to nobody but bats.", .size = 0.95, .body = {{"stout", 1.6}, {"long", 0.95}, {"wings", 0.94}, {"head", 1.08}, {"legs", 0.95}, {"fur", 1.5}}, .options = {{"design", "tiger"}, {"wing", "delta"}, {"rest", "flat"}, {"feelers", "plume"}}, .pattern = "banded", .colors = {{"wing", "#e8622a"}, {"mark", "#4f2f22"}, {"edge", "#1f1a24"}, {"vein", "#3a2620"}, {"pale", "#f4ead2"}, {"blue", "#2f4f8f"}, {"body", "#d9572a"}, {"light", "#221c22"}, {"fur", "#6a3a26"}, {"legs", "#7a3a26"}, {"eyes", "#d9a23a"}, {"feeler", "#e9dcc4"}}}},
      {"luna", {.label = "Luna moth", .about = "It has no mouth and a week to live, and spends it being beautiful at the moon.", .size = 1.35, .body = {{"stout", 1.55}, {"long", 0.85}, {"head", 0.92}, {"eyes", 1.05}, {"legs", 0.9}, {"fur", 1.7}, {"feelers", 0.95}}, .options = {{"design", "luna"}, {"wing", "streamer"}, {"feelers", "plume"}}, .pattern = "plain", .colors = {{"wing", "#a9d9a0"}, {"edge", "#7a2f4a"}, {"vein", "#8cc08c"}, {"pale", "#f1e9a8"}, {"mark", "#e9c84f"}, {"spot", "#fdfbf0"}, {"body", "#f1ecdc"}, {"light", "#fffaf0"}, {"fur", "#f6f2e6"}, {"legs", "#8f3f56"}, {"eyes", "#5a8f5c"}, {"feeler", "#c99a4a"}}}},
      {"deathshead", {.label = "Death's-head", .about = "It has a skull on its back that it cannot see, and squeaks when it is cross. All it wants is honey.", .size = 1.2, .body = {{"stout", 1.85}, {"long", 1.2}, {"wings", 1.02}, {"head", 1.05}, {"legs", 1.0}, {"fur", 1.05}, {"feelers", 0.62}}, .options = {{"design", "deathshead"}, {"wing", "hawk"}, {"rest", "flat"}}, .pattern = "mask", .colors = {{"wing", "#e0a93a"}, {"edge", "#2a2226"}, {"vein", "#1f1a1e"}, {"mark", "#7a5a3a"}, {"pale", "#d9c49a"}, {"blue", "#5a7a9a"}, {"body", "#e0a93a"}, {"light", "#231d22"}, {"fur", "#2f282e"}, {"legs", "#4a3a34"}, {"eyes", "#c9502e"}, {"feeler", "#3a2f2c"}}}},
      {"caterpillar", {.label = "Caterpillar", .about = "All of it is stomach and feet. What it will be when it is grown up it does not know, and it would not believe you.", .size = 0.8, .options = {{"form", "caterpillar"}}, .pattern = "banded", .colors = {{"wing", "#f2d34a"}, {"edge", "#1d1a20"}, {"spot", "#f6f2e4"}, {"fur", "#1d1a20"}, {"legs", "#1d1a20"}, {"pale", "#dfe8a4"}, {"ring", "#e8b23a"}, {"feeler", "#1d1a20"}, {"eyes", "#c98a2e"}, {"light", "#f6f2e4"}}, .clips = over(humps).take(alive(over([](APose& p) { aboard(p, "W"); }, WORM()))), .gaits = {{"walk", creep}, {"run", creep.with({.time = 2.1, .stride = 0.62})}, {"stalk", creep.with({.time = 5.4, .stride = 0.38})}}}},
    },
    .skeleton = skeleton,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"feeler", {"plastic", "feeler"}}, {"vein", {.kind = "leather", .color = "vein", .ink = false}}, {"tongue", {"leather", "tongue"}}, {"pane", {"glass", "pane", 0.3}}, {"thorn", {"plastic", "legs"}}, {"petal", {"cloth", "#f2ede4"}}, {"heart", {"felt", "#e0a52e"}}, {"stem", {"leather", "#6a8f45"}}, {"silk", {.kind = "cloth", .color = "#f4f1ea", .ink = false}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > 0.1 ? 1.5 : 1.0; },
    .gaits = crawl(6),
    .clips = over(held).take(alive(CLIPS())),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_butterfly() {
  bring_animals_clips_crawler();
  animals::registerSpecies(animals::butterfly());
}
}  // namespace fx
