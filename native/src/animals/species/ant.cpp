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
using insects::basis, insects::clip, insects::Frame, insects::frame, insects::grooves, insects::hoop, insects::over, insects::ribbon, insects::tie, insects::venation, insects::Venation, insects::WingForm, insects::WingLayer, insects::WingPlan, insects::wingTint;

enum class Form { ant, mantis, hopper };
/** What it says it is: another species' word where it is one of theirs. */
Str formOf(const Rec<Str>& options) { const Str* f = options.find("form"); return f ? *f : Str("ant"); }
/** The measures that bones and flesh have in common. */
struct Plan {
  Form form;
  double stout, long_, fat, y, h, hy, hz, j;
  List<YZ> line;
  bool thickset;
  double eyeR;
  bool ant() const { return form == Form::ant; }
  bool mantis() const { return form == Form::mantis; }
  bool hopper() const { return form == Form::hopper; }
};
const Plan& plan(const Traits& t) {
  return t.kept.get<Plan>([&] {
    const auto b = [&](std::string_view n) { const double* v = t.body.find(n); return v ? *v : 1; };
    const Str f = formOf(t.options);
    Plan m{};
    m.form = f == "ant" ? Form::ant : f == "mantis" ? Form::mantis : Form::hopper;
    const auto by = [&](double ant, double mantis, double hopper) { return m.ant() ? ant : m.mantis() ? mantis : hopper; };
    const double stout = m.stout = b("stout"), l = m.long_ = b("long"), fat = m.fat = b("gaster"), y = m.y = by(0.25, 0.36, 0.27), h = m.h = by(0.108, 0.082, 0.092) * b("head") * (1 + 0.1 * t.toon);
    m.j = b("jaws");
    m.thickset = t.options["waist"] == "none";
    m.hz = m.ant() ? 0.135 * (0.7 + 0.3 * stout) + h * 0.92 : m.mantis() ? 0.345 : 0.175 + h * 0.5;
    m.hy = m.ant() ? y + 0.02 : m.mantis() ? y + 0.29 : y + 0.045;
    const auto A = [&](const List<YZ>& pts, double z0) { return mapped(pts, [&](const YZ& p) { return YZ{y + p[0], z0 + p[1] * l}; }); };
    m.line = m.ant() ? (m.thickset ? A({{-0.005, 0}, {0.0, -0.1}, {-0.004, -0.2}, {-0.012, -0.3}, {-0.03, -0.38}}, -0.085) : A({{-0.012, 0}, {0.004, -0.095 * sqrt(fat)}, {0.0, -0.18 * sqrt(fat)}, {-0.012, -0.265 * sqrt(fat)}, {-0.035, -0.345 * sqrt(fat)}}, -0.1))
      : m.mantis() ? A({{0.0, 0}, {-0.012, -0.14}, {-0.03, -0.29}, {-0.045, -0.43}, {-0.05, -0.55}}, -0.08)
      : A({{-0.006, 0}, {-0.012, -0.12}, {-0.018, -0.24}, {-0.022, -0.35}, {-0.012, -0.45}}, -0.09);
    m.eyeR = h * by(0.36, 0.52, 0.42) * b("eyes");
    return m;
  });
}
/** An ant's four of glass, laid flat along its back; a mantis' and a grasshopper's leathery pair like a roof, with a fan of glass under it. */
List<WingPlan> wingPlans(const Traits& t) {
  const Plan& m = plan(t);
  const double y = m.y, stout = m.stout, w = t.body["wings"];
  const auto q = [&](const List<YZ>& p) { return mapped(p, [&](const YZ& e) { return YZ{e[0] * w, e[1] * w}; }); };
  if (m.ant()) {
    const double a = (12 * PI) / 180, r = sqrt(stout);
    return {
      {.root = {0.03 * r, y + 0.062 * r, 0.02}, .along = {sin(a), 0.1, -cos(a)}, .ahead = {1, 0.05, 0}, .front = q({{0, 0.02}, {0.2, 0.06}, {0.42, 0.075}, {0.64, 0.045}}), .back = q({{0, -0.02}, {0.16, -0.05}, {0.36, -0.1}}), .end = q({{0.36, -0.1}, {0.53, -0.105}, {0.64, -0.05}, {0.64, 0.045}}), .camber = 0.012 * w, .folds = V2{4, 0.0025}},
      {.root = {0.032 * r, y + 0.05 * r, -0.03}, .along = {sin(a * 1.7), 0.06, -cos(a * 1.7)}, .ahead = {1, 0.05, 0}, .front = q({{0, 0.018}, {0.15, 0.04}, {0.4, 0.03}}), .back = q({{0, -0.018}, {0.1, -0.05}, {0.24, -0.085}}), .end = q({{0.24, -0.085}, {0.36, -0.07}, {0.42, -0.03}, {0.4, 0.03}}), .camber = 0.008 * w, .folds = V2{3, 0.002}},
    };
  }
  const bool mantis = m.mantis();
  const double L = m.long_ * (mantis ? 0.6 : 0.62), top = mantis ? 0.022 + 0.06 * m.fat : 0.088;
  const auto z = [&](const List<YZ>& p) { return mapped(p, [&](const YZ& e) { return YZ{e[0] * w * L, e[1] * sqrt(w)}; }); };
  const V3 lean = mantis ? V3{0.9, -0.43, 0} : V3{0.42, -0.9, 0};
  return {
    {.root = {0.015 * stout, y + top, mantis ? 0.0 : -0.04}, .along = {0.012, mantis ? -0.1 : -0.03, -1}, .ahead = lean, .front = z({{0, 0.05}, {0.25, 0.1}, {0.65, 0.094}, {0.94, 0.045}}), .back = z({{0, 0.0}, {0.25, -0.004}, {0.6, -0.004}, {0.84, 0}}), .end = z({{0.84, 0}, {0.95, 0.004}, {0.99, 0.022}, {0.94, 0.045}}), .camber = 0.014, .folds = V2{3, 0.0014}},
    {.root = {0.014 * stout, y + top - 0.016, -0.04}, .along = {0.03, -0.09, -1}, .ahead = lean, .front = z({{0, 0.028}, {0.16, 0.07}, {0.38, 0.08}, {0.56, 0.05}}), .back = z({{0, 0.006}, {0.3, 0.01}, {0.56, 0.012}}), .end = z({{0.56, 0.012}, {0.62, 0.018}, {0.63, 0.034}, {0.56, 0.05}}), .camber = 0.004, .folds = V2{7, 0.0018}},
  };
}
CrawlerJoints bones(const Traits& t) {
  const Plan& m = plan(t);
  const double stout = m.stout, y = m.y, h = m.h, hy = m.hy, hz = m.hz, j = m.j, f = t.body["feelers"], hind = t.body["hind"];
  const Str& way = t.options["feelers"];
  const auto H = [&](double x, double u, double z) { return V3{x * h, hy + u * h, hz + z * h}; };
  const auto grown = [&](const List<V3>& fl) { return mapped(fl, [&](const V3& p, int i) { return i ? H(lerp(fl[0][0], p[0], f), lerp(fl[0][1], p[1], f), lerp(fl[0][2], p[2], f)) : H(p[0], p[1], p[2]); }); };
  const auto wing = [&] { return mapped(wingPlans(t), [&](const WingPlan& p) { const WingForm w(p); return List<V3>{p.root, w.at(0.6, 0.5).toArray(), w.at(0.6, 1).toArray()}; }); };
  if (m.mantis()) {
    const double s = stout;
    return {
      .body = {y, 0}, .chest = YZ{y + 0.02, 0.07}, .head = {hy - 0.02, hz - h * 0.55}, .abdomen = m.line, .eye = H(0.86, 0.3, 0.12),
      .jaws = {H(0.16, -0.62, 0.3), H(0.03, -0.92, 0.42)},
      .feelers = grown({{0.2, 0.42, 0.5}, {0.5, 1.5, 1.1}, {1.0, 2.6, 2.2}, {1.5, 3.1, 3.6}}),
      .arms = CrawlerJoints::Arms{.at = {{{0.036 * s, y + 0.2, 0.255}, {0.082 * s, y + 0.105, 0.315}, {0.062 * s, y - 0.005, 0.345}, {0.056 * s, y + 0.17, 0.475}, {0.05 * s, y + 0.31, 0.58}}}, .on = "Chest"},
      .legs = {{.hip = {0.045 * s, y - 0.035, 0.04}, .way = 34, .knee = {0.19, y + 0.1}, .ankle = {0.325, 0.07}, .foot = 0.41, .toe = 6}, {.hip = {0.042 * s, y - 0.035, -0.055}, .way = -42, .knee = {0.23, y + 0.12}, .ankle = {0.38, 0.07}, .foot = 0.475, .toe = -6}},
      .wings = wing(), .mouth = YZ{hy - h * 0.85, hz + h * 0.4},
    };
  }
  if (m.hopper()) return {
    .body = {y, 0}, .head = {hy, hz - h * 0.5}, .abdomen = m.line, .eye = H(0.56, 0.52, 0.12),
    .jaws = {H(0.24, -0.72, 0.28), H(0.05, -1.02, 0.36)},
    .feelers = grown(way == "long" ? List<V3>{{0.22, 0.62, 0.5}, {0.7, 1.9, 1.5}, {1.5, 2.7, 0.2}, {2.2, 2.6, -2.6}} : List<V3>{{0.22, 0.62, 0.5}, {0.5, 1.35, 1.2}, {0.85, 1.85, 2.0}, {1.1, 2.1, 2.7}}),
    .legs = {{.hip = {0.05 * stout, y - 0.07, 0.085}, .way = 46, .knee = {0.09, y - 0.03}, .ankle = {0.155, 0.065}, .foot = 0.21, .toe = 8}, {.hip = {0.056 * stout, y - 0.075, 0.01}, .way = -8, .knee = {0.1, y - 0.02}, .ankle = {0.175, 0.065}, .foot = 0.235}, {.hip = {0.062 * stout, y - 0.045, -0.055}, .way = -66, .knee = {0.3 * hind, y + 0.02 + 0.19 * hind}, .ankle = {0.335 * hind, 0.055}, .foot = 0.4 * hind, .toe = 4}},
    .wings = wing(), .mouth = YZ{hy - h * 0.95, hz + h * 0.35},
  };
  const double w = sqrt(stout);
  return {
    .body = {y, 0}, .head = {hy - 0.004, hz - h * 0.72}, .abdomen = m.line, .eye = H(0.74, 0.2, 0.2),
    .jaws = {H(0.4, -0.38, 0.72), H(0.05, -0.56, 0.8 + 0.88 * j)},
    .feelers = grown(way == "beads" ? List<V3>{{0.34, 0.18, 0.72}, {0.62, 0.62, 1.2}, {0.92, 0.85, 1.75}, {1.2, 0.72, 2.3}} : List<V3>{{0.24, 0.26, 0.78}, {0.66, 1.5, 0.86}, {1.12, 1.5, 1.75}, {1.42, 0.98, 2.6}}),
    .legs = {{.hip = {0.036 * w, y - 0.035, 0.07}, .way = 46, .knee = {0.135, y + 0.075}, .ankle = {0.225, 0.09}, .foot = 0.305, .toe = 8}, {.hip = {0.038 * w, y - 0.04, 0.005}, .way = -4, .knee = {0.145, y + 0.085}, .ankle = {0.24, 0.09}, .foot = 0.325}, {.hip = {0.036 * w, y - 0.035, -0.055}, .way = -48, .knee = {0.165, y + 0.1}, .ankle = {0.27, 0.095}, .foot = 0.37, .toe = -8}},
    .wings = t.options["wings"] == "four" ? wing() : List<List<V3>>{}, .mouth = YZ{hy - h * 0.55, hz + h * (m.thickset ? 0.9 : 1.15)},
  };
}
/** Down the middle of its left jaw: short ones are shovels that meet, long ones are sickles. */
struct JawLine { V3 a, m, c, e; double wide; };
template <class F> JawLine jawLine(double j, F o) {
  const double g = smoothstep(1.25, 1.6, j), J = sqrt(j);
  return {o(0.42, -0.4, 0.6), o(lerp(0.44, 0.66 * J, g), -0.5, 0.72 + 0.4 * j), o(lerp(0.31, 0.44 * J, g), -0.55, 0.74 + 0.78 * j), o(lerp(0.09, 0.04, g), -0.57, 0.8 + 0.9 * j), lerp(0.27 * J, 0.17 * J, g)};
}
/** The shin of a mantis' arm as it is modelled: where it ends, the way it faces out of the arm, and the way the thigh's groove looks. */
struct Blade { Vec3 end, out, under; };
Blade blade(const Kit& k) {
  const auto& at = crawlerOf(k.skel).joints.arms->at;
  const Vec3 a2(at[2]), a3(at[3]);
  Vec3 way = a3.clone().sub(a2), over(0, 0.6, -0.8);
  const double long_ = way.length();
  way.normalize();
  over.addScaledVector(way, -over.dot(way)).normalize();
  // (opened that far from lying back along the thigh)
  const double q = (34 * PI) / 180;
  const Vec3 d = way.clone().multiplyScalar(-cos(q)).addScaledVector(over, -sin(q));
  return {a3.clone().addScaledVector(d, long_ * 0.86), way.clone().multiplyScalar(sin(q)).addScaledVector(over, -cos(q)), over.clone().negate()};
}
constexpr double GROW = 1.9, BIG = 140;

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
const OwnClips& CLIPS() {
  static const OwnClips all{
    {"Idle", clip("Stand", "stand", 6, true, [](APose& p, double t, double u) {
      p.x += 0.06 * wave(u);
      p.roll -= 1.2 * wave(u);
      breathe(p, u * 3);
      fidget(p, u, 5, 1.3);
      gaze(p, {.up = 5 * wave(u + 0.2), .left = 16 * hold(t, 0.8, 0.92, 2.3, 2.42) - 14 * hold(t, 3.6, 3.7, 4.9, 5.05), .tilt = 9 * hold(t, 3.8, 3.92, 4.8, 5)});
      tail(p, {.up = 5 * hold(t, 2.5, 2.62, 2.7, 2.9), .left = 4 * wave(u + 0.1)});
      jaws(p, 0.4 * hold(t, 2.6, 2.7, 2.76, 2.86) + 0.4 * hold(t, 2.95, 3.03, 3.06, 3.16));
      tap(p, "R2", hold(t, 1.5, 1.6, 1.62, 1.74)).shift("L3", {.up = 0.4 * hold(t, 4.2, 4.3, 4.32, 4.44)});
      p.blink(blinks(t, 0.85, 3.65, 3.9, 5.5));
    })},
    {"Call", clip("Click its jaws", "voice", 1.4, false, [](APose& p, double t) {
      const double k = hold(t, 0.02, 0.2, 1.05, 1.35);
      double c = 0;
      for (const double s : {0.3, 0.48, 0.66, 0.92}) c += hold(t, s, s + 0.05, s + 0.07, s + 0.15);
      p.up += 9 * k + 3 * c;
      p.y += 0.12 * k;
      jaws(p, k * (1 - c));
      tail(p, {.up = 8 * k - 6 * c});
      feel(p, {.up = 14 * k, .out = 10 * k, .curl = 6 * c});
      p.head({.up = 5 * k - 7 * c});
      p.blink(0.4 * c);
    }, {.marks = {{"call", 0.33}}})},
    {"Threaten", clip("Rear and gape", "fight", 2.4, true, [](APose& p, double t, double u) {
      // up on four legs, the jaws wide, the hind body curled through under it
      p.up += 26;
      p.y += 0.22;
      p.z -= 0.12;
      p.left += 5 * wave(u);
      menace(p, 1, wave(u * 2));
      jaws(p, 0.95 + 0.15 * wave(t * 5));
      tail(p, {.up = -12, .curl = -58 - 6 * wave(u * 4)});
      feel(p, {.up = 10, .out = 14, .wave = 5, .at = u * 3});
      gaze(p, {.up = -12, .left = 8 * wave(u + 0.1)});
      p.blink(0.24);
      breathe(p, u * 3, 0.6);
    })},
    {"CarryLeaf", clip("Carry a leaf", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      // a sail over its head, and what wind there is goes into it
      if (p.skel.has("Leaf")) show(p, "Leaf", BIG).turn("Leaf", 4 * wave(u * 2 + 0.1), 0, 5 * wave(u + 0.2));
      go(p, a, "walk", u);
      p.roll += 3.5 * wave(u + 0.2);
      p.up += 5;
      p.head({.up = 9 + 2 * wave(u * 2), .tilt = 5 * wave(u + 0.1)});
      jaws(p, 0.42);
      feel(p, {.up = -10, .out = 22, .wave = 6, .at = u});
      tail(p, {.up = 5, .left = 5 * wave(u + 0.15)});
    }, {.strides = 1})},
    {"March", clip("March", "move", "walk", true, [](APose& p, double t, double u, const A& a) {
      // knees up, and all of it nods on the beat; every fourth step a look to the side
      const Gait& walk = a.gaits["walk"];
      go(p, a, walk.with({.stride = walk.stride * 0.86, .lift = 0.95, .curl = 26, .bob = {.much = 0.12, .times = 2, .at = 0.25}}), u);
      const double eyes = hold(t, 0.5, 0.56, 0.9, 0.97);
      p.up += 7;
      p.head({.up = 5 * wave(u * 2 + 0.2), .left = 34 * eyes});
      feel(p, {.up = 20 + 8 * wave(u * 2), .out = -4, .curl = 14});
      tail(p, {.up = 9 + 5 * wave(u * 2 + 0.1)});
      p.blink(0.2 * eyes);
    }, {.strides = 2})},
    {"Tug", clip("Tug at a straw", "tricks", 3, true, [](APose& p, double t, double u) {
      // feet braced ahead, and pull; it does not come; a breath, a better hold, and again
      const double v = mod(u * 2, 1), k = hold(v, 0.06, 0.3, 0.62, 0.86), sh = k * wave(t * 9);
      // (the straw lies on the ground however the head is held)
      if (p.skel.has("Straw")) show(p, "Straw", BIG).turn("Straw", -19 + 18 * k + sh, 0, 0);
      p.z -= 0.34 * k + 0.012 * sh;
      p.up += -5 + 13 * k;
      p.y -= 0.16 * k;
      p.shift("W", {.ahead = 0.12});
      for (const Str& id : legIds(p, "W")) p.shift(id, {.ahead = 0.14});
      p.head({.up = -14 + 5 * k, .tilt = 9 * k * (u < 0.5 ? 1 : -1) + sh});
      jaws(p, 0.12);
      tail(p, {.up = 14 * k - 4, .left = 6 * k * (u < 0.5 ? 1 : -1), .curl = -10 * k});
      feel(p, {.up = 16 - 20 * k, .out = 8 + 14 * k, .curl = -10 * k});
      p.blink(0.15 + 0.7 * k);
    })},
    {"Greet", clip("Tap feelers", "feel", 2.4, true, [](APose& p, double t, double u) {
      // quick as knitting, one after the other, on somebody who is not there
      p.up += 5;
      p.z += 0.1 + 0.03 * wave(u * 2);
      p.y += 0.05 * wave(u * 2);
      for (const char s : {'L', 'R'}) { const double d = s == 'L' ? 0 : 0.5, w = wave(t * 5 + d); feel(p, {.up = -10 + 17 * w, .out = -14 + 5 * wave(t * 2.5 + d), .curl = -8 + 14 * wave(t * 5 + d + 0.15)}, s); }
      gaze(p, {.up = 4 * wave(u * 2), .left = 7 * wave(u), .tilt = 12 * wave(u + 0.15)});
      jaws(p, 0.14 + 0.12 * wave(u * 4));
      point(p, "R1", hold(u, 0.45, 0.55, 0.85, 0.95), {.way = 66, .up = 2 + 8 * wave(t * 5), .far = 0.78});
      tail(p, {.up = 4 + 3 * wave(u * 2), .left = 7 * wave(u * 2)});
      p.blink(max(0.14, blinks(t, 0.8, 1.7)));
    })},
    {"LiftWeight", clip("Lift two nuts on a twig", "tricks", 4, true, [](APose& p, double t, double u) {
      // fifty times its own weight, or two hazelnuts: down, a breath, up, and hold it
      if (p.skel.has("Weight")) show(p, "Weight", BIG);
      const double v = mod(t, 2) / 2, k = keys(v, {{0, 0}, {0.12, -0.1}, {0.38, 1.04}, {0.46, 0.98}, {0.7, 1}, {0.94, 0.02}, {1, 0}}), sh = hold(v, 0.36, 0.46, 0.66, 0.74) * wave(t * 9);
      const V3 m = crawlerOf(p.skel).mouth;
      p.up += -9 + 34 * k + 0.5 * sh;
      p.y += -0.1 + 0.34 * k;
      p.z -= 0.18 * k;
      p.head({.up = -6 + 12 * k + 0.7 * sh});
      for (const char* s : {"L1", "R1"}) bring(p, s, 1, {0.115, m[1] - 0.012, m[2] + 0.05 + 0.002 * (s[0] == 'L' ? 0 : 1)});
      jaws(p, 0.2);
      tail(p, {.up = 10 * k - 3, .curl = -16 * k});
      feel(p, {.up = 8 + 6 * k, .out = 14, .wave = 3, .at = u * 4});
      p.blink(max(0.12, 0.75 * hold(v, 0.12, 0.26, 0.36, 0.5)));
    })},
  };
  return all;
}
OwnClips FEW() { return {{"CarryLeaf", std::nullopt}, {"March", std::nullopt}, {"Tug", std::nullopt}, {"Greet", std::nullopt}, {"LiftWeight", std::nullopt}}; }

/** A meal: what it has caught held in both arms and gone through like corn on the cob, `k` of the way. */
void dine(APose& p, double k, double u) {
  p.up += 4 * k;
  p.spine({.arch = (5 + 1.5 * wave(u)) * k});
  for (const char s : {'L', 'R'}) point(p, s == 'L' ? "LA" : "RA", k, {.way = 84, .up = -44 + 5 * wave(u * 2 + (s == 'L' ? 0 : 0.5)), .far = 0.82}), wrist(p, {.up = 12 * k}, s);
  p.head({.up = (-16 + 6 * wave(u * 4)) * k, .left = 7 * wave(u * 2) * k, .tilt = 6 * wave(u * 2 + 0.1) * k});
  jaws(p, k * (0.35 + 0.35 * wave(u * 10)));
  feel(p, {.up = 5 * k, .wave = 4 * k, .at = u * 3});
}
/** Its pincers as they are modelled, a little up or down. */
void lift2(APose& p, double up) { p.leg("LA", {.up = up}).leg("RA", {.up = -up}); }
/** A mantis: slow as a leaf in no wind, and then too quick to be seen. */
OwnClips MANTIS() {
  return {
    {"Idle", clip("Stand", "stand", 6, true, [](APose& p, double t, double u) {
      p.x += 0.12 * wave(u);
      p.roll -= 2.4 * wave(u);
      breathe(p, u * 2);
      fidget(p, u, 2, 0.6);
      gaze(p, {.up = 5 * wave(u + 0.2), .left = 46 * hold(t, 0.8, 1.05, 2.3, 2.6) - 40 * hold(t, 3.4, 3.6, 4.7, 5), .tilt = 16 * hold(t, 1.3, 1.5, 2.1, 2.4) - 14 * hold(t, 3.8, 4, 4.5, 4.7)});
      p.spine({.arch = 2 * wave(u + 0.2)});
      claws(p, 5 + 12 * hold(t, 2.7, 2.8, 2.86, 3.0));
      p.blink(blinks(t, 0.82, 3.42, 5.5));
    })},
    {"Pray", clip("Pray", "tricks", 5, true, [](APose& p, double t, double u) {
      // hands together, eyes shut; one opens to see who is coming
      p.up += 5;
      p.spine({.arch = 7 + 1.5 * wave(u)});
      for (const int g : {1, -1}) point(p, g > 0 ? "LA" : "RA", 1, {.way = 88, .up = -46 + 1.5 * wave(u * 2) * g, .far = 0.86}), wrist(p, {.up = 16, .out = -7}, g > 0 ? 'L' : 'R');
      claws(p, 0);
      p.head({.up = -17 + 3 * wave(u), .tilt = 3 * wave(u)});
      feel(p, {.up = -6, .wave = 3, .at = u * 2});
      tail(p, {.up = 3 + 2 * wave(u * 2)});
      breathe(p, u * 2);
      p.blink(1);
      if (p.skel.has("RightLid")) p.blink(1 - 0.75 * hold(t, 2.6, 2.75, 3.5, 3.7));
      p.look(14 * hold(t, 2.6, 2.75, 3.5, 3.7), 0);
    })},
    {"Sway", clip("Be a leaf in the wind", "stand", 4, true, [](APose& p, double t, double u, const A& a) {
      go(p, a, "stalk", u, {.much = 0});
      p.x += 0.34 * wave(u);
      p.roll -= 7 * wave(u) + 2.5 * wave(u * 2 + 0.1);
      p.left += 3 * wave(u + 0.25);
      p.spine({.twist = 5 * wave(u - 0.08)});
      p.head({.left = -4 * wave(u), .tilt = 8 * wave(u + 0.02)});
      tail(p, {.up = 3 * wave(u * 2), .left = 6 * wave(u - 0.15)});
      feel(p, {.wave = 9, .at = u * 2});
      lift2(p, 0.02 * wave(u));
      p.blink(max(0.2, blinks(t, 1.9)));
    })},
    {"Strike", clip("Strike", "fight", 1.3, false, [](APose& p, double t) {
      // drawn back a hair; out, shut on it, and back to its mouth
      const double w = hold(t, 0, 0.34, 0.42, 0.5), s = hold(t, 0.45, 0.53, 0.6, 0.8), hug = hold(t, 0.66, 0.84, 1.08, 1.3);
      p.z += -0.16 * w + 0.36 * s;
      p.up += 5 * w - 13 * s;
      p.spine({.arch = 7 * w - 13 * s});
      for (const char* i : {"LA", "RA"}) point(p, i, max(w, s, hug), {.way = lerp(lerp(66, 84, s), 88, hug), .up = lerp(lerp(-30, 10, s), -34, hug) + (i[0] == 'L' ? 0 : 4), .far = lerp(0.8, 0.97, s)});
      wrist(p, {.up = -62 * s + 24 * hug + 8 * w, .out = -5 * hug});
      claws(p, 8 + 122 * hold(t, 0.44, 0.5, 0.54, 0.6));
      p.head({.up = 9 * w + 13 * s - 12 * hug});
      jaws(p, 0.6 * hug * abs(wave(t * 5)));
      feel(p, {.up = -14 * s, .out = 10 * s});
      p.blink(0.3 * w);
    }, {.marks = {{"bite", 0.54}}})},
    {"Threaten", clip("Open like a flower", "fight", 3, true, [](APose& p, double t, double u) {
      // upright, arms flung wide, wings up behind it like a screen
      const double v = 0.5 + 0.5 * wave(u);
      p.up += 15;
      p.y += 0.12;
      p.left += 8 * wave(u);
      p.spine({.arch = 15});
      for (const int g : {1, -1}) point(p, g > 0 ? "LA" : "RA", 1, {.way = 12 + 4 * wave(u * 2) * g, .up = 24 + 6 * v, .far = 0.95}), wrist(p, {.up = 16, .out = 30}, g > 0 ? 'L' : 'R');
      claws(p, 74 + 14 * wave(u * 2));
      // (turned about their own length, so that they face whoever it is)
      wings(p, 0.95, 0.8 + 0.08 * wave(t * 8));
      p.both("Wing", 0, 0, 62).both("Hind", 0, 0, 62);
      tail(p, {.up = 20, .curl = 18 + 4 * wave(t * 3)});
      jaws(p, 0.5);
      gaze(p, {.up = -16, .left = -6 * wave(u)});
      feel(p, {.up = 6, .out = 16});
      p.blink(0.14);
    })},
    {"EatStart", clip("Get hold of it", "eat", 0.8, false, [](APose& p, double t) { dine(p, ramp(t, 0.1, 0.75), 0); claws(p, 5 + 40 * hold(t, 0.05, 0.25, 0.4, 0.6)); }, {.into = "Eat"})},
    {"Eat", clip("Eat", "eat", 3, true, [](APose& p, double t, double u) { dine(p, 1, u); claws(p, 5); breathe(p, u * 2, 0.6); p.blink(blinks(t, 1.2, 2.6)); })},
    {"EatEnd", clip("Let go of it", "eat", 0.8, false, [](APose& p, double t) { dine(p, 1 - ramp(t, 0.1, 0.75), 0); claws(p, 5 + 30 * hold(t, 0.05, 0.2, 0.3, 0.6)); }, {.into = "Idle"})},
    {"Happy", clip("Happy", "feel", 1.6, true, [](APose& p, double, double u) {
      // bobbing on four legs, one arm up and then the other
      p.y += 0.16 * abs(wave(u * 2)) - 0.04;
      p.roll += 5 * wave(u * 2 + 0.12);
      p.up += 6;
      p.spine({.arch = 6, .twist = 6 * wave(u)});
      for (const char s : {'L', 'R'}) { const double v = 0.5 + 0.5 * wave(u + (s == 'L' ? 0 : 0.5)); point(p, s == 'L' ? "LA" : "RA", 1, {.way = 30, .up = -14 + 52 * v, .far = 0.9}), wrist(p, {.up = 14, .out = 18}, s), claws(p, 14 + 70 * v, s); }
      p.head({.up = 5, .tilt = 13 * wave(u + 0.1)});
      tail(p, {.up = 7, .left = 8 * wave(u * 2)});
      feel(p, {.up = 8, .out = 10, .wave = 9, .at = u * 2});
      p.blink(0.45);
    })},
    {"Attack", clip("Lunge and strike", "fight", 1.2, false, [](APose& p, double t) {
      const double w = hold(t, 0, 0.3, 0.36, 0.46), s = hold(t, 0.38, 0.5, 0.58, 1.05);
      p.z += -0.3 * w + 0.62 * s;
      p.up += 10 * w - 9 * s;
      p.spine({.arch = 9 * w - 12 * s});
      for (const char* i : {"LA", "RA"}) point(p, i, max(w, s), {.way = lerp(50, 82, s), .up = lerp(8, 4, s) + (i[0] == 'L' ? 0 : 5), .far = 0.95});
      wrist(p, {.up = 20 * w - 54 * s});
      claws(p, 8 + 110 * hold(t, 0.26, 0.4, 0.46, 0.53));
      p.head({.up = 10 * s});
      jaws(p, 0.8 * hold(t, 0.4, 0.55, 0.7, 0.9));
      feel(p, {.up = 8 * w, .out = 14 * s, .curl = -10 * s});
    }, {.marks = {{"bite", 0.52}}})},
  };
}
/** (on its back its long neck is in line with the rest) */
OwnClips flat() {
  return over([](APose& p, double t, double, const A&, const Str& name) {
    const double k = name == "Dead" ? 1 : ramp(t, 0.4, 1.1);
    p.spine({.arch = 44 * k});
    p.head({.up = -10 * k});
  }, {{"Die", CRAWLER()["Die"]}, {"Dead", CRAWLER()["Dead"]}});
}

/** The hind legs of a grasshopper up against its wings: `k` of the way, `at` in the stroke. */
void fiddle(APose& p, double k, double at) {
  for (const char* s : {"L3", "R3"}) point(p, s, k, {.way = -84, .up = 13 + 15 * wave(at + (s[0] == 'L' ? 0 : 0.12)), .far = 0.52});
}
OwnClips HOPPER() {
  // (its first legs are short beside the hind ones)
  OwnClips all = over([](APose& p, double t) { p.shift("F", {.ahead = -0.3 * hold(t, 0.1, 0.8, 1.25, 1.8)}); }, {{"Stretch", CRAWLER()["Stretch"]}});
  all.take({
    {"Call", clip("Chirp", "voice", 2, false, [](APose& p, double t) {
      const double k = hold(t, 0.05, 0.3, 1.65, 1.95), on = hold(t, 0.32, 0.36, 0.62, 0.68) + hold(t, 0.76, 0.8, 1.04, 1.1) + hold(t, 1.18, 1.22, 1.52, 1.58);
      p.up += 6 * k;
      fiddle(p, k, t * 9);
      p.y += 0.02 * on * wave(t * 9);
      wings(p, 0.05 * k, 0);
      feel(p, {.up = 12 * k, .out = 8 * k, .wave = 3 * on, .at = t * 3});
      tail(p, {.up = 5 * k + 3 * on});
      gaze(p, {.up = 8 * k});
      p.blink(0.6 * k);
    }, {.marks = {{"call", 0.34}}})},
    {"Fiddle", clip("Fiddle for itself", "tricks", 4.8, true, [](APose& p, double t, double u) {
      // a long tune with its eyes shut, leaning into it
      p.roll += 5 * wave(u);
      p.left += 6 * wave(u + 0.2);
      p.up += 7 + 2 * wave(u * 2);
      fiddle(p, 1, t * 5);
      point(p, "L1", hold(u, 0.1, 0.2, 0.42, 0.52), {.way = 60, .up = 6 + 12 * wave(t * 2.5), .far = 0.7});
      feel(p, {.up = 6, .out = 10, .wave = 9, .at = u * 6});
      p.head({.left = 7 * wave(u + 0.3), .tilt = 11 * wave(u + 0.1)});
      tail(p, {.up = 4 + 3 * wave(u * 6), .left = 4 * wave(u)});
      p.blink(0.55 + 0.45 * ramp(wave(u * 2), -0.4, 0.4));
    })},
    {"Leap", clip("Leap", "move", 2.8, false, [](APose& p, double t) {
      // folded down tight; gone; over the top of it with its wings out, and down on all six
      const double c = hold(t, 0.05, 0.5, 0.62, 0.72), v = clamp((t - 0.66) / 1.24, 0, 1), rise = 4 * v * (1 - v), air = hold(t, 0.66, 0.76, 1.78, 1.92), land = hold(t, 1.84, 2.02, 2.06, 2.6), open = hold(t, 0.86, 1.06, 1.6, 1.84);
      p.y += -0.34 * c + 2.1 * rise - 0.32 * land;
      p.z -= 0.12 * c;
      p.up += 7 * c + keys(t, {{0.6, 0}, {0.8, 28}, {1.25, 4}, {1.8, -15}, {2.05, 3}, {2.5, 0}});
      wings(p, open, open * beatAt(t, 7));
      for (const Str s : {"L", "R"}) {
        point(p, s + "3", air, {.way = -82, .up = keys(t, {{0.66, -58}, {0.9, -30}, {1.3, -16}, {1.8, -56}}), .far = keys(t, {{0.66, 0.97}, {1.0, 0.96}, {1.4, 0.6}, {1.8, 0.7}})});
        for (const int i : {1, 2}) point(p, s + std::to_string(i), air, {.way = i == 1 ? 58.0 : -10.0, .up = keys(t, {{0.7, -40}, {1.2, -20}, {1.8, -52}}), .far = 0.74});
      }
      feel(p, {.up = 12 * c - 18 * air, .curl = 8 * land});
      tail(p, {.up = -4 * c + 6 * air});
      p.blink(blinks(t, 0.52, 2.0));
    }, {.tempo = false, .marks = {{"leap", 0.66}, {"land", 1.9}}})},
    {"Kick", clip("Kick", "fight", 1.2, false, [](APose& p, double t) {
      const double w = hold(t, 0.02, 0.3, 0.38, 0.46), s = hold(t, 0.4, 0.48, 0.56, 0.86);
      p.up += -7 * w - 16 * s;
      p.z += 0.12 * w + 0.16 * s;
      p.y += 0.06 * s;
      for (const char* i : {"L3", "R3"}) point(p, i, max(w, s), {.way = -86, .up = lerp(-12, 6, s) + (i[0] == 'L' ? 0 : 5), .far = lerp(0.42, 0.97, s)});
      tail(p, {.up = 8 * s});
      feel(p, {.up = -10 * s, .out = 10 * w});
      p.head({.up = 14 * s, .left = 16 * w});
      p.blink(0.7 * s);
    }, {.marks = {{"kick", 0.48}}})},
  });
  return all;
}
Named<Gait> mantisGaits() {
  const Named<double> beats{{"L1", 0}, {"R2", 0.06}, {"R1", 0.5}, {"L2", 0.56}};
  return crawl(6, {
    .walk = {.time = 3.4, .stride = 1.2, .down = 0.62, .beats = beats, .lift = 0.3, .bob = {.much = 0.03, .times = 2, .at = 0.25}, .roll = 3},
    .run = {.time = 2.0, .stride = 1.8, .down = 0.54, .beats = beats, .lift = 0.4},
    .stalk = {.time = 7, .stride = 0.8, .down = 0.8, .beats = beats, .lift = 0.32, .roll = 3.4},
  });
}

// ---- the drawing on it -------------------------------------------------------------------------------------------------------------------------
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const RGB &dark = c["dark"], &light = c["light"], &blush = c["blush"];
  if (const auto w = wingTint(p.on)) { const RGB* own = c.find(w->name); p.set(own ? *own : dark).tone(w->tone); return; }
  const LegPart* l = legOf(p);
  const Plan& m = plan(t);
  const double h = m.h, n = noise(p.x, p.y, p.z, 0.04, t.seed);
  const Str& pat = t.pattern;
  const bool skin = p.on.empty(), petal = pat == "petal";
  if (l && skin) {
    p.set(c["legs"]).mix(dark, 0.4 * joints(p, 0.05));
    if (pat == "mottled" || petal) p.mix(light, petal ? 0.6 * (1 - edge(abs(p.s - 0.5), 0.3, 0.1)) : 0).mix(dark, 0.45 * edge(mod(p.s * 3, 1), 0.62, 0.08) * (l->piece == "coxa" ? 0 : 1) * (petal ? 0 : 1));
    // the herring-bone on a jumping thigh, and its dark knee
    if (m.hopper() && l->n == 3) {
      if (l->piece == "femur") p.set(c["chest"]).mix(light, 0.75 * (1 - edge(abs(mod(p.s * 11 + abs(p.wide * 9), 1) - 0.5), 0.16, 0.08)) * (1 - edge(p.s, 0.7, 0.05))).mix(dark, 0.85 * edge(p.s, 0.92, 0.03));
      else if (l->piece == "tibia") p.set(c["shin"]).mix(dark, 0.8 * (1 - edge(p.s, 0.05, 0.03))).mix(light, 0.8 * (1 - edge(abs(p.s - 0.13), 0.035, 0.02)));
    }
  } else if (p.part == "gaster" || p.part == "node") {
    const double v = p.s * 5, f = v - floor(v), top = edge(p.ny, -0.2, 0.3);
    p.set(c["gaster"]);
    if (m.ant()) p.mix(dark, 0.55 * (1 - edge(f, 0.1, 0.05)) * edge(p.s, 0.06, 0.02));
    if (pat == "banded") p.mix(light, 0.85 * edge(f, 0.66, 0.05) * edge(p.s, 0.1, 0.02));
    if (pat == "amber") p.mix(light, 0.75 * edge(p.ny * 0.5 + p.nz * 0.3 + (n - 0.5) * 0.15, 0.1, 0.35)).mix(dark, 0.85 * (1 - edge(hypot((f - 0.22) * 0.4, abs(p.nx) - 0.0), 0.085 + 0.2 * (1 - top), 0.03)) * top);
    if (!m.ant()) p.mix(light, 0.5 * (1 - top)).mix(dark, 0.35 * (1 - edge(min(f, 1 - f), 0.07, 0.04)));
    if (petal) p.mix(blush, 0.55 * edge(f, 0.55, 0.15));
  } else if (p.part == "head") {
    const double x = abs(p.x) / h, y = (p.y - m.hy) / h;
    p.set(c["head"]);
    if (m.ant()) p.mix(dark, 0.4 * edge(y, 0.6, 0.25)).mix(light, 0.35 * (1 - edge(hypot(x / 0.34, (y + 0.42) / 0.3), 1, 0.08)) * edge(p.nz, 0.3, 0.1));
    else if (m.mantis()) p.mix(light, 0.45 * (1 - edge(max(x * 1.6 + y * 0.6, -y - 0.8), 0.24, 0.04)) * edge(p.nz, 0.2, 0.1)).mix(blush, petal ? 0.6 * edge(y, 0.3, 0.2) : 0);
    else p.mix(light, 0.6 * (1 - edge(abs(x - 0.36), 0.06, 0.03)) * edge(p.nz, 0.0, 0.2)).mix(c["shield"], 0.6 * edge(y, 0.55, 0.12));
  } else if (p.part == "jaw") p.set(c["jaw"]).mix(dark, 0.75 * edge(p.s, 0.55, 0.25));
  else if (p.part == "raptor" || p.part == "arm") {
    const bool raptor = p.part == "raptor";
    p.set(c["chest"]).mix(light, raptor ? 0.6 * edge(p.nz * 0.6 - p.ny * 0.5, 0.2, 0.3) : 0.1).mix(blush, petal ? 0.6 * edge(p.s, 0.5, 0.2) : 0);
    // the eye it has inside each arm, for show
    if (raptor && p.nx * sign(p.x) < -0.1 && !petal) p.mix(dark, 1 - edge(abs(p.s - 0.3), 0.1, 0.03)).mix(c["shield"], 1 - edge(abs(p.s - 0.3), 0.04, 0.02));
  } else {
    p.set(c["chest"]);
    if (p.part == "shield") p.set(c["shield"]).mix(dark, 0.6 * (1 - edge(abs(p.x), 0.006, 0.004))).mix(light, 0.8 * (1 - edge(abs(abs(p.x) - 0.045 - 0.12 * abs(p.z + 0.02)), 0.009, 0.005)) * edge(p.ny, 0.1, 0.2));
    if (m.mantis()) p.mix(dark, 0.4 * (1 - edge(abs(p.x), 0.004, 0.004)) * edge(p.ny, 0.3, 0.2)).mix(light, 0.35 * edge(-p.ny, 0.3, 0.3)).mix(blush, petal ? 0.5 * edge(p.ny, 0.4, 0.3) : 0);
    if (pat == "two") p.mix(dark, 0.35 * edge(p.ny, 0.55, 0.2));
  }
  if (pat == "mottled" && skin && p.part != "jaw") p.mix(dark, 0.4 * edge(cloud(p.x, p.y, p.z, 0.05, t.seed), 0.58, 0.05)).mix(light, 0.35 * edge(cloud(p.x, p.y, p.z, 0.04, t.seed + 5), 0.62, 0.05));
  if (p.on == "lid") p.set(c["head"]).tone(1.15).mix(light, 0.12);
  if (p.on.empty()) p.on = "skin";
  p.tone(0.94 + 0.12 * n);
  if (p.on == "skin") p.mix({1, 1, 1}, (m.ant() ? 0.7 : 0.35) * gloss(p, l ? 11 : 13, {0.42, 0.82, 0.38}, 0.3));
}

// ---- parts -------------------------------------------------------------------------------------------------------------------------------------
/** A piece cut out of a leaf, on its edge: `line` the way its middle goes, `wide` half its width; bitten round its rim; `out` the way it faces. */
void cut(Kit& k, const Pts& line, double wide, double thin, const Vec3& out, const Skin& skin) {
  const Curve c = curve(line);
  const auto w = [&](double f) { return wide * pow(sin(PI * clamp(0.06 + 0.9 * f, 0, 1)), 0.55) * (1 + 0.07 * abs(sin(f * 19))); };
  sweep(k.sink("leaf"), filled(27, [&](int i) { return c(double(i) / 26); }), [&](double f) { return Girth(thin, w(f)); }, skin, {.cols = 8, .caps = true, .up = out});
  for (const int g : {1, -1}) {
    const auto face = [&](double f, double u) {
      const Vec3 t = c(min(1, f + 0.02)).sub(c(max(0, f - 0.02))).normalize(), x = Vec3().crossVectors(t, out).normalize();
      return c(f).addScaledVector(x, u * w(f)).addScaledVector(out, thin * 0.9 * g * (1 - 0.5 * u * u));
    };
    k.cord("rib", {face(0.02, 0), face(0.3, 0), face(0.6, 0), face(0.96, 0)}, thin * 0.9, skin, {.cols = 5});
    for (const double f : {0.14, 0.32, 0.5, 0.68}) for (const int s : {1, -1}) k.cord("rib", {face(f, 0), face(f + 0.09, 0.42 * s), face(f + 0.13, 0.82 * s)}, thin * 0.5, skin, {.cols = 4});
  }
}
/** A lathe's profile, `r` times as big. */
List<V2> times(const List<V2>& prof, double r) { return mapped(prof, [&](const V2& q) { return V2{q[0] * r, q[1] * r}; }); }

void hardhat(Kit& k) {
  const Frame F = frame(k, "hat", clamp(k.need("hat").r, 0.05, 0.105) * 0.96, {.up = -0.24, .ahead = -0.12, .tilt = -7});
  const auto P = F.P;
  const auto d = F.d;
  const Skin& s = F.s;
  const double r = F.r;
  lathe(k.sink("shell"), times({{0.92, 0.06}, {1.02, 0.08}, {1.03, 0.14}, {0.98, 0.18}, {0.96, 0.4}, {0.84, 0.72}, {0.58, 0.95}, {0.28, 1.04}, {0, 1.06}}, r), F.m, s, {.cols = 26});
  lathe(k.sink("band"), times({{0.9, 0.1}, {0.94, -0.06}, {0.86, -0.08}, {0.84, 0.1}}, r), F.m, s, {.cols = 26});
  // the peak, and three ribs over the crown
  k.spike("shell", {P(0, 0.12, 0.72), P(0, 0.11, 1.08), P(0, 0.04, 1.36)}, r * 0.72, s, {.tip = 0.55, .cols = 12, .flat = 0.09, .up = d(0, 1, 0), .steps = 5});
  for (const double x : {0.0, 0.36, -0.36}) k.cord("rib", mapped(Doubles{-1.25, -0.75, -0.2, 0.35, 0.95}, [&](double a) { const double R = 0.99 * sqrt(1 - x * x * 0.9); return P(x, 0.16 + 0.95 * cos(a) * sqrt(1 - x * x), sin(a) * R); }), Girth(r * 0.045, r * 0.075), s, {.cols = 6, .up = d(0, 1, 0)});
  // the lamp on its bracket, its cord running back over the hat to a battery
  const Vec3 c = P(0, 0.56, 0.93), z = d(0, 0.18, 1), y = Vec3().crossVectors(z, d(1, 0, 0)).negate();
  const Mat4 lm = basis(d(1, 0, 0), z, y, c);
  lathe(k.sink("metal"), times({{0, -0.14}, {0.2, -0.12}, {0.25, 0.0}, {0.31, 0.14}, {0.31, 0.2}, {0.25, 0.2}}, r), lm, s, {.cols = 18});
  lathe(k.sink("glow"), times({{0.25, 0.17}, {0.16, 0.24}, {0, 0.27}}, r), lm, s, {.cols = 16});
  k.cord("cord", {P(0.1, 0.68, 0.84), P(0.2, 0.98, 0.42), P(0.18, 1.07, -0.1), P(0.1, 0.86, -0.66), P(0.05, 0.42, -0.98)}, r * 0.035, s, {.cols = 5});
  ball(k.sink("band"), basis(d(1, 0, 0), d(0, 1, 0), d(0, 0, 1), P(0, 0.32, -1.0)).multiply(Mat4().makeScale(r * 0.26, r * 0.18, r * 0.1)), s, {.rows = 8, .cols = 12, .warp = [](Vec3& q) { q.x = sign(q.x) * pow(abs(q.x), 0.4); q.y = sign(q.y) * pow(abs(q.y), 0.4); }});
  k.bead("tag", P(0.72, 0.52, 0.5), {r * 0.13, r * 0.1, r * 0.05}, s, {.rows = 6, .cols = 8, .turn = {-20, 55, 0}});
  // a strap under the chin
  const Anchor& g = k.need("hat");
  const Opt<Vec3> f = k.flesh.hit({0, k.j("Head")[1], g.at.z}, {0, -1, 0});
  if (f) for (const int e : {1, -1}) {
    const Opt<Vec3> q = k.flesh.hit({0, lerp(f->y, g.at.y, 0.42), g.at.z - r * 0.25}, {double(e), 0, 0}, 1, true);
    if (q) ribbon(k, "band", {P(0.92 * e, 0.0, -0.1), q->clone().add(Vec3(0.006 * e, 0, 0)), {0.004 * e, f->y - 0.005, g.at.z - r * 0.1}}, r * 0.06, Vec3(e, -0.2, 0), s, {.thick = r * 0.02});
  }
}
void basket(Kit& k) {
  const Anchor &g = k.need("girth"), &a = k.need("saddle");
  const double r = clamp(a.r * 1.2, 0.05, 0.078), H = 1.36;
  const Frame F = frame(k, "saddle", r, {.up = 0.02, .ahead = 0});
  const auto P = F.P;
  const auto d = F.d;
  const Skin& s = F.s;
  const auto R = [](double y) { return lerp(0.62, 0.98, smoothstep(0, 1.5, y)); };
  constexpr int N = 14;
  // the rods, and the willow woven in and out of them
  for (int i = 0; i < N; i++) { const double q = (double(i) / N) * TAU; k.cord("rod", mapped(Doubles{0, 0.5, 1, H}, [&](double y) { return P(sin(q) * R(y), y, cos(q) * R(y) * 0.86); }), r * 0.04, s, {.cols = 4}); }
  for (int j = 0; j < 10; j++) { const double y = 0.06 + j * 0.132; k.cord("willow", hoop(28, [&](double q) { const double o = 1 + 0.055 * cos((q * N) / 2 + (j % 2) * PI); return P(sin(q) * R(y) * o, y, cos(q) * R(y) * 0.86 * o); }), r * 0.074, s, {.closed = true, .cols = 5, .caps = false}); }
  for (const int e : {0, 1}) k.cord("rod", filled(40, [&](int i) { const double q = (double(i) / 40) * TAU, tw = q * 11 + e * PI; return P(sin(q) * (R(H) + 0.05 * cos(tw)), H + 0.02 + 0.05 * sin(tw), cos(q) * (R(H) + 0.05 * cos(tw)) * 0.86); }), r * 0.055, s, {.closed = true, .cols = 5, .caps = false});
  ball(k.sink("willow"), basis(d(1, 0, 0), d(0, 1, 0), d(0, 0, 1), P(0, 0.04, 0)).multiply(Mat4().makeScale(r * 0.6, r * 0.06, r * 0.52)), s, {.rows = 5, .cols = 14});
  // what is in it
  cut(k, {P(-0.35, 0.9, -0.1), P(-0.42, 1.7, -0.18), P(-0.62, 2.35, -0.4), P(-1.0, 2.8, -0.62)}, r * 0.55, r * 0.035, d(0.3, 0.15, 1), s);
  struct Berry { double x, y, z, q; };
  for (const Berry& b : {Berry{0.36, 1.42, 0.32, 0.3}, Berry{0.0, 1.46, 0.42, 0.26}, Berry{0.2, 1.68, 0.12, 0.27}}) {
    k.bead("berry", P(b.x, b.y, b.z), r * b.q, s, {.rows = 8, .cols = 12});
    k.cord("rib", {P(b.x, b.y + b.q * 0.9, b.z), P(b.x + 0.04, b.y + b.q * 1.25, b.z + 0.03), P(b.x + 0.14, b.y + b.q * 1.45, b.z)}, r * 0.025, s, {.cols = 4});
  }
  const Mat4 mu = basis(d(1, 0.35, 0), d(-0.35, 1, 0.1), d(0, -0.1, 1), P(0.42, 1.3, -0.3));
  lathe(k.sink("dot"), times({{0.13, -0.1}, {0.12, 0.45}, {0.11, 0.62}}, r), mu, s, {.cols = 10});
  lathe(k.sink("cap"), times({{0.12, 0.56}, {0.4, 0.52}, {0.44, 0.58}, {0.36, 0.76}, {0.16, 0.88}, {0, 0.9}}, r), mu, s, {.cols = 16});
  for (int i = 0; i < 7; i++) { const double q = i * 2.4, o = 0.1 + 0.22 * sqrt(double(i) / 7); k.bead("dot", Vec3(sin(q) * o * r, (0.89 - o * o * 1.9) * r, cos(q) * o * r).applyMatrix4(mu), {r * 0.05, r * 0.035, r * 0.05}, s, {.rows = 4, .cols = 7}); }
  // straps: round its forebody and up to the basket
  const List<RingPoint> ring = k.strap("strap", g.at, g.ahead, {.wide = r * 0.36, .thick = r * 0.09, .round = true, .skin = k.trunkAt});
  const int n = static_cast<int>(ring.size());
  for (const double f : {0.14, 0.86}) {
    const RingPoint& q = ring[static_cast<int>(round(n * f))];
    const double e = sign(q.p.x);
    k.cord("strap", {q.p, P(0.72 * e, 0.35, 0.3), P(0.96 * e, 0.95, 0.2), P(0.96 * e, H, 0.1)}, Girth(r * 0.04, r * 0.12), s, {.cols = 6, .up = {e, 0.2, 0}});
    k.cord("brass", hoop(10, [&](double t) { return P((0.9 + 0.03) * e, 0.8 + 0.13 * cos(t), 0.24 + 0.15 * sin(t)); }), r * 0.035, s, {.closed = true, .cols = 5, .caps = false});
  }
}
void toolbelt(Kit& k) {
  const Anchor& a = k.need("belt");
  const double r = clamp(a.r, 0.05, 0.13), w = clamp(r * 0.3, 0.018, 0.034), t = w * 0.24;
  const Skin s = k.on(a.bone);
  const List<RingPoint> ring = k.strap("belt", a.at, a.ahead, {.wide = w * 1.3, .thick = t, .skin = [&](const Vec3&) { return s; }});
  const int n = static_cast<int>(ring.size());
  const Vec3 z = a.ahead;
  const auto at = [&](double deg) {
    const double f = (mod(mod(deg, 360) + 360, 360) / 360) * n, u = f - floor(f);
    const int i = static_cast<int>(floor(f)) % n;
    return RingPoint{ring[i].p.clone().lerp(ring[(i + 1) % n].p, u), ring[i].n.clone().lerp(ring[(i + 1) % n].n, u).normalize()};
  };
  for (const double g : {0.44, -0.44}) k.cord("stitch", hoop(30, [&](double q) { const RingPoint e = at((q / TAU) * 360); return e.p.clone().addScaledVector(z, w * 1.3 * g).addScaledVector(e.n, t * 0.15); }), w * 0.035, s, {.closed = true, .cols = 4, .caps = false});
  // `P(deg)(down, out, along)`: hung on the belt at that place of it
  const auto P = [&](double deg) {
    const RingPoint e = at(deg);
    Vec3 dn = Vec3(0, -1, 0).addScaledVector(e.n, e.n.y).normalize();
    if (dn.lengthSq() < 0.5) dn.set(1, 0, 0);
    return [=](double u, double o, double l) { return e.p.clone().addScaledVector(dn, u * w).addScaledVector(e.n, o * w).addScaledVector(z, l * w); };
  };
  const auto frameAt = [&](double deg, const Vec3& c) {
    const RingPoint e = at(deg);
    const Vec3 up = Vec3(0, -1, 0).addScaledVector(e.n, e.n.y).normalize().negate();
    return basis(Vec3().crossVectors(up, e.n).normalize(), up, e.n, c);
  };
  const auto sq = [](double v, double e) { return sign(v) * pow(abs(v), e); };
  const auto box = [&](std::string_view ch, double deg, const Vec3& c, const V3& e) {
    ball(k.sink(ch), frameAt(deg, c).multiply(Mat4().makeScale(e[0] * w, e[1] * w, e[2] * w)), s, {.rows = 10, .cols = 16, .warp = [&](Vec3& q) { q.x = sq(q.x, 0.45), q.y = sq(q.y, 0.45), q.z = sq(q.z, 0.6); }});
  };
  // the buckle on top
  const auto top = P(0);
  k.cord("brass", {top(0, 0.1, -0.7), top(0.9, 0.1, -0.7), top(0.9, 0.1, 0.7), top(-0.9, 0.1, 0.7), top(-0.9, 0.1, -0.7)}, w * 0.11, s, {.cols = 6});
  k.cord("brass", {top(-0.8, 0.12, 0), top(0.9, 0.14, 0)}, w * 0.08, s, {.cols = 5});
  // a pouch with a flap and nails in it, on its left
  {
    const auto q = P(74);
    box("pouch", 74, q(0.7, 0.42, 0), {1.05, 1.05, 0.46});
    box("belt", 74, q(0.2, 0.56, 0), {1.12, 0.5, 0.42});
    k.bead("brass", q(0.6, 1.0, 0), w * 0.13, s, {.rows = 5, .cols = 8});
    for (const double l : {-0.5, -0.15, 0.25, 0.6}) {
      k.cord("steel", {q(0.1, 0.35, l), q(-0.62, 0.4 + 0.1 * l, l * 1.15)}, w * 0.055, s, {.cols = 5});
      k.bead("steel", q(-0.64, 0.4 + 0.1 * l, l * 1.15), {w * 0.13, w * 0.04, w * 0.13}, s, {.rows = 4, .cols = 7});
    }
  }
  // the hammer in its loop, on its right
  {
    const auto q = P(-78);
    k.cord("wood", {q(-0.4, 0.55, 0), q(0.8, 0.5, 0.05), q(2.3, 0.42, 0.12)}, w * 0.15, s, {.cols = 7});
    k.cord("steel", {q(-0.52, 0.6, -0.72), q(-0.52, 0.62, 0), q(-0.5, 0.6, 0.45)}, w * 0.24, s, {.cols = 8});
    k.bead("steel", q(-0.52, 0.6, -0.82), {w * 0.3, w * 0.3, w * 0.3}, s, {.rows = 6, .cols = 10});
    for (const double g : {0.13, -0.13}) k.spike("steel", {q(-0.5, 0.6 + g, 0.4), q(-0.42, 0.6 + g, 0.8), q(-0.1, 0.58 + g * 1.4, 1.1)}, w * 0.12, s, {.tip = 0.4, .cols = 6, .steps = 5});
    k.cord("belt", hoop(12, [&](double u) { return q(0.35, 0.5 + 0.36 * cos(u), 0.36 * sin(u)); }), Girth(w * 0.06, w * 0.2), s, {.closed = true, .cols = 6, .caps = false, .up = {0, 0, 1}});
  }
  // a spanner and a pencil in a sheath behind them
  {
    const auto q = P(118);
    box("pouch", 118, q(0.75, 0.3, 0), {0.75, 0.95, 0.3});
    k.cord("steel", {q(0.6, 0.3, 0.3), q(-0.75, 0.42, 0.34)}, w * 0.13, s, {.cols = 6});
    for (const int g : {1, -1}) k.spike("steel", {q(-0.7, 0.42, 0.34), q(-1.02, 0.44, 0.34 + 0.26 * g), q(-1.36, 0.46, 0.34 + 0.15 * g)}, w * 0.14, s, {.tip = 0.6, .cols = 6, .steps = 5});
    k.cord("lead", {q(0.6, 0.3, -0.32), q(-0.9, 0.4, -0.36)}, w * 0.12, s, {.cols = 6});
    k.spike("wood", {q(-0.9, 0.4, -0.36), q(-1.1, 0.42, -0.365), q(-1.28, 0.43, -0.37)}, w * 0.12, s, {.tip = 0.1, .cols = 6, .steps = 4});
  }
}
void bugle(Kit& k) {
  const Anchor& a = k.need("neck");
  const double r = clamp(a.r, 0.045, 0.085);
  const Skin s = k.on(a.bone);
  constexpr int n = 26;
  const List<RingPoint> ring = k.ring(a.at, a.ahead, n, r * 0.06);
  // the cord round it, twisted of two
  for (const int e : {0, 1}) k.cord("cord", filled(n * 2, [&](int i) {
    const RingPoint &q = ring[i / 2], &q2 = ring[((i + 1) / 2) % n];
    const double tw = i * 0.95 + e * PI;
    return q.p.clone().lerp(q2.p, 0.5).addScaledVector(a.ahead, cos(tw) * r * 0.055).addScaledVector(q.n, sin(tw) * r * 0.055);
  }), r * 0.06, s, {.closed = true, .cols = 5, .caps = false});
  // hung at its left side: a tube wound once round and a wide bell ahead
  const bool high = formOf(k.traits.options) == "ant";
  const Vec3 c = ring[static_cast<int>(round(n * (high ? 0.11 : 0.25)))].p.clone().add(high ? Vec3(r * 0.32, r * 0.34, -r * 0.3) : Vec3(r * 0.5, -r * 0.62, r * 0.1));
  const Vec3 Z = Vec3(0.2, high ? 0.16 : -0.05, 1).normalize(), Y(0, 1, 0), X = Vec3().crossVectors(Y, Z).normalize();
  const auto P = [&](double x, double y, double z) { return c.clone().addScaledVector(X, x * r).addScaledVector(Y, y * r).addScaledVector(Z, z * r); };
  List<Vec3> tube{P(-0.1, 0.34, -1.25), P(-0.09, 0.32, -0.7)};
  for (int i = 0; i < 27; i += 3) { const double t = double(i) / 26, g = t * TAU * 1.0 + PI * 0.5; tube.push_back(P(0.16 * (t - 0.5), 0.32 * sin(g) - 0.02, 0.62 * cos(g) - 0.1)); }
  tube.push_back(P(0.1, 0.3, 0.45));
  k.cord("brass", tube, r * 0.075, s, {.cols = 8});
  const Vec3 W = X.clone().cross(Z);
  lathe(k.sink("brass"), times({{0.075, 0}, {0.09, 0.25}, {0.15, 0.5}, {0.3, 0.72}, {0.46, 0.82}, {0.48, 0.85}, {0.44, 0.86}}, r), basis(X, Z, W, P(0.1, 0.3, 0.38)), s, {.cols = 22});
  lathe(k.sink("inside"), times({{0.44, 0.855}, {0.28, 0.73}, {0.12, 0.5}, {0, 0.42}}, r), basis(X, Z, W, P(0.1, 0.3, 0.38)), s, {.cols = 20});
  lathe(k.sink("brass"), times({{0, -0.02}, {0.12, -0.02}, {0.15, 0.02}, {0.08, 0.12}, {0.075, 0.24}}, r), basis(X, Z, W, P(-0.1, 0.34, -1.34)), s, {.cols = 14});
  for (const double z : {0.18, -0.38}) k.cord("brass", hoop(10, [&](double g) { return P(0.02 + 0.13 * cos(g), 0.31 + 0.06 * sin(g), z); }), r * 0.03, s, {.closed = true, .cols = 5, .caps = false});
  // the cord goes round it, with a tassel at each end
  for (const V2& w : {V2{0.62, high ? 0.06 : 0.14}, V2{-0.72, high ? 0.17 : 0.3}}) {
    const double z = w[0];
    const RingPoint& e = ring[static_cast<int>(round(n * w[1]))];
    k.cord("cord", {e.p, e.p.clone().lerp(P(0.0, 0.4, z), 0.55).add(Vec3(r * 0.12, 0, 0)), P(0.02, 0.36, z)}, r * 0.055, s, {.cols = 6});
    k.bead("cord", P(0.04, 0.24, z), r * 0.09, s, {.rows = 6, .cols = 8});
    for (int j = 0; j < 7; j++) { const double g = (double(j) / 7) * TAU; k.cord("silk", {P(0.04 + 0.03 * cos(g), 0.2, z + 0.03 * sin(g)), P(0.05 + 0.09 * cos(g), -0.02, z + 0.09 * sin(g)), P(0.05 + 0.1 * cos(g), -0.24, z + 0.1 * sin(g))}, r * 0.024, s, {.cols = 4}); }
  }
}
void boots(Kit& k) {
  sleeve(k, "boot", {.piece = 1, .from = 0.68, .to = 1, .off = 0.0085, .rim = "cuff", .n = 1});
  for (int i = 0; i < static_cast<int>(crawlerOf(k.skel).joints.legs.size()); i++) k.sides([&](int sg, const Str& side) {
    const Str no = std::to_string(i + 1);
    const Vec3 a = k.skel.where(side + "Foot" + no), b = k.skel.where(side + "Tip" + no);
    const Skin s = k.on(side + "Foot" + no);
    Vec3 z = b.clone().sub(a);
    const double len = z.length();
    z.normalize();
    const Vec3 y = Vec3(0, 1, 0).addScaledVector(z, -z.y).normalize(), x = Vec3().crossVectors(y, z);
    const LegWide w = legWide(k, i, 1, 0.97);
    const double r = w.r * 0.9 + 0.0135;
    const Vec3 c = a.clone().lerp(b, 0.58).addScaledVector(y, r * 0.22);
    const auto foot = [&](std::string_view ch, double wide, double top, double low, double l, double from = -1) {
      ball(k.sink(ch), basis(x, y, z, c).multiply(Mat4().makeScale(r * wide, r * wide, len * l)), s, {.rows = 12, .cols = 16, .warp = [&](Vec3& p) {
        const double blunt = sqrt(max(0, 1 - p.z * p.z)), f = blunt > 1e-4 ? pow(blunt, 0.5) / blunt : 1;
        p.x *= f * (1 + 0.16 * p.z);
        p.y = clamp(p.y * f * 1.05, low, top);
        p.z = max(p.z, from);
      }});
    };
    foot("boot", 1.0, 1.05, -0.62, 0.66);
    foot("cap", 1.04, 0.92, -0.5, 0.685, 0.42);
    foot("sole", 1.13, -0.46, -0.8, 0.7);
    k.bead("boot", {w.at.x * sg, w.at.y, w.at.z}, w.r + 0.0088, s, {.rows = 10, .cols = 16});
    k.bead("sole", c.clone().addScaledVector(z, -len * 0.38).addScaledVector(y, -r * 0.94), {r * 0.72, r * 0.22, r * 0.62}, s, {.rows = 5, .cols = 10});
    // crossed laces over the instep and a bow
    const auto q = [&](double u, double v) { return c.clone().addScaledVector(z, v * len).addScaledVector(x, u * r).addScaledVector(y, r * (1.07 - 0.36 * u * u)); };
    for (const double v : {-0.18, -0.02, 0.13}) for (const int g : {1, -1}) k.cord("lace", {q(0.5 * g, v), q(0, v + 0.055), q(-0.5 * g, v + 0.11)}, r * 0.07, s, {.cols = 4});
    tie(k, "lace", "lace", q(0, -0.24), {.x = x, .out = y.clone().addScaledVector(z, 0.5), .w = r * 0.75, .skin = s, .high = 0.16, .droop = 0.4});
  });
}
List<WearDef> wardrobe() {
  return {
    {.id = "ant-hardhat", .label = "Hard hat with a lamp", .about = "Yellow, scratched, and a lamp on it for the lower galleries.", .slot = "head",
     .channels = {{"shell", {"plastic", "#f2b62c"}}, {"rib", {"plastic", "#d9981c"}}, {"band", {"leather", "#4a3a30"}}, {"metal", {"metal", "#b8bcc0"}}, {"glow", {"glow", "#fff1b0"}}, {"cord", {"rubber", "#2c2a2e"}}, {"tag", {"cloth", "#f4f0e4"}}},
     .for_ = {"ant", "bee", "dragonfly", "butterfly"}, .build = hardhat},
    {.id = "ant-basket", .label = "Basket with a harvest", .about = "Willow, two straps, and in it a cut leaf, three berries and a mushroom. It is somebody else's turn tomorrow.", .slot = "back",
     .channels = {{"willow", {"straw", "#c99a55"}}, {"rod", {"straw", "#9a6a35"}}, {"strap", {"leather", "#6a4128"}}, {"brass", {"metal", "#cfa445"}}, {"leaf", {"leather", "#6fae3e"}}, {"rib", {"leather", "#b9d97a"}}, {"berry", {"plastic", "#c22f3f"}}, {"cap", {"leather", "#d9642f"}}, {"dot", {"cloth", "#f7f0de"}}}, .build = basket},
    {.id = "ant-toolbelt", .label = "Tool belt", .about = "A hammer, a spanner, a pouch of nails and a flat pencil. The nest does not dig itself.", .slot = "body",
     .channels = {{"belt", {"leather", "#7a4a2a"}}, {"pouch", {"leather", "#a56a3a"}}, {"brass", {"metal", "#d6a945"}}, {"steel", {"metal", "#aeb6bc"}}, {"wood", {"straw", "#d9a45c"}}, {"lead", {"plastic", "#d8463a"}}, {"stitch", {"cloth", "#ecd9b0"}}}, .build = toolbelt},
    {.id = "ant-bugle", .label = "Bugle", .about = "Brass, on a red cord with tassels. Four notes, and everybody is up.", .slot = "neck",
     .channels = {{"brass", {"metal", "#dcae3e"}}, {"inside", {"metal", "#9a6f24"}}, {"cord", {"knit", "#c4343a"}}, {"silk", {"cloth", "#e9c451"}}}, .build = bugle},
    {.id = "ant-boots", .label = "Work boots", .about = "Steel toes, red laces. Three pairs is a lot of laces.", .slot = "feet",
     .channels = {{"boot", {"leather", "#a4683a"}}, {"cuff", {"knit", "#d9cdb0"}}, {"sole", {"rubber", "#3a3230"}}, {"cap", {"metal", "#a9b0b5"}}, {"lace", {"cloth", "#cf3f34"}}},
     .for_ = {"ant", "bee", "dragonfly"}, .build = boots},
  };
}

// ---- the four a species is made of: its bones, its body, its coat, and whatever else is on it ---------------------------------------------------
Skel skeleton(const Traits& t) {
  const Plan& m = plan(t);
  const bool mantis = m.mantis();
  const V3 flat = mantis ? V3{0, -76, 25} : V3{0, -78, 62};
  const CrawlerWays ant{.head = 0.75, .low = 0.92, .jaw = {0, 40, 0}, .wings = t.options["wings"] == "four" ? List<CrawlerWays::Wing>{{.open = {2, -70, 0}, .beat = {48, 34}}, {.open = {2, -54, 0}, .beat = {48, 34}}} : List<CrawlerWays::Wing>{}, .rate = 8};
  const CrawlerWays other{.head = mantis ? 1 : 0.5, .low = mantis ? 0.72 : 0.84, .clawOpen = 34, .clawOver = {0, 0.6, -0.8}, .jaw = {0, 26, 0}, .wings = {{.open = flat, .beat = {44, 22}}, {.open = {0, flat[1] + 30, flat[2]}, .beat = {50, 34}, .grow = GROW}}, .rate = 7, .air = mantis ? 34.0 : 12.0};
  Skel s = crawler(onLegs(bones(t), t.body["legs"]), m.ant() ? ant : other);
  if (!m.ant()) return s;
  const V3 mouth = crawlerOf(s).mouth;
  s.bone("Leaf", "Head", mouth).bone("Weight", "Head", mouth).bone("Straw", "Head", mouth);
  return s;
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const Plan& m = plan(t);
  const double h = m.h, stout = m.stout, fat = m.fat, j = m.j, up = k.j("Body")[1] - m.y, w = sqrt(stout);
  const Kit::Local H0 = k.local("Head", h), B = k.local("Body");
  const List<V3> L = mapped(m.line, [&](const YZ& p) { return V3{0, p[0] + up, p[1]}; });
  const List<Str> n{"Abdomen", "Abdomen2", "Abdomen3", "Abdomen4"};
  const auto rings = [&](const Doubles& prof, const Doubles& at, double deep = 0.006) {
    grooves(k, "gaster", mapped(at, [&](double v) {
      const int a = static_cast<int>(min(static_cast<int>(L.size()) - 2, floor(v)));
      const double q = v - a, r = lerp(prof[a], prof[a + 1], q) * 1.08;
      return insects::Groove{.y = lerp(L[a][1], L[a + 1][1], q), .z = lerp(L[a][2], L[a + 1][2], q), .w = r, .up = r, .down = r};
    }), 0.008, deep);
  };
  const auto by = [](const Doubles& all, double v) { return mapped(all, [&](double q) { return q * v; }); };
  f.cell = 0.0112;
  if (m.ant()) {
    const auto o = [&](double x, double y, double z) { return H0(x, y + 0.004 / h, z + 0.72); };
    const double r = 0.052 * stout, y0 = B(0, 0, 0)[1];
    // three beads: the forebody with its saddle, a knot in the thread, the hind body
    f.tube({.part = "chest", .bones = {"Body"}, .keys = {{B(0, 0.004, 0.128 * (0.7 + 0.3 * stout)), r * 0.62}, {B(0, 0.012 * w, 0.075), {r * 1.02, r * 1.12}}, {B(0, 0.004, 0.01), {r * 0.88, r * 0.94}}, {B(0, 0.004, -0.055), {r * 0.84, r * 0.98}}, {B(0, -0.006, -0.105), r * 0.56}}, .k = 0.012, .cap = 0.8});
    f.crease({{r * 0.92, y0 + 0.02, 0.03}, {r * 0.5, y0 + r * 0.95, 0.024}, {0, y0 + r * 1.12, 0.022}}, 0.009, 0.01, "chest");
    f.crease({{-r * 0.92, y0 + 0.02, 0.03}, {-r * 0.5, y0 + r * 0.95, 0.024}, {0, y0 + r * 1.12, 0.022}}, 0.009, 0.01, "chest");
    const double g = 0.108 * sqrt(fat) * (0.45 + 0.55 * pow(fat, 0.35));
    if (m.thickset) {
      const Doubles prof = by({r * 0.98, 0.074, 0.088, 0.078, 0.036}, fat);
      f.tube({.part = "gaster", .bones = n, .keys = mapped(L, [&](const V3& p, int i) { return TubeKey{p, prof[i]}; }), .k = 0.016, .cap = 0.8});
      rings(prof, {0.55, 1.1, 1.65, 2.2, 2.8, 3.4});
    } else {
      f.tube({.part = "node", .bones = {"Abdomen"}, .keys = {{{0, L[0][1] + 0.002, L[0][2] + 0.012}, thick(k, 0.018 * w)}, {{0, L[0][1] + 0.004, L[0][2] - 0.012}, thick(k, 0.016 * w)}, {{0, lerp(L[0][1], L[1][1], 0.6) - 0.004, lerp(L[0][2], L[1][2], 0.92)}, thick(k, 0.019 * w)}}, .k = 0.01, .cap = 0.7});
      f.ball({.part = "node", .bone = "Abdomen", .at = {0, L[0][1] + 0.018, lerp(L[0][2], L[1][2], 0.4)}, .r = {0.029 * w, 0.04 * w, 0.021 * w}, .k = 0.012});
      List<V3> at = L;
      at[1][2] -= g * 0.32;
      f.tube({.part = "gaster", .bones = {n[1], n[2], n[3]}, .keys = {{at[1], g * 0.72}, {at[2], g * 1.05}, {at[3], g * 0.9}, {at[4], g * 0.34}}, .k = 0.008, .cap = 0.72});
      rings(by({0.02, g * 0.74, g * 1.05, g * 0.88, g * 0.3}, 1.02), {1.55, 2.1, 2.65, 3.2}, 0.0065);
    }
    // the head: a heart, broad behind, with a shield over the jaws
    f.tube({.part = "chest", .bones = {"Body", "Head"}, .keys = {{B(0, 0.002, 0.11), h * 0.36}, {o(0, -0.05, -0.5), h * 0.34}}, .k = 0.012});
    f.both([&] { f.ball({.part = "head", .bone = "Head", .at = o(0.36, 0.14, -0.22), .r = {h * 0.58, h * 0.62, h * 0.62}, .k = 0.016}); });
    f.ball({.part = "head", .bone = "Head", .at = o(0, -0.04, 0.18), .r = {h * 0.82, h * 0.7, h * 0.72}, .k = 0.024});
    f.ball({.part = "head", .bone = "Head", .at = o(0, -0.34, 0.6), .r = {h * 0.5, h * 0.24, h * 0.24}, .k = 0.02});
    f.crease({o(0, 0.66, -0.3), o(0, 0.62, 0.15), o(0, 0.42, 0.62)}, 0.007, 0.006, "head");
    const JawLine q = jawLine(j, o);
    f.both([&] { f.limb("jaw", 0.006, [&] { f.tube({.part = "jaw", .bones = {"LeftJaw"}, .keys = {{q.a, {h * 0.18, h * 0.17}}, {q.m, {h * q.wide, h * 0.13}}, {q.c, {h * q.wide * 1.06, h * 0.1}}, {q.e, {h * 0.08, thick(k, h * 0.05)}}}, .k = 0.006, .side = {1, 0, 0.2}}); }); });
    LegLook look = LEGS().insect.by(0.0172 * sqrt(w));
    look.coxa = 1.25;
    legs(k, [&](int) { return look; });
    return;
  }
  if (m.mantis()) {
    const auto o = [&](double x, double y, double z) { return H0(x, y + 0.02 / h, z + 0.55); };
    f.tube({.part = "chest", .bones = {"Body"}, .keys = {{B(0, 0.008, 0.075), 0.044 * stout}, {B(0, 0.004, 0.0), {0.056 * stout, 0.058 * stout}}, {B(0, 0, -0.09), {0.05 * stout, 0.05 * stout}}}, .k = 0.014, .cap = 0.7});
    f.tube({.part = "chest", .bones = {"Body", "Chest", "Chest", "Chest"}, .keys = {{B(0, 0.012, 0.06), 0.038 * w}, {B(0, 0.09, 0.145), {0.034 * w, 0.03 * w}}, {B(0, 0.18, 0.225), {0.05 * w, 0.036 * w}}, {B(0, 0.248, 0.29), {0.034 * w, 0.028 * w}}}, .k = 0.014, .cap = 0.6});
    f.tube({.part = "chest", .bones = {"Chest", "Head"}, .keys = {{B(0, 0.24, 0.285), 0.022}, {o(0, -0.12, -0.3), 0.024}}, .k = 0.01});
    const Doubles prof = by({0.044, 0.056, 0.068, 0.06, 0.026}, fat);
    f.tube({.part = "gaster", .bones = n, .keys = mapped(L, [&](const V3& p, int i) { return TubeKey{p, {prof[i] * 1.12, prof[i] * 0.86}}; }), .k = 0.016, .cap = 0.7});
    rings(prof, {0.5, 1, 1.5, 2, 2.5, 3, 3.5});
    // a triangle standing on its point, an eye at each upper corner
    f.tube({.part = "head", .bones = {"Head"}, .keys = {{o(0, 0.5, 0), {h * 0.34, h * 0.7}}, {o(0, 0.05, 0.06), {h * 0.4, h * 0.62}}, {o(0, -0.45, 0.16), {h * 0.32, h * 0.36}}, {o(0, -0.78, 0.24), {h * 0.2, h * 0.2}}}, .k = 0.012, .side = {0, 0, 1}, .cap = 0.7});
    f.both([&] { f.ball({.part = "head", .bone = "Head", .at = o(0.66, 0.3, 0.0), .r = h * 0.42, .k = 0.014}); });
    f.both([&] { f.limb("jaw", 0.005, [&] { f.tube({.part = "jaw", .bones = {"LeftJaw"}, .keys = {{o(0.17, -0.6, 0.28), h * 0.13}, {o(0.02, -0.92, 0.42), thick(k, h * 0.07)}}, .k = 0.005}); }); });
    // the arms: a long hip, a thigh with a groove in it, and a shin that shuts into the groove
    const auto& J = crawlerOf(k.skel).joints.arms->at;
    const Vec3 J2(J[2]), J3(J[3]);
    const Blade T = blade(k);
    const auto thigh = [&](double v) { return J2.clone().lerp(J3, v).toArray(); };
    f.both([&] {
      f.limb("arm", 0.012, [&] {
        f.tube({.part = "arm", .bones = {"LeftArm", "LeftForearm"}, .keys = {{J[0], 0.024 * w}, {J[1], 0.021 * w}, {J[2], 0.0175 * w}}, .k = 0.008});
        f.tube({.part = "raptor", .bones = {"LeftClaw"}, .keys = {{thigh(-0.04), {0.018 * w, 0.02 * w}}, {thigh(0.3), {0.026 * w, 0.037 * w}}, {thigh(0.66), {0.021 * w, 0.028 * w}}, {thigh(1.02), 0.0145 * w}}, .k = 0.01, .side = {1, 0, 0}});
      });
      f.limb("shin", 0.006, [&] { f.tube({.part = "arm", .bones = {"LeftFinger"}, .keys = {{J[3], 0.0135 * w}, {J3.clone().lerp(T.end, 0.55).addScaledVector(T.out, 0.008).toArray(), thick(k, 0.0115 * w)}, {T.end.toArray(), thick(k, 0.0055)}}, .k = 0.006}); });
    });
    LegLook look = LEGS().insect.by(0.0145 * w);
    look.coxa = 1.5;
    legs(k, [&](int) { return look; });
    if (k.opt("petals") == "some") f.both([&] {
      const List<CrawlLeg>& all = crawlerOf(k.skel).joints.legs;
      for (int i = 0; i < static_cast<int>(all.size()); i++) {
        const Str no = std::to_string(i + 1);
        const Vec3 a(k.j("LeftFemur" + no)), c(k.j("LeftTibia" + no)), m2 = a.clone().lerp(c, 0.62);
        const double q = (all[i].way * PI) / 180;
        f.limb("leg" + no, 0.008, [&] { f.tube({.part = "femur" + no, .bones = {"LeftFemur" + no}, .keys = {{m2.clone().lerp(a, 0.45).toArray(), 0.014}, {m2.clone().add(Vec3(0, -0.012, 0)).toArray(), {0.013, 0.043}}, {m2.clone().lerp(c, 0.8).toArray(), 0.012}}, .k = 0.008, .side = {-sin(q), 0, cos(q)}}); });
      }
    });
    return;
  }
  const auto o = [&](double x, double y, double z) { return H0(x, y, z + 0.5); };
  f.tube({.part = "chest", .bones = {"Body"}, .keys = {{B(0, 0.004, 0.13), {0.056 * w, 0.074 * w}}, {B(0, -0.004, 0.03), {0.078 * w, 0.096 * w}}, {B(0, -0.002, -0.08), {0.074 * w, 0.088 * w}}, {B(0, 0, -0.13), {0.06 * w, 0.07 * w}}}, .k = 0.016, .cap = 0.7});
  // the saddle over its shoulders, with a keel
  f.tube({.part = "shield", .bones = {"Body"}, .keys = {{B(0, 0.032, 0.152), {0.068 * w, 0.062 * w}}, {B(0, 0.034, 0.05), {0.083 * w, 0.075 * w}}, {B(0, 0.042, -0.05), {0.088 * w, 0.072 * w}}, {B(0, 0.052, -0.14), {0.05 * w, 0.045 * w}}}, .k = 0.004, .e = 2.3, .cap = 0.4});
  for (const double z : {0.085, 0.035}) f.crease({{-0.086 * w, B(0, 0.02, 0)[1], z - 0.01}, {-0.06 * w, B(0, 0.085, 0)[1], z - 0.004}, {0, B(0, 0.11, 0)[1], z}, {0.06 * w, B(0, 0.085, 0)[1], z - 0.004}, {0.086 * w, B(0, 0.02, 0)[1], z - 0.01}}, 0.007, 0.007, "shield");
  f.crease({B(0, 0.105, 0.17), B(0, 0.115, 0.05), B(0, 0.12, -0.05), B(0, 0.1, -0.16)}, 0.008, -0.007, "shield");
  const Doubles prof = by({0.066, 0.068, 0.062, 0.048, 0.022}, fat);
  f.tube({.part = "gaster", .bones = n, .keys = mapped(L, [&](const V3& p, int i) { return TubeKey{p, {prof[i] * 0.94, prof[i] * 1.06}}; }), .k = 0.016, .cap = 0.7});
  rings(prof, {0.45, 0.9, 1.35, 1.8, 2.25, 2.7, 3.15, 3.6});
  // a long face, upright, like a horse's
  f.tube({.part = "chest", .bones = {"Body", "Head"}, .keys = {{B(0, 0.03, 0.12), h * 0.6}, {o(0, 0.08, -0.2), h * 0.56}}, .k = 0.012});
  f.ball({.part = "head", .bone = "Head", .at = o(0, 0.3, 0), .r = {h * 0.74, h * 0.76, h * 0.68}, .k = 0.014});
  f.tube({.part = "head", .bones = {"Head"}, .keys = {{o(0, 0.42, 0.16), {h * 0.5, h * 0.5}}, {o(0, -0.2, 0.2), {h * 0.5, h * 0.52}}, {o(0, -0.72, 0.16), {h * 0.38, h * 0.42}}}, .k = 0.02, .side = {0, 0, 1}, .cap = 0.7});
  f.crease({o(-0.44, -0.36, 0.52), o(0, -0.42, 0.78), o(0.44, -0.36, 0.52)}, 0.006, 0.006, "head");
  f.both([&] { f.crease({o(0.2, 0.62, 0.66), o(0.2, 0.1, 0.76), o(0.24, -0.36, 0.7)}, 0.006, 0.005, "head"); });
  f.both([&] { f.limb("jaw", 0.005, [&] { f.tube({.part = "jaw", .bones = {"LeftJaw"}, .keys = {{o(0.27, -0.66, 0.26), h * 0.17}, {o(0.04, -1.0, 0.36), thick(k, h * 0.09)}}, .k = 0.005}); }); });
  LegLook look = LEGS().insect.by(0.0165 * w);
  look.coxa = 1.35;
  const LegLook jump{.r = 0.043 * sqrt(k.b("hind")), .femur = {{-0.06, 0.6}, {0.14, 1.08}, {0.32, 1.02}, {0.6, 0.6}, {0.86, 0.36}, {0.97, 0.44}, {1.03, 0.36}}, .tibia = {{0, 0.36}, {0.1, 0.32}, {0.6, 0.29}, {0.95, 0.35}, {1.03, 0.25}}, .foot = {{0, 0.27}, {0.5, 0.25}, {1, 0.22}}, .flat = 0.8, .bow = 0.01, .coxa = 0.8};
  legs(k, [&](int i) { return i < 2 ? look : jump; });
}

void parts(Kit& k) {
  const Traits& t = k.traits;
  const Plan& m = plan(t);
  const bool ant = m.ant(), mantis = m.mantis(), hopper = m.hopper();
  const double h = m.h, eyeR = m.eyeR, stout = m.stout, hy = m.hy, hz = m.hz, up = k.j("Body")[1] - m.y, w = sqrt(stout);
  const List<YZ>& line = m.line;
  const CrawlerJoints& J = crawlerOf(k.skel).joints;
  const V3 dir = mantis ? V3{0.66, 0.06, 0.8} : hopper ? V3{0.86, 0.12, 0.56} : V3{0.72, 0.16, 0.76};
  k.eye({.at = J.eye, .r = eyeR / (1 + 0.1 * t.toon), .dir = dir, .iris = mantis ? 0.86 : 0.78, .pupil = mantis ? 0.3 : 0.6, .lid = mantis ? 2.0 : 10.0, .rim = 0.13, .glint = 0.3});
  k.anchor("eye", {.bone = "Head", .at = J.eye, .ahead = dir, .r = eyeR});
  const Str way = k.opt("feelers");
  if (ant) feelers(k, "feeler", way == "beads" ? V2{0.0115, 0.0085} : V2{0.0088, 0.0105}, {.pieces = way == "beads" ? 11 : 9, .knob = way == "beads" ? 0.6 : 0.16});
  else feelers(k, "feeler", mantis ? V2{0.0055, 0.0028} : way == "long" ? V2{0.0062, 0.0028} : V2{0.0085, 0.0072}, {.pieces = mantis ? 14 : way == "long" ? 16 : 11, .knob = hopper && way != "long" ? 0.12 : 0.3});
  // the wings
  if (!ant || k.opt("wings") == "four") for (int i = 0; i < 2; i++) {
    WingPlan q = wingPlans(t)[i];
    q.root[1] += up;
    const WingForm f(q);
    const double z = k.b("wings");
    const bool leather = !ant && !i;
    const Venation V = ant ? (i ? venation({0.3, 0.68}, {0.35, 0.7, 0.55}) : venation({0.16, 0.36, 0.56, 0.78}, {0.32, 0.72, 0.56})) : i ? venation({0.08, 0.2, 0.32, 0.44, 0.56, 0.68, 0.8, 0.9}, {0.3, 0.6, 0.25}) : venation({0.18, 0.4, 0.62, 0.84}, {0.34, 0.66, 0.6});
    using insects::WingSpot;
    List<WingLayer> layers;
    if (leather) {
      layers.push_back({.on = "edge", .f = [](const WingSpot& s) { return s.fore - 0.012; }});
      if (hopper) for (int n = 0; n < 4; n++) layers.push_back({.on = "vein", .f = [v = Doubles{0.3, 0.48, 0.64, 0.8}[n], n](const WingSpot& s) { return hypot((s.v - v) * 0.5, (s.s - 0.5 - 0.13 * sin(n * 2.6)) * 0.09) - 0.0125; }, .tone = 0.9});
      else if (t.pattern == "petal") layers.push_back({.on = "blush", .f = [](const WingSpot& s) { return (0.62 - s.v) * 0.5; }, .tone = 1.05});
      else layers.push_back({.on = "edge", .f = [](const WingSpot& s) { return hypot((s.v - 0.42) * 0.5, (s.s - 0.62) * 0.09) - 0.011; }, .tone = 0.8});
    } else if (ant && !i) layers.push_back({.on = "edge", .f = [z](const WingSpot& s) { return max(s.fore - 0.01 * z, abs(s.v - 0.68) * 0.6 * z - 0.035 * z); }});
    f.draw(k, {.bone = i ? "Hind" : "Wing", .tip = i ? "HindTip" : "WingTip", .fold = 0.55, .ground = "wing", .glass = leather ? "" : ant ? "glass" : "fan", .layers = layers, .size = leather ? 0.017 : 0.024, .veins = V.lines, .vein = "vein", .r = leather ? V2{0.0016, 0.0019} : i && !ant ? V2{0.0011, 0.0013} : V2{0.0022, 0.0025}, .edge = leather ? 0.0036 : ant ? 0.0045 : 0.002});
  }
  // teeth on the jaws, thorns, spines
  if (ant) {
    const double s2 = sqrt(m.j);
    const JawLine q0 = jawLine(m.j, [&](double x, double y, double z) { return V3{x * h, hy + up + y * h, hz + z * h}; });
    const auto inn = [&](const V3& p, double r) { return Vec3(p).add(Vec3(-0.92, 0, -0.38).multiplyScalar(h * r)); };
    const Vec3 e = inn(q0.e, 0.02), c = inn(q0.c, q0.wide * 0.86), a = inn(q0.m, q0.wide * 0.86), d = Vec3(-0.8, 0, -0.35).normalize();
    k.sides([&](int s, const Str& side) {
      for (const double v : {0.14, 0.36, 0.58, 0.8}) {
        const Vec3 q = v < 0.5 ? e.clone().lerp(c, v * 2) : c.clone().lerp(a, v * 2 - 1);
        const double len = h * (v > 0.2 ? 0.17 : 0.2) * s2;
        const auto g = [&](double far) { const Vec3 p = q.clone().addScaledVector(d, len * far); return Vec3(p.x * s, p.y, p.z); };
        k.spike("spine", {Vec3(q.x * s, q.y, q.z), g(0.6), g(1)}, len * 0.36, k.on(side + "Jaw"), {.tip = 0.1, .cols = 5, .steps = 3});
      }
    });
    if (k.opt("thorns") == "some") {
      const double y = k.j("Body")[1];
      spines(k, "thorn", {{.from = {0.012, y + 0.01, 0.075}, .way = {0.45, 1, 0.15}, .len = 0.05, .r = 0.0095}, {.from = {0.012, y + 0.01, 0.01}, .way = {0.5, 1, -0.2}, .len = 0.045, .r = 0.009}, {.from = {0.012, y + 0.01, -0.07}, .way = {0.4, 0.8, -0.6}, .len = 0.055, .r = 0.0095}}, {.bone = "Body"});
      spines(k, "thorn", {{.from = {h * 0.3, hy + up + h * 0.1, hz - h * 0.3}, .way = {0.5, 0.75, -0.65}, .len = h * 0.5, .r = h * 0.1}}, {.bone = "Head"});
    }
    const V3 M = crawlerOf(k.skel).mouth;
    const Vec3 c0(M);
    const auto at = [&](double x, double y, double z) { return Vec3(M[0] + x, M[1] + y, M[2] + z).sub(c0).multiplyScalar(1 / BIG).add(c0); };
    cut(k, {at(0, -0.01, 0.0), at(0, 0.14, 0.03), at(0.0, 0.31, -0.08), at(0, 0.42, -0.26)}, 0.135 / BIG, 0.0055 / BIG, Vec3(1, 0, 0), k.on("Leaf"));
    // two hazelnuts on a twig, and a straw that leads away
    const Skin q = k.on("Weight");
    k.cord("twig", {at(-0.25, 0, 0.055), at(-0.08, 0.006, 0.05), at(0.09, -0.004, 0.05), at(0.25, 0, 0.055)}, 0.0105 / BIG, q, {.cols = 6});
    for (const int g : {1, -1}) {
      k.bead("nut", at(0.255 * g, 0, 0.055), {0.05 / BIG, 0.058 / BIG, 0.054 / BIG}, q, {.rows = 9, .cols = 14});
      k.bead("husk", at(0.255 * g, 0.036, 0.055), {0.04 / BIG, 0.026 / BIG, 0.043 / BIG}, q, {.rows = 6, .cols = 12});
      k.spike("husk", {at(0.255 * g, 0.05, 0.055), at(0.258 * g, 0.066, 0.055), at(0.262 * g, 0.078, 0.05)}, 0.008 / BIG, q, {.cols = 5, .steps = 3});
    }
    k.cord("husk", {at(0.0, -0.004, -0.01), at(0.01, -0.02, 0.18), at(-0.02, -0.075, 0.4), at(0.03, -0.14, 0.7), at(0.02, -0.17, 0.95)}, 0.0085 / BIG, k.on("Straw"), {.cols = 5});
    if (k.opt("waist") == "node") { const double y = k.j("Abdomen4")[1]; k.sides([&](int s) { k.cord("bristle", {{0.004 * s, y, line[4][1] + 0.01}, {0.02 * s, y + 0.01, line[4][1] - 0.03}, {0.034 * s, y + 0.02, line[4][1] - 0.05}}, 0.0022, k.on("Abdomen4"), {.cols = 4}); }); }
  }
  if (mantis) {
    const Vec3 A2(J.arms->at[2]), A3(J.arms->at[3]), way3 = A3.clone().sub(A2).normalize();
    const Blade T = blade(k);
    k.sides([&](int s, const Str& side) {
      const auto g = [&](const Vec3& p) { return Vec3(p.x * s, p.y, p.z); };
      const Skin th = k.on(side + "Claw"), sh = k.on(side + "Finger");
      for (int i = 0; i < 8; i++) for (const int e : {1, -1}) {
        const double v = 0.24 + i * 0.09, l = i % 2 ? 0.019 : 0.031;
        const Vec3 q = A2.clone().lerp(A3, v).addScaledVector(T.under, 0.027 * w * (1.12 - 0.5 * v)).add(Vec3(0.011 * e * w, 0, 0));
        k.spike("spine", {g(q), g(q.clone().addScaledVector(T.under, l * 0.6).addScaledVector(way3, l * 0.18)), g(q.clone().addScaledVector(T.under, l).addScaledVector(way3, l * 0.42))}, 0.0036, th, {.tip = 0.05, .cols = 5, .steps = 3});
      }
      for (int i = 0; i < 6; i++) {
        const Vec3 q = A3.clone().lerp(T.end, 0.22 + i * 0.12).addScaledVector(T.out, -0.006), d = T.out.clone().negate();
        k.spike("spine", {g(q), g(q.clone().addScaledVector(d, 0.012)), g(q.clone().addScaledVector(d, 0.02))}, 0.003, sh, {.tip = 0.05, .cols = 4, .steps = 2});
      }
      // the hook at its end, and the foot it walks on now and then
      const Vec3 e = T.end, d = e.clone().sub(A3).normalize();
      k.spike("spine", {g(e.clone().addScaledVector(d, -0.008)), g(e.clone().addScaledVector(d, 0.016)), g(e.clone().addScaledVector(d, 0.03).addScaledVector(T.out, -0.014))}, 0.0056, sh, {.tip = 0.05, .cols = 6, .steps = 5});
      k.cord("feeler", {g(e.clone().addScaledVector(d, -0.018).addScaledVector(T.out, 0.004)), g(e.clone().addScaledVector(d, 0.02).addScaledVector(T.out, 0.022)), g(e.clone().addScaledVector(d, 0.055).addScaledVector(T.out, 0.024))}, 0.0038, sh, {.cols = 5});
    });
  }
  if (hopper) {
    const Vec3 a(k.j("LeftTibia3")), c(k.j("LeftFoot3"));
    const double q = (J.legs[2].way * PI) / 180;
    const Vec3 back = Vec3(cos(q), 0.25, sin(q)).normalize(), sd(-sin(q), 0, cos(q)), dn = c.clone().sub(a).normalize();
    k.sides([&](int s, const Str& side) {
      const auto g = [&](const Vec3& v) { return Vec3(v.x * s, v.y, v.z); };
      for (int i = 0; i < 7; i++) for (const int e : {1, -1}) {
        const Vec3 p = a.clone().lerp(c, 0.26 + i * 0.1).addScaledVector(back, 0.007).addScaledVector(sd, 0.007 * e);
        k.spike("spine", {g(p), g(p.clone().addScaledVector(back, 0.012).addScaledVector(dn, 0.004)), g(p.clone().addScaledVector(back, 0.021).addScaledVector(sd, 0.005 * e).addScaledVector(dn, 0.012))}, 0.0034, k.on(side + "Tibia3"), {.tip = 0.05, .cols = 5, .steps = 3});
      }
    });
  }
  const double fur = k.b("fur");
  if (fur > 0.05 && ant) bristles(k, [&](const ShagAt& p) {
    for (const char* part : {"gaster", "chest", "head", "node"}) if (startsWith(p.part, part)) return 0.85 * min(1, fur);
    return p.part.find("femur") != p.part.npos || p.part.find("tibia") != p.part.npos ? 0.5 * min(1, fur) : 0;
  }, {.len = 0.026 * sqrt(fur), .wide = 0.003, .gap = 0.027, .rise = 0.7, .sink = "bristle"});
  tips(k, 0.014 * w, 0.0036 * w, "thorn");
  // where things are worn
  const double y = k.j("Body")[1];
  /** How far the skin is from a place in the middle of it, all round. */
  const auto wide = [&](const V3& at, const V3& ahead, int n) { double a = 0; for (const RingPoint& q : k.ring(at, ahead, n)) a += q.p.distanceTo(Vec3(at)); return a / n; };
  if (mantis) {
    const V3 at{0, y + 0.125, 0.175}, d{0, 0.74, 0.67};
    const Vec3 top = *k.flesh.hit(at, {0, 0.67, -0.74}, 1, true);
    const double r = wide(at, d, 12);
    k.anchor("girth", {.bone = "Chest", .at = at, .up = {0, 0.67, -0.74}, .ahead = d, .r = r});
    k.anchor("saddle", {.bone = "Chest", .at = top, .up = {0, 0.82, -0.57}, .r = r * 1.25});
    k.anchor("belt", {.bone = "Body", .at = {0, y, 0.045}, .ahead = {0, 0, 1}, .r = 0.055 * stout});
    k.anchor("neck", {.bone = "Chest", .at = {0, y + 0.236, 0.28}, .up = {0, 0.6, -0.8}, .ahead = {0, 0.8, 0.6}, .r = 0.036 * w});
  } else {
    const V3 at{0, y + 0.006, ant ? 0.05 : 0.09}, belt = ant ? V3{0, lerp(line[1][0], line[2][0], 0.6) + up, lerp(line[1][1], line[2][1], 0.8)} : V3{0, line[1][0] + up, line[1][1]};
    const Vec3 top = *k.flesh.hit(at, {0, 1, 0}, 1, true);
    const Vec3 side = *k.flesh.hit(at, {1, 0, 0}, 1, true);
    const double r = wide(belt, {0, 0, 1}, 12);
    if (ant) { const V3 q{0, y + 0.008, 0.099 * (0.7 + 0.3 * stout)}; k.anchor("neck", {.bone = "Body", .at = q, .up = {0, 1, 0}, .ahead = {0, 0, 1}, .r = wide(q, {0, 0, 1}, 14)}); }
    k.anchor("girth", {.bone = "Body", .at = at, .r = side.x});
    k.anchor("saddle", {.bone = "Body", .at = top, .up = {0, 1, 0.04}, .r = side.x});
    k.anchor("belt", {.bone = ant ? "Abdomen2" : "Abdomen", .at = belt, .ahead = {0, 0, 1}, .r = r});
    if (hopper) { const V3 q{0, y + 0.02, 0.135}; k.anchor("neck", {.bone = "Body", .at = q, .up = {0, 1, -0.1}, .ahead = {0, 0.1, 1}, .r = wide(q, {0, 0.1, 1}, 14)}); }
  }
  places(k, {});
}

SpeciesDef ant() {
  const OwnClips none{{"OpenWings", std::nullopt}, {"TakeOff", std::nullopt}, {"Fly", std::nullopt}, {"Hover", std::nullopt}, {"Land", std::nullopt}};
  const auto after = [](OwnClips first, const OwnClips& more) { return first.take(more); };
  const OwnClips mantis = after(after(FEW(), flat()), alive(FLYING(), MANTIS())), hopper = after(FEW(), alive(FLYING(), HOPPER()));
  return {
    .id = "ant",
    .label = "Ant",
    .about = "Three beads on a string, six long legs and a good grip. Nobody is in charge and it gets done. With them a termite, two mantises that pray, and two that jump and fiddle.",
    .group = "small",
    .plan = "crawler",
    .scale = 0.11,
    .sliders = {
      {"head", {"Head", 0.7, 1.8}},
      {"jaws", {"Jaws", 0.5, 1.8}},
      {"eyes", {"Eyes", 0.6, 1.5}},
      {"feelers", {"Feelers", 0.5, 1.5}},
      {"stout", {"Forebody", 0.75, 1.6}},
      {"gaster", {"Hind body", 0.65, 2.2}},
      {"long", {"Length of the hind body", 0.7, 1.5}},
      {"legs", {"Legs", 0.7, 1.5}},
      {"hind", {"Jumping legs", 0.7, 1.35}},
      {"wings", {"Wings", 0.7, 1.35}},
      {"fur", {"Bristles", 0, 1.6}},
    },
    .options = {
      {"form", {"It is", {"ant", "mantis", "hopper"}}},
      {"waist", {"Waist", {"node", "none"}}},
      {"feelers", {"Feelers", {"elbow", "beads", "long"}}},
      {"wings", {"Wings of an ant", {"none", "four"}}},
      {"thorns", {"Thorns", {"none", "some"}}},
      {"petals", {"Petals on its legs", {"none", "some"}}},
    },
    .patterns = {"plain", "two", "banded", "amber", "mottled", "petal"},
    .shapedBy = {"pattern"},
    .colors = {{"head", "#8a2f1f"}, {"chest", "#9a3a22"}, {"gaster", "#3a1d1a"}, {"legs", "#6a2a1e"}, {"light", "#e8b07a"}, {"dark", "#1f1214"}, {"jaw", "#7a3a22"}, {"eyes", "#c98a2e"}, {"feeler", "#6a2a1e"}, {"bristle", "#d9b48a"}, {"shield", "#6f8f3a"}, {"shin", "#c9573a"}, {"blush", "#e88aa8"}, {"wing", "#d8e4e4"}, {"edge", "#7a5a3a"}, {"vein", "#6a4a34"}, {"fan", "#e8dcb8"}, {"leaf", "#6fae3e"}, {"rib", "#b9d97a"}},
    .breeds = {
      {"red", {.label = "Red wood ant", .about = "Builds a hill as high as a man out of pine needles, one at a time, and defends it from walkers.", .pattern = "two"}},
      {"black", {.label = "Black garden ant", .about = "It has found your sugar. It has told the others. It was not personal.", .size = 0.7, .body = {{"head", 0.92}, {"stout", 0.88}, {"gaster", 1.3}, {"legs", 0.88}, {"eyes", 1.2}, {"jaws", 0.72}, {"feelers", 1.08}, {"fur", 0.45}}, .pattern = "banded", .colors = {{"head", "#2e2a33"}, {"chest", "#34303a"}, {"gaster", "#27242e"}, {"legs", "#4a3834"}, {"light", "#6d6674"}, {"bristle", "#a8a2b0"}, {"dark", "#120f13"}, {"jaw", "#5a3a2c"}, {"eyes", "#d9a24a"}, {"feeler", "#4a3630"}}}},
      {"leafcutter", {.label = "Leafcutter", .about = "It does not eat the leaf. It feeds it to a mushroom, and eats the mushroom. This is farming.", .size = 1.0, .body = {{"head", 1.22}, {"stout", 1.02}, {"gaster", 0.84}, {"legs", 1.22}, {"jaws", 1.2}, {"eyes", 0.95}, {"fur", 0.4}}, .options = {{"thorns", "some"}}, .colors = {{"head", "#b5562a"}, {"chest", "#a84c26"}, {"gaster", "#8f3f22"}, {"legs", "#a8522c"}, {"light", "#f0b878"}, {"dark", "#4a1e14"}, {"jaw", "#6a2c1a"}, {"eyes", "#3a2a22"}, {"feeler", "#a8522c"}, {"bristle", "#f0cfa0"}}}},
      {"bullet", {.label = "Bullet ant", .about = "An inch of bad news. It squeaks first, out of politeness.", .size = 1.6, .body = {{"head", 1.0}, {"stout", 1.42}, {"gaster", 1.15}, {"long", 1.2}, {"legs", 1.12}, {"jaws", 1.4}, {"eyes", 0.85}, {"fur", 1.6}, {"feelers", 1.2}}, .colors = {{"head", "#5a3024"}, {"chest", "#4a2820"}, {"gaster", "#3a2220"}, {"legs", "#5f3626"}, {"light", "#c08a5a"}, {"dark", "#150d0e"}, {"jaw", "#6a3a24"}, {"eyes", "#d96a2e"}, {"feeler", "#4a2c24"}, {"bristle", "#e3ab63"}}}},
      {"soldier", {.label = "Soldier ant", .about = "Mostly head. It stands in the doorway, and the door is its head.", .size = 1.3, .body = {{"head", 1.72}, {"stout", 1.08}, {"gaster", 0.9}, {"legs", 1.08}, {"jaws", 1.7}, {"eyes", 0.7}, {"feelers", 0.9}, {"fur", 0.5}}, .pattern = "two", .colors = {{"head", "#c98a4a"}, {"chest", "#a8622e"}, {"gaster", "#5a2f20"}, {"legs", "#8f5028"}, {"light", "#f3d3a0"}, {"dark", "#3a1c14"}, {"jaw", "#4a2418"}, {"eyes", "#3a2a26"}, {"feeler", "#8f5028"}}}},
      {"honeypot", {.label = "Honeypot ant", .about = "A living jar. The others fill it up in the good months and come round with a cup in the bad ones.", .size = 0.95, .body = {{"head", 0.98}, {"stout", 0.95}, {"gaster", 2.05}, {"legs", 1.12}, {"jaws", 0.85}, {"eyes", 1.1}, {"long", 0.82}, {"fur", 0.25}}, .pattern = "amber", .colors = {{"head", "#d9973a"}, {"chest", "#c9842e"}, {"gaster", "#e08a1c"}, {"legs", "#b8752e"}, {"light", "#ffd876"}, {"dark", "#6a3416"}, {"jaw", "#8a4a20"}, {"eyes", "#5a3a2a"}, {"feeler", "#b8752e"}}}},
      {"queen", {.label = "Queen ant", .about = "She flies once in her life, on a warm evening in July, and then takes her wings off and starts a town.", .size = 1.5, .body = {{"head", 0.92}, {"stout", 1.5}, {"gaster", 1.42}, {"long", 1.12}, {"legs", 0.98}, {"jaws", 0.8}, {"eyes", 1.2}, {"feelers", 0.9}}, .options = {{"wings", "four"}}, .pattern = "banded", .colors = {{"head", "#4a2a24"}, {"chest", "#4f2c24"}, {"gaster", "#3a221f"}, {"legs", "#6a3a28"}, {"light", "#c9925a"}, {"dark", "#1c1012"}, {"jaw", "#6a3a26"}, {"eyes", "#d9a24a"}, {"feeler", "#6a3a28"}, {"wing", "#e3dcc4"}}, .clips = alive(FLYING(), {{"CarryLeaf", std::nullopt}, {"LiftWeight", std::nullopt}})}},
      {"termite", {.label = "Termite", .about = "Not an ant, and it would like that written down. Soft, white, blind, and it has eaten the piano.", .size = 0.8, .body = {{"head", 1.08}, {"stout", 1.12}, {"gaster", 0.95}, {"legs", 0.76}, {"jaws", 0.8}, {"eyes", 0.62}, {"feelers", 0.95}, {"fur", 0.25}}, .options = {{"waist", "none"}, {"feelers", "beads"}}, .pattern = "banded", .colors = {{"head", "#d99a4a"}, {"chest", "#e9d3a8"}, {"gaster", "#e6d6b4"}, {"legs", "#e0c08a"}, {"light", "#fbf3dc"}, {"dark", "#9a6a3a"}, {"jaw", "#6a3a20"}, {"eyes", "#5a3a2c"}, {"feeler", "#d9b070"}}}},
      {"mantis", {.label = "Praying mantis", .about = "It stands with folded hands and looks at you over its shoulder, which almost nobody else that size can do. Do not take it for piety.", .size = 2.1, .body = {{"eyes", 1}, {"feelers", 1}, {"legs", 1}}, .options = {{"form", "mantis"}}, .colors = {{"head", "#7fb043"}, {"chest", "#79a93f"}, {"gaster", "#8fbf55"}, {"legs", "#86b04a"}, {"light", "#d9e89a"}, {"dark", "#3f5a24"}, {"jaw", "#a8b85a"}, {"eyes", "#d9d06a"}, {"feeler", "#8a7a3a"}, {"shield", "#f1e8c0"}, {"wing", "#6f9f3a"}, {"edge", "#c9b56a"}, {"vein", "#a8c86a"}, {"fan", "#e8efc8"}, {"blush", "#a8c86a"}}, .clips = mantis, .gaits = mantisGaits()}},
      {"orchid", {.label = "Orchid mantis", .about = "A flower with opinions. Butterflies come to it of their own accord.", .size = 1.6, .body = {{"eyes", 1.1}, {"feelers", 0.75}, {"legs", 0.86}, {"gaster", 1.4}, {"long", 0.86}, {"stout", 1.1}, {"wings", 0.96}}, .options = {{"form", "mantis"}, {"petals", "some"}}, .pattern = "petal", .colors = {{"head", "#f6e6ea"}, {"chest", "#f8ecee"}, {"gaster", "#fbf1ee"}, {"legs", "#f4d3dc"}, {"light", "#fffaf4"}, {"dark", "#b8607c"}, {"jaw", "#d99ab0"}, {"eyes", "#c96a9a"}, {"feeler", "#c98aa0"}, {"shield", "#f7d3a0"}, {"wing", "#fbf2ee"}, {"edge", "#e89ab4"}, {"vein", "#efc3d0"}, {"fan", "#fdf3f0"}, {"blush", "#ee9ab6"}}, .clips = mantis, .gaits = mantisGaits()}},
      {"grasshopper", {.label = "Grasshopper", .about = "It plays all summer on its own legs. When it has had enough of you it is suddenly somewhere else.", .size = 1.7, .options = {{"form", "hopper"}}, .colors = {{"head", "#8fb84a"}, {"chest", "#86ad42"}, {"gaster", "#b8c25a"}, {"legs", "#8fae4a"}, {"light", "#f0e6a0"}, {"dark", "#33401f"}, {"jaw", "#6a5a2a"}, {"eyes", "#b8642e"}, {"feeler", "#a8763a"}, {"shield", "#6a9438"}, {"shin", "#d9503a"}, {"wing", "#7f8f42"}, {"edge", "#d9cf8a"}, {"vein", "#55662e"}, {"fan", "#e8653f"}}, .clips = hopper}},
      {"cricket", {.label = "Cricket", .about = "It lives behind the stove and knows one song. The house is thought to be lucky.", .size = 1.25, .body = {{"head", 1.08}, {"stout", 1.15}, {"gaster", 1.2}, {"long", 0.86}, {"hind", 0.86}, {"legs", 0.86}, {"feelers", 1.2}, {"wings", 0.8}, {"eyes", 0.95}}, .options = {{"form", "hopper"}, {"feelers", "long"}}, .pattern = "mottled", .colors = {{"head", "#6a4428"}, {"chest", "#7a5232"}, {"gaster", "#8a6240"}, {"legs", "#8f6438"}, {"light", "#e0b878"}, {"dark", "#2c1c15"}, {"jaw", "#3a241a"}, {"eyes", "#e0b04a"}, {"feeler", "#4a3020"}, {"shield", "#5a3a24"}, {"shin", "#7a5230"}, {"wing", "#6f4a2a"}, {"edge", "#d9a862"}, {"vein", "#3f281a"}, {"fan", "#d9c49a"}}, .clips = hopper}},
    },
    .skeleton = skeleton,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"feeler", {"plastic", "feeler"}}, {"glass", {"glass", "wing", 0.4}}, {"fan", {"glass", "fan", 0.55}}, {"vein", {.kind = "leather", .color = "vein", .ink = false}}, {"thorn", {"plastic", "legs"}}, {"spine", {"plastic", "dark"}}, {"bristle", {.kind = "hair", .color = "bristle", .ink = false}}, {"leaf", {"leather", "leaf"}}, {"rib", {"leather", "rib"}}, {"nut", {"leather", "#a8622e"}}, {"husk", {"felt", "#d9b070"}}, {"twig", {"straw", "#8a6236"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > 0.12 ? 1.5 : 1.0; },
    .gaits = crawl(6),
    .clips = after(none, alive(CLIPS())),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_ant() {
  bring_animals_clips_crawler();
  animals::registerSpecies(animals::ant());
}
}  // namespace fx
