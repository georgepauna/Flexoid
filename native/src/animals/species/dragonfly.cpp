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
using insects::basis, insects::clasp, insects::clip, insects::Frame, insects::frame, insects::Groove, insects::grooves, insects::hoop, insects::over, insects::plant, insects::ribbon, insects::Saying, insects::WingForm, insects::WingLayer, insects::WingMark, insects::WingPlan, insects::wingTint;

constexpr int RINGS = 8;
constexpr double GROW = 30;
bool folded(const Traits& t) { return t.options["rest"] == "folded"; }
/** How thick its hind body is along it, by its kind; [wide, high]. */
const Named<List<V2>>& BELLY() {
  static const Named<List<V2>> all{
    {"thin", {{0.05, 0.052}, {0.047, 0.05}, {0.029, 0.031}, {0.025, 0.026}, {0.026, 0.027}, {0.028, 0.029}, {0.03, 0.029}, {0.028, 0.027}, {0.018, 0.018}}},
    {"plump", {{0.05, 0.05}, {0.05, 0.052}, {0.044, 0.044}, {0.044, 0.042}, {0.046, 0.043}, {0.045, 0.041}, {0.04, 0.037}, {0.031, 0.03}, {0.017, 0.018}}},
    {"flat", {{0.056, 0.05}, {0.074, 0.048}, {0.09, 0.046}, {0.1, 0.044}, {0.1, 0.042}, {0.09, 0.038}, {0.07, 0.034}, {0.047, 0.028}, {0.022, 0.018}}},
    {"club", {{0.05, 0.05}, {0.044, 0.046}, {0.027, 0.029}, {0.024, 0.025}, {0.026, 0.027}, {0.034, 0.033}, {0.052, 0.046}, {0.052, 0.042}, {0.026, 0.024}}},
    {"needle", {{0.03, 0.034}, {0.026, 0.029}, {0.02, 0.021}, {0.018, 0.019}, {0.018, 0.019}, {0.019, 0.02}, {0.021, 0.022}, {0.021, 0.022}, {0.014, 0.015}}},
  };
  return all;
}
/** The measures that bones and flesh have in common. */
struct Plan {
  double stout;
  bool apart;
  double y, h, hz, hy;
  List<YZ> line;
  List<V2> belly;
  double eyeR;
  V3 eye;
};
double body(const Traits& t, std::string_view n) { const double* v = t.body.find(n); return v ? *v : 1; }
const Plan& plan(const Traits& t) {
  return t.kept.get<Plan>([&] {
    Plan m{};
    const double stout = m.stout = body(t, "stout"), l = body(t, "long"), fat = body(t, "fat"), y = m.y = 0.235, h = m.h = 0.082 * body(t, "head") * (1 + 0.1 * t.toon);
    const bool apart = m.apart = t.options["eyes"] == "apart";
    const double hz = m.hz = 0.125 * (0.75 + 0.25 * stout) + h * 1.02, hy = m.hy = y + 0.022;
    m.line = mapped(Doubles{0.0, 0.01, 0.016, 0.017, 0.015, 0.01, 0.003, -0.005, -0.014}, [&](double u, int i) { return YZ{y + u, -0.095 - 0.078 * i * l}; });
    const List<V2>* kind = BELLY().find(t.options["belly"]);
    m.belly = mapped(kind ? *kind : BELLY().at("thin"), [&](const V2& q) { return V2{q[0] * fat, q[1] * fat}; });
    m.eyeR = h * (apart ? 0.6 : 0.8) * body(t, "eyes");
    m.eye = apart ? V3{h * 0.98, hy + h * 0.16, hz + h * 0.06} : V3{h * 0.53, hy + h * 0.3, hz + h * 0.1};
    return m;
  });
}
/** Out to the sides, or (a damselfly's) shut over its back; the hind pair broad at the root, but not a damselfly's. */
List<WingPlan> wingPlans(const Traits& t) {
  const Plan& m = plan(t);
  const double y = m.y, w = body(t, "wings"), d = body(t, "broad"), r = sqrt(m.stout);
  const auto q = [&](const List<YZ>& p) { return mapped(p, [&](const YZ& e) { return YZ{e[0] * w, e[1] * w * (0.35 + 0.65 * d)}; }); };
  if (folded(t)) return filled(2, [&](int i) {
    return WingPlan{.root = {0.021 * r, y + (i ? 0.064 : 0.072) * r, i ? -0.045 : 0.012}, .along = {0.035 + 0.03 * i, i ? 0.1 : 0.16, -1}, .ahead = {0.05, 1, 0.12}, .front = q({{0, 0.008}, {0.13, 0.016}, {0.34, 0.032}, {0.5, 0.018}}), .back = q({{0, -0.008}, {0.12, -0.014}, {0.26, -0.05}, {0.38, -0.062}}), .end = q({{0.38, -0.062}, {0.48, -0.05}, {0.53, -0.015}, {0.5, 0.018}}), .camber = 0.004 * w, .folds = V2{4, 0.0016}};
  });
  return {
    {.root = {0.03 * r, y + 0.088 * r, 0.05}, .along = {1, 0.06, 0.03}, .ahead = {0, -0.03, 1}, .front = q({{0, 0.022}, {0.2, 0.034}, {0.285, 0.03}, {0.5, 0.014}}), .back = q({{0, -0.02}, {0.1, -0.055}, {0.25, -0.078}, {0.4, -0.074}}), .end = q({{0.4, -0.074}, {0.5, -0.056}, {0.545, -0.018}, {0.5, 0.014}}), .camber = 0.006 * w, .folds = V2{5, 0.0022}},
    {.root = {0.03 * r, y + 0.08 * r, -0.05}, .along = {1, 0.03, -0.07}, .ahead = {0, -0.03, 1}, .front = q({{0, 0.022}, {0.19, 0.036}, {0.27, 0.031}, {0.48, 0.012}}), .back = q({{0, -0.03}, {0.05, -0.1}, {0.17, -0.125}, {0.38, -0.09}}), .end = q({{0.38, -0.09}, {0.48, -0.066}, {0.525, -0.022}, {0.48, 0.012}}), .camber = 0.006 * w, .folds = V2{5, 0.0022}},
  };
}
CrawlerJoints bones(const Traits& t) {
  const Plan& m = plan(t);
  const double y = m.y, h = m.h, hy = m.hy, hz = m.hz, w = sqrt(m.stout), r = 1 + 0.4 * (body(t, "legs") - 1);
  const auto H = [&](double x, double u, double z) { return V3{x * h, hy + u * h, hz + z * h}; };
  return {
    .body = {y, 0}, .head = {hy - 0.006, hz - h * 0.6}, .abdomen = m.line, .eye = m.eye, .jaws = {H(0.3, -0.62, 0.5), H(0.05, -0.86, 0.72)}, .feelers = {H(0.2, 0.42, 0.86), H(0.34, 0.86, 1.2), H(0.52, 1.02, 1.62)},
    .legs = {{.hip = {0.03 * w, y - 0.07, 0.085}, .way = 62, .knee = {0.1 * r, y - 0.03}, .ankle = {0.165, 0.07}, .foot = 0.225, .toe = 8}, {.hip = {0.034 * w, y - 0.078, 0.045}, .way = 14, .knee = {0.12 * r, y - 0.025}, .ankle = {0.2, 0.075}, .foot = 0.265}, {.hip = {0.032 * w, y - 0.075, -0.002}, .way = -34, .knee = {0.14 * r, y - 0.01}, .ankle = {0.23, 0.08}, .foot = 0.315, .toe = -8}},
    .wings = mapped(wingPlans(t), [&](const WingPlan& p) { const WingForm f(p); return List<V3>{p.root, f.at(0.6, 0.5).toArray(), f.at(0.6, 1).toArray()}; }),
    .mouth = YZ{hy - h * 0.72, hz + h * 0.86},
  };
}

// ---- how it moves ------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
struct Fan { double open = 1, fore = 0, hind = 0, back = 0, roll = 0; };
/** Its two pairs, each by itself, as only this one does: `open` for flight, `fore` and `hind` where each is in its beat (-1 down to 1), `back` how far they are swept back, degrees, `roll` turned about their own length. */
void fan(APose& p, const Fan& o) {
  const List<CrawlerWays::Wing>& pairs = crawlerOf(p.skel).ways.wings;
  for (int i = 0; i < static_cast<int>(pairs.size()); i++) {
    const CrawlerWays::Wing& w = pairs[i];
    const double q = clamp(i ? o.hind : o.fore, -1.4, 1.4), shut = w.open[1] ? o.open : 1;
    for (const int g : {1, -1}) {
      const Str name = Str(g > 0 ? "Left" : "Right") + (i ? "Hind" : "Wing");
      p.turn(name, 0, 0, (q > 0 ? q * w.beat[0] : q * w.beat[1]) * shut * g).turn(name, 0, (w.open[1] * o.open + o.back) * g).turn(name, w.open[0] * o.open + (15 * q + o.roll) * shut, 0, w.open[2] * o.open * g).turn(name + "Tip", 0, 0, 11 * q * shut * g);
    }
  }
}
/** Is it one of those that shut them over their back? */
bool shuts(const APose& p) { return crawlerOf(p.skel).ways.wings[0].open[1] != 0; }
double rate(const APose& p) { return round(crawlerOf(p.skel).ways.rate); }
struct Beating { double much = 1, open = 1, back = 0, roll = 0; };
/** Beating: the hind pair is always a good way ahead of the fore pair. */
double beat(APose& p, double t, const Beating& o = {}) {
  const double r = rate(p), a = beatAt(t, r);
  fan(p, {.open = o.open, .fore = a * o.much, .hind = beatAt(t + 0.34 / r, r) * o.much, .back = o.back, .roll = o.roll});
  return a;
}
/** How it holds them when it is down: a little forward and drooping, `k` more so. */
void rest(APose& p, double k = 0, double sway = 0) {
  if (shuts(p)) fan(p, {.open = 0, .back = 0});
  else fan(p, {.fore = -0.1 - 0.3 * k + sway, .hind = -0.06 - 0.22 * k + sway * 0.7, .back = -7 - 12 * k});
}
/** A leg of the left ('L') or the right one's, from the front. */
Str leg(char side, int n) { return Str(1, side) + std::to_string(n); }
struct Side { char s; double d; };
/** Its legs held together under its chin like a basket, `k` of the way; `wide` open. */
void basket(APose& p, double k, double wide = 0) {
  for (const Side& e : {Side{'L', 3}, Side{'R', -3}}) {
    point(p, leg(e.s, 1), k, {.way = 78 - 26 * wide + e.d, .up = -8 + 8 * wide, .far = 0.62 + 0.2 * wide});
    point(p, leg(e.s, 2), k, {.way = 66 - 40 * wide + e.d, .up = -28 + 6 * wide, .far = 0.66 + 0.2 * wide});
    point(p, leg(e.s, 3), k, {.way = 40 - 50 * wide + e.d, .up = -44, .far = 0.6 + 0.18 * wide});
  }
}
const OwnClips& CLIPS() {
  static const OwnClips all{
    {"Idle", clip("Stand", "stand", 6, true, [](APose& p, double t, double u) {
      p.x += 0.05 * wave(u);
      breathe(p, u * 3);
      fidget(p, u, 3, 0.7);
      // its head goes round like something on a ball joint; its wings are set forward a notch at a time
      gaze(p, {.up = 7 * wave(u + 0.2), .left = 34 * hold(t, 0.7, 0.8, 1.9, 2.0) - 30 * hold(t, 3.3, 3.4, 4.6, 4.7), .tilt = 30 * hold(t, 1.2, 1.28, 1.8, 1.9) - 36 * hold(t, 3.9, 3.98, 4.5, 4.62)});
      const double n = 0.55 * hold(t, 2.3, 2.38, 5.2, 5.4) + 0.45 * hold(t, 2.7, 2.78, 5.2, 5.4);
      rest(p, n, 0.03 * wave(u * 2));
      tail(p, {.up = 3 + 4 * n + 1.5 * wave(u * 3), .left = 2 * wave(u)});
      jaws(p, 0.5 * hold(t, 2.9, 3.0, 3.05, 3.15));
      tap(p, "R1", hold(t, 5.0, 5.08, 5.1, 5.22));
      p.blink(blinks(t, 0.75, 3.35, 5.3));
    })},
    {"Call", clip("Rattle its wings", "voice", 1.6, false, [](APose& p, double t) {
      const double k = hold(t, 0.05, 0.25, 1.25, 1.5), r = hold(t, 0.22, 0.28, 0.56, 0.62) + hold(t, 0.7, 0.75, 1.18, 1.26);
      p.up += 8 * k;
      p.y += 0.1 * k + 0.012 * r * wave(t * 14);
      fan(p, {.open = 0.35 * k, .fore = 0.3 * k + 0.26 * r * wave(t * 14), .hind = 0.2 * k - 0.24 * r * wave(t * 14 + 0.2), .back = -10 * k});
      tail(p, {.up = 10 * k + 2 * r * wave(t * 7)});
      feel(p, {.up = 12 * k, .wave = 6 * r, .at = t * 7});
      jaws(p, 0.5 * r);
      gaze(p, {.up = 10 * k});
      p.blink(0.5 * r);
    }, {.marks = {{"call", 0.25}}})},
    {"Threaten", clip("Raise its tail", "fight", 2.4, true, [](APose& p, double t, double u) {
      p.up += 13;
      p.y += 0.16;
      p.left += 7 * wave(u);
      fan(p, {.open = 1, .fore = 0.95 + 0.1 * wave(t * 7.5), .hind = 0.6 + 0.1 * wave(t * 7.5 + 0.3), .back = -6});
      tail(p, {.up = 12, .curl = 78 + 9 * wave(u * 3)});
      for (const Side& e : {Side{'L', 0}, Side{'R', 0.5}}) point(p, leg(e.s, 1), 1, {.way = 52, .up = 24 + 10 * wave(u * 2 + e.d), .far = 0.86});
      jaws(p, 0.8);
      gaze(p, {.up = -6, .tilt = 12 * wave(u + 0.1)});
      feel(p, {.up = 12, .out = 8});
      p.blink(0.2);
    })},
    {"OpenWings", clip("Try its wings", "tricks", 2.4, false, [](APose& p, double t) {
      const double w = hold(t, 0.1, 0.5, 1.8, 2.3), b = hold(t, 0.5, 0.7, 1.5, 1.7);
      fan(p, {.open = w, .fore = lerp(-0.1, 0.15, w) + 0.55 * b * wave(t * 5), .hind = lerp(-0.06, 0.1, w) + 0.55 * b * wave(t * 5 + 0.36), .back = -7 * (1 - w)});
      p.up += 5 * w;
      p.y += 0.12 * w;
      tail(p, {.up = 6 * w});
      gaze(p, {.left = 22 * hold(t, 0.6, 0.75, 1.0, 1.1) - 22 * hold(t, 1.1, 1.2, 1.5, 1.6)});
      p.blink(blinks(t, 0.5, 1.9));
    })},
    {"TakeOff", clip("Take off", "air", 1.1, false, [](APose& p, double t, double, const A& a) {
      // straight up, all at once: it has no run to take
      const double c = hold(t, 0.12, 0.4, 0.44, 0.54), k = ramp(t, 0.5, 0.9);
      beat(p, t - 1.1, {.much = ramp(t, 0.2, 0.42), .open = ramp(t, 0.02, 0.3), .back = -7 * (1 - ramp(t, 0.02, 0.3))});
      p.y += -0.36 * c + 0.9 * k;
      p.up += 9 * hold(t, 0.44, 0.6, 0.7, 1.05);
      aloft(p, a, k);
      tail(p, {.up = 5 * c - 8 * hold(t, 0.5, 0.6, 0.7, 1)});
      p.blink(blinks(t, 0.3));
    }, {.tempo = false, .into = "Fly", .marks = {{"leave", 0.5}}})},
    {"Fly", clip("Fly", "air", 1, true, [](APose& p, double t, double u, const A& a) {
      const double b = beat(p, t);
      aloft(p, a, 1, {.up = -4, .bank = 5 * wave(u + 0.25)});
      basket(p, 1);
      p.y += 0.9 + 0.07 * wave(u) - 0.03 * b;
      p.x += 0.07 * wave(u + 0.25);
      tail(p, {.up = 2 + 2 * wave(u + 0.4), .left = 5 * wave(u + 0.1)});
      gaze(p, {.up = 5, .tilt = 5 * wave(u + 0.5)});
      p.blink(blinks(t, 0.6));
    }, {.tempo = false, .speed = 14})},
    {"Hover", clip("Stand in the air", "air", 2, true, [](APose& p, double t, double u, const A& a) {
      const double b = beat(p, t, {.roll = -12});
      aloft(p, a, 1, {.up = 5, .bank = 2.5 * wave(u + 0.25)});
      basket(p, 1);
      p.y += 0.9 + 0.09 * wave(u) - 0.03 * b;
      p.x += 0.07 * wave(u + 0.25);
      tail(p, {.up = 3 + 2 * wave(u + 0.3), .left = 3 * wave(u)});
      gaze(p, {.left = 26 * hold(t, 0.3, 0.38, 0.8, 0.88) - 26 * hold(t, 1.1, 1.18, 1.7, 1.78), .tilt = 12 * wave(u)});
      p.blink(blinks(t, 0.33, 1.13));
    }, {.tempo = false})},
    {"Land", clip("Land", "air", 1.2, false, [](APose& p, double t, double, const A& a) {
      const double k = 1 - ramp(t, 0.12, 0.52), hit = hold(t, 0.44, 0.55, 0.58, 0.85), on = 1 - ramp(t, 0.5, 0.7), down = 1 - ramp(t, 0.6, 1.0);
      beat(p, t, {.much = on - 0.1 * (1 - on), .open = down, .back = -7 * (1 - down)});
      p.y += 0.9 * k - 0.34 * hit;
      aloft(p, a, k, {.up = 14 * hold(t, 0, 0.2, 0.3, 0.5)});
      tail(p, {.up = 3 - 9 * hold(t, 0.1, 0.3, 0.44, 0.6) + 9 * hit});
      p.blink(blinks(t, 0.56));
    }, {.tempo = false, .into = "Idle", .marks = {{"touch", 0.5}}})},
    {"Dart", clip("Dart about", "air", 4, true, [](APose& p, double t, double u, const A& a) {
      // it is here; it is there; nobody saw it go
      constexpr V3 at[]{{0, 0, 0}, {0.85, 0.35, 0.6}, {-0.75, -0.05, 0.25}, {0.1, 0.55, -0.6}, {0, 0, 0}};
      const double v = u * 4;
      const int i = static_cast<int>(min(3, floor(v)));
      const V3 &from = at[i], &to = at[i + 1];
      const double f = v - i, e = smoothstep(0.62, 0.95, f), go = sin(PI * clamp((f - 0.62) / 0.33, 0, 1)), dx = to[0] - from[0], dz = to[2] - from[2], wait = hold(f, 0.1, 0.14, 0.5, 0.56);
      beat(p, t, {.roll = 16 * go * sign(dz) - 6});
      p.x += lerp(from[0], to[0], e) + 0.03 * wave(u * 6);
      p.y += 1.05 + lerp(from[1], to[1], e) + 0.04 * wave(u * 5);
      p.z += lerp(from[2], to[2], e);
      aloft(p, a, 1, {.up = -16 * dz * go, .bank = 20 * dx * go});
      basket(p, 1);
      p.left += 16 * dx * go;
      tail(p, {.up = 3 - 10 * go, .left = -14 * dx * go});
      // (it looks where it goes before it goes there)
      gaze(p, {.left = 34 * sign(dx) * wait * (1 - go), .tilt = 14 * sign(dx) * wait});
      p.blink(blinks(t, 0.52, 1.52, 2.52, 3.52));
    }, {.tempo = false})},
    {"HoverTurn", clip("Turn on the spot in the air", "air", 4, true, [](APose& p, double t, double u, const A& a) {
      // round in four quarters, each one gone through and stopped like the hand of a clock
      const double v = u * 4, i = floor(v), f = v - i, e = smoothstep(0.5, 0.86, f), go = sin(PI * clamp((f - 0.5) / 0.36, 0, 1));
      beat(p, t, {.roll = -9});
      p.left += 90 * (i + e);
      p.y += 0.95 + 0.07 * wave(u * 4) + 0.1 * go;
      aloft(p, a, 1, {.up = 5, .bank = -13 * go});
      basket(p, 1);
      tail(p, {.up = 3, .left = -26 * go + 8 * hold(f, 0.84, 0.92, 0.94, 1) * (1 - go)});
      gaze(p, {.up = 4, .left = 44 * hold(f, 0.26, 0.34, 0.5, 0.84)});
      p.blink(blinks(t, 0.3, 1.3, 2.3, 3.3));
    }, {.tempo = false})},
    {"Snatch", clip("Snatch a midge", "fight", 2.8, false, [](APose& p, double t, double, const A& a) {
      // it hangs and marks it; legs thrown out like a basket; home, and it is eaten on the wing
      const double m = hold(t, 0.45, 0.8, 0.86, 0.98), g = hold(t, 0.84, 1.04, 1.12, 1.5), eat = hold(t, 1.3, 1.5, 2.3, 2.7);
      beat(p, t, {.roll = 14 * g - 10 * m});
      if (p.skel.has("Midge")) { show(p, "Midge", lerp(GROW, 1, ramp(t, 1.06, 1.12))); p.turn("Midge", 4 * wave(t * 2.1), 6 * wave(t * 1.3 + 0.2), 14 * wave(t * 3)); }
      p.y += 0.9 + 0.05 * wave(t) + 0.34 * g - 0.06 * m;
      p.z += -0.24 * m + 0.85 * g;
      aloft(p, a, 1, {.up = -8 * m + 20 * g});
      basket(p, 1, hold(t, 0.8, 0.92, 1.0, 1.1));
      tail(p, {.up = 3 + 8 * m - 13 * g, .curl = -12 * eat});
      p.head({.up = 9 * m + 5 * g - 13 * eat + 4 * eat * wave(t * 4)});
      jaws(p, eat * (0.45 + 0.45 * wave(t * 6)));
      p.blink(max(blinks(t, 0.4), 0.7 * hold(t, 1.4, 1.55, 2.2, 2.45)));
    }, {.tempo = false, .marks = {{"bite", 1.06}}})},
    {"DipTail", clip("Dip its tail", "air", 3, true, [](APose& p, double t, double u, const A& a) {
      // egg after egg, each on a pond of its own
      const double v = mod(u * 2, 1), d = hold(v, 0.24, 0.46, 0.5, 0.72), lift = hold(v, 0.68, 0.82, 0.86, 1);
      beat(p, t, {.roll = -10});
      p.y += 0.98 - 0.42 * d + 0.12 * lift;
      p.z += 0.1 * wave(u);
      aloft(p, a, 1, {.up = 6 + 16 * d});
      basket(p, 1);
      tail(p, {.up = 4 - 10 * d, .curl = -44 * d + 18 * lift});
      gaze(p, {.up = -14 * d + 6, .left = 18 * hold(v, 0.02, 0.1, 0.18, 0.24) * (u < 0.5 ? 1 : -1)});
      p.blink(0.45 * d);
    }, {.tempo = false})},
    {"Perch", clip("On the tip of a reed", "stand", 4, true, [](APose& p, double t, double u, const A& a) {
      // the reed nods, and it nods with it; its wings go forward a notch at a time
      const double sway = wave(u), n = 0.5 * hold(t, 0.9, 0.98, 3.3, 3.5) + 0.5 * hold(t, 1.4, 1.48, 3.3, 3.5);
      p.y += 1.15 + 0.03 * wave(u * 2);
      p.up += 26 + 3 * wave(u + 0.1);
      p.x += 0.16 * sway;
      p.roll -= 5 * wave(u + 0.04);
      rest(p, 0.3 + 0.7 * n, 0.04 * wave(u * 3));
      const double y = p.skel.at[0].y;
      for (const Side& e : {Side{'L', 0}, Side{'R', 0.012}}) {
        bring(p, leg(e.s, 1), 1, {0.004, y - 0.055 - e.d, 0.15});
        bring(p, leg(e.s, 2), 1, {0.004, y - 0.125 - e.d, 0.115});
        bring(p, leg(e.s, 3), 1, {0.004, y - 0.2 - e.d, 0.085});
      }
      tail(p, {.up = 8 + 5 * n, .left = 4 * wave(u + 0.2)});
      gaze(p, {.up = -10, .left = 34 * hold(t, 0.4, 0.5, 1.2, 1.3) - 34 * hold(t, 2.2, 2.3, 3.0, 3.1), .tilt = 24 * hold(t, 0.6, 0.7, 1.1, 1.2) - 24 * hold(t, 2.5, 2.6, 2.9, 3)});
      p.blink(blinks(t, 0.44, 2.24, 3.4));
      plant(p, a, "Reed", GROW);
    })},
    {"Handstand", clip("Stand on its hands in the sun", "tricks", 5, true, [](APose& p, double t, double u) {
      // on a hot noon it points its tail at the sun, to be as little in it as can be
      const double w = wave(u), w2 = wave(u * 2 + 0.1);
      p.up -= 15 + 1.5 * w2;
      p.y += 0.1 + 0.02 * w2;
      p.x += 0.05 * w;
      fan(p, shuts(p) ? Fan{.open = 0.12} : Fan{.open = 0, .fore = -0.42, .hind = -0.32, .back = -24});
      tail(p, {.up = 24 + 2 * w2, .left = 7 * w, .curl = 64 + 5 * w2});
      p.head({.up = 24, .left = 18 * hold(t, 1.2, 1.35, 2.2, 2.35) - 14 * hold(t, 3.2, 3.35, 4.2, 4.35), .tilt = 10 * w});
      feel(p, {.up = 8, .wave = 4, .at = u * 3});
      p.blink(max(0.35, blinks(t, 1.3, 3.3, 4.6)));
    })},
  };
  return all;
}
/** On its back: its wings swept back out of the way while it goes over, and flat on the ground under it then. */
const Named<Saying>& DOWN() {
  static const Named<Saying> all{
    {"Die", [](APose& p, double t) {
      const double k = hold(t, 0.1, 0.35, 0.9, 1.35);
      fan(p, {.open = 0, .fore = -0.1 - 0.07 * ramp(t, 0.3, 1.2) + 0.3 * k, .hind = -0.09 * ramp(t, 0.3, 1.2) + 0.2 * k, .back = shuts(p) ? 0 : 66 * k + 12 * ramp(t, 0.9, 1.35)});
      p.y += 0.12 * hold(t, 0.3, 0.6, 0.7, 1.05);
    }},
    {"Dead", [](APose& p) { fan(p, {.open = 0, .fore = -0.17, .hind = -0.09, .back = shuts(p) ? 0.0 : 12.0}); }},
    {"Sleep", [](APose& p, double, double u) { rest(p, 1.4, 0.02 * wave(u)); }},
    {"FallAsleep", [](APose& p, double t) { rest(p, 0.6 + 0.8 * ramp(t, 0.6, 2)); }},
    // (its hind body is long: bent up, or it would lift the rest of it off its feet)
    {"SitDown", [](APose& p, double t) { const double k = ramp(t, 0.05, 0.6); rest(p); tail(p, {.up = 9 * k, .curl = 20 * k}); }},
    {"Sit", [](APose& p, double, double u) { rest(p, 0, 0.02 * wave(u)); tail(p, {.up = 9, .curl = 20}); }},
    {"StandUp", [](APose& p, double t) { const double k = 1 - ramp(t, 0.1, 0.7); rest(p); tail(p, {.up = 9 * k, .curl = 20 * k}); }},
    {"Lie", [](APose& p, double, double u) { rest(p, 0.6, 0.03 * wave(u)); }},
    {"LieDown", [](APose& p, double t) { rest(p, 0.6 * ramp(t, 0.2, 0.9)); }},
    {"GetUp", [](APose& p, double t) { rest(p, 0.6 * (1 - ramp(t, 0.2, 0.9))); }},
    {"Scared", [](APose& p, double, double u) { rest(p, 1.1, 0.05 * wave(u * 14)); }},
    // (its first legs are short)
    {"Stretch", [](APose& p, double t) { const double k = hold(t, 0.1, 0.8, 1.25, 1.8); rest(p, 0.9 * k); p.shift("F", {.ahead = -0.34 * k}); }},
    {"Happy", [](APose& p, double, double u) { fan(p, {.open = 0.5, .fore = 0.35 + 0.4 * wave(u * 4), .hind = 0.2 + 0.4 * wave(u * 4 + 0.35), .back = -6}); }},
    {"Run", [](APose& p, double t) { fan(p, {.open = 0.35, .fore = 0.25 + 0.14 * wave(t * 9), .hind = 0.2 + 0.14 * wave(t * 9 + 0.35), .back = 10}); }},
    {"Jump", [](APose& p, double t) { const double k = hold(t, 0.25, 0.4, 0.8, 1.05); fan(p, {.open = k, .fore = k * (0.3 + 0.7 * wave(t * 6)) - 0.1 * (1 - k), .hind = k * (0.3 + 0.7 * wave(t * 6 + 0.35)), .back = -7 * (1 - k)}); }},
    {"Attack", [](APose& p, double t) { const double k = hold(t, 0.05, 0.25, 0.7, 1); fan(p, {.open = k, .fore = 0.8 * k - 0.1, .hind = 0.5 * k - 0.06, .back = -7 - 10 * k}); }},
    {"Hurt", [](APose& p, double t) { rest(p, 0.8 * hold(t, 0, 0.06, 0.2, 0.6)); }},
    {"ShakeOff", [](APose& p, double t) { rest(p, 0, 0.22 * hold(t, 0.1, 0.3, 0.9, 1.2) * wave(t * 9)); }},
  };
  return all;
}
/** The plan's clips, with its wings held as it holds them. */
OwnClips held() {
  return over([](APose& p, double t, double u, const A& a, const Str& name) {
    if (const Saying* d = DOWN().find(name)) (*d)(p, t, u, a, name);
    else rest(p, 0, 0.02 * wave(u));
  });
}

// ---- the drawing on it -------------------------------------------------------------------------------------------------------------------------
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const RGB &dark = c["dark"], &light = c["light"], &ring = c["ring"], &sheen = c["sheen"];
  if (const auto w = wingTint(p.on)) {
    const RGB* own = c.find(w->name);
    p.set(own ? *own : c["band"]).tone(w->tone);
    if (w->name == "band") p.mix(c["bandlight"], 0.5 * edge(cloud(p.x, p.y, p.z, 0.1, t.seed), 0.45, 0.2));
    return;
  }
  const LegPart* l = legOf(p);
  const Plan& m = plan(t);
  const List<YZ>& line = m.line;
  const double n = noise(p.x, p.y, p.z, 0.04, t.seed);
  const Str& pat = t.pattern;
  if (l && p.on.empty()) p.set(c["legs"]).mix(dark, 0.35 * joints(p, 0.05)).mix(c["leglight"], l->piece == "femur" ? 0.8 * (1 - edge(p.s, 0.55, 0.1)) : 0);
  else if (p.part == "belly") {
    const double v = clamp((line[0][1] - p.z) / (line[0][1] - line[RINGS][1]), 0, 0.999), g = v * RINGS;
    const int i = static_cast<int>(floor(g));
    const double f = g - i, top = p.ny, side = abs(p.nx), seam = 1 - edge(min(f, 1 - f), 0.05, 0.03);
    p.set(c["belly"]).mix(light, 0.35 * edge(-top, 0.3, 0.3));
    if (pat == "line") p.mix(dark, 0.95 * edge(top, 0.93 - 0.22 * f * f - 0.32 * edge(f, 0.8, 0.05), 0.05)).mix(dark, 0.9 * (1 - edge(f, 0.06, 0.03)) * edge(top, 0.1, 0.1)).mix(dark, 0.9 * (1 - edge(abs(f - 0.45), 0.035, 0.02)) * edge(top, 0.55, 0.06) * (i > 0 ? 1 : 0));
    else if (pat == "rings") p.set(dark).mix(ring, edge(f, 0.24, 0.04) * (1 - edge(f, i % 2 ? 0.46 : 0.6, 0.04)) * (1 - 0.95 * (1 - edge(abs(p.nx), 0.09, 0.03)) * edge(top, 0, 0.1))).mix(ring, 0.9 * edge(f, 0.88, 0.03));
    else if (pat == "spots") p.set(dark).mix(ring, i < 6 ? (1 - edge(abs(p.nx), 0.2 - 0.17 * f, 0.04)) * edge(top, 0, 0.1) * (1 - edge(f, 0.8, 0.05)) : 0).mix(ring, edge(-top, i > 4 ? -0.62 : 0.2, 0.08) * edge(f, 0.12, 0.04) * (1 - edge(f, 0.86, 0.04)));
    else if (pat == "bloom") p.mix(dark, 0.9 * edge(v, 0.76, 0.06)).mix(dark, 0.85 * (1 - edge(v, 0.07, 0.03))).mix(ring, i > 0 && i < 7 ? 1 - edge(hypot((f - 0.45) * 1.1, (side - 0.95) * 1.5), 0.3, 0.05) : 0).mix(dark, 0.4 * seam);
    else if (pat == "banded") p.mix(dark, 0.92 * edge(f, i > 4 ? 0.12 : 0.74 - 0.1 * i * (top > 0 ? 1 : 0.4), 0.05) * (i > 5 && i < 7 ? 0 : 1)).mix(dark, i == 6 ? 0.92 * edge(f, 0.86, 0.04) : 0).mix(dark, i == 5 ? 0.8 : 0);
    else if (pat == "metal") p.mix(sheen, 0.8 * edge(top + 0.35 * (n - 0.5), 0.35, 0.35)).mix(dark, 0.55 * seam);
    else p.mix(dark, 0.6 * seam * edge(top, -0.2, 0.2)).mix(dark, i > 5 ? 0.9 * (1 - edge(abs(p.nx), 0.24, 0.05)) * edge(top, 0, 0.1) : 0).mix(light, 0.45 * (1 - edge(abs(side - 0.86), 0.09, 0.04)));
  } else if (p.part == "head" || p.part == "face") p.set(p.part == "face" ? c["face"] : c["head"]).mix(dark, p.part == "face" ? 0.5 * edge(p.ny, 0.72, 0.08) : 0);
  else if (p.part == "jaw") p.set(c["face"]).mix(dark, 0.8 * edge(p.s, 0.5, 0.2));
  else {
    // the forebody: stripes that lean back with it, and two up its front
    const double q = p.z - (p.y - m.y) * 0.62, ax = abs(p.x), on = edge(abs(p.nx), 0.3, 0.12);
    const auto S = [&](double at, double wide) { return (1 - edge(abs(q - at), wide, 0.006)) * on; };
    p.set(c["chest"]);
    if (pat == "metal") p.mix(sheen, 0.8 * edge(p.ny + 0.3 * (n - 0.5), 0.35, 0.3)).mix(dark, 0.6 * S(-0.005, 0.004));
    else p.mix(c["side"], S(0.03, 0.013)).mix(c["side"], S(-0.045, 0.016)).mix(dark, 0.85 * max(S(0.05, 0.005), S(0.01, 0.005), S(-0.024, 0.004))).mix(c["side"], 0.9 * (1 - edge(abs(ax - 0.026), 0.008, 0.004)) * edge(p.nz * 0.7 + p.ny * 0.6, 0.45, 0.1) * edge(p.z, 0.055, 0.01)).mix(light, 0.3 * edge(-p.ny, 0.4, 0.3));
  }
  // (what shuts over an eye is of the eye's own colour: from above there is nothing else of it to see)
  if (p.on == "lid") p.set(c["sclera"]).mix(c["head"], 0.15).tone(0.98);
  if (p.on.empty()) p.on = "skin";
  p.tone(0.95 + 0.1 * n);
  if (p.on == "skin") p.mix({1, 1, 1}, (pat == "metal" ? 0.8 : 0.5) * gloss(p, l ? 11 : 12, {0.42, 0.82, 0.38}, 0.3));
}

// ---- parts -------------------------------------------------------------------------------------------------------------------------------------
/** A lathe's profile, `r` times as big. */
List<V2> times(const List<V2>& prof, double r) { return mapped(prof, [&](const V2& q) { return V2{q[0] * r, q[1] * r}; }); }

void saddle(Kit& k) {
  const Frame F = frame(k, "saddle", clamp(k.need("saddle").r, 0.045, 0.085) * 0.92, {.up = 0.03});
  const auto P = F.P;
  const auto d = F.d;
  const Skin& s = F.s;
  const double r = F.r;
  const Mat4 M = basis(d(1, 0, 0), d(0, 1, 0), d(0, 0, 1), P(0, 0, 0));
  const auto sheet = [&](std::string_view ch, double w, double l, double drape, double dip, double thick, double up) {
    ball(k.sink(ch), M.clone().multiply(Mat4().makeTranslation(0, up * r, 0)).multiply(Mat4().makeScale(w * r, r, l * r)), s, {.rows = 16, .cols = 30, .warp = [=](Vec3& q) { q.y = q.y * thick - drape * q.x * q.x + dip * q.z * q.z * (q.z < 0 ? 1.35 : 1); }});
  };
  const auto rim = [&](double w, double l, double drape, double dip, double up, int n = 40) { return hoop(n, [&](double g) { const double x = sin(g), z = cos(g); return P(x * w, up - drape * x * x + dip * z * z * (z < 0 ? 1.35 : 1), z * l); }); };
  sheet("cloth", 1.12, 1.16, 0.82, 0.03, 0.05, 0.04);
  k.cord("hem", rim(1.12, 1.16, 0.82, 0.03, 0.04), r * 0.055, s, {.closed = true, .cols = 6, .caps = false});
  sheet("leather", 0.74, 0.92, 0.42, 0.34, 0.13, 0.14);
  k.cord("dark", rim(0.75, 0.93, 0.42, 0.34, 0.14), r * 0.05, s, {.closed = true, .cols = 6, .caps = false});
  k.cord("stitch", rim(0.6, 0.76, 0.42, 0.34, 0.255, 34), r * 0.016, s, {.closed = true, .cols = 4, .caps = false});
  // the horn in front, flaps, stirrups
  k.cord("dark", {P(0, 0.4, 0.8), P(0, 0.62, 0.9), P(0, 0.74, 1.0)}, r * 0.09, s, {.cols = 8});
  k.bead("leather", P(0, 0.8, 1.03), {r * 0.17, r * 0.08, r * 0.17}, s, {.rows = 6, .cols = 12});
  for (const int g : {1, -1}) {
    const double z = 0.24;
    k.cord("dark", {P(0.55 * g, 0.13, z), P(1.02 * g, -0.36, z), P(1.24 * g, -0.9, z), P(1.28 * g, -1.28, z)}, Girth(r * 0.025, r * 0.085), s, {.cols = 6, .up = d(g, 0.4, 0)});
    const auto c = [&](double x, double y) { return P(1.28 * g, -1.52 + y, z + x); };
    k.cord("metal", {c(0, 0.26), c(0.17, 0.08), c(0.21, -0.16), c(-0.21, -0.16), c(-0.17, 0.08)}, r * 0.036, s, {.closed = true, .cols = 6, .caps = false});
    k.cord("metal", {c(-0.2, -0.16), c(0.2, -0.16)}, Girth(r * 0.03, r * 0.075), s, {.cols = 6, .up = d(0, 1, 0)});
    k.bead("metal", P(0.86 * g, -0.16, z), r * 0.05, s, {.rows = 5, .cols = 8});
  }
  const Anchor& g = k.need("girth");
  const List<RingPoint> ring = k.strap("dark", g.at, g.ahead, {.wide = r * 0.24, .thick = r * 0.06, .round = true, .skin = k.trunkAt});
  clasp(k, "metal", ring[static_cast<int>(round(ring.size() * 0.27))], r * 0.28, Vec3(0, -1, 0), k.on(g.bone));
}
void lantern(Kit& k) {
  const Anchor &g = k.need("girth"), &h = k.need("hat"), &e = k.need("mouth");
  const Skin s = k.on(g.bone);
  const double r = clamp(g.r, 0.05, 0.085);
  const List<RingPoint> ring = k.strap("strap", g.at, g.ahead, {.wide = r * 0.3, .thick = r * 0.08, .round = true, .skin = k.trunkAt});
  const int n = static_cast<int>(ring.size());
  const Vec3 c0 = ring[static_cast<int>(round(n * 0.86))].p;
  // a socket at its shoulder, and the cane over its head
  const Vec3 tip(c0.x * 0.4, h.at.y + r * 1.75, e.at.z + r * 1.6);
  const Curve c(List<Vec3>{c0.clone().add(Vec3(0, -r * 0.1, -r * 0.25)), c0.clone().lerp(tip, 0.3).add(Vec3(-r * 0.35, r * 0.75, 0)), c0.clone().lerp(tip, 0.66).add(Vec3(-r * 0.1, r * 0.85, 0)), tip});
  sweep(k.sink("cane"), filled(25, [&](int i) { return c(double(i) / 24); }), [&](double f) { return Girth(r * lerp(0.085, 0.04, f) * (1 + 0.28 * pow(max(0, cos(f * TAU * 5)), 14))); }, s, {.cols = 7, .caps = true});
  k.cord("strap", {c(0.0), c(0.1)}, r * 0.14, s, {.cols = 9});
  for (const double f : {0.015, 0.085}) k.cord("brass", hoop(12, [&](double q) {
    const Vec3 t = c(f + 0.03).sub(c(max(0, f - 0.01))).normalize(), x = Vec3(0, 1, 0).cross(t).normalize(), y = Vec3().crossVectors(t, x);
    return c(f).addScaledVector(x, cos(q) * r * 0.15).addScaledVector(y, sin(q) * r * 0.15);
  }), r * 0.026, s, {.closed = true, .cols = 5, .caps = false});
  clasp(k, "brass", ring[static_cast<int>(round(n * 0.16))], r * 0.3, Vec3(0, -1, 0), s);
  // the lantern: ribs round a glow, a cap and a foot, a tassel
  const Vec3 o = tip.clone().add(Vec3(0, -r * 1.15, 0));
  const double R = r * 0.62;
  const auto P = [&](double x, double y, double z) { return o.clone().add(Vec3(x * R, y * R, z * R)); };
  const auto W = [](double y) { return sqrt(max(0, 1 - pow(y * 0.86, 2))) * (1 + 0.035 * cos(y * 5 * TAU)); };
  const Mat4 m = Mat4().setPosition(o);
  k.cord("line", {tip.clone().add(Vec3(0, r * 0.03, -r * 0.05)), tip.clone().add(Vec3(0, -r * 0.2, 0.0)), P(0, 1.18, 0)}, r * 0.024, s, {.cols = 5});
  lathe(k.sink("paper"), filled(25, [&](int i) { const double y = lerp(-0.86, 0.86, double(i) / 24); return V2{W(y) * R * 0.98, y * R}; }), m, s, {.cols = 20});
  for (const double y : {-0.6, -0.4, -0.2, 0.0, 0.2, 0.4, 0.6}) k.cord("rib", hoop(20, [&](double q) { return P(sin(q) * W(y) * 1.0, y, cos(q) * W(y)); }), R * 0.028, s, {.closed = true, .cols = 4, .caps = false});
  for (const int g2 : {1, -1}) lathe(k.sink("cap"), times({{0, 1.02}, {0.42, 1.0}, {0.5, 0.92}, {0.55, 0.78}, {0.5, 0.72}}, R), g2 > 0 ? m : m.clone().multiply(Mat4().makeRotationX(PI)), s, {.cols = 16});
  k.cord("brass", hoop(10, [&](double q) { return P(0.09 * cos(q), 1.1 + 0.09 * sin(q), 0); }), R * 0.03, s, {.closed = true, .cols = 5, .caps = false});
  k.bead("silk", P(0, -1.12, 0), R * 0.13, s, {.rows = 6, .cols = 8});
  for (int i = 0; i < 8; i++) { const double q = (double(i) / 8) * TAU; k.cord("silk", {P(0.05 * cos(q), -1.18, 0.05 * sin(q)), P(0.12 * cos(q), -1.45, 0.12 * sin(q)), P(0.13 * cos(q), -1.72, 0.13 * sin(q))}, R * 0.034, s, {.cols = 4}); }
}
void banner(Kit& k) {
  const List<Str>& back = k.skel.roles.back;
  const int n = static_cast<int>(back.size());
  const Anchor& e = k.need("rear");
  const Str& bone = back[std::max(0, n - (n > 5 ? 2 : 1))];
  const Vec3 j(k.j(bone)), way = e.at.clone().sub(j).normalize(), c = j.clone().lerp(e.at, 0.35);
  double r = 0;
  for (const RingPoint& q : k.ring(c, way, 14)) r += q.p.distanceTo(c);
  r /= 14;
  const Skin s = k.on(bone);
  const double w = clamp(r, 0.018, 0.05);
  const Vec3 top = k.strap("knot", c, way, {.wide = w * 0.7, .thick = w * 0.16, .round = true, .skin = [&](const Vec3&) { return s; }})[0].p;
  const Vec3 D = Vec3(0, 0.34, -1).normalize(), U = Vec3(0, 1, 0.34).normalize(), X(1, 0, 0), o = top.clone().addScaledVector(D, 0.1).addScaledVector(U, 0.03);
  const double L = 0.4, H = 0.075;
  // `f` along it, `v` -1 to 1 up it, in the wind
  const auto q = [&](double f, double v, double off = 0) { return o.clone().addScaledVector(D, f * L).addScaledVector(U, v * H * (1 - 0.1 * f) + 0.012 * sin(f * 7)).addScaledVector(X, 0.03 * f * sin(f * 11 + v * 0.35) + off); };
  k.cord("pole", {q(0, -1.16), q(0, 0), q(0, 1.16)}, 0.0062, s, {.cols = 7});
  for (const int g : {1, -1}) {
    k.bead("pole", q(0, 1.18 * g), 0.0105, s, {.rows = 6, .cols = 9});
    k.cord("cord", {top.clone().addScaledVector(U, 0.004), top.clone().lerp(q(0, 0.92 * g), 0.5).add(Vec3(0, -0.006, 0)), q(0, 0.92 * g)}, 0.0034, s, {.cols = 5});
  }
  constexpr int N = 9;
  for (int i = 0; i < N; i++) {
    const double a = double(i) / (N + 1), b = double(i + 1) / (N + 1);
    sweep(k.sink(i % 2 ? "stripe" : "cloth"), filled(6, [&](int h) { return q(lerp(a, b, double(h) / 5), 0); }), [&](double f) { return Girth(0.0026, H * (1 - 0.1 * lerp(a, b, f))); }, s, {.cols = 6, .caps = true, .up = X});
  }
  // a swallow's tail at its end, and a hem above and below
  for (const int g : {1, -1}) k.spike("blue", {q(double(N) / (N + 1) - 0.01, 0.5 * g), q(1, 0.56 * g), q(1.16, 0.8 * g)}, 0.52 * H, s, {.tip = 0.1, .cols = 8, .flat = 0.09, .up = X, .steps = 8});
  for (const int g : {1, -1}) k.cord("blue", filled(16, [&](int i) { return q((double(i) / 15) * (double(N) / (N + 1)), g); }), 0.0052, s, {.cols = 5});
  for (int i = 0; i < N; i += 2) for (const int g : {1, -1}) k.bead("blue", q((i + 0.5) / (N + 1), 0, 0.0025 * g), {0.0022, 0.02, 0.0125}, s, {.rows = 6, .cols = 10, .turn = {-19, 0, 0}});
}
void propeller(Kit& k) {
  const Frame F = frame(k, "hat", clamp(k.need("hat").r, 0.05, 0.095) * 0.92, {.up = -0.2, .ahead = -0.08, .tilt = -6});
  const auto P = F.P;
  const auto d = F.d;
  const Skin& s = F.s;
  const double r = F.r;
  constexpr int n = 6;
  // six felt segments, a seam between each two and a button on top
  const auto dome = [&](double a, double q, double off = 0) { return P(sin(a) * sin(q) * (0.98 + off), 0.1 + (0.86 + off) * cos(q), cos(a) * sin(q) * (0.98 + off)); };
  constexpr const char* felt[]{"red", "yellow", "blue"};
  for (int i = 0; i < n; i++) {
    const double mid = ((i + 0.5) / n) * TAU, a = (double(i) / n) * TAU;
    sweep(k.sink(felt[i % 3]), filled(9, [&](int j) { return dome(mid, lerp(0.02, 1.58, double(j) / 8), -0.035); }), [&](double f) { return Girth(r * 0.05, r * 0.99 * sin(max(0.05, lerp(0.02, 1.58, f))) * sin(PI / n) * 1.04); }, s, {.cols = 8, .caps = true, .up = d(sin(mid), 0.4, cos(mid))});
    k.cord("band", filled(8, [&](int j) { return dome(a, lerp(0.05, 1.56, double(j) / 7), 0.0); }), r * 0.022, s, {.cols = 4});
  }
  lathe(k.sink("band"), times({{0.88, 0.16}, {0.99, 0.17}, {1.02, 0.07}, {0.99, -0.04}, {0.88, -0.05}}, r), F.m, s, {.cols = 26});
  k.bead("band", P(0, 0.97, 0), {r * 0.13, r * 0.06, r * 0.13}, s, {.rows = 6, .cols = 10});
  k.cord("stick", {P(0, 0.95, 0), P(0, 1.36, 0)}, r * 0.035, s, {.cols = 6});
  // two blades with a twist in them
  for (const int g : {1, -1}) {
    const auto q = [&](double u) { return P(cos(0.5) * u * g, 1.33, sin(0.5) * u * g); };
    const Vec3 up = d(-0.42 * sin(0.5) * g, 1, 0.42 * cos(0.5) * g);
    sweep(k.sink("blade"), {q(0.03), q(0.25), q(0.5), q(0.72)}, [&](double f) { return Girth(r * 0.022, r * lerp(0.06, 0.17, sin(PI * 0.55 * f))); }, s, {.cols = 8, .caps = true, .up = up});
    sweep(k.sink("tipc"), {q(0.7), q(0.84), q(0.96), q(1.0)}, [&](double f) { return Girth(r * 0.023, r * 0.17 * sqrt(max(0.02, 1 - f * f))); }, s, {.cols = 8, .caps = true, .up = up});
  }
  k.bead("tipc", P(0, 1.37, 0), {r * 0.075, r * 0.085, r * 0.075}, s, {.rows = 6, .cols = 9});
}
void bells(Kit& k) {
  for (int i = 0; i < static_cast<int>(crawlerOf(k.skel).joints.legs.size()); i++) k.sides([&](int sg, const Str& side) {
    const Str no = std::to_string(i + 1);
    const auto g = [&](const Vec3& v) { return Vec3(v.x * sg, v.y, v.z); };
    const LegWide w = legWide(k, i, 1, 0.84);
    const Vec3 a(k.j("LeftTibia" + no)), z = Vec3(k.j("LeftFoot" + no)).sub(a).normalize(), x = Vec3(0, 0, 1).cross(z).normalize(), y = Vec3().crossVectors(z, x);
    const double R = w.r + 0.0075;
    const Skin s = k.on(side + "Tibia" + no);
    const auto at = [&](double q, double u, double o = 0) { return w.at.clone().addScaledVector(x, cos(q) * (R + o)).addScaledVector(y, sin(q) * (R + o)).addScaledVector(z, u); };
    k.cord("band", hoop(14, [&](double q) { return g(at(q, 0)); }), Girth(0.0034, 0.0105), s, {.closed = true, .cols = 6, .caps = false, .up = g(z)});
    for (const double u : {0.0115, -0.0115}) k.cord("band", hoop(14, [&](double q) { return g(at(q, u, 0.001)); }), 0.0032, s, {.closed = true, .cols = 5, .caps = false});
    for (int j = 0; j < 5; j++) {
      const double q = (double(j) / 5) * TAU + 0.3, r = 0.0098;
      const Vec3 o = at(q, 0.004, 0.0105), out = at(q, 0.004, 0.03).sub(o).normalize();
      k.bead("bell", g(o), r, s, {.rows = 7, .cols = 10});
      k.cord("slot", {g(o.clone().addScaledVector(out, r * 0.86).addScaledVector(z, -r * 0.5)), g(o.clone().addScaledVector(out, r * 0.98)), g(o.clone().addScaledVector(out, r * 0.86).addScaledVector(z, r * 0.5))}, r * 0.13, s, {.cols = 4});
    }
  });
}
List<WearDef> wardrobe() {
  return {
    {.id = "dragonfly-saddle", .label = "Saddle", .about = "Hand sewn, with stirrups for somebody two inches high. Nobody has asked who.", .slot = "back",
     .channels = {{"leather", {"leather", "#9a552c"}}, {"dark", {"leather", "#6a3820"}}, {"cloth", {"cloth", "#b8343c"}}, {"hem", {"cloth", "#f0cf72"}}, {"metal", {"metal", "#c8cdd2"}}, {"stitch", {"cloth", "#f3dfb2"}}}, .build = saddle},
    {.id = "dragonfly-lantern", .label = "Lantern on a rod", .about = "Paper and candlelight on a bent cane, always just ahead of it. It has never caught it up.", .slot = "body",
     .channels = {{"strap", {"leather", "#6d4327"}}, {"cane", {"straw", "#c79a52"}}, {"line", {"cloth", "#4a3a34"}}, {"paper", {"glow", "#ffb84a"}}, {"rib", {"straw", "#c4482f"}}, {"cap", {"leather", "#3c2c30"}}, {"silk", {"cloth", "#d8413a"}}, {"brass", {"metal", "#d4a94a"}}},
     .for_ = {"dragonfly", "bee", "ant"}, .build = lantern},
    {.id = "dragonfly-banner", .label = "Banner", .about = "Towed behind it on two cords, the way small aeroplanes do on a beach. It says nothing. It says it very well.", .slot = "tail",
     .channels = {{"cloth", {"cloth", "#f6e8c4"}}, {"stripe", {"cloth", "#e4573d"}}, {"blue", {"cloth", "#3a8fb0"}}, {"pole", {"straw", "#a8773f"}}, {"cord", {"cloth", "#7a5a3c"}}, {"knot", {"leather", "#6a4128"}}},
     .for_ = {"dragonfly", "bee", "butterfly"}, .build = banner},
    {.id = "dragonfly-propeller", .label = "Cap with a propeller", .about = "It does not help. It does not have to.", .slot = "head",
     .channels = {{"red", {"felt", "#d8433a"}}, {"yellow", {"felt", "#f2c23e"}}, {"blue", {"felt", "#3a78b8"}}, {"band", {"knit", "#2f3f5c"}}, {"stick", {"metal", "#c4c9ce"}}, {"blade", {"plastic", "#f4efe2"}}, {"tipc", {"plastic", "#d8433a"}}},
     .for_ = {"dragonfly", "bee", "butterfly", "ant"}, .build = propeller},
    {.id = "dragonfly-bells", .label = "Bells on its legs", .about = "So that the midges have a chance. It thinks this is fair.", .slot = "feet",
     .channels = {{"band", {"cloth", "#7a3f94"}}, {"bell", {"metal", "#e2b84a"}}, {"slot", {"rubber", "#3a2a20"}}},
     .for_ = {"dragonfly", "bee", "butterfly", "ant"}, .build = bells},
  };
}

// ---- the four a species is made of: its bones, its body, its coat, and whatever else is on it ---------------------------------------------------
Skel skeleton(const Traits& t) {
  const CrawlerJoints J = onLegs(bones(t), body(t, "legs"));
  const double up = J.body[0];
  const bool shut = folded(t);
  Skel s = crawler(J, {.head = 1, .low = 0.86, .fidget = 0.8, .jaw = {0, 34, 0}, .wings = {{.open = shut ? V3{0, -88, -84} : V3{}, .beat = {42, 30}}, {.open = shut ? V3{0, -80, -84} : V3{}, .beat = {38, 30}}}, .rate = 7, .air = 0});
  s.bone("Reed", "Tow", {0, up, 0}).bone("Midge", "Tow", {0, up, 0.02});
  return s;
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const Plan& m = plan(t);
  const double h = m.h, r = m.stout, up = k.j("Body")[1] - m.y, w = sqrt(r);
  const bool apart = m.apart;
  const List<V2>& belly = m.belly;
  const Kit::Local H = k.local("Head", h), B = k.local("Body");
  const List<V3> L = mapped(m.line, [&](const YZ& p) { return V3{0, p[0] + up, p[1]}; });
  const auto o = [&](double x, double u, double z) { return H(x, u + 0.006 / h, z + 0.6); };
  f.cell = 0.0112;
  // a deep box that leans back, the wings on top of the back of it
  f.tube({.part = "chest", .bones = {"Body"}, .keys = {{B(0, -0.012, 0.118 * (0.75 + 0.25 * r)), {0.05 * r, 0.052 * r}}, {B(0, 0.002, 0.066), {0.066 * r, 0.079 * r}}, {B(0, 0.01, 0.0), {0.066 * r, 0.086 * r}}, {B(0, 0.008, -0.062), {0.057 * r, 0.071 * r}}, {B(0, 0.0, -0.115), {0.042 * w, 0.046 * w}}}, .k = 0.016, .e = 2.3, .cap = 0.75});
  for (const double z : {0.05, 0.008, -0.036}) for (const int g : {1, -1}) f.crease({{g * 0.05 * r, B(0, -0.06 * r, 0)[1], z - 0.034}, {g * 0.072 * r, B(0, 0, 0)[1], z}, {g * 0.055 * r, B(0, 0.06 * r, 0)[1], z + 0.034}}, 0.007, 0.008, "chest");
  f.crease({B(0, 0.075 * r, 0.075), B(0, 0.04 * r, 0.11), B(0, -0.01, 0.135 * w)}, 0.007, 0.007, "chest");
  f.tube({.part = "belly", .bones = filled(RINGS, [](int i) { return i ? "Abdomen" + std::to_string(i + 1) : Str("Abdomen"); }), .keys = mapped(L, [&](const V3& p, int i) { return TubeKey{p, {thick(k, belly[i][0]), thick(k, belly[i][1])}}; }), .k = 0.012, .cap = 0.7});
  grooves(k, "belly", filled(RINGS, [&](int i) { return Groove{.y = L[i][1], .z = L[i][2] - 0.002, .w = belly[i][0] * 1.08, .up = belly[i][1] * 1.06, .down = belly[i][1] * 1.06}; }), 0.008, 0.0062);
  if (t.options["belly"] == "flat") for (const int g : {1, -1}) f.crease(filled(7, [&](int i) { const V3& p = L[i + 1]; return Vec3(g * belly[i + 1][0] * 0.62, p[1] + belly[i + 1][1] * 0.8, p[2]); }), 0.008, 0.006, "belly");
  // the head: a cup that holds the eyes, and a face of plates under them
  f.tube({.part = "chest", .bones = {"Body", "Head"}, .keys = {{B(0, 0.0, 0.1 * w), h * 0.36}, {o(0, 0, -0.5), h * 0.32}}, .k = 0.012});
  f.ball({.part = "head", .bone = "Head", .at = o(0, 0.12, -0.16), .r = {h * (apart ? 0.92 : 0.8), h * (apart ? 0.46 : 0.66), h * 0.5}, .k = 0.012});
  f.ball({.part = "face", .bone = "Head", .at = o(0, 0.06, 0.56), .r = {h * 0.42, h * 0.36, h * 0.34}, .k = 0.012});
  f.ball({.part = "face", .bone = "Head", .at = o(0, -0.34, 0.42), .r = {h * 0.56, h * 0.36, h * 0.44}, .k = 0.014});
  f.ball({.part = "face", .bone = "Head", .at = o(0, -0.66, 0.18), .r = {h * 0.5, h * 0.24, h * 0.42}, .k = 0.014});
  f.crease({o(-0.52, -0.2, 0.62), o(0, -0.16, 0.98), o(0.52, -0.2, 0.62)}, 0.006, 0.0062, "face");
  f.crease({o(-0.5, -0.5, 0.56), o(0, -0.5, 0.92), o(0.5, -0.5, 0.56)}, 0.006, 0.0062, "face");
  f.both([&] { f.limb("jaw", 0.005, [&] { f.tube({.part = "jaw", .bones = {"LeftJaw"}, .keys = {{o(0.3, -0.6, 0.46), h * 0.15}, {o(0.05, -0.82, 0.72), thick(k, h * 0.07)}}, .k = 0.005}); }); });
  LegLook look = LEGS().insect.by(0.0142 * w);
  look.coxa = 1.5;
  legs(k, [&](int) { return look; });
}

/** The veins that run out from a wing's root, front to back: lines of [s, v]. */
const List<List<YZ>>& VEINS() {
  static const List<List<YZ>> all{
    {{0.9, 0.02}, {0.9, 0.45}, {0.88, 0.75}, {0.9, 0.98}},
    {{0.74, 0.03}, {0.76, 0.4}, {0.72, 0.7}, {0.62, 0.99}},
    {{0.6, 0.04}, {0.6, 0.34}, {0.52, 0.66}, {0.3, 0.98}},
    {{0.46, 0.05}, {0.44, 0.3}, {0.34, 0.56}, {0.02, 0.84}},
    {{0.34, 0.06}, {0.28, 0.24}, {0.18, 0.42}, {0.01, 0.58}},
    {{0.22, 0.06}, {0.14, 0.18}, {0.01, 0.32}},
  };
  return all;
}
/** The cross veins between them, `n` rows of them along the wing. */
List<List<YZ>> netOf(int rows) {
  const List<Curve> C = mapped(VEINS(), [](const List<YZ>& l) { return Curve(mapped(l, [](const YZ& p) { return Vec3(p[0], p[1], 0); })); });
  // where the `n`th of the long ones is, that far out (-1: the front edge)
  const auto at = [&](int n, double v) -> Opt<YZ> {
    if (n < 0) return YZ{1, v};
    const Curve& c = C[n];
    if (c(1).y < v || c(0).y > v) return std::nullopt;
    double lo = 0, hi = 1;
    for (int m = 0; m < 14; m++) { const double x = (lo + hi) / 2; (c(x).y < v ? lo : hi) = x; }
    return YZ{c(lo).x, v};
  };
  List<List<YZ>> net;
  for (int n = -1; n < 5; n++) for (int j = 1; j < rows; j++) {
    const double v = (j + (n % 2 ? 0.5 : 0)) / rows;
    const Opt<YZ> a = at(n, v), c = at(n + 1, v + 0.012);
    if (a && c) net.push_back({*a, *c});
    else if (a && v < 0.9 && n >= 1) net.push_back({*a, {max(0.01, (*a)[0] - 0.2), min(0.99, v + 0.05)}});
  }
  return net;
}

void parts(Kit& k) {
  const Traits& t = k.traits;
  const Plan& m = plan(t);
  const double h = m.h, eyeR = m.eyeR, stout = m.stout, hy = m.hy, hz = m.hz, up = k.j("Body")[1] - m.y, w = sqrt(stout), fur = k.b("fur");
  const bool apart = m.apart;
  const CrawlerJoints& J = crawlerOf(k.skel).joints;
  const Str kind = k.opt("wings");
  const V3 dir = apart ? V3{0.7, 0.14, 0.74} : V3{0.6, 0.12, 0.8}, E = J.eye;
  k.eye({.at = E, .r = eyeR / (1 + 0.1 * t.toon), .dir = dir, .iris = 0.72, .pupil = 0.42, .lid = -6, .rim = 0.12, .glint = 0.32});
  k.anchor("eye", {.bone = "Head", .at = E, .ahead = dir, .r = eyeR});
  // three small eyes more between the big ones, and two bristles that are its feelers
  const Vec3 top(0, hy + up + h * (apart ? 0.62 : 0.52), hz + h * (apart ? 0.2 : 0.6));
  const Skin s = k.on("Head");
  for (const V2& q : {V2{0, 0.1}, V2{0.16, -0.06}, V2{-0.16, -0.06}}) k.bead("bead", top.clone().add(Vec3(q[0] * h, -abs(q[0]) * h * 0.1, q[1] * h)), h * 0.095, s, {.rows = 6, .cols = 9});
  k.sides([&](int sg, const Str& side) {
    const List<Vec3> p = mapped(J.feelers, [&](const V3& q) { return Vec3(q[0] * sg, q[1], q[2]); });
    k.cord("feeler", {p[0], p[0].clone().lerp(p[1], 0.5), p[1]}, h * 0.045, k.on(side + "Feeler1"), {.cols = 6});
    k.cord("feeler", {p[1], p[1].clone().lerp(p[2], 0.5), p[2]}, h * 0.022, k.on(side + "Feeler2"), {.cols = 5});
  });
  // the wings: long veins from the root, a net of cross veins between them, a dark mark near the tip and a knot half way along the front
  const List<WingPlan> plans = wingPlans(t);
  for (int i = 0; i < static_cast<int>(plans.size()); i++) {
    WingPlan q = plans[i];
    q.root[1] += up;
    const WingForm f(q);
    const double z = k.b("wings");
    using insects::WingSpot;
    const auto pack = [z](double lo, double hi, double soft) -> WingMark { return [=](const WingSpot& g) { return (abs(g.v - (lo + hi) / 2 + soft * sin(g.s * 5)) - (hi - lo) / 2) * 0.5 * z; }; };
    const WingLayer mark{.on = "mark", .f = [z](const WingSpot& g) { return max(abs(g.v - 0.86) * 0.5 * z - 0.024 * z, g.fore - 0.0135 * z); }};
    List<WingLayer> layers;
    if (kind == "dark") layers = {{.on = "band", .f = pack(0.13, 1.3, 0.02)}};
    else if (kind == "banded") layers = {{.on = "band", .f = pack(-0.2, i ? 0.24 : 0.16, 0.02)}, {.on = "band", .f = pack(0.42, 0.6, 0.03)}, {.on = "band", .f = pack(0.88, 1.3, 0.02)}};
    else if (kind == "roots") layers = {{.on = "band", .f = [i](const WingSpot& g) { return max(g.v - (i ? 0.17 : 0.12) - 0.05 * sin(g.s * 9), 0.12 - g.s) * 0.4; }}, mark};
    else if (kind == "amber") layers = {{.on = "", .f = [z](const WingSpot& g) { return min((g.v - 0.24) * 0.5, g.fore - 0.03 * z, 0.4 - g.v * 0.4); }, .sink = "tinted"}, mark};
    else layers = {mark};
    List<List<YZ>> veins = VEINS();
    veins.push_back({{0.88, 0.49}, {1, 0.5}});
    f.draw(k, {.bone = i ? "Hind" : "Wing", .tip = i ? "HindTip" : "WingTip", .fold = 0.55, .glass = "glass", .layers = layers, .size = 0.024, .veins = veins, .vein = "vein", .r = {0.0019, 0.0022}, .edge = 0.0036, .net = netOf(static_cast<int>(round((folded(t) ? 17 : 21) * clamp(k.detail, 0.5, 1)))), .netWide = 0.0011});
  }
  // what it holds on with, at the end
  const Vec3 a(0, m.line[RINGS][0] + up, m.line[RINGS][1]);
  const Skin last = k.on("Abdomen" + std::to_string(RINGS));
  const double T = m.belly[RINGS][0];
  for (const int g : {1, -1}) k.spike("thorn", {a.clone().add(Vec3(T * 0.45 * g, T * 0.2, 0.01)), a.clone().add(Vec3(T * 0.75 * g, T * 0.3, -0.026)), a.clone().add(Vec3(T * 0.3 * g, T * 0.1, -0.056))}, T * 0.4, last, {.tip = 0.25, .cols = 7, .flat = 0.6, .steps = 6});
  k.spike("thorn", {a.clone().add(Vec3(0, -T * 0.3, 0.01)), a.clone().add(Vec3(0, -T * 0.5, -0.03))}, T * 0.4, last, {.tip = 0.3, .cols = 7, .steps = 4});
  if (fur > 0.05) bristles(k, [&](const ShagAt& p) {
    const auto has = [&](std::string_view piece) { return p.part.find(piece) != p.part.npos; };
    return p.part == "chest" ? 0.75 * min(1, fur) : has("tibia") ? 0.95 * min(1, fur * 1.6) : has("femur") ? 0.5 * min(1, fur) : 0;
  }, {.len = 0.022 * sqrt(0.4 + 0.6 * fur), .wide = 0.0026, .gap = 0.022, .rise = 0.85, .sink = "bristle"});
  tips(k, 0.012 * w, 0.0032 * w, "thorn");
  // a reed with its brown tip, and a midge
  const Vec3 R(k.j("Reed"));
  const auto P = [&](double x, double u, double z) { return Vec3(x, u, z).sub(R).multiplyScalar(1 / GROW).add(R); };
  const Skin rs = k.on("Reed");
  const double yy = k.j("Body")[1];
  k.cord("reed", {P(0.03, 0, 0.2), P(0.02, yy * 0.4, 0.17), P(0.004, yy * 0.75, 0.13), P(0, yy + 0.02, 0.155)}, 0.0095 / GROW, rs, {.cols = 7});
  k.cord("reedtip", {P(0, yy - 0.03, 0.147), P(0.002, yy + 0.03, 0.162), P(0.004, yy + 0.09, 0.19)}, 0.02 / GROW, rs, {.cols = 9});
  k.cord("reed", {P(0.004, yy + 0.08, 0.186), P(0.006, yy + 0.15, 0.215)}, 0.0045 / GROW, rs, {.cols = 5});
  struct Blade { double q, l, high; };
  for (const Blade& b : {Blade{0.9, 0.22, 0.75}, Blade{3.6, 0.2, 0.55}, Blade{5.1, 0.16, 0.95}}) {
    const double x = cos(b.q), z = sin(b.q), l = b.l;
    k.spike("reed", {P(0.03, 0, 0.2), P(0.03 + x * l * 0.3, yy * b.high * 0.6, 0.2 + z * l * 0.3), P(0.03 + x * l * 0.8, yy * b.high, 0.2 + z * l * 0.8), P(0.03 + x * l * 1.3, yy * b.high * 0.85, 0.2 + z * l * 1.3)}, 0.017 / GROW, rs, {.tip = 0.05, .cols = 6, .flat = 0.2, .up = Vec3(0, 1, 0), .steps = 8});
  }
  const Vec3 mid(k.j("Midge"));
  const Skin ms = k.on("Midge");
  const auto Q = [&](double x, double u, double z) { return mid.clone().add(Vec3(x + 0.015, u + 0.18, z + 0.58).multiplyScalar(1 / GROW)); };
  k.bead("midge", Q(0, 0, 0), {0.013 / GROW, 0.013 / GROW, 0.02 / GROW}, ms, {.rows = 6, .cols = 8});
  k.bead("midge", Q(0, 0.004, -0.024), 0.0105 / GROW, ms, {.rows = 6, .cols = 8});
  for (const int g : {1, -1}) {
    k.spike("haze", {Q(0, 0.01, 0), Q(0.026 * g, 0.036, 0.006), Q(0.044 * g, 0.05, 0.012)}, 0.014 / GROW, ms, {.tip = 0.4, .cols = 6, .flat = 0.15, .steps = 5});
    for (const double z : {-0.012, 0.002, 0.014}) k.cord("midge", {Q(0.008 * g, -0.008, z), Q(0.024 * g, -0.006, z * 1.6), Q(0.03 * g, -0.034, z * 2.2)}, 0.0024 / GROW, ms, {.cols = 4});
  }
  // where things are worn
  const double gz = 0.074, nz = 0.112 * (0.75 + 0.25 * stout);
  const V3 m0{0, yy - 0.004, gz};
  const Vec3 side = *k.flesh.hit(m0, {1, 0, 0}, 1, true), n0(0, yy - 0.012, nz);
  double neck = 0;
  for (const RingPoint& q : k.ring(n0, {0, 0, 1}, 14)) neck += q.p.distanceTo(n0);
  k.anchor("girth", {.bone = "Body", .at = m0, .ahead = {0, 0.2, 1}, .r = side.x});
  k.anchor("saddle", {.bone = "Body", .at = *k.flesh.hit({0, yy, gz + 0.008}, {0, 1, 0.12}, 1, true), .up = {0, 1, 0.42}, .r = side.x});
  k.anchor("neck", {.bone = "Body", .at = n0, .up = {0, 1, 0}, .ahead = {0, 0, 1}, .r = neck / 14});
  const double crown = E[1] + eyeR * (apart ? 0.42 : 0.96);
  k.anchor("hat", {.bone = "Head", .at = {0, crown, E[2] - h * (apart ? 0.26 : 0.16)}, .up = {0, 1, -0.06}, .r = apart ? h * 0.72 : h * 0.86});
  k.anchor("cap", {.bone = "Head", .at = {0, hy + up + h * 0.2, hz - h * 0.02}, .r = h * 1.05});
  if (!apart) k.anchor("domes", {.bone = "Head", .at = E, .r = eyeR * 1.09});
  places(k, {});
}

SpeciesDef dragonfly() {
  return {
    .id = "dragonfly",
    .label = "Dragonfly",
    .about = "Two pairs of wings that do not wait for each other, and a head that is almost all eye. It was here before the birds and has not seen a reason to change.",
    .group = "small",
    .plan = "crawler",
    .scale = 0.15,
    .sliders = {
      {"stout", {"Forebody", 0.6, 1.5}},
      {"fat", {"Hind body, how thick", 0.6, 1.6}},
      {"long", {"Hind body, how long", 0.65, 1.4}},
      {"head", {"Head", 0.75, 1.4}},
      {"eyes", {"Eyes", 0.7, 1.25}},
      {"wings", {"Wings", 0.7, 1.3}},
      {"broad", {"Wings, how broad", 0.6, 1.6}},
      {"legs", {"Legs", 0.75, 1.4}},
      {"fur", {"Bristles", 0, 1.5}},
    },
    .options = {
      {"rest", {"At rest, its wings", {"spread", "folded"}}},
      {"eyes", {"Its eyes", {"meet", "apart"}}},
      {"belly", {"Hind body", {"thin", "plump", "flat", "club", "needle"}}},
      {"wings", {"On its wings", {"clear", "amber", "banded", "dark", "roots"}}},
    },
    .patterns = {"line", "plain", "rings", "spots", "bloom", "banded", "metal"},
    .colors = {{"chest", "#6fa83e"}, {"side", "#a9d25c"}, {"belly", "#2f8fd0"}, {"ring", "#f0d23c"}, {"head", "#5a8a38"}, {"face", "#d6d84a"}, {"legs", "#2a2426"}, {"leglight", "#a86a38"}, {"eyes", "#2f6fb0"}, {"sclera", "#4fb0a0"}, {"light", "#bfe6f0"}, {"dark", "#1d1c24"}, {"sheen", "#2fb8a0"}, {"wing", "#e6f0f0"}, {"vein", "#3a3230"}, {"mark", "#4a2f1e"}, {"band", "#4a2c1c"}, {"bandlight", "#7a4a28"}, {"amber", "#f0b23c"}, {"feeler", "#1d1c24"}, {"bristle", "#c9b48a"}, {"midge", "#4a4650"}, {"reed", "#7a9a4a"}, {"reedtip", "#8a5a34"}},
    .breeds = {
      {"emperor", {.label = "Emperor dragonfly", .about = "The pond is his. He flies round the edge of it all day to make sure that it is still there."}},
      {"darter", {.label = "Ruddy darter", .about = "Red as a letterbox. It sits, it goes, it sits again in the very same place.", .size = 0.72, .body = {{"long", 0.72}, {"stout", 0.95}, {"wings", 0.86}, {"legs", 1.08}, {"fur", 0.6}}, .options = {{"belly", "plump"}, {"wings", "roots"}}, .pattern = "plain", .colors = {{"chest", "#a8452c"}, {"side", "#d88a4a"}, {"belly", "#d8342a"}, {"head", "#8a3226"}, {"face", "#d8433a"}, {"legs", "#231c1e"}, {"leglight", "#4a2a22"}, {"eyes", "#8a2420"}, {"sclera", "#c9563c"}, {"light", "#f0906a"}, {"dark", "#2a1518"}, {"wing", "#f0ecdf"}, {"vein", "#6a3226"}, {"mark", "#a8342a"}}}},
      {"damselfly", {.label = "Azure damselfly", .about = "A pin with wings. It folds them neatly when it sits down, as it was brought up to.", .size = 0.62, .body = {{"long", 0.98}, {"stout", 0.68}, {"head", 0.86}, {"wings", 0.92}, {"broad", 0.86}, {"legs", 0.95}, {"fur", 0}}, .options = {{"rest", "folded"}, {"eyes", "apart"}, {"belly", "needle"}}, .pattern = "banded", .colors = {{"chest", "#1f2430"}, {"side", "#5ab8ec"}, {"belly", "#4fb2ea"}, {"head", "#23303f"}, {"face", "#6fc4ee"}, {"legs", "#1f2028"}, {"leglight", "#6aa8c8"}, {"eyes", "#1f4a7a"}, {"sclera", "#5ab0e0"}, {"light", "#c6ecfa"}, {"dark", "#191a24"}, {"vein", "#3f4048"}, {"mark", "#23232c"}}}},
      {"demoiselle", {.label = "Demoiselle", .about = "Ink and bottle glass. It does not so much fly as let itself be seen at different places along the stream.", .size = 0.78, .body = {{"long", 0.94}, {"stout", 0.76}, {"head", 0.86}, {"wings", 1.02}, {"broad", 1.6}, {"legs", 1.15}, {"fur", 0.3}}, .options = {{"rest", "folded"}, {"eyes", "apart"}, {"belly", "needle"}, {"wings", "dark"}}, .pattern = "metal", .colors = {{"chest", "#17607a"}, {"side", "#2a9a90"}, {"belly", "#1a5a8a"}, {"sheen", "#2fc09a"}, {"head", "#17607a"}, {"face", "#2f9a86"}, {"legs", "#17181f"}, {"leglight", "#2a2a34"}, {"eyes", "#3a1f22"}, {"sclera", "#7a3a34"}, {"light", "#8fe0d0"}, {"dark", "#0f1a26"}, {"band", "#1c2f63"}, {"bandlight", "#2f63a8"}, {"vein", "#131c38"}, {"mark", "#1c2f63"}}}},
      {"chaser", {.label = "Broad-bodied chaser", .about = "Wide, flat and powder blue. It chases whatever comes over the water, and then looks what it was.", .size = 0.92, .body = {{"long", 0.72}, {"stout", 1.22}, {"wings", 0.94}, {"broad", 1.12}, {"fur", 1.2}}, .options = {{"belly", "flat"}, {"wings", "roots"}}, .pattern = "bloom", .colors = {{"chest", "#6a4a30"}, {"side", "#d8c088"}, {"belly", "#8fbfe0"}, {"ring", "#f0cf4a"}, {"head", "#4a3426"}, {"face", "#8a6a3a"}, {"legs", "#241d1c"}, {"leglight", "#5a3a26"}, {"eyes", "#3a2a24"}, {"sclera", "#7a5638"}, {"light", "#dceef8"}, {"dark", "#2a2226"}, {"bristle", "#d9b888"}, {"mark", "#2a1d18"}, {"band", "#4a2a1a"}, {"vein", "#4a3428"}}}},
      {"golden", {.label = "Golden-ringed dragonfly", .about = "Black with gold rings, and longer than your finger. It goes up the stream and down the stream, and one keeps to one's own side.", .size = 1.16, .body = {{"long", 1.24}, {"stout", 1.1}, {"fat", 1.06}, {"wings", 1.06}, {"fur", 0.8}}, .pattern = "rings", .colors = {{"chest", "#1f1c22"}, {"side", "#f0c93a"}, {"belly", "#1f1c22"}, {"ring", "#f2c832"}, {"head", "#23201f"}, {"face", "#f0d45a"}, {"legs", "#1a181c"}, {"leglight", "#2a2428"}, {"eyes", "#2f7a4a"}, {"sclera", "#5fc06a"}, {"light", "#f5e08a"}, {"dark", "#18161c"}, {"mark", "#23191a"}, {"bristle", "#a89a6a"}}}},
      {"clubtail", {.label = "Clubtail", .about = "It carries a club about behind it and has never been seen to use it.", .size = 0.84, .body = {{"long", 0.95}, {"stout", 1.02}, {"wings", 0.92}, {"fur", 0.5}}, .options = {{"eyes", "apart"}, {"belly", "club"}}, .pattern = "spots", .colors = {{"chest", "#c9c93a"}, {"side", "#f0ea6a"}, {"belly", "#221f24"}, {"ring", "#f0e04a"}, {"head", "#a8b03a"}, {"face", "#e6e06a"}, {"legs", "#201d20"}, {"leglight", "#c9b83a"}, {"eyes", "#2f5f8a"}, {"sclera", "#7ab0c0"}, {"light", "#f7f2b0"}, {"dark", "#201d24"}}}},
      {"skimmer", {.label = "Pied skimmer", .about = "Black and white, wings and all. When it comes over the reeds the whole pond thinks of flags.", .size = 0.9, .body = {{"long", 0.78}, {"stout", 1.08}, {"wings", 1.08}, {"broad", 1.22}, {"fur", 0.4}}, .options = {{"belly", "plump"}, {"wings", "banded"}}, .pattern = "plain", .colors = {{"chest", "#5f5a66"}, {"side", "#cfd0dc"}, {"belly", "#e9ecf4"}, {"head", "#3a3640"}, {"face", "#4a4652"}, {"legs", "#1f1d24"}, {"leglight", "#33303a"}, {"eyes", "#2a2430"}, {"sclera", "#5a4a5c"}, {"light", "#ffffff"}, {"dark", "#26232c"}, {"band", "#2a2024"}, {"bandlight", "#4a3a3c"}, {"vein", "#33292c"}, {"mark", "#201a1e"}}}},
      {"giant", {.label = "Giant of the coal forests", .about = "Three hundred million years ago it was as big as a crow, and there were no crows.", .size = 4.2, .body = {{"long", 1.12}, {"stout", 1.4}, {"fat", 1.35}, {"head", 0.98}, {"eyes", 0.88}, {"wings", 1.2}, {"broad", 1.02}, {"legs", 1.36}, {"fur", 1.5}}, .options = {{"eyes", "meet"}, {"wings", "amber"}}, .pattern = "rings", .colors = {{"chest", "#7a4a2a"}, {"side", "#d8a050"}, {"belly", "#5a3422"}, {"ring", "#d9913a"}, {"head", "#5a3622"}, {"face", "#c98a3a"}, {"legs", "#3a2418"}, {"leglight", "#a8682e"}, {"eyes", "#c9501e"}, {"sclera", "#8a3a1c"}, {"light", "#f0c888"}, {"dark", "#3a2218"}, {"wing", "#f3dfae"}, {"amber", "#d98a2a"}, {"vein", "#4a2a18"}, {"mark", "#5a2f18"}, {"bristle", "#c98f4a"}}}},
    },
    .skeleton = skeleton,
    .lidShut = 100,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"eyeWhite", {"eye", "sclera"}}, {"feeler", {"plastic", "feeler"}}, {"glass", {"glass", "wing", 0.32}}, {"tinted", {"glass", "amber", 0.62}}, {"vein", {.kind = "leather", .color = "vein", .ink = false}}, {"thorn", {"plastic", "dark"}}, {"bristle", {.kind = "hair", .color = "bristle", .ink = false}}, {"bead", {"plastic", "face"}}, {"reed", {"leather", "reed"}}, {"reedtip", {"felt", "reedtip"}}, {"midge", {"plastic", "midge"}}, {"haze", {"glass", "#e4eef2", 0.5}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > 0.12 ? 1.4 : 1.0; },
    .gaits = crawl(6, {.walk = {.stride = 0.7}, .run = {.stride = 0.95}, .stalk = {.stride = 0.5}}),
    .clips = held().take(alive(CLIPS())),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_dragonfly() {
  bring_animals_clips_crawler();
  animals::registerSpecies(animals::dragonfly());
}
}  // namespace fx
