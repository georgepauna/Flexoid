#include "../../core/prims.h"
#include "../clips/crawler.h"
#include "../crawlers.h"
#include "../kit.h"
#include "../paint.h"
#include "../wear.h"

namespace fx::animals {

namespace {

using namespace crawlers;
using namespace crawler_clips;

constexpr double RIM = 0.2;
/** The measures that bones, flesh and parts have in common, before the legs lift it. */
struct Plan { double wide, dome, long_, th, h, z0, z1, front, hz, legs, up; CaseLook dome2; double y0, eye; };
const Plan& plan(const Traits& t) {
  return t.kept.get<Plan>([&] {
    const auto& b = t.body;
    const double wide = 0.158 * b["wide"], dome = 0.125 * b["dome"], long_ = 0.46 * b["long"], th = b["thorax"], h = b["head"] * (1 + 0.1 * t.toon), z1 = 0.05, z0 = z1 - long_;
    // the forebody's front, and where the head sits in it
    const double front = z1 + 0.15 * sqrt(th), hz = front - 0.02;
    const Str& shape = t.options["shape"];
    const List<V3> prof = shape == "globe" ? List<V3>{{0, 0.5, 0.42}, {0.07, 0.8, 0.74}, {0.24, 0.99, 0.97}, {0.46, 1, 1}, {0.7, 0.86, 0.84}, {0.87, 0.6, 0.6}, {0.95, 0.39, 0.4}, {0.988, 0.2, 0.2}, {1, 0.04, 0.04}}
      : shape == "long" ? List<V3>{{0, 0.86, 0.8}, {0.08, 0.98, 0.96}, {0.3, 1, 1}, {0.6, 0.92, 0.94}, {0.83, 0.71, 0.76}, {0.94, 0.48, 0.52}, {0.987, 0.24, 0.26}, {1, 0.04, 0.05}}
      : List<V3>{{0, 0.7, 0.66}, {0.09, 0.93, 0.9}, {0.32, 1, 1}, {0.58, 0.95, 0.94}, {0.8, 0.73, 0.75}, {0.93, 0.46, 0.48}, {0.985, 0.23, 0.24}, {1, 0.04, 0.04}};
    const double legs = 0.86 * b["legs"], up = (legs - 1) * 0.15 * 0.8;
    return Plan{wide, dome, long_, th, h, z0, z1, front, hz, legs, up, {.keys = mapped(prof, [&](const V3& p) { return V3{lerp(z1 + 0.012, z0, p[0]), p[1] * wide, p[2] * dome}; }), .rim = {RIM + up, RIM + up - 0.012}}, prof[0][2], 0.047 * b["eyes"] * (1 + 0.12 * t.toon) * sqrt(h)};
  });
}
/** Its left jaw, if it is an antler: from the hinge, out, and in again to the point. */
List<V3> antler(const Traits& t) {
  const Plan& m = plan(t);
  const double g = t.body["horns"], o = 0.2, h = m.h;
  return mapped(List<V3>{{0.042, 0, 0.115}, {0.1, 0.012, 0.17}, {0.135, 0.055, 0.265}, {0.108, 0.115, 0.355}, {0.056, 0.155, 0.4}}, [&](const V3& p, int i) {
    return V3{(0.042 + (p[0] - 0.042) * g) * h, o + (p[1] - 0.01) * h * g + 0.0, m.hz + (0.115 + (p[2] - 0.115) * (i ? g : 1)) * h};
  });
}
CrawlerJoints bones(const Traits& t) {
  const Plan& m = plan(t);
  const double wide = m.wide, h = m.h, hz = m.hz, z0 = m.z0, eye = m.eye, f = t.body["feelers"];
  const Str &way = t.options["feelers"], &nose = t.options["nose"];
  const bool antlers = t.options["jaws"] == "antlers", snout = nose == "snout", shovel = nose == "shovel";
  const auto H = [&](double x, double y, double z) { return V3{x * h, 0.2 + y * h, hz + z * h}; };
  const double ex = snout ? 0.05 : shovel ? 0.075 : 0.068;
  const List<V3> jaws = antlers ? List<V3>{antler(t)[0], antler(t)[4]} : snout ? List<V3>{H(0.016, -0.09, 0.27), H(0.008, -0.11, 0.3)} : List<V3>{H(0.05, -0.025, 0.115), H(0.012, -0.05, 0.17)};
  const bool low = shovel || t.options["horn"] != "none" || antlers;
  const V3 root = snout ? H(0.022, -0.035, 0.19) : antlers ? H(0.112, -0.004, 0.055) : low ? H(0.088, -0.022, 0.075) : H(0.036, 0.05, 0.035);
  // short with a club, long and swept back, bent at an elbow
  const List<V3> fl = way == "long" ? List<V3>{{0, 0, 0}, {0.14, 0.12, 0.1}, {0.34, 0.24, -0.04}, {0.48, 0.22, -0.42}, {0.5, 0.06, -0.86}}
    : way == "elbow" ? List<V3>{{0, 0, 0}, {0.11, 0.05, 0.0}, {0.15, 0.02, 0.09}}
    : low ? List<V3>{{0, 0, 0}, {0.07, 0.012, 0.03}, {0.12, -0.005, 0.085}}
    : List<V3>{{0, 0, 0}, {0.05, 0.075, 0.045}, {0.105, 0.09, 0.115}};
  const double hip = min(0.125, wide * 0.74);
  return {
    .body = {0.19, -0.05}, .chest = YZ{0.195, 0.05}, .head = {0.2, hz},
    .abdomen = {{0.18, -0.1}, {0.172, z0 + 0.03}},
    .eye = {ex * h + eye * 0.12, 0.2 + (shovel ? 0.045 : 0.032) * h, hz + (shovel ? 0.055 : 0.08) * h},
    .jaws = jaws,
    .palps = snout ? List<V3>{} : List<V3>{H(0.026, -0.045, 0.12), H(0.036, -0.075, 0.16), H(0.028, -0.095, 0.185)},
    .feelers = mapped(fl, [&](const V3& p) { return V3{root[0] + p[0] * f, root[1] + p[1] * f, root[2] + p[2] * f}; }),
    .legs = {
      {.hip = {hip * 0.92, 0.15, lerp(0.05, m.front, 0.45)}, .way = 42, .knee = {0.12, 0.255}, .ankle = {0.245, 0.07}, .foot = 0.35, .toe = 8, .on = "Chest"},
      {.hip = {hip, 0.15, -0.02}, .way = -2, .knee = {0.13, 0.26}, .ankle = {0.26, 0.07}, .foot = 0.37},
      {.hip = {hip, 0.15, -0.115}, .way = -42, .knee = {0.15, 0.27}, .ankle = {0.3, 0.075}, .foot = 0.425, .toe = -6},
    },
    .cases = V3{wide * 0.5, RIM + 0.045, 0.035},
    .wings = {{{wide * 0.42, RIM + 0.004, 0.02}, {wide * 0.5, RIM + 0.004, -0.15}, {wide * 0.52, RIM + 0.002, z0 + 0.09}}},
    .mouth = snout ? YZ{0.2 - 0.1 * h, hz + 0.28 * h} : YZ{0.2 - 0.04 * h, hz + 0.15 * h},
  };
}

/** What is there in one clip only is modelled so many times too small, out of sight inside it. */
constexpr double BALL = 25, HALO = 20;
/** The ball it rolls: how thick by the length of its legs, so that it goes round once in eight strides. */
double rolled(const Traits& t) { return 1.66 * (0.138 + plan(t).up); }
/** Where its ball lies behind it. */
double ballAt(const Traits& t) { return plan(t).z0 + 0.01 - rolled(t) * 0.74; }
/** The same, for the clip that rolls it (kept by the skeleton). */
struct Load { double thick, at; };

// ---- its clips ---------------------------------------------------------------------------------------------------------------------------------
using A = ClipContext;
OwnClips clips() {
  constexpr auto clip = clipOf;
  return {
    {"Call", clip("Creak", "voice", 1.9, false, [](APose& p, double t) {
      // the hind body rubbed against the wing cases: a short rasp and a long one
      const double k = max(hold(t, 0.12, 0.24, 0.5, 0.62), hold(t, 0.78, 0.9, 1.42, 1.58)), up = hold(t, 0, 0.2, 1.5, 1.85), v = wave(t * 7);
      p.up += 7 * up;
      p.y += 0.1 * up + 0.02 * k * v;
      tail(p, {.up = k * (-5 + 6 * v)});
      cases(p, 0.1 * up + 0.05 * k * v);
      jaws(p, 0.35 * k);
      gaze(p, {.up = 6 * up, .left = 5 * k * v * 0.4});
      feel(p, {.up = 12 * up, .out = 10 * up, .wave = 5 * k, .at = t * 3.5});
      palps(p, {.up = 16 * k});
      p.blink(0.55 * k);
    }, {.marks = {{"call", 0.2}}})},
    {"RollBall", clip("Roll its ball", "tricks", "walk", true, [](APose& p, double t, double u, const A& a) {
      // on its front legs, backward and head down, with its hind feet walking up the ball
      // (`t` goes from 0 to 1 over all of it, `u` over each stride)
      const Load& ball = *p.skel.kept.find<Load>();
      const double q = t * 8, R = ball.thick, zb = ball.at;
      go(p, a, "walk", 1 - u, {.much = 0.767});
      p.up -= 24 + 1.5 * wave(q);
      p.y += 0.22 + 0.04 * wave(q * 2);
      p.roll += 3 * wave(q);
      show(p, "Ball", BALL);
      p.turn("Roll", -360 * t);
      for (const int g : {1, -1}) {
        const Str id = g > 0 ? "L3" : "R3";
        const double d = g > 0 ? 0 : 0.5, f = q + d - floor(q + d), back = ramp(f, 0.62, 1), up = lerp(28 + 27 * min(1.0, f / 0.62), 28, back) / 57.3, off = R * (1 + 0.16 * sin(PI * back)) + 0.014, c = cos(0.36);
        const LegDef& leg = *std::find_if(p.skel.legs.begin(), p.skel.legs.end(), [&](const LegDef& l) { return l.id == id; });
        const Vec3& r = p.skel.where(leg.toe);
        LegPose& pose = *p.legs.find(id);
        pose.out = pose.up = pose.ahead = pose.tip = 0;
        p.shift(id, {.out = (sin(0.36) * off - r.x * g) / a.L, .up = (R + sin(up) * c * off - r.y) / a.L, .ahead = (zb + cos(up) * c * off - r.z) / a.L});
      }
      gaze(p, {.up = 14, .left = 9 * wave(t)}, 0.8);
      feel(p, {.up = 8, .wave = 6, .at = q});
      tail(p, {.up = 4 * wave(q)});
      p.blink(blinks(t * 3.2, 0.7, 2.3));
    }, {.strides = 8, .speed = -0.767})},
    {"Duel", clip("Wrestle", "fight", 3, false, [](APose& p, double t) {
      // down and forward, got hold of it, strains against it, and up and over with it
      const double low = hold(t, 0, 0.36, 1.6, 1.82), grip = hold(t, 0.62, 0.7, 1.95, 2.1), strain = hold(t, 0.72, 0.9, 1.5, 1.72), toss = hold(t, 1.7, 1.96, 2.12, 2.7), v = wave(t * 2.1);
      p.up += -13 * low + 24 * toss;
      p.y += -0.18 * low + 0.34 * toss;
      p.z += -0.18 * hold(t, 0.04, 0.36, 0.42, 0.76) + 0.32 * hold(t, 0.42, 0.82, 1.6, 2.6) + 0.13 * strain * v;
      p.x += 0.1 * strain * wave(t * 1.05);
      p.roll += 5 * strain * wave(t * 1.05 + 0.2) - 13 * toss;
      p.left += 4 * strain * v + 16 * toss;
      gaze(p, {.up = 14 * hold(t, 0.1, 0.36, 0.5, 0.66) - 10 * strain + 24 * toss, .left = 20 * toss, .tilt = 8 * strain * wave(t * 1.05)}, 0.5);
      jaws(p, max(0.0, 1.05 * hold(t, 0.12, 0.4, 0.6, 0.68) + 0.16 * grip + 0.05 * strain * wave(t * 9) + 0.8 * hold(t, 1.94, 2.05, 2.2, 2.6)));
      feel(p, {.up = -8 * low, .out = 18 * max(low, toss), .curl = -10 * low});
      palps(p, {.up = 14 * strain});
      tail(p, {.up = 8 * low - 6 * toss});
      cases(p, 0.12 * strain + 0.1 * strain * max(0.0, v) + 0.2 * toss);
      breathe(p, t * 2.6, strain);
      p.blink(max(0.45 * strain, 0.8 * hold(t, 0.56, 0.62, 0.66, 0.74), blinks(t, 2.45)));
    }, {.marks = {{"bite", 0.68}, {"throw", 1.95}}})},
    {"Upset", clip("Lie on its back and row", "tricks", 5, false, [](APose& p, double t, double, const A& a) {
      // over it goes; it rows, it rocks, and in the end it levers itself up with its wing cases
      const double k = keys(t, {{0.16, 0}, {0.8, 0.46}, {1.42, 1.03}, {1.54, 0.985}, {1.66, 1}, {3.05, 1}, {3.25, 1.04}, {3.8, 0.54}, {4.38, 0.02}, {4.6, 0}}), down = clamp(k, 0, 1), row = hold(t, 0.14, 0.5, 4.0, 4.4), rock = hold(t, 1.55, 1.9, 2.9, 3.2), lever = hold(t, 2.65, 3, 3.3, 3.8);
      onBack(p, a, max(0.0, k), -1, smoothstep(0.3, 1, k));
      p.y += ((0.24 * longOf(p.skel, "L2")) / a.L) * sin(PI * down);
      p.roll += 9 * rock * wave(t * 1.15);
      p.up += 5 * rock * wave(t * 1.15 + 0.3);
      const List<Str> ids = legIds(p, "W");
      for (int i = 0; i < int(ids.size()); i++) {
        const Str& id = ids[i];
        const int side = id[0] == 'L' ? 1 : -1;
        const double w = V3{48, -4, -48}[id[1] - '1'], f = t * 1.9 + i * 0.37;
        point(p, id, row, {.way = w + 20 * wave(f), .up = lerp(-4, -38, down) + 20 * down * wave(f + 0.25) + 6 * side * rock * wave(t * 1.15), .far = 0.8 + 0.1 * wave(f + 0.1)});
      }
      cases(p, 0.5 * lever + 0.06 * rock * max(0.0, wave(t * 1.15)));
      wings(p, 0.35 * lever, 0);
      gaze(p, {.up = -8 * row, .left = 14 * rock * wave(t * 0.57), .tilt = 8 * rock * wave(t * 1.15)}, 0.9);
      feel(p, {.up = -10 * row, .out = 12 * row, .wave = 8 * row, .at = t * 2});
      jaws(p, 0.3 * rock * max(0.0, wave(t * 1.15)));
      tail(p, {.up = 6 * rock * wave(t * 1.15)});
      p.blink(max(hold(t, 1.2, 1.34, 1.5, 1.65), blinks(t, 2.3, 2.45, 4.7)));
    }, {.tempo = false, .marks = {{"fall", 1.4}}})},
    {"Flash", clip("Signal with its light", "voice", 3.4, true, [](APose& p, double t, double u) {
      // short, short, long; between them the lamp is out
      const double on = max(hold(t, 0.45, 0.53, 0.68, 0.84), hold(t, 0.98, 1.06, 1.2, 1.38), hold(t, 1.62, 1.78, 2.3, 2.75));
      p.up -= 15;
      p.y += 0.24 + 0.05 * on;
      tail(p, {.up = 3 * on - 3, .left = 6 * wave(u)});
      show(p, "Lamp", lerp(0.55, 1.06, on));
      show(p, "Halo", max(0.5, HALO * on));
      cases(p, 0.1 + 0.05 * on);
      gaze(p, {.up = 12, .left = 16 * hold(t, 2.4, 2.55, 2.8, 2.95) - 14 * hold(t, 2.95, 3.05, 3.15, 3.3)}, 0.9);
      feel(p, {.up = 10, .out = 6, .wave = 5, .at = u * 3});
      fidget(p, u, 2, 0.4);
      breathe(p, u * 3, 0.6);
      p.blink(blinks(t, 1.45, 2.95));
    }, {.tempo = false})},
  };
}

// ---- what it wears -----------------------------------------------------------------------------------------------------------------------------
Mat4 basis(const Vec3& x, const Vec3& y, const Vec3& z, const Vec3& at) { return Mat4().makeBasis(x, y, z).setPosition(at); }
template <class F> List<Vec3> hoop(int n, F f) { return filled(n, [&](int i) { return f((double(i) / n) * TAU); }); }
/** A buckle on a strap, where one of its points is. */
void buckle(Kit& k, const RingPoint& at, double w, std::string_view channel) {
  const Vec3 z = Vec3(0, 0, 1).addScaledVector(at.n, -at.n.z).normalize(), x = Vec3().crossVectors(at.n, z).normalize();
  const auto q = [&](double u, double v) { return at.p.clone().addScaledVector(at.n, w * 0.12).addScaledVector(x, u * w * 0.55).addScaledVector(z, v * w * 0.9); };
  const Skin s = k.trunkAt(at.p);
  k.cord(channel, {q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)}, w * 0.13, s, {.closed = true, .cols = 6, .caps = false});
  k.cord(channel, {q(-1, 0), q(0, 0.05), q(1.15, 0)}, w * 0.09, s, {.cols = 5});
}

void helmet(Kit& k) {
  const Anchor a = k.need("hat");
  const double r = min(a.r * 0.78, 0.092);
  const Skin s = k.on(a.bone);
  const Mat4 m = k.stand("hat", {.up = -r * 0.42, .ahead = -r * 0.32, .tilt = -7});
  const auto P = [&](double x, double y, double z) { return Vec3(x * r, y * r, z * r).applyMatrix4(m); };
  const auto d = [&](double x, double y, double z) { return Vec3(x, y, z).transformDirection(m); };
  const auto on = [&](double q, double w, double o = 1) { return P(sin(q) * cos(w) * o, 0.1 + sin(w) * 1.06 * o, cos(q) * cos(w) * 1.16 * o); };
  const auto same = [&] { return s; };
  // the skull of it, with a flange that sweeps out over the neck
  sheet(k.sink("steel"), 14, 28, [&](double u, double v, Vec3& out) { out = on(u * TAU, lerp(-0.12, 1.5707, v)); }, same, [&](const Vec3& p) { return p.clone().sub(P(0, 0.1, 0)); }, true);
  for (const int g : {1, -1}) sheet(k.sink("steel"), 5, 20, [&](double u, double v, Vec3& out) {
    const double q = lerp(0.42, TAU - 0.42, u), back = 0.5 - 0.5 * cos(q);
    out = P(sin(q) * (0.98 + v * 0.34), 0.0 - v * (0.1 + 0.3 * back) + 0.02 * g, cos(q) * (1.14 + v * (0.24 + 0.42 * back)));
  }, same, d(0, g, 0));
  const List<Vec3> rim = filled(19, [&](int i) { const double q = lerp(0.42, TAU - 0.42, i / 18.0), back = 0.5 - 0.5 * cos(q); return P(sin(q) * 1.32, -0.1 - 0.3 * back, cos(q) * (1.38 + 0.42 * back)); });
  k.cord("brass", rim, r * 0.05, s, {.cols = 6});
  k.cord("brass", hoop(26, [&](double q) { return on(q, -0.06, 1.015); }), r * 0.055, s, {.closed = true, .cols = 6, .caps = false});
  for (int i = 1; i < 12; i++) if (i != 6) k.bead("brass", on((i / 12.0) * TAU, 0.13, 1.01), r * 0.055, s, {.rows = 4, .cols = 6});
  // the comb, and the plume in its holder behind
  k.cord("steel", {on(0, 0.42, 1.05), on(0, 0.8, 1.05), on(0, 1.2, 1.05), on(0, 1.57, 1.05), on(PI, 1.2, 1.05), on(PI, 0.8, 1.05), on(PI, 0.4, 1.05)}, Girth(r * 0.045, r * 0.16), s, {.cols = 8, .up = d(1, 0, 0)});
  const Vec3 root = on(0, 1.52, 1.1);
  const auto from = [&](double y, double z, double x) { return root.clone().add(d(0, 1, 0).multiplyScalar(y * r).add(d(0, 0, 1).multiplyScalar(z * r)).add(d(1, 0, 0).multiplyScalar(x * r))); };
  k.cord("brass", {from(-0.12, 0, 0), from(0.12, 0, 0), from(0.24, -0.02, 0)}, r * 0.13, s, {.cols = 10});
  // (feathers up out of it, each row leaning farther back, their ends hanging over)
  for (int i = 0; i < 12; i++) {
    const int g = i % 3 - 1, f = i / 3;
    const double w = 0.1 + 0.07 * f;
    k.spike("plume", {from(0.16, 0, 0), from(0.75 - 0.08 * f, 0.16 - 0.26 * f, 0.7 * w * g), from(1.12 - 0.17 * f, -0.12 - 0.42 * f, 1.5 * w * g), from(0.92 - 0.24 * f, -0.52 - 0.42 * f, 2.2 * w * g)}, r * 0.17, s, {.tip = 0.3, .cols = 7, .steps = 7});
  }
  // a horn wants the room the visor would have
  if (k.opt("horn") != "none") return;
  const auto hinge = [&](int g) { return on(g * 1.45, 0.34, 1.06); };
  const auto vis = [&](double u, double v, double o = 0) {
    const double q = (u * 2 - 1) * 1.45, w = 0.42 + v * 0.62 * pow(cos(q * 0.72), 0.8), beak = 0.26 * exp(-pow(q / 0.42, 2)) * sin(PI * clamp(v * 0.8 + 0.1, 0, 1));
    return on(q, w, 1.12 + beak + o);
  };
  for (const int g : {1, -1}) sheet(k.sink("steel"), 7, 24, [&](double u, double v, Vec3& out) { out = vis(u, v, 0.018 * g); }, same, [&](const Vec3& p) { return p.clone().sub(P(0, 0.1, 0)).multiplyScalar(g); });
  for (const int v : {0, 1}) k.cord("brass", filled(21, [&](int i) { return vis(i / 20.0, v); }), r * 0.042, s, {.cols = 6});
  for (const double v : {0.36, 0.62}) for (const int g : {1, -1}) k.cord("slot", mapped(List<double>{0.56, 0.64, 0.73}, [&](double u) { return vis(g > 0 ? u : 1 - u, v, 0.022); }), Girth(r * 0.012, r * 0.045), s, {.cols = 5});
  for (const int g : {1, -1}) k.bead("brass", hinge(g), {r * 0.1, r * 0.14, r * 0.14}, s, {.rows = 6, .cols = 10});
}

void goggles(Kit& k) {
  const V3 e = crawlerOf(k.skel).joints.eye;
  const double r = plan(k.traits).eye;
  const Skin s = k.on("Head");
  const Vec3 D = Vec3(0.6, 0.16, 1).normalize();
  List<Vec3> ends;
  for (const int g : {1, -1}) {
    const Vec3 c(e[0] * g, e[1], e[2]), z(D.x * g, D.y, D.z), x = Vec3(0, 1, 0).cross(z).normalize(), y = Vec3().crossVectors(z, x);
    const auto at = [&](double q, double R, double f) { return c.clone().addScaledVector(x, cos(q) * R * r).addScaledVector(y, sin(q) * R * r).addScaledVector(z, f * r); };
    const auto ring = [&](std::string_view channel, double R, double f, double w) { k.cord(channel, hoop(22, [&](double q) { return at(q, R, f); }), r * w, s, {.closed = true, .cols = 7, .caps = false}); };
    ring("pad", 1.06, 0.2, 0.17);
    ring("pad", 1.05, 0.42, 0.13);
    lathe(k.sink("rim"), {{r * 0.98, r * 0.44}, {r * 1.17, r * 0.46}, {r * 1.18, r * 0.72}, {r * 1.08, r * 0.78}, {r * 0.96, r * 0.76}, {r * 0.95, r * 0.5}}, basis(x, z, y, c), s, {.cols = 24});
    for (int i = 0; i < 6; i++) k.bead("pad", at((i / 6.0) * TAU + 0.5, 1.18, 0.6), r * 0.055, s, {.rows = 4, .cols = 6});
    ends.push_back(at(g > 0 ? 0 : PI, 1.17, 0.5));
    const Vec3 inner = at(g > 0 ? PI : 0, 1.12, 0.6);
    if (g > 0) k.cord("strap", {inner, Vec3(0, inner.y + r * 0.12, inner.z + r * 0.1), inner.clone().setX(-inner.x)}, Girth(r * 0.08, r * 0.16), s, {.cols = 7, .up = Vec3(0, 0.3, 1)});
  }
  // the strap, over the head behind the eyes
  constexpr int n = 15;
  const double back = k.j("Head")[2] - 0.01;
  const Vec3 top = k.flesh.hit({0, k.j("Head")[1], back}, {0, 1, 0}).value_or(Vec3(0, e[1] + r, back));
  const List<Vec3> pts = filled(n, [&](int i) {
    const double u = double(i) / (n - 1), q = PI * u, f = sin(q);
    const Vec3 p(cos(q) * abs(ends[0].x) * 1.02, lerp(ends[0].y, top.y + r * 0.1, pow(f, 0.7)), lerp(ends[0].z, back, pow(f, 0.55)));
    Onto on = k.flesh.onto(p);
    const double v = p.clone().sub(on.p).dot(on.n);
    return v < r * 0.1 ? on.p.addScaledVector(on.n, r * 0.1) : p;
  });
  k.cord("strap", pts, Girth(r * 0.07, r * 0.2), s, {.cols = 8, .up = Vec3(0, 1, -0.2)});
  const Vec3 b = pts[10], t = pts[11].clone().sub(pts[9]).normalize(), up = Vec3(0, 1, 0).addScaledVector(t, -t.y).normalize(), w = Vec3().crossVectors(t, up).normalize();
  const auto q = [&](double u, double v) { return b.clone().addScaledVector(up, r * 0.11).addScaledVector(t, u * r * 0.2).addScaledVector(w, v * r * 0.27); };
  k.cord("rim", {q(-1, -1), q(1, -1), q(1, 1), q(-1, 1)}, r * 0.05, s, {.closed = true, .cols = 5, .caps = false});
  k.cord("rim", {q(-1, 0), q(0, 0), q(1.2, 0)}, r * 0.04, s, {.cols = 5});
}

void lantern(Kit& k) {
  const Anchor g = k.need("girth"), a = k.need("saddle");
  const double r = clamp(g.r, 0.11, 0.17), t = r * 0.055;
  const Skin s = k.on(a.bone);
  const auto P = [&](double x, double y, double z) { return a.at.clone().add(Vec3(x * r, y * r, z * r)); };
  const List<RingPoint> ring = k.strap("strap", g.at, {0, 0, 1}, {.wide = r * 0.24, .thick = t, .round = true, .skin = k.trunkAt});
  buckle(k, ring[toInt(round(ring.size() * 0.14))], r * 0.17, "brass");
  // the stick stands in a socket on the strap and bends over its head
  lathe(k.sink("iron"), {{r * 0.34, -r * 0.03}, {r * 0.3, r * 0.06}, {r * 0.14, r * 0.1}, {r * 0.13, r * 0.34}, {r * 0.09, r * 0.35}}, basis(Vec3(1, 0, 0), a.up, Vec3().crossVectors(Vec3(1, 0, 0), a.up), a.at), s, {.cols = 14});
  k.cord("stick", {P(0, 0.05, 0), P(0, 0.9, -0.16), P(0, 1.62, 0.06), P(0, 1.96, 0.62), P(0, 1.86, 1.2), P(0, 1.62, 1.42), P(0, 1.56, 1.24)}, r * 0.062, s, {.cols = 8});
  for (const Vec3& knot : {P(0, 0.66, -0.12), P(0, 1.78, 0.25)}) k.bead("stick", knot, r * 0.095, s, {.rows = 5, .cols = 8});
  const Vec3 h = P(0, 1.36, 1.44);
  const auto m = [&](double y) { return h.clone().add(Vec3(0, -y * r, 0)); };
  const auto turn = [&](std::string_view channel, const List<V2>& prof) { lathe(k.sink(channel), turned(mapped(prof, [&](const V2& e) { return V2{e[0] * r, e[1] * r}; })), Mat4().setPosition(m(0.62)), s, {.cols = 16}); };
  k.cord("iron", hoop(12, [&](double q) { return P(0, 1.62, 1.42).add(Vec3(sin(q) * r * 0.02, -r * 0.1 + cos(q) * r * 0.12, sin(q) * r * 0.1)); }), r * 0.028, s, {.closed = true, .cols = 5, .caps = false});
  turn("iron", {{0.05, 0.62}, {0.1, 0.54}, {0.13, 0.42}, {0.34, 0.34}, {0.36, 0.29}, {0.24, 0.28}, {0.0005, 0.29}});
  turn("pane", {{0.2, 0.29}, {0.27, 0.16}, {0.27, -0.04}, {0.21, -0.16}});
  turn("iron", {{0.0005, -0.14}, {0.24, -0.15}, {0.33, -0.19}, {0.33, -0.27}, {0.26, -0.31}, {0.0005, -0.31}});
  for (int i = 0; i < 4; i++) {
    const double q = (i / 4.0) * TAU + 0.78;
    const auto c = [&](double R, double y) { return m(0.62).add(Vec3(cos(q) * R * r, y * r, sin(q) * R * r)); };
    k.cord("iron", {c(0.29, 0.31), c(0.31, 0.06), c(0.28, -0.18)}, r * 0.024, s, {.cols = 5});
  }
  k.spike("flame", {m(0.75), m(0.6), m(0.42)}, r * 0.12, s, {.tip = 0.2, .cols = 9});
}

void backpack(Kit& k) {
  const Anchor g = k.need("girth"), a = k.need("saddle");
  const double r = clamp(g.r, 0.11, 0.165), t = r * 0.055;
  const Skin s = k.on(a.bone);
  const Vec3 z = a.ahead.clone().addScaledVector(a.up, -a.ahead.dot(a.up)).normalize(), x = Vec3().crossVectors(a.up, z).normalize();
  const auto P = [&](double u, double v, double w) { return a.at.clone().addScaledVector(x, u * r).addScaledVector(a.up, v * r).addScaledVector(z, w * r); };
  const auto sq = [](double v, double e) { return sign(v) * pow(abs(v), e); };
  const auto sack = [&](std::string_view channel, const V3& c, const V3& w, int rows = 12, int cols = 20) {
    ball(k.sink(channel), basis(x, a.up, z, P(c[0], c[1], c[2])).multiply(Mat4().makeScale(w[0] * r, w[1] * r, w[2] * r)), s, {.rows = rows, .cols = cols, .warp = [&](Vec3& p) { p.x = sq(p.x, 0.55); p.y = sq(p.y, 0.6); p.z = sq(p.z, 0.6) * (1 - 0.12 * p.y); }});
  };
  sack("canvas", {0, 0.56, -0.06}, {0.62, 0.6, 0.36}, 14, 24);
  // the flap over it, hemmed, two straps with buckles down its back
  sack("flap", {0, 0.92, -0.08}, {0.67, 0.28, 0.41});
  for (const int e : {1, -1}) {
    k.cord("strap", {P(0.3 * e, 1.2, -0.02), P(0.3 * e, 1.16, -0.42), P(0.3 * e, 0.86, -0.54), P(0.3 * e, 0.42, -0.47)}, Girth(t * 0.4, r * 0.055), s, {.cols = 6, .up = z.clone().negate()});
    k.cord("brass", {P(0.21 * e, 0.6, -0.52), P(0.39 * e, 0.6, -0.52), P(0.39 * e, 0.45, -0.5), P(0.21 * e, 0.45, -0.5)}, r * 0.022, s, {.closed = true, .cols = 5, .caps = false});
    sack("canvas", {0.62 * e, 0.38, -0.06}, {0.2, 0.28, 0.24}, 8, 14);
    k.cord("flap", {P(0.79 * e, 0.5, 0.14), P(0.83 * e, 0.53, -0.06), P(0.79 * e, 0.5, -0.26)}, Girth(r * 0.03, r * 0.07), s, {.cols = 6, .up = x});
  }
  sack("canvas", {0, 0.3, -0.46}, {0.24, 0.2, 0.12}, 8, 14);
  // the blanket: rolled, its end a spiral, tied down twice
  const auto c = [&](double u, double q = 0, double R = 0) { return P(u, 1.38 + sin(q) * R, -0.06 + cos(q) * R); };
  lathe(k.sink("roll"), {{0.0005, -r * 0.8}, {r * 0.2, -r * 0.8}, {r * 0.235, -r * 0.76}, {r * 0.24, 0}, {r * 0.235, r * 0.76}, {r * 0.2, r * 0.8}, {0.0005, r * 0.8}}, basis(a.up, x, z.clone().negate(), c(0)), s, {.cols = 18});
  for (const int e : {1, -1}) k.cord("strap", filled(16, [&](int i) { return c(0.805 * e, i * 0.72, 0.03 + i * 0.0115); }), r * 0.012, s, {.cols = 4});
  for (const double e : {0.42, -0.42}) k.cord("strap", hoop(14, [&](double q) { return c(e, q, 0.25); }), Girth(r * 0.02, r * 0.045), s, {.closed = true, .cols = 6, .caps = false, .up = x});
  // round its forebody; and the mug on a hook
  const List<RingPoint> ring = k.strap("strap", g.at, {0, 0, 1}, {.wide = r * 0.2, .thick = t, .round = true, .skin = k.trunkAt});
  buckle(k, ring[toInt(round(ring.size() * 0.16))], r * 0.15, "brass");
  for (const int e : {1, -1}) k.cord("strap", {P(0.34 * e, 0.9, 0.3), P(0.4 * e, 0.55, 0.42), P(0.42 * e, 0.12, 0.3), P(0.46 * e, 0.0, 0.06)}, Girth(t * 0.4, r * 0.07), s, {.cols = 6, .up = z});
  lathe(k.sink("mug"), {{0.0005, -r * 0.13}, {r * 0.12, -r * 0.13}, {r * 0.14, -r * 0.1}, {r * 0.14, r * 0.12}, {r * 0.16, r * 0.14}, {r * 0.125, r * 0.13}, {r * 0.12, -r * 0.08}, {0.0005, -r * 0.09}}, basis(x, a.up, z, P(0.98, 0.24, 0.05)), s, {.cols = 14});
  k.cord("mug", {P(0.98, 0.33, 0.17), P(0.98, 0.31, 0.3), P(0.98, 0.18, 0.3), P(0.98, 0.15, 0.18)}, r * 0.025, s, {.cols = 5});
  k.cord("strap", {P(0.98, 0.33, 0.24), P(0.94, 0.5, 0.2), P(0.74, 0.62, 0.08)}, r * 0.025, s, {.cols = 5});
}

void boots(Kit& k) {
  // (a digger's front shins are shovels)
  const bool dig = k.opt("nose") == "shovel";
  sleeve(k, "boot", {.piece = 1, .from = 0.6, .to = 1, .off = 0.009, .rim = "rim", .n = 1, .legs = dig ? Opt<List<int>>({1, 2}) : std::nullopt});
  if (dig) sleeve(k, "boot", {.piece = 1, .from = 0.55, .to = 1, .off = 0.02, .rim = "rim", .n = 1, .legs = List<int>{0}});
  for (int i = 0; i < int(crawlerOf(k.skel).joints.legs.size()); i++) k.sides([&](int sg, const Str& side) {
    const Str n = std::to_string(i + 1);
    const Vec3 a = k.skel.where(side + "Foot" + n), b = k.skel.where(side + "Tip" + n);
    const Skin s = k.on(side + "Foot" + n);
    Vec3 z = b.clone().sub(a);
    const double len = z.length();
    z.normalize();
    const Vec3 y = Vec3(0, 1, 0).addScaledVector(z, -z.y).normalize(), x = Vec3().crossVectors(y, z);
    const double r = 0.031 * sqrt(k.b("stout"));
    const Vec3 c = a.clone().lerp(b, 0.56).addScaledVector(y, r * 0.24);
    // the foot of it, blunt and high in the toe, on a sole with a heel
    const auto foot = [&](std::string_view channel, double w, double top, double low, double l) {
      ball(k.sink(channel), basis(x, y, z, c).multiply(Mat4().makeScale(r * w, r, len * l)), s, {.rows = 12, .cols = 16, .warp = [&](Vec3& p) {
        const double blunt = sqrt(max(0.0, 1 - p.z * p.z)), f = blunt > 1e-4 ? pow(blunt, 0.5) / blunt : 1;
        p.x *= f * (1 + 0.16 * p.z);
        p.y = clamp(p.y * f * 1.05, low, top);
      }});
    };
    foot("boot", 1.02, 1.05, -0.62, 0.69);
    foot("rim", 1.13, -0.5, -0.86, 0.72);
    const LegWide w = legWide(k, i, 1, 0.97);
    const double e = w.r + (dig && !i ? 0.0195 : 0.0088);
    k.bead("boot", Vec3(w.at.x * sg, w.at.y, w.at.z), e, s, {.rows = 10, .cols = 16});
    k.bead("rim", c.clone().addScaledVector(z, -len * 0.4).addScaledVector(y, -r * 0.92), {r * 0.72, r * 0.24, r * 0.6}, s, {.rows = 5, .cols = 10});
  });
}

List<WearDef> wardrobe() {
  return {
    {.id = "beetle-helmet", .label = "Knight's helmet", .about = "Hammered steel with brass edges, the visor pushed up, and a red plume. It takes the whole business very seriously.", .slot = "head",
     .channels = {{"steel", {"metal", "#aab3ba"}}, {"brass", {"metal", "#d1a13d"}}, {"slot", {"plastic", "#1d1b22"}}, {"plume", {"cloth", "#c4302b"}}}, .build = helmet},
    {.id = "beetle-goggles", .label = "Flying goggles", .about = "Brass rims padded with leather, on a strap with a buckle. Nobody flies with their eyes open otherwise.", .slot = "face",
     .channels = {{"rim", {"metal", "#c08a34"}}, {"pad", {"leather", "#4a2f22"}}, {"strap", {"leather", "#7a4a2c"}}, {"shine", {"glass", "#dff2ff", 0.3}}}, .build = goggles},
    {.id = "beetle-lantern", .label = "Lantern on a crook", .about = "A storm lantern that hangs out in front on a bent stick, for going home late.", .slot = "back",
     .channels = {{"stick", {"leather", "#8a5a34"}}, {"iron", {"metal", "#4b4a52"}}, {"pane", {"glass", "#ffd98a", 0.42}}, {"flame", {"glow", "#ffc24a"}}, {"strap", {"leather", "#5a3826"}}, {"brass", {"metal", "#c99a3c"}}}, .build = lantern},
    {.id = "beetle-backpack", .label = "Backpack and bedroll", .about = "A canvas pack with a flap and a pocket, a blanket rolled up on top and a tin mug that rattles.", .slot = "back",
     .channels = {{"canvas", {"cloth", "#7f8a4e"}}, {"flap", {"cloth", "#6b743f"}}, {"strap", {"leather", "#6f4227"}}, {"brass", {"metal", "#d1a13d"}}, {"roll", {"check", "#b8452f"}}, {"mug", {"metal", "#dfe4e2"}}}, .build = backpack},
    {.id = "beetle-boots", .label = "Six rubber boots", .about = "Yellow, with a grey rim, for puddles. Getting them on takes most of the morning.", .slot = "feet",
     .channels = {{"boot", {"rubber", "#e8b52e"}}, {"rim", {"rubber", "#5b6670"}}}, .build = boots},
  };
}

// ---- the four a species is made of: its bones, its body, its coat, and whatever else is on it ---------------------------------------------------
Skel skeleton(const Traits& t) {
  const Plan& m = plan(t);
  Skel s = crawler(onLegs(bones(t), m.legs), {.head = 0.62, .jaw = t.options["jaws"] == "antlers" ? V3{0, 24, 0} : V3{0, 34, 0}, .wings = {{.open = {0, -84, 0}, .tip = V3{0, 0, 0}, .beat = {52, 34}, .grow = 1.9}}, .air = 22});
  const V3 c = s.j("Body");
  s.kept.set<Load>({rolled(t), ballAt(t)});
  s.bone("Ball", "Tow", c).bone("Roll", "Ball", {0, c[1] + (rolled(t) - c[1]) / BALL, c[2] + (ballAt(t) - c[2]) / BALL});
  if (t.options["lamp"] == "lit") s.bone("Lamp", "Abdomen", {0, 0.162 + m.up, m.z0 + 0.05}).bone("Halo", "Abdomen", {0, 0.162 + m.up, m.z0 + 0.05});
  return s;
}

void flesh(Kit& k) {
  Flesh& f = k.flesh;
  const Traits& t = k.traits;
  const Plan& m = plan(t);
  const double wide = m.wide, dome = m.dome, z0 = m.z0, z1 = m.z1, front = m.front, hz = m.hz, h = m.h, th = m.th, up = m.up, eye = m.eye, rise = m.y0, y0 = 0.2 + up, g = k.b("horns");
  const CrawlerJoints& J = crawlerOf(k.skel).joints;
  const auto H = [&](double x, double y, double z) { return V3{x * h, 0.2 + up + y * h, hz + z * h}; };
  const Str nose = k.opt("nose"), horn = k.opt("horn");
  const bool lamp = k.opt("lamp") == "lit", snout = nose == "snout", shovel = nose == "shovel";
  f.cell = 0.0112;
  // under the cases: what carries the legs, and the soft hind body in its rings
  f.tube({.part = "belly", .bones = {"Body", "Abdomen"}, .keys = {
    {{0, y0 - 0.028, z1 + 0.03}, {wide * 0.76, max(0.03, dome * rise * 0.86), 0.05}},
    {{0, y0 - 0.03, lerp(z1, z0, 0.2)}, {wide * 0.84, dome * 0.62 + 0.02, 0.062}},
    {{0, y0 - 0.03, lerp(z1, z0, 0.45)}, {wide * 0.86, dome * 0.5 + 0.02, 0.064}},
    {{0, y0 - 0.032, lerp(z1, z0, 0.75)}, {wide * 0.68, dome * 0.32 + 0.02, 0.05}},
    {{0, y0 - 0.034, z0 + (lamp ? -0.02 : 0.05)}, {wide * (lamp ? 0.38 : 0.3), 0.028, 0.032}},
  }, .k = 0.012, .e = 2.2, .cap = 0.5});
  for (const double v : {0.3, 0.44, 0.57, 0.7, 0.83}) {
    const double z = lerp(z1, z0, v), w = wide * 1.05, q = dome * (0.75 - 0.5 * v);
    f.crease({{0, y0 + q, z}, {-w * 0.6, y0 + q * 0.75, z}, {-w, y0 - 0.03, z}, {-w * 0.6, y0 - 0.09, z - 0.008}, {0, y0 - 0.105, z - 0.012}, {w * 0.6, y0 - 0.09, z - 0.008}, {w, y0 - 0.03, z}, {w * 0.6, y0 + q * 0.75, z}, {0, y0 + q, z}}, 0.008, 0.008, "belly");
  }
  // the forebody, one plate from edge to edge, with a rim
  const double cw = wide * min(1.02, 0.86 + 0.12 * th), ch = 0.115 * sqrt(th) * lerp(1, k.b("dome"), 0.55);
  f.tube({.part = "chest", .bones = {"Chest"}, .keys = {
    {{0, y0 - 0.006, z1 + 0.018}, {cw * 0.9, ch * 0.9, 0.05}},
    {{0, y0 - 0.004, lerp(z1, front, 0.45)}, {cw, ch, 0.06}},
    {{0, y0 - 0.004, lerp(z1, front, 0.85)}, {cw * 0.8, ch * 0.78, 0.055}},
    {{0, y0, front + 0.004}, {cw * 0.58, ch * 0.5, 0.045}},
  }, .k = 0.012, .e = 2.35, .cap = 0.35});
  f.crease({{-cw * 0.62, y0 + ch * 0.68, front - 0.018}, {0, y0 + ch * 0.78, front - 0.03}, {cw * 0.62, y0 + ch * 0.68, front - 0.018}}, 0.009, 0.009, "chest");
  f.crease({{0, y0 + ch * 1.02, z1 + 0.03}, {0, y0 + ch * 0.95, front - 0.05}}, 0.008, 0.006, "chest");
  // the head
  if (shovel) f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {H(0, 0.0, -0.02), {0.085 * h, 0.05 * h, 0.05 * h}},
    {H(0, 0.004, 0.06), {0.112 * h, 0.045 * h, 0.036 * h}},
    {H(0, -0.016, 0.12), {0.108 * h, 0.022 * h, 0.018 * h}},
    {H(0, -0.024, 0.15), {0.07 * h, 0.012 * h, 0.012 * h}},
  }, .k = 0.012, .e = 2.5, .cap = 0.4});
  else f.tube({.part = "head", .bones = {"Head"}, .keys = {
    {H(0, 0, -0.03), {0.078 * h, 0.055 * h, 0.05 * h}},
    {H(0, 0.008, 0.05), {0.092 * h, 0.062 * h, 0.052 * h}},
    {H(0, -0.002, 0.105), {0.066 * h, 0.046 * h, 0.042 * h}},
  }, .k = 0.012, .e = 2.25, .cap = 0.8});
  if (shovel) for (const V3& tooth : {V3{0.088, 0.13, 40}, V3{0.056, 0.152, 62}, V3{0.02, 0.164, 82}}) f.both([&] {
    const double x = tooth[0], z = tooth[1], a = tooth[2];
    f.tube({.part = "head", .bones = {"Head"}, .keys = {
      {H(x - 0.006, -0.022, z - 0.022), {0.016 * h, 0.012 * h}},
      {H(x + cos((a * PI) / 180) * 0.022, -0.024, z + sin((a * PI) / 180) * 0.022), 0.0075 * h},
    }, .k = 0.006});
  });
  if (snout) f.tube({.part = "snout", .bones = {"Head"}, .keys = {
    {H(0, 0.0, 0.08), 0.04 * h},
    {H(0, -0.02, 0.16), thick(k, 0.025 * h)},
    {H(0, -0.06, 0.235), thick(k, 0.021 * h)},
    {H(0, -0.105, 0.285), thick(k, 0.024 * h)},
  }, .k = 0.02});
  // the back of its eyes, set into the head
  f.both([&] { f.ball({.part = "head", .bone = "Head", .at = {J.eye[0] - 0.24 * eye, J.eye[1] - 0.12 * eye, J.eye[2] - 0.36 * eye}, .r = eye * 0.95, .k = 0.016}); });
  // cheeks behind the jaws of a stag
  if (k.opt("jaws") == "antlers") {
    f.both([&] { f.ball({.part = "head", .bone = "Head", .at = H(0.07, 0.006, 0.03), .r = {0.045 * h, 0.048 * h, 0.06 * h}, .k = 0.02}); });
    const List<V3> a = mapped(antler(t), [&](const V3& p) { return V3{p[0], p[1] + up, p[2]}; });
    const double r = 0.021 * sqrt(g) * h;
    const auto P = [&](int i, double dx, double dy, double dz) { return V3{a[i][0] + dx * h * g, a[i][1] + dy * h * g, a[i][2] + dz * h * g}; };
    const auto prong = [&](const List<TubeKey>& keys, double join) { f.tube({.part = "jaw", .bones = {"LeftJaw"}, .keys = keys, .k = join}); };
    f.both([&] { f.limb("jaw", 0.008, [&] {
      prong({{a[0], r * 1.5}, {a[1], {r * 1.15, r * 1.3}}, {a[2], {r * 0.95, r * 1.15}}, {a[3], {r * 0.8, r * 0.95}}, {a[4], thick(k, r * 0.34)}}, 0.008);
      prong({{P(2, -0.004, 0, -0.03), r * 0.75}, {P(2, -0.05, 0.004, -0.018), thick(k, r * 0.3)}}, 0.01);
      prong({{P(3, 0.004, 0, -0.006), r * 0.72}, {P(3, 0.028, 0.012, 0.05), thick(k, r * 0.28)}}, 0.01);
      for (const double z : {0.012, 0.034}) prong({{P(3, -0.012 - z * 0.5, 0.004, z), r * 0.5}, {P(3, -0.032 - z * 0.5, 0.004, z - 0.004), thick(k, r * 0.24)}}, 0.006);
    }); });
  } else if (!snout) {
    const V3 &a = J.jaws[0], &c = J.jaws[1];
    f.both([&] { f.limb("jaw", 0.005, [&] { f.tube({.part = "jaw", .bones = {"LeftJaw"}, .keys = {
      {{a[0] * 0.9, a[1], a[2] - 0.012}, 0.02 * h},
      {{a[0] * 0.95, (a[1] + c[1]) / 2, lerp(a[2], c[2], 0.6)}, 0.016 * h},
      {c, thick(k, 0.007 * h)},
    }, .k = 0.005}); }); });
  }
  // horns: a long one on the head that forks at its end, and two on the forebody
  if (horn != "none") {
    const auto q = [&](double y, double z, double x = 0) { return H(x * g, 0.03 + y * g, 0.055 + z * g); };
    f.tube({.part = "horn", .bones = {"Head"}, .keys = {{q(-0.01, 0), 0.036 * h}, {q(0.09, 0.075), 0.025 * h * sqrt(g)}, {q(0.2, 0.09), 0.02 * h * sqrt(g)}, {q(0.285, 0.055), thick(k, 0.015 * h * sqrt(g))}}, .k = 0.022});
    f.both([&] { f.tube({.part = "horn", .bones = {"Head"}, .keys = {{q(0.27, 0.062), thick(k, 0.013 * h)}, {q(0.33, 0.052, 0.035), thick(k, 0.012 * h)}, {q(0.355, 0.075, 0.062), thick(k, 0.005)}}, .k = 0.012}); });
    if (horn == "three") {
      const auto c = [&](double x, double y, double z) { return V3{x, y0 + ch * 0.86 + y * g, lerp(z1, front, 0.62) + z * g}; };
      f.tube({.part = "hornB", .bones = {"Chest"}, .keys = {{c(0, -0.03, -0.02), 0.046}, {c(0, 0.04, 0.045), 0.027}, {c(0, 0.06, 0.12), 0.019}}, .k = 0.03});
      f.both([&] { f.tube({.part = "hornB", .bones = {"Chest"}, .keys = {{c(0.002, 0.058, 0.108), 0.018}, {c(0.03, 0.06, 0.15), thick(k, 0.012)}, {c(0.05, 0.05, 0.185), thick(k, 0.005)}}, .k = 0.012}); });
    }
  }
  // the small plate where the cases and the forebody meet
  f.ball({.part = "shield", .bone = "Body", .at = {0, y0 + dome * rise * 1.0 + 0.004, z1 - 0.012}, .r = {0.03, 0.017, 0.045}, .k = 0.002});
  const double r = 0.03 * k.b("stout");
  legs(k, [&](int i) {
    const bool dig = i == 0 && shovel;
    LegLook look = LEGS().insect.by(r * (dig ? 1.2 : 1));
    if (dig) look.tibia = {{0, 0.55}, {0.3, 0.8}, {0.75, 1.05}, {0.98, 0.9}};
    look.foot = {{0, 0.42}, {0.5, 0.42}, {1, 0.38}};
    return look;
  });
}

/** The drawing on its wing cases. */
void shell(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const CaseSpot at = caseSpot(p, plan(t).dome2);
  const double s = at.v, up = at.a, seed = t.seed, wide = t.body["wide"], girth = 0.24 * wide, long_ = 0.46 * t.body["long"];
  const Str &kind = t.options["shell"], &pat = t.pattern;
  const RGB &dark = c["dark"], &mark = c["mark"], &light = c["light"];
  p.set(c["shell"]);
  if (kind == "grooved") { const double v = up * 7, q = abs(v - floor(v) - 0.5) - 0.5; p.mix(dark, 0.6 * edge(q, -0.09, 0.05) * edge(up, 0.1, 0.02) * (1 - edge(up, 0.93, 0.02)) * edge(s, 0.03, 0.03) * (1 - edge(s, 0.93, 0.05))); }
  else if (kind == "pitted") p.mix(dark, 0.7 * pits(p, 0.026, 0.24, seed));
  if (pat == "spots") {
    for (const V3& e : {V3{0.07, 1.0, 0.05}, V3{0.3, 0.62, 0.052}, V3{0.53, 0.34, 0.044}, V3{0.68, 0.72, 0.05}}) p.mix(mark, 1 - edge(hypot((s - e[0]) * long_, (up - e[1]) * girth), e[2] * wide * 0.86, 0.011));
    p.mix(light, 0.95 * (1 - edge(hypot((s - 0.03) * long_, (up - 0.8) * girth), 0.024, 0.008)));
  } else if (pat == "bands") {
    for (const V2& e : {V2{0.16, 0.075}, V2{0.46, 0.085}, V2{0.76, 0.07}}) p.mix(mark, (1 - edge(abs(s - e[0] + 0.05 * (noise(p.x, p.y, p.z, 0.05, seed) - 0.5)), e[1], 0.02)) * (1 - edge(up, 0.86, 0.04)) * edge(up, 0.05, 0.05));
  } else if (pat == "edged") p.mix(mark, max(1 - edge(up, 0.12, 0.05), edge(up, 0.93, 0.03)));
  else if (pat == "speckled") p.mix(mark, 0.85 * edge(cloud(p.x, p.y, p.z, 0.055, seed), 0.56, 0.04)).mix(dark, 0.6 * edge(cloud(p.x, p.y, p.z, 0.06, seed + 7), 0.63, 0.04));
  // the seam between them, and their rim
  p.mix(dark, 0.55 * edge(up, 0.965, 0.02)).mix(dark, 0.4 * (1 - edge(up, 0.03, 0.03)));
}

void paint(Spot& p, const Rec<RGB>& c, const Traits& t) {
  const double seed = t.seed, n = noise(p.x, p.y, p.z, 0.05, seed);
  const LegPart* l = legOf(p);
  const Str& pat = t.pattern;
  const RGB &dark = c["dark"], &light = c["light"], &mark = c["mark"], &legs = c["legs"], &inside = c["inside"];
  if (!p.cut.empty()) { p.set(inside).tone(0.8 + 0.3 * n); return; }
  if (p.on == "caseIn") p.set(inside).tone(0.8);
  else if (l && p.on.empty()) {
    p.set(legs).mix(light, pat == "bands" && l->piece != "coxa" ? 0 : 0.25 * joints(p, 0.05));
    if (pat == "bands") p.mix(dark, 0.9 * joints(p, 0.16));
    if (l->piece == "foot") { const double v = p.s * 4, q = v - floor(v); p.mix(dark, 0.7 * (1 - edge(min(q, 1 - q), 0.09, 0.05))); }
  } else if (p.on == "case") shell(p, c, t);
  else if (p.part == "chest" || p.part == "hornB" || p.part == "shield") {
    p.set(p.part == "hornB" ? c["horn"] : c["chest"]);
    if (pat == "spots") p.mix(light, edge(abs(p.nx), 0.52, 0.05) * edge(p.s, 0.42, 0.05) * edge(p.ny, -0.2, 0.1));
    if (pat == "edged") p.mix(legs, edge(0.22 - p.ny, 0, 0.08)).mix(dark, 0.85 * (1 - edge(hypot(p.x / 0.05, (p.s - 0.45) / 0.34), 1, 0.12)) * edge(p.ny, 0, 0.2)).mix(light, 0.5 * edge(abs(p.nx), 0.72, 0.1));
    if (pat == "speckled") p.mix(mark, 0.8 * edge(cloud(p.x, p.y, p.z, 0.05, seed), 0.6, 0.05));
    if (pat == "bands") p.mix(dark, 0.9 * (1 - edge(hypot(abs(p.x) - 0.045, (p.s - 0.55) * 0.14), 0.022, 0.008)) * edge(p.ny, 0.2, 0.2));
    p.mix(dark, 0.35 * pits(p, 0.02, 0.18, seed) * edge(p.ny, 0, 0.3));
  } else if (p.part == "head" || p.part == "snout") {
    p.set(c["chest"]).mix(dark, 0.25);
    if (p.part == "snout") p.mix(dark, 0.5 * edge(p.s, 0.82, 0.05));
  } else if (p.part == "horn" || p.part == "jaw") p.set(c["horn"]).mix(dark, 0.55 * edge(p.s, 0.55, 0.5));
  else { const double back = edge(p.ny - max(abs(p.nx), abs(p.nz)), 0.02, 0.12); p.set(legs).mix(light, 0.05 + 0.3 * edge(-p.ny, 0.35, 0.4)).mix(inside, 0.85 * back * (1 - edge(abs(p.x), 0.092, 0.012))).tone(1 + 0.12 * back); }
  if (p.on == "lid") p.set(c["chest"]).tone(1.35).mix(light, 0.14);
  if (pat == "metal" && (p.on.empty() || p.on == "case") && p.part != "belly") p.mix(mark, 0.75 * edge(p.ny * 0.8 + p.nz * 0.5 + (n - 0.5) * 0.2, 0.45, 0.35)).mix(light, 0.3 * edge(p.ny * 0.6 - p.nz * 0.75 + (n - 0.5) * 0.2, 0.6, 0.3));
  if (p.on.empty()) p.on = "skin";
  p.tone(0.95 + 0.1 * n);
  if (p.on == "case" || (p.on == "skin" && p.part != "belly")) p.mix({1, 1, 1}, 0.7 * gloss(p, p.on == "case" ? 12 : l ? 11 : 12, {0.42, 0.82, 0.38}, 0.3));
}

void parts(Kit& k) {
  const Traits& t = k.traits;
  const Plan& m = plan(t);
  const double wide = m.wide, z0 = m.z0, h = m.h, eye = m.eye, up = m.up, f = k.b("feelers"), y0 = 0.2 + up, stout = sqrt(k.b("stout"));
  const CrawlerJoints& J = crawlerOf(k.skel).joints;
  const bool lit = k.opt("lamp") == "lit", dig = k.opt("nose") == "shovel";
  CaseLook look = m.dome2;
  if (k.opt("shell") == "grooved") look.relief = [](double v, double a) { return -0.0045 * pow(cos(PI * 7 * a), 8) * (a > 0.1 && a < 0.93 ? 1 : 0) * sin(PI * min(1.0, v * 1.02 + 0.02)); };
  wingCases(k, look);
  k.eye({.at = J.eye, .r = eye / (1 + 0.12 * t.toon), .dir = {0.6, 0.16, 1}, .iris = 0.68, .pupil = 0.6, .lid = 14, .rim = 0.12, .glint = 0.28});
  const Str way = k.opt("feelers");
  if (way == "long") feelers(k, "feeler", {0.013, 0.0045}, {.pieces = 11, .other = "ring", .knob = 0.5});
  else feelers(k, "feeler", {0.009 * sqrt(h), 0.007 * sqrt(h)}, {.pieces = way == "elbow" ? 5 : 7, .knob = 0.3, .club = V3{0.013 * f, 0.013 * f, 0.017 * f}});
  if (way == "fan") k.sides([&](int s, const Str& side) {
    const V3& e = J.feelers[2];
    const Vec3 c(e[0] * s, e[1], e[2]);
    for (const double a : {-0.7, -0.1, 0.5}) k.spike("feeler", {c, c.clone().add(Vec3((0.03 + 0.01 * a) * s, 0.012 + 0.03 * a, 0.03).multiplyScalar(f)), c.clone().add(Vec3((0.05 + 0.014 * a) * s, 0.01 + 0.055 * a, 0.066).multiplyScalar(f))}, 0.0085 * f, k.on(side + "Feeler2"), {.tip = 0.7, .cols = 6, .steps = 4});
  });
  // the wings, folded small under the cases; they grow as they open
  const V3 &root = J.wings[0][0], &tip = J.wings[0][2];
  const WingShape w{
    .root = root, .along = {tip[0] - root[0], tip[1] - root[1], tip[2] - root[2]}, .ahead = {1, 0, 0}, .long_ = hypot(tip[0] - root[0], tip[2] - root[2]),
    .front = [=](double v) { return wide * (0.16 + 0.16 * sin(PI * min(1.0, v * 0.9 + 0.1))) * (1 - 0.8 * pow(v, 8)); },
    .back = [=](double v) { return wide * (0.12 + 0.34 * sin(PI * min(1.0, v * 0.86 + 0.1))) * (1 - 0.8 * pow(v, 8)); },
    .camber = 0.006,
  };
  wing(k, w, {.bone = "Wing", .tip = "WingTip", .fold = 0.5, .channel = "wing", .vein = "vein", .veins = {{0.5, 0.97, 0.5}, {0.1, 0.98, -0.1}, {-0.3, 0.92, -0.62}, {-0.6, 0.6, -0.95}}, .r = 0.0022});
  tips(k, 0.022 * stout, 0.0052 * stout, "thorn");
  // spurs on the shins; the front ones of a digger are a rake
  k.sides([&](int s, const Str& side) {
    for (int i = 0; i < int(J.legs.size()); i++) {
      const Str no = std::to_string(i + 1);
      const Vec3 a = k.skel.where("LeftTibia" + no), c = k.skel.where("LeftFoot" + no);
      const double turn = ((J.legs[i].way + 90) * PI) / 180, len = (dig && !i ? 0.034 : 0.02) * stout;
      Vec3 out(cos(turn), 0.1, sin(turn));
      if (i == 2) out.negate();
      for (int j = 0; j < (dig && !i ? 4 : 3); j++) {
        const Vec3 p = a.clone().lerp(c, dig && !i ? 0.42 + 0.18 * j : 0.4 + 0.22 * j);
        const Opt<Vec3> q = k.flesh.hit(p, out, 0.1);
        if (!q) continue;
        const auto at = [&](double far, double drop) { const Vec3 v = q->clone().addScaledVector(out, len * far).add(Vec3(0, -len * drop, 0)); return Vec3(v.x * s, v.y, v.z); };
        k.spike("thorn", {at(-0.3, 0), at(0.6, 0.2), at(1, 0.5)}, len * 0.27, k.on(side + "Tibia" + no), {.cols = 5, .steps = 3});
      }
    }
  });
  if (lit) {
    // (three rings of light, the skin of the hind body showing between them)
    for (const V3& e : {V3{0.088, 0.74, 0.056}, V3{0.036, 0.62, 0.049}, V3{-0.018, 0.48, 0.041}}) k.bead("lamp", {0, y0 - 0.038, z0 + e[0]}, {wide * e[1], e[2], e[0] < 0 ? 0.042 : 0.029}, k.on("Lamp"), {.rows = 12, .cols = 22});
    k.bead("halo", k.j("Halo"), {(wide * 1.25) / HALO, 0.1 / HALO, 0.15 / HALO}, k.on("Halo"), {.rows = 10, .cols = 16});
  }
  // its ball: earth and straw, the size of a pea until it is wanted
  const double R = rolled(t) / BALL;
  const Vec3 o = k.skel.where("Roll");
  const Skin roll = k.on("Roll");
  k.bead("ball", o, R, roll, {.rows = 16, .cols = 24, .warp = [](Vec3& p) { p.multiplyScalar(1 + 0.045 * sin(p.x * 5.1 + 1) * cos(p.y * 4.3) + 0.03 * sin(p.z * 9 + p.x * 4)); }});
  for (int i = 0; i < 26; i++) {
    const double y = 1 - (2 * i + 1) / 26.0, q = i * 2.4;
    const Vec3 d(cos(q) * sqrt(1 - y * y), y, sin(q) * sqrt(1 - y * y)), e = Vec3(sin(i * 7.1), cos(i * 3.7), sin(i * 1.9)).cross(d).normalize();
    const auto at = [&](double u) { return o.clone().addScaledVector(d.clone().addScaledVector(e, u).normalize(), R * 1.03); };
    if (i % 3) k.cord("straw", {at(-0.16), at(0), at(0.16)}, R * 0.028, roll, {.cols = 4});
    else k.bead("clod", at(0), {R * 0.13, R * 0.11, R * 0.13}, roll, {.rows = 5, .cols = 7});
  }
  // what is worn on its back sits on the forebody: the rest of it opens
  const V3 mid{0, y0 - 0.004, lerp(0.05, m.front, 0.36)};
  const Vec3 top = *k.flesh.hit(mid, {0, 1, 0});
  const Vec3 side = *k.flesh.hit(mid, {1, 0, 0}, 2, true);
  k.anchor("girth", {.bone = "Chest", .at = mid, .r = side.x});
  k.anchor("saddle", {.bone = "Chest", .at = top, .up = {0, 1, 0.12}, .r = side.x});
  places(k, {.neck = PlacesOptions::Neck{{k.j("Head")[1], k.j("Head")[2] + 0.004}, {0.05, 1}}});
}

SpeciesDef beetle() {
  return {
    .id = "beetle",
    .label = "Beetle",
    .about = "Six legs, a hard coat that opens, and wings under it: stag and rhinoceros beetles with their weapons, a ladybird, a scarab with its ball, a firefly with its lamp.",
    .group = "small",
    .plan = "crawler",
    .scale = 0.16,
    .sliders = {
      {"legs", {"Legs", 0.7, 1.7}},
      {"stout", {"Stoutness of the legs", 0.5, 1.7}},
      {"wide", {"Width", 0.55, 1.5}},
      {"dome", {"Height of the back", 0.5, 1.8}},
      {"long", {"Length", 0.75, 1.4}},
      {"thorax", {"Forebody", 0.6, 1.5}},
      {"head", {"Head", 0.65, 1.4}},
      {"eyes", {"Eyes", 0.5, 1.6}},
      {"horns", {"Horns or antlers", 0.4, 1.6}},
      {"feelers", {"Feelers", 0.5, 1.5}},
    },
    .options = {
      {"shape", {"Back", {"oval", "globe", "long"}}},
      {"jaws", {"Jaws", {"small", "antlers"}}},
      {"horn", {"Horns", {"none", "one", "three"}}},
      {"nose", {"Head", {"round", "snout", "shovel"}}},
      {"feelers", {"Feelers", {"club", "long", "elbow", "fan"}}},
      {"shell", {"Wing cases", {"smooth", "grooved", "pitted"}}},
      {"lamp", {"A lamp in its tail", {"none", "lit"}}},
    },
    .patterns = {"plain", "spots", "bands", "metal", "speckled", "edged"},
    .colors = {{"shell", "#5a2f22"}, {"chest", "#2e2226"}, {"light", "#d9b98a"}, {"dark", "#1b1518"}, {"mark", "#8a4a2c"}, {"legs", "#2c2024"}, {"horn", "#7a3524"}, {"eyes", "#c98a2e"}, {"feeler", "#3a2a26"}, {"inside", "#4a2a22"}, {"wing", "#d8c7a0"}, {"lamp", "#d8ff7a"}},
    .breeds = {
      {"stag", {.label = "Stag beetle", .about = "A knight of the oak wood, with antlers for jaws. They are for wrestling; it lives on sap.", .size = 1.15, .body = {{"head", 1.18}, {"thorax", 1.05}, {"wide", 1}, {"dome", 1.02}, {"eyes", 0.95}}, .options = {{"jaws", "antlers"}, {"feelers", "elbow"}, {"shell", "smooth"}}, .pattern = "plain"}},
      {"rhino", {.label = "Rhinoceros beetle", .about = "As strong as eight hundred and fifty of itself, or so it says, and it has the horns to go with it.", .size = 1.3, .body = {{"wide", 1.22}, {"dome", 1.35}, {"thorax", 1.25}, {"head", 0.95}, {"stout", 1.3}, {"long", 0.98}}, .options = {{"horn", "three"}, {"feelers", "fan"}, {"shell", "smooth"}}, .pattern = "plain", .colors = {{"shell", "#7a3b22"}, {"chest", "#3a2420"}, {"light", "#d9a56a"}, {"dark", "#1c1210"}, {"mark", "#a8582e"}, {"legs", "#33201c"}, {"horn", "#33201c"}, {"eyes", "#d9a13a"}, {"feeler", "#8a4a2c"}}}},
      {"ladybird", {.label = "Ladybird", .about = "Seven spots, a good temper, and a hundred greenfly before supper.", .size = 0.6, .body = {{"wide", 1.34}, {"dome", 1.55}, {"long", 0.86}, {"thorax", 0.72}, {"head", 0.92}, {"legs", 0.82}, {"stout", 0.95}, {"eyes", 1.3}, {"feelers", 0.9}}, .options = {{"shape", "globe"}, {"feelers", "club"}, {"shell", "smooth"}}, .pattern = "spots", .colors = {{"shell", "#d63a26"}, {"chest", "#211c22"}, {"light", "#f3ecdc"}, {"dark", "#17131a"}, {"mark", "#1d181f"}, {"legs", "#241e25"}, {"horn", "#211c22"}, {"eyes", "#4a7a9a"}, {"feeler", "#8a5a3a"}, {"inside", "#7a2a20"}}}},
      {"scarab", {.label = "Scarab", .about = "It rolls its ball by the stars, backward, and nobody has ever talked it out of it.", .size = 0.95, .body = {{"wide", 1.28}, {"dome", 1.2}, {"long", 0.86}, {"thorax", 1.12}, {"head", 1.1}, {"stout", 1.4}, {"legs", 1.05}, {"eyes", 0.95}, {"feelers", 0.8}}, .options = {{"nose", "shovel"}, {"feelers", "fan"}, {"shell", "grooved"}}, .pattern = "metal", .colors = {{"shell", "#1f6a5a"}, {"chest", "#1f5f58"}, {"light", "#d9c27a"}, {"dark", "#0f2a2a"}, {"mark", "#4fa86a"}, {"legs", "#1f4a48"}, {"horn", "#1f5f58"}, {"eyes", "#e0a83a"}, {"feeler", "#b8763a"}, {"inside", "#2a2a2a"}}}},
      {"firefly", {.label = "Firefly", .about = "By day a plain brown beetle. By night a green light over the meadow that goes on and off, and is answered.", .size = 0.6, .body = {{"wide", 0.82}, {"dome", 0.78}, {"long", 1.12}, {"thorax", 0.95}, {"head", 0.88}, {"legs", 0.95}, {"stout", 0.75}, {"eyes", 1.35}, {"feelers", 1.3}}, .options = {{"shape", "long"}, {"feelers", "club"}, {"shell", "grooved"}, {"lamp", "lit"}}, .pattern = "edged", .colors = {{"shell", "#3a3230"}, {"chest", "#d9824a"}, {"light", "#e8c98a"}, {"dark", "#1d1819"}, {"mark", "#d9a24a"}, {"legs", "#4a3a34"}, {"horn", "#3a3230"}, {"eyes", "#5a8f5c"}, {"feeler", "#3a2e2c"}, {"lamp", "#d4ff6a"}}}},
      {"longhorn", {.label = "Longhorn beetle", .about = "Its feelers are half as long again as all the rest of it, and it does not know where to put them.", .size = 0.95, .body = {{"wide", 0.86}, {"dome", 0.92}, {"long", 1.2}, {"thorax", 0.88}, {"head", 0.96}, {"legs", 1.3}, {"stout", 0.85}, {"eyes", 1.1}}, .options = {{"shape", "long"}, {"feelers", "long"}, {"shell", "pitted"}}, .pattern = "bands", .colors = {{"shell", "#5b83a6"}, {"chest", "#5b83a6"}, {"light", "#c9dbe6"}, {"dark", "#17202c"}, {"mark", "#17202c"}, {"legs", "#6a8fae"}, {"horn", "#5b83a6"}, {"eyes", "#d9b03a"}, {"feeler", "#7fa6c4"}, {"inside", "#2a2f3a"}}}},
      {"weevil", {.label = "Weevil", .about = "All nose, with the feelers halfway along it. It falls over a good deal.", .size = 0.5, .body = {{"wide", 1.12}, {"dome", 1.3}, {"long", 0.9}, {"thorax", 0.85}, {"head", 0.92}, {"legs", 0.95}, {"eyes", 1.25}, {"feelers", 1.05}}, .options = {{"shape", "globe"}, {"nose", "snout"}, {"feelers", "elbow"}, {"shell", "grooved"}}, .pattern = "speckled", .colors = {{"shell", "#8a6a3f"}, {"chest", "#7a5a36"}, {"light", "#e6cf9a"}, {"dark", "#3a2a1c"}, {"mark", "#d9b872"}, {"legs", "#6f4f30"}, {"horn", "#6a4a2e"}, {"eyes", "#7a3a2a"}, {"feeler", "#5a3f28"}}}},
    },
    .skeleton = skeleton,
    .flesh = flesh,
    .paint = paint,
    .fur = std::nullopt,
    .parts = parts,
    .channels = {{"feeler", {"plastic", "feeler"}}, {"ring", {"plastic", "dark"}}, {"wing", {"glass", "wing", 0.4}}, {"vein", {.kind = "leather", .color = "#7a5a3a", .ink = false}}, {"lamp", {"glow", "lamp"}}, {"halo", {"glass", "lamp", 0.22, false}}, {"ball", {"felt", "#7a5636"}}, {"clod", {"felt", "#5f4229"}}, {"straw", {"straw", "#c9a659"}}, {"thorn", {"plastic", "legs"}}},
    .fine = [](double, double y, double z, Kit& k) { return z > k.j("Head")[2] - 0.02 && y > 0.12 ? 1.4 : 1.0; },
    .gaits = crawl(6),
    .clips = alive(FLYING(), clips()),
    .wear = wardrobe(),
    .bare = {"body"},
  };
}

}  // namespace

}  // namespace fx::animals

namespace fx {
void bring_animals_species_beetle() {
  bring_animals_clips_crawler();
  animals::registerSpecies(animals::beetle());
}
}  // namespace fx
