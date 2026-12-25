#include "../../core/builder.h"
#include "../../core/prims.h"
#include "../clips/crawler.h"
#include "../crawlers.h"
#include "../kit.h"
#include "../paint.h"

namespace fx::animals {

namespace {

using namespace crawlers;
using namespace crawler_clips;

/** Four ways to be built: broad and flat with the tail folded under it; soft behind, in a borrowed shell; the same grown up, armoured, with no shell; long, with a tail to swim with. */
enum class Form { crab, hermit, robber, lobster };
/** The measures that bones, flesh and parts have in common, before the legs lift it. */
struct Plan {
  Form form;
  /** The left claw and the right one, and the bigger of them. */
  V2 sizes;
  double most, st, eye;
  /** Half as wide, half as long, how high over its edge. */
  double W, D, H;
};
const Plan& plan(const Traits& t) {
  return t.kept.get<Plan>([&] {
    const auto& b = t.body;
    const Str &built = t.options["form"], &big = t.options["big"];
    const Form form = built == "hermit" ? Form::hermit : built == "robber" ? Form::robber : built == "lobster" ? Form::lobster : Form::crab;
    const double c = b["claws"];
    const V2 sizes = big == "left" ? V2{c * 1.3, c * 0.84} : big == "right" ? V2{c * 0.84, c * 1.3} : big == "huge" ? V2{c * 2.1, c * 0.5} : V2{c * 1.1, c * 1.1};
    return Plan{
      form, sizes, max(sizes[0], sizes[1]), b["stalks"], 0.057 * b["eyes"] * (1 + 0.12 * t.toon),
      form == Form::crab ? 0.325 * b["wide"] : (form == Form::robber ? 0.135 : form == Form::lobster ? 0.108 : 0.092) * b["wide"],
      form == Form::crab ? 0.205 * b["long"] : 0,
      (form == Form::crab ? 0.138 : form == Form::robber ? 0.13 : form == Form::lobster ? 0.1 : 0.085) * b["tall"],
    };
  });
}
CrawlLeg leg(const V3& hip, double way, const YZ& knee, const YZ& ankle, double foot, double k = 1) {
  return {.hip = hip, .way = way, .knee = {knee[0] * k, hip[1] + (knee[1] - hip[1]) * k}, .ankle = {ankle[0] * k, ankle[1] * min(1.0, k)}, .foot = foot * k};
}
CrawlerJoints bones(const Traits& t) {
  const auto& b = t.body;
  const Plan& m = plan(t);
  const Form form = m.form;
  const double st = m.st, eye = m.eye, W = m.W, D = m.D, H = m.H, f = b["feelers"];
  // the wrist high enough for the claw on it
  const double wy = max(0.165, 0.078 * m.most + 0.03);
  if (form == Form::crab) {
    const Str& outline = t.options["outline"];
    const double x = W * 0.7, ex = (outline == "oval" ? 0.24 : outline == "square" ? 0.22 : 0.2) * W + 0.012 + eye * 0.35, ey = 0.232 + H * 0.5, z = D * 0.9, reach = b["arms"];
    const V3 el{x + 0.1 * reach, 0.205, D * 0.55 + 0.1 * reach}, wr{x + 0.085 * reach, wy, D * 0.7 + 0.21 * reach};
    const auto claw = [&](double d, double up) { return V3{wr[0] - 0.5 * d, wy + up, wr[2] + 0.866 * d}; };
    return {
      .body = {0.235, 0}, .head = {0.225, D * 0.6},
      .eye = {ex + 0.012 * st, ey + 0.028 + 0.062 * st, z + 0.016},
      .stalk = {{ex * 0.86, ey - 0.012, z - 0.02}},
      .jaws = {{0.06, 0.19, D * 0.92}, {0.012, 0.13, D * 1.02}},
      .feelers = {{0.03, 0.225, D * 1.02}, {0.06, 0.25, D * 1.02 + 0.05 * f}, {0.12, 0.27, D * 1.02 + 0.1 * f}},
      .arms = CrawlerJoints::Arms{.at = {V3{x, 0.195, D * 0.52}, el, wr, claw(0.1, 0.022), claw(0.225, 0)}, .size = m.sizes},
      .legs = {
        leg({x, 0.19, D * 0.36}, 26, {0.16, 0.325}, {0.31, 0.16}, 0.39),
        leg({x * 1.02, 0.19, D * 0.02}, 5, {0.165, 0.34}, {0.32, 0.165}, 0.405),
        leg({x, 0.19, -D * 0.34}, -16, {0.16, 0.33}, {0.31, 0.155}, 0.39),
        leg({x * 0.92, 0.19, -D * 0.68}, -42, {0.145, 0.305}, {0.28, 0.14}, 0.36),
      },
      .mouth = YZ{0.16, D * 1.02},
    };
  }
  const bool robber = form == Form::robber, lobster = form == Form::lobster;
  const double s = robber ? 1.25 : 1, y = robber ? 0.235 : 0.185, z0 = lobster ? 0.29 : 0.21 * s, reach = b["arms"] * s, side = lobster ? 0.2 : 0.36, l = b["long"];
  const V3 el{W + 0.075 * reach, y + 0.02, z0 * 0.75 + 0.07 * reach}, wr{W + 0.085 * reach, max(wy, y - 0.02), z0 + 0.11 * reach};
  const auto claw = [&](double d, double across, double up = 0) { return V3{wr[0] - side * d - across, wr[1] + up, wr[2] + sqrt(1 - side * side) * d}; };
  const auto legsAt = [&](const List<double>& k) {
    return mapped(k, [&](double e, int i) { return leg({W * 0.8, y - 0.025, z0 * 0.62 - i * 0.062 * s}, V4{32, 8, -18, -44}[i], {0.13 * s, y + 0.105 * s}, {0.25 * s, 0.13 * s}, 0.32 * s, e); });
  };
  return {
    .body = {y + 0.02, 0}, .head = {y + 0.02, z0 * 0.7},
    .abdomen = lobster ? List<YZ>{{y + 0.015, -0.12}, {y + 0.02, -0.12 - 0.13 * l}, {y - 0.005, -0.12 - 0.25 * l}, {y - 0.05, -0.12 - 0.37 * l}}
      : robber ? List<YZ>{{y + 0.03, -0.09}, {y + 0.035, -0.09 - 0.15 * l}, {y - 0.05, -0.09 - 0.27 * l}}
      : List<YZ>{{y + 0.03, -0.02}, {y + 0.12, -0.3}},
    .eye = {0.036 + eye * 0.62, y + 0.045 + H * 0.5 + 0.05 * st, z0 * 0.92 + 0.045},
    .stalk = {{0.028 + eye * 0.3, y + 0.02 + H * 0.45, z0 * 0.9}},
    .jaws = {{0.045, y - 0.005, z0 * 0.9}, {0.014, y - 0.065, z0 + 0.03}},
    .feelers = {{0.03, y + 0.015, z0 + 0.005}, {0.03 + 0.1 * f, y + 0.1 * f, z0 + 0.1 * f}, {0.05 + 0.27 * f, y + 0.2 * f, z0 + 0.02 * f}, {0.08 + 0.4 * f, y + 0.17 * f, z0 - 0.22 * f}},
    .arms = CrawlerJoints::Arms{.at = {V3{W * 0.85, y - 0.005, z0 * 0.68}, el, wr, lobster ? claw(0.1, 0.022, 0.004) : claw(0.09, 0, 0.022), claw(lobster ? 0.25 : 0.215, 0)}, .size = m.sizes},
    .legs = legsAt(form == Form::hermit ? List<double>{1.12, 1.08, 0.82} : robber ? List<double>{1.15, 1.18, 1.05, 0.72} : List<double>{1, 1.06, 1.05, 1}),
    .mouth = YZ{y - 0.045, z0 + 0.03},
  };
}

// ---- its clips ---------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
/** The claw it is proud of, and the other one: 'L' or 'R'. */
struct Two { char big, small; };
Two claw2(const APose& p) { const V2 z = crawlerOf(p.skel).joints.arms->size; return z[1] > z[0] ? Two{'R', 'L'} : Two{'L', 'R'}; }
Str arm(char side) { return Str(1, side) + "A"; }
/** The eyes folded down on their stalks to the sides, `k` of the way. */
void stalks(APose& p, double k, char side = 0) {
  if (!side || side == 'L') p.turn("LeftStalk", 22 * k, 0, -62 * k);
  if (!side || side == 'R') p.turn("RightStalk", 22 * k, 0, 62 * k);
}
/** All of it drawn in under its back, the claws shut before its face like a door; a hermit's house comes down over it. */
void shut(APose& p, const A& a, double k, double much = 0.3) {
  const V3 m = crawlerOf(p.skel).mouth;
  const Two two = claw2(p);
  drawIn(p, k, much);
  if (p.skel.has("Abdomen") && a.options["form"] == "hermit") p.turn("Abdomen", 26 * k), p.up -= 4 * k;
  squat(p, a, k, true);
  bring(p, arm(two.big), k, {0.1, m[1] + 0.02, m[2] + 0.1});
  bring(p, arm(two.small), k, {0.12, m[1] - 0.02, m[2] + 0.05});
  wrist(p, {.out = -34 * k}, two.big);
  wrist(p, {.out = -20 * k}, two.small);
  feel(p, {.up = -10 * k, .out = 40 * k, .curl = -16 * k});
}
/** What is there in one clip only is modelled so many times too small. */
constexpr double SAND = 20, FROTH = 20;
/** Down flat with sand over it: `k` how far down it is, `sand` how much of the heap there is. */
void buried(APose& p, const A& a, double k, double sand) {
  drawIn(p, k, 0.28);
  squat(p, a, k, true);
  const V3 m = crawlerOf(p.skel).mouth;
  bring(p, "A", k, {0.13, m[1] - 0.03, m[2]});
  wrist(p, {.out = -56 * k});
  feel(p, {.up = 6 * k, .out = 8 * k});
  if (sand > 0) show(p, "Sand", SAND * lerp(0.42, 1, sand));
}

OwnClips clips() {
  return {
    {"Call", clipOf("Clack its claws", "voice", 2, false, [](APose& p, double t, double, const A& a) {
      // up, and shut with a crack: one, two, and both together
      const Two two = claw2(p);
      const auto snap = [&](double at) { return hold(t, at - 0.26, at - 0.1, at - 0.05, at); };
      const auto jolt = [&](double at) { return hold(t, at - 0.02, at + 0.01, at + 0.03, at + 0.14); };
      const double k = hold(t, 0, 0.3, 1.55, 1.95), l = max(snap(0.52), snap(1.2), snap(1.5)), r = max(snap(0.82), snap(1.2), snap(1.5));
      p.up += 9 * k;
      p.y += 0.12 * k - 0.08 * (jolt(0.52) + jolt(0.82) + jolt(1.2) + jolt(1.5));
      lift(p, a.L, "A", k, {.out = 0.2, .up = 0.75, .ahead = 0.1});
      lift(p, a.L, arm(two.big), k * 0.6 * max(l, jolt(0.52)), {.out = 0.25, .up = 1, .ahead = 0.15});
      claws(p, 4 + 44 * l, two.big);
      claws(p, 4 + 44 * r, two.small);
      gaze(p, {.up = 4 * k, .left = 6 * hold(t, 0.3, 0.4, 0.56, 0.64) * (two.big == 'L' ? 1 : -1)}, 0.8);
      feel(p, {.up = 10 * k, .wave = 4 * k, .at = t * 3});
      p.blink(0.5 * max(jolt(0.52), jolt(1.2), jolt(1.5)));
    }, {.marks = {{"call", 0.52}}})},
    {"Wave", clipOf("Wave the big one", "tricks", 2.4, true, [](APose& p, double t, double u, const A& a) {
      // out to the side, up as high as it will go with all of the body after it, and back in with a jerk
      const Two two = claw2(p);
      const int g = two.big == 'L' ? 1 : -1;
      const double out = keys(u, {{0.05, 0}, {0.34, 1}, {0.62, 0.92}, {0.86, 0}, {1, 0}}), up = keys(u, {{0.1, 0}, {0.42, 1}, {0.66, 0.85}, {0.84, 0}, {1, 0}}), high = hold(u, 0.2, 0.44, 0.6, 0.82);
      point(p, arm(two.big), 1, {.way = lerp(52, 14, out), .up = lerp(-6, 62, up), .far = lerp(0.62, 0.96, max(out, up))});
      wrist(p, {.up = 12 * up, .out = 16 * out}, two.big);
      claws(p, 4 + 26 * high, two.big);
      lift(p, a.L, arm(two.small), 1, {.out = -0.1, .up = 0.25 * high});
      claws(p, 4 + 14 * max(0.0, wave(u * 6)) * (1 - high), two.small);
      p.y += 0.3 * high - 0.05;
      p.roll += 7 * g * high;
      p.up += 5 * high;
      p.x -= 0.12 * g * high;
      gaze(p, {.up = 6 * high, .left = 8 * g * high}, 0.9);
      fidget(p, u, 2, 0.6);
      p.blink(blinks(t, 0.2, 2.1));
    })},
    {"SideStep", clipOf("Dance sideways", "tricks", 2.4, true, [](APose& p, double t, double u) {
      // three steps to its left and three back, its claws in the air and snapping on the beat
      const Two two = claw2(p);
      const int way = wave(u) >= 0 ? 1 : -1;
      const double x = 0.9 * wave(u - 0.25), beat = u * 8, up = abs(wave(beat / 2)), v = abs(wave(u));
      p.x += x;
      p.y += 0.16 * up - 0.02;
      p.roll -= 6 * wave(u);
      p.left += 6 * wave(u + 0.1);
      for (const Str& l : crawlerOf(p.skel).walk) {
        // (each foot stays where it is while the body goes over it, and catches up in the air)
        const int s = l[0] == 'L' ? 1 : -1, n = l[1] - '0';
        const double half = ((n + (s > 0 ? 0 : 1)) % 2) / 2.0, q = u * 4 + half, f = q - floor(q);
        const auto at = [&](double w) { return 0.9 * wave(w / 4 - ((n + (s > 0 ? 0 : 1)) % 2) / 8.0 - 0.25); };
        const double from = at(floor(q) + 0.35), to = at(floor(q) + 1.35);
        p.shift(l, {.out = s * lerp(from, to, ramp(f, 0.55, 1)), .up = 0.45 * hold(f, 0.55, 0.75, 0.8, 1)});
      }
      for (const char s : {two.big, two.small}) {
        const double d = s == two.big ? 0 : 0.5;
        point(p, arm(s), 1, {.way = 38, .up = 40 + 12 * wave(u * 4 + d), .far = 0.86});
        claws(p, 6 + 30 * max(0.0, wave(u * 4 + d)), s);
      }
      feel(p, {.up = 10, .wave = 8, .at = u * 4});
      tail(p, {.left = 10 * wave(u)});
      gaze(p, {.left = 14 * way * v}, 1);
      p.blink(blinks(t, 1.15, 2.2));
    }, {.tempo = false})},
    {"Hide", clipOf("Shut itself up", "feel", 1.1, false, [](APose& p, double t, double, const A& a) {
      const double k = keys(t, {{0, 0}, {0.16, -0.08}, {0.55, 1.04}, {0.7, 0.98}, {0.85, 1}});
      shut(p, a, max(0.0, k));
      p.y += 0.3 * max(0.0, -k);
      stalks(p, ramp(t, 0.12, 0.42));
      p.blink(ramp(t, 0.15, 0.4));
    }, {.into = "Hidden"})},
    {"Hidden", clipOf("Stay shut up", "feel", 5, true, [](APose& p, double t, double u, const A& a) {
      // one eye comes up to see whether it has gone
      const double look = hold(t, 2.4, 2.8, 3.7, 3.85);
      const char small = claw2(p).small;
      shut(p, a, 1);
      p.y += 0.02 * wave(u * 2);
      stalks(p, 1, small);
      stalks(p, 1 - look, small == 'L' ? 'R' : 'L');
      gaze(p, {.left = 10 * hold(t, 2.9, 3, 3.2, 3.3) - 10 * hold(t, 3.3, 3.4, 3.6, 3.7)}, 1);
      p.blink(1 - 0.9 * look);
    })},
    {"Dig", clipOf("Dig itself in", "tricks", 3.4, false, [](APose& p, double t, double, const A& a) {
      // down, and shuffled from side to side till the sand is over it; then the eyes come up
      const double k = ramp(t, 0, 0.7), w = hold(t, 0.4, 0.7, 2.2, 2.6), s = wave(t * 2.6);
      buried(p, a, k, clamp((t - 0.45) / 1.9, 0, 1));
      p.left += 11 * w * s;
      p.x += 0.12 * w * wave(t * 2.6 + 0.25);
      p.roll += 5 * w * wave(t * 2.6 + 0.1);
      for (const Str& l : crawlerOf(p.skel).walk) p.shift(l, {.out = 0.22 * w * max(0.0, wave(t * 2.6 + (l[0] == 'L' ? 0 : 0.5))), .up = 0.12 * w * max(0.0, wave(t * 5.2 + (l[1] - '0') * 0.3))});
      stalks(p, 0.9 * hold(t, 0.7, 1, 2.6, 2.85));
      p.blink(max(hold(t, 0.7, 0.95, 2.6, 2.9), blinks(t, 3.15)));
    }, {.tempo = false, .into = "Buried"})},
    {"Buried", clipOf("Lie buried", "tricks", 5, true, [](APose& p, double t, double u, const A& a) {
      buried(p, a, 1, 1);
      gaze(p, {.left = 14 * hold(t, 0.8, 0.9, 1.9, 2) - 14 * hold(t, 2.6, 2.7, 3.8, 3.9)}, 1);
      stalks(p, 0.8 * hold(t, 4.2, 4.28, 4.4, 4.7), 'L');
      p.turn("RightStalk", 0, 0, 7 * hold(t, 0.8, 0.9, 1.9, 2)).turn("LeftStalk", 0, 0, -7 * hold(t, 2.6, 2.7, 3.8, 3.9));
      p.y += 0.02 * wave(u * 2);
      p.blink(blinks(t, 0.83, 2.63, 4.3));
    }, {.tempo = false})},
    {"Bubbles", clipOf("Blow bubbles", "eat", 3, true, [](APose& p, double t, double u, const A& a) {
      p.up += 8;
      breathe(p, u * 3, 1.2);
      jaws(p, 0.3 + 0.2 * wave(u * 3));
      for (int i = 0; i < 3; i++) {
        const Str id = "Bubble" + std::to_string(i + 1);
        const double v = mod(u + i / 3.0, 1);
        show(p, id, max(0.5, FROTH * ramp(v, 0.02, 0.72) * (v < 0.94 ? 1 : 0)));
        p.turn(id, 0, 0, 12 * wave(u + i * 0.3));
      }
      lift(p, a.L, "A", 1, {.out = 0.3, .up = -0.1});
      gaze(p, {.up = 8 + 4 * wave(u * 3), .left = 8 * wave(u)}, 1);
      feel(p, {.up = 6, .wave = 4, .at = u * 2});
      p.blink(blinks(t, 0.95, 1.95, 2.8));
    }, {.tempo = false})},
    {"Dart", clipOf("Shoot away backward", "move", 1.5, false, [](APose& p, double t, double, const A& a) {
      // a clap of the tail (or a spring of all its legs), and it is a yard off (the game moves it, between the marks)
      const double c = hold(t, 0, 0.18, 0.22, 0.36), clap = hold(t, 0.22, 0.34, 0.52, 0.8) + 0.6 * hold(t, 0.78, 0.9, 0.98, 1.2), v = clamp((t - 0.24) / 0.8, 0, 1), air = hold(t, 0.24, 0.36, 0.86, 1.04), z = -0.7 * hold(t, 0.22, 0.6, 0.9, 1.4);
      p.z += z;
      p.y += -0.25 * c + 1.7 * v * (1 - v) - 0.15 * hold(t, 1.0, 1.12, 1.16, 1.4);
      p.up += 8 * c - 9 * air;
      if (a.options["form"] == "hermit") tail(p, {.up = 8 * c - 10 * clap});
      else tail(p, {.up = 10 * c - 14 * clap, .curl = -84 * clap});
      for (const Str& l : crawlerOf(p.skel).walk) point(p, l, air, {.way = 56.0 - 8 * (l[1] - '0'), .up = -20, .far = 0.86});
      for (const char s : {'L', 'R'}) point(p, arm(s), air, {.way = 80, .up = 2, .far = 0.98});
      feel(p, {.up = -6 * air, .out = -22 * air, .curl = -8 * air});
      p.blink(0.8 * hold(t, 0.2, 0.3, 0.4, 0.6));
    }, {.tempo = false, .marks = {{"leap", 0.26}, {"land", 1.02}}})},
  };
}
/** What is there in one clip only: a heap of sand, and three bubbles before its mouth. */
void props(Kit& k) {
  const CrawlerInfo& info = crawlerOf(k.skel);
  const CrawlerJoints& J = info.joints;
  const Vec3 c(k.j("Body"));
  const int head = k.skel.index["Head"];
  double low = INF, top = -INF, reach = -INF;
  for (const auto& q : info.probes) { low = min(low, q.at.y); if (q.bone <= head) top = max(top, q.at.y); }
  for (const CrawlLeg& l : J.legs) reach = max(reach, l.hip[0] + cos((l.way * PI) / 180) * l.foot);
  const double h = c.y - low, high = min(0.24, (top - low) * 0.93), R = reach * 0.86;
  const Skin s = k.on("Sand");
  const List<YZ>& hind = J.abdomen;
  const double front = info.mouth[2] + 0.12, back = hind.size() > 3 ? hind[2][1] : hind.size() > 2 ? hind[1][1] - 0.1 : -R, rz = max(R * 0.92, (front - back) / 2), cz = (front + back) / 2;
  // (deeper than the ground, so that it stands in it while it grows)
  const List<V2> prof{{1.12, -0.5}, {1.06, 0}, {0.98, 0.2}, {0.84, 0.52}, {0.64, 0.82}, {0.4, 0.97}, {0.18, 1.0}, {0.0005, 1.02}};
  sheet(k.sink("sand"), 9, k.n(28), [&](double u, double v, Vec3& out) {
    const double q = v * (prof.size() - 1);
    const int i = min(int(prof.size()) - 2, toInt(floor(q)));
    const double r = lerp(prof[i][0], prof[i + 1][0], q - i) * R, y = lerp(prof[i][1], prof[i + 1][1], q - i), a = u * TAU, x = cos(a) * r, z = sin(a) * r, b = 1 + 0.12 * (noise(x, y, z, 0.13, 3) - 0.5) * (r > 0.02 ? 1 : 0);
    out.set(c.x + (x * b) / SAND, c.y + ((y < 0 ? y * 0.3 : y * high * (0.9 + 0.35 * noise(x, 0, z, 0.1, 8))) - h) / SAND, c.z + ((z * b * rz) / R + cz) / SAND);
  }, [&] { return s; }, [&](const Vec3& p) { return p.clone().sub(c).add(Vec3(0, h / SAND, 0)); });
  const Vec3 m(k.j("Bubble1"));
  struct Bubble { const char* bone; double x, y, r; };
  for (const Bubble& b : {Bubble{"Bubble1", 0.075, 0.1, 0.046}, Bubble{"Bubble2", -0.08, 0.07, 0.054}, Bubble{"Bubble3", 0.0, 0.17, 0.038}}) {
    const double r = b.r;
    const Vec3 at = m.clone().add(Vec3(b.x, b.y, 0.185).multiplyScalar(1 / FROTH));
    ball(k.sink("bubble"), Mat4().makeScale(r / FROTH, r / FROTH, r / FROTH).setPosition(at), k.on(b.bone), {.rows = 9, .cols = 12});
    k.bead("glint", at.clone().add(Vec3(-0.4 * r, 0.5 * r, 0.72 * r).multiplyScalar(1 / FROTH)), (r * 0.16) / FROTH, k.on(b.bone), {.rows = 4, .cols = 6});
  }
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
/** What a hermit's house has on it for other things: a loop round it to tie them to. */
struct Loop { List<Vec3> pts; };
/** Points of the house, for the ground to know how low it lies. */
struct Housed { List<Vec3> pts; };
/** Two ropes round it before and behind what lies on its back (round the house of a hermit), `deep` apart. */
void ropes(Kit& k, std::string_view channel, double deep, double r) {
  const Anchor a = k.need("saddle");
  if (const Loop* loop = k.kept.find<Loop>()) { k.cord(channel, loop->pts, r, k.on("Abdomen"), {.closed = true, .cols = 6, .caps = false}); return; }
  const double y = k.j("Body")[1];
  for (const int g : {1, -1}) k.strap(channel, {0, y, a.at.z + g * deep}, {0, 0, 1}, {.wide = r * 2, .thick = r * 1.7, .off = r * 0.2, .round = true, .skin = k.trunkAt});
}
Mat4 basis(const Vec3& x, const Vec3& y, const Vec3& z, const Vec3& at) { return Mat4().makeBasis(x, y, z).setPosition(at); }

void pirateHat(Kit& k) {
  const Anchor a = k.need("hat");
  const double r = min(a.r * 0.66, 0.125);
  const Skin s = k.on(a.bone);
  const Mat4 m = k.stand("hat", {.up = -r * 0.12, .tilt = -4});
  const auto P = [&](double x, double y, double z) { return Vec3(x * r, y * r, z * r).applyMatrix4(m); };
  const auto dir = [&](double x, double y, double z) { return Vec3(x, y, z).transformDirection(m); };
  ball(k.sink("felt"), m.clone().multiply(Mat4().makeScale(r * 0.98, r * 1.02, r * 0.8)), s, {.rows = 9, .cols = 16});
  // the brim, turned up before and behind and coming to a point on both sides
  const auto edgeAt = [&](double u, int g, double v, double o = 0) {
    const double c = sqrt(max(0.0, 1 - u * u)), top = 0.34 + 1.12 * pow(c, 0.8) + 0.16 * exp(-pow(u / 0.2, 2)) * (g > 0 ? 1 : 0.4);
    return P(u * lerp(1.32, 1.72, v), lerp(0.02, top, v) - 0.1 * u * u, g * (0.84 * pow(c, 0.7) + 0.05 + 0.16 * v * c + o));
  };
  for (const int g : {1, -1}) {
    for (const int o : {1, -1}) sheet(k.sink("felt"), 6, 20, [&](double u, double v, Vec3& out) { out = edgeAt(u * 2 - 1, g, v, 0.035 * o); }, [&] { return s; }, dir(0, 0, g * o));
    k.cord("braid", filled(17, [&](int i) { return edgeAt((i / 8.0 - 1) * 0.995, g, 1); }), r * 0.07, s, {.cols = 6});
  }
  k.cord("braid", filled(13, [&](int i) { return edgeAt((i / 6.0 - 1) * 0.86, 1, 0.8, 0.05); }), Girth(r * 0.02, r * 0.035), s, {.cols = 5});
  const Vec3 c = edgeAt(0, 1, 0.5, 0.06), x = dir(1, 0, 0), y = dir(0, 1, -0.1), z = dir(0, 0.1, 1);
  const auto at = [&](double u, double v, double w = 0) { return c.clone().addScaledVector(x, u * r).addScaledVector(y, v * r).addScaledVector(z, w * r); };
  const auto lump = [&](std::string_view channel, const Vec3& p, const V3& w, int rows, int cols) { ball(k.sink(channel), basis(x, y, z, p).multiply(Mat4().makeScale(r * w[0], r * w[1], r * w[2])), s, {.rows = rows, .cols = cols}); };
  lump("bone", at(0, 0.08), {0.23, 0.21, 0.1}, 7, 12);
  lump("bone", at(0, -0.12), {0.13, 0.1, 0.09}, 6, 10);
  for (const int g : {1, -1}) {
    lump("black", at(0.09 * g, 0.05, 0.075), {0.065, 0.075, 0.04}, 5, 8);
    k.cord("bone", {at(-0.4 * g, -0.27), at(0, -0.03, -0.03), at(0.4 * g, 0.2)}, r * 0.045, s, {.cols = 6});
    for (const int e : {-1, 1}) for (const double h : {0.05, -0.05}) k.bead("bone", at(0.41 * g * e, (e < 0 ? -0.27 : 0.2) + h), r * 0.062, s, {.rows = 5, .cols = 7});
  }
}

void bucket(Kit& k) {
  const Anchor a = k.need("hat");
  const double r = min(a.r * 0.6, 0.115);
  const Skin s = k.on(a.bone);
  const Mat4 m = k.stand("hat", {.up = -r * 0.1, .tilt = -9}).multiply(Mat4().makeRotationZ(0.14));
  const auto P = [&](double x, double y, double z) { return Vec3(x * r, y * r, z * r).applyMatrix4(m); };
  const auto side = [](double y) { return lerp(1.08, 0.78, y / 1.6); };
  const auto on = [&](double q, double y, double o = 0) { return P(sin(q) * (side(y) + o), y, cos(q) * (side(y) + o)); };
  lathe(k.sink("pail"), {{r * 1.0, r * 0.05}, {r * 1.08, 0}, {r * 0.95, r * 0.7}, {r * 0.93, r * 0.72}, {r * 0.78, r * 1.56}, {r * 0.72, r * 1.62}, {r * 0.68, r * 1.56}, {0.0005, r * 1.54}}, m, s, {.cols = 24});
  for (const V2& e : {V2{0.02, 0.055}, V2{1.58, 0.045}}) k.cord("rim", filled(20, [&](int i) { return on((i / 20.0) * TAU, e[0], 0.02); }), r * e[1], s, {.closed = true, .cols = 6, .caps = false});
  // its handle, hanging down behind, on two ears
  for (const int g : {1, -1}) ball(k.sink("rim"), Mat4().makeScale(r * 0.05, r * 0.11, r * 0.11).setPosition(on((g * PI) / 2, 0.24, 0.03)), s, {.rows = 6, .cols = 8});
  k.cord("rim", filled(11, [&](int i) { const double q = (lerp(-1, 1, i / 10.0) * PI) / 2; return P(sin(q) * 1.12, 0.24 + 0.42 * cos(q), -1.2 * cos(q)); }), r * 0.035, s, {.cols = 6});
  const List<V2> pts = filled(10, [](int i) { const double q = (i / 10.0) * TAU, w = i % 2 ? 0.13 : 0.3; return V2{sin(q) * w, cos(q) * w}; });
  for (int i = 0; i < 10; i++) {
    const V2 &e = pts[i], &f = pts[(i + 1) % 10];
    k.cord("star", {on(e[0] / 0.95, 0.86 + e[1], 0.03), on((e[0] + f[0]) / 1.9, 0.86 + (e[1] + f[1]) / 2, 0.035), on(f[0] / 0.95, 0.86 + f[1], 0.03)}, r * 0.035, s, {.cols = 5});
  }
  ball(k.sink("star"), basis(Vec3(1, 0, 0).transformDirection(m), Vec3(0, 1, 0.17).transformDirection(m), Vec3(0, -0.17, 1).transformDirection(m), on(0, 0.86, 0)).multiply(Mat4().makeScale(r * 0.17, r * 0.17, r * 0.05)), s, {.rows = 6, .cols = 10});
}

void eyepatch(Kit& k) {
  const double eye = plan(k.traits).eye, r = eye * 1.1;
  const Vec3 e(crawlerOf(k.skel).joints.eye), d = Vec3(0.2, 0.02, 1).normalize(), x = Vec3(0, 1, 0).cross(d).normalize(), y = Vec3().crossVectors(d, x);
  const Skin s = k.on("LeftStalk");
  // a shield that follows the ball, with a rim; its cord goes round behind
  const auto at = [&](double u, double v, double o = 1) {
    const double q = u * TAU, w = v * 0.86 * (1 - 0.1 * sin(q) + 0.06 * sin(3 * q));
    return e.clone().addScaledVector(x, cos(q) * sin(w) * r * o).addScaledVector(y, sin(q) * sin(w) * r * o).addScaledVector(d, cos(w) * r * o);
  };
  sheet(k.sink("patch"), 6, 20, [&](double u, double v, Vec3& out) { out = at(u, v, 1.045); }, [&] { return s; }, d, true);
  k.cord("patch", filled(18, [&](int i) { return at(i / 18.0, 1, 1.03); }), eye * 0.075, s, {.closed = true, .cols = 6, .caps = false});
  const Vec3 t = x.clone().addScaledVector(y, 0.42).normalize();
  k.cord("cord", filled(15, [&](int i) { const double q = lerp(0.72, TAU - 0.72, i / 14.0); return e.clone().addScaledVector(d, cos(q) * r * 1.06).addScaledVector(t, sin(q) * r * 1.06); }), Girth(eye * 0.045, eye * 0.1), s, {.cols = 6});
}

void bottle(Kit& k) {
  const Anchor a = k.need("saddle");
  const double r = min(0.062, a.r * 0.36), long_ = r * 4.6;
  const Skin s = k.on(a.bone);
  const Vec3 up = a.up, x = Vec3(1, 0, -0.16).normalize(), ax = x.clone().addScaledVector(up, -x.dot(up)).normalize(), c = a.at.clone().addScaledVector(up, r * 0.86), z = Vec3().crossVectors(ax, up).normalize();
  const Mat4 m = basis(z, ax, up, c.clone().addScaledVector(ax, -long_ * 0.5));
  const auto L = [&](double f, double h = 0, double w = 0) { return c.clone().addScaledVector(ax, (f - 0.5) * long_).addScaledVector(up, h * r).addScaledVector(z, w * r); };
  lathe(k.sink("glass"), {{0.0005, r * 0.3}, {r * 0.6, r * 0.1}, {r * 0.92, r * 0.12}, {r, r * 0.4}, {r, long_ * 0.58}, {r * 0.82, long_ * 0.68}, {r * 0.42, long_ * 0.77}, {r * 0.36, long_ * 0.94}, {r * 0.46, long_ * 0.95}, {r * 0.46, long_ * 1.0}, {r * 0.3, long_ * 1.0}}, m, s, {.cols = 20});
  lathe(k.sink("cork"), {{0.0005, long_ * 0.93}, {r * 0.3, long_ * 0.93}, {r * 0.34, long_ * 1.06}, {r * 0.28, long_ * 1.09}, {0.0005, long_ * 1.09}}, m, s, {.cols = 12});
  k.cord("paper", {L(0.12, -0.35), L(0.35, -0.32), L(0.58, -0.28)}, r * 0.42, s, {.cols = 12});
  k.cord("tie", filled(12, [&](int i) { return L(0.35, -0.32 + 0.45 * sin((i / 12.0) * TAU), 0.45 * cos((i / 12.0) * TAU)); }), r * 0.07, s, {.closed = true, .cols = 5, .caps = false});
  const double t = r * 0.13, deep = r * 1.35;
  ropes(k, "rope", deep, t);
  for (const double f : {0.2, 0.52}) k.cord("rope", filled(9, [&](int i) { const double q = lerp(-2.15, 2.15, i / 8.0); return L(f, cos(q) * 1.12 + (abs(q) > 1.6 ? -0.1 : 0), sin(q) * 1.12 * (abs(q) > 1.6 ? 1.25 : 1)); }), t, s, {.cols = 6});
  const Vec3 knot = L(0.52, 1.18);
  k.bead("rope", knot, t * 1.9, s, {.rows = 5, .cols = 8});
  for (const int g : {1, -1}) k.cord("rope", {knot, L(0.52 + 0.05 * g, 1.5, 0.2), L(0.52 + 0.11 * g, 1.28, 0.5)}, t * 0.75, s, {.cols = 5});
}

void pearl(Kit& k) {
  const Anchor a = k.need("saddle");
  const double r = min(0.115, a.r * 0.62);
  const Skin s = k.on(a.bone);
  const Vec3 z = a.ahead.clone().addScaledVector(a.up, -a.ahead.dot(a.up)).normalize(), x = Vec3().crossVectors(a.up, z).normalize(), hinge = a.at.clone().addScaledVector(z, -r * 0.8).addScaledVector(a.up, r * 0.12);
  // both halves: a fan of ribs from the hinge, dished; the upper one stands open behind
  for (const bool lid : {false, true}) {
    const double q = lid ? 1.32 : 0.1;
    const Vec3 f = z.clone().multiplyScalar(cos(q)).addScaledVector(a.up, sin(q)), n = Vec3().crossVectors(f, x).normalize().multiplyScalar(lid ? 1 : -1);
    const auto at = [&](double u, double v, double o) {
      const double w = (u - 0.5) * 2.5, d = r * 1.75 * v * (0.86 + 0.14 * cos(w)) * (1 + 0.035 * cos(w * 9.2) * v), h = sin(PI * min(1.0, v * 0.92 + 0.02)) * r * 0.36 * cos(w * 0.62) + r * 0.02 * cos(w * 9.2) * v;
      return hinge.clone().addScaledVector(f, cos(w) * d).addScaledVector(x, sin(w) * d * 0.86).addScaledVector(n, lid ? h + o : -h * 0.7 - o);
    };
    const auto same = [&] { return s; };
    sheet(k.sink("shell"), 10, 30, [&](double u, double v, Vec3& out) { out = at(u, v, r * 0.045); }, same, n.clone().multiplyScalar(lid ? 1 : -1));
    sheet(k.sink("inside"), 10, 30, [&](double u, double v, Vec3& out) { out = at(u, v, 0); }, same, n.clone().multiplyScalar(lid ? -1 : 1));
    k.cord("shell", filled(25, [&](int i) { return at(i / 24.0, 1, r * 0.02); }), r * 0.04, s, {.cols = 5});
  }
  const Vec3 c = hinge.clone().addScaledVector(z, r * 0.92).addScaledVector(a.up, r * 0.42);
  k.bead("pearl", c, r * 0.45, s, {.rows = 14, .cols = 20});
  k.bead("shine", c.clone().addScaledVector(Vec3(0.3, 0.75, 0.55).normalize(), r * 0.43), {r * 0.09, r * 0.06, r * 0.07}, s, {.rows = 5, .cols = 8});
  ropes(k, "rope", r * 0.5, r * 0.07);
}

void gloves(Kit& k) {
  const CrawlerInfo& info = crawlerOf(k.skel);
  k.sides([&](int s, const Str& side) {
    const CrawlerInfo::Claw& claw = *info.claws[s > 0 ? 0 : 1];
    const double r = claw.r, len = claw.tip.length();
    const Vec3 over(info.ways.clawOver[0] * s, info.ways.clawOver[1], info.ways.clawOver[2]);
    const Vec3 &c = k.skel.where(side + "Claw"), &h = k.skel.where(side + "Finger");
    const Vec3 z = claw.tip.clone().normalize(), x = Vec3().crossVectors(z, over).normalize();
    Vec3 y = Vec3().crossVectors(x, z).normalize().negate();
    if (y.dot(over) < 0) y.negate();
    const auto at = [&](double a, double b, double d = 0) { return c.clone().addScaledVector(z, a * len).addScaledVector(y, b * r).addScaledVector(x, d * r); };
    const Skin palm = k.on(side + "Claw"), finger = k.on(side + "Finger");
    const double fat = 1.06 + 0.35 * clamp(1.2 - r / 0.07, 0, 1);
    // the mitt over the palm and the finger that is one with it; the thumb of it is on the other finger
    ball(k.sink("glove"), basis(x, y, z, at(0.62, -0.2)).multiply(Mat4().makeScale(r * 0.98 * fat, r * 0.98 * fat, len * 0.52)), palm, {.rows = 14, .cols = 20, .warp = [](Vec3& p) { const double v = p.z; p.x *= 1 + 0.12 * v; p.y *= 1 + 0.1 * v; }});
    const double turn = info.ways.clawOpen * (PI / 180);
    const Vec3 t0 = h.clone().addScaledVector(y, r * 0.12), way = z.clone().multiplyScalar(cos(turn)).addScaledVector(y, sin(turn));
    ball(k.sink("glove"), basis(x, Vec3().crossVectors(way, x).normalize(), way, t0.clone().addScaledVector(way, len * 0.26)).multiply(Mat4().makeScale(r * 0.52 * fat, r * 0.5 * fat, len * 0.38)), finger, {.rows = 10, .cols = 14});
    k.cord("glove", filled(16, [&](int i) { const double q = (i / 16.0) * TAU; return at(0.62 + 0.525 * cos(q), -0.2).addScaledVector(y, sin(q) * r * 1.0 * fat * (1 + 0.1 * cos(q))); }), r * 0.03, palm, {.closed = true, .cols = 5, .caps = false});
    // its cuff, padded, and the laces on it
    const double R = r * 0.66 * fat;
    lathe(k.sink("cuff"), {{R * 0.7, -len * 0.14}, {R * 0.98, -len * 0.13}, {R * 1.08, -len * 0.04}, {R * 1.1, len * 0.12}, {R * 1.04, len * 0.2}, {R * 0.8, len * 0.22}}, basis(x, z, y, at(0, 0)), palm, {.cols = 18});
    for (int i = 0; i < 3; i++) for (const int g : {1, -1}) k.cord("lace", mapped(List<int>{-1, 0, 1}, [&](int e) { return at(-0.08 + 0.09 * i + 0.035 * e * g, 0).addScaledVector(y, R * 1.12 * cos(e * 0.34)).addScaledVector(x, R * 1.12 * sin(e * 0.34)); }), r * 0.045, palm, {.cols = 5});
    for (const int g : {1, -1}) k.cord("lace", {at(-0.1, (R * 1.12) / r), at(-0.16, (R * 1.3) / r, 0.3 * g), at(-0.24, (R * 1.02) / r, 0.55 * g), at(-0.14, (R * 1.12) / r, 0.42 * g), at(-0.1, (R * 1.12) / r)}, r * 0.035, palm, {.cols = 5});
  });
}

void flag(Kit& k) {
  const Anchor a = k.need("pole");
  const Skin s = k.on(a.bone);
  constexpr double h = 0.3;
  const Vec3 up = a.up, z = Vec3(0, 0, -1).addScaledVector(up, up.z).normalize();
  const auto P = [&](double y, double b, double x = 0) { return a.at.clone().addScaledVector(up, y * h).addScaledVector(z, b * h).add(Vec3(x * h, 0, 0)); };
  k.cord("pole", {P(-0.06, 0), P(0.5, 0), P(1.02, 0)}, h * 0.022, s, {.cols = 7});
  k.bead("pole", P(1.03, 0), h * 0.036, s, {.rows = 6, .cols = 8});
  // stuck in a pat of sand
  lathe(k.sink("blob"), {{h * 0.2, -h * 0.05}, {h * 0.17, h * 0.03}, {h * 0.1, h * 0.085}, {0.0005, h * 0.1}}, basis(Vec3().crossVectors(up, z).normalize(), up, z, a.at), s, {.cols = 14});
  // a pennant with a wave in it, a disc on it, hemmed
  const auto at = [&](double u, double v, double o = 0) { return P(lerp(0.96, 0.52, 0.5 + (v - 0.5) * (1 - u)) - 0.02 * u, 0.02 + u * 0.68, 0.045 * sin(u * 5.6) * min(1.0, u * 3) + o); };
  for (const int g : {1, -1}) sheet(k.sink("flag"), 8, 14, [&](double u, double v, Vec3& out) { out = at(u, v, 0.006 * g); }, [&] { return s; }, Vec3(g, 0, 0));
  k.cord("flag", filled(16, [&](int i) { return i < 8 ? at(i / 7.0, 0) : at(1 - (i - 8) / 7.0, 1); }), h * 0.011, s, {.cols = 5});
  for (const int g : {1, -1}) k.cord("mark", filled(10, [&](int i) { const double q = (i / 10.0) * TAU; return at(0.24 + 0.085 * cos(q), 0.5 + 0.17 * sin(q), 0.01 * g); }), Girth(h * 0.006, h * 0.028), s, {.closed = true, .cols = 5, .caps = false, .up = Vec3(1, 0, 0)});
}

List<WearDef> wardrobe() {
  return {
    {.id = "crab-pirate-hat", .label = "Pirate hat", .about = "A captain's hat with gold braid and a skull, for whoever rules this pool.", .slot = "head",
     .channels = {{"felt", {"felt", "#2a2730"}}, {"braid", {"braid", "#e0b648"}}, {"bone", {"plastic", "#f3ecd8"}}, {"black", {"plastic", "#1b181e"}}}, .build = pirateHat},
    {.id = "crab-bucket", .label = "Bucket", .about = "A child's tin pail, upside down. Found on the beach on a Sunday evening.", .slot = "head",
     .channels = {{"pail", {"metal", "#d8402f"}}, {"rim", {"metal", "#c9cdd0"}}, {"star", {"plastic", "#f3d24a"}}}, .build = bucket},
    {.id = "crab-eyepatch", .label = "Eyepatch", .about = "For one eye. The other one sees twice as well with it, it says.", .slot = "face",
     .channels = {{"patch", {"leather", "#26222a"}}, {"cord", {"leather", "#4a3527"}}}, .build = eyepatch},
    {.id = "crab-bottle", .label = "Message in a bottle", .about = "Corked, with a letter in it, tied on with a bit of rope. It has been on the way for years.", .slot = "back",
     .channels = {{"glass", {"glass", "#8fc9a8", 0.42}}, {"cork", {"leather", "#b98a58"}}, {"paper", {"cloth", "#f0e2bd"}}, {"tie", {"cloth", "#b8322f"}}, {"rope", {"braid", "#c2a06a"}}}, .build = bottle},
    {.id = "crab-pearl", .label = "Pearl in its shell", .about = "The biggest pearl in the bay, carried about in half an oyster. Nobody is to touch it.", .slot = "back",
     .channels = {{"shell", {"plastic", "#c98f86"}}, {"inside", {"plastic", "#f4e3dc"}}, {"pearl", {"plastic", "#fbf4ea"}}, {"shine", {"glow", "#ffffff"}}, {"rope", {"braid", "#7f9a5a"}}}, .build = pearl},
    {.id = "crab-gloves", .label = "Boxing gloves", .about = "Laced up, for a crab that wants to fight fair.", .slot = "feet",
     .channels = {{"glove", {"leather", "#c9302c"}}, {"cuff", {"cloth", "#f0e9d8"}}, {"lace", {"cloth", "#f6f2e6"}}}, .build = gloves},
    {.id = "crab-flag", .label = "Flag from a sandcastle", .about = "The castle is gone. The flag was saved.", .slot = "tail",
     .channels = {{"pole", {"leather", "#c79a62"}}, {"flag", {"cloth", "#e8b93a"}}, {"mark", {"cloth", "#c9402f"}}, {"blob", {"felt", "#dcc08c"}}}, .build = flag},
  };
}

// ---- its bones, its body, its coat, and whatever else is on it ----------------------------------------------------------------------------------
Skel skeleton(const Traits& t) {
  const Form form = plan(t).form;
  const List<Str> plumb{"Bubble1", "Bubble2", "Bubble3"};
  Skel s = crawler(onLegs(bones(t), t.body["legs"]), form == Form::crab
    ? CrawlerWays{.head = 0.12, .sideways = true, .clawOver = {0.12, 1, 0}, .jaw = {0, 46, 0}, .plumb = plumb}
    : CrawlerWays{.head = 0.35, .clawOver = form == Form::lobster ? V3{-1, 0.12, 0} : V3{0.12, 1, 0}, .jaw = {0, 40, 0}, .plumb = plumb});
  s.bone("Sand", "Tow", s.j("Body"));
  const V3 m = crawlerOf(s).mouth;
  for (const Str& bubble : plumb) s.bone(bubble, "Head", {0, m[1] + 0.02, m[2] - 0.045});
  return s;
}

/** A crab's own shell: broad, with its tail folded under it. */
void broad(Kit& k) {
  Flesh& f = k.flesh;
  const Plan& m = plan(k.traits);
  const double W = m.W, D = m.D, H = m.H, y = -0.012;
  const auto B = k.local("Body");
  const Str outline = k.opt("outline"), rim = k.opt("rim");
  // (across, not along: a form has to be longer than it is wide) at each place its front and its back edge and its height
  const List<V4> prof = outline == "square" ? List<V4>{{0, 1, -1, 1}, {0.4, 1, -0.98, 0.97}, {0.7, 0.98, -0.86, 0.84}, {0.88, 0.93, -0.58, 0.62}, {0.97, 0.78, -0.2, 0.4}}
    : outline == "pear" ? List<V4>{{0, 1.2, -1, 1.06}, {0.24, 1.04, -0.99, 1.04}, {0.46, 0.62, -0.92, 0.92}, {0.72, 0.28, -0.74, 0.7}, {0.93, -0.02, -0.42, 0.4}}
    : List<V4>{{0, 1, -1, 1}, {0.34, 0.99, -0.94, 0.97}, {0.6, 0.87, -0.76, 0.84}, {0.82, 0.64, -0.46, 0.6}, {0.95, 0.4, -0.12, 0.36}};
  if (outline == "pear") {
    f.ball({.part = "shell", .bone = "Body", .at = B(0, y + 0.03, -0.26 * D), .r = {W * 0.98, H * 0.72, 0.78 * D}, .k = 0.02});
    f.ball({.part = "shell", .bone = "Body", .at = B(0, y + 0.02, 0.44 * D), .r = {W * 0.66, H * 0.6, 0.72 * D}, .k = 0.07});
    f.ball({.part = "belly", .bone = "Body", .at = B(0, y - 0.045, 0), .r = {W * 0.72, 0.05, 0.84 * D}, .k = 0.03});
  } else {
    // (one form for the back and the belly: two flat ones, one on the other, take three times as long to mesh)
    List<TubeKey> across;
    const auto key = [&](int g, const V4& q) { across.push_back({B(g * q[0] * W, y, ((q[1] + q[2]) / 2) * D), {((q[1] - q[2]) / 2) * D, q[3] * H, 0.052 * q[3] + 0.036}}); };
    for (int i = int(prof.size()) - 1; i > 0; i--) key(-1, prof[i]);
    for (const V4& q : prof) key(1, q);
    f.tube({.part = "shell", .bones = {"Body"}, .keys = across, .k = 0.012, .side = {0, 0, 1}, .e = 1.85, .cap = 0.5});
  }
  const auto front = [&](double x) {
    size_t i = 0;
    while (i + 1 < prof.size() && !(x <= prof[i + 1][0])) i++;
    if (i + 1 == prof.size()) i = 0;
    return lerp(prof[i][1], prof[i + 1][1], (x - prof[i][0]) / (prof[i + 1][0] - prof[i][0])) * D;
  };
  // its lobes: the stomach's, the heart's, the gills' on both sides, with grooves between them
  const auto top = [&](double z) { return y + H * lerp(1, 0.82, abs(z)); };
  f.ball({.part = "shell", .at = B(0, top(0.35) - 0.03, 0.34 * D), .r = {0.34 * W, 0.042, 0.36 * D}, .k = 0.03});
  f.ball({.part = "shell", .at = B(0, top(-0.4) - 0.036, -0.42 * D), .r = {0.22 * W, 0.042, 0.3 * D}, .k = 0.03});
  f.both([&] {
    f.ball({.part = "shell", .at = B(0.52 * W, top(-0.25) - 0.062, -0.22 * D), .r = {0.32 * W, 0.05, 0.5 * D}, .k = 0.03});
    f.crease({B(0.4 * W, H * 0.72, 0.74 * D), B(0.36 * W, H * 0.95, 0.16 * D), B(0.2 * W, H, -0.06 * D), B(0.25 * W, H * 0.92, -0.4 * D), B(0.17 * W, H * 0.6, -0.84 * D)}, 0.012, 0.014, "shell");
    f.crease({B(0.36 * W, top(0.2) + 0.01, 0.16 * D), B(0.66 * W, top(0.2) - 0.02, 0.24 * D), B(0.95 * W, 0.0, 0.3 * D)}, 0.009, 0.009, "shell");
  });
  f.crease({B(-0.2 * W, top(0) + 0.01, -0.06 * D), B(0, top(0) + 0.01, -0.12 * D), B(0.2 * W, top(0) + 0.01, -0.06 * D)}, 0.01, 0.012, "shell");
  // teeth along its front edge, and lobes between the eyes
  if (rim != "smooth") {
    const bool crust = rim == "crust";
    const int n = crust ? 9 : 5;
    f.both([&] {
      for (int i = 0; i < n; i++) {
        const double e = lerp(0.42, 1.0, sin(((i + 0.25) / n) * PI * 0.5)), x = e * W, z = front(min(e, 0.95)), a = lerp(62, 12, double(i) / (n - 1)) * (PI / 180), out = crust ? 0.009 : 0.026;
        if (crust) f.ball({.part = "rim", .bone = "Body", .at = B(x + cos(a) * out * 0.5, y + 0.005, z + sin(a) * out * 0.5), .r = 0.022, .k = 0.006});
        else f.tube({.part = "rim", .bones = {"Body"}, .keys = {{B(x - 0.012, y + 0.002, z - 0.006), 0.021}, {B(x + cos(a) * out, y + 0.008, z + sin(a) * out + 0.004), 0.0065}}, .k = 0.012});
      }
    });
  }
  for (const double x : {-0.5, 0.0, 0.5}) f.ball({.part = "rim", .bone = "Body", .at = B(x * 0.026 * (W / 0.25), y + 0.012 + H * 0.24, D * 1.05 + (x != 0 ? 0 : 0.007)), .r = {0.013, 0.012, 0.02}, .k = 0.01});
  // under it the tail, folded forward: a flap in bands
  const double yb = y - 0.099;
  f.tube({.part = "flap", .bones = {"Body"}, .keys = {{B(0, yb + 0.012, -D * 0.74), {0.05, 0.014}}, {B(0, yb, -D * 0.5), {0.075, 0.014}}, {B(0, yb - 0.004, -D * 0.1), {0.062, 0.014}}, {B(0, yb, D * 0.42), {0.02, 0.012}}}, .k = 0.006, .e = 3, .cap = 0.3});
  for (const double z : {-0.6, -0.36, -0.12, 0.12}) f.crease({B(-0.07, yb - 0.02, z * D), B(0, yb - 0.022, z * D), B(0.07, yb - 0.02, z * D)}, 0.008, 0.008, "flap");
  f.tube({.part = "face", .bones = {"Head"}, .keys = {{B(-0.3 * W, -0.028, D * 0.92), {0.03, 0.036, 0.04}}, {B(0, -0.028, D * 0.97), {0.03, 0.036, 0.045}}, {B(0.3 * W, -0.028, D * 0.92), {0.03, 0.036, 0.04}}}, .k = 0.014, .side = {0, 0, 1}, .e = 3});
}
/** The others': longer than broad, with a hind body behind it. */
void lengthy(Kit& k) {
  Flesh& f = k.flesh;
  const Plan& m = plan(k.traits);
  const Form form = m.form;
  const double W = m.W, H = m.H, wide = k.b("wide");
  const CrawlerJoints& J = crawlerOf(k.skel).joints;
  const double cy = J.head[0], z1 = J.eye[2] - 0.03, z0 = form == Form::lobster ? -0.13 : form == Form::robber ? -0.1 : -0.05, by = k.j("Body")[1];
  const auto up = [&](double v, double w, double h) { return TubeKey{{0, lerp(by, cy, v), lerp(z0, z1, v)}, {w * W, h * H, 0.8 * h * (0.055 + 0.012 * wide)}}; };
  f.tube({.part = "shell", .bones = {"Body", "Head"}, .keys = form == Form::robber
    ? List<TubeKey>{up(0, 1.1, 0.84), up(0.24, 1.25, 1), up(0.5, 1, 1.02), up(0.8, 0.78, 0.86), up(1, 0.44, 0.5)}
    : List<TubeKey>{up(0, 0.84, 0.84), up(0.22, 1, 1), up(0.55, 1, 1.04), up(0.84, 0.76, 0.82), up(1.0, 0.42, 0.42)}, .k = 0.012, .e = 2.3, .cap = 0.4});
  // the groove across its neck, and a seam down its back; a beak between the eyes
  const double g = lerp(z0, z1, 0.56), yt = by + H;
  f.both([&] { f.crease({{0, yt + 0.01, g - 0.055}, {W * 0.62, yt - H * 0.24, g - 0.02}, {W * 1.02, by, g + 0.045}}, 0.012, 0.014, "shell"); });
  f.crease({{0, yt + 0.02, g - 0.06}, {0, yt + 0.02, z0 + 0.02}}, 0.009, 0.01, "shell");
  f.tube({.part = "rim", .bones = {"Head"}, .keys = {{{0, cy + H * 0.62, z1 - 0.06}, 0.024}, {{0, cy + H * 0.5, z1 + 0.02}, 0.015}, {{0, cy + H * 0.52, z1 + (form == Form::lobster ? 0.085 : 0.045)}, 0.005}}, .k = 0.016});
  const List<Str>& names = k.skel.roles.back;
  const List<YZ>& pts = J.abdomen;
  const YZ end = pts.back();
  if (form == Form::lobster) {
    // the tail in rings, each under the one before it, and the fan at its end
    constexpr int n = 6;
    const auto line = [&](double v) {
      const double q = v * (pts.size() - 1);
      const int i = min(int(pts.size()) - 2, toInt(floor(q)));
      return V3{0, lerp(pts[i][0], pts[i + 1][0], q - i), lerp(pts[i][1], pts[i + 1][1], q - i)};
    };
    for (int i = n - 1; i >= 0; i--) {
      const double v = double(i) / n, w = lerp(0.94, 0.62, v) * W, h = lerp(0.9, 0.6, v) * H;
      const V3 a = line(v), c = line((i + 1.12) / n);
      f.tube({.part = "ring" + std::to_string(i), .bones = {names[min(int(names.size()) - 1, toInt(floor(v * names.size() + 0.01)))]}, .keys = {
        {{0, a[1], a[2] + 0.012}, {w * 0.9, h * 0.86, 0.045}},
        {{0, lerp(a[1], c[1], 0.75), lerp(a[2], c[2], 0.75)}, {w * 1.04, h * 1.02, 0.05}},
        {c, {w * 0.9, h * 0.84, 0.04}},
      }, .k = 0.003, .e = 2.4, .cap = 0.3});
    }
    const auto fan = [&](double x, double a, double long_, double w) {
      const V3 d{sin(a) * long_, -0.03, -cos(a) * long_};
      f.tube({.part = "fan", .bones = {names.back()}, .keys = {
        {{x, end[0] + 0.004, end[1] + 0.02}, {w * 0.5, 0.013}},
        {{x + d[0] * 0.6, end[0] + d[1] * 0.6, end[1] + d[2] * 0.6}, {w, 0.011}},
        {{x + d[0], end[0] + d[1], end[1] + d[2]}, {w * 0.86, 0.008}},
      }, .k = 0.006, .side = {cos(a), 0, sin(a)}});
    };
    fan(0, 0, 0.13, 0.038);
    f.both([&] {
      f.limb("fanA", 0.004, [&] { fan(0.03, 0.5, 0.135, 0.036); });
      f.limb("fanB", 0.004, [&] { fan(0.04, 0.98, 0.14, 0.034); });
    });
  } else if (form == Form::robber) {
    const double r = 0.155 * k.b("tall");
    const auto P = [&](double v) { return v < 0.5 ? V3{0, lerp(pts[0][0], pts[1][0], v * 2), lerp(pts[0][1], pts[1][1], v * 2)} : V3{0, lerp(pts[1][0], end[0], v * 2 - 1), lerp(pts[1][1], end[1], v * 2 - 1)}; };
    f.tube({.part = "tail", .bones = names, .keys = {{P(0), {r * 0.82, r * 0.7, r * 0.62}}, {P(0.42), {r * 1.04, r * 0.96, r * 0.8}}, {P(0.8), {r * 0.84, r * 0.8, r * 0.66}}, {P(1), {r * 0.4, r * 0.4, r * 0.4}}}, .k = 0.014});
    for (const double v : {0.14, 0.36, 0.58, 0.78}) {
      const V3 p = P(v);
      const double a = lerp(0.1, -0.75, v);
      f.crease(filled(9, [&](int i) { const double q = lerp(-1.75, 1.75, i / 8.0); return V3{sin(q) * r * 1.05, p[1] + cos(q) * r * cos(a), p[2] + cos(q) * r * sin(a) * 0.9}; }), 0.013, 0.016, "tail");
    }
  } else f.ball({.part = "soft", .bone = "Abdomen", .at = {0, pts[0][0] + 0.01, pts[0][1] - 0.05}, .r = {0.062, 0.06, 0.08}, .k = 0.02});
  f.ball({.part = "face", .bone = "Head", .at = {0, cy - 0.028, z1 - 0.015}, .r = {0.055, 0.045, 0.05}, .k = 0.016});
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Plan& m = plan(k.traits);
  const Form form = m.form;
  const double eye = m.eye, st = k.b("stout");
  const CrawlerJoints& J = crawlerOf(k.skel).joints;
  f.cell = 0.0112;
  if (form == Form::crab) broad(k);
  else lengthy(k);
  // the outer jaws, shut like a pair of doors
  const V3 h0 = J.jaws[0], h1 = J.jaws[1];
  f.both([&] {
    f.limb("jaw", 0.004, [&] { f.tube({.part = "jaw", .bones = {"LeftJaw"}, .keys = {{{0.03, h0[1] + 0.008, h0[2] + 0.014}, {0.027, 0.014}}, {{0.031, lerp(h0[1], h1[1], 0.5), h1[2] + 0.006}, {0.028, 0.015}}, {{0.024, h1[1] + 0.006, h1[2]}, {0.02, 0.012}}}, .k = 0.004, .e = 2.8, .cap = 0.4}); });
  });
  // the stalks
  const V3 s = J.stalk[0], e = J.eye;
  const auto on = [&](double v, double back = 0) { return V3{lerp(s[0], e[0], v), lerp(s[1], e[1], v), lerp(s[2], e[2], v) - back}; };
  f.both([&] {
    f.limb("stalk", 0.008, [&] { f.tube({.part = "stalk", .bones = {"LeftStalk"}, .keys = {{s, thick(k, 0.026)}, {on(0.5), thick(k, 0.019)}, {on(0.9, eye * 0.2), thick(k, eye * 0.62)}}, .k = 0.006}); });
  });
  legs(k, [&](int i) { return LEGS().crab.by(0.039 * st * (form == Form::crab || form == Form::robber ? 1 : 0.68) * V4{1, 1.02, 0.98, 0.86}[i] * (form == Form::hermit && i == 2 ? 0.8 : 1)); });
  const double z = k.b("claws"), r = form == Form::robber ? 0.036 : form == Form::lobster ? 0.027 : 0.034;
  pincers(k, [&](std::string_view side) -> PincerLook {
    const double q = J.arms->size[side == "Left" ? 0 : 1] / z;
    if (form == Form::lobster) return {.arm = r, .fore = r * 1.15, .palm = {0.056, 0.042 * (q > 1 ? 1.15 : 1)}, .finger = 0.52, .bow = 0.16};
    return {.arm = r * min(1.5, sqrt(q * z)), .fore = r * 1.2 * min(1.6, sqrt(q * z)), .palm = {0.041, 0.064}, .finger = 0.5, .bow = q > 1.5 ? 0.34 : 0.22};
  });
}

double rings3(double s) { const double v = s * 3, f = v - floor(v); return edge(f, 0.5, 0.1); }
void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const double seed = t.seed, n = noise(p.x, p.y, p.z, 0.05, seed);
  const RGB &light = c["light"], &dark = c["dark"], &mark = c["mark"], &back = c["shell"];
  const Str& pat = t.pattern;
  const std::string_view part = p.part;
  const LegPart* l = legOf(p);
  if (p.on == "house" || p.on == "houseBand" || p.on == "houseIn") {
    p.set(p.on == "houseBand" ? c["houseMark"] : c["house"]).tone(0.9 + 0.22 * n);
    if (p.on == "houseIn") p.set(light);
    else p.mix(c["houseMark"], 0.5 * edge(cloud(p.x, p.y, p.z, 0.08, seed + 4), 0.62, 0.05)).mix(dark, 0.3 * edge(cloud(p.x, p.y, p.z, 0.05, seed + 7), 0.68, 0.05)).mix({1, 1, 1}, 0.55 * gloss(p, 15));
    return;
  }
  const bool ring = startsWith(part, "ring"), claw = part == "palm" || part == "finger" || part == "forearm" || part == "arm", shell = part == "shell" || part == "rim" || ring || part == "tail" || part == "fan";
  if (l) {
    const bool coxa = l->piece == "coxa";
    p.set(c["legs"]).mix(light, 0.55 * p.under(-35, 30));
    if (pat == "bands") p.mix(mark, 0.85 * edge(p.s, 0.3, 0.04) * (1 - edge(p.s, 0.62, 0.04)) * (coxa ? 0 : 1));
    if (l->piece == "foot") p.mix(c["tips"], 0.9 * edge(p.s, 0.72, 0.1));
    if (!coxa) p.mix(light, 0.6 * joints(p, 0.05));
  } else if (claw) {
    const double tip = part == "palm" ? edge(p.s, 0.74 + 0.05 * n, 0.03) : part == "finger" ? edge(p.s, 0.3 + 0.1 * n, 0.05) : 0;
    p.set(c["claws"]).mix(light, 0.75 * (part == "palm" ? edge(-p.ny, 0.35, 0.3) : p.under(-30, 30))).mix(c["tips"], tip);
    if (part == "arm" || part == "forearm") p.mix(light, 0.6 * joints(p, 0.05));
  } else if (shell) p.set(back);
  else if (part == "stalk") p.set(back).mix(light, 0.4 + 0.3 * rings3(p.s));
  else if (part == "jaw") p.set(back).mix(light, 0.3).mix(dark, 0.6 * (1 - edge(abs(p.s - 0.42), 0.04, 0.03)));
  else p.set(light).mix(back, part == "face" ? 0.55 : 0.12);
  if (shell || claw || l) {
    const double top = edge(p.ny, -0.1, 0.4);
    if (pat == "mottled") p.mix(dark, 0.5 * top * edge(cloud(p.x, p.y, p.z, shell ? 0.1 : 0.05, seed), 0.58, 0.05)).mix(mark, 0.7 * top * edge(cloud(p.x, p.y, p.z, 0.07, seed + 5), 0.62, 0.04));
    if (pat == "speckled") p.mix(mark, 0.85 * top * (1 - edge(cells(p.x, p.y, p.z, shell ? 0.034 : 0.024, seed, 0.9).d, 0.26 + 0.12 * n, 0.08))).mix(dark, 0.45 * top * edge(cloud(p.x, p.y, p.z, 0.12, seed), 0.6, 0.08));
    if (pat == "mosaic" && shell) p.mix(mark, top * edge(cloud(p.x, p.y, p.z, 0.075, seed), 0.52, 0.03)).mix(light, 0.8 * top * edge(cloud(p.x, p.y, p.z, 0.075, seed), 0.62, 0.03));
    if (pat == "bands" && shell) p.mix(mark, 0.8 * top * edge(cloud(p.x * 0.8, p.y, p.z * 1.6, 0.09, seed), 0.56, 0.04));
    if (shell) p.mix(dark, 0.3 * pits(p, 0.026, 0.2, seed) * top);
    if (shell && part != "fan") p.mix(light, (part == "shell" ? 0.85 : 0.5) * (1 - edge(p.ny, -0.4, 0.2)));
  }
  if (part == "fan") p.mix(mark, 0.6 * edge(p.s, 0.84, 0.04)).mix(dark, 0.35 * (1 - edge(abs(mod(p.round, 90)), 5, 4)));
  if (ring) p.mix(dark, 0.55 * edge(p.s, 0.9, 0.05)).mix(mark, 0.4 * edge(p.s, 0.78, 0.03) * (1 - edge(p.s, 0.88, 0.03)));
  if (p.on == "lid") p.set(back).tone(1.12).mix(light, 0.1);
  if (p.on.empty()) p.on = "skin";
  p.tone(0.94 + 0.12 * n).mix({1, 1, 1}, 0.6 * gloss(p, claw || l ? 13 : 9));
}

/** The house on a hermit's back: a shell wound about an axis that points back and up to its left, or a tin. */
void house(Kit& k) {
  const Str kind = k.opt("house");
  const double z = k.b("shell");
  const Vec3 a(k.j("Abdomen"));
  const Skin skin = k.on("Abdomen");
  if (kind == "tin") {
    // open to the front, its lid bent up over it
    const Vec3 w = Vec3(0.12, 0.26, -1).normalize(), x = Vec3(0, 1, 0).cross(w).normalize(), y = Vec3().crossVectors(w, x);
    const double r = 0.155 * z, long_ = 0.36 * z;
    const Vec3 o = a.clone().addScaledVector(y, r * 0.45).addScaledVector(w, -0.03);
    const Mat4 m = Mat4().makeBasis(x, w, Vec3().crossVectors(x, w)).setPosition(o);
    const auto P = [&](double q, double l, double g = 1) { return o.clone().addScaledVector(x, sin(q) * r * g).addScaledVector(y, cos(q) * r * g).addScaledVector(w, l * long_); };
    List<V2> tin{{r * 0.95, long_ * 0.5}, {r * 0.95, 0.004}, {r * 1.03, 0}, {r * 1.03, 0.012}};
    for (int i = 0; i < 13; i++) tin.push_back({r * (1 + (i % 2 ? 0.018 : 0)), long_ * lerp(0.06, 0.94, i / 12.0)});
    for (const V2& e : {V2{r * 1.03, long_ * 0.97}, V2{r * 1.03, long_}, V2{r * 0.94, long_}, V2{r * 0.93, long_ * 0.97}, V2{0.0005, long_ * 0.97}}) tin.push_back(e);
    lathe(k.sink("tin"), tin, m, skin, {.cols = 28});
    lathe(k.sink("label"), {{r * 1.0, long_ * 0.2}, {r * 1.028, long_ * 0.21}, {r * 1.028, long_ * 0.79}, {r * 1.0, long_ * 0.8}}, m, skin, {.cols = 28});
    const auto lid = [&](double u, double v) { return P(0, 0).addScaledVector(y, r * v * (1.5 - 0.35 * v)).addScaledVector(w, -r * (0.75 * sin(v * 2) + 0.05)).addScaledVector(x, r * 0.95 * (u * 2 - 1) * sqrt(max(0.02, 1 - pow(v * 2 - 1, 2)))); };
    for (const int g : {1, -1}) sheet(k.sink("tin"), 10, 14, [&](double u, double v, Vec3& out) { out = lid(u, v).addScaledVector(w, 0.003 * g); }, [&] { return skin; }, w.clone().multiplyScalar(g));
    k.anchor("saddle", {.bone = "Abdomen", .at = P(0, 0.5), .up = y, .r = r});
    k.anchor("pole", {.bone = "Abdomen", .at = P(0, 0.86), .up = {0, 1, -0.2}});
    k.anchor("girth", {.bone = "Abdomen", .at = P(0, 0.5, 0), .r = r});
    k.kept.set<Loop>({filled(20, [&](int i) { return P((i / 20.0) * TAU, 0.5, 1.05); })});
    k.kept.set<Housed>({filled(24, [&](int i) { return P((i / 12.0) * TAU, i < 12 ? 0 : 1); })});
    return;
  }
  /** How often it goes round, what is left of its size after one turn, how high it is wound; how far its tube is from the axis and how thick; its ribs and its knobs. */
  struct Coil { double turns, shrink, high, R, tube, rib, knob; };
  const Coil q = kind == "spire" ? Coil{5.2, 0.68, 0.62, 0.075, 0.095, 0.05, 0} : kind == "moon" ? Coil{2.8, 0.36, 0.22, 0.125, 0.145, 0, 0} : Coil{3.4, 0.5, 0.42, 0.115, 0.125, 0.025, 0.16};
  const Vec3 ax = Vec3(0.5, 0.42, -0.62).normalize(), T = Vec3(0, 0.12, 1).normalize();
  Vec3 u = Vec3().crossVectors(T, ax).normalize(), v = Vec3().crossVectors(ax, u).normalize();
  if (u.y > 0) u.negate(), v.negate();
  // (`u` down: its mouth is the lowest place of it, and there the axis is just over it)
  const Vec3 c0 = a.clone().add(Vec3(0, 0.01, 0.015)).addScaledVector(u, -q.R * z);
  constexpr int per = 24;
  const int rows = toInt(round(q.turns * per)), cols = k.n(22);
  const auto at = [&](double th, double ph, double out = 1) {
    const double g = pow(q.shrink, th / TAU), lip = 1 + 0.16 * exp(-th * 5);
    const double knobs = q.knob != 0 ? q.knob * exp(-pow((ph - 0.7) / 0.45, 2)) * pow(max(0.0, sin(th * 5.5)), 2) : 0;
    const double r = q.tube * z * g * lip * out * (1 + q.rib * max(0.0, sin(th * 9)) + knobs);
    const Vec3 way = u.clone().multiplyScalar(cos(th)).addScaledVector(v, -sin(th));
    return c0.clone().addScaledVector(ax, q.high * z * (1 - g)).addScaledVector(way, q.R * z * g + cos(ph) * r).addScaledVector(ax, sin(ph) * r);
  };
  const auto strip = [&](std::string_view on, double p0, double p1, int n, int to, bool inside = false) {
    k.coat(on, [&](Sink& sink) {
      Floats P((to + 1) * (n + 1) * 3), N(P.size());
      for (int i = 0; i <= to; i++) for (int j = 0; j <= n; j++) {
        const double th = (double(i) / per) * TAU, ph = lerp(p0, p1, double(j) / n);
        const Vec3 p = at(th, ph, inside ? 0.86 : 1), m = at(th, ph, 0.2).sub(p).multiplyScalar(inside ? 1 : -1);
        const int e = (i * (n + 1) + j) * 3;
        P[e] = p.x, P[e + 1] = p.y, P[e + 2] = p.z;
        N[e] = m.x, N[e + 1] = m.y, N[e + 2] = m.z;
      }
      addGrid(sink, to + 1, n + 1, P, [&](int, int) -> const Skin& { return skin; }, {.hint = &N});
    });
  };
  double from = -PI;
  for (const V2& band : {V2{0.45, 0.85}, V2{1.35, 1.6}, V2{PI, PI}}) {
    strip("house", from, band[0], toInt(max(2.0, round((cols * (band[0] - from)) / TAU))), rows);
    if (band[1] > band[0]) strip("houseBand", band[0], band[1], 3, rows);
    from = band[1];
  }
  strip("houseIn", -PI, PI, cols, 9, true);
  // where things go on it: its top, its point, a loop round it; and how low it is
  double most = 0;
  Vec3 top;
  for (int i = 0; i < 60; i++) for (const double ph : {-0.6, -0.3, 0.0, 0.3, 0.6}) {
    const double th = lerp(2, 4.4, i / 59.0);
    const Vec3 p = at(th, ph);
    if (most == 0 || p.y > top.y) most = th, top = p;
  }
  k.anchor("saddle", {.bone = "Abdomen", .at = top.clone().add(Vec3(0, -0.006, 0)), .up = {0, 1, 0.1}, .r = 0.16 * z});
  k.anchor("pole", {.bone = "Abdomen", .at = at(q.turns * TAU, 0), .up = ax.clone().lerp(Vec3(0, 1, 0), 0.6)});
  k.anchor("girth", {.bone = "Abdomen", .at = c0, .r = 0.24 * z});
  k.kept.set<Loop>({filled(18, [&](int i) { return at(most, (i / 18.0) * TAU, 1.03); })});
  k.kept.set<Housed>({filled(40, [&](int i) { return at((i / 40.0) * 2 * TAU, (i % 5) * 0.4 - 0.8); })});
}
/** What has settled on it: ribbons of weed, or barnacles. On the house of a hermit, on the back of the others. */
void growth(Kit& k) {
  const Str kind = k.opt("growth");
  if (kind != "weed" && kind != "barnacles") return;
  const Plan& t = plan(k.traits);
  const bool crab = t.form == Form::crab;
  const auto rnd = [&](int i) { const double v = sin(i * 127.1 + k.traits.seed * 31.7) * 43758.5; return v - floor(v); };
  const Vec3 c(k.j("Body"));
  const int n = kind == "weed" ? 15 : 11;
  for (int i = 0; i < n; i++) {
    const double a = i * 2.4 + rnd(i), r = sqrt((i + 0.6) / n) * 0.86;
    const Vec3 d(cos(a) * r * (crab ? t.W : t.W * 0.9), t.H * 1.4, sin(a) * r * (crab ? t.D : 0.11) - (crab ? 0 : 0.02));
    const Opt<Vec3> p = k.flesh.hit(c.clone().add(Vec3(d.x, 0.004, d.z)), {d.x * 0.7, t.H, d.z * 0.3}, 0.5, true);
    if (!p) continue;
    const Vec3 up = k.flesh.normal(p->x, p->y, p->z);
    const Skin s = k.skinAt(*p);
    if (kind == "barnacles") {
      const double q = 0.013 + 0.014 * rnd(i + 9);
      const Vec3 x = Vec3(1, 0, 0).addScaledVector(up, -up.x).normalize();
      lathe(k.sink("barnacle"), {{q * 1.05, -q * 0.3}, {q * 0.9, q * 0.35}, {q * 0.55, q * 0.95}, {q * 0.4, q * 0.92}, {q * 0.3, q * 0.4}, {0.0005, q * 0.3}}, basis(x, up, x.clone().cross(up), *p), s, {.cols = 9});
      continue;
    }
    for (int j = 0; j < 2; j++) {
      const double w = a + j * 2.1 + rnd(i * 3 + j), l = 0.07 + 0.075 * rnd(i + j * 5);
      const Vec3 side(cos(w), 0, sin(w));
      const auto q = [&](double f, double o) { return p->clone().addScaledVector(up, l * f * 0.75).addScaledVector(side, l * (0.28 * f + o)); };
      k.cord("weed", {q(-0.05, 0), q(0.35, 0.08), q(0.7, -0.04), q(1, 0.16)}, Girth(0.0028, 0.0105 + 0.005 * rnd(j + i)), s, {.cols = 5, .up = side});
    }
  }
}

void parts(Kit& k) {
  const Traits& t = k.traits;
  const Plan& m = plan(t);
  const Form form = m.form;
  const double W = m.W, D = m.D, H = m.H, eye = m.eye, f = k.b("feelers"), thorns = k.b("thorns");
  const bool crab = form == Form::crab, hermit = form == Form::hermit;
  const CrawlerJoints& J = crawlerOf(k.skel).joints;
  k.eye({.at = J.eye, .r = eye / (1 + 0.12 * t.toon), .dir = {0.2, 0.06, 1}, .iris = 0.66, .pupil = 0.58, .lid = 14, .rim = 0.14, .glint = 0.26});
  feelers(k, "feeler", crab ? V2{0.0075, 0.003} : V2{form == Form::lobster ? 0.012 : 0.009, 0.0035}, {.pieces = crab ? 4 : toInt(round(9 + 5 * f)), .knob = 0.3});
  // the teeth of its claws
  for (const Str side : {"Left", "Right"}) {
    const double z = J.arms->size[side == "Left" ? 0 : 1];
    const int n = z > 1.5 ? 7 : 4;
    for (int i = 0; i < n; i++) k.bead("nip", clawEdge(k, side, lerp(0.2, 0.86, double(i) / (n - 1))), 0.0095 * z * (1 - (0.5 * i) / n) * (i % 2 ? 0.8 : 1.15), k.on(side + "Claw"), {.rows = 5, .cols = 7});
  }
  if (thorns > 0.15 && crab && (thorns != 1 || k.opt("outline") == "pear")) {
    const V3 o = k.j("Body");
    // (how far out, how far ahead, how long)
    spines(k, "thorn", mapped(List<V3>{{0.2, 0.3, 1}, {0.5, 0.0, 1.1}, {0.62, -0.42, 1}, {0.25, -0.2, 0.9}, {0.28, -0.7, 1}, {0.86, 0.1, 1.2}, {0.8, -0.3, 1.1}, {0.36, 0.62, 0.9}}, [&](const V3& e) {
      return Spine{.from = {o[0], o[1] - 0.02, o[2] + e[1] * D}, .way = {e[0] * W, H * (1.1 - e[0]), 0.01}, .len = 0.034 * thorns * e[2], .r = 0.0085 * sqrt(thorns)};
    }), {.cols = 6});
  }
  if (hermit) house(k);
  growth(k);
  const double y = k.j("Body")[1];
  if (crab) { const Vec3 p = *k.flesh.hit({0, y, D * 0.28}, {0, 1, 0}); k.anchor("hat", {.bone = "Body", .at = p, .up = {0, 1, 0.12}, .r = min(0.17, W * 0.62)}); }
  const double z = crab ? -0.6 * D : form == Form::robber ? k.j("Abdomen2")[2] : k.j("Abdomen")[2] + 0.02;
  const Opt<Vec3> p = k.flesh.hit({0, y, z}, {0, 1, 0});
  const Opt<Vec3> q = k.flesh.hit({0, y, k.j("Head")[2] * (crab ? 1 : 0.86)}, {0, 1, 0});
  if (hermit) k.anchor("hat", {.bone = "Head", .at = {0, J.eye[1] + eye * 0.2, J.eye[2] - eye * 1.25}, .up = {0, 1, -0.12}, .r = 0.115});
  else if (q && !crab) k.anchor("hat", {.bone = "Head", .at = *q, .up = {0, 1, -0.16}, .r = W * 1.25});
  if (p && !hermit) k.anchor("pole", {.bone = form == Form::robber ? "Abdomen" : "Body", .at = *p, .up = {0, 1, -0.3}});
  const Opt<YZ> middle = crab ? Opt<YZ>(YZ{y, -0.12 * D}) : std::nullopt;
  places(k, {.saddle = middle, .girth = middle, .noNeck = true});
  if (const Housed* housed = k.kept.find<Housed>()) for (const Vec3& at : housed->pts) crawlerOf(k.skel).probes.push_back({at, k.skel.index["Abdomen"]});
  props(k);
}

SpeciesDef crab() {
  return {
    .id = "crab",
    .label = "Crab",
    .about = "Armour, claws and eyes on stalks: shore crabs that go sideways, a fiddler with one huge claw, a hermit in a borrowed house, and their long cousins with a tail.",
    .group = "water",
    .plan = "crawler",
    .scale = 0.26,
    .sliders = {
      {"legs", {"Legs", 0.7, 2}},
      {"stout", {"Stoutness of the legs", 0.5, 1.6}},
      {"wide", {"Width", 0.75, 1.35}},
      {"long", {"Length", 0.8, 1.3}},
      {"tall", {"Height of the back", 0.65, 1.5}},
      {"claws", {"Claws", 0.55, 1.6}},
      {"arms", {"Length of the arms", 0.8, 1.8}},
      {"stalks", {"Eye stalks", 0.4, 2.2}},
      {"eyes", {"Eyes", 0.6, 1.5}},
      {"feelers", {"Feelers", 0.3, 1.6}},
      {"thorns", {"Thorns", 0, 2}},
      {"shell", {"The house it carries", 0.7, 1.4}},
    },
    .options = {
      {"form", {"Build", {"crab", "hermit", "robber", "lobster"}}},
      {"outline", {"Outline of the back", {"oval", "square", "pear"}}},
      {"rim", {"Edge of the back", {"teeth", "crust", "smooth"}}},
      {"big", {"Claws", {"alike", "left", "right", "huge"}}},
      {"house", {"What it lives in (a hermit)", {"turban", "spire", "moon", "tin"}}},
      {"growth", {"What grows on it", {"none", "weed", "barnacles"}}},
    },
    .patterns = {"mottled", "plain", "speckled", "mosaic", "bands"},
    .shapedBy = {"seed"},
    .colors = {{"shell", "#5f7a4a"}, {"light", "#e9dcb4"}, {"dark", "#2c3326"}, {"mark", "#c9b45a"}, {"legs", "#6f8450"}, {"claws", "#7a8a4c"}, {"tips", "#3a2f2a"}, {"eyes", "#c98a2e"}, {"feeler", "#a8583a"}, {"house", "#d9b98a"}, {"houseMark", "#a4573a"}},
    .breeds = {
      {"shore", {.label = "Shore crab", .about = "The one under every stone at low tide: green, quick and ready to fight anybody.", .options = {{"form", "crab"}, {"outline", "oval"}, {"rim", "teeth"}, {"big", "left"}}, .pattern = "mottled"}},
      {"edible", {.label = "Brown crab", .about = "Broad and heavy, with a rim like a pie's and black tips to its claws.", .size = 1.5, .body = {{"wide", 1.22}, {"long", 1.12}, {"tall", 1.12}, {"claws", 1.3}, {"legs", 0.86}, {"stout", 1.15}, {"stalks", 0.6}, {"eyes", 0.95}}, .options = {{"form", "crab"}, {"outline", "oval"}, {"rim", "crust"}}, .pattern = "plain", .colors = {{"shell", "#b5653a"}, {"light", "#efd3a6"}, {"dark", "#4a241a"}, {"mark", "#d98a52"}, {"legs", "#a85634"}, {"claws", "#bd6b3c"}, {"tips", "#241a1a"}, {"eyes", "#8fa05a"}, {"feeler", "#8a3f2a"}}}},
      {"fiddler", {.label = "Fiddler crab", .about = "One claw as big as himself, to wave at the ladies with, and one to eat with.", .size = 0.75, .body = {{"wide", 0.92}, {"tall", 1.2}, {"legs", 1.05}, {"stalks", 1.9}, {"eyes", 1.05}, {"claws", 1}, {"stout", 0.9}}, .options = {{"form", "crab"}, {"outline", "square"}, {"rim", "smooth"}, {"big", "huge"}}, .pattern = "mosaic", .colors = {{"shell", "#33406b"}, {"light", "#e7e2d2"}, {"dark", "#1a2038"}, {"mark", "#63b6c4"}, {"legs", "#8a3f3a"}, {"claws", "#e8833a"}, {"tips", "#f3dcae"}, {"eyes", "#d9a13a"}, {"feeler", "#7a4a3a"}}}},
      {"hermit", {.label = "Hermit crab", .about = "Soft behind, so it lives in what somebody else has left, and moves when that gets too tight.", .size = 0.9, .body = {{"claws", 1.02}, {"eyes", 1.15}, {"stalks", 1.5}, {"stout", 1.1}}, .options = {{"form", "hermit"}, {"big", "left"}, {"house", "turban"}}, .pattern = "speckled", .colors = {{"shell", "#c9593a"}, {"light", "#f3d7b0"}, {"dark", "#5a241c"}, {"mark", "#f0a878"}, {"legs", "#cf6240"}, {"claws", "#d4603c"}, {"tips", "#f2e6cf"}, {"eyes", "#3f8f9a"}, {"feeler", "#e08a4a"}, {"house", "#d9b98a"}, {"houseMark", "#a4573a"}}}},
      {"coconut", {.label = "Coconut crab", .about = "A hermit that has outgrown every shell there is. It climbs palms and carries off whatever is not tied down.", .size = 2, .body = {{"claws", 1.3}, {"legs", 1.15}, {"stout", 1.25}, {"eyes", 0.9}, {"stalks", 0.6}, {"feelers", 0.9}, {"tall", 1.05}}, .options = {{"form", "robber"}, {"big", "left"}}, .pattern = "bands", .colors = {{"shell", "#5b4a78"}, {"light", "#d8b7a0"}, {"dark", "#2a2038"}, {"mark", "#c2694a"}, {"legs", "#544a7c"}, {"claws", "#6a4a72"}, {"tips", "#251c2c"}, {"eyes", "#d2583a"}, {"feeler", "#c65a3c"}}}},
      {"spidercrab", {.label = "Spider crab", .about = "Legs without end and a small thorny body, which it hides under weed that it plants there itself.", .size = 1.3, .body = {{"legs", 1.75}, {"stout", 0.95}, {"wide", 0.78}, {"long", 1.12}, {"tall", 1.35}, {"claws", 0.72}, {"arms", 1.7}, {"stalks", 0.75}, {"thorns", 1.2}}, .options = {{"form", "crab"}, {"outline", "pear"}, {"rim", "smooth"}, {"growth", "weed"}}, .pattern = "bands", .colors = {{"shell", "#c8542f"}, {"light", "#f2d3a2"}, {"dark", "#5e2318"}, {"mark", "#f0b26a"}, {"legs", "#d2643a"}, {"claws", "#cf5c34"}, {"tips", "#f3e6cf"}, {"eyes", "#4f8a6a"}, {"feeler", "#a8442c"}}}},
      {"lobster", {.label = "Lobster", .about = "Blue-black in the sea, whatever the cook says, with a crusher on one arm and a cutter on the other.", .size = 1.8, .body = {{"claws", 1.5}, {"feelers", 1.3}, {"stout", 0.95}, {"stalks", 0.7}}, .options = {{"form", "lobster"}, {"big", "left"}}, .pattern = "speckled", .colors = {{"shell", "#2f4a6e"}, {"light", "#e0a27a"}, {"dark", "#141f33"}, {"mark", "#7fa3bf"}, {"legs", "#3c5878"}, {"claws", "#34507a"}, {"tips", "#d9875a"}, {"eyes", "#c98a2e"}, {"feeler", "#c2542f"}}}},
      {"crayfish", {.label = "Crayfish", .about = "The lobster of the brook, no longer than a hand, under a root with its feelers out.", .size = 0.8, .body = {{"claws", 0.92}, {"feelers", 0.95}, {"legs", 0.95}, {"tall", 1.08}, {"stalks", 0.8}, {"eyes", 1.12}, {"arms", 1.05}}, .options = {{"form", "lobster"}}, .pattern = "mottled", .colors = {{"shell", "#8a5a34"}, {"light", "#ecd3a0"}, {"dark", "#3c2416"}, {"mark", "#b98a4a"}, {"legs", "#94683e"}, {"claws", "#9a5a34"}, {"tips", "#c9452e"}, {"eyes", "#6f8f4a"}, {"feeler", "#a8442e"}}}},
    },
    .skeleton = skeleton,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"feeler", {"plastic", "feeler"}}, {"thorn", {"plastic", "light"}}, {"nip", {"plastic", "light"}}, {"tin", {"metal", "#b7bcbf"}}, {"label", {"stripe", "houseMark"}}, {"weed", {.kind = "leather", .color = "#5f7a34", .ink = false}}, {"barnacle", {"plastic", "#e6dfcf"}}, {"sand", {"felt", "#dcc08c"}}, {"bubble", {"glass", "#cfeaf5", 0.35}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] && y > 0.12 ? 1.3 : 1.0; },
    .gaits = crawl(8),
    .clips = alive(clips()),
    .wear = wardrobe(),
    .bare = {"neck", "body"},
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_crab() {
  bring_animals_clips_crawler();
  animals::registerSpecies(animals::crab());
}
}  // namespace fx
