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
using creepers::grime, creepers::lay, creepers::plate, creepers::seams, creepers::Way;
using insects::clasp, insects::clip, insects::Frame, insects::frame, insects::hoop, insects::ribbon, insects::tuft;

/**
 * Everything long that goes on more legs than one cares to count. Its trunk is eight pieces, from its neck to its end; each
 * has one leg a side that is posed (`CHAINS`) and carries the next one or two along with it, so that sixteen or twenty-four
 * pairs go in a wave on no more than ninety bones. The root lies in the second piece: the front rears up, the rest follows.
 */
constexpr double DEG = PI / 180;
constexpr int N = 8;
const List<Str>& PIECES() {
  static const List<Str> all{"Chest", "Body", "Abdomen", "Abdomen2", "Abdomen3", "Abdomen4", "Abdomen5", "Abdomen6"};
  return all;
}
constexpr double ROOT = 1.5 / N, BIG = 22;
enum Form { centipede, millipede, pill, caterpillar };
Form formOf(const Rec<Str>& options) { const Str& f = options["form"]; return f == "millipede" ? millipede : f == "pill" ? pill : f == "caterpillar" ? caterpillar : centipede; }
Form formOf(const Traits& t) { return formOf(t.options); }
Form formOf(const ClipContext& a) { return formOf(a.options); }
/** What belongs to a kind: one for each of the four. */
double by(Form f, double centipede_, double millipede_, double pill_, double caterpillar_) { const double all[]{centipede_, millipede_, pill_, caterpillar_}; return all[f]; }
/** How long, how wide, high and deep (half of it), how high its middle is; how many legs are posed and how many go with each; how many plates; how wide it is along it. */
struct Build { double len; V3 half; double y; int chains, per, rings; List<V2> taper; };
const Build& BUILDS(Form f) {
  static const Build all[]{
    {.len = 1, .half = {0.082, 0.052, 0.038}, .y = 0.086, .chains = 8, .per = 2, .rings = 16, .taper = {{0, 0.86}, {0.1, 1}, {0.8, 1}, {1, 0.7}}},
    {.len = 1.04, .half = {0.06, 0.062, 0.054}, .y = 0.096, .chains = 8, .per = 3, .rings = 24, .taper = {{0, 0.92}, {0.08, 1}, {0.86, 1}, {1, 0.64}}},
    {.len = 0.5, .half = {0.13, 0.1, 0.024}, .y = 0.06, .chains = 7, .per = 1, .rings = 8, .taper = {{0, 0.68}, {0.2, 0.92}, {0.5, 1}, {0.75, 0.93}, {1, 0.55}}},
    {.len = 0.84, .half = {0.066, 0.072, 0.058}, .y = 0.102, .chains = 8, .per = 1, .rings = 12, .taper = {{0, 0.86}, {0.12, 1}, {0.35, 1.06}, {0.8, 1}, {1, 0.74}}},
  };
  return all[f];
}
double body(const Traits& t, std::string_view n) { const double* v = t.body.find(n); return v ? *v : 1; }
struct Plan {
  Form form;
  double w, tall, h, len, y, zf, eye;
  const Build& B() const { return BUILDS(form); }
  /** How wide it is at `s` along it, against its widest. */
  double taper(double s) const {
    const List<V2>& k = B().taper;
    int i = 0;
    while (i < static_cast<int>(k.size()) - 2 && !(s < k[i + 1][0])) i++;
    return lerp(k[i][1], k[i + 1][1], clamp((s - k[i][0]) / (k[i + 1][0] - k[i][0]), 0, 1));
  }
  double z(double s) const { return zf - len * s; }
  V3 girth(double s) const { const double q = taper(s); const V3& half = B().half; return {half[0] * w * q, half[1] * tall * q, half[2] * lerp(1, tall, 0.6) * lerp(1, q, 0.6)}; }
};
const Plan& plan(const Traits& t) {
  return t.kept.get<Plan>([&] {
    Plan m{};
    const Form form = m.form = formOf(t);
    const Build& B = BUILDS(form);
    m.w = body(t, "wide");
    const double tall = m.tall = body(t, "tall"), h = m.h = body(t, "head") * (1 + 0.08 * t.toon) * (form == pill ? 1.12 : form == centipede ? 1.16 : 1), len = m.len = B.len * body(t, "long");
    m.y = B.y + (tall - 1) * B.half[2] * 0.6;
    m.zf = len * ROOT;
    m.eye = by(form, 0.0335, 0.031, 0.031, 0.033) * h * body(t, "eyes");
    return m;
  });
}
CrawlerJoints bones(const Traits& t) {
  const Plan& M = plan(t);
  const Form form = M.form;
  const Build& B = M.B();
  const double h = M.h, y = M.y, zf = M.zf, eye = M.eye, F = body(t, "feelers");
  const auto H = [&](double x, double u, double v) { return V3{x * h, y + u * h, zf + v * h}; };
  const auto at = [&](const V3& r, const List<V3>& p) { List<V3> l{r}; for (const V3& q : p) l.push_back({r[0] + q[0] * F, r[1] + q[1] * F, r[2] + q[2] * F}); return l; };
  const V3 e = form == centipede ? H(0.035, 0.03, 0.06) : form == millipede ? H(0.032, 0.03, 0.052) : form == pill ? H(0.042, 0.03, 0.034) : H(0.036, 0.024, 0.088);
  const List<CrawlLeg> legs = filled(B.chains, [&](int i) -> CrawlLeg {
    const double s = (i + 0.5) / N, f = double(i) / (B.chains - 1), z = M.z(s);
    const V3 g = M.girth(s);
    const Str& on = PIECES()[i];
    if (form == centipede) { const double k = 1 + 0.2 * f * f; const V3 hip{g[0] * 0.8, y - 0.01, z}; return {.hip = hip, .way = lerp(26, -42, f), .knee = {0.046 * k, hip[1] + 0.05}, .ankle = {0.11 * k, 0.054}, .foot = 0.156 * k, .toe = lerp(8, -8, f), .on = on}; }
    if (form == millipede) return {.hip = {0.031 * M.w, 0.052, z}, .way = lerp(12, -14, f), .knee = {0.03, 0.055}, .ankle = {0.044, 0.03}, .foot = 0.054, .on = on};
    if (form == pill) return {.hip = {g[0] * 0.58, 0.05, z}, .way = lerp(34, -44, f), .knee = {0.045, 0.064}, .ankle = {0.074, 0.034}, .foot = 0.092, .on = on};
    // three pairs of true legs in front, four of soft ones in the middle, and claspers at its end
    if (i < 3) return {.hip = {0.032 * M.w, 0.052, z + 0.012}, .way = 38, .knee = {0.021, 0.049}, .ankle = {0.031, 0.029}, .foot = 0.034, .on = on};
    return {.hip = {0.036 * M.w, 0.052, z}, .way = i > 6 ? -48.0 : 0.0, .knee = {0.018, 0.05}, .ankle = {0.026, 0.028}, .foot = 0.021, .on = on};
  });
  const V3 root = form == centipede ? H(0.014, 0, 0.092) : form == millipede ? H(0.026, 0.004, 0.068) : form == pill ? H(0.012, -0.014, 0.052) : H(0.02, 0.058, 0.05);
  return {
    .body = {y, 0}, .chest = YZ{y, M.z(1.0 / N)}, .head = {y, zf},
    .abdomen = filled(N - 1, [&](int i) { return YZ{y, M.z(double(i + 2) / N)}; }),
    .eye = {max(e[0], eye * 0.97), e[1] + (eye / h - 0.032) * 0.2, e[2]},
    .jaws = form == centipede ? List<V3>{H(0.05, -0.018, 0.02), H(0.018, -0.03, 0.11)} : form == caterpillar ? List<V3>{H(0.018, -0.03, 0.09), H(0.009, -0.038, 0.118)} : List<V3>{H(0.02, -0.024, 0.05), H(0.01, -0.034, 0.078)},
    .feelers = form == centipede ? at(root, {{0.024, 0.02, 0.075}, {0.076, 0.056, 0.17}, {0.15, 0.03, 0.27}}) : form == millipede ? at(root, {{0.032, 0.03, 0.028}, {0.05, 0.022, 0.068}, {0.056, -0.012, 0.1}}) : form == pill ? at(root, {{0.034, 0.016, 0.045}, {0.076, 0.034, 0.094}, {0.112, -0.012, 0.136}}) : at(root, {{0.006, 0.03, 0.006}, {0.018, 0.055, 0.02}, {0.032, 0.066, 0.042}}),
    .legs = legs,
    .mouth = YZ{y - 0.026 * h, zf + 0.092 * h},
  };
}

// ---- how it moves -----------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
/** How long a skeleton's trunk is, in units. It is kept by the skeleton. */
struct Long { double units = 0; };
double longWhole(const APose& p) { return p.skel.kept.find<Long>()->units; }
/** Units as leg lengths. */
double L(const A& a, double units) { return units / a.L; }
/** The `i`th of a few numbers, and 0 beyond them. */
double nth(std::initializer_list<double> l, int i) { return i >= 0 && i < static_cast<int>(l.size()) ? l.begin()[i] : 0; }
/** Its pieces turned, each the way `way` says (0 the first, behind the neck), with one of them (`pin`) left where it is: the front rears, the rest stands. */
APose& bend(APose& p, const A& a, const Fn<Way(int i)>& way, Opt<int> pin = 5, bool side = false) {
  static const List<Str> chest{"Chest"}, after(PIECES().begin() + 2, PIECES().end());
  const Way w = way(1);
  p.left += w.left;
  p.up += w.up;
  p.roll += w.roll;
  lay(p, chest, [&](int) { return way(0); }, w);
  lay(p, after, [&](int i) { return way(i + 2); }, w);
  if (pin) {
    const int i = p.skel.index[PIECES()[*pin]];
    // (where it has got to, as if nothing had been said yet of how high and how far ahead the trunk is)
    const double y = p.y, z = p.z;
    p.y = p.z = 0;
    const Vec3 d = p.skel.at[i].clone().sub(frames(p, a.L)(i).p);
    p.y = y + L(a, d.y);
    p.z = z + L(a, d.z);
    if (side) p.x += L(a, d.x);
  }
  return p;
}
struct Off { double x = 0, y = 0; };
/** Its middle line through places: `at(s)` how far to its left and how far up it is there (0 the neck, 1 its end), in units. */
APose& path(APose& p, const A& a, const Fn<Off(double s)>& at) {
  const double l = longWhole(p) / N;
  const List<Off> n = filled(N + 1, [&](int j) { return at(double(j) / N); });
  const auto of = [&](double v) { return asin(clamp(v / l, -0.94, 0.94)) / DEG; };
  bend(p, a, [&](int i) { return Way{.up = of(n[i].y - n[i + 1].y), .left = of(n[i].x - n[i + 1].x)}; }, std::nullopt);
  p.x += L(a, (n[1].x + n[2].x) / 2);
  p.y += L(a, (n[1].y + n[2].y) / 2);
  return p;
}
/** All of it moved so that its middle is where the middle of it stands, `k` of the way. */
void centre(APose& p, const A& a, double k = 1) {
  const Frames f = frames(p, a.L);
  Vec3 m, r;
  for (const Str& b : PIECES()) { m.add(f(p.skel.index[b]).p); r.add(p.skel.at[p.skel.index[b]]); }
  p.x += (L(a, r.x - m.x) / N) * k;
  p.z += (L(a, r.z - m.z) / N) * k;
}
/** The feet go where a bend that lasts takes them, and stand there. */
void follow(APose& p, const A& a) {
  const Frames f = frames(p, a.L);
  const Skel& s = p.skel;
  for (const LegDef& l : s.legs) {
    const int on = s.parent[s.index[l.bones[0]]];
    const Frames::At& b = f(on);
    const Vec3& toe = s.at[s.index[l.toe]];
    const Vec3 v = toe.clone().sub(s.at[on]).applyQuaternion(b.q).add(b.p);
    p.shift(l.id, {.out = L(a, v.x - toe.x) * l.side, .ahead = L(a, v.z - toe.z)});
  }
}
int chains(const APose& p) { return static_cast<int>(crawlerOf(p.skel).walk.size()) / 2; }
/** Every leg of it: `say(id, n, f, g)` its id, which one from the front (also as 0 to 1), its side. */
template <class F> void each(const APose& p, F say) {
  const int c = chains(p);
  for (int n = 1; n <= c; n++) for (const int g : {1, -1}) say((g > 0 ? "L" : "R") + std::to_string(n), n, double(n - 1) / (c - 1), g);
}
/** 1 as something goes by: `at` how far off it is, `w` half as wide. */
double bump(double at, double w) { const double v = clamp(1 - abs(at) / w, 0, 1); return v * v * (3 - 2 * v); }
/** Where in its round it is. (`Math.round` is `fx::round` in this file.) */
double round(double v) { return v - floor(v); }
/** What the wave of its steps does to the trunk: a centipede swims over them from side to side, a caterpillar has a hump go through it. */
void sway(APose& p, const A& a, double u, double k = 1, std::string_view gait = "walk") {
  const Form f = formOf(a);
  const double up = 1 - a.gaits[gait].down;
  // (the hump is where the feet are off the ground)
  if (f == caterpillar) path(p, a, [&](double s) { return Off{.y = 0.019 * min(k, 1.35) * bump(round(u + (s - 0.0625) * 1.1 + up / 2 + 0.5) - 0.5, up / 2 + 0.1)}; });
  else path(p, a, [&](double s) { return Off{.x = by(f, 0.0135, 0.006, 0.0025, 0) * k * (0.5 + 0.7 * s) * wave(u - s * (f == centipede ? 1.6 : 1))}; });
  if (f == pill) p.roll += 2 * k * wave(u);
}
struct Rear { double up = 58, left = 0, u = 0, busy = 1, head = 0.8; };
/** Its front raised, `k` of the way to `up` degrees and turned to its left, the head kept level; the legs there held in the air, never still. */
void rear(APose& p, const A& a, double k, const Rear& o = {}) {
  const Form f = formOf(a);
  const double up = o.up * (f == pill ? 0.62 : f == centipede ? 0.92 : 1) * k, l = o.left * k, u = o.u, busy = o.busy;
  bend(p, a, [&](int i) { return Way{.up = up * nth({1, 0.94, 0.66, 0.24}, i), .left = l * nth({1, 0.75, 0.42, 0.15}, i)}; }, 5, true);
  p.head({.up = -(up + 10 * k) * o.head, .left = l * 0.2});
  each(p, [&](const Str& id, int n, double, int g) {
    if (n > 3) return;
    const double q = clamp(k * nth({1.6, 1.4, 1.1}, n - 1), 0, 1);
    aboard(p, id, q);
    p.shift(id, {.out = q * (-0.25 + 0.12 * busy * wave(u + n * 0.16 + 0.25)), .up = q * busy * (0.25 + 0.4 * wave(u + n * 0.16 + (g > 0 ? 0 : 0.5))), .ahead = 0.35 * q * busy * wave(u + n * 0.16 + (g > 0 ? 0.25 : 0.75))});
  });
}
/** Rolled up, `k` of the way: a pill into a ball, a millipede on its side into a spiral, the others round in a ring on the ground, their feet with them. */
void coil(APose& p, const A& a, double k, double turn = 0) {
  const Form f = formOf(a);
  const double q = clamp(k * (f == millipede ? 2.1 : 4), 0, 1), over = smoothstep(0.12, 0.8, k);
  if (f == pill) {
    bend(p, a, [&](int i) { return Way{.up = (i ? 45 * (i - 1) : -45) * k - 24 * k + turn}; }, std::nullopt);
    p.head({.up = -46 * k});
    feel(p, {.up = -60 * k, .out = -30 * k, .curl = -40 * k});
  } else if (f == millipede) {
    constexpr double cum[]{62, 0, -58, -112, -162, -208, -250, -288};
    bend(p, a, [&](int i) { return Way{.left = cum[i] * k + 40 * k, .roll = 90 * over}; }, std::nullopt);
    p.head({.up = -44 * k});
    feel(p, {.up = -30 * k, .curl = -40 * k});
  } else {
    bend(p, a, [&](int i) { return Way{.left = (34 + (f == caterpillar ? 32 : 39) * (1 - i)) * k}; }, std::nullopt);
    p.head({.up = -4 * k, .left = 28 * k});
    feel(p, {.up = -8 * k, .out = -14 * k});
  }
  each(p, [&](const Str& id, int, double, int) {
    // (a millipede's laid along its sides while it goes over, and then held into the middle of the coil)
    if (f == millipede) { point(p, id, q, {.way = -80, .up = lerp(-4, -84, smoothstep(0.62, 1, over)), .far = 0.9}); return; }
    aboard(p, id, q);
    if (f == pill) p.shift(id, {.out = -1.7 * k, .up = 0.35 * k});
  });
  centre(p, a, k);
  squat(p, a, f == pill || f == millipede ? q : k, true);
  if (f == millipede) p.y += L(a, 0.17) * over * (1 - over);
}
/** Down on its belly in a gentle bend, `k` of the way. */
void lain(APose& p, const A& a, double k) {
  const double c = formOf(a) == pill ? 0 : 0.034;
  path(p, a, [&](double s) { return Off{.x = c * k * sin(s * TAU * 0.85 + 0.4)}; });
  each(p, [&](const Str& id, int, double, int) { aboard(p, id, k); p.shift(id, {.out = 0.12 * k}); });
  squat(p, a, k, true);
}
/** Its mouth down to the ground, `k` of the way. */
void bowed(APose& p, const A& a, double k, double more = 0) {
  const double q = by(formOf(a), 1, 0.42, 0.45, 0.3);
  bend(p, a, [&](int i) { return Way{.up = -nth({16, 11, 4}, i) * k * q}; }, 4);
  p.head({.up = (-16 * (0.4 + 0.6 * q) + more) * k});
}
/** Its legs thrown up, `k` of the way. */
APose& cheer(APose& p, std::string_view id, double k, double f) { return point(p, id, k, {.way = lerp(34, -34, f), .up = 52, .far = 0.95}); }

double shut(const A& a);
double nap(const A& a);
void lainOff(APose& p, const A& a, double k);
void sat(APose& p, const A& a, double k, double u);
void turning(APose& p, const A& a, double u, int s);
void siding(APose& p, const A& a, double u, int s);
template <class K, class F, class O> void dead(APose& p, K k, F flat, O open);
void eating(APose& p, const A& a, double k, double t, double u);
const OwnClips& CLIPS() {
  static const OwnClips all{
    {"Stand", clip("Stand as modelled", "stand", 1, true, [](APose&) {})},
    {"Idle", clip("Stand", "stand", 6, true, [](APose& p, double t, double u, const A& a) {
      // it is never still: a bend goes through it, and once in a while it counts its feet
      path(p, a, [&](double s) { return Off{.x = 0.007 * (formOf(a) == pill ? 0.3 : 1) * wave(u - s * 0.9) * (0.4 + s)}; });
      p.y += 0.05 * wave(u * 3);
      fidget(p, u, 3);
      gaze(p, {.up = 5 * wave(u + 0.2), .left = 20 * hold(t, 0.8, 1, 2.3, 2.5) - 17 * hold(t, 3.6, 3.75, 4.8, 5), .tilt = 8 * hold(t, 3.8, 3.95, 4.8, 5)});
      each(p, [&](const Str& id, int, double f, int g) { p.shift(id, {.up = 0.55 * bump(t - (g > 0 ? 1.4 : 4.2) - f * 0.7, 0.13)}); });
      p.blink(blinks(t, 0.85, 3.65, 3.9, 5.5));
    })},
    {"LookAround", clip("Look about", "stand", 6, true, [](APose& p, double t, double u, const A& a) {
      const double l = keys(t, {{0, 0}, {0.5, 0}, {0.9, 34}, {2.3, 38}, {2.9, -20}, {3.3, -36}, {4.7, -32}, {5.4, 0}, {6, 0}}), k = hold(t, 0.5, 1, 5, 5.6);
      rear(p, a, 0.32 * k, {.left = l * 2.1, .u = u * 6, .busy = 0.6});
      gaze(p, {.up = 5 * k + 5 * wave(u * 2), .left = l * 0.5, .tilt = l * 0.2});
      feel(p, {.up = 10 * k, .wave = 7, .at = u * 5});
      p.blink(blinks(t, 0.6, 2.6, 4.9));
    })},
    {"Alert", clip("Prick up", "stand", 2.4, true, [](APose& p, double t, double u, const A& a) {
      rear(p, a, 0.55, {.u = u * 2, .busy = 0.25});
      feel(p, {.up = 22 + 3 * wave(t * 5), .out = -8, .curl = 12, .wave = 3, .at = t * 5});
      gaze(p, {.up = 4, .left = 12 * hold(t, 0.5, 0.6, 1.2, 1.3) - 12 * hold(t, 1.4, 1.5, 2, 2.1)});
      jaws(p, 0.12);
      p.blink(0);
    })},
    {"Walk", clip("Walk", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      go(p, a, "walk", u);
      sway(p, a, u);
      p.head({.up = 3 * wave(u * 2), .left = 5 * wave(u + 0.1)});
      fidget(p, u, 1, 1.2);
    }, {.strides = 1})},
    {"Run", clip("Run", "move", "run", true, [](APose& p, double, double u, const A& a) {
      go(p, a, "run", u);
      sway(p, a, u, 1.5, "run");
      p.head({.up = 4, .left = 7 * wave(u + 0.1)});
      feel(p, {.up = 4, .out = 6, .wave = 9, .at = u});
    })},
    {"WalkBack", clip("Walk backward", "move", "walk", true, [](APose& p, double, double u, const A& a) {
      go(p, a, "walk", 1 - u, {.much = 0.6});
      sway(p, a, -u, 0.7);
      feel(p, {.up = 10, .wave = 6, .at = u});
      gaze(p, {.up = 4, .left = 9 * wave(u)});
    }, {.speed = -0.6})},
    {"TurnLeft", clip("Turn left", "move", "walk", true, [](APose& p, double, double u, const A& a) { turning(p, a, u, 1); })},
    {"TurnRight", clip("Turn right", "move", "walk", true, [](APose& p, double, double u, const A& a) { turning(p, a, u, -1); })},
    {"SideLeft", clip("Step left", "move", "walk", true, [](APose& p, double, double u, const A& a) { siding(p, a, u, 1); }, {.speed = 0.0})},
    {"SideRight", clip("Step right", "move", "walk", true, [](APose& p, double, double u, const A& a) { siding(p, a, u, -1); }, {.speed = 0.0})},
    {"Sneak", clip("Creep", "move", "stalk", true, [](APose& p, double, double u, const A& a) {
      go(p, a, "stalk", u);
      sway(p, a, u, 1.1, "stalk");
      feel(p, {.up = -6 + 5 * wave(u * 2), .out = 14 * wave(u), .wave = 7, .at = u * 3});
      gaze(p, {.up = 6, .left = 13 * wave(u)});
      p.blink(0.2);
    })},
    {"Jump", clip("Jump", "move", 1.6, false, [](APose& p, double t, double, const A& a) {
      // it goes over as a wave does: its front is down again before its end has left
      const bool round_ = formOf(a) == pill;
      const double H = round_ ? 0.16 : 0.13, late = round_ ? 0.12 : 0.32, crouch = hold(t, 0, 0.26, 0.3, 0.5), land = hold(t, 1.02 + late * 0.6, 1.16 + late * 0.6, 1.2 + late * 0.6, 1.6);
      const auto y = [&](double s) { const double v = clamp((t - 0.36 - s * late) / 0.68, 0, 1); return H * 4 * v * (1 - v); };
      path(p, a, [&](double s) { return Off{.y = y(s)}; });
      p.y -= 0.42 * crouch + 0.25 * land;
      p.z += L(a, -0.02 * crouch + 0.03 * hold(t, 0.4, 0.7, 0.9, 1.4));
      each(p, [&](const Str& id, int n, double, int g) { const double k = clamp(y((n - 0.5) / N) / 0.03, 0, 1); aboard(p, id, k); p.shift(id, {.out = -0.15 * k, .up = 0.3 * k * wave(t * 3 + n * 0.2 + (g > 0 ? 0 : 0.5))}); });
      feel(p, {.up = 16 * crouch - 18 * hold(t, 0.4, 0.55, 0.9, 1.1), .curl = 12 * land});
      p.head({.up = 8 * crouch - 8 * land});
      p.blink(0.8 * land);
    }, {.marks = {{"leap", 0.36}, {"land", 1.04}}})},

    {"SitDown", clip("Sit up", "rest", 1, false, [](APose& p, double t, double u, const A& a) { sat(p, a, keys(t, {{0, 0}, {0.7, 1.06}, {1, 1}}), u * 1); }, {.into = "Sit"})},
    {"Sit", clip("Sit", "rest", 5, true, [](APose& p, double t, double u, const A& a) { sat(p, a, 1, u * 5); gaze(p, {.up = 3 * wave(u * 2), .left = 16 * wave(u), .tilt = 7 * wave(u + 0.2)}); fidget(p, u, 3, 0.8); p.blink(blinks(t, 0.8, 2.7, 4.2)); })},
    {"StandUp", clip("Stand up from sitting", "rest", 0.9, false, [](APose& p, double t, double u, const A& a) { sat(p, a, keys(t, {{0, 1}, {0.7, -0.03}, {0.9, 0}}), u); }, {.into = "Idle"})},
    {"LieDown", clip("Lie down", "rest", 1.5, false, [](APose& p, double t, double, const A& a) {
      lain(p, a, keys(t, {{0.1, 0}, {1.1, 1}, {1.5, 1}}));
      each(p, [&](const Str& id, int, double f, int) { p.shift(id, {.up = 0.5 * bump(t - 0.35 - f * 0.6, 0.12)}); });
      feel(p, {.up = -6 * ramp(t, 0.4, 1.2)});
    }, {.into = "Lie"})},
    {"Lie", clip("Lie", "rest", 6, true, [](APose& p, double t, double u, const A& a) {
      lain(p, a, 1);
      p.y += 0.03 * (1 + wave(u * 2));
      feel(p, {.up = -6});
      fidget(p, u, 2, 0.5);
      gaze(p, {.up = 5, .left = 14 * hold(t, 1, 1.3, 2.6, 3) - 12 * hold(t, 3.6, 3.9, 4.8, 5.2)});
      each(p, [&](const Str& id, int, double f, int g) { p.shift(id, {.up = g > 0 ? 0.35 * bump(t - 2.2 - f * 0.9, 0.12) : 0.0}); });
      p.blink(max(0.3, blinks(t, 0.9, 3.4, 5.4)));
    })},
    {"FallAsleep", clip("Curl up to sleep", "rest", 2.6, false, [](APose& p, double t, double, const A& a) {
      const double k = ramp(t, 0.5, 2.3);
      if (k < 0.999) { const double q = 1 - ramp(t, 0.2, 1); if (q > 0) lainOff(p, a, q); }
      coil(p, a, k * nap(a));
      p.blink(max(0.3 * ramp(t, 0, 0.3), hold(t, 0.4, 0.6, 0.75, 1), ramp(t, 1.5, 2.3) * shut(a)));
    }, {.into = "Sleep"})},
    {"Sleep", clip("Sleep", "rest", 5, true, [](APose& p, double t, double u, const A& a) {
      coil(p, a, nap(a) * (1 + 0.012 * wave(u)));
      p.y += 0.04 * (1 + wave(u));
      feel(p, {.up = 7 * hold(t, 3, 3.06, 3.1, 3.3)}, 'L');
      p.blink(shut(a));
    })},
    {"GetUp", clip("Get up", "rest", 1.3, false, [](APose& p, double t, double, const A& a) { lain(p, a, 1 - keys(t, {{0.1, 0}, {0.9, 1}, {1.3, 1}})); each(p, [&](const Str& id, int, double f, int) { p.shift(id, {.up = 0.5 * bump(t - 0.3 - f * 0.5, 0.12)}); }); feel(p, {.up = 10 * hold(t, 0.4, 0.7, 0.8, 1.2)}); }, {.into = "Idle"})},

    {"EatStart", clip("Down to eat", "eat", 0.8, false, [](APose& p, double t, double u, const A& a) { eating(p, a, ramp(t, 0, 0.75), t, u); }, {.into = "Eat"})},
    {"Eat", clip("Eat", "eat", 3, true, [](APose& p, double t, double u, const A& a) { eating(p, a, 1, t, u); fidget(p, u, 2, 0.6); p.blink(max(0.15, blinks(t, 1.2, 2.6))); })},
    {"EatEnd", clip("Up from eating", "eat", 0.8, false, [](APose& p, double t, double u, const A& a) { eating(p, a, 1 - ramp(t, 0.1, 0.8), t, u); }, {.into = "Idle"})},
    {"Drink", clip("Drink", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      bowed(p, a, 1, 2.5 * wave(u * 6));
      jaws(p, 0.2 + 0.14 * wave(u * 6));
      feel(p, {.up = 14, .wave = 4, .at = u * 2});
      path(p, a, [&](double s) { return Off{.x = 0.006 * wave(u - s) * s}; });
      p.blink(max(0.35, blinks(t, 1.5)));
    })},
    {"Groom", clip("Clean its feet", "eat", 5, true, [](APose& p, double t, double u, const A& a) {
      // one foot after the other through its mouth: first down the one side, then down the other
      const int g = u < 0.5 ? 1 : -1;
      const double v = round(u * 2), k = hold(v, 0.02, 0.25, 0.77, 0.99), w = clamp((v - 0.24) / 0.54, 0, 0.99) * 2, n = 3 + floor(w), less = formOf(a) == pill ? 0.6 : 1;
      bend(p, a, [&](int i) { return Way{.up = k * nth({10, 8, 4}, i), .left = g * k * less * nth({96, 62, 26, 4}, i)}; }, 5, true);
      p.head({.up = -14 * k + 5 * k * wave(t * 4), .left = g * 30 * k});
      each(p, [&](const Str& id, int m, double, int s) {
        if (m <= 2) aboard(p, id, k);
        if (m > 2 && m < 5 && s == g) { const double q = m == n ? k * hold(round(w), 0, 0.2, 0.8, 1) : 0; p.shift(id, {.out = -0.3 * q, .up = 1.5 * q, .ahead = 0.3 * q}); }
      });
      jaws(p, k * (0.3 + 0.3 * wave(t * 4)));
      feel(p, {.up = 8 * k, .out = -10 * k, .wave = 5, .at = u * 4});
      p.blink(0.45 * k);
    })},

    {"Call", clip("Drum its feet", "voice", 2, false, [](APose& p, double t, double, const A& a) {
      // what it has to say it says as others do with their fingers on a table: from the back to the front, twice, and then a click
      const double k = hold(t, 0, 0.2, 1.5, 1.9), snap = hold(t, 1.38, 1.42, 1.45, 1.5);
      const auto y = [&](double f) { return bump(t - 0.32 - (1 - f) * 0.4, 0.085) + bump(t - 0.92 - (1 - f) * 0.34, 0.075); };
      rear(p, a, 0.24 * k, {.u = t * 2, .busy = 0.2});
      each(p, [&](const Str& id, int, double f, int g) { p.shift(id, {.up = 1.1 * y(clamp(f + 0.03 * g, 0, 1))}); });
      feel(p, {.up = 14 * k, .curl = 10 * k, .wave = 6 * k, .at = t * 3});
      jaws(p, 0.8 * k - 0.8 * k * snap);
      p.head({.up = 9 * hold(t, 1.2, 1.36, 1.44, 1.6)});
      p.blink(0.5 * snap);
    }, {.marks = {{"call", 0.32}}})},
    {"Happy", clip("Happy", "feel", 1.6, true, [](APose& p, double, double u, const A& a) {
      path(p, a, [&](double s) { return Off{.x = 0.012 * wave(u * 2 - s), .y = 0.022 * (1 + wave(u * 2 - s * 1.2))}; });
      each(p, [&](const Str& id, int, double f, int g) { p.shift(id, {.up = (formOf(a) == caterpillar ? 0.5 : 0.9) * max(0, wave(u * 2 - f * 1.2 + (g > 0 ? 0 : 0.5)))}); });
      p.head({.up = 8 * wave(u * 4), .left = 6 * wave(u * 2 + 0.2), .tilt = 12 * wave(u * 2)});
      feel(p, {.up = 16, .curl = 14, .wave = 10, .at = u * 2});
      p.look(0, 5);
      p.blink(0.2);
    })},
    {"Scared", clip("Cower", "feel", 2.4, true, [](APose& p, double t, double, const A& a) {
      coil(p, a, by(formOf(a), 0.62, 0.8, 0.97, 0.62));
      p.x += L(a, 0.0016 * wave(t * 12.5));
      feel(p, {.up = -10, .out = 24, .wave = 3, .at = t * 10});
      p.look(8 * hold(t, 0.8, 0.88, 1.3, 1.4) - 8 * hold(t, 1.6, 1.68, 2, 2.1), 8);
      p.blink(0.1 + 0.6 * hold(t, 1.42, 1.48, 1.5, 1.58));
    })},
    {"ShakeOff", clip("Shake itself", "feel", 1.6, false, [](APose& p, double t, double, const A& a) {
      const auto f = [&](double d) { return hold(t, 0.1 + d, 0.25 + d, 0.8 + d, 1.0 + d) * wave(t * 5 - d * 2); };
      bend(p, a, [&](int i) { return Way{.left = 4 * f(0.05 * i + 0.1), .roll = 15 * f(0.05 * i)}; }, std::nullopt);
      p.y += 0.25 * hold(t, 0, 0.2, 1.1, 1.5);
      p.head({.tilt = 18 * f(0)});
      feel(p, {.up = 10 * f(0.1), .curl = 14 * f(0.16)});
      p.blink(hold(t, 0.1, 0.2, 0.85, 1));
    })},
    {"Stretch", clip("Stretch", "feel", 3, false, [](APose& p, double t, double, const A& a) {
      // a hump goes through it from its end to its head, and comes out as a long reach
      const double c = keys(t, {{0.1, 1.3}, {1.6, -0.32}}), big = formOf(a) == pill ? 0.04 : 0.07, r = hold(t, 1.7, 2.15, 2.45, 2.95);
      const auto y = [&](double s) { return big * bump(s - c, 0.34) * hold(t, 0, 0.3, 1.4, 1.7); };
      if (t < 1.7) path(p, a, [&](double s) { return Off{.y = y(s)}; });
      else rear(p, a, 0.55 * r, {.u = t, .busy = 0.4, .head = 0.3});
      if (t < 1.7) each(p, [&](const Str& id, int n, double, int) { const double k = clamp(y((n - 0.5) / N) / 0.035, 0, 1); p.shift(id, {.out = -0.1 * k, .up = 0.4 * k}); });
      p.z += L(a, 0.03 * r);
      jaws(p, 0.8 * hold(t, 1.7, 1.95, 2.1, 2.4));
      feel(p, {.up = -14 * r, .out = 12 * r, .curl = 16 * r});
      p.blink(hold(t, 1.5, 1.8, 2.2, 2.6));
    })},

    {"Threaten", clip("Threaten", "fight", 2.4, true, [](APose& p, double t, double u, const A& a) {
      rear(p, a, 1, {.up = 66, .left = 18 * wave(u), .u = u * 4, .busy = 0.8, .head = 0.92});
      each(p, [&](const Str& id, int n, double f, int) { if (n < 3) cheer(p, id, 0.8, f); });
      jaws(p, 0.85 + 0.15 * wave(t * 5));
      feel(p, {.up = 20, .out = 12, .wave = 4, .at = u * 7});
      p.look(-8 * wave(u), -3);
      p.blink(0.24);
    })},
    {"Attack", clip("Bite", "fight", 1.1, false, [](APose& p, double t, double, const A& a) {
      const double w = hold(t, 0, 0.3, 0.34, 0.5), s = hold(t, 0.34, 0.5, 0.6, 1.05);
      rear(p, a, 0.62 * w + 0.14 * s, {.up = 60, .u = t * 3, .busy = 0.4, .head = lerp(0.9, 0.4, s)});
      p.z += L(a, (-0.03 * w + 0.05 * s) * min(1, a.L / 0.07));
      path(p, a, [&](double q) { return Off{.x = 0.014 * w * wave(q * 1.3) * q}; });
      p.head({.up = 12 * w - 14 * s});
      jaws(p, hold(t, 0.1, 0.3, 0.46, 0.52) + 0.3 * hold(t, 0.62, 0.7, 0.72, 0.8));
      feel(p, {.up = 18 * w - 6 * s, .out = 10 * w});
      p.blink(0.35 * s);
    }, {.marks = {{"bite", 0.52}}})},
    {"Hurt", clip("Hit", "fight", 0.8, false, [](APose& p, double t, double, const A& a) {
      const double k = keys(t, {{0, 0}, {0.1, 1}, {0.3, 0.6}, {0.62, -0.08}, {0.8, 0}});
      bend(p, a, [&](int i) { return Way{.up = nth({12, 8, 3}, i) * k, .left = -11 * (3 - i) * k}; }, 4, true);
      each(p, [&](const Str& id, int, double, int g) { aboard(p, id, clamp(abs(k) * 1.3, 0, 1)); p.shift(id, {.up = g > 0 ? 0.7 * max(0, k) : 0.0}); });
      p.head({.left = -16 * k, .tilt = 16 * k});
      feel(p, {.up = -20 * k, .out = 24 * k});
      p.blink(clamp(1.4 * k, 0, 1));
    })},
    {"Die", clip("Roll over", "fight", 2.2, false, [](APose& p, double t, double, const A& a) {
      // from its head to its end, one piece after the other, as everything it does; and the legs shut in the same order
      const auto turn = [&](int i) { return 180 * keys(t, {{0.3 + 0.055 * i, 0}, {0.64 + 0.055 * i, 0.5}, {0.88 + 0.055 * i, 1.03}, {1.02 + 0.055 * i, 1}}); };
      const auto side = [&](int i) { return sin(min(180, turn(i)) * DEG); };
      // (its longest legs stand out from its end: that is held up while they go under)
      bend(p, a, [&](int i) { return Way{.up = -nth({12, 34}, i - 6) * side(7), .left = 5 * (3 - i) * ramp(t, 0.6, 1.4), .roll = turn(i)}; }, std::nullopt);
      dead(p, [&](int n) { return ramp(t, 0.04 + 0.05 * n, 0.26 + 0.05 * n); }, [&](int n) { return 1 - ramp(t, 0.7 + 0.055 * n, 0.98 + 0.055 * n); }, [&](int n) { return hold(t, 0.7 + 0.055 * n, 1.02 + 0.055 * n, 1.2 + 0.055 * n, 1.55 + 0.055 * n); });
      squat(p, a, ramp(t, 0.1, 0.34), true);
      p.y += (L(a, 0.024) + 0.3) * hold(t, 0.24, 0.46, 1.1, 1.4);
      p.head({.tilt = 12 * ramp(t, 0.8, 1.2)});
      feel(p, {.up = 14 * hold(t, 0, 0.15, 0.4, 0.8) - 10 * ramp(t, 0.8, 1.4), .out = 16 * ramp(t, 0.8, 1.3)});
      jaws(p, 0.5 * ramp(t, 0.1, 0.3));
      p.blink(max(0.9 * hold(t, 0.02, 0.12, 0.2, 0.32), ramp(t, 1.65, 2.02)));
    }, {.tempo = false, .into = "Dead", .marks = {{"fall", 1}}})},
    {"Dead", clip("Lie dead", "fight", 1, true, [](APose& p, double, double, const A& a) {
      bend(p, a, [&](int i) { return Way{.left = 5.0 * (3 - i), .roll = 180}; }, std::nullopt);
      dead(p, [](int) { return 1.0; }, [](int) { return 0.0; }, [](int) { return 0.0; });
      squat(p, a, 1, true);
      p.head({.tilt = 12});
      feel(p, {.up = -10, .out = 16});
      jaws(p, 0.5);
      p.blink(1);
    })},

    {"RearUp", clip("Rear up", "tricks", 3.6, true, [](APose& p, double t, double u, const A& a) {
      // as tall as it will go, for a look over the grass
      rear(p, a, hold(u, 0, 0.24, 0.78, 0.99), {.up = 78, .left = 34 * wave(u * 1 - 0.02), .u = u * 6, .busy = 0.7, .head = 0.9});
      feel(p, {.up = 12 * hold(u, 0.05, 0.24, 0.76, 0.95), .wave = 8, .at = u * 4});
      p.look(12 * wave(u + 0.1), 4);
      p.blink(blinks(t, 1.1, 2.5));
    })},
    {"Wave", clip("A wave", "tricks", 3.2, true, [](APose& p, double, double u, const A& a) {
      // as they do it on the stands of a stadium: up with your legs when it comes by
      const auto at = [&](double s, double d = 0) { return bump(round(u * 2 - d - s * 0.62 + 0.5) - 0.5 - 0.02, 0.17); };
      path(p, a, [&](double s) { return Off{.y = 0.026 * at(s)}; });
      each(p, [&](const Str& id, int n, double f, int g) { cheer(p, id, at((n - 0.5) / N, g > 0 ? 0 : 0.03), f); });
      const double h = at(-0.12);
      p.head({.up = 14 * h, .tilt = 7 * wave(u)});
      feel(p, {.up = 10 + 26 * h, .curl = 10 * h, .wave = 4, .at = u * 2});
      jaws(p, 0.5 * h);
      p.look(0, 6 * h);
      p.blink(0.15);
    })},
    {"Count", clip("Count its feet", "tricks", 6, true, [](APose& p, double t, double u, const A& a) {
      // it looks back along itself and taps them one by one; somewhere about the middle it loses count, thinks, and begins again
      const double k = hold(t, 0.1, 0.6, 5.1, 5.7), lost = hold(t, 3.1, 3.25, 4.1, 4.3), less = formOf(a) == pill ? 0.65 : 1, c = chains(p);
      bend(p, a, [&](int i) { return Way{.up = k * nth({26, 20, 9, 2}, i), .left = k * less * nth({88, 56, 24, 4}, i)}; }, 5, true);
      each(p, [&](const Str& id, int n, double, int g) {
        if (n <= 2) { aboard(p, id, k); p.shift(id, {.up = k * (0.3 + 0.4 * wave(t * 1.6 + n * 0.2) * (1 - lost))}); return; }
        if (g > 0) p.shift(id, {.up = 1.05 * (bump(t - 0.9 - ((n - 3) / (c - 3)) * 1.9, 0.14) + (n < 6 ? bump(t - 4.5 - (n - 3) * 0.26, 0.12) : 0))});
      });
      p.head({.up = k * (-10 + 5 * wave(t * 2.4) * (1 - lost)), .left = 22 * k, .tilt = 20 * lost * wave(t * 2.2)});
      feel(p, {.up = 12 * k + 12 * lost, .curl = 14 * lost, .wave = 5, .at = u * 6});
      p.look(12 * k - 20 * lost, 10 * lost - 3 * k);
      p.blink(blinks(t, 0.7, 3.2, 4.25));
    })},
    {"Scuttle", clip("Scuttle", "move", "dart", true, [](APose& p, double, double u, const A& a) {
      go(p, a, "dart", u);
      sway(p, a, u, formOf(a) == centipede ? 2.3 : 2, "dart");
      p.head({.up = 6, .left = 9 * wave(u + 0.1)});
      feel(p, {.up = -4, .out = 16, .wave = 10, .at = u});
      p.blink(0.12);
    })},
    {"Curl", clip("Roll up", "tricks", 1.5, false, [](APose& p, double t, double, const A& a) {
      coil(p, a, keys(t, {{0, 0}, {0.12, -0.02}, {0.85, 1.03}, {1.05, 0.985}, {1.5, 1}}));
      p.blink(max(hold(t, 0.1, 0.25, 0.4, 0.6), ramp(t, 0.8, 1.1) * shut(a)));
    }, {.into = "Curled"})},
    {"Curled", clip("Rolled up", "tricks", 5, true, [](APose& p, double t, double u, const A& a) {
      // whoever waits long enough sees it look out
      const double peep = hold(t, 2.4, 2.8, 3.5, 3.62);
      coil(p, a, 1 - 0.13 * peep + 0.006 * wave(u * 3));
      p.head({.up = 26 * peep});
      feel(p, {.up = 50 * peep, .wave = 8 * peep, .at = t * 2});
      p.look(14 * hold(t, 2.8, 2.9, 3.1, 3.2) - 14 * hold(t, 3.2, 3.3, 3.45, 3.55), 0);
      p.blink(lerp(shut(a), 0.12, hold(t, 2.5, 2.7, 3.45, 3.55)));
    })},
    {"Uncurl", clip("Unroll", "tricks", 1.6, false, [](APose& p, double t, double, const A& a) {
      coil(p, a, keys(t, {{0, 1}, {0.35, 0.86}, {0.6, 0.86}, {1.4, -0.015}, {1.6, 0}}));
      feel(p, {.up = 16 * hold(t, 0.3, 0.6, 1, 1.5)});
      p.blink(shut(a) * (1 - ramp(t, 0.2, 0.4)));
    }, {.into = "Idle"})},
  };
  return all;
}
/** Eyes shut: in a ball one looks down on them, and lids that close all the way leave them bare above. */
double shut(const A& a) { return formOf(a) == pill ? 0.5 : 1; }
/** How far it rolls up to sleep. */
double nap(const A& a) { return by(formOf(a), 0.9, 1, 1, 0.86); }
/** The bend it lay in, going out of it as it rolls up. */
void lainOff(APose& p, const A& a, double k) { path(p, a, [&](double s) { return Off{.x = formOf(a) == pill ? 0 : 0.034 * k * sin(s * TAU * 0.85 + 0.4)}; }); squat(p, a, k, true); }
void sat(APose& p, const A& a, double k, double u) { rear(p, a, k, {.up = 50, .u = u, .busy = 0.35, .head = 0.92}); squat(p, a, clamp(k, 0, 1) * 0.8, true); }
void turning(APose& p, const A& a, double u, int s) {
  if (formOf(a) != pill) { bend(p, a, [&](int i) { return Way{.left = s * 5.5 * (2.2 - i)}; }, std::nullopt); follow(p, a); }
  go(p, a, "walk", u, {.much = 0.62, .turn = double(s)});
  p.head({.left = s * 16.0});
  feel(p, {.out = 0, .wave = 6, .at = u});
  p.look(s * 12, 0);
}
void siding(APose& p, const A& a, double u, int s) {
  go(p, a, "walk", u, {.much = 0.7, .side = double(s)});
  path(p, a, [&](double q) { return Off{.x = s * 0.006 * wave(u - q)}; });
  p.head({.left = s * 14.0});
  feel(p, {.wave = 6, .at = u});
  p.look(s * 14, 0);
}
/** On its back: its legs shut over its belly, `k(n)` of the way; before that flung `open(n)`, and while it goes over laid back along its sides, `flat(n)`. */
template <class K, class F, class O> void dead(APose& p, K k, F flat, O open) {
  const double far = clamp(0.3 + 1.3 * longOf(p.skel, "L4"), 0.5, 0.84);
  each(p, [&](const Str& id, int n, double f, int) { const double b = flat(n), o = open(n); point(p, id, k(n), {.way = lerp(lerp(16, -26, f), -74, b), .up = lerp(lerp(-74, -30, o), -4, b), .far = lerp(lerp(far, 0.84, o), 0.9, b)}); });
}
/** A centipede and a woodlouse eat what lies there; a caterpillar has a leaf, and goes along its edge from the top to the bottom, again and again. */
void eating(APose& p, const A& a, double k, double t, double u) {
  if (formOf(a) != caterpillar) { bowed(p, a, k, 4 * wave(u * 6)); jaws(p, k * (0.35 + 0.35 * wave(t * 3))); return; }
  const double v = 0.5 - 0.5 * cos(u * 2 * TAU), nod = wave(t * 5);
  rear(p, a, 0.62 * k, {.up = lerp(58, 30, v), .u = u * 2, .busy = 0.12, .head = 0.7});
  p.head({.up = k * (-6 - 14 * v + 3 * nod)});
  jaws(p, k * (0.5 + 0.5 * nod));
  if (k > 0.02) show(p, "Leaf", BIG * k);
}
/** A foot stays where it stands only as far as its leg reaches: where the body rises over short legs, they hang from it. */
void within(APose& p, const A& a) {
  const Frames f = frames(p, a.L);
  const Skel& s = p.skel;
  for (const LegDef& l : s.legs) {
    const LegPose& g = p.legs.at(l.id);
    const double most = longOf(s, l.id) * 0.965;
    const Vec3& hip = f(s.index[l.bones[0]]).p;
    Vec3 d = s.at[s.index[l.toe]].clone().add(Vec3(g.out * l.side, g.up, g.ahead).multiplyScalar(a.L)).sub(hip);
    const double r = d.length();
    if (r > most) {
      d.multiplyScalar(most / r - 1);
      p.shift(l.id, {.out = L(a, d.x) * l.side, .up = L(a, d.y), .ahead = L(a, d.z)});
    }
  }
}
/** Its clips `alive`, and after all that its feet no further off than it can reach. */
OwnClips tied(const OwnClips& clips) {
  OwnClips out = alive(clips);
  for (auto& e : out) if (e.second) e.second = e.second->with({.fn = [fn = e.second->fn](APose& p, double t, double u, const A& a) { fn(p, t, u, a); within(p, a); }});
  return out;
}
/** Its end comes up to its front, its back in a loop; then its front goes on, as far as that. Nothing in between touches the ground. */
OwnClips INCH() {
  return tied({{"Inch", clip("Loop along", "move", "inch", true, [](APose& p, double, double u, const A& a) {
    constexpr double prof[]{0, -0.55, -1, -0.62, 0.62, 1, 0.55, 0};
    const double l = longWhole(p) / N, S = a.L * a.gaits["inch"].stride, r = ramp(u, 0.03, 0.46), f = ramp(u, 0.53, 0.97), less = S * (r - f);
    // (how steep the loop is, for its two ends to be so much nearer to each other)
    double lo = 0, hi = 88;
    for (int i = 0; i < 18; i++) {
      const double m = (lo + hi) / 2;
      double q = 0;
      for (const double v : prof) q = q + 1 - cos(v * m * DEG);
      (l * q < less ? lo : hi) = m;
    }
    bend(p, a, [&](int i) { return Way{.up = prof[i] * lo + (i == 0 ? 9 * hold(u, 0.53, 0.65, 0.85, 0.97) : 0)}; }, 7);
    const double back = L(a, S * (r - u)), fore = L(a, S * (f - u)), up = clamp(lo / 26, 0, 1);
    p.z += back;
    each(p, [&](const Str& id, int n, double, int) {
      if (n > 6) p.shift(id, {.up = 0.55 * hold(u, 0.02, 0.1, 0.36, 0.48), .ahead = back});
      else if (n < 3) p.shift(id, {.up = 0.6 * hold(u, 0.52, 0.6, 0.86, 0.98), .ahead = fore});
      else { aboard(p, id, up); p.shift(id, {.up = 0.1 * up, .ahead = (1 - up) * back}); }
    });
    feel(p, {.up = 10 * hold(u, 0.5, 0.7, 0.8, 1), .wave = 5, .at = u * 2});
    p.head({.up = 8 * hold(u, 0.5, 0.66, 0.84, 0.98)});
    p.blink(0.7 * hold(u, 0.42, 0.47, 0.49, 0.54));
  }, {.strides = 1})}});
}
/** Head over heels, for as long as it goes downhill. */
OwnClips ROLL() {
  return tied({{"Roll", clip("Roll along", "move", "roll", true, [](APose& p, double, double u, const A& a) {
    coil(p, a, 1, -360 * u);
    p.blink(shut(a));
  })}});
}

// ---- ways of going ------------------------------------------------------------------------------------------------------------------------------
/** When each foot comes down: a wave that runs along the legs `n` times (under 0: from the back to the front), the two sides together or by turns. */
Named<double> waves(double n, bool pair = false) {
  Named<double> beats;
  for (int i = 0; i < N; i++) { const Str no = std::to_string(i + 1); beats["L" + no] = round((i * n) / N); beats["R" + no] = round((i * n) / N + (pair ? 0 : 0.5)); }
  return beats;
}
struct Tune { Gait walk, run, stalk, dart, inch, roll; };
Named<Gait> gaitsOf(const Named<double>& beats, const Tune& o = {}) {
  const Gait none{.beats = beats, .flex = {0, 0}, .tip = 0.0, .sway = 0.0, .roll = 0.0, .bend = 0.0, .nod = {.much = 0, .times = 1, .at = 0}};
  return {
    {"walk", none.with({.time = 3, .stride = 2.2, .down = 0.62, .lift = 0.62, .curl = 14.0, .bob = {.much = 0.03, .times = 2, .at = 0.25}}).with(o.walk)},
    {"run", none.with({.time = 1.9, .stride = 3, .down = 0.5, .lift = 0.75, .curl = 20.0, .bob = {.much = 0.05, .times = 2, .at = 0.3}}).with(o.run)},
    {"stalk", none.with({.time = 6.5, .stride = 1.6, .down = 0.78, .lift = 0.7, .curl = 10.0, .carry = -0.2}).with(o.stalk)},
    {"dart", none.with({.time = 1.35, .stride = 3.8, .down = 0.42, .lift = 0.8, .curl = 24.0, .carry = -0.05, .bob = {.much = 0.06, .times = 2, .at = 0.3}}).with(o.dart)},
    {"inch", none.with({.time = 17, .stride = 3.4, .down = 0.5, .lift = 0.5}).with(o.inch)},
    {"roll", none.with({.time = 17, .stride = 30, .down = 0.5, .lift = 0}).with(o.roll)},
  };
}

// ---- its body -----------------------------------------------------------------------------------------------------------------------------------
/** The legs of each kind, and (last) a caterpillar's soft ones. */
const LegLook& LOOK(int which) {
  static const LegLook all[]{
    {.femur = {{-0.1, 0.72}, {0.2, 1}, {0.8, 0.9}, {1.02, 0.7}}, .tibia = {{0, 0.72}, {0.18, 0.84}, {0.7, 0.66}, {1.02, 0.5}}, .foot = {{0, 0.5}, {0.5, 0.42}, {1, 0.3}}, .bow = 0.02, .coxa = 1.25},
    {.femur = LEGS().insect.femur, .tibia = LEGS().insect.tibia, .foot = {{0, 0.6}, {0.5, 0.55}, {1, 0.45}}, .coxa = 1},
    {.femur = {{-0.1, 0.8}, {0.2, 1}, {0.8, 0.9}, {1.02, 0.72}}, .tibia = {{0, 0.75}, {0.3, 0.8}, {1.02, 0.55}}, .foot = {{0, 0.52}, {0.5, 0.45}, {1, 0.32}}, .coxa = 1.2},
    {.femur = {{-0.1, 1.1}, {0.5, 1}, {1, 0.9}}, .tibia = {{0, 0.9}, {0.5, 0.8}, {1, 0.66}}, .foot = {{0, 0.62}, {0.6, 0.45}, {1, 0.26}}, .coxa = 1.2},
    {.femur = {{-0.4, 1.16}, {0.5, 1.02}, {1, 0.95}}, .tibia = {{0, 0.95}, {0.5, 0.86}, {1, 0.9}}, .foot = {{0, 0.95}, {0.6, 1.06}, {1, 1}}, .coxa = 0},
  };
  return all[which];
}
constexpr int SOFT = 4;
double thickOf(const Traits& t, int i) { return body(t, "stout") * by(formOf(t), 0.0135 * (1 + 0.12 * (i / 7.0)), 0.0098, 0.0138, i < 3 ? 0.0145 : 0.0235); }
/** How far along the body from the posed leg the others of its piece are that go with it. */
Doubles along(const Traits& t) { const Plan& M = plan(t); const int per = M.B().per; const double d = M.len / N / per; return filled(per, [&](int j) { return (j - (per - 1) / 2.0) * -d; }); }
void legs(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const Form form = formOf(t);
  const List<CrawlLeg>& all = crawlerOf(k.skel).joints.legs;
  const Doubles go = along(t);
  struct Part { const char *part, *bone; const Keys& ks; };
  for (int i = 0; i < static_cast<int>(all.size()); i++) {
    const CrawlLeg& l = all[i];
    const Str n = std::to_string(i + 1);
    const std::array<V3, 4> js = legJoints(l);
    const double w = l.way * DEG, R = thickOf(t, i), y = k.j(l.on)[1];
    const V3 side{-sin(w), 0, cos(w)};
    const bool soft = form == caterpillar && i > 2;
    const LegLook& o = LOOK(soft ? SOFT : form);
    for (int j = 0; j < static_cast<int>(go.size()); j++) f.both([&] {
      const double dz = go[j];
      if (o.coxa != 0) f.tube({.part = "coxa" + n, .bones = {l.on}, .keys = {{{l.hip[0] * 0.6, lerp(l.hip[1], y, 0.3), l.hip[2] + dz}, thick(k, R * o.coxa)}, {{l.hip[0], l.hip[1], l.hip[2] + dz}, thick(k, R * o.coxa * 0.8)}}, .k = 0.014, .side = side});
      f.limb("leg" + n + "abc"[j], soft ? 0.02 : 0.007, [&] {
        int q = 0;
        for (const Part& e : {Part{"femur", "Femur", o.femur}, Part{"tibia", "Tibia", o.tibia}, Part{"foot", "Foot", o.foot}}) {
          const V3 &a = js[q], &b = js[q + 1];
          const bool foot = q == 2;
          const Str bone = Str("Left") + e.bone + n;
          f.tube({.part = e.part + n, .bones = foot ? List<Str>{bone, "LeftTip" + n} : List<Str>{bone}, .keys = mapped(e.ks, [&](const V2& v) { const double h = thick(k, R * v[1]); return TubeKey{{lerp(a[0], b[0], v[0]), max(lerp(a[1], b[1], v[0]), h * (foot ? 0.9 : 1)), lerp(a[2], b[2], v[0]) + dz}, h}; }), .k = 0.005, .side = side});
          q++;
        }
      });
    });
  }
}
// ---- what it wears ------------------------------------------------------------------------------------------------------------------------------
struct OnSkin { Vec3 p, n; };
/** A place on its trunk, `off` over it: `s` along it (0 the neck, 1 its end), `a` degrees from the top towards its left. It lies on the edges of the plates and not between them. */
OnSkin spot(Kit& k, double s, double a, double off = 0) {
  const Plan& M = plan(k.traits);
  const V3 g = M.girth(s);
  const double y = k.j("Body")[1], S = sin(a * DEG), C = cos(a * DEG);
  const Vec3 d = Vec3(S * g[0], C * g[1], 0).normalize(), n = Vec3(S / g[0], C / g[1], 0).normalize();
  double far = -INFINITY;
  for (const double e : {-0.012, 0.0, 0.012}) { const Opt<Vec3> p = k.flesh.hit({0, y, M.z(s) + e}, d, 0.4, true); far = max(far, p ? hypot(p->x, p->y - y) : 0); }
  return {Vec3(0, y, M.z(s)).addScaledVector(d, far).addScaledVector(n, off), n};
}
void boots(Kit& k) {
  const Traits& t = k.traits;
  const Form form = formOf(t);
  const List<CrawlLeg>& all = crawlerOf(k.skel).joints.legs;
  const Doubles go = along(t);
  for (int i = 0; i < static_cast<int>(all.size()); i++) {
    const std::array<V3, 4> js = legJoints(all[i]);
    const bool soft = form == caterpillar && i > 2;
    const double R = max(thickOf(t, i) * (soft ? 0.98 : 0.92), form == millipede ? 0.0078 : 0.0095), w = all[i].way * DEG, B = k.b("legs");
    const Str no = std::to_string(i + 1);
    for (int j = 0; j < static_cast<int>(go.size()); j++) k.sides([&](int s, const Str& side) {
      const double dz = go[j];
      const Vec3 a(js[2][0] * s, js[2][1], js[2][2] + dz), b(js[3][0] * s, 0, js[3][2] + dz), o(cos(w) * s, 0, sin(w));
      const char* ch = i == 2 && s < 0 && j == 0 ? "odd" : "rubber";
      const Skin foot = k.on(side + "Foot" + no), tip = k.on(side + "Tip" + no);
      const Vec3 up = a.clone().sub(b).normalize();
      const double high = min(a.distanceTo(b) * (B > 1.6 ? 0.42 : 0.78), R * 4.2);
      const Vec3 top = b.clone().addScaledVector(up, high);
      const auto at = [&](double f, double h) { return b.clone().addScaledVector(o, f * R).add(Vec3(0, h * R, 0)); };
      // the leg of it, down to the heel, and the toe; they are one, bent at the ankle
      sweep(k.sink(ch), {top, top.clone().lerp(at(-0.1, 1.25), 0.5), at(-0.1, 1.3), at(0.5, 0.98), at(1.15, 0.86), at(1.75, 0.74)}, [&](double f) { constexpr double wide[]{1.16, 1.1, 1.16, 1.12, 1.02, 0.66}; return Girth(R * wide[static_cast<int>(fx::round(f * 5))]); }, [&](const Vec3& p) { return p.y < R * 1.9 ? tip : foot; }, {.cols = 8});
      k.bead(ch, at(1.5, 0.78), {R * 0.94, R * 0.72, R * 0.86}, tip, {.rows = 6, .cols = 9});
      k.bead("sole", at(0.72, 0.2), {R * 1.08, R * 0.25, R * 1.72}, tip, {.rows = 5, .cols = 10, .turn = {0, atan2(o.x, o.z) / DEG, 0}});
      const Vec3 x = Vec3().crossVectors(up, o).normalize(), z = Vec3().crossVectors(x, up);
      k.cord("cuff", hoop(9, [&](double q) { return top.clone().addScaledVector(x, cos(q) * R * 1.18).addScaledVector(z, sin(q) * R * 1.18); }), R * 0.27, foot, {.closed = true, .cols = 5, .caps = false});
    });
  }
}
void scarf(Kit& k) {
  const Plan& M = plan(k.traits);
  const bool round_ = M.form == pill;
  const double y = k.j("Body")[1], big = sqrt(M.B().half[0] * M.w * M.B().half[1] * M.tall), t = big * 0.13, W = big * (round_ ? 0.32 : 0.5);
  // twice round its neck, the second time a little askew, a knot at its side, and the rest of it along its back in waves
  k.strap("wool", {0, y, M.z(0.028)}, {0, 0, 1}, {.wide = big * 0.4, .thick = t, .off = 0.003, .round = true, .skin = k.trunkAt});
  const List<RingPoint> ring = k.strap("stripe", {0, y, M.z(0.075)}, {0.16, 0.1, 1}, {.wide = big * 0.36, .thick = t * 1.15, .off = 0.004, .round = true, .skin = k.trunkAt});
  const RingPoint& at = ring[static_cast<int>(fx::round(ring.size() * 0.11))];
  const Skin s = k.trunkAt(at.p);
  const Vec3 knot = at.p.clone().addScaledVector(at.n, t * 0.2);
  k.bead("wool", knot, {big * 0.21, big * 0.17, big * 0.25}, s, {.rows = 8, .cols = 12, .turn = {0, 18, -(atan2(at.n.x, at.n.y) / DEG)}});
  constexpr int n = 22;
  const double end = round_ ? 0.8 : 0.7;
  const List<Vec3> line = filled(n + 1, [&](int i) { const double f = double(i) / n; return spot(k, lerp(0.085, end, f), lerp(30, 0, min(1, f * 3)) + (round_ ? 14 : 21) * sin(f * 9.5) * min(1, f * 2.4), t * 0.55 + 0.002 + t * 0.7 * max(0, 1 - f * 9)).p; });
  k.press(line, W * 1.15);
  ribbon(k, "wool", line, [&](double f) { return W * (0.8 + 0.2 * min(1, f * 5)); }, Vec3(0, 1, 0), k.trunkAt, {.thick = t * 0.48, .other = "stripe", .n = 11, .fringe = big * 0.42});
  // the short end, over its shoulder
  const List<Vec3> over = mapped(Doubles{0, 0.35, 0.7, 1}, [&](double f) { return spot(k, 0.09 + 0.085 * f, 40 + 34 * f, t * 0.6 + t * 0.8 * (1 - f)).p; });
  k.press(over, W);
  ribbon(k, "stripe", over, W * 0.8, at.n, k.trunkAt, {.thick = t * 0.45, .other = "wool", .n = 3, .fringe = big * 0.34});
}
void cap(Kit& k) {
  const Plan& M = plan(k.traits);
  const V3& E = crawlerOf(k.skel).joints.eye;
  const double R = (M.form == centipede ? 0.062 : 0.056) * M.h, over = (E[1] + M.eye * 1.02 - k.need("hat").at.y) / R;
  const Frame F = frame(k, "hat", R, {.up = max(0.05, over - 0.42), .ahead = M.form == caterpillar ? -0.5 : -0.62, .tilt = -7});
  const auto P = F.P;
  const auto d = F.d;
  const Skin& s = F.s;
  const auto same = [&] { return s; };
  k.cap(P(0, 0, 0), R * 0.9);
  // the band, the crown over it wider than the head and higher in front, a piping on its edge
  lathe(k.sink("band"), mapped(List<V2>{{0.6, min(-0.5, -0.1 - over)}, {0.7, -0.08}, {0.715, 0.3}}, [&](const V2& q) { return V2{q[0] * R, q[1] * R}; }), F.m, s, {.cols = 28});
  const auto crown = [&](double v, double a) {
    constexpr V2 prof[]{{0.7, 0.26}, {0.84, 0.36}, {0.98, 0.5}, {1.05, 0.62}, {1.02, 0.7}, {0.86, 0.72}, {0.5, 0.7}, {0.0005, 0.69}};
    const V2& q = prof[static_cast<int>(fx::round(v * 7))];
    const double r = q[0], y = q[1], C = cos(a);
    return P(sin(a) * r, y + 0.2 * C * min(1, r) * smoothstep(0.26, 0.7, y) + 0.06, C * r * 1.03);
  };
  const Vec3 mid = P(0, 0.5, 0);
  sheet(k.sink("cloth"), 8, k.n(30), [&](double u, double v, Vec3& o) { o = crown(v, u * TAU); }, same, [&](const Vec3& p) { return p.clone().sub(mid); }, true);
  k.cord("band", hoop(30, [&](double q) { return crown(3.0 / 7, q); }), R * 0.035, s, {.closed = true, .cols = 6, .caps = false});
  // the peak, shining, with a rim
  const auto peak = [&](double v, double u, double o) { const double a = (u * 2 - 1) * 1.12, e = cos(a * 1.4), r = 0.69 + v * 0.52 * max(0, e); return P(sin(a) * r, 0.03 + o - 0.3 * v * v * max(0, e) - 0.08 * v, cos(a) * r); };
  for (const V2& e : {V2{0.035, 1}, V2{0, -1}}) sheet(k.sink("peak"), 7, k.n(20), [&](double u, double v, Vec3& q) { q = peak(v, u, e[0]); }, same, d(0, e[1], 0.2 * e[1]));
  k.cord("peak", filled(17, [&](int i) { return peak(1, double(i) / 16, 0.018); }), R * 0.038, s, {.cols = 6});
  // a golden cord over it on two buttons, and a badge: a wheel with a pair of wings
  const auto c = [&](double a, double y, double r = 0.755) { return P(sin(a) * r, y, cos(a) * r); };
  for (const double y : {0.1, 0.17}) k.cord("metal", filled(13, [&](int i) { const double a = (double(i) / 6 - 1) * 1.16; return c(a, y - 0.035 * cos(a)); }), R * 0.026, s, {.cols = 5});
  for (const int g : {1, -1}) k.bead("metal", c(1.2 * g, 0.13, 0.74), R * 0.075, s, {.rows = 5, .cols = 9});
  const Vec3 z = d(0, 0, 1);
  const auto B = [&](double x, double y, double o = 0) { return P(x, 0.46 + y, 0.86).addScaledVector(z, o * R); };
  k.cord("metal", hoop(16, [&](double q) { return B(sin(q) * 0.135, cos(q) * 0.135, 0.03); }), R * 0.036, s, {.closed = true, .cols = 6, .caps = false});
  for (int i = 0; i < 4; i++) { const double q = (double(i) / 4) * PI; k.cord("metal", {B(sin(q) * 0.13, cos(q) * 0.13, 0.02), B(-sin(q) * 0.13, -cos(q) * 0.13, 0.02)}, R * 0.018, s, {.cols = 5}); }
  for (const int g : {1, -1}) for (int i = 0; i < 3; i++) k.spike("metal", {B(0.13 * g, 0.03 - 0.05 * i, 0.01), B((0.27 - 0.03 * i) * g, 0.08 - 0.055 * i, -0.02), B((0.42 - 0.07 * i) * g, 0.13 - 0.06 * i, -0.09)}, R * 0.04, s, {.tip = 0.15, .cols = 6, .flat = 0.6, .up = z, .steps = 5});
}
void glasses(Kit& k) {
  const Plan& M = plan(k.traits);
  const V3& E = crawlerOf(k.skel).joints.eye;
  const double eye = M.eye, h = M.h, r = eye * 1.2;
  const Skin s = k.on("Head");
  const Vec3 out = Vec3(0.16, M.form == pill ? 0.22 : 0.08, 1).normalize();
  List<Vec3> inner;
  k.sides([&](int g, const Str&) {
    const Vec3 z(out.x * g, out.y, out.z), x = Vec3(0, 1, 0).cross(z).normalize().multiplyScalar(g), y = Vec3().crossVectors(z, x).multiplyScalar(g), c = Vec3(max(E[0] * 1.04, r * 1.08) * g, E[1] - eye * 0.04, E[2]).addScaledVector(z, eye * 1.14);
    const auto at = [&](double a, double f = 1, double o = 0) { return c.clone().addScaledVector(x, cos(a) * r * f).addScaledVector(y, sin(a) * r * f).addScaledVector(z, o * r); };
    k.cord("frame", hoop(28, [&](double q) { return at(q); }), r * 0.085, s, {.closed = true, .cols = 8, .caps = false});
    for (const int e : {1, -1}) sheet(k.sink("glass"), 5, k.n(26), [&](double u, double v, Vec3& o) { o = at(u * TAU, 0.97 * (1 - v), 0.03 * e + 0.12 * (1 - pow(1 - v, 2))); }, [&] { return s; }, z.clone().multiplyScalar(e), true);
    // its bows go back past the eyes and end in a hook behind the head
    const double zb = k.j("Head")[2] + 0.012 * h;
    const Opt<Vec3> side = k.flesh.hit({0, E[1] - 0.006 * h, zb}, {double(g), 0, 0}, 0.3);
    const Vec3 hinge = at(0.12, 1.06), back(max(side ? abs(side->x) + 0.005 : 0, abs(hinge.x) * 0.92) * g, E[1] - 0.004 * h, zb);
    k.bead("frame", hinge, r * 0.13, s, {.rows = 5, .cols = 8});
    k.cord("frame", {hinge, Vec3(lerp(hinge.x, back.x, 0.35) + 0.006 * g, hinge.y, lerp(hinge.z, back.z, 0.35)), back, back.clone().add(Vec3(-0.003 * g, -0.012 * h, -0.016 * h))}, r * 0.062, s, {.cols = 6});
    inner.push_back(at(PI - 0.35, 1.02));
  });
  // the bridge, and what has held it together since somebody sat on it
  const Vec3 &a = inner[0], &b = inner[1], m = a.clone().lerp(b, 0.5).add(Vec3(0, r * 0.14, r * 0.12));
  k.cord("frame", {a, m, b}, r * 0.075, s, {.cols = 8});
  for (const double e : {-0.09, 0.03, 0.1}) k.bead("tape", m.clone().add(Vec3(e * r, 0, 0)), {r * 0.085, r * 0.15, r * 0.15}, s, {.rows = 6, .cols = 9, .turn = {0, 0, e * 90}});
}
void saddles(Kit& k) {
  const Plan& M = plan(k.traits);
  const bool round_ = M.form == pill;
  const double len = M.len, y = k.j("Body")[1], hl = len * (round_ ? 0.105 : 0.056);
  const Vec3 Z(0, 0, 1);
  for (const double s : round_ ? Doubles{0.3, 0.66} : Doubles{0.2, 0.385, 0.57, 0.755}) {
    const V3 g = M.girth(s);
    const double hw = g[0] * (round_ ? 0.4 : 0.56), z = M.z(s);
    double base = -INFINITY;
    for (const double e : {-0.8, 0.0, 0.8}) base = max(base, spot(k, s + (e * hl) / len, 0).p.y);
    base += 0.0105;
    const Skin one = k.trunkAt(Vec3(0, y, z));
    const auto on = [&](double x, double h, double v) { return Vec3(x * hw, base + h - g[1] * (1 - sqrt(max(0, 1 - pow((x * hw) / g[0], 2)))), z + v * hl); };
    k.press(filled(15, [&](int j) { return spot(k, clamp(s + (((j % 5) - 2) * 0.95 * hl) / len, 0.02, 0.98), (j / 5 - 1) * 26).p; }), hl * 1.05);
    k.cover("pad", mapped(Doubles{-1.24, -0.4, 0.4, 1.24}, [&](double e) { return Vec3(0, y, z + e * hl); }), {.reach = g[0] * (round_ ? 0.55 : 0.86), .off = 0.0035, .thick = 0.0035, .rows = 6, .cols = 16, .hang = false, .hem = "hem"});
    const List<RingPoint> belt = k.strap("strap", {0, y, z}, Z, {.wide = hl * 0.3, .thick = 0.0032, .off = 0.0072, .skin = k.trunkAt});
    const RingPoint& hole = belt[static_cast<int>(fx::round(belt.size() * 0.2))];
    clasp(k, "metal", hole, hl * 0.3, Vec3(0, 1, 0), k.trunkAt(hole.p));
    // the seat: low in the middle, a high back to it, a rounded front
    const auto seat = [&](double v) { return hl * (v < 0 ? 0.62 : 0.4) * pow(abs(v), 2.2); };
    ball(k.sink("leather"), Mat4(), one, {.rows = 12, .cols = k.n(22), .warp = [&](Vec3& p) { const double q = sign(p.x) * pow(abs(p.x), 0.8), v = sign(p.z) * pow(abs(p.z), 0.8); p = on(q * (v > 0 ? 1 - 0.32 * v : 1), seat(v) * (p.y > -0.2 ? 1 : 0.55) + p.y * hl * 0.17, v); }});
    k.cord("strap", filled(9, [&](int j) { const double a = (double(j) / 4 - 1) * 1.05; return on(sin(a) * 0.96, hl * 0.62 * pow(cos(a), 1.8) + hl * 0.15, -cos(a) * 0.97); }), hl * 0.075, one, {.cols = 6});
    k.bead("metal", on(0, hl * 0.72, 0.82), {hl * 0.15, hl * 0.13, hl * 0.15}, one, {.rows = 6, .cols = 10});
    k.cord("strap", {on(0, hl * 0.2, 0.8), on(0, hl * 0.5, 0.86), on(0, hl * 0.66, 0.82)}, hl * 0.1, one, {.cols = 7});
    // a stirrup on each side, short: who rides here has six of his own to put somewhere
    k.sides([&](int e, const Str&) {
      const List<OnSkin> p = mapped(Doubles{22, 44, 64}, [&](double a) { return spot(k, s - 0.004, a * e, 0.0098); });
      const OnSkin& q = p[2];
      const Vec3 down = q.p.clone().sub(p[1].p).normalize(), c = q.p.clone().addScaledVector(down, hl * 0.26).addScaledVector(q.n, 0.002);
      const Skin sk = k.trunkAt(q.p);
      k.cord("strap", {p[0].p, p[1].p, p[2].p}, Girth(0.0016, hl * 0.09), k.trunkAt, {.cols = 5, .up = p[1].n});
      k.cord("metal", mapped(List<V2>{{0, -0.3}, {0.22, -0.05}, {0.26, 0.22}, {-0.26, 0.22}, {-0.22, -0.05}}, [&](const V2& v) { return c.clone().addScaledVector(Z, v[0] * hl).addScaledVector(down, v[1] * hl); }), hl * 0.05, sk, {.closed = true, .cols = 5, .caps = false});
    });
  }
}
void lights(Kit& k) {
  const Plan& M = plan(k.traits);
  const V3 e = M.girth(1);
  const double y = k.j("Body")[1], W = max(e[0] * 1.32, 0.058), H = max(W * 0.34, 0.021), cy = y + e[1] * 0.85 + H * 0.8;
  const Skin s = k.on(PIECES()[N - 1]);
  const Opt<Vec3> back = k.flesh.hit({0, y + e[1] * 0.4, M.z(0.98)}, {0, 0, -1}, 0.3, true);
  const double z = (back ? back->z : M.z(1) - 0.02) - 0.012, T = H * 0.16;
  const auto P = [&](double u, double v, double d = 0) { return Vec3(u * W, cy + v * H, z - 0.12 * v * H - d); };
  const auto sq = [](double v) { return sign(v) * pow(abs(v), 0.28); };
  List<Vec3> under;
  for (const double u : {-1.0, -0.5, 0.0, 0.5, 1.0}) { under.push_back(P(u, -1)); under.push_back(P(u, 0.6)); under.push_back(spot(k, 0.94, u * 40).p); }
  k.press(under, max(H * 1.5, 0.045));
  ball(k.sink("board"), Mat4(), s, {.rows = 12, .cols = 28, .warp = [&](Vec3& p) { const double u = sq(p.x), v = sq(p.y); p = P(u, v, T * max(-1, min(1, p.z * 2.4))); }});
  // its stripes lean outward from the middle, on both sides of it; a rim holds it, four rivets hold the rim
  for (const int f : {1, -1}) for (const int g : {1, -1}) for (const double u : {0.16, 0.5, 0.84}) {
    const double lean = u > 0.8 ? 0.13 : 0.2;
    const auto a = [&](double v) { return P(g * min(0.97, u + v * lean), v * 0.86, f * T * 1.02); };
    sweep(k.sink("red"), {a(-1), a(0), a(1)}, [&](double) { return Girth(T * 0.16, W * (u > 0.8 ? 0.05 : 0.082)); }, s, {.cols = 5, .caps = true, .up = Vec3(0, 0, -f)});
  }
  k.cord("iron", mapped(List<V2>{{-1, -0.8}, {-1, 0}, {-1, 0.8}, {-0.94, 1}, {0, 1}, {0.94, 1}, {1, 0.8}, {1, 0}, {1, -0.8}, {0.94, -1}, {0, -1}, {-0.94, -1}}, [&](const V2& q) { return P(q[0], q[1]); }), H * 0.095, s, {.closed = true, .cols = 6, .caps = false});
  for (const double u : {-0.9, 0.9}) for (const double v : {-0.72, 0.72}) k.bead("iron", P(u, v, T * 1.1), H * 0.09, s, {.rows = 5, .cols = 7});
  // a lamp on each end of it with a hood over it, and two irons that carry all this
  k.sides([&](int g, const Str&) {
    const Vec3 c = P(0.72 * g, 1.42, T * 0.4);
    const double r = H * 0.44;
    const auto off = [&](double x, double u, double v) { return c.clone().add(Vec3(x, u, v)); };
    lathe(k.sink("iron"), mapped(List<V2>{{0.0005, -0.75}, {0.6, -0.72}, {0.95, -0.4}, {1.08, 0.2}, {1.12, 0.62}, {0.98, 0.62}, {0.9, 0.3}, {0.0005, 0.28}}, [&](const V2& q) { return V2{q[0] * r, q[1] * r}; }), Mat4().makeRotationX(-PI / 2).setPosition(c), s, {.cols = 16});
    k.bead("lamp", off(0, 0, -r * 0.34), {r * 0.88, r * 0.88, r * 0.5}, s, {.rows = 8, .cols = 14});
    k.cord("iron", {off(-r * 0.86, 0, -r * 0.85), off(r * 0.86, 0, -r * 0.85)}, r * 0.07, s, {.cols = 5});
    const Vec3 more(0, 0, -r * 0.35);
    k.cord("iron", {off(0, r * 0.86, -r * 0.5).add(more), off(0, -r * 0.86, -r * 0.5).add(more)}, r * 0.07, s, {.cols = 5});
    k.cord("iron", {P(0.72 * g, 0.9, 0), P(0.72 * g, 1.12, 0)}, H * 0.13, s, {.cols = 6});
    const Vec3 foot = spot(k, 0.93, 34 * g, 0.001).p;
    k.cord("iron", {P(0.5 * g, -0.2, -T * 1.4), P(0.5 * g, -0.75, -T * 2.4), foot.clone().add(Vec3(0, 0.006, -0.012)), foot.clone().add(Vec3(0, 0.002, 0.012))}, Girth(H * 0.07, H * 0.15), s, {.cols = 6, .up = Vec3(0, 1, 0)});
    k.bead("iron", foot.clone().add(Vec3(0, 0.005, 0.004)), H * 0.12, s, {.rows = 5, .cols = 8});
  });
}
struct LegPiece { std::string_view name; int n = 0; };
/** Which piece of which leg a part of the flesh is, by its name ("femur3"). */
LegPiece pieceOf(std::string_view part) {
  for (const std::string_view name : {"coxa", "femur", "tibia", "foot"}) if (part.size() == name.size() + 1 && startsWith(part, name) && part.back() >= '0' && part.back() <= '9') return {name, part.back() - '0'};
  return {};
}
void sweater(Kit& k) {
  const Plan& M = plan(k.traits);
  const bool round_ = M.form == pill, far = k.b("legs") > 1.6;
  const List<CrawlLeg>& all = crawlerOf(k.skel).joints.legs;
  const double y = k.j("Body")[1], z0 = M.z(0.012), z1 = M.z(round_ ? 0.72 : 0.62), thick = far ? 0.0072 : 0.0052, R = round_ ? 5 : 9, reach = abs(along(k.traits)[0]);
  int last = 0;
  for (const CrawlLeg& l : all) if (l.hip[2] - reach > z1 + 0.012) last++;
  // over the trunk to its middle, and down each leg on the way to past where an elbow would be
  const auto where = [&](const Vec3& p, std::string_view part) -> double {
    const LegPiece q = pieceOf(part);
    if (q.name.empty()) return startsWith(part, "plate") ? min(z0 - p.z, p.z - z1) : -1;
    if (q.n > last) return q.name == "coxa" ? min(z0 - p.z, p.z - z1) : -1;
    if (q.name == "coxa") return 0.03;
    if (q.name == "foot") return -1;
    const CrawlLeg& l = all[q.n - 1];
    const std::array<V3, 4> js = legJoints(l);
    const auto out = [](const V3& a, const V3& b) { return hypot(b[0] - a[0], b[2] - a[2]); };
    return min(0.03, out(js[0], js[1]) + 0.4 * out(js[1], js[2]) - (abs(p.x) - js[0][0]) / max(0.3, cos(l.way * DEG)));
  };
  const auto stripe = [&](const Vec3& p, std::string_view part) -> double { return startsWith(part, "femur") || startsWith(part, "coxa") || startsWith(part, "tibia") ? -1 : sin(((z0 - p.z) / (z0 - z1)) * PI * 2 * (R / 2)) * 0.01 - 0.002; };
  k.shell("wool", thick, where, {.even = far ? 0 : 2, .hem = "hem", .edge = {0.0036, 0.0036}, .also = {.channel = "stripe", .where = stripe}});
  k.strap("hem", {0, y, z0 - 0.006}, {0, 0, 1}, {.wide = 0.03 * min(1.2, M.w), .thick = 0.0105, .off = 0.002, .round = true, .skin = k.trunkAt});
}
List<WearDef> wardrobe() {
  return {
    {.id = "centipede-boots", .label = "Rubber boots, all of them", .about = "By the time the last one is on, the rain has stopped. One of them belongs to somebody else.", .slot = "feet",
     .channels = {{"rubber", {"rubber", "#f2c22e"}}, {"sole", {"rubber", "#5b3a26"}}, {"cuff", {"rubber", "#fff0b0"}}, {"odd", {"rubber", "#d8404a"}}}, .build = boots},
    {.id = "centipede-scarf", .label = "Long scarf", .about = "Begun as a sock. It was so pleasant to knit that nobody stopped in time.", .slot = "neck",
     .channels = {{"wool", {"knit", "#c23b3b"}}, {"stripe", {"knit", "#f3e6c4"}}}, .build = scarf},
    {.id = "centipede-cap", .label = "Conductor's cap", .about = "All aboard, please mind the gap between the feet. The next stop is under the flowerpot.", .slot = "head",
     .channels = {{"cloth", {"felt", "#2c4a78"}}, {"band", {"felt", "#b8322f"}}, {"peak", {"plastic", "#1b1d26"}}, {"metal", {"metal", "#e6bd4a"}}}, .build = cap},
    {.id = "centipede-glasses", .label = "Reading glasses", .about = "For the small print, and for finding out which foot it is that itches.", .slot = "face",
     .channels = {{"frame", {"metal", "#d9a93c"}}, {"glass", {"glass", "#d6f0f4", 0.16}}, {"tape", {"cloth", "#f4efe2"}}}, .build = glasses},
    {.id = "centipede-saddles", .label = "Seats for four", .about = "The ants pay in crumbs. Children under two millimetres ride for nothing.", .slot = "back",
     .channels = {{"pad", {"check", "#3f7f6a"}}, {"hem", {"braid", "#efd9a0"}}, {"leather", {"leather", "#9a5a30"}}, {"strap", {"leather", "#5a321d"}}, {"metal", {"metal", "#d3c9b2"}}}, .build = saddles},
    {.id = "centipede-lights", .label = "Long vehicle board", .about = "Striped, with two red lamps. Overtaking takes a while, and it wants you to know that before you begin.", .slot = "tail",
     .channels = {{"board", {"metal", "#f4c62c"}}, {"red", {"plastic", "#c8332c"}}, {"iron", {"metal", "#5a5f68"}}, {"lamp", {"glow", "#ff4a36"}}}, .build = lights},
    {.id = "centipede-sweater", .label = "Sweater with too many sleeves", .about = "The pattern said: knit two sleeves the same. Then it said: repeat.", .slot = "body",
     .channels = {{"wool", {"knit", "#2f7f86"}}, {"stripe", {"knit", "#f1e2b8"}}, {"hem", {"knit", "#d6455a"}}}, .build = sweater},
  };
}

// ---- the four a species is made of: its bones, its body, its coat, and whatever else is on it ---------------------------------------------------
Skel skeleton(const Traits& t) {
  const Form form = formOf(t);
  Skel s = crawler(onLegs(bones(t), body(t, "legs")), {.head = 1, .fidget = 1.1, .jaw = form == centipede ? V3{0, 26, 0} : V3{6, 20, 0}});
  // (its front is turned by `bend` and the head by itself)
  s.roles.front = {};
  s.kept.set(Long{plan(t).len});
  // (its leaf waits inside a piece that stays where it is while it eats)
  if (form == caterpillar) s.bone("Leaf", "Abdomen4", s.j("Abdomen4"));
  return s;
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const Plan& M = plan(t);
  const Form form = M.form;
  const double h = M.h, y = k.j("Body")[1];
  const Kit::Local H = k.local("Head", h);
  const auto at = [&](double s) { return V3{0, y, M.z(s)}; };
  const auto piece = [](double s) { return PIECES()[static_cast<int>(clamp(floor(s * N), 0, N - 1))]; };
  const Str& endBone = PIECES()[N - 1];
  f.cell = form == pill ? 0.0098 : 0.0112;
  f.finer('y', -0.02, 0.026, 1.7);
  // the rings of it, from the back, each over the next one; a caterpillar's are soft and run into each other
  const int R = M.B().rings;
  const auto cut = [&](int i) { return (i + (form == centipede && i % 2 && i < R ? 0.16 : 0)) / R; };
  for (int i = R - 1; i >= 0; i--) {
    const double a = cut(i), c = cut(i + 1), m = (a + c) / 2;
    List<Str> on{piece(a + 0.004)};
    if (const Str other = piece(c - 0.004); other != on[0]) on.push_back(other);
    const Str name = "plate" + std::to_string(i);
    if (form == caterpillar) {
      const V3 g = M.girth(m);
      const double o = 0.88 + 0.03 * sin(i * 2.1);
      const V3 less{g[0] * o, g[1] * o, g[2] * o};
      f.tube({.part = name, .bones = on, .keys = {{at(a - 0.006), less}, {at(lerp(a, c, 0.3)), g}, {at(lerp(a, c, 0.7)), g}, {at(c + 0.006), less}}, .k = 0.012, .cap = 0.5});
    } else plate(k, name, on, at(a), at(c), M.girth(a), M.girth(c), form == pill ? creepers::PlateOptions{.e = 2.15, .lip = 1.06} : form == millipede ? creepers::PlateOptions{.e = 2, .lip = 1.035} : creepers::PlateOptions{.e = 2.5, .lip = 1.045});
  }
  const V3 e = M.girth(1);
  const double zr = M.z(1);
  f.ball({.part = "end", .bone = endBone, .at = {0, y - 0.004, zr + 0.006}, .r = {e[0] * 0.8, e[1] * 0.8, form == pill ? 0.045 : form == caterpillar ? 0.03 : 0.028}, .k = 0.01});
  // what it has at its end: a centipede its longest legs, that it does not walk on; a woodlouse two short pegs
  const double tr = body(t, "trail");
  if (form == centipede && tr > 0.05) f.both([&] { f.limb("trail", 0.006, [&] {
    const V3 p[]{{e[0] * 0.55, y - 0.004, zr + 0.012}, {e[0] * 0.9 + 0.02 * tr, y + 0.014, zr - 0.055 * tr}, {e[0] + 0.05 * tr, y + 0.006, zr - 0.115 * tr}, {e[0] + 0.07 * tr, y - 0.02, zr - 0.17 * tr}, {e[0] + 0.084 * tr, y - 0.034, zr - 0.215 * tr}};
    const double r = 0.0152 * sqrt(body(t, "stout")) * lerp(0.8, 1, tr / 2);
    for (int i = 3; i >= 0; i--) f.tube({.part = "trail" + std::to_string(i + 1), .bones = {endBone}, .keys = {{p[i], thick(k, r * (1 - 0.17 * i) * 0.8)}, {{lerp(p[i][0], p[i + 1][0], 0.7), lerp(p[i][1], p[i + 1][1], 0.7), lerp(p[i][2], p[i + 1][2], 0.7)}, thick(k, r * (1 - 0.17 * i))}, {p[i + 1], thick(k, r * (0.72 - 0.16 * i))}}, .k = 0.004});
  }); });
  if (form == pill) f.both([&] { f.tube({.part = "peg", .bones = {endBone}, .keys = {{{e[0] * 0.5, y - 0.012, zr}, {0.018, 0.014}}, {{e[0] * 0.62, y - 0.02, zr - 0.052 * M.w}, {0.012, 0.01}}}, .k = 0.008}); });
  // the head
  const List<V3>& J = crawlerOf(k.skel).joints.jaws;
  if (form == centipede) {
    f.tube({.part = "head", .bones = {"Head"}, .keys = {{H(0, 0, -0.018), {0.056 * h, 0.036 * h, 0.03 * h}}, {H(0, 0.002, 0.03), {0.068 * h, 0.043 * h, 0.033 * h}}, {H(0, 0, 0.078), {0.054 * h, 0.034 * h, 0.028 * h}}}, .k = 0.01, .e = 2.3, .cap = 0.5});
    f.both([&] { f.crease({H(0.016, 0.06, -0.02), H(0.02, 0.06, 0.03), H(0.012, 0.05, 0.08)}, 0.008, 0.008, "head"); });
    const double q = body(t, "fangs");
    f.both([&] { f.limb("jaw", 0.008, [&] { f.tube({.part = "jaw", .bones = {"LeftJaw"}, .keys = {{{J[0][0] * 0.9, J[0][1], J[0][2] - 0.008}, {0.019 * q, 0.017 * q}}, {{J[0][0] + 0.014 * q, J[0][1] - 0.004, lerp(J[0][2], J[1][2], 0.42)}, {0.0175 * q, 0.015 * q}}, {{lerp(J[0][0], J[1][0], 0.55) + 0.012 * q, lerp(J[0][1], J[1][1], 0.8), lerp(J[0][2], J[1][2], 0.86)}, thick(k, 0.0095 * q)}}, .k = 0.006}); }); });
  } else {
    const bool soft = form == caterpillar;
    if (form == millipede) f.ball({.part = "head", .bone = "Head", .at = H(0, -0.002, 0.024), .r = {0.054 * h, 0.052 * h, 0.048 * h}, .k = 0.012});
    else if (form == pill) f.ball({.part = "head", .bone = "Head", .at = H(0, 0.002, 0.012), .r = {0.072 * h, 0.05 * h, 0.044 * h}, .k = 0.012});
    else {
      f.ball({.part = "head", .bone = "Head", .at = H(0, 0, 0.044), .r = {0.07 * h, 0.066 * h, 0.06 * h}, .k = 0.012});
      f.both([&] { f.ball({.part = "head", .bone = "Head", .at = H(0.03, 0.006, 0.05), .r = {0.045 * h, 0.056 * h, 0.05 * h}, .k = 0.014}); });
      f.crease({H(0, 0.075, 0.03), H(0, 0.06, 0.085), H(0, 0.02, 0.115)}, 0.009, 0.011, "head");
    }
    const double r = (soft ? 0.0135 : 0.0115) * h;
    f.both([&] { f.limb("jaw", 0.006, [&] { f.tube({.part = "jaw", .bones = {"LeftJaw"}, .keys = {{{J[0][0], J[0][1] + 0.004, J[0][2] - 0.012}, r}, {{J[0][0] * 1.05, J[0][1], lerp(J[0][2], J[1][2], 0.4)}, r * 1.1}, {J[1], thick(k, r * 0.6)}}, .k = 0.005}); }); });
    // a small mouth between them
    f.crease({H(-0.03, soft ? -0.02 : -0.016, soft ? 0.098 : 0.07), H(0, soft ? -0.032 : -0.025, soft ? 0.108 : 0.076), H(0.03, soft ? -0.02 : -0.016, soft ? 0.098 : 0.07)}, 0.007, 0.008, "head");
  }
  legs(k);
}

/** How high the middle of it is on the legs it has. */
double k0(const Traits& t) { return plan(t).y + (body(t, "legs") - 1) * 0.066 * 0.8; }
/** The number at the end of a part's name, from its `from`th letter on. */
int numberIn(std::string_view part, size_t from) { int n = 0; for (const char c : part.substr(from)) n = n * 10 + (c - '0'); return n; }
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const Plan& M = plan(t);
  const double seed = t.seed;
  const LegPart* l = legOf(p);
  const int ring = startsWith(p.part, "plate") ? numberIn(p.part, 5) : p.part == "end" ? M.B().rings - 1 : -1;
  const double n = noise(p.x, p.y, p.z, 0.05, seed), top = edge(p.ny, -0.1, 0.25);
  const bool soft = M.form == caterpillar, dull = t.options["shine"] == "dull";
  const Str& pat = t.pattern;
  const RGB &light = c["light"], &dark = c["dark"], &mark = c["mark"], &legs = c["legs"], &tips = c["tips"], &shell = c["shell"], &head = c["head"];
  if (p.on == "lock") { const double s = (M.zf - p.z) / M.len; const bool mid = pat == "banded" && s > 0.3 && s < 0.72; p.set(mid ? mark : c["hair"]).tone(0.86 + 0.3 * noise(p.x, p.y, p.z, 0.02, seed)); return; }
  if (l) {
    const bool foot = l->piece == "foot", coxa = l->piece == "coxa";
    if (soft && l->n > 3) p.set(shell).mix(light, 0.35).mix(dark, 0.7 * (foot ? edge(p.s, 0.45, 0.1) : 0));
    else {
      p.set(legs).mix(light, 0.35 * p.under(-30, 30));
      if (pat == "striped") p.mix(mark, coxa ? 0 : 0.85 * edge(sin(p.s * PI * (foot ? 3 : 2) - 0.6), 0.45, 0.12));
      if (foot) p.mix(tips, 0.85 * edge(p.s, 0.55, 0.08));
      if (!coxa) p.mix(dark, 0.6 * joints(p, 0.06));
    }
  } else if (startsWith(p.part, "trail")) p.set(legs).mix(tips, (0.28 * (numberIn(p.part, 5) - 1))).mix(dark, 0.6 * (1 - edge(p.s, 0.08, 0.06)));
  else if (p.part == "jaw") p.set(c["jaws"]).mix(light, 0.2 * p.under(-30, 30)).mix(c["fang"], 0.85 * edge(p.s, 0.78, 0.08));
  else if (p.part == "head") {
    p.set(head).mix(light, 0.45 * edge(-p.ny, 0.3, 0.25));
    if (soft) p.mix(light, 0.35 * edge(p.nz, 0.3, 0.3)).mix(mark, 0.5 * edge(cloud(p.x, p.y, p.z, 0.03, seed + 4), 0.64, 0.05));
    if (pat == "edged") p.mix(mark, 0.4 * top * edge(cloud(p.x, p.y, p.z, 0.05, seed + 4), 0.55, 0.1));
  } else {
    const bool odd = ring % 2 != 0;
    const double x = abs(p.x) / M.girth(clamp((M.zf - p.z) / M.len, 0, 1))[0];
    p.set(shell).mix(light, (soft ? 0.5 : 0.75) * edge(-p.ny, 0.3, 0.25));
    if (soft) {
      // a pale line along each side, and slanted strokes over it
      const double v = (p.y - k0(t)) / M.B().half[1];
      p.mix(light, 0.8 * edge(1 - abs(v + 0.18) * 7, 0.2, 0.25)).mix(dark, 0.35 * (1 - edge(min(p.s, 1 - p.s), 0.07, 0.06)));
      if (pat == "spotted") { const double q = hypot((p.s - 0.5) * 1.5, (x - 0.62) * 1.15); p.mix(dark, 0.85 * top * (1 - edge(q, 0.27, 0.03))).mix(mark, 0.95 * top * (1 - edge(q, 0.2, 0.03))); }
      if (pat == "banded") p.mix(mark, 0.8 * edge(p.s, 0.62, 0.05));
      if (pat == "striped") p.mix(mark, 0.85 * top * (1 - edge(x, 0.2, 0.04)));
      if (pat == "edged") p.mix(mark, 0.8 * edge(p.s, 0.8, 0.05));
    } else {
      if (pat == "banded") p.mix(mark, M.form == centipede ? 0.92 * top * edge(p.s, 0.56, 0.04) : 0.92 * edge(p.s, 0.6, 0.05) * (odd ? 1 : 0.85));
      if (pat == "striped") p.mix(mark, 0.9 * top * max(1 - edge(x, 0.17, 0.03), edge(x, 0.55, 0.03) * (1 - edge(x, 0.8, 0.03))));
      if (pat == "spotted") for (const V2& q : {V2{0.3, 0.17}, V2{0.72, 0.21}}) p.mix(mark, 0.9 * top * (1 - edge(hypot((p.s - 0.45) * 1.05, (x - q[0]) * 1.6 + 0.05 * n), q[1], 0.04)));
      if (pat == "edged") p.mix(mark, 0.6 * top * (1 - edge(p.s, 0.4, 0.2)) * (0.6 + 0.4 * n)).mix(light, 0.35 * top * (1 - edge(x, 0.13, 0.05)));
      seams(p, p.s, light, dark, {.rim = pat == "edged" ? 0.8 : pat == "banded" ? 0 : 0.35, .at = 0.74, .dark = 0.85});
    }
  }
  if (p.on == "lid") p.set(M.form == centipede || soft ? head : shell).tone(1.16).mix(light, 0.16);
  if (p.on.empty()) p.on = "skin";
  if (dull && ring >= 0 && !soft) p.mix(dark, 0.3 * pits(p, 0.02, 0.2, seed) * top).mix(light, 0.25 * pits(p, 0.024, 0.16, seed + 5) * top).mix(dark, 0.14 * grime(p, 0.06, seed + 8, 0.4));
  p.tone(0.94 + 0.12 * n);
  if (p.on != "skin") return;
  if (!(soft && !l && p.part != "head")) p.mix({1, 1, 1}, (dull ? 0.3 : 0.7) * gloss(p, soft ? 14 : 12, {0.42, 0.82, 0.38}, 0.5));
  else p.mix({1, 1, 1}, 0.32 * gloss(p, 10, {0.42, 0.82, 0.38}, 0.3));
}

void claw(Kit& k);
void leaf(Kit& k);
void parts(Kit& k) {
  const Traits& t = k.traits;
  const Plan& M = plan(t);
  const Form form = M.form;
  const double h = M.h, y = k.j("Body")[1];
  const int rings = M.B().rings;
  const CrawlerJoints& J = crawlerOf(k.skel).joints;
  const Str& growth = t.options["growth"];
  const Str& endBone = PIECES()[N - 1];
  k.eye({.at = J.eye, .r = M.eye, .dir = V3{0.26, form == pill ? 0.3 : 0.14, 1}, .iris = 0.68, .pupil = 0.55, .lid = 14, .slant = form == centipede ? -5.0 : 5.0, .rim = 0.16, .glint = 0.28});
  const double r = (form == caterpillar ? 0.0088 : form == centipede ? 0.0078 : 0.0082) * sqrt(h);
  feelers(k, "feeler", form == centipede ? V2{r, r * 0.42} : form == pill ? V2{r * 1.1, r * 0.5} : V2{r, r * 0.95}, {.pieces = form == centipede ? 17 : form == caterpillar ? 3 : form == pill ? 6 : 7, .knob = form == centipede ? 0.4 : 0.3, .club = form == millipede || form == caterpillar ? Opt<V3>(V3{r * 1.35, r * 1.35, r * 1.35}) : std::nullopt});
  const V3 &a = J.jaws[0], &e = J.jaws[1];
  if (form == centipede) {
    const double q = body(t, "fangs");
    k.sides([&](int s, const Str& side) { k.spike("fang", {{(lerp(a[0], e[0], 0.5) + 0.013 * q) * s, lerp(a[1], e[1], 0.75), lerp(a[2], e[2], 0.8)}, {(e[0] + 0.012 * q) * s, e[1], e[2]}, {(e[0] - 0.006 * q) * s, e[1] - 0.004, e[2] + 0.014 * q}}, 0.0092 * q, k.on(side + "Jaw"), {.tip = 0.06, .cols = 8, .steps = 6}); });
  } else k.sides([&](int s, const Str& side) { for (const int g : {1, 0, -1}) k.spike("fang", {{e[0] * s, e[1] + 0.005 * g, e[2] - 0.008}, {(e[0] - 0.002) * s, e[1] + 0.006 * g, e[2] + 0.001}, {(e[0] - 0.006) * s, e[1] + 0.006 * g, e[2] + 0.008}}, 0.0042 * h, k.on(side + "Jaw"), {.cols = 5, .steps = 3}); });
  if (form == centipede) claw(k);
  if (growth == "spines") for (int i = 1; i < rings; i += form == millipede ? 2 : 1) {
    const double s = (i + 0.72) / rings;
    const V3 g = M.girth(s);
    const Vec3 at(0, y, M.z(s));
    k.sides([&](int e, const Str&) {
      for (const V3& w : {V3{0.95, 0.35, 1}, V3{0.5, 0.9, 0.75}}) {
        const Vec3 d = Vec3(w[0] * e * g[0], w[1] * g[1], 0).normalize();
        const Opt<Vec3> q = k.flesh.hit(at, d, 0.3);
        if (q) k.spike("thorn", {q->clone().addScaledVector(d, -0.006), q->clone().addScaledVector(d, 0.012 * w[2]), q->clone().addScaledVector(d, 0.024 * w[2]).add(Vec3(0, 0, -0.012))}, 0.0062, k.skinAt(*q), {.cols = 6, .steps = 3});
      }
    });
  }
  if (growth == "horn") {
    const Opt<Vec3> q = k.flesh.hit({0, y, M.z(0.93)}, {0, 1, -0.12}, 0.3);
    if (q) k.spike("horn", {{0, q->y - 0.012, q->z + 0.004}, {0, q->y + 0.035, q->z - 0.014}, {0, q->y + 0.07, q->z - 0.05}, {0, q->y + 0.088, q->z - 0.092}}, 0.0165, k.on(endBone), {.tip = 0.1, .rings = 5, .deep = 0.1, .cols = 9, .steps = 10});
  }
  const double fur = body(t, "fur");
  if (growth == "wool") tuft(k, [](const ShagAt& p) { return (startsWith(p.part, "plate") || p.part == "end") && p.n.y > -0.45 ? 1 : 0; }, {.len = 0.068 * fur, .wide = 0.0092, .gap = 0.0205, .rise = 0.82, .droop = 0.05});
  if (growth == "tufts") for (int i = 1; i < rings; i++) {
    const double s = (i + 0.5) / rings;
    const V3 g = M.girth(s);
    struct Brush { double a; int n; };
    for (const Brush& b : {Brush{0, 7}, Brush{58, 5}, Brush{-58, 5}, Brush{100, 4}, Brush{-100, 4}}) {
      const Vec3 d = Vec3(sin(b.a * DEG) * g[0], cos(b.a * DEG) * g[1], 0).normalize();
      const Opt<Vec3> q = k.flesh.hit({0, y, M.z(s)}, d, 0.3);
      if (q) for (int j = 0; j < b.n; j++) { const double v = (double(j) / b.n) * TAU; k.lock(q->clone().addScaledVector(d, -0.004), d.clone().add(Vec3(cos(v) * 0.42, 0.1, sin(v) * 0.42)), {.len = 0.052 * fur, .wide = 0.0055, .droop = 0.12, .points = 3}); }
    }
  }
  if (form == caterpillar) leaf(k);
  places(k, {.neck = PlacesOptions::Neck{.at = {y, M.z(0.012)}, .way = {0, 1}}, .saddle = YZ{y, M.z(0.42)}, .girth = YZ{y, M.z(0.3)}});
  // (its last legs are not to go into the ground either, when it rolls over)
  const double tr = body(t, "trail");
  if (form == centipede && tr > 0.05) {
    const V3 g = M.girth(1);
    const int i = k.skel.index[endBone];
    for (const int s : {1, -1}) {
      crawlerOf(k.skel).probes.push_back({Vec3((g[0] + 0.084 * tr) * s, y - 0.04, M.z(1) - 0.215 * tr), i});
      crawlerOf(k.skel).probes.push_back({Vec3((g[0] + 0.05 * tr) * s, y - 0.012, M.z(1) - 0.115 * tr), i});
    }
  }
}
/** The claws of the legs that go along with the posed ones. */
void claw(Kit& k) {
  const List<CrawlLeg>& all = crawlerOf(k.skel).joints.legs;
  const double r = 0.0034 * sqrt(k.b("stout"));
  for (int i = 0; i < static_cast<int>(all.size()); i++) {
    const V3 j = legJoints(all[i])[3];
    const double w = all[i].way * DEG;
    for (const double dz : along(k.traits)) k.sides([&](int s, const Str& side) { k.spike("thorn", {{j[0] * s, j[1], j[2] + dz}, {(j[0] + cos(w) * 0.012) * s, j[1] - 0.002, j[2] + dz + sin(w) * 0.012}, {(j[0] + cos(w) * 0.021) * s, 0.0015, j[2] + dz + sin(w) * 0.021}}, r * 1.25, k.on(side + "Tip" + std::to_string(i + 1)), {.cols = 6, .steps = 3}); });
  }
}
/** What a caterpillar eats, tiny and inside it until then: a leaf that stands before it, with the marks of its meals along the edge. */
void leaf(Kit& k) {
  const Vec3 o(k.j("Leaf"));
  const Skin s = k.on("Leaf");
  const auto at = [&](double y, double z, double x = 0) { return Vec3(x, y, z).sub(o).multiplyScalar(1 / BIG).add(o); };
  const double zh = k.j("Head")[2] + 0.13 * k.b("head"), top = 0.42;
  // (its midrib, from the ground up and over; its blade hangs on both sides of that, the near one eaten away in bites)
  struct Rib { double y, z; };
  const auto rib = [&](double v) { return Rib{0.012 + top * sin(v * 1.75) / sin(1.5708), zh + 0.075 - 0.1 * v * v}; };
  for (const int g : {1, -1}) sheet(k.sink("leaf"), 34, 8, [&](double u, double v, Vec3& q) {
    const double e = pow(sin(PI * clamp(0.14 + v * 0.86, 0, 1)), 0.75), near = 0.105 * e * (1 - 0.6 * pow(abs(sin(v * 9)), 0.6) * edge(v, 0.16, 0.05)), far = 0.11 * e, d = u * 2 - 1, w = d < 0 ? d * near : d * far;
    const Rib m = rib(lerp(0.2, 1, v));
    q = at(m.y + 0.03 * abs(d) * e, m.z + w, 0.004 * g + 0.018 * d * d * (d > 0 ? 1 : -1) + 0.012 * sin(v * 9 + d * 2));
  }, [&] { return s; }, Vec3(g, 0, 0));
  k.cord("vein", filled(9, [&](int i) { const Rib m = rib(double(i) / 8); return at(m.y, m.z); }), 0.0085 / BIG, s, {.cols = 7});
  for (int i = 0; i < 6; i++) for (const int g : {1, -1}) { const double v = 0.3 + i * 0.11, e = 0.06 * sin(PI * clamp(0.1 + v * 0.8, 0, 1)); const Rib m = rib(v); k.cord("vein", {at(m.y, m.z), at(m.y + 0.024, m.z + g * e, 0.006 * g)}, 0.0044 / BIG, s, {.cols = 5}); }
}

SpeciesDef species() {
  return {
    .id = "centipede",
    .label = "Centipede",
    .about = "It has never counted its legs, and gets them mixed up only if somebody asks. Its round and its soft relations come with it.",
    .group = "small",
    .plan = "crawler",
    .scale = 0.24,
    .sliders = {
      {"legs", {"Legs", 0.7, 3}},
      {"stout", {"Stoutness of the legs", 0.5, 1.7}},
      {"long", {"Length", 0.75, 1.35}},
      {"wide", {"Width", 0.7, 1.35}},
      {"tall", {"Height of the body", 0.75, 1.4}},
      {"head", {"Head", 0.75, 1.5}},
      {"eyes", {"Eyes", 0.6, 1.45}},
      {"feelers", {"Feelers", 0.4, 2}},
      {"fangs", {"Fangs", 0.6, 1.7}},
      {"trail", {"Last pair of legs", 0, 2}},
      {"fur", {"Length of its hair", 0.5, 1.6}},
    },
    .options = {
      {"form", {"Kind", {"centipede", "millipede", "pill", "caterpillar"}}},
      {"growth", {"What grows on it", {"none", "spines", "tufts", "wool", "horn"}}},
      {"shine", {"Its skin", {"glossy", "dull"}}},
    },
    .patterns = {"plain", "edged", "banded", "striped", "spotted"},
    .colors = {{"shell", "#a8552a"}, {"light", "#e9b36a"}, {"dark", "#4a2014"}, {"mark", "#7c3818"}, {"head", "#c0602a"}, {"legs", "#e0964a"}, {"tips", "#6a2c18"}, {"jaws", "#8a3a1c"}, {"eyes", "#5f9a5a"}, {"feeler", "#c8743a"}, {"hair", "#f0d060"}, {"fang", "#2e1810"}},
    .breeds = {
      {"garden", {.label = "Garden centipede", .about = "Lives under the third flowerpot from the left and is always just on its way home.", .pattern = "edged"}},
      {"giant", {.label = "Giant centipede", .about = "As long as a forearm, orange and black, so that nobody can say he was not warned.", .size = 2.2, .body = {{"wide", 1.18}, {"tall", 1.08}, {"stout", 1.5}, {"legs", 1.1}, {"fangs", 1.5}, {"trail", 1.4}, {"head", 1.12}, {"feelers", 1.05}}, .pattern = "banded", .colors = {{"shell", "#e8792a"}, {"light", "#f7b45c"}, {"dark", "#23160f"}, {"mark", "#2a1a14"}, {"head", "#d9421e"}, {"legs", "#f2b23a"}, {"tips", "#a02c18"}, {"jaws", "#3a120c"}, {"eyes", "#e8c83a"}, {"feeler", "#f2b23a"}}}},
      {"bluelegs", {.label = "Blue-legged centipede", .about = "Dark and slender in a suit, and then those stockings.", .size = 1.4, .body = {{"wide", 0.88}, {"tall", 0.94}, {"long", 1.12}, {"stout", 0.95}, {"legs", 1.24}, {"feelers", 1.35}, {"trail", 1.25}, {"head", 0.98}}, .options = {{"growth", "spines"}}, .pattern = "plain", .colors = {{"shell", "#3a3040"}, {"light", "#8d7d98"}, {"dark", "#17121d"}, {"mark", "#54465e"}, {"head", "#6a2f3a"}, {"legs", "#2f8fd8"}, {"tips", "#1c4f9a"}, {"jaws", "#8a2430"}, {"eyes", "#e0a83a"}, {"feeler", "#4aa6e4"}}}},
      {"house", {.label = "House centipede", .about = "Nearly all leg, and faster than one likes to see in a bathroom. It is only looking for the spider.", .size = 0.8, .body = {{"legs", 2.5}, {"stout", 0.74}, {"long", 0.8}, {"wide", 0.94}, {"tall", 1.05}, {"feelers", 1.9}, {"trail", 1.9}, {"eyes", 1.3}, {"head", 1.05}, {"fangs", 0.8}}, .pattern = "striped", .colors = {{"shell", "#d8b878"}, {"light", "#f6e6b8"}, {"dark", "#4c3a5c"}, {"mark", "#6b5578"}, {"head", "#e0c288"}, {"legs", "#e6cf96"}, {"tips", "#6b5578"}, {"jaws", "#a8783c"}, {"eyes", "#4a7fb0"}, {"feeler", "#c9a566"}}}},
      {"millipede", {.label = "Millipede", .about = "Round, polite and never in a hurry. It says a thousand, but it is happy with fewer.", .size = 1.3, .body = {{"feelers", 1}, {"eyes", 1.05}}, .options = {{"form", "millipede"}}, .pattern = "banded", .colors = {{"shell", "#4a2c38"}, {"light", "#c98a70"}, {"dark", "#1e1118"}, {"mark", "#a8423a"}, {"head", "#5c3440"}, {"legs", "#d8604a"}, {"tips", "#8a2f2a"}, {"jaws", "#2e1a20"}, {"eyes", "#c9b04a"}, {"feeler", "#d8604a"}}, .gaits = gaitsOf(waves(-2.6, true))}},
      {"woodlouse", {.label = "Woodlouse", .about = "A small grey knight from under the log. When things go wrong it is a ball, and then they go wrong elsewhere.", .size = 0.7, .body = {{"legs", 1.1}, {"feelers", 1.15}}, .options = {{"form", "pill"}, {"shine", "dull"}}, .pattern = "spotted", .colors = {{"shell", "#7d8794"}, {"light", "#cfd6da"}, {"dark", "#363d48"}, {"mark", "#e2d3a4"}, {"head", "#6a7380"}, {"legs", "#a9b0b6"}, {"tips", "#5a626e"}, {"jaws", "#4a525c"}, {"eyes", "#c98a4a"}, {"feeler", "#8a939e"}}, .clips = ROLL(), .gaits = gaitsOf(waves(1.3), {.roll = {.stride = 26}})}},
      {"pill", {.label = "Pill millipede", .about = "Jade green and polished: a brooch, until it opens and asks for the time.", .size = 0.75, .body = {{"wide", 0.9}, {"tall", 1.28}, {"long", 1.08}, {"legs", 0.9}, {"stout", 0.9}, {"feelers", 0.7}, {"head", 1.12}, {"eyes", 1.12}}, .options = {{"form", "pill"}}, .pattern = "edged", .colors = {{"shell", "#2f8a5a"}, {"light", "#bfe08a"}, {"dark", "#12402f"}, {"mark", "#1f6a48"}, {"head", "#3a9a62"}, {"legs", "#d8b24a"}, {"tips", "#8a6a24"}, {"jaws", "#1f5a3c"}, {"eyes", "#d86a3a"}, {"feeler", "#d8b24a"}}, .clips = ROLL(), .gaits = gaitsOf(waves(-1.8, true), {.roll = {.stride = 36}})}},
      {"caterpillar", {.label = "Caterpillar", .about = "Eats all day, and is going to be somebody.", .size = 0.85, .body = {{"eyes", 1.1}}, .options = {{"form", "caterpillar"}, {"growth", "horn"}, {"shine", "dull"}}, .pattern = "spotted", .colors = {{"shell", "#8cc63f"}, {"light", "#dff09a"}, {"dark", "#3c6a1e"}, {"mark", "#f08a2c"}, {"head", "#c9a03a"}, {"legs", "#c46a2a"}, {"tips", "#6a3014"}, {"jaws", "#5a3a1a"}, {"eyes", "#3a6ab0"}, {"feeler", "#8a4a1c"}, {"hair", "#e85a3a"}}, .clips = INCH(), .gaits = gaitsOf(waves(-1.1, true), {.walk = {.time = 6, .stride = 1.5, .down = 0.7}, .run = {.time = 3.6, .stride = 2, .down = 0.6}, .dart = {.time = 2.4, .stride = 2.2, .down = 0.5}})}},
      {"woolly", {.label = "Woolly bear", .about = "A bottle brush with plans. By how brown its middle is, one can tell the winter, or at least one can say so.", .size = 0.75, .body = {{"eyes", 1.05}, {"long", 0.92}, {"wide", 0.94}, {"fur", 1}}, .options = {{"form", "caterpillar"}, {"growth", "wool"}, {"shine", "dull"}}, .pattern = "banded", .colors = {{"shell", "#5a3420"}, {"light", "#d98a44"}, {"dark", "#1e1614"}, {"mark", "#c4642a"}, {"head", "#2a1e1c"}, {"legs", "#6a3a24"}, {"tips", "#2a1814"}, {"jaws", "#8a5a34"}, {"eyes", "#b8d04a"}, {"feeler", "#d9a05a"}, {"hair", "#1f1a1c"}}, .clips = INCH(), .gaits = gaitsOf(waves(-1.1, true), {.walk = {.time = 5, .stride = 1.6, .down = 0.68}, .run = {.time = 3, .stride = 2.2, .down = 0.58}, .dart = {.time = 2.2, .stride = 2.3, .down = 0.5}})}},
      {"baby", {.label = "Baby", .about = "It has all its legs already, and no idea yet which of them goes first.", .size = 0.42, .body = {{"long", 0.76}, {"wide", 1.02}, {"tall", 1.12}, {"head", 1.42}, {"eyes", 1.3}, {"legs", 0.86}, {"stout", 1.2}, {"feelers", 0.8}, {"fangs", 0.7}, {"trail", 0.7}}, .pattern = "edged", .colors = {{"shell", "#e8b46a"}, {"light", "#fff0c4"}, {"dark", "#a86434"}, {"mark", "#d8924a"}, {"head", "#eab05c"}, {"legs", "#f6d79a"}, {"tips", "#c87f44"}, {"jaws", "#b8683a"}, {"eyes", "#4f86bc"}, {"feeler", "#eebb76"}}, .gaits = gaitsOf(waves(1.6), {.dart = {.time = 1.55, .stride = 3.2, .lift = 0.6}})}},
    },
    .skeleton = skeleton,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"thorn", {"leather", "tips"}}, {"fang", {"plastic", "fang"}}, {"feeler", {"plastic", "feeler"}}, {"horn", {"plastic", "hair"}}, {"leaf", {"felt", "#8cc850"}}, {"vein", {"felt", "#dcec9c"}}},
    .fine = [](double, double, double z, Kit& k) { return z > k.j("Head")[2] - 0.01 ? 1.7 : 1.0; },
    .gaits = gaitsOf(waves(1.6)),
    .clips = tied(CLIPS()),
    .wear = wardrobe(),
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_centipede() {
  bring_animals_clips_crawler();
  animals::registerSpecies(animals::species());
}
}  // namespace fx
