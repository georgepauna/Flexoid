#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../clips/crawler.h"
#include "../crawlers.h"
#include "../creepers.h"
#include "../insects.h"
#include "../kit.h"
#include "../paint.h"

namespace fx::animals {

namespace {

using namespace crawlers;
using namespace crawler_clips;
using creepers::grime, creepers::lantern, creepers::lay, creepers::plate, creepers::scars, creepers::seams;
using insects::basis, insects::clasp, insects::clip, insects::Frame, insects::frame, insects::hoop, insects::over, insects::roam, insects::tie;

constexpr double DEG = PI / 180;
constexpr int PLATES = 7;
bool whip(const Traits& t) { return t.options["tail"] == "whip"; }
double body(const Traits& t, std::string_view n) { const double* v = t.body.find(n); return v ? *v : 1; }
/** The measures that bones, flesh, parts and paint have in common, before the legs lift it. */
struct Plan {
  double w, h;
  V2 sizes;
  double z0, z1, y0, eye;
  List<double> ways;
  List<YZ> tail;
  double thickTail;
  /** The hind body, from where its plates begin (0) to where they end: half as wide, high and deep as it is along it. */
  V3 girth(double v) const {
    struct Key { double at, wide, high, deep; };
    static constexpr Key k[]{{0, 0.112, 0.062, 0.05}, {0.2, 0.128, 0.07, 0.054}, {0.45, 0.137, 0.074, 0.056}, {0.7, 0.122, 0.068, 0.052}, {0.9, 0.086, 0.054, 0.045}, {1, 0.062, 0.044, 0.04}};
    int i = 0;
    while (i < 4 && !(v < k[i + 1].at)) i++;
    const Key &a = k[i], &b = k[i + 1];
    const double u = clamp((v - a.at) / (b.at - a.at), 0, 1), fat = 0.55 + 0.45 * w;
    return {lerp(a.wide, b.wide, u) * w, lerp(a.high, b.high, u) * fat, lerp(a.deep, b.deep, u) * fat};
  }
};
const Plan& plan(const Traits& t) {
  return t.kept.get<Plan>([&] {
    Plan m{};
    m.w = body(t, "wide");
    m.h = body(t, "head") * (1 + 0.08 * t.toon);
    const double c = body(t, "claws");
    const Str& big = t.options["big"];
    m.sizes = big == "left" ? V2{c * 1.28, c * 0.86} : big == "right" ? V2{c * 0.86, c * 1.28} : V2{c, c};
    m.z0 = -0.06;
    m.z1 = m.z0 - 0.33 * body(t, "long");
    m.y0 = 0.158;
    m.eye = 0.043 * m.h * body(t, "eyes");
    // the tail: which way each piece goes (0 straight back, 90 up, 180 forward over the back) and how long it is
    const double T = body(t, "tail");
    m.ways = whip(t) ? Doubles{30, 44, 50, 46, 38, 28} : Doubles{30, 58, 92, 126, 160, 196};
    const Doubles longs = whip(t) ? Doubles{0.05 * T, 0.05 * T, 0.13 * T, 0.16 * T, 0.16 * T, 0.15 * T} : Doubles{0.09 * T, 0.094 * T, 0.102 * T, 0.114 * T, 0.134 * T, 0.078 * body(t, "sting")};
    m.tail = {{m.y0 + 0.002, m.z1 + 0.012}};
    for (int i = 0; i < 6; i++) { const YZ at = m.tail[i]; m.tail.push_back({at[0] + sin(m.ways[i] * DEG) * longs[i], at[1] - cos(m.ways[i] * DEG) * longs[i]}); }
    m.thickTail = 0.039 * body(t, "fat");
    return m;
  });
}
CrawlLeg leg(const V3& hip, double way, const YZ& knee, const YZ& ankle, double foot, double toe = 0, double k = 1) {
  return {.hip = hip, .way = way, .knee = {knee[0] * k, hip[1] + (knee[1] - hip[1]) * sqrt(k)}, .ankle = {ankle[0] * k, ankle[1]}, .foot = foot * k, .toe = toe};
}
CrawlerJoints bones(const Traits& t) {
  const Plan& M = plan(t);
  const double h = M.h, z0 = M.z0, z1 = M.z1, y0 = M.y0, a = body(t, "arms"), grip = body(t, "grip"), fw = 0.6 + 0.4 * M.w, D = 0.27;
  const auto H = [&](double x, double y, double z) { return V3{x * h, y0 + y * h, 0.07 + z * h}; };
  const V3 wr{0.09 * fw + 0.1 * a, max(y0 + 0.005, 0.062 * max(M.sizes[0], M.sizes[1]) * grip + 0.03), 0.125 + 0.21 * a};
  const Vec3 way = Vec3(-0.32, -0.04, 1).normalize();
  const auto claw = [&](double d, double u) { return V3{wr[0] + way.x * d + 0.45 * u, wr[1] + way.y * d + 0.85 * u, wr[2] + way.z * d}; };
  return {
    .body = {y0, 0}, .head = {y0, 0.07},
    .abdomen = {{y0, z0}, {y0, lerp(z0, z1, 0.5)}, {y0, z1}},
    .tail = M.tail,
    .eye = H(0.047, 0.056 + 0.12 * (M.eye / h - 0.043), 0.083),
    .jaws = {H(0.03, -0.008, 0.1), H(0.022, -0.036, 0.175)},
    .arms = CrawlerJoints::Arms{.at = {V3{0.07 * fw, y0 - 0.012, 0.11}, V3{0.08 * fw + 0.115 * a, y0 + 0.058, 0.115 + 0.075 * a}, wr, claw(D * lerp(0.4, 0.5, clamp(grip - 0.6, 0, 1)), 0.02 * grip), claw(D, 0)}, .size = M.sizes},
    .legs = {
      leg({0.082 * fw, 0.14, 0.085}, 44, {0.115, 0.232}, {0.225, 0.105}, 0.28, 6, whip(t) ? 1.6 : 1),
      leg({0.1 * fw, 0.14, 0.035}, 15, {0.135, 0.248}, {0.262, 0.108}, 0.325),
      leg({0.102 * fw, 0.14, -0.015}, -17, {0.15, 0.255}, {0.292, 0.112}, 0.365),
      leg({0.094 * fw, 0.14, -0.062}, -47, {0.17, 0.26}, {0.335, 0.115}, 0.42, -5),
    },
    .mouth = YZ{y0 - 0.035, 0.215},
  };
}

// ---- how it moves -----------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
/** Which way the pieces of a skeleton's tail go as it is modelled. It is kept by the skeleton. */
struct Ways { List<double> of; };
constexpr double BIG = 22;
struct TailWay {
  /** Which way its root goes (0 straight back, 90 up), how much further round its last ring has bent, and the sting after that. */
  double root = 0, curl = 0, tip = 36;
  /** All of it swung to its left and leant over to the left, and bent to the left along its length. */
  double left = 0, lean = 0, sweep = 0;
  /** A shiver that runs out along it, degrees, and where in its round it is. */
  double wave = 0, at = 0;
};
/** The hind body, and the tail after it (`tail` of clips/crawler.h). */
APose& hind(APose& p, const Hind& o) { return crawler_clips::tail(p, o); }
/** The tail, by which way its rings go, however it is modelled. The thread of a whip scorpion does the same more gently. */
APose& tail(APose& p, const TailWay& o) {
  const List<double>& ways = p.skel.kept.find<Ways>()->of;
  const List<Str>& b = p.skel.roles.tail;
  const bool thin = ways[1] < 50;
  const int n = static_cast<int>(b.size());
  lay(p, b, [&](int i) {
    const double w = o.wave * wave(o.at - i * 0.17), a = thin ? o.root + o.curl * 0.13 * sin((PI * i) / 4.4) + w * 1.8 : (i < 5 ? o.root + (o.curl * i) / 4 : o.root + o.curl + o.tip) + w;
    return creepers::Way{.up = ways[i] - a, .left = -(o.sweep * (i + 1)) / n * (thin ? 0.7 : 1)};
  });
  Quat& root = *p.turns.get(b[0]);
  if (o.lean != 0) root.premultiply(Quat().setFromAxisAngle(Vec3(0, 0, 1), -o.lean * DEG));
  if (o.left != 0) root.premultiply(Quat().setFromAxisAngle(Vec3(0, 1, 0), -o.left * DEG));
  return p;
}
constexpr TailWay REST{.root = 30, .curl = 130, .tip = 36}, LAID{.root = -4, .curl = 10, .tip = 24, .sweep = 128}, LIMP{.root = 3, .curl = -10, .tip = 4, .sweep = 58}, EASY{.root = 12, .curl = 118, .tip = 34, .sweep = 34};
/** From one to the other, `k` of the way; a shiver is of neither. */
TailWay mix(const TailWay& a, const TailWay& b, double k) { return {.root = lerp(a.root, b.root, k), .curl = lerp(a.curl, b.curl, k), .tip = lerp(a.tip, b.tip, k), .left = lerp(a.left, b.left, k), .lean = lerp(a.lean, b.lean, k), .sweep = lerp(a.sweep, b.sweep, k)}; }
/** What the tail does in the clips every crawler has. */
const Named<Fn<TailWay(double t, double u)>>& TAILS() {
  static const Named<Fn<TailWay(double t, double u)>> all{
    {"Idle", [](double t, double u) { return TailWay{.root = 30 + 2.5 * wave(u * 3), .curl = 130 + 4 * wave(u * 3 + 0.15), .tip = 36 + 16 * hold(t, 2.2, 2.3, 2.4, 2.6) + 16 * hold(t, 2.65, 2.75, 2.85, 3.1), .left = 5 * wave(u + 0.1), .lean = 5 * wave(u + 0.3)}; }},
    {"LookAround", [](double t, double u) { return TailWay{.root = 34 + 2 * wave(u * 3), .curl = 130, .left = -8 * hold(t, 0.7, 1.2, 2.4, 2.9) + 9 * hold(t, 2.9, 3.4, 4.9, 5.4), .lean = 4 * wave(u)}; }},
    {"Alert", [](double t, double u) { return TailWay{.root = 54, .curl = 118 + 3 * wave(u * 2), .tip = 42, .left = 4 * wave(u), .wave = 1.2, .at = t * 7}; }},
    {"Walk", [](double, double u) { return TailWay{.root = 37 + 3 * wave(u * 2), .curl = 124 + 5 * wave(u * 2 - 0.15), .left = 6 * wave(u + 0.12), .lean = 4 * wave(u - 0.1)}; }},
    {"Run", [](double, double u) { return TailWay{.root = 24 + 4 * wave(u * 2), .curl = 116 + 9 * wave(u * 2 - 0.2), .tip = 30, .left = 8 * wave(u + 0.12), .lean = 6 * wave(u - 0.1)}; }},
    {"WalkBack", [](double, double u) { return TailWay{.root = 48, .curl = 126 + 4 * wave(u * 2), .tip = 42, .left = 5 * wave(u)}; }},
    {"TurnLeft", [](double, double u) { return TailWay{.root = 36, .curl = 126 + 3 * wave(u * 2), .left = -11, .sweep = -12}; }},
    {"TurnRight", [](double, double u) { return TailWay{.root = 36, .curl = 126 + 3 * wave(u * 2), .left = 11, .sweep = 12}; }},
    {"SideLeft", [](double, double u) { return TailWay{.root = 36, .curl = 126 + 3 * wave(u * 2), .lean = -9}; }},
    {"SideRight", [](double, double u) { return TailWay{.root = 36, .curl = 126 + 3 * wave(u * 2), .lean = 9}; }},
    {"Sneak", [](double, double u) { return TailWay{.root = 10 + 2 * wave(u * 2), .curl = 146, .tip = 26, .left = 7 * wave(u)}; }},
    {"Jump", [](double t, double) { return TailWay{.root = 30 - 12 * hold(t, 0, 0.26, 0.3, 0.46) + 22 * hold(t, 0.36, 0.5, 0.8, 1.05) - 8 * hold(t, 1, 1.16, 1.2, 1.4), .curl = 130 + 14 * hold(t, 0, 0.26, 0.3, 0.46) - 46 * hold(t, 0.38, 0.56, 0.84, 1.08) + 18 * hold(t, 1.02, 1.18, 1.22, 1.4)}; }},
    {"LieDown", [](double t, double) { return mix(REST, EASY, ramp(t, 0.2, 1.4)); }},
    {"Lie", [](double t, double u) { TailWay o = EASY; o.curl = EASY.curl + 4 * wave(u * 2); o.tip = 34 + 14 * hold(t, 3.8, 3.9, 4, 4.3); return o; }},
    {"FallAsleep", [](double t, double) { return mix(EASY, LAID, ramp(t, 0.5, 2.3)); }},
    {"Sleep", [](double, double u) { TailWay o = LAID; o.sweep = LAID.sweep + 3 * wave(u); return o; }},
    {"GetUp", [](double t, double) { return mix(EASY, REST, ramp(t, 0, 1)); }},
    {"EatStart", [](double t, double) { return mix(REST, {.root = 40, .curl = 128}, ramp(t, 0, 0.7)); }},
    {"Eat", [](double, double u) { return TailWay{.root = 40 + 2 * wave(u * 3), .curl = 128 + 4 * wave(u * 3 - 0.15), .left = 5 * wave(u), .lean = 5 * wave(u + 0.25)}; }},
    {"EatEnd", [](double t, double) { return mix({.root = 40, .curl = 128}, REST, ramp(t, 0.1, 0.8)); }},
    {"Drink", [](double, double u) { return TailWay{.root = 46, .curl = 122 + 3 * wave(u * 6), .lean = 5 * wave(u)}; }},
    {"Groom", [](double, double u) { return TailWay{.root = 32, .curl = 130 + 3 * wave(u * 4), .lean = 8 * wave(u)}; }},
    {"Happy", [](double, double u) { return TailWay{.root = 46 + 6 * abs(wave(u * 2)), .curl = 116, .tip = 40, .left = 8 * wave(u * 2), .lean = 17 * wave(u * 2 - 0.08)}; }},
    {"Scared", [](double t, double) { return TailWay{.root = 26, .curl = 158, .tip = 24, .wave = 1.6, .at = t * 10}; }},
    {"ShakeOff", [](double t, double) { const double f = hold(t, 0.25, 0.4, 0.95, 1.2) * wave(t * 6 - 0.5); return TailWay{.root = 34, .curl = 126, .lean = 20 * f, .sweep = 26 * f}; }},
    {"Stretch", [](double t, double) { return mix(REST, {.root = 66, .curl = 48, .tip = 10}, hold(t, 0.2, 1, 1.5, 2.3)); }},
    {"Hurt", [](double t, double) { const double k = keys(t, {{0, 0}, {0.1, 1}, {0.3, 0.6}, {0.6, -0.1}, {0.75, 0}}); return TailWay{.root = 30 + 16 * k, .curl = 130 - 42 * k, .lean = -16 * k, .sweep = -20 * k}; }},
    // (straight out behind while it is on its side, to the ground when it is over)
    {"Die", [](double t, double) { return mix(mix(REST, {.root = 9, .curl = 6, .tip = 12}, ramp(t, 0.15, 0.6)), LIMP, ramp(t, 0.98, 1.6)); }},
    {"Dead", [](double, double) { return LIMP; }},
  };
  return all;
}
/** Its two sides, each with a number of its own: where in a round it is, which way it goes. */
struct Side {
  char id;
  double d;
  Str arm() const { return Str(1, id) + "A"; }
  Str leg(int n) const { return Str(1, id) + std::to_string(n); }
};
std::array<Side, 2> sides(double left, double right) { return {Side{'L', left}, Side{'R', right}}; }
/** The longest legs of a whip scorpion are no legs: held out ahead, they feel the way by turns. */
void antennae(APose& p, double u, double n = 2, double k = 1) {
  for (const Side& e : sides(0, 0.5)) point(p, e.leg(1), k, {.way = 58 + 13 * wave(u * n + e.d), .up = -6 + 9 * wave(u * n * 2 + e.d), .far = 0.9});
}
bool still(std::string_view name) { for (const std::string_view n : {"Scared", "Sleep", "Die", "Dead", "Stretch", "Groom"}) if (n == name) return true; return false; }
bool whipped(const A& a) { return a.options["tail"] == "whip"; }
OwnClips PLAN() {
  return over([](APose& p, double t, double u, const A& a, const Str& name) {
    if (const auto* f = TAILS().find(name)) tail(p, (*f)(t, u));
    if (whipped(a) && !still(name)) antennae(p, u, name == "Run" ? 1 : 2, name == "FallAsleep" ? 1 - ramp(t, 0.4, 1.6) : 1);
    // it lies flat, its feet out: what sits on its head is not to have knees through it
    const double flat = name == "Lie" ? 1 : name == "LieDown" ? ramp(t, 0.1, 1.1) : name == "GetUp" ? 1 - ramp(t, 0, 1) : name == "FallAsleep" ? 1 - ramp(t, 0.5, 2) : 0;
    if (flat != 0) drawIn(p, flat, -0.36);
    // (its knees stand out further than the plan has room for as it is thrown over)
    if (name == "Die") p.y += 0.45 * hold(t, 0.35, 0.72, 0.88, 1.12);
    // it carries its pincers
    if (name == "Walk" || name == "Run" || name == "Sneak") lift(p, a.L, "A", 1, {.out = name == "Sneak" ? 0 : 0.12, .up = 0.3 + 0.08 * wave(u * 2 + 0.2), .ahead = name == "Sneak" ? 0.25 : 0});
  });
}
const Named<double>& EIGHT() {
  static const Named<double> all{{"L1", 0}, {"R2", 0.05}, {"L3", 0.11}, {"R4", 0.17}, {"R1", 0.5}, {"L2", 0.55}, {"R3", 0.61}, {"L4", 0.67}};
  return all;
}
/** The sting drawn back over it, `k`, and brought down before its face, `s`. */
void strike(APose& p, double k, double s) {
  hind(p, {.up = 10 * k + 46 * s, .curl = 14 * s});
  tail(p, mix(mix(REST, {.root = 66, .curl = 74, .tip = 58}, k), {.root = 97, .curl = 56, .tip = 46}, s));
}
/** Sat up on its hind legs, `k` of the way, its pincers beside its face and not before it. */
void seated(APose& p, const A& a, double k, double u = 0) {
  sit(p, a, k);
  tail(p, mix(REST, {.root = 52 + 2 * wave(u * 2), .curl = 118 + 4 * wave(u * 2 - 0.1), .left = 6 * wave(u), .lean = 6 * wave(u + 0.2)}, k));
  for (const Side& e : sides(0, 0.5)) point(p, e.arm(), k, {.way = 32 + 4 * wave(u + e.d), .up = -44 + 5 * wave(u * 2 + e.d), .far = 0.82});
  if (whipped(a)) antennae(p, u, 3);
}
constexpr int YOUNG = 4;
const OwnClips& CLIPS() {
  static const OwnClips all{
    {"SitDown", clip("Sit down", "rest", 1, false, [](APose& p, double t, double, const A& a) { seated(p, a, keys(t, {{0, 0}, {0.7, 1.05}, {1, 1}})); gaze(p, {.up = -5 * ramp(t, 0.3, 0.9)}); }, {.into = "Sit"})},
    {"Sit", clip("Sit", "rest", 5, true, [](APose& p, double t, double u, const A& a) { seated(p, a, 1, u); breathe(p, u * 2); fidget(p, u, 3, 0.8); gaze(p, {.up = -8 + 3 * wave(u + 0.3), .left = 12 * wave(u), .tilt = 7 * wave(u + 0.2)}); p.blink(blinks(t, 0.8, 2.7, 4.2)); })},
    {"StandUp", clip("Stand up from sitting", "rest", 0.9, false, [](APose& p, double t, double, const A& a) { seated(p, a, keys(t, {{0, 1}, {0.7, -0.04}, {0.9, 0}})); }, {.into = "Idle"})},
    {"Call", clip("Hiss and rattle", "voice", 1.9, false, [](APose& p, double t, double u, const A& a) {
      // it has no voice: it rubs its pincers on each other before its face, and its tail stands up and rattles
      const double k = hold(t, 0.02, 0.3, 1.4, 1.8), r = k * wave(t * 5.5);
      const V3 m = crawlerOf(p.skel).mouth;
      p.up += 10 * k;
      p.y += 0.16 * k;
      hind(p, {.up = -4 * k});
      TailWay o = mix(REST, {.root = 56, .curl = 112, .tip = 44}, k);
      o.wave = 3.4 * k;
      o.at = t * 12;
      tail(p, o);
      for (const Side& e : sides(1, -1)) {
        const double g = e.d;
        bring(p, e.arm(), k, {0.075 - 0.012 * r * g, m[1] + 0.03 + 0.03 * r * g, m[2] + 0.13});
        wrist(p, {.up = 10 * r * g, .out = -30 * k}, e.id);
        claws(p, 4 + 12 * k * max(0, r * g), e.id);
      }
      jaws(p, 0.5 * k + 0.3 * k * wave(t * 9));
      gaze(p, {.up = 3 * k});
      if (whipped(a)) antennae(p, u, 3);
      p.blink(0.25 * k);
    }, {.marks = {{"call", 0.3}}})},
    {"Threaten", clip("Threaten", "fight", 2.4, true, [](APose& p, double t, double u, const A& a) {
      // everything it has, up and open
      const double rock = wave(u);
      const auto snap = [&](double d) { return hold(t, d, d + 0.08, d + 0.1, d + 0.16); };
      p.up += 15;
      p.y += 0.3;
      p.z -= 0.12;
      p.x += 0.12 * rock;
      p.roll -= 3 * rock;
      for (const Side& e : sides(1, -1)) {
        const double g = e.d;
        point(p, e.arm(), 1, {.way = 26 + 5 * wave(u * 2) * g, .up = 38 + 7 * wave(u * 2 + 0.25) * g, .far = 0.97});
        claws(p, 42 - 38 * (e.id == 'L' ? snap(0.5) + snap(0.75) : snap(1.6) + snap(1.85)), e.id);
        wrist(p, {.up = 10}, e.id);
      }
      tail(p, {.root = 56, .curl = 108 + 4 * wave(u * 2), .tip = 44, .left = 5 * rock, .lean = -5 * rock, .wave = 1.8, .at = t * 10});
      jaws(p, 0.7 + 0.2 * wave(t * 5));
      gaze(p, {.up = -6});
      if (whipped(a)) antennae(p, u, 2);
      p.blink(0.26);
      breathe(p, u * 3, 0.6);
    })},
    {"Attack", clip("Seize", "fight", 1.05, false, [](APose& p, double t, double, const A&) {
      // both pincers shut on it at once, and the sting is there to be going on with
      const double w = hold(t, 0, 0.26, 0.29, 0.46), s = hold(t, 0.28, 0.48, 0.58, 1);
      p.z += -0.34 * w + 0.75 * s;
      p.y += 0.06 * w - 0.12 * s;
      p.up += 13 * w - 7 * s;
      for (const Side& e : sides(0, 6)) {
        point(p, e.arm(), max(w, s), {.way = lerp(26, 76, s), .up = lerp(40, -2, s) + e.d, .far = lerp(0.66, 0.97, s)});
        claws(p, 4 + 42 * hold(t, 0.08, 0.27, 0.45, 0.5), e.id);
      }
      tail(p, mix(REST, {.root = 62, .curl = 96, .tip = 52}, max(w, 0.8 * s)));
      jaws(p, 0.7 * hold(t, 0.3, 0.5, 0.7, 0.95));
      p.blink(0.3 * s);
    }, {.marks = {{"bite", 0.49}}})},
    {"Sting", clip("Sting", "fight", 1.6, false, [](APose& p, double t, double, const A&) {
      // it holds on with the pincers, draws the tail back, and over it comes; twice, to be sure
      const double w = hold(t, 0.02, 0.34, 0.38, 0.52), s = keys(t, {{0.38, 0}, {0.52, 1}, {0.64, 1}, {0.74, 0.72}, {0.84, 1.02}, {0.98, 1}, {1.4, -0.05}, {1.6, 0}}), f = hold(t, 0.38, 0.5, 1, 1.4), q = clamp(s, 0, 1.05);
      p.z += -0.28 * w + 0.5 * f;
      p.y += -0.1 * w + 0.1 * f;
      p.up += 6 * w - 12 * f;
      strike(p, max(w, keys(t, {{0.36, 0}, {0.4, 1}, {1.05, 1}, {1.45, 0}})), q);
      for (const Side& e : sides(0, 5)) {
        point(p, e.arm(), hold(t, 0.02, 0.3, 1.05, 1.5), {.way = lerp(40, 70, f), .up = lerp(22, -8, f) + e.d, .far = lerp(0.8, 0.95, f)});
        claws(p, 4 + 34 * hold(t, 0.05, 0.25, 0.4, 0.48), e.id);
      }
      jaws(p, 0.6 * f);
      gaze(p, {.up = 10 * f});
      p.blink(0.35 * f);
    }, {.tempo = false, .marks = {{"sting", 0.52}}})},
    {"Snip", clip("Snip, snip", "tricks", 2.4, true, [](APose& p, double t, double u, const A& a) {
      // as a barber does: one pincer after the other, up and down before it, and never quite where it was
      const double beat = u * 8;
      p.y += 0.06 * abs(wave(beat / 2));
      p.left += 9 * wave(u);
      p.x -= 0.16 * wave(u);
      for (const Side& e : sides(0, 0.5)) {
        const double d = e.d, g = e.id == 'L' ? 1 : -1;
        point(p, e.arm(), 1, {.way = 56 + 14 * wave(u * 2 + d), .up = 24 + 20 * wave(u * 2 + d + 0.2), .far = 0.84});
        claws(p, 4 + 34 * pow(max(0, wave(beat + d)), 0.6), e.id);
        wrist(p, {.out = -8 * g * wave(u), .over = 16 * wave(u * 2 + d)}, e.id);
      }
      tail(p, {.root = 42, .curl = 122 + 6 * wave(beat / 2), .tip = 40, .left = 6 * wave(u + 0.1), .lean = 10 * wave(u)});
      gaze(p, {.up = 3, .left = 16 * wave(u * 2), .tilt = 9 * wave(u)}, 0.8);
      palps(p, {.up = 0});
      if (whipped(a)) antennae(p, u, 2);
      p.blink(blinks(t, 0.62, 1.9));
    })},
    {"Dance", clip("Dance", "tricks", 4.8, true, [](APose& p, double t, double u, const A& a) {
      // hand in hand with a partner who is as wary as it is: three steps up, three back, and round a little
      const double judder = hold(u, 0.4, 0.44, 0.5, 0.55) + hold(u, 0.9, 0.93, 0.96, 0.995);
      roam(p, a, t, [](double s) { return insects::Way{.x = 0.45 * wave(s / 4.8), .z = 1.05 * wave((s / 4.8) * 2), .left = 9 * wave(s / 4.8 + 0.25)}; }, {.time = 0.6, .lift = 0.42, .beats = EIGHT()});
      p.z += 0.05 * judder * wave(t * 8);
      p.up += 5;
      p.y += 0.08 + 0.06 * abs(wave(u * 8));
      for (const Side& e : sides(1, -1)) {
        const double g = e.d;
        point(p, e.arm(), 1, {.way = 56 + 4 * wave(u * 2) * g, .up = 32 + 8 * wave(u * 4) * g, .far = 0.95});
        claws(p, 9, e.id);
        wrist(p, {.over = 8 * wave(u * 4)}, e.id);
      }
      tail(p, {.root = 50, .curl = 112 + 6 * wave(u * 4), .tip = 40, .left = 7 * wave(u), .lean = 16 * wave(u * 2 + 0.1)});
      gaze(p, {.up = 6, .tilt = 9 * wave(u * 2)}, 0.4);
      p.blink(max(0.2, blinks(t, 1.2, 3.1)));
    }, {.tempo = false})},
    {"CarryYoung", clip("Carry the young", "move", "walk", true, [](APose& p, double t, double u, const A& a) {
      go(p, a, "walk", u, {.much = 0.8});
      // (over three strides: one of them looks about, one waves its tail, one all but falls off)
      for (int i = 1; i <= YOUNG; i++) show(p, "Young" + std::to_string(i), BIG);
      const double slip = hold(t, 0.55, 0.62, 0.7, 0.8);
      p.turn("Young1", 0, 34 * hold(t, 0.1, 0.16, 0.4, 0.46) - 26 * hold(t, 0.5, 0.56, 0.8, 0.86), 0).turn("Young2", 0, 0, 9 * wave(t * 6)).turn("Young3", -14 * slip, 0, 24 * slip).turn("Young4", 7 * wave(t * 9), 16 * wave(t * 3), 0);
      lift(p, a.L, "A", 1, {.out = 0.05, .up = 0.14 + 0.06 * wave(u * 2)});
      claws(p, 8);
      tail(p, {.root = 50 + 2 * wave(u * 2), .curl = 104 + 4 * wave(u * 2 - 0.15), .tip = 30, .lean = 5 * wave(u)});
      gaze(p, {.up = 5, .left = 13 * hold(t, 0.55, 0.62, 0.78, 0.84)}, 1);
      p.blink(blinks(t * 3, 0.9, 2.2));
    }, {.strides = 3})},
    {"Dig", clip("Dig", "tricks", 1.6, true, [](APose& p, double, double u, const A& a) {
      // head down, the first two pairs scraping by turns; what they throw flies out behind
      p.up -= 9;
      p.y -= 0.12;
      p.z += 0.06 * wave(u * 4);
      p.left += 5 * wave(u);
      for (const Side& e : sides(0, 0.5)) for (const int n : {1, 2}) {
        const double v = u * 2 + e.d + (n == 1 ? 0 : 0.22), far = n == 1 ? 1 : 0.6;
        p.shift(e.leg(n), {.out = -0.45 * far, .up = 0.55 * max(0, wave(v + 0.25)), .ahead = 0.75 * far * wave(v)});
      }
      for (const int i : {1, 2}) {
        const double v = mod(u * 2 + (i == 1 ? 0.1 : 0.6), 1);
        const Str clod = "Clod" + std::to_string(i);
        if (v < 0.62) { show(p, clod, BIG * lerp(0.2, 1, v / 0.62)); p.turn(clod, lerp(38, -26, v / 0.62)); }
      }
      show(p, "Sand", BIG);
      lift(p, a.L, "A", 1, {.out = 0.35, .up = 0.45, .ahead = -0.1});
      claws(p, 12);
      tail(p, {.root = 50 + 5 * wave(u * 2), .curl = 112, .left = 5 * wave(u), .lean = 8 * wave(u)});
      gaze(p, {.up = -4, .left = 8 * wave(u)}, 0.8);
      p.blink(0.35 + 0.3 * max(0, wave(u * 2)));
    }, {.tempo = false})},
  };
  return all;
}
/** A whip scorpion turns its other end on whoever it is, takes aim along the thread, and lets fly with vinegar. */
OwnClips SPRAY() {
  return alive(OwnClips{{"Spray", clip("Spray vinegar", "fight", 1.9, false, [](APose& p, double t, double u, const A&) {
    const double w = hold(t, 0.05, 0.5, 1.3, 1.75), s = hold(t, 0.56, 0.6, 0.62, 0.84), v = clamp((t - 0.58) / 0.55, 0, 1);
    p.up -= 12 * w;
    p.y += 0.18 * w;
    p.left += 26 * w;
    p.z += 0.22 * s;
    hind(p, {.up = 16 * w + 7 * s, .left = -14 * w});
    tail(p, {.root = 30 + 26 * w - 14 * s, .curl = 130 - 90 * w, .wave = 3 * w, .at = t * 5});
    if (v > 0 && v < 1) for (const int i : {1, 2, 3}) {
      const Str drop = "Drop" + std::to_string(i);
      show(p, drop, BIG * lerp(0.15, 1, v) * (1 - 0.6 * ramp(v, 0.75, 1)));
      p.turn(drop, -46 * v * v + (i - 2) * 5, (i - 2) * 9);
    }
    lift(p, crawlerOf(p.skel).joints.body[0], "A", w, {.out = 0.3, .up = 0.3});
    antennae(p, u, 3);
    gaze(p, {.up = 8 * w, .left = -24 * w}, 1);
    p.blink(0.5 * s);
  }, {.tempo = false, .marks = {{"spray", 0.58}}})}});
}
/** What is there in one clip only, tiny and inside it until then: its young, the sand it digs, the vinegar. */
void props(Kit& k) {
  const Traits& t = k.traits;
  const double z1 = plan(t).z1;
  for (int i = 1; i <= YOUNG; i++) {
    constexpr double turned[]{0.5, -0.7, 2.6, 0.2}, big[]{0.082, 0.074, 0.078, 0.068};
    const Str bone = "Young" + std::to_string(i);
    const Vec3 o(k.j(bone));
    const Skin s = k.on(bone);
    const double a = turned[i - 1], r = big[i - 1];
    const auto P = [&](double x, double h, double z) { return o.clone().add(Vec3(x * cos(a) + z * sin(a), h + 0.42, -x * sin(a) + z * cos(a)).multiplyScalar(r / BIG)); };
    const auto B = [&](const char* ch, double x, double h, double z, const V3& q) { k.bead(ch, P(x, h, z), {(q[0] * r) / BIG, (q[1] * r) / BIG, (q[2] * r) / BIG}, s, {.rows = 6, .cols = 9, .turn = {0, a / DEG, 0}}); };
    B("young", 0, 0, 0.32, {0.5, 0.36, 0.5});
    B("young", 0, 0.02, -0.4, {0.44, 0.34, 0.56});
    for (const int g : {1, -1}) {
      B("eyeWhite", 0.24 * g, 0.24, 0.68, {0.23, 0.23, 0.18});
      B("pupil", 0.25 * g, 0.25, 0.8, {0.13, 0.14, 0.09});
      k.cord("young", {P(0.34 * g, -0.05, 0.6), P(0.78 * g, 0.05, 0.86), P(0.6 * g, 0, 1.2)}, (r * 0.09) / BIG, s, {.cols = 5});
      B("youngTip", 0.55 * g, 0, 1.36, {0.17, 0.14, 0.27});
      for (const double z : {0.4, 0.05, -0.3}) k.cord("young", {P(0.35 * g, -0.08, z), P(0.8 * g, 0.06, z * 1.2), P(0.98 * g, -0.4, z * 1.35)}, (r * 0.055) / BIG, s, {.cols = 4});
    }
    k.cord("young", {P(0, 0.05, -0.85), P(0, 0.22, -1.25), P(0, 0.7, -1.32), P(0, 1.05, -0.95)}, (r * 0.15) / BIG, s, {.cols = 6});
    k.spike("youngTip", {P(0, 1.02, -1.0), P(0, 1.1, -0.72), P(0, 0.86, -0.52)}, (r * 0.17) / BIG, s, {.cols = 6, .steps = 4});
  }
  const Vec3 q(k.j("Sand"));
  const auto at = [&](double x, double h, double z) { return q.clone().add(Vec3(x, h - q.y, z - q.z).multiplyScalar(1 / BIG)); };
  const Skin sand = k.on("Sand");
  const double zh = z1 - 0.13;
  const Vec3 under = at(0, -0.1, zh);
  sheet(k.sink("sand"), 7, k.n(22), [&](double u, double v, Vec3& out) { const double r = lerp(0.19, 0.004, v), a = u * TAU, x = cos(a) * r * 1.15, z = sin(a) * r, h = 0.1 * pow(sin((v * PI) / 2), 1.2) * (0.86 + 0.3 * noise(x, 0, z, 0.06, 4)); out = at(x, v != 0 ? h : -0.04, zh + z); }, [&] { return sand; }, [&](const Vec3& p) { return p.clone().sub(under); }, true);
  for (int j = 0; j < 9; j++) {
    const auto f = [&](int n) { return noise(j * 4.3, n * 5.7, 2.2, 1, n); };
    const double a = f(1) * TAU * 1.6 + j, r = 0.06 + 0.13 * f(2), b = 0.008 + 0.012 * f(3);
    k.bead("sand", at(cos(a) * r * 1.15, 0.088 * (1 - pow(r / 0.19, 1.5)) + b * 0.4, zh + sin(a) * r), {b / BIG, (b * 0.75) / BIG, b / BIG}, sand, {.rows = 5, .cols = 7});
  }
  for (const int i : {1, 2}) {
    const Str bone = "Clod" + std::to_string(i);
    const Vec3 o(k.j(bone));
    const Skin s = k.on(bone);
    for (int j = 0; j < 7; j++) {
      const auto f = [&](int n) { return noise(j * 3.7 + i, n * 5.1, i * 9.3, 1, n); };
      const double R = 0.36 + 0.2 * f(1), a = (f(2) - 0.5) * 1.1, e = (f(3) - 0.5) * 0.7, b = 0.012 + 0.02 * f(4);
      k.bead("sand", o.clone().add(Vec3(sin(a) * R, sin(e) * R, -cos(a) * R).multiplyScalar(1 / BIG)), b / BIG, s, {.rows = 5, .cols = 6});
    }
  }
  if (whip(t)) for (const int i : {1, 2, 3}) {
    const Str bone = "Drop" + std::to_string(i);
    const V3 o = k.j(bone);
    const Skin s = k.on(bone);
    for (int j = 0; j < 3; j++) {
      const double d = 0.34 + 0.14 * j, b = 0.034 - 0.007 * j, y = o[1] + (0.02 * j) / BIG;
      k.spike("vinegar", {{o[0] + ((j - 1) * 0.03) / BIG, y, o[2] - (d + b * 1.4) / BIG}, {o[0] + ((j - 1) * 0.03) / BIG, y, o[2] - d / BIG}, {o[0] + ((j - 1) * 0.026) / BIG, y, o[2] - (d - b * 2.6) / BIG}}, b / BIG, s, {.tip = 0.1, .cols = 7, .steps = 5});
    }
  }
}
/** The end of its tail: a point `l` along the last ring from where that begins, `o` to the side the sting bends to; for a whip, the end of the thread. */
auto ending(const Kit& k) {
  const double a = plan(k.traits).ways[5] * DEG, s = whip(k.traits) ? 1 : body(k.traits, "sting");
  const YZ e = crawlerOf(k.skel).joints.tail[6];
  return [a, s, e](double l, double o = 0) { return Vec3(0, e[0] + (sin(a) * l + cos(a) * o) * s, e[1] + (-cos(a) * l + sin(a) * o) * s); };
}
/** The thorns on its plates: which vertices of the sink each is, how far back it stands, and whether on top. It is kept by the kit. */
struct Thorns { Sink* s; struct One { int from, to; double z; bool up; }; List<One> list; };

// ---- what it wears ------------------------------------------------------------------------------------------------------------------------------
void hat(Kit& k) {
  const Plan& M = plan(k.traits);
  const double h = M.h, over = (crawlerOf(k.skel).joints.eye[1] + M.eye * 1.1 - k.need("hat").at.y) / (0.086 * h), t = 0.05;
  const Frame F = frame(k, "hat", 0.086 * h, {.up = max(0.02, over - 0.46), .ahead = -0.42, .tilt = -9});
  const auto P = F.P;
  const auto d = F.d;
  const Skin& s = F.s;
  const double r = F.r;
  const auto same = [&] { return s; };
  const auto brim = [&](double v, double a, double lift) { const double S = sin(a), C = cos(a), R = lerp(0.6, 1.55, v); return P(S * R * (0.98 - 0.13 * v * v * S * S), 0.44 + lift + v * v * (0.62 * S * S - 0.24 * C * C) - 0.06 * v, C * R * 1.08); };
  const auto crown = [&](double v, double a, double lift) {
    const double S = sin(a), C = cos(a), w = clamp((v - 0.62) / 0.38, 0, 1), R = (lerp(0.68, 0.6, min(1, v / 0.62)) + lift) * cos((w * PI) / 2), x = S * R * (1 - 0.16 * v * max(0, C));
    const double y = lerp(min(-0.35, 0.05 - over), 1.23, min(1, v / 0.62)) + 0.24 * sin((w * PI) / 2) + lift * w;
    return P(x, y - 0.34 * w * exp(-pow(x / 0.17, 2)) - 0.06 * w * max(0, C), C * R * 1.1);
  };
  const Vec3 mid = P(0, 0.4, 0);
  for (const V2& e : {V2{t, 1}, V2{0, -1}}) sheet(k.sink("felt"), 8, k.n(40), [&](double u, double v, Vec3& o) { o = brim(v, u * TAU, e[0]); }, same, d(0, e[1], 0), true);
  k.cord("trim", hoop(36, [&](double q) { return brim(1, q, t * 0.5); }), r * 0.05, s, {.closed = true, .cols = 6, .caps = false});
  sheet(k.sink("felt"), 18, k.n(32), [&](double u, double v, Vec3& o) { o = crown(v, u * TAU, 0); }, same, [&](const Vec3& p) { return p.clone().sub(mid); }, true);
  // a band of leather with silver on it, its end tucked in, and the star
  sweep(k.sink("band"), hoop(30, [&](double q) { return crown(0.4, q, 0.025); }), Girth(r * 0.028, r * 0.1), s, {.closed = true, .cols = 6, .up = d(0, 0, 1)});
  for (int i = 1; i < 8; i++) k.bead("star", crown(0.4, (i / 8.0) * TAU, 0.05), r * 0.045, s, {.rows = 5, .cols = 8});
  const Vec3 c = crown(0.43, 0, 0.07), z = d(0, 0.08, 1), x = d(1, 0, 0), y = Vec3().crossVectors(z, x);
  for (int i = 0; i < 5; i++) {
    const double a = (i / 5.0) * TAU;
    const Vec3 w = y.clone().multiplyScalar(cos(a)).addScaledVector(x, sin(a));
    k.spike("star", {c.clone().addScaledVector(w, -r * 0.03), c.clone().addScaledVector(w, r * 0.13), c.clone().addScaledVector(w, r * 0.27)}, r * 0.095, s, {.tip = 0.05, .cols = 6, .flat = 0.45, .up = z, .steps = 5});
    k.bead("star", c.clone().addScaledVector(w, r * 0.27), r * 0.034, s, {.rows = 5, .cols = 7});
  }
}
void shades(Kit& k) {
  const V3& E = crawlerOf(k.skel).joints.eye;
  const Plan& M = plan(k.traits);
  const double eye = M.eye, h = M.h, r = max(eye * 1.18, 0.03 * h);
  const Skin s = k.on("Head");
  const Vec3 out = Vec3(0.2, 0.06, 1).normalize();
  List<Vec3> inner;
  k.sides([&](int g, const Str&) {
    const Vec3 z(out.x * g, out.y, out.z), x = Vec3(0, 1, 0).cross(z).normalize().multiplyScalar(g), y = Vec3(0, 1, 0).addScaledVector(z, -z.y).normalize(), c = Vec3(max(E[0], r * 0.98) * g, E[1], E[2]).addScaledVector(z, eye * 1.16);
    // (its two bumps up, its point down, and drawn out a little to the outside, as such glasses are)
    const auto heart = [&](double q, double f = 1, double dome = 0) {
      const double a = sin(q), X = a * a * a * 0.94, Y = (13 * cos(q) - 5 * cos(2 * q) - 2 * cos(3 * q) - cos(4 * q)) / 16 + 0.12;
      return c.clone().addScaledVector(x, r * f * (X + 0.07 * max(0, X) * max(0, Y))).addScaledVector(y, r * f * (Y + 0.12 * max(0, X))).addScaledVector(z, r * dome);
    };
    k.cord("frame", hoop(34, [&](double q) { return heart(q); }), r * 0.1, s, {.closed = true, .cols = 8, .caps = false});
    for (const int e : {1, -1}) sheet(k.sink("glass"), 5, k.n(28), [&](double u, double v, Vec3& o) { o = heart(u * TAU, 0.97 * (1 - v), 0.03 * e + 0.12 * (1 - pow(1 - v, 2))); }, [&] { return s; }, z.clone().multiplyScalar(e), true);
    const Vec3 hinge = heart(1.12, 1.02);
    const Opt<Vec3> side = k.flesh.hit({0, E[1] - 0.012 * h, 0.075 + 0.02 * h}, {double(g), 0, 0}, 0.3);
    const Vec3 back = side ? side->clone().add(Vec3(0.007 * g, 0, 0)) : hinge.clone().add(Vec3(0, -0.01, -0.09));
    inner.push_back(heart(-0.9, 1.0));
    k.bead("metal", hinge, r * 0.11, s, {.rows = 5, .cols = 8});
    k.cord("frame", {hinge, hinge.clone().lerp(back, 0.5).add(Vec3(0.012 * g, 0.004, 0)), back, back.clone().add(Vec3(-0.002 * g, -0.012, -0.022))}, Girth(r * 0.055, r * 0.09), s, {.cols = 6, .up = Vec3(g, 0, 0)});
  });
  k.cord("frame", {inner[0], inner[0].clone().lerp(inner[1], 0.5).add(Vec3(0, r * 0.12, r * 0.1)), inner[1]}, r * 0.085, s, {.cols = 8});
}
void poncho(Kit& k) {
  const Plan& M = plan(k.traits);
  const double w = M.w, y = k.j("Body")[1], a = M.z0 - 0.062, c = 0.05;
  constexpr const char* bands[]{"wool", "dark", "stripe", "wool", "stripe", "dark", "wool"};
  constexpr int n = 7;
  const auto reach = [&](double f) { return (0.118 + 0.014 * sin(PI * f)) * w; };
  List<Sheet> edges;
  for (int i = 0; i < n; i++) {
    const double f0 = double(i) / n, f1 = double(i + 1) / n;
    edges.push_back(k.cover(bands[i], mapped(Doubles{0, 0.5, 1}, [&](double f) { return Vec3(0, y, lerp(a, c, lerp(f0, f1, f))); }), {.reach = [&](double f) { return reach(lerp(f0, f1, f)); }, .off = 0.0055, .thick = 0.0055, .rows = 3, .cols = 26, .hang = false}));
  }
  // fringes along both its hems, knotted, and a lace of wool across the throat of it
  for (int i = 0; i < n; i++) for (int row = i ? 1 : 0; row <= 3; row++) for (const int col : {0, static_cast<int>(edges[i][row].size()) - 1}) {
    const List<Vec3>& e = edges[i][row];
    const Vec3 &p = e[col], &q = e[col ? col - 2 : 2];
    const Vec3 way = p.clone().sub(q).normalize();
    const int j = ((i * 3 + row) % 3) - 1;
    const Skin s = k.trunkAt(p);
    const auto at = [&](double l, double z = 0) { return p.clone().addScaledVector(way, l).add(Vec3(0, -l * 0.15, z + 0.1 * l * j)); };
    k.bead("fringe", at(0.001), 0.0048, s, {.rows = 5, .cols = 7});
    k.cord("fringe", {at(0), at(0.011), at(0.024, 0.0015 * j)}, Girth(0.0022, 0.0034), s, {.cols = 5});
  }
  const List<Vec3>& front = edges[n - 1][3];
  const int m = (static_cast<int>(front.size()) - 1) / 2;
  k.cord("fringe", mapped(List<int>{m - 6, m - 3, m, m + 3, m + 6}, [&](int i) { return front[i].clone().add(Vec3(0, 0.003, 0.002)); }), 0.0052, k.trunkAt, {.cols = 6});
  for (const int g : {1, -1}) {
    const Vec3 p = front[m].clone().add(Vec3(0.004 * g, 0.006, 0.002));
    const Skin s = k.trunkAt(p);
    k.cord("fringe", {p, p.clone().add(Vec3(0.018 * g, 0.004, 0.012)), p.clone().add(Vec3(0.03 * g, -0.003, 0.024))}, 0.0034, s, {.cols = 5});
    k.bead("stripe", p.clone().add(Vec3(0.031 * g, -0.004, 0.026)), 0.0078, s, {.rows = 6, .cols = 9});
  }
}
void pack(Kit& k) {
  const Plan& M = plan(k.traits);
  const double w = M.w, y = k.j("Body")[1], fat = 0.55 + 0.45 * w;
  const auto at = [&](double v) { return lerp(M.z0, M.z1, v); };
  const auto top = [&](double v) { return y + M.girth(v)[1] + 0.012; };
  const Skin s = k.on("Abdomen");
  const Vec3 S(0, 0, 1), X(1, 0, 0), Y(0, 1, 0);
  // (the thorns on top of its back lie down under the cloth)
  if (const Thorns* th = k.kept.find<Thorns>()) for (const Thorns::One& q : th->list) if (q.up && q.z < at(0.05) && q.z > at(0.92)) for (int i = q.from; i < q.to; i++) th->s->pos[i * 3 + 1] = min(th->s->pos[i * 3 + 1], y);
  k.cover("cloth", mapped(Doubles{0.86, 0.6, 0.35, 0.12}, [&](double v) { return Vec3(0, y, at(v)); }), {.reach = [&](double f) { return 0.108 * w * (0.85 + 0.2 * f); }, .off = 0.006, .thick = 0.005, .rows = 9, .cols = 24, .hang = false, .hem = "hem"});
  k.strap("strap", {0, y, at(0.52)}, S, {.wide = 0.017, .thick = 0.004, .off = 0.0125, .skin = k.trunkAt});
  // the blanket, rolled up, with a strap round each end of it
  const double rz = at(0.3), R = 0.03 * fat, ry = top(0.3) + R * 0.86, L = 0.092 * w;
  lathe(k.sink("roll"), {{0.0005, -L}, {R * 0.9, -L}, {R, -L * 0.94}, {R * 1.03, -L * 0.6}, {R * 0.99, 0}, {R * 1.03, L * 0.6}, {R, L * 0.94}, {R * 0.9, L}, {0.0005, L}}, basis(S, X, Y, Vec3(0, ry, rz)), s, {.cols = 20});
  for (const int g : {1, -1}) {
    k.cord("hem", filled(22, [&](int i) { const double a = (i / 21.0) * TAU * 1.9 + 0.4, q = R * (0.92 - 0.72 * (i / 21.0)); return Vec3(g * (L + 0.001), ry + sin(a) * q, rz + cos(a) * q); }), 0.0026, s, {.cols = 5});
    k.cord("strap", hoop(16, [&](double q) { return Vec3(g * L * 0.58, ry + sin(q) * (R * 1.06 + 0.002), rz + cos(q) * (R * 1.06 + 0.002)); }), Girth(0.0024, 0.0065), s, {.closed = true, .cols = 6, .caps = false, .up = S});
    k.cord("metal", hoop(4, [&](double q) { return Vec3(g * L * 0.58 + cos(q + 0.78) * 0.0085, ry + R * 0.78 + sin(q + 0.78) * 0.0062, rz + R * 0.86 + 0.004); }), 0.0016, s, {.closed = true, .cols = 5, .caps = false});
  }
  // a bag on each side, hung over the back on two straps
  const double bz = at(0.7);
  const Skin back = k.on("Abdomen2");
  const V3 gx = M.girth(0.7);
  k.sides([&](int g, const Str&) {
    const Vec3 c((gx[0] + 0.021) * g, y + 0.012, bz);
    const auto Q = [&](double a, double b, double d) { return c.clone().add(Vec3(a * 0.02 * g - 0.012 * g * b, b * 0.036, d * 0.043)); };
    const auto sq = [](double v, double e) { return sign(v) * pow(abs(v), e); };
    for (const double a : {-0.55, 0.55}) k.cord("strap", {Q(0.2, 0.96, a), Vec3(gx[0] * 0.72 * g, y + gx[1] * 0.86 + 0.014, bz + a * 0.043), Vec3(0, top(0.7) + 0.004, bz + a * 0.043)}, Girth(0.0026, 0.0068), back, {.cols = 6, .up = Y});
    ball(k.sink("leather"), Mat4(), back, {.rows = 12, .cols = 20, .warp = [&](Vec3& p) { p = Q(sq(p.x, 0.6), sq(p.y, 0.55) * (p.y < 0 ? 1.04 : 0.92), sq(p.z, 0.55)); }});
    const auto flap = [&](double v, double d, double o) { const double a = lerp(-0.7, 2.35, v); return Q(0.12 + sin(max(0, a - 0.2) * 0.75) * (1.02 + o), 0.98 + o * 0.6 - max(0, a - 0.6) * 0.62 - (a > 1.4 ? 0.22 * (a - 1.4) * (1 - d * d) : 0), d * (1.03 + o * 0.3)); };
    for (const V2& e : {V2{0.14, 1}, V2{0.03, -1}}) sheet(k.sink("leather"), 10, 10, [&](double u, double v, Vec3& q) { q = flap(v, u * 2 - 1, e[0]); }, [&] { return back; }, [&](const Vec3& p) { return p.clone().sub(c).multiplyScalar(e[1]); });
    k.cord("strap", mapped(List<V2>{{0.1, -1}, {0.5, -1}, {0.85, -1}, {1, -0.7}, {1, 0}, {1, 0.7}, {0.85, 1}, {0.5, 1}, {0.1, 1}}, [&](const V2& q) { return flap(q[0], q[1], 0.09); }), 0.0026, back, {.cols = 5});
    k.cord("strap", {flap(0.82, 0, 0.16), flap(1, 0, 0.16), Q(1.12, -0.42, 0), Q(1.02, -0.86, 0)}, Girth(0.0022, 0.0062), back, {.cols = 6, .up = Vec3(g, 0, 0)});
    k.cord("metal", hoop(4, [&](double q) { return Q(1.2, -0.18 + sin(q + 0.78) * 0.26, cos(q + 0.78) * 0.26); }), 0.0021, back, {.closed = true, .cols = 5, .caps = false});
  });
  // the pan on the one, the pick under the straps on the other
  const Vec3 pan(gx[0] + 0.052, y - 0.004, bz - 0.004);
  const Mat4 pm = basis(S, Vec3(0.96, -0.28, 0).normalize(), Vec3(0.28, 0.96, 0).normalize(), pan);
  lathe(k.sink("metal"), {{0.0005, -0.002}, {0.025, -0.001}, {0.034, 0.0095}, {0.0355, 0.0125}, {0.034, 0.012}}, pm, back, {.cols = 20});
  lathe(k.sink("metal"), {{0.034, 0.0118}, {0.0245, 0.0012}, {0.0005, 0.0004}}, pm, back, {.cols = 20});
  const Vec3 u0(-(gx[0] * 0.62), top(0.7) - 0.006, at(0.98)), u1(-L * 0.62, ry + R * 1.02 + 0.006, rz + 0.055), dir = u1.clone().sub(u0).normalize(), side = Vec3().crossVectors(Y, dir).normalize();
  k.cord("wood", {u0, u0.clone().lerp(u1, 0.5), u1}, 0.0056, s, {.cols = 8});
  for (const int g : {1, -1}) k.spike("metal", {u1.clone().addScaledVector(dir, -0.006).addScaledVector(side, -0.004 * g), u1.clone().addScaledVector(dir, -0.009).addScaledVector(side, 0.026 * g), u1.clone().addScaledVector(dir, -0.024).addScaledVector(side, 0.055 * g)}, 0.0074, s, {.tip = 0.12, .cols = 7});
  k.bead("strap", u1.clone().lerp(u0, 0.42), {0.009, 0.007, 0.009}, s, {.rows = 6, .cols = 9});
}
void mittens(Kit& k) {
  const CrawlerInfo& info = crawlerOf(k.skel);
  const V3& over0 = info.ways.clawOver;
  const double turn = info.ways.clawOpen * DEG;
  k.sides([&](int s, const Str& side) {
    const CrawlerInfo::Claw& mine = *info.claws[s > 0 ? 0 : 1];
    const Vec3 &c = k.skel.at[k.skel.index[side + "Claw"]], &h = k.skel.at[k.skel.index[side + "Finger"]];
    const double r = mine.r, len = mine.tip.length();
    const Vec3 z = mine.tip.clone().normalize(), up(over0[0] * s, over0[1], over0[2]), x = Vec3().crossVectors(z, up).normalize();
    Vec3 y = Vec3().crossVectors(z, x).normalize();
    if (y.dot(up) < 0) y.negate();
    const auto at = [&](double a, double b, double d = 0) { return c.clone().addScaledVector(z, a * len).addScaledVector(y, b * r).addScaledVector(x, d * r); };
    const Skin claw = k.on(side + "Claw");
    const double fat = 1.14 + 0.4 * clamp(1.15 - r / 0.06, 0, 1), R = r * fat;
    // the hand of it in stripes, round at the end; lathes along the claw, flattened a little
    const auto tube = [&](const Vec3& o, const Vec3& way, const Vec3& over, const Skin& skin, const List<V2>& prof, const auto& striped, int parts) {
      const Vec3 sx = Vec3().crossVectors(way, over).normalize();
      const Mat4 m = basis(sx, way, Vec3().crossVectors(sx, way), o);
      const Curve f(mapped(prof, [](const V2& q) { return Vec3(q[0], q[1], 0); }));
      for (int i = 0; i < parts; i++) lathe(k.sink(striped(i) ? "stripe" : "wool"), filled(7, [&](int j) { const Vec3 p = f((i + j / 6.0) / parts); return V2{max(0.0004, p.x + (j == 0 || j == 6 ? -0.0006 : 0.0012)), p.y}; }), m, skin, {.cols = k.n(20)});
    };
    tube(at(0, -0.06), z, y, claw, {{R * 0.8, -0.02 * len}, {R * 1.05, 0.2 * len}, {R * 1.12, 0.5 * len}, {R * 1.02, 0.8 * len}, {R * 0.76, 1.02 * len}, {R * 0.4, 1.12 * len}, {0.0005, 1.15 * len}}, [](int i) { return i % 2 != 0; }, 7);
    // its thumb, on the finger that moves
    const Skin f = k.on(side + "Finger");
    const Vec3 t0 = h.clone().addScaledVector(y, r * 0.06), way = z.clone().multiplyScalar(cos(turn)).addScaledVector(y, sin(turn)).normalize();
    const double T = R * 0.66;
    tube(t0, way, y, f, {{T * 0.7, -0.24 * len}, {T * 1.08, -0.04 * len}, {T * 1.08, 0.16 * len}, {T * 1.02, 0.34 * len}, {T * 0.86, 0.52 * len}, {T * 0.5, 0.63 * len}, {0.0005, 0.67 * len}}, [](int i) { return i == 3; }, 5);
    // a ribbed cuff, turned over, and a bobble on it
    const double Q = R * 0.94;
    const auto axis = [&](double a, double q, double g) { return at(a, 0).addScaledVector(y, cos(q) * Q * g).addScaledVector(x, sin(q) * Q * g); };
    lathe(k.sink("cuff"), {{Q * 0.62, -0.2 * len}, {Q * 0.96, -0.19 * len}, {Q * 1.02, -0.1 * len}, {Q * 1.04, 0.08 * len}, {Q * 0.98, 0.14 * len}, {Q * 0.7, 0.14 * len}}, basis(x, z, Vec3().crossVectors(x, z), at(0, 0)), claw, {.cols = 20});
    for (int i = 0; i < 14; i++) { const double q = (i / 14.0) * TAU; k.cord("cuff", {axis(-0.19, q, 0.97), axis(-0.03, q, 1.06), axis(0.13, q, 1)}, Q * 0.085, claw, {.cols = 5}); }
    k.bead("stripe", axis(-0.03, 0.5 * -s, 1.24), Q * 0.27, claw, {.rows = 7, .cols = 10});
  });
}
void cork(Kit& k) {
  const bool thin = whip(k.traits);
  const auto P = ending(k);
  const double g = thin ? 0.55 : k.b("sting");
  const Vec3 a = thin ? P(-0.02) : P(0.012, 0.004), b = thin ? P(0.03) : P(0.068, 0.062), y = b.clone().sub(a).normalize(), x(1, 0, 0), z = Vec3().crossVectors(x, y);
  const double r = 0.031 * g, L = a.distanceTo(b) + 0.012 * g;
  const Mat4 m = basis(x, y, z, a);
  const Skin s = k.on("Tail6");
  const auto p = [&](double q, double R, double h) { return a.clone().addScaledVector(x, sin(q) * R * r).addScaledVector(z, cos(q) * R * r).addScaledVector(y, h * L); };
  const auto big = [&](const List<V2>& prof) { return mapped(prof, [&](const V2& q) { return V2{q[0] * r, q[1] * L}; }); };
  // narrow where it went into the bottle, a mushroom at the other end
  lathe(k.sink("cork"), big({{0.0005, 0}, {0.78, 0}, {0.86, 0.03}, {0.84, 0.42}, {0.92, 0.52}, {1.12, 0.62}, {1.18, 0.78}, {1.06, 0.95}, {0.7, 1.02}, {0.0005, 1.03}}), m, s, {.cols = 20});
  for (int i = 0; i < 16; i++) {
    const auto f = [&](int n) { return noise(i * 3.3, n * 7.1, 1.7, 1, n); };
    const double h = 0.06 + 0.84 * f(1), R = h < 0.45 ? 0.855 : h < 0.62 ? lerp(0.86, 1.12, (h - 0.45) / 0.17) : 1.15;
    k.bead("speck", p(i * 2.4 + f(2), R * 0.985, h), {r * 0.07, r * (0.07 + 0.1 * f(3)), r * 0.07}, s, {.rows = 4, .cols = 6});
  }
  k.cord("wire", hoop(18, [&](double q) { return p(q, 0.93, 0.3); }), r * 0.05, s, {.closed = true, .cols = 5, .caps = false});
  for (int i = 0; i < 4; i++) { const double q = (i / 4.0) * TAU + 0.6; k.cord("wire", {p(q, 0.93, 0.3), p(q, 1, 0.52), p(q, 1.22, 0.7), p(q, 1.1, 0.96), p(q, 0.62, 1.06)}, r * 0.05, s, {.cols = 5}); }
  lathe(k.sink("cap"), big({{0.0005, 1.0}, {0.6, 1.02}, {0.66, 1.05}, {0.56, 1.1}, {0.0005, 1.12}}), m, s, {.cols = 18});
  tie(k, "bow", "cap", p(PI, 1.02, 0.3), {.x = x, .out = z.clone().negate(), .w = r * 1.35, .skin = s, .high = 0.4, .tails = 0.95});
}
void lamp(Kit& k) {
  const List<YZ>& T = crawlerOf(k.skel).joints.tail;
  const bool thin = whip(k.traits);
  const int n = thin ? 3 : 5;
  const Vec3 h(k.j("Hang")), c(0, T[n][0], T[n][1]), way = c.clone().sub(Vec3(0, T[n - 1][0], T[n - 1][1])).normalize();
  const Skin s = k.on("Tail" + std::to_string(n));
  const double r = thin ? 0.03 : 0.043;
  if (thin) k.cord("strap", hoop(12, [&](double q) { return c.clone().add(Vec3(sin(q) * 0.0135, 0, 0)).addScaledVector(Vec3(1, 0, 0).cross(way), cos(q) * 0.0135); }), Girth(0.003, 0.0085), s, {.closed = true, .cols = 6, .caps = false, .up = way});
  else {
    const List<RingPoint> q = k.strap("strap", c.clone().addScaledVector(way, -0.016), way, {.wide = 0.019, .thick = 0.0045, .off = 0.002, .limbs = true, .skin = [&](const Vec3&) { return s; }, .of = k.only({"Tail5"})});
    clasp(k, "ring", q[0], 0.017, Vec3(1, 0, 0), s);
  }
  k.cord("ring", hoop(12, [&](double q) { return h.clone().add(Vec3(0, sin(q) * 0.0085, cos(q) * 0.0085)); }), 0.0022, s, {.closed = true, .cols = 5, .caps = false});
  lantern(k, h.clone().add(Vec3(0, -0.006, 0)), r, k.on("Hang"));
}
List<WearDef> WEAR() {
  return {
    {.id = "scorpion-hat", .label = "Ten-gallon hat", .about = "With a star on it. In these parts it is the one with the pincers who says when it is noon.", .slot = "head",
     .channels = {{"felt", {"felt", "#a8743f"}}, {"trim", {"braid", "#e6cf96"}}, {"band", {"leather", "#4a2a1a"}}, {"star", {"metal", "#e2b43c"}}}, .build = hat},
    {.id = "scorpion-shades", .label = "Heart-shaped sunglasses", .about = "For looking friendly. It works up to about one arm's length.", .slot = "face",
     .channels = {{"frame", {"plastic", "#e2447a"}}, {"glass", {"glass", "#ff8fb4", 0.5}}, {"metal", {"metal", "#e8c25a"}}}, .build = shades},
    {.id = "scorpion-poncho", .label = "Poncho", .about = "Woven in seven colours, all of them full of sand. It is worn without a word.", .slot = "body",
     .channels = {{"wool", {"knit", "#c5532e"}}, {"stripe", {"knit", "#efd9a4"}}, {"dark", {"knit", "#31424f"}}, {"fringe", {"knit", "#f3e5c0"}}}, .build = poncho},
    {.id = "scorpion-pack", .label = "Prospector's pack", .about = "A blanket roll, two bags, a pan and a pick. There is gold in those hills, and nobody has ever tried to take its claim.", .slot = "back",
     .channels = {{"cloth", {"check", "#a33a2c"}}, {"hem", {"braid", "#e2c886"}}, {"roll", {"knit", "#5d7d86"}}, {"leather", {"leather", "#8a552e"}}, {"strap", {"leather", "#4a2c1c"}}, {"metal", {"metal", "#bcc0c2"}}, {"wood", {"plastic", "#b5884e"}}}, .build = pack},
    {.id = "scorpion-mittens", .label = "Mittens", .about = "Knitted by somebody's aunt so that it can shake hands at last. Nobody has yet, but it is winter only once a year.", .slot = "feet",
     .channels = {{"wool", {"knit", "#2f7f8f"}}, {"stripe", {"knit", "#f4ecd8"}}, {"cuff", {"knit", "#d9583f"}}}, .build = mittens},
    {.id = "scorpion-cork", .label = "A cork on it", .about = "With its wire and a bow, by order of the landlady. It comes off with a pop that everybody has learned to run from.", .slot = "tail",
     .channels = {{"cork", {"felt", "#d9ac72"}}, {"speck", {"felt", "#8f6236"}}, {"wire", {"metal", "#d3c08a"}}, {"cap", {"metal", "#c23a34"}}, {"bow", {"cloth", "#e8e2d2"}}}, .build = cork},
    {.id = "scorpion-lantern", .label = "Lantern on the tail", .about = "It walks at night and likes to be seen coming; it is a matter of manners. The lantern hangs straight whatever the tail does.", .slot = "tail",
     .channels = {{"iron", {"metal", "#5a5f63"}}, {"pane", {"glass", "#ffe9a8", 0.45}}, {"flame", {"glow", "#ffb52e"}}, {"strap", {"leather", "#6a3f24"}}, {"ring", {"metal", "#d8ae4a"}}}, .build = lamp},
  };
}
/** What hangs from its tail hangs straight down, whatever the tail and the body do; where the tail lies on the ground (`lie`), it lies there too. */
void upright(APose& p, double lie, double sway) {
  if (!p.skel.has("Hang")) return;
  const Vec3 X(1, 0, 0), Z(0, 0, 1);
  Quat q = Quat().setFromAxisAngle(X, -p.up * DEG).multiply(Quat().setFromAxisAngle(Z, p.roll * DEG));
  List<int> line;
  for (int b = p.skel.parent[p.skel.index["Hang"]]; b > 0; b = p.skel.parent[b]) line.push_back(b);
  for (auto b = line.rbegin(); b != line.rend(); ++b) if (const Quat* t = p.turns.get(p.skel.names[*b])) q.multiply(*t);
  p.turns.set("Hang", q.invert().multiply(Quat().setFromAxisAngle(X, 96 * lie * DEG)).multiply(Quat().setFromAxisAngle(Z, sway * DEG)));
}
OwnClips hung(OwnClips clips) {
  for (auto& e : clips) if (e.second) e.second = e.second->with({.fn = [fn = e.second->fn, n = e.first](APose& p, double t, double u, const A& a) {
    fn(p, t, u, a);
    upright(p, n == "Sleep" || n == "Dead" ? 1 : n == "FallAsleep" ? ramp(t, 1, 2.2) : n == "Die" ? ramp(t, 0.15, 0.7) : 0, (n == "Run" || n == "Happy" ? 15 : 7) * wave(u * 2 + 0.3));
  }});
  return clips;
}

// ---- the four a species is made of: its bones, its body, its coat, and whatever else is on it ---------------------------------------------------
Skel skeleton(const Traits& t) {
  const Plan& M = plan(t);
  Skel s = crawler(onLegs(bones(t), body(t, "legs")), {.head = 0.2, .clawOver = {0.47, 0.88, 0}, .jaw = {0, 30, 0}});
  const double y = s.j("Body")[1];
  s.kept.set(Ways{M.ways});
  // the young sit just under the skin of the back, two to each half of it
  constexpr V2 seats[]{{0.1, 0.42}, {0.34, -0.42}, {0.6, 0.4}, {0.8, -0.3}};
  for (int i = 0; i < 4; i++) { const double v = seats[i][0], x = seats[i][1]; const V3 g = M.girth(v); s.bone("Young" + std::to_string(i + 1), i < 2 ? "Abdomen" : "Abdomen2", {g[0] * x, y + g[1] * sqrt(1 - x * x) * 0.9, lerp(M.z0, M.z1, v)}); }
  s.bone("Sand", "Tow", s.j("Body"));
  // where a lantern is hung: on the underside of the tail's last ring, or on the thread
  { const int n = whip(t) ? 3 : 5; const YZ at = crawlerOf(s).joints.tail[n]; s.bone("Hang", "Tail" + std::to_string(n), {0, at[0] - (whip(t) ? 0.02 : M.thickTail * 1.02 + 0.008), at[1]}); }
  for (const int n : {1, 2}) s.bone("Clod" + std::to_string(n), "Tow", {0, y * 0.75, -0.05});
  if (whip(t)) { const V3 at = s.j("Tail1"); for (const int n : {1, 2, 3}) s.bone("Drop" + std::to_string(n), "Abdomen2", {0, at[1], at[2] + 0.02}); }
  return s;
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const Plan& M = plan(t);
  const double w = M.w, h = M.h, z0 = M.z0, z1 = M.z1, y = k.j("Body")[1], st = body(t, "stout");
  const CrawlerJoints& J = crawlerOf(k.skel).joints;
  const Kit::Local B = k.local("Body"), H = k.local("Head", h);
  f.cell = 0.0112;
  // (the claws of its feet are smaller than a cell where it is seen from afar)
  f.finer('y', -0.02, 0.03, 1.8);
  // the shield over its front half: two lobes in front with a notch between them, a furrow down the middle, and one to every leg
  f.tube({.part = "shield", .bones = {"Body", "Head"}, .keys = {{B(0, 0, -0.088), {0.116 * w, 0.064, 0.05}}, {B(0, 0.004, -0.02), {0.122 * w, 0.076, 0.056}}, {B(0, 0.004, 0.065), {0.1 * lerp(w, h, 0.5), 0.074, 0.056}}, {H(0, 0, 0.075), {0.078 * h, 0.056 * h, 0.044}}}, .k = 0.014, .e = 2.5, .cap = 0.4});
  f.both([&] {
    f.ball({.part = "shield", .bone = "Head", .at = H(0.046, 0.012, 0.072), .r = {0.042 * h, 0.042 * h, 0.044 * h}, .k = 0.022});
    f.crease({H(0.012, 0.09, 0.03), H(0.05, 0.075, -0.012), B(0.105 * w, 0.03, 0.03)}, 0.01, 0.01, "shield");
    f.crease({B(0.02, 0.085, -0.045), B(0.075 * w, 0.07, -0.038), B(0.118 * w, 0.02, -0.03)}, 0.01, 0.009, "shield");
  });
  f.crease({B(0, 0.09, -0.085), B(0, 0.095, 0), H(0, 0.075, 0.1), H(0, 0.03, 0.125)}, 0.011, 0.016, "shield");
  // the plates of its back, each over the next one
  for (int i = PLATES - 1; i >= 0; i--) {
    const double a = double(i) / PLATES, c = double(i + 1) / PLATES;
    const auto at = [&](double v) { return V3{0, y, lerp(z0, z1, v)}; };
    plate(k, "plate" + std::to_string(i), i < 1 ? List<Str>{"Body", "Abdomen"} : i < 3 ? List<Str>{"Abdomen"} : i < 4 ? List<Str>{"Abdomen", "Abdomen2"} : List<Str>{"Abdomen2"}, at(a), at(c), M.girth(a), M.girth(c));
  }
  // the combs under it, that it feels the ground with
  f.both([&] { f.tube({.part = "comb", .bones = {"Body"}, .keys = {{B(0.022, -0.052, -0.075), 0.013}, {B(0.06, -0.062, -0.1), 0.012}, {B(0.098 * w, -0.058, -0.135), 0.009}}, .k = 0.006}); });
  // chelicerae: the two small pincers it eats with
  const V3 &j0 = J.jaws[0], &j1 = J.jaws[1];
  f.both([&] { f.limb("jaw", 0.008, [&] { f.tube({.part = "jaw", .bones = {"LeftJaw"}, .keys = {{{j0[0], j0[1] + 0.004, j0[2] - 0.03}, {0.024 * h, 0.022 * h}}, {{j0[0], j0[1], lerp(j0[2], j1[2], 0.4)}, {0.027 * h, 0.026 * h}}, {{j1[0], j1[1] + 0.006, lerp(j0[2], j1[2], 0.85)}, {0.015 * h, 0.017 * h}}}, .k = 0.006}); }); });
  legs(k, [&](int i) {
    const double stout[]{whip(t) ? 0.72 : 0.94, 1, 1.04, 1.12};
    LegLook l = LEGS().spider.by(0.026 * st * stout[i]);
    l.coxa = 1.2;
    l.flat = 0.8;
    return l;
  });
  const double q = body(t, "grip");
  pincers(k, [&](std::string_view side) { const double z = J.arms->size[side == "Left" ? 0 : 1], r = sqrt(z) * 0.026 * lerp(1, q, 0.45); return PincerLook{.arm = r, .fore = r * 1.22, .palm = {0.045 * q, 0.054 * q}, .finger = 0.5 * pow(q, -0.45), .bow = 0.15 + 0.05 * q}; });
  const auto seg = [](int i) { return "seg" + std::to_string(i + 1); };
  const auto ring = [](int i) { return "Tail" + std::to_string(i + 1); };
  if (whip(t)) {
    // two short rings, and out of them the thread (`parts`)
    f.limb("tail", 0.01, [&] { for (const int i : {1, 0}) { const YZ &a = J.tail[i], &c = J.tail[i + 1]; const double r = 0.03 - 0.007 * i; plate(k, seg(i), {ring(i)}, {0, a[0], a[1]}, {0, c[0], c[1]}, {r, r, r}, {r * 0.9, r * 0.9, r * 0.9}); } });
    return;
  }
  f.limb("tail", 0.012, [&] {
    for (int i = 0; i < 5; i++) {
      constexpr double thin[]{1.04, 1, 0.97, 0.95, 0.93};
      const YZ &a = J.tail[i], &c = J.tail[i + 1];
      const double r = M.thickTail * thin[i] * (i == 4 ? 0.98 : 1), d = M.ways[i] * DEG;
      const auto P = [&](double v, double x = 0, double o = 0) { return V3{x, lerp(a[0], c[0], v) + cos(d) * o, lerp(a[1], c[1], v) + sin(d) * o}; };
      f.tube({.part = seg(i), .bones = {ring(i)}, .keys = {{P(0.02), {r * 0.74, r * 0.72}}, {P(0.28), {r * 0.98, r * 0.92}}, {P(0.72), {r * 1.1, r * 1.04}}, {P(0.97), {r * 0.84, r * 0.82}}}, .k = 0.004, .e = 2.9, .cap = 0.5});
      // the keels along it
      f.both([&] { for (const V2& e : {V2{0.8, 0.76}, V2{0.94, -0.5}}) { const double x = e[0], o = e[1]; f.crease({P(0.14, r * x * 0.95, r * o), P(0.5, r * x * 1.06, r * o * 1.05), P(0.92, r * x, r * o)}, 0.0085, -0.0075, seg(i)); } });
    }
    const YZ &a = J.tail[5], &c = J.tail[6];
    const double s = body(t, "sting") * pow(body(t, "fat"), 0.35);
    const auto P = [&](double v) { return V3{0, lerp(a[0], c[0], v), lerp(a[1], c[1], v)}; };
    f.tube({.part = "bulb", .bones = {"Tail6"}, .keys = {{P(0.06), 0.024 * s}, {P(0.42), {0.042 * s, 0.041 * s}}, {P(0.8), {0.036 * s, 0.035 * s}}, {P(1.08), 0.017 * s}}, .k = 0.006, .cap = 0.8});
  });
}

void armour(Spot& p, const Rec<RGB>& c, const Traits& t, bool shell);
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const double seed = t.seed, n = noise(p.x, p.y, p.z, 0.05, seed), top = edge(p.ny, -0.15, 0.3);
  const LegPart* l = legOf(p);
  const bool claw = p.part == "palm" || p.part == "finger" || p.part == "forearm" || p.part == "arm", seg = startsWith(p.part, "seg"), back = startsWith(p.part, "plate");
  const Str& pat = t.pattern;
  const RGB &light = c["light"], &dark = c["dark"], &mark = c["mark"], &tips = c["tips"];
  if (p.on == "whip") { p.set(c["tail"]).mix(dark, 0.5 * edge(mod(p.along * 26, 1), 0.7, 0.1)); return; }
  if (l) {
    p.set(c["legs"]).mix(light, 0.45 * p.under(-30, 30));
    if (pat == "banded") p.mix(mark, l->piece == "coxa" ? 0 : 0.8 * edge(p.s, 0.62, 0.05));
    if (pat == "mottled") p.mix(mark, 0.5 * grime(p, 0.05, seed + 3, 0.4));
    if (l->piece == "foot") p.mix(tips, 0.75 * edge(p.s, 0.86, 0.06));
    if (l->piece != "coxa") p.mix(dark, 0.7 * joints(p, 0.045));
  } else if (claw) {
    const double f = p.part == "finger" ? edge(p.s, 0.22 + 0.1 * n, 0.05) : p.part == "palm" ? edge(p.s, 0.72 + 0.05 * n, 0.03) : 0;
    p.set(c["claws"]).mix(light, 0.5 * (p.part == "palm" ? edge(-p.ny, 0.45, 0.3) : p.under(-30, 30))).mix(tips, 0.92 * f);
    if (p.part == "arm" || p.part == "forearm") p.mix(dark, 0.65 * joints(p, 0.05));
    if (pat == "mottled") p.mix(mark, 0.45 * (1 - f) * grime(p, 0.06, seed + 5, 0.4));
  } else if (seg) {
    p.set(c["tail"]).mix(light, 0.35 * p.under(-40, 30));
    if (pat == "edged" && p.part == "seg5") p.mix(dark, 0.7);
    if (pat == "banded") p.mix(mark, 0.8 * edge(p.s, 0.5, 0.05));
    if (pat == "mottled") p.mix(mark, 0.5 * grime(p, 0.05, seed + 7, 0.4));
    p.mix(dark, 0.7 * (1 - edge(p.s, 0.06, 0.05))).mix(dark, 0.7 * edge(p.s, 0.93, 0.04));
  } else if (p.part == "bulb") p.set(c["bulb"]).mix(c["sting"], 0.7 * edge(p.s, 0.78, 0.1));
  else if (p.part == "jaw") p.set(c["claws"]).mix(light, 0.25).mix(tips, 0.8 * edge(p.s, 0.72, 0.06));
  else if (p.part == "comb") p.set(light).mix(dark, 0.6 * edge(mod(p.s * 9, 1), 0.6, 0.1));
  else {
    p.set(c["shell"]);
    // under it: pale, in bands
    p.mix(light, 0.75 * edge(-p.ny, 0.35, 0.2));
    const double x = abs(p.x) / plan(t).w;
    if (pat == "striped") p.mix(mark, 0.9 * top * edge(x, 0.036, 0.008) * (1 - edge(x, 0.082 + 0.012 * n, 0.01)));
    if (pat == "mottled") p.mix(mark, 0.62 * top * grime(p, 0.08, seed, 0.42)).mix(light, 0.4 * top * edge(cloud(p.x, p.y, p.z, 0.05, seed + 9), 0.62, 0.05));
    if (pat == "banded" && back) p.mix(mark, 0.85 * top * (1 - edge(p.s, 0.4, 0.06)));
    if (pat == "edged" && !back) p.mix(mark, 0.6 * top * (1 - edge(abs(p.x) + 0.35 * max(0, p.z), 0.05, 0.02)) * edge(noise(p.x, p.y, p.z, 0.03, 4), 0.3, 0.2));
    if (pat == "edged" && back) p.mix(mark, 0.5 * top * (1 - edge(p.s, 0.45, 0.2)));
    if (back) seams(p, p.s, light, dark, {.rim = pat == "plain" ? 0.3 : 0.75, .dark = 0.8});
    if (p.on == "lid") p.set(c["shell"]).tone(1.15).mix(light, 0.16);
  }
  armour(p, c, t, back || seg || claw || p.part == "shield");
}

void parts(Kit& k) {
  const Traits& t = k.traits;
  const Plan& M = plan(t);
  const double h = M.h, z0 = M.z0, z1 = M.z1, y = k.j("Body")[1], stout = body(t, "stout");
  const CrawlerJoints& J = crawlerOf(k.skel).joints;
  const Kit::Local H = k.local("Head", h);
  const List<YZ>& T = J.tail;
  k.eye({.at = J.eye, .r = M.eye, .dir = V3{0.24, 0.1, 1}, .iris = 0.68, .pupil = 0.55, .lid = body(t, "eyes") < 0.6 ? 4.0 : 18.0, .slant = -6, .rim = 0.16, .glint = 0.28});
  for (const V3& e : {V3{0.9, 0.36, 0.012}, V3{1, 0.08, 0.0105}}) orb(k, H(0.03, 0.012, 0.045), e[2] * h, {e[0], 0.3, e[1]});
  // teeth on the cutting edges
  for (const char* side : {"Left", "Right"}) {
    const double z = J.arms->size[side[0] == 'L' ? 0 : 1];
    constexpr int n = 6;
    for (int i = 0; i < n; i++) k.bead("nip", clawEdge(k, side, lerp(0.16, 0.88, double(i) / (n - 1))), 0.0072 * z * (1 - (0.4 * i) / n) * (i % 2 ? 0.75 : 1.1), k.on(Str(side) + "Claw"), {.rows = 5, .cols = 7});
  }
  k.sides([&](int s, const Str& side) { const V3& e = J.jaws[1]; for (const int g : {1, -1}) k.spike("sting", {{(e[0] + 0.007 * g) * s, e[1] + 0.012, e[2] - 0.016}, {(e[0] + 0.008 * g) * s, e[1] + 0.004, e[2] + 0.004}, {(e[0] + 0.001 * g) * s, e[1] - 0.004, e[2] + 0.02}}, 0.0065 * h, k.on(side + "Jaw"), {.cols = 6, .steps = 4}); });
  tips(k, 0.02 * sqrt(stout), 0.0048 * sqrt(stout), "thorn");
  if (whip(t)) {
    const Curve line(filled(static_cast<int>(T.size()) - 1, [&](int i) { return Vec3(0, T[i + 1][0], T[i + 1][1]); }));
    const auto skin = k.chain({"Tail2", "Tail3", "Tail4", "Tail5", "Tail6"});
    k.coat("whip", [&](Sink& sink) { sweep(sink, filled(41, [&](int i) { return line(i / 40.0); }), [&](double v) { return Girth(lerp(0.0125, 0.0045, v) * (1 + 0.16 * mod(round(v * 40), 2))); }, [&](const Vec3& q) { return skin(q); }, {.cols = k.n(8), .caps = true}); });
  } else {
    // the sting itself, out of the end of the bulb, bent down
    const auto P = ending(k);
    k.spike("sting", {P(-0.012, 0), P(0.024, 0.006), P(0.052, 0.03), P(0.062, 0.066)}, 0.0165 * body(t, "sting"), k.on("Tail6"), {.tip = 0.05, .cols = 9, .steps = 9});
  }
  const auto ring = [](int i) { return "Tail" + std::to_string(i + 1); };
  // a stretch of an arm: from one joint to the next, `v` of the way, by the bone it is on
  struct Reach { const Vec3 &from, &to; double v, r; const char* bone; };
  // thorns on the edges of the plates, down the tail and on the arms
  const double th = body(t, "thorns");
  if (th > 0.05) {
    List<Spine> row;
    for (int i = 1; i < 6; i++) {
      const double v = (i + 0.78) / PLATES;
      const V3 g = M.girth(v), from{0, y, lerp(z0, z1, v)};
      row.push_back({.from = from, .way = {g[0], g[1] * 0.42, -0.02}, .len = 0.03 * th, .r = 0.0085 * sqrt(th), .bend = {0, 0.1, -0.35}});
      if (t.options["armor"] == "battered") row.push_back({.from = from, .way = {g[0] * 0.42, g[1], -0.01}, .len = 0.024 * th, .r = 0.0085 * sqrt(th), .bend = {0, 0.1, -0.4}});
    }
    Sink& s = k.sink("thorn");
    List<Thorns::One> list;
    for (const Spine& q : row) { const int from = s.count(); spines(k, "thorn", {q}, {.cols = 6}); list.push_back({from, s.count(), q.from[2], q.way[1] > q.way[0]}); }
    k.kept.set(Thorns{&s, list});
    if (!whip(t)) for (int i = 0; i < 5; i++) {
      const YZ &a = T[i], &q = T[i + 1];
      const double d = M.ways[i] * DEG;
      const V3 o{0, lerp(a[0], q[0], 0.8), lerp(a[1], q[1], 0.8)};
      spines(k, "thorn", {{.from = o, .way = {0.6, cos(d), sin(d)}, .len = 0.022 * th, .r = 0.007 * sqrt(th)}, {.from = o, .way = {1, -0.2 * cos(d), -0.2 * sin(d)}, .len = 0.016 * th, .r = 0.006 * sqrt(th)}}, {.bone = ring(i), .cols = 5});
    }
    // (a row along the inside of the arms, that a whip scorpion holds its supper with)
    k.sides([&](int, const Str& side) {
      const Vec3 a(k.j(side + "Arm")), c(k.j(side + "Forearm")), e(k.j(side + "Wrist")), out(0, 0.35, 1);
      for (const Reach& q : {Reach{a, c, 0.75, 0, "Arm"}, Reach{c, e, 0.35, 0, "Forearm"}, Reach{c, e, 0.75, 0, "Forearm"}}) {
        const Opt<Vec3> g = k.flesh.hit(q.from.clone().lerp(q.to, q.v), out, 0.2);
        if (g) k.spike("thorn", {g->clone().addScaledVector(out, -0.006), g->clone().addScaledVector(out, 0.016 * th), g->clone().addScaledVector(out, 0.028 * th)}, 0.007 * sqrt(th), k.on(side + q.bone), {.cols = 6, .steps = 3});
      }
    });
  }
  if (t.options["light"] == "lit") {
    // light along the hind edge of its plates, in spots down its tail and its arms, and round its shield
    const auto arc = [&](double z, const V3& g, double to, double off = 1.015) { return filled(13, [&](int i) { const double a = lerp(-to, to, i / 12.0) * DEG; return Vec3(sin(a) * g[0] * off, y + cos(a) * g[1] * off, z); }); };
    const auto glow = [&](const Vec3& at, const V3& way, double r, const Str& bone) {
      const Vec3 n = Vec3(way).normalize();
      const Opt<Vec3> g = k.flesh.hit(at, n, 0.2);
      if (g) k.bead("lamp", g->clone().addScaledVector(n, r * 0.1), r, k.on(bone), {.rows = 6, .cols = 9});
    };
    for (int i = 0; i < PLATES; i++) { const double v = (i + 0.93) / PLATES; sweep(k.sink("lamp"), arc(lerp(z0, z1, v), M.girth(v), 74, 1.05), [](double q) { return Girth(0.0056 * sqrt(sin(PI * clamp(q, 0.03, 0.97)))); }, [&](const Vec3& p) { return k.skinAt(p); }, {.cols = 6, .caps = true}); }
    k.sides([&](int s, const Str&) { for (int i = 0; i < 4; i++) glow(Vec3(0, M.y0, lerp(-0.055, 0.075, i / 3.0)), {double(s), 0.42, 0}, 0.0088, "Body"); });
    if (!whip(t)) for (int i = 0; i < 5; i++) {
      const YZ &a = T[i], &q = T[i + 1];
      const double d = M.ways[i] * DEG;
      for (const V2& e : {V2{0.35, 0.0072}, V2{0.68, 0.0088}}) k.sides([&](int s, const Str&) { glow(Vec3(0, lerp(a[0], q[0], e[0]), lerp(a[1], q[1], e[0])), {double(s), 0.5 * cos(d), 0.5 * sin(d)}, e[1], ring(i)); });
    }
    k.sides([&](int s, const Str& side) {
      const Vec3 a(k.j(side + "Arm")), c(k.j(side + "Forearm")), e(k.j(side + "Wrist")), f(k.j(side + "Claw"));
      for (const Reach& q : {Reach{a, c, 0.6, 0.0075, "Arm"}, Reach{c, e, 0.35, 0.0085, "Forearm"}, Reach{c, e, 0.68, 0.0095, "Forearm"}, Reach{e, f, 0.3, 0.0085, "Wrist"}, Reach{e, f, 0.62, 0.011, "Wrist"}, Reach{e, f, 0.95, 0.0085, "Wrist"}}) glow(q.from.clone().lerp(q.to, q.v), {s * 0.5, 1, 0}, q.r, side + q.bone);
    });
  }
  places(k, {.noNeck = true});
  props(k);
}

SpeciesDef species() {
  return {
    .id = "scorpion",
    .label = "Scorpion",
    .about = "Two pincers in front, a sting behind that comes over the top, and not one bad word about anybody who watches where he sits down.",
    .group = "small",
    .plan = "crawler",
    .scale = 0.2,
    .sliders = {
      {"legs", {"Legs", 0.7, 1.7}},
      {"stout", {"Stoutness of the legs", 0.5, 1.6}},
      {"wide", {"Width", 0.7, 1.35}},
      {"long", {"Length of the hind body", 0.75, 1.4}},
      {"head", {"Head", 0.75, 1.4}},
      {"eyes", {"Eyes", 0.45, 1.5}},
      {"claws", {"Pincers", 0.55, 1.6}},
      {"grip", {"Breadth of the pincers", 0.5, 1.6}},
      {"arms", {"Length of the arms", 0.75, 1.5}},
      {"tail", {"Tail", 0.6, 1.5}},
      {"fat", {"Thickness of the tail", 0.6, 1.7}},
      {"sting", {"Sting", 0.6, 1.7}},
      {"thorns", {"Thorns", 0, 2, 0}},
    },
    .options = {
      {"tail", {"Tail", {"sting", "whip"}}},
      {"big", {"Pincers", {"alike", "left", "right"}}},
      {"armor", {"Armour", {"smooth", "grained", "battered"}}},
      {"light", {"Glows in the dark", {"none", "lit"}}},
    },
    .patterns = {"plain", "edged", "striped", "mottled", "banded"},
    .colors = {{"shell", "#d9a441"}, {"light", "#f6dc98"}, {"dark", "#5f3c1a"}, {"mark", "#a86a26"}, {"legs", "#e9bf62"}, {"claws", "#dba545"}, {"tips", "#6b3a1c"}, {"tail", "#d9a441"}, {"bulb", "#8a4f22"}, {"sting", "#2a1712"}, {"eyes", "#4f8f8a"}, {"glow", "#8dfff0"}},
    .breeds = {
      {"desert", {.label = "Desert scorpion", .about = "Yellow as the sand, quick, with thin pincers. The thinner the pincers, the more one should mind the other end.", .body = {{"claws", 0.95}, {"grip", 0.72}, {"arms", 1.12}, {"tail", 1.12}, {"fat", 1.05}, {"sting", 1.1}, {"legs", 1.04}, {"wide", 0.92}}, .options = {{"armor", "grained"}}, .pattern = "edged"}},
      {"emperor", {.label = "Emperor scorpion", .about = "Big, black and polished like a boot, with pincers that crack nuts. It hardly ever remembers that it has a sting.", .size = 1.6, .body = {{"claws", 1.22}, {"grip", 1.36}, {"arms", 1.22}, {"tail", 0.95}, {"fat", 0.95}, {"sting", 0.92}, {"wide", 1.2}, {"long", 1.08}, {"stout", 1.25}, {"legs", 0.98}, {"eyes", 0.95}}, .options = {{"armor", "grained"}}, .pattern = "plain", .colors = {{"shell", "#2b2c38"}, {"light", "#8a93ac"}, {"dark", "#121219"}, {"mark", "#474d63"}, {"legs", "#33343f"}, {"claws", "#2e2d3a"}, {"tips", "#17161d"}, {"tail", "#2b2c38"}, {"bulb", "#7a3a26"}, {"sting", "#1a1012"}, {"eyes", "#d99a3a"}}}},
      {"bark", {.label = "Bark scorpion", .about = "All thin: legs, pincers and tail. It lives upside down under loose bark and in shoes.", .size = 0.7, .body = {{"claws", 0.86}, {"grip", 0.58}, {"arms", 1.35}, {"tail", 1.32}, {"fat", 0.68}, {"sting", 0.85}, {"wide", 0.78}, {"long", 1.12}, {"stout", 0.72}, {"legs", 1.24}, {"eyes", 1.12}}, .options = {{"armor", "smooth"}}, .pattern = "striped", .colors = {{"shell", "#c98f55"}, {"light", "#f0cf9c"}, {"dark", "#53301c"}, {"mark", "#6b3f24"}, {"legs", "#dcae74"}, {"claws", "#cf9a5e"}, {"tips", "#8a4a2a"}, {"tail", "#d0a068"}, {"bulb", "#a86a3a"}, {"eyes", "#7a9a4a"}}}},
      {"red", {.label = "Red fat-tail", .about = "A short temper on short legs. The tail is as thick as the arms of the others, and it knows.", .size = 1, .body = {{"claws", 0.9}, {"grip", 0.95}, {"arms", 0.85}, {"tail", 1.1}, {"fat", 1.62}, {"sting", 1.42}, {"wide", 1.06}, {"stout", 1.15}, {"legs", 0.86}, {"eyes", 1}}, .options = {{"armor", "grained"}}, .pattern = "banded", .colors = {{"shell", "#b2331f"}, {"light", "#f0985a"}, {"dark", "#48120f"}, {"mark", "#7a1c16"}, {"legs", "#e07a34"}, {"claws", "#c2431f"}, {"tips", "#54160f"}, {"tail", "#a82a1c"}, {"bulb", "#5a1512"}, {"eyes", "#e0b83a"}}}},
      {"whip", {.label = "Whip scorpion", .about = "No sting at all, only a thread of a tail. It feels its way with its longest legs, and whoever bothers it gets vinegar in the eye.", .size = 1.1, .body = {{"claws", 0.92}, {"grip", 1.36}, {"arms", 0.8}, {"tail", 1}, {"wide", 1.1}, {"long", 1.2}, {"stout", 0.95}, {"legs", 1.05}, {"eyes", 0.9}, {"thorns", 0.7}}, .options = {{"tail", "whip"}, {"armor", "smooth"}}, .pattern = "plain", .colors = {{"shell", "#5a3428"}, {"light", "#c98a5a"}, {"dark", "#24120f"}, {"mark", "#7d4630"}, {"legs", "#6e3f2c"}, {"claws", "#4a2620"}, {"tips", "#1e0f0e"}, {"tail", "#8a5236"}, {"bulb", "#5a3428"}, {"eyes", "#9fb04a"}}, .clips = OwnClips{{"Sting", std::nullopt}}.take(hung(SPRAY()))}},
      {"cave", {.label = "Cave scorpion", .about = "Pale as wax, for want of a sun, with next to no eyes. It has never seen anything and is not missing it.", .size = 0.8, .body = {{"claws", 1.05}, {"grip", 0.62}, {"arms", 1.42}, {"tail", 1.15}, {"fat", 0.74}, {"sting", 1}, {"wide", 0.84}, {"long", 1.05}, {"stout", 0.68}, {"legs", 1.46}, {"eyes", 0.52}, {"head", 0.95}}, .options = {{"armor", "smooth"}}, .pattern = "mottled", .colors = {{"shell", "#e8d9cf"}, {"light", "#fff6ec"}, {"dark", "#a07f7c"}, {"mark", "#d9b0a8"}, {"legs", "#f0e0d2"}, {"claws", "#edd2c6"}, {"tips", "#c08478"}, {"tail", "#ecd8cc"}, {"bulb", "#d99a8c"}, {"sting", "#8a4a42"}, {"eyes", "#b7c9cf"}}}},
      {"baby", {.label = "Baby", .about = "A week old, off its mother's back for the first time, and already standing like that.", .size = 0.34, .body = {{"head", 1.36}, {"eyes", 1.24}, {"claws", 0.92}, {"grip", 1.1}, {"arms", 0.8}, {"tail", 0.76}, {"fat", 1.15}, {"sting", 0.9}, {"wide", 0.94}, {"long", 0.78}, {"legs", 0.84}, {"stout", 1.1}}, .options = {{"armor", "smooth"}}, .pattern = "edged", .colors = {{"shell", "#ecc98a"}, {"light", "#fff0c8"}, {"dark", "#8a5a34"}, {"mark", "#d29a56"}, {"legs", "#f5dfae"}, {"claws", "#eec07c"}, {"tips", "#b87040"}, {"tail", "#eec98c"}, {"bulb", "#d98a4e"}, {"sting", "#6a3a22"}, {"eyes", "#5f86b4"}}, .clips = {{"CarryYoung", std::nullopt}}}},
      {"wasteland", {.label = "Wasteland giant", .about = "As big as a calf's head and older than the road. Every plate of it has been somewhere.", .size = 3, .body = {{"claws", 1.45}, {"grip", 1.25}, {"arms", 1.05}, {"tail", 1.2}, {"fat", 1.36}, {"sting", 1.55}, {"wide", 1.26}, {"long", 1.05}, {"stout", 1.45}, {"legs", 1.02}, {"head", 0.9}, {"eyes", 0.8}, {"thorns", 1.5}}, .options = {{"armor", "battered"}, {"big", "right"}}, .pattern = "mottled", .colors = {{"shell", "#6f6250"}, {"light", "#cdb58c"}, {"dark", "#2b231c"}, {"mark", "#9a5a34"}, {"legs", "#7d6a52"}, {"claws", "#74593f"}, {"tips", "#2c1f18"}, {"tail", "#6a5a48"}, {"bulb", "#8f3f24"}, {"sting", "#1c1412"}, {"eyes", "#e8662a"}}}},
      {"night", {.label = "Glowing scorpion", .about = "By day it is nobody in particular. Under a black light, and to its own surprise, it is this.", .size = 0.95, .body = {{"claws", 1.1}, {"grip", 1.02}, {"tail", 1.08}, {"fat", 1}, {"sting", 1.15}, {"legs", 1.02}, {"eyes", 1.15}}, .options = {{"armor", "smooth"}, {"light", "lit"}}, .pattern = "edged", .colors = {{"shell", "#1f8f98"}, {"light", "#8ff5e4"}, {"dark", "#0b3a4e"}, {"mark", "#22c4b4"}, {"legs", "#2aa8a8"}, {"claws", "#1f9aa2"}, {"tips", "#0d5468"}, {"tail", "#1f9aa0"}, {"bulb", "#5ff0d8"}, {"sting", "#0c3040"}, {"eyes", "#c8f05a"}, {"glow", "#8dfff0"}}}},
    },
    .skeleton = skeleton,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"sting", {"plastic", "sting"}}, {"nip", {"plastic", "light"}}, {"thorn", {"leather", "tips"}}, {"lamp", {"glow", "glow"}}, {"young", {"plastic", "light"}}, {"youngTip", {"plastic", "tips"}}, {"sand", {"felt", "#dcc08c"}}, {"vinegar", {"glass", "#e6f09a", 0.6}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > 0.13 ? 1.5 : 1.0; },
    .gaits = crawl(8),
    .clips = hung(PLAN().take(alive(CLIPS()))),
    .wear = WEAR(),
    .bare = {"neck"},
  };
}

/** What the shell is like, over its colours: grain, light, and the marks of a long life. */
void armour(Spot& p, const Rec<RGB>& c, const Traits& t, bool shell) {
  const Str& way = t.options["armor"];
  const double n = noise(p.x, p.y, p.z, 0.05, t.seed), top = edge(p.ny, -0.1, 0.35);
  if (shell && p.on.empty()) {
    if (way != "smooth") p.mix(c["dark"], 0.38 * pits(p, 0.022, 0.2, t.seed) * top).mix(c["light"], 0.3 * pits(p, 0.026, 0.16, t.seed + 5) * top);
    if (way == "battered") p.mix(c["dark"], 0.5 * grime(p, 0.045, t.seed + 2, 0.3)).mix(c["light"], 0.9 * scars(p, t.seed));
  }
  if (p.on.empty()) p.on = "skin";
  p.tone(0.94 + 0.12 * n);
  if (shell || legOf(p) || p.part == "bulb" || p.part == "jaw") p.mix({1, 1, 1}, (way == "battered" ? 0.3 : way == "grained" ? 0.55 : 0.7) * gloss(p, p.part == "shield" ? 13 : 12, {0.42, 0.82, 0.38}, 0.5));
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_scorpion() {
  bring_animals_clips_crawler();
  animals::registerSpecies(animals::species());
}
}  // namespace fx
