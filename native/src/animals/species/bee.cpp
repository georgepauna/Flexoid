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
using insects::basis, insects::bloom, insects::clip, insects::Frame, insects::frame, insects::Groove, insects::grooves, insects::hood, insects::hoop, insects::lens, insects::plant, insects::ribbon, insects::roam, insects::skull, insects::tuft, insects::venation, insects::WingForm, insects::WingLayer, insects::WingPlan, insects::wingTint;

/** The measures that bones and flesh have in common. */
struct Plan {
  double stout, long_, h;
  bool thread, fly;
  V3 chest;
  double y, hz, hy;
  bool huge;
  double eye;
  /** The hind body's line: from where it hangs, a little down to its end. */
  List<YZ> line;
  Doubles prof;
  double fat;
  bool blunt;
  V3 eyeAt;
};
double body(const Traits& t, std::string_view n) { const double* v = t.body.find(n); return v ? *v : 1; }
const Plan& plan(const Traits& t) {
  return t.kept.get<Plan>([&] {
    Plan m{};
    const double stout = m.stout = body(t, "stout"), l = m.long_ = body(t, "long"), h = m.h = 0.112 * body(t, "head") * (1 + 0.1 * t.toon), y = m.y = 0.31;
    const bool thread = m.thread = t.options["waist"] == "thread", huge = m.huge = t.options["eyes"] == "huge";
    m.fly = t.options["mouth"] == "sponge";
    const V3 chest = m.chest = {0.13 * stout, 0.13 * stout, 0.145 * (0.5 + 0.5 * stout)};
    const double hz = m.hz = chest[2] * 0.9 + h * (thread ? 0.72 : 0.62) + 0.034, hy = m.hy = y - 0.018;
    m.eye = h * (huge ? 0.68 : 0.5) * body(t, "eyes");
    const double z0 = -chest[2] * 0.8, stalk = thread ? 0.075 : 0, L = 0.4 * l;
    m.line = {{y - 0.012, z0}, {y + (thread ? 0.012 : 0.0), z0 - stalk - L * 0.24}, {y - 0.008, z0 - stalk - L * 0.5}, {y - 0.035, z0 - stalk - L * 0.76}, {y - 0.075, z0 - stalk - L}};
    const double fat = m.fat = 0.137 * body(t, "belly") * (thread ? 0.86 : 1);
    m.blunt = t.options["sting"] == "none";
    m.prof = mapped(thread ? Doubles{0.17, 0.72, 1, 0.86, 0.26} : m.blunt ? Doubles{0.5, 0.92, 1.02, 0.94, 0.5} : Doubles{0.5, 0.92, 1.03, 0.84, 0.3}, [&](double r) { return r * fat; });
    m.eyeAt = huge ? V3{h * 0.62, hy + h * 0.24, hz + h * 0.1} : V3{h * 0.74, hy + h * 0.1, hz + h * 0.16};
    return m;
  });
}
/** The wings as they are at rest: laid back over the hind body, a little out, the fore one over the hind one. */
List<WingPlan> wingPlans(const Traits& t) {
  const Plan& m = plan(t);
  const V3& chest = m.chest;
  const double y = m.y, w = body(t, "wings") * 0.98, fur = body(t, "fur");
  const bool four = t.options["wings"] != "two";
  const double turn = ((m.thread ? 13 : four ? 17 : 27) * PI) / 180, slim = m.thread ? 0.8 : 1;
  const auto q = [&](const List<YZ>& p, double k = 1) { return mapped(p, [&](const YZ& e) { return YZ{e[0] * w, e[1] * w * k}; }); };
  WingPlan fore{.root = {chest[0] * 0.56, y + chest[1] * 0.78 + 0.012 * min(1.6, fur), -chest[2] * 0.1}, .along = {sin(turn), 0.06, -cos(turn)}, .ahead = {1, 0.05, 0}, .front = q({{0, 0.02}, {0.13, 0.052}, {0.3, 0.075}, {0.47, 0.045}}, slim), .back = q({{0, -0.02}, {0.11, -0.045}, {0.24, -0.1}}, slim), .end = q({{0.24, -0.1}, {0.37, -0.115}, {0.47, -0.055}, {0.47, 0.045}}, slim), .camber = 0.012 * w, .folds = V2{4, 0.0025}};
  if (!four) {
    fore.front = q({{0, 0.02}, {0.13, 0.058}, {0.3, 0.08}, {0.46, 0.03}});
    fore.back = q({{0, -0.03}, {0.08, -0.08}, {0.17, -0.125}});
    fore.end = q({{0.17, -0.125}, {0.32, -0.13}, {0.45, -0.065}, {0.46, 0.03}});
    return {fore};
  }
  return {fore, {.root = {chest[0] * 0.6, y + chest[1] * 0.66 + 0.012 * min(1.6, fur), -chest[2] * 0.36}, .along = {sin(turn * 1.6), 0.03, -cos(turn * 1.6)}, .ahead = {1, 0.05, 0}, .front = q({{0, 0.018}, {0.1, 0.035}, {0.27, 0.025}}, slim), .back = q({{0, -0.018}, {0.07, -0.05}, {0.15, -0.085}}, slim), .end = q({{0.15, -0.085}, {0.24, -0.075}, {0.29, -0.03}, {0.27, 0.025}}, slim), .camber = 0.008 * w, .folds = V2{3, 0.002}}};
}
CrawlerJoints bones(const Traits& t) {
  const Plan& m = plan(t);
  const double h = m.h, y = m.y, hz = m.hz, hy = m.hy, stout = m.stout, f = body(t, "feelers"), hip = y - m.chest[1] * 0.78;
  const auto H = [&](double x, double u, double z) { return V3{x * h, hy + u * h, hz + z * h}; };
  const List<V3> fl = t.options["feelers"] == "bristle" ? List<V3>{{0.2, 0.12, 0.7}, {0.27, 0.1, 1.05}, {0.32, -0.12, 1.3}} : List<V3>{{0.2, 0.2, 0.7}, {0.62, 1.05, 0.95}, {1.05, 1.2, 1.75}, {1.3, 0.85, 2.45}};
  return {
    .body = {y, 0}, .head = {hy + 0.004, hz - h * 0.55}, .abdomen = m.line, .eye = m.eyeAt,
    .jaws = m.fly ? List<V3>{} : List<V3>{H(0.34, -0.5, 0.52), H(0.07, -0.98, 0.72)},
    .feelers = mapped(fl, [&](const V3& p, int i) { return i ? H(lerp(fl[0][0], p[0], f), lerp(fl[0][1], p[1], f), lerp(fl[0][2], p[2], f)) : H(p[0], p[1], p[2]); }),
    .legs = {
      {.hip = {0.045 * stout, hip, 0.075 * stout}, .way = 48, .knee = {0.105, y - 0.015}, .ankle = {0.185, 0.085}, .foot = 0.255, .toe = 8},
      {.hip = {0.055 * stout, hip - 0.008, 0.0}, .way = 2, .knee = {0.115, y - 0.005}, .ankle = {0.205, 0.085}, .foot = 0.28},
      {.hip = {0.05 * stout, hip, -0.075 * stout}, .way = -44, .knee = {0.135, y + 0.01}, .ankle = {0.24, 0.095}, .foot = 0.325, .toe = -8},
    },
    .wings = mapped(wingPlans(t), [&](const WingPlan& p) { const WingForm w(p); return List<V3>{p.root, w.at(0.6, 0.5).toArray(), w.at(0.6, 1).toArray()}; }),
    .mouth = YZ{hy - h * (m.huge && m.fly ? 0.8 : 0.9), hz + h * 0.55},
  };
}

constexpr double BIG = 30, STING = 7;
/** How many rings its hind body has. */
constexpr int RINGS = 6;

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
/** The hind body pumping: longer and fuller, shorter and thinner, as a bee gets its breath. */
void pump(APose& p, double at, double much = 1) {
  const double s = wave(at) * much;
  const Str& b = p.skel.roles.back[0];
  p.scales.set(b, {1 - 0.012 * s, 1 - 0.015 * s, 1 + 0.045 * s});
  p.turn(b, 0.6 * s + 0.1);
  tail(p, {.curl = -5 * s});
  p.y += 0.012 * s;
}
/** What goes in turns on its two sides: which leg, and how much later. */
struct Turned { const char* leg; double d; };
constexpr Turned FORELEGS[]{{"L1", 0}, {"R1", 0.5}}, HINDLEGS[]{{"L3", 0}, {"R3", 0.5}};
/** The two forelegs rubbed against each other before its face. */
void rub(APose& p, double k, double at) {
  const V3 m = crawlerOf(p.skel).mouth;
  for (const Turned& f : FORELEGS) { const double w = wave(at + f.d); bring(p, f.leg, k, {0.012 + 0.006 * w, m[1] - 0.012 + 0.022 * w, m[2] + 0.1 + 0.03 * w}); }
}
/** Its tongue out, `k` of the way. */
void lick(APose& p, double k, double dab = 0) {
  if (p.skel.has("Tongue3")) p.turn("Tongue1", -104 * k + 7 * dab).turn("Tongue2", -26 * k).turn("Tongue3", 14 * k - 10 * dab);
  else p.scales.set("Tongue1", {1, 1 + 0.35 * k + 0.12 * dab, 1});
}
double rate(const APose& p) { return crawlerOf(p.skel).ways.rate; }
bool flies(const A& a) { return a.options["mouth"] == "sponge"; }
/** Where it is in its waggle dance: straight up the comb, round to the right; again, and round to the left. */
insects::Way waggle(double s) {
  const double v = mod(mod(s, 8) + 8, 8), g = v < 4 ? -1 : 1, w = mod(v, 4), D = 1.0, R = 1.35;
  if (w < 1.7) return {0, lerp(-D, D, smoothstep(0, 1, w / 1.7) * 0.4 + (w / 1.7) * 0.6), 0};
  const double e = (w - 1.7) / 2.3, q = PI * (e * 0.8 + smoothstep(0, 1, e) * 0.2);
  return {g * R * sin(q), D * cos(q), g * (90 * ramp(e, 0, 0.24) + 180 * ramp(e, 0.12, 0.88) + 90 * ramp(e, 0.76, 1))};
}
const OwnClips& CLIPS() {
  static const OwnClips all{
    {"Idle", clip("Stand", "stand", 6, true, [](APose& p, double t, double u, const A& a) {
      const bool fly = flies(a);
      p.x += 0.05 * wave(u);
      pump(p, u * (fly ? 3 : 9), fly ? 0.5 : 1);
      fidget(p, u, 4);
      gaze(p, {.up = 4 * wave(u + 0.2), .left = 13 * hold(t, 0.8, 0.95, 2.3, 2.45) - 12 * hold(t, 3.9, 4.02, 5.0, 5.2), .tilt = 9 * hold(t, 4.0, 4.15, 4.8, 5)});
      // (a bee flicks its wings; a fly washes its hands)
      const double flick = hold(t, 2.7, 2.76, 2.8, 2.9) + hold(t, 2.95, 3.01, 3.05, 3.15);
      wings(p, 0.2 * flick, 0.3 * flick);
      if (fly) rub(p, hold(t, 2.9, 3.1, 3.9, 4.1), t * 5);
      else tap(p, "R2", hold(t, 1.5, 1.6, 1.62, 1.74)).shift("L3", {.up = 0.4 * hold(t, 4.2, 4.3, 4.32, 4.44)});
      p.blink(blinks(t, 0.85, 3.65, 3.9, 5.5));
    })},
    {"Call", clip("Buzz", "voice", 1.6, false, [](APose& p, double t) {
      // without flying: the wings shiver where they lie and all of it hums with them
      const double k = hold(t, 0.08, 0.28, 1.15, 1.5), z = k * wave(t * 13);
      p.up += 7 * k;
      p.y += 0.12 * k + 0.008 * z;
      wings(p, 0.3 * k, 0.32 * z);
      p.roll += 0.8 * z;
      tail(p, {.up = -9 * k, .curl = -6 * k + 3 * z});
      feel(p, {.up = 13 * k + 3 * z, .out = 6 * k});
      gaze(p, {.up = 6 * k});
      jaws(p, 0.3 * k);
      p.blink(0.45 * k);
    }, {.marks = {{"call", 0.2}}})},
    {"Threaten", clip("Show its sting", "fight", 2.4, true, [](APose& p, double t, double u) {
      // the forebody low, the hind body up and curled under with what it has at the end of it
      if (p.skel.has("Sting")) show(p, "Sting", STING);
      p.up += 10;
      p.y += 0.36;
      p.left += 7 * wave(u);
      wings(p, 0.62, 0.35 * wave(t * 10));
      tail(p, {.up = 10, .curl = -74 - 9 * wave(u * 4)});
      point(p, "L1", 1, {.way = 52, .up = 30 + 9 * wave(u * 2), .far = 0.84});
      point(p, "R1", 1, {.way = 52, .up = 30 + 9 * wave(u * 2 + 0.4), .far = 0.84});
      jaws(p, 0.7 + 0.2 * wave(t * 5));
      feel(p, {.up = 14, .out = 16, .wave = 4, .at = u * 4});
      gaze(p, {.up = -9});
      p.blink(0.24);
    })},
    {"WaggleDance", clip("Waggle dance", "tricks", 8, true, [](APose& p, double t, double, const A& a) {
      // straight up the comb shaking from side to side, round to the right; again, and round to the left: how far, and which way
      const double w = mod(t, 4), k = hold(w, 0, 0.2, 1.5, 1.72), s = k * wave(t * 5);
      roam(p, a, t, waggle, {.time = 0.5, .down = 0.58, .lift = 0.36});
      p.roll += 7 * s;
      p.x += 0.07 * s;
      p.left += 5 * s;
      tail(p, {.up = -7 * k, .left = 26 * s, .curl = 4 * k});
      wings(p, 0.26 * k, 0.4 * k * wave(t * 12));
      feel(p, {.up = 6, .out = 6 * k, .wave = 6, .at = t});
      p.head({.up = -5 * k});
      p.blink(blinks(t, 2.4, 6.6));
    }, {.tempo = false})},
    {"GatherPollen", clip("Gather pollen", "eat", 5, true, [](APose& p, double t, double u, const A& a) {
      // both arms full of flower: it scrabbles, licks, and combs what sticks to it back into its baskets
      const V3 m = crawlerOf(p.skel).mouth;
      bow(p, a, 0.8, 0.52, 13);
      plant(p, a, "Flower", BIG);
      p.left += 7 * wave(u);
      p.roll += 3 * wave(u * 2);
      for (const Turned& f : FORELEGS) { const double w = wave(u * 10 + f.d); bring(p, f.leg, 1, {0.075 + 0.02 * w, m[1] - 0.1 + 0.025 * w, m[2] + 0.1 + 0.05 * wave(u * 10 + f.d + 0.25)}); }
      for (const Turned& f : HINDLEGS) { const double h = hold(mod(u * 2 + f.d, 1), 0.1, 0.22, 0.62, 0.74), s = f.leg[0] == 'L' ? 1 : -1; point(p, f.leg, h * 0.9, {.way = -58 + 6 * wave(u * 14) * s, .up = -58 + 14 * wave(u * 14), .far = 0.6}); }
      lick(p, 0.9, wave(u * 5));
      pump(p, u * 8);
      tail(p, {.up = 7 * wave(u * 2 + 0.1), .left = 5 * wave(u)});
      wings(p, 0.12 + 0.05 * wave(u * 2), 0.1 * wave(u * 10));
      feel(p, {.up = -14 + 6 * wave(u * 5), .out = 8, .wave = 6, .at = u * 5});
      p.head({.left = 9 * wave(u * 2 + 0.1), .tilt = 7 * wave(u * 2)});
      p.blink(max(0.2, blinks(t, 1.1, 3.3)));
    })},
    {"Sting", clip("Sting", "fight", 1.5, false, [](APose& p, double t) {
      // it takes hold, curls under and forward, and drives it in
      if (p.skel.has("Sting")) show(p, "Sting", STING * clamp(0.4 + ramp(t, 0.05, 0.3) - 0.6 * ramp(t, 1.2, 1.45), 0.2, 1));
      const double w = hold(t, 0, 0.36, 0.46, 0.62), s = hold(t, 0.5, 0.62, 0.8, 1.35);
      p.y += 0.22 * w + 0.34 * s;
      p.z += -0.22 * w + 0.4 * s;
      p.up += 12 * w + 24 * s;
      tail(p, {.up = 10 * w, .curl = -52 * w - 128 * s});
      wings(p, 0.8 * max(w, s), wave(t * 9) * max(w, s) * 0.8);
      for (const Turned& f : {Turned{"L1", 0}, Turned{"R1", 6}}) point(p, f.leg, max(w, s), {.way = lerp(44, 70, s), .up = lerp(42, 4, s) + f.d, .far = 0.9});
      jaws(p, 0.8 * max(w, s));
      feel(p, {.up = 14 * w, .out = 14 * s});
      p.blink(0.35 * hold(t, 0.4, 0.6, 0.9, 1.2));
    }, {.marks = {{"sting", 0.62}}})},
    {"FanWings", clip("Fan the hive", "tricks", 2, true, [](APose& p, double t, double u) {
      // stood fast with its head down and the air going over its back
      const double v = beatAt(t, 9);
      wings(p, 0.92, 0.55 * v);
      p.up -= 9;
      p.y += 0.12 + 0.012 * v;
      p.z += 0.03 * wave(u);
      tail(p, {.up = -8, .curl = -20 + 2 * wave(u * 2)});
      feel(p, {.up = -12, .out = 20, .curl = -16, .wave = 2, .at = u * 3});
      gaze(p, {.up = 6, .left = 6 * wave(u)});
      p.blink(max(0.42, blinks(t, 1.2)));
    }, {.tempo = false})},
    {"BuzzAbout", clip("Buzz about", "air", 4, true, [](APose& p, double t, double u, const A& a) {
      // three places to hang in the air and a dash from each to the next
      constexpr V3 at[]{{0, 0, 0}, {0.62, 0.5, 0.3}, {-0.6, 0.2, -0.24}, {0, 0, 0}};
      const double v = u * 3;
      const int i = static_cast<int>(min(2, floor(v)));
      const V3 &from = at[i], &to = at[i + 1];
      const double e = smoothstep(0.5, 0.94, v - i), dash = sin(PI * clamp(((v - i) - 0.5) / 0.44, 0, 1)), dx = sign(to[0] - from[0]) * dash, b = beatAt(t, rate(p));
      p.x += lerp(from[0], to[0], e) + 0.05 * wave(u * 5);
      p.y += 1.0 + lerp(from[1], to[1], e) + 0.07 * wave(u * 4) - 0.04 * b;
      p.z += lerp(from[2], to[2], e);
      wings(p, 1, b);
      aloft(p, a, 1, {.up = 6 - 10 * dash, .bank = 20 * dx});
      p.left += 26 * dx;
      tail(p, {.up = -6 * dash, .left = -12 * dx});
      feel(p, {.up = 8 - 14 * dash, .out = 8, .wave = 3, .at = t * 2});
      gaze(p, {.up = -8, .left = 22 * wave(u * 3) * (1 - dash)});
      p.blink(blinks(t, 0.4, 1.9, 3.1));
    }, {.tempo = false})},
    {"RubLegs", clip("Rub its hands", "eat", 3, true, [](APose& p, double t, double u) {
      const double k = hold(t, 0, 0.18, 1.7, 1.9), h = hold(t, 1.85, 2.05, 2.75, 3);
      p.up += 6 * k - 5 * h;
      rub(p, k, t * 6);
      // and then the hind ones over its wings
      for (const Turned& f : HINDLEGS) point(p, f.leg, h, {.way = -84 + 6 * wave(t * 6 + f.d), .up = 4 + 12 * wave(t * 6 + f.d), .far = 0.7});
      tail(p, {.up = 5 * h});
      wings(p, 0.1 * h, 0.15 * h * wave(t * 6));
      feel(p, {.up = 8, .wave = 3, .at = u * 3});
      pump(p, u * 4, 0.6);
      gaze(p, {.up = -9 * k, .tilt = 5 * wave(u * 2)});
      p.blink(max(0.24, blinks(t, 0.9, 2.3)));
    })},
    {"Loaf", clip("Doze on a flower", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      // sat down in it with pollen up to its ears
      lie(p, a, 0.72);
      plant(p, a, "Flower", BIG);
      p.roll += 4;
      pump(p, u * 2, 1.5);
      point(p, "L1", 1, {.way = 70, .up = -12, .far = 0.8});
      point(p, "R1", 1, {.way = 58, .up = -18, .far = 0.74});
      feel(p, {.up = -20, .out = 18, .wave = 2, .at = u});
      feel(p, {.up = 12 * hold(t, 3.4, 3.46, 3.5, 3.7)}, 'L');
      gaze(p, {.up = -6, .tilt = 8});
      p.blink(max(0.72 + 0.28 * ramp(wave(u), -0.6, 0.6), 0));
    })},
  };
  return all;
}

// ---- the drawing on it -------------------------------------------------------------------------------------------------------------------------
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const RGB &dark = c["dark"], &light = c["light"], &band = c["band"], &fur = c["fur"], &shell = c["body"];
  if (const auto w = wingTint(p.on)) { const RGB* own = c.find(w->name); p.set(own ? *own : dark).tone(w->tone); return; }
  const LegPart* l = legOf(p);
  const Plan& m = plan(t);
  const V3& chest = m.chest;
  const double h = m.h, n = noise(p.x, p.y, p.z, 0.04, t.seed);
  const Str& pat = t.pattern;
  double shine = 1;
  if (l && p.on.empty()) {
    p.set(c["legs"]).mix(dark, 0.35 * joints(p, 0.06));
    if (pat == "wasp" && l->piece != "coxa") p.mix(dark, l->piece == "femur" ? 1 - edge(p.s, 0.45, 0.1) : 0);
    if (l->piece == "foot") { const double v = p.s * 4, q = v - floor(v); p.mix(dark, 0.6 * (1 - edge(min(q, 1 - q), 0.09, 0.05))); }
  } else if (p.part == "abdomen") {
    const double v = p.s * RINGS, f = v - floor(v), x = abs(p.x) / m.fat, top = edge(p.ny, -0.25, 0.3);
    if (pat == "bands") p.set(band).mix(dark, clamp(edge(f, lerp(0.62, 0.34, p.s), 0.05) + edge(p.s, 0.86, 0.03), 0, 1)).mix(light, 0.85 * (1 - edge(f, 0.13, 0.04)) * edge(p.s, 0.1, 0.02));
    else if (pat == "bumble") p.set(fur).mix(band, edge(p.s, 0.1, 0.02) * (1 - edge(p.s, 0.33, 0.02))).mix(light, edge(p.s, 0.72, 0.02));
    else if (pat == "wasp") p.set(band).mix(dark, 1 - edge(f - 0.34 * max(0, 1 - x / 0.42) * top, 0.24, 0.04)).mix(dark, 1 - edge(hypot((f - 0.58) * 0.55, x - 0.62), 0.11, 0.03));
    else if (pat == "hover") p.set(dark).mix(band, edge(f, 0.3, 0.05) * (1 - edge(f, 0.74 - 0.18 * x, 0.05)) * edge(x, 0.09, 0.03) * edge(p.s, 0.14, 0.02) * (1 - edge(p.s, 0.88, 0.02))).mix(light, 0.6 * (1 - top));
    else if (pat == "fly") {
      const auto q = cells(p.x, p.y, p.z, 0.06, t.seed, 0.8);
      p.set(shell).mix(light, 0.75 * edge(q.id, 0.52, 0.03)).mix(dark, 0.8 * (1 - edge(abs(p.x), 0.012, 0.005)) * top).mix(dark, 0.5 * (1 - edge(f, 0.08, 0.05)));
    } else {
      p.set(shell).mix(dark, 0.6 * (1 - edge(min(f, 1 - f), 0.08, 0.05)));
      if (pat == "metal") p.mix(band, 0.9 * edge(p.ny * 0.7 - p.nz * 0.5 + (n - 0.5) * 0.3, 0.1, 0.4)).mix(light, 0.35 * edge(p.ny + (n - 0.5) * 0.2, 0.8, 0.12));
    }
    if (p.on == "lock" && pat == "bands") p.set(fur);
  } else if (p.part == "head") {
    p.set(c["face"]).mix(dark, 0.5 * edge(p.ny, 0.45, 0.25));
    // the shield of its face, with a line round it
    const double x = abs(p.x) / h, y = (p.y - m.hy) / h, d = (hypot(x / (0.4 + 0.12 * (y + 0.4)), (y + 0.4) / 0.42) - 1) * 0.4;
    if (p.nz > 0.1 && p.z > m.hz) p.mix(light, (pat == "plain" || pat == "metal" ? 0.18 : 0.85) * (1 - edge(d, -0.02, 0.03))).mix(dark, 0.7 * (1 - edge(abs(d), 0.022, 0.015)));
    if (pat == "wasp") p.mix(dark, 0.9 * (1 - edge(max(x * 2.6, abs(y + 0.42) * 2), 0.26, 0.05)) * edge(p.nz, 0.3, 0.1));
  } else {
    p.set(p.on == "lock" ? fur : c["chest"]);
    const double z = p.z / chest[2], x = abs(p.x) / chest[0], top = edge(p.ny, 0.1, 0.2);
    if (pat == "bumble") p.set(fur).mix(band, edge(z, 0.32, 0.06) + 0.8 * (1 - edge(z, -0.62, 0.06)));
    if (pat == "wasp") p.mix(band, (1 - edge(hypot((x - 0.42) * 0.9, z + 0.5), 0.16, 0.04)) * top).mix(band, (1 - edge(abs(z - 0.62 + 0.3 * x), 0.08, 0.03)) * edge(x, 0.2, 0.05)).mix(band, (1 - edge(hypot((x - 0.3) * 0.9, z + 0.86), 0.12, 0.04)) * edge(p.ny, -0.3, 0.2));
    if (pat == "fly") p.mix(dark, 0.85 * top * max(1 - edge(abs(x - 0.16), 0.055, 0.02), 1 - edge(abs(x - 0.52), 0.06, 0.02)) * (1 - edge(abs(z), 0.86, 0.1)));
    if (pat == "hover") p.mix(band, 0.8 * (1 - edge(abs(z + 0.78), 0.14, 0.04)) * top);
    if (pat == "metal") p.mix(light, 0.45 * edge(p.ny * 0.8 + p.nz * 0.4 + (n - 0.5) * 0.3, 0.55, 0.3));
    if (p.on == "lock") shine = 0;
  }
  if (p.on == "lid") p.set(c["face"]).tone(1.12).mix(light, 0.12);
  if (p.on.empty()) p.on = "skin";
  p.tone(0.94 + 0.12 * n);
  if (p.on == "skin") p.mix({1, 1, 1}, shine * 0.55 * gloss(p, pat == "metal" || pat == "plain" ? 15 : 11, {0.42, 0.82, 0.38}, 0.3));
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
/** A lathe's profile, `r` times as big. */
List<V2> times(const List<V2>& prof, double r) { return mapped(prof, [&](const V2& q) { return V2{q[0] * r, q[1] * r}; }); }

void crown(Kit& k) {
  const Frame F = frame(k, "hat", clamp(k.need("hat").r, 0.05, 0.1) * 0.74, {.up = -0.1, .ahead = -0.1, .tilt = -6});
  const auto P = F.P;
  const auto d = F.d;
  const Skin& s = F.s;
  const double r = F.r;
  constexpr int N = 6;
  // the band, with ermine under it
  k.cord("trim", hoop(24, [&](double a) { return P(sin(a) * 0.98, 0.06, cos(a) * 0.98); }), Girth(r * 0.13, r * 0.11), s, {.closed = true, .cols = 7, .caps = false});
  for (int i = 0; i < 12; i++) { const double a = (double(i) / 12) * TAU + 0.2; k.bead("gem", P(sin(a) * 1.09, 0.08, cos(a) * 1.09), {r * 0.025, r * 0.05, r * 0.025}, s, {.rows = 4, .cols = 5}); }
  lathe(k.sink("gold"), times({{0.86, 0.1}, {0.98, 0.12}, {1.0, 0.2}, {0.97, 0.26}, {1.0, 0.5}, {1.04, 0.56}, {1.0, 0.62}, {0.94, 0.6}, {0.9, 0.3}}, r), F.m, s, {.cols = 28});
  for (int i = 0; i < N; i++) {
    const double a = (double(i) / N) * TAU;
    const auto o = [&](double b, double R, double y) { return P(sin(a + b) * R, y, cos(a + b) * R); };
    k.spike("gold", {o(0, 0.98, 0.5), o(0, 1.04, 0.86), o(0, 1.12, 1.2)}, r * 0.26, s, {.tip = 0.2, .cols = 8, .flat = 0.24, .up = d(sin(a), 0, cos(a)), .steps = 5});
    k.bead("pearl", o(0, 1.14, 1.27), r * 0.1, s, {.rows = 6, .cols = 9});
    k.bead(i % 2 ? "pearl" : "gem", o(0, 1.02, 0.4), r * (i % 2 ? 0.06 : 0.085), s, {.rows = 5, .cols = 7});
    k.cord("gold", {o(0.26, 1.0, 0.58), o(0.4, 1.02, 0.72), o(0.52, 1.02, 0.74), o(0.64, 1.02, 0.72), o(0.79, 1.0, 0.58)}, r * 0.035, s, {.cols = 5});
  }
  // the velvet, puffed up in it in four
  ball(k.sink("velvet"), basis(d(1, 0, 0), d(0, 1, 0), d(0, 0, 1), P(0, 0.42, 0)).multiply(Mat4().makeScale(r * 0.93, r * 0.62, r * 0.93)), s, {.rows = 10, .cols = 24, .warp = [](Vec3& q) { const double a = atan2(q.x, q.z), f = 1 - 0.1 * pow(abs(cos(a * 2)), 6); q.x *= f, q.z *= f, q.y *= f; }});
  k.bead("gold", P(0, 1.06, 0), r * 0.13, s, {.rows = 6, .cols = 9});
  k.bead("gem", P(0, 1.24, 0), r * 0.08, s, {.rows = 5, .cols = 7});
}
void aviator(Kit& k) {
  const Anchor& g = k.need("cap");
  const double r = g.r, far = r * 1.02, front = 54, side = 42, back = 92, off = r * 0.045;
  const V3 from{0, g.at.y, g.at.z};
  const Skin s = k.on("Head");
  const auto at = skull(k, from, {0, 1, 0}, far);
  const auto reach = [=](double a) { const double q = abs(mod(a + 180, 360) - 180); return q < 70 ? lerp(front, side, smoothstep(0, 70, q)) : lerp(side, back, smoothstep(70, 135, q)); };
  hood(k, "leather", {.bone = "Head", .from = from, .reach = reach, .off = 0.004, .thick = off, .far = far, .rim = "fleece", .rimR = r * 0.085});
  // seams from the brow over the crown
  for (const double a : {0.0, 128.0, -128.0}) k.cord("seam", mapped(Doubles{0.94, 0.7, 0.45, 0.22, 0.02}, [&](double f) { return at(a, f * reach(mod(a + 360, 360)), off * 1.5 + 0.004).p; }), r * 0.028, s, {.cols = 5});
  for (const int g2 : {1, -1}) {
    // the flap behind its eye, a stud, and the strap that would go under the chin
    const RingPoint e = at(112 * g2, reach(112), off), e2 = at(116 * g2, reach(112) + 26, off * 1.6), e3 = at(112 * g2, reach(112) + 52, off * 2.2);
    ribbon(k, "leather", {e.p, e2.p, e3.p}, [&](double f) { return r * lerp(0.27, 0.13, f); }, e2.n, s, {.thick = r * 0.05});
    ribbon(k, "seam", {e3.p, at(100 * g2, reach(112) + 66, off * 3).p.add(Vec3(0.02 * g2, -r * 0.1, 0)), at(92 * g2, reach(112) + 78, off * 3).p.add(Vec3(0.03 * g2, -r * 0.3, 0))}, r * 0.055, e3.n, s, {.thick = r * 0.022});
    k.bead("brass", e3.p.clone().addScaledVector(e3.n, r * 0.05), r * 0.055, s, {.rows = 5, .cols = 8});
    // the goggles, pushed up on the brow
    const RingPoint q = at(30 * g2, front - 17, off * 1.6);
    lens(k, {.rim = "rim", .seal = "strap", .glass = "glass"}, q.p.clone().addScaledVector(q.n, r * 0.1), q.n.clone().add(Vec3(0, 0.05, 0.3)), r * 0.31, s);
  }
  const Vec3 n1 = at(8, front - 17, off * 2.8).p, n2 = at(-8, front - 17, off * 2.8).p;
  k.cord("rim", {n1, n1.clone().lerp(n2, 0.5).add(Vec3(0, r * 0.05, r * 0.03)), n2}, r * 0.04, s, {.cols = 6});
  constexpr int N = 17;
  const auto h = [&](double x) { return at(x, lerp(front - 14, 60, sin((PI * (x - 48)) / 264)), off * 1.35 + 0.003); };
  for (int i = 0; i < N; i++) {
    const double a = lerp(48, 312, double(i) / N), b = lerp(48, 312, double(i + 1) / N);
    const RingPoint A = h(a), B = h(b), M = h((a + b) / 2);
    ribbon(k, "strap", {A.p, M.p, B.p}, r * 0.07, M.n, s, {.thick = r * 0.03});
  }
}
void scarf(Kit& k) {
  const Anchor& a = k.need("neck");
  const double r = a.r, t = clamp(r * 0.2, 0.011, 0.022);
  const Skin s = k.on(a.bone);
  for (int i = 0; i < 10; i++) k.strap(i % 2 ? "stripe" : "wool", a.at, a.ahead, {.wide = clamp(r * 0.62, 0.03, 0.062), .thick = t, .cols = 20, .arc = V2{36.0 * i + 18, 36 * i + 54.5}, .round = true, .skin = [&](const Vec3&) { return s; }});
  // the knot at its left shoulder, and two ends in the wind
  const RingPoint q = k.ring(a.at, a.ahead, 24, t)[4];
  const Vec3 x(1, 0, 0), z = a.ahead, face(0.75, 0.62, 0.12);
  const double w = clamp(r * 0.42, 0.022, 0.036);
  const auto P = [&](double u, double v, double b) { return q.p.clone().addScaledVector(x, u).addScaledVector(Vec3(0, 1, 0), v).addScaledVector(z, b); };
  k.bead("wool", q.p.clone().addScaledVector(q.n, t * 0.35), {w * 0.95, w * 0.85, w * 1.0}, s, {.rows = 7, .cols = 10});
  ribbon(k, "wool", {P(0, 0, 0), P(0.045, 0.045, -0.03), P(0.12, 0.05, -0.1), P(0.17, 0.085, -0.19), P(0.24, 0.06, -0.27)}, [&](double f) { return w * lerp(0.55, 1, f); }, face, s, {.thick = t * 0.32, .other = "stripe", .n = 7, .fringe = 0.028});
  ribbon(k, "stripe", {P(0, 0, 0), P(0.05, 0.02, 0.005), P(0.12, -0.005, -0.045), P(0.18, 0.02, -0.1), P(0.23, -0.02, -0.15)}, [&](double f) { return w * lerp(0.55, 0.95, f); }, face, s, {.thick = t * 0.32, .other = "wool", .n = 6, .fringe = 0.026});
}
void honeypot(Kit& k) {
  const Anchor& g = k.need("girth");
  const double r = clamp(k.need("saddle").r * 0.56, 0.05, 0.08), t = r * 0.09;
  const Frame F = frame(k, "saddle", r, {.up = -0.12, .ahead = 0.1});
  const auto P = F.P;
  const auto d = F.d;
  const Skin& s = F.s;
  const auto l = [&](std::string_view ch, const List<V2>& prof) { lathe(k.sink(ch), times(prof, r), F.m, s, {.cols = 26}); };
  List<Vec3> under = hoop(12, [&](double a) { return P(sin(a) * 0.6, 0.1, cos(a) * 0.6); });
  under.push_back(P(0, 0.1, 0));
  k.press(under, r * 0.7);
  l("clay", {{0, 0.02}, {0.62, 0.0}, {0.74, 0.08}, {0.98, 0.5}, {1.02, 0.9}, {0.9, 1.24}, {0.76, 1.38}});
  l("glaze", {{0.76, 1.36}, {0.88, 1.4}, {0.93, 1.5}, {0.88, 1.6}, {0.76, 1.6}, {0.72, 1.44}});
  l("honey", {{0.75, 1.52}, {0.5, 1.56}, {0, 1.6}});
  // over the brim in three places
  struct Drip { double a, len, w; };
  for (const Drip& o : {Drip{0.5, 0.62, 0.15}, Drip{0.95, 0.34, 0.11}, Drip{2.7, 0.5, 0.14}, Drip{4.3, 0.42, 0.13}}) {
    const auto q = [&](double R, double y) { return P(sin(o.a) * R, y, cos(o.a) * R); };
    k.spike("honey", {q(0.72, 1.6), q(0.92, 1.62), q(0.99, 1.45), q(1.02, 1.5 - o.len * 0.7), q(1.06, 1.5 - o.len)}, r * o.w, s, {.tip = 0.9, .cols = 8, .steps = 9});
    k.bead("honey", q(1.06, 1.46 - o.len), r * o.w * 1.1, s, {.rows = 6, .cols = 9});
  }
  // the label: a hexagon of paper with a drop on it, stuck on at both sides
  for (const int g2 : {1, -1}) {
    const Vec3 c = P(1.02 * g2, 0.82, 0), y = d(g2, 0, 0);
    const auto q = [&](double u, double v, double h = 0) { return c.clone().addScaledVector(d(0, 0, 1), u * r).addScaledVector(d(0, 1, 0), v * r).addScaledVector(y, (h - 0.42 * u * u - 0.05 * v * v) * r); };
    for (int i = 0; i < 6; i++) {
      const double a = (double(i) / 6) * TAU, b = (double(i + 1) / 6) * TAU;
      k.cord("ink", {q(cos(a) * 0.42, sin(a) * 0.42, 0.045), q((cos(a) + cos(b)) * 0.21, (sin(a) + sin(b)) * 0.21, 0.05), q(cos(b) * 0.42, sin(b) * 0.42, 0.045)}, r * 0.028, s, {.cols = 4});
    }
    ball(k.sink("label"), basis(d(0, 0, 1), y, d(0, 1, 0), q(0, 0, -0.05)).multiply(Mat4().makeScale(r * 0.42, r * 0.075, r * 0.42)), s, {.rows = 6, .cols = 6});
    k.spike("honey", {q(0, -0.12, 0.03), q(0, 0.04, 0.04), q(0, 0.24, 0.03)}, r * 0.11, s, {.tip = 0.05, .cols = 8, .flat = 0.5, .up = y, .steps = 5});
  }
  // the dipper
  const Vec3 a0 = P(0.2, 1.3, -0.1), a1 = P(0.62, 2.5, -0.34), w = a1.clone().sub(a0).normalize();
  k.cord("wood", {a0, a0.clone().lerp(a1, 0.5), a1}, r * 0.055, s, {.cols = 7});
  k.bead("wood", a1, r * 0.09, s, {.rows = 6, .cols = 8});
  for (int i = 0; i < 4; i++) k.bead("wood", a0.clone().addScaledVector(w, r * (0.14 + i * 0.15)), {r * 0.2, r * 0.05, r * 0.2}, s, {.rows = 5, .cols = 12, .turn = {16, 0, -19}});
  k.bead("honey", a0.clone().addScaledVector(w, r * 0.2), r * 0.2, s, {.rows = 7, .cols = 10});
  // tied on: a band round it and one round the bee
  k.cord("strap", hoop(24, [&](double a) { return P(sin(a) * 1.0, 0.42, cos(a) * 1.0); }), Girth(t * 0.5, r * 0.09), s, {.closed = true, .cols = 6, .caps = false, .up = d(0, 0, 1)});
  const List<RingPoint> ring = k.strap("strap", g.at, g.ahead, {.wide = r * 0.34, .thick = t, .round = true, .skin = k.trunkAt});
  const int n = static_cast<int>(ring.size());
  for (const double f : {0.1, 0.9}) {
    const RingPoint& q = ring[static_cast<int>(round(n * f))];
    const double g2 = sign(q.p.x);
    k.cord("strap", {q.p, P(0.95 * g2, 0.18, 0.1), P(1.0 * g2, 0.42, 0.05)}, Girth(t * 0.5, r * 0.09), s, {.cols = 6, .up = q.n});
    k.cord("brass", hoop(12, [&](double a) { return q.p.clone().addScaledVector(q.n, t * 0.6).add(Vec3(0, cos(a) * r * 0.16, sin(a) * r * 0.16)); }), r * 0.035, s, {.closed = true, .cols = 5, .caps = false});
  }
}
void postbag(Kit& k) {
  const List<Str>& back = k.skel.roles.back;
  const Str& bone = back[2];
  const Vec3 a(k.j(bone)), b(k.j(back[3])), way = b.clone().sub(a).normalize(), c = a.clone().lerp(b, 0.35);
  const Skin s = k.on(bone);
  const double t = 0.007;
  const List<RingPoint> ring = k.strap("strap", c, way, {.wide = 0.03, .thick = t, .round = true, .skin = [&](const Vec3&) { return s; }});
  const int n = static_cast<int>(ring.size());
  double w = -INFINITY;
  for (const RingPoint& q : ring) w = max(w, q.p.x);
  const double R = clamp(w * 0.62, 0.045, 0.085);
  const Vec3 o(w + R * 0.34, c.y - R * 0.12, c.z);
  const auto P = [&](double u, double v, double q) { return o.clone().add(Vec3(u * R, v * R, 0)).addScaledVector(way, -q * R); };
  const Vec3 up(0, 1, 0), z = way.clone().negate(), x = Vec3().crossVectors(up, z).normalize(), y = Vec3().crossVectors(z, x);
  const auto sq = [](double v, double e) { return sign(v) * pow(abs(v), e); };
  const auto sack = [&](std::string_view ch, double u, double v, double q, const V3& e) {
    ball(k.sink(ch), basis(x, y, z, P(u, v, q)).multiply(Mat4().makeScale(e[0] * R, e[1] * R, e[2] * R)), s, {.rows = 12, .cols = 20, .warp = [&](Vec3& g) { g.x = sq(g.x, 0.6), g.y = sq(g.y, 0.55), g.z = sq(g.z, 0.5); }});
  };
  sack("canvas", 0, -0.05, 0, {0.34, 0.74, 1.0});
  // letters standing out of it at the top
  struct Letter { double q, h, r; };
  for (const Letter& l : {Letter{-0.42, 0.62, -9}, Letter{0.02, 0.72, 5}, Letter{0.4, 0.6, 12}}) {
    const Mat4 f = basis(x, y, z, P(-0.02, l.h, l.q)).multiply(Mat4().makeRotationX((l.r * PI) / 180)).multiply(Mat4().makeScale(R * 0.035, R * 0.34, R * 0.42));
    ball(k.sink("paper"), f, s, {.rows = 6, .cols = 8, .warp = [&](Vec3& g) { g.y = sq(g.y, 0.2), g.z = sq(g.z, 0.2); }});
    k.bead("seal", P(0.05, l.h + 0.14, l.q), {R * 0.03, R * 0.09, R * 0.09}, s, {.rows = 5, .cols = 8});
  }
  // the flap over its front, stitched, with a strap and a buckle and a small post horn on it
  sack("flap", 0.12, 0.28, 0, {0.3, 0.46, 1.06});
  k.cord("strap", hoop(20, [&](double q) { return P(0.415 - 0.05 * pow(abs(cos(q)), 6), 0.28 + 0.36 * sq(cos(q), 0.6), 0.92 * sq(sin(q), 0.6)); }), R * 0.02, s, {.closed = true, .cols = 4, .caps = false});
  k.cord("strap", {P(0.4, 0.5, 0), P(0.45, 0.2, 0), P(0.42, -0.16, 0), P(0.36, -0.42, 0)}, Girth(R * 0.035, R * 0.1), s, {.cols = 6, .up = x});
  k.cord("brass", {P(0.45, 0.0, -0.17), P(0.45, 0.0, 0.17), P(0.42, -0.2, 0.17), P(0.42, -0.2, -0.17)}, R * 0.035, s, {.closed = true, .cols = 5, .caps = false});
  for (const double g : {0.55, -0.55}) k.cord("horn", hoop(12, [&](double q) { return P(0.45, 0.3 + 0.13 * cos(q), g + 0.16 * sin(q)); }), R * 0.035, s, {.closed = true, .cols = 5, .caps = false});
  // hung on the strap by two rings
  for (const double g : {0.72, -0.72}) k.cord("strap", {P(-0.12, 0.5, g), P(-0.24, 0.85, g * 0.8), ring[static_cast<int>(round(n * 0.13))].p.clone().addScaledVector(way, -g * 0.01)}, Girth(R * 0.035, R * 0.09), s, {.cols = 6, .up = x});
  const RingPoint& q = ring[static_cast<int>(round(n * 0.12))];
  k.cord("brass", mapped(List<V2>{{-1, -1}, {1, -1}, {1, 1}, {-1, 1}}, [&](const V2& e) { return q.p.clone().addScaledVector(q.n, 0.002).addScaledVector(way, e[0] * 0.02).add(Vec3(0, e[1] * 0.013, 0).cross(way).cross(way).negate()); }), 0.0032, s, {.closed = true, .cols = 5, .caps = false});
}
List<WearDef> wardrobe() {
  return {
    {.id = "bee-crown", .label = "Crown", .about = "A very small gold crown with pearls on its points and red velvet in it. There is only ever one in the house.", .slot = "head",
     .channels = {{"gold", {"metal", "#e6b83a"}}, {"velvet", {"felt", "#a1263a"}}, {"pearl", {"plastic", "#f6efe2"}}, {"gem", {"plastic", "#3f8fbf"}}, {"trim", {"felt", "#f4eee0"}}},
     .for_ = {"bee", "ant", "butterfly", "dragonfly"}, .build = crown},
    {.id = "bee-aviator", .label = "Flying cap and goggles", .about = "Leather, lined with fleece, and goggles for the way home against the sun.", .slot = "head",
     .channels = {{"leather", {"leather", "#8a5230"}}, {"fleece", {"knit", "#efe2c4"}}, {"seam", {"leather", "#5f3520"}}, {"strap", {"rubber", "#3a3438"}}, {"rim", {"metal", "#c9a24a"}}, {"glass", {"glass", "#8fd0d8", 0.4}}, {"brass", {"metal", "#d9b25a"}}},
     .for_ = {"bee", "dragonfly"}, .build = aviator},
    {.id = "bee-scarf", .label = "Striped scarf", .about = "Knitted in the colours of the house, long enough to stream behind it.", .slot = "neck",
     .channels = {{"wool", {"knit", "#c43f34"}}, {"stripe", {"knit", "#f2e6c6"}}},
     .for_ = {"bee", "dragonfly", "ant", "butterfly"}, .build = scarf},
    {.id = "bee-honeypot", .label = "Honey pot", .about = "Brown glaze, a paper label, and always a bit too full. The spoon stays in it.", .slot = "back",
     .channels = {{"clay", {"plastic", "#a8602f"}}, {"glaze", {"plastic", "#6f3a20"}}, {"honey", {"plastic", "#f2a92a"}}, {"label", {"cloth", "#f3e8cc"}}, {"ink", {"leather", "#4a2f22"}}, {"wood", {"straw", "#d0a668"}}, {"strap", {"leather", "#5f3a26"}}, {"brass", {"metal", "#d1a13d"}}}, .build = honeypot},
    {.id = "bee-postbag", .label = "Post bag", .about = "Letters from flower to flower. The pollen on the stamps is not its fault.", .slot = "body",
     .channels = {{"canvas", {"leather", "#9a5c34"}}, {"flap", {"leather", "#7f4526"}}, {"strap", {"leather", "#5c3420"}}, {"brass", {"metal", "#d6ab45"}}, {"paper", {"cloth", "#f7f1e0"}}, {"seal", {"plastic", "#c63f36"}}, {"horn", {"metal", "#e2b84a"}}}, .build = postbag},
  };
}

// ---- the four a species is made of: its bones, its body, its coat, and whatever else is on it ---------------------------------------------------
Skel skeleton(const Traits& t) {
  const Plan& m = plan(t);
  const double h = m.h, hz = m.hz, y = m.y;
  const CrawlerJoints J = onLegs(bones(t), 1.06 * body(t, "legs"));
  List<CrawlerWays::Wing> pairs{{.open = {4, -66, 0}, .beat = {46, 34}}, {.open = {2, -46, 0}, .beat = {46, 34}}};
  if (t.options["wings"] == "two") pairs.pop_back();
  Skel s = crawler(J, {.head = m.thread ? 0.85 : 0.66, .low = 0.87, .jaw = {0, 26, 0}, .wings = pairs, .rate = 9, .air = 16});
  const double up = J.body[0] - y;
  const auto H = [&](double u, double z) { return V3{0, m.hy + up + u * h, hz + z * h}; };
  if (m.fly) s.bone("Tongue1", "Head", H(-0.62, 0.36));
  else s.bone("Tongue1", "Head", H(-0.82, 0.62)).bone("Tongue2", "Tongue1", H(-0.98, 0.1)).bone("Tongue3", "Tongue2", H(-0.92, -0.4));
  if (t.options["sting"] != "none") s.bone("Sting", "Abdomen4", {0, m.line[4][0] + up, m.line[4][1] + 0.02});
  s.bone("Flower", "Tow", s.j("Body"));
  return s;
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Plan& m = plan(k.traits);
  const double h = m.h, stout = m.stout, up = k.j("Body")[1] - 0.31;
  const V3& chest = m.chest;
  const Doubles& prof = m.prof;
  const Kit::Local H = k.local("Head", h), B = k.local("Body");
  const auto o = [&](double x, double y, double z) { return H(x, y - 0.004 / h, z + 0.55); };
  f.cell = 0.0112;
  f.ball({.part = "chest", .bone = "Body", .at = B(0, 0, 0), .r = chest, .k = 0.02});
  f.ball({.part = "chest", .bone = "Body", .at = B(0, chest[1] * 0.28, -chest[2] * 0.4), .r = {chest[0] * 0.84, chest[1] * 0.78, chest[2] * 0.62}, .k = 0.03});
  // the neck and the head: a broad face that narrows to its jaws, flat behind
  f.tube({.part = "chest", .bones = {"Body", "Head"}, .keys = {{B(0, -0.012, chest[2] * 0.7), h * 0.52}, {H(0, 0, 0.1), h * 0.45}}, .k = 0.018});
  f.ball({.part = "head", .bone = "Head", .at = o(0, 0.08, 0), .r = {h * 0.98, h * 0.88, h * 0.66}, .k = 0.012});
  f.ball({.part = "head", .bone = "Head", .at = o(0, -0.42, 0.14), .r = {h * 0.62, h * 0.58, h * 0.52}, .k = 0.034});
  if (m.fly) f.ball({.part = "head", .bone = "Head", .at = o(0, -0.5, 0.34), .r = {h * 0.42, h * 0.3, h * 0.36}, .k = 0.02});
  else f.both([&] {
    f.limb("jaw", 0.005, [&] {
      const V3 a = H(0.34, -0.5, 1.07), c = H(0.05, -0.98, 1.27);
      f.tube({.part = "head", .bones = {"LeftJaw"}, .keys = {{{a[0] * 0.95, a[1] + 0.008, a[2] - 0.014}, h * 0.17}, {{a[0] * 1.02, lerp(a[1], c[1], 0.6), lerp(a[2], c[2], 0.6)}, h * 0.13}, {c, thick(k, h * 0.06)}}, .k = 0.005});
    });
  });
  // the hind body in its rings
  const List<Str> n{"Abdomen", "Abdomen2", "Abdomen3", "Abdomen4"};
  const List<V3> L = mapped(m.line, [&](const YZ& p) { return V3{0, p[0] + up, p[1]}; });
  const double flat = m.fly ? 0.86 : 1;
  if (m.thread) f.tube({.part = "abdomen", .bones = n, .keys = {{{0, L[0][1], L[0][2] + 0.02}, 0.03}, {{0, L[0][1] + 0.004, L[0][2] - 0.04}, thick(k, 0.017)}, {{0, L[0][1] + 0.008, L[0][2] - 0.07}, prof[1] * 0.55}, {L[1], {prof[1] * 1.1, prof[1] * 1.12}}, {L[2], prof[2]}, {L[3], prof[3] * 0.92}, {L[4], prof[4]}}, .k = 0.01, .cap = 0.7});
  else f.tube({.part = "abdomen", .bones = n, .keys = mapped(L, [&](const V3& p, int i) { return TubeKey{p, {prof[i], prof[i] * (i ? flat : 1)}}; }), .k = 0.016, .cap = 0.75});
  grooves(k, "abdomen", filled(5, [&](int i) {
    const double v = (double(i + 1) / RINGS) * 4;
    const int a = static_cast<int>(min(3, floor(v)));
    const double q = v - a, w = lerp(prof[a], prof[a + 1], q) * 1.06;
    return Groove{.y = lerp(L[a][1], L[a + 1][1], q), .z = lerp(L[a][2], L[a + 1][2], q), .w = w, .up = w * flat, .down = w * flat, .lean = 0.1};
  }), 0.009, 0.008);
  LegLook look = LEGS().insect.by(0.021 * sqrt(stout));
  look.coxa = 1.25;
  // (the hind pair with baskets on it)
  LegLook basket = look;
  if (k.opt("baskets") != "none") basket.tibia = {{0, 0.55}, {0.3, 0.8}, {0.8, 1.35}, {0.98, 1.2}, {1.05, 0.6}}, basket.foot = {{0, 0.75}, {0.3, 0.8}, {0.45, 0.45}, {1, 0.38}};
  legs(k, [&](int i) { return i == 2 ? basket : look; });
}

void parts(Kit& k) {
  const Traits& t = k.traits;
  const Plan& m = plan(t);
  const double h = m.h, hz = m.hz, eye = m.eye, stout = m.stout, y1 = k.j("Body")[1], up = y1 - 0.31, fur = k.b("fur"), y0 = m.hy + up;
  const bool huge = m.huge, fly = m.fly;
  const V3& chest = m.chest;
  const CrawlerJoints& J = crawlerOf(k.skel).joints;
  const V3 dir = huge ? V3{0.62, 0.22, 0.86} : V3{0.7, 0.08, 0.78};
  k.eye({.at = J.eye, .r = eye / (1 + 0.1 * t.toon), .dir = dir, .iris = huge ? 0.7 : 0.76, .pupil = 0.6, .lid = 10, .rim = 0.12, .glint = 0.3});
  k.anchor("eye", {.bone = "Head", .at = J.eye, .ahead = dir, .r = eye});
  for (const V2& q : {V2{0, 0.32}, V2{0.16, 0.12}}) orb(k, {q[0] * h, y0 + h * 0.2, hz}, h * 0.085, {q[0], 0.75 + q[1], 0.62});
  if (k.opt("feelers") == "bristle") {
    feelers(k, "feeler", {0.0095, 0.012}, {.pieces = 3, .knob = 0.4});
    k.sides([&](int s, const Str& side) {
      const V3& e = J.feelers[2];
      const Vec3 c(e[0] * s, e[1], e[2]);
      k.cord("feeler", {c, c.clone().add(Vec3(0.03 * s, 0.03, 0.03)), c.clone().add(Vec3(0.07 * s, 0.045, 0.05))}, 0.0028, k.on(side + "Feeler2"), {.cols = 4});
    });
  } else feelers(k, "feeler", {0.0115 * sqrt(h / 0.112), 0.0105 * sqrt(h / 0.112)}, {.pieces = 10, .knob = 0.16});
  // the wings: glass, dark lines, and the thick spot at the front edge
  const List<WingPlan> plans = wingPlans(t);
  for (int i = 0; i < static_cast<int>(plans.size()); i++) {
    WingPlan q = plans[i];
    q.root[1] += up;
    const WingForm w(q);
    const double z = k.b("wings");
    List<List<YZ>> veins = (i ? venation({0.3, 0.68}, {0.35, 0.7, 0.55}) : venation({0.16, 0.36, 0.56, 0.78}, {0.32, 0.72, 0.56})).lines;
    List<WingLayer> layers;
    if (!i) {
      veins.push_back({{0.36, 0.72}, {0.5, 0.74}, {0.64, 0.7}});
      veins.push_back({{0.66, 0.78}, {0.78, 0.8}, {1, 0.74}});
      layers.push_back({.on = "stigma", .f = [z](const insects::WingSpot& s) { return max(s.fore - 0.011 * z, abs(s.v - 0.7) * 0.45 * z - 0.034 * z); }});
    }
    w.draw(k, {.bone = i ? "Hind" : "Wing", .tip = i ? "HindTip" : "WingTip", .fold = 0.55, .glass = "wing", .layers = layers, .size = 0.026, .veins = veins, .vein = "vein", .r = {0.0024, 0.0026}, .edge = 0.0048});
  }
  if (k.opt("wings") == "two") k.sides([&](int s) {
    const Vec3 c(chest[0] * 0.72 * s, y1 + chest[1] * 0.42, -chest[2] * 0.72), e = c.clone().add(Vec3(0.038 * s, 0.012, -0.034));
    const Skin q = k.on("Body");
    k.cord("knob", {c, c.clone().lerp(e, 0.5).add(Vec3(0, 0.006, 0)), e}, 0.0035, q, {.cols = 5});
    k.bead("knob", e, {0.012, 0.0105, 0.014}, q, {.rows = 6, .cols = 8});
  });
  // the tongue: a folded tube, or a fly's sponge
  if (fly) {
    const V3 c = k.j("Tongue1");
    const Skin q = k.on("Tongue1");
    k.spike("tongue", {c, {0, c[1] - h * 0.24, c[2] + h * 0.04}, {0, c[1] - h * 0.46, c[2] + h * 0.08}}, h * 0.17, q, {.tip = 0.75, .cols = 8});
    k.sides([&](int s) { k.bead("tongue", {h * 0.12 * s, c[1] - h * 0.5, c[2] + h * 0.09}, {h * 0.17, h * 0.1, h * 0.2}, q, {.rows = 6, .cols = 10}); });
  } else {
    const List<Str> n{"Tongue1", "Tongue2", "Tongue3"};
    const V3 a = k.j(n[0]), b = k.j(n[1]), c = k.j(n[2]);
    k.spike("tongue", {a, b, c, {0, c[1] + 0.012, c[2] - h * 0.42}}, h * 0.095, k.chain(n), {.tip = 0.4, .cols = 8, .steps = 12});
  }
  // pollen in its baskets
  if (k.opt("baskets") == "full") {
    const Vec3 a(k.j("LeftTibia3")), c(k.j("LeftFoot3")), mid = a.clone().lerp(c, 0.66);
    const double w = (J.legs[2].way * PI) / 180, R = 0.036 * sqrt(stout);
    const Vec3 out = Vec3(cos(w), 0.5, sin(w)).normalize();
    k.sides([&](int s, const Str& side) {
      const Vec3 q = mid.clone().addScaledVector(out, legWide(k, 2, 1, 0.66).r * 0.75);
      const auto g = [&](const Vec3& p) { return Vec3(p.x * s, p.y, p.z); };
      const Skin skin = k.on(side + "Tibia3");
      k.bead("pollen", g(q), {R * 0.86, R * 1.2, R * 0.86}, skin, {.rows = 9, .cols = 13, .warp = [](Vec3& p) { p.multiplyScalar(1 + 0.07 * sin(p.x * 11 + 1) * cos(p.y * 9)); }});
      for (int i = 0; i < 9; i++) {
        const double u = i * 2.4, v = 1 - double(2 * i + 1) / 9;
        k.bead("pollen", g(q.clone().add(Vec3(cos(u) * sqrt(1 - v * v) * R * 0.84, v * R * 1.16, sin(u) * sqrt(1 - v * v) * R * 0.84))), R * 0.24, skin, {.rows = 5, .cols = 6});
      }
    });
  }
  if (k.skel.has("Sting")) {
    const Vec3 c(k.j("Sting"));
    const auto q = [&](double z, double y) { return c.clone().add(Vec3(0, y / STING, -z / STING)); };
    k.spike("sting", {q(0, 0.004), q(0.05, 0), q(0.105, -0.014)}, 0.016 / STING, k.on("Sting"), {.tip = 0.02, .cols = 7, .steps = 6});
  }
  bloom(k, "Flower", BIG, {0, 0.105, hz + h * 1.0 + 0.1}, 0.15, 10, 26);
  // the fur coat
  if (fur > 0.02) {
    const double len = 0.052 * min(1.5, fur) * (fly ? 0.45 : 1) + 0.012, wide = fly ? 0.0055 : 0.0165;
    tuft(k, [&](const ShagAt& p) { return p.part == "chest" && p.y > k.j("Body")[1] - chest[1] * 0.92 && p.z < chest[2] * 0.82 ? min(1, fur * 1.4) : 0; }, {.len = len, .wide = wide, .gap = fly ? 0.036 : 0.0225, .rise = fly ? 0.75 : 0.5});
    if (!fly) tuft(k, [&](const ShagAt& p) { return p.part == "head" && p.n.y > 0.1 && p.z < hz + h * 0.35 ? min(1, fur) : 0; }, {.len = len * 0.55, .wide = 0.0115, .gap = 0.019, .rise = 0.6, .seed = 3});
    const double down = fur > 1.3 ? 1 : 0.2 * min(1, fur);
    if (!fly && fur > 0.35) tuft(k, [&](const ShagAt& p) { return p.part == "abdomen" && p.s < down && p.s > 0.02 ? 1.0 : 0.0; }, {.len = len * (fur > 1.3 ? 0.85 : 0.7), .wide = 0.0155, .gap = 0.0225, .rise = 0.38, .seed = 5});
  }
  tips(k, 0.016, 0.0042, "thorn");
  const V3 mid{0, y1 - 0.004, chest[2] * 0.3};
  const Vec3 top = *k.flesh.hit(mid, {0, 1, 0});
  const Vec3 w = *k.flesh.hit(mid, {1, 0, 0}, 2, true);
  k.anchor("girth", {.bone = "Body", .at = mid, .r = w.x});
  k.anchor("saddle", {.bone = "Body", .at = top, .up = {0, 1, 0.06}, .r = w.x});
  k.anchor("cap", {.bone = "Head", .at = {0, y0 + h * 0.05, hz}, .r = h});
  // (its neck is a thread between two balls: what goes round it sits on the front of the forebody, where it can be seen)
  const V3 n{0, y1 - 0.006, chest[2] * 0.64};
  double round = 0;
  for (const RingPoint& q : k.ring(n, {0, 0.12, 1}, 14)) round += q.p.distanceTo(Vec3(n));
  k.anchor("neck", {.bone = "Body", .at = n, .up = {0, 1, -0.12}, .ahead = {0, 0.12, 1}, .r = round / 14});
  places(k, {});
}

/** What a breed does not do. */
OwnClips without(std::initializer_list<const char*> names) { OwnClips c; for (const char* n : names) c[n] = std::nullopt; return c; }
SpeciesDef bee() {
  return {
    .id = "bee",
    .label = "Bee",
    .about = "A round fur coat on six legs with a hind body in rings, and wings too small for it, as anybody can see but the bee. Bumblebees, wasps, a hornet, and two flies that would like to be taken for them.",
    .group = "small",
    .plan = "crawler",
    .scale = 0.12,
    .sliders = {
      {"stout", {"Forebody", 0.75, 1.45}},
      {"belly", {"Hind body", 0.7, 1.45}},
      {"long", {"Length of the hind body", 0.7, 1.6}},
      {"head", {"Head", 0.75, 1.4}},
      {"eyes", {"Eyes", 0.7, 1.3}},
      {"wings", {"Wings", 0.65, 1.4}},
      {"legs", {"Legs", 0.75, 1.5}},
      {"feelers", {"Feelers", 0.5, 1.5}},
      {"fur", {"Fur", 0, 1.8}},
    },
    .options = {
      {"waist", {"Waist", {"joined", "thread"}}},
      {"eyes", {"Eyes", {"sides", "huge"}}},
      {"feelers", {"Feelers", {"elbow", "bristle"}}},
      {"mouth", {"Mouth", {"tongue", "sponge"}}},
      {"wings", {"Wings", {"four", "two"}}},
      {"sting", {"Sting", {"sting", "none"}}},
      {"baskets", {"Baskets on its legs", {"full", "empty", "none"}}},
    },
    .patterns = {"bands", "bumble", "wasp", "hover", "fly", "plain", "metal"},
    .colors = {{"band", "#e9a02c"}, {"dark", "#2a1b16"}, {"body", "#3a251c"}, {"chest", "#4a3222"}, {"fur", "#d9a24a"}, {"light", "#f3dfae"}, {"face", "#33221c"}, {"legs", "#3a2720"}, {"eyes", "#7a4a22"}, {"sclera", "#f6f1e4"}, {"wing", "#dcebee"}, {"vein", "#5a4030"}, {"stigma", "#7a4a28"}, {"feeler", "#33231d"}, {"pollen", "#f4b92e"}, {"sting", "#2a1c18"}, {"tongue", "#a8562e"}},
    .breeds = {
      {"honeybee", {.label = "Honeybee", .about = "One of forty thousand sisters, and the one with news: a field of clover, two miles, a little to the left of the sun."}},
      {"bumblebee", {.label = "Bumblebee", .about = "A ball of fur that hums. It is up before the others, bumps into things, and says sorry to the flowers.", .size = 1.3, .body = {{"stout", 1.3}, {"belly", 1.3}, {"long", 0.84}, {"head", 0.98}, {"wings", 0.94}, {"legs", 0.98}, {"fur", 1.55}, {"feelers", 0.9}}, .pattern = "bumble", .colors = {{"band", "#f0b92e"}, {"dark", "#1c171a"}, {"body", "#1f1a1c"}, {"chest", "#1f1a1c"}, {"fur", "#2a2426"}, {"light", "#f4efe0"}, {"face", "#231d20"}, {"legs", "#231d20"}, {"eyes", "#8a5a2c"}, {"wing", "#d9d3c4"}, {"feeler", "#1f1a1c"}, {"vein", "#4a3a30"}}}},
      {"queen", {.label = "Queen", .about = "She was fed on something better, and it shows. Everybody faces her and nobody asks why.", .size = 1.25, .body = {{"long", 1.5}, {"belly", 0.98}, {"stout", 1.02}, {"head", 0.96}, {"wings", 0.92}, {"legs", 1.16}, {"fur", 0.7}, {"feelers", 0.95}}, .options = {{"baskets", "none"}}, .colors = {{"band", "#c96a22"}, {"dark", "#3a1c12"}, {"chest", "#4a2a1c"}, {"fur", "#b8772e"}, {"legs", "#a8562a"}, {"face", "#3a2018"}, {"eyes", "#a85a2a"}, {"light", "#f0c878"}}, .clips = without({"WaggleDance", "GatherPollen", "FanWings"})}},
      {"drone", {.label = "Drone", .about = "All eyes and no plan. He waits by the door for a queen, and is not asked to help with the washing up.", .size = 1.12, .body = {{"stout", 1.15}, {"belly", 1.14}, {"long", 0.98}, {"head", 1.06}, {"wings", 1.14}, {"fur", 1.25}, {"legs", 0.98}}, .options = {{"eyes", "huge"}, {"sting", "none"}, {"baskets", "none"}}, .colors = {{"band", "#b8803a"}, {"dark", "#2c201b"}, {"fur", "#a5814c"}, {"chest", "#3a2c24"}, {"face", "#2c211d"}, {"eyes", "#5a3f30"}, {"sclera", "#e9dcc4"}}, .clips = without({"WaggleDance", "GatherPollen", "Sting"})}},
      {"carpenter", {.label = "Carpenter bee", .about = "Black as a boot with violet wings. It bores its rooms into your veranda and is hurt if you mind.", .size = 1.45, .body = {{"stout", 1.25}, {"belly", 1.22}, {"long", 0.95}, {"head", 1.12}, {"wings", 1.08}, {"legs", 1}, {"fur", 0.75}, {"eyes", 0.95}, {"feelers", 0.85}}, .options = {{"baskets", "none"}}, .pattern = "plain", .colors = {{"band", "#3f3f7a"}, {"dark", "#14121c"}, {"body", "#262544"}, {"chest", "#232140"}, {"fur", "#2f2c4a"}, {"light", "#8f9ad9"}, {"face", "#1f1d30"}, {"legs", "#1f1d2c"}, {"eyes", "#6a7fc9"}, {"wing", "#7f63c9"}, {"vein", "#3a2a6a"}, {"stigma", "#2a1f4a"}, {"feeler", "#1f1d2c"}}, .clips = without({"WaggleDance"})}},
      {"wasp", {.label = "Wasp", .about = "A waist like a thread and a temper like the rest of August. It only wanted some of the jam.", .size = 1.05, .body = {{"stout", 0.88}, {"belly", 0.98}, {"long", 1.05}, {"head", 0.98}, {"legs", 1.2}, {"fur", 0.12}, {"feelers", 1.12}, {"wings", 1.02}}, .options = {{"waist", "thread"}, {"baskets", "none"}}, .pattern = "wasp", .colors = {{"band", "#f6cc2c"}, {"dark", "#1c181a"}, {"body", "#1c181a"}, {"chest", "#1f1b1c"}, {"fur", "#4a4234"}, {"light", "#f8df5c"}, {"face", "#f0c62e"}, {"legs", "#e9b52c"}, {"eyes", "#5a4a3a"}, {"wing", "#e3cf9f"}, {"vein", "#7a5a2c"}, {"stigma", "#b8802c"}, {"feeler", "#211c1c"}}, .clips = without({"WaggleDance", "GatherPollen"})}},
      {"hornet", {.label = "Hornet", .about = "Twice the wasp and half the bother. It hums like an engine and goes round by the lamp.", .size = 1.75, .body = {{"stout", 1.12}, {"belly", 1.2}, {"long", 1.15}, {"head", 1.18}, {"legs", 1.15}, {"fur", 0.3}, {"feelers", 1.05}, {"wings", 1.12}, {"eyes", 0.92}}, .options = {{"waist", "thread"}, {"baskets", "none"}}, .pattern = "wasp", .colors = {{"band", "#f2b32a"}, {"dark", "#5a2416"}, {"body", "#6a2c1a"}, {"chest", "#5f2a1c"}, {"fur", "#7a4a2a"}, {"light", "#f6cf62"}, {"face", "#d98a2a"}, {"legs", "#7a3420"}, {"eyes", "#3a2a22"}, {"wing", "#d9a860"}, {"vein", "#6a3a1c"}, {"stigma", "#8a4a1f"}, {"feeler", "#7a3a22"}}, .clips = without({"WaggleDance", "GatherPollen"})}},
      {"jewel", {.label = "Jewel wasp", .about = "Green and copper like the inside of a shell. It rolls up in a ball if you are rude to it.", .size = 0.7, .body = {{"stout", 1.05}, {"belly", 0.92}, {"long", 0.85}, {"head", 1.02}, {"legs", 0.95}, {"fur", 0}, {"feelers", 0.95}, {"wings", 0.95}}, .options = {{"baskets", "none"}, {"waist", "joined"}}, .pattern = "metal", .colors = {{"band", "#d9486a"}, {"dark", "#1c1a3a"}, {"body", "#8a2a6a"}, {"chest", "#1f8a7a"}, {"fur", "#2aa88a"}, {"light", "#7af0c4"}, {"face", "#1f7f86"}, {"legs", "#1f6a6a"}, {"eyes", "#d98a3a"}, {"wing", "#cfe0dc"}, {"vein", "#3a3a4a"}, {"stigma", "#2a2a4a"}, {"feeler", "#1c2a3a"}}, .clips = without({"WaggleDance", "GatherPollen"})}},
      {"hoverfly", {.label = "Hoverfly", .about = "It is a fly. The stripes are borrowed. It hangs in the air as if somebody had pinned it there and hopes you will not look twice.", .size = 0.85, .body = {{"stout", 0.98}, {"belly", 0.96}, {"long", 1.0}, {"head", 1.12}, {"legs", 0.98}, {"fur", 0.45}, {"wings", 1.06}, {"feelers", 0.9}}, .options = {{"eyes", "huge"}, {"feelers", "bristle"}, {"mouth", "sponge"}, {"wings", "two"}, {"sting", "none"}, {"baskets", "none"}}, .pattern = "hover", .colors = {{"band", "#f3bf34"}, {"dark", "#231d1c"}, {"body", "#231d1c"}, {"chest", "#4f4a34"}, {"fur", "#b8924a"}, {"light", "#ecd9a0"}, {"face", "#e3c25a"}, {"legs", "#c98f3a"}, {"eyes", "#8f2f1f"}, {"sclera", "#d9643a"}, {"wing", "#e6edea"}, {"vein", "#5a4a3a"}, {"stigma", "#8a6a3a"}, {"feeler", "#4a3526"}, {"tongue", "#5a4030"}}, .clips = without({"WaggleDance", "Sting", "FanWings"})}},
      {"housefly", {.label = "Housefly", .about = "It was here before you and it knows the kitchen. It washes its hands more often than you do.", .size = 0.8, .body = {{"stout", 1.05}, {"belly", 0.94}, {"long", 0.8}, {"head", 1.12}, {"legs", 1.05}, {"fur", 0.3}, {"wings", 1.0}, {"feelers", 0.8}}, .options = {{"eyes", "huge"}, {"feelers", "bristle"}, {"mouth", "sponge"}, {"wings", "two"}, {"sting", "none"}, {"baskets", "none"}}, .pattern = "fly", .colors = {{"band", "#8a8a86"}, {"dark", "#262a30"}, {"body", "#5a605f"}, {"chest", "#7f8684"}, {"fur", "#23262b"}, {"light", "#b9bdb4"}, {"face", "#9fa39c"}, {"legs", "#2c2d32"}, {"eyes", "#7a1f1a"}, {"sclera", "#c23a2a"}, {"wing", "#e2eaec"}, {"vein", "#4a4a4a"}, {"stigma", "#6a6a66"}, {"feeler", "#33343a"}, {"tongue", "#3a3a40"}}, .clips = without({"WaggleDance", "Sting", "FanWings", "GatherPollen"})}},
    },
    .skeleton = skeleton,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"eyeWhite", {"eye", "sclera"}}, {"feeler", {"plastic", "feeler"}}, {"wing", {"glass", "wing", 0.42}}, {"vein", {.kind = "leather", .color = "vein", .ink = false}}, {"thorn", {"plastic", "legs"}}, {"sting", {"plastic", "sting"}}, {"tongue", {"leather", "tongue"}}, {"pollen", {"felt", "pollen"}}, {"petal", {"cloth", "#f3a7bd"}}, {"heart", {"felt", "#f0b52e"}}, {"stem", {"leather", "#6a8f45"}}, {"knob", {"plastic", "light"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > 0.14 ? 1.5 : 1.0; },
    .gaits = crawl(6),
    .clips = alive(FLYING(), CLIPS()),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_bee() {
  bring_animals_clips_crawler();
  animals::registerSpecies(animals::bee());
}
}  // namespace fx
